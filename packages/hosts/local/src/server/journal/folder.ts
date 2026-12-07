// Where the journal's folders go: the person's cache folder, by the platform's
// own rule, so a file kept by link is outside the served folder and git never
// sees it. One pure function of the platform and the environment, so the three
// systems are tested here; the host has been run on Linux alone.
//
// - Linux (and any other Unix): `$XDG_CACHE_HOME/surfaces`, or
//   `~/.cache/surfaces` when it is not set (or not an absolute path, which the
//   XDG rules say to pass over).
// - A Mac: `~/Library/Caches/surfaces`.
// - Windows: `%LOCALAPPDATA%\surfaces\Cache`, or `AppData\Local\surfaces\Cache`
//   under the person's profile when it is not set.
//
// A run's own folder is made inside it (`port.ts`, `keepIn`).

import { posix, win32 } from 'node:path';

/** The folder that holds the journal's folders, for `platform` with `env` and the person's `home`. */
export function journalParent(
  platform: NodeJS.Platform,
  env: Readonly<Record<string, string | undefined>>,
  home: string
): string {
  if (platform === 'win32') {
    const local = env.LOCALAPPDATA;
    return local
      ? win32.join(local, 'surfaces', 'Cache')
      : win32.join(home, 'AppData', 'Local', 'surfaces', 'Cache');
  }
  if (platform === 'darwin') return posix.join(home, 'Library', 'Caches', 'surfaces');
  const cache = env.XDG_CACHE_HOME;
  return cache && posix.isAbsolute(cache)
    ? posix.join(cache, 'surfaces')
    : posix.join(home, '.cache', 'surfaces');
}
