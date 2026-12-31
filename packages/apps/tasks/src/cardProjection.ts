import { cardPreviewStart } from './cardPreview.js';
import {
  CardMeta,
  cardMetaFrom,
  parseFrontmatter,
  ReadColumnResult,
  tagsFrom,
  titleFrom,
} from './frontmatter.js';

import type { SharedTaskExcerptSegment, SharedTasksManifest } from './types.js';

const MAX_EXCERPT_CHARS = 200;

/**
 * Everything card rendering needs from one file's bytes — the projection a
 * board card is built from, whichever tier supplied the content (a user's
 * draft, the good's latest version, or the upstream blob of a tracked file;
 * ADR-0023).
 *
 * Deliberately manifest-independent apart from the frontmatter key: a
 * projection is cached under the immutable blob sha, so nothing that a
 * tasks.yaml edit can change (declared column ids, the default column) may be
 * baked into it. Resolving the raw `column` against the manifest is the
 * caller's job — {@link resolveProjectionColumn}.
 */
export interface CardProjection {
  /**
   * The frontmatter column value as authored (string values only); null when
   * the key is missing, non-string, or the block did not parse.
   */
  column: string | null;
  /** Set when the frontmatter block exists but could not be parsed. */
  parseError?: string;
  /** Frontmatter `title:`, when it is a non-blank string. */
  title?: string;
  /** Frontmatter `tags:`; null when absent or not a list. */
  tags: string[] | null;
  /** Frontmatter `related:` as authored: card paths from the manifest's folder. */
  related?: string[];
  /** Frontmatter `blocked:` / `completed:` / `pr:`. */
  meta: CardMeta;
  /**
   * Structured ~200-char body excerpt (preserving headings as bold segments).
   * Omitted when the body yields no visible text.
   */
  excerpt?: SharedTaskExcerptSegment[];
  /** The start of the body as Markdown (`cardPreviewStart`). */
  preview?: string;
}

function stripInlineMarkdown(line: string): string {
  return line
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
    .replace(/`+([^`]+)`+/g, '$1')
    .replace(/\*\*\*([^*]+)\*\*\*/g, '$1')
    .replace(/(^|[^\w])___([^_]+)___(?=[^\w]|$)/g, '$1$2')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[^\w])__([^_]+)__(?=[^\w]|$)/g, '$1$2')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/(^|[^\w])_([^_\n]+)_(?=[^\w]|$)/g, '$1$2')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripListPrefix(line: string): string {
  return line
    .replace(/^[-*+]\s+\[[ xX]\]\s+/, '')
    .replace(/^[-*+]\s+/, '')
    .replace(/^\d+[.)]\s+/, '');
}

/** The longest title taken from a body's line. */
const MAX_DERIVED_TITLE_CHARS = 80;

/**
 * A title for a card that was given none: its body's first line of text, be it a
 * heading, a paragraph or a list item, without its Markdown and cut at a word.
 * `undefined` when no line holds a letter or a number.
 */
export function titleFromBody(body: string): string | undefined {
  const text = body.replace(/<!--[\s\S]*?(?:-->|$)/g, '');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (/^(?:`{3,}|~{3,})/.test(line)) continue;
    const plain = line.replace(/^(?:>\s*)+/, '').replace(/^#{1,6}\s+(.*?)(?:\s+#+)?$/, '$1');
    const title = stripInlineMarkdown(stripListPrefix(plain));
    if (!/[\p{L}\p{N}]/u.test(title)) continue;
    // One long unbroken word has no boundary to cut at.
    return (
      truncateAtWordBoundary(title, MAX_DERIVED_TITLE_CHARS) ||
      title.slice(0, MAX_DERIVED_TITLE_CHARS)
    );
  }
  return undefined;
}

function pushSegment(segments: SharedTaskExcerptSegment[], text: string, bold: boolean): void {
  if (text === '') return;
  if (bold) {
    segments.push({ text, bold: true });
    return;
  }
  const prev = segments[segments.length - 1];
  if (prev && !prev.bold) {
    prev.text = `${prev.text} ${text}`;
  } else {
    segments.push({ text });
  }
}

function truncateAtWordBoundary(text: string, maxChars: number): string {
  if (maxChars <= 0) return '';
  if (text.length <= maxChars) return text;
  if (text[maxChars] === ' ') return text.slice(0, maxChars).trimEnd();
  const slice = text.slice(0, maxChars);
  const lastSpace = slice.lastIndexOf(' ');
  if (lastSpace > 0) return slice.slice(0, lastSpace).trimEnd();
  return '';
}

function capExcerpt(
  pieces: readonly SharedTaskExcerptSegment[]
): SharedTaskExcerptSegment[] | undefined {
  if (pieces.length === 0) return undefined;
  const totalLength =
    pieces.reduce((sum, seg) => sum + seg.text.length, 0) + Math.max(0, pieces.length - 1);
  if (totalLength <= MAX_EXCERPT_CHARS) {
    const merged: SharedTaskExcerptSegment[] = [];
    for (const seg of pieces) pushSegment(merged, seg.text, seg.bold === true);
    return merged.length > 0 ? merged : undefined;
  }

  // Reserve 1 char for the trailing ellipsis so the combined string stays <= MAX_EXCERPT_CHARS.
  const budget = MAX_EXCERPT_CHARS - 1;
  const out: SharedTaskExcerptSegment[] = [];
  let used = 0;

  for (const seg of pieces) {
    const sep = out.length > 0 ? 1 : 0;
    if (used + sep + seg.text.length <= budget) {
      pushSegment(out, seg.text, seg.bold === true);
      used += sep + seg.text.length;
      continue;
    }

    const avail = budget - used - sep;
    const clipped = truncateAtWordBoundary(seg.text, avail);
    if (clipped !== '') {
      pushSegment(out, `${clipped}…`, seg.bold === true);
    } else if (out.length === 0) {
      const hard = seg.text.slice(0, Math.max(1, avail)).trimEnd();
      if (hard !== '') pushSegment(out, `${hard}…`, seg.bold === true);
    } else {
      const last = out[out.length - 1]!;
      last.text = `${last.text.trimEnd()}…`;
    }
    break;
  }

  return out.length > 0 ? out : undefined;
}

/**
 * Extract a structured ~200-char plain-text excerpt from a card's Markdown body,
 * skipping fenced code blocks, template guidance blockquotes, HTML comments,
 * horizontal rules, and a leading H1 title, while preserving ATX headings as
 * `{ text, bold: true }` segments.
 */
function extractCardExcerpt(body: string): SharedTaskExcerptSegment[] | undefined {
  const lines = body.split(/\r?\n/);
  const pieces: SharedTaskExcerptSegment[] = [];
  let fence: { char: '`' | '~'; length: number } | null = null;
  let inHtmlComment = false;
  let skippedFirstH1 = false;
  let rawLength = 0;

  for (const rawLine of lines) {
    if (!inHtmlComment) {
      if (fence !== null) {
        const closeRe = new RegExp(`^\\s{0,3}${fence.char}{${fence.length},}\\s*$`);
        if (closeRe.test(rawLine)) fence = null;
        continue;
      }
      const openFence = /^\s{0,3}(`{3,}|~{3,})/.exec(rawLine);
      if (openFence) {
        const marker = openFence[1]!;
        fence = { char: marker[0] as '`' | '~', length: marker.length };
        continue;
      }
    }

    // Strip single-line and multi-line HTML comments outside fenced code blocks.
    let line = rawLine;
    if (inHtmlComment) {
      const end = line.indexOf('-->');
      if (end === -1) continue;
      line = line.slice(end + 3);
      inHtmlComment = false;
    }
    while (line.includes('<!--')) {
      const start = line.indexOf('<!--');
      const end = line.indexOf('-->', start + 4);
      if (end === -1) {
        line = line.slice(0, start);
        inHtmlComment = true;
        break;
      }
      line = `${line.slice(0, start)} ${line.slice(end + 3)}`;
    }

    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('>')) continue;
    if (/^([-*_])(?:\s*\1){2,}$/.test(trimmed)) continue;

    const heading = /^(#{1,6})\s+(.+?)(?:\s+#+\s*)?$/.exec(trimmed);
    if (heading) {
      const hashes = heading[1]!;
      if (hashes === '#' && !skippedFirstH1 && pieces.length === 0) {
        skippedFirstH1 = true;
        continue;
      }
      const clean = stripInlineMarkdown(heading[2]!);
      if (clean !== '') {
        pieces.push({ text: clean, bold: true });
        rawLength += clean.length + 1;
      }
    } else {
      const clean = stripInlineMarkdown(stripListPrefix(trimmed));
      if (clean !== '') {
        pieces.push({ text: clean });
        rawLength += clean.length + 1;
      }
    }

    if (rawLength > MAX_EXCERPT_CHARS + 80) break;
  }

  return capExcerpt(pieces);
}

/**
 * Project a card file's content in ONE frontmatter parse. Extracted from the
 * board service so tracked (good-less) files and imported goods are rendered
 * by exactly the same code — the two content tiers ADR-0023 leaves permanently
 * in place must never drift apart.
 */
export function parseCardProjection(content: string, frontmatterKey: string): CardProjection {
  const { data, parseError, body } = parseFrontmatter(content);
  const raw = data?.[frontmatterKey];
  const title = titleFrom(data);
  const excerpt = extractCardExcerpt(body);
  const preview = cardPreviewStart(body);
  const related = tagsFrom(data, 'related') ?? [];
  return {
    column: typeof raw === 'string' ? raw : null,
    ...(parseError !== undefined ? { parseError } : {}),
    ...(title !== undefined ? { title } : {}),
    tags: tagsFrom(data),
    ...(related.length > 0 ? { related } : {}),
    meta: cardMetaFrom(data),
    ...(excerpt !== undefined ? { excerpt } : {}),
    ...(preview !== undefined ? { preview } : {}),
  };
}

/**
 * Resolve a projection's authored column against the manifest: a declared id
 * passes through, anything else is null with the offending id reported (⇒
 * needs-attention). Same contract as `readColumn`, minus the re-parse.
 */
export function resolveProjectionColumn(
  projection: CardProjection,
  manifest: SharedTasksManifest
): ReadColumnResult {
  if (projection.parseError !== undefined) {
    return { column: null, parseError: projection.parseError };
  }
  if (projection.column === null) return { column: null };
  const declared = manifest.columns.some((column) => column.id === projection.column);
  return declared
    ? { column: projection.column }
    : { column: null, undeclaredId: projection.column };
}

/**
 * The column a card actually renders in. Board cards with no column key sit in
 * the default column; corrupt frontmatter and undeclared ids stay null (⇒
 * needs-attention). Pool cards never have a column — membership is the
 * location (ADR-0020).
 */
export function effectiveColumn(
  read: ReadColumnResult,
  manifest: SharedTasksManifest,
  location: 'board' | 'pool'
): string | null {
  if (location === 'pool') return null;
  if (read.column !== null) return read.column;
  return read.parseError === undefined && read.undeclaredId === undefined
    ? manifest.defaultColumn
    : null;
}

/**
 * The non-fatal card problem a column read implies: an undeclared column id on
 * a board, or a hand-edited (and therefore ignored) column key on a pooled
 * card. Undefined when the column is unremarkable.
 */
export function columnWarning(
  read: ReadColumnResult,
  manifest: SharedTasksManifest,
  location: 'board' | 'pool'
): string | undefined {
  const pooledWarning = `pooled cards carry no '${manifest.frontmatterKey}:' key (ignored)`;
  if (read.undeclaredId !== undefined) {
    return location === 'pool'
      ? pooledWarning
      : `'${read.undeclaredId}' is not a column declared in tasks.yaml`;
  }
  if (location === 'pool' && read.parseError === undefined && read.column !== null) {
    return pooledWarning;
  }
  return undefined;
}
