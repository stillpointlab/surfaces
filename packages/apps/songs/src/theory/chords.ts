/**
 * Jazz chord symbol parser, transposer, formatter, and exact functioning
 * `1–3–5` chord-tone classifier.
 */
import {
  normalizePc,
  noteNameForPc,
  parseNoteName,
  prettyAccidentals,
  transposePc,
} from './pitch.js';

import type {
  CanonicalChordQuality,
  ChordAltClass,
  ChordFamily,
  FunctioningChordDegree,
  FunctioningChordTone,
  ParsedChord,
} from '../types.js';

export interface ChordQualityDefinition {
  canonical: CanonicalChordQuality;
  suffix: string;
  family: ChordFamily;
  altClass: ChordAltClass;
  /** Exact functioning `[root, 3rd, 5th]` semitone intervals. */
  functioningTriad: readonly [number, number, number];
  arpeggioIntervals: readonly number[];
  defaultArp: string;
  defaultScale: string;
}

export const CHORD_QUALITIES: Readonly<Record<CanonicalChordQuality, ChordQualityDefinition>> = {
  maj: {
    canonical: 'maj',
    suffix: '',
    family: 'maj7',
    altClass: 'maj7',
    functioningTriad: [0, 4, 7],
    arpeggioIntervals: [0, 4, 7],
    defaultArp: 'triad-maj',
    defaultScale: 'ionian',
  },
  maj7: {
    canonical: 'maj7',
    suffix: 'maj7',
    family: 'maj7',
    altClass: 'maj7',
    functioningTriad: [0, 4, 7],
    arpeggioIntervals: [0, 4, 7, 11],
    defaultArp: 'arp-maj7',
    defaultScale: 'bh-maj6-dim',
  },
  maj9: {
    canonical: 'maj9',
    suffix: 'maj9',
    family: 'maj7',
    altClass: 'maj7',
    functioningTriad: [0, 4, 7],
    arpeggioIntervals: [0, 4, 7, 11],
    defaultArp: 'arp-maj7',
    defaultScale: 'ionian',
  },
  '6': {
    canonical: '6',
    suffix: '6',
    family: 'maj7',
    altClass: 'maj7',
    functioningTriad: [0, 4, 7],
    arpeggioIntervals: [0, 4, 7, 9],
    defaultArp: 'triad-maj',
    defaultScale: 'bh-maj6-dim',
  },
  '6/9': {
    canonical: '6/9',
    suffix: '6/9',
    family: 'maj7',
    altClass: 'maj7',
    functioningTriad: [0, 4, 7],
    arpeggioIntervals: [0, 4, 7, 9],
    defaultArp: 'triad-maj',
    defaultScale: 'pent-maj',
  },
  m: {
    canonical: 'm',
    suffix: 'm',
    family: 'm7',
    altClass: 'm7',
    functioningTriad: [0, 3, 7],
    arpeggioIntervals: [0, 3, 7],
    defaultArp: 'triad-min',
    defaultScale: 'dorian',
  },
  m6: {
    canonical: 'm6',
    suffix: 'm6',
    family: 'm7',
    altClass: 'm7',
    functioningTriad: [0, 3, 7],
    arpeggioIntervals: [0, 3, 7, 9],
    defaultArp: 'triad-min',
    defaultScale: 'bh-min6-dim',
  },
  m7: {
    canonical: 'm7',
    suffix: 'm7',
    family: 'm7',
    altClass: 'm7',
    functioningTriad: [0, 3, 7],
    arpeggioIntervals: [0, 3, 7, 10],
    defaultArp: 'arp-m7',
    defaultScale: 'dorian',
  },
  m9: {
    canonical: 'm9',
    suffix: 'm9',
    family: 'm7',
    altClass: 'm7',
    functioningTriad: [0, 3, 7],
    arpeggioIntervals: [0, 3, 7, 10],
    defaultArp: 'arp-m7',
    defaultScale: 'dorian',
  },
  'm(maj7)': {
    canonical: 'm(maj7)',
    suffix: 'm(maj7)',
    family: 'm7',
    altClass: 'm7',
    functioningTriad: [0, 3, 7],
    arpeggioIntervals: [0, 3, 7, 11],
    defaultArp: 'triad-min',
    defaultScale: 'melodic-minor',
  },
  m7b5: {
    canonical: 'm7b5',
    suffix: 'm7b5',
    family: 'm7b5',
    altClass: 'm7b5',
    functioningTriad: [0, 3, 6],
    arpeggioIntervals: [0, 3, 6, 10],
    defaultArp: 'arp-m7b5',
    defaultScale: 'harmonic-minor',
  },
  dim7: {
    canonical: 'dim7',
    suffix: 'dim7',
    family: 'dim7',
    altClass: 'dim7',
    functioningTriad: [0, 3, 6],
    arpeggioIntervals: [0, 3, 6, 9],
    defaultArp: 'arp-dim7',
    defaultScale: 'dim-hw',
  },
  '7': {
    canonical: '7',
    suffix: '7',
    family: '7',
    altClass: '7nat',
    functioningTriad: [0, 4, 7],
    arpeggioIntervals: [0, 4, 7, 10],
    defaultArp: 'arp-dom7',
    defaultScale: 'mixolydian',
  },
  '9': {
    canonical: '9',
    suffix: '9',
    family: '7',
    altClass: '7nat',
    functioningTriad: [0, 4, 7],
    arpeggioIntervals: [0, 4, 7, 10],
    defaultArp: 'arp-dom7',
    defaultScale: 'mixolydian',
  },
  '13': {
    canonical: '13',
    suffix: '13',
    family: '7',
    altClass: '7nat',
    functioningTriad: [0, 4, 7],
    arpeggioIntervals: [0, 4, 7, 10],
    defaultArp: 'arp-dom7',
    defaultScale: 'mixolydian',
  },
  '7sus4': {
    canonical: '7sus4',
    suffix: '7sus4',
    family: '7',
    altClass: '7nat',
    functioningTriad: [0, 4, 7],
    arpeggioIntervals: [0, 5, 7, 10],
    defaultArp: 'arp-dom7',
    defaultScale: 'mixolydian',
  },
  '7b9': {
    canonical: '7b9',
    suffix: '7b9',
    family: '7',
    altClass: '7alt',
    functioningTriad: [0, 4, 7],
    arpeggioIntervals: [0, 4, 7, 10],
    defaultArp: 'dim7-from-3rd',
    defaultScale: 'harmonic-minor',
  },
  '7#9': {
    canonical: '7#9',
    suffix: '7#9',
    family: '7',
    altClass: '7alt',
    functioningTriad: [0, 4, 7],
    arpeggioIntervals: [0, 4, 7, 10],
    defaultArp: 'arp-dom7',
    defaultScale: 'dim-hw',
  },
  '7#5': {
    canonical: '7#5',
    suffix: '7#5',
    family: '7',
    altClass: '7alt',
    functioningTriad: [0, 4, 8],
    arpeggioIntervals: [0, 4, 8, 10],
    defaultArp: 'triad-aug',
    defaultScale: 'whole-tone',
  },
  '7b5': {
    canonical: '7b5',
    suffix: '7b5',
    family: '7',
    altClass: '7alt',
    functioningTriad: [0, 4, 7],
    arpeggioIntervals: [0, 4, 6, 10],
    defaultArp: 'arp-dom7',
    defaultScale: 'whole-tone',
  },
  '7#11': {
    canonical: '7#11',
    suffix: '7#11',
    family: '7',
    altClass: '7nat',
    functioningTriad: [0, 4, 7],
    arpeggioIntervals: [0, 4, 7, 10],
    defaultArp: 'arp-dom7',
    defaultScale: 'melodic-minor',
  },
  '7alt': {
    canonical: '7alt',
    suffix: '7alt',
    family: '7',
    altClass: '7alt',
    functioningTriad: [0, 4, 8],
    arpeggioIntervals: [0, 4, 8, 10],
    defaultArp: 'dim7-from-3rd',
    defaultScale: 'melodic-minor',
  },
};

const QUALITY_ALIASES: Readonly<Record<string, CanonicalChordQuality>> = {
  '': 'maj',
  maj: 'maj',
  M: 'maj',
  maj7: 'maj7',
  M7: 'maj7',
  Δ: 'maj7',
  Δ7: 'maj7',
  maj9: 'maj9',
  M9: 'maj9',
  Δ9: 'maj9',
  '6': '6',
  '6/9': '6/9',
  '69': '6/9',
  m: 'm',
  min: 'm',
  '-': 'm',
  m6: 'm6',
  min6: 'm6',
  '-6': 'm6',
  m7: 'm7',
  min7: 'm7',
  '-7': 'm7',
  m9: 'm9',
  min9: 'm9',
  '-9': 'm9',
  'm(maj7)': 'm(maj7)',
  'min(maj7)': 'm(maj7)',
  mM7: 'm(maj7)',
  mΔ7: 'm(maj7)',
  '-Δ7': 'm(maj7)',
  m7b5: 'm7b5',
  min7b5: 'm7b5',
  '-7b5': 'm7b5',
  ø: 'm7b5',
  ø7: 'm7b5',
  dim7: 'dim7',
  dim: 'dim7',
  o7: 'dim7',
  '°7': 'dim7',
  '°': 'dim7',
  '7': '7',
  '9': '9',
  '13': '13',
  '7sus4': '7sus4',
  '7sus': '7sus4',
  sus4: '7sus4',
  '7b9': '7b9',
  '7(b9)': '7b9',
  '7#9': '7#9',
  '7(#9)': '7#9',
  '7#5': '7#5',
  '7(#5)': '7#5',
  '7+': '7#5',
  aug7: '7#5',
  '7b5': '7b5',
  '7(b5)': '7b5',
  '7#11': '7#11',
  '7(#11)': '7#11',
  '7alt': '7alt',
  alt: '7alt',
};

/**
 * Parse a jazz chord symbol (including slash bass like `Dm7/C` and unicode
 * `♭`/`♯`/`ø7`/`°7`), or return `null` when unrecognized.
 */
export function parseChordSymbol(token: string): ParsedChord | null {
  const trimmed = token.trim();
  if (trimmed === '' || trimmed === '%' || trimmed === 'N.C.' || trimmed === '.') return null;

  // Separate optional slash bass (distinguishing `6/9` from `/Bass`).
  let mainPart = trimmed;
  let bassPart: string | null = null;
  const slashMatch = /^(.*)\/([A-Ga-g][b#♭♯]?)$/.exec(trimmed);
  if (slashMatch) {
    mainPart = slashMatch[1];
    bassPart = slashMatch[2];
  }

  const rootMatch = /^([A-G][b#♭♯]?)(.*)$/.exec(mainPart);
  if (!rootMatch) return null;

  const rootPc = parseNoteName(rootMatch[1]);
  if (rootPc === null) return null;

  const rawQuality = rootMatch[2].replace(/♭/g, 'b').replace(/♯/g, '#').trim();
  const quality = QUALITY_ALIASES[rawQuality];
  if (!quality) return null;

  let bassPc: number | null = null;
  if (bassPart !== null) {
    bassPc = parseNoteName(bassPart);
    if (bassPc === null) return null;
  }

  return { rootPc, quality, bassPc, raw: trimmed };
}

/** Transpose a parsed chord (both root and optional slash bass) by `semitones`. */
export function transposeChord(chord: ParsedChord, semitones: number): ParsedChord {
  return {
    rootPc: transposePc(chord.rootPc, semitones),
    quality: chord.quality,
    bassPc: chord.bassPc === null ? null : transposePc(chord.bassPc, semitones),
    raw: chord.raw,
  };
}

/** Format a parsed chord symbol with key-appropriate flat/sharp spelling. */
export function formatChord(
  chord: Pick<ParsedChord, 'rootPc' | 'quality' | 'bassPc'>,
  options: { useSharps?: boolean; unicode?: boolean } = {}
): string {
  const useSharps = options.useSharps ?? false;
  const unicode = options.unicode ?? false;
  const root = noteNameForPc(chord.rootPc, useSharps);
  const def = CHORD_QUALITIES[chord.quality];
  const suffix = unicode && def.canonical === 'dim7' ? '°7' : def.suffix;
  const main = `${root}${suffix}`;
  const full = chord.bassPc === null ? main : `${main}/${noteNameForPc(chord.bassPc, useSharps)}`;
  return unicode ? prettyAccidentals(full) : full;
}

/**
 * Exact functioning `1–3–5` chord-tone classifier.
 * Returns ONLY the chord's actual functioning root, 3rd, and 5th intervals:
 * - `[0, 4, 7]` for major / dominant
 * - `[0, 3, 7]` for minor
 * - `[0, 3, 6]` only for half-diminished (`m7b5`) and diminished (`dim7`)
 * - `[0, 4, 8]` for augmented (`7#5`, `7alt`)
 * Never colors non-functioning `♭3`/`♭5` or 7ths.
 */
export function classifyFunctioningChordTone(
  relInterval: number,
  quality: CanonicalChordQuality
): FunctioningChordTone | null {
  const interval = normalizePc(relInterval);
  const [rootIv, thirdIv, fifthIv] = CHORD_QUALITIES[quality].functioningTriad;
  if (interval === rootIv) {
    return { degree: '1', role: 'root', interval: rootIv };
  }
  if (interval === thirdIv) {
    const degree: FunctioningChordDegree = thirdIv === 3 ? 'b3' : '3';
    return { degree, role: 'third', interval: thirdIv };
  }
  if (interval === fifthIv) {
    const degree: FunctioningChordDegree = fifthIv === 6 ? 'b5' : fifthIv === 8 ? '#5' : '5';
    return { degree, role: 'fifth', interval: fifthIv };
  }
  return null;
}

/** Return the chord quality's functioning `[1, 3, 5]` semitone intervals. */
export function functioningTriadIntervals(
  quality: CanonicalChordQuality
): readonly [number, number, number] {
  return CHORD_QUALITIES[quality].functioningTriad;
}
