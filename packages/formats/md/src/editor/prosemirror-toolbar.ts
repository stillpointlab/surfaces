import './md-icon';

import {
  createSwitch,
  dismissOnOutside,
  moveToolbarFocus,
  RAW_VIEW_LABEL,
  setToolbarTabStop,
  type SwitchHandle,
} from '@stillpointlab/common-format';
import { html, render } from '@stillpointlab/common-format/html';

import type { SafeHtml } from '@stillpointlab/common-format/html';
import type { Schema } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';

export interface ToolbarCommand {
  execute: () => void;
  isActive?: () => boolean;
  isEnabled?: () => boolean;
}

const MAX_TABLE_ROWS = 8;
const MAX_TABLE_COLS = 8;

// Small helper for an inline icon glyph (md-icon renders inline SVG colored via
// currentColor, so it works inside the editor's shadow root).
function icon(name: string): SafeHtml {
  return html`<md-icon icon-name="${name}" data-size="small" aria-hidden="true"></md-icon>`;
}

export class ProseMirrorToolbar {
  private container: HTMLElement;
  private view: EditorView;
  private schema: Schema;
  private commands: Map<string, ToolbarCommand> = new Map();

  // Set by the editor; parameterized actions that don't fit the parameterless
  // command registry.
  tableInsertHandler?: (rows: number, cols: number) => void;
  linkHandler?: (url: string) => void;

  private inTable = false;
  // While read-only every command, popover trigger and the raw toggle is disabled.
  private isReadOnly = false;
  private disposeDismiss?: () => void;
  private rawSwitch: SwitchHandle | null = null;
  private resizeObserver?: ResizeObserver;
  private toolbarEl: HTMLElement | null = null;

  constructor(container: HTMLElement, view: EditorView, schema: Schema) {
    this.container = container;
    this.view = view;
    this.schema = schema;
  }

  registerCommand(name: string, command: ToolbarCommand): void {
    this.commands.set(name, command);
  }

  render(): void {
    render(this.container, this.generateHTML());
    this.labelControls();
    this.mountRawSwitch();
    this.setupEventListeners();
    this.setupKeyboard();
    this.setupDismissListeners();
    this.setupOverflow();
  }

  /** Disable (or restore) every control; the editor calls this with its `readonly` state. */
  setReadOnly(readonly: boolean): void {
    this.isReadOnly = readonly;
    if (readonly) this.closeAllPopovers();
    this.updateState();
  }

  updateState(): void {
    this.inTable = this.isCursorInTable();

    const buttons = this.container.querySelectorAll<HTMLButtonElement>('.toolbar-button');
    buttons.forEach((btn) => {
      const commandName = btn.dataset.command;
      const command = commandName ? this.commands.get(commandName) : undefined;

      const active = Boolean(command?.isActive?.());
      btn.classList.toggle('is-active', active);
      // Top-level toggle commands (bold, lists, blockquote…) expose their state.
      if (command?.isActive && !btn.classList.contains('menu-item')) {
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
      btn.disabled = this.isReadOnly || (command?.isEnabled ? !command.isEnabled() : false);
    });

    this.syncTabStop();

    this.updateHeadingLabel();
    this.updateTableTrigger();
  }

  private updateHeadingLabel(): void {
    const label = this.container.querySelector('.dropdown-label');
    if (!label) return;

    const { $from } = this.view.state.selection;
    const parent = $from.parent;

    if (parent.type === this.schema.nodes.heading) {
      label.textContent = `H${parent.attrs.level}`;
    } else {
      label.textContent = 'Paragraph';
    }
  }

  private updateTableTrigger(): void {
    const trigger = this.container.querySelector('[data-popover="table"]');
    if (!trigger) return;
    trigger.classList.toggle('is-active', this.inTable);
  }

  private isCursorInTable(): boolean {
    const { $from } = this.view.state.selection;
    for (let depth = $from.depth; depth > 0; depth--) {
      if ($from.node(depth).type.name === 'table') return true;
    }
    return false;
  }

  private generateHTML(): SafeHtml {
    return html`
      <div class="prosemirror-editor-toolbar" role="toolbar" aria-label="Formatting">
        ${this.generateFormattingGroup()}
        ${this.generateHeadingGroup()}
        ${this.generateListGroup()}
        ${this.generateBlockGroup()}
        ${this.generateInsertGroup()}
        ${this.generateOverflowGroup()}
        <div class="toolbar-spacer"></div>
        ${this.generateViewGroup()}
      </div>
    `;
  }

  private generateFormattingGroup(): SafeHtml {
    return html`
      <div class="toolbar-group">
        <button class="toolbar-button" data-command="toggleBold" title="Bold (Ctrl+B)">
          ${icon('bold')}
        </button>
        <button class="toolbar-button" data-command="toggleItalic" title="Italic (Ctrl+I)">
          ${icon('italic')}
        </button>
        <div class="toolbar-menu">
          <button class="toolbar-button" data-popover="format-overflow" title="More formatting">
            ${icon('more-horizontal')}
          </button>
          <div class="toolbar-popover" data-popover-panel="format-overflow">
            <button class="toolbar-button menu-item" data-command="toggleStrike" title="Strikethrough">
              ${icon('strikethrough')}<span class="menu-item-label">Strikethrough</span>
            </button>
            <button class="toolbar-button menu-item" data-command="toggleCode" title="Inline Code (Ctrl+\`)">
              ${icon('code')}<span class="menu-item-label">Inline code</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private generateHeadingGroup(): SafeHtml {
    const headingItems = [1, 2, 3, 4, 5, 6].map(
      (level) => html`
        <button class="toolbar-button menu-item" data-command="setHeading${level}">
          <span class="menu-item-label heading-opt h${level}">Heading ${level}</span>
        </button>`
    );

    return html`
      <div class="toolbar-group">
        <div class="toolbar-menu">
          <button class="toolbar-button toolbar-dropdown" data-popover="heading" title="Paragraph style">
            <span class="dropdown-label">Paragraph</span>
            ${icon('chevron-down')}
          </button>
          <div class="toolbar-popover" data-popover-panel="heading">
            <button class="toolbar-button menu-item" data-command="setParagraph">
              <span class="menu-item-label">Paragraph</span>
            </button>
            ${headingItems}
          </div>
        </div>
      </div>
    `;
  }

  private generateListGroup(): SafeHtml {
    return html`
      <div class="toolbar-group">
        <button class="toolbar-button" data-command="toggleBulletList" title="Bullet List (Tab/Shift-Tab to indent)">
          ${icon('list-bulleted')}
        </button>
        <button class="toolbar-button" data-command="toggleOrderedList" title="Numbered List (Tab/Shift-Tab to indent)">
          ${icon('list-numbered')}
        </button>
      </div>
    `;
  }

  private generateBlockGroup(): SafeHtml {
    return html`
      <div class="toolbar-group" data-collapsible>
        <button class="toolbar-button" data-command="toggleCodeBlock" title="Code Block">
          ${icon('code-block')}
        </button>
        <button class="toolbar-button" data-command="toggleBlockquote" title="Blockquote">
          ${icon('quote')}
        </button>
      </div>
    `;
  }

  private generateInsertGroup(): SafeHtml {
    return html`
      <div class="toolbar-group">
        <div class="toolbar-menu" data-collapsible>
          <button class="toolbar-button" data-popover="table" title="Table">
            ${icon('table')}
          </button>
          <div class="toolbar-popover toolbar-popover-grid" data-popover-panel="table-insert">
            <div class="table-grid">${this.generateGridCells()}</div>
            <div class="table-grid-label">Insert table</div>
          </div>
          <div class="toolbar-popover" data-popover-panel="table-edit">
            <button class="toolbar-button menu-item" data-command="addRowAbove">
              ${icon('arrow-up')}<span class="menu-item-label">Insert row above</span>
            </button>
            <button class="toolbar-button menu-item" data-command="addRowBelow">
              ${icon('arrow-down')}<span class="menu-item-label">Insert row below</span>
            </button>
            <button class="toolbar-button menu-item" data-command="addColumnBefore">
              ${icon('arrow-left')}<span class="menu-item-label">Insert column before</span>
            </button>
            <button class="toolbar-button menu-item" data-command="addColumnAfter">
              ${icon('arrow-right')}<span class="menu-item-label">Insert column after</span>
            </button>
            <div class="menu-divider"></div>
            <button class="toolbar-button menu-item" data-command="deleteRow">
              ${icon('trash')}<span class="menu-item-label">Delete row</span>
            </button>
            <button class="toolbar-button menu-item" data-command="deleteColumn">
              ${icon('trash')}<span class="menu-item-label">Delete column</span>
            </button>
            <button class="toolbar-button menu-item" data-command="deleteTable">
              ${icon('trash')}<span class="menu-item-label">Delete table</span>
            </button>
          </div>
        </div>
        <div class="toolbar-menu">
          <button class="toolbar-button" data-popover="link" title="Add Link (Ctrl+K)">
            ${icon('link')}
          </button>
          <div class="toolbar-popover toolbar-popover-link" data-popover-panel="link">
            <input type="text" class="link-input" placeholder="https://example.com" />
            <button class="link-submit" type="button">Add</button>
          </div>
        </div>
      </div>
    `;
  }

  private generateGridCells(): SafeHtml[] {
    const cells: SafeHtml[] = [];
    for (let r = 1; r <= MAX_TABLE_ROWS; r++) {
      for (let c = 1; c <= MAX_TABLE_COLS; c++) {
        cells.push(html`<span class="grid-cell" data-row="${r}" data-col="${c}"></span>`);
      }
    }
    return cells;
  }

  // Shown only when the toolbar is too narrow to fit everything; holds the
  // lower-priority tools (blocks + table) that get hidden in compact mode.
  private generateOverflowGroup(): SafeHtml {
    return html`
      <div class="toolbar-menu toolbar-overflow">
        <button class="toolbar-button" data-popover="overflow" title="More tools">
          ${icon('dots-vertical')}
        </button>
        <div class="toolbar-popover" data-popover-panel="overflow">
          <button class="toolbar-button menu-item" data-command="toggleCodeBlock" title="Code Block">
            ${icon('code-block')}<span class="menu-item-label">Code block</span>
          </button>
          <button class="toolbar-button menu-item" data-command="toggleBlockquote" title="Blockquote">
            ${icon('quote')}<span class="menu-item-label">Blockquote</span>
          </button>
          <button class="toolbar-button menu-item" data-command="insertTableDefault" title="Insert Table">
            ${icon('table')}<span class="menu-item-label">Insert table</span>
          </button>
        </div>
      </div>
    `;
  }

  private generateViewGroup(): SafeHtml {
    return html`
      <div class="toolbar-group">
        <label class="toggle-label">${RAW_VIEW_LABEL}</label>
        <span class="raw-switch-slot"></span>
      </div>
    `;
  }

  private setupEventListeners(): void {
    // Delegated click handling for all toolbar buttons (commands + popover triggers).
    this.container.querySelectorAll<HTMLButtonElement>('.toolbar-button').forEach((button) => {
      button.addEventListener('click', (e) => {
        e.preventDefault();
        const btn = e.currentTarget as HTMLButtonElement;

        const popover = btn.dataset.popover;
        if (popover) {
          this.handlePopoverTrigger(popover);
          return;
        }

        const commandName = btn.dataset.command;
        if (!commandName) return;

        const command = this.commands.get(commandName);
        if (command && command.execute) {
          command.execute();
          this.updateState();
        }

        // A command closes any open popover (menu items run from inside one).
        this.closeAllPopovers();
      });
    });

    this.setupGridListeners();
    this.setupLinkListeners();
  }

  private setupGridListeners(): void {
    const grid = this.container.querySelector('.table-grid');
    const label = this.container.querySelector('.table-grid-label');
    if (!grid || !label) return;

    const cells = grid.querySelectorAll<HTMLElement>('.grid-cell');

    const highlight = (rows: number, cols: number) => {
      cells.forEach((cell) => {
        const r = Number(cell.dataset.row);
        const c = Number(cell.dataset.col);
        cell.classList.toggle('highlighted', r <= rows && c <= cols);
      });
      label.textContent = `${rows} × ${cols}`;
    };

    const reset = () => {
      cells.forEach((cell) => cell.classList.remove('highlighted'));
      label.textContent = 'Insert table';
    };

    cells.forEach((cell) => {
      cell.addEventListener('mouseover', () => {
        highlight(Number(cell.dataset.row), Number(cell.dataset.col));
      });
      cell.addEventListener('click', () => {
        const rows = Number(cell.dataset.row);
        const cols = Number(cell.dataset.col);
        this.tableInsertHandler?.(rows, cols);
        this.closeAllPopovers();
        reset();
      });
    });

    grid.addEventListener('mouseleave', reset);
  }

  private setupLinkListeners(): void {
    const input = this.container.querySelector<HTMLInputElement>('.link-input');
    const submit = this.container.querySelector<HTMLButtonElement>('.link-submit');
    if (!input || !submit) return;

    const apply = () => {
      const url = input.value.trim();
      if (url) this.linkHandler?.(url);
      input.value = '';
      this.closeAllPopovers();
    };

    submit.addEventListener('click', (e) => {
      e.preventDefault();
      apply();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        apply();
      }
    });
  }

  private setupDismissListeners(): void {
    this.disposeDismiss?.();
    this.disposeDismiss = dismissOnOutside(
      // The open popover's menu (its trigger and panel) counts as inside.
      () =>
        [...this.container.querySelectorAll('.toolbar-popover.is-open')].map((panel) =>
          panel.closest('.toolbar-menu')
        ),
      {
        isOpen: () => this.hasOpenPopover(),
        close: (reason) => {
          this.closeAllPopovers();
          if (reason === 'escape') this.view.focus();
        },
      }
    );
  }

  /** Name icon-only buttons and mark popover triggers for assistive technology. */
  private labelControls(): void {
    this.container.querySelectorAll<HTMLButtonElement>('.toolbar-button').forEach((button) => {
      const hasVisibleName = button.querySelector('.menu-item-label, .dropdown-label');
      if (button.title && !hasVisibleName) button.setAttribute('aria-label', button.title);
      const popover = button.dataset.popover;
      if (popover) {
        button.setAttribute('aria-haspopup', popover === 'link' ? 'dialog' : 'menu');
        button.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /** The raw toggle: on while editing rich text (label and sense unchanged for now). */
  /** The "Raw Text" switch: off in the rich view, usable even while read-only. */
  private mountRawSwitch(): void {
    const slot = this.container.querySelector('.raw-switch-slot');
    if (!slot) return;
    this.rawSwitch = createSwitch({
      label: RAW_VIEW_LABEL,
      checked: false,
      onToggle: () => {
        this.commands.get('viewMarkdown')?.execute();
        // The editor switches views and replaces this toolbar.
        return false;
      },
    });
    this.rawSwitch.element.classList.add('markdown-toggle');
    slot.replaceWith(this.rawSwitch.element);
  }

  /** Arrow keys, Home and End move between the visible top-level controls. */
  private setupKeyboard(): void {
    const toolbar = this.container.querySelector<HTMLElement>('.prosemirror-editor-toolbar');
    toolbar?.addEventListener('keydown', (event) => {
      if ((event.target as Element).closest('.toolbar-popover')) return;
      moveToolbarFocus(event, this.focusItems());
    });
    this.syncTabStop();
  }

  /** Keep one tab stop among the visible top-level controls; hidden ones get none. */
  private syncTabStop(): void {
    const items = this.focusItems();
    for (const control of this.topLevelControls()) {
      if (!items.includes(control)) control.tabIndex = -1;
    }
    setToolbarTabStop(
      items,
      items.find((item) => item.tabIndex === 0)
    );
  }

  private topLevelControls(): HTMLElement[] {
    const toolbar = this.container.querySelector<HTMLElement>('.prosemirror-editor-toolbar');
    if (!toolbar) return [];
    return [...toolbar.querySelectorAll<HTMLElement>('.toolbar-button, .spl-switch')].filter(
      (control) => !control.closest('.toolbar-popover')
    );
  }

  /** The top-level controls a keyboard user moves between, in order. */
  private focusItems(): HTMLElement[] {
    const toolbar = this.container.querySelector<HTMLElement>('.prosemirror-editor-toolbar');
    const compact = toolbar?.classList.contains('is-compact') ?? false;
    // Compact mode hides the collapsible groups and shows the overflow menu.
    return this.topLevelControls().filter((control) =>
      compact ? !control.closest('[data-collapsible]') : !control.closest('.toolbar-overflow')
    );
  }

  /** Open the link popover (e.g. from the Mod-k keyboard shortcut). */
  openLinkPopover(): void {
    if (this.isReadOnly) return;
    this.openPopover('link');
  }

  // Collapse lower-priority tools into the overflow menu when the toolbar is too
  // narrow to show everything on one row.
  private setupOverflow(): void {
    this.toolbarEl = this.container.querySelector('.prosemirror-editor-toolbar');
    if (!this.toolbarEl) return;
    // Without ResizeObserver (older engines, DOM shims) the overflow is still
    // computed once; it just does not follow later resizes.
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.updateOverflow());
      this.resizeObserver.observe(this.container);
    }
    this.updateOverflow();
  }

  private updateOverflow(): void {
    const toolbar = this.toolbarEl;
    if (!toolbar) return;

    // Always measure in the expanded state, then collapse if the content
    // overflows. Both happen in one synchronous frame, so the intermediate
    // expanded state never paints (no flicker) and the decision can't get stuck.
    toolbar.classList.remove('is-compact');
    if (toolbar.scrollWidth > toolbar.clientWidth + 1) {
      toolbar.classList.add('is-compact');
    }
    // Controls shown or hidden by the change join or leave the keyboard order.
    this.syncTabStop();
  }

  private handlePopoverTrigger(name: string): void {
    // The table trigger swaps between insert (grid) and in-table editing menus.
    const target = name === 'table' ? (this.inTable ? 'table-edit' : 'table-insert') : name;
    const panel = this.getPanel(target);
    if (!panel) return;

    if (panel.classList.contains('is-open')) {
      this.closeAllPopovers();
    } else {
      this.openPopover(target);
    }
  }

  private openPopover(name: string): void {
    this.closeAllPopovers();
    const panel = this.getPanel(name);
    if (!panel) return;
    panel.classList.add('is-open');
    // The table trigger opens either table panel.
    const trigger = name.startsWith('table') ? 'table' : name;
    this.container
      .querySelector(`[data-popover="${trigger}"]`)
      ?.setAttribute('aria-expanded', 'true');

    if (name === 'link') {
      const input = panel.querySelector<HTMLInputElement>('.link-input');
      input?.focus();
    }
  }

  private getPanel(name: string): HTMLElement | null {
    return this.container.querySelector<HTMLElement>(`[data-popover-panel="${name}"]`);
  }

  private hasOpenPopover(): boolean {
    return this.container.querySelector('.toolbar-popover.is-open') !== null;
  }

  private closeAllPopovers(): void {
    this.container
      .querySelectorAll('.toolbar-popover.is-open')
      .forEach((panel) => panel.classList.remove('is-open'));
    this.container
      .querySelectorAll('[data-popover][aria-expanded="true"]')
      .forEach((trigger) => trigger.setAttribute('aria-expanded', 'false'));
  }

  destroy(): void {
    this.disposeDismiss?.();
    this.disposeDismiss = undefined;
    this.resizeObserver?.disconnect();
    this.commands.clear();
  }
}
