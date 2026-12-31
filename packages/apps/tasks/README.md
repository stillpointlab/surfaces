# @stillpointlab/tasks-app

The tasks app's core: DOM-free, so a host runs it on its server and in its client alike. The root
entry (`.`) exports:

- the rules over a host's files: the projections and the draft helpers (see Rules below);
- reading: `parseTasksManifest`, `validateManifestAgainstTree`, `detectBoards`, `detectPool`,
  `parseFrontmatter`, `readColumn`, `parseCardProjection`, `parseOrderFile`, `buildTasksNav`;
- byte-preserving rewrites: `rewriteFrontmatter` for cards; `rewriteManifestCurrent`,
  `appendManifestListEntry`, `patchManifestEntryKey`, `removeManifestListEntry`,
  `patchManifestTopLevelScalar` and `appendManifestTag` for the manifest; `rewriteRelativeLinks`
  for a moved card's links;
- seeds: `tasksManifestSeedContent`; and the pool's `formatOrderFile` and `rewriteOrderFile`;
- the lifecycle: `tasksLifecycle`, the `AppLifecycle` a host mounts a tasks folder with (its scope,
  and the boards its tree shows);
- the module: `tasksModule`, the `AppModule` a host runs the app with (below), and what it carries
  beside the core: `tasksMeta` (name, icon, create copy), `tasksBounds` (the op, view and create
  schemas a host checks input with), `tasksPages` (the landing at `''`, `/stage/:stage`, the
  permanent `/stage/:stage/phase/:phase` redirect, and `/backlog`) and `tasksFromChanges` (the facts
  from a host's file changes);
- no exceptions for rules: the manifest patches answer `Result<{ content }>` from
  `@stillpointlab/common-format/app`, and a refusal carries a `code`, a `message` and, where there
  are some, zod `details`, which the host maps to its own errors.

Two more entries import nothing, for a client that needs them without the core (`.` builds the
manifest's zod schemas at module scope, which a bundler cannot drop):

- `./types`: the shared types and their constants (`BUILTIN_TASK_KINDS`, `taskKindById`,
  `UNASSIGNED_DIR`, `UNASSIGNED_COLUMN_ID`, `POOL_ORDER_FILE`);
- `./paths`: the naming and path rules (`slugifyTaskId`, `TASKS_SLUG_PATTERN`,
  `TASKS_ID_MAX_LENGTH`, `TASKS_DEFAULT_FOLDER`, `resolveTasksPath`, `toTasksRelativePath`,
  `tasksRelativePathProblem`).

A third, `./create`, is the create form's checks (`checkTasksCreate`, with the limits and default
columns and kinds the form shows). It imports only `./paths` and `./types`, and `planTasksCreate`
runs the same checks, so the form and the plan cannot drift.
`./meta` is `tasksMeta` alone; it imports only the default folder (`defaultFolder.ts`, which
`./paths` exports too), so a host page that lists the apps loads no zod and none of the naming
rules. `./element` is the board and the tab strip, `./create-element` the create form, and
`./shell` the page around the board and the strip (below).

It was moved as-is from Context Manager (source commit `30428c3c`), where the host side stays:
drafts, check-in, the pool and board services, routes and the task board. The rest of this README
is the file format, drawn from Context Manager's ADR-0014, ADR-0020, ADR-0021 and ADR-0027.

## Rules

A host hands the core a `TasksSnapshot`, the app contract's `AppSnapshot` with two additions:

- `manifestPath`: the `tasks.yaml` the instance is anchored at.
- `paths`: every path the host can see, its tree's files and the files it created that have no
  upstream yet.
- `files`: the contents it read, with its drafts already laid over: the manifest, the pool's order
  file, and the cards it has. `null` (or a missing path) is a file the host could not read.
- `projections` (optional): cards the host holds parsed (`CardProjection`, as
  `parseCardProjection` makes it) and did not read, by path. A path in `files` wins.
- `moves` (optional): pending moves, each card's current path and the old paths it moved from, the
  original (the anchor) first, then the paths it passed through. The anchor is hidden everywhere
  (every state, pool order, column counts, card lookup): a card is where it moved to. The paths
  it passed through are for finding links to fix; a card created at one since still shows.

**Projection.** `projectTasksBoard(snapshot, path, facts)` is one board,
`projectTasksStage(snapshot, stage, facts)` one stage's phases as rows (with `"Phase N"` row
labels), `projectTasksBacklog(snapshot, facts)` the global backlog pool view, and
`projectTasksNav(snapshot)` the tab strip's nav with the `current:` pointer and the done column.
Each is `null` when the manifest is missing or does not parse, and for a path that is no board or a
stage with no phases. A phase with no folders yet (the pointer's, or `stage1/phase1` of a bare
manifest) is an empty board. All four are built on `resolveTasks(snapshot)`, which a host reads to
refuse a broken manifest: `null` when it is gone, `TASKS_MANIFEST_INVALID` when it does not parse,
else the manifest, its warnings, the boards and the pool. The `projectResolved…` forms take that
resolution, and `projectResolvedCard(snapshot, tasks, path, facts)` is one card where it sits, for a
host answering with a single card; `projectCardEntry` projects one from its entry and location when
the host already knows them.

`facts` are what only the host knows, laid onto the states: per card by path, its `title`,
`tracked`, `changed`, `dirty`, `versionColumn`, `diverged`, `movedFrom`, `checkinPrUrl` and
`prState`; the order file's `changed`; and the `housekeeping` files that join a check-in. A card
with no facts is titled by its file name and has no local work. Ids are never facts: the core's
types carry none, and a host lays its own ids over the states. `columnOfContent(content, manifest)`
is the column a card's content renders in, for a host working out `versionColumn`.

Two more lists tell the ops what only the host knows: `created`, the cards created in the host
that have no upstream file yet, and `inFlight`, the cards whose check-in pull request is open.

**Ops.** Each op function takes the snapshot and the op in the shape the board asks for it, naming
cards by path, and answers the `changes` to write (contract `FileChange`s) or a refusal with the
codes and messages Context Manager's endpoints have always sent. Every refusal is decided before
any change.

- `moveTaskCard(snapshot, { path, column })` rewrites the column key (`null` drops it). A pool card
  has no column, and a rewrite that would break a valid frontmatter block is refused.
- `moveTaskCardFile(snapshot, { path, target, coMoving? })` moves the file to the pool or to a
  board's column: one `move` change, the column key rewritten and the file's relative links
  re-rooted (`coMoving` names files moving in the same batch, whose links between them stay). A
  card leaving the pool also answers the order file without it. It refuses an occupied
  destination, a created card whose first check-in is in flight, and undoing a move whose check-in
  is in flight. It answers the new `path` and `location`; the move's own bookkeeping (what to
  delete at check-in) is the host's.
- `reorderTaskPool(snapshot, { paths })` writes (or creates) the order file through
  `rewriteOrderFile`, which keeps its comments and blank lines (see Pool order).
- `setTaskCardTitle` and `setTaskCardTags` rewrite one key; tags must be in the registry.
- `createTaskCard(snapshot, { boardPath, title?, body?, kind, now })` names the card from its title
  (`my-new-card.md`) and creates it from its body, else its kind's template (a snapshot file), else a
  frontmatter stub, with the title and `now` seeded in: the core reads no clock. Without a title the
  body gives one: its own `title:`, or its first line of text (`titleFromBody`). It answers the new `path`. It refuses a name that is
  taken, and one a pending move has left while the old file is still there.
- `referencesTo(snapshot, path, from?)` lists the markdown files among the snapshot's contents that
  link to where a moved card used to be, and
  `fixTaskReferences(snapshot, { path, from?, referencingPaths })` points their links at its new path.
  `from` is the path the card's last move left. The elements send it, since a host may not know it: a
  move back leaves no pending move, and git reports only the first path and the last.

The manifest ops write `tasks.yaml`, byte-preserving: comments, key order and quoting survive.

- `addTasksTag(snapshot, { tag })` adds a tag to the registry and answers the registry after it; a
  tag already there, in any casing, changes nothing.
- `editTasksManifest(snapshot, { edit })` is one board-settings change (`set-label`, `add-column`,
  `update-column`, `remove-column`, `set-default-column`, `set-done-column`, `add-kind`,
  `update-kind`, `remove-kind`) and answers the `manifest` and `warnings` after it. Removing is
  refused while anything uses what goes: a column some card carries (a card the host neither read
  nor holds parsed counts as carrying it, so the host loads every board card for this one), the
  manifest's explicit default or done column, a kind with files under its folder, and the last
  column or kind. A shape the rewriter cannot patch safely, or a result that would not parse, is
  refused (`TASKS_MANIFEST_UNPATCHABLE`, or the rewriter's own code) rather than guessed.
- `createTasksStagePhase(snapshot, { kind, stage? })` points `current:` at the next phase of a
  stage, or the next stage's phase 1, after the last in the nav, and answers its `stage`, `phase`
  and `path`: a phase with no folders is already a board.
- `setTasksCurrent(snapshot, { stage, phase })` points `current:` at a phase the nav shows.
- `closeTasksStagePhase(snapshot, { kind, paths })` moves `current:` on from the pointer's phase
  (to the next phase after it, or the next stage's phase 1) and moves the named cards there, each
  keeping its column. The whole selection is checked first: a card must be on the closing phase,
  not done, and not need attention. A card already under the target is skipped, so a close can run
  again. The changes are the moves, then the manifest's write; it answers the `target`, how many
  `moved`, and whether the target was `created`.

**Creating tasks** is two steps, as for inventory: `planTasksCreate(input)` answers the manifest to
seed (or refuses the repository root without `confirmRoot`, and a seed the app would not accept),
and `placeTasksCreate(plan, { taken, reusable })` refuses a seed path, or a folder above it, that is
already a file.

**The contract.** `tasksCore` is the same functions as the app contract's `AppCore`: views
`board { path }`, `stage { stage }`, `pool` and `nav`, the ops above (`move`, `move-file`,
`reorder-pool`, `set-title`, `set-tags`, `create-card`, `fix-references`, `add-tag`,
`edit-manifest`, `create-stage-phase`, `set-current`, `close`), and `seed` (`planTasksCreate`). The
app-core test holds every op to the contract's round trip; fixing references runs over a snapshot
with a pending move, laid on through the op's `snapshot`.
`findTaskCard(tasks, path)` is a card's kind and where it sits, for a host that needs them.

**The module.** `tasksModule` is the app as a host runs it (`AppModule`): the twelve ops above are
the core's, and the host answers `resolve`, `scan-references` and `read-file` itself. Two more,
`refresh-stage` and `close-candidates` (`TASKS_SHELL_OPS`), are the shell's. Its replies are what
the board and the strip settle on: a card for a move or a new card, the pool of the view on screen
for a reorder, the stage and phase for a new one. `create-card` is stamped with the host's time.
Refusals keep the statuses Context Manager's
endpoints send. The op maps both elements ask with (`TaskBoardOps`, `TasksNavOps`) live in
`elementOps.ts`, DOM-free, and the element entry re-exports them.

Beside the core, the module carries what a host would otherwise keep a file for. `bounds` checks an
op (the core's twelve; a host bounds its own), a view and a create's columns and kinds, refusing
with `APP_OP_INVALID`, `APP_VIEW_INVALID` or `APP_CREATE_INVALID` and the schema's issues. `pages`
are the landing (the pointer's stage, else the highest, as a redirect; an old `?path=` link to a
phase redirects permanently to `/stage/:stage?phase=:phase`, and one to a board outside the
convention shows it), a stage (`/stage/:stage` with optional `?phase=<N>` parsed into
`extras.phaseFilter`), a permanent legacy redirect (`/stage/:stage/phase/:phase` →
`/stage/:stage?phase=:phase`), and `/backlog` (`{ type: 'pool' }`), each with the strip's state as
`extras.nav` and the manifest's folder as `extras.docsRoot`.
A page answers not found for a number that is not positive and when there is no nav to project,
and joins a redirect as text onto its base, so a fragment base works. `placeCreate` is
`placeTasksCreate`. `fromChanges` reads a host's file statuses as facts: a changed, new or moved
card is `changed`, a new one is in the snapshot's `created`, a moved one has `movedFrom` and a
pending move; the order file is `changed` the same way; the manifest and new `.gitkeep` files are
the housekeeping. A changed or moved card on a board whose change carries its text at the last
check-in (`base`) is `dirty` when its column differs from that text's, with that column as
`versionColumn`; a card in the pool never is, since the pool has no columns. What changes cannot
say (a divergence, pull requests) it leaves out. A host hands it the instance's changes only.

**Drafts.** When to rebase a diverged draft is the host's decision; the comparison is the core's.
`metadataOnlyCheck(draft, base)` says whether a draft changes only its base's frontmatter, or
answers the reconstruction the host formats its own way and compares with the draft.
`rebaseMetadata({ draft, base, latest, keys, mineWins, metadataOnly })` answers the `rebased`
content, or why not: `metadata` (a key both sides changed differently, or a change the patch
cannot carry) or `content` (the draft edits the body). `keys` is `trackedCardKeys(manifest)`;
`mineWins` is the explicit resolution, where my changes to those keys win and the rest are dropped.
`metadataDelta` is the key-wise comparison under both.

## Element

`@stillpointlab/tasks-app/element` registers `<spl-task-board>`: the Kanban board over one phase
folder, or (with `variant="stage"`) every phase of a stage as swimlanes, with the backlog pool beside
it; and `<spl-tasks-nav>`, the stage/phase tab strip (below). `./create-element` registers
`<spl-tasks-create>`, the create form (below). They import `./types`, `./paths`, `./create`, `common-format/app`, `common-format/elements`,
`common-format/html`, `common-format/pointer-drag` and `@stillpointlab/modal-dialog-component`, never
the core's root.

- **State in.** `setState(board)` or `setStageState(stage)`: a host's projection of the folder with
  its own overlay (which cards are linked, changed, checked in or drifted). The board settles
  (`whenReady()`, the `ready` attribute) once it has rendered one. `boardState` reads it back.
- **Attributes.** `variant` (`board` or `stage`, read when the board connects) and `storage-key`
  (where the pool's collapsed state is remembered).
- **Drops.** A card dragged to a column moves there; on the stage view, to a column of another
  phase, its file moves. A phase with no card is drawn as its header alone and takes a drop
  too: the card's file moves there in the column it is in, or the first column for a pool card
  or one in no column, as the card menu's move to another phase does.
- **Ops out**, each asked through `requestOp` and naming its card by repo path:

  | Op                | Fields                                   | Reply                    |
  | ----------------- | ---------------------------------------- | ------------------------ |
  | `move`            | `path`, `column`                         | `{ card }`               |
  | `move-file`       | `path`, `target` (`{ pool }` or a board) | `{ card }` at its path   |
  | `reorder-pool`    | `paths`                                  | `{ pool }`               |
  | `resolve`         | `path`, `mode`                           | `{ card }`               |
  | `scan-references` | `path`, `from`?                          | `{ references: paths }`  |
  | `fix-references`  | `path`, `from`?, `referencingPaths`      | `{ fixed }`              |
  | `read-file`       | `path`                                   | `{ content }`            |
  | `refresh-stage`   | `stage`                                  | `{ stage }`              |
  | `edit-manifest`   | `edit` (one manifest edit)               | `{ manifest, warnings }` |
  | `create-card`     | `boardPath`, `kind`, `title` or `body`   | `{ card }`               |
  | `set-title`       | `path`, `title` (or `null` to remove)    | `{}`                     |
  | `set-tags`        | `path`, `tags`                           | `{}`                     |
  | `add-tag`         | `tag`                                    | `{ tags }`, the registry |

  A move renders at once and settles on the reply, or rolls back on a failure (whose `message` the
  board shows). A host that keeps ids maps paths to them, and links a tracked card before answering.
  After a dialog's change the host hands the board a fresh state, as it would after any edit.

- **Dialogs.** The board, like the backlog, owns its `<modal-dialog>`s, made once and kept as its last child while it
  repaints, so a refresh behind an open dialog leaves its inputs and focus alone:
  - **settings** (the title, columns, kinds, the default and done columns, one `edit-manifest` per change, its
    refusals in a status line), opened by the host's own button through `openSettings()`, which
    answers `false` when there is no board state to edit;
  - **new task**, from one "+ New task" button for every creatable kind with no template (the
    backlog's button and a phase's ⋯ menu open it too): the kind as a row of radio buttons, an
    optional title, and the body in `<md-editor>` where the page has registered it, as `./shell`
    does, or a plain field where not (`create-card`). It stays open until the card exists and shows a
    refusal inside. Escape and × keep what was written for the next opening; Cancel clears it. With
    one such kind the button and the window carry its name and there is no choice;
  - **new card**, from a "+ New <kind>" button for each creatable kind with a template: a title
    (`create-card`);
  - **title** and **tags**, from a card's ⋯ menu on a phase board (`set-title`; `add-tag` at once
    and `set-tags` on Save).

  New card, title and tags close before their op and report a refusal as a notification.

- **A card's dot** (`.card-badge--dirty`, "Uncommitted change") is on every card a check-in
  would take: moved to another column, moved to another phase, edited or new. The bar's count
  and `checkin-request` use the same rule (`checkinRequest.ts`).
- **Requests**, plain bubbling events the host answers with its own UI: `open-card { path }`,
  `checkin-request` (the changed cards, the pool's order file by path, housekeeping files),
  `open-options-menu` (a card's ⋯ menu; answer with `options-menu-select` on the board) and
  `notification { message, type }`. `markCheckinInFlight(paths)` and `clearCheckinInFlight()` show a
  check-in in progress.
- **Styles** live in the board's light DOM and read the `--spl-*` tokens, including
  `--spl-pool-surface`, `--spl-alert-color`, `--spl-gold-color`, `--spl-primary-color` and the
  board's shadows.

### The tab strip

`<spl-tasks-nav>` renders the stages as tabs (the active one holding its phase select, with
"+ New phase"), "+ stage", a "Boards…" select for boards outside the stages, "Close…" while
`tasks.yaml` has a `current:` pointer, and on a phase page either the ★ current marker or "Set
current" (never on a phase the nav does not list). It is light DOM and is its own flex row; a host
places it.

- **State in.** `setState({ nav, current, currentPointer, currentPointerPath, doneColumn })`: the
  core's `buildTasksNav` result, the page's selection (`stage`, `phase`, `other`, `boardPath`), the
  pointer and its board path, and the done column. `navState` reads it back.
- **A card's preview.** An open card shows the start of its body (`preview` on the projected card), and
  a pinned, resized one its whole body, as Markdown in `<md-preview compact>`. The host must have put its
  sanitizing renderer in (`setPreviewRenderer`, `@stillpointlab/md-format/preview`) before the board
  draws. Without one the card shows the plain `excerpt`. A link to the web opens in a new tab; any other
  link, and any other picture, is shown as its text.
- **Links in.** `links: TasksNavLinks` gives `stage(n)`, `phase(n, m)`, `backlog()` and
  `board(path)`, and optionally `card(stage, path)`; without them stage names render as text.
- **Ops out:**

  | Op                   | Fields           | Reply                                              |
  | -------------------- | ---------------- | -------------------------------------------------- |
  | `create-stage-phase` | `kind`, `stage?` | `{ stage, phase }`                                 |
  | `set-current`        | `stage`, `phase` | `{}`                                               |
  | `close-candidates`   | `path`           | `{ cards: [{ path, title, column }], documents? }` |
  | `close`              | `kind`, `paths`  | `{ target: { stage, phase }, moved, created? }`    |

- **Requests:** `navigate { href }` (a phase or board chosen, or one just created or closed to;
  cancelable, so a host that goes there claims it with `preventDefault()`),
  `reload-request` (after Set current; `RELOAD_REQUEST_EVENT`), `notification`, and `open-options-menu` from "Close…",
  answered with `options-menu-select` (`close-phase` or `close-stage`) on the strip.
- **The close dialog** comes with it: a `<modal-dialog id="close-dialog">` listing the pointer
  phase's cards outside the done column, all checked, and asking `close` with the checked paths.
  Below them it reminds of what a close does not do: the changelog and the tag. Where the reply has
  `documents` (`[{ kind, cards: [{ path, title }] }]`) it links to the stage's `changelog`, `followup`
  and, for a stage's close, `reflection` cards, through the optional `links.card(stage, path)`.
  It is kept attached while the strip re-renders.

In the harness (`npm run dev`, "tasks"), every fixture runs on the core: the harness's memory host
holds a folder's files, answers the board's and the strip's ops through `tasksModule`, and
re-projects,
laying on the facts a host would (a card it changed is changed and linked, a moved column is dirty,
a moved card names its anchor). The fixtures cover every card state (a hand-built folder, with the
few facts no file shows), the stage view, an empty board, this repository's own `docs/tasks/`,
and each dialog open. The strip sits above the board in every fixture, and the "Nav:" fixtures
show a phase that is not current, a board outside the stages, no pointer, and the close dialog.

### The shell

`@stillpointlab/tasks-app/shell` registers `<spl-tasks-app>`, the tasks app's page: the app
contract's `AppShellElement`, from `common-format/app`. It registers the board and the strip too,
and lays them out under its top bar, in light DOM.

- **Input.** `setState({ base, back?, location?, view, state, extras? })`. `extras` is what
  `tasksPages` answer beside a view (`TasksPageExtras`): `nav`, the strip's state with the page's
  selection, and `docsRoot`, the folder the empty state names. A `board` view shows
  `<spl-task-board>`, a `stage` view the board's swimlanes, and no view the empty state ("No boards
  yet") in the board's place; the strip is beside each. A view it does not know is a line with a
  link to the landing. A new view gets a new board, as a page load did.
- **The top bar** (`.tasks-topbar`): a back link (`.back-button`, absent without `back`), the task
  icon, the board's name (`.tasks-topbar-title`, from the manifest's `label`), the location (`.task-board-repo`), **Refresh** (`.tasks-refresh`) and, on a board,
  **Settings** (`.tasks-board-settings`), which opens the board's settings dialog, or says it is
  unavailable when the board has no state to edit.
- **Links** are built from `base` and `tasksPages`, joined as text with `pageHref` (a base can be
  a fragment): a stage is `base/stage/<n>`, a phase filter `base/stage/<n>?phase=<m>`, the backlog
  `base/backlog`, and a board outside the stages `base?path=<path>`. A followed link raises
  `navigate { href }` (bubbling, cancelable); a host that claims it navigates itself, and otherwise
  the browser follows the link.
  The strip's own `navigate` (a phase or board chosen, one created or closed to) is cancelable too,
  and so is the shell's when a refresh leaves the page with nothing to show. Neither has a link
  behind it, so unclaimed it goes nowhere. The shell never sets `location`.
- **Refresh** asks the host `refresh`, then reads the nav and the view again with `project`,
  keeping the strip's selection. From the empty state, or a stage the nav no longer has, it goes
  to the landing instead.
- **`learn(op, reply)`** reads the board again with `project` after `edit-manifest`,
  `create-card`, `set-title` or `set-tags`, the dialogs' changes. **`opView(op)`** answers the
  view on screen for `reorder-pool`, whose reply is that view's pool.
- **Ops.** The elements' ops bubble through to the host, except two the shell answers itself
  through `project`: `refresh-stage` (the stage view) and `close-candidates` (the board at the
  path, as `{ path, title, column }`, and with it the stage's documents when the manifest declares
  kinds for them). It claims them before a listener on the shell sees them,
  so a host that mounts the shell answers neither. Its own are `project`, `refresh` and
  `checkin` (`AppShellOps`).
- **Check-in is the shell's.** It holds one `<checkin-review>`
  (`@stillpointlab/checkin-review-component`) and takes the board's `checkin-request`: the
  request stops at the shell, and a host never hears it. The review opens on the request's
  changed cards, the pool's order file and the housekeeping files, every one checked, labelled as
  Context Manager's dialog labels them (`moved`, with the old path as the row's `from`; a column
  move as `todo → done`, a missing column as `needs attention`; `content edited`;
  `backlog priority`; `pointer / tags`; `new folder`). On a stage view the cards are in path order
  and every row sits under its phase (`Phase 2`) or `Pool & config`, the phases by number and the
  pool and config last. The title starts as
  "Tasks check-in: `<board>`", with the manifest's `label` in place of "Tasks" when it has one, and the op's `context` is `{ boardPath, stage }`. After a `started`
  reply the board marks the op's paths in flight (`markCheckinInFlight`) until the host calls
  **`checkinSettled()`**. The words are the host's (`input.checkin.words`) or the shell's own,
  which say "check in"; a branch is offered only when the host gives one. When the board is given
  a new state while the review is open (the input set again, or the board read again), its rows
  follow, each keeping its check.
- **Requests** bubble through unchanged: `navigate`, `notification`, `reload-request`,
  `open-card` and both elements' `open-options-menu` (the host's menu answers with
  `options-menu-select` on the element that asked).
- **Styles** read the shared tokens. A host with a fixed header sets
  `--spl-tasks-app-sticky-top` to its height, so the pool sidebar sticks below it. The board's
  and the strip's dialogs use a host's `.button` and form classes, as they did on its page.

In the harness, the fixture "Shell over the memory host" shows the shell over the workshop, under
a fragment base, with `navigate` resolved through `tasksPages`, `project` and `refresh` answered
from the memory host's files, every op answered and learned, `checkin` answered by committing
the chosen files in memory (the page is read again after it, so their marks clear), and a small
options menu.

### The create form

`@stillpointlab/tasks-app/create-element` registers `<spl-tasks-create>`, apart from `./element` so a page that
only shows the app does not load it. `<spl-tasks-create>` is a manifest's own fields for a create: its columns (label, id and an
optional description) and kinds (label and id). Each id follows its label until it is edited by
hand, and the form says ids are permanent once created. A host lays it out in its create dialog
beside the folder and the root consent, which it owns, and answers its op.

- **State in.** `setState({ columns?, kinds? })` starts the form over with those labels; left out,
  Todo, In progress and Done, and Task.
- **`value()`** answers `{ input }`, the create's columns and kinds (`TasksCreateFields`), or the
  first problem `checkTasksCreate` finds. An untouched spare row is left out.
- **`submit()`** shows the first problem in the form's error line, or asks `create { input }` and
  shows a refusal the host answers. Enter in a text field submits.
- **`showError(failure)`** shows a host's own refusal in the error line, marking the row its
  `details[0]` names (`{ field: 'columns' | 'kinds', index }`). `clearError()` hides it. `focus()`
  focuses the first column.
- **`create-validity { valid }`** bubbles whenever the fields go from valid to invalid or back.
- The ids and classes are those of Context Manager's dialog, which the form replaces
  (`#create-tasks-columns`, `#create-tasks-kinds`, `#create-tasks-error` and the rest).

The harness's "Create" fixture answers the form with `tasksCore.seed`, in the folder the "Create
in" control chose (a folder, the repository root, or the root with consent), and shows the new
manifest's first board.

## The tasks folder

A `tasks.yaml` manifest marks a folder as a tasks app. Everything else is derived from the files
around it; the app keeps no board or card table, so files edited by hand always win.

```text
docs/tasks/
  tasks.yaml                 the manifest: columns, kinds, current pointer, tags
  spec.template.md           templates, wherever the manifest points
  stage2/
    phase1/                  a board
      briefs/apps_breakout.md
      spikes/apps-breakout.md
    phase2/
      specs/inventory-core.md
  unassigned/                the backlog pool, never a board
    seeds/result-types.md
    order.yaml               the pool's priority list
```

- **Boards.** A folder named `stage<N>/phase<M>` (relative to the manifest's folder) is a board,
  labelled "Stage N — Phase M". A folder that holds a declared kind's folder is also a board, for
  unconventional layouts. A phase with no folders yet is an empty board, and the `current:` phase
  always shows in the navigation, so a folder holding only `tasks.yaml` is a working tasks app.
- **Kinds.** Inside a board, each kind has a folder (`specs/`, `briefs/`, …). A card's kind is its
  folder, never its frontmatter.
- **Cards** are the Markdown files in those folders.
- **The pool.** `unassigned/` beside the manifest holds work not yet assigned to a phase, in the
  same kind folders. It shows as a shared first column on every board. Being in the pool is a
  location, not a column: assigning a card moves the file.
- **Pool order.** `unassigned/order.yaml` is a YAML list of paths relative to the manifest's
  folder (e.g. `unassigned/seeds/result-types.md`), highest priority
  first. Paths it does not list sort last, by path. A reorder refills the file's item lines in
  the new order, each path keeping its trailing comment, and leaves comment and blank lines where
  they are, so a group heading heads whatever ranks below it. A path that leaves the pool loses its
  line; a new one goes after the last item. Only a file the app cannot read line by line (a flow or
  nested list) is regenerated.

## `tasks.yaml`

```yaml
version: 1
label: Songs app

columns:
  - id: todo
    label: Todo
    description: Not yet handed to an agent.
  - id: in-progress
    label: In progress
  - id: done
    label: Done

frontmatterKey: column
defaultColumn: todo
doneColumn: done

kinds:
  - id: seed
    badge: sd
  - id: spec
    badge: sp
    creatable: false
    template: spec.template.md

current:
  stage: 2
  phase: 3

tags:
  - code
  - docs
```

| Key              | Required        | Meaning                                                                                                                                          |
| ---------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `version`        | yes             | `1`.                                                                                                                                             |
| `label`          | no              | The board's own name, shown in a host's tree, the top bar, page titles and a check-in's title, set in the file or in Settings. Default: "Tasks". |
| `columns`        | yes             | The workflow columns, in order: `id` (slug), `label`, optional `description`.                                                                    |
| `frontmatterKey` | no              | The card key that holds its column: `column` (default) or `status`.                                                                              |
| `defaultColumn`  | no              | Where new cards land. Default: the first column.                                                                                                 |
| `doneColumn`     | no              | The column that means finished. Default: the last column.                                                                                        |
| `kinds`          | no              | The card kinds, in display order (below). Without it, the built-in kinds apply.                                                                  |
| `templates`      | when no `kinds` | Legacy template paths for the built-in kinds; `brief` and `spec` are required. Ignored, with a warning, when `kinds` is declared.                |
| `current`        | no              | `stage` and `phase`: where the board opens. The app moves it when a phase closes.                                                                |
| `tags`           | no              | The tag registry the card tag picker offers. Tags match without regard to case.                                                                  |

Slugs match `^[a-z0-9][a-z0-9_-]*$`. Column ids and kind ids must be unique, and `unassigned` is
reserved for the pool: no column, kind or kind folder may use it. `defaultColumn` and `doneColumn`
must name declared columns. Unknown keys are warnings, not errors, because the file is edited by
hand.

### Kinds

Each `kinds:` entry needs only an `id`:

| Key         | Default               | Meaning                                                                                                |
| ----------- | --------------------- | ------------------------------------------------------------------------------------------------------ |
| `label`     | the id, capitalised   | Display name.                                                                                          |
| `badge`     | the id's first letter | The collapsed pool card's badge. Two kinds sharing one is a warning.                                   |
| `dir`       | the id plus `s`       | The kind's folder inside a board and the pool.                                                         |
| `creatable` | `true`                | Whether boards offer it: in "+ New task", or as "+ New <kind>" when it has a template.                 |
| `template`  | none                  | Path of the new-card template, relative to the manifest's folder (no leading `/` or `..`); must exist. |

The kinds `changelog`, `followup` and `reflection` are known by id: a stage's own documents, which the
close dialog links to. A board that wants them declares them; none is built in.

A creatable kind without a template creates cards from a frontmatter stub (title and default
column). Without a `kinds:` block, the built-in kinds are spike, brief, spec (not creatable), review
and test, in folders named for their plural.

## Cards

A card is Markdown with optional YAML frontmatter at the very start of the file:

```markdown
---
column: in-progress
title: The inventory core moves here
tags: [code, apps]
pr: 38
completed: 2026-11-04
---

# Spec: the inventory core moves here
```

- **`column`** (or the manifest's `frontmatterKey`) is the card's one workflow field. A card with no
  frontmatter, unreadable frontmatter, no column, or a column the manifest does not declare goes to
  the board's needs-attention bucket rather than failing.
- **`tags`** come from the manifest's registry.
- **`related`** lists other cards by path from the manifest's folder, as `order.yaml` does
  (`related: [stage1/phase2/specs/inventory.md]`). An open card links to them under its tags, closed
  until asked for. A card that has moved is still found by its kind folder and file name; an entry
  that names no card, or could name two, is shown as written.
- Other keys (`pr:`, `completed:`, `blocked:` and your own) are kept as they are.
- **`title`** names the card; without one, the card shows its filename.
- Cards in the pool carry no column: being in the pool is their state.

## How the app writes

Moving a card, changing its tags, moving `current`, editing columns or kinds and adding a tag are all
rewrites of the existing text. Only the lines that change are touched; comments, key order, other
keys, line endings and the final newline stay as they were. Ids never change through the app. A
manifest shape the app cannot patch safely is refused with a message to edit the file by hand. The
pool's `order.yaml` keeps its comments and blank lines too: a reorder refills its item lines in the
new order, and only a file it cannot read line by line is regenerated.

The app never writes files that are not cards, and it does not warn about them either: markdown
inside a board or the pool that sits outside every kind folder (a `README.md` beside the kind
folders, an agent's notes) is left alone. ADR-0028 decision 4 asked for a warning per such folder;
agents leave these files routinely, so Context Manager relaxed it.
