import { MarkSpec, NodeSpec, Schema } from 'prosemirror-model';

import { ownTitle } from './link-follow';
import { getEditorPlugins } from './registry';

/** A table cell's alignment as its element states it: ours, a style, or the old attribute. */
function cellAlignOf(cell: HTMLElement): 'left' | 'center' | 'right' | null {
  const stated = cell.dataset.align || cell.style.textAlign || cell.getAttribute('align') || '';
  return stated === 'left' || stated === 'center' || stated === 'right' ? stated : null;
}

// Base editor schema nodes. Host-specific inline nodes (e.g. citations) are added
// via plugins (see createSchema / getSchema).
const baseNodes: Record<string, NodeSpec> = {
  // Document root. A frontmatter block may only exist as the first child.
  doc: {
    content: 'frontmatter? block+',
  },

  // Leading YAML frontmatter, held as an opaque raw-text region (never parsed
  // as YAML here, so a bad block can't corrupt the document). Deliberately not
  // in the `block` group: the doc content expression above is the only place
  // it can appear. `raw` keeps the original block bytes (delimiters included)
  // so an untouched block serializes byte-identically — '' means there are no
  // original bytes to restore and serialization uses the canonical form.
  frontmatter: {
    attrs: { raw: { default: '' } },
    content: 'text*',
    marks: '',
    code: true,
    defining: true,
    parseDOM: [
      {
        tag: 'div[data-frontmatter]',
        preserveWhitespace: 'full',
        contentElement: 'code',
      },
    ],
    toDOM() {
      return ['div', { 'data-frontmatter': 'true', class: 'md-frontmatter' }, ['pre', ['code', 0]]];
    },
  },

  // Paragraph
  paragraph: {
    content: 'inline*',
    group: 'block',
    parseDOM: [{ tag: 'p' }],
    toDOM() {
      return ['p', 0];
    },
  },

  // Headings
  heading: {
    attrs: { level: { default: 1 } },
    content: 'inline*',
    group: 'block',
    defining: true,
    parseDOM: [
      { tag: 'h1', attrs: { level: 1 } },
      { tag: 'h2', attrs: { level: 2 } },
      { tag: 'h3', attrs: { level: 3 } },
      { tag: 'h4', attrs: { level: 4 } },
      { tag: 'h5', attrs: { level: 5 } },
      { tag: 'h6', attrs: { level: 6 } },
    ],
    toDOM(node) {
      return ['h' + node.attrs.level, 0];
    },
  },

  // Code block with language support
  code_block: {
    attrs: {
      language: { default: '' },
      // The words after the language on a fence's first line (`title="x"`).
      // The editor does not read them; a save writes them back.
      meta: { default: '' },
    },
    content: 'text*',
    marks: '',
    group: 'block',
    code: true,
    defining: true,
    parseDOM: [
      {
        tag: 'pre',
        preserveWhitespace: 'full',
        getAttrs: (node: HTMLElement) => {
          const codeEl = node.querySelector('code');
          const className = codeEl?.className || '';
          const match = className.match(/language-(\S+)/);
          const language = match ? match[1] : '';
          return { language };
        },
      },
    ],
    toDOM(node) {
      const attrs: any = {};
      if (node.attrs.language) {
        attrs.class = 'language-' + node.attrs.language;
      }
      return ['pre', ['code', attrs, 0]];
    },
  },

  // Blockquote
  blockquote: {
    content: 'block+',
    group: 'block',
    parseDOM: [{ tag: 'blockquote' }],
    toDOM() {
      return ['blockquote', 0];
    },
  },

  // Horizontal rule
  horizontal_rule: {
    group: 'block',
    parseDOM: [{ tag: 'hr' }],
    toDOM() {
      return ['hr'];
    },
  },

  // Lists
  ordered_list: {
    content: 'list_item+',
    group: 'block',
    attrs: { start: { default: 1 } },
    parseDOM: [
      {
        tag: 'ol',
        getAttrs: (node: HTMLElement) => ({
          start: node.hasAttribute('start') ? +node.getAttribute('start')! : 1,
        }),
      },
    ],
    toDOM(node) {
      return node.attrs.start == 1 ? ['ol', 0] : ['ol', { start: node.attrs.start }, 0];
    },
  },

  bullet_list: {
    content: 'list_item+',
    group: 'block',
    parseDOM: [{ tag: 'ul' }],
    toDOM() {
      return ['ul', 0];
    },
  },

  list_item: {
    content: 'paragraph block*',
    defining: true,
    parseDOM: [{ tag: 'li' }],
    toDOM() {
      return ['li', 0];
    },
  },

  // Tables
  table: {
    content: 'table_row+',
    group: 'block',
    tableRole: 'table',
    isolating: true,
    parseDOM: [{ tag: 'table' }],
    toDOM() {
      return ['table', ['tbody', 0]];
    },
  },

  table_row: {
    content: '(table_cell | table_header)*',
    // The cells a row holds past its header's columns, as written. No reader
    // shows them; a save writes them back.
    attrs: { rest: { default: '' } },
    tableRole: 'row',
    parseDOM: [{ tag: 'tr' }],
    toDOM() {
      return ['tr', 0];
    },
  },

  table_cell: {
    content: 'block+',
    attrs: {
      colspan: { default: 1 },
      rowspan: { default: 1 },
      // The column's alignment (`left`, `center`, `right`), from the row under the header.
      align: { default: null },
    },
    tableRole: 'cell',
    isolating: true,
    parseDOM: [
      {
        tag: 'td',
        getAttrs: (node: HTMLElement) => ({
          colspan: +node.getAttribute('colspan')! || 1,
          rowspan: +node.getAttribute('rowspan')! || 1,
          align: cellAlignOf(node),
        }),
      },
    ],
    toDOM(node) {
      const attrs: any = {};
      if (node.attrs.colspan !== 1) attrs.colspan = node.attrs.colspan;
      if (node.attrs.rowspan !== 1) attrs.rowspan = node.attrs.rowspan;
      if (node.attrs.align) attrs['data-align'] = node.attrs.align;
      return ['td', attrs, 0];
    },
  },

  table_header: {
    content: 'block+',
    attrs: {
      colspan: { default: 1 },
      rowspan: { default: 1 },
      // The column's alignment (`left`, `center`, `right`), from the row under the header.
      align: { default: null },
    },
    tableRole: 'header_cell',
    isolating: true,
    parseDOM: [
      {
        tag: 'th',
        getAttrs: (node: HTMLElement) => ({
          colspan: +node.getAttribute('colspan')! || 1,
          rowspan: +node.getAttribute('rowspan')! || 1,
          align: cellAlignOf(node),
        }),
      },
    ],
    toDOM(node) {
      const attrs: any = {};
      if (node.attrs.colspan !== 1) attrs.colspan = node.attrs.colspan;
      if (node.attrs.rowspan !== 1) attrs.rowspan = node.attrs.rowspan;
      if (node.attrs.align) attrs['data-align'] = node.attrs.align;
      return ['th', attrs, 0];
    },
  },

  // Image
  image: {
    inline: true,
    attrs: {
      src: {},
      alt: { default: null },
      title: { default: null },
    },
    group: 'inline',
    draggable: true,
    parseDOM: [
      {
        tag: 'img[src]',
        getAttrs: (node: HTMLElement) => ({
          // A picture the rich view drew carries the address the host gave it
          // as `src`, and the note's own beside it (`image-view.ts`, `WRITTEN_SRC`).
          src: node.getAttribute('data-md-src') ?? node.getAttribute('src'),
          title: node.getAttribute('title'),
          alt: node.getAttribute('alt'),
        }),
      },
    ],
    toDOM(node) {
      return ['img', node.attrs];
    },
  },

  // Hard break
  hard_break: {
    inline: true,
    group: 'inline',
    selectable: false,
    parseDOM: [{ tag: 'br' }],
    toDOM() {
      return ['br'];
    },
  },

  // Text
  text: {
    group: 'inline',
  },
};

const marks: Record<string, MarkSpec> = {
  // Strong/Bold
  strong: {
    parseDOM: [
      { tag: 'strong' },
      { tag: 'b' },
      {
        style: 'font-weight',
        getAttrs: (value: string) => /^(bold(er)?|[5-9]\d{2,})$/.test(value) && null,
      },
    ],
    toDOM() {
      return ['strong'];
    },
  },

  // Emphasis/Italic
  em: {
    parseDOM: [
      { tag: 'i' },
      { tag: 'em' },
      { style: 'font-style', getAttrs: (value: string) => value === 'italic' && null },
    ],
    toDOM() {
      return ['em'];
    },
  },

  // Strikethrough
  strike: {
    parseDOM: [
      { tag: 's' },
      { tag: 'del' },
      { tag: 'strike' },
      { style: 'text-decoration', getAttrs: (value: string) => value === 'line-through' && null },
    ],
    toDOM() {
      return ['s'];
    },
  },

  // Link, then code: a mark declared later is written inside one declared
  // earlier, and the markdown writer puts a code span's backticks right for the
  // innermost mark only. With `code` before `link`, ``[`name`](url)`` was
  // written back as `` `[name](url)` ``: no link any more.
  // Link
  link: {
    attrs: {
      href: {},
      title: { default: null },
    },
    inclusive: false,
    parseDOM: [
      {
        tag: 'a[href]',
        // The rich view draws a link with a hint as its `title`; `ownTitle`
        // gives the link's own (`link-follow.ts`).
        getAttrs: (node: HTMLElement) => ({
          href: node.getAttribute('href'),
          title: ownTitle(node),
        }),
      },
    ],
    toDOM(node) {
      return ['a', node.attrs];
    },
  },

  // Code
  code: {
    parseDOM: [{ tag: 'code' }],
    toDOM() {
      return ['code'];
    },
  },
};

/** Build a schema, merging in extra nodes (e.g. from plugins). */
export function createSchema(extraNodes: Record<string, NodeSpec> = {}): Schema {
  return new Schema({ nodes: { ...baseNodes, ...extraNodes }, marks });
}

let cachedSchema: Schema | null = null;

/** Memoized schema including any nodes contributed by registered plugins. */
export function getSchema(): Schema {
  if (!cachedSchema) {
    const extraNodes: Record<string, NodeSpec> = Object.assign(
      {},
      ...getEditorPlugins().map((p) => p.schemaNodes ?? {})
    );
    cachedSchema = createSchema(extraNodes);
  }
  return cachedSchema;
}
