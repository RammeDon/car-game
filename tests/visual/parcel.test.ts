import { expect, it } from 'vitest';
import { Parcel } from '../../src/render/parcel.ts';

/** A card that notes what a value was when a pass ran. A command reads its buffer only when it is sent, like the real one. */
function card() {
  const seen: string[] = [], held = new Map<object, string>(), q = {
    submit(list: object[]) { for (const c of list) { const { name, reads } = c as { name: string; reads: object[] }; seen.push(`${name}:${reads.map(b => held.get(b)).join('')}`); } },
    writeBuffer(b: object, v: unknown) { held.set(b, v as string); }, writeTexture(t: { texture: object }, v: unknown) { held.set(t.texture, v as string); }, copyExternalImageToTexture(v: unknown, t: { texture: object }) { held.set(t.texture, v as string); } };
  return { seen, q, pass: (name: string, ...reads: object[]) => q.submit([{ name, reads }]) };
}
it('sends the passes of a picture together and in order', () => {
  const { seen, q, pass } = card(), p = new Parcel(q), a = {}, b = {}; p.begin(); q.writeBuffer(a, '1'); pass('shadow', a); q.writeBuffer(b, '2'); pass('scene', a, b); pass('smoothing', b); expect(seen).toEqual([]); p.end(); expect(seen).toEqual(['shadow:1', 'scene:12', 'smoothing:2']); expect(p.sent).toBe(1);
});
it('every pass sees the value that was written for it', () => {
  const { seen, q, pass } = card(), p = new Parcel(q), dir = {}, t = {}; p.begin(); for (const v of ['x', 'y', 'x', 'y']) { q.writeBuffer(dir, v); pass('glow', dir); } q.writeTexture({ texture: t }, 'm'); pass('clock', t); q.copyExternalImageToTexture('n', { texture: t }); pass('clock', t); p.end(); expect(seen).toEqual(['glow:x', 'glow:y', 'glow:x', 'glow:y', 'clock:m', 'clock:n']);
});
it('several parts of one buffer written before any pass do not send anything', () => {
  const { q, pass } = card(), p = new Parcel(q), list = {}; p.begin(); q.writeBuffer(list, '1'); q.writeBuffer(list, '2'); q.writeBuffer(list, '3'); pass('scene', list); p.end(); expect(p.sent).toBe(1);
});
it('outside a picture everything goes at once', () => {
  const { seen, q, pass } = card(), p = new Parcel(q); pass('mips'); expect(seen.length).toBe(1); p.begin(); p.end(); expect(p.sent).toBe(1); pass('mips'); expect(seen.length).toBe(2);
});
it('keeps its own list, because three.js uses one list for every sending', () => {
  const { seen, q } = card(), p = new Parcel(q), list: object[] = []; p.begin(); for (const name of ['a', 'b']) { list[0] = { name, reads: [] }; q.submit(list); list[0] = null as never; } p.end(); expect(seen).toEqual(['a:', 'b:']);
});
it('nothing is thrown away while a waiting pass still draws with it', () => {
  const { seen, q, pass } = card(), gone: number[] = [], thing = { destroy() { gone.push(seen.length); } }, p = new Parcel(q, [thing]), t = {}; p.begin(); q.writeTexture({ texture: t }, 'm'); pass('mips', t); thing.destroy(); expect(gone).toEqual([1]); pass('scene', t); p.end(); expect(seen).toEqual(['mips:m', 'scene:m']); thing.destroy(); expect(gone).toEqual([1, 2]);
});
