---
created: 2026-12-20T02:06:00-07:00
tags: [apps, host-contract, feature]
---

# An edit from a stale app page overwrites a newer value

An inventory's edit carries nothing that says what the page had read, so a save from a page that
is behind the file is written over the newer value, and nothing is said. Found by the walk of
the [config-driven inventory fields plan](../../../../packages/apps/inventory/docs/tasks/unassigned/tests/config-driven-inventory-fields.test.md) on
2026-12-20, in Chromium and Firefox, against the local host at `5125d12`. The plan had expected a
refusal; nothing documented promises one, so the plan was corrected and this is the question.

What was tried, each the same in both browsers:

- An item's dialog open; another program changed that item's owner in the file; a different
  field saved from the open dialog → written. The file kept the other program's owner and
  gained the page's change. A merge, and a fair one.
- The same, but the open dialog, still showing the old owner, saved a new owner → written over
  the other program's value. "Saved — local until check-in."
- The page's event stream cut, so the page had truly not caught up and showed the old owner;
  a new owner saved → written over the other program's value, the same way.
- An item the other program had removed → refused, nothing written, "The item no longer exists
  in the file — reloading." This is the one case the READMEs promise.

Why: the request is `{ manifestPath, op: { type: 'update-item', path, id, changes } }`. A
revision comes back in the answer and is never sent.

What a spec would settle (the claude agent's list, not Jamie's):

- **Whether it matters.** The local host has one person and, sometimes, an agent or an editor
  writing beside them. The window is the watcher's delay, or a dialog left open.
- **What is compared.** The file's version, which refuses the fair merge above too; or the
  values of the fields the save changes, as they were when the dialog opened, which refuses only
  a true overwrite.
- **Where it lives.** In the op's shape, so every host gets it, or in each host. The local host's
  file routes already take a `base` and refuse a stale one.
- **The other app.** The tasks app's ops were not looked at.
