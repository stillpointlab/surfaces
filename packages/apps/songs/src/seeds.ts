/**
 * Starter library packs (`triads`, `caged`, `cowboy`, `hiddenUpper`, `noteSets`)
 * and `planSongsCreate` / `placeSongsCreate` for creating a new `songs` space.
 */
import { fail, ok, placeNewFiles } from '@stillpointlab/common-format/app';

import { checkSongsCreate, resolveStarterPacks } from './createRules.js';
import { parseChordsFile, parseLicksFile, parseNoteSetsFile } from './library.js';
import {
  DEFAULT_SONGS_CAPABILITIES,
  DEFAULT_VOICING_CATEGORIES,
  parseSongsManifest,
} from './manifest.js';
import {
  SONGS_CHORDS_RELPATH,
  SONGS_DEFAULT_FOLDER,
  SONGS_DEFAULT_PDF_DIR,
  SONGS_LICKS_RELPATH,
  SONGS_LOG_RELPATH,
  SONGS_MANIFEST_FILENAME,
  SONGS_NOTE_SETS_RELPATH,
  joinSongsPath,
} from './paths.js';
import { stringifyFreshYaml } from './yamlRewrite.js';

import type { SongsCreateFields, SongsStarterPacks } from './createRules.js';
import type { LibraryLick, LibraryNoteSet, LibraryVoicing, SongsManifest } from './types.js';
import type { FileChange, Result } from '@stillpointlab/common-format/app';

// ---- Starter Voicing Packs -------------------------------------------------

/**
 * 3-string close-voiced movable triads across string sets `1-2-3`, `2-3-4`,
 * `3-4-5`, `4-5-6`. Every movable shape anchors its lowest fretted note at
 * `offset: 0` so it slides cleanly down to fret 1 without negative frets.
 */
export const STARTER_TRIAD_VOICINGS: readonly LibraryVoicing[] = [
  // String set 1-2-3 (G-B-e)
  {
    id: 'triad-maj-123-root',
    name: 'Major Triad (Str 1–2–3, Root Pos)',
    quality: 'maj',
    qualities: ['maj', 'maj7', '6'],
    categories: ['triad'],
    movable: true,
    root_string: 3,
    string_set: '1-2-3',
    notes: [
      { string: 3, offset: 2, role: 'root', label: '1' },
      { string: 2, offset: 2, role: 'tone', label: '3' },
      { string: 1, offset: 0, role: 'tone', label: '5' },
    ],
  },
  {
    id: 'triad-maj-123-inv1',
    name: 'Major Triad (Str 1–2–3, 1st Inv)',
    quality: 'maj',
    qualities: ['maj', 'maj7', '6'],
    categories: ['triad'],
    movable: true,
    root_string: 1,
    string_set: '1-2-3',
    notes: [
      { string: 3, offset: 1, role: 'tone', label: '3' },
      { string: 2, offset: 0, role: 'tone', label: '5' },
      { string: 1, offset: 0, role: 'root', label: '1' },
    ],
  },
  {
    id: 'triad-maj-123-inv2',
    name: 'Major Triad (Str 1–2–3, 2nd Inv)',
    quality: 'maj',
    qualities: ['maj', 'maj7', '6'],
    categories: ['triad'],
    movable: true,
    root_string: 2,
    string_set: '1-2-3',
    notes: [
      { string: 3, offset: 0, role: 'tone', label: '5' },
      { string: 2, offset: 1, role: 'root', label: '1' },
      { string: 1, offset: 0, role: 'tone', label: '3' },
    ],
  },
  {
    id: 'triad-min-123-root',
    name: 'Minor Triad (Str 1–2–3, Root Pos)',
    quality: 'm',
    qualities: ['m', 'm7', 'm6'],
    categories: ['triad'],
    movable: true,
    root_string: 3,
    string_set: '1-2-3',
    notes: [
      { string: 3, offset: 2, role: 'root', label: '1' },
      { string: 2, offset: 1, role: 'tone', label: 'b3' },
      { string: 1, offset: 0, role: 'tone', label: '5' },
    ],
  },
  // String set 2-3-4 (D-G-B)
  {
    id: 'triad-maj-234-root',
    name: 'Major Triad (Str 2–3–4, Root Pos)',
    quality: 'maj',
    qualities: ['maj', 'maj7', '6'],
    categories: ['triad'],
    movable: true,
    root_string: 4,
    string_set: '2-3-4',
    notes: [
      { string: 4, offset: 2, role: 'root', label: '1' },
      { string: 3, offset: 1, role: 'tone', label: '3' },
      { string: 2, offset: 0, role: 'tone', label: '5' },
    ],
  },
  {
    id: 'triad-maj-234-inv1',
    name: 'Major Triad (Str 2–3–4, 1st Inv)',
    quality: 'maj',
    qualities: ['maj', 'maj7', '6'],
    categories: ['triad'],
    movable: true,
    root_string: 2,
    string_set: '2-3-4',
    notes: [
      { string: 4, offset: 1, role: 'tone', label: '3' },
      { string: 3, offset: 0, role: 'tone', label: '5' },
      { string: 2, offset: 1, role: 'root', label: '1' },
    ],
  },
  {
    id: 'triad-min-234-root',
    name: 'Minor Triad (Str 2–3–4, Root Pos)',
    quality: 'm',
    qualities: ['m', 'm7', 'm6'],
    categories: ['triad'],
    movable: true,
    root_string: 4,
    string_set: '2-3-4',
    notes: [
      { string: 4, offset: 2, role: 'root', label: '1' },
      { string: 3, offset: 0, role: 'tone', label: 'b3' },
      { string: 2, offset: 0, role: 'tone', label: '5' },
    ],
  },
  // String set 3-4-5 (A-D-G)
  {
    id: 'triad-maj-345-root',
    name: 'Major Triad (Str 3–4–5, Root Pos)',
    quality: 'maj',
    qualities: ['maj', 'maj7', '6'],
    categories: ['triad'],
    movable: true,
    root_string: 5,
    string_set: '3-4-5',
    notes: [
      { string: 5, offset: 3, role: 'root', label: '1' },
      { string: 4, offset: 2, role: 'tone', label: '3' },
      { string: 3, offset: 0, role: 'tone', label: '5' },
    ],
  },
  {
    id: 'triad-min-345-root',
    name: 'Minor Triad (Str 3–4–5, Root Pos)',
    quality: 'm',
    qualities: ['m', 'm7', 'm6'],
    categories: ['triad'],
    movable: true,
    root_string: 5,
    string_set: '3-4-5',
    notes: [
      { string: 5, offset: 3, role: 'root', label: '1' },
      { string: 4, offset: 1, role: 'tone', label: 'b3' },
      { string: 3, offset: 0, role: 'tone', label: '5' },
    ],
  },
  // String set 4-5-6 (E-A-D)
  {
    id: 'triad-maj-456-root',
    name: 'Major Triad (Str 4–5–6, Root Pos)',
    quality: 'maj',
    qualities: ['maj', 'maj7', '6'],
    categories: ['triad'],
    movable: true,
    root_string: 6,
    string_set: '4-5-6',
    notes: [
      { string: 6, offset: 3, role: 'root', label: '1' },
      { string: 5, offset: 2, role: 'tone', label: '3' },
      { string: 4, offset: 0, role: 'tone', label: '5' },
    ],
  },
  {
    id: 'triad-min-456-root',
    name: 'Minor Triad (Str 4–5–6, Root Pos)',
    quality: 'm',
    qualities: ['m', 'm7', 'm6'],
    categories: ['triad'],
    movable: true,
    root_string: 6,
    string_set: '4-5-6',
    notes: [
      { string: 6, offset: 3, role: 'root', label: '1' },
      { string: 5, offset: 1, role: 'tone', label: 'b3' },
      { string: 4, offset: 0, role: 'tone', label: '5' },
    ],
  },
  {
    id: 'triad-dim-123-root',
    name: 'Dim Triad (Str 1–2–3, Root Pos)',
    quality: 'dim7',
    qualities: ['dim7', 'm7b5'],
    categories: ['triad'],
    movable: true,
    root_string: 3,
    string_set: '1-2-3',
    notes: [
      { string: 3, offset: 2, role: 'root', label: '1' },
      { string: 2, offset: 1, role: 'tone', label: 'b3' },
      { string: 1, offset: 0, role: 'tone', label: 'b5' },
    ],
  },
];

/** Movable CAGED major, minor, and dominant 7 shapes anchored at lowest fretted note. */
export const STARTER_CAGED_VOICINGS: readonly LibraryVoicing[] = [
  {
    id: 'caged-c-maj',
    name: 'CAGED C-Form Major',
    quality: 'maj',
    qualities: ['maj', 'maj7'],
    categories: ['caged'],
    movable: true,
    root_string: 5,
    notes: [
      { string: 5, offset: 3, role: 'root', label: '1' },
      { string: 4, offset: 2, role: 'tone', label: '3' },
      { string: 3, offset: 0, role: 'tone', label: '5' },
      { string: 2, offset: 1, role: 'root', label: '1' },
      { string: 1, offset: 0, role: 'tone', label: '3' },
    ],
  },
  {
    id: 'caged-a-maj',
    name: 'CAGED A-Form Major',
    quality: 'maj',
    qualities: ['maj', 'maj7'],
    categories: ['caged'],
    movable: true,
    root_string: 5,
    notes: [
      { string: 5, offset: 0, role: 'root', label: '1' },
      { string: 4, offset: 2, role: 'tone', label: '5' },
      { string: 3, offset: 2, role: 'root', label: '1' },
      { string: 2, offset: 2, role: 'tone', label: '3' },
      { string: 1, offset: 0, role: 'tone', label: '5' },
    ],
  },
  {
    id: 'caged-g-maj',
    name: 'CAGED G-Form Major',
    quality: 'maj',
    qualities: ['maj', 'maj7'],
    categories: ['caged'],
    movable: true,
    root_string: 6,
    notes: [
      { string: 6, offset: 3, role: 'root', label: '1' },
      { string: 5, offset: 2, role: 'tone', label: '3' },
      { string: 4, offset: 0, role: 'tone', label: '5' },
      { string: 3, offset: 0, role: 'root', label: '1' },
      { string: 2, offset: 0, role: 'tone', label: '3' },
      { string: 1, offset: 3, role: 'root', label: '1' },
    ],
  },
  {
    id: 'caged-e-maj',
    name: 'CAGED E-Form Major',
    quality: 'maj',
    qualities: ['maj', 'maj7'],
    categories: ['caged'],
    movable: true,
    root_string: 6,
    notes: [
      { string: 6, offset: 0, role: 'root', label: '1' },
      { string: 5, offset: 2, role: 'tone', label: '5' },
      { string: 4, offset: 2, role: 'root', label: '1' },
      { string: 3, offset: 1, role: 'tone', label: '3' },
      { string: 2, offset: 0, role: 'tone', label: '5' },
      { string: 1, offset: 0, role: 'root', label: '1' },
    ],
  },
  {
    id: 'caged-d-maj',
    name: 'CAGED D-Form Major',
    quality: 'maj',
    qualities: ['maj', 'maj7'],
    categories: ['caged'],
    movable: true,
    root_string: 4,
    notes: [
      { string: 4, offset: 0, role: 'root', label: '1' },
      { string: 3, offset: 2, role: 'tone', label: '5' },
      { string: 2, offset: 3, role: 'root', label: '1' },
      { string: 1, offset: 2, role: 'tone', label: '3' },
    ],
  },
  {
    id: 'caged-e-min',
    name: 'CAGED E-Form Minor',
    quality: 'm',
    qualities: ['m', 'm7'],
    categories: ['caged'],
    movable: true,
    root_string: 6,
    notes: [
      { string: 6, offset: 0, role: 'root', label: '1' },
      { string: 5, offset: 2, role: 'tone', label: '5' },
      { string: 4, offset: 2, role: 'root', label: '1' },
      { string: 3, offset: 0, role: 'tone', label: 'b3' },
      { string: 2, offset: 0, role: 'tone', label: '5' },
      { string: 1, offset: 0, role: 'root', label: '1' },
    ],
  },
  {
    id: 'caged-a-min',
    name: 'CAGED A-Form Minor',
    quality: 'm',
    qualities: ['m', 'm7'],
    categories: ['caged'],
    movable: true,
    root_string: 5,
    notes: [
      { string: 5, offset: 0, role: 'root', label: '1' },
      { string: 4, offset: 2, role: 'tone', label: '5' },
      { string: 3, offset: 2, role: 'root', label: '1' },
      { string: 2, offset: 1, role: 'tone', label: 'b3' },
      { string: 1, offset: 0, role: 'tone', label: '5' },
    ],
  },
  {
    id: 'caged-e-dom7',
    name: 'CAGED E-Form Dom7',
    quality: '7',
    qualities: ['7', '9', '13'],
    categories: ['caged'],
    movable: true,
    root_string: 6,
    notes: [
      { string: 6, offset: 0, role: 'root', label: '1' },
      { string: 5, offset: 2, role: 'tone', label: '5' },
      { string: 4, offset: 0, role: 'tone', label: 'b7' },
      { string: 3, offset: 1, role: 'tone', label: '3' },
      { string: 2, offset: 0, role: 'tone', label: '5' },
      { string: 1, offset: 0, role: 'root', label: '1' },
    ],
  },
  {
    id: 'caged-a-dom7',
    name: 'CAGED A-Form Dom7',
    quality: '7',
    qualities: ['7', '9', '13'],
    categories: ['caged'],
    movable: true,
    root_string: 5,
    notes: [
      { string: 5, offset: 0, role: 'root', label: '1' },
      { string: 4, offset: 2, role: 'tone', label: '5' },
      { string: 3, offset: 0, role: 'tone', label: 'b7' },
      { string: 2, offset: 2, role: 'tone', label: '3' },
      { string: 1, offset: 0, role: 'tone', label: '5' },
    ],
  },
  {
    id: 'caged-c-dom7',
    name: 'CAGED C-Form Dom7',
    quality: '7',
    qualities: ['7', '9'],
    categories: ['caged'],
    movable: true,
    root_string: 5,
    notes: [
      { string: 5, offset: 2, role: 'root', label: '1' },
      { string: 4, offset: 1, role: 'tone', label: '3' },
      { string: 3, offset: 2, role: 'tone', label: 'b7' },
      { string: 2, offset: 0, role: 'root', label: '1' },
    ],
  },
];

/** Concrete (`movable: false`) open-position cowboy chords. */
export const STARTER_COWBOY_VOICINGS: readonly LibraryVoicing[] = [
  {
    id: 'cowboy-c',
    name: 'Open C',
    quality: 'maj',
    categories: ['cowboy'],
    movable: false,
    key_root: 'C',
    root_string: 5,
    notes: [
      { string: 5, fret: 3, role: 'root', label: '1' },
      { string: 4, fret: 2, role: 'tone', label: '3' },
      { string: 3, fret: 0, role: 'tone', label: '5' },
      { string: 2, fret: 1, role: 'root', label: '1' },
      { string: 1, fret: 0, role: 'tone', label: '3' },
    ],
  },
  {
    id: 'cowboy-a',
    name: 'Open A',
    quality: 'maj',
    categories: ['cowboy'],
    movable: false,
    key_root: 'A',
    root_string: 5,
    notes: [
      { string: 5, fret: 0, role: 'root', label: '1' },
      { string: 4, fret: 2, role: 'tone', label: '5' },
      { string: 3, fret: 2, role: 'root', label: '1' },
      { string: 2, fret: 2, role: 'tone', label: '3' },
      { string: 1, fret: 0, role: 'tone', label: '5' },
    ],
  },
  {
    id: 'cowboy-g',
    name: 'Open G',
    quality: 'maj',
    categories: ['cowboy'],
    movable: false,
    key_root: 'G',
    root_string: 6,
    notes: [
      { string: 6, fret: 3, role: 'root', label: '1' },
      { string: 5, fret: 2, role: 'tone', label: '3' },
      { string: 4, fret: 0, role: 'tone', label: '5' },
      { string: 3, fret: 0, role: 'root', label: '1' },
      { string: 2, fret: 0, role: 'tone', label: '3' },
      { string: 1, fret: 3, role: 'root', label: '1' },
    ],
  },
  {
    id: 'cowboy-e',
    name: 'Open E',
    quality: 'maj',
    categories: ['cowboy'],
    movable: false,
    key_root: 'E',
    root_string: 6,
    notes: [
      { string: 6, fret: 0, role: 'root', label: '1' },
      { string: 5, fret: 2, role: 'tone', label: '5' },
      { string: 4, fret: 2, role: 'root', label: '1' },
      { string: 3, fret: 1, role: 'tone', label: '3' },
      { string: 2, fret: 0, role: 'tone', label: '5' },
      { string: 1, fret: 0, role: 'root', label: '1' },
    ],
  },
  {
    id: 'cowboy-d',
    name: 'Open D',
    quality: 'maj',
    categories: ['cowboy'],
    movable: false,
    key_root: 'D',
    root_string: 4,
    notes: [
      { string: 4, fret: 0, role: 'root', label: '1' },
      { string: 3, fret: 2, role: 'tone', label: '5' },
      { string: 2, fret: 3, role: 'root', label: '1' },
      { string: 1, fret: 2, role: 'tone', label: '3' },
    ],
  },
  {
    id: 'cowboy-am',
    name: 'Open Am',
    quality: 'm',
    categories: ['cowboy'],
    movable: false,
    key_root: 'A',
    root_string: 5,
    notes: [
      { string: 5, fret: 0, role: 'root', label: '1' },
      { string: 4, fret: 2, role: 'tone', label: '5' },
      { string: 3, fret: 2, role: 'root', label: '1' },
      { string: 2, fret: 1, role: 'tone', label: 'b3' },
      { string: 1, fret: 0, role: 'tone', label: '5' },
    ],
  },
  {
    id: 'cowboy-em',
    name: 'Open Em',
    quality: 'm',
    categories: ['cowboy'],
    movable: false,
    key_root: 'E',
    root_string: 6,
    notes: [
      { string: 6, fret: 0, role: 'root', label: '1' },
      { string: 5, fret: 2, role: 'tone', label: '5' },
      { string: 4, fret: 2, role: 'root', label: '1' },
      { string: 3, fret: 0, role: 'tone', label: 'b3' },
      { string: 2, fret: 0, role: 'tone', label: '5' },
      { string: 1, fret: 0, role: 'root', label: '1' },
    ],
  },
  {
    id: 'cowboy-dm',
    name: 'Open Dm',
    quality: 'm',
    categories: ['cowboy'],
    movable: false,
    key_root: 'D',
    root_string: 4,
    notes: [
      { string: 4, fret: 0, role: 'root', label: '1' },
      { string: 3, fret: 2, role: 'tone', label: '5' },
      { string: 2, fret: 3, role: 'root', label: '1' },
      { string: 1, fret: 1, role: 'tone', label: 'b3' },
    ],
  },
  {
    id: 'cowboy-e7',
    name: 'Open E7',
    quality: '7',
    categories: ['cowboy'],
    movable: false,
    key_root: 'E',
    root_string: 6,
    notes: [
      { string: 6, fret: 0, role: 'root', label: '1' },
      { string: 5, fret: 2, role: 'tone', label: '5' },
      { string: 4, fret: 0, role: 'tone', label: 'b7' },
      { string: 3, fret: 1, role: 'tone', label: '3' },
      { string: 2, fret: 0, role: 'tone', label: '5' },
      { string: 1, fret: 0, role: 'root', label: '1' },
    ],
  },
  {
    id: 'cowboy-a7',
    name: 'Open A7',
    quality: '7',
    categories: ['cowboy'],
    movable: false,
    key_root: 'A',
    root_string: 5,
    notes: [
      { string: 5, fret: 0, role: 'root', label: '1' },
      { string: 4, fret: 2, role: 'tone', label: '5' },
      { string: 3, fret: 0, role: 'tone', label: 'b7' },
      { string: 2, fret: 2, role: 'tone', label: '3' },
      { string: 1, fret: 0, role: 'tone', label: '5' },
    ],
  },
  {
    id: 'cowboy-d7',
    name: 'Open D7',
    quality: '7',
    categories: ['cowboy'],
    movable: false,
    key_root: 'D',
    root_string: 4,
    notes: [
      { string: 4, fret: 0, role: 'root', label: '1' },
      { string: 3, fret: 2, role: 'tone', label: '5' },
      { string: 2, fret: 1, role: 'tone', label: 'b7' },
      { string: 1, fret: 2, role: 'tone', label: '3' },
    ],
  },
  {
    id: 'cowboy-g7',
    name: 'Open G7',
    quality: '7',
    categories: ['cowboy'],
    movable: false,
    key_root: 'G',
    root_string: 6,
    notes: [
      { string: 6, fret: 3, role: 'root', label: '1' },
      { string: 5, fret: 2, role: 'tone', label: '3' },
      { string: 4, fret: 0, role: 'tone', label: '5' },
      { string: 3, fret: 0, role: 'root', label: '1' },
      { string: 2, fret: 0, role: 'tone', label: '3' },
      { string: 1, fret: 1, role: 'tone', label: 'b7' },
    ],
  },
  {
    id: 'cowboy-c7',
    name: 'Open C7',
    quality: '7',
    categories: ['cowboy'],
    movable: false,
    key_root: 'C',
    root_string: 5,
    notes: [
      { string: 5, fret: 3, role: 'root', label: '1' },
      { string: 4, fret: 2, role: 'tone', label: '3' },
      { string: 3, fret: 3, role: 'tone', label: 'b7' },
      { string: 2, fret: 1, role: 'root', label: '1' },
      { string: 1, fret: 0, role: 'tone', label: '3' },
    ],
  },
];

/** Barry Harris hidden dim7 / upper-structure & Ted Greene optional-melody shapes. */
export const STARTER_HIDDEN_UPPER_VOICINGS: readonly LibraryVoicing[] = [
  {
    id: 'hidden-dim7-over-7b9',
    name: 'Hidden Dim7 over 7♭9 (Str 1–2–3–4)',
    quality: '7b9',
    qualities: ['7b9', 'dim7'],
    categories: ['hidden-upper'],
    movable: true,
    string_set: '1-2-3-4',
    notes: [
      { string: 4, offset: 0, role: 'tone', label: '3' },
      { string: 3, offset: 1, role: 'tone', label: 'b7' },
      { string: 2, offset: 0, role: 'tone', label: 'b9' },
      { string: 1, offset: 1, role: 'tone', label: '5' },
    ],
  },
  {
    id: 'upper-min-b3-over-m7b5',
    name: 'Minor Triad on ♭3 (over m7♭5, Str 1–2–3)',
    quality: 'm7b5',
    qualities: ['m7b5'],
    categories: ['hidden-upper', 'triad'],
    movable: true,
    string_set: '1-2-3',
    notes: [
      { string: 3, offset: 2, role: 'tone', label: 'b3' },
      { string: 2, offset: 1, role: 'tone', label: 'b5' },
      { string: 1, offset: 0, role: 'tone', label: 'b7' },
    ],
  },
  {
    id: 'upper-maj-b3-over-m7',
    name: 'Major Triad on ♭3 (over m7, Str 1–2–3)',
    quality: 'm7',
    qualities: ['m7', 'm9'],
    categories: ['hidden-upper', 'triad'],
    movable: true,
    string_set: '1-2-3',
    notes: [
      { string: 3, offset: 2, role: 'tone', label: 'b3' },
      { string: 2, offset: 2, role: 'tone', label: '5' },
      { string: 1, offset: 0, role: 'tone', label: 'b7' },
    ],
  },
  {
    id: 'ted-greene-maj7-ghost-9',
    name: 'Ted Greene Maj7 + Ghost 9 (Drop-2)',
    quality: 'maj7',
    qualities: ['maj7', 'maj9'],
    categories: ['ted-greene', 'drop-2', 'hidden-upper'],
    movable: true,
    root_string: 4,
    string_set: '1-2-3-4',
    notes: [
      { string: 4, offset: 0, role: 'root', label: '1' },
      { string: 3, offset: 2, role: 'tone', label: '5' },
      { string: 2, offset: 2, role: 'tone', label: '7' },
      { string: 1, offset: 2, role: 'tone', label: '3' },
      { string: 1, offset: 0, role: 'optional', label: '9' },
    ],
  },
  {
    id: 'ted-greene-7b9-ghost-b13',
    name: 'Ted Greene 7♭9 + Ghost ♭13',
    quality: '7b9',
    qualities: ['7b9', '7alt'],
    categories: ['ted-greene', 'hidden-upper'],
    movable: true,
    root_string: 5,
    string_set: '1-2-3-4',
    notes: [
      { string: 4, offset: 0, role: 'tone', label: '3' },
      { string: 3, offset: 1, role: 'tone', label: 'b7' },
      { string: 2, offset: 0, role: 'tone', label: 'b9' },
      { string: 1, offset: 2, role: 'optional', label: 'b13' },
    ],
  },
];

// ---- Starter Note-Set Pack (3–8 Note Scales & Arpeggios) -------------------

export const STARTER_NOTE_SETS: readonly LibraryNoteSet[] = [
  // 3-note triads
  { id: 'triad-maj', name: 'Major Triad', kind: 'arpeggio', intervals: [0, 4, 7], tags: ['triad'] },
  { id: 'triad-min', name: 'Minor Triad', kind: 'arpeggio', intervals: [0, 3, 7], tags: ['triad'] },
  {
    id: 'triad-dim',
    name: 'Diminished Triad',
    kind: 'arpeggio',
    intervals: [0, 3, 6],
    tags: ['triad'],
  },
  {
    id: 'triad-aug',
    name: 'Augmented Triad',
    kind: 'arpeggio',
    intervals: [0, 4, 8],
    tags: ['triad'],
  },
  {
    id: 'upper-min-b3',
    name: 'Minor Triad on ♭3 (inside ø)',
    kind: 'cell',
    intervals: [0, 3, 7],
    root_offset: 3,
    tags: ['barry-harris', 'upper-structure'],
  },
  // 4-note arpeggios
  { id: 'arp-maj7', name: 'Maj7 Arpeggio', kind: 'arpeggio', intervals: [0, 4, 7, 11] },
  { id: 'arp-m7', name: 'Min7 Arpeggio', kind: 'arpeggio', intervals: [0, 3, 7, 10] },
  { id: 'arp-dom7', name: 'Dom7 Arpeggio', kind: 'arpeggio', intervals: [0, 4, 7, 10] },
  { id: 'arp-m7b5', name: 'Half-Dim (m7♭5) Arpeggio', kind: 'arpeggio', intervals: [0, 3, 6, 10] },
  { id: 'arp-dim7', name: 'Dim7 Arpeggio', kind: 'arpeggio', intervals: [0, 3, 6, 9] },
  {
    id: 'dim7-from-3rd',
    name: 'Dim7 from 3rd (Barry Harris)',
    kind: 'arpeggio',
    intervals: [0, 3, 6, 9],
    root_offset: 4,
    tags: ['barry-harris'],
  },
  // 5-note pentatonics
  {
    id: 'pent-maj',
    name: 'Major Pentatonic',
    kind: 'scale',
    intervals: [0, 2, 4, 7, 9],
    tags: ['pentatonic'],
  },
  {
    id: 'pent-min',
    name: 'Minor Pentatonic',
    kind: 'scale',
    intervals: [0, 3, 5, 7, 10],
    tags: ['pentatonic'],
  },
  // 6-note hexatonic scales
  {
    id: 'blues-hex',
    name: 'Minor Blues',
    kind: 'scale',
    intervals: [0, 3, 5, 6, 7, 10],
    tags: ['blues'],
  },
  {
    id: 'whole-tone',
    name: 'Whole Tone',
    kind: 'scale',
    intervals: [0, 2, 4, 6, 8, 10],
    tags: ['symmetric'],
  },
  // 7-note scales
  {
    id: 'ionian',
    name: 'Major (Ionian)',
    kind: 'scale',
    intervals: [0, 2, 4, 5, 7, 9, 11],
    tags: ['diatonic'],
  },
  {
    id: 'dorian',
    name: 'Dorian',
    kind: 'scale',
    intervals: [0, 2, 3, 5, 7, 9, 10],
    tags: ['diatonic'],
  },
  {
    id: 'mixolydian',
    name: 'Mixolydian',
    kind: 'scale',
    intervals: [0, 2, 4, 5, 7, 9, 10],
    tags: ['diatonic'],
  },
  {
    id: 'harmonic-minor',
    name: 'Harmonic Minor',
    kind: 'scale',
    intervals: [0, 2, 3, 5, 7, 8, 11],
    tags: ['minor'],
  },
  {
    id: 'melodic-minor',
    name: 'Melodic Minor',
    kind: 'scale',
    intervals: [0, 2, 3, 5, 7, 9, 11],
    tags: ['minor'],
  },
  // 8-note scales
  {
    id: 'bh-maj6-dim',
    name: 'Barry Harris Maj6 Dim',
    kind: 'scale',
    intervals: [0, 2, 4, 5, 7, 8, 9, 11],
    tags: ['barry-harris'],
  },
  {
    id: 'bh-min6-dim',
    name: 'Barry Harris Min6 Dim',
    kind: 'scale',
    intervals: [0, 2, 3, 5, 7, 8, 9, 11],
    tags: ['barry-harris'],
  },
  {
    id: 'dim-hw',
    name: 'Half-Whole Diminished',
    kind: 'scale',
    intervals: [0, 1, 3, 4, 6, 7, 9, 10],
    tags: ['symmetric', 'altered'],
  },
];

/** Assemble the selected starter voicing packs in deterministic order. */
export function buildStarterVoicings(packs?: SongsStarterPacks): LibraryVoicing[] {
  const flags = resolveStarterPacks(packs);
  const voicings: LibraryVoicing[] = [];
  if (flags.triads) voicings.push(...STARTER_TRIAD_VOICINGS);
  if (flags.caged) voicings.push(...STARTER_CAGED_VOICINGS);
  if (flags.cowboy) voicings.push(...STARTER_COWBOY_VOICINGS);
  if (flags.hiddenUpper) voicings.push(...STARTER_HIDDEN_UPPER_VOICINGS);
  return voicings;
}

/** Assemble the starter note-sets pack when enabled. */
export function buildStarterNoteSets(packs?: SongsStarterPacks): LibraryNoteSet[] {
  const flags = resolveStarterPacks(packs);
  return flags.noteSets ? [...STARTER_NOTE_SETS] : [];
}

/** Render a new `songs.yaml` manifest seed. */
export function manifestSeedContent(seed: { title?: string; pdfDir?: string } = {}): string {
  const manifest: SongsManifest = {
    version: 1,
    ...(seed.title !== undefined && seed.title.trim() !== '' ? { title: seed.title.trim() } : {}),
    pdf_dir: seed.pdfDir ?? SONGS_DEFAULT_PDF_DIR,
    voicing_categories: DEFAULT_VOICING_CATEGORIES.map((c) => ({ ...c })),
    capabilities: DEFAULT_SONGS_CAPABILITIES.map((g) => ({
      ...g,
      items: g.items.map((item) => ({ ...item })),
    })),
  };
  return stringifyFreshYaml(manifest, '# Songs app manifest (@stillpointlab/songs-app)');
}

/** Render a new `library/chords.yaml` seed. */
export function chordsSeedContent(voicings: readonly LibraryVoicing[]): string {
  return stringifyFreshYaml(
    { voicings },
    '# Chord voicings library (movable offsets relative to lowest fretted note; concrete shapes use absolute frets)'
  );
}

/** Render a new `library/note-sets.yaml` seed. */
export function noteSetsSeedContent(noteSets: readonly LibraryNoteSet[]): string {
  return stringifyFreshYaml(
    { note_sets: noteSets },
    '# Unified scales, arpeggios, and melodic cells (semitone interval arrays)'
  );
}

/** Render a new `library/licks.yaml` seed. */
export function licksSeedContent(licks: readonly LibraryLick[] = []): string {
  return stringifyFreshYaml({ licks }, '# Turnaround and cadence licks bank');
}

// ---- Create Plan -----------------------------------------------------------

export interface CreateSongsInput extends SongsCreateFields {
  /** Target folder inside the repository (repository root `''` is refused). */
  folder?: string;
}

export interface SongsCreatePlan {
  manifestPath: string;
  spacePath: string;
  files: (FileChange & { kind: 'create' })[];
}

/**
 * Plan the files for a new `songs` space: `songs.yaml`, `library/chords.yaml`,
 * `library/note-sets.yaml`, `library/licks.yaml`, and an empty `log/sessions.jsonl`.
 * All generated YAML files are self-validated before returning.
 */
export function planSongsCreate(input: CreateSongsInput = {}): Result<SongsCreatePlan> {
  const checked = checkSongsCreate(input);
  if (!checked.ok) return checked;

  const folder = input.folder ?? SONGS_DEFAULT_FOLDER;
  if (folder === '') {
    return fail(
      'SONGS_FOLDER_REQUIRED',
      'Choose a folder — a root-level songs manifest would prevent other apps in this repository'
    );
  }

  const manifestContent = manifestSeedContent({
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.pdfDir !== undefined ? { pdfDir: input.pdfDir } : {}),
  });
  const manifestCheck = parseSongsManifest(manifestContent);
  if (!manifestCheck.ok) {
    return fail('SONGS_MANIFEST_INVALID', manifestCheck.message, manifestCheck.details);
  }

  const voicings = buildStarterVoicings(input.starterPacks);
  const chordsContent = chordsSeedContent(voicings);
  const chordsCheck = parseChordsFile(chordsContent);
  if (!chordsCheck.ok) {
    return fail('SONGS_SEED_INVALID', `Invalid starter chords: ${chordsCheck.errors.join('; ')}`);
  }

  const noteSets = buildStarterNoteSets(input.starterPacks);
  const noteSetsContent = noteSetsSeedContent(noteSets);
  const noteSetsCheck = parseNoteSetsFile(noteSetsContent);
  if (!noteSetsCheck.ok) {
    return fail(
      'SONGS_SEED_INVALID',
      `Invalid starter note-sets: ${noteSetsCheck.errors.join('; ')}`
    );
  }

  const licksContent = licksSeedContent([]);
  const licksCheck = parseLicksFile(licksContent);
  if (!licksCheck.ok) {
    return fail('SONGS_SEED_INVALID', `Invalid starter licks: ${licksCheck.errors.join('; ')}`);
  }

  const manifestPath = joinSongsPath(folder, SONGS_MANIFEST_FILENAME);
  const files: SongsCreatePlan['files'] = [
    { kind: 'create', path: manifestPath, content: manifestContent },
    { kind: 'create', path: joinSongsPath(folder, SONGS_CHORDS_RELPATH), content: chordsContent },
    {
      kind: 'create',
      path: joinSongsPath(folder, SONGS_NOTE_SETS_RELPATH),
      content: noteSetsContent,
    },
    { kind: 'create', path: joinSongsPath(folder, SONGS_LICKS_RELPATH), content: licksContent },
    { kind: 'create', path: joinSongsPath(folder, SONGS_LOG_RELPATH), content: '' },
  ];

  return ok({ manifestPath, spacePath: folder, files });
}

/** Check that a create plan's files fit cleanly among a host's existing paths. */
export function placeSongsCreate(
  plan: SongsCreatePlan,
  paths: { taken: readonly string[]; reusable?: readonly string[] }
): Result<{ files: SongsCreatePlan['files'] }> {
  const placed = placeNewFiles(plan.files, paths);
  return placed.ok
    ? ok({ files: placed.files })
    : fail('SONGS_PATH_EXISTS', `“${placed.path}” already exists`);
}
