import { describe, expect, it } from 'vitest';

import { parseChordsFile, parseLicksFile, parseNoteSetsFile } from './library.js';
import {
  DEFAULT_SONGS_CAPABILITIES,
  capabilityStepForRatio,
  computeCapabilityProgress,
  parseSongsManifest,
} from './manifest.js';
import {
  STARTER_CAGED_VOICINGS,
  STARTER_COWBOY_VOICINGS,
  STARTER_HIDDEN_UPPER_VOICINGS,
  STARTER_NOTE_SETS,
  STARTER_TRIAD_VOICINGS,
  placeSongsCreate,
  planSongsCreate,
} from './seeds.js';
import { appendSessionLogLine, parseSessionLog } from './sessionLog.js';
import { parseSongFile } from './songFile.js';

describe('songs.yaml manifest schema & capabilities', () => {
  it('parses a minimal manifest and fills default 4 capability groups + categories + pdf_dir', () => {
    const parsed = parseSongsManifest('version: 1\n');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.manifest.version).toBe(1);
    expect(parsed.manifest.pdf_dir).toBe('pdfs');
    expect(parsed.manifest.capabilities.map((g) => g.id)).toEqual([
      'immersion',
      'comping',
      'melody',
      'switch',
    ]);
    expect(parsed.manifest.voicing_categories.length).toBeGreaterThanOrEqual(6);
  });

  it('loads custom capability groups dynamically and computes stepped completion ratios', () => {
    const yaml = [
      'version: 1',
      'title: Jazz Repertoire',
      'pdf_dir: charts/pdfs',
      'capabilities:',
      '  - id: ear',
      '    label: Ear Training',
      '    items:',
      '      - id: listens',
      '        label: Listen 4x',
      '        kind: counter',
      '        target: 4',
      '      - id: sing_roots',
      '        label: Sing bass line',
      '        kind: check',
      '  - id: solo',
      '    label: Soloing',
      '    items:',
      '      - id: guide_tones',
      '        label: Guide tone lines',
      '        kind: check',
      '',
    ].join('\n');

    const parsed = parseSongsManifest(yaml);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.manifest.pdf_dir).toBe('charts/pdfs');

    const empty = computeCapabilityProgress(parsed.manifest.capabilities);
    expect(empty.map((g) => g.step)).toEqual(['empty', 'empty']);

    const partial = computeCapabilityProgress(parsed.manifest.capabilities, {
      counters: { listens: 2 },
      completed: ['guide_tones'],
    });
    // ear: (2/4 + 0) / 2 = 0.25 -> 'started'; solo: 1/1 -> 'complete'
    expect(partial[0].ratio).toBeCloseTo(0.25);
    expect(partial[0].step).toBe('started');
    expect(partial[1].ratio).toBe(1);
    expect(partial[1].step).toBe('complete');

    expect(capabilityStepForRatio(0)).toBe('empty');
    expect(capabilityStepForRatio(0.2)).toBe('started');
    expect(capabilityStepForRatio(0.5)).toBe('midway');
    expect(capabilityStepForRatio(0.8)).toBe('nearly');
    expect(capabilityStepForRatio(1)).toBe('complete');

    // Default 4-group progress check
    const defProg = computeCapabilityProgress(DEFAULT_SONGS_CAPABILITIES, {
      counters: { listened: 5 },
      completed: ['form_heart', 'play_chart', 'play_time'],
    });
    expect(defProg[0].step).toBe('complete');
    expect(defProg[1].step).toBe('nearly');
    expect(defProg[2].step).toBe('empty');
  });

  it('refuses invalid YAML, bad pdf_dir paths, and duplicate ids without throwing', () => {
    expect(parseSongsManifest('version: [\n').ok).toBe(false);
    expect(parseSongsManifest('version: 1\npdf_dir: ../outside\n').ok).toBe(false);
    expect(parseSongsManifest('version: 1\npdf_dir: /abs/pdfs\n').ok).toBe(false);
    const dup = parseSongsManifest(
      [
        'version: 1',
        'capabilities:',
        '  - id: a',
        '    label: A',
        '    items:',
        '      - id: x',
        '        label: X',
        '        kind: check',
        '  - id: a',
        '    label: A2',
        '    items:',
        '      - id: y',
        '        label: Y',
        '        kind: check',
      ].join('\n')
    );
    expect(dup.ok).toBe(false);
  });
});

describe('library YAML schemas (chords, note-sets, licks)', () => {
  it('validates movable and concrete voicings and rejects negative offsets or missing key_root', () => {
    const valid = parseChordsFile(
      [
        'voicings:',
        '  - id: m1',
        '    name: Movable Triad',
        '    quality: maj',
        '    categories: [triad]',
        '    movable: true',
        '    notes:',
        '      - { string: 3, offset: 2, role: root }',
        '      - { string: 2, offset: 2, role: tone }',
        '      - { string: 1, offset: 0, role: tone }',
        '  - id: c1',
        '    name: Open C',
        '    quality: maj',
        '    categories: [cowboy]',
        '    movable: false',
        '    key_root: C',
        '    notes:',
        '      - { string: 5, fret: 3, role: root }',
        '      - { string: 3, fret: 0, role: tone }',
      ].join('\n')
    );
    expect(valid.ok).toBe(true);

    const negOffset = parseChordsFile(
      [
        'voicings:',
        '  - id: bad',
        '    name: Bad',
        '    quality: maj',
        '    categories: [triad]',
        '    movable: true',
        '    notes:',
        '      - { string: 3, offset: -1, role: root }',
      ].join('\n')
    );
    expect(negOffset.ok).toBe(false);

    const missingKeyRoot = parseChordsFile(
      [
        'voicings:',
        '  - id: bad-concrete',
        '    name: Missing key_root',
        '    quality: maj',
        '    categories: [cowboy]',
        '    movable: false',
        '    notes:',
        '      - { string: 5, fret: 3, role: root }',
      ].join('\n')
    );
    expect(missingKeyRoot.ok).toBe(false);

    expect(parseChordsFile('voicings: [broken').ok).toBe(false);
  });

  it('validates note-sets and licks without throwing on broken YAML', () => {
    const ns = parseNoteSetsFile(
      [
        'note_sets:',
        '  - id: dorian',
        '    name: Dorian',
        '    kind: scale',
        '    intervals: [7, 0, 2, 3, 5, 9, 10, 0]',
      ].join('\n')
    );
    expect(ns.ok).toBe(true);
    if (ns.ok) expect(ns.data.note_sets[0].intervals).toEqual([0, 2, 3, 5, 7, 9, 10]);
    expect(
      parseNoteSetsFile('note_sets: [{ id: x, name: X, kind: scale, intervals: [12] }]').ok
    ).toBe(false);
    expect(parseNoteSetsFile(':::bad').ok).toBe(false);

    const licks = parseLicksFile(
      [
        'licks:',
        '  - id: l1',
        '    name: Enclosure',
        '    progression: Dm7 -> G7 -> Cmaj7',
        '    key: C',
        '    ascii: |',
        '      e|--5--7--|',
      ].join('\n')
    );
    expect(licks.ok).toBe(true);
    expect(parseLicksFile('licks: [unclosed').ok).toBe(false);
  });
});

describe('song YAML & session JSONL schemas', () => {
  it('validates a full song file and keeps pdf schema open for future CM locators', () => {
    const yaml = [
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
      'sections:',
      '  A: |',
      '    | Cm7 | F7 | Bbmaj7 | Ebmaj7 |',
      '  B: |',
      '    | Am7b5 | D7b9 | Gm7 | % |',
      'pdf:',
      '  file: realbook-vol1.pdf',
      '  page: 36',
      '  cm_library_id: lib_future',
      'references:',
      '  - id: yt1',
      '    platform: youtube',
      '    kind: performance',
      '    label: Cannonball Adderley',
      '    url: https://www.youtube.com/watch?v=u37RF5xKNq8',
      '',
    ].join('\n');

    const parsed = parseSongFile(yaml);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.song.pdf?.cm_library_id).toBe('lib_future');
    }

    const badPdf = parseSongFile(yaml.replace('realbook-vol1.pdf', '../secret.pdf'));
    expect(badPdf.ok).toBe(false);
    expect(parseSongFile('title: [broken').ok).toBe(false);
  });

  it('parses sessions.jsonl with warnings on bad lines and appends strictly without modifying prior lines', () => {
    const initial =
      '{"date":"2026-12-28","type":"song","item":"Autumn Leaves","details":"Comping","mins":20}\n' +
      'not json\n' +
      '{"date":"bad","type":"song","item":"X","details":"","mins":5}\n';
    const parsed = parseSessionLog(initial);
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.warnings).toHaveLength(2);

    const base =
      '{"date":"2026-12-28","type":"song","item":"Autumn Leaves","details":"Comping","mins":20}\r\n';
    const next = appendSessionLogLine(base, {
      date: '2026-12-29',
      type: 'drill',
      item: 'Dm7 -> G7 -> Cmaj7',
      details: 'Stay in zone 4-7',
      bpm: 80,
      rhythm: 'Fox Trot',
      mins: 15,
      fluency: 'connecting',
    });
    expect(next.startsWith(base)).toBe(true);
    expect(next.endsWith('\r\n')).toBe(true);
    expect(parseSessionLog(next).entries).toHaveLength(2);
  });
});

describe('starter library packs & planSongsCreate', () => {
  it('defaults to all 5 packs selected and seeds valid YAML for partial or full selections', () => {
    const defaultPlan = planSongsCreate({ title: 'My Repertoire' });
    expect(defaultPlan.ok).toBe(true);
    if (!defaultPlan.ok) return;
    expect(defaultPlan.manifestPath).toBe('repertoire/songs.yaml');
    const chordsFile = defaultPlan.files.find((f) => f.path.endsWith('library/chords.yaml'))!;
    const chords = parseChordsFile(chordsFile.content);
    expect(chords.ok).toBe(true);
    const totalStarterVoicings =
      STARTER_TRIAD_VOICINGS.length +
      STARTER_CAGED_VOICINGS.length +
      STARTER_COWBOY_VOICINGS.length +
      STARTER_HIDDEN_UPPER_VOICINGS.length;
    if (chords.ok) expect(chords.data.voicings).toHaveLength(totalStarterVoicings);

    const triadsOnlyPlan = planSongsCreate({
      title: 'Minimal',
      starterPacks: {
        triads: true,
        caged: false,
        cowboy: false,
        hiddenUpper: false,
        noteSets: false,
      },
    });
    expect(triadsOnlyPlan.ok).toBe(true);
    if (triadsOnlyPlan.ok) {
      const onlyChords = parseChordsFile(
        triadsOnlyPlan.files.find((f) => f.path.endsWith('library/chords.yaml'))!.content
      );
      expect(onlyChords.ok).toBe(true);
      if (onlyChords.ok)
        expect(onlyChords.data.voicings).toHaveLength(STARTER_TRIAD_VOICINGS.length);
    }

    const allPlan = planSongsCreate({
      folder: 'music/jazz',
      title: 'Jazz Study',
      starterPacks: {
        triads: true,
        caged: true,
        cowboy: true,
        hiddenUpper: true,
        noteSets: true,
      },
    });
    expect(allPlan.ok).toBe(true);
    if (!allPlan.ok) return;

    const allChords = parseChordsFile(
      allPlan.files.find((f) => f.path === 'music/jazz/library/chords.yaml')!.content
    );
    expect(allChords.ok).toBe(true);
    if (allChords.ok) {
      const cats = new Set(allChords.data.voicings.flatMap((v) => v.categories));
      expect(cats.has('triad')).toBe(true);
      expect(cats.has('caged')).toBe(true);
      expect(cats.has('cowboy')).toBe(true);
      expect(cats.has('hidden-upper')).toBe(true);
      expect(cats.has('ted-greene')).toBe(true);
      expect(allChords.data.voicings.filter((v) => !v.movable)).toHaveLength(
        STARTER_COWBOY_VOICINGS.length
      );
      expect(allChords.data.voicings.some((v) => v.notes.some((n) => n.role === 'optional'))).toBe(
        true
      );
      expect(STARTER_HIDDEN_UPPER_VOICINGS.length).toBeGreaterThanOrEqual(4);
    }

    const allNoteSets = parseNoteSetsFile(
      allPlan.files.find((f) => f.path === 'music/jazz/library/note-sets.yaml')!.content
    );
    expect(allNoteSets.ok).toBe(true);
    if (allNoteSets.ok) {
      const sizes = new Set(allNoteSets.data.note_sets.map((ns) => ns.intervals.length));
      expect([...sizes].sort()).toEqual([3, 4, 5, 6, 7, 8]);
      expect(allNoteSets.data.note_sets).toHaveLength(STARTER_NOTE_SETS.length);
    }

    // placeSongsCreate checks collisions
    const placed = placeSongsCreate(allPlan, { taken: ['README.md'] });
    expect(placed.ok).toBe(true);
    const conflict = placeSongsCreate(allPlan, { taken: ['music/jazz/songs.yaml'] });
    expect(conflict.ok).toBe(false);
  });

  it('refuses root folder and unsafe pdfDir', () => {
    expect(planSongsCreate({ folder: '' }).ok).toBe(false);
    expect(planSongsCreate({ pdfDir: '../pdfs' }).ok).toBe(false);
  });
});
