---
column: done
pr: 320
created: 2026-12-20T02:05:00-07:00
tags: [apps, inventory, bug]
---

# An inventory number the browser cannot read

Found by the walk of the
[config-driven inventory fields plan](../../../../../packages/apps/inventory/docs/tasks/unassigned/tests/config-driven-inventory-fields.test.md)
on 2026-12-20, step 1D.4, in Chromium 159 and Firefox 159. It has no seed: it was fixed as it
was found.

## What was wrong

A number input holding text its browser cannot read as a number (`1e999`) has an empty `value`,
and says what happened in `validity.badInput` alone. The inventory's forms read `value`, so they
took such a field for one the person had cleared:

- **Add item**, with `1e999` as the replacement value: no refusal, and the item was added
  without the value.
- **Edit item**, with `1e999` typed over a stored `1200`: the dialog closed with "Saved", the
  request held `"replacement-value": null`, and the file lost the line. The zone's total fell
  from `$1,900.25` to `$700.25`.

The refusal the forms already had ("… must be a finite number.") could not be reached from a
number input in either browser: by the time the form reads it, the text is gone.

## What changed

- `unreadNumber(form)` in `src/element/item-form.ts` finds the first number input that is not
  disabled and has `validity.badInput`. The add form and the item dialog ask it before they read
  anything, and refuse with the field's label and "must be a finite number.", focus on the
  field, nothing sent.
- It covers the configured fields, version 1's Value and Quantity, and a number among Other
  data.
- The inventory app has its first browser test, since jsdom never sets the flag:
  `src/element/inventory-zone.browser.test.ts`, with `vitest.browser.config.ts` and
  `npm run test:browser`. CI's `browser` job runs it for a pull request that changes the
  package.

## Checked

- The browser test, in Chromium: what the browser does with `1e999` (an empty value, a bad
  input); nothing added; nothing saved over a stored number, in a configured zone and a version
  1 zone; a number the browser can hold still saves. Three of the five fail with the check
  switched off.
- The jsdom tests, with the flag set by hand: the same three refusals, and a disabled input
  passed over. Three of the four fail with the check switched off.
- The package's 458 tests, its two type checks, eslint and prettier.

## Not checked

- Firefox, for the fix: the browser tests run in Chromium alone. The walk saw the fault in
  Firefox, and the fix reads the same flag there.
- Safari not tried.
- The built local host and Context Manager: the element was tried on its own.
