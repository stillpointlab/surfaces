// @vitest-environment jsdom
/// <reference lib="dom" />
import './index.js';

import { answerOps, ok } from '@stillpointlab/common-format/app';
import { afterEach, describe, expect, it } from 'vitest';

import { songsCore } from '../core.js';
import { licksSeedContent, planSongsCreate } from '../seeds.js';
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

const FLY_ME: SongFile = {
  title: 'Fly Me To The Moon',
  artist: 'Bart Howard',
  sheet_key: 'C',
  my_key: 'C',
  bpm: 118,
  rhythm: 'Fox Trot',
  stage: 'memorized',
  sections: {
    A: '| Am7 | Dm7 | G7 | Cmaj7 |\n| Fmaj7 | Bm7b5 | E7b9 | Am7 |',
  },
};

function makeSnapshot(): SongsSnapshot {
  const plan = planSongsCreate({ folder: 'repertoire', title: 'Jazz Repertoire' });
  if (!plan.ok) throw new Error(plan.message);
  const files: Record<string, string> = {};
  for (const f of plan.files) files[f.path] = f.content;
  files['repertoire/songs/autumn-leaves.yaml'] = stringifyFreshYaml(AUTUMN_LEAVES);
  files['repertoire/songs/blue-bossa.yaml'] = stringifyFreshYaml(BLUE_BOSSA);
  files['repertoire/songs/fly-me.yaml'] = stringifyFreshYaml(FLY_ME);
  files['repertoire/library/licks.yaml'] = licksSeedContent([
    {
      id: 'minor-251',
      name: 'Barry Harris Minor ii-V-i',
      progression: 'Bm7b5 -> E7b9 -> Am7',
      key: 'Am',
      zone: '4-7',
      tags: ['minor-251', 'barry-harris'],
      match_qualities: ['m7b5', '7b9', 'm7'],
      ascii: 'e|--5--7--8--7--5--|',
    },
    {
      id: 'major-251',
      name: 'Guide-Tone ii-V-I',
      progression: 'Dm7 -> G7 -> Cmaj7',
      key: 'C',
      zone: '4-7',
      tags: ['major-251', 'turnaround'],
      match_qualities: ['m7', '7', 'maj7'],
      ascii: 'e|--5--7--8--5--|',
    },
  ]);
  files['repertoire/log/sessions.jsonl'] =
    '{"date":"2026-12-28","type":"song","item":"Autumn Leaves (Am)","song_id":"autumn-leaves","details":"Comping & Form","mins":20}\n';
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
  it('renders single-row Repertoire nav with search, song count badge, sortable spreadsheet, and 9px stepped capability dots', () => {
    const { el } = mountView(makeSnapshot(), 'space');
    const navSections = [
      ...el.querySelectorAll<HTMLButtonElement>('.songs-nav-row1 [data-action="nav-section"]'),
    ].map((b) => b.dataset.section);
    expect(navSections).toEqual(['repertoire', 'practice', 'exercises', 'library']);
    expect(
      el.querySelector('[data-action="nav-section"][data-section="repertoire"] .songs-badge')
        ?.textContent
    ).toBe('3');
    // No redundant Tier-2 sub-nav or dead "Spreadsheet" button on Repertoire
    expect(el.querySelector('.songs-nav-row2')).toBeNull();
    expect(el.textContent).not.toContain('Spreadsheet');
    expect(el.querySelector('.songs-nav-row1 [data-input="rep-search"]')).not.toBeNull();

    const rows = [...el.querySelectorAll('table.songs-matrix tbody tr')];
    expect(rows).toHaveLength(3);
    expect(rows[0]?.textContent).toContain('Autumn Leaves');
    expect(rows[0]?.querySelectorAll('.songs-cap-dot')).toHaveLength(4);

    // Reverse sort by title
    el.querySelector<HTMLButtonElement>('[data-action="sort-col"][data-col="title"]')?.click();
    const reversed = [...el.querySelectorAll('table.songs-matrix tbody tr')];
    expect(reversed[0]?.textContent).toContain('Fly Me To The Moon');
  });

  it('renders Song Page panels, collapsible toggles, Full-Pane takeover, independent zoom, and single-click YouTube play', async () => {
    const { el, ops } = mountView(makeSnapshot(), 'song');

    // Song Page omits the Tier-2 sub-nav, renders Repertoire tab as a link back to the list,
    // and renders a single Close link in the song header
    expect(el.querySelector('.songs-nav-row2')).toBeNull();
    expect(el.textContent).not.toContain('← Repertoire');
    const repNav = el.querySelector('[data-action="nav-section"][data-section="repertoire"]');
    expect(repNav?.tagName).toBe('A');
    const closeLinks = [...el.querySelectorAll('a.songs-btn')].filter((a) =>
      a.textContent?.includes('Close')
    );
    expect(closeLinks).toHaveLength(1);
    expect(closeLinks[0]?.closest('.songs-song-header')).not.toBeNull();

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
    expect(iframe?.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');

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

  it('runs Exercises -> Transitions, Switch Drills (chips, stacked rows, Shift->Switch, exact 1·3·5, matching licks), and Licks Bank handoffs', () => {
    const { el } = mountView(makeSnapshot(), 'space');

    // Switch to Exercises -> Transitions
    el.querySelector<HTMLButtonElement>(
      '[data-action="nav-section"][data-section="exercises"]'
    )?.click();

    // Pareto gravity strip & shared 4-chord transition across Autumn Leaves (Am) and Fly Me (C)
    expect(el.querySelectorAll('.songs-gravity-card').length).toBeGreaterThan(0);
    expect(el.querySelectorAll('.songs-tr-card').length).toBeGreaterThan(0);
    expect(el.textContent).toContain('Dm7');
    expect(el.textContent).toContain('Fly Me To The Moon (C)');

    // Inline per-song my_key transposition recomputes transitions live
    const flyMeKeySel = el.querySelector<HTMLSelectElement>(
      'select[data-change="ex-tr-song-key"][data-slug="fly-me"]'
    )!;
    flyMeKeySel.value = 'F';
    flyMeKeySel.dispatchEvent(new Event('change', { bubbles: true }));
    expect(el.textContent).not.toContain('Fly Me To The Moon (C)');

    // Transpose back to C -> Fly Me To The Moon (C) reappears in shared transitions
    const flyMeKeySel2 = el.querySelector<HTMLSelectElement>(
      'select[data-change="ex-tr-song-key"][data-slug="fly-me"]'
    )!;
    flyMeKeySel2.value = 'C';
    flyMeKeySel2.dispatchEvent(new Event('change', { bubbles: true }));
    expect(el.textContent).toContain('Fly Me To The Moon (C)');

    // Match level, pace filter, span, and Include Variations toggle
    el.querySelector<HTMLButtonElement>(
      '[data-action="ex-tr-match"][data-match="family"]'
    )?.click();
    el.querySelector<HTMLButtonElement>('[data-action="ex-tr-pace"][data-pace="slow"]')?.click();
    el.querySelector<HTMLButtonElement>('[data-action="ex-tr-span"][data-span="3"]')?.click();
    const incVars = el.querySelector<HTMLInputElement>('input[data-change="ex-tr-inc-vars"]')!;
    incVars.checked = false;
    incVars.dispatchEvent(new Event('change', { bubbles: true }));
    expect(el.querySelectorAll('.songs-tr-card').length).toBeGreaterThan(0);

    // Click Pre-fill Switch Drills -> hands transition into Switch Drills
    el.querySelector<HTMLButtonElement>('[data-action="ex-tr-prefill"]')?.click();
    expect(el.querySelectorAll('.songs-seq-chip')).toHaveLength(3);
    expect(el.textContent).toContain('Appears in:');
    expect(el.textContent).toContain('Autumn Leaves');

    // Editable sequence builder: + Add, -1/+1 st transpose, remove chip, templates
    const addInput = el.querySelector<HTMLInputElement>('#songs-sw-add-input')!;
    addInput.value = 'Fmaj7';
    el.querySelector<HTMLButtonElement>('[data-action="ex-sw-add-chord"]')?.click();
    expect(el.querySelectorAll('.songs-seq-chip')).toHaveLength(4);

    el.querySelector<HTMLButtonElement>('[data-action="ex-sw-del-chip"][data-idx="3"]')?.click();
    expect(el.querySelectorAll('.songs-seq-chip')).toHaveLength(3);

    const beforeTrans = el.querySelector('.songs-seq-chip')?.textContent;
    el.querySelector<HTMLButtonElement>('[data-action="ex-sw-trans"][data-delta="1"]')?.click();
    expect(el.querySelector('.songs-seq-chip')?.textContent).not.toBe(beforeTrans);
    el.querySelector<HTMLButtonElement>('[data-action="ex-sw-trans"][data-delta="-1"]')?.click();
    expect(el.querySelector('.songs-seq-chip')?.textContent).toBe(beforeTrans);

    // Apply Minor ii-V-i template
    const tplSel = el.querySelector<HTMLSelectElement>('select[data-change="ex-sw-template"]')!;
    tplSel.value = 'Bm7b5 E7b9 Am7';
    tplSel.dispatchEvent(new Event('change', { bubbles: true }));
    expect(el.querySelectorAll('.songs-seq-chip')).toHaveLength(3);

    // Stacked fret-zone rows (3 default: 0-4, 4-7, 7-10) + enable 9-12 -> 4 rows
    expect(el.querySelectorAll('.songs-drill-zone-row')).toHaveLength(3);
    const z912 = el.querySelector<HTMLInputElement>(
      'input[data-change="ex-sw-zone-row"][value="9-12"]'
    )!;
    z912.checked = true;
    z912.dispatchEvent(new Event('change', { bubbles: true }));
    expect(el.querySelectorAll('.songs-drill-zone-row')).toHaveLength(4);

    // Exact 1·3·5 Chord Tones mode colors only functioning 1/3/5
    const labels = [...el.querySelectorAll('svg.songs-fb-svg .fb-dot-text')].map((n) =>
      n.textContent?.trim()
    );
    expect(labels.length).toBeGreaterThan(0);
    for (const lbl of labels) {
      expect(['1', '3', '♭3', '5', '♭5', '♯5']).toContain(lbl);
    }

    // Independent layers + Display mode + Voicing group override
    const arpCb = el.querySelector<HTMLInputElement>(
      'input[data-change="ex-sw-layer"][data-layer="arp"]'
    )!;
    arpCb.checked = false;
    arpCb.dispatchEvent(new Event('change', { bubbles: true }));
    el.querySelector<HTMLButtonElement>(
      '[data-action="ex-sw-display"][data-mode="interval"]'
    )?.click();
    const grpSel = el.querySelector<HTMLSelectElement>(
      'select[data-change="ex-sw-voicing-group"]'
    )!;
    grpSel.value = 'cat:triad';
    grpSel.dispatchEvent(new Event('change', { bubbles: true }));

    // Shift -> Switch alternating mode (3 chords -> 5 steps)
    el.querySelector<HTMLButtonElement>(
      '[data-action="ex-sw-pattern"][data-pattern="shift"]'
    )?.click();
    expect(el.querySelectorAll('[data-shift-step]')).toHaveLength(5);

    // Matching Licks below the drill board
    expect(el.querySelector('[data-matching-licks]')?.textContent).toContain(
      'Barry Harris Minor ii-V-i'
    );

    // Switch to Licks Bank, filter by tag, and one-click Pre-fill Switch Drills
    el.querySelector<HTMLButtonElement>('[data-action="ex-tab"][data-tab="licks"]')?.click();
    expect(el.querySelectorAll('[data-lick-card]')).toHaveLength(2);
    el.querySelector<HTMLButtonElement>(
      '[data-action="ex-lick-tag"][data-tag="major-251"]'
    )?.click();
    expect(el.querySelectorAll('[data-lick-card]')).toHaveLength(1);

    el.querySelector<HTMLButtonElement>('[data-action="ex-lick-prefill"]')?.click();
    expect(el.querySelectorAll('.songs-seq-chip')).toHaveLength(3);
    expect(el.textContent).toContain('Lick: Guide-Tone ii-V-I');

    // Handoff to Practice via Log in Practice ->
    el.querySelector<HTMLButtonElement>('[data-action="ex-sw-log-practice"]')?.click();
    expect(el.querySelector<HTMLInputElement>('[data-input="pr-drill-seq"]')?.value).toContain(
      'Dm7'
    );
  });

  it('logs practice blocks individually and via Log All Active Blocks, filters sessions, totals minutes, and previews JSONL', async () => {
    const { el, ops } = mountView(makeSnapshot(), 'space');

    // Switch to standalone Practice tab
    el.querySelector<HTMLButtonElement>(
      '[data-action="nav-section"][data-section="practice"]'
    )?.click();

    // Initial seeded session (20 min) shown in Tier-2 header & table
    expect(el.querySelector('[data-practice-total-mins]')?.textContent).toContain('20 min');
    expect(el.querySelectorAll('[data-practice-log-table] tbody tr')).toHaveLength(1);

    // Log All Active Blocks appends Song + Drill + Lick sequentially via append-practice-log
    el.querySelector<HTMLButtonElement>('[data-action="pr-log-all"]')?.click();
    await new Promise((r) => setTimeout(r, 20));

    const logOps = ops.filter((o) => o.type === 'append-practice-log');
    expect(logOps).toHaveLength(3);
    expect(logOps.map((o) => (o.entry as { type: string }).type)).toEqual([
      'song',
      'drill',
      'lick',
    ]);

    // Total minutes updated: 20 (seeded) + 20 (song) + 15 (drill) + 10 (lick) = 65 min
    expect(el.querySelector('[data-practice-total-mins]')?.textContent).toContain('65 min');
    expect(el.querySelectorAll('[data-practice-log-table] tbody tr')).toHaveLength(4);

    // Filter to Drills only
    el.querySelector<HTMLButtonElement>(
      '[data-action="pr-log-filter"][data-filter="drill"]'
    )?.click();
    expect(el.querySelectorAll('[data-practice-log-table] tbody tr')).toHaveLength(1);
    expect(el.querySelector('[data-practice-total-mins]')?.textContent).toContain('15 min');
    expect(el.querySelector('[data-practice-total-mins]')?.textContent).toContain('65 min total');

    // Preview JSONL toggle shows 4 newline-separated JSONL records
    expect(el.querySelector('[data-jsonl-preview]')).toBeNull();
    el.querySelector<HTMLButtonElement>('[data-action="pr-toggle-jsonl"]')?.click();
    const preview = el.querySelector('[data-jsonl-preview]')?.textContent ?? '';
    expect(preview.trim().split('\n')).toHaveLength(4);
  });
});
