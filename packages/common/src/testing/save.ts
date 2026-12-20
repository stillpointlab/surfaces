import { afterEach, describe, expect, it } from 'vitest';

import { contentChanges, create, mount, settled } from './support';

import type { EditorElement } from '../contracts';

/** A file as it lies on disk. */
export interface SavedFile {
  /** What the file is, for the test's name. */
  name: string;
  /** The file's text. */
  text: string;
}

/** One edit to a file, and the text a save should then write. */
export interface SavedEdit<T extends EditorElement = EditorElement> extends SavedFile {
  /** Perform one user edit (events, clicks, typing). */
  edit: (el: T) => void | Promise<void>;
  /** The file with that edit and nothing else. */
  kept: string;
  /**
   * Set while the editor does not write `kept`: the card or seed that tracks it.
   * The case is then an expected failure. It passes while the editor writes
   * `written`, and fails once it writes anything else, so whoever changes what is
   * written takes the mark off or brings `written` up to date.
   */
  known?: string;
  /** With `known`: the text the editor writes today. */
  written?: string;
}

export interface SaveKeepsFileOptions<T extends EditorElement = EditorElement> {
  /** The kind of file, for the suite's name, when a tag runs the suite for more than one. */
  kind?: string;
  /** Give the element a file's text. Default: `el.setContent(text)`. */
  open?: (el: T, text: string) => void;
  /** Files a save with no edit must give back byte for byte. Each edit's file is one too. */
  files?: readonly SavedFile[];
  /** Edits, each to a file of its own. */
  edits: readonly SavedEdit<T>[];
  /** Runs on each created element before it is connected. */
  prepare?: (el: T) => void;
}

/**
 * "A save keeps the file", for one editor tag. A host saves what `getContent()`
 * returns, so the suite reads that: with no edit it is the text as set, and after
 * one edit it is the text with that edit and nothing else. An edit the editor
 * writes otherwise today is marked `known` (see `SavedEdit`).
 *
 * This is not part of `describeEditorContract`: the contract promises set and
 * read back, and what an edit may change beside itself is each format's own.
 */
export function describeSaveKeepsFile<T extends EditorElement = EditorElement>(
  tag: string,
  options: SaveKeepsFileOptions<T>
): void {
  const { prepare, edits } = options;
  const open = options.open ?? ((el: T, text: string) => el.setContent(text));
  // Each text once, under the first name it was given.
  const files: SavedFile[] = [];
  for (const { name, text } of [...(options.files ?? []), ...edits]) {
    if (!files.some((file) => file.text === text)) files.push({ name, text });
  }

  const kind = options.kind === undefined ? '' : ` (${options.kind})`;
  describe(`<${tag}> a save keeps the file${kind}`, () => {
    afterEach(() => document.body.replaceChildren());

    describe('with no edit, gives back the text as set', () => {
      for (const { name, text } of files) {
        it(name, async () => {
          const el = create<T>(tag);
          prepare?.(el);
          open(el, text);
          expect(el.getContent()).toBe(text);

          document.body.append(el);
          await settled(el);
          expect(el.getContent()).toBe(text);
        });
      }
    });

    describe('after one edit, writes the edit and nothing else', () => {
      for (const { name, text, edit, kept, known, written } of edits) {
        it(known === undefined ? name : `${name} (expected to fail: ${known})`, async () => {
          const el = mount<T>(tag, prepare);
          open(el, text);
          await settled(el);
          const seen = contentChanges(el);

          await edit(el);
          await settled(el);

          expect(seen.details.length, 'the edit hook made no edit').toBeGreaterThan(0);
          const content = el.getContent();
          if (known === undefined) {
            expect(content).toBe(kept);
            return;
          }
          expect(written, 'a known case says what is written today').toBeDefined();
          expect(written, 'a known case differs from the file kept').not.toBe(kept);
          expect(
            content === kept ? `${tag} keeps this file now: take the "known" mark off` : content
          ).toBe(written);
        });
      }
    });
  });
}
