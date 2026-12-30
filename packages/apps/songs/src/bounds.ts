/**
 * The songs app bounds (the app contract's `AppBounds`): strict Zod validation
 * on every incoming op, view, and create input before it reaches `songsCore`.
 */
import { bounded } from '@stillpointlab/common-format/app';
import { z } from 'zod';

import { libraryLickSchema, libraryNoteSetSchema, libraryVoicingSchema } from './library.js';
import { capabilityGroupSchema, voicingCategorySchema } from './manifest.js';
import { SONGS_SLUG_MAX_LENGTH, SONGS_TITLE_MAX_LENGTH, isSafeRelativePath } from './paths.js';
import { practiceSessionEntrySchema } from './sessionLog.js';
import {
  songArrangementSchema,
  songCapabilitiesStateSchema,
  songFileSchema,
  songPdfSchema,
  songReferenceSchema,
  songRepeatSchema,
  songSlotOverrideSchema,
  songStageSchema,
  songTabSchema,
  songTimeSignatureSchema,
  songVariationSchema,
} from './songFile.js';

import type { SongsElementOps, SongsViews } from './core.js';
import type { SongsCreateFields } from './createRules.js';
import type { AppBounds, AppOp, AppView } from '@stillpointlab/common-format/app';

const songSlug = z
  .string()
  .trim()
  .min(1)
  .max(SONGS_SLUG_MAX_LENGTH)
  .regex(/^[^/\\]+$/, 'Song slug must be a single path segment');

const songPatchSchema = z
  .object({
    title: z.string().trim().min(1).max(SONGS_TITLE_MAX_LENGTH).optional(),
    artist: z.string().trim().min(1).max(200).optional(),
    sheet_key: z.string().trim().min(1).max(16).optional(),
    my_key: z.string().trim().min(1).max(16).optional(),
    bpm: z.number().finite().positive().max(400).optional(),
    rhythm: z.string().trim().min(1).max(120).optional(),
    stage: songStageSchema.optional(),
    time_signature: songTimeSignatureSchema.nullable().optional(),
    form: z.array(z.string().trim().min(1).max(40)).max(64).nullable().optional(),
    repeats: z.record(z.string().min(1).max(40), songRepeatSchema).nullable().optional(),
    sections: z.record(z.string().min(1).max(40), z.string().max(16000)).optional(),
    variations: z.record(z.string().min(1).max(100), songVariationSchema).nullable().optional(),
    arrangements: z.record(z.string().min(1).max(100), songArrangementSchema).nullable().optional(),
    lyrics: z.record(z.string().min(1).max(40), z.string().max(16000)).nullable().optional(),
    tabs: z.array(songTabSchema).max(100).nullable().optional(),
    pdf: songPdfSchema.nullable().optional(),
    references: z.array(songReferenceSchema).max(100).nullable().optional(),
    capabilities: songCapabilitiesStateSchema.nullable().optional(),
  })
  .strict();

export const songsOpSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('create-song'),
      slug: songSlug.optional(),
      song: songFileSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal('update-song'),
      slug: songSlug,
      patch: songPatchSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal('delete-song'),
      slug: songSlug,
    })
    .strict(),
  z
    .object({
      type: z.literal('update-song-capabilities'),
      slug: songSlug,
      counters: z
        .record(z.string().min(1).max(100), z.number().int().min(0).max(100000).nullable())
        .optional(),
      completed: z.array(z.string().trim().min(1).max(100)).max(200).optional(),
      toggle: z
        .object({ id: z.string().trim().min(1).max(100), done: z.boolean() })
        .strict()
        .optional(),
      setCounter: z
        .object({
          id: z.string().trim().min(1).max(100),
          value: z.number().int().min(0).max(100000),
        })
        .strict()
        .optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal('update-song-slot'),
      slug: songSlug,
      arrangementId: z.string().trim().min(1).max(100),
      slotId: z.string().trim().min(1).max(60),
      override: songSlotOverrideSchema.nullable(),
    })
    .strict(),
  z
    .object({
      type: z.literal('add-voicing'),
      voicing: libraryVoicingSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal('add-note-set'),
      noteSet: libraryNoteSetSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal('add-lick'),
      lick: libraryLickSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal('append-practice-log'),
      entry: practiceSessionEntrySchema,
    })
    .strict(),
  z
    .object({
      type: z.literal('update-manifest'),
      title: z.string().trim().min(1).max(SONGS_TITLE_MAX_LENGTH).nullable().optional(),
      pdf_dir: z
        .string()
        .trim()
        .refine(isSafeRelativePath, 'pdf_dir must be a safe relative path')
        .optional(),
      capabilities: z.array(capabilityGroupSchema).min(1).max(20).optional(),
      voicing_categories: z.array(voicingCategorySchema).max(50).optional(),
    })
    .strict(),
]);

export const songsViewSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('space') }).strict(),
  z.object({ type: z.literal('song'), slug: songSlug }).strict(),
]);

export const songsCreateInputSchema = z
  .object({
    title: z.string().trim().max(SONGS_TITLE_MAX_LENGTH).optional(),
    pdfDir: z
      .string()
      .trim()
      .refine(isSafeRelativePath, 'pdfDir must be a safe relative path')
      .optional(),
    starterPacks: z
      .object({
        triads: z.boolean().optional(),
        caged: z.boolean().optional(),
        cowboy: z.boolean().optional(),
        hiddenUpper: z.boolean().optional(),
        noteSets: z.boolean().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const songsBounds: AppBounds<SongsViews, SongsElementOps, SongsCreateFields> = {
  op: (input) =>
    bounded<'op', AppOp<SongsElementOps>>('op', songsOpSchema, input, 'APP_OP_INVALID', 'The op'),
  view: (input) =>
    bounded<'view', AppView<SongsViews>>(
      'view',
      songsViewSchema,
      input,
      'APP_VIEW_INVALID',
      'The view'
    ),
  create: (input) =>
    bounded<'input', SongsCreateFields>(
      'input',
      songsCreateInputSchema,
      input,
      'APP_CREATE_INVALID',
      'The songs repertoire'
    ),
};
