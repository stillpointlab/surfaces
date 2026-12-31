// @vitest-environment jsdom
/// <reference lib="dom" />
import './index.js';

import { ok } from '@stillpointlab/common-format/app';
import {
  describeAppElementContract,
  expectNoHostileMarkup,
  hostile,
  mount,
} from '@stillpointlab/common-format/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { songsCore } from '../core.js';
import { licksSeedContent, planSongsCreate } from '../seeds.js';
import { stringifyFreshYaml } from '../yamlRewrite.js';

import type { SongsSnapshot } from '../space.js';
import type { SharedSongsSongState, SharedSongsSpace, SongFile } from '../types.js';
import type { SongsApp, SongsNavigate } from './songs-app.js';
import type { AppShellInput } from '@stillpointlab/common-format/app';

const SAMPLE_SONG: SongFile = {
  title: 'Autumn Leaves',
  artist: 'Joseph Kosma',
  sheet_key: 'Gm',
  my_key: 'Am',
  bpm: 132,
  rhythm: 'Medium Swing',
  stage: 'memorized',
  sections: {
    A: '| Cm7 | F7 | Bbmaj7 | Ebmaj7 |',
    B: '| Am7b5 | D7b9 | Gm7 | % |',
  },
};

function makeSnapshot(): SongsSnapshot {
  const plan = planSongsCreate({ folder: 'repertoire', title: 'Jazz Repertoire' });
  if (!plan.ok) throw new Error(plan.message);
  const files: Record<string, string> = {};
  for (const f of plan.files) files[f.path] = f.content;
  files['repertoire/songs/autumn-leaves.yaml'] = stringifyFreshYaml(SAMPLE_SONG);
  files['repertoire/library/licks.yaml'] = licksSeedContent([
    {
      id: 'lick-1',
      name: 'Minor ii-V-i',
      progression: 'Bm7b5 -> E7b9 -> Am7',
      key: 'Am',
      tags: ['minor-251'],
      ascii: 'e|--5--7--8--|',
    },
  ]);
  return {
    manifestPath: plan.manifestPath,
    paths: Object.keys(files).sort(),
    files,
  };
}

const SNAPSHOT = makeSnapshot();
const FACTS = { enabled: true, dirty: [] };
const SPACE = songsCore.project(SNAPSHOT, { type: 'space' }, FACTS) as SharedSongsSpace;
const SONG = songsCore.project(
  SNAPSHOT,
  { type: 'song', slug: 'autumn-leaves' },
  FACTS
) as SharedSongsSongState;

const HOSTILE_EXCEPT = [
  'base',
  'type',
  'kind',
  'stage',
  'step',
  'slug',
  'platform',
  'quality',
  'qualities',
  'timeSignature',
  'time_signature',
  'fret_zone',
  'key',
  'myKey',
  'sheetKey',
  'my_key',
  'sheet_key',
  'key_root',
  'role',
  'date',
  'fluency',
  'id',
  'voicing',
  'arpeggio',
  'scale',
];

function spaceInput(overrides: Partial<AppShellInput> = {}): AppShellInput {
  return {
    base: '#/app/repertoire/songs.yaml',
    location: 'local',
    view: { type: 'space' },
    state: SPACE,
    ...overrides,
  };
}

function songInput(overrides: Partial<AppShellInput> = {}): AppShellInput {
  return {
    base: '#/app/repertoire/songs.yaml',
    location: 'local',
    view: { type: 'song', slug: 'autumn-leaves' },
    state: SONG,
    ...overrides,
  };
}

function mountShell(input: AppShellInput): SongsApp {
  const el = mount<SongsApp>('spl-songs-app');
  el.setState(input);
  return el;
}

afterEach(() => {
  document.body.replaceChildren();
});

describeAppElementContract<AppShellInput, SongsApp>('spl-songs-app', {
  state: spaceInput(),
  trigger: (el) => {
    el.querySelector<HTMLButtonElement>(
      '[data-action="nav-section"][data-section="practice"]'
    )!.click();
    el.querySelector<HTMLButtonElement>('[data-action="pr-log-drill"]')!.click();
  },
});

describe('<spl-songs-app> shell behavior', () => {
  it('translates internal song links into cancelable navigate events', async () => {
    const el = mountShell(spaceInput());
    await el.whenReady();

    const navigated: string[] = [];
    el.addEventListener('navigate', (event) => {
      event.preventDefault();
      navigated.push((event as CustomEvent<SongsNavigate>).detail.href);
    });

    el.querySelector<HTMLAnchorElement>('a.songs-row-link')!.click();
    expect(navigated).toEqual(['#/app/repertoire/songs.yaml/song/autumn-leaves']);
  });

  it('closes the song and navigates back to the repertoire list when clicking Repertoire on a song page', async () => {
    const el = mountShell(songInput());
    await el.whenReady();

    const navigated: string[] = [];
    el.addEventListener('navigate', (event) => {
      event.preventDefault();
      navigated.push((event as CustomEvent<SongsNavigate>).detail.href);
    });

    el.querySelector<HTMLAnchorElement>(
      '[data-action="nav-section"][data-section="repertoire"]'
    )!.click();
    expect(navigated).toEqual(['#/app/repertoire/songs.yaml']);
  });

  it('renders a missing-song status notice when a song state is null', async () => {
    const el = mountShell(songInput({ state: null }));
    await el.whenReady();
    expect(el.textContent).toContain('no longer in the repertoire');
  });

  it('learns updated space state from op replies', async () => {
    const el = mountShell(spaceInput());
    await el.whenReady();

    const nextSpace: SharedSongsSpace = {
      ...SPACE,
      sessions: [
        ...SPACE.sessions,
        {
          date: '2026-12-30',
          type: 'drill',
          item: 'Am7 → Dm7 → G7 → Cmaj7',
          details: '72 BPM · Swing',
          mins: 15,
        },
      ],
    };
    el.learn({ type: 'append-practice-log' }, ok({ space: nextSpace }));
    el.querySelector<HTMLButtonElement>(
      '[data-action="nav-section"][data-section="practice"]'
    )!.click();
    expect(el.textContent).toContain('15 min');
  });

  it('renders a host back link when input.back is supplied and omits it otherwise', async () => {
    const el = mountShell(spaceInput());
    await el.whenReady();
    expect(el.querySelector('a.songs-back-button')).toBeNull();

    el.setState(spaceInput({ back: { href: '/project/proj_1', label: 'Back to project' } }));
    await el.whenReady();
    const spaceBack = el.querySelector<HTMLAnchorElement>('a.songs-back-button');
    expect(spaceBack?.getAttribute('href')).toBe('/project/proj_1');
    expect(spaceBack?.getAttribute('aria-label')).toBe('Back to project');

    el.setState(songInput({ back: { href: '/project/proj_1', label: 'Back to project' } }));
    await el.whenReady();
    const songBack = el.querySelector<HTMLAnchorElement>('a.songs-back-button');
    expect(songBack?.getAttribute('href')).toBe('/project/proj_1');
    expect(songBack?.getAttribute('aria-label')).toBe('Back to project');
  });

  it('escapes hostile strings on space and song views', async () => {
    const el = mountShell(hostile(spaceInput(), { except: HOSTILE_EXCEPT }));
    await el.whenReady();
    expectNoHostileMarkup(el);

    el.setState(hostile(songInput(), { except: HOSTILE_EXCEPT }));
    await el.whenReady();
    expectNoHostileMarkup(el);
  });
});
