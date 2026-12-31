/// <reference lib="dom" />
/**
 * Renderers and helpers for the **Exercises** tab:
 * - Transitions (Focus Songs + inline per-song `my_key` transposition, Pareto
 *   High-Frequency Locations gravity strip, Include Variations toggle, 3-level
 *   match, pace filter, 2/3/4 span, and `Pre-fill Switch Drills →` handoff)
 * - Switch Drills (editable variable-length chord-chip sequence builder,
 *   templates, live cross-song `"Appears in:"` badges, Stay in Zone stacked
 *   fret-zone rows, `Shift → Switch` alternating mode, Voicing/Arp/Scale layer
 *   toggles, voicing group override, 4-mode Display selector with exact `1·3·5`
 *   coloring, matching Licks, and `Log in Practice →` handoff)
 * - Licks Bank (filterable turnaround/cadence bank with one-click pre-fill
 *   into Switch Drills)
 */
import { html } from '@stillpointlab/common-format/html';

import { resolveSongSections } from '../theory/chartParser.js';
import {
  CHORD_QUALITIES,
  formatChord,
  functioningTriadIntervals,
  parseChordSymbol,
} from '../theory/chords.js';
import {
  pickBestVoicingForZone,
  placeLibraryVoicing,
  projectNoteSetOnFretboard,
  resolveFretWindow,
  solveCloseTriadGrip,
} from '../theory/fretboard.js';
import { parseKey, prettyAccidentals, transposePc } from '../theory/pitch.js';
import { analyzeTransitions, findSongsMatchingSequence } from '../theory/transitions.js';

import { renderVerticalFretboardSvg } from './svg.js';

import type { SongTransitionInput } from '../theory/transitions.js';
import type {
  CanonicalChordQuality,
  FretZoneKey,
  FretboardPoint,
  GuitarStringNumber,
  HarmonicRhythmFilter,
  LibraryLick,
  LibraryNoteSet,
  LibraryVoicing,
  SharedSongsSongSummary,
  SharedTransition,
  SongFile,
  SongsVoicingCategory,
  TransitionMatchLevel,
} from '../types.js';
import type { SongsDisplayMode, SwitchDrillChord, SwitchDrillPattern } from './types.js';
import type { SafeHtml } from '@stillpointlab/common-format/html';

export const DRILL_ZONE_ORDER: readonly FretZoneKey[] = ['0-4', '4-7', '7-10', '9-12'];

export const DRILL_ZONE_LABELS: Readonly<Record<FretZoneKey, string>> = {
  '0-4': 'Frets 1–4',
  '4-7': 'Frets 4–7',
  '7-10': 'Frets 7–10',
  '9-12': 'Frets 9–12',
};

export const DRILL_ZONE_SHORT: Readonly<Record<FretZoneKey, string>> = {
  '0-4': '1–4',
  '4-7': '4–7',
  '7-10': '7–10',
  '9-12': '9–12',
};

export const MAJOR_TRANSPOSE_KEYS = [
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
] as const;

export const MINOR_TRANSPOSE_KEYS = [
  'Cm',
  'C#m',
  'Dm',
  'Ebm',
  'Em',
  'Fm',
  'F#m',
  'Gm',
  'Abm',
  'Am',
  'Bbm',
  'Bm',
] as const;

export const SWITCH_DRILL_TEMPLATES: readonly { label: string; value: string }[] = [
  { label: 'vi–ii–V–I (C)', value: 'Am7 Dm7 G7 Cmaj7' },
  { label: 'Minor ii–V–i (Am)', value: 'Bm7b5 E7b9 Am7' },
  { label: 'Rhythm Turnaround (C)', value: 'Cmaj7 A7b9 Dm7 G7' },
  { label: '6-Chord Cycle (Am/C)', value: 'Dm7 G7 Cmaj7 Fmaj7 Bm7b5 E7b9' },
];

export interface TransitionsUiState {
  selectedSlugs: ReadonlySet<string>;
  keyOverrides: Readonly<Record<string, string>>;
  includeVariations: boolean;
  matchLevel: TransitionMatchLevel;
  pace: HarmonicRhythmFilter;
  span: 2 | 3 | 4;
}

export interface SwitchDrillsUiState {
  chords: readonly SwitchDrillChord[];
  originLabel: string;
  pattern: SwitchDrillPattern;
  showVoicing: boolean;
  showArp: boolean;
  showScale: boolean;
  /** `'song'`, `'cat:<id>'`, or `'voicing:<id>'`. */
  voicingGroup: string;
  displayMode: SongsDisplayMode;
  activeZones: ReadonlySet<FretZoneKey>;
}

export interface LicksBankUiState {
  tag: string;
  key: string;
  search: string;
}

function parseStringSet(
  spec?: string
): readonly [GuitarStringNumber, GuitarStringNumber, GuitarStringNumber] {
  if (spec === '2-3-4') return [2, 3, 4];
  if (spec === '3-4-5') return [3, 4, 5];
  if (spec === '4-5-6') return [4, 5, 6];
  return [1, 2, 3];
}

/** Build a default SwitchDrillChord from a chord symbol string, or `null` if invalid. */
export function chordTokenToDrillChord(token: string, useSharps = false): SwitchDrillChord | null {
  const parsed = parseChordSymbol(token);
  if (!parsed) return null;
  const def = CHORD_QUALITIES[parsed.quality];
  return {
    rootPc: parsed.rootPc,
    quality: parsed.quality,
    bassPc: parsed.bassPc,
    useSharps,
    arpId: def.defaultArp,
    scaleId: def.defaultScale,
  };
}

/** Parse a progression string (`"Am7 -> Dm7 -> G7 -> Cmaj7"` or `"Dm7 G7 Cmaj7"`) into drill chords. */
export function parseProgressionToDrillChords(raw: string, useSharps = false): SwitchDrillChord[] {
  const tokens = raw
    .replace(/→|->|\||,/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const out: SwitchDrillChord[] = [];
  for (const tok of tokens) {
    const chord = chordTokenToDrillChord(tok, useSharps);
    if (chord) out.push(chord);
  }
  return out;
}

/** Format a Switch Drills chord sequence as `"Am7 → Dm7 → G7 → Cmaj7"`. */
export function formatSwitchSequence(chords: readonly SwitchDrillChord[]): string {
  return chords.map((c) => formatChord(c, { useSharps: c.useSharps, unicode: true })).join(' → ');
}

/** Build `SongTransitionInput[]` applying inline per-song `my_key` overrides. */
export function buildEffectiveSongInputs(
  songs: readonly SharedSongsSongSummary[],
  keyOverrides: Readonly<Record<string, string>>
): SongTransitionInput[] {
  const out: SongTransitionInput[] = [];
  for (const summary of songs) {
    if (!summary.song) continue;
    const overrideKey = keyOverrides[summary.slug];
    const song: SongFile =
      overrideKey && overrideKey !== summary.song.my_key
        ? { ...summary.song, my_key: overrideKey }
        : summary.song;
    out.push({ slug: summary.slug, song });
  }
  return out;
}

/**
 * Derive song-specific voicing, arpeggio, and scale IDs for a chord from a
 * song's first arrangement (checking slot overrides first, then arrangement defaults).
 */
export function deriveSongChordConfig(
  song: SongFile | undefined,
  chord: {
    rootPc: number;
    quality: CanonicalChordQuality;
    bassPc: number | null;
    useSharps: boolean;
  }
): SwitchDrillChord {
  const def = CHORD_QUALITIES[chord.quality];
  let voicingId: string | undefined;
  let voicingCategory: string | undefined;
  let stringSet: string | undefined;
  let arpId = def.defaultArp;
  let scaleId = def.defaultScale;

  if (song) {
    const firstArr = Object.values(song.arrangements ?? {})[0];
    if (firstArr) {
      voicingId = firstArr.defaults.voicing_id;
      voicingCategory = firstArr.defaults.voicing_category;
      stringSet = firstArr.defaults.string_set;

      if (firstArr.slots && Object.keys(firstArr.slots).length > 0) {
        const resolved = resolveSongSections(song, { variationId: firstArr.variation });
        outer: for (const sec of Object.values(resolved)) {
          for (const bar of sec.bars) {
            for (const slot of bar.slots) {
              if (
                slot.kind === 'chord' &&
                slot.chord.rootPc === chord.rootPc &&
                slot.chord.quality === chord.quality
              ) {
                const ov = firstArr.slots[slot.slotId];
                if (ov) {
                  if (ov.voicing) voicingId = ov.voicing;
                  if (ov.arpeggio) arpId = ov.arpeggio;
                  if (ov.scale) scaleId = ov.scale;
                  break outer;
                }
              }
            }
          }
        }
      }
    }
  }

  return {
    rootPc: chord.rootPc,
    quality: chord.quality,
    bassPc: chord.bassPc,
    useSharps: chord.useSharps,
    ...(voicingId ? { voicingId } : {}),
    ...(voicingCategory ? { voicingCategory } : {}),
    ...(stringSet ? { stringSet } : {}),
    arpId,
    scaleId,
  };
}

/** Convert a `SharedTransition` into Switch Drills chords with song-derived voicing/arp/scale. */
export function transitionToSwitchChords(
  transition: SharedTransition,
  effectiveSongs: readonly SongTransitionInput[]
): { chords: SwitchDrillChord[]; originLabel: string } {
  const firstHit = transition.hits[0];
  const sampleSong = firstHit
    ? effectiveSongs.find((s) => s.slug === firstHit.songSlug)?.song
    : undefined;
  const chords = transition.chords.map((c) => deriveSongChordConfig(sampleSong, c));
  const originLabel = firstHit
    ? `Pre-filled from ${firstHit.songTitle}`
    : 'Pre-filled from Transitions';
  return { chords, originLabel };
}

interface ResolvedDrillLayers {
  fgPoints: FretboardPoint[];
  bgPoints: FretboardPoint[];
  minFret: number;
  maxFret: number;
  voicingLabel: string;
}

function resolveDrillLayers(
  chord: SwitchDrillChord,
  zone: FretZoneKey,
  opts: {
    voicings: readonly LibraryVoicing[];
    noteSets: readonly LibraryNoteSet[];
    voicingGroup: string;
    showVoicing: boolean;
    showArp: boolean;
    showScale: boolean;
  }
): ResolvedDrillLayers {
  const [zoneMin, zoneMax] = resolveFretWindow(zone);
  const stringSet = parseStringSet(chord.stringSet);
  let solvedVoicing:
    { points: FretboardPoint[]; minFret: number; maxFret: number; label: string } | undefined;

  const placeSpecific = (v: LibraryVoicing | undefined) => {
    if (!v) return undefined;
    const placed = placeLibraryVoicing(v, chord.rootPc, zone, chord.useSharps);
    return {
      points: placed.points,
      minFret: placed.minFret,
      maxFret: placed.maxFret,
      label: v.name,
    };
  };

  if (opts.voicingGroup.startsWith('voicing:')) {
    const id = opts.voicingGroup.slice('voicing:'.length);
    solvedVoicing = placeSpecific(opts.voicings.find((v) => v.id === id));
  } else if (opts.voicingGroup.startsWith('cat:')) {
    const cat = opts.voicingGroup.slice('cat:'.length);
    const picked = pickBestVoicingForZone(opts.voicings, chord, zone, {
      category: cat,
      stringSet,
      useSharps: chord.useSharps,
      allowTriadFallback: cat === 'triad',
    });
    if (picked) {
      solvedVoicing = {
        points: picked.solved.points,
        minFret: picked.solved.minFret,
        maxFret: picked.solved.maxFret,
        label: picked.voicing?.name ?? picked.solved.voicingName,
      };
    }
  } else {
    // 'song' arrangement default
    if (chord.voicingId) {
      solvedVoicing = placeSpecific(opts.voicings.find((v) => v.id === chord.voicingId));
    }
    if (!solvedVoicing) {
      const cat = chord.voicingCategory;
      const picked = pickBestVoicingForZone(opts.voicings, chord, zone, {
        ...(cat ? { category: cat } : {}),
        stringSet,
        useSharps: chord.useSharps,
        allowTriadFallback: !cat || cat === 'triad',
      });
      if (picked) {
        solvedVoicing = {
          points: picked.solved.points,
          minFret: picked.solved.minFret,
          maxFret: picked.solved.maxFret,
          label: picked.voicing?.name ?? picked.solved.voicingName,
        };
      }
    }
  }

  let voicingPoints: FretboardPoint[] = [];
  let minFret = zoneMin;
  let maxFret = zoneMax;
  let voicingLabel = 'Close Triad';

  if (solvedVoicing) {
    voicingPoints = solvedVoicing.points;
    minFret = solvedVoicing.minFret;
    maxFret = solvedVoicing.maxFret;
    voicingLabel = solvedVoicing.label;
  } else {
    const [r, t, f] = functioningTriadIntervals(chord.quality);
    const triadPcs: readonly [number, number, number] = [
      transposePc(chord.rootPc, r),
      transposePc(chord.rootPc, t),
      transposePc(chord.rootPc, f),
    ];
    const solved = solveCloseTriadGrip(triadPcs, stringSet, zone, chord.rootPc, chord.useSharps);
    if (solved) {
      voicingPoints = solved.points;
      minFret = solved.minFret;
      maxFret = solved.maxFret;
      voicingLabel = solved.voicingName;
    }
  }

  const hasOverlay = opts.showArp || opts.showScale;
  const outOfZone = Math.max(0, zoneMin - minFret) + Math.max(0, maxFret - zoneMax);
  // Keep compact voicing-only boxes (Transitions) and far-away forced single voicings
  // tightly cropped to their own frets rather than stretching blank frets from the zone.
  const winMin = hasOverlay && outOfZone <= 2 ? Math.min(zoneMin, minFret) : minFret;
  const winMax = hasOverlay && outOfZone <= 2 ? Math.max(zoneMax, maxFret) : maxFret;
  const overlayWin: readonly [number, number] = [Math.max(0, winMin), Math.max(winMin + 3, winMax)];

  const bgPoints: FretboardPoint[] = [];
  if (opts.showScale) {
    const scaleSet =
      opts.noteSets.find((n) => n.id === chord.scaleId) ??
      opts.noteSets.find((n) => n.id === CHORD_QUALITIES[chord.quality].defaultScale);
    if (scaleSet) {
      bgPoints.push(
        ...projectNoteSetOnFretboard(scaleSet, chord.rootPc, overlayWin, {
          useSharps: chord.useSharps,
        })
      );
    }
  }
  if (opts.showArp) {
    const arpSet =
      opts.noteSets.find((n) => n.id === chord.arpId) ??
      opts.noteSets.find((n) => n.id === CHORD_QUALITIES[chord.quality].defaultArp);
    if (arpSet) {
      bgPoints.push(
        ...projectNoteSetOnFretboard(arpSet, chord.rootPc, overlayWin, {
          useSharps: chord.useSharps,
        })
      );
    }
  }

  return {
    fgPoints: opts.showVoicing ? voicingPoints : [],
    bgPoints,
    minFret: winMin,
    maxFret: winMax,
    voicingLabel,
  };
}

/** Find licks from `library/licks.yaml` relevant to the active Switch Drills sequence. */
export function findMatchingLicks(
  licks: readonly LibraryLick[],
  chords: readonly SwitchDrillChord[]
): LibraryLick[] {
  if (licks.length === 0 || chords.length === 0) return [];
  const activeQualities = new Set<string>(chords.map((c) => c.quality));
  const activeFamilies = new Set<string>(chords.map((c) => CHORD_QUALITIES[c.quality].family));

  const scored: Array<{ lick: LibraryLick; score: number }> = [];
  for (const lick of licks) {
    let score = 0;
    for (const mq of lick.match_qualities ?? []) {
      if (activeQualities.has(mq)) score += 3;
      else if (activeFamilies.has(mq)) score += 1;
    }
    const progChords = parseProgressionToDrillChords(lick.progression);
    for (const pc of progChords) {
      if (activeQualities.has(pc.quality)) score += 2;
      else if (activeFamilies.has(CHORD_QUALITIES[pc.quality].family)) score += 1;
    }
    if (score > 0) scored.push({ lick, score });
  }

  scored.sort((a, b) => b.score - a.score || a.lick.name.localeCompare(b.lick.name));
  return scored.slice(0, 4).map((s) => s.lick);
}

// ---- 1. Exercises -> Transitions -------------------------------------------

export function renderExercisesTransitions(ctx: {
  songs: readonly SharedSongsSongSummary[];
  voicings: readonly LibraryVoicing[];
  noteSets: readonly LibraryNoteSet[];
  ui: TransitionsUiState;
}): { html: SafeHtml; transitions: SharedTransition[]; effectiveSongs: SongTransitionInput[] } {
  const { songs, voicings, noteSets, ui } = ctx;
  const effectiveSongs = buildEffectiveSongInputs(songs, ui.keyOverrides);
  const selectedSlugs = [...ui.selectedSlugs].filter((slug) =>
    effectiveSongs.some((s) => s.slug === slug)
  );
  const analysis = analyzeTransitions(effectiveSongs, {
    selectedSlugs,
    span: ui.span,
    matchLevel: ui.matchLevel,
    harmonicRhythm: ui.pace,
    includeVariations: ui.includeVariations,
    unicode: true,
  });

  const allSelected = effectiveSongs.length > 0 && selectedSlugs.length === effectiveSongs.length;

  const view = html`<div class="songs-ex-stack">
    <section class="songs-panel songs-ex-pad">
      <div class="songs-ex-head-row">
        <div>
          <strong>High-Frequency Locations</strong>
          <span class="songs-muted"> Pareto gravity across selected focus songs</span>
        </div>
        <label class="songs-check-label">
          <input
            type="checkbox"
            data-change="ex-tr-inc-vars"
            ${ui.includeVariations ? 'checked' : ''}
          />
          <span>Include Variations (Pass 2/3)</span>
        </label>
      </div>
      <div class="songs-gravity-grid">
        ${
          analysis.gravity.length === 0
            ? html`<p class="songs-muted">Select at least one song to see top chord gravity.</p>`
            : analysis.gravity.slice(0, 6).map(
                (item) => html`<div class="songs-gravity-card">
                  <div class="songs-gravity-chord">${item.label}</div>
                  <div class="songs-muted">
                    ${item.songSlugs.length} ${item.songSlugs.length === 1 ? 'song' : 'songs'} ·
                    ${item.count}×
                  </div>
                </div>`
              )
        }
      </div>
    </section>

    <div class="songs-tr-layout">
      <section class="songs-panel songs-section-panel">
        <div class="songs-section-head">
          <span class="songs-section-title">
            Focus Songs <span class="songs-muted">(${selectedSlugs.length}/${effectiveSongs.length})</span>
          </span>
          <button type="button" class="songs-btn" data-action="ex-tr-select-all">
            ${allSelected ? 'None' : 'All'}
          </button>
        </div>
        <div class="songs-tr-song-list">
          ${
            songs.length === 0
              ? html`<p class="songs-muted songs-ex-pad">No songs in repertoire yet.</p>`
              : songs.map((s) => {
                  const checked = ui.selectedSlugs.has(s.slug);
                  const currentKey = ui.keyOverrides[s.slug] ?? s.myKey;
                  const isMinor = parseKey(s.sheetKey).isMinor;
                  const keyChoices: readonly string[] = isMinor
                    ? MINOR_TRANSPOSE_KEYS
                    : MAJOR_TRANSPOSE_KEYS;
                  const options = keyChoices.includes(currentKey)
                    ? keyChoices
                    : [currentKey, ...keyChoices];
                  return html`<div class="songs-tr-song-row" data-checked="${checked}">
                    <label class="songs-tr-song-label">
                      <input
                        type="checkbox"
                        data-change="ex-tr-song-cb"
                        data-slug="${s.slug}"
                        ${checked ? 'checked' : ''}
                        ${!s.song ? 'disabled' : ''}
                      />
                      <span class="songs-tr-song-name">${s.title}</span>
                    </label>
                    <select
                      class="songs-select"
                      data-change="ex-tr-song-key"
                      data-slug="${s.slug}"
                      aria-label="My key for ${s.title}"
                      ${!s.song ? 'disabled' : ''}
                    >
                      ${options.map(
                        (k) =>
                          html`<option value="${k}" ${k === currentKey ? 'selected' : ''}>${prettyAccidentals(k)}</option>`
                      )}
                    </select>
                  </div>`;
                })
          }
        </div>
      </section>

      <div class="songs-ex-stack">
        <section class="songs-panel songs-tr-toolbar">
          <div class="songs-control-group">
            <span>Match</span>
            <span class="songs-seg">
              <button
                type="button"
                class="songs-btn"
                data-action="ex-tr-match"
                data-match="exact"
                data-active="${ui.matchLevel === 'exact'}"
              >Exact</button>
              <button
                type="button"
                class="songs-btn"
                data-action="ex-tr-match"
                data-match="altered"
                data-active="${ui.matchLevel === 'altered'}"
              >Altered vs Nat</button>
              <button
                type="button"
                class="songs-btn"
                data-action="ex-tr-match"
                data-match="family"
                data-active="${ui.matchLevel === 'family'}"
              >Family</button>
            </span>
          </div>
          <div class="songs-control-group">
            <span>Pace</span>
            <span class="songs-seg">
              <button
                type="button"
                class="songs-btn"
                data-action="ex-tr-pace"
                data-pace="all"
                data-active="${ui.pace === 'all'}"
              >All</button>
              <button
                type="button"
                class="songs-btn"
                data-action="ex-tr-pace"
                data-pace="slow"
                data-active="${ui.pace === 'slow'}"
              >1 Bar+</button>
              <button
                type="button"
                class="songs-btn"
                data-action="ex-tr-pace"
                data-pace="quick"
                data-active="${ui.pace === 'quick'}"
              >2-Beat Quick</button>
            </span>
          </div>
          <div class="songs-control-group">
            <span>Span</span>
            <span class="songs-seg">
              ${([2, 3, 4] as const).map(
                (sp) =>
                  html`<button
                    type="button"
                    class="songs-btn"
                    data-action="ex-tr-span"
                    data-span="${sp}"
                    data-active="${ui.span === sp}"
                  >${sp}</button>`
              )}
            </span>
          </div>
        </section>

        <div class="songs-muted">
          ${
            analysis.transitions.length === 0
              ? 'No matching transitions for these filters. Try lowering Span, switching Match to Family, or transposing songs to a shared key.'
              : `${Math.min(analysis.transitions.length, 12)} shared ${ui.span}-chord transition${analysis.transitions.length === 1 ? '' : 's'}:`
          }
        </div>

        ${analysis.transitions.slice(0, 12).map((tr, idx) => {
          const { chords } = transitionToSwitchChords(tr, effectiveSongs);
          return html`<article class="songs-panel songs-ex-pad songs-tr-card" data-transition-idx="${idx}">
            <div class="songs-ex-head-row">
              <span class="songs-badge">${tr.hits.length} ${tr.hits.length === 1 ? 'occurrence' : 'occurrences'} · ${tr.count}×</span>
              <button
                type="button"
                class="songs-btn songs-btn-primary"
                data-action="ex-tr-prefill"
                data-tr-idx="${idx}"
              >Pre-fill Switch Drills →</button>
            </div>
            <div class="songs-tr-chord-strip">
              ${chords.map((c, ci) => {
                const layers = resolveDrillLayers(c, '4-7', {
                  voicings,
                  noteSets,
                  voicingGroup: 'song',
                  showVoicing: true,
                  showArp: false,
                  showScale: false,
                });
                const label = formatChord(c, { useSharps: c.useSharps, unicode: true });
                return html`<div class="songs-tr-chord-step">
                  <div class="songs-tr-chord-box">
                    <span class="songs-chord-name">${label}</span>
                    ${renderVerticalFretboardSvg(layers.fgPoints, layers.minFret, layers.maxFret, {
                      compact: true,
                      zoom: 's',
                      quality: c.quality,
                    })}
                  </div>
                  ${ci < chords.length - 1 ? html`<span class="songs-muted">→</span>` : ''}
                </div>`;
              })}
            </div>
            <div class="songs-tags">
              ${tr.hits.map(
                (hit) =>
                  html`<span class="songs-badge">${hit.songTitle} (${prettyAccidentals(hit.myKey)}${hit.isVariation ? ' · var' : ''})</span>`
              )}
            </div>
          </article>`;
        })}
      </div>
    </div>
  </div>`;

  return { html: view, transitions: analysis.transitions, effectiveSongs };
}

// ---- 2. Exercises -> Switch Drills -----------------------------------------

export function renderExercisesSwitchDrills(ctx: {
  songs: readonly SharedSongsSongSummary[];
  keyOverrides: Readonly<Record<string, string>>;
  voicings: readonly LibraryVoicing[];
  noteSets: readonly LibraryNoteSet[];
  licks: readonly LibraryLick[];
  categories: readonly SongsVoicingCategory[];
  ui: SwitchDrillsUiState;
}): SafeHtml {
  const { songs, keyOverrides, voicings, noteSets, licks, categories, ui } = ctx;
  const effectiveSongs = buildEffectiveSongInputs(songs, keyOverrides);
  const matchingSongs = findSongsMatchingSequence(effectiveSongs, ui.chords, 'exact');
  const matchingLicks = findMatchingLicks(licks, ui.chords);

  const renderBoard = (): SafeHtml => {
    if (ui.chords.length === 0) {
      return html`<section class="songs-panel songs-placeholder">
        <p>Add a chord above or pick a template to start drilling.</p>
      </section>`;
    }

    if (ui.pattern === 'stay') {
      const checkedZones = DRILL_ZONE_ORDER.filter((z) => ui.activeZones.has(z));
      if (checkedZones.length === 0) {
        return html`<section class="songs-panel songs-placeholder">
          <p>Select at least one fret zone row (1–4, 4–7, 7–10, 9–12) above.</p>
        </section>`;
      }

      return html`<div class="songs-ex-stack">
        ${checkedZones.map((zoneKey) => {
          const [zLo, zHi] = resolveFretWindow(zoneKey);
          const computed = ui.chords.map((c) =>
            resolveDrillLayers(c, zoneKey, {
              voicings,
              noteSets,
              voicingGroup: ui.voicingGroup,
              showVoicing: ui.showVoicing,
              showArp: ui.showArp,
              showScale: ui.showScale,
            })
          );
          const inZoneLayers = computed.filter(
            (x) => Math.max(0, zLo - x.minFret) + Math.max(0, x.maxFret - zHi) <= 2
          );
          const gMin = Math.min(zLo, ...inZoneLayers.map((x) => x.minFret));
          const gMax = Math.max(zHi, ...inZoneLayers.map((x) => x.maxFret));

          return html`<section class="songs-panel songs-section-panel songs-drill-zone-row" data-zone-row="${zoneKey}">
            <div class="songs-section-head">
              <strong class="songs-mono">${DRILL_ZONE_LABELS[zoneKey]}</strong>
              <span class="songs-muted">All ${ui.chords.length} ${ui.chords.length === 1 ? 'chord' : 'chords'} in place</span>
            </div>
            <div class="songs-drill-row-scroll">
              <div class="songs-drill-row-strip">
                ${ui.chords.map((chord, idx) => {
                  const layer = computed[idx]!;
                  const isInZone =
                    Math.max(0, zLo - layer.minFret) + Math.max(0, layer.maxFret - zHi) <= 2;
                  const cardMin = isInZone ? gMin : layer.minFret;
                  const cardMax = isInZone ? gMax : layer.maxFret;
                  const label = formatChord(chord, { useSharps: chord.useSharps, unicode: true });
                  return html`<div class="songs-drill-step-wrap">
                    <div class="songs-drill-card">
                      <div class="songs-chord-name">${label}</div>
                      ${renderVerticalFretboardSvg(layer.fgPoints, cardMin, cardMax, {
                        compact: false,
                        displayMode: ui.displayMode,
                        quality: chord.quality,
                        bgPoints: layer.bgPoints,
                      })}
                      <span class="songs-slot-meta">${layer.voicingLabel}</span>
                    </div>
                    ${idx < ui.chords.length - 1 ? html`<span class="songs-drill-arrow">→</span>` : ''}
                  </div>`;
                })}
              </div>
            </div>
          </section>`;
        })}
      </div>`;
    }

    // Shift -> Switch alternating mode
    const steps: Array<{
      kind: 'Start' | 'Shift →' | 'Switch';
      chord: SwitchDrillChord;
      zone: FretZoneKey;
    }> = [];
    let zIdx = 0;
    ui.chords.forEach((chord, idx) => {
      const zk = DRILL_ZONE_ORDER[zIdx % DRILL_ZONE_ORDER.length]!;
      steps.push({ kind: idx === 0 ? 'Start' : 'Switch', chord, zone: zk });
      if (idx < ui.chords.length - 1) {
        zIdx = (zIdx + 1) % DRILL_ZONE_ORDER.length;
        const nextZk = DRILL_ZONE_ORDER[zIdx]!;
        steps.push({ kind: 'Shift →', chord, zone: nextZk });
      }
    });

    return html`<section class="songs-panel songs-ex-pad songs-drill-shift-board" data-drill-mode="shift">
      <div class="songs-drill-row-scroll">
        <div class="songs-drill-row-strip">
          ${steps.map((st, idx) => {
            const layer = resolveDrillLayers(st.chord, st.zone, {
              voicings,
              noteSets,
              voicingGroup: ui.voicingGroup,
              showVoicing: ui.showVoicing,
              showArp: ui.showArp,
              showScale: ui.showScale,
            });
            const label = formatChord(st.chord, { useSharps: st.chord.useSharps, unicode: true });
            return html`<div class="songs-drill-card" data-shift-step="${idx + 1}">
              <span class="songs-badge">${idx + 1}. ${st.kind}</span>
              <div class="songs-chord-name">
                ${label} <span class="songs-muted songs-mono">(${DRILL_ZONE_SHORT[st.zone]})</span>
              </div>
              ${renderVerticalFretboardSvg(layer.fgPoints, layer.minFret, layer.maxFret, {
                compact: false,
                displayMode: ui.displayMode,
                quality: st.chord.quality,
                bgPoints: layer.bgPoints,
              })}
            </div>`;
          })}
        </div>
      </div>
    </section>`;
  };

  return html`<div class="songs-ex-stack">
    <section class="songs-panel songs-ex-pad songs-ex-stack">
      <div class="songs-ex-head-row">
        <div class="songs-chip-builder">
          <strong class="songs-control-label">Sequence</strong>
          <div class="songs-seq-chips">
            ${ui.chords.map((c, idx) => {
              const label = formatChord(c, { useSharps: c.useSharps, unicode: true });
              return html`<span class="songs-seq-chip" data-chip-idx="${idx}">
                <span class="songs-mono">${label}</span>
                <button
                  type="button"
                  class="songs-chip-del"
                  data-action="ex-sw-del-chip"
                  data-idx="${idx}"
                  aria-label="Remove ${label}"
                >×</button>
              </span>${idx < ui.chords.length - 1 ? html`<span class="songs-muted">→</span>` : ''}`;
            })}
          </div>
          <div class="songs-chip-add">
            <input
              id="songs-sw-add-input"
              type="text"
              class="songs-input songs-mono"
              placeholder="Add chord (e.g. Fmaj7)"
              data-key="ex-sw-add-input"
              aria-label="Add chord to sequence"
            />
            <button type="button" class="songs-btn songs-btn-dashed" data-action="ex-sw-add-chord">
              + Add
            </button>
          </div>
        </div>

        <div class="songs-topbar-actions">
          <button type="button" class="songs-btn" data-action="ex-sw-trans" data-delta="-1">
            −1 st
          </button>
          <button type="button" class="songs-btn" data-action="ex-sw-trans" data-delta="1">
            +1 st
          </button>
          <select class="songs-select" data-change="ex-sw-template" aria-label="Sequence template">
            <option value="">Templates…</option>
            ${SWITCH_DRILL_TEMPLATES.map(
              (tpl) => html`<option value="${tpl.value}">${tpl.label}</option>`
            )}
          </select>
        </div>
      </div>

      <div class="songs-sw-context-strip">
        <div class="songs-tags">
          <span class="songs-badge">${ui.originLabel}</span>
          <span class="songs-muted">Appears in:</span>
          ${
            matchingSongs.length > 0
              ? matchingSongs.map(
                  (m) =>
                    html`<span class="songs-badge songs-badge-strong">${m.title} (${prettyAccidentals(m.myKey)})</span>`
                )
              : html`<span class="songs-muted">Custom sequence</span>`
          }
        </div>
        <span class="songs-muted songs-mono"
          >${ui.chords.length} ${ui.chords.length === 1 ? 'chord' : 'chords'}</span
        >
      </div>
    </section>

    <section class="songs-panel songs-ex-pad songs-ex-stack">
      <div class="songs-ex-head-row">
        <div class="songs-topbar-actions">
          <span class="songs-control-group">
            <span>Pattern</span>
            <span class="songs-seg">
              <button
                type="button"
                class="songs-btn"
                data-action="ex-sw-pattern"
                data-pattern="stay"
                data-active="${ui.pattern === 'stay'}"
              >Stay in Zone (Rows)</button>
              <button
                type="button"
                class="songs-btn"
                data-action="ex-sw-pattern"
                data-pattern="shift"
                data-active="${ui.pattern === 'shift'}"
              >Shift → Switch</button>
            </span>
          </span>

          <span class="songs-control-group">
            <span>Layers</span>
            <label class="songs-btn songs-check-pill">
              <input
                type="checkbox"
                data-change="ex-sw-layer"
                data-layer="voicing"
                ${ui.showVoicing ? 'checked' : ''}
              />
              Voicing
            </label>
            <label class="songs-btn songs-check-pill">
              <input
                type="checkbox"
                data-change="ex-sw-layer"
                data-layer="arp"
                ${ui.showArp ? 'checked' : ''}
              />
              Arp
            </label>
            <label class="songs-btn songs-check-pill">
              <input
                type="checkbox"
                data-change="ex-sw-layer"
                data-layer="scale"
                ${ui.showScale ? 'checked' : ''}
              />
              Scale
            </label>
          </span>
        </div>

        <div class="songs-topbar-actions">
          <select
            class="songs-select"
            data-change="ex-sw-voicing-group"
            aria-label="Voicing group override"
          >
            <option value="song" ${ui.voicingGroup === 'song' ? 'selected' : ''}>
              Song Arrangement
            </option>
            ${categories.map(
              (cat) =>
                html`<option value="cat:${cat.id}" ${ui.voicingGroup === `cat:${cat.id}` ? 'selected' : ''}>Category: ${cat.label}</option>`
            )}
            ${voicings.map(
              (v) =>
                html`<option value="voicing:${v.id}" ${ui.voicingGroup === `voicing:${v.id}` ? 'selected' : ''}>${v.name}</option>`
            )}
          </select>
          <button type="button" class="songs-btn songs-btn-primary" data-action="ex-sw-log-practice">
            Log in Practice →
          </button>
        </div>
      </div>

      <div class="songs-sw-display-row">
        <div class="songs-topbar-actions">
          <span class="songs-control-group">
            <span>Display</span>
            <span class="songs-seg">
              <button
                type="button"
                class="songs-btn"
                data-action="ex-sw-display"
                data-mode="none"
                data-active="${ui.displayMode === 'none'}"
              >None</button>
              <button
                type="button"
                class="songs-btn"
                data-action="ex-sw-display"
                data-mode="note"
                data-active="${ui.displayMode === 'note'}"
              >Note</button>
              <button
                type="button"
                class="songs-btn"
                data-action="ex-sw-display"
                data-mode="interval"
                data-active="${ui.displayMode === 'interval'}"
              >Interval</button>
              <button
                type="button"
                class="songs-btn"
                data-action="ex-sw-display"
                data-mode="chord_tones"
                data-active="${ui.displayMode === 'chord_tones'}"
              >Chord Tones 1·3·5</button>
            </span>
          </span>

          <span class="songs-tone-legend" aria-label="Chord tone color legend">
            <span class="songs-legend-item"><span class="songs-legend-dot songs-legend-root"></span>1</span>
            <span class="songs-legend-item"><span class="songs-legend-dot songs-legend-third"></span>3</span>
            <span class="songs-legend-item"><span class="songs-legend-dot songs-legend-fifth"></span>5</span>
            <span class="songs-legend-item"><span class="songs-legend-dot songs-legend-ghost"></span>Ghost</span>
          </span>
        </div>

        ${
          ui.pattern === 'stay'
            ? html`<div class="songs-control-group">
                <span>Rows</span>
                ${DRILL_ZONE_ORDER.map(
                  (z) => html`<label class="songs-btn songs-check-pill">
                    <input
                      type="checkbox"
                      data-change="ex-sw-zone-row"
                      value="${z}"
                      ${ui.activeZones.has(z) ? 'checked' : ''}
                    />
                    ${DRILL_ZONE_SHORT[z]}
                  </label>`
                )}
              </div>`
            : ''
        }
      </div>
    </section>

    ${renderBoard()}

    <section class="songs-panel songs-ex-pad songs-ex-stack" data-matching-licks>
      <div class="songs-ex-head-row">
        <strong>Matching Licks</strong>
        <button type="button" class="songs-btn" data-action="ex-tab" data-tab="licks">
          All Licks →
        </button>
      </div>
      ${
        matchingLicks.length === 0
          ? html`<p class="songs-muted">
              ${
                licks.length === 0
                  ? 'No licks in library/licks.yaml yet. Click + Lick to add one.'
                  : 'No licks match the current chord qualities. Browse All Licks or add a new one.'
              }
            </p>`
          : html`<div class="songs-lick-grid songs-lick-grid-compact">
              ${matchingLicks.map(
                (l) => html`<article class="songs-lib-card">
                  <div class="songs-ex-head-row">
                    <strong>${l.name}</strong>
                    <span class="songs-muted songs-mono"
                      >${l.zone ? `${l.zone} · ` : ''}${prettyAccidentals(l.key)}</span
                    >
                  </div>
                  <div class="songs-tags">
                    <span class="songs-badge">${l.progression}</span>
                  </div>
                  <pre class="songs-tab-ascii">${l.ascii}</pre>
                </article>`
              )}
            </div>`
      }
    </section>
  </div>`;
}

// ---- 3. Exercises -> Licks Bank --------------------------------------------

export function renderExercisesLicksBank(ctx: {
  licks: readonly LibraryLick[];
  ui: LicksBankUiState;
}): SafeHtml {
  const { licks, ui } = ctx;
  const allTags = [...new Set(licks.flatMap((l) => l.tags ?? []))].sort();
  const allKeys = [...new Set(licks.map((l) => l.key))].sort();
  const q = ui.search.trim().toLowerCase();

  const filtered = licks.filter((l) => {
    if (ui.tag !== 'all' && !(l.tags ?? []).includes(ui.tag)) return false;
    if (ui.key !== 'all' && l.key !== ui.key) return false;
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

  return html`<div class="songs-ex-stack">
    <section class="songs-panel songs-filter-bar">
      <div class="songs-topbar-actions">
        <strong>Licks Bank</strong>
        <button
          type="button"
          class="songs-btn"
          data-action="ex-lick-tag"
          data-tag="all"
          data-active="${ui.tag === 'all'}"
        >All</button>
        ${allTags.map(
          (tag) =>
            html`<button
              type="button"
              class="songs-btn"
              data-action="ex-lick-tag"
              data-tag="${tag}"
              data-active="${ui.tag === tag}"
            >${tag}</button>`
        )}
      </div>

      <div class="songs-topbar-actions">
        <label class="songs-control-group">
          <span>Key</span>
          <select class="songs-select" data-change="ex-lick-key">
            <option value="all">All keys</option>
            ${allKeys.map(
              (k) =>
                html`<option value="${k}" ${k === ui.key ? 'selected' : ''}>${prettyAccidentals(k)}</option>`
            )}
          </select>
        </label>
        <input
          type="search"
          class="songs-input"
          placeholder="Search licks…"
          data-input="ex-lick-search"
          value="${ui.search}"
          aria-label="Search licks bank"
        />
        <button type="button" class="songs-btn songs-btn-dashed" data-action="open-add-lick">
          + Add Lick
        </button>
      </div>
    </section>

    <div class="songs-lick-grid songs-lick-grid-flush">
      ${
        filtered.length === 0
          ? html`<section class="songs-panel songs-placeholder">
              <p>
                ${
                  licks.length === 0
                    ? 'No licks saved yet. Click + Add Lick to add a turnaround or cadence.'
                    : 'No licks match these filters.'
                }
              </p>
            </section>`
          : filtered.map(
              (
                l
              ) => html`<article class="songs-panel songs-ex-pad songs-ex-stack" data-lick-card="${l.id}">
                <div class="songs-ex-head-row">
                  <div>
                    <strong>${l.name}</strong>
                    <span class="songs-muted">
                      · ${l.progression} (${l.zone ? `${l.zone}, ` : ''}Key ${prettyAccidentals(l.key)})
                    </span>
                  </div>
                  <button
                    type="button"
                    class="songs-btn songs-btn-primary"
                    data-action="ex-lick-prefill"
                    data-lick-id="${l.id}"
                  >Pre-fill Switch Drills →</button>
                </div>
                <div class="songs-tags">
                  ${(l.tags ?? []).map((t) => html`<span class="songs-badge">${t}</span>`)}
                </div>
                <pre class="songs-tab-ascii">${l.ascii}</pre>
              </article>`
            )
      }
    </div>
  </div>`;
}
