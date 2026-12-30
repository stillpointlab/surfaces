---
column: todo
created: 2026-12-30T15:19:00-07:00
tags: [cm-integration, host-contract, repertoire, practice, exercises, library]
---

# Spec: Context Manager adoption and Stage 1 validation for `@stillpointlab/songs-app`

_From the [Stage 1 brief](../../phase1/briefs/songs-app-stage-1.md), Phase 5. Implemented in
`stillpointlab/context-manager` after Phases 2–4 land in `stillpointlab/surfaces`._

## High-level goal

Adopt `@stillpointlab/songs-app` as the third manifest-mounted app in Context Manager alongside
`tasks` and `inventory`, wiring app creation (`<spl-songs-create>`), view/op routing, local
`pdfs/*.pdf` preview resolution, YouTube `frame-src` CSP, and Check-in/PR workflow on YAML and
JSONL files, followed by an end-to-end Stage 1 validation walk.

## Related context

- Brief: [Stage 1 — `@stillpointlab/songs-app`](../../phase1/briefs/songs-app-stage-1.md)
- Depends on: Phases 2–4 merged in `stillpointlab/surfaces`
- Precedents in `stillpointlab/context-manager`: `inventory` and `tasks` app registrations, generic
  app host (`AppModule` / `AppLifecycle`), `<checkin-review>`

## Technical requirement

1. **Pin bump & package registration:**
   - Bump `stillpointlab/surfaces` submodule / package pin in `context-manager` to include
     `@stillpointlab/songs-app`.
   - Register `songsModule`, `songsMeta`, `songsLifecycle`, and `<spl-songs-create>` in CM's app
     registry so creating a new `songs` space and auto-detecting existing `songs.yaml` folders work
     identically to `inventory` and `tasks`.
2. **PDF lead-sheet resolution:**
   - Wire CM's file/raw URL provider into `<spl-songs-app>` so `pdfs/*.pdf` inside the mounted
     `songs` folder renders via `@stillpointlab/pdf-format`'s `<pdf-preview>` at the song's saved
     page number.
3. **YouTube inline embed CSP:**
   - Allow `frame-src https://www.youtube-nocookie.com` on CM's `songs` app route (scoped per route
     if CM supports route-level CSP headers, or narrowed cleanly in CM's host CSP otherwise), paired
     with the single-click load-and-play facade (`?autoplay=1&rel=0`) so zero third-party frames load
     until Play is clicked and playback starts in a single click.
4. **Check-in & Git hygiene:**
   - Verify creating/editing songs, custom chords, scales/arpeggios, licks, capability updates, and
     appending to `log/sessions.jsonl` produce clean dirty state and PR diffs through CM Check-in.
5. **Stage 1 validation & closeout:**
   - Walk through creating a fresh `songs` space with starter packs, adding a song + PDF + YouTube
     reference, customizing a slot voicing, drilling a `vi–ii–V–I` across stacked fret-zone rows,
     logging a practice session, and checking changes in via PR.

## Acceptance / completion checklist

- [ ] New `songs` space can be created from CM UI with optional starter library checkboxes.
- [ ] Existing `songs.yaml` folders mount automatically in CM and render all 4 tabs (`Repertoire`,
      `Practice`, `Exercises`, `Library`).
- [ ] Multi-page `pdfs/*.pdf` preview opens to the saved page number in CM.
- [ ] Inline YouTube player loads cleanly on click under CM CSP without relaxing other directives.
- [ ] Check-in creates clean YAML and append-only JSONL diffs on a PR.
- [ ] Stage 1 validation walk passes and Phase 5 closes cleanly.
