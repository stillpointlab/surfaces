// The host contract: what a host's storage answers, and what its server sends a
// page; and the one runner that runs an app over that storage, with a port in
// memory to run it on. DOM-free and Node-free: the local host implements the
// port over a folder (`packages/hosts/local`), the harness runs the runner over
// the memory port, and a page reads the types without either.
//
// A light entry (`@stillpointlab/common-format/host`).

import type { AppFileChange, FileChange, FolderNode, Result } from '../app';

export { createMemoryPort, MEMORY_MAX_TEXT_BYTES } from './memory-port';
export type { MemoryPort, MemoryPortOptions } from './memory-port';
export { createInstance, hostRefusalClass, loadInstance, projectView, runOp } from './runner';
export type { LoadedInstance, RunnerHost, RunnerRefusalCode } from './runner';

/** How a file differs from the last commit. */
export type FileStatus = AppFileChange['status'];

/**
 * A change a host writes. `base` is the version the writer read; absent means
 * "do not check". A `move` without `content` keeps the file's bytes, which is how
 * a file that is not text (an image) is renamed.
 *
 * A `write` or a `create` carries the file's text as `content`, or its bytes as
 * `bytes`: exactly one of the two (`HOST_BAD_REQUEST` otherwise). A string in
 * `content` is always written as that text, base64 or not.
 *
 * There are two kinds of version, both opaque strings: the one `get` answers
 * for a text, and the one `put` answers for a bytes change (which a host may
 * also give another way: the local host's raw route sends it as the `ETag`). A
 * `base` may be either kind on any change, and the port checks it as the kind
 * it is, so a `delete` or a `move` of a picture can name the version its reader
 * holds. No method reads bytes: a bytes read is the host's URL for the file.
 */
export type PortChange =
  | (FileChange & { base?: string; bytes?: undefined })
  | BytesChange
  | {
      kind: 'move';
      from: string;
      path: string;
      content?: undefined;
      bytes?: undefined;
      base?: string;
    }
  | { kind: 'delete'; path: string; content?: undefined; bytes?: undefined; base?: string };

/** A `write` or a `create` of a file's bytes: a picture, a recording, any file that is not text. */
export type BytesChange =
  | { kind: 'write'; path: string; bytes: Blob; content?: undefined; base?: string }
  | { kind: 'create'; path: string; bytes: Blob; content?: undefined; base?: string };

export interface StoragePort {
  /** Every file and folder under the root, by path. */
  list(): Promise<FolderNode[]>;
  /**
   * A text file's content, with an opaque version of it. A file written as
   * bytes whose bytes are text is read as any text file is.
   */
  get(path: string): Promise<Result<{ text: string; version: string }>>;
  /**
   * Write all the changes or none, text and bytes alike. Answers the new
   * version of each path written: for a bytes change, a version of the bytes
   * kind.
   */
  put(changes: readonly PortChange[]): Promise<Result<{ versions: Record<string, string> }>>;
  /**
   * What differs from the last commit, by path, deleted files included. Empty
   * when the folder is not a repository.
   */
  status(): Promise<Record<string, FileStatus>>;
}

/**
 * The codes a port refuses with. A host may add its own beside them.
 *
 * Two are a path's own. `HOST_PATH_OUTSIDE_ROOT` is a path that would leave the
 * served folder: an absolute one, one that climbs with `..`, one a link leads
 * out. `HOST_PATH_INVALID` is a path that stays inside and is not one a port
 * takes: an empty or `.` name, a backslash, a NUL, git's own folder.
 */
export type HostRefusalCode =
  | 'HOST_FILE_NOT_FOUND'
  | 'HOST_PATH_EXISTS'
  | 'HOST_FILE_CHANGED'
  | 'HOST_NOT_TEXT'
  | 'HOST_FILE_TOO_LARGE'
  | 'HOST_PATH_OUTSIDE_ROOT'
  | 'HOST_PATH_INVALID';

/**
 * What a host's event stream sends: file contents changed, the set of paths did,
 * or what git reports may have (a commit, a stage, a switch: `HEAD` or the index
 * moved), so the statuses are stale.
 */
export type HostEvent =
  { type: 'changed'; paths: string[] } | { type: 'listed' } | { type: 'status' };

/**
 * Whether a host's folder is under git, decided once when it starts:
 * `repository` (git runs and the folder is in a work tree), `no-repository` (it
 * is not, whether or not git runs), or `no-git` (git cannot be run, and the
 * folder looks like a repository).
 */
export type GitState = 'repository' | 'no-repository' | 'no-git';

/** A host's git: its state, and the current branch (`null` when detached, or outside `repository`). */
export interface HostGit {
  state: GitState;
  branch: string | null;
}

/**
 * One file that differs from the last commit, deleted files included. A moved
 * file carries the path it had (`from`), so a commit can name both. The app
 * contract's `AppFileChange`: what a host reports is what a module reads.
 */
export type HostChange = AppFileChange;

/**
 * A commit of chosen files. `paths` are relative to the host's root; naming
 * either path of a moved file commits the move, both halves. `message` is the
 * whole message (a summary line, then a blank line and a body if there is one).
 * With `branch`, the commit goes on a new branch of that name, started from the
 * current commit; without it, on the current branch. With `onBranch`, the branch
 * the person was shown (`null`: not on a branch), the commit is refused when git
 * is no longer there.
 */
export interface HostCommitRequest {
  paths: string[];
  message: string;
  branch?: string;
  onBranch?: string | null;
}

/** A commit made: its id, the short form git chose for it, and the branch it is on. */
export interface HostCommit {
  commit: string;
  short: string;
  branch: string;
}

/** A host's listing as its server answers it: cut, and saying so, past its limit. */
export interface HostListing {
  nodes: FolderNode[];
  truncated: boolean;
}

/** What a host serves: the folder's own name, and an id to key stored state by. */
export interface HostRoot {
  name: string;
  id: string;
}
