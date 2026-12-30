/**
 * Packs pictures on the graphics card, by the graphics card: four by four pixels into 16 bytes (BC7) instead of 64. They need a quarter of the memory, and
 * a quarter of the traffic every time they are looked at, which is what weak cards and laptops run out of first. The download stays as small as it was, since webp is
 * unpacked as before and only then packed again in this other way, which a card can read without unpacking.
 *
 * Every block is tried in up to three ways, and the best one is kept: one line through all four channels with 16 steps (mode 6), two groups of pixels with a line
 * of 8 steps each (mode 1, opaque blocks only), and the fourth channel by itself (mode 5) for leaves whose outline has nothing to do with their colour.
 */
const WGSL = /* wgsl */`
struct Job { size: vec2u, wide: u32, row: u32, at: u32, srgb: u32, pad: vec2u }
@group(0) @binding(0) var pic: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> blocks: array<vec4u>;
@group(0) @binding(2) var<uniform> job: Job;

const W4 = array<f32, 16>(0., 4., 9., 13., 17., 21., 26., 30., 34., 38., 43., 47., 51., 55., 60., 64.);
const W3 = array<f32, 8>(0., 9., 18., 27., 37., 46., 55., 64.);
const W2 = array<f32, 4>(0., 21., 43., 64.);
// The 32 most useful ways to part a block in two, one bit per pixel, and which pixel of the second group leaves out a bit
const PART = array<u32, 32>(0xCCCCu, 0x8888u, 0xEEEEu, 0xECC8u, 0xC880u, 0xFEECu, 0xFEC8u, 0xEC80u, 0xC800u, 0xFFECu, 0xFE80u, 0xE800u, 0xFFE8u, 0xFF00u, 0xFFF0u, 0xF000u, 0xF710u, 0x008Eu, 0x7100u, 0x08CEu, 0x008Cu, 0x7310u, 0x3100u, 0x8CCEu, 0x088Cu, 0x3110u, 0x6666u, 0x366Cu, 0x17E8u, 0x0FF0u, 0x718Eu, 0x399Cu);
const HOOK = array<u32, 32>(15u, 15u, 15u, 15u, 15u, 15u, 15u, 15u, 15u, 15u, 15u, 15u, 15u, 15u, 15u, 15u, 15u, 2u, 8u, 2u, 2u, 8u, 8u, 15u, 2u, 8u, 2u, 2u, 8u, 8u, 2u, 2u);

var<private> px: array<vec4f, 16>;
var<private> out: vec4u; var<private> bit: u32;
fn put(v: u32, n: u32) { let w = bit >> 5u; let s = bit & 31u; out[w] |= v << s; if (s + n > 32u) { out[w + 1u] |= v >> (32u - s); } bit += n; }

struct Line { a: vec4f, b: vec4f }
/** The straight line that lies best among the pixels of a group: direction of the widest spread, from end to end. */
fn line(mask: u32, chan: vec4f) -> Line {
  var n = 0.; var m = vec4f(0.); var lo = vec4f(255.); var hi = vec4f(0.);
  for (var i = 0u; i < 16u; i++) { if (((mask >> i) & 1u) == 1u) { let p = px[i] * chan; m += p; lo = min(lo, p); hi = max(hi, p); n += 1.; } } m /= max(n, 1.);
  var c0 = vec4f(0.); var c1 = vec4f(0.); var c2 = vec4f(0.); var c3 = vec4f(0.);
  for (var i = 0u; i < 16u; i++) { if (((mask >> i) & 1u) == 1u) { let d = px[i] * chan - m; c0 += d * d.x; c1 += d * d.y; c2 += d * d.z; c3 += d * d.w; } }
  var v = hi - lo; if (c0.y < 0.) { v.y = -v.y; } if (c0.z < 0.) { v.z = -v.z; } if (c0.w < 0.) { v.w = -v.w; } v += vec4f(1e-3, 2e-3, 1e-3, 3e-3) * chan;
  for (var k = 0; k < 6; k++) { v = vec4f(dot(c0, v), dot(c1, v), dot(c2, v), dot(c3, v)); let l = max(max(abs(v.x), abs(v.y)), max(abs(v.z), abs(v.w))); if (l < 1e-6) { break; } v /= l; }
  let l = length(v); if (l < 1e-6) { return Line(m, m); } v /= l; var t0 = 1e9; var t1 = -1e9;
  for (var i = 0u; i < 16u; i++) { if (((mask >> i) & 1u) == 1u) { let t = dot(px[i] * chan - m, v); t0 = min(t0, t); t1 = max(t1, t); } }
  return Line(clamp(m + v * t0, vec4f(0.), vec4f(255.)), clamp(m + v * t1, vec4f(0.), vec4f(255.)));
}
/** Both ends once more, now that it is known which step each pixel takes (least squares). \`w\`: share of the second end per pixel. */
fn again(mask: u32, w: ptr<function, array<f32, 16>>, old: Line, chan: vec4f) -> Line {
  var aa = 0.; var ab = 0.; var bb = 0.; var x = vec4f(0.); var y = vec4f(0.);
  for (var i = 0u; i < 16u; i++) { if (((mask >> i) & 1u) == 1u) { let b = (*w)[i]; let a = 1. - b; aa += a * a; ab += a * b; bb += b * b; x += px[i] * chan * a; y += px[i] * chan * b; } }
  let d = aa * bb - ab * ab; if (abs(d) < 1e-4) { return old; } return Line(clamp((x * bb - y * ab) / d, vec4f(0.), vec4f(255.)), clamp((y * aa - x * ab) / d, vec4f(0.), vec4f(255.)));
}

struct Six { a: vec4u, b: vec4u, pa: u32, pb: u32, err: f32 }
var<private> ix: array<u32, 16>;
struct End { v: vec4u, p: u32 }
fn end6(e: vec4f) -> End { let q0 = clamp(round(e / 2.), vec4f(0.), vec4f(127.)); let q1 = clamp(round((e - 1.) / 2.), vec4f(0.), vec4f(127.)); let d0 = q0 * 2. - e; let d1 = q1 * 2. + 1. - e; if (dot(d1, d1) < dot(d0, d0)) { return End(vec4u(q1), 1u); } return End(vec4u(q0), 0u); }
fn try6(l: Line, w: ptr<function, array<f32, 16>>) -> Six {
  let a = end6(l.a); let b = end6(l.b); let A = vec4f(a.v * 2u + vec4u(a.p)); let B = vec4f(b.v * 2u + vec4u(b.p)); let d = B - A; let dd = max(dot(d, d), 1e-6); var err = 0.;
  for (var i = 0u; i < 16u; i++) { let k = u32(clamp(round(dot(px[i] - A, d) / dd * 15.), 0., 15.)); let s = W4[k]; let r = floor((A * (64. - s) + B * s + 32.) / 64.) - px[i]; err += dot(r, r); ix[i] = k; (*w)[i] = s / 64.; }
  return Six(a.v, b.v, a.p, b.p, err);
}

struct One { a: vec3u, b: vec3u, p: u32, err: f32 }
fn try1(mask: u32, l: Line, w: ptr<function, array<f32, 16>>, idx: ptr<function, array<u32, 16>>) -> One {
  var best = One(vec3u(0u), vec3u(0u), 0u, 1e18);
  for (var p = 0u; p < 2u; p++) {
    // Six bits and a seventh that both ends share, spread over eight
    let f = f32(p); let qa = clamp(round((l.a.xyz * 127. / 255. - f) / 2.), vec3f(0.), vec3f(63.)); let qb = clamp(round((l.b.xyz * 127. / 255. - f) / 2.), vec3f(0.), vec3f(63.)); let sa = vec3u(qa) * 2u + p; let sb = vec3u(qb) * 2u + p; let A = vec3f((sa << vec3u(1u)) | (sa >> vec3u(6u))); let B = vec3f((sb << vec3u(1u)) | (sb >> vec3u(6u)));
    let d = B - A; let dd = max(dot(d, d), 1e-6); var err = 0.; var k: array<u32, 16>;
    for (var i = 0u; i < 16u; i++) { if (((mask >> i) & 1u) == 1u) { k[i] = u32(clamp(round(dot(px[i].xyz - A, d) / dd * 7.), 0., 7.)); let s = W3[k[i]]; let r = floor((A * (64. - s) + B * s + 32.) / 64.) - px[i].xyz; err += dot(r, r); } }
    if (err < best.err) { best = One(vec3u(qa), vec3u(qb), p, err); for (var i = 0u; i < 16u; i++) { if (((mask >> i) & 1u) == 1u) { (*idx)[i] = k[i]; (*w)[i] = W3[k[i]] / 64.; } } }
  }
  return best;
}
/** How far the pixels of both groups lie from their own lines: quick, to find the best way to part them. */
fn stray(mask: u32) -> f32 {
  var e = 0.; for (var g = 0u; g < 2u; g++) { let k = select(~mask, mask, g == 1u) & 0xFFFFu; var n = 0.; var m = vec3f(0.); for (var i = 0u; i < 16u; i++) { if (((k >> i) & 1u) == 1u) { m += px[i].xyz; n += 1.; } } m /= max(n, 1.); var xx = vec3f(0.); var xy = vec3f(0.); for (var i = 0u; i < 16u; i++) { if (((k >> i) & 1u) == 1u) { let d = px[i].xyz - m; xx += d * d; xy += d * d.yzx; } }
    // All of the spread less that along the widest direction, by three steps of the power method
    var v = vec3f(1., 1., 1.); if (xy.x < 0.) { v.y = -1.; } if (xy.z < 0.) { v.z = -1.; } for (var q = 0; q < 3; q++) { v = vec3f(xx.x * v.x + xy.x * v.y + xy.z * v.z, xy.x * v.x + xx.y * v.y + xy.y * v.z, xy.z * v.x + xy.y * v.y + xx.z * v.z); v /= max(length(v), 1e-6); } let u = vec3f(xx.x * v.x + xy.x * v.y + xy.z * v.z, xy.x * v.x + xx.y * v.y + xy.y * v.z, xy.z * v.x + xy.y * v.y + xx.z * v.z); e += xx.x + xx.y + xx.z - dot(u, v); }
  return e;
}

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= job.wide || id.y * 4u >= job.size.y) { return; } var solid = true;
  for (var i = 0u; i < 16u; i++) { let q = min(id.xy * 4u + vec2u(i & 3u, i >> 2u), job.size - 1u); var c = textureLoad(pic, q, 0); if (job.srgb == 1u) { c = vec4f(select(1.055 * pow(max(c.xyz, vec3f(1e-6)), vec3f(1. / 2.4)) - 0.055, c.xyz * 12.92, c.xyz <= vec3f(0.0031308)), c.w); } px[i] = round(c * 255.); solid = solid && px[i].w > 254.5; }
  var w: array<f32, 16>; var l = line(0xFFFFu, vec4f(1.)); var six = try6(l, &w); var keep = ix;
  for (var k = 0; k < 2 && six.err > 8.; k++) { l = again(0xFFFFu, &w, l, vec4f(1.)); let s = try6(l, &w); if (s.err < six.err) { six = s; keep = ix; } else { break; } }
  out = vec4u(0u); bit = 0u; var best = six.err; var way = 6u;
  // Two groups with a line each
  var part = 0u; var u: One; var v: One; var k1: array<u32, 16>;
  if (solid && best > 24.) {
    var e0 = 1e18; for (var p = 0u; p < 32u; p++) { let e = stray(PART[p]); if (e < e0) { e0 = e; part = p; } } let m1 = PART[part]; let m0 = ~m1 & 0xFFFFu; let c = vec4f(1., 1., 1., 0.); var w1: array<f32, 16>; var kk: array<u32, 16>;
    var a = line(m0, c); var b = line(m1, c); u = try1(m0, a, &w1, &kk); v = try1(m1, b, &w1, &kk); k1 = kk; a = again(m0, &w1, a, c); b = again(m1, &w1, b, c); let u2 = try1(m0, a, &w1, &kk); let v2 = try1(m1, b, &w1, &kk);
    for (var i = 0u; i < 16u; i++) { if (((m1 >> i) & 1u) == 1u) { if (v2.err < v.err) { k1[i] = kk[i]; } } else if (u2.err < u.err) { k1[i] = kk[i]; } } if (u2.err < u.err) { u = u2; } if (v2.err < v.err) { v = v2; } if (u.err + v.err < best) { best = u.err + v.err; way = 1u; }
  }
  // The fourth channel by itself
  var c5a = vec3u(0u); var c5b = vec3u(0u); var a5 = vec2u(0u); var k5: array<u32, 16>; var q5: array<u32, 16>;
  if (!solid && best > 64.) {
    let c = vec4f(1., 1., 1., 0.); var ln = line(0xFFFFu, c); var lo = 255.; var hi = 0.; for (var i = 0u; i < 16u; i++) { lo = min(lo, px[i].w); hi = max(hi, px[i].w); } var w5: array<f32, 16>; var e5 = 1e18;
    for (var r = 0; r < 2; r++) { let qa = vec3u(clamp(round(ln.a.xyz * 127. / 255.), vec3f(0.), vec3f(127.))); let qb = vec3u(clamp(round(ln.b.xyz * 127. / 255.), vec3f(0.), vec3f(127.))); let A = vec3f((qa << vec3u(1u)) | (qa >> vec3u(6u))); let B = vec3f((qb << vec3u(1u)) | (qb >> vec3u(6u))); let d = B - A; let dd = max(dot(d, d), 1e-6); var e = 0.; var kc: array<u32, 16>; var ka: array<u32, 16>;
      for (var i = 0u; i < 16u; i++) { kc[i] = u32(clamp(round(dot(px[i].xyz - A, d) / dd * 3.), 0., 3.)); let s = W2[kc[i]]; let g = floor((A * (64. - s) + B * s + 32.) / 64.) - px[i].xyz; ka[i] = u32(clamp(round((px[i].w - lo) / max(hi - lo, 1.) * 3.), 0., 3.)); let t = W2[ka[i]]; let h = floor((lo * (64. - t) + hi * t + 32.) / 64.) - px[i].w; e += dot(g, g) + h * h; w5[i] = s / 64.; }
      if (e < e5) { e5 = e; c5a = qa; c5b = qb; k5 = kc; q5 = ka; } ln = again(0xFFFFu, &w5, ln, c); }
    a5 = vec2u(u32(lo), u32(hi)); if (e5 < best) { best = e5; way = 5u; }
  }
  if (way == 6u) {
    var a = six.a; var b = six.b; var pa = six.pa; var pb = six.pb; let turn = keep[0] >= 8u; if (turn) { let t = a; a = b; b = t; let s = pa; pa = pb; pb = s; }
    put(64u, 7u); for (var c = 0u; c < 4u; c++) { put(a[c], 7u); put(b[c], 7u); } put(pa, 1u); put(pb, 1u); for (var i = 0u; i < 16u; i++) { put(select(keep[i], 15u - keep[i], turn), select(4u, 3u, i == 0u)); }
  } else if (way == 1u) {
    let m1 = PART[part]; let hook = HOOK[part]; let ta = k1[0] >= 4u; let tb = k1[hook] >= 4u; if (ta) { let t = u.a; u.a = u.b; u.b = t; } if (tb) { let t = v.a; v.a = v.b; v.b = t; }
    put(2u, 2u); put(part, 6u); for (var c = 0u; c < 3u; c++) { put(u.a[c], 6u); put(u.b[c], 6u); put(v.a[c], 6u); put(v.b[c], 6u); } put(u.p, 1u); put(v.p, 1u);
    for (var i = 0u; i < 16u; i++) { let second = ((m1 >> i) & 1u) == 1u; let k = select(k1[i], 7u - k1[i], select(ta, tb, second)); put(k, select(3u, 2u, i == 0u || i == hook)); }
  } else {
    let tc = k5[0] >= 2u; let ta = q5[0] >= 2u; if (tc) { let t = c5a; c5a = c5b; c5b = t; } if (ta) { a5 = a5.yx; }
    put(32u, 6u); put(0u, 2u); for (var c = 0u; c < 3u; c++) { put(c5a[c], 7u); put(c5b[c], 7u); } put(a5.x, 8u); put(a5.y, 8u); for (var i = 0u; i < 16u; i++) { put(select(k5[i], 3u - k5[i], tc), select(2u, 1u, i == 0u)); } for (var i = 0u; i < 16u; i++) { put(select(q5[i], 3u - q5[i], ta), select(2u, 1u, i == 0u)); }
  }
  blocks[job.at + id.y * job.row + id.x] = out;
}`;

/* eslint-disable @typescript-eslint/no-explicit-any */
type Gpu = any;
/** One level of one layer. `row`: blocks from one line of blocks to the next, a multiple of 16 as copying asks for. */
interface Part { level: number; layer: number; w: number; h: number; wide: number; high: number; row: number; at: number }

export class Press {
  private pipe: Gpu; /** Bytes saved so far. */ saved = 0;
  constructor(private device: Gpu) { this.pipe = device.createComputePipeline({ label: 'press', layout: 'auto', compute: { module: device.createShaderModule({ label: 'press', code: WGSL }), entryPoint: 'main' } }); }
  /** Only where it helps: cards that read such blocks, and not the stand-in that computes pictures on the processor. */
  static fits(device: Gpu): boolean { const i = device?.adapterInfo, q = new URLSearchParams(location.search); return !!device?.features.has('texture-compression-bc') && !q.has('nopress') && (q.has('press') || !(i?.isFallbackAdapter || /swiftshader|llvmpipe|basic render/i.test(`${i?.architecture} ${i?.description} ${i?.device}`))); }
  /** Four must go into both sides, and it must fit into what the card hands over in one piece. */ can(t: Gpu): boolean { return t.width * t.height * t.depthOrArrayLayers * 1.35 < this.device.limits.maxStorageBufferBindingSize && t.width % 4 === 0 && t.height % 4 === 0 && /^rgba8unorm/.test(t.format) && t.width * t.height >= 65536; }
  /** Tries it out on a small picture. A card that refuses says so only afterwards, and by then the original would be gone. */
  async works(): Promise<boolean> { const D = this.device; D.pushErrorScope('validation'); D.pushErrorScope('out-of-memory'); const t = D.createTexture({ size: [256, 256], format: 'rgba8unorm', usage: 0x04 | 0x02 }), p = await this.pack(t); const bad = [await D.popErrorScope(), await D.popErrorScope()]; t.destroy(); p.destroy(); return !bad.some(Boolean); }
  private parts(t: Gpu): { list: Part[]; size: number } { const list: Part[] = []; let at = 0; for (let level = 0; level < t.mipLevelCount; level++) for (let layer = 0; layer < t.depthOrArrayLayers; layer++) { const w = Math.max(1, t.width >> level), h = Math.max(1, t.height >> level), wide = Math.ceil(w / 4), high = Math.ceil(h / 4), row = Math.ceil(wide / 16) * 16; list.push({ level, layer, w, h, wide, high, row, at }); at += row * high; } return { list, size: at }; }
  /** A packed copy of a picture with all its levels. The caller throws the old one away. `pause`: waited for after every so many blocks, to keep pictures coming meanwhile. */
  async pack(t: Gpu, pause?: () => Promise<void>, budget = 200_000): Promise<Gpu> {
    const D = this.device, { list, size } = this.parts(t), buf = D.createBuffer({ size: size * 16, usage: 0x80 | 0x04 }), srgb = t.format.endsWith('srgb'), out = D.createTexture({ label: t.label, size: [t.width, t.height, t.depthOrArrayLayers], mipLevelCount: t.mipLevelCount, format: srgb ? 'bc7-rgba-unorm-srgb' : 'bc7-rgba-unorm', usage: 0x04 | 0x02 }), step = 256, info = D.createBuffer({ size: list.length * step, usage: 0x40 | 0x08 });
    let enc = D.createCommandEncoder(), done = 0; const send = (): void => { D.queue.submit([enc.finish()]); enc = D.createCommandEncoder(); done = 0; };
    list.forEach((p, i) => D.queue.writeBuffer(info, i * step, new Uint32Array([p.w, p.h, p.wide, p.row, p.at, srgb ? 1 : 0, 0, 0])));
    for (const [i, p] of list.entries()) {
      const pass = enc.beginComputePass(); pass.setPipeline(this.pipe); pass.setBindGroup(0, D.createBindGroup({ layout: this.pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: t.createView({ dimension: '2d', baseMipLevel: p.level, mipLevelCount: 1, baseArrayLayer: p.layer, arrayLayerCount: 1 }) }, { binding: 1, resource: { buffer: buf } }, { binding: 2, resource: { buffer: info, offset: i * step, size: 32 } }] })); pass.dispatchWorkgroups(Math.ceil(p.wide / 8), Math.ceil(p.high / 8)); pass.end();
      enc.copyBufferToTexture({ buffer: buf, offset: p.at * 16, bytesPerRow: p.row * 16, rowsPerImage: p.high }, { texture: out, mipLevel: p.level, origin: [0, 0, p.layer] }, [p.wide * 4, p.high * 4, 1]); done += p.wide * p.high; if (pause && done >= budget) { send(); await pause(); }
    }
    send(); buf.destroy(); info.destroy(); for (const p of list) this.saved += p.w * p.h * 4 - p.wide * p.high * 16; return out;
  }
}
