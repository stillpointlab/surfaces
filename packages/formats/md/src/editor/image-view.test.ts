import { DOMParser, DOMSerializer } from 'prosemirror-model';
import { afterEach, describe, expect, it } from 'vitest';

import './prosemirror-editor';

import { resolveImage, WRITTEN_SRC, type ImageResolveDetail } from './image-view';
import { getSchema } from './prosemirror-schema';

import type { ProseMirrorEditor } from './prosemirror-editor';
import type { EditorView } from 'prosemirror-view';

const NOTE =
  '# A note\n\n![A dot](art/dot.png "The dot") and ![](https://example.com/far.png) here.\n';

const viewOf = (el: ProseMirrorEditor): EditorView => (el as unknown as { view: EditorView }).view;

/** A host that knows the files beside the note, under `folder`. */
function host(folder = 'notes'): { asked: string[]; stop(): void; folder: string } {
  const state = { asked: [] as string[], folder, stop: () => undefined as void };
  const listener = (event: Event) => {
    const { src, use } = (event as CustomEvent<ImageResolveDetail>).detail;
    state.asked.push(src);
    if (!/^[a-z]+:/.test(src)) use(`/api/raw/${state.folder}/${src}`);
  };
  document.body.addEventListener('image-resolve', listener);
  state.stop = () => document.body.removeEventListener('image-resolve', listener);
  return state;
}

async function mount(content = NOTE): Promise<ProseMirrorEditor> {
  const el = document.createElement('md-editor') as ProseMirrorEditor;
  el.setContent(content);
  document.body.append(el);
  await el.whenReady();
  return el;
}

/** The note's pictures. ProseMirror draws an `<img>` of its own beside one, as a place for the caret. */
const images = (el: ProseMirrorEditor): HTMLImageElement[] => [
  ...(el.shadowRoot?.querySelectorAll<HTMLImageElement>(`.ProseMirror img[${WRITTEN_SRC}]`) ?? []),
];

describe('a picture in the rich view', () => {
  let hosts: ReturnType<typeof host>[] = [];
  const withHost = (folder?: string) => {
    const made = host(folder);
    hosts.push(made);
    return made;
  };

  afterEach(() => {
    for (const made of hosts) made.stop();
    hosts = [];
    document.body.replaceChildren();
  });

  it('is drawn from the address as written when no host answers', async () => {
    const el = await mount();
    const [dot, far] = images(el);

    expect(dot.getAttribute('src')).toBe('art/dot.png');
    expect(dot.getAttribute(WRITTEN_SRC)).toBe('art/dot.png');
    expect(dot.getAttribute('alt')).toBe('A dot');
    expect(dot.getAttribute('title')).toBe('The dot');
    expect(far.getAttribute('src')).toBe('https://example.com/far.png');
    expect(far.hasAttribute('title')).toBe(false);
  });

  it('is drawn from where the host says, and the note keeps its own address', async () => {
    const asked = withHost().asked;
    const changes: unknown[] = [];
    document.body.addEventListener('content-change', (event) => changes.push(event), {
      once: true,
    });
    const el = await mount();
    const [dot, far] = images(el);

    expect(asked).toEqual(['art/dot.png', 'https://example.com/far.png']);
    expect(dot.getAttribute('src')).toBe('/api/raw/notes/art/dot.png');
    expect(dot.getAttribute(WRITTEN_SRC)).toBe('art/dot.png');
    // An address the host leaves alone is drawn as written.
    expect(far.getAttribute('src')).toBe('https://example.com/far.png');

    expect(el.getContent()).toBe(NOTE);
    expect(changes).toEqual([]);
  });

  it('writes the note’s own address after an edit', async () => {
    withHost();
    const el = await mount();
    const view = viewOf(el);

    view.dispatch(view.state.tr.insertText('!', view.state.doc.content.size - 1));

    expect(el.getContent()).toBe(
      '# A note\n\n![A dot](art/dot.png "The dot") and ![](https://example.com/far.png) here.!\n'
    );
    expect(images(el)[0].getAttribute('src')).toBe('/api/raw/notes/art/dot.png');
  });

  it('asks for a picture that is put in, and again when its address changes', async () => {
    const asked = withHost().asked;
    const el = await mount('Text.\n');
    const view = viewOf(el);
    const { image } = view.state.schema.nodes;

    view.dispatch(view.state.tr.insert(1, image.create({ src: 'new.png', alt: 'New' })));
    expect(asked).toEqual(['new.png']);
    const [drawn] = images(el);
    expect(drawn.getAttribute('src')).toBe('/api/raw/notes/new.png');

    view.dispatch(view.state.tr.setNodeMarkup(1, undefined, { src: 'other.png', alt: null }));
    const [again] = images(el);
    expect(again.getAttribute('src')).toBe('/api/raw/notes/other.png');
    expect(again.getAttribute(WRITTEN_SRC)).toBe('other.png');
    expect(again.hasAttribute('alt')).toBe(false);
    expect(el.getContent()).toBe('![](other.png)Text.\n');
  });

  it('asks again when the host says its answer has changed, and builds nothing', async () => {
    const made = withHost();
    const el = await mount();
    const [dot] = images(el);
    const before = viewOf(el).state;

    made.folder = 'moved';
    made.asked.length = 0;
    el.refreshImages();

    expect(made.asked).toEqual(['art/dot.png', 'https://example.com/far.png']);
    expect(images(el)[0]).toBe(dot);
    expect(dot.getAttribute('src')).toBe('/api/raw/moved/art/dot.png');
    expect(dot.getAttribute(WRITTEN_SRC)).toBe('art/dot.png');
    expect(viewOf(el).state).toBe(before);
    expect(el.getContent()).toBe(NOTE);
  });

  it('reads the note’s own address back from a picture it drew', () => {
    const schema = getSchema();
    const holder = document.createElement('div');
    holder.innerHTML = `<p><img src="/api/raw/notes/art/dot.png" ${WRITTEN_SRC}="art/dot.png" alt="A dot"><img src="plain.png"></p>`;

    const doc = DOMParser.fromSchema(schema).parse(holder);
    const srcs: string[] = [];
    doc.descendants((node) => {
      if (node.type.name === 'image') srcs.push(node.attrs.src as string);
    });

    expect(srcs).toEqual(['art/dot.png', 'plain.png']);
  });

  it('copies a picture with the note’s own address, not the host’s', async () => {
    withHost();
    const el = await mount();
    const view = viewOf(el);
    let picture = view.state.doc.firstChild!;
    view.state.doc.descendants((node) => {
      if (node.type.name === 'image' && node.attrs.alt === 'A dot') picture = node;
    });

    // What ProseMirror puts on the clipboard is the schema's drawing, not the view's.
    const copied = DOMSerializer.fromSchema(view.state.schema).serializeNode(
      picture
    ) as HTMLElement;

    expect(copied.getAttribute('src')).toBe('art/dot.png');
    expect(copied.hasAttribute(WRITTEN_SRC)).toBe(false);
  });
});

describe('the question itself', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  const ask = (answer: (detail: ImageResolveDetail) => void): string => {
    const editor = document.createElement('div');
    document.body.append(editor);
    document.body.addEventListener(
      'image-resolve',
      (event) => answer((event as CustomEvent<ImageResolveDetail>).detail),
      { once: true }
    );
    return resolveImage(editor, 'pic.png');
  };

  it('reaches a host above the editor, through a shadow root', () => {
    const outer = document.createElement('div');
    const root = outer.attachShadow({ mode: 'open' });
    const editor = document.createElement('div');
    root.append(editor);
    document.body.append(outer);
    document.body.addEventListener(
      'image-resolve',
      (event) => (event as CustomEvent<ImageResolveDetail>).detail.use('/there.png'),
      { once: true }
    );

    expect(resolveImage(editor, 'pic.png')).toBe('/there.png');
  });

  it('takes the last answer, and none that is empty or not text', () => {
    expect(ask(({ use }) => (use('/one.png'), use('/two.png')))).toBe('/two.png');
    expect(ask(({ use }) => use(''))).toBe('pic.png');
    expect(ask(({ use }) => use(undefined as unknown as string))).toBe('pic.png');
    expect(ask(() => undefined)).toBe('pic.png');
  });

  it('takes no answer once the question is over', () => {
    let kept: ImageResolveDetail | null = null;
    const first = ask((detail) => (kept = detail));
    kept!.use('/late.png');

    expect(first).toBe('pic.png');
  });
});
