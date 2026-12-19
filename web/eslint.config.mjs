import globals from 'globals';
export default [
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node, THREE: 'readonly' },
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['warn', { args: 'none', varsIgnorePattern: '^_' }],
      'no-dupe-keys': 'error',
      'no-dupe-args': 'error',
      'no-unreachable': 'error',
      'no-const-assign': 'error',
      'no-self-assign': 'error',
      'no-func-assign': 'error',
      'no-redeclare': 'error',
      'no-cond-assign': 'warn',
      'no-sparse-arrays': 'warn',
    },
  },
  { ignores: ['node_modules/**', 'public/vendor/**'] },
];
