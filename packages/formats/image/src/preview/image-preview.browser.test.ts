// The preview's size check with the browser's own fetch and decoders: each kind
// in `dev/media/` is read for its size and then shown, decoded at its own size;
// a picture whose header gives a size past the bound is refused with no image
// made, from a path (its answer stood in for), a `blob:` URL and a `data:` URL
// alike. Each test waits for the element's ready signal, never a time.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { gif, png } from '../testing/pictures';

import { words } from './words';

import './index';

import type { ImagePreview } from './image-preview';

const media = (name: string) => new URL(`../../dev/media/${name}`, import.meta.url).href;

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

async function previewed(src: string): Promise<ImagePreview> {
  const el = document.createElement('image-preview') as ImagePreview;
  el.style.width = '640px';
  el.style.height = '480px';
  document.body.append(el);
  el.setSource(src, src.slice(src.lastIndexOf('/') + 1));
  await el.whenReady();
  return el;
}

const image = (el: ImagePreview) => el.shadowRoot!.querySelector('img');
const status = (el: ImagePreview) => el.shadowRoot!.querySelector('.spl-status')?.textContent;
const blobUrl = (bytes: Uint8Array) => URL.createObjectURL(new Blob([bytes as BlobPart]));
const dataUrl = (bytes: Uint8Array) =>
  `data:image/gif;base64,${btoa(String.fromCharCode(...bytes))}`;

describe('<image-preview> in a browser', () => {
  it.each([
    ['quarters.jpg', 120, 80],
    ['quarters.png', 120, 80],
    ['quarters.webp', 120, 80],
    ['quarters.gif', 120, 80],
    ['quarters.avif', 120, 80],
    ['quarters.bmp', 12, 8],
    ['moving.gif', 120, 80],
    ['square.svg', 120, 80],
  ])('%s is shown, decoded at its own size', async (name, width, height) => {
    const fetches = vi.spyOn(globalThis, 'fetch');
    const el = await previewed(media(name));

    const img = image(el)!;
    expect(img.complete).toBe(true);
    expect([img.naturalWidth, img.naturalHeight]).toEqual([width, height]);
    expect(status(el)).toBeUndefined();
    // Vite gives these small files as `data:` URLs: each read once for its size,
    // and the SVG, named by its URL's type, not checked and not read for its sizing.
    const reads = fetches.mock.calls.filter(([url]) => String(url) === media(name));
    expect(reads).toHaveLength(name.endsWith('.svg') ? 0 : 1);
  });

  const bomb = gif([100, 100], [0, 0, 20_000, 20_000]);

  it.each([
    ['a blob: URL', () => blobUrl(bomb)],
    ['a data: URL', () => dataUrl(bomb)],
    [
      'a path',
      () => {
        // The file's first bytes, as a server answers them.
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(bomb));
        return '/files/large.gif';
      },
    ],
  ])('a GIF of 20,000 × 20,000 from %s is refused, and no image is made', async (_from, src) => {
    const el = await previewed(src());
    expect(image(el)).toBeNull();
    expect(status(el)).toBe(words.tooLarge(20_000, 20_000));
  });

  it('a picture within the bound from a blob: URL is shown', async () => {
    const bytes = new Uint8Array(await (await fetch(media('quarters.png'))).arrayBuffer());
    const el = await previewed(blobUrl(bytes));
    expect(image(el)?.naturalWidth).toBe(120);
  });

  it('a PNG of 20,000 × 20,000 by its header, from a blob: URL, is refused', async () => {
    const el = await previewed(blobUrl(png(20_000, 20_000)));
    expect(image(el)).toBeNull();
    expect(status(el)).toBe(words.tooLarge(20_000, 20_000));
  });
});
