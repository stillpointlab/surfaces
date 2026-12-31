// The task board in the surfaces harness (`npm run dev`), with its tab strip,
// <spl-tasks-nav>, above it. Every fixture runs on the tasks core: an in-memory
// host holds a workspace's files, answers both elements' ops with the core's
// rules and re-projects, so an edit shows on every fixture over the same files
// until the page reloads. The workshop is a hand-built folder with every card
// state; "This repository" is this repository's own docs/tasks/. The controls
// switch the host off (every op unhandled, so the optimistic render rolls back)
// or make it refuse the next op, for the bare elements' host and the shell's
// alike. Requests the elements raise show in the event log. The "Dialog:"
// fixtures open each of the board's dialogs on the workshop. The strip's links
// are `#` anchors: where a phase lives is a host's.
// The "Create" fixture answers the create form with the core's `seed`, in the
// folder the "Create in" control chose, and shows the new manifest's first board.
// "Shell over the memory host" is the app as a page: `<spl-tasks-app>` over the
// workshop, driven as a host's client half drives it (shell.ts).
import '../src/element/index.js';
import '../src/element/create.js';
import '../src/shell/index.js';

import { renderMarkdown } from '@stillpointlab/md-format/markdown';
import { setPreviewRenderer } from '@stillpointlab/md-format/preview';

import { answerCreate, CREATE_TARGETS } from '../../../../tooling/harness/create-host';
import { tasksCore } from '../src/core.js';

import { attachHost } from './host.js';
import { repoWorkspace } from './repo.js';
import {
  blockOf,
  openShell,
  refuseNextShellOp,
  setShellAnswering,
  setSimulatePushRace,
  SHELL_TAG,
  shellIsShown,
  showShell,
} from './shell.js';
import { emptyWorkshop, prWorkshop, WORKSHOP_BOARD, workshop } from './workshop.js';
import { navOf, workspace } from './workspace.js';

import type { HarnessElements, HarnessFormat } from '../../../../tooling/harness/types';
import type { TasksCreateFields } from '../src/createRules.js';
import type { TasksCreate } from '../src/element/create.js';
import type { TaskBoard, TasksNav, TasksNavLinks } from '../src/element/index.js';
import type { HarnessHost, HarnessView } from './host.js';
import type { Workspace } from './workspace.js';

// The cards' previews need a renderer: here the md format's own, unsanitized,
// which is fine for the harness and never for a host.
setPreviewRenderer((content) => renderMarkdown(content));

const TAG = 'spl-task-board';
const NAV_TAG = 'spl-tasks-nav';
const CREATE_TAG = 'spl-tasks-create';
const NAV_LINKS: TasksNavLinks = {
  stage: (stage) => `#stage/${stage}`,
  phase: (stage, phase) => `#stage/${stage}?phase=${phase}`,
  backlog: () => '#backlog',
  board: (path) => `#board/${path}`,
};

/** The workspaces, kept for the page's life so edits carry across fixtures. */
const WORKSPACES = {
  workshop: workshop(),
  prWorkshop: prWorkshop(),
  unpointed: workshop({ pointer: false }),
  empty: emptyWorkshop(),
  repo: repoWorkspace(),
};

let host: HarnessHost | null = null;
let answering = true;
let createTarget = CREATE_TARGETS['a folder']!;
let stopCreate: (() => void) | null = null;

/** Show the create form, or the board and strip; the other blocks hide. */
function showCreate(elements: HarnessElements, on: boolean): void {
  // First, so the bare elements are back on the page.
  showShell(elements, false);
  for (const tag of [TAG, NAV_TAG, CREATE_TAG]) {
    const block = blockOf(elements.extras[tag]);
    if (block) block.hidden = (tag === CREATE_TAG) !== on;
  }
}

/** The create form, answered by the core's seed like a host's create endpoint. */
function createOf(elements: HarnessElements): TasksCreate {
  const form = elements.extras[CREATE_TAG] as TasksCreate;
  if (form.parentElement) form.parentElement.style.height = 'auto';
  stopCreate ??= answerCreate<TasksCreateFields>(form, {
    seed: (input) => tasksCore.seed(input),
    target: () => createTarget,
    created: (plan) => {
      const files = Object.fromEntries(
        plan.files.map((file) => [file.path, (file as { content: string }).content])
      );
      const ws = workspace(plan.manifestPath, {}, { edited: files });
      const first = navOf(ws)?.nav.stages[0]?.phases[0]?.path;
      showCreate(elements, false);
      show(elements, ws, first !== undefined ? { board: first } : undefined);
    },
  });
  return form;
}

/**
 * The board and the strip, with the host attached once. A host page makes the
 * board `display: contents` and lays its pool sidebar and board out in a grid
 * (Context Manager's task board page does), so the harness pane does the same,
 * at full height.
 */
function elementsOf(elements: HarnessElements): TaskBoard {
  const board = elements.extras[TAG] as TaskBoard;
  const nav = elements.extras[NAV_TAG] as TasksNav;
  board.setAttribute('storage-key', 'harness');
  board.style.display = 'contents';
  const pane = board.parentElement;
  if (pane) {
    Object.assign(pane.style, {
      height: 'auto',
      display: 'grid',
      gridTemplateColumns: 'auto minmax(0, 1fr)',
      alignItems: 'start',
      gap: '12px',
    });
  }
  nav.links = NAV_LINKS;
  if (nav.parentElement) nav.parentElement.style.height = 'auto';
  host ??= attachHost(board, nav);
  host.setAnswering(answering);
  return board;
}

/** The board reads its variant on connect, so a variant change reconnects it. */
function variant(el: TaskBoard, value: 'board' | 'stage'): void {
  if ((el.getAttribute('variant') ?? 'board') === value) return;
  el.setAttribute('variant', value);
  const parent = el.parentElement;
  el.remove();
  parent?.append(el);
}

/** Show a workspace's view; the board defaults to the phase `current:` points at. */
function show(elements: HarnessElements, ws: Workspace, view?: HarnessView): TaskBoard {
  showCreate(elements, false);
  const board = elementsOf(elements);
  const shown: HarnessView = view ?? { board: navOf(ws)?.currentPointerPath ?? WORKSHOP_BOARD };
  variant(board, 'stage' in shown ? 'stage' : 'board');
  host!.show(ws, shown);
  return board;
}

const fixture = (ws: () => Workspace, view?: HarnessView) => ({
  content: '',
  apply: (elements: HarnessElements) => void show(elements, ws(), view),
});

/** The workshop with one of the board's dialogs open. */
const dialogFixture = (open: (el: TaskBoard) => void) => ({
  content: '',
  apply: (elements: HarnessElements) =>
    open(show(elements, WORKSPACES.workshop, { board: WORKSHOP_BOARD })),
});

/** Pick an item from a linked card's ⋯ menu, as the host page's options menu does. */
function menuItem(el: TaskBoard, itemId: string): void {
  const card = el.boardState?.cards.find((candidate) => !candidate.tracked);
  const button = card && el.querySelector<HTMLElement>(`.card-menu-btn[data-path="${card.path}"]`);
  if (!button) return;
  button.click();
  el.dispatchEvent(new CustomEvent('options-menu-select', { detail: { itemId } }));
}

export default {
  elements: { extra: [NAV_TAG, TAG, CREATE_TAG, SHELL_TAG] },
  controls: [
    {
      kind: 'toggle',
      label: 'Host answers ops',
      initial: true,
      apply: (_elements, on) => {
        answering = on;
        host?.setAnswering(on);
        setShellAnswering(on);
      },
    },
    {
      kind: 'toggle',
      label: 'Refuse the next op',
      apply: (_elements, on) => {
        if (!on) return;
        // The next op comes from whichever is on the page.
        if (shellIsShown()) refuseNextShellOp();
        else host?.failNext();
      },
    },
    {
      kind: 'toggle',
      label: 'Simulate push race (PR_HEAD_MOVED)',
      initial: false,
      apply: (_elements, on) => setSimulatePushRace(on),
    },
    {
      kind: 'select',
      label: 'Create in',
      options: Object.keys(CREATE_TARGETS),
      apply: (_elements, value) => {
        createTarget = CREATE_TARGETS[value] ?? createTarget;
      },
    },
  ],
  fixtures: {
    Create: {
      content: '',
      apply: (elements) => {
        showCreate(elements, true);
        elementsOf(elements);
        createOf(elements).setState({});
      },
    },
    'Shell over the memory host': {
      content: '',
      apply: (elements) => openShell(elements, () => WORKSPACES.workshop),
    },
    'Shell: PR-aware (CM & agent PRs, split & conflict)': {
      content: '',
      apply: (elements) => openShell(elements, () => WORKSPACES.prWorkshop),
    },
    'Shell: PR conflict in editor': {
      content: '',
      apply: (elements) =>
        openShell(
          elements,
          () => WORKSPACES.prWorkshop,
          `/stage/1?card=${encodeURIComponent(`${WORKSHOP_BOARD}/specs/login_flow.md`)}`
        ),
    },
    'Every card state': fixture(() => WORKSPACES.workshop, { board: WORKSHOP_BOARD }),
    'This repository': fixture(() => WORKSPACES.repo),
    'Empty board': fixture(() => WORKSPACES.empty, { board: WORKSHOP_BOARD }),
    'Dialog: board settings': dialogFixture((el) => el.openSettings()),
    'Dialog: new card': dialogFixture((el) =>
      el.querySelector<HTMLElement>('.board-new-card[data-kind="brief"]')?.click()
    ),
    'Dialog: new task': dialogFixture((el) =>
      el.querySelector<HTMLElement>('[data-action="new-task"]')?.click()
    ),
    'Dialog: card title': dialogFixture((el) => menuItem(el, 'set-title')),
    'Dialog: card tags': dialogFixture((el) => menuItem(el, 'set-tags')),
    'Stage view': fixture(() => WORKSPACES.workshop, { stage: 1 }),
    'Nav: a phase that is not current': fixture(() => WORKSPACES.workshop, {
      board: 'docs/tasks/stage1/phase2',
    }),
    'Nav: a board outside the stages': fixture(() => WORKSPACES.workshop, {
      board: 'docs/tasks/research',
    }),
    'Nav: no current pointer': fixture(() => WORKSPACES.unpointed, { board: WORKSHOP_BOARD }),
    'Nav: close phase': {
      content: '',
      apply: (elements) => {
        show(elements, WORKSPACES.workshop, { board: WORKSHOP_BOARD });
        // The host's options menu answers Close… on the strip.
        elements.extras[NAV_TAG]!.dispatchEvent(
          new CustomEvent('options-menu-select', { detail: { itemId: 'close-phase' } })
        );
      },
    },
  },
} satisfies HarnessFormat;
