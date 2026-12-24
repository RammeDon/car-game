import { finish, hblend, hollow, type Layer, layer, lum, noiseAt, nrm, type Surface, where } from './ground.ts';
import { carShade, mapNormal, mapUV, type N, RoughMaterial, skyAt, W } from './shared.ts';
import { attribute, cameraPosition, float, max, mix, normalize, positionWorld, smoothstep, texture, varying, vec2, vec3, vec4 } from './tsl.ts';

/** Layers of the winter mountain, in the order of ALPS_LAYERS in assets.ts. */
const TAR = 0, SNOW = 1, ROCK = 2, ICE = 3, GRASS = 4, SCREE = 5, MEAN = [0.58, 0.55, 0.57, 0.60, 0.44, 0.58];

interface Ground extends Surface { shine: N }
/** Snow: bright, faintly blue in the shade, with single crystals that catch the sun up close. */
export function snowy(p: N, when?: N): { l: Layer; color: N; glint: N } {
  const l = layer(SNOW, p, 3.6, true, when), near = smoothstep(16, 3, positionWorld.sub(cameraPosition).length()).toVar(), some = when ?? float(1), big = where(some.greaterThan(0), () => [noiseAt(p.mul(0.013))])[0], spark = where(some.mul(near).greaterThan(0), () => [vec4(smoothstep(0.80, 0.86, noiseAt(p.mul(7.3)).x.mul(0.55).add(noiseAt(p.yx.mul(9.1)).z.mul(0.45))).mul(near), 0, 0, 0)])[0].x;
  return { l, /* blue in its own hollows */ color: l.a.xyz.mul(mix(vec3(0.93, 0.96, 1.0), vec3(1.0, 0.995, 0.98), big.x)).mul(big.y.mul(0.10).add(0.93)).mul(mix(vec3(0.74, 0.82, 0.93), vec3(1.02), smoothstep(0.30, 0.60, l.a.w))), glint: spark };
}
/** Everything beside the road: rock where it is steep, dry grass and stones where it is not, and snow on whatever faces up. */
function wild(p: N, nMap: N, sf: N, sky: N, share: N = float(1)): Ground {
  const P = positionWorld, wx = nMap.x.abs().pow(3).toVar(), wz = nMap.z.abs().pow(3).toVar(), side = wx.div(wx.add(wz).max(1e-4)).toVar(), mid = noiseAt(p.mul(0.037)).toVar(), big = noiseAt(p.mul(0.0061));
  const steep = smoothstep(0.80, 0.60, nMap.y.add(mid.x.sub(0.5).mul(0.16))).toVar(), stones = max(sf.w.mul(0.85), smoothstep(0.93, 0.80, nMap.y).mul(0.7)).mul(mid.y.add(0.5).min(1)).mul(steep.oneMinus()).toVar(), bare = steep.oneMinus().mul(stones.oneMinus()).toVar();
  // Rock is seen from the side, so its picture hangs on the wall instead of being stretched down it
  const hard = steep.mul(share).toVar(), r1 = layer(ROCK, vec2(P.z.add(P.x.mul(0.25)), P.y), 5.2, false, hard.mul(side)), r2 = layer(ROCK, vec2(P.x.add(P.z.mul(0.25)), P.y), 5.2, false, hard.mul(side.oneMinus())), ra = mix(r2.a, r1.a, side).toVar(), rb = mix(r2.b, r1.b, side).toVar(), gr = layer(GRASS, p, 2.8, true, bare.mul(share)), sc = layer(SCREE, p, 2.3, true, stones.mul(share)), sn = snowy(p, smoothstep(0.04, 0.10, sf.z).mul(share));
  const d = rb.xy.sub(0.5).mul(2), rockN = normalize(nMap.add(vec3(d.x.mul(side.oneMinus()), d.y.mul(0.8), d.x.mul(side)).mul(1.1))).toVar();
  const wr = hblend(steep, ra.w), ws = hblend(stones, sc.a.w), wg = hblend(bare, gr.a.w), t = wr.add(ws).add(wg).max(1e-3);
  const under = smoothstep(0.72, 0.30, sky).toVar() /* among trees */, relR = ra.w.div(MEAN[ROCK]), relS = sc.a.w.div(MEAN[SCREE]), relG = gr.a.w.div(MEAN[GRASS]), low = relR.mul(wr).add(relS.mul(ws)).add(relG.mul(wg)).div(t); const strata = noiseAt(vec2(P.y.mul(0.21).add(mid.z.mul(0.5)), 0.31)).x, cr = ra.xyz.mul(mix(vec3(0.78, 0.80, 0.84), vec3(1.12, 1.06, 0.97), strata)).mul(big.z.mul(0.4).add(0.8)).mul(hollow(relR)), cg = mix(mix(gr.a.xyz, lum(gr.a.xyz).mul(vec3(1.12, 0.92, 0.55)), 0.4).mul(big.y.mul(0.5).add(0.68)), /* brown needles below the trees */ lum(gr.a.xyz).mul(vec3(0.46, 0.33, 0.20)), under.mul(0.7)).mul(hollow(relG)), cs = sc.a.xyz.mul(0.92).mul(hollow(relS));
  const c0 = cr.mul(wr).add(cs.mul(ws)).add(cg.mul(wg)).div(t), b0 = rb.mul(wr).add(sc.b.mul(ws)).add(gr.b.mul(wg)).div(t), n0 = normalize(mix(nrm(nMap, sc.b.mul(ws).add(gr.b.mul(wg)).div(ws.add(wg).max(1e-3)), float(1.0)), rockN, wr.div(t))).toVar();
  // Snow: the map says how much, height and slope say where. On rock it lies on the ledges
  const lie = smoothstep(0.50, 0.80, n0.y.add(mid.w.sub(0.5).mul(0.2))), cover = smoothstep(0.30, 0.70, sf.z.add(mid.x.sub(0.5).mul(0.35)).sub(gr.a.w.mul(wg.div(t)).mul(0.22)).add(0.05)).mul(mix(float(1), lie, steep.mul(0.85).add(0.15))).mul(under.mul(0.55).oneMinus()).toVar(); // the branches keep the snow off the ground below them
  return { color: mix(c0, sn.color, cover), normal: normalize(mix(n0, nrm(nMap, sn.l.b, float(0.75)), cover)), rough: mix(b0.z.mul(0.35).add(0.60), sn.l.b.z.mul(0.35).add(0.42).sub(sn.glint.mul(0.35)), cover), ao: mix(b0.w, float(1), cover.mul(0.8)), low: mix(low, sn.l.a.w.div(MEAN[SNOW]), cover), sky, shine: mix(float(0.22), float(0.42).add(sn.glint.mul(2.2)), cover) };
}

/** The mountain itself. */
export function mountainMaterial(): RoughMaterial {
  const m = new RoughMaterial(), p = positionWorld.xz, nMap = mapNormal(p).toVar(), sf = texture(W.surfTex, mapUV(p)).toVar(), cav = texture(W.normalTex, mapUV(p)).z, w = wild(p, nMap, sf, skyAt(p).toVar());
  finish(m, { ...w, ao: w.ao.mul(cav.mul(0.7).add(0.65).min(1)) }, p, carShade(positionWorld), w.shine); return m;
}

/** Old mountain tarmac: worn wheel lines, patches of ice that can be read from the driver's seat, and snow driven smooth. */
export function tarmacMaterial(): RoughMaterial {
  const m = Object.assign(new RoughMaterial(), { glossy: true }), r = varying(attribute('road', 'vec4')), p = positionWorld.xz, s = r.x, x = r.y, w = r.w, e = r.z.abs().sub(w).toVar(), sf = texture(W.surfTex, mapUV(p)).toVar(), nMap = mapNormal(p).toVar(), n1 = noiseAt(vec2(s.mul(0.013), x.mul(0.55))), n2 = noiseAt(vec2(s.mul(0.045), x.mul(1.9))), n3 = noiseAt(p.mul(0.09)), n4 = noiseAt(p.mul(0.011)), fine = noiseAt(p.mul(0.61));
  const g = (c: number, wd: number) => x.sub(c).div(wd).pow(2).pow(1.6).negate().exp(), lines = g(0.78, 0.42).add(g(-0.78, 0.42)).clamp(0, 1).mul(n2.y.mul(0.5).add(0.75)).clamp(0, 1).toVar();
  // Edge of the tarmac: broken, with grit washed against it
  const edge = smoothstep(-0.10, 0.16, e.add(n2.w.sub(0.5).mul(0.30)).add(fine.x.sub(0.5).mul(0.16))).toVar(), on = edge.oneMinus().toVar(), tar = layer(TAR, p, 2.9, true, on), ic = layer(ICE, p, 2.1, true, sf.x.add(fine.y.sub(0.5).mul(0.30)).sub(0.08).mul(on)), sn = snowy(p, smoothstep(0.02, 0.06, sf.z).mul(on)), sc = layer(SCREE, p, 1.6, false, smoothstep(-1.45, -1.35, e).mul(on)), sky = skyAt(p).toVar(), beside = where(edge.greaterThan(0.004), () => { const v = wild(p, nMap, sf, sky, edge); return [vec4(v.color, v.rough), vec4(v.normal, v.ao), vec4(v.shine, v.low!, 0, 0)]; }, nMap, sf, sky), vg = { color: beside[0].xyz, rough: beside[0].w, normal: beside[1].xyz, ao: beside[1].w, shine: beside[2].x, low: beside[2].y }, grit = smoothstep(-0.95, 0.05, e.add(n1.x.sub(0.5).mul(0.9))).mul(smoothstep(0.35, 0.8, n3.w.add(sc.a.w.mul(0.35)))).mul(edge.oneMinus()).mul(0.75).toVar();
  // Repairs: darker rectangles laid over the years
  const lot = vec2(s.div(7.3), x.div(2.6).add(0.5)).toVar(), id = lot.floor(), f = lot.fract(), rnd = noiseAt(id.mul(vec2(0.137, 0.311)).add(0.07)).x, mend = smoothstep(0.66, 0.67, rnd).mul(smoothstep(0.02, 0.035, f.x)).mul(smoothstep(0.98, 0.965, f.x)).mul(smoothstep(0.05, 0.08, f.y)).mul(smoothstep(0.95, 0.92, f.y)).toVar();
  const damp = smoothstep(0.42, 0.78, n4.x.add(n1.z.mul(0.25)).add(sf.x.mul(0.25))).mul(0.55).toVar(), relT = mix(tar.a.w.div(MEAN[TAR]), sc.a.w.div(MEAN[SCREE]), grit).toVar(), dry = tar.a.xyz.mul(hollow(tar.a.w.div(MEAN[TAR]))).mul(n4.y.mul(0.30).add(0.86)).mul(mix(float(1), float(0.86), lines)).mul(mix(float(1), float(0.62), mend)).mul(n2.z.mul(0.16).add(0.92)).mul(mix(float(1), float(0.62), damp)).toVar();
  // Ice: the map gives the patch to half a metre, noise its ragged rim. White frost along the rim, dark and glassy inside
  const raw = sf.x.add(fine.y.sub(0.5).mul(0.30)).add(ic.a.w.sub(0.5).mul(0.22)).toVar(), ice = smoothstep(0.34, 0.54, raw).toVar(), rim = smoothstep(0.20, 0.44, raw).mul(smoothstep(0.92, 0.52, raw)).toVar(), clear = smoothstep(0.22, 0.58, n3.x.mul(0.6).add(n1.y.mul(0.4))).mul(0.82).toVar();
  const iceC = mix(ic.a.xyz.mul(vec3(0.80, 0.94, 1.06)).mul(0.66), dry.mul(0.55).add(vec3(0.026, 0.040, 0.052)).add(ic.a.xyz.mul(smoothstep(0.52, 0.80, ic.a.w)).mul(0.20)) /* tarmac seen through it, with white cracks */, clear.mul(rim.oneMinus())).toVar(), snow = smoothstep(0.32, 0.66, sf.z.add(fine.z.sub(0.5).mul(0.35)).add(sn.l.a.w.sub(0.5).mul(0.20))).mul(edge.oneMinus()).toVar(), packed = lines.mul(0.62).add(0.10).toVar();
  const c1 = mix(mix(mix(dry, sc.a.xyz.mul(0.8), grit), iceC, ice), vec3(0.62, 0.68, 0.74), rim.mul(0.42)), snowC = mix(sn.color, vec3(0.56, 0.64, 0.72), packed), c2 = mix(c1, snowC, snow), color = mix(c2, vg.color, edge);
  const nt = nrm(nMap, mix(tar.b, sc.b, grit), mix(float(0.95), float(0.55), damp)), ni = nrm(nMap, ic.b, float(0.30)), ns = nrm(nMap, sn.l.b, packed.oneMinus().mul(0.9).add(0.15)), normal = normalize(mix(mix(mix(nt, ni, ice), ns, snow), vg.normal, edge));
  const rt = mix(tar.b.z.mul(0.35).add(0.58).sub(lines.mul(0.10)), float(0.34), damp), ri = mix(ic.b.z.mul(0.42).add(0.06), float(0.045), clear), rs = mix(sn.l.b.z.mul(0.35).add(0.45), float(0.24), packed), rough = mix(mix(mix(rt, ri, ice), rs, snow), vg.rough, edge);
  finish(m, { color, normal, rough, ao: mix(mix(mix(tar.b.w, float(1), ice), float(1), snow), vg.ao, edge), low: mix(mix(mix(relT, float(1), ice), mix(sn.l.a.w.div(MEAN[SNOW]), float(1), packed), snow), vg.low, edge), sky }, p, carShade(positionWorld), mix(mix(mix(float(0.42).add(damp.mul(0.45)), float(1), ice), float(0.55), snow), vg.shine, edge)); return m;
}
