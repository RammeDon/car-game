import { VOICES, type SoundEvent, type SoundState } from './synth.ts';
import { streetProfile, type StreetProfile } from './street.ts';

const beds = ['valves', 'whine', 'spool', 'air', 'gravel', 'slide', 'mud', 'brush', 'road', 'skid', 'ice', 'snow'] as const;
export const driveFiles = [...Object.keys(VOICES), ...beds, 'release'].map(name => `drive/${name}.flac`);
/** Keep the full manifest for offline checks. The browser only needs these
 * motor beds when the corresponding crank model cannot run. */
export const fallbackMotors: ReadonlySet<string> = new Set(
  Object.keys(VOICES).filter(streetProfile).map(id => `drive/${id}.flac`)
);
export type DriveFrame = Partial<SoundState> & { volume: number; verge?: number };
type Layer = 'motor' | typeof beds[number];
type SetLayer = (layer: Layer, gain: number, rate: number, pan?: number) => void;

const unit = (v: number) => Math.min(1, Math.max(0, v));

/** Gains for mono recordings mastered at -16 dB RMS. RPM and speed already include slow motion. */
export function driveLevels(s: DriveFrame, inside: boolean, pace: number, set: SetLayer): void {
  const rpm = s.rpm ?? 1100, load = unit(s.load ?? 0), spin = unit(s.turbo ?? 0);
  const shaft = Math.abs(s.shaft ?? 0) * pace, speed = Math.abs(s.speed ?? 0);
  const run = unit(speed / 32), roll = Math.sqrt(run), rate = 0.62 * pace + speed / 76;
  const left = s.slipL ?? 0, right = s.slipR ?? 0, slide = unit((Math.max(left, right) - 1.4) / 7);
  const side = Math.max(-0.65, Math.min(0.65, (right - left) / 10));
  const tar = s.tar ?? 0, ice = s.ice ?? 0, snow = s.snow ?? 0, mud = s.wet ?? 0, verge = s.verge ?? 0;
  // Each material already carries its share of the four tyres in contact.
  const gravel = Math.max(0, (s.contact ?? 1) - tar - ice - snow - mud - verge);
  const pass = (s.passR ?? 0) - (s.passL ?? 0);

  // The recorded harmonics follow a common reference of 40 four-stroke cycles/s.
  // Leave the actual firing order, ignition cuts and resonances to the worklet.
  set('motor', (0.13 + 0.32 * load) * (1 - 0.87 * (s.cut ?? 0)) * unit(rpm / 1750), rpm / 4800);
  set('valves', (inside ? 0.094 : 0.067) * unit(rpm / 850) * unit((4200 - rpm) / 2300), rpm / 1400);
  set('whine', (inside ? 0.13 : 0.052) * unit(shaft / 135) * (0.4 + 0.6 * unit(Math.abs(s.torque ?? 0))), shaft / 105);
  set('spool', 0.069 * unit((spin - 0.22) / 0.78) * (0.45 + 0.55 * load), (0.67 + spin) * pace);
  set('air', run * run * (0.085 + 0.08 * (s.gale ?? 0) + 0.12 * Math.abs(pass)), rate, pass * 0.8);
  set('gravel', gravel * roll * (0.09 + 0.12 * (s.loose ?? 0) + 0.06 * (s.rough ?? 0)), rate);
  set('slide', gravel * slide * 0.19, rate + 0.23 * slide, side);
  set('mud', mud * (0.23 * roll + 0.12 * slide), rate, side);
  set('brush', verge * (0.17 * roll + 0.08 * slide), rate, side);
  set('road', tar * roll * 0.14, rate);
  // Keep the sampled layer low. The worklet supplies the changing tyre
  // resonances while the patch under a locked wheel makes more road noise.
  const rubL = (s.rubL ?? -1) < 0 ? unit((left - 1.4) / 7) : s.rubL!;
  const rubR = (s.rubR ?? -1) < 0 ? unit((right - 1.4) / 7) : s.rubR!;
  const spinRate = rubR > rubL ? s.spinR ?? 0 : s.spinL ?? 0;
  const pan = Math.max(-0.65, Math.min(0.65, rubR - rubL));
  const contact = Math.min(1, tar * 4, (s.contact ?? 1) * 4);
  set('skid', contact * Math.max(rubL, rubR) * (0.051 - 0.019 * spinRate), (0.88 + 0.22 * spinRate + 0.14 * run) * pace, pan);
  set('ice', ice * (0.066 * roll + 0.13 * slide), rate, side);
  set('snow', snow * (0.16 * roll + 0.10 * slide), rate, side);
}

interface Playing {
  source: AudioBufferSourceNode;
  gain: GainNode;
  pan: StereoPannerNode;
  level: number;
  rate: number;
  side: number;
  quietSince?: number;
}

/** One source per audible layer. Inactive layers fade out before their nodes are retired. */
export class DriveSound {
  private active = new Map<string, Playing>();
  private tone: BiquadFilterNode;
  private release: GainNode;
  private car = '';
  private profile?: StreetProfile;
  private converted = false;
  private motor = true;
  private volume = 0;
  private inside = false;

  constructor(private ctx: BaseAudioContext, private clips: Map<string, AudioBuffer>, bus: AudioNode,
              private requestMotor?: (file: string) => void) {
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 16000;
    this.tone.Q.value = 0;
    this.tone.connect(bus);
    this.release = ctx.createGain();
    this.release.gain.value = 0;
    this.release.connect(this.tone);
  }

  private stop(name: string, v: Playing): void {
    const t = this.ctx.currentTime;
    v.gain.gain.setTargetAtTime(0, t, 0.012);
    v.source.stop(t + 0.12);
    this.active.delete(name);
  }

  hush(): void {
    if (this.volume > 0) {
      this.volume = 0;
      this.release.gain.setTargetAtTime(0, this.ctx.currentTime, 0.008);
    }
    for (const [name, v] of this.active) this.stop(name, v);
  }

  private set: SetLayer = (layer, gain, rate, side = 0) => {
    if (layer === 'motor' && !this.motor) return;
    // The valve train already supplies the engine-specific seating impulses.
    if (layer === 'valves' && this.profile && !this.motor) gain *= 0.32 * this.profile.lift[0] / 0.1;
    if (layer === 'spool') gain *= this.converted ? 0.82 : this.profile?.spool ?? 1;
    const name = layer === 'motor' ? this.car : layer, t = this.ctx.currentTime;
    let v = this.active.get(name);
    const level = gain * this.volume;
    if (level < 0.0001) {
      if (!v) return;
      if (v.quietSince === undefined) {
        v.quietSince = t;
        v.level = 0;
        v.gain.gain.setTargetAtTime(0, t, 0.018);
      } else if (t - v.quietSince > 0.25) this.stop(name, v);
      return;
    }
    rate = Math.max(0.1, Math.min(3, rate));
    if (!v) {
      const file = `drive/${name}.flac`, buffer = this.clips.get(file);
      if (!buffer) {
        if (layer === 'motor' && this.profile) this.requestMotor?.(file);
        return;
      }
      const source = this.ctx.createBufferSource(), gain = this.ctx.createGain(), pan = this.ctx.createStereoPanner();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = rate;
      gain.gain.value = 0;
      pan.pan.value = side;
      source.connect(gain).connect(pan).connect(this.tone);
      source.start(t, t % buffer.duration);
      v = { source, gain, pan, rate, side, level: 0 };
      this.active.set(name, v);
    }
    v.quietSince = undefined;
    if (Math.abs(level - v.level) > 0.0001) v.gain.gain.setTargetAtTime(v.level = level, t, 0.014);
    if (Math.abs(rate - v.rate) > 0.0002) v.source.playbackRate.setTargetAtTime(v.rate = rate, t, 0.010);
    if (Math.abs(side - v.side) > 0.01) v.pan.pan.setTargetAtTime(v.side = side, t, 0.026);
  };

  frame(s: DriveFrame, events: SoundEvent[], car: string, inside: boolean, pace: number, worklet = false): void {
    if (s.volume <= 0) { this.hush(); return; }
    const t = this.ctx.currentTime;
    if (car !== this.car) this.profile = streetProfile(car);
    // Naturally aspirated factory profiles have no spool or release layer.
    // Only a live compressor can put positive pressure into the manifold.
    this.converted = !!this.profile && !this.profile.turbo && (s.boost ?? 0) > 0;
    const motor = !worklet || !this.profile;
    if (car !== this.car || motor !== this.motor) {
      const previous = this.active.get(this.car);
      if (previous) this.stop(this.car, previous);
      this.car = car;
      this.motor = motor;
    }
    if (this.inside !== inside) {
      this.inside = inside;
      this.tone.frequency.setTargetAtTime(inside ? 3200 : 16000, t, 0.032);
    }
    const volume = s.volume * (inside ? 0.84 : 1);
    if (this.volume !== volume) this.release.gain.setTargetAtTime(volume, t, 0.008);
    this.volume = volume;
    driveLevels(s, inside, pace, this.set);
    const release = this.converted ? 0.45 : this.profile?.release ?? 1;
    // A quick dump or recirculation is already over at the peak of the
    // shared release recording. Let the live valve alone handle these.
    if (release === 0 || (worklet && (this.profile?.turbo?.decay ?? 1) < 0.08)) return;
    for (const event of events) {
      const buffer = this.clips.get('drive/release.flac');
      if (!buffer) continue;
      const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
      source.buffer = buffer;
      source.playbackRate.value = (0.83 + event.amount * 0.25) * pace;
      gain.gain.value = event.amount * 0.29 * release;
      source.connect(gain).connect(this.release);
      source.start(t);
    }
  }
}
