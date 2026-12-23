/// <reference lib="dom" />
/**
 * `<spl-tasks-app>`: the tasks app's page around its elements (the app
 * contract's `AppShellElement`). A host gives it a base, a view, its state and
 * what the page embeds beside it (`extras`: the strip's state, the folder
 * boards go in, and any `?phase=` filter); the shell lays out the top bar
 * (back, the location, Refresh, Settings, and Check in when uncommitted changes
 * exist), the merged two-row Stage + Phase/Filter header (`<spl-tasks-nav>`,
 * phase filter pills, and `<spl-tasks-filter>`), and `<spl-task-board>` (or
 * the backlog placeholder / empty state).
 *
 * What it does itself: Refresh asks the host `refresh`, then reads the nav and
 * the view again with `project`; after a dialog's change (`edit-manifest`,
 * `create-card`, `set-title`, `set-tags`, `move-file`, `fix-references`,
 * `add-tag`) it reads the view again; a pool reorder is sent with the view on
 * screen (`opView`); and the two ops that only read a view, `refresh-stage`
 * and `close-candidates`, are its own, answered through `project`, so they
 * never reach the host.
 *
 * Check-in is the shell's too: it holds one `<checkin-review>`, takes the
 * board's `checkin-request` (or the top-bar Check in click), and opens the
 * review on the request's cards, order file and housekeeping, grouped by phase
 * on a stage view, titled "Tasks check-in: <board>".
 */
import '@stillpointlab/checkin-review-component';
import '@stillpointlab/modal-dialog-component';
import '@stillpointlab/spl-icon-component';
import '../element/tag-filter.js';
import '../element/task-board.js';
import '../element/tasks-backlog.js';
import '../element/tasks-nav.js';

import { CHECKIN_ACCEPTED_EVENT } from '@stillpointlab/checkin-review-component';
import {
  APP_OP_EVENT,
  createReadyGate,
  fail,
  ok,
  reportError,
  requestOp,
} from '@stillpointlab/common-format/app';
import { defineElement } from '@stillpointlab/common-format/elements';
import { html, render } from '@stillpointlab/common-format/html';

import { checkinCountOf, checkinRequestOf } from '../checkinRequest.js';
import { clearPinnedState } from '../element/card-expansion.js';
import { FILTER_CHANGE_EVENT, PHASE_FILTER_CHANGE_EVENT } from '../element/tag-filter.js';
import { BOARD_SUMMARY_EVENT, CLOSE_REQUEST_EVENT } from '../element/task-board.js';
import { BACKLOG_SUMMARY_EVENT } from '../element/tasks-backlog.js';
import { TASKS_SHELL_OPS } from '../elementOps.js';
import { emptyTagFilter, UNTAGGED_TAG } from '../tagFilter.js';

import {
  checkinContextOf,
  tasksCheckinFiles,
  TASKS_CHECKIN_WORDS,
  tasksCheckinTitle,
} from './checkin.js';
import {
  asNavProjection,
  currentOf,
  docsRootOf,
  landingHref,
  leavesPage,
  navStateOf,
  phaseFilterOf,
  tasksLinks,
} from './links.js';
import { shellStyles } from './shell.styles';

import type {
  TasksFilter,
  TasksFilterChangeDetail,
  TasksFilterPhaseOption,
  TasksPhaseFilterChangeDetail,
} from '../element/tag-filter.js';
import type {
  TaskBoard,
  TaskBoardCheckinRequest,
  TaskBoardSummary,
} from '../element/task-board.js';
import type { TaskBacklogSummary, TasksBacklog } from '../element/tasks-backlog.js';
import type { TasksNav } from '../element/tasks-nav.js';
import type { TagFilterGroup } from '../tagFilter.js';
import type {
  SharedTaskBacklogState,
  SharedTaskBoardState,
  SharedTaskStageState,
} from '../types.js';
import type { TasksShellView } from './links.js';
import type { CheckinAccepted, CheckinReview } from '@stillpointlab/checkin-review-component';
import type {
  AppOpDetail,
  AppShellElement,
  AppShellInput,
  AppShellOps,
  Result,
} from '@stillpointlab/common-format/app';
import type { SafeHtml } from '@stillpointlab/common-format/html';
import type { ModalDialog } from '@stillpointlab/modal-dialog-component';

/**
 * Raised (bubbling, composed, cancelable) with `{ href }` when a link in the
 * shell is followed, and when the app goes to a page with no link behind it.
 * A host that claims it calls `preventDefault()` and navigates itself.
 */
export const NAVIGATE_EVENT = 'navigate';

/** The `navigate` event's detail. */
export interface TasksNavigate {
  href: string;
}

/**
 * The ops after which the shell reads the view again: those whose change the
 * board behind a dialog shows, and those that write a file beside the card they
 * name (the pool's order on a move out of it, other cards' links, the manifest's
 * tags), whose marks the count and the check-in would otherwise miss.
 */
const READS_THE_BOARD_AGAIN: ReadonlySet<string> = new Set([
  'edit-manifest',
  'create-card',
  'set-title',
  'set-tags',
  'move-file',
  'fix-references',
  'add-tag',
]);

/** The elements' ops the shell answers itself, through `project`. */
const CLAIMED_OPS: ReadonlySet<string> = new Set(TASKS_SHELL_OPS);

/** The board's request to check in what changed; it stops at the shell. */
const CHECKIN_REQUEST_EVENT = 'checkin-request';

const REFRESH_LABEL = '⟳ Refresh';
const SETTINGS_UNAVAILABLE = 'Board settings is unavailable — the board state did not load.';

type NotificationType = 'info' | 'success' | 'warning' | 'error';

/** What the body shows: a phase's board, a stage's matrix, the backlog pool, the empty state, or nothing known. */
type Body = 'board' | 'stage' | 'pool' | 'empty' | 'missing';

type ClaimedOp = { type: string } & Record<string, unknown>;

/** The view a host gave, as the shell tells them apart; `undefined` for one it does not know. */
function viewOf(input: AppShellInput): TasksShellView | undefined {
  const { view } = input;
  if (view === null) return null;
  if (view.type === 'board' && typeof view.path === 'string') {
    return { type: 'board', path: view.path };
  }
  if (view.type === 'stage' && typeof view.stage === 'number') {
    return { type: 'stage', stage: view.stage };
  }
  if (view.type === 'pool') {
    return { type: 'pool' };
  }
  return undefined;
}

function bodyOf(view: TasksShellView | undefined): Body {
  if (view === undefined) return 'missing';
  return view === null ? 'empty' : view.type;
}

/** Whether a click on `link` is one the page would follow in place: no modifier, no new window. */
function followsInPlace(event: MouseEvent, link: HTMLAnchorElement): boolean {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  if (link.hasAttribute('download')) return false;
  const target = link.getAttribute('target');
  return target === null || target === '' || target === '_self';
}

const sameView = (a: TasksShellView | undefined, b: TasksShellView | undefined): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

function formatCardCounter(
  visible: number,
  total: number,
  singular = 'card',
  plural = 'cards'
): string {
  if (visible === total) return `${total} ${total === 1 ? singular : plural}`;
  return `Showing ${visible} of ${total}`;
}

function computeTagCounts(state: unknown, body: Body): Record<string, number> {
  const counts: Record<string, number> = {};
  const addCards = (cards: readonly { tags?: readonly string[] }[] | undefined): void => {
    if (!Array.isArray(cards)) return;
    for (const card of cards) {
      if (!card.tags || card.tags.length === 0) {
        counts[UNTAGGED_TAG] = (counts[UNTAGGED_TAG] ?? 0) + 1;
        continue;
      }
      const seen = new Set<string>();
      for (const raw of card.tags) {
        const lower = raw.trim().toLowerCase();
        if (lower === '' || seen.has(lower)) continue;
        seen.add(lower);
        counts[lower] = (counts[lower] ?? 0) + 1;
      }
    }
  };
  if (!state || typeof state !== 'object') return counts;
  if (body === 'stage') {
    const stageState = state as Partial<SharedTaskStageState>;
    if (Array.isArray(stageState.phases)) {
      for (const phase of stageState.phases) addCards(phase.cards);
    }
  } else if (body === 'board') {
    addCards((state as Partial<SharedTaskBoardState>).cards);
  } else if (body === 'pool') {
    addCards((state as Partial<SharedTaskBacklogState>).pool?.cards);
  }
  return counts;
}

export class TasksApp extends HTMLElement implements AppShellElement {
  private input: AppShellInput | null = null;
  /** The input changed since it was last painted. */
  private stale = false;
  private readonly ready = createReadyGate(this);
  private styleElement: HTMLStyleElement | null = null;
  /** What the layout was built for: the body, the view, whether it had state, the empty state's folder. */
  private shown: string | null = null;
  private bar: HTMLElement | null = null;
  private board: TaskBoard | null = null;
  private backlog: TasksBacklog | null = null;
  private strip: TasksNav | null = null;
  private filterEl: TasksFilter | null = null;
  private review: CheckinReview | null = null;
  private shortcutsDialog: ModalDialog | null = null;
  private pendingAppMenu = false;

  private refreshing = false;
  private settingsUnavailable = false;
  private activePhaseFilter: number | null = null;
  private lastExtrasPhaseFilter: number | null = null;
  private activeTagFilter: TagFilterGroup = emptyTagFilter();
  private topBarCheckin: TaskBoardCheckinRequest | null = null;
  private topBarChangedCount = 0;

  /** Issue order of the reads: only the newest may settle what it read (Context Manager's rule). */
  private viewReads = 0;
  private navReads = 0;

  whenReady(): Promise<void> {
    return this.ready.whenReady();
  }

  setState(input: AppShellInput): void {
    this.input = input;
    this.stale = true;
    this.refresh();
    this.reviewFollows();
  }

  /** A check-in the host answered `started` has settled: the board's in-flight marks go. */
  checkinSettled(): void {
    this.board?.clearCheckinInFlight();
    this.backlog?.clearCheckinInFlight();
  }

  /**
   * After a change lands that the board, or the strip, does not show by itself,
   * it is read again: the strip after the manifest's settings (its done column
   * decides what "Close…" lists).
   */
  learn(op: { type: string }, _reply: object): void {
    if (op.type === 'edit-manifest') void this.readNavAgain();
    if (!READS_THE_BOARD_AGAIN.has(op.type)) return;
    const viewType = this.view()?.type;
    if (viewType !== 'board' && viewType !== 'stage' && viewType !== 'pool') return;
    void this.readViewAgain();
  }

  /** A pool reorder answers the pool of the view on screen: a board's, a stage's, or the backlog's. */
  opView(op: { type: string }): ({ type: string } & Record<string, unknown>) | undefined {
    if (op.type !== 'reorder-pool') return undefined;
    return this.view() ?? undefined;
  }

  connectedCallback(): void {
    this.addEventListener('click', this.handleClick);
    this.addEventListener('options-menu-select', this.handleAppMenuSelect);
    // Capture, so the shell claims its two ops before a host's listener on the shell sees them.
    this.addEventListener(APP_OP_EVENT, this.claimOps, true);
    // And so it takes the board's check-in request before a host's listener hears it.
    this.addEventListener(CHECKIN_REQUEST_EVENT, this.openCheckin, true);
    this.addEventListener(CLOSE_REQUEST_EVENT, this.handleCloseRequest, true);
    this.addEventListener(FILTER_CHANGE_EVENT, this.handleFilterChange);
    this.addEventListener(PHASE_FILTER_CHANGE_EVENT, this.handlePhaseFilterChange);
    this.addEventListener(BOARD_SUMMARY_EVENT, this.handleBoardSummary);
    this.addEventListener(BACKLOG_SUMMARY_EVENT, this.handleBacklogSummary);
    this.addEventListener(CHECKIN_ACCEPTED_EVENT, this.checkinAccepted);
    this.refresh();
  }

  disconnectedCallback(): void {
    this.removeEventListener('click', this.handleClick);
    this.removeEventListener('options-menu-select', this.handleAppMenuSelect);
    this.removeEventListener(APP_OP_EVENT, this.claimOps, true);
    this.removeEventListener(CHECKIN_REQUEST_EVENT, this.openCheckin, true);
    this.removeEventListener(CLOSE_REQUEST_EVENT, this.handleCloseRequest, true);
    this.removeEventListener(FILTER_CHANGE_EVENT, this.handleFilterChange);
    this.removeEventListener(PHASE_FILTER_CHANGE_EVENT, this.handlePhaseFilterChange);
    this.removeEventListener(BOARD_SUMMARY_EVENT, this.handleBoardSummary);
    this.removeEventListener(BACKLOG_SUMMARY_EVENT, this.handleBacklogSummary);
    this.removeEventListener(CHECKIN_ACCEPTED_EVENT, this.checkinAccepted);
    this.ready.begin();
  }

  private view(): TasksShellView | undefined {
    return this.input ? viewOf(this.input) : undefined;
  }

  private refresh(): void {
    if (!this.isConnected || !this.input) return;
    if (this.stale) {
      this.stale = false;
      this.paint(this.input);
    }
    this.ready.settle();
  }

  // ---- Painting ----------------------------------------------------------------

  private paint(input: AppShellInput): void {
    const view = viewOf(input);
    const body = bodyOf(view);
    const extrasPhase = body === 'stage' ? phaseFilterOf(input.extras) : null;
    // A new page gets new elements, as a page load gave them: a board reads its
    // variant once, and keeps no filter or selection from another view.
    const shown = JSON.stringify([
      body,
      view ?? null,
      input.state === null,
      body === 'empty' ? docsRootOf(input.extras) : '',
    ]);
    const hasFilter =
      (body === 'stage' || body === 'board' || body === 'pool') && input.state !== null;

    if (shown !== this.shown || !this.bar) {
      this.activePhaseFilter = extrasPhase;
      this.lastExtrasPhaseFilter = extrasPhase;
      this.activeTagFilter = emptyTagFilter();
      this.topBarCheckin = null;
      this.topBarChangedCount = 0;

      render(
        this,
        html`
          <div class="tasks-topbar"></div>
          <div class="board-layout">
            <section class="tasks-header-section">
              <div class="tasks-header-bar">
                <nav class="tasks-nav" aria-label="Stages and backlog"><spl-tasks-nav></spl-tasks-nav></nav>
                ${hasFilter ? html`<spl-tasks-filter></spl-tasks-filter>` : html``}
              </div>
            </section>
            ${this.bodyHtml(body, input)}
          </div>`
      );
      if (!this.styleElement) {
        this.styleElement = document.createElement('style');
        this.styleElement.textContent = shellStyles;
      }
      this.prepend(this.styleElement);
      // The review and shortcuts modal outlive the layout: they go back after each repaint.
      this.review ??= document.createElement('checkin-review') as CheckinReview;
      this.append(this.review);
      if (this.shortcutsDialog) this.append(this.shortcutsDialog);
      this.bar = this.querySelector<HTMLElement>(':scope > .tasks-topbar');
      this.board = this.querySelector<TaskBoard>(':scope > .board-layout > spl-task-board');
      this.backlog = this.querySelector<TasksBacklog>(':scope > .board-layout > spl-tasks-backlog');
      this.strip = this.querySelector<TasksNav>(':scope > .board-layout spl-tasks-nav');
      this.filterEl = this.querySelector<TasksFilter>(':scope > .board-layout spl-tasks-filter');
      this.shown = shown;
      this.settingsUnavailable = false;
    } else if (body === 'stage' && extrasPhase !== this.lastExtrasPhaseFilter) {
      this.lastExtrasPhaseFilter = extrasPhase;
      this.activePhaseFilter = extrasPhase;
    }

    const strip = this.strip!;
    strip.links = tasksLinks(input.base);
    const navState = navStateOf(input.extras);
    const poolCards = (input.state as { pool?: { cards?: unknown[] } } | null)?.pool?.cards;
    const poolCount = Array.isArray(poolCards) ? poolCards.length : null;
    strip.backlogCount = poolCount;
    if (navState) strip.setState(navState);

    if (body === 'pool' && this.backlog && input.state !== null) {
      this.backlog.navContext = navState
        ? {
            stages: navState.nav.stages,
            currentPointer: navState.currentPointer,
            doneColumn: navState.doneColumn,
          }
        : null;
      this.backlog.tagFilter = this.activeTagFilter;
      this.backlog.setState(input.state as SharedTaskBacklogState);
      this.syncBacklogSummary(this.backlog.getSummary());
    } else if (this.board && input.state !== null) {
      this.board.navContext = navState
        ? {
            stages: navState.nav.stages,
            currentPointer: navState.currentPointer,
            doneColumn: navState.doneColumn,
          }
        : null;
      this.board.phaseFilter = body === 'stage' ? this.activePhaseFilter : null;
      this.board.tagFilter = this.activeTagFilter;
      if (body === 'stage') this.board.setStageState(input.state as SharedTaskStageState);
      else this.board.setState(input.state as SharedTaskBoardState);
      this.syncSummary(this.board.getSummary());
    } else {
      strip.cardCounter = '';
      this.topBarCheckin = null;
      this.topBarChangedCount = 0;
      this.paintBar();
    }
  }

  private bodyHtml(body: Body, input: AppShellInput): SafeHtml {
    if (body === 'board' || body === 'stage') {
      // Without a state the board says it could not load.
      return html`<spl-task-board variant="${body}" storage-key="${input.base}" hide-checkin></spl-task-board>`;
    }
    if (body === 'pool') {
      return html`<spl-tasks-backlog storage-key="${input.base}" hide-checkin></spl-tasks-backlog>`;
    }
    if (body === 'empty') {
      const docsRoot = docsRootOf(input.extras);
      return html`
        <section class="task-board-empty">
          <h2>No boards yet</h2>
          <p>
            A board is a <code>stage&lt;N&gt;/phase&lt;M&gt;</code> folder under
            <code>${docsRoot === '' ? 'the repository root' : `${docsRoot}/`}</code> containing
            both a <code>briefs/</code> and a <code>specs/</code> subfolder — no folder there
            qualifies yet.
          </p>
          <p>
            Use <strong>+ Stage</strong> above to create the first one here (local until
            check-in), or add the folders upstream and hit <strong>⟳ Refresh</strong> above.
          </p>
        </section>`;
    }
    return html`
      <div class="tasks-app-missing" role="status">
        <p>There is nothing to show here.</p>
        <a href="${landingHref(input.base)}">Open the tasks</a>
      </div>`;
  }

  private syncFilterOptions(
    availableTags: readonly string[],
    phaseCounts?: Readonly<Record<number, number>>
  ): void {
    if (!this.filterEl || !this.input) return;
    const view = viewOf(this.input);
    const body = bodyOf(view);
    this.filterEl.tags = availableTags;
    this.filterEl.tagCounts = computeTagCounts(this.input.state, body);

    if (view?.type === 'stage' && this.input.state) {
      const stageState = this.input.state as SharedTaskStageState;
      const phases = Array.isArray(stageState.phases) ? stageState.phases : [];
      const navState = this.strip?.navState ?? navStateOf(this.input.extras);
      const pointer = navState?.currentPointer ?? null;
      const options: TasksFilterPhaseOption[] = phases.map((p) => ({
        phase: p.phase,
        label: `Phase ${p.phase}`,
        count: phaseCounts?.[p.phase] ?? (Array.isArray(p.cards) ? p.cards.length : 0),
        isCurrent:
          pointer !== null && pointer.stage === stageState.stage && pointer.phase === p.phase,
      }));
      this.filterEl.phases = options;
      this.filterEl.selectedPhase = this.activePhaseFilter;
    } else {
      this.filterEl.phases = [];
      this.filterEl.selectedPhase = null;
    }
  }

  private syncSummary(summary: TaskBoardSummary): void {
    if (this.strip) {
      this.strip.backlogCount = summary.poolCount;
      this.strip.cardCounter = formatCardCounter(summary.visibleCount, summary.totalCount);
    }
    this.syncFilterOptions(summary.availableTags, summary.phaseCounts);
    this.topBarCheckin = summary.checkinRequest;
    this.topBarChangedCount = summary.changedCount;
    this.paintBar();
  }

  private syncBacklogSummary(summary: TaskBacklogSummary): void {
    if (this.strip) {
      this.strip.backlogCount = summary.totalCount;
      this.strip.cardCounter = formatCardCounter(
        summary.visibleCount,
        summary.totalCount,
        'backlog item',
        'backlog items'
      );
    }
    this.syncFilterOptions(summary.availableTags);
    this.topBarCheckin = summary.checkinRequest;
    this.topBarChangedCount = summary.changedCount;
    this.paintBar();
  }

  private paintBar(): void {
    const input = this.input;
    if (!this.bar || !input) return;
    const { back, location } = input;
    const body = bodyOf(viewOf(input));
    const canSettings = body === 'board' || body === 'stage' || body === 'pool';
    const changed = this.topBarChangedCount;

    render(
      this.bar,
      html`
        <div class="tasks-topbar-left">
          ${
            back
              ? html`
                <a class="back-button" href="${back.href}" aria-label="${back.label}" title="${back.label}">
                  <spl-icon icon-name="back-arrow" data-size="medium" data-padding="none" aria-hidden="true" inert></spl-icon>
                </a>`
              : ''
          }
          <spl-icon icon-name="task" data-size="medium" data-padding="none" aria-hidden="true" inert></spl-icon>
          ${
            typeof location === 'string' && location !== ''
              ? html`<span class="task-board-repo" title="${location}">${location}</span>`
              : ''
          }
        </div>
        <div class="tasks-topbar-actions">
          <button
            type="button"
            class="tasks-nav-button tasks-refresh"
            title="Refresh — sync the repository and update this board"
            aria-busy="${this.refreshing ? 'true' : 'false'}"
            ${this.refreshing ? html`disabled` : ''}
          >${this.refreshing ? 'Refreshing…' : REFRESH_LABEL}</button>
          ${
            canSettings
              ? html`<button
                    type="button"
                    class="tasks-nav-button tasks-board-settings"
                    title="${
                      this.settingsUnavailable
                        ? SETTINGS_UNAVAILABLE
                        : 'Board settings — columns, kinds, default and done columns (edits tasks.yaml locally until check-in)'
                    }"
                    ${this.settingsUnavailable ? html`disabled` : ''}
                  >⚙ Settings</button
                  ><button
                    type="button"
                    class="tasks-nav-button tasks-app-menu"
                    title="More actions"
                    aria-label="More actions"
                    aria-haspopup="true"
                  >⋯</button>`
              : ''
          }
          ${
            changed > 0
              ? html`
                  <span class="tasks-dirty-summary">${changed} uncommitted change${changed === 1 ? '' : 's'}</span>
                  <button type="button" class="tasks-topbar-checkin board-checkin">Check in (${changed})</button>`
              : ''
          }
        </div>`
    );
  }

  // ---- Refresh and reads -----------------------------------------------------------

  /** Refresh: the host brings the instance up to date, then the nav and the view are read again. */
  private async refreshFromSource(): Promise<void> {
    if (this.refreshing) return;
    this.setRefreshing(true);
    try {
      const res = await requestOp<AppShellOps, 'refresh'>(this, { type: 'refresh' });
      if (!res.ok) {
        reportError('Failed to refresh the tasks', res);
        this.notify(res.message || 'Could not refresh.', 'error');
        return;
      }
      await Promise.all([
        this.readNavAgain(),
        this.view() === null ? Promise.resolve() : this.readViewAgain(),
      ]);
    } finally {
      this.setRefreshing(false);
    }
  }

  /** The Refresh button's busy state, set in place so the button keeps its focus. */
  private setRefreshing(busy: boolean): void {
    this.refreshing = busy;
    const button = this.bar?.querySelector<HTMLButtonElement>('.tasks-refresh');
    if (!button) return;
    button.disabled = busy;
    button.setAttribute('aria-busy', busy ? 'true' : 'false');
    button.textContent = busy ? 'Refreshing…' : REFRESH_LABEL;
  }

  /** Read the view on screen again and hand it to the board. */
  private async readViewAgain(): Promise<void> {
    const view = this.view();
    if (!view) return;
    const read = ++this.viewReads;
    const res = await requestOp<AppShellOps, 'project'>(this, { type: 'project', view });
    if (read !== this.viewReads || !sameView(view, this.view())) return;
    if (!res.ok) {
      reportError('Failed to read the board again', res);
      return;
    }
    if (res.state === null || !this.input) return;
    this.input = { ...this.input, state: res.state };
    if (view.type === 'pool') {
      if (!this.backlog) return;
      this.backlog.setState(res.state as SharedTaskBacklogState);
      this.syncBacklogSummary(this.backlog.getSummary());
      this.reviewFollows();
      return;
    }
    if (!this.board) return;
    if (view.type === 'stage') this.board.setStageState(res.state as SharedTaskStageState);
    else this.board.setState(res.state as SharedTaskBoardState);
    this.syncSummary(this.board.getSummary());
    this.reviewFollows();
  }

  /**
   * Read the nav again and hand it to the strip, keeping the page's selection;
   * or leave for the landing when the page has nothing left to show.
   */
  private async readNavAgain(): Promise<void> {
    const view = this.view();
    if (view === undefined) return;
    const read = ++this.navReads;
    const res = await requestOp<AppShellOps, 'project'>(this, {
      type: 'project',
      view: { type: 'nav' },
    });
    if (read !== this.navReads || !sameView(view, this.view()) || !this.input) return;
    if (!res.ok) {
      reportError('Failed to read the tasks navigation again', res);
      return;
    }
    const nav = asNavProjection(res.state);
    if (!nav) {
      reportError('The tasks navigation read again is not a nav');
      return;
    }
    if (leavesPage(view, nav)) {
      this.navigate(landingHref(this.input.base));
      return;
    }
    const current =
      this.strip?.navState?.current ??
      navStateOf(this.input.extras)?.current ??
      currentOf(view, nav);
    this.strip?.setState({ ...nav, current });
    if (this.board) {
      this.board.navContext = {
        stages: nav.nav.stages,
        currentPointer: nav.currentPointer,
        doneColumn: nav.doneColumn,
      };
    }
    if (this.backlog) {
      this.backlog.navContext = {
        stages: nav.nav.stages,
        currentPointer: nav.currentPointer,
        doneColumn: nav.doneColumn,
      };
    }
    if (this.board) {
      this.syncSummary(this.board.getSummary());
    } else if (this.backlog) {
      this.syncBacklogSummary(this.backlog.getSummary());
    }
  }

  // ---- The two ops the shell answers ---------------------------------------------

  /** Claim `refresh-stage` and `close-candidates` from the elements and answer them here. */
  private readonly claimOps = (event: Event): void => {
    if (event.target === this) return;
    const detail = (event as CustomEvent<AppOpDetail<ClaimedOp>>).detail;
    if (!detail || typeof detail.respond !== 'function') return;
    if (!CLAIMED_OPS.has(String(detail.op?.type))) return;
    event.preventDefault();
    event.stopPropagation();
    detail.respond(this.answerClaimed(detail.op));
  };

  private async answerClaimed(op: ClaimedOp): Promise<Result<object>> {
    if (op.type === 'refresh-stage') {
      const { stage } = op;
      if (typeof stage !== 'number') return fail('APP_OP_INVALID', 'refresh-stage needs a stage');
      const res = await requestOp<AppShellOps, 'project'>(this, {
        type: 'project',
        view: { type: 'stage', stage },
      });
      if (!res.ok) return res;
      if (res.state === null) return fail('TASKS_STAGE_NOT_FOUND', `There is no stage ${stage}`);
      return ok({ stage: res.state });
    }
    const { path } = op;
    if (typeof path !== 'string') return fail('APP_OP_INVALID', 'close-candidates needs a path');
    const res = await requestOp<AppShellOps, 'project'>(this, {
      type: 'project',
      view: { type: 'board', path },
    });
    if (!res.ok) return res;
    const state = res.state as Partial<SharedTaskBoardState> | null;
    if (!state || !Array.isArray(state.cards)) {
      return fail('TASKS_BOARD_NOT_FOUND', `There is no board at ${path}`);
    }
    return ok({
      cards: state.cards.map((card) => ({
        path: card.path,
        title: card.frontmatterTitle ?? card.title,
        column: card.column,
      })),
    });
  }

  // ---- Check-in ----------------------------------------------------------------------

  private openCheckinWith(request: TaskBoardCheckinRequest | null): void {
    const input = this.input;
    if (!input || !this.review || !request || !Array.isArray(request.cards)) return;
    this.review.open({
      files: tasksCheckinFiles(request),
      words: input.checkin?.words ?? TASKS_CHECKIN_WORDS,
      title: tasksCheckinTitle(request.boardLabel),
      context: checkinContextOf(request),
      ...(input.checkin?.branch ? { branch: input.checkin.branch } : {}),
    });
  }

  /** The board's check-in request stops here: the review opens on what it carries. */
  private readonly openCheckin = (event: Event): void => {
    if (event.target === this) return;
    event.stopPropagation();
    const request = (event as CustomEvent<TaskBoardCheckinRequest>).detail;
    this.openCheckinWith(request);
  };

  /** A check-in the host took: one that runs on marks its paths in flight on the board. */
  private readonly checkinAccepted = (event: Event): void => {
    if (event.target !== this.review) return;
    const { op, reply } = (event as CustomEvent<CheckinAccepted>).detail;
    if (reply.status === 'started') {
      this.board?.markCheckinInFlight(op.paths);
      this.backlog?.markCheckinInFlight(op.paths);
    }
  };

  /** The rows of an open review follow the state the board was given. */
  private reviewFollows(): void {
    const review = this.review;
    const state = this.input?.state;
    if (!review?.isOpen || !state) return;
    const body = bodyOf(this.view());
    if (body !== 'board' && body !== 'stage' && body !== 'pool') return;
    const request = checkinRequestOf(
      state as SharedTaskBoardState | SharedTaskStageState | SharedTaskBacklogState,
      body
    );
    this.topBarCheckin = request;
    this.topBarChangedCount = checkinCountOf(request);
    review.setFiles(tasksCheckinFiles(request));
  }

  // ---- Header & element events -------------------------------------------------------

  private readonly handleCloseRequest = (event: Event): void => {
    if (event.target === this) return;
    const detail = (event as CustomEvent<{ kind?: 'phase' | 'stage' }>).detail;
    if (detail?.kind !== 'phase' && detail?.kind !== 'stage') return;
    event.preventDefault();
    event.stopPropagation();
    void this.strip?.openClose(detail.kind);
  };

  private readonly handleFilterChange = (event: Event): void => {
    const detail = (event as CustomEvent<TasksFilterChangeDetail>).detail;
    if (!detail?.ast) return;
    this.activeTagFilter = detail.ast;
    if (this.board) {
      this.board.tagFilter = detail.ast;
      this.syncSummary(this.board.getSummary());
    } else if (this.backlog) {
      this.backlog.tagFilter = detail.ast;
      this.syncBacklogSummary(this.backlog.getSummary());
    }
  };

  private readonly handlePhaseFilterChange = (event: Event): void => {
    const detail = (event as CustomEvent<TasksPhaseFilterChangeDetail>).detail;
    if (!detail || (detail.phase !== null && typeof detail.phase !== 'number')) return;
    this.activePhaseFilter = detail.phase;
    if (this.board) {
      this.board.phaseFilter = this.activePhaseFilter;
      this.syncSummary(this.board.getSummary());
    }
  };

  private readonly handleBoardSummary = (event: Event): void => {
    if (event.target !== this.board) return;
    const summary = (event as CustomEvent<TaskBoardSummary>).detail;
    if (!summary) return;
    this.syncSummary(summary);
  };

  private readonly handleBacklogSummary = (event: Event): void => {
    if (event.target !== this.backlog) return;
    const summary = (event as CustomEvent<TaskBacklogSummary>).detail;
    if (!summary) return;
    this.syncBacklogSummary(summary);
  };

  // ---- Requests --------------------------------------------------------------------

  private notify(message: string, type: NotificationType): void {
    this.dispatchEvent(
      new CustomEvent('notification', { detail: { message, type }, bubbles: true, composed: true })
    );
  }

  /** Ask the host to go to `href`; whether it goes is the host's. */
  private navigate(href: string): boolean {
    return !this.dispatchEvent(
      new CustomEvent<TasksNavigate>(NAVIGATE_EVENT, {
        detail: { href },
        bubbles: true,
        composed: true,
        cancelable: true,
      })
    );
  }

  private readonly handleClick = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest('button');
    if (button && this.bar?.contains(button)) {
      if (button.classList.contains('tasks-refresh')) void this.refreshFromSource();
      else if (button.classList.contains('tasks-board-settings')) this.openSettings();
      else if (button.classList.contains('tasks-app-menu')) this.openAppMenu(button);
      else if (button.classList.contains('tasks-topbar-checkin')) {
        this.openCheckinWith(this.topBarCheckin);
      }
      return;
    }
    // A followed link is the host's to navigate: it claims `navigate`, or the browser follows it.
    const link = target.closest<HTMLAnchorElement>('a[href]');
    if (!link || !this.contains(link) || !followsInPlace(event, link)) return;
    if (this.navigate(link.getAttribute('href')!)) event.preventDefault();
  };

  /** Settings is the board's dialog; with no state to edit, the button says so. */
  private openSettings(): void {
    if (this.board?.openSettings() || this.backlog?.openSettings()) return;
    this.settingsUnavailable = true;
    const button = this.bar?.querySelector<HTMLButtonElement>('.tasks-board-settings');
    if (!button) return;
    button.disabled = true;
    button.title = SETTINGS_UNAVAILABLE;
  }

  private openAppMenu(anchor: HTMLElement): void {
    this.pendingAppMenu = true;
    this.dispatchEvent(
      new CustomEvent('open-options-menu', {
        detail: {
          items: [
            { id: 'keyboard-shortcuts', label: 'Keyboard shortcuts…' },
            { id: 'unpin-all', label: 'Unpin all cards' },
          ],
          anchor,
        },
        bubbles: true,
        composed: true,
      })
    );
  }

  private readonly handleAppMenuSelect = (event: Event): void => {
    if (event.target !== this || !this.pendingAppMenu) return;
    this.pendingAppMenu = false;
    const { itemId } = (event as CustomEvent<{ itemId?: string }>).detail ?? {};
    if (itemId === 'keyboard-shortcuts') {
      this.openShortcutsModal();
      return;
    }
    if (itemId === 'unpin-all') {
      this.unpinAllCards();
    }
  };

  private openShortcutsModal(): void {
    if (!this.shortcutsDialog) {
      const dialog = document.createElement('modal-dialog') as ModalDialog;
      dialog.id = 'tasks-shortcuts-dialog';
      dialog.setAttribute('title', 'Keyboard shortcuts');
      render(
        dialog,
        html`
          <div slot="body">
            <p class="tasks-shortcut-intro">
              Navigate and edit tasks directly from the keyboard (inactive while typing in an input
              or editor):
            </p>
            <table class="tasks-shortcut-table">
              <tbody>
                <tr>
                  <td><kbd class="tasks-kbd">↑</kbd> / <kbd class="tasks-kbd">↓</kbd></td>
                  <td>
                    Move within the same column across phases, landing on empty cells when blank (or
                    up/down Backlog)
                  </td>
                </tr>
                <tr>
                  <td>
                    <kbd class="tasks-kbd">Shift</kbd> + <kbd class="tasks-kbd">↓</kbd> /
                    <kbd class="tasks-kbd">↑</kbd>
                  </td>
                  <td>
                    Jump directly to the first item (or empty cell) of the next / previous phase in
                    the same column
                  </td>
                </tr>
                <tr>
                  <td><kbd class="tasks-kbd">←</kbd> / <kbd class="tasks-kbd">→</kbd></td>
                  <td>
                    Move to the first item (or empty cell) of the adjacent column in the same phase
                  </td>
                </tr>
                <tr>
                  <td><kbd class="tasks-kbd">Enter</kbd></td>
                  <td>Open the selected task in the Markdown editor (no-op on an empty cell)</td>
                </tr>
                <tr>
                  <td><kbd class="tasks-kbd">⌘S</kbd> / <kbd class="tasks-kbd">Ctrl+S</kbd></td>
                  <td>Save the open task document</td>
                </tr>
                <tr>
                  <td><kbd class="tasks-kbd">Esc</kbd></td>
                  <td>
                    Close editor, close dialog, or clear selection (pinned cards remain open)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div slot="footer">
            <button type="button" class="button button-primary" id="close-tasks-shortcuts">
              Close
            </button>
          </div>`
      );
      dialog
        .querySelector<HTMLButtonElement>('#close-tasks-shortcuts')
        ?.addEventListener('click', () => dialog.close());
      this.shortcutsDialog = dialog;
    }
    if (this.shortcutsDialog.parentNode !== this) this.append(this.shortcutsDialog);
    this.shortcutsDialog.open();
  }

  private unpinAllCards(): void {
    this.board?.unpinAll();
    this.backlog?.unpinAll();
    if (this.input) clearPinnedState(this.input.base);
    this.notify('Unpinned all cards.', 'info');
  }
}

defineElement('spl-tasks-app', TasksApp);

declare global {
  interface HTMLElementTagNameMap {
    'spl-tasks-app': TasksApp;
  }
}
