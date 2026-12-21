// @vitest-environment node
/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';

// The `./testing` entry through its build, as for `./format`: the package
// imports itself, so the entry loads dynamically. In Node, so loading it proves
// it needs no DOM until a suite runs.
describe('the ./testing entry', () => {
  it('exports what the README promises', async () => {
    const entry = await import('@stillpointlab/common-format/testing');

    expect(Object.keys(entry).sort()).toEqual([
      'HOSTILE_PAYLOAD',
      'contentChanges',
      'defineCodeEditorKeymapStub',
      'defineSampleBytesEditor',
      'describeAppElementContract',
      'describeBytesEditorContract',
      'describeDiffContract',
      'describeEditorContract',
      'describeFormatDescriptor',
      'describeImagePreviewContract',
      'describeKeymapModeContract',
      'describePreviewContract',
      'describeRawViewContract',
      'describeSaveKeepsFile',
      'describeUrlPreviewContract',
      'expectNoHostileMarkup',
      'hostile',
      'knowsProblems',
      'mount',
      'pending',
      'rawSurface',
      'rawSwitch',
      'rawText',
      'settledBy',
      'viewChanges',
    ]);
  });
});

// The sources as text, through Vite, since `common` has no Node types. The
// suites import vitest, so a root that reached one would load vitest on a page.
const sources = import.meta.glob<string>(['./**/*.ts', '!./**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** `./host/runner.ts` and `../ready` → `./ready`, then the file that is: `.ts` or `/index.ts`. */
function resolve(from: string, specifier: string): string {
  const parts = from.split('/').slice(0, -1);
  for (const part of specifier.split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '.') parts.push(part);
  }
  const path = parts.join('/');
  const file = [`${path}.ts`, `${path}/index.ts`].find((candidate) => candidate in sources);
  if (!file) throw new Error(`${from} imports ${specifier}, which is not a source here`);
  return file;
}

/** Every source `file` reaches through its relative imports, itself among them. */
function reached(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const [, specifier] of sources[file].matchAll(/\b(?:from|import)\s*\(?\s*'(\.[^']*)'/g)) {
    reached(resolve(file, specifier), seen);
  }
  return seen;
}

describe('the root entry', () => {
  it('imports nothing from testing/, directly or through another module', () => {
    const files = reached('./index.ts');

    expect(files, 'the walk follows the root’s imports').toContain('./ready.ts');
    expect([...files].filter((file) => file.startsWith('./testing/'))).toEqual([]);
  });
});
