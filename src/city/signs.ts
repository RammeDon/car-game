import type { Kind } from './events.ts';

/** Every kind of event has its colour, on the map as in the street. */
export const TINT: Record<Kind | 'den' | 'trap', string> = { race: '#ff3d63', drift: '#b56bff', time: '#33c6ff', checkpoint: '#ffb42b', den: '#7dff3f', trap: '#e8f0f2' };
export type Badge = Kind | 'den' | 'trap'; export const BADGES: Badge[] = ['race', 'drift', 'time', 'checkpoint', 'den', 'trap'];
export const SAY: Record<Kind, string> = { race: 'Race', drift: 'Drift', time: 'Time attack', checkpoint: 'Checkpoint' };
/** The pictures on the signs, drawn in a square of 100. The same ones stand on the map. */
export function badge(g: CanvasRenderingContext2D, k: Badge, x: number, y: number, size: number, ink = '#fff'): void {
  g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 100, size / 100); g.fillStyle = g.strokeStyle = ink; g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; const line = (...p: number[]): void => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  if (k === 'race') { line(24, 16, 24, 88); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) g.fillRect(29 + i * 13, 18 + j * 14, 13, 14); g.lineWidth = 4; g.strokeRect(29, 18, 52, 42); }
  else if (k === 'drift') { g.lineWidth = 10; g.beginPath(); g.moveTo(14, 82); g.bezierCurveTo(20, 40, 46, 72, 52, 40); g.stroke(); g.beginPath(); g.moveTo(34, 90); g.bezierCurveTo(42, 56, 66, 78, 70, 48); g.stroke(); g.save(); g.translate(66, 27); g.rotate(-0.95); g.beginPath(); g.roundRect(-13, -21, 26, 42, 8); g.fill(); g.restore(); }
  else if (k === 'time') { g.beginPath(); g.arc(50, 56, 31, 0, 7); g.stroke(); line(50, 56, 50, 37); line(50, 56, 63, 63); line(42, 13, 58, 13); line(50, 13, 50, 24); }
  else if (k === 'checkpoint') { line(20, 88, 20, 22); line(80, 88, 80, 22); g.fillRect(16, 16, 68, 20); g.lineWidth = 6; g.setLineDash([9, 11]); line(28, 60, 72, 60); g.setLineDash([]); line(40, 78, 50, 68, 60, 78); }
  else if (k === 'den') { line(14, 46, 50, 16, 86, 46); line(22, 46, 22, 86); line(78, 46, 78, 86); g.lineWidth = 7; line(34, 56, 66, 56); line(34, 70, 66, 70); line(34, 84, 66, 84); }
  else { g.beginPath(); g.roundRect(12, 34, 60, 38, 7); g.moveTo(53, 53); g.arc(42, 53, 11, 0, 7, true); g.fill('evenodd'); g.beginPath(); g.moveTo(74, 48); g.lineTo(90, 38); g.lineTo(90, 68); g.lineTo(74, 58); g.fill(); line(42, 74, 42, 90); }
  g.restore();
}
