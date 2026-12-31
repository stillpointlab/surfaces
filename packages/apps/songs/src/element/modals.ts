/// <reference lib="dom" />
/**
 * `<modal-dialog>` controllers for `@stillpointlab/songs-app`:
 * - `+ Song` (metadata, PDF file + page, bar chart sections, optional lyrics)
 * - `+ Chord` (interactive click-to-place vertical fretboard with Root / Tone / Ghost brush)
 * - `+ Scale / Arp` (12-interval chip picker + root offset)
 * - `+ Lick` (progression, key, zone, tags, ASCII tab)
 * - `Slot Picker` (assign voicing, arpeggio, or scale to a song chord slot)
 */
import '@stillpointlab/modal-dialog-component';
import { html, render } from '@stillpointlab/common-format/html';

import { slugifySongsName } from '../paths.js';
import { CHORD_QUALITIES } from '../theory/chords.js';
import { INTERVAL_LABELS } from '../theory/pitch.js';

import { renderInteractiveFretboardSvg } from './svg.js';

import type {
  CanonicalChordQuality,
  ConcreteVoicingNote,
  GuitarStringNumber,
  LibraryLick,
  LibraryNoteSet,
  LibraryVoicing,
  MovableVoicingNote,
  NoteSetKind,
  SongFile,
  SongSlotOverride,
  SongStage,
  SongTimeSignature,
  SongsVoicingCategory,
  VoicingNoteRole,
} from '../types.js';
import type { InteractiveFretNote } from './svg.js';
import type { Result } from '@stillpointlab/common-format/app';
import type { ModalDialog } from '@stillpointlab/modal-dialog-component';

const QUALITY_KEYS = Object.keys(CHORD_QUALITIES) as CanonicalChordQuality[];
const ROOT_KEYS = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
  'Cm',
  'Dm',
  'Em',
  'Fm',
  'Gm',
  'Am',
  'Bm',
] as const;

function parseSectionsInput(raw: string): Record<string, string> {
  const sections: Record<string, string> = {};
  let current = 'A';
  const buckets = new Map<string, string[]>();
  for (const rawLine of raw.split(/\r\n|\r|\n/)) {
    const trimmed = rawLine.trim();
    if (trimmed === '') continue;
    const header = /^\[([A-Za-z0-9_-]+)\]$/.exec(trimmed) ?? /^([A-Za-z0-9_-]+):\s*$/.exec(trimmed);
    if (header) {
      current = header[1]!;
      continue;
    }
    const list = buckets.get(current) ?? [];
    list.push(trimmed);
    buckets.set(current, list);
  }
  for (const [name, lines] of buckets.entries()) {
    sections[name] = lines.join('\n');
  }
  return sections;
}

function wireModalLifecycle(
  host: HTMLElement,
  title: string,
  onBody: (dialog: ModalDialog, signal: AbortSignal) => void
): ModalDialog {
  const dialog = document.createElement('modal-dialog') as ModalDialog;
  dialog.title = title;
  host.append(dialog);
  const ac = new AbortController();
  onBody(dialog, ac.signal);
  dialog.addEventListener(
    'modal-closed',
    () => {
      ac.abort();
      dialog.remove();
    },
    { once: true }
  );
  dialog.open();
  return dialog;
}

/** Open the `+ Song` creation modal. */
export function openCreateSongModal(
  host: HTMLElement,
  options: {
    pdfFiles: readonly string[];
    onSubmit: (song: SongFile) => Promise<Result<object>>;
  }
): ModalDialog {
  return wireModalLifecycle(host, 'Add song', (dialog, signal) => {
    render(
      dialog,
      html`<div slot="body" class="songs-modal-body">
          <div class="songs-modal-grid2">
            <div class="form-field">
              <label class="form-label" for="songs-add-title">Title</label>
              <input id="songs-add-title" class="form-input" type="text" placeholder="Autumn Leaves" data-autofocus />
            </div>
            <div class="form-field">
              <label class="form-label" for="songs-add-artist">Artist / Composer</label>
              <input id="songs-add-artist" class="form-input" type="text" placeholder="Joseph Kosma" />
            </div>
          </div>
          <div class="songs-modal-grid2">
            <div class="form-field">
              <label class="form-label" for="songs-add-sheet-key">Sheet Key</label>
              <select id="songs-add-sheet-key" class="form-input">
                ${ROOT_KEYS.map((k) => html`<option value="${k}" ${k === 'C' ? 'selected' : ''}>${k}</option>`)}
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="songs-add-my-key">My Key</label>
              <select id="songs-add-my-key" class="form-input">
                ${ROOT_KEYS.map((k) => html`<option value="${k}" ${k === 'C' ? 'selected' : ''}>${k}</option>`)}
              </select>
            </div>
          </div>
          <div class="songs-modal-grid2">
            <div class="form-field">
              <label class="form-label" for="songs-add-bpm">BPM</label>
              <input id="songs-add-bpm" class="form-input" type="number" min="30" max="320" value="120" />
            </div>
            <div class="form-field">
              <label class="form-label" for="songs-add-rhythm">Rhythm / Feel</label>
              <input id="songs-add-rhythm" class="form-input" type="text" value="Medium Swing" />
            </div>
          </div>
          <div class="songs-modal-grid2">
            <div class="form-field">
              <label class="form-label" for="songs-add-stage">Stage</label>
              <select id="songs-add-stage" class="form-input">
                <option value="picked">Picked</option>
                <option value="in_progress" selected>In Progress</option>
                <option value="memorized">Memorized</option>
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="songs-add-timesig">Time Signature</label>
              <select id="songs-add-timesig" class="form-input">
                <option value="4/4" selected>4/4</option>
                <option value="3/4">3/4</option>
              </select>
            </div>
          </div>
          <div class="songs-modal-grid2">
            <div class="form-field">
              <label class="form-label" for="songs-add-pdf-file">Lead-sheet PDF (optional)</label>
              <select id="songs-add-pdf-file" class="form-input">
                <option value="">None</option>
                ${options.pdfFiles.map((file) => html`<option value="${file}">${file}</option>`)}
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="songs-add-pdf-page">PDF Page #</label>
              <input id="songs-add-pdf-page" class="form-input" type="number" min="1" value="1" />
            </div>
          </div>
          <div class="form-field">
            <label class="form-label" for="songs-add-chart">Chord Chart (pipe-delimited bars)</label>
            <textarea id="songs-add-chart" class="songs-textarea" rows="5">[A]
| Dm7 | G7 | Cmaj7 | % |</textarea>
            <p class="form-help">Prefix sections with <code>[A]</code>, <code>[B]</code>, etc. Use <code>%</code> for bar repeats.</p>
          </div>
          <div class="form-field">
            <label class="form-label" for="songs-add-lyrics">Lyrics (optional, pipe-aligned per bar)</label>
            <textarea id="songs-add-lyrics" class="songs-textarea" rows="3" placeholder="[A]&#10;The falling | leaves drift by the | window | ... |"></textarea>
          </div>
          <p class="form-message" data-modal-error role="alert" hidden></p>
        </div>
        <div slot="footer" class="confirm-actions">
          <button type="button" class="button" data-modal-cancel>Cancel</button>
          <button type="button" class="button button-primary" data-modal-submit>Add Song</button>
        </div>`
    );

    const errEl = dialog.querySelector<HTMLElement>('[data-modal-error]')!;
    const submitBtn = dialog.querySelector<HTMLButtonElement>('[data-modal-submit]')!;

    dialog.addEventListener(
      'click',
      async (event) => {
        const target = event.target as Element;
        if (target.closest('[data-modal-cancel]')) {
          dialog.close();
          return;
        }
        if (!target.closest('[data-modal-submit]')) return;

        const title = dialog.querySelector<HTMLInputElement>('#songs-add-title')!.value.trim();
        const artist = dialog.querySelector<HTMLInputElement>('#songs-add-artist')!.value.trim();
        const sheetKey = dialog.querySelector<HTMLSelectElement>('#songs-add-sheet-key')!.value;
        const myKey = dialog.querySelector<HTMLSelectElement>('#songs-add-my-key')!.value;
        const bpm = Number(dialog.querySelector<HTMLInputElement>('#songs-add-bpm')!.value) || 120;
        const rhythm =
          dialog.querySelector<HTMLInputElement>('#songs-add-rhythm')!.value.trim() || 'Swing';
        const stage = dialog.querySelector<HTMLSelectElement>('#songs-add-stage')!
          .value as SongStage;
        const timeSignature = dialog.querySelector<HTMLSelectElement>('#songs-add-timesig')!
          .value as SongTimeSignature;
        const pdfFile = dialog.querySelector<HTMLSelectElement>('#songs-add-pdf-file')!.value;
        const pdfPage = Math.max(
          1,
          Number(dialog.querySelector<HTMLInputElement>('#songs-add-pdf-page')!.value) || 1
        );
        const chartRaw = dialog.querySelector<HTMLTextAreaElement>('#songs-add-chart')!.value;
        const lyricsRaw = dialog
          .querySelector<HTMLTextAreaElement>('#songs-add-lyrics')!
          .value.trim();

        const sections = parseSectionsInput(chartRaw);
        if (!title) {
          errEl.textContent = 'Song title is required.';
          errEl.hidden = false;
          return;
        }
        if (Object.keys(sections).length === 0) {
          errEl.textContent = 'Enter at least one section with pipe-delimited bars.';
          errEl.hidden = false;
          return;
        }

        const lyrics = lyricsRaw ? parseSectionsInput(lyricsRaw) : undefined;
        const song: SongFile = {
          title,
          artist: artist || 'Traditional',
          sheet_key: sheetKey,
          my_key: myKey,
          bpm,
          rhythm,
          stage,
          time_signature: timeSignature,
          sections,
          ...(lyrics && Object.keys(lyrics).length > 0 ? { lyrics } : {}),
          ...(pdfFile ? { pdf: { file: pdfFile, page: pdfPage } } : {}),
        };

        errEl.hidden = true;
        submitBtn.disabled = true;
        const res = await options.onSubmit(song);
        submitBtn.disabled = false;
        if (!res.ok) {
          errEl.textContent = res.message;
          errEl.hidden = false;
          return;
        }
        dialog.close();
      },
      { signal }
    );
  });
}

/** Open the `+ Chord` creation modal with interactive click-to-place fretboard. */
export function openCreateChordModal(
  host: HTMLElement,
  options: {
    categories: readonly SongsVoicingCategory[];
    onSubmit: (voicing: LibraryVoicing) => Promise<Result<object>>;
  }
): ModalDialog {
  return wireModalLifecycle(host, 'Add chord voicing', (dialog, signal) => {
    let movable = true;
    let baseFret = 1;
    let brush: VoicingNoteRole = 'root';
    let notes: InteractiveFretNote[] = [];

    const renderBoard = (): void => {
      const container = dialog.querySelector<HTMLElement>('[data-chord-board]');
      if (!container) return;
      render(
        container,
        renderInteractiveFretboardSvg({
          baseFret,
          movable,
          notes,
        })
      );
      const countEl = dialog.querySelector<HTMLElement>('[data-chord-note-count]');
      if (countEl)
        countEl.textContent = `${notes.length} note${notes.length === 1 ? '' : 's'} placed`;
      const baseRow = dialog.querySelector<HTMLElement>('[data-concrete-fields]');
      if (baseRow) baseRow.hidden = movable;
      for (const btn of dialog.querySelectorAll<HTMLButtonElement>('[data-brush]')) {
        btn.dataset.active = String(btn.dataset.brush === brush);
      }
    };

    render(
      dialog,
      html`<div slot="body" class="songs-modal-body">
          <div class="songs-modal-grid2">
            <div class="form-field">
              <label class="form-label" for="songs-chord-name">Voicing Name</label>
              <input id="songs-chord-name" class="form-input" type="text" placeholder="Drop-2 Maj7 (Str 1–4)" data-autofocus />
            </div>
            <div class="form-field">
              <label class="form-label" for="songs-chord-quality">Quality</label>
              <select id="songs-chord-quality" class="form-input">
                ${QUALITY_KEYS.map((q) => html`<option value="${q}" ${q === 'maj7' ? 'selected' : ''}>${q}</option>`)}
              </select>
            </div>
          </div>
          <div class="songs-modal-grid2">
            <div class="form-field">
              <label class="form-label" for="songs-chord-category">Category</label>
              <select id="songs-chord-category" class="form-input">
                ${options.categories.map((c) => html`<option value="${c.id}">${c.label}</option>`)}
              </select>
            </div>
            <div class="form-field">
              <label class="form-label">Movable shape</label>
              <label class="songs-control-group">
                <input id="songs-chord-movable" type="checkbox" checked />
                <span>Movable (offsets from lowest fretted note)</span>
              </label>
            </div>
          </div>
          <div class="songs-modal-grid2" data-concrete-fields hidden>
            <div class="form-field">
              <label class="form-label" for="songs-chord-key-root">Fixed Key Root</label>
              <select id="songs-chord-key-root" class="form-input">
                ${ROOT_KEYS.slice(0, 12).map((k) => html`<option value="${k}">${k}</option>`)}
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="songs-chord-base-fret">Start Fret</label>
              <input id="songs-chord-base-fret" class="form-input" type="number" min="1" max="18" value="1" />
            </div>
          </div>
          <div class="songs-chord-editor-layout">
            <div data-chord-board></div>
            <div class="form-field">
              <span class="form-label">Brush</span>
              <div class="songs-seg">
                <button type="button" class="songs-btn" data-brush="root" data-active="true">Root</button>
                <button type="button" class="songs-btn" data-brush="tone">Chord Tone</button>
                <button type="button" class="songs-btn" data-brush="optional">Ghost</button>
              </div>
              <p class="form-help">Click fretboard intersections to place or remove notes. Ghost draws a dashed Ted Greene optional melody dot.</p>
              <div class="songs-control-group">
                <span class="songs-muted" data-chord-note-count>0 notes placed</span>
                <button type="button" class="songs-btn" data-clear-notes>Clear</button>
              </div>
            </div>
          </div>
          <p class="form-message" data-modal-error role="alert" hidden></p>
        </div>
        <div slot="footer" class="confirm-actions">
          <button type="button" class="button" data-modal-cancel>Cancel</button>
          <button type="button" class="button button-primary" data-modal-submit>Save Voicing</button>
        </div>`
    );

    renderBoard();

    const errEl = dialog.querySelector<HTMLElement>('[data-modal-error]')!;
    const submitBtn = dialog.querySelector<HTMLButtonElement>('[data-modal-submit]')!;

    dialog.addEventListener(
      'change',
      (event) => {
        const target = event.target as HTMLElement;
        if (target.id === 'songs-chord-movable') {
          movable = (target as HTMLInputElement).checked;
          notes = [];
          renderBoard();
        } else if (target.id === 'songs-chord-base-fret') {
          baseFret = Math.max(1, Math.min(18, Number((target as HTMLInputElement).value) || 1));
          renderBoard();
        }
      },
      { signal }
    );

    dialog.addEventListener(
      'click',
      async (event) => {
        const target = event.target as Element;
        if (target.closest('[data-modal-cancel]')) {
          dialog.close();
          return;
        }
        const brushBtn = target.closest<HTMLButtonElement>('[data-brush]');
        if (brushBtn) {
          brush = brushBtn.dataset.brush as VoicingNoteRole;
          renderBoard();
          return;
        }
        if (target.closest('[data-clear-notes]')) {
          notes = [];
          renderBoard();
          return;
        }
        const cell = target.closest<SVGElement>('[data-action="chord-editor-cell"]');
        if (cell) {
          const s = Number(cell.dataset.string) as GuitarStringNumber;
          const f = Number(cell.dataset.fret);
          const idx = notes.findIndex((n) => n.string === s && n.fret === f);
          if (idx >= 0) {
            if (notes[idx]!.role === brush) notes.splice(idx, 1);
            else notes[idx] = { string: s, fret: f, role: brush };
          } else {
            notes.push({ string: s, fret: f, role: brush });
          }
          renderBoard();
          return;
        }

        if (!target.closest('[data-modal-submit]')) return;
        const name = dialog.querySelector<HTMLInputElement>('#songs-chord-name')!.value.trim();
        const quality = dialog.querySelector<HTMLSelectElement>('#songs-chord-quality')!.value;
        const category =
          dialog.querySelector<HTMLSelectElement>('#songs-chord-category')!.value || 'triad';
        const keyRoot = dialog.querySelector<HTMLSelectElement>('#songs-chord-key-root')!.value;

        if (!name) {
          errEl.textContent = 'Voicing name is required.';
          errEl.hidden = false;
          return;
        }
        if (notes.length === 0) {
          errEl.textContent = 'Place at least one note on the fretboard.';
          errEl.hidden = false;
          return;
        }

        const id = `${slugifySongsName(name) || 'voicing'}-${Date.now().toString(36).slice(-4)}`;
        const rootNote = notes.find((n) => n.role === 'root');
        let voicing: LibraryVoicing;

        if (movable) {
          const minOffset = Math.min(...notes.map((n) => n.fret));
          const movableNotes: MovableVoicingNote[] = notes.map((n) => ({
            string: n.string,
            offset: n.fret - minOffset,
            role: n.role,
          }));
          voicing = {
            id,
            name,
            quality,
            categories: [category],
            movable: true,
            ...(rootNote ? { root_string: rootNote.string } : {}),
            notes: movableNotes,
          };
        } else {
          const concreteNotes: ConcreteVoicingNote[] = notes.map((n) => ({
            string: n.string,
            fret: n.fret,
            role: n.role,
          }));
          voicing = {
            id,
            name,
            quality,
            categories: [category],
            movable: false,
            key_root: keyRoot,
            ...(rootNote ? { root_string: rootNote.string } : {}),
            notes: concreteNotes,
          };
        }

        errEl.hidden = true;
        submitBtn.disabled = true;
        const res = await options.onSubmit(voicing);
        submitBtn.disabled = false;
        if (!res.ok) {
          errEl.textContent = res.message;
          errEl.hidden = false;
          return;
        }
        dialog.close();
      },
      { signal }
    );
  });
}

/** Open the `+ Scale / Arp` modal with 12-interval chip picker + root offset. */
export function openCreateNoteSetModal(
  host: HTMLElement,
  options: {
    onSubmit: (noteSet: LibraryNoteSet) => Promise<Result<object>>;
  }
): ModalDialog {
  return wireModalLifecycle(host, 'Add scale, arpeggio, or cell', (dialog, signal) => {
    const selected = new Set<number>([0, 4, 7]);

    const paintChips = (): void => {
      for (const btn of dialog.querySelectorAll<HTMLButtonElement>('[data-iv]')) {
        const iv = Number(btn.dataset.iv);
        btn.dataset.active = String(selected.has(iv));
      }
      const readout = dialog.querySelector<HTMLElement>('[data-iv-count]');
      if (readout) readout.textContent = `${selected.size} notes selected`;
    };

    render(
      dialog,
      html`<div slot="body" class="songs-modal-body">
          <div class="songs-modal-grid2">
            <div class="form-field">
              <label class="form-label" for="songs-ns-name">Name</label>
              <input id="songs-ns-name" class="form-input" type="text" placeholder="Lydian Dominant" data-autofocus />
            </div>
            <div class="form-field">
              <label class="form-label" for="songs-ns-kind">Kind</label>
              <select id="songs-ns-kind" class="form-input">
                <option value="scale" selected>Scale</option>
                <option value="arpeggio">Arpeggio</option>
                <option value="cell">Melodic Cell</option>
              </select>
            </div>
          </div>
          <div class="form-field">
            <span class="form-label">Intervals (<span data-iv-count>3 notes selected</span>)</span>
            <div class="songs-interval-chips">
              ${INTERVAL_LABELS.map(
                (label, iv) =>
                  html`<button type="button" class="songs-btn" data-iv="${iv}" data-active="${selected.has(iv)}">${label}</button>`
              )}
            </div>
          </div>
          <div class="songs-modal-grid2">
            <div class="form-field">
              <label class="form-label" for="songs-ns-offset">Root Offset (semitones 0–11)</label>
              <input id="songs-ns-offset" class="form-input" type="number" min="0" max="11" value="0" />
            </div>
            <div class="form-field">
              <label class="form-label" for="songs-ns-tags">Tags (comma-separated)</label>
              <input id="songs-ns-tags" class="form-input" type="text" placeholder="barry-harris, upper-structure" />
            </div>
          </div>
          <div class="form-field">
            <label class="form-label" for="songs-ns-notes">Notes (optional)</label>
            <input id="songs-ns-notes" class="form-input" type="text" placeholder="Use over dominant 7#11 chords" />
          </div>
          <p class="form-message" data-modal-error role="alert" hidden></p>
        </div>
        <div slot="footer" class="confirm-actions">
          <button type="button" class="button" data-modal-cancel>Cancel</button>
          <button type="button" class="button button-primary" data-modal-submit>Save Note Set</button>
        </div>`
    );

    const errEl = dialog.querySelector<HTMLElement>('[data-modal-error]')!;
    const submitBtn = dialog.querySelector<HTMLButtonElement>('[data-modal-submit]')!;

    dialog.addEventListener(
      'click',
      async (event) => {
        const target = event.target as Element;
        if (target.closest('[data-modal-cancel]')) {
          dialog.close();
          return;
        }
        const chip = target.closest<HTMLButtonElement>('[data-iv]');
        if (chip) {
          const iv = Number(chip.dataset.iv);
          if (selected.has(iv)) selected.delete(iv);
          else selected.add(iv);
          paintChips();
          return;
        }
        if (!target.closest('[data-modal-submit]')) return;

        const name = dialog.querySelector<HTMLInputElement>('#songs-ns-name')!.value.trim();
        const kind = dialog.querySelector<HTMLSelectElement>('#songs-ns-kind')!
          .value as NoteSetKind;
        const offset = Math.max(
          0,
          Math.min(
            11,
            Number(dialog.querySelector<HTMLInputElement>('#songs-ns-offset')!.value) || 0
          )
        );
        const tags = dialog
          .querySelector<HTMLInputElement>('#songs-ns-tags')!
          .value.split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        const notes = dialog.querySelector<HTMLInputElement>('#songs-ns-notes')!.value.trim();

        if (!name) {
          errEl.textContent = 'Name is required.';
          errEl.hidden = false;
          return;
        }
        if (selected.size === 0) {
          errEl.textContent = 'Pick at least one interval.';
          errEl.hidden = false;
          return;
        }

        const noteSet: LibraryNoteSet = {
          id: `${slugifySongsName(name) || 'noteset'}-${Date.now().toString(36).slice(-4)}`,
          name,
          kind,
          intervals: [...selected].sort((a, b) => a - b),
          ...(offset > 0 ? { root_offset: offset } : {}),
          ...(tags.length > 0 ? { tags } : {}),
          ...(notes ? { notes } : {}),
        };

        errEl.hidden = true;
        submitBtn.disabled = true;
        const res = await options.onSubmit(noteSet);
        submitBtn.disabled = false;
        if (!res.ok) {
          errEl.textContent = res.message;
          errEl.hidden = false;
          return;
        }
        dialog.close();
      },
      { signal }
    );
  });
}

/** Open the `+ Lick` creation modal. */
export function openCreateLickModal(
  host: HTMLElement,
  options: {
    onSubmit: (lick: LibraryLick) => Promise<Result<object>>;
  }
): ModalDialog {
  return wireModalLifecycle(host, 'Add turnaround / cadence lick', (dialog, signal) => {
    render(
      dialog,
      html`<div slot="body" class="songs-modal-body">
          <div class="songs-modal-grid2">
            <div class="form-field">
              <label class="form-label" for="songs-lick-name">Lick Name</label>
              <input id="songs-lick-name" class="form-input" type="text" placeholder="Barry Harris Minor ii–V Enclosure" data-autofocus />
            </div>
            <div class="form-field">
              <label class="form-label" for="songs-lick-key">Key</label>
              <select id="songs-lick-key" class="form-input">
                ${ROOT_KEYS.map((k) => html`<option value="${k}" ${k === 'C' ? 'selected' : ''}>${k}</option>`)}
              </select>
            </div>
          </div>
          <div class="songs-modal-grid2">
            <div class="form-field">
              <label class="form-label" for="songs-lick-prog">Progression</label>
              <input id="songs-lick-prog" class="form-input" type="text" placeholder="Dm7 -> G7 -> Cmaj7" />
            </div>
            <div class="form-field">
              <label class="form-label" for="songs-lick-zone">Fret Zone (optional)</label>
              <input id="songs-lick-zone" class="form-input" type="text" placeholder="4-7" />
            </div>
          </div>
          <div class="form-field">
            <label class="form-label" for="songs-lick-tags">Tags (comma-separated)</label>
            <input id="songs-lick-tags" class="form-input" type="text" placeholder="251, enclosure, bebop" />
          </div>
          <div class="form-field">
            <label class="form-label" for="songs-lick-ascii">ASCII Tab</label>
            <textarea id="songs-lick-ascii" class="songs-textarea" rows="6">e|------------------|
B|--5--6--8--6--5---|
G|----------------7-|
D|------------------|
A|------------------|
E|------------------|</textarea>
          </div>
          <p class="form-message" data-modal-error role="alert" hidden></p>
        </div>
        <div slot="footer" class="confirm-actions">
          <button type="button" class="button" data-modal-cancel>Cancel</button>
          <button type="button" class="button button-primary" data-modal-submit>Save Lick</button>
        </div>`
    );

    const errEl = dialog.querySelector<HTMLElement>('[data-modal-error]')!;
    const submitBtn = dialog.querySelector<HTMLButtonElement>('[data-modal-submit]')!;

    dialog.addEventListener(
      'click',
      async (event) => {
        const target = event.target as Element;
        if (target.closest('[data-modal-cancel]')) {
          dialog.close();
          return;
        }
        if (!target.closest('[data-modal-submit]')) return;

        const name = dialog.querySelector<HTMLInputElement>('#songs-lick-name')!.value.trim();
        const key = dialog.querySelector<HTMLSelectElement>('#songs-lick-key')!.value;
        const progression = dialog
          .querySelector<HTMLInputElement>('#songs-lick-prog')!
          .value.trim();
        const zone = dialog.querySelector<HTMLInputElement>('#songs-lick-zone')!.value.trim();
        const tags = dialog
          .querySelector<HTMLInputElement>('#songs-lick-tags')!
          .value.split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        const ascii = dialog.querySelector<HTMLTextAreaElement>('#songs-lick-ascii')!.value.trim();

        if (!name || !progression || !ascii) {
          errEl.textContent = 'Name, progression, and ASCII tab are required.';
          errEl.hidden = false;
          return;
        }

        const lick: LibraryLick = {
          id: `${slugifySongsName(name) || 'lick'}-${Date.now().toString(36).slice(-4)}`,
          name,
          progression,
          key,
          ...(zone ? { zone } : {}),
          ...(tags.length > 0 ? { tags } : {}),
          ascii,
        };

        errEl.hidden = true;
        submitBtn.disabled = true;
        const res = await options.onSubmit(lick);
        submitBtn.disabled = false;
        if (!res.ok) {
          errEl.textContent = res.message;
          errEl.hidden = false;
          return;
        }
        dialog.close();
      },
      { signal }
    );
  });
}

/** Open the Song Page Slot Picker modal for overriding voicing / arpeggio / scale on a chord slot. */
export function openSlotPickerModal(
  host: HTMLElement,
  options: {
    slotId: string;
    chordLabel: string;
    arrangementName: string;
    current?: SongSlotOverride;
    voicings: readonly LibraryVoicing[];
    noteSets: readonly LibraryNoteSet[];
    onSubmit: (override: SongSlotOverride | null) => Promise<Result<object>>;
  }
): ModalDialog {
  return wireModalLifecycle(
    host,
    `Slot ${options.slotId} — ${options.chordLabel}`,
    (dialog, signal) => {
      const arps = options.noteSets.filter((n) => n.kind === 'arpeggio' || n.kind === 'cell');
      const scales = options.noteSets.filter((n) => n.kind === 'scale');

      render(
        dialog,
        html`<div slot="body" class="songs-modal-body">
            <p class="form-help">
              Override the voicing, arpeggio, or scale for <strong>${options.chordLabel}</strong> in
              arrangement <strong>${options.arrangementName}</strong>.
            </p>
            <div class="form-field">
              <label class="form-label" for="songs-slot-voicing">Chord Voicing</label>
              <select id="songs-slot-voicing" class="form-input" data-autofocus>
                <option value="">Default (auto-solve in fret zone)</option>
                ${options.voicings.map(
                  (v) =>
                    html`<option value="${v.id}" ${options.current?.voicing === v.id ? 'selected' : ''}>${v.name} (${v.quality})</option>`
                )}
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="songs-slot-arp">Arpeggio / Cell Overlay</label>
              <select id="songs-slot-arp" class="form-input">
                <option value="">None</option>
                ${arps.map(
                  (n) =>
                    html`<option value="${n.id}" ${options.current?.arpeggio === n.id ? 'selected' : ''}>${n.name} (${n.intervals.length} notes)</option>`
                )}
              </select>
            </div>
            <div class="form-field">
              <label class="form-label" for="songs-slot-scale">Scale Overlay</label>
              <select id="songs-slot-scale" class="form-input">
                <option value="">None</option>
                ${scales.map(
                  (n) =>
                    html`<option value="${n.id}" ${options.current?.scale === n.id ? 'selected' : ''}>${n.name} (${n.intervals.length} notes)</option>`
                )}
              </select>
            </div>
            <p class="form-message" data-modal-error role="alert" hidden></p>
          </div>
          <div slot="footer" class="confirm-actions">
            <button type="button" class="button" data-modal-clear>Reset Slot</button>
            <button type="button" class="button" data-modal-cancel>Cancel</button>
            <button type="button" class="button button-primary" data-modal-submit>Save Slot</button>
          </div>`
      );

      const errEl = dialog.querySelector<HTMLElement>('[data-modal-error]')!;
      const submitBtn = dialog.querySelector<HTMLButtonElement>('[data-modal-submit]')!;

      const apply = async (override: SongSlotOverride | null): Promise<void> => {
        errEl.hidden = true;
        submitBtn.disabled = true;
        const res = await options.onSubmit(override);
        submitBtn.disabled = false;
        if (!res.ok) {
          errEl.textContent = res.message;
          errEl.hidden = false;
          return;
        }
        dialog.close();
      };

      dialog.addEventListener(
        'click',
        async (event) => {
          const target = event.target as Element;
          if (target.closest('[data-modal-cancel]')) {
            dialog.close();
            return;
          }
          if (target.closest('[data-modal-clear]')) {
            await apply(null);
            return;
          }
          if (!target.closest('[data-modal-submit]')) return;

          const voicing = dialog.querySelector<HTMLSelectElement>('#songs-slot-voicing')!.value;
          const arpeggio = dialog.querySelector<HTMLSelectElement>('#songs-slot-arp')!.value;
          const scale = dialog.querySelector<HTMLSelectElement>('#songs-slot-scale')!.value;

          const override: SongSlotOverride = {
            ...(voicing ? { voicing } : {}),
            ...(arpeggio ? { arpeggio } : {}),
            ...(scale ? { scale } : {}),
          };
          await apply(Object.keys(override).length > 0 ? override : null);
        },
        { signal }
      );
    }
  );
}
