// The ops the task board and the tab strip ask their host for, by type: what an
// element sends and what it expects back. DOM-free, so the app module and a
// host's server can name them; the elements re-export them.
import type { StageDocuments } from './stageDocuments.js';
import type {
  SharedTaskCard,
  SharedTaskManifestEditOp,
  SharedTaskPoolState,
  SharedTasksManifest,
  SharedTaskStageState,
} from './types.js';

/**
 * The ops the board asks its host for (ADR-0037): each names the card by its
 * repo path, never by a host id, and each reply is what the host's endpoint
 * answers. A failure carries the endpoint's error code and message.
 */
export type TaskBoardOps = {
  move: { op: { path: string; column: string | null }; reply: { card: SharedTaskCard } };
  'move-file': {
    op: { path: string; target: { pool: true } | { boardPath: string; column: string } };
    reply: { card: SharedTaskCard };
  };
  'reorder-pool': { op: { paths: string[] }; reply: { pool: SharedTaskPoolState } };
  resolve: {
    op: { path: string; mode: 'take-latest' | 'rebase-metadata' };
    reply: { card: SharedTaskCard };
  };
  /** Resolve a diverged open-PR card conflict by taking the PR head or forward-committing local bytes. */
  'resolve-pr-conflict': {
    op: {
      path: string;
      prNumber: number;
      resolution: 'take-pr' | 'take-mine';
      message?: string;
    };
    reply: { card: SharedTaskCard; commitSha?: string };
  };
  /** `from`: the path the card's last move took it from, which a host may not know. */
  'scan-references': { op: { path: string; from?: string }; reply: { references: string[] } };
  'fix-references': {
    op: { path: string; from?: string; referencingPaths: string[] };
    reply: { fixed: number };
  };
  'read-file': { op: { path: string }; reply: { content: string } };
  /** Read a task card's editable Markdown and optional synced upstream/base Markdown for diffing. */
  'read-card-file': {
    op: { path: string };
    reply: { content: string; baseContent?: string | null };
  };
  /** Write a task card's full Markdown (frontmatter + body) and return the re-projected card. */
  'write-card-file': {
    op: { path: string; content: string };
    reply: { card: SharedTaskCard };
  };
  'refresh-stage': { op: { stage: number }; reply: { stage: SharedTaskStageState } };
  /** One settings change: a column or kind added, changed or removed, or a picker set. */
  'edit-manifest': {
    op: { edit: SharedTaskManifestEditOp };
    reply: { manifest: SharedTasksManifest; warnings: string[] };
  };
  /**
   * A new card of a creatable kind on a board (or the pool), named from its title or,
   * without one, from the first line of its Markdown body. One of the two is needed.
   */
  'create-card': {
    op: { boardPath: string; title?: string; body?: string; kind: string };
    reply: { card: SharedTaskCard };
  };
  /** A card's frontmatter title, or `null` to remove it. */
  'set-title': { op: { path: string; title: string | null }; reply: object };
  /** A card's tags, from the registry. */
  'set-tags': { op: { path: string; tags: string[] }; reply: object };
  /** A tag added to the registry in `tasks.yaml`; the reply is the registry after it. */
  'add-tag': { op: { tag: string }; reply: { tags: string[] } };
};

/** A card the close dialog offers: an unfinished card of the pointer phase. */
export interface TasksNavCloseCandidate {
  path: string;
  title: string;
  column: string | null;
}

/** The ops the strip asks its host for. */
export type TasksNavOps = {
  /** The next phase of a stage, or the next stage at phase 1. */
  'create-stage-phase': {
    op: { kind: 'phase' | 'stage'; stage?: number };
    reply: { stage: number; phase: number };
  };
  /** Point `tasks.yaml`'s `current:` at a phase. */
  'set-current': { op: { stage: number; phase: number }; reply: object };
  /**
   * Every card on a phase's board, for the close dialog to offer, and the documents of
   * its stage for the dialog to link to, when the manifest declares kinds for them.
   */
  'close-candidates': {
    op: { path: string };
    reply: { cards: TasksNavCloseCandidate[]; documents?: StageDocuments[] };
  };
  /** Close the pointer phase or stage, bringing the named cards along. */
  close: {
    op: { kind: 'phase' | 'stage'; paths: string[] };
    reply: { target: { stage: number; phase: number }; moved: number; created?: boolean };
  };
};

/**
 * The two element ops that only read a view. `<spl-tasks-app>` answers them
 * itself through `project`, so they are neither the core's nor a host's. A host
 * that mounts the bare board and strip answers them as it answers its own.
 */
export const TASKS_SHELL_OPS = [
  'refresh-stage',
  'close-candidates',
] as const satisfies readonly (keyof (TaskBoardOps & TasksNavOps))[];
