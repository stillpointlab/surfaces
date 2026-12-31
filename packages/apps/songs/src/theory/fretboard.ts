/**
 * Guitar fretboard geometry, movable & concrete voicing placement, close-voiced
 * 3-string triad solver (span <= 3 frets), and unified note-set projector.
 */
import { CHORD_QUALITIES, functioningTriadIntervals } from './chords.js';
import { normalizePc, noteNameForPc, parseKey, transposePc } from './pitch.js';

import type {
  CanonicalChordQuality,
  ConcreteLibraryVoicing,
  FretZoneKey,
  FretboardPoint,
  GuitarStringNumber,
  LibraryNoteSet,
  LibraryVoicing,
  MovableLibraryVoicing,
  SolvedVoicing,
} from '../types.js';

export interface GuitarStringInfo {
  string: GuitarStringNumber;
  name: string;
  openPc: number;
}

/** Standard EADGBE guitar strings indexed 1 (high e) through 6 (low E). */
export const GUITAR_STRINGS: readonly GuitarStringInfo[] = [
  { string: 1, name: 'e', openPc: 4 },
  { string: 2, name: 'B', openPc: 11 },
  { string: 3, name: 'G', openPc: 7 },
  { string: 4, name: 'D', openPc: 2 },
  { string: 5, name: 'A', openPc: 9 },
  { string: 6, name: 'E', openPc: 4 },
];

const STRING_BY_NUMBER: Readonly<Record<GuitarStringNumber, GuitarStringInfo>> = {
  1: GUITAR_STRINGS[0],
  2: GUITAR_STRINGS[1],
  3: GUITAR_STRINGS[2],
  4: GUITAR_STRINGS[3],
  5: GUITAR_STRINGS[4],
  6: GUITAR_STRINGS[5],
};

/** Standard practice fret zones. */
export const FRET_ZONES: Readonly<Record<FretZoneKey, readonly [number, number]>> = {
  '0-4': [0, 4],
  '4-7': [4, 7],
  '7-10': [7, 10],
  '9-12': [9, 12],
};

export function resolveFretWindow(
  zone: FretZoneKey | readonly [number, number]
): readonly [number, number] {
  return typeof zone === 'string' ? FRET_ZONES[zone] : zone;
}

/** Pitch class at `(string, fret)` in standard tuning. */
export function pitchClassAtFret(string: GuitarStringNumber, fret: number): number {
  return normalizePc(STRING_BY_NUMBER[string].openPc + fret);
}

const DEGREE_LABEL_TO_SEMITONES: Readonly<Record<string, number>> = {
  '1': 0,
  R: 0,
  b2: 1,
  b9: 1,
  '2': 2,
  '9': 2,
  b3: 3,
  '#9': 3,
  '3': 4,
  '4': 5,
  '11': 5,
  b5: 6,
  '#11': 6,
  '5': 7,
  '#5': 8,
  b6: 8,
  b13: 8,
  '6': 9,
  '13': 9,
  bb7: 9,
  b7: 10,
  '7': 11,
};

function labelToSemitone(label?: string): number | null {
  if (!label) return null;
  const clean = label.trim().replace(/♭/g, 'b').replace(/♯/g, '#');
  return DEGREE_LABEL_TO_SEMITONES[clean] ?? null;
}

/**
 * Place a movable voicing (`movable: true`) into a target fret zone for `rootPc`.
 * Movable shapes anchor at their lowest fretted note (`offset: 0` -> `baseFret >= 1`),
 * sliding cleanly down to fret 1 and never projecting negative frets.
 */
export function placeMovableVoicing(
  voicing: MovableLibraryVoicing,
  rootPc: number,
  zone: FretZoneKey | readonly [number, number],
  useSharps = false
): SolvedVoicing {
  const [minF, maxF] = resolveFretWindow(zone);
  const targetCenter = (minF + maxF) / 2;
  const minOffset = Math.min(...voicing.notes.map((n) => n.offset));
  const normalizedNotes = voicing.notes.map((n) => ({
    ...n,
    offset: n.offset - minOffset,
  }));
  const maxOffset = Math.max(...normalizedNotes.map((n) => n.offset));

  // Find anchor note to align pitch class with `rootPc`.
  const rootNote =
    (voicing.root_string !== undefined
      ? normalizedNotes.find((n) => n.role === 'root' && n.string === voicing.root_string)
      : undefined) ?? normalizedNotes.find((n) => n.role === 'root');

  let anchorNote = rootNote;
  let anchorSemitone = 0;

  if (!anchorNote) {
    for (const candidate of normalizedNotes) {
      const iv = labelToSemitone(candidate.label);
      if (iv !== null) {
        anchorNote = candidate;
        anchorSemitone = iv;
        break;
      }
    }
  }

  let bestBase = Math.max(1, minF);
  if (anchorNote) {
    const targetPc = transposePc(rootPc, anchorSemitone);
    const openPc = STRING_BY_NUMBER[anchorNote.string].openPc;
    let bestScore = Number.POSITIVE_INFINITY;
    for (let baseFret = 1; baseFret <= Math.max(1, 22 - maxOffset); baseFret += 1) {
      if (normalizePc(openPc + baseFret + anchorNote.offset) !== targetPc) continue;
      const lo = baseFret;
      const hi = baseFret + maxOffset;
      const penalty = (Math.max(0, minF - lo) + Math.max(0, hi - maxF)) * 3;
      const score = penalty + Math.abs((lo + hi) / 2 - targetCenter);
      if (score < bestScore) {
        bestScore = score;
        bestBase = baseFret;
      }
    }
  }

  const points: FretboardPoint[] = normalizedNotes.map((n) => {
    const fret = bestBase + n.offset;
    const pc = pitchClassAtFret(n.string, fret);
    return {
      string: n.string,
      fret,
      pc,
      role: n.role,
      rel: normalizePc(pc - rootPc),
      noteName: noteNameForPc(pc, useSharps),
      ...(n.label !== undefined ? { label: n.label } : {}),
    };
  });

  const frets = points.map((p) => p.fret);
  return {
    voicingId: voicing.id,
    voicingName: voicing.name,
    points,
    minFret: Math.min(...frets),
    maxFret: Math.max(...frets),
  };
}

/**
 * Place a concrete voicing (`movable: false`), preserving every exact absolute
 * fret number (including fret `0` open strings).
 */
export function placeConcreteVoicing(
  voicing: ConcreteLibraryVoicing,
  useSharps = false
): SolvedVoicing {
  const rootPc = parseKey(voicing.key_root).pc;
  const points: FretboardPoint[] = voicing.notes.map((n) => {
    const pc = pitchClassAtFret(n.string, n.fret);
    return {
      string: n.string,
      fret: n.fret,
      pc,
      role: n.role,
      rel: normalizePc(pc - rootPc),
      noteName: noteNameForPc(pc, useSharps),
      ...(n.label !== undefined ? { label: n.label } : {}),
    };
  });

  const frets = points.map((p) => p.fret);
  return {
    voicingId: voicing.id,
    voicingName: voicing.name,
    points,
    minFret: Math.min(...frets),
    maxFret: Math.max(...frets),
  };
}

/** Place any library voicing (movable into `zone`, or concrete at exact frets). */
export function placeLibraryVoicing(
  voicing: LibraryVoicing,
  rootPc: number,
  zone: FretZoneKey | readonly [number, number],
  useSharps = false
): SolvedVoicing {
  return voicing.movable
    ? placeMovableVoicing(voicing, rootPc, zone, useSharps)
    : placeConcreteVoicing(voicing, useSharps);
}

/**
 * Solve a close-voiced 3-string triad grip (fret span <= 3 frets) on the
 * specified 3-string set within or closest to `zone`.
 */
export function solveCloseTriadGrip(
  triadPcs: readonly [number, number, number],
  strings: readonly [GuitarStringNumber, GuitarStringNumber, GuitarStringNumber],
  zone: FretZoneKey | readonly [number, number],
  rootPc: number,
  useSharps = false
): SolvedVoicing | null {
  const [minF, maxF] = resolveFretWindow(zone);
  const targetCenter = (minF + maxF) / 2;
  const targetSet = new Set(triadPcs.map(normalizePc));

  const fretsForString = (
    s: GuitarStringNumber
  ): Array<{ string: GuitarStringNumber; fret: number; pc: number }> => {
    const list: Array<{ string: GuitarStringNumber; fret: number; pc: number }> = [];
    for (let fret = 0; fret <= 15; fret += 1) {
      const pc = pitchClassAtFret(s, fret);
      if (targetSet.has(pc)) list.push({ string: s, fret, pc });
    }
    return list;
  };

  const [aList, bList, cList] = strings.map(fretsForString);
  let best: {
    notes: Array<{ string: GuitarStringNumber; fret: number; pc: number }>;
    lo: number;
    hi: number;
    score: number;
  } | null = null;

  for (const a of aList) {
    for (const b of bList) {
      if (b.pc === a.pc) continue;
      for (const c of cList) {
        if (c.pc === a.pc || c.pc === b.pc) continue;
        const lo = Math.min(a.fret, b.fret, c.fret);
        const hi = Math.max(a.fret, b.fret, c.fret);
        if (hi - lo > 3) continue;
        const penalty = (Math.max(0, minF - lo) + Math.max(0, hi - maxF)) * 2.5;
        const score = penalty + Math.abs((lo + hi) / 2 - targetCenter);
        if (best === null || score < best.score) {
          best = { notes: [a, b, c], lo, hi, score };
        }
      }
    }
  }

  if (!best) return null;

  const points: FretboardPoint[] = best.notes.map((n) => ({
    string: n.string,
    fret: n.fret,
    pc: n.pc,
    role: n.pc === normalizePc(rootPc) ? 'root' : 'tone',
    rel: normalizePc(n.pc - rootPc),
    noteName: noteNameForPc(n.pc, useSharps),
  }));

  return {
    voicingId: `solved-triad-${strings.join('-')}`,
    voicingName: `Close Triad (${strings.join('–')})`,
    points,
    minFret: best.lo,
    maxFret: best.hi,
  };
}

export interface PickVoicingOptions {
  category?: string;
  stringSet?: readonly [GuitarStringNumber, GuitarStringNumber, GuitarStringNumber];
  useSharps?: boolean;
  /** Prefer solving an in-zone close triad when no matching library voicing fits the zone. */
  allowTriadFallback?: boolean;
}

function zoneFitScore(
  minFret: number,
  maxFret: number,
  zoneMin: number,
  zoneMax: number
): { outOfZone: number; score: number } {
  const outOfZone = Math.max(0, zoneMin - minFret) + Math.max(0, maxFret - zoneMax);
  const centerDist = Math.abs((minFret + maxFret) / 2 - (zoneMin + zoneMax) / 2);
  return { outOfZone, score: outOfZone * 10 + centerDist };
}

/**
 * Pick the matching library voicing that lands closest to `zone`, scoring every
 * candidate inversion/shape instead of blindly taking the first list entry.
 * When `allowTriadFallback` is enabled (default) and no matching library voicing
 * fits cleanly inside `zone`, falls back to `solveCloseTriadGrip` when it fits
 * strictly better inside the requested zone.
 */
export function pickBestVoicingForZone(
  voicings: readonly LibraryVoicing[],
  chord: { rootPc: number; quality: CanonicalChordQuality },
  zone: FretZoneKey | readonly [number, number],
  options: PickVoicingOptions = {}
): { solved: SolvedVoicing; voicing?: LibraryVoicing } | null {
  const [zoneMin, zoneMax] = resolveFretWindow(zone);
  const useSharps = options.useSharps ?? false;
  const category = options.category;
  const family = CHORD_QUALITIES[chord.quality].family;

  const matchesCategory = (v: LibraryVoicing): boolean =>
    !category || v.categories.includes(category);
  const matchesRoot = (v: LibraryVoicing): boolean =>
    v.movable || parseKey(v.key_root).pc === chord.rootPc;

  const exactCandidates = voicings.filter(
    (v) =>
      matchesCategory(v) &&
      matchesRoot(v) &&
      (v.quality === chord.quality || (v.qualities ?? []).includes(chord.quality))
  );
  const candidates =
    exactCandidates.length > 0
      ? exactCandidates
      : voicings.filter(
          (v) =>
            matchesCategory(v) &&
            matchesRoot(v) &&
            (v.quality === family || (v.qualities ?? []).includes(family))
        );

  let bestLib: {
    voicing: LibraryVoicing;
    solved: SolvedVoicing;
    outOfZone: number;
    score: number;
  } | null = null;

  for (const v of candidates) {
    const solved = placeLibraryVoicing(v, chord.rootPc, zone, useSharps);
    const fit = zoneFitScore(solved.minFret, solved.maxFret, zoneMin, zoneMax);
    if (!bestLib || fit.score < bestLib.score) {
      bestLib = { voicing: v, solved, outOfZone: fit.outOfZone, score: fit.score };
    }
  }

  const allowTriadFallback = options.allowTriadFallback ?? true;
  if (!bestLib || (allowTriadFallback && bestLib.outOfZone > 0)) {
    const [r, t, f] = functioningTriadIntervals(chord.quality);
    const triadPcs: readonly [number, number, number] = [
      transposePc(chord.rootPc, r),
      transposePc(chord.rootPc, t),
      transposePc(chord.rootPc, f),
    ];
    const triadSolved = solveCloseTriadGrip(
      triadPcs,
      options.stringSet ?? [1, 2, 3],
      zone,
      chord.rootPc,
      useSharps
    );
    if (triadSolved) {
      const triadFit = zoneFitScore(triadSolved.minFret, triadSolved.maxFret, zoneMin, zoneMax);
      if (!bestLib || triadFit.outOfZone < bestLib.outOfZone) {
        return { solved: triadSolved };
      }
    }
  }

  return bestLib ? { solved: bestLib.solved, voicing: bestLib.voicing } : null;
}

/**
 * Project a unified note-set (scale, arpeggio, or melodic cell) onto all 6
 * guitar strings inside the requested fret window.
 */
export function projectNoteSetOnFretboard(
  noteSet: LibraryNoteSet,
  rootPc: number,
  window: FretZoneKey | readonly [number, number],
  options: { useSharps?: boolean; ignoreRootOffset?: boolean } = {}
): FretboardPoint[] {
  const [minF, maxF] = resolveFretWindow(window);
  const useSharps = options.useSharps ?? false;
  const effectiveRoot = transposePc(
    rootPc,
    options.ignoreRootOffset ? 0 : (noteSet.root_offset ?? 0)
  );
  const pitchClasses = new Set(noteSet.intervals.map((iv) => transposePc(effectiveRoot, iv)));

  const points: FretboardPoint[] = [];
  for (const str of GUITAR_STRINGS) {
    for (let fret = minF; fret <= maxF; fret += 1) {
      const pc = normalizePc(str.openPc + fret);
      if (!pitchClasses.has(pc)) continue;
      points.push({
        string: str.string,
        fret,
        pc,
        role: noteSet.kind,
        rel: normalizePc(pc - rootPc),
        noteName: noteNameForPc(pc, useSharps),
      });
    }
  }
  return points;
}
