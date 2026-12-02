// What a preview over an `<audio>` or a `<video>` needs that is not its own:
// which of its two failures a media element met, and letting a media element go.
// The audio and video previews are alike in everything but the tag they hold,
// and each is written on these two. Controls of their own are not here.

/**
 * Why a media element failed: its file did not arrive (`load`), or it arrived
 * and the browser has no decoder for it (`decode`).
 */
export type MediaFailure = 'load' | 'decode';

// `MediaError`'s codes, by number: jsdom, where the elements' tests run, has no
// `MediaError` to name them by.
const MEDIA_ERR_DECODE = 3;
const MEDIA_ERR_SRC_NOT_SUPPORTED = 4;
const MEDIA_ERRORS: Record<number, string> = {
  1: 'MEDIA_ERR_ABORTED',
  2: 'MEDIA_ERR_NETWORK',
  [MEDIA_ERR_DECODE]: 'MEDIA_ERR_DECODE',
  [MEDIA_ERR_SRC_NOT_SUPPORTED]: 'MEDIA_ERR_SRC_NOT_SUPPORTED',
};

/**
 * How long the question to the address may wait for an answer, in ms. It is
 * generous on purpose: a slow disk or a far server is not to be called a
 * failure early, since the answer only tells two failures apart. The limit is
 * there so that `ready` settles at all when a server never answers.
 */
export const MEDIA_PROBE_TIMEOUT_MS = 30_000;

/** Which failure a media element met, and how that was told, for the host's error handler. */
export interface MediaFailureReport {
  failure: MediaFailure;
  /**
   * How it failed, in words: the media element's own error when no question was
   * asked, or what the question to the address found (a status that is not a
   * success, a network error with no answer, no answer in time, or a file that
   * arrived and the player cannot read, with the status it arrived under).
   */
  cause: string;
  /** The address gave no answer within `MEDIA_PROBE_TIMEOUT_MS`: a `load` failure. */
  timedOut: boolean;
}

/**
 * Which of the two failures `media` met, once its `error` event has fired.
 *
 * `MediaError.code` says it only sometimes. A network failure part way through
 * is `MEDIA_ERR_NETWORK` and a bad frame while playing is `MEDIA_ERR_DECODE`,
 * but a source that never played is `MEDIA_ERR_SRC_NOT_SUPPORTED` in Chromium
 * and Firefox alike, whether the server answered 404 or sent bytes no decoder
 * reads (only the browsers' own messages differ, and those are not a contract).
 * So for that code the address is asked once, by itself: an answer that is not
 * a success, or no answer, is `load`; a success is the bytes having arrived,
 * so `decode`. It is asked for its first byte alone, since a whole file let go
 * unread is still sent in part before the cancel lands (half a megabyte of a
 * long one, measured on the local host's probe). A file with no first byte
 * (`416`) is there all the same, and no decoder reads nothing, so `decode`.
 * The browser's cache is neither read nor filled by the question. An address
 * that does not answer within `MEDIA_PROBE_TIMEOUT_MS` is `load`.
 */
export async function mediaFailureOf(media: HTMLMediaElement): Promise<MediaFailure> {
  return (await explainMediaFailure(media)).failure;
}

/** `mediaFailureOf`, with how the failure was told, for a report to the host. */
export async function explainMediaFailure(media: HTMLMediaElement): Promise<MediaFailureReport> {
  const code = media.error?.code;
  const own = (failure: MediaFailure): MediaFailureReport => ({
    failure,
    cause:
      code === undefined || code === null
        ? 'the player gave no error code'
        : `the player's own error, ${MEDIA_ERRORS[code] ?? 'code'} (${code})`,
    timedOut: false,
  });
  if (code === MEDIA_ERR_DECODE) return own('decode');
  if (code !== MEDIA_ERR_SRC_NOT_SUPPORTED) return own('load');
  const src = media.currentSrc || media.getAttribute('src') || '';
  if (!src) return { failure: 'load', cause: 'the player had no address to ask', timedOut: false };
  const asking = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    asking.abort();
  }, MEDIA_PROBE_TIMEOUT_MS);
  try {
    const response = await fetch(src, {
      cache: 'no-store',
      headers: { range: 'bytes=0-0' },
      signal: asking.signal,
    });
    void response.body?.cancel().catch(() => undefined);
    const answered = `the server answered ${response.status}`;
    // A success is no cause by itself: what failed then is the reading of the file.
    if (response.status === 416) {
      return { failure: 'decode', cause: `the file is empty (${answered})`, timedOut: false };
    }
    return response.ok
      ? {
          failure: 'decode',
          cause: `the file arrived (${answered}) and the player cannot read it`,
          timedOut: false,
        }
      : { failure: 'load', cause: answered, timedOut: false };
  } catch {
    return timedOut
      ? {
          failure: 'load',
          cause: `the server gave no answer within ${MEDIA_PROBE_TIMEOUT_MS / 1000} s`,
          timedOut: true,
        }
      : { failure: 'load', cause: 'no answer: a network error', timedOut: false };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Let a media element go: it stops sounding and stops arriving. Pausing alone
 * leaves its download running; taking its source away and loading nothing ends
 * that, and leaves it empty.
 */
export function releaseMedia(media: HTMLMediaElement): void {
  media.pause();
  media.removeAttribute('src');
  media.load();
}
