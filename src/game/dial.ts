/** Rev counter with gear, speed and boost, drawn once and then only moved. */
export const SHIFT = 6100, RED = 6800, TOP = 8000, BOOST = 2;
const A0 = -215, A1 = 35; // degrees, clockwise from three o'clock: starts lower left, ends lower right
const deg = (r: number) => A0 + (A1 - A0) * Math.max(0, Math.min(1, r)), at = (a: number, r: number) => [130 + r * Math.cos(a * Math.PI / 180), 130 + r * Math.sin(a * Math.PI / 180)].map(v => v.toFixed(1)).join(' ');
const arc = (a: number, b: number, r: number) => `M${at(a, r)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${at(b, r)}`;
/** Boost sits in the gap at the bottom, from left to right. */
const B0 = 128, B1 = 52, boostAt = (bar: number) => B0 + (B1 - B0) * Math.max(0, Math.min(1, bar / BOOST));
const arcBack = (a: number, b: number, r: number) => `M${at(a, r)}A${r} ${r} 0 0 0 ${at(b, r)}`;

/** Pedals outside the dial, as in the car: brake on the left, throttle on the right, filling upwards. */
const THROTTLE = [30, -62], BRAKE = [150, 242], pedal = (p: number[]): string => p[1] < p[0] ? arcBack(p[0], p[1], 126) : `M${at(p[0], 126)}A126 126 0 0 1 ${at(p[1], 126)}`;

export function dialArt(): string {
  let ticks = ''; for (let k = 0; k <= TOP / 500; k++) { const v = k * 500, a = deg(v / TOP), big = v % 1000 === 0, c = v >= RED ? '#ff5a3c' : '#f3f5f2'; ticks += `<path d="M${at(a, big ? 97 : 103)}L${at(a, 111)}" stroke="${c}" stroke-width="${big ? 3 : 1.6}"/>`; if (big) { const [x, y] = at(a, 83).split(' '); ticks += `<text x="${x}" y="${Number(y) + 5.5}" text-anchor="middle" font-size="16" font-weight="600" fill="${c}">${v / 1000}</text>`; } }
  let bar = ''; for (const v of [0, 1, 2]) bar += `<path d="M${at(boostAt(v), 104)}L${at(boostAt(v), 113)}" stroke="#f3f5f2" stroke-width="2"/>`;
  return `<svg class="dial" viewBox="0 0 260 270" role="img" aria-label="Rev counter and turbo boost">
  <circle cx="130" cy="130" r="122" fill="rgba(8,11,10,.52)"/><path d="${arc(A0, A1, 114)}" stroke="rgba(255,255,255,.22)" stroke-width="6" fill="none"/><path class="revs" d="${arc(A0, A1, 114)}" pathLength="100" stroke-dasharray="0 200" stroke="#ffab0f" stroke-width="6" fill="none"/><path d="${arc(deg(RED / TOP), A1, 114)}" stroke="#ff4a2e" stroke-width="6" fill="none"/>${ticks}
  <path d="${arcBack(B0, B1, 114)}" stroke="rgba(255,255,255,.22)" stroke-width="6" fill="none"/><path class="boost" d="${arcBack(B0, B1, 114)}" pathLength="100" stroke-dasharray="0 200" stroke="#5cc8ff" stroke-width="6" fill="none"/>${bar}
  ${[['throttle', THROTTLE, '#7fe08a'], ['stop', BRAKE, '#ff4a2e']].map(([k, a, c]) => `<path d="${pedal(a as number[])}" stroke="rgba(255,255,255,.16)" stroke-width="5" fill="none"/><path class="${k}" d="${pedal(a as number[])}" pathLength="100" stroke-dasharray="0 200" stroke="${c}" stroke-width="5" fill="none"/>`).join('')}
  <g class="needle"><path d="M130 126L${130 + 92} 130L130 134L118 130Z" fill="#ff4a2e"/></g><circle class="lamp" cx="130" cy="130" r="47" fill="#0b0f0d" stroke="rgba(255,255,255,.4)" stroke-width="3"/>
  <text class="g" x="130" y="149" text-anchor="middle" font-size="56" font-weight="700" fill="#f3f5f2">1</text>
  <text class="v" x="130" y="206" text-anchor="middle" font-size="31" font-weight="700" fill="#f3f5f2">0</text><text x="130" y="221" text-anchor="middle" font-size="11.5" fill="#f3f5f2" opacity=".75">km/h</text><text class="b" x="130" y="265" text-anchor="middle" font-size="13.5" font-weight="600" fill="#8fdcff">0.0 bar</text></svg>`;
}

/** Moves needle, arcs and numbers. Touches the page only where something has changed. */
export class Dial {
  private e: Record<string, Element> = {}; private last: Record<string, string> = {}; private needle = 0;
  constructor(root: Element) { for (const k of ['revs', 'boost', 'needle', 'g', 'v', 'b', 'lamp', 'throttle', 'stop']) this.e[k] = root.querySelector(`.${k}`)!; }
  private set(k: string, name: string, v: string): void { const q = `${k}.${name}`; if (this.last[q] === v) return; this.last[q] = v; if (name === 'text') this.e[k].textContent = v; else this.e[k].setAttribute(name, v); }
  update(rpm: number, gear: number, kmh: number, boost: number, throttle: number, brake: number, blink: number, dt = 1 / 60): void {
    this.set('throttle', 'stroke-dasharray', `${(throttle * 100).toFixed(0)} 200`); this.set('stop', 'stroke-dasharray', `${(brake * 100).toFixed(0)} 200`);
    this.needle += (rpm - this.needle) * Math.min(1, dt * 28); const r = Math.max(0, Math.min(1, this.needle / TOP)), b = Math.max(0, Math.min(1, boost / BOOST));
    this.set('needle', 'transform', `rotate(${deg(r).toFixed(1)} 130 130)`); this.set('revs', 'stroke-dasharray', `${(r * 100).toFixed(1)} 200`); this.set('revs', 'stroke', rpm > RED ? '#ff4a2e' : rpm > SHIFT ? '#ff9a2e' : '#ffab0f'); this.set('boost', 'stroke-dasharray', `${(b * 100).toFixed(1)} 200`);
    this.set('g', 'text', gear > 0 ? String(gear) : gear < 0 ? 'R' : 'N'); this.set('v', 'text', String(Math.round(kmh))); this.set('b', 'text', `${Math.max(0, boost).toFixed(1)} bar`);
    // The middle lights up when it is time to shift, blinking in the red
    const on = rpm > SHIFT && gear > 0 && gear < 6 && (rpm < RED || blink % 0.16 < 0.08); this.set('lamp', 'fill', on ? '#e8321c' : '#0b0f0d'); this.set('lamp', 'stroke', on ? '#ffd2c8' : 'rgba(255,255,255,.4)');
  }
}
