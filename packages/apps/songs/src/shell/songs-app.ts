/// <reference lib="dom" />
/**
 * `<spl-songs-app>`: the songs app's `AppShellElement`. Mounts `<spl-songs-view>`,
 * translates internal links (`''` and `/song/:slug`) into `navigate` events for
 * the host, tracks dirty files across replies, and owns `<checkin-review>`.
 */
import '@stillpointlab/checkin-review-component';
import '../element/songs-view.js';

import { createReadyGate, pageHref } from '@stillpointlab/common-format/app';
import { defineElement } from '@stillpointlab/common-format/elements';
import { html, render } from '@stillpointlab/common-format/html';

import { CHECKIN_REQUEST_EVENT } from '../element/types.js';

import {
  dirtyOf,
  SONGS_CHECKIN_PLACEHOLDER,
  SONGS_CHECKIN_WORDS,
  songsCheckinFiles,
} from './checkin.js';

import type { SongsView } from '../element/songs-view.js';
import type { SongsLinks } from '../element/types.js';
import type { SharedSongsDirtyFile, SharedSongsSongState, SharedSongsSpace } from '../types.js';
import type { CheckinReview } from '@stillpointlab/checkin-review-component';
import type { AppShellElement, AppShellInput } from '@stillpointlab/common-format/app';

export const NAVIGATE_EVENT = 'navigate';

export interface SongsNavigate {
  href: string;
}

type Body = 'space' | 'song' | 'missing';

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

function bodyOf(input: AppShellInput): Body {
  const type = input.view?.type;
  if (input.view === null || type === 'space') return 'space';
  if (type === 'song' && input.state !== null) return 'song';
  return 'missing';
}

function followsInPlace(event: MouseEvent, link: HTMLAnchorElement): boolean {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  if (link.hasAttribute('download')) return false;
  const target = link.getAttribute('target');
  return target === null || target === '' || target === '_self';
}

export class SongsApp extends HTMLElement implements AppShellElement {
  private input: AppShellInput | null = null;
  private readonly ready = createReadyGate(this);
  private viewEl: SongsView | null = null;
  private review: CheckinReview | null = null;
  private shown: Body | null = null;
  private dirty: SharedSongsDirtyFile[] = [];

  private readonly links: SongsLinks = {
    space: () => pageHref(this.input?.base ?? '', ''),
    song: (slug) => pageHref(this.input?.base ?? '', `/song/${encodeURIComponent(slug)}`),
  };

  whenReady(): Promise<void> {
    return this.ready.whenReady();
  }

  setState(input: AppShellInput): void {
    this.input = input;
    this.dirty = dirtyOf(input.state) ?? [];
    this.refresh();
    if (this.review?.isOpen) this.review.setFiles(songsCheckinFiles(this.dirty));
  }

  learn(_op: { type: string }, reply: object): void {
    const body = this.input ? bodyOf(this.input) : null;
    const answered = reply as { space?: unknown; state?: unknown };
    if (body === 'song' && isObject(answered.space)) {
      this.dirty = dirtyOf(answered.space) ?? this.dirty;
      if (this.review?.isOpen) this.review.setFiles(songsCheckinFiles(this.dirty));
      return;
    }
    const nextState =
      body === 'space' ? answered.space : body === 'song' ? answered.state : undefined;
    if (!isObject(nextState) || !this.input) return;
    this.dirty = dirtyOf(nextState) ?? this.dirty;
    this.input = { ...this.input, state: nextState };
    this.refresh();
  }

  opView(_op: { type: string }): undefined {
    return undefined;
  }

  connectedCallback(): void {
    this.addEventListener('click', this.handleClick);
    this.addEventListener(CHECKIN_REQUEST_EVENT, this.handleCheckinRequest, true);
    this.refresh();
  }

  disconnectedCallback(): void {
    this.removeEventListener('click', this.handleClick);
    this.removeEventListener(CHECKIN_REQUEST_EVENT, this.handleCheckinRequest, true);
    this.ready.begin();
  }

  private refresh(): void {
    if (!this.isConnected || !this.input) return;
    const input = this.input;
    const body = bodyOf(input);

    if (body === 'missing') {
      if (this.shown !== 'missing') {
        render(
          this,
          html`<div class="songs-panel songs-placeholder" role="status">
            <p>This song is no longer in the repertoire.</p>
            <a class="songs-btn" href="${pageHref(input.base, '')}">Back to Repertoire</a>
          </div>`
        );
        this.viewEl = null;
        this.shown = 'missing';
      }
      this.ready.settle();
      return;
    }

    if (!this.viewEl || this.shown === 'missing') {
      render(this, html`<spl-songs-view></spl-songs-view>`);
      this.review ??= document.createElement('checkin-review') as CheckinReview;
      this.append(this.review);
      this.viewEl = this.querySelector<SongsView>(':scope > spl-songs-view');
      if (this.viewEl) this.viewEl.links = this.links;
    }
    this.shown = body;

    if (this.viewEl) {
      const back = input.back;
      if (body === 'space' && input.state !== null) {
        this.viewEl.setState({
          kind: 'space',
          space: input.state as SharedSongsSpace,
          ...(typeof input.location === 'string' ? { location: input.location } : {}),
          ...(back ? { back } : {}),
        });
      } else if (body === 'song' && input.state !== null) {
        this.viewEl.setState({
          kind: 'song',
          song: input.state as SharedSongsSongState,
          ...(typeof input.location === 'string' ? { location: input.location } : {}),
          ...(back ? { back } : {}),
        });
      } else {
        this.viewEl.setState(null);
      }
    }
    this.ready.settle();
  }

  private readonly handleCheckinRequest = (event: Event): void => {
    if (event.target === this) return;
    event.stopPropagation();
    const input = this.input;
    if (!input || !this.review) return;
    this.review.open({
      files: songsCheckinFiles(this.dirty),
      words: input.checkin?.words ?? SONGS_CHECKIN_WORDS,
      title: '',
      titlePlaceholder: input.checkin?.defaultTitle ?? SONGS_CHECKIN_PLACEHOLDER,
      ...(input.checkin?.branch ? { branch: input.checkin.branch } : {}),
    });
  };

  private readonly handleClick = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const link = target.closest<HTMLAnchorElement>('a[href]');
    if (!link || !this.contains(link) || !followsInPlace(event, link)) return;
    const href = link.getAttribute('href') ?? '';
    if (!href.startsWith('#/')) return;
    const claimed = !this.dispatchEvent(
      new CustomEvent<SongsNavigate>(NAVIGATE_EVENT, {
        detail: { href },
        bubbles: true,
        composed: true,
        cancelable: true,
      })
    );
    if (claimed) event.preventDefault();
  };
}

defineElement('spl-songs-app', SongsApp);

declare global {
  interface HTMLElementTagNameMap {
    'spl-songs-app': SongsApp;
  }
}
