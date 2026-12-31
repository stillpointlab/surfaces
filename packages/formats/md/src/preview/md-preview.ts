/// <reference lib="dom" />
import {
  booleanAttribute,
  createRawView,
  createReadyGate,
  createViewState,
  defineElement,
  parseView,
  type RawView,
  type ReadyGate,
  reportError,
} from '@stillpointlab/common-format';
import { html, render } from '@stillpointlab/common-format/html';

import { addCopyButtons, handleCopyClick } from './copy-code';
import { previewStyles } from './preview.styles';
import { getPreviewRenderer } from './render';

import type { PreviewElement } from '@stillpointlab/common-format';

/**
 * Read-only markdown preview web component — the companion to `<md-editor>`.
 *
 * It implements only the minimal Preview contract (`setContent`): it renders the
 * given markdown to HTML via the injected preview renderer (see
 * `setPreviewRenderer`) and shows it in its shadow root, styled with the shared
 * markdown styles. It pulls markdown rendering only — never the ProseMirror
 * editor — so importing `@stillpointlab/md-editor/preview` stays lightweight.
 *
 * The default renderer is UNSANITIZED (dev playground only); hosts must inject a
 * renderer that sanitizes before the HTML reaches the DOM.
 *
 * The `frontmatter` attribute picks how a leading `---` block renders:
 * omitted/anything else → hidden (body only); `frontmatter="panel"` → a small
 * metadata panel above the body. The mode is passed to the renderer; injected
 * renderers must forward it to `renderMarkdown` for it to take effect.
 *
 * `view="raw"` shows the Markdown source instead, exactly as set (the raw view
 * convention in common). Markdown always renders, so there is no fallback.
 *
 * `compact` draws it for a small space (a card, a list row): headings at the size
 * of the text, tight blocks, short pictures and no copy buttons. `clamp` cuts it
 * after some lines: three, or `--md-preview-clamp-lines`.
 *
 * Each code block (`<pre><code>`) is wrapped in a `div.md-code-block` and given
 * a button that copies its code (`copy-code.ts`). The element adds them after
 * the renderer's markup is placed, so a host's sanitizer never sees a button.
 */
export class MdPreview extends HTMLElement implements PreviewElement {
  private _content = '';
  private _shadowRoot: ShadowRoot;
  // Guards against out-of-order async renders: only the latest write wins.
  private renderToken = 0;
  // Settled once the latest render has landed (see the contract in common).
  private readonly ready: ReadyGate = createReadyGate(this);
  private readonly viewState = createViewState(this);
  private raw: RawView | null = null;

  static get observedAttributes(): string[] {
    return ['frontmatter', 'view', 'compact'];
  }

  constructor() {
    super();
    this._shadowRoot = this.attachShadow({ mode: 'open' });
  }

  connectedCallback(): void {
    this.renderShell();
    void this.renderContent();
  }

  attributeChangedCallback(name: string, _oldValue: string | null, newValue: string | null): void {
    if (name === 'view') {
      if (this.viewState.reflecting) return;
      this.viewState.commit(parseView(newValue), 'host');
    }
    if (this.isConnected) void this.renderContent();
  }

  disconnectedCallback(): void {
    // Invalidate any in-flight render so a late resolve doesn't write to a
    // detached root, and go pending until reconnected and rendered.
    this.renderToken++;
    this.ready.begin();
  }

  whenReady(): Promise<void> {
    return this.ready.whenReady();
  }

  /** Set the markdown source to preview. Renders asynchronously; latest call wins. */
  setContent(content: string): void {
    this._content = content;
    this.raw?.setValue(content);
    void this.renderContent();
  }

  private async renderContent(): Promise<void> {
    const token = ++this.renderToken;
    const cycle = this.ready.begin();
    if (!this.isConnected) return; // buffered until connected
    const body = this._shadowRoot.querySelector<HTMLElement>('.md-preview-body');
    const rawContainer = this._shadowRoot.querySelector<HTMLElement>('.md-preview-raw');
    if (!body || !rawContainer) return;

    const raw = this.viewState.current === 'raw';
    body.hidden = raw;
    rawContainer.hidden = !raw;
    if (raw) {
      this.raw ??= createRawView({
        value: this._content,
        language: 'markdown',
        label: 'Markdown source',
      });
      if (this.raw.element.parentNode !== rawContainer)
        rawContainer.replaceChildren(this.raw.element);
      const surface = this.raw;
      await surface.whenReady();
      if (token === this.renderToken) this.ready.settle(cycle);
      return;
    }
    this.raw = null;
    rawContainer.replaceChildren();
    try {
      const frontmatter = this.getAttribute('frontmatter') === 'panel' ? 'panel' : 'hidden';
      const markup = await getPreviewRenderer()(this._content, { frontmatter });
      if (token !== this.renderToken || !this.isConnected) return; // superseded
      // The one place a format sets markup it did not build: the renderer's
      // answer. A host injects a renderer that sanitizes what it returns
      // (`setPreviewRenderer`, `render.ts`); the default one does not, and is for
      // the dev harness alone. Everything else in the formats goes through `render`.
      // eslint-disable-next-line no-restricted-syntax
      body.innerHTML = markup;
      // Each code block gets its copy button before a host is told of the render.
      if (!booleanAttribute(this, 'compact')) addCopyButtons(body);
      this.dispatchEvent(
        new CustomEvent('md-preview-rendered', {
          detail: { root: body },
          bubbles: true,
          composed: true,
        })
      );
      this.ready.settle(cycle);
    } catch (err) {
      if (token !== this.renderToken) return;
      reportError('Failed to render markdown preview', err);
      this.ready.settle(cycle);
    }
  }

  private renderShell(): void {
    render(
      this._shadowRoot,
      html`<style></style><div class="md-preview-body"></div><div class="md-preview-raw" hidden></div><span class="md-preview-status" role="status"></span>`
    );
    this._shadowRoot.querySelector('style')!.textContent = previewStyles;
    const status = this._shadowRoot.querySelector<HTMLElement>('.md-preview-status');
    this._shadowRoot
      .querySelector('.md-preview-body')
      ?.addEventListener('click', (event) => void handleCopyClick(event, status));
  }
}

defineElement('md-preview', MdPreview);
