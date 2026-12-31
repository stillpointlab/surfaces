---
column: todo
created: 2026-08-29T12:42:40-07:00
tags: [apps]
---

# Config-driven Inventory fields v2 Test Plan (local)

> **Rewritten for this repository on 2026-12-20.** The plan came from Context Manager on
> 2026-11-14, written for the inventory app as mounted there, and was never walked. Its steps now
> run in the local host (`packages/hosts/local`). What was Context Manager's host behaviour has
> gone with it: the GitHub connection, tracked files and linked drafts, Enable, the check-in pull
> request, merge and Refresh, the feature flag, and the Playwright walk it was the source for. The
> local host's own equivalents stand in their place: files in a folder, the app's row in the
> tree, the app's check-in review answered by a commit, and a change made on disk by another
> program.
>
> **The exports are not here.** The CSV and ZIP are built by the app's core
> (`packages/apps/inventory/src/csv.ts`), but a host gives the download, and the local host
> gives none: the app's download controls are not shown. The old plan's export steps are left
> out, and what a CSV holds is the core's own tests'.
>
> This card is the plan. A walk of it is a copy under a stage's `tests/`, ticked, with a note
> under any step that was not driven or did not pass. The
> [first walk](../../../../../../../docs/tasks/stage8/phase7/tests/config-driven-inventory-fields.test.md), on 2026-12-20,
> corrected the plan in the places its words were off for this host.

A pass over the config-driven inventory (version 2): columns owned by the manifest, the one
optional total, raw against formatted numbers, Other data, a changed schema, an invalid manifest
and its repair, creating an inventory, and version 1 beside it. Parser typo matrices, field and
string limits, hostile YAML, BOM and line-ending variants are the core's own tests'.

Background: [`packages/apps/inventory/README.md`](../../../../README.md)
("Inventory repository format" and "Rules") and
[`packages/hosts/local/README.md`](../../../../../../hosts/local/README.md) ("Apps").

## Setup and the fixture

- [ ] `npm ci && npm run build`, then `node packages/hosts/local/bin/surfaces.js <folder>`: the
      built page with its content security policy. Open the address it prints.
- [ ] `<folder>` is a scratch git repository with one commit, holding `inventory/` and
      `inventory-v1/` as they are in `stillpointlab/scratch` (described below), and nothing else
      an app would claim.
- [ ] The exact bytes of every fixture file kept beside the folder. A step that changes the
      manifest puts it back before the next; sections 2 to 4 each start from the fixture.
- [ ] The browser's developer tools at hand, for the console and the network. A terminal in the
      folder, for `git status`, `git diff` and for changing a file "by another program".

`inventory/inventory.yaml` is:

```yaml
# Configured Inventory v2 fixture. Zone files keep the rooms/ compatibility path.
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
      currency: USD
      decimalPlaces: 2
  - id: quantity
    label: Quantity
    type: number
  - id: condition
    label: Condition
    type: text
    visibility:
      table: true
      add: true
      edit: false
    export: false
  - id: private-note
    label: Private note
    type: text
    visibility:
      table: false
      add: false
      edit: true
total:
  field: replacement-value
  multiplyBy: quantity
```

Three zone files under `inventory/rooms/`: Workshop, Archive, and an empty Spares.

| Zone     | Item          | Configured values                                                    | Other data                                                   |
| -------- | ------------- | -------------------------------------------------------------------- | ------------------------------------------------------------ |
| Workshop | Lathe         | owner Jamie; value 1200; quantity 1; condition good                  | `power-source: 240V`, `insured: true`, scalar-list `manuals` |
| Workshop | Drill press   | owner Rowan; value 350.125; quantity 2; condition serviced           | structured `purchase` mapping                                |
| Workshop | Safety signs  | owner Jamie; missing value; quantity 4; condition new                | none                                                         |
| Workshop | Vintage saw   | owner Morgan; raw text value `"$450"`; quantity 1; condition restore | legacy-like `value`, `container`, `tags`, and `description`  |
| Archive  | Tool chest    | owner Jamie; value 50; missing quantity                              | `shelf: north`                                               |
| Archive  | Surplus bolts | owner Rowan; value 2; quantity -3                                    | none                                                         |
| Archive  | Floor jack    | missing required owner; value 100; quantity 1                        | none                                                         |
| Archive  | Old schematic | owner Jamie; structured replacement-value mapping; quantity 1        | structured `source` mapping and scalar `reviewed: false`     |

Each item's id is the slug of its name (`lathe`, `drill-press`, …). Lathe has
`private-note: classified`. There are hand-written comments before Workshop's item list and inside
Lathe. The starting totals are Workshop `$1,900.25`, Archive `$144.00` and the inventory
`$2,044.25` over eight items: a missing or invalid amount counts as zero, a missing quantity as
one, and a negative quantity stays a number.

`inventory-v1/` is a small version 1 inventory (label "Legacy Home", zones Garage and Kitchen)
with Value, Quantity, Container, Tags, a declared field, comments and an unknown scalar key.

---

## 1. Configured version 2, happy paths

### 1A. Found, locked and opened

- [ ] The tree shows `inventory` as one row named by the inventory's own label (**Workshop
      assets**), not as a folder; its files are not listed under it. `inventory-v1` likewise
      (**Legacy Home**).
- [ ] The row's menu offers Open and "Show files…". Open → the app's pane at
      `#/app/inventory/inventory.yaml`, and no file is written (`git status` is clean).
- [ ] The app says zone (**Add zone**, "This zone has no items yet.") and never room in its
      text; the files stay `rooms/<slug>.yaml` and a zone's address stays `…/room/<slug>`. No
      download control is shown.

### 1B. The overview and the one configured total

- [ ] The overview shows the label **Workshop assets**, three zone rows, the item counts above
      and the totals from the fixture. The sum is labelled **Total Replacement value**; there is
      no Subtotal, no Unvalued, no guessed Value or Quantity.
- [ ] Spares shows `0 items`, and the inventory's total is still right.
- [ ] A missing or invalid replacement value counts `0`; a missing quantity counts `1`; the `-3`
      quantity counts `-6`. Items with field issues are in the count and the table.
- [ ] A zone's link opens the zone; the bar's back link returns to the overview; the browser's
      Back and Forward follow; a reload opens the same page.

### 1C. The table the schema owns: formatting, search and issues

- [ ] Workshop's headers are exactly **Title**, **Owner**, **Replacement value**, **Quantity**,
      **Condition**, **Other data** (shown because an item has some) and the row's actions, in
      the manifest's order. **Private note** is absent. No Description, Value, Serial, Acquired,
      Container or Tags column, and none for an unknown key.
- [ ] `350.125` shows as `$350.13` in the table, and the total is right to the cent. Text and
      unformatted numbers show their raw value.
- [ ] Vintage saw is an ordinary row showing its raw `"$450"` with a warning a screen reader is
      told (a number was expected). Old schematic says **Structured value**, with a warning.
      Floor jack is an ordinary row with a missing-required issue on Owner. None is set apart
      for a field's problem.
- [ ] Lathe's Other data button gives the right count and name (**Show 3 other values for
      Lathe**). A row with none has no button. Vintage saw's legacy-like keys make no group, chip
      or column.
- [ ] Search `350.125` finds Drill press though the cell shows `$350.13`. `$350.13`,
      `classified` (hidden in the table), `240V` (Other data), `drill-press` (the id) and the
      purchase's values find nothing. Search ignores case, over Title and the raw values of the
      table's configured fields alone.
- [ ] In a narrow window the table scrolls sideways; the row's actions are not cut off and the
      fields keep their order.

### 1D. Add an item from the schema

- [ ] The add form holds required **Title**, required **Owner**, **Replacement value (USD)**,
      **Quantity** and **Condition**, in that order. No Private note; no "More fields", Value,
      Container or Tags.
- [ ] The number fields are `type=number` with `step=any`. Add **Planer**, owner Jamie, value
      `12.345`, quantity `-2`, condition new → the row is there at once showing `$12.35`, and
      the totals change by the unrounded amount.
- [ ] Only `inventory/rooms/workshop.yaml` changed (`git status`). The new item is last, its
      keys in the order `id`, `title`, then the configured fields in the manifest's order. The
      YAML holds `12.345` and `-2`, not formatted text, and no legacy key. A reload shows the
      same.
- [ ] A blank Owner, and a number such as `1e999`, each show a refusal and add nothing. The
      request the page sends holds `title` and `fieldValues` alone.

### 1E. Edit, repair, and what is hidden

- [ ] Lathe opened → focus in **Configured fields**. The dialog shows the id (not editable), the
      title, Owner, Replacement value, Quantity and Private note, in the manifest's order.
      Condition is absent, and stays byte for byte in the file through every save.
- [ ] `1200` changed to `1199.5` and Private note to `restricted`, Save → the table and totals
      follow, and `git diff` shows those two values alone, the comments untouched.
- [ ] Vintage saw shows the raw `"$450"` with its issue and an empty number field; a save of
      something else leaves it as it is. `450` typed and saved → only then is the value a
      number, and the warning is gone.
- [ ] Old schematic's structured value cannot be edited until **Replace with number** is chosen.
      Chosen, then cancelled → the file is unchanged. Chosen, `25`, Save → one replacement.
- [ ] Floor jack saves nothing while Owner is missing. Owner added and saved in one go → the
      item stays in its place and its issue is gone.

### 1F. Other data, with no new columns

- [ ] Lathe opened by its Other data button → the same dialog, with **Other data** open and
      focused; no second dialog.
- [ ] Text, number and true/false extras have controls of their kind, their keys not editable. A
      list and a mapping show a summary and **Read-only — edit in YAML**, with no Remove. Other
      data is never a column.
- [ ] In one save: `power-source` changed, `insured` removed, and `calibrated: false` added →
      `git diff` shows those alone; the list and the comments are byte for byte. A reload keeps
      them, and the button's count is right (3 still: one removed, one added).
- [ ] A new key that is `id`, `title` or `owner`, an unsafe key, an empty number and a repeated
      key each show an error and write nothing. The add form has no "Add other data".

### 1G. Delete, and the check-in

- [ ] An item deleted by the arm-then-confirm buttons → the count and the total follow, and
      `git diff` shows its block alone removed.
- [ ] With adds, edits, Other data and a delete across Workshop and Archive, the app's check-in
      lists exactly those two zone files. Checked in → one commit holding both, each a small
      diff with its comments and its opaque YAML as they were.
- [ ] After the check-in the app's marks are clear and the rows and totals are as before it. A
      later edit marks its file again.
- [ ] Changes thrown away by another program (`git checkout -- inventory`) → the app shows the
      last check-in's rows and totals again without a reload.

### 1H. Create an inventory

Use two folders that are not there yet: `created/simple` and `created/configured`. A folder that
holds nothing has no row in the tree, so each is typed into the dialog's Folder field.

- [ ] A folder's menu, and the space under the tree's rows, each offer "Create an inventory
      here…"; the dialog's Folder starts at `inventory` inside that folder (`docs/inventory` from
      `docs`; `inventory` from the space under the rows).
- [ ] **A plain register:** label `Simple Register`, folder `created/simple`, the one zone row
      and the initial columns left blank. No currency code is asked; Total is None. Created →
      `inventory.yaml` is exactly:

  ```yaml
  version: 2
  label: Simple Register
  ```

  No `fields`, `currency`, `containers` or `total`, and no zone file. The overview shows counts
  alone. A zone added, then an item → the table and the form hold Title alone (and the id, in
  Edit), with no money and no "unvalued" anywhere.

- [ ] **A configured register:** label `Configured Register`, folder `created/configured`, zones
      Kitchen and Garage, then the columns Owner (Text), Quantity (Number) and Replacement value
      (Currency). The form shows the ids it makes and one currency code, USD to start; enter
      CAD. Total: Replacement value; Multiply by: Quantity.
- [ ] Its manifest is exactly:

  ```yaml
  version: 2
  label: Configured Register
  fields:
    - id: owner
      label: Owner
      type: text
    - id: quantity
      label: Quantity
      type: number
    - id: replacement-value
      label: Replacement value
      type: number
      format:
        kind: currency
        currency: CAD
        decimalPlaces: 2
  total:
    field: replacement-value
    multiplyBy: quantity
  ```

  The zone files are `rooms/kitchen.yaml` and `rooms/garage.yaml`, each holding its label alone.

- [ ] Blank column rows are left out. Two columns of one label, a label that makes a reserved id,
      two zones of one slug, a bad currency code, an empty folder and a folder that is taken each
      show an error in the form, and no file is written. A Text column is not offered as Total or
      Multiply by, and the Total chosen is not offered as its own multiplier.
- [ ] A created inventory with one item added, checked in → one commit with the manifest and
      the zone files, the manifest and the untouched zone file byte for byte as above; the app's
      marks are clear after it.

### 1I. Add a zone, and one inventory beside another

- [ ] **Add zone** on the overview writes `rooms/<slug>.yaml` holding its label alone, marks one
      new file, and the empty zone takes an item at once. A bad name and a name that is taken
      each show an error and write nothing.
- [ ] The fixture, the plain register and the configured register each have an address of their
      own, and each one's check-in lists its own files alone. Version 1, in section 3, is a
      fourth.
- [ ] "Create an inventory here…" on a folder inside an inventory is refused, in words that name
      the inventory there. A folder beside one is allowed.
- [ ] A created inventory's `inventory.yaml` deleted by another program → its row is no longer
      an app's, and its `rooms/*.yaml` are still on disk.

---

## 2. A changed schema, and recovery

### 2A. A changed schema sorts the data again; it rewrites nothing

Change the manifest on disk by another program, and take a checksum of every zone file before
and after each step.

- [ ] A text field `power-source` declared → Lathe's value moves from Other data into the column
      and the form, with no reload. No zone file changes.
- [ ] Its label, order, visibility alone changed → the table and the form follow each change by
      itself, and the zone files are byte for byte.
- [ ] The field removed → `power-source` is Other data again with its value. Its id renamed
      instead → the old key is Other data and the new field is empty; no key is renamed.
- [ ] Condition changed from text to number → the values that are not numbers still show, with
      field issues, and are not coerced, removed or set apart. Put the manifest back.

### 2B. An invalid version 2 manifest: what the host says, and its repair

The local host does not mount an app whose manifest is invalid, so the app's own neutral view
(its README, "Invalid manifests and version 1") is not reached here. Whether it should be is the
seed [an app with a broken manifest](../../../../../../../docs/tasks/unassigned/seeds/an-app-with-a-broken-manifest-in-the-local-host.md).

- [ ] `visiblity` (a typo) written under one field → the pane says **Inventory cannot open**,
      names the problem by its path in the YAML, and offers "Show files…". The page is not blank,
      and no reload was needed.
- [ ] The overview's address and a zone's both show that pane and no part of the app, so nothing
      is guessed: no USD, Value, Quantity, total, or half-drawn field. The tree's row reads
      "Inventory" while the manifest is broken.
- [ ] With the app's files shown ("Show files…"), the manifest opens in its editor, the typo is
      fixed and saved → the configured view is back, and no zone file changed. "Lock files" locks
      them again.
- [ ] `version: 99` → the same pane, in words that say the version is not supported. Put version
      2 back. Version 1 still opens in its own view.

### 2C. Field issues, repeated ids, and what cannot be edited

- [ ] A wrong-typed configured value, a missing required field and a structured configured value
      are ordinary rows with their own warnings. Two items of one id alone are set apart under
      Needs attention: both are out of the counts and the totals, with a warning that says why.
- [ ] A structured Other-data value does not lock its item: its fields and its scalar extras can
      be edited, and the structured value stays read-only and byte for byte.
- [ ] A zone written `items: [...]` on one line is read-only for the app, with **Open in
      editor**: the file's preview while the app's files are locked, its editor once they are
      shown. Its neighbours are not affected. Put back, it can be edited again.
- [ ] A zone file changed by another program while its page is open → the page shows the new
      content with no reload. A save to an item the other program removed is refused, and
      nothing is written. (A save over a value the other program changed is not refused: the
      seed [an edit from a stale page](../../../../../../../docs/tasks/unassigned/seeds/an-edit-from-a-stale-app-page-overwrites.md).)

---

## 3. Version 1 beside it

Open `inventory-v1` after the version 2 steps.

- [ ] Version 1 keeps its fixed fields, with its declared ones: Value, Quantity (when some
      quantity is not 1) and Container are columns, Tags are chips beside the title, and
      Description, Serial and Acquired are in its forms. An unknown key is a column. Grouping,
      the unvalued count, the add and edit forms, the totals and the small diffs are its own. Opening it or changing an item never rewrites its
      manifest as version 2.
- [ ] It says Zone too. Its currency shows through the same formatter, and the stored values
      are unchanged.
- [ ] A currency written loosely falls back to the plain number. A broken version 1 manifest
      gets the host's "Inventory cannot open" pane, as version 2's does.
- [ ] One add, edit, delete and check-in → one commit that touches `inventory-v1/` alone.

---

## 4. One run, end to end

- [ ] From the fixture: add an item titled `=SUM(A1) do not execute`, change a raw currency
      value, repair one invalid configured value, change one extra and add another, delete an
      item, and add a zone. One check-in → one commit with the expected zone files alone, each
      a small diff.
- [ ] After it: the rows, field issues, counts and totals are the same as before the check-in,
      the title beginning `=` shows as text everywhere, and `git status` is clean.

---

## Sign-off

- [ ] All sections pass, or every failure is a seed or a line in a stage's follow-up log before
      the walk is called done.
