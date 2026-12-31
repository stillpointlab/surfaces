/// <reference lib="dom" />
/**
 * `<spl-tasks-nav>`: Row 1 of the merged Tasks header — stage tabs (`Stage N`
 * with `★` on the stage containing `current:`), a subtle separator, the
 * `Backlog` tab with its live pool count badge, `+ Stage`, optional `Boards…`
 * selector for non-stage boards, and an optional live card count readout.
 *
 * It also owns the shared `#close-dialog` and stage/phase lifecycle ops
 * (`create-stage-phase`, `set-current`, `close-candidates`, `close`) so phase
 * row menus and the `+ Phase` button invoke them without duplicating dialogs.
 */
import '@stillpointlab/modal-dialog-component';

import { createReadyGate, reportError, requestOp } from '@stillpointlab/common-format/app';
import { defineElement } from '@stillpointlab/common-format/elements';
import { html, render } from '@stillpointlab/common-format/html';

import { navStyles } from './nav.styles';

import type { TasksNavCloseCandidate, TasksNavOps } from '../elementOps.js';
import type { StageDocumentKind, StageDocuments } from '../stageDocuments.js';
import type { SharedTasksNav } from '../types.js';
import type { AppElement } from '@stillpointlab/common-format/app';
import type { SafeHtml } from '@stillpointlab/common-format/html';
import type { ModalDialog } from '@stillpointlab/modal-dialog-component';

/** The page's selection: a stage (and optional phase filter), the backlog, or a board outside the stages. */
export interface TasksNavCurrent {
  stage: number | null;
  phase: number | null;
  /** The page shows a board from the "Boards…" bucket. */
  other: boolean;
  /** The page shows the global backlog pool (`/backlog`). */
  backlog?: boolean;
  boardPath: string;
}

/** Everything the strip renders: the nav, the page's selection, and the pointer. */
export interface TasksNavState {
  nav: SharedTasksNav;
  current: TasksNavCurrent;
  /** `tasks.yaml`'s `current:` pointer, when it names a phase in the nav. */
  currentPointer: { stage: number; phase: number } | null;
  /** The pointer phase's board path: the close dialog's candidates come from it. */
  currentPointerPath: string | null;
  /** The column that means finished: its cards are not offered for a close. */
  doneColumn: string;
  /** Optional live count of items in the global backlog pool for the Backlog tab badge. */
  backlogCount?: number | null;
}

/** The URLs the strip renders and navigates to. They belong to the host. */
export interface TasksNavLinks {
  stage(stage: number): string;
  phase(stage: number, phase: number): string;
  /** The global backlog pool page (`/backlog`). */
  backlog(): string;
  /** A board from the "Boards…" bucket, by its folder path. */
  board(path: string): string;
  /** A stage's page with one of its cards open; without it the close dialog's cards are text. */
  card?(stage: number, path: string): string;
}

export type { TasksNavCloseCandidate, TasksNavOps };

/**
 * Raised (bubbling, composed, cancelable) with `{ href }`: the strip asks the
 * host to go to one of its links. A host that goes there claims it with
 * `preventDefault()`; the strip goes nowhere itself.
 */
export const NAVIGATE_EVENT = 'navigate';

/** Raised (bubbling, no detail) after Set current, which shows on a reload. */
export const RELOAD_REQUEST_EVENT = 'reload-request';

type NotificationType = 'info' | 'success' | 'warning' | 'error';

const closeDialogHtml = (): SafeHtml => html`
  <div slot="body">
    <p id="close-summary"></p>
    <p class="checkin-help">Unfinished cards to bring along (uncheck to leave them behind):</p>
    <ul id="close-cards" class="checkin-files"></ul>
    <p class="checkin-help">Not done by closing:</p>
    <ul id="close-reminder" class="close-reminder"></ul>
    <p class="form-help">
      Everything stays local (pointer edit, folder creation, card moves) until you check it in.
    </p>
  </div>
  <div slot="footer">
    <button class="button button-secondary" id="cancel-close">Cancel</button>
    <button class="button button-primary" id="confirm-close">Close</button>
  </div>`;

/**
 * Row 1 of the merged Tasks header. Light DOM, so a host lays it out and the
 * options menu finds its anchor. State arrives through `setState`, links through
 * `links`; it settles once it has rendered a state.
 */
export class TasksNav extends HTMLElement implements AppElement<TasksNavState> {
  /** The URLs the strip renders; without them, tab names render as text. */
  links: TasksNavLinks | null = null;

  private state: TasksNavState | null = null;
  private liveBacklogCount: number | null = null;
  private liveCardCounter = '';
  private styleElement: HTMLStyleElement | null = null;
  private readonly ready = createReadyGate(this);
  private dialogs: HTMLElement | null = null;
  private closeDialog: ModalDialog | null = null;
  private pendingCloseKind: 'phase' | 'stage' = 'phase';

  whenReady(): Promise<void> {
    return this.ready.whenReady();
  }

  connectedCallback(): void {
    this.addEventListener('click', this.handleClick);
    this.addEventListener('change', this.handleChange);
    this.addEventListener('options-menu-select', this.handleMenuSelect);
    this.refresh();
  }

  disconnectedCallback(): void {
    this.removeEventListener('click', this.handleClick);
    this.removeEventListener('change', this.handleChange);
    this.removeEventListener('options-menu-select', this.handleMenuSelect);
    this.ready.begin();
  }

  /** The state the strip shows. */
  get navState(): TasksNavState | null {
    return this.state;
  }

  /** Live backlog count badge shown on the Backlog tab (overrides `state.backlogCount`). */
  get backlogCount(): number | null {
    return this.liveBacklogCount ?? this.state?.backlogCount ?? null;
  }

  set backlogCount(count: number | null) {
    this.liveBacklogCount = count;
    if (this.isConnected && this.state) {
      const badge = this.querySelector<HTMLElement>('.tasks-tab--backlog .tasks-count-badge');
      if (count !== null && badge) {
        badge.textContent = String(count);
      } else {
        this.refresh();
      }
    }
  }

  /** Live card count readout shown at the right edge of Row 1 (`N cards` or `Showing X of Y`). */
  get cardCounter(): string {
    return this.liveCardCounter;
  }

  set cardCounter(text: string) {
    this.liveCardCounter = text;
    if (this.isConnected && this.state) {
      const counter = this.querySelector<HTMLElement>('.tasks-card-counter');
      if (counter) {
        counter.textContent = text;
        counter.hidden = text === '';
      } else if (text !== '') {
        this.refresh();
      }
    }
  }

  setState(state: TasksNavState): void {
    this.state = state;
    this.refresh();
  }

  /** Create the next phase inside `stage` (used by Row 2's `+ Phase` button). */
  createPhase(stage: number): Promise<void> {
    return this.createStagePhase('phase', stage);
  }

  /** Move `tasks.yaml`'s `current:` pointer to `stage` / `phase`. */
  setCurrentPhase(stage: number, phase: number): Promise<void> {
    return this.setCurrent(stage, phase);
  }

  /** Open the close phase/stage dialog targeting the manifest's `current:` pointer. */
  openClose(kind: 'phase' | 'stage'): Promise<void> {
    return this.openCloseDialog(kind);
  }

  private refresh(): void {
    if (!this.isConnected || !this.state) return;
    this.paint(this.stripHtml(this.state));
    this.ready.settle();
  }

  /** Replace the strip, keeping the dialogs' container last and attached. */
  private paint(content: SafeHtml): void {
    const keep = this.dialogContainer();
    for (const node of [...this.childNodes]) {
      if (node !== keep && node !== this.styleElement) node.remove();
    }
    if (!this.styleElement) {
      this.styleElement = document.createElement('style');
      this.styleElement.textContent = navStyles;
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

  private dialogContainer(): HTMLElement {
    if (!this.dialogs) {
      const container = document.createElement('div');
      container.className = 'tasks-nav-dialogs';
      const dialog = document.createElement('modal-dialog') as ModalDialog;
      dialog.id = 'close-dialog';
      dialog.setAttribute('title', 'Close phase');
      render(dialog, closeDialogHtml());
      container.append(dialog);
      dialog.querySelector('#cancel-close')!.addEventListener('click', () => dialog.close());
      dialog.querySelector('#confirm-close')!.addEventListener('click', () => this.confirmClose());
      this.dialogs = container;
      this.closeDialog = dialog;
    }
    return this.dialogs;
  }

  // ---- The strip -------------------------------------------------------------

  private stripHtml(state: TasksNavState): SafeHtml {
    const { nav, current, currentPointer } = state;
    const links = this.links;
    const backlogCount = this.liveBacklogCount ?? state.backlogCount ?? null;

    const stageTabs = nav.stages.map((s) => {
      const active = current.stage === s.stage && !current.backlog && !current.other;
      const hasPointer = currentPointer !== null && currentPointer.stage === s.stage;
      const label = `Stage ${s.stage}${hasPointer ? ' ★' : ''}`;
      const tab = links
        ? html`<a class="tasks-tab-link" href="${links.stage(s.stage)}">${label}</a>`
        : html`<span class="tasks-tab-link">${label}</span>`;
      return html`<span class="tasks-tab ${active ? 'is-active' : ''}">${tab}</span>`;
    });

    const backlogActive = current.backlog === true;
    const backlogBadge =
      backlogCount !== null ? html`<span class="tasks-count-badge">${backlogCount}</span>` : html``;
    const backlogTab = links
      ? html`<a class="tasks-tab-link" href="${links.backlog()}"><span>Backlog</span>${backlogBadge}</a>`
      : html`<span class="tasks-tab-link"><span>Backlog</span>${backlogBadge}</span>`;

    const otherSelect =
      nav.other.length > 0
        ? html`<span class="tasks-tab tasks-tab--other ${current.other ? 'is-active' : ''}"><select class="tasks-other-select" aria-label="Other boards"><option value=""${current.other ? html`` : html` selected`}>Boards…</option>${nav.other.map(
            (b) =>
              html`<option value="${b.path}"${current.other && current.boardPath === b.path ? html` selected` : html``}>${b.label}</option>`
          )}</select></span>`
        : html``;

    const newPhaseBtn =
      current.stage !== null && !current.backlog && !current.other
        ? html`<button type="button" class="tasks-nav-button tasks-new-phase" data-stage="${current.stage}" title="Add the next phase to Stage ${current.stage}">+ Phase</button>`
        : html``;

    const counter = html`<span class="tasks-card-counter"${this.liveCardCounter === '' ? html` hidden` : html``}>${this.liveCardCounter}</span>`;

    return html`
      <div class="tasks-nav-tabs">
        ${stageTabs}
        ${nav.stages.length > 0 ? html`<span class="tasks-nav-sep" aria-hidden="true">|</span>` : html``}
        <span class="tasks-tab tasks-tab--backlog ${backlogActive ? 'is-active' : ''}">${backlogTab}</span>
        <button type="button" class="tasks-nav-button tasks-new-stage" title="Create the next stage">+ Stage</button>
        ${newPhaseBtn}
        ${otherSelect}
      </div>
      ${counter}`;
  }

  // ---- Controls ----------------------------------------------------------------

  private handleClick = (event: Event): void => {
    const target = event.target as HTMLElement;
    // A link followed from the dialog takes the page to the card; one opened beside it does not.
    if (target.closest('.close-reminder a') && !(event as MouseEvent).metaKey) {
      const { ctrlKey, shiftKey, altKey } = event as MouseEvent;
      if (!ctrlKey && !shiftKey && !altKey) this.closeDialog?.close();
      return;
    }
    const button = target.closest<HTMLButtonElement>('button');
    if (!button || !this.state || button.closest('.tasks-nav-dialogs')) return;
    if (button.classList.contains('tasks-new-stage')) {
      void this.createStagePhase('stage');
    } else if (button.classList.contains('tasks-new-phase')) {
      const stage = Number(button.dataset.stage ?? '0');
      if (stage > 0) void this.createStagePhase('phase', stage);
    }
  };

  private handleChange = (event: Event): void => {
    const select = event.target as HTMLSelectElement;
    const state = this.state;
    if (!state || !(select instanceof HTMLSelectElement)) return;
    if (select.classList.contains('tasks-other-select')) {
      if (select.value === '' || !this.links) return;
      this.navigate(this.links.board(select.value));
    }
  };

  private handleMenuSelect = (event: Event): void => {
    const { itemId } = (event as CustomEvent<{ itemId: string }>).detail;
    if (itemId === 'close-phase') void this.openCloseDialog('phase');
    else if (itemId === 'close-stage') void this.openCloseDialog('stage');
  };

  private notify(message: string, type: NotificationType): void {
    this.dispatchEvent(
      new CustomEvent('notification', {
        detail: { message, type },
        bubbles: true,
        composed: true,
      })
    );
  }

  private navigate(href: string): void {
    this.dispatchEvent(
      new CustomEvent(NAVIGATE_EVENT, {
        detail: { href },
        bubbles: true,
        composed: true,
        cancelable: true,
      })
    );
  }

  private async createStagePhase(kind: 'phase' | 'stage', stage?: number): Promise<void> {
    const res = await requestOp<TasksNavOps, 'create-stage-phase'>(this, {
      type: 'create-stage-phase',
      kind,
      ...(stage !== undefined ? { stage } : {}),
    });
    if (!res.ok) {
      reportError('Failed to create the stage/phase', res);
      this.notify(res.message || 'Could not create it.', 'error');
      return;
    }
    this.notify(
      `Created stage ${res.stage} / phase ${res.phase} — local until check-in.`,
      'success'
    );
    if (this.links) this.navigate(this.links.phase(res.stage, res.phase));
  }

  private async setCurrent(stage: number, phase: number): Promise<void> {
    const res = await requestOp<TasksNavOps, 'set-current'>(this, {
      type: 'set-current',
      stage,
      phase,
    });
    if (!res.ok) {
      reportError('Failed to set the current phase', res);
      this.notify(res.message || 'Could not set the current phase.', 'error');
      return;
    }
    this.notify('Current phase updated — local until check-in.', 'success');
    this.dispatchEvent(new CustomEvent(RELOAD_REQUEST_EVENT, { bubbles: true, composed: true }));
  }

  // ---- The close dialog ----------------------------------------------------------

  /**
   * Offer the pointer phase's unfinished cards, every one checked: a card in
   * any column but the done one, needs-attention included, so nothing is left
   * behind silently.
   */
  private async openCloseDialog(kind: 'phase' | 'stage'): Promise<void> {
    const state = this.state;
    const dialog = this.closeDialog;
    const pointer = state?.currentPointer;
    if (!state || !dialog || !pointer) return;
    this.pendingCloseKind = kind;
    dialog.setAttribute('title', kind === 'phase' ? 'Close phase' : 'Close stage');
    const target =
      kind === 'phase'
        ? `stage ${pointer.stage} / next phase`
        : `stage ${pointer.stage + 1} / phase 1`;
    dialog.querySelector('#close-summary')!.textContent =
      `Closes stage ${pointer.stage} / phase ${pointer.phase}: the current pointer advances to ${target} (created if it doesn't exist yet).`;

    const list = dialog.querySelector<HTMLElement>('#close-cards')!;
    render(list, html`<li>Loading…</li>`);
    const res = await requestOp<TasksNavOps, 'close-candidates'>(this, {
      type: 'close-candidates',
      path: state.currentPointerPath ?? '',
    });
    if (!res.ok) {
      render(list, html`<li>Could not load the phase board.</li>`);
    } else {
      const unfinished = res.cards.filter((card) => card.column !== state.doneColumn);
      render(
        list,
        unfinished.length === 0
          ? html`<li>No unfinished cards — clean close.</li>`
          : html`${unfinished.map(
              (card) => html`
                <li>
                  <label class="checkin-file-option">
                    <input type="checkbox" data-path="${card.path}" checked />
                    <span><code>${card.path}</code> <span class="checkin-change">${card.column ?? 'needs attention'}</span></span>
                  </label>
                </li>`
            )}`
      );
    }
    render(
      dialog.querySelector<HTMLElement>('#close-reminder')!,
      this.reminderHtml(kind, pointer.stage, res.ok ? res.documents : undefined)
    );
    dialog.open();
  }

  /**
   * What a close leaves to the person: the stage's documents, linked when the board
   * keeps them as cards, and the tag. The reflections are a stage's, not a phase's.
   */
  private reminderHtml(
    kind: 'phase' | 'stage',
    stage: number,
    documents: readonly StageDocuments[] = []
  ): SafeHtml {
    const changelog = `Bring the changelog up to this ${kind}`;
    const words: Record<StageDocumentKind, string> = {
      changelog,
      followup: 'Log what was put off',
      reflection: 'Write the reflections',
    };
    const cardsHtml = (cards: StageDocuments['cards']): SafeHtml =>
      cards.length === 0
        ? html`no card in stage ${String(stage)} yet`
        : html`${cards.map((card, index) => {
            const href = this.links?.card?.(stage, card.path);
            const separator = index > 0 ? ', ' : '';
            return href === undefined
              ? html`${separator}${card.title}`
              : html`${separator}<a href="${href}">${card.title}</a>`;
          })}`;
    const listed = documents.filter((entry) => kind === 'stage' || entry.kind !== 'reflection');
    const hasChangelog = listed.some((entry) => entry.kind === 'changelog');
    return html`${hasChangelog ? html`` : html`<li>${changelog}.</li>`}${listed.map(
      (entry) => html`<li>${words[entry.kind]}: ${cardsHtml(entry.cards)}</li>`
    )}<li>Tag the ${kind}'s last merge.</li>`;
  }

  private confirmClose(): void {
    const dialog = this.closeDialog;
    if (!dialog) return;
    const paths = [...dialog.querySelectorAll<HTMLInputElement>('#close-cards input:checked')].map(
      (input) => input.dataset.path ?? ''
    );
    const kind = this.pendingCloseKind;
    dialog.close();
    void (async () => {
      const res = await requestOp<TasksNavOps, 'close'>(this, { type: 'close', kind, paths });
      if (!res.ok) {
        reportError('Failed to close the phase/stage', res);
        this.notify(res.message || 'Could not close it.', 'error');
        return;
      }
      this.notify(
        `Closed — pointer now at stage ${res.target.stage} / phase ${res.target.phase}` +
          `${res.created ? ' (created)' : ''}, ${res.moved} card(s) moved. Local until check-in.`,
        'success'
      );
      if (this.links) this.navigate(this.links.phase(res.target.stage, res.target.phase));
    })();
  }
}

defineElement('spl-tasks-nav', TasksNav);

declare global {
  interface HTMLElementTagNameMap {
    'spl-tasks-nav': TasksNav;
  }
}
