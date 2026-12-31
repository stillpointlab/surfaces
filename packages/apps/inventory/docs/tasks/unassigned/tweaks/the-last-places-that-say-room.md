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

Its pin of 2026-12-20
([context-manager#1417](https://github.com/stillpointlab/context-manager/pull/1417), released
2026-12-21) took everything on
[the spec](../../../../../../../docs/tasks/stage8/phase8/specs/the-inventory-says-zone-in-its-url-and-its-folder.md)'s
list: the two exported names and four codes, the zone's download at `/export/zone/<slug>.csv`
with its schema and its "Inventory zone" words, the walks' baseline and paths, the fixtures, and
dated amendments to ADR-0022 and ADR-0038. It also renamed the two walk files, to
`02-zone-rendering-1C.walk.ts` and `07-add-zone-1J.walk.ts`.

What is left there (looked for at `ace81655`):

- `docs/tasks/stage3/phase7/specs/inventory_add_room.md`, a card of a closed stage, with the
  five places in `src` that cite it by name.
- ADR-0025 gives `rooms/` once, in a sentence about a design that was rejected, and the bodies of
  ADR-0022 and ADR-0038 keep their old words under the amendments. History; to leave.
- A key in the walks' state, `addRoomPrNumber`.
- Its pool's own seed, `inventory-zone-wording`, from 2026-11-09, lists the paths, codes and
  message that pin changed. It can close, or point here.

## Left on purpose

Version 1's export: the `room` column, its "Items and rooms excluded" and "room skipped" words,
and the `rooms/<slug>.csv` entries of its ZIP. Jamie: "the v1 export is fine."

## Not looked at

Stored data in Context Manager (a column, a kind or a key that says room), and its prompts and
MCP tool descriptions. The sweep was of `src`, `e2e` and `docs` by word.
