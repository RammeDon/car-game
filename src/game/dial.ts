import type { Gauge } from './cars.ts';

/** Rev counter with gear, speed and, in the car that has a turbo, boost. Drawn once per car and then only moved. */
const A0 = -215, A1 = 35; // degrees, clockwise from three o'clock: starts lower left, ends lower right
const deg = (r: number) => A0 + (A1 - A0) * Math.max(0, Math.min(1, r)), at = (a: number, r: number) => [130 + r * Math.cos(a * Math.PI / 180), 130 + r * Math.sin(a * Math.PI / 180)].map(v => v.toFixed(1)).join(' ');
const arc = (a: number, b: number, r: number) => `M${at(a, r)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${at(b, r)}`, arcBack = (a: number, b: number, r: number) => `M${at(a, r)}A${r} ${r} 0 0 0 ${at(b, r)}`;
/** Boost sits in the gap at the bottom, from left to right. */
const B0 = 128, B1 = 52;
/** Pedals outside the dial, as in the car: brake on the left, throttle on the right, filling upwards. */
const THROTTLE = [30, -62], BRAKE = [150, 242], pedal = (p: number[]): string => p[1] < p[0] ? arcBack(p[0], p[1], 126) : arc(p[0], p[1], 126);
const INK = '#eceff1', RED = '#ff3b30';

export function dialArt(G: Gauge): string {
  let ticks = ''; for (let k = 0; k <= G.top / 500; k++) { const v = k * 500, a = deg(v / G.top), big = v % 1000 === 0, c = v >= G.red ? RED : INK; ticks += `<path d="M${at(a, big ? 96 : 103)}L${at(a, 109)}" stroke="${c}" stroke-width="${big ? 2.2 : 1.1}" opacity="${big ? 1 : 0.6}"/>`; if (big) { const [x, y] = at(a, 82).split(' '); ticks += `<text x="${x}" y="${Number(y) + 6}" text-anchor="middle" font-size="18" font-weight="500" fill="${c}">${v / 1000}</text>`; } }
  const boost = G.boost ? `<path d="${arcBack(B0, B1, 114)}" stroke="rgba(236,239,241,.2)" stroke-width="3" fill="none"/><path class="boost" d="${arcBack(B0, B1, 114)}" pathLength="100" stroke-dasharray="0 200" stroke="${INK}" stroke-width="3.5" fill="none"/><text class="b" x="130" y="263" text-anchor="middle" font-size="14" font-weight="500" fill="${INK}" opacity=".85">0.0 bar</text>` : '';
  return `<svg class="dial" viewBox="0 0 260 270" role="img" aria-label="Rev counter"><defs><radialGradient id="pit"><stop offset=".55" stop-color="#050607" stop-opacity=".74"/><stop offset="1" stop-color="#050607" stop-opacity=".34"/></radialGradient></defs>
  <circle cx="130" cy="130" r="121" fill="url(#pit)"/><path d="${arc(A0, A1, 114)}" stroke="rgba(236,239,241,.2)" stroke-width="2.5" fill="none"/><path d="${arc(deg(G.red / G.top), A1, 114)}" stroke="${RED}" stroke-width="3.5" fill="none"/>
  <g class="glow"><path class="revs" d="${arc(A0, A1, 114)}" pathLength="100" stroke-dasharray="0 200" stroke="var(--neon)" stroke-width="4.5" fill="none"/></g>${ticks}${boost}
  ${[['throttle', THROTTLE, '#6fe39a'], ['stop', BRAKE, RED]].map(([k, a, c]) => `<path d="${pedal(a as number[])}" stroke="rgba(236,239,241,.14)" stroke-width="3.5" fill="none"/><path class="${k}" d="${pedal(a as number[])}" pathLength="100" stroke-dasharray="0 200" stroke="${c}" stroke-width="3.5" fill="none"/>`).join('')}
  <g class="needle"><path d="M184 128.800L240 129.500V130.500L184 131.200Z" fill="#fff"/></g><circle class="lamp" cx="130" cy="130" r="50" fill="${RED}" opacity="0"/>
  <text class="g" x="130" y="156" text-anchor="middle" font-size="82" font-weight="600" fill="${INK}">1</text>
  <text class="v" x="130" y="207" text-anchor="middle" font-size="38" font-weight="600" fill="${INK}">0</text><text x="130" y="223" text-anchor="middle" font-size="12.5" fill="${INK}" opacity=".7">km/h</text></svg>`;
}

/** Moves needle, arcs and numbers. Touches the page only where something has changed. */
export class Dial {
  private e: Record<string, Element | null> = {}; private last: Record<string, string> = {}; private needle = 0;
  constructor(root: Element, private G: Gauge) { for (const k of ['revs', 'boost', 'needle', 'g', 'v', 'b', 'lamp', 'throttle', 'stop']) this.e[k] = root.querySelector(`.${k}`); }
  private set(k: string, name: string, v: string): void { const q = `${k}.${name}`, e = this.e[k]; if (!e || this.last[q] === v) return; this.last[q] = v; if (name === 'text') e.textContent = v; else e.setAttribute(name, v); }
  update(rpm: number, gear: number, kmh: number, boost: number, throttle: number, brake: number, blink: number, dt = 1 / 60): void {
    const G = this.G; this.set('throttle', 'stroke-dasharray', `${(throttle * 100).toFixed(0)} 200`); this.set('stop', 'stroke-dasharray', `${(brake * 100).toFixed(0)} 200`);
    this.needle += (rpm - this.needle) * Math.min(1, dt * 28); const r = Math.max(0, Math.min(1, this.needle / G.top)), b = G.boost ? Math.max(0, Math.min(1, boost / G.boost)) : 0;
    this.set('needle', 'transform', `rotate(${deg(r).toFixed(1)} 130 130)`); this.set('revs', 'stroke-dasharray', `${(r * 100).toFixed(1)} 200`); this.set('revs', 'stroke', rpm > G.red ? RED : 'var(--neon)'); this.set('boost', 'stroke-dasharray', `${(b * 100).toFixed(1)} 200`);
    this.set('g', 'text', gear > 0 ? String(gear) : gear < 0 ? 'R' : 'N'); this.set('v', 'text', String(Math.round(kmh))); this.set('b', 'text', `${Math.max(0, boost).toFixed(1)} bar`);
    // The middle lights up when it is time to shift, blinking in the red
    const on = rpm > G.shift && gear > 0 && gear < 6 && (rpm < G.red || blink % 0.16 < 0.08); this.set('lamp', 'opacity', on ? '0.92' : '0');
  }
}
