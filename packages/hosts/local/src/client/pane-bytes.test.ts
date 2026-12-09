// @vitest-environment jsdom
// The pane over an editor of a file's bytes: `common`'s sample editor, registered
// for a made-up ending (`.smp`, and `.gif` for a file it can only copy), and the
// SVG's source view, over the fake host.
import { createFormatRegistry, fileNameOf } from '@stillpointlab/common-format/format';
import { defineSampleBytesEditor } from '@stillpointlab/common-format/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { indexListing } from './file-ops/paths';
import { startPage } from './page';
import { freeCopyName } from './pane';
import { svgFormatOf } from './registry';
import { BINARY, fakeHost, picFormat, textFormat } from './test-support';
import { words } from './words';

import type { HostPage } from './page';
import type { FakeEditor, FakeHost } from './test-support';
import type { BytesEditorElement, BytesSaves } from '@stillpointlab/common-format';
import type { FormatDescriptor } from '@stillpointlab/common-format/format';
import type { ModalDialog } from '@stillpointlab/modal-dialog-component';

let host: FakeHost;
let page: HostPage;

/** What the sample can save of a file: by default over it, and a copy with its ending. */
const defaultSaves = (_bytes: Uint8Array, name: string): BytesSaves => ({
  over: true,
  copy: name.slice(name.lastIndexOf('.')),
});
let savesOf: (bytes: Uint8Array, name: string) => BytesSaves = defaultSaves;
/** The addresses the sample fetched, in order. */
let fetched: string[] = [];

const SAMPLE = 'pane-sample-bytes';
defineSampleBytesEditor(SAMPLE, {
  // The fake host's disk, at the raw route's address: a file's text as its bytes.
  fetch: async (url) => {
    fetched.push(url);
    const path = decodeURIComponent(url.replace(/^\/api\/raw\//, '').replace(/\?.*$/, ''));
    const content = host.disk.get(path);
    const bytes =
      content === undefined
        ? null
        : content === BINARY
          ? new Uint8Array([1, 2, 3])
          : new TextEncoder().encode(content);
    return {
      ok: bytes !== null,
      status: bytes === null ? 404 : 200,
      arrayBuffer: async () => (bytes ?? new Uint8Array(0)).buffer as ArrayBuffer,
    };
  },
  saves: (bytes, name) => savesOf(bytes, name),
});

/** A made-up format whose editor is the sample: its preview is the fake image. */
const sampleFormat: FormatDescriptor = {
  id: 'sample',
  opens: ['.smp', '.gif'],
  needs: 'url',
  preview: { tag: 'fake-image', load: async () => undefined },
  editor: { tag: SAMPLE, load: async () => undefined },
  apply(element, file) {
    if (element.localName === SAMPLE) {
      (element as BytesEditorElement).setSource(file.url ?? '', fileNameOf(file.path));
    } else {
      element.setAttribute('src', file.url ?? '');
    }
  },
};

/** The host's SVG, composed over the test formats: the fake image's preview, the fake editor. */
const svgFormat = svgFormatOf(picFormat, textFormat);

const registry = () =>
  createFormatRegistry([textFormat, svgFormat, picFormat, sampleFormat], {
    fallback: textFormat,
  });

async function start(hash: string, setUp?: (host: FakeHost) => void): Promise<void> {
  history.replaceState(null, '', `/${hash}`);
  host = fakeHost({
    'a.md': '# A\n',
    'art/photo.smp': 'photo',
    'art/anim.gif': 'anim',
    'art/shape.svg': '<svg/>',
    'art/blob.svg': BINARY,
  });
  setUp?.(host);
  page = startPage({ client: host, registry: registry(), root: document.body });
  await page.ready;
  await settle();
}

afterEach(() => {
  page?.destroy();
  document.body.replaceChildren();
  localStorage.clear();
  savesOf = defaultSaves;
  fetched = [];
});

/** Settle the page's promises, the fake host's microtasks and the sample's loads. */
async function settle(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await new Promise((done) => setTimeout(done, 0));
}

const $ = <T extends Element = HTMLElement>(selector: string) =>
  document.querySelector<T & Element>(selector)!;
const shown = () => $('.pane-body').firstElementChild as HTMLElement;
const sample = () => shown() as BytesEditorElement;
const message = () => $('.pane-message')?.textContent;
const unsaved = () => !$('.pane-unsaved').hidden;
const banner = () => ($('.pane-banner').hidden ? null : $('.pane-banner-text').textContent);
const errorLine = () => ($('.pane-error').hidden ? null : $('.pane-error').textContent);
const saveButton = () => $<HTMLButtonElement>('.pane-save');
const copyButton = () => $<HTMLButtonElement>('.pane-copy');
const confirmDialog = () => $<ModalDialog>('modal-dialog.confirm');
const pathDialog = () => $<ModalDialog>('modal-dialog.file-op');
const pathField = () => pathDialog().querySelector<HTMLInputElement>('input')!;
const pathError = () => {
  const line = pathDialog().querySelector<HTMLElement>('.file-op-error')!;
  return line.hidden ? null : line.textContent;
};

/** The sample's own state: its source, its size, and whether its undo can act. */
const sampleSrc = () => shown().shadowRoot!.querySelector<HTMLElement>('.sample')!.dataset.src;
const sampleSize = () => shown().shadowRoot!.querySelector('output')!.textContent;
const sampleButton = (name: 'append' | 'undo') =>
  shown().shadowRoot!.querySelector<HTMLButtonElement>(`button[name="${name}"]`)!;

/** A person's edit in the sample: one byte appended. */
function edit(): void {
  sampleButton('append').click();
}

/** The sample's own undo of the last edit. */
function undo(): void {
  sampleButton('undo').click();
}

function asking(): string | null {
  return confirmDialog().isOpen ? confirmDialog().title : null;
}

async function answer(which: 'confirm' | 'cancel'): Promise<void> {
  confirmDialog().querySelector<HTMLButtonElement>(`[data-answer="${which}"]`)!.click();
  await settle();
}

/** The bytes the fake host's `putBytes` was sent, by call, read as text. */
function recordBytes(): { path: string; text: Promise<string>; how: object }[] {
  const sent: { path: string; text: Promise<string>; how: object }[] = [];
  const putBytes = host.putBytes.bind(host);
  host.putBytes = (path, bytes, how) => {
    sent.push({ path, text: bytes.text(), how });
    return putBytes(path, bytes, how);
  };
  return sent;
}

describe('an editor of bytes: opening and unsaved edits', () => {
  it('opens in Edit at the address its validator names, and reads no text', async () => {
    await start('#/edit/art/photo.smp');
    expect(shown().localName).toBe(SAMPLE);
    expect(host.gets).toEqual([]);
    expect(host.probes).toEqual(['art/photo.smp']);
    const validator = host.versions.get('art/photo.smp');
    expect(sampleSrc()).toBe(`/api/raw/art/photo.smp?rev=${validator}`);
    expect(fetched).toEqual([`/api/raw/art/photo.smp?rev=${validator}`]);
    expect(sampleSize()).toBe('5 bytes');
    expect(location.hash).toBe('#/edit/art/photo.smp');
    expect(saveButton().hidden).toBe(false);
    expect(saveButton().disabled).toBe(true);
    expect(copyButton().hidden).toBe(false);
    expect(copyButton().textContent).toBe('Save a copy');
    expect(unsaved()).toBe(false);
  });

  it('opens the preview of the same file as a preview, with no Save', async () => {
    await start('#/file/art/photo.smp');
    expect(shown().localName).toBe('fake-image');
    expect(saveButton().hidden).toBe(true);
    expect(copyButton().hidden).toBe(true);
    expect([...$('.pane-views').querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Preview',
      'Edit',
    ]);
  });

  it('marks the file unsaved on an edit, and its own undo clears the mark', async () => {
    await start('#/edit/art/photo.smp');
    edit();
    expect(unsaved()).toBe(true);
    expect(document.title).toBe('● photo.smp — served');
    expect(saveButton().disabled).toBe(false);
    edit();
    undo();
    expect(unsaved()).toBe(true);
    undo();
    expect(unsaved()).toBe(false);
    expect(document.title).toBe('photo.smp — served');
    expect(saveButton().disabled).toBe(true);
  });

  it('asks before its unsaved edits are left, as for text', async () => {
    await start('#/edit/art/photo.smp');
    edit();
    void page.navigate({ path: 'a.md', view: 'preview' });
    await settle();
    expect(asking()).toBe('Discard your unsaved edits to photo.smp?');
    await answer('cancel');
    expect(shown().localName).toBe(SAMPLE);
    expect(unsaved()).toBe(true);
  });

  it('keeps the element and its edits through a rename, and its validator with them', async () => {
    await start('#/edit/art/photo.smp');
    const element = shown();
    const opened = host.versions.get('art/photo.smp');
    edit();
    await page.pane.followWrite(
      host.put([{ kind: 'move', from: 'art/photo.smp', path: 'art/moved.smp' }]),
      (path) => (path === 'art/photo.smp' ? 'art/moved.smp' : undefined)
    );
    await settle();
    expect(shown()).toBe(element);
    expect(unsaved()).toBe(true);
    expect(sampleSize()).toBe('6 bytes');
    expect(banner()).toBeNull();
    // The move kept the bytes, and so the validator: Save writes at it.
    const sent = recordBytes();
    await page.pane.save();
    await settle();
    expect(sent.map((one) => [one.path, one.how])).toEqual([['art/moved.smp', { base: opened }]]);
    expect(banner()).toBeNull();
    expect(unsaved()).toBe(false);
  });
  it('keeps its source through a rename after a save, so its own undo still reaches past the save', async () => {
    await start('#/edit/art/photo.smp');
    const element = shown();
    edit();
    await page.pane.save();
    await settle();
    expect(unsaved()).toBe(false);
    await page.pane.followWrite(
      host.put([{ kind: 'move', from: 'art/photo.smp', path: 'art/moved.smp' }]),
      (path) => (path === 'art/photo.smp' ? 'art/moved.smp' : undefined)
    );
    await settle();
    expect(shown()).toBe(element);
    expect(fetched).toHaveLength(1);
    expect(sampleButton('undo').disabled).toBe(false);
    undo();
    expect(unsaved()).toBe(true);
  });
});

describe('the explorer’s rename and delete of an open file given by its URL', () => {
  /** Choose an entry of the explorer's menu on a file's row, and confirm its dialog. */
  async function explorer(path: string, label: string, to?: string): Promise<void> {
    page.tree.dispatchEvent(
      new CustomEvent('tree-menu', { bubbles: true, detail: { path, kind: 'file', x: 1, y: 1 } })
    );
    [...document.querySelectorAll<HTMLElement>('.host-menu [role="menuitem"]')]
      .find((item) => item.textContent === label)!
      .click();
    await settle();
    if (to !== undefined) pathField().value = to;
    pathDialog().querySelector<HTMLButtonElement>('[data-answer="confirm"]')!.click();
    await settle();
  }

  it('send the validator the editor of bytes holds as the base, after a rename too', async () => {
    await start('#/edit/art/photo.smp');
    const validator = host.versions.get('art/photo.smp');
    expect(page.pane.versionOf('art/photo.smp')).toBe(validator);
    await explorer('art/photo.smp', 'Rename…', 'art/moved.smp');
    expect(host.puts.at(-1)).toEqual([
      { kind: 'move', from: 'art/photo.smp', path: 'art/moved.smp', base: validator },
    ]);
    expect(page.pane.versionOf('art/moved.smp')).toBe(validator);
    await explorer('art/moved.smp', 'Delete…');
    expect(host.puts.at(-1)).toEqual([{ kind: 'delete', path: 'art/moved.smp', base: validator }]);
    expect(host.disk.has('art/moved.smp')).toBe(false);
  });

  it('send the validator a saved editor of bytes was answered', async () => {
    await start('#/edit/art/photo.smp');
    edit();
    await page.pane.save();
    await settle();
    const saved = host.versions.get('art/photo.smp');
    expect(page.pane.versionOf('art/photo.smp')).toBe(saved);
    await explorer('art/photo.smp', 'Delete…');
    expect(host.puts.at(-1)).toEqual([{ kind: 'delete', path: 'art/photo.smp', base: saved }]);
  });

  it('send the validator of a picture open in its preview', async () => {
    await start('#/file/art/photo.smp');
    expect(shown().localName).toBe('fake-image');
    const validator = host.versions.get('art/photo.smp');
    await explorer('art/photo.smp', 'Delete…');
    expect(host.puts.at(-1)).toEqual([{ kind: 'delete', path: 'art/photo.smp', base: validator }]);
  });
});

describe('an editor of bytes: Save', () => {
  it('sends the bytes at the validator, tells the editor, and keeps the element and its history', async () => {
    await start('#/edit/art/photo.smp');
    const element = shown();
    const opened = host.versions.get('art/photo.smp')!;
    const sent = recordBytes();
    edit();
    saveButton().click();
    await settle();
    expect(sent).toHaveLength(1);
    expect(sent[0].path).toBe('art/photo.smp');
    expect(sent[0].how).toEqual({ base: opened });
    expect(await sent[0].text).toBe('photo*');
    expect(host.puts.at(-1)).toEqual([
      expect.objectContaining({ kind: 'write', path: 'art/photo.smp', base: opened }),
    ]);
    expect(unsaved()).toBe(false);
    expect(banner()).toBeNull();
    expect(errorLine()).toBeNull();
    // No new source: the same element, its undo still able to take the edit back.
    expect(shown()).toBe(element);
    expect(sampleButton('undo').disabled).toBe(false);
    expect(fetched).toHaveLength(1);
    // Its undo, past the save, is an unsaved edit.
    undo();
    expect(unsaved()).toBe(true);
    // The next save writes at the validator the last one answered.
    const saved = host.versions.get('art/photo.smp')!;
    expect(saved).not.toBe(opened);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }));
    await settle();
    expect(sent[1].how).toEqual({ base: saved });
    expect(await sent[1].text).toBe('photo');
    expect(unsaved()).toBe(false);
  });

  it('leaves an edit made while the save was on its way unsaved', async () => {
    await start('#/edit/art/photo.smp');
    const sent = recordBytes();
    edit();
    host.holdPut = true;
    const saving = page.pane.save();
    await settle();
    expect(saveButton().disabled).toBe(true);
    edit();
    // One save at a time: a second does nothing while the first is on its way.
    await page.pane.save();
    expect(sent).toHaveLength(1);
    host.releasePut();
    await saving;
    await settle();
    expect(await sent[0].text).toBe('photo*');
    expect(unsaved()).toBe(true);
    expect(banner()).toBeNull();
    expect(saveButton().disabled).toBe(false);
  });

  it('leaves an undo made while the save was on its way unsaved: the file holds the edit', async () => {
    await start('#/edit/art/photo.smp');
    const sent = recordBytes();
    edit();
    host.holdPut = true;
    const saving = page.pane.save();
    await settle();
    undo();
    // Back at the file as opened, while the edit is on its way to it.
    expect(unsaved()).toBe(false);
    host.holdPut = false;
    host.releasePut();
    await saving;
    await settle();
    expect(await sent[0].text).toBe('photo*');
    expect(unsaved()).toBe(true);
    expect(document.title).toBe('● photo.smp — served');
    expect(saveButton().disabled).toBe(false);

    void page.navigate({ path: 'a.md', view: 'preview' });
    await settle();
    expect(asking()).toBe('Discard your unsaved edits to photo.smp?');
    await answer('cancel');

    // Save again: the file is as it was opened, and nothing is unsaved.
    saveButton().click();
    await settle();
    expect(await sent[1].text).toBe('photo');
    expect(unsaved()).toBe(false);
    expect(saveButton().disabled).toBe(true);
  });

  it('raises the "changed" banner on HOST_FILE_CHANGED, at the validator the probe answers now; Save asks and writes at it', async () => {
    await start('#/edit/art/photo.smp');
    const sent = recordBytes();
    edit();
    // Changed with no event: the server's own check says so.
    host.disk.set('art/photo.smp', 'theirs');
    host.versions.set('art/photo.smp', 'v-theirs');
    await page.pane.save();
    await settle();
    expect(banner()).toBe(
      'This file changed on disk after you opened it. Your edits are not saved.'
    );
    expect(errorLine()).toBeNull();
    expect(unsaved()).toBe(true);
    expect(host.disk.get('art/photo.smp')).toBe('theirs');
    void page.pane.save();
    await settle();
    expect(asking()).toBe('Save over the newer file?');
    await answer('cancel');
    expect(sent).toHaveLength(1);
    void page.pane.save();
    await settle();
    await answer('confirm');
    expect(sent[1].how).toEqual({ base: 'v-theirs' });
    expect(banner()).toBeNull();
    expect(unsaved()).toBe(false);
  });

  it('raises the "changed" banner on HOST_PATH_EXISTS too', async () => {
    await start('#/edit/art/photo.smp');
    edit();
    host.refuseNextPut = { code: 'HOST_PATH_EXISTS', message: 'exists' };
    await page.pane.save();
    await settle();
    expect(banner()).toBe(
      'This file changed on disk after you opened it. Your edits are not saved.'
    );
  });

  it('raises the "deleted" banner on HOST_FILE_NOT_FOUND; Save asks and sends a create', async () => {
    await start('#/edit/art/photo.smp');
    const sent = recordBytes();
    edit();
    host.disk.delete('art/photo.smp');
    host.versions.delete('art/photo.smp');
    await page.pane.save();
    await settle();
    expect(banner()).toBe('This file was deleted on disk. Your edits are not saved.');
    expect($('.pane-reload').hidden).toBe(true);
    void page.pane.save();
    await settle();
    expect(asking()).toBe('Create the file again?');
    await answer('confirm');
    expect(sent.map((one) => one.how)).toEqual([{ base: expect.any(String) }, { create: true }]);
    expect(host.puts.at(-1)).toEqual([
      expect.objectContaining({ kind: 'create', path: 'art/photo.smp' }),
    ]);
    expect(host.disk.has('art/photo.smp')).toBe(true);
    expect(banner()).toBeNull();
    expect(unsaved()).toBe(false);
  });

  it.each([
    ['HOST_BODY_TOO_LARGE', 'This would be a file over 2 GiB, too large to save here.'],
    ['HOST_NO_SPACE', 'The disk is full, so this could not be saved.'],
    ['HOST_SCOPE_LOCKED', 'Your edits could not be saved. art/photo.smp is locked.'],
    ['HOST_WRITE_FAILED', 'Your edits could not be saved. It failed.'],
  ])('says %s in the error line and keeps the edits', async (code, line) => {
    await start('#/edit/art/photo.smp');
    edit();
    host.refuseNextPut = {
      code,
      message: code === 'HOST_SCOPE_LOCKED' ? 'art/photo.smp is locked.' : 'It failed.',
    };
    await page.pane.save();
    await settle();
    expect(errorLine()).toBe(line);
    expect(banner()).toBeNull();
    expect(unsaved()).toBe(true);
    // The next save that lands clears it.
    await page.pane.save();
    await settle();
    expect(errorLine()).toBeNull();
    expect(unsaved()).toBe(false);
  });

  it('names the app whose locked files hold the file it could not save', async () => {
    await start('#/edit/art/photo.smp');
    edit();
    // Locked while the edits were open: the editor stays, with them.
    host.instances = [
      {
        app: 'tasks',
        manifestPath: 'art/tasks.yaml',
        folder: 'art',
        label: 'Art tasks',
        icon: 'task',
        valid: true,
        errors: [],
        unlocked: false,
      },
    ];
    await page.refresh();
    await settle();
    expect(shown().localName).toBe(SAMPLE);
    await page.pane.save();
    await settle();
    expect(errorLine()).toBe(
      'This file belongs to \u2068Art tasks\u2069, whose files are locked, so it cannot be saved. Show the app’s files to save it.'
    );
  });

  it('says the save failed, with the editor’s words, when getBytes rejects', async () => {
    await start('#/edit/art/photo.smp');
    edit();
    sample().getBytes = async () => {
      throw new Error('The encoder answered nothing.');
    };
    await page.pane.save();
    await settle();
    expect(errorLine()).toBe('Your edits could not be saved. The encoder answered nothing.');
    expect(host.puts).toEqual([]);
    expect(unsaved()).toBe(true);
  });
});

describe('an editor of bytes: what it can save', () => {
  it('shows Save only where `over` is true, following saves-change', async () => {
    // Once the file is over six bytes, the sample can no longer save over it.
    savesOf = (bytes, name) =>
      bytes.length > 6 ? { over: false, copy: '.png' } : defaultSaves(bytes, name);
    await start('#/edit/art/photo.smp');
    expect(saveButton().hidden).toBe(false);
    edit();
    expect(saveButton().hidden).toBe(false);
    edit();
    expect(saveButton().hidden).toBe(true);
    expect(copyButton().hidden).toBe(false);
    // Ctrl+S does nothing where Save is not offered.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }));
    await settle();
    expect(host.puts).toEqual([]);
    undo();
    expect(saveButton().hidden).toBe(false);
  });

  it('shows "Save a copy" only where `copy` is not null, with or without edits, following saves-change', async () => {
    savesOf = (bytes, name) =>
      bytes.length > 5 ? { over: true, copy: null } : defaultSaves(bytes, name);
    await start('#/edit/art/photo.smp');
    expect(unsaved()).toBe(false);
    expect(copyButton().hidden).toBe(false);
    edit();
    expect(copyButton().hidden).toBe(true);
    expect(saveButton().hidden).toBe(false);
    undo();
    expect(copyButton().hidden).toBe(false);
  });
});

describe('an editor of bytes: Save a copy', () => {
  it('offers a free name beside the file, the next one when it is taken, with the name selected', async () => {
    await start('#/edit/art/photo.smp', (fake) => fake.disk.set('art/photo copy.smp', 'x'));
    copyButton().click();
    await settle();
    expect(pathDialog().isOpen).toBe(true);
    expect(pathDialog().title).toBe('Save a copy');
    expect(pathField().value).toBe('art/photo copy 2.smp');
    expect([pathField().selectionStart, pathField().selectionEnd]).toEqual([4, 16]);
    expect(
      pathDialog().querySelector<HTMLButtonElement>('[data-answer="confirm"]')!.textContent
    ).toBe('Save');
  });

  it('names a copy of another ending after the file first: anim.gif → anim.png, then anim copy.png', () => {
    const listing = indexListing([
      { path: 'art/anim.gif', type: 'blob' },
      { path: 'art', type: 'tree' },
    ]);
    expect(freeCopyName(listing, 'art/anim.gif', '.png')).toBe('art/anim.png');
    expect(freeCopyName(listing, 'art/anim.gif', '.gif')).toBe('art/anim copy.gif');
    const taken = indexListing([
      { path: 'anim.gif', type: 'blob' },
      { path: 'anim.png', type: 'blob' },
      { path: 'anim copy.png', type: 'blob' },
    ]);
    expect(freeCopyName(taken, 'anim.gif', '.png')).toBe('anim copy 2.png');
    expect(freeCopyName(taken, 'anim.GIF', '.GIF')).toBe('anim copy.GIF');
    expect(freeCopyName(taken, 'Makefile', '')).toBe('Makefile copy');
  });

  it('refuses what New file refuses, and a path whose ending is not the copy’s', async () => {
    await start('#/edit/art/photo.smp');
    copyButton().click();
    await settle();
    pathField().value = 'art/photo.smp';
    pathField().dispatchEvent(new Event('input', { bubbles: true }));
    pathDialog().querySelector<HTMLButtonElement>('[data-answer="confirm"]')!.click();
    await settle();
    expect(pathError()).toBe('There is already a file at art/photo.smp.');
    pathField().value = 'art/photo.png';
    pathDialog().querySelector<HTMLButtonElement>('[data-answer="confirm"]')!.click();
    await settle();
    expect(pathError()).toBe('The copy is a .smp file, so its name must end in .smp.');
    // The address would drop a `.` segment, and the copy land under another name.
    pathField().value = 'art/./dot.smp';
    pathDialog().querySelector<HTMLButtonElement>('[data-answer="confirm"]')!.click();
    await settle();
    expect(pathError()).toBe('A path cannot have a “.” segment.');
    expect(host.bytesPuts).toEqual([]);
    // An ending in another case is the copy's.
    pathField().value = 'art/shout.SMP';
    pathDialog().querySelector<HTMLButtonElement>('[data-answer="confirm"]')!.click();
    await settle();
    expect(pathDialog().isOpen).toBe(false);
    expect(host.disk.has('art/shout.SMP')).toBe(true);
  });

  it('writes the copy as a create, lists it, and opens it in Edit with nothing asked; the original is as it was', async () => {
    await start('#/edit/art/photo.smp');
    const sent = recordBytes();
    edit();
    edit();
    copyButton().click();
    await settle();
    pathDialog().querySelector<HTMLButtonElement>('[data-answer="confirm"]')!.click();
    await settle();
    expect(sent.map((one) => [one.path, one.how])).toEqual([
      ['art/photo copy.smp', { create: true }],
    ]);
    expect(await sent[0].text).toBe('photo**');
    expect(host.puts.at(-1)).toEqual([
      expect.objectContaining({ kind: 'create', path: 'art/photo copy.smp' }),
    ]);
    expect(confirmDialog().isOpen).toBe(false);
    expect(pathDialog().isOpen).toBe(false);
    // The copy is open, in Edit, with nothing unsaved.
    expect(location.hash).toBe('#/edit/art/photo%20copy.smp');
    expect($('.pane-path').textContent).toBe('art/photo copy.smp');
    expect(shown().localName).toBe(SAMPLE);
    expect(sampleSrc()).toContain('/api/raw/art/photo%20copy.smp');
    expect(unsaved()).toBe(false);
    expect(page.tree.selected).toBe('art/photo copy.smp');
    // The original is as it was on disk; Back to it asks nothing and shows it so.
    expect(host.disk.get('art/photo.smp')).toBe('photo');
    expect($('.page-notice').textContent).toBe('');
  });

  it('leaves the original unsaved until the copy is open, and asks nothing on the way', async () => {
    await start('#/edit/art/photo.smp');
    edit();
    // The copy's opening waits on its probe.
    let go!: () => void;
    const probe = host.probe.bind(host);
    host.probe = async (path) => {
      if (path === 'art/photo copy.smp') await new Promise<void>((done) => (go = done));
      return probe(path);
    };
    copyButton().click();
    await settle();
    pathDialog().querySelector<HTMLButtonElement>('[data-answer="confirm"]')!.click();
    await settle();
    expect(host.disk.has('art/photo copy.smp')).toBe(true);
    // Landed, and not open yet: the original is still shown, with its edits unsaved.
    expect($('.pane-path').textContent).toBe('art/photo.smp');
    expect(unsaved()).toBe(true);
    expect(document.title).toBe('● photo.smp — served');
    expect(confirmDialog().isOpen).toBe(false);
    go();
    await settle();
    expect($('.pane-path').textContent).toBe('art/photo copy.smp');
    expect(unsaved()).toBe(false);
    expect(confirmDialog().isOpen).toBe(false);
  });

  it('offers a copy of a file it cannot save over, and opens it', async () => {
    // A GIF: shown and edited, and saved only as a PNG.
    savesOf = (_bytes, name) =>
      name.endsWith('.gif') ? { over: false, copy: '.png' } : defaultSaves(_bytes, name);
    await start('#/edit/art/anim.gif');
    expect(saveButton().hidden).toBe(true);
    expect(copyButton().hidden).toBe(false);
    copyButton().click();
    await settle();
    expect(pathField().value).toBe('art/anim.png');
    expect([pathField().selectionStart, pathField().selectionEnd]).toEqual([4, 8]);
    pathDialog().querySelector<HTMLButtonElement>('[data-answer="confirm"]')!.click();
    await settle();
    expect(host.disk.has('art/anim.png')).toBe(true);
    // A PNG is the fake image's, which has no editor: it opens in its preview.
    expect($('.pane-path').textContent).toBe('art/anim.png');
    expect(location.hash).toBe('#/file/art/anim.png');
  });

  it('says a path taken since in the dialog, which stays open with what was typed', async () => {
    await start('#/edit/art/photo.smp');
    edit();
    copyButton().click();
    await settle();
    // Written outside the page after the listing was read: the server refuses it.
    host.disk.set('art/photo copy.smp', 'theirs');
    pathDialog().querySelector<HTMLButtonElement>('[data-answer="confirm"]')!.click();
    await settle();
    expect(pathDialog().isOpen).toBe(true);
    expect(pathError()).toBe('There is already a file at art/photo copy.smp.');
    expect(pathField().value).toBe('art/photo copy.smp');
    expect(host.disk.get('art/photo copy.smp')).toBe('theirs');
    expect(unsaved()).toBe(true);
  });

  it('says in the dialog when the editor cannot make the copy', async () => {
    await start('#/edit/art/photo.smp');
    sample().getBytes = async () => {
      throw new Error('The picture is too large to work on.');
    };
    copyButton().click();
    await settle();
    pathDialog().querySelector<HTMLButtonElement>('[data-answer="confirm"]')!.click();
    await settle();
    expect(pathError()).toBe('The copy could not be saved. The picture is too large to work on.');
    expect(host.puts).toEqual([]);
  });

  it('says in the page’s notice when the copy cannot be undone', async () => {
    await start('#/edit/art/photo.smp');
    const putBytes = host.putBytes.bind(host);
    host.putBytes = async (path, bytes, how) => {
      const written = await putBytes(path, bytes, how);
      return written.ok ? { ...written, unkept: 'too-large' } : written;
    };
    copyButton().click();
    await settle();
    pathDialog().querySelector<HTMLButtonElement>('[data-answer="confirm"]')!.click();
    await settle();
    expect($('.page-notice').textContent).toBe('The copy was saved, but it cannot be undone.×');
    expect($('.pane-path').textContent).toBe('art/photo copy.smp');
  });

  it('says the earlier steps of Undo went too, where the copy emptied them', async () => {
    await start('#/edit/art/photo.smp');
    // A step to undo: a create of the explorer's, read by the page's Undo.
    await host.put([{ kind: 'create', path: 'notes.md', content: '' }]);
    await settle();
    expect(host.steps).toHaveLength(1);
    host.unkeptBytes = 'not-text';
    copyButton().click();
    await settle();
    pathDialog().querySelector<HTMLButtonElement>('[data-answer="confirm"]')!.click();
    await settle();
    expect(host.steps).toHaveLength(0);
    expect($('.page-notice-text').textContent).toBe(words.bytes.copyCannotUndoEmptied);
  });

  it('Cancel writes nothing and keeps the edits', async () => {
    await start('#/edit/art/photo.smp');
    edit();
    copyButton().click();
    await settle();
    pathDialog().querySelector<HTMLButtonElement>('[data-answer="cancel"]')!.click();
    await settle();
    expect(host.puts).toEqual([]);
    expect(unsaved()).toBe(true);
    expect($('.pane-path').textContent).toBe('art/photo.smp');
  });

  it('Ctrl+S and Cmd+S, while its dialog is open, write nothing over the original', async () => {
    await start('#/edit/art/photo.smp');
    const sent = recordBytes();
    edit();
    copyButton().click();
    await settle();
    expect(pathDialog().isOpen).toBe(true);
    for (const how of [{ ctrlKey: true }, { metaKey: true }]) {
      const event = new KeyboardEvent('keydown', { key: 's', cancelable: true, ...how });
      window.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    }
    await settle();
    expect(sent).toEqual([]);
    expect(host.disk.get('art/photo.smp')).toBe('photo');
    expect(pathDialog().isOpen).toBe(true);
    pathDialog().querySelector<HTMLButtonElement>('[data-answer="cancel"]')!.click();
    await settle();
    expect(unsaved()).toBe(true);
  });
});

describe('an editor of bytes: a change on disk', () => {
  it('with the same validator, leaves the element alone', async () => {
    await start('#/edit/art/photo.smp');
    const element = shown();
    edit();
    host.emit({ type: 'changed', paths: ['art/photo.smp'] });
    host.emit({ type: 'reconnected' });
    await settle();
    expect(shown()).toBe(element);
    expect(fetched).toHaveLength(1);
    expect(unsaved()).toBe(true);
    expect(banner()).toBeNull();
    expect(host.gets).toEqual([]);
  });

  it('with another validator and no unsaved edits, gives the editor the file again at its new address', async () => {
    await start('#/edit/art/photo.smp');
    const element = shown();
    host.writeOutside('art/photo.smp', 'newer!');
    await settle();
    expect(shown()).toBe(element);
    expect(sampleSrc()).toBe(`/api/raw/art/photo.smp?rev=${host.versions.get('art/photo.smp')}`);
    expect(sampleSize()).toBe('6 bytes');
    expect(unsaved()).toBe(false);
    expect(banner()).toBeNull();
  });

  it('with another validator under unsaved edits, raises the banner and leaves the element alone; Reload asks, then gives it the file', async () => {
    await start('#/edit/art/photo.smp');
    const element = shown();
    const src = sampleSrc();
    edit();
    host.writeOutside('art/photo.smp', 'theirs!!');
    await settle();
    expect(banner()).toBe(
      'This file changed on disk after you opened it. Your edits are not saved.'
    );
    expect(shown()).toBe(element);
    expect(sampleSrc()).toBe(src);
    expect(sampleSize()).toBe('6 bytes');
    expect(unsaved()).toBe(true);
    $<HTMLButtonElement>('.pane-reload').click();
    await settle();
    expect(asking()).toBe('Reload from disk?');
    await answer('cancel');
    expect(sampleSize()).toBe('6 bytes');
    expect(banner()).not.toBeNull();
    $<HTMLButtonElement>('.pane-reload').click();
    await settle();
    await answer('confirm');
    expect(shown()).toBe(element);
    expect(sampleSrc()).toBe(`/api/raw/art/photo.smp?rev=${host.versions.get('art/photo.smp')}`);
    expect(sampleSize()).toBe('8 bytes');
    expect(unsaved()).toBe(false);
    expect(banner()).toBeNull();
    // The next save writes at the file Reload gave it.
    const reloaded = host.versions.get('art/photo.smp');
    const sent = recordBytes();
    edit();
    await page.pane.save();
    await settle();
    expect(sent[0].how).toEqual({ base: reloaded });
    expect(await sent[0].text).toBe('theirs!!*');
    expect(banner()).toBeNull();
  });

  it('disables Reload while a save under the banner is on its way, and the save lands as asked', async () => {
    await start('#/edit/art/photo.smp');
    edit();
    host.writeOutside('art/photo.smp', 'theirs!!');
    await settle();
    const sent = recordBytes();
    host.holdBytes = true;
    void page.pane.save();
    await settle();
    await answer('confirm');
    expect($<HTMLButtonElement>('.pane-reload').disabled).toBe(true);
    $<HTMLButtonElement>('.pane-reload').click();
    await settle();
    expect(asking()).toBeNull();
    host.holdBytes = false;
    host.releaseBytes();
    await settle();
    expect(await sent[0].text).toBe('photo*');
    expect(sampleSize()).toBe('6 bytes');
    expect(unsaved()).toBe(false);
    expect(banner()).toBeNull();
    expect($<HTMLButtonElement>('.pane-reload').disabled).toBe(false);
  });

  it('a save that lands after the editor was given a new source takes nothing of it as saved', async () => {
    await start('#/edit/art/photo.smp');
    edit();
    host.writeOutside('art/photo.smp', 'theirs!!');
    await settle();
    // Back to the file as opened, under the banner: Save still writes it over theirs.
    undo();
    await settle();
    expect([unsaved(), banner() !== null]).toEqual([false, true]);
    // A check of the file that began before the save, its answer held.
    const probe = host.probe.bind(host);
    let answerProbe!: () => void;
    const probeHeld = new Promise<void>((go) => (answerProbe = go));
    host.probe = async (path) => {
      await probeHeld;
      return probe(path);
    };
    host.emit({ type: 'changed', paths: ['art/photo.smp'] });
    await settle();
    const sent = recordBytes();
    host.holdBytes = true;
    void page.pane.save();
    await settle();
    await answer('confirm');
    // The check lands while the save is on its way: the editor is given the file on disk.
    answerProbe();
    await settle();
    expect(sampleSize()).toBe('8 bytes');
    host.holdBytes = false;
    host.releaseBytes();
    await settle();
    // The save wrote the file as opened; the editor then shows what is on disk.
    expect(await sent[0].text).toBe('photo');
    expect(fetched.at(-1)).toBe(`/api/raw/art/photo.smp?rev=${host.versions.get('art/photo.smp')}`);
    expect(sampleSrc()).toBe(`/api/raw/art/photo.smp?rev=${host.versions.get('art/photo.smp')}`);
    expect(unsaved()).toBe(false);
    expect(banner()).toBeNull();
  });

  it('gone under unsaved edits: the "deleted" banner; gone with none: the pane’s message', async () => {
    await start('#/edit/art/photo.smp');
    edit();
    host.writeOutside('art/photo.smp', null);
    await settle();
    expect(banner()).toBe('This file was deleted on disk. Your edits are not saved.');
    expect(shown().localName).toBe(SAMPLE);
    expect(unsaved()).toBe(true);
    page.pane.close();
    await page.navigate({ path: 'art/anim.gif', view: 'edit' });
    await settle();
    host.writeOutside('art/anim.gif', null);
    await settle();
    expect(message()).toBe('This file was deleted on disk.');
  });

  it('raises nothing for its own save, even with an edit made while it was saving', async () => {
    await start('#/edit/art/photo.smp');
    const element = shown();
    edit();
    host.holdPut = true;
    const saving = page.pane.save();
    await settle();
    edit();
    host.releasePut();
    await saving;
    await settle();
    // The fake host reports its write before it answers, as the server may.
    host.emit({ type: 'changed', paths: ['art/photo.smp'] });
    await settle();
    expect(banner()).toBeNull();
    expect(shown()).toBe(element);
    expect(sampleSize()).toBe('7 bytes');
    expect(unsaved()).toBe(true);
    expect(fetched).toHaveLength(1);
  });
});

describe('the SVG', () => {
  it('opens its preview as a picture, given a URL, with no text read', async () => {
    await start('#/file/art/shape.svg');
    expect(shown().localName).toBe('fake-image');
    expect(shown().getAttribute('src')).toBe(
      `/api/raw/art/shape.svg?rev=${host.versions.get('art/shape.svg')}`
    );
    expect(host.gets).toEqual([]);
    expect(host.probes).toEqual(['art/shape.svg']);
  });

  it('opens its editor on its text, with XML’s language, and saves it as text', async () => {
    await start('#/edit/art/shape.svg');
    const editor = shown() as unknown as FakeEditor;
    expect(editor.localName).toBe('fake-editor');
    expect(editor.getContent()).toBe('<svg/>');
    expect(editor.getAttribute('language')).toBe('XML');
    expect(host.gets).toEqual(['art/shape.svg']);
    expect(host.probes).toEqual([]);
    expect(copyButton().hidden).toBe(true);
    const opened = host.versions.get('art/shape.svg');
    editor.type('<!-- -->');
    await page.pane.save();
    await settle();
    expect(host.puts).toEqual([
      [{ kind: 'write', path: 'art/shape.svg', content: '<svg/><!-- -->', base: opened }],
    ]);
    expect(unsaved()).toBe(false);
    expect(banner()).toBeNull();
    // Its Preview is the picture as saved: at the address of the new version.
    await page.navigate({ path: 'art/shape.svg', view: 'preview' });
    await settle();
    expect(shown().getAttribute('src')).toBe(
      `/api/raw/art/shape.svg?rev=${host.versions.get('art/shape.svg')}`
    );
  });

  it('raises the banner over unsaved edits to its source, as for any text', async () => {
    await start('#/edit/art/shape.svg');
    (shown() as unknown as FakeEditor).type('mine');
    host.writeOutside('art/shape.svg', '<svg>theirs</svg>');
    await settle();
    expect(banner()).toBe(
      'This file changed on disk after you opened it. Your edits are not saved.'
    );
  });

  it.each([
    ['art/blob.svg', 'This file is not text, so it cannot open here.'],
    ['art/large.svg', 'This file is too large to open here.'],
  ])('says so when %s cannot open as text', async (path, line) => {
    await start(`#/edit/${path}`, (fake) => {
      const get = fake.get.bind(fake);
      fake.get = async (asked) =>
        asked === 'art/large.svg'
          ? { ok: false, code: 'HOST_FILE_TOO_LARGE', message: 'too large' }
          : get(asked);
    });
    expect(message()).toBe(line);
  });

  it('offers no Changes view, changed or not', async () => {
    await start('#/edit/art/shape.svg', (fake) => {
      fake.gitInfo = { state: 'repository', branch: 'main' };
      fake.statuses = { 'art/shape.svg': 'changed', 'a.md': 'changed' };
    });
    expect([...$('.pane-views').querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Preview',
      'Edit',
    ]);
  });
});
