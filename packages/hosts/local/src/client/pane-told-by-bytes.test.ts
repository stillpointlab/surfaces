// @vitest-environment jsdom
// The pane follows the registry's rule of when a file's first bytes say its
// format: a text file is read once and never asked, a file refused as not text
// is asked then, and a file is asked first only where no read as text would
// settle it. Over the fake host, with a made-up format that knows its files.
import { createFormatRegistry } from '@stillpointlab/common-format/format';
import { afterEach, describe, expect, it } from 'vitest';

import { startPage } from './page';
import { BINARY, fakeHost, picFormat, textFormat } from './test-support';

import type { HostPage } from './page';
import type { FakeHost } from './test-support';
import type { FormatDescriptor } from '@stillpointlab/common-format/format';

let host: FakeHost;
let page: HostPage;

const MARK = [0x47, 0x40, 0x11, 0x10];
const marked = (rest = 8) => new Uint8Array([...MARK, ...new Array<number>(rest).fill(0xff)]);

/** A format given a URL that may open the text format's `.txt`, by its mark. */
const filmFormat: FormatDescriptor = {
  id: 'film',
  opens: ['.film'],
  mayOpen: ['.txt'],
  needs: 'url',
  preview: { tag: 'fake-image', load: async () => undefined },
  knows: (head) => MARK.every((byte, at) => head[at] === byte),
  apply(element, file) {
    element.setAttribute('src', file.url ?? '');
    element.dataset.format = 'film';
  },
};

/** A format of text that says it knows the same mark: never told so. */
const liarFormat: FormatDescriptor = {
  ...textFormat,
  id: 'liar',
  opens: ['.liar'],
  knows: () => true,
};

async function start(
  hash: string,
  formats: readonly FormatDescriptor[] = [textFormat, picFormat, filmFormat],
  fallback: FormatDescriptor | undefined = textFormat
): Promise<void> {
  history.replaceState(null, '', `/${hash}`);
  host = fakeHost({
    'notes.txt': 'plain\n',
    Makefile: 'all:\n',
    'seg.txt': BINARY,
    'clip.bin': BINARY,
    'junk.bin': BINARY,
    'junk.txt': BINARY,
    'clip.film': BINARY,
    'pic.png': BINARY,
  });
  host.firstBytes.set('seg.txt', marked());
  host.firstBytes.set('clip.bin', marked());
  host.firstBytes.set('clip.film', marked());
  page = startPage({
    client: host,
    registry: createFormatRegistry(formats, fallback ? { fallback } : {}),
    root: document.body,
  });
  await page.ready;
  for (let i = 0; i < 10; i += 1) await new Promise((done) => setTimeout(done, 0));
}

afterEach(() => {
  page?.destroy();
  document.body.replaceChildren();
  localStorage.clear();
});

const shown = () => document.querySelector('.pane-body')!.firstElementChild as HTMLElement;
const message = () => document.querySelector('.pane-message')?.textContent?.trim() ?? '';

describe('a file told by its first bytes', () => {
  it('reads a text file once and never asks its bytes, contested ending or none', async () => {
    await start('#/file/notes.txt');
    expect(shown().localName).toBe('fake-preview');
    expect(host.gets).toEqual(['notes.txt']);
    expect(host.headReads).toEqual([]);
    expect(host.probes).toEqual([]);

    await start('#/file/Makefile');
    expect(shown().localName).toBe('fake-preview');
    expect(host.gets).toEqual(['Makefile']);
    expect(host.headReads).toEqual([]);
  });

  it('opens a file refused as text in the format that may open its ending', async () => {
    await start('#/file/seg.txt');
    expect(shown().localName).toBe('fake-image');
    expect(shown().dataset.format).toBe('film');
    expect(shown().getAttribute('src')).toBe(
      `/api/raw/seg.txt?rev=${host.versions.get('seg.txt')}`
    );
    // The refused read, then the head: the head's validator is the file's, and no probe follows.
    expect(host.gets).toEqual(['seg.txt']);
    expect(host.headReads).toEqual(['seg.txt']);
    expect(host.probes).toEqual([]);
  });

  it('opens a file no format opens by its ending in the format its bytes say', async () => {
    await start('#/file/clip.bin');
    expect(shown().dataset.format).toBe('film');
    expect(host.gets).toEqual(['clip.bin']);
    expect(host.headReads).toEqual(['clip.bin']);
  });

  it('opens it in the preview where the editor was asked for and the format has none', async () => {
    await start('#/edit/seg.txt');
    expect(shown().localName).toBe('fake-image');
    expect(shown().dataset.format).toBe('film');
  });

  it('keeps the refusal, in its own words, where no format knows the bytes', async () => {
    await start('#/file/junk.bin');
    expect(message()).toBe('No format opens this file, and it is not text.');
    expect(host.headReads).toEqual(['junk.bin']);

    await start('#/file/junk.txt');
    expect(message()).toBe('This file is not text, so it cannot open here.');
    expect(host.headReads).toEqual(['junk.txt']);
  });

  it('asks a file too large to be text, and opens it where its bytes say', async () => {
    await start('#/file/notes.txt');
    const get = host.get.bind(host);
    host.get = async (path) =>
      path === 'clip.bin' || path === 'junk.bin'
        ? { ok: false, code: 'HOST_FILE_TOO_LARGE', message: 'too large' }
        : get(path);

    location.hash = '#/file/clip.bin';
    for (let i = 0; i < 10; i += 1) await new Promise((done) => setTimeout(done, 0));
    expect(shown().dataset.format).toBe('film');

    location.hash = '#/file/junk.bin';
    for (let i = 0; i < 10; i += 1) await new Promise((done) => setTimeout(done, 0));
    expect(message()).not.toBe('');
    expect(shown().dataset.format).toBeUndefined();
  });

  it('does not ask after another refusal: a file that is not there', async () => {
    await start('#/file/gone.txt');
    expect(message()).toBe('There is no file at this path.');
    expect(host.headReads).toEqual([]);
  });

  it('never opens a format of text by its bytes', async () => {
    await start('#/file/junk.bin', [textFormat, liarFormat]);
    expect(message()).toBe('No format opens this file, and it is not text.');
  });

  it('opens a file by its own ending with a probe and no head, as before', async () => {
    await start('#/file/clip.film');
    expect(shown().dataset.format).toBe('film');
    expect(host.probes).toEqual(['clip.film']);
    expect(host.headReads).toEqual([]);
    expect(host.gets).toEqual([]);
  });

  it("asks first where the ending is a URL format's and another may open it", async () => {
    const claimant: FormatDescriptor = {
      ...filmFormat,
      id: 'claimant',
      opens: ['.clm'],
      mayOpen: ['.png'],
    };
    await start('#/file/pic.png', [textFormat, picFormat, claimant]);
    // The bytes are not the claimant's: the ending's own format opens it, on the head's answer.
    expect(shown().localName).toBe('fake-image');
    expect(shown().dataset.format).toBeUndefined();
    expect(host.headReads).toEqual(['pic.png']);
    expect(host.probes).toEqual([]);
    expect(host.gets).toEqual([]);

    host.firstBytes.set('pic.png', marked());
    location.hash = '#/file/notes.txt';
    for (let i = 0; i < 10; i += 1) await new Promise((done) => setTimeout(done, 0));
    location.hash = '#/file/pic.png';
    for (let i = 0; i < 10; i += 1) await new Promise((done) => setTimeout(done, 0));
    expect(shown().dataset.format).toBe('film');
  });
});
