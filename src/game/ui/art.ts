import { BOOST_NOTE, fullTorque } from './carfacts.ts';
import type { Card } from './cards.ts';

/** Surface scratches for the amber slabs, drawn once and used as a mask: opaque with worn gaps. */
export function grit(): string {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d')!; let seed = 9; const R = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 256); g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 170; i++) { const x = R() * 1024, y = R() * 256, l = 20 + R() * R() * 260; g.globalAlpha = 0.12 + R() * 0.5; g.lineWidth = 0.4 + R() * R() * 2.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y - l * (0.05 + R() * 0.1)); g.stroke(); }
  for (let i = 0; i < 900; i++) { g.globalAlpha = 0.2 + R() * 0.7; const r = R() ** 5 * 5 + 0.4; g.beginPath(); g.ellipse(R() * 1024, R() * 256, r * 1.8, r, -0.1, 0, 7); g.fill(); } return `url(${c.toDataURL('image/png')})`;
}

const W = 1000, H = 520;
/** A stage from above, as large as fits. `pathLength` 100, so that a part of it can be drawn. */
export function route(c: Card, cls = ''): string {
  // Turned so that the long side lies across
  let best = 0, tall = 1e9; for (let k = 0; k < 36; k++) { const a = k * Math.PI / 36, v = c.route.map(([x, z]) => x * Math.sin(a) + z * Math.cos(a)), h = Math.max(...v) - Math.min(...v); if (h < tall) { tall = h; best = a; } }
  const q = c.route.map(([x, z]) => [x * Math.cos(best) - z * Math.sin(best), x * Math.sin(best) + z * Math.cos(best)]), lo = [0, 1].map(i => Math.min(...q.map(p => p[i]))), hi = [0, 1].map(i => Math.max(...q.map(p => p[i]))), k = Math.min((W - 60) / (hi[0] - lo[0]), (H - 60) / (hi[1] - lo[1])), P = q.map(p => [W / 2 + (p[0] - (lo[0] + hi[0]) / 2) * k, H / 2 + (p[1] - (lo[1] + hi[1]) / 2) * k]);
  const d = P.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(''), a = P[0], b = P[P.length - 1];
  return `<svg viewBox="0 0 ${W} ${H}" class="route ${cls}" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}" stroke="rgba(246,242,231,.20)" stroke-width="15"/><path class="done" d="${d}" pathLength="100" stroke="#ffab0f" stroke-width="7"/><circle cx="${a[0]}" cy="${a[1]}" r="13" fill="#0b0c0e" stroke="#f6f2e7" stroke-width="6"/><path d="M${b[0] - 14} ${b[1] - 14}h28v28h-28z" fill="#f6f2e7" stroke="#0b0c0e" stroke-width="5"/></svg>`;
}
/** Heights from start to finish. */
export function hills(c: Card): string {
  const lo = Math.min(...c.heights), hi = Math.max(...c.heights), n = c.heights.length, P = c.heights.map((h, i) => `${(i / (n - 1) * W).toFixed(1)} ${(92 - (h - lo) / Math.max(12, hi - lo) * 80).toFixed(1)}`); return `<svg viewBox="0 0 ${W} 96" preserveAspectRatio="none" style="height:6rem" aria-hidden="true"><path d="M0 96L${P.join('L')}L${W} 96Z" fill="rgba(77,184,255,.20)"/><path d="M${P.join('L')}" fill="none" stroke="#4db8ff" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>`;
}
/** Power and torque over engine speed, from the numbers the engine really runs on. */
export function curves(): string {
  const X = (r: number) => 46 + (r - 1000) / 6500 * 900, Yp = (v: number) => 270 - v / 400 * 240, Yt = (v: number) => 270 - v / 700 * 240, rs = Array.from({ length: 66 }, (_, i) => 1000 + i * 100), line = (f: (r: number) => number) => `M${rs.map(r => `${X(r).toFixed(1)} ${f(r).toFixed(1)}`).join('L')}`, hp = (r: number) => fullTorque(r) * r / 9549 * 1.36;
  const best = (f: (r: number) => number) => rs.reduce((a, r) => f(r) > f(a) ? r : a, rs[0]), rp = best(hp), rt = best(fullTorque); let grid = ''; for (let r = 1000; r <= 7000; r += 1000) grid += `<path d="M${X(r)} 30V270" stroke="rgba(246,242,231,.10)" stroke-width="2"/><text x="${X(r)}" y="302" text-anchor="middle" fill="#bdb8aa" font-size="23">${r / 1000}</text>`;
  return `<svg class="curve" viewBox="0 0 1000 312" fill="none" role="img" aria-label="Power and torque over engine speed. ${BOOST_NOTE}">${grid}<path d="${line(r => Yt(fullTorque(r)))}" stroke="#4db8ff" stroke-width="6"/><path d="${line(r => Yp(hp(r)))}" stroke="#ffab0f" stroke-width="7"/><path class="rev" d="M0 24V270" stroke="#f6f2e7" stroke-width="4" visibility="hidden"/><circle cx="${X(rp)}" cy="${Yp(hp(rp))}" r="9" fill="#ffab0f"/><circle cx="${X(rt)}" cy="${Yt(fullTorque(rt))}" r="9" fill="#4db8ff"/><text x="${X(rp) + 6}" y="${Yp(hp(rp)) - 18}" text-anchor="middle" fill="#ffab0f" font-size="27" font-weight="700">${Math.round(hp(rp))} hp</text><text x="${X(rt) - 16}" y="${Yt(fullTorque(rt)) - 14}" text-anchor="end" fill="#4db8ff" font-size="27" font-weight="700">${Math.round(fullTorque(rt))} Nm</text><text x="1000" y="302" text-anchor="end" fill="#bdb8aa" font-size="23">1000 rpm</text></svg>`;
}
export const revX = (rpm: number): number => 46 + (Math.max(1000, Math.min(7500, rpm)) - 1000) / 6500 * 900;
