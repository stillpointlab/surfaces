---
column: done
created: 2026-12-30T15:16:00-07:00
tags: [library, ui, repertoire]
---

# Spike: `<spl-songs-create>` dialog & optional starter-library checkboxes mockup

_First task of Stage 1 Phase 3, preceding
[repertoire-library-ui-and-local-host](../specs/repertoire-library-ui-and-local-host.md)._

## Question

What should the `<spl-songs-create>` form look like when creating a new `songs` space in Local
Runner and Context Manager — specifically, how should the optional starter-library checkboxes
(**Basic Triads**, **CAGED Shapes**, **Cowboy Chords**, **Hidden Dim7 / Upper Structures**,
**3–8 Note Scales & Arpeggios**) and folder/manifest defaults be laid out so the dialog stays crisp,
informative, and consistent with `<spl-inventory-create>` and `<spl-tasks-create>`?

## Findings

Standalone interactive HTML mockup built beside this spike:
[create-dialog-mockup.html](./create-dialog-mockup.html) (uses exact `--spl-*` tokens from
`packages/hosts/local/src/client/theme.css` and host modal/form chrome from `modal.scss` +
`page.scss`, with Light/Dark toggle, Host/App boundary overlay, live validation, and live
`planSongsCreate` payload preview).

Proposed layout inside the host's `<modal-dialog>` (`Create a song repertoire`):

1. **Host-owned Folder field** (`CreateDialog`, unchanged contract): defaults to `repertoire` (from
   `songsMeta.create.defaultFolder`), refuses empty root folder (no `rootConsent`, matching
   `planSongsCreate`'s `SONGS_FOLDER_REQUIRED`).
2. **Two-column top row inside `<spl-songs-create>`:**
   - **Title (optional):** text input (`maxlength="160"`, placeholder `Jazz Guitar Repertoire`).
   - **Lead-sheet PDF folder:** monospace relative path input defaulting to `pdfs`, validated by
     `checkSongsCreate` (`isSafeRelativePath`).
3. **Starter library checklist** (`role="group"`), with quick `Select all · Start empty` action
   links in the header and two subtle section dividers matching the two library YAML files (all 5
   packs checked by default):
   - **Chord Voicings (`library/chords.yaml`):**
     - `triads` — **Basic Triads** (`12 voicings`, checked by default)
     - `caged` — **CAGED Shapes** (`10 voicings`, checked by default)
     - `cowboy` — **Cowboy Chords** (`13 voicings`, checked by default)
     - `hiddenUpper` — **Hidden Dim7 / Upper Structures** (`5 voicings`, checked by default)
   - **Scales, Arpeggios & Cells (`library/note-sets.yaml`):**
     - `noteSets` — **3–8 Note Scales & Arpeggios** (`23 note sets`, checked by default)
4. **Live seed summary line** directly beneath the checklist showing exact voicing/note-set counts
   and files created (`songs.yaml`, `library/chords.yaml`, `library/note-sets.yaml`,
   `library/licks.yaml`, `log/sessions.jsonl`).
5. **Error line** (`#create-songs-error`, `role="alert"`) matching `<spl-inventory-create>` and
   `<spl-tasks-create>`, highlighting the offending field (`title` or `pdfDir`) with
   `aria-invalid="true"` and focusing it on failure.

## Recommendation

Signed off by Jamie with all 5 starter packs checked by default (`triads`, `caged`, `cowboy`,
`hiddenUpper`, `noteSets` — seeding 40 chord voicings and 23 note sets unless unchecked or cleared
with `Start empty`). Implemented in `<spl-songs-create>` and `DEFAULT_SONGS_STARTER_PACKS`.

## References

- Brief: [Stage 1 — `@stillpointlab/songs-app`](../../phase1/briefs/songs-app-stage-1.md)
- Existing create forms: `packages/apps/inventory/src/element/create.ts`,
  `packages/apps/tasks/src/element/create.ts`
- Shared create validation & defaults: `packages/apps/songs/src/createRules.ts`,
  `packages/apps/songs/src/seeds.ts`
