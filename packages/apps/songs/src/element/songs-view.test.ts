// @vitest-environment jsdom
/// <reference lib="dom" />
import './index.js';

import { answerOps, ok } from '@stillpointlab/common-format/app';
import { afterEach, describe, expect, it } from 'vitest';

import { songsCore } from '../core.js';
import { planSongsCreate } from '../seeds.js';
import { stringifyFreshYaml } from '../yamlRewrite.js';

import { extractYouTubeVideoId, youtubeEmbedUrl } from './youtube.js';

import type { SongsElementOps } from '../core.js';
import type { SongsSnapshot } from '../space.js';
import type { SongFile } from '../types.js';
import type { SongsView } from './index.js';

const AUTUMN_LEAVES: SongFile = {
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
    A: '| Cm7 | F7 | Bbmaj7 | Ebmaj7 |',
    B: '| Am7b5 | D7b9 | Gm7 | % |',
  },
  variations: {
    pass2: {
      name: 'Pass 2 (Subs)',
      overrides: { 'A:2': '| F7 B7 |' },
    },
  },
  arrangements: {
    main: {
      name: 'Zone 4-7 Triads',
      defaults: { voicing_category: 'triad', fret_zone: '4-7' },
      slots: {},
    },
  },
  lyrics: {
    A: 'The falling | leaves drift by the | window | the autumn | leaves of red and gold |',
  },
  pdf: { file: 'realbook.pdf', page: 36 },
  references: [
    {
      id: 'yt1',
      platform: 'youtube',
      kind: 'performance',
      label: 'Cannonball Adderley',
      url: 'https://www.youtube.com/watch?v=u37RF5xKNq8',
    },
    {
      id: 'sp1',
      platform: 'spotify',
      kind: 'performance',
      label: 'Bill Evans Trio',
      url: 'https://open.spotify.com/track/12345',
    },
  ],
  tabs: [
    {
      id: 'tab1',
      name: 'Head melody',
      bars: 'A:1-A:4',
      key: 'Am',
      ascii: 'e|--5--7--8--|',
    },
  ],
  capabilities: {
    counters: { listened: 3 },
    completed: ['form_heart'],
  },
};

const BLUE_BOSSA: SongFile = {
  title: 'Blue Bossa',
  artist: 'Kenny Dorham',
  sheet_key: 'Cm',
  my_key: 'Dm',
  bpm: 128,
  rhythm: 'Bossa Nova',
  stage: 'in_progress',
  sections: {
    A: '| Cm7 | % | Fm7 | % |',
  },
};

function makeSnapshot(): SongsSnapshot {
  const plan = planSongsCreate({ folder: 'repertoire', title: 'Jazz Repertoire' });
  if (!plan.ok) throw new Error(plan.message);
  const files: Record<string, string> = {};
  for (const f of plan.files) files[f.path] = f.content;
  files['repertoire/songs/autumn-leaves.yaml'] = stringifyFreshYaml(AUTUMN_LEAVES);
  files['repertoire/songs/blue-bossa.yaml'] = stringifyFreshYaml(BLUE_BOSSA);
  const paths = [...Object.keys(files), 'repertoire/pdfs/realbook.pdf'].sort();
  return {
    manifestPath: plan.manifestPath,
    paths,
    files,
  };
}

let container: HTMLDivElement;

function mountView(
  snapshot: SongsSnapshot,
  kind: 'space' | 'song' = 'space'
): {
  el: SongsView;
  ops: Array<{ type: string } & Record<string, unknown>>;
} {
  container = document.createElement('div');
  document.body.append(container);
  const el = document.createElement('spl-songs-view') as SongsView;
  container.append(el);

  const ops: Array<{ type: string } & Record<string, unknown>> = [];
  let current = snapshot;
  const facts = { enabled: true, dirty: [] };

  answerOps<SongsElementOps & { 'file-url': { op: { path: string }; reply: { url: string } } }>(
    el,
    async (op) => {
      const rec = op as { type: string; path?: string; slug?: string };
      ops.push(rec);
      if (rec.type === 'file-url') {
        return ok({ url: `/api/raw/${rec.path ?? ''}` });
      }
      const applied = songsCore.apply(current, op as never);
      if (!applied.ok) return applied;
      const nextFiles = { ...current.files };
      const nextPaths = new Set(current.paths);
      for (const change of applied.changes) {
        if (change.kind === 'delete') {
          delete nextFiles[change.path];
          nextPaths.delete(change.path);
        } else {
          nextFiles[change.path] = change.content;
          nextPaths.add(change.path);
        }
      }
      current = { ...current, files: nextFiles, paths: [...nextPaths].sort() };
      if (
        rec.type === 'update-song' ||
        rec.type === 'update-song-capabilities' ||
        rec.type === 'update-song-slot'
      ) {
        const state = songsCore.project(current, { type: 'song', slug: rec.slug ?? '' }, facts)!;
        return ok({ state });
      }
      const space = songsCore.project(current, { type: 'space' }, facts)!;
      return ok({ space });
    }
  );

  if (kind === 'space') {
    const space = songsCore.project(current, { type: 'space' }, facts)!;
    el.setState({ kind: 'space', space });
  } else {
    const song = songsCore.project(current, { type: 'song', slug: 'autumn-leaves' }, facts)!;
    el.setState({ kind: 'song', song });
  }

  return { el, ops };
}

afterEach(() => {
  container?.remove();
});

describe('YouTube helpers', () => {
  it('extracts video IDs from watch, short, shorts, and embed URLs', () => {
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=u37RF5xKNq8')).toBe(
      'u37RF5xKNq8'
    );
    expect(extractYouTubeVideoId('https://youtu.be/u37RF5xKNq8')).toBe('u37RF5xKNq8');
    expect(extractYouTubeVideoId('https://www.youtube.com/shorts/u37RF5xKNq8')).toBe('u37RF5xKNq8');
    expect(extractYouTubeVideoId('javascript:alert(1)')).toBeNull();
    expect(youtubeEmbedUrl('u37RF5xKNq8')).toBe(
      'https://www.youtube-nocookie.com/embed/u37RF5xKNq8?autoplay=1&rel=0'
    );
  });
});

describe('<spl-songs-view> Repertoire, Song Page & Library', () => {
  it('renders two-row tiered header, sortable Repertoire spreadsheet, and 9px stepped capability dots', () => {
    const { el } = mountView(makeSnapshot(), 'space');
    const navButtons = [...el.querySelectorAll('.songs-nav-row1 .songs-btn')].map((b) =>
      b.textContent?.trim()
    );
    expect(navButtons).toEqual(['Repertoire', 'Practice', 'Exercises', 'Library']);

    const rows = [...el.querySelectorAll('table.songs-matrix tbody tr')];
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain('Autumn Leaves');
    expect(rows[0]?.querySelectorAll('.songs-cap-dot')).toHaveLength(4);

    // Reverse sort by title
    el.querySelector<HTMLButtonElement>('[data-action="sort-col"][data-col="title"]')?.click();
    const reversed = [...el.querySelectorAll('table.songs-matrix tbody tr')];
    expect(reversed[0]?.textContent).toContain('Blue Bossa');
  });

  it('renders Song Page panels, collapsible toggles, Full-Pane takeover, independent zoom, and single-click YouTube play', async () => {
    const { el, ops } = mountView(makeSnapshot(), 'song');

    // Chord boxes & 5-line rhythm staves rendered
    expect(el.querySelectorAll('.songs-fb-svg').length).toBeGreaterThan(0);
    expect(el.querySelectorAll('.songs-staff-svg').length).toBeGreaterThan(0);

    // Independent Chords S/M/L and Text S/M/L zoom
    el.querySelector<HTMLButtonElement>('[data-action="chords-zoom"][data-zoom="s"]')?.click();
    el.querySelector<HTMLButtonElement>('[data-action="text-zoom"][data-zoom="l"]')?.click();
    expect(el.querySelector('.songs-chart-sections')?.getAttribute('data-text-zoom')).toBe('l');

    // Collapse PDF panel
    const pdfToggle = el.querySelector<HTMLButtonElement>(
      '[data-action="toggle-panel"][data-panel="pdf"]'
    )!;
    pdfToggle.click();
    expect(
      el.querySelector('[data-panel-box="pdf"] .songs-section-body')?.hasAttribute('hidden')
    ).toBe(true);

    // Full-Pane takeover on Chord Chart hides top bar & other panels
    el.querySelector<HTMLButtonElement>(
      '[data-action="open-fullpane"][data-panel="chords"]'
    )?.click();
    expect(el.querySelector('.songs-topbar')).toBeNull();
    expect(el.querySelector('[data-panel-box="pdf"]')).toBeNull();
    expect(el.querySelector('[data-action="close-fullpane"]')).not.toBeNull();

    // Exit Full-Pane restores all panels
    el.querySelector<HTMLButtonElement>('[data-action="close-fullpane"]')?.click();
    expect(el.querySelector('.songs-topbar')).not.toBeNull();
    expect(el.querySelector('[data-panel-box="youtube"]')).not.toBeNull();

    // Single-click YouTube facade swaps to youtube-nocookie autoplay iframe
    expect(el.querySelector('iframe.songs-yt-iframe')).toBeNull();
    el.querySelector<HTMLButtonElement>('[data-action="play-youtube"]')?.click();
    const iframe = el.querySelector<HTMLIFrameElement>('iframe.songs-yt-iframe');
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute('src')).toBe(
      'https://www.youtube-nocookie.com/embed/u37RF5xKNq8?autoplay=1&rel=0'
    );
    expect(iframe?.getAttribute('allow')).toContain('autoplay');

    // Capabilities counter button dispatches update-song-capabilities
    el.querySelector<HTMLButtonElement>(
      '[data-action="cap-counter"][data-item-id="listened"]'
    )?.click();
    expect(ops.some((o) => o.type === 'update-song-capabilities')).toBe(true);

    // Slot Picker opens on chord box click and persists via update-song-slot
    el.querySelector<HTMLButtonElement>('[data-action="open-slot-picker"]')?.click();
    const slotDialog = el.querySelector('modal-dialog')!;
    const voicingSelect = slotDialog.querySelector<HTMLSelectElement>('#songs-slot-voicing')!;
    voicingSelect.value = voicingSelect.options[1]!.value;
    slotDialog.querySelector<HTMLButtonElement>('[data-modal-submit]')!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(ops.some((o) => o.type === 'update-song-slot')).toBe(true);

    // PDF page stepper + Save dispatches update-song with incremented page
    el.querySelector<HTMLButtonElement>('[data-action="pdf-page-inc"]')?.click();
    el.querySelector<HTMLButtonElement>('[data-action="save-pdf-ref"]')?.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(
      ops.some(
        (o) => o.type === 'update-song' && (o.patch as { pdf?: { page: number } })?.pdf?.page === 37
      )
    ).toBe(true);
  });

  it('filters Library Chords, Scales/Arps (note count 3..8), and Licks, and persists all 4 creation modals', async () => {
    const { el, ops } = mountView(makeSnapshot(), 'space');

    // Open + Song modal and submit
    el.querySelector<HTMLButtonElement>('[data-action="open-add-song"]')?.click();
    const songDialog = el.querySelector('modal-dialog')!;
    songDialog.querySelector<HTMLInputElement>('#songs-add-title')!.value = 'Solar';
    songDialog.querySelector<HTMLButtonElement>('[data-modal-submit]')!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(ops.some((o) => o.type === 'create-song')).toBe(true);

    // Open + Chord modal, click interactive fretboard cell, and submit
    el.querySelector<HTMLButtonElement>('[data-action="open-add-chord"]')?.click();
    const chordDialog = el.querySelector('modal-dialog')!;
    chordDialog.querySelector<HTMLInputElement>('#songs-chord-name')!.value = 'Custom Grip';
    chordDialog
      .querySelector<SVGElement>(
        '[data-action="chord-editor-cell"][data-string="4"][data-fret="0"]'
      )!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    chordDialog.querySelector<HTMLButtonElement>('[data-modal-submit]')!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(ops.some((o) => o.type === 'add-voicing')).toBe(true);

    // Switch to Library
    el.querySelector<HTMLButtonElement>(
      '[data-action="nav-section"][data-section="library"]'
    )?.click();
    expect(el.querySelectorAll('.songs-lib-card').length).toBe(41);

    // Switch to Scales / Arps and filter to 8-note scales
    el.querySelector<HTMLButtonElement>('[data-action="lib-tab"][data-tab="note-sets"]')?.click();
    expect(el.querySelectorAll('.songs-lib-card').length).toBe(23);
    el.querySelector<HTMLButtonElement>('[data-action="lib-note-count"][data-count="8"]')?.click();
    expect(el.querySelectorAll('.songs-lib-card').length).toBe(3);

    // Open + Scale / Arp modal and submit
    el.querySelector<HTMLButtonElement>('[data-action="open-add-noteset"]')?.click();
    const dialog = el.querySelector('modal-dialog')!;
    dialog.querySelector<HTMLInputElement>('#songs-ns-name')!.value = 'Lydian Dominant';
    dialog.querySelector<HTMLButtonElement>('[data-modal-submit]')!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(ops.some((o) => o.type === 'add-note-set')).toBe(true);

    // Open + Lick modal and submit
    el.querySelector<HTMLButtonElement>('[data-action="open-add-lick"]')?.click();
    const lickDialog = el.querySelector('modal-dialog')!;
    lickDialog.querySelector<HTMLInputElement>('#songs-lick-name')!.value = 'Enclosure';
    lickDialog.querySelector<HTMLInputElement>('#songs-lick-prog')!.value = 'Dm7 -> G7 -> Cmaj7';
    lickDialog.querySelector<HTMLButtonElement>('[data-modal-submit]')!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(ops.some((o) => o.type === 'add-lick')).toBe(true);
  });
});
