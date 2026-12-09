import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import './prosemirror-editor';

import type { ProseMirrorEditor } from './prosemirror-editor';

const CONTENT = 'Some text.';

// A drag of files from the desktop, which can carry the files' addresses as
// `text/uri-list` too: ProseMirror would type them in.
const fileTransfer = () =>
  ({
    types: ['Files', 'text/uri-list'],
    files: [new File(['DROPPED TEXT\n'], 'dropped.txt', { type: 'text/plain' })],
    dropEffect: 'copy',
    getData: (type: string) => (type === 'text/uri-list' ? 'file:///home/someone/dropped.txt' : ''),
  }) as unknown as DataTransfer;

// A drag of words.
const textTransfer = () =>
  ({
    types: ['text/plain'],
    files: [],
    dropEffect: 'copy',
    getData: (type: string) => (type === 'text/plain' ? 'WORDS ' : ''),
  }) as unknown as DataTransfer;

describe('ProseMirrorEditor drops', () => {
  beforeAll(() => {
    // ProseMirror's focus path uses execCommand for a Safari compatibility
    // workaround; jsdom does not provide the deprecated DOM method.
    if (typeof document.execCommand !== 'function') {
      Object.defineProperty(document, 'execCommand', {
        configurable: true,
        value: vi.fn(() => false),
      });
    }
    // Where a drop lands is measured on a range of the text; jsdom has no layout.
    for (const [name, value] of [
      ['getClientRects', () => []],
      ['getBoundingClientRect', () => new DOMRect()],
    ] as const) {
      if (typeof Range.prototype[name] !== 'function') {
        Object.defineProperty(Range.prototype, name, { configurable: true, value });
      }
    }
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.replaceChildren();
    delete (document as { elementFromPoint?: unknown }).elementFromPoint;
    delete (document as { caretPositionFromPoint?: unknown }).caretPositionFromPoint;
  });

  /** Mount the editor, with jsdom's missing hit testing pointing into the first paragraph. */
  async function mount(): Promise<{ el: ProseMirrorEditor; surface: HTMLElement }> {
    const el = document.createElement('md-editor') as ProseMirrorEditor;
    el.setContent(CONTENT);
    document.body.append(el);
    await el.whenReady();
    const surface = el.shadowRoot!.querySelector<HTMLElement>('.ProseMirror')!;
    const paragraph = surface.querySelector('p')!;
    Object.assign(document, {
      elementFromPoint: () => paragraph,
      caretPositionFromPoint: () => ({ offsetNode: paragraph.firstChild, offset: 4 }),
    });
    return { el, surface };
  }

  function drag(target: HTMLElement, type: string, dataTransfer: DataTransfer): Event {
    const event = new Event(type, { bubbles: true, cancelable: true, composed: true });
    Object.defineProperties(event, {
      dataTransfer: { value: dataTransfer },
      clientX: { value: 1 },
      clientY: { value: 1 },
    });
    target.dispatchEvent(event);
    return event;
  }

  it('refuses a dropped file: nothing is typed in and the browser does not open it', async () => {
    const { el, surface } = await mount();
    const changes = vi.fn();
    el.addEventListener('content-change', changes);
    const heard = vi.fn();
    document.addEventListener('drop', heard);

    const dropped = drag(surface, 'drop', fileTransfer());
    document.removeEventListener('drop', heard);

    expect(el.getContent()).toBe(CONTENT);
    expect(changes).not.toHaveBeenCalled();
    expect(dropped.defaultPrevented).toBe(true);
    // The host still hears it.
    expect(heard).toHaveBeenCalledOnce();
  });

  it('shows no drop while files are dragged over it', async () => {
    const { surface } = await mount();

    for (const type of ['dragenter', 'dragover']) {
      const data = fileTransfer();
      const event = drag(surface, type, data);
      expect(event.defaultPrevented).toBe(true);
      expect(data.dropEffect).toBe('none');
    }
  });

  it('still takes a drop of text', async () => {
    const { el, surface } = await mount();

    const data = textTransfer();
    const over = drag(surface, 'dragover', data);
    const dropped = drag(surface, 'drop', data);

    expect(over.defaultPrevented).toBe(true);
    expect(data.dropEffect).toBe('copy');
    expect(dropped.defaultPrevented).toBe(true);
    expect(el.getContent()).toBe('SomeWORDS  text.');
  });
});
