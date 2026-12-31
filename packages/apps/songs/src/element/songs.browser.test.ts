/// <reference lib="dom" />
// Real headless Chromium browser tests for `@stillpointlab/songs-app` covering:
// 1. SVG vertical fretboard rendering & exact functioning 1·3·5 chord tone geometry
// 2. Full-Pane takeover on Chord Chart & Lyrics (hiding top chrome & other panels)
// 3. Stacked fret-zone rows (`1–4`, `4–7`, `7–10`, `9–12`) & `Shift → Switch` in Switch Drills
// 4. PDF page stepping driving `<pdf-preview>` over a real multi-page PDF document
import '../shell/index.js';

import { answerOps, ok } from '@stillpointlab/common-format/app';
import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { songsCore } from '../core.js';
import { licksSeedContent, planSongsCreate } from '../seeds.js';
import { stringifyFreshYaml } from '../yamlRewrite.js';

import type { SongsElementOps } from '../core.js';
import type { SongsApp } from '../shell/songs-app.js';
import type { SongsSnapshot } from '../space.js';
import type { SongFile } from '../types.js';
import type { PdfPreviewElement } from '@stillpointlab/pdf-format/preview';

/** Build a minimal valid multi-page PDF document in memory (valid xref table). */
function createMultiPagePdfBlobUrl(pageCount = 3): string {
  const objects: string[] = [];
  // 1: Catalog
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  // 2: Pages
  const kids = Array.from({ length: pageCount }, (_, i) => `${3 + i} 0 R`).join(' ');
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>\nendobj\n`);
  // 3..: Page objects (US Letter 612x792)
  for (let i = 0; i < pageCount; i += 1) {
    const id = 3 + i;
    objects.push(`${id} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n`);
  }

  let body = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(body.length);
    body += obj;
  }
  const xrefPos = body.length;
  body += `xref\n0 ${objects.length + 1}\n`;
  body += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    body += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  const blob = new Blob([body], { type: 'application/pdf' });
  return URL.createObjectURL(blob);
}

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
  arrangements: {
    triads: {
      name: 'Zone 4-7 Triads',
      defaults: { voicing_category: 'triad', fret_zone: '4-7' },
      slots: {},
    },
  },
  pdf: { file: 'realbook.pdf', page: 1 },
  references: [
    {
      id: 'yt1',
      platform: 'youtube',
      kind: 'performance',
      label: 'Cannonball Adderley',
      url: 'https://www.youtube.com/watch?v=u37RF5xKNq8',
    },
  ],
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
  const plan = planSongsCreate({ folder: 'repertoire', title: 'Jazz Guitar Repertoire' });
  if (!plan.ok) throw new Error(plan.message);
  const files: Record<string, string> = {};
  for (const f of plan.files) files[f.path] = f.content;
  files['repertoire/songs/autumn-leaves.yaml'] = stringifyFreshYaml(AUTUMN_LEAVES);
  files['repertoire/songs/fly-me.yaml'] = stringifyFreshYaml(FLY_ME);
  files['repertoire/library/licks.yaml'] = licksSeedContent([
    {
      id: 'minor-251-am',
      name: 'Barry Harris Minor ii–V–i',
      progression: 'Bm7b5 -> E7b9 -> Am7',
      key: 'Am',
      zone: '4-7',
      tags: ['minor-251'],
      match_qualities: ['m7b5', '7b9', 'm7'],
      ascii: 'e|--5--7--8--7--5--|',
    },
  ]);
  const paths = [...Object.keys(files), 'repertoire/pdfs/realbook.pdf'].sort();
  return { manifestPath: plan.manifestPath, paths, files };
}

let pdfUrlToRevoke: string | null = null;

function mountApp(initialRoute: { type: 'space' } | { type: 'song'; slug: string }) {
  let snapshot = makeSnapshot();
  let route = initialRoute;
  const facts = { enabled: true, dirty: [] };
  const ops: Array<{ type: string } & Record<string, unknown>> = [];

  const pdfBlobUrl = createMultiPagePdfBlobUrl(3);
  pdfUrlToRevoke = pdfBlobUrl;

  const el = document.createElement('spl-songs-app') as SongsApp;
  el.style.display = 'block';
  el.style.width = '1120px';
  document.body.append(el);

  const project = () => {
    const state = songsCore.project(snapshot, route, facts);
    el.setState({
      base: '#/app/repertoire/songs.yaml',
      location: 'browser-test',
      view: route,
      state,
    });
  };

  answerOps<SongsElementOps & { 'file-url': { op: { path: string }; reply: { url: string } } }>(
    el,
    async (op) => {
      const rec = op as { type: string; slug?: string };
      ops.push(rec);
      if (rec.type === 'file-url') {
        return ok({ url: pdfBlobUrl });
      }
      const applied = songsCore.apply(snapshot, op as never);
      if (!applied.ok) return applied;
      const nextFiles = { ...snapshot.files };
      const nextPaths = new Set(snapshot.paths);
      for (const change of applied.changes) {
        if (change.kind === 'delete') {
          delete nextFiles[change.path];
          nextPaths.delete(change.path);
        } else {
          nextFiles[change.path] = change.content;
          nextPaths.add(change.path);
        }
      }
      snapshot = { ...snapshot, files: nextFiles, paths: [...nextPaths].sort() };
      if (
        rec.type === 'update-song' ||
        rec.type === 'update-song-capabilities' ||
        rec.type === 'update-song-slot'
      ) {
        const state = songsCore.project(snapshot, { type: 'song', slug: rec.slug ?? '' }, facts)!;
        el.learn(op, { state });
        return ok({ state });
      }
      const space = songsCore.project(snapshot, { type: 'space' }, facts)!;
      el.learn(op, { space });
      return ok({ space });
    }
  );

  el.addEventListener('navigate', (event) => {
    event.preventDefault();
    const href = (event as CustomEvent<{ href: string }>).detail.href;
    const m = /\/song\/([^/?#]+)/.exec(href);
    route = m ? { type: 'song', slug: decodeURIComponent(m[1]!) } : { type: 'space' };
    project();
  });

  project();
  return { el, ops };
}

afterEach(() => {
  document.body.replaceChildren();
  if (pdfUrlToRevoke) {
    URL.revokeObjectURL(pdfUrlToRevoke);
    pdfUrlToRevoke = null;
  }
});

describe('<spl-songs-app> browser rendering & interactions', () => {
  it('renders vertical SVG fretboards with real dimensions and exact 1·3·5 chord tone highlights', async () => {
    const { el } = mountApp({ type: 'song', slug: 'autumn-leaves' });
    await el.whenReady();

    const svgs = [...el.querySelectorAll<SVGSVGElement>('svg.songs-fb-svg')];
    expect(svgs.length).toBeGreaterThan(0);

    const firstRect = svgs[0]!.getBoundingClientRect();
    expect(firstRect.width).toBeGreaterThan(40);
    expect(firstRect.height).toBeGreaterThan(40);

    // Switch Chords zoom to L to show functioning 1·3·5 chord tones
    await userEvent.click(
      el.querySelector<HTMLButtonElement>('[data-action="chords-zoom"][data-zoom="l"]')!
    );
    const largeRect = el.querySelector<SVGSVGElement>('svg.songs-fb-svg')!.getBoundingClientRect();
    expect(largeRect.width).toBeGreaterThan(firstRect.width);

    // Functioning 1·3·5 dots exist and never emit non-triad labels in chord_tones mode
    const dotLabels = [...el.querySelectorAll<SVGTextElement>('svg.songs-fb-svg .fb-dot-text')].map(
      (t) => t.textContent?.trim()
    );
    expect(dotLabels.length).toBeGreaterThan(0);
    for (const lbl of dotLabels) {
      expect(['1', '3', '♭3', '5', '♭5', '♯5']).toContain(lbl);
    }
  });

  it('toggles Full-Pane takeover on Chord Chart & Lyrics and restores top chrome on close', async () => {
    const { el } = mountApp({ type: 'song', slug: 'autumn-leaves' });
    await el.whenReady();

    expect(el.querySelector('.songs-topbar')).not.toBeNull();
    expect(el.querySelector('[data-panel-box="pdf"]')).not.toBeNull();

    await userEvent.click(
      el.querySelector<HTMLButtonElement>('[data-action="open-fullpane"][data-panel="chords"]')!
    );

    expect(el.querySelector('.songs-topbar')).toBeNull();
    expect(el.querySelector('.songs-nav-panel')).toBeNull();
    expect(el.querySelector('[data-panel-box="pdf"]')).toBeNull();
    expect(el.querySelector('[data-panel-box="youtube"]')).toBeNull();

    const chordsBox = el.querySelector<HTMLElement>('[data-panel-box="chords"]')!;
    expect(chordsBox.getBoundingClientRect().width).toBeGreaterThan(900);

    await userEvent.click(el.querySelector<HTMLButtonElement>('[data-action="close-fullpane"]')!);
    expect(el.querySelector('.songs-topbar')).not.toBeNull();
    expect(el.querySelector('[data-panel-box="pdf"]')).not.toBeNull();
    expect(el.querySelector('[data-panel-box="youtube"]')).not.toBeNull();
  });

  it('renders stacked fret-zone rows in Switch Drills, adds a 4th zone row, extends chips, and switches to Shift → Switch', async () => {
    const { el } = mountApp({ type: 'space' });
    await el.whenReady();

    await userEvent.click(
      el.querySelector<HTMLButtonElement>('[data-action="nav-section"][data-section="exercises"]')!
    );
    await userEvent.click(
      el.querySelector<HTMLButtonElement>('[data-action="ex-tab"][data-tab="switch"]')!
    );

    const rows = [...el.querySelectorAll<HTMLElement>('.songs-drill-zone-row')];
    expect(rows).toHaveLength(3);
    // Rows are stacked vertically
    expect(rows[1]!.getBoundingClientRect().top).toBeGreaterThan(
      rows[0]!.getBoundingClientRect().top
    );
    expect(rows[2]!.getBoundingClientRect().top).toBeGreaterThan(
      rows[1]!.getBoundingClientRect().top
    );

    // Within a row, chords sit side-by-side horizontally on one line
    const row0Cards = [...rows[0]!.querySelectorAll<HTMLElement>('.songs-drill-card')];
    expect(row0Cards).toHaveLength(4);
    expect(row0Cards[1]!.getBoundingClientRect().left).toBeGreaterThan(
      row0Cards[0]!.getBoundingClientRect().left
    );
    expect(
      Math.abs(
        row0Cards[1]!.getBoundingClientRect().top - row0Cards[0]!.getBoundingClientRect().top
      )
    ).toBeLessThan(8);

    // Toggle 9–12 zone row on -> 4 stacked rows
    await userEvent.click(
      el.querySelector<HTMLInputElement>('input[data-change="ex-sw-zone-row"][value="9-12"]')!
    );
    expect(el.querySelectorAll('.songs-drill-zone-row')).toHaveLength(4);

    // Add a chord via the sequence builder -> 5 cards per row
    const addInput = el.querySelector<HTMLInputElement>('#songs-sw-add-input')!;
    await userEvent.fill(addInput, 'Fmaj7');
    await userEvent.click(el.querySelector<HTMLButtonElement>('[data-action="ex-sw-add-chord"]')!);
    expect(
      el.querySelector('.songs-drill-zone-row')!.querySelectorAll('.songs-drill-card')
    ).toHaveLength(5);

    // Switch to Shift -> Switch alternating mode
    await userEvent.click(
      el.querySelector<HTMLButtonElement>('[data-action="ex-sw-pattern"][data-pattern="shift"]')!
    );
    expect(el.querySelector('[data-drill-mode="shift"]')).not.toBeNull();
    // 5 chords -> 1 Start + 4 Shift + 4 Switch = 9 steps
    expect(el.querySelectorAll('[data-shift-step]')).toHaveLength(9);
  });

  it('steps through PDF pages on Song Page, scrolls <pdf-preview>, and saves the page number', async () => {
    const { el, ops } = mountApp({ type: 'song', slug: 'autumn-leaves' });
    await el.whenReady();

    const preview = el.querySelector<PdfPreviewElement & HTMLElement>(
      'pdf-preview[data-songs-pdf]'
    )!;
    expect(preview).not.toBeNull();

    // Wait for <pdf-preview> to load all 3 pages of the real PDF blob
    await expect
      .poll(() => preview.shadowRoot?.querySelectorAll('.pdf-preview__page').length ?? 0)
      .toBe(3);

    const pageInput = () =>
      el.querySelector<HTMLInputElement>('input[data-change="pdf-page-input"]')!;
    expect(pageInput().value).toBe('1');

    // Step forward to page 2 and page 3
    await userEvent.click(el.querySelector<HTMLButtonElement>('[data-action="pdf-page-inc"]')!);
    expect(pageInput().value).toBe('2');

    await userEvent.click(el.querySelector<HTMLButtonElement>('[data-action="pdf-page-inc"]')!);
    expect(pageInput().value).toBe('3');

    // Verify <pdf-preview>'s internal page column scrolled down to page 3
    await expect
      .poll(
        () => preview.shadowRoot?.querySelector<HTMLElement>('.pdf-preview__pages')?.scrollTop ?? 0
      )
      .toBeGreaterThan(200);

    // Step back to page 2 and save
    await userEvent.click(el.querySelector<HTMLButtonElement>('[data-action="pdf-page-dec"]')!);
    expect(pageInput().value).toBe('2');

    await userEvent.click(el.querySelector<HTMLButtonElement>('[data-action="save-pdf-ref"]')!);
    await expect
      .poll(() =>
        ops.some(
          (o) =>
            o.type === 'update-song' && (o.patch as { pdf?: { page: number } })?.pdf?.page === 2
        )
      )
      .toBe(true);
  });
});
