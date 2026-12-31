// A hand-built tasks folder for the harness: files that show every card state
// a board renders once the core projects them, with the few host facts no file
// shows (a card left tracked, a check-in PR, a divergence) set beside them.
// Stage 1 has a second, empty phase, stage 2 a phase, and there is a board
// outside the stages, so the strip shows each of its parts.
import { workspace } from './workspace.js';

import type { Workspace } from './workspace.js';

export const WORKSHOP_MANIFEST = 'docs/tasks/tasks.yaml';
export const WORKSHOP_BOARD = 'docs/tasks/stage1/phase1';
const POOL = 'docs/tasks/unassigned';

const manifest = (pointer: boolean): string =>
  [
    'version: 1',
    'columns:',
    '  - id: todo',
    '    label: Todo',
    '  - id: in-progress',
    '    label: In progress',
    '  - id: done',
    '    label: Done',
    'defaultColumn: todo',
    'doneColumn: done',
    'kinds:',
    '  - id: brief',
    '    template: brief.template.md',
    '  - id: spec',
    '    badge: sp',
    '    creatable: false',
    '  - id: spike',
    '    template: brief.template.md',
    '  - id: review',
    '    template: brief.template.md',
    '  - id: test',
    '    template: brief.template.md',
    '  - id: seed',
    '    badge: sd',
    '  - id: bug',
    '    badge: bg',
    '  - id: tweak',
    '    badge: tw',
    '  - id: changelog',
    '    badge: cl',
    '    creatable: false',
    '  - id: followup',
    '    badge: fu',
    '    creatable: false',
    'tags: [code, docs, auth]',
    ...(pointer ? ['current:', '  stage: 1', '  phase: 1'] : []),
    '',
  ].join('\n');

const card = (front: string[], body: string): string =>
  ['---', ...front, '---', '', body, ''].join('\n');

/** The login card's related cards: on the board, in the backlog, and one that is not there. */
const RELATED =
  'related: [stage1/phase1/briefs/onboarding.md, unassigned/specs/next_up.md, stage1/phase1/specs/gone.md]';

const files = (pointer: boolean): Record<string, string> => ({
  [WORKSHOP_MANIFEST]: manifest(pointer),
  'docs/tasks/brief.template.md': card(
    ['column: todo', 'created: <datetime>'],
    '# Brief\n\n## High-level goal'
  ),
  [`${WORKSHOP_BOARD}/briefs/onboarding.md`]: card(
    ['column: todo', 'title: Onboarding brief', 'tags: [docs]'],
    '# Onboarding'
  ),
  [`${WORKSHOP_BOARD}/specs/login_flow.md`]: card(
    ['column: todo', 'title: Implement login flow', 'tags: [code, auth]', RELATED],
    '# Login flow\n\nSee the [onboarding brief](../briefs/onboarding.md).'
  ),
  [`${WORKSHOP_BOARD}/specs/sync_drift.md`]: card(
    ['column: in-progress', 'title: Drifted under a draft'],
    '# Sync drift'
  ),
  [`${WORKSHOP_BOARD}/specs/checked_in.md`]: card(
    ['column: done', 'title: Checked in, PR open', 'pr: 42', 'completed: 2026-11-01'],
    '# Checked in'
  ),
  [`${WORKSHOP_BOARD}/specs/blocked.md`]: card(
    ['column: todo', 'blocked: waiting on review'],
    '# Blocked'
  ),
  [`${WORKSHOP_BOARD}/spikes/tracked.md`]: card(
    ['column: todo', 'title: Tracked from the repository'],
    '# Tracked'
  ),
  [`${WORKSHOP_BOARD}/specs/broken.md`]: card(['column: todo', '  bad: [indent'], '# Broken'),
  [`${WORKSHOP_BOARD}/specs/undeclared.md`]: card(['column: backlog'], '# Undeclared'),
  'docs/tasks/stage1/phase2/briefs/.gitkeep': '',
  'docs/tasks/stage1/phase2/changelogs/stage1-changelog.md': card(
    ['column: in-progress', 'title: Stage 1 changelog'],
    '# Stage 1 changelog'
  ),
  'docs/tasks/stage2/phase1/briefs/.gitkeep': '',
  'docs/tasks/research/briefs/question.md': card(['column: todo'], '# An open question'),
  [`${POOL}/seeds/idea.md`]: card(['title: A loose idea'], '# Idea'),
  [`${POOL}/specs/next_up.md`]: card(['tags: [code]'], '# Next up'),
  [`${POOL}/briefs/later.md`]: card([], '# Later'),
  [`${POOL}/order.yaml`]: '- unassigned/specs/next_up.md\n- unassigned/seeds/idea.md\n',
});

/** The workshop: every card state on stage 1 phase 1, the pointer on it. */
export function workshop(options: { pointer?: boolean } = {}): Workspace {
  return workspace(WORKSHOP_MANIFEST, files(options.pointer ?? true), {
    // Local work over the latest versions: a column moved, a body edited, a
    // pool card edited, the pool reordered.
    edited: {
      [`${WORKSHOP_BOARD}/specs/login_flow.md`]: card(
        ['column: in-progress', 'title: Implement login flow', 'tags: [code, auth]', RELATED],
        '# Login flow\n\nSee the [onboarding brief](../briefs/onboarding.md).'
      ),
      [`${WORKSHOP_BOARD}/specs/sync_drift.md`]: card(
        ['column: in-progress', 'title: Drifted under a draft'],
        '# Sync drift\n\nEdited locally, while the repository moved on.'
      ),
      [`${POOL}/specs/next_up.md`]: card(['tags: [code]'], '# Next up\n\nSketched.'),
      [`${POOL}/order.yaml`]: '- unassigned/seeds/idea.md\n- unassigned/specs/next_up.md\n',
    },
    fixed: {
      [`${WORKSHOP_BOARD}/specs/sync_drift.md`]: { diverged: 'metadata' },
      [`${WORKSHOP_BOARD}/specs/checked_in.md`]: {
        checkinPrUrl: 'https://github.com/stillpointlab/surfaces/pull/1',
        prState: 'open',
      },
      [`${WORKSHOP_BOARD}/spikes/tracked.md`]: { tracked: true },
      [`${POOL}/briefs/later.md`]: { tracked: true },
    },
  });
}

/** A folder with nothing but its manifest: the empty stage 1 phase 1 board. */
export function emptyWorkshop(): Workspace {
  return workspace(WORKSHOP_MANIFEST, { [WORKSHOP_MANIFEST]: manifest(true) });
}

/**
 * PR-aware workshop exercising CM PRs, agent PRs, split PRs, diverged card
 * conflicts, unattached board changes, and push race refusals across Light and
 * Dark schemes.
 */
export function prWorkshop(): Workspace {
  const agentPr = {
    number: 356,
    url: 'https://github.com/stillpointlab/surfaces/pull/356',
    branch: 'docs/stage9-phase1-ui-spike',
    headSha: 'e49ca2b8f10d',
    origin: 'agent' as const,
    commits: 2,
    updatedAt: '2026-12-23T18:10:00Z',
  };
  const cmPr = {
    number: 359,
    url: 'https://github.com/stillpointlab/surfaces/pull/359',
    branch: 'context-manager/tasks-stage9-excerpt-a12f',
    headSha: '91b4c024c3aa',
    origin: 'cm' as const,
    commits: 1,
    updatedAt: '2026-12-23T17:45:00Z',
  };

  const loginRemote = card(
    ['column: in-progress', 'title: Implement login flow', 'tags: [code, auth]'],
    [
      '# Login flow',
      '',
      'See the [onboarding brief](../briefs/onboarding.md).',
      '',
      '## Agent review update',
      '- Added PKCE token exchange checklist from PR #356.',
    ].join('\n')
  );

  const loginLocal = card(
    ['column: in-progress', 'title: Implement login flow', 'tags: [code, auth]'],
    [
      '# Login flow',
      '',
      'See the [onboarding brief](../briefs/onboarding.md).',
      '',
      '## Local draft note',
      '- Confirm Escape closes editor cleanly after saving.',
    ].join('\n')
  );

  return workspace(WORKSHOP_MANIFEST, files(true), {
    openPrs: [agentPr, cmPr],
    edited: {
      [`${WORKSHOP_BOARD}/briefs/onboarding.md`]: card(
        ['column: todo', 'title: Onboarding brief', 'tags: [docs]'],
        '# Onboarding\n\nAmended copy for PR #356.'
      ),
      [`${WORKSHOP_BOARD}/specs/login_flow.md`]: loginLocal,
      [`${WORKSHOP_BOARD}/specs/sync_drift.md`]: card(
        ['column: in-progress', 'title: Drifted under a draft'],
        '# Sync drift\n\nFollow-up amendment on CM PR #359.'
      ),
      [`${POOL}/specs/next_up.md`]: card(
        ['tags: [code]'],
        '# Next up\n\nUnattached backlog card ready for a new PR or to join an open PR.'
      ),
      [`${POOL}/order.yaml`]: '- unassigned/specs/idea.md\n- unassigned/specs/next_up.md\n',
    },
    fixed: {
      [`${WORKSHOP_BOARD}/briefs/onboarding.md`]: {
        openPrs: [agentPr],
      },
      [`${WORKSHOP_BOARD}/specs/login_flow.md`]: {
        openPrs: [agentPr],
        prDiverged: {
          prNumber: agentPr.number,
          branch: agentPr.branch,
          headSha: agentPr.headSha,
          remoteContent: loginRemote,
        },
      },
      [`${WORKSHOP_BOARD}/specs/sync_drift.md`]: {
        openPrs: [cmPr],
      },
      [`${WORKSHOP_BOARD}/specs/checked_in.md`]: {
        checkinPrUrl: 'https://github.com/stillpointlab/surfaces/pull/1',
        prState: 'open',
      },
      [`${WORKSHOP_BOARD}/spikes/tracked.md`]: { tracked: true },
      [`${POOL}/briefs/later.md`]: { tracked: true },
    },
  });
}
