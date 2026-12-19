// @vitest-environment jsdom
/// <reference lib="dom" />
import { afterEach, describe, expect, it, vi } from 'vitest';

import { emptyTagFilter, parseTagFilter, UNTAGGED_TAG } from '../tagFilter.js';

import { FILTER_CHANGE_EVENT } from './tag-filter.js';

import type { TagFilterGroup } from '../tagFilter.js';
import type { TasksFilter, TasksFilterChangeDetail } from './tag-filter.js';

const TAGS = ['apps', 'polish', 'quick-win', 'formats'];

function mustParse(expr: string): TagFilterGroup {
  const res = parseTagFilter(expr);
  if (!res.ok) throw new Error(res.message);
  return { type: res.type, op: res.op, not: res.not, children: res.children };
}

function mount(
  options: { tags?: readonly string[]; value?: TagFilterGroup; open?: boolean } = {}
): { el: TasksFilter; changes: TasksFilterChangeDetail[]; events: CustomEvent[] } {
  const el = document.createElement('spl-tasks-filter') as TasksFilter;
  if (options.tags !== undefined) el.tags = options.tags;
  if (options.value !== undefined) el.value = options.value;
  if (options.open !== undefined) el.open = options.open;

  const changes: TasksFilterChangeDetail[] = [];
  const events: CustomEvent[] = [];
  document.body.appendChild(el);
  document.body.addEventListener(FILTER_CHANGE_EVENT, (event) => {
    const custom = event as CustomEvent<TasksFilterChangeDetail>;
    events.push(custom);
    changes.push(custom.detail);
  });
  return { el, changes, events };
}

function changeSelect(select: HTMLSelectElement, value: string): void {
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

function typeInInput(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('<spl-tasks-filter> collapsed state and summary pill', () => {
  it('renders collapsed by default with no tags, no panel, and no summary pill', () => {
    const { el } = mount({ tags: TAGS });
    const toggle = el.querySelector<HTMLButtonElement>('.tasks-filter-toggle')!;
    expect(toggle).not.toBeNull();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toContain('Filter tags');
    expect(el.querySelector('.tasks-filter-panel')).toBeNull();
    expect(el.querySelector('.tasks-filter-pill')).toBeNull();
    expect(el.querySelectorAll('select')).toHaveLength(0);
    for (const tag of TAGS) {
      expect(el.textContent).not.toContain(tag);
    }
    expect(el.value).toEqual(emptyTagFilter());
  });

  it('shows a single monospace expression pill when collapsed with an active filter, and clears on ✕', () => {
    const active = mustParse('(apps AND NOT formats)');
    const { el, changes, events } = mount({ tags: TAGS, value: active });

    const pill = el.querySelector<HTMLElement>('.tasks-filter-pill')!;
    expect(pill).not.toBeNull();
    expect(pill.querySelector('.tasks-filter-pill-expr')!.textContent).toBe(
      '(apps AND NOT formats)'
    );

    const clearBtn = pill.querySelector<HTMLButtonElement>('.tasks-filter-pill-clear')!;
    expect(clearBtn.getAttribute('aria-label')).toBe('Clear tag filter');
    clearBtn.click();

    expect(el.querySelector('.tasks-filter-pill')).toBeNull();
    expect(el.value).toEqual(emptyTagFilter());
    expect(changes).toEqual([{ ast: emptyTagFilter(), expression: '' }]);
    expect(events[0]!.bubbles).toBe(true);
    expect(events[0]!.composed).toBe(true);
  });

  it('toggles expanded/collapsed panel and hides the summary pill while expanded', () => {
    const { el } = mount({ tags: TAGS, value: mustParse('apps') });
    expect(el.querySelector('.tasks-filter-pill')).not.toBeNull();

    const toggle = el.querySelector<HTMLButtonElement>('.tasks-filter-toggle')!;
    toggle.click();
    expect(el.querySelector('.tasks-filter-toggle')!.getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('.tasks-filter-panel')).not.toBeNull();
    expect(el.querySelector('.tasks-filter-pill')).toBeNull();

    el.querySelector<HTMLButtonElement>('.tasks-filter-toggle')!.click();
    expect(el.querySelector('.tasks-filter-toggle')!.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('.tasks-filter-panel')).toBeNull();
    expect(el.querySelector('.tasks-filter-pill')).not.toBeNull();
  });
});

describe('<spl-tasks-filter> visual group builder -> infix sync', () => {
  it('adds tags, toggles NOT, switches operator, adds/removes nested groups, and syncs text input', () => {
    const { el, changes } = mount({ tags: TAGS, open: true });

    // Root group has no remove button and shows empty copy initially.
    expect(el.querySelector('[data-group-path=""] [data-action="remove-node"]')).toBeNull();
    expect(el.querySelector('.tasks-filter-empty')).not.toBeNull();

    // Add first tag (defaults to first available tag: 'apps').
    el.querySelector<HTMLButtonElement>('[data-action="add-tag"][data-path=""]')!.click();
    expect(el.querySelector<HTMLInputElement>('.tasks-filter-input')!.value).toBe('apps');
    expect(changes.at(-1)?.expression).toBe('apps');

    // Every tag select appends UNTAGGED_TAG at the end.
    const options = [
      ...el.querySelectorAll<HTMLOptionElement>('[data-action="change-tag"] option'),
    ].map((o) => o.value);
    expect(options).toEqual([...TAGS, UNTAGGED_TAG]);

    // Add second tag, change it to 'formats', and negate it.
    el.querySelector<HTMLButtonElement>('[data-action="add-tag"][data-path=""]')!.click();
    const secondTag = el.querySelector<HTMLSelectElement>(
      '[data-action="change-tag"][data-path="1"]'
    )!;
    changeSelect(secondTag, 'formats');
    el.querySelector<HTMLButtonElement>('[data-action="toggle-not"][data-path="1"]')!.click();
    expect(el.querySelector<HTMLInputElement>('.tasks-filter-input')!.value).toBe(
      '(apps AND NOT formats)'
    );
    // Second term displays the parent group's operator.
    expect(el.querySelector('[data-term-path="1"] .tasks-filter-cond-op')!.textContent).toBe('AND');

    // Switch root group to OR and toggle group-level NOT.
    changeSelect(
      el.querySelector<HTMLSelectElement>('[data-action="change-op"][data-path=""]')!,
      'OR'
    );
    expect(el.querySelector<HTMLInputElement>('.tasks-filter-input')!.value).toBe(
      '(apps OR NOT formats)'
    );
    el.querySelector<HTMLButtonElement>('[data-action="toggle-not"][data-path=""]')!.click();
    expect(el.querySelector<HTMLInputElement>('.tasks-filter-input')!.value).toBe(
      'NOT (apps OR NOT formats)'
    );
    expect(
      el.querySelector<HTMLButtonElement>('[data-action="toggle-not"][data-path=""]')!.textContent
    ).toBe('NOT');

    // Add a nested group (gets opposite operator AND + one initial tag) and a remove button.
    el.querySelector<HTMLButtonElement>('[data-action="add-group"][data-path=""]')!.click();
    expect(el.querySelector('[data-group-path="2"]')).not.toBeNull();
    expect(el.querySelector('[data-action="remove-node"][data-path="2"]')).not.toBeNull();
    expect(el.querySelector<HTMLInputElement>('.tasks-filter-input')!.value).toBe(
      'NOT (apps OR NOT formats OR apps)'
    );

    // Add a second tag inside the nested group so it parenthesizes cleanly.
    el.querySelector<HTMLButtonElement>('[data-action="add-tag"][data-path="2"]')!.click();
    changeSelect(
      el.querySelector<HTMLSelectElement>('[data-action="change-tag"][data-path="2.1"]')!,
      'polish'
    );
    expect(el.querySelector<HTMLInputElement>('.tasks-filter-input')!.value).toBe(
      'NOT (apps OR NOT formats OR (apps AND polish))'
    );

    // Remove the nested group.
    el.querySelector<HTMLButtonElement>('[data-action="remove-node"][data-path="2"]')!.click();
    expect(el.querySelector('[data-group-path="2"]')).toBeNull();
    expect(el.querySelector<HTMLInputElement>('.tasks-filter-input')!.value).toBe(
      'NOT (apps OR NOT formats)'
    );
  });

  it('falls back to UNTAGGED_TAG when tags list is empty', () => {
    const { el, changes } = mount({ tags: [], open: true });
    el.querySelector<HTMLButtonElement>('[data-action="add-tag"][data-path=""]')!.click();
    expect(changes.at(-1)?.expression).toBe('untagged');
    expect(el.value.children).toEqual([{ type: 'tag', tag: UNTAGGED_TAG, not: false }]);
  });
});

describe('<spl-tasks-filter> infix text input -> visual builder sync and errors', () => {
  it('parses on Enter and Apply, updates visual builder, and preserves custom unknown tags', () => {
    const { el, changes } = mount({ tags: TAGS, open: true });
    const input = el.querySelector<HTMLInputElement>('.tasks-filter-input')!;

    // Submit via Enter with nested groups and a custom tag not in registry.
    typeInInput(input, 'apps AND (custom-tag OR untagged) AND NOT formats');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(changes.at(-1)?.expression).toBe('(apps AND (custom-tag OR untagged) AND NOT formats)');
    expect(el.querySelector<HTMLInputElement>('.tasks-filter-input')!.value).toBe(
      '(apps AND (custom-tag OR untagged) AND NOT formats)'
    );
    expect(el.querySelector('[role="alert"]')).toBeNull();

    // Custom typed tag is preserved as a selectable option in its <select>.
    const customSelect = el.querySelector<HTMLSelectElement>(
      '[data-action="change-tag"][data-path="1.0"]'
    )!;
    expect(customSelect.value).toBe('custom-tag');
    expect([...customSelect.options].map((o) => o.value)).toContain('custom-tag');
    expect([...customSelect.options].at(-1)?.value).toBe(UNTAGGED_TAG);

    // Submit via Apply button.
    const nextInput = el.querySelector<HTMLInputElement>('.tasks-filter-input')!;
    typeInInput(nextInput, 'NOT polish');
    el.querySelector<HTMLButtonElement>('[data-action="apply"]')!.click();
    expect(changes.at(-1)?.expression).toBe('NOT polish');
    expect(el.querySelector('[data-action="toggle-not"][data-path="0"]')!.textContent).toBe('NOT');

    // Clear button resets AST and text input.
    el.querySelector<HTMLButtonElement>('[data-action="clear"]')!.click();
    expect(el.value).toEqual(emptyTagFilter());
    expect(el.querySelector<HTMLInputElement>('.tasks-filter-input')!.value).toBe('');
    expect(changes.at(-1)?.expression).toBe('');
  });

  it('displays inline role="alert" error without clobbering active AST or user text', () => {
    const initial = mustParse('apps AND polish');
    const listener = vi.fn();
    const { el, changes } = mount({ tags: TAGS, value: initial, open: true });
    el.addEventListener(FILTER_CHANGE_EVENT, listener);

    const input = el.querySelector<HTMLInputElement>('.tasks-filter-input')!;
    typeInInput(input, 'apps AND polish OR quick-win');
    el.querySelector<HTMLButtonElement>('[data-action="apply"]')!.click();

    const alert = el.querySelector<HTMLElement>('[role="alert"]')!;
    expect(alert).not.toBeNull();
    expect(alert.textContent).toMatch(/parentheses|\(\.\.\.\)/i);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    // User text remains intact so they can edit it.
    expect(input.value).toBe('apps AND polish OR quick-win');
    // Last valid AST remains active and no filter-change event fired.
    expect(el.value).toEqual(initial);
    expect(changes).toHaveLength(0);
    expect(listener).not.toHaveBeenCalled();

    // Fixing the expression clears the error and updates the active AST.
    typeInInput(input, '(apps AND (polish OR quick-win))');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(
      el.querySelector<HTMLInputElement>('.tasks-filter-input')!.hasAttribute('aria-invalid')
    ).toBe(false);
    expect(changes).toHaveLength(1);
    expect(changes[0]!.expression).toBe('(apps AND (polish OR quick-win))');
  });
});
