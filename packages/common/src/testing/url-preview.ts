import { afterEach, describe, it } from 'vitest';

import { create, mount, pending, settled, settledBy } from './support';

import type { UrlPreviewElement } from '../contracts';

export interface UrlPreviewContractOptions<T extends UrlPreviewElement = UrlPreviewElement> {
  /** A source the element can show. */
  src: string;
  /** What the source is called, as a host passes the file's name. */
  name: string;
  /**
   * Make the current source finish loading. A browser loads a real `src` on its
   * own; jsdom never does, so the format says how its own media is told it has
   * loaded (`load` on an `<img>`, `loadedmetadata` on a `<video>`). There is no default:
   * the suite knows no element's insides. A real browser ignores the extra event.
   */
  load: (el: T) => void;
  /** Make the current source fail to load (`error` on the media element). No default. */
  fail: (el: T) => void;
  /** Assert the element shows `src` under `name`. Default: no check beyond readiness. */
  shows?: (el: T, src: string, name: string) => void;
  /**
   * Assert the element shows no source and holds none: no media with the source,
   * nothing loading. Default: no check beyond readiness.
   */
  empty?: (el: T) => void;
  /**
   * Take hold of what the current source loads in (its media element, its
   * loading task), so that it can say it loaded or failed late, once the
   * element has been given another source. Default: nothing is held, and the
   * case holds only that the new source settles by its own outcome.
   */
  hold?: (el: T) => { load: () => void; fail: () => void };
  /** A second source the element can show. Default: `src` with `#second` after it. */
  second?: string;
  /** Runs on each created element before it is connected. */
  prepare?: (el: T) => void;
}

/** A task, past the microtasks and the events a late answer sets off. */
const aTask = () => new Promise<void>((done) => setTimeout(done, 0));

/**
 * The `UrlPreviewElement` conformance suite for one tag: the role every preview
 * given a URL plays, whatever it shows. What only the format knows (how its media
 * is told it loaded or failed, and how to see what it shows) comes in as hooks.
 */
export function describeUrlPreviewContract<T extends UrlPreviewElement = UrlPreviewElement>(
  tag: string,
  options: UrlPreviewContractOptions<T>
): void {
  const { src, name, load, fail, prepare } = options;
  const hold = options.hold ?? (() => ({ load: () => {}, fail: () => {} }));
  const second = options.second ?? `${src}#second`;
  const shows = options.shows ?? (() => {});
  const empty = options.empty ?? (() => {});

  describe(`<${tag}> URL preview contract`, () => {
    afterEach(() => document.body.replaceChildren());

    it('is pending until connected and settles with nothing to show', async () => {
      const el = create<T>(tag);
      prepare?.(el);
      const events = settledBy(el);
      pending(el);

      document.body.append(el);
      await settled(el, events);
      empty(el);
    });

    it('is pending while a source loads and settles once it has', async () => {
      const el = mount<T>(tag, prepare);
      await settled(el);

      el.setSource(src, name);
      pending(el);
      shows(el, src, name);

      const events = settledBy(el);
      load(el);
      await settled(el, events);
      shows(el, src, name);
    });

    it('settles when the source fails to load', async () => {
      const el = mount<T>(tag, prepare);
      await settled(el);

      el.setSource(src, name);
      pending(el);
      fail(el);
      await settled(el);
    });

    it('shows a source set before connect once loaded', async () => {
      const el = create<T>(tag);
      prepare?.(el);
      el.setSource(src, name);
      pending(el);

      document.body.append(el);
      pending(el);
      load(el);
      await settled(el);
      shows(el, src, name);
    });

    it('settles after a synchronous move right after mount', async () => {
      // Appending a connected element elsewhere disconnects and reconnects it in
      // one tick; work started for the first connection must not strand the second.
      const el = create<T>(tag);
      prepare?.(el);
      el.setSource(src, name);
      const first = document.createElement('div');
      const second = document.createElement('div');
      document.body.append(first, second);
      first.append(el);
      second.append(el);
      load(el);
      await settled(el);
      shows(el, src, name);
    });

    it.each(['loads', 'fails'] as const)(
      'hears only its new source: the old one late neither settles it nor shows, and the new one %s',
      async (outcome) => {
        const el = mount<T>(tag, prepare);
        await settled(el);

        el.setSource(src, name);
        // The first source is under way, and not done, when the second comes.
        await aTask();
        pending(el);
        const first = hold(el);
        el.setSource(second, name);
        pending(el);

        first.load();
        await aTask();
        pending(el);
        shows(el, second, name);
        first.fail();
        await aTask();
        pending(el);
        shows(el, second, name);

        if (outcome === 'loads') load(el);
        else fail(el);
        await settled(el);
        if (outcome === 'loads') shows(el, second, name);
      }
    );

    it('lets its source go for the empty one, in the page and out of it', async () => {
      const el = mount<T>(tag, prepare);
      el.setSource(src, name);
      load(el);
      await settled(el);

      el.setSource('');
      await settled(el);
      empty(el);

      el.setSource(src, name);
      load(el);
      await settled(el);

      // A host lets a file go so from its own disconnectedCallback, with the
      // element already out of the page: it is let go there, not on return.
      el.remove();
      el.setSource('');
      pending(el);
      empty(el);

      document.body.append(el);
      await settled(el);
      empty(el);
    });

    it('is pending while disconnected and settles again on reconnect', async () => {
      const el = mount<T>(tag, prepare);
      el.setSource(src, name);
      load(el);
      await settled(el);

      el.remove();
      pending(el);

      document.body.append(el);
      load(el);
      await settled(el);
    });
  });
}
