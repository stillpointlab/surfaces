import { describeAppCore } from '@stillpointlab/common-format/testing/app';
import { expect } from 'vitest';

import { detectBoards, detectPool, kindPathsOf } from './boardDetection.js';
import { tasksCore } from './core.js';
import { parseFrontmatter, rewriteFrontmatter } from './frontmatter.js';
import { tasksLifecycle } from './lifecycle.js';
import { rewriteRelativeLinks } from './linkRewrite.js';
import { parseTasksManifest, validateManifestAgainstTree } from './manifest.js';
import {
  appendManifestListEntry,
  appendManifestTag,
  patchManifestEntryKey,
  removeManifestListEntry,
  rewriteManifestCurrent,
} from './manifestRewrite.js';
import { tasksModule } from './module.js';
import { parseOrderFileDetailed } from './pool.js';

import type {
  SharedTaskBacklogState,
  SharedTaskBoardState,
  SharedTaskStageState,
  TreeNode,
} from './types.js';
import type { Result } from '@stillpointlab/common-format/app';
import type {
  AppCoreRoundTrip,
  AppFixture,
  AppMountResult,
} from '@stillpointlab/common-format/testing/app';

function written(result: Result<{ content: string }>): string {
  if (!result.ok) throw new Error(`the rewrite refused: ${result.code} ${result.message}`);
  return result.content;
}

// The tasks core held to the app core suite (ADR-0028 decision 1: a rewrite
// keeps what a hand-edited file holds). Fixture folders hold the manifest at
// the root; README files and agent helper files beside cards stay unclaimed.

const minimal = {
  'tasks.yaml': [
    'version: 1',
    'columns:',
    '  - id: todo',
    '    label: Todo',
    '  - id: done',
    '    label: Done',
    'kinds:',
    '  - id: spec',
    '',
  ].join('\n'),
  'stage1/phase1/specs/first.md': '---\ncolumn: todo\n---\n\n# Spec: first\n',
};

const configuredManifest = [
  '# Tasks for the workshop repository.',
  'version: 1',
  'columns:',
  '  - id: todo',
  '    label: Todo',
  '  # handed to an agent, not yet landed',
  '  - id: in-progress',
  '    label: In progress',
  '  - id: done',
  '    label: Done',
  '',
  'defaultColumn: todo',
  'doneColumn: done',
  '',
  'kinds:',
  '  - id: seed',
  '    badge: sd',
  '  - id: spec',
  '    template: spec.template.md',
  '',
  '# The board opens here.',
  'current:',
  '  stage: 1',
  '  phase: 2',
  '',
  'tags:',
  '  # Type',
  '  - code',
  '  - docs',
  '',
].join('\n');

const configured = {
  'tasks.yaml': configuredManifest,
  'spec.template.md': '---\ncolumn: todo\n---\n\n# Spec: title\n',
  'stage1/phase2/specs/move-the-core.md': [
    '---',
    'column: in-progress',
    '# set by the board',
    'tags: [code]',
    '---',
    '',
    '# Spec: move the core',
    '',
    'See the [seed](../../../unassigned/seeds/idea.md).',
    '',
  ].join('\n'),
  'stage1/phase2/specs/no-frontmatter.md': '# Spec: written by hand\n\nNo block yet.\n',
  'unassigned/seeds/idea.md': '---\ncolumn: todo\n---\n\n# Seed: an idea\n',
  'unassigned/specs/later.md': '---\ncolumn: todo\n---\n\n# Spec: later\n',
  'unassigned/order.yaml': [
    '# Backlog pool priority order',
    '- unassigned/seeds/idea.md',
    '',
    '# Later',
    '- unassigned/specs/later.md  # after the walks',
    '',
  ].join('\n'),
  // Links to where the seed was before it moved to the pool.
  'stage1/phase2/specs/follow-up.md':
    '---\ncolumn: todo\n---\n\n# Spec: follow-up\n\nFrom the [seed](../../phase1/seeds/idea.md).\n',
  // Agents leave these beside cards. Not the app's, and the folder still mounts.
  'stage1/phase2/specs/README.md': 'Notes for whoever picks these up.\n',
  'stage1/phase2/specs/scratch.txt': 'helper output\n',
};

// Shaped like this repository's own docs/tasks/.
const surfacesShaped = {
  'tasks.yaml': [
    'version: 1',
    '',
    '# Three states.',
    'columns:',
    '  - id: todo',
    '    label: Todo',
    '  - id: done',
    '    label: Done',
    '',
    'frontmatterKey: column',
    'defaultColumn: todo',
    'doneColumn: done',
    '',
    'kinds:',
    '  - id: seed',
    '    badge: sd',
    '  - id: spike',
    '  - id: brief',
    '  - id: spec',
    '    badge: sp',
    '    creatable: false',
    '',
    'current:',
    '  stage: 2',
    '  phase: 3',
    '',
  ].join('\n'),
  'stage2/phase1/seeds/apps-breakout.md': '---\ncolumn: done\n---\n\n# Seed\n',
  'stage2/phase1/spikes/apps-breakout.md': '---\ncolumn: done\npr: 35\n---\n\n# Spike\n',
  'stage2/phase1/briefs/apps_breakout.md': '---\ncolumn: done\n---\n\n# Brief\n',
  'stage2/phase3/specs/tasks-core.md': '---\ncolumn: todo\n---\n\n# Spec: tasks core\n',
  'unassigned/seeds/result-types.md': '---\ncolumn: todo\n---\n\n# Seed\n',
  'unassigned/order.yaml': '- unassigned/seeds/result-types.md\n',
  'spec.template.md': '# Spec\n',
};

// A board outside the stage/phase convention, which the strip lists under
// "Boards" and an old `?path=` link shows.
const flat = {
  'tasks.yaml': [
    'version: 1',
    'columns:',
    '  - id: todo',
    '    label: Todo',
    'kinds:',
    '  - id: spec',
    '',
  ].join('\n'),
  'roadmap/specs/plan.md': '---\ncolumn: todo\n---\n\n# Spec: plan\n',
};

/** Mount the way Context Manager's tasks lifecycle derives the scope. */
function mount(files: AppFixture, manifestPath: string): AppMountResult {
  const parsed = parseTasksManifest(files[manifestPath] ?? '');
  if (!parsed.ok) return { ok: false, errors: parsed.details };
  const nodes: TreeNode[] = Object.keys(files).map((path) => ({ path, type: 'blob' }));
  const treeErrors = validateManifestAgainstTree(parsed.manifest, nodes, manifestPath);
  if (treeErrors.length > 0) return { ok: false, errors: treeErrors };

  const kinds = parsed.manifest.kinds;
  const scope = new Set<string>([manifestPath]);
  for (const board of detectBoards(nodes, manifestPath, kinds)) {
    for (const path of kindPathsOf(board, kinds)) scope.add(path);
  }
  const pool = detectPool(nodes, manifestPath, kinds);
  for (const path of kindPathsOf(pool, kinds)) scope.add(path);
  scope.add(pool.orderPath);
  return {
    ok: true,
    scope,
    warnings: parsed.warnings,
  };
}

const manifestParses = (text: string): boolean => parseTasksManifest(text).ok;
const cardParses = (text: string): boolean => parseFrontmatter(text).parseError === undefined;

const card = 'stage1/phase2/specs/move-the-core.md';
const exists = (path: string): boolean => path in configured;

/** The ops the round trip applies, as the core takes them. */
const ROUND_TRIPS: AppCoreRoundTrip[] = [
  {
    name: 'move a card to a column',
    fixture: 'configured',
    op: { type: 'move', path: card, column: 'done' },
    view: { type: 'board', path: 'stage1/phase2' },
  },
  {
    name: 'move a card that has no frontmatter',
    fixture: 'configured',
    op: { type: 'move', path: 'stage1/phase2/specs/no-frontmatter.md', column: 'done' },
    view: { type: 'board', path: 'stage1/phase2' },
  },
  {
    name: "move a card's file to the pool, relinking it",
    fixture: 'configured',
    op: { type: 'move-file', path: card, target: { pool: true } },
    view: { type: 'board', path: 'stage1/phase2' },
  },
  {
    name: "move a card's file to an empty phase",
    fixture: 'minimal',
    op: {
      type: 'move-file',
      path: 'stage1/phase1/specs/first.md',
      target: { boardPath: 'stage1/phase2', column: 'done' },
    },
    view: { type: 'stage', stage: 1 },
  },
  {
    name: "set a card's title",
    fixture: 'configured',
    op: { type: 'set-title', path: card, title: 'Move the core' },
    view: { type: 'board', path: 'stage1/phase2' },
  },
  {
    name: "set a card's tags",
    fixture: 'configured',
    op: { type: 'set-tags', path: card, tags: ['CODE', 'docs'] },
    view: { type: 'board', path: 'stage1/phase2' },
  },
  {
    name: 'create a card from its template',
    fixture: 'configured',
    op: {
      type: 'create-card',
      boardPath: 'stage1/phase2',
      title: 'Write the walks',
      kind: 'spec',
      now: '2026-11-09T12:00:00.000Z',
    },
    view: { type: 'board', path: 'stage1/phase2' },
  },
  {
    name: 'create a card from a stub, in the pool',
    fixture: 'configured',
    op: {
      type: 'create-card',
      boardPath: 'unassigned',
      title: 'An idea',
      kind: 'seed',
      now: '2026-11-09T12:00:00.000Z',
    },
    view: { type: 'nav' },
  },
  {
    name: 'reorder the pool, keeping its comments',
    fixture: 'configured',
    op: {
      type: 'reorder-pool',
      paths: ['unassigned/specs/later.md', 'unassigned/seeds/idea.md'],
    },
    view: { type: 'pool' },
  },
  {
    name: 'move a pool card to a phase, pruning the order file',
    fixture: 'configured',
    op: {
      type: 'move-file',
      path: 'unassigned/specs/later.md',
      target: { boardPath: 'stage1/phase2', column: 'todo' },
    },
    view: { type: 'board', path: 'stage1/phase2' },
  },
  {
    name: 'fix the references to a moved card',
    fixture: 'configured',
    op: {
      type: 'fix-references',
      path: 'unassigned/seeds/idea.md',
      referencingPaths: ['stage1/phase2/specs/follow-up.md'],
    },
    snapshot: { moves: { 'unassigned/seeds/idea.md': ['stage1/phase1/seeds/idea.md'] } },
    view: { type: 'board', path: 'stage1/phase2' },
  },
  {
    name: 'add a tag to the registry',
    fixture: 'configured',
    op: { type: 'add-tag', tag: 'infra' },
    view: { type: 'board', path: 'stage1/phase2' },
  },
  {
    name: 'add a column',
    fixture: 'configured',
    op: { type: 'edit-manifest', edit: { op: 'add-column', id: 'review', label: 'Review' } },
    view: { type: 'board', path: 'stage1/phase2' },
  },
  {
    name: 'relabel a kind, keeping its comment',
    fixture: 'configured',
    op: { type: 'edit-manifest', edit: { op: 'update-kind', id: 'seed', label: 'Seed' } },
    view: { type: 'nav' },
  },
  {
    name: 'set the done column',
    fixture: 'surfaces-shaped',
    op: { type: 'edit-manifest', edit: { op: 'set-done-column', id: 'todo' } },
    view: { type: 'board', path: 'stage2/phase3' },
  },
  {
    name: 'create the next phase',
    fixture: 'surfaces-shaped',
    op: { type: 'create-stage-phase', kind: 'phase', stage: 2 },
    view: { type: 'nav' },
  },
  {
    name: 'point current at a phase',
    fixture: 'surfaces-shaped',
    op: { type: 'set-current', stage: 2, phase: 1 },
    view: { type: 'nav' },
  },
  {
    name: 'close a phase, bringing a card along',
    fixture: 'surfaces-shaped',
    op: { type: 'close', kind: 'phase', paths: ['stage2/phase3/specs/tasks-core.md'] },
    view: { type: 'stage', stage: 2 },
  },
];

/** An op as the board raises it: a new card's time is the host's to add. */
function asRaised(op: AppCoreRoundTrip['op']): AppCoreRoundTrip['op'] {
  const { now: _now, ...raised } = op;
  return op.type === 'create-card' ? raised : op;
}

/** A landing's redirect: the base, then a stage's page. */
const stageRedirect = (stage: number) => ({
  redirect: `/stage/${stage}`,
});

/** A phase redirect: the base, then the stage filtered to that phase. */
const phaseRedirect = (stage: number, phaseNumber: number) => ({
  redirect: `/stage/${stage}?phase=${phaseNumber}`,
});

/** One card on a board's state, or on any row of a stage's. */
function cardOn(state: object, path: string): object | undefined {
  const cards =
    'phases' in state
      ? (state as SharedTaskStageState).phases.flatMap((row) => row.cards)
      : (state as SharedTaskBoardState).cards;
  return cards.find((each) => each.path === path);
}

describeAppCore('tasks', {
  manifest: 'tasks.yaml',
  lifecycle: tasksLifecycle,
  fixtures: { minimal, configured, 'surfaces-shaped': surfacesShaped, flat },
  mount,
  module: {
    module: tasksModule,
    ops: ROUND_TRIPS.map(({ name, fixture, op, snapshot }) => ({
      name,
      fixture,
      op: asRaised(op),
      ...(snapshot ? { snapshot } : {}),
    })),
    overLong: { type: 'set-title', path: card, title: 'x'.repeat(201) },
    pages: [
      { name: 'the pointer’s stage', fixture: 'configured', path: '', answers: stageRedirect(1) },
      { name: 'the highest stage', fixture: 'minimal', path: '', answers: stageRedirect(1) },
      {
        name: 'the pointer, shaped',
        fixture: 'surfaces-shaped',
        path: '',
        answers: stageRedirect(2),
      },
      {
        name: 'an old link to a phase',
        fixture: 'configured',
        path: '',
        query: { path: 'stage1/phase2' },
        answers: phaseRedirect(1, 2),
      },
      {
        name: 'an old link to a board outside the convention',
        fixture: 'flat',
        path: '',
        query: { path: 'roadmap' },
      },
      {
        name: 'a bare manifest’s first stage',
        fixture: 'flat',
        path: '',
        answers: stageRedirect(1),
      },
      { name: 'a stage', fixture: 'configured', path: '/stage/1' },
      {
        name: 'a stage filtered to a phase',
        fixture: 'configured',
        path: '/stage/1',
        query: { phase: '2' },
      },
      { name: 'a stage, shaped', fixture: 'surfaces-shaped', path: '/stage/2' },
      { name: 'the backlog', fixture: 'configured', path: '/backlog' },
      {
        name: 'a legacy phase URL',
        fixture: 'configured',
        path: '/stage/1/phase/2',
        answers: phaseRedirect(1, 2),
      },
      {
        name: 'a legacy phase URL with no folder yet',
        fixture: 'configured',
        path: '/stage/1/phase/9',
        answers: phaseRedirect(1, 9),
      },
      {
        name: 'a stage that is no number',
        fixture: 'configured',
        path: '/stage/x',
        answers: 'not-found',
      },
      { name: 'phase 0', fixture: 'configured', path: '/stage/1/phase/0', answers: 'not-found' },
      {
        name: 'a stage that is not there',
        fixture: 'configured',
        path: '/stage/9',
        answers: 'missing',
      },
      {
        name: 'a manifest gone',
        fixture: 'configured',
        path: '/stage/1/phase/2',
        snapshot: { paths: [] },
        answers: 'not-found',
      },
      {
        name: 'backlog with manifest gone',
        fixture: 'configured',
        path: '/backlog',
        snapshot: { paths: [] },
        answers: 'not-found',
      },
      { name: 'no such page', fixture: 'configured', path: '/board/x', answers: 'not-found' },
    ],
    changes: [
      {
        name: 'an edited card',
        fixture: 'configured',
        changes: [{ path: card, status: 'changed' }],
        view: { type: 'board', path: 'stage1/phase2' },
        shows: (state) => expect(cardOn(state, card)).toMatchObject({ changed: true }),
      },
      {
        name: 'a card moved in from another phase',
        fixture: 'configured',
        changes: [
          {
            path: 'stage1/phase2/specs/follow-up.md',
            status: 'moved',
            from: 'stage1/phase1/specs/follow-up.md',
          },
        ],
        view: { type: 'board', path: 'stage1/phase2' },
        shows: (state) =>
          expect(cardOn(state, 'stage1/phase2/specs/follow-up.md')).toMatchObject({
            changed: true,
            movedFrom: 'stage1/phase1/specs/follow-up.md',
          }),
      },
      {
        name: 'a new pool card, the order file, the manifest and a new folder',
        fixture: 'configured',
        changes: [
          { path: 'unassigned/seeds/idea.md', status: 'new' },
          { path: 'unassigned/order.yaml', status: 'changed' },
          { path: 'tasks.yaml', status: 'changed' },
          { path: 'stage1/phase3/.gitkeep', status: 'new' },
          { path: 'notes.md', status: 'changed' },
        ],
        view: { type: 'board', path: 'stage1/phase2' },
        shows: (state) => {
          const board = state as SharedTaskBoardState;
          expect(
            board.pool.cards.find((each) => each.path === 'unassigned/seeds/idea.md')
          ).toMatchObject({
            changed: true,
          });
          expect(board.pool.order).toEqual({ changed: true });
          expect(board.housekeeping).toEqual([
            { path: 'stage1/phase3/.gitkeep', kind: 'scaffold' },
            { path: 'tasks.yaml', kind: 'manifest' },
          ]);
        },
      },
      {
        name: 'a card moved on the stage’s rows',
        fixture: 'surfaces-shaped',
        changes: [
          {
            path: 'stage2/phase3/specs/tasks-core.md',
            status: 'moved',
            from: 'stage2/phase1/specs/tasks-core.md',
          },
        ],
        view: { type: 'stage', stage: 2 },
        shows: (state) =>
          expect(cardOn(state, 'stage2/phase3/specs/tasks-core.md')).toMatchObject({
            movedFrom: 'stage2/phase1/specs/tasks-core.md',
          }),
      },
      {
        name: 'a pool card and order file on the backlog view',
        fixture: 'configured',
        changes: [
          { path: 'unassigned/seeds/idea.md', status: 'changed' },
          { path: 'unassigned/order.yaml', status: 'changed' },
        ],
        view: { type: 'pool' },
        shows: (state) => {
          const backlog = state as SharedTaskBacklogState;
          expect(
            backlog.pool.cards.find((each) => each.path === 'unassigned/seeds/idea.md')
          ).toMatchObject({ changed: true });
          expect(backlog.pool.order).toEqual({ changed: true });
        },
      },
    ],
  },
  rewrites: [
    {
      name: 'move a card',
      fixture: 'configured',
      path: card,
      apply: (text) => rewriteFrontmatter(text, { column: 'done' }),
      reparses: cardParses,
    },
    {
      name: "set a card's tags",
      fixture: 'configured',
      path: card,
      apply: (text) => rewriteFrontmatter(text, { tags: ['code', 'docs'] }),
      reparses: cardParses,
    },
    {
      name: 'move a card that has no frontmatter',
      fixture: 'configured',
      path: 'stage1/phase2/specs/no-frontmatter.md',
      apply: (text) => rewriteFrontmatter(text, { column: 'done' }),
      reparses: cardParses,
    },
    {
      name: 'move a minimal card',
      fixture: 'minimal',
      path: 'stage1/phase1/specs/first.md',
      apply: (text) => rewriteFrontmatter(text, { column: 'done' }),
      reparses: cardParses,
    },
    {
      name: 'relink a card moved out of the pool',
      fixture: 'configured',
      path: card,
      apply: (text) =>
        rewriteRelativeLinks(text, 'stage1/phase2/specs', 'stage1/phase3/specs', exists).content,
      reparses: cardParses,
    },
    {
      name: 'move current',
      fixture: 'configured',
      path: 'tasks.yaml',
      apply: (text) => rewriteManifestCurrent(text, { stage: 1, phase: 3 }),
      reparses: manifestParses,
    },
    {
      name: 'add a column',
      fixture: 'configured',
      path: 'tasks.yaml',
      apply: (text) =>
        written(
          appendManifestListEntry(text, 'columns', { id: 'review', fields: [['label', 'Review']] })
        ),
      reparses: manifestParses,
    },
    {
      name: 'relabel a column',
      fixture: 'configured',
      path: 'tasks.yaml',
      apply: (text) => written(patchManifestEntryKey(text, 'columns', 'todo', 'label', 'To do')),
      reparses: manifestParses,
    },
    {
      name: 'remove a column',
      fixture: 'configured',
      path: 'tasks.yaml',
      apply: (text) => written(removeManifestListEntry(text, 'columns', 'in-progress')),
      reparses: manifestParses,
    },
    {
      name: 'add a tag',
      fixture: 'configured',
      path: 'tasks.yaml',
      apply: (text) => written(appendManifestTag(text, 'infra')),
      reparses: manifestParses,
    },
    {
      name: 'move current in a surfaces-shaped manifest',
      fixture: 'surfaces-shaped',
      path: 'tasks.yaml',
      apply: (text) => rewriteManifestCurrent(text, { stage: 2, phase: 4 }),
      reparses: manifestParses,
    },
    {
      name: 'add a column to a minimal manifest',
      fixture: 'minimal',
      path: 'tasks.yaml',
      apply: (text) =>
        written(
          appendManifestListEntry(text, 'columns', { id: 'doing', fields: [['label', 'Doing']] })
        ),
      reparses: manifestParses,
    },
  ],
  // The ops through the contract. Removing a column or kind is a manifest
  // rewrite the rewrites above already hold.
  core: {
    core: tasksCore,
    facts: {},
    reparses: (path, text) =>
      path.endsWith('tasks.yaml')
        ? manifestParses(text)
        : path.endsWith('order.yaml')
          ? !parseOrderFileDetailed(text).invalid
          : cardParses(text),
    ops: ROUND_TRIPS,
  },
});
