// How the editor asks for its source: one request, by the URL a preview is
// given. Its own module so a test can answer each request itself; how much of
// the answer is read is `read.ts`'s.

import type { SourceAnswer } from '../shared/read';

export type { SourceAnswer };

export function fetchSource(url: string, signal: AbortSignal): Promise<SourceAnswer> {
  return fetch(url, { signal });
}
