/// <reference lib="dom" />
/**
 * `<spl-tasks-app>`: the tasks app's page around its elements (the app
 * contract's `AppShellElement`). A host gives it a base, a view, its state and
 * what the page embeds beside it (`extras`: the strip's state, the folder
 * boards go in, any `?phase=` filter, and any `?card=` open document path); the
 * shell lays out the top bar (back, the location, Refresh, Settings, and Check
 * in when uncommitted changes exist), the merged two-row Stage + Phase/Filter
 * header (`<spl-tasks-nav>`, phase filter pills, and `<spl-tasks-filter>`),
 * `<spl-task-board>` / `<spl-tasks-backlog>`, and the responsive
 * `<spl-card-editor-pane>` (`<md-editor>` + `<code-diff>`).
 *
 * What it does itself: Refresh asks the host `refresh`, then reads the nav and
 * the view again with `project`; after a dialog's or editor's change
 * (`edit-manifest`, `create-card`, `set-title`, `set-tags`, `move-file`,
 * `fix-references`, `add-tag`, `write-card-file`) it reads the view again; a
 * pool reorder is sent with the view on screen (`opView`); and the two ops that
 * only read a view, `refresh-stage` and `close-candidates`, are its own,
 * answered through `project`, so they never reach the host.
 *
 * Check-in is the shell's too: it holds one `<checkin-review>`, takes the
 * board's `checkin-request` (or the top-bar Check in click), and opens the
 * review on the request's cards, order file and housekeeping, grouped by phase
 * on a stage view, titled "Tasks check-in: <board>", or with the name in the
 * manifest in place of "Tasks".
 */
import '@stillpointlab/checkin-review-component';
import '@stillpointlab/modal-dialog-component';
import '@stillpointlab/spl-icon-component';
import '../element/tag-filter.js';
import '../element/task-board.js';
import '../element/tasks-backlog.js';
import '../element/tasks-nav.js';
import './card-editor-pane.js';

import {
  CHECKIN_ACCEPTED_EVENT,
  RESOLVE_CARD_EVENT,
} from '@stillpointlab/checkin-review-component';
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
import {
  CARD_CONTENT_REQUEST_EVENT,
  clearPinnedState,
  EDIT_CARD_EVENT,
  hasOpenModal,
} from '../element/card-expansion.js';
import { FILTER_CHANGE_EVENT, PHASE_FILTER_CHANGE_EVENT } from '../element/tag-filter.js';
import { BOARD_SUMMARY_EVENT, CLOSE_REQUEST_EVENT } from '../element/task-board.js';
import { BACKLOG_SUMMARY_EVENT } from '../element/tasks-backlog.js';
import { TASKS_SHELL_OPS } from '../elementOps.js';
import { declaredDocumentKinds, stageDocumentsOf } from '../stageDocuments.js';
import { emptyTagFilter, UNTAGGED_TAG } from '../tagFilter.js';

import {
  EDITOR_CLOSE_REQUEST_EVENT,
  EDITOR_CONFLICT_RESOLVE_EVENT,
  EDITOR_EXPAND_TOGGLE_EVENT,
  EDITOR_PUSH_REQUEST_EVENT,
  EDITOR_SAVE_REQUEST_EVENT,
} from './card-editor-pane.js';
import { CardPushDialogController } from './card-push-dialog.js';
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
  openCardPathOf,
  phaseFilterOf,
  tasksLinks,
  viewHref,
} from './links.js';
import { shellStyles } from './shell.styles';

import type { RelatedCardHref } from '../element/card-expansion.js';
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
import type { TaskBoardOps } from '../elementOps.js';
import type { StageDocuments } from '../stageDocuments.js';
import type { TagFilterGroup } from '../tagFilter.js';
import type {
  SharedTaskBacklogState,
  SharedTaskBoardState,
  SharedTaskCard,
  SharedTaskKindDescriptor,
  SharedTaskOpenPr,
  SharedTaskStageState,
} from '../types.js';
import type {
  CardEditorConflictResolveDetail,
  CardEditorMeta,
  CardEditorPane,
  CardEditorPushDetail,
  CardEditorSaveDetail,
} from './card-editor-pane.js';
import type { TasksShellView } from './links.js';
import type {
  CheckinAccepted,
  CheckinFileDiff,
  CheckinResolveCard,
  CheckinReview,
} from '@stillpointlab/checkin-review-component';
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

/** Viewport width threshold (px) for side-by-side split vs in-place full-view editor. */
export const SPLIT_BREAKPOINT_PX = 1100;

/** Default left-pane percentage in side-by-side split mode (54% board / 46% editor). */
export const DEFAULT_SPLIT_PERCENT = 54;
export const MIN_SPLIT_PERCENT = 28;
export const MAX_SPLIT_PERCENT = 72;

/** The `navigate` event's detail. */
export interface TasksNavigate {
  href: string;
}

/**
 * The ops after which the shell reads the view again: those whose change the
 * board behind a dialog or editor shows, and those that write a file beside the
 * card they name (the pool's order on a move out of it, other cards' links, the
 * manifest's tags), whose marks the count and the check-in would otherwise miss.
 */
const READS_THE_BOARD_AGAIN: ReadonlySet<string> = new Set([
  'edit-manifest',
  'create-card',
  'set-title',
  'set-tags',
  'move-file',
  'fix-references',
  'add-tag',
  'write-card-file',
  'resolve-pr-conflict',
]);

/** The elements' ops the shell answers itself, through `project`. */
const CLAIMED_OPS: ReadonlySet<string> = new Set(TASKS_SHELL_OPS);

/** The board's request to check in what changed; it stops at the shell. */
const CHECKIN_REQUEST_EVENT = 'checkin-request';

const REFRESH_LABEL = '⟳ Refresh';
const SETTINGS_UNAVAILABLE = 'Board settings is unavailable — the board state did not load.';

type NotificationType = 'info' | 'success' | 'warning' | 'error';

export type TasksSyncNoticeTone = 'info' | 'success' | 'warning';

export interface TasksSyncNotice {
  message: string;
  tone: TasksSyncNoticeTone;
}

function syncNoticeOf(extras: Record<string, unknown> | undefined): TasksSyncNotice | null {
  const raw = extras?.syncNotice;
  if (typeof raw === 'string' && raw.trim() !== '') {
    return { message: raw.trim(), tone: 'info' };
  }
  if (raw && typeof raw === 'object') {
    const candidate = raw as { message?: unknown; tone?: unknown };
    if (typeof candidate.message === 'string' && candidate.message.trim() !== '') {
      const tone: TasksSyncNoticeTone =
        candidate.tone === 'success' || candidate.tone === 'warning' ? candidate.tone : 'info';
      return { message: candidate.message.trim(), tone };
    }
  }
  return null;
}

function openPrsOfState(state: unknown): SharedTaskOpenPr[] | undefined {
  if (!state || typeof state !== 'object') return undefined;
  const candidate = (state as { openPrs?: unknown }).openPrs;
  return Array.isArray(candidate) ? (candidate as SharedTaskOpenPr[]) : undefined;
}

/** What the body shows: a phase's board, a stage's matrix, the backlog pool, the empty state, or nothing known. */
type Body = 'board' | 'stage' | 'pool' | 'empty' | 'missing';

type WorkspaceLayout = 'board' | 'split' | 'in-place';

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

function baseNameOf(path: string): string {
  const slash = path.lastIndexOf('/');
  const file = slash === -1 ? path : path.slice(slash + 1);
  return file.replace(/\.(md|markdown)$/i, '') || path;
}

function clampSplitPercent(pct: number): number {
  if (!Number.isFinite(pct)) return DEFAULT_SPLIT_PERCENT;
  return Math.max(MIN_SPLIT_PERCENT, Math.min(MAX_SPLIT_PERCENT, Math.round(pct * 10) / 10));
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

function findCardAndKinds(
  state: unknown,
  body: Body,
  path: string
): { card: SharedTaskCard | null; kinds: readonly SharedTaskKindDescriptor[] } {
  if (!state || typeof state !== 'object') return { card: null, kinds: [] };
  const kinds = Array.isArray((state as { kinds?: unknown }).kinds)
    ? (state as { kinds: SharedTaskKindDescriptor[] }).kinds
    : [];
  const search = (cards: readonly SharedTaskCard[] | undefined): SharedTaskCard | null =>
    Array.isArray(cards) ? (cards.find((candidate) => candidate.path === path) ?? null) : null;

  if (body === 'stage') {
    const stageState = state as Partial<SharedTaskStageState>;
    if (Array.isArray(stageState.phases)) {
      for (const phase of stageState.phases) {
        const found = search(phase.cards);
        if (found) return { card: found, kinds };
      }
    }
    return { card: search(stageState.pool?.cards), kinds };
  }
  if (body === 'board') {
    const boardState = state as Partial<SharedTaskBoardState>;
    return { card: search(boardState.cards) ?? search(boardState.pool?.cards), kinds };
  }
  if (body === 'pool') {
    const poolState = state as Partial<SharedTaskBacklogState>;
    return { card: search(poolState.pool?.cards), kinds };
  }
  return { card: null, kinds };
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
  private syncNoticeEl: HTMLElement | null = null;
  private headerSection: HTMLElement | null = null;
  private workspaceEl: HTMLElement | null = null;
  private splitDivider: HTMLElement | null = null;
  private editorPane: CardEditorPane | null = null;
  private board: TaskBoard | null = null;
  private backlog: TasksBacklog | null = null;
  private strip: TasksNav | null = null;
  private filterEl: TasksFilter | null = null;
  private review: CheckinReview | null = null;
  private cardPushDialog: CardPushDialogController | null = null;
  private shortcutsDialog: ModalDialog | null = null;
  private unsavedDialog: ModalDialog | null = null;
  private pendingAppMenu = false;

  private syncNotice: TasksSyncNotice | null = null;
  private lastExtrasNoticeKey: string | null = null;

  private refreshing = false;
  private settingsUnavailable = false;
  private activePhaseFilter: number | null = null;
  private lastExtrasPhaseFilter: number | null = null;
  private activeTagFilter: TagFilterGroup = emptyTagFilter();
  private topBarCheckin: TaskBoardCheckinRequest | null = null;
  private topBarChangedCount = 0;

  private openCardPath: string | null = null;
  private lastExtrasOpenCard: string | null = null;
  private editorExpanded = false;
  private splitPercent = DEFAULT_SPLIT_PERCENT;

  private pendingUnsavedAction: (() => void) | null = null;
  private pendingUnsavedCancel: (() => void) | null = null;
  private unsavedActionHandled = false;

  /** Lazy full-content cache for resized pinned cards (refreshed on Save, cleared on Refresh). */
  private readonly cardContentCache = new Map<string, string>();
  private readonly cardContentInFlight = new Set<string>();

  /** Issue order of the reads: only the newest may settle what it read (Context Manager's rule). */
  private viewReads = 0;
  private navReads = 0;
  private cardReads = 0;

  private resizeObserver: ResizeObserver | null = null;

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

  /** Show or clear the quiet non-blocking inline auto-adopt sync notice banner. */
  showSyncNotice(message: string | null, tone: TasksSyncNoticeTone = 'info'): void {
    this.syncNotice =
      message !== null && message.trim() !== '' ? { message: message.trim(), tone } : null;
    this.paintSyncNotice();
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
    this.addEventListener(NAVIGATE_EVENT, this.guardChildNavigate, true);
    this.addEventListener(CLOSE_REQUEST_EVENT, this.handleCloseRequest, true);
    this.addEventListener(FILTER_CHANGE_EVENT, this.handleFilterChange);
    this.addEventListener(PHASE_FILTER_CHANGE_EVENT, this.handlePhaseFilterChange);
    this.addEventListener(BOARD_SUMMARY_EVENT, this.handleBoardSummary);
    this.addEventListener(BACKLOG_SUMMARY_EVENT, this.handleBacklogSummary);
    this.addEventListener(CHECKIN_ACCEPTED_EVENT, this.checkinAccepted);
    this.addEventListener(RESOLVE_CARD_EVENT, this.handleResolveCard);
    this.addEventListener(EDIT_CARD_EVENT, this.handleEditCard);
    this.addEventListener(CARD_CONTENT_REQUEST_EVENT, this.handleCardContentRequest);
    this.addEventListener(EDITOR_CLOSE_REQUEST_EVENT, this.handleEditorCloseRequest);
    this.addEventListener(EDITOR_SAVE_REQUEST_EVENT, this.handleEditorSaveRequest);
    this.addEventListener(EDITOR_EXPAND_TOGGLE_EVENT, this.handleEditorExpandToggle);
    this.addEventListener(EDITOR_PUSH_REQUEST_EVENT, this.handleEditorPushRequest);
    this.addEventListener(EDITOR_CONFLICT_RESOLVE_EVENT, this.handleEditorConflictResolve);
    document.addEventListener('keydown', this.handleDocumentKeyDown, true);
    window.addEventListener('resize', this.handleViewportResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.handleViewportResize);
      this.resizeObserver.observe(this);
    }
    this.refresh();
  }

  disconnectedCallback(): void {
    this.removeEventListener('click', this.handleClick);
    this.removeEventListener('options-menu-select', this.handleAppMenuSelect);
    this.removeEventListener(APP_OP_EVENT, this.claimOps, true);
    this.removeEventListener(CHECKIN_REQUEST_EVENT, this.openCheckin, true);
    this.removeEventListener(NAVIGATE_EVENT, this.guardChildNavigate, true);
    this.removeEventListener(CLOSE_REQUEST_EVENT, this.handleCloseRequest, true);
    this.removeEventListener(FILTER_CHANGE_EVENT, this.handleFilterChange);
    this.removeEventListener(PHASE_FILTER_CHANGE_EVENT, this.handlePhaseFilterChange);
    this.removeEventListener(BOARD_SUMMARY_EVENT, this.handleBoardSummary);
    this.removeEventListener(BACKLOG_SUMMARY_EVENT, this.handleBacklogSummary);
    this.removeEventListener(CHECKIN_ACCEPTED_EVENT, this.checkinAccepted);
    this.removeEventListener(RESOLVE_CARD_EVENT, this.handleResolveCard);
    this.removeEventListener(EDIT_CARD_EVENT, this.handleEditCard);
    this.removeEventListener(CARD_CONTENT_REQUEST_EVENT, this.handleCardContentRequest);
    this.removeEventListener(EDITOR_CLOSE_REQUEST_EVENT, this.handleEditorCloseRequest);
    this.removeEventListener(EDITOR_SAVE_REQUEST_EVENT, this.handleEditorSaveRequest);
    this.removeEventListener(EDITOR_EXPAND_TOGGLE_EVENT, this.handleEditorExpandToggle);
    this.removeEventListener(EDITOR_PUSH_REQUEST_EVENT, this.handleEditorPushRequest);
    this.removeEventListener(EDITOR_CONFLICT_RESOLVE_EVENT, this.handleEditorConflictResolve);
    document.removeEventListener('keydown', this.handleDocumentKeyDown, true);
    window.removeEventListener('resize', this.handleViewportResize);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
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
    const extrasOpenCard =
      body === 'stage' || body === 'board' || body === 'pool' ? openCardPathOf(input.extras) : null;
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
    const rebuilt = shown !== this.shown || !this.bar;

    if (rebuilt) {
      this.activePhaseFilter = extrasPhase;
      this.lastExtrasPhaseFilter = extrasPhase;
      this.activeTagFilter = emptyTagFilter();
      this.topBarCheckin = null;
      this.topBarChangedCount = 0;
      this.openCardPath = null;
      this.lastExtrasOpenCard = extrasOpenCard;
      this.editorExpanded = false;
      this.cardReads++;

      render(
        this,
        html`
          <div class="tasks-topbar"></div>
          <div class="tasks-sync-notice" role="status" hidden></div>
          <div class="board-layout">
            <section class="tasks-header-section">
              <div class="tasks-header-bar">
                <nav class="tasks-nav" aria-label="Stages and backlog"><spl-tasks-nav></spl-tasks-nav></nav>
                ${hasFilter ? html`<spl-tasks-filter></spl-tasks-filter>` : html``}
              </div>
            </section>
            <div class="tasks-workspace" data-layout="board">
              ${this.bodyHtml(body, input)}
              <div
                class="tasks-split-divider"
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize board and editor panes"
                aria-valuemin="${String(MIN_SPLIT_PERCENT)}"
                aria-valuemax="${String(MAX_SPLIT_PERCENT)}"
                aria-valuenow="${String(Math.round(this.splitPercent))}"
                title="Drag to resize · Double-click to reset"
                tabindex="0"
                hidden
              ></div>
              <spl-card-editor-pane class="tasks-editor-pane" hidden></spl-card-editor-pane>
            </div>
          </div>`
      );
      if (!this.styleElement) {
        this.styleElement = document.createElement('style');
        this.styleElement.textContent = shellStyles;
      }
      this.prepend(this.styleElement);
      // The review and modal dialogs outlive the layout: they go back after each repaint.
      this.review ??= document.createElement('checkin-review') as CheckinReview;
      this.append(this.review);
      if (this.cardPushDialog) this.append(this.cardPushDialog.element);
      if (this.shortcutsDialog) this.append(this.shortcutsDialog);
      if (this.unsavedDialog) this.append(this.unsavedDialog);
      this.bar = this.querySelector<HTMLElement>(':scope > .tasks-topbar');
      this.syncNoticeEl = this.querySelector<HTMLElement>(':scope > .tasks-sync-notice');
      this.headerSection = this.querySelector<HTMLElement>(
        ':scope > .board-layout > .tasks-header-section'
      );
      this.workspaceEl = this.querySelector<HTMLElement>(
        ':scope > .board-layout > .tasks-workspace'
      );
      this.splitDivider = this.querySelector<HTMLElement>(
        ':scope > .board-layout > .tasks-workspace > .tasks-split-divider'
      );
      this.editorPane = this.querySelector<CardEditorPane>(
        ':scope > .board-layout > .tasks-workspace > spl-card-editor-pane'
      );
      this.board = this.querySelector<TaskBoard>(
        ':scope > .board-layout > .tasks-workspace > spl-task-board'
      );
      this.backlog = this.querySelector<TasksBacklog>(
        ':scope > .board-layout > .tasks-workspace > spl-tasks-backlog'
      );
      this.strip = this.querySelector<TasksNav>(':scope > .board-layout spl-tasks-nav');
      this.filterEl = this.querySelector<TasksFilter>(':scope > .board-layout spl-tasks-filter');
      this.wireDivider();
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

    const cardHref: RelatedCardHref = (card) =>
      card.place ? viewHref(input.base, card.place, { cardPath: card.path }) : null;
    if (body === 'pool' && this.backlog && input.state !== null) {
      this.backlog.cardHref = cardHref;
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
      this.board.cardHref = cardHref;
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

    // Sync optional auto-adopt sync notice from host extras.
    const nextExtrasNotice = syncNoticeOf(input.extras);
    const nextNoticeKey = nextExtrasNotice
      ? `${nextExtrasNotice.tone}:${nextExtrasNotice.message}`
      : null;
    if (nextNoticeKey !== this.lastExtrasNoticeKey) {
      this.lastExtrasNoticeKey = nextNoticeKey;
      if (nextExtrasNotice !== null) this.syncNotice = nextExtrasNotice;
    }
    this.paintSyncNotice();

    // Sync ?card=<relPath> from URL extras (initial load / reload / browser Back).
    if (rebuilt) {
      if (extrasOpenCard !== null && input.state !== null) {
        this.applyOpenCard(extrasOpenCard, { syncUrl: false, selectOnBoard: true });
      } else {
        this.syncWorkspaceLayout();
      }
    } else if (extrasOpenCard !== this.lastExtrasOpenCard) {
      this.lastExtrasOpenCard = extrasOpenCard;
      if (extrasOpenCard !== this.openCardPath) {
        if (this.editorPane?.isDirty) {
          const restorePath = this.openCardPath;
          this.guardUnsaved(
            () => {
              if (extrasOpenCard !== null) {
                this.applyOpenCard(extrasOpenCard, { syncUrl: false, selectOnBoard: true });
              } else {
                this.closeCard({ syncUrl: false });
              }
            },
            () => {
              if (restorePath !== null) {
                this.lastExtrasOpenCard = restorePath;
                this.syncCardUrl(restorePath);
              }
            }
          );
        } else if (extrasOpenCard !== null) {
          this.applyOpenCard(extrasOpenCard, { syncUrl: false, selectOnBoard: true });
        } else {
          this.closeCard({ syncUrl: false });
        }
      }
    } else if (this.openCardPath !== null) {
      this.editorPane?.updateMeta(this.cardMetaFor(this.openCardPath));
      this.syncEditorPrState(this.openCardPath);
      this.syncWorkspaceLayout();
      if (this.editorPane?.isLoaded && !this.editorPane.isDirty && !this.editorPane.isSaving) {
        void this.syncCleanOpenCard(this.openCardPath);
      }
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

  private paintSyncNotice(): void {
    const el = this.syncNoticeEl;
    if (!el) return;
    const notice = this.syncNotice;
    if (!notice) {
      el.hidden = true;
      el.className = 'tasks-sync-notice';
      render(el, html``);
      return;
    }
    el.hidden = false;
    el.className = `tasks-sync-notice is-${notice.tone}`;
    render(
      el,
      html`<span class="tasks-sync-notice-text">${notice.message}</span><button
          type="button"
          class="tasks-sync-notice-dismiss"
          aria-label="Dismiss notice"
          title="Dismiss"
        >✕</button>`
    );
  }

  private paintBar(): void {
    const input = this.input;
    if (!this.bar || !input) return;
    const { back, location } = input;
    const label = (input.state as { label?: unknown } | null)?.label;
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
            typeof label === 'string' && label !== ''
              ? html`<span class="tasks-topbar-title" title="${label}">${label}</span>`
              : ''
          }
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
                        : 'Board settings — title, columns, kinds, default and done columns (edits tasks.yaml locally until check-in)'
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

  // ---- Responsive split ↔ in-place editor & divider ---------------------------

  private isWideViewport(): boolean {
    const rectWidth = this.getBoundingClientRect().width;
    const width = rectWidth > 0 ? rectWidth : window.innerWidth;
    return width >= SPLIT_BREAKPOINT_PX;
  }

  private effectiveLayout(): WorkspaceLayout {
    if (this.openCardPath === null) return 'board';
    return this.isWideViewport() && !this.editorExpanded ? 'split' : 'in-place';
  }

  private backLabelForView(): string {
    const view = this.view();
    if (view?.type === 'stage') return `Stage ${view.stage}`;
    if (view?.type === 'pool') return 'Backlog';
    return 'board';
  }

  private syncWorkspaceLayout(): void {
    const layout = this.effectiveLayout();
    const wide = this.isWideViewport();
    const isFullDoc = layout === 'in-place';
    const isSplit = layout === 'split';

    if (this.workspaceEl) {
      this.workspaceEl.dataset.layout = layout;
      this.workspaceEl.classList.toggle('is-split', isSplit);
      this.workspaceEl.classList.toggle('is-in-place', isFullDoc);
      this.workspaceEl.style.setProperty('--tasks-split-left', `${this.splitPercent}%`);
    }
    if (this.headerSection) this.headerSection.hidden = isFullDoc;
    if (this.board) this.board.hidden = isFullDoc;
    if (this.backlog) this.backlog.hidden = isFullDoc;
    if (this.splitDivider) {
      this.splitDivider.hidden = !isSplit;
      this.splitDivider.setAttribute('aria-valuenow', String(Math.round(this.splitPercent)));
    }
    if (this.editorPane) {
      this.editorPane.hidden = layout === 'board';
      this.editorPane.setChrome({
        layout: isSplit ? 'split' : 'in-place',
        backLabel: this.backLabelForView(),
        canExpand: wide,
        expanded: this.editorExpanded,
      });
    }
  }

  private readonly handleViewportResize = (): void => {
    if (this.openCardPath === null) return;
    this.syncWorkspaceLayout();
  };

  private wireDivider(): void {
    const divider = this.splitDivider;
    if (!divider) return;

    divider.addEventListener('dblclick', () => {
      this.setSplitPercent(DEFAULT_SPLIT_PERCENT);
    });

    divider.addEventListener('keydown', (event: KeyboardEvent) => {
      if (this.effectiveLayout() !== 'split') return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        this.setSplitPercent(this.splitPercent - 2);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        this.setSplitPercent(this.splitPercent + 2);
      } else if (event.key === 'Home' || event.key === '0') {
        event.preventDefault();
        this.setSplitPercent(DEFAULT_SPLIT_PERCENT);
      }
    });

    divider.addEventListener('pointerdown', (event: PointerEvent) => {
      if (event.button !== undefined && event.button !== 0) return;
      if (this.effectiveLayout() !== 'split' || !this.workspaceEl) return;
      const ws = this.workspaceEl;
      const rect = ws.getBoundingClientRect();
      if (rect.width <= 0) return;

      event.preventDefault();
      try {
        divider.setPointerCapture?.(event.pointerId);
      } catch {
        // Synthetic pointer events in tests may not have an active pointer id.
      }
      divider.classList.add('is-dragging');
      document.body.classList.add('is-resizing-split');
      const pointerId = event.pointerId ?? 0;

      const onMove = (moveEvent: PointerEvent): void => {
        if ((moveEvent.pointerId ?? 0) !== pointerId) return;
        const pct = ((moveEvent.clientX - rect.left) / rect.width) * 100;
        this.setSplitPercent(pct);
      };

      const finish = (upEvent: PointerEvent): void => {
        if ((upEvent.pointerId ?? 0) !== pointerId) return;
        divider.classList.remove('is-dragging');
        document.body.classList.remove('is-resizing-split');
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', finish);
        document.removeEventListener('pointercancel', finish);
        try {
          divider.releasePointerCapture?.(event.pointerId);
        } catch {
          // Ignore if pointer capture wasn't active.
        }
      };

      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', finish);
      document.addEventListener('pointercancel', finish);
    });
  }

  private setSplitPercent(pct: number): void {
    this.splitPercent = clampSplitPercent(pct);
    this.workspaceEl?.style.setProperty('--tasks-split-left', `${this.splitPercent}%`);
    this.splitDivider?.setAttribute('aria-valuenow', String(Math.round(this.splitPercent)));
  }

  // ---- Card document open / save / close / unsaved guard ----------------------

  private kindMetaFor(kindId: string): { kindBadge: string; kindLabel: string } {
    const view = this.view();
    const { kinds } = findCardAndKinds(this.input?.state, bodyOf(view), '');
    const match = kinds.find((k) => k.id === kindId);
    const kindBadge = match?.badge ?? kindId.slice(0, 2);
    const kindLabel = match?.label ?? kindId;
    return { kindBadge, kindLabel };
  }

  private cardMetaFor(path: string): CardEditorMeta {
    const view = this.view();
    const { card, kinds } = findCardAndKinds(this.input?.state, bodyOf(view), path);
    if (!card) {
      return { path, title: baseNameOf(path) };
    }
    const kind = kinds.find((k) => k.id === card.kind);
    return {
      path: card.path,
      title: card.frontmatterTitle ?? card.title ?? baseNameOf(card.path),
      kindBadge: kind?.badge ?? card.kind.slice(0, 2),
      kindLabel: kind?.label ?? card.kind,
    };
  }

  private openCard(path: string, options: { syncUrl: boolean; selectOnBoard: boolean }): void {
    if (path === this.openCardPath) {
      if (options.selectOnBoard) {
        this.board?.selectCard(path);
        this.backlog?.selectCard(path);
      }
      this.syncWorkspaceLayout();
      return;
    }
    if (this.editorPane?.isDirty) {
      this.guardUnsaved(() => this.applyOpenCard(path, options));
      return;
    }
    this.applyOpenCard(path, options);
  }

  private applyOpenCard(path: string, options: { syncUrl: boolean; selectOnBoard: boolean }): void {
    this.openCardPath = path;
    if (options.syncUrl) this.lastExtrasOpenCard = path;

    if (this.board) {
      this.board.openCardPath = path;
      if (options.selectOnBoard) this.board.selectCard(path);
    }
    if (this.backlog) {
      this.backlog.openCardPath = path;
      if (options.selectOnBoard) this.backlog.selectCard(path);
    }

    this.editorPane?.beginLoading(this.cardMetaFor(path));
    this.syncEditorPrState(path);
    this.syncWorkspaceLayout();
    if (options.syncUrl) this.syncCardUrl(path);

    void this.loadCardDocument(path);
  }

  private isPrPushEnabled(card?: SharedTaskCard | null): boolean {
    if (this.input?.checkin?.prPush === true) return true;
    if (openPrsOfState(this.input?.state) !== undefined) return true;
    if (card?.openPrs !== undefined || card?.prDiverged !== undefined) return true;
    return false;
  }

  private syncEditorPrState(path: string): void {
    if (!this.editorPane) return;
    const view = this.view();
    const { card } = findCardAndKinds(this.input?.state, bodyOf(view), path);
    this.editorPane.setPrState({
      prPushEnabled: this.isPrPushEnabled(card),
      openPrs: card?.openPrs ?? [],
      hasChanges: Boolean(card?.changed && !card.tracked),
      prDiverged: card?.prDiverged ?? null,
    });
  }

  private async loadCardDocument(path: string): Promise<void> {
    const read = ++this.cardReads;
    const res = await requestOp<TaskBoardOps, 'read-card-file'>(this, {
      type: 'read-card-file',
      path,
    });
    if (read !== this.cardReads || this.openCardPath !== path) return;
    if (!res.ok) {
      reportError('Failed to load task card document', res);
      this.editorPane?.setError(res.message || 'Could not load card document.');
      return;
    }
    this.cardContentCache.set(path, res.content);
    this.editorPane?.setDocument({
      path,
      content: res.content,
      baseContent: res.baseContent ?? null,
      meta: this.cardMetaFor(path),
    });
    this.syncEditorPrState(path);
  }

  /**
   * Re-read the open card when the host delivers a fresh page state (e.g. an
   * external file change on disk, undo/redo, or git commit). Never clobbers
   * unsaved edits or an in-flight save, and leaves `<md-editor>` untouched
   * when bytes are identical.
   */
  private async syncCleanOpenCard(path: string): Promise<void> {
    const read = ++this.cardReads;
    const res = await requestOp<TaskBoardOps, 'read-card-file'>(this, {
      type: 'read-card-file',
      path,
    });
    if (read !== this.cardReads || this.openCardPath !== path || !this.editorPane) return;
    if (this.editorPane.isDirty || this.editorPane.isSaving || !this.editorPane.isLoaded) return;
    if (!res.ok) {
      const view = this.view();
      const { card } = findCardAndKinds(this.input?.state, bodyOf(view), path);
      if (!card) {
        this.editorPane.setError(res.message || 'Could not load card document.');
      }
      return;
    }
    const nextBase = res.baseContent ?? null;
    this.cardContentCache.set(path, res.content);
    this.board?.setCardContent(path, res.content);
    this.backlog?.setCardContent(path, res.content);
    if (res.content !== this.editorPane.currentContent) {
      this.editorPane.setDocument({
        path,
        content: res.content,
        baseContent: nextBase,
        meta: this.cardMetaFor(path),
      });
    } else if (nextBase !== this.editorPane.baseContent) {
      this.editorPane.updateBaseContent(nextBase);
    }
  }

  private closeCard(options: { syncUrl: boolean }): void {
    if (this.openCardPath === null) return;
    this.cardReads++;
    this.openCardPath = null;
    this.editorExpanded = false;
    if (options.syncUrl) this.lastExtrasOpenCard = null;
    if (this.board) this.board.openCardPath = null;
    if (this.backlog) this.backlog.openCardPath = null;
    this.editorPane?.reset();
    this.syncWorkspaceLayout();
    if (options.syncUrl) this.syncCardUrl(null);
  }

  private requestCloseEditor(): void {
    if (this.openCardPath === null) return;
    if (this.editorPane?.isDirty) {
      this.guardUnsaved(() => this.closeCard({ syncUrl: true }));
      return;
    }
    this.closeCard({ syncUrl: true });
  }

  private syncCardUrl(cardPath: string | null): void {
    if (!this.input) return;
    const view = this.view();
    if (!view) return;
    const href = viewHref(this.input.base, view, {
      phaseFilter: view.type === 'stage' ? this.activePhaseFilter : null,
      cardPath,
    });
    if (href) this.navigate(href);
  }

  private async saveOpenCard(path: string, content: string): Promise<boolean> {
    if (!this.editorPane || this.openCardPath !== path || this.editorPane.isSaving) return false;
    this.editorPane.setSaving(true);
    const readsBefore = this.viewReads;
    const res = await requestOp<TaskBoardOps, 'write-card-file'>(this, {
      type: 'write-card-file',
      path,
      content,
    });
    if (!res.ok) {
      if (this.openCardPath === path) this.editorPane.setSaving(false);
      reportError('Failed to save task card document', res);
      this.notify(res.message || 'Could not save card.', 'error');
      return false;
    }

    this.cardContentCache.set(path, content);
    this.board?.setCardContent(path, content);
    this.backlog?.setCardContent(path, content);

    const savedCard = res.card;
    const meta: Partial<CardEditorMeta> = savedCard
      ? {
          path: savedCard.path,
          title: savedCard.frontmatterTitle ?? savedCard.title ?? baseNameOf(savedCard.path),
          ...this.kindMetaFor(savedCard.kind),
        }
      : this.cardMetaFor(path);
    if (this.openCardPath === path) {
      this.editorPane.markSaved(content, meta);
      if (savedCard) {
        this.editorPane.setPrState({
          prPushEnabled: this.isPrPushEnabled(savedCard),
          openPrs: savedCard.openPrs ?? [],
          hasChanges: Boolean(savedCard.changed && !savedCard.tracked),
          prDiverged: savedCard.prDiverged ?? null,
        });
      }
    }

    // Re-project the board if the host did not already trigger learn('write-card-file').
    if (this.viewReads === readsBefore) {
      const viewType = this.view()?.type;
      if (viewType === 'board' || viewType === 'stage' || viewType === 'pool') {
        void this.readViewAgain();
      }
    }
    this.notify('Saved.', 'success');
    return true;
  }

  private guardUnsaved(onProceed: () => void, onCancel?: () => void): void {
    this.pendingUnsavedAction = onProceed;
    this.pendingUnsavedCancel = onCancel ?? null;
    this.unsavedActionHandled = false;

    const title = this.editorPane?.cardTitle || baseNameOf(this.openCardPath ?? '');
    if (!this.unsavedDialog) {
      const dialog = document.createElement('modal-dialog') as ModalDialog;
      dialog.id = 'tasks-unsaved-dialog';
      dialog.setAttribute('title', 'Unsaved changes');
      dialog.addEventListener('modal-closed', () => {
        const cancel = this.pendingUnsavedCancel;
        const handled = this.unsavedActionHandled;
        this.pendingUnsavedAction = null;
        this.pendingUnsavedCancel = null;
        this.unsavedActionHandled = false;
        if (!handled) cancel?.();
      });
      this.unsavedDialog = dialog;
    }

    render(
      this.unsavedDialog,
      html`
        <div slot="body">
          <p class="tasks-unsaved-message">
            You have unsaved changes to <strong>${title}</strong>. What would you like to do?
          </p>
        </div>
        <div slot="footer" class="tasks-unsaved-footer">
          <button type="button" class="tasks-modal-btn" id="tasks-unsaved-keep">
            Keep editing
          </button>
          <button type="button" class="tasks-modal-btn tasks-modal-btn--danger" id="tasks-unsaved-discard">
            Discard changes
          </button>
          <button type="button" class="tasks-modal-btn tasks-modal-btn--primary" id="tasks-unsaved-save">
            Save &amp; continue
          </button>
        </div>`
    );

    const dialog = this.unsavedDialog;
    dialog
      .querySelector<HTMLButtonElement>('#tasks-unsaved-keep')
      ?.addEventListener('click', () => {
        dialog.close();
      });
    dialog
      .querySelector<HTMLButtonElement>('#tasks-unsaved-discard')
      ?.addEventListener('click', () => {
        const action = this.pendingUnsavedAction;
        this.unsavedActionHandled = true;
        dialog.close();
        action?.();
      });
    dialog
      .querySelector<HTMLButtonElement>('#tasks-unsaved-save')
      ?.addEventListener('click', () => {
        void this.confirmUnsavedSave();
      });

    if (dialog.parentNode !== this) this.append(dialog);
    dialog.open();
  }

  private async confirmUnsavedSave(): Promise<void> {
    const dialog = this.unsavedDialog;
    const pane = this.editorPane;
    const path = this.openCardPath;
    if (!dialog || !pane || !path) return;

    const buttons = [...dialog.querySelectorAll<HTMLButtonElement>('button')];
    for (const btn of buttons) btn.disabled = true;
    const saved = await this.saveOpenCard(path, pane.currentContent);
    for (const btn of buttons) btn.disabled = false;

    if (saved) {
      const action = this.pendingUnsavedAction;
      this.unsavedActionHandled = true;
      dialog.close();
      action?.();
    } else {
      dialog.close();
    }
  }

  // ---- Lazy full content for resized pinned cards -----------------------------

  private readonly handleCardContentRequest = (event: Event): void => {
    const detail = (event as CustomEvent<{ path?: string }>).detail;
    const path = detail?.path;
    if (typeof path !== 'string' || path === '') return;

    const cached = this.cardContentCache.get(path);
    if (cached !== undefined) {
      queueMicrotask(() => {
        if (!this.isConnected) return;
        this.board?.setCardContent(path, cached);
        this.backlog?.setCardContent(path, cached);
      });
      return;
    }

    if (this.cardContentInFlight.has(path)) return;
    this.cardContentInFlight.add(path);
    void (async () => {
      try {
        const res = await requestOp<TaskBoardOps, 'read-card-file'>(this, {
          type: 'read-card-file',
          path,
        });
        if (!res.ok || !this.isConnected) return;
        this.cardContentCache.set(path, res.content);
        this.board?.setCardContent(path, res.content);
        this.backlog?.setCardContent(path, res.content);
      } finally {
        this.cardContentInFlight.delete(path);
      }
    })();
  };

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
      if (typeof res.syncNotice === 'string' && res.syncNotice.trim() !== '') {
        this.showSyncNotice(res.syncNotice, 'info');
      }
      this.cardContentCache.clear();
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
      if (this.openCardPath !== null) {
        this.editorPane?.updateMeta(this.cardMetaFor(this.openCardPath));
        this.syncEditorPrState(this.openCardPath);
      }
      this.reviewFollows();
      return;
    }
    if (!this.board) return;
    if (view.type === 'stage') this.board.setStageState(res.state as SharedTaskStageState);
    else this.board.setState(res.state as SharedTaskBoardState);
    this.syncSummary(this.board.getSummary());
    if (this.openCardPath !== null) {
      this.editorPane?.updateMeta(this.cardMetaFor(this.openCardPath));
      this.syncEditorPrState(this.openCardPath);
    }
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
    const documents = await this.readStageDocuments(state);
    return ok({
      cards: state.cards.map((card) => ({
        path: card.path,
        title: card.frontmatterTitle ?? card.title,
        column: card.column,
      })),
      ...(documents ? { documents } : {}),
    });
  }

  /**
   * The documents of a phase's stage, or `null` when its manifest declares no kind
   * for them. A stage that cannot be read is `null` too: a close needs no documents.
   */
  private async readStageDocuments(
    state: Partial<SharedTaskBoardState>
  ): Promise<StageDocuments[] | null> {
    const kinds = declaredDocumentKinds(state.kinds);
    const stage = state.board?.stage;
    if (kinds.length === 0 || stage === undefined) return null;
    const res = await requestOp<AppShellOps, 'project'>(this, {
      type: 'project',
      view: { type: 'stage', stage },
    });
    const phases = res.ok ? (res.state as Partial<SharedTaskStageState> | null)?.phases : null;
    if (!Array.isArray(phases)) return null;
    return stageDocumentsOf(
      kinds,
      phases.flatMap((phase) => phase.cards)
    );
  }

  // ---- Check-in ----------------------------------------------------------------------

  private async loadCheckinDiff(path: string): Promise<CheckinFileDiff | null> {
    if (/\.(md|markdown)$/i.test(path)) {
      const res = await requestOp<TaskBoardOps, 'read-card-file'>(this, {
        type: 'read-card-file',
        path,
      });
      if (res.ok) {
        return { base: res.baseContent ?? '', current: res.content };
      }
    }
    const fallback = await requestOp<TaskBoardOps, 'read-file'>(this, {
      type: 'read-file',
      path,
    });
    if (fallback.ok) {
      return { base: '', current: fallback.content };
    }
    return null;
  }

  private openCheckinWith(request: TaskBoardCheckinRequest | null): void {
    const input = this.input;
    if (!input || !this.review || !request || !Array.isArray(request.cards)) return;
    const stateOpenPrs = openPrsOfState(input.state);
    const openPrs = stateOpenPrs ?? (input.checkin?.prPush === true ? [] : undefined);
    this.review.open({
      files: tasksCheckinFiles(request),
      words: input.checkin?.words ?? TASKS_CHECKIN_WORDS,
      title: tasksCheckinTitle(request.boardLabel, request.appLabel),
      context: checkinContextOf(request),
      loadDiff: (path) => this.loadCheckinDiff(path),
      ...(openPrs !== undefined ? { openPrs } : {}),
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
    const fromReview = event.target === this.review;
    const fromCardPush =
      this.cardPushDialog !== null && event.target === this.cardPushDialog.element;
    if (!fromReview && !fromCardPush) return;
    const { op, reply } = (event as CustomEvent<CheckinAccepted>).detail;
    if (reply.status === 'started') {
      this.board?.markCheckinInFlight(op.paths);
      this.backlog?.markCheckinInFlight(op.paths);
    } else if (fromCardPush) {
      void this.readViewAgain();
      if (this.openCardPath !== null && op.paths.includes(this.openCardPath)) {
        void this.syncCleanOpenCard(this.openCardPath);
      }
    }
  };

  /** Check-in's `Resolve…` button jumps straight to the diverged card's split conflict view. */
  private readonly handleResolveCard = (event: Event): void => {
    if (event.target !== this.review) return;
    const detail = (event as CustomEvent<CheckinResolveCard>).detail;
    if (!detail || typeof detail.path !== 'string' || detail.path === '') return;
    event.stopPropagation();
    this.review?.close();
    this.openCard(detail.path, { syncUrl: true, selectOnBoard: true });
    this.editorPane?.expandConflictStrip();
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

  // ---- Header, editor & element events -----------------------------------------------

  private readonly handleEditCard = (event: Event): void => {
    const detail = (event as CustomEvent<{ path?: string }>).detail;
    const path = detail?.path;
    if (typeof path !== 'string' || path === '') return;
    event.stopPropagation();
    this.openCard(path, { syncUrl: true, selectOnBoard: true });
  };

  private readonly handleEditorCloseRequest = (event: Event): void => {
    if (event.target !== this.editorPane) return;
    event.stopPropagation();
    this.requestCloseEditor();
  };

  private readonly handleEditorSaveRequest = (event: Event): void => {
    if (event.target !== this.editorPane) return;
    event.stopPropagation();
    const detail = (event as CustomEvent<CardEditorSaveDetail>).detail;
    if (!detail || typeof detail.path !== 'string' || typeof detail.content !== 'string') return;
    void this.saveOpenCard(detail.path, detail.content);
  };

  private readonly handleEditorExpandToggle = (event: Event): void => {
    if (event.target !== this.editorPane) return;
    event.stopPropagation();
    this.editorExpanded = !this.editorExpanded;
    this.syncWorkspaceLayout();
  };

  private readonly handleEditorPushRequest = (event: Event): void => {
    if (event.target !== this.editorPane) return;
    event.stopPropagation();
    const detail = (event as CustomEvent<CardEditorPushDetail>).detail;
    if (!detail || typeof detail.path !== 'string') return;
    void this.openCardPushFlow(detail);
  };

  private async openCardPushFlow(detail: CardEditorPushDetail): Promise<void> {
    if (!this.editorPane || this.openCardPath !== detail.path) return;
    if (detail.isDirty) {
      const saved = await this.saveOpenCard(detail.path, detail.content);
      if (!saved || this.openCardPath !== detail.path) return;
    }

    const view = this.view();
    const body = bodyOf(view);
    const { card } = findCardAndKinds(this.input?.state, body, detail.path);
    const effectiveCard: SharedTaskCard = card ?? {
      title: this.editorPane.cardTitle || baseNameOf(detail.path),
      path: detail.path,
      kind: 'spec',
      column: null,
      dirty: false,
      changed: true,
    };

    const req = this.topBarCheckin;
    const otherDirtyCount = req
      ? req.cards.filter((c) => c.path !== detail.path).length +
        req.housekeeping.length +
        (req.orderFile ? 1 : 0)
      : 0;
    const openPrs = openPrsOfState(this.input?.state) ?? [];

    this.cardPushDialog ??= new CardPushDialogController(this);
    this.cardPushDialog.open({
      card: effectiveCard,
      content: this.editorPane.currentContent,
      baseContent: this.editorPane.baseContent ?? '',
      openPrs,
      otherDirtyCount,
      ...(req ? { context: checkinContextOf(req) } : {}),
    });
  }

  private readonly handleEditorConflictResolve = (event: Event): void => {
    if (event.target !== this.editorPane) return;
    event.stopPropagation();
    const detail = (event as CustomEvent<CardEditorConflictResolveDetail>).detail;
    if (!detail || typeof detail.path !== 'string') return;
    void this.resolveCardPrConflict(detail);
  };

  private async resolveCardPrConflict(detail: CardEditorConflictResolveDetail): Promise<void> {
    const pane = this.editorPane;
    if (!pane || this.openCardPath !== detail.path) return;

    if (detail.resolution === 'take-mine' && pane.isDirty) {
      const saved = await this.saveOpenCard(detail.path, pane.currentContent);
      if (!saved || this.openCardPath !== detail.path) return;
    }

    pane.setConflictResolving(true);
    const res = await requestOp<TaskBoardOps, 'resolve-pr-conflict'>(this, {
      type: 'resolve-pr-conflict',
      path: detail.path,
      prNumber: detail.prNumber,
      resolution: detail.resolution,
    });
    if (this.openCardPath === detail.path) pane.setConflictResolving(false);

    if (!res.ok) {
      reportError('Failed to resolve PR conflict', res);
      this.notify(res.message || 'Could not resolve PR conflict.', 'error');
      return;
    }

    this.cardContentCache.delete(detail.path);
    await Promise.all([
      this.readViewAgain(),
      this.openCardPath === detail.path ? this.loadCardDocument(detail.path) : Promise.resolve(),
    ]);
    const msg =
      detail.resolution === 'take-pr'
        ? `Adopted latest version from PR #${detail.prNumber}.`
        : `Pushed forward commit onto PR #${detail.prNumber}.`;
    this.notify(msg, 'success');
  }

  private readonly handleDocumentKeyDown = (event: KeyboardEvent): void => {
    if (!this.isConnected || this.openCardPath === null) return;
    if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 's') {
      event.preventDefault();
      this.editorPane?.requestSave();
      return;
    }
    if (event.key === 'Escape' && !event.defaultPrevented && !hasOpenModal()) {
      event.preventDefault();
      this.requestCloseEditor();
    }
  };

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

  /** Guard child-initiated `navigate` events (e.g., nav board switcher) when the editor has unsaved changes. */
  private readonly guardChildNavigate = (event: Event): void => {
    if (event.target === this || !this.editorPane?.isDirty) return;
    const href = (event as CustomEvent<TasksNavigate>).detail?.href;
    if (typeof href !== 'string' || href === '') return;
    event.preventDefault();
    event.stopPropagation();
    this.guardUnsaved(() => {
      this.closeCard({ syncUrl: false });
      this.navigate(href);
    });
  };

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
    if (button && this.syncNoticeEl?.contains(button)) {
      if (button.classList.contains('tasks-sync-notice-dismiss')) {
        this.showSyncNotice(null);
      }
      return;
    }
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
    const href = link.getAttribute('href')!;
    if (this.editorPane?.isDirty) {
      event.preventDefault();
      this.guardUnsaved(() => {
        this.closeCard({ syncUrl: false });
        this.navigate(href);
      });
      return;
    }
    if (this.navigate(href)) event.preventDefault();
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
