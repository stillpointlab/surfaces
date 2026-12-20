---
column: in-progress
pr: 338
created: 2026-12-20T03:02:00-07:00
tags: [apps, host-contract, inventory]
---

# Spec: the inventory says zone in its URL and its folder

_Stage 8, phase 8: one of the five backlog specs Jamie chose on 2026-12-20 to build before the
stage closes. From the seed
[inventory says zone in its URLs and its folders](../seeds/inventory-says-zone-in-urls-and-folders.md).
Built in [#338](https://github.com/stillpointlab/surfaces/pull/338). It was written on 2026-12-20 for the URL alone and asked three things. Jamie answered
them the same day, and this is the spec rewritten to his answers. The rewrite asked two more, and
he answered those too: nothing here waits on him._

## Jamie's answers (2026-12-20)

The inventory is behind a feature flag in production and Jamie alone has it on. No one else has
an inventory or a link to one. So:

1. **The folder too.** A repository keeps its zones in `zones/`. The repositories that hold an
   inventory are found and moved by hand.
2. **Context Manager's page URL moves at its next pin, and no redirect is needed.**
3. **The old path is not kept.**

## High-level goal

A zone's page is at `#/app/house/inventory.yaml/zone/cellar`, and its file is
`house/zones/cellar.yaml`. Nothing reads the old names: `…/room/cellar` is not found, and a
`rooms/` folder beside a manifest is an ordinary folder.

## Related context

- The path is in one place: `packages/apps/inventory/src/pages.ts`, `/room/:roomSlug`.
  `shell/links.ts` reads it from there, and both hosts take a page's path from the module.
- The folder is in one place: `INVENTORY_ROOMS_DIR` in `detection.ts`, with `roomsDir` on
  `InventoryDetection`. Detection reads the folder before it reads the manifest, so it is the
  same for a version 1 and a version 2 inventory. `create.ts` writes a new inventory's folder
  from it, `ops.ts` a new zone's file, and the overview's two empty states name
  `rooms/<zone>.yaml` in words.
- 21 files of the app's source name the folder or a path under it, 14 of them tests and
  fixtures. So do the app's two examples (`dev/examples/house`, `dev/examples/workshop`), its
  README, and tests in `common` and the local host that use an inventory's paths as their
  example.
- Context Manager, read on 2026-12-20 at `dde0a282` and not changed: its server and page take
  the folder from the module (four source files name it, two of them fixtures). Its inventory
  walks write their own baseline (`e2e/inventory-walks/baseline.ts`) and twelve walk files name
  `rooms/`. ADR-0022 describes the file format, folder included.
- **Where there is an inventory today.** A code search of the `stillpointlab` organisation and of
  Jamie's own account on 2026-12-20, for a file named `inventory.yaml`, found four: the two
  walk fixtures in `stillpointlab/scratch` (`inventory/` and `inventory-v1/`) and this
  repository's two examples. A search sees default branches alone, so an inventory on a branch,
  or in a repository the search has not indexed, would not show: Jamie, say if there is one.

## Technical requirement

### The URL

- `inventoryPages` has `/zone/:zoneSlug` in place of `/room/:roomSlug`, with the slug's rule as
  it is. The old path is not a page: it answers as any unknown path does.
- `zoneHref` writes the new path. Nothing else in the app builds a zone's link.
- The README's mentions, the contract's two comments that use `/room/kitchen` as their example
  (`packages/common/src/app.ts`) and the tests that name the path move with it.

### The folder

- `INVENTORY_ZONES_DIR = 'zones'` replaces `INVENTORY_ROOMS_DIR`, and `zonesDir` replaces
  `roomsDir`. Both are exported names, so Context Manager's pin changes the two where it uses
  them.
- **Detection reads `zones/*.yaml` and nothing else.** There is no second name and no rule for a
  repository with both folders, as there was none when the tasks app's paths changed
  ([#260](https://github.com/stillpointlab/surfaces/pull/260)). An inventory whose files are
  still under `rooms/` shows no zones and says "No zones yet".
- A new inventory is made with `zones/`, and a new zone's file is written there.
- The overview's empty states name `zones/<zone>.yaml`.
- The app's two examples move their folders, and every test and fixture its path.
- A version 1 inventory keeps its zones in `zones/` too. What stays as it is for version 1 is its
  export: the `room` column and the `rooms/<slug>.csv` entries of its ZIP, which are a format
  other tools may read and not a folder in a repository.
- The README's paragraph that says which names keep the old word is rewritten: after this, the
  version 1 export is all that does.

### The move, in order

1. This pull request in surfaces.
2. Context Manager's pin: the two names, its fixtures, its walks' baseline and the twelve walk
   files, and ADR-0022's description of the folder. The inventory walks are run on it.
3. Context Manager is released.
4. The two fixtures in `stillpointlab/scratch` are moved (`git mv`, one commit), and the
   repository is refreshed in production. Between 3 and 4 an inventory there shows no zones.
   Nothing is lost: the files are where they were.

## Jamie's answers to the two questions this rewrite asked (2026-12-20)

1. **The module's four error codes that say room** (`INVENTORY_ROOM_EXISTS`,
   `INVENTORY_ROOM_NAME_DUPLICATE`, `INVENTORY_ROOM_NAME_INVALID`, `INVENTORY_ROOM_READ_ONLY`)
   **become `INVENTORY_ZONE_…` in this pull request.** Context Manager is the one reader (five
   places) and changes them at the pin.
2. **Context Manager's own URLs that say room** (the zone's download at
   `/export/room/<slug>.csv`, and its API's paths and bodies) **move in the pin's pull request.**
   After it, nothing a person or a caller sees says room but the version 1 export.

He also asked for a report of anywhere else "room" is left where "zone" belongs. The build makes
it, and the pull request carries it.

## Non-goals

- Reading `rooms/`, in detection or in a one-time move the app makes. The move is by hand.
- A redirect from the old page path.
- The version 1 export's `room` column and its ZIP's `rooms/` entries.
- `<checkin-review>`'s own fixtures and README, which use `rooms/kitchen.yaml` as an example
  path and which stage 8's specs name. A path in a fixture means nothing to that component.

## Acceptance / completion checklist

- [x] `pages.test.ts`: the new path shows the zone; the old one is no page; a slug the rule
      refuses is not found.
- [x] Detection finds zones under `zones/` and none under `rooms/`; a new inventory and a new
      zone are written under `zones/`.
- [x] No source file of the app names `rooms` but the version 1 export's.
- [x] The shared app-contract suite (`common/testing/app.ts`) passes for the inventory.
- [x] The local host, in Chromium and Firefox, on the moved example: the overview lists its
      zones, a zone's link goes to `…/zone/<slug>`, an added zone's file lands in `zones/`, and
      the old address typed by hand is not found.
- [ ] Not checked here, and said on the pull request: Context Manager, until it pins. Safari:
      Jamie's.

## As built (2026-12-20, [#338](https://github.com/stillpointlab/surfaces/pull/338))

- As specified, in 42 files, most of them tests and fixtures whose paths moved.
- **The old page path answers as an unknown path**, which in the local host reads "The app has no
  page at this address." The address in the bar stays as typed.
- **The version 1 export's warnings** name a zone's file by its path, so they now read
  `Attic (zones/attic.yaml): room skipped`: the path is the folder's, the word is the export's.
- **Context Manager's API has no paths or bodies that say room** any more: its one op route
  replaced them. What is left there is the zone's download URL, its not-found words, the walks
  and three ADRs, all for the pin's pull request.
- **Where "room" is left**, at Jamie's asking, is listed on the pull request. In this repository:
  the version 1 export, on purpose; `<checkin-review>`'s README and fixtures, which use
  `rooms/garage.yaml` as an example path and were not touched because stage 8's specs name the
  component; and the names of two Context Manager files in four comments.
- Walked in the built local host, Chromium and Firefox, light and dark. Safari not tried.
