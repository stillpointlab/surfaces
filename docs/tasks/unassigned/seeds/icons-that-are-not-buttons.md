---
created: 2026-11-10T12:47:26-07:00
tags: [polish, code]
---

# Icons that are not buttons

`<spl-icon>` always renders `role="button"` and `tabindex="0"`, so a decorative icon is a keyboard
stop announced as a button. Context Manager has about 36 call sites. An icon should be a button only when it is one: perhaps a `decorative` attribute, or
no role unless the host asks for it. A spec, since every call site needs a look. From the stage 2
follow-ups (shared components, 2026-11-07).

**Built in part on 2026-12-20**, the card
[an icon that is a picture](../../stage8/phase7/specs/an-icon-that-is-a-picture.md):
`<spl-icon>` takes a `decorative` attribute (no role, no tab stop, no name), the default stays a
button, and six of this repository's nine tags use it. What is left of this seed: the tasks
app's two tags and the check-in dialog's spinner, which were stage 8's to touch, and Context
Manager's call sites, each of which needs a look.
