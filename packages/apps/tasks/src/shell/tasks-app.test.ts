// @vitest-environment jsdom
/// <reference lib="dom" />
import {
  APP_OP_EVENT,
  answerOps,
  fail,
  isCoreOp,
  matchAppPage,
  ok,
  requestOp,
} from '@stillpointlab/common-format/app';
import {
  describeAppElementContract,
  expectNoHostileMarkup,
  hostile,
} from '@stillpointlab/common-format/testing';
import { afterEach, describe, expect, it } from 'vitest';

import './index.js';
import { tasksCore } from '../core.js';
import { CARD_CONTENT_REQUEST_EVENT, EDIT_CARD_EVENT } from '../element/card-expansion.js';
import { TASKS_SHELL_OPS } from '../elementOps.js';
import { tasksModule } from '../module.js';
import { tasksPages } from '../pages.js';
import { projectResolvedCard, resolveTasks } from '../projection.js';

import { TASKS_CHECKIN_WORDS } from './checkin.js';
import { currentOf, leavesPage } from './links.js';

import type { TasksFilter } from '../element/tag-filter.js';
import type { TaskBoard } from '../element/task-board.js';
import type { TasksBacklog } from '../element/tasks-backlog.js';
import type { TasksNav } from '../element/tasks-nav.js';
import type { TasksElementOps } from '../module.js';
import type {
  TasksCardFacts,
  TasksHostFacts,
  TasksNavProjection,
  TasksSnapshot,
} from '../projection.js';
import type {
  SharedTaskBacklogState,
  SharedTaskBoardState,
  SharedTaskStageState,
} from '../types.js';
import type { CardEditorPane } from './card-editor-pane.js';
import type { TasksApp } from './tasks-app.js';
import type { CheckinReview } from '@stillpointlab/checkin-review-component';
import type { CodeDiff } from '@stillpointlab/code-format/diff';
import type {
  AppOp,
  AppOpDetail,
  AppShellInput,
  AppShellOps,
  AppView,
  FileChange,
  Result,
} from '@stillpointlab/common-format/app';
import type { ProseMirrorEditor } from '@stillpointlab/md-format/editor';
import type { ModalDialog } from '@stillpointlab/modal-dialog-component';

const MANIFEST = 'docs/tasks/tasks.yaml';
const PATH_BASE = '/project/p/repos/r/tasks/view_1';
const FRAGMENT_BASE = '#/app/docs/tasks/tasks.yaml';
const BOARD = 'docs/tasks/stage1/phase1';
const OTHER = 'docs/tasks/research';

/** The discriminants the elements switch on, kept intact in hostile states. */
const HOSTILE_EXCEPT = ['type'];

const card = (front: string[], body: string): string =>
  ['---', ...front, '---', '', body, ''].join('\n');

const FILES: Readonly<Record<string, string>> = {
  [MANIFEST]: [
    'version: 1',
    'columns:',
    '  - id: todo',
    '    label: Todo',
    '  - id: done',
    '    label: Done',
    'defaultColumn: todo',
    'doneColumn: done',
    'kinds:',
    '  - id: brief',
    '  - id: spec',
    'tags: [apps, polish]',
    'current:',
    '  stage: 1',
    '  phase: 1',
    '',
  ].join('\n'),
  [`${BOARD}/briefs/onboarding.md`]: card(
    ['column: todo', 'title: Onboarding', 'tags: [apps]'],
    '# Onboarding'
  ),
  [`${BOARD}/specs/login.md`]: card(['column: done', 'title: Login', 'tags: [polish]'], '# Login'),
  'docs/tasks/stage1/phase2/briefs/.gitkeep': '',
  'docs/tasks/stage2/phase1/briefs/.gitkeep': '',
  [`${OTHER}/briefs/question.md`]: card(['column: todo'], '# A question'),
  'docs/tasks/unassigned/briefs/idea.md': card(['title: An idea'], '# Idea'),
};

type Snapshot = TasksSnapshot & {
  paths: string[];
  files: Record<string, string | null>;
  moves: Record<string, string[]>;
};

const snapshotOf = (files: Readonly<Record<string, string>> = FILES): Snapshot => ({
  manifestPath: MANIFEST,
  paths: Object.keys(files),
  files: { ...files },
  moves: {},
});

const projectIn = (
  snapshot: Snapshot,
  view: unknown,
  facts: TasksHostFacts = {}
): Result<{ state: object | null }> => {
  const checked = tasksModule.bounds.view(view);
  if (!checked.ok) return checked;
  return ok({ state: tasksCore.project(snapshot, checked.view, facts) as object | null });
};

const SNAPSHOT = snapshotOf();
const NAV = tasksCore.project(SNAPSHOT, { type: 'nav' }, {}) as TasksNavProjection;
const BOARD_STATE = tasksCore.project(
  SNAPSHOT,
  { type: 'board', path: BOARD },
  {}
) as SharedTaskBoardState;
const STAGE_STATE = tasksCore.project(
  SNAPSHOT,
  { type: 'stage', stage: 1 },
  {}
) as SharedTaskStageState;
const POOL_STATE = tasksCore.project(SNAPSHOT, { type: 'pool' }, {}) as SharedTaskBacklogState;

const extrasFor = (
  current: {
    stage: number | null;
    phase: number | null;
    other?: boolean;
    backlog?: boolean;
    boardPath?: string;
  },
  docsRoot = 'docs/tasks',
  phaseFilter: number | null = null
): Record<string, unknown> => ({
  nav: {
    ...NAV,
    current: {
      other: false,
      boardPath: '',
      ...current,
    },
  },
  docsRoot,
  ...(phaseFilter !== null ? { phaseFilter } : {}),
});

const boardInput = (overrides: Partial<AppShellInput> = {}): AppShellInput => ({
  base: PATH_BASE,
  back: { href: '/project/p', label: 'Back to project' },
  location: 'stillpointlab/surfaces',
  view: { type: 'board', path: BOARD },
  state: BOARD_STATE,
  extras: extrasFor({ stage: 1, phase: 1, boardPath: BOARD }),
  ...overrides,
});

const stageInput = (overrides: Partial<AppShellInput> = {}): AppShellInput =>
  boardInput({
    view: { type: 'stage', stage: 1 },
    state: STAGE_STATE,
    extras: extrasFor({ stage: 1, phase: null }),
    ...overrides,
  });

const poolInput = (overrides: Partial<AppShellInput> = {}): AppShellInput =>
  boardInput({
    view: { type: 'pool' },
    state: POOL_STATE,
    extras: extrasFor({ stage: null, phase: null, backlog: true }),
    ...overrides,
  });

const emptyInput = (overrides: Partial<AppShellInput> = {}): AppShellInput =>
  boardInput({
    view: null,
    state: null,
    extras: extrasFor({ stage: null, phase: null }),
    ...overrides,
  });

function mountShell(input: AppShellInput, before?: (el: TasksApp) => void): TasksApp {
  const el = document.createElement('spl-tasks-app');
  before?.(el);
  document.body.append(el);
  el.setState(input);
  return el;
}

const boardOf = (el: HTMLElement): TaskBoard => el.querySelector('spl-task-board')!;
const stripOf = (el: HTMLElement): TasksNav => el.querySelector('spl-tasks-nav')!;
const filterOf = (el: HTMLElement): TasksFilter => el.querySelector('spl-tasks-filter')!;
const cardTitles = (el: HTMLElement): string[] =>
  [...boardOf(el).querySelectorAll('.task-board .board-card .card-title')].map(
    (node) => node.textContent?.trim() ?? ''
  );

function confirmNewCard(el: HTMLElement, title: string): void {
  const input = el.querySelector<HTMLInputElement>('#new-brief-title')!;
  input.value = title;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  el.querySelector<HTMLElement>('#confirm-new-brief')!.click();
}

const reviewOf = (el: HTMLElement): CheckinReview => el.querySelector('checkin-review')!;

const reviewRows = (el: HTMLElement) =>
  [...reviewOf(el).querySelectorAll<HTMLElement>('.checkin-review-row')].map((row) => ({
    checked: row.querySelector<HTMLInputElement>('input')!.checked,
    path: row.querySelector('.checkin-review-path')!.textContent,
    label: row.querySelector('.checkin-review-label')!.textContent,
    group:
      row.closest('.checkin-review-group')?.querySelector('.checkin-review-group-name')
        ?.textContent ?? null,
  }));

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function attachHost(
  el: TasksApp,
  snapshot: Snapshot,
  options: {
    refresh?: () => Result<object> | Promise<Result<object>>;
    project?: (view: unknown) => Result<object> | undefined;
    committed?: Readonly<Record<string, string>>;
    failWrite?: boolean;
  } = {}
): AppOp<TasksElementOps & AppShellOps>[] {
  const committed = { ...(options.committed ?? snapshot.files) };
  const factsFor = (): TasksHostFacts => {
    const cards: Record<string, TasksCardFacts> = {};
    for (const path of snapshot.paths) {
      const current = snapshot.files[path];
      if (typeof current === 'string' && current !== committed[path]) {
        cards[path] = { changed: true };
      }
    }
    return Object.keys(cards).length > 0 ? { cards } : {};
  };

  const asked: AppOp<TasksElementOps & AppShellOps>[] = [];
  answerOps<TasksElementOps & AppShellOps>(el, (op) => {
    asked.push(op);
    if (op.type === 'project') {
      return options.project?.(op.view) ?? projectIn(snapshot, op.view, factsFor());
    }
    if (op.type === 'refresh') return options.refresh?.() ?? ok();
    if (op.type === 'read-card-file') {
      const content = snapshot.files[op.path];
      if (typeof content !== 'string') return fail('NOT_FOUND', `No card at ${op.path}`);
      const baseContent = typeof committed[op.path] === 'string' ? committed[op.path] : null;
      return ok({ content, baseContent });
    }
    if (op.type === 'write-card-file') {
      if (options.failWrite) return fail('WRITE_FAILED', 'Disk full');
      snapshot.files[op.path] = op.content;
      if (!snapshot.paths.includes(op.path)) snapshot.paths.push(op.path);
      const resolved = resolveTasks(snapshot);
      const card = resolved?.ok
        ? projectResolvedCard(snapshot, resolved.tasks, op.path, factsFor())
        : null;
      if (!card) return fail('NOT_FOUND', `No card at ${op.path}`);
      const reply = ok({ card });
      el.learn(op, reply);
      return reply;
    }
    if (op.type === 'checkin' || !isCoreOp(tasksModule, op.type)) {
      return fail('TEST_HOST_OP', `Not answered: ${op.type}`);
    }
    const applied = tasksModule.core.apply(
      snapshot,
      tasksModule.toCoreOp(op, { now: '2026-11-14T12:00:00Z' })
    );
    if (!applied.ok) return applied;
    write(snapshot, applied.changes);
    const reply = tasksModule.reply(op, applied, {
      snapshot,
      facts: factsFor(),
      view: el.opView(op) as AppView<never> | undefined,
    });
    if (reply.ok) el.learn(op, reply);
    return reply;
  });
  return asked;
}

function write(snapshot: Snapshot, changes: readonly FileChange[]): void {
  for (const change of changes) {
    if (change.kind === 'delete') {
      delete snapshot.files[change.path];
      snapshot.paths = snapshot.paths.filter((path) => path !== change.path);
      continue;
    }
    if (change.kind === 'move') {
      delete snapshot.files[change.from];
      snapshot.paths = snapshot.paths.filter((path) => path !== change.from);
    }
    snapshot.files[change.path] = change.content;
    if (!snapshot.paths.includes(change.path)) snapshot.paths.push(change.path);
  }
}

function collect(types: readonly string[]): { events: Event[]; stop(): void } {
  const events: Event[] = [];
  const record = (event: Event): void => {
    events.push(event);
  };
  for (const type of types) document.addEventListener(type, record);
  return {
    events,
    stop: () => {
      for (const type of types) document.removeEventListener(type, record);
    },
  };
}

const change = (select: HTMLSelectElement, value: string): void => {
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
};

const click = (target: Element, init: MouseEventInit = {}): MouseEvent => {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init });
  target.dispatchEvent(event);
  return event;
};

afterEach(() => {
  document.body.replaceChildren();
  window.localStorage.clear();
  delete (globalThis as { __hostile?: unknown }).__hostile;
});

describe('<spl-tasks-app> views and merged header', () => {
  it('lays out Stage view with top-bar Settings, single-row merged header (+ Phase next to + Stage), unified table, and collapsed unified <spl-tasks-filter>', async () => {
    const el = mountShell(stageInput());
    await el.whenReady();

    const bar = el.querySelector(':scope > .tasks-topbar')!;
    const back = bar.querySelector<HTMLAnchorElement>('a.back-button')!;
    expect(back.getAttribute('href')).toBe('/project/p');
    expect(bar.querySelector('.task-board-repo')?.textContent).toBe('stillpointlab/surfaces');
    expect(bar.querySelector('button.tasks-refresh')?.textContent).toBe('⟳ Refresh');
    expect(bar.querySelector('button.tasks-board-settings')).not.toBeNull();

    // Compact single-row header inside one section (no always-visible Row 2).
    const header = el.querySelector(':scope > .board-layout > .tasks-header-section')!;
    expect(header.querySelector('spl-tasks-nav')).not.toBeNull();
    expect(header.querySelector('.tasks-header-bar')).not.toBeNull();
    expect(header.querySelector('.tasks-header-row2')).toBeNull();
    expect(header.querySelector('spl-tasks-filter')).not.toBeNull();

    // Row 1: Stage tabs + Backlog badge + + Stage + + Phase + live counter.
    const strip = stripOf(el);
    expect(strip.querySelector('.tasks-tab.is-active')?.textContent).toContain('Stage 1 ★');
    expect(strip.querySelector('.tasks-tab--backlog .tasks-count-badge')?.textContent).toBe('1');
    expect(strip.querySelector('.tasks-new-phase')?.textContent?.trim()).toBe('+ Phase');
    expect(strip.querySelector('.tasks-card-counter')?.textContent).toBe('2 cards');

    // Phase filter pills stay hidden until Filter is expanded.
    expect(header.querySelector('.tasks-phase-pill')).toBeNull();
    filterOf(el).querySelector<HTMLButtonElement>('.tasks-filter-toggle')!.click();
    const pills = [...header.querySelectorAll('.tasks-phase-pill')].map((p) =>
      p.textContent?.trim()
    );
    expect(pills).toEqual(['All phases', 'Phase 1 ★ (2)', 'Phase 2 (0)']);

    // Unified sheet matrix table.
    expect(boardOf(el).getAttribute('variant')).toBe('stage');
    expect(boardOf(el).querySelectorAll('tr.phase-header-row')).toHaveLength(2);
    expect(cardTitles(el).sort()).toEqual(['Login', 'Onboarding']);
  });

  it('seeds phase filter from extras.phaseFilter, shows summary pill collapsed, and switches phases inside Filter', () => {
    const el = mountShell(
      stageInput({
        extras: extrasFor({ stage: 1, phase: 1 }, 'docs/tasks', 1),
      })
    );
    expect(boardOf(el).querySelectorAll('tr.phase-header-row')).toHaveLength(1);
    expect(el.querySelector('.tasks-filter-pill--phase')?.textContent).toContain('Phase 1');

    // Expand Filter to switch phases client-side.
    filterOf(el).querySelector<HTMLButtonElement>('.tasks-filter-toggle')!.click();
    expect(
      el.querySelector('.tasks-phase-pill[data-phase-filter="1"]')?.classList.contains('is-active')
    ).toBe(true);

    el.querySelector<HTMLButtonElement>('.tasks-phase-pill[data-phase-filter="all"]')!.click();
    expect(boardOf(el).querySelectorAll('tr.phase-header-row')).toHaveLength(2);

    el.querySelector<HTMLButtonElement>('.tasks-phase-pill[data-phase-filter="2"]')!.click();
    expect(boardOf(el).querySelectorAll('tr.phase-header-row')).toHaveLength(1);
    expect(stripOf(el).querySelector('.tasks-card-counter')?.textContent).toBe('0 cards');
  });

  it('wires <spl-tasks-filter> live to filter cards across phases and update header/column counts', () => {
    const el = mountShell(stageInput());
    const filter = filterOf(el);
    expect(filter.tags).toEqual(['apps', 'polish']);

    // Expand filter, type `apps`, and Apply.
    filter.querySelector<HTMLButtonElement>('.tasks-filter-toggle')!.click();
    const input = filter.querySelector<HTMLInputElement>('.tasks-filter-input')!;
    input.value = 'apps';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    filter.querySelector<HTMLButtonElement>('[data-action="apply"]')!.click();

    expect(cardTitles(el)).toEqual(['Onboarding']);
    expect(stripOf(el).querySelector('.tasks-card-counter')?.textContent).toBe('Showing 1 of 2');
    expect(
      boardOf(el).querySelector('thead th[data-column-id="todo"] .column-count')?.textContent
    ).toBe('1');
    expect(
      boardOf(el).querySelector('thead th[data-column-id="done"] .column-count')?.textContent
    ).toBe('0');
  });

  it('wires Row 1 + Phase button next to + Stage to create-stage-phase', async () => {
    const el = mountShell(stageInput());
    const asked = attachHost(el, snapshotOf());
    const seen = collect(['navigate']);
    stripOf(el).querySelector<HTMLButtonElement>('.tasks-new-phase')!.click();
    await tick();
    seen.stop();

    expect(asked).toEqual([{ type: 'create-stage-phase', kind: 'phase', stage: 1 }]);
    expect(seen.events.map((e) => (e as CustomEvent).detail.href)).toEqual([
      `${PATH_BASE}/stage/1?phase=3`,
    ]);
  });

  it('renders <spl-tasks-backlog> with single-row header, <spl-tasks-filter>, Settings, and check-in for { type: "pool" }', async () => {
    const el = mountShell(poolInput());
    await el.whenReady();
    expect(el.querySelector('spl-task-board')).toBeNull();
    const backlog = el.querySelector('.board-layout spl-tasks-backlog')!;
    expect(backlog.textContent).toContain('An idea');
    expect(stripOf(el).querySelector('.tasks-tab--backlog')?.classList.contains('is-active')).toBe(
      true
    );
    expect(stripOf(el).querySelector('.tasks-new-phase')).toBeNull();
    expect(stripOf(el).querySelector('.tasks-card-counter')?.textContent).toBe('1 backlog item');
    expect(el.querySelector('spl-tasks-filter')).not.toBeNull();
    expect(el.querySelector('.tasks-board-settings')).not.toBeNull();

    // Filter backlog live via <spl-tasks-filter> (and no Phase section on Backlog).
    const filter = filterOf(el);
    filter.querySelector<HTMLButtonElement>('.tasks-filter-toggle')!.click();
    expect(filter.querySelector('.tasks-phase-pill')).toBeNull();
    const input = filter.querySelector<HTMLInputElement>('.tasks-filter-input')!;
    input.value = 'apps';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    filter.querySelector<HTMLButtonElement>('[data-action="apply"]')!.click();
    expect(stripOf(el).querySelector('.tasks-card-counter')?.textContent).toBe('Showing 0 of 1');
    expect(backlog.textContent).toContain('No backlog items match');

    el.setState(poolInput({ state: null }));
    expect(el.querySelector('spl-tasks-backlog')?.textContent).toContain('Could not load');
  });

  it('shows the empty state in the board’s place, naming the folder, with the strip', () => {
    const el = mountShell(emptyInput());
    expect(el.querySelector('spl-task-board')).toBeNull();
    expect(el.querySelector('.tasks-board-settings')).toBeNull();
    const empty = el.querySelector('.board-layout .task-board-empty')!;
    expect(empty.querySelector('h2')?.textContent).toBe('No boards yet');
    expect(empty.textContent).toContain('docs/tasks/');
    expect(stripOf(el).querySelector('.tasks-new-stage')).not.toBeNull();

    el.setState(emptyInput({ extras: extrasFor({ stage: null, phase: null }, '') }));
    expect(el.querySelector('.task-board-empty')?.textContent).toContain('the repository root');
  });

  it('says so for a view it does not know, and links to the landing', () => {
    const el = mountShell(boardInput({ view: { type: 'calendar' }, state: null }));
    const missing = el.querySelector('.tasks-app-missing')!;
    expect(missing.textContent).toContain('nothing to show');
    expect(missing.querySelector('a')?.getAttribute('href')).toBe(PATH_BASE);
    expect(el.querySelector('spl-task-board')).toBeNull();
  });

  it('lets the board say it could not load a board with no state', () => {
    const el = mountShell(boardInput({ state: null }));
    expect(boardOf(el).querySelector('.board-empty')?.textContent).toContain('Could not load');
  });

  it('has no back link without the host’s back, and no location without one', () => {
    const el = mountShell(boardInput({ back: undefined, location: undefined }));
    expect(el.querySelector('.back-button')).toBeNull();
    expect(el.querySelector('.task-board-repo')).toBeNull();
    expect(el.querySelector('.tasks-refresh')).not.toBeNull();
  });

  it('shows the board’s own name before the location, and no name for a board without one', () => {
    const el = mountShell(boardInput());
    expect(el.querySelector('.tasks-topbar-title')).toBeNull();

    const { state } = boardInput();
    el.setState(boardInput({ state: { ...state, label: 'Songs <app>' } }));
    const title = el.querySelector('.tasks-topbar-title')!;
    expect(title.textContent).toBe('Songs <app>');
    expect(title.nextElementSibling?.className).toBe('task-board-repo');
  });

  it('keeps its board across states of one view, and makes a new one for another view', () => {
    const el = mountShell(boardInput());
    const board = boardOf(el);
    const renamed = structuredClone(BOARD_STATE);
    renamed.cards[0]!.title = 'Renamed';
    renamed.cards[0]!.frontmatterTitle = 'Renamed';
    el.setState(boardInput({ state: renamed }));
    expect(boardOf(el)).toBe(board);
    expect(cardTitles(el)).toContain('Renamed');

    el.setState(boardInput({ view: { type: 'board', path: OTHER }, state: BOARD_STATE }));
    expect(boardOf(el)).not.toBe(board);
    el.setState(stageInput());
    expect(boardOf(el).getAttribute('variant')).toBe('stage');
  });

  it('renders what tasks’ pages resolve, under a fragment base', async () => {
    const matched = matchAppPage(tasksPages, '/stage/1')!;
    const resolved = await matched.page.resolve({
      params: matched.params,
      query: { phase: '1' },
      base: FRAGMENT_BASE,
      manifestPath: MANIFEST,
      project: async (view) => tasksCore.project(SNAPSHOT, view as never, {}),
    });
    if (!('view' in resolved) || resolved.view === null) throw new Error('no view');
    const el = mountShell({
      base: FRAGMENT_BASE,
      view: resolved.view,
      state: tasksCore.project(SNAPSHOT, resolved.view as never, {}) as object,
      extras: resolved.extras,
    });
    expect(boardOf(el).getAttribute('variant')).toBe('stage');
    expect(boardOf(el).querySelectorAll('tr.phase-header-row')).toHaveLength(1);
    expect(boardOf(el).querySelector('.phase-current-badge')?.textContent).toBe('★ current');

    const backlogMatch = matchAppPage(tasksPages, '/backlog')!;
    const backlogResolved = await backlogMatch.page.resolve({
      params: backlogMatch.params,
      query: {},
      base: FRAGMENT_BASE,
      manifestPath: MANIFEST,
      project: async (view) => tasksCore.project(SNAPSHOT, view as never, {}),
    });
    if (!('view' in backlogResolved) || backlogResolved.view === null) throw new Error('no view');
    el.setState({
      base: FRAGMENT_BASE,
      view: backlogResolved.view,
      state: tasksCore.project(SNAPSHOT, backlogResolved.view as never, {}) as object,
      extras: backlogResolved.extras,
    });
    expect(el.querySelector('spl-tasks-backlog')?.textContent).toContain('An idea');
  });
});

describe('<spl-tasks-app> links', () => {
  it.each([
    ['a path base', PATH_BASE],
    ['a fragment base', FRAGMENT_BASE],
  ])('links the strip under %s, joined as text', (_name, base) => {
    const el = mountShell(boardInput({ base }));
    const strip = stripOf(el);
    expect(
      [...strip.querySelectorAll('a.tasks-tab-link')].map((a) => a.getAttribute('href'))
    ).toEqual([`${base}/stage/1`, `${base}/stage/2`, `${base}/backlog`]);

    const seen = collect(['navigate']);
    change(strip.querySelector<HTMLSelectElement>('.tasks-other-select')!, OTHER);
    seen.stop();
    expect(
      seen.events.map((event) => (event as CustomEvent<{ href: string }>).detail.href)
    ).toEqual([`${base}?path=${encodeURIComponent(OTHER)}`]);
  });

  it('links pages the module’s pages read back', () => {
    const el = mountShell(boardInput({ base: FRAGMENT_BASE }));
    const { links } = stripOf(el);
    const subPath = (href: string): string => href.slice(FRAGMENT_BASE.length).split('?')[0]!;
    expect(matchAppPage(tasksPages, subPath(links!.stage(2)))?.params).toEqual({ stage: '2' });
    const phaseHref = links!.phase(1, 2);
    expect(matchAppPage(tasksPages, subPath(phaseHref))?.params).toEqual({ stage: '1' });
    expect(phaseHref.split('?')[1]).toBe('phase=2');
    expect(matchAppPage(tasksPages, subPath(links!.backlog()))?.page.path).toBe('/backlog');
    expect(matchAppPage(tasksPages, subPath(links!.board(OTHER)))?.page.path).toBe('');
  });

  it('currentOf and leavesPage handle pool views without leaving /backlog on refresh', () => {
    expect(currentOf({ type: 'pool' }, NAV)).toEqual({
      stage: null,
      phase: null,
      other: false,
      backlog: true,
      boardPath: '',
    });
    const emptyNav: TasksNavProjection = {
      nav: { stages: [], other: [] },
      currentPointer: null,
      currentPointerPath: null,
      doneColumn: 'done',
    };
    expect(leavesPage({ type: 'pool' }, NAV)).toBe(false);
    expect(leavesPage({ type: 'pool' }, emptyNav)).toBe(false);
  });

  it('follows a new base on the next state', () => {
    const el = mountShell(boardInput());
    el.setState(boardInput({ base: FRAGMENT_BASE }));
    expect(stripOf(el).querySelector('a.tasks-tab-link')?.getAttribute('href')).toBe(
      `${FRAGMENT_BASE}/stage/1`
    );
  });
});

describe('<spl-tasks-app> learn and opView', () => {
  it.each(['create-card', 'set-title', 'set-tags', 'move-file', 'fix-references', 'add-tag'])(
    'reads the board again after %s',
    async (type) => {
      const el = mountShell(boardInput());
      const renamed = structuredClone(BOARD_STATE);
      renamed.cards[0]!.frontmatterTitle = `After ${type}`;
      renamed.cards[0]!.title = `After ${type}`;
      const asked = attachHost(el, snapshotOf(), { project: () => ok({ state: renamed }) });

      el.learn({ type }, ok({}));
      await tick();
      expect(asked).toEqual([{ type: 'project', view: { type: 'board', path: BOARD } }]);
      expect(cardTitles(el)).toContain(`After ${type}`);
    }
  );

  it('reads the view and the strip again after edit-manifest, on a board and on a stage', async () => {
    const el = mountShell(boardInput());
    const asked = attachHost(el, snapshotOf());
    el.learn({ type: 'edit-manifest' }, ok({}));
    await tick();
    expect(asked).toEqual([
      { type: 'project', view: { type: 'nav' } },
      { type: 'project', view: { type: 'board', path: BOARD } },
    ]);

    const stage = mountShell(stageInput());
    const stageAsked = attachHost(stage, snapshotOf());
    stage.learn({ type: 'edit-manifest' }, ok({}));
    await tick();
    expect(stageAsked).toEqual([
      { type: 'project', view: { type: 'nav' } },
      { type: 'project', view: { type: 'stage', stage: 1 } },
    ]);
  });

  it('shows a new title in the top bar once the view is read again', async () => {
    const state = structuredClone(BOARD_STATE);
    const el = mountShell(boardInput());
    attachHost(el, snapshotOf(), {
      project: (view) =>
        (view as { type: string }).type === 'board' ? ok({ state }) : fail('NO', 'no'),
    });
    state.label = 'Renamed';
    el.learn({ type: 'edit-manifest' }, ok({}));
    await tick();
    expect(el.querySelector('.tasks-topbar-title')?.textContent).toBe('Renamed');
    delete state.label;
    el.learn({ type: 'edit-manifest' }, ok({}));
    await tick();
    expect(el.querySelector('.tasks-topbar-title')).toBeNull();
  });

  it.each(['move', 'reorder-pool', 'set-current'])('reads nothing again after %s', async (type) => {
    const el = mountShell(boardInput());
    const asked = attachHost(el, snapshotOf());
    el.learn({ type }, ok({}));
    await tick();
    expect(asked).toEqual([]);
  });

  it('reads nothing again on empty state', async () => {
    const el = mountShell(emptyInput());
    const asked = attachHost(el, snapshotOf());
    el.learn({ type: 'create-card' }, ok({}));
    await tick();
    expect(asked).toEqual([]);
  });

  it('shows a card created through the phase ⋯ menu on Stage view, read again from the host', async () => {
    const snapshot = snapshotOf();
    const el = mountShell(stageInput());
    const asked = attachHost(el, snapshot);

    boardOf(el).querySelector<HTMLElement>('.phase-menu-btn[data-phase="1"]')!.click();
    boardOf(el).dispatchEvent(
      new CustomEvent('options-menu-select', { detail: { itemId: 'phase-new:brief' } })
    );
    confirmNewCard(el, 'Write the shell');
    await tick();
    await tick();

    expect(asked.map((op) => op.type)).toEqual(['create-card', 'project']);
    expect(cardTitles(el)).toContain('Write the shell');
  });

  it('the new task window has the Markdown editor for its body, and shows the card it makes', async () => {
    const el = mountShell(boardInput());
    const asked = attachHost(el, snapshotOf());
    boardOf(el).querySelector<HTMLElement>('[data-action="new-task"]')!.click();
    const editor = el.querySelector<ProseMirrorEditor>('#new-task-editor > md-editor')!;
    editor.setContent('# Found a bug\n\nIt breaks.\n');
    editor.dispatchEvent(new CustomEvent('content-change'));
    el.querySelector<HTMLElement>('#confirm-new-task')!.click();
    await tick();
    await tick();

    expect(asked[0]).toMatchObject({ type: 'create-card', body: '# Found a bug\n\nIt breaks.\n' });
    expect(cardTitles(el)).toContain('Found a bug');
  });

  it('answers the view on screen for a pool reorder, and nothing for any other op', () => {
    const board = mountShell(boardInput());
    expect(board.opView({ type: 'reorder-pool' })).toEqual({ type: 'board', path: BOARD });
    const stage = mountShell(stageInput());
    expect(stage.opView({ type: 'reorder-pool' })).toEqual({ type: 'stage', stage: 1 });
    const pool = mountShell(poolInput());
    expect(pool.opView({ type: 'reorder-pool' })).toEqual({ type: 'pool' });
    expect(mountShell(emptyInput()).opView({ type: 'reorder-pool' })).toBeUndefined();
    for (const type of [...tasksModule.coreOps, ...tasksModule.hostOps, ...TASKS_SHELL_OPS]) {
      if (type !== 'reorder-pool') expect(board.opView({ type })).toBeUndefined();
    }
  });
});

describe('<spl-tasks-app> claims two ops', () => {
  it('answers refresh-stage through project, and the host never sees it', async () => {
    const el = mountShell(stageInput());
    const asked = attachHost(el, snapshotOf());
    const seen = collect([APP_OP_EVENT]);

    const reply = await requestOp<TasksElementOps, 'refresh-stage'>(boardOf(el), {
      type: 'refresh-stage',
      stage: 1,
    });
    seen.stop();
    expect(reply).toEqual(ok({ stage: STAGE_STATE }));
    expect(asked).toEqual([{ type: 'project', view: { type: 'stage', stage: 1 } }]);
    expect(
      seen.events.map(
        (event) => (event as CustomEvent<AppOpDetail<{ type: string }>>).detail.op.type
      )
    ).toEqual(['project']);
  });

  it('answers close-candidates through project, with each card’s path, title and column', async () => {
    const el = mountShell(boardInput());
    const asked = attachHost(el, snapshotOf());

    const reply = await requestOp<TasksElementOps, 'close-candidates'>(stripOf(el), {
      type: 'close-candidates',
      path: BOARD,
    });
    expect(asked).toEqual([{ type: 'project', view: { type: 'board', path: BOARD } }]);
    expect(reply.ok && [...reply.cards].sort((a, b) => a.path.localeCompare(b.path))).toEqual([
      { path: `${BOARD}/briefs/onboarding.md`, title: 'Onboarding', column: 'todo' },
      { path: `${BOARD}/specs/login.md`, title: 'Login', column: 'done' },
    ]);
  });

  it('adds the stage’s documents to close-candidates when the manifest has kinds for them', async () => {
    const board = structuredClone(BOARD_STATE);
    const stage = structuredClone(STAGE_STATE);
    const kind = (id: string) => ({ ...board.kinds![0]!, id, dir: `${id}s` });
    board.kinds = [...board.kinds!, kind('followup'), kind('changelog')];
    const log = { ...board.cards[0]!, path: 'docs/log.md', kind: 'changelog' };
    log.frontmatterTitle = 'The log';
    stage.phases.at(-1)!.cards.push(log);
    let stageRead = true;
    const el = mountShell(boardInput());
    attachHost(el, snapshotOf(), {
      project: (view) => {
        if ((view as { type: string }).type === 'board') return ok({ state: board });
        return stageRead ? ok({ state: stage }) : fail('READ_FAILED', 'No');
      },
    });
    const ask = () =>
      requestOp<TasksElementOps, 'close-candidates'>(stripOf(el), {
        type: 'close-candidates',
        path: BOARD,
      });
    expect(await ask()).toMatchObject({
      ok: true,
      documents: [
        { kind: 'changelog', cards: [{ path: 'docs/log.md', title: 'The log' }] },
        { kind: 'followup', cards: [] },
      ],
    });
    stageRead = false;
    const reply = await ask();
    expect(reply.ok).toBe(true);
    expect(reply).not.toHaveProperty('documents');
  });

  it('opens the close dialog with unfinished cards from a phase row ⋯ menu', async () => {
    const el = mountShell(stageInput());
    attachHost(el, snapshotOf());
    boardOf(el).querySelector<HTMLElement>('.phase-menu-btn[data-phase="1"]')!.click();
    boardOf(el).dispatchEvent(
      new CustomEvent('options-menu-select', { detail: { itemId: 'phase-close-phase' } })
    );
    await tick();
    await tick();
    const rows = [...el.querySelectorAll<HTMLInputElement>('#close-cards input')];
    expect(rows.map((input) => input.dataset.path)).toEqual([`${BOARD}/briefs/onboarding.md`]);
  });

  it('claims them ahead of a host that listens on the shell itself', async () => {
    const asked: string[] = [];
    const el = mountShell(stageInput(), (shell) =>
      answerOps<TasksElementOps & AppShellOps>(shell, (op) => {
        asked.push(op.type);
        return op.type === 'project' ? projectIn(SNAPSHOT, op.view) : fail('NO', 'no');
      })
    );
    const reply = await requestOp<TasksElementOps, 'refresh-stage'>(boardOf(el), {
      type: 'refresh-stage',
      stage: 1,
    });
    expect(reply.ok).toBe(true);
    expect(asked).toEqual(['project']);
  });

  it('passes a refused read on, and refuses a view that is gone', async () => {
    const el = mountShell(boardInput());
    attachHost(el, snapshotOf(), {
      project: (view) =>
        (view as { type: string }).type === 'stage'
          ? ok({ state: null })
          : fail('READ_FAILED', 'No'),
    });
    expect(
      await requestOp<TasksElementOps, 'close-candidates'>(stripOf(el), {
        type: 'close-candidates',
        path: BOARD,
      })
    ).toMatchObject({ ok: false, code: 'READ_FAILED' });
    expect(
      await requestOp<TasksElementOps, 'refresh-stage'>(boardOf(el), {
        type: 'refresh-stage',
        stage: 9,
      })
    ).toMatchObject({ ok: false, code: 'TASKS_STAGE_NOT_FOUND' });
  });

  it('answers OP_UNHANDLED through project when no host answers', async () => {
    const el = mountShell(boardInput());
    expect(
      await requestOp<TasksElementOps, 'close-candidates'>(stripOf(el), {
        type: 'close-candidates',
        path: BOARD,
      })
    ).toMatchObject({ ok: false, code: 'OP_UNHANDLED' });
  });
});

describe('<spl-tasks-app> Refresh', () => {
  it('asks refresh, then reads the nav and the stage again, showing new phases and cards', async () => {
    const snapshot = snapshotOf();
    const el = mountShell(stageInput());
    let release: () => void = () => undefined;
    const asked = attachHost(el, snapshot, {
      refresh: () =>
        new Promise((resolve) => {
          release = () => resolve(ok());
        }),
    });

    el.querySelector<HTMLButtonElement>('.tasks-refresh')!.click();
    await tick();
    const busy = el.querySelector<HTMLButtonElement>('.tasks-refresh')!;
    expect(busy.disabled).toBe(true);
    expect(busy.textContent).toBe('Refreshing…');
    expect(busy.getAttribute('aria-busy')).toBe('true');

    write(snapshot, [
      { kind: 'create', path: 'docs/tasks/stage1/phase3/briefs/.gitkeep', content: '' },
      {
        kind: 'create',
        path: `${BOARD}/briefs/arrived.md`,
        content: card(['column: todo', 'title: Arrived upstream'], '# Arrived'),
      },
    ]);
    release();
    await tick();
    await tick();

    expect(asked).toEqual([
      { type: 'refresh' },
      { type: 'project', view: { type: 'nav' } },
      { type: 'project', view: { type: 'stage', stage: 1 } },
    ]);
    expect(cardTitles(el)).toContain('Arrived upstream');
    filterOf(el).querySelector<HTMLButtonElement>('.tasks-filter-toggle')!.click();
    expect(el.querySelector('.tasks-phase-pill[data-phase-filter="3"]')).not.toBeNull();
    const idle = el.querySelector<HTMLButtonElement>('.tasks-refresh')!;
    expect(idle.disabled).toBe(false);
    expect(idle.textContent).toBe('⟳ Refresh');
  });

  it('says so when the host refuses, and reads nothing', async () => {
    const el = mountShell(boardInput());
    const asked = attachHost(el, snapshotOf(), { refresh: () => fail('NO_SYNC', 'Offline') });
    const seen = collect(['notification']);
    el.querySelector<HTMLButtonElement>('.tasks-refresh')!.click();
    await tick();
    seen.stop();
    expect(asked.map((op) => op.type)).toEqual(['refresh']);
    expect((seen.events[0] as CustomEvent).detail).toEqual({ message: 'Offline', type: 'error' });
    expect(el.querySelector<HTMLButtonElement>('.tasks-refresh')!.disabled).toBe(false);
  });

  it('goes to the landing from the empty state, which a refresh may have filled', async () => {
    const el = mountShell(emptyInput());
    const asked = attachHost(el, snapshotOf());
    const seen = collect(['navigate']);
    el.querySelector<HTMLButtonElement>('.tasks-refresh')!.click();
    await tick();
    await tick();
    seen.stop();
    expect(asked.map((op) => op.type)).toEqual(['refresh', 'project']);
    expect(seen.events.map((event) => (event as CustomEvent).detail.href)).toEqual([PATH_BASE]);
    expect(seen.events[0]!.cancelable).toBe(true);
  });

  it('goes to the landing from a stage the nav no longer has', async () => {
    const el = mountShell(stageInput({ view: { type: 'stage', stage: 7 } }));
    attachHost(el, snapshotOf());
    const seen = collect(['navigate']);
    el.querySelector<HTMLButtonElement>('.tasks-refresh')!.click();
    await tick();
    await tick();
    seen.stop();
    expect(seen.events.map((event) => (event as CustomEvent).detail.href)).toEqual([PATH_BASE]);
  });

  it('stays on /backlog after Refresh and reads the pool again', async () => {
    const snapshot = snapshotOf();
    const el = mountShell(poolInput());
    const asked = attachHost(el, snapshot);
    const seen = collect(['navigate']);
    write(snapshot, [
      {
        kind: 'create',
        path: 'docs/tasks/unassigned/briefs/fresh.md',
        content: card(['title: Fresh idea'], '# Fresh'),
      },
    ]);
    el.querySelector<HTMLButtonElement>('.tasks-refresh')!.click();
    await tick();
    await tick();
    seen.stop();
    expect(seen.events).toEqual([]);
    expect(asked).toEqual([
      { type: 'refresh' },
      { type: 'project', view: { type: 'nav' } },
      { type: 'project', view: { type: 'pool' } },
    ]);
    expect(el.querySelector('spl-tasks-backlog')?.textContent).toContain('Fresh idea');
  });
});

describe('<spl-tasks-app> Settings', () => {
  it('opens the settings dialog on board, stage, and backlog views', () => {
    for (const input of [boardInput(), stageInput(), poolInput()]) {
      const el = mountShell(input);
      el.querySelector<HTMLButtonElement>('.tasks-board-settings')!.click();
      expect(el.querySelector('#board-settings-dialog')?.hasAttribute('is-open')).toBe(true);
      el.remove();
    }
  });

  it('says it is unavailable when the board has no state to edit', () => {
    const el = mountShell(boardInput({ state: null }));
    el.querySelector<HTMLButtonElement>('.tasks-board-settings')!.click();
    const button = el.querySelector<HTMLButtonElement>('.tasks-board-settings')!;
    expect(button.disabled).toBe(true);
    expect(button.title).toContain('unavailable');
  });
});

describe('<spl-tasks-app> requests', () => {
  it('raises navigate for a followed link, and the click stays the host’s to claim', () => {
    const el = mountShell(boardInput());
    const seen: string[] = [];
    const claim = (event: Event): void => {
      seen.push((event as CustomEvent<{ href: string }>).detail.href);
      event.preventDefault();
    };
    document.addEventListener('navigate', claim);
    const followed = click(el.querySelector('a.tasks-tab-link')!);
    document.removeEventListener('navigate', claim);

    expect(seen).toEqual([`${PATH_BASE}/stage/1`]);
    expect(followed.defaultPrevented).toBe(true);
  });

  it('links a related card to its page, with the card open', () => {
    const state = structuredClone(STAGE_STATE);
    const holder = state.phases[0]!.cards[0]!;
    holder.related = [
      { path: 'docs/a.md', title: 'A', kind: 'brief', place: { type: 'stage', stage: 2 } },
      { path: 'docs/b.md', title: 'B', kind: 'brief', place: { type: 'pool' } },
      {
        path: 'docs/r/briefs/c.md',
        title: 'C',
        kind: 'brief',
        place: { type: 'board', path: 'docs/r' },
      },
    ];
    const el = mountShell(stageInput({ state }));
    const board = el.querySelector('spl-task-board')!;
    board.querySelector<HTMLElement>(`[data-path="${holder.path}"]`)!.click();
    expect(
      [...board.querySelectorAll('.card-related a')].map((link) => link.getAttribute('href'))
    ).toEqual([
      `${PATH_BASE}/stage/2?card=docs%2Fa.md`,
      `${PATH_BASE}/backlog?card=docs%2Fb.md`,
      `${PATH_BASE}?path=docs%2Fr&card=docs%2Fr%2Fbriefs%2Fc.md`,
    ]);
  });

  it('leaves the click alone when no host claims navigate, or for a modified click', () => {
    const el = mountShell(boardInput());
    const seen = collect(['navigate']);
    const claimed: boolean[] = [];
    const stop = (event: Event): void => {
      claimed.push(event.defaultPrevented);
      event.preventDefault();
    };
    window.addEventListener('click', stop);
    click(el.querySelector('a.back-button')!);
    click(el.querySelector('a.tasks-tab-link')!, { ctrlKey: true });
    window.removeEventListener('click', stop);
    seen.stop();
    expect(claimed).toEqual([false, false]);
    expect(seen.events.map((event) => (event as CustomEvent).detail.href)).toEqual(['/project/p']);
  });

  it('lets the strip’s navigate through, cancelable, for a host to claim', () => {
    const el = mountShell(boardInput());
    const seen = collect(['navigate']);
    change(stripOf(el).querySelector<HTMLSelectElement>('.tasks-other-select')!, OTHER);
    seen.stop();
    expect(seen.events).toHaveLength(1);
    expect(seen.events[0]!.bubbles && seen.events[0]!.cancelable).toBe(true);
  });

  it('lets the board’s requests through, bubbling, except edit-card and check-in, which it takes', async () => {
    const changed = structuredClone(BOARD_STATE);
    changed.cards[0]!.changed = true;
    const el = mountShell(boardInput({ state: changed }));
    const seen = collect(['edit-card', 'checkin-request', 'open-options-menu', 'notification']);
    const onShell: string[] = [];
    el.addEventListener('checkin-request', (event) => onShell.push(event.type));
    attachHost(el, snapshotOf(), {});

    const cardEl = boardOf(el).querySelector<HTMLElement>('.task-board .board-card')!;
    cardEl.click();
    boardOf(el).querySelector<HTMLButtonElement>('.task-board .card-edit-btn')!.click();
    expect(el.querySelector<HTMLElement>('spl-card-editor-pane')?.hidden).toBe(false);
    el.querySelector<HTMLElement>('.tasks-topbar-checkin')!.click();
    expect(reviewOf(el).isOpen).toBe(true);
    reviewOf(el).close();
    boardOf(el).querySelector<HTMLElement>('.task-board .card-menu-btn')!.click();
    await tick();
    seen.stop();
    expect(seen.events.map((event) => event.type)).toEqual(['open-options-menu']);
    expect(onShell).toEqual([]);
  });

  it('exposes top-bar ⋯ menu with Keyboard shortcuts… modal and Unpin all cards', () => {
    const el = mountShell(stageInput());
    let menuItems: { id: string; label: string }[] = [];
    el.addEventListener('open-options-menu', (e) => {
      menuItems = (e as CustomEvent).detail.items;
    });

    // Pin a card on the stage board first.
    const card = boardOf(el).querySelector<HTMLElement>('.board-card')!;
    card.click();
    boardOf(el).querySelector<HTMLButtonElement>('.card-pin-btn')!.click();
    expect(boardOf(el).querySelector('.board-card.is-pinned')).not.toBeNull();

    // Click top-bar ⋯ menu.
    el.querySelector<HTMLButtonElement>('.tasks-app-menu')!.click();
    expect(menuItems).toEqual([
      { id: 'keyboard-shortcuts', label: 'Keyboard shortcuts…' },
      { id: 'unpin-all', label: 'Unpin all cards' },
    ]);

    // Select Keyboard shortcuts… -> opens modal listing shortcuts.
    el.dispatchEvent(
      new CustomEvent('options-menu-select', { detail: { itemId: 'keyboard-shortcuts' } })
    );
    const dialog = el.querySelector('#tasks-shortcuts-dialog')!;
    expect(dialog.hasAttribute('is-open')).toBe(true);
    expect(dialog.textContent).toContain('Shift');
    expect(dialog.textContent).toContain('Enter');
    expect(dialog.textContent).toContain('Esc');
    dialog.querySelector<HTMLButtonElement>('#close-tasks-shortcuts')!.click();
    expect(dialog.hasAttribute('is-open')).toBe(false);

    // Select Unpin all cards -> clears pinned cards.
    el.querySelector<HTMLButtonElement>('.tasks-app-menu')!.click();
    el.dispatchEvent(new CustomEvent('options-menu-select', { detail: { itemId: 'unpin-all' } }));
    expect(boardOf(el).querySelector('.board-card.is-pinned')).toBeNull();
  });

  it('lets phase set-current requests through, bubbling reload-request and notification', async () => {
    const el = mountShell(stageInput());
    attachHost(el, snapshotOf());
    const seen = collect(['open-options-menu', 'notification', 'reload-request']);
    boardOf(el).querySelector<HTMLElement>('.phase-menu-btn[data-phase="2"]')!.click();
    boardOf(el).dispatchEvent(
      new CustomEvent('options-menu-select', { detail: { itemId: 'phase-set-current' } })
    );
    await tick();
    seen.stop();
    expect(seen.events.map((event) => event.type)).toEqual([
      'open-options-menu',
      'notification',
      'reload-request',
    ]);
  });
});

describe('<spl-tasks-app> check-in', () => {
  const ONBOARDING = `${BOARD}/briefs/onboarding.md`;
  const LOGIN = `${BOARD}/specs/login.md`;

  function changedBoard(): SharedTaskBoardState {
    const state = structuredClone(BOARD_STATE);
    const [onboarding, login] = state.cards;
    Object.assign(onboarding!, {
      changed: true,
      dirty: true,
      versionColumn: 'todo',
      column: 'done',
    });
    Object.assign(login!, { changed: true, dirty: false });
    state.pool.cards = state.pool.cards.map((card) => ({
      ...card,
      changed: true,
      movedFrom: 'docs/tasks/unassigned/briefs/old-idea.md',
    }));
    state.pool.order = { changed: true };
    state.housekeeping = [
      { path: MANIFEST, kind: 'manifest' },
      { path: 'docs/tasks/stage1/phase2/specs/.gitkeep', kind: 'scaffold' },
    ];
    return state;
  }

  function changedStage(): SharedTaskStageState {
    const board = changedBoard();
    const state = structuredClone(STAGE_STATE);
    state.phases[0]!.cards = board.cards;
    state.pool = board.pool;
    state.housekeeping = board.housekeeping;
    return state;
  }

  const checkIn = (el: TasksApp): void =>
    el.querySelector<HTMLElement>('.tasks-topbar-checkin')!.click();

  it('opens its review on the request’s cards, order file and housekeeping, in its own words', () => {
    const state = changedBoard();
    const el = mountShell(boardInput({ state }));
    checkIn(el);
    const review = reviewOf(el);
    expect(review.isOpen).toBe(true);
    expect(reviewRows(el)).toEqual([
      { checked: true, path: ONBOARDING, label: 'todo → done', group: null },
      { checked: true, path: LOGIN, label: 'content edited', group: null },
      {
        checked: true,
        path: 'docs/tasks/unassigned/briefs/old-idea.md → docs/tasks/unassigned/briefs/idea.md',
        label: 'moved',
        group: null,
      },
      { checked: true, path: state.pool.orderPath, label: 'backlog priority', group: null },
      { checked: true, path: MANIFEST, label: 'pointer / tags', group: null },
      {
        checked: true,
        path: 'docs/tasks/stage1/phase2/specs/.gitkeep',
        label: 'new folder',
        group: null,
      },
    ]);
    expect(review.querySelector<HTMLInputElement>('.checkin-review-title')!.value).toBe(
      `Tasks check-in: ${state.board.label}`
    );
    const shown = review.textContent!.toLowerCase();
    expect(shown).toContain('check in');
    expect(shown).not.toContain('commit');
    expect(shown).not.toContain('pull request');
  });

  it('groups a stage’s rows by phase, the pool and config apart', () => {
    const el = mountShell(stageInput({ state: changedStage() }));
    checkIn(el);
    expect(reviewRows(el).map((row) => [row.group, row.label])).toEqual([
      ['Phase 1', 'todo → done'],
      ['Phase 1', 'content edited'],
      ['Phase 2', 'new folder'],
      ['Pool & config', 'moved'],
      ['Pool & config', 'backlog priority'],
      ['Pool & config', 'pointer / tags'],
    ]);
    expect(reviewOf(el).querySelector<HTMLInputElement>('.checkin-review-title')!.value).toBe(
      'Tasks check-in: Stage 1'
    );
  });

  it('opens check-in from /backlog titled "Tasks check-in: Backlog"', () => {
    const state = structuredClone(POOL_STATE);
    state.pool.cards = state.pool.cards.map((c) => ({ ...c, changed: true }));
    state.pool.order = { changed: true };
    state.housekeeping = [{ path: MANIFEST, kind: 'manifest' }];
    const el = mountShell(poolInput({ state }));

    checkIn(el);
    expect(reviewOf(el).isOpen).toBe(true);
    expect(reviewOf(el).querySelector<HTMLInputElement>('.checkin-review-title')!.value).toBe(
      'Tasks check-in: Backlog'
    );
    expect(reviewRows(el).map((r) => [r.path, r.label])).toEqual([
      ['docs/tasks/unassigned/briefs/idea.md', 'content edited'],
      [state.pool.orderPath, 'backlog priority'],
      [MANIFEST, 'pointer / tags'],
    ]);
  });

  it('asks `checkin` by path, a moved card’s old path too, with the board and stage as context', async () => {
    const state = changedBoard();
    const el = mountShell(boardInput({ state }));
    const asked: AppOp<TasksElementOps & AppShellOps>[] = [];
    answerOps<TasksElementOps & AppShellOps>(el, (op) => {
      asked.push(op);
      return ok({ status: 'done' });
    });
    checkIn(el);
    const review = reviewOf(el);
    for (const path of [LOGIN, state.pool.orderPath, MANIFEST]) {
      review.querySelector<HTMLInputElement>(`[data-path="${path}"]`)!.click();
    }
    review.querySelector<HTMLButtonElement>('[data-answer="confirm"]')!.click();
    await tick();
    expect(asked).toEqual([
      {
        type: 'checkin',
        paths: [
          ONBOARDING,
          'docs/tasks/unassigned/briefs/idea.md',
          'docs/tasks/unassigned/briefs/old-idea.md',
          'docs/tasks/stage1/phase2/specs/.gitkeep',
        ],
        title: `Tasks check-in: ${state.board.label}`,
        context: { boardPath: BOARD, stage: null },
      },
    ]);
    expect(review.isOpen).toBe(false);
    expect(boardOf(el).querySelector('.card-badge--checkin-pending')).toBeNull();
  });

  it('after `started`, marks the paths in flight until the host says it settled', async () => {
    const el = mountShell(boardInput({ state: changedBoard() }));
    answerOps<AppShellOps>(el, () => ok({ status: 'started', message: 'Checking in…' }));
    checkIn(el);
    const review = reviewOf(el);
    review.querySelector<HTMLInputElement>(`[data-path="${LOGIN}"]`)!.click();
    review.querySelector<HTMLButtonElement>('[data-answer="confirm"]')!.click();
    await tick();
    const pending = (): string[] =>
      [...boardOf(el).querySelectorAll('.card-badge--checkin-pending')].map(
        (badge) => badge.closest<HTMLElement>('[data-path]')!.dataset.path!
      );
    expect(pending()).toEqual([ONBOARDING]);
    expect(pending()).not.toContain(LOGIN);
    el.checkinSettled();
    expect(pending()).toEqual([]);
  });

  it('follows the state set again while it is open, keeping the checks', () => {
    const state = changedBoard();
    const el = mountShell(boardInput({ state }));
    checkIn(el);
    reviewOf(el).querySelector<HTMLInputElement>(`[data-path="${ONBOARDING}"]`)!.click();
    const next = structuredClone(state);
    next.housekeeping = [];
    next.pool.order = { changed: false };
    el.setState(boardInput({ state: next }));
    expect(reviewRows(el).map((row) => [row.path, row.checked])).toEqual([
      [ONBOARDING, false],
      [LOGIN, true],
      ['docs/tasks/unassigned/briefs/old-idea.md → docs/tasks/unassigned/briefs/idea.md', true],
    ]);
  });

  it('takes the host’s words and branch', () => {
    const words = { ...TASKS_CHECKIN_WORDS, heading: 'Commit', confirm: 'Commit' };
    const el = mountShell(
      boardInput({
        state: changedBoard(),
        checkin: { words, branch: { current: null, offerNew: true } },
      })
    );
    checkIn(el);
    const review = reviewOf(el);
    expect(review.querySelector('[data-answer="confirm"]')!.textContent).toBe('Commit');
    expect(review.querySelector('.checkin-review-detached')).not.toBeNull();
  });
});

describe('<spl-tasks-app> in-app card editor, split/in-place layout, lazy content & ?card= URL state', () => {
  const ONBOARDING = `${BOARD}/briefs/onboarding.md`;
  const LOGIN = `${BOARD}/specs/login.md`;
  const IDEA = 'docs/tasks/unassigned/briefs/idea.md';

  const setViewportWidth = (width: number): void => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: width,
    });
    window.dispatchEvent(new Event('resize'));
  };

  const editorPaneOf = (el: HTMLElement): CardEditorPane =>
    el.querySelector<CardEditorPane>('spl-card-editor-pane')!;

  const backlogOf = (el: HTMLElement): TasksBacklog =>
    el.querySelector<TasksBacklog>('spl-tasks-backlog')!;

  const workspaceOf = (el: HTMLElement): HTMLElement =>
    el.querySelector<HTMLElement>('.tasks-workspace')!;

  const emitEdit = (el: HTMLElement, content: string): void => {
    editorPaneOf(el)
      .querySelector('md-editor')!
      .dispatchEvent(new CustomEvent('content-change', { detail: { content } }));
  };

  it('opens in-app editor from Stage Matrix edit-card, saves via write-card-file, re-projects card & Check-in count, and allows malformed frontmatter', async () => {
    setViewportWidth(1280);
    const snap = snapshotOf();
    const el = mountShell(stageInput());
    const asked = attachHost(el, snap);
    const seen = collect(['navigate']);

    // Trigger Edit via card click -> header Edit button.
    boardOf(el).querySelector<HTMLElement>(`[data-path="${ONBOARDING}"] .card-main-row`)!.click();
    boardOf(el)
      .querySelector<HTMLButtonElement>(`[data-action="edit-card"][data-path="${ONBOARDING}"]`)!
      .click();
    await tick();
    seen.stop();

    expect(asked).toContainEqual({ type: 'read-card-file', path: ONBOARDING });
    expect(seen.events.map((e) => (e as CustomEvent).detail.href)).toEqual([
      `${PATH_BASE}/stage/1?card=${encodeURIComponent(ONBOARDING)}`,
    ]);

    const pane = editorPaneOf(el);
    expect(pane.hidden).toBe(false);
    expect(workspaceOf(el).dataset.layout).toBe('split');
    expect(pane.querySelector('.card-editor-title')?.textContent).toBe('Onboarding');
    expect(pane.querySelector('.card-editor-path')?.textContent).toBe(ONBOARDING);
    expect(pane.querySelector<HTMLButtonElement>('[data-action="tab-changes"]')?.disabled).toBe(
      true
    );
    expect(
      boardOf(el).querySelector(`[data-path="${ONBOARDING}"]`)?.classList.contains('is-open-doc')
    ).toBe(true);

    // Edit title & body, check Changes diff tab, then save with ⌘S.
    const updated = card(
      ['column: todo', 'title: Onboarding v2', 'tags: [apps]'],
      '# Onboarding v2\n\nUpdated body summary.'
    );
    emitEdit(el, updated);
    expect(pane.isDirty).toBe(true);
    expect(pane.querySelector('.card-editor-unsaved')).not.toBeNull();
    expect(pane.querySelector<HTMLButtonElement>('[data-action="tab-changes"]')?.disabled).toBe(
      false
    );

    pane.querySelector<HTMLButtonElement>('[data-action="tab-changes"]')!.click();
    const diffEl = pane.querySelector<CodeDiff>('code-diff')!;
    expect(diffEl.getAttribute('language')).toBe('markdown');
    expect(diffEl.getContents()).toEqual({ left: FILES[ONBOARDING], right: updated });

    pane.querySelector<HTMLButtonElement>('[data-action="tab-edit"]')!.click();
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 's', metaKey: true, bubbles: true, cancelable: true })
    );
    await tick();
    await tick();

    expect(asked).toContainEqual({ type: 'write-card-file', path: ONBOARDING, content: updated });
    expect(pane.isDirty).toBe(false);
    expect(pane.querySelector('.card-editor-title')?.textContent).toBe('Onboarding v2');
    expect(cardTitles(el)).toContain('Onboarding v2');
    expect(el.querySelector('.tasks-topbar-checkin')?.textContent).toBe('Check in (1)');

    // Saving an unknown column is allowed and re-projects into needs-attention.
    const broken = card(['column: nonexistent', 'title: Onboarding v2'], '# Broken col');
    emitEdit(el, broken);
    pane.querySelector<HTMLButtonElement>('[data-action="save"]')!.click();
    await tick();
    await tick();

    expect(pane.isDirty).toBe(false);
    expect(boardOf(el).querySelector('.board-attention')).not.toBeNull();
  });

  it('opens in-app editor on /backlog with narrow in-place full view and Back to Backlog restoring selection & filters', async () => {
    setViewportWidth(900);
    const snap = snapshotOf();
    const el = mountShell(poolInput());
    attachHost(el, snap);

    // Select backlog card and open Edit.
    backlogOf(el).querySelector<HTMLElement>(`[data-path="${IDEA}"] .card-main-row`)!.click();
    backlogOf(el)
      .querySelector<HTMLButtonElement>(`[data-action="edit-card"][data-path="${IDEA}"]`)!
      .click();
    await tick();

    const pane = editorPaneOf(el);
    expect(workspaceOf(el).dataset.layout).toBe('in-place');
    expect(el.querySelector<HTMLElement>('.tasks-header-section')?.hidden).toBe(true);
    expect(backlogOf(el).hidden).toBe(true);
    expect(pane.hidden).toBe(false);
    expect(pane.querySelector('.card-editor-back')?.textContent?.trim()).toBe('Back to Backlog');
    expect(pane.querySelector('[data-action="toggle-expand"]')).toBeNull();

    // Closing returns to Backlog with header & selected card restored.
    const seen = collect(['navigate']);
    pane.querySelector<HTMLButtonElement>('.card-editor-back')!.click();
    seen.stop();

    expect(workspaceOf(el).dataset.layout).toBe('board');
    expect(el.querySelector<HTMLElement>('.tasks-header-section')?.hidden).toBe(false);
    expect(backlogOf(el).hidden).toBe(false);
    expect(pane.hidden).toBe(true);
    expect(
      backlogOf(el).querySelector(`[data-path="${IDEA}"]`)?.classList.contains('selected')
    ).toBe(true);
    expect(seen.events.map((e) => (e as CustomEvent).detail.href)).toEqual([
      `${PATH_BASE}/backlog`,
    ]);
  });

  it('switches automatically at 1100px breakpoint, supports ⤢/⤡ expand toggle, and restores Phase/Tag filter & selection on Back', async () => {
    setViewportWidth(1280);
    const snap = snapshotOf();
    const el = mountShell(
      stageInput({
        extras: extrasFor({ stage: 1, phase: 1 }, 'docs/tasks', 1),
      })
    );
    attachHost(el, snap);

    // Apply tag filter `apps` and select Onboarding.
    filterOf(el).querySelector<HTMLButtonElement>('.tasks-filter-toggle')!.click();
    const input = filterOf(el).querySelector<HTMLInputElement>('.tasks-filter-input')!;
    input.value = 'apps';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    filterOf(el).querySelector<HTMLButtonElement>('[data-action="apply"]')!.click();
    boardOf(el).querySelector<HTMLElement>(`[data-path="${ONBOARDING}"] .card-main-row`)!.click();

    const seenOpen = collect(['navigate']);
    boardOf(el).dispatchEvent(
      new CustomEvent(EDIT_CARD_EVENT, {
        detail: { path: ONBOARDING },
        bubbles: true,
        composed: true,
      })
    );
    await tick();
    seenOpen.stop();

    // Preserves ?phase=1 alongside ?card=.
    expect(seenOpen.events.map((e) => (e as CustomEvent).detail.href)).toEqual([
      `${PATH_BASE}/stage/1?phase=1&card=${encodeURIComponent(ONBOARDING)}`,
    ]);
    expect(workspaceOf(el).dataset.layout).toBe('split');
    expect(el.querySelector<HTMLElement>('.tasks-header-section')?.hidden).toBe(false);

    // Click expand toggle -> in-place full view hiding header and board.
    editorPaneOf(el).querySelector<HTMLButtonElement>('[data-action="toggle-expand"]')!.click();
    expect(workspaceOf(el).dataset.layout).toBe('in-place');
    expect(el.querySelector<HTMLElement>('.tasks-header-section')?.hidden).toBe(true);
    expect(boardOf(el).hidden).toBe(true);
    expect(editorPaneOf(el).querySelector('.card-editor-back')?.textContent?.trim()).toBe(
      'Back to Stage 1'
    );

    // Collapse back to split.
    editorPaneOf(el).querySelector<HTMLButtonElement>('[data-action="toggle-expand"]')!.click();
    expect(workspaceOf(el).dataset.layout).toBe('split');
    expect(boardOf(el).hidden).toBe(false);

    // Resize below 1100px -> automatically switches to in-place.
    setViewportWidth(1000);
    expect(workspaceOf(el).dataset.layout).toBe('in-place');
    expect(el.querySelector<HTMLElement>('.tasks-header-section')?.hidden).toBe(true);

    // Press Escape while clean -> closes editor, preserves Stage, Phase filter, Tag filter, and selected card!
    const seenClose = collect(['navigate']);
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    );
    seenClose.stop();

    expect(workspaceOf(el).dataset.layout).toBe('board');
    expect(seenClose.events.map((e) => (e as CustomEvent).detail.href)).toEqual([
      `${PATH_BASE}/stage/1?phase=1`,
    ]);
    expect(cardTitles(el)).toEqual(['Onboarding']);
    expect(boardOf(el).querySelectorAll('tr.phase-header-row')).toHaveLength(1);
    expect(
      boardOf(el).querySelector(`[data-path="${ONBOARDING}"]`)?.classList.contains('selected')
    ).toBe(true);
  });

  it('supports dragging the vertical splitter clamped to 28%–72% and double-clicking to reset to 54%', async () => {
    setViewportWidth(1280);
    const snap = snapshotOf();
    const el = mountShell(stageInput());
    attachHost(el, snap);

    boardOf(el).dispatchEvent(
      new CustomEvent(EDIT_CARD_EVENT, {
        detail: { path: ONBOARDING },
        bubbles: true,
        composed: true,
      })
    );
    await tick();

    const ws = workspaceOf(el);
    const divider = el.querySelector<HTMLElement>('.tasks-split-divider')!;
    expect(divider.hidden).toBe(false);
    expect(divider.getAttribute('role')).toBe('separator');
    expect(divider.getAttribute('aria-orientation')).toBe('vertical');
    expect(ws.style.getPropertyValue('--tasks-split-left')).toBe('54%');

    // Mock workspace bounds (0..1000px wide) so clientX directly maps to percent.
    ws.getBoundingClientRect = () =>
      ({
        left: 0,
        width: 1000,
        top: 0,
        right: 1000,
        bottom: 600,
        height: 600,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;

    divider.dispatchEvent(
      new MouseEvent('pointerdown', { clientX: 540, button: 0, bubbles: true })
    );
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 900, bubbles: true }));
    expect(ws.style.getPropertyValue('--tasks-split-left')).toBe('72%');
    expect(divider.getAttribute('aria-valuenow')).toBe('72');

    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 100, bubbles: true }));
    expect(ws.style.getPropertyValue('--tasks-split-left')).toBe('28%');
    expect(divider.getAttribute('aria-valuenow')).toBe('28');

    document.dispatchEvent(new MouseEvent('pointerup', { clientX: 100, bubbles: true }));
    expect(divider.classList.contains('is-dragging')).toBe(false);

    // Double-click resets to 54%.
    divider.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(ws.style.getPropertyValue('--tasks-split-left')).toBe('54%');
    expect(divider.getAttribute('aria-valuenow')).toBe('54');
  });

  it('guards unsaved edits with <modal-dialog> offering Keep editing, Discard changes, and Save & continue', async () => {
    setViewportWidth(1280);
    const snap = snapshotOf();
    const el = mountShell(stageInput());
    const asked = attachHost(el, snap);

    boardOf(el).dispatchEvent(
      new CustomEvent(EDIT_CARD_EVENT, {
        detail: { path: ONBOARDING },
        bubbles: true,
        composed: true,
      })
    );
    await tick();

    const edited = card(['column: todo', 'title: Dirty edit'], '# Dirty edit');
    emitEdit(el, edited);

    // 1. Attempting to close opens guard; "Keep editing" keeps editor open & dirty.
    editorPaneOf(el).querySelector<HTMLButtonElement>('[data-action="close"]')!.click();
    const dialog = el.querySelector<ModalDialog>('#tasks-unsaved-dialog')!;
    expect(dialog.isOpen).toBe(true);
    dialog.querySelector<HTMLButtonElement>('#tasks-unsaved-keep')!.click();
    expect(dialog.isOpen).toBe(false);
    expect(editorPaneOf(el).hidden).toBe(false);
    expect(editorPaneOf(el).isDirty).toBe(true);

    // 2. Switching to another card opens guard; "Discard changes" switches to Login without saving.
    boardOf(el).dispatchEvent(
      new CustomEvent(EDIT_CARD_EVENT, { detail: { path: LOGIN }, bubbles: true, composed: true })
    );
    expect(dialog.isOpen).toBe(true);
    dialog.querySelector<HTMLButtonElement>('#tasks-unsaved-discard')!.click();
    await tick();

    expect(asked.some((op) => op.type === 'write-card-file')).toBe(false);
    expect(editorPaneOf(el).cardPath).toBe(LOGIN);
    expect(editorPaneOf(el).isDirty).toBe(false);

    // 3. Edit Login and click a nav link -> "Save & continue" saves first, then navigates!
    const editedLogin = card(['column: done', 'title: Login v2'], '# Login v2');
    emitEdit(el, editedLogin);
    const seenNav = collect(['navigate']);
    const backlogLink = stripOf(el).querySelector<HTMLAnchorElement>('.tasks-tab--backlog a')!;
    click(backlogLink);
    expect(dialog.isOpen).toBe(true);
    expect(seenNav.events).toHaveLength(0);

    dialog.querySelector<HTMLButtonElement>('#tasks-unsaved-save')!.click();
    await tick();
    await tick();
    seenNav.stop();

    expect(asked).toContainEqual({ type: 'write-card-file', path: LOGIN, content: editedLogin });
    expect(editorPaneOf(el).hidden).toBe(true);
    expect(seenNav.events.map((e) => (e as CustomEvent).detail.href)).toEqual([
      `${PATH_BASE}/backlog`,
    ]);
  });

  it('answers card-content-request via read-card-file with caching and refreshes resized pinned cards on Save', async () => {
    setViewportWidth(1280);
    window.localStorage.setItem(`spl-tasks:pins:${PATH_BASE}`, JSON.stringify([ONBOARDING]));
    window.localStorage.setItem(
      `spl-tasks:pin-heights:${PATH_BASE}`,
      JSON.stringify({ [ONBOARDING]: 160 })
    );
    const snap = snapshotOf();
    let asked: AppOp<TasksElementOps & AppShellOps>[] = [];
    const el = mountShell(stageInput(), (shell) => {
      asked = attachHost(shell, snap);
    });
    await tick();

    // Hydrating a pinned custom-height card triggers one lazy read-card-file and renders full content.
    expect(asked.filter((op) => op.type === 'read-card-file')).toHaveLength(1);

    // A second request for the same path hits the shell's cache without another host op.
    boardOf(el).dispatchEvent(
      new CustomEvent(CARD_CONTENT_REQUEST_EVENT, {
        detail: { path: ONBOARDING },
        bubbles: true,
        composed: true,
      })
    );
    await tick();
    expect(asked.filter((op) => op.type === 'read-card-file')).toHaveLength(1);

    // Open in editor and save new content -> updates cache & refreshes resized pinned card live!
    boardOf(el).dispatchEvent(
      new CustomEvent(EDIT_CARD_EVENT, {
        detail: { path: ONBOARDING },
        bubbles: true,
        composed: true,
      })
    );
    await tick();
    const updated = card(
      ['column: todo', 'title: Onboarding', 'tags: [apps]'],
      '# Onboarding\n\n## Fresh section\n\nRefreshed body content.'
    );
    emitEdit(el, updated);
    editorPaneOf(el).querySelector<HTMLButtonElement>('[data-action="save"]')!.click();
    await tick();
    await tick();

    expect(
      boardOf(el).querySelector(`[data-expanded-content="${ONBOARDING}"]`)?.textContent
    ).toContain('Refreshed body content.');
  });

  it('restores open card & board selection on reload from extras.openCardPath and closes on browser Back', async () => {
    setViewportWidth(1280);
    const snap = snapshotOf();
    const baseInput = stageInput({
      extras: { ...extrasFor({ stage: 1, phase: null }), openCardPath: ONBOARDING },
    });
    const seen = collect(['navigate']);
    let asked: AppOp<TasksElementOps & AppShellOps>[] = [];
    const el = mountShell(baseInput, (shell) => {
      asked = attachHost(shell, snap);
    });
    await tick();
    seen.stop();

    // Reloaded with ?card= opens directly without pushing a duplicate navigate event, and selects card on board.
    expect(seen.events).toHaveLength(0);
    expect(asked).toContainEqual({ type: 'read-card-file', path: ONBOARDING });
    expect(editorPaneOf(el).hidden).toBe(false);
    expect(editorPaneOf(el).cardPath).toBe(ONBOARDING);
    expect(
      boardOf(el).querySelector(`[data-path="${ONBOARDING}"]`)?.classList.contains('selected')
    ).toBe(true);

    // Simulate browser Back: host updates extras.openCardPath back to null.
    el.setState(
      stageInput({
        extras: { ...extrasFor({ stage: 1, phase: null }), openCardPath: null },
      })
    );
    expect(editorPaneOf(el).hidden).toBe(true);
    expect(workspaceOf(el).dataset.layout).toBe('board');
    expect(
      boardOf(el).querySelector(`[data-path="${ONBOARDING}"]`)?.classList.contains('is-open-doc')
    ).toBe(false);
  });

  it('syncs clean open card on external state updates without clobbering unsaved editor edits', async () => {
    setViewportWidth(1280);
    const snap = snapshotOf();
    const openExtras = { ...extrasFor({ stage: 1, phase: null }), openCardPath: ONBOARDING };
    const el = mountShell(stageInput({ extras: openExtras }), (shell) => {
      attachHost(shell, snap);
    });
    await tick();

    const pane = editorPaneOf(el);
    expect(pane.currentContent).toBe(FILES[ONBOARDING]);
    expect(pane.isDirty).toBe(false);

    // External agent edits card on disk while editor is clean -> syncs new bytes on setState.
    const externalUpdate = card(
      ['column: in-progress', 'title: Onboarding (agent edit)', 'tags: [apps]'],
      '# Onboarding (agent edit)\n\nUpdated on disk by an agent.'
    );
    snap.files[ONBOARDING] = externalUpdate;
    el.setState(
      stageInput({
        state: tasksCore.project(snap, { type: 'stage', stage: 1 }, {}) as SharedTaskStageState,
        extras: openExtras,
      })
    );
    await tick();

    expect(pane.currentContent).toBe(externalUpdate);
    expect(pane.isDirty).toBe(false);
    expect(pane.querySelector('.card-editor-title')?.textContent).toBe('Onboarding (agent edit)');

    // Now user makes an unsaved local edit, and another external edit lands on disk -> unsaved edit is preserved!
    const localDraft = card(
      ['column: in-progress', 'title: My unsaved edit', 'tags: [apps]'],
      '# My unsaved edit\n\nDo not clobber me.'
    );
    emitEdit(el, localDraft);
    expect(pane.isDirty).toBe(true);

    snap.files[ONBOARDING] = card(
      ['column: done', 'title: Second external edit', 'tags: [apps]'],
      '# Second external edit\n\nShould not clobber.'
    );
    el.setState(
      stageInput({
        state: tasksCore.project(snap, { type: 'stage', stage: 1 }, {}) as SharedTaskStageState,
        extras: openExtras,
      })
    );
    await tick();

    expect(pane.isDirty).toBe(true);
    expect(pane.currentContent).toBe(localDraft);
  });
});

describe('<spl-tasks-app> Stage 9 Phase 5 PR-aware Check-in, per-card push, conflict strip & sync notice', () => {
  const AGENT_PR = {
    number: 356,
    url: 'https://github.com/stillpointlab/surfaces/pull/356',
    branch: 'docs/stage9-phase1-ui-spike',
    headSha: 'e49ca2b8f',
    origin: 'agent' as const,
    commits: 2,
  };
  const CM_PR = {
    number: 359,
    url: 'https://github.com/stillpointlab/surfaces/pull/359',
    branch: 'context-manager/tasks-stage9-excerpt-a12f',
    headSha: '91b4c024c',
    origin: 'cm' as const,
    commits: 1,
  };

  function prStageState() {
    const base = structuredClone(STAGE_STATE);
    const first = base.phases[0]!.cards[0]!;
    const second = base.phases[0]!.cards[1]!;
    const third = base.pool.cards[0]!;
    first.changed = true;
    first.openPrs = [AGENT_PR];
    first.prDiverged = {
      prNumber: AGENT_PR.number,
      branch: AGENT_PR.branch,
      headSha: AGENT_PR.headSha,
      remoteContent: '# Agent version\nFrom PR #356.',
    };
    second.changed = true;
    second.openPrs = [CM_PR];
    third.changed = true;
    return {
      state: { ...base, openPrs: [AGENT_PR, CM_PR] },
      divergedCard: first,
      cmCard: second,
      unattachedCard: third,
    };
  }

  it('opens PR-aware <checkin-review> v2, loads inline diffs via read-card-file, and jumps to conflict view on Resolve…', async () => {
    const { state, divergedCard, cmCard } = prStageState();
    const el = mountShell(stageInput({ state }));
    await el.whenReady();

    const ops: { type: string; [key: string]: unknown }[] = [];
    answerOps<TasksElementOps & AppShellOps>(el, (op) => {
      ops.push(op as { type: string; [key: string]: unknown });
      if (op.type === 'read-card-file') {
        return ok({
          content: '# Local draft\nEdited by Jamie.',
          baseContent: '# Base\nOriginal.',
        });
      }
      if (op.type === 'checkin') {
        return ok({ status: 'done', message: 'Pushed commit.' });
      }
      return ok({});
    });

    el.querySelector<HTMLButtonElement>('.tasks-topbar-checkin')!.click();
    const review = reviewOf(el);
    expect(review.isOpen).toBe(true);
    expect(review.querySelectorAll('.checkin-review-pr-group')).toHaveLength(3);
    expect(review.querySelector('.checkin-review-split-callout')).not.toBeNull();
    expect(review.querySelector('.checkin-review-diverged-callout')).not.toBeNull();

    // Expanding Diff ▾ lazily loads via read-card-file.
    review.querySelector<HTMLButtonElement>(`[data-diff-path="${cmCard.path}"]`)!.click();
    await tick();
    expect(ops.some((op) => op.type === 'read-card-file' && op.path === cmCard.path)).toBe(true);
    expect(review.querySelector(`[data-diff-box="${cmCard.path}"]`)!.textContent).toContain(
      '+ Edited by Jamie.'
    );

    // Clicking Resolve… closes the review and opens the diverged card directly in the conflict strip!
    review.querySelector<HTMLButtonElement>('.checkin-review-resolve-btn')!.click();
    await tick();
    expect(review.isOpen).toBe(false);
    const pane = el.querySelector<CardEditorPane>('spl-card-editor-pane')!;
    expect(pane.cardPath).toBe(divergedCard.path);
    const strip = pane.querySelector<HTMLElement>('.card-editor-conflict-strip')!;
    expect(strip.hidden).toBe(false);
    expect(strip.textContent).toContain('PR #356');
  });

  it('saves unsaved edits then opens Single-Card Push dialog scoped to that card with unified PR picker & refusal handling', async () => {
    const { state, cmCard } = prStageState();
    const el = mountShell(stageInput({ state }));
    const ops: { type: string; [key: string]: unknown }[] = [];
    let refuseNextPush = true;
    answerOps<TasksElementOps & AppShellOps>(el, (op) => {
      ops.push(op as { type: string; [key: string]: unknown });
      if (op.type === 'read-card-file') {
        return ok({
          content: '# Local saved',
          baseContent: '# Base',
        });
      }
      if (op.type === 'write-card-file') {
        return ok({ card: { ...cmCard, changed: true } });
      }
      if (op.type === 'project') {
        return ok({ state });
      }
      if (op.type === 'checkin') {
        if (refuseNextPush) {
          refuseNextPush = false;
          return fail('PR_HEAD_MOVED', 'PR #359 moved ahead on GitHub.');
        }
        return ok({ status: 'done', message: 'Pushed commit to PR #359.' });
      }
      return ok({});
    });
    await el.whenReady();
    el.setState(
      stageInput({
        state,
        extras: { ...stageInput().extras, openCardPath: cmCard.path },
      })
    );
    await tick();

    const pane = el.querySelector<CardEditorPane>('spl-card-editor-pane')!;
    // Make an unsaved edit before clicking Push.
    pane
      .querySelector('md-editor')!
      .dispatchEvent(new CustomEvent('content-change', { detail: { content: '# Local unsaved' } }));
    expect(pane.isDirty).toBe(true);

    const pushBtn = pane.querySelector<HTMLButtonElement>('[data-action="push"]')!;
    expect(pushBtn.textContent?.trim()).toBe('↑ Push to PR #359');
    pushBtn.click();
    await tick();

    // Unsaved edits were saved via write-card-file first!
    expect(
      ops.some(
        (op) =>
          op.type === 'write-card-file' &&
          op.path === cmCard.path &&
          op.content === '# Local unsaved'
      )
    ).toBe(true);

    const pushDialog = el.querySelector<HTMLElement>('.tasks-card-push-dialog')!;
    expect(pushDialog).not.toBeNull();
    expect(pushDialog.textContent).toContain('Only this card will be committed');
    expect(pushDialog.textContent).toContain(
      'PR #359 — context-manager/tasks-stage9-excerpt-a12f (current)'
    );

    // Inline Diff ▾ expands inside the single-card push dialog.
    pushDialog.querySelector<HTMLButtonElement>('[data-action="toggle-diff"]')!.click();
    expect(pushDialog.querySelector('.card-push-inline-diff')!.textContent).toContain(
      '+ # Local unsaved'
    );

    // Redirecting to PR #356 shows quiet redirect warning note, then switch back to #359.
    const prSelect = pushDialog.querySelector<HTMLSelectElement>('.card-push-pr-select')!;
    prSelect.value = '356';
    prSelect.dispatchEvent(new Event('change', { bubbles: true }));
    expect(pushDialog.querySelector('.card-push-redirect-note')!.textContent).toContain(
      'currently tracked on PR #359'
    );
    const freshPrSelect = pushDialog.querySelector<HTMLSelectElement>('.card-push-pr-select')!;
    freshPrSelect.value = '359';
    freshPrSelect.dispatchEvent(new Event('change', { bubbles: true }));

    // First submit hits PR_HEAD_MOVED refusal -> stays open with error & message preserved.
    const msgInput = pushDialog.querySelector<HTMLInputElement>('.card-push-input')!;
    msgInput.value = 'Amend excerpt spec';
    msgInput.dispatchEvent(new Event('input', { bubbles: true }));
    pushDialog.querySelector<HTMLButtonElement>('[data-action="confirm"]')!.click();
    await tick();
    expect(pushDialog.querySelector<HTMLElement>('.card-push-error')!.dataset.code).toBe(
      'PR_HEAD_MOVED'
    );
    expect(pushDialog.querySelector<HTMLInputElement>('.card-push-input')!.value).toBe(
      'Amend excerpt spec'
    );

    // Second submit succeeds and sends checkin scoped strictly to cmCard.path + targetPr.
    pushDialog.querySelector<HTMLButtonElement>('[data-action="confirm"]')!.click();
    await tick();
    const checkinOps = ops.filter((op) => op.type === 'checkin');
    expect(checkinOps).toHaveLength(2);
    expect(checkinOps[1]).toMatchObject({
      type: 'checkin',
      paths: [cmCard.path],
      title: 'Amend excerpt spec',
      targetPr: { mode: 'existing', prNumber: 359 },
    });
  });

  it('sends resolve-pr-conflict on Take PR and Take mine (saving dirty local draft first on Take mine)', async () => {
    const { state, divergedCard } = prStageState();
    const el = mountShell(stageInput({ state }));
    const ops: { type: string; [key: string]: unknown }[] = [];
    answerOps<TasksElementOps & AppShellOps>(el, (op) => {
      ops.push(op as { type: string; [key: string]: unknown });
      if (op.type === 'read-card-file') {
        return ok({ content: '# Local draft', baseContent: '# Base' });
      }
      if (op.type === 'write-card-file') {
        return ok({ card: divergedCard });
      }
      if (op.type === 'resolve-pr-conflict') {
        const clean = { ...divergedCard };
        delete clean.prDiverged;
        clean.changed = false;
        return ok({ card: clean, commitSha: 'abc1234' });
      }
      if (op.type === 'project') {
        return ok({ state });
      }
      return ok({});
    });
    await el.whenReady();
    el.setState(
      stageInput({
        state,
        extras: { ...stageInput().extras, openCardPath: divergedCard.path },
      })
    );
    await tick();

    const pane = el.querySelector<CardEditorPane>('spl-card-editor-pane')!;
    pane
      .querySelector('md-editor')!
      .dispatchEvent(
        new CustomEvent('content-change', { detail: { content: '# My edited version' } })
      );

    pane.querySelector<HTMLButtonElement>('[data-conflict-action="take-mine"]')!.click();
    await tick();
    expect(
      ops.some(
        (op) =>
          op.type === 'write-card-file' &&
          op.path === divergedCard.path &&
          op.content === '# My edited version'
      )
    ).toBe(true);
    expect(ops).toContainEqual({
      type: 'resolve-pr-conflict',
      path: divergedCard.path,
      prNumber: 356,
      resolution: 'take-mine',
    });
  });

  it('shows and dismisses the quiet inline auto-adopt sync notice via extras, refresh reply, and showSyncNotice', async () => {
    const el = mountShell(
      stageInput({
        extras: {
          ...stageInput().extras,
          syncNotice: 'Synced 1 new commit from PR #356.',
        },
      })
    );
    await el.whenReady();

    const notice = () => el.querySelector<HTMLElement>('.tasks-sync-notice')!;
    expect(notice().hidden).toBe(false);
    expect(notice().textContent).toContain('Synced 1 new commit from PR #356.');

    notice().querySelector<HTMLButtonElement>('.tasks-sync-notice-dismiss')!.click();
    expect(notice().hidden).toBe(true);

    // Refresh op carrying syncNotice displays the banner again.
    answerOps<TasksElementOps & AppShellOps>(el, (op) => {
      if (op.type === 'refresh') {
        return ok({ syncNotice: 'Synced 2 new commits from PR #359.' });
      }
      if (op.type === 'project') return ok({ state: structuredClone(STAGE_STATE) });
      return ok({});
    });
    el.querySelector<HTMLButtonElement>('.tasks-refresh')!.click();
    await tick();
    expect(notice().hidden).toBe(false);
    expect(notice().textContent).toContain('Synced 2 new commits from PR #359.');

    el.showSyncNotice(null);
    expect(notice().hidden).toBe(true);
  });
});

describe('<spl-tasks-app> hostile input', () => {
  it.each([
    ['a board', boardInput()],
    ['a stage', stageInput()],
    ['the backlog pool', poolInput()],
    ['the empty state', emptyInput()],
    ['a view it does not know', boardInput({ view: { type: 'calendar' }, state: null })],
  ])('escapes every string of %s', async (_name, input) => {
    const el = mountShell(hostile(input, { except: HOSTILE_EXCEPT }));
    await el.whenReady();
    expectNoHostileMarkup(el);
  });
});

describeAppElementContract<AppShellInput, TasksApp>('spl-tasks-app', {
  state: hostile(boardInput(), { except: HOSTILE_EXCEPT }),
  trigger: (el) => {
    el.querySelector<HTMLElement>('[data-action="new-task"]')!.click();
    const title = el.querySelector<HTMLInputElement>('#new-task-title')!;
    title.value = 'A card';
    title.dispatchEvent(new Event('input', { bubbles: true }));
    el.querySelector<HTMLElement>('#confirm-new-task')!.click();
  },
});
