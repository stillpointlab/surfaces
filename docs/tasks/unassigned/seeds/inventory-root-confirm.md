---
title: 'Inventory at a repository root: a warned confirmation, not a refusal'
tags: [apps, quick-win]
created: 2026-08-14T22:45:57-07:00
---

Moved here from Context Manager's pool on 2026-12-30, in its stage 10 pool triage (question 13).
Jamie, asked whether it is surfaces' or Context Manager's: "yes, feels like a surfaces issue, please
move". There it was a small card from the stage 3 follow-up log (2026-08-08). Context Manager's
stage 10 calls a card like this a tweak; this pool has no such kind yet, so it is a seed here.

## What exists

- Creating an inventory at a repository's root is refused: `planInventoryCreate` answers
  `INVENTORY_FOLDER_REQUIRED`, "Choose a folder — a root-level inventory would prevent any other
  inventory in this repository" (`packages/apps/inventory/src/create.ts`).
- Tasks asks first and then allows it: `planTasksCreate` answers `ROOT_CONFIRM_REQUIRED` until the
  call carries `confirmRoot` (`packages/apps/tasks/src/create.ts`).
- Context Manager's ADR-0028 (manifest mounts, decision 3) is the rule tasks follows, and it
  supersedes the inventory's refusal.

## The change

The inventory's create takes `confirmRoot` as tasks' does: a root with no consent answers
`ROOT_CONFIRM_REQUIRED`, and with it the inventory is created. A host shows the warning and asks.

## The other side

Context Manager's create dialog (`src/client/pages/project/createAppModal.ts`) already handles
`ROOT_CONFIRM_REQUIRED` for tasks. It follows for the inventory when its surfaces pin moves past
this change; Context Manager's stage 10 plans one move of the pin, in its formats and apps phase.
