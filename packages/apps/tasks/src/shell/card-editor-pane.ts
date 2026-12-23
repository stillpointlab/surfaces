/// <reference lib="dom" />
/**
 * `<spl-card-editor-pane>`: cohesive in-app Markdown editor and diff pane for a
 * single task card inside `<spl-tasks-app>`.
 *
 * Mounts `@stillpointlab/md-format`'s `<md-editor>` on the `Edit` tab and
 * `@stillpointlab/code-format`'s `<code-diff language="markdown">` on the
 * `Changes` tab, keeping `<md-editor>` mounted across header updates and tab
 * toggles so cursor state, undo history, and WYSIWYG/Raw mode survive intact.
 */
import '@stillpointlab/code-format/diff';
import '@stillpointlab/md-format/editor';
import '@stillpointlab/spl-icon-component';

import { defineElement } from '@stillpointlab/common-format/elements';
import { html, render } from '@stillpointlab/common-format/html';

import type { CodeDiff } from '@stillpointlab/code-format/diff';
import type { ProseMirrorEditor } from '@stillpointlab/md-format/editor';

export const EDITOR_CLOSE_REQUEST_EVENT = 'editor-close-request';
export const EDITOR_SAVE_REQUEST_EVENT = 'editor-save-request';
export const EDITOR_EXPAND_TOGGLE_EVENT = 'editor-expand-toggle';
export const EDITOR_DIRTY_CHANGE_EVENT = 'editor-dirty-change';

export type CardEditorTab = 'edit' | 'changes';
export type CardEditorLayout = 'split' | 'in-place';

export interface CardEditorMeta {
  path: string;
  title: string;
  kindBadge?: string;
  kindLabel?: string;
}

export interface CardEditorChrome {
  layout: CardEditorLayout;
  backLabel: string;
  canExpand: boolean;
  expanded: boolean;
}

export interface CardEditorSaveDetail {
  path: string;
  content: string;
}

export class CardEditorPane extends HTMLElement {
  private _cardPath: string | null = null;
  private _cardTitle = '';
  private _kindBadge = '';
  private _kindLabel = '';
  private _layout: CardEditorLayout = 'in-place';
  private _backLabel = 'board';
  private _canExpand = false;
  private _expanded = false;

  private _loading = false;
  private _loaded = false;
  private _saving = false;
  private _error: string | null = null;

  private _savedContent = '';
  private _currentContent = '';
  private _baseContent: string | null = null;
  private _activeTab: CardEditorTab = 'edit';
  private applyingContent = false;

  private built = false;
  private headerEl: HTMLElement | null = null;
  private statusEl: HTMLElement | null = null;
  private editHostEl: HTMLElement | null = null;
  private diffHostEl: HTMLElement | null = null;
  private editorEl: ProseMirrorEditor | null = null;
  private diffEl: CodeDiff | null = null;

  get cardPath(): string | null {
    return this._cardPath;
  }

  get cardTitle(): string {
    return this._cardTitle;
  }

  get activeTab(): CardEditorTab {
    return this._activeTab;
  }

  get isLoaded(): boolean {
    return this._loaded && this._error === null;
  }

  get isDirty(): boolean {
    return this._loaded && this._error === null && this._currentContent !== this._savedContent;
  }

  get isSaving(): boolean {
    return this._saving;
  }

  get currentContent(): string {
    return this._currentContent;
  }

  get baseContent(): string | null {
    return this._baseContent;
  }

  get canViewChanges(): boolean {
    if (!this._loaded || this._error !== null) return false;
    if (this.isDirty) return true;
    return this._baseContent !== null && this._currentContent !== this._baseContent;
  }

  connectedCallback(): void {
    this.ensureStructure();
    this.addEventListener('click', this.handleClick);
    this.paintHeader();
    this.syncBody();
  }

  disconnectedCallback(): void {
    this.removeEventListener('click', this.handleClick);
  }

  setChrome(chrome: Partial<CardEditorChrome>): void {
    if (chrome.layout !== undefined) this._layout = chrome.layout;
    if (chrome.backLabel !== undefined) this._backLabel = chrome.backLabel;
    if (chrome.canExpand !== undefined) this._canExpand = chrome.canExpand;
    if (chrome.expanded !== undefined) this._expanded = chrome.expanded;
    this.paintHeader();
  }

  updateMeta(meta: Partial<CardEditorMeta>): void {
    if (meta.path !== undefined) this._cardPath = meta.path;
    if (meta.title !== undefined) this._cardTitle = meta.title;
    if (meta.kindBadge !== undefined) this._kindBadge = meta.kindBadge;
    if (meta.kindLabel !== undefined) this._kindLabel = meta.kindLabel;
    this.paintHeader();
  }

  beginLoading(meta: CardEditorMeta): void {
    const wasDirty = this.isDirty;
    this._cardPath = meta.path;
    this._cardTitle = meta.title;
    this._kindBadge = meta.kindBadge ?? '';
    this._kindLabel = meta.kindLabel ?? '';
    this._loading = true;
    this._loaded = false;
    this._saving = false;
    this._error = null;
    this._savedContent = '';
    this._currentContent = '';
    this._baseContent = null;
    this._activeTab = 'edit';
    if (wasDirty) this.emitDirtyChange(false);
    this.paintHeader();
    this.syncBody();
  }

  setDocument(doc: {
    path: string;
    content: string;
    baseContent?: string | null;
    meta?: Partial<CardEditorMeta>;
  }): void {
    const wasDirty = this.isDirty;
    this._cardPath = doc.path;
    if (doc.meta?.title !== undefined) this._cardTitle = doc.meta.title;
    if (doc.meta?.kindBadge !== undefined) this._kindBadge = doc.meta.kindBadge;
    if (doc.meta?.kindLabel !== undefined) this._kindLabel = doc.meta.kindLabel;
    this._loading = false;
    this._loaded = true;
    this._saving = false;
    this._error = null;
    this._savedContent = doc.content;
    this._currentContent = doc.content;
    this._baseContent = doc.baseContent ?? null;
    if (this._activeTab === 'changes' && !this.canViewChanges) {
      this._activeTab = 'edit';
    }

    this.ensureStructure();
    this.ensureEditor();
    this.applyingContent = true;
    try {
      this.editorEl?.setContent(doc.content);
    } finally {
      this.applyingContent = false;
    }
    if (this.diffEl) {
      this.diffEl.setContents({
        left: this._baseContent ?? '',
        right: this._currentContent,
      });
    }

    if (wasDirty) this.emitDirtyChange(false);
    this.paintHeader();
    this.syncBody();
  }

  setError(message: string): void {
    const wasDirty = this.isDirty;
    this._loading = false;
    this._loaded = false;
    this._saving = false;
    this._error = message;
    this._activeTab = 'edit';
    if (wasDirty) this.emitDirtyChange(false);
    this.paintHeader();
    this.syncBody();
  }

  setSaving(saving: boolean): void {
    if (this._saving === saving) return;
    this._saving = saving;
    this.paintHeader();
  }

  updateBaseContent(baseContent: string | null): void {
    if (this._baseContent === baseContent) return;
    this._baseContent = baseContent;
    if (this._activeTab === 'changes' && !this.canViewChanges) {
      this._activeTab = 'edit';
    }
    if (this.diffEl) {
      this.diffEl.setContents({
        left: this._baseContent ?? '',
        right: this._currentContent,
      });
    }
    this.paintHeader();
    this.syncBody();
  }

  markSaved(content: string, meta?: Partial<CardEditorMeta>): void {
    const wasDirty = this.isDirty;
    this._savedContent = content;
    this._saving = false;
    if (meta?.title !== undefined) this._cardTitle = meta.title;
    if (meta?.kindBadge !== undefined) this._kindBadge = meta.kindBadge;
    if (meta?.kindLabel !== undefined) this._kindLabel = meta.kindLabel;
    if (this._activeTab === 'changes' && !this.canViewChanges) {
      this._activeTab = 'edit';
    }
    if (this.diffEl && this._activeTab === 'changes') {
      this.diffEl.setContents({
        left: this._baseContent ?? '',
        right: this._currentContent,
      });
    }
    const nowDirty = this.isDirty;
    if (wasDirty !== nowDirty) this.emitDirtyChange(nowDirty);
    this.paintHeader();
    this.syncBody();
  }

  setTab(tab: CardEditorTab): void {
    if (tab === 'changes' && !this.canViewChanges) return;
    if (this._activeTab === tab) return;
    this._activeTab = tab;
    if (tab === 'changes') {
      this.ensureDiff();
      this.diffEl?.setContents({
        left: this._baseContent ?? '',
        right: this._currentContent,
      });
    }
    this.paintHeader();
    this.syncBody();
  }

  requestSave(): void {
    if (!this._cardPath || !this._loaded || this._error !== null || this._saving || !this.isDirty) {
      return;
    }
    this.dispatchEvent(
      new CustomEvent<CardEditorSaveDetail>(EDITOR_SAVE_REQUEST_EVENT, {
        detail: { path: this._cardPath, content: this._currentContent },
        bubbles: true,
        composed: true,
      })
    );
  }

  reset(): void {
    const wasDirty = this.isDirty;
    this._cardPath = null;
    this._cardTitle = '';
    this._kindBadge = '';
    this._kindLabel = '';
    this._loading = false;
    this._loaded = false;
    this._saving = false;
    this._error = null;
    this._savedContent = '';
    this._currentContent = '';
    this._baseContent = null;
    this._activeTab = 'edit';
    if (wasDirty) this.emitDirtyChange(false);
    this.paintHeader();
    this.syncBody();
  }

  // ---- DOM structure ---------------------------------------------------------

  private ensureStructure(): void {
    if (this.built) return;
    this.built = true;
    render(
      this,
      html`
        <header class="card-editor-header"></header>
        <div class="card-editor-body">
          <div class="card-editor-status" hidden></div>
          <div class="card-editor-edit-host" hidden></div>
          <div class="card-editor-diff-host" hidden></div>
        </div>`
    );
    this.headerEl = this.querySelector<HTMLElement>(':scope > .card-editor-header');
    this.statusEl = this.querySelector<HTMLElement>(
      ':scope > .card-editor-body > .card-editor-status'
    );
    this.editHostEl = this.querySelector<HTMLElement>(
      ':scope > .card-editor-body > .card-editor-edit-host'
    );
    this.diffHostEl = this.querySelector<HTMLElement>(
      ':scope > .card-editor-body > .card-editor-diff-host'
    );
  }

  private ensureEditor(): void {
    if (this.editorEl || !this.editHostEl) return;
    const editor = document.createElement('md-editor') as ProseMirrorEditor;
    editor.className = 'card-editor-md';
    editor.addEventListener('content-change', this.handleEditorContentChange);
    this.editHostEl.append(editor);
    this.editorEl = editor;
  }

  private ensureDiff(): void {
    if (this.diffEl || !this.diffHostEl) return;
    const diff = document.createElement('code-diff') as CodeDiff;
    diff.className = 'card-editor-diff';
    diff.setAttribute('language', 'markdown');
    this.diffHostEl.append(diff);
    this.diffEl = diff;
  }

  private paintHeader(): void {
    if (!this.headerEl) return;
    const dirty = this.isDirty;
    const canChanges = this.canViewChanges;
    const saveDisabled = !dirty || this._saving || !this._loaded || this._error !== null;
    const path = this._cardPath ?? '';

    render(
      this.headerEl,
      html`
        <div class="card-editor-header-left">
          ${
            this._layout === 'in-place'
              ? html`<button
                  type="button"
                  class="card-editor-btn card-editor-back"
                  data-action="close"
                ><spl-icon
                    icon-name="back-arrow"
                    data-size="small"
                    data-padding="none"
                    decorative
                  ></spl-icon><span>Back to ${this._backLabel}</span></button>`
              : html`<button
                  type="button"
                  class="card-editor-btn card-editor-close"
                  data-action="close"
                  title="Close editor panel"
                ><spl-icon
                    icon-name="close"
                    data-size="small"
                    data-padding="none"
                    decorative
                  ></spl-icon><span>Close</span></button>`
          }
          ${
            this._kindBadge !== ''
              ? html`<span
                  class="card-editor-kind"
                  title="${this._kindLabel || this._kindBadge}"
                >${this._kindBadge}</span>`
              : ''
          }
          <div class="card-editor-title-stack">
            <div class="card-editor-title-line">
              <span class="card-editor-title" title="${this._cardTitle}">${this._cardTitle}</span>
              ${dirty ? html`<span class="card-editor-unsaved" role="status">● Unsaved</span>` : ''}
            </div>
            <span class="card-editor-path" title="${path}">${path}</span>
          </div>
        </div>
        <div class="card-editor-header-right">
          <div class="card-editor-segmented" role="group" aria-label="Document view">
            <button
              type="button"
              class="card-editor-seg-btn${this._activeTab === 'edit' ? ' is-active' : ''}"
              data-action="tab-edit"
              aria-pressed="${this._activeTab === 'edit' ? 'true' : 'false'}"
            >Edit</button
            ><button
              type="button"
              class="card-editor-seg-btn${this._activeTab === 'changes' ? ' is-active' : ''}"
              data-action="tab-changes"
              aria-pressed="${this._activeTab === 'changes' ? 'true' : 'false'}"
              ${canChanges ? '' : html`disabled`}
            >Changes</button>
          </div>
          <button
            type="button"
            class="card-editor-btn card-editor-save"
            data-action="save"
            title="Save document (⌘S / Ctrl+S)"
            ${saveDisabled ? html`disabled` : ''}
          >${this._saving ? 'Saving…' : 'Save'}</button>
          ${
            this._canExpand
              ? html`<button
                  type="button"
                  class="card-editor-icon-btn card-editor-expand"
                  data-action="toggle-expand"
                  aria-label="${
                    this._expanded ? 'Return to side-by-side split' : 'Expand editor full width'
                  }"
                  aria-pressed="${this._expanded ? 'true' : 'false'}"
                  title="${
                    this._expanded ? 'Return to side-by-side split' : 'Expand editor full width'
                  }"
                ><spl-icon
                    icon-name="${this._expanded ? 'collapse' : 'expand'}"
                    data-size="small"
                    data-padding="none"
                    decorative
                  ></spl-icon></button>`
              : ''
          }
        </div>`
    );
  }

  private syncBody(): void {
    if (!this.statusEl || !this.editHostEl || !this.diffHostEl) return;

    if (this._loading) {
      this.statusEl.hidden = false;
      this.statusEl.className = 'card-editor-status is-loading';
      render(this.statusEl, html`<p role="status">Loading document…</p>`);
      this.editHostEl.hidden = true;
      this.diffHostEl.hidden = true;
      return;
    }

    if (this._error !== null) {
      this.statusEl.hidden = false;
      this.statusEl.className = 'card-editor-status is-error';
      render(this.statusEl, html`<p role="alert">${this._error}</p>`);
      this.editHostEl.hidden = true;
      this.diffHostEl.hidden = true;
      return;
    }

    if (!this._loaded) {
      this.statusEl.hidden = true;
      this.editHostEl.hidden = true;
      this.diffHostEl.hidden = true;
      return;
    }

    this.statusEl.hidden = true;
    const isEdit = this._activeTab === 'edit';
    this.editHostEl.hidden = !isEdit;
    this.diffHostEl.hidden = isEdit;
  }

  // ---- Events ----------------------------------------------------------------

  private readonly handleClick = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>('button[data-action]');
    if (!button || !this.headerEl?.contains(button) || button.disabled) return;
    const action = button.dataset.action;
    if (action === 'close') {
      this.dispatchEvent(
        new CustomEvent(EDITOR_CLOSE_REQUEST_EVENT, { bubbles: true, composed: true })
      );
    } else if (action === 'tab-edit') {
      this.setTab('edit');
    } else if (action === 'tab-changes') {
      this.setTab('changes');
    } else if (action === 'save') {
      this.requestSave();
    } else if (action === 'toggle-expand') {
      this.dispatchEvent(
        new CustomEvent(EDITOR_EXPAND_TOGGLE_EVENT, { bubbles: true, composed: true })
      );
    }
  };

  private readonly handleEditorContentChange = (event: Event): void => {
    if (this.applyingContent || !this._loaded) return;
    const detail = (event as CustomEvent<{ content?: string }>).detail;
    const next = typeof detail?.content === 'string' ? detail.content : this.editorEl?.getContent();
    if (typeof next !== 'string') return;
    const wasDirty = this.isDirty;
    const wasChanges = this.canViewChanges;
    this._currentContent = next;
    const nowDirty = this.isDirty;
    const nowChanges = this.canViewChanges;
    if (wasDirty !== nowDirty) this.emitDirtyChange(nowDirty);
    if (wasDirty !== nowDirty || wasChanges !== nowChanges) {
      this.paintHeader();
    }
  };

  private emitDirtyChange(dirty: boolean): void {
    this.dispatchEvent(
      new CustomEvent<{ dirty: boolean }>(EDITOR_DIRTY_CHANGE_EVENT, {
        detail: { dirty },
        bubbles: true,
        composed: true,
      })
    );
  }
}

defineElement('spl-card-editor-pane', CardEditorPane);

declare global {
  interface HTMLElementTagNameMap {
    'spl-card-editor-pane': CardEditorPane;
  }
}
