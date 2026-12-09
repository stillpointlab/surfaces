// `surfaces [path] [--port <n>]`: serve a folder on 127.0.0.1. The `bin` calls
// this; tests call it with their own output and port 0. The page is the built
// client in `dist/client`; development mode (`npm run serve`, through `dev.ts`)
// serves it from Vite instead, loaded only then.
//
// Each start makes a new token, the run's secret (32 random bytes, base64url),
// and new one-time codes (`codes.ts`). The address it prints carries a code, never
// the token: only someone who has read the terminal can open the page, the code
// is spent when the page is first opened, and a page left open across a restart
// holds the old run's cookie, which the new run refuses (the page says so). When
// stdin is a terminal, Enter prints a new address with a new code. A script that
// runs the command and must call it chooses the token with `SURFACES_TOKEN`.

import { readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { resolve } from 'node:path';

import { CLIENT_DIST } from './client-build';
import { createOneTimeCodes, randomSecret, SECRET_VARIABLE, secretProblem } from './codes';
import { CODE_PARAM, createHost } from './host';
import { journalParent } from './journal/folder';
import { nodeListener } from './node-http';
import { createStaticPage } from './page';

import type { LocalHost } from './host';
import type { RequestListener, Server } from 'node:http';

export const DEFAULT_PORT = 5190;

const USAGE = 'Usage: surfaces [path] [--port <n>]';

export interface CliIo {
  /** Where a relative path is resolved: the folder the command was typed in. */
  cwd: string;
  out(line: string): void;
  err(line: string): void;
  /**
   * The environment: `git` runs in it, and `SURFACES_TOKEN` is read from it (and
   * taken out of what `git` is given). The process's own by default.
   */
  env?: NodeJS.ProcessEnv;
  /**
   * The terminal's input. When it is a terminal (`isTTY`), each Enter prints a
   * new address; anything else is never read.
   */
  stdin?: NodeJS.ReadableStream & { isTTY?: boolean };
  /**
   * Whether this process is in its terminal's foreground, where it may read it
   * (`inForeground`). Asked at the start and on each `SIGCONT` (`fg`, `bg`) when
   * given; without it the terminal is read throughout.
   */
  foreground?(): boolean;
}

/**
 * Whether this process is in its terminal's foreground process group, from
 * `/proc/self/stat` (its group, and the terminal's foreground group). A process
 * in the background that reads its terminal is stopped (`SIGTTIN`), so
 * `surfaces &` reads it only once it is brought back with `fg`. Where there is no
 * `/proc` (macOS) this says yes: there a `surfaces &` is stopped the first time
 * anyone types in that terminal, until `fg`.
 */
export function inForeground(): boolean {
  try {
    const stat = readFileSync('/proc/self/stat', 'utf8');
    const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
    // After the name: state, ppid, pgrp, session, tty_nr, tpgid.
    return fields[2] === fields[5];
  } catch {
    return true;
  }
}

export interface CliOptions {
  /**
   * Serve the page from its sources through Vite, as middleware in this process
   * (`npm run serve`). Vite is imported only then: the `surfaces` command does not
   * need it installed.
   */
  dev?: boolean;
  /** The built page to serve when not in development mode; `dist/client` by default. */
  clientDir?: string;
  /**
   * The folder that holds the journal's folders: the person's cache folder
   * (`journalParent`) by default; a test gives a temporary one.
   */
  journalParent?: string;
}

export interface Serving {
  /** The first printed address: the page's, with a one-time code in its query. */
  url: string;
  /**
   * The run's token: the cookie's value, and what a program sends as
   * `Authorization: Bearer`. Never printed, and in no address.
   */
  token: string;
  /** A new address with a new one-time code, as Enter prints; earlier ones still work. */
  newAddress(): string;
  host: LocalHost;
  server: Server;
  close(): Promise<void>;
}

/**
 * The signals that stop a running host: an interrupt (Ctrl+C), a termination,
 * and a hangup (its terminal window closed, or its session dropped).
 */
export const STOP_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;

/**
 * Stop `serving` at the first of `STOP_SIGNALS`, then `exit(0)`: the stop
 * removes the run's kept files and what it was receiving before the process
 * ends. A second signal during the stop has its usual effect. Answers a
 * function that stops listening (for a test).
 */
export function stopOnSignal(
  serving: Pick<Serving, 'close'>,
  exit: (code: number) => void
): () => void {
  const stop = (): void => {
    off();
    void serving.close().then(() => exit(0));
  };
  const off = (): void => {
    for (const signal of STOP_SIGNALS) process.off(signal, stop);
  };
  for (const signal of STOP_SIGNALS) process.once(signal, stop);
  return off;
}

/** Parse, check and start; a number is the exit code of a refusal. */
export async function runCli(
  argv: readonly string[],
  io: CliIo,
  options: CliOptions = {}
): Promise<Serving | number> {
  let path: string | undefined;
  let port = DEFAULT_PORT;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      io.out(USAGE);
      return 0;
    }
    if (arg === '--port' || arg.startsWith('--port=')) {
      const value = arg === '--port' ? argv[++i] : arg.slice('--port='.length);
      if (value === undefined || !/^\d+$/.test(value) || Number(value) > 65535) {
        io.err(
          `surfaces: --port takes a number from 0 to 65535, not ${JSON.stringify(value ?? '')}.`
        );
        io.err(USAGE);
        return 2;
      }
      port = Number(value);
    } else if (arg.startsWith('-') && arg !== '-') {
      io.err(`surfaces: unknown option ${arg}.`);
      io.err(USAGE);
      return 2;
    } else if (path === undefined) {
      path = arg;
    } else {
      io.err(`surfaces: one folder at a time; ${JSON.stringify(arg)} is a second.`);
      io.err(USAGE);
      return 2;
    }
  }

  const env = io.env ?? process.env;
  const chosen = env[SECRET_VARIABLE];
  if (chosen !== undefined) {
    const problem = secretProblem(chosen);
    if (problem !== null) {
      io.err(`surfaces: ${problem}`);
      return 2;
    }
  }

  const root = resolve(io.cwd, path ?? '.');
  try {
    if (!(await stat(root)).isDirectory()) {
      io.err(`surfaces: ${root} is not a folder.`);
      return 1;
    }
  } catch {
    io.err(`surfaces: ${root} does not exist.`);
    return 1;
  }

  let base = '';
  // Until the host and the page are ready, every request is told so.
  let handle: RequestListener = (_req, res) => {
    res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Starting.\n');
  };
  const server = createServer({ requireHostHeader: true }, (req, res) => handle(req, res));

  const listening = await new Promise<true | NodeJS.ErrnoException>((done) => {
    server.once('error', (error: NodeJS.ErrnoException) => done(error));
    server.listen(port, '127.0.0.1', () => done(true));
  });
  if (listening !== true) {
    if (listening.code === 'EADDRINUSE') {
      io.err(`surfaces: port ${port} is in use. Choose another with --port <n>.`);
    } else {
      io.err(`surfaces: could not listen on 127.0.0.1:${port} (${listening.message}).`);
    }
    return 1;
  }

  const address = server.address();
  const actual = typeof address === 'object' && address ? address.port : port;
  base = `http://127.0.0.1:${actual}`;
  const token = chosen ?? randomSecret();
  const codes = createOneTimeCodes();
  // `git` runs the repository's hooks, which have no need of the run's secret.
  let gitEnv = io.env;
  if (chosen !== undefined) {
    gitEnv = { ...env };
    delete gitEnv[SECRET_VARIABLE];
  }
  const host = createHost({
    root,
    origin: base,
    token,
    codes,
    env: gitEnv,
    warn: (message) => io.err(`surfaces: ${message}`),
    page: options.dev ? undefined : createStaticPage(options.clientDir ?? CLIENT_DIST),
    journalFolder: options.journalParent ?? journalParent(process.platform, env, homedir()),
  });
  const api = nodeListener(
    (request) => host.fetch(request),
    () => base
  );
  let closePage = async (): Promise<void> => undefined;
  if (options.dev) {
    try {
      const { createDevPage } = await import('./dev-page');
      const page = await createDevPage({ server, origin: base, token, codes, api });
      handle = page.handle;
      closePage = page.close;
    } catch (error) {
      io.err(`surfaces: development mode could not start (${String(error)}).`);
      await host.close();
      server.closeAllConnections();
      await new Promise<void>((done) => server.close(() => done()));
      return 1;
    }
  } else {
    handle = api;
  }
  const start = await host.ready();
  if (!start.gitFound && start.looksLikeRepository) {
    io.err('surfaces: git was not found; listing every file');
  }
  if (chosen !== undefined) io.err(`surfaces: the run's secret is ${SECRET_VARIABLE}'s value.`);
  const newAddress = (): string => `${base}/?${CODE_PARAM}=${codes.issue()}`;
  const url = newAddress();
  io.out(`Serving ${host.port.root} at ${url}`);

  // Enter, in the terminal, for another address: a second browser, or one whose
  // address was used. Not read at all when stdin is not a terminal, nor while the
  // process is in the background (`surfaces &`, or after Ctrl+Z and `bg`).
  let stopReading = (): void => undefined;
  const input = io.stdin;
  if (input?.isTTY) {
    const onData = (chunk: string | Buffer): void => {
      if (!/[\r\n]/.test(String(chunk))) return;
      io.out(`Serving ${host.port.root} at ${newAddress()}`);
    };
    let reading = false;
    const follow = (): void => {
      const wanted = io.foreground?.() ?? true;
      // A stream once paused stays paused when a listener is added: resumed here.
      if (wanted && !reading) input.on('data', onData).resume();
      if (!wanted && reading) {
        input.off('data', onData);
        input.pause();
      }
      reading = wanted;
    };
    follow();
    if (io.foreground) process.on('SIGCONT', follow);
    stopReading = () => {
      process.off('SIGCONT', follow);
      if (reading) {
        input.off('data', onData);
        input.pause();
      }
      reading = false;
    };
    io.out('Each address opens the page once. Press Enter here for a new one.');
  }

  return {
    url,
    token,
    newAddress,
    host,
    server,
    async close() {
      stopReading();
      await closePage();
      await host.close();
      server.closeAllConnections();
      await new Promise<void>((done) => server.close(() => done()));
    },
  };
}
