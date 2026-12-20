// A link from a note to a file beside it. Markdown names the file by an address
// relative to the note (`[plan](plan.md)`, `[spec](../specs/a.md)`), and the
// page's own address is not the note's, so the browser would leave the page for
// `/plan.md`, which is nothing. Once `<md-preview>` has rendered, each such
// address is read against the note's folder, as a picture's is
// (`note-images.ts`), and pointed at the file's own address in the page,
// `#/file/<path>`: following it opens the file in its preview, with Back to
// return.
//
// An address with a scheme (`https:`, `mailto:`) is left as written, and still
// opens in a tab of its own. So is one that climbs out of the served folder,
// and a fragment alone (`#section`). A fragment after a path is dropped: the
// page's fragment is the file's address, and has no place for a heading's.

import { formatAddress } from './address';
import { noteImagePath } from './note-images';

/** The attribute that keeps a link's address as the note wrote it. */
const WRITTEN = 'data-note-href';

/**
 * Point every link under `root` that names a file in the served folder at that
 * file's address in the page. The address as written is kept on the link, so
 * this may run again, and again with another `notePath` when the note is moved.
 */
export function resolveNoteLinks(root: ParentNode, notePath: string): void {
  for (const link of root.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const written = link.getAttribute(WRITTEN) ?? link.getAttribute('href') ?? '';
    const path = noteImagePath(notePath, written);
    if (path === null) continue;
    link.setAttribute(WRITTEN, written);
    const address = formatAddress({ view: 'preview', path });
    if (link.getAttribute('href') !== address) link.setAttribute('href', address);
    // The renderer sends every link that leaves the page to a tab of its own
    // (`markdown.ts`). This one stays in the page.
    link.removeAttribute('target');
    link.removeAttribute('rel');
  }
}
