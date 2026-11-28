// A worker for pdf.js, one for each document, started when the document is
// opened and ended when it is let go. Here, in a module the preview's element
// imports statically, so `startWorker()` is built into the preview entry's own
// file (see "Workers" in the root README).
//
// One document's worker each, and not one for the page, since a worker busy
// with a page cannot be interrupted: pdf.js answers the document's destroy only
// once the work in hand is done, and a page with one huge image took 7 to 15 s
// to decode. A shared worker made the next PDF wait that long at "Loading…".

import { startWorker } from '../worker/start';

/**
 * How long a document let go has for its worker to say it is done, in ms,
 * before the worker is ended all the same. An idle worker answers in a few
 * milliseconds, and pdf.js then cancels the document's download and clears
 * what it holds for it; a busy one would answer only once its work is done.
 */
export const LET_GO_MS = 1_000;

/** A document's worker, a promise that rejects if it fails to load, and its end. */
export interface PageWorker {
  readonly worker: Worker;
  readonly failed: Promise<never>;
  /** End the worker: nothing more runs in it. Idempotent. */
  end(): void;
}

/** How many workers are running now: one for each document not yet let go. */
let running = 0;

/** The count of workers running, for the tests: none once every document is let go. */
export function runningWorkers(): number {
  return running;
}

/**
 * A new worker for one document. Throws where there is no `Worker` (jsdom).
 *
 * Handed a port, pdf.js never hears that the worker failed to load: it sends
 * its request and waits for ever. So the worker's `error` is heard here, until
 * the worker's first message (pdf.js's worker says "ready" as soon as it has
 * started); after that an error is pdf.js's to report, as pdf.js does for a
 * worker it starts itself. A worker that failed to load is ended; the next
 * document starts another.
 */
export function pageWorker(): PageWorker {
  const worker = startWorker();
  running += 1;
  let started = false;
  let ended = false;
  let fail: (error: Error) => void = () => undefined;
  const failed = new Promise<never>((_resolve, reject) => {
    fail = reject;
  });
  // Raced against the document's loading: one that settled first leaves this unheard.
  failed.catch(() => undefined);
  const end = () => {
    if (ended) return;
    ended = true;
    running -= 1;
    worker.terminate();
  };
  worker.addEventListener('message', () => (started = true), { once: true });
  worker.addEventListener('error', (event) => {
    if (started || ended) return;
    end();
    const message = event instanceof ErrorEvent && event.message ? `: ${event.message}` : '';
    fail(new Error(`The PDF worker failed to load${message}`));
  });
  return { worker, failed, end };
}

/**
 * Let a document go: destroy its loading task, which ends its download once
 * the worker answers, and end its worker then, or after `LET_GO_MS` if it has
 * not answered by then. The next document has a worker of its own, so it waits
 * for neither.
 */
export function letDocumentGo(
  task: { destroy(): Promise<void> } | null,
  worker: PageWorker | null
): void {
  if (!task) {
    worker?.end();
    return;
  }
  // A task whose worker never started never finishes setting up: the time ends it.
  const destroyed = task.destroy().catch(() => undefined);
  if (!worker) return;
  const timer = setTimeout(() => worker.end(), LET_GO_MS);
  void destroyed.then(() => {
    clearTimeout(timer);
    worker.end();
  });
}
