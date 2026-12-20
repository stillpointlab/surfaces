// A picture beside a note. Markdown names an image by an address relative to
// the note (`![](pic.png)`, `![](../art/a.svg)`), and the page's own address is
// not the note's, so the browser would ask for `/pic.png`, which is nothing.
// Once `<md-preview>` has rendered, each such address is read against the
// note's folder and pointed at the raw route, which serves the file itself.
//
// An address with a scheme (`https:`, `data:`) is left as written: the page's
// policy lets an `https:` image load, and no other. One that climbs out of the
// served folder is left as written too, and shows as a broken image.
//
// The note's editor draws its own pictures, and asks where each one is
// (`image-resolve`). The pane answers with the same address (`noteImageAddress`).

import { rawAddress } from './host-client';

/** The attribute that keeps an image's address as the note wrote it. */
const WRITTEN = 'data-note-src';

/**
 * The path, in the served folder, of the file an image address in the note at
 * `notePath` names: against the note's folder, or the served folder itself for
 * an address that starts with `/`. `null` for an address that is not a path in
 * the folder: one with a scheme or a host, an empty one, one that cannot be
 * decoded, and one that climbs out.
 */
export function noteImagePath(notePath: string, address: string): string | null {
  const written = address.trim();
  if (/^[a-z][a-z0-9+.-]*:/i.test(written) || written.startsWith('//')) return null;
  // A query or a fragment is not part of a file's name; the raw route reads neither.
  const path = written.replace(/[?#].*$/s, '');
  if (!path || path.includes('\\')) return null;

  const segments = path.startsWith('/') ? [] : notePath.split('/').slice(0, -1);
  for (const encoded of path.split('/')) {
    let segment: string;
    try {
      segment = decodeURIComponent(encoded);
    } catch {
      return null;
    }
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      if (segments.length === 0) return null;
      segments.pop();
    } else if (segment.includes('/') || segment.includes('\\')) return null;
    else segments.push(segment);
  }
  return segments.length === 0 ? null : segments.join('/');
}

/**
 * The raw route's address of the file an image address in the note at
 * `notePath` names, or `null` when it is not a file in the served folder.
 */
export function noteImageAddress(notePath: string, written: string): string | null {
  const path = noteImagePath(notePath, written);
  return path === null ? null : rawAddress(path);
}

/**
 * Point every image under `root` that names a file beside the note at the raw
 * route. The address as written is kept on the image, so this may run again,
 * and again with another `notePath` when the note is moved.
 */
export function resolveNoteImages(root: ParentNode, notePath: string): void {
  for (const image of root.querySelectorAll<HTMLImageElement>('img[src]')) {
    const written = image.getAttribute(WRITTEN) ?? image.getAttribute('src') ?? '';
    const address = noteImageAddress(notePath, written);
    if (address === null) continue;
    image.setAttribute(WRITTEN, written);
    if (image.getAttribute('src') !== address) image.setAttribute('src', address);
  }
}
