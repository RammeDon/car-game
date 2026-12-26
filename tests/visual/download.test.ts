/** Files over a bad line, and the keys that belong to the browser. */
import { describe, expect, it, vi } from 'vitest';
import { patient } from '../../src/game/download.ts';
import { Input } from '../../src/game/input.ts';

const answers = (...l: (() => Response | Promise<Response>)[]) => { const f = vi.fn(async (_w: unknown, init?: RequestInit) => { const next = l.shift()!; return Promise.race([next(), new Promise<never>((_, no) => init?.signal?.addEventListener('abort', () => no(init.signal!.reason)))]); }); return f as typeof f & typeof fetch; };
const good = (): Response => new Response('gravel', { headers: { 'Content-Type': 'text/plain' } }), broken = (): Response => new Response(new ReadableStream({ start(s) { s.enqueue(new Uint8Array(3)); }, pull(s) { s.error(new TypeError('network error')); } }));
describe('files of the game', () => {
  it('a file that breaks off is asked for again, whole', async () => { const f = answers(broken, () => { throw new TypeError('Failed to fetch'); }, good); const r = await patient(f, 1000, 1)('x'); expect(await r.text()).toBe('gravel'); expect(r.headers.get('content-type')).toBe('text/plain'); expect(f).toHaveBeenCalledTimes(3); });
  it('a fault of the server too, a file that is not there is not', async () => { const f = answers(() => new Response('', { status: 503 }), good); expect((await patient(f, 1000, 1)('x')).status).toBe(200); const g = answers(() => new Response('', { status: 404 }), good); expect((await patient(g, 1000, 1)('x')).status).toBe(404); expect(g).toHaveBeenCalledTimes(1); });
  it('gives up after three times', async () => { const f = answers(...Array.from({ length: 9 }, () => () => { throw new TypeError('Failed to fetch'); })); await expect(patient(f, 1000, 1)('x')).rejects.toThrow('Failed'); expect(f).toHaveBeenCalledTimes(3); });
  it('a line that stands still is given up and asked again', async () => { const f = answers(() => new Promise(() => undefined), good); expect(await (await patient(f, 40, 1)('x')).text()).toBe('gravel'); });
  it('one that waits for its turn while others come is left alone', async () => {
    let end = (): void => undefined; const slow = (): Promise<Response> => new Promise(r => { end = () => r(good()); }), f = vi.fn(async (w: unknown) => w === 'slow' ? slow() : good()), get = patient(f as unknown as typeof fetch, 60, 1), late = get('slow'); for (let i = 0; i < 12; i++) { await new Promise(r => setTimeout(r, 20)); await get('quick'); } end(); expect(await (await late).text()).toBe('gravel'); expect(f.mock.calls.filter(c => c[0] === 'slow')).toHaveLength(1);
  });
  it('whoever has another stage in mind is not kept waiting', async () => { const c = new AbortController(), p = patient(answers(() => new Promise(() => undefined), good), 5000, 1)('x', { signal: c.signal }); c.abort(new DOMException('another stage', 'AbortError')); await expect(p).rejects.toThrow('another stage'); });
});
it('what is pressed together with Ctrl is meant for the browser, and Ctrl alone does nothing', () => {
  const on: Record<string, (e: object) => void> = {}, got: string[] = []; vi.stubGlobal('addEventListener', (n: string, f: (e: object) => void) => { on[n] = f; }); vi.stubGlobal('navigator', { getGamepads: () => [] });
  const i = new Input(a => got.push(a)); i.menu = false; let kept = 0; const press = (code: string, ctrlKey = false): void => on.keydown({ code, ctrlKey, metaKey: false, repeat: false, preventDefault: () => { kept++; } });
  press('ControlLeft'); press('KeyR', true); expect(got).toEqual([]); expect(kept).toBe(0); press('KeyR'); press('KeyQ'); expect(got).toEqual(['reset', 'down']); expect(kept).toBe(2); vi.unstubAllGlobals();
});
