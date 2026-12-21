// The format descriptor: how a host learns which format opens a path and how to
// mount it, from the format's package alone. Each format package exports one
// from its `./format` entry; a host registers them and asks the registry. Data and
// one `apply`: the host creates the element, places it, listens to it and reads it
// back through the contracts in ./contracts.ts, and the format only chooses its own
// setter and attributes. Importing this module touches no DOM.

/** A file as a host hands it to a format. Paths use `/`. */
export interface FormatFile {
  path: string;
  /** The file's text, for a format that needs text. */
  text?: string;
  /**
   * A URL the element can load, for a format that needs a URL. An address
   * relative to the file (a playlist's segment, an image beside a page) resolves,
   * against this URL, to the file's neighbour, where the host can serve one.
   *
   * The element is given no more than the URL, so what a player or a reader
   * needs of the file is the host's server's to give at that address:
   * - the file's bytes with its content type;
   * - an answer to a `Range` request (`Accept-Ranges: bytes`, `206` with
   *   `Content-Range`, `416` past the end), so a sound or a film can be sought
   *   in and a PDF read without the whole file first. Without it a player
   *   cannot seek to what it has not been sent;
   * - a validator (`ETag`, honoured in `If-Range` and `If-None-Match`), so a
   *   browser keeps what it has and a range of one version is never laid beside
   *   another's.
   * The local host's raw route does all three. An image needs the first alone.
   */
  url?: string;
}

export interface FormatElementEntry {
  tag: string;
  /**
   * What this element is given, where it is not what the descriptor's `needs`
   * says: an SVG's descriptor needs a URL for its preview and names the code
   * editor, given text, as its editor. Read on an `editor` entry alone; a
   * `preview` entry's is always the descriptor's. `needsOf` reads it.
   */
  needs?: 'text' | 'url';
  /**
   * Load the module that defines `tag`. It resolves to the same module as the
   * package's `./preview` or `./editor` entry, so an element is never defined twice.
   */
  load(): Promise<unknown>;
}

export interface FormatDescriptor {
  /** `md`, `code`, `sheet`, `xmdl`, `image`. */
  id: string;
  /** The extensions it opens: lower case, with the dot (`.md`). */
  opens: readonly string[];
  /**
   * A `text` format is given `FormatFile.text` and no `url`; a `url` format the
   * reverse. Its editor is given what its entry's `needs` says, where it says.
   */
  needs: 'text' | 'url';
  preview: FormatElementEntry;
  /**
   * A host mounts the editor by what it needs (`needsOf`): given a URL, it
   * answers to `BytesEditorElement`; given text, to `EditorElement`. One editor
   * per descriptor: two files of one format that want different editors are two
   * descriptors, the narrower registered first.
   */
  editor?: FormatElementEntry;
  /**
   * Hand a mounted preview or editor its content, with the attributes the path
   * implies. The file carries `url` or `text`, as the element needs, and `apply`
   * tells the two by which is there.
   */
  apply(element: HTMLElement, file: FormatFile): void;
  /**
   * Give a mounted element the attributes `path` implies and leave its content
   * alone, for a host that renames an open file with edits in it. A format whose
   * elements take nothing from the path but their content omits it. What it sets
   * is what `apply` sets for the same path.
   */
  applyPath?(element: HTMLElement, path: string): void;
  /**
   * Whether a file is one of this format's, by its first bytes: at most
   * `HEAD_BYTES` of them, fewer for a shorter file, none for an empty one. It
   * never throws and reads nothing else. A best effort: it answers no to text
   * and to a file it cannot tell, and a format of text has none, text having no
   * mark. The registry asks it (`tell`); see `FormatRegistry` for when a host
   * reads the bytes.
   */
  knows?(head: Uint8Array): boolean;
  /**
   * Endings another format opens by name, which this one opens where `knows`
   * says so: an MPEG-TS segment's `.ts` beside TypeScript's. Never opened by
   * the ending alone, so `find` passes over them. Lower case, with the dot, and
   * none of them in `opens`. A descriptor with `mayOpen` has `knows`.
   */
  mayOpen?: readonly string[];
}

/** The most of a file's first bytes a `knows` is given, and so the most a host reads for one. */
export const HEAD_BYTES = 512;

/**
 * A file's format is told by its ending (`find`), and by its first bytes only
 * where the ending does not settle it. When to read them is the registry's
 * rule, so two hosts cannot differ on it; the reading is the host's. A host
 * opening `path`:
 *
 * 1. takes `find(path)`, or `fallback` where that is `null`;
 * 2. where `asksBytes(path)`, reads the file's first `HEAD_BYTES` bytes and
 *    takes `tell(path, head)` where that is not `null`;
 * 3. where the format it has is given text and the file cannot be read as
 *    text (it is not text, or is too large to be), reads the head then, and
 *    takes `tell(path, head)`. Where that is `null` the refusal stands.
 *
 * So a file that is text costs no read but its own: a format of text has no
 * `knows`, and the read as text is what says a file is not one. Step 2 is for
 * the endings no read as text would settle.
 */
export interface FormatRegistry {
  /**
   * The first registered format whose `opens` has the path's extension, or
   * `null`. It never reads a file and never answers by `mayOpen`.
   */
  find(path: string): FormatDescriptor | null;
  /**
   * Whether a host reads the file's first bytes before it opens `path`: true
   * where what would open it by its ending (`find`, else `fallback`) is not
   * given text, or is nothing, and a format's `knows` could say otherwise.
   * That is another format's `mayOpen` holding the ending, where `find` has a
   * format; any format's `knows`, where it has none. False wherever the file
   * would be read as text: that read settles it (the rule's step 3).
   */
  asksBytes(path: string): boolean;
  /**
   * The format a file's first bytes say, or `null` for none: the first format
   * registered whose `mayOpen` or `opens` has the path's extension and whose
   * `knows` answers yes; failing that, the first of any whose `knows` does.
   * A `knows` that throws is read as no.
   */
  tell(path: string, head: Uint8Array): FormatDescriptor | null;
  /** What opens a text file nothing matched. */
  readonly fallback: FormatDescriptor | null;
  readonly formats: readonly FormatDescriptor[];
}

/**
 * What a format's `preview` or `editor` is given: the editor entry's `needs`
 * where it has one, the descriptor's otherwise. A preview is given what the
 * descriptor needs, whatever its entry says.
 */
export function needsOf(format: FormatDescriptor, role: 'preview' | 'editor'): 'text' | 'url' {
  return (role === 'editor' ? format.editor?.needs : undefined) ?? format.needs;
}

/** The last segment of a path: `docs/notes.md` → `notes.md`. */
export function fileNameOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/**
 * A path's extension as the registry matches it: from the last dot of its file
 * name, lower case, with the dot (`types.D.TS` → `.ts`), or `''` when the name has
 * no dot. A leading dot counts, so `.md` is `.md`, as Context Manager classes it.
 */
export function extensionOf(path: string): string {
  const name = fileNameOf(path);
  const dot = name.lastIndexOf('.');
  return dot === -1 ? '' : name.slice(dot).toLowerCase();
}

const EXTENSION = /^\.[^./]+$/;

/**
 * A registry over `formats`, in order: where two open the same extension, the
 * first registered wins. It holds no host policy (no size limits, no "is it
 * text"): `find` never reads a file, and a host that finds nothing decides for
 * itself whether to use `fallback`. `tell` reads no file either: the host
 * gives it the bytes. Throws if two formats share an `id`, if an `opens` or
 * `mayOpen` entry is not a lower-case extension with one dot, or if a format
 * has a `mayOpen` with no `knows` or with an ending of its own `opens`.
 */
export function createFormatRegistry(
  formats: readonly FormatDescriptor[],
  options: { fallback?: FormatDescriptor } = {}
): FormatRegistry {
  const ordered = Object.freeze([...formats]);
  const byExtension = new Map<string, FormatDescriptor>();
  const ids = new Set<string>();
  for (const format of ordered) {
    if (ids.has(format.id)) throw new TypeError(`format "${format.id}" is registered twice`);
    ids.add(format.id);
    for (const extension of format.opens) {
      if (!EXTENSION.test(extension) || extension !== extension.toLowerCase()) {
        throw new TypeError(
          `format "${format.id}" opens "${extension}": expected a lower-case extension with its dot, such as ".md"`
        );
      }
      if (!byExtension.has(extension)) byExtension.set(extension, format);
    }
    for (const extension of format.mayOpen ?? []) {
      if (!EXTENSION.test(extension) || extension !== extension.toLowerCase()) {
        throw new TypeError(
          `format "${format.id}" may open "${extension}": expected a lower-case extension with its dot, such as ".ts"`
        );
      }
      if (format.opens.includes(extension)) {
        throw new TypeError(
          `format "${format.id}" has "${extension}" in both \`opens\` and \`mayOpen\``
        );
      }
      if (!format.knows) {
        throw new TypeError(
          `format "${format.id}" has \`mayOpen\` and no \`knows\`: it could never open "${extension}"`
        );
      }
    }
  }
  const fallback = options.fallback ?? null;
  const knowing = ordered.filter((format) => format.knows !== undefined);
  const find = (path: string): FormatDescriptor | null =>
    byExtension.get(extensionOf(path)) ?? null;
  return {
    find,
    asksBytes(path) {
      const found = find(path);
      const opener = found ?? fallback;
      // Read as text: a file that is not text is refused, and told then.
      if (opener?.needs === 'text') return false;
      if (found === null) return knowing.length > 0;
      const extension = extensionOf(path);
      return knowing.some((format) => format !== found && format.mayOpen?.includes(extension));
    },
    tell(path, head) {
      const extension = extensionOf(path);
      const says = (format: FormatDescriptor): boolean => {
        try {
          return format.knows?.(head) === true;
        } catch {
          return false;
        }
      };
      const answers = knowing.filter(says);
      return (
        answers.find(
          (format) => format.mayOpen?.includes(extension) || format.opens.includes(extension)
        ) ??
        answers[0] ??
        null
      );
    },
    fallback,
    formats: ordered,
  };
}
