import { expect } from 'vitest';

import type { UrlRoute } from './url-route';

// The checks describeUrlRoute runs, one function per `it`, so common's own
// tests can show each one failing against a broken sample route.

/** A check: asks the route, which serves `bytes`, and throws when it breaks the contract. */
export type UrlRouteCheck = (route: UrlRoute, bytes: Uint8Array) => Promise<void>;

/**
 * The file the suite asks a route to serve: 4,096 bytes that are not text, no
 * two stretches of it alike within 251 bytes, so a part sent from the wrong
 * place shows. It repeats, and it is over a kilobyte, so a server that
 * compresses what it sends would compress it.
 */
export function sampleFile(): Uint8Array {
  return Uint8Array.from({ length: 4096 }, (_, index) => index % 251);
}

/** Other bytes, of another length: the file after a save. */
export function changedFile(): Uint8Array {
  return Uint8Array.from({ length: 5000 }, (_, index) => 250 - (index % 251));
}

/** A validator no file has. */
const ANOTHER = '"not-this-file"';

async function body(response: Response): Promise<Uint8Array> {
  return new Uint8Array(await response.arrayBuffer());
}

/** Fails with where the bytes part, not with two arrays of thousands of numbers. */
function expectBytes(actual: Uint8Array, expected: Uint8Array, what: string): void {
  expect(actual.length, `${what}: how many bytes were sent`).toBe(expected.length);
  const differs = actual.findIndex((byte, index) => byte !== expected[index]);
  expect(differs, `${what}: the first byte that differs`).toBe(-1);
}

/** The media type alone, without its parameters: `text/plain; charset=utf-8` is `text/plain`. */
function mediaType(response: Response): string | null {
  const type = response.headers.get('content-type');
  return type === null ? null : type.split(';')[0].trim().toLowerCase();
}

/** Whether the body is sent as it is: no `Content-Encoding`, or `identity`. */
function unencoded(response: Response): boolean {
  const encoding = response.headers.get('content-encoding');
  return encoding === null || encoding.trim().toLowerCase() === 'identity';
}

/** `Content-Length`, when the answer declares one and sends its body as it is. */
function expectLength(response: Response, length: number, what: string): void {
  const declared = response.headers.get('content-length');
  if (declared === null || !unencoded(response)) return;
  expect(declared, `${what}: Content-Length`).toBe(String(length));
}

/** The answer's `ETag`, after checking it is a validator: a quoted tag, weak or not. */
function expectValidator(response: Response): string {
  const etag = response.headers.get('etag');
  expect(etag, 'the whole file: ETag').not.toBeNull();
  expect(etag, 'the whole file: ETag').toMatch(/^(W\/)?"[^"]+"$/);
  return etag!;
}

/** The whole file's validator, after checking it is one. */
async function validatorOf(route: UrlRoute): Promise<string> {
  const response = await route.ask();
  await body(response);
  return expectValidator(response);
}

async function expectWhole(response: Response, route: UrlRoute, bytes: Uint8Array, what: string) {
  expect(response.status, `${what}: status`).toBe(200);
  expect(response.headers.get('content-range'), `${what}: Content-Range`).toBeNull();
  expect(mediaType(response), `${what}: Content-Type`).toBe(route.type.toLowerCase());
  expectLength(response, bytes.length, what);
  expectBytes(await body(response), bytes, what);
}

async function expectPart(
  response: Response,
  route: UrlRoute,
  bytes: Uint8Array,
  [first, last]: [number, number],
  what: string
) {
  expect(response.status, `${what}: status`).toBe(206);
  expect(response.headers.get('content-range'), `${what}: Content-Range`).toBe(
    `bytes ${first}-${last}/${bytes.length}`
  );
  expect(mediaType(response), `${what}: Content-Type`).toBe(route.type.toLowerCase());
  expectLength(response, last - first + 1, what);
  expectBytes(await body(response), bytes.slice(first, last + 1), what);
}

/** The ranges a player and pdf.js ask for, with the first and last byte each is owed. */
export function sampleRanges(
  size: number
): [name: string, range: string, part: [number, number]][] {
  return [
    ['from the start', 'bytes=0-99', [0, 99]],
    ['from the middle', 'bytes=1000-1999', [1000, 1999]],
    ['to the end', `bytes=${size - 96}-`, [size - 96, size - 1]],
    ['the last bytes', 'bytes=-100', [size - 100, size - 1]],
    ['that ends past the end', `bytes=${size - 6}-${size + 99}`, [size - 6, size - 1]],
    ['of everything, a media element’s first ask', 'bytes=0-', [0, size - 1]],
  ];
}

export const assertWholeFile: UrlRouteCheck = async (route, bytes) => {
  const response = await route.ask();
  expect(response.headers.get('accept-ranges'), 'the whole file: Accept-Ranges').toBe('bytes');
  expectValidator(response);
  await expectWhole(response, route, bytes, 'the whole file');
};

export function assertRange(range: string, part: [number, number]): UrlRouteCheck {
  return async (route, bytes) => {
    const etag = await validatorOf(route);
    const response = await route.ask({ range });
    expect(response.headers.get('etag'), `${range}: ETag, the whole file’s`).toBe(etag);
    await expectPart(response, route, bytes, part, range);
  };
}

export const assertPastTheEnd: UrlRouteCheck = async (route, bytes) => {
  const size = bytes.length;
  for (const range of [`bytes=${size}-`, `bytes=${size + 10}-${size + 20}`]) {
    const response = await route.ask({ range });
    await body(response);
    expect(response.status, `${range}: status`).toBe(416);
    // Not required, but wrong if it names another size.
    const named = response.headers.get('content-range');
    if (named !== null) expect(named, `${range}: Content-Range`).toBe(`bytes */${size}`);
  }
};

export const assertKept: UrlRouteCheck = async (route) => {
  const etag = await validatorOf(route);
  const response = await route.ask({ 'if-none-match': etag });
  expect(response.status, 'If-None-Match with the file’s validator: status').toBe(304);
  expect((await body(response)).length, 'a 304 sends no body').toBe(0);
};

export const assertSentAgain: UrlRouteCheck = async (route, bytes) => {
  await validatorOf(route);
  const response = await route.ask({ 'if-none-match': ANOTHER });
  await expectWhole(response, route, bytes, 'If-None-Match with another validator');
};

export const assertRangeOfThisFile: UrlRouteCheck = async (route, bytes) => {
  const etag = await validatorOf(route);
  // If-Range takes a strong validator alone; a route that sends a weak one is
  // asked without the mark, and may answer either way.
  if (etag.startsWith('W/')) return;
  const response = await route.ask({ range: 'bytes=1000-1999', 'if-range': etag });
  await expectPart(response, route, bytes, [1000, 1999], 'If-Range with the file’s validator');
};

export const assertRangeOfAnotherFile: UrlRouteCheck = async (route, bytes) => {
  const response = await route.ask({ range: 'bytes=1000-1999', 'if-range': ANOTHER });
  await expectWhole(response, route, bytes, 'If-Range with another validator');
};

export const assertRangeNotCompressed: UrlRouteCheck = async (route, bytes) => {
  const response = await route.ask({
    range: 'bytes=1000-1999',
    'accept-encoding': 'gzip, deflate, br',
  });
  expect(
    response.headers.get('content-encoding') ?? 'identity',
    'a range asked for by a client that takes gzip: Content-Encoding'
  ).toBe('identity');
  await expectPart(response, route, bytes, [1000, 1999], 'a range asked for with Accept-Encoding');
};

export const assertChangedFile: UrlRouteCheck = async (route) => {
  expect(route.change, 'the route’s change()').toBeTypeOf('function');
  const before = await validatorOf(route);
  const changed = changedFile();
  await route.change!(changed);

  const whole = await route.ask();
  const after = whole.headers.get('etag');
  await expectWhole(whole, route, changed, 'the changed file');
  expect(after, 'the changed file: ETag, not the one before').not.toBe(before);

  await expectWhole(
    await route.ask({ 'if-none-match': before }),
    route,
    changed,
    'If-None-Match with the validator before the change'
  );
  await expectWhole(
    await route.ask({ range: 'bytes=1000-1999', 'if-range': before }),
    route,
    changed,
    'If-Range with the validator before the change'
  );
  await expectPart(
    await route.ask({ range: 'bytes=1000-1999' }),
    route,
    changed,
    [1000, 1999],
    'a range of the changed file'
  );
};
