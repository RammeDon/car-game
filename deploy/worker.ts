/**
 * The game on Cloudflare. The files of `dist` go out by themselves; only `/api` and the songs come through here. `/api` is passed on to the Node server, wherever that runs.
 * So the browser knows one address: the session cookie works as it is, and no other page can use the API.
 */
interface Env { /** Where the API runs, https://… */ API_ORIGIN?: string; /** The same word as in the environment of the API. */ PROXY_SECRET?: string; ASSETS: { fetch(r: Request): Promise<Response> } }

const sorry = (status: number, error: string): Response => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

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
    if (!env.API_ORIGIN || !env.PROXY_SECRET) return sorry(503, 'Accounts and leaderboards are not set up here yet.');
    const headers = new Headers(req.headers); headers.delete('host');
    // Cloudflare replaces the visitor's address on the way to another site. Whoever knows the word is believed about it, see server/config.ts
    headers.set('X-Grus-Proxy', env.PROXY_SECRET); headers.set('X-Grus-Ip', req.headers.get('CF-Connecting-IP') ?? '');
    try {
      const r = await fetch(new URL(url.pathname + url.search, env.API_ORIGIN), { method: req.method, headers, body: req.method === 'GET' || req.method === 'HEAD' ? null : req.body, redirect: 'manual', duplex: 'half' /* only Node, which runs the tests, wants to be told */ } as RequestInit);
      // A host that is still waking up answers with a page of its own, whatever its status. The API itself never sends one
      const kind = r.headers.get('content-type') ?? ''; return /html/.test(kind) || r.status >= 500 && !/json/.test(kind) ? sorry(503, 'The server is starting. Try again in a moment.') : r;
    } catch { return sorry(503, 'The server cannot be reached. Try again in a moment.'); }
  },
};
