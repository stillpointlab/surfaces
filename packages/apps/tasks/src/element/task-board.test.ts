// @vitest-environment jsdom
/// <reference lib="dom" />
import { answerOps, fail, ok } from '@stillpointlab/common-format/app';
import { describeAppElementContract } from '@stillpointlab/common-format/testing';
import { renderMarkdown } from '@stillpointlab/md-format/markdown';
import { getPreviewRenderer, setPreviewRenderer } from '@stillpointlab/md-format/preview';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import './task-board.js';
import { parseTagFilter } from '../tagFilter.js';
import { BUILTIN_TASK_KINDS } from '../types.js';

import { CLOSE_REQUEST_EVENT, TaskBoard } from './task-board.js';

import type { SharedTaskBoardState, SharedTaskCard, SharedTaskStageState } from '../types.js';
import type { BoardNavContext, TaskBoardOps } from './task-board.js';
import type { AppOp, Result } from '@stillpointlab/common-format/app';
import type { MdPreview } from '@stillpointlab/md-format/preview';

const INSTANCE_PUBLIC_ID = 'view_board00000001';

const host = vi.fn<(op: AppOp<TaskBoardOps>) => Promise<Result<object>>>();

const P: Record<number, string> = {
  11: 'docs/tasks/stage1/phase1/briefs/idea.md',
  12: 'docs/tasks/stage1/phase1/specs/task_a.md',
  13: 'docs/tasks/stage1/phase1/specs/task_b.md',
  14: 'docs/tasks/stage1/phase2/specs/task_p2.md',
  21: 'docs/tasks/unassigned/briefs/back_idea.md',
  22: 'docs/tasks/unassigned/specs/back_task.md',
  31: 'docs/tasks/stage1/phase1/specs/evil.md',
};
const sel = (id: number): string => `[data-path="${P[id]}"]`;
const idOf = (el: Element): string | null =>
  Object.entries(P).find(([, path]) => path === el.getAttribute('data-path'))?.[0] ?? null;
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const STATE: SharedTaskBoardState = {
  board: {
    path: 'docs/tasks/stage1/phase1',
    label: 'Stage 1 — Phase 1',
    paths: {
      brief: [P[11]],
      spec: [P[12], P[13]],
      spike: [],
      review: [],
      test: [],
    },
  },
  columns: [
    { id: 'briefed', label: 'Briefed' },
    { id: 'in-progress', label: 'In progress' },
    { id: 'done', label: 'Done' },
  ],
  cards: [
    {
      title: 'idea.md',
      path: P[11],
      kind: 'brief',
      column: 'briefed',
      dirty: false,
      changed: false,
      tags: ['infra'],
    },
    {
      title: 'task_a.md',
      frontmatterTitle: 'Implement login flow',
      path: P[12],
      kind: 'spec',
      column: 'in-progress',
      dirty: true,
      changed: true,
      versionColumn: 'briefed',
      tags: ['ui'],
    },
    {
      title: 'task_b.md',
      frontmatterTitle: '<img src=x onerror=alert(1)>',
      path: P[13],
      kind: 'spec',
      column: null,
      parseError: 'frontmatter YAML parse error: bad',
      dirty: false,
      changed: false,
    },
  ],
  pool: {
    path: 'docs/tasks/unassigned',
    orderPath: 'docs/tasks/unassigned/order.yaml',
    cards: [
      {
        title: 'back_idea.md',
        path: P[21],
        kind: 'brief',
        column: null,
        dirty: false,
        changed: false,
      },
      {
        title: 'back_task.md',
        path: P[22],
        kind: 'spec',
        column: null,
        dirty: false,
        changed: true,
      },
    ],
    order: { changed: true },
  },
  tags: ['infra', 'ui'],
  doneColumn: 'done',
  defaultColumn: 'briefed',
  kinds: BUILTIN_TASK_KINDS.map((kind) =>
    kind.id === 'brief' ? { ...kind, template: 'brief.template.md' } : { ...kind }
  ),
  housekeeping: [],
};

const NAV_CONTEXT: BoardNavContext = {
  stages: [
    {
      stage: 1,
      phases: [
        { phase: 1, path: 'docs/tasks/stage1/phase1', label: 'Phase 1' },
        { phase: 2, path: 'docs/tasks/stage1/phase2', label: 'Phase 2' },
        { phase: 3, path: 'docs/tasks/stage1/phase3', label: 'Phase 3' },
      ],
    },
    {
      stage: 2,
      phases: [{ phase: 1, path: 'docs/tasks/stage2/phase1', label: 'Phase 1' }],
    },
  ],
  currentPointer: { stage: 1, phase: 1 },
  doneColumn: 'done',
};

const STAGE_STATE: SharedTaskStageState = {
  stage: 1,
  columns: STATE.columns,
  kinds: STATE.kinds,
  phases: [
    {
      phase: 1,
      path: 'docs/tasks/stage1/phase1',
      label: 'Phase 1',
      cards: STATE.cards,
    },
    {
      phase: 2,
      path: 'docs/tasks/stage1/phase2',
      label: 'Phase 2',
      cards: [
        {
          title: 'task_p2.md',
          frontmatterTitle: 'Phase 2 spec',
          path: P[14],
          kind: 'spec',
          column: 'briefed',
          dirty: false,
          changed: false,
          tags: ['infra', 'ui'],
        },
      ],
    },
    {
      phase: 3,
      path: 'docs/tasks/stage1/phase3',
      label: 'Phase 3',
      cards: [],
    },
  ],
  pool: STATE.pool,
  housekeeping: [],
  tags: ['infra', 'ui'],
  defaultColumn: 'briefed',
  doneColumn: 'done',
};

const mount = (state: SharedTaskBoardState = STATE): TaskBoard => {
  const el = document.createElement('spl-task-board') as TaskBoard;
  el.setAttribute('storage-key', INSTANCE_PUBLIC_ID);
  document.body.appendChild(el);
  el.navContext = NAV_CONTEXT;
  el.setState(copy(state));
  return el;
};

const mountStage = (
  state: SharedTaskStageState = STAGE_STATE,
  nav: BoardNavContext | null = NAV_CONTEXT
): TaskBoard => {
  const el = document.createElement('spl-task-board') as TaskBoard;
  el.setAttribute('storage-key', INSTANCE_PUBLIC_ID);
  el.setAttribute('variant', 'stage');
  document.body.appendChild(el);
  el.navContext = nav;
  el.setStageState(copy(state));
  return el;
};

const pointer = (type: string, x: number): MouseEvent =>
  new MouseEvent(type, { clientX: x, clientY: 10, bubbles: true, button: 0 });

const dragTo = (card: Element, target: Element): void => {
  (document as { elementFromPoint?: unknown }).elementFromPoint = vi.fn().mockReturnValue(target);
  card.dispatchEvent(pointer('pointerdown', 10));
  document.dispatchEvent(pointer('pointermove', 60));
  document.dispatchEvent(pointer('pointermove', 150));
  document.dispatchEvent(pointer('pointerup', 150));
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
};

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('TaskBoard component', () => {
  let stopHost: () => void = () => {};
  beforeEach(() => {
    host.mockImplementation(() => new Promise(() => {}));
    stopHost = answerOps<TaskBoardOps>(document, (op) => host(op));
  });
  afterEach(() => {
    stopHost();
    document.body.innerHTML = '';
    window.localStorage.clear();
    host.mockReset();
    delete (document as { elementFromPoint?: unknown }).elementFromPoint;
  });

  it('exposes the state it was given via boardState, and settles', async () => {
    const el = mount();
    await el.whenReady();
    expect(el.hasAttribute('ready')).toBe(true);
    expect(el.boardState?.board.path).toBe(STATE.board.path);
    expect(el.boardState?.defaultColumn).toBe('briefed');
    expect(el.boardState?.doneColumn).toBe('done');
  });

  it('renders a single-board unified table without the retired pool sidebar or old tag filter bar', () => {
    const el = mount();
    expect(el.querySelector('table.sheet-matrix')).not.toBeNull();
    const headerIds = [...el.querySelectorAll('table.sheet-matrix thead th')].map((th) =>
      th.getAttribute('data-column-id')
    );
    expect(headerIds).toEqual(['briefed', 'in-progress', 'done']);
    expect(el.querySelector('.board-pool-sidebar')).toBeNull();
    expect(el.querySelector('.board-pool-toggle')).toBeNull();
    expect(el.querySelector('.board-filter')).toBeNull();
  });

  it('places cards in their column cells, quiet "—" in empty cells, and null-column cards in needs-attention', () => {
    const el = mount();
    const inColumn = (id: string) =>
      [...el.querySelectorAll(`td[data-column-id="${id}"] .board-card`)].map((c) => idOf(c));
    expect(inColumn('briefed')).toEqual(['11']);
    expect(inColumn('in-progress')).toEqual(['12']);
    expect(inColumn('done')).toEqual([]);
    expect(el.querySelector('td[data-column-id="done"] .sheet-empty-cell')?.textContent).toBe('—');
    const attention = [...el.querySelectorAll('.board-attention .board-card')].map((c) => idOf(c));
    expect(attention).toEqual(['13']);
  });

  it('renders 1-line compact cards hiding tag chips and repeated filenames into the tooltip', () => {
    const el = mount();
    expect(el.querySelector('.card-tag')).toBeNull();
    expect(el.querySelector('.card-path')).toBeNull();

    const card12 = el.querySelector<HTMLElement>(sel(12))!;
    expect(card12.querySelector('.card-title')?.textContent?.trim()).toBe('Implement login flow');
    expect(card12.querySelector('.card-badge--kind')?.textContent?.trim()).toBe('sp');
    expect(card12.getAttribute('data-kind')).toBe('spec');
    expect(card12.getAttribute('title')).toContain('Implement login flow');
    expect(card12.getAttribute('title')).toContain(P[12]);
    expect(card12.getAttribute('title')).toContain('Kind: spec | Tags: ui');

    const card11 = el.querySelector<HTMLElement>(sel(11))!;
    expect(card11.querySelector('.card-title')?.textContent?.trim()).toBe('idea.md');
    expect(card11.querySelector('.card-badge--kind')?.textContent?.trim()).toBe('b');
    expect(card11.getAttribute('title')).toContain('Tags: infra');
  });

  it('renders compact status indicators: dirty, error, warning, blocked, pr, prState, completed', () => {
    const state: SharedTaskBoardState = {
      ...STATE,
      cards: STATE.cards.map((c) =>
        c.path === P[11]
          ? {
              ...c,
              warning: 'ignored column',
              blocked: 'waiting on review',
              pr: '388',
              prState: 'merged' as const,
              completed: '2026-12-01',
            }
          : c.path === P[12]
            ? { ...c, pr: 'https://github.com/o/r/pull/9', prState: 'open' as const }
            : c
      ),
    };
    const el = mount(state);
    expect(el.querySelector(`${sel(11)} .card-badge--warn`)?.getAttribute('title')).toBe(
      'ignored column'
    );
    expect(el.querySelector(`${sel(11)} .card-badge--blocked`)?.getAttribute('title')).toBe(
      'waiting on review'
    );
    expect(el.querySelector(`${sel(11)} .card-badge--blocked`)?.textContent).toBe('⛔');
    expect(el.querySelector(`${sel(11)} .card-badge--completed`)?.textContent).toBe('✓');
    const merged = el.querySelector(`${sel(11)} .card-badge--meta-pr`)!;
    expect(merged.classList.contains('card-badge--meta-pr-merged')).toBe(true);
    expect(merged.textContent).toBe('#388');
    const open = el.querySelector(`${sel(12)} a.card-badge--meta-pr`)!;
    expect(open.classList.contains('card-badge--meta-pr-open')).toBe(true);
    expect(el.querySelector(`${sel(12)} .card-badge--dirty`)?.textContent).toBe('●');
    expect(el.querySelector(`${sel(13)} .card-badge--error`)?.textContent).toBe('!');
  });

  it('escapes untrusted card titles and attributes safely via common-format/html', () => {
    const el = mount({
      ...STATE,
      cards: [
        ...STATE.cards,
        {
          title: 'evil.md',
          path: P[31],
          kind: 'spec',
          column: 'briefed',
          dirty: false,
          changed: false,
          blocked: '" data-hijacked="yes',
          pr: 'https://x" style="position:fixed',
        },
      ],
    });
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector(`${sel(13)} .card-title`)?.textContent).toContain(
      '<img src=x onerror=alert(1)>'
    );
    const badge = el.querySelector(`${sel(31)} .card-badge--blocked`)!;
    expect(badge.getAttribute('title')).toBe('" data-hijacked="yes');
    expect(badge.getAttribute('data-hijacked')).toBeNull();
    const link = el.querySelector(`${sel(31)} a.card-badge--meta-pr`)!;
    expect(link.getAttribute('href')).toBe('https://x" style="position:fixed');
    expect(link.getAttribute('style')).toBeNull();
  });

  it('replaces a stale check-in PR chip with PR… while check-in is in flight', () => {
    const el = mount({
      ...STATE,
      cards: STATE.cards.map((c) =>
        c.path === P[11] ? { ...c, checkinPrUrl: 'https://github.com/o/r/pull/7' } : c
      ),
    });
    expect(el.querySelector(`${sel(11)} a.card-badge--pr`)?.getAttribute('href')).toBe(
      'https://github.com/o/r/pull/7'
    );
    el.markCheckinInFlight([P[11]]);
    expect(el.querySelector(`${sel(11)} .card-badge--checkin-pending`)?.textContent).toBe('PR…');
    el.clearCheckinInFlight();
    expect(el.querySelector(`${sel(11)} a.card-badge--pr`)).not.toBeNull();
  });

  it('expands a card inline on single click, collapses on second click, and dispatches edit-card from header Edit button', () => {
    const state: SharedTaskBoardState = {
      ...STATE,
      cards: STATE.cards.map((c) =>
        c.path === P[12]
          ? {
              ...c,
              excerpt: [{ text: 'Goal', bold: true }, { text: 'Implement passwordless login.' }],
            }
          : c
      ),
    };
    const el = mount(state);
    const editEvents: { path: string }[] = [];
    el.addEventListener('edit-card', (e) => {
      editEvents.push((e as CustomEvent).detail as { path: string });
    });

    // Single click selects and expands inline with bold-heading excerpt, pills, tags, and header SVG Edit + Pin icons.
    (el.querySelector(sel(12)) as HTMLElement).click();
    const expanded = el.querySelector<HTMLElement>(sel(12))!;
    expect(expanded.classList.contains('selected')).toBe(true);
    expect(expanded.classList.contains('is-expanded')).toBe(true);
    expect(expanded.querySelector('.card-excerpt strong')?.textContent).toBe('Goal');
    expect(expanded.querySelector('.card-excerpt')?.textContent).toContain(
      'Implement passwordless login.'
    );
    expect(expanded.querySelector('.meta-pill--kind')?.textContent).toBe('Spec');
    expect(expanded.querySelector('.meta-pill--warning')?.textContent).toContain('Local draft');
    expect(expanded.querySelector('.card-tag')?.textContent).toBe('ui');
    expect(expanded.querySelector('.card-detail-footer')).toBeNull();
    expect(expanded.querySelector('.card-path')).toBeNull();
    expect(expanded.querySelector('.card-edit-btn spl-icon')?.getAttribute('icon-name')).toBe(
      'edit-pencil'
    );
    expect(expanded.querySelector('.card-pin-btn spl-icon')?.getAttribute('icon-name')).toBe('pin');

    // Header Edit icon dispatches edit-card.
    expanded.querySelector<HTMLButtonElement>('.card-edit-btn')!.click();
    expect(editEvents).toEqual([{ path: P[12] }]);

    // Clicking the selected card row again collapses it (no synthetic double-click).
    (el.querySelector(`${sel(12)} .card-main-row`) as HTMLElement).click();
    expect(el.querySelector(sel(12))?.classList.contains('selected')).toBe(false);
    expect(el.querySelector(sel(12))?.classList.contains('is-expanded')).toBe(false);
    expect(editEvents).toHaveLength(1);
  });

  it('renders a failure message and stays pending until it has state', () => {
    const el = document.createElement('spl-task-board') as TaskBoard;
    document.body.appendChild(el);
    expect(el.querySelector('.board-empty')).not.toBeNull();
    expect(el.hasAttribute('ready')).toBe(false);
  });

  describe('tracked cards (ADR-0023)', () => {
    const TRACKED_PATH = 'docs/tasks/stage1/phase1/specs/task_c.md';
    const tracked: SharedTaskCard = {
      tracked: true,
      title: 'task_c.md',
      frontmatterTitle: 'Tracked spec',
      path: TRACKED_PATH,
      kind: 'spec',
      column: 'briefed',
      dirty: false,
      changed: false,
      tags: ['infra'],
    };
    const withTracked = (): SharedTaskBoardState => ({
      ...STATE,
      cards: [...STATE.cards, tracked],
    });
    const trackedCard = (el: TaskBoard): HTMLElement =>
      el.querySelector('.board-card--tracked') as HTMLElement;

    it('renders tracked cards with a repo badge, expands on single click, and dispatches edit-card', () => {
      const el = mount(withTracked());
      expect(trackedCard(el).querySelector('.card-title')?.textContent).toBe('Tracked spec');
      expect(trackedCard(el).querySelector('.card-badge--tracked')?.textContent).toBe('repo');

      // Single-click selects and expands tracked cards inline (no tracked-preview modal).
      trackedCard(el).click();
      expect(trackedCard(el).classList.contains('selected')).toBe(true);
      expect(trackedCard(el).classList.contains('is-expanded')).toBe(true);
      expect(trackedCard(el).querySelector('.meta-pill--tracked')?.textContent).toBe(
        'Tracked in repo'
      );
      expect(el.querySelector('.tracked-preview')).toBeNull();
      expect(host).not.toHaveBeenCalled();

      const edits: { path: string }[] = [];
      el.addEventListener('edit-card', (e) => edits.push((e as CustomEvent).detail));
      trackedCard(el).querySelector<HTMLButtonElement>('.card-edit-btn')!.click();
      expect(edits).toEqual([{ path: TRACKED_PATH }]);
    });

    it('dragging a tracked card across cells sends move and settles on the linked card', async () => {
      const el = mount(withTracked());
      host.mockResolvedValue(
        ok({ card: { ...tracked, tracked: undefined, column: 'in-progress' } })
      );
      const cell = el.querySelector('td[data-column-id="in-progress"]')!;
      dragTo(trackedCard(el), cell);
      await flush();
      await flush();

      expect(host).toHaveBeenCalledWith({
        type: 'move',
        path: TRACKED_PATH,
        column: 'in-progress',
      });
      const moved = el.querySelector(
        `td[data-column-id="in-progress"] [data-path="${TRACKED_PATH}"]`
      );
      expect(moved?.classList.contains('board-card--tracked')).toBe(false);
    });
  });

  describe('Unified Sheet Matrix stage view', () => {
    it('renders single <thead> with live column totals, full-width colspan Phase rows, ★ current, and collapsed empty phase rows', () => {
      const el = mountStage();
      const theadHeaders = [...el.querySelectorAll('table.sheet-matrix thead th')].map((th) => [
        th.getAttribute('data-column-id'),
        th.querySelector('.column-count')?.textContent,
      ]);
      // Briefed: P1 idea.md + P2 task_p2.md = 2; In progress: P1 task_a.md = 1; Done: 0
      expect(theadHeaders).toEqual([
        ['briefed', '2'],
        ['in-progress', '1'],
        ['done', '0'],
      ]);

      const phaseHeaders = [...el.querySelectorAll('tr.phase-header-row')];
      expect(phaseHeaders).toHaveLength(3);
      expect(phaseHeaders[0]!.querySelector('td')!.getAttribute('colspan')).toBe('3');
      expect(phaseHeaders[0]!.querySelector('.phase-header-title')?.textContent).toBe('Phase 1');
      expect(phaseHeaders[0]!.querySelector('.phase-current-badge')?.textContent).toBe('★ current');
      expect(phaseHeaders[1]!.querySelector('.phase-current-badge')).toBeNull();

      // Phase 3 is empty: collapsed to header row only, with data-board-path for drops.
      expect(phaseHeaders[2]!.classList.contains('phase-header-row--empty')).toBe(true);
      expect(phaseHeaders[2]!.getAttribute('data-board-path')).toBe('docs/tasks/stage1/phase3');
      expect(el.querySelectorAll('tr.phase-cards-row')).toHaveLength(2);
    });

    it('filters rendered phases via phaseFilter and updates column totals', () => {
      const el = mountStage();
      el.phaseFilter = 2;
      expect(el.querySelectorAll('tr.phase-header-row')).toHaveLength(1);
      expect(el.querySelector('.phase-header-title')?.textContent).toBe('Phase 2');
      expect(
        el.querySelector('thead th[data-column-id="briefed"] .column-count')?.textContent
      ).toBe('1');
      expect(
        el.querySelector('thead th[data-column-id="in-progress"] .column-count')?.textContent
      ).toBe('0');
    });

    it('filters cards across all phases via tagFilter and updates header/column/phase counts', () => {
      const el = mountStage();
      const parsed = parseTagFilter('(infra AND ui)');
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;

      el.tagFilter = parsed;
      // Only P2 task_p2.md has both infra AND ui.
      expect(
        el.querySelector('thead th[data-column-id="briefed"] .column-count')?.textContent
      ).toBe('1');
      expect(
        el.querySelector('thead th[data-column-id="in-progress"] .column-count')?.textContent
      ).toBe('0');
      expect(
        el.querySelector('tr.phase-header-row[data-phase="1"] .phase-header-count')?.textContent
      ).toBe('0 / 3 cards');
      expect(
        el.querySelector('tr.phase-header-row[data-phase="2"] .phase-header-count')?.textContent
      ).toBe('1 card');
      expect(el.getSummary()).toMatchObject({ visibleCount: 1, totalCount: 4 });
    });

    it('opens the tucked phase ⋯ menu with + New task, + New <kind>, Set as current phase, and Close actions', async () => {
      const el = mountStage();
      let detail: { items: { id: string; disabled?: boolean }[] } | null = null;
      el.addEventListener('open-options-menu', (e) => {
        detail = (e as CustomEvent).detail;
      });

      // Phase 1 is already current → Set current is disabled.
      (el.querySelector('.phase-menu-btn[data-phase="1"]') as HTMLElement).click();
      expect(detail!.items.map((i) => i.id)).toEqual([
        'phase-new-task',
        'phase-new:brief',
        'phase-set-current',
        'phase-close-phase',
        'phase-close-stage',
      ]);
      expect(detail!.items.find((i) => i.id === 'phase-set-current')?.disabled).toBe(true);

      // Phase 2 is not current → Set current is enabled and sends set-current op.
      (el.querySelector('.phase-menu-btn[data-phase="2"]') as HTMLElement).click();
      expect(detail!.items.find((i) => i.id === 'phase-set-current')?.disabled).toBeUndefined();

      host.mockResolvedValueOnce(ok());
      const reloads = vi.fn();
      el.addEventListener('reload-request', reloads);
      el.dispatchEvent(
        new CustomEvent('options-menu-select', { detail: { itemId: 'phase-set-current' } })
      );
      await flush();
      expect(host).toHaveBeenCalledWith({ type: 'set-current', stage: 1, phase: 2 });
      expect(reloads).toHaveBeenCalledOnce();

      // Close phase… dispatches close-request.
      const closeEvents: { kind: string }[] = [];
      el.addEventListener(CLOSE_REQUEST_EVENT, (e) => {
        closeEvents.push((e as CustomEvent).detail);
      });
      (el.querySelector('.phase-menu-btn[data-phase="2"]') as HTMLElement).click();
      el.dispatchEvent(
        new CustomEvent('options-menu-select', { detail: { itemId: 'phase-close-phase' } })
      );
      expect(closeEvents).toEqual([{ kind: 'phase' }]);
    });

    it('offers minimal card ⋯ menu without within-stage Move to column/phase clutter', () => {
      const el = mountStage();
      let items: { id: string; label: string }[] = [];
      el.addEventListener('open-options-menu', (e) => {
        items = (e as CustomEvent).detail.items;
      });
      (el.querySelector(`.card-menu-btn${sel(12)}`) as HTMLElement).click();
      expect(items.map((i) => i.id)).toEqual([
        'edit-card',
        'toggle-pin',
        'set-title',
        'set-tags',
        'move-to-stage',
        'move-file:pool',
      ]);
      expect(items.map((i) => i.label)).toEqual([
        'Edit document',
        'Pin card open',
        'Edit title…',
        'Edit tags…',
        'Move to stage…',
        'Move to Backlog',
      ]);
    });

    it('drags cards within a phase (move), across phases (move-file), and onto collapsed empty phase rows (defaultColumn)', async () => {
      const el = mountStage();
      host.mockImplementation(
        async (op: { type: string; path?: string; column?: string | null }) => {
          if (op.type === 'move') {
            return ok({
              card: { ...STATE.cards[1], column: op.column, dirty: true, changed: true },
            });
          }
          if (op.type === 'move-file') return ok({ card: { path: op.path } });
          if (op.type === 'scan-references') return ok({ references: [] });
          return ok({ stage: copy(STAGE_STATE) });
        }
      );

      // 1. Within Phase 1: drag card 12 from in-progress to done.
      const p1Done = el.querySelector(
        'td[data-board-path="docs/tasks/stage1/phase1"][data-column-id="done"]'
      )!;
      dragTo(el.querySelector(sel(12))!, p1Done);
      await flush();
      expect(host).toHaveBeenCalledWith({ type: 'move', path: P[12], column: 'done' });

      // 2. Across phases: drag card 12 from Phase 1 onto Phase 2 in-progress cell.
      host.mockClear();
      const p2InProgress = el.querySelector(
        'td[data-board-path="docs/tasks/stage1/phase2"][data-column-id="in-progress"]'
      )!;
      dragTo(el.querySelector(sel(12))!, p2InProgress);
      await flush();
      expect(host).toHaveBeenCalledWith({
        type: 'move-file',
        path: P[12],
        target: { boardPath: 'docs/tasks/stage1/phase2', column: 'in-progress' },
      });

      // 3. Collapsed empty phase row: drag card 12 onto Phase 3 header row → defaultColumn ('briefed').
      host.mockClear();
      const p3Empty = el.querySelector('tr.phase-header-row--empty[data-phase="3"]')!;
      dragTo(el.querySelector(sel(12))!, p3Empty);
      await flush();
      expect(host).toHaveBeenCalledWith({
        type: 'move-file',
        path: P[12],
        target: { boardPath: 'docs/tasks/stage1/phase3', column: 'briefed' },
      });
    });

    it('drops a second in-flight column move and rolls back on failure', async () => {
      const el = mountStage();
      let resolveFirst: (v: Result<object>) => void = () => {};
      host.mockReturnValueOnce(new Promise((r) => (resolveFirst = r)));
      const notifications: string[] = [];
      el.addEventListener('notification', (e) =>
        notifications.push((e as CustomEvent).detail.message as string)
      );

      const p1Done = el.querySelector(
        'td[data-board-path="docs/tasks/stage1/phase1"][data-column-id="done"]'
      )!;
      const p1Briefed = el.querySelector(
        'td[data-board-path="docs/tasks/stage1/phase1"][data-column-id="briefed"]'
      )!;

      dragTo(el.querySelector(sel(12))!, p1Done);
      // Optimistic move already placed card 12 in done.
      expect(el.querySelector(`td[data-column-id="done"] ${sel(12)}`)).not.toBeNull();

      // Second drag while in flight is dropped with feedback.
      dragTo(el.querySelector(sel(12))!, p1Briefed);
      expect(host).toHaveBeenCalledTimes(1);
      expect(notifications.some((m) => m.includes('in flight'))).toBe(true);

      // Failure rolls back to in-progress.
      resolveFirst(fail('DRAFT_SAVE_IN_PROGRESS', 'locked'));
      await flush();
      expect(
        el.querySelector(
          `td[data-board-path="docs/tasks/stage1/phase1"][data-column-id="in-progress"] ${sel(12)}`
        )
      ).not.toBeNull();
    });

    it('a stale slow refreshStage cannot clobber a newer one', async () => {
      const el = mountStage();
      const cardWithPr = (prUrl: string) => ({
        ...STAGE_STATE,
        phases: [
          {
            ...STAGE_STATE.phases[0]!,
            cards: [{ ...STATE.cards[1]!, checkinPrUrl: prUrl }],
          },
          STAGE_STATE.phases[1]!,
          STAGE_STATE.phases[2]!,
        ],
      });
      let resolveStale: (value: Result<object>) => void = () => {};
      host.mockReturnValueOnce(new Promise((resolve) => (resolveStale = resolve)));
      const first = (el as unknown as { refreshStage(): Promise<void> }).refreshStage();

      host.mockResolvedValueOnce(ok({ stage: cardWithPr('https://pr/16') }));
      await (el as unknown as { refreshStage(): Promise<void> }).refreshStage();
      expect(el.querySelector('.card-badge--pr')?.getAttribute('href')).toBe('https://pr/16');

      resolveStale(ok({ stage: cardWithPr('https://pr/15') }));
      await first;
      expect(el.querySelector('.card-badge--pr')?.getAttribute('href')).toBe('https://pr/16');
    });

    it('Move to Backlog sends move-file → { pool: true }', async () => {
      const el = mountStage();
      host.mockImplementation(async (op: { type: string }) =>
        op.type === 'move-file'
          ? ok({ card: { ...STATE.cards[1], path: 'docs/tasks/unassigned/specs/task_a.md' } })
          : op.type === 'scan-references'
            ? ok({ references: [] })
            : ok({ stage: copy(STAGE_STATE) })
      );

      (el.querySelector(`.card-menu-btn${sel(12)}`) as HTMLElement).click();
      el.dispatchEvent(
        new CustomEvent('options-menu-select', { detail: { itemId: 'move-file:pool' } })
      );
      await flush();

      expect(host).toHaveBeenCalledWith({
        type: 'move-file',
        path: P[12],
        target: { pool: true },
      });
    });

    it('offers divergence resolution items when diverged is set', () => {
      const el = mount({
        ...STATE,
        cards: STATE.cards.map((c) =>
          c.path === P[12] ? { ...c, diverged: 'content' as const } : c
        ),
      });
      let items: { id: string; disabled?: boolean; title?: string }[] = [];
      el.addEventListener('open-options-menu', (e) => {
        items = (e as CustomEvent).detail.items;
      });
      (el.querySelector(`.card-menu-btn${sel(12)}`) as HTMLElement).click();
      const rebase = items.find((i) => i.id === 'resolve-rebase');
      expect(rebase?.disabled).toBe(true);
      expect(rebase?.title).toContain('edits the body');
      expect(items.find((i) => i.id === 'resolve-take-latest')?.disabled).toBeUndefined();
    });

    it('dispatches checkin-request with stage scope when Check in is clicked standalone', () => {
      const el = mountStage();
      let detail: { stage: number | null; cards: { path: string }[] } | null = null;
      el.addEventListener('checkin-request', (e) => {
        detail = (e as CustomEvent).detail;
      });
      (el.querySelector('.board-checkin') as HTMLElement).click();
      expect(detail!.stage).toBe(1);
      expect(detail!.cards.map((c) => c.path)).toEqual([P[12], P[22]]);
    });
  });

  describe('persistent card pinning and bottom-border drag resize', () => {
    it('persists pinned cards in localStorage across remount and collapses unpinned cards immediately unless selected', () => {
      const el = mountStage();
      // Select card 11 and pin it.
      (el.querySelector(sel(11)) as HTMLElement).click();
      el.querySelector<HTMLButtonElement>(`${sel(11)} .card-pin-btn`)!.click();
      expect(el.querySelector(sel(11))?.classList.contains('is-pinned')).toBe(true);
      expect(el.querySelector(`${sel(11)} .card-pin-btn spl-icon`)?.getAttribute('icon-name')).toBe(
        'pin-filled'
      );
      expect(el.querySelector(`${sel(11)} .pin-resize-handle`)).not.toBeNull();

      // Selecting another card leaves card 11 expanded (pinned) without selection.
      (el.querySelector(sel(12)) as HTMLElement).click();
      expect(el.querySelector(sel(11))?.classList.contains('selected')).toBe(false);
      expect(el.querySelector(sel(11))?.classList.contains('is-expanded')).toBe(true);

      // Remounting with the same storage-key restores the pinned card.
      el.remove();
      const remounted = mountStage();
      expect(remounted.querySelector(sel(11))?.classList.contains('is-pinned')).toBe(true);
      expect(remounted.querySelector(sel(11))?.classList.contains('is-expanded')).toBe(true);

      // Unpinning while unselected collapses immediately.
      remounted.querySelector<HTMLButtonElement>(`${sel(11)} .card-pin-btn`)!.click();
      expect(remounted.querySelector(sel(11))?.classList.contains('is-pinned')).toBe(false);
      expect(remounted.querySelector(sel(11))?.classList.contains('is-expanded')).toBe(false);

      // Pinning and unpinning while selected keeps it expanded until deselected.
      (remounted.querySelector(sel(12)) as HTMLElement).click();
      remounted.querySelector<HTMLButtonElement>(`${sel(12)} .card-pin-btn`)!.click();
      remounted.querySelector<HTMLButtonElement>(`${sel(12)} .card-pin-btn`)!.click();
      expect(remounted.querySelector(sel(12))?.classList.contains('is-pinned')).toBe(false);
      expect(remounted.querySelector(sel(12))?.classList.contains('is-expanded')).toBe(true);
    });

    it('resizes a pinned card via bottom-border drag without triggering card drag, emits card-content-request, and resets on dblclick', () => {
      const el = mountStage();
      const contentRequests: { path: string }[] = [];
      el.addEventListener('card-content-request', (e) => {
        contentRequests.push((e as CustomEvent).detail as { path: string });
      });

      (el.querySelector(sel(11)) as HTMLElement).click();
      el.querySelector<HTMLButtonElement>(`${sel(11)} .card-pin-btn`)!.click();
      const handle = el.querySelector<HTMLElement>(`${sel(11)} .pin-resize-handle`)!;

      handle.dispatchEvent(
        new MouseEvent('pointerdown', { clientX: 10, clientY: 100, bubbles: true, button: 0 })
      );
      document.dispatchEvent(
        new MouseEvent('pointermove', { clientX: 10, clientY: 220, bubbles: true, button: 0 })
      );
      // Must NOT start a pointer card drag.
      expect(document.querySelector('.drag-ghost')).toBeNull();
      expect(el.classList.contains('dragging')).toBe(false);
      expect(contentRequests).toEqual([{ path: P[11] }]);

      document.dispatchEvent(
        new MouseEvent('pointerup', { clientX: 10, clientY: 220, bubbles: true, button: 0 })
      );
      const expandedContent = el.querySelector<HTMLElement>(`${sel(11)} .card-expanded-content`)!;
      expect(expandedContent).not.toBeNull();
      expect(expandedContent.style.height).toBe('168px');

      // Persists custom height across remount.
      el.remove();
      const remounted = mountStage();
      expect(
        remounted.querySelector<HTMLElement>(`${sel(11)} .card-expanded-content`)?.style.height
      ).toBe('168px');

      // Double-clicking the resize handle resets to compact excerpt.
      remounted
        .querySelector<HTMLElement>(`${sel(11)} .pin-resize-handle`)!
        .dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      expect(remounted.querySelector(`${sel(11)} .card-expanded-content`)).toBeNull();

      // unpinAll clears all pins.
      remounted.unpinAll();
      expect(remounted.querySelector(sel(11))?.classList.contains('is-pinned')).toBe(false);
    });
  });

  describe('a card’s preview in Markdown', () => {
    const PREVIEW =
      '_Opens on one line,\ncloses on the next._ See [a](https://x.test) and [b](b.md).';
    const before = getPreviewRenderer();
    afterEach(() => setPreviewRenderer(before));

    const previewOf = (el: Element): MdPreview => el.querySelector<MdPreview>('md-preview')!;
    const bodyOf = (preview: MdPreview): HTMLElement =>
      preview.shadowRoot!.querySelector<HTMLElement>('.md-preview-body')!;
    const mountCard = (): HTMLElement => {
      const state = copy(STAGE_STATE);
      const card = state.phases.flatMap((phase) => phase.cards).find((c) => c.path === P[11])!;
      card.excerpt = [{ text: 'Plain excerpt.' }];
      card.preview = PREVIEW;
      const el = mountStage(state);
      el.querySelector<HTMLElement>(sel(11))!.click();
      return el;
    };

    it('shows the plain excerpt until a host has put its renderer in', () => {
      const el = mountCard();
      expect(previewOf(el)).toBeNull();
      expect(el.querySelector('.card-excerpt')?.textContent).toBe('Plain excerpt.');
    });

    it('renders the start of the body, links to the web alone, and stays open on a click on one', async () => {
      setPreviewRenderer((content) => renderMarkdown(content));
      const el = mountCard();
      const preview = previewOf(el);
      await preview.whenReady();
      expect(preview.matches('.card-excerpt[compact][clamp]')).toBe(true);
      const body = bodyOf(preview);
      expect(body.querySelector('em')?.textContent).toBe('Opens on one line,\ncloses on the next.');
      const links = [...body.querySelectorAll('a')];
      expect(links.map((link) => [link.textContent, link.target])).toEqual([['a', '_blank']]);
      expect(body.textContent).toContain('and b.');

      links[0]!.addEventListener('click', (event) => event.preventDefault());
      links[0]!.click();
      expect(previewOf(el)).toBe(preview);
    });
  });

  describe('spreadsheet-style 2D keyboard navigation', () => {
    const key = (k: string, opts: KeyboardEventInit = {}): void => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, ...opts }));
    };

    it('navigates across cards, empty cells, columns, Shift+phase jumps, Enter, and Escape', () => {
      const state: SharedTaskStageState = {
        ...STAGE_STATE,
        phases: [
          {
            phase: 1,
            path: 'docs/tasks/stage1/phase1',
            label: 'Phase 1',
            cards: [
              { ...STATE.cards[0]!, path: P[11], column: 'briefed' },
              { ...STATE.cards[1]!, path: P[12], column: 'in-progress' },
            ],
          },
          {
            phase: 2,
            path: 'docs/tasks/stage1/phase2',
            label: 'Phase 2',
            cards: [{ ...STAGE_STATE.phases[1]!.cards[0]!, path: P[14], column: 'briefed' }],
          },
        ],
      };
      const el = mountStage(state);
      const edits: { path: string }[] = [];
      el.addEventListener('edit-card', (e) => edits.push((e as CustomEvent).detail));

      // First ArrowDown selects top-left cell's first card (Phase 1, briefed -> P[11]).
      key('ArrowDown');
      expect(el.querySelector(sel(11))?.classList.contains('selected')).toBe(true);

      // ArrowRight moves to Phase 1, in-progress -> P[12].
      key('ArrowRight');
      expect(el.querySelector(sel(12))?.classList.contains('selected')).toBe(true);

      // ArrowDown moves from Phase 1 in-progress to Phase 2 in-progress (EMPTY cell!).
      key('ArrowDown');
      const p2InProgress = el.querySelector('td[data-phase="2"][data-column-id="in-progress"]')!;
      expect(p2InProgress.classList.contains('is-empty-selected')).toBe(true);

      // Enter on an empty cell is a no-op.
      key('Enter');
      expect(edits).toEqual([]);

      // ArrowLeft moves to Phase 2, briefed -> P[14].
      key('ArrowLeft');
      expect(el.querySelector(sel(14))?.classList.contains('selected')).toBe(true);

      // Enter on a card dispatches edit-card.
      key('Enter');
      expect(edits).toEqual([{ path: P[14] }]);

      // Shift+ArrowUp jumps directly to Phase 1, briefed -> P[11].
      key('ArrowUp', { shiftKey: true });
      expect(el.querySelector(sel(11))?.classList.contains('selected')).toBe(true);

      // Pin P[11], then Escape clears selection while keeping pinned card expanded.
      el.querySelector<HTMLButtonElement>(`${sel(11)} .card-pin-btn`)!.click();
      key('Escape');
      expect(el.querySelector(sel(11))?.classList.contains('selected')).toBe(false);
      expect(el.querySelector(sel(11))?.classList.contains('is-expanded')).toBe(true);
    });

    it('ignores keystrokes while typing in an input or when a modal-dialog is open', () => {
      const el = mountStage();
      const input = document.createElement('input');
      document.body.appendChild(input);
      input.focus();
      key('ArrowDown');
      expect(el.querySelector('.board-card.selected')).toBeNull();
      input.remove();

      const modal = document.createElement('modal-dialog');
      modal.setAttribute('is-open', '');
      document.body.appendChild(modal);
      key('ArrowDown');
      expect(el.querySelector('.board-card.selected')).toBeNull();
      modal.remove();
    });
  });
});

describeAppElementContract<SharedTaskBoardState, TaskBoard>('spl-task-board', {
  state: copy(STATE),
  trigger: (el) => {
    (el.querySelector(`.card-menu-btn${sel(12)}`) as HTMLElement).click();
    el.dispatchEvent(
      new CustomEvent('options-menu-select', { detail: { itemId: 'move-file:pool' } })
    );
  },
});

describe('related cards', () => {
  const related = [
    {
      path: 'docs/tasks/stage2/phase1/specs/other.md',
      title: 'The other <one>',
      kind: 'spec',
      place: { type: 'stage' as const, stage: 2 },
    },
    { path: 'stage1/phase1/specs/gone.md', title: 'gone.md' },
  ];

  const open = () => {
    const state = copy(STATE);
    state.cards.find((card) => card.path === P[12])!.related = related;
    const el = mount(state);
    el.querySelector<HTMLElement>(sel(12))!.click();
    return el;
  };
  const listOf = (el: HTMLElement) => el.querySelector<HTMLDetailsElement>('.card-related')!;

  it('lists them closed under the tags, and stays as it was left through a repaint', () => {
    const el = open();
    expect(listOf(el).open).toBe(false);
    expect(listOf(el).querySelector('summary')!.textContent).toBe('Related (2)');

    listOf(el).querySelector('summary')!.click();
    el.tagFilter = el.tagFilter;
    expect(el.querySelector(sel(12))!.classList.contains('is-expanded')).toBe(true);
    expect(listOf(el).open).toBe(true);
    listOf(el).querySelector('summary')!.click();
    el.tagFilter = el.tagFilter;
    expect(listOf(el).open).toBe(false);
  });

  it('links each card where the page says it is, and shows what it could not find', () => {
    const el = open();
    expect(listOf(el).querySelector('a')).toBeNull();
    expect(listOf(el).textContent).toContain('The other <one>');

    el.cardHref = (card) => (card.place ? `#${card.place.type}/${card.path}` : null);
    const links = [...listOf(el).querySelectorAll('a')];
    expect(links.map((link) => [link.getAttribute('href'), link.textContent])).toEqual([
      ['#stage/docs/tasks/stage2/phase1/specs/other.md', 'The other <one>'],
    ]);
    expect(listOf(el).querySelector('.card-related-missing')!.textContent).toBe(
      'stage1/phase1/specs/gone.md'
    );
  });

  it('is not drawn for a card with none', () => {
    const el = mount();
    el.querySelector<HTMLElement>(sel(12))!.click();
    expect(el.querySelector('.card-detail')).not.toBeNull();
    expect(el.querySelector('.card-related')).toBeNull();
  });
});
