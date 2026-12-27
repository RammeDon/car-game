/**
 * Isolate the temporal upscaler from random effects, shadows and stage loading.
 * node --import tsx tests/visual/resolve.ts path/to/reference/checkout
 * Uses that revision's upscaler with the installed engine and identical inputs.
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'vite';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const reference = readFileSync(resolve(process.argv[2], 'src/render/upscale.ts'), 'utf8');
const id = resolve('src/render/reference-upscaler.ts');
const builds = await build({
  configFile: false, publicDir: false, logLevel: 'error',
  plugins: [{
    name: 'reference-upscaler',
    resolveId: s => s === 'reference-upscaler' ? id : null,
    load: s => s === id ? reference : null,
  }],
  build: { write: false, minify: false, lib: { entry: 'tests/visual/resolveScene.ts', name: 'probe', formats: ['iife'] } },
});
const result = Array.isArray(builds) ? builds[0] : builds;
assert('output' in result && result.output[0].type === 'chunk');
for (const mode of ['WebGL2', 'WebGPU', 'WebGPU compatibility']) {
  const webgl = mode === 'WebGL2';
  const b = await chromium.launch({ args: webgl ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] });
  try {
    const p = await b.newPage(), errors: string[] = [];
    p.on('pageerror', (e: Error) => errors.push(e.message));
    p.on('console', (m: { type(): string; text(): string }) => {
      if (m.type() === 'error' || /validation error|invalid shader/i.test(m.text())) errors.push(m.text());
    });
    // WebGPU requires a secure context. No server or network request is needed.
    await p.route('http://localhost/**', (route: { fulfill(o: object): void }) => route.fulfill({ contentType: 'text/html', body: '<html></html>' }));
    await p.goto('http://localhost/');
    await p.addScriptTag({ content: result.output[0].code });
    const frames = await p.evaluate((mode: string) => (window as any).probe.compare(mode), mode);
    assert.deepEqual(errors, []);
    assert.equal(frames, 16);
    console.log(mode, frames, 'identical frames');
  } finally { await b.close(); }
}
