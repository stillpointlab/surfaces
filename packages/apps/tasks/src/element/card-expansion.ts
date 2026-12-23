/// <reference lib="dom" />
import { html, render } from '@stillpointlab/common-format/html';

import { hasUncommittedChange } from '../checkinRequest.js';
import { parseFrontmatter } from '../frontmatter.js';

import type { SharedTaskCard, SharedTaskExcerptSegment } from '../types.js';
import type { SafeHtml } from '@stillpointlab/common-format/html';

/** Raised (bubbling, composed) with `{ path }` when the user triggers inline Edit on a card. */
export const EDIT_CARD_EVENT = 'edit-card';

/**
 * Raised (bubbling, composed) with `{ path }` when a pinned card enters
 * custom-height mode and requests lazy full Markdown body loading (wired in
 * Phase 3; degrades cleanly to the projected excerpt when unanswered).
 */
export const CARD_CONTENT_REQUEST_EVENT = 'card-content-request';

export const MIN_PIN_HEIGHT = 48;
export const MAX_PIN_HEIGHT = 420;

const EDIT_ICON_SVG = html`<svg
  width="13"
  height="13"
  viewBox="0 0 16 16"
  fill="none"
  stroke="currentColor"
  stroke-width="1.5"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path d="M11.5 2.5L13.5 4.5L5.5 12.5L2.5 13.5L3.5 10.5L11.5 2.5Z" />
</svg>`;

const PIN_OUTLINE_SVG = html`<svg
  width="13"
  height="13"
  viewBox="0 0 16 16"
  fill="none"
  stroke="currentColor"
  stroke-width="1.5"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path d="M9.5 2.5L13.5 6.5L11 9L11.5 11.5L9.5 10L6 10.5L5.5 7L8 4.5L9.5 2.5Z" />
  <path d="M5.5 10.5L2.5 13.5" />
</svg>`;

const PIN_FILLED_SVG = html`<svg
  width="13"
  height="13"
  viewBox="0 0 16 16"
  fill="currentColor"
  stroke="currentColor"
  stroke-width="1.3"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path d="M9.5 2.5L13.5 6.5L11 9L11.5 11.5L9.5 10L6 10.5L5.5 7L8 4.5L9.5 2.5Z" />
  <path d="M5.5 10.5L2.5 13.5" fill="none" />
</svg>`;

function pinsStorageKey(storageKey: string): string {
  return `spl-tasks:pins:${storageKey || 'default'}`;
}

function heightsStorageKey(storageKey: string): string {
  return `spl-tasks:pin-heights:${storageKey || 'default'}`;
}

export function loadPinnedPaths(storageKey: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(pinsStorageKey(storageKey));
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter((item): item is string => typeof item === 'string' && item !== '')
    );
  } catch {
    return new Set();
  }
}

export function savePinnedPaths(storageKey: string, paths: ReadonlySet<string>): void {
  try {
    const key = pinsStorageKey(storageKey);
    if (paths.size === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify([...paths]));
    }
  } catch {
    // Ignore storage quota / private-browsing failures.
  }
}

export function loadPinnedHeights(storageKey: string): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(heightsStorageKey(storageKey));
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<string, number> = {};
    for (const [path, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'number' && Number.isFinite(value)) {
        result[path] = Math.max(MIN_PIN_HEIGHT, Math.min(MAX_PIN_HEIGHT, Math.round(value)));
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function savePinnedHeights(
  storageKey: string,
  heights: Readonly<Record<string, number>>
): void {
  try {
    const key = heightsStorageKey(storageKey);
    if (Object.keys(heights).length === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(heights));
    }
  } catch {
    // Ignore storage quota / private-browsing failures.
  }
}

export function clearPinnedState(storageKey: string): void {
  savePinnedPaths(storageKey, new Set());
  savePinnedHeights(storageKey, {});
}

export function renderExcerptSegments(segments: readonly SharedTaskExcerptSegment[]): SafeHtml {
  return html`${segments.map((segment, index) => {
    const prefix = index > 0 ? ' ' : '';
    return segment.bold
      ? html`${prefix}<strong>${segment.text}</strong>`
      : html`${prefix}${segment.text}`;
  })}`;
}

function renderFormattedBody(markdown: string): SafeHtml {
  const { body } = parseFrontmatter(markdown);
  const lines = body.split(/\r?\n/);
  const blocks: SafeHtml[] = [];
  let listItems: string[] = [];
  let skippedFirstH1 = false;
  let inCode = false;

  const flushList = (): void => {
    if (listItems.length === 0) return;
    const items = listItems;
    listItems = [];
    blocks.push(html`<ul>${items.map((item) => html`<li>${item}</li>`)}</ul>`);
  };

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (/^(`{3,}|~{3,})/.test(trimmed)) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    if (trimmed === '') {
      flushList();
      continue;
    }
    if (trimmed.startsWith('>')) continue;

    const heading = /^(#{1,6})\s+(.+?)(?:\s+#+\s*)?$/.exec(trimmed);
    if (heading) {
      if (heading[1] === '#' && !skippedFirstH1 && blocks.length === 0 && listItems.length === 0) {
        skippedFirstH1 = true;
        continue;
      }
      flushList();
      blocks.push(html`<h4>${heading[2]}</h4>`);
      continue;
    }
    if (/^[-*+]\s+/.test(trimmed)) {
      listItems.push(trimmed.replace(/^[-*+]\s+/, ''));
      continue;
    }
    flushList();
    blocks.push(html`<p>${trimmed}</p>`);
  }
  flushList();

  return blocks.length > 0 ? html`${blocks}` : html``;
}

export function renderExpandedContentInner(
  card: SharedTaskCard,
  fullContent: string | null | undefined
): SafeHtml {
  if (typeof fullContent === 'string' && fullContent.trim() !== '') {
    const rendered = renderFormattedBody(fullContent);
    if (rendered.toString() !== '') return rendered;
  }
  if (card.excerpt && card.excerpt.length > 0) {
    return html`<p class="card-excerpt-full">${renderExcerptSegments(card.excerpt)}</p>`;
  }
  return html`<p class="card-excerpt-empty">No preview text.</p>`;
}

export function renderExpandedHeaderButtons(options: {
  path: string;
  displayTitle: string;
  isPinned: boolean;
}): SafeHtml {
  const { path, displayTitle, isPinned } = options;
  return html`<button
      type="button"
      class="card-icon-btn card-edit-btn"
      data-action="edit-card"
      data-path="${path}"
      aria-label="Edit ${displayTitle}"
      title="Edit document"
    >${EDIT_ICON_SVG}</button
    ><button
      type="button"
      class="card-icon-btn card-pin-btn${isPinned ? ' is-pinned-active' : ''}"
      data-action="toggle-pin"
      data-path="${path}"
      aria-label="${isPinned ? 'Unpin card' : 'Pin card open'}"
      aria-pressed="${isPinned ? 'true' : 'false'}"
      title="${isPinned ? 'Unpin card' : 'Pin card open'}"
    >${isPinned ? PIN_FILLED_SVG : PIN_OUTLINE_SVG}</button>`;
}

export function renderCardDetail(
  card: SharedTaskCard,
  options: {
    kindLabel: string;
    customHeight: number | null;
    fullContent?: string | null;
  }
): SafeHtml {
  const { kindLabel, customHeight, fullContent } = options;
  const contentHtml =
    customHeight !== null
      ? html`<div
          class="card-expanded-content"
          data-expanded-content="${card.path}"
          style="height: ${customHeight}px"
        >${renderExpandedContentInner(card, fullContent)}</div>`
      : card.excerpt && card.excerpt.length > 0
        ? html`<p class="card-excerpt">${renderExcerptSegments(card.excerpt)}</p>`
        : html``;

  const isLocalDraft = !card.tracked && (card.dirty || hasUncommittedChange(card));
  const syncPill = isLocalDraft
    ? html`<span class="meta-pill meta-pill--warning">● Local draft</span>`
    : card.tracked
      ? html`<span class="meta-pill meta-pill--tracked">Tracked in repo</span>`
      : html`<span class="meta-pill meta-pill--success">In sync</span>`;

  const blockedPill = card.blocked
    ? html`<span class="meta-pill meta-pill--error" title="${card.blocked}">⛔ ${card.blocked}</span>`
    : html``;

  const completedPill = card.completed
    ? html`<span class="meta-pill meta-pill--success">✓ ${card.completed}</span>`
    : html``;

  const tagChips =
    card.tags && card.tags.length > 0
      ? card.tags.map((tag) => html`<span class="card-tag">${tag}</span>`)
      : html``;

  return html`
    <div class="card-detail" data-detail-for="${card.path}">
      ${contentHtml}
      <div class="card-meta-row">
        <span class="meta-pill meta-pill--kind">${kindLabel}</span>
        ${syncPill}${blockedPill}${completedPill}${tagChips}
      </div>
    </div>`;
}

export function renderPinResizeHandle(path: string): SafeHtml {
  return html`<div
    class="pin-resize-handle"
    data-pin-resize="${path}"
    role="separator"
    aria-orientation="horizontal"
    aria-label="Resize pinned card content"
    title="Drag to reveal more task content · Double-click to reset height"
  ></div>`;
}

export function deepActiveElement(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}

export function isTypingInInput(el: Element | null = deepActiveElement()): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el instanceof HTMLElement && el.isContentEditable) return true;
  return el.closest('[contenteditable=""], [contenteditable="true"]') !== null;
}

export function hasOpenModal(): boolean {
  return document.querySelector('modal-dialog[is-open]') !== null;
}

export interface PinResizeCallbacks {
  getCard: (path: string) => SharedTaskCard | null;
  getCurrentHeight: (path: string) => number | null;
  getFullContent: (path: string) => string | null | undefined;
  onRequestContent: (path: string) => void;
  onCommitHeight: (path: string, height: number) => void;
  onResetHeight: (path: string) => void;
}

/**
 * Begin a pointer-capture vertical resize session from a `.pin-resize-handle`
 * pointerdown event. Stops propagation so `enablePointerDrag` never initiates
 * a card move.
 */
export function startPinResizeDrag(
  container: HTMLElement,
  handle: HTMLElement,
  e: PointerEvent,
  callbacks: PinResizeCallbacks
): void {
  if (e.button !== undefined && e.button !== 0) return;
  const path = handle.dataset.pinResize;
  if (!path) return;
  const card = callbacks.getCard(path);
  if (!card) return;

  e.preventDefault();
  e.stopPropagation();
  try {
    handle.setPointerCapture?.(e.pointerId);
  } catch {
    // Synthetic events in tests may not have an active pointer id.
  }

  handle.classList.add('is-dragging');
  document.body.classList.add('is-resizing-pin');
  callbacks.onRequestContent(path);

  const cardEl = handle.closest('li');
  const detailEl = cardEl?.querySelector<HTMLElement>('.card-detail') ?? null;
  let contentEl = detailEl?.querySelector<HTMLElement>('.card-expanded-content') ?? null;
  const storedH = callbacks.getCurrentHeight(path);
  let startH = storedH ?? MIN_PIN_HEIGHT;

  if (!contentEl && detailEl) {
    const excerptEl = detailEl.querySelector<HTMLElement>('.card-excerpt');
    if (excerptEl) {
      const measured = Math.round(excerptEl.getBoundingClientRect().height);
      startH = Math.max(MIN_PIN_HEIGHT, measured || MIN_PIN_HEIGHT);
    }
    const created = document.createElement('div');
    created.className = 'card-expanded-content';
    created.dataset.expandedContent = path;
    created.style.height = `${startH}px`;
    render(created, renderExpandedContentInner(card, callbacks.getFullContent(path)));
    if (excerptEl) {
      excerptEl.replaceWith(created);
    } else {
      detailEl.prepend(created);
    }
    contentEl = created;
  }

  const startY = e.clientY;
  const pointerId = e.pointerId ?? 0;
  let latestHeight: number | null = storedH;

  const onMove = (ev: PointerEvent): void => {
    if ((ev.pointerId ?? 0) !== pointerId) return;
    const nextH = Math.max(
      MIN_PIN_HEIGHT,
      Math.min(MAX_PIN_HEIGHT, Math.round(startH + (ev.clientY - startY)))
    );
    if (contentEl) contentEl.style.height = `${nextH}px`;
    latestHeight = nextH;
  };

  const finish = (ev: PointerEvent): void => {
    if ((ev.pointerId ?? 0) !== pointerId) return;
    handle.classList.remove('is-dragging');
    document.body.classList.remove('is-resizing-pin');
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerup', finish);
    document.removeEventListener('pointercancel', finish);
    try {
      handle.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore if pointer capture wasn't active.
    }
    if (!container.isConnected) return;
    if (latestHeight === null) return;
    if (latestHeight <= MIN_PIN_HEIGHT + 4) {
      callbacks.onResetHeight(path);
    } else {
      callbacks.onCommitHeight(path, latestHeight);
    }
  };

  document.addEventListener('pointermove', onMove);
  document.addEventListener('pointerup', finish);
  document.addEventListener('pointercancel', finish);
}
