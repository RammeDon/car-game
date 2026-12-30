import type { Gauge } from './cars.ts';

/** What the driver sees at the lower right, all of it. `launch`: the best revs for the start, only while the car stands on the line. */
export interface Reading { rpm: number; gear: number; kmh: number; boost: number; throttle: number; brake: number; clutch: boolean; launch: [number, number] | null }
/** Look of the instrument: every maker has its own. */
export interface Face { /** Number of light bars from 0 to the end of the scale. */ bars: number; /** Length of a bar at the start and at the end, as a share of the radius. */ from: number; to: number; /** Lean of the bars, radians. */ lean: number; /** Width of a bar against its share of the circle. */ fill: number; /** What runs along the outside: nothing, one thin line of light, two rings, or notches. */ rim?: 'line' | 'rings' | 'notch'; /** Outline of the maker's emblem, 200 units wide. */ emblem?: string }
export const FACE: Face = { bars: 72, from: 0.10, to: 0.20, lean: 0.16, fill: 0.62 };
/** Skarv: straight and even with one line of light. Isegrim: heavy blocks between two rings. Causse: few, long and slanted like tusks. Oroshi: fine blades that grow into a wedge. */
export const FACES: Record<string, Face> = {
  mizuchi: { bars: 84, from: 0.06, to: 0.21, lean: 0.42, fill: 0.68, rim: 'line' },
  saika: { bars: 52, from: 0.19, to: 0.10, lean: -0.24, fill: 0.57, rim: 'notch' },
  benton: { bars: 34, from: 0.16, to: 0.19, lean: 0.09, fill: 0.85, rim: 'rings' },
  rabe: { bars: 90, from: 0.11, to: 0.16, lean: 0, fill: 0.49, rim: 'notch' },
  skarv: { bars: 62, from: 0.135, to: 0.135, lean: 0, fill: 0.50, rim: 'line' }, isegrim: { bars: 42, from: 0.115, to: 0.165, lean: 0, fill: 0.80, rim: 'rings' },
  causse: { bars: 40, from: 0.09, to: 0.235, lean: 0.62, fill: 0.60, rim: 'notch' }, oroshi: { bars: 98, from: 0.035, to: 0.235, lean: 0.30, fill: 0.58 }, harlan: { bars: 48, from: 0.17, to: 0.17, lean: 0, fill: 0.72, rim: 'rings' },
};

const SIZE = 338, C = 176, R = 138, A0 = 140 * Math.PI / 180, A1 = 385 * Math.PI / 180, INK = '#eceff1', RED = '#ff2f2a', TAU = Math.PI * 2;
/** Boost sits lower left, half behind the big one. */
const BX = 50, BY = 276, BR = 42, B0 = 135 * Math.PI / 180, B1 = 405 * Math.PI / 180;
type G2 = CanvasRenderingContext2D;
const mix = (a: number[], b: number[], t: number): number[] => a.map((v, i) => v + (b[i] - v) * t), css = (c: number[], a = 1): string => `rgba(${c.map(v => Math.round(v)).join(',')},${a})`;
function rgb(c: string): number[] { const n = parseInt(c.replace('#', ''), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }

/**
 * Rev counter: a band of light that grows with the revs, gets longer, whiter and at last red, a needle that leaves a trace, shift lights along
 * the top, a gear that snaps over, boost and pedals beside it. Everything that never changes is painted once; every picture only copies a slice
 * of it, so it costs next to nothing.
 */
export class Dial {
  readonly canvas = document.createElement('canvas'); private g: G2; /** What never changes lies on a sheet of its own underneath. */ private under = document.createElement('canvas'); private lit!: HTMLCanvasElement; private hot!: HTMLCanvasElement; private small!: HTMLCanvasElement; private k = 0; private shown = 0; private peak = 0; private hold = 0; private trail: number[] = []; private gear = 0; private snap = 0; private up = 1; private boost = 0; private most = 0; private clutch = 0; private t = 0; private neon: number[]; private key = ''; private rest = 1;
  /** What is on the display right now, for tests and for screen readers. */ readonly now: Reading = { rpm: 0, gear: 1, kmh: 0, boost: 0, throttle: 0, brake: 0, clutch: false, launch: null };
  constructor(root: Element, private G: Gauge, neon: string, private face: Face = FACE) { this.neon = rgb(neon); this.g = this.canvas.getContext('2d')!; this.canvas.className = 'dial'; this.canvas.setAttribute('role', 'img'); this.canvas.setAttribute('aria-label', 'Rev counter'); this.under.className = 'dial'; this.under.setAttribute('aria-hidden', 'true'); root.replaceChildren(this.under, this.canvas); this.fit(); }
  private at(v: number): number { return A0 + (A1 - A0) * Math.max(0, Math.min(1, v / this.G.top)); }
  /** Paint for the size it has on this screen. */
  private fit(): void {
    const w = Math.max(120, this.canvas.clientWidth || 300) * Math.min(3, devicePixelRatio || 1), k = w / SIZE; if (Math.abs(k - this.k) < 0.01 && this.canvas.width) return; this.k = k; this.sprites.clear(); this.canvas.width = this.canvas.height = Math.round(w);
    const layer = (f: (g: G2) => void): HTMLCanvasElement => { const c = document.createElement('canvas'); c.width = c.height = this.canvas.width; const g = c.getContext('2d')!; g.scale(k, k); f(g); return c; };
    { const u = this.under, g = u.getContext('2d')!; u.width = u.height = this.canvas.width; g.scale(k, k); this.paintBase(g); } this.lit = layer(g => this.paintBars(g, 1)); this.hot = layer(g => this.paintBars(g, 2)); this.small = layer(g => this.paintBoost(g)); this.key = '';
  }
  private font(g: G2, px: number, weight = 600, stretch: CanvasFontStretch = 'ultra-condensed'): void { g.font = `${weight} ${px}px Saira, "Arial Narrow", sans-serif`; g.fontStretch = stretch; }
  /** One light bar, leaning into the turn, a little longer the higher it stands. */
  private bar(g: G2, i: number, grow = 0): void {
    const F = this.face, a = A0 + (A1 - A0) * (i + 0.5) / F.bars, w = (A1 - A0) / F.bars * F.fill / 2, len = R * (F.from + (F.to - F.from) * (i / F.bars) ** 1.4), ro = R + grow, ri = R - len - grow, l = F.lean * len / R; g.moveTo(C + Math.cos(a - w) * ro, C + Math.sin(a - w) * ro); g.arc(C, C, ro, a - w, a + w); g.lineTo(C + Math.cos(a + w * 0.8 - l) * ri, C + Math.sin(a + w * 0.8 - l) * ri); g.lineTo(C + Math.cos(a - w * 0.8 - l) * ri, C + Math.sin(a - w * 0.8 - l) * ri); g.closePath();
  }
  private paintBase(g: G2): void {
    const G = this.G, F = this.face; let q = g.createRadialGradient(C, C, 20, C, C, R + 13); q.addColorStop(0, 'rgba(5,6,8,.86)'); q.addColorStop(0.72, 'rgba(5,6,8,.72)'); q.addColorStop(1, 'rgba(5,6,8,.46)'); g.fillStyle = q; g.beginPath(); g.arc(C, C, R + 13, 0, TAU); g.fill();
    // Dark glass: a rim that catches light above, a second ring where the bars end, a faint sheen
    q = g.createLinearGradient(C - 90, C - R, C + 60, C + R) as unknown as CanvasGradient; q.addColorStop(0, 'rgba(255,255,255,.55)'); q.addColorStop(0.35, 'rgba(255,255,255,.12)'); q.addColorStop(0.7, 'rgba(255,255,255,.05)'); q.addColorStop(1, 'rgba(255,255,255,.26)'); g.strokeStyle = q; g.lineWidth = 1.6; g.beginPath(); g.arc(C, C, R + 12, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(236,239,241,.16)'; g.lineWidth = 1; g.beginPath(); g.arc(C, C, R * 0.60, A0 - 0.02, A1 + 0.02); g.stroke(); q = g.createLinearGradient(0, C - R, 0, C); q.addColorStop(0, 'rgba(255,255,255,.075)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.arc(C, C, R + 9, Math.PI, TAU); g.quadraticCurveTo(C, C - 52, C - R - 9, C); g.fill();
    for (let i = 0; i < F.bars; i++) { const v = (i + 0.5) / F.bars * G.top; g.fillStyle = v >= G.red ? 'rgba(255,47,42,.30)' : 'rgba(236,239,241,.13)'; g.beginPath(); this.bar(g, i); g.fill(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; for (let v = 0; v <= G.top; v += 1000) { const a = this.at(v), r = R * 0.70; this.font(g, 17, 600); g.fillStyle = v >= G.red ? RED : 'rgba(236,239,241,.88)'; g.fillText(String(v / 1000), C + Math.cos(a) * r, C + Math.sin(a) * r + 1); }
    this.font(g, 11, 500, 'condensed'); g.fillStyle = 'rgba(236,239,241,.6)'; g.fillText('km/h', C, C + 84);
    if (F.rim === 'line') { g.strokeStyle = css(this.neon, 0.9); g.shadowColor = css(this.neon); g.shadowBlur = 8 * this.k; g.lineWidth = 1.5; g.beginPath(); g.arc(C, C, R + 5.5, A0, this.at(G.red)); g.stroke(); g.shadowBlur = 0; g.strokeStyle = RED; g.lineWidth = 2; g.beginPath(); g.arc(C, C, R + 5.5, this.at(G.red), A1); g.stroke(); }
    if (F.rim === 'rings') for (const r of [R + 5, R * 0.80]) { g.strokeStyle = 'rgba(236,239,241,.34)'; g.lineWidth = r > R ? 2.2 : 1.1; g.beginPath(); g.arc(C, C, r, A0, A1); g.stroke(); }
    if (F.rim === 'notch') for (let v = 0; v <= G.top; v += 500) { const a = this.at(v), big = v % 1000 === 0; g.strokeStyle = v >= G.red ? RED : `rgba(236,239,241,${big ? 0.8 : 0.4})`; g.lineWidth = big ? 2.6 : 1.4; g.beginPath(); g.moveTo(C + Math.cos(a) * (R + 3), C + Math.sin(a) * (R + 3)); g.lineTo(C + Math.cos(a + 0.03) * (R + 9), C + Math.sin(a + 0.03) * (R + 9)); g.stroke(); }
    if (F.emblem) { g.save(); g.translate(C, C + 113); g.scale(0.155, 0.155); g.fillStyle = css(mix(this.neon, [255, 255, 255], 0.35), 0.92); g.shadowColor = css(this.neon); g.shadowBlur = 7 * this.k; g.fill(new Path2D(F.emblem), 'evenodd'); g.restore(); }
    for (const [a, b] of [[-0.62, 0.62], [Math.PI + 0.62, Math.PI - 0.62]]) { g.strokeStyle = 'rgba(236,239,241,.13)'; g.lineWidth = 3.4; g.beginPath(); g.arc(C, C, R + 19, a, b, a > b); g.stroke(); }
  }
  /** The boost gauge lies over the big one. */
  private paintBoost(g: G2): void {
    const G = this.G; g.textAlign = 'center'; g.textBaseline = 'middle'; if (G.boost) { const q = g.createRadialGradient(BX, BY, 6, BX, BY, BR + 5); q.addColorStop(0, 'rgba(5,6,8,.97)'); q.addColorStop(1, 'rgba(5,6,8,.93)'); g.fillStyle = q; g.beginPath(); g.arc(BX, BY, BR + 5, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1.2; g.stroke(); for (let i = 0; i <= 10; i++) { const a = B0 + (B1 - B0) * i / 10, big = i % 5 === 0; g.strokeStyle = i >= 9 ? RED : `rgba(236,239,241,${big ? 0.9 : 0.4})`; g.lineWidth = big ? 1.8 : 1; g.beginPath(); g.moveTo(BX + Math.cos(a) * (BR - (big ? 8 : 5)), BY + Math.sin(a) * (BR - (big ? 8 : 5))); g.lineTo(BX + Math.cos(a) * BR, BY + Math.sin(a) * BR); g.stroke(); } this.font(g, 9.5, 500, 'condensed'); g.fillStyle = 'rgba(236,239,241,.6)'; g.fillText('bar', BX, BY + 32); }
  }
  /** All bars lit, with their glow: `level` 1 as they stay behind the needle, 2 the bright edge where the needle is. */
  private paintBars(g: G2, level: number): void {
    const F = this.face, G = this.G, white = [255, 255, 255]; for (let pass = 0; pass < 2; pass++) for (let i = 0; i < F.bars; i++) {
      const v = (i + 0.5) / F.bars, red = v * G.top >= G.red, base = red ? rgb(RED) : mix(this.neon, white, 0.10 + 0.55 * Math.max(0, v * G.top / G.red - 0.55) / 0.45), c = level === 2 ? mix(base, white, 0.72) : base; g.save(); if (!pass) { g.shadowColor = css(red ? rgb(RED) : this.neon, level === 2 ? 1 : 0.85); g.shadowBlur = (level === 2 ? 17 : 9 + 7 * v) * this.k; } g.fillStyle = css(c, pass ? 1 : 0.55); g.beginPath(); this.bar(g, i, level === 2 ? 1.6 : 0); g.fill(); g.restore();
    }
  }
  /** Lines with a glow. Laid over each other in three widths: looks like a blur, which would have to be worked out anew for every picture. */
  private lit3(path: (g: G2) => void, c: string, wide: number, blur: number): void { const g = this.g; g.strokeStyle = c; for (const [w, a] of [[1.15, 0.10], [0.65, 0.17], [0.28, 0.30]]) { g.globalAlpha = a; g.lineWidth = wide + blur * w; g.beginPath(); path(g); g.stroke(); } g.globalAlpha = 1; g.lineWidth = wide; g.beginPath(); path(g); g.stroke(); }
  /** Small things with a glow, painted once per colour. `f` paints around the middle of a square of `size`. */
  private sprites = new Map<string, HTMLCanvasElement>(); private sprite(key: string, size: number, f: (g: G2) => void): HTMLCanvasElement { let c = this.sprites.get(key); if (!c) { if (this.sprites.size > 40) this.sprites.clear(); c = document.createElement('canvas'); c.width = c.height = Math.ceil(size * this.k); const g = c.getContext('2d')!; g.scale(this.k, this.k); g.translate(size / 2, size / 2); f(g); this.sprites.set(key, c); } return c; }
  /** A slice of a painted layer. */
  private slice(layer: HTMLCanvasElement, a: number, b: number, alpha: number): void { if (b <= a || alpha <= 0.01) return; const g = this.g; g.save(); g.beginPath(); g.moveTo(C, C); g.arc(C, C, R + 34, a, b); g.closePath(); g.clip(); g.globalAlpha = alpha; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(layer, 0, 0); g.restore(); }
  update(o: Reading, dt = 1 / 60): void {
    Object.assign(this.now, o); this.t += dt; if (Math.floor(this.t * 2) !== Math.floor((this.t - dt) * 2)) this.fit(); const G = this.G, k = Math.min(1, dt * 26); this.shown += (o.rpm - this.shown) * k; const v = Math.max(0, this.shown);
    // The highest point stays for a moment and then falls back
    if (v >= this.peak) { this.peak = v; this.hold = 0.35; } else if ((this.hold -= dt) < 0) this.peak = Math.max(v, this.peak - dt * G.top * 0.9);
    if (o.gear !== this.gear) { this.up = o.gear > this.gear ? 1 : -1; this.gear = o.gear; this.snap = 1; } this.snap = Math.max(0, this.snap - dt / 0.17); this.boost += (Math.max(0, o.boost) - this.boost) * Math.min(1, dt * 16); this.most = Math.max(this.boost, this.most - dt * 0.35); this.clutch += ((o.clutch ? 1 : 0) - this.clutch) * Math.min(1, dt * 22);
    // At most about 60 pictures a second: nobody reads a dial faster. And when nothing moved it stays as it is
    if ((this.rest += dt) < 0.0155) return; this.rest = Math.min(0.0155, this.rest - 0.0155);
    const key = `${v.toFixed(0)}|${this.peak.toFixed(0)}|${o.gear}|${Math.round(o.kmh)}|${this.boost.toFixed(2)}|${this.most.toFixed(2)}|${o.throttle.toFixed(2)}|${o.brake.toFixed(2)}|${this.snap.toFixed(2)}|${this.clutch.toFixed(2)}|${o.launch?.join()}|${this.trail.length ? this.trail[0].toFixed(0) : ''}|${o.rpm > G.red ? this.t.toFixed(2) : ''}`; if (key === this.key) return; this.key = key; this.draw(o, v);
    this.trail.unshift(v); if (this.trail.length > 7) this.trail.pop();
  }
  private draw(o: Reading, v: number): void {
    const g = this.g, G = this.G, k = this.k, step = (A1 - A0) / this.face.bars, snapTo = (a: number) => A0 + Math.round((a - A0) / step) * step, a = this.at(v), edge = snapTo(a), over = o.rpm > G.red, beat = over ? 0.5 + 0.5 * Math.cos(this.t * 46) : 0;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.canvas.width, this.canvas.height); g.setTransform(k, 0, 0, k, 0, 0);
    if (over) this.lit3(q => q.arc(C, C, R + 12, 0, TAU), css(rgb(RED), 0.35 + 0.65 * beat), 3, 16);
    this.slice(this.lit, edge, snapTo(this.at(this.peak)), 0.30); this.slice(this.lit, A0 - 0.03, edge, 1); this.slice(this.hot, Math.max(A0, edge - step * 3), edge, 0.95);
    // Where to hold the revs for the start
    if (o.launch) { const [p, q] = o.launch, good = o.rpm >= p && o.rpm <= q, c = good ? '#7dffa8' : 'rgba(125,255,168,.6)'; this.lit3(u => u.arc(C, C, R + 6, this.at(p), this.at(q)), c, good ? 5 : 3, good ? 14 : 5); }
    // The needle, and where it has just been
    const needle = (b: number, alpha: number, wide: number): void => { g.save(); g.translate(C, C); g.rotate(b); g.globalAlpha = alpha; g.beginPath(); g.moveTo(R * 0.52, -wide); g.lineTo(R * 1.03, -0.5); g.lineTo(R * 1.03, 0.5); g.lineTo(R * 0.52, wide); g.closePath(); g.fill(); g.restore(); };
    g.fillStyle = over ? RED : css(this.neon); this.trail.forEach((q, i) => { if (Math.abs(q - v) > G.top * 0.004) needle(this.at(q), 0.30 * (1 - i / 7), 2.4); }); { const L = R * 0.51 + 40, tone = over ? RED : css(this.neon), im = this.sprite(`needle ${tone}`, L, q => { q.shadowColor = tone; q.shadowBlur = 11 * k; q.fillStyle = '#ffffff'; q.beginPath(); q.moveTo(-R * 0.255, -2); q.lineTo(R * 0.255, -0.5); q.lineTo(R * 0.255, 0.5); q.lineTo(-R * 0.255, 2); q.closePath(); q.fill(); }); g.save(); g.translate(C, C); g.rotate(a); g.translate(R * 0.775, 0); g.drawImage(im, -L / 2, -L / 2, L, L); g.restore(); }
    // Shift lights: they close in from both sides and flash together when it is time
    const lo = G.shift * 0.80, n = 10, part = Math.max(0, Math.min(1, (o.rpm - lo) / (G.shift - lo))), now = o.rpm >= G.shift && o.gear > 0, on = now ? this.t * 13 % 1 < 0.55 : true; for (let i = 0; i < n; i++) { const pair = Math.min(i, n - 1 - i) / (n / 2 - 0.5), b = -Math.PI / 2 + (i - (n - 1) / 2) * 0.088, x = C + Math.cos(b) * (R + 21), y = C + Math.sin(b) * (R + 21), lit = o.gear > 0 && part > pair * 0.92 + 0.02 && on, c = now ? '#ffffff' : pair < 0.34 ? css(this.neon) : pair < 0.7 ? '#ffd36a' : RED; if (lit) g.drawImage(this.sprite(`light ${c}`, 48, q => { q.fillStyle = c; q.shadowColor = now ? css(this.neon) : c; q.shadowBlur = 12 * k; q.beginPath(); q.arc(0, 0, 4, 0, TAU); q.fill(); }), x - 24, y - 24, 48, 48); else { g.fillStyle = 'rgba(236,239,241,.15)'; g.beginPath(); g.arc(x, y, 3.2, 0, TAU); g.fill(); } }
    // Gear: comes in from the side it was shifted from, large, and settles
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const s = this.snap, name = o.gear > 0 ? String(o.gear) : o.gear < 0 ? 'R' : 'N'; g.save(); g.translate(C, C + 26 + this.up * s * s * 15); const big = 1 + 0.28 * s * s; g.scale(big, big); this.font(g, 104, 650); g.fillStyle = s > 0.01 ? css(mix([236, 239, 241], mix(this.neon, [255, 255, 255], 0.45), s)) : INK; if (s > 0.01) { g.shadowColor = css(this.neon); g.shadowBlur = 26 * s * k; } g.globalAlpha = 1 - 0.35 * s; g.fillText(name, 0, 0); g.restore();
    this.font(g, 44, 600); g.fillStyle = INK; g.fillText(String(Math.round(o.kmh)), C, C + 68);
    if (this.clutch > 0.02) { g.globalAlpha = this.clutch; g.fillStyle = '#ffd36a'; g.shadowColor = '#ffb020'; g.shadowBlur = 9 * k; this.font(g, 12.5, 650, 'condensed'); g.fillText('CLUTCH', C, C - 62); g.shadowBlur = 0; g.globalAlpha = 1; }
    // Pedals: brake on the left, throttle on the right, filling upwards
    const pedal = (x: number, from: number, to: number, c: string): void => { if (x < 0.01) return; const b = from + (to - from) * x; this.lit3(q => q.arc(C, C, R + 19, from, b, b < from), c, 3.4, 7); }; pedal(o.throttle, 0.62, -0.62, '#6fe39a'); pedal(o.brake, Math.PI - 0.62, Math.PI + 0.62, '#ff5a48');
    if (G.boost) {
      { const e = BR + 7, q = 2 * e * k; g.drawImage(this.small, (BX - e) * k, (BY - e) * k, q, q, BX - e, BY - e, 2 * e, 2 * e); } const f = (x: number) => B0 + (B1 - B0) * Math.max(0, Math.min(1.04, x / G.boost)), b = f(this.boost), c = css(this.neon); this.lit3(q => q.arc(BX, BY, BR - 12, B0, Math.max(B0 + 0.01, b)), c, 3, 8); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.6; const m = f(this.most); g.beginPath(); g.moveTo(BX + Math.cos(m) * (BR - 9), BY + Math.sin(m) * (BR - 9)); g.lineTo(BX + Math.cos(m) * BR, BY + Math.sin(m) * BR); g.stroke();
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(BX + Math.cos(b) * 15, BY + Math.sin(b) * 15); g.lineTo(BX + Math.cos(b) * (BR - 4), BY + Math.sin(b) * (BR - 4)); g.stroke(); g.lineCap = 'butt'; g.textBaseline = 'middle'; this.font(g, 17, 600); g.fillStyle = INK; g.fillText(this.boost.toFixed(1), BX, BY + 1); g.textBaseline = 'alphabetic';
    }
  }
}
