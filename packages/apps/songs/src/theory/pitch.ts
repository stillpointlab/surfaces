/**
 * Pitch-class arithmetic, key-signature spelling, and accidental formatting.
 */

export const FLAT_NOTES = [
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

export const SHARP_NOTES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

/** Keys conventionally spelled with sharps. */
export const SHARP_KEYS: ReadonlySet<string> = new Set([
  'G',
  'D',
  'A',
  'E',
  'B',
  'F#',
  'C#',
  'Em',
  'Bm',
  'F#m',
  'C#m',
  'G#m',
  'D#m',
]);

export const INTERVAL_LABELS = [
  '1',
  '♭2',
  '2',
  '♭3',
  '3',
  '4',
  '♭5',
  '5',
  '♭6',
  '6',
  '♭7',
  '7',
] as const;

const NOTE_TO_PC: Readonly<Record<string, number>> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

/** Normalize any integer to pitch class `0..11`. */
export function normalizePc(value: number): number {
  return ((value % 12) + 12) % 12;
}

/** Parse a pitch name (`C`, `Bb`, `F#`, `E♭`, `C♯`, `Cb`, `E#`) into `0..11`, or `null`. */
export function parseNoteName(input: string): number | null {
  const clean = input.trim().replace(/♭/g, 'b').replace(/♯/g, '#');
  const match = /^([A-Ga-g])([b#])?$/.exec(clean);
  if (!match) return null;
  const key = `${match[1].toUpperCase()}${match[2] ?? ''}`;
  return NOTE_TO_PC[key] ?? null;
}

export interface ParsedKey {
  pc: number;
  isMinor: boolean;
  useSharps: boolean;
}

/** Parse a key signature (`C`, `Bb`, `Gm`, `F#m`, `E♭`) into pitch class & accidental preference. */
export function parseKey(key: string): ParsedKey {
  const clean = key.trim().replace(/♭/g, 'b').replace(/♯/g, '#');
  const isMinor = clean.endsWith('m');
  const rootPart = isMinor ? clean.slice(0, -1) : clean;
  const pc = parseNoteName(rootPart) ?? 0;
  const normalizedKey = `${rootPart.charAt(0).toUpperCase()}${rootPart.slice(1)}${isMinor ? 'm' : ''}`;
  return {
    pc,
    isMinor,
    useSharps: SHARP_KEYS.has(normalizedKey),
  };
}

/** Semitone transposition distance (`0..11`) from `fromKey` to `toKey`. */
export function keyShiftSemitones(fromKey: string, toKey: string): number {
  return normalizePc(parseKey(toKey).pc - parseKey(fromKey).pc);
}

/** Transpose a pitch class by `semitones` (positive or negative). */
export function transposePc(pc: number, semitones: number): number {
  return normalizePc(pc + semitones);
}

/** Spell a pitch class with flats or sharps. */
export function noteNameForPc(pc: number, useSharps = false): string {
  const normalized = normalizePc(pc);
  return useSharps ? SHARP_NOTES[normalized] : FLAT_NOTES[normalized];
}

/** Replace ASCII accidentals (`b`, `#`) in a note or chord symbol with `♭` / `♯`. */
export function prettyAccidentals(symbol: string): string {
  return symbol
    .replace(/([A-G])b/g, '$1♭')
    .replace(/([A-G])#/g, '$1♯')
    .replace(/b(5|9|13|3|6|7|2)/g, '♭$1')
    .replace(/#(5|9|11|4)/g, '♯$1');
}
