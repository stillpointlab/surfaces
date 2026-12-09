// The host-contract conformance suite for the element this format ships: over an
// SVG, which is shown at once, and over a PNG, which is shown once its first
// bytes say its size is within the bound (`fetch` answers its header here).
import {
  describeImagePreviewContract,
  describeUrlPreviewContract,
} from '@stillpointlab/common-format/testing';
import { afterAll, beforeAll, describe, expect, vi } from 'vitest';

import { png } from './testing/pictures';
import { whenImage } from './testing/preview';

import './preview';

import type { ImagePreview } from './preview/image-preview';

describeImagePreviewContract<ImagePreview>('image-preview', {
  src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 2 2'%3E%3Crect width='2' height='2' fill='%234f8cff'/%3E%3C/svg%3E",
  alt: 'A blue square',
});

describe('over a picture whose size is checked first', () => {
  beforeAll(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(png(120, 80)))
    );
  });
  afterAll(() => vi.unstubAllGlobals());

  const imageNow = (el: ImagePreview) => el.shadowRoot?.querySelector('img');
  const dispatch = (type: string) => (el: ImagePreview) =>
    whenImage(el, (img) => img.dispatchEvent(new Event(type)));

  describeUrlPreviewContract<ImagePreview>('image-preview', {
    src: '/photos/quarters.png',
    name: 'quarters.png',
    load: dispatch('load'),
    fail: dispatch('error'),
    // While the check runs there is no image yet; once there is one, it is this source's.
    shows: (el, src, name) => {
      expect(el.getAttribute('src')).toBe(src);
      const img = imageNow(el);
      if (img) {
        expect(img.getAttribute('src')).toBe(src);
        expect(img.getAttribute('alt')).toBe(name);
      }
    },
    empty: (el) => expect(imageNow(el)).toBeNull(),
    hold: (el) => {
      const img = imageNow(el);
      return {
        load: () => img?.dispatchEvent(new Event('load')),
        fail: () => img?.dispatchEvent(new Event('error')),
      };
    },
  });
});
