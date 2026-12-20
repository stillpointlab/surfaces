import { EditorState, TextSelection } from 'prosemirror-state';
import { addColumnAfter, addRowAfter, tableEditing } from 'prosemirror-tables';
import { describe, expect, it } from 'vitest';

import { getMarkdownParser, getMarkdownSerializer } from './prosemirror-markdown';
import { columnAlignment } from './table-align';

import type { Node } from 'prosemirror-model';
import type { Command } from 'prosemirror-state';

const parser = getMarkdownParser();

const TABLE = '| L | R |\n| :--- | ---: |\n| one | 2 |\n';

/** A state on `markdown` with the cursor in the text "one", and `command` run on it. */
function after(markdown: string, command: Command): EditorState {
  const doc = parser.parse(markdown);
  let at = -1;
  doc.descendants((node, pos) => {
    if (node.isText && node.text === 'one') at = pos + 1;
  });
  let state = EditorState.create({ doc, plugins: [columnAlignment(), tableEditing()] });
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, at)));
  command(state, (tr) => {
    state = state.apply(tr);
  });
  return state;
}

function aligns(doc: Node): unknown[][] {
  const rows: unknown[][] = [];
  doc.descendants((node) => {
    if (node.type.name === 'table_row') {
      const row: unknown[] = [];
      node.forEach((cell) => row.push(cell.attrs.align));
      rows.push(row);
    }
  });
  return rows;
}

describe('a table column\u2019s alignment, after an edit', () => {
  it('is given to the cells of a row added to the table', () => {
    const state = after(TABLE, addRowAfter);
    expect(aligns(state.doc)).toEqual([
      ['left', 'right'],
      ['left', 'right'],
      ['left', 'right'],
    ]);
  });

  it('is none for a column added to the table, and the others keep theirs', () => {
    const state = after(TABLE, addColumnAfter);
    expect(aligns(state.doc)).toEqual([
      ['left', null, 'right'],
      ['left', null, 'right'],
    ]);
    expect(getMarkdownSerializer().serialize(state.doc)).toBe(
      '| L |  | R |\n| :--- | --- | ---: |\n| one |  | 2 |\n'
    );
  });

  it('changes nothing in a table whose cells already agree', () => {
    const doc = parser.parse(TABLE);
    const state = EditorState.create({ doc, plugins: [columnAlignment()] });
    const next = state.apply(state.tr.insertText('x', 1 + 1 + 1 + 1 + 1));
    expect(aligns(next.doc)).toEqual(aligns(doc));
  });

  it('reaches a table inside a quote', () => {
    const state = after('> | L | R |\n> | :--- | ---: |\n> | one | 2 |\n', addRowAfter);
    expect(aligns(state.doc)[2]).toEqual(['left', 'right']);
  });
});
