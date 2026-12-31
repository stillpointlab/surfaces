import { splitPackage } from '../../../tooling/tsup';

// Eight entries matching inventory/tasks: `.` is the core, `./types` and
// `./paths` carry no zod or runtime parser, `./meta` imports only
// `defaultFolder.ts`, `./create` carries the form's shared checks, `./element`
// registers the songs view element, `./create-element` registers
// `<spl-songs-create>`, and `./shell` registers `<spl-songs-app>`.
export default splitPackage({
  entry: {
    index: 'src/index.ts',
    types: 'src/types.ts',
    paths: 'src/paths.ts',
    meta: 'src/meta.ts',
    create: 'src/createRules.ts',
    element: 'src/element/index.ts',
    'create-element': 'src/element/create.ts',
    shell: 'src/shell/index.ts',
  },
});
