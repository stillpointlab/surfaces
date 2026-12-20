import * as language from '@codemirror/language';
import { describe, expect, it } from 'vitest';

import {
  CODE_HIGHLIGHT_TOKENS,
  codeHighlighting,
  codeHighlightStyle,
  highlightColor,
} from './highlight';

describe('the code’s colours', () => {
  const colours = language.defaultHighlightStyle.specs
    .map((spec) => spec.color)
    .filter((colour): colour is string => typeof colour === 'string');

  it('puts every colour of CodeMirror’s default style under a property of its own', () => {
    // A colour the default gains, or changes, fails here: it needs a property
    // and a dark value in each host's theme.
    expect([...colours].sort()).toEqual(Object.keys(CODE_HIGHLIGHT_TOKENS).sort());
    const tokens = Object.values(CODE_HIGHLIGHT_TOKENS);
    expect(new Set(tokens).size).toBe(tokens.length);
    for (const token of tokens) expect(token).toMatch(/^--spl-code-[a-z]+$/);
  });

  it('keeps the default’s colour as the fallback, so a host that sets nothing sees no change', () => {
    expect(highlightColor('#708')).toBe('var(--spl-code-keyword, #708)');
    expect(highlightColor('#940')).toBe('var(--spl-code-comment, #940)');
    for (const colour of colours) {
      expect(highlightColor(colour)).toBe(`var(${CODE_HIGHLIGHT_TOKENS[colour]}, ${colour})`);
    }
  });

  it('leaves a colour it does not know as it is', () => {
    expect(highlightColor('#123456')).toBe('#123456');
    expect(highlightColor('constructor')).toBe('constructor');
  });

  it('writes the properties into the style’s rules', () => {
    // The rules are what CodeMirror mounts into each view's root.
    const style = codeHighlightStyle(language);
    const rules = style.module!.getRules();
    for (const token of Object.values(CODE_HIGHLIGHT_TOKENS)) expect(rules).toContain(token);
    expect(rules).toContain('color: var(--spl-code-keyword, #708)');
  });

  it('is made once for the loaded module, so every view shares one set of rules', () => {
    expect(codeHighlighting(language)).toBe(codeHighlighting(language));
  });
});
