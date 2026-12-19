// `PUT /api/raw/<path>`, a file's bytes: which change its headers name, its
// answer, the bound and the room on the disk, the checks made before a byte of
// the body is read, what the port refuses after it, and that nothing is left
// behind. Through the host's `fetch`, and once under a real listener for a
// connection that closes part-way. The `GET`'s `416` carries the validator, and
// the client's `probe` and `putBytes` read and write against it.

import {
  chmodSync,
  lstatSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { validatorOf } from './conditional';
import { createHost } from './host';
import { nodeListener } from './node-http';
import { tempFolder, writeFiles } from './test-support';

import type { LocalHost } from './host';
import type { Result } from '@stillpointlab/common-format/app';
import type { Server } from 'node:http';

const origin = 'http://127.0.0.1:5199';

const MANIFEST = 'version: 1\nlabel: Maple St House\ncurrency: USD\n';
const KITCHEN = 'label: Kitchen\nitems: []\n';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const PNG_2 = new Uint8Array([...PNG, 0x49, 0x48, 0x44, 0x52]);

let folder: ReturnType<typeof tempFolder>;
let root: string;
let host: LocalHost;
let server: Server | null;

beforeEach(() => {
  folder = tempFolder();
  root = join(folder.path, 'served');
  writeFiles(root, {
    'img/dot.png': PNG,
    'empty.bin': new Uint8Array(),
    'home/inventory.yaml': MANIFEST,
    'home/rooms/kitchen.yaml': KITCHEN,
  });
  server = null;
});
afterEach(async () => {
  await host?.close();
  if (server) {
    server.closeAllConnections();
    await new Promise<void>((done) => server!.close(() => done()));
  }
  folder.cleanup();
});

async function start(
  options: {
    maxBytesBody?: number;
    freeSpace?: (folder: string) => Promise<number>;
    journalFolder?: string;
    token?: string | null;
    bodyIdleMs?: number;
  } = {}
): Promise<LocalHost> {
  host = createHost({
    root,
    origin,
    token: null,
    warn: () => undefined,
    // The journal keeps a created file by link, in a folder outside the served one.
    journalFolder: join(folder.path, 'journal'),
    ...options,
  });
  await host.ready();
  return host;
}

const raw = (path: string) => `${origin}/api/raw/${path}`;

function put(
  path: string,
  body: Blob | ReadableStream<Uint8Array> | null,
  headers: Record<string, string>,
  signal?: AbortSignal
): Promise<Response> {
  return host.fetch(
    new Request(raw(path), {
      method: 'PUT',
      headers: { origin, ...headers },
      body,
      ...(signal ? { signal } : {}),
      ...(body instanceof ReadableStream ? { duplex: 'half' } : {}),
    } as RequestInit)
  );
}

/** What a refusal or an answer says, with its status. */
async function answer(response: Response): Promise<{ status: number; body: unknown }> {
  return { status: response.status, body: await response.json() };
}

/** The file's validator, as the raw route sends it. */
const validator = (path: string) => validatorOf(statSync(join(root, path), { bigint: true }));

/** Every name under the served folder: a temporary file left behind shows here. */
const everything = () =>
  (readdirSync(root, { recursive: true }) as string[]).filter((p) => !p.startsWith('.git')).sort();

const BEFORE = [
  'empty.bin',
  'home',
  'home/inventory.yaml',
  'home/rooms',
  'home/rooms/kitchen.yaml',
  'img',
  'img/dot.png',
];

/**
 * A body that sends nothing until it is told to: a route that answers while it
 * is held answered without reading it. `send` gives it its bytes and ends it.
 */
function heldBody(): {
  stream: ReadableStream<Uint8Array>;
  send(...chunks: Uint8Array[]): void;
  fail(): void;
} {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>(
    {
      start(c) {
        controller = c;
      },
    },
    { highWaterMark: 0 }
  );
  return {
    stream,
    send(...chunks) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
    fail() {
      controller.error(new Error('the connection closed'));
    },
  };
}

/** Within `ms`, or a rejection: a route waiting on a held body would never answer. */
function soon<T>(promise: Promise<T>, ms = 2000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`no answer within ${ms} ms`)), ms)
    ),
  ]);
}

/** Resolves once a temporary file is in `folder`: the body is being received. */
async function receiving(at = root): Promise<void> {
  for (let i = 0; i < 200; i++) {
    if (readdirSync(at).some((name) => name.includes('.surfaces-tmp-'))) return;
    await new Promise((done) => setTimeout(done, 10));
  }
  throw new Error('nothing is being received');
}

describe('PUT /api/raw/<path>', () => {
  beforeEach(() => start());

  it('writes at the validator, and answers the version a GET then sends as its ETag', async () => {
    const base = validator('img/dot.png');
    const response = await put('img/dot.png', new Blob([PNG_2]), { 'if-match': base });
    const written = await answer(response);
    expect(written).toEqual({
      status: 200,
      body: { ok: true, versions: { 'img/dot.png': expect.any(String) } },
    });
    const version = (written.body as { versions: Record<string, string> }).versions['img/dot.png'];
    expect(version).not.toBe(base);
    const read = await host.fetch(new Request(raw('img/dot.png')));
    expect(read.headers.get('etag')).toBe(version);
    expect(new Uint8Array(await read.arrayBuffer())).toEqual(PNG_2);
    expect(everything()).toEqual(BEFORE);
  });

  it('takes any Content-Type and reads none', async () => {
    const response = await put('img/dot.png', new Blob([PNG_2]), {
      'if-match': validator('img/dot.png'),
      'content-type': 'application/json',
    });
    expect(response.status).toBe(200);
    expect(readFileSync(join(root, 'img/dot.png'))).toEqual(Buffer.from(PNG_2));
  });

  it('creates a file, with the folders it needs, at If-None-Match: *', async () => {
    const response = await put('pictures/new/dot.png', new Blob([PNG]), { 'if-none-match': '*' });
    expect(await answer(response)).toEqual({
      status: 200,
      body: { ok: true, versions: { 'pictures/new/dot.png': validator('pictures/new/dot.png') } },
    });
    expect(readFileSync(join(root, 'pictures/new/dot.png'))).toEqual(Buffer.from(PNG));
  });

  it('writes an empty file at the validator its 416 carries', async () => {
    const empty = await host.fetch(
      new Request(raw('empty.bin'), { headers: { range: 'bytes=0-0' } })
    );
    expect(empty.status).toBe(416);
    expect(empty.headers.get('etag')).toBe(validator('empty.bin'));
    expect(empty.headers.get('cache-control')).toBe('no-store');
    expect(empty.headers.get('content-range')).toBe('bytes */0');
    await empty.body?.cancel();
    const response = await put('empty.bin', new Blob([PNG]), {
      'if-match': empty.headers.get('etag')!,
    });
    expect(response.status).toBe(200);
    expect(readFileSync(join(root, 'empty.bin'))).toEqual(Buffer.from(PNG));
  });

  it('writes an empty body', async () => {
    const response = await put('img/dot.png', new Blob([]), {
      'if-match': validator('img/dot.png'),
    });
    expect(response.status).toBe(200);
    expect(readFileSync(join(root, 'img/dot.png'))).toHaveLength(0);
  });

  it.each([0o640, 0o755])('a write keeps the replaced file’s bits, %o', async (mode) => {
    chmodSync(join(root, 'img/dot.png'), mode);
    const response = await put('img/dot.png', new Blob([PNG_2]), {
      'if-match': validator('img/dot.png'),
    });
    expect(response.status).toBe(200);
    expect(statSync(join(root, 'img/dot.png')).mode & 0o7777).toBe(mode);
  });

  it('a create has the bits a text’s create has', async () => {
    const text = await host.fetch(
      new Request(`${origin}/api/files`, {
        method: 'PUT',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({ changes: [{ kind: 'create', path: 'img/new.md', content: 'x' }] }),
      })
    );
    expect(text.status).toBe(200);
    expect((await put('img/new.png', new Blob([PNG]), { 'if-none-match': '*' })).status).toBe(200);
    expect(statSync(join(root, 'img/new.png')).mode & 0o7777).toBe(
      statSync(join(root, 'img/new.md')).mode & 0o7777
    );
  });

  it('keeps the bytes readable by their owner alone while they arrive (review L1)', async () => {
    const body = heldBody();
    const pending = put('img/dot.png', body.stream, { 'if-match': validator('img/dot.png') });
    await receiving(join(root, 'img'));
    const [name] = readdirSync(join(root, 'img')).filter((n) => n.includes('.surfaces-tmp-'));
    expect(statSync(join(root, 'img', name)).mode & 0o7777).toBe(0o600);
    body.send(PNG_2);
    expect((await soon(pending)).status).toBe(200);
  });

  it.each<[string, Record<string, string>]>([
    ['neither condition', {}],
    ['both conditions', { 'if-match': '"c-1"', 'if-none-match': '*' }],
    ['If-None-Match with a tag', { 'if-none-match': '"c-1"' }],
    ['If-Match: *', { 'if-match': '*' }],
    ['If-Match with two tags', { 'if-match': '"c-1", "c-2"' }],
  ])('refuses %s, HOST_BAD_REQUEST', async (_what, headers) => {
    const response = await put('img/dot.png', new Blob([PNG_2]), headers);
    expect(await answer(response)).toEqual({
      status: 400,
      body: { ok: false, code: 'HOST_BAD_REQUEST', message: expect.any(String) },
    });
    expect(readFileSync(join(root, 'img/dot.png'))).toEqual(Buffer.from(PNG));
  });

  it('refuses a PUT without the page’s Origin, as every route does', async () => {
    const response = await host.fetch(
      new Request(raw('img/dot.png'), {
        method: 'PUT',
        headers: { 'if-none-match': '*' },
        body: new Blob([PNG]),
      })
    );
    expect(response.status).toBe(403);
  });

  it('answers what else the raw address takes', async () => {
    const response = await host.fetch(
      new Request(raw('img/dot.png'), { method: 'POST', headers: { origin } })
    );
    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('GET, PUT');
  });

  describe('refused before a byte of the body is read, with nothing left behind', () => {
    // Each body is held: had the route waited for it, `soon` would fail.
    it.each<[string, string, () => Record<string, string>, number, string]>([
      [
        'a stale validator',
        'img/dot.png',
        () => ({ 'if-match': '"c-0"' }),
        409,
        'HOST_FILE_CHANGED',
      ],
      [
        'a write where no file is',
        'img/none.png',
        () => ({ 'if-match': '"c-0"' }),
        404,
        'HOST_FILE_NOT_FOUND',
      ],
      [
        'a create where a file is',
        'img/dot.png',
        () => ({ 'if-none-match': '*' }),
        409,
        'HOST_PATH_EXISTS',
      ],
      ['a create onto a folder', 'img', () => ({ 'if-none-match': '*' }), 409, 'HOST_PATH_EXISTS'],
      [
        'a path outside the root',
        '..%2Fout.png',
        () => ({ 'if-none-match': '*' }),
        400,
        'HOST_PATH_OUTSIDE_ROOT',
      ],
      [
        "a path in git's folder",
        '.git/x.png',
        () => ({ 'if-none-match': '*' }),
        400,
        'HOST_PATH_INVALID',
      ],
      [
        'a create at the name of the host’s temporary files (review L2)',
        'img/.new.png.surfaces-tmp-0123456789abcdef',
        () => ({ 'if-none-match': '*' }),
        400,
        'HOST_PATH_INVALID',
      ],
      [
        'a path that does not decode',
        '%E0%A4%A.png',
        () => ({ 'if-none-match': '*' }),
        400,
        'HOST_PATH_INVALID',
      ],
      [
        "a locked app's file",
        'home/rooms/kitchen.yaml',
        () => ({ 'if-match': validator('home/rooms/kitchen.yaml') }),
        409,
        'HOST_SCOPE_LOCKED',
      ],
      [
        "a new file in a locked app's folder",
        'home/rooms/attic.yaml',
        () => ({ 'if-none-match': '*' }),
        409,
        'HOST_SCOPE_LOCKED',
      ],
    ])('%s', async (_what, path, headers, status, code) => {
      const body = heldBody();
      const response = await soon(
        put(path, body.stream, { ...headers(), 'content-length': String(PNG.length) })
      );
      expect(await answer(response)).toEqual({
        status,
        body: { ok: false, code, message: expect.any(String) },
      });
      body.send(PNG);
      expect(everything()).toEqual(BEFORE);
      expect(readFileSync(join(root, 'img/dot.png'))).toEqual(Buffer.from(PNG));
    });

    it('a symbolic link that leads out of the root', async () => {
      writeFileSync(join(folder.path, 'outside.png'), PNG);
      symlinkSync(join(folder.path, 'outside.png'), join(root, 'out.png'));
      const body = heldBody();
      const response = await soon(
        put('out.png', body.stream, { 'if-match': validator('out.png') })
      );
      expect(await answer(response)).toMatchObject({
        status: 400,
        body: { code: 'HOST_PATH_OUTSIDE_ROOT' },
      });
      body.send(PNG_2);
      expect(readFileSync(join(folder.path, 'outside.png'))).toEqual(Buffer.from(PNG));
    });
  });

  it('refuses a file replaced while the body arrives, in the port, and writes nothing', async () => {
    const body = heldBody();
    const pending = put('img/dot.png', body.stream, { 'if-match': validator('img/dot.png') });
    await receiving(join(root, 'img'));
    // Another size, so the validator differs whatever the clock's grain.
    writeFileSync(join(root, 'img/dot.png'), PNG_2);
    body.send(new Uint8Array([1, 2, 3]));
    expect(await answer(await soon(pending))).toEqual({
      status: 409,
      body: { ok: false, code: 'HOST_FILE_CHANGED', message: expect.any(String) },
    });
    expect(readFileSync(join(root, 'img/dot.png'))).toEqual(Buffer.from(PNG_2));
    expect(everything()).toEqual(BEFORE);
  });

  it('refuses a create when a file arrives at its path while the body does', async () => {
    const body = heldBody();
    const pending = put('img/new.png', body.stream, { 'if-none-match': '*' });
    await receiving(join(root, 'img'));
    writeFileSync(join(root, 'img/new.png'), 'theirs');
    body.send(PNG);
    expect(await answer(await soon(pending))).toMatchObject({
      status: 409,
      body: { code: 'HOST_PATH_EXISTS' },
    });
    expect(readFileSync(join(root, 'img/new.png'), 'utf8')).toBe('theirs');
    expect(everything()).toEqual([...BEFORE, 'img/new.png'].sort());
  });

  it('refuses a write into an app locked while the body arrives, and removes what arrived', async () => {
    await host.fetch(
      new Request(`${origin}/api/apps/lock`, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({ manifestPath: 'home/inventory.yaml', locked: false }),
      })
    );
    const body = heldBody();
    const pending = put('home/rooms/kitchen.yaml', body.stream, {
      'if-match': validator('home/rooms/kitchen.yaml'),
    });
    await receiving(join(root, 'home/rooms'));
    await host.fetch(
      new Request(`${origin}/api/apps/lock`, {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({ manifestPath: 'home/inventory.yaml', locked: true }),
      })
    );
    body.send(PNG);
    expect(await answer(await soon(pending))).toMatchObject({
      status: 409,
      body: { code: 'HOST_SCOPE_LOCKED' },
    });
    expect(readFileSync(join(root, 'home/rooms/kitchen.yaml'), 'utf8')).toBe(KITCHEN);
    expect(everything()).toEqual(BEFORE);
  });

  it('removes what arrived when the journal throws after the body is received (review L4)', async () => {
    const journalPort = host.journal.port.bind(host.journal);
    const spy = vi.spyOn(host.journal, 'port').mockImplementation((label, options) => ({
      ...journalPort(label, options),
      put: async () => {
        // The body is whole and in its temporary file by now.
        expect(everything().some((name) => name.includes('.surfaces-tmp-'))).toBe(true);
        throw new Error('the journal failed');
      },
    }));
    const response = await put('img/new.png', new Blob([PNG]), { 'if-none-match': '*' });
    spy.mockRestore();
    expect(await answer(response)).toMatchObject({ status: 500, body: { code: 'HOST_ERROR' } });
    expect(everything()).toEqual(BEFORE);
  });

  it('refuses a body that has sent nothing for a time, and leaves nothing (review M8)', async () => {
    await host.close();
    await start({ bodyIdleMs: 100 });
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const stalled = new ReadableStream<Uint8Array>({
      start(c) {
        controller = c;
        // The first bytes, then nothing: a file that shrank while it was sent.
        c.enqueue(PNG);
      },
    });
    const response = await soon(
      put('img/dot.png', stalled, {
        'if-match': validator('img/dot.png'),
        'content-length': String(PNG.length * 4),
      })
    );
    expect(await answer(response)).toEqual({
      status: 400,
      body: {
        ok: false,
        code: 'HOST_BAD_REQUEST',
        message: 'The body of "img/dot.png" stopped before it was whole; nothing was written.',
      },
    });
    expect(() => controller.enqueue(PNG)).toThrow();
    expect(everything()).toEqual(BEFORE);
    expect(readFileSync(join(root, 'img/dot.png'))).toEqual(Buffer.from(PNG));
  });

  it('takes a body whose bytes come slower than the time, each within it', async () => {
    await host.close();
    await start({ bodyIdleMs: 100 });
    let sent = 0;
    const slow = new ReadableStream<Uint8Array>(
      {
        async pull(c) {
          await new Promise((done) => setTimeout(done, 40));
          c.enqueue(PNG);
          if (++sent === 5) c.close();
        },
      },
      { highWaterMark: 0 }
    );
    const response = await put('img/dot.png', slow, {
      'if-match': validator('img/dot.png'),
      'content-length': String(PNG.length * 5),
    });
    expect(response.status).toBe(200);
    expect(statSync(join(root, 'img/dot.png')).size).toBe(PNG.length * 5);
  });

  it('a host stopped while a body arrives leaves nothing of it in the folder (review M1)', async () => {
    const body = heldBody();
    const pending = put('img/new.png', body.stream, { 'if-none-match': '*' });
    await receiving(join(root, 'img'));
    await host.close();
    expect(everything()).toEqual(BEFORE);
    body.send(PNG);
    expect((await soon(pending)).ok).toBe(false);
    expect(everything()).toEqual(BEFORE);
  });

  it('leaves nothing when the body stops part-way', async () => {
    const body = heldBody();
    const pending = put('img/dot.png', body.stream, { 'if-match': validator('img/dot.png') });
    await receiving(join(root, 'img'));
    body.fail();
    expect((await soon(pending)).status).toBe(400);
    expect(readFileSync(join(root, 'img/dot.png'))).toEqual(Buffer.from(PNG));
    expect(everything()).toEqual(BEFORE);
  });

  it('refuses a write whose received file another program made a link out of the folder (review H3)', async () => {
    const outside = join(folder.path, 'outside.txt');
    writeFileSync(outside, 'private');
    chmodSync(outside, 0o600);
    chmodSync(join(root, 'img/dot.png'), 0o777);
    const body = heldBody();
    const pending = put('img/dot.png', body.stream, { 'if-match': validator('img/dot.png') });
    await receiving(join(root, 'img'));
    const [name] = readdirSync(join(root, 'img')).filter((n) => n.includes('.surfaces-tmp-'));
    rmSync(join(root, 'img', name));
    symlinkSync(outside, join(root, 'img', name));
    body.send(PNG_2);
    expect(await answer(await soon(pending))).toEqual({
      status: 500,
      body: {
        ok: false,
        code: 'HOST_WRITE_FAILED',
        message:
          'Could not write "img/dot.png" (another program replaced the new file before it was put in place); nothing was changed.',
      },
    });
    expect(statSync(outside).mode & 0o7777).toBe(0o600);
    expect(lstatSync(join(root, 'img/dot.png')).isFile()).toBe(true);
    expect(statSync(join(root, 'img/dot.png')).mode & 0o7777).toBe(0o777);
    expect(readFileSync(join(root, 'img/dot.png'))).toEqual(Buffer.from(PNG));
    expect(everything()).toEqual(BEFORE);
  });
});

/**
 * A body of `total` bytes, one chunk each time it is read: `sent` says how much
 * of it the route took.
 */
function countedBody(
  total: number,
  chunk = 4096
): { stream: ReadableStream<Uint8Array>; sent: () => number } {
  let sent = 0;
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        const size = Math.min(chunk, total - sent);
        sent += size;
        controller.enqueue(new Uint8Array(size));
        if (sent >= total) controller.close();
      },
    },
    { highWaterMark: 0 }
  );
  return { stream, sent: () => sent };
}

/** Resolves once `done` holds, or rejects after about two seconds. */
async function until(done: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !done(); i++) await new Promise((wait) => setTimeout(wait, 10));
  if (!done()) throw new Error('it never came');
}

describe.skipIf(process.getuid?.() === 0)('a folder the file system will not write in', () => {
  beforeEach(async () => {
    await start();
    chmodSync(join(root, 'img'), 0o555);
  });
  afterEach(() => chmodSync(join(root, 'img'), 0o755));

  it.each<[string, string, () => Record<string, string>]>([
    ['a create', 'img/new.png', () => ({ 'if-none-match': '*' })],
    ['a write at the validator', 'img/dot.png', () => ({ 'if-match': validator('img/dot.png') })],
  ])(
    '%s answers HOST_WRITE_FAILED, as a text’s write does, and reads the body away',
    async (_what, path, headers) => {
      const size = 64 * 1024;
      const body = countedBody(size);
      const response = await soon(
        put(path, body.stream, { ...headers(), 'content-length': String(size) })
      );
      expect(await answer(response)).toEqual({
        status: 500,
        body: {
          ok: false,
          code: 'HOST_WRITE_FAILED',
          message: `Could not write "${path}" (permission denied, EACCES); nothing was changed.`,
        },
      });
      await until(() => body.sent() === size);
      expect(readFileSync(join(root, 'img/dot.png'))).toEqual(Buffer.from(PNG));
      expect(everything()).toEqual(BEFORE);
      // A text's write into the same folder answers the same code and status.
      const text = await host.fetch(
        new Request(`${origin}/api/files`, {
          method: 'PUT',
          headers: { origin, 'content-type': 'application/json' },
          body: JSON.stringify({ changes: [{ kind: 'create', path: 'img/new.md', content: 'x' }] }),
        })
      );
      expect(await answer(text)).toMatchObject({
        status: 500,
        body: {
          code: 'HOST_WRITE_FAILED',
          message: 'Could not write "img/new.md" (permission denied, EACCES); nothing was changed.',
        },
      });
    }
  );

  it('reaches a client still sending, under a real listener', async () => {
    const listening = createServer(
      nodeListener(
        (request) => host.fetch(request),
        () => origin
      )
    );
    server = listening;
    await new Promise<void>((done) => listening.listen(0, '127.0.0.1', () => done()));
    const address = listening.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const size = 8 * 1024 * 1024;
    const got = await new Promise<{ status: number; body: string }>((resolve, reject) => {
      const request = httpRequest(
        {
          host: '127.0.0.1',
          port,
          method: 'PUT',
          path: '/api/raw/img/new.png',
          headers: {
            host: '127.0.0.1:5199',
            origin,
            'if-none-match': '*',
            'content-length': String(size),
          },
        },
        (response) => {
          let text = '';
          response.setEncoding('utf8');
          response.on('data', (part: string) => (text += part));
          response.on('end', () => resolve({ status: response.statusCode ?? 0, body: text }));
        }
      );
      request.on('error', reject);
      // Larger than the socket's buffers: it is all sent only if the server reads it.
      request.end(Buffer.alloc(size));
    });
    expect(got.status).toBe(500);
    expect(JSON.parse(got.body)).toMatchObject({ code: 'HOST_WRITE_FAILED' });
    expect(everything()).toEqual(BEFORE);
  });
});

describe('the bounds', () => {
  const BOUND = 16;

  it('refuses a declared length over the bound with the body unread', async () => {
    await start({ maxBytesBody: BOUND });
    const body = heldBody();
    const response = await soon(
      put('img/dot.png', body.stream, {
        'if-match': validator('img/dot.png'),
        'content-length': String(BOUND + 1),
      })
    );
    expect(await answer(response)).toEqual({
      status: 413,
      body: {
        ok: false,
        code: 'HOST_BODY_TOO_LARGE',
        message: expect.stringContaining('16 bytes'),
      },
    });
    body.send(new Uint8Array(BOUND + 1));
    expect(everything()).toEqual(BEFORE);
  });

  it('takes a body of exactly the bound', async () => {
    await start({ maxBytesBody: BOUND });
    const response = await put('img/dot.png', new Blob([new Uint8Array(BOUND)]), {
      'if-match': validator('img/dot.png'),
    });
    expect(response.status).toBe(200);
  });

  it('refuses a body with no declared length on the way, past the bound', async () => {
    await start({ maxBytesBody: BOUND });
    const body = heldBody();
    const pending = put('img/dot.png', body.stream, { 'if-match': validator('img/dot.png') });
    await receiving(join(root, 'img'));
    body.send(new Uint8Array(10), new Uint8Array(10));
    expect(await answer(await soon(pending))).toMatchObject({
      status: 413,
      body: { code: 'HOST_BODY_TOO_LARGE' },
    });
    expect(readFileSync(join(root, 'img/dot.png'))).toEqual(Buffer.from(PNG));
    expect(everything()).toEqual(BEFORE);
  });

  it('refuses a declared length over the free space with the body unread', async () => {
    const asked: string[] = [];
    await start({
      freeSpace: async (at) => {
        asked.push(at);
        return 8;
      },
    });
    const body = heldBody();
    const response = await soon(
      put('pictures/dot.png', body.stream, { 'if-none-match': '*', 'content-length': '12' })
    );
    expect(await answer(response)).toEqual({
      status: 507,
      body: { ok: false, code: 'HOST_NO_SPACE', message: expect.any(String) },
    });
    // Asked of the folder the body would have been received in.
    expect(asked).toEqual([root]);
    body.send(PNG);
    expect(everything()).toEqual(BEFORE);
  });

  it('asks the disk for its free space when none is given', async () => {
    await start({ maxBytesBody: 2 ** 51 });
    const response = await put('pictures/dot.png', new Blob([PNG]), {
      'if-none-match': '*',
      'content-length': String(2 ** 50),
    });
    expect(await answer(response)).toMatchObject({ status: 507, body: { code: 'HOST_NO_SPACE' } });
  });

  it('reads the body away for a refusal of the request checks (review M7)', async () => {
    await start({ token: 's'.repeat(32) });
    const size = 64 * 1024;
    const body = countedBody(size);
    // A page holding an old run's secret: its save is refused before any route.
    const response = await soon(
      put('img/dot.png', body.stream, {
        'if-match': validator('img/dot.png'),
        'content-length': String(size),
        authorization: `Bearer ${'o'.repeat(32)}`,
      })
    );
    expect(await answer(response)).toMatchObject({
      status: 403,
      body: { code: 'HOST_TOKEN_REQUIRED' },
    });
    await until(() => body.sent() === size);
    expect(everything()).toEqual(BEFORE);
  });

  it('reads the body away after a failure no refusal names, too', async () => {
    await start({
      freeSpace: async () => {
        throw new Error('statfs failed');
      },
    });
    const size = 64 * 1024;
    const body = countedBody(size);
    const response = await soon(
      put('pictures/dot.png', body.stream, { 'if-none-match': '*', 'content-length': String(size) })
    );
    expect(await answer(response)).toMatchObject({ status: 500, body: { code: 'HOST_ERROR' } });
    await until(() => body.sent() === size);
    expect(everything()).toEqual(BEFORE);
  });
});

describe('under a real listener', () => {
  async function listen(): Promise<number> {
    await start();
    const listening = createServer(
      nodeListener(
        (request) => host.fetch(request),
        () => origin
      )
    );
    server = listening;
    await new Promise<void>((done) => listening.listen(0, '127.0.0.1', () => done()));
    const address = listening.address();
    return typeof address === 'object' && address ? address.port : 0;
  }

  it('leaves nothing when the connection closes before the declared length', async () => {
    const port = await listen();
    const request = httpRequest({
      host: '127.0.0.1',
      port,
      method: 'PUT',
      path: '/api/raw/img/dot.png',
      headers: {
        host: '127.0.0.1:5199',
        origin,
        'if-match': validator('img/dot.png'),
        'content-length': '1000',
      },
    });
    request.on('error', () => undefined);
    request.write(PNG);
    await receiving(join(root, 'img'));
    request.destroy();
    for (let i = 0; i < 200 && everything().length !== BEFORE.length; i++) {
      await new Promise((done) => setTimeout(done, 10));
    }
    expect(everything()).toEqual(BEFORE);
    expect(readFileSync(join(root, 'img/dot.png'))).toEqual(Buffer.from(PNG));
  });

  it('answers an early refusal while the client is still sending, and keeps the connection', async () => {
    const port = await listen();
    const size = 8 * 1024 * 1024;
    const status = await new Promise<number>((resolve, reject) => {
      const request = httpRequest(
        {
          host: '127.0.0.1',
          port,
          method: 'PUT',
          path: '/api/raw/img/dot.png',
          headers: {
            host: '127.0.0.1:5199',
            origin,
            'if-match': '"c-0"',
            'content-length': String(size),
          },
        },
        (response) => {
          response.resume();
          resolve(response.statusCode ?? 0);
        }
      );
      request.on('error', reject);
      // Larger than the socket's buffers: it is all sent only if the server reads it.
      request.end(Buffer.alloc(size));
    });
    expect(status).toBe(409);
    expect(everything()).toEqual(BEFORE);
  });
});

/** What these tests use of the page's client (`src/client/host-client.ts`). */
interface BytesClient {
  probe(path: string): Promise<Result<{ validator: string | null }>>;
  putBytes(
    path: string,
    bytes: Blob,
    how: { base: string } | { create: true }
  ): Promise<Result<{ version: string; unkept?: string }>>;
}

/**
 * The page's client, loaded by a path the typecheck does not follow: it is
 * checked with the DOM's types (`tsconfig.client.json`), and this folder's
 * config has none, on purpose.
 */
async function pageClient(): Promise<BytesClient> {
  const at = '../client/host-client';
  const loaded = (await import(/* @vite-ignore */ at)) as {
    createHttpClient(): BytesClient;
  };
  return loaded.createHttpClient();
}

describe('a request that ends once its body has arrived (review M3)', () => {
  beforeEach(() => start());

  const labels = async () =>
    (await (await host.fetch(new Request(`${origin}/api/journal`))).json()) as {
      undo: string | null;
    };

  it('a create held for the journal’s turn writes nothing, and keeps no step', async () => {
    let release!: () => void;
    const held = host.journal.exclusive(() => new Promise<void>((done) => (release = done)));
    // The create has had its body whole and synced, and waits for the journal.
    let waiting!: () => void;
    const atJournal = new Promise<void>((done) => (waiting = done));
    const journalPort = host.journal.port.bind(host.journal);
    const spy = vi.spyOn(host.journal, 'port').mockImplementation((label, options) => {
      const port = journalPort(label, options);
      return {
        ...port,
        put: (changes) => {
          waiting();
          return port.put(changes);
        },
      };
    });
    const cancel = new AbortController();
    const pending = put('img/new.png', new Blob([PNG]), { 'if-none-match': '*' }, cancel.signal);
    await soon(atJournal);
    cancel.abort();
    release();
    await held;
    const response = await soon(pending);
    spy.mockRestore();
    expect(await answer(response)).toMatchObject({
      status: 400,
      body: { code: 'HOST_BAD_REQUEST' },
    });
    expect(everything()).toEqual(BEFORE);
    expect(await labels()).toMatchObject({ undo: null });
  });

  it('a write held while its file is synced leaves the old file whole', async () => {
    let release!: () => void;
    const syncing = new Promise<void>((done) => (release = done));
    let received!: () => void;
    const whole = new Promise<void>((done) => (received = done));
    const receive = host.port.receive.bind(host.port);
    const spy = vi.spyOn(host.port, 'receive').mockImplementation(async (...args) => {
      const got = await receive(...args);
      received();
      await syncing;
      return got;
    });
    const cancel = new AbortController();
    const pending = put(
      'img/dot.png',
      new Blob([PNG_2]),
      { 'if-match': validator('img/dot.png') },
      cancel.signal
    );
    await soon(whole);
    cancel.abort();
    release();
    const response = await soon(pending);
    spy.mockRestore();
    expect(response.status).toBe(400);
    expect(readFileSync(join(root, 'img/dot.png'))).toEqual(Buffer.from(PNG));
    expect(everything()).toEqual(BEFORE);
  });

  it('a request that has not ended is written as before', async () => {
    const cancel = new AbortController();
    const created = await put(
      'img/new.png',
      new Blob([PNG]),
      { 'if-none-match': '*' },
      cancel.signal
    );
    expect(created.status).toBe(200);
    const written = await put(
      'img/dot.png',
      new Blob([PNG_2]),
      { 'if-match': validator('img/dot.png') },
      cancel.signal
    );
    expect(written.status).toBe(200);
    expect(readFileSync(join(root, 'img/dot.png'))).toEqual(Buffer.from(PNG_2));
    expect(await labels()).toMatchObject({ undo: 'Create new.png' });
  });
});

describe('the journal', () => {
  const step = (path: string) =>
    host.fetch(new Request(`${origin}${path}`, { method: 'POST', headers: { origin } }));
  const labels = async () =>
    (await (await host.fetch(new Request(`${origin}/api/journal`))).json()) as {
      undo: string | null;
      redo: string | null;
    };

  it('a create is a step that undo takes back, and redo makes again with the same bytes', async () => {
    await start();
    const created = await answer(
      await put('pictures/new.png', new Blob([PNG]), { 'if-none-match': '*' })
    );
    expect(created).toEqual({
      status: 200,
      body: { ok: true, versions: { 'pictures/new.png': validator('pictures/new.png') } },
    });
    expect(await labels()).toEqual({ ok: true, undo: 'Create new.png', redo: null });
    expect(await answer(await step('/api/undo'))).toMatchObject({
      status: 200,
      body: { deleted: ['pictures/new.png'] },
    });
    expect(everything()).toEqual(BEFORE);
    expect((await step('/api/redo')).status).toBe(200);
    expect(readFileSync(join(root, 'pictures/new.png'))).toEqual(Buffer.from(PNG));
  });

  it('a write at a validator adds no step, and leaves the steps alone', async () => {
    await start();
    await put('new.png', new Blob([PNG]), { 'if-none-match': '*' });
    const written = await put('img/dot.png', new Blob([PNG_2]), {
      'if-match': validator('img/dot.png'),
    });
    expect(await answer(written)).toEqual({
      status: 200,
      body: { ok: true, versions: { 'img/dot.png': validator('img/dot.png') } },
    });
    expect(await labels()).toEqual({ ok: true, undo: 'Create new.png', redo: null });
  });

  it('a create that cannot be kept lands with no step, and its answer says unkept', async () => {
    // A host with no folder to keep in, as on a disk where no link can be made.
    await start({ journalFolder: undefined });
    await host.fetch(
      new Request(`${origin}/api/files`, {
        method: 'PUT',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({ changes: [{ kind: 'create', path: 'n.md', content: 'n' }] }),
      })
    );
    expect(await labels()).toEqual({ ok: true, undo: 'Create n.md', redo: null });
    const created = await put('new.png', new Blob([PNG]), { 'if-none-match': '*' });
    expect(await answer(created)).toEqual({
      status: 200,
      body: { ok: true, versions: { 'new.png': validator('new.png') }, unkept: 'not-text' },
    });
    expect(readFileSync(join(root, 'new.png'))).toEqual(Buffer.from(PNG));
    // As any write with no step: the journal empties.
    expect(await labels()).toEqual({ ok: true, undo: null, redo: null });
  });
});

describe('the client against the route', () => {
  beforeEach(async () => {
    await start();
    // The page's `fetch`, as the browser sends it: the page's own origin.
    vi.stubGlobal('fetch', (input: string, init: RequestInit = {}) =>
      host.fetch(
        new Request(`${origin}${input}`, {
          ...init,
          headers: { ...(init.headers as Record<string, string>), origin },
        })
      )
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('probes a file with bytes and an empty one, and writes each at what probe answered', async () => {
    const client = await pageClient();
    for (const path of ['img/dot.png', 'empty.bin']) {
      const probed = await client.probe(path);
      expect(probed).toEqual({ ok: true, validator: validator(path) });
      const written = await client.putBytes(path, new Blob([PNG_2]), {
        base: probed.ok ? probed.validator! : '',
      });
      expect(written).toEqual({ ok: true, version: validator(path) });
      expect(await client.probe(path)).toEqual({ ok: true, validator: validator(path) });
    }
  });

  it('creates a file, and answers a refusal with its code', async () => {
    const client = await pageClient();
    expect(await client.putBytes('new.png', new Blob([PNG]), { create: true })).toEqual({
      ok: true,
      version: validator('new.png'),
    });
    expect(await client.putBytes('new.png', new Blob([PNG]), { create: true })).toEqual({
      ok: false,
      code: 'HOST_PATH_EXISTS',
      message: expect.any(String),
    });
  });

  it('answers unkept for a create the host could not keep', async () => {
    await host.close();
    await start({ journalFolder: undefined });
    const client = await pageClient();
    expect(await client.putBytes('new.png', new Blob([PNG]), { create: true })).toEqual({
      ok: true,
      version: validator('new.png'),
      unkept: 'not-text',
    });
  });
});
