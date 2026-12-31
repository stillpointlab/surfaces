// @vitest-environment jsdom
/// <reference lib="dom" />
import { answerOps, ok } from '@stillpointlab/common-format/app';
import {
  describeAppElementContract,
  expectNoHostileMarkup,
  HOSTILE_PAYLOAD,
} from '@stillpointlab/common-format/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { CREATE_VALIDITY_EVENT, SongsCreate } from './create.js';

import type { SongsCreateFields } from '../createRules.js';
import type { SongsCreateOps, SongsCreateState } from './create.js';

let host: HTMLDivElement;

function mount(state = {}): SongsCreate {
  host = document.createElement('div');
  document.body.append(host);
  const el = document.createElement('spl-songs-create') as SongsCreate;
  host.append(el);
  el.setState(state);
  return el;
}

afterEach(() => {
  host?.remove();
});

describeAppElementContract<SongsCreateState, SongsCreate>('spl-songs-create', {
  state: {},
  trigger: async (el) => {
    await el.submit();
  },
});

describe('<spl-songs-create>', () => {
  it('defaults to all 5 starter library packs selected and updates summary live', () => {
    const el = mount();
    const checked = [...el.querySelectorAll<HTMLInputElement>('input[data-pack]')].map((cb) => [
      cb.dataset.pack,
      cb.checked,
    ]);
    expect(checked).toEqual([
      ['triads', true],
      ['caged', true],
      ['cowboy', true],
      ['hiddenUpper', true],
      ['noteSets', true],
    ]);
    expect(el.querySelector('#create-songs-summary')?.textContent).toContain('40 voicings');
    expect(el.querySelector('#create-songs-summary')?.textContent).toContain('23 note sets');

    // Start empty clears all checkboxes
    el.querySelector<HTMLButtonElement>('[data-preset="none"]')?.click();
    expect(el.querySelector('#create-songs-summary')?.textContent).toContain('0 voicings');
    expect(el.querySelector('#create-songs-summary')?.textContent).toContain('0 note sets');

    // Select all restores all 5
    el.querySelector<HTMLButtonElement>('[data-preset="all"]')?.click();
    expect(el.querySelector('#create-songs-summary')?.textContent).toContain('40 voicings');
  });

  it('validates pdfDir via checkSongsCreate, fires create-validity, and marks aria-invalid on error', async () => {
    const el = mount();
    const events: boolean[] = [];
    el.addEventListener(CREATE_VALIDITY_EVENT, (e) => {
      events.push((e as CustomEvent<{ valid: boolean }>).detail.valid);
    });

    const pdfInput = el.querySelector<HTMLInputElement>('#create-songs-pdf-dir')!;
    pdfInput.value = '../escape';
    pdfInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(events).toEqual([false]);

    const res = await el.submit();
    expect(res.ok).toBe(false);
    expect(pdfInput.getAttribute('aria-invalid')).toBe('true');
    expect(el.querySelector('#create-songs-error')?.hasAttribute('hidden')).toBe(false);

    pdfInput.value = 'charts/pdfs';
    pdfInput.dispatchEvent(new Event('input', { bubbles: true }));
    expect(events).toEqual([false, true]);
  });

  it('emits create op with title, custom pdfDir, and chosen starterPacks', async () => {
    const el = mount();
    const received: SongsCreateFields[] = [];
    const stop = answerOps<SongsCreateOps>(el, async (op) => {
      received.push(op.input);
      return ok({});
    });

    const title = el.querySelector<HTMLInputElement>('#create-songs-title')!;
    title.value = 'Jazz Study';
    const pdfDir = el.querySelector<HTMLInputElement>('#create-songs-pdf-dir')!;
    pdfDir.value = 'sheets';
    const cowboy = el.querySelector<HTMLInputElement>('input[data-pack="cowboy"]')!;
    cowboy.checked = false;

    const reply = await el.submit();
    stop();
    expect(reply.ok).toBe(true);
    expect(received).toEqual([
      {
        title: 'Jazz Study',
        pdfDir: 'sheets',
        starterPacks: {
          triads: true,
          caged: true,
          cowboy: false,
          hiddenUpper: true,
          noteSets: true,
        },
      },
    ]);
  });

  it('escapes hostile starting values as plain text', () => {
    mount({ title: HOSTILE_PAYLOAD, pdfDir: HOSTILE_PAYLOAD });
    expectNoHostileMarkup(document.body);
  });
});
