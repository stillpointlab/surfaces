// What hls.js is made with: no content steering, and each policy's retries
// capped. jsdom has no Media Source Extensions, so hls.js is said to run here,
// and loading a playlist and attaching the player are stood in for: the engine
// is made as the element makes it, and nothing is fetched.
import Hls, { ContentSteeringController } from 'hls.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { engineConfig, startHls } from './hls-engine';

/** The hls.js the engine made, once it is attached. */
function attached(): Hls {
  vi.spyOn(Hls, 'isSupported').mockReturnValue(true);
  const made: Hls[] = [];
  vi.spyOn(Hls.prototype, 'loadSource').mockImplementation(function (this: Hls) {
    made.push(this);
  });
  vi.spyOn(Hls.prototype, 'attachMedia').mockImplementation(() => undefined);
  const engine = startHls()!;
  engine.attach(document.createElement('video'), '/api/raw/talk/index.m3u8', () => undefined);
  releases.push(() => engine.release());
  return made[0];
}

const releases: (() => void)[] = [];

describe('the HLS engine', () => {
  afterEach(() => {
    for (const release of releases.splice(0)) release();
    vi.restoreAllMocks();
  });

  it('is made with no content steering, so a playlist’s steering file is never asked for', () => {
    const hls = attached();

    expect(engineConfig().contentSteeringController).toBeNull();
    expect(hls.config.contentSteeringController).toBeNull();
    // The controller that would ask for it is not among hls.js's own.
    const controllers = (hls as unknown as { networkControllers: unknown[] }).networkControllers;
    expect(controllers.some((made) => made instanceof ContentSteeringController)).toBe(false);
  });

  it('caps the retries of a segment, a playlist and a key, and keeps their timeouts', () => {
    const hls = attached();

    for (const policy of ['fragLoadPolicy', 'playlistLoadPolicy', 'keyLoadPolicy'] as const) {
      const ours = hls.config[policy].default;
      const theirs = Hls.DefaultConfig[policy].default;
      expect(ours.errorRetry?.maxNumRetry, policy).toBe(
        Math.min(theirs.errorRetry?.maxNumRetry ?? 0, 2)
      );
      expect(ours.maxLoadTimeMs, policy).toBe(theirs.maxLoadTimeMs);
      expect(ours.timeoutRetry, policy).toEqual(theirs.timeoutRetry);
    }
    // A key would be asked for eight times more by hls.js's default.
    expect(Hls.DefaultConfig.keyLoadPolicy.default.errorRetry?.maxNumRetry).toBe(8);
    expect(hls.config.keyLoadPolicy.default.errorRetry?.maxNumRetry).toBe(2);
  });

  it('runs on the page’s own thread', () => {
    expect(attached().config.enableWorker).toBe(false);
  });
});
