// A picture in the rich view, drawn from where the host says it is.
//
// Markdown names an image by an address, and an address beside the note
// (`![](pic.png)`) means nothing to the page the editor is on: the browser would
// ask the page's own folder for it. The host knows where the note is. So before
// a picture is drawn the editor asks, with an `image-resolve` event on the
// element (it bubbles and crosses shadow roots): `detail.src` is the address as
// the Markdown writes it, and a host that knows the file calls
// `detail.use(address)` with one the browser can load. Left alone, the picture
// is drawn from the address as written, as before.
//
// The address in the note never changes: it is what is saved. The view draws an
// `<img>` whose `src` is the host's and keeps the note's own beside it
// (`data-md-src`), which is what the schema reads if the browser hands such an
// image back (a drop, a paste of the editor's own markup).

import { Plugin } from 'prosemirror-state';

import type { Node } from 'prosemirror-model';
import type { NodeView } from 'prosemirror-view';

/** What an `image-resolve` event carries. */
export interface ImageResolveDetail {
  /** The image's address as the Markdown writes it. */
  src: string;
  /** Draws the picture from `address` in place of `src`. The note is not changed. */
  use(address: string): void;
}

/** The attribute, on a picture the view draws, that keeps the address as the note writes it. */
export const WRITTEN_SRC = 'data-md-src';

/**
 * Asks the host where the picture at `src` is: the address to draw it from,
 * which is `src` itself when no one answers. `use` counts while the event is
 * being heard and not after, and the last call wins.
 */
export function resolveImage(editor: HTMLElement, src: string): string {
  let address = src;
  let asking = true;
  const detail: ImageResolveDetail = {
    src,
    use: (given) => {
      if (asking && typeof given === 'string' && given !== '') address = given;
    },
  };
  editor.dispatchEvent(
    new CustomEvent<ImageResolveDetail>('image-resolve', {
      detail,
      bubbles: true,
      composed: true,
    })
  );
  asking = false;
  return address;
}

function setOrRemove(element: Element, name: string, value: unknown): void {
  if (typeof value === 'string') element.setAttribute(name, value);
  else element.removeAttribute(name);
}

function draw(image: HTMLImageElement, written: string, resolve: (src: string) => string): void {
  image.setAttribute(WRITTEN_SRC, written);
  const address = resolve(written);
  // Set only when it differs, so a picture that stays where it is does not load again.
  if (image.getAttribute('src') !== address) image.setAttribute('src', address);
}

class ImageView implements NodeView {
  readonly dom: HTMLImageElement;

  constructor(
    private node: Node,
    private readonly resolve: (src: string) => string
  ) {
    this.dom = document.createElement('img');
    this.draw();
  }

  update(node: Node): boolean {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.draw();
    return true;
  }

  // The `<img>` is the view's own: nothing in it is read back into the note.
  ignoreMutation(): boolean {
    return true;
  }

  private draw(): void {
    const { src, alt, title } = this.node.attrs;
    setOrRemove(this.dom, 'alt', alt);
    setOrRemove(this.dom, 'title', title);
    draw(this.dom, typeof src === 'string' ? src : '', this.resolve);
  }
}

/** Draws each image through `resolve`, the editor's question to its host. */
export function imageViewPlugin(resolve: (src: string) => string): Plugin {
  return new Plugin({
    props: {
      nodeViews: {
        image: (node) => new ImageView(node, resolve),
      },
    },
  });
}

/**
 * Asks again for every picture drawn under `root`, for a host whose answer has
 * changed (the note was moved to another folder).
 */
export function refreshImages(root: ParentNode, resolve: (src: string) => string): void {
  for (const image of root.querySelectorAll<HTMLImageElement>(`img[${WRITTEN_SRC}]`)) {
    draw(image, image.getAttribute(WRITTEN_SRC) ?? '', resolve);
  }
}
