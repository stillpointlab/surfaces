/**
 * What of a card's Markdown its previews show, as Markdown for the md format's
 * renderer: the whole body for a pinned card's resized preview, and its start
 * for the short one. DOM-free, and nothing here reads or strips inline marks.
 */

/** The short preview is cut at the first block's end past this many characters. */
const START_CHARS = 300;
/** One block longer than this (a big table, say) is cut at a line. */
const MAX_BLOCK_CHARS = 2000;

const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** A line without its HTML comments (one in a code span is code), and whether one is still open at its end. */
function uncomment(line: string, open: boolean): { text: string; open: boolean; cut: boolean } {
  let text = '';
  let cut = open;
  let at = 0;
  while (at < line.length) {
    if (open) {
      const end = line.indexOf('-->', at);
      if (end < 0) return { text, open, cut };
      at = end + 3;
      open = false;
    } else if (line.startsWith('<!--', at)) {
      open = true;
      cut = true;
      at += 4;
    } else if (line[at] === '`') {
      const ticks = /^`+/.exec(line.slice(at))![0];
      const rest = line.slice(at + ticks.length);
      const close = [...rest.matchAll(/`+/g)].find((run) => run[0] === ticks);
      const span = close ? ticks.length + close.index + ticks.length : ticks.length;
      text += line.slice(at, at + span);
      at += span;
    } else {
      text += line[at];
      at += 1;
    }
  }
  return { text, open, cut };
}

/** The body's blocks: runs of lines between blank ones, a fenced code block whole, comments left out. */
function blocksOf(body: string): string[] {
  const blocks: string[] = [];
  let lines: string[] = [];
  let fence: string | null = null;
  let inComment = false;
  const flush = (): void => {
    if (lines.length > 0) blocks.push(lines.join('\n'));
    lines = [];
  };
  for (const raw of body.split(/\r\n|\r|\n/)) {
    if (fence !== null) {
      lines.push(raw);
      const close = FENCE.exec(raw)?.[1];
      if (
        close !== undefined &&
        close[0] === fence[0] &&
        close.length >= fence.length &&
        raw.trim() === close
      ) {
        fence = null;
      }
      continue;
    }
    const { text: line, open, cut } = uncomment(raw, inComment);
    inComment = open;
    if (line.trim() === '') {
      // A line that was only a comment parts nothing; a blank one ends the block.
      if (!cut) flush();
      continue;
    }
    fence = FENCE.exec(line)?.[1] ?? null;
    lines.push(line);
  }
  flush();
  return blocks;
}

/** The blocks with a leading `#` heading left out: the card's title, shown above. */
function untitled(blocks: string[]): string[] {
  const first = blocks[0];
  if (first === undefined || !/^ {0,3}#\s/.test(first)) return blocks;
  const rest = first.split('\n').slice(1).join('\n');
  return rest === '' ? blocks.slice(1) : [rest, ...blocks.slice(1)];
}

/** A card's body as its full preview shows it: without its title heading and its comments. */
export function cardPreviewBody(body: string): string {
  return untitled(blocksOf(body)).join('\n\n');
}

/**
 * The start of a card's body for its short preview: whole blocks, past
 * `START_CHARS`. Quotes it opens with are left out (a template's guidance)
 * unless there is nothing else.
 */
export function cardPreviewStart(body: string): string | undefined {
  const blocks = untitled(blocksOf(body));
  const told = blocks.findIndex((block) => !/^ {0,3}>/.test(block));
  const shown: string[] = [];
  let length = 0;
  for (const block of told > 0 ? blocks.slice(told) : blocks) {
    const cut =
      block.length > MAX_BLOCK_CHARS
        ? block.slice(0, Math.max(block.lastIndexOf('\n', MAX_BLOCK_CHARS), 0) || MAX_BLOCK_CHARS)
        : block;
    shown.push(cut);
    length += cut.length;
    if (length >= START_CHARS) break;
  }
  return shown.length > 0 ? shown.join('\n\n') : undefined;
}
