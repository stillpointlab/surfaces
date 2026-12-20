// The `./worker` entry: the image editor's work on the full-size picture, off
// the page's main thread (see "Workers" in the root README). A save decodes the
// source, cuts, resizes and turns it, and encodes the result; in the page that
// froze it for as long as the work took. Here it is the same code
// (`written`, in `../editor/picture`), on an `OffscreenCanvas`, with a decode
// that keeps off the page's thread in Firefox too (`./decode`).
//
// One worker does one save: the page starts it, asks once, and ends it when it
// has answered, so the full-size picture's memory goes with it.

import { written } from '../editor/picture';

import { decodeOffThread } from './decode';

import type { WorkMessage, WorkRequest } from './protocol';

/** The part of a worker's global this file uses. */
interface Scope {
  onmessage: ((event: MessageEvent<WorkRequest>) => void) | null;
  postMessage(message: WorkMessage): void;
}

const scope = globalThis as unknown as Scope;

async function answer({ source, transform, writing }: WorkRequest): Promise<void> {
  try {
    scope.postMessage({
      ok: true,
      bytes: await written(source, transform, writing, decodeOffThread),
    });
  } catch (error) {
    scope.postMessage({
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

scope.onmessage = (event) => void answer(event.data);
scope.postMessage({ hello: true });
