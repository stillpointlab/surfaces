// @vitest-environment node
// The URL route suite over a sample route, so the suite is proved apart from
// any host's server: it passes on a route that keeps the contract, and each
// check fails on a route that breaks the one rule it holds.
import { describe, expect, it } from 'vitest';

import { describeUrlRoute } from './url-route';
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

import type { UrlRoute } from './url-route';
import type { UrlRouteCheck } from './url-route-checks';

/** One way the sample route breaks the contract. */
type Fault =
  | 'no-ranges'
  | 'no-accept-ranges'
  | 'no-validator'
  | 'wrong-type'
  | 'range-off-by-one'
  | 'content-range-of-another-size'
  | 'no-validator-on-a-range'
  | 'clamps-past-the-end'
  | '416-names-another-size'
  | 'ignores-if-none-match'
  | '304-with-a-body'
  | '304-to-any-validator'
  | 'ignores-if-range'
  | 'compresses-a-range'
  | 'one-validator-for-ever'
  | 'weak-validator';

/** A route that keeps the contract, in memory, or breaks it in one way. */
function sampleRoute(bytes: Uint8Array, fault?: Fault): UrlRoute {
  let file = bytes;
  let version = 1;
  const etag = () => {
    const tag = fault === 'one-validator-for-ever' ? '"1"' : `"${file.length}-${version}"`;
    return fault === 'weak-validator' ? `W/${tag}` : tag;
  };
  const matches = (asked: string) =>
    asked.split(',').some((one) => one.trim().replace(/^W\//, '') === etag().replace(/^W\//, ''));

  const ask = async (headers: Record<string, string> = {}): Promise<Response> => {
    const base: Record<string, string> = {
      'content-type': fault === 'wrong-type' ? 'application/octet-stream' : 'Video/MP4; x=1',
    };
    if (fault !== 'no-accept-ranges') base['accept-ranges'] = 'bytes';
    if (fault !== 'no-validator') base.etag = etag();
    const whole = () =>
      new Response(file.slice(), {
        status: 200,
        headers: { ...base, 'content-length': String(file.length) },
      });

    const ifNoneMatch = headers['if-none-match'];
    if (ifNoneMatch !== undefined && fault !== 'ignores-if-none-match') {
      if (fault === '304-with-a-body' && matches(ifNoneMatch)) {
        return new Response(file.slice(), { status: 200, headers: base });
      }
      if (matches(ifNoneMatch) || fault === '304-to-any-validator') {
        return new Response(null, { status: 304, headers: base });
      }
    }

    const range = headers.range;
    if (range === undefined || fault === 'no-ranges') return whole();
    const ifRange = headers['if-range'];
    if (ifRange !== undefined && fault !== 'ignores-if-range' && ifRange !== etag()) return whole();

    const size = file.length;
    const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(range) ?? [];
    let first = from === '' ? size - Number(to) : Number(from);
    let last = from === '' || to === '' ? size - 1 : Math.min(Number(to), size - 1);
    if (first >= size || first > last) {
      if (fault === 'clamps-past-the-end') return whole();
      const named = fault === '416-names-another-size' ? size + 1 : size;
      return new Response(null, {
        status: 416,
        headers: { ...base, 'content-range': `bytes */${named}` },
      });
    }
    const declared = fault === 'content-range-of-another-size' ? size + 1 : size;
    const answer: Record<string, string> = {
      ...base,
      'content-range': `bytes ${first}-${last}/${declared}`,
    };
    if (fault === 'range-off-by-one') {
      first += 1;
      last += 1;
    }
    if (fault === 'no-validator-on-a-range') delete answer.etag;
    if (fault === 'compresses-a-range' && /gzip/.test(headers['accept-encoding'] ?? '')) {
      answer['content-encoding'] = 'gzip';
      return new Response(file.slice(first, first + 20), { status: 206, headers: answer });
    }
    answer['content-length'] = String(last - first + 1);
    return new Response(file.slice(first, last + 1), { status: 206, headers: answer });
  };

  return {
    type: 'video/mp4',
    ask,
    change: (next) => {
      file = next;
      version += 1;
    },
  };
}

describeUrlRoute('a route that keeps the contract', (bytes) => sampleRoute(bytes));

describeUrlRoute('a route with no way to change its file', (bytes) => {
  const { ask, type } = sampleRoute(bytes);
  return { ask, type };
});

const ranges = sampleRanges(sampleFile().length);
const range = (name: string): UrlRouteCheck => {
  const [, asked, part] = ranges.find(([which]) => which === name)!;
  return assertRange(asked, part);
};

describe('each check fails on the route that breaks its rule', () => {
  const broken: [Fault, string, UrlRouteCheck][] = [
    ['no-accept-ranges', 'Accept-Ranges', assertWholeFile],
    ['no-validator', 'ETag', assertWholeFile],
    ['wrong-type', 'Content-Type', assertWholeFile],
    ['no-ranges', 'status', range('from the start')],
    ['range-off-by-one', 'the first byte that differs', range('from the middle')],
    ['content-range-of-another-size', 'Content-Range', range('to the end')],
    ['no-validator-on-a-range', 'ETag, the whole file’s', range('the last bytes')],
    ['wrong-type', 'Content-Type', range('that ends past the end')],
    ['clamps-past-the-end', 'status', assertPastTheEnd],
    ['416-names-another-size', 'Content-Range', assertPastTheEnd],
    ['ignores-if-none-match', 'status', assertKept],
    ['304-with-a-body', 'status', assertKept],
    ['304-to-any-validator', 'status', assertSentAgain],
    ['ignores-if-range', 'If-Range with another validator: status', assertRangeOfAnotherFile],
    ['no-ranges', 'If-Range with the file’s validator: status', assertRangeOfThisFile],
    ['compresses-a-range', 'Content-Encoding', assertRangeNotCompressed],
    ['one-validator-for-ever', 'ETag, not the one before', assertChangedFile],
    ['304-to-any-validator', 'the validator before the change: status', assertChangedFile],
    [
      'ignores-if-range',
      'If-Range with the validator before the change: status',
      assertChangedFile,
    ],
  ];

  it.each(broken)('%s: fails on %s', async (fault, message, check) => {
    const bytes = sampleFile();
    await expect(check(sampleRoute(bytes, fault), bytes)).rejects.toThrow(message);
  });

  it('every check passes on the route that keeps the contract', async () => {
    const checks = new Set(broken.map(([, , check]) => check));
    for (const check of checks) {
      const bytes = sampleFile();
      await check(sampleRoute(bytes), bytes);
    }
  });

  it('asks a route with a weak validator for no range under If-Range, and holds it to the rest', async () => {
    const bytes = sampleFile();
    const asked: Record<string, string>[] = [];
    const route = sampleRoute(bytes, 'weak-validator');
    await assertRangeOfThisFile(
      { ...route, ask: (headers = {}) => (asked.push(headers), route.ask(headers)) },
      bytes
    );
    expect(asked.some((headers) => 'if-range' in headers)).toBe(false);
    await assertKept(route, bytes);
    await assertWholeFile(route, bytes);
  });

  it('a route without change() fails the changed-file check when it is run on it', async () => {
    const bytes = sampleFile();
    const { ask, type } = sampleRoute(bytes);
    await expect(assertChangedFile({ ask, type }, bytes)).rejects.toThrow('change()');
  });
});
