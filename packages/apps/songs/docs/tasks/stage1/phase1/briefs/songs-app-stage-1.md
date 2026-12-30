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
      arpeggio, scale), independent **`Chords: S | M | L`** (`S` ≈ ½ size of `M`) and **`Text: S | M
| L`** zoom, and pipe-aligned lyrics (`Off` / `Cues` / `Full`).
    - **Lead Sheet PDF:** Multi-page PDF selector (file + page `#`) backed by `@stillpointlab/pdf-format`.
    - **YouTube & Spotify References:** Performance & tutorial links with an inline YouTube player.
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

## Implementation plan

| Phase | Repo              | Focus                                                                                                                                                                                                                                                                                                                                                                        |
| ----- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `surfaces`        | Design spike + interactive mockup, per-app task board pilot, and this Stage 1 brief (this PR).                                                                                                                                                                                                                                                                               |
| 2     | `surfaces`        | **Core & Music Theory:** DOM-free TypeScript schemas (`songs.yaml`, `library/*.yaml`, `songs/*.yaml`, `log/sessions.jsonl`), chord/bar/repeat/lyric parser, transposition, triad & movable voicing solver, unified note-set projector, cross-song transition engine, and `AppLifecycle` / `AppCore` / `AppModule` conformance tests.                                         |
| 3     | `surfaces`        | **Repertoire & Library UI + Local Host:** `<spl-songs-app>` shell & 2-tier nav, Repertoire matrix, Song Page (vertical chord staff, S/M/L chord & text zoom, repeat endings, Slot Picker, collapsible + Full Pane sections, `<pdf-preview>` PDF+page picker, YouTube/Spotify refs), Library views, `+ Song`/`+ Chord`/`+ Scale/Arp`/`+ Lick` modals, and Local Runner mount. |
| 4     | `surfaces`        | **Exercises & Practice UI + Validation:** Transitions finder, editable variable-length Switch Drills (stacked fret-zone rows, Shift → Switch, 4-mode display with exact `1·3·5` color logic), Licks Bank, standalone Practice Session Helper + unified `sessions.jsonl` log, element/browser tests, and Local Runner feel check.                                             |
| 5     | `context-manager` | **CM Integration:** Bump `surfaces` pin in `context-manager`, register `songsModule` / create flow, wire local/repo `pdfs/*.pdf` resolution for `<pdf-preview>`, verify Check-in / PR flow on YAML + JSONL files, and complete Stage 1 validation walk.                                                                                                                      |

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

## Open questions

Decisions to settle before writing the Phase 2–4 specs:

1. **Chord voicing storage & movability:** When authoring a new chord in `+ Chord`, should movable
   shapes store offsets relative to the lowest fretted note (or root string/fret) so the same entry
   projects cleanly across all 12 keys and all fret zones, with an explicit `movable: false` mode
   for open-string voicings?
2. **Song capability definitions:** Should the 4 capability groups (`Immersion`, `Comping`, `Melody`,
   `Switch`) and their checklist items be configurable in `songs.yaml` (like columns/kinds in
   `tasks.yaml`), or fixed in Stage 1 with schema room to customize later?
3. **YouTube inline embed under host CSP:** In Context Manager and Local Runner, embedding
   `https://www.youtube-nocookie.com/embed/<id>` requires `frame-src` CSP allowance on the host.
   Should Phase 3/5 explicitly allow `youtube-nocookie.com` in host CSP (with a clean fallback link
   card if offline or blocked), or keep YouTube as a click-to-load embed facade?
4. **PDF storage location:** Will multi-page Real Book PDFs live inside the mounted app folder
   (`pdfs/*.pdf`, possibly gitignored when large) or as sibling/library goods elsewhere in a Context
   Manager project?
5. **Default starter library seeding:** When creating a new `songs` space (like `inventory`'s seed
   files), should it seed `library/chords.yaml` and `library/note-sets.yaml` with the standard
   triad/Ted Greene/hidden-dim voicings and 3–8 note scales/arpeggios so a fresh space is useful on
   day one?
6. **Per-app task boards in `tooling/check-tasks.ts`:** Should `check-tasks.ts` automatically
   discover and validate every `packages/{apps,formats}/*/docs/tasks` board alongside root
   `docs/tasks`? (This PR includes that auto-discovery so the new board is checked in CI immediately.)
