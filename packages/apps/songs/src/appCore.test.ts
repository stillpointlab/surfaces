import { describeAppCore } from '@stillpointlab/common-format/testing/app';
import { expect } from 'vitest';

import { songsCore } from './core.js';
import { detectSongsAt, songsScopePaths } from './detection.js';
import { parseChordsFile, parseLicksFile, parseNoteSetsFile } from './library.js';
import { songsLifecycle } from './lifecycle.js';
import { parseSongsManifest } from './manifest.js';
import { songsModule } from './module.js';
import {
  SONGS_CHORDS_RELPATH,
  SONGS_LICKS_RELPATH,
  SONGS_LOG_RELPATH,
  SONGS_MANIFEST_FILENAME,
  SONGS_NOTE_SETS_RELPATH,
} from './paths.js';
import { parseSessionLog } from './sessionLog.js';
import { parseSongFile } from './songFile.js';

import type { SharedSongsSongState, SharedSongsSpace } from './types.js';
import type { FolderNode } from '@stillpointlab/common-format/app';
import type {
  AppCoreRoundTrip,
  AppFixture,
  AppMountResult,
} from '@stillpointlab/common-format/testing/app';

const minimalFixture: AppFixture = {
  'songs.yaml': 'version: 1\n',
  'songs/blue-bossa.yaml': [
    'title: Blue Bossa',
    'artist: Kenny Dorham',
    'sheet_key: Cm',
    'my_key: Em',
    'bpm: 128',
    'rhythm: Bossa Nova',
    'stage: memorized',
    'sections:',
    '  A: "| Cm7 | % | Fm7 | % |"',
    '',
  ].join('\n'),
};

const configuredFixture: AppFixture = {
  'songs.yaml': [
    '# Personal jazz guitar repertoire manifest.',
    'version: 1',
    'title: Jazz Guitar Repertoire',
    '# Where local lead-sheet PDFs live.',
    'pdf_dir: pdfs',
    'voicing_categories:',
    '  - id: triad',
    '    label: Triads',
    '  - id: cowboy',
    '    label: Cowboy Chords',
    'capabilities:',
    '  - id: immersion',
    '    label: Immersion',
    '    items:',
    '      - id: listened',
    '        label: Listened to 5+ versions',
    '        kind: counter',
    '        target: 5',
    '      - id: form_heart',
    '        label: Know form by heart',
    '        kind: check',
    '  - id: comping',
    '    label: Comping',
    '    items:',
    '      - id: play_chart',
    '        label: Play along with chart',
    '        kind: check',
    '',
  ].join('\n'),
  'library/chords.yaml': [
    '# Movable & concrete voicings kept by hand and by the app.',
    'voicings:',
    '  # High triad grip',
    '  - id: triad-maj-123-root',
    '    name: Major Triad (1-2-3)',
    '    quality: maj',
    '    categories:',
    '      - triad',
    '    movable: true',
    '    root_string: 3',
    '    notes:',
    '      - string: 3',
    '        offset: 2',
    '        role: root',
    '      - string: 2',
    '        offset: 2',
    '        role: tone',
    '      - string: 1',
    '        offset: 0',
    '        role: tone',
    '',
  ].join('\n'),
  'library/note-sets.yaml': [
    '# Unified scales and arpeggios.',
    'note_sets:',
    '  - id: arp-m7',
    '    name: Min7 Arpeggio',
    '    kind: arpeggio',
    '    intervals: [0, 3, 7, 10]',
    '  - id: dorian',
    '    name: Dorian',
    '    kind: scale',
    '    intervals: [0, 2, 3, 5, 7, 9, 10]',
    '',
  ].join('\n'),
  'library/licks.yaml': [
    '# Turnaround licks bank.',
    'licks:',
    '  - id: lick-1',
    '    name: Barry Harris Enclosure',
    '    progression: Bm7b5 -> E7b9 -> Am7',
    '    key: Am',
    '    tags: [minor-251]',
    '    ascii: |',
    '      e|--5--7--8--7--5---|',
    '      B|--6---------------|',
    '',
  ].join('\n'),
  'songs/autumn-leaves.yaml': [
    '# Autumn Leaves in Am (transposed from Gm sheet).',
    'title: Autumn Leaves',
    'artist: Joseph Kosma',
    'sheet_key: Gm',
    'my_key: Am',
    'bpm: 132',
    'rhythm: Medium Swing',
    'stage: memorized',
    'form: [A, A, B]',
    'repeats:',
    '  A:',
    '    first_ending_bar: 4',
    '    second_ending: "| Gm7 |"',
    '# Main sections',
    'sections:',
    '  A: |',
    '    | Cm7 | F7 | Bbmaj7 | Ebmaj7 |',
    '  B: |',
    '    | Am7b5 | D7b9 | Gm7 | % |',
    'arrangements:',
    '  triads:',
    '    name: Mid-Neck Triads',
    '    defaults:',
    '      voicing_category: triad',
    '      fret_zone: "4-7"',
    '    slots: {}',
    'capabilities:',
    '  counters:',
    '    listened: 3',
    '  completed:',
    '    - form_heart',
    '',
  ].join('\n'),
  'songs/fly-me.yaml': [
    'title: Fly Me To The Moon',
    'artist: Bart Howard',
    'sheet_key: C',
    'my_key: C',
    'bpm: 118',
    'rhythm: Fox Trot',
    'stage: in_progress',
    'sections:',
    '  A: "| Am7 | Dm7 | G7 | Cmaj7 |"',
    '',
  ].join('\n'),
  'log/sessions.jsonl':
    '{"date":"2026-12-28","type":"song","item":"Autumn Leaves (Am)","song_id":"autumn-leaves","details":"Comping","mins":20}\n',
  // Binary PDF (not part of text scope, discovered via paths) and non-app file.
  'pdfs/realbook-vol1.pdf': '%PDF-1.4\n',
  'notes.md': 'Practice notes outside the songs scope.\n',
};

function mount(files: AppFixture, manifestPath: string): AppMountResult {
  const parsed = parseSongsManifest(files[manifestPath] ?? '');
  if (!parsed.ok) return { ok: false, errors: parsed.details };
  const nodes: FolderNode[] = Object.keys(files).map((path) => ({ path, type: 'blob' }));
  const detection = detectSongsAt(manifestPath, nodes, [], parsed.manifest.pdf_dir);
  return {
    ok: true,
    scope: songsScopePaths(detection),
    warnings: parsed.warnings,
  };
}

function reparses(path: string, text: string): boolean {
  if (path.endsWith(SONGS_MANIFEST_FILENAME)) return parseSongsManifest(text).ok;
  if (path.endsWith(SONGS_CHORDS_RELPATH)) return parseChordsFile(text).ok;
  if (path.endsWith(SONGS_NOTE_SETS_RELPATH)) return parseNoteSetsFile(text).ok;
  if (path.endsWith(SONGS_LICKS_RELPATH)) return parseLicksFile(text).ok;
  if (path.endsWith(SONGS_LOG_RELPATH)) return parseSessionLog(text).warnings.length === 0;
  return parseSongFile(text).ok;
}

const ROUND_TRIPS: AppCoreRoundTrip[] = [
  {
    name: 'create a song',
    fixture: 'configured',
    op: {
      type: 'create-song',
      song: {
        title: 'All of Me',
        artist: 'Gerald Marks',
        sheet_key: 'C',
        my_key: 'C',
        bpm: 124,
        rhythm: 'Fox Trot',
        stage: 'picked',
        sections: { A: '| Cmaj7 | % | E7b9 | % |' },
      },
    },
    view: { type: 'space' },
  },
  {
    name: 'update a song',
    fixture: 'configured',
    op: {
      type: 'update-song',
      slug: 'autumn-leaves',
      patch: { bpm: 138, my_key: 'Bm' },
    },
    view: { type: 'song', slug: 'autumn-leaves' },
  },
  {
    name: 'delete a song',
    fixture: 'configured',
    op: {
      type: 'delete-song',
      slug: 'fly-me',
    },
    view: { type: 'space' },
  },
  {
    name: 'update song capabilities',
    fixture: 'configured',
    op: {
      type: 'update-song-capabilities',
      slug: 'autumn-leaves',
      setCounter: { id: 'listened', value: 5 },
      toggle: { id: 'play_chart', done: true },
    },
    view: { type: 'song', slug: 'autumn-leaves' },
  },
  {
    name: 'update song slot override',
    fixture: 'configured',
    op: {
      type: 'update-song-slot',
      slug: 'autumn-leaves',
      arrangementId: 'triads',
      slotId: 'A:1.1',
      override: { voicing: 'triad-maj-123-root', arpeggio: 'arp-m7', scale: 'dorian' },
    },
    view: { type: 'song', slug: 'autumn-leaves' },
  },
  {
    name: 'add a chord voicing',
    fixture: 'configured',
    op: {
      type: 'add-voicing',
      voicing: {
        id: 'cowboy-c',
        name: 'Open C',
        quality: 'maj',
        categories: ['cowboy'],
        movable: false,
        key_root: 'C',
        notes: [
          { string: 5, fret: 3, role: 'root' },
          { string: 3, fret: 0, role: 'tone' },
        ],
      },
    },
    view: { type: 'space' },
  },
  {
    name: 'add a note set',
    fixture: 'configured',
    op: {
      type: 'add-note-set',
      noteSet: {
        id: 'pent-maj',
        name: 'Major Pentatonic',
        kind: 'scale',
        intervals: [0, 2, 4, 7, 9],
      },
    },
    view: { type: 'space' },
  },
  {
    name: 'add a lick',
    fixture: 'configured',
    op: {
      type: 'add-lick',
      lick: {
        id: 'lick-2',
        name: 'Guide-Tone Line',
        progression: 'Dm7 -> G7 -> Cmaj7',
        key: 'C',
        ascii: 'e|--5--8--7--|',
      },
    },
    view: { type: 'space' },
  },
  {
    name: 'append practice log',
    fixture: 'configured',
    op: {
      type: 'append-practice-log',
      entry: {
        date: '2026-12-30',
        type: 'drill',
        item: 'Dm7 -> G7 -> Cmaj7',
        details: 'Rows 4-7',
        bpm: 72,
        rhythm: 'Swing',
        mins: 15,
        fluency: 'connecting',
      },
    },
    view: { type: 'space' },
  },
  {
    name: 'update manifest',
    fixture: 'configured',
    op: {
      type: 'update-manifest',
      title: 'Jazz Guitar Repertoire v2',
    },
    view: { type: 'space' },
  },
];

const showsDirty =
  (path: string, kind: 'manifest' | 'library' | 'song' | 'log', newFile?: true) =>
  (state: object): void => {
    expect((state as SharedSongsSpace | SharedSongsSongState).dirty).toContainEqual({
      path,
      kind,
      ...(newFile ? { newFile } : {}),
    });
  };

describeAppCore('songs', {
  manifest: 'songs.yaml',
  lifecycle: songsLifecycle,
  fixtures: { minimal: minimalFixture, configured: configuredFixture },
  mount,
  core: {
    core: songsCore,
    facts: { enabled: true, dirty: [] },
    reparses,
    ops: ROUND_TRIPS,
  },
  module: {
    module: songsModule,
    ops: ROUND_TRIPS.map(({ name, fixture, op }) => ({ name, fixture, op })),
    overLong: {
      type: 'update-manifest',
      title: 'x'.repeat(200),
    },
    pages: [
      { name: 'the overview', fixture: 'configured', path: '' },
      { name: 'the overview without title', fixture: 'minimal', path: '' },
      { name: 'a song page', fixture: 'configured', path: '/song/autumn-leaves' },
      {
        name: 'a slug with slash',
        fixture: 'configured',
        path: '/song/a%2Fb',
        answers: 'not-found',
      },
      {
        name: 'a missing song',
        fixture: 'configured',
        path: '/song/no-such-song',
        answers: 'missing',
      },
    ],
    changes: [
      {
        name: 'an edited song',
        fixture: 'configured',
        changes: [{ path: 'songs/autumn-leaves.yaml', status: 'changed' }],
        view: { type: 'song', slug: 'autumn-leaves' },
        shows: showsDirty('songs/autumn-leaves.yaml', 'song'),
      },
      {
        name: 'manifest, library, log, and non-app file changes',
        fixture: 'configured',
        changes: [
          { path: 'songs.yaml', status: 'changed' },
          { path: 'library/chords.yaml', status: 'changed' },
          { path: 'log/sessions.jsonl', status: 'new' },
          { path: 'notes.md', status: 'changed' },
        ],
        view: { type: 'space' },
        shows: (state) => {
          showsDirty('songs.yaml', 'manifest')(state);
          showsDirty('library/chords.yaml', 'library')(state);
          showsDirty('log/sessions.jsonl', 'log', true)(state);
          expect((state as SharedSongsSpace).dirty).toHaveLength(3);
        },
      },
    ],
  },
});
