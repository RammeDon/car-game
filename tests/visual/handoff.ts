/**
 * Isolate the card-to-mesh change from parallax, wind, exposure and temporal AA.
 * Render a fixed row of trees using the game's own materials, move only the point
 * used to choose detail, and count how much of the change happens in one step.
 * tsx tests/visual/handoff.ts [url] [--gpu] [--compare original-url] [--rounds 16] (0 skips timing and uses one tab at a time)
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { TREE_KINDS } from '../../src/game/scatter.ts';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const pineHeight: number = require('../../public/assets/trees/imp.json').pine_a.h;
const args = process.argv.slice(2), gpu = args.includes('--gpu'), compare = args.indexOf('--compare');
const url = args[0]?.startsWith('http') ? args[0] : 'http://localhost:4173/';
const rounds = args.includes('--rounds') ? Number(args[args.indexOf('--rounds') + 1]) : 16;
assert.ok(Number.isInteger(rounds) && rounds >= 0 && rounds % 2 === 0, 'use an even number of alternating rounds');
const browser = await chromium.launch({ args: gpu
  ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors: string[] = [];
const kinds = ['fir_a', 'spruce_a', 'tall_a', 'larch_a', 'pine_a'].map(k => TREE_KINDS.indexOf(k));

async function open(address: string) {
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
  page.on('pageerror', (e: Error) => errors.push(e.message));
  page.on('console', (m: { type(): string; text(): string }) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript('window.__name = f => f');
  await page.goto(address + '?test&stage=forest&w=480&h=270&blur=0&notaa&ground=256&shadow=256' + (gpu ? '' : '&webgl'));
  await page.waitForFunction('window.ready || window.failed', null, { timeout: 180_000 });
  const result = await page.evaluate(async ({ kinds, pineHeight, treeCount }: { kinds: number[]; pineHeight: number; treeCount: number }) => {
    const w = window as any, g = w.game, v = g.view, V = v.vegetation, C = v.camera;
    const { U, THREE: T } = g.debug, R = v.renderer, scene = new T.Scene();
    g.loop = () => undefined;
    V.warm = false;
    scene.background = new T.Color(0.65, 0.75, 0.85);
    scene.add(v.sun); v.sun.castShadow = false; R.shadowMap.enabled = false;
    const target = new T.RenderTarget(480, 270);
    R.setOutputRenderTarget(null); R.setRenderTarget(target);
    const rows = new Float32Array(kinds.length * 8);
    const herd = [V.wood, ...V.leaves];
    for (const h of herd) {
      h.begin(rows);
      h.each((m: any) => { scene.add(m); m.receiveShadow = false; });
    }
    kinds.forEach((kind, i) => {
      // Keep every tree facing the camera, well away from an angle change.
      const a = (i - 1.5) * 0.23;
      rows.set([40 * Math.sin(a), 0, 40 * (1 - Math.cos(a)), 0.82, Math.cos(a + 0.14), -Math.sin(a + 0.14), V.treeRows[6], kind], 8 * i);
      const k = V.kinds[kind];
      if (k) { V.wood.push(k.wood[2], i); V.leaves[k.leaves].push(k.leaf[2], i); }
    });
    for (const h of herd) h.end();
    const cards = V.lists[0];
    const setCards = (data: Float32Array, count: number) => {
      cards.a.array.set(data); cards.a.needsUpdate = true;
      cards.geo.instanceCount = count;
      if (cards.list) cards.list._mergedDrawInstanceCounts[0] = count;
    };
    cards.mesh.visible = true; cards.mesh.receiveShadow = false; scene.add(cards.mesh);
    C.aspect = 480 / 270; C.fov = 35; C.position.set(0, 9, 40); C.lookAt(0, 9, 0);
    C.updateProjectionMatrix(); U.time.value = 0;
    const move = (distance: number) => {
      C.position.z = distance; C.updateMatrixWorld(true); U.eye.value.copy(C.position);
      U.viewProj.value.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse);
      U.prevViewProj.value.copy(U.viewProj.value); U.invViewProj.value.copy(U.viewProj.value).invert();
    };
    move(40);
    const draw = (d: number) => { U.judge.value.set(0, 0, d); R.render(scene, C); };
    const read = () => R.readRenderTargetPixelsAsync(target, 0, 0, 480, 270) as Promise<Uint8Array>;
    // Check a pine on its own so no neighbouring branches can enter this count.
    for (const h of herd) h.each((m: any) => { m.visible = false; });
    setCards(new Float32Array([0, 0, 0, 0.82, 1, 0, V.treeRows[6], kinds[4]]), 1);
    draw(46); const far = await read();
    draw(34); const near = await read();
    let pine = 0, coverage = 0;
    for (let k = 0; k < far.length; k += 4) {
      if (far[k] !== far[0]) coverage++;
      if (far[k] !== near[k] || far[k + 1] !== near[k + 1] || far[k + 2] !== near[k + 2]) pine++;
    }
    // Change the selected side without moving the projected tree, then hold
    // halfway between sides with the temporal mask ticking as in a 60 Hz drive.
    const side = async (angle: number) => {
      U.judge.value.set(46 * Math.sin(angle), 0, 46 * Math.cos(angle));
      R.render(scene, C);
      return read();
    };
    const changes = (a: Uint8Array, b: Uint8Array) => {
      let n = 0;
      for (let k = 0; k < a.length; k += 4)
        if (a[k] !== b[k] || a[k+1] !== b[k+1] || a[k+2] !== b[k+2]) n++;
      return n;
    };
    // A change of hull also changes interpolation precision. Measure the actual
    // colour difference, so a one-code rounding change counts less than a lost branch.
    let last = far, turnTotal = 0, turnPeak = 0;
    const turnSteps: number[] = [];
    for (let i = 1; i <= 24; i++) {
      const row = await side(i * Math.PI / 96);
      let changed = 0;
      for (let k = 0; k < row.length; k += 4)
        for (let j = k; j < k + 3; j++) changed += Math.abs(row[j] - last[j]);
      turnSteps.push(changed);
      turnTotal += changed; turnPeak = Math.max(turnPeak, changed); last = row;
    }
    const sweep = U.sweep.value;
    U.sweep.value = 7.13;
    last = await side(Math.PI / 8);
    let churn = 0;
    for (let i = 1; i <= 6; i++) {
      U.time.value = i / 60;
      const frame = await side(Math.PI / 8);
      churn += changes(last, frame); last = frame;
    }
    U.sweep.value = sweep; U.time.value = 0;
    // A front-facing pine crosses mip 3 at 512 / 8 projected texels,
    // allowing for the atlas inset. Move 0.1% to either side of that boundary.
    const z = 0.82 * pineHeight * (135 / Math.tan(C.fov * Math.PI / 360)) / (64 * 0.996);
    move(z * 0.999); draw(46); const before = await read();
    move(z * 1.001); draw(46); const after = await read();
    let flips = 0, needles = 0;
    for (let k = 0; k < before.length; k += 4) {
      const was = before[k] !== before[0], now = after[k] !== after[0];
      if (was || now) needles++;
      if (was !== now) flips++;
    }
    move(40);
    for (const h of herd) h.each((m: any) => { m.visible = m.geometry.instanceCount > 0; });
    setCards(rows, 4);
    const endpoints: number[] = [];
    let previous: Uint8Array | undefined, peak = 0, total = 0;
    for (let i = 0; i < 27; i++) {
      draw(46 - i * 0.5);
      const frame = await read();
      if (i === 0 || i === 26) {
        // The gaps between crowns project to x ≈ 140, 240 and 340.
        const areas = [0, 0, 0, 0];
        for (let k = 0; k < frame.length; k += 4) {
          if (frame[k] === frame[0]) continue;
          const x = k / 4 % 480;
          areas[x < 140 ? 0 : x < 240 ? 1 : x < 340 ? 2 : 3]++;
        }
        endpoints.push(...areas);
      }
      if (previous) {
        const changed = changes(previous, frame);
        total += changed; peak = Math.max(peak, changed);
      }
      previous = frame;
    }
    // Resize just the two atlases, leaving the camera and alpha hash unchanged.
    const reduced: number[] = [];
    if (V.pictures.imp.image.width !== 2048 || V.pictures.impN.image.width !== 2048)
      throw new Error('Expected the original full-resolution atlases');
    for (const factor of [0.5, 0.25, 1]) {
      for (const map of [V.pictures.imp, V.pictures.impN]) {
        const file = await (await fetch('assets/' + map.userData.url)).blob();
        const im = await createImageBitmap(file, { resizeWidth: 2048 * factor,
          resizeHeight: 512 * treeCount * factor, resizeQuality: 'medium',
          premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        map.dispose(); map.image = im; map.needsUpdate = true;
        map.onUpdate = () => { map.image = { width: im.width, height: im.height }; im.close(); };
      }
      for (const h of herd) h.each((m: any) => { m.visible = false; });
      setCards(new Float32Array([0, 0, 0, 0.82, 1, 0, V.treeRows[6], kinds[4]]), 1);
      move(z * 0.999); draw(46);
      const frame = await read();
      let mismatch = 0;
      for (let k = 0; k < frame.length; k += 4)
        if ((frame[k] !== frame[0]) !== (before[k] !== before[0])) mismatch++;
      reduced.push(mismatch / needles);
    }
    move(40);
    for (const h of herd) h.each((m: any) => { m.visible = m.geometry.instanceCount > 0; });
    setCards(rows, 4);
    w.measure = async () => {
      const t = performance.now();
      for (let i = 0; i < 12; i++) draw(36 + i * 0.75);
      await read(); // wait for actual output, not just command submission
      return performance.now() - t;
    };
    return { backend: v.backend, peak, total, fraction: peak / total, coverage, pine, endpoints, needles, flips, turnSteps, turnTotal, turnFraction: turnPeak / turnTotal, churn, reduced };
  }, { kinds, pineHeight, treeCount: TREE_KINDS.length });
  assert.equal(result.backend, gpu ? 'WebGPU' : 'WebGL2');
  console.log(address, result);
  return { page, result, times: [] as number[] };
}

try {
  const current = await open(url);
  assert.ok(current.result.total > 1000, 'must see real tree transitions');
  assert.ok(current.result.fraction < 0.065, 'no abrupt step in the mesh fade');
  assert.ok(current.result.coverage > 100, 'the pine must be visible');
  assert.equal(current.result.pine, 0, 'a tree without a model must retain its card');
  for (const area of current.result.endpoints) assert.ok(area > 200, 'every tree must be visible at both ends');
  assert.ok(current.result.needles > 100, 'the mip transition must contain real foliage');
  assert.ok(current.result.flips < current.result.needles * 0.05, 'no abrupt coverage change at the mip boundary');
  assert.ok(current.result.turnTotal > 25500, 'must see real angle changes');
  assert.ok(current.result.reduced.every((q: number) => q < 0.05), 'maintain pine coverage at every texture scale');
  assert.equal(current.result.churn, 0, 'stationary side selection must be stable');
  if (compare >= 0) {
    if (!rounds) await current.page.close();
    const original = await open(args[compare + 1]);
    assert.ok(current.result.fraction < original.result.fraction, 'the peak share of pixels changing should fall');
    for (const [i, area] of original.result.endpoints.entries()) {
      assert.ok(Math.abs(current.result.endpoints[i] / area - 1) < 0.05, 'retain the original crown coverage');
    }
    assert.ok(current.result.turnFraction < original.result.turnFraction);
    assert.ok(current.result.reduced[1] < original.result.reduced[1]);
    if (rounds) {
      const order = [original, current];
      // Alternate the order, discarding the first pair of rounds for warm-up.
      for (let j = -2; j < rounds; j++) for (const entry of order.reverse()) {
        const ms = await entry.page.evaluate('window.measure()');
        if (j >= 0) entry.times.push(ms);
      }
      for (const { page, times } of [original, current]) {
        const sorted = times.slice().sort((a, b) => a - b), mid = rounds / 2;
        console.log(page.url(), '12 draws + readback, median ms', (sorted[mid - 1] + sorted[mid]) / 2, times.map(Math.round));
      }
    }
  }
  assert.ok(current.result.turnFraction < 0.12, 'smooth change of side');
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
