// The URL route suite: what a host's server owes a format that is given a URL
// and no more (`FormatFile.url`; the root README, "What a host's URL owes such
// a format"). An image asks for the file once. A player seeks, and pdf.js reads
// in parts, so each asks for ranges and keeps what it was sent. The suite asks
// a route what they ask:
//
// - the whole file: `200`, its content type, `Accept-Ranges: bytes`, an `ETag`;
// - a range from the start, from the middle, to the end, of the last bytes, one
//   that ends past the end and `bytes=0-`: `206` with the `Content-Range` that
//   matches the bytes sent, and the whole file's `ETag`;
// - a range past the end: `416`;
// - `If-None-Match` with the validator: `304` and no body; with another: the file;
// - `If-Range` with the validator: the range; with another: the whole file;
// - a range asked for with `Accept-Encoding: gzip`: sent as it is, not compressed;
// - with `change`, a file that changed: another validator, and the one before
//   gets the whole new file under `If-None-Match` and `If-Range`.
//
// The suite hands the bytes to `make`, which stores them where the route serves
// a file and answers how to ask for it. It uses `Request` headers, `Response`
// and vitest alone, so it runs wherever the host's server tests run.
//
//   import { describeUrlRoute } from '@stillpointlab/common-format/testing/host';
//   describeUrlRoute('the raw route', (bytes) => {
//     writeFileSync(join(root, 'clip.mp4'), bytes);
//     return {
//       type: 'video/mp4',
//       ask: (headers) => fetch(`${base}/api/raw/clip.mp4`, { headers }),
//       change: (next) => writeFileSync(join(root, 'clip.mp4'), next),
//     };
//   });

import { describe, it } from 'vitest';

import {
  assertChangedFile,
  assertKept,
  assertPastTheEnd,
  assertRange,
  assertRangeNotCompressed,
  assertRangeOfAnotherFile,
  assertRangeOfThisFile,
  assertSentAgain,
  assertWholeFile,
  sampleFile,
  sampleRanges,
} from './url-route-checks';

import type { UrlRouteCheck } from './url-route-checks';

/** One file at a host's URL route, and how the suite asks for it. */
export interface UrlRoute {
  /**
   * Asks the route for the file with these request headers (lower-case names),
   * as the page's own request would arrive: through the host's handler, or over
   * HTTP through all that stands before it. Whatever compresses answers is
   * where a range gets broken, so ask through it if the host has one.
   */
  ask(headers?: Record<string, string>): Promise<Response>;
  /**
   * The content type the route owes this file (`video/mp4`). Give the file a
   * name whose type the server would compress, if it compresses any.
   */
  type: string;
  /**
   * Replaces the file's bytes, as a save does. Without it the case of a changed
   * file is skipped.
   */
  change?(bytes: Uint8Array): void | Promise<void>;
}

/**
 * Stores `bytes` as a file the route serves, and answers how to ask for it.
 * Called once per test, so each test has a file no other has changed.
 */
export type MakeUrlRoute = (bytes: Uint8Array) => UrlRoute | Promise<UrlRoute>;

/** Runs the URL route suite over the route `make` answers. */
export function describeUrlRoute(name: string, make: MakeUrlRoute): void {
  const run = (check: UrlRouteCheck) => async () => {
    const bytes = sampleFile();
    await check(await make(bytes), bytes);
  };

  describe(`${name}: what a host's URL owes a format`, () => {
    it(
      'sends the whole file with its type, a validator and word that it takes ranges',
      run(assertWholeFile)
    );

    for (const [which, range, part] of sampleRanges(sampleFile().length)) {
      it(
        `answers a range ${which} (${range}) with 206 and that part`,
        run(assertRange(range, part))
      );
    }

    it('answers a range past the end with 416', run(assertPastTheEnd));
    it('answers 304, with no body, to If-None-Match with the file’s validator', run(assertKept));
    it('sends the file to If-None-Match with another validator', run(assertSentAgain));
    it('answers a range under If-Range with the file’s validator', run(assertRangeOfThisFile));
    it('sends the whole file under If-Range with another validator', run(assertRangeOfAnotherFile));
    it('does not compress a range', run(assertRangeNotCompressed));

    it('names a changed file by another validator and sends it again', async (context) => {
      const bytes = sampleFile();
      const route = await make(bytes);
      if (!route.change) return context.skip();
      await assertChangedFile(route, bytes);
    });
  });
}
