/// <reference lib="dom" />
/**
 * Compact Single-Card Push dialog opened from `<spl-card-editor-pane>`'s
 * header (`↑ Push to PR #N` / `↑ Push to new PR`).
 *
 * Scoped strictly to that single card (noting when unrelated board changes
 * remain local), with a unified 2-option PR destination picker (open PR
 * dropdown defaulted to the card's current PR `(current)` vs open a new pull
 * request), expandable inline `Diff ▾`, commit message / PR title field, and
 * clean inline runtime refusal display (`PR_HEAD_MOVED`, `CONFLICTS`, etc.).
 */
import '@stillpointlab/modal-dialog-component';
import '@stillpointlab/spl-icon-component';

import {
  buildInlineDiffLines,
  CHECKIN_ACCEPTED_EVENT,
} from '@stillpointlab/checkin-review-component';
import { requestOp } from '@stillpointlab/common-format/app';
import { html, render } from '@stillpointlab/common-format/html';

import { cardChangeLabel } from './checkin.js';

import type { SharedTaskCard, SharedTaskOpenPr } from '../types.js';
import type {
  CheckinAccepted,
  CheckinOp,
  CheckinReply,
} from '@stillpointlab/checkin-review-component';
import type { AppShellOps, CheckinTargetPr } from '@stillpointlab/common-format/app';
import type { ModalDialog } from '@stillpointlab/modal-dialog-component';

export interface CardPushDialogInput {
  card: SharedTaskCard;
  content: string;
  baseContent: string;
  openPrs: readonly SharedTaskOpenPr[];
  otherDirtyCount: number;
  context?: Record<string, unknown>;
}

let dialogInstances = 0;

function fileNameOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? path : path.slice(slash + 1);
}

function mergeOpenPrs(
  cardPrs: readonly SharedTaskOpenPr[],
  repoPrs: readonly SharedTaskOpenPr[]
): SharedTaskOpenPr[] {
  const seen = new Set<number>();
  const out: SharedTaskOpenPr[] = [];
  for (const pr of [...cardPrs, ...repoPrs]) {
    if (seen.has(pr.number)) continue;
    seen.add(pr.number);
    out.push(pr);
  }
  return out;
}

export class CardPushDialogController {
  private readonly host: HTMLElement;
  private readonly idPrefix = `tasks-card-push-${++dialogInstances}`;
  private readonly dialog: ModalDialog;

  private input: CardPushDialogInput | null = null;
  private allOpenPrs: SharedTaskOpenPr[] = [];
  private ownPr: SharedTaskOpenPr | null = null;
  private targetMode: 'existing' | 'new' = 'new';
  private existingTargetPr: number | null = null;
  private showDiff = false;
  private message = '';
  private busy = false;
  private error: { message: string; code?: string } | null = null;

  constructor(host: HTMLElement) {
    this.host = host;
    this.dialog = document.createElement('modal-dialog') as ModalDialog;
    this.dialog.id = this.idPrefix;
    this.dialog.className = 'tasks-card-push-dialog';
    this.dialog.addEventListener('click', this.handleClick);
    this.dialog.addEventListener('change', this.handleChange);
    this.dialog.addEventListener('input', this.handleInput);
    this.dialog.addEventListener('keydown', this.handleKeydown);
    this.dialog.addEventListener('modal-closed', this.handleClosed);
  }

  get element(): ModalDialog {
    return this.dialog;
  }

  get isOpen(): boolean {
    return this.input !== null && this.dialog.isOpen;
  }

  open(input: CardPushDialogInput): void {
    if (this.busy) return;
    this.input = input;
    const cardPrs = input.card.openPrs ?? [];
    this.allOpenPrs = mergeOpenPrs(cardPrs, input.openPrs);
    this.ownPr = cardPrs[0] ?? null;
    this.targetMode = this.ownPr !== null ? 'existing' : 'new';
    this.existingTargetPr = this.ownPr?.number ?? this.allOpenPrs[0]?.number ?? null;
    this.showDiff = false;
    const fileName = fileNameOf(input.card.path);
    this.message = this.ownPr !== null ? `Amend ${fileName}` : `Update ${fileName}`;
    this.error = null;
    this.dialog.title =
      this.ownPr !== null ? `Push changes — PR #${this.ownPr.number}` : 'Push card change';
    if (this.dialog.parentNode !== this.host) this.host.append(this.dialog);
    this.draw();
    if (!this.dialog.isOpen) this.dialog.open();
  }

  close(): void {
    if (this.busy) return;
    this.dialog.close();
  }

  private chosenPr(): SharedTaskOpenPr | null {
    if (this.existingTargetPr === null) return null;
    return this.allOpenPrs.find((pr) => pr.number === this.existingTargetPr) ?? null;
  }

  private draw(): void {
    const input = this.input;
    if (!input) return;
    const { card, content, baseContent, otherDirtyCount } = input;
    const ownPr = this.ownPr;
    const hasOpenPrs = this.allOpenPrs.length > 0;
    const effectiveMode = hasOpenPrs && this.targetMode === 'existing' ? 'existing' : 'new';
    const chosen = effectiveMode === 'existing' ? this.chosenPr() : null;
    const switchingAway = ownPr !== null && chosen !== null && chosen.number !== ownPr.number;
    const diffLines = this.showDiff ? buildInlineDiffLines(baseContent, content) : [];
    const changeLabel = cardChangeLabel(card);
    const radioName = `${this.idPrefix}-target`;
    const msgId = `${this.idPrefix}-msg`;
    const errId = `${this.idPrefix}-err`;

    render(
      this.dialog,
      html`
        <div slot="body" class="card-push-body">
          <div class="card-push-file">
            <div class="card-push-file-main">
              <span class="card-push-path" title="${card.path}">${card.path}</span>
              <span class="card-push-label">${changeLabel}</span>
              <button
                type="button"
                class="card-push-diff-toggle"
                data-action="toggle-diff"
                aria-expanded="${this.showDiff ? 'true' : 'false'}"
                ${this.busy ? html`disabled` : ''}
              >${this.showDiff ? 'Diff ▴' : 'Diff ▾'}</button>
            </div>
            ${
              this.showDiff
                ? html`<div class="card-push-inline-diff">${
                    diffLines.length === 0
                      ? html`<div class="card-push-diff-empty">No textual changes.</div>`
                      : diffLines.map(
                          (line) =>
                            html`<div class="card-push-diff-line is-${line.kind}">${line.text}</div>`
                        )
                  }</div>`
                : ''
            }
          </div>

          ${
            otherDirtyCount > 0
              ? html`<p class="card-push-scope-note">Only this card will be committed — ${otherDirtyCount} other uncommitted board ${
                  otherDirtyCount === 1 ? 'change' : 'changes'
                } remain local.</p>`
              : ''
          }

          <fieldset class="card-push-target-panel" ${this.busy ? html`disabled` : ''}>
            <legend class="card-push-field-label">Destination</legend>
            ${
              hasOpenPrs
                ? html`<label class="card-push-target-option${
                    effectiveMode === 'existing' ? ' is-selected' : ''
                  }">
                    <input
                      type="radio"
                      name="${radioName}"
                      value="existing"
                      ${effectiveMode === 'existing' ? html`checked` : ''}
                    />
                    <div class="card-push-target-copy">
                      <strong>${
                        ownPr !== null
                          ? 'Push commit to an open PR'
                          : 'Add commit to an existing open PR'
                      }</strong>
                      <select
                        class="card-push-pr-select"
                        aria-label="Target open pull request"
                      >${this.allOpenPrs.map(
                        (pr) =>
                          html`<option
                            value="${pr.number}"
                            ${pr.number === this.existingTargetPr ? html`selected` : ''}
                          >PR #${pr.number} — ${pr.branch}${
                            ownPr !== null && pr.number === ownPr.number ? ' (current)' : ''
                          }</option>`
                      )}</select>
                      ${
                        this.chosenPr()
                          ? html`<div class="card-push-target-meta">${
                              this.chosenPr()!.commits !== undefined
                                ? `${this.chosenPr()!.commits} ${
                                    this.chosenPr()!.commits === 1 ? 'commit' : 'commits'
                                  } · `
                                : ''
                            }head ${this.chosenPr()!.headSha.slice(0, 7)} · ${
                              this.chosenPr()!.origin === 'agent' ? 'agent PR' : 'CM PR'
                            }</div>`
                          : ''
                      }
                      ${
                        switchingAway && chosen !== null && ownPr !== null
                          ? html`<div class="card-push-redirect-note">Note: this card is currently tracked on PR #${ownPr.number}; pushing here will also commit it onto PR #${chosen.number}.</div>`
                          : ''
                      }
                    </div>
                  </label>`
                : ''
            }
            <label class="card-push-target-option${effectiveMode === 'new' ? ' is-selected' : ''}">
              <input
                type="radio"
                name="${radioName}"
                value="new"
                ${effectiveMode === 'new' ? html`checked` : ''}
              />
              <div class="card-push-target-copy">
                <strong>${
                  ownPr !== null && hasOpenPrs
                    ? 'Open a new pull request instead'
                    : 'Open a new pull request'
                }</strong>
                <div class="card-push-target-sub">Creates a new branch off main for this card</div>
              </div>
            </label>
          </fieldset>

          <div class="card-push-field">
            <label class="card-push-field-label" for="${msgId}">${
              effectiveMode === 'existing' ? 'Commit message' : 'Pull request title'
            }</label>
            <input
              id="${msgId}"
              class="card-push-input"
              type="text"
              autocomplete="off"
              aria-describedby="${errId}"
              ${this.busy ? html`readonly` : ''}
              data-autofocus
            />
          </div>

          <p
            id="${errId}"
            class="card-push-error"
            role="alert"
            tabindex="-1"
            ${this.error === null ? html`hidden` : ''}
            ${this.error?.code ? html`data-code="${this.error.code}"` : ''}
          >${this.error?.message ?? ''}</p>
        </div>

        <div slot="footer" class="card-push-footer">
          <span class="card-push-footer-hint">${
            effectiveMode === 'existing' && chosen !== null
              ? `Forward commit on #${chosen.number}`
              : 'New branch + PR'
          }</span>
          <div class="card-push-footer-actions">
            <button
              type="button"
              class="tasks-modal-btn"
              data-action="cancel"
              ${this.busy ? html`aria-disabled="true"` : ''}
            >Cancel</button>
            <button
              type="button"
              class="tasks-modal-btn tasks-modal-btn--primary"
              data-action="confirm"
              ${this.busy ? html`aria-disabled="true"` : ''}
            >${
              this.busy
                ? html`<spl-icon
                    icon-name="spinner"
                    data-size="small"
                    data-padding="none"
                    aria-hidden="true"
                  ></spl-icon>Pushing…`
                : effectiveMode === 'existing' && chosen !== null
                  ? `Push commit to PR #${chosen.number}`
                  : 'Open new PR'
            }</button>
          </div>
        </div>`
    );

    const msgInput = this.dialog.querySelector<HTMLInputElement>(`#${msgId}`);
    if (msgInput) msgInput.value = this.message;
  }

  private async submit(): Promise<void> {
    const input = this.input;
    if (this.busy || !input) return;

    const hasOpenPrs = this.allOpenPrs.length > 0;
    const effectiveMode = hasOpenPrs && this.targetMode === 'existing' ? 'existing' : 'new';
    const chosen = effectiveMode === 'existing' ? this.chosenPr() : null;
    const targetPr: CheckinTargetPr =
      effectiveMode === 'existing' && chosen !== null
        ? { mode: 'existing', prNumber: chosen.number }
        : { mode: 'new' };

    const paths = [input.card.path];
    if (input.card.movedFrom !== undefined && input.card.movedFrom !== input.card.path) {
      paths.push(input.card.movedFrom);
    }

    const title = this.message.trim();
    const op: CheckinOp = {
      paths,
      ...(title === '' ? {} : { title }),
      targetPr,
      ...(input.context === undefined ? {} : { context: input.context }),
    };

    this.error = null;
    this.busy = true;
    this.draw();

    const reply = await requestOp<AppShellOps, 'checkin'>(this.host, {
      type: 'checkin',
      ...op,
    });

    const still = this.input === input;
    this.busy = false;

    if (reply.ok) {
      const answered: CheckinReply = {
        status: reply.status === 'started' ? 'started' : 'done',
        ...(typeof reply.message === 'string' ? { message: reply.message } : {}),
      };
      if (still) this.dialog.close();
      this.dialog.dispatchEvent(
        new CustomEvent<CheckinAccepted>(CHECKIN_ACCEPTED_EVENT, {
          detail: { op, reply: answered },
          bubbles: true,
          composed: true,
        })
      );
      if (answered.message) {
        this.host.dispatchEvent(
          new CustomEvent('notification', {
            detail: {
              message: answered.message,
              type: answered.status === 'done' ? 'success' : 'info',
            },
            bubbles: true,
            composed: true,
          })
        );
      }
      return;
    }

    if (!still) return;
    this.error = { message: reply.message || 'Push failed.', code: reply.code };
    this.draw();
    this.dialog.querySelector<HTMLElement>(`#${this.idPrefix}-err`)?.focus();
  }

  private readonly handleClick = (event: MouseEvent): void => {
    if (this.busy) return;
    const target = event.target as Element | null;
    const btn = target?.closest<HTMLElement>('[data-action]');
    if (!btn || !this.dialog.contains(btn)) return;
    const action = btn.dataset.action;
    if (action === 'cancel') {
      this.close();
    } else if (action === 'toggle-diff') {
      this.showDiff = !this.showDiff;
      this.draw();
    } else if (action === 'confirm') {
      void this.submit();
    }
  };

  private readonly handleChange = (event: Event): void => {
    if (this.busy) return;
    const target = event.target;
    if (target instanceof HTMLInputElement && target.type === 'radio') {
      this.targetMode = target.value === 'existing' ? 'existing' : 'new';
      this.error = null;
      this.draw();
    } else if (
      target instanceof HTMLSelectElement &&
      target.classList.contains('card-push-pr-select')
    ) {
      const prNum = Number(target.value);
      if (Number.isInteger(prNum)) {
        this.existingTargetPr = prNum;
        this.targetMode = 'existing';
        this.error = null;
        this.draw();
      }
    }
  };

  private readonly handleInput = (event: Event): void => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.classList.contains('card-push-input')) {
      this.message = target.value;
      if (this.error !== null) {
        this.error = null;
        const errEl = this.dialog.querySelector<HTMLElement>(`#${this.idPrefix}-err`);
        if (errEl) {
          errEl.hidden = true;
          errEl.textContent = '';
          delete errEl.dataset.code;
        }
      }
    }
  };

  private readonly handleKeydown = (event: KeyboardEvent): void => {
    if (this.busy) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.classList.contains('card-push-input')) {
        event.preventDefault();
        void this.submit();
      }
    }
  };

  private readonly handleClosed = (event: Event): void => {
    if (event.target !== this.dialog) return;
    this.input = null;
    this.allOpenPrs = [];
    this.ownPr = null;
    this.error = null;
    this.busy = false;
    render(this.dialog, html``);
  };
}
