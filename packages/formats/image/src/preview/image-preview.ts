/// <reference lib="dom" />

import {
  createReadyGate,
  createStatus,
  defineElement,
  type ReadyGate,
  reportError,
  STATUS_MESSAGES,
} from '@stillpointlab/common-format';
import { html, render } from '@stillpointlab/common-format/html';

import { FIRST_BYTES, overBound } from '../shared/bound';
import { readHeader } from '../shared/headers';
import { readSource, type Verdict } from '../shared/read';

import { previewStyles } from './preview.styles';
import { svgRootAttributes } from './svg-root';
import { words } from './words';

import type { ImagePreviewElement } from '@stillpointlab/common-format';
import type { SafeHtml } from '@stillpointlab/common-format/html';

/** `refused`: its first bytes give a size past the bound, so no image is made for it. */
type ImageState = 'empty' | 'loading' | 'loaded' | 'error' | 'refused';
type SvgSizing = 'fixed' | 'scalable';

/**
 * A source's size, checked by its first bytes before an `<img>` is made for it:
 * under way, or done, with the size past the bound it found, or `null` where
 * the picture is shown.
 */
interface SizeCheck {
  src: string;
  request: AbortController;
  done: boolean;
  over: [number, number] | null;
}

/** A URL that names an SVG: by its ending, or a `data:` URL's type. */
const SVG_URL = /\.svg(?:$|[?#])|^data:image\/svg\+xml[;,]/i;

export class ImagePreview extends HTMLElement implements ImagePreviewElement {
  private readonly root: ShadowRoot;
  private state: ImageState = 'empty';
  private svgSizing: SvgSizing = 'fixed';
  private check: SizeCheck | null = null;
  // Pending while a source's size is checked and its image loads; settled once
  // it has loaded or failed or been refused, or when there is nothing to show.
  private readonly ready: ReadyGate = createReadyGate(this);

  static get observedAttributes(): string[] {
    return ['src', 'alt'];
  }

  constructor() {
    super();
    this.root = this.attachShadow({ mode: 'open' });
  }

  connectedCallback(): void {
    this.syncStateFromSource();
    this.render();
  }

  disconnectedCallback(): void {
    this.ready.begin();
  }

  whenReady(): Promise<void> {
    return this.ready.whenReady();
  }

  attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void {
    if (oldValue === newValue) return;
    if (name === 'src') {
      this.syncStateFromSource();
    }
    if (this.isConnected) this.render();
    // Out of the page a new source, the empty one among them, lets the image go
    // now; the new one loads once the element is back.
    else if (name === 'src') this.root.querySelector('img')?.remove();
  }

  setSource(src: string, alt?: string): void {
    if (alt !== undefined) {
      this.setAttribute('alt', alt);
    }
    if (src) {
      this.setAttribute('src', src);
    } else {
      this.removeAttribute('src');
    }
  }

  private get src(): string {
    return this.getAttribute('src')?.trim() ?? '';
  }

  private get alt(): string {
    return this.getAttribute('alt') ?? '';
  }

  private syncStateFromSource(): void {
    const src = this.src;
    // A check of another source is about one no longer shown: it is ended, and
    // its answer dropped. One of this source is kept, done or under way.
    if (this.check && this.check.src !== src) {
      this.check.request.abort();
      this.check = null;
    }
    this.state = !src ? 'empty' : this.check?.over ? 'refused' : 'loading';
    this.svgSizing = 'fixed';
  }

  /**
   * Check the source's size by its first bytes, then draw: the image where they
   * say nothing past the bound, the refusal where they do. An SVG is not
   * checked: its header gives no size, and its sizing is read once it loads.
   */
  private startCheck(src: string): void {
    const check: SizeCheck = { src, request: new AbortController(), done: false, over: null };
    this.check = check;
    if (SVG_URL.test(src)) {
      check.done = true;
      return;
    }
    void sizeOverBound(src, check.request.signal).then((over) => {
      // The source changed while its first bytes were read: the new one has its own check.
      if (this.check !== check) return;
      check.done = true;
      check.over = over;
      if (over) this.state = 'refused';
      if (this.isConnected) this.render();
    });
  }

  private handleLoad = async (): Promise<void> => {
    if (this.state === 'loaded') return;
    this.state = 'loaded';
    const src = this.src;
    const sizing = await classifySvgSizing(src);
    // The source changed while its SVG was read: the new one has its own load to come.
    if (this.src !== src) return;
    this.svgSizing = sizing;
    this.render();
  };

  private handleError = (): void => {
    this.state = 'error';
    reportError('Image preview failed to load', { src: this.src });
    this.render();
  };

  private render(): void {
    const src = this.src;
    const alt = this.alt;
    if (src && this.state === 'loading' && !this.check) this.startCheck(src);

    let body: SafeHtml | null = null;
    if (src) {
      const imageClass =
        this.svgSizing === 'scalable'
          ? 'image-preview__image image-preview__image--scalable'
          : 'image-preview__image';
      body = html`
        <div class="image-preview__frame">
          ${
            this.state === 'error' || this.state === 'refused' || !this.check?.done
              ? ''
              : html`<img class="${imageClass}" src="${src}" alt="${alt}" />`
          }
        </div>`;
    }

    render(
      this.root,
      html`
      <style></style>
      <div class="image-preview" part="container">${body}</div>
    `
    );
    this.root.querySelector('style')!.textContent = previewStyles;
    this.renderStatus();

    // Each render makes a new <img>, which loads its source and says so itself.
    // The one it replaced may still say something late (its `alt` and `src`
    // changed together, say): that is about a source no longer shown, so only the
    // image in the element is heard. Nothing is lost by it: the image that is
    // there always has its own load or error to come.
    const img = this.root.querySelector('img');
    if (img) {
      const current = (): boolean => this.root.contains(img);
      img.addEventListener('load', () => current() && void this.handleLoad(), { once: true });
      img.addEventListener('error', () => current() && this.handleError(), { once: true });
    }

    if (this.state === 'loading') this.ready.begin();
    else this.ready.settle();
  }

  /** The empty, loading, error or refused placeholder over the frame. */
  private renderStatus(): void {
    if (!this.src) {
      this.root.querySelector('.image-preview')?.append(createStatus('empty', words.empty));
    } else if (this.state === 'loading') {
      const overlay = document.createElement('div');
      overlay.className = 'image-preview__loading';
      overlay.append(createStatus('loading', STATUS_MESSAGES.loading));
      this.root.querySelector('.image-preview__frame')?.append(overlay);
    } else if (this.state === 'error') {
      this.root.querySelector('.image-preview__frame')?.append(createStatus('error', words.failed));
    } else if (this.state === 'refused' && this.check?.over) {
      // Said plainly, not as a failure: the file is there, and past the bound.
      this.root
        .querySelector('.image-preview__frame')
        ?.append(createStatus('empty', words.tooLarge(...this.check.over)));
    }
  }
}

/**
 * The size a source's header gives, where it is past the bound; `null` where
 * the picture is shown. Its first bytes alone are read, in one request that is
 * ended once they give the size or `FIRST_BYTES` have come. The check fails
 * open: wherever the first bytes cannot be read (the request throws, as one to
 * another origin without CORS does, or answers an error or no body) or do not
 * say (no kind known here, a kind whose size comes later, an SVG), the picture
 * is shown as it was before there was a check. Only a header that gives a size
 * past the bound refuses it.
 */
async function sizeOverBound(src: string, signal: AbortSignal): Promise<[number, number] | null> {
  try {
    const answer = await fetch(src, { signal });
    if (!answer.ok || !answer.body) {
      answer.body?.cancel().catch(() => {});
      return null;
    }
    // Given with no headers, so nothing is made at a long file's `Content-Length`.
    const read = await readSource(
      {
        ok: answer.ok,
        status: answer.status,
        body: answer.body,
        arrayBuffer: () => answer.arrayBuffer(),
      },
      { limit: Infinity, first: FIRST_BYTES, verdict: firstBytesSay }
    );
    if (read.kind === 'over') return null;
    // Judged by `FIRST_BYTES` alone, however the bytes came in pieces.
    const header = readHeader(read.bytes.subarray(0, FIRST_BYTES));
    if (!header || header.width === null || header.height === null) return null;
    return overBound(header.width, header.height) ? [header.width, header.height] : null;
  } catch {
    return null;
  }
}

/**
 * Whether the first bytes so far give a size or name an SVG: the read ends once
 * they do, or once enough have come.
 */
function firstBytesSay(bytes: Uint8Array, enough: boolean): Verdict {
  const header = readHeader(bytes);
  const said =
    header !== null && (header.kind === 'svg' || (header.width !== null && header.height !== null));
  // `refuse` here ends the read: the preview wants the first bytes, and no more.
  return enough || said ? 'refuse' : 'more';
}

async function classifySvgSizing(src: string): Promise<SvgSizing> {
  if (!/\.svg(?:$|[?#])/i.test(src)) return 'fixed';

  try {
    const response = await fetch(src);
    if (!response.ok) return 'fixed';
    // Read as text, not parsed as a document: see `svg-root.ts`.
    const root = svgRootAttributes(await response.text());
    if (!root) return 'fixed';

    const width = root.get('width') ?? null;
    const height = root.get('height') ?? null;
    return hasFixedSvgLength(width) && hasFixedSvgLength(height) ? 'fixed' : 'scalable';
  } catch {
    return 'fixed';
  }
}

function hasFixedSvgLength(value: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.endsWith('%')) return false;
  return /^\d*\.?\d+(?:px|pt|pc|mm|cm|in)?$/i.test(trimmed);
}

defineElement('image-preview', ImagePreview);
