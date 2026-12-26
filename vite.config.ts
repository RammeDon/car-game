import { execSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';
import { api } from './server/vite.ts';
/** Shown on the options screen, so that everybody knows which state is being tried. */
const version = (() => { try { return execSync('git log -1 --format="%h, %cd" --date=format:"%Y-%m-%d %H:%M"', { cwd: import.meta.dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return 'unknown'; } })();
export default defineConfig({
  define: { __VERSION__: JSON.stringify(version) },
  plugins: [api()],
  server: { port: 5173, strictPort: false },
  build: { target: 'esnext', chunkSizeWarningLimit: 4000 },
  test: { testTimeout: 60_000, hookTimeout: 60_000, exclude: ['**/node_modules/**', '.claude/**'] }, // other working copies of the project have their own tests
  optimizeDeps: { exclude: [] },
});
