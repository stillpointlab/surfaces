// The host-contract conformance suite for the element this format ships. jsdom
// has no worker and no canvas that draws, so pdf.js and the worker are stood in
// for (`testing/fake-pdfjs.ts`): the hooks say the document opened (and its
// page is drawn at once) or failed to load.
import { describeUrlPreviewContract } from '@stillpointlab/common-format/testing';
import { afterEach, expect, vi } from 'vitest';

import { answer, FakeDocument, pdfjsError, resetEngine, taskFor } from './testing/fake-pdfjs';

import './preview';

import type { PdfPreview } from './preview/pdf-preview';

vi.mock('./preview/engine', async () => (await import('./testing/fake-pdfjs')).fakeEngine);
vi.mock('./worker/start', async () => ({
  startWorker: (await import('./testing/fake-pdfjs')).startFakeWorker,
}));

afterEach(() => resetEngine());

const src = '/files/report.pdf';
const sourceOf = (el: PdfPreview) => el.getAttribute('src') ?? '';
const missing = () => pdfjsError('ResponseException', 'Unexpected server response (404)');
const frameOf = (el: PdfPreview) => el.shadowRoot?.querySelector('.pdf-preview');

describeUrlPreviewContract<PdfPreview>('pdf-preview', {
  src,
  name: 'report.pdf',
  load: (el) => answer(sourceOf(el), new FakeDocument(2)),
  fail: (el) => answer(sourceOf(el), missing()),
  hold: (el) => {
    const held = sourceOf(el);
    // Its task, once the engine has it; until then, the answer waiting for it.
    const late = (outcome: FakeDocument | Error) => {
      const task = taskFor(held);
      if (!task) return;
      if (outcome instanceof FakeDocument) task.open(outcome);
      else task.fail(outcome);
    };
    return { load: () => late(new FakeDocument(1)), fail: () => late(missing()) };
  },
  shows: (el, shown, name) => {
    expect(frameOf(el)?.getAttribute('aria-label')).toBe(name);
    // Once the engine has it, it is the source the element was given.
    const task = taskFor(shown);
    if (task) expect(task.destroyed).toBe(false);
  },
  empty: (el) => {
    expect(frameOf(el)?.textContent).toBe('No PDF selected.');
    expect(el.shadowRoot?.querySelector('canvas')).toBeNull();
    // A document it had is let go: destroyed, its download ended.
    const task = taskFor(src);
    if (task) expect(task.destroyed).toBe(true);
  },
});
