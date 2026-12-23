import { DT, Sim } from '../physics/sim.ts';
import { loadWorld } from '../render/assets.ts';
import { DEFAULTS, makePose, type Options, savePose, View } from '../render/view.ts';
import type { CameraMode } from '../render/cameras.ts';
import { U } from '../render/shared.ts';
import { Passing } from '../audio/passing.ts';
import { fetchClips, Mixer, Sound } from '../audio/sound.ts';
import * as THREE from 'three/webgpu';
import { AutoDriver } from './autodriver.ts';
import { aidsFrom } from './aids.ts';
import { Bench } from './bench.ts';
import { Control } from './control.ts';
import { clock, Hud } from './hud.ts';
import { Input } from './input.ts';
import { Look } from './look.ts';
import { Menu } from './menu.ts';
import { stageOf } from './stages.ts';
import { SECTORS, Sectors, signed } from './sectors.ts';
import { LIMIT, Limits, Return, type Verdict } from './limits.ts';
import { LEVELS } from './speedfeel.ts';
import type { RoadPoint } from './stage.ts';
import { Stage } from './stage.ts';

const params = new URLSearchParams(location.search), canvas = document.querySelector<HTMLCanvasElement>('#view')!;
type State = 'loading' | 'ready' | 'countdown' | 'driving' | 'finished' | 'paused' | 'demo';

class Game {
  sound = new Sound(); /** For the picture and sound tests. */ readonly debug = { U, THREE, Mixer, fetchClips }; private bench: Bench | null = null;
  state: State = 'loading'; stage!: Stage; sim!: Sim; view!: View; control = new Control(); hud: Hud; menu: Menu; input: Input; look = new Look(); sectors!: Sectors; private gains: { time: number; gain: number | null }[] = []; private lockLost = -1e9; auto!: AutoDriver; time = 0; count = 0; private acc = 0; private last = 0; private prev = makePose(); private rp: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 }; s = 0; private before: State = 'driving'; private fpsOn = params.has('fps'); private frames: number[] = []; penalty = 0; limits!: Limits; private back = new Return(); private warned = false; private shifts = 0; private jolt = 0; manualLoop = params.has('test'); opt: Options;
  constructor() {
    this.hud = new Hud(); this.menu = new Menu({ drive: () => this.start(), restart: () => this.restart(), setting: (k, v) => this.setting(k, v) }); this.input = new Input(a => this.action(a)); this.input.onPad = k => this.menu.found(k); const q = this.menu.settings.quality ?? 'high';
    // While driving the mouse belongs to the camera. Escape gives it back, which pauses the game as well
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && (this.state === 'driving' || this.state === 'countdown')) { this.action('pause'); this.lockLost = performance.now(); } });
    canvas.addEventListener('click', () => { if (!this.menu.open && !document.pointerLockElement) this.capture(); }); // browsers refuse it for a moment after Escape
    this.opt = { ...DEFAULTS, webgl: params.has('webgl') }; if (q === 'medium') Object.assign(this.opt, { scale: 0.67, quality: 0.8, blur: 8, shadow: { car: 1024, near: 2048, far: 4096 } }); if (q === 'low') Object.assign(this.opt, { scale: 0.55, quality: 0.6, blur: 0, ground: 1024, shadow: { car: 512, near: 1536, far: 4096 } });
    for (const k of ['scale', 'blur', 'ground', 'quality'] as const) if (params.has(k)) this.opt[k] = Number(params.get(k)); if (params.has('notaa')) this.opt.taa = false; if (params.has('shadow')) { const s = Number(params.get('shadow')); this.opt.shadow = { car: s / 4, near: s / 2, far: s }; }
  }
  setting(k: string, v: string): void { if (k === 'help' || k.startsWith('aid')) this.control.aids = aidsFrom(this.menu.settings); if (k === 'volume') this.sound.volume = Number(v); if (k === 'feel') this.feel(v); if (k === 'gearbox' && this.sim) this.sim.car.autoShift = v !== 'manual'; if (k === 'quality') this.menu.progress(1, 'Reload the page to use the new quality level.'); if (k === 'stage') { this.menu.progress(1, `Loading ${stageOf(v).name}`); const u = new URL(location.href); u.searchParams.delete('stage'); setTimeout(() => location.replace(u), 60); } }
  /** Speed effects: off, normal or strong. */
  feel(v: string): void { const l = LEVELS[v] ?? 1; if (this.view?.cameras) this.view.cameras.level = l; this.sound.feed.level = l; }

  async load(): Promise<void> {
    const part: Record<string, number> = {}, w: Record<string, number> = { stage: 0.45, ground: 0.2, graphics: 0.1, forest: 0.1, car: 0.1, physics: 0.05 }, names: Record<string, string> = { stage: 'Building the forest', ground: 'Laying the gravel', graphics: 'Starting the graphics', forest: 'Planting trees', car: 'Rolling out the car', physics: 'Setting up the suspension' };
    const prog = (k: string, v: number) => { part[k] = v; this.menu.progress(Object.entries(w).reduce((a, [n, x]) => a + x * (part[n] ?? 0), 0), names[k]); };
    const world = await loadWorld(prog, stageOf(params.get('stage') ?? this.menu.settings.stage).file); this.stage = new Stage(world.stage); this.limits = new Limits(this.stage); { let store: Storage | null = null; try { store = localStorage; } catch { /* blocked */ } const D = this.stage.data; this.sectors = new Sectors(D.startS, D.finishS, `${D.seed}-${D.length}`, store); }
    this.sim = await Sim.create(this.stage, { obstacles: world.scatter.obstacles }); prog('physics', 1); this.sim.car.autoShift = this.menu.settings.gearbox !== 'manual'; this.control.aids = aidsFrom(this.menu.settings);
    this.view = new View(canvas, this.opt); await this.view.load(world, this.stage, this.sim, prog); this.auto = new AutoDriver(this.stage, this.sim.car, 0.86); this.feel(params.get('feel') ?? this.menu.settings.feel ?? 'strong'); this.sound.feed.passing = new Passing([...world.scatter.obstacles.filter(o => o.h > 2 || o.id).map(o => ({ x: o.x, z: o.z, size: o.id ? 0.18 + o.h * 0.07 : Math.min(1, 0.35 + o.r * 4) })), ...this.view.posts.map(o => ({ ...o, size: 0.5 }))]); this.place(this.stage.data.startS, 0); this.resize(); addEventListener('resize', () => this.resize());
  }
  resize(): void { const w = params.has('w') ? Number(params.get('w')) : innerWidth, h = params.has('h') ? Number(params.get('h')) : innerHeight; this.view.resize(w, h, params.has('w') ? 1 : Math.min(devicePixelRatio, 1920 / w)); }
  place(s: number, speed: number, d = 0): void { const p = this.stage.place(s, d); this.sim.car.reset(p.x, p.z, p.yaw, speed, speed > 25 ? 4 : speed > 15 ? 3 : speed > 6 ? 2 : 1); savePose(this.sim, this.prev); this.s = s; this.limits.reset(s); this.view?.cameras.reset(); this.view?.cut(); this.control.steer = this.control.intent = this.control.throttle = this.control.brake = 0; this.look.reset(); }

  /** Drive, continue, or drive again, whatever the button says. */
  start(): void { this.wake(); if (this.state === 'paused') { this.drive(this.before); return; } if (this.state === 'ready' || this.state === 'finished') this.restart(); }
  /** Back to the start line with a fresh clock. */
  restart(): void {
    this.wake(); this.place(this.stage.data.startS, 0); this.view.effects.clear(); this.view.flames.clear(); this.view.felled.clear(); this.sim.regrow(); this.time = 0; this.penalty = 0; this.back.cancel(); this.hud.fade(0); this.hud.warn(''); this.hud.message(''); this.warned = false; this.sectors.start(); this.gains = []; this.count = 3.999; U.dirt.value = 0.12; this.drive('countdown');
  }
  private wake(): void { void this.sound.start(); this.sound.volume = Number(this.menu.settings.volume ?? 0.8); }
  private drive(s: State): void { this.state = s; this.menu.close(); this.hud.show(true); this.input.release(); this.input.menu = false; this.capture(); }
  private capture(): void { if (!params.has('test')) try { void (canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => undefined); } catch { /* the mouse stays free, everything else works */ } }
  private openMenu(text: string, button: string, again: boolean, rows: Parameters<Menu['display']>[3] = []): void { this.input.menu = true; this.input.release(); this.look.reset(); if (document.pointerLockElement) document.exitPointerLock(); this.hud.show(false); this.menu.display(text, button, again, rows); }
  private table(total: number | null, before: number | null): Parameters<Menu['display']>[3] {
    const r = this.sectors.rival, rows = this.gains.map((g, i) => ({ name: `Sector ${i + 1}`, time: clock(g.time), best: r ? clock(r[i]) : '', diff: g.gain })); if (total !== null) rows.push({ name: 'Stage', time: clock(total), best: before ? clock(before) : '', diff: before ? total - before : null }); return rows;
  }
  action(a: string): void {
    const car = this.sim?.car; if (!car) return;
    if (a.startsWith('menu')) { if (a === 'menu-back') { if (this.state === 'paused') this.start(); } else this.menu.nav(a); return; }
    if (a === 'camera') { this.view.cameras.next(); this.look.reset(); } else if (a === 'reset') this.comeBack('Back to the road'); else if (a === 'up') car.shift(1); else if (a === 'down') car.shift(-1); else if (a === 'gearbox') car.autoShift = !car.autoShift; else if (a === 'fps') { this.fpsOn = !this.fpsOn; if (!this.fpsOn) this.hud.fps(''); } else if (a === 'lamps') U.lamps.value = U.lamps.value ? 0 : 1; else if (a === 'assist') { const l = ['full', 'slides', 'off'], n = l[(l.indexOf(this.menu.settings.help) + 1) % 3]; this.menu.pick('help', n); }
    else if (a === 'pause') { if (this.state === 'driving' || this.state === 'countdown') { this.before = this.state; this.state = 'paused'; this.openMenu('Paused.', 'Continue', true, this.table(null, null)); } else if (this.state === 'paused' && performance.now() - this.lockLost > 400) this.start(); }
  }

  /** Every return to the road costs the same, whoever asked for it. */
  comeBack(why: string): void { if (this.state !== 'driving' || this.back.active) return; this.penalty += LIMIT.penalty; this.back.begin(); this.hud.flash(`+${LIMIT.penalty} s`, why, 2.2); }
  private watch(): void {
    const dark = this.back.active; this.hud.fade(this.back.update(DT, () => this.place(Math.max(this.stage.data.startS, this.limits.s - 4), 0))); if (dark) { if (this.warned) this.hud.warn(''); this.warned = false; return; }
    const v = this.limits.update(this.sim.car, DT), why: Partial<Record<Verdict, string>> = { left: 'You left the stage', shortcut: 'Shortcuts are not allowed', roof: 'Back on your wheels' }; if (why[v]) this.comeBack(why[v]!);
    if ((v === 'warn') !== this.warned) { this.warned = v === 'warn'; this.hud.warn(this.warned ? 'Back to the road' : ''); }
  }

  step(): void {
    const car = this.sim.car, st = this.state; savePose(this.sim, this.prev);
    if (st === 'demo') this.auto.update(DT); else if (st === 'finished') this.rollOut(car); else { this.control.update(car, this.input.raw, DT); if (st === 'countdown') { car.input.handbrake = 1; car.input.brake = 0; } if (st === 'ready' || st === 'loading') { car.input.throttle = 0; car.input.handbrake = 1; } }
    this.sim.step(); for (const a of car.engine.events.bangs) { this.view.cameras.knock(a * 0.4); this.view.flames.bang(a); } if (car.shiftCount !== this.shifts) { this.shifts = car.shiftCount; this.view.cameras.knock(0.6); } this.sound.step(this.sim); if (this.sim.snaps.length) { for (const q of this.sim.snaps) { this.view.snap(q); this.jolt = Math.max(this.jolt, 0.25 + q.loss * 0.2); } this.sim.snaps.length = 0; } this.view.effects.emit(car); if (st === 'driving') { this.watch(); this.s = this.limits.here; } else if (this.stage.project(car.px, car.pz, this.rp)) this.s = this.rp.s;
    // Dirt builds up with distance, faster through mud
    const mud = this.stage.at(this.stage.mud, this.s); U.dirt.value = Math.min(1, U.dirt.value + car.speed * DT * (0.00020 + mud * 0.0011)); U.wet.value += ((mud > 0.3 ? 1 : 0) - U.wet.value) * DT * (mud > 0.3 ? 0.8 : 0.03);
    if (st === 'countdown') { this.count -= DT; if (this.count <= 0) { this.state = 'driving'; this.hud.flash('Go', '', 0.9); } else this.hud.message(String(Math.ceil(this.count)), 'Hold the throttle, release on Go'); }
    if (st === 'driving') { this.time += DT; const c = this.sectors.update(this.s, this.time + this.penalty); if (c) { this.gains.push({ time: c.time, gain: c.gain }); if (c.index < SECTORS - 1) this.hud.crossing(c); } if (this.s >= this.stage.data.finishS) this.finish(); }
  }
  /** After the finish nobody holds the wheel: keep to the road, stop, and stand still with the engine idling, whatever keys are down. */
  private rollOut(car: Sim['car']): void { const i = car.input, rolling = car.speed > 1.2; this.auto.update(DT); i.throttle = 0; i.brake = rolling ? 0.85 : 0; i.handbrake = rolling ? 0 : 1; if (!rolling) i.steer = 0; }
  finish(): void {
    const t = this.time + this.penalty, { record, before } = this.sectors.finish(t), pen = this.penalty ? `Includes ${this.penalty} s penalty for ${this.penalty / LIMIT.penalty} ${this.penalty > LIMIT.penalty ? 'returns' : 'return'} to the road. ` : '', how = record ? (before ? `New best time, ${signed(t - before)}` : 'First time set') : `${signed(t - before!)} to your best, ${clock(before!)}`;
    this.state = 'finished'; this.input.release(); this.hud.warn(''); this.hud.message(clock(t), pen + how); const rows = this.table(t, before); setTimeout(() => { if (this.state === 'finished') { this.hud.message(''); this.openMenu(`Stage time ${clock(t)}. ${pen}${how}.`, 'Drive again', false, rows); } }, 4200);
  }

  tick(dt: number): void {
    this.input.poll(dt); const inside = this.view.cameras.mode === 'cockpit' || this.view.cameras.mode === 'bonnet'; this.look.update(dt, this.input.look, this.sim.car.speed, inside); this.view.cameras.lookYaw = this.look.yaw; this.view.cameras.lookPitch = this.look.pitch;
    if (this.state !== 'paused') { this.acc += dt; let n = 0; while (this.acc >= DT && n++ < 10) { this.step(); this.acc -= DT; } if (n >= 10) this.acc = 0; }
    const car = this.sim.car; this.view.frame(this.sim, this.prev, this.acc / DT, dt, { distance: Math.max(0, this.s - this.stage.data.startS), time: this.time, s: this.s });
    this.sound.frame(this.sim, this.view.cameras.mode === 'cockpit', this.state === 'paused'); const L = this.stage.data; this.hud.update({ time: this.time + this.penalty, kmh: Math.abs(car.speedForward) * 3.6, gear: car.targetGear, rpm: car.engine.rpm, boost: car.engine.boost, progress: Math.max(0, Math.min(1, (this.s - L.startS) / (L.finishS - L.startS))), s: this.s, notes: L.notes, assist: `${car.autoShift ? 'Automatic' : 'Manual'} gearbox. Driving help: ${this.menu.settings.help ?? 'full'}${this.sound.ctx && this.sound.ctx.state === 'suspended' ? '. Click or press a key once for sound' : ''}`, best: this.sectors.saved.best?.total ?? 0, penalty: this.penalty });
    this.hud.sectors(this.gains, this.sectors.rival, SECTORS);
    let sl = 0; for (const w of car.wheels) sl = Math.max(sl, w.force.slip); if (this.state === 'driving') this.input.rumble(this.jolt + (this.sim.lastImpact?.speed ?? 0) * 0.3 + Math.max(0, car.accelVert / 9.81 - 1.7) * 0.4, Math.min(0.5, sl * 0.10) * Math.min(1, car.speed / 8)); this.jolt *= Math.exp(-dt * 14);
  }
  loop = (now: number): void => {
    const raw = (now - this.last) / 1000; this.last = now; const dt = Math.min(0.1, Math.max(0.0005, raw)); this.tick(dt); this.bench?.frame(raw); this.frames.push(raw); if (this.frames.length > 60) this.frames.shift();
    if (this.fpsOn) { const a = this.frames.reduce((x, y) => x + y, 0) / this.frames.length, i = this.view.renderer.info; this.hud.fps(`${(1 / a).toFixed(0)} fps  ${(a * 1000).toFixed(1)} ms\n${this.view.backend}  scale ${this.view.scaleNow.toFixed(2)}\n${i.render.drawCalls} draws  ${(i.render.triangles / 1e6).toFixed(2)} M triangles`); }
    requestAnimationFrame(this.loop);
  };
  startBench(): void { this.menu.close(); this.hud.show(true); this.input.menu = false; this.place(this.stage.data.startS, 0); this.state = 'demo'; this.view.dynamic = !params.has('fixed'); this.bench = new Bench(this, Number(params.get('bench')) || 100); }
  run(): void { this.last = performance.now(); requestAnimationFrame(this.loop); }
  setCamera(m: CameraMode): void { this.view.cameras.set(m); }
}

const game = new Game(); (window as unknown as { game: Game }).game = game;
game.load().then(async () => { if (!game.manualLoop) for (let i = 0; i < 4; i++) { game.tick(1 / 60); await new Promise(r => requestAnimationFrame(r)); }
  game.state = 'ready'; game.menu.display(`${stageOf(params.get('stage') ?? game.menu.settings.stage).about} Hold the throttle during the countdown for a launch start.`, 'Drive', false); if (!game.manualLoop) game.run(); if (params.has('bench')) game.startBench(); (window as unknown as { ready: boolean }).ready = true; }).catch(e => { console.error(e); game.menu.progress(0, `Could not start: ${e instanceof Error ? e.message : e}`); (window as unknown as { failed: string }).failed = String(e?.stack ?? e); });
export type { Game };
