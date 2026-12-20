import type { EditorSelection } from '@codemirror/state';
import type { Command, EditorView, KeyBinding } from '@codemirror/view';

const moveSelectionVertically = (
  EditorSelectionType: typeof EditorSelection,
  forward: boolean
): Command => {
  return (view) => {
    const { selection } = view.state;
    if (selection.ranges.every((range) => range.empty)) return false;

    const ranges = selection.ranges.map((range) => view.moveVertically(range, forward));
    view.dispatch({
      selection: EditorSelectionType.create(ranges, selection.mainIndex),
      scrollIntoView: true,
      userEvent: 'select',
    });
    return true;
  };
};

/** What Tab does in normal mode, from the engine's commands and the editor's unit. */
export interface TabCommands {
  /** Indent the selected lines by one unit. */
  indentMore: Command;
  /** Take one unit of indentation from the selected lines. */
  indentLess: Command;
  /** A tab at the caret, or an indent where text is selected. */
  insertTab: Command;
  /** Whether the editor's unit is a tab, for the state the key is pressed in. */
  indentsWithTab(view: EditorView): boolean;
}

/**
 * Tab and Shift+Tab. Where the unit is spaces, Tab indents the line wherever
 * the caret is. Where it is a tab, Tab types one at the caret (so a recipe line
 * or a tab-separated one can be written) and indents a selection.
 */
export function tabBinding(commands: TabCommands): KeyBinding {
  return {
    key: 'Tab',
    run: (view) =>
      commands.indentsWithTab(view) ? commands.insertTab(view) : commands.indentMore(view),
    shift: commands.indentLess,
  };
}

export function normalModeKeymap(
  EditorSelectionType: typeof EditorSelection,
  tab: KeyBinding
): readonly KeyBinding[] {
  return [
    { key: 'ArrowUp', run: moveSelectionVertically(EditorSelectionType, false) },
    { key: 'ArrowDown', run: moveSelectionVertically(EditorSelectionType, true) },
    tab,
  ];
}
