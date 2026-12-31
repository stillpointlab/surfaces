// Tasks in the local host's server, and creating either app: tasks' pages
// through the page route (the landing's redirect included), its three host ops,
// its facts from a real repository, and `POST /api/apps/create`.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createHost } from '../host';
import { git, gitEnv, makeRepository, tempFolder, writeFiles } from '../test-support';

import type { FoundInstance } from '../../shared/apps';
import type { LocalHost } from '../host';

const origin = 'http://127.0.0.1:5199';

const MANIFEST = 'docs/tasks/tasks.yaml';
const PHASE1 = 'docs/tasks/stage1/phase1';
const PHASE2 = 'docs/tasks/stage1/phase2';
const CARD = `${PHASE1}/specs/login.md`;
const LOGIN = '---\ncolumn: todo\ntitle: Login\n---\n\n# Login\n';

const FILES: Record<string, string> = {
  [MANIFEST]: [
    'version: 1',
    'columns:',
    '  - id: todo',
    '    label: Todo',
    '  - id: in-progress',
    '    label: In progress',
    '  - id: done',
    '    label: Done',
    'kinds:',
    '  - id: spec',
    'current:',
    '  stage: 1',
    '  phase: 1',
    '',
  ].join('\n'),
  [CARD]: LOGIN,
  [`${PHASE1}/specs/other.md`]: `---\ncolumn: done\n---\n\n# Other\n\nSee [login](login.md).\n`,
  [`${PHASE2}/specs/.gitkeep`]: '',
  'README.md': 'The repository.\n',
};

const CREATE_TASKS = {
  columns: [
    { id: 'todo', label: 'Todo' },
    { id: 'done', label: 'Done' },
  ],
  kinds: [{ id: 'spec' }],
};

let folder: ReturnType<typeof tempFolder>;
let root: string;
let env: NodeJS.ProcessEnv;
let host: LocalHost;

beforeEach(() => {
  folder = tempFolder();
  root = join(folder.path, 'served');
  env = gitEnv(folder.path);
});
afterEach(async () => {
  await host?.close();
  folder.cleanup();
});

async function start(files: Record<string, string> = FILES, repository = true): Promise<void> {
  if (repository) makeRepository(root, env, files);
  else writeFiles(root, files);
  host = createHost({ root, origin, token: null, env, warn: () => undefined });
  await host.ready();
}

function request(path: string, init: RequestInit = {}): Promise<Response> {
  return host.fetch(new Request(`${origin}${path}`, init));
}

function post(path: string, body: unknown): Promise<Response> {
  return request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin },
    body: JSON.stringify(body),
  });
}

async function page(path = '', query = ''): Promise<Record<string, unknown> & { status: number }> {
  const params = new URLSearchParams({ manifestPath: MANIFEST, path, query });
  const response = await request(`/api/apps/page?${params}`);
  return { status: response.status, ...((await response.json()) as Record<string, unknown>) };
}

async function op(body: object): Promise<Record<string, unknown> & { status: number }> {
  const response = await post('/api/apps/op', { manifestPath: MANIFEST, ...body });
  return { status: response.status, ...((await response.json()) as Record<string, unknown>) };
}

async function apps(): Promise<FoundInstance[]> {
  return ((await (await request('/api/apps')).json()) as { apps: FoundInstance[] }).apps;
}

type Card = {
  path: string;
  column: string;
  dirty?: boolean;
  versionColumn?: string;
  movedFrom?: string;
};
const cardOf = (answer: Record<string, unknown>): Card => (answer.reply as { card: Card }).card;

describe('tasks’ pages through the page route', () => {
  beforeEach(() => start());

  it('finds the task project and its label', async () => {
    expect(await apps()).toMatchObject([
      { app: 'tasks', manifestPath: MANIFEST, folder: 'docs/tasks', icon: 'task', valid: true },
    ]);
  });

  it('redirects the landing to the current stage, under the app’s base', async () => {
    expect(await page()).toEqual({
      status: 200,
      ok: true,
      redirect: '#/app/docs/tasks/tasks.yaml/stage/1',
    });
  });

  it('answers a stage (with optional ?phase=), legacy phase redirects, /backlog, and old ?path= links', async () => {
    const legacyPhase = await page('/stage/1/phase/1');
    expect(legacyPhase).toEqual({
      status: 200,
      ok: true,
      redirect: '#/app/docs/tasks/tasks.yaml/stage/1?phase=1',
      permanent: true,
    });
    const stage = await page('/stage/1');
    expect(stage).toMatchObject({
      status: 200,
      view: { type: 'stage', stage: 1 },
      title: 'Stage 1 — Tasks',
      extras: { docsRoot: 'docs/tasks', phaseFilter: null },
    });
    const filteredStage = await page('/stage/1', 'phase=1');
    expect(filteredStage).toMatchObject({
      status: 200,
      view: { type: 'stage', stage: 1 },
      extras: { phaseFilter: 1, openCardPath: null, nav: { current: { stage: 1, phase: 1 } } },
    });
    const stageWithCard = await page('/stage/1', `phase=1&card=${encodeURIComponent(CARD)}`);
    expect(stageWithCard).toMatchObject({
      status: 200,
      view: { type: 'stage', stage: 1 },
      extras: { phaseFilter: 1, openCardPath: CARD },
    });
    const backlog = await page('/backlog', `card=${encodeURIComponent(CARD)}`);
    expect(backlog).toMatchObject({
      status: 200,
      view: { type: 'pool' },
      title: 'Backlog — Tasks',
      extras: { docsRoot: 'docs/tasks', openCardPath: CARD, nav: { current: { backlog: true } } },
    });
    expect(await page('', `path=${encodeURIComponent(PHASE2)}`)).toMatchObject({
      redirect: '#/app/docs/tasks/tasks.yaml/stage/1?phase=2',
      permanent: true,
    });
    expect((await page('/stage/9')).status).toBe(404);
  });
});

describe('tasks’ host ops, answered before the runner', () => {
  beforeEach(() => start());

  it('read-file answers a file’s text, with no revision', async () => {
    expect(await op({ op: { type: 'read-file', path: CARD } })).toEqual({
      status: 200,
      ok: true,
      reply: { content: LOGIN },
    });
    const missing = await op({ op: { type: 'read-file', path: `${PHASE1}/specs/nowhere.md` } });
    expect(missing).toMatchObject({ status: 409, ok: false, code: 'HOST_FILE_NOT_FOUND' });
  });

  it('read-file refuses a file that is not the instance’s, though the folder holds it', async () => {
    // The port reads it; the app does not.
    expect((await request('/api/file?path=README.md')).status).toBe(200);
    for (const path of ['README.md', 'docs/tasksx/a.md', '../outside.md']) {
      expect(await op({ op: { type: 'read-file', path } })).toEqual({
        status: 400,
        ok: false,
        code: 'APP_OP_INVALID',
        message: `The op is not valid: path: ${JSON.stringify(path)} is not one of this app's files.`,
      });
    }
  });

  it('scan-references answers the files that link to a card at a path it left', async () => {
    const moved = await op({
      op: { type: 'move-file', path: CARD, target: { boardPath: PHASE2, column: 'todo' } },
    });
    expect(moved.status).toBe(200);
    const path = cardOf(moved).path;
    expect(await op({ op: { type: 'scan-references', path } })).toEqual({
      status: 200,
      ok: true,
      reply: { references: [`${PHASE1}/specs/other.md`] },
    });
  });

  it('finds the links a fix pointed at a path the card has left again', async () => {
    const other = `${PHASE1}/specs/other.md`;
    const move = async (path: string, boardPath: string) =>
      cardOf(await op({ op: { type: 'move-file', path, target: { boardPath, column: 'todo' } } }))
        .path as string;
    const fix = (path: string, from: string) =>
      op({ op: { type: 'fix-references', path, from, referencingPaths: [other] } });

    const there = await move(CARD, PHASE2);
    expect(await fix(there, CARD)).toMatchObject({ status: 200, reply: { fixed: 1 } });
    expect(readFileSync(join(root, other), 'utf8')).toContain('(../../phase2/specs/login.md)');

    // Back where it was: git reports no move, and the link points at nothing.
    const back = await move(there, PHASE1);
    expect(back).toBe(CARD);
    expect(await op({ op: { type: 'scan-references', path: back } })).toMatchObject({
      reply: { references: [] },
    });
    expect(await op({ op: { type: 'scan-references', path: back, from: there } })).toMatchObject({
      reply: { references: [other] },
    });
    expect(await fix(back, there)).toMatchObject({ status: 200, reply: { fixed: 1 } });
    expect(readFileSync(join(root, other), 'utf8')).toContain('(login.md)');
  });

  it('refuses resolve: there is nothing to resolve without a remote', async () => {
    expect(await op({ op: { type: 'resolve', path: CARD, mode: 'take-latest' } })).toMatchObject({
      status: 409,
      ok: false,
      code: 'HOST_NOTHING_TO_RESOLVE',
    });
    expect(await op({ op: { type: 'read-file' } })).toMatchObject({
      status: 400,
      code: 'APP_OP_INVALID',
    });
  });
});

describe('card-scoped read-card-file and write-card-file while app is locked', () => {
  const POOL_CARD = 'docs/tasks/unassigned/specs/backlog_item.md';
  const TEMPLATE = 'docs/tasks/spec.template.md';
  const LOCKED_FILES: Record<string, string> = {
    [MANIFEST]: [
      'version: 1',
      'columns:',
      '  - id: todo',
      '    label: Todo',
      '  - id: in-progress',
      '    label: In progress',
      '  - id: done',
      '    label: Done',
      'kinds:',
      '  - id: spec',
      '    template: spec.template.md',
      'tags: [apps, polish]',
      'current:',
      '  stage: 1',
      '  phase: 1',
      '',
    ].join('\n'),
    [TEMPLATE]: '---\ncolumn: todo\n---\n\n# Spec template\n',
    [CARD]: LOGIN,
    [POOL_CARD]: '---\ntitle: Backlog item\n---\n\n# Backlog item\n',
    'docs/tasks/unassigned/order.yaml': '- unassigned/specs/backlog_item.md\n',
    [`${PHASE1}/notes.md`]: '# Loose note outside kind folder\n',
    [`${PHASE2}/specs/.gitkeep`]: '',
    'README.md': 'The repository.\n',
  };

  it('read-card-file returns content + git HEAD baseContent (including after move-file) and null for untracked cards', async () => {
    await start(LOCKED_FILES, true);
    expect((await apps())[0].unlocked).toBe(false);

    // Tracked clean card: baseContent equals HEAD.
    expect(await op({ op: { type: 'read-card-file', path: CARD } })).toEqual({
      status: 200,
      ok: true,
      reply: { content: LOGIN, baseContent: LOGIN },
    });

    // Write edits via write-card-file while locked: read-card-file returns new content + original HEAD baseContent.
    const updated =
      '---\ncolumn: in-progress\ntitle: Login v2\ntags: [apps]\n---\n\n# Login v2\n\n## Details\nUpdated body.\n';
    const written = await op({ op: { type: 'write-card-file', path: CARD, content: updated } });
    expect(written.status).toBe(200);
    expect(written.revision).toMatch(/^[0-9a-f]{64}$/);
    expect(cardOf(written)).toMatchObject({
      path: CARD,
      frontmatterTitle: 'Login v2',
      column: 'in-progress',
      tags: ['apps'],
      changed: true,
      dirty: true,
      versionColumn: 'todo',
      excerpt: expect.arrayContaining([{ text: 'Details', bold: true }]),
    });
    expect(readFileSync(join(root, CARD), 'utf8')).toBe(updated);

    expect(await op({ op: { type: 'read-card-file', path: CARD } })).toEqual({
      status: 200,
      ok: true,
      reply: { content: updated, baseContent: LOGIN },
    });

    // After move-file (staged rename), read-card-file still finds HEAD baseContent from the old path.
    const moved = await op({
      op: { type: 'move-file', path: CARD, target: { boardPath: PHASE2, column: 'in-progress' } },
    });
    const movedPath = cardOf(moved).path;
    const afterMove = await op({ op: { type: 'read-card-file', path: movedPath } });
    expect(afterMove).toMatchObject({
      status: 200,
      ok: true,
      reply: { baseContent: LOGIN },
    });

    // Newly created (untracked) card: baseContent is null.
    const created = await op({
      op: { type: 'create-card', boardPath: PHASE1, title: 'Fresh card', kind: 'spec' },
    });
    const createdPath = cardOf(created).path;
    expect(await op({ op: { type: 'read-card-file', path: createdPath } })).toMatchObject({
      status: 200,
      ok: true,
      reply: { baseContent: null },
    });
  });

  it('read-card-file returns baseContent: null outside a git repository', async () => {
    await start(LOCKED_FILES, false);
    expect(await op({ op: { type: 'read-card-file', path: CARD } })).toEqual({
      status: 200,
      ok: true,
      reply: { content: LOGIN, baseContent: null },
    });
  });

  it('write-card-file edits pool cards, records an undoable journal step, and keeps PUT /api/files locked', async () => {
    await start(LOCKED_FILES, true);

    // Direct raw PUT /api/files on the card is still refused while app is locked.
    const rawPut = await request('/api/files', {
      method: 'PUT',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({
        changes: [{ kind: 'write', path: CARD, content: '# Bypass attempt\n' }],
      }),
    });
    expect(rawPut.status).toBe(409);
    expect(await rawPut.json()).toMatchObject({ ok: false, code: 'HOST_SCOPE_LOCKED' });

    // write-card-file succeeds on both phase board and unassigned pool cards while locked.
    const edited = '---\ncolumn: done\ntitle: Login done\n---\n\n# Login done\n';
    const saved = await op({ op: { type: 'write-card-file', path: CARD, content: edited } });
    expect(saved.status).toBe(200);
    expect(readFileSync(join(root, CARD), 'utf8')).toBe(edited);

    const poolEdited = '---\ntitle: Backlog v2\n---\n\n# Backlog v2\n';
    const poolSaved = await op({
      op: { type: 'write-card-file', path: POOL_CARD, content: poolEdited },
    });
    expect(poolSaved.status).toBe(200);
    expect(cardOf(poolSaved)).toMatchObject({ path: POOL_CARD, frontmatterTitle: 'Backlog v2' });

    // Undo journal recorded the write-card-file steps and restores the previous bytes cleanly.
    const undonePool = await post('/api/undo', {});
    expect(undonePool.status).toBe(200);
    expect(await undonePool.json()).toMatchObject({ ok: true, label: 'Tasks: write-card-file' });
    expect(readFileSync(join(root, POOL_CARD), 'utf8')).toBe(LOCKED_FILES[POOL_CARD]);

    const undoneCard = await post('/api/undo', {});
    expect(undoneCard.status).toBe(200);
    expect(readFileSync(join(root, CARD), 'utf8')).toBe(LOGIN);
  });

  it('rejects non-card paths with TASKS_INVALID_CARD_PATH on both read-card-file and write-card-file', async () => {
    await start(LOCKED_FILES, true);
    const forbidden = [
      MANIFEST,
      'docs/tasks/unassigned/order.yaml',
      TEMPLATE,
      `${PHASE1}/notes.md`,
      `${PHASE2}/specs/.gitkeep`,
      'README.md',
      'docs/tasks/../README.md',
    ];
    for (const path of forbidden) {
      expect(
        await op({ op: { type: 'write-card-file', path, content: '# No\n' } }),
        path
      ).toMatchObject({ status: 400, ok: false, code: 'TASKS_INVALID_CARD_PATH' });
      expect(await op({ op: { type: 'read-card-file', path } }), path).toMatchObject({
        status: 400,
        ok: false,
        code: 'TASKS_INVALID_CARD_PATH',
      });
    }

    // Missing card inside a valid kind folder answers 404 on write and 409 HOST_FILE_NOT_FOUND on read.
    const missing = `${PHASE1}/specs/missing.md`;
    expect(
      await op({ op: { type: 'write-card-file', path: missing, content: '# X\n' } })
    ).toMatchObject({ status: 404, ok: false, code: 'TASKS_CARD_NOT_FOUND' });
    expect(await op({ op: { type: 'read-card-file', path: missing } })).toMatchObject({
      status: 409,
      ok: false,
      code: 'HOST_FILE_NOT_FOUND',
    });
  });
});

describe('tasks’ facts on a real repository', () => {
  beforeEach(() => start());

  it('marks a card moved to another column with the column it had', async () => {
    const moved = await op({
      op: { type: 'move', path: CARD, column: 'in-progress' },
      view: { type: 'board', path: PHASE1 },
    });
    expect(cardOf(moved)).toMatchObject({
      column: 'in-progress',
      dirty: true,
      versionColumn: 'todo',
    });
    expect(readFileSync(join(root, CARD), 'utf8')).toContain('column: in-progress');
  });

  it('compares with the new commit as soon as the host’s own commit lands', async () => {
    const view = { type: 'board', path: PHASE1 };
    const moved = await op({ op: { type: 'move', path: CARD, column: 'in-progress' }, view });
    expect(cardOf(moved)).toMatchObject({ dirty: true, versionColumn: 'todo' });
    const committed = await post('/api/commit', { paths: [CARD], message: 'Start the login card' });
    expect(committed.status).toBe(200);
    // Changed again at once, with no wait for the watch on `HEAD`: the column it
    // came from is the new commit's, not the one kept from before it.
    const again = await op({ op: { type: 'move', path: CARD, column: 'done' }, view });
    expect(cardOf(again)).toMatchObject({
      column: 'done',
      dirty: true,
      versionColumn: 'in-progress',
    });
  });

  it('says where a card moved to another phase came from, and git sees a rename', async () => {
    const moved = await op({
      op: { type: 'move-file', path: CARD, target: { boardPath: PHASE2, column: 'todo' } },
    });
    const card = cardOf(moved);
    expect(card).toMatchObject({ movedFrom: CARD });
    expect(card.path.startsWith(`${PHASE2}/`)).toBe(true);
    expect(git(root, env, 'status', '--porcelain').trim()).toBe(`R  ${CARD} -> ${card.path}`);
    // Read again through the page, the mark is still there.
    const stage = await page('/stage/1');
    const phase2 = (stage.state as { phases: { phase: number; cards: Card[] }[] }).phases.find(
      (candidate) => candidate.phase === 2
    )!;
    expect(phase2.cards.find((candidate) => candidate.path === card.path)).toMatchObject({
      movedFrom: CARD,
    });
  });
});

describe('creating an instance', () => {
  const create = (body: object) => post('/api/apps/create', body);

  it('creates a task project in a folder: the files, the new row, locked', async () => {
    await start({ 'README.md': 'r\n' }, false);
    const response = await create({ app: 'tasks', folder: 'plans', input: CREATE_TASKS });
    expect(await response.json()).toEqual({ ok: true, manifestPath: 'plans/tasks.yaml' });
    expect(existsSync(join(root, 'plans/tasks.yaml'))).toBe(true);
    expect(await apps()).toMatchObject([
      { app: 'tasks', manifestPath: 'plans/tasks.yaml', valid: true, unlocked: false },
    ]);
  });

  it('creates an inventory with its first zone', async () => {
    await start({ 'README.md': 'r\n' }, false);
    const response = await create({
      app: 'inventory',
      folder: 'home',
      input: { label: 'Home', zones: ['Kitchen'] },
    });
    const answer = (await response.json()) as {
      ok: boolean;
      manifestPath?: string;
      message?: string;
    };
    expect(answer).toMatchObject({ ok: true, manifestPath: 'home/inventory.yaml' });
  });

  it('refuses a folder whose region would share a path with a found instance’s', async () => {
    await start({ 'README.md': 'r\n' }, false);
    await create({ app: 'tasks', folder: 'plans', input: CREATE_TASKS });
    for (const inside of ['plans/inventory', 'plans']) {
      const response = await create({ app: 'inventory', folder: inside, input: { label: 'Home' } });
      expect(response.status).toBe(409);
      expect(((await response.json()) as { code: string }).code).toBe('HOST_APP_OVERLAP');
    }
    // Above an instance is an overlap too.
    await create({ app: 'inventory', folder: 'a/b', input: { label: 'Home' } });
    const above = await create({ app: 'tasks', folder: 'a', input: CREATE_TASKS });
    expect(above.status).toBe(409);
    expect(await apps()).toHaveLength(2);
  });

  it('refuses a project at the root whose seeded files land in another instance’s folder', async () => {
    // A card the root project would own, in a folder an inventory holds.
    await start({ 'README.md': 'r\n', 'stage1/phase1/specs/a.md': '# A\n' }, false);
    await create({ app: 'inventory', folder: 'stage1', input: { label: 'Home' } });
    const root = await create({ app: 'tasks', folder: '', confirmRoot: true, input: CREATE_TASKS });
    expect(root.status).toBe(409);
    expect(((await root.json()) as { message: string }).message).toContain('stage1/inventory.yaml');
  });

  it('asks consent for a task project at the root, and creates it given', async () => {
    await start({ 'README.md': 'r\n' }, false);
    const refused = await create({ app: 'tasks', folder: '', input: CREATE_TASKS });
    expect(refused.status).toBe(400);
    expect(((await refused.json()) as { code: string }).code).toBe('ROOT_CONFIRM_REQUIRED');
    const made = await create({ app: 'tasks', folder: '', confirmRoot: true, input: CREATE_TASKS });
    expect(await made.json()).toEqual({ ok: true, manifestPath: 'tasks.yaml' });
    expect((await apps())[0]).toMatchObject({ folder: '', manifestPath: 'tasks.yaml' });
  });

  it('refuses an app it does not know, a folder outside the root, and a bad input', async () => {
    await start({ 'README.md': 'r\n' }, false);
    expect((await create({ app: 'nope', folder: 'x', input: {} })).status).toBe(404);
    const outside = await create({ app: 'tasks', folder: '../x', input: CREATE_TASKS });
    expect(((await outside.json()) as { code: string }).code).toBe('HOST_PATH_OUTSIDE_ROOT');
    const unusable = await create({ app: 'tasks', folder: 'a//b', input: CREATE_TASKS });
    expect(unusable.status).toBe(400);
    expect(((await unusable.json()) as { code: string }).code).toBe('HOST_PATH_INVALID');
    const bad = await create({ app: 'tasks', folder: 'x', input: { columns: [] } });
    expect(bad.status).toBe(400);
    expect((await create({ app: 'tasks' })).status).toBe(400);
  });
});

describe('manifest-relative template and pool order paths across served layouts', () => {
  const manifestWithTemplate = (template = 'brief.template.md') =>
    [
      'version: 1',
      'columns:',
      '  - id: todo',
      '    label: Todo',
      '  - id: done',
      '    label: Done',
      'kinds:',
      '  - id: seed',
      '  - id: brief',
      `    template: ${template}`,
      'current:',
      '  stage: 1',
      '  phase: 1',
      '',
    ].join('\n');

  const boardOf = async (manifestPath: string) => {
    const params = new URLSearchParams({ manifestPath, path: '/backlog', query: '' });
    return (await (await request(`/api/apps/page?${params}`)).json()) as {
      ok: boolean;
      state: { pool: { cards: { path: string }[] } };
    };
  };

  it('opens sibling repos under a parent folder, keeps pool order, creates cards, and writes manifest-relative order', async () => {
    await start(
      {
        'alpha/docs/tasks/tasks.yaml': manifestWithTemplate(),
        'alpha/docs/tasks/brief.template.md': '---\ncolumn: todo\n---\n\n# Alpha Template\n',
        'alpha/docs/tasks/unassigned/seeds/a.md': '---\ntitle: A\n---\n\n# A\n',
        'alpha/docs/tasks/unassigned/seeds/b.md': '---\ntitle: B\n---\n\n# B\n',
        'alpha/docs/tasks/unassigned/order.yaml':
          '# Priority\n- unassigned/seeds/b.md  # top\n- unassigned/seeds/a.md\n',
        'beta/docs/tasks/tasks.yaml': manifestWithTemplate(),
        'beta/docs/tasks/brief.template.md': '---\ncolumn: todo\n---\n\n# Beta Template\n',
      },
      false
    );

    expect(await apps()).toMatchObject([
      { app: 'tasks', manifestPath: 'alpha/docs/tasks/tasks.yaml', valid: true, errors: [] },
      { app: 'tasks', manifestPath: 'beta/docs/tasks/tasks.yaml', valid: true, errors: [] },
    ]);

    const alphaBoard = await boardOf('alpha/docs/tasks/tasks.yaml');
    expect(alphaBoard.ok).toBe(true);
    expect(alphaBoard.state.pool.cards.map((c) => c.path)).toEqual([
      'alpha/docs/tasks/unassigned/seeds/b.md',
      'alpha/docs/tasks/unassigned/seeds/a.md',
    ]);

    for (const repo of ['alpha', 'beta']) {
      const created = await post('/api/apps/op', {
        manifestPath: `${repo}/docs/tasks/tasks.yaml`,
        op: {
          type: 'create-card',
          boardPath: `${repo}/docs/tasks/stage1/phase1`,
          title: 'Hello',
          kind: 'brief',
        },
      });
      expect(created.status).toBe(200);
      expect(
        readFileSync(join(root, `${repo}/docs/tasks/stage1/phase1/briefs/hello.md`), 'utf8')
      ).toContain(repo === 'alpha' ? '# Alpha Template' : '# Beta Template');
    }

    const reordered = await post('/api/apps/op', {
      manifestPath: 'alpha/docs/tasks/tasks.yaml',
      op: {
        type: 'reorder-pool',
        paths: ['alpha/docs/tasks/unassigned/seeds/a.md', 'alpha/docs/tasks/unassigned/seeds/b.md'],
      },
    });
    expect(reordered.status).toBe(200);
    expect(readFileSync(join(root, 'alpha/docs/tasks/unassigned/order.yaml'), 'utf8')).toBe(
      '# Priority\n- unassigned/seeds/a.md\n- unassigned/seeds/b.md  # top\n'
    );

    const moved = await post('/api/apps/op', {
      manifestPath: 'alpha/docs/tasks/tasks.yaml',
      op: {
        type: 'move-file',
        path: 'alpha/docs/tasks/unassigned/seeds/a.md',
        target: { boardPath: 'alpha/docs/tasks/stage1/phase1', column: 'todo' },
      },
    });
    expect(moved.status).toBe(200);
    expect(readFileSync(join(root, 'alpha/docs/tasks/unassigned/order.yaml'), 'utf8')).toBe(
      '# Priority\n- unassigned/seeds/b.md  # top\n'
    );
  });

  it('opens a served subfolder inside a repository (e.g. serving docs/)', async () => {
    await start(
      {
        'docs/tasks/tasks.yaml': manifestWithTemplate(),
        'docs/tasks/brief.template.md': '---\ncolumn: todo\n---\n\n# Subfolder Template\n',
        'docs/tasks/unassigned/seeds/a.md': '---\ntitle: A\n---\n\n# A\n',
        'docs/tasks/unassigned/seeds/b.md': '---\ntitle: B\n---\n\n# B\n',
        'docs/tasks/unassigned/order.yaml': '- unassigned/seeds/b.md\n- unassigned/seeds/a.md\n',
      },
      true
    );
    await host.close();
    host = createHost({
      root: join(root, 'docs'),
      origin,
      token: null,
      env,
      warn: () => undefined,
    });
    await host.ready();

    expect(await apps()).toMatchObject([
      { app: 'tasks', manifestPath: 'tasks/tasks.yaml', valid: true, errors: [] },
    ]);
    const board = await boardOf('tasks/tasks.yaml');
    expect(board.state.pool.cards.map((c) => c.path)).toEqual([
      'tasks/unassigned/seeds/b.md',
      'tasks/unassigned/seeds/a.md',
    ]);
    const created = await post('/api/apps/op', {
      manifestPath: 'tasks/tasks.yaml',
      op: { type: 'create-card', boardPath: 'tasks/stage1/phase1', title: 'Sub', kind: 'brief' },
    });
    expect(created.status).toBe(200);
    expect(readFileSync(join(root, 'docs/tasks/stage1/phase1/briefs/sub.md'), 'utf8')).toContain(
      '# Subfolder Template'
    );
  });

  it('works at a repository’s own root and when the tasks folder is moved without editing files', async () => {
    const portable = {
      'tasks.yaml': manifestWithTemplate(),
      'brief.template.md': '---\ncolumn: todo\n---\n\n# Repo Template\n',
      'unassigned/seeds/a.md': '---\ntitle: A\n---\n\n# A\n',
      'unassigned/seeds/b.md': '---\ntitle: B\n---\n\n# B\n',
      'unassigned/order.yaml': '- unassigned/seeds/b.md\n- unassigned/seeds/a.md\n',
    };
    const at = (dir: string) =>
      Object.fromEntries(Object.entries(portable).map(([k, v]) => [`${dir}/${k}`, v]));

    await start(at('docs/tasks'), true);
    expect(await apps()).toMatchObject([
      { app: 'tasks', manifestPath: 'docs/tasks/tasks.yaml', valid: true, errors: [] },
    ]);
    expect((await boardOf('docs/tasks/tasks.yaml')).state.pool.cards.map((c) => c.path)).toEqual([
      'docs/tasks/unassigned/seeds/b.md',
      'docs/tasks/unassigned/seeds/a.md',
    ]);

    await host.close();
    root = join(folder.path, 'moved');
    await start(at('planning/work'), false);
    expect(await apps()).toMatchObject([
      { app: 'tasks', manifestPath: 'planning/work/tasks.yaml', valid: true, errors: [] },
    ]);
    expect((await boardOf('planning/work/tasks.yaml')).state.pool.cards.map((c) => c.path)).toEqual(
      ['planning/work/unassigned/seeds/b.md', 'planning/work/unassigned/seeds/a.md']
    );
  });

  it('writes manifest-relative order entries for a template-less nested board with no order.yaml', async () => {
    await start(
      {
        'repo/docs/tasks/tasks.yaml': [
          'version: 1',
          'columns:',
          '  - id: todo',
          '    label: Todo',
          '  - id: done',
          '    label: Done',
          'kinds:',
          '  - id: seed',
          'current:',
          '  stage: 1',
          '  phase: 1',
          '',
        ].join('\n'),
        'repo/docs/tasks/unassigned/seeds/a.md': '---\ntitle: A\n---\n\n# A\n',
        'repo/docs/tasks/unassigned/seeds/b.md': '---\ntitle: B\n---\n\n# B\n',
      },
      false
    );

    const reordered = await post('/api/apps/op', {
      manifestPath: 'repo/docs/tasks/tasks.yaml',
      op: {
        type: 'reorder-pool',
        paths: ['repo/docs/tasks/unassigned/seeds/b.md', 'repo/docs/tasks/unassigned/seeds/a.md'],
      },
    });
    expect(reordered.status).toBe(200);
    expect(readFileSync(join(root, 'repo/docs/tasks/unassigned/order.yaml'), 'utf8')).toContain(
      '- unassigned/seeds/b.md\n- unassigned/seeds/a.md\n'
    );
  });

  it('refuses an old-form repo-root template path instead of resolving it', async () => {
    await start(
      {
        'docs/tasks/tasks.yaml': manifestWithTemplate('docs/tasks/brief.template.md'),
        'docs/tasks/brief.template.md': '---\ncolumn: todo\n---\n\n# Old\n',
      },
      true
    );

    expect(await apps()).toMatchObject([
      {
        app: 'tasks',
        manifestPath: 'docs/tasks/tasks.yaml',
        valid: false,
        errors: [
          "template for kind 'brief': 'docs/tasks/docs/tasks/brief.template.md' does not exist",
        ],
      },
    ]);
  });
});
