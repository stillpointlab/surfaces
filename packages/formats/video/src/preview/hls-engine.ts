// The HLS engine: hls.js behind `StreamEngine`. The element imports this module
// with `import()` the first time it is given a playlist, so hls.js is a file of
// its own in every build and loads for a playlist alone, never for a file.

import Hls, {
  ErrorDetails,
  ErrorTypes,
  type ErrorData,
  type HlsConfig,
  type LoadPolicy,
} from 'hls.js';

import type { StartEngine, StreamEngine } from './stream';
import type { MediaFailure } from '@stillpointlab/common-format';

/**
 * How many times hls.js asks again for a segment, a playlist or a key that
 * failed with an answer other than a 4xx: no status at all (the page's policy
 * refused the request, the connection dropped) or a server error. Left to itself it asks for
 * a segment six times more, waiting up to 8 s between, so a playlist whose
 * segments name another server said its sentence after 31.6 s and 14 policy
 * reports. Two more tries, after 1 s and 2 s, say it in about 3 s. The cost: a
 * stream on a poor connection gives up after those two, where hls.js would have
 * kept asking for half a minute. A playlist's own default is two already.
 */
const RETRIES = 2;

/** `policy` with at most `RETRIES` retries after an error; its timeouts as they were. */
function capped(policy: LoadPolicy): LoadPolicy {
  const { errorRetry } = policy.default;
  return {
    default: {
      ...policy.default,
      errorRetry: errorRetry && {
        ...errorRetry,
        maxNumRetry: Math.min(errorRetry.maxNumRetry, RETRIES),
      },
    },
  };
}

/**
 * Network errors that are about what arrived, not about its arriving: a playlist
 * that came and does not parse, or names no segment.
 */
const ARRIVED = new Set<string>([
  ErrorDetails.MANIFEST_PARSING_ERROR,
  ErrorDetails.LEVEL_PARSING_ERROR,
  ErrorDetails.LEVEL_EMPTY_ERROR,
]);

/**
 * Media errors that say the stream has nothing this browser decodes. Recovering
 * would load the same codecs into a new source and hear nothing more of them.
 */
const UNDECODABLE = new Set<string>([
  ErrorDetails.MANIFEST_INCOMPATIBLE_CODECS_ERROR,
  ErrorDetails.BUFFER_INCOMPATIBLE_CODECS_ERROR,
]);

/** Which of the element's two failures a fatal error of hls.js's is. */
function failureOf(data: ErrorData): MediaFailure {
  return data.type === ErrorTypes.NETWORK_ERROR && !ARRIVED.has(data.details) ? 'load' : 'decode';
}

/** How a fatal error of hls.js's failed, in words, for the host's error handler. */
function causeOf(data: ErrorData): string {
  const code = data.response?.code ?? 0;
  const answer = code > 0 ? `, the server answered ${code}` : '';
  return `hls.js ${data.type}: ${data.details}${answer}`;
}

/**
 * A request the server refused (`4xx`): a file the folder does not have. hls.js
 * does not retry such an answer, but for a segment of a stream with no other
 * level it asks again with a growing wait, `RETRIES` times (by its default, six:
 * 31.7 s in Chromium 158). The element says so at once.
 */
function refused(data: ErrorData): boolean {
  const code = data.response?.code ?? 0;
  return data.type === ErrorTypes.NETWORK_ERROR && code >= 400 && code < 500;
}

/**
 * What hls.js is made with; each policy given replaces hls.js's whole default,
 * so each is its default capped.
 *
 * - No worker (`enableWorker: false`): the host's policy refuses a `blob:`
 *   worker, and hls.js runs on the page's own thread without one.
 * - No content steering (`contentSteeringController: null`). A playlist with
 *   `#EXT-X-CONTENT-STEERING` names a steering file that hls.js asks for again
 *   after its `TTL` in seconds, which it takes unchecked: a file with no `TTL`
 *   was asked for 4,154 times in six seconds in Chromium. A preview plays one
 *   stream from one host and has nothing to steer between.
 * - A segment, a playlist and a key: at most `RETRIES` retries.
 */
export function engineConfig(): Partial<HlsConfig> {
  return {
    enableWorker: false,
    // hls.js's types leave null out; its own code takes it as no controller.
    contentSteeringController: null as unknown as HlsConfig['contentSteeringController'],
    fragLoadPolicy: capped(Hls.DefaultConfig.fragLoadPolicy),
    playlistLoadPolicy: capped(Hls.DefaultConfig.playlistLoadPolicy),
    keyLoadPolicy: capped(Hls.DefaultConfig.keyLoadPolicy),
  };
}

/**
 * hls.js feeding one `<video>` through Media Source Extensions, made with
 * `engineConfig()`.
 *
 * hls.js retries what it can by itself, at most `RETRIES` times after an error,
 * and says `fatal` when it has given up. A fatal media error is recovered once,
 * with `recoverMediaError()` (the source rebuilt and the media attached again,
 * where it was), unless it says no codec of the stream can be decoded; a second
 * is a failure. Every other fatal error is a failure at once, and so is a file
 * the server refused.
 */
class HlsEngine implements StreamEngine {
  private hls: Hls | null = null;

  attach(
    media: HTMLVideoElement,
    src: string,
    failed: (failure: MediaFailure, cause: string) => void
  ): void {
    // A policy given replaces hls.js's whole default, so each is its default capped.
    const hls = new Hls(engineConfig());
    this.hls = hls;
    let recovered = false;
    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (this.hls !== hls) return;
      if (!data.fatal && !refused(data)) return;
      if (data.type === ErrorTypes.MEDIA_ERROR && !recovered && !UNDECODABLE.has(data.details)) {
        recovered = true;
        hls.recoverMediaError();
        return;
      }
      // A fatal error has stopped loading already; a refusal would ask again.
      hls.stopLoad();
      failed(failureOf(data), causeOf(data));
    });
    hls.loadSource(src);
    hls.attachMedia(media);
  }

  release(): void {
    this.hls?.destroy();
    this.hls = null;
  }
}

/** hls.js where it can run here: wherever the browser has Media Source Extensions. */
export const startHls: StartEngine = () => (Hls.isSupported() ? new HlsEngine() : null);
