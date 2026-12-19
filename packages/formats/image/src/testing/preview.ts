// The preview's image, for a test: the preview makes it only once its check of
// the source's size by the first bytes has answered, so a test that tells it
// to load or fail waits for it.

/** The preview's `<img>`, now or once it is drawn; never, for a source it refuses. */
export function whenImage(el: Element, then: (img: HTMLImageElement) => void): void {
  const root = el.shadowRoot!;
  const now = root.querySelector('img');
  if (now) return then(now);
  const observer = new MutationObserver(() => {
    const img = root.querySelector('img');
    if (!img) return;
    observer.disconnect();
    then(img);
  });
  observer.observe(root, { childList: true, subtree: true });
}

/** The preview's `<img>`, once it is drawn. */
export const imageOf = (el: Element): Promise<HTMLImageElement> =>
  new Promise((resolve) => whenImage(el, resolve));
