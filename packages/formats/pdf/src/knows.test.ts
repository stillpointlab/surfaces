// @vitest-environment node
// What the pdf format knows by a file's first bytes, over the package's own samples.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { isPdf } from './knows';

const MEDIA = join(import.meta.dirname, '../dev/media');
const head = (name: string) => new Uint8Array(readFileSync(join(MEDIA, name))).slice(0, 512);

describe('isPdf', () => {
  it('knows every PDF among the samples, the one with a password too', () => {
    const pdfs = readdirSync(MEDIA).filter(
      (name) => name.endsWith('.pdf') && name !== 'not-a-pdf.pdf'
    );
    expect(pdfs.length).toBeGreaterThan(5);
    for (const name of pdfs) expect(isPdf(head(name)), name).toBe(true);
  });

  it('says no to text under a PDF’s ending, to a JPEG 2000, and to a mark that is not first', () => {
    expect(isPdf(head('not-a-pdf.pdf'))).toBe(false);
    expect(isPdf(head('jpx.jp2'))).toBe(false);
    expect(isPdf(new TextEncoder().encode('\n%PDF-1.7\n'))).toBe(false);
    expect(isPdf(new TextEncoder().encode('%PDF'))).toBe(false);
    expect(isPdf(new Uint8Array(0))).toBe(false);
  });
});
