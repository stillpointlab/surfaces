---
created: 2026-12-21T17:00:00-07:00
tags: [apps, common, code, quick-win]
---

# The borrowed classes, listed and checked

From the spike
[one look for the apps' buttons and fields](../../stage8/phase7/spikes/one-look-for-the-apps-buttons-and-fields.md).
Three small tasks that change nothing a person sees, and that hold whichever look the hosts
take. The look itself is the seed
[one look for the apps' buttons and fields](../seeds/one-look-for-the-apps-buttons-and-fields.md), which
Jamie ruled on 2026-12-21.

The inventory app, the tasks app and `<checkin-review>` draw in light DOM and take their buttons
and fields from ten classes their host must style: `.button`, `.button-primary`,
`.button-secondary`, `.form-field`, `.form-label`, `.form-input`, `.form-help`, `.form-message`,
`.error` beside `.form-message`, and `.sr-only`. No README lists all ten, and nothing fails when
a host leaves one out.

1. **The list has one home.** Ten names, with what each is for, in `common`'s README beside the
   tokens. Each package's README points there.
2. **A check that a host has them.** A helper in `common-format/testing` that takes a host's
   stylesheet text and fails for a borrowed class with no rule. The local host's tests and the
   harness's call it. It does not judge a look.
3. **One stand-in for the harness, not three.** `packages/apps/inventory/dev/host.css`,
   `packages/apps/tasks/dev/shell.css` and `packages/components/checkin-review/dev/host.css` are
   the same rules written three times; two leave out `.sr-only`. One file with all ten removes
   about 150 lines and both gaps.

These touch the tasks app's and `<checkin-review>`'s dev files, which were stage 8's while it was
open.
