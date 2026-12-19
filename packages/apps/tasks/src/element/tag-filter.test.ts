// @vitest-environment jsdom
/// <reference lib="dom" />
import { afterEach, describe, expect, it, vi } from 'vitest';

import { emptyTagFilter, parseTagFilter, UNTAGGED_TAG } from '../tagFilter.js';

import { FILTER_CHANGE_EVENT, PHASE_FILTER_CHANGE_EVENT } from './tag-filter.js';

import type { TagFilterGroup } from '../tagFilter.js';
import type {
  TasksFilter,
  TasksFilterChangeDetail,
  TasksFilterPhaseOption,
  TasksPhaseFilterChangeDetail,
} from './tag-filter.js';

const TAGS = ['apps', 'polish', 'quick-win', 'formats'];
const PHASES: TasksFilterPhaseOption[] = [
  { phase: 1, label: 'Phase 1', count: 2, isCurrent: true },
  { phase: 2, label: 'Phase 2', count: 0, isCurrent: false },
];

function mustParse(expr: string): TagFilterGroup {
  const res = parseTagFilter(expr);
  if (!res.ok) throw new Error(res.message);
  return { type: res.type, op: res.op, not: res.not, children: res.children };
}

function mount(
  options: {
    tags?: readonly string[];
    tagCounts?: Readonly<Record<string, number>>;
    phases?: readonly TasksFilterPhaseOption[];
    selectedPhase?: number | null;
    value?: TagFilterGroup;
    open?: boolean;
  } = {}
): {
  el: TasksFilter;
  changes: TasksFilterChangeDetail[];
  events: CustomEvent[];
  phaseChanges: TasksPhaseFilterChangeDetail[];
} {
  const el = document.createElement('spl-tasks-filter') as TasksFilter;
  if (options.tags !== undefined) el.tags = options.tags;
  if (options.tagCounts !== undefined) el.tagCounts = options.tagCounts;
  if (options.phases !== undefined) el.phases = options.phases;
  if (options.selectedPhase !== undefined) el.selectedPhase = options.selectedPhase;
  if (options.value !== undefined) el.value = options.value;
  if (options.open !== undefined) el.open = options.open;

  const changes: TasksFilterChangeDetail[] = [];
  const events: CustomEvent[] = [];
  const phaseChanges: TasksPhaseFilterChangeDetail[] = [];
  document.body.appendChild(el);
  document.addEventListener(FILTER_CHANGE_EVENT, (event) => {
    const custom = event as CustomEvent<TasksFilterChangeDetail>;
    events.push(custom);
    changes.push(custom.detail);
  });
  document.addEventListener(PHASE_FILTER_CHANGE_EVENT, (event) => {
    phaseChanges.push((event as CustomEvent<TasksPhaseFilterChangeDetail>).detail);
  });
  return { el, changes, events, phaseChanges };
}

function changeSelect(select: HTMLSelectElement, value: string): void {
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

function pickComboTag(el: TasksFilter, path: string, tag: string): void {
  el.querySelector<HTMLButtonElement>(`.tasks-filter-combo-trigger[data-path="${path}"]`)!.click();
  el.querySelector<HTMLButtonElement>(
    `[data-action="pick-tag"][data-path="${path}"][data-tag="${tag}"]`
  )!.click();
}

function typeInInput(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.setSelectionRange?.(value.length, value.length);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('<spl-tasks-filter> collapsed state, summary pills, and unified Phase drawer', () => {
  it('renders collapsed by default with Filter toggle, no tags, no panel, and no summary pills', () => {
    const { el } = mount({ tags: TAGS, phases: PHASES });
    const toggle = el.querySelector<HTMLButtonElement>('.tasks-filter-toggle')!;
    expect(toggle).not.toBeNull();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toContain('Filter');
    expect(el.querySelector('.tasks-filter-panel')).toBeNull();
    expect(el.querySelector('.tasks-filter-pill')).toBeNull();
    expect(el.querySelector('.tasks-phase-pill')).toBeNull();
    expect(el.querySelectorAll('select')).toHaveLength(0);
    for (const tag of TAGS) {
      expect(el.textContent).not.toContain(tag);
    }
    expect(el.value).toEqual(emptyTagFilter());
  });

  it('shows a monospace tag expression pill when collapsed with an active filter, and clears on ✕', () => {
    const active = mustParse('(apps AND NOT formats)');
    const { el, changes, events } = mount({ tags: TAGS, value: active });

    expect(el.querySelector('.tasks-filter-toggle')!.textContent).toContain('Filter (1)');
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

  it('houses Phase pills inside the Filter drawer, shows Phase summary pill & count when collapsed, and emits phase-filter-change', () => {
    const { el, changes, phaseChanges } = mount({
      tags: TAGS,
      phases: PHASES,
      selectedPhase: 1,
      value: mustParse('apps'),
    });

    // Collapsed: shows both Phase 1 pill and apps pill + Filter (2).
    expect(el.querySelector('.tasks-filter-toggle')!.textContent).toContain('Filter (2)');
    expect(el.querySelector('.tasks-filter-pill--phase')?.textContent).toContain('Phase 1');
    expect(el.querySelectorAll('.tasks-filter-pill')).toHaveLength(2);

    // Clicking Phase pill ✕ clears only phase filter.
    el.querySelector<HTMLButtonElement>('.tasks-filter-phase-clear')!.click();
    expect(phaseChanges).toEqual([{ phase: null }]);
    expect(el.selectedPhase).toBeNull();
    expect(el.value.children).toHaveLength(1);
    expect(el.querySelector('.tasks-filter-toggle')!.textContent).toContain('Filter (1)');

    // Expanding shows Phase pills inside the drawer.
    el.querySelector<HTMLButtonElement>('.tasks-filter-toggle')!.click();
    const pills = [...el.querySelectorAll('.tasks-phase-pill')].map((p) => p.textContent?.trim());
    expect(pills).toEqual(['All phases', 'Phase 1 ★ (2)', 'Phase 2 (0)']);

    el.querySelector<HTMLButtonElement>('.tasks-phase-pill[data-phase-filter="2"]')!.click();
    expect(phaseChanges.at(-1)).toEqual({ phase: 2 });
    expect(el.selectedPhase).toBe(2);

    // Clear all clears both phase and tags.
    el.querySelector<HTMLButtonElement>('[data-action="clear"]')!.click();
    expect(el.selectedPhase).toBeNull();
    expect(el.value).toEqual(emptyTagFilter());
    expect(phaseChanges.at(-1)).toEqual({ phase: null });
    expect(changes.at(-1)?.expression).toBe('');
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

describe('<spl-tasks-filter> visual group builder with searchable combobox -> infix sync', () => {
  it('adds tags, toggles NOT, switches operator, picks tags via searchable combobox, adds/removes nested groups, and syncs text input', () => {
    const { el, changes } = mount({
      tags: TAGS,
      tagCounts: { apps: 4, polish: 2 },
      open: true,
    });

    // Root group has no remove button and shows empty copy initially.
    expect(el.querySelector('[data-group-path=""] [data-action="remove-node"]')).toBeNull();
    expect(el.querySelector('.tasks-filter-empty')).not.toBeNull();

    // Add first tag (defaults to first available tag: 'apps').
    el.querySelector<HTMLButtonElement>('[data-action="add-tag"][data-path=""]')!.click();
    expect(el.querySelector<HTMLInputElement>('.tasks-filter-input')!.value).toBe('apps');
    expect(changes.at(-1)?.expression).toBe('apps');

    // Opening the searchable combobox lists all tags + UNTAGGED_TAG at the end and filters live.
    el.querySelector<HTMLButtonElement>('.tasks-filter-combo-trigger[data-path="0"]')!.click();
    const allOptions = [
      ...el.querySelectorAll<HTMLButtonElement>('[data-action="pick-tag"][data-path="0"]'),
    ].map((b) => b.dataset.tag);
    expect(allOptions).toEqual([...TAGS, UNTAGGED_TAG]);

    const comboSearch = el.querySelector<HTMLInputElement>('.tasks-filter-combo-search')!;
    typeInInput(comboSearch, 'pol');
    const filteredOptions = [
      ...el.querySelectorAll<HTMLButtonElement>('[data-action="pick-tag"][data-path="0"]'),
    ].map((b) => b.dataset.tag);
    expect(filteredOptions).toEqual(['polish']);

    // Pressing Escape closes combobox without changing the tag.
    comboSearch.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(el.querySelector('.tasks-filter-combo-menu')).toBeNull();
    expect(el.querySelector<HTMLInputElement>('.tasks-filter-input')!.value).toBe('apps');

    // Add second tag, pick 'formats' through the combobox, and negate it.
    el.querySelector<HTMLButtonElement>('[data-action="add-tag"][data-path=""]')!.click();
    pickComboTag(el, '1', 'formats');
    el.querySelector<HTMLButtonElement>('[data-action="toggle-not"][data-path="1"]')!.click();
    expect(el.querySelector<HTMLInputElement>('.tasks-filter-input')!.value).toBe(
      '(apps AND NOT formats)'
    );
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

    // Add a nested group and pick 'polish' via keyboard Enter in combobox.
    el.querySelector<HTMLButtonElement>('[data-action="add-group"][data-path=""]')!.click();
    expect(el.querySelector('[data-group-path="2"]')).not.toBeNull();
    el.querySelector<HTMLButtonElement>('[data-action="add-tag"][data-path="2"]')!.click();
    el.querySelector<HTMLButtonElement>('.tasks-filter-combo-trigger[data-path="2.1"]')!.click();
    const nestedSearch = el.querySelector<HTMLInputElement>('.tasks-filter-combo-search')!;
    typeInInput(nestedSearch, 'pol');
    nestedSearch.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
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

describe('<spl-tasks-filter> infix autocomplete, unknown-tag feedback, and syntax errors', () => {
  it('offers tag/operator autocomplete on focus & input and completes via Tab or arrow+Enter', () => {
    const { el } = mount({
      tags: TAGS,
      tagCounts: { apps: 5, polish: 3, 'quick-win': 1 },
      open: true,
    });
    const input = el.querySelector<HTMLInputElement>('.tasks-filter-input')!;

    typeInInput(input, 'ap');
    const items = [...el.querySelectorAll('.tasks-filter-ac-item')];
    expect(items.length).toBeGreaterThan(0);
    expect(items[0]!.textContent).toContain('apps');
    expect(items[0]!.textContent).toContain('5 cards');

    // Tab completes the highlighted token.
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(input.value).toBe('apps ');

    // After a tag + space, suggests AND / OR operators; ArrowDown + Enter selects OR.
    typeInInput(input, 'apps ');
    expect(
      [...el.querySelectorAll('.tasks-filter-ac-item')].map(
        (n) => n.querySelector('.tasks-filter-ac-op')?.textContent
      )
    ).toEqual(['AND', 'OR']);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(input.value).toBe('apps OR ');
  });

  it('parses on Enter/Apply, shows non-blocking unknown-tag warning with suggestion, and replaces on click', () => {
    const { el, changes } = mount({ tags: TAGS, open: true });
    const input = el.querySelector<HTMLInputElement>('.tasks-filter-input')!;

    // Submit via Enter (without arrow-navigating autocomplete) with nested groups and a typo tag.
    typeInInput(input, 'apps AND (polsh OR untagged) AND NOT formats');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(changes.at(-1)?.expression).toBe('(apps AND (polsh OR untagged) AND NOT formats)');
    expect(el.querySelector('[role="alert"]')).toBeNull();

    // Non-blocking warning surfaces unknown tag + typo replacement button + builder badge.
    const warning = el.querySelector<HTMLElement>('.tasks-filter-warning[role="status"]')!;
    expect(warning).not.toBeNull();
    expect(warning.textContent).toContain('polsh');
    expect(el.querySelector('.tasks-filter-unknown-badge')?.textContent).toContain('unknown');

    const replaceBtn = el.querySelector<HTMLButtonElement>('[data-action="replace-tag"]')!;
    expect(replaceBtn.textContent).toContain('polish');
    replaceBtn.click();

    expect(changes.at(-1)?.expression).toBe('(apps AND (polish OR untagged) AND NOT formats)');
    expect(el.querySelector('.tasks-filter-warning')).toBeNull();
    expect(el.querySelector('.tasks-filter-unknown-badge')).toBeNull();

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
    expect(input.value).toBe('apps AND polish OR quick-win');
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
