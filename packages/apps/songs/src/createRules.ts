/**
 * Shared validation checks for creating a new `songs` space (`./create` entry).
 * DOM-free and zod-free so `<spl-songs-create>` and `planSongsCreate` enforce
 * identical rules without pulling the core into the dialog bundle.
 */
import { fail, ok } from '@stillpointlab/common-format/app';

import { SONGS_DEFAULT_PDF_DIR, SONGS_TITLE_MAX_LENGTH, isSafeRelativePath } from './paths.js';

import type { Failure, Result } from '@stillpointlab/common-format/app';

export { SONGS_DEFAULT_FOLDER, SONGS_DEFAULT_PDF_DIR, SONGS_TITLE_MAX_LENGTH } from './paths.js';

/** Optional starter library packs seeded when creating a new `songs` space. */
export interface SongsStarterPacks {
  /** 3-string close-voiced triads across string sets 1-2-3, 2-3-4, 3-4-5, 4-5-6. */
  triads?: boolean;
  /** Movable CAGED major, minor, and dominant chord shapes. */
  caged?: boolean;
  /** Concrete open-position cowboy chords (`movable: false`). */
  cowboy?: boolean;
  /** Barry Harris hidden dim7 / upper-structure & Ted Greene optional-melody shapes. */
  hiddenUpper?: boolean;
  /** 3–8 note scales, arpeggios, and melodic cells. */
  noteSets?: boolean;
}

/** Default starter packs enabled when flags are omitted (all 5 packs selected). */
export const DEFAULT_SONGS_STARTER_PACKS: Required<SongsStarterPacks> = {
  triads: true,
  caged: true,
  cowboy: true,
  hiddenUpper: true,
  noteSets: true,
};

/** Resolve partial starter-pack flags against the spec defaults (all 5 packs on). */
export function resolveStarterPacks(packs?: SongsStarterPacks): Required<SongsStarterPacks> {
  return {
    triads: packs?.triads ?? DEFAULT_SONGS_STARTER_PACKS.triads,
    caged: packs?.caged ?? DEFAULT_SONGS_STARTER_PACKS.caged,
    cowboy: packs?.cowboy ?? DEFAULT_SONGS_STARTER_PACKS.cowboy,
    hiddenUpper: packs?.hiddenUpper ?? DEFAULT_SONGS_STARTER_PACKS.hiddenUpper,
    noteSets: packs?.noteSets ?? DEFAULT_SONGS_STARTER_PACKS.noteSets,
  };
}

/** Create form fields (without the host-supplied target folder). */
export interface SongsCreateFields {
  title?: string;
  pdfDir?: string;
  starterPacks?: SongsStarterPacks;
}

export type SongsCreateField = { field: 'title' } | { field: 'pdfDir' };

const refuse = (code: string, message: string, where: SongsCreateField): Failure =>
  fail(code, message, [where]);

/** Validate create-form fields in display order. */
export function checkSongsCreate(input: SongsCreateFields): Result {
  if (input.title !== undefined && input.title.length > SONGS_TITLE_MAX_LENGTH) {
    return refuse(
      'SONGS_TITLE_TOO_LONG',
      `The title is too long (${SONGS_TITLE_MAX_LENGTH} characters max).`,
      { field: 'title' }
    );
  }
  const pdfDir = input.pdfDir ?? SONGS_DEFAULT_PDF_DIR;
  if (!isSafeRelativePath(pdfDir)) {
    return refuse(
      'SONGS_PDF_DIR_INVALID',
      'PDF folder must be a relative path with no leading slash or ".." segments.',
      { field: 'pdfDir' }
    );
  }
  return ok();
}
