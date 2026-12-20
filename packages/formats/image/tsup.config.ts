import { splitPackage } from '../../../tooling/tsup';

// `format` is the format descriptor: it defines nothing and loads `preview` or
// `editor`. `worker` is the editor's worker, which `src/worker/start.ts` names
// and the editor's entry starts (see "Workers" in the root README).
//
// Splitting is on so the descriptor's `import('./preview/index')` and
// `import('./editor/index')` stay dynamic imports of `preview.js` and
// `editor.js`, the same files as the `./preview` and `./editor` entries, rather
// than copies inlined into `format.js`; the entries share one copy of what they
// have in common. Split files go to dist/chunks/, which package.json lists in
// `sideEffects`: an element's `defineElement` can land in a chunk, and a bundler
// drops a chunk it believes has none.
export default splitPackage({
  entry: {
    index: 'src/index.ts',
    preview: 'src/preview/index.ts',
    editor: 'src/editor/index.ts',
    format: 'src/format.ts',
    worker: 'src/worker/worker.ts',
  },
});
