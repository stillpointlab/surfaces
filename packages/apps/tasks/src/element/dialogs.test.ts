// @vitest-environment jsdom
/// <reference lib="dom" />
import { answerOps, fail, ok, setErrorHandler } from '@stillpointlab/common-format/app';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import './task-board.js';
import { BUILTIN_TASK_KINDS } from '../types.js';

import type { SharedTaskBoardState, SharedTaskStageState, SharedTasksManifest } from '../types.js';
import type { TaskBoard, TaskBoardOps } from './task-board.js';
import type { AppOp, Result } from '@stillpointlab/common-format/app';

const host = vi.fn<(op: AppOp<TaskBoardOps>) => Promise<Result<object>>>();
const reported = vi.fn();
const notified = vi.fn();

const BOARD = 'docs/tasks/stage1/phase1';
const CARD = `${BOARD}/specs/login.md`;

const STATE: SharedTaskBoardState = {
  board: { path: BOARD, label: 'Stage 1 — Phase 1', paths: {} },
  columns: [
    { id: 'todo', label: 'Todo' },
    { id: 'doing', label: 'Doing', description: 'Underway.' },
  ],
  cards: [
    {
      title: 'login.md',
      frontmatterTitle: 'Login flow',
      path: CARD,
      kind: 'spec',
      column: 'todo',
      dirty: false,
      changed: false,
      tags: ['infra'],
    },
  ],
  pool: { path: 'docs/tasks/unassigned', orderPath: 'docs/tasks/unassigned/order.yaml', cards: [] },
  housekeeping: [],
  tags: ['infra', 'ui'],
  defaultColumn: 'todo',
  doneColumn: 'doing',
  kinds: [
    { id: 'spike', label: 'Spike', badge: 's', dir: 'spikes', creatable: true },
    ...BUILTIN_TASK_KINDS.filter((kind) => kind.id !== 'spike').map((kind) =>
      kind.id === 'brief' ? { ...kind, template: 'brief.template.md' } : { ...kind }
    ),
  ],
};

const NAV_CONTEXT = {
  stages: [
    {
      stage: 1,
      phases: [
        { phase: 1, path: 'docs/tasks/stage1/phase1', label: 'Phase 1' },
        { phase: 2, path: 'docs/tasks/stage1/phase2', label: 'Phase 2' },
      ],
    },
    {
      stage: 2,
      phases: [{ phase: 1, path: 'docs/tasks/stage2/phase1', label: 'Phase 1' }],
    },
  ],
  currentPointer: { stage: 2, phase: 1 },
  doneColumn: 'doing',
};

const manifest = (overrides: Partial<SharedTasksManifest> = {}): SharedTasksManifest => ({
  version: 1,
  frontmatterKey: 'column',
  columns: STATE.columns,
  kinds: STATE.kinds,
  defaultColumn: STATE.defaultColumn,
  doneColumn: STATE.doneColumn,
  tags: STATE.tags,
  ...overrides,
});

const mount = (variant: 'board' | 'stage' = 'board'): TaskBoard => {
  const el = document.createElement('spl-task-board') as TaskBoard;
  el.setAttribute('storage-key', 'dialogs-test');
  if (variant === 'stage') el.setAttribute('variant', 'stage');
  document.body.appendChild(el);
  el.addEventListener('notification', (event) => notified((event as CustomEvent).detail));
  el.navContext = NAV_CONTEXT;
  if (variant === 'board') el.setState(structuredClone(STATE));
  return el;
};

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const $ = <T extends HTMLElement>(el: TaskBoard, selector: string): T =>
  el.querySelector<T>(selector)!;
const isOpen = (el: TaskBoard, id: string): boolean => $(el, `#${id}`).hasAttribute('is-open');

const answerNext = (result: Result<object>): void => {
  host.mockImplementationOnce(() => Promise.resolve(result));
};

const opsOf = (type: string): unknown[] =>
  host.mock.calls.map(([op]) => op).filter((op) => op.type === type);

beforeEach(() => {
  host.mockImplementation(() => new Promise(() => {}));
  setErrorHandler((message) => reported(message));
});

let stopHost: () => void = () => {};
beforeEach(() => {
  stopHost = answerOps<TaskBoardOps>(document, (op) => host(op));
});

afterEach(() => {
  stopHost();
  document.body.innerHTML = '';
  host.mockReset();
  reported.mockReset();
  notified.mockReset();
});

describe('board settings', () => {
  const columnRow = (el: TaskBoard, id: string): HTMLElement =>
    $(el, `#board-settings-columns .board-settings-row[data-id="${id}"]`);
  const kindRow = (el: TaskBoard, id: string): HTMLElement =>
    $(el, `#board-settings-kinds .board-settings-row[data-id="${id}"]`);
  const changeInput = (row: HTMLElement, role: string, value: string): void => {
    const input = row.querySelector<HTMLInputElement>(`[data-role="${role}"]`)!;
    input.value = value;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const status = (el: TaskBoard): HTMLElement => $(el, '#board-settings-status');

  it('opens rendering rows from the board — ids read-only, fields editable', () => {
    const el = mount();
    expect(el.openSettings()).toBe(true);

    expect(isOpen(el, 'board-settings-dialog')).toBe(true);
    expect(columnRow(el, 'doing').querySelector('.board-settings-id')!.textContent).toBe('doing');
    expect(
      columnRow(el, 'doing').querySelector<HTMLInputElement>('[data-role="label"]')!.value
    ).toBe('Doing');
    expect(
      columnRow(el, 'doing').querySelector<HTMLInputElement>('[data-role="description"]')!.value
    ).toBe('Underway.');
    expect(
      kindRow(el, 'spike').querySelector<HTMLInputElement>('[data-role="creatable"]')!.checked
    ).toBe(true);
    expect($<HTMLSelectElement>(el, '#board-settings-default').value).toBe('todo');
    expect($<HTMLSelectElement>(el, '#board-settings-done').value).toBe('doing');
  });

  it('opens on the stage view as well', () => {
    const el = mount('stage');
    el.setStageState({
      stage: 1,
      columns: STATE.columns,
      kinds: STATE.kinds,
      phases: [],
      pool: STATE.pool,
      housekeeping: [],
      tags: [],
      defaultColumn: 'todo',
      doneColumn: 'doing',
    });

    expect(el.openSettings()).toBe(true);
    expect(isOpen(el, 'board-settings-dialog')).toBe(true);
    expect($<HTMLSelectElement>(el, '#board-settings-default').value).toBe('todo');
    expect($<HTMLSelectElement>(el, '#board-settings-done').value).toBe('doing');
  });

  it('without any loaded state it opens nothing and reports', () => {
    const el = mount('stage');

    expect(el.openSettings()).toBe(false);
    expect(isOpen(el, 'board-settings-dialog')).toBe(false);
    expect(reported).toHaveBeenCalledWith('Board settings opened without a manifest snapshot');
  });

  it('a changed label asks one edit-manifest op and re-renders from the reply', async () => {
    const el = mount();
    el.openSettings();
    answerNext(
      ok({
        manifest: manifest({
          columns: [
            { id: 'todo', label: 'Backlog' },
            { id: 'doing', label: 'Doing', description: 'Underway.' },
          ],
        }),
        warnings: [],
      })
    );

    changeInput(columnRow(el, 'todo'), 'label', ' Backlog ');
    await flush();

    expect(host).toHaveBeenCalledOnce();
    expect(host.mock.calls[0]![0]).toEqual({
      type: 'edit-manifest',
      edit: { op: 'update-column', id: 'todo', label: 'Backlog' },
    });
    expect(
      columnRow(el, 'todo').querySelector<HTMLInputElement>('[data-role="label"]')!.value
    ).toBe('Backlog');
    expect(status(el).textContent).toContain('local until you check it in');
  });

  it('the title starts as the board’s, saves on change, and clears with an empty field', async () => {
    const el = mount();
    el.setState({ ...structuredClone(STATE), label: 'Songs' });
    el.openSettings();
    const title = $<HTMLInputElement>(el, '#board-settings-title');
    const change = async (value: string, reply: Partial<SharedTasksManifest>): Promise<void> => {
      answerNext(ok({ manifest: manifest(reply), warnings: [] }));
      title.value = value;
      title.dispatchEvent(new Event('change', { bubbles: true }));
      await flush();
    };
    expect(title.value).toBe('Songs');

    await change(' Songs app ', { label: 'Songs app' });
    expect(title.value).toBe('Songs app');
    await change('', {});
    expect(title.value).toBe('');
    expect(opsOf('edit-manifest')).toEqual([
      { type: 'edit-manifest', edit: { op: 'set-label', label: 'Songs app' } },
      { type: 'edit-manifest', edit: { op: 'set-label', label: '' } },
    ]);
  });

  it('an unchanged title asks nothing, and a board with no name has an empty one', () => {
    const el = mount();
    el.openSettings();
    const title = $<HTMLInputElement>(el, '#board-settings-title');
    expect(title.value).toBe('');
    title.value = '  ';
    title.dispatchEvent(new Event('change', { bubbles: true }));
    expect(title.value).toBe('');
    expect(host).not.toHaveBeenCalled();
  });

  it('an unchanged blur asks nothing', async () => {
    const el = mount();
    el.openSettings();

    changeInput(columnRow(el, 'doing'), 'label', 'Doing');
    changeInput(columnRow(el, 'doing'), 'description', 'Underway.');
    await flush();

    expect(host).not.toHaveBeenCalled();
  });

  it('unchecking creatable asks update-kind; clearing a description sends the empty string', async () => {
    const el = mount();
    el.openSettings();
    host.mockImplementation(() => Promise.resolve(ok({ manifest: manifest(), warnings: [] })));

    const checkbox = kindRow(el, 'spike').querySelector<HTMLInputElement>(
      '[data-role="creatable"]'
    )!;
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
    expect(opsOf('edit-manifest').at(-1)).toEqual({
      type: 'edit-manifest',
      edit: { op: 'update-kind', id: 'spike', creatable: false },
    });

    changeInput(columnRow(el, 'doing'), 'description', '');
    await flush();
    expect(opsOf('edit-manifest').at(-1)).toEqual({
      type: 'edit-manifest',
      edit: { op: 'update-column', id: 'doing', description: '' },
    });
  });

  it('a refusal shows the host’s message and snaps the dialog back', async () => {
    const el = mount();
    el.openSettings();
    answerNext(
      fail(
        'TASKS_COLUMN_NOT_EMPTY',
        '2 cards still carry “doing” (docs/tasks/stage1/phase1) — move them, then remove the column'
      )
    );

    $(el, '#board-settings-columns [data-id="doing"] [data-action="remove"]').click();
    await flush();

    expect(status(el).hidden).toBe(false);
    expect(status(el).classList.contains('error')).toBe(true);
    expect(status(el).textContent).toContain('2 cards still carry');
    expect(columnRow(el, 'doing')).toBeTruthy();
    expect(reported).not.toHaveBeenCalled();
  });

  it('asks one change at a time', async () => {
    const el = mount();
    el.openSettings();

    changeInput(columnRow(el, 'todo'), 'label', 'Queued');
    changeInput(columnRow(el, 'doing'), 'label', 'Working');
    await flush();

    expect(host).toHaveBeenCalledOnce();
  });

  it('adding a kind derives the id from the label and clears the inputs on success', async () => {
    const el = mount();
    el.openSettings();
    const label = $<HTMLInputElement>(el, '#board-settings-add-kind-label');
    const id = $<HTMLInputElement>(el, '#board-settings-add-kind-id');
    label.value = 'Design RFC';
    label.dispatchEvent(new Event('input', { bubbles: true }));
    expect(id.value).toBe('design-rfc');

    answerNext(
      ok({
        manifest: manifest({
          kinds: [
            ...STATE.kinds,
            {
              id: 'design-rfc',
              label: 'Design RFC',
              badge: 'd',
              dir: 'design-rfcs',
              creatable: true,
            },
          ],
        }),
        warnings: [],
      })
    );
    $(el, '#board-settings-add-kind').click();
    await flush();

    expect(host.mock.calls[0]![0]).toEqual({
      type: 'edit-manifest',
      edit: { op: 'add-kind', id: 'design-rfc', label: 'Design RFC' },
    });
    expect(kindRow(el, 'design-rfc')).toBeTruthy();
    expect(label.value).toBe('');
    expect(id.value).toBe('');
  });

  it('an add without a label or id asks nothing and says why', async () => {
    const el = mount();
    el.openSettings();

    $(el, '#board-settings-add-column').click();
    await flush();

    expect(host).not.toHaveBeenCalled();
    expect(status(el).textContent).toBe('Give the new entry a label and an id.');
  });

  it('the default/done pickers ask their ops on change', async () => {
    const el = mount();
    el.openSettings();
    answerNext(ok({ manifest: manifest({ doneColumn: 'todo' }), warnings: [] }));

    const done = $<HTMLSelectElement>(el, '#board-settings-done');
    done.value = 'todo';
    done.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();

    expect(host.mock.calls[0]![0]).toEqual({
      type: 'edit-manifest',
      edit: { op: 'set-done-column', id: 'todo' },
    });
  });

  it('stays open, its typing kept, while the board repaints behind it', () => {
    const el = mount();
    el.openSettings();
    const label = $<HTMLInputElement>(el, '#board-settings-add-column-label');
    label.value = 'Blocked';

    el.setState(
      structuredClone({ ...STATE, columns: [...STATE.columns, { id: 'x', label: 'X' }] })
    );

    expect(isOpen(el, 'board-settings-dialog')).toBe(true);
    expect($<HTMLInputElement>(el, '#board-settings-add-column-label')).toBe(label);
    expect(label.value).toBe('Blocked');
    expect(el.lastElementChild!.classList.contains('board-dialogs')).toBe(true);
  });

  it('Done closes the dialog', () => {
    const el = mount();
    el.openSettings();
    $(el, '#close-board-settings').click();
    expect(isOpen(el, 'board-settings-dialog')).toBe(false);
  });
});

describe('new card, from a template', () => {
  const open = (el: TaskBoard, kind: string): void =>
    $(el, `.board-new-card[data-kind="${kind}"]`).click();
  const title = (el: TaskBoard): HTMLInputElement => $(el, '#new-brief-title');
  const confirm = (el: TaskBoard): HTMLButtonElement => $(el, '#confirm-new-brief');
  const type = (el: TaskBoard, value: string): void => {
    title(el).value = value;
    title(el).dispatchEvent(new Event('input', { bubbles: true }));
  };

  it('is worded for its kind, and creates nothing without a title', () => {
    const el = mount();
    open(el, 'brief');

    expect($(el, '#new-brief-dialog').getAttribute('title')).toBe('New brief');
    expect($(el, '#new-brief-description').textContent).toBe(
      "Creates a brief from the repository's brief template in this board's briefs folder. It stays local until you check it in."
    );
    expect(title(el).placeholder).toBe('My new brief');
    expect(confirm(el).disabled).toBe(true);

    type(el, 'Cache warmup');
    expect(confirm(el).disabled).toBe(false);
  });

  it('closes, asks create-card, and announces the card', async () => {
    const el = mount();
    open(el, 'brief');
    type(el, '  Cache warmup ');
    answerNext(ok({ card: { ...STATE.cards[0]!, frontmatterTitle: 'Cache warmup' } }));

    confirm(el).click();
    expect(isOpen(el, 'new-brief-dialog')).toBe(false);
    await flush();

    expect(host.mock.calls[0]![0]).toEqual({
      type: 'create-card',
      boardPath: BOARD,
      title: 'Cache warmup',
      kind: 'brief',
    });
    expect(notified).toHaveBeenCalledWith({ message: 'Created “Cache warmup”.', type: 'success' });
  });

  it('a refusal is a notification with the host’s message, or the fallback', async () => {
    const el = mount();
    open(el, 'brief');
    type(el, 'Idea');
    answerNext(fail('TASKS_BRIEF_EXISTS', '“idea.md” already exists here'));
    confirm(el).click();
    await flush();
    expect(notified).toHaveBeenLastCalledWith({
      message: '“idea.md” already exists here',
      type: 'error',
    });

    open(el, 'brief');
    type(el, 'Idea');
    answerNext(fail('API_ERROR', ''));
    confirm(el).click();
    await flush();
    expect(notified).toHaveBeenLastCalledWith({
      message: 'Could not create the brief.',
      type: 'error',
    });
  });

  it('a reopened dialog starts empty', () => {
    const el = mount();
    open(el, 'brief');
    title(el).value = 'Left over';
    $(el, '#cancel-new-brief').click();
    open(el, 'brief');
    expect(title(el).value).toBe('');
  });
});

describe('the new task window', () => {
  const WRITTEN = ['seed', 'bug', 'tweak'].map((id) => ({
    id,
    label: id[0]!.toUpperCase() + id.slice(1),
    badge: id.slice(0, 2),
    dir: `${id}s`,
    creatable: true,
  }));
  const kinds = [STATE.kinds.find((kind) => kind.id === 'brief')!, ...WRITTEN];
  const mountTasks = (of = kinds): TaskBoard => {
    const el = mount();
    el.setState({ ...structuredClone(STATE), kinds: of });
    return el;
  };
  const open = (el: TaskBoard): void => $(el, '[data-action="new-task"]').click();
  const title = (el: TaskBoard): HTMLInputElement => $(el, '#new-task-title');
  // These elements alone load no `<md-editor>`, so the body is the plain field.
  const body = (el: TaskBoard): HTMLTextAreaElement => $(el, '#new-task-editor textarea');
  const confirm = (el: TaskBoard): HTMLButtonElement => $(el, '#confirm-new-task');
  const error = (el: TaskBoard): HTMLElement => $(el, '#new-task-error');
  const radios = (el: TaskBoard): HTMLInputElement[] => [
    ...el.querySelectorAll<HTMLInputElement>('#new-task-kind-options input'),
  ];
  const type = (field: HTMLInputElement | HTMLTextAreaElement, value: string): void => {
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const created = (): Result<object> =>
    ok({ card: { ...STATE.cards[0]!, frontmatterTitle: 'Cache warmup' } });

  it('one button opens it for every kind with no template, on a seed', () => {
    const el = mountTasks();
    expect([...el.querySelectorAll('.board-new-card')].map((b) => b.textContent)).toEqual([
      '+ New task',
      '+ New brief',
    ]);
    open(el);

    expect(isOpen(el, 'new-task-dialog')).toBe(true);
    expect(radios(el).map((radio) => [radio.value, radio.checked])).toEqual([
      ['seed', true],
      ['bug', false],
      ['tweak', false],
    ]);
    expect(confirm(el).disabled).toBe(true);
  });

  it('is named for its kind when there is one, with no choice to make', () => {
    const el = mountTasks([kinds[0]!, WRITTEN[1]!]);
    expect($(el, '[data-action="new-task"]').textContent).toBe('+ New bug');
    open(el);
    expect($(el, '#new-task-dialog').getAttribute('title')).toBe('New bug');
    expect($(el, '#new-task-kinds').hidden).toBe(true);
  });

  it('has no button where every kind has a template', () => {
    expect(mountTasks([kinds[0]!]).querySelector('[data-action="new-task"]')).toBeNull();
  });

  it('sends a body alone, closes on the reply, and keeps the kind for the next card', async () => {
    const el = mountTasks();
    open(el);
    radios(el)[1]!.click();
    type(body(el), '# Cache warmup\n');
    expect(confirm(el).disabled).toBe(false);
    answerNext(created());

    confirm(el).click();
    expect(isOpen(el, 'new-task-dialog')).toBe(true);
    expect(confirm(el).disabled).toBe(true);
    await flush();

    expect(opsOf('create-card')).toEqual([
      { type: 'create-card', boardPath: BOARD, kind: 'bug', body: '# Cache warmup\n' },
    ]);
    expect(isOpen(el, 'new-task-dialog')).toBe(false);
    expect(notified).toHaveBeenCalledWith({ message: 'Created “Cache warmup”.', type: 'success' });

    open(el);
    expect(body(el).value).toBe('');
    expect(radios(el).find((radio) => radio.checked)!.value).toBe('bug');
  });

  it('a refusal shows in the window and loses nothing written', async () => {
    const el = mountTasks();
    open(el);
    type(title(el), ' Idea ');
    type(body(el), 'Words');
    answerNext(fail('TASKS_BRIEF_EXISTS', '“idea.md” already exists here'));
    confirm(el).click();
    await flush();

    expect(isOpen(el, 'new-task-dialog')).toBe(true);
    expect(error(el).hidden).toBe(false);
    expect(error(el).textContent).toBe('“idea.md” already exists here');
    expect([title(el).value, body(el).value]).toEqual([' Idea ', 'Words']);
    expect(notified).not.toHaveBeenCalled();

    answerNext(created());
    confirm(el).click();
    expect(error(el).hidden).toBe(true);
    await flush();
    expect(isOpen(el, 'new-task-dialog')).toBe(false);
  });

  it('keeps a draft through Escape, and Cancel clears it', () => {
    const el = mountTasks();
    open(el);
    type(body(el), 'Half a thought');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(isOpen(el, 'new-task-dialog')).toBe(false);

    open(el);
    expect(body(el).value).toBe('Half a thought');
    $(el, '#cancel-new-task').click();
    open(el);
    expect(body(el).value).toBe('');
  });

  it('a reply for a cancelled draft leaves the next one alone', async () => {
    const el = mountTasks();
    open(el);
    type(title(el), 'First');
    let answer!: (result: Result<object>) => void;
    host.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    confirm(el).click();
    $(el, '#cancel-new-task').click();
    open(el);
    type(title(el), 'Second');
    answer(created());
    await flush();

    expect(isOpen(el, 'new-task-dialog')).toBe(true);
    expect(title(el).value).toBe('Second');
    expect(notified).toHaveBeenCalledWith({ message: 'Created “Cache warmup”.', type: 'success' });
  });
});

describe('card title', () => {
  const openTitle = (el: TaskBoard): void => {
    $(el, `.card-menu-btn[data-path="${CARD}"]`).click();
    el.dispatchEvent(new CustomEvent('options-menu-select', { detail: { itemId: 'set-title' } }));
  };

  it('saves a new title through set-title', async () => {
    const el = mount();
    openTitle(el);
    $<HTMLInputElement>(el, '#set-title-input').value = ' Sign-in flow ';
    answerNext(ok());

    $(el, '#confirm-set-title').click();
    expect(isOpen(el, 'set-title-dialog')).toBe(false);
    await flush();

    expect(host.mock.calls[0]![0]).toEqual({
      type: 'set-title',
      path: CARD,
      title: 'Sign-in flow',
    });
    expect(notified).toHaveBeenCalledWith({ message: 'Title updated.', type: 'success' });
  });

  it('a blank title removes it', async () => {
    const el = mount();
    openTitle(el);
    $<HTMLInputElement>(el, '#set-title-input').value = '   ';
    answerNext(ok());

    $(el, '#confirm-set-title').click();
    await flush();

    expect(host.mock.calls[0]![0]).toEqual({ type: 'set-title', path: CARD, title: null });
    expect(notified).toHaveBeenCalledWith({ message: 'Title removed.', type: 'success' });
  });

  it('a refusal is a notification with the host’s message', async () => {
    const el = mount();
    openTitle(el);
    answerNext(
      fail('DRAFT_SAVE_IN_PROGRESS', 'That file is being edited right now — try again in a moment.')
    );

    $(el, '#confirm-set-title').click();
    await flush();

    expect(notified).toHaveBeenCalledWith({
      message: 'That file is being edited right now — try again in a moment.',
      type: 'error',
    });
  });

  it('Cancel asks nothing', async () => {
    const el = mount();
    openTitle(el);
    $(el, '#cancel-set-title').click();
    await flush();
    expect(isOpen(el, 'set-title-dialog')).toBe(false);
    expect(host).not.toHaveBeenCalled();
  });
});

describe('card tags', () => {
  const openTags = (el: TaskBoard): void => {
    $(el, `.card-menu-btn[data-path="${CARD}"]`).click();
    el.dispatchEvent(new CustomEvent('options-menu-select', { detail: { itemId: 'set-tags' } }));
  };
  const checked = (el: TaskBoard): string[] =>
    [...el.querySelectorAll<HTMLInputElement>('#tag-options input:checked')].map(
      (input) => input.dataset.tag!
    );

  it('saves the checked tags through set-tags', async () => {
    const el = mount();
    openTags(el);
    const ui = $<HTMLInputElement>(el, '#tag-options input[data-tag="ui"]');
    ui.checked = true;
    answerNext(ok());

    $(el, '#confirm-set-tags').click();
    expect(isOpen(el, 'set-tags-dialog')).toBe(false);
    await flush();

    expect(host.mock.calls[0]![0]).toEqual({ type: 'set-tags', path: CARD, tags: ['infra', 'ui'] });
    expect(notified).toHaveBeenCalledWith({ message: 'Tags updated.', type: 'success' });
  });

  it('adds a tag to the registry at once, checked, keeping the other checks', async () => {
    const el = mount();
    openTags(el);
    $<HTMLInputElement>(el, '#new-tag-input').value = ' Perf ';
    answerNext(ok({ tags: ['infra', 'ui', 'Perf'] }));

    $(el, '#add-new-tag').click();
    await flush();

    expect(host.mock.calls[0]![0]).toEqual({ type: 'add-tag', tag: 'Perf' });
    expect(checked(el)).toEqual(['infra', 'Perf']);
    expect($<HTMLInputElement>(el, '#new-tag-input').value).toBe('');
    el.setState(structuredClone(STATE));
    expect(checked(el)).toEqual(['infra', 'Perf']);
  });

  it('a refused add is a notification; the options stay as they were', async () => {
    const el = mount();
    openTags(el);
    $<HTMLInputElement>(el, '#new-tag-input').value = 'x';
    answerNext(fail('VALIDATION_ERROR', 'tasks.yaml tags cannot be patched'));

    $(el, '#add-new-tag').click();
    await flush();

    expect(notified).toHaveBeenCalledWith({
      message: 'tasks.yaml tags cannot be patched',
      type: 'error',
    });
    expect(checked(el)).toEqual(['infra']);
  });

  it('a refused save is a notification', async () => {
    const el = mount();
    openTags(el);
    answerNext(fail('API_ERROR', ''));

    $(el, '#confirm-set-tags').click();
    await flush();

    expect(notified).toHaveBeenCalledWith({
      message: 'Could not set the card tags.',
      type: 'error',
    });
  });
});

describe('move to stage…', () => {
  const openMove = (el: TaskBoard): void => {
    $(el, `.card-menu-btn[data-path="${CARD}"]`).click();
    el.dispatchEvent(
      new CustomEvent('options-menu-select', { detail: { itemId: 'move-to-stage' } })
    );
  };

  it('defaults to the current pointer stage/phase and updates phases when stage changes', async () => {
    const el = mount();
    openMove(el);

    expect(isOpen(el, 'move-stage-dialog')).toBe(true);
    const stageSelect = $<HTMLSelectElement>(el, '#move-stage-select');
    const phaseSelect = $<HTMLSelectElement>(el, '#move-phase-select');
    const colSelect = $<HTMLSelectElement>(el, '#move-column-select');

    expect(stageSelect.value).toBe('2');
    expect(phaseSelect.value).toBe('docs/tasks/stage2/phase1');
    expect(colSelect.value).toBe('todo');

    stageSelect.value = '1';
    stageSelect.dispatchEvent(new Event('change', { bubbles: true }));
    expect([...phaseSelect.options].map((o) => o.value)).toEqual([
      'docs/tasks/stage1/phase1',
      'docs/tasks/stage1/phase2',
    ]);
    phaseSelect.value = 'docs/tasks/stage1/phase2';
    colSelect.value = 'doing';

    answerNext(
      ok({ card: { ...STATE.cards[0], path: 'docs/tasks/stage1/phase2/specs/login.md' } })
    );
    answerNext(ok({ references: [] }));

    $(el, '#confirm-move-stage').click();
    expect(isOpen(el, 'move-stage-dialog')).toBe(false);
    await flush();

    expect(host.mock.calls[0]![0]).toEqual({
      type: 'move-file',
      path: CARD,
      target: { boardPath: 'docs/tasks/stage1/phase2', column: 'doing' },
    });
  });

  it('Cancel closes the dialog without sending an op', async () => {
    const el = mount();
    openMove(el);
    $(el, '#cancel-move-stage').click();
    await flush();
    expect(isOpen(el, 'move-stage-dialog')).toBe(false);
    expect(host).not.toHaveBeenCalled();
  });
});

describe('the stage view dialogs', () => {
  const stage = (): SharedTaskStageState => ({
    stage: 1,
    columns: STATE.columns,
    kinds: STATE.kinds,
    phases: [{ phase: 1, path: BOARD, label: 'Phase 1', cards: structuredClone(STATE.cards) }],
    pool: STATE.pool,
    housekeeping: [],
    tags: STATE.tags,
    defaultColumn: 'todo',
    doneColumn: 'doing',
  });

  it('supports Edit title…, Edit tags…, and phase ⋯ + New <kind> on Stage view', () => {
    const el = mount('stage');
    el.setStageState(stage());

    $(el, `.card-menu-btn[data-path="${CARD}"]`).click();
    el.dispatchEvent(new CustomEvent('options-menu-select', { detail: { itemId: 'set-title' } }));
    expect(isOpen(el, 'set-title-dialog')).toBe(true);
    $(el, '#cancel-set-title').click();

    $(el, `.card-menu-btn[data-path="${CARD}"]`).click();
    el.dispatchEvent(new CustomEvent('options-menu-select', { detail: { itemId: 'set-tags' } }));
    expect(isOpen(el, 'set-tags-dialog')).toBe(true);
    $(el, '#cancel-set-tags').click();

    $(el, '.phase-menu-btn[data-phase="1"]').click();
    el.dispatchEvent(
      new CustomEvent('options-menu-select', { detail: { itemId: 'phase-new:brief' } })
    );
    expect(isOpen(el, 'new-brief-dialog')).toBe(true);
    expect($(el, '#new-brief-dialog').getAttribute('title')).toBe('New brief');
    expect(host).not.toHaveBeenCalled();
  });
});

describe('confirmations (<modal-dialog id="confirm-dialog">)', () => {
  it('asks about moved links in its own dialog with a path list, and fixes on confirm without window.confirm', async () => {
    const nativeConfirm = vi.spyOn(window, 'confirm');
    const el = mount();
    const refs = ['docs/tasks/stage1/phase1/briefs/a.md', 'docs/tasks/stage1/phase1/specs/b.md'];
    answerNext(ok({ card: { ...STATE.cards[0], path: 'docs/tasks/unassigned/specs/login.md' } }));
    answerNext(ok({ references: refs }));
    answerNext(ok({ fixed: 2 }));

    $(el, `.card-menu-btn[data-path="${CARD}"]`).click();
    el.dispatchEvent(
      new CustomEvent('options-menu-select', { detail: { itemId: 'move-file:pool' } })
    );
    await flush();

    expect(nativeConfirm).not.toHaveBeenCalled();
    expect(isOpen(el, 'confirm-dialog')).toBe(true);
    expect($(el, '#confirm-dialog').getAttribute('title')).toBe('Update links to moved card?');
    expect(
      [...el.querySelectorAll('#confirm-dialog .confirm-paths code')].map((c) => c.textContent)
    ).toEqual(refs);
    expect($(el, '#accept-confirm').hasAttribute('data-autofocus')).toBe(true);

    $(el, '#accept-confirm').click();
    expect(isOpen(el, 'confirm-dialog')).toBe(false);
    await flush();

    expect(opsOf('fix-references')).toEqual([
      {
        type: 'fix-references',
        path: 'docs/tasks/unassigned/specs/login.md',
        from: CARD,
        referencingPaths: refs,
      },
    ]);
    expect(notified).toHaveBeenCalledWith({
      message: 'Updated links in 2 file(s).',
      type: 'success',
    });
    nativeConfirm.mockRestore();
  });

  it('declining the moved-links dialog sends no fix-references op', async () => {
    const el = mount();
    answerNext(ok({ card: { ...STATE.cards[0], path: 'docs/tasks/unassigned/specs/login.md' } }));
    answerNext(ok({ references: ['docs/tasks/stage1/phase1/briefs/a.md'] }));

    $(el, `.card-menu-btn[data-path="${CARD}"]`).click();
    el.dispatchEvent(
      new CustomEvent('options-menu-select', { detail: { itemId: 'move-file:pool' } })
    );
    await flush();

    expect(isOpen(el, 'confirm-dialog')).toBe(true);
    $(el, '#cancel-confirm').click();
    await flush();

    expect(isOpen(el, 'confirm-dialog')).toBe(false);
    expect(opsOf('fix-references')).toEqual([]);
  });

  it('asks before Take latest with Cancel focused by default, and resolves only when confirmed', async () => {
    const nativeConfirm = vi.spyOn(window, 'confirm');
    const el = mount();
    const diverged = structuredClone(STATE);
    diverged.cards[0]!.diverged = 'metadata';
    el.setState(diverged);

    // First attempt: dismiss via Cancel -> no resolve op.
    $(el, `.card-menu-btn[data-path="${CARD}"]`).click();
    el.dispatchEvent(
      new CustomEvent('options-menu-select', { detail: { itemId: 'resolve-take-latest' } })
    );
    await flush();

    expect(nativeConfirm).not.toHaveBeenCalled();
    expect(isOpen(el, 'confirm-dialog')).toBe(true);
    expect($(el, '#confirm-dialog').getAttribute('title')).toBe('Discard local changes?');
    expect($(el, '#cancel-confirm').hasAttribute('data-autofocus')).toBe(true);
    $(el, '#cancel-confirm').click();
    await flush();
    expect(opsOf('resolve')).toEqual([]);

    // Second attempt: confirm -> sends resolve op with take-latest.
    answerNext(ok({ card: { ...STATE.cards[0], diverged: undefined } }));
    $(el, `.card-menu-btn[data-path="${CARD}"]`).click();
    el.dispatchEvent(
      new CustomEvent('options-menu-select', { detail: { itemId: 'resolve-take-latest' } })
    );
    await flush();

    $(el, '#accept-confirm').click();
    await flush();
    expect(opsOf('resolve')).toEqual([{ type: 'resolve', path: CARD, mode: 'take-latest' }]);
    expect(notified).toHaveBeenCalledWith({
      message: 'Draft discarded — showing latest.',
      type: 'success',
    });
    nativeConfirm.mockRestore();
  });
});
