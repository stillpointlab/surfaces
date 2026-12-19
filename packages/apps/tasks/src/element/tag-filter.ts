/// <reference lib="dom" />
/**
 * `<spl-tasks-filter>`: collapsible infix boolean tag filter synced
 * bidirectionally with a recursive visual group builder.
 *
 * Light DOM, rendered exclusively via `html` / `render` from
 * `@stillpointlab/common-format/html` and styled with `--spl-*` design tokens.
 * Collapsed by default so no tags are dumped onto the page until opened or
 * activated; emits a bubbling, composed `filter-change` event whenever the user
 * mutates the active filter.
 */
import { defineElement } from '@stillpointlab/common-format/elements';
import { html, render } from '@stillpointlab/common-format/html';

import {
  emptyTagFilter,
  isTagFilterEmpty,
  parseTagFilter,
  serializeTagFilter,
  UNTAGGED_TAG,
} from '../tagFilter.js';

import { tagFilterStyles } from './tag-filter.styles';

import type { TagFilterGroup, TagFilterNode } from '../tagFilter.js';
import type { SafeHtml } from '@stillpointlab/common-format/html';

/** Event raised (bubbling, composed) whenever the user changes the active tag filter. */
export const FILTER_CHANGE_EVENT = 'filter-change';

/** Detail carried by `filter-change`. */
export interface TasksFilterChangeDetail {
  ast: TagFilterGroup;
  expression: string;
}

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

export class TasksFilter extends HTMLElement {
  private readonly panelId = `spl-tasks-filter-panel-${nextInstanceId++}`;
  private styleElement: HTMLStyleElement | null = null;
  private availableTagList: string[] = [];
  private ast: TagFilterGroup = emptyTagFilter();
  private expanded = false;
  private draftText = '';
  private errorMessage: string | null = null;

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

  /** Whether the filter builder panel is currently expanded. */
  get open(): boolean {
    return this.expanded;
  }

  set open(next: boolean) {
    const flag = Boolean(next);
    if (this.expanded === flag) return;
    this.expanded = flag;
    if (this.isConnected) this.paint();
  }

  connectedCallback(): void {
    this.addEventListener('click', this.handleClick);
    this.addEventListener('change', this.handleChange);
    this.addEventListener('input', this.handleInput);
    this.addEventListener('keydown', this.handleKeydown);
    this.paint();
  }

  disconnectedCallback(): void {
    this.removeEventListener('click', this.handleClick);
    this.removeEventListener('change', this.handleChange);
    this.removeEventListener('input', this.handleInput);
    this.removeEventListener('keydown', this.handleKeydown);
  }

  // ---- Rendering -------------------------------------------------------------

  private tagOptions(): string[] {
    return [...this.availableTagList, UNTAGGED_TAG];
  }

  private defaultTag(): string {
    return this.availableTagList[0] ?? UNTAGGED_TAG;
  }

  private paint(): void {
    const expression = serializeTagFilter(this.ast);
    const showPill = !this.expanded && !isTagFilterEmpty(this.ast);

    const pill = showPill
      ? html`<div class="tasks-filter-pill"><span class="tasks-filter-pill-expr" title="${expression}">${expression}</span><button type="button" class="tasks-filter-icon-btn tasks-filter-pill-clear" data-action="clear" aria-label="Clear tag filter" title="Clear filter">✕</button></div>`
      : html``;

    const panel = this.expanded
      ? html`<div class="tasks-filter-panel" id="${this.panelId}"><div class="tasks-filter-input-row"><input type="text" class="tasks-filter-input" spellcheck="false" autocomplete="off" aria-label="Tag filter expression" placeholder="Infix filter, e.g. (apps AND (polish OR quick-win) AND NOT formats)" value="${this.draftText}"${this.errorMessage !== null ? html` aria-invalid="true"` : html``} /><button type="button" class="tasks-filter-btn tasks-filter-btn--primary" data-action="apply">Apply</button><button type="button" class="tasks-filter-btn" data-action="clear">Clear</button></div><div class="tasks-filter-error-slot">${this.errorHtml()}</div><div class="tasks-filter-builder">${this.renderGroup(this.ast, [], 0)}</div></div>`
      : html``;

    render(
      this,
      html`<div class="tasks-filter-bar">${pill}<button type="button" class="tasks-filter-btn tasks-filter-toggle" data-action="toggle" aria-expanded="${this.expanded ? 'true' : 'false'}" aria-controls="${this.panelId}"><span>Filter tags</span><span class="tasks-filter-chevron" aria-hidden="true">${this.expanded ? '▴' : '▾'}</span></button></div>${panel}`
    );

    if (!this.styleElement) {
      this.styleElement = document.createElement('style');
      this.styleElement.textContent = tagFilterStyles;
    }
    this.prepend(this.styleElement);
  }

  private errorHtml(): SafeHtml {
    if (this.errorMessage === null) return html``;
    return html`<div class="tasks-filter-error" role="alert">${this.errorMessage}</div>`;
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
    const baseOptions = this.tagOptions();
    const options =
      term.tag !== '' && !baseOptions.includes(term.tag)
        ? [...this.availableTagList, term.tag, UNTAGGED_TAG]
        : baseOptions;

    return html`<div class="tasks-filter-term" data-term-path="${pathStr}"><span class="tasks-filter-cond-op">${index > 0 ? parentOp : ''}</span><button type="button" class="tasks-filter-not${term.not ? ' is-not' : ''}" data-action="toggle-not" data-path="${pathStr}" aria-pressed="${term.not ? 'true' : 'false'}" aria-label="Negate tag ${term.tag}">${term.not ? 'NOT' : 'IS'}</button><select class="tasks-filter-select tasks-filter-tag-select" data-action="change-tag" data-path="${pathStr}" aria-label="Tag">${options.map((tag) => html`<option value="${tag}"${term.tag === tag ? html` selected` : html``}>${tag}</option>`)}</select><button type="button" class="tasks-filter-icon-btn" data-action="remove-node" data-path="${pathStr}" aria-label="Remove tag ${term.tag}" title="Remove tag">✕</button></div>`;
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

  private syncFromVisual(): void {
    this.errorMessage = null;
    this.draftText = serializeTagFilter(this.ast);
    this.paint();
    this.emitChange();
  }

  private clearFilter(): void {
    this.ast = emptyTagFilter();
    this.draftText = '';
    this.errorMessage = null;
    this.paint();
    this.emitChange();
  }

  private applyTextInput(): void {
    const input = this.querySelector<HTMLInputElement>('.tasks-filter-input');
    if (input) this.draftText = input.value;
    const parsed = parseTagFilter(this.draftText);
    if (!parsed.ok) {
      this.errorMessage = parsed.message;
      const slot = this.querySelector<HTMLElement>('.tasks-filter-error-slot');
      if (slot) {
        render(slot, this.errorHtml());
        input?.setAttribute('aria-invalid', 'true');
      } else {
        this.paint();
      }
      return;
    }
    this.ast = cloneGroup(parsed);
    this.draftText = serializeTagFilter(this.ast);
    this.errorMessage = null;
    this.paint();
    this.emitChange();
  }

  private readonly handleClick = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>('button[data-action]');
    if (!button || !this.contains(button)) return;

    const action = button.dataset.action;
    if (action === 'toggle') {
      this.expanded = !this.expanded;
      this.paint();
      return;
    }
    if (action === 'apply') {
      this.applyTextInput();
      return;
    }
    if (action === 'clear') {
      this.clearFilter();
      return;
    }

    const path = parsePath(button.dataset.path);
    if (path === null) return;

    if (action === 'toggle-not') {
      const node = nodeAtPath(this.ast, path);
      if (!node) return;
      node.not = !node.not;
      this.syncFromVisual();
    } else if (action === 'add-tag') {
      const group = groupAtPath(this.ast, path);
      if (!group) return;
      group.children.push({ type: 'tag', tag: this.defaultTag(), not: false });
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
      this.syncFromVisual();
    } else if (action === 'remove-node') {
      if (path.length === 0) return;
      const parent = groupAtPath(this.ast, path.slice(0, -1));
      const index = path[path.length - 1]!;
      if (!parent || index >= parent.children.length) return;
      parent.children.splice(index, 1);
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
    } else if (action === 'change-tag') {
      const node = nodeAtPath(this.ast, path);
      if (node?.type !== 'tag') return;
      node.tag = target.value;
      this.syncFromVisual();
    }
  };

  private readonly handleInput = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.classList.contains('tasks-filter-input')) {
      return;
    }
    this.draftText = target.value;
  };

  private readonly handleKeydown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (
      event.key !== 'Enter' ||
      !(target instanceof HTMLInputElement) ||
      !target.classList.contains('tasks-filter-input')
    ) {
      return;
    }
    event.preventDefault();
    this.applyTextInput();
  };
}

defineElement('spl-tasks-filter', TasksFilter);

declare global {
  interface HTMLElementTagNameMap {
    'spl-tasks-filter': TasksFilter;
  }
}
