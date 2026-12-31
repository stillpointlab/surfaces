/**
 * Song chord-chart, repeat-bar, variation, and pipe-aligned lyric parser.
 * Flattens multi-line pipe-delimited YAML block scalars into 1-indexed bars
 * (`A:1`, `A:2`, …), handles `%` bar repeats, `N.C.`, uneven `.` beat
 * extensions, pickup lyrics before the first `|`, and transposition to `my_key`.
 */
import { formatChord, parseChordSymbol, transposeChord } from './chords.js';
import { keyShiftSemitones, parseKey } from './pitch.js';

import type { ChartSlotToken, ResolvedChartBar, ResolvedChartSection, SongFile } from '../types.js';

/** Extract pipe-delimited bar contents from a multi-line chart block scalar. */
export function splitPipeBars(block: string): string[] {
  const bars: string[] = [];
  for (const rawLine of block.split(/\r\n|\r|\n/)) {
    const line = rawLine.trim();
    if (line === '') continue;
    const parts = line.split('|');
    // Standard pipe bars start and end with `|`; drop leading/trailing empty segments.
    const start = parts[0].trim() === '' ? 1 : 0;
    const end = parts[parts.length - 1].trim() === '' ? parts.length - 1 : parts.length;
    for (let i = start; i < end; i += 1) {
      const cell = parts[i].trim();
      if (cell !== '') bars.push(cell);
    }
  }
  return bars;
}

/**
 * Parse a section's pipe-aligned lyrics into optional pickup text before the
 * first `|` plus one lyric string per bar.
 */
export function splitPipeLyrics(block: string): { pickup: string; bars: string[] } {
  const lines = block.split(/\r\n|\r|\n/);
  let pickup = '';
  let sawFirstPipe = false;
  const bars: string[] = [];

  for (const rawLine of lines) {
    if (rawLine.trim() === '') continue;
    const parts = rawLine.split('|');
    if (parts.length === 1) {
      if (!sawFirstPipe) {
        pickup = pickup === '' ? rawLine.trim() : `${pickup} ${rawLine.trim()}`;
      }
      continue;
    }
    if (!sawFirstPipe) {
      pickup = parts[0].trim();
      sawFirstPipe = true;
    }
    const end = parts[parts.length - 1].trim() === '' ? parts.length - 1 : parts.length;
    for (let i = 1; i < end; i += 1) {
      bars.push(parts[i].trim());
    }
  }

  return { pickup, bars };
}

/**
 * Tokenize one bar cell into slots, applying `.` beat extensions and
 * transposing every chord by `shift` semitones.
 */
export function parseBarSlots(
  barText: string,
  addr: string,
  options: {
    shift: number;
    useSharps: boolean;
    beatsPerBar: number;
    unicode?: boolean;
  }
): ChartSlotToken[] {
  const cleaned = barText.replace(/^\|+|\|+$/g, '').trim();
  const rawTokens = cleaned.split(/\s+/).filter(Boolean);
  if (rawTokens.length === 0) return [];

  // Group `.` beat extensions onto the preceding non-dot token.
  const grouped: Array<{ token: string; units: number }> = [];
  for (const tok of rawTokens) {
    if (tok === '.') {
      if (grouped.length > 0) grouped[grouped.length - 1].units += 1;
      continue;
    }
    grouped.push({ token: tok, units: 1 });
  }

  const totalUnits = grouped.reduce((sum, entry) => sum + entry.units, 0);
  const beatsPerUnit = totalUnits > 0 ? options.beatsPerBar / totalUnits : options.beatsPerBar;

  const slots: ChartSlotToken[] = [];
  for (let i = 0; i < grouped.length; i += 1) {
    const { token, units } = grouped[i];
    const beats = Math.round(units * beatsPerUnit * 100) / 100;
    const slotId = `${addr}.${i + 1}`;
    if (token === '%') {
      slots.push({ kind: 'repeat-bar', slotId, barAddr: addr, beats });
      continue;
    }
    if (token === 'N.C.') {
      slots.push({ kind: 'no-chord', slotId, barAddr: addr, beats });
      continue;
    }
    const parsed = parseChordSymbol(token);
    if (!parsed) continue;
    const transposed = transposeChord(parsed, options.shift);
    slots.push({
      kind: 'chord',
      chord: transposed,
      label: formatChord(transposed, {
        useSharps: options.useSharps,
        unicode: options.unicode ?? false,
      }),
      beats,
      slotId,
      barAddr: addr,
      useSharps: options.useSharps,
    });
  }

  return slots;
}

export interface ResolveSongOptions {
  variationId?: string;
  targetKey?: string;
  unicode?: boolean;
}

/**
 * Resolve all sections of a song into transposed bars, slot beat lengths,
 * variation overrides, repeat volta endings, and pipe-aligned lyrics.
 */
export function resolveSongSections(
  song: SongFile,
  options: ResolveSongOptions = {}
): Record<string, ResolvedChartSection> {
  const effectiveKey = options.targetKey ?? song.my_key;
  const targetParsedKey = parseKey(effectiveKey);
  const shift = keyShiftSemitones(song.sheet_key, effectiveKey);
  const beatsPerBar = song.time_signature === '3/4' ? 3 : 4;
  const variation =
    options.variationId !== undefined ? song.variations?.[options.variationId] : undefined;
  const overrides = variation?.overrides ?? {};
  const form = song.form ?? [];

  const resolved: Record<string, ResolvedChartSection> = {};

  for (const [secName, rawBlock] of Object.entries(song.sections)) {
    const rawBars = splitPipeBars(rawBlock);
    const lyricInfo = song.lyrics?.[secName]
      ? splitPipeLyrics(song.lyrics[secName])
      : { pickup: '', bars: [] };
    const repeatSpec = song.repeats?.[secName];
    const hasRepeat =
      repeatSpec !== undefined ||
      form.some((entry, idx) => entry === secName && form[idx + 1] === secName);

    const bars: ResolvedChartBar[] = rawBars.map((barText, idx) => {
      const barNum = idx + 1;
      const addr = `${secName}:${barNum}`;
      const isOverridden = Object.hasOwn(overrides, addr);
      const effectiveText = isOverridden ? overrides[addr] : barText;
      const slots = parseBarSlots(effectiveText, addr, {
        shift,
        useSharps: targetParsedKey.useSharps,
        beatsPerBar,
        unicode: options.unicode,
      });

      const isFirstEnding = repeatSpec !== undefined && repeatSpec.first_ending_bar === barNum;
      let secondEnding: ResolvedChartBar | undefined;
      if (isFirstEnding && repeatSpec.second_ending !== undefined) {
        const secondAddr = `${secName}:${barNum}.2nd`;
        secondEnding = {
          barNum,
          addr: secondAddr,
          slots: parseBarSlots(repeatSpec.second_ending, secondAddr, {
            shift,
            useSharps: targetParsedKey.useSharps,
            beatsPerBar,
            unicode: options.unicode,
          }),
          isOverridden: false,
          lyric: '',
          isFirstEnding: false,
        };
      }

      return {
        barNum,
        addr,
        slots,
        isOverridden,
        lyric: lyricInfo.bars[idx] ?? '',
        isFirstEnding,
        ...(secondEnding !== undefined ? { secondEnding } : {}),
      };
    });

    resolved[secName] = {
      name: secName,
      pickupLyric: lyricInfo.pickup,
      hasRepeat,
      bars,
    };
  }

  return resolved;
}
