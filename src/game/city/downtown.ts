import { Passing } from '../../audio/passing.ts';
import type { Den } from '../../city/blocks.ts';
import { Book, courseOf, DENS, hang } from '../../city/book.ts';
import { bodyOf, type Clash } from '../../city/bump.ts';
import { aimFor, type Aim, Contest, slippery, type Word } from '../../city/contest.ts';
import { closures, type Course, LEAD, Rounds, type Shared } from '../../city/course.ts';
import { type Meet, passed, quarterOf, starsFor, type Trap } from '../../city/events.ts';
import { along } from '../../city/net.ts';
import { field, jostle, Rival } from '../../city/rivals.ts';
import { closest, route } from '../../city/route.ts';
import type { CityGround } from '../../city/land.ts';
import { Traffic } from '../../city/traffic.ts';
import { DT, type Obstacle, Sim } from '../../physics/sim.ts';
import type { CarPhysics } from '../../physics/vehicle.ts';
import type { City } from '../../render/city/city.ts';
import { Cars } from '../../render/city/cars.ts';
import { blocks, Props } from '../../render/city/props.ts';
import { finished } from '../../render/hardware.ts';
import { Pack, type Seen } from '../../render/pack.ts';
import { U } from '../../render/shared.ts';
import { savePose } from '../../render/view.ts';
import { aidsFrom, PRESETS } from '../aids.ts';
import { AutoDriver } from '../autodriver.ts';
import { appearance } from '../customs.ts';
import { carOf, STREET_CARS } from '../cars.ts';
import { nth } from '../career/field.ts';
import { Return } from '../limits.ts';
import type { Game } from '../main.ts';
import { clock } from '../run.ts';
import type { Way } from '../stage.ts';
import { roadOf, stageOf } from '../stages.ts';
import type { gameStorage } from '../storage.ts';
import { tuned } from '../tuning.ts';
import { cardOf, goals } from '../ui/cards.ts';
import { CityMap, type Mark } from './map.ts';
import { CityHud, keys, list, rhomb, SAY, Screens, starry, TINT } from './screens.ts';

const frame = (): Promise<unknown> => new Promise(r => requestAnimationFrame(r));
/** Metres from its sign at which an event or a garage is offered. */
const NEAR = 15;
type Mode = 'off' | 'load' | 'roam' | 'event' | 'over';
type Spot = { x: number; y: number; z: number; yaw: number };
const points = (n: number): string => Math.round(n).toLocaleString('en-US');
const km = (m: number): string => `${(m / 1000).toFixed(1)} km`;
/** A stage as a way for the rules of the city. */
const alone = (w: Way): Shared => { const v = Object.create(w) as Shared; v.hint = -1; v.view = () => alone(w); return v; };

/** The open city: driving about in it, the ten events and ten cameras that hang on its map, and every one of these events from the grid to the result. */
export class Downtown {
  readonly book: Book; readonly map: CityMap; readonly screens = new Screens(); readonly hud = new CityHud(); mode: Mode = 'off'; /** A page lies over the picture. */ page: '' | 'pause' | 'map' | 'end' | 'aside' = '';
  contest: Contest | null = null; meet: Meet | null = null; private city!: City; private props!: Props; private pack = new Pack(); private traffic: Traffic; private cars!: Cars; private ground!: CityGround; private away = false; private courses = new Map<string, Course>(); private aims = new Map<string, Aim>(); private passing: Passing | null = null;
  private offer: { meet: Meet } | { den: Den } | null = null; private target: { x: number; z: number; name: string; key: string } | null = null; private line: Float32Array | null = null; private back = new Return(); private tick10 = 0; private shown = 0; private was = [0, 0, 0]; private wrong = 0; private upside = 0; private over = 0; private driver: AutoDriver | null = null; private fresh = false; private name = ''; private slow = 0; private started = ''; private still = 0; private lost = false; private gate = 0;
  constructor(private g: Game, store: ReturnType<typeof gameStorage>) {
    let worker: Worker | null = null; this.book = new Book(store, (seed, trapSeed) => new Promise((ok, no) => { try { worker ??= new Worker(new URL('../../city/book.worker.ts', import.meta.url), { type: 'module' }); } catch { ok(hang(this.book.net, seed, trapSeed)); return; } worker.onmessage = (e: MessageEvent<{ done?: ReturnType<typeof hang>; error?: string }>) => { if (e.data.done) ok(e.data.done); else no(new Error(e.data.error)); }; worker.onerror = e => { worker = null; console.warn('The worker for events stopped', e.message); ok(hang(this.book.net, seed, trapSeed)); }; worker.postMessage({ seed, trapSeed }); }));
    this.map = new CityMap(this.book.net); this.traffic = new Traffic(this.book.net); const S = this.screens; S.sound = k => g.sound.click(k); S.onDo = d => this.act(d); S.onLook = d => { if (this.page === 'map') this.light(S.root, d); }; S.onBack = () => { if (this.page === 'end') this.act('on'); else this.act('resume'); };
  }

  // ---- What the garage shows of it ----
  /** Everything on the map, events first. */
  private marks(all = true): Mark[] { const N = this.book.now; return [...this.book.meets.map((m, i): Mark => ({ kind: m.kind, x: m.x, z: m.z, done: N.won[i], pin: true })), ...DENS.map((d): Mark => ({ kind: 'den', x: d.x, z: d.z })), ...(all ? this.book.traps.map((t, i): Mark => ({ kind: 'trap', x: t.x, z: t.z, stars: N.stars[i] })) : [])]; }
  /** The list of the ten events beside the map. In the garage they can be driven at once, out in the city it sets the way there. */
  pageHtml(inside: boolean): string {
    const B = this.book, N = B.now, row = (m: Meet, i: number): string => `<button class="ev" data-do="meet ${i}" style="--e:${TINT[m.kind]}">${rhomb(m.kind, N.won[i])}<b>${m.name}</b><small>${this.about(m)}</small>${N.won[i] ? '<u>Won</u>' : ''}</button>`;
    return `<div class="citymap"><canvas></canvas><div class="edge"></div></div><div class="citylist"><h1>${inside ? 'The city' : 'Map'}</h1><p class="soft">${B.ready ? `Set ${N.set}: ${B.won} of ${B.meets.length} events won. Speed cameras: ${B.stars} of ${B.traps.length * 3} stars.` : 'Tonight’s events are being drawn.'}</p><div class="scrolls list-ev">${inside ? `<button class="ev out" data-do="out" style="--e:var(--neon)">${rhomb('den')}<b>Drive out</b><small>Open world, from ${DENS[N.den]?.name ?? DENS[0].name}</small></button><button class="ev" data-do="go brands">${rhomb('den')}<b>Change car</b><small>${carOf(this.g.ui.settings.v.streetCar).model}, class ${carOf(this.g.ui.settings.v.streetCar).group}</small></button>` : ''}${B.ready ? B.meets.map(row).join('') : ''}${DENS.map(d => inside ? '' : `<button class="ev" data-do="den ${d.id}" style="--e:${TINT.den}">${rhomb('den')}<b>${d.name}</b><small>Change cars</small></button>`).join('')}${inside ? '' : `<button class="ev" data-do="noway">${rhomb('trap')}<b>No route</b><small>Just drive</small></button>`}</div></div><div class="evcard"></div>`;
  }
  /** What is chosen in the list is lit on the map, with a card about it. `what`: the action of the button. */
  light(root: HTMLElement, what: string): void {
    const c = root.querySelector<HTMLCanvasElement>('.citymap canvas'), e = root.querySelector<HTMLElement>('.evcard'); if (!c || !e) return; const [a, b] = what.split(' '), M = this.marks(), i = a === 'meet' ? Number(b) : a === 'den' ? this.book.meets.length + Number(b) : a === 'out' ? this.book.meets.length + this.book.now.den : -1, inCity = this.mode === 'roam', car = this.g.sim?.car, me = inCity ? { x: car.px, z: car.pz, yaw: Math.atan2(car.F[0], car.F[2]) } : null, m = a === 'meet' ? this.book.meets[i] : null; const list = root.querySelector('.citylist')?.getBoundingClientRect(); this.map.full(c, M, i, me, inCity ? this.line : null, undefined, list && innerWidth > innerHeight ? list.right / innerWidth : 0);
    e.hidden = !m && a !== 'out'; e.style.setProperty('--e', m ? TINT[m.kind] : 'var(--neon)'); e.innerHTML = m ? this.card(m) : `<h2>Open world</h2><p>Drive to the signs in the street to start an event. Fast past a speed camera earns up to three stars. When all ten events are won, or all ten cameras have three stars, ten new ones appear.</p>`;
  }
  /** The little map on the front page. */
  poster(c: HTMLCanvasElement): void { this.map.full(c, this.book.ready ? this.marks(false).filter(m => m.kind !== 'den') : [], -1, null); }
  private about(m: Meet): string { const where = m.venue === 'street' ? quarterOf(m.x, m.z) : stageOf(m.stage!).name; return `${SAY[m.kind]}, ${m.venue === 'street' ? m.course!.loop ? 'street circuit' : 'streets' : m.venue === 'rally' ? 'rally stage' : 'circuit'}, ${where}`; }
  /** Half of what is not in the streets is driven at night. */ private dark(m: Meet): boolean { return m.seed % 2 !== 0; }
  private metres(m: Meet): number { return m.metres ?? cardOf(m.stage!).km * 1000 * (m.laps ?? 1); }
  /** The car an event is driven in: the street car, or on a rally stage the rally car last chosen. */
  private carFor(m: Meet): string { const v = this.g.ui.settings.v; return m.venue === 'rally' ? carOf(v.car).id : carOf(v.streetCar).id; }
  private specFor(m: Meet | null): CarPhysics { const id = m ? this.carFor(m) : carOf(this.g.ui.settings.v.streetCar).id, road = m?.venue === 'rally' ? roadOf(m.stage!) : 'tarmac', s = tuned(carOf(id).physics, this.g.setups.now(id, road).tune); return m?.kind === 'drift' ? slippery(s) : s; }
  private course(m: Meet): Course { const k = `${m.seed}`; let c = this.courses.get(k); if (!c) { if (this.courses.size > 24) this.courses.clear(); this.courses.set(k, c = courseOf(this.book.net, m)); } return c; }
  /** What has to be beaten, with the car as it is set up now. */
  private aim(m: Meet, way?: Way): Aim {
    const s = this.specFor(m), k = `${m.seed} ${JSON.stringify([s.id, s.engine.torque, s.engine.press, s.vehicle.mass, s.vehicle.grip])}`; let a = this.aims.get(k); if (a) return a; if (m.venue === 'street') a = aimFor(m, way ?? this.course(m), s); else if (m.kind === 'time') { const G = goals(cardOf(m.stage!), m.back ? 'back' : 'forward', s.id), [easy, tight] = m.venue === 'circuit' ? [G[1], G[2]] : [G[0], G[1]]; a = { goal: Math.round((easy + (tight - easy) * m.hard) * 10) / 10, gates: null }; } else a = m.kind === 'drift' ? aimFor(m, { data: { startS: 0, finishS: this.metres(m) } } as Way, s) : { goal: 1, gates: null }; if (this.aims.size > 60) this.aims.clear(); this.aims.set(k, a); return a;
  }
  private facts(m: Meet): [string, string][] {
    const a = this.aim(m), c = carOf(this.carFor(m)), best = this.book.now.best[m.id], L = m.course?.laps ?? m.laps ?? 1, out: [string, string][] = [['Distance', `${km(this.metres(m))}${L > 1 ? `, ${L} laps` : ''}`]];
    if (m.kind === 'race') out.push(['Field', `You and 3 others, class ${c.group}`], ['To win', 'Finish first']); else if (m.kind === 'drift') out.push(['Tyres', 'Hard street tyres, little grip'], ['To win', `${points(a.goal)} points`]); else if (m.kind === 'checkpoint') out.push(['Checkpoints', `${a.gates!.list.length - 1} and the finish`], ['On the clock', `${a.gates!.first} s, more at every gate`]); else out.push(['Time to beat', clock(a.goal)]);
    out.push(['Your car', `${c.model}${m.venue === 'rally' ? ' (rally car)' : ''}`]); if (best !== null && best !== undefined) out.push(['Your best', m.kind === 'drift' ? `${points(best)} points` : clock(best)]); return out;
  }
  private card(m: Meet): string { return `<div class="head">${rhomb(m.kind)}${SAY[m.kind]}</div><h2>${m.name}</h2><p>${m.venue === 'street' ? `${quarterOf(m.x, m.z)}, ${this.book.net.roads[m.road].name}` : `${stageOf(m.stage!).name}, ${m.venue === 'rally' ? 'rally stage' : 'circuit'} ${this.dark(m) ? 'at night' : 'by day'}`}</p><dl class="facts2">${this.facts(m).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`; }

  // ---- In and out ----
  get driving(): boolean { return (this.mode === 'roam' || this.mode === 'event') && !this.page; }
  /** Out of the garage: to drive about, or straight to an event. */
  async open(what: string): Promise<void> {
    if (this.mode !== 'off') return; const [a, b] = what.split(' '); this.fresh = true; await this.book.turn(); if (a === 'meet') { await this.begin(this.book.meets[Number(b)]); return; }
    await this.enter(); await this.outfit(null); const d = this.dens[this.book.now.den] ?? this.dens[0]; this.set(this.kerb(d.road, d.s, d.side)); await this.warm(); this.roam(); this.quiet = 6; this.hud.toast(`<b>${d.name}</b>Drive to a sign to start its event. ${this.g.input.padName ? 'Left stick' : 'Tab'} opens the map`, 5);
  }
  private get dens(): Den[] { return this.city.town.dens; }
  /** A place at the side of a road, looking the way one drives there: on the left. */
  private kerb(road: number, s: number, side: 1 | -1): Spot { const r = this.book.net.roads[road], p = along(r, s, side * Math.max(1.6, r.half - 2.2)); return { x: p.x, y: p.y, z: p.z, yaw: p.yaw + (side > 0 ? 0 : Math.PI) }; }
  /** The wheel is out of the player's hands while something is brought. */
  private hold(): void { const g = this.g; this.mode = 'load'; this.page = ''; g.state = 'city'; g.leaveCar(); g.track.stop(); g.curtain(); g.hud.message(''); g.hud.warn(''); g.input.rumble(null); this.back.cancel(); this.offer = null; this.hud.clear(); }
  /** The city on the screen. The first time it has to be built. */
  private async enter(): Promise<void> {
    const g = this.g, S = this.screens; this.hold(); g.ui.hide(); g.hud.show(false); g.hud.fade(0); S.loading('The city', 'Switching on the lights', 0.02); await frame(); await frame();
    this.city = await g.view.openCity(p => S.loading('The city', ['Paving the streets', 'Putting up the signs', 'Wetting the asphalt', 'Switching on the lights'][Math.min(3, Math.floor(p * 4))], 0.05 + p * 0.65)); if (!this.props) { this.props = new Props(this.city.maps, this.city.atlas); this.cars = new Cars(this.city.maps, this.traffic.most); this.city.scene.add(this.props.group, this.cars.group); this.passing = new Passing(this.city.town.posts.map(p => ({ x: p.x, z: p.z, size: 0.5 }))); }
    S.loading('The city', 'Hanging up tonight’s events', 0.75); await frame(); await this.book.turn(); for (const m of this.book.meets) if (m.course) { this.aim(m); await frame(); } this.ground ??= this.city.ground(); this.pack.group.removeFromParent(); this.city.scene.add(this.pack.group); this.pack.night.value = 1; g.view.night.gala = 1; this.away = false; g.sound.feed.place = null; g.sound.feed.passing = this.passing!; this.signs();
  }
  private signs(): void { if (!this.props || !this.book.ready) return; const N = this.book.now, net = this.book.net; this.props.signs(this.book.meets.filter((_, i) => !N.won[i]), this.dens, this.book.traps.flatMap((t, i) => N.stars[i] < 3 ? [{ ...t, stars: N.stars[i], half: net.roads[t.road].half }] : [])); }
  /** The car for the city or a street event, with what stands in its way. */
  private async outfit(m: Meet | null, more: Obstacle[] = []): Promise<Obstacle[]> {
    const g = this.g, spec = this.specFor(m), id = carOf(g.ui.settings.v.streetCar).id, all = more.length ? [...this.city.town.obstacles, ...more] : this.city.town.obstacles; g.choice = { ...g.choice, car: id }; const sim = await Sim.create(this.ground, { obstacles: all, car: spec }), old = g.sim; g.sim = sim; g.laid = ''; old?.world.free(); await g.view.loadCar(sim.car); g.paint(); this.settle(); g.view.place('city'); return all;
  }
  /** Gearbox, dial and driving help for the car that has just been brought. */
  private settle(): void { const g = this.g, c = carOf(g.choice.car), p = g.sim.car.spec.engine.press; g.sim.car.autoShift = g.ui.settings.v.gearbox !== 'manual'; g.hud.car(p && c.street ? { ...c, gauge: { ...c.gauge, boost: Math.ceil((Math.max(...p) - 1) * 2) / 2 } } : c); g.hud.circuit(undefined, 'forward'); g.feel(g.ui.settings.v.feel); g.heat.clear(); g.rumble.clear(); U.dirt.value = 0.05; U.wet.value = 0; U.salt.value = 0; }
  private set(p: Spot, v = 0): void { const g = this.g, c = g.sim.car; if (!this.away) { this.ground.follow({ py: p.y + 0.4 } as never); this.city.floor.level = p.y + 0.4; } c.reset(p.x, p.z, p.yaw, v, v > 9 ? 2 : 1); savePose(g.sim, g.prev); this.was = [c.px, c.py, c.pz]; g.view.cameras.reset(); g.view.cut(); g.control.reset(); g.look.reset(); this.upside = this.wrong = 0; g.acc = 0; }
  /** Draws a few pictures behind the loading page, so that no program is made while driving. */
  private async warm(): Promise<void> { const g = this.g; await g.view.fetched; if (this.away) g.view.warmStage(); else g.view.warmCity(); for (let i = 0; i < 6; i++) { this.picture(1 / 60); await frame(); } await finished(g.view.renderer.backend as Parameters<typeof finished>[0]); g.view.clock.clear(); }
  /** Hands over the wheel. */
  private wheel(mode: 'roam' | 'event'): void { const g = this.g; this.mode = mode; this.page = ''; this.screens.hide(); g.ui.hide(); g.hud.show(true); this.hud.show(true); this.hud.root.parentElement!.classList.toggle('away', this.away); g.hud.fade(0); g.input.release(); g.input.menu = false; g.music.enter('drive'); g.capture(); g.wake(); }
  private roam(): void { this.g.control.aids = aidsFrom(this.g.ui.settings.v); this.contest?.free(); this.contest = null; this.meet = null; this.pack.set([]); this.props.course(null, [], [], '#fff'); this.props.bare(false); this.signs(); this.hud.clear(); this.hud.tint(null); this.driver = null; this.name = ''; const c = this.g.sim.car; this.traffic.clear(); this.traffic.update(DT, c.px, c.pz, [bodyOf(c)], true); this.wheel('roam'); }
  /** Back to the garage, to one of its screens. */
  quit(to: Parameters<Game['home']>[0]): void { const g = this.g; this.contest?.free(); this.contest = null; this.meet = null; if (g.sim) this.engines(0); this.pack.clear(); this.pack.group.removeFromParent(); this.mode = 'off'; this.page = ''; this.line = null; this.target = null; this.screens.hide(); this.hud.clear(); this.hud.show(false); g.tweak = null; g.view.night.gala = 1; g.sound.feed.place = null; g.input.rumble(null); this.props?.course(null, [], [], '#fff'); g.home(to); }

  // ---- Events ----
  private async begin(m: Meet): Promise<void> {
    const g = this.g, first = this.mode === 'off', indoors = first || this.away || !this.city; try {
      this.hold(); this.screens.hide(); if (!indoors) { for (let i = 1; i <= 7; i++) { g.hud.fade(i / 7); await frame(); } } this.contest?.free(); this.contest = null; this.pack.set([]); this.started = first ? 'garage' : this.started; this.meet = m;
      const c = m.venue === 'street' ? await this.street(m, indoors) : await this.track(m); this.contest = c; c.ready(); this.set(c.grid); if (!this.away) { this.props.bare(true); } this.seen(); await this.warm(); this.set(c.grid); g.control.aids = m.kind === 'drift' && g.ui.settings.v.help === 'full' ? { ...PRESETS.slides } : aidsFrom(g.ui.settings.v); /* full help would hold every slide back */ this.driver = null; this.over = 0; this.gate = -1; this.lost = false; this.hud.clear(); this.hud.tint(m.kind); this.hud.put('.kind', `${rhomb(m.kind)}${m.name}`); this.hud.set('.job', 'on', true); this.hud.set('.slide', 'on', m.kind === 'drift'); this.wheel('event');
    } catch (e) { console.error('Event not started', e); this.mode = 'off'; this.quit('city'); g.ui.loadNotice('This event'); }
  }
  /** An event in the streets of the city: side streets shut, gates up, the others on the grid. */
  private async street(m: Meet, indoors: boolean): Promise<Contest> {
    if (indoors) await this.enter(); const net = this.book.net, course = this.course(m), way = course.view() as unknown as Shared, shut = closures(net, course), all = await this.outfit(m, blocks(shut)), aim = this.aim(m), R = m.kind === 'race' ? await this.others(m, way, all) : [];
    this.props.course(course, shut, aim.gates ? aim.gates.list.slice(0, -1).map(q => q.s) : [], TINT[m.kind]); return new Contest(m, way, aim, R, course.laps || 1);
  }
  /** An event on a circuit or a rally stage. The city is left for it. */
  private async track(m: Meet): Promise<Contest> {
    const g = this.g, id = m.stage!; this.hold(); this.screens.hide(); this.hud.show(false); g.hud.show(false); g.choice = { stage: id, dir: m.back ? 'back' : 'forward', car: this.carFor(m), night: this.dark(m) }; g.ui.loading(id, '', false); await frame(); await frame(); g.tweak = m.kind === 'drift' ? slippery : null; g.laid = ''; await g.build(id); await g.lay(); g.hud.fade(0); this.away = true; this.pack.group.removeFromParent(); g.view.scene.add(this.pack.group); this.pack.night.value = g.choice.night ? 1 : 0; g.view.night.gala = m.venue === 'circuit' ? 18 : 1;
    const L = m.laps ?? 1, way: Shared = m.venue === 'circuit' ? new Rounds(g.way, L) as unknown as Shared : alone(g.way), R = m.kind === 'race' ? await this.others(m, way, g.obstacles) : []; this.settle(); g.hud.circuit(g.way.data.circuit, g.choice.dir); return new Contest(m, way, this.aim(m), R, L);
  }
  private async others(m: Meet, way: Shared, all: Obstacle[]): Promise<Rival[]> {
    const own = carOf(this.carFor(m)), F = field(own, STREET_CARS, m.seed + this.book.now.set), out: Rival[] = []; for (const [i, f] of F.entries()) { const ground = this.away ? this.g.stage : this.city.ground(); out.push(await Rival.make(f.id, f.name, tuned(carOf(f.id).physics, { tyres: 1 }), ground, all, way, 0.79 + 0.11 * m.hard + (2 - i) * 0.018, i, this.away ? null : c => (ground as CityGround).follow(c as never))); }
    for (const r of out) r.line_up(); this.g.sound.rivals?.load(out.map(r => r.car.spec.id)); await this.pack.load(out.map((r, i) => ({ car: r.car, look: this.dress(m.seed + i * 977) }))); return out;
  }
  /** Rivals do not drive about in factory paint. */
  private dress(seed: number): ReturnType<typeof appearance> { const ink = ['#c8102e', '#f2f2f2', '#101114', '#1f4fd8', '#f7b500', '#5c1f9e', '#0e8a5f', '#ff5a1f', '#7d8790', '#13b5c9'], neon = ['#ff2d55', '#00e5ff', '#7dff3f', '#b56bff', '#ff9d00', '#3f6bff'], n = (k: number): number => Math.floor(Math.abs(Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453)) ; return appearance({ paint: ink[n(1) % ink.length], neon: neon[n(2) % neon.length], underglow: n(3) % 3 ? 1 : 0 } as never); }
  /** Over: what it was worth, and what that changes on the map. */
  private finish(): void {
    const g = this.g, c = this.contest!, m = this.meet!, fig = c.figure, all = this.book.ledger.event(m.id, c.won, c.won || m.kind !== 'checkpoint' ? fig : null, m.kind !== 'drift'); this.mode = 'over'; this.over = 0; this.driver = new AutoDriver(c.way.view(), g.sim.car, 0.6); g.input.release(); g.input.menu = true; this.back.cancel(); g.hud.fade(0); g.hud.warn(''); this.hud.put('.clockdown', '');
    const word = m.kind === 'race' ? nth(c.place) : c.won ? m.kind === 'drift' ? `${points(c.drift!.total)} points` : clock(c.time) : m.kind === 'checkpoint' ? 'Time’s up' : m.kind === 'drift' ? `${points(c.drift!.total)} points` : clock(c.time); g.hud.message(word, c.won ? 'Event won' : 'Not this time'); g.music.enter('finish'); this.lost = all; if (all) void this.book.turn().then(() => this.signs()).catch(e => console.error('No new events', e)); else this.signs();
  }
  private result(): void {
    const g = this.g, c = this.contest!, m = this.meet!, N = this.book.now, me = { name: 'You', car: g.choice.car }, rows = m.kind === 'race' ? c.standing(me).map((r, i) => `<tr class="${r.me ? 'me' : ''}"><td>${i + 1}</td><td>${r.name}</td><td>${carOf(r.car).model}</td><td>${r.guess ? '+' : ''}${r.guess ? (r.time - c.time).toFixed(1) + ' s' : clock(r.time)}</td></tr>`).join('') : '', line = (a: string, b: string): string => `<tr><td>${a}</td><td>${b}</td></tr>`;
    const D = c.drift, table = rows || (D ? line('Points', points(D.total)) + line('To beat', points(c.aim.goal)) + line('Best slide', points(D.best)) + line('Steepest angle', `${Math.round(c.steepest)}°`) : c.clock ? line('Checkpoints', `${Math.min(c.clock.next, c.clock.list.length)} of ${c.clock.list.length}`) + (c.won ? line('Time left', `${c.clock.left.toFixed(1)} s`) + line('Total time', clock(c.time)) : line('Metres to the finish', points(Math.max(0, c.way.data.finishS - c.s)))) : line('Your time', clock(c.time)) + line('To beat', clock(c.aim.goal))) + line('Top speed', `${Math.round(c.top)} km/h`), head = c.won ? m.kind === 'race' ? 'First place' : 'Event won' : m.kind === 'race' ? nth(c.place) : 'Not this time', set = this.lost ? '<p class="new">All ten events won. Ten new ones hang on the map.</p>' : c.won ? `<p>${this.book.won} of ${N.won.length} events of this set won.</p>` : '<p>The event stays on the map. Try again whenever you like.</p>';
    this.page = 'end'; g.hud.message(''); this.hud.show(false); g.hud.show(false); document.body.classList.remove('driving'); g.leaveCar(); const again: [string, string][] = this.lost ? [] : [['again', c.won ? 'Drive it again' : 'Try again']], on: [string, string] = ['on', 'Open world']; this.screens.show('end', `<div class="end"></div><div class="endpage"><div class="kind">${rhomb(m.kind)}${SAY[m.kind]}, ${m.name}</div><h1 class="${c.won ? 'won' : 'lost'}">${head}</h1><table>${table}</table>${set}${list((c.won ? [on, ...again] : [...again, on]).concat([['garage', 'Garage']]).map(([d, n]) => ({ do: d, name: n })))}</div>`);
  }
  /** From a result, or out of an event given up, back to driving about. */
  private async leaveEvent(): Promise<void> {
    const g = this.g, m = this.meet!, c = this.contest, here = !this.away && c ? c.way.place(Math.max(c.way.data.startS, Math.min(c.way.n - 40, c.s)), 0) : null; g.tweak = null; if (this.away) await this.enter(); else { this.hold(); this.screens.hide(); for (let i = 1; i <= 6; i++) { g.hud.fade(i / 6); await frame(); } }
    this.contest?.free(); this.contest = null; this.pack.set([]); await this.outfit(null); const r = this.book.net.roads[m.road]; this.set(here ?? this.kerb(m.road, Math.max(20, Math.min(r.len - 20, m.s)), 1)); this.props.course(null, [], [], '#fff'); if (this.away || !here) await this.warm(); this.roam();
  }

  // ---- Pages and keys ----
  private act(d: string): void {
    const g = this.g, [a, b] = d.split(' '), bring = (p: Promise<void>): void => { void p.catch(e => g.crash(e)); };
    if (a === 'resume') { if (performance.now() - g.lockLost < 400) return; if (this.mode === 'roam' || this.mode === 'event') this.wheel(this.mode); } else if (a === 'on' || a === 'giveup') bring(this.leaveEvent()); else if (a === 'again') { if (this.meet) bring(this.begin(this.meet)); } else if (a === 'garage') this.quit('city'); else if (a === 'map') this.openMap(); else if (a === 'options' || a === 'music' || a === 'controls') { this.page = 'aside'; this.screens.hide(); g.ui.aside(a, () => this.pause()); }
    else if (a === 'meet' || a === 'den' || a === 'noway') { const q = a === 'meet' ? this.book.meets[Number(b)] : a === 'den' ? DENS[Number(b)] : null; this.target = q ? { x: q.x, z: q.z, name: q.name, key: d } : null; this.line = null; this.guide(); this.wheel('roam'); }
  }
  /** Stops the world. */
  private freeze(page: 'pause' | 'map'): void { const g = this.g; this.page = page; this.still = 2; g.leaveCar(); g.hud.show(false); g.input.rumble(null); document.body.classList.remove('driving'); g.music.enter('pause'); }
  pause(): void { const c = this.contest, m = this.meet; this.freeze('pause'); this.screens.show('pause', `<div class="end"></div><div class="endpage"><div class="kind">${m ? `${rhomb(m.kind)}${SAY[m.kind]}, ${m.name}` : quarterOf(this.g.sim.car.px, this.g.sim.car.pz)}</div><h1>Paused</h1>${m && c ? `<p>${this.wants(m, c.aim)}</p>` : `<p>${this.book.won} of ${this.book.meets.length} events won, ${this.book.stars} of ${this.book.traps.length * 3} stars from speed cameras.</p>`}${list([{ do: 'resume', name: 'Continue' }, ...(c ? [{ do: 'again', name: 'Start over' }, { do: 'giveup', name: 'Leave the event', small: 'Back to the open world' }] : [{ do: 'map', name: 'Map' }]), { do: 'options', name: 'Options' }, { do: 'music', name: 'Music' }, { do: 'controls', name: 'Controls' }, { do: 'garage', name: 'Garage' }])}</div>`); }
  private wants(m: Meet, a: Aim): string { return m.kind === 'race' ? 'Finish first of four.' : m.kind === 'drift' ? `Score ${points(a.goal)} points by sliding. A hit loses the slide.` : m.kind === 'checkpoint' ? 'Reach every checkpoint before the clock runs out.' : `Finish in ${clock(a.goal)}.`; }
  private openMap(): void { this.freeze('map'); this.guide(); this.screens.show('map', this.pageHtml(false) + keys([['Enter', 'Set the route'], ['Esc', 'Back']]), this.target?.key ?? ''); this.light(this.screens.root, this.screens.at); }
  action(a: string): void {
    const g = this.g, car = g.sim?.car; if (a.startsWith('menu')) { if (g.ui.open) g.ui.nav(a); else if (this.page && !(a === 'menu-back' && performance.now() - g.lockLost < 400)) this.screens.nav(a); return; } if (!car || !this.driving) return;
    if (a === 'pause') this.pause(); else if (a === 'map') { if (this.mode === 'roam') this.openMap(); } else if (a === 'enter') this.take(); else if (a === 'camera') { g.view.cameras.next(); g.view.cut(); g.look.reset(); } else if (a === 'reset') { if (!this.back.active && this.contest?.phase !== 'count') this.back.begin(); } else if (a === 'up' || a === 'down') { if (this.contest?.phase !== 'count') car.shift(a === 'up' ? 1 : -1); } else if (a === 'gearbox') { g.ui.settings.set('gearbox', car.autoShift ? 'manual' : 'auto'); this.hud.toast(`${car.autoShift ? 'Automatic' : 'Manual'} gearbox`, 1.6); } else if (a === 'lamps') U.lamps.value = U.lamps.value ? 0 : 1; else if (a === 'fps') { const l = ['off', 'rate', 'all']; g.ui.settings.set('gShow', l[(l.indexOf(g.ui.settings.v.gShow) + 1) % 3]); } else if (a === 'assist') { const l = ['full', 'slides', 'off'], n = l[(l.indexOf(g.ui.settings.v.help) + 1) % 3]; g.ui.settings.set('help', n); this.hud.toast(`Driving help: ${n}`, 1.6); }
  }
  /** Whether something is offered here, so that a button may mean "yes". */ get offered(): boolean { return !!this.offer && this.driving; }
  private take(): void { const o = this.offer; if (!o || this.mode !== 'roam') return; this.g.sound.click('ok'); if ('meet' in o) { void this.begin(o.meet).catch(e => this.g.crash(e)); return; } this.book.now.den = o.den.id; this.book.ledger.save(); this.quit('car'); }

  // ---- Time ----
  /** One step of physics, for the city as for its events. */
  private step(): void {
    const g = this.g, sim = g.sim, car = sim.car, c = this.contest, count = c?.phase === 'count'; savePose(sim, g.prev); car.input.nitrous = this.mode !== 'over' && !count && g.input.nitrous;
    if (this.mode === 'over') { const i = car.input, roll = car.speed > 1.2; this.driver!.update(DT); i.throttle = 0; i.brake = roll ? 0.55 : 0; i.handbrake = roll ? 0 : 1; if (!roll) i.steer = 0; } else g.control.update(car, g.input.raw, DT, count); if (!this.away) this.ground.follow(car); sim.step(); const words = c?.step(sim) ?? []; let knock = c?.knock ?? null as Clash | null; if (this.mode === 'roam') { const T = this.traffic; T.update(DT, car.px, car.pz, [bodyOf(car)]); jostle([sim], q => { if (!knock || q.speed > knock.speed) knock = q; }, T.bodies, (k, _, q) => T.struck(k, q)); }
    if (knock && knock.speed > 0.4 && (!sim.lastImpact || sim.lastImpact.speed < knock.speed)) sim.lastImpact = { speed: knock.speed, x: knock.x, y: knock.y, z: knock.z, kind: 'wall', side: knock.side, graze: 0.35 }; g.echoes();
    if (c) { for (const w of words) this.hear(w); if (this.away) { g.time = c.time; g.count = count ? c.count : 0; const one = g.way.data; g.s = one.circuit ? (((c.s - LEAD) % one.finishS) + one.finishS) % one.finishS : c.s; } }
    U.dirt.value = Math.min(0.5, U.dirt.value + car.speed * DT * 0.00002); if (this.mode === 'over') { this.over += DT; return; }
    g.hud.fade(this.back.update(DT, () => { const n = car.nitrous; this.set(this.home()); car.nitrous = n; })); this.upside = car.U[1] < 0.3 && !this.back.active ? this.upside + DT : 0; if (this.upside > 1.8) { this.upside = 0; this.back.begin(); } if (this.mode === 'roam') { this.look(car.speedForward * 3.6); this.was[0] = car.px; this.was[1] = car.py; this.was[2] = car.pz; }
  }
  /** Where the car is put back to. */
  private home(): Spot { if (this.contest) return this.contest.back(); const c = this.g.sim.car, q = closest(this.book.net, c.px, c.pz, c.py), r = this.book.net.roads[q.road], s = Math.max(4, Math.min(r.len - 4, q.s)), p = along(r, s, 0), with1 = Math.cos(Math.atan2(c.F[0], c.F[2]) - p.yaw) >= 0; return this.kerb(q.road, s, with1 ? 1 : -1); }
  /** Cameras by the road, and signs one has come to. */
  private look(kmh: number): void {
    const c = this.g.sim.car, now = [c.px, c.py, c.pz], N = this.book.now, net = this.book.net; if (this.book.ready) this.book.traps.forEach((t, i) => { if (N.stars[i] < 3 && Math.abs(t.x - c.px) < 40 && Math.abs(t.z - c.pz) < 40 && passed(t, this.was, now, net.roads[t.road].half)) this.shoot(t, i, Math.abs(kmh)); });
    if (this.tick10++ % 12) return; let o: Downtown['offer'] = null, best = NEAR; for (const [i, m] of this.book.ready ? this.book.meets.entries() : []) { const d = Math.hypot(m.x - c.px, m.z - c.pz); if (d < best && !N.won[i] && Math.abs(m.y - c.py) < 3) { best = d; o = { meet: m }; } } this.quiet = Math.max(0, this.quiet - 0.1); if (!this.quiet) for (const q of this.dens) { const d = Math.hypot(q.x - c.px, q.z - c.pz); if (d < best && Math.abs(q.y - c.py) < 3) { best = d; o = { den: q }; } }
    const key = (q: Downtown['offer']): string => !q ? '' : 'meet' in q ? `m${q.meet.seed}` : `d${q.den.id}`; if (key(o) !== key(this.offer)) { this.offer = o; const pad = this.g.input.padName !== ''; if (o) { const t = 'meet' in o ? TINT[o.meet.kind] : TINT.den, press = (w: string): string => `<div class="press"><em>${pad ? '✚ up' : 'Enter'}</em>${w}</div>`; this.hud.root.style.setProperty('--o', t); this.hud.put('.offer', 'meet' in o ? this.card(o.meet) + press('Start the event') : `<div class="head">${rhomb('den')}Garage</div><h2>${o.den.name}</h2><p>Change cars, tune them, paint them.</p>${press('Drive in')}`); this.g.sound.click('move'); } this.hud.set('.offer', 'on', !!o); }
  }
  private shoot(t: Trap, i: number, kmh: number): void {
    const n = starsFor(t, kmh), v = Math.round(kmh); if (v < 50) return; this.props.strike(t, this.book.net.roads[t.road].half); const had = this.book.now.stars[i], { up, all } = this.book.ledger.flash(i, n, v), next = n < 3 ? `${t.limit[n as 0 | 1 | 2]} km/h for ${['one star', 'two stars', 'three stars'][n]}` : ''; this.hud.toast(`<b>${v} km/h</b>${starry(Math.max(n, had))} &ensp;${t.name}. ${n === 3 ? 'The camera is gone' : up ? `New best. ${next}` : next}`, 3.6); this.g.sound.click(up ? 'ok' : 'move'); this.signs(); if (all) { setTimeout(() => this.hud.toast('<b>All thirty stars</b>Ten new speed cameras stand in the city', 5), 3800); void this.book.turn().then(() => this.signs()).catch(e => console.error('No new cameras', e)); }
  }
  /** What the rules have to say. */
  private hear(w: Word): void {
    const g = this.g, H = this.hud, c = this.contest!; if (w.what === 'go') g.hud.flash('Go', '', 0.9); else if (w.what === 'gate') { if (!w.last) H.toast(`<b class="gain">+${w.plus} s</b>Checkpoint ${c.clock!.next} of ${c.clock!.list.length - 1}`, 2); g.sound.click('ok'); } else if (w.what === 'bank') { H.toast(`<b>+${points(w.points)}</b>${w.points > 4000 ? 'Huge slide' : w.points > 1800 ? 'Great slide' : 'Slide'}`, 1.8); g.sound.click('ok'); } else if (w.what === 'lost') { H.toast(`<b class="loss">Slide lost</b>${points(w.points)} points gone`, 1.8); g.sound.click('back'); } else if (w.what === 'lap') H.toast(`<b>${w.lap === c.laps ? 'Final lap' : `Lap ${w.lap}`}</b>`, 2); else if (w.what === 'off') { if (!this.back.active) { this.back.begin(); H.toast('<b>Off the course</b>Back to the road', 1.8); } } else if (w.what === 'end') this.finish();
  }
  /** The others, for the next picture. */
  private seen(): void { this.pack.set(this.contest?.rivals.map((r): Seen => ({ car: r.car, was: r.was })) ?? []); }
  private guide(): void { const t = this.target, c = this.g.sim.car; if (!t || this.mode !== 'roam' && this.page !== 'map') { this.line = null; return; } if (Math.hypot(t.x - c.px, t.z - c.pz) < 22) { this.target = null; this.line = null; return; } this.line = route(this.book.net, { x: c.px, y: c.py - 0.4, z: c.pz, yaw: Math.atan2(c.F[0], c.F[2]) }, t); }
  private picture(dt: number): void { const g = this.g, V = g.view, a = Math.min(1, g.acc / DT); this.pack.update(a, dt, V.camera.position, V.sharp(), V.car.fault); g.drew = true; if (this.away) g.picture(dt); else { this.props.update(dt); if (this.mode === 'roam') this.cars.show(this.traffic.cars); else this.cars.group.visible = false; V.drive(g.sim, g.prev, a, dt, this.contest?.s ?? 0); } }
  /** The engines around one, heard from the camera. `level` 0: a page lies over the picture. */
  private engines(level: number): void { const g = this.g, S = g.sound.rivals; if (!S) return; const l = this.contest?.rivals ?? [], C = g.view.camera, m = C.matrixWorld.elements, h = Math.hypot(m[8], m[10]) || 1, fx = -m[8] / h, fz = -m[10] / h, me = g.sim.car; S.frame(l.map(r => ({ id: r.car.spec.id, x: r.car.px, z: r.car.pz, vx: r.car.vx, vz: r.car.vz, rpm: r.car.engine.rpm, throttle: r.car.input.throttle })), { x: C.position.x, z: C.position.z, rx: -fz, rz: fx, fx, fz, vx: me.vx, vz: me.vz }, level * g.sound.volume); }
  tick(dt: number): void {
    const g = this.g; if (this.mode === 'off' || this.mode === 'load' || !g.sim) { if (g.sim) this.engines(0); if (g.sim) g.sound.frame(g.sim, false, 0); return; } if (this.page && this.page !== 'end' || this.page === 'end' && this.over > 14) { this.engines(0); g.sound.frame(g.sim, false, 0); if (this.still > 0 || this.page === 'aside' && g.ui.screen === 'graphics') { this.still--; this.picture(1 / 60); } return; }
    const car = g.sim.car; g.look.update(dt, g.input.look, car.speed, g.view.cameras.mode === 'bonnet'); g.view.cameras.lookYaw = g.look.yaw; g.view.cameras.lookPitch = g.look.pitch; if (!this.away) { g.sound.feed.echo = 1.5; g.sound.feed.rock = 0.55; }
    g.acc += dt; let n = 0; while (g.acc >= DT && n++ < 10 && g.sim.car === car) { this.step(); g.acc -= DT; } if (n >= 10) g.acc = 0; if (this.mode === 'over' && !this.page && this.over > 2.4) this.result(); this.picture(dt); this.engines(this.page ? 0.35 : 1); g.sound.frame(g.sim, false, this.page ? 0.35 : 1); if (!this.page) this.figures(dt); g.input.rumble(this.driving && !this.back.active ? g.rumble.update(g.sim, dt) : null);
  }
  /** Dial, map and everything one has to know, thirty times a second. */
  private figures(dt: number): void {
    const g = this.g, car = g.sim.car, c = this.contest, H = this.hud, P = this.mode === 'over' ? car.input : g.control, count = c?.phase === 'count'; g.hud.update({ nitrous: car.p.nitrous ? car.nitrous : undefined, spraying: car.spraying, time: 0, kmh: Math.abs(car.speedForward) * 3.6, gear: car.targetGear, rpm: car.engine.rpm, boost: car.engine.boost, throttle: P.throttle, brake: P.brake, clutch: car.clutchPedal > 0.5, launch: count ? [car.engine.p.launch * 0.93, car.engine.p.launch * 1.09] : null, dt, progress: c ? this.away && g.way.data.circuit ? g.s / g.way.data.finishS : c.share : 0, s: this.away ? g.s : 0, notes: this.away && this.meet?.venue === 'rally' ? g.way.data.notes : [], assist: '', best: 0, penalty: 0 });
    if ((this.slow -= dt) > 0) return; this.slow = Math.max(0, this.slow + 1 / 30); this.shown++; const yaw = Math.atan2(car.F[0], car.F[2]);
    if (count) g.hud.message(String(Math.ceil(c!.count)), this.wants(this.meet!, c!.aim)); if (c && this.mode === 'event' && c.phase === 'go') { const h = c.way.at(c.way.hd, c.s), back = car.speedForward > 4 && Math.cos(yaw - h) < -0.4; this.wrong = back ? this.wrong + 1 : 0; g.hud.warn(this.wrong > 30 ? 'Wrong way' : c.astray > 0.6 ? 'Back to the course' : ''); }
    if (!this.away) {
      if (!c && this.target && performance.now() - this.guided > 700) { this.guided = performance.now(); this.guide(); } const N = this.book.now, gate = c?.clock ? c.clock.list[Math.min(c.clock.next, c.clock.list.length - 1)].s : null, C = c ? this.course(this.meet!) : null; if (c && !this.strip) this.strip = this.trace(C!); if (!c) this.strip = null;
      this.map.round(H.round, { x: car.px, z: car.pz, yaw }, c || !this.book.ready ? [] : this.marks().filter(m => !m.done && m.stars !== 3), { reach: 190 + Math.min(150, car.speed * 3.2), way: c ? this.strip : this.line, ink: c ? TINT[this.meet!.kind] : '#7dff3f', others: c?.rivals.map(r => ({ x: r.car.px, z: r.car.pz })), gate: gate !== null && C ? C.middle(gate, 0) : null });
      if (this.shown % 12 === 0 || !this.name) { const q = closest(this.book.net, car.px, car.pz, car.py - 0.4); this.name = this.book.net.roads[q.road].name.replace(/ \d+$/, ''); H.put('.where b', this.name); H.put('.where span', quarterOf(car.px, car.pz)); } H.put('.tally', c ? '' : `Events<b>${this.book.won} / ${N.won.length}</b><br>Camera stars<b>${this.book.stars} / ${N.stars.length * 3}</b>`);
    } else { H.put('.tally', ''); if (c && g.way.data.circuit) { const e = document.querySelector('.lapmap span'), t = `Lap ${c.lap} / ${c.laps}`; if (e && e.textContent !== t) e.textContent = t; } }
    if (c && this.mode === 'event') this.job(c, this.meet!);
  }
  private guided = 0; /** Seconds in which the garage one has just left is not offered. */ private quiet = 0; private strip: Float32Array | null = null;
  private trace(c: Course): Float32Array { const out: number[] = []; for (let s = c.start; s <= c.finish; s += 6) { const m = c.middle(s, 0); out.push(m.x, m.z); } return Float32Array.from(out); }
  private job(c: Contest, m: Meet): void {
    const H = this.hud, lap = c.laps > 1 ? `Lap <b>${c.lap} / ${c.laps}</b>&ensp;` : '', left = Math.max(0, c.way.data.finishS - c.s), way = left > 950 ? `${(left / 1000).toFixed(1)} km to go` : `${Math.round(left / 10) * 10} m to go`; H.run(c.share);
    if (m.kind === 'race') { H.put('.main', `${nth(c.place)}<small>of ${c.rivals.length + 1}</small>`); H.put('.sub', `${lap}${way}<br>${clock(c.time)}`); const all = [{ n: 'You', s: c.s, d: null as number | null, me: true }, ...c.rivals.map(r => ({ n: r.name, s: r.s, d: r.done, me: false }))].sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9) || b.s - a.s); H.put('.ranks', all.map((r, i) => { const d = r.s - c.s; return `<li class="${r.me ? 'me' : ''}"><b>${i + 1}</b><span>${r.n}</span><em>${r.me ? '' : r.d !== null ? 'done' : `${d >= 0 ? '+' : '−'}${Math.abs(Math.round(d))} m`}</em></li>`; }).join('')); }
    else if (m.kind === 'drift') { const D = c.drift!, t = D.total; H.put('.main', points(t)); H.put('.sub', `<b class="${t >= c.aim.goal ? 'good' : ''}">${points(c.aim.goal)}</b> to beat<br>${way}`); H.put('.slide b', D.chain > 40 ? points(D.chain) : ''); H.put('.slide span', D.chain > 40 ? `${Math.round(D.angle)}°` : ''); H.put('.slide em', D.chain > 40 && D.times > 1 ? `x ${D.times}` : ''); }
    else if (c.clock) { const K = c.clock, low = K.left < 6; H.put('.clockdown', c.phase === 'count' ? '' : `${K.left.toFixed(low ? 1 : 0)}<small>${K.next < K.list.length - 1 ? `Checkpoint in ${Math.max(0, Math.round((K.list[K.next].s - c.s) / 10) * 10)} m` : `Finish in ${Math.max(0, Math.round(left / 10) * 10)} m`}</small>`); H.set('.clockdown', 'low', low && c.phase === 'go'); const tick = low ? Math.ceil(K.left) : -1; if (tick !== this.gate) { this.gate = tick; if (tick > 0 && c.phase === 'go') this.g.sound.click('move'); } H.put('.main', `${K.next}<small>of ${K.list.length - 1} checkpoints</small>`.replace(/^(\d+)/, (_, n: string) => String(Math.min(Number(n), K.list.length - 1)))); H.put('.sub', `${way}<br>${clock(c.time)}`); }
    else { const d = c.aim.goal - c.time; H.put('.main', clock(c.time)); H.put('.sub', `<b class="${d < 0 ? 'bad' : ''}">${clock(c.aim.goal)}</b> to beat<br>${lap}${way}`); }
  }
  /** Another player has signed in, or a newer save has come. */
  adopt(): void { void this.book.load().catch(e => console.error('No events', e)); }
}
