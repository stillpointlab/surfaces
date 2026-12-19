import { afterEach, describe, expect, it } from 'vitest';

import { mount, settled } from './support';
import { describeUrlPreviewContract, type UrlPreviewContractOptions } from './url-preview';

import type { BytesEditorElement, BytesSaves, DirtyChangeDetail } from '../contracts';

export interface BytesEditorContractOptions<
  T extends BytesEditorElement = BytesEditorElement,
> extends UrlPreviewContractOptions<T> {
  /** Perform one edit a person would make (a click, a stroke). */
  edit: (el: T) => void | Promise<void>;
  /**
   * The editor's own undo of one edit. Without it the undo cases are skipped,
   * and each says so in its name.
   */
  undo?: (el: T) => void | Promise<void>;
  /**
   * What `getSaves()` must answer once `src` (or `second`) has loaded. It offers
   * one save at least: the `getBytes` cases ask for each save it offers, and the
   * refusal case for each it does not. The `markSaved` cases need `over`, and
   * are skipped without it, each saying so.
   */
  saves: BytesSaves;
  /**
   * Assert on a `Blob` `getBytes` answered. It is called on each answer the
   * suite reads, before and after an edit, so it asserts what any answer holds
   * (it is a PNG, it starts with the source's bytes). Default: no check beyond
   * its being a `Blob`.
   */
  readBytes?: (bytes: Blob) => void | Promise<void>;
  /**
   * How many times the element has asked for a source so far: each read the
   * test's stand-in for the network was asked, answered or not. The suite reads
   * it before and after, so where it counts from is the test's. Without it the
   * case that holds the element to one read of each source is skipped, and says
   * so in its name.
   */
  reads?: () => number;
  /**
   * Whether `readonly="true"` blocks `edit`. Default true; an editor that does
   * not yet honour the attribute passes false and says why.
   */
  readonly?: boolean;
}

const bytesOf = async (blob: Blob): Promise<number[]> => [
  ...new Uint8Array(await blob.arrayBuffer()),
];

const NO_SAVES: BytesSaves = { over: false, copy: null };

const KINDS = ['over', 'copy'] as const;

/**
 * Collect the details of `type` events from now on. Each is read through
 * `details`, which also holds that none of them bubbled: an assertion inside the
 * listener would be reported by the DOM, not fail the test.
 */
function heard<D>(el: HTMLElement, type: string): { readonly details: D[] } {
  const events: Event[] = [];
  el.addEventListener(type, (event) => events.push(event));
  return {
    get details() {
      for (const event of events) {
        expect(event, `${type} is a CustomEvent`).toBeInstanceOf(CustomEvent);
        expect(event.bubbles, `${type} must not bubble`).toBe(false);
      }
      return events.map((event) => (event as CustomEvent<D>).detail);
    },
  };
}

const dirtyChanges = (el: HTMLElement) => {
  const seen = heard<DirtyChangeDetail>(el, 'dirty-change');
  return {
    get values() {
      return seen.details.map((detail) => detail.dirty);
    },
  };
};

/**
 * The `BytesEditorElement` conformance suite for one tag. It runs the URL
 * preview's suite first, as the editor's suite runs the preview's: an editor of
 * bytes is a preview given a URL that also answers what it holds. What only the
 * format knows (how to load, how a person edits and undoes, what it can save of
 * `src`) comes in as hooks.
 */
export function describeBytesEditorContract<T extends BytesEditorElement = BytesEditorElement>(
  tag: string,
  options: BytesEditorContractOptions<T>
): void {
  const { src, name, load, fail, edit, undo, saves, prepare, reads } = options;
  const second = options.second ?? `${src}#second`;
  const readBytes = options.readBytes ?? (() => {});
  const offered = KINDS.filter((kind) => (kind === 'over' ? saves.over : saves.copy !== null));
  const refused = KINDS.filter((kind) => !offered.includes(kind));

  describeUrlPreviewContract<T>(tag, options);

  /** Mounted, given `src`, and loaded. */
  const opened = async (
    setUp: ((el: T) => void) | undefined = prepare,
    source = src
  ): Promise<T> => {
    const el = mount<T>(tag, setUp);
    el.setSource(source, name);
    load(el);
    await settled(el);
    return el;
  };

  /** One of the format's hooks, then settled. */
  const step = async (el: T, hook: (el: T) => void | Promise<void>) => {
    await hook(el);
    await settled(el);
  };

  /** `getBytes(kind)`, held to answer a `Blob` and a whole count, the format's check run on it. */
  const answer = async (el: T, kind: 'over' | 'copy') => {
    const answered = await el.getBytes(kind);
    expect(answered.bytes, `getBytes('${kind}') answers a Blob`).toBeInstanceOf(Blob);
    expect(Number.isInteger(answered.edit), `getBytes('${kind}') answers a whole count`).toBe(true);
    await readBytes(answered.bytes);
    return answered;
  };

  const refuses = async (el: T, kind: 'over' | 'copy') => {
    const error = await el.getBytes(kind).then(
      () => null,
      (reason: unknown) => reason
    );
    expect(error, `getBytes('${kind}') rejects`).toBeInstanceOf(Error);
    expect((error as Error).message, 'with words a host may show').not.toBe('');
  };

  const withUndo = undo ? it : it.skip;
  const noUndo = undo ? '' : ' (skipped: no `undo` hook)';
  const withOver = saves.over ? it : it.skip;
  const noOver = saves.over ? '' : ' (skipped: `saves.over` is false, so nothing is saved over)';
  const noReads = reads ? '' : ' (skipped: no `reads` hook, so the suite cannot see a read)';

  describe(`<${tag}> bytes editor contract`, () => {
    afterEach(() => document.body.replaceChildren());

    it('is not dirty after setSource, and sends no dirty-change for it', async () => {
      const el = mount<T>(tag, prepare);
      const dirty = dirtyChanges(el);
      el.setSource(src, name);
      load(el);
      await settled(el);
      el.setSource(second, name);
      load(el);
      await settled(el);
      expect(dirty.values).toEqual([]);

      // It was clean: dirty-change never says one thing twice running, so the
      // first edit's is `true`.
      await step(el, edit);
      expect(dirty.values).toEqual([true]);
    });

    it('answers no saves before the load, and sends saves-change with `saves` after it', async () => {
      const el = mount<T>(tag, prepare);
      const seen = heard<BytesSaves>(el, 'saves-change');
      expect(el.getSaves()).toEqual(NO_SAVES);

      el.setSource(src, name);
      expect(el.getSaves()).toEqual(NO_SAVES);
      expect(seen.details).toEqual([]);

      load(el);
      await settled(el);
      expect(seen.details).toEqual([saves]);
      expect(el.getSaves()).toEqual(saves);
    });

    it('sends one dirty-change with true on an edit, and none on a second', async () => {
      const el = await opened();
      const dirty = dirtyChanges(el);

      await step(el, edit);
      expect(dirty.values).toEqual([true]);

      await step(el, edit);
      expect(dirty.values).toEqual([true]);
    });

    withUndo(`sends false on an undo back to what it was given${noUndo}`, async () => {
      const el = await opened();
      const dirty = dirtyChanges(el);

      await step(el, edit);
      await step(el, edit);
      await step(el, undo!);
      expect(dirty.values, 'one undo of two edits leaves it dirty').toEqual([true]);

      await step(el, undo!);
      expect(dirty.values).toEqual([true, false]);
    });

    (undo && saves.over ? it : it.skip)(
      `sends false on an undo back to what was saved, and true on one past it${noUndo || noOver}`,
      async () => {
        const el = await opened();
        await step(el, edit);
        el.markSaved((await answer(el, 'over')).edit);
        const dirty = dirtyChanges(el);

        await step(el, edit);
        await step(el, undo!);
        expect(dirty.values).toEqual([true, false]);

        // A save is not a step to undo: the editor's history goes on past it.
        await step(el, undo!);
        expect(dirty.values).toEqual([true, false, true]);
      }
    );

    it('answers getBytes with a Blob and a count that grows with an edit and not without one', async () => {
      expect(offered, '`saves` offers a save').not.toEqual([]);
      const el = await opened();

      for (const kind of offered) {
        const first = await answer(el, kind);
        const again = await answer(el, kind);
        expect(again.edit, 'no edit, the same count').toBe(first.edit);

        await step(el, edit);
        const after = await answer(el, kind);
        expect(after.edit, 'an edit, a larger count').toBeGreaterThan(first.edit);
      }
    });

    withOver(`sends false on markSaved with the count getBytes answered${noOver}`, async () => {
      const el = await opened();
      const dirty = dirtyChanges(el);
      await step(el, edit);

      const { edit: count } = await answer(el, 'over');
      el.markSaved(count);
      expect(dirty.values).toEqual([true, false]);
    });

    withOver(
      `stays dirty, and sends nothing, on markSaved after an edit made since its getBytes${noOver}`,
      async () => {
        const el = await opened();
        const dirty = dirtyChanges(el);
        await step(el, edit);

        const { edit: sent } = await answer(el, 'over');
        await step(el, edit);
        el.markSaved(sent);
        expect(dirty.values).toEqual([true]);

        // Still dirty: a save of what it holds now makes it clean, and says so.
        el.markSaved((await answer(el, 'over')).edit);
        expect(dirty.values).toEqual([true, false]);
      }
    );

    (undo && saves.over ? it : it.skip)(
      `takes what its getBytes answered as saved: an undo of an edit made since is clean${noUndo || noOver}`,
      async () => {
        const el = await opened();
        const dirty = dirtyChanges(el);
        await step(el, edit);

        const { edit: sent } = await answer(el, 'over');
        await step(el, edit);
        el.markSaved(sent);
        expect(dirty.values, 'the file holds the first edit alone').toEqual([true]);

        await step(el, undo!);
        expect(dirty.values, 'back at what the file holds').toEqual([true, false]);
      }
    );

    (undo && saves.over ? it : it.skip)(
      `sends true on markSaved after an undo back to what it was given since its getBytes${noUndo || noOver}`,
      async () => {
        const el = await opened();
        const dirty = dirtyChanges(el);
        await step(el, edit);

        const { edit: sent } = await answer(el, 'over');
        await step(el, undo!);
        expect(dirty.values).toEqual([true, false]);

        // The save lands: the file holds the edit, and the editor holds what it was given.
        el.markSaved(sent);
        expect(dirty.values).toEqual([true, false, true]);

        // A save of what it holds now makes it clean again.
        el.markSaved((await answer(el, 'over')).edit);
        expect(dirty.values).toEqual([true, false, true, false]);
      }
    );

    withOver(`changes nothing on markSaved with a count it never answered${noOver}`, async () => {
      const el = await opened();
      const dirty = dirtyChanges(el);
      await step(el, edit);
      const { edit: sent } = await answer(el, 'over');
      await step(el, edit);

      // Numbers it never gave from getBytes('over'): the count now among them, likely.
      for (const count of [sent + 1, sent + 1000, -1]) el.markSaved(count);
      if (saves.copy !== null) el.markSaved((await answer(el, 'copy')).edit);
      expect(dirty.values, 'still unsaved').toEqual([true]);

      // A count answered for the source before this one.
      const { edit: before } = await answer(el, 'over');
      el.setSource(second, name);
      load(el);
      await settled(el);
      await step(el, edit);
      expect(dirty.values).toEqual([true, false, true]);
      el.markSaved(before);
      expect(dirty.values, 'still unsaved').toEqual([true, false, true]);

      el.markSaved((await answer(el, 'over')).edit);
      expect(dirty.values).toEqual([true, false, true, false]);
    });

    it('rejects getBytes for a save getSaves() does not offer, and is unchanged', async () => {
      const el = mount<T>(tag, prepare);
      for (const kind of KINDS) await refuses(el, kind);

      el.setSource(src, name);
      for (const kind of KINDS) await refuses(el, kind);
      load(el);
      await settled(el);
      expect(el.getSaves()).toEqual(saves);

      const dirty = dirtyChanges(el);
      await step(el, edit);
      const before = await Promise.all(offered.map((kind) => answer(el, kind)));
      for (const kind of refused) await refuses(el, kind);

      expect(dirty.values, 'as dirty as it was').toEqual([true]);
      expect(el.getSaves()).toEqual(saves);
      const after = await Promise.all(offered.map((kind) => answer(el, kind)));
      expect(after.map((a) => a.edit)).toEqual(before.map((b) => b.edit));
    });

    it('drops its edits for a new source: not dirty, with one dirty-change with false', async () => {
      const el = await opened();
      const dirty = dirtyChanges(el);
      await step(el, edit);
      expect(dirty.values).toEqual([true]);

      el.setSource(second, name);
      load(el);
      await settled(el);
      expect(dirty.values).toEqual([true, false]);
      expect(el.getSaves()).toEqual(saves);

      // What it holds is the new file as given: what an editor opened on it holds.
      const held = await answer(el, offered[0]);
      const fresh = await answer(await opened(prepare, second), offered[0]);
      expect(await bytesOf(held.bytes), 'the edit is gone').toEqual(await bytesOf(fresh.bytes));

      if (undo) {
        // Its history went with the edits: there is nothing to undo.
        await step(el, undo);
        expect(dirty.values).toEqual([true, false]);
        expect((await answer(el, offered[0])).edit, 'an undo of nothing changes nothing').toBe(
          held.edit
        );
      }

      await step(el, edit);
      expect(dirty.values, 'clean before this edit').toEqual([true, false, true]);
    });

    (reads ? it : it.skip)(
      `reads its source once: a second read is refused, and an edit, getBytes and markSaved still work${noReads}`,
      async () => {
        const before = reads!();
        const el = await opened();
        expect(reads!() - before, 'one read of the source').toBe(1);
        const dirty = dirtyChanges(el);
        // From here on a read of the address is refused, as one whose file was
        // renamed or replaced since may be: the editor answers from what it read.
        const refuseAnyRead = () => fail(el);
        refuseAnyRead();

        await step(el, edit);
        refuseAnyRead();
        expect(dirty.values).toEqual([true]);
        for (const kind of offered) {
          await answer(el, kind);
          refuseAnyRead();
        }
        if (saves.over) {
          el.markSaved((await answer(el, 'over')).edit);
          refuseAnyRead();
          expect(dirty.values, 'saved').toEqual([true, false]);
        }
        await settled(el);
        expect(reads!() - before, 'no second read').toBe(1);
      }
    );

    it(
      options.readonly === false
        ? 'answers getBytes while readonly="true"'
        : 'changes nothing on an edit while readonly="true", and answers getBytes',
      async () => {
        const el = await opened((e) => {
          prepare?.(e);
          e.setAttribute('readonly', 'true');
        });
        const dirty = dirtyChanges(el);
        const before = await Promise.all(offered.map((kind) => answer(el, kind)));
        if (options.readonly === false) return;

        await step(el, edit);
        expect(dirty.values).toEqual([]);
        const after = await Promise.all(offered.map((kind) => answer(el, kind)));
        expect(after.map((a) => a.edit)).toEqual(before.map((b) => b.edit));
        expect(after.map((a) => a.bytes.size)).toEqual(before.map((b) => b.bytes.size));
      }
    );

    it('focus() moves focus into the element', async () => {
      const el = await opened();

      el.focus();

      expect(document.activeElement).toBe(el);
      expect(el.shadowRoot?.activeElement).not.toBeNull();
    });
  });
}
