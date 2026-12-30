import { join } from 'node:path';
import type { Plugin } from 'vite';
import type { Api } from './app.ts';

/** `npm run dev` and `vite preview` answer `/api` themselves, so that one command is enough. The server is not loaded and the database not touched before the game asks for it: without one everything but accounts works. */
export function api(): Plugin {
  const start = (server: { middlewares: { use(f: (req: never, res: never, next: (e?: unknown) => void) => void): unknown }; httpServer: { on(e: 'close', f: () => void): unknown } | null }): void => {
    let a: Promise<Api> | null = null; const load = async (): Promise<Api> => { const { runnerImport } = await import('vite'), { module } = await runnerImport<typeof import('./app.ts')>(join(import.meta.dirname, 'app.ts')); return new module.Api(); };
    server.httpServer?.on('close', () => void a?.then(q => q.stop()));
    server.middlewares.use((req, res, next) => { if (!/^\/api(\/|\?|$)/.test((req as { url: string }).url)) { next(); return; } (a ??= load()).then(q => q.handle(req, res)).then(done => { if (!done) next(); }, next); });
  };
  return { name: 'grus-api', configureServer: s => start(s as never), configurePreviewServer: s => start(s as never) };
}
