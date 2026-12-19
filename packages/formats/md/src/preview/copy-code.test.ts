import { afterEach, describe, expect, it, vi } from 'vitest';

import './md-preview';
import { addCopyButtons, codeText, COPIED_SHOWN_MS, copyText, handleCopyClick } from './copy-code';

import type { MdPreview } from './md-preview';

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'execCommand');
});

const tree = (markup: string): HTMLElement => {
  const root = document.createElement('div');
  root.innerHTML = markup;
  document.body.append(root);
  return root;
};

/** Give the page a clipboard that keeps what is written to it. */
function clipboard(write?: (text: string) => Promise<void>): string[] {
  const written: string[] = [];
  vi.stubGlobal('navigator', {
    clipboard: {
      writeText: write ?? ((text: string) => (written.push(text), Promise.resolve())),
    },
  });
  return written;
}

describe('addCopyButtons', () => {
  it('wraps each code block and gives it a named button, and leaves the rest', () => {
    const root = tree(
      '<p>Run <code>npm test</code>.</p><pre><code class="language-ts">let a;\n</code></pre><pre>no code element</pre><blockquote><pre><code>quoted\n</code></pre></blockquote>'
    );
    addCopyButtons(root);

    const blocks = [...root.querySelectorAll('.md-code-block')];
    expect(blocks).toHaveLength(2);
    for (const block of blocks) {
      expect(block.firstElementChild!.localName).toBe('pre');
      const button = block.querySelector<HTMLButtonElement>(':scope > button.md-code-copy')!;
      expect(button.type).toBe('button');
      expect(button.getAttribute('aria-label')).toBe('Copy code');
      expect(button.title).toBe('Copy code');
      expect(button.textContent).toBe('');
      for (const svg of button.querySelectorAll('svg')) {
        expect(svg.getAttribute('aria-hidden')).toBe('true');
      }
    }
    expect(root.querySelector('p button')).toBeNull();
    expect(root.querySelectorAll('button')).toHaveLength(2);
    // The block's own markup is as the renderer wrote it.
    expect(root.querySelector('.md-code-block > pre')!.outerHTML).toBe(
      '<pre><code class="language-ts">let a;\n</code></pre>'
    );
  });

  it('adds nothing when it runs again', () => {
    const root = tree('<pre><code>a\n</code></pre>');
    addCopyButtons(root);
    addCopyButtons(root);
    expect(root.querySelectorAll('.md-code-block')).toHaveLength(1);
    expect(root.querySelectorAll('button')).toHaveLength(1);
  });
});

describe('codeText', () => {
  it.each([
    ['one line', 'npm test\n', 'npm test'],
    ['several lines', 'a\n  b\n\nc\n', 'a\n  b\n\nc'],
    ['a blank last line of the code’s own', 'a\n\n', 'a\n'],
    ['no line break at the end', 'a', 'a'],
    ['nothing', '', ''],
  ])('is the code without the renderer’s last line break: %s', (_, written, copied) => {
    const root = tree('<pre><code></code></pre>');
    root.querySelector('code')!.textContent = written;
    addCopyButtons(root);
    expect(codeText(root.querySelector('.md-code-block')!)).toBe(copied);
  });

  it('is the text and not the markup a highlighter put round it', () => {
    const root = tree(
      '<pre><code><span class="k">const</span> a = <span>&lt;b&gt;</span>;\n</code></pre>'
    );
    addCopyButtons(root);
    expect(codeText(root.querySelector('.md-code-block')!)).toBe('const a = <b>;');
  });
});

describe('copyText', () => {
  it('writes to the clipboard where the page has one', async () => {
    const written = clipboard();
    expect(await copyText('let a;')).toBe(true);
    expect(written).toEqual(['let a;']);
  });

  it('copies the older way where there is no clipboard, and puts the focus back', async () => {
    vi.stubGlobal('navigator', {});
    const button = document.createElement('button');
    document.body.append(button);
    button.focus();
    let selected: string | null = null;
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn((command: string) => {
        const field = document.activeElement as HTMLTextAreaElement;
        selected = command === 'copy' ? field.value : null;
        return true;
      }),
    });

    expect(await copyText('a\nb')).toBe(true);
    expect(selected).toBe('a\nb');
    expect(document.querySelector('textarea')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('falls back when the clipboard refuses, and says so when nothing copies', async () => {
    clipboard(() => Promise.reject(new Error('NotAllowedError')));
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn(() => false),
    });
    expect(await copyText('x')).toBe(false);
    expect(document.execCommand).toHaveBeenCalledWith('copy');
    expect(document.querySelector('textarea')).toBeNull();
  });
});

describe('handleCopyClick', () => {
  const clickOn = (target: Element): Event => {
    const event = new MouseEvent('click', { bubbles: true });
    Object.defineProperty(event, 'target', { value: target });
    return event;
  };

  it('copies the block whose button was pressed and shows it for a moment', async () => {
    vi.useFakeTimers();
    const root = tree('<pre><code>first\n</code></pre><pre><code>second\n</code></pre>');
    addCopyButtons(root);
    const status = document.createElement('span');
    const copied: string[] = [];
    const copy = (text: string) => (copied.push(text), Promise.resolve(true));
    const button = root.querySelectorAll<HTMLButtonElement>('button')[1];

    // The press lands on the icon inside the button.
    expect(await handleCopyClick(clickOn(button.querySelector('svg')!), status, copy)).toBe(true);

    expect(copied).toEqual(['second']);
    expect(button.dataset.state).toBe('copied');
    expect(button.getAttribute('aria-label')).toBe('Copied');
    expect(status.textContent).toBe('Copied');
    expect(root.querySelectorAll('button')[0].dataset.state).toBeUndefined();

    vi.advanceTimersByTime(COPIED_SHOWN_MS);
    expect(button.dataset.state).toBeUndefined();
    expect(button.getAttribute('aria-label')).toBe('Copy code');
    expect(button.title).toBe('Copy code');
    expect(status.textContent).toBe('');
  });

  it('says when the copy could not be made', async () => {
    const root = tree('<pre><code>a\n</code></pre>');
    addCopyButtons(root);
    const status = document.createElement('span');
    const button = root.querySelector<HTMLButtonElement>('button')!;
    await handleCopyClick(clickOn(button), status, () => Promise.resolve(false));
    expect(button.dataset.state).toBe('failed');
    expect(button.getAttribute('aria-label')).toBe('Could not copy');
    expect(status.textContent).toBe('Could not copy');
  });

  it('leaves any other click alone', async () => {
    const root = tree('<p>text</p><pre><code>a\n</code></pre>');
    addCopyButtons(root);
    const copy = vi.fn(() => Promise.resolve(true));
    expect(await handleCopyClick(clickOn(root.querySelector('p')!), null, copy)).toBe(false);
    expect(await handleCopyClick(clickOn(root.querySelector('code')!), null, copy)).toBe(false);
    expect(copy).not.toHaveBeenCalled();
  });
});

describe('md-preview: a code block’s copy button', () => {
  async function mount(content: string): Promise<MdPreview> {
    const el = document.createElement('md-preview') as MdPreview;
    el.setContent(content);
    document.body.append(el);
    await el.whenReady();
    return el;
  }

  it('is on a fenced block and an indented one, and not on inline code', async () => {
    const el = await mount('Run `x`.\n\n```sh\nnpm test\n```\n\n    indented\n');
    const blocks = el.shadowRoot!.querySelectorAll('.md-code-block');
    expect(blocks).toHaveLength(2);
    expect(el.shadowRoot!.querySelectorAll('button.md-code-copy')).toHaveLength(2);
  });

  it('is there before a host hears of the render', async () => {
    const el = document.createElement('md-preview') as MdPreview;
    let seen = -1;
    el.addEventListener('md-preview-rendered', (event) => {
      const root = (event as CustomEvent<{ root: ParentNode }>).detail.root;
      seen = root.querySelectorAll('button.md-code-copy').length;
    });
    el.setContent('```\na\n```\n');
    document.body.append(el);
    await el.whenReady();
    expect(seen).toBe(1);
  });

  it('copies the code without its fences, and tells a screen reader', async () => {
    const written = clipboard();
    const el = await mount('```ts\nconst a = 1;\nconst b = `x`;\n```\n');
    el.shadowRoot!.querySelector<HTMLButtonElement>('button.md-code-copy')!.click();
    await vi.waitFor(() => expect(written).toEqual(['const a = 1;\nconst b = `x`;']));
    const status = el.shadowRoot!.querySelector('.md-preview-status')!;
    expect(status.getAttribute('role')).toBe('status');
    await vi.waitFor(() => expect(status.textContent).toBe('Copied'));
  });

  it('has its buttons again after the content is set again', async () => {
    const el = await mount('```\na\n```\n');
    el.setContent('```\nb\n```\n\n```\nc\n```\n');
    await el.whenReady();
    expect(el.shadowRoot!.querySelectorAll('button.md-code-copy')).toHaveLength(2);
  });
});
