/**
 * Naming rules, relative-path checks, and structural path constants for
 * `@stillpointlab/songs-app`. Zero runtime dependencies beyond `defaultFolder.ts`
 * so `./paths` stays tiny and zod-free for client elements.
 */
export { SONGS_DEFAULT_FOLDER, SONGS_MANIFEST_FILENAME } from './defaultFolder.js';

/** Structural subdirectory holding library YAML files. */
export const SONGS_LIBRARY_DIR = 'library';
/** Relative path to the chord voicings library file. */
export const SONGS_CHORDS_RELPATH = 'library/chords.yaml';
/** Relative path to the unified scales/arpeggios/cells library file. */
export const SONGS_NOTE_SETS_RELPATH = 'library/note-sets.yaml';
/** Relative path to the turnaround/cadence licks library file. */
export const SONGS_LICKS_RELPATH = 'library/licks.yaml';
/** Structural subdirectory holding one `<slug>.yaml` file per song. */
export const SONGS_SONGS_DIR = 'songs';
/** Relative path to the append-only practice session log. */
export const SONGS_LOG_RELPATH = 'log/sessions.jsonl';
/** Default relative directory for local lead-sheet PDFs. */
export const SONGS_DEFAULT_PDF_DIR = 'pdfs';

/** Durable id pattern for capability groups/items, categories, voicings, note-sets, licks. */
export const SONGS_ID_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;
export const SONGS_ID_MAX_LENGTH = 100;
export const SONGS_TITLE_MAX_LENGTH = 160;
export const SONGS_SLUG_MAX_LENGTH = 80;
export const SONGS_PATH_MAX_LENGTH = 500;

/**
 * Check that a structural path is relative to `dirname(manifestPath)` with no
 * leading `/`, no backslashes, no empty segments, and no `.` or `..` segments.
 */
export function isSafeRelativePath(path: string): boolean {
  if (path.length === 0 || path.length > SONGS_PATH_MAX_LENGTH) return false;
  if (path.startsWith('/') || path.endsWith('/') || path.includes('\\')) return false;
  if (/^[A-Za-z]:/.test(path)) return false;
  const segments = path.split('/');
  return segments.every(
    (segment) =>
      segment.length > 0 && segment !== '.' && segment !== '..' && !segment.includes('\0')
  );
}

/**
 * Slugify a display title into a clean filename-safe slug (lowercase ASCII
 * alphanumerics joined by `-`, capped at `SONGS_SLUG_MAX_LENGTH`). Returns `''`
 * for degenerate titles with no letters or numbers.
 */
export function slugifySongsName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SONGS_SLUG_MAX_LENGTH)
    .replace(/-+$/, '');
}

/** Directory containing `manifestPath`, or `''` when the manifest sits at root. */
export function songsSpacePathOf(manifestPath: string): string {
  const cut = manifestPath.lastIndexOf('/');
  return cut === -1 ? '' : manifestPath.slice(0, cut);
}

/** Join a relative path inside a `songs` space to its `spacePath`. */
export function joinSongsPath(spacePath: string, relPath: string): string {
  return spacePath === '' ? relPath : `${spacePath}/${relPath}`;
}

/** Relative path of a song file inside a space (`songs/<slug>.yaml`). */
export function songRelPath(slug: string): string {
  return `${SONGS_SONGS_DIR}/${slug}.yaml`;
}
