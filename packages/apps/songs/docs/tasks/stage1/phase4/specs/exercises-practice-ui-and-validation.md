---
column: in-progress
created: 2026-12-30T15:18:00-07:00
tags: [exercises, practice, ui, code, polish]
---

# Spec: Exercises (Transitions, Stacked-Row Switch Drills, Licks Bank), standalone Practice tab & validation

_From the [Stage 1 brief](../../phase1/briefs/songs-app-stage-1.md), Phase 4. Depends on
[Phase 3 Repertoire & Library UI](../../phase3/specs/repertoire-library-ui-and-local-host.md)._

## High-level goal

Implement the **Exercises** tab (`Transitions`, editable stacked-row `Switch Drills`, `Licks Bank`)
and the standalone **Practice** tab (3-block Session Helper + unified `log/sessions.jsonl` log),
wire seamless song → exercise → practice handoffs, add element/browser conformance tests, and run a
Local Runner feel check prior to Context Manager adoption.

## Related context

- Brief: [Stage 1 — `@stillpointlab/songs-app`](../../phase1/briefs/songs-app-stage-1.md)
- Visual mockup: [songs-app-mockup.html](../../phase1/spikes/songs-app-mockup.html)
- Core transition & fretboard modules: `packages/apps/songs/src/theory/`

## Technical requirement

### 1. Exercises → Transitions

- Focus Songs selector with inline per-song `my_key` transposition (recomputing matches live).
- **High-Frequency Locations (Pareto gravity)** strip showing top concrete chords across selected
  songs.
- Controls: **Include Variations (Pass 2/3)** toggle, 3-level match (`Exact` / `Altered vs Nat` /
  `Family`), pace filter (`All` / `1 Bar+` / `2-Beat Quick`), and span (`2` / `3` / `4`).
- Clicking **`Pre-fill Switch Drills →`** hands the transition's chords, song-derived voicings,
  arpeggios, and scales into Switch Drills.

### 2. Exercises → Switch Drills

- **Editable variable-length sequence builder:** Renders the active sequence as editable/removable
  chord chips with `+ Add` chord input, `−1 st` / `+1 st` transposition, common templates
  (`vi–ii–V–I`, `Minor ii–V–i`, `Rhythm Turnaround`, `6-Chord Cycle`), and live `"Appears in:"`
  cross-song match badges.
- **Stay in Zone (Stacked Rows):** Displays checked fret-zone rows (`1–4`, `4–7`, `7–10`, `9–12`),
  rendering the entire sequence across one horizontal line per row so longer patterns like
  `vi–ii–V–I` can be looped zone-by-zone without touching the screen.
- **`Shift → Switch`:** Generates alternating shift-zone and switch-in-place steps.
- **Layers & Display mode:** Independent toggles for `Voicing`, `Arp`, and `Scale`, voicing group
  override (`Song Arrangement` or any library category/voicing), and 4-mode Display selector
  (`None` | `Note` | `Interval` | `Chord Tones 1·3·5` coloring **only** the chord's actual
  functioning 1, 3, and 5).
- **Matching Licks:** Automatically surfaces matching ASCII tabs from `library/licks.yaml` below
  the drill board, plus a quick **`Log in Practice →`** handoff.

### 3. Exercises → Licks Bank

- Filterable turnaround/cadence bank (`library/licks.yaml`) with one-click pre-fill of a lick's
  progression into Switch Drills.

### 4. Standalone Practice tab (`Practice`)

- **Practice Session Helper:** Three side-by-side blocks:
  1. **Repertoire Song** (song picker, focus selector, capability dots readout, duration in mins,
     `Open Chart →`, `Log Song`).
  2. **Transition / Switch Drill** (pre-filled from active Switch Drills sequence, external drum
     BPM, rhythm, fluency `sticky`/`connecting`/`fluid`, duration, `Open Drill →`, `Log Drill`).
  3. **Licks Bank** (lick picker, BPM, duration, `Open Bank →`, `Log Lick`).
  - Plus **`Log All Active Blocks ✓`** appending each block via `append-practice-log`.
- **Previous Practice Sessions table:** Filterable by `All Logs` / `Repertoire` / `Drills` / `Licks`
  with total minutes readout in the Tier-2 header and a `Preview JSONL` toggle.

### 5. Testing & Local Runner feel check

- Run `describeAppElementContract` over `<spl-songs-app>` and `<spl-songs-create>`.
- Add Playwright browser tests (`vitest.browser.config.ts`) covering SVG fretboard rendering,
  Full-Pane takeover, stacked fret-zone rows, and PDF page stepping.
- Complete a Local Runner feel check with sample jazz repertoire files before Phase 5 CM adoption.

## Acceptance / completion checklist

- [x] Transitions, Switch Drills (editable variable-length sequence + stacked fret-zone rows +
      exact `1·3·5` color logic), Licks Bank, and Practice tab work end-to-end in Local Runner.
- [x] Practice logs append cleanly to `log/sessions.jsonl` with zero rewrites of prior lines.
- [x] `describeAppElementContract`, unit tests, and browser tests pass.
- [x] `npm run check` and `npm run test:browser -- --project @stillpointlab/songs-app` pass.
