import { snowy } from './alps.ts';
import { finish, hblend, hollow, layer, lum, noiseAt, nrm, type Surface, where } from './ground.ts';
import { common, carShade, mapNormal, mapUV, type N, RoughMaterial, skyAt, W } from './shared.ts';
import { attribute, cameraPosition, float, max, mix, normalize, positionWorld, smoothstep, step, texture, varying, vec2, vec3, vec4 } from './tsl.ts';

/**
 * Roads and hills of the Japanese pass, the dry Greek hills and the Swedish forest in winter. Each land has two materials that are only made when somebody drives there, and reads the same six layers and the
 * same maps as all others. What the map of the surface says (red, green, blue, alpha) is written in world.worker.ts:
 *   pass    concrete beside the road, road, marks of tyres on it, undergrowth
 *   Greece  -, road, loose stones, dry grass
 *   Sweden  as on the winter mountain
 */
interface Ground extends Surface { shine: N }
const ROCK = 2;
/** Rock is seen from the side: its picture hangs on the wall instead of being stretched down it. */
function cliff(i: number, scale: number, nMap: N, w: N, lying = false): { a: N; b: N; n: N } { // `lying`: beds of stone one on the other, for a picture that shows them upright
  const P = positionWorld, wx = nMap.x.abs().pow(3).toVar(), wz = nMap.z.abs().pow(3).toVar(), side = wx.div(wx.add(wz).max(1e-4)).toVar(), across = (a: N): N => lying ? vec2(P.y, a) : vec2(a, P.y), r1 = layer(i, across(P.z.add(P.x.mul(0.25))), scale, false, w.mul(side)), r2 = layer(i, across(P.x.add(P.z.mul(0.25))), scale, false, w.mul(side.oneMinus())), a = mix(r2.a, r1.a, side).toVar(), b = mix(r2.b, r1.b, side).toVar(), d0 = b.xy.sub(0.5).mul(2), d = lying ? d0.yx : d0;
  return { a, b, n: normalize(nMap.add(vec3(d.x.mul(side.oneMinus()), d.y.mul(0.8), d.x.mul(side)).mul(1.1))) };
}
/** What the strip of the road knows about each of its points: metres along, metres from the driven line, from the middle and from the edge. */
const lane = (): { s: N; x: N; d: N; w: N; e: N } => { const r = varying(attribute('road', 'vec4')); return { s: r.x, x: r.y, d: r.z, w: r.w, e: r.z.abs().sub(r.w).toVar() }; };
/** Four numbers to a parcel, as `where` wants them. */
const packed = (v: Ground): N[] => [vec4(v.color, v.rough), vec4(v.normal, v.ao), vec4(v.shine, v.low!, 0, 0)], unpacked = (m: N[]): Ground => ({ color: m[0].xyz, rough: m[0].w, normal: m[1].xyz, ao: m[1].w, shine: m[2].x, low: m[2].y });
const hill = (wild: (p: N, nMap: N, sf: N, sky: N, share?: N) => Ground): RoughMaterial => { const m = new RoughMaterial(), p = positionWorld.xz, nt = texture(W.normalTex, mapUV(p)).toVar(), nd = nt.xy.sub(0.5).mul(2).toVar(), nMap = vec3(nd.x, nd.dot(nd).oneMinus().max(0.04).sqrt(), nd.y).toVar(), sf = texture(W.surfTex, mapUV(p)).toVar(), cav = nt.z, w = wild(p, nMap, sf, skyAt(p).toVar()); finish(m, { ...w, ao: w.ao.mul(cav.mul(0.7).add(0.65).min(1)) }, p, carShade(positionWorld), w.shine); return m; };

// ---- The pass: wet green woods on steep slopes ----
const LEAVES = 3, GREEN = 4, MOSS = 5, T_MEAN = [0.45, 0.69, 0.55, 0.51, 0.43, 0.44];
/** Undergrowth wherever light gets down to the ground, old leaves under the trees, moss on what is steep, and rock only where nothing can hold on. */
function woods(p: N, nMap: N, sf: N, sky: N, share: N = float(1)): Ground {
  const mid = noiseAt(p.mul(0.041)).toVar(), big = noiseAt(p.mul(0.0067)).toVar(), steep = smoothstep(0.50, 0.33, nMap.y.add(mid.x.sub(0.5).mul(0.30))).toVar(), flat = steep.oneMinus().toVar();
  const g = smoothstep(0.30, 0.62, sf.w.mul(0.55).add(smoothstep(0.25, 0.80, sky).mul(0.30)).add(mid.y.sub(0.5).mul(0.75))).toVar(), wg = g.mul(flat).toVar(), rest = g.oneMinus().mul(flat).toVar(), wm = rest.mul(smoothstep(0.42, 0.68, mid.z.add(smoothstep(0.92, 0.74, nMap.y).mul(0.35)))).toVar(), wl = rest.sub(wm).max(0).toVar();
  const rk = cliff(ROCK, 4.6, nMap, steep.mul(share)), le = layer(LEAVES, p, 2.4, true, wl.mul(share)), gr = layer(GREEN, p, 2.6, true, wg.mul(share)), mo = layer(MOSS, p, 3.0, true, wm.mul(share)), hr = hblend(steep, rk.a.w), hl = hblend(wl, le.a.w), hg = hblend(wg, gr.a.w), hm = hblend(wm, mo.a.w), t = hr.add(hl).add(hg).add(hm).max(1e-3);
  const rr = rk.a.w.div(T_MEAN[ROCK]), rl = le.a.w.div(T_MEAN[LEAVES]), rg = gr.a.w.div(T_MEAN[GREEN]), rm = mo.a.w.div(T_MEAN[MOSS]);
  const c = rk.a.xyz.mul(mix(vec3(0.75, 0.80, 0.72), vec3(1.08, 1.05, 0.95), big.z)).mul(hollow(rr)).mul(hr).add(le.a.xyz.mul(mix(vec3(0.80, 0.74, 0.66), vec3(1.25, 1.02, 0.78), big.x)).mul(hollow(rl)).mul(hl)).add(gr.a.xyz.mul(mix(vec3(0.50, 0.58, 0.40), vec3(0.86, 0.80, 0.54), big.y)).mul(hollow(rg)).mul(hg)).add(mo.a.xyz.mul(vec3(0.95, 1.02, 0.85)).mul(hollow(rm)).mul(hm)).div(t);
  const b = le.b.mul(hl).add(gr.b.mul(hg)).add(mo.b.mul(hm)).div(hl.add(hg).add(hm).max(1e-3)), n = normalize(mix(nrm(nMap, b, float(1.0)), rk.n, hr.div(t)));
  return { color: c, normal: n, rough: mix(b.z.mul(0.30).add(0.62), rk.b.z.mul(0.35).add(0.52), hr.div(t)), ao: mix(b.w, rk.b.w, hr.div(t)), low: rr.mul(hr).add(rl.mul(hl)).add(rg.mul(hg)).add(rm.mul(hm)).div(t), sky, shine: float(0.24) };
}
export const passHill = (): RoughMaterial => hill(woods);

/** Grey tarmac of a mountain prefecture: one amber line, two white ones, hatched where the bends are wide, damp under the trees, and a gutter of concrete on the side of the slope. */
export const lapLength = common(0);
export function passRoad(circuit = false): RoughMaterial {
  const m = Object.assign(new RoughMaterial(), { glossy: true }), { s, x, d, w, e } = lane(), p = positionWorld.xz, sf = texture(W.surfTex, mapUV(p)).toVar(), nMap = mapNormal(p).toVar(), sky = skyAt(p).toVar(), n2 = noiseAt(vec2(s.mul(0.045), x.mul(1.9)));
  const edge = smoothstep(-0.03, 0.05, e.add(n2.w.sub(0.5).mul(0.05))).toVar(), on = edge.oneMinus().toVar(), stone = smoothstep(0.45, 0.55, sf.x).mul(smoothstep(-0.01, 0.03, e))/* up to the wall where there is one, see world.worker.ts */ .mul(smoothstep(0.04, 0, e.sub(mix(float(0.64), float(1.90), smoothstep(0.24, 0.10, sf.w))))).toVar(), past = edge.mul(stone.oneMinus()).toVar();
  // Where paint can be, and the noise that only some places need: none of it beside the road
  const mid = d.abs().toVar(), wide = smoothstep(3.72, 3.95, w).toVar(), band = w.sub(3.45).mul(0.62).max(0.09), line = (at: N, half: number): N => smoothstep(half + 0.012, half - 0.012, at.abs()), amber0 = circuit ? float(0) : max(line(mid, 0.065).mul(wide.oneMinus()), wide.mul(max(line(mid.sub(band), 0.055), step(mid, band).mul(step(0.62, s.add(mid.mul(1.1)).div(1.5).fract()))))).mul(on).toVar(), white0 = line(e.add(0.30), 0.070).toVar(), drawn = amber0.add(white0).greaterThan(0);
  const [n3, n4] = where(past.lessThan(0.996), () => [noiseAt(p.mul(0.09)), noiseAt(p.mul(0.011))], past), [n1] = where(stone.add(sf.z.mul(on)).greaterThan(0), () => [noiseAt(vec2(s.mul(0.0031), x.mul(0.19)))], stone, sf), [fine] = where(past.lessThan(0.996).and(drawn.or(e.greaterThan(-0.95))), () => [noiseAt(p.mul(0.61))]), [dust] = where(drawn, () => [noiseAt(p.mul(2.7))]);
  const tar = layer(0, p, 2.2, true, on), con = layer(1, vec2(s, e.mul(1.0).add(0.2)), 2.4, false, stone), le = layer(LEAVES, p, 1.7, false, smoothstep(-0.95, -0.2, e).mul(past.oneMinus())), beside = where(past.greaterThan(0.004), () => packed(woods(p, nMap, sf, sky, past)), nMap, sf, sky), vg = unpacked(beside);
  const g = (c: number, wd: number): N => x.sub(c).div(wd).pow(2).pow(1.6).negate().exp(), lines = g(0.80, 0.46).add(g(-0.80, 0.46)).clamp(0, 1).toVar(), rel = tar.a.w.div(T_MEAN[0]).toVar();
  // Repairs and cracks of forty years
  const lot = vec2(s.div(9.1), d.div(3.3).add(0.5)).toVar(), id = lot.floor(), f = lot.fract(), mend = step(0.72, where(on.greaterThan(0), () => [noiseAt(id.mul(vec2(0.137, 0.311)).add(0.07))])[0].x).mul(smoothstep(0.01, 0.02, f.x)).mul(smoothstep(0.99, 0.98, f.x)).mul(smoothstep(0.02, 0.04, f.y)).mul(smoothstep(0.98, 0.96, f.y)).toVar(), old = smoothstep(0.38, 0.58, n4.z).mul(on).toVar(), torn = where(old.greaterThan(0), () => [noiseAt(p.mul(0.23).add(n3.xy.mul(0.10)))])[0].y.sub(0.5).abs(), crack = smoothstep(0.0095, 0.0028, torn).mul(old).mul(mend.oneMinus()).mul(0.75).toVar();
  const damp = smoothstep(0.66, 1.0, n4.x.mul(0.62).add(n3.y.mul(0.16)).add(smoothstep(0.55, 0.15, sky).mul(0.34))).mul(0.65).mul(on).toVar(), /* black arcs of rubber, and a glaze where all have braked */ rubber = sf.z.mul(on).mul(smoothstep(0.57, 0.65, n1.w.add(n2.x.sub(0.5).mul(0.10))).mul(smoothstep(0.30, 0.62, n3.x)).mul(0.85).add(smoothstep(0.35, 0.75, n1.z).mul(lines).mul(0.35))).toVar(), dry = tar.a.xyz.mul(vec3(1.02, 0.89, 0.72)).mul(mix(float(1), hollow(rel), 0.45)).mul(n4.y.mul(0.16).add(1.0)).mul(rubber.mul(0.62).oneMinus()).mul(mix(float(1.05), float(0.86), lines.mul(n2.y.mul(0.15).add(0.80)))).mul(mix(float(1), float(0.56), mend)).mul(crack.oneMinus()).mul(n2.z.mul(0.08).add(0.96));
  // Paint, worn off where the tyres run
  const wear = smoothstep(0.30, 0.52, dust.x.mul(0.45).add(fine.z.mul(0.30)).add(rel.mul(0.16)).add(n3.w.mul(0.20))).toVar();
  const amber = amber0.mul(wear.mul(0.85).add(0.10)).toVar(), white = white0.mul(wear.mul(0.80).add(0.15)).toVar();
  const painted = mix(mix(dry, vec3(0.50, 0.235, 0.030).mul(rel.mul(0.25).add(0.75)), amber), vec3(0.47, 0.47, 0.445).mul(rel.mul(0.25).add(0.75)), white), wetC = painted.mul(damp.mul(0.42).oneMinus());
  // Leaves the wind has blown against the edge, and into the gutter
  const channel = smoothstep(0.17, 0.10, e.sub(0.34).abs()).toVar(), litter = smoothstep(0.52, 0.72, n3.x.mul(0.5).add(fine.y.mul(0.3)).add(smoothstep(-0.9, -0.05, e).mul(0.28)).add(channel.mul(stone).mul(0.20)).add(le.a.w.sub(0.5).mul(0.25))).mul(smoothstep(-0.95, -0.35, e)).mul(past.oneMinus()).mul(white0.mul(0.75).oneMinus()).mul(0.9).toVar();
  const conC = con.a.xyz.mul(mix(vec3(1.12), vec3(0.42, 0.46, 0.34), max(smoothstep(0.45, 0.85, n1.y.add(fine.x.mul(0.3))).mul(0.45), channel.mul(0.80)))), c0 = mix(mix(wetC, conC, stone), le.a.xyz.mul(1.25), litter), base = mix(c0, vg.color, past);
  let color = base;
  if (circuit) {
    // All markings live on the road strip. They take its normals, shadows and headlights.
    const dist = s.min(lapLength.sub(s)), finish = step(0.72, dist).oneMinus().mul(on);
    const check = step(0.5, s.lessThan(1).select(s, s.sub(lapLength)).div(0.48).floor().add(d.div(0.48).floor()).mul(0.5).fract());
    const gridS = dist.add(step(0, d).mul(4)).div(8).fract().mul(8);
    const gridD = mid.sub(2.6).abs();
    const box = max(line(gridD.sub(1.3), 0.06).mul(step(gridS, 2.2)), line(gridS.sub(0.12), 0.07).mul(step(gridD, 1.35))).mul(step(dist, 64)).mul(step(3, dist));
    const kerb = smoothstep(-0.02, 0.02, e).mul(smoothstep(1.02, 0.98, e));
    const paint = mix(vec3(0.63, 0.025, 0.018), vec3(0.8), step(0.5, s.div(4).fract()));
    color = mix(mix(mix(base, paint.mul(rel.mul(0.22).add(0.78)), kerb), vec3(0.75), box), mix(vec3(0.012), vec3(0.86), check), finish);
  }
  const nt = nrm(nMap, tar.b, mix(float(0.75), float(0.40), damp).mul(max(amber, white).mul(0.4).oneMinus())), nc = nrm(nMap, con.b, float(0.6)), nl = nrm(nMap, le.b, float(1.0)), normal = normalize(mix(mix(mix(nt, nc, stone), nl, litter), vg.normal, past)), rough = mix(mix(mix(mix(tar.b.z.mul(0.26).add(0.62).sub(lines.mul(0.08)).sub(rubber.mul(0.14)), float(0.30), damp), float(0.80), stone), float(0.78), litter), vg.rough, past);
  finish(m, { color, normal, rough, ao: mix(mix(tar.b.w, float(1), stone.mul(0.5)), vg.ao, past), low: mix(mix(rel, float(1), stone), vg.low!, past), sky }, p, carShade(positionWorld), mix(mix(float(0.40).add(damp.mul(0.50)), float(0.3), max(stone, litter)), vg.shine, past)); return m;
}

// ---- Greece: pale stone, dry earth, straw ----
const HARD = 0, LOOSE = 1, STONES = 2, CLIFF = 3, EARTH = 4, STRAW = 5, G_MEAN = [0.45, 0.39, 0.44, 0.59, 0.57, 0.44];
function scrub(p: N, nMap: N, sf: N, sky: N, share: N = float(1)): Ground {
  const mid = noiseAt(p.mul(0.043)).toVar(), big = noiseAt(p.mul(0.0071)).toVar(), P = positionWorld, steep = smoothstep(0.74, 0.52, nMap.y.add(mid.x.sub(0.5).mul(0.34)).add(big.y.sub(0.5).mul(0.30))).toVar(), flat = steep.oneMinus().toVar(), ws = max(sf.z.mul(0.95), smoothstep(0.55, 0.80, mid.w.add(smoothstep(0.95, 0.72, nMap.y).mul(0.42)))).mul(flat).toVar(), rest = flat.sub(ws).max(0).toVar(), wg = rest.mul(smoothstep(0.32, 0.62, sf.w.mul(0.62).add(mid.y.sub(0.5).mul(0.9)))).toVar(), we = rest.sub(wg).max(0).toVar();
  const rk = cliff(CLIFF, 5.4, nMap, steep.mul(share), true), st = layer(STONES, p, 2.2, true, ws.mul(share)), ea = layer(EARTH, p, 3.4, true, we.mul(share)), gr = layer(STRAW, p, 2.8, true, wg.mul(share)), hr = hblend(steep, rk.a.w), hs = hblend(ws, st.a.w, 0.6), he = hblend(we, ea.a.w), hg = hblend(wg, gr.a.w), t = hr.add(hs).add(he).add(hg).max(1e-3), rr = rk.a.w.div(G_MEAN[CLIFF]), rs = st.a.w.div(G_MEAN[STONES]), re = ea.a.w.div(G_MEAN[EARTH]), rg = gr.a.w.div(G_MEAN[STRAW]);
  // Layers of limestone, stained with rust, run through every cutting
  const strata = where(steep.greaterThan(0), () => [noiseAt(vec2(P.y.mul(0.19).add(mid.z.mul(0.4)), 0.31))])[0].x, cr = rk.a.xyz.mul(mix(vec3(0.86, 0.68, 0.50), vec3(1.16, 1.05, 0.88), smoothstep(0.25, 0.65, strata))).mul(big.z.mul(0.35).add(0.82)).mul(hollow(rr)), ce = ea.a.xyz.mul(mix(vec3(0.95, 0.80, 0.66), vec3(1.12, 1.04, 0.92), big.x)).mul(hollow(re)), cs = st.a.xyz.mul(vec3(1.12, 1.02, 0.84)).mul(hollow(rs)), cg = mix(gr.a.xyz, lum(gr.a.xyz).mul(vec3(0.92, 0.90, 0.42)), big.y.mul(0.55)).mul(mix(float(0.70), float(1.02), smoothstep(0.35, 0.85, sky))).mul(hollow(rg));
  const c = cr.mul(hr).add(cs.mul(hs)).add(ce.mul(he)).add(cg.mul(hg)).div(t), b = st.b.mul(hs).add(ea.b.mul(he)).add(gr.b.mul(hg)).div(hs.add(he).add(hg).max(1e-3)), k = hr.div(t).toVar(); /* where bushes are too small and too many to stand there as plants, the ground is speckled with them */ const away = smoothstep(75, 170, P.sub(cameraPosition).length()).mul(flat).toVar(), dots = where(away.greaterThan(0), () => [noiseAt(p.mul(0.125))])[0], bush = smoothstep(0.55, 0.61, dots.x.mul(0.8).add(dots.z.mul(0.2)).add(mid.y.sub(0.5).mul(0.25))).mul(away).mul(0.85).toVar();
  return { color: mix(c, vec3(0.062, 0.066, 0.030), bush), normal: normalize(mix(nrm(nMap, b, float(1.0)), rk.n, k)), rough: mix(b.z.mul(0.25).add(0.70), float(0.80), k), ao: mix(b.w, rk.b.w, k), low: rr.mul(hr).add(rs.mul(hs)).add(re.mul(he)).add(rg.mul(hg)).div(t), sky, shine: float(0.18) };
}
export const dryHill = (): RoughMaterial => hill(scrub);
/** Broken stone rolled flat by lorries: two pale swept lines, loose rubble between and beside them, ledges of rock that come through. */
export function dryRoad(): RoughMaterial {
  const m = new RoughMaterial(), { s, x, e } = lane(), p = positionWorld.xz, sf = texture(W.surfTex, mapUV(p)).toVar(), nMap = mapNormal(p).toVar(), sky = skyAt(p).toVar(), n1 = noiseAt(vec2(s.mul(0.013), x.mul(0.55))), n2 = noiseAt(vec2(s.mul(0.045), x.mul(1.9))), n3 = noiseAt(p.mul(0.09)), n4 = noiseAt(p.mul(0.011));
  const wob = n1.x.sub(0.5).mul(0.35).add(n1.w.sub(0.5).mul(0.15)).toVar(), /* ruts a hand wide, one beside the other */ tread = noiseAt(vec2(s.mul(0.0042), x.add(wob).mul(0.33))).w, g = (c: number, wd: number): N => x.sub(c).add(wob).div(wd).pow(2).pow(1.6).negate().exp(), lines = g(0.80, 0.50).add(g(-0.80, 0.50)).add(g(0, 1.5).mul(0.25)).clamp(0, 1).mul(n2.y.mul(0.55).add(0.72)).clamp(0, 1).toVar(), edge = smoothstep(-0.45, 0.45, e.add(n3.x.sub(0.5).mul(1.2)).add(n2.w.sub(0.5).mul(0.5))).toVar(), road = edge.oneMinus().toVar();
  const berm = smoothstep(0.70, 0.15, e.abs()).add(smoothstep(0.42, 0.10, x.add(wob).abs()).mul(0.75)).mul(n2.x.add(0.45)).add(smoothstep(0.54, 0.72, n3.z).mul(0.85)).clamp(0, 1).toVar(), kn = berm.mul(lines.mul(0.85).oneMinus()).mul(road).toVar(), kp = lines.mul(kn.oneMinus()).mul(road).toVar(), kl = lines.oneMinus().mul(kn.oneMinus()).mul(road).toVar(), kr = smoothstep(0.70, 0.80, n4.w.mul(0.6).add(n3.y.mul(0.4))).mul(road).toVar();
  const pk = layer(HARD, p, 2.5, true, kp), lo = layer(LOOSE, p, 1.9, true, kl), sn = layer(STONES, p, 1.55, false, kn), rk = layer(CLIFF, p, 3.6, false, kr), vg = unpacked(where(edge.greaterThan(0.004), () => packed(scrub(p, nMap, sf, sky, edge)), nMap, sf, sky)), wp = hblend(kp, pk.a.w, 0.5), wl = hblend(kl, lo.a.w, 0.6), wn = hblend(kn, sn.a.w, 0.8), wr = hblend(kr, rk.a.w, 0.9), wv = edge, t = wp.add(wl).add(wn).add(wr).add(wv).max(1e-3), own = wp.add(wl).add(wn).add(wr).max(1e-3);
  const rel = pk.a.w.mul(wp).add(lo.a.w.mul(wl)).add(sn.a.w.mul(wn)).add(rk.a.w.mul(wr)).div(wp.mul(G_MEAN[0]).add(wl.mul(G_MEAN[1])).add(wn.mul(G_MEAN[2])).add(wr.mul(G_MEAN[3])).max(1e-3)).toVar(), pale = (c: N, k: number, tint: N): N => mix(c, lum(c).mul(tint), k);
  const c0 = pale(pk.a.xyz, 0.25, vec3(1.14, 1.0, 0.76)).mul(vec3(1.44, 1.16, 0.74)).mul(wp).add(pale(lo.a.xyz, 0.15, vec3(1.14, 1.0, 0.74)).mul(vec3(1.18, 0.96, 0.62)).mul(wl)).add(pale(sn.a.xyz, 0.7, vec3(1.17, 1.0, 0.76)).mul(vec3(1.20, 1.04, 0.76)).mul(wn)).add(rk.a.xyz.mul(vec3(0.95, 0.88, 0.76)).mul(wr)).div(own).mul(hollow(rel)).mul(n4.y.mul(0.28).add(0.88)).mul(n2.z.mul(0.24).add(0.88)).mul(mix(float(0.84), float(1.26), smoothstep(0.36, 0.62, tread))), k = wv.div(t).toVar(), color = mix(c0, vg.color, k), b = pk.b.mul(wp).add(lo.b.mul(wl)).add(sn.b.mul(wn)).add(rk.b.mul(wr)).div(own);
  const shallow = smoothstep(0, 0.17, cameraPosition.sub(positionWorld).normalize().y).mul(0.6).add(0.4); finish(m, { color, normal: normalize(mix(nrm(nMap, b, shallow.mul(mix(float(1.45), float(2.0), wn.div(own)))), vg.normal, k)), rough: mix(b.z.mul(0.22).add(0.74).sub(lines.mul(0.10)), vg.rough, k), ao: mix(b.w, vg.ao, k), low: mix(rel, vg.low!, k), sky }, p, carShade(positionWorld), mix(lines.mul(0.18).add(0.18), vg.shine, k)); return m;
}

// ---- Sweden: everything white ----
/** Deep snow, blue in its hollows, with needles and bark blown down under the trees. */
function drifts(p: N, nMap: N, sky: N, share?: N): Ground {
  const sn = snowy(p, share), under = smoothstep(0.62, 0.22, sky).toVar(), crumbs = where(under.greaterThan(0), () => [vec4(smoothstep(0.66, 0.80, noiseAt(p.mul(1.9)).x.mul(0.6).add(noiseAt(p.mul(0.23)).y.mul(0.4))).mul(under).mul(0.55), 0, 0, 0)], under)[0].x, wind = noiseAt(vec2(p.x.add(p.y.mul(0.4)).mul(0.11), p.y.sub(p.x.mul(0.4)).mul(0.028))).z;
  return { color: mix(sn.color.mul(wind.mul(0.12).add(0.93)), vec3(0.16, 0.12, 0.085), crumbs), normal: normalize(nrm(nMap, sn.l.b, float(0.85))), rough: sn.l.b.z.mul(0.35).add(0.45).sub(sn.glint.mul(0.35)), ao: float(1), low: sn.l.a.w.div(0.55), sky, shine: float(0.42).add(sn.glint.mul(2.2)) };
}
export const snowHill = (): RoughMaterial => hill((p, nMap, _sf, sky) => drifts(p, nMap, sky));
/** Snow packed by those who drove before and scratched by their studs: long stripes, polished in the wheel lines, where a little gravel comes through. Crumbs lie along the banks. */
export function snowRoad(): RoughMaterial {
  const m = Object.assign(new RoughMaterial(), { glossy: true }), { s, x, e } = lane(), p = positionWorld.xz, nMap = mapNormal(p).toVar(), sky = skyAt(p).toVar(), n3 = noiseAt(p.mul(0.09)), on = smoothstep(0.30, -0.10, e.add(n3.x.sub(0.5).mul(0.4))).toVar(), [n1, n4, studs, scratch] = where(on.greaterThan(0), () => [noiseAt(vec2(s.mul(0.013), x.mul(0.55))), noiseAt(p.mul(0.011)), noiseAt(vec2(s.mul(0.0090), x.add(s.mul(0.021).sin().mul(0.22)).mul(0.37))), noiseAt(vec2(s.mul(0.034), x.add(s.mul(0.083).sin().mul(0.07)).mul(0.83)))], on), wob = n1.x.sub(0.5).mul(0.30).toVar(), g = (c: number, wd: number): N => x.sub(c).add(wob).div(wd).pow(2).pow(1.6).negate().exp();
  const lines = g(0.78, 0.40).add(g(-0.78, 0.40)).clamp(0, 1).mul(on).toVar(), stripes = studs.y.mul(0.65).add(scratch.x.mul(0.35)).toVar(), hard = lines.mul(smoothstep(0.22, 0.52, stripes).mul(0.55).add(0.42)).add(on.mul(smoothstep(0.50, 0.70, scratch.z)).mul(0.30)).min(1).toVar(), grit = lines.mul(smoothstep(0.60, 0.80, n4.x.mul(0.55).add(n1.y.mul(0.30)).add(scratch.y.mul(0.28)))).mul(0.62).toVar();
  const v = drifts(p, nMap, sky), smooth = on.mul(0.75).toVar(), sc = layer(5, p, 1.6, false, grit), dirt = on.mul(n4.z.mul(0.5).add(n3.z.mul(0.4)).add(stripes.sub(0.45).mul(0.9))).clamp(0, 1).mul(0.85), white = mix(v.color, vec3(0.62, 0.635, 0.66), smooth), base = mix(white, white.mul(vec3(0.74, 0.67, 0.58)), dirt), snow = mix(base, vec3(0.40, 0.42, 0.455).mul(stripes.mul(0.55).add(0.68)).mul(mix(float(0.76), float(1.14), smoothstep(0.36, 0.62, scratch.w))), hard), color = mix(snow, sc.a.xyz.mul(vec3(0.62, 0.52, 0.42)), grit.mul(smoothstep(0.35, 0.65, sc.a.w)));
  finish(m, { color, normal: normalize(mix(v.normal, nrm(nMap, vec3(scratch.x, 0.5, 0.5), float(0.16)), hard)), rough: mix(v.rough, float(0.22), hard.mul(0.85)), ao: float(1), low: mix(v.low!, float(1), max(hard, smooth)), sky }, p, carShade(positionWorld), mix(v.shine, float(0.85), hard)); return m;
}
