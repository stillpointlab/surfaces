# @stillpointlab/spl-icon-component

The `<spl-icon>` element: one glyph from a fixed set, drawn as a mask over `currentColor`, so it
takes its colour from its surroundings. It is a button unless it is told it is a picture
(`decorative`).

```ts
import '@stillpointlab/spl-icon-component';
```

```html
<!-- a button of its own -->
<spl-icon icon-name="gear" aria-label="Settings" data-size="small" data-padding="none"></spl-icon>

<!-- a picture inside a real button, which carries the name -->
<button type="button" aria-label="Undo">
  <spl-icon icon-name="undo" data-size="small" data-padding="none" decorative></spl-icon>
</button>
```

## Attributes

| Attribute      | Values                             | Default  |
| -------------- | ---------------------------------- | -------- |
| `icon-name`    | one of the icons below             |          |
| `aria-label`   | the accessible name, as a button   |          |
| `decorative`   | present: a picture, not a button   | absent   |
| `data-size`    | `small` (16px), `large` (32px)     | 24px     |
| `data-padding` | `none`, `small`, `medium`, `large` | `medium` |

## Icons

`dots-vertical`, `back-arrow`, `edit-pencil`, `pin`, `pin-filled`, `expand`, `collapse`, `gear`, `profile`, `ai-model`, `plus-circle`, `trash`, `logout`, `more-horizontal`, `close`, `task`, `inventory`, `folder`, `document`, `copy`, `download`, `mail`, `bold`, `italic`, `strikethrough`, `code`, `code-block`, `quote`, `list-bulleted`, `list-numbered`, `link`, `table`, `chevron-down`, `arrow-up`, `arrow-down`, `arrow-left`, `arrow-right`, `undo`, `redo`, and `spinner`, a loading ring that turns (and stays still when the
reader prefers reduced motion).

An unknown name has no mask, so the element draws a filled square.

### Where the shapes come from

Some of the icons' paths were taken from, or drawn after, Google's
[Material Design icons](https://github.com/google/material-design-icons), which are under the
Apache License 2.0. Which ones was not recorded, and some were drawn for this project. The
package's [`NOTICE`](NOTICE) says so and [`LICENSE-APACHE-2.0`](LICENSE-APACHE-2.0) is a copy of
that licence; both are published with the package, and the built file carries a comment that
names them. The rest of the package is under the repository's MIT licence.

## Slots, events and tokens

None. It renders `role="button"` and `tabindex="0"`, and clicks reach the host as ordinary click
events.

## A picture, not a button

With `decorative` the element renders no role, no tab stop and no name. It is hidden from a
screen reader, and a click passes to what holds it (`pointer-events: none`). Use it for an icon
inside a `<button>` or an `<a>`, where that element is the tab stop and carries the name, and for
an icon beside the words that say the same thing.

Without it, an icon inside a button is a second tab stop, announced as a button with no name:
`aria-hidden="true"` on the element hides it from a screen reader and leaves the tab stop. The
attribute can be set and removed at any time.

The default stays a button, since Context Manager's call sites rely on it.

Its attributes reach the shadow DOM as attributes, never as markup, so a label can carry any text
(Context Manager's conversation indicator passes provider and model names an admin typed).
