/// <reference lib="dom" />
/**
 * SVG renderers for vertical guitar chord boxes (`E A D G B e` left-to-right),
 * 5-line rhythm staves with repeat barlines & volta brackets, and the
 * interactive click-to-place fretboard editor used in the `+ Chord` modal.
 *
 * All colors are styled via CSS classes defined in `songs.scss` using `--spl-*`
 * tokens so light and dark themes stay clean with zero hardcoded colors.
 */
import { html } from '@stillpointlab/common-format/html';

import { classifyFunctioningChordTone } from '../theory/chords.js';
import { GUITAR_STRINGS } from '../theory/fretboard.js';
import { INTERVAL_LABELS } from '../theory/pitch.js';

import type {
  CanonicalChordQuality,
  ChartSlotToken,
  FretboardPoint,
  GuitarStringNumber,
  VoicingNoteRole,
} from '../types.js';
import type { SongsDisplayMode, SongsZoomLevel } from './types.js';
import type { SafeHtml } from '@stillpointlab/common-format/html';

/** Left-to-right string order on a vertical fretboard: low E (6) to high e (1). */
export const VERTICAL_STRINGS: readonly GuitarStringNumber[] = [6, 5, 4, 3, 2, 1];

const STRING_LABELS: Readonly<Record<GuitarStringNumber, string>> = {
  6: 'E',
  5: 'A',
  4: 'D',
  3: 'G',
  2: 'B',
  1: 'e',
};

export interface VerticalFretboardOptions {
  compact?: boolean;
  zoom?: SongsZoomLevel;
  displayMode?: SongsDisplayMode;
  quality?: CanonicalChordQuality;
  bgPoints?: readonly FretboardPoint[];
}

interface FretboardGeom {
  strGap: number;
  fretH: number;
  leftPad: number;
  rightPad: number;
  topPad: number;
  bottomPad: number;
  dotR: number;
  showText: boolean;
  showStrings: boolean;
  fontSize: number;
}

function geometryFor(compact: boolean, zoom: SongsZoomLevel): FretboardGeom {
  if (!compact) {
    return {
      strGap: 18,
      fretH: 21,
      leftPad: 26,
      rightPad: 12,
      topPad: 18,
      bottomPad: 8,
      dotR: 8.2,
      showText: true,
      showStrings: true,
      fontSize: 10,
    };
  }
  if (zoom === 's') {
    return {
      strGap: 5.5,
      fretH: 6.5,
      leftPad: 15,
      rightPad: 4,
      topPad: 6,
      bottomPad: 4,
      dotR: 2.2,
      showText: false,
      showStrings: false,
      fontSize: 9,
    };
  }
  if (zoom === 'l') {
    return {
      strGap: 16,
      fretH: 19,
      leftPad: 24,
      rightPad: 10,
      topPad: 16,
      bottomPad: 7,
      dotR: 7.4,
      showText: true,
      showStrings: true,
      fontSize: 10,
    };
  }
  return {
    strGap: 11,
    fretH: 13,
    leftPad: 19,
    rightPad: 7,
    topPad: 10,
    bottomPad: 5,
    dotR: 4.1,
    showText: false,
    showStrings: false,
    fontSize: 10,
  };
}

function dotLabel(
  point: FretboardPoint,
  displayMode: SongsDisplayMode,
  quality: CanonicalChordQuality
): string {
  if (displayMode === 'none') return '';
  if (displayMode === 'note') return point.noteName;
  if (displayMode === 'interval') return INTERVAL_LABELS[point.rel] ?? '';
  const ct = classifyFunctioningChordTone(point.rel, quality);
  return ct ? ct.degree.replace('b', '♭').replace('#', '♯') : '';
}

function toneRoleClass(rel: number, quality: CanonicalChordQuality): string | null {
  const ct = classifyFunctioningChordTone(rel, quality);
  if (!ct) return null;
  if (ct.role === 'root') return 'fb-tone-root';
  if (ct.role === 'third') return 'fb-tone-third';
  return 'fb-tone-fifth';
}

/**
 * Render a vertical guitar fretboard SVG (`E A D G B e` left-to-right) with
 * bold fret numbers, open-string rings, optional Ted Greene dashed ghost dots,
 * and optional background scale/arpeggio overlay points.
 */
export function renderVerticalFretboardSvg(
  points: readonly FretboardPoint[],
  minFret: number,
  maxFret: number,
  options: VerticalFretboardOptions = {}
): SafeHtml {
  const compact = options.compact ?? false;
  const zoom = options.zoom ?? 'm';
  const displayMode = options.displayMode ?? 'none';
  const quality = options.quality ?? 'maj7';
  const bgPoints = options.bgPoints ?? [];

  const startF = Math.max(0, minFret);
  const firstFret = startF === 0 ? 1 : startF;
  const endF = Math.max(firstFret + 3, maxFret);
  const fretRows = endF - firstFret + 1;

  const g = geometryFor(compact, zoom);
  const w = g.leftPad + 5 * g.strGap + g.rightPad;
  const h = g.topPad + fretRows * g.fretH + g.bottomPad;
  const fgKeys = new Set(points.map((p) => `${p.string}:${p.fret}`));

  const stringHeader = g.showStrings
    ? VERTICAL_STRINGS.map(
        (str, col) =>
          html`<text
            class="fb-str-label"
            x="${g.leftPad + col * g.strGap}"
            y="12"
            text-anchor="middle"
          >${STRING_LABELS[str]}</text>`
      )
    : [];

  const fretLines: SafeHtml[] = [];
  for (let r = 1; r <= fretRows; r += 1) {
    const y = g.topPad + r * g.fretH;
    fretLines.push(
      html`<line
        class="fb-fret"
        x1="${g.leftPad}"
        y1="${y}"
        x2="${g.leftPad + 5 * g.strGap}"
        y2="${y}"
        stroke-width="${zoom === 's' && compact ? 0.8 : 1}"
      />`
    );
  }

  const stringLines = VERTICAL_STRINGS.map((_str, col) => {
    const x = g.leftPad + col * g.strGap;
    const strokeWidth = zoom === 's' && compact ? 0.65 : 0.85 + (5 - col) * 0.14;
    return html`<line
      class="fb-string"
      x1="${x}"
      y1="${g.topPad}"
      x2="${x}"
      y2="${g.topPad + fretRows * g.fretH}"
      stroke-width="${strokeWidth}"
    />`;
  });

  const bgNodes: SafeHtml[] = [];
  for (const bp of bgPoints) {
    if (fgKeys.has(`${bp.string}:${bp.fret}`)) continue;
    const col = VERTICAL_STRINGS.indexOf(bp.string);
    if (col === -1) continue;
    if (bp.fret > 0 && (bp.fret < firstFret || bp.fret > endF)) continue;
    const x = g.leftPad + col * g.strGap;
    const y =
      bp.fret === 0 && startF === 0
        ? g.topPad - 4
        : g.topPad + (bp.fret - firstFret) * g.fretH + g.fretH / 2;
    const txt = g.showText ? dotLabel(bp, displayMode, quality) : '';
    const toneCls = displayMode === 'chord_tones' ? toneRoleClass(bp.rel, quality) : null;

    if (toneCls) {
      bgNodes.push(html`<circle class="fb-bg-dot ${toneCls}" cx="${x}" cy="${y}" r="6.5" />`);
      if (txt) {
        bgNodes.push(
          html`<text class="fb-dot-text fb-dot-text-inverse" x="${x}" y="${y + 3.5}" text-anchor="middle">${txt}</text>`
        );
      }
    } else {
      const cls = bp.role === 'arpeggio' ? 'fb-bg-arp' : 'fb-bg-scale';
      const r = txt ? 6.2 : bp.role === 'arpeggio' ? 4.4 : 3.4;
      bgNodes.push(html`<circle class="${cls}" cx="${x}" cy="${y}" r="${r}" />`);
      if (txt) {
        bgNodes.push(
          html`<text class="fb-dot-text fb-dot-text-plain" x="${x}" y="${y + 3.5}" text-anchor="middle">${txt}</text>`
        );
      }
    }
  }

  const fgNodes: SafeHtml[] = [];
  for (const p of points) {
    const col = VERTICAL_STRINGS.indexOf(p.string);
    if (col === -1) continue;
    const x = g.leftPad + col * g.strGap;

    // Open string marker at nut
    if (p.fret === 0 && startF === 0) {
      const r = compact && zoom === 's' ? 2 : 3.4;
      const cls = p.role === 'root' ? 'fb-open-root' : 'fb-open-tone';
      fgNodes.push(html`<circle class="${cls}" cx="${x}" cy="${g.topPad - 4}" r="${r}" />`);
      continue;
    }

    if (p.fret < firstFret || p.fret > endF) continue;
    const y = g.topPad + (p.fret - firstFret) * g.fretH + g.fretH / 2;
    const txt = g.showText ? dotLabel(p, displayMode, quality) : '';

    // Ted Greene optional / ghost melody note: dashed hollow circle
    if (p.role === 'optional') {
      fgNodes.push(
        html`<circle class="fb-dot-optional" cx="${x}" cy="${y}" r="${g.dotR}" stroke-dasharray="2.5 2" />`
      );
      if (txt) {
        fgNodes.push(
          html`<text class="fb-dot-text fb-dot-text-plain" x="${x}" y="${y + 3.5}" text-anchor="middle">${txt}</text>`
        );
      }
      continue;
    }

    const toneCls = displayMode === 'chord_tones' ? toneRoleClass(p.rel, quality) : null;
    const dotCls =
      toneCls !== null
        ? `fb-dot ${toneCls}`
        : p.role === 'root'
          ? 'fb-dot fb-dot-root'
          : p.role === 'scale'
            ? 'fb-dot fb-dot-scale'
            : 'fb-dot fb-dot-tone';
    const textCls =
      toneCls !== null || p.role === 'root' || p.role === 'tone' || p.role === 'arpeggio'
        ? 'fb-dot-text fb-dot-text-inverse'
        : 'fb-dot-text fb-dot-text-plain';

    fgNodes.push(html`<circle class="${dotCls}" cx="${x}" cy="${y}" r="${g.dotR}" />`);
    if (txt) {
      fgNodes.push(
        html`<text class="${textCls}" x="${x}" y="${y + 3.5}" text-anchor="middle">${txt}</text>`
      );
    }
  }

  const fretNumY = g.topPad + (zoom === 's' && compact ? g.fretH * 1.45 : g.fretH * 0.78);

  return html`<svg
    class="songs-fb-svg"
    viewBox="0 0 ${w} ${h}"
    width="${w}"
    height="${h}"
    role="img"
    aria-label="Fretboard diagram starting at fret ${firstFret}"
  >
    ${stringHeader}
    <line
      class="${startF === 0 ? 'fb-nut' : 'fb-top-fret'}"
      x1="${g.leftPad}"
      y1="${g.topPad}"
      x2="${g.leftPad + 5 * g.strGap}"
      y2="${g.topPad}"
      stroke-width="${startF === 0 ? (zoom === 's' && compact ? 2 : 3) : 1.1}"
    />
    ${fretLines}
    <text class="fb-fret-num" x="${g.leftPad - 4}" y="${fretNumY}" text-anchor="end">${firstFret}</text>
    ${stringLines}
    ${bgNodes}
    ${fgNodes}
  </svg>`;
}

export interface RhythmStaffOptions {
  beatsPerBar: number;
  repeatStart?: boolean;
  repeatEnd?: boolean;
  voltaLabel?: string;
}

/**
 * Render a 5-line rhythm staff SVG for one bar with slash beat marks,
 * `%` 2-bar hold notation, optional repeat barlines (`|:` / `:|`), and
 * optional `1.` / `2.` volta ending bracket.
 */
export function renderRhythmStaffSvg(
  slots: readonly ChartSlotToken[],
  options: RhythmStaffOptions
): SafeHtml {
  const w = 136;
  const h = options.voltaLabel ? 42 : 32;
  const topY = options.voltaLabel ? 16 : 6;
  const lineGap = 5;
  const bottomY = topY + lineGap * 4;

  const staffLines = [0, 1, 2, 3, 4].map(
    (idx) =>
      html`<line class="staff-line" x1="2" y1="${topY + idx * lineGap}" x2="${w - 2}" y2="${topY + idx * lineGap}" />`
  );

  const isRepeatBar = slots.length === 1 && slots[0]?.kind === 'repeat-bar';
  const isNoChord = slots.length === 1 && slots[0]?.kind === 'no-chord';

  const marks: SafeHtml[] = [];
  if (isRepeatBar) {
    const cx = w / 2;
    const cy = topY + lineGap * 2;
    marks.push(
      html`<line class="staff-repeat-slash" x1="${cx - 7}" y1="${cy + 7}" x2="${cx + 7}" y2="${cy - 7}" />`,
      html`<circle class="staff-dot" cx="${cx - 5}" cy="${cy - 4}" r="1.8" />`,
      html`<circle class="staff-dot" cx="${cx + 5}" cy="${cy + 4}" r="1.8" />`
    );
  } else if (isNoChord) {
    marks.push(
      html`<text class="staff-nc" x="${w / 2}" y="${topY + lineGap * 2 + 4}" text-anchor="middle">N.C.</text>`
    );
  } else {
    const beats = Math.max(1, Math.round(options.beatsPerBar));
    const padX = 18;
    const usable = w - padX * 2;
    const step = beats > 1 ? usable / (beats - 1) : 0;
    const cy = topY + lineGap * 2;
    for (let b = 0; b < beats; b += 1) {
      const cx = beats === 1 ? w / 2 : padX + b * step;
      marks.push(
        html`<line class="staff-beat-slash" x1="${cx - 3.5}" y1="${cy + 6}" x2="${cx + 3.5}" y2="${cy - 6}" />`
      );
    }
  }

  const repeatStartNodes = options.repeatStart
    ? [
        html`<line class="staff-barline-thick" x1="3" y1="${topY}" x2="3" y2="${bottomY}" />`,
        html`<line class="staff-barline" x1="7" y1="${topY}" x2="7" y2="${bottomY}" />`,
        html`<circle class="staff-dot" cx="11" cy="${topY + lineGap * 1.5}" r="1.6" />`,
        html`<circle class="staff-dot" cx="11" cy="${topY + lineGap * 2.5}" r="1.6" />`,
      ]
    : [html`<line class="staff-barline" x1="2" y1="${topY}" x2="2" y2="${bottomY}" />`];

  const repeatEndNodes = options.repeatEnd
    ? [
        html`<circle class="staff-dot" cx="${w - 11}" cy="${topY + lineGap * 1.5}" r="1.6" />`,
        html`<circle class="staff-dot" cx="${w - 11}" cy="${topY + lineGap * 2.5}" r="1.6" />`,
        html`<line class="staff-barline" x1="${w - 7}" y1="${topY}" x2="${w - 7}" y2="${bottomY}" />`,
        html`<line class="staff-barline-thick" x1="${w - 3}" y1="${topY}" x2="${w - 3}" y2="${bottomY}" />`,
      ]
    : [
        html`<line class="staff-barline" x1="${w - 2}" y1="${topY}" x2="${w - 2}" y2="${bottomY}" />`,
      ];

  const voltaNodes = options.voltaLabel
    ? [
        html`<polyline class="staff-volta" points="2,13 2,3 ${w - 2},3" fill="none" />`,
        html`<text class="staff-volta-label" x="7" y="12">${options.voltaLabel}</text>`,
      ]
    : [];

  return html`<svg
    class="songs-staff-svg"
    viewBox="0 0 ${w} ${h}"
    width="${w}"
    height="${h}"
    aria-hidden="true"
  >
    ${voltaNodes}
    ${staffLines}
    ${repeatStartNodes}
    ${repeatEndNodes}
    ${marks}
  </svg>`;
}

export interface InteractiveFretNote {
  string: GuitarStringNumber;
  fret: number;
  role: VoicingNoteRole;
}

/**
 * Render an interactive click-to-place vertical fretboard for the `+ Chord` modal.
 * Clicking a `(string, fret)` hit target toggles or updates the note with the
 * currently selected brush (`root`, `tone`, or `optional`).
 */
export function renderInteractiveFretboardSvg(options: {
  baseFret: number;
  movable: boolean;
  notes: readonly InteractiveFretNote[];
}): SafeHtml {
  const rows = 5;
  const startFret = options.movable ? 1 : options.baseFret;
  const showOpenRow = !options.movable && startFret === 1;
  const strGap = 28;
  const fretH = 28;
  const leftPad = 34;
  const rightPad = 18;
  const topPad = showOpenRow ? 34 : 22;
  const bottomPad = 12;
  const w = leftPad + 5 * strGap + rightPad;
  const h = topPad + rows * fretH + bottomPad;

  const noteMap = new Map<string, InteractiveFretNote>();
  for (const n of options.notes) {
    noteMap.set(`${n.string}:${n.fret}`, n);
  }

  const headers = VERTICAL_STRINGS.map(
    (s, col) =>
      html`<text class="fb-str-label" x="${leftPad + col * strGap}" y="13" text-anchor="middle">${STRING_LABELS[s]}</text>`
  );

  const fretLines: SafeHtml[] = [];
  for (let r = 0; r <= rows; r += 1) {
    const y = topPad + r * fretH;
    const isNut = r === 0 && showOpenRow;
    fretLines.push(
      html`<line
        class="${isNut ? 'fb-nut' : 'fb-fret'}"
        x1="${leftPad}"
        y1="${y}"
        x2="${leftPad + 5 * strGap}"
        y2="${y}"
        stroke-width="${isNut ? 3 : 1}"
      />`
    );
    if (r < rows) {
      const fretNum = startFret + r;
      fretLines.push(
        html`<text class="fb-fret-num" x="${leftPad - 8}" y="${y + fretH / 2 + 4}" text-anchor="end">${options.movable ? `+${r}` : fretNum}</text>`
      );
    }
  }

  const stringLines = VERTICAL_STRINGS.map(
    (_s, col) =>
      html`<line
        class="fb-string"
        x1="${leftPad + col * strGap}"
        y1="${topPad}"
        x2="${leftPad + col * strGap}"
        y2="${topPad + rows * fretH}"
        stroke-width="${1 + (5 - col) * 0.18}"
      />`
  );

  const targets: SafeHtml[] = [];

  if (showOpenRow) {
    for (let col = 0; col < VERTICAL_STRINGS.length; col += 1) {
      const s = VERTICAL_STRINGS[col]!;
      const x = leftPad + col * strGap;
      const y = topPad - 11;
      const placed = noteMap.get(`${s}:0`);
      targets.push(
        html`<g class="fb-hit" data-action="chord-editor-cell" data-string="${s}" data-fret="0">
          <circle class="fb-hit-area" cx="${x}" cy="${y}" r="10" />
          ${
            placed
              ? html`<circle class="${placed.role === 'root' ? 'fb-open-root' : placed.role === 'optional' ? 'fb-dot-optional' : 'fb-open-tone'}" cx="${x}" cy="${y}" r="6" />`
              : html`<circle class="fb-hit-ghost" cx="${x}" cy="${y}" r="4" />`
          }
        </g>`
      );
    }
  }

  for (let r = 0; r < rows; r += 1) {
    const fret = options.movable ? r : startFret + r;
    const y = topPad + r * fretH + fretH / 2;
    for (let col = 0; col < VERTICAL_STRINGS.length; col += 1) {
      const s = VERTICAL_STRINGS[col]!;
      const x = leftPad + col * strGap;
      const placed = noteMap.get(`${s}:${fret}`);
      const roleCls =
        placed?.role === 'root'
          ? 'fb-dot fb-dot-root'
          : placed?.role === 'optional'
            ? 'fb-dot-optional'
            : 'fb-dot fb-dot-tone';
      const roleText =
        placed?.role === 'root' ? 'R' : placed?.role === 'optional' ? 'G' : placed ? '•' : '';
      targets.push(
        html`<g class="fb-hit" data-action="chord-editor-cell" data-string="${s}" data-fret="${fret}">
          <circle class="fb-hit-area" cx="${x}" cy="${y}" r="12" />
          ${
            placed
              ? html`<circle
                  class="${roleCls}"
                  cx="${x}"
                  cy="${y}"
                  r="9.5"
                  stroke-dasharray="${placed.role === 'optional' ? '2.5 2' : ''}"
                /><text
                  class="fb-dot-text ${placed.role === 'optional' ? 'fb-dot-text-plain' : 'fb-dot-text-inverse'}"
                  x="${x}"
                  y="${y + 3.5}"
                  text-anchor="middle"
                >${roleText}</text>`
              : html`<circle class="fb-hit-ghost" cx="${x}" cy="${y}" r="4" />`
          }
        </g>`
      );
    }
  }

  return html`<svg
    class="songs-fb-editor-svg"
    viewBox="0 0 ${w} ${h}"
    width="${w}"
    height="${h}"
    role="group"
    aria-label="Interactive fretboard editor"
  >
    ${headers}
    ${fretLines}
    ${stringLines}
    ${targets}
  </svg>`;
}

export { GUITAR_STRINGS };
