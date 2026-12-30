import type { Land } from './lands.ts';
import { readSky } from './skymath.ts';

/** Unpacks the pictures of the ground and the skies beside the game and puts them together as the graphics card wants them: some two hundred megabytes, during which the loading screen would stand still. */
interface Job { base: string; size: number; /** Kinds of ground: colour, relief and height become two pictures. */ ground?: string[]; /** Plain pictures as layers of one. */ stack?: string[]; /** A sky, and what it needs to know about its landscape. */ sky?: string; land?: Pick<Land, 'bounce' | 'gain'> }
const post = (m: unknown, t: Transferable[] = []): void => (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(m, t);
async function pixels(url: string, size: number): Promise<Uint8ClampedArray> {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }), c = new OffscreenCanvas(size, size), g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(b, 0, 0, size, size); b.close(); return g.getImageData(0, 0, size, size).data;
}
self.onmessage = async (e: MessageEvent<Job>) => {
  const { base, size, ground, stack, sky, land } = e.data, one = size * size * 4; try {
    if (sky) { const r = await fetch(base + sky); if (!r.ok) throw new Error(`${sky}: ${r.status}`); const q = readSky(await r.arrayBuffer(), land!); post({ done: [q] }, [q.packed.buffer, q.light.buffer]); return; }
    if (stack) { const all = new Uint8Array(one * stack.length); for (const [i, f] of stack.entries()) all.set(await pixels(base + f, size), i * one); post({ done: [all.buffer] }, [all.buffer]); return; }
    const A = new Uint8Array(one * ground!.length), B = new Uint8Array(one * ground!.length); for (const [l, k] of ground!.entries()) {
      const [c, m, h] = await Promise.all([pixels(`${base}ground/${k}.webp`, size), pixels(`${base}ground/${k}_n.webp`, size), pixels(`${base}ground/${k}_h.webp`, size)]), o = l * one;
      for (let i = 0; i < c.length; i += 4) { A[o + i] = c[i]; A[o + i + 1] = c[i + 1]; A[o + i + 2] = c[i + 2]; A[o + i + 3] = h[i]; B[o + i] = m[i]; B[o + i + 1] = m[i + 1]; B[o + i + 2] = m[i + 2]; B[o + i + 3] = h[i + 1]; } post({ part: (l + 1) / ground!.length });
    } post({ done: [A.buffer, B.buffer] }, [A.buffer, B.buffer]);
  } catch (q) { post({ error: q instanceof Error ? q.message : String(q) }); }
};
