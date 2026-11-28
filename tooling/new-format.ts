// Scaffold a format package from one of the templates in tooling/template.
//
//   npm run new-format -- <name>         a text format with an editor (template/format)
//   npm run new-format -- <name> --url   a preview given a URL, no editor (template/url-format)
//
// Copies the template to packages/formats/<name> as `@stillpointlab/<name>-format`,
// renaming `sample` → <name> (`sampleFormat` → <name>Format in camelCase) and
// `Sample` → <Name> in file names and contents. Each template is a workspace that
// builds, lints and tests with every other package, so the result does too with
// no edits beyond its name, appears in the harness (`npm run dev`) through its
// dev/fixtures.ts, and a host registers it through its `./format` descriptor.
// A longer name makes longer lines, so the command formats what it wrote.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const templates = {
  text: join(root, 'tooling', 'template', 'format'),
  url: join(root, 'tooling', 'template', 'url-format'),
};
const formatsDir = join(root, 'packages', 'formats');

// What a build, a test run or an install leaves in a template is not copied.
const SKIPPED_DIRS = new Set(['node_modules', 'dist']);
const SKIPPED_FILES = /\.styles\.ts$|\.tsbuildinfo$/;

const NAME = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

// What `scaffold` renames, longest first: the URL template's kebab name, then
// `sample` (a camelCase identifier's head when a capital follows, as in
// `sampleFormat`), then PascalCase.
const SAMPLE = /sample-url|sample|Sample/g;

const utf8 = new TextDecoder('utf-8', { fatal: true });

/** The file's text, or null when its bytes are not UTF-8 (media under dev/media). */
function asText(bytes: Uint8Array): string | null {
  try {
    return utf8.decode(bytes);
  } catch {
    return null;
  }
}

/**
 * The folder, relative to the root, of the repository's workspace whose package
 * is called `packageName`, or null when none is. The templates are workspaces
 * too (`sample`, `sample-url`), and so is `common` (`@stillpointlab/common-format`).
 */
export function workspaceNamed(packageName: string): string | null {
  const { workspaces } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    workspaces: string[];
  };
  for (const pattern of workspaces) {
    // Each is a folder, or the folders in one (`packages/formats/*`).
    const dirs = pattern.endsWith('/*')
      ? readdirSync(join(root, pattern.slice(0, -2)), { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => join(pattern.slice(0, -2), entry.name))
      : [pattern];
    for (const dir of dirs) {
      const manifest = join(root, dir, 'package.json');
      if (!existsSync(manifest)) continue;
      const { name } = JSON.parse(readFileSync(manifest, 'utf8')) as { name?: string };
      if (name === packageName) return dir;
    }
  }
  return null;
}

/**
 * Write the template (the URL one with `url`) to `<into>/<name>` and return that
 * folder. `into` is packages/formats unless a test says otherwise. Throws on a
 * name that is not kebab-case, a folder that already exists, or a package name
 * a workspace of the repository already has.
 */
export function scaffold(
  name: string,
  { url = false, into = formatsDir }: { url?: boolean; into?: string } = {}
): string {
  if (!NAME.test(name)) throw new Error(`"${name}" is not a kebab-case name`);
  const pascal = name
    .split('-')
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join('');
  const camel = pascal[0].toLowerCase() + pascal.slice(1);
  const dest = join(into, name);
  if (existsSync(dest)) throw new Error(`${dest} already exists`);
  const taken = workspaceNamed(`@stillpointlab/${name}-format`);
  if (taken) {
    throw new Error(
      `@stillpointlab/${name}-format is already the name of ${taken}: choose another name`
    );
  }

  // The URL template's kebab names (its package, tag, id and extension) are
  // `sample-url`, so the two templates share the workspace and the harness; they
  // fold into the one name. Then camelCase, kebab-case and PascalCase. One pass,
  // so a name that holds `sample` is never renamed again.
  const rename = (text: string): string =>
    text.replace(SAMPLE, (found: string, at: number) => {
      if (found === 'Sample') return pascal;
      if (found === 'sample' && /[A-Z]/.test(text[at + found.length] ?? '')) return camel;
      return name;
    });

  const copy = (from: string, to: string): void => {
    mkdirSync(to, { recursive: true });
    for (const entry of readdirSync(from, { withFileTypes: true })) {
      const source = join(from, entry.name);
      const target = join(to, rename(entry.name));
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRS.has(entry.name)) copy(source, target);
      } else if (!SKIPPED_FILES.test(entry.name)) {
        // Text is renamed; anything else (a test's image or clip) is copied as it is.
        const bytes = readFileSync(source);
        const text = asText(bytes);
        writeFileSync(target, text === null ? bytes : rename(text));
      }
    }
  };
  copy(url ? templates.url : templates.text, dest);
  return dest;
}

/**
 * Format every file under `dest` as the repository's own are, and return those
 * that changed. A template is formatted for the name `sample`; a longer name can
 * push a line past the width, and `npm run format` would then fail on a package
 * nobody has touched. The rules are read for a file of the same name at the
 * repository's root (a `package.json` has rules of its own), so a folder outside
 * it (a test's) is formatted alike.
 */
export async function formatScaffold(dest: string): Promise<string[]> {
  const prettier = await import('prettier');
  const changed: string[] = [];
  for (const entry of readdirSync(dest, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = join(entry.parentPath, entry.name);
    const standIn = join(root, basename(file));
    const info = await prettier.getFileInfo(standIn);
    if (info.inferredParser === null) continue;
    const options = (await prettier.resolveConfig(standIn)) ?? {};
    const text = readFileSync(file, 'utf8');
    const formatted = await prettier.format(text, { ...options, parser: info.inferredParser });
    if (formatted !== text) {
      writeFileSync(file, formatted);
      changed.push(relative(dest, file));
    }
  }
  return changed;
}

/** `npm run new-format -- <name> [--url]` */
async function main(args: string[]): Promise<void> {
  const flags = args.filter((arg) => arg.startsWith('-'));
  const names = args.filter((arg) => !arg.startsWith('-'));
  if (names.length !== 1 || flags.some((flag) => flag !== '--url') || !NAME.test(names[0])) {
    console.error('usage: npm run new-format -- <kebab-case-name> [--url]');
    process.exit(1);
  }
  const [name] = names;
  let dest: string;
  try {
    dest = scaffold(name, { url: flags.includes('--url') });
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
  await formatScaffold(dest);
  console.log(`created ${relative(root, dest)} (@stillpointlab/${name}-format)`);
  console.log('next: npm install, then add the row to the root README table and run npm run check');
  if (flags.includes('--url')) {
    console.log(
      `and its browser tests: npm run test:browser -- --project @stillpointlab/${name}-format`
    );
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2));
}
