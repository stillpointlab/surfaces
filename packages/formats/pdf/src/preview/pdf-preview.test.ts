// What the contract leaves to the format: the words for each state, the three
// failures told apart by pdf.js's errors, the one report of a failure, the
// worker that failed to load, the pages laid out and labelled, a page that
// cannot be drawn, the old source let go, and drawing stopped on leaving the
// page. jsdom has no worker and no canvas that draws: pdf.js and the worker are
// stood in for (`testing/fake-pdfjs.ts`), and each test says when a document
// opens or fails and when a page is drawn.
import { setErrorHandler } from '@stillpointlab/common-format';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  answer,
  FakeDocument,
  type FakeWorker,
  opened,
  pdfjsError,
  resetEngine,
  taskFor,
  workers,
} from '../testing/fake-pdfjs';

import { PackageFiles } from './files';
import { MAX_PAGES } from './layout';
import { LET_GO_MS, runningWorkers } from './page-worker';
import { PdfPreview } from './pdf-preview';

vi.mock('./engine', async () => (await import('../testing/fake-pdfjs')).fakeEngine);
vi.mock('../worker/start', async () => {
  const fake = await import('../testing/fake-pdfjs');
  return { startWorker: vi.fn(fake.startFakeWorker) };
});

const LOAD = "Couldn't load this PDF.";
const READ = "This file can't be read as a PDF.";
const PASSWORD = 'This PDF needs a password.';

const create = (): PdfPreview => document.createElement('pdf-preview') as PdfPreview;
const frameOf = (el: PdfPreview) => el.shadowRoot!.querySelector('.pdf-preview')!;
const statusOf = (el: PdfPreview) => el.shadowRoot!.querySelector('.pdf-preview > .spl-status');
const pagesOf = (el: PdfPreview) => [
  ...el.shadowRoot!.querySelectorAll<HTMLElement>('.pdf-preview__page'),
];
const canvasesOf = (el: PdfPreview) => el.shadowRoot!.querySelectorAll('canvas').length;
const covered = (el: PdfPreview) => el.shadowRoot!.querySelector('.pdf-preview__loading') !== null;

/** A tick, for the microtasks between an answer and what the element does with it. */
const tick = () => new Promise<void>((done) => setTimeout(done, 0));

function shown(src: string, name = 'report.pdf'): PdfPreview {
  const el = create();
  el.setSource(src, name);
  document.body.append(el);
  return el;
}

async function opens(src: string, doc = new FakeDocument(3), name?: string): Promise<PdfPreview> {
  const el = shown(src, name);
  answer(src, doc);
  await el.whenReady();
  return el;
}

describe('pdf-preview', () => {
  beforeEach(() => resetEngine());

  afterEach(async () => {
    document.body.replaceChildren();
    // Leaving the page stops drawing a microtask later.
    await tick();
    setErrorHandler(null);
    vi.unstubAllGlobals();
  });

  it('is defined by its module', () => {
    expect(customElements.get('pdf-preview')).toBe(PdfPreview);
  });

  it('says there is nothing to show without a source', () => {
    const el = create();
    document.body.append(el);

    expect(statusOf(el)?.textContent).toBe('No PDF selected.');
    expect(frameOf(el).hasAttribute('aria-label')).toBe(false);
    expect(el.hasAttribute('ready')).toBe(true);
  });

  it('is loading, labelled with the name, until the document opens and its first page is drawn', async () => {
    const doc = new FakeDocument(2);
    for (const page of doc.pages) page.drawAtOnce = false;
    const el = shown('/files/a.pdf', 'a.pdf');

    expect(frameOf(el).getAttribute('role')).toBe('group');
    expect(frameOf(el).getAttribute('aria-label')).toBe('a.pdf');
    expect(frameOf(el).textContent).toBe('Loading…');
    expect(el.hasAttribute('ready')).toBe(false);

    answer('/files/a.pdf', doc);
    await tick();
    // Laid out, under the cover, until the first page is drawn: never on a time.
    expect(pagesOf(el)).toHaveLength(2);
    expect(covered(el)).toBe(true);
    expect(el.hasAttribute('ready')).toBe(false);

    doc.pages[0].renders[0].draw();
    await el.whenReady();
    expect(covered(el)).toBe(false);
    expect(pagesOf(el)[0].querySelector('canvas')).toBe(doc.pages[0].renders[0].canvas);
  });

  it('opens the source in the page worker, with the package’s files', async () => {
    await opens('/files/a.pdf');

    const task = taskFor('/files/a.pdf')!;
    expect(task.worker).toBe(workers.at(-1));
    expect(task.files).toBe(PackageFiles);
  });

  it('lays out every page at its size, labelled for a screen reader', async () => {
    const doc = new FakeDocument(3);
    // A landscape page among portrait ones.
    Object.assign(doc.pages[1], { width: 792, height: 612 });
    const el = await opens('/files/a.pdf', doc);

    const pages = pagesOf(el);
    expect(pages.map((page) => page.getAttribute('role'))).toEqual(['img', 'img', 'img']);
    expect(pages.map((page) => page.getAttribute('aria-label'))).toEqual([
      'Page 1 of 3',
      'Page 2 of 3',
      'Page 3 of 3',
    ]);
    // As wide as the element allows, up to its size at 100% (96 CSS pixels an inch).
    expect(pages[0].style.width).toBe('min(100%, 816px)');
    expect(pages[0].style.aspectRatio).toBe('612 / 792');
    expect(pages[1].style.width).toBe('min(100%, 1056px)');
    expect(pages[1].style.aspectRatio).toBe('792 / 612');
  });

  it('draws at the screen’s pixel ratio', async () => {
    vi.stubGlobal('devicePixelRatio', 2);
    const el = await opens('/files/a.pdf', new FakeDocument(1));

    const canvas = el.shadowRoot!.querySelector('canvas')!;
    // jsdom lays nothing out, so the page is drawn at its size at 100%: 816 CSS pixels.
    expect(canvas.width).toBe(1632);
    expect(canvas.height).toBe(2112);
  });

  it.each([
    ['a missing file', pdfjsError('ResponseException', 'Unexpected server response (404)'), LOAD],
    [
      'a fetch that failed',
      pdfjsError('UnknownErrorException', 'Failed to fetch', 'TypeError: Failed to fetch'),
      LOAD,
    ],
    ['a file that is not a PDF', pdfjsError('InvalidPDFException', 'Invalid PDF structure.'), READ],
    [
      'a PDF pdf.js cannot read',
      pdfjsError('UnknownErrorException', 'Bad XRef entry', 'FormatError: Bad XRef entry'),
      READ,
    ],
    [
      'a PDF whose password pdf.js stopped asking for',
      pdfjsError('PasswordException', 'No password given'),
      PASSWORD,
    ],
  ])(
    'says %s in its sentence, in place of the pages, and reports it once',
    async (_, error, words) => {
      const handler = vi.fn();
      setErrorHandler(handler);
      const el = shown('/files/a.pdf');

      answer('/files/a.pdf', error);
      await el.whenReady();

      expect(statusOf(el)?.textContent).toBe(words);
      expect(statusOf(el)?.getAttribute('role')).toBe('alert');
      expect(pagesOf(el)).toHaveLength(0);
      expect(handler).toHaveBeenCalledTimes(1);
      expect(handler).toHaveBeenCalledWith('PDF preview failed to load', { src: '/files/a.pdf' });
      // The document is let go: nothing of it is shown.
      expect(taskFor('/files/a.pdf')?.destroyed).toBe(true);
    }
  );

  it('says the first sentence for a source pdf.js cannot read as an address, and reports it', async () => {
    const handler = vi.fn();
    setErrorHandler(handler);
    // pdf.js throws on it at once, not in its promise.
    const el = shown('http://[');
    await el.whenReady();

    expect(statusOf(el)?.textContent).toBe(LOAD);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith('PDF preview failed to load', { src: 'http://[' });
  });

  it.each([0, -1, Number.NaN])(
    'says a file whose count of pages is %s cannot be read, and reports it',
    async (count) => {
      const handler = vi.fn();
      setErrorHandler(handler);
      const doc = new FakeDocument(1);
      doc.claims = count;
      const el = shown('/files/a.pdf');

      answer('/files/a.pdf', doc);
      await el.whenReady();

      expect(statusOf(el)?.textContent).toBe(READ);
      expect(pagesOf(el)).toHaveLength(0);
      expect(handler).toHaveBeenCalledTimes(1);
      expect(taskFor('/files/a.pdf')?.destroyed).toBe(true);
    }
  );

  it('says a file it cannot lay out cannot be read, and reports it', async () => {
    const handler = vi.fn();
    setErrorHandler(handler);
    const doc = new FakeDocument(2);
    // pdf.js read the first page, and its size cannot be had: the column throws.
    doc.pages[0].getViewport = () => {
      throw new TypeError('Bad MediaBox');
    };
    const el = shown('/files/a.pdf');

    answer('/files/a.pdf', doc);
    await el.whenReady();

    expect(statusOf(el)?.textContent).toBe(READ);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(taskFor('/files/a.pdf')?.destroyed).toBe(true);
  });

  it('lays out the first pages, up to the bound, of a file that says it has more, and says so', async () => {
    const doc = new FakeDocument(2);
    doc.claims = 2 ** 32;
    // The first page's size alone is answered; the others' wait, as a worker's would.
    doc.readAtOnce = false;
    const el = shown('/files/a.pdf');

    answer('/files/a.pdf', doc);
    await tick();
    doc.answerReads();
    await el.whenReady();

    const pages = pagesOf(el);
    expect(pages).toHaveLength(MAX_PAGES);
    expect(pages[0].getAttribute('aria-label')).toBe('Page 1 of 4294967296');
    const more = el.shadowRoot!.querySelector('.pdf-preview__pages > .spl-notice')!;
    expect(more.textContent).toBe(
      'This PDF says it has 4,294,967,296 pages. Only the first 10,000 are shown.'
    );
    // Above the first page, so it is read and seen first.
    expect(more.nextElementSibling).toBe(pages[0]);
    expect(pages[0].querySelector('canvas')).not.toBeNull();
    expect(statusOf(el)).toBeNull();
  });

  it('lays out every page, and says nothing more, of a file at the bound', async () => {
    const doc = new FakeDocument(MAX_PAGES);
    doc.readAtOnce = false;
    const el = shown('/files/a.pdf');
    answer('/files/a.pdf', doc);
    await tick();
    doc.answerReads();
    await el.whenReady();

    expect(pagesOf(el)).toHaveLength(MAX_PAGES);
    expect(el.shadowRoot!.querySelector('.spl-notice')).toBeNull();
  });

  it('says the first sentence for a worker that fails to load, and starts another for the next PDF', async () => {
    const handler = vi.fn();
    setErrorHandler(handler);
    // The document's own worker, which has not said it started.
    const el = shown('/files/a.pdf');
    await tick();
    const worker = workers.at(-1)!;
    expect(taskFor('/files/a.pdf')?.worker).toBe(worker);

    // pdf.js never hears it: it would wait for ever for an answer.
    worker.failToLoad();
    await el.whenReady();

    expect(statusOf(el)?.textContent).toBe(LOAD);
    expect(worker.terminated).toBe(true);
    expect(handler).toHaveBeenCalledTimes(1);

    const next = await opens('/files/b.pdf');
    expect(workers.at(-1)).not.toBe(worker);
    expect(taskFor('/files/b.pdf')?.worker).toBe(workers.at(-1));
    expect(next.shadowRoot!.querySelector('canvas')).not.toBeNull();
  });

  it('says the first sentence where no worker can start', async () => {
    const { startWorker } = await import('../worker/start');
    // A document whose worker failed to load: the next one starts another.
    const el = shown('/files/a.pdf');
    await tick();
    workers.at(-1)!.dispatchEvent(new Event('error'));
    await el.whenReady();
    vi.mocked(startWorker).mockImplementationOnce(() => {
      throw new ReferenceError('Worker is not defined');
    });

    const next = shown('/files/b.pdf');
    await next.whenReady();

    expect(statusOf(next)?.textContent).toBe(LOAD);
  });

  it('gives each document a worker of its own, and takes an error after it started as no failure of a load', async () => {
    const before = runningWorkers();
    const first = await opens('/files/a.pdf');
    const worker = workers.at(-1)!;
    worker.start();
    worker.failToLoad();
    const second = await opens('/files/b.pdf');

    expect(taskFor('/files/a.pdf')?.worker).toBe(worker);
    expect(taskFor('/files/b.pdf')?.worker).not.toBe(worker);
    expect(worker.terminated).toBe(false);
    expect(runningWorkers()).toBe(before + 2);
    expect(statusOf(first)).toBeNull();
    expect(statusOf(second)).toBeNull();
  });

  it('ends the worker of a document let go once pdf.js has let it go', async () => {
    const el = await opens('/files/a.pdf');
    const worker = workers.at(-1)!;

    el.setSource('/files/b.pdf');
    expect(taskFor('/files/a.pdf')?.destroyed).toBe(true);
    await tick();

    expect(worker.terminated).toBe(true);
    expect(taskFor('/files/b.pdf')?.worker).not.toBe(worker);
  });

  it('ends a busy worker a moment after its document is let go, and the next document waits for none of it', async () => {
    vi.useFakeTimers();
    try {
      const el = shown('/files/a.pdf');
      await vi.advanceTimersByTimeAsync(0);
      const busy = taskFor('/files/a.pdf')!;
      busy.busy = true;
      const worker = workers.at(-1)!;

      el.setSource('/files/b.pdf');
      await vi.advanceTimersByTimeAsync(0);
      // The next document opens in a worker of its own at once.
      const next = taskFor('/files/b.pdf')!;
      expect(next.worker).not.toBe(worker);
      answer('/files/b.pdf', new FakeDocument(1));
      await vi.advanceTimersByTimeAsync(0);
      expect(el.hasAttribute('ready')).toBe(true);
      expect(worker.terminated).toBe(false);

      // pdf.js would answer only once its work is done: the time ends it.
      await vi.advanceTimersByTimeAsync(LET_GO_MS);
      expect(worker.terminated).toBe(true);
      busy.finishWork();
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    [
      'a failure',
      async (el: PdfPreview) => {
        answer('/files/a.pdf', pdfjsError('InvalidPDFException', 'Invalid PDF structure.'));
        await el.whenReady();
      },
    ],
    [
      'a password asked for, then the empty source',
      async (el: PdfPreview) => {
        void taskFor('/files/a.pdf')!.ask();
        await el.whenReady();
        el.setSource('');
      },
    ],
    [
      'a quick run of new sources, then the empty one',
      async (el: PdfPreview) => {
        el.setSource('/files/b.pdf');
        await tick();
        el.setSource('/files/c.pdf');
        el.setSource('/files/d.pdf');
        await tick();
        el.setSource('');
      },
    ],
    [
      'the empty source out of the page',
      async (el: PdfPreview) => {
        answer('/files/a.pdf', new FakeDocument(1));
        await el.whenReady();
        el.remove();
        el.setSource('');
      },
    ],
  ])('leaves no worker running after %s', async (_, act) => {
    const before = runningWorkers();
    const from = workers.length;
    const el = shown('/files/a.pdf');
    await tick();
    expect(runningWorkers()).toBe(before + 1);

    await act(el);
    await tick();

    expect(runningWorkers()).toBe(before);
    expect(workers.slice(from).filter((worker) => !worker.terminated)).toEqual([]);
  });

  it('opens two elements side by side, each in its own worker, and ends each as it lets go', async () => {
    const before = runningWorkers();
    const a = await opens('/files/a.pdf');
    const b = await opens('/files/b.pdf');
    const [first, second] = [taskFor('/files/a.pdf')!.worker, taskFor('/files/b.pdf')!.worker];

    expect(first).not.toBe(second);
    expect(a.shadowRoot!.querySelector('canvas')).not.toBeNull();
    expect(b.shadowRoot!.querySelector('canvas')).not.toBeNull();

    a.setSource('');
    await tick();
    expect((first as unknown as FakeWorker).terminated).toBe(true);
    expect((second as unknown as FakeWorker).terminated).toBe(false);
    expect(b.shadowRoot!.querySelector('canvas')).not.toBeNull();
    b.setSource('');
    await tick();
    expect(runningWorkers()).toBe(before);
  });

  it('says a page that cannot be drawn in its own place, and draws the others', async () => {
    const doc = new FakeDocument(3);
    doc.pages[0].drawAtOnce = false;
    const el = shown('/files/a.pdf');
    answer('/files/a.pdf', doc);
    await tick();

    doc.pages[0].renders[0].fail(new Error('Invalid content stream'));
    await el.whenReady();
    await tick();

    const pages = pagesOf(el);
    expect(pages[0].textContent).toBe("This page couldn't be drawn.");
    expect(pages[0].querySelector('canvas')).toBeNull();
    expect(pages[1].querySelector('canvas')).not.toBeNull();
    expect(pages[2].querySelector('canvas')).not.toBeNull();
    expect(statusOf(el)).toBeNull();
  });

  it('lets the old source go for a new one, and hears only the new one', async () => {
    const handler = vi.fn();
    setErrorHandler(handler);
    const el = await opens('/files/a.pdf', new FakeDocument(2));
    const canvas = el.shadowRoot!.querySelector('canvas')!;

    el.setSource('/files/b.pdf', 'b.pdf');

    // Destroyed, which ends its download, and its canvases given back.
    expect(taskFor('/files/a.pdf')?.destroyed).toBe(true);
    expect(canvas.width).toBe(0);
    expect(canvasesOf(el)).toBe(0);
    expect(frameOf(el).getAttribute('aria-label')).toBe('b.pdf');
    expect(el.hasAttribute('ready')).toBe(false);

    answer('/files/b.pdf', new FakeDocument(1));
    await el.whenReady();
    expect(pagesOf(el)).toHaveLength(1);
    expect(handler).not.toHaveBeenCalled();
  });

  it('lets a source still loading go, and never shows it', async () => {
    const el = shown('/files/a.pdf');
    await tick();
    const old = taskFor('/files/a.pdf')!;

    el.setSource('/files/b.pdf', 'b.pdf');
    expect(old.destroyed).toBe(true);
    // What the one let go says late is about a source no longer shown.
    old.open(new FakeDocument(5));
    await tick();
    expect(pagesOf(el)).toHaveLength(0);
    expect(el.hasAttribute('ready')).toBe(false);

    answer('/files/b.pdf', new FakeDocument(1));
    await el.whenReady();
    expect(pagesOf(el)).toHaveLength(1);
  });

  it('lets the source go when it is taken away', async () => {
    const el = await opens('/files/a.pdf');

    el.setSource('');

    expect(taskFor('/files/a.pdf')?.destroyed).toBe(true);
    expect(statusOf(el)?.textContent).toBe('No PDF selected.');
    expect(frameOf(el).hasAttribute('aria-label')).toBe(false);
    expect(el.hasAttribute('ready')).toBe(true);
  });

  it('lets the source go when it is taken away out of the page, and loads nothing there', async () => {
    const el = await opens('/files/a.pdf', new FakeDocument(2));
    const canvas = el.shadowRoot!.querySelector('canvas')!;
    el.remove();

    // A host lets a file go so from its own disconnectedCallback.
    el.setSource('');

    expect(taskFor('/files/a.pdf')?.destroyed).toBe(true);
    expect(canvas.width).toBe(0);
    expect(canvasesOf(el)).toBe(0);
    expect(statusOf(el)?.textContent).toBe('No PDF selected.');
    expect(el.hasAttribute('ready')).toBe(false);

    document.body.append(el);
    await el.whenReady();
    expect(statusOf(el)?.textContent).toBe('No PDF selected.');
    expect(opened).toHaveLength(1);
  });

  it('lets the old source go for a new one out of the page, and opens the new one once back', async () => {
    const el = await opens('/files/a.pdf');
    el.remove();

    el.setSource('/files/b.pdf', 'b.pdf');
    await tick();

    expect(taskFor('/files/a.pdf')?.destroyed).toBe(true);
    expect(taskFor('/files/b.pdf')).toBeUndefined();

    document.body.append(el);
    answer('/files/b.pdf', new FakeDocument(1));
    await el.whenReady();
    expect(pagesOf(el)).toHaveLength(1);
    expect(frameOf(el).getAttribute('aria-label')).toBe('b.pdf');
  });

  it('relabels the pages for a new name, without opening again', async () => {
    const el = await opens('/files/a.pdf', new FakeDocument(1), 'old name');
    const count = opened.length;

    el.setSource('/files/a.pdf', 'new name');

    expect(frameOf(el).getAttribute('aria-label')).toBe('new name');
    expect(opened).toHaveLength(count);
    expect(el.hasAttribute('ready')).toBe(true);
  });

  it('stops drawing when it leaves the page, keeps the document, and draws again when put back', async () => {
    const doc = new FakeDocument(1);
    doc.pages[0].drawAtOnce = false;
    const el = shown('/files/a.pdf');
    answer('/files/a.pdf', doc);
    await tick();
    const drawing = doc.pages[0].renders[0];

    el.remove();
    expect(el.hasAttribute('ready')).toBe(false);
    await tick();
    expect(drawing.cancelled).toBe(true);
    expect(taskFor('/files/a.pdf')?.destroyed).toBe(false);

    doc.pages[0].drawAtOnce = true;
    document.body.append(el);
    await el.whenReady();
    expect(opened).toHaveLength(1);
    expect(doc.pages[0].renders).toHaveLength(2);
    expect(el.shadowRoot!.querySelector('canvas')).toBe(doc.pages[0].renders[1].canvas);
  });

  it('keeps drawing through a move, out of the page and back in one task', async () => {
    const doc = new FakeDocument(1);
    doc.pages[0].drawAtOnce = false;
    const el = create();
    el.setSource('/files/a.pdf', 'a.pdf');
    const first = document.createElement('div');
    const second = document.createElement('div');
    document.body.append(first, second);
    first.append(el);
    answer('/files/a.pdf', doc);
    await tick();

    second.append(el);
    await tick();
    expect(doc.pages[0].renders[0].cancelled).toBe(false);

    doc.pages[0].renders[0].draw();
    await el.whenReady();
  });
});

describe('pdf-preview near view', () => {
  // The pages in view, as an IntersectionObserver of the column would say.
  let observers: { callback: IntersectionObserverCallback; targets: Element[] }[] = [];

  function scrollTo(...pages: number[]): void {
    for (const { callback, targets } of observers) {
      const entries = targets.map((target) => ({
        target,
        isIntersecting: pages.includes(Number((target as HTMLElement).dataset.page)),
      }));
      callback(entries as unknown as IntersectionObserverEntry[], {} as IntersectionObserver);
    }
  }

  beforeEach(() => {
    resetEngine();
    observers = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        private readonly seen: { callback: IntersectionObserverCallback; targets: Element[] };
        constructor(callback: IntersectionObserverCallback) {
          this.seen = { callback, targets: [] };
          observers.push(this.seen);
        }
        observe(target: Element) {
          this.seen.targets.push(target);
        }
        disconnect() {
          observers = observers.filter((observer) => observer !== this.seen);
        }
      }
    );
  });

  afterEach(async () => {
    document.body.replaceChildren();
    await tick();
    vi.unstubAllGlobals();
  });

  const drawn = (el: PdfPreview) =>
    pagesOf(el)
      .filter((page) => page.querySelector('canvas'))
      .map((page) => Number(page.dataset.page));

  it('draws the pages in view and two either side, and gives back the canvases of pages far off', async () => {
    const doc = new FakeDocument(200);
    const el = await opens('/files/long.pdf', doc);
    scrollTo(1);
    await tick();
    expect(drawn(el)).toEqual([1, 2, 3]);

    scrollTo(100, 101);
    await tick();
    expect(drawn(el)).toEqual([98, 99, 100, 101, 102, 103]);
    expect(doc.pages[0].cleanups).toBe(1);
    // Never one canvas a page.
    expect(canvasesOf(el)).toBe(6);

    scrollTo(200);
    await tick();
    expect(drawn(el)).toEqual([198, 199, 200]);
  });

  it('draws the pages in view first', async () => {
    const doc = new FakeDocument(20);
    await opens('/files/long.pdf', doc);
    scrollTo(1);
    await tick();
    for (const page of doc.pages) page.drawAtOnce = false;

    scrollTo(10);
    await tick();
    const first = doc.pages.find((page) => page.number > 3 && page.renders.length > 0)!;
    expect(first.number).toBe(10);
  });

  it('cancels a page that leaves the neighbourhood before it is drawn', async () => {
    const doc = new FakeDocument(50);
    const el = await opens('/files/long.pdf', doc);
    scrollTo(1);
    await tick();
    doc.pages[29].drawAtOnce = false;

    scrollTo(30);
    await tick();
    const drawing = doc.pages[29].renders[0];
    scrollTo(1);
    await tick();

    expect(drawing.cancelled).toBe(true);
    expect(drawn(el)).toEqual([1, 2, 3]);
  });

  const busy = (el: PdfPreview) =>
    pagesOf(el)
      .filter((page) => page.getAttribute('aria-busy') === 'true')
      .map((page) => Number(page.dataset.page));

  it('marks a page near view as being drawn until it is drawn or cannot be, and no page far off', async () => {
    const doc = new FakeDocument(50);
    const el = await opens('/files/long.pdf', doc);
    scrollTo(1);
    await tick();
    expect(busy(el)).toEqual([]);
    for (const page of doc.pages) page.drawAtOnce = false;

    scrollTo(30);
    await tick();
    // The five near view, none drawn yet; the pages left behind are far off.
    expect(busy(el)).toEqual([28, 29, 30, 31, 32]);
    expect(pagesOf(el)[0].hasAttribute('aria-busy')).toBe(false);

    doc.pages[29].renders[0].draw();
    await tick();
    expect(busy(el)).not.toContain(30);
    expect(drawn(el)).toContain(30);

    const next = doc.pages.find(
      (page) => page.number >= 28 && page.number !== 30 && page.renders.length > 0
    )!;
    next.renders[0].fail(new Error('Invalid content stream'));
    await tick();
    expect(busy(el)).not.toContain(next.number);
    expect(pagesOf(el)[next.number - 1].textContent).toBe("This page couldn't be drawn.");

    // Scrolled back: the pages there are drawn, and those left are far off again.
    for (const page of doc.pages) page.drawAtOnce = true;
    scrollTo(1);
    await tick();
    expect(busy(el)).toEqual([]);
  });

  it('takes the marks away when drawing stops, out of the page', async () => {
    const doc = new FakeDocument(5);
    for (const page of doc.pages) page.drawAtOnce = false;
    const el = shown('/files/a.pdf');
    answer('/files/a.pdf', doc);
    await tick();
    scrollTo(1);
    await tick();
    expect(busy(el)).toEqual([1, 2, 3]);

    el.remove();
    await tick();
    expect(busy(el)).toEqual([]);
  });
});

describe('pdf-preview as its width changes', () => {
  let resized: ResizeObserverCallback | null = null;

  beforeEach(() => {
    resetEngine();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          resized = callback;
        }
        observe() {}
        disconnect() {}
      }
    );
  });

  afterEach(async () => {
    vi.useRealTimers();
    document.body.replaceChildren();
    await tick();
    vi.unstubAllGlobals();
  });

  it('draws the drawn pages again once the width has settled, and not before', async () => {
    const doc = new FakeDocument(1);
    const el = await opens('/files/a.pdf', doc);
    const column = el.shadowRoot!.querySelector<HTMLElement>('.pdf-preview__pages')!;
    const page = pagesOf(el)[0];
    let width = 600;
    Object.defineProperty(column, 'clientWidth', { get: () => width + 32 });
    page.getBoundingClientRect = () => ({ width }) as DOMRect;
    vi.useFakeTimers();

    for (const next of [500, 450, 400]) {
      width = next;
      resized!([], {} as ResizeObserver);
      vi.advanceTimersByTime(100);
    }
    expect(doc.pages[0].renders).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(200);
    expect(doc.pages[0].renders).toHaveLength(2);
    // Drawn at the width it settled at.
    expect(doc.pages[0].renders[1].scale).toBeCloseTo(400 / 612);
    vi.useRealTimers();
    await tick();
    expect(el.shadowRoot!.querySelector('canvas')).toBe(doc.pages[0].renders[1].canvas);
  });
});

describe('pdf-preview as the screen’s pixel ratio changes', () => {
  // The queries made of `matchMedia`, each with the listeners it holds.
  let queries: { media: string; listeners: Set<() => void> }[] = [];

  /** The screen's pixel ratio is now `ratio`: what no longer matches says so. */
  function moveTo(ratio: number): void {
    vi.stubGlobal('devicePixelRatio', ratio);
    for (const query of queries) {
      if (query.media === `(resolution: ${ratio}dppx)`) continue;
      for (const listener of [...query.listeners]) {
        query.listeners.delete(listener);
        listener();
      }
    }
  }

  const listening = () =>
    queries.filter((query) => query.listeners.size > 0).map((query) => query.media);

  beforeEach(() => {
    resetEngine();
    queries = [];
    vi.stubGlobal('devicePixelRatio', 1);
    vi.stubGlobal('matchMedia', (media: string) => {
      const query = { media, listeners: new Set<() => void>() };
      queries.push(query);
      return {
        media,
        addEventListener(_: string, listener: () => void, options?: AddEventListenerOptions) {
          query.listeners.add(listener);
          options?.signal?.addEventListener('abort', () => query.listeners.delete(listener));
        },
      };
    });
  });

  afterEach(async () => {
    vi.useRealTimers();
    document.body.replaceChildren();
    await tick();
    vi.unstubAllGlobals();
  });

  it('draws the drawn pages again for a new ratio, once it has settled, and listens for the next', async () => {
    const doc = new FakeDocument(1);
    const el = await opens('/files/a.pdf', doc);
    expect(listening()).toEqual(['(resolution: 1dppx)']);
    vi.useFakeTimers();

    moveTo(2);
    expect(listening()).toEqual(['(resolution: 2dppx)']);
    vi.advanceTimersByTime(100);
    expect(doc.pages[0].renders).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(100);
    expect(doc.pages[0].renders).toHaveLength(2);
    vi.useRealTimers();
    await tick();
    // jsdom lays nothing out: 816 CSS pixels, at two canvas pixels each.
    const canvas = el.shadowRoot!.querySelector('canvas')!;
    expect(canvas).toBe(doc.pages[0].renders[1].canvas);
    expect(canvas.width).toBe(1632);
  });

  it('stops listening when drawing stops, and listens again when it starts', async () => {
    const el = await opens('/files/a.pdf', new FakeDocument(1));

    el.remove();
    await tick();
    expect(listening()).toEqual([]);

    document.body.append(el);
    expect(listening()).toEqual(['(resolution: 1dppx)']);
  });
});
