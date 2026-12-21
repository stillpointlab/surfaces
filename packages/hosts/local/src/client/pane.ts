// The pane: one file at a time, in its format's preview or editor. It owns what
// is open (the session), the header (the path, the Preview / Edit switch, Save and
// the unsaved mark), the banner for a file that changed on disk under unsaved
// edits, and every read and write for the open file. The page decides what to
// open (the tree, the address) and asks before edits are lost; the pane does the
// rest.
//
// Opening is coalesced: one open runs at a time, and while it runs only the
// newest request waits, so holding an arrow key in the tree reads two files, not
// one per row. Every step of an open checks it is still the newest after each
// await, so a late answer for a file no longer wanted never lands.
//
// The explorer's own renames and deletes go through `followWrite`, and so do an
// undo and a redo: the open file follows a rename (keeping its element and its
// edits) or closes on a delete, and a change event for the write, which may
// arrive before the write's answer, waits until it has, so the page's own write
// raises no banner.
//
// The Changes view (`diff`) shows a file against the last commit in `<code-diff>`:
// the text at `HEAD` on the left (a moved file's, under its old path), the file
// on the right. It is offered for a `changed` or `moved` file (`statusOf`, which
// the page answers only in a repository) whose format takes text; an image has no
// text to compare. The switch comes and goes with the status, and never touches
// the element or its edits; a Changes view whose file is no longer changed asks
// for the preview. Above it are the whitespace control (compared, ignored or
// shown, which the page keeps) and a line when the two sides differ in line
// endings, or in whitespace alone (`diff-whitespace.ts`).
//
// A file in an app's locked region (`lockedBy`, which the page answers) opens in
// its preview where its editor was asked for, with a line that says why, and
// offers no Edit. The Changes view is unaffected. When the lock changes the
// switch follows, and an editor whose file was locked asks for the preview.
//
// What a view's element is given is its own: an editor entry's `needs` where it
// has one, the descriptor's otherwise (`needsOf`), so an SVG's preview takes a
// URL and its editor its text. An editor given a URL is an editor of the file's
// bytes (`BytesEditorElement`): it is opened as a preview is, its own
// `dirty-change` says whether it holds unsaved edits, Save writes what its
// `getBytes('over')` answers with `putBytes` at the validator the session holds
// and tells it `markSaved`, and "Save a copy" asks for a path in the explorer's
// dialog (`copies`, which the page gives) and writes a new file there. The
// element is kept after a save: a new source would drop its own undo, the only
// undo a saved picture has.

import {
  DIFF_WHITESPACE,
  type DiffWhitespace,
  diffAttributes,
} from '@stillpointlab/code-format/diff-options';
import { languageFromPath } from '@stillpointlab/code-format/format';
import { extensionOf, fileNameOf, needsOf } from '@stillpointlab/common-format/format';
import { html, render } from '@stillpointlab/common-format/html';

import { changesNote } from './diff-whitespace';
import { pathProblem } from './file-ops/paths';
import { noteImageAddress, resolveNoteImages } from './note-images';
import { noteLinkAddress, resolveNoteLinks } from './note-links';
import { cannotOpen, words } from './words';

import type { View } from './address';
import type { Confirm } from './confirm';
import type { FieldRequest } from './file-ops/dialog';
import type { ListingIndex } from './file-ops/paths';
import type { HostClient, UnkeptReason } from './host-client';
import type {
  BytesEditorElement,
  BytesSaves,
  DiffElement,
  DirtyChangeDetail,
  EditorElement,
} from '@stillpointlab/common-format';
import type { Result } from '@stillpointlab/common-format/app';
import type { FormatDescriptor, FormatRegistry } from '@stillpointlab/common-format/format';
import type { FileStatus, PortChange } from '@stillpointlab/common-format/host';

/** What the pane shows, for the page: the address, the title, leaving guards. */
export interface PaneState {
  path: string;
  /** The view shown, which is the preview when the format has no editor. */
  view: View;
  /** The editor holds edits that are not on disk. */
  dirty: boolean;
}

export interface PaneOptions {
  client: HostClient;
  registry: FormatRegistry;
  confirm: Confirm;
  /** What must happen before a format's element mounts (md's sanitizing renderer). */
  prepare?: (format: FormatDescriptor) => Promise<void>;
  /**
   * The person asked for another view of the open file, with the switch; or the
   * pane did (`replace`), when the Changes view's file stopped being changed.
   */
  onViewRequest?: (view: View, how?: 'push' | 'replace') => void;
  /** A file's status against the last commit; only `changed` and `moved` offer Changes. */
  statusOf?: (path: string) => FileStatus | undefined;
  /** The element the Changes view mounts: `<code-diff>` by default. */
  diff?: { tag: string; load(): Promise<unknown> };
  /** How the Changes view treats whitespace when the page starts: compared, by default. */
  diffWhitespace?: DiffWhitespace;
  /** The person chose another way, for the page to keep. */
  onDiffWhitespace?: (mode: DiffWhitespace) => void;
  /** What is shown changed: another file or view, the unsaved mark, or nothing. */
  onState?: (state: PaneState | null) => void;
  /** The label of the app whose locked files hold `path`, or `null` when no app holds it locked. */
  lockedBy?: (path: string) => string | null;
  /**
   * What "Save a copy" needs of the page: the explorer's path dialog, the
   * listing its checks read, and what follows a copy that landed (list again,
   * open the copy in its editor without asking about the unsaved edits, which
   * are in the copy, and say so when it cannot be undone). Without it the pane
   * offers no copy.
   */
  copies?: PaneCopies;
}

export interface PaneCopies {
  askPath(request: FieldRequest): Promise<boolean>;
  listing(): ListingIndex;
  /** Whether Undo has a step, asked just before the copy is written. */
  undoable(): boolean;
  /** `unkept`: the host kept no step, and whether Undo had steps that went with it. */
  landed(path: string, unkept?: CopyUnkept): Promise<void>;
}

/** Why a copy that landed cannot be undone, and whether it emptied Undo of older steps. */
export interface CopyUnkept {
  reason: UnkeptReason;
  emptied: boolean;
}

type Banner = { kind: 'changed'; version: string | null } | { kind: 'deleted' };

type PutResult = Awaited<ReturnType<HostClient['put']>>;

/** What is open. With no element the pane shows a message for the path instead. */
interface Session {
  path: string;
  view: View;
  format: FormatDescriptor | null;
  element: HTMLElement | null;
  /** The version the file was opened or last saved at, for a text format. */
  version: string | null;
  /** The text at that version. */
  text: string | null;
  /**
   * For an element given a URL, the file's validator when it was given it
   * (`probe`'s), or, for an editor of bytes, the one its last save answered: a
   * change event, or the stream's return, replaces the element only when the
   * file's is another, so a track that plays plays on.
   */
  validator?: string | null;
  /**
   * How many sources the pane has given the element (the first, and each
   * Reload or change on disk since): a save of bytes lands for the source it
   * read its bytes from alone.
   */
  sources?: number;
  /** In the Changes view, the text at `HEAD`. */
  base?: string;
  /** In the Changes view, what to say about whitespace the view does not mark. */
  note?: string | null;
  dirty: boolean;
  banner: Banner | null;
  saveError: string | null;
  listeners: AbortController;
}

interface OpenRequest {
  seq: number;
  path: string;
  view: View;
  focus: boolean;
}

/** Refusals that mean the path has no file to show, for a format that takes a URL. */
const GONE = new Set(['HOST_FILE_NOT_FOUND', 'HOST_PATH_OUTSIDE_ROOT', 'HOST_PATH_INVALID']);

const CODE_DIFF = { tag: 'code-diff', load: () => import('@stillpointlab/code-format/diff') };

/** The views the switch offers, in its order, and their words. */
const VIEWS: readonly View[] = ['preview', 'edit', 'diff'];
const VIEW_WORDS: Record<View, string> = {
  preview: words.preview,
  edit: words.edit,
  diff: words.changes,
};

export class FilePane {
  private readonly options: PaneOptions;
  private readonly header: HTMLElement;
  private readonly pathText: HTMLElement;
  private readonly unsavedMark: HTMLElement;
  private readonly views: HTMLElement;
  private readonly saveButton: HTMLButtonElement;
  private readonly copyButton: HTMLButtonElement;
  private readonly banner: HTMLElement;
  private readonly bannerText: HTMLElement;
  private readonly reloadButton: HTMLButtonElement;
  private readonly error: HTMLElement;
  private readonly locked: HTMLElement;
  private readonly diffBar: HTMLElement;
  private readonly diffNote: HTMLElement;
  private readonly diffWhitespace: HTMLSelectElement;
  private readonly body: HTMLElement;
  private whitespace: DiffWhitespace;

  private session: Session | null = null;
  private latest = 0;
  private pending: OpenRequest | null = null;
  private loading: OpenRequest | null = null;
  private running: Promise<void> | null = null;
  private saving: Promise<unknown> | null = null;
  /** The page's own moves and deletes, until the open file has followed each. */
  private readonly writes = new Set<Promise<void>>();
  private checking = false;
  private recheck = false;
  /** The views the switch has buttons for now, so it is drawn again only when they change. */
  private switchViews = '';

  constructor(container: HTMLElement, options: PaneOptions) {
    this.options = options;
    render(
      container,
      html`<header class="pane-header" hidden><span class="pane-path" dir="auto"></span><span class="pane-unsaved" role="img" aria-label="${words.unsaved}" title="${words.unsaved}" hidden>●</span><span class="pane-views" role="group" aria-label="View" hidden></span><button type="button" class="button button-primary pane-save" hidden disabled>${words.save}</button><button type="button" class="button pane-copy" hidden>${words.bytes.saveCopy}</button></header><div class="pane-banner" role="alert" hidden><span class="pane-banner-text"></span><button type="button" class="button pane-reload">${words.banner.reload}</button></div><p class="pane-error" role="alert" hidden></p><p class="pane-locked" hidden></p><div class="pane-diff" hidden><p class="pane-diff-note"></p><label class="pane-diff-whitespace">${words.diff.whitespace}<select class="form-input">${DIFF_WHITESPACE.map((mode) => html`<option value="${mode}">${words.diff.whitespaceModes[mode]}</option>`)}</select></label></div><div class="pane-body"></div>`
    );
    const find = <T extends HTMLElement>(selector: string) => container.querySelector<T>(selector)!;
    this.header = find('.pane-header');
    this.pathText = find('.pane-path');
    this.unsavedMark = find('.pane-unsaved');
    this.views = find('.pane-views');
    this.saveButton = find('.pane-save');
    this.copyButton = find('.pane-copy');
    this.banner = find('.pane-banner');
    this.bannerText = find('.pane-banner-text');
    this.reloadButton = find('.pane-reload');
    this.error = find('.pane-error');
    this.locked = find('.pane-locked');
    this.diffBar = find('.pane-diff');
    this.diffNote = find('.pane-diff-note');
    this.diffWhitespace = find<HTMLSelectElement>('.pane-diff-whitespace select');
    this.body = find('.pane-body');
    this.whitespace = options.diffWhitespace ?? 'compare';
    this.diffWhitespace.value = this.whitespace;

    this.views.addEventListener('click', (event) => {
      const view = (event.target as Element).closest<HTMLElement>('[data-view]')?.dataset.view;
      const known = VIEWS.find((v) => v === view);
      if (known && known !== this.session?.view) this.options.onViewRequest?.(known);
    });
    // A note's pictures and its links to other files: once `<md-preview>` has
    // rendered, an address beside the note is pointed at the file
    // (`note-images.ts`, `note-links.ts`).
    this.body.addEventListener('md-preview-rendered', (event) => {
      const root = (event as CustomEvent<{ root?: ParentNode }>).detail?.root;
      if (!root || !this.session) return;
      resolveNoteImages(root, this.session.path);
      resolveNoteLinks(root, this.session.path);
    });
    // A link followed from the note's editor (Ctrl-click): a file in the folder
    // opens in the page, as the same link does from the preview. Any other
    // address is left to the editor, which opens what a browser can.
    this.body.addEventListener('link-follow', (event) => {
      const href = (event as CustomEvent<{ href?: unknown }>).detail?.href;
      if (typeof href !== 'string' || !this.session) return;
      const address = noteLinkAddress(this.session.path, href);
      if (address === null) return;
      event.preventDefault();
      location.hash = address;
    });
    // The note's editor draws its own pictures and asks where each one is: a
    // file in the folder is at the raw route, as in the preview. Any other
    // address is left as the note wrote it.
    this.body.addEventListener('image-resolve', (event) => {
      const detail = (event as CustomEvent<{ src?: unknown; use?: unknown }>).detail;
      if (!this.session || typeof detail?.src !== 'string' || typeof detail.use !== 'function') {
        return;
      }
      const address = noteImageAddress(this.session.path, detail.src);
      if (address !== null) (detail.use as (address: string) => void)(address);
    });
    this.saveButton.addEventListener('click', () => void this.save());
    this.copyButton.addEventListener('click', () => void this.saveCopy());
    this.reloadButton.addEventListener('click', () => void this.reload());
    this.diffWhitespace.addEventListener('change', () => {
      const mode = DIFF_WHITESPACE.find((known) => known === this.diffWhitespace.value);
      if (!mode || mode === this.whitespace) return;
      this.whitespace = mode;
      const s = this.session;
      // The element compares again by itself when its attributes change.
      if (s?.view === 'diff' && s.element) this.applyWhitespace(s.element);
      this.options.onDiffWhitespace?.(mode);
    });
    this.showNothing();
  }

  /** What is shown, or `null` when nothing is open. */
  get current(): PaneState | null {
    const s = this.session;
    return s ? { path: s.path, view: s.view, dirty: s.dirty } : null;
  }

  /** An open is running: what is shown is about to change. */
  get busy(): boolean {
    return this.running !== null;
  }

  /**
   * The view a path would open in, asked for `view`: the preview when its format
   * has no editor, or when it has no changes to show.
   */
  viewFor(path: string, view: View): View {
    if (view === 'diff') return this.canDiff(path) ? 'diff' : 'preview';
    const format = this.formatOf(path);
    return view === 'edit' && format?.editor && !this.lockedBy(path) ? 'edit' : 'preview';
  }

  private lockedBy(path: string): string | null {
    return this.options.lockedBy?.(path) ?? null;
  }

  /**
   * The apps' locks changed. The switch and the locked line follow; an editor
   * whose file is locked now asks for the preview, its unsaved edits dropped
   * when `discard` says the person agreed to lose them.
   */
  lockChanged(options: { discard?: boolean } = {}): void {
    const s = this.session;
    if (!s) return;
    if (s.view === 'edit' && this.lockedBy(s.path)) {
      if (options.discard) s.dirty = false;
      if (!s.dirty && !this.busy) {
        this.options.onViewRequest?.('preview', 'replace');
        return;
      }
    }
    this.renderChrome();
  }

  /** Whether the Changes view is offered for `path`: changed or moved, in a format that takes text. */
  canDiff(path: string): boolean {
    const status = this.options.statusOf?.(path);
    return (status === 'changed' || status === 'moved') && this.formatOf(path)?.needs === 'text';
  }

  /**
   * The statuses changed. The switch follows; a Changes view whose file is no
   * longer changed asks for the preview, and after `HEAD` may have moved (`head`)
   * one that still is reads its two sides again.
   */
  statusChanged(options: { head?: boolean } = {}): void {
    const s = this.session;
    if (!s) return;
    if (s.view === 'diff' && !this.canDiff(s.path)) {
      if (!this.busy) this.options.onViewRequest?.('preview', 'replace');
      return;
    }
    this.renderChrome();
    if (options.head && s.view === 'diff' && s.element) void this.refreshDiff(s);
  }

  private formatOf(path: string): FormatDescriptor | null {
    return this.options.registry.find(path) ?? this.options.registry.fallback;
  }

  /**
   * Open `path` in `view` (the preview when its format has no editor). The page
   * has asked about unsaved edits already. Resolves once this request, or a newer
   * one that replaced it, has settled.
   */
  open(
    path: string,
    view: View,
    options: { force?: boolean; focus?: boolean } = {}
  ): Promise<void> {
    const s = this.session;
    const newest = this.pending ?? this.loading;
    if (!options.force) {
      if (newest) {
        if (newest.path === path && newest.view === view) return this.running ?? Promise.resolve();
      } else if (s && s.path === path && s.view === this.viewFor(path, view)) {
        return Promise.resolve();
      }
    }
    this.pending = { seq: ++this.latest, path, view, focus: options.focus ?? false };
    this.running ??= this.drain();
    return this.running;
  }

  /** Show nothing open. */
  close(): void {
    this.latest += 1;
    this.pending = null;
    this.showNothing();
  }

  /** Ask before the unsaved edits are lost; true when there are none. */
  async confirmLeave(): Promise<boolean> {
    const s = this.session;
    if (!s?.dirty) return true;
    return this.options.confirm(words.discard(fileNameOf(s.path)));
  }

  /** Save the editor's content: Save, Ctrl+S or Cmd+S. */
  async save(): Promise<void> {
    const s = this.session;
    if (!s?.element || s.view !== 'edit' || this.saving) return;
    if (!s.dirty && !s.banner) return;
    if (editsBytes(s)) return this.saveBytes(s, s.element as BytesEditorElement);
    const banner = s.banner;
    if (banner?.kind === 'changed' && !(await this.options.confirm(words.saveOver))) return;
    if (banner?.kind === 'deleted' && !(await this.options.confirm(words.saveDeleted))) return;
    if (this.session !== s || this.saving) return;

    const editor = s.element as EditorElement;
    const content = editor.getContent();
    const change: PortChange =
      banner?.kind === 'deleted'
        ? { kind: 'create', path: s.path, content }
        : {
            kind: 'write',
            path: s.path,
            content,
            base: (banner?.kind === 'changed' ? banner.version : s.version) ?? undefined,
          };
    const saving = this.options.client.put([change]);
    this.saving = saving;
    // Save, and the banner's Reload, are disabled while it runs.
    this.renderChrome();
    let result: Awaited<typeof saving>;
    try {
      result = await saving;
    } finally {
      this.saving = null;
    }
    if (this.session !== s) return;
    if (result.ok) {
      s.version = result.versions[s.path] ?? null;
      s.text = content;
      s.banner = null;
      s.saveError = null;
      s.dirty = editor.getContent() !== content;
    } else if (result.code === 'HOST_FILE_CHANGED' || result.code === 'HOST_PATH_EXISTS') {
      // The server's own check: the banner shows whether or not an event came.
      await this.learnDisk(s);
    } else if (result.code === 'HOST_FILE_NOT_FOUND') {
      s.banner = { kind: 'deleted' };
    } else {
      s.saveError = words.saveFailed(result.message);
    }
    if (this.session === s) this.renderChrome();
  }

  /**
   * Save for an editor of bytes: what it would save over the file, written at
   * the validator the session holds, or the one the banner learned, or as a
   * new file under the "deleted" banner. The element keeps its source, and so
   * its own history; it is told which edit was saved, and says by its
   * `dirty-change` whether what it holds now differs: an edit made since, or an
   * undo back to the file as opened, stays unsaved.
   */
  private async saveBytes(s: Session, editor: BytesEditorElement): Promise<void> {
    if (!editor.getSaves().over) return;
    const banner = s.banner;
    if (banner?.kind === 'changed' && !(await this.options.confirm(words.saveOver))) return;
    if (banner?.kind === 'deleted' && !(await this.options.confirm(words.saveDeleted))) return;
    if (this.session !== s || this.saving) return;
    const saving = this.writeBytes(s, editor, banner);
    this.saving = saving;
    this.renderChrome();
    try {
      await saving;
    } finally {
      this.saving = null;
    }
    if (this.session === s) this.renderChrome();
  }

  private async writeBytes(
    s: Session,
    editor: BytesEditorElement,
    banner: Banner | null
  ): Promise<void> {
    const source = s.sources;
    let saved: { bytes: Blob; edit: number };
    try {
      saved = await editor.getBytes('over');
    } catch (error) {
      s.saveError = words.saveFailed(messageOf(error));
      return;
    }
    if (this.session !== s) return;
    let how: { base: string } | { create: true };
    if (banner?.kind === 'deleted') {
      how = { create: true };
    } else {
      // The banner's validator, once the person chose to save over that file;
      // otherwise the one the file was opened or last saved at.
      let base = banner?.kind === 'changed' ? banner.version : (s.validator ?? null);
      if (base === null) {
        // Nothing to write against (the probe learned nothing as it opened, or
        // the banner's did not): ask now. Under the banner the person already
        // chose to write over whatever is there; without it, a file that may
        // not be the one shown is the banner's to say.
        const there = await this.options.client.probe(s.path);
        if (this.session !== s) return;
        if (!there.ok) {
          if (there.code === 'HOST_FILE_NOT_FOUND') s.banner = { kind: 'deleted' };
          else s.saveError = words.saveFailed(there.message);
          return;
        }
        if (there.validator === null) {
          s.saveError = words.saveFailed(words.bytes.noValidator);
          return;
        }
        if (banner === null) {
          s.banner = { kind: 'changed', version: there.validator };
          return;
        }
        base = there.validator;
      }
      how = { base };
    }
    const answer = await this.options.client.putBytes(s.path, saved.bytes, how);
    if (this.session !== s) return;
    // The editor was given a new source while this save was on its way: what it
    // holds now is not what was saved, so the save's version is not its file's.
    // The change event for the save, heard once it lands, compares the two.
    if (answer.ok && s.sources !== source) return;
    if (answer.ok) {
      s.validator = answer.version;
      s.banner = null;
      s.saveError = null;
      editor.markSaved(saved.edit);
    } else if (answer.code === 'HOST_FILE_CHANGED' || answer.code === 'HOST_PATH_EXISTS') {
      await this.learnBytes(s);
    } else if (answer.code === 'HOST_FILE_NOT_FOUND') {
      s.banner = { kind: 'deleted' };
    } else {
      s.saveError = this.bytesRefusal(s.path, answer, words.saveFailed);
    }
  }

  /** A refusal of a write of bytes, in words; `otherwise` for the server's own message. */
  private bytesRefusal(
    path: string,
    refusal: { code: string; message: string },
    otherwise: (message: string) => string
  ): string {
    switch (refusal.code) {
      case 'HOST_BODY_TOO_LARGE':
        return words.bytes.tooLarge;
      case 'HOST_NO_SPACE':
        return words.bytes.noSpace;
      case 'HOST_SCOPE_LOCKED': {
        const holder = this.lockedBy(path);
        return holder === null ? otherwise(refusal.message) : words.bytes.locked(holder);
      }
      default:
        return otherwise(refusal.message);
    }
  }

  /** After a write of bytes the server refused as stale: what is on disk now, for the banner. */
  private async learnBytes(s: Session): Promise<void> {
    const there = await this.options.client.probe(s.path);
    if (this.session !== s) return;
    if (there.ok) s.banner = { kind: 'changed', version: there.validator };
    else if (there.code === 'HOST_FILE_NOT_FOUND') s.banner = { kind: 'deleted' };
    else s.banner = { kind: 'changed', version: null };
  }

  /**
   * "Save a copy", for an editor of bytes that can make one: ask for the copy's
   * path, filled in with a free name beside the file, and write what the editor
   * answers for a copy there as a new file. Once it lands the page opens the
   * copy, and the edits go with it: the file that was open is as it is on disk.
   */
  async saveCopy(): Promise<void> {
    const s = this.session;
    const copies = this.options.copies;
    if (!s || !copies || !editsBytes(s) || this.saving) return;
    const editor = s.element as BytesEditorElement;
    const ending = editor.getSaves().copy;
    if (ending === null) return;
    const value = freeCopyName(copies.listing(), s.path, ending);
    const folder = value.lastIndexOf('/') + 1;
    let made: { path: string; unkept?: CopyUnkept } | null = null;
    const landed = await copies.askPath({
      title: words.bytes.copyTitle,
      confirm: words.bytes.copyConfirm,
      value,
      select: [folder, value.length - ending.length],
      check: (path) => pathProblem(copies.listing(), path) ?? endingProblem(path, ending),
      run: async (path) => {
        // One write at a time: a Save sent while the dialog was open lands first.
        while (this.saving) await this.saving.catch(() => undefined);
        if (this.session !== s) return words.bytes.copyGone;
        const writing = this.writeCopy(s, editor, path);
        this.saving = writing;
        this.renderChrome();
        let answer: Awaited<typeof writing>;
        try {
          answer = await writing;
        } finally {
          this.saving = null;
          if (this.session === s) this.renderChrome();
        }
        if (typeof answer === 'string') return answer;
        made = { path, ...answer };
        return null;
      },
    });
    const copy = made as { path: string; unkept?: CopyUnkept } | null;
    if (!landed || copy === null) {
      if (this.session === s) this.copyButton.focus();
      return;
    }
    // The edits are in the copy: the page opens it without asking, and this
    // file's session, still unsaved until then, goes once the copy is open. An
    // opening declined or failed leaves it as it was.
    await copies.landed(copy.path, copy.unkept);
  }

  /** The copy's write: what landed (and whether undo can take it back), or the words for the dialog. */
  private async writeCopy(
    s: Session,
    editor: BytesEditorElement,
    path: string
  ): Promise<{ unkept?: CopyUnkept } | string> {
    let copy: { bytes: Blob };
    try {
      copy = await editor.getBytes('copy');
    } catch (error) {
      return words.bytes.copyFailed(messageOf(error));
    }
    if (this.session !== s) return words.bytes.copyGone;
    // Asked before the write: the journal's event may be read before its answer.
    const undoable = this.options.copies?.undoable() ?? false;
    const answer = await this.options.client.putBytes(path, copy.bytes, { create: true });
    if (answer.ok) {
      return answer.unkept === undefined
        ? {}
        : { unkept: { reason: answer.unkept, emptied: undoable } };
    }
    if (answer.code === 'HOST_PATH_EXISTS') return words.fileOps.check.fileExists(path);
    return this.bytesRefusal(path, answer, words.bytes.copyFailed);
  }

  /**
   * Files changed on disk. When one is the open file, read it again and compare
   * versions, so the page's own save raises nothing.
   */
  async fileChanged(paths: readonly string[]): Promise<void> {
    const s = this.session;
    if (!s || !paths.includes(s.path)) return;
    if (this.checking) {
      this.recheck = true;
      return;
    }
    this.checking = true;
    try {
      do {
        this.recheck = false;
        // A save's own change is compared with the version it answers, and a
        // move's or a delete's waits until the open file has followed it.
        while (this.saving || this.writes.size > 0) {
          await this.saving?.catch(() => undefined);
          await Promise.all(this.writes);
        }
        if (this.session !== s) return;
        await this.check(s);
      } while (this.recheck && this.session === s);
    } finally {
      this.checking = false;
    }
  }

  /**
   * The open file may have changed with no event to say so (the stream dropped
   * and came back): read it again, as for a change on disk.
   */
  async recheckOpen(): Promise<void> {
    if (this.session) await this.fileChanged([this.session.path]);
  }

  /**
   * The version the open file was read or saved at, when `path` is the open
   * file: its text's version, or the validator of a file given by its URL (a
   * picture, its preview or its editor of bytes).
   */
  versionOf(path: string): string | null {
    const s = this.session;
    return s?.path === path ? (s.version ?? s.validator ?? null) : null;
  }

  /**
   * The page's own write that moves or deletes files: the explorer's, or an undo
   * or a redo. Once it lands, the open file follows it: `where` answers, from the
   * write's answer, where the open path went, `null` when it was deleted, or
   * `undefined` when the write left it alone. Answers the write's result.
   */
  followWrite<T extends Result<object> = PutResult>(
    write: Promise<T>,
    where: (path: string, answer: Extract<T, { ok: true }>) => string | null | undefined
  ): Promise<T> {
    const landed = write.then((result) => {
      if (result.ok) this.follow((path) => where(path, result as Extract<T, { ok: true }>));
      return result;
    });
    const tracked: Promise<void> = landed.then(
      () => void this.writes.delete(tracked),
      () => void this.writes.delete(tracked)
    );
    this.writes.add(tracked);
    return landed;
  }

  /** Move the open file to where the write put it, or close it if the write deleted it. */
  private follow(where: (path: string) => string | null | undefined): void {
    const s = this.session;
    if (!s) return;
    const to = where(s.path);
    if (to === undefined) return;
    if (to === null) {
      this.close();
      return;
    }
    // A move keeps the bytes, so the version the session holds is still the file's.
    s.path = to;
    if (s.view === 'diff') {
      // Both sides are read again: the left is now found under the old path.
      void this.open(to, 'diff', { force: true });
      this.renderChrome();
      return;
    }
    const { registry } = this.options;
    const format = registry.find(to) ?? registry.fallback;
    if (s.element && s.format && s.format === format) {
      // The same format: the element stays. With no edits it is handed the new
      // path, which a format may read (code's language, an image's URL). With
      // edits it keeps them, and takes what the path alone implies. An editor of
      // bytes always keeps its source: a new one would drop its own undo, which
      // outlives a save.
      if (!s.dirty && !editsBytes(s))
        this.apply(s.format, s.element, to, s.view, s.text, s.validator);
      else s.format.applyPath?.(s.element, to);
      // A note that moved reads its pictures' and its links' addresses from
      // where it is now: in its preview alone, the one whose pictures and links
      // the pane points at the file (another element's own address is the
      // file's already).
      if (s.format.id === 'md' && s.view === 'preview' && s.element.shadowRoot) {
        resolveNoteImages(s.element.shadowRoot, to);
        resolveNoteLinks(s.element.shadowRoot, to);
      }
      // Its editor is asked to ask again: the pictures it drew were found from
      // where the note was.
      if (s.format.id === 'md' && s.view === 'edit') {
        (s.element as { refreshImages?(): void }).refreshImages?.();
      }
    } else if (!s.dirty) {
      // Another format, or a message: open the file again where it is now.
      void this.open(to, s.view, { force: true });
    }
    // With edits under another format, the element and its edits stay until the
    // file is opened again; saving writes to the new path.
    this.renderChrome();
  }

  // ---- opening ----

  private stale(request: OpenRequest): boolean {
    return request.seq !== this.latest;
  }

  private async drain(): Promise<void> {
    this.body.setAttribute('aria-busy', 'true');
    try {
      while (this.pending) {
        const request = this.pending;
        this.pending = null;
        this.loading = request;
        try {
          await this.load(request);
        } catch (error) {
          if (!this.stale(request)) this.showMessage(request.path, request.view, String(error));
        }
      }
    } finally {
      this.loading = null;
      this.running = null;
      this.body.removeAttribute('aria-busy');
    }
  }

  private async load(request: OpenRequest): Promise<void> {
    if (request.view === 'diff') return this.loadDiff(request);
    const { client, registry } = this.options;
    const { path } = request;
    const matched = registry.find(path);
    let format = matched;
    let text: string | null = null;
    let version: string | null = null;
    let validator: string | null = null;
    // The view is the editor where one was asked for and the format has one; what
    // its element is given decides how the file is read. A file nothing matched is
    // text, for the fallback.
    const editing = (known: FormatDescriptor) =>
      request.view === 'edit' && Boolean(known.editor) && !this.lockedBy(path);
    const givenUrl = (known: FormatDescriptor) =>
      needsOf(known, editing(known) ? 'editor' : 'preview') === 'url';
    // The registry's rule of when a file's first bytes say its format. Before
    // the open, only where no read as text would settle it; the head's answer
    // carries the validator, so the file is asked once.
    let asked = false;
    if (registry.asksBytes(path)) {
      const there = await client.head(path);
      if (this.stale(request)) return;
      if (there.ok) {
        format = registry.tell(path, there.head) ?? format;
        validator = there.validator;
        asked = true;
      }
    }
    // An element that takes a URL loads the file itself, and says so if it cannot.
    // Its validator is asked first, unread: what a later change is compared to.
    if (format && givenUrl(format)) {
      if (!asked) {
        const there = await client.probe(path);
        if (this.stale(request)) return;
        if (there.ok) validator = there.validator;
      }
    } else {
      const got = await client.get(path);
      if (this.stale(request)) return;
      if (got.ok) {
        text = got.text;
        version = got.version;
      } else {
        // The rule's last step: a file that cannot be read as text is asked
        // what it is, and opens in the format its bytes say. No format of text
        // is told so, and where none is told the refusal stands.
        let told: FormatDescriptor | null = null;
        if (got.code === 'HOST_NOT_TEXT' || got.code === 'HOST_FILE_TOO_LARGE') {
          const there = await client.head(path);
          if (this.stale(request)) return;
          if (there.ok) {
            told = registry.tell(path, there.head);
            if (told && givenUrl(told)) validator = there.validator;
            else told = null;
          }
        }
        if (!told) {
          const message =
            got.code === 'HOST_NOT_TEXT'
              ? matched
                ? words.formatNotText
                : words.cannotOpen.notText
              : cannotOpen(got.code, got.message);
          return this.showMessage(path, request.view, message);
        }
        format = told;
      }
    }
    let edit = format ? editing(format) : false;
    if (!format) {
      format = registry.fallback;
      if (!format) return this.showMessage(path, request.view, words.cannotOpen.notText);
      edit = editing(format);
    }

    const view: View = edit ? 'edit' : 'preview';
    const entry = view === 'edit' ? format.editor! : format.preview;
    try {
      await this.options.prepare?.(format);
      await entry.load();
    } catch (error) {
      if (this.stale(request)) return;
      console.error('surfaces: a format could not load', error);
      return this.showMessage(path, view, words.loadFailed);
    }
    if (this.stale(request)) return;

    const element = document.createElement(entry.tag);
    this.begin({
      path,
      view,
      format,
      element,
      version,
      text,
      validator,
      dirty: false,
      banner: null,
      saveError: null,
      listeners: new AbortController(),
    });
    this.apply(format, element, path, view, text, validator);
    if (request.focus && view === 'edit') {
      const editor = element as EditorElement;
      void editor.whenReady?.().then(() => {
        if (this.session?.element === element) editor.focus();
      });
    }
  }

  /** The Changes view: the file and its text at `HEAD`, side by side. */
  private async loadDiff(request: OpenRequest): Promise<void> {
    const { client } = this.options;
    const { path } = request;
    const format = this.formatOf(path);
    const [got, base] = await Promise.all([client.get(path), client.base(path)]);
    if (this.stale(request)) return;
    if (!got.ok) {
      const message =
        got.code === 'HOST_NOT_TEXT' ? words.formatNotText : cannotOpen(got.code, got.message);
      return this.showMessage(path, 'diff', message, format);
    }
    if (!base.ok) return this.showMessage(path, 'diff', diffMessage(base), format);
    const diff = this.options.diff ?? CODE_DIFF;
    try {
      await diff.load();
    } catch (error) {
      if (this.stale(request)) return;
      console.error('surfaces: the diff could not load', error);
      return this.showMessage(path, 'diff', words.loadFailed, format);
    }
    if (this.stale(request)) return;
    const element = document.createElement(diff.tag);
    this.begin({
      path,
      view: 'diff',
      format,
      element,
      version: got.version,
      text: got.text,
      base: base.text,
      note: changesNote(base.text, got.text),
      dirty: false,
      banner: null,
      saveError: null,
      listeners: new AbortController(),
    });
    this.applyDiff(element, path, base.text, got.text);
  }

  private applyDiff(element: HTMLElement, path: string, left: string, right: string): void {
    const language = languageFromPath(path);
    if (language) element.setAttribute('language', language);
    else element.removeAttribute('language');
    this.applyWhitespace(element);
    (element as HTMLElement & DiffElement).setContents({ left, right });
  }

  private applyWhitespace(element: HTMLElement): void {
    for (const [name, value] of Object.entries(diffAttributes({ whitespace: this.whitespace }))) {
      if (element.getAttribute(name) !== value) element.setAttribute(name, value);
    }
  }

  /** The Changes view's two sides, read again; drawn again only when one differs. */
  private async refreshDiff(s: Session): Promise<void> {
    const { client } = this.options;
    const [got, base] = await Promise.all([client.get(s.path), client.base(s.path)]);
    if (this.session !== s || !s.element) return;
    if (!got.ok || !base.ok) {
      // Gone, or no longer comparable: opening again says which.
      await this.open(s.path, 'diff', { force: true });
      return;
    }
    if (got.text === s.text && base.text === s.base) return;
    Object.assign(s, {
      version: got.version,
      text: got.text,
      base: base.text,
      note: changesNote(base.text, got.text),
    });
    this.applyDiff(s.element, s.path, base.text, got.text);
    this.renderChrome();
  }

  /**
   * Hand the element its content, as the view's element needs it: the text, or a
   * URL the element loads, naming the file's validator.
   */
  private apply(
    format: FormatDescriptor,
    element: HTMLElement,
    path: string,
    view: View,
    text: string | null,
    validator: string | null = null
  ): void {
    const s = this.session;
    if (s?.element === element) s.sources = (s.sources ?? 0) + 1;
    format.apply(
      element,
      needsIn(format, view) === 'url'
        ? { path, url: this.options.client.urlFor(path, validator) }
        : { path, text: text ?? '' }
    );
  }

  /**
   * Hand the element that is leaving an empty source, when it was given a URL.
   * Out of the page a player is paused and no more: what it was fetching still
   * arrives. Given no source, it lets its media go, and an editor of bytes its
   * edits. Its listeners are gone first, so what it says then is not heard.
   */
  private letGo(next: HTMLElement | null): void {
    const leaving = this.session;
    if (!leaving?.element || leaving.element === next || leaving.view === 'diff') return;
    if (!leaving.format || needsIn(leaving.format, leaving.view) !== 'url') return;
    leaving.format.apply(leaving.element, { path: leaving.path, url: '' });
  }

  /** Make `session` what is open, in place of whatever was. */
  private begin(session: Session): void {
    this.session?.listeners.abort();
    this.letGo(session.element);
    this.session = session;
    if (session.element) {
      this.body.replaceChildren(session.element);
      if (editsBytes(session)) {
        // An editor of bytes says itself whether it holds unsaved edits, and
        // what it can save, which Save and "Save a copy" follow.
        const { signal } = session.listeners;
        session.element.addEventListener(
          'dirty-change',
          (event) => {
            const dirty = (event as CustomEvent<DirtyChangeDetail>).detail?.dirty === true;
            if (dirty !== session.dirty) {
              session.dirty = dirty;
              this.renderChrome();
            }
          },
          { signal }
        );
        session.element.addEventListener('saves-change', () => this.renderChrome(), { signal });
      } else if (session.view === 'edit') {
        session.element.addEventListener(
          'content-change',
          (event) => {
            const content = (event as CustomEvent<{ content?: unknown }>).detail?.content;
            const dirty = typeof content === 'string' ? content !== session.text : true;
            if (dirty !== session.dirty) {
              session.dirty = dirty;
              this.renderChrome();
            }
          },
          { signal: session.listeners.signal }
        );
      }
    }
    this.renderChrome();
  }

  private showMessage(
    path: string,
    view: View,
    message: string,
    format: FormatDescriptor | null = null
  ): void {
    this.begin({
      path,
      view,
      format,
      element: null,
      version: null,
      text: null,
      dirty: false,
      banner: null,
      saveError: null,
      listeners: new AbortController(),
    });
    render(this.body, html`<p class="pane-message">${message}</p>`);
  }

  private showNothing(): void {
    this.session?.listeners.abort();
    this.letGo(null);
    this.session = null;
    render(this.body, html`<p class="pane-message">${words.nothingOpen}</p>`);
    this.renderChrome();
  }

  // ---- a change on disk ----

  private async check(s: Session): Promise<void> {
    // A message in place of the file (it went, or could not be read): try again.
    if (!s.element || !s.format) {
      await this.open(s.path, s.view, { force: true });
      return;
    }
    if (s.view === 'diff') {
      await this.refreshDiff(s);
      return;
    }
    if (needsIn(s.format, s.view) === 'url') {
      // Asked without a read: the bytes are the element's to load, and not text.
      const there = await this.options.client.probe(s.path);
      if (this.session !== s) return;
      const bytes = editsBytes(s);
      if (!there.ok) {
        if (GONE.has(there.code)) {
          // An editor's unsaved edits stay, under the banner.
          if (bytes && s.dirty) {
            s.banner = { kind: 'deleted' };
            this.renderChrome();
          } else {
            this.showMessage(s.path, s.view, words.deletedOnDisk);
          }
        }
        // Otherwise nothing is known of the file (the host is away, or refused):
        // the element keeps what it has.
        return;
      }
      // The same validator: the file is the one the element has (the stream came
      // back to it unchanged, or this event is for a change already applied, the
      // page's own save among them). The element, and a track playing in it, are
      // left alone.
      if (there.validator !== null && there.validator === s.validator) {
        if (s.banner) {
          s.banner = null;
          this.renderChrome();
        }
        return;
      }
      if (bytes) {
        if (s.dirty) {
          // The element and its edits are left alone; the banner says the file moved on.
          s.banner = { kind: 'changed', version: there.validator };
        } else {
          // No edits to lose: the editor is given the file as it is now, at its
          // new address. Its own history goes with the old source.
          Object.assign(s, { validator: there.validator, banner: null });
          this.apply(s.format, s.element, s.path, s.view, null, there.validator);
        }
        this.renderChrome();
        return;
      }
      // Another file: a new element at the new file's address, so it is loaded
      // again rather than kept (a playing track starts again at its start).
      const element = document.createElement(s.element.localName);
      this.begin({ ...s, element, validator: there.validator, listeners: new AbortController() });
      this.apply(s.format, element, s.path, s.view, null, there.validator);
      return;
    }

    const got = await this.options.client.get(s.path);
    if (this.session !== s) return;
    if (got.ok) {
      if (got.version === s.version) {
        if (s.banner) {
          s.banner = null;
          this.renderChrome();
        }
        return;
      }
      const editor = s.element as Partial<EditorElement>;
      if (s.dirty && editor.getContent?.() === got.text) {
        // The disk now holds exactly the edits: nothing is unsaved any more.
        Object.assign(s, { version: got.version, text: got.text, dirty: false, banner: null });
      } else if (s.dirty) {
        s.banner = { kind: 'changed', version: got.version };
      } else {
        Object.assign(s, { version: got.version, text: got.text, banner: null });
        this.apply(s.format, s.element, s.path, s.view, got.text);
      }
    } else if (s.dirty) {
      s.banner =
        got.code === 'HOST_FILE_NOT_FOUND'
          ? { kind: 'deleted' }
          : { kind: 'changed', version: null };
    } else {
      const message =
        got.code === 'HOST_FILE_NOT_FOUND'
          ? words.deletedOnDisk
          : got.code === 'HOST_NOT_TEXT'
            ? words.formatNotText
            : cannotOpen(got.code, got.message);
      this.showMessage(s.path, s.view, message);
      return;
    }
    this.renderChrome();
  }

  /** After a save the server refused as stale: what is on disk now, for the banner. */
  private async learnDisk(s: Session): Promise<void> {
    const got = await this.options.client.get(s.path);
    if (this.session !== s) return;
    if (got.ok) s.banner = { kind: 'changed', version: got.version };
    else if (got.code === 'HOST_FILE_NOT_FOUND') s.banner = { kind: 'deleted' };
    else s.banner = { kind: 'changed', version: null };
  }

  /**
   * The banner's Reload: the file from disk, over the unsaved edits, once asked.
   * Not while a save is on its way, whose file would then not be the one shown.
   */
  private async reload(): Promise<void> {
    const s = this.session;
    if (!s?.element || !s.format || s.banner?.kind !== 'changed' || this.saving) return;
    if (!(await this.options.confirm(words.reload))) return;
    if (this.session !== s || this.saving) return;
    if (editsBytes(s)) return this.reloadBytes(s);
    const got = await this.options.client.get(s.path);
    if (this.session !== s) return;
    if (got.ok) {
      Object.assign(s, {
        version: got.version,
        text: got.text,
        dirty: false,
        banner: null,
        saveError: null,
      });
      this.apply(s.format, s.element, s.path, s.view, got.text);
    } else if (got.code === 'HOST_FILE_NOT_FOUND') {
      s.banner = { kind: 'deleted' };
    } else {
      this.showMessage(s.path, s.view, cannotOpen(got.code, got.message));
      return;
    }
    this.renderChrome();
  }

  /** Reload for an editor of bytes: its new source is the file as it is on disk now. */
  private async reloadBytes(s: Session): Promise<void> {
    const there = await this.options.client.probe(s.path);
    if (this.session !== s || !s.element || !s.format) return;
    if (there.ok) {
      Object.assign(s, { validator: there.validator, dirty: false, banner: null, saveError: null });
      this.apply(s.format, s.element, s.path, s.view, null, there.validator);
    } else if (there.code === 'HOST_FILE_NOT_FOUND') {
      s.banner = { kind: 'deleted' };
    } else {
      this.showMessage(s.path, s.view, cannotOpen(there.code, there.message));
      return;
    }
    this.renderChrome();
  }

  // ---- the header and the banner ----

  private renderChrome(): void {
    const s = this.session;
    this.header.hidden = s === null;
    this.pathText.textContent = s?.path ?? '';
    this.pathText.title = s?.path ?? '';
    this.unsavedMark.hidden = !s?.dirty;

    // Preview always; Edit where the format has an editor; Changes where there are
    // changes to show. A Changes view showing a message keeps its switch, so the
    // way back is there.
    const shown = Boolean(s?.element) || s?.view === 'diff';
    const offered = VIEWS.filter((view) =>
      view === 'preview'
        ? shown
        : view === 'edit'
          ? shown && Boolean(s?.format?.editor) && (s?.view === 'edit' || !this.lockedBy(s!.path))
          : shown && (s?.view === 'diff' || (s !== null && this.canDiff(s.path)))
    );
    this.views.hidden = offered.length < 2;
    if (offered.join() !== this.switchViews) {
      this.switchViews = offered.join();
      render(
        this.views,
        html`${offered.map(
          (view) =>
            html`<button type="button" class="button" data-view="${view}" aria-pressed="false">${VIEW_WORDS[view]}</button>`
        )}`
      );
    }
    for (const button of this.views.querySelectorAll<HTMLElement>('[data-view]')) {
      button.setAttribute('aria-pressed', String(button.dataset.view === s?.view));
    }
    const editing = Boolean(s?.element && s.view === 'edit');
    // An editor of bytes offers what it says it can save now.
    const saves: BytesSaves | null =
      s && editsBytes(s) ? (s.element as BytesEditorElement).getSaves() : null;
    this.saveButton.hidden = !editing || saves?.over === false;
    this.saveButton.disabled = !editing || this.saving !== null || !(s?.dirty || s?.banner);
    this.copyButton.hidden = !this.options.copies || saves === null || saves.copy === null;
    this.copyButton.disabled = this.saving !== null;

    const banner = s?.banner ?? null;
    this.banner.hidden = banner === null;
    this.bannerText.textContent = banner ? words.banner[banner.kind] : '';
    this.reloadButton.hidden = banner?.kind !== 'changed';
    this.reloadButton.disabled = this.saving !== null;
    this.error.hidden = !s?.saveError;
    this.error.textContent = s?.saveError ?? '';
    const holder = s && s.view === 'preview' ? this.lockedBy(s.path) : null;
    this.locked.hidden = holder === null;
    this.locked.textContent = holder === null ? '' : words.apps.lockedLine(holder);
    // The whitespace control and its line, over a Changes view that has two sides.
    this.diffBar.hidden = !(s?.view === 'diff' && s.element);
    this.diffNote.textContent = s?.note ?? '';

    this.options.onState?.(this.current);
  }
}

/** What a view's element is given: the editor entry's own `needs` in Edit, the descriptor's otherwise. */
function needsIn(format: FormatDescriptor, view: View): 'text' | 'url' {
  return needsOf(format, view === 'edit' ? 'editor' : 'preview');
}

/** The session is an editor of the file's bytes: an editor given a URL. */
function editsBytes(s: Session): boolean {
  return (
    s.view === 'edit' &&
    s.element !== null &&
    s.format !== null &&
    needsIn(s.format, 'edit') === 'url'
  );
}

/** An editor's refusal, in its own words where it gave some. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** A name's ending as it is written, with its dot (`photo.JPG` → `.JPG`), or `''`. */
function endingOf(path: string): string {
  const name = fileNameOf(path);
  const dot = name.lastIndexOf('.');
  return dot === -1 ? '' : name.slice(dot);
}

/**
 * A free path for a copy beside `path` whose ending is `ending`: `photo copy.jpg`,
 * then `photo copy 2.jpg`; where the copy's ending is not the file's,
 * `photo.png` first. Free in the listing the page holds: the server still
 * refuses a path taken since.
 */
export function freeCopyName(listing: ListingIndex, path: string, ending: string): string {
  const folder = path.slice(0, path.lastIndexOf('/') + 1);
  const own = endingOf(path);
  const stem = fileNameOf(path).slice(0, fileNameOf(path).length - own.length);
  const named = (suffix: string) => `${folder}${stem}${suffix}${ending}`;
  const free = (candidate: string) => pathProblem(listing, candidate) === null;
  if (own.toLowerCase() !== ending.toLowerCase() && free(named(''))) return named('');
  if (free(named(' copy'))) return named(' copy');
  for (let n = 2; ; n += 1) {
    if (free(named(` copy ${n}`))) return named(` copy ${n}`);
  }
}

/** Why a copy's path is refused for its ending: the copy is a file of `ending`, in any case. */
function endingProblem(path: string, ending: string): string | null {
  return extensionOf(path) === ending.toLowerCase() ? null : words.bytes.copyEnding(ending);
}

/** What the Changes view says when the last commit's side cannot be read. */
function diffMessage(refusal: { code: string; message: string }): string {
  switch (refusal.code) {
    case 'HOST_FILE_NOT_FOUND':
      return words.diff.notInHead;
    case 'HOST_NOT_TEXT':
      return words.diff.HOST_NOT_TEXT;
    case 'HOST_FILE_TOO_LARGE':
      return words.diff.HOST_FILE_TOO_LARGE;
    default:
      return words.diff.failed(refusal.message);
  }
}
