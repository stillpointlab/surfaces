/// <reference lib="dom" />
// What jsdom cannot show: a number input whose typed text the browser cannot read as a
// number. The browser empties the input's `value` and says so in `validity.badInput`
// alone, so a form that reads `value` takes the field for one the person cleared.
import { ok } from '@stillpointlab/common-format/app';
import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import './inventory-zone.js';
import { CONFIGURED_ZONE, LEGACY_ZONE } from './inventory.fixtures.js';
import { mountInventory } from './inventory.testing.js';

import type { SharedInventoryZoneState } from '../types.js';
import type { InventoryZone } from './inventory-zone.js';

const mountZone = (state: SharedInventoryZoneState) =>
  mountInventory<InventoryZone, SharedInventoryZoneState>('spl-inventory-zone', state, () =>
    ok({ state })
  );

const rowsOf = (el: HTMLElement): HTMLTableRowElement[] => [
  ...el.querySelectorAll<HTMLTableRowElement>('tr[data-item-id]'),
];
const dialog = (el: HTMLElement): HTMLElement & { isOpen: boolean } =>
  el.querySelector('#inventory-item-dialog') as HTMLElement & { isOpen: boolean };
const form = (el: HTMLElement): HTMLElement => el.querySelector('#inventory-item-form')!;

/** Type over whatever the input holds, as a person would. */
async function typeOver(input: HTMLInputElement, text: string): Promise<void> {
  await userEvent.click(input);
  await userEvent.keyboard('{Control>}a{/Control}');
  await userEvent.keyboard(text);
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('<spl-inventory-zone> and a number the browser cannot hold', () => {
  it('is what the browser does: an empty value and a bad input', async () => {
    const { el } = mountZone(CONFIGURED_ZONE);
    const amount = el.querySelector<HTMLInputElement>(
      '#inventory-quick-add input[data-field-id="amount"]'
    )!;

    await typeOver(amount, '1e999');

    expect(amount.value).toBe('');
    expect(amount.validity.badInput).toBe(true);
  });

  it('adds nothing when the add form holds one', async () => {
    const { el, ops } = mountZone(CONFIGURED_ZONE);
    const quickAdd = el.querySelector<HTMLFormElement>('#inventory-quick-add')!;
    await userEvent.fill(quickAdd.querySelector<HTMLInputElement>('input[name="title"]')!, 'Huge');
    await userEvent.fill(
      quickAdd.querySelector<HTMLInputElement>('input[data-field-id="owner"]')!,
      'Jamie'
    );
    const amount = quickAdd.querySelector<HTMLInputElement>('input[data-field-id="amount"]')!;
    await typeOver(amount, '1e999');

    quickAdd.requestSubmit();

    const error = quickAdd.querySelector<HTMLElement>('#inventory-add-error')!;
    expect(ops).toHaveLength(0);
    expect(error.hidden).toBe(false);
    expect(error.textContent).toMatch(/must be a finite number\.$/);
  });

  it('saves nothing when a stored number is typed over with one, in a configured zone', async () => {
    const { el, ops } = mountZone(CONFIGURED_ZONE);
    rowsOf(el)[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const number = form(el).querySelector<HTMLInputElement>('input[type="number"]:not(:disabled)')!;
    expect(number.value).not.toBe('');
    await typeOver(number, '1e999');

    el.querySelector<HTMLButtonElement>('#save-inventory-item')!.click();

    expect(ops).toHaveLength(0);
    expect(dialog(el).isOpen).toBe(true);
    expect(form(el).querySelector('#inventory-item-error')?.textContent).toMatch(
      /must be a finite number\.$/
    );
  });

  it('saves nothing when a stored value is typed over with one, in a version 1 zone', async () => {
    const { el, ops } = mountZone(LEGACY_ZONE);
    rowsOf(el)[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const value = form(el).querySelector<HTMLInputElement>('input[name="value"]')!;
    await typeOver(value, '1e999');

    el.querySelector<HTMLButtonElement>('#save-inventory-item')!.click();

    expect(ops).toHaveLength(0);
    expect(dialog(el).isOpen).toBe(true);
    expect(form(el).querySelector('#inventory-item-error')?.textContent).toBe(
      'Value must be a finite number.'
    );
  });

  it('still saves a number the browser can hold', async () => {
    const { el, ops } = mountZone(LEGACY_ZONE);
    rowsOf(el)[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const value = form(el).querySelector<HTMLInputElement>('input[name="value"]')!;
    await typeOver(value, '12.5');

    el.querySelector<HTMLButtonElement>('#save-inventory-item')!.click();

    await expect.poll(() => ops.length).toBe(1);
    expect(ops[0]).toMatchObject({ type: 'update-item', changes: { value: 12.5 } });
  });
});
