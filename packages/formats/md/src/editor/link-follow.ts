// Following a link from the rich view. A click in an editor puts the caret in
// the link, so the link is followed by Ctrl-click, or ⌘-click on a Mac, as in
// other editors. The editor does not know where a link leads: `plan.md` is a
// file beside the note in one host and a good in another. So it asks first, with
// a `link-follow` event a host may take, and opens the link itself only when no
// host did and the address is one a browser can open from anywhere.
//
// No engine import here: the view's props take these functions as they are.

import type { Mark } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';

/** The detail of the `link-follow` event: the link's address as the Markdown writes it. */
export interface LinkFollowDetail {
  href: string;
}

/** Set on a link the rich view drew, so its `title` is not read back as the link's own. */
export const DRAWN = 'data-md-link';
/** The link's own title, on a link the rich view drew: `[text](address "title")`. */
export const OWN_TITLE = 'data-md-link-title';

/** The schemes the editor opens itself, in a tab of its own, when no host takes the link. */
const OPENED = new Set(['http:', 'https:', 'mailto:']);

/** Whether this is a Mac, where the key is ⌘ and Ctrl-click opens the context menu. */
export function isMac(): boolean {
  const platform =
    (navigator as { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform ??
    '';
  return /mac|iphone|ipad/i.test(platform);
}

/** The words under a link's address when the pointer rests on it. */
export const followHint = (mac: boolean): string =>
  mac ? '\u2318-click to follow' : 'Ctrl-click to follow';

/** A link's `title` in the rich view: its own title if it has one, its address, and the hint. */
export function linkTitle(mark: Mark, mac: boolean): string {
  const { href, title } = mark.attrs as { href: string; title: string | null };
  return [title, href, followHint(mac)].filter((line) => line).join('\n');
}

/**
 * How the rich view draws a link: as the schema does, with the hint as its
 * `title`. This is the view's own drawing. What is copied or written out comes
 * from the schema, which knows nothing of the hint.
 */
export function linkMarkView(mac = isMac()): (mark: Mark) => { dom: HTMLElement } {
  return (mark) => {
    const { href, title } = mark.attrs as { href: string; title: string | null };
    const dom = document.createElement('a');
    dom.setAttribute('href', href);
    dom.setAttribute(DRAWN, '');
    if (title) dom.setAttribute(OWN_TITLE, title);
    dom.title = linkTitle(mark, mac);
    return { dom };
  };
}

/**
 * The title of a link read from HTML. A link the rich view drew gives its own
 * title, or none; any other link gives its `title` attribute. The browser copies
 * a link's attributes when it splits one, and the hint must not come back as the
 * link's title.
 */
export function ownTitle(link: HTMLElement): string | null {
  return link.hasAttribute(DRAWN) ? link.getAttribute(OWN_TITLE) : link.getAttribute('title');
}

/**
 * Follow `href` for `editor`: ask with a `link-follow` event, which bubbles,
 * crosses shadow roots and can be cancelled. A host that knows where the address
 * leads cancels it and goes there. Left alone, an `http:`, `https:` or `mailto:`
 * address opens in a tab of its own, and any other does nothing.
 */
export function followLink(editor: HTMLElement, href: string): void {
  const asked = new CustomEvent<LinkFollowDetail>('link-follow', {
    detail: { href },
    bubbles: true,
    composed: true,
    cancelable: true,
  });
  if (!editor.dispatchEvent(asked)) return;
  const scheme = /^([a-z][a-z0-9+.-]*:)/i.exec(href.trim())?.[1].toLowerCase();
  if (scheme !== undefined && OPENED.has(scheme)) {
    window.open(href.trim(), '_blank', 'noopener,noreferrer');
  }
}

/** The link under a mouse event, when it is in `root`. */
function linkUnder(event: Event, root: HTMLElement): HTMLAnchorElement | null {
  const target = event.target;
  const element = target instanceof Element ? target : (target as Node | null)?.parentElement;
  const link = element?.closest<HTMLAnchorElement>('a[href]') ?? null;
  return link !== null && root.contains(link) ? link : null;
}

/**
 * The view's handlers for a Ctrl-click (⌘-click on a Mac) on a link. The press
 * is taken from ProseMirror, which would select the block under it, and from
 * the browser, which would move the caret. The click follows the link. They run
 * in a read-only view too.
 */
export function linkFollowHandlers(
  editor: HTMLElement,
  mac = isMac()
): {
  mousedown: (view: EditorView, event: MouseEvent) => boolean;
  click: (view: EditorView, event: MouseEvent) => boolean;
} {
  const asks = (event: MouseEvent): boolean =>
    event.button === 0 &&
    (mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey) &&
    !event.shiftKey &&
    !event.altKey;
  return {
    mousedown(view, event) {
      if (!asks(event) || linkUnder(event, view.dom) === null) return false;
      event.preventDefault();
      return true;
    },
    click(view, event) {
      if (!asks(event)) return false;
      const link = linkUnder(event, view.dom);
      if (link === null) return false;
      event.preventDefault();
      followLink(editor, link.getAttribute('href') ?? '');
      return true;
    },
  };
}
