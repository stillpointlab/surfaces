// The editor indents a file the way the file is indented: the unit is read from
// the text when content is set, a host may say it or give a default, and Tab,
// Shift+Tab and Enter follow it.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { codeFormat, indentDefaultFromPath } from '../format';

import './code-editor';

import type { CodeEditor } from './code-editor';
import type { EditorView } from '@codemirror/view';

const create = () => document.createElement('code-editor') as CodeEditor;

async function connect(content: string, attributes: Record<string, string> = {}) {
  const el = create();
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
  el.setContent(content);
  document.body.append(el);
  await el.whenReady();
  const editorContent = el.shadowRoot!.querySelector<HTMLElement>('.cm-content')!;
  editorContent.focus();
  return { el, editorContent };
}

const viewOf = (el: CodeEditor) => (el as unknown as { view: EditorView }).view;
const caret = (el: CodeEditor, anchor: number, head = anchor) =>
  viewOf(el).dispatch({ selection: { anchor, head } });

function press(target: HTMLElement, key: string, shiftKey = false) {
  const event = new KeyboardEvent('keydown', {
    key,
    shiftKey,
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  Object.defineProperty(event, 'keyCode', { value: key === 'Tab' ? 9 : key === 'Enter' ? 13 : 0 });
  target.dispatchEvent(event);
  return event;
}

beforeAll(() => {
  // CodeMirror's selection synchronization uses execCommand for a Safari
  // compatibility path; jsdom does not provide the deprecated DOM method.
  Object.defineProperty(document, 'execCommand', { configurable: true, value: vi.fn(() => false) });
});

afterEach(() => {
  document.body.replaceChildren();
});

describe('<code-editor> indentation', () => {
  it('indents a file with no indented line by two spaces, wherever the caret is', async () => {
    const { el, editorContent } = await connect('const value = 1;');
    expect(el.getIndent()).toBe(2);
    press(editorContent, 'Tab');
    expect(el.getContent()).toBe('  const value = 1;');

    el.setContent('a,b');
    caret(el, 2);
    press(editorContent, 'Tab');
    expect(el.getContent()).toBe('  a,b');
  });

  it('indents a file of tabs with tabs: Tab, Shift+Tab and Enter', async () => {
    const { el, editorContent } = await connect('func main() {\n\tfoo()\n}\n');
    expect(el.getIndent()).toBe('tab');

    // Tab at the start of the indented line types a tab there.
    caret(el, 'func main() {\n'.length);
    press(editorContent, 'Tab');
    expect(el.getContent()).toBe('func main() {\n\t\tfoo()\n}\n');

    // Shift+Tab takes one tab away, and leaves no spaces behind.
    press(editorContent, 'Tab', true);
    expect(el.getContent()).toBe('func main() {\n\tfoo()\n}\n');
    press(editorContent, 'Tab', true);
    expect(el.getContent()).toBe('func main() {\nfoo()\n}\n');
  });

  it('starts the line after Enter with a tab in a file of tabs', async () => {
    const { el, editorContent } = await connect('a {\n\tfoo()\n}\n');
    caret(el, 'a {\n\tfoo()'.length);
    press(editorContent, 'Enter');
    expect(el.getContent()).toBe('a {\n\tfoo()\n\t\n}\n');
  });

  it('types a tab in the middle of a line where the unit is a tab', async () => {
    const { el, editorContent } = await connect('a,b', { indent: 'tab' });
    caret(el, 2);
    press(editorContent, 'Tab');
    expect(el.getContent()).toBe('a,\tb');
  });

  it('indents the selected lines, not the caret, where the unit is a tab', async () => {
    const { el, editorContent } = await connect('x:\n\ta\nb\nc\n');
    caret(el, 'x:\n\ta\n'.length, 'x:\n\ta\nb\nc'.length);
    press(editorContent, 'Tab');
    expect(el.getContent()).toBe('x:\n\ta\n\tb\n\tc\n');
  });

  it('adds and takes four spaces in a file of four', async () => {
    const { el, editorContent } = await connect('def f():\n    return 1\nx = 2\n');
    expect(el.getIndent()).toBe(4);
    caret(el, 'def f():\n    return 1\n'.length);
    press(editorContent, 'Tab');
    expect(el.getContent()).toBe('def f():\n    return 1\n    x = 2\n');
    press(editorContent, 'Tab', true);
    expect(el.getContent()).toBe('def f():\n    return 1\nx = 2\n');
  });

  it('reads the unit again when content is set, and not at an edit', async () => {
    const { el, editorContent } = await connect('a {\n  b\n}\n');
    expect(el.getIndent()).toBe(2);

    // An edit that leaves the text mostly tabs does not change the unit.
    viewOf(el).dispatch({
      changes: { from: 0, to: el.getContent().length, insert: 'a {\n\tb\n}\n' },
    });
    expect(el.getContent()).toBe('a {\n\tb\n}\n');
    expect(el.getIndent()).toBe(2);

    el.setContent('a {\n\tb\n}\n');
    expect(el.getIndent()).toBe('tab');
    caret(el, 0);
    press(editorContent, 'Tab');
    expect(el.getContent()).toBe('\ta {\n\tb\n}\n');
  });

  it('takes the host’s word over the file, and goes back to the file under auto', async () => {
    const { el, editorContent } = await connect('a {\n\tb\n}\n', { indent: '4' });
    expect(el.getIndent()).toBe(4);

    el.setAttribute('indent', 'auto');
    expect(el.getIndent()).toBe('tab');
    el.setAttribute('indent', '8');
    expect(el.getIndent()).toBe(8);
    el.removeAttribute('indent');
    expect(el.getIndent()).toBe('tab');

    el.setAttribute('indent', '4');
    press(editorContent, 'Tab');
    expect(el.getContent()).toBe('    a {\n\tb\n}\n');
  });

  it('answers the unit before it is connected', () => {
    const el = create();
    expect(el.getIndent()).toBe(2);
    el.setContent('a\n\tb\n');
    expect(el.getIndent()).toBe('tab');
    el.setAttribute('indent-default', '4');
    el.setContent('');
    expect(el.getIndent()).toBe(4);
  });
});

describe('the default for a new or unindented file, by its path', () => {
  it('is a tab where the format’s rule is a tab, four where its formatter writes four', () => {
    expect(indentDefaultFromPath('cmd/main.go')).toBe('tab');
    expect(indentDefaultFromPath('Makefile')).toBe('tab');
    expect(indentDefaultFromPath('src/makefile')).toBe('tab');
    expect(indentDefaultFromPath('GNUmakefile')).toBe('tab');
    expect(indentDefaultFromPath('rules.mk')).toBe('tab');
    expect(indentDefaultFromPath('data.TSV')).toBe('tab');
    expect(indentDefaultFromPath('app.py')).toBe('4');
    expect(indentDefaultFromPath('lib.rs')).toBe('4');
    for (const path of ['a.ts', 'a.json', 'notes.txt', 'makefile.txt', 'README', '.gitignore']) {
      expect(indentDefaultFromPath(path), path).toBeNull();
    }
  });

  it('reaches the editor through the descriptor: an empty Go file indents with a tab', async () => {
    const { el, editorContent } = await connect('');
    codeFormat.apply(el, { path: 'main.go', text: '' });
    expect(el.getAttribute('indent-default')).toBe('tab');
    expect(el.getIndent()).toBe('tab');
    press(editorContent, 'Tab');
    expect(el.getContent()).toBe('\t');

    // The same element given a TypeScript file: two spaces again.
    codeFormat.apply(el, { path: 'main.ts', text: '' });
    expect(el.hasAttribute('indent-default')).toBe(false);
    expect(el.getIndent()).toBe(2);
    press(editorContent, 'Tab');
    expect(el.getContent()).toBe('  ');

    // A file that is indented says so itself, whatever its kind's default.
    codeFormat.apply(el, { path: 'two.go', text: 'a {\n  b\n}\n' });
    expect(el.getIndent()).toBe(2);
    codeFormat.applyPath?.(el, 'renamed.py');
    expect(el.getAttribute('indent-default')).toBe('4');
    expect(el.getIndent()).toBe(2);
  });

  it('leaves the preview without the attribute', () => {
    const preview = document.createElement('code-preview');
    codeFormat.applyPath?.(preview, 'main.go');
    expect(preview.getAttribute('language')).toBe('Go');
    expect(preview.hasAttribute('indent-default')).toBe(false);
  });
});
