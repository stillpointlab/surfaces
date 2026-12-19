/**
 * Pure, DOM-free boolean tag filter engine for `@stillpointlab/tasks-app`.
 *
 * Supports an infix-only boolean expression grammar (`AND`, `OR`, `NOT`,
 * parentheses, and case-normalized tag identifiers including `untagged`),
 * canonical serialization, and inclusion-based card matching. Mixing `AND` and
 * `OR` at the same parenthesis depth is rejected so users never have to reason
 * about operator precedence.
 */
import { fail, ok } from '@stillpointlab/common-format/app';

import type { Result } from '@stillpointlab/common-format/app';

/** Sentinel tag matching cards that have no tags (`!tags || tags.length === 0`). */
export const UNTAGGED_TAG = '(untagged)';

export interface TagFilterTerm {
  type: 'tag';
  /** Normalized lowercase tag, or `UNTAGGED_TAG`. */
  tag: string;
  not: boolean;
}

export interface TagFilterGroup {
  type: 'group';
  op: 'AND' | 'OR';
  not: boolean;
  children: TagFilterNode[];
}

export type TagFilterNode = TagFilterGroup | TagFilterTerm;

/** Failure code when `AND` and `OR` are mixed at the same parenthesis depth. */
export const TASKS_FILTER_MIXED_OPERATORS = 'TASKS_FILTER_MIXED_OPERATORS';

/** Failure code for malformed infix tag filter syntax. */
export const TASKS_FILTER_SYNTAX_ERROR = 'TASKS_FILTER_SYNTAX_ERROR';

/** Construct an empty root filter group (matches every card). */
export function emptyTagFilter(): TagFilterGroup {
  return { type: 'group', op: 'AND', not: false, children: [] };
}

/** Return `true` when `node` contains no active tag terms (recursively). */
export function isTagFilterEmpty(node: TagFilterNode): boolean {
  if (node.type === 'tag') return node.tag.trim() === '';
  return node.children.every(isTagFilterEmpty);
}

/** Normalize a raw tag string to lowercase, mapping `untagged` to `UNTAGGED_TAG`. */
function normalizeTag(raw: string): string {
  const lower = raw.trim().toLowerCase();
  if (lower === 'untagged' || lower === UNTAGGED_TAG) return UNTAGGED_TAG;
  return lower;
}

type Token =
  | { type: 'LPAREN'; value: '(' }
  | { type: 'RPAREN'; value: ')' }
  | { type: 'COMMA'; value: ',' }
  | { type: 'AND'; value: string }
  | { type: 'OR'; value: string }
  | { type: 'NOT'; value: string }
  | { type: 'IDENT'; value: string };

class FilterParseError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i]!;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')' });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'COMMA', value: ',' });
      i++;
      continue;
    }
    let j = i;
    while (j < input.length && !/[\s(),]/.test(input[j]!)) j++;
    const word = input.slice(i, j);
    const upper = word.toUpperCase();
    if (upper === 'AND') {
      tokens.push({ type: 'AND', value: word });
    } else if (upper === 'OR') {
      tokens.push({ type: 'OR', value: word });
    } else if (upper === 'NOT') {
      tokens.push({ type: 'NOT', value: word });
    } else {
      tokens.push({ type: 'IDENT', value: word });
    }
    i = j;
  }
  return tokens;
}

/**
 * Parse an infix boolean tag filter expression into a root `TagFilterGroup`.
 *
 * Blank input returns `ok(emptyTagFilter())`. Mixing `AND` and `OR` at the same
 * parenthesis depth fails with `TASKS_FILTER_MIXED_OPERATORS`; malformed syntax,
 * commas, or functional prefix `AND(...)` / `OR(...)` fail with
 * `TASKS_FILTER_SYNTAX_ERROR`.
 */
export function parseTagFilter(input: string): Result<TagFilterGroup> {
  const trimmed = input.trim();
  if (trimmed === '') return ok(emptyTagFilter());

  const tokens = tokenize(trimmed);
  let pos = 0;
  const peek = (): Token | undefined => tokens[pos];
  const next = (): Token | undefined => tokens[pos++];

  function parseExpr(): TagFilterNode {
    const items: TagFilterNode[] = [parseTerm()];
    let op: 'AND' | 'OR' | null = null;
    while (true) {
      const current = peek();
      if (!current || (current.type !== 'AND' && current.type !== 'OR')) break;
      next();
      const curOp = current.type;
      if (op !== null && op !== curOp) {
        throw new FilterParseError(
          TASKS_FILTER_MIXED_OPERATORS,
          `Cannot mix ${op} and ${curOp} at the same level — group sub-expressions with (...)`
        );
      }
      op = curOp;
      const upcoming = peek();
      if (!upcoming) {
        throw new FilterParseError(
          TASKS_FILTER_SYNTAX_ERROR,
          `Expected a tag or "(" after "${curOp}"`
        );
      }
      items.push(parseTerm());
    }
    if (items.length === 1) return items[0]!;
    return { type: 'group', op: op!, not: false, children: items };
  }

  function parseTerm(): TagFilterNode {
    const token = peek();
    if (!token) {
      throw new FilterParseError(TASKS_FILTER_SYNTAX_ERROR, 'Unexpected end of expression');
    }
    if (token.type === 'NOT') {
      next();
      const upcoming = peek();
      if (!upcoming) {
        throw new FilterParseError(TASKS_FILTER_SYNTAX_ERROR, 'Expected a tag or "(" after "NOT"');
      }
      const target = parseTerm();
      target.not = !target.not;
      return target;
    }
    if (token.type === 'LPAREN') {
      next();
      const inside = peek();
      if (!inside) {
        throw new FilterParseError(
          TASKS_FILTER_SYNTAX_ERROR,
          'Unclosed "(" — expected matching ")"'
        );
      }
      if (inside.type === 'RPAREN') {
        throw new FilterParseError(
          TASKS_FILTER_SYNTAX_ERROR,
          'Empty parentheses "()" are not allowed'
        );
      }
      const inner = parseExpr();
      const closing = peek();
      if (!closing) {
        throw new FilterParseError(
          TASKS_FILTER_SYNTAX_ERROR,
          'Unclosed "(" — expected matching ")"'
        );
      }
      if (closing.type === 'COMMA') {
        throw new FilterParseError(
          TASKS_FILTER_SYNTAX_ERROR,
          'Unexpected "," — use infix AND / OR operators instead of comma-separated lists'
        );
      }
      if (closing.type !== 'RPAREN') {
        throw new FilterParseError(
          TASKS_FILTER_SYNTAX_ERROR,
          `Expected closing ")" before "${closing.value}"`
        );
      }
      next();
      return inner;
    }
    if (token.type === 'IDENT') {
      next();
      return { type: 'tag', tag: normalizeTag(token.value), not: false };
    }
    if (token.type === 'AND' || token.type === 'OR') {
      const after = tokens[pos + 1];
      if (after?.type === 'LPAREN') {
        throw new FilterParseError(
          TASKS_FILTER_SYNTAX_ERROR,
          `Functional prefix "${token.type}(...)" is not supported — use infix syntax like "(a ${token.type} b)"`
        );
      }
      throw new FilterParseError(
        TASKS_FILTER_SYNTAX_ERROR,
        `Unexpected operator "${token.type}" — expected a tag or "("`
      );
    }
    if (token.type === 'COMMA') {
      throw new FilterParseError(
        TASKS_FILTER_SYNTAX_ERROR,
        'Unexpected "," — use infix AND / OR operators instead of comma-separated lists'
      );
    }
    throw new FilterParseError(TASKS_FILTER_SYNTAX_ERROR, `Unexpected token "${token.value}"`);
  }

  try {
    const ast = parseExpr();
    if (pos < tokens.length) {
      const extra = tokens[pos]!;
      if (extra.type === 'RPAREN') {
        return fail(TASKS_FILTER_SYNTAX_ERROR, 'Unmatched closing ")"');
      }
      if (extra.type === 'COMMA') {
        return fail(
          TASKS_FILTER_SYNTAX_ERROR,
          'Unexpected "," — use infix AND / OR operators instead of comma-separated lists'
        );
      }
      return fail(TASKS_FILTER_SYNTAX_ERROR, `Expected AND or OR before "${extra.value}"`);
    }
    const root: TagFilterGroup =
      ast.type === 'group' ? ast : { type: 'group', op: 'AND', not: false, children: [ast] };
    return ok(root);
  } catch (err) {
    if (err instanceof FilterParseError) return fail(err.code, err.message);
    throw err;
  }
}

/**
 * Serialize a `TagFilterNode` to canonical parenthesized infix syntax.
 *
 * Empty ASTs serialize to `''`. Multi-child groups wrap in `(...)`, single-child
 * groups omit redundant outer parentheses unless negated (`NOT (...)`), and
 * `UNTAGGED_TAG` serializes as `untagged`.
 */
export function serializeTagFilter(node: TagFilterNode): string {
  if (isTagFilterEmpty(node)) return '';
  if (node.type === 'tag') {
    const normalized = normalizeTag(node.tag);
    const atom = normalized === UNTAGGED_TAG ? 'untagged' : normalized;
    return node.not ? `NOT ${atom}` : atom;
  }
  const active = node.children.filter((child) => !isTagFilterEmpty(child));
  if (active.length === 0) return '';
  if (active.length === 1) {
    const inner = serializeTagFilter(active[0]!);
    if (!node.not) return inner;
    const alreadyParenthesized =
      active[0]!.type === 'group' &&
      !active[0]!.not &&
      inner.startsWith('(') &&
      inner.endsWith(')');
    return alreadyParenthesized ? `NOT ${inner}` : `NOT (${inner})`;
  }
  const inner = `(${active.map(serializeTagFilter).join(` ${node.op} `)})`;
  return node.not ? `NOT ${inner}` : inner;
}

/**
 * Evaluate whether a card with `cardTags` matches `node` under inclusion semantics.
 *
 * An empty filter matches every card (`true`). Tag matching is case-insensitive;
 * `UNTAGGED_TAG` matches cards with no tags (`!cardTags || cardTags.length === 0`).
 */
export function matchesTagFilter(
  node: TagFilterNode,
  cardTags: readonly string[] | undefined
): boolean {
  if (isTagFilterEmpty(node)) return true;
  const isUntagged = !cardTags || cardTags.length === 0;
  const normalizedTags = isUntagged
    ? null
    : new Set(cardTags.map((tag) => tag.trim().toLowerCase()));
  return evalNode(node, normalizedTags, isUntagged);
}

function evalNode(
  node: TagFilterNode,
  normalizedTags: ReadonlySet<string> | null,
  isUntagged: boolean
): boolean {
  if (isTagFilterEmpty(node)) return true;
  if (node.type === 'tag') {
    const target = normalizeTag(node.tag);
    const has =
      target === UNTAGGED_TAG ? isUntagged : normalizedTags !== null && normalizedTags.has(target);
    return node.not ? !has : has;
  }
  const active = node.children.filter((child) => !isTagFilterEmpty(child));
  if (active.length === 0) return true;
  const matched =
    node.op === 'AND'
      ? active.every((child) => evalNode(child, normalizedTags, isUntagged))
      : active.some((child) => evalNode(child, normalizedTags, isUntagged));
  return node.not ? !matched : matched;
}

/**
 * Collect unique normalized tag names referenced in `node` in encounter order,
 * excluding `UNTAGGED_TAG` and blank terms.
 */
export function collectTagFilterTags(node: TagFilterNode): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const walk = (current: TagFilterNode): void => {
    if (current.type === 'tag') {
      const normalized = normalizeTag(current.tag);
      if (normalized !== '' && normalized !== UNTAGGED_TAG && !seen.has(normalized)) {
        seen.add(normalized);
        out.push(normalized);
      }
      return;
    }
    for (const child of current.children) walk(child);
  };
  walk(node);
  return out;
}

/**
 * Return unique tag names referenced by `node` that are not present in
 * `knownTags` (case-insensitive, excluding `UNTAGGED_TAG`).
 */
export function findUnknownTags(node: TagFilterNode, knownTags: readonly string[]): string[] {
  const known = new Set<string>();
  for (const tag of knownTags) {
    const normalized = normalizeTag(tag);
    if (normalized !== '' && normalized !== UNTAGGED_TAG) known.add(normalized);
  }
  return collectTagFilterTags(node).filter((tag) => !known.has(tag));
}

function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const dp: number[] = new Array<number>(rows * cols).fill(0);
  for (let i = 0; i < rows; i++) dp[i * cols] = i;
  for (let j = 0; j < cols; j++) dp[j] = j;
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i * cols + j] = Math.min(
        dp[(i - 1) * cols + j]! + 1,
        dp[i * cols + (j - 1)]! + 1,
        dp[(i - 1) * cols + (j - 1)]! + cost
      );
    }
  }
  return dp[rows * cols - 1]!;
}

/**
 * Return the closest known tag within `maxDistance` edits of `unknownTag`, or
 * `null` when no plausible match exists.
 */
export function suggestClosestTag(
  unknownTag: string,
  knownTags: readonly string[],
  maxDistance = 3
): string | null {
  const target = normalizeTag(unknownTag);
  if (target === '' || target === UNTAGGED_TAG) return null;
  let bestTag: string | null = null;
  let bestDistance = maxDistance + 1;
  for (const raw of knownTags) {
    const candidate = normalizeTag(raw);
    if (candidate === '' || candidate === UNTAGGED_TAG) continue;
    if (Math.abs(candidate.length - target.length) > maxDistance) continue;
    const distance = editDistance(target, candidate);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestTag = candidate;
    }
  }
  return bestTag;
}
