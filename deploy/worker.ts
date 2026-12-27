import { forward } from '../api/grus.ts';

/**
 * The game on Cloudflare. The files of `dist` go out by themselves; only `/api` and the songs come through here. `/api` is passed on to the Node server, wherever that runs.
 * So the browser knows one address: the session cookie works as it is, and no other page can use the API.
 */
interface Env { /** Where the API runs, https://… */ API_ORIGIN?: string; /** The same word as in the environment of the API. */ PROXY_SECRET?: string; ASSETS: { fetch(r: Request): Promise<Response> } }

/** At the finish a song starts in its middle, and a browser can only jump there if it may ask for a part of the file. The store of the files may give the whole one all the same: then it is cut here. */
export async function part(req: Request, whole: Response): Promise<Response> {
  const r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('Range') ?? ''), headers = new Headers(whole.headers), told = Number(whole.headers.get('Content-Length')); headers.set('Accept-Ranges', 'bytes');
  if (whole.status !== 200 || req.method !== 'GET' || !r) return new Response(whole.body, { status: whole.status, headers });
  const all = told && r[1] === '0' && !r[2] ? null : await whole.arrayBuffer(), size = all?.byteLength ?? told; // the whole of it can pass by without being held
  const from = Number(r[1]), to = Math.min(size - 1, r[2] ? Number(r[2]) : size - 1); if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  headers.set('Content-Range', `bytes ${from}-${to}/${size}`); headers.set('Content-Length', String(to - from + 1));
  return new Response(all ? all.slice(from, to + 1) : whole.body, { status: 206, headers });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url); if (url.pathname !== '/api' && !url.pathname.startsWith('/api/')) { const file = await env.ASSETS.fetch(req); return url.pathname.startsWith('/assets/music/') ? part(req, file) : file; }
    return forward(req, env, req.headers.get('CF-Connecting-IP') || 'unknown');
  },
};
