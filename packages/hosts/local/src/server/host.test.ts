import { createHash } from 'node:crypto';
import {
  chmodSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createOneTimeCodes } from './codes';
import { createHost, statusFor } from './host';
import { LIST_LIMIT, MAX_UNSPENT_CODES } from './limits';
import { createStaticPage } from './page';
import { versionOf } from './port';
import { refusal } from './respond';
import { eventReader, git, gitEnv, makeRepository, tempFolder, writeFiles } from './test-support';

import type { OneTimeCodes } from './codes';
import type { LocalHost } from './host';

const origin = 'http://127.0.0.1:5199';

let folder: ReturnType<typeof tempFolder>;
let root: string;
let host: LocalHost;

beforeEach(() => {
  folder = tempFolder();
  root = join(folder.path, 'served');
  writeFiles(root, {
    'a.md': '# A\n',
    'docs/b.md': 'b',
    'img/dot.png': new Uint8Array([0x89, 0x50, 0, 7]),
  });
});
afterEach(async () => {
  await host?.close();
  folder.cleanup();
});

function start(at = root, env?: NodeJS.ProcessEnv): LocalHost {
  host = createHost({ root: at, origin, token: null, env, warn: () => undefined });
  return host;
}

function request(
  path: string,
  init: RequestInit & { headers?: Record<string, string> } = {}
): Promise<Response> {
  return host.fetch(new Request(`${origin}${path}`, init));
}

function put(changes: unknown, headers: Record<string, string> = { origin }): Promise<Response> {
  return request('/api/files', {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ changes }),
  });
}

describe('the routes', () => {
  beforeEach(() => void start());

  it('GET /api/list answers the nodes, not cut', async () => {
    const response = await request('/api/list');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(await response.json()).toEqual({
      nodes: [
        { path: 'a.md', type: 'blob' },
        { path: 'docs', type: 'tree' },
        { path: 'docs/b.md', type: 'blob' },
        { path: 'img', type: 'tree' },
        { path: 'img/dot.png', type: 'blob' },
      ],
      truncated: false,
    });
  });

  it('GET /api/list cuts the list past the limit and says so', async () => {
    mkdirSync(join(root, 'many'));
    for (let i = 0; i <= LIST_LIMIT; i += 1) writeFileSync(join(root, 'many', `${i}.txt`), '');
    const { nodes, truncated } = (await (await request('/api/list')).json()) as {
      nodes: unknown[];
      truncated: boolean;
    };
    expect(truncated).toBe(true);
    expect(nodes).toHaveLength(LIST_LIMIT);
  }, 60_000);

  it('GET /api/file answers the text and its version', async () => {
    const response = await request('/api/file?path=a.md');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      text: '# A\n',
      version: versionOf(Buffer.from('# A\n')),
    });
  });

  it.each([
    ['docs/none.md', 404, 'HOST_FILE_NOT_FOUND'],
    ['img/dot.png', 400, 'HOST_NOT_TEXT'],
    ['../x', 400, 'HOST_PATH_OUTSIDE_ROOT'],
    ['', 400, 'HOST_PATH_INVALID'],
    ['docs/./a.md', 400, 'HOST_PATH_INVALID'],
  ])('GET /api/file?path=%s refuses with %i %s', async (path, status, code) => {
    const response = await request(`/api/file?path=${encodeURIComponent(path)}`);
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ ok: false, code, message: expect.any(String) });
  });

  it('GET /api/raw sends the bytes, the type for the extension, nosniff and a sandbox', async () => {
    const response = await request('/api/raw/img/dot.png');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('content-security-policy')).toBe('sandbox');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new Uint8Array([0x89, 0x50, 0, 7])
    );
  });

  it('GET /api/raw sends an HTML file sandboxed, and an unknown extension as bytes', async () => {
    writeFiles(root, { 'page.html': '<script>alert(1)</script>', 'blob.xyz': 'x' });
    const html = await request('/api/raw/page.html');
    expect(html.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(html.headers.get('content-security-policy')).toBe('sandbox');
    await html.arrayBuffer();
    const other = await request('/api/raw/blob.xyz');
    expect(other.headers.get('content-type')).toBe('application/octet-stream');
    await other.arrayBuffer();
  });

  it.each([
    'script',
    'style',
    'worker',
    'sharedworker',
    'serviceworker',
    'audioworklet',
    'paintworklet',
    'xslt',
    'manifest',
    'json',
  ])(
    'GET /api/raw refuses a request to run or apply the file (Sec-Fetch-Dest: %s)',
    async (dest) => {
      writeFiles(root, { 'tool.js': 'alert(1)\n' });
      const response = await request('/api/raw/tool.js', {
        headers: {
          'sec-fetch-dest': dest,
          'sec-fetch-site': 'same-origin',
          'sec-fetch-mode': 'no-cors',
        },
      });
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        ok: false,
        code: 'HOST_FORBIDDEN',
        message: expect.stringContaining(dest),
      });
    }
  );

  it.each([
    'image',
    'document',
    'iframe',
    'embed',
    'object',
    'empty',
    'video',
    'audio',
    'track',
    'font',
  ])('GET /api/raw serves a request to show the file (Sec-Fetch-Dest: %s)', async (dest) => {
    const response = await request('/api/raw/img/dot.png', {
      headers: { 'sec-fetch-dest': dest, 'sec-fetch-site': 'same-origin' },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-security-policy')).toBe('sandbox');
    await response.arrayBuffer();
  });

  it('GET /api/raw serves a request with no Sec-Fetch-Dest (curl, an older browser) as before', async () => {
    writeFiles(root, { 'tool.js': 'alert(1)\n' });
    const response = await request('/api/raw/tool.js');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(await response.text()).toBe('alert(1)\n');
  });

  it.each([
    'deep/er/nested.txt',
    'with space/a b.txt',
    'hash#1.txt',
    'what?.txt',
    '100%.txt',
    '%41.txt',
    'all # ? % & = + ;/at once.txt',
    'ünï/çødé.txt',
  ])('GET /api/raw/<path> serves %s, each segment encoded as urlFor encodes it', async (path) => {
    writeFiles(root, { [path]: `the bytes of ${path}` });
    // As `rawAddress` in the client makes it: the separators as they are.
    const address = `/api/raw/${path.split('/').map(encodeURIComponent).join('/')}?rev=3`;
    const response = await request(address);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(`the bytes of ${path}`);
  });

  it('GET /api/raw/<path> resolves a relative address to the file’s neighbour', async () => {
    writeFiles(root, { 'hls/a b/list.m3u8': '#EXTM3U\n', 'hls/a b/seg 0.m4s': 'segment' });
    const playlist = new URL(`${origin}/api/raw/hls/a%20b/list.m3u8`);
    const segment = new URL('seg%200.m4s', playlist);
    expect(segment.pathname).toBe('/api/raw/hls/a%20b/seg%200.m4s');
    expect(await (await request(segment.pathname)).text()).toBe('segment');
  });

  it('GET /api/raw refuses a missing file and a folder with 404', async () => {
    for (const path of ['none.png', 'img']) {
      const response = await request(`/api/raw/${path}`);
      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({ code: 'HOST_FILE_NOT_FOUND' });
    }
  });

  it.each([
    ['list.m3u8', 'application/vnd.apple.mpegurl'],
    ['seg0.m4s', 'video/iso.segment'],
    ['a.flac', 'audio/flac'],
    ['a.m4a', 'audio/mp4'],
    ['a.aac', 'audio/aac'],
    ['a.opus', 'audio/ogg'],
    ['v.m4v', 'video/mp4'],
    ['v.mov', 'video/quicktime'],
    ['v.mkv', 'video/x-matroska'],
    ['V.MKV', 'video/x-matroska'],
    ['seg0.ts', 'text/plain; charset=utf-8'],
  ])('GET /api/raw/%s sends it as %s', async (path, type) => {
    writeFiles(root, { [path]: 'x' });
    const response = await request(`/api/raw/${path}`);
    expect(response.headers.get('content-type')).toBe(type);
    await response.arrayBuffer();
  });

  describe('GET /api/raw/<path> in ranges', () => {
    const ranged = (path: string, range: string) => request(path, { headers: { range } });

    it('says it takes ranges on every answer, a refusal’s too', async () => {
      const answers = [
        await request('/api/raw/img/dot.png'),
        await ranged('/api/raw/img/dot.png', 'bytes=0-1'),
        await ranged('/api/raw/img/dot.png', 'bytes=9-'),
        await request('/api/raw/none.png'),
        await request('/api/raw/'),
        await request('/api/raw/a.md', { headers: { 'sec-fetch-dest': 'script' } }),
      ];
      expect(answers.map((answer) => answer.status)).toEqual([200, 206, 416, 404, 400, 403]);
      for (const answer of answers) {
        expect(answer.headers.get('accept-ranges')).toBe('bytes');
        await answer.arrayBuffer();
      }
    });

    it.each([
      ['bytes=0-1', [0x89, 0x50], 'bytes 0-1/4'],
      ['bytes=1-', [0x50, 0, 7], 'bytes 1-3/4'],
      ['bytes=-2', [0, 7], 'bytes 2-3/4'],
      ['bytes=2-99', [0, 7], 'bytes 2-3/4'],
    ])('answers %s with 206 and that part', async (range, bytes, contentRange) => {
      const response = await ranged('/api/raw/img/dot.png', range);
      expect(response.status).toBe(206);
      expect(response.headers.get('content-range')).toBe(contentRange);
      expect(response.headers.get('content-length')).toBe(String(bytes.length));
      expect(response.headers.get('content-type')).toBe('image/png');
      expect(response.headers.get('content-security-policy')).toBe('sandbox');
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array(bytes));
    });

    it('answers a media element’s first ask, bytes=0-, with 206 and the whole file', async () => {
      const response = await request('/api/raw/img/dot.png', {
        headers: { range: 'bytes=0-', 'sec-fetch-dest': 'video', 'sec-fetch-site': 'same-origin' },
      });
      expect(response.status).toBe(206);
      expect(response.headers.get('content-range')).toBe('bytes 0-3/4');
      expect((await response.arrayBuffer()).byteLength).toBe(4);
    });

    it.each(['bytes=4-', 'bytes=4-10', 'bytes=-0'])(
      'answers %s, past the end, with 416 and the size',
      async (range) => {
        const response = await ranged('/api/raw/img/dot.png', range);
        expect(response.status).toBe(416);
        expect(response.headers.get('content-range')).toBe('bytes */4');
        expect(await response.json()).toEqual({
          ok: false,
          code: 'HOST_RANGE_NOT_SATISFIABLE',
          message: expect.any(String),
        });
      }
    );

    it('answers any range of an empty file with 416', async () => {
      writeFiles(root, { 'empty.txt': '' });
      const response = await ranged('/api/raw/empty.txt', 'bytes=0-');
      expect(response.status).toBe(416);
      expect(response.headers.get('content-range')).toBe('bytes */0');
      await response.arrayBuffer();
    });

    it.each(['bytes=0-0,2-3', 'bytes=0-0, 2-3', 'bytes=3-1', 'bytes=x-y', 'lines=1-2', 'bytes='])(
      'answers %s with the whole file, as if no range were asked',
      async (range) => {
        const response = await ranged('/api/raw/img/dot.png', range);
        expect(response.status).toBe(200);
        expect(response.headers.get('content-range')).toBeNull();
        expect(response.headers.get('content-length')).toBe('4');
        expect(new Uint8Array(await response.arrayBuffer())).toEqual(
          new Uint8Array([0x89, 0x50, 0, 7])
        );
      }
    );

    it('reads a range of a file larger than one read, across the reads', async () => {
      // A stream reads 64 KiB at a time: this file is several reads long.
      const bytes = new Uint8Array(300 * 1024);
      for (let i = 0; i < bytes.length; i += 1) bytes[i] = (i * 7919 + (i >> 8)) % 251;
      writeFiles(root, { 'big.webm': bytes });
      for (const [range, start, end] of [
        ['bytes=65000-200000', 65000, 200000],
        ['bytes=131072-', 131072, bytes.length - 1],
        ['bytes=-70000', bytes.length - 70000, bytes.length - 1],
      ] as const) {
        const response = await ranged('/api/raw/big.webm', range);
        expect(response.status).toBe(206);
        expect(response.headers.get('content-type')).toBe('video/webm');
        expect(response.headers.get('content-range')).toBe(`bytes ${start}-${end}/${bytes.length}`);
        expect(response.headers.get('content-length')).toBe(String(end - start + 1));
        expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes.slice(start, end + 1));
      }
    });
  });

  describe('GET /api/raw/<path> kept by the browser', () => {
    const etagOf = async (path: string): Promise<string> => {
      const response = await request(path);
      await response.arrayBuffer();
      return response.headers.get('etag')!;
    };
    /** The file's time moved on, as any write moves it, by a second so no clock can miss it. */
    const touched = (path: string) => {
      const later = new Date(Date.now() + 1000);
      utimesSync(join(root, path), later, later);
    };

    it('sends a validator and lets the browser keep the file if it asks first, whole or in a range', async () => {
      for (const response of [
        await request('/api/raw/img/dot.png'),
        await request('/api/raw/img/dot.png', { headers: { range: 'bytes=1-2' } }),
      ]) {
        expect(response.headers.get('etag')).toMatch(/^"[0-9a-f]+-[0-9a-f]+"$/);
        expect(response.headers.get('cache-control')).toBe('no-cache');
        await response.arrayBuffer();
      }
    });

    it('keeps every refusal, and every other route, from being kept', async () => {
      const refusals = [
        await request('/api/raw/none.png'),
        await request('/api/raw/img/dot.png', { headers: { range: 'bytes=9-' } }),
        await request('/api/raw/a.md', { headers: { 'sec-fetch-dest': 'script' } }),
        await request('/api/raw/%ZZ'),
      ];
      expect(refusals.map((response) => response.status)).toEqual([404, 416, 403, 400]);
      for (const response of [...refusals, await request('/api/file?path=a.md')]) {
        expect(response.headers.get('cache-control')).toBe('no-store');
        // The 416 names the file's validator, so an empty file can be written against.
        expect(response.headers.get('etag')).toBe(
          response.status === 416 ? await etagOf('/api/raw/img/dot.png') : null
        );
        await response.arrayBuffer();
      }
    });

    it('answers 304, with no body, while the file is the one the browser kept', async () => {
      const etag = await etagOf('/api/raw/img/dot.png');
      for (const asked of [etag, `W/${etag}`, `"other", ${etag}`, '*']) {
        const response = await request('/api/raw/img/dot.png', {
          headers: { 'if-none-match': asked, range: 'bytes=0-1' },
        });
        expect(response.status).toBe(304);
        expect(response.headers.get('etag')).toBe(etag);
        expect(response.headers.get('cache-control')).toBe('no-cache');
        expect(response.headers.get('accept-ranges')).toBe('bytes');
        expect(response.headers.get('content-security-policy')).toBe('sandbox');
        expect((await response.arrayBuffer()).byteLength).toBe(0);
      }
    });

    it('sends the file again, under a new validator, once it has changed on disk', async () => {
      const etag = await etagOf('/api/raw/img/dot.png');
      writeFiles(root, { 'img/dot.png': new Uint8Array([1, 2, 3, 4, 5]) });
      const changed = await request('/api/raw/img/dot.png', { headers: { 'if-none-match': etag } });
      expect(changed.status).toBe(200);
      expect(changed.headers.get('etag')).not.toBe(etag);
      expect(new Uint8Array(await changed.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4, 5]));

      // The same bytes, their time moved on: another file to the browser, and sent again.
      const before = changed.headers.get('etag')!;
      touched('img/dot.png');
      const again = await request('/api/raw/img/dot.png', { headers: { 'if-none-match': before } });
      expect(again.status).toBe(200);
      expect(again.headers.get('etag')).not.toBe(before);
      await again.arrayBuffer();
    });

    it('answers a range under If-Range only for the file it names, and the whole file otherwise', async () => {
      const etag = await etagOf('/api/raw/img/dot.png');
      const same = await request('/api/raw/img/dot.png', {
        headers: { range: 'bytes=1-2', 'if-range': etag },
      });
      expect(same.status).toBe(206);
      expect(new Uint8Array(await same.arrayBuffer())).toEqual(new Uint8Array([0x50, 0]));

      touched('img/dot.png');
      for (const ifRange of [etag, `W/${etag}`, 'Wed, 21 Oct 2026 07:28:00 GMT']) {
        const other = await request('/api/raw/img/dot.png', {
          headers: { range: 'bytes=1-2', 'if-range': ifRange },
        });
        expect(other.status).toBe(200);
        expect(other.headers.get('content-range')).toBeNull();
        expect(new Uint8Array(await other.arrayBuffer())).toEqual(
          new Uint8Array([0x89, 0x50, 0, 7])
        );
      }
    });
  });

  it('PUT /api/files writes and answers the versions', async () => {
    const base = versionOf(Buffer.from('# A\n'));
    const response = await put([
      { kind: 'write', path: 'a.md', content: '# A2\n', base },
      { kind: 'create', path: 'new/c.md', content: 'c' },
      { kind: 'move', from: 'img/dot.png', path: 'dot.png' },
      { kind: 'delete', path: 'docs/b.md' },
    ]);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      versions: {
        'a.md': versionOf(Buffer.from('# A2\n')),
        'new/c.md': versionOf(Buffer.from('c')),
        'dot.png': versionOf(new Uint8Array([0x89, 0x50, 0, 7])),
      },
    });
    expect(readFileSync(join(root, 'a.md'), 'utf8')).toBe('# A2\n');
  });

  it.each([
    [
      'a missing file',
      [{ kind: 'write', path: 'none.md', content: '' }],
      404,
      'HOST_FILE_NOT_FOUND',
    ],
    [
      'a stale base',
      [{ kind: 'write', path: 'a.md', content: '', base: 'old' }],
      409,
      'HOST_FILE_CHANGED',
    ],
    ['a taken path', [{ kind: 'create', path: 'a.md', content: '' }], 409, 'HOST_PATH_EXISTS'],
    [
      'a path outside',
      [{ kind: 'create', path: '../x.md', content: '' }],
      400,
      'HOST_PATH_OUTSIDE_ROOT',
    ],
    ['a malformed change', [{ kind: 'write', path: 'a.md' }], 400, 'HOST_BAD_REQUEST'],
  ])('PUT /api/files refuses %s with %i', async (_what, changes, status, code) => {
    const response = await put(changes);
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ ok: false, code, message: expect.any(String) });
    expect(readFileSync(join(root, 'a.md'), 'utf8')).toBe('# A\n');
  });

  it('PUT /api/files refuses a body that is not JSON, or has no changes', async () => {
    for (const body of ['not json', '{}', '{"changes":{}}', 'null']) {
      const response = await request('/api/files', { method: 'PUT', headers: { origin }, body });
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ code: 'HOST_BAD_REQUEST' });
    }
  });

  it('GET /api/status answers {} outside a repository', async () => {
    expect(await (await request('/api/status')).json()).toEqual({});
  });

  it('GET /api/root names the folder, with a hash of its real path as the id', async () => {
    expect(await (await request('/api/root')).json()).toEqual({
      name: 'served',
      id: createHash('sha256').update(root).digest('hex'),
    });
  });

  it('GET / answers HOST_NO_ROUTE when the host is given no page', async () => {
    const response = await request('/');
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: 'HOST_NO_ROUTE' });
  });

  it('answers 404 for no route and 405 for a method a route does not take', async () => {
    expect((await request('/api/nothing')).status).toBe(404);
    const response = await request('/api/list', { method: 'DELETE', headers: { origin } });
    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('GET');
  });
});

describe('the request checks', () => {
  beforeEach(() => void start());

  it.each([['127.0.0.1:5199'], ['localhost:5199'], ['LOCALHOST:5199']])(
    'answers Host %s',
    async (value) => {
      expect((await request('/api/root', { headers: { host: value } })).status).toBe(200);
    }
  );

  it.each([
    ['another name', 'evil.example:5199'],
    ['another port', '127.0.0.1:5200'],
    ['localhost on another port', 'localhost:5200'],
    ['no port', '127.0.0.1'],
    ['a name that ends like ours', 'evil.127.0.0.1:5199'],
    ['an address that starts like ours', '127.0.0.1.nip.io:5199'],
    ['a user part', 'evil@127.0.0.1:5199'],
  ])('refuses %s in Host with 403, for reads and writes', async (_what, value) => {
    for (const response of [
      await request('/api/file?path=a.md', { headers: { host: value } }),
      await put([{ kind: 'write', path: 'a.md', content: 'x' }], { origin, host: value }),
    ]) {
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ code: 'HOST_FORBIDDEN' });
    }
    expect(readFileSync(join(root, 'a.md'), 'utf8')).toBe('# A\n');
  });

  it.each([
    ['no Origin', {}],
    ['an Origin of null', { origin: 'null' }],
    ['another port', { origin: 'http://127.0.0.1:5200' }],
    ['another scheme', { origin: 'https://127.0.0.1:5199' }],
    ['another site', { origin: 'https://evil.example' }],
    ['a trailing slash', { origin: `${origin}/` }],
  ])('refuses a PUT with %s', async (_what, headers: Record<string, string>) => {
    const response = await put([{ kind: 'write', path: 'a.md', content: 'x' }], headers);
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: 'HOST_FORBIDDEN' });
    expect(readFileSync(join(root, 'a.md'), 'utf8')).toBe('# A\n');
  });

  it('takes a PUT from the origin, or from its localhost twin (the same server)', async () => {
    expect((await put([{ kind: 'write', path: 'a.md', content: '1' }], { origin })).status).toBe(
      200
    );
    const twin = { origin: 'http://localhost:5199', host: 'localhost:5199' };
    expect((await put([{ kind: 'write', path: 'a.md', content: '2' }], twin)).status).toBe(200);
  });

  it('refuses a read that another origin started', async () => {
    const response = await request('/api/file?path=a.md', {
      headers: { origin: 'https://evil.example' },
    });
    expect(response.status).toBe(403);
  });

  it('refuses what another site started by Sec-Fetch-Site, except a navigation', async () => {
    const fetchFrom = (site: string, mode: string) =>
      request('/api/raw/img/dot.png', {
        headers: { 'sec-fetch-site': site, 'sec-fetch-mode': mode },
      });
    expect((await fetchFrom('cross-site', 'no-cors')).status).toBe(403);
    expect((await fetchFrom('same-site', 'cors')).status).toBe(403);
    expect((await fetchFrom('same-origin', 'cors')).status).toBe(200);
    expect((await fetchFrom('none', 'navigate')).status).toBe(200);
    expect((await fetchFrom('cross-site', 'navigate')).status).toBe(200);
  });

  it('gives their refusals 403 by their codes, as a refusal without a status is given', () => {
    expect(statusFor('HOST_FORBIDDEN')).toBe(403);
    expect(statusFor('HOST_TOKEN_REQUIRED')).toBe(403);
    expect(refusal({ ok: false, code: 'HOST_FORBIDDEN', message: 'Not from here.' }).status).toBe(
      403
    );
  });
});

describe('events', () => {
  async function listen() {
    const response = await request('/api/events');
    expect(response.headers.get('content-type')).toBe('text/event-stream; charset=utf-8');
    const events = eventReader(response);
    await events.opened;
    return events;
  }

  it('sends changed for a file written outside the server', async () => {
    await start().ready();
    const events = await listen();
    writeFileSync(join(root, 'a.md'), 'edited elsewhere');
    expect(await events.next()).toEqual({ type: 'changed', paths: ['a.md'] });
    await events.close();
  });

  it('keeps reporting a file an editor replaced by a rename', async () => {
    await start().ready();
    const events = await listen();
    writeFileSync(join(root, 'docs', '.b.md.swp'), 'new');
    renameSync(join(root, 'docs', '.b.md.swp'), join(root, 'docs', 'b.md'));
    expect(await events.next()).toEqual({ type: 'changed', paths: ['docs/b.md'] });
    writeFileSync(join(root, 'docs', 'b.md'), 'again, in place');
    expect(await events.next()).toEqual({ type: 'changed', paths: ['docs/b.md'] });
    await events.close();
  });

  it('sends listed and changed when files appear and go, in new folders too', async () => {
    await start().ready();
    const events = await listen();
    writeFiles(root, { 'new/deeper/c.md': 'c' });
    expect(await events.next((e) => e.type === 'listed')).toEqual({ type: 'listed' });
    expect(await events.next()).toEqual({ type: 'changed', paths: ['new/deeper/c.md'] });

    // The new folder is watched now.
    writeFileSync(join(root, 'new', 'deeper', 'c.md'), 'edited');
    expect(await events.next()).toEqual({ type: 'changed', paths: ['new/deeper/c.md'] });

    rmSync(join(root, 'new'), { recursive: true });
    expect(await events.next((e) => e.type === 'listed')).toEqual({ type: 'listed' });
    expect(await events.next()).toEqual({ type: 'changed', paths: ['new/deeper/c.md'] });
    await events.close();
  });

  it('passes over ignored files and git’s own folder', async () => {
    const env = gitEnv(folder.path);
    const repo = join(folder.path, 'repo');
    makeRepository(repo, env, { '.gitignore': '*.log\n', 'a.md': 'a' });
    await start(repo, env).ready();
    const events = await listen();
    writeFileSync(join(repo, 'debug.log'), 'ignored');
    writeFileSync(join(repo, '.git', 'description'), 'git’s own');
    writeFileSync(join(repo, 'a.md'), 'tracked');
    expect(await events.next()).toEqual({ type: 'changed', paths: ['a.md'] });
    await events.close();
  });

  it('sends changed for the server’s own write too (the page compares versions)', async () => {
    await start().ready();
    const events = await listen();
    expect((await put([{ kind: 'write', path: 'a.md', content: 'mine' }])).status).toBe(200);
    expect(await events.next()).toEqual({ type: 'changed', paths: ['a.md'] });
    await events.close();
  });

  it('ends the stream when the host closes', async () => {
    await start().ready();
    const response = await request('/api/events');
    const reader = response.body!.getReader();
    await reader.read();
    await host.close();
    expect((await reader.read()).done).toBe(true);
  });
});

describe('git', () => {
  let env: NodeJS.ProcessEnv;
  let repo: string;

  beforeEach(() => {
    env = gitEnv(folder.path);
    repo = join(folder.path, 'repo');
    makeRepository(repo, env, { 'a.md': 'a\n', 'docs/b.md': 'b\n', 'sub/s.md': 's\n' });
  });

  async function listen() {
    const events = eventReader(await request('/api/events'));
    await events.opened;
    return events;
  }

  const json = async (path: string): Promise<unknown> => (await request(path)).json();

  it('GET /api/git, /api/changes, /api/base and /api/status in a repository', async () => {
    await start(repo, env).ready();
    writeFileSync(join(repo, 'a.md'), 'edited\n');
    writeFiles(repo, { 'n.md': 'n' });
    expect((await put([{ kind: 'move', from: 'docs/b.md', path: 'docs/c.md' }])).status).toBe(200);
    rmSync(join(repo, 'sub', 's.md'));

    expect(await json('/api/git')).toEqual({ state: 'repository', branch: 'main' });
    expect(await json('/api/changes')).toEqual({
      ok: true,
      changes: [
        { path: 'a.md', status: 'changed' },
        { path: 'docs/c.md', status: 'moved', from: 'docs/b.md' },
        { path: 'n.md', status: 'new' },
        { path: 'sub/s.md', status: 'deleted' },
      ],
    });
    expect(await json('/api/status')).toEqual({
      'a.md': 'changed',
      'docs/c.md': 'moved',
      'n.md': 'new',
      'sub/s.md': 'deleted',
    });
    expect(await json('/api/base?path=a.md')).toEqual({ ok: true, text: 'a\n' });
    expect(await json('/api/base?path=docs%2Fc.md')).toEqual({ ok: true, text: 'b\n' });
    const missing = await request('/api/base?path=n.md');
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({ ok: false, code: 'HOST_FILE_NOT_FOUND' });
  });

  it('a served subfolder answers its own paths', async () => {
    await start(join(repo, 'sub'), env).ready();
    writeFileSync(join(repo, 'a.md'), 'edited outside the served folder\n');
    writeFileSync(join(repo, 'sub', 's.md'), 'edited\n');
    expect(await json('/api/changes')).toEqual({
      ok: true,
      changes: [{ path: 's.md', status: 'changed' }],
    });
    expect(await json('/api/base?path=s.md')).toEqual({ ok: true, text: 's\n' });
  });

  function post(body: unknown, headers: Record<string, string> = { origin }): Promise<Response> {
    return request('/api/commit', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  }

  it('POST /api/commit commits the chosen paths, answers the commit, and sends status', async () => {
    await start(repo, env).ready();
    const events = await listen();
    writeFileSync(join(repo, 'a.md'), 'edited\n');
    writeFileSync(join(repo, 'docs', 'b.md'), 'not chosen\n');
    expect((await put([{ kind: 'move', from: 'sub/s.md', path: 'sub/t.md' }])).status).toBe(200);
    await events.next((e) => e.type === 'status');

    const response = await post({ paths: ['a.md', 'sub/t.md'], message: 'From the page' });
    expect(response.status).toBe(200);
    const answer = (await response.json()) as { ok: boolean; commit: string; short: string };
    expect(answer).toEqual({
      ok: true,
      commit: git(repo, env, 'rev-parse', 'HEAD').trim(),
      short: git(repo, env, 'rev-parse', '--short', 'HEAD').trim(),
      branch: 'main',
    });
    expect(
      git(repo, env, 'show', '--format=%s', '--name-status', 'HEAD').trim().split('\n')
    ).toEqual(['From the page', '', 'M\ta.md', 'R100\tsub/s.md\tsub/t.md']);
    expect(await events.next((e) => e.type === 'status')).toEqual({ type: 'status' });
    expect(await json('/api/status')).toEqual({ 'docs/b.md': 'changed' });
    await events.close();
  });

  it('POST /api/commit refuses by code and status, and needs the origin', async () => {
    await start(repo, env).ready();
    writeFileSync(join(repo, 'a.md'), 'edited\n');
    const cases: Array<[body: unknown, status: number, code: string]> = [
      ['not json', 400, 'HOST_BAD_REQUEST'],
      [{ paths: 'a.md', message: 'm' }, 400, 'HOST_BAD_REQUEST'],
      [{ paths: [], message: 'm' }, 400, 'HOST_COMMIT_NO_PATHS'],
      [{ paths: ['a.md'], message: '' }, 400, 'HOST_COMMIT_NO_MESSAGE'],
      [{ paths: ['../x'], message: 'm' }, 400, 'HOST_PATH_OUTSIDE_ROOT'],
      [{ paths: ['docs/b.md'], message: 'm' }, 409, 'HOST_NOT_CHANGED'],
      [{ paths: ['a.md'], message: 'm', branch: 'a..b' }, 400, 'HOST_BRANCH_INVALID'],
      [{ paths: ['a.md'], message: 'm', branch: 'main' }, 409, 'HOST_BRANCH_EXISTS'],
      [{ paths: ['a.md'], message: 'm', onBranch: 3 }, 400, 'HOST_BAD_REQUEST'],
      [{ paths: ['a.md'], message: 'm', onBranch: 'elsewhere' }, 409, 'HOST_BRANCH_MOVED'],
    ];
    for (const [body, status, code] of cases) {
      const response = await post(body);
      expect({ body, status: response.status }).toEqual({ body, status });
      expect(await response.json()).toMatchObject({ ok: false, code });
    }
    git(repo, env, 'switch', '-q', '--detach');
    const detached = await post({ paths: ['a.md'], message: 'm' });
    expect(detached.status).toBe(409);
    expect(await detached.json()).toMatchObject({ code: 'HOST_DETACHED_HEAD' });
    expect((await post({ paths: ['a.md'], message: 'm' }, {})).status).toBe(403);
    expect((await request('/api/commit')).status).toBe(405);
    expect(git(repo, env, 'rev-list', '--count', '--all')).toBe('1\n');
  });

  it('POST /api/commit answers git’s failure as HOST_GIT_FAILED (422)', async () => {
    const hook = join(repo, '.git', 'hooks', 'pre-commit');
    writeFileSync(hook, `#!/bin/sh\necho '<b>no</b> & "quotes"' >&2\nexit 1\n`);
    chmodSync(hook, 0o755);
    await start(repo, env).ready();
    writeFileSync(join(repo, 'a.md'), 'edited\n');
    const response = await post({ paths: ['a.md'], message: 'm' });
    expect(response.status).toBe(422);
    const body = (await response.json()) as { code: string; message: string };
    expect(body.code).toBe('HOST_GIT_FAILED');
    expect(body.message).toContain('<b>no</b> & "quotes"');
  });

  it('outside a repository the routes refuse with 409, and /api/git says why', async () => {
    await start().ready();
    expect(await json('/api/git')).toEqual({ state: 'no-repository', branch: null });
    for (const route of ['/api/changes', '/api/base?path=a.md']) {
      const response = await request(route);
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({ ok: false, code: 'HOST_NOT_A_REPOSITORY' });
    }
    const commit = await post({ paths: ['a.md'], message: 'm' });
    expect(commit.status).toBe(409);
    expect(await commit.json()).toMatchObject({ ok: false, code: 'HOST_NOT_A_REPOSITORY' });
  });

  it('with git off the PATH a repository is served, walked, written, and says so', async () => {
    const noGit = { ...env, PATH: join(folder.path, 'no-bin') };
    expect((await start(repo, noGit).ready()).listing).toBe('walk');
    expect(await json('/api/git')).toEqual({ state: 'no-git', branch: null });
    const response = await request('/api/changes');
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: 'HOST_GIT_NOT_FOUND' });
    const commit = await post({ paths: ['a.md'], message: 'm' });
    expect(commit.status).toBe(409);
    expect(await commit.json()).toMatchObject({ code: 'HOST_GIT_NOT_FOUND' });
    expect(await json('/api/status')).toEqual({});
    expect((await put([{ kind: 'move', from: 'a.md', path: 'moved.md' }])).status).toBe(200);
    expect(git(repo, env, 'diff', '--cached', '--name-status')).toBe('');
    const listed = (await json('/api/list')) as { nodes: { path: string }[] };
    expect(listed.nodes.map((n) => n.path)).toContain('moved.md');
  });

  it('sends status when the host stages, and after a commit or a stage in a terminal', async () => {
    await start(repo, env).ready();
    const events = await listen();
    expect((await put([{ kind: 'delete', path: 'a.md' }])).status).toBe(200);
    expect(await events.next((e) => e.type === 'status')).toEqual({ type: 'status' });

    git(repo, env, 'commit', '-q', '-m', 'delete a');
    expect(await events.next((e) => e.type === 'status')).toEqual({ type: 'status' });
    expect(await json('/api/status')).toEqual({});

    writeFileSync(join(repo, 'docs', 'b.md'), 'edited\n');
    git(repo, env, 'add', 'docs/b.md');
    expect(await events.next((e) => e.type === 'status')).toEqual({ type: 'status' });
    git(repo, env, 'switch', '-q', '-c', 'elsewhere');
    expect(await events.next((e) => e.type === 'status')).toEqual({ type: 'status' });
    await events.close();
  });

  it('reading the status after a status event raises no other (no loop)', async () => {
    await start(repo, env).ready();
    const events = await listen();
    expect((await put([{ kind: 'move', from: 'a.md', path: 'b.md' }])).status).toBe(200);
    expect(await events.next((e) => e.type === 'status')).toEqual({ type: 'status' });
    // What the page does on that event, a few times over.
    for (let i = 0; i < 3; i += 1) {
      await json('/api/status');
      await json('/api/changes');
      await json('/api/base?path=b.md');
    }
    await expect(events.next((e) => e.type === 'status', 1500)).rejects.toThrow(
      /no matching event/
    );
    await events.close();
  });

  it('watches git’s own folder for a served subfolder and for a worktree', async () => {
    await start(join(repo, 'sub'), env).ready();
    let events = await listen();
    git(repo, env, 'rm', '-q', 'a.md');
    expect(await events.next((e) => e.type === 'status')).toEqual({ type: 'status' });
    await events.close();
    await host.close();

    const tree = join(folder.path, 'tree');
    git(repo, env, 'worktree', 'add', '-q', '-b', 'side', tree);
    await start(tree, env).ready();
    events = await listen();
    expect((await put([{ kind: 'delete', path: 'docs/b.md' }])).status).toBe(200);
    expect(await events.next((e) => e.type === 'status')).toEqual({ type: 'status' });
    expect(git(tree, env, 'diff', '--cached', '--name-status')).toBe('D\tdocs/b.md\n');
    expect(await json('/api/git')).toEqual({ state: 'repository', branch: 'side' });
    await events.close();
  });
});

describe('the token', () => {
  // As `runCli` makes it: 32 random bytes, base64url.
  const token = 'Zm9yIHRoZSBydW4sIGFuZCBmb3Igbm90aGluZyBlbHNl';
  const words =
    'Open the address the `surfaces` command printed in its terminal. Each address opens the ' +
    'page once: for a new one, press Enter in that terminal, or start the command again.';
  const used =
    'This address has been used, or it is from an earlier run. Each address the `surfaces` ' +
    'command prints opens the page once. For a new one, press Enter in the terminal where it ' +
    'runs, or start it again.\n';
  const cookie = `surfaces-5199=${token}`;
  const setCookie = `${cookie}; HttpOnly; SameSite=Strict; Path=/`;
  let repo: string;
  let env: NodeJS.ProcessEnv;
  let codes: OneTimeCodes;

  beforeEach(() => {
    env = gitEnv(folder.path);
    repo = join(folder.path, 'repo');
    makeRepository(repo, env, { 'a.md': '# A\n', 'img/dot.png': 'png' });
    writeFiles(folder.path, {
      'client/index.html': '<!doctype html><title>the page</title>',
      'client/assets/index-abc.js': 'console.log(1)',
    });
    codes = createOneTimeCodes();
    host = createHost({
      root: repo,
      origin,
      token,
      codes,
      env,
      warn: () => undefined,
      page: createStaticPage(join(folder.path, 'client')),
    });
  });

  /** Every route the checklist names, as the page would send it but for the token. */
  const everyRoute = (headers: Record<string, string> = {}, content = 'over') =>
    [
      ['GET /', () => request('/', { headers })],
      ['GET a page asset', () => request('/assets/index-abc.js', { headers })],
      ['GET /api/list', () => request('/api/list', { headers })],
      ['GET /api/file', () => request('/api/file?path=a.md', { headers })],
      ['GET /api/raw', () => request('/api/raw/img/dot.png', { headers })],
      ['GET /api/events', () => request('/api/events', { headers })],
      [
        'PUT /api/files',
        () => put([{ kind: 'write', path: 'a.md', content }], { origin, ...headers }),
      ],
      [
        'POST /api/commit',
        () =>
          request('/api/commit', {
            method: 'POST',
            headers: { origin, 'content-type': 'application/json', ...headers },
            body: JSON.stringify({ paths: ['a.md'], message: 'm' }),
          }),
      ],
    ] as const;

  it('refuses a request with no token on every route: JSON under /api/, a plain page else', async () => {
    writeFileSync(join(repo, 'a.md'), 'edited\n');
    for (const [what, send] of everyRoute()) {
      const response = await send();
      expect({ what, status: response.status }).toEqual({ what, status: 403 });
      if (what.includes('/api/')) {
        expect(await response.json()).toEqual({
          ok: false,
          code: 'HOST_TOKEN_REQUIRED',
          message: words,
        });
      } else {
        expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
        const body = await response.text();
        expect(body).toBe(`${words}\n`);
        expect(body).not.toContain('repo');
      }
    }
    expect(readFileSync(join(repo, 'a.md'), 'utf8')).toBe('edited\n');
    expect(git(repo, env, 'rev-list', '--count', '--all')).toBe('1\n');
  });

  it('answers every route with the cookie, or with Authorization: Bearer', async () => {
    const carried: Record<string, string>[] = [
      { cookie },
      { cookie: `theme=dark; ${cookie}; other=1` },
      { authorization: `Bearer ${token}` },
    ];
    for (const [i, headers] of carried.entries()) {
      // Each round writes and commits something new.
      for (const [what, send] of everyRoute(headers, `round ${i}\n`)) {
        const response = await send();
        expect({ what, status: response.status }).toEqual({ what, status: 200 });
        await response.body?.cancel();
      }
    }
  });

  it.each([
    ['a wrong cookie', { cookie: 'surfaces-5199=not-the-token' }],
    ['the token under another port’s cookie', { cookie: `surfaces-5200=${token}` }],
    ['a wrong Bearer', { authorization: 'Bearer not-the-token' }],
    ['the token in another scheme', { authorization: `Basic ${token}` }],
    ['the token with a character more', { authorization: `Bearer ${token}x` }],
    ['the token with a character less', { cookie: `surfaces-5199=${token.slice(0, -1)}` }],
  ])('refuses %s', async (_what, headers: Record<string, string>) => {
    const response = await request('/api/list', { headers });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: 'HOST_TOKEN_REQUIRED' });
  });

  it('exchanges a printed address’s code for the cookie, and redirects without it', async () => {
    const code = codes.issue();
    expect(code).not.toBe(token);
    const response = await request(`/?code=${code}`);
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/');
    expect(response.headers.get('set-cookie')).toBe(setCookie);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    // The cookie it set opens the page.
    const page = await request('/', { headers: { cookie } });
    expect(await page.text()).toContain('<title>the page</title>');
  });

  it('takes a code once: the second time, without the cookie, it is refused and sets nothing', async () => {
    const code = codes.issue();
    expect((await request(`/?code=${code}`)).status).toBe(303);
    for (const method of ['GET', 'HEAD']) {
      // A request that is not a GET carries the page's Origin, as the checks ask.
      const again = await request(`/?code=${code}`, { method, headers: { origin } });
      expect(again.status).toBe(403);
      expect(again.headers.get('set-cookie')).toBeNull();
      expect(again.headers.get('location')).toBeNull();
      expect(again.headers.get('content-type')).toBe('text/plain; charset=utf-8');
      if (method === 'GET') expect(await again.text()).toBe(used);
    }
  });

  it('redirects a used code that comes with the token (a reload), and sets nothing new', async () => {
    const code = codes.issue();
    expect((await request(`/?code=${code}`)).status).toBe(303);
    const carried: Record<string, string>[] = [{ cookie }, { authorization: `Bearer ${token}` }];
    for (const headers of carried) {
      const reload = await request(`/?code=${code}&a=1`, { headers });
      expect(reload.status).toBe(303);
      expect(reload.headers.get('location')).toBe('/?a=1');
      expect(reload.headers.get('set-cookie')).toBeNull();
    }
    // A wrong cookie is no cookie.
    const wrong = await request(`/?code=${code}`, {
      headers: { cookie: 'surfaces-5199=not-the-token' },
    });
    expect(wrong.status).toBe(403);
    expect(await wrong.text()).toBe(used);
  });

  it('refuses a code it never issued as it refuses a used one', async () => {
    for (const sent of ['wrong', '', token]) {
      const response = await request(`/?code=${encodeURIComponent(sent)}`);
      expect(response.status).toBe(403);
      expect(response.headers.get('set-cookie')).toBeNull();
      expect(await response.text()).toBe(used);
    }
  });

  it('spends a code as it answers, a code issued since the last one included', async () => {
    const first = codes.issue();
    const second = codes.issue();
    expect((await request(`/?code=${second}`)).status).toBe(303);
    expect((await request(`/?code=${second}`)).status).toBe(403);
    // Earlier codes stay good until they are used.
    expect((await request(`/?code=${first}`)).headers.get('set-cookie')).toBe(setCookie);
    expect((await request(`/?code=${first}`)).status).toBe(403);
  });

  it(`keeps at most ${MAX_UNSPENT_CODES} codes unspent, dropping the oldest`, async () => {
    const issued = Array.from({ length: MAX_UNSPENT_CODES + 1 }, () => codes.issue());
    expect(new Set(issued).size).toBe(issued.length);
    expect((await request(`/?code=${issued[0]}`)).status).toBe(403);
    for (const code of issued.slice(1)) {
      expect((await request(`/?code=${code}`)).status).toBe(303);
    }
  });

  it('keeps the rest of the address, as sent, and takes a HEAD too', async () => {
    const code = codes.issue();
    const response = await request(`/assets/index-abc.js?a=1&code=${code}&b=x%20y+z&code=2`);
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/assets/index-abc.js?a=1&b=x%20y+z');
    const head = await request(`/?code=${codes.issue()}`, { method: 'HEAD', headers: { origin } });
    expect(head.status).toBe(303);
    expect(head.headers.get('set-cookie')).toBe(setCookie);
  });

  it('redirects to a path of this host, however many slashes the address began with', async () => {
    const response = await request(`//elsewhere.example/?code=${codes.issue()}`);
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/elsewhere.example/');
  });

  it('takes a code only for the page: under /api/ it is not read, and stays unspent', async () => {
    const code = codes.issue();
    for (const path of [`/api/list?code=${code}`, `/api/raw/a.md?code=${code}`]) {
      const response = await request(path);
      expect(response.status).toBe(403);
      expect(response.headers.get('set-cookie')).toBeNull();
      expect(await response.json()).toMatchObject({ code: 'HOST_TOKEN_REQUIRED' });
    }
    expect((await request(`/?code=${code}`)).headers.get('set-cookie')).toBe(setCookie);
  });

  it('takes the token in no address: ?token= is no exchange, and the token is no code', async () => {
    const carried: Record<string, string>[] = [{}, { cookie: 'surfaces-5199=not-the-token' }];
    for (const headers of carried) {
      const old = await request(`/?token=${token}`, { headers });
      expect(old.status).toBe(403);
      expect(old.headers.get('set-cookie')).toBeNull();
      expect(await old.text()).toBe(`${words}\n`);
    }
    const asCode = await request(`/?code=${token}`);
    expect(asCode.status).toBe(403);
    expect(asCode.headers.get('set-cookie')).toBeNull();
    const api = await request(`/api/list?token=${token}`);
    expect(api.status).toBe(403);
    expect(await api.json()).toMatchObject({ code: 'HOST_TOKEN_REQUIRED' });
  });

  it('takes a code for no token: as Bearer or as the cookie it is refused', async () => {
    const code = codes.issue();
    const carried: Record<string, string>[] = [
      { authorization: `Bearer ${code}` },
      { cookie: `surfaces-5199=${code}` },
    ];
    for (const headers of carried) {
      const response = await request('/api/list', { headers });
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ code: 'HOST_TOKEN_REQUIRED' });
    }
  });

  it('runs the Host, Origin and Sec-Fetch-Site checks first, with the token or without', async () => {
    const code = codes.issue();
    const tokens: Record<string, string>[] = [{}, { cookie }, { authorization: `Bearer ${token}` }];
    for (const carried of tokens) {
      for (const response of [
        await request('/api/file?path=a.md', { headers: { ...carried, host: 'evil.example' } }),
        await request('/api/file?path=a.md', {
          headers: { ...carried, origin: 'https://evil.example' },
        }),
        await request('/api/raw/img/dot.png', {
          headers: { ...carried, 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'no-cors' },
        }),
        await put([{ kind: 'write', path: 'a.md', content: 'x' }], carried),
        await request(`/?code=${code}`, { headers: { ...carried, host: 'evil.example' } }),
      ]) {
        expect(response.status).toBe(403);
        expect(await response.json()).toMatchObject({ code: 'HOST_FORBIDDEN' });
      }
    }
    expect(readFileSync(join(repo, 'a.md'), 'utf8')).toBe('# A\n');
    // A code a refused request carried is still unspent.
    expect((await request(`/?code=${code}`)).headers.get('set-cookie')).toBe(setCookie);
  });

  it('createHost({ token: null }) answers with no token, and has no exchange', async () => {
    await host.close();
    host = createHost({ root: repo, origin, token: null, codes, env, warn: () => undefined });
    expect((await request('/api/list')).status).toBe(200);
    const page = await request(`/?code=${codes.issue()}`);
    expect(page.status).toBe(404);
    expect(page.headers.get('set-cookie')).toBeNull();
  });

  it('has no exchange without codes: the token is asked as it is everywhere else', async () => {
    await host.close();
    host = createHost({
      root: repo,
      origin,
      token,
      env,
      warn: () => undefined,
      page: createStaticPage(join(folder.path, 'client')),
    });
    const refused = await request('/?code=anything');
    expect(refused.status).toBe(403);
    expect(await refused.text()).toBe(`${words}\n`);
    const page = await request('/?code=anything', { headers: { cookie } });
    expect(page.status).toBe(200);
    expect(page.headers.get('set-cookie')).toBeNull();
  });
});
