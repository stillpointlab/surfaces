/**
 * Append-only practice session log (`log/sessions.jsonl`) parser and appender.
 * Never rewrites prior lines; malformed lines emit structured warnings rather
 * than throwing.
 */
import { z } from 'zod';

import { lineBreakOf } from './yamlRewrite.js';

import type { PracticeSessionEntry } from './types.js';

export const practiceSessionEntrySchema = z
  .object({
    date: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD'),
    type: z.enum(['song', 'drill', 'lick']),
    item: z.string().trim().min(1).max(300),
    song_id: z.string().trim().min(1).max(100).optional(),
    details: z.string().max(1000),
    bpm: z.number().finite().positive().max(400).optional(),
    rhythm: z.string().trim().min(1).max(120).optional(),
    mins: z.number().int().positive().max(1440),
    fluency: z.enum(['sticky', 'connecting', 'fluid']).optional(),
  })
  .strict();

export interface SessionLogParseResult {
  entries: PracticeSessionEntry[];
  warnings: string[];
}

/** Parse `log/sessions.jsonl` line-by-line, collecting warnings for bad lines. */
export function parseSessionLog(content: string): SessionLogParseResult {
  const entries: PracticeSessionEntry[] = [];
  const warnings: string[] = [];
  const lines = content.split(/\r\n|\r|\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (line === '') continue;
    let raw: unknown;
    try {
      raw = JSON.parse(line);
    } catch {
      warnings.push(`log/sessions.jsonl:${i + 1}: invalid JSON`);
      continue;
    }
    const parsed = practiceSessionEntrySchema.safeParse(raw);
    if (!parsed.success) {
      const msg = parsed.error.issues
        .map((issue) => `${issue.path.map(String).join('.')}: ${issue.message}`)
        .join('; ');
      warnings.push(`log/sessions.jsonl:${i + 1}: ${msg}`);
      continue;
    }
    entries.push(parsed.data);
  }

  return { entries, warnings };
}

/**
 * Append one validated practice entry to `log/sessions.jsonl` without altering
 * any prior line. Preserves CRLF vs LF and presence/absence of a final newline.
 */
export function appendSessionLogLine(
  existingContent: string | null,
  entry: PracticeSessionEntry
): string {
  const serialized = JSON.stringify(entry);
  if (existingContent === null || existingContent === '') {
    return `${serialized}\n`;
  }
  const eol = lineBreakOf(existingContent);
  const endsWithBreak = /(\r\n|\r|\n)$/.test(existingContent);
  if (endsWithBreak) {
    return `${existingContent}${serialized}${eol}`;
  }
  return `${existingContent}${eol}${serialized}`;
}
