// @vitest-environment jsdom
// The descriptor suite over stand-in formats, so the suite is proved apart from
// the real ones: its elements are defined only by `load()`, the editor reads
// back what it was given, and `apply` picks a setter from the path. A second
// descriptor has the SVG's shape: its preview is given a URL and its editor the
// text, so each entry is given, and checked by, what it needs itself.
import { createReadyGate } from '../ready';

import { describeFormatDescriptor } from './format';

import type { FormatDescriptor } from '../format';

class SampleSurface extends HTMLElement {
  private readonly ready = createReadyGate(this);
  private content = '';

  connectedCallback(): void {
    this.attachShadow({ mode: 'open' }).textContent = this.content;
    this.ready.settle();
  }

  whenReady(): Promise<void> {
    return this.ready.whenReady();
  }

  setContent(content: string): void {
    this.content = content;
    if (this.shadowRoot) this.shadowRoot.textContent = content;
  }

  /** A second setter, as the sheet has for a `.sheet` document. */
  setUpperContent(content: string): void {
    this.setContent(content);
    this.dataset.upper = '';
  }

  getContent(): string {
    return this.content;
  }
}

const folderOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')));

const defineOnce = (tag: string) => {
  if (!customElements.get(tag)) customElements.define(tag, class extends SampleSurface {});
  return { tag };
};
let previewModule: object | null = null;
let editorModule: object | null = null;

const sampleFormat: FormatDescriptor = {
  id: 'sample',
  opens: ['.sample', '.smp'],
  needs: 'text',
  preview: {
    tag: 'sample-format-preview',
    load: async () => (previewModule ??= defineOnce('sample-format-preview')),
  },
  editor: {
    tag: 'sample-format-editor',
    load: async () => (editorModule ??= defineOnce('sample-format-editor')),
  },
  apply(element, file) {
    const surface = element as SampleSurface;
    surface.dataset.folder = folderOf(file.path);
    if (file.path.endsWith('.smp')) surface.setUpperContent(file.text ?? '');
    else surface.setContent(file.text ?? '');
  },
  /** What the path alone implies: here its folder, as the code format's language is. */
  applyPath(element, path) {
    element.dataset.folder = folderOf(path);
  },
};

describeFormatDescriptor(sampleFormat, [
  { path: 'notes/one.sample', text: 'one\ntwo\n' },
  { path: 'TWO.SMP', text: 'three' },
]);

let mixedPreviewModule: object | null = null;
let mixedEditorModule: object | null = null;

/** The SVG's shape: a picture's preview given the URL, and the source's editor given the text. */
const mixedFormat: FormatDescriptor = {
  id: 'mixed',
  opens: ['.mixed'],
  needs: 'url',
  preview: {
    tag: 'mixed-format-preview',
    load: async () => (mixedPreviewModule ??= defineOnce('mixed-format-preview')),
  },
  editor: {
    tag: 'mixed-format-editor',
    needs: 'text',
    load: async () => (mixedEditorModule ??= defineOnce('mixed-format-editor')),
  },
  apply(element, file) {
    // As the SVG's: the text where it is given, the URL otherwise.
    if (file.text === undefined) element.setAttribute('src', file.url ?? '');
    else (element as SampleSurface).setContent(file.text);
  },
};

describeFormatDescriptor(mixedFormat, [
  { path: 'art/shape.mixed', text: '<svg/>', url: '/raw/art/shape.mixed' },
]);
