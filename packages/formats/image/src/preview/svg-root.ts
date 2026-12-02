// The attributes of an SVG file's root tag, read from its text.
//
// The preview needs two of them (`width` and `height`) to choose how the image
// sits in its frame. Parsing the file as a document to get them (`DOMParser`)
// makes the browser treat it as one: Chromium compiles a root `onload` at the
// parse, which a page's content security policy refuses and reports, though
// nothing would have run. So nothing is parsed here. The text is walked as far
// as the root's start tag and no further, and what is read is only ever
// compared as text.

const NAME = /^[A-Za-z_:][\w:.-]*/;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/**
 * The root `<svg>` tag's attributes by name, or `null` when the text does not
 * open with one (after any XML declaration, comments, processing instructions
 * and doctype). A prefixed root (`<svg:svg>`) is not one, as it never was here.
 * An entity a doctype declares is left as written.
 */
export function svgRootAttributes(text: string): Map<string, string> | null {
  let at = skipProlog(text);
  if (at < 0 || text[at] !== '<') return null;
  const tag = NAME.exec(text.slice(at + 1));
  if (!tag || tag[0].toLowerCase() !== 'svg') return null;
  at += 1 + tag[0].length;

  const attributes = new Map<string, string>();
  for (;;) {
    const afterSpace = skipSpace(text, at);
    const next = text[afterSpace];
    if (next === '>' || (next === '/' && text[afterSpace + 1] === '>')) return attributes;
    // An attribute needs space before it, and the tag must close.
    if (next === undefined || afterSpace === at) return null;
    at = afterSpace;

    const name = NAME.exec(text.slice(at));
    if (!name) return null;
    at = skipSpace(text, at + name[0].length);
    if (text[at] !== '=') return null;
    at = skipSpace(text, at + 1);
    const quote = text[at];
    if (quote !== '"' && quote !== "'") return null;
    const end = text.indexOf(quote, at + 1);
    if (end < 0) return null;
    // A name given twice is an error in XML; the first is kept.
    if (!attributes.has(name[0])) attributes.set(name[0], decode(text.slice(at + 1, end)));
    at = end + 1;
  }
}

/** Where the root tag starts: past a byte order mark, space, `<?…?>`, `<!--…-->` and `<!DOCTYPE…>`. */
function skipProlog(text: string): number {
  let at = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  for (;;) {
    at = skipSpace(text, at);
    if (text.startsWith('<?', at)) at = after(text, '?>', at);
    else if (text.startsWith('<!--', at)) at = after(text, '-->', at);
    else if (text.startsWith('<!', at)) at = afterDoctype(text, at);
    else return at;
    if (at < 0) return -1;
  }
}

function after(text: string, end: string, from: number): number {
  const found = text.indexOf(end, from);
  return found < 0 ? -1 : found + end.length;
}

/** Past a doctype: its `>`, which is not one inside a quoted literal or its `[…]` subset. */
function afterDoctype(text: string, from: number): number {
  let subset = false;
  for (let at = from + 2; at < text.length; at++) {
    const char = text[at];
    if (char === '"' || char === "'") {
      at = text.indexOf(char, at + 1);
      if (at < 0) return -1;
    } else if (subset && text.startsWith('<!--', at)) {
      at = after(text, '-->', at) - 1;
      if (at < 0) return -1;
    } else if (char === '[') subset = true;
    else if (char === ']') subset = false;
    else if (char === '>' && !subset) return at + 1;
  }
  return -1;
}

function skipSpace(text: string, from: number): number {
  let at = from;
  while (at < text.length && /\s/.test(text[at] as string)) at++;
  return at;
}

/** The five entities XML names and character references; any other is left as written. */
function decode(value: string): string {
  if (!value.includes('&')) return value;
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (whole, name: string) => {
    if (name[0] !== '#') return ENTITIES[name] ?? whole;
    const point =
      name[1] === 'x' ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : whole;
  });
}
