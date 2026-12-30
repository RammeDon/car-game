/**
 * The soundtrack: techno and hip-hop, streamed songs with crossfades, and everything a menu needs to show and control them. It knows nothing about the
 * game: tell it the scene, and it plays what fits. Nothing in here throws, a song that cannot be played is skipped.
 */
import { DRIVE, START } from './start.ts';

const DIR = `${import.meta.env.BASE_URL}assets/music/`, KEY = 'grus-music', /** The first song anyone hears, of the first of these that fits the chosen style: full on from its first second. */ OPENERS = ['club-diver', 'heavyweights'];
/** Seconds. FADE: one song into the next. SKIP: the same after a press on a button. STOP: falling silent and going on. */
export const FADE = 1.5, SKIP = 0.6, STOP = 0.3;
/** Seconds. The finish line: its song is there after HIT, just in time for the blow it starts with, and the driving song is gone after OUT. */
export const HIT = 0.1, OUT = 0.2;
/** Seconds. PRELOAD: how long before the end the next song is fetched. RESTART: from here on "back" means the start of this song. TAIL: a song with less than this left is not taken up again. */
export const PRELOAD = 20, RESTART = 4, TAIL = 20;
/** How far the music steps back. The songs are at -14 LUFS, the car at speed at about -17: with both volumes at their standard 0.8 and `drive` at 1 the music stays 7 dB behind the engine. */
export const DRIVE_DB = -6, PAUSE_DB = -14, /** Behind the pause screen it sounds as if from next door. */ PAUSE_HZ = 480;
/** `Music.drive`: how loud the music is while driving. Standard and most. */
export { DRIVE }; export const DRIVE_MOST = 2;
/** From `Music.drive` to a gain: 1 is DRIVE_DB, above it 8.4 dB more for every whole step, so 1.25 is 2.1 dB louder and 2 is 8.4 dB. Below 1 it falls to silence, squared like the volume. */
export const driveGain = (v: number): number => 10 ** (DRIVE_DB / 20) * (v < 1 ? v * v : 10 ** (8.4 * (v - 1) / 20));

export type Scene = 'home' | 'drive' | 'pause' | 'finish' | 'off';
export type Use = 'home' | 'drive' | 'finish'; export type Style = 'techno' | 'hiphop'; /** What the player wants to hear. */ export type Taste = Style | 'mix'; const TASTES: readonly unknown[] = ['techno', 'hiphop', 'mix'];
/** `use`: where it stands in the menu. `uses`: all scenes that may play it. `drop`: seconds where it starts at the finish line, a tenth ahead of a hard blow. */
export interface Song { id: string; title: string; artist: string; licence: string; licenceUrl: string; pageUrl: string; files: { src: string; type: string }[]; seconds: number; bpm: number; lufs: number; style: Style; use: 'home' | 'drive'; uses: Use[]; drop?: number; changes: string }
/** What the music needs from the browser. Tests bring their own. */
export interface Parts {
  element(): HTMLAudioElement; songs(): Promise<Song[]>; store: Pick<Storage, 'getItem' | 'setItem'> | null; random(): number;
  /** Calls back whenever the tab is hidden or shown. */ hidden(f: (hidden: boolean) => void): void; /** Calls back once, at the next click or key. */ gesture(f: () => void): void;
}
const browser = (): Parts => ({
  element: () => new Audio(), random: Math.random, store: (() => { try { return localStorage; } catch { return null; } })(),
  songs: async () => { const r = await fetch(`${DIR}songs.json`); if (!r.ok) throw new Error(`songs.json: ${r.status}`); return await r.json() as Song[]; },
  hidden: f => document.addEventListener('visibilitychange', () => f(document.hidden)),
  gesture: f => { const on = ['pointerdown', 'pointerup', 'keydown'], go = () => { for (const t of on) removeEventListener(t, go, true); f(); }; for (const t of on) addEventListener(t, go, true); },
});
const db = (v: number): number => 10 ** (v / 20);

/** One of the two players. Its level goes along a quarter sine: two songs that cross keep the same power, so there is no dip in between. */
class Deck {
  readonly el: HTMLAudioElement; song: Song | null = null; /** On whose behalf. */ pool: Pool | null = null; /** Tells that it has fallen silent. */ onRest: (() => void) | null = null; /** Meant to be heard, as opposed to fading out or waiting. */ wanted = false;
  /** Goes up with every order, so that the late answer to an earlier one is ignored. */ turn = 0;
  private gain: GainNode; private timer: ReturnType<typeof setTimeout> | undefined; private at = 0; private from = 0; private to = 0; private t0 = 0; private dur = 0;
  constructor(parts: Parts, private ctx: AudioContext, out: AudioNode) {
    this.el = parts.element(); this.el.preload = 'none'; this.el.crossOrigin = 'anonymous'; this.gain = ctx.createGain(); this.gain.gain.value = 0; ctx.createMediaElementSource(this.el).connect(this.gain).connect(out);
    this.el.addEventListener('loadedmetadata', () => { if (this.at > 0) this.el.currentTime = this.at; });
    this.el.load(); // empty, but inside the click: from here on Safari lets this element play without another one
  }
  load(song: Song, at: number, pool: Pool): void { const e = this.el; this.song = song; this.pool = pool; this.at = at; e.preload = 'auto'; e.src = DIR + (song.files.find(f => e.canPlayType(f.type)) ?? song.files[0]).src; }
  empty(): void { this.rest(0); this.song = null; this.at = 0; this.el.removeAttribute('src'); this.el.load(); }
  seek(at: number): void { this.at = at; if (this.el.readyState > 0) this.el.currentTime = at; }
  get position(): number { return this.el.readyState > 0 ? this.el.currentTime : this.at; }
  get duration(): number { const d = this.el.duration; return Number.isFinite(d) && d > 0 ? d : this.song?.seconds ?? 0; }
  get level(): number { return this.from + (this.to - this.from) * (this.dur > 0 ? Math.max(0, Math.min(1, (this.ctx.currentTime - this.t0) / this.dur)) : 1); }
  /** `hurry`: also when it is already on its way there more slowly. `share`: begins at only so much of its present level. */
  fade(to: number, seconds: number, hurry = false, share = 1): void {
    if (to === this.to && !hurry) return; const g = this.gain.gain, t = this.ctx.currentTime, n = 12, amp = (x: number) => Math.sin(x * Math.PI / 2), a = share < 1 ? Math.asin(amp(this.level) * share) * 2 / Math.PI : this.level; this.from = a; this.to = to; this.t0 = t; this.dur = Math.max(0.005, seconds);
    g.cancelScheduledValues(t); g.setValueAtTime(amp(a), t); for (let i = 1; i <= n; i++) g.linearRampToValueAtTime(amp(a + (to - a) * i / n), t + this.dur * i / n);
  }
  /** Asks for this player to be heard. Returns the number of the order. */
  wake(): number { clearTimeout(this.timer); this.wanted = true; return ++this.turn; }
  /** Fades out, then stops. The song and the place in it stay, so it can go on later without being fetched again. */
  rest(seconds: number, share = 1): void { if (!this.wanted) return; this.wanted = false; this.turn++; this.fade(0, seconds, false, share); clearTimeout(this.timer); this.timer = setTimeout(() => { this.el.pause(); this.onRest?.(); }, seconds * 1000 + 60); }
}

/** The songs of one kind of scene: what plays, how far it was, what comes, what was. `pick`: chosen by hand, so it stays even if it does not belong here. */
interface Pool { use: Use; now: Song | null; at: number; queue: Song[]; past: Song[]; pick: Song | null }
const pool = (use: Use): Pool => ({ use, now: null, at: 0, queue: [], past: [], pick: null });

export class Music {
  /** All songs, for the list and the credits. Filled shortly after the start. */ songs: Song[] = []; readonly ready: Promise<void>;
  /** A new song can be heard: slide in its title. */ onSong: ((song: Song) => void) | null = null; /** Anything but the position has changed: draw the controls again. */ onChange: (() => void) | null = null;
  scene: Scene = 'off'; /** False after the player has paused the music. */ on = true;
  private loud: number = START.volume; private driving: boolean = START.inDrive; private force: number = START.drive; private off = new Set<string>(); /** Could not be played. Forgotten at the next scene or button, the network may be back. */ private bad = new Set<string>();
  private pools: Record<Use, Pool> = { home: pool('home'), drive: pool('drive'), finish: pool('finish') }; private taste: Taste = 'mix';
  private ctx: AudioContext | null = null; private out!: GainNode; private room!: GainNode; private wall!: BiquadFilterNode; /** Two take turns, the third keeps the next finish song ready. */ private decks: Deck[] = [];
  /** The song you hear, and one that has been asked for and does not sound yet. */ private live: Deck | null = null; private coming: Deck | null = null;
  private before: Scene = 'off'; private away = false; private refused = false; private told: Song | null = null; /** The finish line has been crossed: it needs a song. */ private line = false; /** That song has been chosen and does not sound yet. */ private blow = false;

  private parts: Parts;
  constructor(parts: Partial<Parts> = {}) {
    this.parts = { ...browser(), ...parts }; this.load(); this.parts.hidden(h => { this.away = h; if (!h) this.resume(); this.sync(); }); this.ready = this.list();
  }
  /** Reads what the player has chosen, also when it has just come from another device. */
  load(): void {
    const parts = this.parts; this.off = new Set(); this.loud = START.volume; this.force = START.drive; this.driving = START.inDrive; this.on = START.on; this.taste = START.style; // nothing may be left of who was here before
    try { const s = JSON.parse(parts.store?.getItem(KEY) ?? '{}'); if (Number.isFinite(s.volume)) this.loud = Math.max(0, Math.min(1, s.volume)); if (Number.isFinite(s.drive)) this.force = Math.max(0, Math.min(DRIVE_MOST, s.drive)); if (typeof s.inDrive === 'boolean') this.driving = s.inDrive; if (typeof s.on === 'boolean') this.on = s.on; if (TASTES.includes(s.style)) this.taste = s.style; if (Array.isArray(s.off)) this.off = new Set(s.off.filter((i: unknown) => typeof i === 'string')); } catch { /* damaged or blocked storage: start afresh */ }
  }
  private async list(): Promise<void> { try { const l = await this.parts.songs(); if (Array.isArray(l)) this.songs = l.map(s => s.uses ? s : { ...s, style: 'techno', uses: [s.use] }); /* a browser may still hold an older list */ } catch (e) { console.error('No music', e); } this.sync(); }
  private save(): void { try { this.parts.store?.setItem(KEY, JSON.stringify({ volume: this.loud, drive: this.force, inDrive: this.driving, on: this.on, style: this.taste, off: [...this.off] })); } catch { /* private window or full: lasts until the page is closed */ } }
  private resume(): void { if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume().catch(() => { /* not yet allowed */ }); }

  /** Call from inside the first click. `out` lets the music run through another node than the speakers. Calling it again does no harm. */
  attach(ctx: AudioContext, out: AudioNode = ctx.destination): void {
    if (!this.ctx) {
      this.ctx = ctx; this.out = ctx.createGain(); this.room = ctx.createGain(); this.wall = ctx.createBiquadFilter(); this.wall.type = 'lowpass'; this.wall.Q.value = 0.6; const [g, hz] = this.mood(); this.out.gain.value = this.loud ** 2; this.room.gain.value = g; this.wall.frequency.value = hz;
      this.wall.connect(this.room).connect(this.out).connect(out); this.decks = [0, 1, 2].map(() => new Deck(this.parts, ctx, this.wall)); for (const d of this.decks) this.listen(d); this.decks[2].onRest = () => this.arm(); if (!this.songs.length) void this.ready.then(() => this.songs.length ? undefined : this.list());
    }
    this.resume(); this.sync();
  }
  private listen(d: Deck): void {
    d.el.addEventListener('timeupdate', () => this.tick(d)); d.el.addEventListener('error', () => { if (d.song && d.el.error) this.fail(d); });
    d.el.addEventListener('ended', () => { if (d === this.live && d.wanted && !this.coming) this.advance(d); });
    // Media keys, a headset or the browser's own controls can stop and start an element behind our back
    d.el.addEventListener('pause', () => { if (d === this.live && d.wanted && !d.el.ended && !d.el.error) { d.rest(0); this.on = false; this.sync(); } });
    d.el.addEventListener('play', () => { if (d === this.live && !d.wanted && !this.on) { this.on = true; this.sync(); } });
  }

  // What plays when

  /** Pause keeps the song of the scene before it. Every finish gets a song of its own, straight at its best moment. */
  enter(scene: Scene): void { if (scene === this.scene) return; const back = this.scene === 'pause' && scene === this.before; this.scene = scene; this.guest = null; if (scene !== 'pause') { this.before = scene; this.line = scene === 'finish' && (this.line || !back); this.blow = false; } this.bad.clear(); this.sync(); }
  /** The other kind of songs, listened to from the menu. Until the scene changes. */ private guest: Use | null = null;
  /** Which songs this moment asks for. Null is silence. */
  private get wants(): Pool | null { const s = this.scene === 'pause' ? this.before : this.scene; return s === 'off' || s === 'pause' ? null : this.guest ? this.pools[this.guest] : s !== 'drive' || (this.driving && this.force > 0) ? this.pools[s] : null; }
  private mood(): [gain: number, hz: number] { return this.scene === 'pause' ? [db(PAUSE_DB), PAUSE_HZ] : [this.scene === 'drive' ? driveGain(this.force) : 1, 20000]; }
  private tone(slow: number): void { const t = this.ctx!.currentTime, [g, hz] = this.mood(); this.room.gain.setTargetAtTime(g, t, slow); this.wall.frequency.setTargetAtTime(hz, t, slow); }
  private fit(s: Song): boolean { return !this.off.has(s.id) && !this.bad.has(s.id); }
  /** The songs for a scene: the chosen style and made for it. If the player has switched all of these off, the style counts more than the scene, and any song more than silence. */
  private choice(p: Pool): Song[] {
    const l = this.songs.filter(s => this.fit(s)), style = (s: Song) => this.taste === 'mix' || s.style === this.taste, scene = (s: Song) => s.uses.includes(p.use), r = [(s: Song) => style(s) && scene(s), style, scene].map(f => l.filter(f)).find(q => q.length) ?? l;
    return p.use === 'finish' && r.length > 1 ? r.filter(s => s !== this.pools.drive.now) : r; // not once more what has just been heard on the stage
  }
  private right(p: Pool, s: Song): boolean { return s === p.pick ? this.fit(s) : this.choice(p).includes(s); }
  /** Where a song starts. */
  private start(p: Pool, s: Song | null): number { return p.use === 'finish' && !this.guest ? s?.drop ?? 0 : 0; }
  /** What comes next: every song once in random order, then again in a new order that does not begin with the last one. */
  private peek(p: Pool): Song | null {
    const l = this.choice(p); p.queue = p.queue.filter(s => l.includes(s)); if (p.queue.length) return p.queue[0];
    const q = p.queue = l; for (let i = q.length - 1; i > 0; i--) { const k = Math.floor(this.parts.random() * (i + 1)); [q[i], q[k]] = [q[k], q[i]]; }
    const first = p.now || p.past.length ? -1 : OPENERS.map(id => q.findIndex(s => s.id === id)).find(i => i >= 0) ?? -1; if (first > 0) q.unshift(...q.splice(first, 1)); if (q.length > 1 && q[0] === p.now) q.push(q.shift()!); return q[0] ?? null;
  }
  private step(p: Pool): Song | null { const n = this.peek(p); if (p.now) { p.past.push(p.now); if (p.past.length > 40) p.past.shift(); } p.now = n; p.at = this.start(p, n); p.pick = null; p.queue.shift(); return n; }

  /** Brings the players in line with what is wanted. May be called at any time. */
  private sync(): void {
    if (this.ctx) {
      const p = this.on && !this.away ? this.wants : null, was = p?.now ?? null, line = this.line && p === this.pools.finish; if (line) { this.line = false; this.blow = true; }
      if (p && (line || !was || !this.right(p, was) || (this.live?.song !== was && p.at > was.seconds - TAIL))) this.step(p);
      if (this.scene !== 'off' && !(this.blow && p?.now)) this.tone(this.scene === 'pause' ? 0.08 : 0.3); // at the finish line the driving song must not swell before it goes
      if (p?.now) this.cue(p, p.now === was && !line ? -1 : p.at, this.blow ? HIT : FADE); else { this.coming = null; for (const d of this.decks) d.rest(p || (this.on && !this.away) ? FADE : STOP); } // a scene without music fades gently, a button acts at once
      if (!this.coming) this.arm();
    }
    this.onChange?.();
  }
  /** The player that would take a song, at best one that holds it already. */
  private spare(p: Pool, song: Song): Deck { const [a, b, c] = this.decks, free = (p.use === 'finish' ? [c, a, b] : [a, b]).filter(d => d !== this.live); return free.find(d => d.song === song && d.pool === p) ?? free[0]; }
  /** While driving, the next finish song already waits at its blow: after the line there is no time to fetch it. */
  private arm(): void {
    const d = this.decks[2], p = this.pools.finish; if (this.scene !== 'drive' || !this.on || !this.loud || this.away || !d || d === this.live || d === this.coming || !d.el.paused) return; const n = this.peek(p), at = this.start(p, n);
    if (n && (d.song !== n || d.pool !== p)) d.load(n, at, p); else if (n && Math.abs(d.position - at) > 0.05) d.seek(at);
  }
  /** Starts the song of a pool. The one before plays on until the new one really sounds, so a slow connection makes no gap. `at` below 0: go on where it was. */
  private cue(p: Pool, at: number, fade: number): void {
    if (!this.loud) { this.coming = null; for (const d of this.decks) d.rest(STOP); return; } // turned down completely: songs are still chosen, but none is fetched and unpacked for nobody
    const song = p.now!, go = at < 0 && this.live?.song === song, d = go ? this.live! : this.spare(p, song), held = go || (d.song === song && d.pool === p); if (go) d.pool = p;
    if (this.coming !== d) this.coming?.rest(0); if (go) { this.coming = null; if (d.wanted) { d.fade(1, STOP); return; } } else this.coming = d;
    const turn = d.wake(), start = () => {
      if (turn !== d.turn) return; if (!held) d.load(song, Math.max(0, at < 0 ? p.at : at), p); else if (at >= 0 && Math.abs(d.position - at) > 0.05) d.seek(at);
      d.el.play().then(() => { if (turn === d.turn) this.sounds(d, fade); }, (e: unknown) => { if (turn === d.turn) this.refuse(d, e); });
    };
    // Two quick presses on "next": the player to be reloaded still fades out, and cutting it off would click
    if ((!held || at >= 0) && d.level > 0.02) { d.fade(0, 0.04, true); setTimeout(start, 50); } else start();
  }
  private sounds(d: Deck, fade: number): void {
    const old = this.live === d ? null : this.live, cross = old?.wanted, hit = fade === HIT; this.live = d; this.coming = null; this.refused = this.blow = false; if (hit) this.tone(0.004); d.fade(1, cross || hit ? fade : STOP); if (hit) old?.rest(OUT, driveGain(this.force)); else old?.rest(fade); /* the step up from the driving level is not for the old song */ this.arm();
    if (d.song && this.told !== d.song) { this.told = d.song; this.onSong?.(d.song); } this.onChange?.();
  }
  private refuse(d: Deck, e: unknown): void {
    const why = (e as { name?: string } | null)?.name; if (why === 'AbortError') return; if (why !== 'NotAllowedError') { this.fail(d); return; }
    if (this.coming === d) this.coming = null; d.rest(0); if (!this.refused) { this.refused = true; this.parts.gesture(() => { this.refused = false; this.resume(); this.sync(); }); } this.onChange?.();
  }
  /** Missing, broken or not playable here: on to the next song. When every song has failed there is silence. */
  private fail(d: Deck): void { if (!d.song) return; const needed = d.wanted; console.warn(`Music: ${d.song.id} cannot be played`); this.bad.add(d.song.id); d.empty(); if (this.coming === d) this.coming = null; if (this.live === d) this.live = null; if (needed) this.sync(); else if (d === this.decks[2]) this.arm(); }
  private tick(d: Deck): void {
    if (d !== this.live || !d.wanted || !d.song) return; const p = d.pool!, left = d.duration - d.position; p.at = d.position; if (this.coming || p.now !== d.song) return;
    if (left < FADE) { this.advance(d); return; } if (left < PRELOAD) { const n = this.peek(p), q = n && this.spare(p, n); if (n && q && (q.song !== n || q.pool !== p) && q.el.paused) q.load(n, this.start(p, n), p); }
  }
  private advance(d: Deck): void { const p = d.pool!; if (this.step(p)) this.cue(p, p.at, FADE); else this.sync(); }

  // Controls

  next(): void { const p = this.wants; if (!p) return; this.bad.clear(); this.wish(); if (this.ctx && !this.away && this.step(p)) this.cue(p, p.at, SKIP); else this.sync(); this.onChange?.(); }
  /** Back to the start of the song (at the finish line: to its blow), or in its first seconds to the song before. */
  prev(): void {
    const p = this.wants; if (!p) return; this.bad.clear(); this.wish(); let b: Song | undefined; if (this.position - this.start(p, p.now) <= RESTART) while ((b = p.past.pop()) && !this.right(p, b)) { /* switched off or another style since */ }
    if (b && b !== p.now) { if (p.now) p.queue.unshift(p.now); p.now = b; p.at = this.start(p, b); p.pick = null; if (this.ctx && !this.away) this.cue(p, p.at, SKIP); } else { p.at = this.start(p, p.now); (this.live?.song === p.now ? this.live : this.coming)?.seek(p.at); this.sync(); } this.onChange?.();
  }
  /** Picked from the list: plays at once, whatever the scene, and is switched on if it was off. */
  play(id: string): void {
    const s = this.songs.find(q => q.id === id); if (!s) return; if (this.off.has(id)) this.enable(id, true); this.bad.clear(); const here = s.uses.find(u => u === this.before) ?? s.uses[0], p = this.pools[here]; this.guest = here; this.line = this.blow = false;
    if (p.now && p.now !== s) p.past.push(p.now); p.queue = p.queue.filter(q => q !== s); p.now = p.pick = s; p.at = 0; this.wish(); if (this.ctx && !this.away) this.cue(p, 0, SKIP); this.onChange?.();
  }
  /** Pressing next or back while the music is paused means: play. */
  private wish(): void { if (!this.on) { this.on = true; this.save(); } }
  toggle(): void { this.on = !this.on; this.bad.clear(); this.save(); this.sync(); }
  /** 0 to 1. Squared on its way to the speakers, because ears count in ratios. */
  get volume(): number { return this.loud; } set volume(v: number) { if (!Number.isFinite(v)) return; const was = this.loud; this.loud = Math.max(0, Math.min(1, v)); this.save(); if (this.ctx) this.out.gain.setTargetAtTime(this.loud ** 2, this.ctx.currentTime, 0.03); if (!was !== !this.loud) this.sync(); else this.onChange?.(); }
  /** Volume of the music while driving, on top of `volume`: 0 to 2, see `driveGain`. At 0 nothing plays there and nothing is fetched. The menus and the finish line keep their level. */
  get drive(): number { return this.force; } set drive(v: number) {
    if (!Number.isFinite(v)) return; const was = this.force; this.force = Math.max(0, Math.min(DRIVE_MOST, v)); if (this.force === was) return; this.save();
    if (!this.force !== !was) this.sync(); else { if (this.ctx && this.scene === 'drive') this.tone(0.03); this.onChange?.(); }
  }
  /** Music while driving, yes or no. The menus keep theirs. */
  get inDrive(): boolean { return this.driving; } set inDrive(v: boolean) { this.driving = v; this.save(); this.sync(); }
  /** Techno, hip-hop or both, in every scene. A song that does not belong to the new choice makes room at once. */
  get style(): Taste { return this.taste; } set style(v: Taste) { if (v === this.taste || !TASTES.includes(v)) return; this.taste = v; for (const p of Object.values(this.pools)) { p.queue = []; p.pick = null; } this.bad.clear(); this.save(); this.sync(); }
  /** The ids of all songs that are switched on. */
  get enabled(): ReadonlySet<string> { return new Set(this.songs.filter(s => !this.off.has(s.id)).map(s => s.id)); }
  enable(id: string, on: boolean): void {
    if (on) this.off.delete(id); else this.off.add(id); this.save(); const s = this.songs.find(q => q.id === id);
    if (on && s) for (const p of s.uses.map(u => this.pools[u])) if (p.queue.length && p.now !== s && !p.queue.includes(s) && this.choice(p).includes(s)) p.queue.splice(Math.floor(this.parts.random() * (p.queue.length + 1)), 0, s); // still in this round
    this.sync();
  }

  // For the display

  /** The song that plays, is paused or is about to start. Null in a silent scene. */
  get song(): Song | null { return this.wants?.now ?? null; }
  get playing(): boolean { return !!this.live?.wanted || this.on && !this.loud && !!this.song; }
  /** Seconds. */ get position(): number { const p = this.wants, s = p?.now; return !p || !s ? 0 : this.live?.song === s && !this.coming ? this.live.position : p.at; }
  get duration(): number { const s = this.song; return !s ? 0 : this.live?.song === s ? this.live.duration : s.seconds; }
}
