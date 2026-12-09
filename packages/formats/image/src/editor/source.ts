// How the editor asks for its source: one request, by the URL a preview is
// given. Its own module so a test can answer each request itself; how much of
// the answer is read is `read.ts`'s.

/**
 * What a read answers: a `Response`, or anything with its `ok`, `status` and
 * `arrayBuffer()`. Its headers (for `Content-Length`) and its body as a stream
 * are used where it has them; an answer with no body is read whole.
 */
export interface SourceAnswer {
  ok: boolean;
  status: number;
  headers?: { get(name: string): string | null };
  body?: ReadableStream<Uint8Array> | null;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export function fetchSource(url: string, signal: AbortSignal): Promise<SourceAnswer> {
  return fetch(url, { signal });
}
