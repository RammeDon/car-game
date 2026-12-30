import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Bank, type ClipKind, Crowd, type HitKind, Picker, type Voice } from '../../src/audio/bank.ts';
import { CarSynth, defaultState } from '../../src/audio/synth.ts';
import { SR, spectrum } from './analyse.ts';
import { apart, canRead, clip, look, loudest, mixdown, peak, type Stereo } from './mixdown.ts';
import { crash, jump, lean, lift, stage } from './scenes.ts';
const bank = JSON.parse(readFileSync('public/assets/sound/bank.json', 'utf8')) as Bank;
const bangs = (s: Awaited<ReturnType<typeof lift>>) => s.log.filter(q => q.e.type === 'bang').map(q => ({ t: q.t, a: (q.e as { amount: number }).amount }));
const hits = (s: Awaited<ReturnType<typeof lift>>) => s.log.filter(q => q.e.type === 'hit').map(q => ({ t: q.t, ...(q.e as { kind: HitKind; speed: number; side: number; graze: number; pace: number }) }));
describe('bangs like a WRC car', () => {
  it('S6 lifting off gives an irregular burst that starts hard and dies away', async () => {
    const all = bangs(await lift(27)), counts: number[] = [], gaps: number[] = []; let hardFirst = 0;
    for (let k = 0; k < 5; k++) { const t0 = k * 5.4 + 3.2, b = all.filter(q => q.t >= t0 && q.t < t0 + 1.3 && q.a > 0.2); /* shots, not every small crackle */ counts.push(b.length); expect(b.length).toBeGreaterThanOrEqual(2); expect(b.length).toBeLessThanOrEqual(8); if (b[0].a >= Math.max(...b.map(q => q.a)) - 0.12) hardFirst++; for (let i = 1; i < b.length; i++) gaps.push(b[i].t - b[i - 1].t); expect(all.filter(q => q.t > t0 + 1.6 && q.t < t0 + 2.2).length).toBeLessThanOrEqual(3); }
    expect(hardFirst).toBeGreaterThanOrEqual(4); expect(new Set(counts).size).toBeGreaterThan(1); const m = gaps.reduce((a, v) => a + v, 0) / gaps.length; expect(Math.sqrt(gaps.reduce((a, v) => a + (v - m) ** 2, 0) / gaps.length) / m).toBeGreaterThan(0.35);
  });
  it('S7 most full-throttle gear changes bang, steady driving does not', async () => { const s = await stage(45, 30), b = bangs(s); expect(b.length).toBeGreaterThan(6); expect(b.length).toBeLessThan(110); expect(b.filter(q => q.a > 0.66).length).toBeGreaterThan(3); }, 30_000);
});
describe('collisions', () => {
  it('S8 one crash is one sound, harder at speed, and knows what was hit', async () => {
    for (const kind of ['tree', 'rock'] as const) { const a = hits(await crash(25, kind)).filter(h => h.kind === kind), b = hits(await crash(80, kind)).filter(h => h.kind === kind); expect(a.length).toBeGreaterThan(0); expect(a.length).toBeLessThanOrEqual(3); expect(b.length).toBeLessThanOrEqual(4); expect(b[0].speed).toBeGreaterThan(a[0].speed * 1.5); }
  });
  it('S8b comes from the side that was hit', async () => { const l = hits(await crash(40, 'tree', 0.75))[0], r = hits(await crash(40, 'tree', -0.75))[0]; expect(l.side).toBeLessThan(-0.3); expect(r.side).toBeGreaterThan(0.3); });
  it('S8d knows a glance from a blow, on the side that was hit', async () => { const full = hits(await crash(50, 'tree', 0.1))[0], rub = hits(await crash(60, 'tree', 1.0))[0]; expect(full.graze).toBeLessThan(0.3); expect(rub.graze).toBeGreaterThan(0.6); expect(rub.speed).toBeLessThan(full.speed / 3); });
  it('S8e a car pushing against a tree falls silent, no hammering and no endless rattle', async () => { const h = hits(await lean(9)).filter(q => q.kind === 'tree'), late = h.filter(q => q.t > 3); expect(h[0].speed).toBeGreaterThan(2); for (let i = 1; i < h.length; i++) if (h[i].speed < 1.5) expect(h[i].t - h[i - 1].t).toBeGreaterThan(0.25); expect(late.length, late.map(q => `${q.t.toFixed(2)}:${q.speed.toFixed(1)}`).join(' ')).toBeLessThanOrEqual(6); }, 20_000);
  it('S8c the jump ends in one landing', async () => { const h = hits(await jump()).filter(q => q.kind === 'land'), big = h.filter(q => q.speed > 1.5); expect(big.length).toBeGreaterThan(0); expect(h.length).toBeLessThanOrEqual(4); });
});
describe('clip choice', () => {
  it('S9 never the same clip twice in a row, heavier events are louder and richer', () => {
    let seed = 1; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }, p = new Picker(bank, rnd); let last = ''; for (let i = 0; i < 200; i++) { const f = p.bang(0.9).voices[0].file; expect(f).not.toBe(last); last = f; }
    const sum = (k: 'tree' | 'rock' | 'ground' | 'land' | 'bottom', s: number) => { let g = 0, n = 0; for (let i = 0; i < 40; i++) { const v = p.hit(k, s, 0).voices; n += v.length; g += Math.sqrt(v.reduce((a, q) => a + q.gain ** 2, 0)); } return [g / 40, n / 40]; };
    for (const k of ['tree', 'rock', 'ground', 'land'] as const) { const a = sum(k, 0.6), b = sum(k, 7); expect(b[0]).toBeGreaterThan(a[0] * 1.8); expect(b[1]).toBeGreaterThanOrEqual(a[1]); }
    for (const e of [p.bang(0.1), p.bang(0.5), p.hit('tree', 9, -1), p.hit('land', 5, 0)]) for (const v of e.voices) { expect(Math.abs(v.pan)).toBeLessThanOrEqual(1); expect(v.rate).toBeGreaterThan(0.8); expect(v.rate).toBeLessThan(1.2); }
  });
});
/** The same dice for every run. */
const dice = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const kinds = (v: Voice[]) => new Set(v.map(q => q.file.replace(/\d+\.flac$/, '') as ClipKind)), files = (v: Voice[]) => v.map(q => q.file).sort().join(' ');
const often = (kind: HitKind, s: number, graze = 0.1, n = 20) => { const p = new Picker(bank, dice(3)); return Array.from({ length: n }, () => p.hit(kind, s, 0.5, { graze, pace: 18 }).voices); };
describe('what a crash is made of', () => {
  it('C1 blow, damage and aftermath belong to what was hit', () => {
    for (const s of [3, 5, 9, 16]) { for (const v of often('tree', s)) { const k = kinds(v); for (const q of ['thud', 'wood', 'twig', 'rain'] as const) expect(k).toContain(q); expect(k).not.toContain('stone'); expect(v.find(q => q.file.startsWith('rain'))!.delay).toBeGreaterThan(0.2); } for (const v of often('rock', s)) { const k = kinds(v); expect(k).toContain('stone'); expect(k).toContain('trickle'); expect(k).toContain('scrape'); for (const q of ['wood', 'snap', 'twig', 'rain'] as const) expect(k).not.toContain(q); } }
    for (const v of often('sapling', 1.2)) { const k = kinds(v); for (const q of ['snap', 'brush', 'knock'] as const) expect(k).toContain(q); const b = v.find(q => q.file.startsWith('brush'))!; expect(b.to!).toBeGreaterThan(b.pan); } // leaves pass from the nose to the side
  });
  it('C2 a glance scrapes and has no blow', () => { for (const kind of ['tree', 'rock'] as const) for (const s of [0.6, 2.5, 5]) for (const v of often(kind, s, 0.8)) { const k = kinds(v); expect(k).toContain('scrape'); for (const q of ['thud', 'knock', 'crunch', 'crash', 'stone'] as const) expect(k).not.toContain(q); } });
  it('C3 a touch, a dent and a crash use different sounds', () => { for (const kind of ['tree', 'rock', 'ground'] as const) { const [a, b, c] = [1, 4, 10].map(s => new Set(often(kind, s).flatMap(v => [...kinds(v)]))); expect(a).toContain('knock'); expect(b).not.toContain('knock'); expect(b).toContain('thud'); for (const q of ['crash', 'glass', 'warp', 'crumple'] as const) { expect(a).not.toContain(q); expect(c).toContain(q); } expect(b).not.toContain('crash'); expect(b).not.toContain('glass'); } });
  it('C4 metal groans longer after a harder blow', () => { const len = (s: number) => often('tree', s, 0.1, 40).flatMap(v => v.filter(q => q.file.startsWith('warp')).map(q => bank.warp.indexOf(q.file))).reduce((a, v, _, l) => a + v / l.length, 0); expect(len(16)).toBeGreaterThan(len(4) + 2); });
  it('C5 a landing stays a landing until it is really hard', () => { for (const s of [1, 2.5, 4, 6]) for (const v of often('land', s, 0)) { const k = kinds(v); expect(k).toContain('knock'); expect(k).toContain('gravel'); for (const q of ['crash', 'crunch', 'glass', 'warp', 'crumple', 'plastic', 'rattle'] as const) expect(k).not.toContain(q); } });
  it('C6 never one of the last two, and 20 crashes in a row are 20 different sets', () => { for (const kind of ['tree', 'rock', 'ground', 'land', 'sapling'] as const) for (const s of [1, 4, 10]) { const l = often(kind, s); expect(new Set(l.map(files)).size).toBeGreaterThanOrEqual(19); for (let i = 1; i < l.length; i++) for (const k of kinds(l[i])) { const f = (v: Voice[]) => v.filter(q => q.file.startsWith(k)).map(q => q.file), was = f(l[i - 1]); expect(f(l[i])[0]).not.toBe(was[was.length - 1]); } } });
  it('C7 a pile-up keeps the 24 clips that matter most', () => { const c = new Crowd(24), gone: number[] = []; for (let i = 0; i < 40; i++) c.add(0, 0, 2, 0.1 + i * 0.02, () => gone.push(i)); expect(c.size).toBe(24); expect(gone).toEqual(Array.from({ length: 16 }, (_, i) => i)); expect(c.add(0, 0, 2, 0.01, () => {})).toBe(false); expect(c.add(3, 3, 1, 0.01, () => {})).toBe(true); expect(c.size).toBe(1); });
});
describe.skipIf(!canRead)('how the clips sound', () => {
  const mono = (s: Stereo) => s[0].map((v, i) => (v + s[1][i]) / 2), part = (P: Float64Array, a: number, b: number) => { let q = 0, all = 0; for (let i = 0; i < P.length; i++) { const f = i * SR / 8192; all += P[i]; if (f >= a && f < b) q += P[i]; } return q / all; }, of = (k: ClipKind) => bank[k].map(f => ({ f, s: clip(f) }));
  /** The loudest 85 ms, where a dull recording cannot hide behind its noise. */
  const top = (s: Stereo) => { const m = mono(s); let at = 0, best = 0; for (let i = 0; i < m.length; i += 480) { let e = 0; for (let j = i; j < Math.min(m.length, i + 1440); j += 4) e += m[j] ** 2; if (e > best) { best = e; at = i; } } const w = new Float32Array(8192); w.set(m.subarray(Math.max(0, at - 1024), Math.min(m.length, at + 6144)), 0); return spectrum(w); };
  it('C8 full range where metal, glass, wood and stone break, weight in the blows', () => { for (const k of ['crash', 'crumple', 'glass', 'twig', 'stone'] as const) for (const { f, s } of of(k)) expect(10 * Math.log10(part(top(s), 14000, 18000)), f).toBeGreaterThan(-45); for (const [k, m] of [['thud', 0.28], ['crash', 0.15]] as const) for (const { f, s } of of(k)) { const x = mono(s), l = new Float32Array(Math.max(16384, x.length + 4096)); l.set(x, 4096); expect(part(spectrum(l), 38, 110), f).toBeGreaterThan(m); } }, 30_000);
  it('C9 living dynamics, a real end, room, and no two variants alike', () => {
    for (const [k, list] of Object.entries(bank) as [ClipKind, string[]][]) { if (k.startsWith('bang')) continue; expect(list.length, k).toBeGreaterThanOrEqual(6); const looks = list.map(f => look(clip(f), 1.2)); for (let i = 0; i < looks.length; i++) for (let j = 0; j < i; j++) expect(apart(looks[i], looks[j]), `${list[i]} ${list[j]}`).toBeGreaterThan(k === 'lever' || k === 'dog' ? 2.5 /* always the same gearbox */ : 4.5);
      for (const { f, s } of of(k)) { const n = s[0].length, pk = peak(s); let hard = 0, end = 0, wide = 0, sum = 0; for (let i = 0; i < n; i++) { if (Math.abs(s[0][i]) > 0.97 * pk) hard++; if (i > n - 480) end = Math.max(end, Math.abs(s[0][i]), Math.abs(s[1][i])); wide += (s[0][i] - s[1][i]) ** 2; sum += (s[0][i] + s[1][i]) ** 2; } expect(pk, f).toBeLessThan(0.99); expect(hard / n, f).toBeLessThan(0.001); expect(end / pk, f).toBeLessThan(0.002); if (k !== 'lever' && k !== 'dog') /* those sit in the middle of the car */ expect(Math.sqrt(wide / sum), f).toBeGreaterThan(0.1); } }
  }, 30_000);
  it('C10 twenty crashes of the same kind and speed all sound different, and size changes the sound, not only the level', () => {
    for (const kind of ['tree', 'rock', 'ground'] as const) { const sizes = [1.2, 4, 10].map(s => often(kind, s).map(v => look(mixdown(v, 1.7)))); for (const l of sizes.slice(1)) for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) expect(apart(l[i], l[j]), `${kind} ${i} ${j}`).toBeGreaterThan(3); const mean = (a: Float64Array[], b: Float64Array[]) => { let d = 0; for (const x of a) for (const y of b) d += apart(x, y) / a.length / b.length; return d; }; expect(mean(sizes[0], sizes[1])).toBeGreaterThan(7.5); expect(mean(sizes[1], sizes[2])).toBeGreaterThan(mean(sizes[2], sizes[2]) * 0.95 + 1); }
  }, 60_000);
  it('C11 a tap stays under the engine at full throttle, a crash stands above it', () => {
    const y = new CarSynth(SR), n = Math.floor(SR * 1.6 / 128), e: Stereo = [new Float32Array(n * 128), new Float32Array(n * 128)]; y.set({ ...defaultState(), rpm: 5800, load: 0.95, throttle: 1, boost: 1.6, turbo: 0.95, torque: 0.8, speed: 25, volume: 0.8 }); for (let i = 0; i < n; i++) y.render(e[0].subarray(i * 128, i * 128 + 128), e[1].subarray(i * 128, i * 128 + 128)); const engine = loudest([e[0].subarray(SR * 0.6), e[1].subarray(SR * 0.6)]);
    for (const kind of ['tree', 'rock', 'ground'] as const) { const loud = (s: number) => often(kind, s, 0.1, 6).reduce((a, v) => a + loudest(mixdown(v, 2)) / 6, 0), tap = loud(0.8), dent = loud(4), big = loud(12); expect(tap, `${kind} tap`).toBeLessThan(engine - 8); expect(tap).toBeGreaterThan(engine - 18); expect(dent, `${kind} dent`).toBeGreaterThan(engine - 5); expect(big, `${kind} crash`).toBeGreaterThan(engine + 2); expect(big).toBeLessThan(engine + 8); }
  }, 30_000);
});
it('what is hit is heard: wall, rail, rock, snow bank and tree each have their own sound', () => {
  const kinds = ['wall', 'rail', 'rock', 'snow', 'tree'] as const, of = (k: typeof kinds[number], s: number, graze: number) => { let q0 = 5; const P = new Picker(bank, () => (q0 = (q0 * 48271) % 2147483647) / 2147483647), used = new Map<string, number>(); let dull = 0, n = 0; for (let i = 0; i < 12; i++) for (const v of P.hit(k, s, 0.5, { graze, pace: 22 }).voices) { const c = Object.keys(bank).find(q => bank[q as keyof typeof bank].includes(v.file))!; used.set(c, (used.get(c) ?? 0) + v.gain); dull += (v.tone ?? 20000) * v.gain; n += v.gain; expect(v.gain).toBeLessThan(3.2); expect(v.rate).toBeGreaterThan(0.3); } return { used, tone: dull / n }; };
  for (const [s, g] of [[1.4, 0.9], [4, 0.3], [9, 0.1]]) { const A = kinds.map(k => of(k, s, g)); for (let i = 0; i < kinds.length; i++) for (let j = i + 1; j < kinds.length; j++) { const all = new Set([...A[i].used.keys(), ...A[j].used.keys()]), sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0), x = sum(A[i].used), y = sum(A[j].used); let same = 0; for (const k of all) same += Math.min((A[i].used.get(k) ?? 0) / x, (A[j].used.get(k) ?? 0) / y); expect(same + (Math.abs(Math.log(A[i].tone / A[j].tone)) > 0.3 ? -0.3 : 0), `${kinds[i]} and ${kinds[j]} at ${s} m/s`).toBeLessThan(0.86); } expect(A[3].tone, 'snow is dull').toBeLessThan(A[0].tone * 0.6); }
});

describe('a gear change', () => {
  it('S24 two sharp metallic clicks, short, high, no bonk, and never the same twice', () => {
    const p = new Picker(bank, Math.random), seen = new Set<string>(); let last = ''; for (let i = 0; i < 60; i++) { const { voices } = p.shift(i % 2 > 0, 0.075, 'car17'), k = voices.map(v => v.file).join(); expect(k).not.toBe(last); last = k; seen.add(k); expect(voices.length).toBe(2); expect(voices[1].delay).toBeCloseTo(0.071, 3); } expect(seen.size).toBeGreaterThan(15);
    if (!canRead) return; for (const kind of ['lever', 'dog'] as const) for (const f of bank[kind]) { const [l] = clip(f), top = l.reduce((a, v) => Math.max(a, Math.abs(v)), 0), on = l.findIndex(v => Math.abs(v) > top * 0.05), hard = l.findIndex(v => Math.abs(v) > top * 0.9); expect((hard - on) / SR, `${f} strikes at once`).toBeLessThan(0.004); expect(l.length / SR).toBeLessThan(0.15);
      const pad = new Float32Array(8192 * 2); pad.set(l.subarray(0, Math.min(l.length, pad.length))); const P = spectrum(pad), hz = (a: number, b: number) => { let e = 0; P.forEach((v, i) => { const q = i * SR / 8192; if (q >= a && q < b) e += v; }); return e; }; expect(hz(0, 420) / hz(0, 20000), `${f} low tones`).toBeLessThan(0.14); expect(hz(1500, 20000) / hz(0, 20000), `${f} bite`).toBeGreaterThan(0.22); }
  });
});
