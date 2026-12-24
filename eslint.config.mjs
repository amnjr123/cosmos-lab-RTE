import tseslint from 'typescript-eslint';
export default [
  { ignores: ['dist/**', 'node_modules/**', '.tools/**', '.angular/**'] },
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', caughtErrors: 'none' },
      ],
    },
  },
];
