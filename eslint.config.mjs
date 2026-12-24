/**
 * @license
 *
 * Copyright IBM Corp. 2025, 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FlatCompat } from '@eslint/eslintrc';
import js from '@eslint/js';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';
import { fileURLToPath } from 'url';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
  recommendedConfig: js.configs.recommended,
});

// A relative import names the file it loads, so the `.d.ts` files TypeScript
// emits resolve for hosts on `moduleResolution: node16`. `\u002F` is `/`, which
// a selector's regex can't hold.
const relativeWithoutFile =
  '/^\\.{1,2}(\\u002F(?![^?]*\\.(js|mjs|cjs|json|css|scss|svg|png)(\\?.*)?$).*)?$/';
const explicitRelativeImports = [
  `ImportDeclaration > Literal.source[value=${relativeWithoutFile}]`,
  `ExportNamedDeclaration > Literal.source[value=${relativeWithoutFile}]`,
  `ExportAllDeclaration > Literal.source[value=${relativeWithoutFile}]`,
  `ImportExpression > Literal.source[value=${relativeWithoutFile}]`,
  `TSImportType > TSLiteralType > Literal[value=${relativeWithoutFile}]`,
  `TSImportType > Literal[value=${relativeWithoutFile}]`,
  `CallExpression[callee.object.name='vi'][callee.property.name=/^(mock|doMock|unmock|doUnmock|importActual|importMock)$/] > Literal.arguments:first-child[value=${relativeWithoutFile}]`,
].map((selector) => ({
  selector,
  message:
    "Name the file: './x.js' for x.ts or x.tsx, './dir/index.js' for a folder. `npm run repair:import-extensions` rewrites these in @carbon/ai-chat; elsewhere, add `-- <path>`.",
}));

/** @type {import('eslint').Linter.Config[]} */
const config = [
  // Patterns carried over from .eslintignore
  {
    ignores: [
      // package-level generated output directories (match at any workspace depth)
      'packages/*/es/**',
      'packages/*/es-custom/**',
      'packages/*/lib/**',
      'packages/*/dist/**',
      'packages/*/umd/**',
      'packages/*/storybook-static/**',
      'packages/*/storybook-react-static/**',
      // also covers demo/ and examples/* which may emit to dist/
      'demo/*/dist/**',
      'examples/*/dist/**',
      '**/node_modules/**',
      '**/*.snap.js',
      'packages/ai-chat/tasks/rollup.aichat.js',
      // generated output — must not be linted
      '**/custom-elements.json',
      'packages/ai-chat-components/.storybook-react/manifest-wrapper-registry.generated.js',
    ],
  },

  // Base config from eslint-config-carbon (legacy compat) — JS/JSX only
  // TS overrides are handled separately below using @typescript-eslint v8
  ...compat.extends('eslint-config-carbon'),

  {
    languageOptions: {
      parserOptions: {
        // Linting needs JSX syntax, not Carbon's Babel 7 development transforms.
        babelOptions: {
          babelrc: false,
          configFile: false,
          presets: ['@babel/preset-react'],
        },
      },
    },
  },

  // TypeScript files: use @typescript-eslint v8 (ESLint 9 compatible)
  // This replaces the legacy TS override that eslint-config-carbon carries.
  {
    files: ['**/*.ts', '**/*.tsx'],
    plugins: {
      '@typescript-eslint': tsPlugin,
    },
    languageOptions: {
      parser: tsParser,
    },
    rules: {
      ...tsPlugin.configs['recommended'].rules,
      // Replicate the overrides from the legacy eslint-config-carbon react.js
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          args: 'after-used',
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/no-empty-function': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/ban-ts-comment': 'off',
      // These patterns are intentional in this codebase:
      // - interface merging is used for the Lit mixin / web-component pattern
      // - `string & {}` and empty extends are used deliberately for type-level docs
      '@typescript-eslint/no-unsafe-declaration-merging': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
    },
  },

  // JS files: extend no-unused-vars to also ignore _-prefixed caught errors
  {
    files: ['**/*.js', '**/*.cjs', '**/*.mjs'],
    rules: {
      'no-unused-vars': [
        'error',
        {
          args: 'after-used',
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
    },
  },

  // Repo-wide rule overrides
  {
    settings: {
      jsdoc: {
        // Prevent the jsdoc plugin from recommending replacement of @typeParam
        // with @template. @typeParam is the TypeDoc standard used throughout
        // the codebase; it is registered as a valid tag via definedTags below.
        structuredTags: {
          eventOwner: { type: true },
          slotNameProtocol: { type: true },
          slotOwner: { type: true },
        },
        tagNamePreference: {
          typeParam: 'typeParam',
        },
      },
    },
    rules: {
      'no-warning-comments': [
        'error',
        {
          terms: ['Made with Bob'],
          location: 'anywhere',
        },
      ],
      'jsdoc/check-tag-names': [
        'error',
        {
          definedTags: [
            'attr',
            'category',
            'element',
            'eventOwner',
            'eventProtocol',
            'reactHostProtocol',
            'slotNameProtocol',
            'slotOwner',
            'experimental',
            'typeParam',
            'template',
            'inheritDoc',
            'hidden',
            'ignore',
            'internal',
            'override',
            'packageDocumentation',
            'public',
            'protected',
            'private',
            'readonly',
            'sealed',
            'showCategories',
            'slot',
            'virtual',
          ],
        },
      ],
    },
  },

  // React wrappers read their tag from the element class, so a wrapper can't
  // drift from the tag the class registers, prefixed builds included.
  // Flat config replaces a rule's options rather than merging them, so the
  // import selectors join this block instead of getting their own.
  {
    files: ['packages/*/src/**/*.ts', 'packages/*/src/**/*.tsx'],
    ignores: ['**/__tests__/**', '**/__stories__/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.name='createComponent'] Property[key.name='tagName'] > :matches(Literal, TemplateLiteral)",
          message:
            'Set tagName from the wrapped class, as `tagName: ElementClass.is`, not a string.',
        },
        ...explicitRelativeImports,
      ],
    },
  },

  // The @carbon/ai-chat files the block above skips. Its tests call
  // createComponent with a string tag, so only the import selectors apply.
  {
    files: [
      'packages/ai-chat/src/**/__tests__/**/*.{ts,tsx}',
      'packages/ai-chat/tests/**/*.{ts,tsx}',
      'packages/ai-chat/*.{ts,mts}',
    ],
    rules: { 'no-restricted-syntax': ['error', ...explicitRelativeImports] },
  },

  // Test-file overrides
  {
    files: [
      '**/__tests__/**/*.ts',
      '**/__tests__/**/*.tsx',
      '**/*.test.ts',
      '**/*.test.tsx',
      '**/*.spec.ts',
      '**/*.spec.tsx',
    ],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      // Web-component tests use expect(...) as a statement; @typescript-eslint
      // v8 recommended enables no-unused-expressions which rejects this pattern.
      '@typescript-eslint/no-unused-expressions': 'off',
    },
  },
];

export default config;
