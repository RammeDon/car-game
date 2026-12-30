import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, sep } from 'node:path';
import { createGzip } from 'node:zlib';

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.webm': 'audio/webm', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.wav': 'audio/wav', '.glb': 'model/gltf-binary' };
const PACKS = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt', '.wasm']);

/** Hands out the finished game. Songs are asked for in pieces, so ranges have to work. */
export async function file(folder: string, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const end = (status: number, text = ''): void => { res.statusCode = status; res.end(text); };
  if (req.method !== 'GET' && req.method !== 'HEAD') { end(405); return; }
  let path: string; try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://game').pathname); } catch { end(400); return; }
  if (path.endsWith('/')) path += 'index.html';
  const at = join(folder, path); if (path.includes('\0') || !at.startsWith(folder + sep) || /(^|[\\/])\./.test(path)) { end(404, 'Not found'); return; }
  const s = await stat(at).catch(() => null); if (!s?.isFile()) { end(404, 'Not found'); return; }
  const kind = extname(at).toLowerCase(), tag = `W/"${s.size.toString(36)}-${Math.floor(s.mtimeMs).toString(36)}"`;
  res.setHeader('Content-Type', TYPES[kind] ?? 'application/octet-stream'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin'); res.setHeader('ETag', tag);
  // Only what the build has named after its content may stay for good
  res.setHeader('Cache-Control', kind === '.html' ? 'no-cache' : /^\/assets\/[^/]+-[\w-]{8}\.\w+$/.test(path) ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');
  if (req.headers['if-none-match'] === tag) { end(304); return; }
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? ''); let from = 0, to = s.size - 1;
  if (r && (r[1] || r[2])) {
    if (r[1]) { from = Number(r[1]); if (r[2]) to = Math.min(to, Number(r[2])); } else from = Math.max(0, s.size - Number(r[2]));
    if (from > to) { res.setHeader('Content-Range', `bytes */${s.size}`); end(416); return; }
    res.statusCode = 206; res.setHeader('Content-Range', `bytes ${from}-${to}/${s.size}`);
  }
  const pack = !r && PACKS.has(kind) && s.size > 1000 && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));
  if (PACKS.has(kind)) res.setHeader('Vary', 'Accept-Encoding'); if (pack) res.setHeader('Content-Encoding', 'gzip'); else { res.setHeader('Accept-Ranges', 'bytes'); res.setHeader('Content-Length', s.size ? to - from + 1 : 0); }
  if (req.method === 'HEAD' || !s.size) { res.end(); return; }
  const read = createReadStream(at, { start: from, end: to }), fail = (): void => { res.destroy(); }; read.on('error', fail); res.on('close', () => read.destroy());
  if (pack) read.pipe(createGzip({ level: 6 })).on('error', fail).pipe(res); else read.pipe(res);
}
