import { defineConfig } from 'vitest/config';

/** The tests that need no database. Those that do have a config of their own in `test-database/`. */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
