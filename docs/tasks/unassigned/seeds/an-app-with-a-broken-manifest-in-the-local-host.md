---
created: 2026-12-20T02:06:00-07:00
tags: [apps, host-contract, feature]
---

# An app with a broken manifest, in the local host

The inventory app's README ("Invalid manifests and version 1") says that with an invalid version
2 manifest the application "still shows Zones, structural id/title data, and Other data, with
validation paths and an **Open inventory.yaml in editor** action", read-only, and that version 1
keeps its own recovery. In the local host none of that can be reached: the host does not mount an
app whose manifest its lifecycle refuses. Found by the walk of the
[config-driven inventory fields plan](../../../../packages/apps/inventory/docs/tasks/unassigned/tests/config-driven-inventory-fields.test.md) on
2026-12-20, in Chromium and Firefox.

What the local host shows, for a misspelt key under a field, for `version: 99` and for a broken
version 1 manifest alike, at the overview's address and at a zone's:

> Inventory cannot open
> These are the problems with its files:
> fields.3: Unrecognized key: "visiblity"
> Show its files to fix them, then lock them again.

with a "Show files…" button. The repair works: the files shown, the manifest opened in its
editor, the typo fixed and saved, and the configured view is back with no zone file changed. That
is the host as written: its page's code says an instance discovery marks invalid shows its
errors and "Show files…" and no shell (`src/client/apps/app-pane.ts`), and its README lists
`HOST_APP_INVALID` for an app route of such an instance.

So the two READMEs disagree, and the plan was corrected to what this host does. What is Jamie's
to rule:

- **Should a broken manifest still mount the app, read-only?** The app has the view. A person
  would see their zones and items while they fix the manifest, in place of a pane of errors.
  Against it: the lifecycle's answer is what gives the host the app's scope and its lock, and an
  app mounted on a manifest it could not read has neither on firm ground.
- **Or the app's README says where its neutral view is reached**, and the local host stays as it
  is.

Seen in the same state, smaller:

- The path shown is `fields.3`, the field's place in the list, not its id (`condition`).
- The tree's row loses the inventory's label and reads "Inventory" while the manifest is broken.

Not looked at: what Context Manager does here, and the tasks app in the same state.
