// The storage port suite over a port the journal makes: the journal changes
// nothing a writer can see. Once over the memory port, and once over the node
// port in a committed repository, with git's index.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createMemoryPort } from '@stillpointlab/common-format/host';
import { describeStoragePort } from '@stillpointlab/common-format/testing/host';
import { afterEach } from 'vitest';

import { createNodePort } from '../port';
import { git, gitEnv, tempFolder, writeFiles } from '../test-support';

import { createJournal } from './journal';

const folders: ReturnType<typeof tempFolder>[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) folder.cleanup();
});

// Where the suite reads a file's bytes: the memory port, or the folder, under the journal's port.
const readers = new WeakMap<object, (path: string) => Uint8Array | null>();
const bytes = (port: object, path: string) => readers.get(port)!(path);

describeStoragePort(
  'the journal over the memory port',
  (files) => {
    const memory = createMemoryPort(files);
    const port = createJournal({ port: memory }).port('A step');
    readers.set(port, (path) => memory.bytes(path));
    return port;
  },
  { bytes }
);

describeStoragePort(
  'the journal over the node port',
  (files) => {
    const folder = tempFolder();
    folders.push(folder);
    const env = gitEnv(folder.path);
    const root = join(folder.path, 'repository');
    writeFiles(root, files);
    git(folder.path, env, 'init', '-q', root);
    git(root, env, 'add', '-A');
    git(root, env, 'commit', '-q', '--allow-empty', '-m', 'the files as made');
    const port = createNodePort({ root, env, warn: () => undefined });
    const journaled = createJournal({ port, index: port.index }).port('A step');
    readers.set(journaled, (path) => {
      try {
        return readFileSync(join(root, path));
      } catch {
        return null;
      }
    });
    return journaled;
  },
  { bytes }
);
