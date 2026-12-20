// What the page and the image format's worker say to each other. A save's work
// on the full-size picture is one question and one answer; the worker says
// `hello` first, once its script has loaded, so the page can tell a worker that
// never started from one that failed at its work.

import type { Writing } from '../editor/kinds';
import type { Transform } from '../editor/transform';

/** The page's question: write `source` under `transform`, as `writing` says. */
export interface WorkRequest {
  source: Blob;
  transform: Transform;
  writing: Writing;
}

/** The worker's first word, sent once as its script starts. */
export interface WorkHello {
  hello: true;
}

/** The worker's answer: the written file, or why there is none, in words a host may show. */
export type WorkAnswer = { ok: true; bytes: Blob } | { ok: false; message: string };

export type WorkMessage = WorkHello | WorkAnswer;
