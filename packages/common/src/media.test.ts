// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { explainMediaFailure, MEDIA_PROBE_TIMEOUT_MS, mediaFailureOf, releaseMedia } from './media';

/** An `<audio>` that met `code`, at `src`; jsdom never sets `error` itself. */
function failed(code: number | null, src = 'http://host.test/clip.mp3'): HTMLAudioElement {
  const media = document.createElement('audio');
  media.setAttribute('src', src);
  Object.defineProperty(media, 'error', { value: code === null ? null : { code } });
  return media;
}

describe('mediaFailureOf', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('takes a decode error and a network error at their word, asking nothing', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);

    expect(await mediaFailureOf(failed(3))).toBe('decode');
    expect(await mediaFailureOf(failed(2))).toBe('load');
    expect(await mediaFailureOf(failed(1))).toBe('load');
    expect(await mediaFailureOf(failed(null))).toBe('load');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('asks the address once when the source was not supported: an answer that arrived is decode', async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({ cancel: () => void (cancelled = true) });
    const fetch = vi.fn(async () => new Response(body, { status: 200 }));
    vi.stubGlobal('fetch', fetch);

    expect(await mediaFailureOf(failed(4))).toBe('decode');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('http://host.test/clip.mp3', {
      cache: 'no-store',
      headers: { range: 'bytes=0-0' },
      signal: expect.any(AbortSignal),
    });
    expect(cancelled).toBe(true);
  });

  it('is decode for the one byte asked for, and for an empty file, which has none', async () => {
    vi.stubGlobal('fetch', async () => new Response('x', { status: 206 }));
    expect(await mediaFailureOf(failed(4))).toBe('decode');

    vi.stubGlobal('fetch', async () => new Response('{"ok":false}', { status: 416 }));
    expect(await mediaFailureOf(failed(4))).toBe('decode');
  });

  it('is load when the address answers a refusal, or nothing at all', async () => {
    vi.stubGlobal('fetch', async () => new Response('{"ok":false}', { status: 404 }));
    expect(await mediaFailureOf(failed(4))).toBe('load');

    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await mediaFailureOf(failed(4))).toBe('load');
  });

  it('is load when there was no source to ask', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const media = document.createElement('audio');
    Object.defineProperty(media, 'error', { value: { code: 4 } });

    expect(await mediaFailureOf(media)).toBe('load');
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('mediaFailureOf, given no answer', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** A server that never answers: the request waits until it is let go. */
  function silent(): ReturnType<typeof vi.fn> {
    const fetch = vi.fn(
      (_url: string, { signal }: { signal: AbortSignal }) =>
        new Promise<Response>((_, reject) => {
          signal.addEventListener('abort', () =>
            reject(new DOMException('The operation was aborted.', 'AbortError'))
          );
        })
    );
    vi.stubGlobal('fetch', fetch);
    return fetch;
  }

  it('is load once the generous limit has passed, and not before', async () => {
    vi.useFakeTimers();
    const fetch = silent();
    expect(MEDIA_PROBE_TIMEOUT_MS).toBe(30_000);
    let settled: string | null = null;
    void mediaFailureOf(failed(4)).then((failure) => (settled = failure));

    await vi.advanceTimersByTimeAsync(MEDIA_PROBE_TIMEOUT_MS - 1);
    expect(settled).toBeNull();
    const { signal } = fetch.mock.calls[0][1] as { signal: AbortSignal };
    expect(signal.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toBe('load');
    expect(signal.aborted).toBe(true);
  });

  it('says it was no answer within the limit', async () => {
    vi.useFakeTimers();
    silent();
    const report = explainMediaFailure(failed(4));
    await vi.advanceTimersByTimeAsync(MEDIA_PROBE_TIMEOUT_MS);

    expect(await report).toEqual({
      failure: 'load',
      cause: 'the server gave no answer within 30 s',
      timedOut: true,
    });
  });

  it('lets the timer go once the server answers', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', async () => new Response('x', { status: 206 }));

    expect((await explainMediaFailure(failed(4))).failure).toBe('decode');
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('explainMediaFailure', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [3, 'decode', "the player's own error, MEDIA_ERR_DECODE (3)"],
    [2, 'load', "the player's own error, MEDIA_ERR_NETWORK (2)"],
    [1, 'load', "the player's own error, MEDIA_ERR_ABORTED (1)"],
    [null, 'load', 'the player gave no error code'],
  ])('says the player’s own error %s when it asks nothing', async (code, failure, cause) => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);

    expect(await explainMediaFailure(failed(code))).toEqual({ failure, cause, timedOut: false });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    [404, 'the server answered 404'],
    [500, 'the server answered 500'],
  ])('says the server’s status when it is a refusal, %s', async (status, cause) => {
    vi.stubGlobal('fetch', async () => new Response(null, { status }));

    expect(await explainMediaFailure(failed(4))).toEqual({
      failure: 'load',
      cause,
      timedOut: false,
    });
  });

  // A success is not a cause: the file is there, and what failed is reading it.
  it.each([
    [206, 'the file arrived (the server answered 206) and the player cannot read it'],
    [200, 'the file arrived (the server answered 200) and the player cannot read it'],
    [416, 'the file is empty (the server answered 416)'],
  ])('says the file arrived when the server answered %s', async (status, cause) => {
    vi.stubGlobal('fetch', async () => new Response(null, { status }));

    expect(await explainMediaFailure(failed(4))).toEqual({
      failure: 'decode',
      cause,
      timedOut: false,
    });
  });

  it('says a network error with no answer', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch');
    });

    expect(await explainMediaFailure(failed(4))).toEqual({
      failure: 'load',
      cause: 'no answer: a network error',
      timedOut: false,
    });
  });

  it('says there was no address to ask', async () => {
    const media = document.createElement('audio');
    Object.defineProperty(media, 'error', { value: { code: 4 } });

    expect(await explainMediaFailure(media)).toEqual({
      failure: 'load',
      cause: 'the player had no address to ask',
      timedOut: false,
    });
  });
});

describe('releaseMedia', () => {
  afterEach(() => vi.restoreAllMocks());

  it('pauses, takes the source away, then loads nothing, in that order', () => {
    const calls: string[] = [];
    const media = document.createElement('video');
    media.setAttribute('src', '/clip.webm');
    vi.spyOn(media, 'pause').mockImplementation(() => void calls.push('pause'));
    vi.spyOn(media, 'load').mockImplementation(
      () => void calls.push(`load with src ${media.getAttribute('src')}`)
    );

    releaseMedia(media);

    expect(calls).toEqual(['pause', 'load with src null']);
    expect(media.hasAttribute('src')).toBe(false);
  });
});
