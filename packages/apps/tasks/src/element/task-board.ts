/// <reference lib="dom" />
import { createReadyGate, reportError, requestOp } from '@stillpointlab/common-format/app';
import { defineElement } from '@stillpointlab/common-format/elements';
import { html, render } from '@stillpointlab/common-format/html';
import { enablePointerDrag } from '@stillpointlab/common-format/pointer-drag';

import { checkinCountOf, checkinRequestOf, hasUncommittedChange } from '../checkinRequest.js';
import { emptyTagFilter, matchesTagFilter } from '../tagFilter.js';
import { taskKindById } from '../types.js';

import { boardStyles } from './board.styles';
import { BoardDialogs } from './dialogs.js';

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
import type { AppElement } from '@stillpointlab/common-format/app';
import type { SafeHtml } from '@stillpointlab/common-format/html';

// Max gap between two clicks on the same card to count as a double-click
// (open the good's editor). render() replaces the node, so native dblclick
// can't fire — same manual detection as folder-tree/repo-tree.
const DOUBLE_CLICK_MS = 400;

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
  private lastSelectPath: string | null = null;
  private lastSelectAt = 0;
  private pendingMenu: PendingMenu | null = null;
  private disposeDrag: (() => void) | null = null;
  /** Open read-only preview of a tracked file, if any (ADR-0023). */
  private trackedPreview: { path: string; content: string | null } | null = null;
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
    this.render();
    this.addEventListener('click', this.handleClick);
    this.addEventListener('options-menu-select', this.handleMenuSelect);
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
    this.removeEventListener('click', this.handleClick);
    this.removeEventListener('options-menu-select', this.handleMenuSelect);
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

  /** When true, suppresses the board's inline check-in summary (rendered in the shell top bar). */
  get hideCheckin(): boolean {
    return this.suppressCheckinBar || this.hasAttribute('hide-checkin');
  }

  set hideCheckin(hide: boolean) {
    this.suppressCheckinBar = Boolean(hide);
    if (this.isConnected && this.hasState()) this.render();
  }

  /**
   * Open the settings dialog on the loaded manifest (works on both Stage and
   * Board views). Returns false and reports when no state has loaded yet.
   */
  openSettings(): boolean {
    const snapshot = this.state
      ? {
          columns: this.state.columns,
          kinds: this.state.kinds,
          defaultColumn: this.state.defaultColumn,
          doneColumn: this.state.doneColumn,
        }
      : this.stageState
        ? {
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
      void this.offerReferenceFix(res.card.path);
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
    void this.offerReferenceFix(res.card.path);
  }

  private async offerReferenceFix(path: string): Promise<void> {
    const scan = await requestOp<TaskBoardOps, 'scan-references'>(this, {
      type: 'scan-references',
      path,
    });
    if (!scan.ok || scan.references.length === 0) return;
    const paths = scan.references;
    const shown = paths.slice(0, 5).join('\n');
    const suffix = paths.length > 5 ? `\n…and ${paths.length - 5} more` : '';
    if (
      !window.confirm(
        `${paths.length} file(s) link to the card's old location:\n${shown}${suffix}\n\nUpdate those links (local drafts until check-in)?`
      )
    ) {
      return;
    }
    const fix = await requestOp<TaskBoardOps, 'fix-references'>(this, {
      type: 'fix-references',
      path,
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

  private async openTrackedPreview(path: string): Promise<void> {
    this.trackedPreview = { path, content: null };
    this.render();
    const res = await requestOp<TaskBoardOps, 'read-file'>(this, { type: 'read-file', path });
    if (this.trackedPreview?.path !== path) return;
    if (!res.ok) {
      this.trackedPreview = null;
      this.render();
      reportError('Failed to load the tracked file', res);
      this.notify(res.message || 'Could not load that file.', 'error');
      return;
    }
    this.trackedPreview = { path, content: res.content };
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
    const selected = !card.tracked && this.selectedPath === card.path ? ' selected' : '';
    const classes = `board-card${card.tracked ? ' board-card--tracked' : ''}${selected}`;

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
    const menuButton = card.tracked
      ? html``
      : html`<button type="button" class="card-menu-btn" data-action="card-menu" data-path="${card.path}" aria-label="Card actions" aria-haspopup="true">⋯</button>`;

    return html`
      <li
        class="${classes}"
        data-kind="${card.kind}"
        data-kind-index="${kindIndex}"
        data-action="${card.tracked ? 'tracked-preview' : 'select'}"
        data-path="${card.path}"
        ${card.tracked ? html`data-tracked="1"` : html``}
        role="button"
        tabindex="0"
        title="${tooltip}"
      >
        <span class="card-badge card-badge--kind" title="${card.kind}">${this.kindBadgeOf(card.kind)}</span>
        <span class="card-title">${displayTitle}</span>
        <span class="card-status">
          ${dirtyBadge}${errorBadge}${warnBadge}${blockedBadge}${this.divergedBadge(card)}${this.metaPrBadge(card)}${completedBadge}${this.checkinChip(card)}${trackedBadge}
        </span>
        ${menuButton}
      </li>`;
  }

  private renderTrackedPreview(): SafeHtml {
    if (!this.trackedPreview) return html``;
    const { path, content } = this.trackedPreview;
    const body =
      content === null
        ? html`<p class="tracked-preview-loading">Loading…</p>`
        : html`<pre class="tracked-preview-content">${content}</pre>`;
    const editButton =
      content === null
        ? html``
        : html`<button type="button" class="tracked-preview-edit" data-action="tracked-edit" data-path="${path}">Edit in app</button>`;
    return html`
      <div class="tracked-preview-backdrop" data-action="close-preview">
        <section class="tracked-preview" role="dialog" aria-modal="true" aria-label="${path}">
          <header class="tracked-preview-header">
            <span class="tracked-preview-path" title="${path}">${path}</span>
            <span class="tracked-preview-note">Tracked from the repository — read only</span>
            ${editButton}
            <button type="button" class="tracked-preview-close" data-action="close-preview" aria-label="Close preview">×</button>
          </header>
          ${body}
        </section>
      </div>`;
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
    boardPath?: string
  ): SafeHtml {
    return html`
      <td
        class="board-column sheet-cell"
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
      </div>
      ${this.renderTrackedPreview()}`);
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

    const newButtons = state.kinds
      .filter((kind) => kind.creatable)
      .map(
        (kind) =>
          html`<button type="button" class="board-new-card" data-action="new-card" data-kind="${kind.id}" data-kind-dir="${kind.dir}" data-kind-templated="${kind.template !== undefined ? '1' : ''}">+ New ${kind.id}</button>`
      );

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
              <tr class="phase-cards-row">
                ${state.columns.map((col) =>
                  this.renderColumnCell(
                    col.id,
                    visible.filter((card) => card.column === col.id)
                  )
                )}
              </tr>
            </tbody>
          </table>
        </div>
        ${attention}
      </div>
      ${this.renderTrackedPreview()}`);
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
      if (mode === 'take-latest' && !window.confirm('Discard your local changes to this card?')) {
        return;
      }
      void (async () => {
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
    if (itemId.startsWith('phase-new:')) {
      const kindId = itemId.slice('phase-new:'.length);
      const kind = this.kindDefs().find((k) => k.id === kindId && k.creatable);
      if (!kind) return;
      this.dialogs().openNewCard({
        boardPath: pending.boardPath,
        kind: kind.id,
        kindDir: kind.dir,
        templated: kind.template !== undefined,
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

  private handleClick = (e: Event): void => {
    const el = (e.target as HTMLElement).closest('[data-action]') as HTMLElement | null;
    if (!el || !this.hasState()) return;
    const path = el.dataset.path ?? null;

    if (el.dataset.action === 'tracked-preview') {
      void this.openTrackedPreview(el.dataset.path ?? '');
      return;
    }

    if (el.dataset.action === 'tracked-edit') {
      if (path) this.openCard(path);
      return;
    }

    if (el.dataset.action === 'close-preview') {
      if (el.classList.contains('tracked-preview-backdrop') && e.target !== el) return;
      this.trackedPreview = null;
      this.render();
      return;
    }

    if (el.dataset.action === 'new-card') {
      if (!this.state) return;
      const kind = el.dataset.kind;
      if (!kind) return;
      this.dialogs().openNewCard({
        boardPath: this.state.board.path,
        kind,
        kindDir: el.dataset.kindDir ?? `${kind}s`,
        templated: el.dataset.kindTemplated === '1',
      });
      return;
    }

    if (el.dataset.action === 'checkin') {
      const request = this.checkinRequest();
      if (!request) return;
      this.dispatchEvent(
        new CustomEvent('checkin-request', { detail: request, bubbles: true, composed: true })
      );
      return;
    }

    if (el.dataset.action === 'phase-menu') {
      if (!this.stageState) return;
      const phase = Number(el.dataset.phase ?? '0');
      const boardPath = el.dataset.boardPath ?? '';
      if (!phase || !boardPath) return;
      const isCurrent = this.isCurrentPhase(this.stageState.stage, phase);
      const hasPointer = Boolean(this.navInfo?.currentPointer);
      const items = [
        ...this.kindDefs()
          .filter((kind) => kind.creatable)
          .map((kind) => ({ id: `phase-new:${kind.id}`, label: `+ New ${kind.id}` })),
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

    if (el.dataset.action === 'card-menu') {
      if (!path) return;
      const card = this.findCard(path);
      if (!card) return;
      const items = [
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

    if (el.dataset.action !== 'select' || !path) return;
    const now = Date.now();
    if (path === this.lastSelectPath && now - this.lastSelectAt < DOUBLE_CLICK_MS) {
      this.openCard(path);
      return;
    }
    this.lastSelectPath = path;
    this.lastSelectAt = now;
    this.selectedPath = path;
    this.render();
  };

  /** Ask the host to open a card's editor (it links a tracked file first). */
  private openCard(path: string): void {
    this.dispatchEvent(
      new CustomEvent('open-card', { detail: { path }, bubbles: true, composed: true })
    );
  }
}

defineElement('spl-task-board', TaskBoard);

declare global {
  interface HTMLElementTagNameMap {
    'spl-task-board': TaskBoard;
  }
}
