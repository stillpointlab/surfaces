import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { CodeEditor } from './code-editor';
import * as keymapLoaders from './keymap-loaders';

// These exercise the string contract before the lazy-loaded CodeMirror view exists
// (the element is created but never connected, so no view is built). This is the
// state the host relies on when seeding draft content before the editor hydrates.
describe('CodeEditor content buffering (pre-view)', () => {
  beforeAll(() => {
    // CodeMirror's selection synchronization uses execCommand for a Safari
    // compatibility path; jsdom does not provide the deprecated DOM method.
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn(() => false),
    });
    // Importing the module registers the element; assert it took.
    expect(customElements.get('code-editor')).toBe(CodeEditor);
  });

  const create = () => document.createElement('code-editor') as CodeEditor;

  const connect = async (content: string) => {
    const el = create();
    el.setContent(content);
    document.body.append(el);
    await el.whenReady();
    const editorContent = el.shadowRoot!.querySelector<HTMLElement>('.cm-content')!;
    editorContent.focus();
    return { el, editorContent };
  };

  const press = (target: HTMLElement, key: string, shiftKey = false) => {
    const event = new KeyboardEvent('keydown', {
      key,
      shiftKey,
      bubbles: true,
      cancelable: true,
      composed: true,
    });
    Object.defineProperty(event, 'keyCode', {
      value: key === 'Tab' ? 9 : key === 'Escape' ? 27 : 0,
    });
    target.dispatchEvent(event);
    return event;
  };

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  /** What a drag of files from the desktop carries; a drop can read the files. */
  const fileTransfer = () =>
    ({
      types: ['Files'],
      files: [new File(['DROPPED TEXT\n'], 'dropped.txt', { type: 'text/plain' })],
      dropEffect: 'copy',
      getData: () => '',
    }) as unknown as DataTransfer;

  /** What a drag of words carries. */
  const textTransfer = (text: string) =>
    ({
      types: ['text/plain'],
      files: [],
      dropEffect: 'copy',
      getData: (type: string) => (type === 'text/plain' || type === 'Text' ? text : ''),
    }) as unknown as DataTransfer;

  const drag = (target: HTMLElement, type: string, dataTransfer: DataTransfer) => {
    const event = new Event(type, { bubbles: true, cancelable: true, composed: true });
    Object.defineProperties(event, {
      dataTransfer: { value: dataTransfer },
      clientX: { value: 0 },
      clientY: { value: 0 },
    });
    target.dispatchEvent(event);
    return event;
  };

  // A file read takes a turn of the event loop or two.
  const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

  it('refuses a dropped file: nothing is typed in and the browser does not open it', async () => {
    const { el, editorContent } = await connect('const value = 1;');
    const listener = vi.fn();
    el.addEventListener('content-change', listener);
    const heard = vi.fn();
    document.addEventListener('drop', heard);

    const dropped = drag(editorContent, 'drop', fileTransfer());
    await settle();
    document.removeEventListener('drop', heard);

    expect(el.getContent()).toBe('const value = 1;');
    expect(listener).not.toHaveBeenCalled();
    expect(dropped.defaultPrevented).toBe(true);
    // The host still hears it.
    expect(heard).toHaveBeenCalledOnce();
  });

  it('shows no drop while files are dragged over it', async () => {
    const { editorContent } = await connect('const value = 1;');

    for (const type of ['dragenter', 'dragover']) {
      const data = fileTransfer();
      const event = drag(editorContent, type, data);
      expect(event.defaultPrevented).toBe(true);
      expect(data.dropEffect).toBe('none');
    }
  });

  it('still takes a drop of text', async () => {
    const { el, editorContent } = await connect('const value = 1;');

    const data = textTransfer('let ');
    const over = drag(editorContent, 'dragover', data);
    const dropped = drag(editorContent, 'drop', data);

    expect(over.defaultPrevented).toBe(false);
    expect(dropped.defaultPrevented).toBe(true);
    expect(el.getContent()).toContain('let ');
  });

  it('defaults to empty content', () => {
    expect(create().getContent()).toBe('');
  });

  it('returns content set before the view exists', () => {
    const el = create();
    el.setContent('const x = 1;');
    expect(el.getContent()).toBe('const x = 1;');
  });

  it('overwrites buffered content on repeated setContent', () => {
    const el = create();
    el.setContent('first');
    el.setContent('second');
    expect(el.getContent()).toBe('second');
  });

  it('exposes the expected observed attributes', () => {
    expect(CodeEditor.observedAttributes).toEqual([
      'readonly',
      'language',
      'keymap-mode',
      'indent',
      'indent-default',
    ]);
  });

  it('defaults to normal keymap mode', () => {
    const el = create();
    expect(el.getKeymapMode()).toBe('normal');
    expect(el.getSupportedKeymapModes()).toEqual(['normal', 'vim']);
  });

  it('enables vim keymap mode through the loader', async () => {
    const el = create();
    const listener = vi.fn();
    el.addEventListener('keymap-mode-change', listener);

    const result = await el.setKeymapMode('vim');

    expect(result).toEqual({
      requestedMode: 'vim',
      activeMode: 'vim',
      status: 'applied',
    });
    expect(el.getKeymapMode()).toBe('vim');
    expect(el.getAttribute('keymap-mode')).toBe('vim');
    expect(listener).toHaveBeenCalledTimes(1);
    expect((listener.mock.calls[0][0] as CustomEvent).detail).toEqual(result);
  });

  it('returns unsupported when the vim loader fails', async () => {
    const el = create();
    const listener = vi.fn();
    el.addEventListener('keymap-mode-change', listener);
    const load = vi
      .spyOn(keymapLoaders, 'loadVimKeymapExtension')
      .mockRejectedValueOnce(new Error('load failed'));

    const result = await el.setKeymapMode('vim');

    expect(result).toEqual({
      requestedMode: 'vim',
      activeMode: 'normal',
      status: 'unsupported',
      reason: 'load-failed',
    });
    expect(el.getKeymapMode()).toBe('normal');
    expect(el.getAttribute('keymap-mode')).toBe('normal');
    expect(listener).not.toHaveBeenCalled();
    load.mockRestore();
  });

  it('normalizes invalid keymap-mode attributes back to the active mode on connect', async () => {
    const el = create();
    el.setAttribute('keymap-mode', 'sublime');

    document.body.append(el);
    await el.whenReady();

    expect(el.getAttribute('keymap-mode')).toBe('normal');
    expect(el.getKeymapMode()).toBe('normal');
  });

  it('renders the supported editable keymap modes', async () => {
    const el = create();

    document.body.append(el);
    await el.whenReady();

    const buttons = Array.from(
      el.shadowRoot!.querySelectorAll<HTMLButtonElement>('.code-editor-keymap-button')
    );
    expect(buttons.map((button) => button.dataset.keymapMode)).toEqual(['normal', 'vim']);
    expect(buttons.map((button) => button.disabled)).toEqual([false, false]);
    expect(buttons[0].classList.contains('is-active')).toBe(true);
  });

  it('indents and outdents with Tab in normal mode', async () => {
    const { el, editorContent } = await connect('const value = 1;');
    const listener = vi.fn();
    el.addEventListener('content-change', listener);

    const indent = press(editorContent, 'Tab');

    expect(indent.defaultPrevented).toBe(true);
    expect(el.getContent()).toBe('  const value = 1;');
    expect(listener).toHaveBeenCalledOnce();

    const outdent = press(editorContent, 'Tab', true);

    expect(outdent.defaultPrevented).toBe(true);
    expect(el.getContent()).toBe('const value = 1;');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('returns CRLF text as set after hydration', async () => {
    const { el } = await connect('a\r\nb\r\n');
    expect(el.getContent()).toBe('a\r\nb\r\n');
  });

  it('keeps the line endings of the text as set through an edit', async () => {
    const { el, editorContent } = await connect('a\r\nb\r\nc');
    const listener = vi.fn();
    el.addEventListener('content-change', listener);

    press(editorContent, 'Tab');

    expect(el.getContent()).toBe('  a\r\nb\r\nc');
    expect(listener.mock.calls[0][0].detail).toEqual({ content: '  a\r\nb\r\nc' });

    el.setContent('x\ny');
    press(editorContent, 'Tab');
    expect(el.getContent()).toBe('  x\ny');
  });

  it('returns mixed line endings as set, and the first one throughout after an edit', async () => {
    const { el, editorContent } = await connect('a\r\nb\nc');
    expect(el.getContent()).toBe('a\r\nb\nc');

    press(editorContent, 'Tab');
    expect(el.getContent()).toBe('  a\r\nb\r\nc');
  });

  it('allows Escape then Tab to leave normal-mode indentation handling', async () => {
    const { el, editorContent } = await connect('const value = 1;');

    press(editorContent, 'Escape');
    const tab = press(editorContent, 'Tab');

    expect(tab.defaultPrevented).toBe(false);
    expect(el.getContent()).toBe('const value = 1;');
  });

  it('does not apply the normal-mode Tab binding in Vim mode', async () => {
    const { el, editorContent } = await connect('const value = 1;');
    await el.setKeymapMode('vim');

    press(editorContent, 'Tab');

    expect(el.getContent()).toBe('const value = 1;');
  });

  it('applies initial keymap-mode="vim" after the editor hydrates', async () => {
    const el = create();
    el.setAttribute('keymap-mode', 'vim');

    document.body.append(el);
    // Ready means the view exists and the lazily imported vim keymap is applied.
    await el.whenReady();

    const active = el.shadowRoot?.querySelector<HTMLButtonElement>(
      '.code-editor-keymap-button.is-active'
    );
    expect(active?.dataset.keymapMode).toBe('vim');
    expect(el.getKeymapMode()).toBe('vim');
  });

  it('hides the toolbar and rejects non-normal modes in readonly mode', async () => {
    const el = create();
    el.setAttribute('readonly', 'true');

    document.body.append(el);
    await el.whenReady();

    expect(el.shadowRoot?.querySelector('.code-editor-toolbar')).toBeNull();
    expect(el.getSupportedKeymapModes()).toEqual(['normal']);
    await expect(el.setKeymapMode('vim')).resolves.toEqual({
      requestedMode: 'vim',
      activeMode: 'normal',
      status: 'unsupported',
      reason: 'readonly',
    });
  });

  it('dispatches keymap-mode-change only when the active mode changes', async () => {
    const el = create();
    const listener = vi.fn();
    el.addEventListener('keymap-mode-change', listener);

    await expect(el.setKeymapMode('normal')).resolves.toEqual({
      requestedMode: 'normal',
      activeMode: 'normal',
      status: 'applied',
    });

    expect(listener).not.toHaveBeenCalled();
  });
});
