/// <reference lib="dom" />
/**
 * `<spl-tasks-filter>`: collapsible unified filter panel housing optional Phase
 * filter pills (on Stage views) alongside the infix boolean tag filter synced
 * bidirectionally with a recursive visual group builder.
 *
 * Includes live infix tag/operator autocomplete, non-blocking unknown-tag
 * feedback with typo suggestions, and a bounded searchable tag combobox in the
 * visual builder so large tag pools stay fast and scannable.
 *
 * Light DOM, rendered exclusively via `html` / `render` from
 * `@stillpointlab/common-format/html` and styled with `--spl-*` design tokens.
 */
import { defineElement } from '@stillpointlab/common-format/elements';
import { html, render } from '@stillpointlab/common-format/html';

import {
  emptyTagFilter,
  findUnknownTags,
  isTagFilterEmpty,
  parseTagFilter,
  serializeTagFilter,
  suggestClosestTag,
  UNTAGGED_TAG,
} from '../tagFilter.js';

import { tagFilterStyles } from './tag-filter.styles';

import type { TagFilterGroup, TagFilterNode } from '../tagFilter.js';
import type { SafeHtml } from '@stillpointlab/common-format/html';

/** Event raised (bubbling, composed) whenever the user changes the active tag filter. */
export const FILTER_CHANGE_EVENT = 'filter-change';

/** Event raised (bubbling, composed) whenever the user changes the selected phase filter. */
export const PHASE_FILTER_CHANGE_EVENT = 'phase-filter-change';

/** Detail carried by `filter-change`. */
export interface TasksFilterChangeDetail {
  ast: TagFilterGroup;
  expression: string;
}

/** Phase option rendered in the unified Filter drawer on Stage views. */
export interface TasksFilterPhaseOption {
  phase: number;
  label: string;
  count: number;
  isCurrent?: boolean;
}

/** Detail carried by `phase-filter-change`. */
export interface TasksPhaseFilterChangeDetail {
  phase: number | null;
}

interface AutocompleteItem {
  kind: 'tag' | 'op';
  label: string;
  insertText: string;
  meta: string;
}

const MAX_AUTOCOMPLETE_ITEMS = 12;

let nextInstanceId = 1;

function cloneNode(node: TagFilterNode): TagFilterNode {
  if (node.type === 'tag') {
    return { type: 'tag', tag: node.tag, not: Boolean(node.not) };
  }
  return cloneGroup(node);
}

function cloneGroup(group: TagFilterGroup): TagFilterGroup {
  return {
    type: 'group',
    op: group.op === 'OR' ? 'OR' : 'AND',
    not: Boolean(group.not),
    children: group.children.map(cloneNode),
  };
}

function parsePath(raw: string | undefined): number[] | null {
  if (raw === undefined || raw === '') return [];
  const parts = raw.split('.');
  const indices: number[] = [];
  for (const part of parts) {
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0) return null;
    indices.push(n);
  }
  return indices;
}

function nodeAtPath(root: TagFilterGroup, path: readonly number[]): TagFilterNode | null {
  let current: TagFilterNode = root;
  for (const index of path) {
    if (current.type !== 'group') return null;
    const child: TagFilterNode | undefined = current.children[index];
    if (!child) return null;
    current = child;
  }
  return current;
}

function groupAtPath(root: TagFilterGroup, path: readonly number[]): TagFilterGroup | null {
  const node = nodeAtPath(root, path);
  return node?.type === 'group' ? node : null;
}

function replaceTagInAst(node: TagFilterNode, fromTag: string, toTag: string): boolean {
  if (node.type === 'tag') {
    if (node.tag.trim().toLowerCase() === fromTag) {
      node.tag = toTag;
      return true;
    }
    return false;
  }
  let changed = false;
  for (const child of node.children) {
    if (replaceTagInAst(child, fromTag, toTag)) changed = true;
  }
  return changed;
}

function tokenAtCaret(
  value: string,
  caret: number
): { start: number; end: number; word: string; afterTag: boolean } {
  const clamped = Math.max(0, Math.min(caret, value.length));
  let start = clamped;
  while (start > 0 && !/[\s(),]/.test(value[start - 1]!)) start--;
  let end = clamped;
  while (end < value.length && !/[\s(),]/.test(value[end]!)) end++;
  const word = value.slice(start, end);
  const before = value.slice(0, start).trimEnd();
  const prevWord =
    before
      .split(/[\s(),]+/)
      .pop()
      ?.toUpperCase() ?? '';
  const afterTag =
    before.length > 0 &&
    !before.endsWith('(') &&
    prevWord !== 'AND' &&
    prevWord !== 'OR' &&
    prevWord !== 'NOT';
  return { start, end, word, afterTag };
}

export class TasksFilter extends HTMLElement {
  private readonly panelId = `spl-tasks-filter-panel-${nextInstanceId++}`;
  private styleElement: HTMLStyleElement | null = null;
  private availableTagList: string[] = [];
  private tagCountMap: Readonly<Record<string, number>> = {};
  private phaseList: TasksFilterPhaseOption[] = [];
  private activePhase: number | null = null;
  private ast: TagFilterGroup = emptyTagFilter();
  private expanded = false;
  private draftText = '';
  private errorMessage: string | null = null;

  // Infix autocomplete state.
  private acOpen = false;
  private acItems: AutocompleteItem[] = [];
  private acIndex = 0;
  private acNavigated = false;

  // Builder searchable tag combobox state.
  private openComboPath: string | null = null;
  private comboQuery = '';
  private comboIndex = 0;

  /** Available tags (registry + in-use tags); `UNTAGGED_TAG` is always appended as an option. */
  get tags(): readonly string[] {
    return [...this.availableTagList];
  }

  set tags(next: readonly string[]) {
    const seen = new Set<string>();
    const normalized: string[] = [];
    for (const raw of next ?? []) {
      const trimmed = raw.trim().toLowerCase();
      if (trimmed === '' || trimmed === 'untagged' || trimmed === UNTAGGED_TAG) continue;
      if (seen.has(trimmed)) continue;
      seen.add(trimmed);
      normalized.push(trimmed);
    }
    this.availableTagList = normalized;
    if (this.isConnected) this.paint();
  }

  /** Optional per-tag card counts (keyed by lowercase tag or `UNTAGGED_TAG`). */
  get tagCounts(): Readonly<Record<string, number>> {
    return { ...this.tagCountMap };
  }

  set tagCounts(next: Readonly<Record<string, number>>) {
    const normalized: Record<string, number> = {};
    for (const [key, count] of Object.entries(next ?? {})) {
      const k = key.trim().toLowerCase();
      if (k !== '' && Number.isFinite(count)) {
        normalized[k === 'untagged' ? UNTAGGED_TAG : k] = count;
      }
    }
    this.tagCountMap = normalized;
    if (this.isConnected && this.expanded) this.paint();
  }

  /** Optional stage phases shown inside the unified Filter drawer. */
  get phases(): readonly TasksFilterPhaseOption[] {
    return this.phaseList.map((p) => ({ ...p }));
  }

  set phases(next: readonly TasksFilterPhaseOption[]) {
    this.phaseList = (next ?? []).map((p) => ({ ...p }));
    if (this.isConnected) this.paint();
  }

  /** Selected phase filter (`null` = all phases). */
  get selectedPhase(): number | null {
    return this.activePhase;
  }

  set selectedPhase(next: number | null) {
    const normalized = typeof next === 'number' && Number.isFinite(next) ? next : null;
    if (this.activePhase === normalized) return;
    this.activePhase = normalized;
    if (this.isConnected) this.paint();
  }

  /** Active filter AST (root group). Defaults to `emptyTagFilter()`. */
  get value(): TagFilterGroup {
    return cloneGroup(this.ast);
  }

  set value(next: TagFilterGroup) {
    this.ast = next ? cloneGroup(next) : emptyTagFilter();
    this.draftText = serializeTagFilter(this.ast);
    this.errorMessage = null;
    if (this.isConnected) this.paint();
  }

  /** Whether the filter drawer is currently expanded. */
  get open(): boolean {
    return this.expanded;
  }

  set open(next: boolean) {
    const flag = Boolean(next);
    if (this.expanded === flag) return;
    this.expanded = flag;
    if (!flag) {
      this.acOpen = false;
      this.openComboPath = null;
      this.comboQuery = '';
    }
    if (this.isConnected) this.paint();
  }

  connectedCallback(): void {
    this.addEventListener('click', this.handleClick);
    this.addEventListener('mousedown', this.handleMousedown);
    this.addEventListener('change', this.handleChange);
    this.addEventListener('input', this.handleInput);
    this.addEventListener('focusin', this.handleFocusIn);
    this.addEventListener('keydown', this.handleKeydown);
    document.addEventListener('click', this.handleDocumentClick);
    this.paint();
  }

  disconnectedCallback(): void {
    this.removeEventListener('click', this.handleClick);
    this.removeEventListener('mousedown', this.handleMousedown);
    this.removeEventListener('change', this.handleChange);
    this.removeEventListener('input', this.handleInput);
    this.removeEventListener('focusin', this.handleFocusIn);
    this.removeEventListener('keydown', this.handleKeydown);
    document.removeEventListener('click', this.handleDocumentClick);
  }

  // ---- Helpers ---------------------------------------------------------------

  private tagOptions(): string[] {
    return [...this.availableTagList, UNTAGGED_TAG];
  }

  private defaultTag(): string {
    return this.availableTagList[0] ?? UNTAGGED_TAG;
  }

  private isKnownTag(tag: string): boolean {
    const lower = tag.trim().toLowerCase();
    if (lower === '' || lower === 'untagged' || lower === UNTAGGED_TAG) return true;
    return this.availableTagList.includes(lower);
  }

  private unknownTagsFor(ast: TagFilterGroup): string[] {
    return findUnknownTags(ast, this.availableTagList);
  }

  private activeUnknownTags(): string[] {
    if (this.errorMessage !== null) return [];
    const parsedDraft = parseTagFilter(this.draftText);
    if (parsedDraft.ok && !isTagFilterEmpty(parsedDraft)) {
      return this.unknownTagsFor(parsedDraft);
    }
    return this.unknownTagsFor(this.ast);
  }

  private countMetaFor(tag: string): string {
    const count = this.tagCountMap[tag];
    if (count === undefined) return '';
    return `${count} card${count === 1 ? '' : 's'}`;
  }

  private computeAutocomplete(value: string, caret: number): AutocompleteItem[] {
    const tok = tokenAtCaret(value, caret);
    const q = tok.word.toLowerCase();

    if (tok.afterTag && q === '') {
      return [
        { kind: 'op', label: 'AND', insertText: 'AND', meta: 'both must match' },
        { kind: 'op', label: 'OR', insertText: 'OR', meta: 'either matches' },
      ];
    }

    const ops: AutocompleteItem[] = ['AND', 'OR', 'NOT']
      .filter((op) => q.length > 0 && op.toLowerCase().startsWith(q))
      .map((op) => ({ kind: 'op', label: op, insertText: op, meta: 'operator' }));

    const allTags = this.tagOptions();
    const matched = allTags
      .filter((tag) => {
        if (q === '') return true;
        const searchable = tag === UNTAGGED_TAG ? 'untagged' : tag;
        return searchable.includes(q);
      })
      .sort((a, b) => {
        const aName = a === UNTAGGED_TAG ? 'untagged' : a;
        const bName = b === UNTAGGED_TAG ? 'untagged' : b;
        const aStarts = aName.startsWith(q) ? 0 : 1;
        const bStarts = bName.startsWith(q) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        const aCount = this.tagCountMap[a] ?? -1;
        const bCount = this.tagCountMap[b] ?? -1;
        if (aCount !== bCount) return bCount - aCount;
        return aName.localeCompare(bName);
      })
      .slice(0, MAX_AUTOCOMPLETE_ITEMS)
      .map((tag): AutocompleteItem => ({
        kind: 'tag',
        label: tag,
        insertText: tag === UNTAGGED_TAG ? 'untagged' : tag,
        meta: this.countMetaFor(tag),
      }));

    return [...ops, ...matched];
  }

  private comboOptionsFor(currentTag: string, query: string): string[] {
    const base = this.tagOptions();
    const all =
      currentTag !== '' && !base.includes(currentTag)
        ? [...this.availableTagList, currentTag, UNTAGGED_TAG]
        : base;
    const q = query.trim().toLowerCase();
    if (q === '') return all;
    return all.filter((tag) => {
      const searchable = tag === UNTAGGED_TAG ? 'untagged' : tag;
      return searchable.includes(q) || tag.toLowerCase().includes(q);
    });
  }

  // ---- Rendering -------------------------------------------------------------

  private paint(): void {
    const expression = serializeTagFilter(this.ast);
    const hasPhaseFilter = this.phaseList.length > 0 && this.activePhase !== null;
    const hasTagFilter = !isTagFilterEmpty(this.ast);
    const activeCount = (hasPhaseFilter ? 1 : 0) + (hasTagFilter ? 1 : 0);
    const astUnknowns = this.unknownTagsFor(this.ast);
    const showPills = !this.expanded && activeCount > 0;

    const phasePill =
      showPills && hasPhaseFilter
        ? html`<div class="tasks-filter-pill tasks-filter-pill--phase"><span class="tasks-filter-pill-expr">${this.phaseLabelFor(this.activePhase!)}</span><button type="button" class="tasks-filter-icon-btn tasks-filter-phase-clear" data-action="clear-phase" aria-label="Clear phase filter" title="Clear phase filter">✕</button></div>`
        : html``;

    const tagPill =
      showPills && hasTagFilter
        ? html`<div class="tasks-filter-pill${astUnknowns.length > 0 ? ' tasks-filter-pill--warning' : ''}"><span class="tasks-filter-pill-expr" title="${expression}">${astUnknowns.length > 0 ? '⚠ ' : ''}${expression}</span><button type="button" class="tasks-filter-icon-btn tasks-filter-pill-clear" data-action="clear-tags" aria-label="Clear tag filter" title="Clear tag filter">✕</button></div>`
        : html``;

    const toggleLabel = activeCount > 0 ? `Filter (${activeCount})` : 'Filter';
    const panel = this.expanded ? this.renderPanel() : html``;

    render(
      this,
      html`<div class="tasks-filter-bar">${phasePill}${tagPill}<button type="button" class="tasks-filter-btn tasks-filter-toggle${activeCount > 0 ? ' has-active' : ''}" data-action="toggle" aria-expanded="${this.expanded ? 'true' : 'false'}" aria-controls="${this.panelId}"><span>${toggleLabel}</span><span class="tasks-filter-chevron" aria-hidden="true">${this.expanded ? '▴' : '▾'}</span></button></div>${panel}`
    );

    if (!this.styleElement) {
      this.styleElement = document.createElement('style');
      this.styleElement.textContent = tagFilterStyles;
    }
    this.prepend(this.styleElement);
  }

  private phaseLabelFor(phase: number): string {
    return this.phaseList.find((p) => p.phase === phase)?.label ?? `Phase ${phase}`;
  }

  private renderPanel(): SafeHtml {
    const hasPhases = this.phaseList.length > 0;
    const phaseSection = hasPhases
      ? html`<div class="tasks-filter-phase-section"><span class="tasks-filter-section-label">Phase</span><div class="tasks-filter-phase-pills"><button type="button" class="tasks-phase-pill${this.activePhase === null ? ' is-active' : ''}" data-action="select-phase" data-phase-filter="all" aria-pressed="${this.activePhase === null ? 'true' : 'false'}">All phases</button>${this.phaseList.map(
          (p) => {
            const active = this.activePhase === p.phase;
            return html`<button type="button" class="tasks-phase-pill${active ? ' is-active' : ''}" data-action="select-phase" data-phase-filter="${p.phase}" aria-pressed="${active ? 'true' : 'false'}">${p.label}${p.isCurrent ? ' ★' : ''} (${p.count})</button>`;
          }
        )}</div></div><hr class="tasks-filter-divider" />`
      : html``;

    const tagsLabel = hasPhases
      ? html`<span class="tasks-filter-section-label">Tags</span>`
      : html``;
    const clearLabel = hasPhases ? 'Clear all' : 'Clear';
    const hasWarning = this.errorMessage === null && this.activeUnknownTags().length > 0;

    return html`<div class="tasks-filter-panel" id="${this.panelId}">${phaseSection}<div class="tasks-filter-input-row">${tagsLabel}<div class="tasks-filter-input-wrap"><input type="text" class="tasks-filter-input${hasWarning ? ' has-warning' : ''}" spellcheck="false" autocomplete="off" aria-label="Tag filter expression" placeholder="Infix filter, e.g. (apps AND (polish OR quick-win) AND NOT formats)" value="${this.draftText}"${this.errorMessage !== null ? html` aria-invalid="true"` : html``} /><div class="tasks-filter-ac-slot">${this.renderAutocompleteHtml()}</div></div><button type="button" class="tasks-filter-btn tasks-filter-btn--primary" data-action="apply">Apply</button><button type="button" class="tasks-filter-btn" data-action="clear">${clearLabel}</button></div><div class="tasks-filter-error-slot">${this.feedbackHtml()}</div><div class="tasks-filter-builder">${this.renderGroup(this.ast, [], 0)}</div></div>`;
  }

  private renderAutocompleteHtml(): SafeHtml {
    if (!this.acOpen || this.acItems.length === 0) return html``;
    return html`<div class="tasks-filter-ac-popover" role="listbox" aria-label="Tag suggestions"><div class="tasks-filter-ac-hint">↑↓ navigate · Tab complete · Esc close</div>${this.acItems.map(
      (item, idx) =>
        html`<button type="button" class="tasks-filter-ac-item${idx === this.acIndex ? ' is-selected' : ''}" role="option" aria-selected="${idx === this.acIndex ? 'true' : 'false'}" data-ac-index="${idx}"><span class="${item.kind === 'op' ? 'tasks-filter-ac-op' : 'tasks-filter-ac-tag'}">${item.label}</span>${item.meta !== '' ? html`<span class="tasks-filter-ac-meta">${item.meta}</span>` : html``}</button>`
    )}</div>`;
  }

  private feedbackHtml(): SafeHtml {
    if (this.errorMessage !== null) {
      return html`<div class="tasks-filter-error" role="alert">${this.errorMessage}</div>`;
    }
    const unknowns = this.activeUnknownTags();
    if (unknowns.length === 0) return html``;
    const suggestions = unknowns
      .map((unknown) => {
        const suggestion = suggestClosestTag(unknown, this.availableTagList);
        if (!suggestion) return html``;
        return html`<button type="button" class="tasks-filter-suggest-btn" data-action="replace-tag" data-from="${unknown}" data-to="${suggestion}">Replace “${unknown}” → ${suggestion}</button>`;
      })
      .filter(Boolean);
    return html`<div class="tasks-filter-warning" role="status"><span>⚠ Unknown tag${unknowns.length > 1 ? 's' : ''}: ${unknowns.map((tag, idx) => html`${idx > 0 ? ', ' : ''}<code>${tag}</code>`)} (not in registry or cards)</span>${suggestions}</div>`;
  }

  private renderGroup(group: TagFilterGroup, path: readonly number[], depth: number): SafeHtml {
    const pathStr = path.join('.');
    const removeButton =
      depth > 0
        ? html`<button type="button" class="tasks-filter-icon-btn" data-action="remove-node" data-path="${pathStr}" aria-label="Remove group" title="Remove group">✕</button>`
        : html``;

    const body =
      group.children.length === 0
        ? html`<div class="tasks-filter-empty">No tag conditions — showing all cards. Click "+ Tag" or "+ Group".</div>`
        : group.children.map((child, index) => {
            const childPath = [...path, index];
            if (child.type === 'group') {
              return this.renderGroup(child, childPath, depth + 1);
            }
            return this.renderTerm(child, group.op, index, childPath);
          });

    return html`<div class="tasks-filter-group${depth > 0 ? ' tasks-filter-group--nested' : ''}" data-group-path="${pathStr}"><div class="tasks-filter-group-header"><div class="tasks-filter-row"><button type="button" class="tasks-filter-not${group.not ? ' is-not' : ''}" data-action="toggle-not" data-path="${pathStr}" aria-pressed="${group.not ? 'true' : 'false'}" aria-label="Negate group">${group.not ? 'NOT' : '+ NOT'}</button><select class="tasks-filter-select tasks-filter-op-select" data-action="change-op" data-path="${pathStr}" aria-label="Group match operator"><option value="AND"${group.op === 'AND' ? html` selected` : html``}>Match ALL (AND)</option><option value="OR"${group.op === 'OR' ? html` selected` : html``}>Match ANY (OR)</option></select></div><div class="tasks-filter-row"><button type="button" class="tasks-filter-btn" data-action="add-tag" data-path="${pathStr}">+ Tag</button><button type="button" class="tasks-filter-btn" data-action="add-group" data-path="${pathStr}">+ Group</button>${removeButton}</div></div>${body}</div>`;
  }

  private renderTerm(
    term: Extract<TagFilterNode, { type: 'tag' }>,
    parentOp: 'AND' | 'OR',
    index: number,
    path: readonly number[]
  ): SafeHtml {
    const pathStr = path.join('.');
    const isUnknown = !this.isKnownTag(term.tag);
    const isOpen = this.openComboPath === pathStr;
    const totalCount = this.availableTagList.length + 1;
    const comboMenu = isOpen
      ? html`<div class="tasks-filter-combo-menu" data-combo-menu="${pathStr}"><input type="text" class="tasks-filter-combo-search" data-combo-path="${pathStr}" aria-label="Search tags" placeholder="Search ${totalCount} tags…" value="${this.comboQuery}" /><div class="tasks-filter-combo-list" role="listbox" aria-label="Tags">${this.renderComboListHtml(pathStr, term.tag)}</div></div>`
      : html``;

    const unknownBadge = isUnknown
      ? html`<span class="tasks-filter-unknown-badge" title="Tag not found in registry or cards">⚠ unknown</span>`
      : html``;

    return html`<div class="tasks-filter-term" data-term-path="${pathStr}"><span class="tasks-filter-cond-op">${index > 0 ? parentOp : ''}</span><button type="button" class="tasks-filter-not${term.not ? ' is-not' : ''}" data-action="toggle-not" data-path="${pathStr}" aria-pressed="${term.not ? 'true' : 'false'}" aria-label="Negate tag ${term.tag}">${term.not ? 'NOT' : 'IS'}</button><div class="tasks-filter-combo"><button type="button" class="tasks-filter-combo-trigger${isUnknown ? ' is-unknown' : ''}" data-action="toggle-combo" data-path="${pathStr}" aria-haspopup="listbox" aria-expanded="${isOpen ? 'true' : 'false'}" aria-label="Tag"><span class="tasks-filter-combo-value">${term.tag}</span><span class="tasks-filter-chevron" aria-hidden="true">▾</span></button>${comboMenu}</div>${unknownBadge}<button type="button" class="tasks-filter-icon-btn" data-action="remove-node" data-path="${pathStr}" aria-label="Remove tag ${term.tag}" title="Remove tag">✕</button></div>`;
  }

  private renderComboListHtml(pathStr: string, currentTag: string): SafeHtml {
    const options = this.comboOptionsFor(currentTag, this.comboQuery);
    if (options.length === 0) {
      return html`<div class="tasks-filter-combo-empty">No tags match “${this.comboQuery}”</div>`;
    }
    const activeIdx = Math.max(0, Math.min(this.comboIndex, options.length - 1));
    return html`${options.map((tag, idx) => {
      const count = this.tagCountMap[tag];
      return html`<button type="button" class="tasks-filter-ac-item${idx === activeIdx ? ' is-selected' : ''}${tag === currentTag ? ' is-current' : ''}" role="option" aria-selected="${tag === currentTag ? 'true' : 'false'}" data-action="pick-tag" data-path="${pathStr}" data-tag="${tag}"><span class="tasks-filter-ac-tag">${tag}</span>${count !== undefined ? html`<span class="tasks-filter-ac-meta">${count}</span>` : html``}</button>`;
    })}`;
  }

  private updateAutocompleteSlot(): void {
    const slot = this.querySelector<HTMLElement>('.tasks-filter-ac-slot');
    if (slot) render(slot, this.renderAutocompleteHtml());
  }

  private updateFeedbackSlot(): void {
    const slot = this.querySelector<HTMLElement>('.tasks-filter-error-slot');
    if (slot) render(slot, this.feedbackHtml());
    const input = this.querySelector<HTMLInputElement>('.tasks-filter-input');
    if (input) {
      if (this.errorMessage !== null) {
        input.setAttribute('aria-invalid', 'true');
        input.classList.remove('has-warning');
      } else {
        input.removeAttribute('aria-invalid');
        input.classList.toggle('has-warning', this.activeUnknownTags().length > 0);
      }
    }
  }

  private updateComboListSlot(pathStr: string): void {
    const path = parsePath(pathStr);
    if (path === null) return;
    const node = nodeAtPath(this.ast, path);
    if (node?.type !== 'tag') return;
    const list = this.querySelector<HTMLElement>(
      `.tasks-filter-combo-menu[data-combo-menu="${pathStr}"] .tasks-filter-combo-list`
    );
    if (list) render(list, this.renderComboListHtml(pathStr, node.tag));
  }

  // ---- Interactions ----------------------------------------------------------

  private emitChange(): void {
    const expression = serializeTagFilter(this.ast);
    this.dispatchEvent(
      new CustomEvent<TasksFilterChangeDetail>(FILTER_CHANGE_EVENT, {
        detail: { ast: cloneGroup(this.ast), expression },
        bubbles: true,
        composed: true,
      })
    );
  }

  private emitPhaseChange(): void {
    this.dispatchEvent(
      new CustomEvent<TasksPhaseFilterChangeDetail>(PHASE_FILTER_CHANGE_EVENT, {
        detail: { phase: this.activePhase },
        bubbles: true,
        composed: true,
      })
    );
  }

  private syncFromVisual(): void {
    this.errorMessage = null;
    this.draftText = serializeTagFilter(this.ast);
    this.paint();
    this.emitChange();
  }

  private clearTags(): void {
    this.ast = emptyTagFilter();
    this.draftText = '';
    this.errorMessage = null;
    this.acOpen = false;
    this.openComboPath = null;
    this.comboQuery = '';
    this.paint();
    this.emitChange();
  }

  private clearAll(): void {
    const phaseChanged = this.phaseList.length > 0 && this.activePhase !== null;
    this.activePhase = null;
    this.ast = emptyTagFilter();
    this.draftText = '';
    this.errorMessage = null;
    this.acOpen = false;
    this.openComboPath = null;
    this.comboQuery = '';
    this.paint();
    this.emitChange();
    if (phaseChanged) this.emitPhaseChange();
  }

  private applyAutocompleteItem(item: AutocompleteItem): void {
    const input = this.querySelector<HTMLInputElement>('.tasks-filter-input');
    if (!input) return;
    const caret = input.selectionStart ?? input.value.length;
    const tok = tokenAtCaret(input.value, caret);
    const before = input.value.slice(0, tok.start);
    const after = input.value.slice(tok.end);
    const spacer = after.startsWith(' ') || after.startsWith(')') ? '' : ' ';
    const nextValue = `${before}${item.insertText}${spacer}${after}`;
    const nextCaret = before.length + item.insertText.length + spacer.length;
    input.value = nextValue;
    this.draftText = nextValue;
    this.acOpen = false;
    this.acNavigated = false;
    this.updateAutocompleteSlot();
    this.errorMessage = null;
    this.updateFeedbackSlot();
    input.focus();
    input.setSelectionRange(nextCaret, nextCaret);
  }

  private applyTextInput(): void {
    const input = this.querySelector<HTMLInputElement>('.tasks-filter-input');
    if (input) this.draftText = input.value;
    this.acOpen = false;
    this.acNavigated = false;
    const parsed = parseTagFilter(this.draftText);
    if (!parsed.ok) {
      this.errorMessage = parsed.message;
      this.updateAutocompleteSlot();
      this.updateFeedbackSlot();
      return;
    }
    this.ast = cloneGroup(parsed);
    this.draftText = serializeTagFilter(this.ast);
    this.errorMessage = null;
    this.paint();
    this.emitChange();
  }

  private readonly handleDocumentClick = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (this.acOpen && !target.closest('.tasks-filter-input-wrap')) {
      this.acOpen = false;
      this.acNavigated = false;
      this.updateAutocompleteSlot();
    }
    if (this.openComboPath !== null && !target.closest('.tasks-filter-combo')) {
      this.openComboPath = null;
      this.comboQuery = '';
      this.paint();
    }
  };

  private readonly handleMousedown = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const acBtn = target.closest<HTMLButtonElement>('.tasks-filter-ac-item[data-ac-index]');
    if (acBtn && this.contains(acBtn)) {
      event.preventDefault();
      const idx = Number(acBtn.dataset.acIndex);
      const item = this.acItems[idx];
      if (item) this.applyAutocompleteItem(item);
    }
  };

  private readonly handleClick = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>('button[data-action]');
    if (!button || !this.contains(button)) return;

    const action = button.dataset.action;
    if (action === 'toggle') {
      this.expanded = !this.expanded;
      if (!this.expanded) {
        this.acOpen = false;
        this.openComboPath = null;
        this.comboQuery = '';
      }
      this.paint();
      return;
    }
    if (action === 'apply') {
      this.applyTextInput();
      return;
    }
    if (action === 'clear') {
      this.clearAll();
      return;
    }
    if (action === 'clear-tags') {
      this.clearTags();
      return;
    }
    if (action === 'clear-phase') {
      if (this.activePhase !== null) {
        this.activePhase = null;
        this.paint();
        this.emitPhaseChange();
      }
      return;
    }
    if (action === 'select-phase') {
      const raw = button.dataset.phaseFilter;
      const next = raw === undefined || raw === 'all' ? null : Number(raw);
      if (next !== null && !Number.isFinite(next)) return;
      this.activePhase = next;
      this.paint();
      this.emitPhaseChange();
      return;
    }
    if (action === 'replace-tag') {
      const fromTag = button.dataset.from?.trim().toLowerCase();
      const toTag = button.dataset.to?.trim().toLowerCase();
      if (!fromTag || !toTag) return;
      const parsedDraft = parseTagFilter(this.draftText);
      const targetAst =
        parsedDraft.ok && !isTagFilterEmpty(parsedDraft) ? cloneGroup(parsedDraft) : this.ast;
      if (replaceTagInAst(targetAst, fromTag, toTag)) {
        this.ast = targetAst;
        this.draftText = serializeTagFilter(this.ast);
        this.errorMessage = null;
        this.acOpen = false;
        this.paint();
        this.emitChange();
      }
      return;
    }

    const path = parsePath(button.dataset.path);
    if (path === null) return;

    if (action === 'toggle-combo') {
      const pathStr = button.dataset.path ?? '';
      this.openComboPath = this.openComboPath === pathStr ? null : pathStr;
      this.comboQuery = '';
      this.comboIndex = 0;
      this.acOpen = false;
      this.paint();
      if (this.openComboPath !== null) {
        this.querySelector<HTMLInputElement>(
          `.tasks-filter-combo-search[data-combo-path="${pathStr}"]`
        )?.focus();
      }
      return;
    }
    if (action === 'pick-tag') {
      const node = nodeAtPath(this.ast, path);
      const picked = button.dataset.tag;
      if (node?.type !== 'tag' || picked === undefined) return;
      node.tag = picked;
      this.openComboPath = null;
      this.comboQuery = '';
      this.syncFromVisual();
      return;
    }

    if (action === 'toggle-not') {
      const node = nodeAtPath(this.ast, path);
      if (!node) return;
      node.not = !node.not;
      this.syncFromVisual();
    } else if (action === 'add-tag') {
      const group = groupAtPath(this.ast, path);
      if (!group) return;
      group.children.push({ type: 'tag', tag: this.defaultTag(), not: false });
      this.openComboPath = null;
      this.syncFromVisual();
    } else if (action === 'add-group') {
      const group = groupAtPath(this.ast, path);
      if (!group) return;
      group.children.push({
        type: 'group',
        op: group.op === 'AND' ? 'OR' : 'AND',
        not: false,
        children: [{ type: 'tag', tag: this.defaultTag(), not: false }],
      });
      this.openComboPath = null;
      this.syncFromVisual();
    } else if (action === 'remove-node') {
      if (path.length === 0) return;
      const parent = groupAtPath(this.ast, path.slice(0, -1));
      const index = path[path.length - 1]!;
      if (!parent || index >= parent.children.length) return;
      parent.children.splice(index, 1);
      this.openComboPath = null;
      this.syncFromVisual();
    }
  };

  private readonly handleChange = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement) || !this.contains(target)) return;
    const action = target.dataset.action;
    const path = parsePath(target.dataset.path);
    if (path === null) return;

    if (action === 'change-op') {
      const group = groupAtPath(this.ast, path);
      if (!group) return;
      group.op = target.value === 'OR' ? 'OR' : 'AND';
      this.syncFromVisual();
    }
  };

  private readonly handleFocusIn = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.classList.contains('tasks-filter-input')) {
      return;
    }
    const caret = target.selectionStart ?? target.value.length;
    this.acItems = this.computeAutocomplete(target.value, caret);
    this.acIndex = 0;
    this.acNavigated = false;
    this.acOpen = this.acItems.length > 0;
    this.updateAutocompleteSlot();
  };

  private readonly handleInput = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;

    if (target.classList.contains('tasks-filter-input')) {
      this.draftText = target.value;
      const caret = target.selectionStart ?? target.value.length;
      this.acItems = this.computeAutocomplete(target.value, caret);
      this.acIndex = 0;
      this.acNavigated = false;
      this.acOpen = this.acItems.length > 0;
      this.updateAutocompleteSlot();
      // Refresh non-blocking unknown-tag warning live when draft parses cleanly.
      const parsed = parseTagFilter(this.draftText);
      if (parsed.ok) {
        this.errorMessage = null;
        this.updateFeedbackSlot();
      }
      return;
    }

    if (target.classList.contains('tasks-filter-combo-search')) {
      const pathStr = target.dataset.comboPath ?? '';
      this.comboQuery = target.value;
      this.comboIndex = 0;
      this.updateComboListSlot(pathStr);
    }
  };

  private readonly handleKeydown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;

    if (target.classList.contains('tasks-filter-input')) {
      if (this.acOpen && this.acItems.length > 0) {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          this.acIndex = (this.acIndex + 1) % this.acItems.length;
          this.acNavigated = true;
          this.updateAutocompleteSlot();
          return;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          this.acIndex = (this.acIndex - 1 + this.acItems.length) % this.acItems.length;
          this.acNavigated = true;
          this.updateAutocompleteSlot();
          return;
        }
        if (event.key === 'Tab') {
          const picked = this.acItems[this.acIndex];
          if (picked) {
            event.preventDefault();
            this.applyAutocompleteItem(picked);
            return;
          }
        }
        if (event.key === 'Enter' && this.acNavigated) {
          const picked = this.acItems[this.acIndex];
          if (picked) {
            event.preventDefault();
            this.applyAutocompleteItem(picked);
            return;
          }
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          this.acOpen = false;
          this.acNavigated = false;
          this.updateAutocompleteSlot();
          return;
        }
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        this.applyTextInput();
      }
      return;
    }

    if (target.classList.contains('tasks-filter-combo-search')) {
      const pathStr = target.dataset.comboPath ?? '';
      const path = parsePath(pathStr);
      if (path === null) return;
      const node = nodeAtPath(this.ast, path);
      if (node?.type !== 'tag') return;
      const options = this.comboOptionsFor(node.tag, this.comboQuery);
      if (event.key === 'ArrowDown' && options.length > 0) {
        event.preventDefault();
        this.comboIndex = (this.comboIndex + 1) % options.length;
        this.updateComboListSlot(pathStr);
      } else if (event.key === 'ArrowUp' && options.length > 0) {
        event.preventDefault();
        this.comboIndex = (this.comboIndex - 1 + options.length) % options.length;
        this.updateComboListSlot(pathStr);
      } else if (event.key === 'Enter' && options.length > 0) {
        event.preventDefault();
        const picked = options[Math.max(0, Math.min(this.comboIndex, options.length - 1))];
        if (picked !== undefined) {
          node.tag = picked;
          this.openComboPath = null;
          this.comboQuery = '';
          this.syncFromVisual();
        }
      } else if (event.key === 'Escape') {
        event.preventDefault();
        this.openComboPath = null;
        this.comboQuery = '';
        this.paint();
        this.querySelector<HTMLButtonElement>(
          `.tasks-filter-combo-trigger[data-path="${pathStr}"]`
        )?.focus();
      }
    }
  };
}

defineElement('spl-tasks-filter', TasksFilter);

declare global {
  interface HTMLElementTagNameMap {
    'spl-tasks-filter': TasksFilter;
  }
}
