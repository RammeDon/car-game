import type { PadKind } from './input.ts';

/** Names on the buttons, by position: bottom, right, left, top, shoulders, triggers, small buttons. */
const NAMES: Record<PadKind, { face: string[]; lb: string; rb: string; lt: string; rt: string; back: string; menu: string }> = {
  xbox: { face: ['A', 'B', 'X', 'Y'], lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', back: 'View', menu: 'Menu' }, other: { face: ['1', '2', '3', '4'], lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', back: 'Select', menu: 'Start' },
  playstation: { face: ['cross', 'circle', 'square', 'triangle'], lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', back: 'Create', menu: 'Options' }, nintendo: { face: ['B', 'A', 'Y', 'X'], lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', back: '−', menu: '+' },
};
const COLOR: Record<PadKind, string[]> = { xbox: ['#7fd36a', '#ff7a66', '#6fb2ff', '#ffd64a'], playstation: ['#8db4ff', '#ff8f8f', '#f0a6d8', '#7fdcc0'], nintendo: Array(4).fill('#f3f5f2'), other: Array(4).fill('#f3f5f2') };
const shape = (n: string, x: number, y: number, c: string): string => {
  const s = `fill="none" stroke="${c}" stroke-width="2.4"`; return n === 'cross' ? `<path d="M${x - 5} ${y - 5}l10 10m0-10l-10 10" ${s}/>` : n === 'circle' ? `<circle cx="${x}" cy="${y}" r="5.6" ${s}/>` : n === 'square' ? `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" ${s}/>` : n === 'triangle' ? `<path d="M${x} ${y - 6.4}l6 10.4h-12z" ${s}/>` : `<text x="${x}" y="${y + 4.8}" text-anchor="middle" font-size="13.5" font-weight="700" fill="${c}">${n}</text>`;
};

/** A controller with a line from every button that does something to what it does. */
export function padArt(kind: PadKind): string {
  const N = NAMES[kind], C = COLOR[kind], ps = kind === 'playstation' || kind === 'other', stick = ps ? [300, 187] : [260, 137], cross = ps ? [260, 137] : [300, 187], F = [[442, 160], [465, 137], [419, 137], [442, 114]];
  const line = (d: string) => `<path d="${d}" fill="none" stroke="var(--neon)" stroke-width="1.6" opacity=".75"/>`, dot = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="2.6" fill="var(--neon)"/>`;
  const label = (x: number, y: number, side: -1 | 1, name: string, does: string) => `<text x="${x}" y="${y}" text-anchor="${side < 0 ? 'end' : 'start'}" font-size="16.5" fill="#f3f5f2"><tspan font-weight="600">${does}</tspan>${name ? `<tspan x="${x}" dy="15" font-size="12.5" opacity=".7">${name}</tspan>` : ''}</text>`;
  const right = (y: number, from: number[], via: string, name: string, does: string) => line(`M${from[0]} ${from[1]}${via}L548 ${y}`) + dot(from[0], from[1]) + label(556, y + 3, 1, name, does), left = (y: number, from: number[], via: string, name: string, does: string) => line(`M${from[0]} ${from[1]}${via}L152 ${y}`) + dot(from[0], from[1]) + label(144, y + 3, -1, name, does);
  const pod = (p: number[]) => `<circle cx="${p[0]}" cy="${p[1]}" r="23" fill="#151a18" stroke="#5c6863" stroke-width="2"/><circle cx="${p[0]}" cy="${p[1]}" r="15" fill="#262e2a" stroke="#79857f" stroke-width="1.5"/>`;
  const word = (n: string) => ({ cross: 'Cross', circle: 'Circle', square: 'Square', triangle: 'Triangle' })[n] ?? n, [bx, by] = cross;
  return `<svg viewBox="0 0 700 318" role="img" aria-label="Controller layout">
  <g fill="#2a332f" stroke="#5c6863" stroke-width="2"><path d="M246 58q4-24 26-26h16q14 1 14 14v12z"/><path d="M454 58q-4-24-26-26h-16q-14 1-14 14v12z"/><path d="M232 82q4-18 22-19h42q12 0 14 12v10z"/><path d="M468 82q-4-18-22-19h-42q-12 0-14 12v10z"/></g>
  <path d="M250 80C290 70 410 70 450 80C494 88 528 190 533 246C536 288 494 296 472 266C456 244 440 228 416 228H284C260 228 244 244 228 266C206 296 164 288 167 246C172 190 206 88 250 80Z" fill="#1d2421" stroke="#79857f" stroke-width="2.4"/>
  ${kind === 'playstation' ? '<rect x="322" y="88" width="56" height="38" rx="6" fill="#262e2a" stroke="#5c6863" stroke-width="2"/>' : ''}${pod(stick)}${pod([400, 187])}
  <path d="M${bx - 7} ${by - 21}h14v14h14v14h-14v14h-14v-14h-14v-14h14z" fill="#262e2a" stroke="#79857f" stroke-width="1.8"/><path d="M${bx - 5} ${by - 19}h10v11h-10z" fill="var(--neon)"/>
  <g fill="#262e2a" stroke="#79857f" stroke-width="1.8"><circle cx="310" cy="${ps ? 104 : 137}" r="7.5"/><circle cx="390" cy="${ps ? 104 : 137}" r="7.5"/>${F.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11.5"/>`).join('')}</g>${F.map(([x, y], i) => shape(N.face[i], x, y, C[i])).join('')}
  ${line(`M310 ${ps ? 96 : 129}V22`) + dot(310, ps ? 96 : 129) + label(302, 17, -1, '', `Back to the road (${N.back})`) + line(`M390 ${ps ? 96 : 129}V22`) + dot(390, ps ? 96 : 129) + label(398, 17, 1, '', `Pause (${N.menu})`)}
  ${left(44, [262, 44], '', N.lt, 'Brake')}${left(80, [248, 74], '', N.lb, 'Clutch')}${ps ? left(114, [260, 122], 'L250 114', 'D-pad up', 'Lamps') + left(148, [245, 137], 'L232 148', 'D-pad left, right, down: off', 'Songs') + left(196, [286, 187], 'L276 196', 'Left stick', 'Steer') : left(137, [246, 137], '', 'Left stick', 'Steer') + left(177, [300, 172], 'L282 177', 'D-pad up', 'Lamps') + left(214, [285, 187], 'L262 214', 'D-pad left, right, down: off', 'Songs')}
  ${right(44, [438, 44], '', N.rt, 'Throttle')}${right(80, [452, 74], '', N.rb, 'Gear up')}${right(114, [453, 111], '', word(N.face[3]), 'Camera')}${right(148, [476, 139], '', word(N.face[1]), 'Gear up')}${right(182, [452, 166], '', word(N.face[0]), 'Handbrake')}${right(216, [419, 148], 'L432 178', word(N.face[2]), 'Gear down')}${right(250, [413, 194], '', 'Right stick', 'Look around')}${right(284, [403, 202], 'L416 284', 'Press right stick', 'Nitrous')}</svg>`;
}
const K = (...k: string[]) => k.map(x => `<kbd>${x}</kbd>`).join('');
export function keyArt(): string {
  const r: [string, string][] = [[K('W', 'A', 'S', 'D') + '<i>or</i>' + K('↑', '←', '↓', '→'), 'Throttle, steer, brake'], [K('Space'), 'Handbrake'], [K('E') + '<i>or</i>' + K('Shift'), 'Gear up'], [K('Q'), 'Gear down'], [K('X'), 'Clutch'], ['<kbd>Mouse</kbd>', 'Look around'], [K('C'), 'Camera'], [K('R'), 'Back to the road, +10 s'], [K('L'), 'Lamps'], [K('H'), 'Driving help'], [K('G'), 'Automatic or manual gearbox'], [K('B') + K('N'), 'Song before, next song'], [K('M'), 'Music on or off'], [K('P') + '<i>or</i>' + K('Esc'), 'Pause'], [K('T'), 'Ghost'], [K('F'), 'Full screen'], [K('I'), 'Frame rate'], [K('Z'), 'Nitrous when fitted']];
  return `<dl class="keys">${r.map(([k, t]) => `<dt>${k}</dt><dd>${t}</dd>`).join('')}</dl>`;
}
