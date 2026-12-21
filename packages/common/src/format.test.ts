// @vitest-environment node
// In Node: the registry and its helpers touch no DOM.
import { describe, expect, it } from 'vitest';

import { createFormatRegistry, extensionOf, fileNameOf, HEAD_BYTES, needsOf } from './format';

import type { FormatDescriptor } from './format';

const descriptor = (id: string, opens: readonly string[]): FormatDescriptor => ({
  id,
  opens,
  needs: 'text',
  preview: { tag: `${id}-preview`, load: async () => ({}) },
  apply: () => {},
});

const md = descriptor('md', ['.md', '.markdown']);
const sheet = descriptor('sheet', ['.csv', '.sheet']);
const code = descriptor('code', ['.ts', '.md', '.json']);

describe('extensionOf', () => {
  it.each([
    ['notes.md', '.md'],
    ['docs/notes.md', '.md'],
    ['README.MARKDOWN', '.markdown'],
    ['src/types.d.ts', '.ts'],
    ['archive.tar.gz', '.gz'],
    ['.md', '.md'],
    ['dir/.eslintrc', '.eslintrc'],
    ['Makefile', ''],
    ['dir.v2/Makefile', ''],
    ['trailing.', '.'],
    ['', ''],
  ])('%j → %j', (path, extension) => {
    expect(extensionOf(path)).toBe(extension);
  });
});

describe('fileNameOf', () => {
  it.each([
    ['photo.png', 'photo.png'],
    ['assets/img/photo.png', 'photo.png'],
    ['dir/', ''],
  ])('%j → %j', (path, name) => {
    expect(fileNameOf(path)).toBe(name);
  });
});

describe('createFormatRegistry', () => {
  it('finds the format whose `opens` has the extension, without regard to case', () => {
    const registry = createFormatRegistry([md, sheet]);

    expect(registry.find('notes.md')).toBe(md);
    expect(registry.find('docs/Notes.MD')).toBe(md);
    expect(registry.find('README.markdown')).toBe(md);
    expect(registry.find('data/table.CSV')).toBe(sheet);
    expect(registry.find('report.sheet')).toBe(sheet);
  });

  it('answers the first registered format when two open an extension', () => {
    expect(createFormatRegistry([md, code]).find('notes.md')).toBe(md);
    expect(createFormatRegistry([code, md]).find('notes.md')).toBe(code);
    expect(createFormatRegistry([md, code]).find('main.ts')).toBe(code);
  });

  it('matches a name with two dots on the last one', () => {
    const registry = createFormatRegistry([code]);

    expect(registry.find('src/types.d.ts')).toBe(code);
    expect(registry.find('package.lock.json')).toBe(code);
  });

  it('answers null for no extension, an unknown one, or a dot in a folder name', () => {
    const registry = createFormatRegistry([md, sheet, code], { fallback: code });

    expect(registry.find('Makefile')).toBeNull();
    expect(registry.find('notes.txt')).toBeNull();
    expect(registry.find('notes.md/Makefile')).toBeNull();
    expect(registry.find('trailing.')).toBeNull();
    expect(registry.find('')).toBeNull();
  });

  it('holds the fallback apart from matching', () => {
    expect(createFormatRegistry([md], { fallback: code }).fallback).toBe(code);
    expect(createFormatRegistry([md]).fallback).toBeNull();
    expect(createFormatRegistry([md], { fallback: code }).find('main.ts')).toBeNull();
  });

  it('lists the formats in registration order, as a copy the caller cannot change', () => {
    const formats = [md, sheet];
    const registry = createFormatRegistry(formats);
    formats.push(code);

    expect(registry.formats).toEqual([md, sheet]);
    expect(Object.isFrozen(registry.formats)).toBe(true);
    expect(registry.find('main.ts')).toBeNull();
  });

  it('refuses two formats with one id', () => {
    expect(() => createFormatRegistry([md, descriptor('md', ['.mdx'])])).toThrow(
      /"md" is registered twice/
    );
  });

  it.each(['md', '.MD', '.d.ts', '.', 'x/.md'])('refuses %j in `opens`', (extension) => {
    expect(() => createFormatRegistry([descriptor('odd', [extension])])).toThrow(
      /expected a lower-case extension/
    );
  });
});

describe("a format told by a file's bytes", () => {
  const bytes = (text: string) => new TextEncoder().encode(text);
  /** A format given a URL, which knows its files by the mark they start with. */
  const marked = (
    id: string,
    opens: readonly string[],
    mark: string,
    mayOpen?: readonly string[]
  ): FormatDescriptor => ({
    ...descriptor(id, opens),
    needs: 'url',
    knows: (head) => new TextDecoder().decode(head).startsWith(mark),
    ...(mayOpen ? { mayOpen } : {}),
  });
  const video = marked('video', ['.mp4'], 'VID', ['.ts']);
  const pdf = marked('pdf', ['.pdf'], '%PDF-');
  const stream = marked('stream', ['.strm'], 'VID');

  it('reads at most 512 bytes', () => {
    expect(HEAD_BYTES).toBe(512);
  });

  it('leaves `find` to the ending: a `mayOpen` is never found', () => {
    const registry = createFormatRegistry([video, code], { fallback: code });
    expect(registry.find('main.ts')).toBe(code);
    expect(createFormatRegistry([video]).find('seg.ts')).toBeNull();
    expect(registry.find('film.mp4')).toBe(video);
  });

  describe('asksBytes', () => {
    it('is false wherever the file would be read as text', () => {
      const registry = createFormatRegistry([video, pdf, code], { fallback: code });
      // An ending a format of text opens, contested or not.
      expect(registry.asksBytes('main.ts')).toBe(false);
      expect(registry.asksBytes('data.json')).toBe(false);
      // No format opens the ending, and the fallback is given text.
      expect(registry.asksBytes('Makefile')).toBe(false);
      expect(registry.asksBytes('film.bin')).toBe(false);
    });

    it('is false for an ending one format given a URL opens, uncontested', () => {
      const registry = createFormatRegistry([video, pdf, code], { fallback: code });
      expect(registry.asksBytes('film.mp4')).toBe(false);
      expect(registry.asksBytes('paper.pdf')).toBe(false);
    });

    it('is true for an ending a format given a URL opens and another may open', () => {
      const other = marked('other', ['.pdf'], 'OTH', ['.mp4']);
      const registry = createFormatRegistry([video, other], { fallback: code });
      expect(registry.asksBytes('film.mp4')).toBe(true);
      // `video` opens `.mp4` itself: its own claim asks nothing.
      expect(registry.asksBytes('paper.pdf')).toBe(false);
    });

    it('is true where nothing would open the file and a format knows its own', () => {
      expect(createFormatRegistry([video, md]).asksBytes('film.bin')).toBe(true);
      expect(createFormatRegistry([video, md]).asksBytes('seg.ts')).toBe(true);
      expect(createFormatRegistry([md, sheet]).asksBytes('film.bin')).toBe(false);
      // A format of text opens the ending, fallback or none.
      expect(createFormatRegistry([video, md]).asksBytes('notes.md')).toBe(false);
    });

    it('is true where the fallback is given a URL and a format knows its own', () => {
      const registry = createFormatRegistry([pdf], { fallback: video });
      expect(registry.asksBytes('thing.bin')).toBe(true);
    });
  });

  describe('tell', () => {
    const registry = createFormatRegistry([code, pdf, stream, video], { fallback: code });

    it('answers the format that may open the ending and knows the bytes', () => {
      // `stream` is registered first and knows the same mark, but `.ts` is not its.
      expect(registry.tell('seg.ts', bytes('VID…'))).toBe(video);
    });

    it('answers the format that opens the ending and knows the bytes', () => {
      expect(registry.tell('film.mp4', bytes('VID…'))).toBe(video);
      expect(registry.tell('film.strm', bytes('VID…'))).toBe(stream);
    });

    it('answers the first of any format that knows the bytes, for another ending or none', () => {
      expect(registry.tell('film.bin', bytes('VID…'))).toBe(stream);
      expect(registry.tell('film', bytes('VID…'))).toBe(stream);
      expect(registry.tell('main.ts', bytes('%PDF-1.7'))).toBe(pdf);
      expect(registry.tell('film.mp4', bytes('%PDF-1.7'))).toBe(pdf);
    });

    it('answers null where no format knows the bytes, and for no bytes', () => {
      expect(registry.tell('main.ts', bytes('const a = 1;'))).toBeNull();
      expect(registry.tell('film.mp4', bytes('nothing'))).toBeNull();
      expect(registry.tell('film.mp4', new Uint8Array(0))).toBeNull();
      expect(createFormatRegistry([md, code]).tell('film.mp4', bytes('VID'))).toBeNull();
    });

    it('reads a `knows` that throws, or answers other than true, as no', () => {
      const throws: FormatDescriptor = {
        ...marked('throws', ['.thr'], ''),
        knows: () => {
          throw new Error('bad head');
        },
      };
      const truthy = {
        ...marked('truthy', ['.tru'], ''),
        knows: () => 1 as unknown as boolean,
      };
      const guarded = createFormatRegistry([throws, truthy, video]);
      expect(guarded.tell('a.thr', bytes('VID'))).toBe(video);
      expect(guarded.tell('a.thr', bytes('zzz'))).toBeNull();
    });
  });

  it('refuses a `mayOpen` with no `knows`', () => {
    expect(() =>
      createFormatRegistry([{ ...descriptor('seg', ['.m2ts']), mayOpen: ['.ts'] }])
    ).toThrow(/"seg" has `mayOpen` and no `knows`/);
  });

  it('refuses an ending in both `opens` and `mayOpen`', () => {
    expect(() => createFormatRegistry([marked('seg', ['.ts'], 'G', ['.ts'])])).toThrow(
      /"\.ts" in both `opens` and `mayOpen`/
    );
  });

  it.each(['ts', '.TS', '.d.ts', '.'])('refuses %j in `mayOpen`', (extension) => {
    expect(() => createFormatRegistry([marked('seg', ['.m2ts'], 'G', [extension])])).toThrow(
      /may open .* expected a lower-case extension/
    );
  });
});

describe('an editor of another kind than its format', () => {
  // The SVG as a host composes it: the image format's preview, given a URL, and
  // the code format's editor, given text.
  const image: FormatDescriptor = {
    id: 'image',
    opens: ['.png', '.svg'],
    needs: 'url',
    preview: { tag: 'image-preview', load: async () => ({}) },
    editor: { tag: 'image-editor', load: async () => ({}) },
    apply: () => {},
  };
  const svg: FormatDescriptor = {
    id: 'svg',
    opens: ['.svg'],
    needs: 'url',
    preview: image.preview,
    editor: { tag: 'code-editor', needs: 'text', load: async () => ({}) },
    apply: () => {},
  };

  it('is a second descriptor, found before the wider one when registered first', () => {
    const registry = createFormatRegistry([svg, image]);

    expect(registry.find('drawing.svg')).toBe(svg);
    expect(registry.find('photo.png')).toBe(image);
    expect(createFormatRegistry([image, svg]).find('drawing.svg')).toBe(image);
  });

  it("is given what its entry needs, and an entry without `needs` the descriptor's", () => {
    expect(needsOf(svg, 'editor')).toBe('text');
    expect(needsOf(svg, 'preview')).toBe('url');
    expect(needsOf(image, 'editor')).toBe('url');
    expect(needsOf(md, 'editor')).toBe('text');
    expect(needsOf(md, 'preview')).toBe('text');
  });

  it("reads a preview entry's `needs` as the descriptor's, whatever it says", () => {
    const odd: FormatDescriptor = { ...image, preview: { ...image.preview, needs: 'text' } };

    expect(needsOf(odd, 'preview')).toBe('url');
  });
});
