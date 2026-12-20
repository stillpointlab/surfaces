# @stillpointlab/inventory-app

The inventory app's core: DOM-free, so a host runs it on its server and in its client alike. The
root entry (`.`) exports:

- the file model's types (`SharedInventory*`, and `TreeNode`, `common`'s `FolderNode`) and path rules (`slugifyInventoryName`,
  the field-id and currency patterns);
- reading: `parseInventoryManifest`, `parseZoneFile`, `detectInventoryAt`;
- the space from a host's files (`space.ts`): `resolveInventory`, `projectInventorySpace` and
  `projectInventoryZone` (below);
- the ops as rules (`ops.ts`): `addInventoryZone`, `addInventoryItem`, `updateInventoryItem`,
  `deleteInventoryItem`; and creating an inventory (`create.ts`): `planInventoryCreate`,
  `placeInventoryCreate`;
- the smaller rules they are built from: field validation (`fields.ts`), totals and duplicate-id
  demotion (`totals.ts`). Every rule answers a `Result` from `@stillpointlab/common-format/app`
  whose refusal (`code`, `message`) the host maps to its own errors;
- byte-preserving rewrites: `appendItem`, `patchItem`, `deleteItem` (`zoneWriter.ts`);
- seeds: `manifestSeedContent`, `zoneSeedContent`;
- CSV: `serializeZone` and `serializeSpace` (each a `Result<{ content }>`), `exportWarnings`;
- the lifecycle: `inventoryLifecycle`, the `AppLifecycle` a host mounts an inventory folder with;
- the module: `inventoryModule`, the `AppModule` a host runs the app with, and what it carries
  beside the core: `inventoryMeta` (name, icon, create copy), `inventoryBounds` (the op, view and
  create schemas a host checks input with), `inventoryPages` (the overview at `''` and a zone at
  `/zone/:zoneSlug`) and `inventoryFromChanges` (the facts from a host's file changes).

Two more entries import nothing: `./paths` exports the path rules alone (`slugifyInventoryName`,
the folder and currency defaults, the field-id and currency patterns), and `./types` the shared
types. A client that needs only those imports them there: `.` builds the manifest's zod schemas at
module scope, which a bundler cannot drop. `./create` is the create form's checks
(`checkInventoryCreate`, with the limits and defaults the form shows); it imports only `./paths`.
`./meta` is `inventoryMeta` alone; it imports only the default folder (`defaultFolder.ts`, which
`./paths` exports too), so a host page that lists the apps loads no zod and none of the naming
rules. `./element` is the app's two elements, `./create-element` its create form, and
`./shell` the page around the two elements (below).

The core was moved as-is from Context Manager (source commit `373a20ae`), and the elements followed
(source commit `b73e3c59`). The rules that assemble a space and answer its ops followed in stage 2
phase 7. The host side stays there: loading files, drafts, linking, check-in, routes and the page
that mounts the elements. After the Rules and Element sections, this README is the file format.

## Rules

A host hands the core an `InventorySnapshot`, the app contract's `AppSnapshot`: plain data, no
callbacks.

- `manifestPath`: the manifest the space is anchored at.
- `paths`: every path the host can see, its tree's files and the files it created that have no
  upstream yet. `detectInventoryAt(manifestPath, [], paths)` names the files to read.
- `files`: their contents by path, with the host's drafts already laid over. `null` (or a missing
  path) is a file the host could not read.
- `taken` (optional): paths a new file may not use beyond `paths`, such as files the host knows
  that its tree has not caught up with.

**Projection.** `projectInventorySpace(snapshot, facts)` is the overview and
`projectInventoryZone(snapshot, slug, facts)` one zone's state, each `null` when the manifest (or
the zone) is gone. `facts` are what only the host knows: `enabled` and the `dirty` files. Both are
built on `resolveInventory(snapshot)`, the space with every zone parsed, scanned for writability,
duplicate ids demoted and totalled, which a host can also read whole (for an export). A host lays
its own facts over the result: its ids for files, or a label that tells sibling spaces apart.

**Ops.** Each op function takes the snapshot and the op in the shape the elements ask for it
(`{ title }`, `{ path, item }`, `{ path, id, changes }`, `{ path, id }`) and answers the
`changes` to write, each a contract `FileChange` (`write`, or `create` for a new file), or a refusal with
the codes and messages Context Manager's endpoints have always sent. `addInventoryZone` also
answers the new `slug` and `path`, and `addInventoryItem` the new `id`. An edit that changes
nothing answers no changes. How a change is written (a draft, a new file) is the host's.

**Creating an inventory** is two steps, so a host can check what only it knows between them:
`planInventoryCreate(input)` answers the manifest and zone files to seed, or refuses: first what
the create form refuses (`checkInventoryCreate` from `./create`, the same checks with the same
messages, so the two cannot drift), then an invalid manifest and the repository root. And
`placeInventoryCreate(plan, { taken, reusable })` refuses a seed path, or a folder above one, that
is already a file. `reusable` names files an earlier, unfinished attempt at the same create left
behind; they are skipped, so a retry finishes the job. It is the contract's `placeNewFiles` with
inventory's refusal.

**The contract.** `inventoryCore` is the same functions as the app contract's `AppCore`: views
`space` and `zone { slug }`, ops `add-zone`, `add-item`, `update-item` and `delete-item`, and
`seed` (`planInventoryCreate`). The harness's host goes through it; Context Manager calls the named
functions. The app-core test holds every op to the contract's round trip.

**The module.** `inventoryModule` is the app as a host runs it (`AppModule`): the four ops above are
the core's, and `link-editor` is the host's. An item op is answered with the zone after it, a new
zone with the overview. Refusals keep the statuses Context Manager's endpoints send: a missing
zone is not found, an item gone since the state was read is a conflict. The elements' op map
(`InventoryOps`) lives in `elementOps.ts`, DOM-free, and types an item and its edit with the core's
`AddInventoryItemInput` and `UpdateInventoryItemInput`.

## Element

`@stillpointlab/inventory-app/element` registers two elements, and `./create-element` the create
form. They import `./types`, `./paths`, `./create`,
`@stillpointlab/sheet-format/presentation` (number and currency formatting), `common-format/app`,
`common-format/elements`, `common-format/html` and `@stillpointlab/modal-dialog-component`, never
the core's root.

- **`<spl-inventory-overview>`**: an inventory's zones, with counts, totals, a badge on zones with
  local changes, "Add zone" and the ZIP export. `setState(space)` takes a `SharedInventorySpace`, or
  `null` for a repository with no inventory.
- **`<spl-inventory-zone>`**: one zone's items (configured, legacy or neutral columns), a filter,
  quick add, the CSV export, and an item dialog (a `<modal-dialog>` inside the element) for editing
  fields and Other data or deleting the item. `setState(zone)` takes a `SharedInventoryZoneState`.
- **`<spl-inventory-create>`**: the create form, from `./create-element` (below).

All three settle (`whenReady()`, the `ready` attribute) once they have rendered a state, render in light
DOM, and build their markup with `html` from `common-format/html`, so repository text is escaped
wherever it lands.

- **Links in.** `links: InventoryLinks` builds the URLs the elements render as anchors:
  `zone(path)`, `exportAll()`, `exportZone(path)`, and `editor(path)`, which returns `undefined` for
  a file not yet linked. The two exports are optional: a page without one leaves it out, and that
  download control is not shown. Without links at all, zone names render as text and exports as
  disabled.
- **Ops out**, each asked through `requestOp` and naming a zone by its file's path:

  | Op            | Fields                  | Reply                         |
  | ------------- | ----------------------- | ----------------------------- |
  | `add-zone`    | `title`                 | `{ space }`, the new overview |
  | `add-item`    | `path`, `item`          | `{ state }`, the new zone     |
  | `update-item` | `path`, `id`, `changes` | `{ state }`                   |
  | `delete-item` | `path`, `id`            | `{ state }`                   |
  | `link-editor` | `path`, `kind`          | `{ href }`, then followed     |

  `item` and `changes` are the bodies a host's endpoints take: the title, `fieldValues`,
  `extraValues` and, for version 1, its own fields. A failure's `message` shows inline (adding) or as
  a notification (saving); `INVENTORY_ITEM_NOT_FOUND` warns and asks for a reload.

- **A number the browser cannot read.** A number input holding `1e999`, or letters where a
  browser lets them be typed, has an empty `value` and says so in `validity.badInput` alone. The
  add form and the item dialog ask that first and refuse with "… must be a finite number.", since
  a form that read `value` alone would take the field for one the person cleared and delete the
  stored number. jsdom never sets the flag, so the package's browser test holds this
  (`npm run test:browser`, `src/element/inventory-zone.browser.test.ts`).

- **Requests**, plain bubbling events a host answers with its own UI: `notification
{ message, type }`, `checkin-request` (the check-in bar's button) and `reload-request`.
- **Host-styled classes.** The elements render the host's `button`, `button-primary`,
  `button-secondary`, `form-input` and `sr-only` classes and bring no rules for them, so a page's
  buttons and inputs look like its own.
- **Styles** live in each element's light DOM and read the `--spl-*` tokens, including
  `--spl-alert-color`, `--spl-alert-bg` and `--spl-alert-text` for warnings and the check-in bar.

In the harness (`npm run dev`, "inventory"), two example inventories in `dev/examples/` run on the
core: a configured workshop and a legacy house (with a duplicate id, a read-only item, a read-only
file and a parse error). The harness's memory host keeps their files, answers every op through
`inventoryModule`, writes the changes back and re-projects, so an edit shows on each example fixture until the
page reloads. Hand-built fixtures cover the cases files alone do not show (local changes, a disabled
space, no inventory, hostile strings) and the element tests' states; the host refuses their ops.
The controls switch the host off or make it refuse the next op.

### The shell

`@stillpointlab/inventory-app/shell` registers `<spl-inventory-app>`, the inventory's page: the app
contract's `AppShellElement`, from `common-format/app`. It registers the overview and the zone too,
and lays one of them out under its bar, in light DOM.

- **Input.** `setState({ base, back?, location?, view, state, extras? })`. The `space` view (or no
  view) shows `<spl-inventory-overview>`, the `zone` view `<spl-inventory-zone>`; a zone view with
  no state says the zone is gone and links to the overview.
- **The bar** (`.inventory-bar`): a back link (`.back-button`), the title (`#inventory-title`) and
  the location (`.inventory-repo`). On the overview, back is the host's `back`, and absent without
  it; on a zone it leads to the overview. The title is the inventory's label, with the zone's after
  it on a zone page, and follows each reply passed to `learn(op, reply)`.
- **Links** are built from `base` and `inventoryPages`, joined as text (a base can be a fragment):
  the overview is `base`, a zone `base/zone/<slug>`, with the slug its state carries or its file's
  name. A followed link raises `navigate { href }` (bubbling, cancelable); a host that claims it
  navigates itself, and otherwise the browser follows the link. The shell never sets `location`.
- **Exports are the host's:** `extras.exports` is `{ all?: string; zone?(path): string }`, and the
  download controls are hidden for an export it leaves out.
- **Ops.** The elements' ops bubble through unchanged, `link-editor` included; the shell's own
  are `project`, `refresh` and `checkin` (`AppShellOps`), and `opView` answers no view: no
  inventory reply depends on one. Its `notification` and `reload-request` bubble through
  unchanged too.
- **Check-in is the shell's.** It holds one `<checkin-review>`
  (`@stillpointlab/checkin-review-component`) and takes its elements' `checkin-request`: the
  request stops at the shell, and a host never hears it. The review opens on the dirty files of
  the latest state or learned reply, each labelled `manifest`, `new`, `moved` or `changed` (a
  moved file as old → new, so a check-in takes both paths), every one
  checked, with no default title and a placeholder: the title its host gives an untitled
  check-in (`input.checkin.defaultTitle`), or "Inventory check-in". It asks the host
  `checkin` by path; a reply closes it with the reply's message as a `notification`. The words
  are the host's (`input.checkin.words`) or the shell's own, which say "check in"; a branch is
  offered only when the host gives one (`input.checkin.branch`). When the input is set again
  while the review is open, its rows follow, each keeping its check.

In the harness, the fixture "Shell over the memory host" shows the shell over the example workshop,
with its links under a fragment base, `navigate` resolved through `inventoryPages`, `project` and
`refresh` answered from the memory host's files, and `checkin` answered by committing the chosen
files in memory, after which the page is read again and their marks clear.

### The create form

`@stillpointlab/inventory-app/create-element` registers `<spl-inventory-create>`, apart from `./element` so a page that
only shows the app does not load it. `<spl-inventory-create>` is the inventory's own fields for a create: its name, its first zones, its
initial columns (with a currency code for Currency columns) and a total. A host lays it out in its
create dialog beside the folder, which every app has, and answers its op.

- **State in.** `setState({ label?, zones? })` starts the form over with those values; `{}` is an
  empty form with one blank zone and one blank column.
- **`value()`** answers `{ input }`, the create's input without the folder (`InventoryCreateFields`),
  or the first problem `checkInventoryCreate` finds. Blank rows are left out.
- **`submit()`** shows the first problem in the form's error line, or asks `create { input }` and
  shows a refusal the host answers. Enter in a text field submits. `create`'s reply is the host's to
  choose; the form reads only whether it failed.
- **`showError(failure)`** shows a host's own refusal (a bad folder, a path that is taken) in the
  error line, marking the field its `details[0]` names (`{ field: 'label' }`, `{ field: 'zones',
index }` and so on). `clearError()` hides it. `focus()` focuses the name.
- **`create-validity { valid }`** bubbles whenever the fields go from valid to invalid or back.
- The ids and classes are those of Context Manager's dialog, which the form replaces
  (`#create-inventory-label`, `#create-inventory-zones`, `#create-inventory-error` and the rest).

The harness's "Create" fixture answers the form with `inventoryCore.seed`, in the folder the
"Create in" control chose, and shows the new inventory's overview.

## Inventory repository format

An inventory is a hand-editable `inventory.yaml` manifest plus one YAML file per Zone. New
inventories use version 2, where the manifest is the only authority for non-structural item fields.
Version 1 remains supported with its original behavior and is never converted automatically.

### Files and Zones

For a manifest at `house/inventory.yaml`, Zone files are the non-recursive `house/zones/*.yaml`
files. The application calls these groups **Zones**, and so do the core's names and state fields
(`SharedInventoryZone`, `space.zones`, `parseZoneFile`), the folder, the page's path and the error
codes. Until stage 8 the folder was `rooms/` and the page `/room/<slug>`; nothing reads those now,
and an inventory whose files are still under `rooms/` shows no zones until the folder is renamed.
What keeps the old word is version 1's export, for the tools that already read it: its `room` CSV
column and its ZIP's `rooms/<slug>.csv` entries. A Zone file has an optional label and a
block-style item list:

```yaml
label: Garage
items:
  - id: cordless-drill
    title: Cordless drill
    owner: Sam
    replacement-value: 129.95
    quantity: 2
```

Item ids are generated when an item is added, remain immutable, and must be unique across the
inventory. In v2, `id` and `title` are the only structural keys.

### Version 2 manifest

A complete representative manifest is:

```yaml
version: 2
label: Workshop assets
fields:
  - id: owner
    label: Owner
    type: text
    required: true
  - id: replacement-value
    label: Replacement value
    type: number
    format:
      kind: currency
      currency: CAD
      decimalPlaces: 2
  - id: quantity
    label: Quantity
    type: number
    visibility:
      table: true
      add: true
      edit: true
    export: false
total:
  field: replacement-value
  multiplyBy: quantity
```

The smallest valid v2 manifest is:

```yaml
version: 2
```

It intentionally produces an id/title-only inventory. There are no implicit Value, Quantity,
Container, currency, or other domain fields.

#### Field rules and defaults

`fields` is optional and defaults to an empty list. Each field requires:

- `id`: a unique lowercase slug matching `^[a-z0-9][a-z0-9_-]*$`, at most 100 characters, and not
  `id` or `title`;
- `label`: a non-empty label of at most 120 characters, unique without regard to case; and
- `type`: exactly `text` or `number`. Numbers must be finite YAML numbers.

The remaining policies have these defaults:

| Property           | Default | Meaning                                              |
| ------------------ | ------- | ---------------------------------------------------- |
| `required`         | `false` | The value must be valid before an item can be saved. |
| `visibility.table` | `true`  | Show the field as a table column.                    |
| `visibility.add`   | `true`  | Accept and show it in Add item.                      |
| `visibility.edit`  | `true`  | Accept and show it in Edit item.                     |
| `export`           | `true`  | Include it in CSV, independently of visibility.      |

A required field must be visible in both Add and Edit. The manifest accepts at most 100 fields and
is strict: unknown keys at the manifest, field, visibility, format, or total level are validation
errors rather than ignored typos.

Currency is an optional presentation format on a number field:

```yaml
format:
  kind: currency
  currency: USD
  decimalPlaces: 2
```

The currency designator must contain three uppercase letters; decimal places must be an integer from
0 through 10. Formatting affects display only. A raw YAML value of `12.345` stays `12.345` in
inputs, API data, search, writes, and CSV even if it displays as `$12.35`.

#### One optional total

`total.field` must name a declared number field. Optional `total.multiplyBy` must name a different
declared number field. The calculation over valid, non-duplicate items is:

```text
sum((numeric(total.field) or 0) * (numeric(total.multiplyBy) or 1))
```

Without `total`, Zone and inventory summaries show item counts only. Formatting and numeric types
never opt a field into a total implicitly.

### Other data and schema changes

Every non-structural item key not declared in `fields` is **Other data**. Strings, finite numbers,
and Booleans can be added, edited, or removed in the item dialog. Scalar lists remain visible as a
read-only summary. Nulls, mappings, nested sequences, aliases, and other structures remain visible
but read-only; use the YAML editor to change them. All unsupported values and comments round-trip
untouched.

Changing the manifest reclassifies data on the next read; it does not rewrite Zone files:

- declaring an existing key promotes matching scalar values to a configured field;
- removing a declaration demotes its values to Other data;
- labels, order, visibility, formatting, requiredness, and export change only derived views;
- changing a field id does not rename old keys; and
- changing a type preserves incompatible values and reports them for repair.

### CSV export

CSV always contains raw data, not formatted display strings. A v2 Zone CSV starts with `id,title`;
the flat inventory CSV starts with `zone,id,title`. Export-enabled declared fields follow in
manifest order, then serializable Other-data keys in first-seen order. Boolean and numeric extras
remain raw scalar text, while scalar lists retain their comma-space compatibility representation.

Structured values never become JSON or YAML inside a cell. A key that is scalar elsewhere gets a
blank cell where its value is structured; a structured-only key gets no column. `WARNINGS.txt` in
the ZIP identifies each omitted structured cell. Exports use UTF-8 BOM, CRLF records, safe RFC CSV
quoting, and formula-injection protection for text. Known numeric cells, including negative numbers,
remain numeric. V2 ZIP entries use `zones/<slug>.csv`; v1 retains `rooms/<slug>.csv`.

### Invalid manifests and version 1

An invalid v2 or unsupported future manifest puts the inventory into neutral, read-only recovery.
The application still shows Zones, structural id/title data, and Other data, with validation paths
and an **Open inventory.yaml in editor** action. Add, edit, delete, Add Zone, and CSV/ZIP export
stay disabled until the manifest is valid; an existing repair can still be checked in. The
application does not guess legacy fields or a default currency in this state.

A valid `version: 1` manifest keeps the original home-inventory interpretation, mutation behavior,
column order, and export layout. V1 tolerances and its conventional fields remain isolated to that
version. Authoring v2 by hand is a schema decision, not an in-place migration service; no zone file
is automatically rewritten or converted.

Context Manager's ADR-0022 (the inventory view) records the architecture decision, and its v2
implementation spec (config-driven inventory fields) the normative validation and recovery
contract.
