/**
 * The plan of the city as it was drawn: which roads there are and what the quarters look like. Coordinates are those of a map on a wall, metres
 * east and north of the middle. The game counts x to the left of north, so `spot` turns one into the other.
 */
export type RoadKind = 'avenue' | 'street' | 'lane' | 'express' | 'ramp';
export type P2 = [number, number];
export const spot = ([e, n]: P2): P2 => [-e, n];

/** A road as a line of the pen. Where two lines on the ground cross, there is a junction. */
export interface Stroke { name: string; kind: RoadKind; pts: P2[]; loop?: boolean; /** Straight pieces instead of a soft curve. */ straight?: boolean }
/** Metres of tarmac, and of pavement on each side. */
export const WIDE: Record<RoadKind, { road: number; walk: number; lanes: number }> = {
  avenue: { road: 19, walk: 5.5, lanes: 4 }, street: { road: 12.5, walk: 3.8, lanes: 2 }, lane: { road: 8.5, walk: 2.2, lanes: 1 }, express: { road: 15.5, walk: 0, lanes: 4 }, ramp: { road: 8.5, walk: 0, lanes: 1 },
};

export type QuarterId = 'shibuya' | 'kabuki' | 'ginza' | 'tower' | 'docks' | 'hills' | 'daiba' | 'town';
/** What a quarter looks like. `tall`: storeys, usual and most. `neon`: how many signs hang there, 0-1. `glow`: the colour of its street lamps. */
export interface Quarter { id: QuarterId; name: string; kanji: string; at: P2; r: number; tall: [number, number]; neon: number; glow: [number, number, number]; tint: string }
export const QUARTERS: Quarter[] = [
  { id: 'shibuya', name: 'Shibuya', kanji: '渋谷', at: [-560, 130], r: 330, tall: [8, 22], neon: 1, glow: [0.92, 0.95, 1.0], tint: '#ff4fa3' },
  { id: 'kabuki', name: 'Kabukicho', kanji: '歌舞伎町', at: [-420, 760], r: 330, tall: [6, 38], neon: 1, glow: [1.0, 0.72, 0.55], tint: '#ff3b4e' },
  { id: 'ginza', name: 'Ginza', kanji: '銀座', at: [640, 420], r: 390, tall: [8, 16], neon: 0.62, glow: [1.0, 0.82, 0.58], tint: '#ffc04a' },
  { id: 'tower', name: 'Shiba', kanji: '芝', at: [120, -230], r: 330, tall: [5, 30], neon: 0.26, glow: [1.0, 0.63, 0.30], tint: '#ff7a2f' },
  { id: 'docks', name: 'Shibaura', kanji: '芝浦', at: [1020, -560], r: 430, tall: [2, 6], neon: 0.10, glow: [0.72, 1.0, 0.66], tint: '#8dff72' },
  { id: 'hills', name: 'Yamate', kanji: '山手', at: [-1290, 760], r: 470, tall: [2, 4], neon: 0.05, glow: [1.0, 0.68, 0.36], tint: '#6fd6ff' },
  { id: 'daiba', name: 'Daiba', kanji: '台場', at: [260, -1440], r: 420, tall: [6, 20], neon: 0.42, glow: [0.70, 0.90, 1.0], tint: '#59c7ff' },
];
export const TOWN: Quarter = { id: 'town', name: 'Tokyo', kanji: '東京', at: [0, 0], r: 0, tall: [3, 9], neon: 0.24, glow: [1.0, 0.70, 0.40], tint: '#b7c4d0' };
export function quarterAt(e: number, n: number): Quarter { let best = TOWN, least = 1; for (const q of QUARTERS) { const d = Math.hypot(e - q.at[0], n - q.at[1]) / q.r; if (d < least) { least = d; best = q; } } return best; }

/** How high the land lies. Only the quarter in the hills is not flat. */
export function relief(x: number, z: number): number {
  const e = -x, n = z, g = (a: number, b: number, r: number, h: number): number => { const q = ((e - a) ** 2 + (n - b) ** 2) / (r * r); return q >= 1 ? 0 : h * (1 - q) ** 3 * (1 + 3 * q); };
  return g(-1390, 890, 430, 25) + g(-1190, 560, 260, 9) + g(-1540, 1130, 240, 8);
}
/** Metres inside the land, negative over water. The bay lies in the south with one island in it. */
export function shore(x: number, z: number): number {
  const e = -x, n = z, coast = n - (-905 + 26 * Math.sin(e / 310 + 0.6) + (e > 520 ? Math.max(-150, -(e - 520) * 0.45) : 0)), q = Math.hypot((e - 260) / 560, (n + 1440) / 265);
  return Math.max(coast, (1 - q) * 265);
}

const grid = (name: string, kind: RoadKind, at: P2, turn: number, us: number[], vs: number[], u: [number, number], v: [number, number]): Stroke[] => {
  const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180), P = (a: number, b: number): P2 => [at[0] + a * c - b * s, at[1] + a * s + b * c];
  return [...us.map((a, i): Stroke => ({ name: `${name} ${i + 1}`, kind, straight: true, pts: [P(a, v[0]), P(a, v[1])] })), ...vs.map((b, i): Stroke => ({ name: `${name} ${i + 1 + us.length}`, kind, straight: true, pts: [P(u[0], b), P(u[1], b)] }))];
};

export const STROKES: Stroke[] = [
  // The big roads: a ring around the land, two axes, and what joins them
  { name: 'Kanjo-dori', kind: 'avenue', loop: true, pts: [[-1130, -760], [-560, -800], [60, -780], [640, -800], [1240, -930], [1500, -640], [1470, -120], [1440, 480], [1230, 1010], [660, 1190], [40, 1230], [-560, 1240], [-960, 1130], [-990, 760], [-1010, 330], [-1240, -80], [-1330, -480]] },
  { name: 'Aoyama-dori', kind: 'avenue', pts: [[-1130, 120], [-800, 90], [-560, 130], [-250, 215], [80, 230], [420, 190], [800, 95], [1150, 60], [1462, 40]] },
  { name: 'Meiji-dori', kind: 'avenue', pts: [[-640, -797], [-700, -480], [-650, -160], [-560, 130], [-470, 430], [-420, 760], [-430, 1030], [-400, 1240]] },
  { name: 'Showa-dori', kind: 'avenue', pts: [[330, -790], [360, -480], [395, -160], [420, 190], [440, 520], [400, 860], [330, 1215]] },
  { name: 'Yasukuni-dori', kind: 'avenue', pts: [[-990, 700], [-740, 690], [-420, 760], [-60, 800], [400, 780], [860, 760], [1350, 800]] },
  { name: 'Kaigan-dori', kind: 'avenue', pts: [[-1343, -400], [-1180, -440], [-1000, -470], [-700, -480], [-300, -520], [60, -500], [360, -480], [760, -430], [1130, -330], [1482, -300]] },
  { name: 'Shiba-koen', kind: 'street', pts: [[-250, 215], [-190, 20], [-110, -130], [-60, -330], [60, -500]] },
  { name: 'Azabu', kind: 'street', pts: [[-650, -160], [-420, -190], [-110, -130], [150, -30], [410, 40]] },
  { name: 'Hibiya', kind: 'street', pts: [[-250, 215], [-190, 470], [-60, 800], [-90, 1020], [-60, 1232]] },
  { name: 'Harumi', kind: 'avenue', pts: [[800, 95], [830, 420], [860, 760], [900, 1120]] },
  { name: 'Shin-Ohashi', kind: 'street', pts: [[1150, 60], [1130, 420], [1090, 780], [1040, 1080]] },
  { name: 'Takeshiba', kind: 'street', pts: [[760, -430], [740, -180], [800, 95]] },
  { name: 'Shibaura', kind: 'street', pts: [[760, -430], [800, -620], [780, -815]] },
  { name: 'Unten', kind: 'street', pts: [[1130, -330], [1150, -620], [1140, -905]] },
  { name: 'Suidobashi', kind: 'street', pts: [[-430, 1010], [-90, 1020], [370, 1020], [900, 1000], [1220, 1015]] },
  { name: 'Yoyogi', kind: 'street', pts: [[-1010, 400], [-740, 420], [-470, 430], [-190, 470], [130, 500], [440, 520]] },
  // Quarters
  ...grid('Center-gai', 'lane', [-560, 130], 8, [-150, 105, 195], [-120, 125, 215], [-300, 280], [-230, 262]),
  ...grid('Golden-gai', 'lane', [-420, 760], 6, [-190, -100, 105, 205], [-110, 110, 190], [-330, 330], [-290, 250]),
  ...grid('Chuo', 'lane', [640, 420], -3, [-105, 5, 100], [-140, -30, 90, 215], [-250, 210], [-330, 370]),
  ...grid('Mita', 'street', [120, -230], -4, [130], [-135, 60], [-260, 300], [-280, 200]),
  ...grid('Kaigan', 'street', [1050, -600], 0, [-130, 230], [60, -90], [-330, 460], [-320, 280]),
  ...grid('Ikebukuro', 'street', [120, 900], 2, [-20, 130], [-10], [-200, 280], [-120, 340]),
  ...grid('Meguro', 'street', [-930, -200], 14, [-90, 95], [-60, 75], [-420, 300], [-330, 300]),
  ...grid('Oimachi', 'street', [-200, -640], -2, [-170, 40, 200], [], [-300, 300], [-190, 160]),
  ...grid('Kiba', 'street', [1300, 420], -8, [], [-170, 40], [-220, 200], [-100, 100]),
  // The hills: a road that climbs in bends
  { name: 'Yamate Pass', kind: 'street', pts: [[-1040, 260], [-1180, 330], [-1330, 380], [-1440, 520], [-1380, 660], [-1240, 690], [-1200, 800], [-1310, 880], [-1470, 850], [-1580, 940], [-1560, 1080], [-1420, 1130], [-1290, 1060], [-1180, 1120], [-1060, 1080], [-972, 1085]] },
  { name: 'Yamate Lane', kind: 'street', pts: [[-996, 560], [-1110, 580], [-1240, 690]] },
  // The island
  { name: 'Daiba Loop', kind: 'avenue', loop: true, pts: [[-60, -1440], [40, -1310], [260, -1270], [500, -1320], [610, -1440], [500, -1570], [260, -1610], [30, -1570]] },
  { name: 'Daiba Center', kind: 'street', pts: [[260, -1270], [262, -1440], [260, -1610]] },
  { name: 'Palette', kind: 'street', pts: [[-60, -1440], [110, -1430], [262, -1440], [430, -1450], [610, -1440]] },
  // The Shuto Expressway: a loop on stilts, and the bridge over the bay
  { name: 'Shuto C1', kind: 'express', loop: true, pts: [[-840, -330], [-560, -400], [-250, -400], [150, -385], [470, -330], [600, -120], [690, 40], [920, 200], [980, 460], [900, 640], [600, 680], [300, 650], [30, 660], [-240, 640], [-560, 590], [-820, 560], [-900, 320], [-850, 40], [-900, -170]] },
  { name: 'Rainbow Bridge', kind: 'express', pts: [[150, -385], [230, -420], [252, -520], [215, -700], [160, -860], [165, -1030], [205, -1150], [260, -1270]] },
];
/** Ways up to the expressway. `from`: on a street, `to`: on the expressway, with what lies between. */
export const RAMPS: { name: string; pts: P2[] }[] = [
  { name: 'Shibuya On', pts: [[-905, 98], [-930, 175], [-944, 260], [-936, 345], [-902, 430], [-856, 505]] },
  { name: 'Ginza On', pts: [[812, 270], [850, 290], [905, 340], [965, 400], [980, 470]] },
  { name: 'Shiba On', pts: [[-372, -512], [-300, -476], [-225, -444], [-130, -421], [-20, -394], [70, -389]] },
  { name: 'Kabuki On', pts: [[-190, 470], [-140, 510], [-70, 572], [25, 640], [150, 653]] },
];
/** The famous places. */
export const CROSSING: P2 = [-560, 130], TOWER: P2 = [215, -95];
/** Where one can drive in and change cars: beside which road (nearest to this place). */
export const GARAGES: { name: string; at: P2 }[] = [
  { name: 'Shibuya Garage', at: [-745, 92] }, { name: 'Kabukicho Garage', at: [-560, 722] }, { name: 'Ginza Garage', at: [620, 772] }, { name: 'Shibaura Garage', at: [980, -372] }, { name: 'Daiba Garage', at: [160, -1433] }, { name: 'Yamate Garage', at: [-1075, 570] },
];
