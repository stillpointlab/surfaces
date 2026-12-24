/// <reference lib="dom" />

// `<checkin-review>`: a check-in's review, over a `<modal-dialog>`.
//
// In classic mode (no `openPrs` / PR metadata — Local Runner, Inventory), shows
// the files under their groups with one box to check or uncheck them all, a
// title and body, optional inline `Diff ▾` per row, optional branch selector,
// and a note above the buttons.
//
// In PR-aware v2 mode (when `openPrs` is provided or files carry `prNumber` /
// `prDiverged`), groups dirty files into collapsible bordered PR sections
// (`Open PR #N · <branch>` with `agent PR` / `CM PR` pill + `Not on an open PR
// yet`) with per-group quick actions (`Select only #N`, `Select only these`),
// expandable inline `Diff ▾` per row, a dynamic PR destination picker, an amber
// Split PR block callout with one-click filter chips when selection spans 2+
// open PRs, and red diverged row highlights with inline `Resolve…` (`resolve-card`
// event) + `Uncheck diverged` / `Resolve in editor…`.
//
// Runtime refusals (`PR_HEAD_MOVED`, `CONFLICTS`, `HOST_GIT_FAILED`, …) display
// inline in `.checkin-review-error` with `data-code` set, preserving every
// checkbox, destination choice, expanded diff, and typed commit/PR text.

import '@stillpointlab/modal-dialog-component';
import '@stillpointlab/spl-icon-component';
import { requestOp } from '@stillpointlab/common-format/app';
import { defineElement } from '@stillpointlab/common-format/elements';
import { html, render } from '@stillpointlab/common-format/html';

import { buildInlineDiffLines } from './diff';
import {
  checkinOpOf,
  checkinProblem,
  checkinPrState,
  groupsOf,
  resolveTargetPr,
  rowsFor,
} from './request';
import { reviewStyles } from './review.styles';

import type {
  CheckinField,
  CheckinFile,
  CheckinFileDiff,
  CheckinInput,
  CheckinOp,
  CheckinOpenPr,
  CheckinPrGroup,
  CheckinPrState,
  CheckinPrTargetChoice,
  CheckinReply,
  CheckinRow,
} from './request';
import type {
  AppShellOps,
  CheckinBranch,
  CheckinTargetPr,
  CheckinWords,
} from '@stillpointlab/common-format/app';
import type { SafeHtml } from '@stillpointlab/common-format/html';

/** What `open` shows. */
export interface CheckinReviewInput {
  files: readonly CheckinFile[];
  words: CheckinWords;
  /** The title the field starts with. */
  title: string;
  titlePlaceholder?: string;
  /** Whether confirm asks for a title before it sends. */
  titleRequired?: boolean;
  /** Offer a branch choice: the current branch (`null` when detached), and whether a new one may be named. */
  branch?: CheckinBranch;
  /** A line above the buttons: "notes.md has unsaved edits, which this does not include." */
  note?: string;
  /** Passed back with the op untouched, for a host that needs the app's own context. */
  context?: Record<string, unknown>;
  /**
   * Available open pull requests on the repository. Providing this array
   * (even empty) enables PR-aware v2 grouping and the dynamic PR destination picker.
   */
  openPrs?: readonly CheckinOpenPr[];
  /**
   * Lazy diff loader invoked when the user clicks `Diff ▾` on a row that does
   * not already carry inline `diff` bytes.
   */
  loadDiff?(path: string): Promise<CheckinFileDiff | null>;
  /**
   * The field a refusal is about, by its code, so focus goes back there; for any
   * other refusal (and without this) focus goes to the refusal itself.
   */
  refusalField?(code: string): CheckinField | null | undefined;
}

export interface CheckinReviewElement extends HTMLElement {
  open(input: CheckinReviewInput): void;
  /** The files changed while the review is open. Checks are kept as the commit dialog keeps them. */
  setFiles(files: readonly CheckinFile[]): void;
  /**
   * A message from the host under the form that is not a refusal (a read that
   * failed while the review is open), or `null` to clear it. Focus stays put.
   */
  showMessage(message: string | null): void;
  close(): void;
}

/** Raised (bubbling, composed) when the host took a check-in, `done` or `started`. */
export const CHECKIN_ACCEPTED_EVENT = 'checkin-accepted';

/** Raised (bubbling, composed) when the user clicks `Resolve…` on a diverged row. */
export const RESOLVE_CARD_EVENT = 'resolve-card';

/** The `checkin-accepted` event's detail: what was asked, and what the host answered. */
export interface CheckinAccepted {
  op: CheckinOp;
  reply: CheckinReply;
}

/** The `resolve-card` event's detail: the diverged card path and PR number to resolve in the editor. */
export interface CheckinResolveCard {
  path: string;
  prNumber: number;
}

/** The review's own words: none of them depends on what a check-in is to its host. */
export const REVIEW_WORDS = {
  files: 'Files',
  all: 'All',
  chosen: (count: number, total: number) =>
    `${count} of ${total} ${total === 1 ? 'file' : 'files'} chosen`,
  moved: (from: string, to: string) => `${from} → ${to}`,
  branch: 'Branch',
  onCurrent: (branch: string) => `On ${branch}`,
  onNew: 'On a new branch',
  newName: 'New branch name',
  noBranch: 'Name the new branch.',
  notOnBranch: 'Not on a branch.',
  unattachedGroup: 'Not on an open PR yet',
  destination: 'Destination',
  commitMessage: 'Commit message',
  prTitle: 'Pull request title',
  /** The defaults for the host's optional words. */
  busy: 'Working…',
  noFiles: 'Choose at least one file.',
  noTitle: (title: string) => `${title} is missing.`,
  detached: 'HEAD is detached (not on a branch), so this goes on a new branch.',
  nothing: 'No files have changed.',
} as const;

/** What the review needs of its `<modal-dialog>`, without importing its types. */
interface Dialog extends HTMLElement {
  open(): void;
  close(): void;
  readonly isOpen: boolean;
  title: string;
}

type DiffCacheEntry = { status: 'loading' } | { status: 'loaded'; diff: CheckinFileDiff | null };

let instances = 0;

export class CheckinReview extends HTMLElement implements CheckinReviewElement {
  /** Prefixes every id, so two reviews can share a page. */
  private readonly key = `checkin-review-${++instances}`;
  private readonly styleElement: HTMLStyleElement;
  private dialog: Dialog | null = null;
  /** What is open; `null` while closed. */
  private input: CheckinReviewInput | null = null;
  private rows: CheckinRow[] = [];
  private busy = false;
  /** Files set while the host answered, shown once it has. */
  private waiting: readonly CheckinFile[] | null = null;
  private listening: AbortController | null = null;

  /** Expanded inline `Diff ▾` paths for the open session. */
  private readonly expandedDiffs = new Set<string>();
  /** Lazy-loaded diff results cached per open session. */
  private readonly diffCache = new Map<string, DiffCacheEntry>();
  /** Collapsed PR group keys for the open session. */
  private readonly collapsedGroups = new Set<string>();
  /** Destination choice in PR-aware mode. */
  private targetChoice: CheckinPrTargetChoice = 'auto';
  /** Selected PR in the "Add to an existing open PR" dropdown when only unattached files are checked. */
  private selectedExistingPr: number | null = null;
  /** Monotonic open session id to discard stale lazy diff responses. */
  private sessionId = 0;

  constructor() {
    super();
    // As text, never markup.
    this.styleElement = document.createElement('style');
    this.styleElement.textContent = reviewStyles;
    this.addEventListener('click', this.onClick);
    this.addEventListener('keydown', this.onKeydown);
    this.addEventListener('change', this.onChange);
    this.addEventListener('input', this.onInput);
    this.addEventListener('modal-closed', this.onClosed);
  }

  connectedCallback(): void {
    this.ensureDialog();
    this.listening?.abort();
    this.listening = new AbortController();
    const { signal } = this.listening;
    // While the host answers the dialog stays: Escape (heard on the document) and
    // the close button (in the dialog's shadow root) wait. Capturing runs first.
    window.addEventListener(
      'keydown',
      (event) => {
        if (this.busy && event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
        }
      },
      { signal, capture: true }
    );
    this.addEventListener(
      'click',
      (event) => {
        if (this.busy) {
          event.preventDefault();
          event.stopPropagation();
        }
      },
      { signal, capture: true }
    );
  }

  disconnectedCallback(): void {
    this.listening?.abort();
    this.listening = null;
  }

  /** Whether the review is open. */
  get isOpen(): boolean {
    return this.input !== null && this.dialog?.isOpen === true;
  }

  /** Whether the host is answering a check-in. */
  get isBusy(): boolean {
    return this.busy;
  }

  open(input: CheckinReviewInput): void {
    if (this.busy) return;
    const dialog = this.ensureDialog();
    const wasOpen = dialog.isOpen;
    this.sessionId++;
    this.input = input;
    this.rows = rowsFor(input.files);
    this.waiting = null;
    this.expandedDiffs.clear();
    this.diffCache.clear();
    this.collapsedGroups.clear();
    this.targetChoice = 'auto';
    this.selectedExistingPr = input.openPrs?.[0]?.number ?? null;
    dialog.title = input.words.heading;
    this.showForm(input);
    if (wasOpen) this.field('title')?.focus();
    else dialog.open();
  }

  setFiles(files: readonly CheckinFile[]): void {
    if (!this.isOpen) return;
    if (this.busy) {
      this.waiting = files;
      return;
    }
    this.rows = rowsFor(files, this.rows);
    // Invalidate lazy diff cache entries so fresh bytes load on next view.
    this.diffCache.clear();
    this.showRows();
  }

  showMessage(message: string | null): void {
    if (!this.isOpen) return;
    this.showError(message);
  }

  /** Close it, without asking anything; an answer already asked for still raises its events. */
  close(): void {
    this.dialog?.close();
  }

  // ---- mode helpers ----

  private isPrMode(input: CheckinReviewInput = this.input!): boolean {
    if (input.openPrs !== undefined) return true;
    return this.rows.some(
      (row) => row.file.prNumber !== undefined || row.file.prDiverged !== undefined
    );
  }

  private openPrsOf(input: CheckinReviewInput = this.input!): readonly CheckinOpenPr[] {
    return input.openPrs ?? [];
  }

  private canShowDiff(file: CheckinFile): boolean {
    return file.diff !== undefined || typeof this.input?.loadDiff === 'function';
  }

  // ---- the markup ----

  private ensureDialog(): Dialog {
    if (!this.dialog) {
      this.dialog = document.createElement('modal-dialog') as Dialog;
      this.dialog.className = 'checkin-review-dialog';
    }
    if (this.styleElement.parentNode !== this) this.prepend(this.styleElement);
    if (this.dialog.parentNode !== this) this.append(this.dialog);
    return this.dialog;
  }

  private idOf(part: string): string {
    return `${this.key}-${part}`;
  }

  private showForm(input: CheckinReviewInput): void {
    const { words, branch, note, titlePlaceholder } = input;
    const prMode = this.isPrMode(input);
    render(
      this.dialog!,
      html`<div slot="body" class="checkin-review-body${prMode ? ' is-pr-mode' : ''}">${
        words.help ? html`<p class="form-help checkin-review-help">${words.help}</p>` : ''
      }<fieldset class="checkin-review-files"><legend class="form-label">${REVIEW_WORDS.files}</legend><div class="checkin-review-files-head"><label class="checkin-review-all"><input type="checkbox" class="checkin-review-all-box" aria-describedby="${this.idOf('count')}"> ${REVIEW_WORDS.all}</label><span id="${this.idOf('count')}" class="form-help checkin-review-count"></span></div><ul class="checkin-review-list"></ul></fieldset><div class="checkin-review-pr-panels" ${
        prMode ? '' : html`hidden`
      }></div><div class="form-field"><label class="form-label checkin-review-title-label" for="${this.idOf('title')}">${words.title}</label><input id="${this.idOf('title')}" class="form-input checkin-review-title" type="text" autocomplete="off" aria-describedby="${this.idOf('error')}" ${
        titlePlaceholder ? html`placeholder="${titlePlaceholder}"` : ''
      } data-autofocus></div><div class="form-field"><label class="form-label" for="${this.idOf('body')}">${words.body}</label><textarea id="${this.idOf('body')}" class="form-input checkin-review-text" rows="3"></textarea></div>${
        !prMode && branch ? this.branchHtml(branch, words) : ''
      }${note ? html`<p class="form-help checkin-review-note">${note}</p>` : ''}<p id="${this.idOf('error')}" class="form-message checkin-review-error" role="alert" tabindex="-1" hidden></p></div><div slot="footer" class="checkin-review-actions"><span class="checkin-review-footer-status" hidden></span><div class="checkin-review-footer-buttons"><button type="button" class="button button-secondary" data-answer="cancel">${words.cancel}</button><button type="button" class="button button-primary" data-answer="confirm">${words.confirm}</button></div></div>`
    );
    // As a property, so what the field holds is never markup.
    this.field('title')!.value = input.title;
    this.showRows();
  }

  private branchHtml(branch: CheckinBranch, words: CheckinWords): SafeHtml {
    const legend = html`<legend class="form-label">${REVIEW_WORDS.branch}</legend>`;
    if (!branch.offerNew) {
      return html`<fieldset class="checkin-review-branch">${legend}<p class="form-help checkin-review-current">${
        branch.current === null ? REVIEW_WORDS.notOnBranch : REVIEW_WORDS.onCurrent(branch.current)
      }</p></fieldset>`;
    }
    const choice = this.idOf('branch-choice');
    const choices =
      branch.current === null
        ? html`<p class="form-help checkin-review-detached">${words.detached ?? REVIEW_WORDS.detached}</p>`
        : html`<label class="checkin-review-choice"><input type="radio" name="${choice}" value="current" checked> ${REVIEW_WORDS.onCurrent(branch.current)}</label><label class="checkin-review-choice"><input type="radio" name="${choice}" value="new"> ${REVIEW_WORDS.onNew}</label>`;
    return html`<fieldset class="checkin-review-branch">${legend}${choices}<input id="${this.idOf('branch')}" class="form-input checkin-review-branch-name" type="text" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="${REVIEW_WORDS.newName}" placeholder="${REVIEW_WORDS.newName}" aria-describedby="${this.idOf('error')}"></fieldset>`;
  }

  private inlineDiffHtml(file: CheckinFile): SafeHtml {
    if (!this.expandedDiffs.has(file.path)) return html``;
    const inline = file.diff;
    let diff: CheckinFileDiff | null | undefined = inline;
    if (diff === undefined) {
      const cached = this.diffCache.get(file.path);
      if (!cached || cached.status === 'loading') {
        return html`<div class="checkin-review-inline-diff is-loading" role="status">Loading diff…</div>`;
      }
      diff = cached.diff;
    }
    if (!diff) {
      return html`<div class="checkin-review-inline-diff is-empty">Diff unavailable.</div>`;
    }
    const lines = buildInlineDiffLines(diff.base, diff.current);
    if (lines.length === 0) {
      return html`<div class="checkin-review-inline-diff is-empty">No textual changes.</div>`;
    }
    return html`<div class="checkin-review-inline-diff" data-diff-box="${file.path}">${lines.map(
      (line) => html`<div class="checkin-review-diff-line is-${line.kind}">${line.text}</div>`
    )}</div>`;
  }

  private rowHtml(entry: { row: CheckinRow; index: number }, prMode: boolean): SafeHtml {
    const { row, index } = entry;
    const { file } = row;
    const displayPath =
      file.from === undefined || file.from === file.path
        ? file.path
        : REVIEW_WORDS.moved(file.from, file.path);
    const showDiffBtn = this.canShowDiff(file);
    const diffOpen = this.expandedDiffs.has(file.path);
    const diverged = file.prDiverged;
    const isDivergedChecked = diverged !== undefined && row.checked;

    if (!prMode) {
      return html`<li class="checkin-review-row"><div class="checkin-review-row-main"><label class="checkin-review-row-label"><input type="checkbox" class="checkin-review-box" data-row="${index}" data-path="${file.path}"><span class="checkin-review-path">${displayPath}</span><span class="checkin-review-label" data-label="${file.label}">${file.label}</span></label>${
        showDiffBtn
          ? html`<button type="button" class="checkin-review-diff-toggle" data-diff-path="${file.path}" aria-expanded="${diffOpen ? 'true' : 'false'}">${diffOpen ? 'Diff ▴' : 'Diff ▾'}</button>`
          : ''
      }</div>${this.inlineDiffHtml(file)}</li>`;
    }

    return html`<li class="checkin-review-row${isDivergedChecked ? ' is-diverged' : ''}"><div class="checkin-review-row-main"><label class="checkin-review-row-label"><input type="checkbox" class="checkin-review-box" data-row="${index}" data-path="${file.path}"><span class="checkin-review-path" title="${file.path}">${displayPath}</span>${
      diverged
        ? html`<span class="checkin-review-pill is-conflict">⚡ diverged from #${diverged.prNumber}</span>`
        : html`<span class="checkin-review-label" data-label="${file.label}">${file.label}</span>`
    }</label><div class="checkin-review-row-actions">${
      diverged
        ? html`<button type="button" class="checkin-review-resolve-btn" data-resolve-path="${file.path}" data-resolve-pr="${diverged.prNumber}">Resolve…</button>`
        : ''
    }${
      showDiffBtn
        ? html`<button type="button" class="checkin-review-diff-toggle" data-diff-path="${file.path}" aria-expanded="${diffOpen ? 'true' : 'false'}">${diffOpen ? 'Diff ▴' : 'Diff ▾'}</button>`
        : ''
    }</div></div>${this.inlineDiffHtml(file)}</li>`;
  }

  private prGroupHtml(group: CheckinPrGroup): SafeHtml {
    const collapsed = this.collapsedGroups.has(group.key);
    const pr = group.pr;
    const heading =
      group.prNumber !== null
        ? pr?.branch
          ? `Open PR #${group.prNumber} · ${pr.branch}`
          : `Open PR #${group.prNumber}`
        : REVIEW_WORDS.unattachedGroup;
    const originPill = pr
      ? html`<span class="checkin-review-pill ${pr.origin === 'agent' ? 'is-pr-agent' : 'is-pr-cm'}">${
          pr.origin === 'agent' ? 'agent PR' : 'CM PR'
        }</span>`
      : '';
    const conflictPill = group.isSplitParticipant
      ? html`<span class="checkin-review-pill is-split">split conflict</span>`
      : '';
    const quickAction =
      group.prNumber !== null
        ? html`<button type="button" class="checkin-review-group-action" data-only-pr="${group.prNumber}">Select only #${group.prNumber}</button>`
        : html`<button type="button" class="checkin-review-group-action" data-only-unattached="1">Select only these</button>`;

    return html`<li class="checkin-review-group checkin-review-pr-group${
      group.isSplitParticipant ? ' is-conflicting' : ''
    }${collapsed ? ' is-collapsed' : ''}" data-group-key="${group.key}"><div class="checkin-review-pr-group-head"><button type="button" class="checkin-review-group-toggle" data-toggle-group="${group.key}" aria-expanded="${
      collapsed ? 'false' : 'true'
    }"><span class="checkin-review-group-chevron" aria-hidden="true">${
      collapsed ? '▸' : '▾'
    }</span><span class="checkin-review-group-name">${heading}</span></button><div class="checkin-review-pr-group-meta">${originPill}${conflictPill}${quickAction}</div></div>${
      collapsed
        ? ''
        : html`<ul class="checkin-review-group-rows">${group.rows.map((entry) =>
            this.rowHtml(entry, true)
          )}</ul>`
    }</li>`;
  }

  /** The rows under their groups, the box over them and the count, keeping focus on the row that had it. */
  private showRows(): void {
    const list = this.dialog?.querySelector<HTMLElement>('.checkin-review-list');
    if (!list || !this.input) return;
    const active = document.activeElement as HTMLElement | null;
    const focused = active && list.contains(active) ? (active.dataset.path ?? null) : null;
    const prMode = this.isPrMode(this.input);

    if (this.rows.length === 0) {
      render(
        list,
        html`<li class="form-help checkin-review-nothing">${
          this.input.words.nothing ?? REVIEW_WORDS.nothing
        }</li>`
      );
    } else if (prMode) {
      const prState = checkinPrState(this.rows, this.openPrsOf(this.input));
      render(list, html`${prState.groups.map((group) => this.prGroupHtml(group))}`);
    } else {
      render(
        list,
        html`${groupsOf(this.rows).map((group) =>
          group.name === null
            ? group.rows.map((entry) => this.rowHtml(entry, false))
            : html`<li class="checkin-review-group"><span class="checkin-review-group-name">${group.name}</span><ul class="checkin-review-group-rows">${group.rows.map(
                (entry) => this.rowHtml(entry, false)
              )}</ul></li>`
        )}`
      );
    }

    for (const box of list.querySelectorAll<HTMLInputElement>('.checkin-review-box')) {
      box.checked = this.rows[Number(box.dataset.row)]?.checked === true;
      if (focused !== null && box.dataset.path === focused) box.focus();
    }
    this.showCount();
    if (prMode) this.syncPrPanels();
  }

  private showCount(): void {
    const chosen = this.rows.filter((row) => row.checked).length;
    const total = this.rows.length;
    const all = this.dialog?.querySelector<HTMLInputElement>('.checkin-review-all-box');
    if (all) {
      all.checked = total > 0 && chosen === total;
      all.indeterminate = chosen > 0 && chosen < total;
    }
    const count = this.dialog?.querySelector<HTMLElement>(`#${this.idOf('count')}`);
    if (count) count.textContent = REVIEW_WORDS.chosen(chosen, total);
  }

  private syncPrPanels(): void {
    const input = this.input;
    if (!input || !this.dialog) return;
    const container = this.dialog.querySelector<HTMLElement>('.checkin-review-pr-panels');
    if (!container) return;

    const openPrs = this.openPrsOf(input);
    const prState = checkinPrState(this.rows, openPrs);
    const effectiveTarget = resolveTargetPr(prState, this.targetChoice, openPrs);

    const divergedHtml = prState.hasDiverged ? this.divergedCalloutHtml(prState) : html``;
    const targetHtml = this.prTargetPanelHtml(prState, effectiveTarget, openPrs);
    render(container, html`${divergedHtml}${targetHtml}`);

    // Keep title label, confirm button, and footer status aligned with PR destination.
    const titleLabel = this.dialog.querySelector<HTMLElement>('.checkin-review-title-label');
    if (titleLabel) {
      titleLabel.textContent =
        effectiveTarget?.mode === 'existing' ? REVIEW_WORDS.commitMessage : REVIEW_WORDS.prTitle;
    }

    const blocked = prState.hasSplitConflict || prState.hasDiverged;
    const blockCount = (prState.hasSplitConflict ? 1 : 0) + (prState.hasDiverged ? 1 : 0);
    const footerStatus = this.dialog.querySelector<HTMLElement>('.checkin-review-footer-status');
    if (footerStatus) {
      footerStatus.hidden = false;
      footerStatus.classList.toggle('is-blocked', blocked || prState.selectedCount === 0);
      footerStatus.textContent =
        prState.selectedCount === 0
          ? 'Select at least one file'
          : blockCount > 0
            ? `${blockCount} ${blockCount === 1 ? 'issue' : 'issues'} to resolve before pushing`
            : `${prState.selectedCount} ${prState.selectedCount === 1 ? 'file' : 'files'} ready`;
    }

    const confirm = this.dialog.querySelector<HTMLButtonElement>('[data-answer="confirm"]');
    if (confirm && !this.busy) {
      confirm.disabled = blocked;
      confirm.textContent =
        effectiveTarget?.mode === 'existing'
          ? `Push commit to PR #${effectiveTarget.prNumber}`
          : prState.selectedCount > 0
            ? `Open pull request (${prState.selectedCount})`
            : input.words.confirm;
    }
  }

  private divergedCalloutHtml(prState: CheckinPrState): SafeHtml {
    const items = prState.divergedSelected;
    const first = items[0]!.row.file;
    const firstPr = first.prDiverged!.prNumber;
    const plural = items.length === 1 ? '' : 's';
    return html`<div class="checkin-review-diverged-callout" role="alert"><div><strong>Diverged card${plural} cannot be pushed yet:</strong> ${items.map(
      ({ row }, idx) =>
        html`${idx > 0 ? ', ' : ''}<code>${row.file.path}</code> (PR #${row.file.prDiverged!.prNumber} moved ahead)`
    )}.</div><div class="checkin-review-callout-actions"><button type="button" class="button button-secondary" data-uncheck-diverged="1">Uncheck diverged (${items.length})</button><button type="button" class="button checkin-review-danger-btn" data-resolve-path="${first.path}" data-resolve-pr="${firstPr}">Resolve in editor…</button></div></div>`;
  }

  private prTargetPanelHtml(
    prState: CheckinPrState,
    effectiveTarget: CheckinTargetPr | null,
    openPrs: readonly CheckinOpenPr[]
  ): SafeHtml {
    if (prState.selectedCount === 0) {
      return html`<p class="form-help checkin-review-target-empty">Select at least one file to choose a destination.</p>`;
    }

    if (prState.hasSplitConflict) {
      const prList = prState.selectedPrNumbers.map((n) => `PR #${n}`).join(' and ');
      const unattached = prState.unattachedSelectedCount;
      return html`<div class="checkin-review-split-callout" role="alert"><div><strong>Split PR block — cannot push to ${prList} in one commit.</strong> Uncheck one PR’s files above, or pick a target group below:</div><div class="checkin-review-callout-actions">${prState.selectedPrNumbers.map(
        (n) =>
          html`<button type="button" class="button button-secondary" data-keep-pr-plus="${n}">Keep PR #${n}${
            unattached > 0 ? ` + ${unattached} unattached` : ''
          }</button>`
      )}${
        unattached > 0
          ? html`<button type="button" class="button button-secondary" data-only-unattached="1">Keep only unattached (${unattached})</button>`
          : ''
      }</div></div>`;
    }

    const radioName = this.idOf('pr-target');
    if (prState.selectedPrNumbers.length === 1) {
      const prNumber = prState.selectedPrNumbers[0]!;
      const pr = openPrs.find((candidate) => candidate.number === prNumber);
      const isExisting = effectiveTarget?.mode === 'existing';
      const unattached = prState.unattachedSelectedCount;
      const metaParts: string[] = [];
      if (pr?.branch) metaParts.push(pr.branch);
      if (pr?.commits !== undefined) {
        metaParts.push(`${pr.commits} ${pr.commits === 1 ? 'commit' : 'commits'}`);
      }
      if (pr?.headSha) metaParts.push(`(${pr.headSha.slice(0, 7)})`);

      return html`<fieldset class="checkin-review-target-panel"><legend class="form-label">${REVIEW_WORDS.destination}</legend><label class="checkin-review-target-option${
        isExisting ? ' is-selected' : ''
      }"><input type="radio" name="${radioName}" value="auto" ${
        isExisting ? html`checked` : ''
      }><div class="checkin-review-target-copy"><div class="checkin-review-target-title"><strong>Push commit to open PR #${prNumber}</strong>${
        unattached > 0
          ? html` <span class="checkin-review-pill is-synced">+${unattached} new ${
              unattached === 1 ? 'file' : 'files'
            } added to #${prNumber}</span>`
          : ''
      }</div>${
        metaParts.length > 0
          ? html`<div class="checkin-review-target-meta">${metaParts.join(' · ')}</div>`
          : ''
      }</div></label><label class="checkin-review-target-option${
        !isExisting ? ' is-selected' : ''
      }"><input type="radio" name="${radioName}" value="new" ${
        !isExisting ? html`checked` : ''
      }><div class="checkin-review-target-copy"><div class="checkin-review-target-title"><strong>Open a new pull request instead</strong></div><div class="checkin-review-target-sub">Branches fresh off main with all ${prState.selectedCount} selected ${
        prState.selectedCount === 1 ? 'file' : 'files'
      }</div></div></label></fieldset>`;
    }

    // Only unattached files selected.
    const isExisting = effectiveTarget?.mode === 'existing';
    const fallbackPr =
      (this.selectedExistingPr !== null &&
      openPrs.some((pr) => pr.number === this.selectedExistingPr)
        ? this.selectedExistingPr
        : openPrs[0]?.number) ?? null;
    const chosenPrNum = isExisting ? effectiveTarget.prNumber : fallbackPr;

    return html`<fieldset class="checkin-review-target-panel"><legend class="form-label">${REVIEW_WORDS.destination}</legend><label class="checkin-review-target-option${
      !isExisting ? ' is-selected' : ''
    }"><input type="radio" name="${radioName}" value="new" ${
      !isExisting ? html`checked` : ''
    }><div class="checkin-review-target-copy"><div class="checkin-review-target-title"><strong>Open a new pull request</strong></div><div class="checkin-review-target-sub">One commit on a new branch off main (${prState.selectedCount} ${
      prState.selectedCount === 1 ? 'file' : 'files'
    })</div></div></label>${
      openPrs.length > 0 && chosenPrNum !== null
        ? html`<label class="checkin-review-target-option${
            isExisting ? ' is-selected' : ''
          }"><input type="radio" name="${radioName}" value="pr:${chosenPrNum}" ${
            isExisting ? html`checked` : ''
          }><div class="checkin-review-target-copy"><div class="checkin-review-target-title"><strong>Add these files to an existing open PR</strong></div><select class="form-input checkin-review-pr-select" aria-label="Target open pull request">${openPrs.map(
            (pr) =>
              html`<option value="${pr.number}" ${
                pr.number === chosenPrNum ? html`selected` : ''
              }>PR #${pr.number} — ${pr.branch}</option>`
          )}</select></div></label>`
        : ''
    }</fieldset>`;
  }

  // ---- what is typed and chosen ----

  private field(name: 'title' | 'body' | 'branch'): HTMLInputElement | HTMLTextAreaElement | null {
    return (
      this.dialog?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${this.idOf(name)}`) ??
      null
    );
  }

  /** The new branch's name when one is chosen, else `null`. */
  private chosenBranch(): string | null {
    if (this.input && this.isPrMode(this.input)) return null;
    const branch = this.input?.branch;
    if (!branch?.offerNew) return null;
    const name = this.field('branch')?.value ?? '';
    if (branch.current === null) return name;
    const choice = this.dialog?.querySelector<HTMLInputElement>(
      `input[name="${this.idOf('branch-choice')}"]:checked`
    );
    return choice?.value === 'new' ? name : null;
  }

  private formInput(input: CheckinReviewInput, targetPr?: CheckinTargetPr): CheckinInput {
    const prMode = this.isPrMode(input);
    return {
      rows: this.rows,
      title: this.field('title')?.value ?? '',
      body: this.field('body')?.value ?? '',
      titleRequired: input.titleRequired === true,
      branch: this.chosenBranch(),
      ...(!prMode && input.branch !== undefined ? { onBranch: input.branch.current } : {}),
      ...(targetPr !== undefined ? { targetPr } : {}),
      ...(input.context === undefined ? {} : { context: input.context }),
    };
  }

  private problemMessage(field: CheckinField, words: CheckinWords): string {
    if (field === 'files') return words.noFiles ?? REVIEW_WORDS.noFiles;
    if (field === 'title') return words.noTitle ?? REVIEW_WORDS.noTitle(words.title);
    return REVIEW_WORDS.noBranch;
  }

  // ---- asking the host ----

  private async confirm(): Promise<void> {
    const input = this.input;
    if (this.busy || !input) return;

    let targetPr: CheckinTargetPr | undefined;
    if (this.isPrMode(input)) {
      const openPrs = this.openPrsOf(input);
      const prState = checkinPrState(this.rows, openPrs);
      if (prState.hasSplitConflict || prState.hasDiverged) return;
      targetPr = resolveTargetPr(prState, this.targetChoice, openPrs) ?? undefined;
    }

    const form = this.formInput(input, targetPr);
    const problem = checkinProblem(form);
    if (problem) {
      this.showError(this.problemMessage(problem, input.words));
      this.focusField(problem, true);
      return;
    }
    const op = checkinOpOf(form);
    // A new attempt: what the last one was told no longer stands.
    this.showError(null);
    this.setBusy(true);
    const reply = await requestOp<AppShellOps, 'checkin'>(this, { type: 'checkin', ...op });
    const still = this.input === input;
    if (still) this.setBusy(false);
    else this.busy = false;
    if (reply.ok) {
      const answered: CheckinReply = {
        status: reply.status === 'started' ? 'started' : 'done',
        ...(typeof reply.message === 'string' ? { message: reply.message } : {}),
      };
      if (still) this.close();
      this.dispatchEvent(
        new CustomEvent<CheckinAccepted>(CHECKIN_ACCEPTED_EVENT, {
          detail: { op, reply: answered },
          bubbles: true,
          composed: true,
        })
      );
      if (answered.message) {
        this.dispatchEvent(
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
    this.showWaiting();
    this.showError(reply.message, reply.code);
    this.focusField(input.refusalField?.(reply.code) ?? 'error');
  }

  /** Files that came while the host answered. */
  private showWaiting(): void {
    if (this.waiting === null) return;
    this.rows = rowsFor(this.waiting, this.rows);
    this.waiting = null;
    this.diffCache.clear();
    this.showRows();
  }

  /**
   * A message under the form as text (a host's own words may span lines), or
   * none. `code` is the refusal's, when the words are a refusal's.
   */
  private showError(message: string | null, code?: string): void {
    const error = this.dialog?.querySelector<HTMLElement>(`#${this.idOf('error')}`);
    if (!error) return;
    error.hidden = message === null;
    error.textContent = message ?? '';
    if (message !== null && code !== undefined) error.dataset.code = code;
    else delete error.dataset.code;
    if (message === null) {
      for (const field of this.dialog!.querySelectorAll('[aria-invalid]')) {
        field.removeAttribute('aria-invalid');
      }
    }
  }

  private focusField(field: CheckinField | 'error', invalid = false): void {
    const target =
      field === 'files'
        ? this.dialog?.querySelector<HTMLElement>('.checkin-review-all-box')
        : field === 'error'
          ? this.dialog?.querySelector<HTMLElement>(`#${this.idOf('error')}`)
          : this.field(field);
    if (!target) return;
    if (invalid && field !== 'files') target.setAttribute('aria-invalid', 'true');
    target.focus();
  }

  private setBusy(busy: boolean): void {
    this.busy = busy;
    const dialog = this.dialog;
    if (!dialog) return;
    if (busy) dialog.setAttribute('aria-busy', 'true');
    else dialog.removeAttribute('aria-busy');
    for (const fieldset of dialog.querySelectorAll<HTMLFieldSetElement>('fieldset')) {
      fieldset.disabled = busy;
    }
    for (const name of ['title', 'body'] as const) {
      const field = this.field(name);
      if (field) field.readOnly = busy;
    }
    // Not `disabled`, which drops the focus of the button that was pressed to
    // the page behind the dialog. A press while busy is passed over in `onClick`.
    for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-answer]')) {
      if (busy) button.setAttribute('aria-disabled', 'true');
      else button.removeAttribute('aria-disabled');
    }
    const confirm = dialog.querySelector<HTMLButtonElement>('[data-answer="confirm"]');
    const words = this.input?.words;
    if (confirm && words) {
      if (busy) {
        render(
          confirm,
          html`<spl-icon class="checkin-review-spinner" icon-name="spinner" data-size="small" data-padding="none" aria-hidden="true"></spl-icon>${words.busy ?? REVIEW_WORDS.busy}`
        );
      } else if (this.input && this.isPrMode(this.input)) {
        this.syncPrPanels();
      } else {
        render(confirm, html`${words.confirm}`);
      }
    }
  }

  // ---- lazy inline diff loading ----

  private toggleDiff(path: string): void {
    if (this.expandedDiffs.has(path)) {
      this.expandedDiffs.delete(path);
      this.showRows();
      return;
    }
    this.expandedDiffs.add(path);
    const row = this.rows.find((candidate) => candidate.file.path === path);
    if (
      row &&
      row.file.diff === undefined &&
      !this.diffCache.has(path) &&
      typeof this.input?.loadDiff === 'function'
    ) {
      const session = this.sessionId;
      this.diffCache.set(path, { status: 'loading' });
      this.showRows();
      void Promise.resolve(this.input.loadDiff(path))
        .then((diff) => {
          if (session !== this.sessionId || !this.isOpen) return;
          this.diffCache.set(path, { status: 'loaded', diff: diff ?? null });
          this.showRows();
        })
        .catch(() => {
          if (session !== this.sessionId || !this.isOpen) return;
          this.diffCache.set(path, { status: 'loaded', diff: null });
          this.showRows();
        });
      return;
    }
    this.showRows();
  }

  // ---- what the person does ----

  private readonly onClick = (event: MouseEvent): void => {
    if (this.busy || !this.input || !this.dialog) return;
    const target = event.target as Element | null;
    if (!target) return;

    const answerBtn = target.closest<HTMLElement>('[data-answer]');
    if (answerBtn && this.dialog.contains(answerBtn)) {
      if (answerBtn.dataset.answer === 'confirm') void this.confirm();
      else this.close();
      return;
    }

    const diffBtn = target.closest<HTMLElement>('[data-diff-path]');
    if (diffBtn && this.dialog.contains(diffBtn)) {
      const path = diffBtn.dataset.diffPath;
      if (path) this.toggleDiff(path);
      return;
    }

    const toggleGroupBtn = target.closest<HTMLElement>('[data-toggle-group]');
    if (toggleGroupBtn && this.dialog.contains(toggleGroupBtn)) {
      const key = toggleGroupBtn.dataset.toggleGroup;
      if (key) {
        if (this.collapsedGroups.has(key)) this.collapsedGroups.delete(key);
        else this.collapsedGroups.add(key);
        this.showRows();
      }
      return;
    }

    const onlyPrBtn = target.closest<HTMLElement>('[data-only-pr]');
    if (onlyPrBtn && this.dialog.contains(onlyPrBtn)) {
      const prNum = Number(onlyPrBtn.dataset.onlyPr);
      for (const row of this.rows) row.checked = row.file.prNumber === prNum;
      this.targetChoice = 'auto';
      this.showError(null);
      this.showRows();
      return;
    }

    const keepPrPlusBtn = target.closest<HTMLElement>('[data-keep-pr-plus]');
    if (keepPrPlusBtn && this.dialog.contains(keepPrPlusBtn)) {
      const prNum = Number(keepPrPlusBtn.dataset.keepPrPlus);
      for (const row of this.rows) {
        row.checked = row.file.prNumber === prNum || row.file.prNumber === undefined;
      }
      this.targetChoice = 'auto';
      this.showError(null);
      this.showRows();
      return;
    }

    const onlyUnattachedBtn = target.closest<HTMLElement>('[data-only-unattached]');
    if (onlyUnattachedBtn && this.dialog.contains(onlyUnattachedBtn)) {
      for (const row of this.rows) row.checked = row.file.prNumber === undefined;
      this.targetChoice = 'new';
      this.showError(null);
      this.showRows();
      return;
    }

    const uncheckDivergedBtn = target.closest<HTMLElement>('[data-uncheck-diverged]');
    if (uncheckDivergedBtn && this.dialog.contains(uncheckDivergedBtn)) {
      for (const row of this.rows) {
        if (row.file.prDiverged !== undefined) row.checked = false;
      }
      this.showError(null);
      this.showRows();
      return;
    }

    const resolveBtn = target.closest<HTMLElement>('[data-resolve-path]');
    if (resolveBtn && this.dialog.contains(resolveBtn)) {
      const path = resolveBtn.dataset.resolvePath;
      const prNumber = Number(resolveBtn.dataset.resolvePr);
      if (path && Number.isInteger(prNumber)) {
        this.dispatchEvent(
          new CustomEvent<CheckinResolveCard>(RESOLVE_CARD_EVENT, {
            detail: { path, prNumber },
            bubbles: true,
            composed: true,
          })
        );
      }
    }
  };

  private readonly onKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Enter' || !this.input) return;
    // The Enter that accepts an input method's candidate is the input method's.
    if (event.isComposing || event.keyCode === 229) return;
    const target = event.target as HTMLElement;
    // Enter in a one-line field confirms; in the body, Ctrl+Enter or Cmd+Enter.
    const confirms =
      (target instanceof HTMLInputElement && target.type === 'text') ||
      (target instanceof HTMLTextAreaElement && (event.ctrlKey || event.metaKey));
    if (!confirms || !this.dialog?.contains(target)) return;
    event.preventDefault();
    void this.confirm();
  };

  private readonly onChange = (event: Event): void => {
    const target = event.target;
    if (!this.input) return;

    if (
      target instanceof HTMLSelectElement &&
      target.classList.contains('checkin-review-pr-select')
    ) {
      const prNum = Number(target.value);
      if (Number.isInteger(prNum)) {
        this.selectedExistingPr = prNum;
        this.targetChoice = `pr:${prNum}`;
        this.showError(null);
        this.syncPrPanels();
      }
      return;
    }

    if (!(target instanceof HTMLInputElement)) return;
    if (target.classList.contains('checkin-review-all-box')) {
      for (const row of this.rows) row.checked = target.checked;
      if (this.isPrMode(this.input)) {
        this.showRows();
      } else {
        for (const box of this.dialog!.querySelectorAll<HTMLInputElement>('.checkin-review-box')) {
          box.checked = target.checked;
        }
        this.showCount();
      }
      this.showError(null);
      return;
    }
    if (target.classList.contains('checkin-review-box')) {
      const row = this.rows[Number(target.dataset.row)];
      if (row) row.checked = target.checked;
      if (this.isPrMode(this.input)) {
        this.showRows();
      } else {
        this.showCount();
      }
      this.showError(null);
      return;
    }
    if (target.type === 'radio' && target.name === this.idOf('pr-target')) {
      const val = target.value;
      if (val === 'auto' || val === 'new' || val.startsWith('pr:')) {
        this.targetChoice = val as CheckinPrTargetChoice;
        if (val.startsWith('pr:')) this.selectedExistingPr = Number(val.slice(3));
        this.showError(null);
        this.syncPrPanels();
      }
      return;
    }
    if (target.type !== 'radio') return;
    this.showCount();
    this.showError(null);
  };

  private readonly onInput = (event: Event): void => {
    if (!this.input) return;
    // Typing a name chooses the new branch.
    if ((event.target as Element).id === this.idOf('branch')) {
      const radio = this.dialog?.querySelector<HTMLInputElement>(
        `input[name="${this.idOf('branch-choice')}"][value="new"]`
      );
      if (radio) radio.checked = true;
    }
    this.showError(null);
  };

  /** Closed, by any way: what was open is gone. */
  private readonly onClosed = (event: Event): void => {
    if (!this.dialog || event.target !== this.dialog) return;
    this.sessionId++;
    this.input = null;
    this.rows = [];
    this.waiting = null;
    this.expandedDiffs.clear();
    this.diffCache.clear();
    this.collapsedGroups.clear();
    if (this.busy) this.setBusy(false);
    render(this.dialog, html``);
  };
}

defineElement('checkin-review', CheckinReview);
