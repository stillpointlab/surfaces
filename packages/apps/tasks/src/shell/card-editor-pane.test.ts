// @vitest-environment jsdom
/// <reference lib="dom" />
import { expectNoHostileMarkup, HOSTILE_PAYLOAD } from '@stillpointlab/common-format/testing';
import { afterEach, describe, expect, it } from 'vitest';

import {
  EDITOR_CLOSE_REQUEST_EVENT,
  EDITOR_CONFLICT_RESOLVE_EVENT,
  EDITOR_DIRTY_CHANGE_EVENT,
  EDITOR_EXPAND_TOGGLE_EVENT,
  EDITOR_PUSH_REQUEST_EVENT,
  EDITOR_SAVE_REQUEST_EVENT,
} from './card-editor-pane.js';

import type {
  CardEditorConflictResolveDetail,
  CardEditorPane,
  CardEditorPushDetail,
  CardEditorSaveDetail,
} from './card-editor-pane.js';
import type { CodeDiff } from '@stillpointlab/code-format/diff';
import type { ProseMirrorEditor } from '@stillpointlab/md-format/editor';

function mountPane(): CardEditorPane {
  const pane = document.createElement('spl-card-editor-pane');
  document.body.append(pane);
  return pane;
}

afterEach(() => {
  document.body.innerHTML = '';
  delete (globalThis as { __hostile?: unknown }).__hostile;
});

describe('<spl-card-editor-pane>', () => {
  it('renders clean header chrome for in-place vs split mode with <spl-icon decorative> and no Unlocked banner', () => {
    const pane = mountPane();
    pane.setChrome({ layout: 'in-place', backLabel: 'Stage 9', canExpand: false, expanded: false });
    pane.setDocument({
      path: 'docs/tasks/stage9/phase3/specs/editor.md',
      content: '---\ncolumn: in-progress\n---\n\n# Editor spec\n',
      baseContent: '---\ncolumn: in-progress\n---\n\n# Editor spec\n',
      meta: { title: 'Editor spec', kindBadge: 'sp', kindLabel: 'Spec' },
    });

    expect(pane.textContent).not.toMatch(/unlocked/i);
    const backBtn = pane.querySelector<HTMLButtonElement>('.card-editor-back')!;
    expect(backBtn.textContent?.trim()).toBe('Back to Stage 9');
    expect(backBtn.querySelector('spl-icon[icon-name="back-arrow"][decorative]')).not.toBeNull();
    expect(pane.querySelector('.card-editor-kind')?.textContent).toBe('sp');
    expect(pane.querySelector('.card-editor-title')?.textContent).toBe('Editor spec');
    expect(pane.querySelector('.card-editor-path')?.textContent).toBe(
      'docs/tasks/stage9/phase3/specs/editor.md'
    );
    expect(pane.querySelector('.card-editor-unsaved')).toBeNull();
    expect(pane.querySelector<HTMLButtonElement>('[data-action="tab-changes"]')?.disabled).toBe(
      true
    );
    expect(pane.querySelector<HTMLButtonElement>('[data-action="save"]')?.disabled).toBe(true);
    expect(pane.querySelector('[data-action="toggle-expand"]')).toBeNull();

    // Switch to split mode on a wide viewport: shows Close + expand icon toggle.
    pane.setChrome({ layout: 'split', backLabel: 'Stage 9', canExpand: true, expanded: false });
    expect(pane.querySelector('.card-editor-back')).toBeNull();
    const closeBtn = pane.querySelector<HTMLButtonElement>('.card-editor-close')!;
    expect(closeBtn.textContent?.trim()).toBe('Close');
    expect(closeBtn.querySelector('spl-icon[icon-name="close"][decorative]')).not.toBeNull();
    const expandBtn = pane.querySelector<HTMLButtonElement>('[data-action="toggle-expand"]')!;
    expect(expandBtn.querySelector('spl-icon[icon-name="expand"][decorative]')).not.toBeNull();

    pane.setChrome({ layout: 'in-place', backLabel: 'Backlog', canExpand: true, expanded: true });
    expect(pane.querySelector('.card-editor-back')?.textContent?.trim()).toBe('Back to Backlog');
    expect(
      pane.querySelector('[data-action="toggle-expand"] spl-icon[icon-name="collapse"][decorative]')
    ).not.toBeNull();
  });

  it('tracks dirty state from <md-editor> content-change, toggles ● Unsaved, and dispatches save', () => {
    const pane = mountPane();
    const dirtyEvents: boolean[] = [];
    const saveEvents: CardEditorSaveDetail[] = [];
    pane.addEventListener(EDITOR_DIRTY_CHANGE_EVENT, (e) => {
      dirtyEvents.push((e as CustomEvent<{ dirty: boolean }>).detail.dirty);
    });
    pane.addEventListener(EDITOR_SAVE_REQUEST_EVENT, (e) => {
      saveEvents.push((e as CustomEvent<CardEditorSaveDetail>).detail);
    });

    const original = '---\ncolumn: todo\n---\n\n# Original\n';
    const edited = '---\ncolumn: todo\n---\n\n# Updated\n';
    pane.setDocument({
      path: 'docs/tasks/stage9/phase3/specs/editor.md',
      content: original,
      baseContent: original,
      meta: { title: 'Original' },
    });

    const mdEditor = pane.querySelector<ProseMirrorEditor>('md-editor')!;
    expect(mdEditor).not.toBeNull();
    expect(pane.isDirty).toBe(false);

    mdEditor.dispatchEvent(new CustomEvent('content-change', { detail: { content: edited } }));
    expect(pane.isDirty).toBe(true);
    expect(dirtyEvents).toEqual([true]);
    expect(pane.querySelector('.card-editor-unsaved')?.textContent).toContain('Unsaved');
    expect(pane.querySelector<HTMLButtonElement>('[data-action="save"]')?.disabled).toBe(false);
    expect(pane.querySelector<HTMLButtonElement>('[data-action="tab-changes"]')?.disabled).toBe(
      false
    );

    pane.querySelector<HTMLButtonElement>('[data-action="save"]')!.click();
    expect(saveEvents).toEqual([
      { path: 'docs/tasks/stage9/phase3/specs/editor.md', content: edited },
    ]);

    // Marking saved clears dirty badge and disables Save, while Changes stays enabled vs baseContent.
    pane.markSaved(edited, { title: 'Updated' });
    expect(pane.isDirty).toBe(false);
    expect(dirtyEvents).toEqual([true, false]);
    expect(pane.querySelector('.card-editor-unsaved')).toBeNull();
    expect(pane.querySelector('.card-editor-title')?.textContent).toBe('Updated');
    expect(pane.querySelector<HTMLButtonElement>('[data-action="save"]')?.disabled).toBe(true);
    expect(pane.querySelector<HTMLButtonElement>('[data-action="tab-changes"]')?.disabled).toBe(
      false
    );
  });

  it('mounts <code-diff language="markdown"> on Changes tab comparing baseContent vs currentContent', () => {
    const pane = mountPane();
    const base = '---\ncolumn: todo\n---\n\n# Base\n';
    const current = '---\ncolumn: in-progress\n---\n\n# Current\n';
    pane.setDocument({
      path: 'docs/tasks/stage9/phase3/specs/diff.md',
      content: current,
      baseContent: base,
      meta: { title: 'Diff card' },
    });

    const changesBtn = pane.querySelector<HTMLButtonElement>('[data-action="tab-changes"]')!;
    expect(changesBtn.disabled).toBe(false);
    expect(pane.querySelector('code-diff')).toBeNull();

    changesBtn.click();
    expect(pane.activeTab).toBe('changes');
    const diffEl = pane.querySelector<CodeDiff>('code-diff')!;
    expect(diffEl).not.toBeNull();
    expect(diffEl.getAttribute('language')).toBe('markdown');
    expect(diffEl.getContents()).toEqual({ left: base, right: current });
    expect(pane.querySelector<HTMLElement>('.card-editor-edit-host')?.hidden).toBe(true);
    expect(pane.querySelector<HTMLElement>('.card-editor-diff-host')?.hidden).toBe(false);

    // Switching back to Edit preserves <md-editor> instance.
    const mdBefore = pane.querySelector('md-editor');
    pane.querySelector<HTMLButtonElement>('[data-action="tab-edit"]')!.click();
    expect(pane.activeTab).toBe('edit');
    expect(pane.querySelector('md-editor')).toBe(mdBefore);
    expect(pane.querySelector<HTMLElement>('.card-editor-edit-host')?.hidden).toBe(false);
    expect(pane.querySelector<HTMLElement>('.card-editor-diff-host')?.hidden).toBe(true);
  });

  it('uses empty string as diff left side when baseContent is null and document is dirty', () => {
    const pane = mountPane();
    const initial = '---\ncolumn: todo\n---\n\n# New\n';
    const edited = '---\ncolumn: todo\n---\n\n# New edited\n';
    pane.setDocument({
      path: 'docs/tasks/stage9/phase3/specs/new.md',
      content: initial,
      baseContent: null,
      meta: { title: 'New' },
    });
    expect(pane.querySelector<HTMLButtonElement>('[data-action="tab-changes"]')?.disabled).toBe(
      true
    );

    pane
      .querySelector('md-editor')!
      .dispatchEvent(new CustomEvent('content-change', { detail: { content: edited } }));
    pane.querySelector<HTMLButtonElement>('[data-action="tab-changes"]')!.click();
    expect(pane.querySelector<CodeDiff>('code-diff')!.getContents()).toEqual({
      left: '',
      right: edited,
    });
  });

  it('dispatches close and expand-toggle events and renders loading/error statuses safely', () => {
    const pane = mountPane();
    let closes = 0;
    let expands = 0;
    pane.addEventListener(EDITOR_CLOSE_REQUEST_EVENT, () => closes++);
    pane.addEventListener(EDITOR_EXPAND_TOGGLE_EVENT, () => expands++);

    pane.setChrome({ layout: 'split', backLabel: 'Stage 9', canExpand: true, expanded: false });
    pane.beginLoading({
      path: `docs/${HOSTILE_PAYLOAD}.md`,
      title: `Title ${HOSTILE_PAYLOAD}`,
      kindBadge: 'sp',
    });
    expect(pane.querySelector('.card-editor-status.is-loading')?.textContent).toContain('Loading');
    expectNoHostileMarkup(pane);

    pane.setError(`Failed ${HOSTILE_PAYLOAD}`);
    expect(pane.querySelector('.card-editor-status.is-error')?.textContent).toContain('Failed');
    expectNoHostileMarkup(pane);

    pane.querySelector<HTMLButtonElement>('[data-action="close"]')!.click();
    pane.querySelector<HTMLButtonElement>('[data-action="toggle-expand"]')!.click();
    expect(closes).toBe(1);
    expect(expands).toBe(1);
  });

  it('shows ↑ Push to PR #N / ↑ Push to new PR only when PR push is enabled and dispatches editor-push-request', () => {
    const pane = mountPane();
    const pushes: CardEditorPushDetail[] = [];
    pane.addEventListener(EDITOR_PUSH_REQUEST_EVENT, (e) => {
      pushes.push((e as CustomEvent<CardEditorPushDetail>).detail);
    });

    pane.setDocument({
      path: 'docs/tasks/stage9/phase5/specs/card.md',
      content: '# Card\nLocal change',
      baseContent: '# Card\nBase',
      meta: { title: 'Card' },
    });

    // Hidden by default (non-PR host like Local Runner).
    expect(pane.querySelector('[data-action="push"]')).toBeNull();

    // Enabled for unattached card -> "↑ Push to new PR".
    pane.setPrState({ prPushEnabled: true, openPrs: [], hasChanges: false });
    const pushBtn = () => pane.querySelector<HTMLButtonElement>('[data-action="push"]')!;
    expect(pushBtn().textContent?.trim()).toBe('↑ Push to new PR');
    expect(pushBtn().disabled).toBe(false); // baseContent !== content

    // Clean card disables Push.
    pane.setDocument({
      path: 'docs/tasks/stage9/phase5/specs/card.md',
      content: '# Card\nSame',
      baseContent: '# Card\nSame',
    });
    expect(pushBtn().disabled).toBe(true);

    // Attached to open PR #356 with saved change -> "↑ Push to PR #356".
    pane.setPrState({
      prPushEnabled: true,
      openPrs: [
        {
          number: 356,
          url: 'https://github.com/stillpointlab/surfaces/pull/356',
          branch: 'docs/stage9-phase1-ui-spike',
          headSha: 'e49ca2b',
          origin: 'agent',
        },
      ],
      hasChanges: true,
    });
    expect(pushBtn().textContent?.trim()).toBe('↑ Push to PR #356');
    expect(pushBtn().disabled).toBe(false);
    pushBtn().click();
    expect(pushes).toEqual([
      {
        path: 'docs/tasks/stage9/phase5/specs/card.md',
        content: '# Card\nSame',
        isDirty: false,
      },
    ]);
  });

  it('renders side-by-side <code-diff> conflict strip for prDiverged with Take PR, Take mine, and Cancel', () => {
    const pane = mountPane();
    const resolutions: CardEditorConflictResolveDetail[] = [];
    pane.addEventListener(EDITOR_CONFLICT_RESOLVE_EVENT, (e) => {
      resolutions.push((e as CustomEvent<CardEditorConflictResolveDetail>).detail);
    });

    pane.setDocument({
      path: 'docs/tasks/stage9/phase1/spikes/ui.md',
      content: '# UI\nLocal draft',
      baseContent: '# UI\nBase',
      meta: { title: 'UI Spike' },
    });
    pane.setPrState({
      prPushEnabled: true,
      openPrs: [
        {
          number: 356,
          url: 'https://github.com/stillpointlab/surfaces/pull/356',
          branch: 'docs/stage9-phase1-ui-spike',
          headSha: 'e49ca2b99',
          origin: 'agent',
        },
      ],
      hasChanges: true,
      prDiverged: {
        prNumber: 356,
        branch: 'docs/stage9-phase1-ui-spike',
        headSha: 'e49ca2b99',
        remoteContent: '# UI\nAgent PR commit',
      },
    });

    // Push button is disabled while diverged.
    expect(pane.querySelector<HTMLButtonElement>('[data-action="push"]')!.disabled).toBe(true);

    // Side-by-side conflict strip with <code-diff language="markdown"> renders above editor.
    const strip = pane.querySelector<HTMLElement>('.card-editor-conflict-strip')!;
    expect(strip.hidden).toBe(false);
    const conflictDiff = strip.querySelector<CodeDiff>('code-diff.card-editor-conflict-diff')!;
    expect(conflictDiff.getAttribute('language')).toBe('markdown');
    expect(conflictDiff.getContents()).toEqual({
      left: '# UI\nAgent PR commit',
      right: '# UI\nLocal draft',
    });

    // Take PR and Take mine dispatch editor-conflict-resolve.
    strip.querySelector<HTMLButtonElement>('[data-conflict-action="take-pr"]')!.click();
    strip.querySelector<HTMLButtonElement>('[data-conflict-action="take-mine"]')!.click();
    expect(resolutions).toEqual([
      { path: 'docs/tasks/stage9/phase1/spikes/ui.md', prNumber: 356, resolution: 'take-pr' },
      { path: 'docs/tasks/stage9/phase1/spikes/ui.md', prNumber: 356, resolution: 'take-mine' },
    ]);

    // Cancel collapses diff to compact pending bar; Review conflict expands it again.
    strip.querySelector<HTMLButtonElement>('[data-conflict-action="cancel"]')!.click();
    expect(strip.querySelector<HTMLElement>('.card-editor-conflict-diff-frame')!.hidden).toBe(true);
    strip.querySelector<HTMLButtonElement>('[data-conflict-action="review"]')!.click();
    expect(strip.querySelector<HTMLElement>('.card-editor-conflict-diff-frame')!.hidden).toBe(
      false
    );
  });
});
