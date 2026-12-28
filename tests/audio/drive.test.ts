import { existsSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { driveFiles, driveLevels, fallbackMotors, type DriveFrame } from '../../src/audio/drive.ts';
import { fetchClips, Mixer } from '../../src/audio/sound.ts';
import { streetProfile } from '../../src/audio/street.ts';
import { ALL_CARS } from '../../src/game/cars.ts';
import { bank, canRead, clip, DIR } from './mixdown.ts';

function mix(frame: Partial<DriveFrame>, inside = false, pace = 1) {
  const values: Record<string, { gain: number; rate: number; pan: number }> = {};
  driveLevels({ volume: 1, speed: 28, ...frame }, inside, pace, (key, gain, rate, pan = 0) => {
    values[key] = { gain, rate, pan };
  });
  return values;
}

it('ships unique engine recordings for the whole fleet and every layer used in a frame', () => {
  const motors = ALL_CARS.map(c => `drive/${c.id}.flac`);
  const layers = Object.keys(mix({})).filter(k => k !== 'motor').map(k => `drive/${k}.flac`);
  expect([...driveFiles].sort()).toEqual([...motors, ...layers, 'drive/release.flac'].sort());
  for (const f of driveFiles) expect(existsSync(DIR + f), f).toBe(true);
  expect(new Set(motors.map(f => readFileSync(DIR + f).toString('base64'))).size).toBe(motors.length);
});

it('matches crank speed, ignition cut, boost, gearbox speed and camera', () => {
  expect(mix({ rpm: 4800 }).motor.rate).toBe(1);
  expect(mix({ rpm: 2400 }).motor.rate).toBe(0.5);
  expect(mix({ load: 1, cut: 1 }).motor.gain).toBeLessThan(mix({ load: 0 }).motor.gain);
  expect(mix({ turbo: 0 }).spool.gain).toBe(0);
  expect(mix({ turbo: 1 }).spool.gain).toBeGreaterThan(0);
  expect(mix({ shaft: 160 }, true).whine.gain).toBeGreaterThan(mix({ shaft: 160 }).whine.gain);
  expect(mix({ shaft: -160 }, true, 0.5).whine.rate).toBe(mix({ shaft: 80 }).whine.rate);
  expect(mix({ passL: 0.8 }).air.pan).toBeLessThan(0);
  expect(mix({ passR: 0.8 }).air.pan).toBeGreaterThan(0);
});

it('switches with wheel contact and puts slip on the correct side', () => {
  const tyres = ['gravel', 'slide', 'mud', 'brush', 'road', 'skid', 'ice', 'snow'];
  for (const key of tyres) {
    expect(mix({ contact: 0, slipL: 9 })[key].gain, key).toBe(0);
    expect(mix({ speed: 0 })[key].gain, key).toBe(0);
  }
  for (const [material, layer] of Object.entries({ wet: 'mud', verge: 'brush', tar: 'road', ice: 'ice', snow: 'snow' })) {
    const m = mix({ [material]: 1 });
    expect(m[layer].gain).toBeGreaterThan(0);
    expect(m.gravel.gain).toBe(0);
    expect(m.skid.gain).toBe(0);
  }
  const split = mix({ tar: 0.25, snow: 0.5, contact: 0.75, slipR: 9 });
  expect(split.road.gain).toBeCloseTo(mix({ tar: 1 }).road.gain / 4);
  expect(split.skid.pan).toBeGreaterThan(0);
  expect(split.gravel.gain).toBe(0);
  expect(mix({ slipL: 9 }).slide.pan).toBeLessThan(0);
});

it.skipIf(!canRead)('decodes clean loops and five separated menu cues', () => {
  for (const f of [...driveFiles, 'drive/menu.flac']) {
    const [x] = clip(f);
    let sum = 0, delta = 0, peak = 0;
    for (let i = 0; i < x.length; i++) {
      sum += x[i] ** 2;
      if (i) delta += (x[i] - x[i - 1]) ** 2;
      peak = Math.max(peak, Math.abs(x[i]));
    }
    expect(peak, f).toBeLessThan(0.99);
    expect(Math.sqrt(sum / x.length), f).toBeGreaterThan(0.03);
    if (f.endsWith('menu.flac')) {
      const slot = x.length / 5;
      for (let i = 0; i < 5; i++) {
        const part = x.slice(slot * i, slot * (i + 1));
        expect(Math.max(...part.slice(0, 960).map(Math.abs))).toBeGreaterThan(0.1);
        expect(Math.max(...part.slice(-240).map(Math.abs))).toBeLessThan(0.001);
      }
    } else {
      expect(Math.abs(x[0] - x[x.length - 1]), f).toBeLessThan(6 * Math.sqrt(delta / x.length));
    }
  }
}, 30_000);

// Minimal Web Audio graph. The decoder reads a file name so we can follow
// each selected layer through fetch, decode, play and retirement.
function graph(blocked = false) {
  const param = () => ({ value: 0, setTargetAtTime(v: number) { this.value = v; } });
  const node = () => ({
    Q: param(), gain: param(), frequency: param(), pan: param(),
    connect<T>(other: T) { return other; }, disconnect: vi.fn(),
  });
  const processors = new Map<string, Processor>();
  class Processor {
    port = { postMessage: vi.fn() };
    onprocessorerror!: () => void;
    connect = vi.fn();
    disconnect = vi.fn();
    constructor(_: unknown, name: string) { processors.set(name, this); }
  }
  vi.stubGlobal('AudioWorkletNode', Processor);
  const request = vi.fn(async (url: string) => {
    const file = url.split('assets/sound/')[1];
    return file === 'bank.json' ? Response.json(bank) : new Response(file);
  });
  vi.stubGlobal('fetch', request);
  class Source {
    buffer!: { file: string };
    output!: ReturnType<typeof node>;
    playbackRate = param();
    connect(n: ReturnType<typeof node>) { this.output = n; return n; }
    start() { started.push(this); }
    stop = vi.fn();
  }
  const started: Source[] = [];
  const ctx = {
    currentTime: 0, sampleRate: 48000, destination: node(),
    audioWorklet: { async addModule() { if (blocked) throw Error('Worklet unavailable'); } },
    createGain: node, createBiquadFilter: node, createWaveShaper: node, createConvolver: node, createStereoPanner: node,
    createBuffer: (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
    createBufferSource: () => new Source(),
    decodeAudioData: vi.fn(async (bytes: ArrayBuffer) => ({ duration: 2, file: new TextDecoder().decode(bytes) })),
  };
  if (blocked) vi.spyOn(console, 'warn').mockImplementation(() => {});
  const mixer = new Mixer(ctx as unknown as BaseAudioContext);
  const frame = (car: string, rpm = 4800, volume = 1) => mixer.frame({ rpm, volume, load: 1 }, [], [], false, car);
  return { mixer, ctx, request, started, processors, frame };
}

describe('browser motor routing', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('transfers six phase-aligned valve tables once per selected build', async () => {
    const { mixer, processors, frame } = graph();
    await mixer.load(null);
    const post = processors.get('car-synth')!.port.postMessage;
    frame('car76');
    frame('car76');
    frame('car81');
    frame('car86');
    frame('car17');
    expect(post).toHaveBeenCalledTimes(5);
    for (const i of [0, 2]) {
      const [message, transfer] = post.mock.calls[i];
      expect(message.waves).toBeInstanceOf(Float32Array);
      expect(message.waves.length).toBe(6 * 512);
      expect(transfer[0]).toBe(message.waves.buffer);
    }
    for (const i of [1, 3, 4]) expect(post.mock.calls[i][0].waves).toBeUndefined();
  });

  it('does not layer the long shared dump over a short live vent', async () => {
    const { mixer, started } = graph();
    await mixer.load(await fetchClips());
    for (const id of ['car74', 'car83']) {
      mixer.frame({ rpm: 5300, volume: 1, turbo: 1, load: 0 }, [{ type: 'blowoff', amount: 1 }], [], false, id);
    }
    expect(started.some(s => s.buffer.file === 'drive/release.flac')).toBe(false);
  });

  it('adds compressor layers to an atmospheric motor only while the conversion supplies boost', async () => {
    const { mixer, started } = graph();
    await mixer.load(await fetchClips());
    const frame = (boost: number) => mixer.frame({ rpm: 4800, volume: 1, turbo: 0.9, boost, load: 1 },
      [{ type: 'blowoff', amount: 0.6 }], [], false, 'car70');
    frame(0);
    expect(started).toHaveLength(0);
    frame(0.5);
    expect(started.map(s => s.buffer.file)).toEqual(['drive/spool.flac', 'drive/release.flac']);
    frame(0);
    expect(started).toHaveLength(2);
  });

  it('reserves the fifteen crank motors and retains shared beds and every other car', async () => {
    const { request, mixer, started, frame } = graph();
    const files = await fetchClips();
    const reserved = Array.from({ length: 15 }, (_, i) => `drive/car${70 + i}.flac`);
    expect([...fallbackMotors].sort()).toEqual(reserved);
    expect(request.mock.calls.some(([url]) => reserved.some(file => url.endsWith(file)))).toBe(false);
    for (const f of driveFiles) expect(files.data.has(f), f).toBe(!reserved.includes(f));
    await mixer.load(files);
    request.mockClear();
    const boost = (car: string) => mixer.frame({ rpm: 4800, volume: 1, turbo: 1, load: 1 }, [{ type: 'blowoff', amount: 1 }], [], false, car);
    boost('car70');
    expect(started).toHaveLength(0);
    boost('car71');
    expect(started.map(s => s.buffer.file)).toEqual(['drive/spool.flac', 'drive/release.flac']);
    expect(started[0].output.gain.value).toBeCloseTo(0.069 * streetProfile('car71')!.spool, 5);
    expect(started[1].output.gain.value).toBeCloseTo(0.29 * streetProfile('car71')!.release, 5);
    boost('car17');
    expect(started[0].output.gain.value).toBeCloseTo(0.069, 5);
    expect(started.findLast(s => s.buffer.file === 'drive/release.flac')!.output.gain.value).toBeCloseTo(0.29, 5);
    for (const id of ['car86', 'car87', 'car88', 'car72']) frame(id);
    const motors = started.filter(s => s.buffer.file.startsWith('drive/car'));
    expect(motors.map(s => s.buffer.file)).toEqual(['drive/car17.flac', 'drive/car86.flac', 'drive/car87.flac', 'drive/car88.flac']);
    for (const motor of motors) expect(motor.stop).toHaveBeenCalledOnce();
    expect(request).not.toHaveBeenCalled();
  });

  it('loads one audible fallback per selection and never starts a late buffer while paused', async () => {
    const { mixer, frame, ctx, started, request } = graph(true);
    await mixer.load(null);
    frame('car70', 4800, 0);
    frame('car70', 0);
    expect(request).not.toHaveBeenCalled();
    let finish!: (value: Response) => void;
    request.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    frame('car72');
    frame('car72');
    frame('car74');
    expect(request.mock.calls.map(([url]) => url.split('/').pop())).toEqual(['car72.flac', 'car74.flac']);
    await vi.waitFor(() => expect(ctx.decodeAudioData).toHaveBeenCalledTimes(1));
    frame('car74');
    expect(started[0].buffer.file).toBe('drive/car74.flac');
    mixer.hush();
    expect(started[0].stop).toHaveBeenCalledOnce();
    finish(new Response('drive/car72.flac'));
    await vi.waitFor(() => expect(ctx.decodeAudioData).toHaveBeenCalledTimes(2));
    expect(started).toHaveLength(1);
    frame('car72', 2400);
    expect(started[1].buffer.file).toBe('drive/car72.flac');
    expect(started[1].playbackRate.value).toBe(0.5);
    frame('car74');
    expect(started[1].stop).toHaveBeenCalledOnce();
    expect(started[2].buffer.file).toBe('drive/car74.flac');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('uses supplied fallback data only if the engine processor itself fails', async () => {
    const { mixer, frame, ctx, started, processors, request } = graph();
    const file = 'drive/car71.flac';
    await mixer.load({ bank, data: new Map([[file, new TextEncoder().encode(file).buffer]]) });
    processors.get('master')!.onprocessorerror();
    frame('car71');
    expect(ctx.decodeAudioData).not.toHaveBeenCalled();
    processors.get('car-synth')!.onprocessorerror();
    frame('car71');
    await vi.waitFor(() => expect(ctx.decodeAudioData).toHaveBeenCalledOnce());
    frame('car71');
    expect(started.map(s => s.buffer.file)).toEqual([file]);
    expect(request).not.toHaveBeenCalled();
  });

  it.each(['fetch', 'decode'])('backs off after a failed %s and recovers on an audible frame', async failure => {
    const { mixer, frame, ctx, started, request } = graph(true);
    const file = 'drive/car72.flac';
    if (failure === 'decode') {
      await mixer.load({ bank, data: new Map([[file, new ArrayBuffer(0)]]) });
      ctx.decodeAudioData.mockRejectedValueOnce(Error('corrupt clip'));
    } else {
      await mixer.load(null);
      request.mockResolvedValueOnce(new Response(null, { status: 503 }));
    }
    frame('car72');
    await vi.waitFor(() => expect(console.warn).toHaveBeenCalledWith('Cannot load engine sound', file, expect.any(Error)));
    request.mockClear();
    ctx.decodeAudioData.mockClear();
    ctx.currentTime = 4;
    frame('car72');
    expect(request).not.toHaveBeenCalled();
    ctx.currentTime = 6;
    frame('car72');
    await vi.waitFor(() => expect(ctx.decodeAudioData).toHaveBeenCalledOnce());
    frame('car72');
    expect(started[0].buffer.file).toBe(file);
    expect(request).toHaveBeenCalledOnce();
  });
});
