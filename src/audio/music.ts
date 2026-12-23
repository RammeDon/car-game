/**
 * The soundtrack: ten streamed songs with crossfades, and everything a menu needs to show and control them. It knows nothing about the
 * game: tell it the scene, and it plays what fits. Nothing in here throws, a song that cannot be played is skipped.
 */
const DIR = `${import.meta.env.BASE_URL}assets/music/`, KEY = 'grus-music', /** The first song anyone hears: full on from its first second. */ OPENER = '256x-oversampling';
/** Seconds. FADE: one song into the next. SKIP: the same after a press on a button. STOP: falling silent and going on. */
export const FADE = 1.5, SKIP = 0.6, STOP = 0.3;
/** Seconds. PRELOAD: how long before the end the next song is fetched. RESTART: from here on "back" means the start of this song. TAIL: a song with less than this left is not taken up again. */
export const PRELOAD = 20, RESTART = 4, TAIL = 20;
/** How far the music steps back. The songs are at -14 LUFS, the car at speed at about -17: with both volumes at their standard 0.8 the music stays 7 dB behind the engine. */
export const DRIVE_DB = -6, PAUSE_DB = -14, /** Behind the pause screen it sounds as if from next door. */ PAUSE_HZ = 480;

export type Scene = 'home' | 'drive' | 'pause' | 'finish' | 'off';
export type Use = 'home' | 'drive';
export interface Song { id: string; title: string; artist: string; licence: string; licenceUrl: string; pageUrl: string; files: { src: string; type: string }[]; seconds: number; bpm: number; lufs: number; use: Use; changes: string }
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
  readonly el: HTMLAudioElement; song: Song | null = null; /** Meant to be heard, as opposed to fading out or waiting. */ wanted = false;
  /** Goes up with every order, so that the late answer to an earlier one is ignored. */ turn = 0;
  private gain: GainNode; private timer: ReturnType<typeof setTimeout> | undefined; private at = 0; private from = 0; private to = 0; private t0 = 0; private dur = 0;
  constructor(parts: Parts, private ctx: AudioContext, out: AudioNode) {
    this.el = parts.element(); this.el.preload = 'none'; this.el.crossOrigin = 'anonymous'; this.gain = ctx.createGain(); this.gain.gain.value = 0; ctx.createMediaElementSource(this.el).connect(this.gain).connect(out);
    this.el.addEventListener('loadedmetadata', () => { if (this.at > 0) this.el.currentTime = this.at; });
    this.el.load(); // empty, but inside the click: from here on Safari lets this element play without another one
  }
  load(song: Song, at: number): void { const e = this.el; this.song = song; this.at = at; e.preload = 'auto'; e.src = DIR + (song.files.find(f => e.canPlayType(f.type)) ?? song.files[0]).src; }
  empty(): void { this.rest(0); this.song = null; this.at = 0; this.el.removeAttribute('src'); this.el.load(); }
  seek(at: number): void { this.at = at; if (this.el.readyState > 0) this.el.currentTime = at; }
  get position(): number { return this.el.readyState > 0 ? this.el.currentTime : this.at; }
  get duration(): number { const d = this.el.duration; return Number.isFinite(d) && d > 0 ? d : this.song?.seconds ?? 0; }
  get level(): number { return this.from + (this.to - this.from) * (this.dur > 0 ? Math.max(0, Math.min(1, (this.ctx.currentTime - this.t0) / this.dur)) : 1); }
  /** `hurry`: also when it is already on its way there more slowly. */
  fade(to: number, seconds: number, hurry = false): void {
    if (to === this.to && !hurry) return; const g = this.gain.gain, t = this.ctx.currentTime, a = this.level, n = 12, amp = (x: number) => Math.sin(x * Math.PI / 2); this.from = a; this.to = to; this.t0 = t; this.dur = Math.max(0.005, seconds);
    g.cancelScheduledValues(t); g.setValueAtTime(amp(a), t); for (let i = 1; i <= n; i++) g.linearRampToValueAtTime(amp(a + (to - a) * i / n), t + this.dur * i / n);
  }
  /** Asks for this player to be heard. Returns the number of the order. */
  wake(): number { clearTimeout(this.timer); this.wanted = true; return ++this.turn; }
  /** Fades out, then stops. The song and the place in it stay, so it can go on later without being fetched again. */
  rest(seconds: number): void { if (!this.wanted) return; this.wanted = false; this.turn++; this.fade(0, seconds); clearTimeout(this.timer); this.timer = setTimeout(() => this.el.pause(), seconds * 1000 + 60); }
}

/** The songs of one kind of scene: what plays, how far it was, what comes, what was. */
interface Pool { use: Use; now: Song | null; at: number; queue: Song[]; past: Song[] }

export class Music {
  /** All songs, for the list and the credits. Filled shortly after the start. */ songs: Song[] = []; readonly ready: Promise<void>;
  /** A new song can be heard: slide in its title. */ onSong: ((song: Song) => void) | null = null; /** Anything but the position has changed: draw the controls again. */ onChange: (() => void) | null = null;
  scene: Scene = 'off'; /** False after the player has paused the music. */ on = true;
  private loud = 0.8; private driving = true; private off = new Set<string>(); /** Could not be played. Forgotten at the next scene or button, the network may be back. */ private bad = new Set<string>();
  private pools: Record<Use, Pool> = { home: { use: 'home', now: null, at: 0, queue: [], past: [] }, drive: { use: 'drive', now: null, at: 0, queue: [], past: [] } };
  private ctx: AudioContext | null = null; private out!: GainNode; private room!: GainNode; private wall!: BiquadFilterNode; private decks: Deck[] = [];
  /** The song you hear, and one that has been asked for and does not sound yet. */ private live: Deck | null = null; private coming: Deck | null = null;
  private before: Scene = 'off'; private away = false; private refused = false; private told: Song | null = null;

  constructor(private parts: Parts = browser()) {
    try { const s = JSON.parse(parts.store?.getItem(KEY) ?? '{}'); if (Number.isFinite(s.volume)) this.loud = Math.max(0, Math.min(1, s.volume)); if (typeof s.inDrive === 'boolean') this.driving = s.inDrive; if (typeof s.on === 'boolean') this.on = s.on; if (Array.isArray(s.off)) this.off = new Set(s.off.filter((i: unknown) => typeof i === 'string')); } catch { /* damaged or blocked storage: start afresh */ }
    parts.hidden(h => { this.away = h; if (!h) this.resume(); this.sync(); }); this.ready = this.list();
  }
  private async list(): Promise<void> { try { const l = await this.parts.songs(); if (Array.isArray(l)) this.songs = l; } catch (e) { console.error('No music', e); } this.sync(); }
  private save(): void { try { this.parts.store?.setItem(KEY, JSON.stringify({ volume: this.loud, inDrive: this.driving, on: this.on, off: [...this.off] })); } catch { /* private window or full: lasts until the page is closed */ } }
  private resume(): void { if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume().catch(() => { /* not yet allowed */ }); }

  /** Call from inside the first click. `out` lets the music run through another node than the speakers. Calling it again does no harm. */
  attach(ctx: AudioContext, out: AudioNode = ctx.destination): void {
    if (!this.ctx) {
      this.ctx = ctx; this.out = ctx.createGain(); this.room = ctx.createGain(); this.wall = ctx.createBiquadFilter(); this.wall.type = 'lowpass'; this.wall.Q.value = 0.6; const [g, hz] = this.mood(); this.out.gain.value = this.loud ** 2; this.room.gain.value = g; this.wall.frequency.value = hz;
      this.wall.connect(this.room).connect(this.out).connect(out); this.decks = [new Deck(this.parts, ctx, this.wall), new Deck(this.parts, ctx, this.wall)]; for (const d of this.decks) this.listen(d); if (!this.songs.length) void this.ready.then(() => this.songs.length ? undefined : this.list());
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

  /** Pause keeps the song of the scene before it, the finish has the home songs. */
  enter(scene: Scene): void { if (scene === this.scene) return; this.scene = scene; this.guest = null; if (scene !== 'pause') this.before = scene; this.bad.clear(); this.sync(); }
  /** The other kind of songs, listened to from the menu. Until the scene changes. */ private guest: Use | null = null;
  /** Which songs this moment asks for. Null is silence. */
  private get wants(): Pool | null { const s = this.scene === 'pause' ? this.before : this.scene; return s === 'off' || s === 'pause' ? null : this.guest ? this.pools[this.guest] : s !== 'drive' ? this.pools.home : this.driving ? this.pools.drive : null; }
  private mood(): [gain: number, hz: number] { return this.scene === 'pause' ? [db(PAUSE_DB), PAUSE_HZ] : [this.scene === 'drive' ? db(DRIVE_DB) : 1, 20000]; }
  private fit(s: Song): boolean { return !this.off.has(s.id) && !this.bad.has(s.id); }
  /** What comes next: every song once in random order, then again in a new order that does not begin with the last one. */
  private peek(p: Pool): Song | null {
    p.queue = p.queue.filter(s => this.fit(s)); if (p.queue.length) return p.queue[0];
    const q = p.queue = this.songs.filter(s => s.use === p.use && this.fit(s)); for (let i = q.length - 1; i > 0; i--) { const k = Math.floor(this.parts.random() * (i + 1)); [q[i], q[k]] = [q[k], q[i]]; }
    const first = p.now || p.past.length ? -1 : q.findIndex(s => s.id === OPENER); if (first > 0) q.unshift(...q.splice(first, 1)); if (q.length > 1 && q[0] === p.now) q.push(q.shift()!); return q[0] ?? null;
  }
  private step(p: Pool): Song | null { const n = this.peek(p); if (p.now) { p.past.push(p.now); if (p.past.length > 40) p.past.shift(); } p.now = n; p.at = 0; p.queue.shift(); return n; }

  /** Brings the players in line with what is wanted. May be called at any time. */
  private sync(): void {
    if (this.ctx) {
      const t = this.ctx.currentTime, [g, hz] = this.mood(), slow = this.scene === 'pause' ? 0.08 : 0.3; if (this.scene !== 'off') { this.room.gain.setTargetAtTime(g, t, slow); this.wall.frequency.setTargetAtTime(hz, t, slow); }
      const p = this.on && !this.away ? this.wants : null, was = p?.now ?? null;
      if (p && (!was || !this.fit(was) || (this.live?.song !== was && p.at > was.seconds - TAIL))) this.step(p);
      if (p?.now) this.cue(p.now, p.now === was ? -1 : 0, FADE); else { this.coming = null; for (const d of this.decks) d.rest(p || (this.on && !this.away) ? FADE : STOP); } // a scene without music fades gently, a button acts at once
    }
    this.onChange?.();
  }
  /** Starts a song. The one before plays on until the new one really sounds, so a slow connection makes no gap. `at` below 0: go on where it was. */
  private cue(song: Song, at: number, fade: number): void {
    const go = at < 0 && this.live?.song === song, free = this.decks.filter(d => d !== this.live), d = go ? this.live! : free.find(q => q.song === song) ?? free[0];
    if (this.coming !== d) this.coming?.rest(0); if (go) { this.coming = null; if (d.wanted) { d.fade(1, STOP); return; } } else this.coming = d;
    const held = d.song === song, turn = d.wake(), start = () => {
      if (turn !== d.turn) return; if (!held) d.load(song, Math.max(0, at < 0 ? this.pools[song.use].at : at)); else if (at >= 0 && d.position !== at) d.seek(at);
      d.el.play().then(() => { if (turn === d.turn) this.sounds(d, fade); }, (e: unknown) => { if (turn === d.turn) this.refuse(d, e); });
    };
    // Two quick presses on "next": the player to be reloaded still fades out, and cutting it off would click
    if ((!held || at >= 0) && d.level > 0.02) { d.fade(0, 0.04, true); setTimeout(start, 50); } else start();
  }
  private sounds(d: Deck, fade: number): void {
    const old = this.live === d ? null : this.live, cross = old?.wanted; this.live = d; this.coming = null; this.refused = false; d.fade(1, cross ? fade : STOP); old?.rest(fade);
    if (d.song && this.told !== d.song) { this.told = d.song; this.onSong?.(d.song); } this.onChange?.();
  }
  private refuse(d: Deck, e: unknown): void {
    const why = (e as { name?: string } | null)?.name; if (why === 'AbortError') return; if (why !== 'NotAllowedError') { this.fail(d); return; }
    if (this.coming === d) this.coming = null; d.rest(0); if (!this.refused) { this.refused = true; this.parts.gesture(() => { this.refused = false; this.resume(); this.sync(); }); } this.onChange?.();
  }
  /** Missing, broken or not playable here: on to the next song. When every song has failed there is silence. */
  private fail(d: Deck): void { if (!d.song) return; const needed = d.wanted; console.warn(`Music: ${d.song.id} cannot be played`); this.bad.add(d.song.id); d.empty(); if (this.coming === d) this.coming = null; if (this.live === d) this.live = null; if (needed) this.sync(); }
  private tick(d: Deck): void {
    if (d !== this.live || !d.wanted || !d.song) return; const p = this.pools[d.song.use], left = d.duration - d.position; p.at = d.position; if (this.coming || p.now !== d.song) return;
    if (left < FADE) { this.advance(d); return; } if (left < PRELOAD) { const n = this.peek(p), free = this.decks.find(q => q !== d)!; if (n && free.song !== n && free.el.paused) free.load(n, 0); }
  }
  private advance(d: Deck): void { const n = this.step(this.pools[d.song!.use]); if (n) this.cue(n, 0, FADE); else this.sync(); }

  // Controls

  next(): void { const p = this.wants; if (!p) return; this.bad.clear(); this.wish(); if (this.ctx && !this.away && this.step(p)) this.cue(p.now!, 0, SKIP); else this.sync(); this.onChange?.(); }
  /** Back to the start of the song, or in its first seconds to the song before. */
  prev(): void {
    const p = this.wants; if (!p) return; this.bad.clear(); this.wish(); let b: Song | undefined; if (this.position <= RESTART) while ((b = p.past.pop()) && !this.fit(b)) { /* switched off since */ }
    if (b && b !== p.now) { if (p.now) p.queue.unshift(p.now); p.now = b; p.at = 0; if (this.ctx && !this.away) this.cue(b, 0, SKIP); } else { p.at = 0; (this.live?.song === p.now ? this.live : this.coming)?.seek(0); this.sync(); } this.onChange?.();
  }
  /** Picked from the list: plays at once, whatever the scene, and is switched on if it was off. */
  play(id: string): void { const s = this.songs.find(q => q.id === id); if (!s) return; if (this.off.has(id)) this.enable(id, true); this.bad.clear(); this.guest = s.use; const p = this.pools[s.use]; if (p.now && p.now !== s) p.past.push(p.now); p.queue = p.queue.filter(q => q !== s); p.now = s; p.at = 0; this.wish(); if (this.ctx && !this.away) this.cue(s, 0, SKIP); this.onChange?.(); }
  /** Pressing next or back while the music is paused means: play. */
  private wish(): void { if (!this.on) { this.on = true; this.save(); } }
  toggle(): void { this.on = !this.on; this.bad.clear(); this.save(); this.sync(); }
  /** 0 to 1. Squared on its way to the speakers, because ears count in ratios. */
  get volume(): number { return this.loud; } set volume(v: number) { if (!Number.isFinite(v)) return; this.loud = Math.max(0, Math.min(1, v)); this.save(); if (this.ctx) this.out.gain.setTargetAtTime(this.loud ** 2, this.ctx.currentTime, 0.03); this.onChange?.(); }
  /** Music while driving, yes or no. The menus keep theirs. */
  get inDrive(): boolean { return this.driving; } set inDrive(v: boolean) { this.driving = v; this.save(); this.sync(); }
  /** The ids of all songs that are switched on. */
  get enabled(): ReadonlySet<string> { return new Set(this.songs.filter(s => !this.off.has(s.id)).map(s => s.id)); }
  enable(id: string, on: boolean): void {
    if (on) this.off.delete(id); else this.off.add(id); this.save(); const s = this.songs.find(q => q.id === id), p = s && this.pools[s.use];
    if (on && s && p && p.queue.length && p.now !== s && !p.queue.includes(s)) p.queue.splice(Math.floor(this.parts.random() * (p.queue.length + 1)), 0, s); // still in this round
    this.sync();
  }

  // For the display

  /** The song that plays, is paused or is about to start. Null in a silent scene. */
  get song(): Song | null { return this.wants?.now ?? null; }
  get playing(): boolean { return !!this.live?.wanted; }
  /** Seconds. */ get position(): number { const s = this.song; return !s ? 0 : this.live?.song === s && !this.coming ? this.live.position : this.pools[s.use].at; }
  get duration(): number { const s = this.song; return !s ? 0 : this.live?.song === s ? this.live.duration : s.seconds; }
}
