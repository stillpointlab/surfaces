---
column: done
pr: 228
completed: 2026-12-03
created: 2026-12-03T10:30:00-07:00
tags: [dev-tooling, code]
---

# Spec: the dependencies brought up to date

_Jamie, 2026-12-03, at stage 6's close: "now is probably a good time, before we start on a new
stage, to update npm outdated in surfaces. we can make that a part of phase 1 of the next phase
that we can start now". One PR. It follows two of his own the day before: the unused `glob`
override removed ([#224](https://github.com/stillpointlab/surfaces/pull/224)) and jsdom 31
([#225](https://github.com/stillpointlab/surfaces/pull/225))._

## High-level goal

`npm outdated` and `npm audit` have nothing to say at the repository's root, and everything still
passes.

## What was found, at `ddfb990`

- **Every direct dependency was behind within its own range.** `npm outdated` listed 24, each with
  "wanted" equal to "latest", so no `package.json` range had to change. The one exception is
  `@types/node`, whose latest is 26: it stays on 24, the Node line the repository runs on
  (`engines`).
- **`npm audit` named two:** `cross-spawn` (critical, a command injection on Windows) and
  `minimatch` (high, three advisories). Both are tools' dependencies, not shipped in a package.
- **`pdfjs-dist` is asked for exactly** (6.5.438) and that is its latest.

## What changed

- **`package-lock.json`:** `npm update`, then `npm audit fix`. 122 installed packages changed
  version, 9 were added and 14 removed. The direct ones:

  | Package                                             | From    | To      |
  | --------------------------------------------------- | ------- | ------- |
  | `@codemirror/commands`                              | 6.11.1  | 6.11.2  |
  | `@codemirror/merge`                                 | 6.12.3  | 6.13.0  |
  | `@codemirror/view`                                  | 6.43.15 | 6.44.2  |
  | `prosemirror-history`                               | 1.5.1   | 1.5.2   |
  | `prosemirror-inputrules`                            | 1.5.1   | 1.7.0   |
  | `prosemirror-markdown`                              | 1.13.9  | 1.14.0  |
  | `prosemirror-model`                                 | 1.25.12 | 1.25.13 |
  | `prosemirror-schema-list`                           | 1.6.0   | 1.6.1   |
  | `prosemirror-view`                                  | 1.42.9  | 1.44.0  |
  | `dompurify`                                         | 3.4.17  | 3.5.1   |
  | `@types/node`                                       | 24.19.2 | 24.19.4 |
  | `vite`                                              | 8.3.5   | 8.4.1   |
  | `vitest`, `@vitest/browser`, `…/browser-playwright` | 5.0.5   | 5.1.2   |
  | `playwright`                                        | 1.65.0  | 1.65.2  |
  | `sass`                                              | 1.107.1 | 1.108.2 |
  | `prettier`                                          | 3.9.10  | 3.10.2  |
  | `eslint`                                            | 10.14.0 | 10.16.0 |
  | `@typescript-eslint/eslint-plugin`, `…/parser`      | 8.72.1  | 8.74.0  |
  | `eslint-plugin-import-x`                            | 4.17.1  | 4.18.1  |
  | `eslint-config-prettier`                            | 10.1.8  | 10.1.9  |
  | `globals`                                           | 17.13.0 | 17.15.0 |

- **`package.json`, two entries removed, neither of which changes what is installed:**
  - the `minimatch` override. Every package that asks for it now asks for 11, and the lockfile
    resolves to the same versions with the override and without it (compared).
  - `unrs-resolver@1.12.2` under `allowScripts`. The lockfile already held 1.13.0, which has no
    install script, so the entry allowed nothing.
- **Nineteen files' imports reordered** by `eslint --fix`. `eslint-plugin-import-x` 4.18 orders
  type imports among themselves where 4.17 let them stand, and reported 20 errors under the
  repository's `import-x/order` rule. Each file holds the same lines as before, in another order
  (compared).

## What to know

- **Playwright's patch brings a new Chromium:** 159.0.8154.6 where 1.65.0 ran 158. Firefox stays
  at 159.0. CI caches the browser by Playwright's version, so its first run downloads it.
- **Prettier 3.10 reformats nothing** in the repository.
- **Not looked at:** what each package's own notes say changed. The check is that everything
  passes, below.

## Checked

- `npm outdated` lists `@types/node` alone; `npm audit` finds nothing.
- `npm ci` from the new lockfile, then `npm run check` (lint, format, typecheck, 4,314 tests, the
  build of every package): passes.
- `npm run test:browser`, every package's browser tests in the new Chromium: 32 pass.
- The automated release walk against this build, in Chromium and Firefox: 115 steps pass, 3 fail
  and 14 cannot be driven by a script, the same counts as the walk of 2026-11-28 before the
  update. The three are not from this change: step 1.1, whose script still expects no outside
  request where [#223](https://github.com/stillpointlab/surfaces/pull/223) allowed `https:`
  images, and step 13.7 in each browser, the scripted fast drag already carried on the validation
  card. The scripts follow the card as it was before #223, so its new steps were not walked.
