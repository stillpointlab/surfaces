import { matchAppPage } from '@stillpointlab/common-format/app';
import { beforeEach, describe, expect, it } from 'vitest';

import { tasksPageCardPath, tasksPageNumber, tasksPages } from './pages.js';

import type { TasksNavProjection } from './projection.js';
import type { AppPageResolution } from '@stillpointlab/common-format/app';

// What each page resolves, over a nav the test hands it as a host's
// projection would. The cases are Context Manager's at 8fa439ba (its tasks
// web route tests and its pages test), with not found where it answered 404
// or 400, and every redirect over a path base and a fragment base.

const MANIFEST = 'docs/tasks/tasks.yaml';
const BASES = ['/apps/x', `#/app/${MANIFEST}`];

let nav: TasksNavProjection | null;
let asked: object[];

beforeEach(() => {
  nav = {
    nav: {
      stages: [
        { stage: 3, phases: [{ phase: 6, path: 'docs/tasks/stage3/phase6', label: 'Phase 6' }] },
      ],
      other: [],
    },
    currentPointer: null,
    currentPointerPath: null,
    doneColumn: 'done',
  };
  asked = [];
});

/** What the page at `subPath` answers over `base`. */
async function resolve(
  subPath: string,
  options: { query?: Record<string, string>; base?: string; manifestPath?: string } = {}
): Promise<AppPageResolution | null> {
  const match = matchAppPage(tasksPages, subPath);
  if (!match) return null;
  return match.page.resolve({
    params: match.params,
    query: options.query ?? {},
    base: options.base ?? BASES[0],
    manifestPath: options.manifestPath ?? MANIFEST,
    project: async (view) => {
      asked.push(view);
      return view.type === 'nav' ? nav : null;
    },
  });
}

describe('tasksPages: the landing', () => {
  it.each(BASES)('redirects to the highest stage over %s', async (base) => {
    expect(await resolve('', { base })).toEqual({ redirect: `${base}/stage/3` });
    expect(asked).toEqual([{ type: 'nav' }]);
  });

  it('lands on the pointer’s stage when the nav has it', async () => {
    nav!.nav.stages.unshift({
      stage: 2,
      phases: [{ phase: 5, path: 'docs/tasks/stage2/phase5', label: 'Phase 5' }],
    });
    nav = { ...nav!, currentPointer: { stage: 2, phase: 5 } };
    expect(await resolve('')).toEqual({ redirect: '/apps/x/stage/2' });
    nav = { ...nav, currentPointer: { stage: 9, phase: 9 } };
    expect(await resolve('')).toEqual({ redirect: '/apps/x/stage/3' });
  });

  it.each(BASES)('redirects an old ?path= link to a phase for good, over %s', async (base) => {
    expect(await resolve('', { base, query: { path: 'docs/tasks/stage3/phase6' } })).toEqual({
      redirect: `${base}/stage/3?phase=6`,
      permanent: true,
    });
  });

  it('shows a board outside the convention at ?path=, under the strip’s “Boards”', async () => {
    expect(await resolve('', { query: { path: 'docs/tasks/roadmap' } })).toEqual({
      view: { type: 'board', path: 'docs/tasks/roadmap' },
      extras: {
        nav: {
          ...nav,
          current: { stage: null, phase: null, other: true, boardPath: 'docs/tasks/roadmap' },
        },
        docsRoot: 'docs/tasks',
        openCardPath: null,
      },
    });
  });

  it.each(BASES)(
    'redirects to the first board outside the convention when there is no phase, over %s',
    async (base) => {
      nav = { ...nav!, nav: { stages: [], other: [{ path: 'docs/tasks/a b', label: 'a b' }] } };
      expect(await resolve('', { base })).toEqual({
        redirect: `${base}?path=${encodeURIComponent('docs/tasks/a b')}`,
      });
    }
  );

  it('shows the empty state, offering no close, when there is no board at all', async () => {
    nav = {
      nav: { stages: [], other: [] },
      currentPointer: { stage: 1, phase: 1 },
      currentPointerPath: null,
      doneColumn: 'done',
    };
    expect(await resolve('')).toEqual({
      view: null,
      extras: {
        nav: {
          nav: { stages: [], other: [] },
          currentPointer: null,
          currentPointerPath: null,
          doneColumn: 'done',
          current: { stage: null, phase: null, other: false, boardPath: '' },
        },
        docsRoot: 'docs/tasks',
      },
    });
  });

  it('takes a ?path= of up to 1024 characters, and answers not found past it', async () => {
    const at = 'd'.repeat(1024);
    expect(await resolve('', { query: { path: at } })).toMatchObject({
      view: { type: 'board', path: at },
    });
    asked = [];
    expect(await resolve('', { query: { path: `${at}d` } })).toEqual({ notFound: true });
    expect(asked).toEqual([]);
  });
});

describe('tasksPages: stage, legacy phase redirect, and backlog', () => {
  it.each(BASES)(
    'redirects legacy /stage/:s/phase/:p permanently to ?phase=, over %s',
    async (base) => {
      expect(await resolve('/stage/3/phase/6', { base })).toEqual({
        redirect: `${base}/stage/3?phase=6`,
        permanent: true,
      });
      expect(await resolve('/stage/3/phase/9', { base })).toEqual({
        redirect: `${base}/stage/3?phase=9`,
        permanent: true,
      });
    }
  );

  it('shows a stage’s phases, with the strip on the stage and phaseFilter null by default', async () => {
    expect(await resolve('/stage/3')).toEqual({
      view: { type: 'stage', stage: 3 },
      extras: {
        nav: { ...nav, current: { stage: 3, phase: null, other: false, boardPath: '' } },
        docsRoot: 'docs/tasks',
        phaseFilter: null,
        openCardPath: null,
      },
    });
  });

  it('parses an optional valid ?phase= query on /stage/:stage, and ignores invalid values', async () => {
    expect(await resolve('/stage/3', { query: { phase: '6' } })).toEqual({
      view: { type: 'stage', stage: 3 },
      extras: {
        nav: { ...nav, current: { stage: 3, phase: 6, other: false, boardPath: '' } },
        docsRoot: 'docs/tasks',
        phaseFilter: 6,
        openCardPath: null,
      },
    });
    for (const invalid of ['0', 'abc', '06', '-1', '']) {
      expect(await resolve('/stage/3', { query: { phase: invalid } }), invalid).toEqual({
        view: { type: 'stage', stage: 3 },
        extras: {
          nav: { ...nav, current: { stage: 3, phase: null, other: false, boardPath: '' } },
          docsRoot: 'docs/tasks',
          phaseFilter: null,
          openCardPath: null,
        },
      });
    }
  });

  it('serves /backlog with the pool view and backlog selected in nav', async () => {
    expect(await resolve('/backlog')).toEqual({
      view: { type: 'pool' },
      extras: {
        nav: {
          ...nav,
          current: { stage: null, phase: null, other: false, backlog: true, boardPath: '' },
        },
        docsRoot: 'docs/tasks',
        openCardPath: null,
      },
    });
  });

  it('parses optional ?card=<relPath> on /stage/:stage, /backlog, and ?path=, preserving ?phase= and ignoring unsafe paths', async () => {
    const cardPath = 'docs/tasks/stage3/phase6/specs/editor.md';
    expect(await resolve('/stage/3', { query: { phase: '6', card: cardPath } })).toEqual({
      view: { type: 'stage', stage: 3 },
      extras: {
        nav: { ...nav, current: { stage: 3, phase: 6, other: false, boardPath: '' } },
        docsRoot: 'docs/tasks',
        phaseFilter: 6,
        openCardPath: cardPath,
      },
    });
    expect(
      await resolve('/backlog', { query: { card: 'docs/tasks/unassigned/seeds/idea.md' } })
    ).toEqual({
      view: { type: 'pool' },
      extras: {
        nav: {
          ...nav,
          current: { stage: null, phase: null, other: false, backlog: true, boardPath: '' },
        },
        docsRoot: 'docs/tasks',
        openCardPath: 'docs/tasks/unassigned/seeds/idea.md',
      },
    });
    expect(
      await resolve('', {
        query: { path: 'docs/tasks/roadmap', card: 'docs/tasks/roadmap/specs/x.md' },
      })
    ).toEqual({
      view: { type: 'board', path: 'docs/tasks/roadmap' },
      extras: {
        nav: {
          ...nav,
          current: { stage: null, phase: null, other: true, boardPath: 'docs/tasks/roadmap' },
        },
        docsRoot: 'docs/tasks',
        openCardPath: 'docs/tasks/roadmap/specs/x.md',
      },
    });

    // Preserves ?card= across legacy redirects.
    expect(
      await resolve('/stage/3/phase/6', { base: BASES[0], query: { card: cardPath } })
    ).toEqual({
      redirect: `${BASES[0]}/stage/3?phase=6&card=${encodeURIComponent(cardPath)}`,
      permanent: true,
    });
    expect(
      await resolve('', {
        base: BASES[1],
        query: { path: 'docs/tasks/stage3/phase6', card: cardPath },
      })
    ).toEqual({
      redirect: `${BASES[1]}/stage/3?phase=6&card=${encodeURIComponent(cardPath)}`,
      permanent: true,
    });

    // Rejects unsafe or blank ?card= values cleanly as null.
    for (const invalid of [
      undefined,
      '',
      '   ',
      '/abs/path.md',
      '../escape.md',
      'docs/../escape.md',
      'docs/./dot.md',
      'docs//double.md',
      'docs\\win.md',
      'docs/nul\0.md',
      'a'.repeat(1025),
    ]) {
      expect(tasksPageCardPath(invalid), String(invalid)).toBeNull();
    }
    expect(tasksPageCardPath(cardPath)).toBe(cardPath);
  });

  it('answers not found for a stage or phase that is not a positive number, projecting nothing', async () => {
    for (const path of [
      '/stage/x',
      '/stage/0',
      '/stage/-1',
      '/stage/3x',
      '/stage/3/phase/0',
      '/stage/3/phase/6x',
      '/stage/x/phase/1',
    ]) {
      expect(await resolve(path), path).toEqual({ notFound: true });
    }
    expect(asked).toEqual([]);
  });

  it('reads a number written in digits alone, and nothing else', () => {
    expect(tasksPageNumber('3')).toBe(3);
    expect(tasksPageNumber('12')).toBe(12);
    for (const param of ['3x', 'x3', '1.5', '03', '0', '-1', '+3', ' 3', '3 ', '1e2', '']) {
      expect(tasksPageNumber(param), param).toBeNull();
    }
    expect(tasksPageNumber(undefined)).toBeNull();
    expect(tasksPageNumber('9'.repeat(20))).toBeNull();
  });
});

describe('tasksPages', () => {
  it('answers not found on every page when there is no nav to project', async () => {
    nav = null;
    for (const path of ['', '/stage/3', '/stage/3/phase/6', '/backlog']) {
      expect(await resolve(path), path).toEqual({ notFound: true });
    }
    expect(await resolve('', { query: { path: 'docs/tasks/stage3/phase6' } })).toEqual({
      notFound: true,
    });
  });

  it('serve landing, stage, legacy phase redirect, and backlog sub-paths', () => {
    expect(tasksPages.map((page) => page.path)).toEqual([
      '',
      '/stage/:stage',
      '/stage/:stage/phase/:phase',
      '/backlog',
    ]);
  });

  it('title a board by its label, a stage by its number, backlog as Backlog, and the empty state as Tasks', () => {
    const [landing, stagePage, phasePage, backlogPage] = tasksPages;
    const board = { board: { label: 'Stage 3 — Phase 6' }, cards: [], pool: { cards: [] } };
    const stage = { stage: 3, phases: [], pool: { cards: [] } };
    const pool = {
      pool: { cards: [] },
      columns: [],
      defaultColumn: 'todo',
      kinds: [],
      tags: [],
      housekeeping: [],
    };
    expect(phasePage.title(board)).toBe('Stage 3 — Phase 6 — Tasks');
    expect(stagePage.title(stage)).toBe('Stage 3 — Tasks');
    expect(backlogPage.title(pool)).toBe('Backlog — Tasks');
    expect(backlogPage.title(null)).toBe('Tasks');
    expect(landing.title(board)).toBe('Stage 3 — Phase 6 — Tasks');
    expect(landing.title(null)).toBe('Tasks');

    // A board with a name of its own goes by it.
    expect(phasePage.title({ ...board, label: 'Songs' })).toBe('Stage 3 — Phase 6 — Songs');
    expect(stagePage.title({ ...stage, label: 'Songs' })).toBe('Stage 3 — Songs');
    expect(backlogPage.title({ ...pool, label: 'Songs' })).toBe('Backlog — Songs');
  });

  it('are not found when a view has nothing to project', () => {
    expect(tasksPages.every((page) => !page.emptyWhenMissing)).toBe(true);
  });
});
