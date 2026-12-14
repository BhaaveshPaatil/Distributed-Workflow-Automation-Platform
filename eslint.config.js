import js from '@eslint/js';
import ts from 'typescript-eslint';
export default [
  { ignores: ['**/dist/**', '**/coverage/**', '**/.next/**', '**/build/**'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  { rules: { 'no-eval': 'error', 'no-new-func': 'error' } },
];
