/// <reference lib="dom" />
/**
 * `<spl-tasks-backlog>`: the `/backlog` page body displaying `unassigned/` in
 * priority order (`unassigned/order.yaml`) with drag and `↑`/`↓` reordering,
 * `+ New seed`, compact 1-line cards matching `<spl-task-board>`, the shared
 * `"Move to stage…"` modal, read-only tracked previews, and check-in support.
 *
 * Light DOM, rendered exclusively via `html` / `render` from
 * `@stillpointlab/common-format/html` and styled with `--spl-*` tokens.
 */
import { createReadyGate, reportError, requestOp } from '@stillpointlab/common-format/app';
import { defineElement } from '@stillpointlab/common-format/elements';
import { html, render } from '@stillpointlab/common-format/html';
import { enablePointerDrag } from '@stillpointlab/common-format/pointer-drag';

import { checkinCountOf, checkinRequestOf, hasUncommittedChange } from '../checkinRequest.js';
import { emptyTagFilter, isTagFilterEmpty, matchesTagFilter } from '../tagFilter.js';
import { taskKindById } from '../types.js';

import { backlogStyles } from './backlog.styles';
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
import type { TaskBoardOps } from '../elementOps.js';
import type { TagFilterGroup } from '../tagFilter.js';
import type { SharedTaskBacklogState, SharedTaskCard, SharedTaskKindDescriptor } from '../types.js';
import type { RelatedCardHref } from './card-expansion.js';
import type { BoardNavContext } from './task-board.js';
import type { AppElement } from '@stillpointlab/common-format/app';
import type { SafeHtml } from '@stillpointlab/common-format/html';

const FILTERED_REORDER_TOOLTIP = 'Clear tag filter to reorder backlog';

/** Raised (bubbling, composed) whenever backlog visible counts, total count, or dirty count change. */
export const BACKLOG_SUMMARY_EVENT = 'backlog-summary';

/** Live counts and metadata derived from the backlog state and active tag filter. */
export interface TaskBacklogSummary {
  visibleCount: number;
  totalCount: number;
  changedCount: number;
  availableTags: string[];
  checkinRequest: TaskBoardCheckinRequest | null;
}

export class TasksBacklog extends HTMLElement implements AppElement<SharedTaskBacklogState> {
  private state: SharedTaskBacklogState | null = null;
  private activeTagFilter: TagFilterGroup = emptyTagFilter();
  private navInfo: BoardNavContext | null = null;
  private suppressCheckinBar = false;

  private readonly ready = createReadyGate(this);
  private styleElement: HTMLStyleElement | null = null;
  private listMutationInFlight = false;

  private selectedPath: string | null = null;
  private _openCardPath: string | null = null;
  private pinnedPaths = new Set<string>();
  /** Cards (by path) whose related list is open. */
  private openRelated = new Set<string>();
  private relatedHref: RelatedCardHref | null = null;
  private pinnedHeights: Record<string, number> = {};
  private loadedCardContents = new Map<string, string>();
  private requestedContentPaths = new Set<string>();
  private pendingMenuPath: string | null = null;
  private disposeDrag: (() => void) | null = null;
  private boardDialogs: BoardDialogs | null = null;
  private checkinInFlightPaths = new Set<string>();

  whenReady(): Promise<void> {
    return this.ready.whenReady();
  }

  connectedCallback(): void {
    this.suppressCheckinBar = this.suppressCheckinBar || this.hasAttribute('hide-checkin');
    this.hydratePins();
    this.render();
    this.addEventListener('pointerdown', this.handleResizePointerDown, true);
    this.addEventListener('click', this.handleClick);
    this.addEventListener('dblclick', this.handleDblClick);
    this.addEventListener('options-menu-select', this.handleMenuSelect);
    document.addEventListener('keydown', this.handleKeyDown);
    this.disposeDrag = enablePointerDrag(this, {
      itemSelector: '.backlog-row',
      targetSelector: '.backlog-row, .backlog-list',
      canDrag: () => isTagFilterEmpty(this.activeTagFilter),
      canDrop: (item, target) => isTagFilterEmpty(this.activeTagFilter) && target !== item,
      dropPosition: (_item, target, point) => {
        if (!target.classList.contains('backlog-row')) return null;
        const rect = target.getBoundingClientRect();
        if (rect.height <= 0) return 'before';
        return point.y >= rect.top + rect.height / 2 ? 'after' : 'before';
      },
      onDrop: (item, target, position) => {
        if (!this.state || !isTagFilterEmpty(this.activeTagFilter)) return;
        const path = item.getAttribute('data-path');
        if (path === null) return;
        if (target.classList.contains('backlog-row')) {
          const targetPath = target.getAttribute('data-path');
          if (targetPath === null || targetPath === path) return;
          if (position === 'after') {
            const cards = this.poolCards();
            const targetIndex = cards.findIndex((c) => c.path === targetPath);
            const nextPath = targetIndex >= 0 ? (cards[targetIndex + 1]?.path ?? null) : null;
            void this.reorderPool(path, nextPath);
          } else {
            void this.reorderPool(path, targetPath);
          }
          return;
        }
        if (target.classList.contains('backlog-list')) {
          void this.reorderPool(path, null);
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

  /** The current backlog state. */
  get backlogState(): SharedTaskBacklogState | null {
    return this.state;
  }

  /** Active boolean tag filter AST (defaults to `emptyTagFilter()`). */
  get tagFilter(): TagFilterGroup {
    return this.activeTagFilter;
  }

  set tagFilter(ast: TagFilterGroup) {
    this.activeTagFilter = ast ?? emptyTagFilter();
    if (this.isConnected && this.state) this.render();
  }

  /** Navigation context for "Move to stage…" and Settings fallback. */
  get navContext(): BoardNavContext | null {
    return this.navInfo;
  }

  set navContext(context: BoardNavContext | null) {
    this.navInfo = context;
    if (this.isConnected && this.state) this.render();
  }

  /** Where a related card's link goes; without it a related card is its title alone. */
  get cardHref(): RelatedCardHref | null {
    return this.relatedHref;
  }

  set cardHref(href: RelatedCardHref | null) {
    this.relatedHref = href;
    if (this.isConnected && this.state) this.render();
  }

  /** When true, suppresses the inline check-in summary (rendered in the shell top bar). */
  get hideCheckin(): boolean {
    return this.suppressCheckinBar || this.hasAttribute('hide-checkin');
  }

  set hideCheckin(hide: boolean) {
    this.suppressCheckinBar = Boolean(hide);
    if (this.isConnected && this.state) this.render();
  }

  setState(state: SharedTaskBacklogState): void {
    this.notifyReplacedCheckinPr(this.state?.pool.cards ?? null, state.pool.cards);
    this.state = state;
    this.render();
  }

  /** Unpin every pinned card and clear stored custom heights for this backlog's storage key. */
  unpinAll(): void {
    const hadPins = this.pinnedPaths.size > 0 || Object.keys(this.pinnedHeights).length > 0;
    this.pinnedPaths.clear();
    this.pinnedHeights = {};
    this.requestedContentPaths.clear();
    clearPinnedState(this.storageKey());
    if (hadPins && this.isConnected && this.state) this.render();
  }

  /** The card currently open in the shell's editor pane (highlighted with `.is-open-doc`). */
  get openCardPath(): string | null {
    return this._openCardPath;
  }

  set openCardPath(path: string | null) {
    if (this._openCardPath === path) return;
    this._openCardPath = path;
    if (this.isConnected && this.state) this.render();
  }

  /** Select (and expand) a backlog card by path, or clear selection with `null`. */
  selectCard(path: string | null): void {
    if (this.selectedPath === path) return;
    this.selectedPath = path;
    if (this.isConnected && this.state) {
      this.render();
      if (path !== null) this.scrollSelectedIntoView();
    }
  }

  /** Supply lazy-loaded full Markdown content for a pinned custom-height card. */
  setCardContent(path: string, content: string): void {
    this.loadedCardContents.set(path, content);
    if (this.isConnected && this.state && this.pinnedPaths.has(path)) this.render();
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

  /** Open the settings dialog on the backlog's manifest snapshot. */
  openSettings(): boolean {
    if (!this.state) {
      reportError('Board settings opened without a manifest snapshot');
      return false;
    }
    const columns = this.state.columns;
    const doneColumn =
      this.state.doneColumn ??
      this.navInfo?.doneColumn ??
      columns[columns.length - 1]?.id ??
      this.state.defaultColumn;
    this.dialogs().openSettings({
      label: this.state.label,
      columns,
      kinds: this.state.kinds,
      defaultColumn: this.state.defaultColumn,
      doneColumn,
    });
    return true;
  }

  markCheckinInFlight(paths: string[]): void {
    this.checkinInFlightPaths = new Set(paths);
    this.render();
  }

  clearCheckinInFlight(): void {
    if (this.checkinInFlightPaths.size === 0) return;
    this.checkinInFlightPaths.clear();
    this.render();
  }

  /** Live counts and metadata for the merged header and top bar. */
  getSummary(): TaskBacklogSummary {
    const cards = this.poolCards();
    const visible = cards.filter((card) => this.isVisible(card));
    const request = this.checkinRequest();
    return {
      visibleCount: visible.length,
      totalCount: cards.length,
      changedCount: request ? checkinCountOf(request) : 0,
      availableTags: this.availableTags(),
      checkinRequest: request,
    };
  }

  private dialogs(): BoardDialogs {
    this.boardDialogs ??= new BoardDialogs(this, (message, type) => this.notify(message, type));
    return this.boardDialogs;
  }

  private paint(content: SafeHtml): void {
    const keep = this.dialogs().container;
    for (const node of [...this.childNodes]) {
      if (node !== keep && node !== this.styleElement) node.remove();
    }
    if (!this.styleElement) {
      this.styleElement = document.createElement('style');
      this.styleElement.textContent = backlogStyles;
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

  private poolCards(): SharedTaskCard[] {
    return Array.isArray(this.state?.pool?.cards) ? this.state.pool.cards : [];
  }

  private kindDefs(): SharedTaskKindDescriptor[] {
    return Array.isArray(this.state?.kinds) ? this.state.kinds : [];
  }

  private kindIndexOf(kind: string): number {
    return this.kindDefs().findIndex((k) => k.id === kind);
  }

  private kindBadgeOf(kind: string): string {
    return taskKindById(this.kindDefs(), kind)?.badge ?? kind.slice(0, 1);
  }

  private kindLabelOf(kind: string): string {
    return (
      taskKindById(this.kindDefs(), kind)?.label ?? kind.charAt(0).toUpperCase() + kind.slice(1)
    );
  }

  private availableTags(): string[] {
    const registry = Array.isArray(this.state?.tags) ? this.state.tags : [];
    const seen = new Set(registry.map((tag) => tag.toLowerCase()));
    const extra: string[] = [];
    for (const card of this.poolCards()) {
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

  private isVisible(card: SharedTaskCard): boolean {
    return matchesTagFilter(this.activeTagFilter, card.tags);
  }

  private checkinRequest(): TaskBoardCheckinRequest | null {
    return this.state ? checkinRequestOf(this.state, 'pool') : null;
  }

  private findCard(path: string): SharedTaskCard | null {
    return this.poolCards().find((c) => c.path === path) ?? null;
  }

  // ---- Mutations -------------------------------------------------------------

  private async reorderPool(movingPath: string, beforePath: string | null): Promise<void> {
    if (!isTagFilterEmpty(this.activeTagFilter)) return;
    if (this.listMutationInFlight) {
      this.notify('Another move is still in flight — one at a time.', 'info');
      return;
    }
    this.listMutationInFlight = true;
    try {
      await this.reorderPoolLatched(movingPath, beforePath);
    } finally {
      this.listMutationInFlight = false;
    }
  }

  private async reorderPoolLatched(movingPath: string, beforePath: string | null): Promise<void> {
    const state = this.state;
    if (!state) return;
    const pool = state.pool;
    const cards = pool.cards;
    const moving = cards.find((c) => c.path === movingPath);
    if (!moving || moving.path === beforePath) return;
    const rest = cards.filter((c) => c.path !== movingPath);
    let index = beforePath === null ? rest.length : rest.findIndex((c) => c.path === beforePath);
    if (index < 0) index = rest.length;
    const next = [...rest.slice(0, index), moving, ...rest.slice(index)];
    if (next.map((c) => c.path).join(',') === cards.map((c) => c.path).join(',')) return;

    const previous = cards;
    pool.cards = next;
    pool.order = { changed: true };
    this.render();

    const res = await requestOp<TaskBoardOps, 'reorder-pool'>(this, {
      type: 'reorder-pool',
      paths: next.map((c) => c.path),
    });
    if (!this.state || this.state.pool !== pool) return;
    if (!res.ok) {
      pool.cards = previous;
      this.render();
      reportError('Failed to reorder the backlog', res);
      this.notify(res.message || 'Could not reorder the backlog.', 'error');
      return;
    }
    this.state.pool = res.pool;
    this.render();
  }

  private async promoteCard(
    path: string,
    target: { boardPath: string; column: string }
  ): Promise<void> {
    if (this.listMutationInFlight) {
      this.notify('Another move is still in flight — one at a time.', 'info');
      return;
    }
    this.listMutationInFlight = true;
    try {
      await this.promoteCardLatched(path, target);
    } finally {
      this.listMutationInFlight = false;
    }
  }

  private async promoteCardLatched(
    path: string,
    target: { boardPath: string; column: string }
  ): Promise<void> {
    if (!this.state) return;
    const pool = this.state.pool;
    const previous = [...pool.cards];
    pool.cards = pool.cards.filter((c) => c.path !== path);
    this.render();

    const res = await requestOp<TaskBoardOps, 'move-file'>(this, {
      type: 'move-file',
      path,
      target,
    });
    if (!this.state) return;
    if (!res.ok) {
      if (this.state.pool === pool) {
        pool.cards = previous;
        this.render();
      }
      reportError('Failed to move the card', res);
      const message =
        res.code === 'DRAFT_SAVE_IN_PROGRESS'
          ? 'That file is being edited right now — try again in a moment.'
          : res.message || 'Could not move the card.';
      this.notify(message, 'error');
      return;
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
      new CustomEvent<TaskBacklogSummary>(BACKLOG_SUMMARY_EVENT, {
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

  private renderRow(
    card: SharedTaskCard,
    rank: number,
    total: number,
    filtered: boolean
  ): SafeHtml {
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
    const classes = `backlog-row${card.tracked ? ' backlog-row--tracked' : ''}${isSelected ? ' selected' : ''}${isPinned ? ' is-pinned' : ''}${isExpanded ? ' is-expanded' : ''}${isOpenDoc ? ' is-open-doc' : ''}${filtered ? ' backlog-row--filtered' : ''}`;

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

    const upDisabled = filtered || rank === 1;
    const downDisabled = filtered || rank === total;
    const upTitle = filtered ? FILTERED_REORDER_TOOLTIP : 'Move up';
    const downTitle = filtered ? FILTERED_REORDER_TOOLTIP : 'Move down';

    const expandedButtons = isExpanded
      ? renderExpandedHeaderButtons({ path: card.path, displayTitle, isPinned })
      : html``;
    const menuButton = html`<button type="button" class="backlog-action-btn card-menu-btn" data-action="card-menu" data-path="${card.path}" aria-label="Card actions" aria-haspopup="true">⋯</button>`;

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
          <span class="backlog-rank" aria-label="Priority ${rank}">${rank}</span>
          <span class="card-badge card-badge--kind" title="${card.kind}">${this.kindBadgeOf(card.kind)}</span>
          <span class="card-title">${displayTitle}</span>
          <span class="card-status">
            ${dirtyBadge}${errorBadge}${warnBadge}${blockedBadge}${this.divergedBadge(card)}${this.metaPrBadge(card)}${completedBadge}${this.checkinChip(card)}${trackedBadge}
          </span>
          <span class="backlog-row-actions">
            <button
              type="button"
              class="backlog-action-btn"
              data-action="move-up"
              data-path="${card.path}"
              aria-label="Move up"
              title="${upTitle}"
              ${upDisabled ? html`disabled` : html``}
            >↑</button>
            <button
              type="button"
              class="backlog-action-btn"
              data-action="move-down"
              data-path="${card.path}"
              aria-label="Move down"
              title="${downTitle}"
              ${downDisabled ? html`disabled` : html``}
            >↓</button>
            ${expandedButtons}
            ${menuButton}
          </span>
        </div>
        ${detailHtml}
        ${resizeHandleHtml}
      </li>`;
  }

  private render(): void {
    if (!this.state) {
      this.paint(html`<div class="backlog-empty">Could not load the backlog.</div>`);
      return;
    }

    const cards = this.poolCards();
    const filtered = !isTagFilterEmpty(this.activeTagFilter);
    const ranked = cards
      .map((card, index) => ({ card, rank: index + 1 }))
      .filter(({ card }) => this.isVisible(card));

    // The new task window; where every kind has a template, the first of them.
    const { written, templated } = creatableKinds(this.kindDefs());
    const fromTemplate = templated[0];
    const newButton =
      written.length > 0
        ? html`<button type="button" class="backlog-new-card" data-action="new-task">${newTaskLabel(written)}</button>`
        : fromTemplate
          ? html`<button
              type="button"
              class="backlog-new-card"
              data-action="new-card"
              data-kind="${fromTemplate.id}"
              data-kind-dir="${fromTemplate.dir}"
            >+ New ${fromTemplate.id}</button>`
          : html``;

    const request = this.checkinRequest();
    const changed = request ? checkinCountOf(request) : 0;
    const checkinControls =
      !this.hideCheckin && changed > 0
        ? html`
            <span class="backlog-dirty-summary">${changed} uncommitted change${changed === 1 ? '' : 's'}</span>
            <button type="button" class="board-checkin" data-action="checkin">Check in</button>`
        : html``;

    const orderWarning =
      typeof this.state.pool.orderWarning === 'string' && this.state.pool.orderWarning !== ''
        ? html`<p class="backlog-order-warning" role="status">⚠ ${this.state.pool.orderWarning}</p>`
        : html``;

    const listBody =
      cards.length === 0
        ? html`<div class="backlog-empty-state">No unassigned items yet.</div>`
        : ranked.length === 0
          ? html`<div class="backlog-empty-state">No backlog items match the current tag filter.</div>`
          : html`<ul class="backlog-list">${ranked.map(({ card, rank }) =>
              this.renderRow(card, rank, cards.length, filtered)
            )}</ul>`;

    this.paint(html`
      <section class="tasks-backlog">
        <header class="backlog-header">
          <div class="backlog-header-title">
            <strong>Backlog</strong>
          </div>
          <div class="backlog-header-actions">
            ${checkinControls}
            ${newButton}
          </div>
        </header>
        ${orderWarning}
        ${listBody}
      </section>`);

    this.ready.settle();
    this.emitSummary();
  }

  // ---- Events & menus --------------------------------------------------------

  private handleMenuSelect = (e: Event): void => {
    const path = this.pendingMenuPath;
    this.pendingMenuPath = null;
    if (!path || !this.state) return;
    const { itemId } = (e as CustomEvent).detail as { itemId: string };
    const card = this.findCard(path);
    if (!card) return;

    if (itemId === 'edit-card') {
      this.emitEditCard(path);
      return;
    }
    if (itemId === 'toggle-pin') {
      this.togglePin(path);
      return;
    }
    if (itemId === 'set-title') {
      this.dialogs().openTitle(path, card.frontmatterTitle ?? this.baseName(card.path));
      return;
    }
    if (itemId === 'set-tags') {
      this.dialogs().openTags(path, card.tags ?? [], this.state.tags);
      return;
    }
    if (itemId === 'move-to-stage') {
      this.dialogs().openMoveToStage({
        path,
        cardTitle: card.frontmatterTitle ?? this.baseName(card.path),
        stages: this.navInfo?.stages ?? [],
        columns: this.state.columns,
        currentPointer: this.navInfo?.currentPointer ?? null,
        defaultColumn: this.state.defaultColumn,
        onConfirm: (target) => void this.promoteCard(path, target),
      });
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
        if (this.state) {
          const index = this.state.pool.cards.findIndex((c) => c.path === path);
          if (index >= 0) this.state.pool.cards[index] = res.card;
          this.render();
        }
        this.notify(
          mode === 'take-latest' ? 'Draft discarded — showing latest.' : 'Rebased onto latest.',
          'success'
        );
      })();
    }
  };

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
    if (!(target instanceof HTMLElement) || !this.state) return;
    if (target.closest('.pin-resize-handle') || target.closest('a')) return;
    if (noteRelatedToggle(target, this.openRelated)) return;

    const el = target.closest<HTMLElement>('[data-action]');
    if (!el || !this.contains(el)) return;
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
      this.dialogs().openNewTask({
        boardPath: this.state.pool.path,
        kinds: creatableKinds(this.kindDefs()).written,
      });
      return;
    }

    if (action === 'new-card') {
      const kind = el.dataset.kind;
      if (!kind) return;
      this.dialogs().openNewCard({
        boardPath: this.state.pool.path,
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

    if (action === 'move-up' || action === 'move-down') {
      if (!path || !isTagFilterEmpty(this.activeTagFilter)) return;
      const cards = this.poolCards();
      const index = cards.findIndex((c) => c.path === path);
      if (index < 0) return;
      if (action === 'move-up' && index > 0) {
        void this.reorderPool(cards[index]!.path, cards[index - 1]!.path);
      } else if (action === 'move-down' && index < cards.length - 1) {
        void this.reorderPool(cards[index]!.path, cards[index + 2]?.path ?? null);
      }
      return;
    }

    if (action === 'card-menu') {
      if (!path) return;
      const card = this.findCard(path);
      if (!card) return;
      const isPinned = this.pinnedPaths.has(path);
      const hasStages = (this.navInfo?.stages ?? []).some((stage) => stage.phases.length > 0);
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
              ...(hasStages ? [{ id: 'move-to-stage', label: 'Move to stage…' }] : []),
            ]
          : []),
      ];
      this.pendingMenuPath = path;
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
    this.selectedPath = this.selectedPath === path ? null : path;
    this.render();
  };

  private scrollSelectedIntoView(): void {
    if (this.selectedPath === null) return;
    const row = [...this.querySelectorAll<HTMLElement>('.backlog-row')].find(
      (el) => el.dataset.path === this.selectedPath
    );
    row?.scrollIntoView?.({ block: 'nearest' });
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.isConnected || this.hidden || !this.state) return;
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (isTypingInInput() || hasOpenModal()) return;

    if (e.key === 'Escape') {
      if (this.selectedPath !== null) {
        e.preventDefault();
        this.selectedPath = null;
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

    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const visible = this.poolCards().filter((card) => this.isVisible(card));
    if (visible.length === 0) return;

    e.preventDefault();
    const index = visible.findIndex((card) => card.path === this.selectedPath);
    if (index === -1) {
      this.selectedPath = visible[0]!.path;
    } else {
      const nextIndex =
        e.key === 'ArrowDown' ? Math.min(visible.length - 1, index + 1) : Math.max(0, index - 1);
      this.selectedPath = visible[nextIndex]!.path;
    }
    this.render();
    this.scrollSelectedIntoView();
  };

  private emitEditCard(path: string): void {
    this.dispatchEvent(
      new CustomEvent(EDIT_CARD_EVENT, { detail: { path }, bubbles: true, composed: true })
    );
  }
}

defineElement('spl-tasks-backlog', TasksBacklog);

declare global {
  interface HTMLElementTagNameMap {
    'spl-tasks-backlog': TasksBacklog;
  }
}
