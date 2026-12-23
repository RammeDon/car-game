import './style.css';
import credits from '../../../CREDITS.md?raw';
import { carOf, CARS } from '../cars.ts';
import type { Direction } from '../course.ts';
import type { PadKind } from '../input.ts';
import { keyArt, padArt } from '../padart.ts';
import { type Entry, signed } from '../sectors.ts';
import { STAGES, stageOf } from '../stages.ts';
import { curves, grit, hills, moon, revX, route, speeds, swoosh } from './art.ts';
import { factList } from './carfacts.ts';
import { cardOf, goals, medal, MEDALS } from './cards.ts';
import { ALL, GROUPS, HELP_TEXT, type Setting, Settings } from './settings.ts';
import { page } from './text.ts';

export type Screen = 'title' | 'home' | 'stages' | 'plan' | 'car' | 'records' | 'music' | 'options' | 'controls' | 'credits' | 'loading' | 'pause' | 'finish';
export interface SongInfo { id: string; title: string; artist: string; style: 'techno' | 'hiphop'; uses: ('home' | 'drive' | 'finish')[]; on: boolean }
/** What the screens may ask of the game. */
export interface Wishes {
  drive(stage: string): void; resume(): void; restart(): void; home(): void; setting(key: string, value: string): void; /** A screen opens: the camera in the car park goes there. */ screen(name: Screen): void; sound(kind: 'move' | 'ok' | 'back'): void;
  music: { list(): SongInfo[]; now(): { id: string; title: string; artist: string; playing: boolean; share: number } | null; next(): void; prev(): void; toggle(): void; play(id: string): void; allow(id: string, on: boolean): void };
  /** The best runs of a stage, fastest first. */ runs(key: string, dir: string, car: string): Entry[];
}
export interface Row { name: string; time: string; best: string; diff: number | null }
export interface Result { stage: string; dir: Direction; car: string; night: boolean; time: number; penalty: number; before: number | null; record: boolean; rows: Row[]; top: number; jump: number; average: number; trees: number; /** Speed at equal steps along the stage, km/h: this run and the best one before it. */ speed: number[]; rival: number[] | null }
export const clock = (t: number): string => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;

const DEVICES: [string, string][] = [['keys', 'Keyboard'], ['xbox', 'Xbox'], ['playstation', 'PlayStation'], ['nintendo', 'Nintendo'], ['other', 'Other']];
const BUTTONS: Record<string, [ok: string, back: string]> = { keys: ['Enter', 'Esc'], xbox: ['A', 'B'], playstation: ['✕', '○'], nintendo: ['B', 'A'], other: ['1', '2'] };
/** Shown while a stage loads: some for everyone, some for the car or the ground that is waiting. */
const TIPS: { all: string[]; night: string[] } & Record<string, string[]> = {
  all: ['On the start line the throttle sets the revs. Too few and the engine bogs down, too many and the wheels spin.', 'A stab at the clutch with the foot down kicks the tail out, even in a tall gear.', 'Shift down while you brake: the engine helps to slow the car.', 'Brake in a straight line, then let the brake go as you turn in.', 'Look where you want to go: right stick or mouse.', 'Going back to the road costs ten seconds. Sometimes the ditch is quicker.', 'The ghost is your best run. T changes whose, or sends it home.'],
  forest: ['A flick the wrong way just before a tight corner brings the tail round.', 'Small trees break, but every one costs you speed.', 'Take jumps with the wheels straight and the foot down.'],
  alps: ['Where the road shines, it is ice. Finish braking before you reach it.', 'On ice, half the throttle is faster than all of it.', 'The snow banks are soft. The walls are not.', 'A corner sign with a flake on it has ice behind it.'],
  car17: ['The boxer is strongest from 4000 to 6000 rpm. Too high a gear means waiting for the turbo.'], car30: ['Number 30: straighten the wheel first, then open the throttle.', 'Number 30 pulls hardest between 6000 and 8000 rpm. Hold on to the gear.'], car6: ['Number 6: when it pushes wide, lift. The nose comes back at once.', 'Number 6 only wakes up at 6500 rpm. Let it scream.', 'Number 6: a tug at the handbrake turns it into a hairpin.'],
  night: ['At night the brakes tell you how hard you have used them. Look at the wheels.', 'L switches the lamps off, if you dare.'],
};
const cap = (t: string): string => t[0].toUpperCase() + t.slice(1);
const list = (items: [does: string, name: string, about?: string][], cls = ''): string => `<nav class="list ${cls}">${items.map(([d, n, a], i) => `<button data-do="${d}" style="--i:${i + 2}">${n}${a ? `<small>${a}</small>` : ''}</button>`).join('')}</nav>`;
const sectors = (rows: Row[]): string => rows.length ? `<table class="times"><tr><th></th><th>This run</th><th>Best run</th><th></th></tr>${rows.map(r => `<tr${r.name === 'Stage' ? ' class="sum"' : ''}><td>${r.name}</td><td>${r.time}</td><td>${r.best}</td><td class="${r.diff === null ? '' : r.diff < 0 ? 'gain' : 'loss'}">${r.diff === null ? '' : signed(r.diff)}</td></tr>`).join('')}</table>` : '<p class="soft">Sector times appear here as soon as the first quarter of the stage is done.</p>';
/** A car by its number, in its own light. */
const num = (car: string): string => { const c = carOf(car); return `<i class="num" style="--c:${c.neon}" title="${c.name}">${c.number}</i>`; };
/** In capitals this narrow the font puts the ring of the Å beside the letter, so it is drawn here. */
const big = (t: string): string => t.replace(/[åÅ]/g, '<span class="ring" aria-label="å">a</span>');
const logo = `<div class="logo">GRUS${swoosh}</div>`;
const way = (stage: string, dir: string): string => stageOf(stage).land === 'alps' ? dir === 'back' ? 'Backward, downhill' : 'Forward, uphill' : dir === 'back' ? 'Backward' : 'Forward';

/** Everything on the screen outside the drive itself. Works with controller, keyboard and mouse. */
export class Ui {
  readonly settings: Settings; screen: Screen | null = null; private root: HTMLElement; private device = 'keys'; private shown = 'keys'; private from: 'home' | 'pause' | 'finish' = 'home'; private last: Partial<Record<Screen, string>> = {}; private stage: string; private result: Result | null = null; private paused: { text: string; rows: Row[] } = { text: '', rows: [] }; private counting = 0; private tip = Math.floor(Math.random() * 20);
  /** What the records screen shows. */ private board = { stage: '', dir: 'forward' as Direction, car: 'all' };
  constructor(private wish: Wishes, store: Storage | null) {
    this.settings = new Settings(store, (k, v) => { if (k === 'car') this.tint(); wish.setting(k, v); }); this.stage = stageOf(new URLSearchParams(location.search).get('stage') ?? this.settings.v.stage).id; document.documentElement.style.setProperty('--grit', grit()); this.tint();
    document.body.insertAdjacentHTML('beforeend', '<main class="ui"></main><div class="song" aria-live="polite"><div class="eq"><i></i><i></i><i></i><i></i></div><div><b></b><span></span></div></div><div class="wipe"></div>'); this.root = document.querySelector<HTMLElement>('.ui')!;
    this.root.addEventListener('pointermove', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do],[data-k]'); if (b && !b.classList.contains('sel') && !b.dataset.do?.startsWith('board')) this.focus(b); });
    this.root.addEventListener('click', e => { const t = e.target as HTMLElement, b = t.closest<HTMLElement>('[data-do],[data-k]'); if (this.screen === 'title') { this.ok(); return; } if (!b) return; (document.activeElement as HTMLElement | null)?.blur(); /* or Enter would press it a second time */ this.focus(b, false); if (b.dataset.k) this.press(b, e as MouseEvent); else this.act(b.dataset.do!); });
  }
  get open(): boolean { return this.screen !== null; }
  private q<T extends HTMLElement>(s: string): T | null { return this.root.querySelector<T>(s); }
  /** All neon takes the colour of the chosen car. */
  tint(): void { document.documentElement.style.setProperty('--neon', carOf(this.settings.v.car).neon); }

  // ---- Opening and closing ----
  /** `quiet`: without the passing light. */
  show(s: Screen, quiet = false): void {
    const first = this.screen; if (first && this.sel()) this.last[first] = this.key(this.sel()!); this.screen = s; if (s === 'home' || s === 'pause' || s === 'finish') this.from = s; document.body.classList.remove('driving'); this.root.hidden = false; cancelAnimationFrame(this.counting); if (s === 'records' && first !== 'records') { this.board.stage = this.stage; this.board.dir = this.settings.v.dir as Direction; } this.root.innerHTML = this.draw(s); if (!quiet && s !== 'title') this.sweep();
    const want = this.last[s], l = this.items(), b = (s === 'stages' ? l.find(e => e.dataset.do === `pick ${this.stage}`) : null) ?? (s === 'pause' || s === 'finish' || s === 'plan' ? null : l.find(e => this.key(e) === want)) ?? l.find(e => !e.closest('.tabs')) ?? l.find(e => e.classList.contains('on')) ?? l[0]; if (b) this.focus(b, false); if (s === 'finish') this.countUp(); this.refresh(); this.wish.screen(s);
  }
  hide(): void { this.screen = null; this.root.hidden = true; this.root.innerHTML = ''; document.body.classList.add('driving'); cancelAnimationFrame(this.counting); }
  private sweep(): void { const w = document.querySelector<HTMLElement>('.wipe')!; w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); }
  /** Title screen: how far loading is. Null once the car park is there. */
  progress(v: number, text = ''): void {
    if (this.screen === 'title') { const b = this.q('.bar2 i'); if (b) b.style.width = `${v * 100}%`; const p = this.q('.what'); if (p && text) p.textContent = text; } else if (this.screen === 'loading') { const d = this.q<HTMLElement>('.done'); d?.setAttribute('stroke-dasharray', `${(v * 100).toFixed(1)} 200`); const p = this.q('.what'); if (p) p.textContent = text; }
  }
  ready = false;
  /** The car park can be shown: ask for the first button. */
  invite(): void { this.ready = true; if (this.screen === 'title') this.root.innerHTML = this.draw('title'); }
  fail(text: string): void { this.root.hidden = false; this.root.innerHTML = `<div class="shade black"></div><div class="title">${logo}<p>${text}</p></div>`; }
  loading(stage: string): void { this.stage = stage; this.tip++; this.show('loading'); }
  pause(text: string, rows: Row[]): void { this.paused = { text, rows }; this.show('pause', true); }
  finish(r: Result): void { this.result = r; this.show('finish'); }

  // ---- What is on each screen ----
  private hints(...h: [string, string][]): string { return `<div class="hints">${h.map(([k, t]) => `<span>${k.split(' ').map(x => `<em${x.length < 2 && this.device !== 'keys' ? ' class="round"' : ''}>${x}</em>`).join('')}${t}</span>`).join('')}</div>`; }
  private usual(back = 'Back', ok = 'Select'): string { const [a, b] = BUTTONS[this.device]; return this.hints([a, ok], [b, back]); }
  private best(stage: string, dir: string, car: string): Entry | null { return this.wish.runs(cardOf(stage).key, dir, car)[0] ?? null; }
  /** Your best time with the medals to win, for a stage, direction and car. */
  private goal(stage: string, dir: string, car: string): string { const c = cardOf(stage), g = goals(c, dir, car), b = this.best(stage, dir, car), t = b?.total ?? 0, m = medal(g, t); return `<div class="goal"><div class="you">Your best ${num(car)}<b>${t ? `${m ? `<i class="dot ${m}"></i>` : ''}${clock(t)}${b!.night ? moon : ''}` : 'No time yet'}</b></div>${[2, 1, 0].map(k => `<div class="${t && t <= g[k] ? 'hit' : ''}"><i class="dot ${MEDALS[k]}"></i>${cap(MEDALS[k])}<b>${clock(g[k]).slice(0, -3)}</b></div>`).join('')}</div>`; }
  private map(id: string): string { const c = cardOf(id), v = this.settings.v, d = v.dir as Direction, S: [string | number, string][] = [[`${c.km} km`, 'long'], [c.corners, 'corners'], [c.hairpins, 'hairpins'], ...(c.ice ? [[`${d === 'back' ? c.fall : c.climb} m`, 'up'], [`${d === 'back' ? c.climb : c.fall} m`, 'down']] : [[c.jumps, c.jumps === 1 ? 'jump' : 'jumps'], [`${c.straight} m`, 'longest straight']]) as [string | number, string][]]; return `${route(c, d)}<div>${hills(c, d)}<div class="facts" style="margin-top:1rem">${S.filter(q => q[0] !== '0 m').map(([n, t]) => `<div><b>${n}</b>${t}</div>`).join('')}</div></div>${this.goal(id, d, v.car)}`; }
  private table(): string {
    const B = this.board, cars = B.car === 'all' ? CARS.map(c => c.id) : [B.car], key = cardOf(B.stage).key, L = cars.flatMap(car => this.wish.runs(key, B.dir, car).map(e => ({ ...e, car }))).sort((a, b) => a.total - b.total).slice(0, 10); if (!L.length) return '<p class="soft" style="margin-top:1rem">Nobody has driven this one yet.</p>';
    return `<table class="times board"><tr><th></th><th>Time</th><th>Car</th><th>Behind</th><th>Penalty</th><th>Driven</th></tr>${L.map((e, i) => { const m = medal(goals(cardOf(B.stage), B.dir, e.car), e.total); return `<tr><td>${i + 1}</td><td>${m ? `<i class="dot ${m}"></i>` : ''}${clock(e.total)}${e.night ? moon : ''}</td><td>${num(e.car)}</td><td class="soft">${i ? signed(e.total - L[0].total) : ''}</td><td class="soft">${e.penalty ? `${e.penalty} s` : ''}</td><td class="soft">${e.at ? new Date(e.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</td></tr>`; }).join('')}</table>`;
  }
  private draw(s: Screen): string {
    const K = this.device === 'keys', B = BUTTONS[this.device], v = this.settings.v, C = carOf(v.car), turn = K ? '← →' : '◄ ►';
    if (s === 'title') return `<div class="shade ${this.ready ? 'low' : 'black'}"></div><div class="title">${logo}${this.ready ? '<p class="press">Press any button</p>' : '<div class="bar2"><i></i></div><p class="soft what">Down the ramp</p>'}</div>`;
    if (s === 'home') return `<div class="shade left"></div><div class="page">${logo}<div style="align-self:end">${list([['go stages', 'Race', 'Four stages, both ways, day or night'], ['go car', 'Cars', 'Three cars, three characters. Rev them'], ['go records', 'Records', 'Your best runs, car by car'], ['go music', 'Music', 'Techno, hip-hop or both'], ['go options', 'Options', 'Driving help, picture, sound, vibration'], ['go controls', 'Controls', 'Every button on your device'], ['go credits', 'Credits', 'Who made what']])}</div></div><div class="next"><span class="tag">${C.name}</span><b>${C.drive}</b>${C.engine}, ${C.facts.hp} hp</div>${this.hints([B[0], 'Select'], ...(K ? [['F', 'Full screen'] as [string, string]] : []))}`;
    if (s === 'stages') return `<div class="shade full"></div><div class="page"><h1>Pick a road</h1><div class="choose"><div class="strips">${STAGES.map((g, i) => { const b = this.best(g.id, v.dir, v.car), m = b && medal(goals(cardOf(g.id), v.dir, v.car), b.total); return `<button class="strip" data-do="pick ${g.id}" style="--i:${i + 1}"><strong>${big(g.name)}</strong><small>${g.about}</small><div class="you">${b ? `${way(g.id, v.dir)} ${num(v.car)}<b>${m ? `<i class="dot ${m}"></i>` : ''}${clock(b.total)}${b.night ? moon : ''}</b>` : ''}</div></button>`; }).join('')}</div><div class="map">${this.map(this.stage)}</div></div></div>${this.usual()}`;
    if (s === 'plan') { const g = stageOf(this.stage); return `<div class="shade left deep"></div><div class="page"><div><h1>${big(g.name)}</h1><p class="soft" style="margin-top:.7rem">${g.about}</p></div><div class="plan"><button class="go" data-do="stage ${g.id}">Start</button><div class="rows">${this.rows(['car', 'dir', 'night', 'ghost'].map(k => this.setting(k)))}</div><div class="sum"></div></div></div>${this.hints([B[0], 'Start'], [turn, 'Change'], [B[1], 'Back'])}`; }
    if (s === 'car') return `<div class="shade left deep"></div><div class="page"><div><div class="who">${CARS.map(c => `<button data-do="car ${c.id}" class="${c.id === C.id ? 'on' : ''}">${num(c.id)}</button>`).join('')}</div><h1>${C.name}</h1></div><div class="spec"><span class="tag" style="font-size:3rem">${C.drive}</span><p class="soft" style="margin-top:.8rem">${C.engine}. ${C.about}</p><dl>${factList(C).map((f, i) => `<div style="--i:${i}"><dt>${f.name}</dt><dd>${f.value}</dd><span class="meterbar"><i style="width:${Math.round(Math.min(1, f.share) * 100)}%"></i></span></div>`).join('')}</dl>${curves(C.physics.engine)}</div></div>${this.hints([turn, 'Other car'], [K ? '↑' : this.device === 'playstation' || this.device === 'other' ? 'R2' : this.device === 'nintendo' ? 'ZR' : 'RT', 'Rev the engine'], [K ? 'Mouse' : 'R', 'Look around'], [B[1], 'Take it'])}`;
    if (s === 'records') { const b = this.board; return `<div class="shade full"></div><div class="page" style="grid-template-rows:auto auto auto auto minmax(0,1fr)"><h1>Records</h1><div class="tabs">${STAGES.map(g => `<button data-do="board stage ${g.id}"${g.id === b.stage ? ' class="on"' : ''}>${g.name}</button>`).join('')}</div><div class="tabs" style="margin:0 0 1.2rem">${(['forward', 'back'] as const).map(d => `<button data-do="board dir ${d}"${d === b.dir ? ' class="on"' : ''}>${way(b.stage, d)}</button>`).join('')}</div><div class="tabs" style="margin:0 0 1.4rem"><button data-do="board car all"${b.car === 'all' ? ' class="on"' : ''}>All cars</button>${CARS.map(c => `<button data-do="board car ${c.id}"${b.car === c.id ? ' class="on"' : ''}>${num(c.id)}</button>`).join('')}</div><div class="scrolls">${this.table()}</div></div>${this.usual()}`; }
    if (s === 'music') return `<div class="shade left"></div><div class="page"><h1>Music</h1><div class="songs"><div class="playing"><b></b><span class="soft"></span><div class="run"><i></i></div></div><div class="tabs"><button data-do="prev">Previous</button><button data-do="toggle">Pause</button><button data-do="next">Next</button></div><div class="rows">${this.rows([this.setting('style'), this.setting('music'), this.setting('musicDrive')])}</div><div class="rows scrolls" style="margin-top:1.1rem">${this.wish.music.list().sort((a, b) => a.style === b.style ? 0 : a.style === 'hiphop' ? -1 : 1).map(x => `<div class="row" data-k="song ${x.id}" tabindex="-1"><div><b>${x.title}</b><small>${x.artist}</small></div><span><i></i><u></u><i></i></span></div>`).join('')}</div></div></div>${this.hints([B[0], 'Play'], [turn, 'Song on or off'], [B[1], 'Back'])}`;
    if (s === 'options') return `<div class="shade left deep" style="background:linear-gradient(90deg,rgba(5,6,8,.95) 0,rgba(5,6,8,.88) 72%,rgba(5,6,8,.5))"></div><div class="page"><h1>Options</h1><div class="two" style="margin-top:1.8rem;max-width:104rem"><section><h2>${GROUPS[0].name}</h2><div class="rows">${this.rows(GROUPS[0].list)}</div><p class="say help"></p></section><section>${GROUPS.slice(1).map(g => `<h2>${g.name}</h2><div class="rows" style="margin-bottom:2rem">${this.rows(g.list)}</div>`).join('')}<p class="say late"></p></section></div></div>${this.hints([turn, 'Change'], [B[1], 'Back'])}`;
    if (s === 'controls') return `<div class="shade full"></div><div class="page" style="grid-template-rows:auto auto minmax(0,1fr)"><h1>Controls</h1><div class="tabs">${DEVICES.map(([k, n]) => `<button data-do="device ${k}"${k === this.shown ? ' class="on"' : ''}>${n}</button>`).join('')}</div><div class="art">${this.shown === 'keys' ? keyArt() : padArt(this.shown as PadKind)}</div></div>${this.usual()}`;
    if (s === 'credits') return `<div class="shade full"></div><div class="page"><h1>Credits</h1><div class="credits scrolls">${page(credits)}<p><a href="licences.txt" target="_blank" rel="noopener">Full licence texts</a></p></div></div>${this.hints([K ? '↑ ↓' : 'L', 'Scroll'], [B[1], 'Back'])}`;
    if (s === 'loading') { const g = stageOf(this.stage), c = cardOf(this.stage), d = v.dir as Direction, tips = [...TIPS.all, ...TIPS[g.land], ...TIPS[C.id], ...(v.night === '1' ? TIPS.night : [])]; return `<div class="shade black"></div><div class="load"><div><span class="tag" style="font-size:3.4rem">${C.name}${v.night === '1' ? ', at night' : ''}</span><h1>${big(g.name)}</h1><p class="soft">${way(g.id, d)}</p><p class="tip">${tips[this.tip % tips.length]}</p><p class="soft what">Getting ready</p></div>${route(c, d, 'load')}<div class="ground">${hills(c, d)}</div></div>`; }
    if (s === 'pause') { const g = stageOf(this.stage); return `<div class="shade full"></div><div class="page"><div><h1>Paused</h1><p class="soft" style="margin-top:.7rem;max-width:none">${g.name}, ${way(g.id, v.dir).toLowerCase()} ${num(v.car)}${v.night === '1' ? moon : ''}&ensp;${this.paused.text}</p></div><div class="split">${list([['resume', 'Continue'], ['restart', 'Start over'], ['go options', 'Options'], ['go music', 'Music'], ['go controls', 'Controls'], ['home', 'Main menu', 'Ends this run']], 'short')}<div class="sheet"><h2>Sectors</h2>${sectors(this.paused.rows)}</div></div></div>${this.usual('Continue')}`; }
    const r = this.result!, c = cardOf(r.stage), G = goals(c, r.dir, r.car), m = medal(G, r.time), next = m === 'gold' ? null : MEDALS[m ? MEDALS.indexOf(m) + 1 : 0], other = r.dir === 'back' ? 'forward' : 'back';
    return `<div class="shade full" style="background:linear-gradient(90deg,rgba(5,6,8,.86),rgba(5,6,8,.52) 46%,rgba(5,6,8,.78)),linear-gradient(0deg,rgba(5,6,8,.85),transparent 24%)"></div><div class="page"><div><p class="soft" style="max-width:none">${stageOf(r.stage).name}, ${way(r.stage, r.dir).toLowerCase()} ${num(r.car)}${r.night ? moon : ''}</p><div class="big">${clock(r.time)}</div><p class="verdict">${m ? `<i class="dot ${m}"></i>${cap(m)}` : 'No medal yet'}${r.record ? `<span class="tag">${r.before ? `New best, ${signed(r.time - r.before)}` : 'First time set'}</span>` : `<span class="soft">${signed(r.time - r.before!)} to your best</span>`}</p><p class="soft status">${next ? `${signed(G[MEDALS.indexOf(next)] - r.time).replace('−', '')} s to ${next}. ` : ''}${r.penalty ? `Includes ${r.penalty} s penalty for ${r.penalty / 10} ${r.penalty > 10 ? 'returns' : 'return'} to the road.` : 'Clean run, no penalty.'}</p></div><div class="split"><div>${list([['restart', 'Drive again'], [`turn ${other}`, 'The other way', way(r.stage, other)], ['go plan', 'Change the setup', 'Car, direction, time of day'], ['go stages', 'Another road'], ['home', 'Main menu']], 'short')}</div><div class="sheet">${sectors(r.rows)}${r.speed.length > 2 ? speeds(r.speed, r.rival, c.km) : ''}<div class="facts many"><div><b>${Math.round(r.top)} km/h</b>top speed</div><div><b>${Math.round(r.average)} km/h</b>average</div>${stageOf(r.stage).land === 'forest' ? `<div><b>${r.jump >= 5 ? `${Math.round(r.jump)} m` : 'None'}</b>longest jump</div><div><b>${r.trees}</b>${r.trees === 1 ? 'tree' : 'trees'} mown down</div>` : ''}</div></div></div></div>${this.usual('Main menu')}`;
  }
  private setting(k: string): Setting { return ALL.find(s => s.key === k)!; }
  private rows(l: Setting[]): string { return l.map(s => `<div class="row" data-k="${s.key}" tabindex="-1"><b>${s.name}</b><span><i></i>${s.bar ? '<u class="bar"><s><em></em></s><b></b></u>' : '<u></u>'}<i></i></span></div>`).join(''); }
  /** Bring numbers and names up to date without drawing the screen again. */
  refresh(): void {
    const v = this.settings.v; for (const s of ALL) { const e = this.q(`[data-k="${s.key}"]`); if (!e) continue; if (s.bar) { e.querySelector<HTMLElement>('em')!.style.width = `${Number(v[s.key]) / (s.most ?? 1) * 100}%`; e.querySelector('.bar b')!.textContent = `${Math.round(Number(v[s.key]) * 100)} %`; } else if (s.key === 'dir') e.querySelector('u')!.textContent = way(this.stage, v.dir); else e.querySelector('u')!.textContent = s.options!.find(o => o[0] === v[s.key])?.[1] ?? ''; }
    const h = this.q('.help'); if (h) h.textContent = HELP_TEXT[v.help] ?? '';
    if (this.screen === 'plan') { const e = this.q('.sum')!, k = `${this.stage}/${v.dir}/${v.car}`; if (e.dataset.of !== k) { e.dataset.of = k; const c = cardOf(this.stage), d = v.dir as Direction; e.innerHTML = `<div style="margin-bottom:1rem">${hills(c, d, 4.6)}</div>${this.goal(this.stage, d, v.car)}`; } }
    if (this.screen === 'music') { const M = this.wish.music, n = M.now(); this.q('.playing b')!.textContent = n?.title ?? 'Silence'; this.q('.playing span')!.textContent = n?.artist ?? 'Press a button or turn a song on'; this.q<HTMLElement>('.playing .run i')!.style.width = `${(n?.share ?? 0) * 100}%`; this.q('[data-do=toggle]')!.textContent = n?.playing ? 'Pause' : 'Play'; for (const x of M.list()) { const e = this.q(`[data-k="song ${x.id}"]`); if (e) { e.querySelector('u')!.textContent = x.on ? `${x.style === 'hiphop' ? 'Hip-hop' : 'Techno'}, ${x.uses[0] === 'home' ? 'car park' : x.uses[0] === 'drive' ? 'driving' : 'finish'}` : 'Off'; e.classList.toggle('play', x.id === n?.id); e.classList.toggle('off', !x.on); } } }
  }
  /** Live engine speed on the power curve. */
  rev(rpm: number): void { const l = this.screen === 'car' ? this.q('.rev') : null; if (l) { l.setAttribute('visibility', rpm > 1300 ? 'visible' : 'hidden'); l.setAttribute('transform', `translate(${revX(rpm, carOf(this.settings.v.car).physics.engine).toFixed(1)} 0)`); } }
  /** The clock on the finish screen runs up to the result. */
  private countUp(): void { const e = this.q('.big')!, t = this.result!.time, t0 = performance.now(); if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; const f = (): void => { const k = Math.min(1, (performance.now() - t0) / 1000); e.textContent = clock(t * (1 - (1 - k) ** 3)); if (k < 1) this.counting = requestAnimationFrame(f); }; f(); }
  /** The title of a song that has just started slides in for a few seconds. */
  private songId = 0; song(title: string, artist: string): void { const e = document.querySelector<HTMLElement>('.song')!, k = ++this.songId; e.querySelector('b')!.textContent = title; e.querySelector('span')!.textContent = artist; e.classList.add('on'); setTimeout(() => { if (k === this.songId) e.classList.remove('on'); }, 5200); if (this.screen === 'music') this.refresh(); }

  // ---- By controller and keyboard ----
  /** A controller has been found, or the keyboard was used: show its names on the buttons. */
  found(k: PadKind | 'keys'): void { if (this.device === k) return; this.device = k; this.shown = k; if (this.screen && this.screen !== 'loading' && this.screen !== 'title' && this.screen !== 'finish') { const s = this.sel(), key = s ? this.key(s) : ''; this.root.innerHTML = this.draw(this.screen); const b = this.items().find(e => this.key(e) === key) ?? this.items()[0]; if (b) this.focus(b, false); } }
  private key(e: HTMLElement): string { return e.dataset.do ?? e.dataset.k ?? ''; }
  private items(): HTMLElement[] { return [...this.root.querySelectorAll<HTMLElement>('[data-do],[data-k]')]; }
  private sel(): HTMLElement | null { return this.q('.sel'); }
  private focus(e: HTMLElement, sound = true): void { const s = this.sel(); if (s === e) { this.refresh(); return; } s?.classList.remove('sel'); e.classList.add('sel'); e.scrollIntoView({ block: 'nearest' }); if (sound) this.wish.sound('move'); const d = e.dataset.do; if (this.screen === 'stages' && d && d.slice(5) !== this.stage) { this.stage = d.slice(5); this.q('.map')!.innerHTML = this.map(this.stage); } if (sound && this.screen === 'records' && d) { this.act(d, true); return; } this.refresh(); }
  /** The nearest thing in a direction; sideways steps count more, so lists stay lists. */
  private step(dx: number, dy: number): void {
    const l = this.items(), s = this.sel(); if (!s) { if (l[0]) this.focus(l[0]); return; } const a = s.getBoundingClientRect(), mid = (r: DOMRect) => [r.left + r.width / 2, r.top + r.height / 2], [ax, ay] = mid(a); let best: HTMLElement | null = null, cost = 1e9;
    for (const e of l) { if (e === s) continue; const r = e.getBoundingClientRect(), [x, y] = mid(r), along = (x - ax) * dx + (y - ay) * dy; if (along < 4) continue; const over = dy ? Math.max(0, Math.max(r.left, a.left) - Math.min(r.right, a.right)) : Math.max(0, Math.max(r.top, a.top) - Math.min(r.bottom, a.bottom)), q = along + over * 4; if (q < cost) { cost = q; best = e; } }
    if (!best && dy) { const same = l.filter(e => { const r = e.getBoundingClientRect(); return r.left < a.right && r.right > a.left; }); best = (dy > 0 ? same[0] : same[same.length - 1]) ?? null; if (best === s) best = null; } if (best) this.focus(best);
  }
  /** menu-up, menu-down, menu-left, menu-right, menu-ok, menu-back. */
  nav(a: string): void {
    if (this.screen === 'title') { if (a === 'menu-ok') this.ok(); return; } if (a === 'menu-back') { this.back(); return; } if (this.screen === 'credits' && (a === 'menu-up' || a === 'menu-down')) { this.q('.scrolls')?.scrollBy({ top: (a === 'menu-up' ? -1 : 1) * innerHeight * 0.22, behavior: 'smooth' }); return; }
    if (this.screen === 'loading') return; if (this.screen === 'car') { if (a === 'menu-left' || a === 'menu-right') { const i = CARS.findIndex(c => c.id === this.settings.v.car); this.act(`car ${CARS[(i + (a === 'menu-left' ? CARS.length - 1 : 1)) % CARS.length].id}`); } return; } const s = this.sel(); if (a === 'menu-ok') { if (s?.dataset.k) this.press(s); else if (s) this.act(s.dataset.do!); return; }
    if (a === 'menu-up') this.step(0, -1); else if (a === 'menu-down') this.step(0, 1); else { const d = a === 'menu-left' ? -1 : 1; if (s?.dataset.k) this.change(s, d); else this.step(d, 0); }
  }
  private change(e: HTMLElement, d: number): void { const k = e.dataset.k!; if (k.startsWith('song ')) { const id = k.slice(5), x = this.wish.music.list().find(q => q.id === id)!; this.wish.music.allow(id, !x.on); } else this.settings.move(this.setting(k), d); this.wish.sound('move'); this.refresh(); if (k === 'quality') { const n = this.q('.late'); if (n) n.textContent = 'The new picture quality is complete after reloading the page.'; } }
  /** OK or a click on a line: songs play, everything else goes one step on. On a bar the mouse picks the place. */
  private press(e: HTMLElement, m?: MouseEvent): void {
    const k = e.dataset.k!, bar = e.querySelector('.bar'); if (m && bar) { const r = bar.getBoundingClientRect(), x = (m.clientX - r.left) / r.width; if (x > -0.1 && x < 1.1) { this.settings.set(k, (Math.round(Math.max(0, Math.min(1, x)) * (this.setting(k).most ?? 1) * 20) / 20).toFixed(2)); this.refresh(); return; } }
    if (m) { const i = (m.target as HTMLElement).closest('i'); if (i) { this.change(e, i === e.querySelector('i') ? -1 : 1); return; } } if (k.startsWith('song ')) { this.wish.music.play(k.slice(5)); this.wish.sound('ok'); this.refresh(); return; } if (!bar) this.change(e, 1);
  }
  private ok(): void { if (!this.ready) return; this.wish.sound('ok'); this.show('home'); }
  back(): void {
    const s = this.screen; if (!s || s === 'title' || s === 'home' || s === 'loading') return; this.wish.sound('back'); if (s === 'pause') { this.wish.resume(); return; } if (s === 'finish') { this.wish.home(); return; } if (s === 'plan') { this.show('stages', true); return; } this.show(this.from, this.from !== 'home');
  }
  /** `soft`: the choice only moved there. */
  private act(d: string, soft = false): void {
    const [a, b, c] = d.split(' '); if (!soft) this.wish.sound('ok'); if (a === 'go') this.show(b as Screen, this.from !== 'home'); else if (a === 'pick') { this.stage = b; this.settings.set('stage', b); this.show('plan'); } else if (a === 'stage') { this.stage = b; this.settings.set('stage', b); this.wish.drive(b); } else if (a === 'turn') { this.settings.set('dir', b); this.wish.drive(this.stage); }
    else if (a === 'car') { if (b !== this.settings.v.car) { this.settings.set('car', b); this.show('car'); } } else if (a === 'board') { const v = this.board as unknown as Record<string, string>; if (v[b] === c) return; v[b] = c; this.root.innerHTML = this.draw('records'); const e = this.items().find(x => x.dataset.do === d); this.root.querySelectorAll<HTMLElement>('.page>*').forEach(x => { x.style.animation = 'none'; }); if (e) this.focus(e, false); }
    else if (a === 'resume') this.wish.resume(); else if (a === 'restart') this.wish.restart(); else if (a === 'home') this.wish.home();
    else if (a === 'device') { this.shown = b; this.last.controls = d; this.show('controls', true); const e = this.items().find(x => x.dataset.do === d); if (e) this.focus(e, false); } else if (a === 'next') this.wish.music.next(); else if (a === 'prev') this.wish.music.prev(); else if (a === 'toggle') this.wish.music.toggle(); if (a === 'next' || a === 'prev' || a === 'toggle') this.refresh();
  }
}
