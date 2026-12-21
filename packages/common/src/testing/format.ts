import { afterEach, describe, expect, it } from 'vitest';

import { extensionOf, HEAD_BYTES, needsOf } from '../format';

import { settled } from './support';

import type { EditorElement, ReadyElement } from '../contracts';
import type { FormatDescriptor, FormatElementEntry, FormatFile } from '../format';

export interface FormatDescriptorOptions {
  /**
   * Finish loading what this environment never loads, after `apply` and before
   * waiting: jsdom fetches no image, so a format that needs a URL dispatches
   * `load` on its rendered media here. Default: nothing.
   */
  load?: (element: HTMLElement) => void;
  /**
   * For a descriptor with `knows`: the first bytes of files of the format, at
   * least one, and one per mark `knows` tells its files by. Each is the start
   * of a real file, cut at `HEAD_BYTES` or shorter.
   */
  heads?: readonly Uint8Array[];
}

/** 512 bytes of prose: what `knows` must answer no to. */
const PROSE = new TextEncoder()
  .encode('The quick brown fox jumps over the lazy dog, and then walks home. '.repeat(8))
  .slice(0, HEAD_BYTES);

/**
 * What is wrong with a descriptor's `knows` and `mayOpen`, in words, or nothing:
 * the suite's check, apart from the suite so it can be run against a descriptor
 * that breaks a rule. `heads` are the starts of files of the format.
 */
export function knowsProblems(
  format: Pick<FormatDescriptor, 'id' | 'opens' | 'knows' | 'mayOpen'>,
  heads: readonly Uint8Array[] = []
): string[] {
  const problems: string[] = [];
  const { knows } = format;
  for (const extension of format.mayOpen ?? []) {
    if (format.opens.includes(extension)) {
      problems.push(`"${extension}" is in both opens and mayOpen`);
    }
  }
  if (!knows) {
    if (format.mayOpen?.length) problems.push('mayOpen without knows');
    if (heads.length > 0) problems.push('heads given for a descriptor without knows');
    return problems;
  }
  if (heads.length === 0) problems.push('knows without a head to try it on');
  const ask = (head: Uint8Array, what: string): boolean | null => {
    try {
      const answer: unknown = knows(head);
      if (typeof answer !== 'boolean') problems.push(`knows answered ${String(answer)} to ${what}`);
      return answer === true;
    } catch (error) {
      problems.push(`knows threw on ${what}: ${String(error)}`);
      return null;
    }
  };
  if (ask(new Uint8Array(0), 'an empty head')) problems.push('knows says yes to an empty head');
  if (ask(PROSE, '512 bytes of text')) problems.push('knows says yes to 512 bytes of text');
  if (ask(new Uint8Array(HEAD_BYTES), '512 zero bytes')) {
    problems.push('knows says yes to 512 zero bytes');
  }
  for (const [index, head] of heads.entries()) {
    if (head.length > HEAD_BYTES) {
      problems.push(`head ${index} is ${head.length} bytes, more than ${HEAD_BYTES}`);
    }
    if (ask(head, `head ${index}`) === false) problems.push(`knows says no to head ${index}`);
    // A file shorter than the head: every length from none to all of it.
    for (let length = 0; length < head.length; length += 1) {
      ask(head.subarray(0, length), `the first ${length} bytes of head ${index}`);
    }
  }
  return [...new Set(problems)];
}

/**
 * The format descriptor suite: what a format's `./format` entry promises a host.
 * Run it in a test file that imports nothing of the format but its `./format`
 * entry, so the first check sees the tags as the import left them. `samples` are
 * files the format opens, at least one per family of extensions it opens (and
 * per setter `apply` chooses between); each has `text` where an entry needs
 * text and `url` where one needs a URL (`needsOf`), both for a descriptor whose
 * editor needs other than its preview. Each entry is given what it needs alone,
 * as a host gives it. A descriptor with `knows` gives `options.heads` too.
 */
export function describeFormatDescriptor(
  format: FormatDescriptor,
  samples: readonly FormatFile[],
  options: FormatDescriptorOptions = {}
): void {
  const entries: [role: 'preview' | 'editor', entry: FormatElementEntry][] = [
    ['preview', format.preview],
  ];
  if (format.editor) entries.push(['editor', format.editor]);
  const needed = new Set(entries.map(([role]) => needsOf(format, role)));
  const tags = entries.map(([, entry]) => entry.tag);
  // Read while the file is collected, before any test has loaded an element.
  const definedOnImport = tags.filter((tag) => customElements.get(tag) !== undefined);

  describe(`the "${format.id}" format descriptor`, () => {
    afterEach(() => document.body.replaceChildren());

    it('importing the entry defines none of its tags', () => {
      expect(definedOnImport).toEqual([]);
    });

    it('has samples, each a file it opens with the content it needs', () => {
      expect(samples.length, 'at least one sample').toBeGreaterThan(0);
      for (const sample of samples) {
        expect(format.opens, sample.path).toContain(extensionOf(sample.path));
        if (needed.has('text')) {
          expect(typeof sample.text, `${sample.path} has text`).toBe('string');
        } else {
          expect(sample.text, `${sample.path} has no text`).toBeUndefined();
        }
        if (needed.has('url')) {
          expect(typeof sample.url, `${sample.path} has a url`).toBe('string');
        } else {
          expect(sample.url, `${sample.path} has no url`).toBeUndefined();
        }
      }
    });

    if (format.knows || format.mayOpen || options.heads) {
      it('knows its own files by their first bytes, says no to text and never throws', () => {
        expect(knowsProblems(format, options.heads)).toEqual([]);
      });
    }

    for (const [role, entry] of entries) {
      it(`${role}.load() defines <${entry.tag}>, and loads one module`, async () => {
        const first = await entry.load();
        expect(customElements.get(entry.tag), `<${entry.tag}> after load()`).toBeDefined();
        expect(await entry.load()).toBe(first);
      });

      for (const sample of samples) {
        it(`${role}: apply ${sample.path}, then whenReady() settles`, async () => {
          await entry.load();
          const element = document.createElement(entry.tag) as ReadyElement;
          document.body.append(element);

          format.apply(element, givenTo(format, role, sample));
          options.load?.(element);
          await settled(element);

          if (role === 'editor' && needsOf(format, role) === 'text') {
            expect((element as EditorElement).getContent()).toBe(sample.text);
          }
        });
      }

      const { applyPath } = format;
      if (applyPath) {
        // A rename under edits: the element takes another path's attributes and
        // keeps its content, and its own path's attributes are what `apply` set.
        it(`${role}: applyPath sets what apply sets for a path, and leaves the content`, async () => {
          await entry.load();
          const element = document.createElement(entry.tag) as ReadyElement;
          document.body.append(element);

          for (const [index, sample] of samples.entries()) {
            const other = samples[(index + 1) % samples.length] ?? sample;
            format.apply(element, givenTo(format, role, sample));
            options.load?.(element);
            await settled(element);
            const applied = attributesOf(element);
            const content = contentOf(role, format, element);

            applyPath(element, other.path);
            expect(contentOf(role, format, element), `${sample.path} as ${other.path}`).toBe(
              content
            );
            applyPath(element, sample.path);
            await settled(element);
            expect(attributesOf(element), `${sample.path}, back from ${other.path}`).toEqual(
              applied
            );
            expect(contentOf(role, format, element), sample.path).toBe(content);
          }
        });
      }
    }
  });
}

/** What a host gives an entry of the sample: its text, or its URL, as the entry needs. */
function givenTo(
  format: FormatDescriptor,
  role: 'preview' | 'editor',
  sample: FormatFile
): FormatFile {
  return needsOf(format, role) === 'text'
    ? { path: sample.path, text: sample.text }
    : { path: sample.path, url: sample.url };
}

/** An element's attributes by name, in name order. */
function attributesOf(element: HTMLElement): [name: string, value: string][] {
  return [...element.attributes]
    .map((attribute): [string, string] => [attribute.name, attribute.value])
    .sort(([a], [b]) => a.localeCompare(b));
}

/** What an editor of a text format holds, or `null` for an element that cannot say. */
function contentOf(
  role: 'preview' | 'editor',
  format: FormatDescriptor,
  element: HTMLElement
): string | null {
  return role === 'editor' && needsOf(format, role) === 'text'
    ? (element as EditorElement).getContent()
    : null;
}
