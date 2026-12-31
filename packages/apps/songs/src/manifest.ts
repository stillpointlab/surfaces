/**
 * `songs.yaml` manifest schema, default jazz-guitar capability groups & voicing
 * categories, parser (never throwing), and stepped capability progress math.
 */
import { manifestFailure } from '@stillpointlab/common-format/app';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';

import {
  SONGS_DEFAULT_PDF_DIR,
  SONGS_ID_MAX_LENGTH,
  SONGS_ID_PATTERN,
  SONGS_MANIFEST_FILENAME,
  SONGS_TITLE_MAX_LENGTH,
  isSafeRelativePath,
} from './paths.js';

import type {
  CapabilityStep,
  SongCapabilitiesState,
  SongCapabilityGroupProgress,
  SongsCapabilityGroup,
  SongsManifest,
  SongsVoicingCategory,
} from './types.js';
import type { ManifestFailure } from '@stillpointlab/common-format/app';

/** Default 4-group jazz-guitar capability model when `capabilities` is omitted. */
export const DEFAULT_SONGS_CAPABILITIES: readonly SongsCapabilityGroup[] = [
  {
    id: 'immersion',
    label: 'Immersion',
    items: [
      { id: 'listened', label: 'Listened to 5+ versions', kind: 'counter', target: 5 },
      { id: 'form_heart', label: 'Know verse / chorus by heart', kind: 'check' },
    ],
  },
  {
    id: 'comping',
    label: 'Comping',
    items: [
      { id: 'play_chart', label: 'Play along with chord chart', kind: 'check' },
      { id: 'play_time', label: 'Play in time with chord chart', kind: 'check' },
      { id: 'chords_mem', label: 'Play from memory without mistakes', kind: 'check' },
    ],
  },
  {
    id: 'melody',
    label: 'Melody',
    items: [
      { id: 'melody_mem', label: 'Play melody from memory', kind: 'check' },
      { id: 'melody_pos', label: 'Melody in multiple neck positions', kind: 'check' },
    ],
  },
  {
    id: 'switch',
    label: 'Switch',
    items: [
      { id: 'arp_connect', label: 'Connect triads / arpeggios through switches', kind: 'check' },
      { id: 'hm_modes', label: 'Handle minor / altered dominants smoothly', kind: 'check' },
      {
        id: 'switch_demand',
        label: 'Switch between chord tones, scales & melody',
        kind: 'check',
      },
      { id: 'improvise', label: 'Improvise freely across changes', kind: 'check' },
    ],
  },
];

/** Default extensible voicing category tags. */
export const DEFAULT_VOICING_CATEGORIES: readonly SongsVoicingCategory[] = [
  { id: 'triad', label: 'Triads' },
  { id: 'caged', label: 'CAGED' },
  { id: 'cowboy', label: 'Cowboy Chords' },
  { id: 'hidden-upper', label: 'Hidden / Upper' },
  { id: 'drop-2', label: 'Drop-2' },
  { id: 'ted-greene', label: 'Ted Greene' },
];

const durableIdSchema = z
  .string()
  .min(1)
  .max(SONGS_ID_MAX_LENGTH)
  .regex(SONGS_ID_PATTERN, 'id must start with a lowercase letter or digit and use [a-z0-9_-]');

export const capabilityItemSchema = z
  .object({
    id: durableIdSchema,
    label: z.string().trim().min(1).max(200),
    kind: z.enum(['check', 'counter']),
    target: z.number().int().positive().max(1000).optional(),
  })
  .strict();

export const capabilityGroupSchema = z
  .object({
    id: durableIdSchema,
    label: z.string().trim().min(1).max(120),
    items: z.array(capabilityItemSchema).min(1).max(50),
  })
  .strict();

export const voicingCategorySchema = z
  .object({
    id: durableIdSchema,
    label: z.string().trim().min(1).max(120),
  })
  .strict();

export const songsManifestSchema = z
  .object({
    version: z.literal(1),
    title: z.string().trim().min(1).max(SONGS_TITLE_MAX_LENGTH).optional(),
    capabilities: z.array(capabilityGroupSchema).min(1).max(20).optional(),
    voicing_categories: z.array(voicingCategorySchema).max(50).optional(),
    pdf_dir: z
      .string()
      .trim()
      .refine(isSafeRelativePath, 'pdf_dir must be a relative path with no leading "/" or ".."')
      .optional(),
  })
  .strict();

export type SongsManifestParseResult =
  { ok: true; manifest: SongsManifest; warnings: string[] } | ManifestFailure;

function cloneDefaultCapabilities(): SongsCapabilityGroup[] {
  return DEFAULT_SONGS_CAPABILITIES.map((group) => ({
    ...group,
    items: group.items.map((item) => ({ ...item })),
  }));
}

function cloneDefaultCategories(): SongsVoicingCategory[] {
  return DEFAULT_VOICING_CATEGORIES.map((category) => ({ ...category }));
}

/** Parse and validate `songs.yaml`. Never throws. */
export function parseSongsManifest(content: string): SongsManifestParseResult {
  let raw: unknown;
  try {
    raw = parseYaml(content);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'YAML syntax error';
    return manifestFailure('SONGS_MANIFEST_INVALID', SONGS_MANIFEST_FILENAME, [message]);
  }

  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return manifestFailure('SONGS_MANIFEST_INVALID', SONGS_MANIFEST_FILENAME, [
      'manifest must be a YAML mapping',
    ]);
  }

  const parsed = songsManifestSchema.safeParse(raw);
  if (!parsed.success) {
    const errors = parsed.error.issues.map(
      (issue) =>
        `${issue.path.length > 0 ? `${issue.path.map(String).join('.')}: ` : ''}${issue.message}`
    );
    return manifestFailure('SONGS_MANIFEST_INVALID', SONGS_MANIFEST_FILENAME, errors);
  }

  const data = parsed.data;
  const capabilities = data.capabilities ?? cloneDefaultCapabilities();
  const voicingCategories = data.voicing_categories ?? cloneDefaultCategories();
  const errors: string[] = [];
  const warnings: string[] = [];

  const groupIds = new Set<string>();
  const itemIds = new Set<string>();
  for (const group of capabilities) {
    if (groupIds.has(group.id)) {
      errors.push(`capabilities: duplicate group id "${group.id}"`);
    }
    groupIds.add(group.id);
    for (const item of group.items) {
      if (itemIds.has(item.id)) {
        errors.push(`capabilities.${group.id}: duplicate item id "${item.id}"`);
      }
      itemIds.add(item.id);
      if (item.kind === 'counter' && item.target === undefined) {
        warnings.push(
          `capabilities.${group.id}.${item.id}: counter item has no target (defaults to 1)`
        );
      }
    }
  }

  const categoryIds = new Set<string>();
  for (const category of voicingCategories) {
    if (categoryIds.has(category.id)) {
      errors.push(`voicing_categories: duplicate category id "${category.id}"`);
    }
    categoryIds.add(category.id);
  }

  if (errors.length > 0) {
    return manifestFailure('SONGS_MANIFEST_INVALID', SONGS_MANIFEST_FILENAME, errors);
  }

  const manifest: SongsManifest = {
    version: 1,
    ...(data.title !== undefined ? { title: data.title } : {}),
    capabilities,
    voicing_categories: voicingCategories,
    pdf_dir: data.pdf_dir ?? SONGS_DEFAULT_PDF_DIR,
  };
  return { ok: true, manifest, warnings };
}

/** Map a `0..1` capability group ratio to its 5 stepped completion levels. */
export function capabilityStepForRatio(ratio: number): CapabilityStep {
  if (ratio <= 0) return 'empty';
  if (ratio < 0.35) return 'started';
  if (ratio < 0.65) return 'midway';
  if (ratio < 1) return 'nearly';
  return 'complete';
}

/** Compute stepped completion ratios for each configured capability group. */
export function computeCapabilityProgress(
  groups: readonly SongsCapabilityGroup[],
  state?: SongCapabilitiesState
): SongCapabilityGroupProgress[] {
  const completed = new Set(state?.completed ?? []);
  const counters = state?.counters ?? {};

  return groups.map((group) => {
    let sum = 0;
    let completedCount = 0;
    for (const item of group.items) {
      if (item.kind === 'counter') {
        const target = Math.max(1, item.target ?? 1);
        const count = Math.max(0, counters[item.id] ?? 0);
        const itemRatio = Math.min(1, count / target);
        sum += itemRatio;
        if (count >= target) completedCount += 1;
      } else if (completed.has(item.id)) {
        sum += 1;
        completedCount += 1;
      }
    }
    const totalCount = group.items.length;
    const ratio = totalCount === 0 ? 0 : sum / totalCount;
    return {
      id: group.id,
      label: group.label,
      ratio,
      step: capabilityStepForRatio(ratio),
      completedCount,
      totalCount,
    };
  });
}
