// The URL route suite (`common-format/testing/host`) over the raw route: what
// the host's server owes a format that is given a URL and no more. Twice: at
// the host's handler, and over HTTP through the `node:http` adapter, since a
// range is broken, if it is, by what stands between the handler and the wire.
// The route's own tests (`host.test.ts`) hold what is the local host's alone:
// its headers, its refusals and the types it knows.

import { writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';

import { describeUrlRoute } from '@stillpointlab/common-format/testing/host';
import { afterEach } from 'vitest';

import { createHost } from './host';
import { nodeListener } from './node-http';
import { tempFolder, writeFiles } from './test-support';

import type { LocalHost } from './host';
import type { Server } from 'node:http';

const cleanups: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

/** A folder that holds the file, and a host that serves it at `origin`. */
function serve(bytes: Uint8Array, origin: string): { host: LocalHost; file: string } {
  const folder = tempFolder();
  cleanups.push(() => folder.cleanup());
  const root = join(folder.path, 'served');
  writeFiles(root, { 'media/clip.mp4': bytes });
  const host = createHost({ root, origin, token: null, warn: () => undefined });
  cleanups.push(() => host.close());
  return { host, file: join(root, 'media/clip.mp4') };
}

/**
 * Replaces the file's bytes. The suite's other bytes are another length, so
 * the validator (the size and the time) changes on a file system with coarse
 * times too.
 */
const change = (file: string) => (bytes: Uint8Array) => writeFileSync(file, bytes);

describeUrlRoute('the raw route, at the handler', (bytes) => {
  const origin = 'http://127.0.0.1:5199';
  const { host, file } = serve(bytes, origin);
  return {
    type: 'video/mp4',
    ask: (headers) => host.fetch(new Request(`${origin}/api/raw/media/clip.mp4`, { headers })),
    change: change(file),
  };
});

describeUrlRoute('the raw route, over HTTP', async (bytes) => {
  let base = '';
  let host: LocalHost | null = null;
  const server: Server = createServer(
    nodeListener(
      (request) => host!.fetch(request),
      () => base
    )
  );
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', () => done()));
  cleanups.push(() => {
    server.closeAllConnections();
    return new Promise<void>((done) => server.close(() => done()));
  });
  const address = server.address();
  base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  const served = serve(bytes, base);
  host = served.host;
  return {
    type: 'video/mp4',
    ask: (headers) => fetch(`${base}/api/raw/media/clip.mp4`, { headers }),
    change: change(served.file),
  };
});
