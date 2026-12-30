import { type EngineParams, fullTorque } from '../../physics/engine.ts';
import type { Direction } from '../course.ts';
import type { Card } from './cards.ts';

/** The grain of concrete, drawn once: fine speckle, a few pores and long faint stains. Laid over dark panels. */
export function grit(): string {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!; let seed = 9; const R = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }; g.fillStyle = '#808080'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 26; i++) { const x = R() * 512, y = R() * 512, r = 40 + R() * 130, k = R() < 0.5 ? 0 : 255, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${k},${k},${k},.16)`); q.addColorStop(1, `rgba(${k},${k},${k},0)`); g.fillStyle = q; for (const a of [-512, 0, 512]) for (const b of [-512, 0, 512]) { g.save(); g.translate(a, b); g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore(); } }
  const d = g.getImageData(0, 0, 512, 512), p = d.data; for (let i = 0; i < p.length; i += 4) { const n = (R() - 0.5) * 46; p[i] += n; p[i + 1] += n; p[i + 2] += n; } g.putImageData(d, 0, 0); for (let i = 0; i < 160; i++) { g.globalAlpha = 0.15 + R() * 0.4; g.fillStyle = '#000'; const r = R() ** 4 * 3 + 0.5; g.beginPath(); g.ellipse(R() * 512, R() * 512, r * 1.3, r, R() * 3, 0, 7); g.fill(); } return `url(${c.toDataURL('image/png')})`;
}
/** The stroke of the spray can below the name. */
export const swoosh = '<svg viewBox="0 0 300 60" preserveAspectRatio="none" aria-hidden="true"><path pathLength="100" d="M4 34C70 14 190 6 292 12C214 18 130 28 86 44C140 36 190 34 232 36"/></svg>';
export const moon = '<svg class="moon" viewBox="0 0 24 24" role="img" aria-label="At night"><path d="M20.500 14.200A8.700 8.700 0 0 1 9.800 3.500a8.700 8.700 0 1 0 10.700 10.700z"/></svg>';

const W = 1000, H = 520, line = (p: number[][]) => p.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('');
/** A stage from above, as large as fits. `pathLength` 100, so that a part of it can be drawn. Ice and snow lie on it where they lie on the road. */
export function routePoints(c: Card, dir: Direction): number[][] {
  // Turned so that the long side lies across
  let best = 0, tall = 1e9; for (let k = 0; k < 36; k++) { const a = k * Math.PI / 36, v = c.route.map(([x, z]) => x * Math.sin(a) + z * Math.cos(a)), h = Math.max(...v) - Math.min(...v); if (h < tall) { tall = h; best = a; } }
  const q = c.route.map(([x, z]) => [x * Math.cos(best) - z * Math.sin(best), x * Math.sin(best) + z * Math.cos(best)]), lo = [0, 1].map(i => Math.min(...q.map(p => p[i]))), hi = [0, 1].map(i => Math.max(...q.map(p => p[i]))), k = Math.min((W - 60) / (hi[0] - lo[0]), (H - 60) / (hi[1] - lo[1])), P = q.map(p => [W / 2 + (p[0] - (lo[0] + hi[0]) / 2) * k, H / 2 + (p[1] - (lo[1] + hi[1]) / 2) * k]);
  return dir === 'back' ? P.reverse() : P;
}
export function route(c: Card, dir: Direction = 'forward', cls = ''): string {
  const P = routePoints(c, 'forward');
  const cover = (v: number[] | undefined, color: string, from: number, wide: number): string => { let o = ''; if (v) for (let i = 1; i < P.length; i++) if (v[i] > from) o += `M${P[i - 1].map(x => x.toFixed(1)).join(' ')}L${P[i].map(x => x.toFixed(1)).join(' ')}`; return o ? `<path d="${o}" stroke="${color}" stroke-width="${wide}"/>` : ''; };
  const over = cover(c.ice, '#78cdff', 0.12, 12) + cover(c.snow, '#ffffff', 0.4, 11), T = dir === 'back' ? [...P].reverse() : P, d = line(T), a = T[0], b = T[T.length - 1];
  const [x, y] = T[6], angle = Math.atan2(T[7][1] - T[5][1], T[7][0] - T[5][0]) * 180 / Math.PI;
  const arrow = Math.hypot(a[0] - b[0], a[1] - b[1]) < 1 ? `<path transform="translate(${x} ${y}) rotate(${angle})" d="M22 0L-15 -15L-9 0L-15 15Z" fill="white" stroke="#15191d" stroke-width="3"/>` : '';
  return `<svg viewBox="0 0 ${W} ${H}" class="route ${cls}" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}" stroke="rgba(236,239,241,.13)" stroke-width="21"/><path class="done" d="${d}" pathLength="100" stroke="var(--neon)" stroke-width="5" style="filter:drop-shadow(0 0 5px var(--neon)) drop-shadow(0 0 16px var(--neon))"/>${cls ? '' : over}<circle cx="${a[0]}" cy="${a[1]}" r="11" fill="#050607" stroke="#eceff1" stroke-width="4"/><path d="M${b[0] - 11} ${b[1] - 11}h22v22h-22z" fill="#eceff1"/><path d="M${b[0] - 11} ${b[1] - 11}h11v11h-11zm11 11h11v11h-11z" fill="#050607"/>${arrow}</svg>`;
}
/** Heights from start to finish, and below them what lies on the road. */
export function hills(c: Card, dir: Direction = 'forward', px = 5.4): string {
  const turn = <T>(v: T[]): T[] => dir === 'back' ? [...v].reverse() : v, h = turn(c.heights), lo = Math.min(...h), hi = Math.max(...h), n = h.length, P = h.map((y, i) => [i / (n - 1) * W, 84 - (y - lo) / Math.max(20, hi - lo) * 74]), strip = (v: number[] | undefined, color: string) => v ? turn(v).map((k, i) => k > 0.05 ? `<rect x="${(i / n * W).toFixed(1)}" y="88" width="${(W / n + 0.6).toFixed(1)}" height="8" fill="${color}" opacity="${Math.min(1, k * 1.15).toFixed(2)}"/>` : '').join('') : '';
  return `<svg viewBox="0 0 ${W} 96" preserveAspectRatio="none" style="height:${px}rem" aria-hidden="true"><path d="${line(P)}L${W} 86L0 86Z" fill="rgba(236,239,241,.09)"/><path d="${line(P)}" fill="none" stroke="#c9d0d5" stroke-width="2" vector-effect="non-scaling-stroke"/>${c.ice ? `<rect y="88" width="${W}" height="8" fill="#3c4247"/>${strip(c.ice, '#78cdff')}${strip(c.snow, '#f3f8fc')}` : ''}</svg>`;
}
/** Power and torque over engine speed, from the numbers the engine really runs on. */
export function curves(p: EngineParams, base: EngineParams | null = null): string {
  const end = p.limiter, X = (r: number) => 46 + (r - 1000) / (end - 1000) * 900, hp = (r: number) => fullTorque(r, p) * r / 9549 * 1.36, rs = Array.from({ length: Math.round((end - 1000) / 50) + 1 }, (_, i) => 1000 + i * 50), best = (f: (r: number) => number) => rs.reduce((a, r) => f(r) > f(a) ? r : a, rs[0]), nm = (r: number) => fullTorque(r, p), rp = best(hp), rt = best(nm);
  const bh = base ? rs.map(r => fullTorque(r, base) * r / 9549 * 1.36) : [], bt = base ? rs.map(r => fullTorque(r, base)) : [], P = Math.max(hp(rp), ...bh), T = Math.max(nm(rt), ...bt), Yp = (v: number) => 270 - v / P * 212, Yt = (v: number) => 270 - v / T * 150, path = (f: (r: number) => number) => line(rs.map(r => [X(r), f(r)])); let grid = ''; for (let r = 1000; r <= end; r += 1000) grid += `<path d="M${X(r)} 30V270" stroke="rgba(236,239,241,.09)" stroke-width="2"/><text x="${X(r)}" y="302" text-anchor="middle" fill="#9da5ac" font-size="23">${r / 1000}</text>`;
  return `<svg class="curve" viewBox="0 0 1000 312" fill="none" role="img" aria-label="Power and torque over engine speed">${grid}${base ? `<path d="${line(rs.map((r, i) => [X(r), Yp(bh[i])]))}${line(rs.map((r, i) => [X(r), Yt(bt[i])]))}" stroke="#7d868d" stroke-width="3" stroke-dasharray="7 7"/>` : ''}<path d="${path(r => Yt(nm(r)))}" stroke="#aab2b8" stroke-width="4"/><path d="${path(r => Yp(hp(r)))}" stroke="var(--neon)" stroke-width="5" style="filter:drop-shadow(0 0 8px var(--neon))"/><path class="rev" d="M0 24V270" stroke="#fff" stroke-width="3" visibility="hidden"/><circle cx="${X(rp)}" cy="${Yp(hp(rp))}" r="7" fill="#fff"/><circle cx="${X(rt)}" cy="${Yt(nm(rt))}" r="7" fill="#aab2b8"/><text x="${Math.min(900, X(rp))}" y="${Yp(hp(rp)) - 20}" text-anchor="middle" fill="#eceff1" font-size="27" font-weight="600">${Math.round(hp(rp))} hp</text><text x="${X(rt)}" y="${Yt(nm(rt)) + 36}" text-anchor="middle" fill="#aab2b8" font-size="25" font-weight="550">${Math.round(nm(rt))} Nm</text><text x="1000" y="302" text-anchor="end" fill="#9da5ac" font-size="23">1000 rpm</text></svg>`;
}
export const revX = (rpm: number, p: EngineParams): number => 46 + (Math.max(1000, Math.min(p.limiter, rpm)) - 1000) / (p.limiter - 1000) * 900;
/** Speed along the stage: this run in neon, the best one before it in grey. One value per step, km/h. */
export function speeds(now: number[], best: number[] | null, km: number): string {
  const hi = Math.ceil(Math.max(120, ...now, ...(best ?? [])) / 40) * 40, X = (i: number, n: number) => 40 + i / (n - 1) * 950, Y = (v: number) => 172 - v / hi * 156, path = (v: number[]) => line(v.map((q, i) => [X(i, v.length), Y(q)])); let grid = ''; for (let v = 0; v <= hi; v += 40) grid += `<path d="M40 ${Y(v)}H990" stroke="rgba(236,239,241,${v ? '.10' : '.3'})" stroke-width="1.5"/>${v % 80 ? '' : `<text x="30" y="${Y(v) + 6}" text-anchor="end" font-size="18" fill="#9da5ac">${v}</text>`}`; for (let k = 1; k < km; k++) grid += `<text x="${40 + k / km * 950}" y="196" text-anchor="middle" font-size="18" fill="#9da5ac">${k} km</text>`;
  return `<svg class="speed" viewBox="0 0 1000 200" fill="none" role="img" aria-label="Speed along the stage in kilometres per hour, this run${best ? ' and the best run before it' : ''}">${grid}${best ? `<path d="${path(best)}" stroke="#8b949b" stroke-width="3" stroke-linejoin="round"/>` : ''}<path d="${path(now)}" stroke="var(--neon)" stroke-width="4" stroke-linejoin="round" style="filter:drop-shadow(0 0 5px var(--neon))"/></svg>`;
}
