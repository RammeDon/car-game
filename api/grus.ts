/** Same-origin gateway for Vercel. The game and recordings use the same API on Cloudflare. */
interface Configuration { API_ORIGIN?: string; PROXY_SECRET?: string }
const unavailable = (error: string, status = 503): Response =>
  Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

export async function forward(req: Request, env: Configuration, ip: string, url = new URL(req.url)): Promise<Response> {
  const { API_ORIGIN, PROXY_SECRET } = env;
  if (!API_ORIGIN || !PROXY_SECRET) return unavailable('Accounts and leaderboards are not set up here yet.');
  if (!['GET', 'POST', 'PUT'].includes(req.method)) return unavailable('Unsupported method.', 405);
  if (!/^\/api\/[a-z]+(?:\/[a-z]+)?$/.test(url.pathname)) return unavailable('There is nothing here.', 404);
  try {
    const target = new URL(API_ORIGIN);
    if ((target.protocol !== 'https:' && !(target.protocol === 'http:' && target.hostname === '127.0.0.1'))
        || target.username || target.password || target.pathname !== '/' || target.search || target.hash) {
      return unavailable('The account server address is invalid.');
    }
    target.pathname = url.pathname;
    target.search = url.search;
    // Do not pass deployment protection cookies, authorization headers or client-supplied proxy headers upstream.
    const headers = new Headers({ 'X-Grus-Proxy': PROXY_SECRET, 'X-Grus-Ip': ip });
    for (const key of ['content-type', 'x-grus', 'x-player']) {
      const value = req.headers.get(key);
      if (value) headers.set(key, value);
    }
    const session = req.headers.get('cookie')?.split(';').map(c => c.trim()).find(c => c.startsWith('grus_session='));
    if (session) headers.set('cookie', session);
    const r = await fetch(target, {
      method: req.method, headers, body: req.body, duplex: 'half', redirect: 'manual',
      signal: AbortSignal.timeout(70_000),
    } as RequestInit);
    // Render can return a wake-up page even with HTTP 200. Never relay redirects, host cookies or CORS headers.
    const kind = r.headers.get('content-type') ?? '';
    if (r.status >= 300 && r.status < 400 || !/^application\/(?:json|octet-stream)(?:;|$)/i.test(kind)) {
      await r.body?.cancel();
      return unavailable('The server is starting. Try again in a moment.');
    }
    const out = new Headers({ 'Cache-Control': 'no-store', 'Content-Type': kind, 'X-Content-Type-Options': 'nosniff' });
    const set = r.headers.get('set-cookie');
    if (set?.startsWith('grus_session=')) out.set('Set-Cookie', set);
    return new Response(r.body, { status: r.status, headers: out });
  } catch {
    return unavailable('The server cannot be reached. Try again in a moment.');
  }
}

export default {
  fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    // A rewrite may expose the original request URL or the destination with its captured route.
    if (url.pathname === '/api/grus') url.pathname = '/api/' + (url.searchParams.get('grusRoute') ?? '');
    url.searchParams.delete('grusRoute');
    const ip = req.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim() || 'unknown';
    return forward(req, { API_ORIGIN: process.env.API_ORIGIN, PROXY_SECRET: process.env.PROXY_SECRET }, ip, url);
  },
};
