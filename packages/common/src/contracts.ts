// The structural contracts a host drives a surface through. A format's elements
// implement these; the host types its element handles with them and never
// depends on a concrete class. They were pinned in Context Manager's
// `src/client/types/components.d.ts` (ADR-0009) and now live with the formats.

/**
 * What every surface element can say about itself: whether it is ready.
 *
 * Ready has *settled* semantics: the element is hydrated (its lazy engine, if
 * any, loaded and its view built) and the most recent content it was given has
 * reached its DOM. A later `setContent` (or `setSource`, `setContents`) starts a
 * new cycle, so `await el.whenReady()` right after a set resolves once that set
 * is visible. Synchronous elements resolve as soon as they are connected and
 * rendered. The state is reflected as a boolean `ready` attribute (present when
 * settled, absent while pending, so `tag[ready]` selects settled elements) and
 * announced by a non-bubbling `ready` event each time the element settles.
 * Disconnecting makes the element pending again until it is reconnected and
 * rendered. An element that waits on a person (a password to open a file) is
 * settled while it waits, and the person's answer starts a new cycle. A host
 * must never wait for readiness before its first `setContent`: content set
 * early is buffered and shows as soon as the element can.
 */
export interface ReadyElement extends HTMLElement {
  whenReady(): Promise<void>;
}

/**
 * A read-only preview element: it takes string content and renders it. This is
 * the subset the host drives when it only needs to display content, not edit it.
 */
export interface PreviewElement extends ReadyElement {
  setContent(content: string): void;
}

/**
 * A preview-only element for media the host gives a URL to, not text. It is a
 * role, as `PreviewElement` is: `<image-preview>` answers to it, and so does any
 * format whose descriptor `needs: 'url'`. Each such format keeps its own element
 * and exports its own type extending this one (`VideoPreviewElement`), which adds
 * whatever is that format's alone once a host asks for it. `name` is what the
 * source is called, the file's name as a host gives it: an image's alternative
 * text, a player's label.
 */
export interface UrlPreviewElement extends ReadyElement {
  setSource(src: string, name?: string): void;
}

/**
 * `<image-preview>`'s contract: `UrlPreviewElement` under the name it had while
 * image was its only member, kept so image and its importers change nothing.
 */
export type ImagePreviewElement = UrlPreviewElement;

export type EditorKeymapMode = 'normal' | 'vim';

export type EditorKeymapModeStatus = 'applied' | 'unsupported';

export interface EditorKeymapModeResult {
  requestedMode: EditorKeymapMode;
  activeMode: EditorKeymapMode;
  status: EditorKeymapModeStatus;
  reason?: string;
}

/**
 * An editor element, so a host page can drive any editor interchangeably. Editors
 * expose string content in and out and emit a `content-change` CustomEvent
 * (detail: `{ content: string }`) on every user edit, and never for `setContent`;
 * the host listens through the inherited `addEventListener`. A `readonly="true"`
 * attribute disables editing. Keymap-mode methods are optional: an editor that
 * does not support a requested mode can omit them or return an explicit
 * unsupported result. The editor contract extends the preview one: an editor can
 * do everything a preview can, plus read back and focus.
 */
export interface EditorElement extends PreviewElement {
  getContent(): string;
  focus(): void;
  getSupportedKeymapModes?(): readonly EditorKeymapMode[];
  getKeymapMode?(): EditorKeymapMode;
  setKeymapMode?(mode: EditorKeymapMode): EditorKeymapModeResult | Promise<EditorKeymapModeResult>;
}

/** What an editor of bytes can save of the source it holds now. */
export interface BytesSaves {
  /** Its bytes may replace the file it was given. */
  over: boolean;
  /**
   * The ending, with its dot, of the file a copy would be (`.png`), or `null`
   * when it can make none. Where `over` is true it is the file's own ending.
   */
  copy: string | null;
}

/** The detail of a bytes editor's `dirty-change` event. */
export interface DirtyChangeDetail {
  dirty: boolean;
}

/**
 * An editor of a file's bytes: the editor of a format that is given a URL. It
 * reads its source by the URL a preview is given (`setSource(url, name)`), and
 * the host saves what it answers. The version the file is saved against is the
 * host's to keep; the element never sees it.
 *
 * - A new source drops the edits and the editor's own history, and is never an
 *   edit. The empty source lets the file go, as for a preview.
 * - It reads its address once for each source it is given, and `getBytes`
 *   answers from what it read: it never asks for that address again while it
 *   holds the source. A host may leave it on an address whose file has since
 *   been renamed, changed or saved over (the address may then answer another
 *   file, or none), and only a new source is a new read.
 * - `dirty-change`, a non-bubbling `CustomEvent<DirtyChangeDetail>`, is sent when
 *   what the editor holds stops or starts being its clean state: what it was
 *   last given, or what `markSaved` last said the file holds. On an edit, on its
 *   own undo back to that state, on `markSaved`, and on a new source after edits.
 *   Never twice running with the same value. The host cannot compare two
 *   pictures cheaply, so the element says.
 * - `saves-change`, a non-bubbling `CustomEvent<BytesSaves>`, is sent when
 *   `getSaves()` would answer otherwise than it last did: once the source has
 *   loaded and the editor knows what the file is, and on an edit that changes it.
 * - `edit` counts every change to what the editor holds, its own undo among
 *   them, and only grows while one source is held, so a count names one state of
 *   what it holds. A save takes time, and an edit or an undo may land while it
 *   does: `markSaved(edit)` says the file now holds the state `getBytes('over')`
 *   answered with that count, whatever has been done since. So the editor keeps
 *   the state it answered for each count `getBytes('over')` gave, until a new
 *   source. It may keep the latest few alone, since a host waits for one save
 *   before the next; a count it let go changes nothing, and leaves it unsaved.
 * - `readonly="true"` disables editing, as for text; `getBytes` still answers.
 *
 * A saved file is not a step to undo: the editor keeps its own history while the
 * file is open, across saves.
 */
export interface BytesEditorElement extends UrlPreviewElement {
  /** What can be saved now. `{ over: false, copy: null }` until the source has loaded. */
  getSaves(): BytesSaves;
  /**
   * The file as it would be saved now, to replace the file (`over`) or to be a
   * new file beside it (`copy`), and how many edits that includes. Rejects, with
   * an `Error` whose message a host may show, for a save `getSaves()` does not
   * offer or one it cannot make (an encoder that answered nothing, a picture too
   * large to work on), and changes nothing when it does.
   */
  getBytes(as: 'over' | 'copy'): Promise<{ bytes: Blob; edit: number }>;
  /**
   * The host saved over the file what `getBytes('over')` answered with `edit`, so
   * the file now holds that state. The editor makes it its clean state, whatever
   * has been edited or undone since, and says by `dirty-change` whether what it
   * holds now differs from it: an edit made while the save was on its way stays
   * unsaved, and so does an undo back to what it was given (the file holds the
   * edit); an undo back to the saved state later is clean. A count it never
   * answered from `getBytes('over')` for the source it holds now (one from before
   * a new source, one answered for a copy alone, a number it never gave) changes
   * nothing. Not for a copy: a copy is another file.
   */
  markSaved(edit: number): void;
  focus(): void;
}

/** Which view a text surface shows: its rendered (rich) view or its source as text. */
export type SurfaceView = 'rich' | 'raw';

/** Why a surface changed view: its own switch, an automatic fallback, or the host's `view` attribute. */
export type ViewChangeReason = 'user' | 'fallback' | 'host';

/** The detail of a `view-change` event. */
export interface ViewChangeDetail {
  view: SurfaceView;
  reason: ViewChangeReason;
}

/*
 * The raw view capability (optional, like the keymap-mode methods). A preview or
 * editor over a text format that supports it observes a `view` attribute
 * (`"rich"` or `"raw"`; absent or anything else means rich), reflects its current
 * view to that attribute, and dispatches a non-bubbling `view-change`
 * `CustomEvent<ViewChangeDetail>` each time the view changes. There is no `view`
 * property: the attribute is the API. The rules (switching never changes the
 * text, a failed switch back stays raw with the current errors, content the rich
 * view cannot show opens raw, `readonly` never changes the view) are in the
 * README's "Raw view" section and proved by `describeRawViewContract`.
 */

/**
 * A read-only side-by-side diff element (`<code-diff>`): it takes two strings
 * (left = base, right = current) and renders a highlighted diff.
 */
export interface DiffElement extends ReadyElement {
  setContents(contents: { left: string; right: string }): void;
}
