import './style.css';
import credits from '../../../CREDITS.md?raw';
import type { PadKind } from '../input.ts';
import { keyArt, padArt } from '../padart.ts';
import { signed } from '../sectors.ts';
import { STAGES, stageOf } from '../stages.ts';
import { curves, grit, hills, revX, route } from './art.ts';
import { LIST } from './carfacts.ts';
import { cardOf, medal, MEDALS } from './cards.ts';
import { ALL, GROUPS, HELP_TEXT, type Setting, Settings } from './settings.ts';
import { page } from './text.ts';

export type Screen = 'title' | 'home' | 'stages' | 'car' | 'music' | 'options' | 'controls' | 'credits' | 'loading' | 'pause' | 'finish';
export interface SongInfo { id: string; title: string; artist: string; use: 'home' | 'drive'; on: boolean }
/** What the screens may ask of the game. */
export interface Wishes {
  drive(stage: string): void; resume(): void; restart(): void; home(): void; setting(key: string, value: string): void; /** A screen opens: the camera in the garage goes there. */ screen(name: Screen): void; sound(kind: 'move' | 'ok' | 'back'): void;
  music: { list(): SongInfo[]; now(): { id: string; title: string; artist: string; playing: boolean; share: number } | null; next(): void; prev(): void; toggle(): void; play(id: string): void; allow(id: string, on: boolean): void };
  /** Best time of a stage in seconds, 0 without one. */ best(key: string, dir: string, car: string): number;
}
export interface Row { name: string; time: string; best: string; diff: number | null }
export interface Result { stage: string; time: number; penalty: number; before: number | null; record: boolean; rows: Row[]; top: number; jump: number; average: number; trees: number }
export const clock = (t: number): string => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;

const DEVICES: [string, string][] = [['keys', 'Keyboard'], ['xbox', 'Xbox'], ['playstation', 'PlayStation'], ['nintendo', 'Nintendo'], ['other', 'Other']];
const BUTTONS: Record<string, [ok: string, back: string]> = { keys: ['Enter', 'Esc'], xbox: ['A', 'B'], playstation: ['✕', '○'], nintendo: ['B', 'A'], other: ['1', '2'] };
const TIPS = ['Hold the throttle during the countdown for a launch start.', 'Brake in a straight line, then let the brake go as you turn in.', 'The engine is strongest from 4000 to 6000 rpm. Too high a gear means waiting for the turbo.', 'A flick the wrong way just before a tight corner brings the tail round.', 'Small trees break, but every one costs you speed.', 'Take jumps with the wheels straight and the foot down.', 'Going back to the road costs ten seconds. Sometimes the ditch is quicker.', 'Look where you want to go: right stick or mouse.'];
const list = (items: [does: string, name: string, about?: string][], cls = ''): string => `<nav class="list ${cls}">${items.map(([d, n, a], i) => `<button data-do="${d}" style="--i:${i + 2}">${n}${a ? `<small>${a}</small>` : ''}</button>`).join('')}</nav>`;
const sectors = (rows: Row[]): string => rows.length ? `<table class="times"><tr><th></th><th>This run</th><th>Best run</th><th></th></tr>${rows.map(r => `<tr${r.name === 'Stage' ? ' class="sum"' : ''}><td>${r.name}</td><td>${r.time}</td><td>${r.best}</td><td class="${r.diff === null ? '' : r.diff < 0 ? 'gain' : 'loss'}">${r.diff === null ? '' : signed(r.diff)}</td></tr>`).join('')}</table>` : '<p class="soft">Sector times appear here as soon as the first quarter of the stage is done.</p>';

/** Everything on the screen outside the drive itself. Works with controller, keyboard and mouse. */
export class Ui {
  readonly settings: Settings; screen: Screen | null = null; private root: HTMLElement; private device = 'keys'; private shown = 'keys'; private from: 'home' | 'pause' | 'finish' = 'home'; private last: Partial<Record<Screen, string>> = {}; private stage: string; private result: Result | null = null; private paused: { text: string; rows: Row[] } = { text: '', rows: [] }; private counting = 0; private tip = Math.floor(Math.random() * TIPS.length);
  constructor(private wish: Wishes, store: Storage | null) {
    this.settings = new Settings(store, (k, v) => { wish.setting(k, v); }); this.stage = stageOf(new URLSearchParams(location.search).get('stage') ?? this.settings.v.stage).id; document.documentElement.style.setProperty('--grit', grit());
    document.body.insertAdjacentHTML('beforeend', '<main class="ui"></main><div class="song" aria-live="polite"><div class="eq"><i></i><i></i><i></i><i></i></div><div><b></b><span></span></div></div><div class="wipe"></div>'); this.root = document.querySelector<HTMLElement>('.ui')!;
    this.root.addEventListener('pointermove', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do],[data-k]'); if (b && !b.classList.contains('sel')) this.focus(b); });
    this.root.addEventListener('click', e => { const t = e.target as HTMLElement, b = t.closest<HTMLElement>('[data-do],[data-k]'); if (this.screen === 'title') { this.ok(); return; } if (!b) return; (document.activeElement as HTMLElement | null)?.blur(); /* or Enter would press it a second time */ this.focus(b, false); if (b.dataset.k) this.press(b, e as MouseEvent); else this.act(b.dataset.do!); });
  }
  get open(): boolean { return this.screen !== null; }
  private q<T extends HTMLElement>(s: string): T | null { return this.root.querySelector<T>(s); }

  // ---- Opening and closing ----
  /** `quiet`: without the amber sweep. */
  show(s: Screen, quiet = false): void {
    const first = this.screen; if (first && this.sel()) this.last[first] = this.key(this.sel()!); this.screen = s; if (s === 'home' || s === 'pause' || s === 'finish') this.from = s; document.body.classList.remove('driving'); this.root.hidden = false; cancelAnimationFrame(this.counting); this.root.innerHTML = this.draw(s); if (!quiet && s !== 'title') this.sweep();
    const want = this.last[s], l = this.items(), b = (s === 'stages' ? l.find(e => e.dataset.do === `stage ${this.stage}`) : null) ?? (s === 'pause' || s === 'finish' ? null : l.find(e => this.key(e) === want)) ?? l.find(e => !e.closest('.tabs')) ?? l[0]; if (b) this.focus(b, false); if (s === 'finish') this.countUp(); if (s === 'music') this.refresh(); this.wish.screen(s);
  }
  hide(): void { this.screen = null; this.root.hidden = true; this.root.innerHTML = ''; document.body.classList.add('driving'); cancelAnimationFrame(this.counting); }
  private sweep(): void { const w = document.querySelector<HTMLElement>('.wipe')!; w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); }
  /** Title screen: how far loading is. Null once the garage is there. */
  progress(v: number, text = ''): void {
    if (this.screen === 'title') { const b = this.q('.bar i'); if (b) b.style.width = `${v * 100}%`; const p = this.q('.what'); if (p) p.textContent = text; } else if (this.screen === 'loading') { const d = this.q<HTMLElement>('.done'); d?.setAttribute('stroke-dasharray', `${(v * 100).toFixed(1)} 200`); const p = this.q('.what'); if (p) p.textContent = text; }
  }
  ready = false;
  /** The garage can be shown: ask for the first button. */
  invite(): void { this.ready = true; if (this.screen === 'title') this.root.innerHTML = this.draw('title'); }
  fail(text: string): void { this.root.hidden = false; this.root.innerHTML = `<div class="shade black"></div><div class="title"><div class="logo">GRUS</div><p>${text}</p></div>`; }
  loading(stage: string): void { this.stage = stage; this.tip++; this.show('loading'); }
  pause(text: string, rows: Row[]): void { this.paused = { text, rows }; this.show('pause', true); }
  finish(r: Result): void { this.result = r; this.show('finish'); }

  // ---- What is on each screen ----
  private hints(...h: [string, string][]): string { return `<div class="hints">${h.map(([k, t]) => `<span>${k.split(' ').map(x => `<em${x.length < 2 && this.device !== 'keys' ? ' class="round"' : ''}>${x}</em>`).join('')}${t}</span>`).join('')}</div>`; }
  private usual(back = 'Back', ok = 'Select'): string { const [a, b] = BUTTONS[this.device]; return this.hints([a, ok], [b, back]); }
  private draw(s: Screen): string {
    const K = this.device === 'keys', B = BUTTONS[this.device];
    if (s === 'title') return `<div class="shade ${this.ready ? 'low' : 'black'}"></div><div class="title"><div class="logo">GRUS</div>${this.ready ? '<p class="press">Press any button</p>' : '<div class="bar"><i></i></div><p class="soft what">Opening the garage</p>'}</div>`;
    if (s === 'home') return `<div class="shade left"></div><div class="page"><div class="logo">GRUS</div><div style="align-self:end">${list([['go stages', 'Drive', 'Two stages, one clock'], ['go car', 'Car', 'Figures, power curve, and a throttle to play with'], ['go music', 'Music', 'Ten songs, all yours to skip'], ['go options', 'Options', 'Driving help, picture, sound'], ['go controls', 'Controls', 'Every button on your device'], ['go credits', 'Credits', 'Who made what']])}</div></div>${this.hints([B[0], 'Select'])}`;
    if (s === 'stages') return `<div class="shade full"></div><div class="page"><h1>Choose your stage</h1><div class="cards">${STAGES.map((g, i) => { const c = cardOf(g.id), t = this.wish.best(c.key, this.settings.v.dir, this.settings.v.car), m = medal(c, t); return `<button class="card" data-do="stage ${g.id}" style="--i:${i * 3 + 1}"><div><strong>${g.name}</strong><div class="soft">${g.about}</div></div>${route(c)}${hills(c)}<div><div class="facts"><div><b>${c.km} km</b>long</div><div><b>${c.corners}</b>corners</div><div><b>${c.jumps}</b>${c.jumps === 1 ? 'jump' : 'jumps'}</div><div><b>${c.straight} m</b>longest straight</div></div><div class="goal"><div class="you${t ? ' hit' : ''}">Your best<b>${t ? `${m ? `<i class="dot ${m}"></i>` : ''}${clock(t)}` : 'No time yet'}</b></div>${[2, 1, 0].map(k => `<div class="${t && t <= c.medals[k] ? 'hit' : ''}"><i class="dot ${MEDALS[k]}"></i>${MEDALS[k][0].toUpperCase() + MEDALS[k].slice(1)}<b>${clock(c.medals[k]).slice(0, -3)}</b></div>`).join('')}</div></div></button>`; }).join('')}</div></div>${this.usual('Back', 'Drive')}`;
    if (s === 'car') return `<div class="shade left deep"></div><div class="page"><h1>Number 17</h1><div class="spec"><p class="soft">Two-litre boxer with a turbo and anti-lag, six gears, four driven wheels. Every figure is measured in the simulation you drive.</p><dl style="margin-top:1.6rem">${LIST.map((f, i) => `<div style="--i:${i}"><dt>${f.name}</dt><dd>${f.value}</dd><span class="meterbar"><i style="width:${Math.round(f.share * 100)}%"></i></span></div>`).join('')}</dl>${curves()}</div></div>${this.hints([K ? '↑' : this.device === 'playstation' || this.device === 'other' ? 'R2' : this.device === 'nintendo' ? 'ZR' : 'RT', 'Rev the engine'], [K ? '← →' : 'R', 'Look around'], [B[1], 'Back'])}`;
    if (s === 'music') return `<div class="shade left"></div><div class="page"><h1>Music</h1><div class="songs"><div class="now"><b></b><span class="soft"></span><div class="run"><i></i></div></div><div class="tabs"><button data-do="prev">Previous</button><button data-do="toggle">Pause</button><button data-do="next">Next</button></div><div class="rows">${this.rows([this.setting('music'), this.setting('musicDrive')])}</div><div class="rows scrolls" style="margin-top:.9rem">${this.wish.music.list().map(x => `<div class="row" data-k="song ${x.id}" tabindex="-1"><div><b>${x.title}</b><small>${x.artist}</small></div><span><i></i><u style="text-decoration:none">${x.on ? x.use === 'home' ? 'Garage' : 'Driving' : 'Off'}</u><i></i></span></div>`).join('')}</div></div></div>${this.hints([B[0], 'Play'], [K ? '← →' : '◄ ►', 'Song on or off'], [B[1], 'Back'])}`;
    if (s === 'options') return `<div class="shade left"></div><div class="page"><h1>Options</h1><div class="two" style="margin-top:1.8rem;max-width:104rem"><section><h2>${GROUPS[0].name}</h2><div class="rows">${this.rows(GROUPS[0].list)}</div><p class="say help"></p></section><section>${GROUPS.slice(1).map(g => `<h2>${g.name}</h2><div class="rows" style="margin-bottom:1.8rem">${this.rows(g.list)}</div>`).join('')}<p class="say late"></p></section></div></div>${this.hints([K ? '← →' : '◄ ►', 'Change'], [B[1], 'Back'])}`;
    if (s === 'controls') return `<div class="shade full"></div><div class="page" style="grid-template-rows:auto auto minmax(0,1fr)"><h1>Controls</h1><div class="tabs">${DEVICES.map(([k, n]) => `<button data-do="device ${k}"${k === this.shown ? ' class="on"' : ''}>${n}</button>`).join('')}</div><div class="art">${this.shown === 'keys' ? keyArt() : padArt(this.shown as PadKind)}</div></div>${this.usual()}`;
    if (s === 'credits') return `<div class="shade full"></div><div class="page"><h1>Credits</h1><div class="credits scrolls">${page(credits)}<p><a href="licences.txt" target="_blank" rel="noopener">Full licence texts</a></p></div></div>${this.hints([K ? '↑ ↓' : 'L', 'Scroll'], [B[1], 'Back'])}`;
    if (s === 'loading') { const g = stageOf(this.stage), c = cardOf(this.stage); return `<div class="shade black"></div><div class="load"><div><h1>${g.name}</h1><p class="soft what">Building the forest</p><p class="tip">${TIPS[this.tip % TIPS.length]}</p></div>${route(c)}<div class="ground">${hills(c)}</div></div>`; }
    if (s === 'pause') { const g = stageOf(this.stage); return `<div class="shade full"></div><div class="page"><div><h1>Paused</h1><p class="soft" style="margin-top:.5rem">${g.name}. ${this.paused.text}</p></div><div class="split">${list([['resume', 'Continue'], ['restart', 'Start over'], ['go options', 'Options'], ['go music', 'Music'], ['go controls', 'Controls'], ['home', 'Main menu', 'Ends this run']], 'short')}<div class="sheet"><h2>Sectors</h2>${sectors(this.paused.rows)}</div></div></div>${this.usual('Continue')}`; }
    const r = this.result!, c = cardOf(r.stage), m = medal(c, r.time), next = m === 'gold' ? null : MEDALS[m ? MEDALS.indexOf(m) + 1 : 0], other = STAGES.find(x => x.id !== r.stage)!;
    return `<div class="shade full"></div><div class="page"><div><p class="soft">${stageOf(r.stage).name}</p><div class="big">${clock(r.time)}</div><p class="verdict">${m ? `<i class="dot ${m}"></i>${m[0].toUpperCase() + m.slice(1)}` : 'No medal yet'}${r.record ? `<span class="stamp">${r.before ? `New best, ${signed(r.time - r.before)}` : 'First time set'}</span>` : `<span class="soft">${signed(r.time - r.before!)} to your best</span>`}</p><p class="soft status">${next ? `${signed(c.medals[MEDALS.indexOf(next)] - r.time).replace('−', '')} s to ${next}. ` : ''}${r.penalty ? `Includes ${r.penalty} s penalty for ${r.penalty / 10} ${r.penalty > 10 ? 'returns' : 'return'} to the road.` : 'Clean run, no penalty.'}</p></div><div class="split"><div>${list([['restart', 'Drive again'], [`stage ${other.id}`, other.name, 'The other stage'], ['home', 'Main menu']], 'short')}</div><div class="sheet"><h2>Sectors</h2>${sectors(r.rows)}<div class="facts many"><div><b>${Math.round(r.top)} km/h</b>top speed</div><div><b>${Math.round(r.average)} km/h</b>average</div><div><b>${r.jump >= 5 ? `${Math.round(r.jump)} m` : 'None'}</b>longest jump</div><div><b>${r.trees}</b>${r.trees === 1 ? 'tree' : 'trees'} mown down</div></div></div></div></div>${this.usual('Main menu')}`;
  }
  private setting(k: string): Setting { return ALL.find(s => s.key === k)!; }
  private rows(l: Setting[]): string { return l.map(s => `<div class="row" data-k="${s.key}" tabindex="-1"><b>${s.name}</b><span><i></i>${s.bar ? '<u class="bar"><em></em></u>' : '<u style="text-decoration:none"></u>'}<i></i></span></div>`).join(''); }
  /** Bring numbers and names up to date without drawing the screen again. */
  refresh(): void {
    const v = this.settings.v; for (const s of ALL) { const e = this.q(`[data-k="${s.key}"]`); if (!e) continue; if (s.bar) e.querySelector<HTMLElement>('em')!.style.width = `${Number(v[s.key]) / (s.most ?? 1) * 100}%`; else e.querySelector('u')!.textContent = s.options!.find(o => o[0] === v[s.key])?.[1] ?? ''; }
    const h = this.q('.help'); if (h) h.textContent = HELP_TEXT[v.help] ?? '';
    if (this.screen === 'music') { const M = this.wish.music, n = M.now(); this.q('.now b')!.textContent = n?.title ?? 'Silence'; this.q('.now span')!.textContent = n?.artist ?? 'Press a button or turn a song on'; this.q<HTMLElement>('.now .run i')!.style.width = `${(n?.share ?? 0) * 100}%`; this.q('[data-do=toggle]')!.textContent = n?.playing ? 'Pause' : 'Play'; for (const x of M.list()) { const e = this.q(`[data-k="song ${x.id}"]`); if (e) { e.querySelector('u')!.textContent = x.on ? x.use === 'home' ? 'Garage' : 'Driving' : 'Off'; e.classList.toggle('play', x.id === n?.id); } } }
  }
  /** Live engine speed on the power curve. */
  rev(rpm: number): void { const l = this.screen === 'car' ? this.q('.rev') : null; if (l) { l.setAttribute('visibility', rpm > 1300 ? 'visible' : 'hidden'); l.setAttribute('transform', `translate(${revX(rpm).toFixed(1)} 0)`); } }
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
  private focus(e: HTMLElement, sound = true): void { const s = this.sel(); if (s === e) { this.refresh(); return; } s?.classList.remove('sel'); e.classList.add('sel'); e.scrollIntoView({ block: 'nearest' }); if (sound) this.wish.sound('move'); this.refresh(); }
  /** The nearest thing in a direction; sideways steps count more, so lists stay lists. */
  private step(dx: number, dy: number): void {
    const l = this.items(), s = this.sel(); if (!s) { if (l[0]) this.focus(l[0]); return; } const a = s.getBoundingClientRect(), mid = (r: DOMRect) => [r.left + r.width / 2, r.top + r.height / 2], [ax, ay] = mid(a); let best: HTMLElement | null = null, cost = 1e9;
    for (const e of l) { if (e === s) continue; const r = e.getBoundingClientRect(), [x, y] = mid(r), along = (x - ax) * dx + (y - ay) * dy; if (along < 4) continue; const over = dy ? Math.max(0, Math.max(r.left, a.left) - Math.min(r.right, a.right)) : Math.max(0, Math.max(r.top, a.top) - Math.min(r.bottom, a.bottom)), q = along + over * 4; if (q < cost) { cost = q; best = e; } }
    if (!best && dy) { const same = l.filter(e => { const r = e.getBoundingClientRect(); return r.left < a.right && r.right > a.left; }); best = (dy > 0 ? same[0] : same[same.length - 1]) ?? null; if (best === s) best = null; } if (best) this.focus(best);
  }
  /** menu-up, menu-down, menu-left, menu-right, menu-ok, menu-back. */
  nav(a: string): void {
    if (this.screen === 'title') { if (a === 'menu-ok') this.ok(); return; } if (a === 'menu-back') { this.back(); return; } if (this.screen === 'credits' && (a === 'menu-up' || a === 'menu-down')) { this.q('.scrolls')?.scrollBy({ top: (a === 'menu-up' ? -1 : 1) * innerHeight * 0.22, behavior: 'smooth' }); return; }
    if (this.screen === 'car' || this.screen === 'loading') return; const s = this.sel(); if (a === 'menu-ok') { if (s?.dataset.k) this.press(s); else if (s) this.act(s.dataset.do!); return; }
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
    const s = this.screen; if (!s || s === 'title' || s === 'home' || s === 'loading') return; this.wish.sound('back'); if (s === 'pause') { this.wish.resume(); return; } if (s === 'finish') { this.wish.home(); return; } this.show(this.from, this.from !== 'home');
  }
  private act(d: string): void {
    const [a, b] = d.split(' '); this.wish.sound('ok'); if (a === 'go') this.show(b as Screen, this.from !== 'home'); else if (a === 'stage') { this.stage = b; this.settings.set('stage', b); this.wish.drive(b); } else if (a === 'resume') this.wish.resume(); else if (a === 'restart') this.wish.restart(); else if (a === 'home') this.wish.home();
    else if (a === 'device') { this.shown = b; this.last.controls = d; this.show('controls', true); const e = this.items().find(x => x.dataset.do === d); if (e) this.focus(e, false); } else if (a === 'next') this.wish.music.next(); else if (a === 'prev') this.wish.music.prev(); else if (a === 'toggle') this.wish.music.toggle(); if (a === 'next' || a === 'prev' || a === 'toggle') this.refresh();
  }
}
