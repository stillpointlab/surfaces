---
created: 2026-11-22T14:45:00-07:00
tags: [apps, common, hosts, polish]
---

# One look for the apps' buttons and fields

The app elements and `<checkin-review>` render in light DOM and take their buttons' and form
fields' looks from eight classes their host must style: `.button`, `.button-primary`,
`.button-secondary`, `.form-field`, `.form-label`, `.form-input` (with `aria-invalid="true"`),
`.form-help` and `.form-message`. The elements' own stylesheets only place them.

Each host writes those rules again:

- **Context Manager** has them in its own styles (`src/client/styles/_forms.scss` for the
  fields); the classes are its names.
- **The local host** wrote its own in `packages/hosts/local/src/client/page.scss`.
- **The harness** has three sets of stand-ins: `packages/apps/inventory/dev/host.css`,
  `packages/apps/tasks/dev/shell.css` and `packages/components/checkin-review/dev/host.css`,
  about 240 lines together.

A third host would write them a fourth time, with nothing to check them against: the classes
are listed in READMEs, and no test fails when a host leaves one out.

From stage 5's follow-ups (phase 2's read for phase 3). Jamie, 2026-11-22: a seed.

## What a task would decide

How much of a host's look the apps own. The two ends (the claude agent's framing, not Jamie's):

- **A shared partial in `common`'s styles**, beside the tokens: one set of rules for the eight
  classes, which the local host and the harness use and Context Manager may or may not. Every
  host looks the same with no work. A host with its own buttons (Context Manager) either gets
  two definitions of `.button` on one page or does not use the partial, and then it is not
  shared.
- **The apps keep borrowing, and the contract says what is borrowed.** The list of classes
  moves from READMEs to one place a host can check itself against (a conformance check that
  each class has a rule, or a harness page that shows every borrowed class). Hosts keep their
  own look; the cost of a new host stays.

Between them: the partial as a default the local host and the harness take, with the classes
still a host's to restyle, which removes the three stand-ins without touching Context Manager.

## Read with

- [A dark scheme pass](dark-scheme-pass.md): the same rules need a dark form, once per host
  today.
- [How the icons are made](how-the-icons-are-made.md) and
  [the host's words in an app](the-hosts-words-in-an-app.md): the other places where an app
  takes something from its host.
- [Check-in review length limits](checkin-review-length-limits.md), which holds the pass over
  the review's display: the review is the heaviest user of these classes.

**Looked into on 2026-12-20**, the investigation
[what each host writes today](../../stage8/phase7/spikes/one-look-for-the-apps-buttons-and-fields.md):
the apps borrow ten things, not eight (`.sr-only`, and `.error` beside a `.form-message`); the
harness's three stand-ins compute the same to the pixel, and two leave `.sr-only` out; the hosts
agree on shape and differ in size, in what a plain `.button` is, and in how an invalid field is
marked. It recommends one home for the list, a check that a host has a rule for each, and one
stand-in for the harness, and puts the seed's own question to Jamie with a recommendation.
Nothing is built.

## Jamie's rulings (2026-12-21)

On the four questions of the spike
[one look for the apps' buttons and fields](../../stage8/phase7/spikes/one-look-for-the-apps-buttons-and-fields.md):

1. **The local host takes its rules from one shared file, and that file takes the local host's
   sizes and states.** "yes, agree the harness is secondary and the local host should be the
   primary". The harness changes; the local host looks as it does.
2. **An invalid field is marked in the functional red.** "I want to stay a bit close to CM here
   where we use colors from Birren's functional set: safety green / high-vis yellow / alert
   orange / fire red (see CM client styles _base.scss)". So the mark is `--spl-error-color`, not
   a colour written into the rule, and the local host's and the harness's functional tokens move
   toward Context Manager's set. Its values today, light and then dark:

   | Token                 | Context Manager     | The local host      |
   | --------------------- | ------------------- | ------------------- |
   | `--spl-error-color`   | `#b02a26` `#ff7a6b` | `#b42318` `#ff7b72` |
   | `--spl-success-color` | `#2f7d57` `#74d6a4` | `#166534` `#56d364` |
   | `--spl-warning-color` | `#7a5d00` `#f2cc60` | `#5f4400` `#e3b341` |
   | `--spl-alert-color`   | `#d9662b` `#f0883e` | not set `#f0883e`   |

3. **A `.form-message` is neutral until it also has `.error`.** "neutral".
4. **Context Manager keeps its own look by overriding.** "CM should be overriding surfaces
   styles to match its own, as long as we use --spl- variables and keep consistent with the
   functional set when possible". So the shared file is written in `--spl-` tokens throughout,
   with no colour or size a host cannot reach through a token.

The three tasks that change nothing a person sees are a seed of their own, to do first:
[the borrowed classes, listed and checked](../tweaks/the-borrowed-classes-listed-and-checked.md).

Not checked by the spike: Firefox and Safari, and Context Manager's real page, where whether an
invalid field has any mark today is worth a look.
