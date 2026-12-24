// The review's pure parts: its rows from the files and the rows before them,
// the groups (classic or PR-aware) the rows sit under, split-PR / divergence
// analysis, what is missing before the host can be asked, and the op from what
// is chosen and typed. DOM-free, so a host can test what it sends without the
// element.

import type { AppShellOps, CheckinTargetPr } from '@stillpointlab/common-format/app';

/** An open pull request that a PR-aware host exposes to `<checkin-review>`. */
export interface CheckinOpenPr {
  number: number;
  url?: string;
  branch: string;
  headSha: string;
  origin: 'cm' | 'agent';
  commits?: number;
  updatedAt?: string;
}

/** Base vs current file bytes for inline row `Diff ▾` expansion. */
export interface CheckinFileDiff {
  base: string;
  current: string;
}

/** Divergence metadata for a file whose open PR branch moved ahead of the local draft. */
export interface CheckinFileDivergence {
  prNumber: number;
  branch: string;
  headSha: string;
}

/** One file the review offers. */
export interface CheckinFile {
  path: string;
  /** For a moved file, where it was. */
  from?: string;
  /** What changed, in the host's or the app's words: "content edited", "todo → done", "new". */
  label: string;
  /** A heading the row sits under: "Phase 2", "Pool & config". */
  group?: string;
  /** Open PR number this file currently belongs to (PR-aware hosts). */
  prNumber?: number;
  /** Present when both the open PR branch and local draft changed for this file. */
  prDiverged?: CheckinFileDivergence;
  /** Optional pre-supplied diff bytes for inline `Diff ▾` expansion. */
  diff?: CheckinFileDiff;
}

/** One row: a file, and whether it is checked. */
export interface CheckinRow {
  file: CheckinFile;
  checked: boolean;
}

/** The op the review asks its host. */
export type CheckinOp = AppShellOps['checkin']['op'];

/** The host's answer to it, when it took the check-in. */
export type CheckinReply = AppShellOps['checkin']['reply'];

/**
 * The rows for `files`. A path already shown keeps its check; a path that was
 * not (a file that changed while the review was open) starts unchecked, so
 * nothing is checked in that was not there to see when it was checked. With no
 * rows before (the review opening), every row starts checked.
 */
export function rowsFor(
  files: readonly CheckinFile[],
  before: readonly CheckinRow[] | null = null
): CheckinRow[] {
  const was = new Map(before?.map((row) => [row.file.path, row.checked]));
  return files.map((file) => ({
    file,
    checked: before === null ? true : (was.get(file.path) ?? false),
  }));
}

/** A run of rows under one heading (`null`: no heading), with each row's index among all rows. */
export interface CheckinGroup {
  name: string | null;
  rows: { row: CheckinRow; index: number }[];
}

/**
 * The rows gathered by group: the groups in the order each first appears, the
 * rows in their own order within one. Rows with no group form a group with no
 * heading, where the first of them appears.
 */
export function groupsOf(rows: readonly CheckinRow[]): CheckinGroup[] {
  const groups = new Map<string | null, CheckinGroup>();
  rows.forEach((row, index) => {
    const name = row.file.group === undefined || row.file.group === '' ? null : row.file.group;
    let group = groups.get(name);
    if (!group) {
      group = { name, rows: [] };
      groups.set(name, group);
    }
    group.rows.push({ row, index });
  });
  return [...groups.values()];
}

/** A PR-grouped section in `<checkin-review>` v2 (`prNumber === null` is unattached files). */
export interface CheckinPrGroup {
  key: string;
  prNumber: number | null;
  pr: CheckinOpenPr | null;
  /** True when the current selection spans multiple open PRs and this group has a checked file. */
  isSplitParticipant: boolean;
  rows: { row: CheckinRow; index: number }[];
}

/** Pure PR-mode selection analysis for `<checkin-review>` v2. */
export interface CheckinPrState {
  selectedCount: number;
  /** Distinct open PR numbers represented in the currently checked rows (in order of appearance). */
  selectedPrNumbers: number[];
  /** Number of checked rows that are not attached to any open PR. */
  unattachedSelectedCount: number;
  /** True when checked rows span 2+ distinct open PRs. */
  hasSplitConflict: boolean;
  /** Checked rows that have `prDiverged`. */
  divergedSelected: { row: CheckinRow; index: number }[];
  hasDiverged: boolean;
  /** Bordered groups: one per open PR present among files, followed by unattached files if any. */
  groups: CheckinPrGroup[];
}

/** User choice in the PR destination picker: `'auto'`, `'new'`, or `'pr:<number>'`. */
export type CheckinPrTargetChoice = 'auto' | 'new' | `pr:${number}`;

/** Group rows by PR membership and compute split-PR & divergence blocks. */
export function checkinPrState(
  rows: readonly CheckinRow[],
  openPrs: readonly CheckinOpenPr[] = []
): CheckinPrState {
  const prByNum = new Map<number, CheckinOpenPr>(openPrs.map((pr) => [pr.number, pr]));
  const selectedPrSet = new Set<number>();
  let selectedCount = 0;
  let unattachedSelectedCount = 0;
  const divergedSelected: { row: CheckinRow; index: number }[] = [];

  rows.forEach((row, index) => {
    if (!row.checked) return;
    selectedCount++;
    if (row.file.prNumber !== undefined) selectedPrSet.add(row.file.prNumber);
    else unattachedSelectedCount++;
    if (row.file.prDiverged !== undefined) divergedSelected.push({ row, index });
  });

  const selectedPrNumbers = [...selectedPrSet];
  const hasSplitConflict = selectedPrNumbers.length > 1;
  const hasDiverged = divergedSelected.length > 0;

  const prBuckets = new Map<number, { row: CheckinRow; index: number }[]>();
  const unattached: { row: CheckinRow; index: number }[] = [];

  rows.forEach((row, index) => {
    const prNumber = row.file.prNumber;
    if (prNumber !== undefined) {
      let bucket = prBuckets.get(prNumber);
      if (!bucket) {
        bucket = [];
        prBuckets.set(prNumber, bucket);
      }
      bucket.push({ row, index });
    } else {
      unattached.push({ row, index });
    }
  });

  const groups: CheckinPrGroup[] = [];
  for (const [prNumber, bucket] of prBuckets) {
    groups.push({
      key: `pr-${prNumber}`,
      prNumber,
      pr: prByNum.get(prNumber) ?? null,
      isSplitParticipant: hasSplitConflict && bucket.some(({ row }) => row.checked),
      rows: bucket,
    });
  }
  if (unattached.length > 0) {
    groups.push({
      key: 'unattached',
      prNumber: null,
      pr: null,
      isSplitParticipant: false,
      rows: unattached,
    });
  }

  return {
    selectedCount,
    selectedPrNumbers,
    unattachedSelectedCount,
    hasSplitConflict,
    divergedSelected,
    hasDiverged,
    groups,
  };
}

/**
 * Resolve the effective `targetPr` for a PR-aware selection given the user's
 * destination picker choice. Returns `null` when submission is blocked
 * (empty selection, split PR conflict, or diverged selection).
 */
export function resolveTargetPr(
  prState: CheckinPrState,
  choice: CheckinPrTargetChoice,
  openPrs: readonly CheckinOpenPr[] = []
): CheckinTargetPr | null {
  if (prState.selectedCount === 0 || prState.hasSplitConflict || prState.hasDiverged) {
    return null;
  }
  if (prState.selectedPrNumbers.length === 1) {
    if (choice === 'new') return { mode: 'new' };
    return { mode: 'existing', prNumber: prState.selectedPrNumbers[0]! };
  }
  // Only unattached files selected: default is a new PR; user can opt into an existing open PR.
  if (choice.startsWith('pr:')) {
    const prNumber = Number(choice.slice(3));
    if (Number.isInteger(prNumber) && openPrs.some((pr) => pr.number === prNumber)) {
      return { mode: 'existing', prNumber };
    }
  }
  return { mode: 'new' };
}

/** What the form holds when confirm is pressed. */
export interface CheckinInput {
  rows: readonly CheckinRow[];
  title: string;
  body: string;
  /** Whether an empty title is refused. */
  titleRequired: boolean;
  /** `null` for no new branch; the name typed for a new one. */
  branch: string | null;
  /** The current branch the review shows (`null`: not on one); absent when it shows none. */
  onBranch?: string | null;
  /** Target PR destination when operating in PR-aware mode. */
  targetPr?: CheckinTargetPr;
  context?: Record<string, unknown>;
}

/** Which part of the form a problem sends focus back to. */
export type CheckinField = 'files' | 'title' | 'branch';

/** What is missing before the host can be asked, and the field to go back to. */
export function checkinProblem(input: CheckinInput): CheckinField | null {
  if (!input.rows.some((row) => row.checked)) return 'files';
  if (input.titleRequired && input.title.trim() === '') return 'title';
  if (input.branch !== null && input.branch.trim() === '') return 'branch';
  return null;
}

/** The body as it is sent: blank lines before it and space after it dropped, its own indents kept. */
export function bodyOf(body: string): string {
  const kept = body.replace(/^\s*\n/, '').trimEnd();
  return kept.trim() === '' ? '' : kept;
}

/**
 * The whole message a host over git commits: the title, then a blank line and
 * the body when there is one.
 */
export function messageOf(title: string, body: string): string {
  const head = title.trim();
  const rest = bodyOf(body);
  return rest === '' ? head : `${head}\n\n${rest}`;
}

/**
 * The op: each checked row's path, a moved one's old path too; the title, body,
 * branch and targetPr when given, and the current branch the review showed.
 */
export function checkinOpOf(input: CheckinInput): CheckinOp {
  const paths: string[] = [];
  for (const { file, checked } of input.rows) {
    if (!checked) continue;
    paths.push(file.path);
    if (file.from !== undefined && file.from !== file.path) paths.push(file.from);
  }
  const title = input.title.trim();
  const body = bodyOf(input.body);
  const branch = input.branch?.trim() ?? '';
  return {
    paths,
    ...(title === '' ? {} : { title }),
    ...(body === '' ? {} : { body }),
    ...(branch === '' ? {} : { branch }),
    ...(input.onBranch === undefined ? {} : { onBranch: input.onBranch }),
    ...(input.targetPr === undefined ? {} : { targetPr: input.targetPr }),
    ...(input.context === undefined ? {} : { context: input.context }),
  };
}
