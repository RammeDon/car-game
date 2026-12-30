/**
 * Make the closed roads. Run from the repository root with
 * node --import tsx tools/stage/circuits.ts
 *
 * Plans are drawings, in metres. Starting at the timing line, each vertex
 * gives an intersection of tangents and the radius to put between them.
 * The last tangent runs back to the line. Hills are (x, z, height, spread).
 */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { smooth, type Note, type StageData, WORLD } from '../../src/game/layout.ts';
import { CIRCUITS } from '../../src/game/stages.ts';

interface Plan {
  seed: number;
  width: number;
  start: [number, number];
  bends: [number, number, number][];
  hills: [number, number, number, number][];
  /** Turn numbers with extra banking, in cross slope (rise/run). */ banking?: Record<number, number>;
}

const plans: Record<string, Plan> = {
  // A road course inside a speedway. The outside turns have a common radius.
  sunbank: {
    seed: 96101, width: 15, start: [-180, -475], banking: { 10: 0.18, 11: 0.18, 16: 0.18, 17: 0.18, 18: 0.08 },
    bends: [
      [125, -475, 105], [300, -230, 75], [65, -120, 55], [-190, -200, 190],
      [-515, -160, 96], [-470, 95, 92], [-120, 30, 190], [180, 130, 195],
      [490, -165, 98], [845, -145, 245], [845, 460, 245],
      [-100, 460, 105], [-185, 387, 70], [-335, 387, 68], [-420, 460, 130],
      [-865, 460, 248], [-865, -285, 248], [-420, -475, 350],
    ],
    hills: [[-355, 310, 5, 280], [710, 70, 7, 320]],
  },
  // Turn back on the pit lane, crest the dunes, then unwind the loop on the far side.
  duinmeer: {
    seed: 96102, width: 12, start: [-570, -130], banking: { 1: 0.115, 2: 0.115, 18: 0.165 },
    bends: [
      [-570, 735, 66], [-375, 700, 86], [-410, 395, 190], [-285, 260, 74],
      [85, 335, 187], [280, 248, 175], [480, 475, 132], [800, 375, 135],
      [705, 90, 160], [790, -255, 88], [470, -225, 125], [395, 85, 54],
      [155, -80, 205], [-180, 35, 83], [-140, -255, 122], [45, -435, 88],
      [-165, -755, 115], [-570, -690, 243],
    ],
    hills: [[-130, 225, 27, 278], [680, -180, 24, 225], [-255, -555, 13, 240]],
  },
  // Park straights and offset braking zones, then a pair of rolling hillside bends.
  torrente: {
    seed: 96103, width: 13, start: [-650, -235],
    bends: [
      [-650, 400, 40], [-535, 445, 35], [-535, 695, 186], [-80, 845, 245],
      [305, 745, 63], [350, 615, 52], [690, 510, 88], [815, 200, 65],
      [260, 135, 125], [145, -30, 87], [-105, 5, 102], [-175, -165, 68],
      [65, -415, 148], [70, -720, 198], [-650, -770, 250],
    ],
    hills: [[575, 340, 42, 315], [-145, -245, 19, 255], [45, -690, -9, 250]],
  },
  // A narrow island loop with staggered approaches to the slow corners.
  locks: {
    seed: 96104, width: 11.6, start: [310, -365],
    bends: [
      [310, 80, 45], [214, 172, 44], [214, 545, 240], [25, 906, 31],
      [4, 524, 192], [-58, 386, 111], [-183, 285, 75], [-138, -80, 240],
      [-430, -195, 59], [-370, -470, 140], [-173, -484, 43],
      [-104, -685, 92], [135, -836, 54], [310, -725, 72],
    ],
    hills: [[-300, -215, 8, 205], [140, 320, -6, 290]],
  },
  highrock: {
    seed: 96105, width: 10.8, start: [230, 775],
    bends: [
      [-345, 775, 55], [-180, -75, 135], [-388, -205, 72], [-658, -78, 70],
      [-545, -380, 148], [-687, -530, 93], [-485, -770, 160], [-165, -580, 151],
      [-18, -715, 72], [122, -610, 82], [265, -790, 78], [490, -705, 65],
      [635, -875, 59], [768, -645, 155], [607, 350, 173], [705, 465, 54],
      [632, 565, 46], [638, 775, 63],
    ],
    hills: [[-450, -545, 82, 685], [300, -630, 67, 550], [485, 510, -14, 415]],
  },
  lagoa: {
    seed: 96106, width: 12.8, start: [-460, -310],
    bends: [
      [-460, -765, 59], [-190, -636, 91], [110, -820, 161], [574, -555, 180],
      [780, 330, 110], [570, 642, 101], [345, 540, 95], [80, -220, 95],
      [-205, -225, 78], [-170, 82, 68], [28, 135, 45], [-137, 315, 96],
      [-65, 613, 55], [133, 515, 69], [265, 735, 105], [-415, 835, 164],
      [-710, 506, 229], [-460, 125, 275],
    ],
    hills: [[-460, -310, 39, 610], [-218, 180, 28, 310], [610, 335, -8, 370]],
  },
  // The old highway is the east side. Fast return through the woods to two linked kinks.
  aubiers: {
    seed: 96107, width: 13.2, start: [-602, -370],
    bends: [
      [-602, 215, 180], [-385, 365, 56], [-455, 590, 110], [-270, 846, 195],
      [218, 847, 120], [697, 640, 185], [697, 114, 55], [606, 20, 45],
      [697, -74, 57], [697, -462, 55], [775, -550, 44], [697, -638, 50],
      [697, -890, 58], [-42, -838, 224], [-190, -673, 69], [-346, -785, 70],
      [-456, -670, 59], [-602, -718, 62],
    ],
    hills: [[-424, 625, 18, 295], [699, -405, 11, 405], [-192, -575, -15, 310]],
  },
  // Fold the figure eight back on itself. This avoids a bridge on a height-field world.
  mizuki: {
    seed: 96108, width: 12, start: [676, -370],
    bends: [
      [676, -817, 94], [389, -742, 120], [320, -420, 119], [94, -390, 88],
      [61, -163, 91], [-174, -83, 106], [-250, 150, 88], [-514, 87, 130],
      [-658, -320, 36], [-775, -65, 108], [-782, 463, 180], [-541, 823, 158],
      [-232, 803, 155], [-75, 612, 110], [-435, 472, 104], [-302, 307, 74],
      [104, 416, 254], [323, 289, 62], [492, 441, 56], [676, 323, 67],
    ],
    hills: [[187, -308, 23, 272], [-499, 547, 35, 348], [510, 300, -9, 251]],
  },
  brume: {
    seed: 96109, width: 12.6, start: [-530, 303],
    bends: [
      [-530, 677, 35], [-252, 419, 58], [-280, 244, 97], [-25, 65, 156],
      [-115, -150, 215], [-535, -560, 87], [-352, -814, 113], [-142, -606, 62],
      [87, -791, 96], [281, -493, 137], [172, -210, 146], [357, -82, 98],
      [670, -520, 133], [705, -834, 73], [848, -851, 53], [850, -212, 236],
      [426, 524, 350], [21, 847, 231], [-430, 797, 380], [-832, 880, 165],
      [-815, -85, 140], [-530, 10, 58],
    ],
    hills: [[-292, 291, -23, 370], [-330, -529, 44, 542], [685, -213, 37, 465]],
  },
  // Long lap over two ridges. A descending staircase, the bowl and a single long return straight.
  falkenwald: {
    seed: 96110, width: 10.6, start: [45, -820], banking: { 14: 0.135, 15: 0.135, 20: 0.10 },
    bends: [
      [-448, -820, 97], [-525, -675, 61], [-660, -790, 54], [-835, -588, 93],
      [-695, -447, 83], [-835, -219, 141], [-662, 63, 135], [-756, 327, 99],
      [-615, 465, 68], [-811, 682, 92], [-569, 840, 98], [-424, 668, 74],
      [-270, 802, 58], [-176, 584, 76], [-442, 490, 98], [-376, 311, 77],
      [-508, 110, 97], [-375, 4, 86], [-531, -315, 107], [-268, -530, 128],
      [93, -399, 98], [-92, -193, 91], [83, 34, 123], [-150, 215, 85],
      [125, 383, 103], [45, 668, 110], [317, 846, 135], [601, 761, 120],
      [832, 831, 80], [771, 516, 99], [467, 562, 108], [291, 287, 60],
      [468, 169, 80], [690, 279, 118], [866, 14, 160], [692, -147, 67],
      [853, -402, 100], [667, -636, 91], [495, -513, 87], [314, -642, 90],
      [475, -820, 35],
    ],
    hills: [[-585, 171, -36, 445], [-102, -340, 23, 395], [-185, 603, 38, 435], [660, 315, -24, 388], [704, -515, 29, 312]],
  },
};

/** Round each tangent intersection, then ease the entries and exits with a
 * short symmetric filter. Keep the end of the last straight exactly at zero. */
function centreline(plan: Plan) {
  const vertices: Plan['bends'] = [[...plan.start, 0], ...plan.bends], m = vertices.length;
  const raw: [number, number][] = [plan.start];
  const arcs = vertices.map(([x, z, radius], i) => {
    const [a, b] = vertices[(i + m - 1) % m], [c, d] = vertices[(i + 1) % m];
    const h = Math.atan2(x - a, z - b), turn = Math.atan2(c - x, d - z) - h;
    const angle = Math.atan2(Math.sin(turn), Math.cos(turn)), cut = radius * Math.tan(Math.abs(angle) / 2);
    return { x, z, h, angle, cut, radius };
  });
  for (let i = 1; i <= m; i++) {
    const { x, z, h, angle, cut, radius } = arcs[i % m], prev = arcs[i - 1];
    const straight = Math.hypot(x - prev.x, z - prev.z) - prev.cut - cut;
    if (straight < 0) throw new Error('Overlapping bends at vertex ' + i + ' of ' + plan.seed);
    const a = x - cut * Math.sin(h), b = z - cut * Math.cos(h);
    const steps = Math.ceil(straight * 2), r = radius * Math.sign(angle), n = Math.ceil(Math.abs(angle) * radius * 2);
    for (let j = 1; j <= steps; j++) {
      const t = straight * (1 - j / steps);
      raw.push([a - t * Math.sin(h), b - t * Math.cos(h)]);
    }
    for (let j = 1; j <= n; j++) {
      const u = h + angle * j / n;
      raw.push([a + r * (Math.cos(h) - Math.cos(u)), b + r * (Math.sin(u) - Math.sin(h))]);
    }
  }
  const X = smooth(Float64Array.from(raw, p => p[0]), raw.length, 13);
  const Z = smooth(Float64Array.from(raw, p => p[1]), raw.length, 13);
  // Don't shorten the pit straight at the limits of the smoothing window.
  for (let i = 0; i < 30; i++) for (const j of [i, raw.length - 1 - i]) [X[j], Z[j]] = raw[j];
  const distances = new Float64Array(raw.length);
  for (let i = 1; i < raw.length; i++) distances[i] = distances[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]);
  const total = distances[raw.length - 1], length = Math.round(total);
  const x: number[] = [], z: number[] = [], heading: number[] = [], curv: number[] = [];
  for (let s = 0, j = 1; s <= length; s++) {
    const d = total * (s / length);
    while (distances[j] < d) j++;
    const blend = (d - distances[j - 1]) / (distances[j] - distances[j - 1]);
    x.push(X[j - 1] + blend * (X[j] - X[j - 1]));
    z.push(Z[j - 1] + blend * (Z[j] - Z[j - 1]));
    if (s > 0) {
      const yaw = Math.atan2(x[s] - x[s - 1], z[s] - z[s - 1]), before = heading[s - 2] ?? yaw;
      heading.push(before + Math.atan2(Math.sin(yaw - before), Math.cos(yaw - before)));
    }
  }
  for (let i = length - 1; i > 0; i--) {
    curv[i] = heading[i] - heading[i - 1];
    heading[i] = (heading[i] + heading[i - 1]) / 2;
  }
  curv[0] = curv[length] = 0;
  heading.push(heading[length - 1]);
  return { length, x, z, heading, curv };
}

function noteBends(curv: number[]) {
  const notes: Note[] = [];
  for (let i = 0; i < curv.length; i++) {
    if (Math.abs(curv[i]) < 0.0001) continue;
    const s = i, dir = Math.sign(curv[i]) as 1 | -1;
    let angle = 0, peak = 0;
    while (dir * curv[i] > 0.00005) { angle += dir * curv[i]; peak = Math.max(peak, dir * curv[i]); i++; }
    const r = Math.round(1 / peak);
    notes.push({ s, dir, angle: Math.round(angle * 180 / Math.PI), radius: r,
      grade: r < 38 && angle > 1.8 ? 0 : r < 48 ? 2 : r < 72 ? 3 : r < 110 ? 4 : r < 175 ? 5 : 6 });
    i--;
  }
  return notes;
}

export function buildCircuit(id: string): StageData {
  const plan = plans[id];
  const { x, z, heading, curv, length } = centreline(plan);
  const count = length + 1, n = 33;
  const round = (x: number) => +x.toFixed(4);
  const elevation = (a: number, b: number) => plan.hills.reduce((t, [u, v, h, spread]) =>
    t + h * Math.exp(-((a - u) ** 2 + (b - v) ** 2) / spread ** 2), 0);
  const h = Array.from({ length: n * n }, (_, i) =>
    round(elevation((i % n / (n - 1) - 0.5) * WORLD, (Math.floor(i / n) / (n - 1) - 0.5) * WORLD)));
  const level = elevation(...plan.start);
  const y = Float64Array.from(x, (a, s) => {
    const t = Math.max(0, Math.min(1, (Math.min(s, length - s) - 145) / 280));
    return level + (elevation(a, z[s]) - level) * t * t * (3 - 2 * t);
  });
  const blank = new Array(count).fill(0), notes = noteBends(curv);
  if (plan.banking && notes.length !== plan.bends.length) throw new Error('Unresolved turns on ' + id);
  const bank = Float64Array.from(curv, k => Math.max(-0.04, Math.min(0.04, k * 2.5)));
  for (const [turn, slope] of Object.entries(plan.banking ?? {})) {
    const { s, dir } = notes[+turn - 1];
    for (let i = s; dir * curv[i] > 0.00005; i++) bank[i] = dir * slope;
  }
  return {
    circuit: id, seed: plan.seed, length, land: 'touge', startS: 0, finishS: length,
    x: x.map(round), z: z.map(round), y: Array.from(smooth(y, count, 22), round),
    heading: heading.map(v => +v.toFixed(7)), curv: curv.map(v => +v.toFixed(8)),
    notes, bank: Array.from(smooth(bank, count, 22, 3), round), width: new Array(count).fill(plan.width), mud: blank,
    alps: { hills: { n, h, wild: new Array(n * n).fill(0) }, treeline: 1e4, snowline: 1e4,
      edges: [], lamps: [], houses: [], ice: blank, snow: blank, rise: [blank, blank], span: [blank, blank] },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Check every drawing before replacing any of the assets.
  const layouts = CIRCUITS.map(({ id, file }) => ({ id, file, data: buildCircuit(id) }));
  for (const { id, file, data } of layouts) {
    const grade = Math.max(...data.y.slice(1).map((v, i) => Math.abs(v - data.y[i])));
    console.log(id, data.length, 'm', data.notes.length, 'turns', Math.min(...data.y).toFixed(1), 'to', Math.max(...data.y).toFixed(1), 'm', (grade * 100).toFixed(1) + '%');
    writeFileSync('public/assets/stage/' + file, JSON.stringify(data));
  }
}
