/** The files of the game over a bad line: what breaks off or stands still is asked for again before anybody has to hear of it. */

/** Seconds in which not a single byte of any file has come. One file alone may well wait that long for its turn on a slow line. */
const STILL = 25, TRIES = 3;
const pause = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms));

/** `fetch` for the game's own files: reads the whole answer, and tries again after a break or a fault of the server. `still` and `rest` in ms, for tests. */
export function patient(get: typeof fetch, still = STILL * 1000, rest = 700): typeof fetch {
  let heard = 0; // when the last byte of any file came
  return async (what, init) => {
    for (let turn = 1; ; turn++) {
      const stop = new AbortController(), outside = init?.signal, quit = (): void => stop.abort(outside!.reason); if (outside?.aborted) throw outside.reason; outside?.addEventListener('abort', quit, { once: true });
      heard = Math.max(heard, performance.now()); const watch = setInterval(() => { if (performance.now() - heard > still) stop.abort(new TypeError('The connection stands still')); }, still / 5);
      try {
        const r = await get(what, { ...init, signal: stop.signal }); heard = performance.now(); if (r.status >= 500 || r.status === 429) { if (turn >= TRIES) return r; throw new TypeError(`${r.status}`); } if (!r.ok || !r.body) return r;
        const parts: Uint8Array<ArrayBuffer>[] = [], from = r.body.getReader(); for (;;) { const { done, value } = await from.read(); if (done) break; heard = performance.now(); parts.push(value as Uint8Array<ArrayBuffer>); }
        const type = r.headers.get('content-type') ?? ''; return new Response(new Blob(parts, { type }), { status: r.status, statusText: r.statusText, headers: type ? { 'Content-Type': type } : {} });
      } catch (e) { if (outside?.aborted) throw outside.reason; if (turn >= TRIES) throw e; await pause(rest * turn); } finally { clearInterval(watch); outside?.removeEventListener('abort', quit); }
    }
  };
}
/** From now on every file under `/assets/` comes that way, whoever asks for it: three.js has loaders of its own. Everything else is left alone. */
export function guard(): void {
  const plain = window.fetch.bind(window), ours = patient(plain), files = new URL(`${import.meta.env.BASE_URL}assets/`, location.href).href;
  window.fetch = (what, init) => { const m = (init?.method ?? (what instanceof Request ? what.method : 'GET')).toUpperCase(), at = what instanceof Request ? what.url : new URL(String(what), location.href).href; return m === 'GET' && at.startsWith(files) ? ours(what, init) : plain(what, init); };
}
/** Has another version of the game been put online since this page was opened? Its files are gone then, and only a reload helps. */
export async function outdated(): Promise<boolean> {
  try { const mine = document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src, r = await fetch(location.pathname, { cache: 'no-store', signal: AbortSignal.timeout(8000) }); if (!mine || !r.ok) return false; const now = /<script[^>]*type="module"[^>]*src="([^"]+)"/.exec(await r.text())?.[1]; return !!now && new URL(now, location.href).href !== mine; } catch { return false; }
}
