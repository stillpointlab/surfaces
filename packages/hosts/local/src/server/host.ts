// The local host as a library: `createHost` answers the web's `Request` with a
// `Response`, so the `bin` is a thin adapter from `node:http`, and a desktop shell
// can serve the same handler under its own scheme.
//
// Every request passes four checks before its route (`createRequestCheck`, which
// development mode applies to what Vite serves as well):
//
// - its `Host` is the host's own (`127.0.0.1:<port>` or `localhost:<port>`, from
//   `origin`), so another site cannot reach it through a name it controls (DNS
//   rebinding);
// - a request that is not a `GET` carries an `Origin` equal to `origin` (or its
//   loopback twin, `localhost` for `127.0.0.1` and back, the same server);
// - a request another site's page started is refused, by its `Origin` on any
//   method, and by `Sec-Fetch-Site` when the browser sends it, except a
//   navigation (a link to the host from elsewhere still opens it);
// - it carries the run's token (`token`, the run's secret), as the cookie
//   `surfaces-<port>` or as `Authorization: Bearer <token>`, on every route, the
//   page's own files included: the first three keep out another site, this one
//   keeps out another program (another account, a container, a sandboxed agent
//   that reaches loopback), which can set any header but has not seen the
//   printed address. The token is never in an address. The printed address
//   carries a one-time code (`codes.ts`) in its query; a `GET` or `HEAD` for the
//   page with an unspent one is the exchange: the code is spent, and the answer
//   is `303` to the same address without it, with the cookie set. A spent or
//   unknown code is refused, unless the request carries the token already (a
//   reload of the first address), which is redirected the same way. A cookie, not
//   a header the page sets, because nothing else can set a header: an `<img>`, a
//   `<video>`, the event stream and what a library fetches all carry the cookie
//   as they are. `null` turns this check off (a desktop shell serving the
//   handler under a scheme of its own).
//
// In a git repository the watcher also watches `HEAD` and `index` in git's own
// folder (a worktree's, or the one above a served subfolder), and the stream sends
// `{ type: 'status' }` when either changes: a commit, a stage or a switch made in
// a terminal, and the host's own staging. The host's reads never write the index
// (`GIT_OPTIONAL_LOCKS=0`), so reading the status after the event raises no other.
//
// The apps (`apps/`): the host finds instances of the modules it is given
// (`apps`), serves their pages and ops under `/api/apps`, and holds their lock.
// A `PUT /api/files` that would write into a locked app's files is refused
// before the port sees it; the runner's own writes go to the port directly.
//
// The journal (`journal/`): every write the host makes, except an editor's save,
// is one step that `POST /api/undo` takes back and `POST /api/redo` does again.
// `PUT /api/files` journals a call whose changes are all `create`, `move` or
// `delete` (the explorer's), labelled from them; a call with a `write` is an
// editor's save and goes to the port as it is. In the route the lock's check
// comes first, then the journal, then the port. A step the journal cannot keep
// is refused with `HOST_CANNOT_UNDO`, and the same call sent with
// `"unjournaled": true` is written with no step, which empties the journal. An
// app's op and a create are a step each (`apps/app-host.ts`). The stream sends
// `{ type: 'journal' }` when the steps change.
//
// A file's bytes (`PUT /api/raw/<path>`, `rawPut`): one file per request, its
// body the bytes, `If-Match: <validator>` for a write and `If-None-Match: *` for
// a create. What the headers and the disk can say is checked before a byte is
// read; the body is streamed to a temporary file beside the target, counted,
// outside the write lock; then the lock's check and the port, which checks the
// file again under its lock. A write is an editor's save and goes to the port;
// a create is a step of the journal, kept by link (`journalFolder`), and one
// that cannot be kept is written with no step and answers `unkept`.

import { createHash } from 'node:crypto';
import { constants, open } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { Readable } from 'node:stream';

import { fail } from '@stillpointlab/common-format/app';

import { createAppHost } from './apps/app-host';
import { DEFAULT_APPS, DEFAULT_HOST_OPS } from './apps/registry';
import { digest, sameSecret } from './codes';
import { noneMatch, rangeStillValid, validatorOf } from './conditional';
import { createJournal } from './journal/journal';
import { labelFor } from './journal/labels';
import { LIST_LIMIT, MAX_BYTES_BODY } from './limits';
import { intoGit, isInside, locate, outsideRoot, pathRefusal, whereOpened } from './paths';
import { createNodePort, formatBytes, sweepKept } from './port';
import { rangeOf } from './range';
import {
  addressUsed,
  json,
  readBody,
  refusal,
  refuse,
  SECURITY_HEADERS,
  tokenRequired,
} from './respond';
import { createFolderWatcher } from './watcher';

import type { LocalHostEvent } from '../shared/apps';
import type { Handler } from './apps/app-host';
import type { ServerHostOps } from './apps/host-ops';
import type { OneTimeCodes } from './codes';
import type { Journal } from './journal/journal';
import type { PageHandler } from './page';
import type { NodePort, NodePortChange, PortStart } from './port';
import type { FolderWatcher } from './watcher';
import type { AnyAppModule } from '@stillpointlab/common-format/app';
import type {
  BytesChange,
  HostCommitRequest,
  HostListing,
  HostRoot,
  PortChange,
} from '@stillpointlab/common-format/host';
import type { FileHandle } from 'node:fs/promises';

export interface Host {
  /** Answer one request. */
  fetch(request: Request): Promise<Response>;
  close(): Promise<void>;
}

export interface HostOptions {
  /** The folder to serve. */
  root: string;
  /** The page's origin (`http://127.0.0.1:5190`): the `Host` and `Origin` checks read it. */
  origin: string;
  /**
   * The run's token, the secret every request must carry (the cookie a printed
   * address sets, or `Authorization: Bearer`). It is never put in an address.
   * `null` turns the check off, and is written out where it is meant: a desktop
   * shell that serves the handler under a scheme of its own, and the tests that
   * are not about the token.
   */
  token: string | null;
  /**
   * The one-time codes a printed address may carry, each exchanged once for the
   * cookie (`createOneTimeCodes`). Without them no address is an exchange: what
   * starts the host as a library holds the token, and sends it itself.
   */
  codes?: OneTimeCodes;
  /** The environment `git` runs in; the process's own by default. */
  env?: NodeJS.ProcessEnv;
  /** Something the host could not do but can work without. The default prints it. */
  warn?(message: string): void;
  /**
   * The page: a `GET` or `HEAD` of any path outside `/api/`, once the request has
   * passed the checks. The `surfaces` command serves the built client
   * (`createStaticPage`); without one, those paths answer `HOST_NO_ROUTE`.
   */
  page?: PageHandler;
  /**
   * The apps the host finds and runs, by their modules (`DEFAULT_APPS` when
   * absent): the server's one registration of them.
   */
  apps?: readonly AnyAppModule[];
  /**
   * The host ops the server answers itself, by app id, then op type
   * (`DEFAULT_HOST_OPS` when absent).
   */
  hostOps?: Readonly<Record<string, ServerHostOps>>;
  /**
   * The most bytes `PUT /api/raw/<path>` takes (`MAX_BYTES_BODY` when absent),
   * so a test meets the bound with a few bytes.
   */
  maxBytesBody?: number;
  /**
   * How long a body of `PUT /api/raw/<path>` may send nothing before it is
   * refused (`BODY_IDLE_MS` when absent), so a test meets it in milliseconds.
   */
  bodyIdleMs?: number;
  /**
   * The bytes free on the file system that holds a folder (the port's
   * `freeSpace`, from `statfs`, when absent), so a test can play a full disk.
   */
  freeSpace?(folder: string): Promise<number>;
  /**
   * The folder that holds the journal's folders, one per run, where a deleted
   * picture or a created file is kept by link for undo: the `surfaces` command
   * gives the person's cache folder (`journalParent`), a test a temporary one.
   * Without it nothing is kept by link, and such a delete cannot be undone.
   */
  journalFolder?: string;
}

export { statusFor } from './respond';

export interface LocalHost extends Host {
  /** The port the host reads and writes through. */
  readonly port: NodePort;
  /** The steps undo and redo take: every write the host makes but an editor's save. */
  readonly journal: Journal;
  /** Resolves once the host has decided how it lists and is watching the folder. */
  ready(): Promise<PortStart>;
}

/** The raw route: a file's bytes at `/api/raw/<path>`, each segment of the path encoded. */
const RAW_PREFIX = '/api/raw/';

/**
 * The type the raw route sends for an extension; anything else is bytes. `.ts`
 * is text: here it is TypeScript first, and a streaming library reads an MPEG-TS
 * segment as bytes whatever its type.
 */
const TYPES: Record<string, string> = {
  '.apng': 'image/apng',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.aac': 'audio/aac',
  '.css': 'text/css; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.flac': 'audio/flac',
  '.gif': 'image/gif',
  '.htm': 'text/html; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.m4a': 'audio/mp4',
  '.m4s': 'video/iso.segment',
  '.m4v': 'video/mp4',
  '.md': 'text/markdown; charset=utf-8',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.oga': 'audio/ogg',
  '.ogg': 'audio/ogg',
  '.ogv': 'video/ogg',
  '.opus': 'audio/ogg',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ts': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.wav': 'audio/wav',
  '.weba': 'audio/webm',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
  '.xml': 'application/xml; charset=utf-8',
  '.yaml': 'text/yaml; charset=utf-8',
  '.yml': 'text/yaml; charset=utf-8',
};

/**
 * The `Sec-Fetch-Dest` values for which `/api/raw` refuses: the browser would run
 * or apply the response, not show it. The page's policy lets scripts come from its
 * own origin, so a repository's `.js` served as script would run as the page's own
 * (were anything ever injected to ask for it). Script and its workers and
 * worklets, a stylesheet, an XSLT sheet, a web app manifest and a JSON module.
 * What is shown stays served: an image (the page's own previews), a document or a
 * frame of one ("open raw"; the response's `sandbox` keeps any script in it off
 * this origin), media, a font and `empty` (`fetch`). A request with no such header
 * (curl, an older browser) is served too.
 */
const RUN_DESTINATIONS = new Set([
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
]);

/** The `Host` values that name this server, from its origin. */
function hostsFor(origin: URL): Set<string> {
  const hosts = new Set([origin.host.toLowerCase()]);
  const port = origin.port === '' ? '' : `:${origin.port}`;
  if (origin.hostname === '127.0.0.1') hosts.add(`localhost${port}`);
  if (origin.hostname === 'localhost') hosts.add(`127.0.0.1${port}`);
  return hosts;
}

/** What the checks read of a request: a `Request` has all three. */
export interface CheckedRequest {
  method: string;
  url: string;
  headers: Headers;
}

/**
 * The cookie that carries the token for the host at `origin`, named for its port:
 * a cookie belongs to a host name and not to a port, so two runs on two ports
 * each keep their own.
 */
export function tokenCookieName(origin: string): string {
  const { port } = new URL(origin);
  return port === '' ? 'surfaces' : `surfaces-${port}`;
}

/** The values a cookie header gives `name` (another server on the same name may set one too). */
function cookieValues(header: string | null, name: string): string[] {
  if (header === null) return [];
  const values: string[] = [];
  for (const pair of header.split(';')) {
    const at = pair.indexOf('=');
    if (at >= 0 && pair.slice(0, at).trim() === name) values.push(pair.slice(at + 1).trim());
  }
  return values;
}

/** The query name of the one-time code a printed address carries. */
export const CODE_PARAM = 'code';

/** A URL's path and query with every `code` taken out of the query, the rest as sent. */
function withoutCode(url: URL): string {
  const kept = url.search
    .slice(1)
    .split('&')
    .filter((part) => {
      if (part === '') return false;
      const name = part.split('=')[0];
      try {
        return decodeURIComponent(name.replace(/\+/g, ' ')) !== CODE_PARAM;
      } catch {
        return true;
      }
    });
  // One leading slash: `//elsewhere/` as a `Location` would name another host.
  const pathname = url.pathname.replace(/^\/{2,}/, '/');
  return kept.length === 0 ? pathname : `${pathname}?${kept.join('&')}`;
}

/**
 * The checks every request passes before it is answered, for the host whose page
 * is at `origin` and whose run's token is `token` (`null`: no token asked), with
 * the one-time codes `codes` that its printed addresses carry: a `Response` that
 * refuses it, the exchange's redirect, or `null` to answer it.
 */
export function createRequestCheck(
  origin: string,
  token: string | null,
  codes?: OneTimeCodes
): (request: CheckedRequest) => Response | null {
  const base = new URL(origin);
  const allowedHosts = hostsFor(base);
  const allowedOrigins = new Set([...allowedHosts].map((host) => `${base.protocol}//${host}`));
  const cookie = tokenCookieName(origin);
  const expected = token === null ? null : digest(token);

  /** The fourth check, once the first three have passed. */
  function checkToken(request: CheckedRequest, url: URL | null): Response | null {
    if (token === null || expected === null) return null;
    const api = url === null || url.pathname.startsWith('/api/');
    const bearer = /^Bearer\s+(\S+)\s*$/i.exec(request.headers.get('authorization') ?? '')?.[1];
    const carried = [
      ...cookieValues(request.headers.get('cookie'), cookie),
      ...(bearer === undefined ? [] : [bearer]),
    ];
    // Every value is compared, so the time taken says nothing of which matched.
    let matched = false;
    for (const value of carried) if (sameSecret(value, expected)) matched = true;

    // The exchange: a printed address, for the page. A code in a query is read
    // nowhere else, so `/api/…?code=` is refused or answered by what it carries.
    // Without `codes` no address is an exchange.
    const sent = url?.searchParams.get(CODE_PARAM) ?? null;
    const page = !api && (request.method === 'GET' || request.method === 'HEAD');
    if (codes !== undefined && page && sent !== null) {
      // Spent before anything is answered: a second request with it finds it gone.
      const spent = codes.spend(sent);
      // A spent code is refused and sets nothing, unless this browser holds the
      // token already: a reload of the first address goes where it went before.
      if (!spent && !matched) return addressUsed();
      return new Response(null, {
        status: 303,
        headers: {
          location: withoutCode(url!),
          ...(spent
            ? { 'set-cookie': `${cookie}=${token}; HttpOnly; SameSite=Strict; Path=/` }
            : {}),
          ...SECURITY_HEADERS,
        },
      });
    }
    return matched ? null : tokenRequired(api);
  }

  return (request) => {
    let url: URL | null = null;
    try {
      url = new URL(request.url);
    } catch {
      // no usable URL: the `Host` header alone decides
    }
    const host = (request.headers.get('host') ?? url?.host ?? '').toLowerCase();
    if (!allowedHosts.has(host)) {
      return refuse(
        'HOST_FORBIDDEN',
        `This server answers only as ${[...allowedHosts].join(' or ')}.`,
        403
      );
    }
    const from = request.headers.get('origin');
    if (request.method !== 'GET' && (from === null || !allowedOrigins.has(from))) {
      return refuse('HOST_FORBIDDEN', `A ${request.method} must come from ${base.origin}.`, 403);
    }
    if (from !== null && !allowedOrigins.has(from)) {
      return refuse('HOST_FORBIDDEN', 'Another origin cannot read this server.', 403);
    }
    const site = request.headers.get('sec-fetch-site');
    const mode = request.headers.get('sec-fetch-mode');
    if ((site === 'cross-site' || site === 'same-site') && mode !== 'navigate') {
      return refuse('HOST_FORBIDDEN', 'Another site cannot read this server.', 403);
    }
    return checkToken(request, url);
  };
}

export function createHost(options: HostOptions): LocalHost {
  const check = createRequestCheck(options.origin, options.token, options.codes);
  const warn = options.warn ?? ((message: string) => console.warn(`surfaces: ${message}`));

  const port = createNodePort({
    root: options.root,
    env: options.env,
    warn,
    keepIn: options.journalFolder,
  });
  const root = port.root;
  const rootAnswer: HostRoot = {
    name: basename(root) || root,
    id: createHash('sha256').update(root).digest('hex'),
  };

  // Server-sent events: one controller per listener.
  const listeners = new Set<ReadableStreamDefaultController<Uint8Array>>();
  const encoder = new TextEncoder();
  function broadcast(event: LocalHostEvent): void {
    const chunk = encoder.encode(`data: ${JSON.stringify(event)}\n\n`);
    for (const listener of listeners) {
      try {
        listener.enqueue(chunk);
      } catch {
        listeners.delete(listener);
      }
    }
  }
  const keepAlive = setInterval(() => {
    const chunk = encoder.encode(': keep-alive\n\n');
    for (const listener of listeners) {
      try {
        listener.enqueue(chunk);
      } catch {
        listeners.delete(listener);
      }
    }
  }, 25_000);
  keepAlive.unref();

  const journal = createJournal({
    port,
    index: port.index,
    files: port.files,
    ...(port.keep ? { keep: port.keep } : {}),
    onChange: () => broadcast({ type: 'journal' }),
  });

  const apps = createAppHost({
    port,
    journal,
    modules: options.apps ?? DEFAULT_APPS,
    hostOps: options.hostOps ?? DEFAULT_HOST_OPS,
    send: broadcast,
    warn,
  });
  const watcher: FolderWatcher = createFolderWatcher({
    root,
    list: () => port.list(),
    send: (event) => {
      broadcast(event);
      apps.watched(event);
    },
    warn,
  });
  let closed = false;
  const ready = (async () => {
    // The kept files of runs that are over (a crash leaves its folder), and no other.
    if (options.journalFolder !== undefined) await sweepKept(options.journalFolder);
    const start = await port.start();
    await watcher.ready;
    const git = await port.git.start();
    if (git.state === 'repository' && !closed) {
      watcher.watchNames(git.gitDir, ['HEAD', 'index'], () => {
        apps.statusMoved();
        broadcast({ type: 'status' });
      });
    }
    await apps.start();
    return start;
  })();
  // A failure surfaces through `ready()`; it must not go unhandled if nobody asks.
  ready.catch(() => undefined);

  function pathParam(url: URL): string {
    return url.searchParams.get('path') ?? '';
  }

  /**
   * The path a raw address names: the rest of the address's path after
   * `/api/raw/`, decoded once, whole (`null` when it does not decode). The URL
   * parser has already taken out every `.` and `..` segment, in any spelling
   * (`%2e%2e`), and read a backslash as `/`, so neither reaches here: an address
   * that climbs out of `/api/raw/` is another route's, or none. What it leaves
   * encoded (`%2F`, `%5C`, `%2E` inside a name) is decoded into the path, which
   * meets the checks every path meets, so `..%2F` is refused as it always was.
   * An empty segment or a trailing slash stays one, and is refused as one.
   */
  function rawPath(url: URL): string | null {
    try {
      return decodeURIComponent(url.pathname.slice(RAW_PREFIX.length));
    } catch {
      return null;
    }
  }

  const routes: Record<string, Partial<Record<string, Handler>>> = {
    '/api/list': {
      GET: async () => {
        const nodes = await port.list();
        const answer: HostListing = {
          nodes: nodes.slice(0, LIST_LIMIT),
          truncated: nodes.length > LIST_LIMIT,
        };
        return json(answer);
      },
    },
    '/api/file': {
      GET: async (_request, url) => {
        const answer = await port.get(pathParam(url));
        return answer.ok ? json(answer) : refusal(answer);
      },
    },
    '/api/files': {
      PUT: async (request) => {
        const body = await readBody(request);
        if (body instanceof Response) return body;
        let parsed: unknown;
        try {
          parsed = JSON.parse(body);
        } catch {
          return refuse('HOST_BAD_REQUEST', 'The body is not JSON.', 400);
        }
        const { changes, unjournaled } = (parsed ?? {}) as {
          changes?: unknown;
          unjournaled?: unknown;
        };
        if (!Array.isArray(changes) || (unjournaled !== undefined && unjournaled !== true)) {
          return refuse(
            'HOST_BAD_REQUEST',
            'The body must be { "changes": [...], "unjournaled"?: true }.',
            400
          );
        }
        // An app's locked files take no write from here; the runner's go through the port.
        const locked = await apps.checkWrite(changes);
        if (locked) return refusal(locked);
        const answer = await writeFiles(changes as PortChange[], unjournaled === true);
        return answer.ok ? json(answer) : refusal(answer);
      },
    },
    '/api/journal': {
      GET: async () => json({ ok: true, ...journal.labels() }),
    },
    '/api/undo': {
      POST: async () => {
        const answer = await journal.undo();
        return answer.ok ? json(answer) : refusal(answer);
      },
    },
    '/api/redo': {
      POST: async () => {
        const answer = await journal.redo();
        return answer.ok ? json(answer) : refusal(answer);
      },
    },
    '/api/status': {
      GET: async () => json(await port.status()),
    },
    '/api/git': {
      GET: async () => json(await port.git.info()),
    },
    '/api/changes': {
      GET: async () => {
        const answer = await port.git.changes();
        return answer.ok ? json(answer) : refusal(answer);
      },
    },
    '/api/base': {
      GET: async (_request, url) => {
        const answer = await port.git.base(pathParam(url));
        return answer.ok ? json(answer) : refusal(answer);
      },
    },
    '/api/commit': {
      POST: async (request) => {
        const body = await readBody(request);
        if (body instanceof Response) return body;
        let parsed: unknown;
        try {
          parsed = JSON.parse(body);
        } catch {
          return refuse('HOST_BAD_REQUEST', 'The body is not JSON.', 400);
        }
        // The port checks the body's shape: a request may come from anywhere.
        // Between the journal's steps: an undo writes and then puts git's index
        // back, and a commit must not land between the two.
        const answer = await journal.exclusive(() => port.commit(parsed as HostCommitRequest));
        // `HEAD` moved: what the apps kept of the last commit's texts is stale
        // now, not when the watch on `HEAD` says so a moment later.
        if (answer.ok) apps.statusMoved();
        return answer.ok ? json(answer) : refusal(answer);
      },
    },
    '/api/root': {
      GET: async () => json(rootAnswer),
    },
    '/api/events': {
      GET: async (request) => events(request),
    },
    ...apps.routes,
  };

  /**
   * The routes that read the rest of the address as a path, by their prefix:
   * asked when no route above matches the whole path.
   */
  const prefixed: Record<string, Partial<Record<string, Handler>>> = {
    // The file's path is in the address's path, not its query, so an address
    // relative to it (a playlist's segment) resolves to the file's neighbour.
    [RAW_PREFIX]: {
      GET: async (request, url) => {
        // Every answer of the route says it takes ranges, a refusal's too.
        const answer = await rawRoute(request, url);
        answer.headers.set('accept-ranges', 'bytes');
        return answer;
      },
      // A failure no refusal names is a 500, and the body is read away for it too.
      PUT: async (request, url) =>
        rawPut(request, url).catch((error: unknown) => {
          drain(request.body, declaredLength(request) ?? maxBytesBody);
          throw error;
        }),
    },
  };

  const maxBytesBody = options.maxBytesBody ?? MAX_BYTES_BODY;
  const freeSpace = options.freeSpace ?? ((folder: string) => port.freeSpace(folder));

  /**
   * Read away what is left of a request's body, at most `cap` bytes, then let
   * the connection go. For an answer made before the body was read: a browser
   * still sending reports a failed request, not the answer, until its body has
   * gone (Firefox always, and Chromium after seconds; a connection closed
   * under it fails Firefox's request too), so the server takes the rest and
   * drops it. Nothing is written or kept.
   */
  function drain(body: ReadableStream<Uint8Array> | null, cap: number): void {
    if (!body || body.locked) return;
    const reader = body.getReader();
    void (async () => {
      let read = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        read += value.byteLength;
        if (read > cap) {
          await reader.cancel();
          return;
        }
      }
    })().catch(() => undefined);
  }

  /** The length a request declares: `null` when it declares none (a chunked body). */
  function declaredLength(request: Request): number | null {
    const header = request.headers.get('content-length');
    if (header === null || !/^\d+$/.test(header.trim())) return null;
    return Number(header.trim());
  }

  /**
   * `PUT /api/raw/<path>`: a file's bytes, all or none. In order, before a byte
   * of the body is read: the request checks every route has (in `fetch`);
   * which change the two headers name; the path's refusals; the bound and the
   * room on the disk, from the declared length; the app's lock; and the file
   * itself (there and at the named validator for a write, not there for a
   * create). Each such refusal, the request checks' too, reads the rest of the
   * body away (`drain`), so a browser still sending receives it. Then the body
   * is received beside the target, and the lock and the port check again: the
   * early checks are a courtesy, and the port's under its lock is the guard. A
   * refusal on the way (the size, the room, a folder the file system will not
   * write in, `HOST_WRITE_FAILED`) reads the rest away as well. A body that
   * sends nothing for `BODY_IDLE_MS` is refused as one that stopped before it
   * was whole. A request that has ended once its body is whole (the page's
   * Cancel) writes nothing: asked once the file is synced, and by the port
   * under its lock (`ReceiveOptions.signal`).
   */
  async function rawPut(request: Request, url: URL): Promise<Response> {
    const declared = declaredLength(request);
    const early = (answer: Response): Response => {
      drain(request.body, declared ?? maxBytesBody);
      return answer;
    };
    // Which change: a write at a validator, or a create where nothing is. No
    // write without a condition, and no `*` for "whatever is there".
    const ifMatch = request.headers.get('if-match');
    const ifNoneMatch = request.headers.get('if-none-match');
    const how =
      'Send If-Match with the validator of the file it replaces, or If-None-Match: * to create it.';
    let condition: { kind: 'write'; base: string } | { kind: 'create' };
    if (ifMatch !== null && ifNoneMatch !== null) {
      return early(refuse('HOST_BAD_REQUEST', `A PUT names one condition, not both. ${how}`, 400));
    } else if (ifNoneMatch !== null) {
      if (ifNoneMatch.trim() !== '*') {
        return early(refuse('HOST_BAD_REQUEST', `If-None-Match takes only "*" here. ${how}`, 400));
      }
      condition = { kind: 'create' };
    } else if (ifMatch !== null) {
      const base = ifMatch.trim();
      if (base === '' || base === '*' || base.includes(',')) {
        return early(
          refuse(
            'HOST_BAD_REQUEST',
            `If-Match takes the one validator the file was read at. ${how}`,
            400
          )
        );
      }
      condition = { kind: 'write', base };
    } else {
      return early(refuse('HOST_BAD_REQUEST', `A PUT names a condition. ${how}`, 400));
    }

    const path = rawPath(url);
    if (path === null) {
      return early(
        refuse(
          'HOST_PATH_INVALID',
          `${JSON.stringify(url.pathname)} is not a usable path: its encoding does not decode.`,
          400
        )
      );
    }
    const change = { ...condition, path };
    const where = await port.receivingFolder(path);
    if ('ok' in where) return early(refusal(where));

    if (declared !== null && declared > maxBytesBody) {
      return early(tooLarge());
    }
    if (declared !== null && declared > (await freeSpace(where.folder))) {
      return early(
        refusal(
          fail(
            'HOST_NO_SPACE',
            `There is no room on the disk for ${declared} bytes at ${JSON.stringify(path)}; nothing was written.`
          )
        )
      );
    }

    const locked = await apps.checkWrite([change]);
    if (locked) return early(refusal(locked));
    // The file itself, as the port would find it now: a `Blob` stands in for the body.
    const refused = await port.check([{ ...change, bytes: new Blob([]) } as BytesChange]);
    if (refused) return early(refusal(refused));

    const body = request.body ?? new Blob([]).stream();
    const got = await port.receive(where.folder, path, body, {
      limit: maxBytesBody,
      ...(declared === null ? {} : { length: declared }),
      ...(options.bodyIdleMs === undefined ? {} : { idleMs: options.bodyIdleMs }),
      signal: request.signal,
    });
    if (!got.ok) {
      // Refused on the way (its size, the room, a folder that cannot be
      // written): the rest is read away too. A body that failed or ended has none.
      drain(request.body, declared ?? maxBytesBody);
      return got.code === 'HOST_BODY_TOO_LARGE' ? tooLarge() : refusal(got);
    }

    // Whatever happens to it from here (a refusal, a write, a check that
    // throws), nothing received is left behind: the port takes the file over,
    // or it is let go.
    try {
      // A request that has ended (the page's Cancel once the body was whole, a
      // tab closed) writes nothing: here, once the file is synced, and under
      // the port's lock, as the last thing before it is put in place. Nobody
      // reads the answer.
      if (request.signal.aborted) return refusal(requestEnded(path));
      // Where `PUT /api/files` goes: the lock again, and the port, under its lock.
      const received = { ...change, bytes: got.bytes } as NodePortChange;
      const lockedNow = await apps.checkWrite([change]);
      if (lockedNow) return refusal(lockedNow);
      if (change.kind === 'write') {
        // An editor's save: not a step.
        const answer = await port.put([received]);
        return answer.ok ? json(answer) : refusal(answer);
      }
      // A create is a step, labelled as the explorer's are. The body has arrived
      // and cannot be asked for again, so one that cannot be kept is written
      // with no step, and the answer says why.
      const writes = journal.port(labelFor([{ kind: 'create', path, content: '' }]), {
        unkept: 'write',
      });
      const answer = await writes.put([received]);
      if (!answer.ok) return refusal(answer);
      return json(writes.unkept === null ? answer : { ...answer, unkept: writes.unkept });
    } finally {
      await port.discard(got.bytes);
    }
  }

  function requestEnded(path: string) {
    return fail(
      'HOST_BAD_REQUEST',
      `The request for ${JSON.stringify(path)} ended before its file was put in place; nothing was written.`
    );
  }

  function tooLarge(): Response {
    return refusal(
      fail(
        'HOST_BODY_TOO_LARGE',
        `A file's bytes may be at most ${formatBytes(maxBytesBody)}; nothing was written.`
      )
    );
  }

  /** The raw route: what would be run is refused, then the address is read as a path. */
  async function rawRoute(request: Request, url: URL): Promise<Response> {
    const dest = request.headers.get('sec-fetch-dest');
    if (dest !== null && RUN_DESTINATIONS.has(dest)) {
      return refuse(
        'HOST_FORBIDDEN',
        `A file of the folder is served to be shown, not run (Sec-Fetch-Dest: ${dest}).`,
        403
      );
    }
    const path = rawPath(url);
    if (path === null) {
      return refuse(
        'HOST_PATH_INVALID',
        `${JSON.stringify(url.pathname)} is not a usable path: its encoding does not decode.`,
        400
      );
    }
    return raw(path, request.headers);
  }

  function routeFor(pathname: string): Partial<Record<string, Handler>> | undefined {
    const route = routes[pathname];
    if (route) return route;
    for (const [prefix, found] of Object.entries(prefixed)) {
      if (pathname.startsWith(prefix)) return found;
    }
    return undefined;
  }

  /**
   * `PUT /api/files` once the lock has passed it: the explorer's creates, moves
   * and deletes as one step (or with none, when the person agreed), and an
   * editor's save straight to the port.
   */
  function writeFiles(changes: readonly PortChange[], unjournaled: boolean) {
    const explorers =
      changes.length > 0 &&
      changes.every(
        (change) =>
          typeof change === 'object' &&
          change !== null &&
          (change.kind === 'create' || change.kind === 'move' || change.kind === 'delete') &&
          // The label reads these; a change without them is the port's to refuse.
          typeof change.path === 'string' &&
          (change.kind !== 'move' || typeof change.from === 'string')
      );
    if (!explorers) return port.put(changes);
    if (unjournaled) return journal.write(changes);
    return journal.port(labelFor(changes), { unkept: 'refuse' }).put(changes);
  }

  /**
   * A file's bytes: all of them, or the one range `Range` asks for (`206`), read
   * from the file and no more. A range with no byte of the file in it (one that
   * starts past its end) is `416`.
   *
   * Each answer of the file carries its validator (`ETag`, from the same `stat`
   * as its size) and `Cache-Control: no-cache`: the browser may keep what it was
   * sent, and asks this route whether the file changed before it uses any of it
   * (`If-None-Match`, answered `304` with no body while it has not). So a seek
   * back into a part already played is not downloaded again, a file changed on
   * disk is, and every use still passes the request checks and the token. A
   * refusal, a `416` included, stays `no-store`, as every other route's answer.
   */
  async function raw(path: string, asking: Headers): Promise<Response> {
    const refused = pathRefusal(path);
    if (refused !== null) return refusal(refused);
    const at = await locate(root, path);
    if (at.kind === 'outside') {
      return refusal(outsideRoot(path, 'a symbolic link on the path leads out of it.'));
    }
    if (at.kind === 'git') return refusal(intoGit(path));
    const missing = (): Response =>
      refuse('HOST_FILE_NOT_FOUND', `There is no file at ${JSON.stringify(path)}.`, 404);
    if (at.kind !== 'file' || !isInside(root, at.real)) return missing();
    let handle: FileHandle | undefined;
    let size: number;
    let etag: string;
    try {
      // Non-blocking, so a pipe swapped in after the check cannot hang the read.
      handle = await open(at.real, constants.O_RDONLY | constants.O_NONBLOCK);
      // The open follows links again: one swapped in since `locate` is caught here,
      // where the platform can say (`whereOpened`).
      const where = await whereOpened(root, handle.fd);
      if (where === 'outside' || where === 'git') {
        await handle.close();
        return where === 'git'
          ? refusal(intoGit(path))
          : refusal(outsideRoot(path, 'a symbolic link on the path leads out of it.'));
      }
      const info = await handle.stat({ bigint: true });
      if (!info.isFile()) throw new Error('not a file');
      size = Number(info.size);
      etag = validatorOf(info);
    } catch {
      await handle?.close();
      return missing();
    }
    const kept = { etag, 'cache-control': 'no-cache' };
    if (noneMatch(asking.get('if-none-match'), etag)) {
      await handle.close();
      return new Response(null, {
        status: 304,
        headers: { 'content-security-policy': 'sandbox', ...SECURITY_HEADERS, ...kept },
      });
    }
    const range = rangeStillValid(asking.get('if-range'), etag) ? asking.get('range') : null;
    const asked = rangeOf(range, size);
    if (asked === 'unsatisfiable') {
      await handle.close();
      // With the file's validator, so an empty file, which has no first byte to
      // ask for, can be written against all the same (`probe`).
      return refuse(
        'HOST_RANGE_NOT_SATISFIABLE',
        `The range ${JSON.stringify(range)} asks for no byte of a file of ${size} bytes.`,
        416,
        { 'content-range': `bytes */${size}`, etag }
      );
    }
    const headers: Record<string, string> = {
      'content-type': TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream',
      'content-length': String(asked === null ? size : asked.end - asked.start + 1),
      'content-security-policy': 'sandbox',
      ...SECURITY_HEADERS,
      ...kept,
    };
    if (asked !== null) headers['content-range'] = `bytes ${asked.start}-${asked.end}/${size}`;
    if (size === 0) {
      await handle.close();
      return new Response(null, { status: 200, headers });
    }
    // The stream closes the handle when it ends or is cancelled. It ends at the
    // size the headers were given, so a file that grew meanwhile sends no more
    // than they say.
    const stream = handle.createReadStream(asked ?? { start: 0, end: size - 1 });
    return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, {
      status: asked === null ? 200 : 206,
      headers,
    });
  }

  function events(request: Request): Response {
    let self!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        self = controller;
        listeners.add(controller);
        // The first bytes say the stream is open (and how soon to reconnect).
        controller.enqueue(encoder.encode('retry: 1000\n\n'));
      },
      cancel() {
        listeners.delete(self);
      },
    });
    request.signal.addEventListener('abort', () => {
      listeners.delete(self);
      try {
        self.close();
      } catch {
        // already closed
      }
    });
    return new Response(stream, {
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        ...SECURITY_HEADERS,
      },
    });
  }

  async function fetch(request: Request): Promise<Response> {
    if (closed) return refuse('HOST_CLOSED', 'The host is closed.', 503);
    let url: URL;
    try {
      url = new URL(request.url);
    } catch {
      return refuse('HOST_BAD_REQUEST', 'The request has no usable URL.', 400);
    }
    // A refusal, or the exchange's redirect: either is the whole answer. A file's
    // bytes refused here (a page holding an old run's secret) are read away
    // first, as the raw route's own refusals are, so the page gets the code.
    const checked = check(request);
    if (checked) {
      if (request.method === 'PUT' && url.pathname.startsWith(RAW_PREFIX)) {
        drain(request.body, declaredLength(request) ?? maxBytesBody);
      }
      return checked;
    }
    const route = routeFor(url.pathname);
    if (!route && options.page && !url.pathname.startsWith('/api/')) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return refuse('HOST_METHOD_NOT_ALLOWED', 'The page answers GET, HEAD.', 405, {
          allow: 'GET, HEAD',
        });
      }
      return options.page(request, url);
    }
    if (!route) return refuse('HOST_NO_ROUTE', `Nothing is served at ${url.pathname}.`, 404);
    const handler = route[request.method];
    if (!handler) {
      const allow = Object.keys(route).join(', ');
      return refuse('HOST_METHOD_NOT_ALLOWED', `${url.pathname} answers ${allow}.`, 405, { allow });
    }
    try {
      return await handler(request, url);
    } catch (error) {
      warn(`${request.method} ${url.pathname} failed: ${String(error)}`);
      return refuse('HOST_ERROR', 'The host could not answer; its terminal says why.', 500);
    }
  }

  async function close(): Promise<void> {
    if (closed) return;
    closed = true;
    // The journal's steps go with the run, and the files they kept with them;
    // what the port was receiving goes too, once a write under way is done.
    journal.clear();
    await port.close();
    apps.close();
    clearInterval(keepAlive);
    watcher.close();
    for (const listener of listeners) {
      try {
        listener.close();
      } catch {
        // already closed
      }
    }
    listeners.clear();
  }

  return { fetch, close, port, journal, ready: () => ready };
}
