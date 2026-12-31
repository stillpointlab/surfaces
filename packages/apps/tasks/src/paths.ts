/**
 * Naming rules and creation defaults for a task project started from nothing
 * (spec tasks_create). Shared because three layers must agree on them byte
 * for byte: the create-tasks Zod body, the service that seeds `tasks.yaml`,
 * and the dialog that mirrors both client-side. The folder rules are
 * `manifestFolder.utils.ts` — one grammar for "a folder a manifest may be
 * created in", whatever the app.
 */

/** Create defaults into a folder; the dialog encourages keeping it. */
export { TASKS_DEFAULT_FOLDER } from './defaultFolder.js';

/**
 * Manifest slug rule (columns, kinds — `manifest.ts`'s `SLUG_PATTERN`,
 * re-stated here for the layers that cannot import a server service). Ids
 * are permanent once created (ADR-0028 decision 5): labels rename freely,
 * ids never change through app surfaces.
 */
export const TASKS_SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;

export const TASKS_ID_MAX_LENGTH = 40;

/** The longest board name the settings dialog sets. */
export const TASKS_TITLE_MAX_LENGTH = 80;

/**
 * A label as a manifest slug: lowercase alphanumeric runs joined by `-`,
 * capped to the id length. Empty when the label has nothing to work with —
 * the dialog leaves the id field for the user to fill instead of inventing.
 */
export function slugifyTaskId(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, TASKS_ID_MAX_LENGTH)
    .replace(/-+$/, '');
}

function manifestFolderOf(manifestPath: string): string {
  const cut = manifestPath.lastIndexOf('/');
  return cut === -1 ? '' : manifestPath.slice(0, cut);
}

/**
 * Why a path declared in a tasks structural file (`tasks.yaml`, `order.yaml`)
 * is not a clean path inside the manifest's folder, or `null` when it is.
 * Rejects absolute paths, backslashes, empty segments, and `.` / `..` segments
 * so a declared path can never leave the manifest's folder.
 */
export function tasksRelativePathProblem(path: string): string | null {
  if (path === '') return 'must not be empty';
  if (path.startsWith('/')) return 'must be relative to the manifest folder (no leading "/")';
  if (path.includes('\\')) return 'must use "/" separators';
  if (path.includes('\0')) return 'must not contain NUL bytes';
  for (const segment of path.split('/')) {
    if (segment === '') return 'must not contain empty path segments or a trailing "/"';
    if (segment === '.' || segment === '..') {
      return 'must stay inside the manifest folder (no "." or ".." segments)';
    }
  }
  return null;
}

/**
 * Resolve a manifest-relative path (from `tasks.yaml` or `order.yaml`) against
 * `manifestPath` into a host/served path. Returns `null` when `relativePath` is
 * not a valid path inside the manifest's folder.
 */
export function resolveTasksPath(manifestPath: string, relativePath: string): string | null {
  if (tasksRelativePathProblem(relativePath) !== null) return null;
  const folder = manifestFolderOf(manifestPath);
  return folder === '' ? relativePath : `${folder}/${relativePath}`;
}

/**
 * Express a host/served path relative to `manifestPath`'s folder, for writing
 * into structural app files (`order.yaml`). Returns `null` when `servedPath`
 * lies outside the manifest's folder.
 */
export function toTasksRelativePath(manifestPath: string, servedPath: string): string | null {
  const folder = manifestFolderOf(manifestPath);
  const relative =
    folder === ''
      ? servedPath
      : servedPath.startsWith(`${folder}/`)
        ? servedPath.slice(folder.length + 1)
        : null;
  if (relative === null || tasksRelativePathProblem(relative) !== null) return null;
  return relative;
}
