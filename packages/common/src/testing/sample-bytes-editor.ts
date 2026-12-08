import { html, render } from '../html';
import { createReadyGate } from '../ready';

import type { BytesEditorElement, BytesSaves, DirtyChangeDetail } from '../contracts';

/** What the sample's `fetch` answers: a `Response`, or anything with its `ok`, `status` and `arrayBuffer()`. */
export interface SampleBytesAnswer {
  ok: boolean;
  status: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface SampleBytesEditorOptions {
  /**
   * How the sample fetches its source. Default: the page's `fetch`, looked up at
   * each load. jsdom has no server to answer a host's address, so a test passes
   * its own and answers each request when it chooses, as the url-preview suite's
   * `load` and `fail` hooks need. Answer with bytes the test's realm made (a
   * `Response` over a `Uint8Array`): jsdom's `Blob` is not one a `Response` reads.
   */
  fetch?: (url: string, init: { signal: AbortSignal }) => Promise<SampleBytesAnswer>;
  /**
   * What can be saved of `bytes`, the file as it is now, named `name`. Asked once
   * the source has loaded and after each edit, and `saves-change` sent when the
   * answer differs. Default: over any file, and a copy with the name's ending, as
   * the name has it (`''` for a name with none). A host's test passes its own to
   * see Save or "Save a copy" go away.
   */
  saves?: (bytes: Uint8Array, name: string) => BytesSaves;
}

/**
 * The element `defineSampleBytesEditor` defines: `BytesEditorElement` and no
 * more. In its open shadow root, `button[name="append"]` appends a byte (one
 * edit) and `button[name="undo"]` takes the last edit back (the editor's own
 * undo); both are disabled while `readonly="true"` or before the source loads.
 * The root (`.sample`) carries the source in `data-src` and its name in
 * `aria-label`, and its `output` says the file's size.
 */
export type SampleBytesEditor = BytesEditorElement;

const NO_SAVES: BytesSaves = Object.freeze({ over: false, copy: null });

/** The byte an edit appends: `*`, so a test that reads the file as text sees it. */
const APPENDED = 0x2a;

/** A name's ending as it has it, with its dot (`photo.JPG` → `.JPG`), or `''`. */
function endingOf(name: string): string {
  const file = name.slice(name.lastIndexOf('/') + 1);
  const dot = file.lastIndexOf('.');
  return dot === -1 ? '' : file.slice(dot);
}

const defaultSaves = (_bytes: Uint8Array, name: string): BytesSaves => ({
  over: true,
  copy: endingOf(name),
});

type Status = 'empty' | 'loading' | 'loaded' | 'failed';

/**
 * Define `<tag>` as the least element that keeps the bytes editor contract,
 * unless the tag is taken (a second call is harmless, and its options are not
 * used). It fetches its source, shows the file's size, and has one button that
 * appends a byte and one that takes the last edit back. For tests: `common`'s own
 * run of `describeBytesEditorContract`, and a host's tests of its Save. No page
 * ships it. The class is built here, not at module level, so importing the
 * testing entry needs no DOM.
 */
export function defineSampleBytesEditor(tag: string, options: SampleBytesEditorOptions = {}): void {
  if (customElements.get(tag)) return;
  const savesOf = options.saves ?? defaultSaves;

  class Sample extends HTMLElement implements SampleBytesEditor {
    static get observedAttributes(): string[] {
      return ['readonly'];
    }

    private readonly ready = createReadyGate(this);
    private readonly root: ShadowRoot;
    private src = '';
    private name = '';
    private status: Status = 'empty';
    /** The request under way, so a late answer for another source or connection is not heard. */
    private request: AbortController | null = null;
    private given = new Uint8Array(0);
    private appended: number[] = [];
    /**
     * One id per state the editor has held since its source, the one it was
     * given first: an edit pushes one, an undo pops one. Dirty is "the state now
     * is not the one last given or saved", which a byte count alone cannot tell
     * once an undo has gone back past a save.
     */
    private states: number[] = [0];
    private clean = 0;
    private nextState = 1;
    /** The contract's count. It never goes back, across sources too. */
    private edits = 0;
    /**
     * The state `getBytes('over')` answered, by its count, since the source: what
     * `markSaved` says the file holds. A test's editor keeps them all.
     */
    private answered = new Map<number, number>();
    private dirty = false;
    private saves: BytesSaves = NO_SAVES;

    constructor() {
      super();
      this.root = this.attachShadow({ mode: 'open' });
      render(
        this.root,
        html`<div class="sample" tabindex="-1">
          <output></output>
          <button type="button" name="append">Append a byte</button>
          <button type="button" name="undo">Take back</button>
        </div>`
      );
      this.button('append').addEventListener('click', () => this.appendByte());
      this.button('undo').addEventListener('click', () => this.takeBack());
    }

    connectedCallback(): void {
      this.show();
      if (this.status === 'loading') this.load();
      else this.ready.settle();
    }

    disconnectedCallback(): void {
      this.ready.begin();
      // A load under way stops, and starts again on return; what has loaded, and
      // its edits, stay with the element.
      this.request?.abort();
      this.request = null;
    }

    attributeChangedCallback(): void {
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
      this.given = new Uint8Array(0);
      this.appended = [];
      this.states = [this.nextState++];
      this.clean = this.states[0];
      this.answered.clear();
      this.edits += 1;
      this.status = src ? 'loading' : 'empty';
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
      if (as === 'over' && !this.saves.over) throw new Error('This file cannot be saved over.');
      if (as === 'copy' && this.saves.copy === null)
        throw new Error('No copy of this file can be made.');
      // A copy is another file: what it answers is never what this file holds.
      if (as === 'over') this.answered.set(this.edits, this.states[this.states.length - 1]);
      return { bytes: new Blob([this.bytes()]), edit: this.edits };
    }

    markSaved(edit: number): void {
      const saved = this.answered.get(edit);
      if (this.status !== 'loaded' || saved === undefined) return;
      this.clean = saved;
      this.setDirty(this.states[this.states.length - 1] !== this.clean);
    }

    override focus(focusOptions?: FocusOptions): void {
      const append = this.button('append');
      if (append.disabled) this.root.querySelector<HTMLElement>('.sample')!.focus(focusOptions);
      else append.focus(focusOptions);
    }

    private load(): void {
      const token = this.ready.begin();
      const request = new AbortController();
      this.request = request;
      const fetcher: NonNullable<SampleBytesEditorOptions['fetch']> =
        options.fetch ?? ((url, init) => fetch(url, init));
      const current = () => this.request === request && this.ready.isCurrent(token);
      fetcher(this.src, { signal: request.signal })
        .then(async (answer) => {
          if (!answer.ok) throw new Error(`The source answered ${answer.status}.`);
          return new Uint8Array(await answer.arrayBuffer());
        })
        .then(
          (bytes) => {
            if (!current()) return;
            this.request = null;
            this.given = bytes;
            this.status = 'loaded';
            this.setSaves(savesOf(this.bytes(), this.name));
            this.show();
            this.ready.settle(token);
          },
          () => {
            if (!current()) return;
            this.request = null;
            this.status = 'failed';
            this.show();
            this.ready.settle(token);
          }
        );
    }

    private appendByte(): void {
      if (!this.editable()) return;
      this.appended.push(APPENDED);
      this.states.push(this.nextState++);
      this.edited();
    }

    private takeBack(): void {
      if (!this.editable() || this.appended.length === 0) return;
      this.appended.pop();
      this.states.pop();
      this.edited();
    }

    private edited(): void {
      this.edits += 1;
      this.setDirty(this.states[this.states.length - 1] !== this.clean);
      this.setSaves(savesOf(this.bytes(), this.name));
      this.show();
    }

    private editable(): boolean {
      return this.status === 'loaded' && this.getAttribute('readonly') !== 'true';
    }

    private bytes(): Uint8Array<ArrayBuffer> {
      const bytes = new Uint8Array(this.given.length + this.appended.length);
      bytes.set(this.given);
      bytes.set(this.appended, this.given.length);
      return bytes;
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

    private button(name: 'append' | 'undo'): HTMLButtonElement {
      return this.root.querySelector<HTMLButtonElement>(`button[name="${name}"]`)!;
    }

    /** Bring the shadow root up to date with the source, its size and what can be done. */
    private show(): void {
      const frame = this.root.querySelector<HTMLElement>('.sample')!;
      if (this.src) {
        frame.dataset.src = this.src;
        frame.setAttribute('aria-label', this.name);
      } else {
        delete frame.dataset.src;
        frame.removeAttribute('aria-label');
      }
      const size = this.given.length + this.appended.length;
      frame.querySelector('output')!.textContent = {
        empty: 'No file.',
        loading: 'Loading…',
        loaded: `${size} ${size === 1 ? 'byte' : 'bytes'}`,
        failed: "Couldn't load this file.",
      }[this.status];
      this.button('append').disabled = !this.editable();
      this.button('undo').disabled = !this.editable() || this.appended.length === 0;
    }
  }

  customElements.define(tag, Sample);
}
