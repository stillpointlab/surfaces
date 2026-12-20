---
column: todo
created: 2026-12-20T03:02:00-07:00
tags: [apps, host-contract, inventory]
---

# Spec: a zone's page says zone in its URL

_One of stage 8's small backlog tasks, on the list Jamie agreed on 2026-12-19, where it waits on
his answer: the URL only, or the folder too. From the seed
[inventory says zone in its URLs and its folders](../../../unassigned/seeds/inventory-says-zone-in-urls-and-folders.md).
Not built. It asks Jamie three things, each with the answer it recommends._

## High-level goal

A zone's page is at `#/app/house/inventory.yaml/zone/cellar`. A link someone kept to
`…/room/cellar` still opens it.

## Related context

- The path is in one place: `packages/apps/inventory/src/pages.ts`, `/room/:roomSlug`.
  `shell/links.ts` reads it from there, and both hosts take a page's path from the module.
- The app contract already has what the old link needs. A page may answer
  `{ redirect, permanent }` (`AppPageResolution` in `packages/common/src/app.ts`). The local host
  passes it to the page (`app-host.ts`), and Context Manager's route answers 301 or 302 with it
  (`appView.routes.ts`, read on 2026-12-20 at `2a83d223` and not changed). The tasks app
  redirects two old paths this way today.
- Context Manager has URLs of its own that say room and are not the module's: the zone's
  download at `/export/room/<slug>.csv`, which its routes file calls "a URL people may have
  saved", and its API's paths, bodies and error codes.
- The folder a repository keeps its zones in is `rooms/` (`INVENTORY_ROOMS_DIR`, 23 lines in the
  app's source name it or the path).

## Technical requirement

- `inventoryPages` gains `/zone/:zoneSlug`, which shows the zone, with the slug's rule as it
  is.
- `/room/:roomSlug` stays as a page that answers a permanent redirect to the zone's page under
  the same base, for a slug the rule takes, and not found for one it refuses. A redirect is
  joined as the tasks app joins its own (`pages.ts` there says how a base with a query is
  kept).
- `zoneHref` writes the new path. Nothing else in the app builds a zone's link.
- The README's two mentions, the contract's two comments that use `/room/kitchen` as their
  example, and the tests that name the path move with it. A test holds the old path's redirect.
- No file moves. No op changes. The export's `room` column stays.

## Questions for Jamie

1. **The URL only, or the folder too?** Recommended: **the URL only.** It is one path and one
   redirect. The folder is a change to every repository that holds an inventory and to the file
   format ADR-0022 describes: detection reading both names, a rule for a repository with both,
   and a move in each. That is its own task, and the seed keeps it.
2. **This moves Context Manager's page URL at its next pin. Is that wanted?** Recommended:
   **yes.** It takes the path from the module, and it already follows the redirect, so an old
   link answers 301 and opens. Nothing in Context Manager changes for it. Its own
   `/export/room/` download and its API stay as they are until someone asks. Gemini is moving
   the pin now, so this would ride a later one.
3. **Is the old path kept for good?** Recommended: **yes.** It costs one page entry, and the
   seed says "redirecting for good".

## Non-goals

- The `rooms/` folder, and a new inventory made with `zones/`.
- Context Manager's download URL, API paths, bodies and error codes.
- The v1 export's `room` column.

## Acceptance / completion checklist

- [ ] `pages.test.ts`: the new path shows the zone; the old one redirects, permanently, to it,
      with the base's query kept; a slug the rule refuses is not found under either.
- [ ] The local host, in Chromium and Firefox: a zone's link in the overview goes to
      `…/zone/<slug>`; the old address typed by hand lands on the new one, and Back does not
      loop.
- [ ] The shared app-contract suite (`common/testing/app.ts`) passes for the inventory.
- [ ] Not checked here, and said on the pull request: Context Manager, until it pins. Safari:
      Jamie's.
