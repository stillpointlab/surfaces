---
column: in-progress
created: 2026-12-30T12:26:00-07:00
tags: [repertoire, practice, exercises, library, music-theory, ui, data-model, major-feature]
---

> A brief captures the _why_ and the desired outcome before any task breakdown exists. Keep it short
> — one page. Specs derived from it live in the sibling `specs/` folder, built from
> `spec.template.md`. The `column:` frontmatter above drives this file's card on the task board.

# Brief: Stage 1 — `@stillpointlab/songs-app` (Jazz Guitar Repertoire, Exercises & Practice)

## High-level goal

Build `@stillpointlab/songs-app` as the third Stillpoint Lab `surfaces` app: a plain-text,
Git-backed jazz guitar repertoire brain, chordal fretboard exercise generator, library browser, and
practice tracker that mounts over a folder of YAML and JSONL files and runs identically in the local
`surfaces` runner and Context Manager.

## Background

- Learning 60+ jazz standards requires tracking non-linear capabilities per song (listening, form,
  comping, melody across neck positions, chord-switch fluidity) while anchoring brute-force
  arpeggio/triad/scale practice to the _actual_ chord changes and transposed singing keys in one's
  repertoire.
- Existing tools either focus on backing-track audio (fighting an external drum machine) or treat
  theory exercises divorced from concrete tunes and preferred neck positions.
- Phase 1 explored the UI and YAML/JSONL data model through seven mockup iterations, settling on a
  four-tab workflow styled to match `@stillpointlab/tasks-app`:
  - Design spike: [`songs-app-design-and-data-model.md`](../spikes/songs-app-design-and-data-model.md)
  - Interactive mockup: [`songs-app-mockup.html`](../spikes/songs-app-mockup.html)
- This package also pilots per-app task boards (`packages/apps/songs/docs/tasks/`) so app stages and
  phases advance independently from other apps and the shared `surfaces` scaffold.

## Desired outcome

- **Four top-level tabs in a clean two-row tiered header (`Repertoire` | `Practice` | `Exercises` |
  `Library`):**
  - **Repertoire:** Compact sortable sheet-matrix table (`Song`, `Artist`, `Key`, `BPM / Rhythm`,
    and one tight 4-dot `Capabilities` column with stepped white/red/yellow/lime/green circles).
    Clicking a song replaces the table with a Song Page (`✕ Close`) featuring collapsible sections
    and **`⤢ Full Pane`** takeover for:
    - **Chord Chart & Lyrics:** Vertical chord boxes (bold fret numbers, repeat `|:`/`:|` barlines
      and `1.`/`2.` endings, 2-bar holds, 2-chords-per-bar, slash chords), Arrangements & Variations
      (Pass 1/2/3), clickable Slot Picker (movable voicing, Ted Greene optional melody ghost notes,
      arpeggio, scale), independent **`Chords: S | M | L`** (`S` ≈ ½ size of `M`) and
      **`Text: S | M | L`** zoom, and pipe-aligned lyrics (`Off` / `Cues` / `Full`).
    - **Lead Sheet PDF:** Multi-page PDF selector (file + page `#`) backed by
      `@stillpointlab/pdf-format`.
    - **YouTube & Spotify References:** Performance & tutorial links with a click-to-load inline
      YouTube player (`https://www.youtube-nocookie.com/embed/<id>`).
    - **Attached ASCII Tabs** (anchored to bar ranges) and **Capabilities** below.
  - **Practice:** Standalone Session Helper (pick a Repertoire song, Transition/Switch Drill, and
    Lick; jump straight into any of them; log duration per block) above a unified, filterable
    practice history (`log/sessions.jsonl`).
  - **Exercises:**
    - **Transitions:** Pareto high-frequency chord gravity and cross-song transition finder
      (live transposition, optional Pass 2/3 variations, 3-level dominant matching, 2/3/4-chord
      span) that pre-fills Switch Drills.
    - **Switch Drills:** Editable variable-length sequence builder (`+ Add`, remove, `±1 st`
      transpose, templates, dynamic `"Appears in:"` songs), **Stay in Zone** stacked fret-zone rows
      (`1–4`, `4–7`, `7–10`, `9–12` each showing the full sequence on one line), **`Shift → Switch`**
      routine, independent Voicing/Arpeggio/Scale layers, 4-mode display (`None` / `Note` /
      `Interval` / `Chord Tones` highlighting only the chord's functioning `1`, `3`, `5`), and
      matching turnaround licks.
    - **Licks Bank:** Filterable turnaround/cadence ASCII tab bank.
  - **Library:** Direct dump and filterable browser of `library/chords.yaml` (root, quality,
    category, zone, display), `library/note-sets.yaml` (kind, root, 3–8 note count, color
    highlighting), and `library/licks.yaml` (tag, key, search), plus top-bar creation modals for
    **`+ Song`**, **`+ Chord`** (click-to-place vertical grid with Root/Tone/Ghost brush),
    **`+ Scale / Arp`** (12-interval chip picker), and **`+ Lick`**.

## Implementation plan (settled 2026-12-30)

| Phase | Repo              | Focus                                                                                                                                      | Cards                                                                                                                                                                   |
| ----- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `surfaces`        | Design spike + interactive mockup, per-app task board pilot, this brief, and Phase 2–5 specs (PR #369).                                    | [spike](../spikes/songs-app-design-and-data-model.md)                                                                                                                   |
| 2     | `surfaces`        | **Core & Music Theory:** DOM-free schemas, configurable capabilities, starter library seeds, chord/repeat/lyric parser, theory & app core. | [songs-core-and-music-theory](../../phase2/specs/songs-core-and-music-theory.md)                                                                                        |
| 3     | `surfaces`        | **Create Dialog Spike + Repertoire & Library UI + Local Host:** `<spl-songs-create>` mockup spike, `<spl-songs-app>`, Song Page, Library.  | [create-dialog-spike](../../phase3/spikes/create-dialog-starter-library-mockup.md), [repertoire-library-ui](../../phase3/specs/repertoire-library-ui-and-local-host.md) |
| 4     | `surfaces`        | **Exercises & Practice UI + Validation:** Transitions, stacked-row Switch Drills, Licks Bank, Practice tab, browser tests & feel check.    | [exercises-practice-ui](../../phase4/specs/exercises-practice-ui-and-validation.md)                                                                                     |
| 5     | `context-manager` | **CM Integration:** Pin bump, register `songsModule` & create flow, YouTube CSP, local `pdfs/*.pdf` resolution, and Stage 1 validation.    | [cm-songs-adoption](../../phase5/specs/cm-songs-adoption-and-validation.md)                                                                                             |

## Constraints

- **Follow `surfaces` app conventions:** DOM-free core (`.`), light-DOM elements (`./element`,
  `./shell`) built strictly with `common-format/html` (`render` / `html`, no raw `innerHTML`),
  zero hardcoded colors in `.scss` (`tooling/check-tokens.ts` enforced via `--spl-*` tokens), and
  conformance suites (`describeAppCore`, `describeAppElementContract`).
- **Portable, Git-friendly plain text:** All structural paths in `songs.yaml` and `songs/*.yaml`
  stay relative to the manifest folder (no leading `/` or `..`). Edits preserve readability and clean
  diffs; `log/sessions.jsonl` is strictly append-only.
- **Zero audio / metronome scope in Stage 1:** External drum machine and looper remain the timing
  source.
- **No external runtime dependencies for rendering:** Fretboard diagrams and rhythm staves render as
  pure inline SVG.

## Decided (2026-12-30)

1. **Movable chord anchors & non-movable fingerings:** Movable voicings store fret offsets relative
   to the **lowest fretted note** (sliding cleanly down to fret 1, never below the nut). Voicings
   that rely on open strings or unmovable stretches set `movable: false` with an explicit `key_root`
   and absolute fret numbers.
2. **Configurable capabilities in `songs.yaml`:** The 4 capability groups (`Immersion`, `Comping`,
   `Melody`, `Switch`) and their checklist/counter items are declared in `songs.yaml` (mirroring
   configurable `columns` and `kinds` in `tasks.yaml`), seeded with sensible jazz-guitar defaults.
3. **YouTube inline embed CSP (`frame-src https://www.youtube-nocookie.com`):** In Local Runner
   (`packages/hosts/local`), `PAGE_POLICY` and `src/client/index.html` serve one SPA shell across
   all apps, so adding `frame-src https://www.youtube-nocookie.com` applies host-wide narrowed
   strictly to that origin. In Context Manager (Phase 5), scope `frame-src` to the `songs` route if
   per-route headers are supported (or global otherwise). In both hosts, render a **single-click
   load-and-play facade** (clicking the poster mounts the `youtube-nocookie.com/embed/<id>?autoplay=1&rel=0`
   iframe with `allow="autoplay; encrypted-media; picture-in-picture"` so video loads and plays in
   one click, with a fallback external link). Per-app CSP / broader embed origins are seeded for
   later ([per-app-csp-and-embed-policy](../../../unassigned/seeds/per-app-csp-and-embed-policy.md)).
4. **PDF storage alongside the app folder (`pdfs/*.pdf`):** Stage 1 stores local lead-sheet PDFs
   under `pdfs/` inside the mounted app folder (referenced by `{ file, page }`). Referencing shared
   PDFs from Context Manager Libraries is captured as a future backlog seed
   ([cm-library-pdfs](../../../unassigned/seeds/cm-library-pdfs.md)).
5. **Optional starter library packs in the Create dialog:** Creating a new `songs` space exposes
   checkboxes in `<spl-songs-create>` to optionally seed starter packs (**Basic Triads**, **CAGED
   Shapes**, **Cowboy Chords**, **Hidden Dim7 / Upper Structures**, **3–8 Note Scales & Arpeggios**).
   Phase 3 begins with a quick UI mockup spike for that Create dialog
   ([create-dialog-starter-library-mockup](../../phase3/spikes/create-dialog-starter-library-mockup.md)).
6. **Per-package task board validation:** `tooling/check-tasks.ts` auto-discovers and validates
   root `docs/tasks` plus every `packages/{apps,formats}/*/docs/tasks` board as apps and formats
   migrate onto dedicated boards.
