import { describe, expect, it } from 'vitest';

import { cardPreviewBody, cardPreviewStart } from './cardPreview.js';

const long = 'word '.repeat(70).trim();

describe('cardPreviewStart', () => {
  it('keeps a mark that opens on one line and closes on another (the bug)', () => {
    const body = '# Title\n\n_From the brief, phase 3. Builds on\nPhase 2._\n\nNext.\n';
    expect(cardPreviewStart(body)).toBe('_From the brief, phase 3. Builds on\nPhase 2._\n\nNext.');
  });

  it('cuts between blocks, never inside one', () => {
    expect(cardPreviewStart(`One.\n\n**${long}\nend**\n\nLeft out.\n`)).toBe(
      `One.\n\n**${long}\nend**`
    );
    const code = `\`\`\`ts\nconst a = 1;\n\n${long}\n\`\`\``;
    expect(cardPreviewStart(`${code}\n\nLeft out.`)).toBe(code);
  });

  it('leaves out comments, and a quote it opens with unless that is all', () => {
    expect(cardPreviewStart('> Guidance.\n\n<!-- a\n\nb -->\nText <!-- c -->here.\n')).toBe(
      'Text here.'
    );
    expect(cardPreviewStart('> Only a quote.\n')).toBe('> Only a quote.');
    expect(cardPreviewStart('Say `<!-- this -->` aloud.')).toBe('Say `<!-- this -->` aloud.');
    expect(cardPreviewStart('```html\n<!-- kept -->\n```')).toContain('<!-- kept -->');
  });

  it('has nothing for a body with no text, and bounds one huge block', () => {
    expect(cardPreviewStart('# Title\n\n<!-- none -->\n')).toBeUndefined();
    const rows = Array.from({ length: 500 }, (_, i) => `| ${i} | cell |`).join('\n');
    const start = cardPreviewStart(rows)!;
    expect(start.length).toBeLessThanOrEqual(2000);
    expect(start.endsWith('|')).toBe(true);
  });
});

describe('cardPreviewBody', () => {
  it('is the whole body without its title heading and comments', () => {
    expect(
      cardPreviewBody(`# Title\nIntro.\n\n> Quote.\n\n<!-- x -->\n## Two\n\n${long}\n\nEnd.`)
    ).toBe(`Intro.\n\n> Quote.\n\n## Two\n\n${long}\n\nEnd.`);
    expect(cardPreviewBody('## Not a title\n')).toBe('## Not a title');
  });
});
