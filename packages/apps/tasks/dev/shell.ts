// `<spl-tasks-app>` in the harness: the app as a page, over the memory host.
// This is a host's client half, as the local host or Context Manager drives the
// shell: it answers the shell's ops (a core op through the module with the
// shell's `opView`, its reply passed to `learn`; the host ops; `project` and
// `refresh` from the files in memory; `checkin` as the memory port's `commit` of
// the op's paths, answered `done`, after which the page is read again so the
// marks clear), resolves `navigate` through the module's pages under a fragment
// base, reads the page again on `reload-request`, and opens a small options
// menu for `open-options-menu`. The shell answers
// `refresh-stage` and `close-candidates` itself, so this host does not: were
// one to reach it, it would be refused as unknown. The harness's two host
// controls reach it: off, no op is claimed; "Refuse the next op" refuses the
// next op that is not a read.
import './shell.css';

import { answerOps, fail, isCoreOp, matchAppPage, ok } from '@stillpointlab/common-format/app';

import { memoryAnswer } from '../../../../tooling/harness/memory-host';
import {
  projectResolvedCard,
  referencesTo,
  resolveTasks,
  tasksCore,
  tasksModule,
  tasksPages,
} from '../src/index.js';

import { fixedPath, knowOf, read } from './workspace.js';

import type { HarnessElements } from '../../../../tooling/harness/types';
import type { TasksElementOps, TasksViews } from '../src/index.js';
import type { TasksApp } from '../src/shell/index.js';
import type { Workspace } from './workspace.js';
import type {
  AppOp,
  AppShellInput,
  AppShellOps,
  AppView,
  Result,
} from '@stillpointlab/common-format/app';

export const SHELL_TAG = 'spl-tasks-app';

/** Where the shell's pages hang: a fragment, as the local host mounts an app. */
const baseOf = (ws: Workspace): string => `#/app/${ws.manifestPath}`;

type Op = { type: string } & Record<string, unknown>;

/** One menu item, as the board and the strip ask for them. */
interface MenuItem {
  id: string;
  label: string;
  disabled?: boolean;
  title?: string;
}

/** Any view of the workspace, as a host's one read answers it: checked by the bounds, then projected. */
function projectView(ws: Workspace, input: unknown): Result<{ state: object | null }> {
  const checked = tasksModule.bounds.view(input);
  if (!checked.ok) return checked;
  const view = checked.view as AppView<TasksViews>;
  const { snapshot, facts } = read(ws);
  return ok({ state: tasksCore.project(snapshot, view, facts) as object | null });
}

interface ShellHarness {
  shell: TasksApp;
  workspace: () => Workspace;
  /** The href of the page on screen, read again on `reload-request`. */
  href: string;
}

let harness: ShellHarness | null = null;

/** The harness's two host controls, as the bare elements' host has them. */
let answering = true;
let refuseNext = false;
let simulatePushRace = false;
let shellShown = false;
let stopAnswering: (() => void) | null = null;
let startAnswering: (() => () => void) | null = null;

/** Answer the shell's ops (true) or leave them unclaimed (false). */
export function setShellAnswering(on: boolean): void {
  answering = on;
  stopAnswering?.();
  stopAnswering = on && startAnswering ? startAnswering() : null;
}

/** Refuse the shell's next op, once. A read (`project`, `refresh`) is not refused. */
export function refuseNextShellOp(): void {
  refuseNext = true;
}

/** Simulate a 409 PR_HEAD_MOVED push race refusal on the next existing-PR push. */
export function setSimulatePushRace(on: boolean): void {
  simulatePushRace = on;
}

/** Whether the shell is the one on the page, and so the one the next op comes from. */
export const shellIsShown = (): boolean => shellShown;

/** The pane each element was mounted in, so one taken off the page can go back. */
const homes = new WeakMap<HTMLElement, HTMLElement>();

/** The harness block of an element, on the page or off it. */
export function blockOf(el: HTMLElement | undefined): HTMLElement | null {
  if (!el) return null;
  if (el.parentElement) homes.set(el, el.parentElement);
  return homes.get(el)?.closest<HTMLElement>('.extra') ?? null;
}

/** Put an element on the page, or take it off: its dialogs and their ids go with it. */
function place(el: HTMLElement, on: boolean): void {
  if (el.parentElement) homes.set(el, el.parentElement);
  if (!on) el.remove();
  else if (!el.isConnected) homes.get(el)?.append(el);
}

/**
 * Show the shell's block and hide every other element's; or hide the shell's.
 * The bare board and the shell's board each make the same dialogs, with the
 * same ids, so only one of the two is on the page at a time.
 */
export function showShell(elements: HarnessElements, on: boolean): void {
  shellShown = on;
  for (const [tag, el] of Object.entries(elements.extras)) {
    const block = blockOf(el);
    if (tag === SHELL_TAG) {
      if (block) block.hidden = !on;
      place(el, on);
    } else {
      if (block && on) block.hidden = true;
      place(el, !on);
    }
  }
}

/** The shell over `ws`, at the landing page (or optional `subHref`): the host attached once. */
export function openShell(
  elements: HarnessElements,
  workspace: () => Workspace,
  subHref = ''
): void {
  const shell = elements.extras[SHELL_TAG] as TasksApp;
  if (!harness) {
    harness = { shell, workspace, href: `${baseOf(workspace())}${subHref}` };
    attach(harness);
    const pane = shell.parentElement;
    pane?.classList.add('tasks-shell-harness');
    if (pane) pane.style.height = 'auto';
  }
  harness.workspace = workspace;
  showShell(elements, true);
  void open(harness, `${baseOf(workspace())}${subHref}`);
}

function attach(h: ShellHarness): void {
  const { shell } = h;
  /** The view the op being answered was sent with: the shell's `opView`. */
  let opView: AppView<TasksViews> | undefined;
  const ws = (): Workspace => h.workspace();

  const cardAt = (path: string): Result<object> => {
    const { snapshot, facts } = read(ws());
    const resolved = resolveTasks(snapshot);
    const card = resolved?.ok ? projectResolvedCard(snapshot, resolved.tasks, path, facts) : null;
    return card ? ok({ card }) : fail('NOT_FOUND', `No card at ${path}`);
  };

  const inMemory = memoryAnswer({
    module: tasksModule,
    // The module's facts from the port's changes, with the fixture's pinned ones under them.
    workspace: () => {
      const at = ws();
      return {
        port: at.port,
        manifestPath: at.manifestPath,
        know: async (_module, loaded) => knowOf(at, loaded.snapshot),
      };
    },
    view: () => opView,
    // A host's own ops; the shell answers the two that only read a view.
    hostOps: {
      // A resolve keeps one side of a divergence; here, the facts drop it.
      resolve: (op) => {
        const path = op.path as string;
        delete ws().fixed[fixedPath(ws(), path)]?.diverged;
        return cardAt(path);
      },
      'resolve-pr-conflict': async (op) => {
        const path = op.path as string;
        const prNumber = op.prNumber as number;
        const resolution = op.resolution as 'take-pr' | 'take-mine';
        const at = ws();
        const key = fixedPath(at, path);
        const facts = at.fixed[key];
        const div = facts?.prDiverged;
        if (resolution === 'take-pr' && div?.remoteContent !== undefined) {
          await at.port.put([{ kind: 'write', path, content: div.remoteContent }]);
          at.port.commit([path]);
        } else if (resolution === 'take-mine') {
          at.port.commit([path]);
          const pr = at.openPrs?.find((candidate) => candidate.number === prNumber);
          if (pr) {
            pr.commits = (pr.commits ?? 1) + 1;
            pr.headSha = Math.random().toString(16).slice(2, 9);
          }
        }
        if (facts) delete facts.prDiverged;
        const res = cardAt(path);
        const commitSha =
          resolution === 'take-mine'
            ? at.openPrs?.find((candidate) => candidate.number === prNumber)?.headSha
            : undefined;
        return res.ok ? ok({ ...res, ...(commitSha ? { commitSha } : {}) }) : res;
      },
      'scan-references': (op) =>
        ok({ references: referencesTo(read(ws()).snapshot, op.path as string) }),
      'read-file': (op) => {
        const content = ws().port.files()[op.path as string];
        return typeof content === 'string'
          ? ok({ content })
          : fail('NOT_FOUND', `No file at ${op.path as string}`);
      },
      'read-card-file': (op) => {
        const path = op.path as string;
        const content = ws().port.files()[path];
        if (typeof content !== 'string') return fail('NOT_FOUND', `No file at ${path}`);
        const change = ws()
          .port.changes()
          .find((candidate) => candidate.path === path);
        const baseContent = change ? (change.base ?? '') : content;
        return ok({ content, baseContent });
      },
    },
  });

  const answer = async (op: AppOp<TasksElementOps & AppShellOps>): Promise<Result<object>> => {
    if (op.type === 'project') return projectView(ws(), op.view);
    // The memory host's files are their own source; in PR fixtures, simulate a quiet auto-adopt notice.
    if (op.type === 'refresh') {
      const pr = ws().openPrs?.[0];
      return pr
        ? ok({ syncNotice: `Synced 1 new commit from PR #${pr.number} (${pr.branch}).` })
        : ok();
    }
    if (refuseNext) {
      refuseNext = false;
      return fail('HARNESS_REFUSED', 'The harness refused this op');
    }
    if (op.type === 'checkin') {
      const at = ws();
      if (simulatePushRace && op.targetPr?.mode === 'existing') {
        return fail(
          'PR_HEAD_MOVED',
          `PR #${op.targetPr.prNumber} gained a new commit on GitHub after you opened this dialog (non-fast-forward refused; force-push is never used).`
        );
      }
      at.port.commit(op.paths);
      let message = `Checked in ${op.paths.length === 1 ? '1 file' : `${op.paths.length} files`} in memory.`;
      if (at.openPrs !== undefined && op.targetPr) {
        if (op.targetPr.mode === 'existing') {
          const targetPrNumber = op.targetPr.prNumber;
          const pr = at.openPrs.find((candidate) => candidate.number === targetPrNumber);
          if (pr) {
            pr.commits = (pr.commits ?? 1) + 1;
            pr.headSha = Math.random().toString(16).slice(2, 9);
            for (const p of op.paths) {
              const key = fixedPath(at, p);
              const existing = (at.fixed[key] ??= {});
              existing.openPrs = [
                pr,
                ...(existing.openPrs ?? []).filter((x) => x.number !== pr.number),
              ];
            }
            message = `Pushed commit ${pr.headSha} onto PR #${pr.number} (${pr.branch}).`;
          }
        } else {
          const nextNum = Math.max(360, ...at.openPrs.map((pr) => pr.number)) + 1;
          const newPr = {
            number: nextNum,
            url: `https://github.com/stillpointlab/surfaces/pull/${nextNum}`,
            branch: `context-manager/tasks-${Math.random().toString(16).slice(2, 8)}`,
            headSha: Math.random().toString(16).slice(2, 9),
            origin: 'cm' as const,
            commits: 1,
            updatedAt: new Date().toISOString(),
          };
          at.openPrs.unshift(newPr);
          for (const p of op.paths) {
            const key = fixedPath(at, p);
            const existing = (at.fixed[key] ??= {});
            existing.openPrs = [newPr, ...(existing.openPrs ?? [])];
          }
          message = `Opened PR #${newPr.number} (${newPr.branch}) with ${op.paths.length} file${op.paths.length === 1 ? '' : 's'}.`;
        }
      }
      // The page is read again after the reply, as a host's status event would have it.
      setTimeout(() => void open(h, h.href), 0);
      return ok({ status: 'done', message });
    }
    // The memory host reads the view before its first await, so it is this op's alone.
    opView = shell.opView(op) as AppView<TasksViews> | undefined;
    const pending = inMemory(op as Op);
    opView = undefined;
    const reply = await pending;
    if (reply.ok && isCoreOp(tasksModule, op.type)) {
      shell.learn(op, reply);
    }
    return reply;
  };
  startAnswering = () => answerOps<TasksElementOps & AppShellOps>(shell, answer);
  setShellAnswering(answering);

  shell.addEventListener('navigate', (event) => {
    const { href } = (event as CustomEvent<{ href: string }>).detail;
    if (!href.startsWith(baseOf(ws()))) return;
    event.preventDefault();
    void open(h, href);
  });
  shell.addEventListener('reload-request', () => void open(h, h.href));
  shell.addEventListener('open-options-menu', (event) => {
    const { items, anchor } = (event as CustomEvent<{ items: MenuItem[]; anchor: Element }>).detail;
    openMenu(event.target as HTMLElement, items, anchor);
  });
}

/** Resolve a page under the base through the module's pages, as a host's router does. */
async function open(h: ShellHarness, href: string): Promise<void> {
  const ws = h.workspace();
  const base = baseOf(ws);
  const [subPath = '', query = ''] = href.slice(base.length).split('?');
  const matched = matchAppPage(tasksPages, subPath);
  const project = async (view: unknown): Promise<object | null> => {
    const read = projectView(ws, view);
    return read.ok ? read.state : null;
  };
  const resolution = matched
    ? await matched.page.resolve({
        params: matched.params,
        query: Object.fromEntries(new URLSearchParams(query)),
        base,
        manifestPath: ws.manifestPath,
        project,
      })
    : { notFound: true as const };
  if ('redirect' in resolution) return open(h, resolution.redirect);
  if ('notFound' in resolution) {
    notify(h.shell, `Not found: ${href}`);
    return;
  }
  const state = resolution.view ? await project(resolution.view) : null;
  if (state === null && resolution.view && !matched!.page.emptyWhenMissing) {
    notify(h.shell, `Not found: ${href}`);
    return;
  }
  h.href = href;
  const input: AppShellInput = {
    base,
    back: { href: '#project', label: 'Back to project' },
    location: 'harness/workshop',
    view: resolution.view,
    state,
    ...(resolution.extras ? { extras: resolution.extras } : {}),
  };
  h.shell.setState(input);
}

/** A note in the harness's event log, as a host's banner would show it. */
function notify(shell: HTMLElement, message: string): void {
  shell.dispatchEvent(
    new CustomEvent('notification', { detail: { message, type: 'warning' }, bubbles: true })
  );
}

// ---- A small options menu, as a host's -----------------------------------------

let closeMenu: (() => void) | null = null;

/** The host's menu: the items under the anchor; a choice answers on the element that asked. */
function openMenu(asker: HTMLElement, items: readonly MenuItem[], anchor: Element): void {
  closeMenu?.();
  const menu = document.createElement('div');
  menu.className = 'tasks-harness-menu';
  menu.setAttribute('role', 'menu');
  for (const item of items) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('role', 'menuitem');
    button.textContent = item.label;
    button.disabled = item.disabled === true;
    if (item.title) button.title = item.title;
    button.addEventListener('click', () => {
      closeMenu?.();
      asker.dispatchEvent(new CustomEvent('options-menu-select', { detail: { itemId: item.id } }));
    });
    menu.append(button);
  }
  const rect = anchor.getBoundingClientRect();
  menu.style.left = `${Math.round(rect.left)}px`;
  menu.style.top = `${Math.round(rect.bottom + 4)}px`;
  document.body.append(menu);
  menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();

  const outside = (event: Event): void => {
    if (!menu.contains(event.target as Node)) closeMenu?.();
  };
  const escape = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') closeMenu?.();
  };
  setTimeout(() => document.addEventListener('pointerdown', outside), 0);
  document.addEventListener('keydown', escape);
  closeMenu = () => {
    menu.remove();
    document.removeEventListener('pointerdown', outside);
    document.removeEventListener('keydown', escape);
    closeMenu = null;
  };
}
