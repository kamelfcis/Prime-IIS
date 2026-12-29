import { defineConfig } from 'vitest/config';

// Tests against real services. They need secrets, so they run in their own workflow.
export default defineConfig({
  test: {
    include: ['packages/*/test/*.cloud.ts', 'apps/*/test/*.cloud.ts'],
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
