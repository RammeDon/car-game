import { execSync } from 'node:child_process';
import type { HtmlTagDescriptor } from 'vite';
import { defineConfig } from 'vitest/config';
import { env } from './server/config.ts';
import { api } from './server/vite.ts';
/** Shown on the options screen, so that everybody knows which state is being tried. */
const version = (() => { try { return execSync('git log -1 --format="%h, %cd" --date=format:"%Y-%m-%d %H:%M"', { cwd: import.meta.dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return 'unknown'; } })();
/** Chat programs want the whole address of the picture they show beside a link, and only whoever puts the game online knows it. */
const site = env('SITE_URL')?.replace(/\/+$/, ''), meta = (property: string, content: string): HtmlTagDescriptor => ({ tag: 'meta', attrs: { [property.startsWith('og:') ? 'property' : 'name']: property, content }, injectTo: 'head' });
const card = { name: 'grus-card', transformIndexHtml: () => site ? [meta('og:url', `${site}/`), meta('og:image', `${site}/card.jpg`), meta('og:image:width', '1200'), meta('og:image:height', '630'), meta('twitter:card', 'summary_large_image')] : [] };
export default defineConfig({
  define: { __VERSION__: JSON.stringify(version) },
  plugins: [api(), card],
  server: { port: 5173, strictPort: false },
  build: { target: 'esnext', chunkSizeWarningLimit: 4000 },
  test: { testTimeout: 60_000, hookTimeout: 60_000, exclude: ['**/node_modules/**', '.claude/**'] }, // other working copies of the project have their own tests
  optimizeDeps: { exclude: [] },
});
