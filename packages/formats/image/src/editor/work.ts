/// <reference lib="dom" />
// A save's work on the full-size picture, done in the format's worker so the
// page stays live while it runs, and in the page where there is no worker.
//
// The worker is one the host serves (`../worker/start`). A page that cannot
// start it (a browser test page without workers, a host that did not ship the
// file, a policy that refuses it) hears so before the worker says `hello`, and
// every save after works in the page, as all of them did before. A worker that
// started and then failed at its work is another matter: that save is worked
// again in the page, and the next one tries a worker again.

import { startWorker } from '../worker/start';

import { written } from './picture';

import type { WorkAnswer, WorkMessage, WorkRequest } from '../worker/protocol';
import type { Writing } from './kinds';
import type { Transform } from './transform';

/** How a worker is started; the tests give their own. */
export type WorkerStarter = () => Worker;

/** Why a worker gave no answer. */
type Silence = 'never-started' | 'failed-at-work';

/** Set once a worker could not be started: this page works its saves itself. */
let noWorker = false;

/** Forget that a worker could not be started. For the tests. */
export function resetWork(): void {
  noWorker = false;
}

/**
 * The file a save writes of `source` under `t`, as `writing` says. Rejects in
 * the words `render` and `encode` reject in, wherever the work was done.
 */
export async function workFull(
  source: Blob,
  t: Transform,
  writing: Writing,
  start: WorkerStarter = startWorker
): Promise<Blob> {
  if (!noWorker) {
    const answer = await askWorker({ source, transform: t, writing }, start);
    if (answer === 'never-started') noWorker = true;
    else if (answer !== 'failed-at-work') {
      if (answer.ok) return answer.bytes;
      throw new Error(answer.message);
    }
  }
  return written(source, t, writing);
}

/** One worker, one question: its answer, or why it gave none. It is ended either way. */
function askWorker(request: WorkRequest, start: WorkerStarter): Promise<WorkAnswer | Silence> {
  let worker: Worker;
  try {
    worker = start();
  } catch {
    return Promise.resolve('never-started');
  }
  return new Promise((resolve) => {
    let greeted = false;
    const done = (answer: WorkAnswer | Silence): void => {
      worker.terminate();
      resolve(answer);
    };
    const silent = (): void => done(greeted ? 'failed-at-work' : 'never-started');
    worker.onmessage = (event: MessageEvent<WorkMessage>) => {
      const message = event.data;
      if ('hello' in message) greeted = true;
      else done(message);
    };
    worker.onerror = (event) => {
      // The page's own handler for errors is not told of a worker it can do without.
      event.preventDefault();
      silent();
    };
    worker.onmessageerror = silent;
    try {
      worker.postMessage(request);
    } catch {
      silent();
    }
  });
}
