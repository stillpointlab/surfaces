import { splitPackage } from '../../../tooling/tsup';

// Five DOM-free entries matching inventory/tasks: `.` is the core, `./types`
// and `./paths` carry no zod or runtime parser, `./meta` imports only
// `defaultFolder.ts`, and `./create` carries the form's shared checks.
export default splitPackage({
  entry: {
    index: 'src/index.ts',
    types: 'src/types.ts',
    paths: 'src/paths.ts',
    meta: 'src/meta.ts',
    create: 'src/createRules.ts',
  },
});
