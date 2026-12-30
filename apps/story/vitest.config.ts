import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: {
    environment: 'node',
    setupFiles: ['@visual-flow/story-maps/testing', './src/testing/web-socket.ts'],
    include: ['src/**/*.test.ts'],
  },
});
