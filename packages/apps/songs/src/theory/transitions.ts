/**
 * Cross-song Pareto chord frequency and shared 2/3/4-chord transition analyzer.
 * Operates over songs transposed to their `my_key`, supporting 3 match levels
 * (`exact`, `altered`, `family`), harmonic-rhythm filtering (`all`, `slow`, `quick`),
 * and optional variation inclusion (`includeVariations`).
 */
import { resolveSongSections } from './chartParser.js';
import { CHORD_QUALITIES } from './chords.js';

import type {
  CanonicalChordQuality,
  ChordGravityItem,
  HarmonicRhythmFilter,
  ParsedChord,
  SharedTransition,
  SharedTransitionHit,
  SongFile,
  TransitionAnalysisResult,
  TransitionMatchLevel,
} from '../types.js';

export interface SongTransitionInput {
  slug: string;
  song: SongFile;
}

export interface TransitionAnalysisOptions {
  selectedSlugs?: readonly string[];
  span?: 2 | 3 | 4;
  matchLevel?: TransitionMatchLevel;
  harmonicRhythm?: HarmonicRhythmFilter;
  includeVariations?: boolean;
  /** Minimum distinct song/variation hits required (defaults to 2 for multi-song, 1 for single-song). */
  minHits?: number;
  unicode?: boolean;
}

interface FlatChordOccurrence {
  rootPc: number;
  quality: CanonicalChordQuality;
  bassPc: number | null;
  label: string;
  beats: number;
  useSharps: boolean;
}

/** Build the match key for one chord under the selected match level. */
export function chordMatchKey(
  chord: Pick<ParsedChord, 'rootPc' | 'quality'>,
  matchLevel: TransitionMatchLevel
): string {
  const def = CHORD_QUALITIES[chord.quality];
  if (matchLevel === 'exact') return `${chord.rootPc}:${chord.quality}`;
  if (matchLevel === 'altered') return `${chord.rootPc}:${def.altClass}`;
  return `${chord.rootPc}:${def.family}`;
}

/**
 * Flatten a song's resolved sections (in form order when declared, else section
 * declaration order) into a chord stream, expanding `%` repeat bars to the
 * previous bar's chords and collapsing consecutive identical `(rootPc, quality)`
 * chords while summing held beats.
 */
function flattenSongChords(
  song: SongFile,
  variationId?: string,
  unicode = false
): { all: FlatChordOccurrence[]; deduped: FlatChordOccurrence[] } {
  const resolved = resolveSongSections(song, { variationId, unicode });
  const sectionOrder =
    song.form && song.form.length > 0
      ? [...new Set(song.form)].filter((name) => name in resolved)
      : Object.keys(resolved);

  const all: FlatChordOccurrence[] = [];
  let prevBarChords: FlatChordOccurrence[] = [];

  for (const secName of sectionOrder) {
    const section = resolved[secName];
    if (!section) continue;
    for (const bar of section.bars) {
      const barChords: FlatChordOccurrence[] = [];
      for (const slot of bar.slots) {
        if (slot.kind === 'chord') {
          barChords.push({
            rootPc: slot.chord.rootPc,
            quality: slot.chord.quality,
            bassPc: slot.chord.bassPc,
            label: slot.label,
            beats: slot.beats,
            useSharps: slot.useSharps,
          });
        } else if (slot.kind === 'repeat-bar' && prevBarChords.length > 0) {
          for (const prev of prevBarChords) {
            barChords.push({ ...prev });
          }
        }
      }
      if (barChords.length > 0) {
        all.push(...barChords);
        prevBarChords = barChords;
      }
    }
  }

  const deduped: FlatChordOccurrence[] = [];
  for (const occ of all) {
    const last = deduped[deduped.length - 1];
    if (last && last.rootPc === occ.rootPc && last.quality === occ.quality) {
      last.beats += occ.beats;
    } else {
      deduped.push({ ...occ });
    }
  }

  return { all, deduped };
}

function passesHarmonicRhythm(
  slice: readonly FlatChordOccurrence[],
  filter: HarmonicRhythmFilter
): boolean {
  if (filter === 'all') return true;
  if (filter === 'quick') return slice.some((c) => c.beats <= 2);
  // 'slow': every chord lasts at least 3 beats (full bar in 3/4 or 4/4).
  return slice.every((c) => c.beats >= 3);
}

/**
 * Compute Pareto chord frequency and shared 2/3/4-chord transitions across
 * selected songs transposed into their `my_key`.
 */
export function analyzeTransitions(
  songs: readonly SongTransitionInput[],
  options: TransitionAnalysisOptions = {}
): TransitionAnalysisResult {
  const span = options.span ?? 4;
  const matchLevel = options.matchLevel ?? 'exact';
  const harmonicRhythm = options.harmonicRhythm ?? 'all';
  const includeVariations = options.includeVariations ?? true;
  const unicode = options.unicode ?? false;

  const selectedSet = options.selectedSlugs ? new Set(options.selectedSlugs) : null;
  const focusSongs = selectedSet
    ? songs.filter((entry) => selectedSet.has(entry.slug))
    : [...songs];

  const minHits = options.minHits ?? (focusSongs.length <= 1 ? 1 : 2);

  const gravityMap = new Map<
    string,
    {
      key: string;
      rootPc: number;
      quality: CanonicalChordQuality;
      label: string;
      count: number;
      songs: Set<string>;
    }
  >();

  const transitionMap = new Map<
    string,
    {
      signature: string;
      chords: FlatChordOccurrence[];
      count: number;
      hits: Map<string, SharedTransitionHit>;
    }
  >();

  for (const { slug, song } of focusSongs) {
    const variationIds: Array<string | undefined> = [undefined];
    if (includeVariations && song.variations) {
      for (const vid of Object.keys(song.variations)) {
        variationIds.push(vid);
      }
    }

    for (const vid of variationIds) {
      const { all, deduped } = flattenSongChords(song, vid, unicode);
      const isVariation = vid !== undefined;
      const effectiveVarId = vid ?? 'base';

      if (!isVariation) {
        for (const c of all) {
          const gk = chordMatchKey(c, matchLevel);
          let entry = gravityMap.get(gk);
          if (!entry) {
            entry = {
              key: gk,
              rootPc: c.rootPc,
              quality: c.quality,
              label: c.label,
              count: 0,
              songs: new Set(),
            };
            gravityMap.set(gk, entry);
          }
          entry.count += 1;
          entry.songs.add(slug);
        }
      }

      for (let i = 0; i <= deduped.length - span; i += 1) {
        const slice = deduped.slice(i, i + span);
        if (!passesHarmonicRhythm(slice, harmonicRhythm)) continue;
        const signature = slice.map((c) => chordMatchKey(c, matchLevel)).join('|');
        let tr = transitionMap.get(signature);
        if (!tr) {
          tr = {
            signature,
            chords: slice.map((c) => ({ ...c })),
            count: 0,
            hits: new Map(),
          };
          transitionMap.set(signature, tr);
        }
        tr.count += 1;
        const hitKey = `${slug}:${effectiveVarId}`;
        if (!tr.hits.has(hitKey)) {
          tr.hits.set(hitKey, {
            songSlug: slug,
            songTitle: song.title,
            myKey: song.my_key,
            variationId: effectiveVarId,
            isVariation,
          });
        }
      }
    }
  }

  const gravity: ChordGravityItem[] = [...gravityMap.values()]
    .map((g) => ({
      key: g.key,
      rootPc: g.rootPc,
      quality: g.quality,
      label: g.label,
      count: g.count,
      songSlugs: [...g.songs].sort(),
    }))
    .sort(
      (a, b) =>
        b.songSlugs.length - a.songSlugs.length ||
        b.count - a.count ||
        a.label.localeCompare(b.label)
    );

  const transitions: SharedTransition[] = [...transitionMap.values()]
    .filter((tr) => tr.hits.size >= minHits)
    .map((tr) => ({
      signature: tr.signature,
      chords: tr.chords,
      count: tr.count,
      hits: [...tr.hits.values()],
    }))
    .sort(
      (a, b) =>
        b.hits.length - a.hits.length || b.count - a.count || a.signature.localeCompare(b.signature)
    );

  return { gravity, transitions };
}

/** Find all repertoire songs whose transposed changes contain `sequence`. */
export function findSongsMatchingSequence(
  songs: readonly SongTransitionInput[],
  sequence: readonly Pick<ParsedChord, 'rootPc' | 'quality'>[],
  matchLevel: TransitionMatchLevel = 'exact'
): Array<{ slug: string; title: string; myKey: string }> {
  if (sequence.length === 0) return [];
  const targetSig = sequence.map((c) => chordMatchKey(c, matchLevel)).join('|');
  const matches: Array<{ slug: string; title: string; myKey: string }> = [];

  for (const { slug, song } of songs) {
    const { deduped } = flattenSongChords(song);
    for (let i = 0; i <= deduped.length - sequence.length; i += 1) {
      const sig = deduped
        .slice(i, i + sequence.length)
        .map((c) => chordMatchKey(c, matchLevel))
        .join('|');
      if (sig === targetSig) {
        matches.push({ slug, title: song.title, myKey: song.my_key });
        break;
      }
    }
  }

  return matches;
}
