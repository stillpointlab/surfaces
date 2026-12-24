// Pure line-level diff helper for inline `Diff ▾` boxes in `<checkin-review>`
// and the per-card push dialog. Uses LCS for crisp minimal hunks on normal
// files with a fast fallback for large files, and trims long unchanged runs.

export interface InlineDiffLine {
  kind: 'ctx' | 'add' | 'del';
  text: string;
}

const CONTEXT_RADIUS = 3;
const MAX_LCS_CELLS = 200_000;
const MAX_RENDERED_LINES = 250;

function splitLines(text: string): string[] {
  if (text === '') return [];
  const normalized = text.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  // Drop trailing empty element from a final newline so it doesn't render as a phantom blank line.
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

function lcsDiff(a: readonly string[], b: readonly string[]): InlineDiffLine[] {
  const m = a.length;
  const n = b.length;
  const dp = new Uint32Array((m + 1) * (n + 1));
  const width = n + 1;

  for (let i = m - 1; i >= 0; i--) {
    const row = i * width;
    const nextRow = (i + 1) * width;
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[row + j] = dp[nextRow + j + 1]! + 1;
      } else {
        const down = dp[nextRow + j]!;
        const right = dp[row + j + 1]!;
        dp[row + j] = down >= right ? down : right;
      }
    }
  }

  const out: InlineDiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ kind: 'ctx', text: `  ${b[j]!}` });
      i++;
      j++;
    } else if (dp[(i + 1) * width + j]! >= dp[i * width + (j + 1)]!) {
      out.push({ kind: 'del', text: `- ${a[i]!}` });
      i++;
    } else {
      out.push({ kind: 'add', text: `+ ${b[j]!}` });
      j++;
    }
  }
  while (i < m) {
    out.push({ kind: 'del', text: `- ${a[i]!}` });
    i++;
  }
  while (j < n) {
    out.push({ kind: 'add', text: `+ ${b[j]!}` });
    j++;
  }
  return out;
}

function linearFallbackDiff(a: readonly string[], b: readonly string[]): InlineDiffLine[] {
  const out: InlineDiffLine[] = [];
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i++) {
    if (a[i] === b[i]) {
      out.push({ kind: 'ctx', text: `  ${b[i]!}` });
    } else {
      if (a[i] !== undefined) out.push({ kind: 'del', text: `- ${a[i]!}` });
      if (b[i] !== undefined) out.push({ kind: 'add', text: `+ ${b[i]!}` });
    }
  }
  return out;
}

function collapseContext(raw: readonly InlineDiffLine[]): InlineDiffLine[] {
  const hasChange = raw.some((line) => line.kind !== 'ctx');
  if (!hasChange) return [];

  const keep = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    if (raw[i]!.kind === 'ctx') continue;
    const start = Math.max(0, i - CONTEXT_RADIUS);
    const end = Math.min(raw.length - 1, i + CONTEXT_RADIUS);
    for (let k = start; k <= end; k++) keep[k] = 1;
  }

  const out: InlineDiffLine[] = [];
  let skipping = false;
  for (let i = 0; i < raw.length; i++) {
    if (keep[i]) {
      skipping = false;
      out.push(raw[i]!);
    } else if (!skipping) {
      skipping = true;
      out.push({ kind: 'ctx', text: '…' });
    }
  }
  return out;
}

/**
 * Compute concise inline diff lines comparing `base` (left / removed) to
 * `current` (right / added). Returns an empty array when both inputs match.
 */
export function buildInlineDiffLines(base: string, current: string): InlineDiffLine[] {
  if (base === current) return [];
  const a = splitLines(base);
  const b = splitLines(current);

  // Trim identical prefix & suffix first so LCS only runs on the changed span.
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix++;
  }

  const midA = a.slice(prefix, a.length - suffix);
  const midB = b.slice(prefix, b.length - suffix);
  const midDiff =
    midA.length * midB.length <= MAX_LCS_CELLS
      ? lcsDiff(midA, midB)
      : linearFallbackDiff(midA, midB);

  const combined: InlineDiffLine[] = [
    ...a.slice(0, prefix).map((line): InlineDiffLine => ({ kind: 'ctx', text: `  ${line}` })),
    ...midDiff,
    ...a
      .slice(a.length - suffix)
      .map((line): InlineDiffLine => ({ kind: 'ctx', text: `  ${line}` })),
  ];

  const collapsed = collapseContext(combined);
  if (collapsed.length > MAX_RENDERED_LINES) {
    return [
      ...collapsed.slice(0, MAX_RENDERED_LINES),
      { kind: 'ctx', text: `… (${collapsed.length - MAX_RENDERED_LINES} more lines omitted)` },
    ];
  }
  return collapsed;
}
