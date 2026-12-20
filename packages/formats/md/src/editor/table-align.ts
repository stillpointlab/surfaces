// A table column's alignment is stated once, in the row under its header, and
// the parser puts it on every cell of the column (`align`). A row or a column
// added in the editor is made of cells with none, so this plugin gives each
// body cell its header's alignment again after a change: the new row lines up
// with the rows above it. A save reads the header's cells alone.
import { Plugin } from 'prosemirror-state';

import type { Node } from 'prosemirror-model';
import type { Transaction } from 'prosemirror-state';

/** Set each body cell of `table` (at `pos`) to its header cell's alignment. */
function alignColumns(tr: Transaction, table: Node, pos: number): void {
  const header = table.firstChild;
  if (!header || header.firstChild?.type.name !== 'table_header') return;
  let rowPos = pos + 1;
  table.forEach((row, _offset, index) => {
    if (index > 0) {
      let cellPos = rowPos + 1;
      row.forEach((cell, _cellOffset, column) => {
        const align: unknown = column < header.childCount ? header.child(column).attrs.align : null;
        if (cell.attrs.align !== align) {
          tr.setNodeMarkup(cellPos, null, { ...cell.attrs, align });
        }
        cellPos += cell.nodeSize;
      });
    }
    rowPos += row.nodeSize;
  });
}

/** Keeps a table's body cells aligned as their column's header cell is. */
export function columnAlignment(): Plugin {
  return new Plugin({
    appendTransaction(transactions, _oldState, newState) {
      if (!transactions.some((transaction) => transaction.docChanged)) return null;
      const tr = newState.tr;
      newState.doc.descendants((node, pos) => {
        if (node.type.name === 'table') alignColumns(tr, node, pos);
        // A table is never inside a block of text; one may be inside a list or a quote.
        return !node.isTextblock && node.type.name !== 'table';
      });
      return tr.docChanged ? tr : null;
    },
  });
}
