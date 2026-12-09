import js from '@eslint/js';
import globals from 'globals';
import prettier from 'eslint-config-prettier';
import svelte from 'eslint-plugin-svelte';
import svelteParser from 'svelte-eslint-parser';
import tseslint from 'typescript-eslint';

/** Builds a "no import from these layers" rule for a source folder. */
function forbidLayers(layers) {
  return {
    'no-restricted-imports': [
      'error',
      {
        patterns: layers.map((layer) => ({
          regex: `(^|/)${layer}(/|$)`,
          message: `This layer must not depend on "${layer}" (see Architecture in CLAUDE.md).`,
        })),
      },
    ],
  };
}

export default tseslint.config(
  { ignores: ['dist', 'node_modules'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...svelte.configs['flat/recommended'],
  prettier,
  ...svelte.configs['flat/prettier'],
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: { '@typescript-eslint/no-explicit-any': 'error' },
  },
  {
    // `.svelte.ts` files use runes: they go through the Svelte parser too.
    files: ['**/*.svelte', '**/*.svelte.ts'],
    languageOptions: {
      parser: svelteParser,
      parserOptions: { parser: tseslint.parser },
    },
  },
  // engine imports nothing else from the project; net only depends on engine.
  { files: ['src/engine/**'], rules: forbidLayers(['net', 'ui', 'i18n']) },
  { files: ['src/net/**'], rules: forbidLayers(['ui', 'i18n']) },
);
