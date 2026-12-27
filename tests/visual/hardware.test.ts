import { expect, it, vi } from 'vitest';
import { Bench } from '../../src/game/bench.ts';
import { type Capture, checkDistance, config, high, order, summarize, trackBuild, validate } from './hardware.ts';

const cfg = config([]), sample = { middle: 2, of: 900 };
const shot: Capture = {
  entry: '/assets/index-xyz.js', compatibility: false,
  adapter: 'intel gen-12lp', fallback: false, elapsed: 90.01, picture: high, night: false, camera: 'chase', metres: 1750,
  hidden: false, dynamic: false, eased: 0, choice: { night: false, stage: 'forest', car: 'car17', dir: 'forward' },
  report: {
    backend: 'WebGPU', stage: 'forest', canvas: '1920x1080', frames: 900, resolutionScaleLowest: 1, resolutionScaleAverage: 1,
    medianMs: 16, p95Ms: 20, p99Ms: 24, onePercentLowFps: 35, memoryMB: 725, processorMs: sample, trianglesMillion: sample,
    graphicsCardMs: { middle: 11, of: 600 },
  },
};

it('rejects duplicate or changing production builds', () => {
  const entries = {};
  trackBuild(entries, 'baseline', shot.entry);
  expect(() => trackBuild(entries, 'candidate', shot.entry)).toThrow();
  trackBuild(entries, 'candidate', '/assets/index-new.js');
  expect(() => trackBuild(entries, 'candidate', '/assets/index-other.js')).toThrow();
  expect(() => trackBuild({}, 'baseline', '/src/main.ts')).toThrow();
});

it('reads the retained WebGPU device when Three no longer has the adapter', () => {
  vi.stubGlobal('window', {});
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  vi.stubGlobal('screen', { width: 1920, height: 1080 });
  vi.stubGlobal('devicePixelRatio', 1);
  try {
    const renderer = {
      backend: { device: { adapterInfo: { vendor: 'intel', architecture: 'gen-12lp' } } },
      info: { memory: {} }, domElement: { width: 1920, height: 1080 },
    };
    const game = { on: 'forest', hud: { message() {} }, view: { renderer, clock: {}, backend: 'WebGPU' } };
    const bench = new Bench(game as unknown as ConstructorParameters<typeof Bench>[0]);
    expect(bench.report().adapter).toBe('intel gen-12lp');
  } finally { vi.unstubAllGlobals(); }
});

it('requests fixed High with the selected backend, stage and lighting, alternating pair order', () => {
  const params = new URLSearchParams(config(['WebGL2', 'givre', 'night']).query);
  expect(Object.fromEntries(params)).toMatchObject({ look: 'high', scale: '1', fixed: '', short: '', webgl: '', stage: 'givre', night: '1' });
  expect(cfg.query).not.toContain('webgl');
  expect([order(0), order(1)]).toEqual([['baseline', 'candidate'], ['candidate', 'baseline']]);
  expect(() => config(['WebGPU', 'absent'])).toThrow();
  expect(() => validate(shot, cfg)).not.toThrow();
});

it('rejects fallback drivers, adapter changes, wrong settings and incomplete reports', () => {
  expect(() => validate({ ...shot, metres: 0 }, cfg)).toThrow();
  expect(() => checkDistance(1000, 950)).not.toThrow();
  expect(() => checkDistance(1000, 1060)).toThrow();
  for (const adapter of ['', 'unknown', 'Google SwiftShader', 'Mesa llvmpipe', 'WARP', 'Apple Software Renderer', 'AMD lavapipe']) {
    expect(() => validate({ ...shot, adapter }, cfg)).toThrow();
  }
  expect(() => validate(shot, cfg, { adapter: 'intel gen-11', compatibility: false })).toThrow();
  expect(() => validate(shot, cfg, { adapter: shot.adapter, compatibility: true })).toThrow();
  for (const bad of [{ fallback: true }, { hidden: true }, { dynamic: true }, { elapsed: 7 }, { night: true }, { picture: { ...high, forest: 0.6 } }]) {
    expect(() => validate({ ...shot, ...bad }, cfg)).toThrow();
  }
  for (const bad of [{ backend: 'WebGL2' }, { frames: 12 }, { canvas: '960x540' }, { resolutionScaleLowest: 0.9 }, { stage: 'givre' }, { medianMs: NaN }]) {
    expect(() => validate({ ...shot, report: { ...shot.report, ...bad } }, cfg)).toThrow();
  }
});

it('takes the median of paired changes and leaves unmeasured GPU time empty', () => {
  const a = shot.report, b = { ...a, medianMs: 12, onePercentLowFps: 42, graphicsCardMs: 'not available' as const };
  expect(() => validate({ ...shot, report: b }, cfg)).not.toThrow();
  const result = summarize([{ baseline: a, candidate: b }, { baseline: { ...a, medianMs: 10 }, candidate: b }]);
  expect(result.medianMs).toEqual({ pairs: 2, baseline: 13, candidate: 12, pairedDelta: -1, pairedPercent: -2.5 });
  expect(result.onePercentLowFps?.pairedPercent).toBe(20);
  expect(result.gpuMs).toBeNull();
});
