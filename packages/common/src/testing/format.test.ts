// @vitest-environment jsdom
// The descriptor suite over stand-in formats, so the suite is proved apart from
// the real ones: its elements are defined only by `load()`, the editor reads
// back what it was given, and `apply` picks a setter from the path. A second
// descriptor has the SVG's shape: its preview is given a URL and its editor the
// text, so each entry is given, and checked by, what it needs itself.
import { describe, expect, it } from 'vitest';

import { createReadyGate } from '../ready';

import { describeFormatDescriptor, knowsProblems } from './format';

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

let markedModule: object | null = null;
const MARK = [0x4d, 0x52, 0x4b, 0x01];
const startsWithMark = (head: Uint8Array) => MARK.every((byte, at) => head[at] === byte);

/** A format given a URL that knows its files by their first bytes, and may open another's ending. */
const markedFormat: FormatDescriptor = {
  id: 'marked',
  opens: ['.marked'],
  mayOpen: ['.sample'],
  needs: 'url',
  preview: {
    tag: 'marked-format-preview',
    load: async () => (markedModule ??= defineOnce('marked-format-preview')),
  },
  apply(element, file) {
    element.setAttribute('src', file.url ?? '');
  },
  knows: startsWithMark,
};

describeFormatDescriptor(markedFormat, [{ path: 'a/one.marked', url: '/raw/a/one.marked' }], {
  heads: [new Uint8Array([...MARK, 9, 9, 9]), new Uint8Array(MARK)],
});

describe('knowsProblems', () => {
  const head = new Uint8Array([...MARK, 9, 9, 9]);
  const base = { id: 'x', opens: ['.x'] };

  it('finds nothing in a descriptor that keeps the rules, or has none of this', () => {
    expect(knowsProblems(markedFormat, [head])).toEqual([]);
    expect(knowsProblems(base)).toEqual([]);
  });

  it('says a `mayOpen` needs a `knows`, and its endings are not in `opens`', () => {
    expect(knowsProblems({ ...base, mayOpen: ['.ts'] })).toEqual(['mayOpen without knows']);
    expect(knowsProblems({ ...base, mayOpen: ['.x'], knows: startsWithMark }, [head])).toEqual([
      '".x" is in both opens and mayOpen',
    ]);
  });

  it('wants a head to try a `knows` on, and none without one', () => {
    expect(knowsProblems({ ...base, knows: startsWithMark })).toEqual([
      'knows without a head to try it on',
    ]);
    expect(knowsProblems(base, [head])).toEqual(['heads given for a descriptor without knows']);
  });

  it('says a `knows` that takes anything, text or zeros', () => {
    expect(knowsProblems({ ...base, knows: () => true }, [head])).toEqual([
      'knows says yes to an empty head',
      'knows says yes to 512 bytes of text',
      'knows says yes to 512 zero bytes',
    ]);
    expect(knowsProblems({ ...base, knows: (bytes) => bytes[0] === 0x54 }, [head])).toEqual([
      'knows says yes to 512 bytes of text',
      'knows says no to head 0',
    ]);
  });

  it('says a `knows` that throws on a short head, or answers other than a boolean', () => {
    const reads = (bytes: Uint8Array) => {
      if (bytes.length < 4) throw new RangeError('short');
      return startsWithMark(bytes);
    };
    const problems = knowsProblems({ ...base, knows: reads }, [head]);
    expect(problems).toContain('knows threw on an empty head: RangeError: short');
    expect(problems).toContain('knows threw on the first 3 bytes of head 0: RangeError: short');
    expect(
      knowsProblems({ ...base, knows: (() => undefined) as unknown as () => boolean }, [head])
    ).toContain('knows answered undefined to an empty head');
  });

  it('says a head longer than a host reads', () => {
    const long = new Uint8Array(513);
    long.set(MARK);
    expect(knowsProblems({ ...base, knows: startsWithMark }, [long])).toEqual([
      'head 0 is 513 bytes, more than 512',
    ]);
  });
});
