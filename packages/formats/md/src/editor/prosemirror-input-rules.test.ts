import { TextSelection } from 'prosemirror-state';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import './prosemirror-editor';

import type { ProseMirrorEditor } from './prosemirror-editor';
import type { EditorView } from 'prosemirror-view';

beforeAll(() => {
  // ProseMirror's focus path uses execCommand, which jsdom does not provide.
  if (typeof document.execCommand !== 'function') {
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn(() => false),
    });
  }
});

afterEach(() => document.body.replaceChildren());

async function mount(content = ''): Promise<{ el: ProseMirrorEditor; view: EditorView }> {
  const el = document.createElement('md-editor') as ProseMirrorEditor;
  el.setContent(content);
  document.body.append(el);
  await el.whenReady();
  const view = (el as unknown as { view: EditorView }).view;
  return { el, view };
}

/** Put the cursor at the end of the document's last block of text. */
function cursorAtEnd(view: EditorView): void {
  const end = TextSelection.atEnd(view.state.doc);
  view.dispatch(view.state.tr.setSelection(end));
}

/** Type text as a keyboard does: each character is offered to the input rules first. */
function type(view: EditorView, text: string): void {
  for (const char of text) {
    const { from, to } = view.state.selection;
    const handled = view.someProp('handleTextInput', (handle) =>
      handle(view, from, to, char, () => view.state.tr.insertText(char, from, to))
    );
    if (!handled) view.dispatch(view.state.tr.insertText(char, from, to));
  }
}

function press(view: EditorView, key: string): void {
  view.dom.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

/** The document's blocks as `type` or `type:attr`, in order. */
function blocks(view: EditorView): string[] {
  const out: string[] = [];
  view.state.doc.forEach((node) => {
    const attr = node.attrs.level ?? node.attrs.language;
    out.push(attr === undefined ? node.type.name : `${node.type.name}:${attr}`);
  });
  return out;
}

describe('md-editor: a heading typed as markdown', () => {
  it.each([1, 2, 3, 4, 5, 6])('makes a level %i heading of that many # and a space', async (n) => {
    const { el, view } = await mount();
    type(view, `${'#'.repeat(n)} Title`);
    expect(blocks(view)).toEqual([`heading:${n}`]);
    expect(el.getContent()).toBe(`${'#'.repeat(n)} Title`);
  });

  it('leaves seven # as text', async () => {
    const { view } = await mount();
    type(view, '####### x');
    expect(blocks(view)).toEqual(['paragraph']);
    expect(view.state.doc.textContent).toBe('####### x');
  });

  it('leaves a # that is not at the start of the line', async () => {
    const { view } = await mount();
    type(view, 'issue # 4');
    expect(blocks(view)).toEqual(['paragraph']);
    expect(view.state.doc.textContent).toBe('issue # 4');
  });

  it('turns a line that already has text into a heading, keeping the text', async () => {
    const { el, view } = await mount('some text\n');
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
    type(view, '## ');
    expect(blocks(view)).toEqual(['heading:2']);
    expect(el.getContent()).toBe('## some text\n');
  });

  it('gives the typed text back on Backspace', async () => {
    const { view } = await mount();
    type(view, '# ');
    expect(blocks(view)).toEqual(['heading:1']);
    press(view, 'Backspace');
    expect(blocks(view)).toEqual(['paragraph']);
    expect(view.state.doc.textContent).toBe('# ');
  });
});

describe('md-editor: a code span typed as markdown', () => {
  it('marks the text between two backticks as code and drops the backticks', async () => {
    const { el, view } = await mount();
    type(view, 'run `npm test` now');
    expect(view.state.doc.textContent).toBe('run npm test now');
    expect(el.getContent()).toBe('run `npm test` now');
  });

  it('does not carry the code mark into what is typed next', async () => {
    const { view } = await mount();
    type(view, '`a`b');
    const code = view.state.schema.marks.code;
    const para = view.state.doc.firstChild!;
    expect(para.childCount).toBe(2);
    expect(code.isInSet(para.child(0).marks)).toBeTruthy();
    expect(code.isInSet(para.child(1).marks)).toBeFalsy();
  });

  it('keeps a mark the text already had', async () => {
    const { el, view } = await mount('**bold `word**\n');
    cursorAtEnd(view);
    type(view, '`');
    expect(el.getContent()).toBe('**bold `word`**\n');
  });

  it.each(['a ` b', 'an empty `` pair', 'spaces ` ` alone'])('leaves %j as text', async (text) => {
    const { view } = await mount();
    type(view, text);
    expect(view.state.doc.firstChild!.childCount).toBe(1);
    expect(view.state.doc.textContent).toBe(text);
  });

  it('gives the backticks back on Backspace', async () => {
    const { view } = await mount();
    type(view, '`x`');
    expect(view.state.doc.textContent).toBe('x');
    press(view, 'Backspace');
    expect(view.state.doc.textContent).toBe('`x`');
  });
});

describe('md-editor: a code fence typed as markdown', () => {
  it('opens an empty code block on Enter after three backticks', async () => {
    const { el, view } = await mount();
    type(view, '```');
    expect(blocks(view)).toEqual(['paragraph']);
    press(view, 'Enter');
    expect(blocks(view)).toEqual(['code_block:']);
    type(view, 'const a = `b`;');
    expect(el.getContent()).toBe('```\nconst a = `b`;\n```');
  });

  it('takes the language typed after the backticks', async () => {
    const { el, view } = await mount();
    type(view, '```ts');
    press(view, 'Enter');
    expect(blocks(view)).toEqual(['code_block:ts']);
    type(view, 'let x = 1;');
    expect(el.getContent()).toBe('```ts\nlet x = 1;\n```');
  });

  it.each(['c++', 'c#', 'objective-c', 'f90'])('takes %s as a language', async (language) => {
    const { view } = await mount();
    type(view, '```' + language);
    press(view, 'Enter');
    expect(blocks(view)).toEqual([`code_block:${language}`]);
  });

  it('leaves the paragraphs around it as they were', async () => {
    const { view } = await mount('before\n\nafter\n');
    const first = view.state.doc.firstChild!;
    view.dispatch(
      view.state.tr.setSelection(TextSelection.create(view.state.doc, first.nodeSize - 1))
    );
    press(view, 'Enter');
    type(view, '```js');
    press(view, 'Enter');
    expect(blocks(view)).toEqual(['paragraph', 'code_block:js', 'paragraph']);
  });

  it('is an ordinary Enter when the line holds more than a fence', async () => {
    const { view } = await mount();
    type(view, '```ts and more');
    press(view, 'Enter');
    expect(blocks(view)).toEqual(['paragraph', 'paragraph']);
  });

  it('is an ordinary Enter when the cursor is not at the end of the line', async () => {
    const { view } = await mount();
    type(view, '```ts');
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));
    press(view, 'Enter');
    expect(blocks(view)).toEqual(['paragraph', 'paragraph']);
  });

  it('splits the item, as before, in the first line of a list item', async () => {
    const { view } = await mount('- one\n');
    cursorAtEnd(view);
    press(view, 'Enter');
    type(view, '```');
    press(view, 'Enter');
    expect(blocks(view)).toEqual(['bullet_list']);
    expect(view.state.doc.firstChild!.childCount).toBeGreaterThanOrEqual(2);
  });
});
