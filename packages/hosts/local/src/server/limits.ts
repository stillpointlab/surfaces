// The local host's limits, each one constant (drafts, per the host-server spec).

/** `get` refuses a file over this many bytes with `HOST_FILE_TOO_LARGE`. */
export const MAX_TEXT_BYTES = 2 * 1024 * 1024;

/** `GET /api/list` cuts the list past this many nodes, and says so. */
export const LIST_LIMIT = 20_000;

/**
 * The walk (a folder git does not list) stops after this many files, so serving a
 * very large folder (a home directory) does not read all of it. Past
 * `LIST_LIMIT` the route cuts the list anyway.
 */
export const WALK_LIMIT = 100_000;

/** `PUT /api/files` refuses a body over this many bytes. */
export const MAX_BODY_BYTES = 64 * 1024 * 1024;

/**
 * `PUT /api/raw/<path>` refuses a file's bytes over this many: from the length
 * a request declares, before a byte is read, and as the bytes arrive when it
 * declares none. The page's client reads it too, and refuses a larger file
 * with no request.
 */
export const MAX_BYTES_BODY = 2 * 1024 * 1024 * 1024;

/**
 * `PUT /api/raw/<path>` refuses a body that has sent nothing for this long, as
 * one that stopped before it was whole, and removes what arrived of it: a
 * browser whose file shrank while it was sent may stop sending without ending
 * the request.
 */
export const BODY_IDLE_MS = 30_000;

/** The watcher joins events this close together into one burst... */
export const BURST_MS = 100;
/** ...and sends a burst that keeps going at least this often. */
export const BURST_MAX_MS = 1000;
/**
 * How long after its watches change the watcher looks for what they missed, on
 * macOS. A new watch there was measured deaf for up to 14 ms on a busy machine.
 */
export const RECHECK_MS = 300;

/** How long one `git` command may run. */
export const GIT_TIMEOUT_MS = 10_000;

/**
 * How long a commit (and the switch to a new branch) may run, hooks and signing
 * included, before it is stopped. Longer than `GIT_TIMEOUT_MS`, since a hook may
 * lint or test; short enough that a hook waiting for input does not hold the
 * host's writes for long.
 */
export const COMMIT_TIMEOUT_MS = 60_000;

/**
 * At most this many one-time codes wait unspent; a new one past it drops the
 * oldest. Each is one press of Enter in the terminal.
 */
export const MAX_UNSPENT_CODES = 10;

/** The journal keeps at most this many steps; past it, the oldest are dropped. */
export const JOURNAL_MAX_STEPS = 1000;

/**
 * The journal keeps at most this much content, as UTF-8, across its steps; past
 * it, the oldest are dropped. One step over it is not kept at all.
 */
export const JOURNAL_MAX_BYTES = 256 * 1024 * 1024;

/**
 * The journal keeps at most this much in files kept by link (a deleted picture,
 * a created film), counted as their sizes and apart from the text; past it, the
 * oldest steps are dropped and their files let go. One step over it is not
 * kept at all.
 */
export const JOURNAL_MAX_KEPT_BYTES = 2 * 1024 * 1024 * 1024;
