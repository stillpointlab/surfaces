// Validate docs/tasks integrity without requiring a package build (runs in
// `npm run lint` before `npm run build` in CI):
// 1. tasks.yaml declares columns, kinds, and existing template files.
// 2. unassigned/order.yaml matches every card under unassigned/ (no missing,
//    dangling, or duplicate entries).
// 3. Card frontmatter closes cleanly and uses declared column ids.
// 4. Relative markdown links on open cards (column != done) resolve on disk.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MARKDOWN_RE = /\.(md|markdown)$/i;

interface ParsedManifest {
  columns: Set<string>;
  kindDirs: Set<string>;
  templates: string[];
}

function parseManifest(text: string): { manifest: ParsedManifest; errors: string[] } {
  const columns = new Set<string>();
  const kindDirs = new Set<string>();
  const templates: string[] = [];
  const errors: string[] = [];

  let section: 'columns' | 'kinds' | null = null;
  let pendingKindId: string | null = null;
  let pendingKindDir: string | null = null;

  const flushKind = (): void => {
    if (pendingKindId !== null) {
      kindDirs.add(pendingKindDir ?? `${pendingKindId}s`);
      pendingKindId = null;
      pendingKindDir = null;
    }
  };

  for (const rawLine of text.split('\n')) {
    const line = rawLine.replace(/#.*$/, '');
    if (line.trim() === '') continue;

    if (!/^\s/.test(line)) {
      flushKind();
      const top = /^([A-Za-z0-9_-]+)\s*:/.exec(line);
      if (top?.[1] === 'columns') section = 'columns';
      else if (top?.[1] === 'kinds') section = 'kinds';
      else section = null;
      continue;
    }

    if (section === 'columns') {
      const id = /^\s*-\s+id:\s*['"]?([A-Za-z0-9_-]+)['"]?/.exec(line);
      if (id?.[1]) columns.add(id[1]);
    } else if (section === 'kinds') {
      const id = /^\s*-\s+id:\s*['"]?([A-Za-z0-9_-]+)['"]?/.exec(line);
      if (id?.[1]) {
        flushKind();
        pendingKindId = id[1];
        continue;
      }
      const dir = /^\s+dir:\s*['"]?([^'"\s]+)['"]?/.exec(line);
      if (dir?.[1]) pendingKindDir = dir[1];
      const tpl = /^\s+template:\s*['"]?([^'"\s]+)['"]?/.exec(line);
      if (tpl?.[1]) templates.push(tpl[1]);
    }
  }
  flushKind();

  if (columns.size === 0) errors.push('tasks.yaml: no columns declared');
  if (kindDirs.size === 0) errors.push('tasks.yaml: no kinds declared');
  return { manifest: { columns, kindDirs, templates }, errors };
}

function* walkMarkdown(dir: string): Generator<string> {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walkMarkdown(full);
    else if (MARKDOWN_RE.test(entry.name)) yield full;
  }
}

function stripCode(markdown: string): string {
  return markdown.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]+`/g, '');
}

function checkFrontmatter(
  relPath: string,
  text: string,
  declaredColumns: ReadonlySet<string>,
  problems: string[]
): { column: string | null } {
  if (!text.startsWith('---\n') && !text.startsWith('---\r\n')) {
    return { column: null };
  }
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) {
    problems.push(`${relPath}: unclosed YAML frontmatter`);
    return { column: null };
  }
  const colMatch = /^column:\s*['"]?([^\s'"#]+)['"]?/m.exec(match[1]);
  const column = colMatch?.[1] ?? null;
  if (column !== null && !declaredColumns.has(column)) {
    problems.push(`${relPath}: unknown column "${column}"`);
  }
  return { column };
}

function checkRelativeLinks(
  absPath: string,
  relPath: string,
  text: string,
  problems: string[]
): void {
  const cleaned = stripCode(text);
  const linkRe = /!?\[[^\]]*\]\(([^)#\s]+)(?:#[^)\s]*)?(?:\s+"[^"]*")?\)/g;
  for (const match of cleaned.matchAll(linkRe)) {
    const target = match[1];
    if (
      target.startsWith('http://') ||
      target.startsWith('https://') ||
      target.startsWith('mailto:') ||
      target.startsWith('#')
    ) {
      continue;
    }
    const resolved = normalize(resolve(dirname(absPath), target));
    if (!existsSync(resolved)) {
      problems.push(`${relPath}: broken relative link "${target}"`);
    }
  }
}

/** Validate a tasks directory (such as `docs/tasks`). Returns a list of problems. */
export function checkTasksDir(tasksDir: string): string[] {
  const problems: string[] = [];
  const manifestPath = join(tasksDir, 'tasks.yaml');
  if (!existsSync(manifestPath)) {
    return ['tasks.yaml: file not found'];
  }

  const { manifest, errors } = parseManifest(readFileSync(manifestPath, 'utf8'));
  problems.push(...errors);

  for (const template of manifest.templates) {
    if (!existsSync(join(tasksDir, template))) {
      problems.push(`tasks.yaml: declared template "${template}" not found`);
    }
  }

  // Verify unassigned/order.yaml matches unassigned/<kindDir>/*.md on disk.
  const unassignedDir = join(tasksDir, 'unassigned');
  const orderPath = join(unassignedDir, 'order.yaml');
  if (existsSync(unassignedDir)) {
    const diskCards = new Set<string>();
    for (const file of walkMarkdown(unassignedDir)) {
      const rel = relative(tasksDir, file).replace(/\\/g, '/');
      const parts = rel.split('/');
      if (parts.length === 3 && manifest.kindDirs.has(parts[1])) {
        diskCards.add(rel);
      }
    }

    if (!existsSync(orderPath)) {
      if (diskCards.size > 0) problems.push('unassigned/order.yaml: file not found');
    } else {
      const seen = new Set<string>();
      const orderText = readFileSync(orderPath, 'utf8');
      for (const rawLine of orderText.split('\n')) {
        const entry = /^\s*-\s+([^\s#]+)/.exec(rawLine)?.[1];
        if (!entry) continue;
        if (seen.has(entry)) {
          problems.push(`unassigned/order.yaml: duplicate entry "${entry}"`);
          continue;
        }
        seen.add(entry);
        if (!existsSync(join(tasksDir, entry))) {
          problems.push(`unassigned/order.yaml: missing file "${entry}"`);
        }
      }
      for (const card of [...diskCards].sort()) {
        if (!seen.has(card)) {
          problems.push(`unassigned/order.yaml: unranked card "${card}"`);
        }
      }
    }
  }

  // Validate frontmatter on every card, and relative links on open cards / README.
  for (const file of walkMarkdown(tasksDir)) {
    const rel = relative(tasksDir, file).replace(/\\/g, '/');
    if (rel.includes('.template.')) continue;
    const text = readFileSync(file, 'utf8');
    const isCard = rel.startsWith('stage') || rel.startsWith('unassigned/');
    const { column } = isCard
      ? checkFrontmatter(rel, text, manifest.columns, problems)
      : { column: null };
    if (column !== 'done') {
      checkRelativeLinks(file, rel, text, problems);
    }
  }

  return problems;
}

/** Discover all task board directories: root `docs/tasks` plus per-package `packages/{apps,formats}/<name>/docs/tasks`. */
export function discoverTaskDirs(root: string): string[] {
  const dirs: string[] = [];
  const rootTasks = join(root, 'docs/tasks');
  if (existsSync(join(rootTasks, 'tasks.yaml'))) dirs.push(rootTasks);
  for (const group of ['packages/apps', 'packages/formats']) {
    const groupDir = join(root, group);
    if (!existsSync(groupDir)) continue;
    for (const entry of readdirSync(groupDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const pkgTasks = join(groupDir, entry.name, 'docs/tasks');
      if (existsSync(join(pkgTasks, 'tasks.yaml'))) dirs.push(pkgTasks);
    }
  }
  return dirs.sort();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const targets = process.argv[2] ? [resolve(process.argv[2])] : discoverTaskDirs(repoRoot);
  let totalProblems = 0;
  for (const target of targets) {
    const problems = checkTasksDir(target);
    if (problems.length > 0) {
      totalProblems += problems.length;
      console.error(
        `check-tasks: ${problems.length} problem(s) in ${relative(repoRoot, target) || target}:`
      );
      for (const problem of problems) console.error(`  ${problem}`);
    }
  }
  if (totalProblems > 0) process.exit(1);
  console.log(
    `check-tasks: ${targets.length} task board(s) clean (${targets.map((t) => relative(repoRoot, t) || t).join(', ')})`
  );
}
