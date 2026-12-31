---
column: in-progress
created: 2026-12-30T15:17:00-07:00
tags: [repertoire, library, ui, host-contract, code]
---

# Spec: Repertoire & Library UI elements, Song Page, Create dialog, and Local Host integration

_From the [Stage 1 brief](../../phase1/briefs/songs-app-stage-1.md), Phase 3. Depends on
[Phase 2 core](../../phase2/specs/songs-core-and-music-theory.md) and the
[Create dialog mockup spike](../spikes/create-dialog-starter-library-mockup.md)._

## High-level goal

Build the `<spl-songs-app>` shell, `<spl-songs-create>` element, SVG vertical fretboard & rhythm
staff renderer, **Repertoire** (spreadsheet + full Song Page), **Library** (Chords, Scales/Arps,
Licks + creation modals), and mount `@stillpointlab/songs-app` in `packages/hosts/local` and
`tooling/harness`.

## Related context

- Brief: [Stage 1 — `@stillpointlab/songs-app`](../../phase1/briefs/songs-app-stage-1.md)
- Visual mockup: [songs-app-mockup.html](../../phase1/spikes/songs-app-mockup.html)
- Create dialog spike:
  [create-dialog-starter-library-mockup](../spikes/create-dialog-starter-library-mockup.md)
- Reusable packages: `@stillpointlab/common-format/html`, `@stillpointlab/modal-dialog-component`,
  `@stillpointlab/spl-icon-component`, `@stillpointlab/pdf-format` (`<pdf-preview>`)

## Technical requirement

### 1. Shell, two-row tiered header & `--spl-*` token hygiene

- Implement `./element`, `./create-element`, and `./shell` (`<spl-songs-app>`) using `html` /
  `render` from `@stillpointlab/common-format/html` (no raw `innerHTML`) and zero hardcoded colors
  in `.scss` (all colors via `common/src/styles/tokens`).
- **Top bar:** App icon + title on left; dashed `+ Song`, `+ Chord`, `+ Scale / Arp`, `+ Lick`
  buttons on right.
- **Two-row tiered header panel:**
  - Row 1: `Repertoire` (1st) | `Practice` (2nd) | `Exercises` (3rd) | `Library` (4th).
  - Row 2: Active section's sub-links on left; search / summary readout on right.
  - (`Practice` and `Exercises` tabs render placeholder links/containers until Phase 4 fills them.)

### 2. Repertoire spreadsheet & Song Page

- **Spreadsheet view (default landing):** Unified sheet-matrix table with sortable `Song`, `Artist`,
  `Key`, `BPM / Rhythm`, and a single compact `Capabilities` column containing tightly spaced `9px`
  stepped circles (white w/ dark outline for `0%`, stepping red → yellow → lime → green; driven from
  `songs.yaml`'s configured capability groups).
- **Song Page (replaces table on row click, with `✕ Close`):**
  - **Collapsible panels (`▾` / `▸`):** Chord Chart & Lyrics, Lead Sheet PDF, YouTube & Spotify
    References, Attached ASCII Tabs, and Capabilities.
  - **Full-Pane takeover (`⤢ Full Pane` + `✕ Close Full Pane`):** Available on **Chord Chart &
    Lyrics**, **Lead Sheet PDF**, and **YouTube & Spotify References** — hides top chrome and other
    panels so the active panel covers the entire app pane.
  - **Chord Chart & Lyrics:**
    - Vertical guitar chord boxes (strings `E A D G B e` left-to-right, **bold** fret numbers,
      dashed hollow dots for Ted Greene optional melody notes) over 5-line rhythm staves.
    - Supports 2-bar holds (`%`), 2-chords-per-bar, slash chords, repeat barlines (`|:`/`:|`), and
      `1.`/`2.` volta brackets from `form` + `repeats`.
    - Controls: Arrangement selector, Variation selector (Pass 1/2/3), My Key live transpose, Fret
      Zone, `Lyrics: Off | Cues | Full` (client-side truncation for `Cues`), independent
      **`Chords: S | M | L`** (`S` ≈ ½ size of `M`) and **`Text: S | M | L`**, plus inline bar
      chart text editing.
    - Clicking any chord box opens the **Slot Picker** `<modal-dialog>` to assign a movable voicing,
      arpeggio, or scale to that slot (persisted via `update-song-slot`).
  - **Lead Sheet PDF:** File selector over `pdfs/*.pdf` + page `#` stepper (`−`/`+`/input) driving
    `<pdf-preview>` directly to the saved page.
  - **YouTube & Spotify References:** Add/list `Performance` and `Tutorial` links. Spotify links
    open externally; YouTube links render a **single-click load-and-play facade** that mounts
    `https://www.youtube-nocookie.com/embed/<id>?autoplay=1&rel=0` (with
    `allow="autoplay; encrypted-media; picture-in-picture"`) directly on click so playback starts in
    one click without a second click inside the player (plus an external fallback link).

### 3. Library browser & creation modals

- **Library → Chords:** Filter by Root (`C`..`B`), Quality, Category tag, Fret Zone, Search, and
  Display mode (`None` | `Note` | `Interval` | `Chord Tones 1·3·5`).
- **Library → Scales / Arps:** Filter by Root, Kind (`All`/`Scale`/`Arpeggio`/`Cell`), **Note
  Count (`All`, `3`, `4`, `5`, `6`, `7`, `8`)**, Display mode, and Color Basis (`Major 1·3·5`,
  `Minor 1·♭3·5`, `Dim 1·♭3·♭5`).
- **Library → Licks:** Filter by Tag, Key, and Search.
- **Creation `<modal-dialog>`s:**
  - `+ Song` (metadata, PDF file + page, bar chart, optional lyrics)
  - `+ Chord` (interactive click-to-place vertical fretboard with `Root` / `Chord Tone` / `Ghost`
    brush, `movable` toggle, quality, category)
  - `+ Scale / Arp` (12-interval chip picker + root offset)
  - `+ Lick` (progression, key, zone, tags, ASCII tab editor)

### 4. Local Host & Harness registration + CSP

- Register `songsModule` / `songsMeta` in `packages/hosts/local` and add fixture folders in
  `packages/apps/songs/dev/fixtures.ts` for `tooling/harness`.
- Update `packages/hosts/local/src/server/page.ts` (`PAGE_POLICY`) and
  `packages/hosts/local/src/client/index.html` `<meta>` CSP to allow
  `frame-src https://www.youtube-nocookie.com` (narrowed to that single origin, keeping `page.test.ts`
  equality assertion green).

## Acceptance / completion checklist

- [x] `<spl-songs-create>` matches the Phase 3 Create-dialog spike mockup and seeds chosen packs.
- [x] Repertoire spreadsheet, Song Page, collapsible + Full-Pane controls, independent Chords/Text
      zoom, PDF page selector, click-to-load YouTube embed, Library filters, and all 4 `+` modals
      persist via `requestOp` in Local Runner.
- [x] `tooling/check-tokens.ts`, ESLint `common-format/html` rules, and unit/jsdom tests pass.
- [x] `npm run check` passes cleanly.
