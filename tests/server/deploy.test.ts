/** The game on two hosts: the worker in front, the API behind it. */
import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import vercel from '../../api/grus.ts';
import { Api } from '../../server/app.ts';
import worker, { part } from '../../deploy/worker.ts';
import { database } from './help.ts';

const base = await database('deploy'), WORD = 'a word for tests';
const ASSETS = { fetch: async () => new Response('a file') };
const away = (): never => { throw new Error('nobody may ask the database here'); };
async function listen(api: Api): Promise<{ at: string; end(): Promise<void> }> {
  const s = createServer((q, r) => void api.handle(q, r)); await new Promise<void>(r => s.listen(0, '127.0.0.1', r)); return { at: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, end: async () => { s.closeAllConnections(); s.close(); await api.stop(); } };
}
const ask = (at: string, path: string, ip: string, body?: unknown) => worker.fetch(new Request(`https://grus.example${path}`, { method: body ? 'POST' : 'GET', headers: { 'X-Grus': '1', 'CF-Connecting-IP': ip, 'X-Grus-Ip': '9.9.9.9', 'X-Grus-Proxy': 'a guess' }, ...(body ? { body: JSON.stringify(body), duplex: 'half' } : {}) } as RequestInit), { API_ORIGIN: at, PROXY_SECRET: WORD, ASSETS });
afterEach(() => { vi.unstubAllEnvs(); });

describe('the worker', () => {
  it('files come from Cloudflare, and without an API the game says so', async () => {
    expect(await (await worker.fetch(new Request('https://grus.example/assets/x'), { ASSETS })).text()).toBe('a file');
    const r = await worker.fetch(new Request('https://grus.example/api/me'), { ASSETS }); expect(r.status).toBe(503); expect((await r.json() as { error: string }).error).toMatch(/not set up/);
  });
  it('a song can be heard from its middle, also if the store only knows whole files', async () => {
    const get = (range?: string) => part(new Request('https://grus.example/assets/music/x.webm', range ? { headers: { Range: range } } : {}), new Response('0123456789', { headers: { 'Content-Length': '10', ETag: 'e' } })), read = async (r: Response) => [r.status, r.headers.get('content-range'), await r.text()];
    expect(await read(await get('bytes=4-'))).toEqual([206, 'bytes 4-9/10', '456789']); expect(await read(await get('bytes=2-3'))).toEqual([206, 'bytes 2-3/10', '23']); expect(await read(await get('bytes=0-'))).toEqual([206, 'bytes 0-9/10', '0123456789']); expect((await get('bytes=10-')).status).toBe(416); expect(await read(await get())).toEqual([200, null, '0123456789']);
    const cut = await part(new Request('https://grus.example/', { headers: { Range: 'bytes=4-5' } }), new Response('45', { status: 206, headers: { 'Content-Range': 'bytes 4-5/10' } })); expect(await read(cut)).toEqual([206, 'bytes 4-5/10', '45']);
  });
  it('a host that does not answer, or answers with a page of its own, becomes a sentence the game can show', async () => {
    expect((await ask('http://127.0.0.1:1', '/api/me', '1.1.1.1')).status).toBe(503);
    for (const status of [502, 200]) { const s = createServer((_q, r) => { r.statusCode = status; r.setHeader('Content-Type', 'text/html'); r.end('<h1>One moment</h1>'); }); await new Promise<void>(r => s.listen(0, '127.0.0.1', r)); const r = await ask(`http://127.0.0.1:${(s.address() as AddressInfo).port}`, '/api/me', '1.1.1.1'); expect(r.status).toBe(503); expect((await r.json() as { error: string }).error).toMatch(/starting/); s.close(); }
  });
  it('the API answers nobody but the worker, except whether it lives, and that without its database', async () => {
    vi.stubEnv('PROXY_SECRET', WORD); const s = await listen(new Api(away)); try {
      expect((await fetch(`${s.at}/api/me`)).status).toBe(403); expect((await fetch(`${s.at}/api/me`, { headers: { 'X-Grus-Proxy': 'a guess' } })).status).toBe(403); expect((await fetch(`${s.at}/api/up`)).status).toBe(200); expect((await ask(s.at, '/api/me', '1.1.1.1')).status).toBe(503);
    } finally { await s.end(); }
  });
  it.skipIf(!base)('attempts count for the visitor, not for the worker, and the cookie is safe', async () => {
    vi.stubEnv('PROXY_SECRET', WORD); const { connect } = await import('../../server/db.ts'), s = await listen(new Api(() => connect(base!.url))); try {
      const joined = await ask(s.at, '/api/register', '1.1.1.1', { username: 'Proxied', password: 'gravel and rain', confirm: 'gravel and rain' }); expect(joined.status).toBe(200); expect(joined.headers.get('set-cookie')).toMatch(/HttpOnly.*Secure/);
      const login = (ip: string, password: string) => ask(s.at, '/api/login', ip, { username: 'Proxied', password }).then(r => r.status); for (let i = 0; i < 10; i++) expect(await login('2.2.2.2', 'wrong')).toBe(401);
      expect(await login('2.2.2.2', 'gravel and rain')).toBe(429); expect(await login('3.3.3.3', 'gravel and rain')).toBe(200);
    } finally { await s.end(); }
  });
});

describe('the Vercel gateway', () => {
  const request = (path: string, init?: RequestInit) => vercel.fetch(new Request('https://grus.example' + path, init));
  it('fails closed without configuration and refuses cleartext remote origins', async () => {
    vi.stubEnv('API_ORIGIN', undefined);
    vi.stubEnv('PROXY_SECRET', undefined);
    expect((await request('/api/health')).status).toBe(503);
    vi.stubEnv('PROXY_SECRET', WORD);
    vi.stubEnv('API_ORIGIN', 'http://example.org');
    expect((await request('/api/health')).status).toBe(503);
  });
  it('passes only the game cookie, trusted address and game headers, and preserves binary recordings', async () => {
    const seen: { headers: IncomingHttpHeaders; url?: string }[] = [];
    const server = createServer((req, res) => {
      seen.push({ headers: req.headers, url: req.url });
      if (req.url === '/api/me') {
        res.writeHead(307, { location: '/api/login' }); res.end(); return;
      }
      res.writeHead(200, {
        'Access-Control-Allow-Origin': '*', 'Set-Cookie': 'other=abc',
        'Content-Type': 'application/octet-stream',
      });
      req.pipe(res);
    });
    await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
    vi.stubEnv('API_ORIGIN', 'http://127.0.0.1:' + (server.address() as AddressInfo).port);
    vi.stubEnv('PROXY_SECRET', WORD);
    try {
      const bytes = Uint8Array.from({ length: 170_000 }, (_, i) => i % 256);
      const response = await request('/api/grus?grusRoute=laps', {
        method: 'POST', body: bytes,
        headers: {
          'Content-Type': 'application/octet-stream', 'X-Grus': '1', 'X-Player': 'player',
          Cookie: 'unrelated=a; grus_session=xyz; another=b', Authorization: 'unrelated',
          'X-Grus-Proxy': 'fake', 'X-Grus-Ip': 'untrusted', 'X-Forwarded-For': 'fake',
          'X-Vercel-Forwarded-For': '192.0.2.1',
        },
      });
      expect(Buffer.from(await response.arrayBuffer()).equals(bytes)).toBe(true);
      expect(seen[0]).toMatchObject({ url: '/api/laps', headers: {
        'x-grus-proxy': WORD, 'x-grus-ip': '192.0.2.1', 'x-grus': '1', 'x-player': 'player', cookie: 'grus_session=xyz',
      } });
      expect(seen[0].headers.authorization).toBeUndefined();
      expect(seen[0].headers['x-forwarded-for']).toBeUndefined();
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.has('access-control-allow-origin')).toBe(false);
      expect(response.headers.has('set-cookie')).toBe(false);
      expect((await request('/api/me')).status).toBe(503);
      expect(seen).toHaveLength(2); // no redirect
    } finally { server.closeAllConnections(); server.close(); }
  });

  it.skipIf(!base)('supports login cookies, nested save routes, conflicts, query filters and logout', async () => {
    vi.stubEnv('PROXY_SECRET', WORD);
    const { connect } = await import('../../server/db.ts'), s = await listen(new Api(() => connect(base!.url)));
    vi.stubEnv('API_ORIGIN', s.at);
    try {
      const password = 'gravel and rain', headers = { 'X-Grus': '1', 'Content-Type': 'application/json' };
      const registration = await request('/api/register', {
        method: 'POST', headers, body: JSON.stringify({ username: 'ViaVercel', password, confirm: password }),
      });
      expect(registration.status).toBe(200);
      const session = registration.headers.get('set-cookie')!;
      expect(session).toMatch(/HttpOnly; SameSite=Lax;.*Secure/);
      const user = (await registration.json() as { user: { id: string } }).user;
      const auth = { ...headers, 'X-Player': user.id, cookie: session.split(';')[0] };
      const save = () => request('/api/grus?grusRoute=saves%2Fsettings&slot=settings', {
        method: 'PUT', headers: auth, body: JSON.stringify({ base: 0, data: { car: 'car17' } }),
      });
      expect(await (await save()).json()).toEqual({ rev: 1 });
      expect((await save()).status).toBe(409);
      expect(await (await request('/api/saves', { headers: auth })).json()).toMatchObject({
        saves: { settings: { rev: 1, data: { car: 'car17' } } },
      });
      expect((await request('/api/grus?grusRoute=leaderboard&stage=forest&car=car17')).status).toBe(200);
      expect((await request('/api/logout', { method: 'POST', headers: auth })).headers.get('set-cookie')).toContain('Max-Age=0');
      expect((await request('/api/saves', { headers: auth })).status).toBe(401);
    } finally { await s.end(); }
  });
});
