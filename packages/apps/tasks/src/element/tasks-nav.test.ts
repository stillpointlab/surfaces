// @vitest-environment jsdom
/// <reference lib="dom" />
import { answerOps, fail, ok, setErrorHandler } from '@stillpointlab/common-format/app';
import { describeAppElementContract } from '@stillpointlab/common-format/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import './tasks-nav.js';

import type { TasksNav, TasksNavLinks, TasksNavOps, TasksNavState } from './tasks-nav.js';
import type { AppOp, Result } from '@stillpointlab/common-format/app';

const host = vi.fn<(op: AppOp<TasksNavOps>) => Promise<Result<object>>>();
const notified = vi.fn();
const navigated = vi.fn();
const reloads = vi.fn();
const reported = vi.fn();

const BASE = '/tasks/view_1';
const LINKS: TasksNavLinks = {
  stage: (stage) => `${BASE}/stage/${stage}`,
  phase: (stage, phase) => `${BASE}/stage/${stage}?phase=${phase}`,
  backlog: () => `${BASE}/backlog`,
  board: (path) => `${BASE}?path=${encodeURIComponent(path)}`,
};

const NAV = {
  stages: [
    {
      stage: 2,
      phases: [{ phase: 1, path: 'docs/tasks/stage2/phase1', label: 'Phase 1' }],
    },
    {
      stage: 3,
      phases: [
        { phase: 6, path: 'docs/tasks/stage3/phase6', label: 'Phase 6' },
        { phase: 7, path: 'docs/tasks/stage3/phase7', label: 'Phase 7' },
      ],
    },
  ],
  other: [{ path: 'docs/other/board', label: 'Other <board>' }],
};

const state = (overrides: Partial<TasksNavState> = {}): TasksNavState => ({
  nav: NAV,
  current: { stage: 3, phase: null, other: false, boardPath: '' },
  currentPointer: { stage: 3, phase: 6 },
  currentPointerPath: 'docs/tasks/stage3/phase6',
  doneColumn: 'done',
  backlogCount: 5,
  ...overrides,
});

const mount = (next: TasksNavState = state(), links: TasksNavLinks | null = LINKS): TasksNav => {
  const el = document.createElement('spl-tasks-nav') as TasksNav;
  el.links = links;
  document.body.appendChild(el);
  el.addEventListener('notification', (event) => notified((event as CustomEvent).detail));
  el.addEventListener('navigate', (event) => navigated((event as CustomEvent).detail.href));
  el.addEventListener('reload-request', () => reloads());
  el.setState(next);
  return el;
};

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const answerNext = (result: Result<object>): void => {
  host.mockImplementationOnce(() => Promise.resolve(result));
};
const change = (select: HTMLSelectElement, value: string): void => {
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
};

let stopHost: () => void = () => {};
beforeEach(() => {
  host.mockImplementation(() => new Promise(() => {}));
  stopHost = answerOps<TasksNavOps>(document, (op) => host(op));
  setErrorHandler((message) => reported(message));
});
afterEach(() => {
  stopHost();
  document.body.innerHTML = '';
  for (const mock of [host, notified, navigated, reloads, reported]) mock.mockReset();
});

describe('Row 1 strip', () => {
  it('renders Stage tabs (★ on pointer stage), Backlog tab with live count, + Stage, and removes old dropdown/buttons', async () => {
    const el = mount();
    await el.whenReady();

    const stageTabs = [
      ...el.querySelectorAll('.tasks-tab:not(.tasks-tab--backlog):not(.tasks-tab--other)'),
    ];
    expect(stageTabs.map((tab) => tab.querySelector('.tasks-tab-link')!.textContent)).toEqual([
      'Stage 2',
      'Stage 3 ★',
    ]);
    expect(stageTabs.map((tab) => tab.classList.contains('is-active'))).toEqual([false, true]);
    expect(stageTabs[0]!.querySelector('.tasks-tab-link')!.getAttribute('href')).toBe(
      `${BASE}/stage/2`
    );

    const backlogTab = el.querySelector('.tasks-tab--backlog')!;
    expect(backlogTab.classList.contains('is-active')).toBe(false);
    expect(backlogTab.querySelector('.tasks-tab-link')!.getAttribute('href')).toBe(
      `${BASE}/backlog`
    );
    expect(backlogTab.querySelector('.tasks-count-badge')!.textContent).toBe('5');

    expect(el.querySelector('.tasks-new-stage')!.textContent).toBe('+ Stage');
    expect(el.querySelector('.tasks-new-phase')!.textContent).toBe('+ Phase');

    // Old per-tab phase <select> and top-strip Set current / Close… controls are retired.
    expect(el.querySelector('.tasks-tab-filter')).toBeNull();
    expect(el.querySelector('.tasks-set-current')).toBeNull();
    expect(el.querySelector('.tasks-close')).toBeNull();
  });

  it('activates the Backlog tab when current.backlog is true and updates live badge/counter', () => {
    const el = mount(
      state({ current: { stage: null, phase: null, other: false, backlog: true, boardPath: '' } })
    );
    expect(el.querySelector('.tasks-tab--backlog')!.classList.contains('is-active')).toBe(true);
    expect(el.querySelector('.tasks-tab.is-active:not(.tasks-tab--backlog)')).toBeNull();
    expect(el.querySelector('.tasks-new-phase')).toBeNull();

    el.backlogCount = 9;
    expect(el.querySelector('.tasks-tab--backlog .tasks-count-badge')!.textContent).toBe('9');

    el.cardCounter = 'Showing 3 of 9';
    const counter = el.querySelector<HTMLElement>('.tasks-card-counter')!;
    expect(counter.hidden).toBe(false);
    expect(counter.textContent).toBe('Showing 3 of 9');
  });

  it('puts boards outside the stages in a Boards… bucket, escaped', () => {
    const el = mount(
      state({ current: { stage: null, phase: null, other: true, boardPath: 'docs/other/board' } })
    );
    const bucket = el.querySelector('.tasks-tab--other')!;
    expect(bucket.classList.contains('is-active')).toBe(true);
    const options = [...bucket.querySelectorAll<HTMLOptionElement>('option')];
    expect(options.map((option) => [option.value, option.textContent, option.selected])).toEqual([
      ['', 'Boards…', false],
      ['docs/other/board', 'Other <board>', true],
    ]);
    expect(el.querySelector('.tasks-tab.is-active:not(.tasks-tab--other)')).toBeNull();
  });

  it('has no bucket without other boards and no ★ without a pointer', () => {
    const el = mount(
      state({ nav: { ...NAV, other: [] }, currentPointer: null, currentPointerPath: null })
    );
    expect(el.querySelector('.tasks-tab--other')).toBeNull();
    expect(el.textContent).not.toContain('★');
  });

  it('without links, renders tab names as text', () => {
    const el = mount(state(), null);
    expect(el.querySelector('a')).toBeNull();
    expect(el.querySelector('.tasks-tab-link')!.textContent).toBe('Stage 2');
  });

  it('a new state re-renders the strip and keeps the close dialog attached', () => {
    const el = mount();
    const dialog = el.querySelector('#close-dialog');
    el.setState(state({ currentPointer: { stage: 2, phase: 1 } }));
    expect(el.querySelector('#close-dialog')).toBe(dialog);
    expect(el.lastElementChild!.classList.contains('tasks-nav-dialogs')).toBe(true);
    expect(el.querySelector('.tasks-tab-link')!.textContent).toBe('Stage 2 ★');
  });
});

describe('navigation', () => {
  it('choosing a board from the bucket asks to go to its link', () => {
    const el = mount();
    change(el.querySelector<HTMLSelectElement>('.tasks-other-select')!, 'docs/other/board');
    expect(navigated).toHaveBeenCalledWith(`${BASE}?path=docs%2Fother%2Fboard`);
  });

  it('asks with a bubbling, composed, cancelable navigate, which a host claims', () => {
    const el = mount();
    const seen: Event[] = [];
    const claim = (event: Event): void => {
      seen.push(event);
      event.preventDefault();
    };
    document.addEventListener('navigate', claim);
    change(el.querySelector<HTMLSelectElement>('.tasks-other-select')!, 'docs/other/board');
    document.removeEventListener('navigate', claim);
    expect(seen).toHaveLength(1);
    expect(seen[0]!.bubbles && seen[0]!.composed && seen[0]!.cancelable).toBe(true);
    expect(seen[0]!.defaultPrevented).toBe(true);
  });
});

describe('creating a stage or phase', () => {
  it('+ Stage asks create-stage-phase, announces it, and goes to the new phase', async () => {
    const el = mount();
    answerNext(ok({ stage: 4, phase: 1 }));
    el.querySelector<HTMLButtonElement>('.tasks-new-stage')!.click();
    await flush();

    expect(host.mock.calls[0]![0]).toEqual({ type: 'create-stage-phase', kind: 'stage' });
    expect(notified).toHaveBeenCalledWith({
      message: 'Created stage 4 / phase 1 — local until check-in.',
      type: 'success',
    });
    expect(navigated).toHaveBeenCalledWith(`${BASE}/stage/4?phase=1`);
  });

  it('+ Phase button next to + Stage asks for the current stage’s next phase and navigates to it', async () => {
    const el = mount();
    answerNext(ok({ stage: 3, phase: 8 }));
    el.querySelector<HTMLButtonElement>('.tasks-new-phase')!.click();
    await flush();

    expect(host.mock.calls[0]![0]).toEqual({ type: 'create-stage-phase', kind: 'phase', stage: 3 });
    expect(navigated).toHaveBeenCalledWith(`${BASE}/stage/3?phase=8`);
  });

  it('createPhase asks for the stage’s next phase and navigates to it', async () => {
    const el = mount();
    answerNext(ok({ stage: 3, phase: 8 }));
    await el.createPhase(3);

    expect(host.mock.calls[0]![0]).toEqual({ type: 'create-stage-phase', kind: 'phase', stage: 3 });
    expect(navigated).toHaveBeenCalledWith(`${BASE}/stage/3?phase=8`);
  });

  it('a refusal is reported and notified, and goes nowhere', async () => {
    const el = mount();
    answerNext(fail('NOT_FOUND', 'Task stage with id 3 not found'));
    el.querySelector<HTMLButtonElement>('.tasks-new-stage')!.click();
    await flush();

    expect(notified).toHaveBeenCalledWith({
      message: 'Task stage with id 3 not found',
      type: 'error',
    });
    expect(reported).toHaveBeenCalledWith('Failed to create the stage/phase');
    expect(navigated).not.toHaveBeenCalled();
  });
});

describe('Set current', () => {
  it('setCurrentPhase asks set-current, announces it, and asks for a reload', async () => {
    const el = mount();
    answerNext(ok());
    await el.setCurrentPhase(3, 7);

    expect(host.mock.calls[0]![0]).toEqual({ type: 'set-current', stage: 3, phase: 7 });
    expect(notified).toHaveBeenCalledWith({
      message: 'Current phase updated — local until check-in.',
      type: 'success',
    });
    expect(reloads).toHaveBeenCalledOnce();
  });

  it('a refusal notifies and asks for no reload', async () => {
    const el = mount();
    answerNext(fail('API_ERROR', ''));
    await el.setCurrentPhase(3, 7);

    expect(notified).toHaveBeenCalledWith({
      message: 'Could not set the current phase.',
      type: 'error',
    });
    expect(reloads).not.toHaveBeenCalled();
  });
});

describe('closing a phase or stage', () => {
  const CARDS = [
    { path: 'docs/tasks/stage3/phase6/specs/a.md', title: 'a.md', column: 'doing' },
    { path: 'docs/tasks/stage3/phase6/specs/b.md', title: 'b.md', column: 'done' },
    { path: 'docs/tasks/stage3/phase6/specs/c.md', title: 'c.md', column: null },
  ];
  const isOpen = (el: TasksNav): boolean =>
    el.querySelector('#close-dialog')!.hasAttribute('is-open');

  it('openClose offers the pointer phase’s unfinished cards, all checked', async () => {
    const el = mount();
    answerNext(ok({ cards: CARDS }));
    await el.openClose('phase');

    expect(host.mock.calls[0]![0]).toEqual({
      type: 'close-candidates',
      path: 'docs/tasks/stage3/phase6',
    });
    expect(isOpen(el)).toBe(true);
    expect(el.querySelector('#close-dialog')!.getAttribute('title')).toBe('Close phase');
    expect(el.querySelector('#close-summary')!.textContent).toBe(
      "Closes stage 3 / phase 6: the current pointer advances to stage 3 / next phase (created if it doesn't exist yet)."
    );
    const rows = [...el.querySelectorAll<HTMLInputElement>('#close-cards input')];
    expect(rows.map((input) => [input.dataset.path, input.checked])).toEqual([
      [CARDS[0]!.path, true],
      [CARDS[2]!.path, true],
    ]);
    expect(el.querySelector('#close-cards')!.textContent).toContain('needs attention');
  });

  it('a stage close names the next stage; a clean phase says so', async () => {
    const el = mount();
    answerNext(ok({ cards: [CARDS[1]] }));
    await el.openClose('stage');

    expect(el.querySelector('#close-dialog')!.getAttribute('title')).toBe('Close stage');
    expect(el.querySelector('#close-summary')!.textContent).toContain('stage 4 / phase 1');
    expect(el.querySelector('#close-cards')!.textContent!.trim()).toBe(
      'No unfinished cards — clean close.'
    );
  });

  const reminders = (el: TasksNav): string[] =>
    [...el.querySelectorAll('#close-reminder li')].map((li) => li.textContent!.trim());

  it('reminds of the changelog and the tag on a board that keeps no documents', async () => {
    const el = mount();
    answerNext(ok({ cards: CARDS }));
    await el.openClose('phase');
    expect(reminders(el)).toEqual([
      'Bring the changelog up to this phase.',
      "Tag the phase's last merge.",
    ]);
    expect(el.querySelector('#close-reminder a')).toBeNull();
  });

  it('links the stage’s documents, the reflections for a stage’s close only', async () => {
    const path = 'docs/tasks/stage3/phase7/changelogs/log.md';
    const documents = [
      { kind: 'changelog', cards: [{ path, title: 'Stage 3 changelog' }] },
      { kind: 'followup', cards: [] },
      { kind: 'reflection', cards: [{ path: 'r.md', title: 'Stage 3 reflections' }] },
    ];
    const el = mount();
    el.links = { ...el.links!, card: (stage, card) => `#${stage}/${card}` };
    answerNext(ok({ cards: CARDS, documents }));
    await el.openClose('phase');
    expect(reminders(el)).toEqual([
      'Bring the changelog up to this phase: Stage 3 changelog',
      'Log what was put off: no card in stage 3 yet',
      "Tag the phase's last merge.",
    ]);
    const link = el.querySelector<HTMLAnchorElement>('#close-reminder a')!;
    expect(link.getAttribute('href')).toBe(`#3/${path}`);

    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true }));
    expect(isOpen(el)).toBe(true);
    link.click();
    expect(isOpen(el)).toBe(false);

    answerNext(ok({ cards: CARDS, documents }));
    await el.openClose('stage');
    expect(reminders(el)).toEqual([
      'Bring the changelog up to this stage: Stage 3 changelog',
      'Log what was put off: no card in stage 3 yet',
      'Write the reflections: Stage 3 reflections',
      "Tag the stage's last merge.",
    ]);
  });

  it('a candidates refusal shows in the list', async () => {
    const el = mount();
    answerNext(fail('NOT_FOUND', 'gone'));
    await el.openClose('phase');

    expect(el.querySelector('#close-cards')!.textContent!.trim()).toBe(
      'Could not load the phase board.'
    );
  });

  it('confirm closes with the checked paths, announces it and goes to the target', async () => {
    const el = mount();
    answerNext(ok({ cards: CARDS }));
    await el.openClose('phase');
    el.querySelector<HTMLInputElement>(
      `#close-cards input[data-path="${CARDS[2]!.path}"]`
    )!.checked = false;
    answerNext(ok({ target: { stage: 3, phase: 7 }, moved: 1, created: true }));

    el.querySelector<HTMLButtonElement>('#confirm-close')!.click();
    expect(isOpen(el)).toBe(false);
    await flush();

    expect(host.mock.calls[1]![0]).toEqual({
      type: 'close',
      kind: 'phase',
      paths: [CARDS[0]!.path],
    });
    expect(notified).toHaveBeenCalledWith({
      message:
        'Closed — pointer now at stage 3 / phase 7 (created), 1 card(s) moved. Local until check-in.',
      type: 'success',
    });
    expect(navigated).toHaveBeenCalledWith(`${BASE}/stage/3?phase=7`);
  });

  it('a close refusal notifies and goes nowhere; Cancel asks nothing', async () => {
    const el = mount();
    answerNext(ok({ cards: [] }));
    await el.openClose('phase');
    el.querySelector<HTMLButtonElement>('#cancel-close')!.click();
    expect(isOpen(el)).toBe(false);
    expect(host).toHaveBeenCalledOnce();

    answerNext(ok({ cards: [] }));
    await el.openClose('phase');
    answerNext(fail('TASKS_NO_CURRENT_POINTER', 'tasks.yaml has no current: pointer'));
    el.querySelector<HTMLButtonElement>('#confirm-close')!.click();
    await flush();

    expect(notified).toHaveBeenCalledWith({
      message: 'tasks.yaml has no current: pointer',
      type: 'error',
    });
    expect(navigated).not.toHaveBeenCalled();
  });

  it('without a pointer, openClose opens nothing', async () => {
    const el = mount(state({ currentPointer: null, currentPointerPath: null }));
    await el.openClose('phase');
    expect(isOpen(el)).toBe(false);
    expect(host).not.toHaveBeenCalled();
  });
});

describeAppElementContract<TasksNavState, TasksNav>('spl-tasks-nav', {
  state: state(),
  trigger: (el) => el.querySelector<HTMLButtonElement>('.tasks-new-stage')!.click(),
});
