import eslint from '@eslint/js';
import tseslint from '@typescript-eslint/eslint-plugin';
import tsparser from '@typescript-eslint/parser';
import prettier from 'eslint-config-prettier';
// The full plugin loads an unused rule that imports minimatch's removed makeRe API.
import importOrder from 'eslint-plugin-import-x/rules/order';
import globals from 'globals';

// One lint config for every format package. Packages add nothing of their own.
export default [
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      // generated from *.scss by tooling/gen-styles.ts
      '**/*.styles.ts',
      // copied from pdfjs-dist by tooling/gen-pdfjs.ts
      '**/src/preview/pdfjs/**',
      '**/src/worker/pdfjs/**',
    ],
  },
  eslint.configs.recommended,
  {
    files: [
      'packages/common/src/**/*.ts',
      'packages/{components,formats,apps,hosts}/*/{src,dev}/**/*.ts',
      'tooling/**/*.ts',
      '*.config.ts',
      'packages/{components,formats,apps,hosts}/*/*.config.ts',
    ],
    languageOptions: {
      parser: tsparser,
      parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: {
      '@typescript-eslint': tseslint,
      'import-x': { rules: { order: importOrder } },
    },
    rules: {
      // TypeScript itself catches undefined identifiers; the core rule produces
      // false positives on type-only references.
      'no-undef': 'off',
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrors: 'all',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      'import-x/order': [
        'error',
        {
          groups: [
            'builtin',
            'external',
            'internal',
            'parent',
            'sibling',
            'index',
            'object',
            'type',
          ],
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],
    },
  },
  {
    // Components, formats, app elements and shells, and a host's page set markup only through
    // `render` from `@stillpointlab/common-format/html`, whose `html` template escapes every
    // value. Tests may build fixtures however they like. One line is let through by name: the
    // md preview sets its renderer's answer, which is the host's sanitized markup.
    files: [
      'packages/components/*/src/**/*.ts',
      'packages/formats/*/src/**/*.ts',
      'packages/apps/*/src/element/**/*.ts',
      'packages/apps/*/src/shell/**/*.ts',
      'packages/hosts/*/src/client/**/*.ts',
    ],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'AssignmentExpression > MemberExpression.left[property.name=/^(innerHTML|outerHTML)$/]',
          message:
            'Set markup with render(target, html`…`) from @stillpointlab/common-format/html, which escapes every value.',
        },
        {
          selector: "CallExpression > MemberExpression.callee[property.name='insertAdjacentHTML']",
          message:
            'Set markup with render(target, html`…`) from @stillpointlab/common-format/html, which escapes every value.',
        },
      ],
    },
  },
  {
    // A host's page reaches its server through its `HostClient` alone: the HTTP
    // client is the one module that may call `fetch` or open a stream, so a later
    // spec adds a method there rather than a second way to the server.
    files: ['packages/hosts/*/src/client/**/*.ts'],
    ignores: ['packages/hosts/*/src/client/host-client.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...['fetch', 'EventSource', 'WebSocket', 'XMLHttpRequest'].map((name) => ({
          name,
          message: 'Reach the host through its HostClient (src/client/host-client.ts).',
        })),
      ],
      'no-restricted-properties': [
        'error',
        ...['window', 'globalThis', 'self'].flatMap((object) =>
          ['fetch', 'EventSource', 'WebSocket', 'XMLHttpRequest'].map((property) => ({
            object,
            property,
            message: 'Reach the host through its HostClient (src/client/host-client.ts).',
          }))
        ),
        {
          object: 'navigator',
          property: 'sendBeacon',
          message: 'Reach the host through its HostClient (src/client/host-client.ts).',
        },
      ],
    },
  },
  prettier,
];
