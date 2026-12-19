import { reportError } from '@stillpointlab/common-format';
import { InputRule, textblockTypeInputRule } from 'prosemirror-inputrules';

import type { Schema } from 'prosemirror-model';
import type { EditorState, Transaction } from 'prosemirror-state';

/**
 * Input rules for automatic formatting in ProseMirror editor: what is typed as
 * markdown becomes the thing it spells. `* ` and `1. ` start a list, `# ` to
 * `###### ` make a heading, and a pair of backticks makes a code span. A code
 * fence is the keymap's, since it ends with Enter and Enter is not text (see
 * `fencedCodeOnEnter` in `prosemirror-keymap.ts`). Backspace straight after a
 * rule has run puts the typed text back.
 */

// Helper to create a bullet list at the start of a line
function createBulletList(
  schema: Schema,
  state: EditorState,
  match: RegExpMatchArray,
  start: number,
  end: number
): Transaction | null {
  const tr = state.tr;

  // Delete the typed pattern first
  tr.delete(start, end);

  // Now resolve the position after deletion
  const $pos = tr.doc.resolve(start);
  const range = $pos.blockRange();

  if (!range) return null;

  // Wrap the current block in a list
  try {
    tr.wrap(range, [{ type: schema.nodes.bullet_list }, { type: schema.nodes.list_item }]);
    return tr;
  } catch (e) {
    reportError('Failed to create bullet list', e);
    return null;
  }
}

// Helper to create an ordered list at the start of a line
function createOrderedList(
  schema: Schema,
  state: EditorState,
  match: RegExpMatchArray,
  start: number,
  end: number
): Transaction | null {
  const tr = state.tr;
  const orderStart = match[2] ? parseInt(match[2], 10) : 1;

  // Delete the typed pattern first
  tr.delete(start, end);

  // Now resolve the position after deletion
  const $pos = tr.doc.resolve(start);
  const range = $pos.blockRange();

  if (!range) return null;

  // Wrap the current block in a list with the starting number
  try {
    tr.wrap(range, [
      { type: schema.nodes.ordered_list, attrs: { start: orderStart } },
      { type: schema.nodes.list_item },
    ]);
    return tr;
  } catch (e) {
    reportError('Failed to create ordered list', e);
    return null;
  }
}

// The text of a code span being closed: a backtick, text with no backtick in it
// and something other than spaces, then the closing backtick (the character
// being typed). The character before the opening backtick is matched so that a
// run of backticks (``` for a fence, `` for a span that holds a backtick) is
// left alone. U+FFFC stands for a node that is not text (an image), which a
// code span cannot hold.
const CODE_SPAN = /(^|[^`])`([^`\ufffc]*[^`\s\ufffc][^`\ufffc]*)`$/;

// Rule for a code span: typing the closing backtick of `text` drops both
// backticks and marks the text as code. What is typed next is not code.
function codeSpanRule(schema: Schema): InputRule {
  const code = schema.marks.code;
  return new InputRule(CODE_SPAN, (state, match, start, end) => {
    const open = start + match[1].length;
    // Already code: the backticks are text there, as in the file.
    if (state.doc.rangeHasMark(open, end, code)) return null;
    const tr = state.tr.delete(open, open + 1);
    tr.addMark(open, end - 1, code.create());
    tr.removeStoredMark(code);
    return tr;
  });
}

// Create input rules for lists, headings and code spans
export function createInputRules(schema: Schema) {
  const rules: InputRule[] = [];

  // Rule for bullet lists triggered by "* " or "- " at start of line
  const bulletListRule = new InputRule(/^(\s*)([-*])\s$/, (state, match, start, end) => {
    const { list_item, paragraph } = schema.nodes;

    // Check if we're already in a list
    const $start = state.doc.resolve(start);
    if ($start.parent.type === list_item) {
      return null;
    }

    // Check if we're in a paragraph (the expected case)
    if ($start.parent.type !== paragraph) {
      return null;
    }

    // Simply use the helper function
    return createBulletList(schema, state, match, start, end);
  });

  // Rule for ordered lists triggered by "1. " (or any number) at start of line
  const orderedListRule = new InputRule(/^(\s*)(\d+)\.\s$/, (state, match, start, end) => {
    const { list_item, paragraph } = schema.nodes;

    // Check if we're already in a list
    const $start = state.doc.resolve(start);
    if ($start.parent.type === list_item) {
      return null;
    }

    // Check if we're in a paragraph (the expected case)
    if ($start.parent.type !== paragraph) {
      return null;
    }

    // Simply use the helper function
    return createOrderedList(schema, state, match, start, end);
  });

  // Rule for headings triggered by "# " to "###### " at start of line: one "#"
  // for each level. It leaves the text alone where a heading cannot stand.
  const headingRule = textblockTypeInputRule(/^(#{1,6})\s$/, schema.nodes.heading, (match) => ({
    level: match[1].length,
  }));

  rules.push(bulletListRule);
  rules.push(orderedListRule);
  rules.push(headingRule);
  rules.push(codeSpanRule(schema));

  return rules;
}
