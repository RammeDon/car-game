import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** The folder of the project, wherever the server was started from. */
export const ROOT = join(import.meta.dirname, '..');
let read = false;
/** Settings come from the environment, or from `.env` beside package.json. What is set in the environment wins. */
export function env(key: string): string | undefined {
  if (!read) { read = true; const file = join(ROOT, '.env'); if (existsSync(file)) process.loadEnvFile(file); }
  return process.env[key] || undefined;
}
/** Where the database is. A password may be left out here and stand in ~/.pgpass instead. */
export const databaseUrl = (): string => env('DATABASE_URL') ?? 'postgres://localhost:5432/grus';
/** Behind a proxy such as nginx or Caddy, which tells the address and the protocol of the visitor. Never switch this on without one: anybody could claim any address. */
export const behindProxy = (): boolean => env('TRUST_PROXY') === '1';
/** A word that only our own proxy (api/grus.ts or deploy/worker.ts) and this server know. With it set, the API answers nobody else, and believes that proxy about the visitor's address. */
export const proxySecret = (): string | undefined => env('PROXY_SECRET')?.trim() || undefined;
/** The files of the game come from somewhere else: serve the API and nothing more. */
export const apiOnly = (): boolean => env('API_ONLY') === '1';

/** A public API host must never silently become an unprotected standalone server. */
export function validateHost(): void {
  if (apiOnly() && (!proxySecret() || !env('DATABASE_URL')?.trim()))
    throw new Error('API_ONLY=1 requires both PROXY_SECRET and DATABASE_URL.');
}
