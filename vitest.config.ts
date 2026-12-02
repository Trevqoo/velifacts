import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 45000,
    hookTimeout: 30000,
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    fileParallelism: false,
  },
  resolve: {
    alias: {
      '@aua/shared': path.resolve(__dirname, 'packages/shared/src/index.ts'),
    },
  },
});
