import { EditorSelection } from '@codemirror/state';
import { describe, expect, it, vi } from 'vitest';

import { normalModeKeymap, tabBinding } from './normal-keymap';

import type { EditorView, KeyBinding } from '@codemirror/view';

const tab: KeyBinding = { key: 'Tab', run: () => true };

const bindings = normalModeKeymap(EditorSelection, tab);
const arrowUp = bindings.find((binding) => binding.key === 'ArrowUp')!;
const arrowDown = bindings.find((binding) => binding.key === 'ArrowDown')!;

function mockView(selection: EditorSelection, movedTo: number) {
  const moved = EditorSelection.cursor(movedTo);
  const view = {
    state: { selection },
    moveVertically: vi.fn(() => moved),
    dispatch: vi.fn(),
  } as unknown as EditorView;
  return { moved, view };
}

describe('normalModeKeymap vertical selection movement', () => {
  it('moves up from the active selection head on the first key press', () => {
    const range = EditorSelection.range(2, 7);
    const selection = EditorSelection.create([range]);
    const { moved, view } = mockView(selection, 0);

    expect(arrowUp.run!(view)).toBe(true);
    expect(view.moveVertically).toHaveBeenCalledWith(range, false);
    expect(view.dispatch).toHaveBeenCalledWith({
      selection: EditorSelection.create([moved]),
      scrollIntoView: true,
      userEvent: 'select',
    });
  });

  it('moves down from the active selection head on the first key press', () => {
    const range = EditorSelection.range(7, 2);
    const selection = EditorSelection.create([range]);
    const { moved, view } = mockView(selection, 10);

    expect(arrowDown.run!(view)).toBe(true);
    expect(view.moveVertically).toHaveBeenCalledWith(range, true);
    expect(view.dispatch).toHaveBeenCalledWith({
      selection: EditorSelection.create([moved]),
      scrollIntoView: true,
      userEvent: 'select',
    });
  });

  it('defers ordinary cursor movement to CodeMirror', () => {
    const selection = EditorSelection.single(4);
    const { view } = mockView(selection, 0);

    expect(arrowUp.run!(view)).toBe(false);
    expect(arrowDown.run!(view)).toBe(false);
    expect(view.moveVertically).not.toHaveBeenCalled();
    expect(view.dispatch).not.toHaveBeenCalled();
  });

  it('retains the normal-mode indentation binding', () => {
    expect(bindings).toContain(tab);
  });
});

describe('tabBinding', () => {
  const commands = (withTab: boolean) => ({
    indentMore: vi.fn(() => true),
    indentLess: vi.fn(() => true),
    insertTab: vi.fn(() => true),
    indentsWithTab: () => withTab,
  });
  const view = {} as EditorView;

  it('indents the line where the unit is spaces', () => {
    const given = commands(false);
    const binding = tabBinding(given);
    expect(binding.key).toBe('Tab');
    expect(binding.run!(view)).toBe(true);
    expect(given.indentMore).toHaveBeenCalledWith(view);
    expect(given.insertTab).not.toHaveBeenCalled();
  });

  it('types a tab where the unit is a tab', () => {
    const given = commands(true);
    tabBinding(given).run!(view);
    expect(given.insertTab).toHaveBeenCalledWith(view);
    expect(given.indentMore).not.toHaveBeenCalled();
  });

  it('takes a unit away with Shift+Tab, whatever the unit', () => {
    for (const withTab of [true, false]) {
      const given = commands(withTab);
      expect(tabBinding(given).shift).toBe(given.indentLess);
    }
  });
});
