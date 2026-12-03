import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

const PURE_BANNED = {
  paths: [
    { name: 'phaser', message: 'src/core and src/content must stay pure (no Phaser).' },
    { name: 'preact', message: 'src/core and src/content must stay pure (no Preact).' },
    { name: 'preact/hooks', message: 'src/core and src/content must stay pure (no Preact).' },
  ],
  patterns: [
    { group: ['**/presentation/**', '**/systems/**', '**/storage/**', '**/offline/**', '**/app/**'], message: 'Pure layers may not import the shell.' },
  ],
};

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'public/**', 'docs/**', 'art/**', 'coverage/**', 'src/content/generated/**', 'playwright-report/**', 'test-results/**', 'dev-dist/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'off',
      // Offline means offline: no hard-coded remote URLs in runtime code.
      'no-restricted-syntax': [
        'error',
        { selector: "Literal[value=/^https?:\\/\\//]", message: 'No remote URLs at runtime (offline game).' },
      ],
    },
  },
  {
    files: ['src/core/**', 'src/content/**'],
    rules: {
      'no-restricted-imports': ['error', PURE_BANNED],
      'no-restricted-globals': ['error', 'window', 'document', 'performance', 'navigator', 'localStorage', 'Date'],
      'no-restricted-properties': ['error', { object: 'Math', property: 'random', message: 'Core is deterministic.' }],
    },
  },
  {
    files: ['tools/**', 'tests/**', '*.config.*'],
    rules: { 'no-restricted-syntax': 'off' },
  },
);
