---
column: done
pr: 322
created: 2026-12-20T02:11:00-07:00
tags: [apps, common, hosts, spike]
---

# One look for the apps' buttons and fields: what each host writes today

An investigation, from the seed
[one look for the apps' buttons and fields](../../../unassigned/seeds/one-look-for-the-apps-buttons-and-fields.md).
The seed asks how much of a host's look the apps own. Before that can be ruled, this finds out
what the apps borrow and what each host gives them. It changed no product code. The same
borrowed markup was put under each host's own rules in Chromium 159, light and dark, and the
styles the browser computed were compared.

## The short answer

- **The apps borrow ten things, not eight.** The seed's eight classes, and `.sr-only` (the
  inventory's hidden words), and `.error` on a `.form-message`. No README lists all ten.
- **The harness's three stand-ins are one file written three times.** They compute the same
  for every class, to the pixel, in both schemes. They differ only in what each leaves out.
- **Two of the three leave out `.sr-only`**, so words meant for a screen reader alone would show
  on the page. Neither of those two renders the class today.
- **The hosts agree on shape and disagree on size and state.** A field is 29 px tall in the
  local host, 34 in the harness and 48 in Context Manager. A plain `.button` is a quiet bordered
  button in two hosts and the filled accent button in Context Manager.
- **An invalid field is marked three ways**: a pale red border in the local host, a strong red
  one in the harness, and by nothing in Context Manager's styles as read.
- **Nothing fails when a host leaves a class out.** A check that would is small, and is the
  first thing worth building whichever way the seed is ruled.

## How it was done

- **What is borrowed:** each light-DOM package's templates read for class names
  (`packages/apps/inventory`, `packages/apps/tasks`, `packages/components/checkin-review`), and
  those with no prefix of the package's own kept.
- **What each host gives:** one page a host, holding the host's rules and tokens and the same
  markup: a plain, a primary, a secondary and a disabled button, a field with its label, input
  and help, an invalid input, a message, an error message and hidden words. Chromium's computed
  styles were read at rest, under the pointer and with keyboard focus, in light and in dark.
- **The hosts:** the local host (`theme.css` and its generated page rules); the harness with
  each of its three stand-ins; and Context Manager's `_base.scss`, `_button.scss` and
  `_forms.scss`, compiled on their own from a checkout at `2a83d223`.

Context Manager's column is those three files alone, outside its build: a rule elsewhere in its
styles would not show here. It was read and compiled into scratch. Nothing in it was changed.

## Findings

### 1. What the apps borrow

| Class                            | Inventory | Tasks | Check-in review |
| -------------------------------- | --------- | ----- | --------------- |
| `.button`                        | 13        | 18    | 2               |
| `.button-primary`                | 5         | 7     | 1               |
| `.button-secondary`              | 8         | 11    | 1               |
| `.form-field`                    | 6         | 11    | 2               |
| `.form-label`                    | 6         | 11    | 4               |
| `.form-input`                    | 31        | 19    | 3               |
| `.form-help`                     | 2         | 9     | 6               |
| `.form-message`                  | 1         | 2     | 1               |
| `.error`, beside `.form-message` | 1         | 2     |                 |
| `.sr-only`                       | 4         |       |                 |

The figures are places in the templates where the class is written. `.error` is on the error
line of the two create forms.

What the READMEs say: the check-in review's lists the seed's eight. The inventory's lists five
(`button`, `button-primary`, `button-secondary`, `form-input`, `sr-only`) and renders nine. The
tasks app's, the local host's and the root's list none.

### 2. Which host has a rule for which

| Class               | Context Manager | Local host | Harness, inventory | Harness, tasks | Harness, review |
| ------------------- | --------------- | ---------- | ------------------ | -------------- | --------------- |
| The seed's eight    | all             | all        | all                | all            | 7               |
| `.button-secondary` | yes             | yes        | yes                | yes            | **no**          |
| `.sr-only`          | yes             | yes        | yes                | **no**         | **no**          |
| `.error`            | yes             | no         | no                 | no             | no              |

- The review's stand-in has no `.button-secondary`, and the review renders one. It looks right
  because the stand-ins' plain `.button` and secondary button are the same.
- Without a rule, `.sr-only` words take 105 by 22 px on the page. With one, 1 by 1.
- `.error` has a rule in Context Manager alone, where a `.form-message` is neutral until it has
  it. The local host and the harness colour every `.form-message` as an error.

### 3. What a browser computes, light

| Element          | Property    | Context Manager | Local host | Harness (all three) |
| ---------------- | ----------- | --------------- | ---------- | ------------------- |
| Plain button     | background  | `#2f6b5b`       | `#ffffff`  | `#f5f5f5`           |
|                  | border      | none            | `#cccccc`  | `#cccccc`           |
|                  | font size   | 14.4 px         | 14 px      | 16 px               |
|                  | height      | 32 px           | 29 px      | 35 px               |
| Primary button   | background  | `#2f6b5b`       | `#2f6b5b`  | `#2f6b5b`           |
| Secondary button | background  | `#f3f1ea`       | `#f5f5f5`  | `#f5f5f5`           |
| Disabled button  | how         | other colours   | 50% faded  | 60% faded           |
| Field's input    | height      | 48 px           | 29 px      | 34 px               |
|                  | font size   | 16 px           | 14 px      | 16 px               |
| Invalid input    | border      | as a valid one  | `#f2a7a7`  | `#b42318`           |
| Label            | font size   | 16 px           | 14 px      | 14 px               |
| Help             | font size   | 14.4 px         | 13 px      | 13 px               |
| Message          | colour      | text            | `#b42318`  | `#b42318`           |
| Error message    | background  | `#f7e5e0`       | none       | none                |
| Keyboard focus   | on a button | the browser's   | 2 px blue  | the browser's       |
| Under a pointer  | secondary   | no change       | darker     | no change           |

- The primary button is the one thing every host draws the same.
- The field's layout is the same everywhere: a column, 4 px between its parts.
- In dark the pattern holds: the local host and the harness share their tokens' colours, and
  the sizes and states differ as in light.
- Context Manager's secondary button computed a light background in dark (`#f3f1ea` under text
  of `#eceae0`). That is from three files outside its build, and is not a finding about
  Context Manager until someone looks at its real page.

### 4. The three stand-ins as text

With each one's scope class taken out, the inventory's and the tasks app's rules for the borrowed
classes are the same lines. The inventory's has `.sr-only` besides; the tasks app's has its
menu. The review's is the same rules less `.button-secondary`.

## What this points to

Whichever end of the seed is chosen, three things hold.

1. **The list wants one home.** Ten names, with what each is for, in `common`'s README beside
   the tokens. Each package's README points there.
2. **A check that a host has them.** A helper in `common-format/testing` that takes a host's
   stylesheet text and fails for a borrowed class with no rule. It is what found the two gaps
   in table 2. The local host's tests and the harness's can call it. It does not judge a look.
3. **One stand-in for the harness, not three.** They are already the same rules. One file, with
   `.sr-only` and `.button-secondary` in it, removes about 150 lines and both gaps, and changes
   nothing a person sees.

These three touch `<checkin-review>`'s dev files and are near the local host's `page.scss`, both
named by stage 8's specs, so they wait for stage 8 or for its owner's word.

Then the seed's own question, for Jamie:

- **Does the local host take its rules from that one file?** It would make the shared partial
  the look of every host but Context Manager, and it would change the local host: fields 5 px
  taller, text 2 px larger, the focus ring and the hover gone unless they move into the partial.
  Recommended: yes, and the local host's are the ones to keep, since a person uses it and nobody
  uses the harness. The partial takes the local host's sizes and states, and the harness changes.
- **What marks an invalid field?** Three answers today. Recommended: the token the harness
  uses (`#b42318`), which the dark scheme audit can then check once.
- **Is a `.form-message` an error unless told otherwise, or neutral until `.error`?** The two
  create forms write `form-message error` for their error line, and the tasks app's board
  settings write a bare `form-message` for a status, which the local host and the harness draw
  in red. Recommended: Context Manager's way, neutral until `.error`, since it is the one the
  apps' markup already follows.
- **Context Manager** keeps its own. Its plain `.button` is its accent button, and a page with
  two sets of rules for `.button` is the cost the seed names. Whether its invalid field has a
  mark is worth a look on its real page, in its repository.

**Ruled 2026-12-21 (Jamie).** The local host is the primary and the shared file takes its sizes
and states; an invalid field is marked in the functional red, staying close to Context Manager's
functional set; a `.form-message` is neutral until `.error`; Context Manager overrides through
`--spl-` variables. His words are on the pool's seed,
[one look for the apps' buttons and fields](../../../unassigned/seeds/one-look-for-the-apps-buttons-and-fields.md),
and the three tasks above are
[the borrowed classes, listed and checked](../../../unassigned/tweaks/the-borrowed-classes-listed-and-checked.md).

## Not checked

- Firefox and Safari: the comparison ran in Chromium alone.
- Context Manager's real page, and any of its styles past the three files.
- The apps' real pages under each host: the markup was a sample of each class, not the apps'
  own.
- The classes a host styles that no app renders (`.button-danger` in the local host).
- Shadow-DOM components, which borrow nothing.

## References

- `packages/hosts/local/src/client/page.scss` and `theme.css`; `tooling/harness/harness.css`;
  `packages/apps/inventory/dev/host.css`, `packages/apps/tasks/dev/shell.css`,
  `packages/components/checkin-review/dev/host.css`.
- The dark scheme audit (pull request 305), which looks at the same rules in dark.
- The scripts and what they computed are not kept in the repository: `borrowed.mjs`,
  `compare.mjs` and `computed.json`, under `~/.cache/claude-scratch/one-look` on the machine
  this ran on.
