// How the editor reads its source: the whole file, by the URL a preview is
// given. Its own module so a test can answer each request itself.

/** What a read answers: a `Response`, or anything with its `ok`, `status` and `arrayBuffer()`. */
export interface SourceAnswer {
  ok: boolean;
  status: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export function fetchSource(url: string, signal: AbortSignal): Promise<SourceAnswer> {
  return fetch(url, { signal });
}
