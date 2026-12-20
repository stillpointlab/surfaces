---
column: done
pr: 79
completed: 2026-11-11
created: 2026-11-10T12:47:26-07:00
tags: [apps, code]
---

# Typed inventory element ops

The inventory elements' ops carry an item and its changes as `Record<string, unknown>`; the harness
casts them to the core's `AddInventoryItemInput` and `UpdateInventoryItemInput`. Typing them means
the element's form code builds those inputs. A natural part of a stand-alone inventory host. From
the stage 2 follow-ups (inventory-rules, 2026-11-09).

## Built

In stage 3 phase 2, by the [app module](../specs/app-module.md)'s pull request
([#79](https://github.com/stillpointlab/surfaces/pull/79), merged 2026-11-11). The element's
`add-item` and `update-item` ops carry the core's own `AddInventoryItemInput` and
`UpdateInventoryItemInput` (`packages/apps/inventory/src/elementOps.ts`, and
`src/element/types.ts`), and nothing casts them.

The seed stayed in the pool until 2026-12-20, when it came up as one of stage 8's small backlog
tasks and was found built. It is filed here, in the phase that built it.
