import { BONE, MATERIALS } from './carparts.ts';

// Factory colours from styles.py. First and past-last vertex of the optional
// aero assembly on each packed shell (including its fixings and brake strip).
// Integrated deck lips on the Cottonmouth and Spuk are part of the body.
export const FACTORY: Record<string, [string, number, number]> = {
  car70: ['#ece7d9', 80908, 92472], car71: ['#174589', 100895, 105782],
  car72: ['#39245b', 88738, 94434], car73: ['#167b70', 90402, 96941],
  car74: ['#ab2750', 92098, 98748], car75: ['#195946', 0, 0],
  car76: ['#be351e', 101396, 111933], car77: ['#dfa022', 89456, 95978],
  car78: ['#2e303c', 0, 0], car79: ['#8e2333', 93031, 98676],
  car80: ['#e8bf37', 0, 0], car81: ['#3284a4', 105383, 113102],
  car82: ['#b72835', 97403, 102683], car83: ['#719331', 104916, 109188],
  car84: ['#c7c9cd', 100221, 106397], car86: ['#eceadf', 102448, 105763],
  car87: ['#1748a6', 107159, 114381], car88: ['#e4641c', 106316, 111408],
};

// Separate vertical strakes only. The sloping floor panel closes the car.
const FENCES: Record<string, [number, number]> = {
  car71: [111630,111950], car72: [101682,102162], car74: [100885,101109],
  car84: [113806,115018], car87: [121415,123131],
};

/** Strip the track build once, before copying wheels and deriving lamp
 * centres. Keep the tyres, discs and hubs for the interchangeable wheels. */
export function stripKit(id: string, raw: Uint8Array, lists: Uint32Array[], lo: number[], hi: number[]): void {
  if (!FACTORY[id]) return;
  const [, start, end] = FACTORY[id], skip = new Uint8Array(raw.length / 20);
  const [first, last] = FENCES[id] ?? [0,0];
  const carbon = MATERIALS.indexOf('carbon'), trim = MATERIALS.indexOf('black_plastic');
  const xyz = new Uint16Array(raw.buffer);
  const scale = (hi[2] - lo[2]) / 65535;
  const lamp = MATERIALS.indexOf('emit_brake'), lens = MATERIALS.indexOf('lens_red');
  const keep = ['tyre', 'disc', 'black_plastic', 'alu'].map(m => MATERIALS.indexOf(m));
  for (let i = 0; i < skip.length; i++) {
    const m = i * 20 + 17;
    const wing = i >= start && i < end;
    if (wing && id === 'car76' && (raw[m] === lamp || raw[m] === lens)) {
      // Re-seat the Boa's two-piece stop light on the rolled deck edge.
      const x = lo[0] + xyz[10*i] * (hi[0]-lo[0]) / 65535;
      xyz[10*i+1] -= Math.round(.179 * 65535 / (hi[1]-lo[1]));
      xyz[10*i+2] += Math.round((.114 + .23*x*x - .36*(x/.887)**4) / scale);
    } else if (wing || (i >= first && i < last) || (raw[m + 1] === BONE.spin && !keep.includes(raw[m]))) {
      skip[i] = 1;
      raw[m] = trim;
      raw[m + 1] = BONE.body;
    } else if (raw[m] === carbon && raw[m + 1] === BONE.body && !(raw[m+2] & 1)) {
      // The factory apron and sill returns are moulded black plastic. Draw
      // the leading edge of the projecting race tray back under the nose.
      const y = lo[1] + xyz[10*i+1] * (hi[1]-lo[1]) / 65535;
      const z = lo[2] + xyz[10*i+2] * scale;
      if (y < .38) {
        raw[m] = trim;
        if (z > 1.53) xyz[10*i+2] -= Math.round(.046 * Math.min(1,(z-1.53)/.31) / scale);
      }
    }
  }
  lists.forEach((list, k) => {
    let n = 0;
    for (let i = 0; i < list.length; i += 3) {
      if (skip[list[i]] || skip[list[i + 1]] || skip[list[i + 2]]) continue;
      list[n++] = list[i]; list[n++] = list[i + 1]; list[n++] = list[i + 2];
    }
    lists[k] = list.subarray(0, n);
  });
}
