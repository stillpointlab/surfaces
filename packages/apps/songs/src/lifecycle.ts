/**
 * The songs app lifecycle (the app contract's `AppLifecycle`): `songs.yaml`
 * anchors a space; its text scope includes the manifest, library YAML files,
 * `songs/*.yaml`, and `log/sessions.jsonl` (excluding binary PDFs).
 */
import { detectSongsAt, songsScopePaths } from './detection.js';
import { parseSongsManifest } from './manifest.js';
import { SONGS_MANIFEST_FILENAME } from './paths.js';

import type { AppLifecycle } from '@stillpointlab/common-format/app';

export const songsLifecycle: AppLifecycle = {
  manifestName: SONGS_MANIFEST_FILENAME,
  validateAndScope: (content, nodes, manifestPath) => {
    const parsed = parseSongsManifest(content);
    if (!parsed.ok) return parsed;
    const detection = detectSongsAt(manifestPath, nodes, [], parsed.manifest.pdf_dir);
    return {
      ok: true,
      scope: songsScopePaths(detection),
      warnings: parsed.warnings,
    };
  },
  describeInstance: (content) => {
    const parsed = content === null ? null : parseSongsManifest(content);
    return { label: (parsed?.ok ? parsed.manifest.title : undefined) ?? 'Songs' };
  },
};
