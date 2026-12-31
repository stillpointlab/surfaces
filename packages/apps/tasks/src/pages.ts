/**
 * The tasks app's pages (the app contract's `AppPage`), under the app's base:
 *
 *   ''                           the landing: the `current:` pointer's stage, else the
 *                                highest; `?path=` is a link to a board outside the
 *                                stage/phase convention (old `?path=` phase links
 *                                redirect permanently to `/stage/:stage?phase=:phase`)
 *   /stage/:stage                one stage's phases as rows (optional `?phase=<N>` filter)
 *   /stage/:stage/phase/:phase   permanent redirect to `/stage/:stage?phase=:phase`
 *   /backlog                     the global unassigned backlog pool (`{ type: 'pool' }`)
 *
 * Each page projects the nav first: the tab strip renders from it beside the
 * board (as `extras.nav`, with the page's selection), and the landing chooses
 * from it. Where a host threw a not-found error (no nav to project) or answered
 * 400 (a parameter its schema refused), a page here answers `{ notFound: true }`.
 * A redirect is joined as text, `base` then a sub-path then a query, so a base
 * that is a fragment keeps it.
 */
import { resolveDefaultBoard } from './nav.js';

import type { TasksNavProjection } from './projection.js';
import type { SharedTaskBoardState, SharedTasksManifest, SharedTaskStageState } from './types.js';
import type { AppPage, AppPageInput, AppPageResolution } from '@stillpointlab/common-format/app';

/** The longest board path a landing's `?path=` takes. */
export const TASKS_PAGE_PATH_MAX_LENGTH = 1024;

/** The strip's selection: the tab and phase a page shows, the backlog, or a board outside the convention. */
export interface TasksNavCurrent {
  stage: number | null;
  phase: number | null;
  other: boolean;
  backlog?: boolean;
  boardPath: string;
}

/** What a page embeds beside the state: the strip's state, the folder boards go in, and any stage phase filter or open card. */
export type TasksPageExtras = {
  nav: TasksNavProjection & { current: TasksNavCurrent };
  /** The manifest's folder (`''` at the root), which the empty state names. */
  docsRoot: string;
  /** Optional phase filter from `?phase=<N>` on `/stage/:stage` (`null` when absent or invalid). */
  phaseFilter?: number | null;
  /** Optional open card repo path from `?card=<relPath>` (`null` when absent or invalid). */
  openCardPath?: string | null;
};

/** A positive whole number as a URL writes it: digits alone, with no leading zero. */
const PAGE_NUMBER = /^[1-9]\d*$/;

/**
 * A stage or phase number in a page's URL, or `null` when the segment is not a
 * positive whole number written in digits alone: `3x`, `1.5`, `03` and `0` are
 * all not found.
 */
export function tasksPageNumber(param: string | undefined): number | null {
  if (param === undefined || !PAGE_NUMBER.test(param)) return null;
  const value = Number(param);
  return Number.isSafeInteger(value) ? value : null;
}

/**
 * A card repo path from `?card=<relPath>`, or `null` when absent, empty, over
 * the path length limit, or containing unsafe path segments.
 */
export function tasksPageCardPath(param: string | undefined): string | null {
  if (param === undefined || param.trim() === '' || param.length > TASKS_PAGE_PATH_MAX_LENGTH) {
    return null;
  }
  if (param.includes('\0') || param.includes('\\') || param.startsWith('/')) return null;
  if (param.split('/').some((segment) => segment === '' || segment === '.' || segment === '..')) {
    return null;
  }
  return param;
}

function appendCardQuery(href: string, cardPath: string | null): string {
  if (cardPath === null) return href;
  return `${href}${href.includes('?') ? '&' : '?'}card=${encodeURIComponent(cardPath)}`;
}

const NOT_FOUND = { notFound: true } as const;

/** The instance's nav, or `null` when it has none (its manifest is gone or broken). */
async function navOf(input: AppPageInput): Promise<TasksNavProjection | null> {
  return (await input.project({ type: 'nav' })) as TasksNavProjection | null;
}

function docsRootOf(manifestPath: string): string {
  return manifestPath.includes('/') ? manifestPath.slice(0, manifestPath.lastIndexOf('/')) : '';
}

function extrasOf(
  input: AppPageInput,
  nav: TasksNavProjection,
  current: TasksNavCurrent
): TasksPageExtras {
  return { nav: { ...nav, current }, docsRoot: docsRootOf(input.manifestPath) };
}

/**
 * The document title: a board's label, a stage's number or Backlog, then the
 * name in the manifest, else the app's, which is all there is for the empty state.
 */
function title(state: object | null): string {
  if (!state) return 'Tasks';
  const app = (state as { label?: string }).label ?? 'Tasks';
  if ('phases' in state) return `Stage ${(state as SharedTaskStageState).stage} — ${app}`;
  if ('board' in state) return `${(state as SharedTaskBoardState).board.label} — ${app}`;
  if ('pool' in state) return `Backlog — ${app}`;
  return app;
}

async function resolveLanding(input: AppPageInput): Promise<AppPageResolution> {
  const legacyPath = input.query.path;
  if (legacyPath !== undefined && legacyPath.length > TASKS_PAGE_PATH_MAX_LENGTH) return NOT_FOUND;
  const openCardPath = tasksPageCardPath(input.query.card);
  const nav = await navOf(input);
  if (!nav) return NOT_FOUND;
  if (legacyPath !== undefined) {
    // An old link to a phase's board goes to the stage filtered to that phase,
    // for good; a board outside the stage/phase convention has no page of its
    // own, and shows here under the strip's "Boards".
    for (const stage of nav.nav.stages) {
      const phase = stage.phases.find((candidate) => candidate.path === legacyPath);
      if (phase) {
        return {
          redirect: appendCardQuery(
            `${input.base}/stage/${stage.stage}?phase=${phase.phase}`,
            openCardPath
          ),
          permanent: true,
        };
      }
    }
    return {
      view: { type: 'board', path: legacyPath },
      extras: {
        ...extrasOf(input, nav, {
          stage: null,
          phase: null,
          other: true,
          boardPath: legacyPath,
        }),
        openCardPath,
      },
    };
  }
  // The pointer is all of the manifest the landing reads, and the nav carries it.
  const landing = resolveDefaultBoard(nav.nav, {
    current: nav.currentPointer ?? undefined,
  } as SharedTasksManifest);
  if (landing === null) {
    // Not reached while a bare manifest still gets an empty stage1/phase1:
    // kept so that a change there shows the empty state instead of not
    // found. With no phase there, the strip must not offer to close one.
    const bare = { ...nav, currentPointer: null, currentPointerPath: null };
    return {
      view: null,
      extras: extrasOf(input, bare, { stage: null, phase: null, other: false, boardPath: '' }),
    };
  }
  return landing.kind === 'phase'
    ? { redirect: appendCardQuery(`${input.base}/stage/${landing.stage}`, openCardPath) }
    : {
        redirect: appendCardQuery(
          `${input.base}?path=${encodeURIComponent(landing.path)}`,
          openCardPath
        ),
      };
}

export const tasksPages: readonly AppPage[] = [
  {
    path: '',
    resolve: resolveLanding,
    title,
    emptyWhenMissing: false,
  },
  {
    // A stage the nav does not have, or with no phases, projects nothing: the
    // host answers not found.
    path: '/stage/:stage',
    resolve: async (input) => {
      const stage = tasksPageNumber(input.params.stage);
      if (stage === null) return NOT_FOUND;
      const nav = await navOf(input);
      if (!nav) return NOT_FOUND;
      const phaseFilter = tasksPageNumber(input.query.phase);
      const openCardPath = tasksPageCardPath(input.query.card);
      return {
        view: { type: 'stage', stage },
        extras: {
          ...extrasOf(input, nav, { stage, phase: phaseFilter, other: false, boardPath: '' }),
          phaseFilter,
          openCardPath,
        },
      };
    },
    title,
    emptyWhenMissing: false,
  },
  {
    path: '/stage/:stage/phase/:phase',
    resolve: async (input) => {
      const stage = tasksPageNumber(input.params.stage);
      const phase = tasksPageNumber(input.params.phase);
      if (stage === null || phase === null) return NOT_FOUND;
      const nav = await navOf(input);
      if (!nav) return NOT_FOUND;
      const openCardPath = tasksPageCardPath(input.query.card);
      return {
        redirect: appendCardQuery(`${input.base}/stage/${stage}?phase=${phase}`, openCardPath),
        permanent: true,
      };
    },
    title,
    emptyWhenMissing: false,
  },
  {
    path: '/backlog',
    resolve: async (input) => {
      const nav = await navOf(input);
      if (!nav) return NOT_FOUND;
      const openCardPath = tasksPageCardPath(input.query.card);
      return {
        view: { type: 'pool' },
        extras: {
          ...extrasOf(input, nav, {
            stage: null,
            phase: null,
            other: false,
            backlog: true,
            boardPath: '',
          }),
          openCardPath,
        },
      };
    },
    title,
    emptyWhenMissing: false,
  },
];
