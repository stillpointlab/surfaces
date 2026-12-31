/// <reference lib="dom" />
/**
 * `<spl-songs-create>`: the songs app's own fields for creating a new space
 * (title, lead-sheet PDF folder, and optional starter library pack checkboxes
 * matching `planSongsCreate` — all 5 packs checked by default).
 *
 * The host lays it out in its create dialog under the host's folder field and
 * answers its one op, `create`, by creating the songs space in that folder.
 */
import { createReadyGate, fail, ok, requestOp } from '@stillpointlab/common-format/app';
import { defineElement } from '@stillpointlab/common-format/elements';
import { html, render } from '@stillpointlab/common-format/html';

import {
  checkSongsCreate,
  DEFAULT_SONGS_STARTER_PACKS,
  SONGS_DEFAULT_PDF_DIR,
  SONGS_TITLE_MAX_LENGTH,
} from '../createRules.js';
import { SONGS_PATH_MAX_LENGTH } from '../paths.js';

import { createStyles } from './create.styles';

import type { SongsCreateField, SongsCreateFields, SongsStarterPacks } from '../createRules.js';
import type { AppElement, Failure, Result } from '@stillpointlab/common-format/app';

/** What the form starts with. `{}` uses all defaults (empty title, `pdfs`, all 5 packs checked). */
export interface SongsCreateState {
  title?: string;
  pdfDir?: string;
  starterPacks?: SongsStarterPacks;
}

/** The form's op: create a songs space with these fields in the host's folder. */
export type SongsCreateOps = {
  create: { op: { input: SongsCreateFields }; reply: object };
};

/** Raised (bubbling) when the form's fields go from valid to invalid or back. */
export const CREATE_VALIDITY_EVENT = 'create-validity';

type PackKey = keyof Required<SongsStarterPacks>;

interface PackSpec {
  key: PackKey;
  group: 'chords' | 'noteSets';
  name: string;
  count: number;
  unit: string;
  description: string;
}

const STARTER_PACK_SPECS: readonly PackSpec[] = [
  {
    key: 'triads',
    group: 'chords',
    name: 'Basic Triads',
    count: 12,
    unit: 'voicings',
    description:
      '3-string close-voiced movable major, minor & dim triads across string sets 1–2–3 through 4–5–6.',
  },
  {
    key: 'caged',
    group: 'chords',
    name: 'CAGED Shapes',
    count: 10,
    unit: 'voicings',
    description:
      'Movable C, A, G, E, D major, minor & dominant 7 chord forms anchored at the lowest fretted note.',
  },
  {
    key: 'cowboy',
    group: 'chords',
    name: 'Cowboy Chords',
    count: 13,
    unit: 'voicings',
    description:
      'Open-position fixed grips (C, A, G, E, D, Am, Em, Dm, E7, A7, D7, G7, C7) with open strings.',
  },
  {
    key: 'hiddenUpper',
    group: 'chords',
    name: 'Hidden Dim7 / Upper Structures',
    count: 5,
    unit: 'voicings',
    description:
      'Barry Harris hidden dim7 over 7♭9, upper-structure triads over m7 / m7♭5, and Ted Greene ghost-melody shapes.',
  },
  {
    key: 'noteSets',
    group: 'noteSets',
    name: '3–8 Note Scales & Arpeggios',
    count: 23,
    unit: 'note sets',
    description:
      '3-note triads, 4-note 7th/dim7 arpeggios, pentatonics, blues, diatonic modes, harmonic/melodic minor, and Barry Harris 6th-dim scales.',
  },
];

export class SongsCreate extends HTMLElement implements AppElement<SongsCreateState> {
  private state: SongsCreateState | undefined = undefined;
  private readonly ready = createReadyGate(this);
  private valid: boolean | null = null;
  private pending: Promise<Result> | null = null;

  whenReady(): Promise<void> {
    return this.ready.whenReady();
  }

  /** Start the form over with these initial values. */
  setState(state: SongsCreateState): void {
    this.state = state;
    this.paint();
  }

  connectedCallback(): void {
    this.addEventListener('click', this.handleClick);
    this.addEventListener('input', this.handleEdit);
    this.addEventListener('change', this.handleEdit);
    this.addEventListener('keydown', this.handleKeydown);
    this.paint();
  }

  disconnectedCallback(): void {
    this.removeEventListener('click', this.handleClick);
    this.removeEventListener('input', this.handleEdit);
    this.removeEventListener('change', this.handleEdit);
    this.removeEventListener('keydown', this.handleKeydown);
    this.ready.begin();
  }

  /** Focus the first field. */
  override focus(): void {
    this.find('#create-songs-title')?.focus();
  }

  /** The form fields as `SongsCreateFields`, or the first validation problem. */
  value(): Result<{ input: SongsCreateFields }> {
    const titleEl = this.find<HTMLInputElement>('#create-songs-title');
    const pdfDirEl = this.find<HTMLInputElement>('#create-songs-pdf-dir');
    if (!titleEl || !pdfDirEl) {
      return fail('SONGS_CREATE_NOT_READY', 'The form has not rendered yet.');
    }

    const title = titleEl.value.trim();
    const rawPdfDir = pdfDirEl.value.trim();
    const pdfDir = rawPdfDir === '' ? SONGS_DEFAULT_PDF_DIR : rawPdfDir;
    const starterPacks = this.readStarterPacks();

    const input: SongsCreateFields = {
      ...(title !== '' ? { title } : {}),
      ...(pdfDir !== SONGS_DEFAULT_PDF_DIR ? { pdfDir } : {}),
      starterPacks,
    };

    const checked = checkSongsCreate({
      ...(title !== '' ? { title } : {}),
      pdfDir,
      starterPacks,
    });
    return checked.ok ? ok({ input }) : checked;
  }

  /** Show a refusal in the error line and mark the offending field if named. */
  showError(failure: Failure): void {
    this.clearError();
    const error = this.find('#create-songs-error');
    if (error) {
      error.textContent = failure.message;
      error.hidden = false;
    }
    const field = this.fieldOf(failure.details?.[0]);
    if (field) {
      field.setAttribute('aria-invalid', 'true');
      field.focus();
    }
  }

  /** Hide the error line and unmark invalid fields. */
  clearError(): void {
    const error = this.find('#create-songs-error');
    if (error) {
      error.hidden = true;
      error.textContent = '';
    }
    for (const marked of this.querySelectorAll('[aria-invalid]')) {
      marked.removeAttribute('aria-invalid');
    }
  }

  /** Validate and dispatch the `create` op to the host. */
  submit(): Promise<Result> {
    if (this.pending) return this.pending;
    const value = this.value();
    if (!value.ok) {
      this.showError(value);
      return Promise.resolve(value);
    }
    this.clearError();
    this.pending = requestOp<SongsCreateOps, 'create'>(this, {
      type: 'create',
      input: value.input,
    }).then((reply) => {
      this.pending = null;
      if (!reply.ok) this.showError(reply);
      return reply;
    });
    return this.pending;
  }

  private find<T extends HTMLElement = HTMLElement>(selector: string): T | null {
    return this.querySelector<T>(selector);
  }

  private readStarterPacks(): Required<SongsStarterPacks> {
    const packs: Required<SongsStarterPacks> = { ...DEFAULT_SONGS_STARTER_PACKS };
    for (const cb of this.querySelectorAll<HTMLInputElement>('input[data-pack]')) {
      const key = cb.dataset.pack as PackKey | undefined;
      if (key && key in packs) packs[key] = cb.checked;
    }
    return packs;
  }

  private paint(): void {
    if (!this.isConnected || this.state === undefined) return;
    const title = this.state.title ?? '';
    const pdfDir = this.state.pdfDir ?? SONGS_DEFAULT_PDF_DIR;
    const initialPacks: Required<SongsStarterPacks> = {
      triads: this.state.starterPacks?.triads ?? DEFAULT_SONGS_STARTER_PACKS.triads,
      caged: this.state.starterPacks?.caged ?? DEFAULT_SONGS_STARTER_PACKS.caged,
      cowboy: this.state.starterPacks?.cowboy ?? DEFAULT_SONGS_STARTER_PACKS.cowboy,
      hiddenUpper: this.state.starterPacks?.hiddenUpper ?? DEFAULT_SONGS_STARTER_PACKS.hiddenUpper,
      noteSets: this.state.starterPacks?.noteSets ?? DEFAULT_SONGS_STARTER_PACKS.noteSets,
    };

    const chordPacks = STARTER_PACK_SPECS.filter((p) => p.group === 'chords');
    const noteSetPacks = STARTER_PACK_SPECS.filter((p) => p.group === 'noteSets');

    const renderPackRow = (spec: PackSpec) => html`<label class="create-songs-pack-item">
      <input type="checkbox" data-pack="${spec.key}" ${initialPacks[spec.key] ? 'checked' : ''} />
      <span class="create-songs-pack-body">
        <span class="create-songs-pack-top">
          <span class="create-songs-pack-name">${spec.name}</span>
          <span class="create-songs-pack-count">${spec.count} ${spec.unit}</span>
        </span>
        <span class="create-songs-pack-desc">${spec.description}</span>
      </span>
    </label>`;

    render(
      this,
      html`<div class="create-songs-row-2col">
          <div class="form-field">
            <label class="form-label" for="create-songs-title">
              Title <span class="create-songs-optional">(optional)</span>
            </label>
            <input
              type="text"
              id="create-songs-title"
              class="form-input"
              maxlength="${SONGS_TITLE_MAX_LENGTH}"
              placeholder="Jazz Guitar Repertoire"
              autocomplete="off"
              value="${title}"
            />
            <p class="form-help">Shown in the app header; defaults to the folder name.</p>
          </div>
          <div class="form-field">
            <label class="form-label" for="create-songs-pdf-dir">Lead-sheet PDF folder</label>
            <input
              type="text"
              id="create-songs-pdf-dir"
              class="form-input create-songs-path-input"
              maxlength="${SONGS_PATH_MAX_LENGTH}"
              placeholder="${SONGS_DEFAULT_PDF_DIR}"
              spellcheck="false"
              autocomplete="off"
              autocapitalize="off"
              value="${pdfDir}"
            />
            <p class="form-help">
              Relative path inside this space (default: <code>${SONGS_DEFAULT_PDF_DIR}</code>).
            </p>
          </div>
        </div>
        <div class="form-field">
          <div class="create-songs-packs-header">
            <span class="form-label">Starter library</span>
            <div class="create-songs-packs-actions">
              <button type="button" class="create-songs-link-btn" data-preset="all">
                Select all
              </button>
              <span class="create-songs-link-sep" aria-hidden="true">·</span>
              <button type="button" class="create-songs-link-btn" data-preset="none">
                Start empty
              </button>
            </div>
          </div>
          <div class="create-songs-pack-list" role="group" aria-label="Starter library packs">
            <div class="create-songs-pack-group-sep">Chord Voicings (library/chords.yaml)</div>
            ${chordPacks.map(renderPackRow)}
            <div class="create-songs-pack-group-sep">
              Scales, Arpeggios &amp; Cells (library/note-sets.yaml)
            </div>
            ${noteSetPacks.map(renderPackRow)}
          </div>
          <p class="create-songs-summary" id="create-songs-summary"></p>
        </div>
        <p class="form-message error" id="create-songs-error" role="alert" hidden></p>`
    );

    const style = document.createElement('style');
    style.textContent = createStyles;
    this.prepend(style);
    this.pending = null;
    this.valid = null;
    this.refreshSummary();
    this.announceValidity();
    this.ready.settle();
  }

  private refreshSummary(): void {
    const summary = this.find('#create-songs-summary');
    if (!summary) return;
    const packs = this.readStarterPacks();
    const voicingCount = STARTER_PACK_SPECS.filter(
      (p) => p.group === 'chords' && packs[p.key]
    ).reduce((sum, p) => sum + p.count, 0);
    const noteSetCount = packs.noteSets ? 23 : 0;

    render(
      summary,
      html`Seeds
        <strong>${voicingCount} ${voicingCount === 1 ? 'voicing' : 'voicings'}</strong> in
        <code>library/chords.yaml</code> and
        <strong>${noteSetCount} note sets</strong> in
        <code>library/note-sets.yaml</code>, plus <code>songs.yaml</code>,
        <code>library/licks.yaml</code>, and <code>log/sessions.jsonl</code>.`
    );
  }

  private announceValidity(): void {
    const valid = this.value().ok;
    if (valid === this.valid) return;
    this.valid = valid;
    this.dispatchEvent(
      new CustomEvent(CREATE_VALIDITY_EVENT, { detail: { valid }, bubbles: true, composed: true })
    );
  }

  private fieldOf(where: unknown): HTMLElement | null {
    if (typeof where !== 'object' || where === null || !('field' in where)) return null;
    const { field } = where as SongsCreateField;
    if (field === 'title') return this.find('#create-songs-title');
    if (field === 'pdfDir') return this.find('#create-songs-pdf-dir');
    return null;
  }

  private readonly handleClick = (event: Event): void => {
    const btn = (event.target as Element).closest<HTMLButtonElement>('[data-preset]');
    if (!btn) return;
    const on = btn.dataset.preset === 'all';
    for (const cb of this.querySelectorAll<HTMLInputElement>('input[data-pack]')) {
      cb.checked = on;
    }
    this.refreshSummary();
    this.announceValidity();
  };

  private readonly handleEdit = (): void => {
    this.clearError();
    this.refreshSummary();
    this.announceValidity();
  };

  private readonly handleKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return;
    if (event.target.type === 'checkbox') return;
    event.preventDefault();
    void this.submit();
  };
}

defineElement('spl-songs-create', SongsCreate);
