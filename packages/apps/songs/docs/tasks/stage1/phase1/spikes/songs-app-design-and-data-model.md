---
column: in-progress
created: 2026-12-30T12:25:00-07:00
tags: [repertoire, practice, exercises, library, music-theory, ui, data-model]
---

> Tech-spike working notes: capture the question, what you find, and where it points — enough that a
> brief can be distilled from it later. Keep it honest about uncertainty; link sources. The
> `column:` frontmatter above drives this file's card on the task board (absent for pooled spikes).

# Spike: `@stillpointlab/songs-app` UI workflow and text-first data model

## Question

How should a third Stillpoint Lab `surfaces` app (`@stillpointlab/songs-app`) model and present a
jazz guitar practice workflow spanning ~60+ standards, non-linear song capabilities, transposed
chord charts, chordal/triad fretboard shapes, scale/arpeggio note-sets, turnaround licks, shared
progression drills, and practice logging — while storing everything cleanly as plain-text Git files
and matching the density and visual language of `@stillpointlab/tasks-app`?

## Findings

### Interactive UI prototype validated across 7 iterations (2026-12-27 – 2026-12-30)

A self-contained interactive mockup sits beside this spike:
[`songs-app-mockup.html`](songs-app-mockup.html) (open directly in any browser; includes `--spl-*`
light/dark theming and exercises the full 4-tab workflow).

**Settled workflow and UI decisions:**

1. **Pure repertoire brain, exercise generator, and progress tracker (no built-in audio):**
   - Practice happens alongside an external drum machine and looper, so the UI stays silent,
     minimal, and glanceable without hands leaving the guitar.
2. **Two-row tiered navigation matching `@stillpointlab/tasks-app` visual density:**
   - **Top bar:** App title (`songs`) on the left; dashed creation buttons (`+ Song`, `+ Chord`,
     `+ Scale / Arp`, `+ Lick`) on the right.
   - **Tier 1 (Primary tabs):** **Repertoire** → **Practice** → **Exercises** → **Library**.
   - **Tier 2 (Sub-tier row directly below):** Sub-section tabs/filters on the left; search and
     compact status readouts on the right.
   - Crisp `3px`/`4px`/`5px` radii, `#2f6b5b` (`--spl-button-bg`) active fills, `12px` dense chrome,
     and unified sheet-matrix tables with `1px` column dividers.
3. **Repertoire spreadsheet first, replacing in place with a dedicated Song Page:**
   - Spreadsheet columns: `Song`, `Artist`, `Key`, `BPM / Rhythm`, and a single narrow
     `Capabilities` column holding four tightly spaced `9px` stepped circles (`Immersion`,
     `Comping`, `Melody`, `Switch`: white with black outline at `0%`, stepping red → yellow → lime →
     green).
   - Clicking a row replaces the spreadsheet with the Song Page and a **`✕ Close`** button.
   - **Song Page panels** are individually collapsible (`▾` / `▸`), and **Chord Chart & Lyrics**,
     **Lead Sheet PDF**, and **YouTube & Spotify References** each support a **`⤢ Full Pane`**
     takeover mode (with **`✕ Close Full Pane`**) that covers the app pane without full-screen mode.
   - **Vertical chord staff:** Vertical guitar chord boxes (rotated 90° clockwise: low `E` to high
     `e` left-to-right, frets top-to-bottom, **bold** fret numbers) rendered above a 5-line rhythm
     staff per bar, supporting 2-bar holds (`%`), 2-chords-per-bar, slash chords, repeat barlines
     (`|:` / `:|`), and 1st/2nd ending volta brackets (`1.` / `2.`) derived from `form`.
   - **Independent sizing controls:** `Chords: S | M | L` (`S` is ~½ the size of `M` for dense whole-
     chart scanning) and `Text: S | M | L` (independently scaling chord symbol and lyric text), plus
     `Lyrics: Off | Cues | Full` (client-side truncation for `Cues`).
   - **Per-song references:** Multi-page Lead Sheet PDF picker (file + page number, mounting
     `@stillpointlab/pdf-format`'s `<pdf-preview>` in `surfaces`), Spotify performance links, and
     YouTube performance/tutorial links with an inline YouTube player.
   - **Arrangements, Variations, and Slot Picker:** Songs support multiple named arrangements and
     Pass 1/2/3 variations (sparse bar overrides). Clicking any chord box opens a Slot Picker to
     override the movable voicing, optional Ted Greene melody ghost note, arpeggio, or scale for
     that slot.
4. **Chordal harmony first, with unified note-sets and exact `1·3·5` highlighting:**
   - Core fretboard vocabulary centers on 3-string close-voiced triads (12 triads across 4 string
     sets), Barry Harris / hidden diminished & upper-structure shapes, and Ted Greene–style optional
     melody ghost notes (hollow/dashed dots) rather than modal clutter.
   - Scales and arpeggios share one unified interval-array model (`library/note-sets.yaml`), letting
     the user author custom scales/arpeggios via a 12-interval chip picker.
   - **Display mode selector (`None` | `Note` | `Interval` | `Chord Tones`):** In `Chord Tones`,
     only the chord's actual functioning `1`, `3`, and `5` are highlighted in color (e.g., only
     major `3` and perfect `5` on major/dominant chords; `♭5` only on half-diminished/diminished;
     non-triad tones stay uncolored).
5. **Exercises (`Transitions` | `Switch Drills` | `Licks Bank`):**
   - **Transitions:** Surfaces Pareto high-frequency chord locations and shared 2/3/4-chord changes
     across selected focus songs (with live key transposition, 3-level dominant matching `Exact` /
     `Altered vs Nat` / `Family`, and an `Include Variations` toggle). Clicking a transition
     pre-fills Switch Drills.
   - **Switch Drills:** Features an **editable variable-length chord sequence builder** (`+ Add`,
     remove `×`, transpose `±1 st`, templates like `vi–ii–V–I`) with live cross-song matching.
     **Stay in Zone** renders all chords of the sequence on one horizontal line per fret zone,
     stacked vertically across rows (`Frets 1–4`, `4–7`, `7–10`, `9–12`); **`Shift → Switch`**
     generates diagonal move-then-switch routines; Voicing, Arpeggio, and Scale layers toggle
     independently; matching turnaround licks surface underneath.
6. **Standalone `Practice` tab and `Library` tab:**
   - **Practice:** Promotes practice logging to a top-level tab with a 3-block Session Helper
     (choose a Song, Transition/Switch Drill, and Lick; jump straight to any of them; log minutes
     individually or all at once) above a filterable unified log table (`log/sessions.jsonl`).
   - **Library:** Direct filterable browser over `library/chords.yaml` (by root, quality, category,
     fret zone, display mode), `library/note-sets.yaml` (by kind, root, 3–8 note count, color
     mode/basis), and `library/licks.yaml` (by tag, key, search).

### Proposed text-first disk layout (manifest-mounted `surfaces` app)

```text
<app-folder>/
├── songs.yaml               # App manifest (default settings, categories, PDF folder, capabilities)
├── library/
│   ├── chords.yaml          # Reusable movable & concrete voicings (with role: root|tone|optional)
│   ├── note-sets.yaml       # Unified scales, arpeggios & melodic cells (semitone interval arrays)
│   └── licks.yaml           # Turnaround & cadence ASCII tabs tagged by progression/key/zone
├── songs/
│   └── <slug>.yaml          # One YAML file per song: metadata, form/repeats, sections, variations,
│                            # arrangements (defaults + slot overrides), lyrics, tabs, refs, pdf, caps
├── log/
│   └── sessions.jsonl       # Append-only practice log (1 JSON object per line)
└── pdfs/                    # Optional local lead-sheet PDFs referenced by file + page number
```

## Recommendation

1. Distill these findings into the Stage 1 brief
   ([`songs-app-stage-1.md`](../briefs/songs-app-stage-1.md)) with a right-sized phased
   implementation plan (Phases 2–5, ending with Context Manager integration) and open questions to
   resolve before writing Phase 2 specs.
2. Pilot per-app task boards with `packages/apps/songs/docs/tasks/` and extend
   `tooling/check-tasks.ts` so CI validates per-package task boards alongside root `docs/tasks/`.

## References

- Interactive mockup: [`songs-app-mockup.html`](songs-app-mockup.html)
- Stage 1 brief: [`../briefs/songs-app-stage-1.md`](../briefs/songs-app-stage-1.md)
- Surfaces app conventions: [`../../../../../README.md`](../../../../../README.md)
- Tasks styling reference: `packages/apps/tasks/src/shell/shell.scss`,
  `packages/apps/tasks/src/element/board.scss`, `packages/common/src/styles/_tokens.scss`
- PDF preview format to reuse: `packages/formats/pdf/`
