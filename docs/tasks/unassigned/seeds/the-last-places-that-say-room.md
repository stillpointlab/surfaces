---
created: 2026-12-20T15:48:40-07:00
tags: [apps, polish, docs]
---

# The last places that say room

Jamie, 2026-12-20, after the inventory took "zone" in its URL, its folder and its codes
([#338](https://github.com/stillpointlab/surfaces/pull/338)): "please make sure we capture those
remaining items in a seed… The v1 export is fine but we can change the example path and the file
names." He had asked the build for a report of anywhere "room" was left where "zone" belongs.
This is what the report found and that pull request did not change.

## In this repository

- **`<checkin-review>`'s example path.** Its README shows `rooms/garage.yaml`, and its
  `dev/fixtures.ts` has `workshop/rooms/garage.yaml` and `workshop/rooms/attic.yaml`. Three
  lines, and the path means nothing to the component. Not changed in #338 because stage 8's specs
  name the component and that work was another agent's. To change to `zones/`.
- **Comments that give a Context Manager file by its name:** "spec inventory_add_room" in
  `packages/apps/inventory/src/zoneSeed.ts`, `src/element/inventory.scss` and
  `src/detection.test.ts`, and "inventory/roomWriter.test.ts" in
  `packages/common/src/yaml.test.ts`. The first follows the spec file below when it is renamed, or
  loses the name and says what the spec was. The second names a file Context Manager no longer has
  (looked for at `dde0a282`), so it is history and can say so.

## In Context Manager

What its next pin of surfaces takes with it is on
[the spec](../../stage8/phase8/specs/the-inventory-says-zone-in-its-url-and-its-folder.md): the
two exported names and four codes, the zone's download at `/export/room/<slug>.csv` with its
schema and its "Inventory room" words, the walks' baseline and paths, the fixtures, and ADR-0022,
ADR-0025 and ADR-0038. Anything on that list the pin leaves is this seed's.

The file names, which are this seed's whether or not the pin renames them:

- `e2e/inventory-walks/02-room-rendering-1C.walk.ts` and `07-add-room-1J.walk.ts`;
- `docs/tasks/stage3/phase7/specs/inventory_add_room.md`, a card of a closed stage, with the
  five places in `src` that cite it by name.

## Left on purpose

Version 1's export: the `room` column, its "Items and rooms excluded" and "room skipped" words,
and the `rooms/<slug>.csv` entries of its ZIP. Jamie: "the v1 export is fine."

## Not looked at

Stored data in Context Manager (a column, a kind or a key that says room), and its prompts and
MCP tool descriptions. The sweep was of `src`, `e2e` and `docs` by word.
