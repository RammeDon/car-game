/** The soundtrack: order, scenes, crossfades, controls, memory and errors with stand-ins for the browser, then the finished files and their credits. */
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DRIVE as DRIVE_STANDARD, DRIVE_DB, driveGain, FADE, HIT, Music, OUT as GONE, type Parts, PAUSE_DB, PAUSE_HZ, PRELOAD, type Song, type Style, TAIL, type Use } from '../../src/audio/music.ts';

const OUT = 'public/assets/music/', LIST = JSON.parse(readFileSync(`${OUT}songs.json`, 'utf8')) as Song[], of = (use: Use, style?: Style) => LIST.filter(s => s.uses.includes(use) && (!style || s.style === style)), HOME = of('home'), DRIVE = of('drive'), FINISH = of('finish');
const now = () => performance.now() / 1000, wait = (s: number) => vi.advanceTimersByTimeAsync(s * 1000);

/** Follows the automation of a real AudioParam closely enough to know its value at any time. */
class Param {
  value = 0; private ev: { t: number; v: number; kind: 'set' | 'line' | 'near'; tau: number }[] = [];
  setValueAtTime(v: number, t: number): void { this.ev.push({ t, v, kind: 'set', tau: 0 }); } linearRampToValueAtTime(v: number, t: number): void { this.ev.push({ t, v, kind: 'line', tau: 0 }); } setTargetAtTime(v: number, t: number, tau: number): void { this.ev.push({ t, v, kind: 'near', tau }); } cancelScheduledValues(t: number): void { this.ev = this.ev.filter(e => e.t < t); }
  get at(): number { const t = now(); let v = this.value, t0 = 0, near: { t: number; v: number; tau: number } | null = null; for (const e of this.ev) { if (near) { v = near.v + (v - near.v) * Math.exp(-(Math.min(t, e.t) - near.t) / near.tau); near = null; } if (e.kind === 'line') { if (e.t > t) return v + (e.v - v) * (t - t0) / (e.t - t0); v = e.v; } else if (e.t > t) break; else if (e.kind === 'set') v = e.v; else near = e; t0 = e.t; } return near ? near.v + (v - near.v) * Math.exp(-(t - near.t) / near.tau) : v; }
}
class Node { gain = new Param(); frequency = new Param(); Q = new Param(); type = ''; to: Node | null = null; el: Player | null = null; connect(n: Node): Node { this.to = n; return n; } }
class Ctx extends EventTarget { state = 'running'; destination = new Node(); nodes: Node[] = []; get currentTime(): number { return now(); } private node(): Node { const n = new Node(); this.nodes.push(n); return n; } createGain(): Node { return this.node(); } createBiquadFilter(): Node { return this.node(); } createMediaElementSource(el: Player): Node { const n = this.node(); n.el = el; return n; } async resume(): Promise<void> { this.state = 'running'; } }
/** Behaves like an audio element: loads after a while, runs with the clock, tells about it four times a second. */
class Player extends EventTarget {
  static broken = new Set<string>(); static forbidden = false; static delay = 0.1; static log: string[] = []; preload = ''; crossOrigin = ''; paused = true; ended = false; readyState = 0; error: { code: number } | null = null; private pos = 0; private t = 0; private url = ''; private beat: ReturnType<typeof setInterval> | undefined; private due: ReturnType<typeof setTimeout> | undefined; private answers: { ok(): void; no(e: unknown): void }[] = [];
  get id(): string { return this.url.replace(/.*\//, '').replace('.webm', ''); } get duration(): number { return this.readyState ? LIST.find(s => s.id === this.id)?.seconds ?? NaN : NaN; } canPlayType(): string { return 'probably'; }
  get src(): string { return this.url; } set src(u: string) {
    this.reset(); this.url = u; Player.log.push(this.id); this.due = setTimeout(() => { if (Player.broken.has(this.id)) { this.error = { code: 4 }; const a = this.answers.splice(0); this.tell('error'); a.forEach(q => q.no({ name: 'NotSupportedError' })); return; } this.readyState = 4; this.tell('loadedmetadata'); if (!this.paused) this.go(); }, Player.delay * 1000);
  }
  private reset(): void { clearTimeout(this.due); clearInterval(this.beat); this.answers.splice(0).forEach(a => a.no({ name: 'AbortError' })); this.paused = true; this.ended = false; this.readyState = 0; this.error = null; this.pos = 0; } private tell(e: string): void { this.dispatchEvent(new Event(e)); }
  removeAttribute(): void { this.url = ''; } load(): void { if (!this.url) this.reset(); }
  get running(): boolean { return !this.paused && !this.ended && this.readyState > 0; } get currentTime(): number { return this.running ? Math.min(this.duration, this.pos + now() - this.t) : this.pos; } set currentTime(v: number) { this.pos = v; this.t = now(); this.ended = false; }
  private go(): void { this.t = now(); clearInterval(this.beat); this.beat = setInterval(() => { this.tell('timeupdate'); if (this.running && this.currentTime >= this.duration) { this.pos = this.duration; this.ended = true; this.paused = true; clearInterval(this.beat); this.tell('pause'); this.tell('ended'); } }, 250); this.answers.splice(0).forEach(a => a.ok()); }
  play(): Promise<void> { if (Player.forbidden) return Promise.reject({ name: 'NotAllowedError' }); const was = this.paused; if (this.ended) this.pos = 0; this.ended = false; this.paused = false; if (was) this.tell('play'); return new Promise((ok, no) => { this.answers.push({ ok, no }); if (this.error) this.answers.splice(0).forEach(a => a.no({ name: 'NotSupportedError' })); else if (this.readyState) { if (was) this.go(); else this.answers.splice(0).forEach(a => a.ok()); } }); }
  pause(): void { if (this.paused) return; this.pos = this.currentTime; this.paused = true; clearInterval(this.beat); this.answers.splice(0).forEach(a => a.no({ name: 'AbortError' })); this.tell('pause'); }
}
class Memory { data = new Map<string, string>(); getItem(k: string): string | null { return this.data.get(k) ?? null; } setItem(k: string, v: string): void { this.data.set(k, v); } }
async function make(o: Partial<Parts> & { store?: Parts['store']; attach?: boolean } = {}) {
  let seed = 7; const players: Player[] = [], hide: ((h: boolean) => void)[] = [], hands: (() => void)[] = [], ctx = new Ctx(), heard: string[] = [];
  const m = new Music({ element: () => { const p = new Player(); players.push(p); return p as unknown as HTMLAudioElement; }, songs: async () => LIST, store: null, random: () => (seed = seed * 48271 % 2147483647) / 2147483647, hidden: f => hide.push(f), gesture: f => hands.push(f), ...o }); m.onSong = s => heard.push(s.id); await m.ready; if (o.attach !== false) m.attach(ctx as unknown as AudioContext);
  const level = (p: Player) => { let n = ctx.nodes.find(q => q.el === p)!.to!, g = p.running ? 1 : 0; g *= n.gain.at; while ((n = n.to!) && n !== ctx.destination) if (n.type !== 'lowpass') g *= n.gain.at; return g; };
  return { m, players, ctx, heard, hide: (h: boolean) => hide.forEach(f => f(h)), touch: () => hands.splice(0).forEach(f => f()), /** What reaches the speakers, by song. */ out: () => Object.fromEntries(players.filter(p => level(p) > 1e-3).map(p => [p.id, level(p)])), power: () => players.reduce((a, p) => a + level(p) ** 2, 0), wall: () => ctx.nodes.find(n => n.type === 'lowpass')!.frequency.at, live: () => players.find(p => p.id === m.song?.id && p.running)! };
}
const FULL = 0.8 ** 2;
beforeEach(() => { vi.useFakeTimers(); Player.broken.clear(); Player.forbidden = false; Player.delay = 0.1; Player.log = []; }); afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('order', () => {
  it('M1 the first song at home is the opener, then every song comes once before one comes again, never twice in a row', async () => {
    const { m, heard } = await make(); m.enter('drive'); m.enter('home'); await wait(1); expect(m.song!.id).toBe('club-diver'); m.enter('drive'); await wait(3); heard.length = 0; const seen: string[] = [m.song!.id]; for (let i = 1; i < DRIVE.length * 12; i++) { m.next(); await wait(2); seen.push(m.song!.id); }
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]); for (let r = 0; r + DRIVE.length <= seen.length; r += DRIVE.length) expect(new Set(seen.slice(r, r + DRIVE.length)).size).toBe(DRIVE.length); expect(new Set(Array.from({ length: 12 }, (_, r) => seen.slice(r * DRIVE.length, (r + 1) * DRIVE.length).join())).size).toBeGreaterThan(8); expect(heard).toEqual(seen.slice(1));
  });
  it('M2 songs follow each other by themselves, and the next one is fetched only shortly before', async () => {
    const { m, power, heard } = await make(); m.enter('home'); await wait(1); expect(Player.log).toEqual(['club-diver']); const s = m.song!; await wait(s.seconds - PRELOAD - 3); expect(Player.log.length).toBe(1); await wait(4); expect(Player.log.length).toBe(2); expect(m.song).toBe(s); await wait(PRELOAD - 4); let low = 9; for (let i = 0; i < 60; i++) { await wait(0.05); low = Math.min(low, power()); } expect(m.song).not.toBe(s); expect(m.song!.use).toBe('home'); expect(Player.log.length).toBe(2); expect(low).toBeGreaterThan(FULL ** 2 * 0.9); await wait(1200); expect(heard.length).toBeGreaterThan(5); for (let i = 1; i < heard.length; i++) expect(heard[i]).not.toBe(heard[i - 1]);
  });
  it('M3 nothing is fetched before the first click', async () => { const { m, ctx } = await make({ attach: false }); m.enter('home'); await wait(5); expect(Player.log).toEqual([]); expect(m.songs.length).toBe(LIST.length); m.attach(ctx as unknown as AudioContext); await wait(1); expect(m.playing).toBe(true); });
});
describe('scenes', () => {
  it('M4 home, drive, pause and finish each have their songs, level and tone', async () => {
    const { m, out, wall } = await make(); m.enter('home'); await wait(3); const h = m.song!.id; expect(out()[h]).toBeCloseTo(FULL, 2); expect(wall()).toBeGreaterThan(19000);
    m.enter('drive'); await wait(6); const d = m.song!.id; expect(m.song!.use).toBe('drive'); expect(Object.keys(out())).toEqual([d]); expect(20 * Math.log10(out()[d] / FULL)).toBeCloseTo(DRIVE_DB + 2.1, 1);
    m.enter('pause'); await wait(1); expect(m.song!.id).toBe(d); expect(wall()).toBeLessThan(PAUSE_HZ * 1.05); expect(20 * Math.log10(out()[d] / FULL)).toBeCloseTo(PAUSE_DB, 1); expect(m.playing).toBe(true);
    m.enter('drive'); await wait(4); expect(Object.keys(out())).toEqual([d]); expect(wall()).toBeGreaterThan(19000); m.enter('finish'); await wait(4); const f = m.song!.id; expect(FINISH.map(s => s.id)).toContain(f); expect(Object.keys(out())).toEqual([f]); expect(out()[f]).toBeCloseTo(FULL, 2); m.enter('home'); await wait(4); expect(Object.keys(out())).toEqual([h]); m.enter('off'); await wait(3); expect(out()).toEqual({}); expect(m.song).toBe(null); expect(m.playing).toBe(false);
  });
  it('M5 a crossfade has no gap and no bump, and one player rests afterwards', async () => {
    for (const slow of [0.05, 2.5]) { Player.delay = slow; const { m, power, players } = await make(); m.enter('home'); await wait(6); m.enter('finish'); await wait(0.5); Player.log = []; m.enter('drive'); let low = 9, high = 0; const want = () => FULL ** 2; for (let i = 0; i < 160; i++) { await wait(0.025); const v = power(); low = Math.min(low, v); high = Math.max(high, v); } expect(low).toBeGreaterThan(want() * 10 ** (DRIVE_DB / 10) * 0.9); expect(high).toBeLessThan(want() * 1.1); await wait(2); expect(players.filter(p => !p.paused).length).toBe(1); }
  });
  it('M6 two songs that cross keep the same power', async () => { const { m, power, players } = await make(); m.enter('home'); await wait(4); m.next(); const both: number[] = []; for (let i = 0; i < 60; i++) { await wait(0.02); if (players.filter(p => p.running).length === 2) both.push(power() / FULL ** 2); } expect(both.length).toBeGreaterThan(20); expect(Math.min(...both)).toBeGreaterThan(0.95); expect(Math.max(...both)).toBeLessThan(1.05); });
  it('M7 a short trip there and back goes on with the same song, without fetching it again', async () => {
    const { m, heard } = await make(); m.enter('home'); await wait(40); const h = m.song!; m.enter('drive'); await wait(0.05); m.enter('home'); await wait(1); expect(m.song).toBe(h); expect(m.position).toBeGreaterThan(40.5); expect(heard).toEqual([h.id]); // came back before the other song sounded
    m.enter('drive'); await wait(0.6); m.enter('home'); await wait(1); expect(m.position).toBeGreaterThan(41.5); m.enter('drive'); await wait(20); m.enter('pause'); await wait(5); m.enter('home'); await wait(1); expect(m.song).toBe(h); expect(m.position).toBeGreaterThan(41); expect(m.position).toBeLessThan(50); expect(Player.log.filter(i => i === h.id).length).toBe(1);
  });
  it('M8 after a long drive the home song goes on where it was, unless it was nearly over', async () => {
    const { m } = await make(); m.enter('home'); await wait(60); const h = m.song!; m.enter('drive'); await wait(700); while (m.position > 60) await wait(10); const d = m.song!; expect(DRIVE).toContain(d); m.enter('home'); await wait(1); expect(m.song).toBe(h); expect(m.position).toBeGreaterThan(58); expect(m.position).toBeLessThan(64);
    await wait(h.seconds - m.position - TAIL + 3); m.enter('drive'); await wait(5); expect(m.song).toBe(d); m.enter('home'); await wait(1); expect(m.song).not.toBe(h); expect(m.position).toBeLessThan(2);
  });
  it('M9 wild switching ends in one song of the right kind', async () => { const { m, players, out } = await make(), all = ['home', 'drive', 'pause', 'finish', 'off', 'drive'] as const; let r = 5; for (let i = 0; i < 300; i++) { r = r * 48271 % 2147483647; m.enter(all[r % 6]); if (r % 5 === 0) m.next(); if (r % 7 === 0) m.prev(); if (r % 11 === 0) m.toggle(); await wait((r % 40) / 100); } if (!m.on) m.toggle(); m.enter('home'); m.enter('drive'); await wait(5); expect(players.length).toBe(3); expect(players.filter(p => !p.paused).length).toBe(1); expect(Object.keys(out())).toEqual([m.song!.id]); expect(DRIVE).toContain(m.song); });
});
describe('controls', () => {
  it('M10 next, and back: to the start after four seconds, otherwise to the song before', async () => { const { m } = await make(); m.enter('home'); await wait(2); const a = m.song!; m.next(); await wait(10); const b = m.song!; expect(b).not.toBe(a); m.prev(); await wait(0.5); expect(m.song).toBe(b); expect(m.position).toBeLessThan(1); m.prev(); await wait(2); expect(m.song).toBe(a); m.next(); await wait(2); expect(m.song).toBe(b); });
  it('M11 three quick presses on next end in one song', async () => { const { m, players, out } = await make(); m.enter('drive'); await wait(3); m.next(); await wait(0.2); m.next(); await wait(0.1); m.next(); await wait(3); expect(players.filter(p => !p.paused).length).toBe(1); expect(Object.keys(out())).toEqual([m.song!.id]); expect(out()[m.song!.id]).toBeCloseTo(FULL * driveGain(DRIVE_STANDARD), 2); });
  it('M12 pause and go on at the same place, next while paused plays', async () => { const { m, out } = await make(); m.enter('home'); await wait(30); m.toggle(); await wait(1); expect(m.playing).toBe(false); expect(out()).toEqual({}); const p = m.position; await wait(60); expect(m.position).toBe(p); m.enter('drive'); m.enter('home'); m.toggle(); await wait(1); expect(m.position - p).toBeGreaterThan(0.8); expect(m.position - p).toBeLessThan(1.1); expect(m.playing).toBe(true); m.toggle(); await wait(1); m.next(); await wait(1); expect(m.on && m.playing).toBe(true); });
  it('M13 volume, also mute', async () => { const { m, out } = await make(); m.enter('home'); m.volume = 0.5; await wait(3); expect(out()[m.song!.id]).toBeCloseTo(0.25, 2); m.volume = 0; await wait(1); expect(out()).toEqual({}); m.volume = 7; expect(m.volume).toBe(1); m.volume = NaN; expect(m.volume).toBe(1); });
  it('M14 no music while driving, but in the menus', async () => { const { m, out } = await make(); m.inDrive = false; m.enter('home'); await wait(3); m.enter('drive'); await wait(3); expect(out()).toEqual({}); expect(m.song).toBe(null); m.enter('pause'); await wait(1); expect(out()).toEqual({}); m.next(); await wait(1); expect(out()).toEqual({}); m.inDrive = true; await wait(3); expect(m.song!.use).toBe('drive'); expect(Object.keys(out()).length).toBe(1); m.inDrive = false; m.enter('finish'); await wait(3); expect(Object.keys(out()).length).toBe(1); });
  it('M15 songs can be switched off one by one, even all of them', async () => {
    const { m, out } = await make(); m.enter('drive'); await wait(3); const s = m.song!; m.enable(s.id, false); await wait(3); expect(m.song).not.toBe(s); expect(m.enabled.has(s.id)).toBe(false); expect(m.enabled.size).toBe(LIST.length - 1); for (let i = 0; i < 20; i++) { m.next(); await wait(1); expect(m.song).not.toBe(s); }
    for (const q of LIST) m.enable(q.id, false); await wait(3); expect(out()).toEqual({}); expect(m.song).toBe(null); m.next(); m.prev(); await wait(1); expect(out()).toEqual({}); m.enter('finish'); await wait(3); expect(out()).toEqual({}); m.enter('drive'); await wait(3); expect(out()).toEqual({});
    m.enable(s.id, true); await wait(3); expect(m.song).toBe(s); await wait(s.seconds); expect(m.song).toBe(s); expect(m.playing).toBe(true); expect(Object.keys(out())).toEqual([s.id]); /* the only one: over again */ m.enable('no-such-song', false); m.enable('no-such-song', true);
  });
  it('M16 the buttons of a headset or the browser are understood', async () => { const { m, live, out } = await make(); m.enter('home'); await wait(5); const el = live(); el.pause(); await wait(1); expect(m.on).toBe(false); expect(m.playing).toBe(false); void el.play().catch(() => { /* */ }); await wait(1); expect(m.on && m.playing).toBe(true); expect(out()[m.song!.id]).toBeCloseTo(FULL, 2); });
  it('M17 tells the display about changes, and about a song only when it really starts', async () => { Player.delay = 1; const { m, heard } = await make(); let n = 0; m.onChange = () => n++; m.enter('home'); await wait(0.9); expect(heard).toEqual([]); await wait(1); expect(heard).toEqual(['club-diver']); for (const f of [() => m.toggle(), () => m.toggle(), () => { m.volume = 0.3; }, () => { m.inDrive = false; }, () => m.enable('pressurized', false), () => m.next()]) { const k = n; f(); expect(n).toBeGreaterThan(k); } await wait(3); m.enter('pause'); m.enter('home'); await wait(1); expect(heard.length).toBe(2); m.inDrive = true; m.enter('drive'); await wait(3); m.enter('finish'); await wait(2); expect(heard.length).toBe(4); expect(heard[3]).toBe(m.song!.id); });
});
describe('style', () => {
  const kinds = async (m: Music, n: number) => { const seen = new Set<Style>(); for (let i = 0; i < n; i++) { m.next(); await wait(1); seen.add(m.song!.style); } return [...seen].sort(); };
  it('M27 decides in every scene what is played, and starts as a mix', async () => {
    const { m } = await make(); expect(m.style).toBe('mix'); for (const s of ['home', 'drive', 'finish'] as const) { m.enter(s); expect(await kinds(m, 20)).toEqual(['hiphop', 'techno']); }
    for (const style of ['techno', 'hiphop'] as const) { m.style = style; for (const s of ['home', 'drive', 'finish'] as const) { m.enter(s); await wait(1); const seen = new Set([m.song!.id]); expect(m.song!.style).toBe(style); expect(await kinds(m, 1)).toEqual([style]); for (let i = 0; i < 25; i++) { m.next(); await wait(1); seen.add(m.song!.id); } for (const q of of(s, style)) if (s !== 'finish' || !q.uses.includes('drive')) expect(seen).toContain(q.id); for (const id of seen) expect(of(s, style).map(q => q.id)).toContain(id); } }
    const a = await make(); a.m.style = 'hiphop'; a.m.enter('home'); await wait(1); expect(a.heard).toEqual(['heavyweights']);
  });
  it('M28 a change crossfades to a fitting song, and leaves one alone that fits already', async () => {
    const { m, power, heard, out } = await make(); m.enter('home'); await wait(10); expect(m.song!.style).toBe('techno'); m.style = 'techno'; await wait(3); expect(heard).toEqual(['club-diver']); let low = 9; m.style = 'hiphop'; for (let i = 0; i < 80; i++) { await wait(0.025); low = Math.min(low, power()); } expect(low).toBeGreaterThan(FULL ** 2 * 0.9); await wait(1); const h = m.song!; expect(h.style).toBe('hiphop'); expect(Object.keys(out())).toEqual([h.id]); m.style = 'mix'; await wait(3); expect(m.song).toBe(h); expect(heard.length).toBe(2);
    m.enter('drive'); await wait(3); m.style = 'techno'; await wait(3); expect(of('drive', 'techno')).toContain(m.song); m.enter('home'); await wait(3); expect(of('home', 'techno')).toContain(m.song); m.toggle(); m.style = 'hiphop'; await wait(3); expect(out()).toEqual({}); m.toggle(); await wait(3); expect(m.song!.style).toBe('hiphop');
  });
  it('M29 is remembered, and nonsense is ignored', async () => { const store = new Memory(), { m } = await make({ store }); m.style = 'hiphop'; expect((await make({ store })).m.style).toBe('hiphop'); (m as { style: string }).style = 'polka'; expect(m.style).toBe('hiphop'); store.setItem('grus-music', '{"style":"polka","volume":0.3}'); const b = await make({ store }); expect(b.m.style).toBe('mix'); expect(b.m.volume).toBe(0.3); });
  it('M30 when a style has no song left for a scene, others step in, but never one that is switched off', async () => {
    const { m, out } = await make(), off = new Set<string>(), drop = (l: Song[]) => l.forEach(s => { off.add(s.id); m.enable(s.id, false); }), play = async () => { for (let i = 0; i < 25; i++) { m.next(); await wait(1); expect(off).not.toContain(m.song!.id); } };
    m.style = 'hiphop'; m.enter('drive'); await wait(3); drop(of('drive', 'hiphop')); await wait(3); expect(Object.keys(out())).toEqual([m.song!.id]); expect(m.song!.style).toBe('hiphop'); await play(); expect(m.song!.style).toBe('hiphop'); // the style counts more than the scene
    drop(LIST.filter(s => s.style === 'hiphop')); await wait(3); expect(of('drive', 'techno')).toContain(m.song); await play(); drop(of('drive')); await wait(3); expect(m.song!.style).toBe('techno'); expect(HOME).toContain(m.song); await play(); m.enter('finish'); await wait(1); expect(off).not.toContain(m.song!.id); m.enter('drive');
    off.delete('rogue'); m.enable('rogue', true); await wait(3); expect(m.song!.id).toBe('rogue');
  });
  it('M31 a song picked by hand plays whatever the style, also into the next scene, until it is over', async () => { const { m, out } = await make(); m.style = 'hiphop'; m.enter('home'); await wait(3); m.play('pressurized'); await wait(3); expect(Object.keys(out())).toEqual(['pressurized']); m.inDrive = true; m.enable('rogue', false); await wait(3); expect(m.song!.id).toBe('pressurized'); const at = m.position; m.enter('drive'); await wait(3); expect(m.song!.id).toBe('pressurized'); expect(m.position).toBeGreaterThan(at + 2); m.next(); await wait(3); expect(m.song!.style).toBe('hiphop'); m.play('pressurized'); await wait(3); m.style = 'mix'; m.style = 'hiphop'; await wait(3); expect(m.song!.style).toBe('hiphop'); });
});
describe('volume while driving', () => {
  it('M36 has its own figure, from nothing over the old level to 8.4 dB more, and touches nothing but the drive', async () => {
    for (const [v, db] of [[1, 0], [DRIVE_STANDARD, 2.1], [2, 8.4]] as const) {
      const { m, out } = await make(); expect(m.drive).toBe(DRIVE_STANDARD); m.drive = v; m.enter('home'); await wait(3); expect(out()[m.song!.id]).toBeCloseTo(FULL, 2); m.enter('drive'); await wait(4); expect(20 * Math.log10(out()[m.song!.id] / FULL)).toBeCloseTo(DRIVE_DB + db, 1);
      m.enter('pause'); await wait(3); expect(20 * Math.log10(out()[m.song!.id] / FULL)).toBeCloseTo(PAUSE_DB, 1); m.enter('drive'); await wait(3); m.enter('finish'); await wait(2); expect(out()[m.song!.id]).toBeCloseTo(FULL, 2);
    }
    expect(DRIVE_STANDARD).toBe(1.25); expect(driveGain(0)).toBe(0); let last = -1; for (let v = 0; v <= 2; v += 0.05) { expect(driveGain(v)).toBeGreaterThan(last); last = driveGain(v); } expect(driveGain(1 - 1e-9)).toBeCloseTo(driveGain(1), 6);
  });
  it('M37 can be moved while a song plays, without a jump, and is silent at nothing', async () => {
    const { m, out } = await make(); m.enter('drive'); await wait(4); const s = m.song!; let was = out()[s.id]; m.drive = 2; for (let i = 0; i < 40; i++) { await wait(0.01); const g = out()[s.id]; expect(g).toBeLessThan(was * 1.5); expect(g).toBeGreaterThanOrEqual(was * 0.999); was = g; } expect(was).toBeCloseTo(FULL * driveGain(2), 2);
    m.drive = 0; await wait(3); expect(out()).toEqual({}); m.enter('finish'); await wait(2); expect(FINISH).toContain(m.song); expect(out()[m.song!.id]).toBeCloseTo(FULL, 2); m.enter('home'); await wait(3); expect(HOME).toContain(m.song); expect(out()[m.song!.id]).toBeCloseTo(FULL, 2); m.enter('drive'); await wait(3); expect(out()).toEqual({}); m.drive = 1; await wait(4); expect(DRIVE).toContain(m.song); expect(out()[m.song!.id]).toBeCloseTo(FULL * driveGain(1), 2);
  });
  it('M38 is remembered, and nonsense is ignored', async () => {
    const store = new Memory(), { m } = await make({ store }); m.drive = 1.7; expect((await make({ store })).m.drive).toBe(1.7); m.drive = NaN; expect(m.drive).toBe(1.7); m.drive = 9; expect(m.drive).toBe(2); m.drive = -1; expect(m.drive).toBe(0); expect((await make({ store })).m.drive).toBe(0);
    for (const bad of ['{"drive":"loud"}', '{"drive":null}', '{"volume":0.5}']) { store.setItem('grus-music', bad); expect((await make({ store })).m.drive, bad).toBe(DRIVE_STANDARD); } store.setItem('grus-music', '{"drive":50}'); expect((await make({ store })).m.drive).toBe(2);
  });
});
describe('finish', () => {
  it('M32 its song hits at once and at its best moment, while the driving song drops out without a swell', async () => {
    const { m, out, players } = await make(); m.enter('drive'); await wait(10); let last = '';
    for (let run = 0; run < 14; run++) {
      const d = m.song!, was = out()[d.id], log = Player.log.length; m.enter('finish'); const f = m.song!; expect(f.uses).toContain('finish'); expect(f).not.toBe(d); expect(f.id).not.toBe(last); last = f.id; expect(Player.log.length).toBe(log); // fetched before the line
      for (let i = 0; i < 10; i++) { await wait(0.01); expect(out()[d.id] ?? 0).toBeLessThan(was * 1.02); } await wait(HIT * 0.1); expect(out()[f.id]).toBeGreaterThan(FULL * 0.95); expect(m.position - f.drop!).toBeGreaterThan(HIT); expect(m.position - f.drop!).toBeLessThan(HIT + 0.05); await wait(GONE); expect(Object.keys(out())).toEqual([f.id]);
      await wait(20); expect(m.song).toBe(f); expect(m.position - f.drop!).toBeGreaterThan(20); expect(players.filter(p => !p.paused).length).toBe(1); m.enter('drive'); await wait(3); expect(m.song).toBe(d); expect(Object.keys(out())).toEqual([d.id]); if (run % 3 === 0) { m.next(); await wait(3); }
    }
  });
  it('M33 plays also when the drive is without music, but not when the music is off', async () => {
    const { m, out } = await make(); m.inDrive = false; m.enter('drive'); await wait(5); expect(out()).toEqual({}); m.enter('finish'); await wait(HIT + 0.02); expect(FINISH).toContain(m.song); expect(out()[m.song!.id]).toBeGreaterThan(FULL * 0.95); m.enter('home'); await wait(3); expect(HOME).toContain(m.song);
    m.toggle(); m.enter('drive'); await wait(3); m.enter('finish'); await wait(3); expect(out()).toEqual({}); m.toggle(); await wait(1); expect(FINISH).toContain(m.song); expect(m.position).toBeGreaterThan(m.song!.drop!); m.enter('drive'); m.volume = 0; m.enter('finish'); await wait(1); expect(out()).toEqual({});
  });
  it('M34 simply plays on: over a pause, to its end and into the next one, and home and drive go on where they were', async () => {
    const { m, out, players } = await make(); m.enter('home'); await wait(30); const h = m.song!; m.enter('drive'); await wait(30); const d = m.song!, at = m.position; m.enter('finish'); await wait(20); const f = m.song!, p = m.position; m.enter('pause'); await wait(2); m.enter('finish'); await wait(1); expect(m.song).toBe(f); expect(m.position).toBeCloseTo(p + 3, 0);
    await wait(f.seconds - m.position + 2); const g = m.song!; expect(FINISH).toContain(g); expect(g).not.toBe(f); expect(m.position).toBeGreaterThan(g.drop!); m.prev(); await wait(1); expect(m.position).toBeGreaterThanOrEqual(0); m.enter('drive'); await wait(1); expect(m.song).toBe(d); expect(m.position - at).toBeGreaterThan(0); expect(m.position - at).toBeLessThan(3); m.enter('home'); await wait(3); expect(m.song).toBe(h); expect(m.position).toBeGreaterThan(30); expect(m.position).toBeLessThan(37); expect(Object.keys(out())).toEqual([h.id]); expect(players.filter(q => !q.paused).length).toBe(1);
  });
  it('M35 on a slow line the driving song fills the gap, and a missing file is replaced', async () => {
    Player.delay = 3; const { m, out } = await make(); m.enter('drive'); await wait(3.5); const d = m.song!, was = out()[d.id]; m.enter('finish'); await wait(0.5); expect(out()[d.id]).toBeCloseTo(was, 2); await wait(3); expect(Object.keys(out())).toEqual([m.song!.id]); expect(FINISH).toContain(m.song); expect(out()[m.song!.id]).toBeCloseTo(FULL, 2);
    vi.spyOn(console, 'warn').mockImplementation(() => { /* expected */ }); Player.delay = 0.1; Player.broken = new Set(FINISH.slice(1).map(s => s.id)); const b = await make(); b.m.enter('drive'); await wait(9); b.m.enter('finish'); await wait(2); expect(b.m.song!.id).toBe(FINISH[0].id); expect(Object.keys(b.out())).toEqual([FINISH[0].id]);
  });
});
describe('memory and mishaps', () => {
  it('M18 remembers everything the player has set', async () => { const store = new Memory(), a = await make({ store }); a.m.volume = 0.35; a.m.inDrive = false; a.m.enable('pressurized', false); a.m.toggle(); expect([...store.data.keys()]).toEqual(['grus-music']); const { m, out } = await make({ store }); expect([m.volume, m.inDrive, m.on, m.enabled.has('pressurized'), m.enabled.size]).toEqual([0.35, false, false, false, LIST.length - 1]); m.enter('home'); await wait(3); expect(out()).toEqual({}); });
  it('M19 damaged or blocked storage does no harm', async () => { for (const bad of ['{', 'null', '7', '{"volume":"x","off":3,"on":0}', '{"volume":9}']) { const store = new Memory(); store.setItem('grus-music', bad); const { m } = await make({ store }); expect(m.volume).toBeGreaterThan(0.7); expect(m.on).toBe(true); expect(m.enabled.size).toBe(LIST.length); } const no = () => { throw new Error('blocked'); }, { m } = await make({ store: { getItem: no, setItem: no } }); m.volume = 0.4; m.enter('home'); await wait(1); expect(m.playing).toBe(true); });
  it('M20 a missing song is skipped, and the song before plays on meanwhile', async () => { vi.spyOn(console, 'warn').mockImplementation(() => { /* expected */ }); Player.broken.add('club-diver'); const { m, heard, out } = await make(); m.enter('home'); await wait(2); expect(m.playing).toBe(true); expect(heard).not.toContain('club-diver'); for (const s of DRIVE.slice(1)) Player.broken.add(s.id); m.enter('drive'); await wait(4); expect(m.song).toBe(DRIVE[0]); expect(Object.keys(out())).toEqual([DRIVE[0].id]); });
  it('M21 when all are missing there is silence, no endless loop, and a button tries again', async () => { vi.spyOn(console, 'warn').mockImplementation(() => { /* expected */ }); for (const s of LIST) Player.broken.add(s.id); const { m, out } = await make(); m.enter('home'); await wait(120); expect(out()).toEqual({}); expect(m.song).toBe(null); expect([...Player.log].sort()).toEqual(LIST.map(s => s.id).sort()); /* each tried once */ Player.broken.clear(); m.next(); await wait(1); expect(m.playing).toBe(true); });
  it('M22 without songs.json there is silence, and the first click tries again', async () => { const err = vi.spyOn(console, 'error').mockImplementation(() => { /* expected */ }); let n = 0; const { m } = await make({ songs: async () => { if (n++ < 1) throw new Error('404'); return LIST; } }); m.enter('home'); m.next(); m.toggle(); m.toggle(); await wait(2); expect(err).toHaveBeenCalledTimes(1); expect(m.playing).toBe(true); const b = await make({ songs: async () => { throw new Error('404'); } }); b.m.enter('home'); await wait(5); expect(b.m.playing).toBe(false); expect(b.m.enabled.size).toBe(0); });
  it('M23 a browser that forbids playing gets asked again at the next click', async () => { Player.forbidden = true; const { m, touch, out } = await make(); m.enter('home'); await wait(3); expect(m.playing).toBe(false); touch(); await wait(1); expect(m.playing).toBe(false); Player.forbidden = false; touch(); await wait(1); expect(m.playing).toBe(true); expect(out()[m.song!.id]).toBeCloseTo(FULL, 2); });
  it('M27 turned down completely nothing is fetched, songs can still be chosen, and it goes on when turned up', async () => {
    const { m, out, players } = await make(); m.volume = 0; m.enter('home'); await wait(3); expect(Player.log).toEqual([]); expect(m.song!.id).toBe('club-diver'); expect(m.playing).toBe(true); m.next(); const n = m.song!; expect(n.id).not.toBe('club-diver'); m.style = n.style === 'techno' ? 'hiphop' : 'techno'; expect(m.song!.style).not.toBe(n.style); m.style = 'mix'; await wait(3); expect(Player.log).toEqual([]);
    const s = m.song!.id; m.volume = 0.8; await wait(3); expect(Player.log).toEqual([s]); expect(Object.keys(out())).toEqual([s]); m.volume = 0; await wait(2); expect(players.every(p => p.paused)).toBe(true); const at = m.position; await wait(60); expect(m.position).toBe(at); m.volume = 0.5; await wait(1); expect(m.song!.id).toBe(s); expect(m.position).toBeGreaterThan(at + 0.5); expect(m.position).toBeLessThan(at + 1.5);
  });
  it('M24 silent while the tab is hidden, then on at the same place', async () => { const { m, hide, out, ctx } = await make(); m.enter('home'); await wait(20); hide(true); await wait(1); expect(out()).toEqual({}); const p = m.position; await wait(300); m.enter('drive'); m.next(); m.enter('home'); await wait(1); expect(out()).toEqual({}); ctx.state = 'suspended'; hide(false); await wait(1); expect(ctx.state).toBe('running'); expect(m.playing).toBe(true); expect(m.song!.id).toBe('club-diver'); expect(m.position - p).toBeLessThan(1.5); });
});
describe('files', () => {
  const credits = readFileSync('CREDITS.md', 'utf8');
  it('M25 songs.json, files, licence copies and credits agree', () => {
    for (const k of ['techno', 'hiphop'] as const) { expect(of('home', k).length).toBeGreaterThanOrEqual(3); expect(of('drive', k).length).toBeGreaterThanOrEqual(4); expect(of('finish', k).length).toBeGreaterThanOrEqual(3); } for (const id of ['club-diver', 'heavyweights']) expect(HOME.some(s => s.id === id)).toBe(true); expect(readdirSync(OUT).filter(f => f !== 'songs.json').sort()).toEqual(LIST.flatMap(s => s.files.map(f => f.src)).sort()); expect(readdirSync('docs/licences/music').sort()).toEqual(LIST.map(s => `${s.id}.txt`).sort()); let total = 0;
    for (const s of LIST) {
      const link = { 'CC0 1.0': 'https://creativecommons.org/publicdomain/zero/1.0/', 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/', 'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/' }[s.licence]; expect(link, `${s.id}: only CC0 and CC BY`).toBeTruthy(); expect(s.licenceUrl).toBe(link); for (const f of s.files) { const b = statSync(OUT + f.src).size; expect(b).toBeLessThan(25e6); total += b; } expect(s.seconds).toBeGreaterThan(120); expect(s.bpm).toBeGreaterThan(80); expect(s.uses.length).toBeGreaterThan(0); expect(s.use).toBe(s.uses.includes('home') ? 'home' : 'drive'); if (s.uses.includes('finish')) { expect(s.drop, s.id).toBeGreaterThan(0); expect(s.seconds - s.drop!, s.id).toBeGreaterThan(90); } else expect(s.drop).toBe(undefined);
      const doc = readFileSync(`docs/licences/music/${s.id}.txt`, 'utf8'); for (const w of [s.title, s.artist, s.licence, link!, s.pageUrl, s.changes]) expect(doc, `${s.id}: ${w}`).toContain(w); expect(doc).toMatch(/Read on: +20\d\d-\d\d-\d\d/); expect(doc.split('What the page says')[1].split('Checked elsewhere')[0]).not.toMatch(/by-nc|by-nd|by-sa|NonCommercial|NoDerivatives|ShareAlike/);
      const line = credits.split('\n').find(l => l.startsWith('- ') && l.includes(`"${s.title}"`)); expect(line, `credit for ${s.title}`).toBeTruthy(); for (const w of [s.artist, s.licence, link!, s.pageUrl, s.changes]) expect(line, `${s.id}: ${w}`).toContain(w); const row = credits.split('\n').find(l => l.startsWith(`| ${s.title} | ${s.artist} | `)); expect(row, `table row for ${s.title}`).toContain(` | ${s.style === 'techno' ? 'Techno' : 'Hip-hop'} | ${s.uses.map(u => ({ home: 'Home', drive: 'Driving', finish: 'Finish' })[u]).join(', ')} | ${Math.round(s.bpm)} | ${Math.floor(Math.round(s.seconds) / 60)}:${String(Math.round(s.seconds) % 60).padStart(2, '0')} | ${s.licence} |`);
    }
    expect(total).toBeLessThan(110e6);
  });
  const ff = spawnSync('ffmpeg', ['-version']).status === 0;
  it.skipIf(!ff)('M26 all songs are equally loud and never clip', () => {
    vi.useRealTimers();
    const l: number[] = [];
    for (const s of LIST) {
      // Verbose keeps per-frame output out of the default info log, including
      // on older FFmpeg versions whose ebur128 filter has no "quiet" setting.
      const result = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', OUT + s.files[0].src,
        '-af', 'ebur128=peak=true:framelog=verbose', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1e8 });
      if (result.error) throw result.error;
      const e = result.stderr;
      expect(result.status, s.id + ' ' + e.slice(-500)).toBe(0);
      const q = e.slice(e.lastIndexOf('Summary'));
      const i = Number(/I:\s+(-?[\d.]+)/.exec(q)?.[1]), p = Number(/Peak:\s+(-?[\d.]+)/.exec(q)?.[1]);
      l.push(i);
      expect(Math.abs(i - s.lufs), s.id).toBeLessThan(0.3);
      expect(p, s.id + ' peak').toBeLessThanOrEqual(-1);
    }
    expect(Math.max(...l) - Math.min(...l)).toBeLessThan(1.5);
    expect(Math.abs(l.reduce((a, b) => a + b, 0) / l.length + 14)).toBeLessThan(0.5);
  }, 400_000);
});
