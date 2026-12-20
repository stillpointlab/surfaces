import { afterEach, describe, expect, it } from 'vitest';

import './md-icon';

function mount(name: string, size?: string): HTMLElement {
  const icon = document.createElement('md-icon');
  icon.setAttribute('icon-name', name);
  if (size) icon.setAttribute('data-size', size);
  document.body.append(icon);
  return icon;
}

describe('<md-icon>', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('draws the named glyph at its size', () => {
    const svg = mount('bold', 'large').querySelector('svg')!;

    expect(svg.getAttribute('width')).toBe('24');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.querySelectorAll('path')).toHaveLength(1);
  });

  it('draws again when its name changes', () => {
    const icon = mount('bold');
    const before = icon.querySelector('path')!.getAttribute('d');

    icon.setAttribute('icon-name', 'more-horizontal');

    expect(icon.querySelectorAll('circle')).toHaveLength(3);
    expect(icon.querySelector('path')).toBeNull();
    expect(before).not.toBeNull();
  });

  it.each(['nope', '', 'constructor', '__proto__', 'toString', '<img src=x onerror=alert(1)>'])(
    'draws an empty picture for a name it does not have: %j',
    (name) => {
      const svg = mount(name).querySelector('svg')!;

      // Nothing from the name, and nothing an object carries by default, is drawn.
      expect(svg.childNodes).toHaveLength(0);
      expect(svg.getAttribute('width')).toBe('16');
    }
  );
});
