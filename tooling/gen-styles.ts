// Compile each component's SCSS to a TS module exporting the CSS as a string, so
// the component can inject it into its shadow root without relying on a
// bundler-specific `?inline` import. Run before build/dev/test.
//
// Every `packages/{components,formats,apps,hosts}/*/src/**/<name>.scss` and
// `tooling/template/*/src/**/<name>.scss` (partials `_*.scss` excluded) becomes a
// sibling `<name>.styles.ts` exporting `<name>Styles`. With a directory argument
// only that package is generated; without one, all of them, the templates among
// them, since the root's tests run every package's from the root.
//
// A package that depends on `pdfjs-dist` also has pdf.js's files generated into
// it (`gen-pdfjs.ts`), so they are there wherever its styles are: they are
// generated as the styles are, and named by its modules beside them.
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as sass from 'sass';

import { generateAndLog, usesPdfjs } from './gen-pdfjs.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packagesDir = join(root, 'packages');
const packageDirs = [
  join(packagesDir, 'components'),
  join(packagesDir, 'formats'),
  join(packagesDir, 'apps'),
  join(packagesDir, 'hosts'),
  join(root, 'tooling', 'template'),
];

function* scssFiles(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && entry.name !== 'dist') yield* scssFiles(path);
    } else if (entry.name.endsWith('.scss') && !entry.name.startsWith('_')) {
      yield path;
    }
  }
}

const targets = process.argv[2]
  ? [resolve(process.argv[2])]
  : packageDirs.flatMap((dir) =>
      existsSync(dir)
        ? readdirSync(dir, { withFileTypes: true })
            .filter((entry) => entry.isDirectory())
            .map((entry) => join(dir, entry.name))
        : []
    );

for (const pkg of targets) {
  if (!existsSync(join(pkg, 'src'))) continue;
  if (usesPdfjs(pkg)) generateAndLog(pkg);
  for (const scssPath of scssFiles(join(pkg, 'src'))) {
    const name = basename(scssPath, '.scss');
    const ident = name.replace(/-([a-z0-9])/gi, (_, ch: string) => ch.toUpperCase());
    const outPath = join(dirname(scssPath), `${name}.styles.ts`);
    // `packages/` on the load path lets any package `@use 'common/src/styles/tokens'`.
    // `charset: false`: for a stylesheet with a character outside ASCII, Sass's compressed
    // output starts with a byte order mark. In a `<style>`'s text that mark is read as part
    // of the first selector, so the first rule never matches.
    const { css } = sass.compile(scssPath, {
      style: 'compressed',
      loadPaths: [packagesDir],
      charset: false,
    });
    const banner = `// AUTO-GENERATED from ${name}.scss by tooling/gen-styles.ts. Do not edit.\n`;
    writeFileSync(outPath, `${banner}export const ${ident}Styles = ${JSON.stringify(css)};\n`);
    console.log(`gen-styles: wrote ${relative(root, outPath)} (${css.length} bytes)`);
  }
}
