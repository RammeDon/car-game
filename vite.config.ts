import { defineConfig } from 'vitest/config';
export default defineConfig({
  server: { port: 5173, strictPort: false },
  build: { target: 'esnext', chunkSizeWarningLimit: 4000 },
  test: { testTimeout: 60_000, hookTimeout: 60_000, exclude: ['**/node_modules/**', '.claude/**'] }, // other working copies of the project have their own tests
  optimizeDeps: { exclude: [] },
});
