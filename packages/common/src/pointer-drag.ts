/// <reference lib="dom" />

/**
 * Pointer-events drag-and-drop between item containers (first used by
 * Context Manager's task board, ADR-0014; moved here with it). Deliberately pointer-based rather than HTML5 DnD:
 * consistent with Context Manager's `resizeManager`, works for touch, and avoids the native
 * ghost-image/styling constraints. Delegated on one persistent container so
 * innerHTML re-renders don't drop listeners.
 *
 * During a drag: the source element gets `drag-source`, a fixed-position
 * clone (`drag-ghost`, pointer-events: none) follows the pointer, and the
 * drop target under the pointer gets `drag-over`.
 */
export type PointerDropPosition = 'before' | 'after';

export interface PointerDragAutoScrollOptions {
  /** Distance from the scroll container's top/bottom edge (px) that activates auto-scroll. */
  edgePx?: number;
  /** Maximum vertical scroll step per animation frame (px). */
  maxSpeedPx?: number;
}

export interface PointerDragOptions {
  /** Selector for draggable items (resolved via closest() from pointerdown). */
  itemSelector: string;
  /** Selector for drop targets (resolved via closest() from the hover point). */
  targetSelector: string;
  /** Pointer travel (px) before a press becomes a drag; below it, clicks pass through. */
  thresholdPx?: number;
  onDrop: (item: HTMLElement, target: HTMLElement, position?: PointerDropPosition) => void;
  /**
   * Optional predicate for whether `item` may begin a drag on pointerdown.
   * When it returns false, no drag session starts (no ghost, no `drag-source`,
   * and normal clicks pass straight through).
   */
  canDrag?: (item: HTMLElement) => boolean;
  /**
   * Optional predicate for whether `item` may drop on `target`. When it returns
   * false the target is treated as no target: no `drag-over` affordance and no
   * `onDrop` (e.g. a folder cannot move into its own descendant).
   */
  canDrop?: (item: HTMLElement, target: HTMLElement) => boolean;
  /**
   * Optional before/after placement resolver for ordered lists. When supplied,
   * `data-drop-position="before" | "after"` is kept on the hovered target and
   * passed as the third argument to `onDrop`.
   */
  dropPosition?: (
    item: HTMLElement,
    target: HTMLElement,
    point: { x: number; y: number }
  ) => PointerDropPosition | null;
  /**
   * Auto-scroll scrollable ancestors and the document viewport while dragging
   * near the top or bottom edge. Enabled by default (`edgePx: 48`, `maxSpeedPx: 18`).
   */
  autoScroll?: boolean | PointerDragAutoScrollOptions;
  /** Injectable hit-testing for tests (jsdom has no layout). */
  elementFromPoint?: (x: number, y: number) => Element | null;
}

interface DragSession {
  item: HTMLElement;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  pointerId: number;
  ghost: HTMLElement | null;
  target: HTMLElement | null;
  position: PointerDropPosition | null;
  rafId: number | null;
}

const DEFAULT_SCROLL_EDGE_PX = 48;
const DEFAULT_SCROLL_MAX_SPEED_PX = 18;

function isVerticallyScrollable(el: HTMLElement): boolean {
  if (el.scrollHeight <= el.clientHeight) return false;
  const overflowY = getComputedStyle(el).overflowY;
  return overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay';
}

function collectScrollAncestors(start: HTMLElement): HTMLElement[] {
  const scrollers: HTMLElement[] = [];
  const docEl = document.scrollingElement ?? document.documentElement;
  let current: HTMLElement | null = start;
  while (current) {
    if (current !== docEl && current !== document.body && isVerticallyScrollable(current)) {
      scrollers.push(current);
    }
    if (current.parentElement) {
      current = current.parentElement;
    } else {
      const root = current.getRootNode();
      current = root instanceof ShadowRoot && root.host instanceof HTMLElement ? root.host : null;
    }
  }
  return scrollers;
}

function computeEdgeDelta(
  clientY: number,
  top: number,
  bottom: number,
  edgePx: number,
  maxSpeedPx: number
): number {
  if (bottom <= top || edgePx <= 0 || maxSpeedPx <= 0) return 0;
  if (clientY < top + edgePx) {
    const ratio = Math.min(1, Math.max(0, (top + edgePx - clientY) / edgePx));
    return ratio > 0 ? -Math.max(1, Math.ceil(ratio * maxSpeedPx)) : 0;
  }
  if (clientY > bottom - edgePx) {
    const ratio = Math.min(1, Math.max(0, (clientY - (bottom - edgePx)) / edgePx));
    return ratio > 0 ? Math.max(1, Math.ceil(ratio * maxSpeedPx)) : 0;
  }
  return 0;
}

function stepVerticalAutoScroll(
  container: HTMLElement,
  clientY: number,
  edgePx: number,
  maxSpeedPx: number
): boolean {
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
  for (const el of collectScrollAncestors(container)) {
    const rect = el.getBoundingClientRect();
    const top = Math.max(0, rect.top);
    const bottom = viewportHeight > 0 ? Math.min(viewportHeight, rect.bottom) : rect.bottom;
    const delta = computeEdgeDelta(clientY, top, bottom, edgePx, maxSpeedPx);
    if (delta === 0) continue;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    const next = Math.min(maxScroll, Math.max(0, el.scrollTop + delta));
    if (next !== el.scrollTop) {
      el.scrollTop = next;
      return true;
    }
  }

  const docEl = (document.scrollingElement ?? document.documentElement) as HTMLElement | null;
  if (!docEl) return false;
  const docViewport = viewportHeight || docEl.clientHeight;
  if (docEl.scrollHeight <= docViewport) return false;
  const delta = computeEdgeDelta(clientY, 0, docViewport, edgePx, maxSpeedPx);
  if (delta === 0) return false;
  const maxScroll = Math.max(0, docEl.scrollHeight - docViewport);
  const next = Math.min(maxScroll, Math.max(0, docEl.scrollTop + delta));
  if (next !== docEl.scrollTop) {
    docEl.scrollTop = next;
    return true;
  }
  return false;
}

/** Enable dragging within `container`. Returns a dispose function. */
export function enablePointerDrag(container: HTMLElement, options: PointerDragOptions): () => void {
  const threshold = options.thresholdPx ?? 5;
  const hitTest =
    options.elementFromPoint ?? ((x: number, y: number) => document.elementFromPoint(x, y));
  const autoScrollEnabled = options.autoScroll !== false;
  const scrollEdgePx =
    typeof options.autoScroll === 'object'
      ? (options.autoScroll.edgePx ?? DEFAULT_SCROLL_EDGE_PX)
      : DEFAULT_SCROLL_EDGE_PX;
  const scrollMaxSpeedPx =
    typeof options.autoScroll === 'object'
      ? (options.autoScroll.maxSpeedPx ?? DEFAULT_SCROLL_MAX_SPEED_PX)
      : DEFAULT_SCROLL_MAX_SPEED_PX;
  let session: DragSession | null = null;
  let clearPendingCancel: (() => void) | null = null;

  const swallowNextItemClick = (): void => {
    const onClick = (clickEvent: Event): void => {
      const clickedItem = (clickEvent.target as HTMLElement).closest(options.itemSelector);
      if (!clickedItem || !container.contains(clickedItem)) return;
      clickEvent.stopPropagation();
      clickEvent.preventDefault();
    };
    container.addEventListener('click', onClick, { capture: true, once: true });
    // Clear on the next macrotask if no synthetic click fired after pointerup
    // (e.g. pointer released outside the container).
    setTimeout(() => {
      container.removeEventListener('click', onClick, true);
    }, 0);
  };

  const armCancelRelease = (pointerId: number): void => {
    clearPendingCancel?.();
    const clear = (): void => {
      document.removeEventListener('pointerup', onRelease);
      document.removeEventListener('pointercancel', onAbort);
      document.removeEventListener('pointerdown', onAbort);
      if (clearPendingCancel === clear) {
        clearPendingCancel = null;
      }
    };
    const onRelease = (e: PointerEvent): void => {
      if ((e.pointerId ?? 0) !== pointerId) return;
      clear();
      swallowNextItemClick();
    };
    const onAbort = (): void => {
      clear();
    };
    clearPendingCancel = clear;
    document.addEventListener('pointerup', onRelease);
    document.addEventListener('pointercancel', onAbort);
    document.addEventListener('pointerdown', onAbort);
  };

  const findTarget = (x: number, y: number): HTMLElement | null => {
    const hovered = hitTest(x, y);
    const target = (hovered?.closest(options.targetSelector) as HTMLElement | null) ?? null;
    if (target && session && options.canDrop && !options.canDrop(session.item, target)) {
      return null;
    }
    return target;
  };

  // Native text selection fights the drag: suppress it for the whole session
  // (selectstart covers the pre-threshold window) and drop any live selection
  // once an actual drag starts.
  const onSelectStart = (e: Event): void => {
    e.preventDefault();
  };

  const startGhost = (item: HTMLElement, x: number, y: number): HTMLElement => {
    const rect = item.getBoundingClientRect();
    const ghost = item.cloneNode(true) as HTMLElement;
    ghost.classList.add('drag-ghost');
    ghost.style.position = 'fixed';
    ghost.style.width = `${rect.width || 200}px`;
    ghost.style.left = `${x + 8}px`;
    ghost.style.top = `${y + 8}px`;
    ghost.style.pointerEvents = 'none';
    ghost.style.zIndex = '1000';
    document.body.appendChild(ghost);
    item.classList.add('drag-source');
    container.classList.add('dragging');
    document.getSelection()?.removeAllRanges();
    document.body.style.userSelect = 'none';
    return ghost;
  };

  const setTarget = (next: HTMLElement | null, position: PointerDropPosition | null): void => {
    if (!session) return;
    if (session.target !== next) {
      session.target?.classList.remove('drag-over');
      session.target?.removeAttribute('data-drop-position');
      next?.classList.add('drag-over');
      session.target = next;
    }
    session.position = next ? position : null;
    if (next) {
      if (position) {
        next.setAttribute('data-drop-position', position);
      } else {
        next.removeAttribute('data-drop-position');
      }
    }
  };

  const updateHover = (x: number, y: number): void => {
    if (!session) return;
    const target = findTarget(x, y);
    const position =
      target && options.dropPosition ? options.dropPosition(session.item, target, { x, y }) : null;
    setTarget(target, position);
  };

  const stopAutoScroll = (): void => {
    if (!session || session.rafId === null) return;
    if (typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(session.rafId);
    }
    session.rafId = null;
  };

  const ensureAutoScroll = (): void => {
    if (
      !autoScrollEnabled ||
      !session?.ghost ||
      session.rafId !== null ||
      typeof requestAnimationFrame !== 'function'
    ) {
      return;
    }
    const tick = (): void => {
      if (!session?.ghost) return;
      session.rafId = null;
      if (stepVerticalAutoScroll(container, session.lastY, scrollEdgePx, scrollMaxSpeedPx)) {
        updateHover(session.lastX, session.lastY);
        if (session?.ghost) {
          session.rafId = requestAnimationFrame(tick);
        }
      }
    };
    session.rafId = requestAnimationFrame(tick);
  };

  const cleanup = (): void => {
    if (!session) return;
    stopAutoScroll();
    session.ghost?.remove();
    session.item.classList.remove('drag-source');
    session.target?.classList.remove('drag-over');
    session.target?.removeAttribute('data-drop-position');
    container.classList.remove('dragging');
    document.body.style.userSelect = '';
    session = null;
    document.removeEventListener('selectstart', onSelectStart);
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
    document.removeEventListener('pointercancel', onPointerCancel);
    document.removeEventListener('keydown', onKeyDown, true);
  };

  const onPointerMove = (e: PointerEvent): void => {
    if (!session || (e.pointerId ?? 0) !== session.pointerId) return;
    session.lastX = e.clientX;
    session.lastY = e.clientY;
    if (!session.ghost) {
      const travel = Math.hypot(e.clientX - session.startX, e.clientY - session.startY);
      if (travel < threshold) return;
      session.ghost = startGhost(session.item, e.clientX, e.clientY);
    }
    session.ghost.style.left = `${e.clientX + 8}px`;
    session.ghost.style.top = `${e.clientY + 8}px`;
    updateHover(e.clientX, e.clientY);
    ensureAutoScroll();
  };

  const onPointerUp = (e: PointerEvent): void => {
    if (!session || (e.pointerId ?? 0) !== session.pointerId) return;
    const dragged = session.ghost !== null;
    const { item, target, position } = session;
    cleanup();
    if (dragged) {
      // Browsers fire a click after pointerup; swallow it so a drop doesn't
      // also select (or double-click-open) the dragged card.
      swallowNextItemClick();
      if (target) {
        if (options.dropPosition) {
          options.onDrop(item, target, position ?? undefined);
        } else {
          options.onDrop(item, target);
        }
      }
    }
  };

  const onPointerCancel = (e: PointerEvent): void => {
    if (!session || (e.pointerId ?? 0) !== session.pointerId) return;
    cleanup();
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (!session || e.key !== 'Escape') return;
    const dragged = session.ghost !== null;
    const { pointerId } = session;
    if (dragged) {
      e.preventDefault();
      e.stopPropagation();
    }
    cleanup();
    if (dragged) {
      armCancelRelease(pointerId);
    }
  };

  const onPointerDown = (e: Event): void => {
    const pointer = e as PointerEvent;
    // Primary button/touch only; ignore presses on interactive controls so
    // buttons inside a card still click normally.
    if (pointer.button !== undefined && pointer.button !== 0) return;
    const interactive = (pointer.target as HTMLElement).closest('button, a, input, select');
    if (interactive) return;
    const item = (pointer.target as HTMLElement).closest(options.itemSelector);
    if (!item || !container.contains(item)) return;
    if (options.canDrag && !options.canDrag(item as HTMLElement)) return;

    session = {
      item: item as HTMLElement,
      startX: pointer.clientX,
      startY: pointer.clientY,
      lastX: pointer.clientX,
      lastY: pointer.clientY,
      pointerId: pointer.pointerId ?? 0,
      ghost: null,
      target: null,
      position: null,
      rafId: null,
    };
    document.addEventListener('selectstart', onSelectStart);
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointercancel', onPointerCancel);
    document.addEventListener('keydown', onKeyDown, true);
  };

  container.addEventListener('pointerdown', onPointerDown);
  return () => {
    cleanup();
    clearPendingCancel?.();
    container.removeEventListener('pointerdown', onPointerDown);
  };
}
