import { type CarPack, parcels, unpack } from './carpack.ts';
import { decode, type Levels } from './paint.ts';

export interface Order { id: string; car: string; paint: string | null }
export interface Parcel { id: string; pack?: CarPack; paint?: Levels | null; error?: string }
const load = async (url: string): Promise<Response> => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r; };
/** Fetches (or takes from the browser's cache), unpacks and decodes cars beside the game. */
onmessage = async (e: MessageEvent<Order>): Promise<void> => {
  const { id, car, paint } = e.data, send = postMessage as (m: Parcel, t?: Transferable[]) => void; try { const [pack, levels] = await Promise.all([load(car).then(r => r.arrayBuffer()).then(b => unpack(id, b)), paint ? load(paint).then(r => r.blob()).then(decode) : null]); send({ id, pack, paint: levels }, [...parcels(pack), ...(levels?.data.map(d => d.buffer as ArrayBuffer) ?? [])]); } catch (x) { send({ id, error: String((x as Error).message ?? x) }); }
};
