import root from '../../eslint.config.mjs';

export default [
  ...root,
  { ignores: ['next-env.d.ts', '*.config.*'] },
  // TypeScript already reports undefined names, and knows the browser globals.
  { files: ['**/*.ts', '**/*.tsx'], rules: { 'no-undef': 'off' } },
];
