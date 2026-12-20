/// <reference lib="dom" />
import {
  createLazyLoader,
  createReadyGate,
  createStatus,
  defineElement,
  hydrate,
  isReadonly,
  lineBreakOf,
  moveToolbarFocus,
  type ReadyGate,
  reportError,
  setToolbarTabStop,
  STATUS_MESSAGES,
} from '@stillpointlab/common-format';
import { html, render } from '@stillpointlab/common-format/html';

import { editorStyles } from './editor.styles';
import { codeHighlighting } from './highlight';
import { DEFAULT_INDENT, indentText, resolveIndent } from './indent';
import { loadVimKeymapExtension } from './keymap-loaders';
import { loadLanguage } from './language';
import { normalModeKeymap, tabBinding } from './normal-keymap';
import { codeEditorTheme } from './theme';

import type { EditorIndent } from './indent';
import type { indentLess, indentMore, insertTab } from '@codemirror/commands';
import type { indentUnit } from '@codemirror/language';
import type { Compartment, EditorSelection, EditorState, Extension, Prec } from '@codemirror/state';
import type { EditorView, keymap } from '@codemirror/view';
import type { EditorElement } from '@stillpointlab/common-format';
import type { SafeHtml } from '@stillpointlab/common-format/html';
import type { basicSetup } from 'codemirror';

export type EditorKeymapMode = 'normal' | 'vim';
export type EditorKeymapModeStatus = 'applied' | 'unsupported';

export interface EditorKeymapModeResult {
  requestedMode: EditorKeymapMode;
  activeMode: EditorKeymapMode;
  status: EditorKeymapModeStatus;
  reason?: string;
}

export interface EditorKeymapModeChangeDetail extends EditorKeymapModeResult {}

const KEYMAP_MODES: readonly EditorKeymapMode[] = ['normal', 'vim'];
const SUPPORTED_KEYMAP_MODES: readonly EditorKeymapMode[] = ['normal', 'vim'];

const keymapModeLabels: Record<EditorKeymapMode, string> = {
  normal: 'Normal',
  vim: 'Vim',
};

const parseKeymapMode = (value: string | null): EditorKeymapMode | null => {
  return KEYMAP_MODES.includes(value as EditorKeymapMode) ? (value as EditorKeymapMode) : null;
};

/**
 * A drag that carries files is refused: CodeMirror would read a dropped file whole
 * and type its text in. Returning true makes CodeMirror skip its own handling and
 * cancel the event, so the browser does not open the file either, and `none` says
 * no drop can be made here; the event still bubbles to the host. A drag of text
 * carries no files and is left to CodeMirror.
 */
const refuseFiles = (event: DragEvent): boolean => {
  const data = event.dataTransfer;
  if (!data || !Array.from(data.types ?? []).includes('Files')) return false;
  data.dropEffect = 'none';
  return true;
};

// The heavy CodeMirror modules are dynamically imported on connect (see loadEngine),
// so this bag holds the constructors/values once they're available.
interface EditorModules {
  EditorView: typeof EditorView;
  EditorSelection: typeof EditorSelection;
  EditorState: typeof EditorState;
  Compartment: typeof Compartment;
  Prec: typeof Prec;
  keymap: typeof keymap;
  indentMore: typeof indentMore;
  indentLess: typeof indentLess;
  insertTab: typeof insertTab;
  indentUnit: typeof indentUnit;
  basicSetup: typeof basicSetup;
  /** The code's colours, under the `--spl-code-*` properties (`highlight.ts`). */
  highlighting: Extension;
}

// The engine's modules: imported on first connect and shared by every instance.
const loadEngine = createLazyLoader(async (): Promise<EditorModules> => {
  const [viewModule, stateModule, commandModule, codemirrorModule, languageModule] =
    await Promise.all([
      import('@codemirror/view'),
      import('@codemirror/state'),
      import('@codemirror/commands'),
      import('codemirror'),
      import('@codemirror/language'),
    ]);
  return {
    EditorView: viewModule.EditorView,
    EditorSelection: stateModule.EditorSelection,
    EditorState: stateModule.EditorState,
    Compartment: stateModule.Compartment,
    Prec: stateModule.Prec,
    keymap: viewModule.keymap,
    indentMore: commandModule.indentMore,
    indentLess: commandModule.indentLess,
    insertTab: commandModule.insertTab,
    indentUnit: languageModule.indentUnit,
    basicSetup: codemirrorModule.basicSetup,
    highlighting: codeHighlighting(languageModule),
  };
});

/**
 * A CodeMirror-based code editor web component: `<code-editor>`. It mirrors the
 * `<md-editor>` contract so the host can drive either interchangeably —
 * `setContent`/`getContent` strings, a `content-change` CustomEvent on every edit,
 * and a `readonly` attribute — plus a `language` attribute that selects syntax
 * highlighting. `basicSetup` provides line numbers and sensible editing defaults.
 * `keymap-mode` selects normal or Vim keyboard behavior and returns explicit
 * unsupported results for invalid modes.
 */
export class CodeEditor extends HTMLElement implements EditorElement {
  private view: EditorView | null = null;
  // Settled once the view exists with the current content, language and keymap mode.
  private readonly ready: ReadyGate = createReadyGate(this);
  // True while setContent replaces the doc, so the change is not reported as an edit.
  private applyingContent = false;
  // The text as set, or as last edited: what getContent() returns at any point in
  // the lifecycle. Unedited text is returned verbatim; CodeMirror joins lines with
  // "\n", so an edit is read back with the line break of the text as set.
  private _content = '';
  private lineBreak = '\n';
  // Loading until the engine arrives; failed if it could not load.
  private phase: 'loading' | 'loaded' | 'failed' = 'loading';
  private _shadowRoot: ShadowRoot;
  private modules: EditorModules | null = null;
  private languageCompartment: Compartment | null = null;
  private readonlyCompartment: Compartment | null = null;
  private keymapModeCompartment: Compartment | null = null;
  private indentCompartment: Compartment | null = null;
  // The unit in force: read when content is set or an attribute changes, never at an edit.
  private indent: EditorIndent = DEFAULT_INDENT;
  private activeKeymapMode: EditorKeymapMode = 'normal';
  private vimKeymapExtension: Extension | null = null;
  private vimKeymapLoad: Promise<Extension> | null = null;

  static get observedAttributes() {
    return ['readonly', 'language', 'keymap-mode', 'indent', 'indent-default'];
  }

  constructor() {
    super();
    this._shadowRoot = this.attachShadow({ mode: 'open' });
  }

  connectedCallback() {
    if (!parseKeymapMode(this.getAttribute('keymap-mode'))) this.reflectKeymapMode();
    // A failed load is retried on the next connection.
    if (this.phase === 'failed') this.phase = 'loading';
    this.render();
    this.hydrateView();
  }

  /** Load the engine (shared, once) and build this connection's view. */
  private hydrateView() {
    hydrate(this.ready, {
      load: loadEngine,
      build: (modules) => this.buildView(modules),
      fail: (error) => {
        reportError('Failed to load code editor', error);
        this.phase = 'failed';
        this.render();
      },
    });
  }

  disconnectedCallback() {
    this.view?.destroy();
    this.view = null;
    this.ready.begin();
  }

  whenReady(): Promise<void> {
    return this.ready.whenReady();
  }

  attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null) {
    if (oldValue === newValue) return;
    if (name === 'keymap-mode') {
      // Before the view exists the mode is only recorded; hydration applies it.
      const cycle = this.view ? this.ready.begin() : null;
      void this.applyKeymapModeFromAttribute(newValue).then(() => {
        if (cycle !== null) this.ready.settle(cycle);
      });
      return;
    }
    if (name === 'indent' || name === 'indent-default') {
      this.readIndent();
      return;
    }
    if (!this.view) return;
    if (name === 'readonly') {
      this.updateReadOnlyState(newValue === 'true');
    } else if (name === 'language') {
      const cycle = this.ready.begin();
      void this.updateLanguage(newValue).then(() => this.ready.settle(cycle));
    }
  }

  private buildView(modules: EditorModules): Promise<void> | void {
    this.modules = modules;
    if (this.phase !== 'loaded') {
      this.phase = 'loaded';
      this.render();
    }

    const mount = this._shadowRoot.querySelector('.code-editor-content') as HTMLElement | null;
    if (!mount) {
      throw new Error('Code editor mount element not found');
    }

    const { EditorView, EditorState, Compartment, Prec, basicSetup, highlighting } = this.modules;

    this.languageCompartment = new Compartment();
    this.readonlyCompartment = new Compartment();
    this.keymapModeCompartment = new Compartment();
    this.indentCompartment = new Compartment();
    this.indent = resolveIndent(
      this._content,
      this.getAttribute('indent'),
      this.getAttribute('indent-default')
    );
    // CodeMirror reflects the read-only state as aria-readonly on its content element.
    const readonly = isReadonly(this);
    if (readonly) {
      this.activeKeymapMode = 'normal';
      this.reflectKeymapMode();
    }

    const state = EditorState.create({
      doc: this._content,
      extensions: [
        basicSetup,
        // Over the default style `basicSetup` falls back to.
        highlighting,
        codeEditorTheme(EditorView),
        this.languageCompartment.of([]),
        this.readonlyCompartment.of(this.readonlyExtensions(readonly)),
        this.indentCompartment.of(this.modules.indentUnit.of(indentText(this.indent))),
        Prec.highest(
          this.keymapModeCompartment.of(this.keymapModeExtensions(this.activeKeymapMode))
        ),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) this.handleContentChange();
        }),
        EditorView.domEventHandlers({
          dragenter: refuseFiles,
          dragover: refuseFiles,
          drop: refuseFiles,
        }),
      ],
    });

    this.view = new EditorView({ state, parent: mount });

    // Resolve the initial language and keymap mode once the view exists; the
    // element is ready once both have been applied (the vim keymap is a lazy
    // import of its own, so the toolbar can lag the view).
    const language = this.getAttribute('language');
    return Promise.all([
      language ? this.updateLanguage(language) : undefined,
      this.applyKeymapModeFromAttribute(this.getAttribute('keymap-mode')),
    ]).then(() => undefined);
  }

  private readonlyExtensions(readonly: boolean): Extension {
    const { EditorState, EditorView } = this.modules!;
    return [EditorState.readOnly.of(readonly), EditorView.editable.of(!readonly)];
  }

  private handleContentChange() {
    if (!this.view || this.applyingContent) return; // a setContent, not an edit
    const { doc } = this.view.state;
    const content = doc.sliceString(0, doc.length, this.lineBreak);
    this._content = content;
    this.dispatchEvent(new CustomEvent('content-change', { detail: { content } }));
  }

  private updateReadOnlyState(readonly: boolean) {
    if (!this.view || !this.readonlyCompartment) return;
    if (readonly && this.activeKeymapMode !== 'normal') {
      void this.setKeymapMode('normal');
    }
    this.view.dispatch({
      effects: this.readonlyCompartment.reconfigure(this.readonlyExtensions(readonly)),
    });
    this.syncToolbar();
  }

  private keymapModeExtensions(mode: EditorKeymapMode): Extension {
    if (mode === 'vim') return this.vimKeymapExtension ?? [];
    const { EditorSelection, keymap, indentMore, indentLess, insertTab, indentUnit } =
      this.modules!;
    const tab = tabBinding({
      indentMore,
      indentLess,
      insertTab,
      indentsWithTab: (view) => view.state.facet(indentUnit) === '\t',
    });
    return keymap.of(normalModeKeymap(EditorSelection, tab));
  }

  /**
   * One step of indentation as the editor has it: `'tab'`, or 2, 4 or 8 spaces.
   * It is the host's word (`indent`), else read from the text when content was
   * last set, else the host's default for the file (`indent-default`), else 2.
   */
  getIndent(): EditorIndent {
    return this.indent;
  }

  /** Read the unit again, from the attributes and the text as it stands, and give it to the view. */
  private readIndent() {
    const indent = resolveIndent(
      this._content,
      this.getAttribute('indent'),
      this.getAttribute('indent-default')
    );
    if (indent === this.indent) return;
    this.indent = indent;
    if (!this.view || !this.indentCompartment || !this.modules) return;
    this.view.dispatch({
      effects: this.indentCompartment.reconfigure(this.modules.indentUnit.of(indentText(indent))),
    });
  }

  private async loadKeymapModeExtension(mode: EditorKeymapMode): Promise<Extension> {
    if (mode === 'normal') return [];
    if (mode === 'vim') {
      this.vimKeymapLoad ??= loadVimKeymapExtension();
      this.vimKeymapExtension = await this.vimKeymapLoad;
      return this.vimKeymapExtension;
    }
    return [];
  }

  getSupportedKeymapModes(): readonly EditorKeymapMode[] {
    return isReadonly(this) ? ['normal'] : SUPPORTED_KEYMAP_MODES;
  }

  getKeymapMode(): EditorKeymapMode {
    return this.activeKeymapMode;
  }

  async setKeymapMode(mode: EditorKeymapMode | string): Promise<EditorKeymapModeResult> {
    const parsedMode = parseKeymapMode(mode);

    if (!parsedMode) {
      const result: EditorKeymapModeResult = {
        requestedMode: this.activeKeymapMode,
        activeMode: this.activeKeymapMode,
        status: 'unsupported',
        reason: 'invalid-mode',
      };
      this.reflectKeymapMode();
      return result;
    }

    const requestedMode = parsedMode;

    if (isReadonly(this) && requestedMode !== 'normal') {
      const result: EditorKeymapModeResult = {
        requestedMode,
        activeMode: this.activeKeymapMode,
        status: 'unsupported',
        reason: 'readonly',
      };
      this.reflectKeymapMode();
      return result;
    }

    if (!SUPPORTED_KEYMAP_MODES.includes(requestedMode)) {
      const result: EditorKeymapModeResult = {
        requestedMode,
        activeMode: this.activeKeymapMode,
        status: 'unsupported',
        reason: 'not-supported',
      };
      this.reflectKeymapMode();
      return result;
    }

    try {
      await this.loadKeymapModeExtension(requestedMode);
    } catch (err) {
      if (requestedMode === 'vim') this.vimKeymapLoad = null;
      reportError(`Failed to load ${requestedMode} keymap mode`, err);
      this.reflectKeymapMode();
      return {
        requestedMode,
        activeMode: this.activeKeymapMode,
        status: 'unsupported',
        reason: 'load-failed',
      };
    }

    const previousMode = this.activeKeymapMode;
    this.activeKeymapMode = requestedMode;
    this.reflectKeymapMode();
    this.reconfigureKeymapMode();
    this.syncToolbar();

    const result: EditorKeymapModeResult = {
      requestedMode,
      activeMode: this.activeKeymapMode,
      status: 'applied',
    };

    if (previousMode !== this.activeKeymapMode) {
      this.dispatchEvent(
        new CustomEvent<EditorKeymapModeChangeDetail>('keymap-mode-change', {
          detail: result,
        })
      );
    }

    return result;
  }

  private async applyKeymapModeFromAttribute(value: string | null) {
    const parsedMode = parseKeymapMode(value);
    if (!parsedMode) {
      this.reflectKeymapMode();
      return;
    }
    await this.setKeymapMode(parsedMode);
  }

  private reconfigureKeymapMode() {
    if (!this.view || !this.keymapModeCompartment) return;
    this.view.dispatch({
      effects: this.keymapModeCompartment.reconfigure(
        this.keymapModeExtensions(this.activeKeymapMode)
      ),
    });
  }

  private reflectKeymapMode() {
    if (this.getAttribute('keymap-mode') !== this.activeKeymapMode) {
      this.setAttribute('keymap-mode', this.activeKeymapMode);
    }
  }

  private async updateLanguage(name: string | null) {
    if (!this.view || !this.languageCompartment) return;
    const extension = await loadLanguage(name);
    // The view may have been torn down while awaiting the grammar.
    if (!this.view || !this.languageCompartment) return;
    this.view.dispatch({ effects: this.languageCompartment.reconfigure(extension) });
  }

  getContent(): string {
    return this._content;
  }

  setContent(content: string) {
    this._content = content;
    this.lineBreak = lineBreakOf(content);
    this.readIndent();
    if (this.view) {
      this.applyingContent = true;
      try {
        this.view.dispatch({
          changes: { from: 0, to: this.view.state.doc.length, insert: content },
        });
      } finally {
        this.applyingContent = false;
      }
    }
  }

  override focus() {
    this.view?.focus();
  }

  private handleToolbarClick(event: Event) {
    const button = event.target instanceof HTMLElement ? event.target.closest('button') : null;
    const mode = parseKeymapMode(button?.getAttribute('data-keymap-mode') ?? null);
    if (!mode || button?.hasAttribute('disabled')) return;
    void this.setKeymapMode(mode);
    this.view?.focus();
  }

  private renderToolbar(): SafeHtml | null {
    if (this.phase !== 'loaded' || isReadonly(this)) return null;
    const supportedModes = new Set(this.getSupportedKeymapModes());

    return html`
      <div class="code-editor-toolbar" role="toolbar" aria-label="Editor keyboard mode">
        <div class="code-editor-keymap-toggle" role="group" aria-label="Keyboard mode">
          ${KEYMAP_MODES.map((mode) => {
            const selected = this.activeKeymapMode === mode;
            const supported = supportedModes.has(mode);
            return html`<button
              type="button"
              class="code-editor-keymap-button${selected ? ' is-active' : ''}"
              data-keymap-mode="${mode}"
              aria-pressed="${selected ? 'true' : 'false'}"
              title="${supported ? `${keymapModeLabels[mode]} keyboard mode` : `${keymapModeLabels[mode]} keyboard mode is not supported yet`}"
              ${supported ? '' : 'disabled'}
            >${keymapModeLabels[mode]}</button>`;
          })}
        </div>
      </div>
    `;
  }

  private syncToolbar() {
    const existingToolbar = this._shadowRoot.querySelector('.code-editor-toolbar');
    existingToolbar?.remove();

    const toolbar = this.renderToolbar();
    if (!toolbar) return;

    const content = this._shadowRoot.querySelector('.code-editor-content, .spl-status');
    const holder = document.createElement('div');
    render(holder, toolbar);
    content?.before(...holder.childNodes);
    this.bindToolbarEvents();
  }

  private bindToolbarEvents() {
    const toolbar = this._shadowRoot.querySelector<HTMLElement>('.code-editor-toolbar');
    if (!toolbar) return;
    toolbar.addEventListener('click', (event) => this.handleToolbarClick(event));
    // One tab stop, on the active mode; arrow keys, Home and End move between modes.
    const items = () => [...toolbar.querySelectorAll<HTMLElement>('.code-editor-keymap-button')];
    setToolbarTabStop(
      items(),
      toolbar.querySelector<HTMLElement>('.code-editor-keymap-button.is-active')
    );
    toolbar.addEventListener('keydown', (event) => moveToolbarFocus(event, items()));
  }

  private render() {
    const body = this.phase === 'loaded' ? html`<div class="code-editor-content"></div>` : '';
    render(
      this._shadowRoot,
      html`
      <style></style>
      <div class="code-editor-container">${this.renderToolbar()}${body}</div>
    `
    );
    this._shadowRoot.querySelector('style')!.textContent = editorStyles;
    if (this.phase !== 'loaded') {
      this._shadowRoot.querySelector('.code-editor-container')?.append(this.status());
    }
    this.bindToolbarEvents();
  }

  /** The placeholder shown while loading, or after the engine failed to load. */
  private status(): HTMLElement {
    return this.phase === 'failed'
      ? createStatus('error', STATUS_MESSAGES.editorFailed)
      : createStatus('loading', STATUS_MESSAGES.loading);
  }
}

defineElement('code-editor', CodeEditor);
