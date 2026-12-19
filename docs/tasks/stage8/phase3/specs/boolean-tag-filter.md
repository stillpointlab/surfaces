---
column: done
pr: 278
completed: 2026-12-19
created: 2026-12-18T15:30:00-07:00
tags: [apps, feature, code]
---

# Spec: boolean tag filter (infix parser and visual group builder)

_From the [Stage 8 brief](../../phase1/briefs/tasks_app_redesign.md), phase 3. Self-contained
DOM-free filter engine plus `<spl-tasks-filter>` light-DOM element on `common-format/html`, ready
for Phase 4 to drop straight into both the Stage board and `/backlog`. One PR in `surfaces`._

## High-level goal

Provide a shared, inclusion-based boolean tag filter with an infix-only expression syntax (explicit
parentheses required when mixing `AND` and `OR`) synced bidirectionally with a visual group builder,
collapsed by default so no tags are dumped on screen unless the user opens or activates a filter.

## Related context

- Brief: [Stage 8 — Tasks app redesign](../../phase1/briefs/tasks_app_redesign.md)
- Seed: [boolean-tag-filter](../../phase1/seeds/boolean-tag-filter.md)
- Mockup reference: [tasks-app-redesign-mockup.html](../../phase1/spikes/tasks-app-redesign-mockup.html)
- Main files:
  - `packages/apps/tasks/src/tagFilter.ts` (new, exported from `.`)
  - `packages/apps/tasks/src/tagFilter.test.ts` (new)
  - `packages/apps/tasks/src/element/tag-filter.ts` (new, exported from `./element`)
  - `packages/apps/tasks/src/element/tag-filter.scss` (new, compiled by `tooling/gen-styles.ts`)
  - `packages/apps/tasks/src/element/tag-filter.test.ts` (new)
  - `packages/apps/tasks/src/index.ts`, `packages/apps/tasks/src/element/index.ts`

## Technical requirement

### 1. Pure DOM-free filter engine (`src/tagFilter.ts`)

- **AST types:**
  ```ts
  export const UNTAGGED_TAG = '(untagged)';

  export interface TagFilterTerm {
    type: 'tag';
    tag: string; // normalized lowercase tag, or UNTAGGED_TAG
    not: boolean;
  }

  export interface TagFilterGroup {
    type: 'group';
    op: 'AND' | 'OR';
    not: boolean;
    children: TagFilterNode[];
  }

  export type TagFilterNode = TagFilterGroup | TagFilterTerm;
  ```
- **`emptyTagFilter(): TagFilterGroup`** returns `{ type: 'group', op: 'AND', not: false, children: [] }`.
- **`isTagFilterEmpty(node)`** returns `true` when a node contains no active tag terms (recursively).
- **`parseTagFilter(input: string): Result<TagFilterGroup>`** (using `Result` from
  `@stillpointlab/common-format/app`):
  - Blank/whitespace input returns `ok(emptyTagFilter())`.
  - **Infix-only grammar:** `AND`, `OR`, `NOT` (matched case-insensitively), parentheses `(` `)`,
    and tag identifiers (case-normalized to lowercase; bare `untagged` maps to `UNTAGGED_TAG`).
  - **No implicit operator precedence:** mixing `AND` and `OR` at the same parenthesis depth fails
    with code `TASKS_FILTER_MIXED_OPERATORS` and a clear message instructing the user to group
    sub-expressions with `(...)`.
  - Unmatched parentheses, empty parentheses, trailing/dangling operators, or functional prefix
    `AND(...)` / commas fail with `TASKS_FILTER_SYNTAX_ERROR` and a readable message.
  - Always wraps a non-empty single-term top-level result inside a root `TagFilterGroup` so the
    visual builder always has a root group.
- **`serializeTagFilter(node: TagFilterNode): string`**:
  - Empty AST serializes to `''`.
  - Emits canonical parenthesized infix: multi-child groups wrap in `(...)`, single-child groups
    omit redundant outer parens unless negated (`NOT (...)`), `UNTAGGED_TAG` serializes as
    `untagged`.
  - Round-trip property: `parseTagFilter(serializeTagFilter(ast))` produces an equivalent AST for
    every valid AST.
- **`matchesTagFilter(node: TagFilterNode, cardTags: readonly string[] | undefined): boolean`**:
  - Empty AST matches every card (`true`).
  - Inclusion semantics: `tag` matches when `cardTags` contains `tag` (case-insensitive);
    `UNTAGGED_TAG` matches when `!cardTags || cardTags.length === 0`.
  - `AND` requires every non-empty child to match; `OR` requires at least one; `not` negates the
    result.

### 2. `<spl-tasks-filter>` component (`src/element/tag-filter.ts`)

- Light-DOM custom element built strictly with `html` / `render` from `@stillpointlab/common-format/html`
  and `--spl-*` tokens from `packages/common/src/styles/_tokens.scss` (passes ESLint `innerHTML`
  rule and `tooling/check-tokens.ts`).
- **Inputs / properties:**
  - `tags: readonly string[]` — available tags (registry + in-use tags from current view;
    `UNTAGGED_TAG` always appended as an option).
  - `value: TagFilterGroup` (getter/setter, defaults to `emptyTagFilter()`).
- **Collapsed default state:**
  - Renders only a compact `Filter tags ▾` toggle button (no tag chips dumped on screen).
  - When collapsed AND `!isTagFilterEmpty(value)`, renders a single monospace expression pill showing
    `serializeTagFilter(value)` with a `✕` button that clears the filter immediately.
- **Expanded state:**
  - **Infix text input** with `Apply` button (and `Enter` key) + `Clear` button. On syntax error,
    keeps the user's text intact, displays the error inline (`role="alert"`), and leaves the last
    valid filter active until fixed or cleared.
  - **Visual group builder** rendered recursively from the current AST:
    - Each group shows a `NOT` toggle (`+ NOT` / `NOT`), `Match ALL (AND)` / `Match ANY (OR)`
      selector, `+ Tag` button, `+ Group` button, and `✕` remove button (on nested groups).
    - Each term shows the parent operator (`AND`/`OR` after the first item), `IS` / `NOT` toggle,
      tag `<select>` populated from `tags` + `(untagged)` (preserving any typed tag not in the
      registry as a selectable option so custom typed expressions never lose data), and `✕` remove
      button.
    - Every visual mutation updates the text input immediately and dispatches a bubbling, composed
      `filter-change` `CustomEvent<{ ast: TagFilterGroup; expression: string }>`.
- **Accessibility:** Keyboard-navigable controls, `aria-expanded` on the toggle button, `aria-label`
  on remove/clear controls, and `role="alert"` for parse errors.

## Non-goals

- Wiring `<spl-tasks-filter>` into `<spl-task-board>` or `<spl-tasks-backlog>` (Phase 4).
- Persisting tag filter expressions to `localStorage` or the URL (can be revisited later if needed).
- Functional prefix `AND(...)` syntax (explicitly rejected by design).

## Acceptance / completion checklist

- [x] `tagFilter.ts` unit tests cover: empty filter, single tag, `NOT`, `AND`, `OR`, nested groups,
      `untagged`, case insensitivity, mixed `AND`/`OR` rejection, malformed input errors, and
      parse/serialize round-trips.
- [x] `<spl-tasks-filter>` jsdom tests cover: collapsed default (no tags rendered), active summary
      pill + clear, visual add/edit/group/NOT syncing text input, text input Enter/Apply syncing
      visual builder, and inline error display without clobbering active AST.
- [x] `npm run check` passes (`lint`, `check-tokens`, `format`, `typecheck`, `test`, `build`).
