import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    swc.vite({
      module: { type: 'es6' },
    }),
  ],
  test: {
    globals: false,
    environment: 'node',
    include: ['test/**/*.spec.ts'],
    // Several files sign in as the same seeded owner and would end each other's sessions.
    fileParallelism: false,
  },
});
