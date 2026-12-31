import { describe, expect, it } from 'vitest';

import {
  cardSlug,
  createTaskCard,
  fixTaskReferences,
  moveTaskCard,
  moveTaskCardFile,
  referencesTo,
  reorderTaskPool,
  setTaskCardTags,
  setTaskCardTitle,
  validateTaskCardPath,
  writeTaskCardFile,
} from './cardOps.js';
import { placeTasksCreate, planTasksCreate } from './create.js';

import type { TasksSnapshot } from './projection.js';

// The card ops (phase 7, tasks-rules step 2): the rules Context Manager's board
// service tests covered — guards, refusals and their codes, link rewriting,
// the pool prune, slugs and collisions — over plain snapshots.

const MANIFEST = 'docs/tasks/tasks.yaml';
const MANIFEST_TEXT = `version: 1
columns:
  - id: briefed
    label: Briefed
  - id: done
    label: Done
kinds:
  - id: brief
    template: templates/brief.md
  - id: spec
    creatable: false
  - id: spike
tags: [infra, UI]
`;
const TEMPLATE = 'docs/tasks/templates/brief.md';
const PHASE = 'docs/tasks/stage1/phase1';
const IDEA = `${PHASE}/briefs/idea.md`;
const SPEC = `${PHASE}/specs/spec.md`;
const POOLED = 'docs/tasks/unassigned/briefs/pooled.md';
const POOLED_REL = 'unassigned/briefs/pooled.md';
const ORDER = 'docs/tasks/unassigned/order.yaml';

const card = (column: string | null, body = '# Body\n'): string =>
  `---\n${column === null ? '' : `column: ${column}\n`}---\n\n${body}`;

function snapshot(
  files: Record<string, string | null> = {},
  more: Partial<TasksSnapshot> = {}
): TasksSnapshot {
  const all: Record<string, string | null> = {
    [MANIFEST]: MANIFEST_TEXT,
    [TEMPLATE]: '---\ncolumn: briefed\ncreated: <datetime>\n---\n\n# Brief\n',
    [IDEA]: card('briefed'),
    [SPEC]: card('done'),
    [POOLED]: card(null),
    [ORDER]: `- ${POOLED_REL}\n`,
    ...files,
  };
  return { manifestPath: MANIFEST, paths: Object.keys(all), files: all, ...more };
}

const refusal = (result: { ok: boolean; code?: string }) => (result.ok ? 'ok' : result.code);
const contentOf = (change: { kind: string; content?: string }): string =>
  'content' in change && change.content !== undefined ? change.content : '';

describe('moveTaskCard', () => {
  it('rewrites the column key alone', () => {
    expect(moveTaskCard(snapshot(), { path: IDEA, column: 'done' })).toEqual({
      ok: true,
      changes: [{ kind: 'write', path: IDEA, content: card('done') }],
    });
  });

  it('a null column removes the key', () => {
    const result = moveTaskCard(snapshot(), { path: IDEA, column: null });
    // The rewriter drops a block left empty.
    expect(result.ok && contentOf(result.changes[0])).toBe('\n# Body\n');
  });

  it('refuses an undeclared column, a pool card, and a path that is no card', () => {
    expect(refusal(moveTaskCard(snapshot(), { path: IDEA, column: 'nope' }))).toBe(
      'TASKS_UNKNOWN_COLUMN'
    );
    expect(refusal(moveTaskCard(snapshot(), { path: POOLED, column: 'done' }))).toBe(
      'TASKS_CARD_IN_POOL'
    );
    expect(refusal(moveTaskCard(snapshot(), { path: `${PHASE}/x.md`, column: 'done' }))).toBe(
      'TASKS_CARD_NOT_FOUND'
    );
  });

  it('a moved-away path is no card', () => {
    const moved = `${PHASE}/briefs/moved.md`;
    const s = snapshot({ [moved]: card('briefed') }, { moves: { [moved]: [IDEA] } });
    expect(refusal(moveTaskCard(s, { path: IDEA, column: 'done' }))).toBe('TASKS_CARD_NOT_FOUND');
  });

  it('refuses a card it could not read', () => {
    expect(refusal(moveTaskCard(snapshot({ [IDEA]: null }), { path: IDEA, column: 'done' }))).toBe(
      'TASKS_CARD_CONTENT_UNAVAILABLE'
    );
  });

  it('repairs a broken block by appending the key', () => {
    const broken = '---\ncolumn: [oops\n---\nbody\n';
    expect(moveTaskCard(snapshot({ [IDEA]: broken }), { path: IDEA, column: 'done' }).ok).toBe(
      true
    );
  });

  it('refuses for a missing manifest', () => {
    expect(
      refusal(
        moveTaskCard({ manifestPath: MANIFEST, paths: [], files: {} }, { path: IDEA, column: null })
      )
    ).toBe('TASKS_MANIFEST_NOT_FOUND');
  });
});

describe('moveTaskCardFile', () => {
  it('moves a board card to the pool: the column key goes, the path changes', () => {
    expect(moveTaskCardFile(snapshot(), { path: IDEA, target: { pool: true } })).toEqual({
      ok: true,
      changes: [
        {
          kind: 'move',
          from: IDEA,
          path: 'docs/tasks/unassigned/briefs/idea.md',
          content: '\n# Body\n',
        },
      ],
      path: 'docs/tasks/unassigned/briefs/idea.md',
      location: 'pool',
    });
  });

  it('moves a pool card to a board column, pruning it from the order file', () => {
    const result = moveTaskCardFile(snapshot(), {
      path: POOLED,
      target: { boardPath: PHASE, column: 'done' },
    });
    expect(result).toMatchObject({
      ok: true,
      path: `${PHASE}/briefs/pooled.md`,
      location: 'board',
    });
    expect(result.ok && result.changes).toEqual([
      { kind: 'move', from: POOLED, path: `${PHASE}/briefs/pooled.md`, content: card('done') },
      { kind: 'write', path: ORDER, content: expect.stringContaining('[]') },
    ]);
  });

  it('may target a phase with no folders yet', () => {
    const result = moveTaskCardFile(snapshot(), {
      path: IDEA,
      target: { boardPath: 'docs/tasks/stage1/phase9', column: 'done' },
    });
    expect(result.ok && result.path).toBe('docs/tasks/stage1/phase9/briefs/idea.md');
  });

  it('re-roots the moved file’s relative links, leaving co-moving ones alone', () => {
    const s = snapshot({ [IDEA]: card('briefed', 'See [spec](../specs/spec.md).\n') });
    const result = moveTaskCardFile(s, { path: IDEA, target: { pool: true } });
    expect(result.ok && contentOf(result.changes[0])).toContain(
      '[spec](../../stage1/phase1/specs/spec.md)'
    );
    const together = moveTaskCardFile(s, {
      path: IDEA,
      target: { pool: true },
      coMoving: { [SPEC]: 'docs/tasks/unassigned/specs/spec.md' },
    });
    expect(together.ok && contentOf(together.changes[0])).toContain('[spec](../specs/spec.md)');
  });

  it('refuses no-ops, unknown boards and columns, and an occupied destination', () => {
    const s = snapshot({ 'docs/tasks/unassigned/briefs/idea.md': card(null) });
    expect(refusal(moveTaskCardFile(s, { path: POOLED, target: { pool: true } }))).toBe(
      'TASKS_MOVE_NOOP'
    );
    expect(
      refusal(moveTaskCardFile(s, { path: IDEA, target: { boardPath: PHASE, column: 'done' } }))
    ).toBe('TASKS_MOVE_NOOP');
    expect(
      refusal(
        moveTaskCardFile(s, { path: IDEA, target: { boardPath: 'docs/elsewhere', column: 'done' } })
      )
    ).toBe('TASKS_BOARD_NOT_FOUND');
    expect(
      refusal(moveTaskCardFile(s, { path: POOLED, target: { boardPath: PHASE, column: 'nope' } }))
    ).toBe('TASKS_UNKNOWN_COLUMN');
    expect(refusal(moveTaskCardFile(s, { path: IDEA, target: { pool: true } }))).toBe(
      'TASKS_MOVE_TARGET_EXISTS'
    );
  });

  it('a destination only `taken` holds is occupied; one a pending move left is free', () => {
    const dest = 'docs/tasks/unassigned/briefs/idea.md';
    expect(
      refusal(
        moveTaskCardFile(snapshot({}, { taken: [dest] }), { path: IDEA, target: { pool: true } })
      )
    ).toBe('TASKS_MOVE_TARGET_EXISTS');
    // The pooled card moved away from `dest` earlier; its old path is free.
    const s = snapshot({ [dest]: card(null) }, { moves: { [POOLED]: [dest] } });
    expect(moveTaskCardFile(s, { path: IDEA, target: { pool: true } }).ok).toBe(true);
  });

  it('refuses moving a created card whose first check-in is in flight', () => {
    const s = snapshot({}, { created: [IDEA], inFlight: [IDEA] });
    expect(refusal(moveTaskCardFile(s, { path: IDEA, target: { pool: true } }))).toBe(
      'TASKS_CHECKIN_IN_FLIGHT'
    );
    // A card with an upstream file may move with its check-in in flight.
    expect(
      moveTaskCardFile(snapshot({}, { inFlight: [IDEA] }), { path: IDEA, target: { pool: true } })
        .ok
    ).toBe(true);
  });

  it('undoing a move is refused while its check-in is in flight, before any change', () => {
    const moved = 'docs/tasks/unassigned/briefs/idea.md';
    const files = { [moved]: card(null) };
    const back = { boardPath: PHASE, column: 'briefed' };
    const pending = snapshot(files, { moves: { [moved]: [IDEA] } });
    expect(moveTaskCardFile(pending, { path: moved, target: back }).ok).toBe(true);
    const inFlight = snapshot(files, { moves: { [moved]: [IDEA] }, inFlight: [moved] });
    expect(refusal(moveTaskCardFile(inFlight, { path: moved, target: back }))).toBe(
      'TASKS_CHECKIN_IN_FLIGHT'
    );
  });
});

describe('reorderTaskPool', () => {
  const second = 'docs/tasks/unassigned/spikes/second.md';

  it('writes the full order, or creates the order file when there is none', () => {
    const s = snapshot({ [second]: card(null) });
    const result = reorderTaskPool(s, { paths: [second, POOLED] });
    expect(result.ok && result.changes[0]).toMatchObject({ kind: 'write', path: ORDER });
    expect(result.ok && contentOf(result.changes[0])).toMatch(/- .*second\.md\n- .*pooled\.md\n$/);

    const none = snapshot({ [ORDER]: null }, {});
    const created = reorderTaskPool(
      { ...none, paths: none.paths.filter((path) => path !== ORDER) },
      { paths: [POOLED] }
    );
    expect(created.ok && created.changes[0].kind).toBe('create');
  });

  it('refuses a path that is no pool card, a moved-away one, and duplicates', () => {
    expect(refusal(reorderTaskPool(snapshot(), { paths: [IDEA] }))).toBe('TASKS_POOL_UNKNOWN_PATH');
    const moved = snapshot({ [second]: card(null) }, { moves: { [second]: [POOLED] } });
    expect(refusal(reorderTaskPool(moved, { paths: [POOLED] }))).toBe('TASKS_POOL_UNKNOWN_PATH');
    expect(refusal(reorderTaskPool(snapshot(), { paths: [POOLED, POOLED] }))).toBe(
      'TASKS_POOL_DUPLICATE_PATH'
    );
  });
});

describe('setTaskCardTitle and setTaskCardTags', () => {
  it('sets and removes the title', () => {
    const set = setTaskCardTitle(snapshot(), { path: IDEA, title: 'An idea' });
    expect(set.ok && contentOf(set.changes[0])).toBe(
      '---\ncolumn: briefed\ntitle: "An idea"\n---\n\n# Body\n'
    );
    const titled = snapshot({ [IDEA]: '---\ntitle: Old\n---\n' });
    const removed = setTaskCardTitle(titled, { path: IDEA, title: null });
    expect(removed.ok && contentOf(removed.changes[0])).toBe('');
  });

  it('writes tags as the registry declares them, once each', () => {
    const result = setTaskCardTags(snapshot(), { path: IDEA, tags: ['ui', ' Infra ', 'UI', ''] });
    expect(result.ok && contentOf(result.changes[0])).toContain('tags: [UI, infra]');
  });

  it('refuses a tag the registry does not declare, before looking at the card', () => {
    expect(refusal(setTaskCardTags(snapshot(), { path: 'nowhere.md', tags: ['nope'] }))).toBe(
      'TASKS_UNKNOWN_TAG'
    );
  });
});

describe('createTaskCard', () => {
  const now = '2026-11-09T12:00:00.000Z';

  it('creates from the kind’s template, the title and creation time seeded', () => {
    const result = createTaskCard(snapshot(), {
      boardPath: PHASE,
      title: 'Write the Walks!',
      kind: 'brief',
      now,
    });
    expect(result).toMatchObject({ ok: true, path: `${PHASE}/briefs/write-the-walks.md` });
    expect(result.ok && result.changes[0]).toMatchObject({ kind: 'create' });
    const content = result.ok ? contentOf(result.changes[0]) : '';
    expect(content).toContain('title: "Write the Walks!"');
    expect(content).toContain(`created: "${now}"`);
    expect(content).toContain('column: briefed');
  });

  it('a stub-created board card gains the default column; a pool card loses its column', () => {
    const stub = createTaskCard(snapshot(), {
      boardPath: PHASE,
      title: 'Probe',
      kind: 'spike',
      now,
    });
    expect(stub.ok && contentOf(stub.changes[0])).toContain('column: briefed');
    const pooled = createTaskCard(snapshot(), {
      boardPath: 'docs/tasks/unassigned',
      title: 'Later',
      kind: 'brief',
      now,
    });
    expect(pooled.ok && contentOf(pooled.changes[0])).not.toContain('column:');
  });

  it('refuses a kind not created from the board, a path that is no board, and an empty slug', () => {
    expect(
      refusal(createTaskCard(snapshot(), { boardPath: PHASE, title: 'x', kind: 'spec', now }))
    ).toBe('TASKS_KIND_NOT_CREATABLE');
    expect(
      refusal(createTaskCard(snapshot(), { boardPath: PHASE, title: 'x', kind: 'nope', now }))
    ).toBe('TASKS_KIND_NOT_CREATABLE');
    expect(
      refusal(createTaskCard(snapshot(), { boardPath: 'docs/x', title: 'x', kind: 'brief', now }))
    ).toBe('TASKS_BOARD_NOT_FOUND');
    expect(
      refusal(createTaskCard(snapshot(), { boardPath: PHASE, title: '!!', kind: 'brief', now }))
    ).toBe('TASKS_BRIEF_NAME_INVALID');
  });

  it('refuses a name already taken, in the paths or beyond them', () => {
    expect(
      refusal(createTaskCard(snapshot(), { boardPath: PHASE, title: 'Idea', kind: 'brief', now }))
    ).toBe('TASKS_BRIEF_EXISTS');
    expect(
      refusal(
        createTaskCard(snapshot({}, { taken: [`${PHASE}/briefs/other.md`] }), {
          boardPath: PHASE,
          title: 'Other',
          kind: 'brief',
          now,
        })
      )
    ).toBe('TASKS_BRIEF_EXISTS');
  });

  it('refuses the path a card moved away from while its file is still there', () => {
    const moved = `${PHASE}/specs/idea.md`;
    const moves = { [moved]: [IDEA] };
    const op = { boardPath: PHASE, title: 'Idea', kind: 'brief', now };
    const pending = createTaskCard(snapshot({ [moved]: card('briefed') }, { moves }), op);
    expect(refusal(pending)).toBe('TASKS_BRIEF_EXISTS');
    expect(!pending.ok && pending.message).toContain('check in the move first');

    // Once the old file is gone the name is free, whether or not the move is still listed.
    const settled = snapshot({ [moved]: card('briefed') }, { moves });
    const free = { ...settled, paths: settled.paths.filter((path) => path !== IDEA) };
    expect(createTaskCard(free, op)).toMatchObject({ ok: true, path: IDEA });
  });

  it('writes a body under the frontmatter, and names the card from it when it has no title', () => {
    const at = { boardPath: PHASE, kind: 'spike', now };
    const titled = createTaskCard(snapshot(), { ...at, title: 'Probe', body: 'Try *it*.' });
    expect(titled).toMatchObject({ ok: true, path: `${PHASE}/spikes/probe.md` });
    expect(titled.ok && contentOf(titled.changes[0])).toBe(
      `---\ntitle: Probe\ncreated: "${now}"\ncolumn: briefed\n---\n\nTry *it*.\n`
    );

    const untitled = createTaskCard(snapshot(), {
      ...at,
      title: ' ',
      body: '\n\n## The `a` bug\n\nText',
    });
    expect(untitled).toMatchObject({ ok: true, path: `${PHASE}/spikes/the-a-bug.md` });
    expect(untitled.ok && contentOf(untitled.changes[0])).toContain('title: "The a bug"\n');
  });

  it('keeps a body’s own frontmatter, its title included', () => {
    const body = '\n---\ntitle: Its own\ntags: [infra]\ncolumn: done\n---\n\nText\n';
    const at = { boardPath: 'docs/tasks/unassigned', kind: 'spike', now };
    const result = createTaskCard(snapshot(), { ...at, body });
    expect(result).toMatchObject({ ok: true, path: 'docs/tasks/unassigned/spikes/its-own.md' });
    const content = result.ok ? contentOf(result.changes[0]) : '';
    expect(content).toContain('tags: [infra]');
    expect(content).not.toContain('column:');
    expect(content.match(/^---$/gm)).toHaveLength(2);
  });

  it('a body stands in for the kind’s template, which is not read', () => {
    const op = { boardPath: PHASE, kind: 'brief', title: 'Mine', body: 'My own words', now };
    const result = createTaskCard(snapshot({ [TEMPLATE]: null }), op);
    const content = result.ok ? contentOf(result.changes[0]) : '';
    expect(content).toContain('My own words');
    expect(content).not.toContain('# Brief');
    expect(content).toContain('column: briefed');
  });

  it('refuses a card with neither a title nor a body with words', () => {
    const at = { boardPath: PHASE, kind: 'spike', now };
    expect(refusal(createTaskCard(snapshot(), at))).toBe('TASKS_BRIEF_NAME_INVALID');
    expect(refusal(createTaskCard(snapshot(), { ...at, body: '---\n\n***\n' }))).toBe(
      'TASKS_BRIEF_NAME_INVALID'
    );
  });

  it('refuses when the template could not be read', () => {
    expect(
      refusal(
        createTaskCard(snapshot({ [TEMPLATE]: null }), {
          boardPath: PHASE,
          title: 'x',
          kind: 'brief',
          now,
        })
      )
    ).toBe('TASKS_TEMPLATE_UNAVAILABLE');
  });

  it('slugs titles to words joined by dashes', () => {
    expect(cardSlug('  Move the core: step 2 ')).toBe('move-the-core-step-2');
  });
});

describe('references to a moved card', () => {
  const moved = 'docs/tasks/unassigned/briefs/idea.md';
  const hop = 'docs/tasks/stage1/phase2/briefs/idea.md';
  const toAnchor = `${PHASE}/specs/a.md`;
  const toHop = `${PHASE}/specs/b.md`;
  const s = snapshot(
    {
      [moved]: card(null),
      [toAnchor]: card('done', 'See [idea](../briefs/idea.md).\n'),
      [toHop]: card('done', 'See [idea](../../phase2/briefs/idea.md).\n'),
      'docs/tasks/notes.txt': 'not markdown ../stage1/phase1/briefs/idea.md\n',
    },
    { moves: { [moved]: [IDEA, hop] } }
  );

  it('finds the files linking to its anchor or a hop', () => {
    expect(referencesTo(s, moved)).toEqual([toAnchor, toHop]);
    expect(referencesTo(s, SPEC)).toEqual([]);
  });

  it('points their links at its new path', () => {
    const result = fixTaskReferences(s, { path: moved, referencingPaths: [toAnchor, toHop] });
    expect(result).toMatchObject({ ok: true, fixed: 2 });
    expect(result.ok && result.changes.map((change) => contentOf(change))).toEqual([
      card('done', 'See [idea](../../../unassigned/briefs/idea.md).\n'),
      card('done', 'See [idea](../../../unassigned/briefs/idea.md).\n'),
    ]);
  });

  it('finds and fixes links to the path a move back left, with no pending move', () => {
    const back = { ...s, moves: {} };
    const hop = 'docs/tasks/stage1/phase2/briefs/idea.md';
    expect(referencesTo(back, moved)).toEqual([]);
    expect(referencesTo(back, moved, hop)).toEqual([toHop]);
    const op = { path: moved, from: hop, referencingPaths: [toHop] };
    const result = fixTaskReferences(back, op);
    expect(result).toMatchObject({ ok: true, fixed: 1 });
    expect(result.ok && contentOf(result.changes[0]!)).toContain(
      '(../../../unassigned/briefs/idea.md)'
    );
    // A file made at the path since is what the links mean now.
    const taken = { ...back, paths: [...back.paths, hop] };
    expect(referencesTo(taken, moved, hop)).toEqual([]);
    expect(refusal(fixTaskReferences(taken, op))).toBe('TASKS_NO_PENDING_MOVE');
  });

  it('refuses a card with no pending move', () => {
    expect(refusal(fixTaskReferences(s, { path: SPEC, referencingPaths: [toAnchor] }))).toBe(
      'TASKS_NO_PENDING_MOVE'
    );
  });
});

describe('creating tasks', () => {
  const input = {
    folder: 'docs/tasks',
    columns: [{ id: 'todo', label: 'Todo' }],
    kinds: [{ id: 'spec' }],
  };

  it('plans the manifest, refusing the root without consent', () => {
    const plan = planTasksCreate(input);
    expect(plan).toMatchObject({ ok: true, manifestPath: MANIFEST });
    expect(plan.ok && plan.files[0]).toMatchObject({ kind: 'create', path: MANIFEST });
    expect(refusal(planTasksCreate({ ...input, folder: '' }))).toBe('ROOT_CONFIRM_REQUIRED');
    expect(planTasksCreate({ ...input, folder: '', confirmRoot: true })).toMatchObject({
      ok: true,
      manifestPath: 'tasks.yaml',
    });
  });

  it('refuses a seed the app would not accept', () => {
    expect(refusal(planTasksCreate({ ...input, columns: [] }))).toBe('TASKS_COLUMNS_REQUIRED');
  });

  it('places the plan, refusing a file in the way and reusing an earlier attempt’s', () => {
    const plan = planTasksCreate(input);
    if (!plan.ok) throw new Error('no plan');
    expect(refusal(placeTasksCreate(plan, { taken: ['docs'] }))).toBe('TASKS_PATH_EXISTS');
    expect(refusal(placeTasksCreate(plan, { taken: [MANIFEST] }))).toBe('TASKS_PATH_EXISTS');
    expect(placeTasksCreate(plan, { taken: [MANIFEST], reusable: [MANIFEST] })).toEqual({
      ok: true,
      files: [],
    });
  });
});

describe('writeTaskCardFile and card path validation', () => {
  it('writes an existing board card, pool card, .markdown card, and malformed frontmatter', () => {
    const markdownCard = `${PHASE}/specs/long_ext.markdown`;
    const s = snapshot({ [markdownCard]: card('briefed') });

    const boardWrite = writeTaskCardFile(s, {
      path: IDEA,
      content: '---\ncolumn: done\ntitle: Revised\n---\n\n# Revised\n',
    });
    expect(boardWrite).toEqual({
      ok: true,
      changes: [
        {
          kind: 'write',
          path: IDEA,
          content: '---\ncolumn: done\ntitle: Revised\n---\n\n# Revised\n',
        },
      ],
    });

    const poolWrite = writeTaskCardFile(s, {
      path: POOLED,
      content: '---\ntitle: Pooled edit\n---\n\nBody.\n',
    });
    expect(poolWrite).toEqual({
      ok: true,
      changes: [
        { kind: 'write', path: POOLED, content: '---\ntitle: Pooled edit\n---\n\nBody.\n' },
      ],
    });

    expect(writeTaskCardFile(s, { path: markdownCard, content: '# Markdown ext\n' }).ok).toBe(true);
    expect(
      writeTaskCardFile(s, { path: IDEA, content: '---\ncolumn: [broken\n---\nStill editable.\n' })
        .ok
    ).toBe(true);
  });

  it('rejects structural files, templates, non-markdown, outside docs root, and non-kind folders with TASKS_INVALID_CARD_PATH', () => {
    const templateInKindDir = `${PHASE}/specs/spec.template.md`;
    const s = snapshot({
      [templateInKindDir]: '# Template\n',
      'README.md': '# Repo\n',
      'docs/tasks/README.md': '# Docs\n',
      [`${PHASE}/notes.md`]: '# Loose note\n',
      [`${PHASE}/specs/file.txt`]: 'text',
      [`${PHASE}/unknown/card.md`]: '# Unknown kind\n',
      'docs/tasks/unassigned/notes.md': '# Loose pool note\n',
    });

    const invalidPaths = [
      MANIFEST,
      ORDER,
      TEMPLATE,
      templateInKindDir,
      'README.md',
      'docs/other/stage1/phase1/specs/spec.md',
      'docs/tasks/../README.md',
      'docs/tasks/stage1/phase1/specs/../notes.md',
      '/docs/tasks/stage1/phase1/specs/spec.md',
      'docs/tasks/README.md',
      `${PHASE}/notes.md`,
      `${PHASE}/specs/file.txt`,
      `${PHASE}/unknown/card.md`,
      'docs/tasks/unassigned/notes.md',
      'docs/tasks/unassigned/other/card.md',
    ];

    for (const path of invalidPaths) {
      expect(refusal(writeTaskCardFile(s, { path, content: '# No\n' })), path).toBe(
        'TASKS_INVALID_CARD_PATH'
      );
      expect(validateTaskCardPath(s, path), path).toMatchObject({
        ok: false,
        code: 'TASKS_INVALID_CARD_PATH',
      });
    }
  });

  it('rejects missing cards inside valid kind folders with TASKS_CARD_NOT_FOUND', () => {
    const s = snapshot();
    for (const missing of [
      `${PHASE}/specs/missing.md`,
      'docs/tasks/unassigned/briefs/missing.md',
      'docs/tasks/stage9/phase2/specs/missing.md',
    ]) {
      expect(validateTaskCardPath(s, missing), missing).toBeNull();
      expect(
        refusal(writeTaskCardFile(s, { path: missing, content: '# Missing\n' })),
        missing
      ).toBe('TASKS_CARD_NOT_FOUND');
    }
  });

  it('rejects a moved-away card path with TASKS_CARD_NOT_FOUND', () => {
    const moved = `${PHASE}/briefs/moved.md`;
    const s = snapshot({ [moved]: card('briefed') }, { moves: { [moved]: [IDEA] } });
    expect(refusal(writeTaskCardFile(s, { path: IDEA, content: '# Old\n' }))).toBe(
      'TASKS_CARD_NOT_FOUND'
    );
  });
});
