import { appearance } from './customs.ts';
import { DT, type Obstacle, Sim } from '../physics/sim.ts';
import { Heat, pipeShine, shine } from '../physics/heat.ts';
import { TestGround } from '../physics/surface.ts';
import { loadWorld } from '../render/assets.ts';
import { finished, lookAround, type Machine, takeTime } from '../render/hardware.ts';
import { DEFAULTS, makePose, type Options, savePose, View } from '../render/view.ts';
import type { CameraMode } from '../render/cameras.ts';
import { U } from '../render/shared.ts';
import { Music } from '../audio/music.ts';
import { Passing } from '../audio/passing.ts';
import { placeOf } from '../audio/place.ts';
import { fetchClips, Mixer, Sound } from '../audio/sound.ts';
import * as THREE from 'three/webgpu';
import { AutoDriver } from './autodriver.ts';
import { aidsFrom } from './aids.ts';
import { Bench } from './bench.ts';
import { bestLevel, BESIDE, fit, Knowledge, type Place, type Wish } from './bestfit.ts';
import { canEase, canvasOf, cost, eased, expect, floorFor, LEVELS as RUNGS, LOOKS, nameOf, NAMES, type Picture, pictureOf, PRESETS, thought } from './graphics.ts';
import { Trial } from './trial.ts';
import { boxRoom } from './edges.ts';
import { Finale } from './finale.ts';
import type { Brand } from './brands.ts';
import { type CarInfo, carOf } from './cars.ts';
import { circuit, grid } from './disciplines.ts';
import { Career, lineUp } from './career/career.ts';
import { YOU } from './career/drivers.ts';
import { type Drive, nth, rankOf, single } from './career/field.ts';
import { Control } from './control.ts';
import { outdated } from './download.ts';
import { type Direction, wayOf } from './course.ts';
import { archLegs } from './roadworld.ts';
import { FullScreen } from './fullscreen.ts';
import { Hud } from './hud.ts';
import { Input } from './input.ts';
import { Look } from './look.ts';
import { roadOf, stageOf } from './stages.ts';
import { beginner, listed, saved, SECTORS, Sectors, signed } from './sectors.ts';
import { LIMIT, Limits, Return, type Verdict } from './limits.ts';
import { Rumble } from './rumble.ts';
import { LEVELS } from './speedfeel.ts';
import { clock, type Choice, runKey } from './run.ts';
import { type RoadPoint, Stage, type Way } from './stage.ts';
import { gameStorage } from './storage.ts';
import { Setups } from './setups.ts';
import { Recorder, Replay } from './telemetry.ts';
import { TestBench } from './testbench.ts';
import { tuned } from './tuning.ts';
import { Vault } from './vault.ts';
import { Cloud } from './cloud.ts';
import { Downtown } from './city/downtown.ts';
import { type Meter, type Result, type Row, type Screen, Ui, type Verdict as Found } from './ui/ui.ts';

const params = new URLSearchParams(location.search), canvas = document.querySelector<HTMLCanvasElement>('#view')!;
/** `garage`: any screen of the home menu. `staging`: a stage is being put up. `ready`: a stage without a driver yet, only for tests and the benchmark. `city`: out in the open city or in one of its events, see `Downtown`. */
type State = 'loading' | 'garage' | 'staging' | 'ready' | 'countdown' | 'driving' | 'finished' | 'paused' | 'demo' | 'city';
const store = gameStorage();
const frame = (): Promise<unknown> => new Promise(r => requestAnimationFrame(r));

class StageLoadError extends Error {}

class Game {
  private lost = false;
  private deviceLost(): void { this.stop('The browser lost its graphics connection. Reload to restart the game.'); }
  /** Something has broken that nobody has foreseen. Better a word about it than a picture that stands still for ever. */
  crash(e: unknown): void { if (this.lost) return; console.error(e); this.stop('Something went wrong, and the game had to stop. Your times are kept. Reload to go on.'); }
  /** The end until the page is loaded again. */
  private stop(text: string): void {
    if (this.lost) return;
    this.lost = true;
    this.leaveCar();
    this.input.rumble(null);
    this.sound.hide(true);
    this.track.stop();
    this.coming?.stop.abort();
    this.ui.fail(text, this.view?.backend === 'WebGPU');
  }
  private loadError(e: unknown, what: string): void {
    if (this.lost) return;
    if (e instanceof StageLoadError) {
      // The stage workers failed before the renderer changed scenes. The garage is still usable.
      console.warn(e.message, e.cause);
      this.home();
      this.ui.loadNotice(what);
      void outdated().then(old => { if (old) this.ui.fail('A new version of the game is out. Reload to get it.'); });
      return;
    }
    console.error(e);
    this.ui.fail(`${what} could not be loaded. Reload to try again.`);
  }
  sound = new Sound(); /** The account, and what it keeps on the server. First of all, for it knows whose save the others read. */ readonly vault = new Vault(); readonly cloud = new Cloud({ store, vault: this.vault, idle: () => this.state === 'garage' && this.ui.quiet, racing: () => ['countdown', 'driving', 'demo', 'staging', 'city'].includes(this.state), adopt: () => this.adopt(), told: () => this.ui?.told() }); music = new Music({ store }); readonly rumble = new Rumble(); readonly heat = new Heat(); private full = new FullScreen(on => { const s = this.ui.settings; if (s.v.full !== (on ? '1' : '0')) s.set('full', on ? '1' : '0'); this.ui.refresh(); }); /** For the picture and sound tests. */ readonly debug = { U, THREE, Mixer, fetchClips }; private bench: Bench | null = null; /** The benchmark of the graphics page, while it runs. */ private trial: Trial | null = null;
  state: State = 'loading'; stage!: Stage; /** The stage as it is driven now, forwards or back. */ way!: Way; /** What is driven. */ choice: Choice = { stage: '', dir: 'forward', car: 'car17', night: false }; /** How each car is set up. */ readonly setups = new Setups(store); /** The championship. */ readonly career = new Career(store); /** What the others need on this stage, quickest first. Empty when nobody else drives. */ private field: Drive[] = []; readonly track = new TestBench(); /** The open city with its events. */ readonly city: Downtown; /** Something an event does to the car that is driven. */ tweak: ((c: CarInfo['physics']) => CarInfo['physics']) | null = null; /** What stands beside the road of the stage. */ obstacles: Obstacle[] = []; private recorder = new Recorder(); /** The run to race against. */ replay: Replay | null = null; /** The car on the stage, and the one that stands in the garage. */ sim!: Sim; hall!: Sim; view!: View; control = new Control(); hud: Hud; ui: Ui; input: Input; look = new Look(); sectors!: Sectors; private gains: { time: number; gain: number | null }[] = []; lockLost = -1e9; auto!: AutoDriver; private ticks = 0;
  get time(): number { return this.ticks * DT; }
  set time(seconds: number) { this.ticks = Math.round(seconds / DT); }
  count = 0; acc = 0; private last = 0; prev = makePose(); private hallPrev = makePose(); private rp: RoadPoint = { s: 0, d: 0, i: 0, dist: 0 }; s = 0; private before: State = 'driving';  private frames: number[] = []; penalty = 0; limits!: Limits; private back = new Return(); private warned = false; private shifts = 0; manualLoop = params.has('test'); opt: Options;
  /** Which stage stands, and which one is being loaded. */ on = ''; private coming: { id: string; stop: AbortController; done: Promise<unknown> } | null = null; /** Pictures still wanted although the game is paused. */ private still = 0; private engineOn = 0;
  /** This run so far: top speed (km/h), longest flight (m), small trees. */ private run = { top: 0, jump: 0, air: 0, trees: 0 };
  constructor() {
    this.hud = new Hud(); const M = this.music; document.title = 'GRUS';
    this.ui = new Ui({
      drive: id => void this.drive(id).catch(e => this.crash(e)), resume: () => this.resume(), restart: () => this.restart(), home: to => this.leave(to), career: this.career, cloud: this.cloud, setting: (k, v) => this.setting(k, v), sound: k => this.sound.click(k), maker: b => this.makerLight(b), meter: () => this.meter(), benchmark: () => void this.benchmark().catch(e => this.crash(e)), tested: () => this.known.when, runs: (key, dir, car) => listed(saved(store, runKey(key, dir as Direction, car))), screen: s => { this.scene(s); if (this.state === 'garage') setTimeout(() => { this.cloud.follow(); this.cloud.visit(); }); }, setups: this.setups, test: (car, ground, tune) => this.track.run(car, ground, tune), typing: on => { if (this.input) this.input.typing = on ? k => this.ui.type(k) : null; },
      city: { page: () => this.city.pageHtml(true), look: (root, what) => this.city.light(root, what), go: what => void this.city.open(what).catch(e => this.crash(e)), poster: c => this.city.poster(c), ready: () => this.city.book.ready, turn: () => this.city.book.turn(), won: () => `${this.city.book.won} of ${this.city.book.now.won.length} events won, ${this.city.book.stars} camera stars` },
      music: { list: () => M.songs.map(s => ({ id: s.id, title: s.title, artist: s.artist, style: s.style, uses: s.uses, on: M.enabled.has(s.id) })), now: () => M.song ? { id: M.song.id, title: M.song.title, artist: M.song.artist, playing: M.playing, share: M.duration > 0 ? M.position / M.duration : 0 } : null, next: () => M.next(), prev: () => M.prev(), toggle: () => M.toggle(), play: id => M.play(id), allow: (id, on) => M.enable(id, on) },
    }, store); M.onSong = s => this.ui.song(s.title, s.artist); const v = this.ui.settings.v; for (const k of ['volume', 'music', 'musicDrive', 'style']) this.setting(k, v[k]);
    this.city = new Downtown(this, store); this.input = new Input(a => this.action(a)); this.input.strength = Number(v.rumble); this.input.onPad = k => this.ui.found(k); this.input.onAny = () => { this.wake(); if (this.finale && !this.ui.open) { this.finale.skip(); return true; } if (this.ui.screen !== 'title') return false; if (v.full === '1') void this.full.set(true); this.ui.nav('menu-ok'); return true; }; addEventListener('pointerdown', () => { if (this.state !== 'loading') this.wake(); });
    // While driving the mouse belongs to the camera. Escape gives it back, which pauses the game as well
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && (this.state === 'driving' || this.state === 'countdown' || this.state === 'city' && this.city.driving)) { this.action('pause'); this.lockLost = performance.now(); } });
    canvas.addEventListener('click', () => { if (!this.ui.open && !document.pointerLockElement) this.capture(); }); // browsers refuse it for a moment after Escape
    { let t = 0; this.setups.onChange = () => { clearTimeout(t); t = window.setTimeout(() => { if (this.state === 'garage') void this.showCar().catch(e => console.error('Car not shown', e)); }, 160); }; }
    document.addEventListener('visibilitychange', () => {
      this.still = 3; this.sound.hide(this.lost || document.hidden); this.interrupted = true; if (document.hidden) this.cloud.leave(); else if (this.state === 'garage') this.cloud.visit(this.cloud.expired);
      if (document.hidden && (this.state === 'driving' || this.state === 'countdown' || this.state === 'city')) this.action('pause');
    });
    addEventListener('beforeunload', e => { if (!this.lost && !params.has('test') && (this.state === 'driving' || this.state === 'countdown' || this.state === 'paused' && this.time > 0)) e.preventDefault(); }); // a slip of the hand must not end a run
    addEventListener('pagehide', () => this.cloud.leave()); addEventListener('online', () => this.cloud.visit(true)); addEventListener('storage', e => this.cloud.heard(e.key));
    this.opt = { ...DEFAULTS, webgl: params.has('webgl'), offscreen: params.has('offscreen') };
    for (const k of ['scale', 'blur', 'ground', 'quality'] as const) if (params.has(k)) this.opt[k] = Number(params.get(k)); if (params.has('notaa')) this.opt.taa = false; if (params.has('shadow')) { const s = Number(params.get('shadow')); this.opt.shadow = { car: s / 4, near: s / 2, far: s }; }
  }
  /** The store holds the save of another player, or a newer one of the same. Everybody who has read it reads it again. */
  private adopt(): void { this.setups.load(); this.career.load(); this.music.load(); this.city.adopt(); this.ui.adopt(); for (const k of ['music', 'musicDrive', 'style', 'help']) this.setting(k, this.ui.settings.v[k]); if (this.state === 'garage') void this.showCar().catch(e => console.error('Car not shown', e)); }
  setting(k: string, v: string): void { if (k === 'help' || k.startsWith('aid')) this.control.aids = aidsFrom(this.ui.settings.v); if (k === 'volume') this.sound.volume = Number(v); if (k === 'music') this.music.volume = Number(v); if (k === 'musicDrive') { this.music.inDrive = Number(v) > 0; this.music.drive = Number(v); } if (/^g[A-Z]/.test(k) && k !== 'gShow' && LOOKS.has(k)) this.graphics(); if (k === 'gShow' && v === 'off') this.hud.fps(''); if (k === 'style') this.music.style = v as Music['style']; if (k === 'car') this.makerLight(carOf(v).brand); if ((k === 'car' || k === 'stage') && this.state === 'garage') void this.showCar().catch(e => console.error('Car not shown', e)); if (k === 'full') void this.full.set(v === '1'); if (k === 'ghost' && this.stage && this.laid) void this.summon(); if (k === 'rumble') { this.input.strength = Number(v); if (this.ui.open) this.taste = 0.45; } if (k === 'feel') this.feel(v); if (k === 'gearbox' && this.sim) this.sim.car.autoShift = v !== 'manual'; }
  /** The hall in the light of a maker, with its sign on. */
  makerLight(b: Brand): void { const G = this.view?.garage; G?.tint(b.neon); G?.maker(b); }
  /** Hands the choices of the graphics page to the picture, once for all that changed together. */
  private asked = false;
  graphics(now = false): void {
    if (!this.view?.post) return; if (!now) { if (!this.asked) { this.asked = true; queueMicrotask(() => { this.asked = false; this.graphics(true); }); } return; } this.view.apply(this.look1(), this.limits1(), this.ui.settings.hand);
  }
  /** What the picture is told: the settings, or for the benchmark other ones, and what the address says for tests. */
  private look1(v: Record<string, string> = this.ui.settings.v): Picture {
    const p = pictureOf({ ...v, ...PRESETS[params.get('look') as 'high'] }), n = (k: string) => Number(params.get(k)); if (params.has('shadow')) p.shadow = -1; if (params.has('quality')) p.forest = n('quality'); if (params.has('blur')) p.samples = n('blur'); if (params.has('touch')) p.touch = n('touch') * 10; if (params.has('crowd')) p.crowd = params.get('crowd') === 'off' ? 'off' : params.get('crowd') === 'few' ? 'few' : 'many'; if (params.has('w')) p.pixels = Infinity; return p;
  }
  private limits1(v: Record<string, string> = this.ui.settings.v, fixed = params.has('fixed')) { const n = (k: string) => Number(v[k]), most = params.has('scale') ? Number(params.get('scale')) : n('gMost'); return { most, least: v.gAuto === '1' && !fixed ? most * n('gLeast') : most, card: n('gCard'), beat: n('gBeat'), floor: floorFor(this.view.governor.refresh, v.gAim, n('gBeat')), ease: v.gAdapt === '1' && !fixed && canEase(this.ui.settings.hand) }; }

  // ---- What this computer can do ----
  /** What has been found out about its speed. */ readonly known = new Knowledge(store); machine: Machine | null = null; /** Said on the home screen once after something was found out. */ private news = '';
  /** Real pixels of the window. */
  private get glass(): { w: number; h: number } { return params.has('w') ? { w: Number(params.get('w')), h: Number(params.get('h')) } : { w: innerWidth * devicePixelRatio, h: innerHeight * devicePixelRatio }; }
  private wish(): Wish { const S = this.ui.settings, v = S.v; return { screen: this.glass, refresh: this.view.governor.refresh, rate: v.gAim, beat: Number(v.gBeat), card: Number(v.gCard), own: S.own }; }
  /** Pictures as a level of the automatic would have them, without touching what the player sees on the graphics page. The size of textures stays, for fetching others takes longer than all of this. */
  private asLevel(l: number, own = this.ui.settings.own): Record<string, string> { const S = this.ui.settings; return { ...S.v, ...RUNGS[l].set, ...own, gTex: S.v.gTex }; }
  private wear(v: Record<string, string>): void { const L = this.limits1(v, true); this.view.apply(this.look1(v), L, this.ui.settings.hand); this.view.setScale(L.most); }
  /**
   * While the title stands and the game is being loaded for the first time on this computer: look at the hardware, then draw the car park as fast as it goes for a second or so. Both together say where to start.
   * The road itself is measured behind the loading screen of the first stage, see `tryRoad`.
   */
  private async getToKnow(): Promise<void> {
    const V = this.view, S = this.ui.settings, K = this.known, M = this.machine = lookAround(V.renderer), id = `${M.card}, ${M.backend}`; if (this.tame) return; if (K.knows(id)) { S.advise(bestLevel(K.speed(this.land), this.wish())); this.graphics(true); return; }
    this.ui.progress(1, `Getting to know your ${/unknown|software/.test(M.kind) ? 'computer' : M.card}`); K.guess(id, M.power, M.threads); S.advise(bestLevel(K.speed(), this.wish())); this.graphics(true); this.wear(this.asLevel(Number(S.v.gLevel))); V.dynamic = false;
    try { await V.fetched; const t = await takeTime(V.renderer, V.clock, () => V.hall(this.hall, this.hallPrev, 1, 1 / 60), { skip: 12, pictures: 90, seconds: 1.6 }); K.hall(t.card, t.processor, cost(this.asLevel(Number(S.v.gLevel)), this.glass), M.kind !== 'unknown'); S.advise(bestLevel(K.speed(), this.wish())); }
    catch (e) { console.warn('This computer could not be measured', e); } finally { V.dynamic = !params.has('fixed'); this.graphics(true); }
    this.news = M.kind === 'software' ? 'Your browser draws without the graphics card. Switch on hardware acceleration in its settings' : S.v.quality === 'auto' ? `Graphics set for your ${/unknown|software/.test(M.kind) ? 'computer' : M.card}: ${RUNGS[Number(S.v.gLevel)].name}` : S.from === 'before' ? `New: automatic graphics. Yours stay on ${nameOf(S.v.quality)}` : '';
  }
  /** The address asks for a certain picture: a test, which nobody may adjust. */ private get tame(): boolean { return !params.has('measure') && ['test', 'bench', 'w', 'scale', 'quality', 'ground', 'notaa', 'fixed'].some(k => params.has(k)); }
  /** A landscape by day or by night, as its speed is kept. */ private ground(land: Stage['land'], night = this.ui.night): Place { return night ? `${land} night` : land; }
  private get land(): Place { return this.ground(stageOf(this.ui.place).land); }
  /** What the recommendation is made for: nothing set by hand, and the usual rules. The button sets exactly that. */
  private plain(): Wish { const d = (k: string) => LOOKS.get(k)!.start; return { ...this.wish(), rate: d('gAim'), beat: Number(d('gBeat')), card: Number(d('gCard')), own: {} }; }
  /**
   * Behind the loading screen: is the level right for this road? Draws it at three places, as fast as it goes, and tries others if there is reason to. Up to four seconds the first time in a landscape, nothing after that.
   * `long`: for the benchmark, which has more time.
   */
  private async tryRoad(long = false): Promise<number | null> {
    const V = this.view, K = this.known, S = this.ui.settings, D = this.way.data, land = this.ground(this.stage.land, this.choice.night), t0 = performance.now(), end = long ? 14 : 4, state = this.state, W = long ? this.plain() : this.wish(); if (!K.from) return null; const spots = [0.12, 0.45, 0.8].map(q => D.startS + (D.finishS - D.startS) * q); V.dynamic = false; let found: Awaited<ReturnType<typeof fit>> = null;
    try {
      await V.crowd.load().catch(() => undefined); /* or those who come later would find no spectators in the sum */ await V.fetched; found = await fit(bestLevel(K.speed(land), W), W, async l => {
        if ((performance.now() - t0) / 1000 > end * 0.75) return null; this.wear(this.asLevel(l, W.own)); let card = 0, processor = 0; for (const s of spots) { this.place(s, 20); const t = await takeTime(V.renderer, V.clock, () => { V.frame(this.sim, this.prev, 1, 1 / 60, { distance: 0, time: 0, s }); }, { skip: s === spots[0] ? 6 : 4, pictures: long ? 16 : 8, seconds: end / 8 }); card = Math.max(card, t.card); processor = Math.max(processor, t.processor); if ((performance.now() - t0) / 1000 > end) break; } return { card, processor: processor * BESIDE };
      }, long ? 5 : 3); if (found) { K.road(land, found.speed); S.advise(found.level); }
    } catch (e) { console.warn('The road could not be measured', e); } finally { V.dynamic = !params.has('fixed'); this.state = state; this.place(D.startS, 0); this.graphics(true); } return found?.level ?? null;
  }
  /** What a drive shows about the speed of this computer, so that the next one starts where it should. */ private drove = { card: 0, processor: 0, load: 0, think: 0, n: 0 };
  private observe(): void { const V = this.view, d = this.drove, ms = V.clock.ms; if (this.state !== 'driving' || !ms || this.count1 % 15) return; const v = this.ui.settings.v, ease = V.eased; d.card += ms / cost(v, this.glass, V.scaleNow) / (1 - 0.3 * ease); d.processor += this.busy / thought(v) / (1 - 0.15 * ease); d.load += ms / 1000 / V.governor.aim / Number(v.gCard); d.think += this.busy / 1000 / V.governor.aim; d.n++; }
  private conclude(): void { const d = this.drove; if (d.n > 100 && !this.tame) this.known.learn(this.ground(this.stage.land, this.choice.night), { point: d.card / d.n, processor: d.processor / d.n }, { card: d.load / d.n > 0.8, processor: d.think / d.n > 0.6 }); this.drove = { card: 0, processor: 0, load: 0, think: 0, n: 0 }; }
  /** From the graphics page: drives the first stage by itself for a while with the settings as they are, says how that went, then finds the best ones and offers them. Changes nothing by itself. */
  async benchmark(): Promise<void> {
    if (this.state === 'staging') return; if (this.running) { if (this.career.left === 0) { this.leave(); return; } this.career.again(); } this.conclude(); if (!this.machine) this.machine = lookAround(this.view.renderer); if (!this.known.from) this.known.guess(`${this.machine.card}, ${this.machine.backend}`, this.machine.power, this.machine.threads);
    this.wake(); this.leaveCar(); this.track.stop(); this.curtain(); this.hud.message(''); this.hud.warn(''); this.back.cancel(); this.hud.fade(0); this.choice = { ...this.choice, stage: 'forest', dir: 'forward', night: false };
    try { this.state = 'staging'; this.hud.place(null); this.ui.loading('forest', '', true); await frame(); await frame(); await this.build('forest'); await this.lay(); this.ui.progress(1, 'Warming up the graphics card'); this.graphics(true); this.view.anew(); await this.view.fetched; for (let i = 0; i < 5; i++) { this.picture(1 / 60); await frame(); } } catch (e) { this.loadError(e, 'The benchmark'); return; }
    this.ghostRequest++; this.replay = null; this.view.place('stage'); this.view.anew(); this.view.dynamic = false; this.view.setScale(Number(this.ui.settings.v.gMost)); this.ui.hide(); this.hud.show(true); this.hud.sectors([], null, 0); this.input.release(); this.input.menu = false; const D = this.way.data, L = D.finishS - D.startS;
    this.time = this.penalty = 0; this.gains = []; this.hud.gap(null);
    this.trial = new Trial([0.02, 0.3, 0.62].map(q => D.startS + L * q), s => { this.place(s, 20); this.view.effects.clear(); }, (what, left) => this.hud.message('Benchmark', `${what}. ${left > 0 ? `${left} s, ` : ''}${this.ui.keys ? 'Esc' : 'pause'} to stop`)); this.state = 'demo';
  }
  /** The drive is over: find the best settings behind a dark screen, and show both. */
  private async judge(t: Trial): Promise<void> {
    this.trial = null; this.state = 'staging'; this.hud.message(''); this.hud.show(false); this.ui.loading('forest', 'Finding the best settings', true); await frame(); await frame(); const S = this.ui.settings, mine = { ...S.v }, w = this.plain(), r = t.result(), level = await this.tryRoad(true), M = this.machine!;
    const s = this.known.speed('forest'), best = level ?? Number(S.v.gLevel), now = nameOf(mine.quality), usual = ['gAdapt', 'gAim', 'gBeat', 'gCard', 'gAuto', 'gLeast'].every(k => mine[k] === LOOKS.get(k)!.start);
    const out: Found = { ...r, card: r.card || cost(mine, w.screen) * s.point /* no clock on the card: worked out from the stopwatch */, machine: M, glass: this.glass, refresh: w.refresh, now, level: RUNGS[best].name, expect: expect(s, { ...S.v, ...RUNGS[best].set }, w.screen, w.refresh, w.beat).fps, already: mine.quality === 'auto' && !S.v.gHand && usual, automatic: mine.quality === 'auto', table: NAMES.map(q => { const e = expect(s, { ...S.v, ...PRESETS[q] }, w.screen, w.refresh, w.beat); return { name: nameOf(q), fps: e.fps, busy: e.busy }; }) };
    this.home(); this.ui.verdict(out);
  }
  /** Seconds of vibration to try out while its slider moves. */ private taste = 0;
  /** Speed effects: off, normal or strong. */
  feel(v: string): void { const l = LEVELS[v] ?? 1; if (this.view?.cameras) this.view.cameras.level = l; this.sound.feed.level = l; }

  // ---- Loading ----
  /** Graphics, car and garage first, so there is something to look at. The stage follows in the background. */
  async load(): Promise<void> {
    // How often the screen shows a picture is found out on the side
    let last = 0, watch = true; const beat = (t: number): void => { if (!watch) return; if (last && this.view) this.view.governor.tick((t - last) / 1000); last = t; requestAnimationFrame(beat); }; requestAnimationFrame(beat); try { await this.open(); } finally { watch = false; }
  }
  private async open(): Promise<void> {
    const part: Record<string, number> = {}, w: Record<string, number> = { graphics: 0.35, car: 0.3, garage: 0.35 }, straight = params.has('test') || params.has('bench'), id = stageOf(params.get('stage') ?? this.ui.place).id;
    this.ui.show('title', true); this.view = new View(canvas, this.opt);
    const renderer = this.view.renderer, lost = renderer.onDeviceLost.bind(renderer);
    renderer.onDeviceLost = info => { lost(info); this.deviceLost(); };
    this.view.fixedGround = params.has('ground'); this.view.begin(this.look1()); this.view.onSize = () => this.resize(); this.view.withGarage = !straight; this.pick(true); this.makerLight(this.car.brand); this.hall = await Sim.create(new TestGround(0, 0), { car: carOf(this.choice.car).physics }); this.hall.car.autoShift = false; this.hall.car.reset(0, 0, 0, 0, 0); /* in neutral: with a gear in and the handbrake on, the launch control would hold the revs down */ for (let i = 0; i < 160; i++) { this.hall.car.input.handbrake = this.hall.car.input.clutch = 1; this.hall.step(); } savePose(this.hall, this.hallPrev);
    await this.view.prepare(this.hall.car, (k, v) => { part[k] = v; this.ui.progress(Object.entries(w).reduce((a, [n, x]) => a + x * (part[n] ?? 0), 0)); }); this.paint(); addEventListener('resize', () => this.resize()); this.graphics(true); this.resize();
    if (straight) { await this.build(id); await this.lay(); await this.summon(); this.state = 'ready'; return; }
    this.view.place('garage'); this.view.garage.show('title', true); for (let i = 0; i < 3; i++) { this.view.hall(this.hall, this.hallPrev, 1, 1 / 60); await frame(); } await this.getToKnow(); this.view.garage.wake(); this.state = 'garage'; this.ui.invite(); this.cloud.visit(true); if (this.news) this.ui.tell(this.news); View.preload(stageOf(id).land); this.ahead(); this.fetch(id).catch(() => undefined);
  }
  /** Start working out a stage, unless that is already going on. Another one is given up. */
  private fetch(id: string, progress: (part: string, v: number) => void = () => undefined): Promise<unknown> {
    if (this.coming?.id === id) { this.report = progress; return this.coming.done; } this.coming?.stop.abort(); this.on = ''; this.report = progress; const stop = new AbortController(), done = loadWorld(this.view.world, (k, v) => this.report(k, v), stageOf(id).file, stop.signal); done.catch(() => {
      // Stop sibling workers before another attempt reuses the same terrain buffers.
      stop.abort();
      if (this.coming?.stop === stop) this.coming = null;
    }); this.coming = { id, stop, done }; return done;
  }
  private report: (part: string, v: number) => void = () => undefined;
  /** Put a stage up, ready to drive. */
  async build(id: string): Promise<void> {
    if (this.on === id) return; const part: Record<string, number> = {}, w: Record<string, number> = { stage: 0.45, ground: 0.25, forest: 0.2, physics: 0.1 }, [hills, road, wood] = { forest: ['Shaping the hills', 'Laying the gravel', 'Planting trees'], alps: ['Raising the mountain', 'Freezing the road', 'Snow on the trees'], touge: ['Folding the pass', 'Painting the line', 'Growing the woods'], hellas: ['Drying the hills', 'Breaking the stones', 'Letting the goats in'], midvinter: ['Shaping the hills', 'Ploughing the road', 'Snow on the trees'] }[stageOf(id).land], names: Record<string, string> = { stage: hills, ground: road, forest: wood, physics: 'Setting up the suspension' };
    const prog = (k: string, v: number) => { part[k] = v; this.ui.progress(Object.entries(w).reduce((a, [n, x]) => a + x * (part[n] ?? 0), 0), names[k]); };
    try { await this.fetch(id, prog); }
    catch (cause) { throw new StageLoadError('Could not prepare ' + stageOf(id).name, { cause }); }
    prog('stage', 1); await frame(); this.stage = new Stage(this.view.world.stage, this.view.world.grid); this.way = wayOf(this.stage, this.choice.dir);
    await this.view.build(this.stage, prog, this.way); this.on = id; this.coming = null; this.laid = '';
  }
  /** Which car and direction the stage is set up for. */ laid = '';
  /** Take what has been chosen on the screens, or in the address for tests. */
  private pick(initial = false): void { const U = this.ui, q = (k: string, own: string) => (initial && U.event !== 'career' ? params.get(k) : null) ?? own; this.choice = { stage: stageOf(q('stage', U.place)).id, dir: q('dir', U.dir) === 'back' ? 'back' : 'forward', car: carOf(q('car', U.car)).id, night: q('night', U.night ? '1' : '0') === '1' };
    const cars = grid(this.choice.stage);
    if (!cars.some(c => c.id === this.choice.car)) this.choice.car = cars[0].id;
  }
  private get car(): CarInfo { return carOf(this.choice.car); }
  /** The car as it is set up now. */
  paint(): void {
    const model = this.view.car;
    if (carOf(model.id).street) {
      const look = appearance(this.setups.look(model.id));
      model.customize(look);
      this.view.flames.fit(model.shape.tailpipes, look.exhaust);
    }
  }
  private get spec(): CarInfo['physics'] { const s = tuned(this.car.physics, this.setups.now(this.choice.car, roadOf(this.on)).tune); return this.tweak?.(s) ?? s; }
  /** The name times and ghosts of this run are kept under. */
  private key(car = this.choice.car): string { const D = this.stage.data; return runKey(`${D.seed}-${D.length}`, this.choice.dir, car); }
  private layout(on = this.on): string { const C = this.choice; return `${on} ${C.dir} ${C.car} ${C.night ? 'night' : 'day'} ${JSON.stringify(this.setups.now(C.car, roadOf(on)).tune)}`; }
  /** Car, direction, limits and times for the stage that stands. */
  async lay(): Promise<void> {
    const C = this.choice, name = this.layout();
    // The garage and stage share one model. A different preview may have changed its tyres or ride height.
    if (this.laid === name) { await this.view.loadCar(this.sim.car); this.paint(); return; }
    const world = this.view.world; this.way = wayOf(this.stage, C.dir); const D = this.way.data, old = this.sim; this.obstacles = [...world.scatter.obstacles, ...(D.circuit ? [] : archLegs(this.way, this.stage.land === 'alps'))]; this.sim = await Sim.create(this.stage, { obstacles: this.obstacles, car: this.spec }); old?.world.free(); await this.view.loadCar(this.sim.car); this.paint(); this.view.dress(this.stage, this.way, C.night); await this.view.daylight(C.night);
    const pressure = this.spec.engine.press;
    this.hud.car(pressure && this.car.street ? { ...this.car, gauge: { ...this.car.gauge, boost: Math.ceil((Math.max(...pressure) - 1) * 2) / 2 } } : this.car); this.hud.circuit(D.circuit, C.dir); this.limits = new Limits(this.way); this.sectors = new Sectors(D.startS, D.finishS, this.key(), store); this.sim.car.autoShift = this.ui.settings.v.gearbox !== 'manual'; this.control.aids = aidsFrom(this.ui.settings.v); this.auto = new AutoDriver(this.way, this.sim.car, 0.86); this.feel(params.get('feel') ?? this.ui.settings.v.feel); this.prev = makePose();
    this.sound.feed.place = placeOf(this.stage); this.sound.feed.passing = new Passing([...world.scatter.obstacles.filter(o => o.h > 2 || o.id).map(o => ({ x: o.x, z: o.z, size: o.id ? 0.18 + o.h * 0.07 : Math.min(1, 0.35 + o.r * 4) })), ...this.view.posts.map(o => ({ ...o, size: 0.5 }))]); this.view.place('stage'); this.place(D.startS, 0); this.laid = name;
  }
  private ghostRequest = 0;
  /** A later choice (including Off or a career start) wins even during model loading. */
  private async summon(): Promise<void> {
    const request = ++this.ghostRequest, mode = this.ui.settings.v.ghost;
    this.replay = null;
    if (this.ui.event === 'career' || mode === 'off') return;
    const keys = mode === 'any' ? grid(this.on).map(c => this.key(c.id)) : [this.key()];
    const run = await this.cloud.ghost(keys).catch(() => null);
    if (!run || request !== this.ghostRequest) return;
    const c = carOf(run.info.car);
    try { await this.view.ghost.load(c.id, c.physics.vehicle, new THREE.Color(c.neon)); }
    catch (e) { console.warn('No ghost', e); return; }
    if (request === this.ghostRequest) this.replay = new Replay(run);
  }
  /** The chosen car into the car park, if it is not there yet. */
  private hallSet = ''; private turning: { set: string; done: Promise<void> } | null = null;
  /** Asked for twice at once, by a screen and by the way back from a stage, it comes once. */
  showCar(): Promise<void> { this.pick(); const set = `${this.choice.car} ${JSON.stringify(this.setups.now(this.choice.car, this.ui.road).tune)}`; if (this.turning?.set === set) return this.turning.done; const t = { set, done: this.bringCar().finally(() => { if (this.turning === t) this.turning = null; }) }; this.turning = t; return t.done; }
  private async bringCar(): Promise<void> {
    const id = this.choice.car, tune = this.setups.now(id, this.ui.road).tune, spec = tuned(this.car.physics, tune), set = `${id} ${JSON.stringify(tune)}`;
    if (this.hallSet === set || !this.hallSet && this.hall.car.spec === spec) { await this.view.loadCar(this.hall.car); this.paint(); return; }
    const sim = await Sim.create(new TestGround(0, 0), { car: spec });
    try {
      sim.car.autoShift = false; sim.car.reset(0, 0, 0, 0, 0);
      for (let i = 0; i < 160; i++) {
        sim.car.input.handbrake = sim.car.input.clutch = 1; sim.step();
        if (i % 32 === 31) {
          await frame();
          if (this.state !== 'garage' || this.turning?.set !== set) return;
        }
      }
      if (!await this.view.loadCar(sim.car)) return;
      this.paint(); this.hallSet = set; this.ahead(); const old = this.hall; this.hall = sim; savePose(sim, this.hallPrev); old.world.free();
    } finally { if (this.hall !== sim) sim.world.free(); }
  }
  /** The cars next to the chosen one come into the browser's cache, so that they stand there at once when asked for. */
  private ahead(): void { const fleet = grid(this.choice.stage), n = fleet.length, i = fleet.findIndex(c => c.id === this.choice.car); this.view.foresee([1, n - 1, 2, n - 2].map(k => fleet[(i + k) % n].id).filter((id, k, l) => id !== this.choice.car && l.indexOf(id) === k)); }
  resize(): void { const w = params.has('w') ? Number(params.get('w')) : innerWidth, h = params.has('h') ? Number(params.get('h')) : innerHeight; this.view.resize(w, h, params.has('w') ? 1 : canvasOf(String(this.view.widest), this.glass).w / w); /* of the picture that is on show, which may be one the benchmark is trying */ this.still = 3; }
  place(s: number, speed: number, d = 0): void { const p = this.way.place(s, d); this.sim.car.reset(p.x, p.z, p.yaw, speed, speed > 25 ? 4 : speed > 15 ? 3 : speed > 6 ? 2 : 1); savePose(this.sim, this.prev); this.s = s; this.limits.reset(s); this.view?.cameras.reset(); this.view?.cut(); this.control.reset(); this.look.reset(); }

  // ---- From screen to screen ----
  private async warmDrive(): Promise<void> {
    this.ui.progress(1, 'Warming up the graphics card');
    await this.view.fetched;
    this.view.warmStage();
    for (let i = 0; i < 5; i++) {
      await frame();
      this.picture(1 / 60);
    }
    // Submitting a shader for compilation does not mean the GPU finished
    // it. Keep this wait off the driving loop and behind the loading screen.
    await finished(this.view.renderer.backend as Parameters<typeof finished>[0]);
    this.view.clock.clear();
  }

  /** Prepare the selected race behind the loading screen, then begin the countdown. */
  async drive(id: string): Promise<void> {
    if (this.state === 'staging') return; this.conclude(); this.wake(); this.leaveCar(); this.track.stop(); if (this.ui.event === 'single') this.ui.settings.set(circuit(id) ? 'track' : 'stage', id); this.pick(); if (this.on !== id || this.laid !== this.layout(id)) {
      this.state = 'staging';
      this.ui.loading(id);
      await frame(); await frame();
      const auto = this.ui.settings.v.quality === 'auto' && !this.tame, land = stageOf(id).land;
      try {
        if (auto) {
          this.ui.settings.advise(bestLevel(this.known.speed(this.ground(land)), this.wish()));
          this.graphics(true);
          await this.view.fetched;
        }
        await this.build(id);
        await this.lay();
        await this.warmDrive();
        if (auto && !this.known.measured(this.ground(land))) {
          this.ui.progress(1, 'Trying out the road on your graphics card');
          await this.tryRoad();
          // The benchmark can change the shader chain and the crowd.
          await this.warmDrive();
        }
      } catch (e) { this.loadError(e, 'This stage'); return; }
    } else {
      const changed = this.state === 'ready' || this.view.car.id !== this.choice.car;
      this.state = 'staging';
      if (changed) this.ui.loading(id);
      try {
        await this.lay();
        if (changed) {
          this.view.place('stage');
          await this.warmDrive();
        }
      } catch (e) { this.loadError(e, 'This car'); return; }
    }
    this.paint(); this.view.place('stage'); this.restart();
  }
  /** A stage of the championship is paused with its clock running: whoever goes now has to pay for it. */ private get running(): boolean { return this.ui.event === 'career' && this.state === 'paused' && this.before === 'driving' && this.time > 0; }
  /** The player has had enough. Of a stage of the championship that is still running, this costs a fresh start, and without one the stage. */
  private leave(to?: Screen): void {
    this.recorder.clear();
    const C = this.career; if (!this.running || C.again()) { this.home(to); return; }
    const n = C.next!, field = this.field, t = C.giveUp(this.time + this.penalty), l = C.season!.plan[n.rally].stages.length; this.conclude(); this.state = 'finished'; this.ui.finish({ stage: this.on, dir: this.choice.dir, car: this.choice.car, night: this.choice.night, speed: [], rival: null, time: t, penalty: 0, before: null, record: false, rows: [], top: this.run.top, jump: this.run.jump, average: 0, trees: this.run.trees, field: lineUp(field, C.season!.brand, t), weekend: { rally: n.rally, stage: n.stage, stages: l, last: n.last, after: C.rally(n.rally), given: true } });
  }
  /** Back to the garage. The run is over. */
  home(to: Screen = 'home'): void { this.recorder.clear(); this.ghostRequest++; this.replay = null; this.conclude(); this.trial = null; this.view.dynamic = !params.has('fixed'); this.leaveCar(); this.curtain(); this.hud.show(false); this.hud.message(''); this.hud.warn(''); this.hud.fade(0); this.state = 'garage'; this.view.place('garage'); this.view.garage.show(to, true); this.view.garage.wake(); savePose(this.hall, this.hallPrev); this.acc = 0; this.ui.show(to); this.cloud.follow(); this.cloud.visit(); void this.showCar().catch(e => console.error('Car not shown', e)); }
  /** The garage camera, the music and the engine follow the screen. */
  private scene(s: Screen): void { if (this.state === 'garage' && this.view?.garage) { this.view.garage.show(s === 'customs' ? 'car' : s); this.view.garage.free = s === 'car' || s === 'customs'; } if (this.state === 'garage') this.music.enter('home'); else if (this.state === 'finished') this.music.enter('finish'); else if (this.state === 'paused') this.music.enter('pause'); }
  /** Continue after a pause. */
  resume(): void { if (this.state === 'paused' && performance.now() - this.lockLost > 400) { this.wake(); this.go(this.before); } }
  /** Back to the start line with a fresh clock. */
  restart(): void {
    const C = this.career, race = this.ui.event === 'career'; if (this.running && !C.again()) return; const l = circuit(this.on) ? null : this.ui.rivals; this.field = race ? C.field() : l ? single(this.on, this.choice.dir, this.choice.night, this.choice.car, l) : [];
    this.wake(); this.conclude(); this.curtain(); this.sim.car.autoShift = this.ui.settings.v.gearbox !== 'manual'; void this.summon(); this.place(this.way.data.startS, 0); this.recorder.clear(); this.view.effects.clear(); this.view.flames.clear(); this.view.felled.clear(); this.view.crowd.clear(); this.rumble.clear(); this.heat.clear(); this.novice = beginner(store); this.sim.regrow(); this.time = 0; this.penalty = 0; this.back.cancel(); this.hud.fade(0); this.hud.warn(''); this.hud.message(''); this.warned = false; this.sectors.start(); this.hud.place(null); this.gains = []; this.run = { top: 0, jump: 0, air: 0, trees: 0 }; this.count = 3.999; U.dirt.value = this.paved ? 0.05 : 0.12; U.salt.value = this.stage.land === 'alps' || this.stage.land === 'midvinter' ? 1 : 0; this.go('countdown');
  }
  /** Sound may only start after a button has been pressed. */
  wake(): void { if (this.lost) return; void this.sound.start().catch(e => console.warn('Sound unavailable', e)); if (this.sound.ctx) this.music.attach(this.sound.ctx, this.sound.out ?? undefined); }
  private go(s: State): void { if (this.lost) return; this.state = s; this.ui.hide(); this.hud.show(true); this.input.release(); this.input.menu = false; this.music.enter('drive'); this.capture(); }
  capture(): void { if (!params.has('test')) try { void (canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => undefined); } catch { /* the mouse stays free, everything else works */ } }
  /** The player no longer has the wheel. */
  leaveCar(): void { this.input.menu = true; this.input.release(); this.look.reset(); if (document.pointerLockElement) document.exitPointerLock(); }
  private table(total: number | null, before: number | null): Row[] {
    const r = this.sectors.rival, rows: Row[] = this.gains.map((g, i) => ({ name: `Sector ${i + 1}`, time: clock(g.time), best: r ? clock(r[i]) : '', diff: g.gain })); if (total !== null) rows.push({ name: 'Stage', time: clock(total), best: before ? clock(before) : '', diff: before ? total - before : null }); return rows;
  }
  action(a: string): void {
    // Releasing pointer lock also sends a pause request. Leave the failure dialog in control.
    if (this.lost) return;
    if (a === 'full') { this.ui.settings.set('full', this.full.on ? '0' : '1'); return; }
    if (a.startsWith('song')) { if (a === 'song-next') this.music.next(); else if (a === 'song-prev') this.music.prev(); else this.music.toggle(); return; }
    if (this.state === 'city') { this.city.action(a === 'up-key' ? this.city.offered ? 'enter' : 'lamps' : a); return; } if (a === 'up-key') a = 'lamps';
    if (a.startsWith('menu')) { if (a === 'menu-back' && this.state === 'paused' && performance.now() - this.lockLost < 400) return; /* the same Escape that gave the mouse back */ this.ui.nav(a); return; }
    if (a === 'lamps' && this.state === 'garage' && this.ui.screen === 'car' && this.view.car.shape.popups) {
      U.lamps.value = U.lamps.value ? 0 : 1;
      this.still = 0;
      return;
    }
    const car = this.sim?.car; if (!car || this.ui.open || this.state === 'demo' && a !== 'pause') return;
    if (a === 'camera') { this.view.cameras.next(); this.view.cut(); this.look.reset(); } else if (a === 'reset') this.comeBack('Back to the road'); else if (a === 'up' || a === 'down') { if (this.state === 'driving') car.shift(a === 'up' ? 1 : -1); } else if (a === 'gearbox') this.ui.settings.set('gearbox', car.autoShift ? 'manual' : 'auto'); else if (a === 'fps') { const l = ['off', 'rate', 'all']; this.ui.settings.set('gShow', l[(l.indexOf(this.ui.settings.v.gShow) + 1) % 3]); } else if (a === 'lamps') U.lamps.value = U.lamps.value ? 0 : 1; else if (a === 'ghost' && this.ui.event === 'career') this.hud.flash('No ghost', 'In the championship you drive against the others', 1.6); else if (a === 'ghost') { const l = ['off', 'car', 'any'], n = l[(l.indexOf(this.ui.settings.v.ghost) + 1) % 3]; this.ui.settings.set('ghost', n); this.hud.flash('Ghost', { off: 'Off', car: 'Your best with this car', any: 'Your best with any car' }[n]!, 1.6); } else if (a === 'assist') { const l = ['full', 'slides', 'off'], n = l[(l.indexOf(this.ui.settings.v.help) + 1) % 3]; this.ui.settings.set('help', n); }
    else if (a === 'pause' && this.trial) { this.graphics(true); this.home(); this.ui.show('graphics'); } else if (a === 'pause' && (this.state === 'driving' || this.state === 'countdown')) { this.before = this.state; this.state = 'paused'; this.leaveCar(); this.hud.show(false); this.ui.pause(this.time ? `${clock(this.time + this.penalty)} on the clock.` : 'Not started yet.', this.table(null, null), this.time > 0 && this.before === 'driving'); }
  }

  /** Every return to the road costs the same, whoever asked for it. */
  comeBack(why: string): void { if (this.state !== 'driving' || this.back.active) return; this.penalty += LIMIT.penalty; this.back.begin(); this.hud.flash(`+${LIMIT.penalty} s`, why, 2.2); }
  private watch(): void {
    const dark = this.back.active; this.hud.fade(this.back.update(DT, () => {
      const remaining = this.sim.car.nitrous;
      this.place(Math.max(this.way.data.startS, this.limits.s - 4), 0);
      this.sim.car.nitrous = remaining;
    })); if (dark) { if (this.warned) this.hud.warn(''); this.warned = false; return; }
    const v = this.limits.update(this.sim.car, DT), why: Partial<Record<Verdict, string>> = { left: 'You left the stage', shortcut: 'Shortcuts are not allowed', roof: 'Back on your wheels' }; if (why[v]) this.comeBack(why[v]!);
    if ((v === 'warn') !== this.warned) { this.warned = v === 'warn'; this.hud.warn(this.warned ? 'Back to the road' : ''); }
  }

  /** A road that hardly makes a car dirty: tarmac or snow. */ private get paved(): boolean { return !!this.stage.alps && this.stage.land !== 'hellas'; }
  // ---- Time ----
  /** Everything that sees, hears or feels a step of the car: flames, camera, controller, brakes, sound, smoke. `here`: metre of the stage, for what throws the sound back. */
  echoes(here: number | null = null): void {
    const car = this.sim.car; for (const a of car.engine.events.bangs) { this.view.cameras.knock(a * 0.4); this.view.flames.bang(a); } if (car.shiftCount !== this.shifts) { this.shifts = car.shiftCount; this.view.cameras.knock(0.6); } this.rumble.step(this.sim); this.heat.step(car, DT); if (here !== null) this.sound.feed.here(here); this.sound.step(this.sim); if (this.sim.snaps.length) { this.run.trees += this.sim.snaps.length; for (const q of this.sim.snaps) { this.view.snap(q); } this.sim.snaps.length = 0; } this.view.effects.emit(car); const I = this.sim.lastImpact; if (I && I.kind !== 'tree') this.view.effects.scrape(car, I.kind, I.side, I.speed, I.graze);
  }
  step(): void {
    const car = this.sim.car, st = this.state; car.input.nitrous = st === 'driving' && this.input.nitrous; savePose(this.sim, this.prev);
    if (st === 'demo') {
      // The benchmark drives itself even if the player normally shifts by hand.
      car.autoShift = true; car.input.clutch = car.clutchPedal = 0; this.auto.update(DT);
    } else if (st === 'finished') this.rollOut(car); else { this.control.update(car, this.input.raw, DT, st === 'countdown'); if (st === 'ready' || st === 'loading') { car.input.throttle = 0; car.input.handbrake = 1; } }
    this.sim.step(); this.echoes(this.choice.dir === 'back' ? this.stage.n - 1 - this.s : this.s);
    // Both ends project onto the same stripe. Keep the HUD on the correct lap
    // endpoint while the driver waits for the lights or rolls past the finish.
    if (st === 'driving') { this.watch(); this.s = this.limits.here; }
    else if (this.way.data.circuit && st === 'countdown') this.s = this.way.data.startS;
    else if (this.way.data.circuit && st === 'finished') this.s = this.way.data.finishS;
    else if (this.way.project(car.px, car.pz, this.rp)) this.s = this.rp.s;
    // Dirt builds up with distance, faster through mud
    const mud = this.way.at(this.way.mud, this.s); U.dirt.value = Math.min(1, U.dirt.value + car.speed * DT * (this.paved ? 0.00006 : 0.00020 + mud * 0.0011)); U.wet.value += ((mud > 0.3 ? 1 : 0) - U.wet.value) * DT * (mud > 0.3 ? 0.8 : 0.03);
    if (st === 'countdown') { this.count -= DT; if (this.count <= 0) { this.state = 'driving'; this.hud.flash('Go', '', 0.9); } else this.hud.message(String(Math.ceil(this.count)), this.novice ? this.ui.lesson : this.input.raw.analogue ? 'The throttle sets the revs' : 'Both pedals together hold the best revs'); }
    if (st === 'driving') {
      const R = this.run; R.top = Math.max(R.top, Math.abs(car.speedForward) * 3.6); R.air = car.wheels.some(w => w.contact) || this.back.active ? 0 : R.air + Math.hypot(car.vx, car.vz) * DT; R.jump = Math.max(R.jump, R.air);
      this.recorder.step(this.sim, this.time, this.s, this.penalty); this.ticks++; const c = this.sectors.update(this.s, this.time + this.penalty); if (c) { const F = this.field, all = this.time + this.penalty; if (F.length) { const at = F.map(d => d.at[c.index]), i = at.indexOf(Math.min(...at)), place = rankOf(all, at), own = i < 0 ? 0 : all - at[i]; this.hud.place(place, F.length + 1); if (c.index < SECTORS - 1) this.hud.standing(c, place, own, this.ui.who(F[i].driver)); } this.gains.push({ time: c.time, gain: c.gain }); if (c.index < SECTORS - 1 && !F.length) this.hud.crossing(c); } if (this.s >= this.way.data.finishS) this.finish();
    }
  }
  /** After the finish nobody holds the wheel: keep to the road, stop, and stand still with the engine idling, whatever keys are down. */
  private rollOut(car: Sim['car']): void { const i = car.input, rolling = car.speed > 1.2; this.auto.update(DT); i.throttle = this.finale ? 0.45 : 0; i.brake = rolling && !this.finale ? 0.85 : 0; i.handbrake = rolling ? 0 : 1; if (!rolling) i.steer = 0; }
  finish(): void {
    const N0 = this.setups.now(this.choice.car, roadOf(this.on)), setup = N0.usual ? '' : !N0.open || N0.own ? N0.stem : N0.name.endsWith('changed') ? 'Own setup' : N0.name.replace(/ tyres$/, ''), tyres: 'rally' | 'street' = N0.tune.tyres ? 'street' : 'rally', t = this.time + this.penalty, at = Date.now(), { record, before } = this.sectors.finish(t, { night: this.choice.night, at, penalty: this.penalty, tyres, ...(setup ? { setup } : {}) }), pen = this.penalty ? `Includes ${this.penalty} s penalty for ${this.penalty / LIMIT.penalty} ${this.penalty > LIMIT.penalty ? 'returns' : 'return'} to the road. ` : '', how = record ? (before ? `New best time, ${signed(t - before)}` : 'First time set') : `${signed(t - before!)} to your best, ${clock(before!)}`, D = this.way.data, R = this.run; const run = this.recorder.finish({ ...this.choice, key: this.key(), total: t, penalty: this.penalty, sectors: [...this.sectors.done], at, version: 1, event: this.ui.event, ...(setup ? { setup: { name: setup, tune: N0.tune } } : {}) });
    this.recorder.clear(); // The finished run owns its channels, including while the save is pending.
    this.ui.placed(null); if (params.has('test')) void this.vault.keep(run); else void this.cloud.drove(run, q => { if (run.info.at === this.lately) this.ui.placed(q); }).catch(e => console.error('Run not kept', e)); this.lately = at;
    this.state = 'finished'; this.input.release(); this.hud.warn(''); this.hud.message(clock(t), pen + how); const N = 160, at0 = (i: number) => D.startS + (D.finishS - D.startS) * i / (N - 1), curve = (q: Replay): number[] => { const v = Array.from({ length: N }, (_, i) => q.speedAt(at0(i))); return v.map((x, i) => (Math.max(0, v[Math.max(0, i - 1)]) + 2 * Math.max(0, x) + Math.max(0, v[Math.min(N - 1, i + 1)])) / 4); }, r: Result = { stage: this.on, dir: this.choice.dir, car: this.choice.car, night: this.choice.night, speed: run.n > 2 ? curve(new Replay(run)) : [], rival: this.replay ? curve(this.replay) : null, time: t, penalty: this.penalty, before, record, rows: this.table(t, before), top: R.top, jump: R.jump, average: (D.finishS - D.startS) / this.time * 3.6, trees: R.trees }; if (this.field.length) { const C = this.career, n = this.ui.event === 'career' ? C.next : null; r.field = lineUp(this.field, this.car.brand.id, t); this.hud.message(clock(t), `${nth(r.field.find(q => q.id === YOU)!.place)} of ${r.field.length}. ${pen}${how}`); if (n) { C.finish(t); r.weekend = { rally: n.rally, stage: n.stage, stages: C.season!.plan[n.rally].stages.length, last: n.last, after: C.rally(n.rally), given: false }; } }
    this.leaveCar(); this.result = r; this.look.reset(); const c = this.sim.car, end = this.way.place(D.finishS, 0), boxes = this.view.world.scatter.obstacles.filter(o => o.box && Math.hypot(o.x - end.x, o.z - end.z) < 100), clear = (x: number, z: number, y: number) => { let m = Math.min(this.view.clearance(x, z), boxRoom(boxes, x, z, y)); for (const o of this.view.posts) m = Math.min(m, Math.hypot(o.x - x, o.z - z) - 0.12); return m; };
    this.finale = new Finale(this.way, D.finishS, c.speed, this.way.n - 1 - D.finishS, clear, new URLSearchParams(location.search).get('shot') ?? ''); this.view.cameras.shot = (p, vx, vz, dt) => this.finale!.frame(p, vx, vz, dt); this.view.cut(); this.music.enter('finish');
  }
  /** Has not finished a stage yet: the keys stay on the screen. */ private novice = false;
  /** When the last run ended: news about an earlier one come too late. */ private lately = 0;
  private finale: Finale | null = null; private result: Result | null = null;
  /** The show after the finish is over: normal time, the player's own camera. */
  curtain(): void { this.finale = null; this.result = null; this.sound.pace = 1; if (this.view?.cameras) this.view.cameras.shot = null; }
  /** The car in the garage: stands in neutral, and revs when the player is looking at it. */
  private hallTick(dt: number): void {
    const { hall, view } = this, G = view.garage; if (!G.ready) { this.sound.frame(hall, false, 0); return; } /* its pictures are being unpacked: the last one of the stage stands a moment longer */ const i = hall.car.input, here = this.ui.screen === 'car', L = this.input.look; this.engineOn += ((here ? 1 : 0) - this.engineOn) * Math.min(1, dt * 3); if (here || this.ui.screen === 'customs') G.turn(-(here ? L.x : this.input.orbit) * 1.7 - L.mouseX * 0.28, L.y * 0.9 + L.mouseY * 0.16, dt); L.mouseX = L.mouseY = 0;
    this.sound.feed.echo = 2.4; this.sound.feed.rock = 0.85; /* concrete all around */ this.acc += dt; let n = 0; while (this.acc >= DT && n++ < 10) { savePose(hall, this.hallPrev); i.clutch = i.handbrake = 1; i.throttle = here ? this.input.rev : 0; hall.step(); for (const a of hall.car.engine.events.bangs) view.flames.bang(a); this.sound.step(hall); this.acc -= DT; } if (n >= 10) this.acc = 0;
    this.drew = true; view.hall(hall, this.hallPrev, this.acc / DT, dt); this.sound.frame(hall, false, this.engineOn < 0.01 ? 0 : this.engineOn * 0.8); this.ui.rev(hall.car.engine.rpm);
  }
  /** One picture of the stage. */
  picture(dt: number, pace = 1): void { this.drew = true; this.view.wayside.clock.value = this.state === 'countdown' || this.state === 'city' ? Math.min(5, Math.max(0, Math.ceil(this.count))) : 0; this.view.car.setHeat(this.heat.disc.map(t => shine(t)), pipeShine(this.heat.pipe)); const R = this.replay, on = this.state === 'driving' || this.state === 'countdown' || this.state === 'paused' || this.state === 'finished'; this.view.ghost.update(R && on ? R.at(this.time - DT + this.acc) : null, this.view.car.root.position, dt * pace, !!R && this.time < R.length); this.view.frame(this.sim, this.prev, this.acc / DT, dt, { distance: Math.max(0, this.s - this.way.data.startS), time: this.time, s: this.s }, pace); }
  tick(dt: number): void {
    this.input.poll(Math.max(0, dt - this.polled)); this.polled = 0; if (this.state === 'city') { this.city.tick(dt); return; } if (this.state !== 'driving') { this.taste -= dt; this.input.rumble(this.taste > 0 ? { low: 0.34, high: 0.30, left: 0, right: 0 } : null); } if (this.state === 'garage') { this.hallTick(dt); return; } if (this.state === 'staging' || this.state === 'loading') { if (this.hall) this.sound.frame(this.hall, false, 0); return; }
    if (this.state === 'paused' || this.state === 'finished' && !this.finale /* given up: there is no show, the picture stands behind the result */) { this.sound.frame(this.sim, false, 0); if (this.ui.screen === 'graphics') this.picture(dt, 0); /* so that one sees at once what a setting does, and what it costs */ else if (this.still > 0) { this.still--; this.picture(1 / 60); } return; } // otherwise the picture stands, and so does the graphics card
    this.look.update(dt, this.input.look, this.sim.car.speed, this.view.cameras.mode === 'bonnet'); this.view.cameras.lookYaw = this.look.yaw; this.view.cameras.lookPitch = this.look.pitch;
    const E = this.finale; let pace = 1; if (E) {
      E.update(dt); pace = E.pace; this.sound.pace = Math.max(0.12, pace); if (E.done && this.result) { const r = this.result; this.result = null; this.hud.message(''); this.hud.show(false); this.ui.finish(r); }
      if (E.still) { this.sound.frame(this.sim, false, 0); if (this.still > 0) { this.still--; this.picture(1 / 60, 0); } return; } // the picture behind the result stands
    }
    this.acc += dt * pace; let n = 0; while (this.acc >= DT && n++ < 10) { this.step(); this.acc -= DT; } if (n >= 10) this.acc = 0;
    const car = this.sim.car; this.picture(dt, pace); this.sound.people?.hear(this.view.crowd.life, this.view.crowd.places, this.view.camera.matrixWorld.elements); this.sound.frame(this.sim, false, E ? E.done ? 0.35 * (1 - (E.t - 5) / 4) : 0.8 : 1); const L = this.way.data;
    const pedals = this.state === 'demo' || this.state === 'finished' ? car.input : this.control;
    this.hud.update({ nitrous: car.p.nitrous ? car.nitrous : undefined, spraying: car.spraying, time: this.time + this.penalty, kmh: Math.abs(car.speedForward) * 3.6, gear: car.targetGear, rpm: car.engine.rpm, boost: car.engine.boost, throttle: pedals.throttle, brake: pedals.brake, clutch: car.clutchPedal > 0.5, launch: this.state === 'countdown' ? [car.engine.p.launch * 0.93, car.engine.p.launch * 1.09] : null, dt, progress: Math.max(0, Math.min(1, (this.s - L.startS) / (L.finishS - L.startS))), s: this.s, notes: L.notes, assist: `${this.novice && this.state === 'driving' ? `${this.ui.lesson}\n` : ''}${car.autoShift ? 'Automatic' : 'Manual'} gearbox. Driving help: ${this.ui.settings.v.help}${this.sound.ctx && this.sound.ctx.state === 'suspended' ? '. Click or press a key once for sound' : ''}`, best: this.state === 'demo' ? 0 : this.sectors.saved.best?.total ?? 0, penalty: this.penalty });
    if (this.state !== 'demo') this.hud.sectors(this.gains, this.sectors.rival, SECTORS); const g = this.state === 'driving' ? this.replay?.timeAt(this.s) ?? null : null; this.hud.gap(g === null ? null : this.time + this.penalty - g);
    this.input.rumble(this.state === 'driving' && !this.back.active ? this.rumble.update(this.sim, dt) : null);
  }
  /** A picture has been drawn in this round. */ drew = false; private beat = 0; /** When the numbers of the music and graphics pages were last brought up to date. */ private told = 0; /** Seconds the controller has been asked for already since the last picture. */ private polled = 0;
  /** Ignore time spent in another tab without discarding every frame on a slow GPU. */
  private interrupted = false;
  loop = (now: number): void => { try { this.round(now); } catch (e) { this.crash(e); } };
  private round(now: number): void {
    if (this.lost) return;
    const G = this.view.governor, raw = (now - this.last) / 1000, gap = (now - this.beat) / 1000, calm = this.state === 'garage' && this.ui.screen !== 'car' && this.ui.screen !== 'customs' && this.ui.screen !== 'graphics'; G.tick(gap); this.beat = now; if (!G.due(raw, calm, calm && this.view.garage.still)) { if (calm) { this.input.poll(gap); this.polled += gap; } /* a controller is asked at every refresh, so no press waits for a picture */ requestAnimationFrame(this.loop); return; } this.last = now; const dt = Math.min(0.1, Math.max(0.0005, raw)); if (this.bench) this.view.detail = this.bench.detail; const t0 = performance.now(); this.drew = false; this.tick(dt); if ((this.ui.screen === 'music' || this.ui.screen === 'graphics') && now - this.told > 220) { this.told = now; this.ui.refresh(); } if (this.count1++ % 90 === 0) G.limits.floor = floorFor(G.refresh, this.ui.settings.v.gAim, Number(this.ui.settings.v.gBeat)); /* known only after a while, and another one on another screen */ const busy = performance.now() - t0; this.busy += (busy - this.busy) * 0.08; if (this.drew && this.state !== 'staging') this.view.pace(raw, this.busy / 1000); this.observe();
    const sample = !this.interrupted && !document.hidden; this.interrupted = false;
    if (sample) this.bench?.frame(raw, busy);
    if (sample && this.trial && this.state === 'demo' && this.trial.frame(raw, this.view.clock.ms, busy)) void this.judge(this.trial).catch(e => { console.error(e); this.home(); }); this.frames.push(raw); if (this.frames.length > 60) this.frames.shift();
    const show = params.has('fps') ? 'all' : this.ui.settings.v.gShow; if (show !== 'off' && !this.bench && !this.ui.open && now - this.said > 200) { this.said = now; const a = this.frames.reduce((x, y) => x + y, 0) / this.frames.length, i = this.view.renderer.info, V = this.view, ease = V.eased; this.hud.fps(show === 'rate' ? `${(1 / a).toFixed(0)} fps` : `${(1 / a).toFixed(0)} fps  ${(a * 1000).toFixed(1)} ms\n${V.backend}  scale ${V.scaleNow.toFixed(2)}${V.clock.ms ? `  graphics card ${V.clock.ms.toFixed(1)} ms` : ''}  processor ${this.busy.toFixed(1)} ms\n${i.render.drawCalls} draws  ${(i.render.triangles / 1e6).toFixed(2)} M triangles${ease > 0.01 ? `\nadaptive graphics ${Math.round(ease * 100)} %` : ''}`); }
    requestAnimationFrame(this.loop);
  }
  /** The processor's work on a picture in ms, smoothed. */ private busy = 0; private count1 = 0; private said = 0;
  /** For the graphics page: what it costs right now, or on the road if none is there. */
  private meter(): Meter {
    const V = this.view, S = this.ui.settings, v = S.v, G = V.governor, live = this.state === 'paused', c = V.renderer.domElement, s = V.scaleNow, a = this.frames.reduce((x, y) => x + y, 0) / Math.max(1, this.frames.length), w = this.wish(), land = this.on && live ? this.ground(this.stage.land, this.choice.night) : this.land;
    return { live, fps: a ? 1 / a : 0, card: V.clock.ms, processor: this.busy, aim: G.aim * 1000, w: Math.round(c.width * (live ? s : Number(v.gMost))), h: Math.round(c.height * (live ? s : Number(v.gMost))), canvas: [c.width, c.height], glass: this.glass, refresh: G.refresh, ease: live ? V.eased : 0, road: expect(this.known.speed(land), v, w.screen, w.refresh, w.beat), sure: this.known.measured(land), machine: this.machine, level: RUNGS[Number(v.gLevel)].name };
  }
  startBench(): void { this.ui.hide(); this.hud.show(true); this.input.menu = false; this.place(this.way.data.startS, 0); this.state = 'demo'; this.view.dynamic = !params.has('fixed'); this.bench = new Bench(this, Number(params.get('bench')) || 100, !params.has('short')); }
  start(): void { this.last = performance.now(); requestAnimationFrame(this.loop); }
  setCamera(m: CameraMode): void { this.view.cameras.set(m); }
}

const game = new Game(), W = window as unknown as { game: Game; ready: boolean; failed: string }; W.game = game;
game.load().then(async () => {
  if (game.state === 'ready') { game.ui.hide(); if (!game.manualLoop) for (let i = 0; i < 4; i++) { game.tick(1 / 60); await frame(); } } if (!game.manualLoop) game.start(); if (params.has('bench')) game.startBench(); W.ready = true;
}).catch(e => { console.error(e); game.ui.fail(`The game could not start: ${e instanceof Error ? e.message : e}`); W.failed = String(e?.stack ?? e); });
export type { Game };
