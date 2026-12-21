/// <reference lib="dom" />

/*!
 * @license
 * Some of the icon shapes in this file were taken from, or drawn after, Google's Material
 * Design icons (https://github.com/google/material-design-icons), licensed under the Apache
 * License, Version 2.0: http://www.apache.org/licenses/LICENSE-2.0
 * See NOTICE and LICENSE-APACHE-2.0 in @stillpointlab/spl-icon-component.
 */

// An icon: one glyph from `icon.scss`, chosen by `icon-name`, drawn as a mask over
// `currentColor`. Moved from Context Manager.
//
// It is a button unless it is told it is not: it renders `role="button"` and a
// tab stop, as it did in Context Manager, whose call sites rely on it. With the
// `decorative` attribute it is a picture and no more: no role, no tab stop, no
// name, hidden from a screen reader, and a click passes to what holds it. That
// is what an icon inside a real `<button>` or `<a>` wants, where the button
// carries the name.

import { defineElement } from '@stillpointlab/common-format/elements';

import { iconStyles } from './icon.styles';

export class SplIcon extends HTMLElement {
  static get observedAttributes(): string[] {
    return ['icon-name', 'aria-label', 'data-size', 'data-padding', 'decorative'];
  }

  private readonly button: HTMLDivElement;
  private readonly glyph: HTMLSpanElement;

  // The shadow DOM is built once, and attribute changes only set attributes on it:
  // a label can carry text a person typed (a provider or model name), so it never
  // goes through markup.
  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = iconStyles;
    this.button = document.createElement('div');
    this.button.className = 'spl-icon';
    this.glyph = document.createElement('span');
    this.glyph.className = 'icon';
    this.button.append(this.glyph);
    shadow.append(style, this.button);
    this.update();
  }

  connectedCallback(): void {
    this.update();
  }

  attributeChangedCallback(_name: string, oldValue: string | null, newValue: string | null): void {
    if (oldValue !== newValue) this.update();
  }

  private update(): void {
    const size = this.getAttribute('data-size') || '';
    const padding = this.getAttribute('data-padding') || '';
    if (size) this.button.setAttribute('data-size', size);
    else this.button.removeAttribute('data-size');
    if (padding) this.button.setAttribute('data-padding', padding);
    else this.button.removeAttribute('data-padding');
    if (this.hasAttribute('decorative')) {
      this.button.removeAttribute('role');
      this.button.removeAttribute('tabindex');
      this.button.removeAttribute('aria-label');
      this.button.setAttribute('aria-hidden', 'true');
    } else {
      this.button.setAttribute('role', 'button');
      this.button.setAttribute('tabindex', '0');
      this.button.setAttribute('aria-label', this.getAttribute('aria-label') || '');
      this.button.removeAttribute('aria-hidden');
    }
    this.glyph.setAttribute('data-icon', this.getAttribute('icon-name') || '');
  }
}

defineElement('spl-icon', SplIcon);
