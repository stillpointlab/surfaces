/// <reference lib="dom" />

// A copy button on each code block of a rendered preview. The renderer's markup
// is the host's to sanitize, and a sanitizer drops a button, so the element adds
// them itself once the markup is in place: each `<pre>` that holds a `<code>` is
// wrapped in a `div.md-code-block` and given a button over its top right corner.
// The wrapper, and not the `<pre>`, holds the button, so the button stays put
// when a long line scrolls the block sideways.

const SVG = 'http://www.w3.org/2000/svg';
// Material Design's "content copy" and "check", as the package's other icons are.
const COPY_PATH =
  'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z';
const DONE_PATH = 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z';

/** How long the button shows that the copy was made, or was not. */
export const COPIED_SHOWN_MS = 2000;

const WORDS = {
  copy: 'Copy code',
  copied: 'Copied',
  failed: 'Could not copy',
} as const;

function icon(path: string, name: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('md-code-copy-icon', `md-code-copy-icon--${name}`);
  const shape = document.createElementNS(SVG, 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}

function copyButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'md-code-copy';
  button.title = WORDS.copy;
  button.setAttribute('aria-label', WORDS.copy);
  button.append(icon(COPY_PATH, 'copy'), icon(DONE_PATH, 'done'));
  return button;
}

/**
 * Give every code block under `root` its copy button. A block that has one
 * already is left alone, so this may run again over the same markup.
 */
export function addCopyButtons(root: ParentNode): void {
  for (const pre of root.querySelectorAll('pre')) {
    if (!pre.querySelector(':scope > code')) continue;
    if (pre.parentElement?.classList.contains('md-code-block')) continue;
    const block = document.createElement('div');
    block.className = 'md-code-block';
    pre.replaceWith(block);
    block.append(pre, copyButton());
  }
}

/**
 * The text a block's button copies: the code as written, without the line break
 * the renderer ends a block with. A paste into a terminal then runs nothing by
 * itself.
 */
export function codeText(block: Element): string {
  const text = block.querySelector(':scope > pre > code')?.textContent ?? '';
  return text.endsWith('\n') ? text.slice(0, -1) : text;
}

/**
 * Put text on the clipboard. The clipboard API where the page may use it (a
 * secure context), and otherwise the older way: select the text in a field and
 * ask the document to copy. Answers whether the copy was made.
 */
export async function copyText(text: string, doc: Document = document): Promise<boolean> {
  const clipboard = doc.defaultView?.navigator.clipboard;
  if (clipboard?.writeText) {
    try {
      await clipboard.writeText(text);
      return true;
    } catch {
      // Refused (no permission, the document not focused): try the older way.
    }
  }
  const field = doc.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.setAttribute('aria-hidden', 'true');
  field.style.position = 'fixed';
  field.style.top = '0';
  field.style.left = '0';
  field.style.opacity = '0';
  const active = doc.activeElement;
  doc.body.append(field);
  try {
    field.focus({ preventScroll: true });
    field.select();
    return typeof doc.execCommand === 'function' && doc.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
    if (active instanceof HTMLElement) active.focus({ preventScroll: true });
  }
}

const shown = new WeakMap<HTMLButtonElement, ReturnType<typeof setTimeout>>();

/** Show on a button, for a moment, that its copy was made or was not. */
function showOutcome(button: HTMLButtonElement, copied: boolean, status: HTMLElement | null): void {
  const words = copied ? WORDS.copied : WORDS.failed;
  button.dataset.state = copied ? 'copied' : 'failed';
  button.title = words;
  button.setAttribute('aria-label', words);
  if (status) status.textContent = words;
  clearTimeout(shown.get(button));
  shown.set(
    button,
    setTimeout(() => {
      delete button.dataset.state;
      button.title = WORDS.copy;
      button.setAttribute('aria-label', WORDS.copy);
      if (status?.textContent === words) status.textContent = '';
    }, COPIED_SHOWN_MS)
  );
}

/**
 * Answer a click under `root`: when it is on a block's copy button, copy that
 * block's code and show the outcome on the button and in `status`, a live
 * region a screen reader hears. Answers whether the click was a copy button's.
 */
export async function handleCopyClick(
  event: Event,
  status: HTMLElement | null = null,
  copy: (text: string) => Promise<boolean> = copyText
): Promise<boolean> {
  const target = event.target;
  if (!(target instanceof Element)) return false;
  const button = target.closest<HTMLButtonElement>('button.md-code-copy');
  const block = button?.closest('.md-code-block');
  if (!button || !block) return false;
  showOutcome(button, await copy(codeText(block)), status);
  return true;
}
