/// <reference lib="dom" />
// <image-editor>: an editor of a picture's bytes (`BytesEditorElement`). It reads
// the file by the URL a preview is given (up to a byte limit, and no further
// than first bytes that say it is refused: `read.ts`), says what the file is
// from its first bytes before decoding it, and shows the edits (crop, turn,
// flip, resize) as one net transform on a canvas fitted to its space. The
// full-size picture is worked once, at `getBytes`, from the decoded source; what
// can be saved is the table in `kinds.ts`.

import {
  createReadyGate,
  createStatus,
  defineElement,
  isReadonly,
  moveToolbarFocus,
  type ReadyGate,
  setToolbarTabStop,
} from '@stillpointlab/common-format';
import { html, render } from '@stillpointlab/common-format/html';

import { framesIn } from '../shared/frames';
import { type Header, readHeader, type Signature } from '../shared/headers';
import { readSource, type SourceRead } from '../shared/read';

import { editorStyles } from './editor.styles';
import { Edits } from './edits';
import { turnedByTag } from './jpeg-tag';
import {
  FIRST_BYTES,
  firstBytesVerdict,
  type KindRow,
  MAX_BYTES,
  MAX_SIDE,
  mayMove,
  overBound,
  overWriting,
  rowById,
  rowOf,
  savesOf,
  type Writing,
} from './kinds';
import { isOrientationAlone } from './orientation-tag';
import {
  canWrite,
  decode,
  drawShown,
  encode,
  frameCount,
  render as renderFull,
  shownCopy,
} from './picture';
import { fetchSource } from './source';
import {
  crop,
  flip,
  isIdentity,
  proportional,
  type Rect,
  resize,
  type Transform,
  turn,
} from './transform';
import { words } from './words';

import type {
  BytesEditorElement,
  BytesSaves,
  DirtyChangeDetail,
} from '@stillpointlab/common-format';

/** `refused`: read, and of a kind that offers nothing; `failed`: not loaded, read or decoded. */
type Status = 'empty' | 'loading' | 'loaded' | 'refused' | 'failed';
type Tool = 'crop' | 'resize';
type Handle = 'move' | 'n' | 'e' | 's' | 'w' | 'ne' | 'se' | 'sw' | 'nw';

const NO_SAVES: BytesSaves = Object.freeze({ over: false, copy: null });

/**
 * How many of the transforms `getBytes('over')` answered are kept for
 * `markSaved`: the latest. A host waits for one save before the next.
 */
const ANSWERS_KEPT = 8;

const TYPES: Record<Signature, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
};

/** The toolbar's buttons, in order, by name. */
const TOOLS = [
  ['crop', words.crop],
  ['turn-left', words.turnLeft],
  ['turn-right', words.turnRight],
  ['flip-across', words.flipAcross],
  ['flip-down', words.flipDown],
  ['resize', words.resize],
  ['undo', words.undo],
  ['redo', words.redo],
] as const;

type ToolName = (typeof TOOLS)[number][0];

const HANDLES: readonly Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

/** Cmd, not Ctrl, is the key a Mac undoes with. */
const IS_MAC =
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** The letter a shortcut names: the physical key's on a layout with no Latin letters. */
function shortcutLetter(event: KeyboardEvent): string {
  const key = event.key.toLowerCase();
  const physical = /^Key([A-Z])$/.exec(event.code);
  return physical && key.length === 1 && key.charCodeAt(0) > 0x7f ? physical[1].toLowerCase() : key;
}

/** A drag of the crop box or one of its handles, under way. */
interface Drag {
  handle: Handle;
  pointerId: number;
  startX: number;
  startY: number;
  start: Rect;
  /** Pixels of the picture per CSS pixel of the canvas. */
  scale: number;
}

export class ImageEditor extends HTMLElement implements BytesEditorElement {
  static get observedAttributes(): string[] {
    return ['readonly'];
  }

  private readonly ready: ReadyGate = createReadyGate(this);
  private readonly root: ShadowRoot;
  private src = '';
  private name = '';
  private status: Status = 'empty';
  /** What the element says in place of the picture when it is refused or failed. */
  private message = '';
  /** Why the picture is saved as a copy alone, shown over it. */
  private note = '';
  /** The read under way, so a late answer for another source or connection is not heard. */
  private request: AbortController | null = null;
  private source: Blob | null = null;
  private row: KindRow | null = null;
  /** The copy shown from: the decoded source, smaller where it is large. */
  private shown: ImageBitmap | null = null;
  private edits: Edits | null = null;
  /** The contract's count: every change to what the editor holds. It never goes back. */
  private count = 0;
  /**
   * The transform `getBytes('over')` read, by the count it answered, since the
   * source: what `markSaved` says the file now holds. The latest few alone.
   */
  private answered = new Map<number, Transform>();
  private dirty = false;
  private saves: BytesSaves = NO_SAVES;
  private tool: Tool | null = null;
  /** The crop box while the crop tool is open, in the picture's pixels as it is now. */
  private box: Rect = { x: 0, y: 0, width: 1, height: 1 };
  private drag: Drag | null = null;
  /** The toolbar button that last held the focus, which keeps the tab stop. */
  private lastTool: HTMLElement | null = null;
  private resizeObserver: ResizeObserver | null = null;

  constructor() {
    super();
    this.root = this.attachShadow({ mode: 'open' });
    const actions = html`<button type="submit" class="image-editor__action" name="apply">${words.apply}</button><button type="button" class="image-editor__action" name="cancel">${words.cancel}</button>`;
    render(
      this.root,
      html`<div class="image-editor" tabindex="-1">
        <div class="image-editor__toolbar" role="toolbar" aria-label="${words.toolbar}">
          ${TOOLS.map(
            ([name, label]) =>
              html`<button type="button" class="image-editor__tool" name="${name}">${label}</button>`
          )}
          <output class="image-editor__size"></output>
        </div>
        <form class="image-editor__panel" name="crop" aria-label="${words.cropFields}" novalidate hidden>
          ${field('x', words.left, 0)}${field('y', words.top, 0)}${field('width', words.width, 1)}${field('height', words.height, 1)}${actions}
        </form>
        <form class="image-editor__panel" name="resize" aria-label="${words.resizeFields}" novalidate hidden>
          ${field('width', words.width, 1)}${field('height', words.height, 1)}
          <label class="image-editor__keep"><input type="checkbox" name="keep" checked>${words.keep}</label>${actions}
          <p class="image-editor__problem" role="alert" hidden></p>
        </form>
        <p class="image-editor__note" hidden></p>
        <div class="image-editor__stage">
          <div class="image-editor__picture" hidden>
            <canvas class="image-editor__canvas"></canvas>
            <div class="image-editor__crop" hidden>
              <div class="image-editor__box" data-handle="move">${HANDLES.map(
                (handle) =>
                  html`<span class="image-editor__handle image-editor__handle--${handle}" data-handle="${handle}"></span>`
              )}</div>
            </div>
          </div>
        </div>
      </div>`
    );
    // A stylesheet is set as text: the `html` template escapes what it is given.
    const style = document.createElement('style');
    style.textContent = editorStyles;
    this.root.prepend(style);
    this.bind();
  }

  connectedCallback(): void {
    this.resizeObserver ??=
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.layout());
    this.resizeObserver?.observe(this.$('.image-editor__stage'));
    this.show();
    if (this.status === 'loading') this.load();
    else this.ready.settle();
  }

  disconnectedCallback(): void {
    this.ready.begin();
    this.resizeObserver?.disconnect();
    // A read under way stops, and starts again on return; what has loaded, and
    // its edits, stay with the element.
    this.request?.abort();
    this.request = null;
    this.endDrag();
  }

  attributeChangedCallback(): void {
    if (isReadonly(this) && this.tool) this.closeTool();
    this.show();
  }

  whenReady(): Promise<void> {
    return this.ready.whenReady();
  }

  setSource(src: string, name?: string): void {
    this.request?.abort();
    this.request = null;
    this.src = src;
    this.name = name ?? '';
    this.release();
    this.count += 1;
    this.status = src ? 'loading' : 'empty';
    this.message = '';
    this.note = '';
    this.tool = null;
    this.endDrag();
    this.setDirty(false);
    this.setSaves(NO_SAVES);
    this.show();
    if (!this.isConnected) return;
    if (this.status === 'loading') this.load();
    else this.ready.settle();
  }

  getSaves(): BytesSaves {
    return { ...this.saves };
  }

  async getBytes(as: 'over' | 'copy'): Promise<{ bytes: Blob; edit: number }> {
    if (as === 'over' && !this.saves.over) throw new Error(words.noSaveOver);
    if (as === 'copy' && this.saves.copy === null) throw new Error(words.noCopy);
    const { source, row, edits } = this;
    if (!source || !row?.writes || !edits) throw new Error(words.noCopy);
    const edit = this.count;
    const t = edits.current;
    const bytes = await bytesOf(source, row, row.writes, t);
    // Kept only where the source is the one it was read from: a copy is another file.
    if (as === 'over' && this.edits === edits) this.remember(edit, t);
    return { bytes, edit };
  }

  markSaved(edit: number): void {
    const saved = this.answered.get(edit);
    if (this.status !== 'loaded' || !this.edits || !saved) return;
    this.edits.markSaved(saved);
    this.setDirty(this.edits.dirty);
  }

  override focus(options?: FocusOptions): void {
    const target =
      this.openPanel()?.querySelector<HTMLElement>('input') ??
      this.toolButtons().find((button) => button.tabIndex === 0 && !button.disabled) ??
      this.$('.image-editor');
    target.focus(options);
  }

  // -- Loading -------------------------------------------------------------

  private load(): void {
    const token = this.ready.begin();
    const request = new AbortController();
    this.request = request;
    const current = () => this.request === request && this.ready.isCurrent(token);
    void this.read(request.signal, current).then(() => {
      if (!current()) return;
      this.request = null;
      this.show();
      this.ready.settle(token);
    });
  }

  /** Read, check and decode the source; each step heard only while it is still the current one. */
  private async read(signal: AbortSignal, current: () => boolean): Promise<void> {
    let read: SourceRead;
    try {
      const answer = await fetchSource(this.src, signal);
      if (!answer.ok) throw new Error(`The source answered ${answer.status}.`);
      read = await readSource(answer, {
        limit: MAX_BYTES,
        first: FIRST_BYTES,
        verdict: firstBytesVerdict,
      });
    } catch {
      if (current()) this.refuse('failed', words.failed);
      return;
    }
    if (!current()) return;
    if (read.kind === 'over') return this.refuse('refused', words.tooLong(read.length, MAX_BYTES));
    // The whole file, or first bytes whose row below refuses them (`firstBytesVerdict`).
    const { bytes } = read;
    const header = readHeader(bytes);
    let row = rowOf(header);
    if (row.saves === 'none' || !header) {
      return this.refuse(row.id === 'unreadable' ? 'failed' : 'refused', refusalOf(row, header));
    }
    // Asked after the size check, so a picture over the bound is never read further.
    if (mayMove(header)) {
      // Counted from the file's own bytes, so a browser with no `ImageDecoder`
      // is told too; the decoder is asked where the bytes say it is still.
      let frames = framesIn(bytes, header.kind);
      if (frames <= 1) frames = await frameCount(bytes, TYPES[header.kind]);
      if (!current()) return;
      row = rowOf(header, frames > 1);
      if (row.saves === 'none') return this.refuse('refused', words.moving(header.kind, frames));
    }
    // A kind the table saves over, in a browser that writes none of it: a copy
    // as a PNG, said now and not by a save refused after the edits are made.
    if (row.saves === 'over' && row.writes && row.writes.type !== 'image/png') {
      const written = await canWrite(row.writes);
      if (!current()) return;
      if (!written) row = rowById('unwritten');
    }
    const blob = new Blob([bytes], { type: TYPES[header.kind] });
    let shown: ImageBitmap;
    let size: [number, number];
    try {
      const bitmap = await decode(blob);
      size = [bitmap.width, bitmap.height];
      if (!current()) return bitmap.close();
      // Checked again as decoded, whatever the header said, and let go at once if over.
      if (overBound(...size)) {
        bitmap.close();
        return this.refuse('refused', words.tooLarge(...size));
      }
      shown = await shownCopy(bitmap);
      if (shown !== bitmap) bitmap.close();
    } catch {
      if (current()) this.refuse('failed', words.undecodable);
      return;
    }
    if (!current()) return shown.close();
    this.source = blob;
    this.row = row;
    this.shown = shown;
    this.edits = new Edits(...size);
    this.status = 'loaded';
    this.note =
      row.id === 'png-16'
        ? words.sixteenBits
        : row.id === 'copied'
          ? words.notWritten(header.kind)
          : row.id === 'unwritten'
            ? words.notWrittenHere(header.kind)
            : '';
    this.setSaves(savesOf(row, this.name));
  }

  private refuse(status: 'refused' | 'failed', message: string): void {
    this.status = status;
    this.message = message;
  }

  /** Let the source and what was made of it go. */
  private release(): void {
    this.shown?.close();
    this.shown = null;
    this.source = null;
    this.row = null;
    this.edits = null;
    this.answered.clear();
  }

  /** Keep the transform `getBytes('over')` answered with `edit`, and let the oldest go past the few kept. */
  private remember(edit: number, t: Transform): void {
    this.answered.delete(edit);
    this.answered.set(edit, t);
    for (const old of this.answered.keys()) {
      if (this.answered.size <= ANSWERS_KEPT) break;
      this.answered.delete(old);
    }
  }

  // -- Edits ---------------------------------------------------------------

  private editable(): boolean {
    return this.status === 'loaded' && this.edits !== null && !isReadonly(this);
  }

  /** Make `next` the transform now, as one step of the editor's undo. */
  private push(next: Transform): void {
    if (!this.edits?.push(next)) return;
    this.edited();
  }

  private step(way: 'undo' | 'redo'): void {
    if (!this.editable() || this.tool || !this.edits) return;
    if (!(way === 'undo' ? this.edits.undo() : this.edits.redo())) return;
    this.edited();
  }

  private edited(): void {
    this.count += 1;
    this.setDirty(this.edits?.dirty ?? false);
    this.show();
  }

  private runTool(name: ToolName): void {
    if (!this.editable() || this.tool || !this.edits) return;
    const t = this.edits.current;
    switch (name) {
      case 'crop':
      case 'resize':
        return this.openTool(name);
      case 'turn-left':
        return this.push(turn(t, 'left'));
      case 'turn-right':
        return this.push(turn(t, 'right'));
      case 'flip-across':
        return this.push(flip(t, 'across'));
      case 'flip-down':
        return this.push(flip(t, 'down'));
      case 'undo':
      case 'redo':
        return this.step(name);
    }
  }

  private openTool(tool: Tool): void {
    const t = this.edits!.current;
    this.tool = tool;
    if (tool === 'crop') {
      this.box = { x: 0, y: 0, width: t.width, height: t.height };
      this.fillCrop();
    } else {
      const form = this.form('resize');
      const longest = String(this.row?.writes?.longest ?? MAX_SIDE);
      for (const side of ['width', 'height']) this.input(form, side).max = longest;
      this.input(form, 'width').value = String(t.width);
      this.input(form, 'height').value = String(t.height);
      this.input(form, 'keep').checked = true;
      this.problem('');
    }
    this.show();
    this.openPanel()?.querySelector<HTMLInputElement>('input')?.select();
    this.openPanel()?.querySelector<HTMLInputElement>('input')?.focus();
  }

  /** Put the open tool away, and give the focus back to its button. */
  private closeTool(): void {
    const tool = this.tool;
    if (!tool) return;
    // Read before the panel is hidden, which drops the focus of its field.
    const inside = this.root.activeElement !== null;
    this.tool = null;
    this.endDrag();
    this.show();
    const button = this.toolButton(tool);
    if (inside && !button.disabled) {
      setToolbarTabStop(this.toolButtons(), button);
      button.focus();
    }
  }

  private applyCrop(): void {
    if (!this.edits) return;
    const next = crop(this.edits.current, this.box);
    this.closeTool();
    this.push(next);
  }

  /** The form has `novalidate`: a field that holds no whole number is said in the editor's words. */
  private applyResize(): void {
    // A picture that offers a save has a type it is written as, which Save and a copy share.
    const writing = this.row?.writes;
    if (!this.edits || !writing) return;
    const form = this.form('resize');
    const width = wholeNumber(this.input(form, 'width').value);
    const height = wholeNumber(this.input(form, 'height').value);
    if (width === null || height === null || width < 1 || height < 1) {
      return this.problem(words.notWhole);
    }
    if (overWriting(writing, width, height)) {
      return this.problem(words.overBound(writing.name, writing.longest));
    }
    const next = resize(this.edits.current, width, height);
    this.closeTool();
    this.push(next);
  }

  private problem(text: string): void {
    const line = this.$('.image-editor__problem');
    line.textContent = text;
    line.hidden = text === '';
  }

  // -- The crop box --------------------------------------------------------

  /** Keep the box inside the picture, whole pixels, at least one each way. */
  private clampBox(box: Rect): Rect {
    const t = this.edits!.current;
    const x = clamp(Math.round(box.x), 0, t.width - 1);
    const y = clamp(Math.round(box.y), 0, t.height - 1);
    return {
      x,
      y,
      width: clamp(Math.round(box.width), 1, t.width - x),
      height: clamp(Math.round(box.height), 1, t.height - y),
    };
  }

  /** The crop box's four fields from the box. */
  private fillCrop(): void {
    const form = this.form('crop');
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      this.input(form, key).value = String(this.box[key]);
    }
  }

  /** The box from the crop's four fields, as far as they hold numbers. */
  private readCrop(): void {
    const form = this.form('crop');
    const read = (key: keyof Rect) => wholeNumber(this.input(form, key).value) ?? this.box[key];
    this.box = this.clampBox({
      x: read('x'),
      y: read('y'),
      width: read('width'),
      height: read('height'),
    });
  }

  private startDrag(event: PointerEvent): void {
    if (this.tool !== 'crop' || event.button !== 0) return;
    const handle = (event.target as Element).closest<HTMLElement>('[data-handle]')?.dataset
      .handle as Handle | undefined;
    if (!handle) return;
    const canvas = this.$('.image-editor__canvas');
    const width = canvas.getBoundingClientRect().width;
    if (!width) return;
    event.preventDefault();
    try {
      (event.target as Element).setPointerCapture(event.pointerId);
    } catch {
      // A pointer the browser no longer knows (a synthetic one): the box still follows it.
    }
    this.drag = {
      handle,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      start: { ...this.box },
      scale: this.edits!.current.width / width,
    };
  }

  private moveDrag(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointerId || !this.edits) return;
    const t = this.edits.current;
    const dx = Math.round((event.clientX - drag.startX) * drag.scale);
    const dy = Math.round((event.clientY - drag.startY) * drag.scale);
    const { x, y, width, height } = drag.start;
    const right = x + width;
    const bottom = y + height;
    let box: Rect;
    if (drag.handle === 'move') {
      box = {
        x: clamp(x + dx, 0, t.width - width),
        y: clamp(y + dy, 0, t.height - height),
        width,
        height,
      };
    } else {
      let [left, top, r, b] = [x, y, right, bottom];
      if (drag.handle.includes('w')) left = clamp(x + dx, 0, right - 1);
      if (drag.handle.includes('e')) r = clamp(right + dx, left + 1, t.width);
      if (drag.handle.includes('n')) top = clamp(y + dy, 0, bottom - 1);
      if (drag.handle.includes('s')) b = clamp(bottom + dy, top + 1, t.height);
      box = { x: left, y: top, width: r - left, height: b - top };
    }
    this.box = this.clampBox(box);
    this.fillCrop();
    this.placeBox();
  }

  private endDrag(event?: PointerEvent): void {
    if (!this.drag || (event && event.pointerId !== this.drag.pointerId)) return;
    this.drag = null;
  }

  /** Lay the crop box over the canvas, in shares of the picture. */
  private placeBox(): void {
    const t = this.edits?.current;
    if (!t) return;
    const box = this.$('.image-editor__box');
    box.style.left = `${(this.box.x / t.width) * 100}%`;
    box.style.top = `${(this.box.y / t.height) * 100}%`;
    box.style.width = `${(this.box.width / t.width) * 100}%`;
    box.style.height = `${(this.box.height / t.height) * 100}%`;
  }

  // -- Events --------------------------------------------------------------

  private bind(): void {
    const toolbar = this.$('.image-editor__toolbar');
    toolbar.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('button[name]');
      if (!button || button.disabled) return;
      this.lastTool = button;
      this.runTool(button.name as ToolName);
    });
    toolbar.addEventListener('keydown', (event) => {
      const moved = moveToolbarFocus(event, this.toolButtons());
      if (moved) this.lastTool = moved;
    });
    toolbar.addEventListener('focusin', (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('button[name]');
      if (button) this.lastTool = button;
    });

    for (const tool of ['crop', 'resize'] as const) {
      const form = this.form(tool);
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        if (tool === 'crop') {
          this.readCrop();
          this.applyCrop();
        } else this.applyResize();
      });
      form
        .querySelector<HTMLButtonElement>('button[name="cancel"]')!
        .addEventListener('click', () => this.closeTool());
      form.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        this.closeTool();
      });
    }

    const cropForm = this.form('crop');
    cropForm.addEventListener('input', () => {
      this.readCrop();
      this.placeBox();
    });
    // Once a field is left, it says the box as it was kept inside the picture.
    cropForm.addEventListener('change', () => {
      this.readCrop();
      this.fillCrop();
      this.placeBox();
    });

    const resizeForm = this.form('resize');
    resizeForm.addEventListener('input', (event) => {
      this.problem('');
      const field = event.target as HTMLInputElement;
      if (!this.edits || !this.input(resizeForm, 'keep').checked) return;
      const t = this.edits.current;
      const side = field.name === 'height' ? 'height' : 'width';
      const value = wholeNumber(this.input(resizeForm, side).value);
      if (value === null || value < 1) return;
      const other = side === 'width' ? 'height' : 'width';
      this.input(resizeForm, other).value = String(proportional(t, side, value));
    });

    const crop = this.$('.image-editor__crop');
    crop.addEventListener('pointerdown', (event) => this.startDrag(event));
    crop.addEventListener('pointermove', (event) => this.moveDrag(event));
    crop.addEventListener('pointerup', (event) => this.endDrag(event));
    crop.addEventListener('pointercancel', (event) => this.endDrag(event));

    this.$('.image-editor').addEventListener('keydown', (event) => this.onKey(event));
  }

  /**
   * Ctrl+Z undoes and Ctrl+Shift+Z redoes (Cmd on a Mac), and Ctrl+Y redoes
   * where Ctrl is the key, while the focus is in the editor. A text field keeps
   * the keys for its own text.
   */
  private onKey(event: KeyboardEvent): void {
    const mod = IS_MAC ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
    if (!mod || event.altKey) return;
    const letter = shortcutLetter(event);
    const redoKey = letter === 'y' && !IS_MAC && !event.shiftKey;
    if (letter !== 'z' && !redoKey) return;
    const field = event.composedPath()[0];
    if (field instanceof HTMLInputElement && field.type !== 'checkbox') return;
    if (!this.editable()) return;
    event.preventDefault();
    this.step(redoKey || event.shiftKey ? 'redo' : 'undo');
  }

  // -- Drawing -------------------------------------------------------------

  /** Bring the shadow root up to date with the source, the edits and the open tool. */
  private show(): void {
    const frame = this.$('.image-editor');
    if (this.name) frame.setAttribute('aria-label', this.name);
    else frame.removeAttribute('aria-label');

    const loaded = this.status === 'loaded' && this.edits !== null;
    const editable = this.editable();
    const t = this.edits?.current ?? null;

    const toolbar = this.$('.image-editor__toolbar');
    toolbar.hidden = !loaded;
    const buttons = this.toolButtons();
    // Read before any button is disabled: a browser drops the focus of one that is.
    const focused = buttons.find((button) => button === this.root.activeElement) ?? null;
    for (const button of buttons) {
      const name = button.name as ToolName;
      button.disabled =
        !editable ||
        this.tool !== null ||
        (name === 'undo' && !this.edits?.canUndo) ||
        (name === 'redo' && !this.edits?.canRedo);
    }
    if (!focused || focused.disabled) {
      const stop = setToolbarTabStop(buttons, this.lastTool);
      // The button that held the focus went out (the last Undo): the focus stays in the editor.
      if (focused) (stop ?? this.$('.image-editor')).focus();
    }
    this.$('.image-editor__size').textContent = t ? words.size(t.width, t.height) : '';

    this.form('crop').hidden = this.tool !== 'crop';
    this.form('resize').hidden = this.tool !== 'resize';

    const note = this.$('.image-editor__note');
    note.textContent = loaded ? this.note : '';
    note.hidden = !loaded || this.note === '';

    this.$('.image-editor__picture').hidden = !loaded;
    this.$('.image-editor__crop').hidden = this.tool !== 'crop';
    this.root.querySelector('.image-editor__stage > .spl-status')?.remove();
    if (!loaded) this.$('.image-editor__stage').append(this.statusLine());
    if (loaded) {
      this.layout();
      if (this.tool === 'crop') this.placeBox();
    }
  }

  private statusLine(): HTMLElement {
    switch (this.status) {
      case 'loading':
        return createStatus('loading', words.loading);
      case 'empty':
        return createStatus('empty', words.empty);
      // Read, and of a kind that offers nothing: said plainly, not as a failure.
      case 'refused':
        return createStatus('empty', this.message);
      default:
        return createStatus('error', this.message);
    }
  }

  /**
   * Fit the canvas to the stage, never larger than the picture's own size, and
   * draw the net transform on it at the screen's density.
   */
  private layout(): void {
    const t = this.edits?.current;
    if (!t || !this.shown || this.status !== 'loaded') return;
    const stage = this.$('.image-editor__stage');
    const style = getComputedStyle(stage);
    const room = (size: number, start: string, end: string) =>
      size - (parseFloat(start) || 0) - (parseFloat(end) || 0);
    const roomWidth = room(stage.clientWidth, style.paddingLeft, style.paddingRight);
    const roomHeight = room(stage.clientHeight, style.paddingTop, style.paddingBottom);
    const fit =
      roomWidth > 0 && roomHeight > 0
        ? Math.min(roomWidth / t.width, roomHeight / t.height, 1)
        : Math.min(640 / t.width, 480 / t.height, 1);
    const width = Math.max(1, Math.floor(t.width * fit));
    const height = Math.max(1, Math.floor(t.height * fit));
    const density = globalThis.devicePixelRatio || 1;
    const canvas = this.$<HTMLCanvasElement>('.image-editor__canvas');
    const picture = this.$('.image-editor__picture');
    picture.style.width = `${width}px`;
    picture.style.height = `${height}px`;
    const backing = [Math.round(width * density), Math.round(height * density)];
    if (canvas.width !== backing[0]) canvas.width = backing[0];
    if (canvas.height !== backing[1]) canvas.height = backing[1];
    drawShown(canvas, this.shown, t);
  }

  // -- Small helpers -------------------------------------------------------

  private $<T extends HTMLElement = HTMLElement>(selector: string): T {
    return this.root.querySelector<T>(selector)!;
  }

  private form(tool: Tool): HTMLFormElement {
    return this.$<HTMLFormElement>(`form[name="${tool}"]`);
  }

  private input(form: HTMLFormElement, name: string): HTMLInputElement {
    return form.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  }

  private openPanel(): HTMLFormElement | null {
    return this.tool ? this.form(this.tool) : null;
  }

  private toolButtons(): HTMLButtonElement[] {
    return [...this.root.querySelectorAll<HTMLButtonElement>('.image-editor__tool')];
  }

  private toolButton(name: ToolName): HTMLButtonElement {
    return this.$<HTMLButtonElement>(`.image-editor__tool[name="${name}"]`);
  }

  private setDirty(dirty: boolean): void {
    if (dirty === this.dirty) return;
    this.dirty = dirty;
    this.dispatchEvent(
      new CustomEvent<DirtyChangeDetail>('dirty-change', { detail: { dirty }, bubbles: false })
    );
  }

  private setSaves(saves: BytesSaves): void {
    if (saves.over === this.saves.over && saves.copy === this.saves.copy) return;
    this.saves = { ...saves };
    this.dispatchEvent(
      new CustomEvent<BytesSaves>('saves-change', { detail: { ...saves }, bubbles: false })
    );
  }
}

/**
 * The file a save writes of the source under `t`. Nothing done to a file whose
 * kind is kept: its own bytes, with no loss. A JPEG only turned or flipped: its
 * own bytes with the orientation tag set, nothing decoded; where the tag cannot
 * be set, it is encoded as any edit is. Otherwise the full-size picture is
 * worked and written as `writing` says.
 */
async function bytesOf(source: Blob, row: KindRow, writing: Writing, t: Transform): Promise<Blob> {
  if (row.saves === 'over' && isIdentity(t)) return source;
  if (row.id === 'jpeg' && isOrientationAlone(t)) {
    const tagged = turnedByTag(new Uint8Array(await source.arrayBuffer()), t);
    if (tagged) return new Blob([tagged], { type: source.type });
  }
  const canvas = await renderFull(source, t);
  try {
    return await encode(canvas, writing);
  } finally {
    // Its pixels let go now, not when the collector comes: a full-size picture is large.
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** What the editor says of a file it offers nothing for, by its row. */
function refusalOf(row: KindRow, header: Header | null): string {
  if (row.id === 'svg') return words.svg;
  if (row.id === 'too-large' && header?.width && header.height) {
    return words.tooLarge(header.width, header.height);
  }
  return words.unreadable;
}

/** A labelled field for a whole number of pixels. */
function field(name: string, label: string, min: number) {
  return html`<label class="image-editor__field">${label}<input type="number" name="${name}" min="${min}" max="65535" step="1" inputmode="numeric"></label>`;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}

/** A field's whole number, or `null` for one it does not hold. */
function wholeNumber(text: string): number | null {
  if (!/^\s*\d+\s*$/.test(text)) return null;
  return Number(text);
}

defineElement('image-editor', ImageEditor);
