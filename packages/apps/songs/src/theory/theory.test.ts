import { describe, expect, it } from 'vitest';

import {
  STARTER_CAGED_VOICINGS,
  STARTER_COWBOY_VOICINGS,
  STARTER_HIDDEN_UPPER_VOICINGS,
  STARTER_NOTE_SETS,
  STARTER_TRIAD_VOICINGS,
} from '../seeds.js';

import { parseBarSlots, resolveSongSections, splitPipeLyrics } from './chartParser.js';
import {
  classifyFunctioningChordTone,
  formatChord,
  parseChordSymbol,
  transposeChord,
} from './chords.js';
import {
  pickBestVoicingForZone,
  placeConcreteVoicing,
  placeMovableVoicing,
  projectNoteSetOnFretboard,
  resolveFretWindow,
  solveCloseTriadGrip,
} from './fretboard.js';
import { keyShiftSemitones, noteNameForPc, parseKey, parseNoteName } from './pitch.js';
import { analyzeTransitions, findSongsMatchingSequence } from './transitions.js';

import type {
  CanonicalChordQuality,
  ConcreteLibraryVoicing,
  FretZoneKey,
  MovableLibraryVoicing,
  SongFile,
} from '../types.js';

describe('pitch & chord parsing / transposition', () => {
  it('parses all jazz chord symbols, slash bass notes, and unicode aliases', () => {
    const cases: Array<[string, number, CanonicalChordQuality, number | null]> = [
      ['Cmaj7', 0, 'maj7', null],
      ['Bbmaj9', 10, 'maj9', null],
      ['F6', 5, '6', null],
      ['Am6', 9, 'm6', null],
      ['G6/9', 7, '6/9', null],
      ['Dm7/C', 2, 'm7', 0],
      ['Em9', 4, 'm9', null],
      ['Cm(maj7)', 0, 'm(maj7)', null],
      ['Bm7b5', 11, 'm7b5', null],
      ['F#ø7', 6, 'm7b5', null],
      ['G°7', 7, 'dim7', null],
      ['Abdim7', 8, 'dim7', null],
      ['G7', 7, '7', null],
      ['C9', 0, '9', null],
      ['D13', 2, '13', null],
      ['A7sus4', 9, '7sus4', null],
      ['E7b9', 4, '7b9', null],
      ['E7#9', 4, '7#9', null],
      ['G7#5', 7, '7#5', null],
      ['G7b5', 7, '7b5', null],
      ['D7#11', 2, '7#11', null],
      ['C7alt', 0, '7alt', null],
      ['G7/B', 7, '7', 11],
    ];

    for (const [symbol, rootPc, quality, bassPc] of cases) {
      const parsed = parseChordSymbol(symbol);
      expect(parsed, `failed to parse "${symbol}"`).not.toBeNull();
      expect(parsed?.rootPc).toBe(rootPc);
      expect(parsed?.quality).toBe(quality);
      expect(parsed?.bassPc).toBe(bassPc);
    }

    expect(parseChordSymbol('%')).toBeNull();
    expect(parseChordSymbol('N.C.')).toBeNull();
    expect(parseNoteName('E♭')).toBe(3);
    expect(parseNoteName('F♯')).toBe(6);
    expect(keyShiftSemitones('Gm', 'Am')).toBe(2);
    expect(parseKey('G').useSharps).toBe(true);
    expect(parseKey('Bb').useSharps).toBe(false);
  });

  it('transposes chord root and slash bass with key-appropriate flat/sharp spelling', () => {
    const dm7OverC = parseChordSymbol('Dm7/C')!;
    const up2 = transposeChord(dm7OverC, 2);
    expect(formatChord(up2, { useSharps: true })).toBe('Em7/D');

    const bbmaj7 = parseChordSymbol('Bbmaj7')!;
    const up2Flat = transposeChord(bbmaj7, 2);
    expect(formatChord(up2Flat, { useSharps: false })).toBe('Cmaj7');

    const up3Sharp = transposeChord(parseChordSymbol('Dm7')!, 4);
    expect(formatChord(up3Sharp, { useSharps: true })).toBe('F#m7');
    expect(formatChord(up3Sharp, { useSharps: false })).toBe('Gbm7');
    expect(noteNameForPc(6, true)).toBe('F#');
  });
});

describe('exact functioning 1-3-5 chord-tone classifier', () => {
  it('colors ONLY 1, 3, 5 on major & dominant chords (never b3, b5, #5, or 7ths)', () => {
    for (const q of ['maj', 'maj7', 'maj9', '6', '6/9', '7', '9', '13', '7b9', '7#9'] as const) {
      expect(classifyFunctioningChordTone(0, q)?.degree).toBe('1');
      expect(classifyFunctioningChordTone(4, q)?.degree).toBe('3');
      expect(classifyFunctioningChordTone(7, q)?.degree).toBe('5');
      // Never non-functioning b3, b5, #5, b7, or 7
      expect(classifyFunctioningChordTone(3, q)).toBeNull();
      expect(classifyFunctioningChordTone(6, q)).toBeNull();
      expect(classifyFunctioningChordTone(8, q)).toBeNull();
      expect(classifyFunctioningChordTone(10, q)).toBeNull();
      expect(classifyFunctioningChordTone(11, q)).toBeNull();
    }
  });

  it('colors ONLY 1, b3, 5 on minor chords', () => {
    for (const q of ['m', 'm6', 'm7', 'm9', 'm(maj7)'] as const) {
      expect(classifyFunctioningChordTone(0, q)?.degree).toBe('1');
      expect(classifyFunctioningChordTone(3, q)?.degree).toBe('b3');
      expect(classifyFunctioningChordTone(7, q)?.degree).toBe('5');
      expect(classifyFunctioningChordTone(4, q)).toBeNull();
      expect(classifyFunctioningChordTone(6, q)).toBeNull();
      expect(classifyFunctioningChordTone(10, q)).toBeNull();
    }
  });

  it('colors b5 ONLY on half-diminished (m7b5) and diminished (dim7)', () => {
    for (const q of ['m7b5', 'dim7'] as const) {
      expect(classifyFunctioningChordTone(0, q)?.degree).toBe('1');
      expect(classifyFunctioningChordTone(3, q)?.degree).toBe('b3');
      expect(classifyFunctioningChordTone(6, q)?.degree).toBe('b5');
      expect(classifyFunctioningChordTone(7, q)).toBeNull();
      expect(classifyFunctioningChordTone(9, q)).toBeNull();
      expect(classifyFunctioningChordTone(10, q)).toBeNull();
    }
  });

  it('colors #5 on augmented / 7#5 / 7alt chords', () => {
    for (const q of ['7#5', '7alt'] as const) {
      expect(classifyFunctioningChordTone(0, q)?.degree).toBe('1');
      expect(classifyFunctioningChordTone(4, q)?.degree).toBe('3');
      expect(classifyFunctioningChordTone(8, q)?.degree).toBe('#5');
      expect(classifyFunctioningChordTone(7, q)).toBeNull();
    }
  });
});

describe('chart parser (bars, beats, repeats, variations, lyrics)', () => {
  it('handles uneven beat extensions (.), %, N.C., pickup lyrics, variations, and repeats', () => {
    const slots44 = parseBarSlots('Dm7 . . G7', 'A:1', {
      shift: 0,
      useSharps: false,
      beatsPerBar: 4,
    });
    expect(slots44).toHaveLength(2);
    expect(slots44[0].beats).toBe(3);
    expect(slots44[1].beats).toBe(1);

    const slots34 = parseBarSlots('Dm7 . G7', 'A:1', {
      shift: 0,
      useSharps: false,
      beatsPerBar: 3,
    });
    expect(slots34.map((s) => s.beats)).toEqual([2, 1]);

    const lyrics = splitPipeLyrics(
      'The | falling leaves | drift by the window |\n| the autumn leaves | of red and gold |'
    );
    expect(lyrics.pickup).toBe('The');
    expect(lyrics.bars).toEqual([
      'falling leaves',
      'drift by the window',
      'the autumn leaves',
      'of red and gold',
    ]);

    const song: SongFile = {
      title: 'Autumn Leaves',
      artist: 'Kosma',
      sheet_key: 'Gm',
      my_key: 'Am',
      bpm: 132,
      rhythm: 'Swing',
      stage: 'memorized',
      form: ['A', 'A', 'B'],
      repeats: { A: { first_ending_bar: 4, second_ending: '| Gm7 |' } },
      sections: {
        A: '| Cm7 | F7 |\n| Bbmaj7 | N.C. |',
        B: '| Am7b5 | D7b9 | Gm7 | % |',
      },
      lyrics: {
        A: 'The | falling leaves | drift by | the autumn | leaves |',
      },
      variations: {
        pass2: { name: 'Pass 2', overrides: { 'A:2': '| B7 |' } },
      },
    };

    const base = resolveSongSections(song);
    expect(base.A.hasRepeat).toBe(true);
    expect(base.A.pickupLyric).toBe('The');
    expect(base.A.bars).toHaveLength(4);
    expect(base.A.bars[0].slots[0]).toMatchObject({ kind: 'chord', label: 'Dm7' });
    expect(base.A.bars[1].slots[0]).toMatchObject({ kind: 'chord', label: 'G7' });
    expect(base.A.bars[2].slots[0]).toMatchObject({ kind: 'chord', label: 'Cmaj7' });
    expect(base.A.bars[3].slots[0]).toMatchObject({ kind: 'no-chord' });
    expect(base.A.bars[3].isFirstEnding).toBe(true);
    expect(base.A.bars[3].secondEnding?.slots[0]).toMatchObject({ kind: 'chord', label: 'Am7' });
    expect(base.B.bars[3].slots[0]).toMatchObject({ kind: 'repeat-bar' });

    const varPass2 = resolveSongSections(song, { variationId: 'pass2' });
    expect(varPass2.A.bars[1].isOverridden).toBe(true);
    // B7 transposed up +2 semitones (Gm -> Am) = Db7
    expect(varPass2.A.bars[1].slots[0]).toMatchObject({ kind: 'chord', label: 'Db7' });
  });
});

describe('fretboard voicing & note-set solver', () => {
  it('places every movable starter voicing without ever projecting negative or nut-zero frets', () => {
    const movables = [
      ...STARTER_TRIAD_VOICINGS,
      ...STARTER_CAGED_VOICINGS,
      ...STARTER_HIDDEN_UPPER_VOICINGS,
    ].filter((v): v is MovableLibraryVoicing => v.movable);

    const zones: FretZoneKey[] = ['0-4', '4-7', '7-10', '9-12'];
    for (const v of movables) {
      for (let rootPc = 0; rootPc < 12; rootPc += 1) {
        for (const zone of zones) {
          const solved = placeMovableVoicing(v, rootPc, zone);
          expect(solved.minFret, `${v.id} root=${rootPc} zone=${zone}`).toBeGreaterThanOrEqual(1);
          for (const pt of solved.points) {
            expect(pt.fret).toBeGreaterThanOrEqual(1);
          }
        }
      }
    }
  });

  it('preserves exact absolute frets (including open strings) for concrete movable:false voicings', () => {
    const openC = STARTER_COWBOY_VOICINGS.find(
      (v) => v.id === 'cowboy-c'
    ) as ConcreteLibraryVoicing;
    const solved = placeConcreteVoicing(openC);
    expect(solved.minFret).toBe(0);
    expect(solved.maxFret).toBe(3);
    expect(solved.points.map((p) => [p.string, p.fret])).toEqual([
      [5, 3],
      [4, 2],
      [3, 0],
      [2, 1],
      [1, 0],
    ]);
  });

  it('solves close-voiced 3-string triads with fret span <= 3', () => {
    const cMajor: [number, number, number] = [0, 4, 7];
    const sets: Array<[1 | 2 | 3 | 4 | 5 | 6, 1 | 2 | 3 | 4 | 5 | 6, 1 | 2 | 3 | 4 | 5 | 6]> = [
      [1, 2, 3],
      [2, 3, 4],
      [3, 4, 5],
      [4, 5, 6],
    ];
    for (const set of sets) {
      const grip = solveCloseTriadGrip(cMajor, set, '4-7', 0);
      expect(grip).not.toBeNull();
      if (!grip) continue;
      expect(grip.maxFret - grip.minFret).toBeLessThanOrEqual(3);
      expect(new Set(grip.points.map((p) => p.pc))).toEqual(new Set(cMajor));
    }
  });

  it('picks in-zone voicings across all 4 fret zones instead of jumping to distant frets', () => {
    const allStarter = [
      ...STARTER_TRIAD_VOICINGS,
      ...STARTER_CAGED_VOICINGS,
      ...STARTER_COWBOY_VOICINGS,
      ...STARTER_HIDDEN_UPPER_VOICINGS,
    ];
    const chords: Array<{ label: string; rootPc: number; quality: CanonicalChordQuality }> = [
      { label: 'Am7', rootPc: 9, quality: 'm7' },
      { label: 'Dm7', rootPc: 2, quality: 'm7' },
      { label: 'G7', rootPc: 7, quality: '7' },
      { label: 'Cmaj7', rootPc: 0, quality: 'maj7' },
      { label: 'Fmaj7', rootPc: 5, quality: 'maj7' },
    ];
    const zones: FretZoneKey[] = ['0-4', '4-7', '7-10', '9-12'];

    for (const category of [undefined, 'triad'] as const) {
      for (const chord of chords) {
        for (const zone of zones) {
          const [zMin, zMax] = resolveFretWindow(zone);
          const picked = pickBestVoicingForZone(allStarter, chord, zone, {
            ...(category ? { category } : {}),
          });
          expect(picked, `${chord.label} in ${zone} (cat=${category ?? 'any'})`).not.toBeNull();
          if (!picked) continue;
          const outOfZone =
            Math.max(0, zMin - picked.solved.minFret) + Math.max(0, picked.solved.maxFret - zMax);
          expect(
            outOfZone,
            `${chord.label} in ${zone} landed at ${picked.solved.minFret}-${picked.solved.maxFret} (${picked.solved.voicingName})`
          ).toBeLessThanOrEqual(2);
        }
      }
    }
  });

  it('projects unified note-sets onto a fret window respecting root_offset', () => {
    const dimFrom3rd = STARTER_NOTE_SETS.find((ns) => ns.id === 'dim7-from-3rd')!;
    // Over G (pc 7), root_offset = 4 -> B (pc 11) dim7 = {11, 2, 5, 8}
    const pts = projectNoteSetOnFretboard(dimFrom3rd, 7, '4-7');
    expect(pts.length).toBeGreaterThan(0);
    for (const pt of pts) {
      expect(pt.fret).toBeGreaterThanOrEqual(4);
      expect(pt.fret).toBeLessThanOrEqual(7);
      expect([11, 2, 5, 8]).toContain(pt.pc);
    }
  });
});

describe('cross-song transition engine', () => {
  const autumnLeaves: SongFile = {
    title: 'Autumn Leaves',
    artist: 'Kosma',
    sheet_key: 'Gm',
    my_key: 'Am',
    bpm: 132,
    rhythm: 'Medium Swing',
    stage: 'memorized',
    sections: {
      // Transposed Gm -> Am (+2): Dm7 | G7 | Cmaj7 | Fmaj7 | Bm7b5 | E7b9 | Am7 | %
      A: '| Cm7 | F7 | Bbmaj7 | Ebmaj7 | Am7b5 | D7b9 | Gm7 | % |',
    },
    variations: {
      tritone: {
        name: 'Pass 2 (Tritone)',
        overrides: { 'A:2': '| B7 |' },
      },
    },
  };

  const flyMe: SongFile = {
    title: 'Fly Me To The Moon',
    artist: 'Bart Howard',
    sheet_key: 'C',
    my_key: 'C',
    bpm: 118,
    rhythm: 'Fox Trot',
    stage: 'memorized',
    sections: {
      A: '| Am7 | Dm7 | G7 | Cmaj7 | Fmaj7 | Bm7b5 | E7 | Am7 |',
      B: '| Dm7 G7 | Cmaj7 |',
    },
  };

  it('computes Pareto chord gravity and shared transitions across transposed my_key', () => {
    const result = analyzeTransitions(
      [
        { slug: 'autumn-leaves', song: autumnLeaves },
        { slug: 'fly-me', song: flyMe },
      ],
      { span: 3, matchLevel: 'exact', includeVariations: false }
    );

    // Dm7, G7, Cmaj7, Fmaj7, Bm7b5, Am7 all appear in both songs once Autumn Leaves is in Am!
    expect(result.gravity[0].songSlugs).toEqual(['autumn-leaves', 'fly-me']);
    expect(result.transitions.some((t) => t.signature === '2:m7|7:7|0:maj7')).toBe(true);
    // Exact match separates E7b9 (Autumn Leaves) from E7 (Fly Me)
    expect(result.transitions.some((t) => t.signature === '11:m7b5|4:7b9|9:m7')).toBe(false);
  });

  it('merges dominant qualities under family match and filters by harmonic rhythm & variations', () => {
    const songs = [
      { slug: 'autumn-leaves', song: autumnLeaves },
      { slug: 'fly-me', song: flyMe },
    ];

    const family = analyzeTransitions(songs, {
      span: 3,
      matchLevel: 'family',
      includeVariations: false,
    });
    // Bm7b5 -> E7* -> Am7 now matches across both songs!
    expect(family.transitions.some((t) => t.signature === '11:m7b5|4:7|9:m7')).toBe(true);

    const altered = analyzeTransitions(songs, {
      span: 3,
      matchLevel: 'altered',
      includeVariations: false,
    });
    // E7b9 (7alt) still stays distinct from E7 (7nat) in altered mode!
    expect(altered.transitions.some((t) => t.signature === '11:m7b5|4:7alt|9:m7')).toBe(false);

    const quickOnly = analyzeTransitions([{ slug: 'fly-me', song: flyMe }], {
      span: 2,
      harmonicRhythm: 'quick',
      minHits: 1,
    });
    expect(quickOnly.transitions.every((t) => t.chords.some((c) => c.beats <= 2))).toBe(true);

    const slowOnly = analyzeTransitions([{ slug: 'fly-me', song: flyMe }], {
      span: 2,
      harmonicRhythm: 'slow',
      minHits: 1,
    });
    expect(slowOnly.transitions.every((t) => t.chords.every((c) => c.beats >= 3))).toBe(true);

    const withVars = analyzeTransitions([{ slug: 'autumn-leaves', song: autumnLeaves }], {
      span: 2,
      includeVariations: true,
      minHits: 1,
    });
    const withoutVars = analyzeTransitions([{ slug: 'autumn-leaves', song: autumnLeaves }], {
      span: 2,
      includeVariations: false,
      minHits: 1,
    });
    expect(withVars.transitions.some((t) => t.signature === '2:m7|1:7')).toBe(true);
    expect(withoutVars.transitions.some((t) => t.signature === '2:m7|1:7')).toBe(false);

    const matching = findSongsMatchingSequence(songs, [
      { rootPc: 2, quality: 'm7' },
      { rootPc: 7, quality: '7' },
      { rootPc: 0, quality: 'maj7' },
    ]);
    expect(matching.map((m) => m.slug)).toEqual(['autumn-leaves', 'fly-me']);
  });
});
