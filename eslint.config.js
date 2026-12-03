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

// Offline means offline: no hard-coded remote URLs in runtime code, in plain or template strings.
const NO_REMOTE_URLS = [
  { selector: 'Literal[value=/^(https?|wss?):\\/\\//i]', message: 'No remote URLs at runtime (offline game).' },
  { selector: 'TemplateElement[value.raw=/(https?|wss?):\\/\\//i]', message: 'No remote URLs at runtime (offline game).' },
];

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'public/**', 'docs/**', 'art/**', 'coverage/**', 'src/content/generated/**', 'playwright-report/**', 'test-results/**', 'dev-dist/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'off',
      'no-restricted-syntax': ['error', ...NO_REMOTE_URLS],
    },
  },
  {
    files: ['src/core/**', 'src/content/**'],
    rules: {
      'no-restricted-imports': ['error', PURE_BANNED],
      'no-restricted-syntax': [
        'error',
        ...NO_REMOTE_URLS,
        // import('phaser'), import('../app/…'): pure layers never load modules at run time.
        { selector: 'ImportExpression', message: 'src/core and src/content must stay pure (no dynamic import).' },
      ],
      'no-restricted-globals': ['error', 'window', 'document', 'performance', 'navigator', 'localStorage', 'Date', 'globalThis', 'self'],
      'no-restricted-properties': ['error', { object: 'Math', property: 'random', message: 'Core is deterministic.' }],
    },
  },
  {
    files: ['tools/**', 'tests/**', '*.config.*'],
    rules: { 'no-restricted-syntax': 'off' },
  },
);
