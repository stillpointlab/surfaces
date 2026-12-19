// @vitest-environment node
/// <reference types="node" />
// The package as its own build writes it: `preview.js` and `format.js`, and
// every file they import before anything is asked of them, hold nothing of the
// editor. The editor is `editor.js`, which the descriptor reaches by an
// `import()` alone. The build is split, so a module the entries share goes to a
// chunk; this holds that no editor module went to one the preview imports.
//
// tsup runs in a process of its own, from the package's folder as `npm run build`
// runs it, into a folder under the package's `node_modules`.
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, posix } from 'node:path';
import { promisify } from 'node:util';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

let out = '';
const pkg = join(import.meta.dirname, '..');

beforeAll(async () => {
  await mkdir(join(pkg, 'node_modules'), { recursive: true });
  out = await mkdtemp(join(pkg, 'node_modules', '.image-format-build-'));
  const tsup = join(
    dirname(createRequire(join(pkg, 'package.json')).resolve('tsup/package.json')),
    'dist',
    'cli-default.js'
  );
  await promisify(execFile)(
    process.execPath,
    [tsup, '--format', 'esm', '--no-dts', '--no-sourcemap', '--silent', '--out-dir', out],
    { cwd: pkg }
  );
}, 60_000);

afterAll(async () => {
  if (out) await rm(out, { recursive: true, force: true });
});

/** The files of the build a file imports statically, itself among them. */
async function staticClosure(file: string): Promise<Map<string, string>> {
  const seen = new Map<string, string>();
  const visit = async (name: string) => {
    if (seen.has(name)) return;
    const code = await readFile(join(out, name), 'utf8');
    seen.set(name, code);
    // `import "…"`, `import { … } from "…"` and `export { … } from "…"`; not `import("…")`.
    for (const [, specifier] of code.matchAll(
      /\b(?:import|export)\s*(?:[^'"();]*?\bfrom\s*)?["']([^"']+)["']/g
    )) {
      if (specifier.startsWith('.')) await visit(posix.join(posix.dirname(name), specifier));
    }
  };
  await visit(file);
  return seen;
}

/** Marks of the editor's code in a built file: its tag's definition and its canvas work. */
const EDITOR = [/defineElement\(\s*["']image-editor["']/, /\bImageEditor\b/, /createImageBitmap/];

describe('the built package', () => {
  it.each(['preview.js', 'format.js'])(
    '%s, and what it imports, hold nothing of the editor',
    async (entry) => {
      const files = await staticClosure(entry);
      for (const [name, code] of files) {
        for (const mark of EDITOR) expect(code, `${name} holds ${mark}`).not.toMatch(mark);
      }
    }
  );

  it('format.js reaches the editor and the preview by import() alone', async () => {
    const format = await readFile(join(out, 'format.js'), 'utf8');
    expect(format).toMatch(/import\(\s*["']\.\/editor\.js["']\s*\)/);
    expect(format).toMatch(/import\(\s*["']\.\/preview\.js["']\s*\)/);
  });

  it('editor.js holds the editor', async () => {
    const files = [...(await staticClosure('editor.js')).values()].join('\n');
    for (const mark of EDITOR) expect(files).toMatch(mark);
  });
});
