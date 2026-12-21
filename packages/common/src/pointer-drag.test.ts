// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { enablePointerDrag } from './pointer-drag';

/** jsdom has no PointerEvent constructor; pointer listeners fire on MouseEvent fine. */
const pointer = (type: string, x: number, y: number): MouseEvent =>
  new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, button: 0 });

const buildBoard = (): { container: HTMLElement; card: HTMLElement; column: HTMLElement } => {
  const container = document.createElement('div');
  container.innerHTML = `
    <section class="col" data-column-id="a"><ul><li class="card" data-good-id="1">A</li></ul></section>
    <section class="col" data-column-id="b"><ul></ul></section>`;
  document.body.appendChild(container);
  return {
    container,
    card: container.querySelector('.card') as HTMLElement,
    column: container.querySelector('[data-column-id="b"]') as HTMLElement,
  };
};

describe('enablePointerDrag', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('drops on the target under the pointer after passing the threshold', () => {
    const { container, card, column } = buildBoard();
    const onDrop = vi.fn();
    // jsdom has no layout, so hit-testing is injected: anything right of x=100
    // "is" column b.
    enablePointerDrag(container, {
      itemSelector: '.card',
      targetSelector: '.col',
      onDrop,
      elementFromPoint: (x) => (x > 100 ? column : card),
    });

    card.dispatchEvent(pointer('pointerdown', 10, 10));
    document.dispatchEvent(pointer('pointermove', 60, 10)); // past threshold → ghost
    expect(document.querySelector('.drag-ghost')).not.toBeNull();
    expect(card.classList.contains('drag-source')).toBe(true);

    document.dispatchEvent(pointer('pointermove', 150, 10));
    expect(column.classList.contains('drag-over')).toBe(true);

    document.dispatchEvent(pointer('pointerup', 150, 10));
    expect(onDrop).toHaveBeenCalledTimes(1);
    expect(onDrop).toHaveBeenCalledWith(card, column);
    // Everything cleaned up.
    expect(document.querySelector('.drag-ghost')).toBeNull();
    expect(card.classList.contains('drag-source')).toBe(false);
    expect(column.classList.contains('drag-over')).toBe(false);
  });

  it('suppresses the synthetic card click after a drag', () => {
    const { container, card, column } = buildBoard();
    const onClick = vi.fn();
    card.addEventListener('click', onClick);
    enablePointerDrag(container, {
      itemSelector: '.card',
      targetSelector: '.col',
      onDrop: vi.fn(),
      elementFromPoint: (x) => (x > 100 ? column : card),
    });

    card.dispatchEvent(pointer('pointerdown', 10, 10));
    document.dispatchEvent(pointer('pointermove', 60, 10));
    document.dispatchEvent(pointer('pointermove', 150, 10));
    document.dispatchEvent(pointer('pointerup', 150, 10));
    card.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    expect(onClick).not.toHaveBeenCalled();
  });

  it('does not suppress the next non-card click after a drag', () => {
    const { container, card, column } = buildBoard();
    const toolbarButton = document.createElement('button');
    toolbarButton.type = 'button';
    toolbarButton.textContent = 'Check in';
    container.prepend(toolbarButton);
    const onClick = vi.fn();
    toolbarButton.addEventListener('click', onClick);
    enablePointerDrag(container, {
      itemSelector: '.card',
      targetSelector: '.col',
      onDrop: vi.fn(),
      elementFromPoint: (x) => (x > 100 ? column : card),
    });

    card.dispatchEvent(pointer('pointerdown', 10, 10));
    document.dispatchEvent(pointer('pointermove', 60, 10));
    document.dispatchEvent(pointer('pointermove', 150, 10));
    document.dispatchEvent(pointer('pointerup', 150, 10));
    toolbarButton.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('a press without movement stays a click (no drag, no drop)', () => {
    const { container, card } = buildBoard();
    const onDrop = vi.fn();
    enablePointerDrag(container, {
      itemSelector: '.card',
      targetSelector: '.col',
      onDrop,
      elementFromPoint: () => card,
    });

    card.dispatchEvent(pointer('pointerdown', 10, 10));
    document.dispatchEvent(pointer('pointermove', 12, 11)); // under threshold
    document.dispatchEvent(pointer('pointerup', 12, 11));

    expect(onDrop).not.toHaveBeenCalled();
    expect(document.querySelector('.drag-ghost')).toBeNull();
  });

  it('does not drop when released outside any target', () => {
    const { container, card } = buildBoard();
    const onDrop = vi.fn();
    enablePointerDrag(container, {
      itemSelector: '.card',
      targetSelector: '.col',
      onDrop,
      elementFromPoint: () => null,
    });

    card.dispatchEvent(pointer('pointerdown', 10, 10));
    document.dispatchEvent(pointer('pointermove', 80, 10));
    document.dispatchEvent(pointer('pointerup', 80, 10));

    expect(onDrop).not.toHaveBeenCalled();
  });

  it('pointercancel aborts the drag cleanly', () => {
    const { container, card, column } = buildBoard();
    const onDrop = vi.fn();
    enablePointerDrag(container, {
      itemSelector: '.card',
      targetSelector: '.col',
      onDrop,
      elementFromPoint: () => column,
    });

    card.dispatchEvent(pointer('pointerdown', 10, 10));
    document.dispatchEvent(pointer('pointermove', 80, 10));
    document.dispatchEvent(new MouseEvent('pointercancel', { bubbles: true }));

    expect(onDrop).not.toHaveBeenCalled();
    expect(document.querySelector('.drag-ghost')).toBeNull();
    expect(card.classList.contains('drag-source')).toBe(false);
  });

  it('ignores presses on interactive controls inside a card', () => {
    const { container, card } = buildBoard();
    const button = document.createElement('button');
    card.appendChild(button);
    const onDrop = vi.fn();
    enablePointerDrag(container, {
      itemSelector: '.card',
      targetSelector: '.col',
      onDrop,
      elementFromPoint: () => card,
    });

    button.dispatchEvent(pointer('pointerdown', 10, 10));
    document.dispatchEvent(pointer('pointermove', 80, 10));
    expect(document.querySelector('.drag-ghost')).toBeNull();
    document.dispatchEvent(pointer('pointerup', 80, 10));
    expect(onDrop).not.toHaveBeenCalled();
  });

  it('dispose removes the pointerdown hook', () => {
    const { container, card } = buildBoard();
    const onDrop = vi.fn();
    const dispose = enablePointerDrag(container, {
      itemSelector: '.card',
      targetSelector: '.col',
      onDrop,
      elementFromPoint: () => card,
    });
    dispose();

    card.dispatchEvent(pointer('pointerdown', 10, 10));
    document.dispatchEvent(pointer('pointermove', 80, 10));
    expect(document.querySelector('.drag-ghost')).toBeNull();
  });

  it('canDrop=false suppresses the drag-over affordance and the drop', () => {
    const { container, card, column } = buildBoard();
    const onDrop = vi.fn();
    enablePointerDrag(container, {
      itemSelector: '.card',
      targetSelector: '.col',
      onDrop,
      canDrop: () => false,
      elementFromPoint: (x) => (x > 100 ? column : card),
    });

    card.dispatchEvent(pointer('pointerdown', 10, 10));
    document.dispatchEvent(pointer('pointermove', 60, 10));
    document.dispatchEvent(pointer('pointermove', 150, 10)); // over column b
    expect(column.classList.contains('drag-over')).toBe(false);

    document.dispatchEvent(pointer('pointerup', 150, 10));
    expect(onDrop).not.toHaveBeenCalled();
  });

  it('canDrop is consulted per target and allows valid drops', () => {
    const { container, card, column } = buildBoard();
    const onDrop = vi.fn();
    const canDrop = vi.fn(() => true);
    enablePointerDrag(container, {
      itemSelector: '.card',
      targetSelector: '.col',
      onDrop,
      canDrop,
      elementFromPoint: (x) => (x > 100 ? column : card),
    });

    card.dispatchEvent(pointer('pointerdown', 10, 10));
    document.dispatchEvent(pointer('pointermove', 60, 10));
    document.dispatchEvent(pointer('pointermove', 150, 10));
    document.dispatchEvent(pointer('pointerup', 150, 10));

    expect(canDrop).toHaveBeenCalledWith(card, column);
    expect(onDrop).toHaveBeenCalledWith(card, column);
  });

  it('suppresses text selection for the whole drag session', () => {
    const { container, card, column } = buildBoard();
    enablePointerDrag(container, {
      itemSelector: '.card',
      targetSelector: '.col',
      onDrop: vi.fn(),
      elementFromPoint: () => column,
    });

    card.dispatchEvent(pointer('pointerdown', 10, 10));
    // Pre-threshold: the browser would begin selecting — selectstart is blocked.
    const early = new Event('selectstart', { bubbles: true, cancelable: true });
    document.dispatchEvent(early);
    expect(early.defaultPrevented).toBe(true);

    document.dispatchEvent(pointer('pointermove', 80, 10)); // drag starts
    expect(document.body.style.userSelect).toBe('none');

    document.dispatchEvent(pointer('pointerup', 80, 10));
    expect(document.body.style.userSelect).toBe('');
    // Session over: selection works again.
    const after = new Event('selectstart', { bubbles: true, cancelable: true });
    document.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
  });

  it('restores selection behavior when the drag is cancelled', () => {
    const { container, card, column } = buildBoard();
    enablePointerDrag(container, {
      itemSelector: '.card',
      targetSelector: '.col',
      onDrop: vi.fn(),
      elementFromPoint: () => column,
    });

    card.dispatchEvent(pointer('pointerdown', 10, 10));
    document.dispatchEvent(pointer('pointermove', 80, 10));
    document.dispatchEvent(new MouseEvent('pointercancel', { bubbles: true }));

    expect(document.body.style.userSelect).toBe('');
    const after = new Event('selectstart', { bubbles: true, cancelable: true });
    document.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
  });

  it('tracks data-drop-position before/after and passes it to onDrop when dropPosition is supplied', () => {
    const { container, card, column } = buildBoard();
    const onDrop = vi.fn();
    enablePointerDrag(container, {
      itemSelector: '.card',
      targetSelector: '.col',
      onDrop,
      dropPosition: (_item, _target, point) => (point.y >= 50 ? 'after' : 'before'),
      elementFromPoint: (x) => (x > 100 ? column : card),
    });

    card.dispatchEvent(pointer('pointerdown', 10, 10));
    document.dispatchEvent(pointer('pointermove', 150, 20));
    expect(column.classList.contains('drag-over')).toBe(true);
    expect(column.getAttribute('data-drop-position')).toBe('before');

    document.dispatchEvent(pointer('pointermove', 150, 80));
    expect(column.getAttribute('data-drop-position')).toBe('after');

    document.dispatchEvent(pointer('pointerup', 150, 80));
    expect(onDrop).toHaveBeenCalledWith(card, column, 'after');
    expect(column.hasAttribute('data-drop-position')).toBe(false);
    expect(column.classList.contains('drag-over')).toBe(false);
  });

  it('auto-scrolls a scrollable ancestor near its top and bottom edges during a drag', () => {
    const scroller = document.createElement('div');
    scroller.style.overflowY = 'auto';
    Object.defineProperty(scroller, 'clientHeight', { value: 400, configurable: true });
    Object.defineProperty(scroller, 'scrollHeight', { value: 1200, configurable: true });
    scroller.scrollTop = 300;
    scroller.getBoundingClientRect = () =>
      ({
        top: 0,
        bottom: 400,
        left: 0,
        right: 300,
        width: 300,
        height: 400,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;

    const { container, card, column } = buildBoard();
    scroller.appendChild(container);
    document.body.appendChild(scroller);

    const queued: FrameRequestCallback[] = [];
    const rafSpy = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
      queued.push(cb);
      return queued.length;
    });
    const cancelSpy = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {});

    try {
      const hitTest = vi.fn(() => column);
      enablePointerDrag(container, {
        itemSelector: '.card',
        targetSelector: '.col',
        onDrop: vi.fn(),
        elementFromPoint: hitTest,
      });

      card.dispatchEvent(pointer('pointerdown', 20, 200));
      // Drag near top edge → scrolls up.
      document.dispatchEvent(pointer('pointermove', 20, 10));
      expect(queued.length).toBe(1);
      queued.shift()!(16);
      expect(scroller.scrollTop).toBeLessThan(300);
      const afterUp = scroller.scrollTop;

      // Drag near bottom edge → scrolls down.
      document.dispatchEvent(pointer('pointermove', 20, 395));
      queued.shift()!(32);
      expect(scroller.scrollTop).toBeGreaterThan(afterUp);

      // Releasing stops scheduled frames cleanly.
      document.dispatchEvent(pointer('pointerup', 20, 395));
      expect(cancelSpy).toHaveBeenCalled();
    } finally {
      rafSpy.mockRestore();
      cancelSpy.mockRestore();
    }
  });

  it('canDrag=false prevents starting a drag session (no ghost, no drag-source, no onDrop)', () => {
    const { container, card, column } = buildBoard();
    const onDrop = vi.fn();
    enablePointerDrag(container, {
      itemSelector: '.card',
      targetSelector: '.col',
      canDrag: () => false,
      onDrop,
      elementFromPoint: (x) => (x > 100 ? column : card),
    });

    card.dispatchEvent(pointer('pointerdown', 10, 10));
    document.dispatchEvent(pointer('pointermove', 150, 20));
    expect(document.querySelector('.drag-ghost')).toBeNull();
    expect(card.classList.contains('drag-source')).toBe(false);
    expect(column.classList.contains('drag-over')).toBe(false);

    document.dispatchEvent(pointer('pointerup', 150, 20));
    expect(onDrop).not.toHaveBeenCalled();
  });

  it('Escape cancels an active drag cleanly without dropping or firing a trailing card click', () => {
    const { container, card, column } = buildBoard();
    const onDrop = vi.fn();
    const onClick = vi.fn();
    const onBubbleEscape = vi.fn();
    card.addEventListener('click', onClick);
    document.addEventListener('keydown', onBubbleEscape);
    try {
      enablePointerDrag(container, {
        itemSelector: '.card',
        targetSelector: '.col',
        onDrop,
        dropPosition: () => 'before',
        elementFromPoint: (x) => (x > 100 ? column : card),
      });

      card.dispatchEvent(pointer('pointerdown', 10, 10));
      document.dispatchEvent(pointer('pointermove', 150, 10));
      expect(document.querySelector('.drag-ghost')).not.toBeNull();
      expect(card.classList.contains('drag-source')).toBe(true);
      expect(column.classList.contains('drag-over')).toBe(true);
      expect(column.getAttribute('data-drop-position')).toBe('before');
      expect(container.classList.contains('dragging')).toBe(true);

      const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
      document.dispatchEvent(esc);
      expect(esc.defaultPrevented).toBe(true);
      expect(onBubbleEscape).not.toHaveBeenCalled();
      expect(document.querySelector('.drag-ghost')).toBeNull();
      expect(card.classList.contains('drag-source')).toBe(false);
      expect(column.classList.contains('drag-over')).toBe(false);
      expect(column.hasAttribute('data-drop-position')).toBe(false);
      expect(container.classList.contains('dragging')).toBe(false);
      expect(document.body.style.userSelect).toBe('');

      // Further pointer movement and release do not restart the drag or drop.
      document.dispatchEvent(pointer('pointermove', 160, 10));
      expect(document.querySelector('.drag-ghost')).toBeNull();
      document.dispatchEvent(pointer('pointerup', 160, 10));
      expect(onDrop).not.toHaveBeenCalled();

      // Synthetic click immediately following the cancelled release is swallowed.
      card.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      expect(onClick).not.toHaveBeenCalled();

      // A later intentional click works normally.
      card.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      expect(onClick).toHaveBeenCalledTimes(1);
    } finally {
      document.removeEventListener('keydown', onBubbleEscape);
    }
  });

  it('ignores non-Escape keys while dragging', () => {
    const { container, card, column } = buildBoard();
    const onDrop = vi.fn();
    enablePointerDrag(container, {
      itemSelector: '.card',
      targetSelector: '.col',
      onDrop,
      elementFromPoint: (x) => (x > 100 ? column : card),
    });

    card.dispatchEvent(pointer('pointerdown', 10, 10));
    document.dispatchEvent(pointer('pointermove', 150, 10));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
    expect(document.querySelector('.drag-ghost')).not.toBeNull();

    document.dispatchEvent(pointer('pointerup', 150, 10));
    expect(onDrop).toHaveBeenCalledTimes(1);
  });

  it('Escape before crossing the drag threshold cancels the pending session without blocking Escape', () => {
    const { container, card, column } = buildBoard();
    const onDrop = vi.fn();
    const onBubbleEscape = vi.fn();
    document.addEventListener('keydown', onBubbleEscape);
    try {
      enablePointerDrag(container, {
        itemSelector: '.card',
        targetSelector: '.col',
        onDrop,
        elementFromPoint: () => column,
      });

      card.dispatchEvent(pointer('pointerdown', 10, 10));
      const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
      document.dispatchEvent(esc);
      expect(esc.defaultPrevented).toBe(false);
      expect(onBubbleEscape).toHaveBeenCalledTimes(1);

      document.dispatchEvent(pointer('pointermove', 150, 10));
      expect(document.querySelector('.drag-ghost')).toBeNull();
      document.dispatchEvent(pointer('pointerup', 150, 10));
      expect(onDrop).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener('keydown', onBubbleEscape);
    }
  });
});
