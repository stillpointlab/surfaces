// Harness fixtures for `@stillpointlab/songs-app` (`npm run dev`).
// Mounts `<spl-songs-app>` over an in-memory songs snapshot (supporting live
// ops and navigation between Repertoire spreadsheet and Song Page) plus a
// standalone `<spl-songs-create>` fixture wired to `songsCore.seed`.
import '../src/element/create.js';
import '../src/shell/index.js';

import { answerOps, ok } from '@stillpointlab/common-format/app';

import { answerCreate, CREATE_TARGETS } from '../../../../tooling/harness/create-host';
import { songsFromChanges } from '../src/changes.js';
import { songsCore } from '../src/core.js';
import { licksSeedContent, planSongsCreate } from '../src/seeds.js';
import { stringifyFreshYaml } from '../src/yamlRewrite.js';

import type { HarnessElements, HarnessFormat } from '../../../../tooling/harness/types';
import type { SongsElementOps } from '../src/core.js';
import type { SongsCreateFields } from '../src/createRules.js';
import type { SongsCreate } from '../src/element/create.js';
import type { SongsApp } from '../src/shell/index.js';
import type { SongsSnapshot } from '../src/space.js';
import type { LibraryLick, PracticeSessionEntry, SongFile } from '../src/types.js';

const SHELL_TAG = 'spl-songs-app';
const CREATE_TAG = 'spl-songs-create';

const SAMPLE_SONGS: Record<string, SongFile> = {
  'autumn-leaves': {
    title: 'Autumn Leaves',
    artist: 'Joseph Kosma',
    sheet_key: 'Gm',
    my_key: 'Am',
    bpm: 132,
    rhythm: 'Medium Swing',
    stage: 'memorized',
    time_signature: '4/4',
    form: ['A', 'A', 'B'],
    repeats: {
      A: { first_ending_bar: 4, second_ending: '| Gm7 |' },
    },
    sections: {
      A: '| Cm7 | F7 | Bbmaj7 | Ebmaj7 |\n| Am7b5 | D7b9 | Gm7 | % |',
      B: '| Am7b5 | D7b9 | Gm7 | % |\n| Cm7 | F7 | Bbmaj7 | Ebmaj7 |',
    },
    variations: {
      pass2: {
        name: 'Pass 2 (Tritone Subs)',
        overrides: { 'A:2': '| F7 B7 |', 'B:2': '| D7b9 Ab7 |' },
      },
    },
    arrangements: {
      triads: {
        name: 'Zone 4–7 Triads',
        defaults: { voicing_category: 'triad', fret_zone: '4-7' },
        slots: {},
      },
    },
    lyrics: {
      A: 'The falling | leaves drift by the | window | the autumn | leaves of red and gold |',
    },
    pdf: { file: 'realbook-vol1.pdf', page: 36 },
    references: [
      {
        id: 'yt-cannonball',
        platform: 'youtube',
        kind: 'performance',
        label: 'Cannonball Adderley & Miles Davis',
        url: 'https://www.youtube.com/watch?v=u37RF5xKNq8',
      },
      {
        id: 'sp-evans',
        platform: 'spotify',
        kind: 'performance',
        label: 'Bill Evans Trio (Portrait in Jazz)',
        url: 'https://open.spotify.com/track/4cG7HUWYHBV6R6tHn1gxrl',
      },
    ],
    tabs: [
      {
        id: 'head-a',
        name: 'Head Melody (A section)',
        bars: 'A:1–A:4',
        key: 'Am',
        ascii: [
          'e|---------5---|--7---8---7---|--5-----------|',
          'B|--5--7-8-----|--------------|------8---6---|',
          'G|-------------|--------------|--------------|',
        ].join('\n'),
      },
    ],
    capabilities: {
      counters: { listened: 5 },
      completed: ['form_heart', 'play_chart', 'play_time'],
    },
  },
  'blue-bossa': {
    title: 'Blue Bossa',
    artist: 'Kenny Dorham',
    sheet_key: 'Cm',
    my_key: 'Dm',
    bpm: 128,
    rhythm: 'Bossa Nova',
    stage: 'in_progress',
    time_signature: '4/4',
    sections: {
      A: '| Cm7 | % | Fm7 | % |\n| Dm7b5 | G7b9 | Cm7 | % |',
      B: '| Ebm7 | Ab7 | Dbmaj7 | % |\n| Dm7b5 | G7b9 | Cm7 | Dm7b5 G7b9 |',
    },
    capabilities: {
      counters: { listened: 3 },
      completed: ['form_heart'],
    },
  },
  'all-the-things-you-are': {
    title: 'All The Things You Are',
    artist: 'Jerome Kern',
    sheet_key: 'Ab',
    my_key: 'Ab',
    bpm: 144,
    rhythm: 'Medium-Up Swing',
    stage: 'picked',
    time_signature: '4/4',
    sections: {
      A: '| Fm7 | Bbm7 | Eb7 | Abmaj7 |\n| Dbmaj7 | Dm7 G7 | Cmaj7 | % |',
    },
  },
  'fly-me-to-the-moon': {
    title: 'Fly Me To The Moon',
    artist: 'Bart Howard',
    sheet_key: 'C',
    my_key: 'C',
    bpm: 118,
    rhythm: 'Fox Trot',
    stage: 'memorized',
    time_signature: '4/4',
    sections: {
      A: '| Am7 | Dm7 | G7 | Cmaj7 |\n| Fmaj7 | Bm7b5 | E7b9 | Am7 |',
    },
    capabilities: {
      counters: { listened: 5 },
      completed: ['form_heart', 'play_chart'],
    },
  },
};

const SAMPLE_LICKS: readonly LibraryLick[] = [
  {
    id: 'bh-minor-251-am',
    name: 'Barry Harris Minor ii–V–i Enclosure',
    progression: 'Bm7b5 -> E7b9 -> Am7',
    key: 'Am',
    zone: '4-7',
    tags: ['minor-251', 'barry-harris'],
    match_qualities: ['m7b5', '7b9', 'm7'],
    ascii: [
      'e|--------------5--7--8--7--5---|',
      'B|-----5--6--8----------------5-|',
      'G|--7---------------------------|',
    ].join('\n'),
  },
  {
    id: 'major-251-guide-tones-c',
    name: 'Guide-Tone ii–V–I Resolution',
    progression: 'Dm7 -> G7 -> Cmaj7',
    key: 'C',
    zone: '4-7',
    tags: ['major-251', 'turnaround'],
    match_qualities: ['m7', '7', 'maj7'],
    ascii: [
      'e|--------5--7--8--7--5--------|',
      'B|--6--8-----------------8--5--|',
      'G|-----------------------------|',
    ].join('\n'),
  },
];

const SAMPLE_SESSIONS: readonly PracticeSessionEntry[] = [
  {
    date: '2026-12-28',
    type: 'song',
    item: 'Autumn Leaves (Am)',
    song_id: 'autumn-leaves',
    details: 'Comping & Form',
    mins: 20,
  },
  {
    date: '2026-12-29',
    type: 'drill',
    item: 'Dm7 → G7 → Cmaj7 → Fmaj7',
    details: '68 BPM · Fox Trot · Stay in Zone · connecting',
    bpm: 68,
    rhythm: 'Fox Trot',
    mins: 15,
    fluency: 'connecting',
  },
  {
    date: '2026-12-29',
    type: 'lick',
    item: 'Barry Harris Minor ii–V–i Enclosure',
    details: '80 BPM · Bm7b5 -> E7b9 -> Am7 · Zone 4-7 · Key Am',
    bpm: 80,
    mins: 10,
  },
];

function buildSampleSnapshot(): SongsSnapshot {
  const plan = planSongsCreate({ folder: 'repertoire', title: 'Jazz Guitar Repertoire' });
  if (!plan.ok) throw new Error(plan.message);
  const files: Record<string, string> = {};
  for (const f of plan.files) files[f.path] = f.content;
  files['repertoire/library/licks.yaml'] = licksSeedContent(SAMPLE_LICKS);
  files['repertoire/log/sessions.jsonl'] =
    SAMPLE_SESSIONS.map((s) => JSON.stringify(s)).join('\n') + '\n';
  for (const [slug, song] of Object.entries(SAMPLE_SONGS)) {
    files[`repertoire/songs/${slug}.yaml`] = stringifyFreshYaml(song);
  }
  const paths = [...Object.keys(files), 'repertoire/pdfs/realbook-vol1.pdf'].sort();
  return { manifestPath: plan.manifestPath, paths, files };
}

let snapshot = buildSampleSnapshot();
let dirtyPaths = new Set<string>();
let currentRoute: { type: 'space' } | { type: 'song'; slug: string } = { type: 'space' };
let stopShell: (() => void) | null = null;
let stopCreate: (() => void) | null = null;
let createTarget = CREATE_TARGETS['a folder']!;

function facts() {
  const changes = [...dirtyPaths].map((path) => ({ status: 'changed' as const, path }));
  return songsFromChanges(changes, snapshot).facts;
}

function projectCurrent(shell: SongsApp): void {
  const state = songsCore.project(snapshot, currentRoute, facts());
  shell.setState({
    base: '#/app/repertoire/songs.yaml',
    location: 'harness',
    view: currentRoute,
    state,
  });
}

function showMode(elements: HarnessElements, mode: 'shell' | 'create'): void {
  const shellBlock = elements.extras[SHELL_TAG]?.closest<HTMLElement>('.extra-block');
  const createBlock = elements.extras[CREATE_TAG]?.closest<HTMLElement>('.extra-block');
  if (shellBlock) shellBlock.hidden = mode !== 'shell';
  if (createBlock) createBlock.hidden = mode !== 'create';
}

function wireShell(elements: HarnessElements): SongsApp {
  const shell = elements.extras[SHELL_TAG] as SongsApp;
  if (!stopShell) {
    const stopOps = answerOps<
      SongsElementOps & { 'file-url': { op: { path: string }; reply: { url: string } } }
    >(shell, async (op) => {
      if (op.type === 'file-url') {
        return ok({ url: '' });
      }
      const applied = songsCore.apply(snapshot, op as never);
      if (!applied.ok) return applied;
      const nextFiles = { ...snapshot.files };
      const nextPaths = new Set(snapshot.paths);
      for (const change of applied.changes) {
        dirtyPaths.add(change.path);
        if (change.kind === 'delete') {
          delete nextFiles[change.path];
          nextPaths.delete(change.path);
        } else {
          nextFiles[change.path] = change.content;
          nextPaths.add(change.path);
        }
      }
      snapshot = { ...snapshot, files: nextFiles, paths: [...nextPaths].sort() };
      const rec = op as { type: string; slug?: string };
      if (
        rec.type === 'update-song' ||
        rec.type === 'update-song-capabilities' ||
        rec.type === 'update-song-slot'
      ) {
        const state = songsCore.project(snapshot, { type: 'song', slug: rec.slug ?? '' }, facts())!;
        shell.learn(op, { state });
        return ok({ state });
      }
      const space = songsCore.project(snapshot, { type: 'space' }, facts())!;
      shell.learn(op, { space });
      return ok({ space });
    });

    const onNavigate = (event: Event): void => {
      const href = (event as CustomEvent<{ href?: string }>).detail?.href ?? '';
      event.preventDefault();
      const match = /\/song\/([^/?#]+)/.exec(href);
      currentRoute = match
        ? { type: 'song', slug: decodeURIComponent(match[1]!) }
        : { type: 'space' };
      projectCurrent(shell);
    };
    shell.addEventListener('navigate', onNavigate);
    stopShell = () => {
      stopOps();
      shell.removeEventListener('navigate', onNavigate);
    };
  }
  return shell;
}

function wireCreate(elements: HarnessElements): SongsCreate {
  const form = elements.extras[CREATE_TAG] as SongsCreate;
  stopCreate ??= answerCreate<SongsCreateFields>(form, {
    seed: (input) => songsCore.seed(input),
    target: () => createTarget,
    created: (plan) => {
      const files: Record<string, string> = {};
      for (const f of plan.files) {
        if ('content' in f) files[f.path] = f.content;
      }
      snapshot = { manifestPath: plan.manifestPath, paths: Object.keys(files).sort(), files };
      dirtyPaths = new Set();
      currentRoute = { type: 'space' };
      const shell = wireShell(elements);
      showMode(elements, 'shell');
      projectCurrent(shell);
    },
  });
  return form;
}

const format: HarnessFormat = {
  elements: { extra: [SHELL_TAG, CREATE_TAG] },
  fixtures: {
    'Repertoire (Shell)': {
      content: 'Jazz Guitar Repertoire with 3 songs and all 5 starter library packs.',
      apply: (elements) => {
        const shell = wireShell(elements);
        currentRoute = { type: 'space' };
        showMode(elements, 'shell');
        projectCurrent(shell);
      },
    },
    'Song Page: Autumn Leaves': {
      content: 'Autumn Leaves detail page with repeats, variations, lyrics, tabs, PDF & YouTube.',
      apply: (elements) => {
        const shell = wireShell(elements);
        currentRoute = { type: 'song', slug: 'autumn-leaves' };
        showMode(elements, 'shell');
        projectCurrent(shell);
      },
    },
    'Create dialog': {
      content: '<spl-songs-create> with all 5 starter library packs selected by default.',
      apply: (elements) => {
        const form = wireCreate(elements);
        showMode(elements, 'create');
        form.setState({});
      },
    },
  },
  controls: [
    {
      kind: 'select',
      label: 'Create in',
      options: Object.keys(CREATE_TARGETS),
      initial: 'a folder',
      apply: (_elements, value) => {
        createTarget = CREATE_TARGETS[value] ?? CREATE_TARGETS['a folder']!;
      },
    },
  ],
};

export default format;
