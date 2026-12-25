/** A road as a search has found it, metre by metre, and its bends. */
export interface Path { x: number[]; z: number[]; h: number[]; k: number[]; bends: { s: number; k: number; angle: number; len: number }[] }
/** The same road from its other end. */
export function turned(q: Path): Path { const n = q.x.length, r = (a: number[], k = 1, plus = 0) => a.map((_, i) => a[n - 1 - i] * k + plus); return { x: r(q.x), z: r(q.z), h: r(q.h, 1, Math.PI), k: r(q.k, -1), bends: q.bends.map(b => ({ s: n - 1 - b.s - b.len, k: -b.k, angle: b.angle, len: b.len })).reverse() }; }
