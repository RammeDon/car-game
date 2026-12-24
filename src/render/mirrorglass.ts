/** Which part of the view backwards a point on a mirror's glass shows. Numbers only, so that the shader and the tests use the same. */
/** The view backwards as it would be in full: size, and the tangent of half its width. The window in it that the glasses of all fifteen cars can show is a fifth of it, and only that is drawn. */
export const W = 1024, H = 400, TAN = 1.19, VIEW = { x: 312, y: 144, w: 400, h: 224 };
/** Mirror in the middle and at the sides: centre of the glass (x of the left one), where it looks, and how much the view turns across it. */
export const GLASS = { mid: { y: 1.262, aim: [0, -0.045], turn: 1.75 }, side: { x: 0.905, y: 1.010, aim: [0.20, -0.075], turn: 2.3 } };
/** Place in the picture, 0-1, of a point on the glass: x to the car's left, y up, in metres. */
export function glassAt(x: number, y: number): [number, number] {
  const s = x > 0.55 ? 1 : x < -0.55 ? -1 : 0, g = s ? GLASS.side : GLASS.mid, dx = s * GLASS.side.aim[0] + (x - s * GLASS.side.x) * g.turn, dy = g.aim[1] + (y - g.y) * g.turn; return [((dx / TAN * 0.5 + 0.5) * W - VIEW.x) / VIEW.w, ((-dy / (TAN * H / W) * 0.5 + 0.5) * H - VIEW.y) / VIEW.h];
}
