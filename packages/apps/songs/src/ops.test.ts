import { describe, expect, it } from 'vitest';

import { parseChordsFile, parseLicksFile, parseNoteSetsFile } from './library.js';
import { parseSongsManifest } from './manifest.js';
import {
  addLick,
  addNoteSet,
  addVoicing,
  appendPracticeLog,
  createSong,
  deleteSong,
  updateManifest,
  updateSong,
  updateSongCapabilities,
  updateSongSlot,
} from './ops.js';
import { parseSessionLog } from './sessionLog.js';
import { parseSongFile } from './songFile.js';
import { projectSongsSong, projectSongsSpace } from './space.js';

import type { SongsSnapshot } from './space.js';
import type { FileChange } from '@stillpointlab/common-format/app';

function applyChanges(snapshot: SongsSnapshot, changes: readonly FileChange[]): SongsSnapshot {
  const files: Record<string, string | null> = { ...snapshot.files };
  const pathSet = new Set(snapshot.paths);
  for (const c of changes) {
    if (c.kind === 'delete') {
      delete files[c.path];
      pathSet.delete(c.path);
    } else if (c.kind === 'move') {
      delete files[c.from];
      pathSet.delete(c.from);
      files[c.path] = c.content;
      pathSet.add(c.path);
    } else {
      files[c.path] = c.content;
      pathSet.add(c.path);
    }
  }
  return { ...snapshot, paths: [...pathSet], files };
}

function makeBaseSnapshot(): SongsSnapshot {
  const files: Record<string, string> = {
    'repertoire/songs.yaml': [
      '# Jazz repertoire manifest',
      'version: 1',
      'title: Jazz Guitar Repertoire',
      'pdf_dir: pdfs',
      '',
    ].join('\n'),
    'repertoire/songs/autumn-leaves.yaml': [
      '# Classic standard',
      'title: Autumn Leaves',
      'artist: Joseph Kosma',
      'sheet_key: Gm',
      'my_key: Am',
      'bpm: 132',
      'rhythm: Medium Swing',
      'stage: memorized',
      'sections:',
      '  A: "| Cm7 | F7 | Bbmaj7 | Ebmaj7 |"',
      'arrangements:',
      '  triads:',
      '    name: Mid-Neck Triads',
      '    defaults:',
      '      fret_zone: "4-7"',
      '    slots: {}',
      'capabilities:',
      '  counters:',
      '    listened: 3',
      '  completed:',
      '    - form_heart',
      '',
    ].join('\n'),
    'repertoire/pdfs/realbook-vol1.pdf': '%PDF-binary',
  };
  return {
    manifestPath: 'repertoire/songs.yaml',
    paths: Object.keys(files),
    files,
  };
}

describe('songs core ops', () => {
  it('creates, updates, updates capabilities/slots, and deletes songs', () => {
    let snap = makeBaseSnapshot();

    // create-song
    const created = createSong(snap, {
      song: {
        title: 'Blue Bossa',
        artist: 'Kenny Dorham',
        sheet_key: 'Cm',
        my_key: 'Em',
        bpm: 128,
        rhythm: 'Bossa Nova',
        stage: 'in_progress',
        sections: { A: '| Cm7 | % | Fm7 | % |' },
      },
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.slug).toBe('blue-bossa');
    expect(created.path).toBe('repertoire/songs/blue-bossa.yaml');
    snap = applyChanges(snap, created.changes);

    // duplicate create refused
    const dup = createSong(snap, {
      slug: 'blue-bossa',
      song: {
        title: 'Blue Bossa',
        artist: 'Kenny Dorham',
        sheet_key: 'Cm',
        my_key: 'Em',
        bpm: 128,
        rhythm: 'Bossa Nova',
        stage: 'in_progress',
        sections: { A: '| Cm7 |' },
      },
    });
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.code).toBe('SONGS_SONG_EXISTS');

    // update-song
    const updated = updateSong(snap, {
      slug: 'autumn-leaves',
      patch: { bpm: 140, my_key: 'Bm' },
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    snap = applyChanges(snap, updated.changes);
    const afterUpdate = parseSongFile(snap.files['repertoire/songs/autumn-leaves.yaml']!);
    expect(afterUpdate.ok && afterUpdate.song.bpm).toBe(140);
    expect(afterUpdate.ok && afterUpdate.song.my_key).toBe('Bm');

    // update-song-capabilities
    const caps = updateSongCapabilities(snap, {
      slug: 'autumn-leaves',
      setCounter: { id: 'listened', value: 5 },
      toggle: { id: 'play_chart', done: true },
    });
    expect(caps.ok).toBe(true);
    if (!caps.ok) return;
    snap = applyChanges(snap, caps.changes);
    const songView = projectSongsSong(snap, 'autumn-leaves', { enabled: true, dirty: [] });
    expect(songView?.capabilityProgress[0].step).toBe('complete');

    // update-song-slot (set and then clear)
    const slotSet = updateSongSlot(snap, {
      slug: 'autumn-leaves',
      arrangementId: 'triads',
      slotId: 'A:1.1',
      override: { voicing: 'triad-min-123-root', arpeggio: 'arp-m7', scale: 'dorian' },
    });
    expect(slotSet.ok).toBe(true);
    if (!slotSet.ok) return;
    snap = applyChanges(snap, slotSet.changes);
    const withSlot = parseSongFile(snap.files['repertoire/songs/autumn-leaves.yaml']!);
    expect(withSlot.ok && withSlot.song.arrangements?.triads.slots?.['A:1.1']?.voicing).toBe(
      'triad-min-123-root'
    );

    const missingArr = updateSongSlot(snap, {
      slug: 'autumn-leaves',
      arrangementId: 'nope',
      slotId: 'A:1.1',
      override: null,
    });
    expect(missingArr.ok).toBe(false);
    if (!missingArr.ok) expect(missingArr.code).toBe('SONGS_ARRANGEMENT_NOT_FOUND');

    // delete-song
    const del = deleteSong(snap, { slug: 'blue-bossa' });
    expect(del.ok).toBe(true);
    if (!del.ok) return;
    expect(del.changes).toEqual([{ kind: 'delete', path: 'repertoire/songs/blue-bossa.yaml' }]);
    snap = applyChanges(snap, del.changes);
    const space = projectSongsSpace(snap, { enabled: true, dirty: [] });
    expect(space?.songs.map((s) => s.slug)).toEqual(['autumn-leaves']);
    expect(space?.pdfFiles).toEqual(['realbook-vol1.pdf']);
  });

  it('adds library items, appends practice log strictly, and updates manifest', () => {
    let snap = makeBaseSnapshot();

    // add-voicing creates library/chords.yaml if missing, then appends & prevents duplicate ids
    const v1 = addVoicing(snap, {
      voicing: {
        id: 'custom-maj7',
        name: 'Custom Maj7',
        quality: 'maj7',
        categories: ['drop-2'],
        movable: true,
        notes: [
          { string: 4, offset: 0, role: 'root' },
          { string: 3, offset: 2, role: 'tone' },
        ],
      },
    });
    expect(v1.ok).toBe(true);
    if (!v1.ok) return;
    expect(v1.changes[0].kind).toBe('create');
    snap = applyChanges(snap, v1.changes);

    const vDup = addVoicing(snap, {
      voicing: {
        id: 'custom-maj7',
        name: 'Dup',
        quality: 'maj7',
        categories: ['drop-2'],
        movable: true,
        notes: [{ string: 4, offset: 0, role: 'root' }],
      },
    });
    expect(vDup.ok).toBe(false);
    if (!vDup.ok) expect(vDup.code).toBe('SONGS_VOICING_EXISTS');

    const v2 = addVoicing(snap, {
      voicing: {
        id: 'open-c',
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
    });
    expect(v2.ok).toBe(true);
    if (!v2.ok) return;
    expect(v2.changes[0].kind).toBe('write');
    snap = applyChanges(snap, v2.changes);
    const chords = parseChordsFile(snap.files['repertoire/library/chords.yaml']!);
    expect(chords.ok && chords.data.voicings).toHaveLength(2);

    // add-note-set
    const ns1 = addNoteSet(snap, {
      noteSet: {
        id: 'bebop-dom',
        name: 'Bebop Dominant',
        kind: 'scale',
        intervals: [0, 2, 4, 5, 7, 9, 10, 11],
      },
    });
    expect(ns1.ok).toBe(true);
    if (!ns1.ok) return;
    snap = applyChanges(snap, ns1.changes);
    const noteSets = parseNoteSetsFile(snap.files['repertoire/library/note-sets.yaml']!);
    expect(noteSets.ok && noteSets.data.note_sets[0].id).toBe('bebop-dom');

    // add-lick
    const l1 = addLick(snap, {
      lick: {
        id: 'enclosure-1',
        name: 'Minor ii-V-i Enclosure',
        progression: 'Bm7b5 -> E7b9 -> Am7',
        key: 'Am',
        ascii: 'e|--5--7--8--|\nB|--6--------|',
      },
    });
    expect(l1.ok).toBe(true);
    if (!l1.ok) return;
    snap = applyChanges(snap, l1.changes);
    const licks = parseLicksFile(snap.files['repertoire/library/licks.yaml']!);
    expect(licks.ok && licks.data.licks[0].id).toBe('enclosure-1');

    // append-practice-log (create then strict append)
    const log1 = appendPracticeLog(snap, {
      entry: {
        date: '2026-12-29',
        type: 'song',
        item: 'Autumn Leaves (Am)',
        song_id: 'autumn-leaves',
        details: 'Comping',
        mins: 20,
      },
    });
    expect(log1.ok).toBe(true);
    if (!log1.ok) return;
    snap = applyChanges(snap, log1.changes);
    const firstLogContent = snap.files['repertoire/log/sessions.jsonl']!;

    const log2 = appendPracticeLog(snap, {
      entry: {
        date: '2026-12-30',
        type: 'drill',
        item: 'Dm7 -> G7 -> Cmaj7',
        details: 'Stay in zone 4-7',
        bpm: 72,
        mins: 15,
        fluency: 'fluid',
      },
    });
    expect(log2.ok).toBe(true);
    if (!log2.ok) return;
    snap = applyChanges(snap, log2.changes);
    expect(snap.files['repertoire/log/sessions.jsonl']!.startsWith(firstLogContent)).toBe(true);
    expect(parseSessionLog(snap.files['repertoire/log/sessions.jsonl']!).entries).toHaveLength(2);

    // update-manifest
    const mf = updateManifest(snap, {
      title: 'Updated Jazz Book',
      voicing_categories: [
        { id: 'triad', label: 'Triads' },
        { id: 'custom', label: 'Custom Shapes' },
      ],
    });
    expect(mf.ok).toBe(true);
    if (!mf.ok) return;
    snap = applyChanges(snap, mf.changes);
    const parsedManifest = parseSongsManifest(snap.files['repertoire/songs.yaml']!);
    expect(parsedManifest.ok && parsedManifest.manifest.title).toBe('Updated Jazz Book');
    expect(parsedManifest.ok && parsedManifest.manifest.voicing_categories).toHaveLength(2);
  });
});
