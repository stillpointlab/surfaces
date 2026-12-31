/// <reference lib="dom" />
/**
 * The board's dialogs: settings, new card, title and tags (phase 7 spec
 * board-dialogs; moved from Context Manager's task board page with their ids,
 * copy and behaviour), the new task window, move to stage and confirmations. Each is a `<modal-dialog>` made once and kept in a
 * container the board repaints around, so a board refresh behind an open
 * dialog leaves it, its inputs and its focus alone. Every change is an op the
 * host answers; the dialogs know no endpoints.
 */
import '@stillpointlab/modal-dialog-component';

import { reportError, requestOp } from '@stillpointlab/common-format/app';
import { html, render } from '@stillpointlab/common-format/html';

import { slugifyTaskId, TASKS_ID_MAX_LENGTH, TASKS_TITLE_MAX_LENGTH } from '../paths.js';

import type {
  SharedTaskKindDescriptor,
  SharedTaskManifestEditOp,
  SharedTasksManifestColumn,
  SharedTasksNavStage,
} from '../types.js';
import type { TaskBoardOps } from './task-board.js';
import type { SafeHtml } from '@stillpointlab/common-format/html';
import type { ModalDialog } from '@stillpointlab/modal-dialog-component';

/** What the settings dialog edits: the manifest slice a board state carries. */
export interface BoardSettingsSnapshot {
  /** The board's own name; absent when it has none. */
  label?: string;
  columns: SharedTasksManifestColumn[];
  kinds: SharedTaskKindDescriptor[];
  defaultColumn: string;
  doneColumn: string;
}

/** A new card of a kind that starts from its template, as its "+ New" button names it. */
export interface NewCardRequest {
  boardPath: string;
  kind: string;
  kindDir: string;
}

/** Where the new task window puts its card, and the kinds it offers. */
export interface NewTaskRequest {
  boardPath: string;
  /** In the order shown; one alone is not offered as a choice. */
  kinds: readonly SharedTaskKindDescriptor[];
}

/**
 * The creatable kinds, by how a card of each is started. One with no template is
 * written in the new task window; one with a template starts from it, by title.
 */
export function creatableKinds(kinds: readonly SharedTaskKindDescriptor[]): {
  written: SharedTaskKindDescriptor[];
  templated: SharedTaskKindDescriptor[];
} {
  const creatable = kinds.filter((kind) => kind.creatable);
  return {
    written: creatable.filter((kind) => kind.template === undefined),
    templated: creatable.filter((kind) => kind.template !== undefined),
  };
}

/** The words on whatever opens the new task window for these kinds. */
export function newTaskLabel(written: readonly SharedTaskKindDescriptor[]): string {
  return `+ New ${written.length === 1 ? written[0]!.id : 'task'}`;
}

/** What the window needs of the body's editor: `<md-editor>`, or the plain field's wrapper. */
interface BodyEditor {
  getContent(): string;
  setContent(content: string): void;
}

/** Destination options for the compact "Move to stage…" dialog. */
export interface MoveToStageRequest {
  path: string;
  cardTitle: string;
  stages: readonly SharedTasksNavStage[];
  columns: readonly SharedTasksManifestColumn[];
  currentPointer: { stage: number; phase: number } | null;
  defaultColumn: string;
  /** Current column id of the card when on a board; falls back to `defaultColumn`. */
  currentColumn?: string | null;
  /** Called with the chosen destination when the user confirms the move. */
  onConfirm: (target: { boardPath: string; column: string }) => void;
}

/** Options for the board's reusable `<modal-dialog>` confirmation prompt. */
export interface ConfirmDialogRequest {
  title: string;
  message: string;
  /** Optional list of repo paths (e.g. files linking to a moved card). */
  paths?: readonly string[];
  /** Optional secondary help copy beneath the message or path list. */
  help?: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** Which button receives initial focus (defaults to `'cancel'` for safety). */
  defaultFocus?: 'confirm' | 'cancel';
}

type Notify = (message: string, type: 'info' | 'success' | 'warning' | 'error') => void;

const settingsHtml = (): SafeHtml => html`
  <div slot="body">
    <p class="form-help">
      Changes rewrite <code>tasks.yaml</code> locally and ride your next check-in.
      <strong>Ids are permanent</strong> — labels rename freely; renaming an id is a repository-level
      edit (see <code>docs/guides/tasks-id-rename.md</code>).
    </p>
    <div class="form-field">
      <label>
        <span class="form-label">Title</span>
        <input type="text" class="form-input" id="board-settings-title" maxlength="${TASKS_TITLE_MAX_LENGTH}" placeholder="Tasks" autocomplete="off" />
      </label>
      <p class="form-help">Shown in the top bar, page titles and check-ins. Leave it empty for “Tasks”.</p>
    </div>
    <div class="form-field">
      <span class="form-label">Columns</span>
      <div class="board-settings-list" id="board-settings-columns"></div>
      <div class="board-settings-add-line">
        <input type="text" class="form-input" id="board-settings-add-column-label" maxlength="40" placeholder="New column label" autocomplete="off" />
        <input type="text" class="form-input board-settings-add-id" id="board-settings-add-column-id" maxlength="${TASKS_ID_MAX_LENGTH}" placeholder="id" autocomplete="off" autocapitalize="none" spellcheck="false" />
        <button type="button" class="button button-secondary" id="board-settings-add-column">Add column</button>
      </div>
    </div>
    <div class="form-field">
      <span class="form-label">Kinds</span>
      <div class="board-settings-list" id="board-settings-kinds"></div>
      <div class="board-settings-add-line">
        <input type="text" class="form-input" id="board-settings-add-kind-label" maxlength="40" placeholder="New kind label" autocomplete="off" />
        <input type="text" class="form-input board-settings-add-id" id="board-settings-add-kind-id" maxlength="${TASKS_ID_MAX_LENGTH}" placeholder="id" autocomplete="off" autocapitalize="none" spellcheck="false" />
        <button type="button" class="button button-secondary" id="board-settings-add-kind">Add kind</button>
      </div>
      <p class="form-help">A new kind's cards live in its own folder (a “memo” kind uses <code>memos/</code>) and create from a simple stub.</p>
    </div>
    <div class="form-field board-settings-pickers">
      <label>
        <span class="form-label">New cards land in</span>
        <select class="form-input" id="board-settings-default"></select>
      </label>
      <label>
        <span class="form-label">Done column</span>
        <select class="form-input" id="board-settings-done"></select>
      </label>
    </div>
    <p class="form-message" id="board-settings-status" role="status" hidden></p>
  </div>
  <div slot="footer">
    <button class="button button-primary" id="close-board-settings">Done</button>
  </div>`;

const newCardHtml = (): SafeHtml => html`
  <div slot="body">
    <p id="new-brief-description">
      Creates a brief from the repository's brief template in this board's briefs folder. It stays
      local until you check it in.
    </p>
    <div class="form-field">
      <label class="form-label" for="new-brief-title">Title</label>
      <input type="text" class="form-input" id="new-brief-title" maxlength="200" placeholder="My new brief" data-autofocus />
      <p class="form-help">
        Shown on the card and stored as YAML frontmatter. The file name is derived from it.
      </p>
    </div>
  </div>
  <div slot="footer">
    <button class="button button-secondary" id="cancel-new-brief">Cancel</button>
    <button class="button button-primary" id="confirm-new-brief">Create</button>
  </div>`;

const newTaskHtml = (): SafeHtml => html`
  <div slot="body">
    <fieldset class="new-task-kinds" id="new-task-kinds">
      <legend class="form-label">Kind</legend>
      <div class="new-task-kind-options" id="new-task-kind-options"></div>
    </fieldset>
    <div class="form-field">
      <label class="form-label" for="new-task-title">Title (optional)</label>
      <input type="text" class="form-input" id="new-task-title" maxlength="200" autocomplete="off" placeholder="Taken from the first line of the body" data-autofocus />
    </div>
    <div class="form-field">
      <span class="form-label" id="new-task-body-label">Body</span>
      <div class="new-task-editor" id="new-task-editor" role="group" aria-labelledby="new-task-body-label"></div>
    </div>
    <p class="form-help">Stays local until you check it in.</p>
    <p class="form-message error" id="new-task-error" role="alert" hidden></p>
  </div>
  <div slot="footer">
    <button type="button" class="button button-secondary" id="cancel-new-task">Cancel</button>
    <button type="button" class="button button-primary" id="confirm-new-task">Create</button>
  </div>`;

const newTaskKindsHtml = (
  kinds: readonly SharedTaskKindDescriptor[],
  group: string,
  selected: string
): SafeHtml =>
  html`${kinds.map(
    (kind) =>
      html`<label class="new-task-kind"><input type="radio" name="${group}" value="${kind.id}" ${kind.id === selected ? html`checked` : html``} /><span>${kind.label}</span></label>`
  )}`;

const titleHtml = (): SafeHtml => html`
  <div slot="body">
    <div class="form-field">
      <label class="form-label" for="set-title-input">Title</label>
      <input type="text" class="form-input" id="set-title-input" maxlength="200" data-autofocus />
      <p class="form-help">Stored as YAML frontmatter. Leave blank to remove the title.</p>
    </div>
  </div>
  <div slot="footer">
    <button class="button button-secondary" id="cancel-set-title">Cancel</button>
    <button class="button button-primary" id="confirm-set-title">Save</button>
  </div>`;

const tagsHtml = (): SafeHtml => html`
  <div slot="body">
    <p>
      Tags come from the registry in <code>tasks.yaml</code>. Adding a new one writes it into the
      registry (local until check-in).
    </p>
    <ul id="tag-options" class="tag-options"></ul>
    <div class="form-field tag-add-row">
      <input type="text" class="form-input" id="new-tag-input" maxlength="60" placeholder="Add a new tag…" />
      <button class="button button-secondary" id="add-new-tag" type="button">Add</button>
    </div>
  </div>
  <div slot="footer">
    <button class="button button-secondary" id="cancel-set-tags">Cancel</button>
    <button class="button button-primary" id="confirm-set-tags">Save</button>
  </div>`;

const moveToStageHtml = (): SafeHtml => html`
  <div slot="body">
    <p class="form-help" id="move-stage-summary"></p>
    <div class="form-field">
      <label class="form-label" for="move-stage-select">Stage</label>
      <select class="form-input" id="move-stage-select" data-autofocus></select>
    </div>
    <div class="form-field">
      <label class="form-label" for="move-phase-select">Phase</label>
      <select class="form-input" id="move-phase-select"></select>
    </div>
    <div class="form-field">
      <label class="form-label" for="move-column-select">Column</label>
      <select class="form-input" id="move-column-select"></select>
    </div>
  </div>
  <div slot="footer">
    <button class="button button-secondary" id="cancel-move-stage">Cancel</button>
    <button class="button button-primary" id="confirm-move-stage">Move</button>
  </div>`;

const columnRowHtml = (column: SharedTasksManifestColumn): SafeHtml => html`
  <div class="board-settings-row" data-id="${column.id}">
    <div class="board-settings-row-line">
      <code class="board-settings-id" title="Ids are permanent — see the rename guide">${column.id}</code>
      <input type="text" class="form-input" data-role="label" maxlength="40" value="${column.label}" aria-label="Label for ${column.id}" />
      <button type="button" class="board-settings-remove" data-action="remove" aria-label="Remove column ${column.id}" title="Removable only when no card is in this column">×</button>
    </div>
    <input type="text" class="form-input board-settings-description" data-role="description" maxlength="200" value="${column.description ?? ''}" placeholder="Description (optional)" aria-label="Description for ${column.id}" />
  </div>`;

const kindRowHtml = (kind: SharedTaskKindDescriptor): SafeHtml => html`
  <div class="board-settings-row" data-id="${kind.id}">
    <div class="board-settings-row-line">
      <code class="board-settings-id" title="Ids are permanent — see the rename guide">${kind.id}</code>
      <input type="text" class="form-input" data-role="label" maxlength="40" value="${kind.label}" aria-label="Label for ${kind.id}" />
      <input type="text" class="form-input board-settings-badge" data-role="badge" maxlength="4" value="${kind.badge}" aria-label="Badge for ${kind.id}" />
      <label class="board-settings-creatable" title="Offer this kind on the + New menu">
        <input type="checkbox" data-role="creatable" ${kind.creatable ? html`checked` : html``} aria-label="Creatable ${kind.id}" />
        + New
      </label>
      <button type="button" class="board-settings-remove" data-action="remove" aria-label="Remove kind ${kind.id}" title="Removable only when its folder holds no files (${kind.dir}/)">×</button>
    </div>
  </div>`;

const columnOptionsHtml = (columns: SharedTasksManifestColumn[], selected: string): SafeHtml =>
  html`${columns.map(
    (column) =>
      html`<option value="${column.id}" ${column.id === selected ? html`selected` : html``}>${column.label} (${column.id})</option>`
  )}`;

const tagOptionsHtml = (registry: string[], selected: Set<string>): SafeHtml =>
  html`${registry.map(
    (tag) => html`
      <li>
        <label class="tag-option">
          <input type="checkbox" data-tag="${tag}" ${selected.has(tag.toLowerCase()) ? html`checked` : html``} />
          <span>${tag}</span>
        </label>
      </li>`
  )}`;

/** A dialog made once, with its body and footer. */
function makeDialog(id: string, title: string, body: SafeHtml): ModalDialog {
  const dialog = document.createElement('modal-dialog') as ModalDialog;
  dialog.id = id;
  dialog.setAttribute('title', title);
  render(dialog, body);
  return dialog;
}

/** Radio groups are the document's, so each window's has a name of its own. */
let newTaskWindows = 0;

/**
 * The board's dialogs and the container that holds them. The board asks for
 * each one; every op goes out through `board`, the element its host answers.
 */
export class BoardDialogs {
  /** Kept as the board's last child across every repaint. */
  readonly container: HTMLElement;

  private readonly settings: ModalDialog;
  private readonly newCard: ModalDialog;
  private readonly newTask: ModalDialog;
  private readonly title: ModalDialog;
  private readonly tags: ModalDialog;
  private readonly moveStage: ModalDialog;
  private readonly confirmDialog: ModalDialog;

  /** The settings dialog's manifest slice: from the board on open, then from each reply. */
  private current: BoardSettingsSnapshot | null = null;
  private busy = false;
  private confirming = false;

  private pendingCard: NewCardRequest | null = null;
  private pendingTask: NewTaskRequest | null = null;
  private readonly taskKindGroup = `new-task-kind-${(newTaskWindows += 1)}`;
  /** The kind last chosen, kept for the next card. */
  private taskKind: string | null = null;
  private taskBody: BodyEditor | null = null;
  /** The draft a create was sent for: a reply for one since cancelled leaves the window alone. */
  private taskDraft = 0;
  private creatingTask = false;
  private pendingTitlePath: string | null = null;
  private pendingTagsPath: string | null = null;
  private pendingMove: MoveToStageRequest | null = null;

  constructor(
    private readonly board: HTMLElement,
    private readonly notify: Notify
  ) {
    this.container = document.createElement('div');
    this.container.className = 'board-dialogs';
    this.settings = makeDialog('board-settings-dialog', 'Board settings', settingsHtml());
    this.newCard = makeDialog('new-brief-dialog', 'New brief', newCardHtml());
    this.newTask = makeDialog('new-task-dialog', 'New task', newTaskHtml());
    this.title = makeDialog('set-title-dialog', 'Set card title', titleHtml());
    this.tags = makeDialog('set-tags-dialog', 'Card tags', tagsHtml());
    this.moveStage = makeDialog('move-stage-dialog', 'Move to stage', moveToStageHtml());
    this.confirmDialog = document.createElement('modal-dialog') as ModalDialog;
    this.confirmDialog.id = 'confirm-dialog';
    this.container.append(
      this.settings,
      this.newCard,
      this.newTask,
      this.title,
      this.tags,
      this.moveStage,
      this.confirmDialog
    );
    this.wireSettings();
    this.wireNewCard();
    this.wireNewTask();
    this.wireTitle();
    this.wireTags();
    this.wireMoveToStage();
  }

  private find<T extends HTMLElement>(dialog: ModalDialog, id: string): T {
    return dialog.querySelector<T>(`#${id}`)!;
  }

  // ---- Settings (spec tasks_edit #9) ---------------------------------------

  /** Open the settings dialog on a manifest slice. */
  openSettings(snapshot: BoardSettingsSnapshot): void {
    this.current = snapshot;
    this.setStatus('', false);
    this.renderSettings();
    this.settings.open();
  }

  private setStatus(message: string, isError: boolean): void {
    const status = this.find(this.settings, 'board-settings-status');
    status.textContent = message;
    status.hidden = message === '';
    status.classList.toggle('error', isError);
  }

  private renderSettings(): void {
    const current = this.current;
    if (!current) return;
    this.find<HTMLInputElement>(this.settings, 'board-settings-title').value = current.label ?? '';
    render(
      this.find(this.settings, 'board-settings-columns'),
      html`${current.columns.map(columnRowHtml)}`
    );
    render(
      this.find(this.settings, 'board-settings-kinds'),
      html`${current.kinds.map(kindRowHtml)}`
    );
    render(
      this.find(this.settings, 'board-settings-default'),
      columnOptionsHtml(current.columns, current.defaultColumn)
    );
    render(
      this.find(this.settings, 'board-settings-done'),
      columnOptionsHtml(current.columns, current.doneColumn)
    );
  }

  /**
   * One manifest edit, one in flight at a time. A refusal (a column that still
   * holds cards, an unpatchable shape) shows the host's message, which carries
   * what the board cannot know, and the rows snap back to the truth.
   */
  private async runEdit(edit: SharedTaskManifestEditOp): Promise<boolean> {
    if (this.busy) return false;
    this.busy = true;
    const res = await requestOp<TaskBoardOps, 'edit-manifest'>(this.board, {
      type: 'edit-manifest',
      edit,
    });
    this.busy = false;
    if (!res.ok) {
      this.setStatus(res.message || 'Could not change the board settings.', true);
      this.renderSettings();
      return false;
    }
    const { manifest } = res;
    this.current = {
      ...(manifest.label !== undefined ? { label: manifest.label } : {}),
      columns: manifest.columns,
      kinds: manifest.kinds,
      defaultColumn: manifest.defaultColumn,
      doneColumn: manifest.doneColumn,
    };
    this.renderSettings();
    this.setStatus('Saved — local until you check it in.', false);
    return true;
  }

  private wireSettings(): void {
    const title = this.find<HTMLInputElement>(this.settings, 'board-settings-title');
    title.addEventListener('change', () => {
      const label = title.value.trim();
      if (label === (this.current?.label ?? '')) return this.renderSettings();
      void this.runEdit({ op: 'set-label', label });
    });

    const columnsList = this.find(this.settings, 'board-settings-columns');
    const kindsList = this.find(this.settings, 'board-settings-kinds');

    // Inline edits: change fires on blur or Enter.
    const onListChange = (event: Event): void => {
      const input = event.target as HTMLInputElement;
      const row = input.closest<HTMLElement>('.board-settings-row');
      const id = row?.dataset.id;
      const current = this.current;
      if (!row || !id || !current) return;
      const role = input.dataset.role;
      if (columnsList.contains(row)) {
        const column = current.columns.find((candidate) => candidate.id === id);
        if (!column) return;
        if (role === 'label') {
          const label = input.value.trim();
          if (label === '' || label === column.label) return this.renderSettings();
          void this.runEdit({ op: 'update-column', id, label });
        } else if (role === 'description') {
          const description = input.value.trim();
          if (description === (column.description ?? '')) return;
          void this.runEdit({ op: 'update-column', id, description });
        }
        return;
      }
      const kind = current.kinds.find((candidate) => candidate.id === id);
      if (!kind) return;
      if (role === 'label') {
        const label = input.value.trim();
        if (label === '' || label === kind.label) return this.renderSettings();
        void this.runEdit({ op: 'update-kind', id, label });
      } else if (role === 'badge') {
        const badge = input.value.trim();
        if (badge === '' || badge === kind.badge) return this.renderSettings();
        void this.runEdit({ op: 'update-kind', id, badge });
      } else if (role === 'creatable') {
        void this.runEdit({ op: 'update-kind', id, creatable: input.checked });
      }
    };
    columnsList.addEventListener('change', onListChange);
    kindsList.addEventListener('change', onListChange);

    // Removals: the host owns the emptiness rule; its refusal names the counts.
    const onListClick = (event: Event): void => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-action="remove"]');
      const row = button?.closest<HTMLElement>('.board-settings-row');
      const id = row?.dataset.id;
      if (!button || !row || !id) return;
      void this.runEdit(
        columnsList.contains(row) ? { op: 'remove-column', id } : { op: 'remove-kind', id }
      );
    };
    columnsList.addEventListener('click', onListClick);
    kindsList.addEventListener('click', onListClick);

    // Adds: the id follows the label until it is edited, then is permanent.
    const wireAdd = (
      prefix: 'column' | 'kind',
      buildEdit: (id: string, label: string) => SharedTaskManifestEditOp
    ): void => {
      const labelInput = this.find<HTMLInputElement>(
        this.settings,
        `board-settings-add-${prefix}-label`
      );
      const idInput = this.find<HTMLInputElement>(this.settings, `board-settings-add-${prefix}-id`);
      labelInput.addEventListener('input', () => {
        if (idInput.dataset.touched !== '1') idInput.value = slugifyTaskId(labelInput.value);
      });
      idInput.addEventListener('input', () => {
        idInput.dataset.touched = '1';
      });
      this.find(this.settings, `board-settings-add-${prefix}`).addEventListener('click', () => {
        const label = labelInput.value.trim();
        const id = idInput.value.trim();
        if (label === '' || id === '') {
          this.setStatus('Give the new entry a label and an id.', true);
          return;
        }
        void this.runEdit(buildEdit(id, label)).then((done) => {
          if (!done) return;
          labelInput.value = '';
          idInput.value = '';
          delete idInput.dataset.touched;
        });
      });
    };
    wireAdd('column', (id, label) => ({ op: 'add-column', id, label }));
    wireAdd('kind', (id, label) => ({ op: 'add-kind', id, label }));

    const defaultSelect = this.find<HTMLSelectElement>(this.settings, 'board-settings-default');
    const doneSelect = this.find<HTMLSelectElement>(this.settings, 'board-settings-done');
    defaultSelect.addEventListener('change', () => {
      void this.runEdit({ op: 'set-default-column', id: defaultSelect.value });
    });
    doneSelect.addEventListener('change', () => {
      void this.runEdit({ op: 'set-done-column', id: doneSelect.value });
    });

    this.find(this.settings, 'close-board-settings').addEventListener('click', () =>
      this.settings.close()
    );
  }

  // ---- New card --------------------------------------------------------------

  /** Open the new-card dialog for one kind with a template. */
  openNewCard(request: NewCardRequest): void {
    this.pendingCard = request;
    const { kind } = request;
    // One dialog serves every such kind, so every word of it is written
    // here rather than fixed for whichever kind came first.
    this.newCard.setAttribute('title', `New ${kind}`);
    const article = /^[aeiou]/.test(kind) ? 'an' : 'a';
    this.find(this.newCard, 'new-brief-description').textContent =
      `Creates ${article} ${kind} from the repository's ${kind} template in this board's ${request.kindDir} folder. It stays local until you check it in.`;
    const input = this.find<HTMLInputElement>(this.newCard, 'new-brief-title');
    input.value = '';
    input.placeholder = `My new ${kind}`;
    this.syncNewCardConfirm();
    this.newCard.open();
  }

  /** A card's file name is derived from its title: nothing to create without one. */
  private syncNewCardConfirm(): void {
    const confirm = this.find<HTMLButtonElement>(this.newCard, 'confirm-new-brief');
    const disabled =
      this.find<HTMLInputElement>(this.newCard, 'new-brief-title').value.trim() === '';
    confirm.disabled = disabled;
    confirm.classList.toggle('disabled', disabled);
  }

  private wireNewCard(): void {
    const input = this.find<HTMLInputElement>(this.newCard, 'new-brief-title');
    input.addEventListener('input', () => this.syncNewCardConfirm());
    this.syncNewCardConfirm();
    this.find(this.newCard, 'cancel-new-brief').addEventListener('click', () =>
      this.newCard.close()
    );
    this.find(this.newCard, 'confirm-new-brief').addEventListener('click', () => {
      const request = this.pendingCard;
      const title = input.value.trim();
      if (!title) return;
      this.newCard.close();
      if (request === null) return;
      void (async () => {
        const res = await requestOp<TaskBoardOps, 'create-card'>(this.board, {
          type: 'create-card',
          boardPath: request.boardPath,
          title,
          kind: request.kind,
        });
        if (!res.ok) {
          reportError('Failed to create card', res);
          this.notify(res.message || `Could not create the ${request.kind}.`, 'error');
          return;
        }
        this.notify(`Created “${res.card.frontmatterTitle ?? res.card.title}”.`, 'success');
      })();
    });
  }

  // ---- New task ----------------------------------------------------------------

  /**
   * Open the new task window. What was written stays when it is closed with Escape
   * or its ×, and shows when it opens again; Cancel and a created card clear it.
   */
  openNewTask(request: NewTaskRequest): void {
    const { kinds } = request;
    if (kinds.length === 0) return;
    this.pendingTask = request;
    const kept = kinds.find((kind) => kind.id === this.taskKind);
    const selected = (kept ?? kinds.find((kind) => kind.id === 'seed') ?? kinds[0]!).id;
    this.taskKind = selected;
    this.newTask.setAttribute('title', kinds.length === 1 ? `New ${selected}` : 'New task');
    this.find(this.newTask, 'new-task-kinds').hidden = kinds.length === 1;
    render(
      this.find(this.newTask, 'new-task-kind-options'),
      newTaskKindsHtml(kinds, this.taskKindGroup, selected)
    );
    this.taskBody ??= this.makeTaskBody();
    this.syncNewTaskConfirm();
    this.newTask.open();
  }

  /**
   * The body's field: `<md-editor>` where the page has it, as the app's page does. The
   * bare elements do not load it (see the README's entries), and get a plain field.
   */
  private makeTaskBody(): BodyEditor {
    const holder = this.find(this.newTask, 'new-task-editor');
    if (customElements.get('md-editor') !== undefined) {
      const editor = document.createElement('md-editor') as HTMLElement & BodyEditor;
      editor.addEventListener('content-change', () => this.syncNewTaskConfirm());
      holder.append(editor);
      return editor;
    }
    const field = document.createElement('textarea');
    field.className = 'form-input';
    field.setAttribute('aria-labelledby', 'new-task-body-label');
    field.addEventListener('input', () => this.syncNewTaskConfirm());
    holder.append(field);
    return {
      getContent: () => field.value,
      setContent: (content) => {
        field.value = content;
      },
    };
  }

  /** The card is named from its title or its body: nothing to create without either. */
  private syncNewTaskConfirm(): void {
    const confirm = this.find<HTMLButtonElement>(this.newTask, 'confirm-new-task');
    const title = this.find<HTMLInputElement>(this.newTask, 'new-task-title').value;
    const empty = title.trim() === '' && (this.taskBody?.getContent() ?? '').trim() === '';
    const disabled = this.creatingTask || empty;
    confirm.disabled = disabled;
    confirm.classList.toggle('disabled', disabled);
  }

  private showNewTaskError(message: string): void {
    const error = this.find(this.newTask, 'new-task-error');
    error.textContent = message;
    error.hidden = message === '';
    // It is the last line of a body that may scroll.
    if (message !== '') error.scrollIntoView?.({ block: 'nearest' });
  }

  private clearNewTask(): void {
    this.taskDraft += 1;
    this.creatingTask = false;
    this.find<HTMLInputElement>(this.newTask, 'new-task-title').value = '';
    this.taskBody?.setContent('');
    this.showNewTaskError('');
    this.syncNewTaskConfirm();
  }

  /** Ask for the card. The window stays until it exists, so a refusal loses nothing written. */
  private async createTask(): Promise<void> {
    const request = this.pendingTask;
    const kind = this.taskKind;
    if (request === null || kind === null || this.creatingTask) return;
    const title = this.find<HTMLInputElement>(this.newTask, 'new-task-title').value.trim();
    const body = this.taskBody?.getContent() ?? '';
    if (title === '' && body.trim() === '') return;
    const draft = this.taskDraft;
    this.creatingTask = true;
    this.showNewTaskError('');
    this.syncNewTaskConfirm();
    const res = await requestOp<TaskBoardOps, 'create-card'>(this.board, {
      type: 'create-card',
      boardPath: request.boardPath,
      kind,
      ...(title === '' ? {} : { title }),
      ...(body.trim() === '' ? {} : { body }),
    });
    const current = draft === this.taskDraft;
    if (!res.ok) {
      reportError('Failed to create card', res);
      const message = res.message || `Could not create the ${kind}.`;
      if (current) {
        this.creatingTask = false;
        this.showNewTaskError(message);
        this.syncNewTaskConfirm();
      }
      if (!current || !this.newTask.isOpen) this.notify(message, 'error');
      return;
    }
    if (current) {
      this.newTask.close();
      this.clearNewTask();
    }
    this.notify(`Created “${res.card.frontmatterTitle ?? res.card.title}”.`, 'success');
  }

  private wireNewTask(): void {
    this.find(this.newTask, 'new-task-title').addEventListener('input', () =>
      this.syncNewTaskConfirm()
    );
    this.find(this.newTask, 'new-task-kind-options').addEventListener('change', (event) => {
      this.taskKind = (event.target as HTMLInputElement).value;
    });
    this.find(this.newTask, 'cancel-new-task').addEventListener('click', () => {
      this.newTask.close();
      this.clearNewTask();
    });
    this.find(this.newTask, 'confirm-new-task').addEventListener(
      'click',
      () => void this.createTask()
    );
  }

  // ---- Title -------------------------------------------------------------------

  /** Open the title dialog on the title the card shows. */
  openTitle(path: string, currentTitle: string): void {
    this.pendingTitlePath = path;
    const input = this.find<HTMLInputElement>(this.title, 'set-title-input');
    input.value = currentTitle;
    this.title.open();
    input.select();
  }

  private wireTitle(): void {
    const input = this.find<HTMLInputElement>(this.title, 'set-title-input');
    this.find(this.title, 'cancel-set-title').addEventListener('click', () => this.title.close());
    this.find(this.title, 'confirm-set-title').addEventListener('click', () => {
      const path = this.pendingTitlePath;
      const trimmed = input.value.trim();
      this.title.close();
      if (path === null) return;
      void (async () => {
        const res = await requestOp<TaskBoardOps, 'set-title'>(this.board, {
          type: 'set-title',
          path,
          title: trimmed === '' ? null : trimmed,
        });
        if (!res.ok) {
          reportError('Failed to set the card title', res);
          this.notify(res.message || 'Could not set the card title.', 'error');
          return;
        }
        this.notify(trimmed ? 'Title updated.' : 'Title removed.', 'success');
      })();
    });
  }

  // ---- Tags --------------------------------------------------------------------

  /** Open the tags dialog on the registry, the card's tags checked. */
  openTags(path: string, currentTags: string[], registry: string[]): void {
    this.pendingTagsPath = path;
    this.renderTagOptions(registry, new Set(currentTags.map((tag) => tag.toLowerCase())));
    this.find<HTMLInputElement>(this.tags, 'new-tag-input').value = '';
    this.tags.open();
  }

  private renderTagOptions(registry: string[], selected: Set<string>): void {
    render(this.find(this.tags, 'tag-options'), tagOptionsHtml(registry, selected));
  }

  private checkedTags(): string[] {
    return [
      ...this.find(this.tags, 'tag-options').querySelectorAll<HTMLInputElement>('input:checked'),
    ].map((input) => input.dataset.tag ?? '');
  }

  private wireTags(): void {
    const newTag = this.find<HTMLInputElement>(this.tags, 'new-tag-input');
    // A new tag goes into the registry at once; the card's tags wait for Save.
    this.find(this.tags, 'add-new-tag').addEventListener('click', () => {
      const tag = newTag.value.trim();
      if (!tag) return;
      void (async () => {
        const res = await requestOp<TaskBoardOps, 'add-tag'>(this.board, { type: 'add-tag', tag });
        if (!res.ok) {
          reportError('Failed to add the tag', res);
          this.notify(res.message || 'Could not add the tag.', 'error');
          return;
        }
        // The fresh registry, the checks kept and the new tag checked.
        const selected = new Set(this.checkedTags().map((checked) => checked.toLowerCase()));
        selected.add(tag.toLowerCase());
        this.renderTagOptions(res.tags, selected);
        newTag.value = '';
      })();
    });
    this.find(this.tags, 'cancel-set-tags').addEventListener('click', () => this.tags.close());
    this.find(this.tags, 'confirm-set-tags').addEventListener('click', () => {
      const path = this.pendingTagsPath;
      const tags = this.checkedTags();
      this.tags.close();
      if (path === null) return;
      void (async () => {
        const res = await requestOp<TaskBoardOps, 'set-tags'>(this.board, {
          type: 'set-tags',
          path,
          tags,
        });
        if (!res.ok) {
          reportError('Failed to set the card tags', res);
          this.notify(res.message || 'Could not set the card tags.', 'error');
          return;
        }
        this.notify('Tags updated.', 'success');
      })();
    });
  }

  // ---- Move to stage… ----------------------------------------------------------

  /** Open the compact Stage / Phase / Column picker dialog for cross-stage or backlog promotion. */
  openMoveToStage(request: MoveToStageRequest): void {
    const stages = request.stages.filter((stage) => stage.phases.length > 0);
    if (stages.length === 0 || request.columns.length === 0) {
      this.notify('No destination stage is available.', 'warning');
      return;
    }
    this.pendingMove = { ...request, stages };
    this.find(this.moveStage, 'move-stage-summary').textContent =
      `Move “${request.cardTitle}” to another stage and phase (local until check-in).`;

    const pointer = request.currentPointer;
    const defaultStage =
      (pointer && stages.find((stage) => stage.stage === pointer.stage)?.stage) ??
      stages[stages.length - 1]!.stage;

    const stageSelect = this.find<HTMLSelectElement>(this.moveStage, 'move-stage-select');
    render(
      stageSelect,
      html`${stages.map(
        (stage) =>
          html`<option value="${stage.stage}" ${stage.stage === defaultStage ? html`selected` : html``}>Stage ${stage.stage}${pointer?.stage === stage.stage ? ' ★' : ''}</option>`
      )}`
    );
    stageSelect.value = String(defaultStage);
    this.renderMovePhases(defaultStage);

    const colSelect = this.find<HTMLSelectElement>(this.moveStage, 'move-column-select');
    const preferredCol =
      request.currentColumn && request.columns.some((col) => col.id === request.currentColumn)
        ? request.currentColumn
        : request.columns.some((col) => col.id === request.defaultColumn)
          ? request.defaultColumn
          : request.columns[0]!.id;
    render(
      colSelect,
      html`${request.columns.map(
        (col) =>
          html`<option value="${col.id}" ${col.id === preferredCol ? html`selected` : html``}>${col.label}</option>`
      )}`
    );
    colSelect.value = preferredCol;
    this.syncMoveConfirm();
    this.moveStage.open();
  }

  private renderMovePhases(stageNumber: number): void {
    const request = this.pendingMove;
    const phaseSelect = this.find<HTMLSelectElement>(this.moveStage, 'move-phase-select');
    if (!request) {
      render(phaseSelect, html``);
      return;
    }
    const stage = request.stages.find((candidate) => candidate.stage === stageNumber);
    const phases = stage?.phases ?? [];
    const pointer = request.currentPointer;
    const defaultPhase =
      (pointer && pointer.stage === stageNumber
        ? phases.find((phase) => phase.phase === pointer.phase)
        : undefined) ?? phases[0];

    render(
      phaseSelect,
      html`${phases.map(
        (phase) =>
          html`<option value="${phase.path}" ${phase.path === defaultPhase?.path ? html`selected` : html``}>Phase ${phase.phase}${pointer?.stage === stageNumber && pointer.phase === phase.phase ? ' ★' : ''}</option>`
      )}`
    );
    if (defaultPhase) phaseSelect.value = defaultPhase.path;
  }

  private syncMoveConfirm(): void {
    const phasePath = this.find<HTMLSelectElement>(this.moveStage, 'move-phase-select').value;
    const column = this.find<HTMLSelectElement>(this.moveStage, 'move-column-select').value;
    const confirm = this.find<HTMLButtonElement>(this.moveStage, 'confirm-move-stage');
    const disabled = phasePath === '' || column === '';
    confirm.disabled = disabled;
    confirm.classList.toggle('disabled', disabled);
  }

  private wireMoveToStage(): void {
    const stageSelect = this.find<HTMLSelectElement>(this.moveStage, 'move-stage-select');
    const phaseSelect = this.find<HTMLSelectElement>(this.moveStage, 'move-phase-select');
    const colSelect = this.find<HTMLSelectElement>(this.moveStage, 'move-column-select');

    stageSelect.addEventListener('change', () => {
      this.renderMovePhases(Number(stageSelect.value));
      this.syncMoveConfirm();
    });
    phaseSelect.addEventListener('change', () => this.syncMoveConfirm());
    colSelect.addEventListener('change', () => this.syncMoveConfirm());

    this.find(this.moveStage, 'cancel-move-stage').addEventListener('click', () =>
      this.moveStage.close()
    );
    this.find(this.moveStage, 'confirm-move-stage').addEventListener('click', () => {
      const request = this.pendingMove;
      const boardPath = phaseSelect.value;
      const column = colSelect.value;
      this.moveStage.close();
      if (!request || boardPath === '' || column === '') return;
      request.onConfirm({ boardPath, column });
    });
  }

  // ---- Confirmations (`<modal-dialog id="confirm-dialog">`) --------------------

  /**
   * Ask a confirmation question in the board's own `<modal-dialog>`. Resolves
   * `true` only when the confirm button is chosen; Cancel, Escape, or the close
   * button resolve `false`. A second prompt while one is open declines cleanly.
   */
  confirm(request: ConfirmDialogRequest): Promise<boolean> {
    if (this.confirming) return Promise.resolve(false);
    this.confirming = true;
    const dialog = this.confirmDialog;
    const focusConfirm = request.defaultFocus === 'confirm';
    const paths = request.paths ?? [];

    dialog.setAttribute('title', request.title);
    render(
      dialog,
      html`
        <div slot="body">
          <p class="confirm-message">${request.message}</p>
          ${
            paths.length > 0
              ? html`<ul class="confirm-paths">${paths.map((p) => html`<li><code>${p}</code></li>`)}</ul>`
              : html``
          }
          ${request.help ? html`<p class="form-help">${request.help}</p>` : html``}
        </div>
        <div slot="footer">
          <button
            type="button"
            class="button button-secondary"
            id="cancel-confirm"
            data-answer="cancel"
            ${!focusConfirm ? html`data-autofocus` : html``}
          >${request.cancelLabel ?? 'Cancel'}</button>
          <button
            type="button"
            class="button button-primary"
            id="accept-confirm"
            data-answer="confirm"
            ${focusConfirm ? html`data-autofocus` : html``}
          >${request.confirmLabel}</button>
        </div>`
    );

    return new Promise<boolean>((resolve) => {
      let answer = false;
      const onClick = (event: Event): void => {
        const button = (event.target as Element).closest<HTMLElement>('[data-answer]');
        if (!button) return;
        answer = button.dataset.answer === 'confirm';
        dialog.close();
      };
      const onClosed = (): void => {
        dialog.removeEventListener('click', onClick);
        dialog.removeEventListener('modal-closed', onClosed);
        this.confirming = false;
        resolve(answer);
      };
      dialog.addEventListener('click', onClick);
      dialog.addEventListener('modal-closed', onClosed);
      dialog.open();
    });
  }

  /** Ask whether to rewrite inbound markdown links pointing at a moved card's old path. */
  confirmMovedLinks(paths: readonly string[]): Promise<boolean> {
    const noun = paths.length === 1 ? 'file links' : 'files link';
    return this.confirm({
      title: 'Update links to moved card?',
      message: `${paths.length} ${noun} to this card’s old location:`,
      paths,
      help: 'Updated files stay local until you check them in.',
      confirmLabel: 'Update links',
      cancelLabel: 'Leave as is',
      defaultFocus: 'confirm',
    });
  }

  /** Ask before discarding local changes to a diverged card ("Take latest"). */
  confirmDiscardChanges(): Promise<boolean> {
    return this.confirm({
      title: 'Discard local changes?',
      message:
        'Your local draft for this card will be discarded and replaced with the latest version.',
      confirmLabel: 'Discard changes',
      cancelLabel: 'Cancel',
      defaultFocus: 'cancel',
    });
  }
}
