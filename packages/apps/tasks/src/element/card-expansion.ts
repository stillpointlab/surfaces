/// <reference lib="dom" />
import '@stillpointlab/spl-icon-component';

import { html, render } from '@stillpointlab/common-format/html';
import { hasPreviewRenderer } from '@stillpointlab/md-format/preview';

import { cardPreviewBody } from '../cardPreview.js';
import { hasUncommittedChange } from '../checkinRequest.js';
import { parseFrontmatter } from '../frontmatter.js';

import type { SharedTaskCard, SharedTaskExcerptSegment, SharedTaskRelatedCard } from '../types.js';
import type { SafeHtml } from '@stillpointlab/common-format/html';
import type { MdPreview } from '@stillpointlab/md-format/preview';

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

/** Where a card's Markdown is drawn; `fillCardPreviews` hands it the text. */
function markdownPreview(markdown: string, className: string, clamp: boolean): SafeHtml {
  return html`<md-preview compact ${clamp ? html`clamp` : html``} class="${className}" data-markdown="${markdown}"></md-preview>`;
}

/**
 * Hand each `<md-preview>` drawn under `root` its Markdown. Run after every
 * paint that may have drawn one, since the element takes its content by method.
 */
export function fillCardPreviews(root: ParentNode): void {
  for (const preview of root.querySelectorAll<MdPreview>('md-preview[data-markdown]')) {
    const markdown = preview.dataset.markdown ?? '';
    delete preview.dataset.markdown;
    preview.addEventListener('md-preview-rendered', settleLinks);
    preview.setContent(markdown);
  }
}

const isWebAddress = (address: string | null): boolean => /^https?:\/\//i.test(address ?? '');

/**
 * A link to the web opens in a tab of its own and is no click on the card. Any
 * other address, a link's or a picture's, is beside the card's file, which the
 * page the board is on does not know: the link's text and the picture's
 * alternative text are left.
 */
function settleLinks(event: Event): void {
  const { root } = (event as CustomEvent<{ root: HTMLElement }>).detail;
  for (const link of root.querySelectorAll('a')) {
    if (!isWebAddress(link.getAttribute('href'))) {
      link.replaceWith(...link.childNodes);
      continue;
    }
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.draggable = false;
    for (const type of ['click', 'dblclick', 'keydown', 'pointerdown']) {
      link.addEventListener(type, (heard) => heard.stopPropagation());
    }
  }
  for (const image of root.querySelectorAll('img')) {
    if (!isWebAddress(image.getAttribute('src'))) image.replaceWith(image.alt);
  }
}

export function renderExpandedContentInner(
  card: SharedTaskCard,
  fullContent: string | null | undefined
): SafeHtml {
  if (hasPreviewRenderer()) {
    const body =
      typeof fullContent === 'string' ? cardPreviewBody(parseFrontmatter(fullContent).body) : '';
    const markdown = body !== '' ? body : card.preview;
    if (markdown !== undefined) return markdownPreview(markdown, 'card-preview-full', false);
  }
  if (card.excerpt && card.excerpt.length > 0) {
    return html`<p class="card-excerpt-full">${renderExcerptSegments(card.excerpt)}</p>`;
  }
  return html`<p class="card-excerpt-empty">No preview text.</p>`;
}

/** The short preview: the start of the body as Markdown, or the plain excerpt. */
function renderShortPreview(card: SharedTaskCard): SafeHtml {
  if (card.preview !== undefined && hasPreviewRenderer()) {
    return markdownPreview(card.preview, 'card-excerpt', true);
  }
  return card.excerpt && card.excerpt.length > 0
    ? html`<p class="card-excerpt">${renderExcerptSegments(card.excerpt)}</p>`
    : html``;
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
    ><spl-icon icon-name="edit-pencil" data-size="small" data-padding="none" decorative></spl-icon></button
    ><button
      type="button"
      class="card-icon-btn card-pin-btn${isPinned ? ' is-pinned-active' : ''}"
      data-action="toggle-pin"
      data-path="${path}"
      aria-label="${isPinned ? 'Unpin card' : 'Pin card open'}"
      aria-pressed="${isPinned ? 'true' : 'false'}"
      title="${isPinned ? 'Unpin card' : 'Pin card open'}"
    ><spl-icon icon-name="${isPinned ? 'pin-filled' : 'pin'}" data-size="small" data-padding="none" decorative></spl-icon></button>`;
}

/** Where a related card's link goes, or `null` for a card with no page to go to. */
export type RelatedCardHref = (card: SharedTaskRelatedCard) => string | null;

/** How a card's related list is drawn: open or not, and each card's badge and link. */
export interface RelatedListOptions {
  open: boolean;
  badgeOf: (kind: string) => string;
  hrefOf: RelatedCardHref | null;
}

/** The cards a card names in `related:`, closed until asked for. */
function renderRelated(card: SharedTaskCard, options: RelatedListOptions): SafeHtml {
  if (!card.related || card.related.length === 0) return html``;
  const items = card.related.map((related) => {
    if (related.kind === undefined) {
      return html`<li class="card-related-missing" title="No card at ${related.path}">${related.path}</li>`;
    }
    const href = options.hrefOf?.(related) ?? null;
    const badge = html`<span class="card-badge card-badge--kind" title="${related.kind}">${options.badgeOf(related.kind)}</span>`;
    return href === null
      ? html`<li>${badge}<span title="${related.path}">${related.title}</span></li>`
      : html`<li>${badge}<a href="${href}" title="${related.path}" draggable="false">${related.title}</a></li>`;
  });
  return html`<details class="card-related" ${options.open ? html`open` : html``}>
      <summary>Related (${String(card.related.length)})</summary>
      <ul>${items}</ul>
    </details>`;
}

/**
 * Note a click on a related list's summary in `open`, which holds the cards whose
 * list is open, so the next repaint draws the list as the browser is about to
 * leave it. Whether the click was one.
 */
export function noteRelatedToggle(target: Element, open: Set<string>): boolean {
  const summary = target.closest('.card-related > summary');
  if (!summary) return false;
  const path = summary.closest<HTMLElement>('.card-detail')?.dataset.detailFor;
  if (path !== undefined && !open.delete(path)) open.add(path);
  return true;
}

export function renderCardDetail(
  card: SharedTaskCard,
  options: {
    kindLabel: string;
    customHeight: number | null;
    fullContent?: string | null;
    related: RelatedListOptions;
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
      : renderShortPreview(card);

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
      ${renderRelated(card, options.related)}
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
    fillCardPreviews(created);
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
