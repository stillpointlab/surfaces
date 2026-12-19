import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { setErrorHandler } from '@stillpointlab/common-format';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { avif, bmp, extension, gif, jpeg, png, webp, webpL, webpX } from '../testing/pictures';
import { imageOf } from '../testing/preview';

import { ImagePreview } from './image-preview';
import { words } from './words';

describe('image-preview', () => {
  beforeAll(() => {
    expect(customElements.get('image-preview')).toBe(ImagePreview);
  });

  // jsdom fetches nothing: each check of a size fails open unless a test answers it.
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setErrorHandler(null);
  });

  const create = (): ImagePreview => document.createElement('image-preview') as ImagePreview;

  it('renders an empty state without a source', () => {
    const el = create();
    document.body.appendChild(el);

    expect(el.shadowRoot?.textContent).toContain('No image selected.');
    expect(el.shadowRoot?.querySelector('img')).toBeNull();
  });

  it('sets source and alt through setSource', async () => {
    const el = create();
    el.setSource('/preview.png', 'Preview image');
    document.body.appendChild(el);

    const img = await imageOf(el);
    expect(img?.getAttribute('src')).toBe('/preview.png');
    expect(img?.getAttribute('alt')).toBe('Preview image');
  });

  it('uses an img element for svg sources', () => {
    const el = create();
    el.setSource('/diagram.svg', '<svg onload="bad">');
    document.body.appendChild(el);

    expect(el.shadowRoot?.querySelector('img')?.getAttribute('src')).toBe('/diagram.svg');
    expect(el.shadowRoot?.querySelector('svg')).toBeNull();
  });

  it('keeps fixed-size svgs at their default image size', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        text: async () => '<svg width="320" height="180" viewBox="0 0 320 180"></svg>',
      }))
    );
    const el = create();
    el.setSource('/diagram.svg', 'Diagram');
    document.body.appendChild(el);

    el.shadowRoot?.querySelector('img')?.dispatchEvent(new Event('load'));
    await el.whenReady();

    expect(el.shadowRoot?.querySelector('img')?.className).toBe('image-preview__image');
  });

  // Chromium compiles a root handler when an SVG is parsed as a document, and a
  // page's policy reports it. The size is read from the text instead.
  it('reads an svg’s size without parsing it as a document', async () => {
    const parse = vi.spyOn(DOMParser.prototype, 'parseFromString');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        text: async () => '<svg onload="bad()" viewBox="0 0 320 180"></svg>',
      }))
    );
    const el = create();
    el.setSource('/diagram.svg', 'Diagram');
    document.body.appendChild(el);

    el.shadowRoot?.querySelector('img')?.dispatchEvent(new Event('load'));
    await el.whenReady();

    expect(
      el.shadowRoot?.querySelector('img')?.classList.contains('image-preview__image--scalable')
    ).toBe(true);
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
  });

  it('allows svgs without fixed dimensions to scale inside the preview frame', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        text: async () => '<svg viewBox="0 0 320 180"></svg>',
      }))
    );
    const el = create();
    el.setSource('/diagram.svg', 'Diagram');
    document.body.appendChild(el);

    el.shadowRoot?.querySelector('img')?.dispatchEvent(new Event('load'));
    await el.whenReady();

    expect(
      el.shadowRoot?.querySelector('img')?.classList.contains('image-preview__image--scalable')
    ).toBe(true);
  });

  it('shows an error state and reports load failures', async () => {
    const handler = vi.fn();
    setErrorHandler(handler);
    const el = create();
    el.setSource('/missing.webp', 'Missing image');
    document.body.appendChild(el);

    (await imageOf(el)).dispatchEvent(new Event('error'));

    expect(el.shadowRoot?.textContent).toContain("Couldn't load this image.");
    expect(handler).toHaveBeenCalledWith('Image preview failed to load', { src: '/missing.webp' });
  });

  it('reports one failure when alt and src change together, from the image it shows', async () => {
    const handler = vi.fn();
    setErrorHandler(handler);
    const el = create();
    el.setSource('/first.png', 'First');
    document.body.appendChild(el);
    const first = await imageOf(el);

    // The next file: its alt lands first, then its src, and each draws a new <img>
    // (the second once its size is checked).
    el.setSource('/second.png', 'Second');
    const second = await imageOf(el);
    expect(second).not.toBe(first);
    expect(second.getAttribute('src')).toBe('/second.png');

    // The first image fails late: it is about a source no longer shown.
    first.dispatchEvent(new Event('error'));
    expect(handler).not.toHaveBeenCalled();
    expect(el.shadowRoot!.textContent).not.toContain("Couldn't load this image.");

    // The image that is shown fails: said once, for its own source.
    second.dispatchEvent(new Event('error'));
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith('Image preview failed to load', { src: '/second.png' });
    expect(el.shadowRoot!.textContent).toContain("Couldn't load this image.");
  });

  it('still hears the shown image after a change of alt alone, and a late load of the old one changes nothing', async () => {
    const el = create();
    el.setSource('/photo.png', 'A photo');
    document.body.appendChild(el);
    const before = await imageOf(el);
    el.setAttribute('alt', 'The same photo');
    const after = el.shadowRoot!.querySelector('img')!;
    expect(after).not.toBe(before);

    before.dispatchEvent(new Event('load'));
    await Promise.resolve();
    expect(el.shadowRoot!.querySelector('.image-preview__loading')).not.toBeNull();

    after.dispatchEvent(new Event('load'));
    await el.whenReady();
    expect(el.shadowRoot!.querySelector('.image-preview__loading')).toBeNull();
    expect(el.shadowRoot!.querySelector('img')!.getAttribute('alt')).toBe('The same photo');
  });
});

// The size check: before an image is made for a source, its first bytes are read
// for its size, in one request ended once they give it. A header that gives a
// size past the editor's bound is refused in words, with no image; wherever the
// first bytes cannot be read or do not say, the picture is shown as before.
describe('image-preview: the size check by the first bytes', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setErrorHandler(null);
    document.body.replaceChildren();
  });

  const PIECE = 4096;

  /**
   * A fetch that answers each request with `bytes` and `init`, its body given a
   * piece of 4 KiB at a time as each is asked for (`body: false` gives none);
   * each request's URL and signal, the pieces it pulled and whether it was ended.
   */
  function answering(bytes: Uint8Array, init: { status?: number; body?: false } = {}) {
    const requests: {
      url: string;
      signal?: AbortSignal | null;
      pulled: number;
      cancelled: boolean;
    }[] = [];
    const fetch = vi.fn(async (url: string, options?: RequestInit) => {
      const request = { url, signal: options?.signal, pulled: 0, cancelled: false };
      requests.push(request);
      const body = new ReadableStream<Uint8Array>(
        {
          pull(controller) {
            const at = request.pulled * PIECE;
            request.pulled += 1;
            if (at < bytes.length) controller.enqueue(bytes.slice(at, at + PIECE));
            else controller.close();
          },
          cancel() {
            request.cancelled = true;
          },
        },
        { highWaterMark: 0 }
      );
      return new Response(init.body === false ? null : body, { status: init.status ?? 200 });
    });
    vi.stubGlobal('fetch', fetch);
    return requests;
  }

  /** `header`, then `length` bytes in all. */
  const padded = (header: Uint8Array, length = 1024 * 1024) => {
    const bytes = new Uint8Array(Math.max(length, header.length));
    bytes.set(header);
    return bytes;
  };

  const media = (name: string) =>
    new Uint8Array(readFileSync(join(import.meta.dirname, '../../dev/media', name)));

  function mount(src: string, alt = 'A picture'): ImagePreview {
    const el = document.createElement('image-preview') as ImagePreview;
    el.setSource(src, alt);
    document.body.append(el);
    return el;
  }

  const status = (el: ImagePreview) => el.shadowRoot!.querySelector('.spl-status');
  const image = (el: ImagePreview) => el.shadowRoot!.querySelector('img');
  const ready = (el: ImagePreview) => el.hasAttribute('ready');
  /** Past the check's microtasks and the render its answer sets off. */
  const aTask = () => new Promise<void>((done) => setTimeout(done, 0));

  /** Refused in words, with no image, settled, and not reported as an error. */
  async function expectRefused(el: ImagePreview, width: number, height: number) {
    await el.whenReady();
    expect(image(el)).toBeNull();
    expect(status(el)?.textContent).toBe(words.tooLarge(width, height));
    expect(status(el)?.classList.contains('spl-status--empty')).toBe(true);
    expect(el.shadowRoot!.querySelector('.image-preview__loading')).toBeNull();
  }

  /** Shown: its image drawn, pending until it loads, settled once it has. */
  async function expectShown(el: ImagePreview, src: string) {
    const img = await imageOf(el);
    expect(img.getAttribute('src')).toBe(src);
    expect(ready(el)).toBe(false);
    img.dispatchEvent(new Event('load'));
    await el.whenReady();
    // Drawn again once loaded, as before the check: an image of the same source.
    expect(image(el)?.getAttribute('src')).toBe(src);
    expect(status(el)).toBeNull();
  }

  describe('a header that gives a size past the bound', () => {
    // VP8 (lossy WebP): the frame tag, the start code, then 14-bit sides.
    const vp8 = (width: number, height: number) =>
      webp('VP8 ', [
        0,
        0,
        0,
        0x9d,
        0x01,
        0x2a,
        width & 0xff,
        width >> 8,
        height & 0xff,
        height >> 8,
      ]);

    it.each([
      ['a PNG', png(20_000, 20_000), 20_000, 20_000],
      ['a JPEG', jpeg(12_000, 10_000), 12_000, 10_000],
      ['a GIF, by its screen', gif([20_000, 20_000], [0, 0, 10, 10]), 20_000, 20_000],
      [
        'a GIF, by its first frame’s reach',
        gif([100, 100], [0, 0, 20_000, 20_000]),
        20_000,
        20_000,
      ],
      ['a lossy WebP (VP8)', vp8(16_383, 16_383), 16_383, 16_383],
      ['a lossless WebP (VP8L)', webpL(16_384, 16_384), 16_384, 16_384],
      ['a WebP with a canvas (VP8X)', webpX(20_000, 20_000), 20_000, 20_000],
      ['an AVIF', avif('avif', [[20_000, 20_000]]), 20_000, 20_000],
      ['a BMP', bmp(20_000, 20_000), 20_000, 20_000],
      ['a PNG with a side past 65,535, of few pixels', png(70_000, 10), 70_000, 10],
    ])('%s: refused in words, with no image', async (_kind, header, width, height) => {
      const handler = vi.fn();
      setErrorHandler(handler);
      const requests = answering(padded(header));
      const el = mount('/files/large');

      expect(image(el)).toBeNull();
      expect(ready(el)).toBe(false);
      await expectRefused(el, width, height);
      expect(handler).not.toHaveBeenCalled();
      // One request, ended after its first piece: the header was in it.
      expect(requests).toEqual([
        expect.objectContaining({ url: '/files/large', pulled: 1, cancelled: true }),
      ]);
    });

    it('says the size in words a person reads', async () => {
      answering(gif([100, 100], [0, 0, 20_000, 20_000]));
      const el = mount('/files/large.gif');
      await el.whenReady();
      expect(status(el)?.textContent).toBe(
        'This picture is 20,000 × 20,000 pixels, 400 megapixels. The preview shows pictures of ' +
          'up to 100 megapixels, with no side over 65,535 pixels.'
      );
    });

    it('stays refused across a move, with no second request', async () => {
      const requests = answering(png(20_000, 20_000));
      const el = mount('/files/large.png');
      await expectRefused(el, 20_000, 20_000);

      el.remove();
      expect(ready(el)).toBe(false);
      document.body.append(el);
      await expectRefused(el, 20_000, 20_000);
      expect(requests).toHaveLength(1);
    });

    it('from a data: URL, read by the same request', async () => {
      const bytes = png(20_000, 20_000);
      const el = mount(`data:image/png;base64,${Buffer.from(bytes).toString('base64')}`);
      await expectRefused(el, 20_000, 20_000);
    });
  });

  describe('shown', () => {
    it('at the bound itself: 10,000 × 10,000', async () => {
      const requests = answering(padded(png(10_000, 10_000)));
      const el = mount('/files/bound.png');
      await expectShown(el, '/files/bound.png');
      expect(requests).toEqual([expect.objectContaining({ pulled: 1, cancelled: true })]);
    });

    it.each([
      'quarters.jpg',
      'quarters.png',
      'quarters-16.png',
      'quarters.gif',
      'quarters.webp',
      'quarters-lossless.webp',
      'alpha.webp',
      'quarters.avif',
      'quarters.bmp',
      'moving.gif',
      'moving.png',
      'moving.webp',
    ])('%s, within it', async (name) => {
      answering(media(name));
      await expectShown(mount(`/files/${name}`), `/files/${name}`);
    });

    it('from a data: URL within it', async () => {
      const src = `data:image/png;base64,${Buffer.from(media('quarters.png')).toString('base64')}`;
      await expectShown(mount(src), src);
    });
  });

  describe('fails open: the picture is shown as before the check', () => {
    it('when the request throws (another origin with no CORS, say)', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          throw new TypeError('Failed to fetch');
        })
      );
      await expectShown(
        mount('https://elsewhere.example/large.png'),
        'https://elsewhere.example/large.png'
      );
    });

    it('when the answer is not OK', async () => {
      const requests = answering(png(20_000, 20_000), { status: 403 });
      await expectShown(mount('/files/signed.png'), '/files/signed.png');
      expect(requests[0]?.cancelled).toBe(true);
    });

    it('when the answer has no body', async () => {
      answering(png(20_000, 20_000), { body: false });
      await expectShown(mount('/files/large.png'), '/files/large.png');
    });

    it('when the first bytes name no kind known here, read no further than 64 KiB', async () => {
      const requests = answering(new Uint8Array(1024 * 1024).fill(0x41));
      await expectShown(mount('/files/text'), '/files/text');
      // 16 pieces of 4 KiB are 64 KiB.
      expect(requests).toEqual([expect.objectContaining({ pulled: 16, cancelled: true })]);
    });

    it('when a kind’s size comes past the first 64 KiB: a JPEG’s frame header, a GIF’s first frame', async () => {
      const app = new Uint8Array(50_002);
      app.set([0xff, 0xe2, 50_000 >> 8, 50_000 & 0xff]);
      const late = new Uint8Array(2 + 2 * app.length + 20);
      late.set([0xff, 0xd8]);
      late.set(app, 2);
      late.set(app, 2 + app.length);
      late.set(jpeg(20_000, 20_000).subarray(20), 2 + 2 * app.length);
      answering(padded(late));
      await expectShown(mount('/files/late.jpg'), '/files/late.jpg');

      answering(padded(gif([100, 100], [0, 0, 20_000, 20_000], extension(0xfe, 70_000))));
      await expectShown(mount('/files/late.gif'), '/files/late.gif');
    });

    it('when the file is an SVG at a URL that does not say so: one request for the check', async () => {
      const requests = answering(
        new TextEncoder().encode(
          '<svg xmlns="http://www.w3.org/2000/svg" width="99999" height="99999"/>'
        )
      );
      await expectShown(mount('/goods/42/image'), '/goods/42/image');
      expect(requests).toHaveLength(1);
    });
  });

  it('checks no SVG named by its URL: the image is drawn at once, and only its sizing is read', async () => {
    const fetch = vi.fn(async () => new Response('<svg viewBox="0 0 2 2"></svg>'));
    vi.stubGlobal('fetch', fetch);
    const asked: number[] = [];
    for (const src of ['/files/diagram.svg', "data:image/svg+xml,%3Csvg viewBox='0 0 2 2'/%3E"]) {
      const el = mount(src);
      expect(image(el)?.getAttribute('src')).toBe(src);
      image(el)!.dispatchEvent(new Event('load'));
      await el.whenReady();
      asked.push(fetch.mock.calls.length);
      el.remove();
    }
    // The sizing read of the `.svg` file once it loaded, as before; none for the data: URL.
    expect(asked).toEqual([1, 1]);
    expect(fetch).toHaveBeenCalledWith('/files/diagram.svg');
  });

  describe('the ready gate and a source that changes', () => {
    /** A fetch whose answers wait until a test gives each. */
    function held() {
      const waiting: {
        url: string;
        signal?: AbortSignal | null;
        answer: (bytes: Uint8Array<ArrayBuffer>) => void;
      }[] = [];
      vi.stubGlobal(
        'fetch',
        vi.fn(
          (url: string, options?: RequestInit) =>
            new Promise<Response>((resolve) => {
              waiting.push({
                url,
                signal: options?.signal,
                answer: (bytes) => resolve(new Response(bytes)),
              });
            })
        )
      );
      return waiting;
    }

    it('is pending while the check runs, with no image and the loading line', async () => {
      const waiting = held();
      const el = mount('/files/photo.png');
      await aTask();
      expect(ready(el)).toBe(false);
      expect(image(el)).toBeNull();
      expect(el.shadowRoot!.querySelector('.image-preview__loading')).not.toBeNull();

      waiting[0]!.answer(png(120, 80));
      await expectShown(el, '/files/photo.png');
    });

    it('is pending while the check runs, and settles once it refuses', async () => {
      const waiting = held();
      const el = mount('/files/large.png');
      await aTask();
      expect(ready(el)).toBe(false);

      waiting[0]!.answer(png(20_000, 20_000));
      await expectRefused(el, 20_000, 20_000);
    });

    it('a check answered late for a source no longer shown is dropped, and its request ended', async () => {
      const waiting = held();
      const el = mount('/files/large.png');
      await aTask();
      el.setSource('/files/photo.png', 'A photo');
      await aTask();
      expect(waiting.map((request) => request.url)).toEqual([
        '/files/large.png',
        '/files/photo.png',
      ]);
      expect(waiting[0]!.signal?.aborted).toBe(true);

      // The first source's answer, past the bound, comes after: it is not said.
      waiting[0]!.answer(png(20_000, 20_000));
      await aTask();
      expect(status(el)?.textContent).not.toContain('megapixels');
      expect(ready(el)).toBe(false);

      waiting[1]!.answer(png(120, 80));
      await expectShown(el, '/files/photo.png');
    });

    it('a check answered late within the bound draws no image for a source no longer shown', async () => {
      const waiting = held();
      const el = mount('/files/photo.png');
      await aTask();
      el.setSource('/files/large.png', 'Large');
      waiting[0]!.answer(png(120, 80));
      await aTask();
      expect(image(el)).toBeNull();

      waiting[1]!.answer(png(20_000, 20_000));
      await expectRefused(el, 20_000, 20_000);
    });

    it('lets a check go for the empty source, and settles', async () => {
      const waiting = held();
      const el = mount('/files/large.png');
      await aTask();
      el.setSource('');
      expect(waiting[0]!.signal?.aborted).toBe(true);
      await el.whenReady();
      waiting[0]!.answer(png(20_000, 20_000));
      await aTask();
      expect(status(el)?.textContent).toBe(words.empty);
    });
  });
});
