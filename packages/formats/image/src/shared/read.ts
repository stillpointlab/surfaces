// How much of its source the editor reads: the bytes as they arrive, in the one
// request it made, never past a byte limit, and no further than the first bytes
// where those already say the file will be refused. The rest is not asked for.
// The preview reads its first bytes alone by the same reader (see
// `image-preview.ts`), so it lives where both entries reach it.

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

/**
 * What a file's first bytes say: refuse it by them (read no further, and answer
 * them), read on to the end, or wait for more.
 */
export type Verdict = 'refuse' | 'read' | 'more';

export interface ReadBounds {
  /** The most bytes read of a file: a file longer is not read whole. */
  limit: number;
  /** How many first bytes are enough for `verdict` to say `refuse` or `read`. */
  first: number;
  /** What the bytes so far say; `enough` once `first` have come, when `more` is taken as `read`. */
  verdict(bytes: Uint8Array, enough: boolean): Verdict;
}

export type SourceRead =
  /** The whole file. */
  | { kind: 'whole'; bytes: Uint8Array<ArrayBuffer> }
  /** The first bytes alone, which say it is refused; the rest was not read. */
  | { kind: 'first'; bytes: Uint8Array<ArrayBuffer> }
  /** Past the limit: its length where the answer said it, or `null` where it was counted. */
  | { kind: 'over'; length: number | null };

/**
 * Read the answer's body within `bounds`. A length the answer says is past the
 * limit ends it before anything is read; a body with no length is counted and
 * ended once it passes. The first bytes are asked of `verdict` until it says
 * `refuse` (the body is ended, and they are answered) or `read`. An answer with
 * no body (a test's) is read whole.
 */
export async function readSource(answer: SourceAnswer, bounds: ReadBounds): Promise<SourceRead> {
  const length = lengthOf(answer);
  if (length !== null && length > bounds.limit) {
    answer.body?.cancel().catch(() => {});
    return { kind: 'over', length };
  }
  if (!answer.body) return { kind: 'whole', bytes: new Uint8Array(await answer.arrayBuffer()) };

  const reader = answer.body.getReader();
  const end = () => void reader.cancel().catch(() => {});
  // Made at the length said, so a whole file is not copied again; grown where there is none.
  let buffer = new Uint8Array(length ?? 64 * 1024);
  let total = 0;
  let deciding = true;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (total + value.length > bounds.limit) {
      end();
      return { kind: 'over', length: null };
    }
    if (total + value.length > buffer.length) {
      const grown = new Uint8Array(Math.max(buffer.length * 2, total + value.length));
      grown.set(buffer.subarray(0, total));
      buffer = grown;
    }
    buffer.set(value, total);
    total += value.length;
    if (deciding) {
      const verdict = bounds.verdict(buffer.subarray(0, total), total >= bounds.first);
      if (verdict === 'refuse') {
        end();
        return { kind: 'first', bytes: buffer.slice(0, total) };
      }
      deciding = verdict === 'more' && total < bounds.first;
    }
  }
  return { kind: 'whole', bytes: total === buffer.length ? buffer : buffer.slice(0, total) };
}

/** The length the answer says, from `Content-Length`, or `null` where it says none. */
function lengthOf(answer: SourceAnswer): number | null {
  const header = answer.headers?.get('content-length')?.trim();
  return header && /^\d+$/.test(header) ? Number(header) : null;
}
