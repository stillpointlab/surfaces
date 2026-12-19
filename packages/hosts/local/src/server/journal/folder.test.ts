// Where the journal's folders go, on each system, from the platform and the
// environment given: no system's own is read.

import { describe, expect, it } from 'vitest';

import { journalParent } from './folder';

describe('journalParent', () => {
  it.each<[string, NodeJS.Platform, Record<string, string>, string, string]>([
    [
      'Linux with XDG_CACHE_HOME',
      'linux',
      { XDG_CACHE_HOME: '/var/cache/ana' },
      '/home/ana',
      '/var/cache/ana/surfaces',
    ],
    ['Linux without it', 'linux', {}, '/home/ana', '/home/ana/.cache/surfaces'],
    [
      'Linux with an empty one',
      'linux',
      { XDG_CACHE_HOME: '' },
      '/home/ana',
      '/home/ana/.cache/surfaces',
    ],
    [
      'Linux with a relative one, which XDG passes over',
      'linux',
      { XDG_CACHE_HOME: 'cache' },
      '/home/ana',
      '/home/ana/.cache/surfaces',
    ],
    ['another Unix', 'freebsd', {}, '/home/ana', '/home/ana/.cache/surfaces'],
    [
      'a Mac',
      'darwin',
      { XDG_CACHE_HOME: '/elsewhere' },
      '/Users/ana',
      '/Users/ana/Library/Caches/surfaces',
    ],
    [
      'Windows with LOCALAPPDATA',
      'win32',
      { LOCALAPPDATA: 'D:\\Profiles\\ana\\AppData\\Local' },
      'C:\\Users\\ana',
      'D:\\Profiles\\ana\\AppData\\Local\\surfaces\\Cache',
    ],
    [
      'Windows without it',
      'win32',
      {},
      'C:\\Users\\ana',
      'C:\\Users\\ana\\AppData\\Local\\surfaces\\Cache',
    ],
  ])('%s', (_what, platform, env, home, expected) => {
    expect(journalParent(platform, env, home)).toBe(expected);
  });
});
