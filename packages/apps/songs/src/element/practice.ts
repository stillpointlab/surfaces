/// <reference lib="dom" />
/**
 * Renderers for the standalone **Practice** tab:
 * - 3-block Practice Session Helper (Repertoire Song, Transition / Switch Drill,
 *   Licks Bank) + `Log All Active Blocks ✓` appending via `append-practice-log`
 * - Filterable Previous Practice Sessions table (`All Logs` / `Repertoire` /
 *   `Drills` / `Licks`) with `Preview JSONL` toggle
 */
import { html } from '@stillpointlab/common-format/html';

import { prettyAccidentals } from '../theory/pitch.js';

import type {
  LibraryLick,
  PracticeFluency,
  PracticeSessionEntry,
  SharedSongsSongSummary,
} from '../types.js';
import type { SongsLinks, SongsPracticeLogFilter } from './types.js';
import type { SafeHtml } from '@stillpointlab/common-format/html';

export const SONG_PRACTICE_FOCUSES = [
  'Comping & Form',
  'Melody Positions',
  'Chord-Melody Arr.',
  'Improvisation',
] as const;

export interface PracticeUiState {
  logFilter: SongsPracticeLogFilter;
  showJsonl: boolean;
  // Block 1: Repertoire Song
  songSlug: string;
  songFocus: string;
  songMins: number;
  // Block 2: Transition / Switch Drill
  drillSequence: string;
  drillBpm: number;
  drillRhythm: string;
  drillFluency: PracticeFluency;
  drillMins: number;
  // Block 3: Licks Bank
  lickId: string;
  lickBpm: number;
  lickMins: number;
}

/** Filter session log entries according to the active Practice Tier-2 filter. */
export function filterPracticeSessions(
  sessions: readonly PracticeSessionEntry[],
  filter: SongsPracticeLogFilter
): PracticeSessionEntry[] {
  if (filter === 'all') return [...sessions];
  return sessions.filter((s) => s.type === filter);
}

/** Compute total logged minutes for a slice of sessions. */
export function sumPracticeMinutes(sessions: readonly PracticeSessionEntry[]): number {
  return sessions.reduce((acc, s) => acc + s.mins, 0);
}

export function renderPracticeTab(ctx: {
  songs: readonly SharedSongsSongSummary[];
  licks: readonly LibraryLick[];
  sessions: readonly PracticeSessionEntry[];
  links: SongsLinks;
  ui: PracticeUiState;
}): SafeHtml {
  const { songs, licks, sessions, links, ui } = ctx;

  const activeSong = songs.find((s) => s.slug === ui.songSlug) ?? songs[0] ?? null;
  const activeLick = licks.find((l) => l.id === ui.lickId) ?? licks[0] ?? null;

  const filtered = filterPracticeSessions(sessions, ui.logFilter);
  // Display newest first (last lines of append-only log/sessions.jsonl appear at top).
  const displayRows = [...filtered].reverse();
  const jsonlText = sessions.map((entry) => JSON.stringify(entry)).join('\n');

  const typeLabel = (type: PracticeSessionEntry['type']): string =>
    type === 'song' ? 'Repertoire' : type === 'drill' ? 'Drill' : 'Lick';

  return html`<div class="songs-ex-stack">
    <section class="songs-panel songs-ex-pad songs-ex-stack">
      <div class="songs-ex-head-row songs-practice-helper-head">
        <div>
          <strong>Practice Session Helper</strong>
          <span class="songs-muted">
            Choose a song, drill, and lick to practice, then log minutes per block.
          </span>
        </div>
        <button type="button" class="songs-btn songs-btn-primary" data-action="pr-log-all">
          Log All Active Blocks ✓
        </button>
      </div>

      <div class="songs-practice-blocks">
        <!-- Block 1: Repertoire Song -->
        <div class="songs-practice-block" data-practice-block="song">
          <div class="songs-ex-stack">
            <div class="songs-ex-head-row">
              <strong>1. Repertoire Song</strong>
              ${
                activeSong
                  ? html`<a
                      class="songs-btn"
                      href="${links.song(activeSong.slug)}"
                      data-action="pr-open-song"
                    >Open Chart →</a>`
                  : html`<button type="button" class="songs-btn" disabled>Open Chart →</button>`
              }
            </div>
            <select
              class="songs-select songs-full-width"
              data-change="pr-song-sel"
              aria-label="Repertoire song"
              ${songs.length === 0 ? 'disabled' : ''}
            >
              ${
                songs.length === 0
                  ? html`<option value="">No songs yet</option>`
                  : songs.map(
                      (s) =>
                        html`<option value="${s.slug}" ${activeSong?.slug === s.slug ? 'selected' : ''}>${s.title} (${prettyAccidentals(s.myKey)})</option>`
                    )
              }
            </select>
            <div class="songs-practice-grid2">
              <select class="songs-select" data-change="pr-song-focus" aria-label="Song practice focus">
                ${SONG_PRACTICE_FOCUSES.map(
                  (f) =>
                    html`<option value="${f}" ${ui.songFocus === f ? 'selected' : ''}>${f}</option>`
                )}
              </select>
              <label class="songs-inline-unit">
                <input
                  type="number"
                  class="songs-input songs-mono songs-full-width"
                  min="1"
                  max="1440"
                  value="${ui.songMins}"
                  data-input="pr-song-mins"
                  aria-label="Song duration in minutes"
                />
                <span class="songs-muted">min</span>
              </label>
            </div>
          </div>
          <div class="songs-practice-block-foot">
            <span class="songs-cap-dots" aria-label="Selected song capability progress">
              ${
                activeSong
                  ? activeSong.capabilityProgress.map(
                      (g) =>
                        html`<span
                          class="songs-cap-dot"
                          data-step="${g.step}"
                          title="${g.label}: ${Math.round(g.ratio * 100)}%"
                        ></span>`
                    )
                  : ''
              }
            </span>
            <button
              type="button"
              class="songs-btn songs-btn-primary"
              data-action="pr-log-song"
              ${!activeSong ? 'disabled' : ''}
            >Log Song</button>
          </div>
        </div>

        <!-- Block 2: Transition / Switch Drill -->
        <div class="songs-practice-block" data-practice-block="drill">
          <div class="songs-ex-stack">
            <div class="songs-ex-head-row">
              <strong>2. Transition / Switch Drill</strong>
              <button type="button" class="songs-btn" data-action="pr-open-drill">
                Open Drill →
              </button>
            </div>
            <input
              type="text"
              class="songs-input songs-mono songs-full-width"
              value="${ui.drillSequence}"
              placeholder="Am7 → Dm7 → G7 → Cmaj7"
              data-input="pr-drill-seq"
              aria-label="Drill chord sequence"
            />
            <div class="songs-practice-grid3">
              <input
                type="number"
                class="songs-input songs-mono"
                min="20"
                max="400"
                value="${ui.drillBpm}"
                placeholder="BPM"
                data-input="pr-drill-bpm"
                aria-label="Drill BPM"
              />
              <input
                type="text"
                class="songs-input"
                value="${ui.drillRhythm}"
                placeholder="Rhythm"
                data-input="pr-drill-rhythm"
                aria-label="Drill rhythm"
              />
              <label class="songs-inline-unit">
                <input
                  type="number"
                  class="songs-input songs-mono songs-full-width"
                  min="1"
                  max="1440"
                  value="${ui.drillMins}"
                  data-input="pr-drill-mins"
                  aria-label="Drill duration in minutes"
                />
                <span class="songs-muted">m</span>
              </label>
            </div>
          </div>
          <div class="songs-practice-block-foot">
            <select class="songs-select" data-change="pr-drill-fluency" aria-label="Drill fluency">
              <option value="sticky" ${ui.drillFluency === 'sticky' ? 'selected' : ''}>Sticky</option>
              <option value="connecting" ${ui.drillFluency === 'connecting' ? 'selected' : ''}>Connecting</option>
              <option value="fluid" ${ui.drillFluency === 'fluid' ? 'selected' : ''}>Fluid</option>
            </select>
            <button type="button" class="songs-btn songs-btn-primary" data-action="pr-log-drill">
              Log Drill
            </button>
          </div>
        </div>

        <!-- Block 3: Licks Bank -->
        <div class="songs-practice-block" data-practice-block="lick">
          <div class="songs-ex-stack">
            <div class="songs-ex-head-row">
              <strong>3. Licks Bank</strong>
              <button type="button" class="songs-btn" data-action="pr-open-licks">
                Open Bank →
              </button>
            </div>
            <select
              class="songs-select songs-full-width"
              data-change="pr-lick-sel"
              aria-label="Lick to practice"
              ${licks.length === 0 ? 'disabled' : ''}
            >
              ${
                licks.length === 0
                  ? html`<option value="">No licks in bank yet</option>`
                  : licks.map(
                      (l) =>
                        html`<option value="${l.id}" ${activeLick?.id === l.id ? 'selected' : ''}>${l.name}</option>`
                    )
              }
            </select>
            <div class="songs-practice-grid2">
              <input
                type="number"
                class="songs-input songs-mono"
                min="20"
                max="400"
                value="${ui.lickBpm}"
                placeholder="BPM"
                data-input="pr-lick-bpm"
                aria-label="Lick BPM"
              />
              <label class="songs-inline-unit">
                <input
                  type="number"
                  class="songs-input songs-mono songs-full-width"
                  min="1"
                  max="1440"
                  value="${ui.lickMins}"
                  data-input="pr-lick-mins"
                  aria-label="Lick duration in minutes"
                />
                <span class="songs-muted">min</span>
              </label>
            </div>
          </div>
          <div class="songs-practice-block-foot">
            <span class="songs-muted songs-truncate">
              ${
                activeLick
                  ? `${activeLick.progression}${activeLick.zone ? ` · ${activeLick.zone}` : ''} (${prettyAccidentals(activeLick.key)})`
                  : 'Add a lick via + Lick'
              }
            </span>
            <button
              type="button"
              class="songs-btn songs-btn-primary"
              data-action="pr-log-lick"
              ${!activeLick ? 'disabled' : ''}
            >Log Lick</button>
          </div>
        </div>
      </div>
    </section>

    <section class="songs-panel songs-section-panel">
      <div class="songs-section-head">
        <span class="songs-section-title">
          Previous Practice Sessions <span class="songs-muted songs-mono">(log/sessions.jsonl)</span>
        </span>
        <button
          type="button"
          class="songs-btn"
          data-action="pr-toggle-jsonl"
          data-active="${ui.showJsonl}"
        >Preview JSONL</button>
      </div>
      ${
        ui.showJsonl
          ? html`<pre class="songs-jsonl-preview" data-jsonl-preview>${jsonlText || '# No entries in log/sessions.jsonl yet.'}</pre>`
          : ''
      }
      <div class="songs-matrix-wrap">
        <table class="songs-matrix" data-practice-log-table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th>Item / Sequence</th>
              <th>Details</th>
              <th>Duration</th>
            </tr>
          </thead>
          <tbody>
            ${
              displayRows.length === 0
                ? html`<tr>
                    <td colspan="5" class="songs-muted">
                      No practice sessions logged for this filter yet.
                    </td>
                  </tr>`
                : displayRows.map(
                    (entry) => html`<tr data-session-type="${entry.type}">
                      <td class="songs-mono">${entry.date}</td>
                      <td>
                        <span class="songs-session-pill" data-type="${entry.type}"
                          >${typeLabel(entry.type)}</span
                        >
                      </td>
                      <td><strong>${entry.item}</strong></td>
                      <td>${entry.details}</td>
                      <td class="songs-mono">${entry.mins} min</td>
                    </tr>`
                  )
            }
          </tbody>
        </table>
      </div>
    </section>
  </div>`;
}
