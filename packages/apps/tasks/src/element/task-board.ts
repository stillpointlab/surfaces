/// <reference lib="dom" />
import { createReadyGate, reportError, requestOp } from '@stillpointlab/common-format/app';
import { defineElement } from '@stillpointlab/common-format/elements';
import { html, render } from '@stillpointlab/common-format/html';
import { enablePointerDrag } from '@stillpointlab/common-format/pointer-drag';

import { checkinCountOf, checkinRequestOf, hasUncommittedChange } from '../checkinRequest.js';
import { emptyTagFilter, matchesTagFilter } from '../tagFilter.js';
import { taskKindById } from '../types.js';

import { boardStyles } from './board.styles';
import {
  CARD_CONTENT_REQUEST_EVENT,
  clearPinnedState,
  deepActiveElement,
  EDIT_CARD_EVENT,
  fillCardPreviews,
  hasOpenModal,
  isTypingInInput,
  loadPinnedHeights,
  loadPinnedPaths,
  noteRelatedToggle,
  renderCardDetail,
  renderExpandedHeaderButtons,
  renderPinResizeHandle,
  savePinnedHeights,
  savePinnedPaths,
  startPinResizeDrag,
} from './card-expansion.js';
import { BoardDialogs, creatableKinds, newTaskLabel } from './dialogs.js';

import type { TaskBoardCheckinRequest } from '../checkinRequest.js';
import type { TaskBoardOps, TasksNavOps } from '../elementOps.js';
import type { TagFilterGroup } from '../tagFilter.js';
import type {
  SharedTaskBoardState,
  SharedTaskCard,
  SharedTaskKindDescriptor,
  SharedTaskPoolState,
  SharedTasksNavStage,
  SharedTaskStagePhase,
  SharedTaskStageState,
} from '../types.js';
import type { RelatedCardHref } from './card-expansion.js';
import type { AppElement } from '@stillpointlab/common-format/app';
import type { SafeHtml } from '@stillpointlab/common-format/html';

export { CARD_CONTENT_REQUEST_EVENT, EDIT_CARD_EVENT };

/** Raised (bubbling, composed) when a phase row's ⋯ menu asks to open Close phase/stage. */
export const CLOSE_REQUEST_EVENT = 'close-request';

/** Raised (bubbling, composed) whenever visible counts, dirty count, or pool count change. */
export const BOARD_SUMMARY_EVENT = 'board-summary';

/** Navigation context handed down from `<spl-tasks-app>` for phase menus and "Move to stage…". */
export interface BoardNavContext {
  stages: readonly SharedTasksNavStage[];
  currentPointer: { stage: number; phase: number } | null;
  doneColumn?: string;
}

/** Live counts and metadata derived from the board's current state and active filters. */
export interface TaskBoardSummary {
  visibleCount: number;
  totalCount: number;
  changedCount: number;
  poolCount: number;
  phaseCounts: Record<number, number>;
  availableTags: string[];
  checkinRequest: TaskBoardCheckinRequest | null;
}

export type { TaskBoardCheckinRequest, TaskBoardOps };

type PendingMenu =
  | { kind: 'card'; path: string }
  | { kind: 'phase'; stage: number; phase: number; boardPath: string };

/**
 * Unified Sheet Matrix board (`<spl-task-board>`). Light DOM, rendered
 * exclusively via `html` / `render` from `@stillpointlab/common-format/html`
 * and styled with `--spl-*` tokens.
 *
 * Stage view (`variant="stage"`) renders one continuous `<table>` with a single
 * column header row, full-width `Phase N` divider rows (with tucked `⋯` phase
 * actions), collapsed empty phase drop targets, and compact 1-line cards whose
 * tags and file paths live in hover tooltips. Non-stage `?path=` boards render
 * as a single-board table with the same compact 1-line card density.
 */
export class TaskBoard extends HTMLElement implements AppElement<SharedTaskBoardState> {
  private state: SharedTaskBoardState | null = null;
  private stageState: SharedTaskStageState | null = null;
  private variant: 'board' | 'stage' = 'board';
  private activePhaseFilter: number | null = null;
  private activeTagFilter: TagFilterGroup = emptyTagFilter();
  private navInfo: BoardNavContext | null = null;
  private suppressCheckinBar = false;

  private readonly ready = createReadyGate(this);
  private styleElement: HTMLStyleElement | null = null;

  /** Cards (by path) with a column move in flight — a second drag is dropped (M11). */
  private pendingColumnMoves = new Set<string>();
  /** File moves mutate whole lists; strictly one at a time (M11). */
  private listMutationInFlight = false;

  private selectedPath: string | null = null;
  private _openCardPath: string | null = null;
  private selectedEmptyCell: { phase: number; columnId: string } | null = null;
  private pinnedPaths = new Set<string>();
  /** Cards (by path) whose related list is open. */
  private openRelated = new Set<string>();
  private relatedHref: RelatedCardHref | null = null;
  private pinnedHeights: Record<string, number> = {};
  private loadedCardContents = new Map<string, string>();
  private requestedContentPaths = new Set<string>();
  private pendingMenu: PendingMenu | null = null;
  private disposeDrag: (() => void) | null = null;
  /** The settings, new-card, title, tags, and move-to-stage dialogs: kept across repaints. */
  private boardDialogs: BoardDialogs | null = null;
  /** Cards whose check-in job is currently running. */
  private checkinInFlightPaths = new Set<string>();
  /** Monotonic issue-order for refreshStage: only the newest may settle. */
  private stageRefreshSeq = 0;

  whenReady(): Promise<void> {
    return this.ready.whenReady();
  }

  connectedCallback(): void {
    this.variant = this.getAttribute('variant') === 'stage' ? 'stage' : 'board';
    this.suppressCheckinBar = this.suppressCheckinBar || this.hasAttribute('hide-checkin');
    this.hydratePins();
    this.render();
    this.addEventListener('pointerdown', this.handleResizePointerDown, true);
    this.addEventListener('click', this.handleClick);
    this.addEventListener('dblclick', this.handleDblClick);
    this.addEventListener('options-menu-select', this.handleMenuSelect);
    document.addEventListener('keydown', this.handleKeyDown);
    // Delegated on the persistent host element, so re-renders keep working.
    this.disposeDrag = enablePointerDrag(this, {
      // Tracked cards drag too: the drop links the file first (ADR-0023
      // state 1 → 2 — the edit is what imports it), then the move proceeds.
      itemSelector: '.board-card',
      // Column cells (`td.sheet-cell`) and collapsed empty phase rows
      // (`tr.phase-header-row--empty`) are valid drop targets.
      targetSelector: '.sheet-cell, .phase-header-row--empty',
      onDrop: (item, target) => {
        if (!this.hasState()) return;
        const path = item.getAttribute('data-path');
        if (path === null) return;

        if (target.classList.contains('phase-header-row--empty')) {
          const boardPath = target.getAttribute('data-board-path');
          const column = this.defaultColumnId();
          if (boardPath === null || column === '') return;
          void this.moveCardFile(path, { boardPath, column });
          return;
        }

        const columnId = target.getAttribute('data-column-id');
        if (columnId === null) return;
        const targetRow = target.getAttribute('data-board-path');
        const sourceRow = this.rowPathOf(path);
        if (targetRow !== null && sourceRow !== null && targetRow !== sourceRow) {
          void this.moveCardFile(path, { boardPath: targetRow, column: columnId });
        } else {
          void this.moveCard(path, columnId);
        }
      },
    });
  }

  disconnectedCallback(): void {
    this.removeEventListener('pointerdown', this.handleResizePointerDown, true);
    this.removeEventListener('click', this.handleClick);
    this.removeEventListener('dblclick', this.handleDblClick);
    this.removeEventListener('options-menu-select', this.handleMenuSelect);
    document.removeEventListener('keydown', this.handleKeyDown);
    this.disposeDrag?.();
    this.disposeDrag = null;
    this.ready.begin();
  }

  /** The current board state (board variant; null on the stage variant). */
  get boardState(): SharedTaskBoardState | null {
    return this.state;
  }

  /** The current stage state (stage variant; null on the board variant). */
  get stageBoardState(): SharedTaskStageState | null {
    return this.stageState;
  }

  /** Active phase filter for Stage view (`null` shows all phases). */
  get phaseFilter(): number | null {
    return this.activePhaseFilter;
  }

  set phaseFilter(phase: number | null) {
    const next =
      typeof phase === 'number' && Number.isSafeInteger(phase) && phase > 0 ? phase : null;
    if (this.activePhaseFilter === next) return;
    this.activePhaseFilter = next;
    if (this.isConnected && this.hasState()) this.render();
  }

  /** Active boolean tag filter AST (defaults to `emptyTagFilter()`). */
  get tagFilter(): TagFilterGroup {
    return this.activeTagFilter;
  }

  set tagFilter(ast: TagFilterGroup) {
    this.activeTagFilter = ast ?? emptyTagFilter();
    if (this.isConnected && this.hasState()) this.render();
  }

  /** Navigation context for `★ current`, phase actions, and "Move to stage…". */
  get navContext(): BoardNavContext | null {
    return this.navInfo;
  }

  set navContext(context: BoardNavContext | null) {
    this.navInfo = context;
    if (this.isConnected && this.hasState()) this.render();
  }

  /** Where a related card's link goes; without it a related card is its title alone. */
  get cardHref(): RelatedCardHref | null {
    return this.relatedHref;
  }

  set cardHref(href: RelatedCardHref | null) {
    this.relatedHref = href;
    if (this.isConnected && this.hasState()) this.render();
  }

  /** When true, suppresses the board's inline check-in summary (rendered in the shell top bar). */
  get hideCheckin(): boolean {
    return this.suppressCheckinBar || this.hasAttribute('hide-checkin');
  }

  set hideCheckin(hide: boolean) {
    this.suppressCheckinBar = Boolean(hide);
    if (this.isConnected && this.hasState()) this.render();
  }

  /** Unpin every pinned card and clear stored custom heights for this board's storage key. */
  unpinAll(): void {
    const hadPins = this.pinnedPaths.size > 0 || Object.keys(this.pinnedHeights).length > 0;
    this.pinnedPaths.clear();
    this.pinnedHeights = {};
    this.requestedContentPaths.clear();
    clearPinnedState(this.storageKey());
    if (hadPins && this.isConnected && this.hasState()) this.render();
  }

  /** The card currently open in the shell's editor pane (highlighted with `.is-open-doc`). */
  get openCardPath(): string | null {
    return this._openCardPath;
  }

  set openCardPath(path: string | null) {
    if (this._openCardPath === path) return;
    this._openCardPath = path;
    if (this.isConnected && this.hasState()) this.render();
  }

  /** Select (and expand) a card by path, or clear selection with `null`. */
  selectCard(path: string | null): void {
    if (this.selectedPath === path && this.selectedEmptyCell === null) return;
    this.selectedEmptyCell = null;
    this.selectedPath = path;
    if (this.isConnected && this.hasState()) {
      this.render();
      if (path !== null) this.scrollSelectedIntoView();
    }
  }

  /** Supply lazy-loaded full Markdown content for a pinned custom-height card. */
  setCardContent(path: string, content: string): void {
    this.loadedCardContents.set(path, content);
    if (this.isConnected && this.hasState() && this.pinnedPaths.has(path)) this.render();
  }

  private storageKey(): string {
    return this.getAttribute('storage-key') ?? '';
  }

  private hydratePins(): void {
    const key = this.storageKey();
    this.pinnedPaths = loadPinnedPaths(key);
    this.pinnedHeights = loadPinnedHeights(key);
  }

  private requestCardContent(path: string): void {
    if (this.loadedCardContents.has(path) || this.requestedContentPaths.has(path)) return;
    this.requestedContentPaths.add(path);
    this.dispatchEvent(
      new CustomEvent(CARD_CONTENT_REQUEST_EVENT, {
        detail: { path },
        bubbles: true,
        composed: true,
      })
    );
  }

  private togglePin(path: string): void {
    if (this.pinnedPaths.has(path)) {
      this.pinnedPaths.delete(path);
      savePinnedPaths(this.storageKey(), this.pinnedPaths);
      this.render();
      return;
    }
    this.pinnedPaths.add(path);
    savePinnedPaths(this.storageKey(), this.pinnedPaths);
    if (this.pinnedHeights[path] !== undefined) {
      this.requestCardContent(path);
    }
    this.render();
  }

  /** Open the settings dialog on the loaded manifest (works on both Stage and
   * Board views). Returns false and reports when no state has loaded yet.
   */
  openSettings(): boolean {
    const snapshot = this.state
      ? {
          label: this.state.label,
          columns: this.state.columns,
          kinds: this.state.kinds,
          defaultColumn: this.state.defaultColumn,
          doneColumn: this.state.doneColumn,
        }
      : this.stageState
        ? {
            label: this.stageState.label,
            columns: this.stageState.columns,
            kinds: this.stageState.kinds,
            defaultColumn: this.defaultColumnId(),
            doneColumn: this.doneColumnId(),
          }
        : null;
    if (!snapshot) {
      reportError('Board settings opened without a manifest snapshot');
      return false;
    }
    this.dialogs().openSettings(snapshot);
    return true;
  }

  /** Live counts and metadata for the merged header and top bar. */
  getSummary(): TaskBoardSummary {
    const request = this.checkinRequest();
    const changedCount = request ? checkinCountOf(request) : 0;
    const poolCount = this.poolState()?.cards.length ?? 0;
    const phaseCounts: Record<number, number> = {};

    let totalCount = 0;
    let visibleCount = 0;
    if (this.variant === 'stage' && this.stageState) {
      for (const phase of this.stageState.phases) {
        phaseCounts[phase.phase] = phase.cards.length;
      }
      for (const phase of this.visiblePhases(this.stageState)) {
        totalCount += phase.cards.length;
        visibleCount += phase.cards.filter((card) => this.isVisible(card)).length;
      }
    } else if (this.state) {
      totalCount = this.state.cards.length;
      visibleCount = this.state.cards.filter((card) => this.isVisible(card)).length;
    }

    return {
      visibleCount,
      totalCount,
      changedCount,
      poolCount,
      phaseCounts,
      availableTags: this.availableTags(),
      checkinRequest: request,
    };
  }

  private dialogs(): BoardDialogs {
    this.boardDialogs ??= new BoardDialogs(this, (message, type) => this.notify(message, type));
    return this.boardDialogs;
  }

  /**
   * Replace what the board shows via `common-format/html`, keeping the dialogs'
   * container last and attached so repaints never disturb open dialogs.
   */
  private paint(content: SafeHtml): void {
    const keep = this.dialogs().container;
    for (const node of [...this.childNodes]) {
      if (node !== keep && node !== this.styleElement) node.remove();
    }
    if (!this.styleElement) {
      this.styleElement = document.createElement('style');
      this.styleElement.textContent = boardStyles;
    }
    const template = document.createElement('template');
    render(template, content);
    const anchor = keep.parentNode === this ? keep : null;
    if (this.styleElement.parentNode !== this) {
      this.insertBefore(this.styleElement, anchor);
    }
    this.insertBefore(template.content, anchor);
    if (keep.parentNode !== this) this.append(keep);
    fillCardPreviews(this);
  }

  /** Replace the board state and re-render (non-stage `?path=` board variant). */
  setState(state: SharedTaskBoardState): void {
    this.notifyReplacedCheckinPr(
      this.state ? [...this.state.cards, ...this.state.pool.cards] : null,
      [...state.cards, ...state.pool.cards]
    );
    this.state = state;
    this.render();
  }

  /** Replace the stage state and re-render (stage variant). */
  setStageState(state: SharedTaskStageState): void {
    this.notifyReplacedCheckinPr(
      this.stageState
        ? [...this.stageState.phases.flatMap((p) => p.cards), ...this.stageState.pool.cards]
        : null,
      [...state.phases.flatMap((p) => p.cards), ...state.pool.cards]
    );
    this.stageState = state;
    this.render();
  }

  /**
   * A card whose check-in PR chip silently changed means a second check-in
   * replaced the shared gitCheckin — the earlier, still-open PR just lost its
   * tracking. Losers deserve a signal, not a vanished badge (review L14).
   */
  private notifyReplacedCheckinPr(prev: SharedTaskCard[] | null, next: SharedTaskCard[]): void {
    if (!prev) return;
    const prevPrByPath = new Map(
      prev.filter((c) => c.checkinPrUrl).map((c) => [c.path, c.checkinPrUrl])
    );
    const replaced = next.find((c) => {
      const old = prevPrByPath.get(c.path);
      return old !== undefined && c.checkinPrUrl !== undefined && c.checkinPrUrl !== old;
    });
    if (replaced) {
      this.notify(
        `A new check-in PR now tracks “${replaced.frontmatterTitle ?? replaced.title}” — the earlier PR is superseded.`,
        'warning'
      );
    }
  }

  private baseName(path: string): string {
    return path.slice(path.lastIndexOf('/') + 1);
  }

  /** All board cards across the current view (one board, or every phase row). */
  private allCards(): SharedTaskCard[] {
    if (this.variant === 'stage') {
      return (this.stageState?.phases ?? []).flatMap((p) => p.cards);
    }
    return this.state?.cards ?? [];
  }

  private poolState(): SharedTaskPoolState | null {
    return this.state?.pool ?? this.stageState?.pool ?? null;
  }

  private columnDefs(): { id: string; label: string }[] {
    return this.state?.columns ?? this.stageState?.columns ?? [];
  }

  private defaultColumnId(): string {
    return (
      this.state?.defaultColumn ?? this.stageState?.defaultColumn ?? this.columnDefs()[0]?.id ?? ''
    );
  }

  private doneColumnId(): string {
    const columns = this.columnDefs();
    return (
      this.state?.doneColumn ??
      this.stageState?.doneColumn ??
      this.navInfo?.doneColumn ??
      columns[columns.length - 1]?.id ??
      ''
    );
  }

  private tagRegistry(): string[] {
    return this.state?.tags ?? this.stageState?.tags ?? [];
  }

  /** Tags offered to `<spl-tasks-filter>`: registry order plus any extra tags used on cards. */
  private availableTags(): string[] {
    const registry = this.tagRegistry();
    const seen = new Set(registry.map((tag) => tag.toLowerCase()));
    const extra: string[] = [];
    for (const card of this.allCards()) {
      for (const tag of card.tags ?? []) {
        const lower = tag.toLowerCase();
        if (!seen.has(lower)) {
          seen.add(lower);
          extra.push(tag);
        }
      }
    }
    extra.sort((a, b) => a.localeCompare(b));
    return [...registry, ...extra];
  }

  /** The manifest's resolved kind registry (display order). */
  private kindDefs(): SharedTaskKindDescriptor[] {
    return this.state?.kinds ?? this.stageState?.kinds ?? [];
  }

  /** Registry position of a kind — drives the index-keyed card accent. */
  private kindIndexOf(kind: string): number {
    return this.kindDefs().findIndex((k) => k.id === kind);
  }

  /** Compact monospace badge text for a kind (first letter when undeclared). */
  private kindBadgeOf(kind: string): string {
    return taskKindById(this.kindDefs(), kind)?.badge ?? kind.slice(0, 1);
  }

  /** Display label for a kind (capitalized id when undeclared). */
  private kindLabelOf(kind: string): string {
    return (
      taskKindById(this.kindDefs(), kind)?.label ?? kind.charAt(0).toUpperCase() + kind.slice(1)
    );
  }

  /** The phase row (board path) a card currently lives on, in stage mode. */
  private rowPathOf(path: string | null): string | null {
    if (path === null) return null;
    for (const phase of this.stageState?.phases ?? []) {
      if (phase.cards.some((c) => c.path === path)) return phase.path;
    }
    return null;
  }

  private hasState(): boolean {
    return this.state !== null || this.stageState !== null;
  }

  private isCurrentPhase(stage: number, phase: number): boolean {
    const pointer = this.navInfo?.currentPointer;
    return (
      pointer !== null &&
      pointer !== undefined &&
      pointer.stage === stage &&
      pointer.phase === phase
    );
  }

  private visiblePhases(state: SharedTaskStageState): SharedTaskStagePhase[] {
    if (this.activePhaseFilter === null) return state.phases;
    return state.phases.filter((phase) => phase.phase === this.activePhaseFilter);
  }

  private isVisible(card: SharedTaskCard): boolean {
    return matchesTagFilter(this.activeTagFilter, card.tags);
  }

  private stagesForMove(): readonly SharedTasksNavStage[] {
    if (this.navInfo && this.navInfo.stages.length > 0) return this.navInfo.stages;
    if (this.stageState && this.stageState.phases.length > 0) {
      return [
        {
          stage: this.stageState.stage,
          phases: this.stageState.phases.map((p) => ({
            phase: p.phase,
            path: p.path,
            label: p.label,
          })),
        },
      ];
    }
    return [];
  }

  /** Mark the submitted cards' chips (by path) pending while their check-in job runs. */
  markCheckinInFlight(paths: string[]): void {
    this.checkinInFlightPaths = new Set(paths);
    this.render();
  }

  /** Drop the pending state (call on the job's terminal event, any outcome). */
  clearCheckinInFlight(): void {
    if (this.checkinInFlightPaths.size === 0) return;
    this.checkinInFlightPaths.clear();
    this.render();
  }

  private async refreshStage(): Promise<void> {
    if (!this.stageState) return;
    const seq = ++this.stageRefreshSeq;
    const res = await requestOp<TaskBoardOps, 'refresh-stage'>(this, {
      type: 'refresh-stage',
      stage: this.stageState.stage,
    });
    if (seq !== this.stageRefreshSeq) return; // superseded by a newer refresh
    if (res.ok) {
      this.stageState = res.stage;
      this.render();
    }
  }

  private checkinRequest(): TaskBoardCheckinRequest | null {
    const state = this.variant === 'stage' ? this.stageState : this.state;
    return state ? checkinRequestOf(state, this.variant) : null;
  }

  private changedCount(): number {
    const request = this.checkinRequest();
    return request ? checkinCountOf(request) : 0;
  }

  private findCard(path: string): SharedTaskCard | null {
    return this.allCards().find((c) => c.path === path) ?? null;
  }

  // ---- Card mutations --------------------------------------------------------

  private async moveCardFile(
    path: string,
    target: { pool: true } | { boardPath: string; column: string }
  ): Promise<void> {
    if (this.listMutationInFlight) {
      this.notify('Another move is still in flight — one at a time.', 'info');
      return;
    }
    this.listMutationInFlight = true;
    try {
      await this.moveCardFileLatched(path, target);
    } finally {
      this.listMutationInFlight = false;
    }
  }

  private async moveCardFileLatched(
    path: string,
    target: { pool: true } | { boardPath: string; column: string }
  ): Promise<void> {
    if (this.variant === 'stage') {
      const res = await requestOp<TaskBoardOps, 'move-file'>(this, {
        type: 'move-file',
        path,
        target,
      });
      if (!res.ok) {
        reportError('Failed to move the card', res);
        this.notify(res.message || 'Could not move the card.', 'error');
        return;
      }
      await this.refreshStage();
      void this.offerReferenceFix(res.card.path, path);
      return;
    }

    if (!this.state) return;
    const card = this.findCard(path);
    if (!card) return;
    const prevCards = [...this.state.cards];
    const prevPool = [...this.state.pool.cards];

    this.state.cards = this.state.cards.filter((c) => c.path !== path);
    if ('pool' in target) {
      this.state.pool.cards.push({ ...card, column: null, changed: true });
    }
    this.render();

    const res = await requestOp<TaskBoardOps, 'move-file'>(this, {
      type: 'move-file',
      path,
      target,
    });
    if (!this.state) return;
    if (!res.ok) {
      this.state.cards = prevCards;
      this.state.pool.cards = prevPool;
      this.render();
      reportError('Failed to move the card', res);
      const message =
        res.code === 'DRAFT_SAVE_IN_PROGRESS'
          ? 'That file is being edited right now — try again in a moment.'
          : res.message || 'Could not move the card.';
      this.notify(message, 'error');
      return;
    }
    if ('pool' in target) {
      const index = this.state.pool.cards.findIndex((c) => c.path === path);
      if (index >= 0) this.state.pool.cards[index] = res.card;
    }
    this.render();
    void this.offerReferenceFix(res.card.path, path);
  }

  private async offerReferenceFix(path: string, from: string): Promise<void> {
    const scan = await requestOp<TaskBoardOps, 'scan-references'>(this, {
      type: 'scan-references',
      path,
      from,
    });
    if (!scan.ok || scan.references.length === 0) return;
    const paths = scan.references;
    if (!(await this.dialogs().confirmMovedLinks(paths))) {
      return;
    }
    const fix = await requestOp<TaskBoardOps, 'fix-references'>(this, {
      type: 'fix-references',
      path,
      from,
      referencingPaths: paths,
    });
    if (!fix.ok) {
      reportError('Failed to fix references', fix);
      this.notify(fix.message || 'Could not update the links.', 'error');
      return;
    }
    this.notify(`Updated links in ${fix.fixed} file(s).`, 'success');
    if (this.variant === 'stage') await this.refreshStage();
  }

  private async moveCard(path: string, column: string | null): Promise<void> {
    if (!this.hasState()) return;
    if (this.pendingColumnMoves.has(path)) {
      this.notify('That card has a move in flight — try again in a second.', 'info');
      return;
    }
    const card = this.allCards().find((c) => c.path === path);
    if (!card || card.column === column) return;
    this.pendingColumnMoves.add(path);
    try {
      await this.moveCardLatched(path, card, column);
    } finally {
      this.pendingColumnMoves.delete(path);
    }
  }

  private async moveCardLatched(
    path: string,
    card: SharedTaskCard,
    column: string | null
  ): Promise<void> {
    const previous = { ...card };
    card.column = column;
    card.dirty = true;
    card.changed = true;
    card.versionColumn = previous.versionColumn ?? previous.column;
    this.render();

    const res = await requestOp<TaskBoardOps, 'move'>(this, { type: 'move', path, column });
    if (!this.hasState()) return;

    if (!res.ok) {
      Object.assign(card, previous);
      this.render();
      reportError('Failed to move task card', res);
      const message =
        res.code === 'DRAFT_SAVE_IN_PROGRESS'
          ? 'That file is being edited right now — try again in a moment.'
          : res.message || 'Could not move the card.';
      this.notify(message, 'error');
      return;
    }

    const lists = this.state
      ? [this.state.cards]
      : (this.stageState?.phases ?? []).map((p) => p.cards);
    for (const list of lists) {
      const index = list.findIndex((c) => c.path === path);
      if (index >= 0) list[index] = res.card;
    }
    this.render();
  }

  private notify(message: string, type: 'info' | 'success' | 'warning' | 'error'): void {
    this.dispatchEvent(
      new CustomEvent('notification', {
        detail: { message, type },
        bubbles: true,
        composed: true,
      })
    );
  }

  private emitSummary(): void {
    this.dispatchEvent(
      new CustomEvent<TaskBoardSummary>(BOARD_SUMMARY_EVENT, {
        detail: this.getSummary(),
        bubbles: true,
        composed: true,
      })
    );
  }

  // ---- Rendering (`common-format/html`) --------------------------------------

  private cardTooltip(card: SharedTaskCard): string {
    const displayTitle = card.frontmatterTitle ?? this.baseName(card.path);
    const tags = card.tags && card.tags.length > 0 ? card.tags.join(', ') : 'none';
    return `${displayTitle}\nFile: ${card.path}\nKind: ${card.kind} | Tags: ${tags}`;
  }

  private metaPrBadge(card: SharedTaskCard): SafeHtml {
    if (!card.pr) return html``;
    const label = /^\d+$/.test(card.pr) ? `#${card.pr}` : 'PR';
    const stateClass = card.prState ? ` card-badge--meta-pr-${card.prState}` : '';
    const stateSuffix = card.prState ? ` — ${card.prState}` : '';
    if (/^https?:\/\//.test(card.pr)) {
      return html`<a class="card-badge card-badge--meta-pr${stateClass}" href="${card.pr}" target="_blank" rel="noopener" title="Pull request${stateSuffix}">${label}</a>`;
    }
    return html`<span class="card-badge card-badge--meta-pr${stateClass}" title="Pull request ${card.pr}${stateSuffix}">${label}</span>`;
  }

  private checkinChip(card: SharedTaskCard): SafeHtml {
    if (!card.tracked && this.checkinInFlightPaths.has(card.path)) {
      return html`<span class="card-badge card-badge--checkin-pending" title="Check-in in progress — the pull request is being opened">PR…</span>`;
    }
    if (card.checkinPrUrl) {
      return html`<a class="card-badge card-badge--pr" href="${card.checkinPrUrl}" target="_blank" rel="noopener" title="Checked in — view pull request">PR</a>`;
    }
    return html``;
  }

  private divergedBadge(card: SharedTaskCard): SafeHtml {
    if (!card.diverged) return html``;
    const title =
      card.diverged === 'metadata'
        ? 'Upstream and your draft changed the same card fields — resolve from the card menu'
        : 'Upstream changed beneath your body-edited draft — resolve from the card menu';
    return html`<span class="card-badge card-badge--diverged" title="${title}">⇅</span>`;
  }

  private renderCard(card: SharedTaskCard): SafeHtml {
    const displayTitle = card.frontmatterTitle ?? this.baseName(card.path);
    const kindIndex = this.kindIndexOf(card.kind);
    const tooltip = this.cardTooltip(card);
    const isSelected = this.selectedPath === card.path;
    const isPinned = this.pinnedPaths.has(card.path);
    const isExpanded = isSelected || isPinned;
    const customHeight =
      isPinned && this.pinnedHeights[card.path] !== undefined
        ? this.pinnedHeights[card.path]!
        : null;
    if (customHeight !== null) {
      this.requestCardContent(card.path);
    }

    const isOpenDoc = this._openCardPath === card.path;
    const classes = `board-card${card.tracked ? ' board-card--tracked' : ''}${isSelected ? ' selected' : ''}${isPinned ? ' is-pinned' : ''}${isExpanded ? ' is-expanded' : ''}${isOpenDoc ? ' is-open-doc' : ''}`;

    const dirtyBadge =
      !card.tracked && (card.dirty || hasUncommittedChange(card))
        ? html`<span class="card-badge card-badge--dirty" title="Uncommitted change">●</span>`
        : html``;
    const errorBadge = card.parseError
      ? html`<span class="card-badge card-badge--error" title="${card.parseError}">!</span>`
      : html``;
    const warnBadge = card.warning
      ? html`<span class="card-badge card-badge--warn" title="${card.warning}">⚠</span>`
      : html``;
    const blockedBadge = card.blocked
      ? html`<span class="card-badge card-badge--blocked" title="${card.blocked}">⛔</span>`
      : html``;
    const completedBadge = card.completed
      ? html`<span class="card-badge card-badge--completed" title="Completed ${card.completed}">✓</span>`
      : html``;
    const trackedBadge = card.tracked
      ? html`<span class="card-badge card-badge--tracked" title="Tracked from the repository — not imported">repo</span>`
      : html``;

    const expandedButtons = isExpanded
      ? renderExpandedHeaderButtons({ path: card.path, displayTitle, isPinned })
      : html``;
    const menuButton = html`<button type="button" class="card-menu-btn" data-action="card-menu" data-path="${card.path}" aria-label="Card actions" aria-haspopup="true">⋯</button>`;

    const detailHtml = isExpanded
      ? renderCardDetail(card, {
          kindLabel: this.kindLabelOf(card.kind),
          customHeight,
          fullContent: this.loadedCardContents.get(card.path),
          related: {
            open: this.openRelated.has(card.path),
            badgeOf: (kind) => this.kindBadgeOf(kind),
            hrefOf: this.relatedHref,
          },
        })
      : html``;
    const resizeHandleHtml = isPinned ? renderPinResizeHandle(card.path) : html``;

    return html`
      <li
        class="${classes}"
        data-kind="${card.kind}"
        data-kind-index="${kindIndex}"
        data-action="select"
        data-path="${card.path}"
        ${card.tracked ? html`data-tracked="1"` : html``}
        role="button"
        tabindex="0"
        aria-expanded="${isExpanded ? 'true' : 'false'}"
        title="${tooltip}"
      >
        <div class="card-main-row">
          <span class="card-badge card-badge--kind" title="${card.kind}">${this.kindBadgeOf(card.kind)}</span>
          <span class="card-title">${displayTitle}</span>
          <span class="card-status">
            ${dirtyBadge}${errorBadge}${warnBadge}${blockedBadge}${this.divergedBadge(card)}${this.metaPrBadge(card)}${completedBadge}${this.checkinChip(card)}${trackedBadge}
          </span>
          <span class="card-actions">${expandedButtons}${menuButton}</span>
        </div>
        ${detailHtml}
        ${resizeHandleHtml}
      </li>`;
  }

  private renderTableHeader(
    columns: readonly { id: string; label: string }[],
    colTotals: ReadonlyMap<string, number>
  ): SafeHtml {
    return html`
      <thead>
        <tr>
          ${columns.map(
            (col) => html`
              <th scope="col" data-column-id="${col.id}">
                <span class="sheet-col-header">
                  <span class="column-label">${col.label}</span>
                  <span class="column-count">${colTotals.get(col.id) ?? 0}</span>
                </span>
              </th>`
          )}
        </tr>
      </thead>`;
  }

  private renderColumnCell(
    columnId: string,
    cards: readonly SharedTaskCard[],
    phase: number,
    boardPath?: string
  ): SafeHtml {
    const isEmptySelected =
      cards.length === 0 &&
      this.selectedEmptyCell !== null &&
      this.selectedEmptyCell.phase === phase &&
      this.selectedEmptyCell.columnId === columnId;
    return html`
      <td
        class="board-column sheet-cell${isEmptySelected ? ' is-empty-selected' : ''}"
        data-phase="${phase}"
        data-column-id="${columnId}"
        ${boardPath !== undefined ? html`data-board-path="${boardPath}"` : html``}
      >
        ${
          cards.length === 0
            ? html`<div class="sheet-empty-cell" aria-hidden="true">—</div>`
            : html`<ul class="column-cards">${cards.map((card) => this.renderCard(card))}</ul>`
        }
      </td>`;
  }

  private renderCheckinSummary(): SafeHtml {
    if (this.hideCheckin) return html``;
    const changed = this.changedCount();
    if (changed <= 0) return html``;
    return html`
      <span class="board-dirty-summary">${changed} uncommitted change${changed === 1 ? '' : 's'}</span>
      <button type="button" class="board-checkin" data-action="checkin">Check in</button>`;
  }

  private renderStage(state: SharedTaskStageState): void {
    const phases = this.visiblePhases(state);
    const colTotals = new Map<string, number>(state.columns.map((col) => [col.id, 0]));
    const visibleByPhase = new Map<number, SharedTaskCard[]>();

    for (const phaseRow of phases) {
      const visible = phaseRow.cards.filter((card) => this.isVisible(card));
      visibleByPhase.set(phaseRow.phase, visible);
      for (const card of visible) {
        if (card.column !== null && colTotals.has(card.column)) {
          colTotals.set(card.column, (colTotals.get(card.column) ?? 0) + 1);
        }
      }
    }

    const colSpan = Math.max(1, state.columns.length);
    const bodyRows: SafeHtml[] =
      phases.length === 0
        ? [
            html`<tr><td colspan="${colSpan}" class="sheet-empty-state">No Phase ${this.activePhaseFilter ?? ''} in Stage ${state.stage}.</td></tr>`,
          ]
        : phases.map((phaseRow) => {
            const visible = visibleByPhase.get(phaseRow.phase) ?? [];
            const isEmpty = phaseRow.cards.length === 0;
            const isCurrent = this.isCurrentPhase(state.stage, phaseRow.phase);
            const countText =
              visible.length !== phaseRow.cards.length
                ? `${visible.length} / ${phaseRow.cards.length}`
                : `${visible.length}`;
            const noun = visible.length === 1 ? 'card' : 'cards';

            const headerRow = html`
              <tr
                class="phase-header-row${isEmpty ? ' phase-header-row--empty' : ''}"
                data-phase="${phaseRow.phase}"
                data-board-path="${phaseRow.path}"
              >
                <td colspan="${colSpan}">
                  <div class="phase-header-inner">
                    <div class="phase-header-meta">
                      <strong class="phase-header-title">${phaseRow.label}</strong>
                      ${
                        isCurrent
                          ? html`<span class="phase-current-badge" title="This is the current phase (tasks.yaml current:)">★ current</span>`
                          : html``
                      }
                      <span class="phase-header-count">${countText} ${noun}</span>
                    </div>
                    <button
                      type="button"
                      class="phase-menu-btn"
                      data-action="phase-menu"
                      data-phase="${phaseRow.phase}"
                      data-board-path="${phaseRow.path}"
                      aria-label="${phaseRow.label} actions"
                      aria-haspopup="true"
                      title="Phase actions (+ New card, Set current, Close)"
                    >⋯</button>
                  </div>
                </td>
              </tr>`;

            if (isEmpty) return headerRow;

            const attention = visible.filter((card) => card.column === null);
            const cardsRow = html`
              <tr class="phase-cards-row" data-phase="${phaseRow.phase}">
                ${state.columns.map((col) =>
                  this.renderColumnCell(
                    col.id,
                    visible.filter((card) => card.column === col.id),
                    phaseRow.phase,
                    phaseRow.path
                  )
                )}
              </tr>`;

            const attentionRow =
              attention.length > 0
                ? html`
                    <tr class="phase-attention-row" data-phase="${phaseRow.phase}">
                      <td colspan="${colSpan}">
                        <div class="board-attention">
                          <span class="board-attention-label">Needs attention</span>
                          <ul class="column-cards board-attention-cards">${attention.map((card) => this.renderCard(card))}</ul>
                        </div>
                      </td>
                    </tr>`
                : html``;

            return html`${headerRow}${cardsRow}${attentionRow}`;
          });

    const summaryHtml = this.renderCheckinSummary();
    const toolbar =
      !this.hideCheckin && this.changedCount() > 0
        ? html`<div class="board-toolbar"><span class="board-toolbar-spacer"></span>${summaryHtml}</div>`
        : html``;

    this.paint(html`
      <div class="task-board task-board--stage">
        ${toolbar}
        <div class="sheet-matrix-wrap">
          <table class="sheet-matrix">
            ${this.renderTableHeader(state.columns, colTotals)}
            <tbody>${bodyRows}</tbody>
          </table>
        </div>
      </div>`);
  }

  private renderBoard(state: SharedTaskBoardState): void {
    const visible = state.cards.filter((card) => this.isVisible(card));
    const colTotals = new Map<string, number>(state.columns.map((col) => [col.id, 0]));
    for (const card of visible) {
      if (card.column !== null && colTotals.has(card.column)) {
        colTotals.set(card.column, (colTotals.get(card.column) ?? 0) + 1);
      }
    }

    const attentionCards = visible.filter((card) => card.column === null);
    const attention =
      attentionCards.length > 0
        ? html`
            <div class="board-attention">
              <span class="board-attention-label">Needs attention (corrupt or unknown column — drag to a column to fix)</span>
              <ul class="column-cards board-attention-cards">${attentionCards.map((card) => this.renderCard(card))}</ul>
            </div>`
        : html``;

    const latestPr = state.cards
      .filter((c) => c.checkinPrUrl)
      .map((c) => c.checkinPrUrl as string)
      .pop();
    const prChip = latestPr
      ? html`<a class="board-pr" href="${latestPr}" target="_blank" rel="noopener" title="View the check-in pull request">PR</a>`
      : html``;

    const { written, templated } = creatableKinds(state.kinds);
    const newButtons = html`${
      written.length > 0
        ? html`<button type="button" class="board-new-card" data-action="new-task">${newTaskLabel(written)}</button>`
        : html``
    }${templated.map(
      (kind) =>
        html`<button type="button" class="board-new-card" data-action="new-card" data-kind="${kind.id}" data-kind-dir="${kind.dir}">+ New ${kind.id}</button>`
    )}`;

    this.paint(html`
      <div class="task-board">
        <div class="board-toolbar">
          ${newButtons}
          <span class="board-toolbar-spacer"></span>
          ${prChip}${this.renderCheckinSummary()}
        </div>
        <div class="sheet-matrix-wrap">
          <table class="sheet-matrix">
            ${this.renderTableHeader(state.columns, colTotals)}
            <tbody>
              <tr class="phase-cards-row" data-phase="0">
                ${state.columns.map((col) =>
                  this.renderColumnCell(
                    col.id,
                    visible.filter((card) => card.column === col.id),
                    0
                  )
                )}
              </tr>
            </tbody>
          </table>
        </div>
        ${attention}
      </div>`);
  }

  private render(): void {
    this.renderState();
    if (this.hasState()) {
      this.ready.settle();
      this.emitSummary();
    }
  }

  private renderState(): void {
    if (this.variant === 'stage') {
      if (!this.stageState) {
        this.paint(html`<div class="board-empty">Could not load this stage.</div>`);
        return;
      }
      this.renderStage(this.stageState);
      return;
    }
    if (!this.state) {
      this.paint(html`<div class="board-empty">Could not load this board.</div>`);
      return;
    }
    this.renderBoard(this.state);
  }

  // ---- Menus & clicks --------------------------------------------------------

  private handleMenuSelect = (e: Event): void => {
    const pending = this.pendingMenu;
    this.pendingMenu = null;
    if (!pending) return;
    const { itemId } = (e as CustomEvent).detail as { itemId: string };

    if (pending.kind === 'phase') {
      this.handlePhaseMenuSelect(pending, itemId);
      return;
    }

    const { path } = pending;
    if (itemId === 'edit-card') {
      this.emitEditCard(path);
      return;
    }
    if (itemId === 'toggle-pin') {
      this.togglePin(path);
      return;
    }
    if (itemId === 'set-title') {
      const card = this.findCard(path);
      if (!card || !this.hasState()) return;
      this.dialogs().openTitle(path, card.frontmatterTitle ?? this.baseName(card.path));
      return;
    }
    if (itemId === 'set-tags') {
      const card = this.findCard(path);
      if (!card || !this.hasState()) return;
      this.dialogs().openTags(path, card.tags ?? [], this.tagRegistry());
      return;
    }
    if (itemId === 'move-to-stage') {
      const card = this.findCard(path);
      if (!card || !this.hasState()) return;
      this.dialogs().openMoveToStage({
        path,
        cardTitle: card.frontmatterTitle ?? this.baseName(card.path),
        stages: this.stagesForMove(),
        columns: this.columnDefs(),
        currentPointer: this.navInfo?.currentPointer ?? null,
        defaultColumn: this.defaultColumnId(),
        currentColumn: card.column,
        onConfirm: (target) => void this.moveCardFile(path, target),
      });
      return;
    }
    if (itemId === 'move-file:pool') {
      void this.moveCardFile(path, { pool: true });
      return;
    }
    if (itemId === 'resolve-rebase' || itemId === 'resolve-take-latest') {
      const mode = itemId === 'resolve-rebase' ? 'rebase-metadata' : 'take-latest';
      void (async () => {
        if (mode === 'take-latest' && !(await this.dialogs().confirmDiscardChanges())) {
          return;
        }
        const res = await requestOp<TaskBoardOps, 'resolve'>(this, { type: 'resolve', path, mode });
        if (!res.ok) {
          reportError('Failed to resolve the card', res);
          this.notify(res.message || 'Could not resolve the card.', 'error');
          return;
        }
        if (this.variant === 'stage') {
          await this.refreshStage();
        } else if (this.state) {
          const index = this.state.cards.findIndex((c) => c.path === path);
          if (index >= 0) this.state.cards[index] = res.card;
          this.render();
        }
        this.notify(
          mode === 'take-latest' ? 'Draft discarded — showing latest.' : 'Rebased onto latest.',
          'success'
        );
      })();
    }
  };

  private handlePhaseMenuSelect(
    pending: Extract<PendingMenu, { kind: 'phase' }>,
    itemId: string
  ): void {
    if (itemId === 'phase-new-task') {
      this.dialogs().openNewTask({
        boardPath: pending.boardPath,
        kinds: creatableKinds(this.kindDefs()).written,
      });
      return;
    }
    if (itemId.startsWith('phase-new:')) {
      const kindId = itemId.slice('phase-new:'.length);
      const kind = this.kindDefs().find((k) => k.id === kindId && k.creatable);
      if (!kind) return;
      this.dialogs().openNewCard({
        boardPath: pending.boardPath,
        kind: kind.id,
        kindDir: kind.dir,
      });
      return;
    }
    if (itemId === 'phase-set-current') {
      if (this.isCurrentPhase(pending.stage, pending.phase)) return;
      void (async () => {
        const res = await requestOp<TasksNavOps, 'set-current'>(this, {
          type: 'set-current',
          stage: pending.stage,
          phase: pending.phase,
        });
        if (!res.ok) {
          reportError('Failed to set the current phase', res);
          this.notify(res.message || 'Could not set the current phase.', 'error');
          return;
        }
        this.notify('Current phase updated — local until check-in.', 'success');
        this.dispatchEvent(new CustomEvent('reload-request', { bubbles: true, composed: true }));
      })();
      return;
    }
    if (itemId === 'phase-close-phase' || itemId === 'phase-close-stage') {
      const kind = itemId === 'phase-close-phase' ? 'phase' : 'stage';
      this.dispatchEvent(
        new CustomEvent(CLOSE_REQUEST_EVENT, {
          detail: { kind },
          bubbles: true,
          composed: true,
          cancelable: true,
        })
      );
    }
  }

  private handleResizePointerDown = (e: PointerEvent): void => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    const handle = target.closest<HTMLElement>('.pin-resize-handle');
    if (!handle || !this.contains(handle)) return;
    startPinResizeDrag(this, handle, e, {
      getCard: (path) => this.findCard(path),
      getCurrentHeight: (path) => this.pinnedHeights[path] ?? null,
      getFullContent: (path) => this.loadedCardContents.get(path),
      onRequestContent: (path) => this.requestCardContent(path),
      onCommitHeight: (path, height) => {
        this.pinnedHeights[path] = height;
        savePinnedHeights(this.storageKey(), this.pinnedHeights);
        this.render();
      },
      onResetHeight: (path) => {
        delete this.pinnedHeights[path];
        savePinnedHeights(this.storageKey(), this.pinnedHeights);
        this.render();
      },
    });
  };

  private handleDblClick = (e: MouseEvent): void => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    const handle = target.closest<HTMLElement>('.pin-resize-handle');
    if (!handle || !this.contains(handle)) return;
    const path = handle.dataset.pinResize;
    if (!path) return;
    e.stopPropagation();
    if (this.pinnedHeights[path] !== undefined) {
      delete this.pinnedHeights[path];
      savePinnedHeights(this.storageKey(), this.pinnedHeights);
      this.render();
    }
  };

  private handleClick = (e: Event): void => {
    const target = e.target;
    if (!(target instanceof HTMLElement) || !this.hasState()) return;
    if (target.closest('.pin-resize-handle') || target.closest('a')) return;
    if (noteRelatedToggle(target, this.openRelated)) return;

    const el = target.closest<HTMLElement>('[data-action]');
    if (!el || !this.contains(el)) {
      const cell = target.closest<HTMLElement>('td.sheet-cell');
      if (cell && this.contains(cell) && cell.querySelector('.sheet-empty-cell') !== null) {
        const phase = Number(cell.dataset.phase ?? '0');
        const columnId = cell.dataset.columnId;
        if (columnId) {
          this.selectedPath = null;
          this.selectedEmptyCell = { phase, columnId };
          this.render();
        }
      }
      return;
    }

    const action = el.dataset.action;
    const path = el.dataset.path ?? null;

    if (action === 'edit-card') {
      if (path) this.emitEditCard(path);
      return;
    }

    if (action === 'toggle-pin') {
      if (path) this.togglePin(path);
      return;
    }

    if (action === 'new-task') {
      if (!this.state) return;
      this.dialogs().openNewTask({
        boardPath: this.state.board.path,
        kinds: creatableKinds(this.state.kinds).written,
      });
      return;
    }

    if (action === 'new-card') {
      if (!this.state) return;
      const kind = el.dataset.kind;
      if (!kind) return;
      this.dialogs().openNewCard({
        boardPath: this.state.board.path,
        kind,
        kindDir: el.dataset.kindDir ?? `${kind}s`,
      });
      return;
    }

    if (action === 'checkin') {
      const request = this.checkinRequest();
      if (!request) return;
      this.dispatchEvent(
        new CustomEvent('checkin-request', { detail: request, bubbles: true, composed: true })
      );
      return;
    }

    if (action === 'phase-menu') {
      if (!this.stageState) return;
      const phase = Number(el.dataset.phase ?? '0');
      const boardPath = el.dataset.boardPath ?? '';
      if (!phase || !boardPath) return;
      const isCurrent = this.isCurrentPhase(this.stageState.stage, phase);
      const hasPointer = Boolean(this.navInfo?.currentPointer);
      const { written, templated } = creatableKinds(this.kindDefs());
      const items = [
        ...(written.length > 0 ? [{ id: 'phase-new-task', label: newTaskLabel(written) }] : []),
        ...templated.map((kind) => ({ id: `phase-new:${kind.id}`, label: `+ New ${kind.id}` })),
        isCurrent
          ? {
              id: 'phase-set-current',
              label: '★ Current phase',
              disabled: true,
              title: 'This is already the current phase (tasks.yaml current:)',
            }
          : { id: 'phase-set-current', label: 'Set as current phase' },
        ...(hasPointer
          ? [
              { id: 'phase-close-phase', label: 'Close phase…' },
              { id: 'phase-close-stage', label: 'Close stage…' },
            ]
          : []),
      ];
      this.pendingMenu = { kind: 'phase', stage: this.stageState.stage, phase, boardPath };
      this.dispatchEvent(
        new CustomEvent('open-options-menu', {
          detail: { items, anchor: el },
          bubbles: true,
          composed: true,
        })
      );
      return;
    }

    if (action === 'card-menu') {
      if (!path) return;
      const card = this.findCard(path);
      if (!card) return;
      const isPinned = this.pinnedPaths.has(path);
      const items = [
        { id: 'edit-card', label: 'Edit document' },
        { id: 'toggle-pin', label: isPinned ? 'Unpin card' : 'Pin card open' },
        ...(!card.tracked
          ? [
              { id: 'set-title', label: 'Edit title…' },
              { id: 'set-tags', label: 'Edit tags…' },
              ...(card.diverged
                ? [
                    card.diverged === 'content'
                      ? {
                          id: 'resolve-rebase',
                          label: 'Update onto latest (keep my metadata)',
                          disabled: true,
                          title:
                            'Your draft edits the body — take latest, or keep your draft and check it in',
                        }
                      : { id: 'resolve-rebase', label: 'Update onto latest (keep my metadata)' },
                    { id: 'resolve-take-latest', label: 'Take latest (discard my changes)' },
                  ]
                : []),
              ...(this.stagesForMove().length > 0
                ? [{ id: 'move-to-stage', label: 'Move to stage…' }]
                : []),
              { id: 'move-file:pool', label: 'Move to Backlog' },
            ]
          : []),
      ];
      this.pendingMenu = { kind: 'card', path };
      this.dispatchEvent(
        new CustomEvent('open-options-menu', {
          detail: { items, anchor: el },
          bubbles: true,
          composed: true,
        })
      );
      return;
    }

    if (action !== 'select' || !path) return;
    if (target.closest('.card-detail') && this.selectedPath === path) return;
    this.selectedEmptyCell = null;
    this.selectedPath = this.selectedPath === path ? null : path;
    this.render();
  };

  // ---- 2D spreadsheet-style keyboard navigation ------------------------------

  private visibleGridRows(): { phase: number; cardsByCol: Map<string, SharedTaskCard[]> }[] {
    const cols = this.columnDefs();
    const bucketCards = (cards: readonly SharedTaskCard[]): Map<string, SharedTaskCard[]> => {
      const map = new Map<string, SharedTaskCard[]>(cols.map((col) => [col.id, []]));
      for (const card of cards) {
        if (!this.isVisible(card) || card.column === null) continue;
        map.get(card.column)?.push(card);
      }
      return map;
    };

    if (this.variant === 'stage' && this.stageState) {
      return this.visiblePhases(this.stageState)
        .filter((phase) => phase.cards.length > 0)
        .map((phase) => ({ phase: phase.phase, cardsByCol: bucketCards(phase.cards) }));
    }
    if (this.state) {
      return [{ phase: 0, cardsByCol: bucketCards(this.state.cards) }];
    }
    return [];
  }

  private locateGridPosition(
    rows: readonly { phase: number; cardsByCol: Map<string, SharedTaskCard[]> }[],
    cols: readonly { id: string; label: string }[]
  ): {
    rowIdx: number;
    colIdx: number;
    cardIdx: number;
    cellCards: SharedTaskCard[];
  } | null {
    if (this.selectedEmptyCell) {
      const rowIdx = rows.findIndex((r) => r.phase === this.selectedEmptyCell!.phase);
      const colIdx = cols.findIndex((c) => c.id === this.selectedEmptyCell!.columnId);
      if (rowIdx !== -1 && colIdx !== -1) {
        return { rowIdx, colIdx, cardIdx: -1, cellCards: [] };
      }
    }
    if (this.selectedPath) {
      for (let rowIdx = 0; rowIdx < rows.length; rowIdx++) {
        for (let colIdx = 0; colIdx < cols.length; colIdx++) {
          const cellCards = rows[rowIdx]!.cardsByCol.get(cols[colIdx]!.id) ?? [];
          const cardIdx = cellCards.findIndex((c) => c.path === this.selectedPath);
          if (cardIdx !== -1) {
            return { rowIdx, colIdx, cardIdx, cellCards };
          }
        }
      }
    }
    return null;
  }

  private scrollSelectedIntoView(): void {
    if (this.selectedPath !== null) {
      const cardEl = [...this.querySelectorAll<HTMLElement>('.board-card')].find(
        (el) => el.dataset.path === this.selectedPath
      );
      cardEl?.scrollIntoView?.({ block: 'nearest' });
    } else if (this.selectedEmptyCell !== null) {
      const { phase, columnId } = this.selectedEmptyCell;
      const cellEl = [...this.querySelectorAll<HTMLElement>('td.sheet-cell')].find(
        (el) => Number(el.dataset.phase) === phase && el.dataset.columnId === columnId
      );
      cellEl?.scrollIntoView?.({ block: 'nearest' });
    }
  }

  private selectGridCell(
    rows: readonly { phase: number; cardsByCol: Map<string, SharedTaskCard[]> }[],
    cols: readonly { id: string; label: string }[],
    rowIdx: number,
    colIdx: number,
    edge: 'first' | 'last'
  ): void {
    const row = rows[rowIdx];
    const col = cols[colIdx];
    if (!row || !col) return;
    const cards = row.cardsByCol.get(col.id) ?? [];
    if (cards.length === 0) {
      this.selectedPath = null;
      this.selectedEmptyCell = { phase: row.phase, columnId: col.id };
    } else {
      this.selectedEmptyCell = null;
      this.selectedPath = edge === 'last' ? cards[cards.length - 1]!.path : cards[0]!.path;
    }
    this.render();
    this.scrollSelectedIntoView();
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.isConnected || this.hidden || !this.hasState()) return;
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (isTypingInInput() || hasOpenModal()) return;

    if (e.key === 'Escape') {
      if (this.selectedPath !== null || this.selectedEmptyCell !== null) {
        e.preventDefault();
        this.selectedPath = null;
        this.selectedEmptyCell = null;
        this.render();
      }
      return;
    }

    if (e.key === 'Enter') {
      const active = deepActiveElement();
      if (active instanceof HTMLElement && active.closest('button, a, summary')) return;
      if (this.selectedPath !== null) {
        e.preventDefault();
        this.emitEditCard(this.selectedPath);
      }
      return;
    }

    if (
      e.key !== 'ArrowDown' &&
      e.key !== 'ArrowUp' &&
      e.key !== 'ArrowLeft' &&
      e.key !== 'ArrowRight'
    ) {
      return;
    }

    const rows = this.visibleGridRows();
    const cols = this.columnDefs();
    if (rows.length === 0 || cols.length === 0) return;

    e.preventDefault();
    const pos = this.locateGridPosition(rows, cols);
    if (!pos) {
      this.selectGridCell(rows, cols, 0, 0, 'first');
      return;
    }

    const { rowIdx, colIdx, cardIdx, cellCards } = pos;
    if (e.shiftKey && e.key === 'ArrowDown') {
      if (rowIdx + 1 < rows.length) this.selectGridCell(rows, cols, rowIdx + 1, colIdx, 'first');
      return;
    }
    if (e.shiftKey && e.key === 'ArrowUp') {
      if (rowIdx - 1 >= 0) this.selectGridCell(rows, cols, rowIdx - 1, colIdx, 'first');
      return;
    }
    if (e.key === 'ArrowDown') {
      if (cardIdx !== -1 && cardIdx + 1 < cellCards.length) {
        this.selectedEmptyCell = null;
        this.selectedPath = cellCards[cardIdx + 1]!.path;
        this.render();
        this.scrollSelectedIntoView();
      } else if (rowIdx + 1 < rows.length) {
        this.selectGridCell(rows, cols, rowIdx + 1, colIdx, 'first');
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      if (cardIdx > 0) {
        this.selectedEmptyCell = null;
        this.selectedPath = cellCards[cardIdx - 1]!.path;
        this.render();
        this.scrollSelectedIntoView();
      } else if (rowIdx - 1 >= 0) {
        this.selectGridCell(rows, cols, rowIdx - 1, colIdx, 'last');
      }
      return;
    }
    if (e.key === 'ArrowRight') {
      if (colIdx + 1 < cols.length) this.selectGridCell(rows, cols, rowIdx, colIdx + 1, 'first');
      return;
    }
    if (e.key === 'ArrowLeft') {
      if (colIdx - 1 >= 0) this.selectGridCell(rows, cols, rowIdx, colIdx - 1, 'first');
    }
  };

  /** Dispatch bubbling, composed `edit-card` (consumed by `<spl-tasks-app>` in Phase 3). */
  private emitEditCard(path: string): void {
    this.dispatchEvent(
      new CustomEvent(EDIT_CARD_EVENT, { detail: { path }, bubbles: true, composed: true })
    );
  }
}

defineElement('spl-task-board', TaskBoard);

declare global {
  interface HTMLElementTagNameMap {
    'spl-task-board': TaskBoard;
  }
}
