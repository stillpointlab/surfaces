// @vitest-environment jsdom
/// <reference lib="dom" />
import { answerOps, fail, ok } from '@stillpointlab/common-format/app';
import { describeAppElementContract } from '@stillpointlab/common-format/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import './tasks-backlog.js';
import { emptyTagFilter, parseTagFilter } from '../tagFilter.js';
import { BUILTIN_TASK_KINDS } from '../types.js';

import type { SharedTaskBacklogState, SharedTaskCard } from '../types.js';
import type { BoardNavContext, TaskBoardOps } from './task-board.js';
import type { TasksBacklog } from './tasks-backlog.js';
import type { AppOp, Result } from '@stillpointlab/common-format/app';

const host = vi.fn<(op: AppOp<TaskBoardOps>) => Promise<Result<object>>>();

const P1 = 'docs/tasks/unassigned/seeds/first_seed.md';
const P2 = 'docs/tasks/unassigned/seeds/second_seed.md';
const P3 = 'docs/tasks/unassigned/briefs/tracked_idea.md';

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const KINDS = [
  { id: 'seed', label: 'Seed', badge: 'sd', dir: 'seeds', creatable: true },
  ...BUILTIN_TASK_KINDS.map((kind) => ({ ...kind })),
];

const STATE: SharedTaskBacklogState = {
  pool: {
    path: 'docs/tasks/unassigned',
    orderPath: 'docs/tasks/unassigned/order.yaml',
    cards: [
      {
        title: 'first_seed.md',
        frontmatterTitle: 'First seed',
        path: P1,
        kind: 'seed',
        column: null,
        dirty: false,
        changed: false,
        tags: ['apps', 'polish'],
      },
      {
        title: 'second_seed.md',
        frontmatterTitle: 'Second seed',
        path: P2,
        kind: 'seed',
        column: null,
        dirty: false,
        changed: true,
        tags: ['formats'],
      },
      {
        tracked: true,
        title: 'tracked_idea.md',
        frontmatterTitle: 'Tracked idea',
        path: P3,
        kind: 'brief',
        column: null,
        dirty: false,
        changed: false,
        tags: ['apps'],
      },
    ],
    order: { changed: true },
  },
  columns: [
    { id: 'todo', label: 'Todo' },
    { id: 'in-progress', label: 'In progress' },
    { id: 'done', label: 'Done' },
  ],
  defaultColumn: 'todo',
  doneColumn: 'done',
  kinds: KINDS,
  tags: ['apps', 'polish', 'formats'],
  housekeeping: [],
};

const NAV_CONTEXT: BoardNavContext = {
  stages: [
    {
      stage: 7,
      phases: [{ phase: 5, path: 'docs/tasks/stage7/phase5', label: 'Phase 5' }],
    },
    {
      stage: 8,
      phases: [
        { phase: 1, path: 'docs/tasks/stage8/phase1', label: 'Phase 1' },
        { phase: 2, path: 'docs/tasks/stage8/phase2', label: 'Phase 2' },
      ],
    },
  ],
  currentPointer: { stage: 8, phase: 2 },
  doneColumn: 'done',
};

const mount = (
  state: SharedTaskBacklogState = STATE,
  nav: BoardNavContext | null = NAV_CONTEXT
): TasksBacklog => {
  const el = document.createElement('spl-tasks-backlog') as TasksBacklog;
  document.body.appendChild(el);
  el.navContext = nav;
  el.setState(copy(state));
  return el;
};

const pointer = (type: string, x: number): MouseEvent =>
  new MouseEvent(type, { clientX: x, clientY: 10, bubbles: true, button: 0 });

const dragTo = (item: Element, target: Element): void => {
  (document as { elementFromPoint?: unknown }).elementFromPoint = vi.fn().mockReturnValue(target);
  item.dispatchEvent(pointer('pointerdown', 10));
  document.dispatchEvent(pointer('pointermove', 60));
  document.dispatchEvent(pointer('pointermove', 150));
  document.dispatchEvent(pointer('pointerup', 150));
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
};

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('<spl-tasks-backlog>', () => {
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

  it('renders ordered 1-line rows with priority ranks, kind badges, hover tooltips, and + New task', async () => {
    const el = mount();
    await el.whenReady();
    expect(el.hasAttribute('ready')).toBe(true);

    const rows = [...el.querySelectorAll<HTMLElement>('.backlog-row')];
    expect(rows.map((r) => r.dataset.path)).toEqual([P1, P2, P3]);
    expect(rows.map((r) => r.querySelector('.backlog-rank')?.textContent)).toEqual(['1', '2', '3']);
    expect(rows[0]!.querySelector('.card-badge--kind')?.textContent).toBe('sd');
    expect(rows[0]!.querySelector('.card-title')?.textContent).toBe('First seed');
    expect(rows[0]!.getAttribute('title')).toContain('Kind: seed | Tags: apps, polish');
    expect(rows[0]!.querySelector('.card-tag')).toBeNull();
    expect(rows[1]!.querySelector('.card-badge--dirty')?.textContent).toBe('●');
    expect(rows[2]!.querySelector('.card-badge--tracked')?.textContent).toBe('repo');
    expect(el.querySelector('.backlog-header-hint')).toBeNull();

    const newBtn = el.querySelector<HTMLButtonElement>('.backlog-new-card')!;
    expect(newBtn.textContent).toBe('+ New task');
  });

  it('renders pool.orderWarning when present', () => {
    const state = copy(STATE);
    state.pool.orderWarning = 'order.yaml could not be parsed — cards are shown in path order';
    const el = mount(state);
    expect(el.querySelector('.backlog-order-warning')?.textContent).toContain(
      'order.yaml could not be parsed'
    );
  });

  it('opens the new task window on a seed, targeting the pool path', async () => {
    const el = mount();
    el.querySelector<HTMLButtonElement>('.backlog-new-card')!.click();
    expect(el.querySelector('#new-task-dialog')?.hasAttribute('is-open')).toBe(true);

    const input = el.querySelector<HTMLInputElement>('#new-task-title')!;
    input.value = 'Fresh backlog idea';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    host.mockResolvedValueOnce(
      ok({
        card: {
          ...STATE.pool.cards[0],
          path: 'docs/tasks/unassigned/seeds/fresh-backlog-idea.md',
          frontmatterTitle: 'Fresh backlog idea',
        },
      })
    );
    el.querySelector<HTMLButtonElement>('#confirm-new-task')!.click();
    await flush();

    expect(host).toHaveBeenCalledWith({
      type: 'create-card',
      boardPath: 'docs/tasks/unassigned',
      title: 'Fresh backlog idea',
      kind: 'seed',
    });
  });

  it('reorders via ↑ / ↓ buttons and pointerDrag, and rolls back on failure', async () => {
    const el = mount();
    host.mockResolvedValueOnce(
      ok({
        pool: {
          ...STATE.pool,
          cards: [STATE.pool.cards[1], STATE.pool.cards[0], STATE.pool.cards[2]],
        },
      })
    );

    // Move row 2 up via button.
    el.querySelector<HTMLButtonElement>(`[data-action="move-up"][data-path="${P2}"]`)!.click();
    await flush();
    expect(host).toHaveBeenCalledWith({
      type: 'reorder-pool',
      paths: [P2, P1, P3],
    });
    expect(
      [...el.querySelectorAll<HTMLElement>('.backlog-row')].map((r) => r.dataset.path)
    ).toEqual([P2, P1, P3]);

    // Drag row 3 before row 1 (which is currently P2).
    host.mockResolvedValueOnce(
      ok({
        pool: {
          ...STATE.pool,
          cards: [STATE.pool.cards[2], STATE.pool.cards[1], STATE.pool.cards[0]],
        },
      })
    );
    dragTo(el.querySelector(`[data-path="${P3}"]`)!, el.querySelector(`[data-path="${P2}"]`)!);
    await flush();
    expect(host).toHaveBeenLastCalledWith({
      type: 'reorder-pool',
      paths: [P3, P2, P1],
    });

    // Rollback on failure.
    host.mockResolvedValueOnce(fail('API_ERROR', 'Disk read-only'));
    el.querySelector<HTMLButtonElement>(`[data-action="move-down"][data-path="${P3}"]`)!.click();
    await flush();
    expect(
      [...el.querySelectorAll<HTMLElement>('.backlog-row')].map((r) => r.dataset.path)
    ).toEqual([P3, P2, P1]);
  });

  it('sets data-drop-position before/after by midpoint and inserts after when dropped on bottom half', async () => {
    const el = mount();
    const row1 = el.querySelector<HTMLElement>(`[data-path="${P1}"]`)!;
    const row2 = el.querySelector<HTMLElement>(`[data-path="${P2}"]`)!;
    const row3 = el.querySelector<HTMLElement>(`[data-path="${P3}"]`)!;

    row2.getBoundingClientRect = () =>
      ({
        top: 100,
        bottom: 130,
        left: 0,
        right: 300,
        width: 300,
        height: 30,
        x: 0,
        y: 100,
        toJSON: () => ({}),
      }) as DOMRect;
    row3.getBoundingClientRect = () =>
      ({
        top: 130,
        bottom: 160,
        left: 0,
        right: 300,
        width: 300,
        height: 30,
        x: 0,
        y: 130,
        toJSON: () => ({}),
      }) as DOMRect;

    const orig = document.elementFromPoint;
    document.elementFromPoint = (_x: number, y: number) => (y >= 130 ? row3 : row2);
    try {
      // Hover top half of row2 → before; hover bottom half of row2 → after.
      row1.dispatchEvent(
        new MouseEvent('pointerdown', { clientX: 10, clientY: 10, bubbles: true, button: 0 })
      );
      document.dispatchEvent(
        new MouseEvent('pointermove', { clientX: 10, clientY: 108, bubbles: true, button: 0 })
      );
      expect(row2.classList.contains('drag-over')).toBe(true);
      expect(row2.getAttribute('data-drop-position')).toBe('before');

      document.dispatchEvent(
        new MouseEvent('pointermove', { clientX: 10, clientY: 124, bubbles: true, button: 0 })
      );
      expect(row2.getAttribute('data-drop-position')).toBe('after');

      host.mockResolvedValueOnce(
        ok({
          pool: {
            ...STATE.pool,
            cards: [STATE.pool.cards[1], STATE.pool.cards[0], STATE.pool.cards[2]],
          },
        })
      );
      document.dispatchEvent(
        new MouseEvent('pointerup', { clientX: 10, clientY: 124, bubbles: true, button: 0 })
      );
      await flush();

      expect(host).toHaveBeenCalledWith({
        type: 'reorder-pool',
        paths: [P2, P1, P3],
      });
      expect(row2.hasAttribute('data-drop-position')).toBe(false);
    } finally {
      document.elementFromPoint = orig;
    }
  });

  it('filters rows with tagFilter and safely disables ↑/↓ and drag-reorder with a clear tooltip while filtered', async () => {
    const el = mount();
    const parsed = parseTagFilter('apps');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    el.tagFilter = parsed;
    const rows = [...el.querySelectorAll<HTMLElement>('.backlog-row')];
    expect(rows.map((r) => r.dataset.path)).toEqual([P1, P3]);
    expect(el.getSummary()).toMatchObject({ visibleCount: 2, totalCount: 3 });

    const up = el.querySelector<HTMLButtonElement>(`[data-action="move-up"][data-path="${P3}"]`)!;
    const down = el.querySelector<HTMLButtonElement>(
      `[data-action="move-down"][data-path="${P1}"]`
    )!;
    expect(up.disabled).toBe(true);
    expect(down.disabled).toBe(true);
    expect(up.title).toBe('Clear tag filter to reorder backlog');
    expect(down.title).toBe('Clear tag filter to reorder backlog');

    // Drag-reorder is also blocked while filtered.
    dragTo(el.querySelector(`[data-path="${P3}"]`)!, el.querySelector(`[data-path="${P1}"]`)!);
    await flush();
    expect(host).not.toHaveBeenCalled();

    // Clearing filter re-enables reordering.
    el.tagFilter = emptyTagFilter();
    expect(
      el.querySelector<HTMLButtonElement>(`[data-action="move-down"][data-path="${P1}"]`)!.disabled
    ).toBe(false);
  });

  it('promotes a card via ⋯ → Move to stage… modal, runs move-file and scan-references, and removes it', async () => {
    const el = mount();
    let items: { id: string; label: string }[] = [];
    el.addEventListener('open-options-menu', (e) => {
      items = (e as CustomEvent).detail.items;
    });

    el.querySelector<HTMLButtonElement>(`.card-menu-btn[data-path="${P1}"]`)!.click();
    expect(items.map((i) => i.id)).toEqual([
      'edit-card',
      'toggle-pin',
      'set-title',
      'set-tags',
      'move-to-stage',
    ]);

    el.dispatchEvent(
      new CustomEvent('options-menu-select', { detail: { itemId: 'move-to-stage' } })
    );
    expect(el.querySelector('#move-stage-dialog')?.hasAttribute('is-open')).toBe(true);
    expect(el.querySelector<HTMLSelectElement>('#move-stage-select')!.value).toBe('8');
    expect(el.querySelector<HTMLSelectElement>('#move-phase-select')!.value).toBe(
      'docs/tasks/stage8/phase2'
    );
    expect(el.querySelector<HTMLSelectElement>('#move-column-select')!.value).toBe('todo');

    host.mockResolvedValueOnce(
      ok({
        card: {
          ...STATE.pool.cards[0],
          path: 'docs/tasks/stage8/phase2/seeds/first_seed.md',
          column: 'todo',
        },
      })
    );
    host.mockResolvedValueOnce(ok({ references: [] }));

    el.querySelector<HTMLButtonElement>('#confirm-move-stage')!.click();
    await flush();

    expect(host).toHaveBeenNthCalledWith(1, {
      type: 'move-file',
      path: P1,
      target: { boardPath: 'docs/tasks/stage8/phase2', column: 'todo' },
    });
    expect(host).toHaveBeenNthCalledWith(2, {
      type: 'scan-references',
      path: 'docs/tasks/stage8/phase2/seeds/first_seed.md',
      from: P1,
    });
    expect(el.querySelector(`[data-path="${P1}"]`)).toBeNull();
  });

  it('expands linked and tracked rows on single click, supports pinning/resize, and navigates via keyboard', () => {
    const state = copy(STATE);
    state.pool.cards[0]!.excerpt = [{ text: 'Idea', bold: true }, { text: 'First seed excerpt.' }];
    const el = mount(state);
    el.setAttribute('storage-key', 'backlog-test');
    const edits: { path: string }[] = [];
    el.addEventListener('edit-card', (e) => edits.push((e as CustomEvent).detail));

    // Single-click expands linked card with excerpt, tags, Edit + Pin icons (no footer/path).
    const row1 = el.querySelector<HTMLElement>(`.backlog-row[data-path="${P1}"]`)!;
    row1.click();
    expect(
      el.querySelector(`.backlog-row[data-path="${P1}"]`)?.classList.contains('selected')
    ).toBe(true);
    expect(
      el.querySelector(`.backlog-row[data-path="${P1}"] .card-excerpt strong`)?.textContent
    ).toBe('Idea');
    expect(el.querySelectorAll(`.backlog-row[data-path="${P1}"] .card-tag`).length).toBe(2);

    // Pin row 1 and verify it stays open when selecting tracked row P3.
    el.querySelector<HTMLButtonElement>(`.backlog-row[data-path="${P1}"] .card-pin-btn`)!.click();
    el.querySelector<HTMLElement>(`.backlog-row[data-path="${P3}"]`)!.click();
    expect(
      el.querySelector(`.backlog-row[data-path="${P1}"]`)?.classList.contains('is-expanded')
    ).toBe(true);
    expect(
      el.querySelector(`.backlog-row[data-path="${P3}"]`)?.classList.contains('selected')
    ).toBe(true);
    expect(el.querySelector('.tracked-preview')).toBeNull();

    // Header Edit icon on tracked row dispatches edit-card.
    el.querySelector<HTMLButtonElement>(`.backlog-row[data-path="${P3}"] .card-edit-btn`)!.click();
    expect(edits).toEqual([{ path: P3 }]);

    // 1D keyboard nav: ArrowUp moves P3 -> P2, Enter dispatches edit-card, Escape clears selection.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(
      el.querySelector(`.backlog-row[data-path="${P2}"]`)?.classList.contains('selected')
    ).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(edits).toEqual([{ path: P3 }, { path: P2 }]);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(el.querySelector('.backlog-row.selected')).toBeNull();
    // Pinned card P1 stays open after Escape.
    expect(
      el.querySelector(`.backlog-row[data-path="${P1}"]`)?.classList.contains('is-expanded')
    ).toBe(true);
  });

  it('dispatches checkin-request with boardLabel "Backlog" and opens Settings', () => {
    const el = mount();
    let detail: {
      boardLabel: string;
      cards: SharedTaskCard[];
      orderFile: { path: string } | null;
    } | null = null;
    el.addEventListener('checkin-request', (e) => {
      detail = (e as CustomEvent).detail;
    });

    el.querySelector<HTMLButtonElement>('.board-checkin')!.click();
    expect(detail!.boardLabel).toBe('Backlog');
    expect(detail!.cards.map((c) => c.path)).toEqual([P2]);
    expect(detail!.orderFile).toEqual({ path: 'docs/tasks/unassigned/order.yaml' });

    expect(el.openSettings()).toBe(true);
    expect(el.querySelector('#board-settings-dialog')?.hasAttribute('is-open')).toBe(true);
  });

  it('uses <modal-dialog id="confirm-dialog"> for moved-link fixes and Take latest (no window.confirm)', async () => {
    const nativeConfirm = vi.spyOn(window, 'confirm');
    const state = copy(STATE);
    state.pool.cards[0]!.diverged = 'content';
    const el = mount(state);

    // 1. Take latest confirmation on a diverged backlog card.
    host.mockResolvedValueOnce(ok({ card: { ...state.pool.cards[0], diverged: undefined } }));
    el.querySelector<HTMLButtonElement>(`.card-menu-btn[data-path="${P1}"]`)!.click();
    el.dispatchEvent(
      new CustomEvent('options-menu-select', { detail: { itemId: 'resolve-take-latest' } })
    );
    await flush();
    expect(nativeConfirm).not.toHaveBeenCalled();
    expect(el.querySelector('#confirm-dialog')?.hasAttribute('is-open')).toBe(true);
    el.querySelector<HTMLButtonElement>('#accept-confirm')!.click();
    await flush();
    expect(host).toHaveBeenCalledWith({ type: 'resolve', path: P1, mode: 'take-latest' });

    // 2. Moved-links confirmation after promoting a backlog card.
    host.mockClear();
    const movedPath = 'docs/tasks/stage8/phase2/seeds/second_seed.md';
    const refs = ['docs/tasks/stage8/phase1/briefs/tasks_app_redesign.md'];
    host.mockResolvedValueOnce(
      ok({ card: { ...state.pool.cards[1], path: movedPath, column: 'todo' } })
    );
    host.mockResolvedValueOnce(ok({ references: refs }));
    host.mockResolvedValueOnce(ok({ fixed: 1 }));

    el.querySelector<HTMLButtonElement>(`.card-menu-btn[data-path="${P2}"]`)!.click();
    el.dispatchEvent(
      new CustomEvent('options-menu-select', { detail: { itemId: 'move-to-stage' } })
    );
    el.querySelector<HTMLButtonElement>('#confirm-move-stage')!.click();
    await flush();

    expect(nativeConfirm).not.toHaveBeenCalled();
    expect(el.querySelector('#confirm-dialog')?.hasAttribute('is-open')).toBe(true);
    expect(el.querySelector('#confirm-dialog .confirm-paths code')?.textContent).toBe(refs[0]);
    el.querySelector<HTMLButtonElement>('#accept-confirm')!.click();
    await flush();
    expect(host).toHaveBeenCalledWith({
      type: 'fix-references',
      path: movedPath,
      from: P2,
      referencingPaths: refs,
    });
    nativeConfirm.mockRestore();
  });

  it('blocks initiating drag-and-drop while a tag filter is active', () => {
    const el = mount();
    const parsed = parseTagFilter('apps');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    el.tagFilter = parsed;
    const row = el.querySelector<HTMLElement>(`.backlog-row[data-path="${P1}"]`)!;
    expect(row.classList.contains('backlog-row--filtered')).toBe(true);

    row.dispatchEvent(
      new MouseEvent('pointerdown', { bubbles: true, clientX: 20, clientY: 20, button: 0 })
    );
    document.dispatchEvent(
      new MouseEvent('pointermove', { bubbles: true, clientX: 20, clientY: 80, button: 0 })
    );
    expect(document.querySelector('.drag-ghost')).toBeNull();
    expect(row.classList.contains('drag-source')).toBe(false);
    document.dispatchEvent(
      new MouseEvent('pointerup', { bubbles: true, clientX: 20, clientY: 80, button: 0 })
    );
    expect(host).not.toHaveBeenCalled();
  });
});

describeAppElementContract<SharedTaskBacklogState, TasksBacklog>('spl-tasks-backlog', {
  state: copy(STATE),
  trigger: (el) => {
    el.querySelector<HTMLButtonElement>(`[data-action="move-down"][data-path="${P1}"]`)!.click();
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
    state.pool.cards[0]!.related = related;
    const el = mount(state);
    el.querySelector<HTMLElement>(`[data-path="${P1}"]`)!.click();
    return el;
  };
  const listOf = (el: HTMLElement) => el.querySelector<HTMLDetailsElement>('.card-related')!;

  it('lists them closed under the tags, and stays as it was left through a repaint', () => {
    const el = open();
    expect(listOf(el).open).toBe(false);
    expect(listOf(el).querySelector('summary')!.textContent).toBe('Related (2)');

    listOf(el).querySelector('summary')!.click();
    el.tagFilter = el.tagFilter;
    expect(el.querySelector(`[data-path="${P1}"]`)!.classList.contains('is-expanded')).toBe(true);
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
    el.querySelector<HTMLElement>(`[data-path="${P1}"]`)!.click();
    expect(el.querySelector('.card-detail')).not.toBeNull();
    expect(el.querySelector('.card-related')).toBeNull();
  });
});
