import { parcels, unpack } from './carpack.ts';

/** Fetches (or takes from the browser's cache) and unpacks car files beside the game. */
onmessage = async (e: MessageEvent<{ id: string; url: string }>): Promise<void> => {
  const { id, url } = e.data; try { const r = await fetch(url); if (!r.ok) throw new Error(`${id}.car: ${r.status}`); const p = await unpack(id, await r.arrayBuffer()); (postMessage as (m: unknown, t: Transferable[]) => void)({ id, pack: p }, parcels(p)); } catch (x) { postMessage({ id, error: String((x as Error).message ?? x) }); }
};
