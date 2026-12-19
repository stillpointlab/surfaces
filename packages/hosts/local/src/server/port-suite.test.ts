// The storage port suite (`common-format/testing/host`) over the node port: a
// repository in a temporary folder per test, its files committed, so the
// port's statuses are git's. The memory port runs the same suite in `common`.
// The suite's bytes cases read a file's bytes from the disk.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describeStoragePort } from '@stillpointlab/common-format/testing/host';
import { afterEach } from 'vitest';

import { createNodePort } from './port';
import { git, gitEnv, tempFolder, writeFiles } from './test-support';

import type { NodePort } from './port';

const folders: ReturnType<typeof tempFolder>[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) folder.cleanup();
});

describeStoragePort(
  'the node port',
  (files) => {
    const folder = tempFolder();
    folders.push(folder);
    const env = gitEnv(folder.path);
    const root = join(folder.path, 'repository');
    writeFiles(root, files);
    git(folder.path, env, 'init', '-q', root);
    git(root, env, 'add', '-A');
    git(root, env, 'commit', '-q', '--allow-empty', '-m', 'the files as made');
    return createNodePort({ root, env, warn: () => undefined });
  },
  {
    bytes: (port, path) => {
      try {
        return readFileSync(join((port as NodePort).root, path));
      } catch {
        return null;
      }
    },
  }
);
