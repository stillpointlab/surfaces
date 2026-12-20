import { DOMParser } from 'prosemirror-model';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import './prosemirror-editor';

import { followHint, followLink, linkFollowHandlers, type LinkFollowDetail } from './link-follow';
import { getSchema } from './prosemirror-schema';

import type { ProseMirrorEditor } from './prosemirror-editor';
import type { EditorView } from 'prosemirror-view';

const NOTE = 'See [the plan](plan.md) and [a site](https://example.com/a?b=1 "A site").\n';

const viewOf = (el: ProseMirrorEditor): EditorView => (el as unknown as { view: EditorView }).view;

async function mount(content = NOTE, readonly = false): Promise<ProseMirrorEditor> {
  const el = document.createElement('md-editor') as ProseMirrorEditor;
  if (readonly) el.setAttribute('readonly', 'true');
  el.setContent(content);
  document.body.append(el);
  await el.whenReady();
  return el;
}

const links = (el: ProseMirrorEditor): HTMLAnchorElement[] => [
  ...(el.shadowRoot?.querySelectorAll<HTMLAnchorElement>('.ProseMirror a') ?? []),
];

/** The addresses the editor asks to follow, and whether each ask is taken. */
function asked(el: HTMLElement, take = false): string[] {
  const seen: string[] = [];
  el.addEventListener('link-follow', (event) => {
    seen.push((event as CustomEvent<LinkFollowDetail>).detail.href);
    if (take) event.preventDefault();
  });
  return seen;
}

const mouse = (type: string, init: MouseEventInit = {}): MouseEvent =>
  new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, button: 0, ...init });

/** A press and a click with the keys held, as a browser sends them. */
function click(
  target: Element,
  init: MouseEventInit = {}
): { press: MouseEvent; click: MouseEvent } {
  const events = { press: mouse('mousedown', init), click: mouse('click', init) };
  target.dispatchEvent(events.press);
  target.dispatchEvent(events.click);
  return events;
}

describe('following a link from the rich view', () => {
  let opened: ReturnType<typeof vi.spyOn>;

  beforeAll(() => {
    if (typeof document.execCommand !== 'function') {
      Object.defineProperty(document, 'execCommand', {
        configurable: true,
        value: vi.fn(() => false),
      });
    }
  });

  afterEach(() => {
    document.body.replaceChildren();
    opened?.mockRestore();
  });

  const spyOpen = () => (opened = vi.spyOn(window, 'open').mockReturnValue(null));

  it('says where a link leads and how to follow it, when the pointer rests on it', async () => {
    const el = await mount();
    const [plan, site] = links(el);

    expect(plan.getAttribute('href')).toBe('plan.md');
    expect(plan.title).toBe(`plan.md\n${followHint(false)}`);
    expect(site.title).toBe(`A site\nhttps://example.com/a?b=1\n${followHint(false)}`);
  });

  it('asks the host with link-follow on Ctrl-click, with the address as the Markdown writes it', async () => {
    spyOpen();
    const el = await mount();
    const outside: string[] = [];
    // The page hears it: the event leaves the editor's shadow root and bubbles.
    document.body.addEventListener(
      'link-follow',
      (event) => {
        outside.push((event as CustomEvent<LinkFollowDetail>).detail.href);
        event.preventDefault();
      },
      { once: true }
    );

    const events = click(links(el)[0], { ctrlKey: true });

    expect(outside).toEqual(['plan.md']);
    expect(events.press.defaultPrevented).toBe(true);
    expect(events.click.defaultPrevented).toBe(true);
    expect(opened).not.toHaveBeenCalled();
  });

  it('opens an address with http, https or mailto itself when no host takes it', async () => {
    spyOpen();
    const el = await mount(
      '[a](https://example.com/a) [b](HTTP://example.com) [c](mailto:me@example.com)\n'
    );
    const seen = asked(el);

    for (const link of links(el)) click(link, { ctrlKey: true });

    expect(seen).toEqual(['https://example.com/a', 'HTTP://example.com', 'mailto:me@example.com']);
    expect(opened.mock.calls).toEqual([
      ['https://example.com/a', '_blank', 'noopener,noreferrer'],
      ['HTTP://example.com', '_blank', 'noopener,noreferrer'],
      ['mailto:me@example.com', '_blank', 'noopener,noreferrer'],
    ]);
  });

  it('opens nothing itself for an address beside the note, or one with another scheme', async () => {
    spyOpen();
    const el = document.createElement('div');
    document.body.append(el);
    const seen = asked(el);

    for (const href of [
      'plan.md',
      '../a/b.md',
      '#goals',
      '//example.com/x',
      'javascript:alert(1)',
      'data:text/html,x',
      'file:///etc/passwd',
      '',
    ]) {
      followLink(el, href);
    }

    expect(seen).toHaveLength(8);
    expect(opened).not.toHaveBeenCalled();
  });

  it('opens nothing itself when the host takes the link', async () => {
    spyOpen();
    const el = await mount();
    const seen = asked(el, true);

    click(links(el)[1], { ctrlKey: true });

    expect(seen).toEqual(['https://example.com/a?b=1']);
    expect(opened).not.toHaveBeenCalled();
  });

  it('follows nothing on a click with no key, with another key too, or off a link', async () => {
    spyOpen();
    const el = await mount();
    const seen = asked(el);
    const [plan] = links(el);
    // jsdom would follow a click the editor leaves alone; a browser does not, in editable text.
    const left: boolean[] = [];
    const leave = (event: Event) => {
      left.push(event.defaultPrevented);
      event.preventDefault();
    };
    document.body.addEventListener('click', leave);

    plan.dispatchEvent(mouse('click'));
    plan.dispatchEvent(mouse('click', { ctrlKey: true, shiftKey: true }));
    plan.dispatchEvent(mouse('click', { ctrlKey: true, altKey: true }));
    plan.dispatchEvent(mouse('click', { ctrlKey: true, button: 1 }));
    // On this platform the key is Ctrl, not ⌘.
    plan.dispatchEvent(mouse('click', { metaKey: true }));
    const paragraph = el.shadowRoot?.querySelector('.ProseMirror p');
    paragraph?.dispatchEvent(mouse('click', { ctrlKey: true }));

    document.body.removeEventListener('click', leave);

    expect(seen).toEqual([]);
    expect(left).toEqual([false, false, false, false, false, false]);
    expect(opened).not.toHaveBeenCalled();
  });

  it('follows a link in a read-only editor', async () => {
    const el = await mount(NOTE, true);
    const seen = asked(el, true);

    click(links(el)[0], { ctrlKey: true });

    expect(seen).toEqual(['plan.md']);
  });

  it('changes nothing in the document, and writes no hint into the Markdown', async () => {
    const el = await mount();
    asked(el, true);
    const view = viewOf(el);
    const before = view.state.doc;
    const selection = view.state.selection;

    click(links(el)[0], { ctrlKey: true });

    expect(view.state.doc.eq(before)).toBe(true);
    expect(view.state.selection.eq(selection)).toBe(true);

    // An edit beside the links writes the paragraph anew: the links are as they were.
    view.dispatch(view.state.tr.insertText('!', view.state.doc.content.size - 1));
    expect(el.getContent()).toBe(
      'See [the plan](plan.md) and [a site](https://example.com/a?b=1 "A site").!\n'
    );
  });

  it('on a Mac the key is \u2318, and Ctrl-click is left to the context menu', () => {
    const editor = document.createElement('div');
    editor.innerHTML = '<p><a href="plan.md">the <em>plan</em></a> and text</p>';
    document.body.append(editor);
    const seen = asked(editor, true);
    const handlers = linkFollowHandlers(editor, true);
    const view = { dom: editor } as unknown as EditorView;
    const inLink = editor.querySelector('em')!;
    const send = (init: MouseEventInit, target: Element = inLink): boolean[] => {
      const press = mouse('mousedown', init);
      const tap = mouse('click', init);
      Object.defineProperty(press, 'target', { value: target });
      Object.defineProperty(tap, 'target', { value: target });
      return [handlers.mousedown(view, press), handlers.click(view, tap)];
    };

    expect(send({ metaKey: true })).toEqual([true, true]);
    expect(send({ ctrlKey: true })).toEqual([false, false]);
    expect(send({ metaKey: true, ctrlKey: true })).toEqual([false, false]);
    expect(send({ metaKey: true }, editor.querySelector('p')!)).toEqual([false, false]);
    expect(seen).toEqual(['plan.md']);
    expect(followHint(true)).toBe('\u2318-click to follow');
  });
});

describe('a link read from HTML', () => {
  const titleOf = (html: string): unknown => {
    const holder = document.createElement('div');
    holder.innerHTML = html;
    const doc = DOMParser.fromSchema(getSchema()).parse(holder);
    let title: unknown = 'no link';
    doc.descendants((node) => {
      const link = node.marks.find((mark) => mark.type.name === 'link');
      if (link) title = link.attrs.title;
    });
    return title;
  };

  it('takes the title of a link from elsewhere', () => {
    expect(titleOf('<p><a href="x" title="A title">t</a></p>')).toBe('A title');
    expect(titleOf('<p><a href="x">t</a></p>')).toBeNull();
  });

  it('does not take the rich view\u2019s hint as the link\u2019s title', () => {
    expect(
      titleOf('<p><a href="x" data-md-link title="x\nCtrl-click to follow">t</a></p>')
    ).toBeNull();
    expect(
      titleOf(
        '<p><a href="x" data-md-link data-md-link-title="Its own" title="Its own\nx\nCtrl-click to follow">t</a></p>'
      )
    ).toBe('Its own');
  });
});
