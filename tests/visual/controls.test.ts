/** Controllers of every make, looking around, sectors and their storage. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Input, padKind, readPad } from '../../src/game/input.ts';
import { Look } from '../../src/game/look.ts';
import { padArt } from '../../src/game/padart.ts';
import { Sectors, SECTORS } from '../../src/game/sectors.ts';
const IDS = { xbox: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', playstation: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', nintendo: 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', other: 'Generic USB Joystick' };
const pad = (on: number[], axes = [0, 0, 0, 0], id = IDS.xbox, mapping = 'standard') => ({ id, mapping, connected: true, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i), value: on.includes(i) ? 1 : 0 })) });
let now: ReturnType<typeof pad> | null, keys: Record<string, (e: object) => void>;
beforeEach(() => { now = null; keys = {}; vi.stubGlobal('addEventListener', (n: string, f: (e: object) => void) => { keys[n] = f; }); vi.stubGlobal('navigator', { getGamepads: () => [now] }); });
const press = (i: Input, b: number[], id?: string) => { now = pad([], undefined, id); i.poll(); now = pad(b, undefined, id); i.poll(); };
describe('controllers', () => {
  it('C1 knows the make', () => { for (const [k, id] of Object.entries(IDS)) expect(padKind(id)).toBe(k); expect(padKind('054c-0ce6-Wireless Controller')).toBe('playstation'); expect(padKind('045e-02ea-Microsoft X-Box One S pad')).toBe('xbox'); });
  it('C2 same places on every make: right = gear up, left = gear down, left shoulder = clutch, bottom = handbrake, top = camera, cross up = lamps, or yes to an offer in the city', () => {
    for (const id of Object.values(IDS)) { const got: string[] = [], i = new Input(a => got.push(a)); i.menu = false; for (const b of [1, 2, 3, 12, 9, 8, 5, 4]) press(i, [b], id); expect(got).toEqual(['up', 'down', 'camera', 'up-key', 'pause', 'reset', 'up']); expect(i.raw.clutch).toBe(1); expect(i.raw.handbrake).toBe(0); now = { ...pad([0, 7], [0.5, 0, 0, 0], id) }; i.poll(); expect(i.raw.handbrake).toBe(1); expect(i.raw.throttle).toBe(1); expect(i.raw.steer).toBeLessThan(-0.4); expect(got.length).toBe(7); }
  });
  it('C3 a PlayStation controller the browser does not sort still has everything in place', () => {
    const raw = (on: number[], axes: number[]) => readPad(pad(on, axes, '054c-05c4-Wireless Controller', '')), rest = [0, 0, 0, -1, -1, 0, 0, 0, 0, 3.28]; expect(raw([1], rest).b[0]).toBe(1); expect(raw([2], rest).b[1]).toBe(1); expect(raw([0], rest).b[2]).toBe(1); expect(raw([3], rest).b[3]).toBe(1); expect(raw([], rest).b.every(v => v === 0)).toBe(true);
    const up = [...rest]; up[9] = -1; expect(raw([], up).b[12]).toBe(1); const down = [...rest]; down[9] = 0.14; expect(raw([], down).b[13]).toBe(1); expect(raw([], down).b[12]).toBe(0); const gas = [...rest]; gas[4] = 1; expect(raw([], gas).b[7]).toBe(1); const look = [...rest]; look[2] = 0.8; look[5] = -0.6; expect(raw([], look).rx).toBe(0.8); expect(raw([], look).ry).toBe(-0.6);
  });
  it('C4 in a menu the same buttons move through it, and the car gets nothing', () => {
    const got: string[] = [], i = new Input(a => got.push(a)); for (const b of [12, 13, 14, 15, 0, 1]) press(i, [b]); expect(got).toEqual(['menu-up', 'menu-down', 'menu-left', 'menu-right', 'menu-ok', 'menu-back']); now = pad([0, 7], [1, 0, 1, 0]); i.poll(); expect([i.raw.throttle, i.raw.handbrake, i.raw.steer]).toEqual([0, 0, 0]);
    // The car in the garage may be turned and revved, and nothing of that is left when the drive begins
    expect([i.look.x, i.rev]).toEqual([1, 1]); i.release(); expect(i.look.x).toBe(0);
    // The press that closes the menu does nothing on the road
    got.length = 0; i.menu = false; i.poll(); expect(got).toEqual([]);
  });
  it('C5 keys held when a menu opens are let go', () => { const i = new Input(() => undefined); i.menu = false; keys.keydown({ code: 'ArrowUp', repeat: false, preventDefault() {} }); i.poll(); expect(i.raw.up).toBe(1); i.menu = true; i.release(); expect(i.raw.up).toBe(0); i.menu = false; i.poll(); expect(i.raw.up).toBe(0); });
  it('C6 every make has its own drawing with everything on it', () => { const words = ['Throttle', 'Brake', 'Steer', 'Gear up', 'Gear down', 'Clutch', 'Handbrake', 'Camera', 'Lamps', 'Look around', 'Pause', 'Back to the road']; const seen = new Set<string>(); for (const k of ['xbox', 'playstation', 'nintendo', 'other'] as const) { const a = padArt(k); for (const w of words) expect(a).toContain(w); seen.add(a); } expect(seen.size).toBe(4); });
});
describe('looking around', () => {
  const idle = () => ({ x: 0, y: 0, mouseX: 0, mouseY: 0 });
  it('C7 stick and mouse turn the view, it comes back by itself while driving', () => {
    const l = new Look(); for (let i = 0; i < 40; i++) l.update(1 / 60, { ...idle(), x: 1 }, 20, false); expect(l.yaw).toBeGreaterThan(1.5); for (let i = 0; i < 120; i++) l.update(1 / 60, idle(), 20, false); expect(l.yaw).toBe(0);
    l.update(1 / 60, { ...idle(), mouseX: -300, mouseY: 100 }, 20, false); expect(l.yaw).toBeLessThan(-0.6); expect(l.pitch).toBeLessThan(-0.1); for (let i = 0; i < 60; i++) l.update(1 / 60, idle(), 20, false); expect(l.yaw).toBeLessThan(-0.6); for (let i = 0; i < 150; i++) l.update(1 / 60, idle(), 20, false); expect(l.yaw).toBe(0);
    l.update(1 / 60, { ...idle(), mouseX: 300 }, 0, false); for (let i = 0; i < 400; i++) l.update(1 / 60, idle(), 0, false); expect(l.yaw).toBeGreaterThan(0.6); /* standing still it stays */ for (let i = 0; i < 400; i++) l.update(1 / 60, { ...idle(), x: 1 }, 20, true); expect(l.yaw).toBeLessThanOrEqual(2.1);
  });
});
describe('sectors', () => {
  const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m }; };
  const run = (s: Sectors, times: number[]) => { s.start(); const out = []; let t = 0; for (let i = 0; i < SECTORS; i++) { expect(s.update(s.ends[i] - 1, t + times[i] - 0.1)).toBeNull(); t += times[i]; out.push(s.update(s.ends[i] + 0.2, t)!); } return { out, end: s.finish(t), t }; };
  it('C8 the first run sets the times, the next one shows gain and loss, also after reloading the page', () => {
    const st = store(), a = run(new Sectors(45, 4845, 'x', st), [60, 62, 64, 66]); expect(a.out.every(c => c.gain === null)).toBe(true); expect(a.end).toEqual({ record: true, before: null });
    const s = new Sectors(45, 4845, 'x', st), b = run(s, [59, 63.5, 64, 65]); expect(b.out.map(c => +c.gain!.toFixed(2))).toEqual([-1, 1.5, 0, -1]); expect(b.out.map(c => +c.lead!.toFixed(2))).toEqual([-1, 0.5, 0.5, -0.5]); expect(b.out[0].fastest).toBe(true); expect(b.end.record).toBe(true); expect(b.end.before).toBe(252);
    const c = run(new Sectors(45, 4845, 'x', st), [70, 70, 63, 70]); expect(c.end.record).toBe(false); const d = new Sectors(45, 4845, 'x', st); expect(d.saved.best!.sectors!.map(v => +v.toFixed(2))).toEqual([59, 63.5, 64, 65]); expect(d.saved.fastest.map(v => +v!.toFixed(2))).toEqual([59, 62, 63, 65]); expect(new Sectors(45, 4845, 'other stage', st).saved.best).toBeNull();
  });
  it('C9 keeps the best time from the version without sectors, survives damaged or blocked storage', () => {
    const st = store(); st.setItem('gravel-best', '250.5'); const s = new Sectors(0, 100, '4647-5090', st); expect(new Sectors(0, 100, '727001-5293', st).saved.best).toBeNull(); expect(s.saved.best).toEqual({ total: 250.5, sectors: null }); const r = run(s, [60, 60, 60, 60]); expect(r.out[0].gain).toBeNull(); expect(r.end).toEqual({ record: true, before: 250.5 });
    st.setItem('gravel-sectors-1', '{broken'); expect(new Sectors(0, 100, 'y', st).ends.length).toBe(SECTORS); const no = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } }; expect(run(new Sectors(0, 100, 'x', no), [1, 1, 1, 1]).end.record).toBe(true); expect(run(new Sectors(0, 100, 'x', null), [1, 1, 1, 1]).end.record).toBe(true);
  });
});
