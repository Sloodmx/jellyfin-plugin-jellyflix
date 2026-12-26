import globals from 'globals';

export default [
  {
    ignores: [
      '**/node_modules/**',
      'out/**',
      'TestResults/**',
      'src/**/obj/**',
      'src/**/bin/**',
      'tests/**/obj/**',
      'tests/**/bin/**',
      'tests/visual/**',
    ],
  },
  {
    files: ['src/Jellyfin.Plugin.Jellyflix/Web/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'script',
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      'no-redeclare': 'error',
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['scripts/**/*.mjs', 'tests/js/**/*.mjs', 'eslint.config.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'no-redeclare': 'error',
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }],
    },
  },
];
