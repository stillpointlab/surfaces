/**
 * The songs app pages (the app contract's `AppPage`): the repertoire overview
 * at the app's base `''`, and one song detail page at `/song/:songSlug`.
 */
import { SONGS_SLUG_MAX_LENGTH } from './paths.js';

import type { SharedSongsSongState, SharedSongsSpace } from './types.js';
import type { AppPage } from '@stillpointlab/common-format/app';

/** Validate a song slug in its page URL: one non-empty path segment, no `..`. */
export function isSongsPageSlug(slug: string): boolean {
  return (
    slug.length >= 1 &&
    slug.length <= SONGS_SLUG_MAX_LENGTH &&
    slug !== '.' &&
    slug !== '..' &&
    /^[^/\\]+$/.test(slug)
  );
}

export const songsPages: readonly AppPage[] = [
  {
    path: '',
    resolve: async () => ({ view: { type: 'space' } }),
    title: (state) => {
      const title = (state as SharedSongsSpace | null)?.title;
      return title ? `${title} — Songs` : 'Songs';
    },
    emptyWhenMissing: true,
  },
  {
    path: '/song/:songSlug',
    resolve: async ({ params }) => {
      const slug = params.songSlug ?? '';
      return isSongsPageSlug(slug) ? { view: { type: 'song', slug } } : { notFound: true };
    },
    title: (state) => {
      const songState = state as SharedSongsSongState | null;
      const name = songState?.song?.title ?? songState?.slug;
      return name ? `${name} — Songs` : 'Songs';
    },
    emptyWhenMissing: false,
  },
];
