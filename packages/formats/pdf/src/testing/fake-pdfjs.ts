// Stand-ins for pdf.js and the page's worker in jsdom, which has neither a
// `Worker` nor a canvas that draws. The element's tests mock `../preview/engine`
// with `fakeEngine` and `../worker/start` with `startFakeWorker`, and say from
// here when a document opens or fails, when a page has been drawn, and when its
// text has been laid.

/** An error as pdf.js passes one from its worker: by its name. */
export function pdfjsError(name: string, message = name, details?: string): Error {
  const error = new Error(message) as Error & { details?: string };
  error.name = name;
  if (details !== undefined) error.details = details;
  return error;
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** One render of a page: drawn when the test says, or cancelled by the element. */
export interface FakeRender {
  readonly page: FakePage;
  readonly canvas: HTMLCanvasElement;
  readonly scale: number;
  cancelled: boolean;
  draw(): void;
  fail(error?: unknown): void;
}

/** A page of a fake document, `width` by `height` PDF units at 100%. */
export class FakePage {
  readonly renders: FakeRender[] = [];
  /** Each text layer made for the page, in order. */
  readonly texts: FakeTextLayer[] = [];
  cleanups = 0;
  /** Draw every render at once, as it is asked for. */
  drawAtOnce = true;
  /** Its text, one string a span; none, as a scan has none, unless a test gives it some. */
  text: string[] = [];
  /** Lay every text layer at once, as it is asked for. */
  textAtOnce = true;

  constructor(
    readonly number: number,
    readonly width = 612,
    readonly height = 792
  ) {}

  getViewport({ scale }: { scale: number }) {
    return { width: this.width * scale, height: this.height * scale, scale, userUnit: 1 };
  }

  /** What the text layer is given: here, the page it reads its text from. */
  streamTextContent(): { page: FakePage } {
    return { page: this };
  }

  render({ canvas, viewport }: { canvas: HTMLCanvasElement; viewport: { scale: number } }) {
    const done = deferred<void>();
    const render: FakeRender = {
      page: this,
      canvas,
      scale: viewport.scale,
      cancelled: false,
      draw: () => done.resolve(),
      fail: (error = new Error('bad page')) => done.reject(error),
    };
    this.renders.push(render);
    if (this.drawAtOnce) queueMicrotask(() => render.draw());
    return {
      promise: done.promise,
      cancel: () => {
        render.cancelled = true;
        done.reject(pdfjsError('RenderingCancelledException', 'Rendering cancelled'));
      },
    };
  }

  cleanup(): boolean {
    this.cleanups += 1;
    return true;
  }
}

/**
 * pdf.js's `TextLayer`, as the page column uses it: made with a page's text
 * content, its container and a viewport; `render` lays a span for each of the
 * page's strings (at once, or when the test says), `cancel` rejects it as
 * pdf.js does, and `update` is heard.
 */
export class FakeTextLayer {
  readonly page: FakePage;
  readonly container: HTMLElement;
  readonly viewports: { scale: number }[] = [];
  cancelled = false;
  private readonly done = deferred<void>();

  constructor({
    textContentSource,
    container,
    viewport,
  }: {
    textContentSource: { page: FakePage };
    container: HTMLElement;
    viewport: { scale: number };
  }) {
    this.page = textContentSource.page;
    this.container = container;
    this.viewports.push(viewport);
    this.page.texts.push(this);
    this.done.promise.catch(() => undefined);
  }

  render(): Promise<void> {
    if (this.page.textAtOnce) queueMicrotask(() => this.lay());
    return this.done.promise;
  }

  /** Lay the page's text: what pdf.js does as its text content arrives. */
  lay(): void {
    if (this.cancelled) return;
    for (const string of this.page.text) {
      const span = document.createElement('span');
      span.setAttribute('role', 'presentation');
      span.textContent = string;
      this.container.append(span);
    }
    this.done.resolve();
  }

  /** pdf.js could not read the page's text. */
  fail(error: unknown = new Error('bad text')): void {
    this.done.reject(error);
  }

  update({ viewport }: { viewport: { scale: number } }): void {
    this.viewports.push(viewport);
  }

  cancel(): void {
    this.cancelled = true;
    this.done.reject(pdfjsError('AbortException', 'TextLayer task cancelled.'));
  }
}

/**
 * A fake document of `count` pages; a page number in `unreadable` cannot be
 * read. Each page asked for is heard, and answered at once or when the test says.
 */
export class FakeDocument {
  readonly pages: FakePage[];
  /** Each page number asked for, in order. */
  readonly asked: number[] = [];
  /** Answer every read at once, as it is asked for; when false, `answerReads` answers them. */
  readAtOnce = true;
  /**
   * The count of pages the file says it has, when it is not the pages it holds:
   * pdf.js believes the file, and a page past those it holds cannot be read.
   */
  claims: number | null = null;
  private readonly waiting: (() => void)[] = [];

  constructor(
    count: number,
    readonly unreadable: readonly number[] = []
  ) {
    this.pages = Array.from({ length: count }, (_, at) => new FakePage(at + 1));
  }

  get numPages(): number {
    return this.claims ?? this.pages.length;
  }

  /** How many reads wait for `answerReads`. */
  get unanswered(): number {
    return this.waiting.length;
  }

  getPage(number: number): Promise<FakePage> {
    this.asked.push(number);
    const page = this.pages[number - 1];
    const read = () =>
      this.unreadable.includes(number) || !page
        ? Promise.reject(new Error('Bad page tree'))
        : Promise.resolve(page);
    if (this.readAtOnce) return read();
    return new Promise((resolve, reject) => this.waiting.push(() => read().then(resolve, reject)));
  }

  /** Answer every read waiting now. */
  answerReads(): void {
    for (const answer of this.waiting.splice(0)) answer();
  }
}

/** One opening of a URL: the document it opens to, or the error it fails with. */
export interface FakeTask {
  readonly url: string;
  readonly worker: Worker;
  readonly files: unknown;
  readonly promise: Promise<FakeDocument>;
  destroyed: boolean;
  /**
   * Its worker is busy with work it cannot leave (a huge image): a destroy is
   * not answered until the test says, as pdf.js's is not until the work is done.
   */
  busy: boolean;
  /** Answer a destroy that waited on a busy worker. */
  finishWork(): void;
  /** Set by the element, as on pdf.js's loading task. */
  onPassword: ((answer: (password: string) => void, reason: number) => void) | null;
  /** The passwords the element handed back, in order. */
  readonly passwords: string[];
  destroy(): Promise<void>;
  open(doc: FakeDocument): void;
  fail(error: unknown): void;
  /**
   * pdf.js asks for a password: `1`, one is needed, or `2`, the last was wrong.
   * Resolves with the one the element hands back.
   */
  ask(reason?: 1 | 2): Promise<string>;
}

/** What the fake engine was asked, in order, and what to answer next. */
export const opened: FakeTask[] = [];
// Answers set for a URL before it is opened: the contract suite says "it loaded"
// before the engine has been imported.
const answers = new Map<string, (task: FakeTask) => void>();

/** Open the next task for `url` to `doc` (now, if it is open already). */
export function answer(url: string, outcome: FakeDocument | Error): void {
  const settle = (task: FakeTask) =>
    outcome instanceof FakeDocument ? task.open(outcome) : task.fail(outcome);
  const waiting = [...opened].reverse().find((task) => task.url === url && !task.destroyed);
  if (waiting) settle(waiting);
  else answers.set(url, settle);
}

/** The last task opened for `url`. */
export function taskFor(url: string): FakeTask | undefined {
  return [...opened].reverse().find((task) => task.url === url);
}

export function resetEngine(): void {
  opened.length = 0;
  answers.clear();
}

/** The engine module's stand-in: `openPdf` as the element calls it, and `TextLayer`. */
export const fakeEngine = {
  TextLayer: FakeTextLayer,
  openPdf(url: string, worker: Worker, files: unknown): FakeTask {
    // pdf.js reads the source as an address first, and throws on one it cannot.
    new URL(url, document.baseURI);
    const done = deferred<FakeDocument>();
    // Raced by the element; a test that never answers leaves it unheard.
    done.promise.catch(() => undefined);
    const work = deferred<void>();
    const task: FakeTask = {
      url,
      worker,
      files,
      promise: done.promise,
      destroyed: false,
      busy: false,
      finishWork: () => work.resolve(),
      onPassword: null,
      passwords: [],
      ask: (reason = 1) =>
        new Promise<string>((resolve) => {
          task.onPassword?.((password) => {
            task.passwords.push(password);
            resolve(password);
          }, reason);
        }),
      destroy: async () => {
        task.destroyed = true;
        done.reject(pdfjsError('AbortException', 'Loading aborted'));
        if (task.busy) await work.promise;
      },
      open: (doc) => done.resolve(doc),
      fail: (error) => done.reject(error),
    };
    opened.push(task);
    const settle = answers.get(url);
    if (settle) {
      answers.delete(url);
      settle(task);
    }
    return task;
  },
};

/** A stand-in for the page's worker: an event target the test makes fail or start. */
export class FakeWorker extends EventTarget {
  terminated = false;

  terminate(): void {
    this.terminated = true;
  }

  /** It started: pdf.js's worker says "ready". */
  start(): void {
    this.dispatchEvent(new MessageEvent('message', { data: { action: 'ready' } }));
  }

  /** It failed to load (a 404, a script that does not parse). */
  failToLoad(): void {
    this.dispatchEvent(new Event('error'));
  }
}

export const workers: FakeWorker[] = [];

/** `startWorker`'s stand-in. */
export function startFakeWorker(): Worker {
  const worker = new FakeWorker();
  workers.push(worker);
  return worker as unknown as Worker;
}
