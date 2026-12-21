// The descriptor suite over the `./format` entry alone, so the suite sees the tag
// as importing it left it: one sample per image type the format opens.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describeFormatDescriptor } from '@stillpointlab/common-format/testing';
import { describe, expect, it } from 'vitest';

import { imageFormat } from './format';
import { whenImage } from './testing/preview';

/** The first 512 bytes of the package's own samples: what `knows` is tried on. */
const headOf = (name: string) =>
  new Uint8Array(readFileSync(join(import.meta.dirname, '../dev/media', name))).slice(0, 512);

const svg =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 2 2'%3E%3Crect width='2' height='2'/%3E%3C/svg%3E";

describeFormatDescriptor(
  imageFormat,
  [
    { path: 'photos/beach.JPG', url: '/files/photos/beach.JPG' },
    { path: 'photos/beach.jpeg', url: '/files/photos/beach.jpeg' },
    { path: 'logo.png', url: '/files/logo.png' },
    { path: 'spinner.gif', url: '/files/spinner.gif' },
    { path: 'hero.webp', url: '/files/hero.webp' },
    { path: 'hero.avif', url: '/files/hero.avif' },
    { path: 'old.bmp', url: '/files/old.bmp' },
    { path: 'icons/square.svg', url: svg },
  ],
  // jsdom fetches no image: finish the load the element waits for, once its
  // check of the size has drawn the image (it fails open here, as jsdom's fetch
  // of a path throws).
  {
    load: (element) => whenImage(element, (img) => img.dispatchEvent(new Event('load'))),
    // One per signature. An SVG has none: it is text.
    heads: [
      'quarters.png',
      'quarters.jpg',
      'quarters.gif',
      'quarters.webp',
      'quarters.avif',
      'quarters.bmp',
    ].map(headOf),
  }
);

describe('imageFormat.apply', () => {
  it('sets the URL as the source and the file name as its alternative text', async () => {
    await imageFormat.preview.load();
    const element = document.createElement(imageFormat.preview.tag);
    imageFormat.apply(element, { path: 'photos/beach.jpg', url: '/files/beach.jpg' });

    expect(element.getAttribute('src')).toBe('/files/beach.jpg');
    expect(element.getAttribute('alt')).toBe('beach.jpg');
  });

  it('gives the editor the URL as its source and the file name as its label', async () => {
    await imageFormat.editor!.load();
    const element = document.createElement(imageFormat.editor!.tag);
    document.body.append(element);
    imageFormat.apply(element, { path: 'photos/beach.jpg', url: '/files/beach.jpg' });

    const frame = element.shadowRoot?.querySelector('.image-editor');
    expect(frame?.getAttribute('aria-label')).toBe('beach.jpg');
    element.remove();
  });
});
