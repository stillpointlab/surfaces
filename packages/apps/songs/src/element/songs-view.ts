/// <reference lib="dom" />
/**
 * `<spl-songs-view>`: main UI element for `@stillpointlab/songs-app` covering:
 * - Top bar with app icon, space title, dashed `+ Song`, `+ Chord`,
 *   `+ Scale / Arp`, `+ Lick` buttons, and check-in trigger when dirty
 * - Two-row tiered header (`Repertoire` | `Practice` | `Exercises` | `Library`)
 * - Repertoire unified spreadsheet with sortable columns and compact 9px
 *   stepped capability circles
 * - Song Page with 5 collapsible panels, Full-Pane takeover (Chord Chart, PDF,
 *   YouTube), live transposition, variations, independent Chords/Text zoom,
 *   inline bar-chart editing, Slot Picker modal, `<pdf-preview>` + page
 *   stepper, and single-click YouTube load-and-play facade
 * - Library browser (Chords, Scales/Arps, Licks) with all spec filters
 */
import '@stillpointlab/pdf-format/preview';
import '@stillpointlab/spl-icon-component';

import { createReadyGate, requestOp } from '@stillpointlab/common-format/app';
import { defineElement } from '@stillpointlab/common-format/elements';
import { html, render } from '@stillpointlab/common-format/html';

import { joinSongsPath } from '../paths.js';
import { resolveSongSections } from '../theory/chartParser.js';
import { CHORD_QUALITIES, functioningTriadIntervals } from '../theory/chords.js';
import {
  placeLibraryVoicing,
  projectNoteSetOnFretboard,
  resolveFretWindow,
  solveCloseTriadGrip,
} from '../theory/fretboard.js';
import { FLAT_NOTES, parseKey, prettyAccidentals, transposePc } from '../theory/pitch.js';

import {
  openCreateChordModal,
  openCreateLickModal,
  openCreateNoteSetModal,
  openCreateSongModal,
  openSlotPickerModal,
} from './modals.js';
import { songsStyles } from './songs.styles';
import { renderRhythmStaffSvg, renderVerticalFretboardSvg } from './svg.js';
import { CHECKIN_REQUEST_EVENT, NOTIFICATION_EVENT } from './types.js';
import { renderYouTubePlayer, safeExternalUrl } from './youtube.js';

import type { SongsElementOps } from '../core.js';
import type {
  CanonicalChordQuality,
  ChartSlotToken,
  FretZoneKey,
  FretboardPoint,
  GuitarStringNumber,
  LibraryNoteSet,
  LibraryVoicing,
  ResolvedChartBar,
  SharedSongsSongState,
  SharedSongsSongSummary,
  SharedSongsSpace,
  SongArrangement,
  SongReference,
  SongSlotOverride,
  SongsCapabilityGroup,
  SongsVoicingCategory,
} from '../types.js';
import type {
  SongsColorBasis,
  SongsDisplayMode,
  SongsFullPane,
  SongsLibrarySubTab,
  SongsLinks,
  SongsLyricsMode,
  SongsNavSection,
  SongsZoomLevel,
} from './types.js';
import type { AppElement } from '@stillpointlab/common-format/app';
import type { SafeHtml } from '@stillpointlab/common-format/html';
import type { PdfPreviewElement } from '@stillpointlab/pdf-format/preview';

export type SongsViewState =
  | { kind: 'space'; space: SharedSongsSpace; location?: string }
  | { kind: 'song'; song: SharedSongsSongState; location?: string };

type SortColumn = 'title' | 'artist' | 'key' | 'bpm';
type PanelKey = 'chords' | 'pdf' | 'youtube' | 'tabs' | 'caps';

const FRET_ZONES: readonly FretZoneKey[] = ['0-4', '4-7', '7-10', '9-12'];
const ROOT_CHOICES = FLAT_NOTES;
const TRANSPOSE_KEYS = [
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

const QUALITY_CHOICES = Object.keys(CHORD_QUALITIES) as CanonicalChordQuality[];

const DEFAULT_CATEGORIES: readonly SongsVoicingCategory[] = [
  { id: 'triad', label: 'Triads' },
  { id: 'caged', label: 'CAGED' },
  { id: 'cowboy', label: 'Cowboy Chords' },
  { id: 'hidden-upper', label: 'Hidden / Upper' },
  { id: 'drop-2', label: 'Drop-2' },
  { id: 'ted-greene', label: 'Ted Greene' },
];

function truncateLyricCue(lyric: string): string {
  const words = lyric.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 3) return lyric.trim();
  return `${words.slice(0, 3).join(' ')}…`;
}

function parseStringSet(
  spec?: string
): readonly [GuitarStringNumber, GuitarStringNumber, GuitarStringNumber] {
  if (spec === '2-3-4') return [2, 3, 4];
  if (spec === '3-4-5') return [3, 4, 5];
  if (spec === '4-5-6') return [4, 5, 6];
  return [1, 2, 3];
}

export class SongsView extends HTMLElement implements AppElement<SongsViewState | null> {
  links: SongsLinks = {
    space: () => '#',
    song: (slug) => `#/song/${encodeURIComponent(slug)}`,
  };

  private state: SongsViewState | null = null;
  private readonly ready = createReadyGate(this);
  private styleEl: HTMLStyleElement | null = null;

  // Navigation & Spreadsheet UI state
  private nav: SongsNavSection = 'repertoire';
  private libraryTab: SongsLibrarySubTab = 'chords';
  private repSearch = '';
  private sortCol: SortColumn = 'title';
  private sortAsc = true;

  // Song Page local UI state (keyed to active song slug)
  private activeSongSlug: string | null = null;
  private arrangementId = '';
  private variationId = '';
  private liveKey = '';
  private fretZone: FretZoneKey = '4-7';
  private lyricsMode: SongsLyricsMode = 'cues';
  private chordsZoom: SongsZoomLevel = 'm';
  private textZoom: SongsZoomLevel = 'm';
  private chartEditing = false;
  private fullPane: SongsFullPane = null;
  private collapsed: Record<PanelKey, boolean> = {
    chords: false,
    pdf: false,
    youtube: false,
    tabs: false,
    caps: false,
  };
  private pdfSelectedFile = '';
  private pdfPage = 1;
  private pdfResolvedUrl = '';
  private pdfUrlKey = '';
  private activeYtRefId: string | null = null;
  private playingYtRefId: string | null = null;
  private addingTab = false;

  // Library filters
  private libRoot = 'C';
  private libChordQuality = 'all';
  private libChordCategory = 'all';
  private libChordZone: FretZoneKey = '4-7';
  private libChordSearch = '';
  private libChordDisplay: SongsDisplayMode = 'chord_tones';

  private libNoteKind: 'all' | 'scale' | 'arpeggio' | 'cell' = 'all';
  private libNoteCount: 'all' | number = 'all';
  private libNoteDisplay: SongsDisplayMode = 'chord_tones';
  private libNoteBasis: SongsColorBasis = 'maj7';
  private libNoteZone: FretZoneKey = '4-7';

  private libLickTag = 'all';
  private libLickKey = 'all';
  private libLickSearch = '';

  whenReady(): Promise<void> {
    return this.ready.whenReady();
  }

  setState(state: SongsViewState | null): void {
    const prevSlug = this.activeSongSlug;
    this.state = state;

    if (state?.kind === 'song') {
      this.nav = 'repertoire';
      if (state.song.slug !== prevSlug) {
        this.activeSongSlug = state.song.slug;
        this.fullPane = null;
        this.chartEditing = false;
        this.addingTab = false;
        this.playingYtRefId = null;
        const song = state.song.song;
        const arrKeys = Object.keys(song?.arrangements ?? {});
        this.arrangementId = arrKeys[0] ?? '';
        const arr = this.arrangementId ? song?.arrangements?.[this.arrangementId] : undefined;
        this.variationId = arr?.variation ?? '';
        this.liveKey = song?.my_key ?? 'C';
        this.fretZone = arr?.defaults.fret_zone ?? '4-7';
        this.pdfSelectedFile = song?.pdf?.file ?? state.song.pdfFiles[0] ?? '';
        this.pdfPage = song?.pdf?.page ?? 1;
        this.pdfResolvedUrl = '';
        this.pdfUrlKey = '';
        const firstYt = (song?.references ?? []).find((r) => r.platform === 'youtube');
        this.activeYtRefId = firstYt?.id ?? null;
      } else {
        const song = state.song.song;
        if (song?.pdf) {
          this.pdfSelectedFile = song.pdf.file;
          this.pdfPage = song.pdf.page;
        }
        const ytRefs = (song?.references ?? []).filter((r) => r.platform === 'youtube');
        if (!ytRefs.some((r) => r.id === this.activeYtRefId)) {
          this.activeYtRefId = ytRefs[0]?.id ?? null;
          this.playingYtRefId = null;
        }
      }
    } else {
      this.activeSongSlug = null;
      this.fullPane = null;
    }

    this.paint();
  }

  connectedCallback(): void {
    this.addEventListener('click', this.handleClick);
    this.addEventListener('input', this.handleInput);
    this.addEventListener('change', this.handleChange);
    this.paint();
  }

  disconnectedCallback(): void {
    this.removeEventListener('click', this.handleClick);
    this.removeEventListener('input', this.handleInput);
    this.removeEventListener('change', this.handleChange);
    this.ready.begin();
  }

  private notify(message: string, type: 'info' | 'success' | 'warning' | 'error' = 'info'): void {
    this.dispatchEvent(
      new CustomEvent(NOTIFICATION_EVENT, {
        detail: { message, type },
        bubbles: true,
        composed: true,
      })
    );
  }

  private currentTitle(): string {
    if (!this.state) return 'Songs';
    if (this.state.kind === 'space') return this.state.space.title ?? 'Songs';
    return this.state.song.spaceTitle ?? 'Songs';
  }

  private currentDirtyCount(): number {
    if (!this.state) return 0;
    return this.state.kind === 'space'
      ? this.state.space.dirty.length
      : this.state.song.dirty.length;
  }

  private currentCategories(): readonly SongsVoicingCategory[] {
    const manifest =
      this.state?.kind === 'space' ? this.state.space.manifest : this.state?.song.manifest;
    return manifest?.voicing_categories ?? DEFAULT_CATEGORIES;
  }

  private currentPdfFiles(): readonly string[] {
    if (!this.state) return [];
    return this.state.kind === 'space' ? this.state.space.pdfFiles : this.state.song.pdfFiles;
  }

  private currentWarnings(): readonly string[] {
    if (!this.state) return [];
    return this.state.kind === 'space' ? this.state.space.warnings : this.state.song.warnings;
  }

  private currentVoicings(): readonly LibraryVoicing[] {
    if (!this.state) return [];
    return this.state.kind === 'space' ? this.state.space.voicings : this.state.song.voicings;
  }

  private currentNoteSets(): readonly LibraryNoteSet[] {
    if (!this.state) return [];
    return this.state.kind === 'space' ? this.state.space.noteSets : this.state.song.noteSets;
  }

  private currentLicks() {
    if (!this.state) return [];
    return this.state.kind === 'space' ? this.state.space.licks : this.state.song.licks;
  }

  private paint(): void {
    if (!this.isConnected) return;
    if (!this.state) {
      render(this, html`<p class="songs-muted">Loading songs workspace…</p>`);
      this.attachStyles();
      return;
    }

    const inFullPane = this.state.kind === 'song' && this.fullPane !== null;
    const warnings = this.currentWarnings();

    render(
      this,
      html`<div class="songs-shell ${inFullPane ? 'songs-shell-fullpane' : ''}">
        ${inFullPane ? '' : this.renderTopBar()}
        ${inFullPane ? '' : this.renderTieredHeader()}
        ${
          !inFullPane && warnings.length > 0
            ? html`<div class="songs-warnings" role="status">
                ${warnings.slice(0, 3).join(' · ')}
              </div>`
            : ''
        }
        ${this.renderMainContent()}
      </div>`
    );

    this.attachStyles();
    this.syncPdfPreview();
    this.ready.settle();
  }

  private attachStyles(): void {
    if (!this.styleEl) {
      this.styleEl = document.createElement('style');
      this.styleEl.textContent = songsStyles;
    }
    if (this.firstElementChild !== this.styleEl) {
      this.prepend(this.styleEl);
    }
  }

  // ---- Top Bar & Two-Row Tiered Header -------------------------------------

  private renderTopBar(): SafeHtml {
    const dirtyCount = this.currentDirtyCount();
    const location = this.state?.location;

    return html`<header class="songs-topbar">
      <div class="songs-topbar-left">
        <spl-icon icon-name="songs" data-size="medium" data-padding="none" decorative></spl-icon>
        <h1 class="songs-title">${this.currentTitle()}</h1>
        ${location ? html`<span class="songs-location" title="${location}">${location}</span>` : ''}
      </div>
      <div class="songs-topbar-actions">
        <button type="button" class="songs-btn songs-btn-dashed" data-action="open-add-song">
          + Song
        </button>
        <button type="button" class="songs-btn songs-btn-dashed" data-action="open-add-chord">
          + Chord
        </button>
        <button type="button" class="songs-btn songs-btn-dashed" data-action="open-add-noteset">
          + Scale / Arp
        </button>
        <button type="button" class="songs-btn songs-btn-dashed" data-action="open-add-lick">
          + Lick
        </button>
        ${
          dirtyCount > 0
            ? html`<button type="button" class="songs-btn songs-btn-primary" data-action="checkin">
                Check in <span class="songs-badge">${dirtyCount}</span>
              </button>`
            : ''
        }
      </div>
    </header>`;
  }

  private renderTieredHeader(): SafeHtml {
    const navBtn = (section: SongsNavSection, label: string) =>
      html`<button
        type="button"
        class="songs-btn"
        data-action="nav-section"
        data-section="${section}"
        data-active="${this.nav === section}"
      >${label}</button>`;

    const songCount = this.state?.kind === 'space' ? this.state.space.songs.length : null;

    let subLinks: SafeHtml;
    let rightSide: SafeHtml;

    if (this.nav === 'repertoire') {
      if (this.state?.kind === 'song') {
        const title = this.state.song.song?.title ?? this.state.song.slug;
        subLinks = html`<a class="songs-btn" href="${this.links.space()}">← Repertoire</a>
          <span class="songs-muted">/</span>
          <strong>${title}</strong>`;
        rightSide = html`<a class="songs-btn" href="${this.links.space()}">✕ Close</a>`;
      } else {
        subLinks = html`<button type="button" class="songs-btn" data-active="true">
          Spreadsheet ${songCount !== null ? html`<span class="songs-badge">${songCount}</span>` : ''}
        </button>`;
        rightSide = html`<input
            type="search"
            class="songs-input"
            placeholder="Search songs or artist…"
            data-input="rep-search"
            value="${this.repSearch}"
            aria-label="Search repertoire"
          />`;
      }
    } else if (this.nav === 'library') {
      const vc = this.currentVoicings().length;
      const nc = this.currentNoteSets().length;
      const lc = this.currentLicks().length;
      subLinks = html`<button
          type="button"
          class="songs-btn"
          data-action="lib-tab"
          data-tab="chords"
          data-active="${this.libraryTab === 'chords'}"
        >Chords <span class="songs-badge">${vc}</span></button>
        <button
          type="button"
          class="songs-btn"
          data-action="lib-tab"
          data-tab="note-sets"
          data-active="${this.libraryTab === 'note-sets'}"
        >Scales / Arps <span class="songs-badge">${nc}</span></button>
        <button
          type="button"
          class="songs-btn"
          data-action="lib-tab"
          data-tab="licks"
          data-active="${this.libraryTab === 'licks'}"
        >Licks <span class="songs-badge">${lc}</span></button>`;
      rightSide = html`<span class="songs-muted"
        >${vc} voicings · ${nc} note sets · ${lc} licks</span
      >`;
    } else if (this.nav === 'practice') {
      subLinks = html`<button type="button" class="songs-btn" data-active="true">Daily Routine</button>
        <button type="button" class="songs-btn" disabled>Session Log</button>`;
      rightSide = html`<span class="songs-muted">Coming in Stage 1 Phase 4</span>`;
    } else {
      subLinks = html`<button type="button" class="songs-btn" data-active="true">Pareto Gravity</button>
        <button type="button" class="songs-btn" disabled>Transition Drills</button>
        <button type="button" class="songs-btn" disabled>Switch Drill</button>`;
      rightSide = html`<span class="songs-muted">Coming in Stage 1 Phase 4</span>`;
    }

    return html`<nav class="songs-panel songs-nav-panel" aria-label="Songs sections">
      <div class="songs-nav-row1">
        ${navBtn('repertoire', 'Repertoire')}
        ${navBtn('practice', 'Practice')}
        ${navBtn('exercises', 'Exercises')}
        ${navBtn('library', 'Library')}
      </div>
      <div class="songs-nav-row2">
        <div class="songs-nav-sublinks">${subLinks}</div>
        <div class="songs-nav-right">${rightSide}</div>
      </div>
    </nav>`;
  }

  private renderMainContent(): SafeHtml {
    if (!this.state) return html``;

    if (this.nav === 'library') return this.renderLibrary();
    if (this.nav === 'practice') {
      return html`<section class="songs-panel songs-placeholder">
        <h2>Practice &amp; Session Log</h2>
        <p>Daily practice routines and append-only session logging land in Stage 1 Phase 4.</p>
      </section>`;
    }
    if (this.nav === 'exercises') {
      return html`<section class="songs-panel songs-placeholder">
        <h2>Exercises &amp; Transition Drills</h2>
        <p>Pareto chord gravity, shared transition drills, and switch drills land in Stage 1 Phase 4.</p>
      </section>`;
    }

    if (this.state.kind === 'song') {
      return this.renderSongPage(this.state.song);
    }
    return this.renderRepertoireSpreadsheet(this.state.space);
  }

  // ---- Repertoire Spreadsheet ----------------------------------------------

  private renderRepertoireSpreadsheet(space: SharedSongsSpace): SafeHtml {
    const query = this.repSearch.trim().toLowerCase();
    const filtered = space.songs.filter((s) => {
      if (!query) return true;
      return (
        s.title.toLowerCase().includes(query) ||
        s.artist.toLowerCase().includes(query) ||
        s.myKey.toLowerCase().includes(query) ||
        s.rhythm.toLowerCase().includes(query)
      );
    });

    const sorted = [...filtered].sort((a, b) => {
      const cmp =
        this.sortCol === 'title'
          ? a.title.localeCompare(b.title)
          : this.sortCol === 'artist'
            ? a.artist.localeCompare(b.artist)
            : this.sortCol === 'key'
              ? a.myKey.localeCompare(b.myKey)
              : a.bpm - b.bpm;
      return this.sortAsc ? cmp : -cmp;
    });

    const sortArrow = (col: SortColumn) =>
      this.sortCol === col ? (this.sortAsc ? ' ▲' : ' ▼') : '';

    if (space.songs.length === 0) {
      return html`<section class="songs-panel songs-placeholder">
        <h2>No songs in this repertoire yet</h2>
        <p>Click <strong>+ Song</strong> in the top bar to add your first chart.</p>
      </section>`;
    }

    return html`<section class="songs-panel songs-matrix-wrap">
      <table class="songs-matrix">
        <thead>
          <tr>
            <th>
              <button type="button" class="songs-sort-btn" data-action="sort-col" data-col="title">
                Song${sortArrow('title')}
              </button>
            </th>
            <th>
              <button type="button" class="songs-sort-btn" data-action="sort-col" data-col="artist">
                Artist${sortArrow('artist')}
              </button>
            </th>
            <th>
              <button type="button" class="songs-sort-btn" data-action="sort-col" data-col="key">
                Key${sortArrow('key')}
              </button>
            </th>
            <th>
              <button type="button" class="songs-sort-btn" data-action="sort-col" data-col="bpm">
                BPM / Rhythm${sortArrow('bpm')}
              </button>
            </th>
            <th>Stage</th>
            <th>Capabilities</th>
          </tr>
        </thead>
        <tbody>
          ${sorted.map((song) => this.renderSpreadsheetRow(song))}
        </tbody>
      </table>
    </section>`;
  }

  private renderSpreadsheetRow(song: SharedSongsSongSummary): SafeHtml {
    const href = this.links.song(song.slug);
    const keyText =
      song.sheetKey === song.myKey
        ? prettyAccidentals(song.myKey)
        : `${prettyAccidentals(song.myKey)} (${prettyAccidentals(song.sheetKey)})`;
    const stageLabel =
      song.stage === 'in_progress'
        ? 'In Progress'
        : song.stage === 'memorized'
          ? 'Memorized'
          : 'Picked';

    return html`<tr data-song-href="${href}">
      <td>
        <a class="songs-row-link" href="${href}">${song.title}</a>
        ${song.parseError ? html` <span class="songs-muted">(parse error)</span>` : ''}
      </td>
      <td>${song.artist}</td>
      <td>${keyText}</td>
      <td>${song.bpm} · ${song.rhythm}</td>
      <td><span class="songs-stage-pill" data-stage="${song.stage}">${stageLabel}</span></td>
      <td>
        <span class="songs-cap-dots" aria-label="Capability progress">
          ${song.capabilityProgress.map(
            (g) =>
              html`<span
                class="songs-cap-dot"
                data-step="${g.step}"
                title="${g.label}: ${Math.round(g.ratio * 100)}%"
              ></span>`
          )}
        </span>
      </td>
    </tr>`;
  }

  // ---- Song Page -----------------------------------------------------------

  private renderSongPage(songState: SharedSongsSongState): SafeHtml {
    const song = songState.song;
    if (!song) {
      return html`<section class="songs-panel songs-placeholder">
        <h2>Could not load song “${songState.slug}”</h2>
        <p>${songState.parseError ?? 'File is missing or invalid.'}</p>
        <p><a class="songs-btn" href="${this.links.space()}">← Back to Repertoire</a></p>
      </section>`;
    }

    const fp = this.fullPane;

    return html`
      ${
        fp === null
          ? html`<section class="songs-panel songs-song-header">
              <div class="songs-song-title-group">
                <h2 class="songs-song-title">${song.title}</h2>
                <span class="songs-muted">${song.artist}</span>
                <span class="songs-stage-pill" data-stage="${song.stage}"
                  >${song.stage.replace('_', ' ')}</span
                >
              </div>
              <div class="songs-song-meta">
                <span>Sheet ${prettyAccidentals(song.sheet_key)} → My Key ${prettyAccidentals(this.liveKey || song.my_key)}</span>
                <span>·</span>
                <span>${song.bpm} BPM · ${song.rhythm}</span>
                <a class="songs-btn" href="${this.links.space()}">✕ Close</a>
              </div>
            </section>`
          : ''
      }
      ${!fp || fp === 'chords' ? this.renderChordsPanel(songState) : ''}
      ${!fp || fp === 'pdf' ? this.renderPdfPanel(songState) : ''}
      ${!fp || fp === 'youtube' ? this.renderReferencesPanel(songState) : ''}
      ${!fp ? this.renderTabsPanel(songState) : ''}
      ${!fp ? this.renderCapabilitiesPanel(songState) : ''}
    `;
  }

  private renderPanelHeader(key: PanelKey, title: string, canFullPane: boolean): SafeHtml {
    const isFull = this.fullPane === key;
    const isCollapsed = !isFull && this.collapsed[key];
    return html`<div class="songs-section-head">
      <button
        type="button"
        class="songs-section-toggle"
        data-action="toggle-panel"
        data-panel="${key}"
        aria-expanded="${!isCollapsed}"
      >
        <span aria-hidden="true">${isCollapsed ? '▸' : '▾'}</span>
        <span>${title}</span>
      </button>
      ${
        canFullPane
          ? isFull
            ? html`<button
                type="button"
                class="songs-btn songs-btn-primary"
                data-action="close-fullpane"
              >✕ Close Full Pane</button>`
            : html`<button
                type="button"
                class="songs-btn"
                data-action="open-fullpane"
                data-panel="${key}"
              >⤢ Full Pane</button>`
          : ''
      }
    </div>`;
  }

  private renderChordsPanel(songState: SharedSongsSongState): SafeHtml {
    const song = songState.song!;
    const isFull = this.fullPane === 'chords';
    const isCollapsed = !isFull && this.collapsed.chords;
    const arrangements = Object.entries(song.arrangements ?? {});
    const variations = Object.entries(song.variations ?? {});
    const activeArr: SongArrangement | undefined = this.arrangementId
      ? song.arrangements?.[this.arrangementId]
      : arrangements[0]?.[1];

    const resolved = resolveSongSections(song, {
      targetKey: this.liveKey || song.my_key,
      ...(this.variationId ? { variationId: this.variationId } : {}),
      unicode: true,
    });
    const beatsPerBar = song.time_signature === '3/4' ? 3 : 4;

    return html`<section class="songs-panel songs-section-panel" data-panel-box="chords">
      ${this.renderPanelHeader('chords', 'Chord Chart & Lyrics', true)}
      <div class="songs-section-body" ${isCollapsed ? 'hidden' : ''}>
        <div class="songs-chart-toolbar">
          ${
            arrangements.length > 0
              ? html`<label class="songs-control-group">
                  <span>Arrangement</span>
                  <select class="songs-select" data-change="arrangement">
                    ${arrangements.map(
                      ([id, arr]) =>
                        html`<option value="${id}" ${id === this.arrangementId ? 'selected' : ''}>${arr.name}</option>`
                    )}
                  </select>
                </label>`
              : ''
          }
          ${
            variations.length > 0
              ? html`<label class="songs-control-group">
                  <span>Variation</span>
                  <select class="songs-select" data-change="variation">
                    <option value="" ${this.variationId === '' ? 'selected' : ''}>Original</option>
                    ${variations.map(
                      ([id, v]) =>
                        html`<option value="${id}" ${id === this.variationId ? 'selected' : ''}>${v.name}</option>`
                    )}
                  </select>
                </label>`
              : ''
          }
          <label class="songs-control-group">
            <span>My Key</span>
            <select class="songs-select" data-change="live-key">
              ${TRANSPOSE_KEYS.map(
                (k) =>
                  html`<option value="${k}" ${k === this.liveKey ? 'selected' : ''}>${prettyAccidentals(k)}</option>`
              )}
            </select>
          </label>
          <label class="songs-control-group">
            <span>Zone</span>
            <select class="songs-select" data-change="fret-zone">
              ${FRET_ZONES.map(
                (z) =>
                  html`<option value="${z}" ${z === this.fretZone ? 'selected' : ''}>${z}</option>`
              )}
            </select>
          </label>
          <span class="songs-control-group">
            <span>Lyrics</span>
            <span class="songs-seg">
              ${(['off', 'cues', 'full'] as const).map(
                (mode) =>
                  html`<button
                    type="button"
                    class="songs-btn"
                    data-action="lyrics-mode"
                    data-mode="${mode}"
                    data-active="${this.lyricsMode === mode}"
                  >${mode === 'off' ? 'Off' : mode === 'cues' ? 'Cues' : 'Full'}</button>`
              )}
            </span>
          </span>
          <span class="songs-control-group">
            <span>Chords</span>
            <span class="songs-seg">
              ${(['s', 'm', 'l'] as const).map(
                (z) =>
                  html`<button
                    type="button"
                    class="songs-btn"
                    data-action="chords-zoom"
                    data-zoom="${z}"
                    data-active="${this.chordsZoom === z}"
                  >${z.toUpperCase()}</button>`
              )}
            </span>
          </span>
          <span class="songs-control-group">
            <span>Text</span>
            <span class="songs-seg">
              ${(['s', 'm', 'l'] as const).map(
                (z) =>
                  html`<button
                    type="button"
                    class="songs-btn"
                    data-action="text-zoom"
                    data-zoom="${z}"
                    data-active="${this.textZoom === z}"
                  >${z.toUpperCase()}</button>`
              )}
            </span>
          </span>
          <button
            type="button"
            class="songs-btn"
            data-action="toggle-chart-editor"
            data-active="${this.chartEditing}"
          >${this.chartEditing ? 'Cancel Edit' : 'Edit Chart'}</button>
        </div>

        ${this.chartEditing ? this.renderInlineChartEditor(song.sections) : ''}

        <div class="songs-chart-sections" data-text-zoom="${this.textZoom}">
          ${Object.values(resolved).map((sec) => {
            const pickup =
              this.lyricsMode === 'off'
                ? ''
                : this.lyricsMode === 'cues'
                  ? truncateLyricCue(sec.pickupLyric)
                  : sec.pickupLyric;
            return html`<div class="songs-chart-section">
              <div class="songs-chart-section-head">
                <span class="songs-section-badge">${sec.name}</span>
                ${pickup ? html`<span class="songs-pickup-lyric">${pickup}</span>` : ''}
              </div>
              <div class="songs-bars-grid">
                ${sec.bars.flatMap((bar, idx) => {
                  const items: SafeHtml[] = [
                    this.renderChartBarCell(bar, {
                      beatsPerBar,
                      repeatStart: sec.hasRepeat && idx === 0,
                      repeatEnd:
                        sec.hasRepeat && (bar.isFirstEnding || idx === sec.bars.length - 1),
                      voltaLabel: bar.isFirstEnding ? '1.' : undefined,
                      songState,
                      arrangement: activeArr,
                    }),
                  ];
                  if (bar.secondEnding) {
                    items.push(
                      this.renderChartBarCell(bar.secondEnding, {
                        beatsPerBar,
                        repeatStart: false,
                        repeatEnd: false,
                        voltaLabel: '2.',
                        songState,
                        arrangement: activeArr,
                      })
                    );
                  }
                  return items;
                })}
              </div>
            </div>`;
          })}
        </div>
      </div>
    </section>`;
  }

  private renderInlineChartEditor(sections: Record<string, string>): SafeHtml {
    const combined = Object.entries(sections)
      .map(([name, body]) => `[${name}]\n${body.trim()}`)
      .join('\n\n');
    return html`<div class="songs-chart-editor">
      <label class="form-label" for="songs-inline-chart-text">Edit sections (pipe-delimited bars)</label>
      <textarea id="songs-inline-chart-text" class="songs-textarea" rows="8">${combined}</textarea>
      <div class="songs-topbar-actions">
        <button type="button" class="songs-btn songs-btn-primary" data-action="save-chart-text">
          Save Chart
        </button>
        <button type="button" class="songs-btn" data-action="toggle-chart-editor">Cancel</button>
      </div>
    </div>`;
  }

  private resolveSlotVoicing(
    slot: Extract<ChartSlotToken, { kind: 'chord' }>,
    songState: SharedSongsSongState,
    arrangement?: SongArrangement
  ): {
    points: FretboardPoint[];
    minFret: number;
    maxFret: number;
    bgPoints: FretboardPoint[];
    override?: SongSlotOverride;
    meta?: string;
  } {
    const override = arrangement?.slots?.[slot.slotId];
    const voicings = songState.voicings;
    const noteSets = songState.noteSets;
    const zone = this.fretZone;
    const [zoneMin, zoneMax] = resolveFretWindow(zone);

    let chosenVoicing: LibraryVoicing | undefined;
    if (override?.voicing) {
      chosenVoicing = voicings.find((v) => v.id === override.voicing);
    } else if (arrangement?.defaults.voicing_id) {
      chosenVoicing = voicings.find((v) => v.id === arrangement.defaults.voicing_id);
    } else {
      const cat = arrangement?.defaults.voicing_category;
      chosenVoicing = voicings.find((v) => {
        const qualityMatch =
          v.quality === slot.chord.quality || (v.qualities ?? []).includes(slot.chord.quality);
        if (!qualityMatch) return false;
        if (cat && !v.categories.includes(cat)) return false;
        if (!v.movable && parseKey(v.key_root).pc !== slot.chord.rootPc) return false;
        return true;
      });
    }

    let points: FretboardPoint[] = [];
    let minFret = zoneMin;
    let maxFret = zoneMax;
    let meta: string | undefined;

    if (chosenVoicing) {
      const solved = placeLibraryVoicing(chosenVoicing, slot.chord.rootPc, zone, slot.useSharps);
      points = solved.points;
      minFret = solved.minFret;
      maxFret = solved.maxFret;
      if (override?.voicing) meta = chosenVoicing.name;
    } else {
      const [r, t, f] = functioningTriadIntervals(slot.chord.quality);
      const triadPcs: readonly [number, number, number] = [
        transposePc(slot.chord.rootPc, r),
        transposePc(slot.chord.rootPc, t),
        transposePc(slot.chord.rootPc, f),
      ];
      const solved = solveCloseTriadGrip(
        triadPcs,
        parseStringSet(arrangement?.defaults.string_set),
        zone,
        slot.chord.rootPc,
        slot.useSharps
      );
      if (solved) {
        points = solved.points;
        minFret = solved.minFret;
        maxFret = solved.maxFret;
      }
    }

    const bgPoints: FretboardPoint[] = [];
    const overlayWindow: readonly [number, number] = [
      Math.max(0, minFret),
      Math.max(minFret + 3, maxFret),
    ];
    if (override?.arpeggio) {
      const arp = noteSets.find((n) => n.id === override.arpeggio);
      if (arp) {
        bgPoints.push(
          ...projectNoteSetOnFretboard(arp, slot.chord.rootPc, overlayWindow, {
            useSharps: slot.useSharps,
          })
        );
        meta = meta ? `${meta} + ${arp.name}` : arp.name;
      }
    }
    if (override?.scale) {
      const scale = noteSets.find((n) => n.id === override.scale);
      if (scale) {
        bgPoints.push(
          ...projectNoteSetOnFretboard(scale, slot.chord.rootPc, overlayWindow, {
            useSharps: slot.useSharps,
          })
        );
        meta = meta ? `${meta} + ${scale.name}` : scale.name;
      }
    }

    return {
      points,
      minFret,
      maxFret,
      bgPoints,
      ...(override ? { override } : {}),
      ...(meta ? { meta } : {}),
    };
  }

  private renderChartBarCell(
    bar: ResolvedChartBar,
    opts: {
      beatsPerBar: number;
      repeatStart: boolean;
      repeatEnd: boolean;
      voltaLabel?: string;
      songState: SharedSongsSongState;
      arrangement?: SongArrangement;
    }
  ): SafeHtml {
    const lyricText =
      this.lyricsMode === 'off' || !bar.lyric
        ? ''
        : this.lyricsMode === 'cues'
          ? truncateLyricCue(bar.lyric)
          : bar.lyric;

    const slotNodes = bar.slots.map((slot) => {
      if (slot.kind === 'repeat-bar') {
        return html`<span class="songs-chord-name">%</span>`;
      }
      if (slot.kind === 'no-chord') {
        return html`<span class="songs-chord-name">N.C.</span>`;
      }
      const solved = this.resolveSlotVoicing(slot, opts.songState, opts.arrangement);
      return html`<button
        type="button"
        class="songs-slot-btn"
        data-action="open-slot-picker"
        data-slot-id="${slot.slotId}"
        data-chord-label="${slot.label}"
        data-custom="${Boolean(solved.override)}"
        title="Click to assign voicing, arpeggio, or scale for ${slot.label}"
      >
        <span class="songs-chord-name">${slot.label}</span>
        ${renderVerticalFretboardSvg(solved.points, solved.minFret, solved.maxFret, {
          compact: true,
          zoom: this.chordsZoom,
          displayMode: this.chordsZoom === 'l' ? 'chord_tones' : 'none',
          quality: slot.chord.quality,
          bgPoints: solved.bgPoints,
        })}
        ${solved.meta ? html`<span class="songs-slot-meta">${solved.meta}</span>` : ''}
      </button>`;
    });

    return html`<div class="songs-bar-cell" data-bar-addr="${bar.addr}" data-overridden="${bar.isOverridden}">
      <div class="songs-bar-slots">${slotNodes}</div>
      ${renderRhythmStaffSvg(bar.slots, {
        beatsPerBar: opts.beatsPerBar,
        repeatStart: opts.repeatStart,
        repeatEnd: opts.repeatEnd,
        ...(opts.voltaLabel ? { voltaLabel: opts.voltaLabel } : {}),
      })}
      ${this.lyricsMode !== 'off' ? html`<div class="songs-bar-lyric">${lyricText}</div>` : ''}
    </div>`;
  }

  private renderPdfPanel(songState: SharedSongsSongState): SafeHtml {
    const isFull = this.fullPane === 'pdf';
    const isCollapsed = !isFull && this.collapsed.pdf;
    const files = songState.pdfFiles;

    return html`<section class="songs-panel songs-section-panel" data-panel-box="pdf">
      ${this.renderPanelHeader('pdf', 'Lead Sheet PDF', true)}
      <div class="songs-section-body" ${isCollapsed ? 'hidden' : ''}>
        <div class="songs-pdf-controls">
          <label class="songs-control-group">
            <span>File</span>
            <select class="songs-select" data-change="pdf-file">
              <option value="">Select PDF…</option>
              ${files.map(
                (file) =>
                  html`<option value="${file}" ${file === this.pdfSelectedFile ? 'selected' : ''}>${file}</option>`
              )}
            </select>
          </label>
          <span class="songs-control-group">
            <span>Page</span>
            <button type="button" class="songs-btn" data-action="pdf-page-dec" aria-label="Previous page">−</button>
            <input
              type="number"
              class="songs-input"
              style="width:4.5rem"
              min="1"
              value="${this.pdfPage}"
              data-change="pdf-page-input"
              aria-label="PDF page number"
            />
            <button type="button" class="songs-btn" data-action="pdf-page-inc" aria-label="Next page">+</button>
          </span>
          <button
            type="button"
            class="songs-btn songs-btn-primary"
            data-action="save-pdf-ref"
            ${!this.pdfSelectedFile ? 'disabled' : ''}
          >Save PDF &amp; Page</button>
        </div>
        ${
          this.pdfSelectedFile
            ? html`<div class="songs-pdf-frame ${isFull ? 'songs-pdf-frame-full' : ''}">
                <pdf-preview data-songs-pdf></pdf-preview>
              </div>`
            : html`<p class="songs-muted">
                ${
                  files.length === 0
                    ? `Drop PDF lead sheets into ${songState.manifest?.pdf_dir ?? 'pdfs'}/ to pick and preview them here.`
                    : 'Choose a PDF file above to preview it inline.'
                }
              </p>`
        }
      </div>
    </section>`;
  }

  private syncPdfPreview(): void {
    if (this.state?.kind !== 'song' || !this.pdfSelectedFile) return;
    if (this.fullPane !== 'pdf' && this.collapsed.pdf) return;
    const preview = this.querySelector<PdfPreviewElement & HTMLElement>(
      'pdf-preview[data-songs-pdf]'
    );
    if (!preview) return;

    const pdfDir = this.state.song.manifest?.pdf_dir ?? 'pdfs';
    const fullPath = joinSongsPath(this.state.song.spacePath, `${pdfDir}/${this.pdfSelectedFile}`);
    const cacheKey = `${fullPath}`;

    const scrollToSavedPage = (): void => {
      const targetPage = Math.max(1, this.pdfPage);
      void preview.whenReady().then(() => {
        const pageBox = preview.shadowRoot?.querySelector<HTMLElement>(
          `[data-page="${targetPage}"]`
        );
        pageBox?.scrollIntoView({ block: 'start' });
      });
    };

    if (this.pdfUrlKey === cacheKey && this.pdfResolvedUrl) {
      if (preview.getAttribute('src') !== this.pdfResolvedUrl) {
        preview.setSource(this.pdfResolvedUrl, this.pdfSelectedFile);
      }
      scrollToSavedPage();
      return;
    }

    this.pdfUrlKey = cacheKey;
    void requestOp<{ 'file-url': { op: { path: string }; reply: { url: string } } }, 'file-url'>(
      this,
      { type: 'file-url', path: fullPath }
    ).then((res) => {
      if (!res.ok || !this.isConnected || this.pdfUrlKey !== cacheKey) return;
      this.pdfResolvedUrl = res.url;
      const livePreview = this.querySelector<PdfPreviewElement & HTMLElement>(
        'pdf-preview[data-songs-pdf]'
      );
      if (livePreview) {
        livePreview.setSource(res.url, this.pdfSelectedFile);
        scrollToSavedPage();
      }
    });
  }

  private renderReferencesPanel(songState: SharedSongsSongState): SafeHtml {
    const song = songState.song!;
    const isFull = this.fullPane === 'youtube';
    const isCollapsed = !isFull && this.collapsed.youtube;
    const refs = song.references ?? [];
    const activeYt =
      refs.find((r) => r.id === this.activeYtRefId && r.platform === 'youtube') ??
      refs.find((r) => r.platform === 'youtube') ??
      null;

    return html`<section class="songs-panel songs-section-panel" data-panel-box="youtube">
      ${this.renderPanelHeader('youtube', 'YouTube & Spotify References', true)}
      <div class="songs-section-body" ${isCollapsed ? 'hidden' : ''}>
        <div class="songs-ref-add">
          <select id="songs-new-ref-platform" class="songs-select" aria-label="Platform">
            <option value="youtube">YouTube</option>
            <option value="spotify">Spotify</option>
          </select>
          <select id="songs-new-ref-kind" class="songs-select" aria-label="Kind">
            <option value="performance">Performance</option>
            <option value="tutorial">Tutorial</option>
          </select>
          <input
            id="songs-new-ref-label"
            class="songs-input"
            type="text"
            placeholder="Label (e.g. Cannonball Adderley)"
          />
          <input
            id="songs-new-ref-url"
            class="songs-input"
            style="flex:1 1 14rem"
            type="url"
            placeholder="https://www.youtube.com/watch?v=... or https://open.spotify.com/..."
          />
          <button type="button" class="songs-btn songs-btn-primary" data-action="add-ref">
            + Add Link
          </button>
        </div>

        <div class="songs-refs-layout">
          <div class="songs-refs-list">
            ${
              refs.length === 0
                ? html`<p class="songs-muted">No reference links yet. Add a YouTube or Spotify link above.</p>`
                : refs.map((ref) => this.renderReferenceRow(ref, activeYt?.id === ref.id))
            }
          </div>
          <div>
            ${
              activeYt
                ? renderYouTubePlayer({
                    refId: activeYt.id,
                    label: activeYt.label,
                    url: activeYt.url,
                    playing: this.playingYtRefId === activeYt.id,
                    fullPane: isFull,
                  })
                : html`<p class="songs-muted">Add or pick a YouTube link to play it inline.</p>`
            }
          </div>
        </div>
      </div>
    </section>`;
  }

  private renderReferenceRow(ref: SongReference, isActive: boolean): SafeHtml {
    const ext = safeExternalUrl(ref.url);
    return html`<div class="songs-ref-row" data-active="${isActive}">
      <div class="songs-ref-main">
        <span class="songs-ref-platform" data-platform="${ref.platform}"
          >${ref.platform === 'youtube' ? '▶ YT' : '♫ Spotify'}</span
        >
        <span class="songs-badge">${ref.kind}</span>
        ${
          ref.platform === 'youtube'
            ? html`<button
                type="button"
                class="songs-sort-btn"
                data-action="select-yt"
                data-ref-id="${ref.id}"
              >${ref.label}</button>`
            : ext
              ? html`<a class="songs-ext-link" href="${ext}" target="_blank" rel="noopener noreferrer"
                  >${ref.label} ↗</a
                >`
              : html`<span>${ref.label}</span>`
        }
      </div>
      <button
        type="button"
        class="songs-btn"
        data-action="delete-ref"
        data-ref-id="${ref.id}"
        aria-label="Remove ${ref.label}"
      >×</button>
    </div>`;
  }

  private renderTabsPanel(songState: SharedSongsSongState): SafeHtml {
    const song = songState.song!;
    const tabs = song.tabs ?? [];
    const isCollapsed = this.collapsed.tabs;

    return html`<section class="songs-panel songs-section-panel" data-panel-box="tabs">
      ${this.renderPanelHeader('tabs', `Attached ASCII Tabs (${tabs.length})`, false)}
      <div class="songs-section-body" ${isCollapsed ? 'hidden' : ''}>
        <div class="songs-topbar-actions" style="margin-bottom: 0.5rem">
          <button
            type="button"
            class="songs-btn songs-btn-dashed"
            data-action="toggle-add-tab"
          >${this.addingTab ? 'Cancel' : '+ Attach ASCII Tab'}</button>
        </div>
        ${
          this.addingTab
            ? html`<div class="songs-chart-editor">
                <div class="songs-modal-grid2">
                  <input id="songs-tab-name" class="songs-input" type="text" placeholder="Tab name (e.g. Head melody)" />
                  <input id="songs-tab-bars" class="songs-input" type="text" placeholder="Bars (e.g. A:1–A:8)" />
                </div>
                <textarea id="songs-tab-ascii" class="songs-textarea" rows="5" placeholder="e|--5--7--8--|"></textarea>
                <div>
                  <button type="button" class="songs-btn songs-btn-primary" data-action="save-new-tab">
                    Save Tab
                  </button>
                </div>
              </div>`
            : ''
        }
        ${
          tabs.length === 0
            ? html`<p class="songs-muted">No attached ASCII tabs yet.</p>`
            : tabs.map(
                (t) => html`<div class="songs-tab-card">
                  <div class="songs-topbar">
                    <strong>${t.name}</strong>
                    <span class="songs-muted">Key ${t.key}${t.bars ? ` · Bars ${t.bars}` : ''}</span>
                  </div>
                  <pre class="songs-tab-ascii">${t.ascii}</pre>
                </div>`
              )
        }
      </div>
    </section>`;
  }

  private renderCapabilitiesPanel(songState: SharedSongsSongState): SafeHtml {
    const song = songState.song!;
    const groups: readonly SongsCapabilityGroup[] = songState.manifest?.capabilities ?? [];
    const counters = song.capabilities?.counters ?? {};
    const completed = new Set(song.capabilities?.completed ?? []);
    const isCollapsed = this.collapsed.caps;

    return html`<section class="songs-panel songs-section-panel" data-panel-box="caps">
      ${this.renderPanelHeader('caps', 'Capabilities', false)}
      <div class="songs-section-body" ${isCollapsed ? 'hidden' : ''}>
        <div class="songs-caps-grid">
          ${groups.map((group) => {
            const prog = songState.capabilityProgress.find((p) => p.id === group.id);
            return html`<div class="songs-cap-group">
              <div class="songs-cap-group-head">
                <span>${group.label}</span>
                <span class="songs-cap-dot" data-step="${prog?.step ?? 'empty'}"></span>
              </div>
              ${group.items.map((item) => {
                if (item.kind === 'counter') {
                  const val = counters[item.id] ?? 0;
                  const target = item.target ?? 1;
                  return html`<div class="songs-cap-item">
                    <span>${item.label}</span>
                    <span class="songs-cap-counter">
                      <button
                        type="button"
                        class="songs-btn"
                        data-action="cap-counter"
                        data-item-id="${item.id}"
                        data-next="${Math.max(0, val - 1)}"
                      >−</button>
                      <span class="songs-badge">${val}/${target}</span>
                      <button
                        type="button"
                        class="songs-btn"
                        data-action="cap-counter"
                        data-item-id="${item.id}"
                        data-next="${val + 1}"
                      >+</button>
                    </span>
                  </div>`;
                }
                const checked = completed.has(item.id);
                return html`<label class="songs-cap-item">
                  <span>${item.label}</span>
                  <input
                    type="checkbox"
                    data-change="cap-toggle"
                    data-item-id="${item.id}"
                    ${checked ? 'checked' : ''}
                  />
                </label>`;
              })}
            </div>`;
          })}
        </div>
      </div>
    </section>`;
  }

  // ---- Library Browser -----------------------------------------------------

  private renderLibrary(): SafeHtml {
    if (this.libraryTab === 'chords') return this.renderLibraryChords();
    if (this.libraryTab === 'note-sets') return this.renderLibraryNoteSets();
    return this.renderLibraryLicks();
  }

  private renderLibraryChords(): SafeHtml {
    const voicings = this.currentVoicings();
    const categories = this.currentCategories();
    const rootParsed = parseKey(this.libRoot);
    const q = this.libChordSearch.trim().toLowerCase();

    const filtered = voicings.filter((v) => {
      if (this.libChordQuality !== 'all') {
        const matchesQ =
          v.quality === this.libChordQuality || (v.qualities ?? []).includes(this.libChordQuality);
        if (!matchesQ) return false;
      }
      if (this.libChordCategory !== 'all' && !v.categories.includes(this.libChordCategory)) {
        return false;
      }
      if (q && !v.name.toLowerCase().includes(q) && !v.quality.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    return html`<section class="songs-panel">
      <div class="songs-filter-bar">
        <label class="songs-control-group">
          <span>Root</span>
          <select class="songs-select" data-change="lib-root">
            ${ROOT_CHOICES.map(
              (r) =>
                html`<option value="${r}" ${r === this.libRoot ? 'selected' : ''}>${prettyAccidentals(r)}</option>`
            )}
          </select>
        </label>
        <label class="songs-control-group">
          <span>Quality</span>
          <select class="songs-select" data-change="lib-chord-quality">
            <option value="all">All qualities</option>
            ${QUALITY_CHOICES.map(
              (qual) =>
                html`<option value="${qual}" ${qual === this.libChordQuality ? 'selected' : ''}>${qual}</option>`
            )}
          </select>
        </label>
        <label class="songs-control-group">
          <span>Category</span>
          <select class="songs-select" data-change="lib-chord-category">
            <option value="all">All categories</option>
            ${categories.map(
              (c) =>
                html`<option value="${c.id}" ${c.id === this.libChordCategory ? 'selected' : ''}>${c.label}</option>`
            )}
          </select>
        </label>
        <label class="songs-control-group">
          <span>Zone</span>
          <select class="songs-select" data-change="lib-chord-zone">
            ${FRET_ZONES.map(
              (z) =>
                html`<option value="${z}" ${z === this.libChordZone ? 'selected' : ''}>${z}</option>`
            )}
          </select>
        </label>
        <label class="songs-control-group">
          <span>Display</span>
          <select class="songs-select" data-change="lib-chord-display">
            <option value="none" ${this.libChordDisplay === 'none' ? 'selected' : ''}>None</option>
            <option value="note" ${this.libChordDisplay === 'note' ? 'selected' : ''}>Note</option>
            <option value="interval" ${this.libChordDisplay === 'interval' ? 'selected' : ''}>Interval</option>
            <option value="chord_tones" ${this.libChordDisplay === 'chord_tones' ? 'selected' : ''}>Chord Tones 1·3·5</option>
          </select>
        </label>
        <input
          type="search"
          class="songs-input"
          placeholder="Search voicings…"
          data-input="lib-chord-search"
          value="${this.libChordSearch}"
        />
      </div>
      <div class="songs-card-grid">
        ${
          filtered.length === 0
            ? html`<p class="songs-muted">No voicings match these filters.</p>`
            : filtered.map((v) => {
                const solved = placeLibraryVoicing(
                  v,
                  rootParsed.pc,
                  this.libChordZone,
                  rootParsed.useSharps
                );
                const canonicalQ: CanonicalChordQuality =
                  v.quality in CHORD_QUALITIES ? (v.quality as CanonicalChordQuality) : 'maj7';
                return html`<article class="songs-lib-card">
                  <div class="songs-lib-card-title">${v.name}</div>
                  <div class="songs-tags">
                    <span class="songs-badge">${v.movable ? `${prettyAccidentals(this.libRoot)}${v.quality}` : `${v.key_root}${v.quality} (fixed)`}</span>
                    ${v.categories.map((cat) => html`<span class="songs-badge">${cat}</span>`)}
                  </div>
                  ${renderVerticalFretboardSvg(solved.points, solved.minFret, solved.maxFret, {
                    compact: false,
                    displayMode: this.libChordDisplay,
                    quality: canonicalQ,
                  })}
                </article>`;
              })
        }
      </div>
    </section>`;
  }

  private renderLibraryNoteSets(): SafeHtml {
    const noteSets = this.currentNoteSets();
    const rootParsed = parseKey(this.libRoot);
    const [minF, maxF] = resolveFretWindow(this.libNoteZone);

    const filtered = noteSets.filter((ns) => {
      if (this.libNoteKind !== 'all' && ns.kind !== this.libNoteKind) return false;
      if (this.libNoteCount !== 'all' && ns.intervals.length !== this.libNoteCount) return false;
      return true;
    });

    return html`<section class="songs-panel">
      <div class="songs-filter-bar">
        <label class="songs-control-group">
          <span>Root</span>
          <select class="songs-select" data-change="lib-root">
            ${ROOT_CHOICES.map(
              (r) =>
                html`<option value="${r}" ${r === this.libRoot ? 'selected' : ''}>${prettyAccidentals(r)}</option>`
            )}
          </select>
        </label>
        <label class="songs-control-group">
          <span>Kind</span>
          <select class="songs-select" data-change="lib-note-kind">
            <option value="all" ${this.libNoteKind === 'all' ? 'selected' : ''}>All</option>
            <option value="scale" ${this.libNoteKind === 'scale' ? 'selected' : ''}>Scale</option>
            <option value="arpeggio" ${this.libNoteKind === 'arpeggio' ? 'selected' : ''}>Arpeggio</option>
            <option value="cell" ${this.libNoteKind === 'cell' ? 'selected' : ''}>Cell</option>
          </select>
        </label>
        <span class="songs-control-group">
          <span>Notes</span>
          <span class="songs-seg">
            ${(['all', 3, 4, 5, 6, 7, 8] as const).map(
              (cnt) =>
                html`<button
                  type="button"
                  class="songs-btn"
                  data-action="lib-note-count"
                  data-count="${cnt}"
                  data-active="${this.libNoteCount === cnt}"
                >${cnt === 'all' ? 'All' : cnt}</button>`
            )}
          </span>
        </span>
        <label class="songs-control-group">
          <span>Zone</span>
          <select class="songs-select" data-change="lib-note-zone">
            ${FRET_ZONES.map(
              (z) =>
                html`<option value="${z}" ${z === this.libNoteZone ? 'selected' : ''}>${z}</option>`
            )}
          </select>
        </label>
        <label class="songs-control-group">
          <span>Display</span>
          <select class="songs-select" data-change="lib-note-display">
            <option value="none" ${this.libNoteDisplay === 'none' ? 'selected' : ''}>None</option>
            <option value="note" ${this.libNoteDisplay === 'note' ? 'selected' : ''}>Note</option>
            <option value="interval" ${this.libNoteDisplay === 'interval' ? 'selected' : ''}>Interval</option>
            <option value="chord_tones" ${this.libNoteDisplay === 'chord_tones' ? 'selected' : ''}>Chord Tones 1·3·5</option>
          </select>
        </label>
        <label class="songs-control-group">
          <span>Color Basis</span>
          <select class="songs-select" data-change="lib-note-basis">
            <option value="maj7" ${this.libNoteBasis === 'maj7' ? 'selected' : ''}>Major 1·3·5</option>
            <option value="m7" ${this.libNoteBasis === 'm7' ? 'selected' : ''}>Minor 1·♭3·5</option>
            <option value="dim7" ${this.libNoteBasis === 'dim7' ? 'selected' : ''}>Dim 1·♭3·♭5</option>
          </select>
        </label>
      </div>
      <div class="songs-card-grid">
        ${
          filtered.length === 0
            ? html`<p class="songs-muted">No scales or arpeggios match these filters.</p>`
            : filtered.map((ns) => {
                const pts = projectNoteSetOnFretboard(ns, rootParsed.pc, [minF, maxF], {
                  useSharps: rootParsed.useSharps,
                });
                return html`<article class="songs-lib-card">
                  <div class="songs-lib-card-title">${ns.name}</div>
                  <div class="songs-tags">
                    <span class="songs-badge">${ns.kind}</span>
                    <span class="songs-badge">${ns.intervals.length} notes</span>
                    ${(ns.tags ?? []).map((tag) => html`<span class="songs-badge">${tag}</span>`)}
                  </div>
                  ${renderVerticalFretboardSvg(pts, minF, maxF, {
                    compact: false,
                    displayMode: this.libNoteDisplay,
                    quality: this.libNoteBasis,
                  })}
                </article>`;
              })
        }
      </div>
    </section>`;
  }

  private renderLibraryLicks(): SafeHtml {
    const licks = this.currentLicks();
    const allTags = [...new Set(licks.flatMap((l) => l.tags ?? []))].sort();
    const allKeys = [...new Set(licks.map((l) => l.key))].sort();
    const q = this.libLickSearch.trim().toLowerCase();

    const filtered = licks.filter((l) => {
      if (this.libLickTag !== 'all' && !(l.tags ?? []).includes(this.libLickTag)) return false;
      if (this.libLickKey !== 'all' && l.key !== this.libLickKey) return false;
      if (
        q &&
        !l.name.toLowerCase().includes(q) &&
        !l.progression.toLowerCase().includes(q) &&
        !l.ascii.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return html`<section class="songs-panel">
      <div class="songs-filter-bar">
        <label class="songs-control-group">
          <span>Tag</span>
          <select class="songs-select" data-change="lib-lick-tag">
            <option value="all">All tags</option>
            ${allTags.map(
              (t) =>
                html`<option value="${t}" ${t === this.libLickTag ? 'selected' : ''}>${t}</option>`
            )}
          </select>
        </label>
        <label class="songs-control-group">
          <span>Key</span>
          <select class="songs-select" data-change="lib-lick-key">
            <option value="all">All keys</option>
            ${allKeys.map(
              (k) =>
                html`<option value="${k}" ${k === this.libLickKey ? 'selected' : ''}>${k}</option>`
            )}
          </select>
        </label>
        <input
          type="search"
          class="songs-input"
          placeholder="Search licks or progressions…"
          data-input="lib-lick-search"
          value="${this.libLickSearch}"
        />
      </div>
      <div class="songs-lick-grid">
        ${
          filtered.length === 0
            ? html`<p class="songs-muted">No licks yet. Click <strong>+ Lick</strong> to save a turnaround.</p>`
            : filtered.map(
                (l) => html`<article class="songs-lib-card">
                  <div class="songs-lib-card-title">${l.name}</div>
                  <div class="songs-tags">
                    <span class="songs-badge">${l.progression}</span>
                    <span class="songs-badge">Key ${l.key}</span>
                    ${l.zone ? html`<span class="songs-badge">Zone ${l.zone}</span>` : ''}
                    ${(l.tags ?? []).map((t) => html`<span class="songs-badge">${t}</span>`)}
                  </div>
                  <pre class="songs-tab-ascii">${l.ascii}</pre>
                </article>`
              )
        }
      </div>
    </section>`;
  }

  // ---- Event Handlers & Op Dispatch ----------------------------------------

  private readonly handleClick = (event: Event): void => {
    const target = event.target as Element;

    // Spreadsheet row click (unless clicking directly on the anchor, which already navigates)
    const row = target.closest<HTMLTableRowElement>('tr[data-song-href]');
    if (row && !target.closest('a')) {
      const link = row.querySelector<HTMLAnchorElement>('a.songs-row-link');
      link?.click();
      return;
    }

    const actionEl = target.closest<HTMLElement>('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;

    switch (action) {
      case 'nav-section': {
        const next = actionEl.dataset.section as SongsNavSection;
        if (next) {
          this.nav = next;
          if (next !== 'repertoire') this.fullPane = null;
          this.paint();
        }
        return;
      }
      case 'lib-tab': {
        const tab = actionEl.dataset.tab as SongsLibrarySubTab;
        if (tab) {
          this.libraryTab = tab;
          this.paint();
        }
        return;
      }
      case 'sort-col': {
        const col = actionEl.dataset.col as SortColumn;
        if (this.sortCol === col) this.sortAsc = !this.sortAsc;
        else {
          this.sortCol = col;
          this.sortAsc = true;
        }
        this.paint();
        return;
      }
      case 'checkin': {
        this.dispatchEvent(
          new CustomEvent(CHECKIN_REQUEST_EVENT, { bubbles: true, composed: true })
        );
        return;
      }
      case 'toggle-panel': {
        const key = actionEl.dataset.panel as PanelKey;
        if (key && this.fullPane !== key) {
          this.collapsed[key] = !this.collapsed[key];
          this.paint();
        }
        return;
      }
      case 'open-fullpane': {
        const key = actionEl.dataset.panel as SongsFullPane;
        if (key) {
          this.fullPane = key;
          this.paint();
        }
        return;
      }
      case 'close-fullpane': {
        this.fullPane = null;
        this.paint();
        return;
      }
      case 'lyrics-mode': {
        this.lyricsMode = actionEl.dataset.mode as SongsLyricsMode;
        this.paint();
        return;
      }
      case 'chords-zoom': {
        this.chordsZoom = actionEl.dataset.zoom as SongsZoomLevel;
        this.paint();
        return;
      }
      case 'text-zoom': {
        this.textZoom = actionEl.dataset.zoom as SongsZoomLevel;
        this.paint();
        return;
      }
      case 'toggle-chart-editor': {
        this.chartEditing = !this.chartEditing;
        this.paint();
        return;
      }
      case 'save-chart-text': {
        void this.saveInlineChartText();
        return;
      }
      case 'open-slot-picker': {
        this.openSlotPicker(actionEl.dataset.slotId ?? '', actionEl.dataset.chordLabel ?? '');
        return;
      }
      case 'pdf-page-dec': {
        this.pdfPage = Math.max(1, this.pdfPage - 1);
        this.paint();
        return;
      }
      case 'pdf-page-inc': {
        this.pdfPage += 1;
        this.paint();
        return;
      }
      case 'save-pdf-ref': {
        void this.savePdfRef();
        return;
      }
      case 'add-ref': {
        void this.addSongReference();
        return;
      }
      case 'select-yt': {
        this.activeYtRefId = actionEl.dataset.refId ?? null;
        this.playingYtRefId = null;
        this.paint();
        return;
      }
      case 'play-youtube': {
        const refId = actionEl.dataset.refId ?? null;
        this.activeYtRefId = refId;
        this.playingYtRefId = refId;
        this.paint();
        return;
      }
      case 'delete-ref': {
        void this.deleteSongReference(actionEl.dataset.refId ?? '');
        return;
      }
      case 'toggle-add-tab': {
        this.addingTab = !this.addingTab;
        this.paint();
        return;
      }
      case 'save-new-tab': {
        void this.saveNewTab();
        return;
      }
      case 'cap-counter': {
        const id = actionEl.dataset.itemId ?? '';
        const value = Number(actionEl.dataset.next) || 0;
        void this.updateCapCounter(id, value);
        return;
      }
      case 'lib-note-count': {
        const raw = actionEl.dataset.count;
        this.libNoteCount = raw === 'all' ? 'all' : Number(raw);
        this.paint();
        return;
      }
      case 'open-add-song': {
        openCreateSongModal(this, {
          pdfFiles: this.currentPdfFiles(),
          onSubmit: async (song) => {
            const reply = await requestOp<SongsElementOps, 'create-song'>(this, {
              type: 'create-song',
              song,
            });
            if (reply.ok) {
              if (this.state?.kind === 'space') {
                this.setState({ kind: 'space', space: reply.space, location: this.state.location });
              }
              this.notify(`Added song “${song.title}”.`, 'success');
            }
            return reply;
          },
        });
        return;
      }
      case 'open-add-chord': {
        openCreateChordModal(this, {
          categories: this.currentCategories(),
          onSubmit: async (voicing) => {
            const reply = await requestOp<SongsElementOps, 'add-voicing'>(this, {
              type: 'add-voicing',
              voicing,
            });
            if (reply.ok) {
              this.applySpaceLibraryUpdate(reply.space);
              this.notify(`Saved voicing “${voicing.name}”.`, 'success');
            }
            return reply;
          },
        });
        return;
      }
      case 'open-add-noteset': {
        openCreateNoteSetModal(this, {
          onSubmit: async (noteSet) => {
            const reply = await requestOp<SongsElementOps, 'add-note-set'>(this, {
              type: 'add-note-set',
              noteSet,
            });
            if (reply.ok) {
              this.applySpaceLibraryUpdate(reply.space);
              this.notify(`Saved note set “${noteSet.name}”.`, 'success');
            }
            return reply;
          },
        });
        return;
      }
      case 'open-add-lick': {
        openCreateLickModal(this, {
          onSubmit: async (lick) => {
            const reply = await requestOp<SongsElementOps, 'add-lick'>(this, {
              type: 'add-lick',
              lick,
            });
            if (reply.ok) {
              this.applySpaceLibraryUpdate(reply.space);
              this.notify(`Saved lick “${lick.name}”.`, 'success');
            }
            return reply;
          },
        });
        return;
      }
      default:
        return;
    }
  };

  private readonly handleInput = (event: Event): void => {
    const target = event.target as HTMLInputElement;
    const key = target.dataset?.input;
    if (!key) return;
    if (key === 'rep-search') this.repSearch = target.value;
    else if (key === 'lib-chord-search') this.libChordSearch = target.value;
    else if (key === 'lib-lick-search') this.libLickSearch = target.value;
    else return;
    this.paint();
    // Keep search input focus across re-render
    const refocused = this.querySelector<HTMLInputElement>(`[data-input="${key}"]`);
    if (refocused) {
      refocused.focus();
      refocused.setSelectionRange(refocused.value.length, refocused.value.length);
    }
  };

  private readonly handleChange = (event: Event): void => {
    const target = event.target as HTMLInputElement | HTMLSelectElement;
    const key = target.dataset?.change;
    if (!key) return;

    switch (key) {
      case 'arrangement':
        this.arrangementId = target.value;
        if (this.state?.kind === 'song') {
          const arr = this.state.song.song?.arrangements?.[this.arrangementId];
          if (arr?.variation !== undefined) this.variationId = arr.variation;
          if (arr?.defaults.fret_zone) this.fretZone = arr.defaults.fret_zone;
        }
        this.paint();
        return;
      case 'variation':
        this.variationId = target.value;
        this.paint();
        return;
      case 'live-key':
        this.liveKey = target.value;
        this.paint();
        return;
      case 'fret-zone':
        this.fretZone = target.value as FretZoneKey;
        this.paint();
        return;
      case 'pdf-file':
        this.pdfSelectedFile = target.value;
        this.pdfResolvedUrl = '';
        this.pdfUrlKey = '';
        this.paint();
        return;
      case 'pdf-page-input':
        this.pdfPage = Math.max(1, Number(target.value) || 1);
        this.paint();
        return;
      case 'cap-toggle':
        void this.toggleCapItem(target.dataset.itemId ?? '', (target as HTMLInputElement).checked);
        return;
      case 'lib-root':
        this.libRoot = target.value;
        this.paint();
        return;
      case 'lib-chord-quality':
        this.libChordQuality = target.value;
        this.paint();
        return;
      case 'lib-chord-category':
        this.libChordCategory = target.value;
        this.paint();
        return;
      case 'lib-chord-zone':
        this.libChordZone = target.value as FretZoneKey;
        this.paint();
        return;
      case 'lib-chord-display':
        this.libChordDisplay = target.value as SongsDisplayMode;
        this.paint();
        return;
      case 'lib-note-kind':
        this.libNoteKind = target.value as 'all' | 'scale' | 'arpeggio' | 'cell';
        this.paint();
        return;
      case 'lib-note-zone':
        this.libNoteZone = target.value as FretZoneKey;
        this.paint();
        return;
      case 'lib-note-display':
        this.libNoteDisplay = target.value as SongsDisplayMode;
        this.paint();
        return;
      case 'lib-note-basis':
        this.libNoteBasis = target.value as SongsColorBasis;
        this.paint();
        return;
      case 'lib-lick-tag':
        this.libLickTag = target.value;
        this.paint();
        return;
      case 'lib-lick-key':
        this.libLickKey = target.value;
        this.paint();
        return;
      default:
        return;
    }
  };

  private applySpaceLibraryUpdate(space: SharedSongsSpace): void {
    if (!this.state) return;
    if (this.state.kind === 'space') {
      this.setState({ kind: 'space', space, location: this.state.location });
    } else {
      this.setState({
        kind: 'song',
        location: this.state.location,
        song: {
          ...this.state.song,
          voicings: space.voicings,
          noteSets: space.noteSets,
          licks: space.licks,
          dirty: space.dirty,
        },
      });
    }
  }

  private openSlotPicker(slotId: string, chordLabel: string): void {
    if (this.state?.kind !== 'song' || !this.state.song.song) return;
    const song = this.state.song.song;
    const arrKeys = Object.keys(song.arrangements ?? {});
    const arrId = this.arrangementId || arrKeys[0] || 'default';
    const arr = song.arrangements?.[arrId];
    const slug = this.state.song.slug;

    openSlotPickerModal(this, {
      slotId,
      chordLabel,
      arrangementName: arr?.name ?? 'Default Arrangement',
      current: arr?.slots?.[slotId],
      voicings: this.state.song.voicings,
      noteSets: this.state.song.noteSets,
      onSubmit: async (override) => {
        // Ensure arrangement exists first if song had no arrangements yet.
        if (!arr) {
          const nextArrangements: Record<string, SongArrangement> = {
            ...(song.arrangements ?? {}),
            [arrId]: {
              name: 'Default Arrangement',
              defaults: { fret_zone: this.fretZone },
              ...(override ? { slots: { [slotId]: override } } : {}),
            },
          };
          const reply = await requestOp<SongsElementOps, 'update-song'>(this, {
            type: 'update-song',
            slug,
            patch: { arrangements: nextArrangements },
          });
          if (reply.ok) {
            this.arrangementId = arrId;
            this.setState({ kind: 'song', song: reply.state, location: this.state?.location });
          }
          return reply;
        }

        const reply = await requestOp<SongsElementOps, 'update-song-slot'>(this, {
          type: 'update-song-slot',
          slug,
          arrangementId: arrId,
          slotId,
          override,
        });
        if (reply.ok) {
          this.setState({ kind: 'song', song: reply.state, location: this.state?.location });
        }
        return reply;
      },
    });
  }

  private async saveInlineChartText(): Promise<void> {
    if (this.state?.kind !== 'song') return;
    const raw = this.querySelector<HTMLTextAreaElement>('#songs-inline-chart-text')?.value ?? '';
    const sections: Record<string, string> = {};
    let current = 'A';
    const buckets = new Map<string, string[]>();
    for (const line of raw.split(/\r\n|\r|\n/)) {
      const t = line.trim();
      if (!t) continue;
      const m = /^\[([A-Za-z0-9_-]+)\]$/.exec(t);
      if (m) {
        current = m[1]!;
        continue;
      }
      const list = buckets.get(current) ?? [];
      list.push(t);
      buckets.set(current, list);
    }
    for (const [k, v] of buckets.entries()) sections[k] = v.join('\n');
    if (Object.keys(sections).length === 0) {
      this.notify('Chart cannot be empty.', 'error');
      return;
    }

    const reply = await requestOp<SongsElementOps, 'update-song'>(this, {
      type: 'update-song',
      slug: this.state.song.slug,
      patch: { sections },
    });
    if (!reply.ok) {
      this.notify(reply.message, 'error');
      return;
    }
    this.chartEditing = false;
    this.setState({ kind: 'song', song: reply.state, location: this.state.location });
    this.notify('Saved chord chart.', 'success');
  }

  private async savePdfRef(): Promise<void> {
    if (this.state?.kind !== 'song' || !this.pdfSelectedFile) return;
    const reply = await requestOp<SongsElementOps, 'update-song'>(this, {
      type: 'update-song',
      slug: this.state.song.slug,
      patch: { pdf: { file: this.pdfSelectedFile, page: Math.max(1, this.pdfPage) } },
    });
    if (!reply.ok) {
      this.notify(reply.message, 'error');
      return;
    }
    this.setState({ kind: 'song', song: reply.state, location: this.state.location });
    this.notify(`Saved PDF page ${this.pdfPage}.`, 'success');
  }

  private async addSongReference(): Promise<void> {
    if (this.state?.kind !== 'song' || !this.state.song.song) return;
    const platform = (this.querySelector<HTMLSelectElement>('#songs-new-ref-platform')?.value ??
      'youtube') as SongReference['platform'];
    const kind = (this.querySelector<HTMLSelectElement>('#songs-new-ref-kind')?.value ??
      'performance') as SongReference['kind'];
    const label = this.querySelector<HTMLInputElement>('#songs-new-ref-label')?.value.trim() ?? '';
    const url = this.querySelector<HTMLInputElement>('#songs-new-ref-url')?.value.trim() ?? '';

    if (!label || !safeExternalUrl(url)) {
      this.notify('Enter a label and valid https:// URL.', 'error');
      return;
    }

    const nextRef: SongReference = {
      id: `ref-${Date.now().toString(36)}`,
      platform,
      kind,
      label,
      url,
    };
    const nextRefs = [...(this.state.song.song.references ?? []), nextRef];

    const reply = await requestOp<SongsElementOps, 'update-song'>(this, {
      type: 'update-song',
      slug: this.state.song.slug,
      patch: { references: nextRefs },
    });
    if (!reply.ok) {
      this.notify(reply.message, 'error');
      return;
    }
    if (platform === 'youtube') {
      this.activeYtRefId = nextRef.id;
      this.playingYtRefId = null;
    }
    this.setState({ kind: 'song', song: reply.state, location: this.state.location });
  }

  private async deleteSongReference(refId: string): Promise<void> {
    if (this.state?.kind !== 'song' || !this.state.song.song) return;
    const nextRefs = (this.state.song.song.references ?? []).filter((r) => r.id !== refId);
    const reply = await requestOp<SongsElementOps, 'update-song'>(this, {
      type: 'update-song',
      slug: this.state.song.slug,
      patch: { references: nextRefs },
    });
    if (!reply.ok) {
      this.notify(reply.message, 'error');
      return;
    }
    this.setState({ kind: 'song', song: reply.state, location: this.state.location });
  }

  private async saveNewTab(): Promise<void> {
    if (this.state?.kind !== 'song' || !this.state.song.song) return;
    const name = this.querySelector<HTMLInputElement>('#songs-tab-name')?.value.trim() ?? '';
    const bars = this.querySelector<HTMLInputElement>('#songs-tab-bars')?.value.trim() ?? '';
    const ascii = this.querySelector<HTMLTextAreaElement>('#songs-tab-ascii')?.value.trim() ?? '';
    if (!name || !ascii) {
      this.notify('Tab name and ASCII content are required.', 'error');
      return;
    }
    const nextTabs = [
      ...(this.state.song.song.tabs ?? []),
      {
        id: `tab-${Date.now().toString(36)}`,
        name,
        ...(bars ? { bars } : {}),
        key: this.liveKey || this.state.song.song.my_key,
        ascii,
      },
    ];
    const reply = await requestOp<SongsElementOps, 'update-song'>(this, {
      type: 'update-song',
      slug: this.state.song.slug,
      patch: { tabs: nextTabs },
    });
    if (!reply.ok) {
      this.notify(reply.message, 'error');
      return;
    }
    this.addingTab = false;
    this.setState({ kind: 'song', song: reply.state, location: this.state.location });
  }

  private async updateCapCounter(id: string, value: number): Promise<void> {
    if (this.state?.kind !== 'song' || !id) return;
    const reply = await requestOp<SongsElementOps, 'update-song-capabilities'>(this, {
      type: 'update-song-capabilities',
      slug: this.state.song.slug,
      setCounter: { id, value },
    });
    if (reply.ok) {
      this.setState({ kind: 'song', song: reply.state, location: this.state.location });
    }
  }

  private async toggleCapItem(id: string, done: boolean): Promise<void> {
    if (this.state?.kind !== 'song' || !id) return;
    const reply = await requestOp<SongsElementOps, 'update-song-capabilities'>(this, {
      type: 'update-song-capabilities',
      slug: this.state.song.slug,
      toggle: { id, done },
    });
    if (reply.ok) {
      this.setState({ kind: 'song', song: reply.state, location: this.state.location });
    }
  }
}

defineElement('spl-songs-view', SongsView);

declare global {
  interface HTMLElementTagNameMap {
    'spl-songs-view': SongsView;
  }
}
