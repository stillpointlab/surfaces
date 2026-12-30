---
column: in-progress
created: 2026-12-30T15:15:00-07:00
tags: [repertoire, exercises, practice, library, music-theory, data-model, host-contract, code]
---

# Spec: `@stillpointlab/songs-app` core data model, music theory engine, and app contract

_From the [Stage 1 brief](../../phase1/briefs/songs-app-stage-1.md), Phase 2. Pure DOM-free
TypeScript work in `stillpointlab/surfaces` (zero UI elements yet)._

## High-level goal

Implement the complete DOM-free core of `@stillpointlab/songs-app` — YAML/JSONL file schemas,
configurable capabilities, starter library seeds, music theory & transposition engine, cross-song
transition analyzer, fret-zone voicing/note-set solvers, and the full `surfaces` app contract
(`songsLifecycle`, `songsCore`, `songsModule`, `songsMeta`, `songsBounds`, `songsPages`) — backed by
comprehensive unit tests and `describeAppCore` conformance tests.

## Related context

- Brief: [Stage 1 — `@stillpointlab/songs-app`](../../phase1/briefs/songs-app-stage-1.md)
- Design spike & mockup:
  [songs-app-design-and-data-model](../../phase1/spikes/songs-app-design-and-data-model.md),
  [songs-app-mockup.html](../../phase1/spikes/songs-app-mockup.html)
- Precedents: `packages/apps/inventory/src/`, `packages/apps/tasks/src/`,
  `packages/common/src/app/`
- Main files in `packages/apps/songs/`:
  - `src/types.ts`, `src/paths.ts`, `src/defaultFolder.ts`, `src/meta.ts`, `src/createRules.ts`,
    `src/pages.ts`, `src/bounds.ts`
  - `src/manifest.ts`, `src/library.ts`, `src/songFile.ts`, `src/sessionLog.ts`, `src/seeds.ts`
  - `src/theory/` (`pitch.ts`, `chords.ts`, `chartParser.ts`, `fretboard.ts`, `transitions.ts`)
  - `src/space.ts`, `src/ops.ts`, `src/lifecycle.ts`, `src/core.ts`, `src/module.ts`, `src/index.ts`

## Technical requirement

### 1. File model & Zod schemas (YAML + JSONL)

All structural paths stay relative to `dirname(manifestPath)` with no leading `/` or `..`.

- **`songs.yaml` (Manifest):**
  - `version: 1`
  - `title?: string`
  - `capabilities`: configurable list of capability groups (defaulting to the 4 jazz-guitar groups:
    `immersion`, `comping`, `melody`, `switch`), each with `{ id, label, items: [{ id, label,
kind: 'check' | 'counter', target?: number }] }`.
  - `voicing_categories?: [{ id, label }]` (extensible tags such as `triad`, `caged`, `cowboy`,
    `hidden-upper`, `drop-2`, `ted-greene`).
  - `pdf_dir?: string` (default `pdfs`).
- **`library/chords.yaml`:**
  - `voicings`: array of chord voicings with `{ id, name, quality, qualities?, categories[],
movable: boolean, key_root?, root_string?, string_set?, notes[] }`.
  - **Movable shapes (`movable: true`):** each note stores `{ string: 1..6, offset: >= 0, role:
'root' | 'tone' | 'optional', label? }` where `offset` is relative to the **lowest fretted
    note** (sliding cleanly down to fret 1, never below the nut).
  - **Concrete shapes (`movable: false`):** requires `key_root` and stores absolute `{ string, fret:
0..24, role, label? }` (supporting open-string cowboy chords and unmovable Ted Greene grips).
- **`library/note-sets.yaml`:**
  - Unified scales, arpeggios, and melodic cells: `{ id, name, kind: 'scale' | 'arpeggio' | 'cell',
intervals: number[], root_offset?: number, tags?: string[], notes?: string }`.
- **`library/licks.yaml`:**
  - `{ id, name, progression, key, zone?, tags?: string[], match_qualities?: string[], ascii:
string }`.
- **`songs/<slug>.yaml`:**
  - Metadata: `title`, `artist`, `sheet_key`, `my_key`, `bpm`, `rhythm`, `stage: 'memorized' |
'in_progress' | 'picked'`, `time_signature?: '4/4' | '3/4'`, `form?: string[]`.
  - `repeats?: Record<sectionName, { first_ending_bar: number; second_ending?: string }>` for
    rendering `|: ... [1.] :| [2.]`.
  - `sections: Record<string, string>` (YAML block scalars of pipe-delimited bars; line breaks are
    visual wrapping only, flattened into 1-indexed bars `A:1`, `A:2`, …).
  - `variations?: Record<id, { name, overrides: Record<'Sec:Bar', string> }>`.
  - `arrangements?: Record<id, { name, variation?, defaults: { voicing_category?, voicing_id?,
string_set?, fret_zone? }, slots?: Record<'Sec:Bar.Slot', { voicing?, arpeggio?, scale?,
inline_voicing? }> }>`.
  - `lyrics?: Record<string, string>` (pipe-aligned per bar, with pickup text before the first `|`).
  - `tabs?: [{ id, name, bars?, key, arrangement?, tags?, ascii }]`.
  - `pdf?: { file: string; page: number }` (relative to `pdf_dir`; schema stays open for future CM
    library locators).
  - `references?: [{ id, platform: 'youtube' | 'spotify', kind: 'performance' | 'tutorial', label,
url }]`.
  - `capabilities?: { counters?: Record<string, number>, completed?: string[] }`.
- **`log/sessions.jsonl`:**
  - Append-only newline-delimited JSON records: `{ date, type: 'song' | 'drill' | 'lick', item,
song_id?, details, bpm?, rhythm?, mins, fluency?: 'sticky' | 'connecting' | 'fluid' }`.

### 2. Starter library packs (`src/seeds.ts`)

`planSongsCreate(input)` accepts optional boolean starter-pack flags (defaulting to basic triads +
note-sets enabled):

- `triads`: 3-string close-voiced triad definitions across string sets `1-2-3`, `2-3-4`, `3-4-5`,
  `4-5-6`
- `caged`: movable CAGED major/minor/dominant shapes
- `cowboy`: concrete (`movable: false`) open-position cowboy chords (`C`, `A`, `G`, `E`, `D`, `Am`,
  `Em`, `Dm`, `E7`, `A7`, `D7`, `G7`, `C7`)
- `hiddenUpper`: Barry Harris hidden dim7 / upper-structure triad shapes & Ted Greene optional
  melody-note examples
- `noteSets`: 3-note triads, 4-note 7th/dim7 arpeggios, 5-note pentatonics, 6-note blues/whole-tone,
  7-note major/dorian/mixolydian/harmonic-minor/melodic-minor, and 8-note Barry Harris 6th-dim &
  half-whole diminished scales

### 3. Music theory & transition engine (`src/theory/`)

- **Chord parser (`chords.ts`):** Parses full jazz chord symbols (`maj7`, `maj9`, `6`, `m6`, `6/9`,
  `m7`, `m9`, `m(maj7)`, `m7b5`/`ø7`, `dim7`/`°7`, `7`, `9`, `13`, `7sus4`, `7b9`, `7#9`, `7#5`,
  `7b5`, `7#11`, `7alt`), slash bass notes (`Dm7/C`), `%` bar repeats, `N.C.`, and `.` uneven beat
  extensions. Transposes root + bass cleanly with key-appropriate flat/sharp spelling.
- **Exact functioning `1–3–5` chord-tone classifier:** Returns only the chord's actual functioning
  root, 3rd, and 5th intervals (`[0,4,7]` for major/dominant, `[0,3,7]` for minor, `[0,3,6]` only
  for half-dim/diminished, `[0,4,8]` for augmented/7#5) — never coloring non-functioning `♭3`/`♭5`
  or 7ths in `chord_tones` mode.
- **Fretboard solver (`fretboard.ts`):** Places movable voicings anchored at lowest fretted note
  into any fret zone (`0-4`, `4-7`, `7-10`, `9-12`), respects `movable: false` absolute grips,
  solves close-voiced 3-string triads (span ≤ 3 frets), and projects unified note-sets onto any fret
  window.
- **Cross-song transition engine (`transitions.ts`):** Computes Pareto chord frequency and shared
  2/3/4-chord transitions across selected songs in their transposed `my_key`, supporting 3 match
  levels (`exact`, `altered`, `family`), harmonic-rhythm filtering (`all` | `slow` | `quick`), and
  an `includeVariations` flag.

### 4. `surfaces` app contract & exports

- Split entries matching `inventory` / `tasks`: `.` (core), `./types`, `./paths`, `./meta`,
  `./create`.
- Rules & ops in `src/ops.ts` returning `Result<{ changes: FileChange[] }>`:
  - `create-song`, `update-song`, `delete-song`, `update-song-capabilities`, `update-song-slot`
  - `add-voicing`, `add-note-set`, `add-lick`
  - `append-practice-log` (strictly append-only rewrite of `log/sessions.jsonl`)
  - `update-manifest` (capabilities / categories edits)
- Export `songsLifecycle`, `songsCore`, `songsModule`, `songsMeta`, `songsBounds`, `songsPages`, and
  `songsFromChanges`.

## Non-goals

- No DOM elements, SCSS, SVG rendering, or host wiring in Phase 2 (those land in Phases 3–4).
- No CM Library PDF resolution yet (seeded in
  [`cm-library-pdfs.md`](../../../unassigned/seeds/cm-library-pdfs.md)).

## Acceptance / completion checklist

- [x] Zod schemas parse and validate all 6 file types cleanly; invalid YAML produces structured
      warnings/refusals rather than throwing.
- [x] Movable chords anchor at lowest fretted note (never projecting negative frets) and
      `movable: false` chords preserve exact frets.
- [x] Capabilities are loaded dynamically from `songs.yaml` with 4-group stepped completion ratios.
- [x] Functioning `1–3–5` highlighter passes unit tests verifying major chords do not color `♭3`/`♭5`
      and diminished/half-diminished chords color `♭5`.
- [x] Starter library packs (`triads`, `caged`, `cowboy`, `hiddenUpper`, `noteSets`) seed valid
      YAML files when selected in `planSongsCreate`.
- [x] `describeAppCore` conformance suite passes over fixture folders.
- [x] `npm run check` passes cleanly across the workspace.
