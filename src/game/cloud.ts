import { bring, type Data, join, NAMES, ofComputer, ofPlayer, same, type Slot, SLOTS, worth } from './saves.ts';
import { saved } from './sectors.ts';
import { type GameStorage, under } from './storage.ts';
import { type Run, type RunInfo, unpack } from './telemetry.ts';
import type { Vault } from './vault.ts';

export interface Player { id: string; name: string }
/** One line of a leaderboard. Times in thousandths of a second. */
export interface Place { rank: number; place: number; mine: boolean; name: string; car: string; night: boolean; tune: 'default' | 'own'; tyres: 'rally' | 'street'; mode: 'single' | 'career'; total: number; penalty: number; at: number }
export interface Board { players: number; /** The best time of all, for the gaps. */ first: number | null; me: Place | null; rows: Place[]; offset: number; page: number }
export interface Wanted { stage: string; dir: string; car: string; light: string; tune: string; offset: number }
/** Where a run has put the player among all with this car. `rank` is null while it could not be sent. */
export interface Ranked { at: number; state: 'sent' | 'waiting' | 'refused'; rank: number | null; players: number; best: number | null }
/** Something to tell the player. `field`: which line of the form it is about. */
export class Trouble extends Error { constructor(message: string, readonly status: number, readonly field?: string, readonly body: Record<string, unknown> = {}) { super(message); } }

/** What both sides had when they last agreed. */
interface Synced { rev: number; dirty?: boolean; base?: Data | null }
type Sync = Partial<Record<Slot, Synced>>;
type Saves = Partial<Record<Slot, { rev: number; data: Data }>>;
interface Parts { store: GameStorage; vault: Vault; /** Nothing that is stored is being worked with: it may be exchanged. */ idle(): boolean; /** Somebody drives: no work on the side. */ racing(): boolean; /** The store holds something else now: read it again. */ adopt(): void; /** The state of the account has changed, for the screens. */ told(): void; fetch?: typeof fetch; address?: string; /** So long a drive waits for a ghost from the server, in ms. For tests. */ brief?: number }

const WHO = 'grus-account', SYNC = 'grus-sync', NO_LINE = 'The server cannot be reached. Try again in a moment.';
const read = (t: string | null): Data | null => { try { const q: unknown = JSON.parse(t ?? 'null'); return q && typeof q === 'object' && !Array.isArray(q) ? q as Data : null; } catch { return null; } };
const BIT = 1200, FRESH = 45_000, /** A server on a free plan sleeps when nobody plays, and takes up to a minute to get up. */ PATIENCE = 75_000, /** So long a result may say that it is being sent. */ SOON = 8000;

/**
 * The account of a player. The browser stays the place where the game reads and writes, so it works without a connection; this class keeps the server alike.
 *
 * - Everybody has a save of his own in the browser, see `owner` in storage.ts. Without an account nothing is ever sent.
 * - Every write marks its part as changed. Changed parts go to the server a moment later, never while somebody drives, and again until it has worked.
 * - The server takes a part only on top of the version the browser knows. If another device was quicker, both are put together (saves.ts).
 * - Finished runs wait in the vault until the server has them.
 */
export class Cloud {
  /** Who plays here, also without a connection. */ player: Player | null = null; /** The server does not know this browser any more: play goes on, but nothing is sent before the next login. */ expired = false; /** The last attempt has failed. */ offline = false;
  private sync: Sync = {}; private timer: ReturnType<typeof setTimeout> | undefined; private late = 0; private chain: Promise<unknown> = Promise.resolve(); private seen = 0; private stale: ReturnType<typeof setTimeout> | undefined; private missed = false; private ghosts: Record<string, number> | null = null; private left = 0; private going = false;
  private get store(): GameStorage { return this.parts.store; }
  /** What this tab last loaded or edited, which may be older than the shared browser copy. */
  private loaded: Partial<Record<Slot, string | null>> = {};
  private recordings = new Set<Promise<boolean>>();
  constructor(private parts: Parts) {
    const who = read(this.store.getItem(WHO)); if (typeof who?.id === 'string' && typeof who.name === 'string') this.be({ id: who.id, name: who.name });
    this.remember();
    this.store.beforeWrite = (key, value) => {
      const slot = NAMES.find(s => SLOTS[s] === key);
      if (!slot || slot === 'times' || this.going) return value; // sectors already read the latest on each write
      const base = this.loaded[slot], shared = this.store.getItem(key);
      this.loaded[slot] = value; // the game continues editing its own copy until the next safe reload
      if (shared === base || shared === value) return value;
      const other = read(shared), mine = read(value);
      if (!other || !mine) return value;
      this.missed = true;
      this.heard(under(this.store.owner, key));
      return JSON.stringify(join(slot, read(base ?? null), mine, other));
    };
    this.store.onWrite = key => { const slot = NAMES.find(s => SLOTS[s] === key); if (slot && this.player && !this.going) this.touched(slot); };
  }
  private remember(): void { for (const slot of NAMES) if (slot !== 'times') this.loaded[slot] = this.store.getItem(SLOTS[slot]); }
  private adopt(): void { this.missed = false; this.remember(); this.parts.adopt(); }
  /** From here on the store reads and writes the save of this player. */
  private be(p: Player | null): void {
    clearTimeout(this.timer); this.timer = undefined; clearTimeout(this.stale); this.stale = undefined;
    this.forgetRegistration(); this.player = p; this.store.owner = p?.id ?? null; this.sync = {}; this.sync = this.known(); this.ghosts = null; this.seen = 0;
    this.expired = this.offline = this.missed = false; this.left = this.late = 0;
  }
  /** What the browser has written down about each part. One record for each, or two tabs would wipe out each other's marks. */
  private known(): Sync { return Object.fromEntries(NAMES.flatMap(s => { const q = this.marker(s); return q ? [[s, q]] : []; })); }
  private marker(slot: Slot): Synced | undefined {
    if (!this.player) return;
    const q = read(this.store.getItem(`@${this.player.id}/${SYNC}/${slot}`));
    if (!q || typeof q.rev !== 'number' || !Number.isSafeInteger(q.rev) || q.rev < 0) return;
    const last = this.sync[slot];
    return { rev: q.rev, dirty: !!q.dirty, base: q.base as Data | undefined ?? (last?.rev === q.rev ? last.base : undefined) };
  }
  private note(slot: Slot): void {
    if (!this.player) return;
    const key = `@${this.player.id}/${SYNC}/${slot}`, marker = this.sync[slot]!, value = JSON.stringify(marker);
    if (this.store.pending(SLOTS[slot])) this.store.hold(key, value);
    else {
      this.store.setItem(key, value);
      // The edit may fit while its original merge base does not. Prioritize a durable dirty marker.
      if (this.store.pending(key)) this.store.setItem(key, JSON.stringify({ rev: marker.rev, dirty: marker.dirty }));
      if (marker.dirty && this.store.pending(key)) {
        this.store.removeItem(key); // an obsolete clean marker would discard the edit on reload
        this.store.hold(key, value);
      }
    }
  }

  // ---- The line to the server ----
  private async ask(method: string, path: string, what?: unknown, more: RequestInit = {}): Promise<Response> {
    const raw = what instanceof Uint8Array, headers: Record<string, string> = { 'X-Grus': '1', ...(this.player ? { 'X-Player': this.player.id } : {}), ...(what === undefined ? {} : { 'Content-Type': raw ? 'application/octet-stream' : 'application/json' }) }; let r: Response;
    try { r = await (this.parts.fetch ?? fetch)(`${this.parts.address ?? ''}/api/${path}`, { method, headers, credentials: 'same-origin', signal: AbortSignal.timeout(PATIENCE), ...(what === undefined ? {} : { body: (raw ? what : JSON.stringify(what)) as BodyInit }), ...more }); } catch { throw new Trouble(NO_LINE, 0); }
    if (r.ok && /json|octet/.test(r.headers.get('content-type') ?? '')) return r;
    const q = read(await r.text().catch(() => null)); if (!q || typeof q.error !== 'string') throw new Trouble(NO_LINE, 0); // somebody answers, but not this game
    throw new Trouble(q.error, r.status, typeof q.field === 'string' ? q.field : undefined, q);
  }
  /** The answer as a whole. A line that breaks in the middle of it is no better than none. */
  private async json<T>(method: string, path: string, what?: unknown, more?: RequestInit): Promise<T> { const r = await this.ask(method, path, what, more); try { return await r.json() as T; } catch { throw new Trouble(NO_LINE, 0); } }
  /** A failure on the side: remember what it means, and whether trying again later makes sense. */
  private failed(e: unknown): boolean {
    if (!(e instanceof Trouble)) throw e; if (e.status === 401) this.expired = true; this.offline = e.status === 0 || e.status >= 500; return this.offline || e.status === 429;
  }
  /** One after the other, or two answers could overtake each other. */
  private queue<T>(work: () => Promise<T>): Promise<T> { const p = this.chain.then(work, work); this.chain = p.catch(() => undefined); return p; }

  // ---- The save ----
  /** The edit has been reconciled with the shared copy. Keep its revision, including saves made by other tabs. */
  private touched(slot: Slot): void {
    const was = this.sync[slot]?.dirty;
    this.sync[slot] = { rev: 0, ...this.marker(slot), dirty: true };
    this.note(slot); if (!was) this.parts.told(); this.soon();
  }
  private soon(ms = BIT): void {
    if (this.timer !== undefined || !this.player || this.expired) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (this.parts.racing()) this.soon();
      else if (this.offline && !this.seen && this.parts.idle()) this.visit(true);
      else void this.send();
    }, ms);
    (this.timer as { unref?(): void }).unref?.();
  }
  private local(slot: Slot): Data | null { const d = read(this.store.getItem(SLOTS[slot])); return d && slot === 'settings' ? ofPlayer(d) : d; }
  private put(slot: Slot, d: Data): void { this.going = true; try { this.store.setItem(SLOTS[slot], JSON.stringify(slot === 'settings' ? { ...ofPlayer(d), ...ofComputer(read(this.store.getItem(SLOTS.settings)) ?? {}) } : d)); } finally { this.going = false; } }
  /** Both now have this. Times need no memory of it, for they only ever get better. */
  private agree(slot: Slot, rev: number, d: Data, dirty = false): void { this.sync[slot] = { rev, ...(slot === 'times' ? {} : { base: d }), ...(dirty ? { dirty } : {}) }; }
  get unsaved(): boolean { return NAMES.some(s => this.sync[s]?.dirty); }
  /** Sends everything that has changed, then the runs. Returns whether the server has it all. */
  send(): Promise<boolean> {
    return this.queue(async () => {
      const me = this.player, a = await this.push();
      if (this.player !== me) return false;
      let b = false;
      if (a || !this.offline) b = await this.runs();
      else if (me) {
        const pending = await this.parts.vault.unsent(me.id);
        if (this.player !== me) return false;
        this.left = pending.length;
      }
      this.parts.told(); return a && b && !this.unsaved && me === this.player;
    });
  }
  private async push(keep = false): Promise<boolean> {
    const me = this.player; let later = false;
    this.sync = this.known(); // logout and retries also need to flush pending edits made in another tab
    if (!me || this.expired) return !this.unsaved;
    for (const slot of NAMES) for (let turn = 0; turn < 5; turn++) {
      // Earlier writes may have taken seconds. Read data and revision together immediately before this request.
      const s = this.marker(slot); if (!s?.dirty) break;
      this.sync[slot] = s;
      const d = this.local(slot); if (!d || s.rev && s.base && same(d, s.base)) { delete s.dirty; this.note(slot); break; }
      try {
        const q = await this.json<{ rev: number }>('PUT', `saves/${slot}`, { base: s.rev, data: d }, keep && JSON.stringify(d).length < 50_000 ? { keepalive: true } : {});
        if (this.player !== me) return false;
        this.offline = false;
        const current = this.marker(slot);
        if (!current) return false;
        if (current.rev >= q.rev) this.sync[slot] = current; // a newer answer has already arrived in another tab
        else { this.agree(slot, q.rev, d, !same(this.local(slot), d)); this.note(slot); }
      } catch (e) {
        if (this.player !== me) return false; const theirs = e instanceof Trouble && e.status === 409 ? e.body : null;
        if (!theirs) { if (this.failed(e)) { this.again(); return false; } if (this.expired) return false; console.warn(`Not saved: ${slot}`, e); break; } // this part is refused, the others need not suffer for it
        const current = this.marker(slot);
        if (!current) return false;
        if (current.rev !== s.rev) { if (turn === 4 && current.dirty) later = true; continue; }
        const idle = this.parts.idle(); if (!idle && slot !== 'times') { later = true; break; } // the game is using what would be exchanged. Times it reads anew every time
        const other = theirs.data as Data | null; if (other) { const both = join(slot, s.base ?? null, this.local(slot) ?? {}, other); this.put(slot, both); this.agree(slot, Number(theirs.rev), other, !same(both, other)); } else this.sync[slot] = { rev: 0, dirty: true }; this.note(slot); if (idle) this.adopt();
      }
      if (turn === 4 && this.sync[slot]?.dirty) later = true;
    }
    this.sync = this.known();
    if (later) this.again(); else if (!this.offline) this.late = 0; return !this.unsaved;
  }
  /** Tries again after a while, and less often the longer it takes. */
  private again(): void { this.late = Math.min(120_000, (this.late || 4000) * 2); this.soon(this.late); }
  /** Fetches what other devices have saved and puts it together with what is here. */
  private async pull(): Promise<void> {
    const me = this.player; if (!me) return;
    const before = this.known(), q = await this.json<{ user: Player; saves: Saves }>('GET', 'saves');
    if (this.player !== me) return; this.offline = false; this.expired = false; this.ghosts = null; // another device may have set a faster time
    if (!this.parts.idle()) return; // later, on the next screen where nothing is being worked with
    if (q.user.name !== me.name) { me.name = q.user.name; this.store.setItem(WHO, JSON.stringify(me)); } if (this.take(q.saves, before)) this.adopt(); if (this.unsaved) this.soon();
  }
  /** Puts the server's save together with the one in the browser. Returns whether the game has to read it again. */
  private take(saves: Saves, before: Sync): boolean {
    const had = this.sync; let news = false; this.sync = this.known();
    for (const slot of NAMES) {
      const t = saves[slot], s = this.sync[slot], mine = this.local(slot);
      if (slot !== 'times' && this.loaded[slot] !== this.store.getItem(SLOTS[slot])) news = true;
      if (s && s.rev > (t?.rev ?? 0)) {
        if (before[slot]?.rev !== s.rev) continue; // a newer answer arrived during this request
        // A database restore can put the server behind a revision this browser had already confirmed.
        if (mine) {
          this.sync[slot] = { rev: t?.rev ?? 0, dirty: true, base: slot === 'times' ? undefined : t?.data };
          this.note(slot); continue;
        }
      }
      if (!t) { if (mine) { this.sync[slot] = { rev: 0, dirty: true }; this.note(slot); } continue; }
      if (had[slot]?.rev !== t.rev) news = true; // also if another tab has fetched it already: this one still works with the old one
      // The data and its revision are separate storage entries. A clean marker alone cannot prove the local copy survived.
      if (s?.rev === t.rev && mine && (s.dirty || same(mine, t.data))) continue;
      const both = mine && (s?.dirty || slot === 'times' || !s && Object.keys(mine).length > 0) ? join(slot, s?.base ?? null, mine, t.data) : t.data;
      if (!same(both, mine)) { this.put(slot, both); news = true; }
      this.agree(slot, t.rev, t.data, !same(both, t.data)); this.note(slot);
    }
    this.seen = Date.now(); return news;
  }
  /** At the start, on every screen where nothing is being worked with, when the player comes back to this tab, and when the connection is back. `now`: do not wait until it is due. */
  visit(now = false): void {
    if (!this.player || !now && (this.expired || Date.now() - this.seen < FRESH)) return; if (!this.parts.idle()) { this.seen = 0; if (this.unsaved || this.left) this.soon(); return; }
    const me = this.player;
    this.seen = Date.now(); void this.queue(async () => {
      if (this.player !== me) return;
      try { await this.pull(); if (!this.parts.idle()) this.seen = 0; }
      catch (e) { if (this.player !== me) return; this.seen = 0; if (this.failed(e)) this.again(); }
      this.parts.told();
    }).then(() => { if (this.player === me && !this.offline) return this.send(); }).catch(e => console.error(e));
  }
  /** Another tab has written something. What this one holds in its hands is old then, and must not be written back. */
  heard(key: string | null): void {
    if (key === WHO || key === null) { this.follow(); return; } if (this.stale !== undefined || !NAMES.some(s => s !== 'times' && under(this.store.owner, SLOTS[s]) === key)) return; // times are read anew every time
    this.stale = setTimeout(() => { this.stale = undefined; this.missed = true; this.catchUp(); }, 150);
  }
  /** Reads what another tab has written, now or on the next screen where nothing is being worked with. */
  private catchUp(): void { if (!this.missed || !this.parts.idle()) return; this.sync = this.known(); this.adopt(); this.parts.told(); }
  /** The tab is going away: what is small enough still makes it. The rest is sent at the next visit. */
  leave(): void { if (this.player && !this.expired && this.unsaved) void this.queue(() => this.push(true)); }
  /** Another tab has logged in or out, or written something. Only when nothing is being worked with. */
  follow(): void {
    if (!this.parts.idle()) return;
    const who = read(this.store.getItem(WHO)), id = typeof who?.id === 'string' ? who.id : null;
    if (id === (this.player?.id ?? null)) { this.catchUp(); return; }
    this.be(id ? { id, name: String(who!.name) } : null); this.adopt(); this.parts.told(); this.visit(true);
  }

  // ---- In and out ----
  async login(username: string, password: string): Promise<void> { this.forgetRegistration(); await this.enter('login', { username, password }); }
  /** A new player keeps what has been driven in this browser so far. */
  async register(username: string, password: string, confirm: string): Promise<void> {
    const again = this.unheard === username; this.forgetRegistration();
    try { await this.enter('register', { username, password, confirm }); } catch (e) {
      if (!(e instanceof Trouble)) throw e; if (e.status === 0 || e.status >= 500) this.unheard = username; if (!again || e.status !== 409) throw e;
      await this.enter('login', { username, password }).catch(() => { throw e; }); // authenticate again with the newly entered password
      // The response might also have been lost for an existing account. Ask before combining its progress.
      if (NAMES.some(slot => this.sync[slot]?.rev)) return;
    }
    await this.carry().catch(e => { if (!(e instanceof Trouble)) throw e; }); // then the account page still offers it
  }
  /** A retry can recover a lost registration response. Only the name is remembered. */
  private unheard: string | null = null;
  forgetRegistration(): void { this.unheard = null; }
  private enter(how: string, what: Data): Promise<void> {
    return this.queue(async () => {
      const previous = this.player?.id, before = this.known();
      const q = await this.json<{ user: Player; saves: Saves }>('POST', how, what); if (!q.user || !q.saves) throw new Trouble(NO_LINE, 0); // nothing saved is an empty list, never a missing one
      // The answer holds the save as well, and nothing below waits: at no moment does the game hold one player's save and write it into another's
      const fresh = this.player?.id !== q.user.id, here = ofComputer(read(this.store.getItem(SLOTS.settings)) ?? {}); clearTimeout(this.timer); this.timer = undefined; this.be(q.user); this.store.setItem(WHO, JSON.stringify(q.user)); this.offline = false;
      if (fresh && !this.store.getItem(SLOTS.settings)) { this.going = true; try { this.store.setItem(SLOTS.settings, JSON.stringify(here)); } finally { this.going = false; } } // the picture stays as this computer needs it
      const news = this.take(q.saves, previous === q.user.id ? before : {}); if (fresh || news) this.adopt(); this.parts.told(); this.soon(0);
    });
  }
  /** The save without an account. */
  private guest(): Partial<Record<Slot, Data | null>> {
    const at = { getItem: (k: string) => this.raw(() => this.store.getItem(k)), setItem: () => undefined }, times = read(at.getItem(SLOTS.times)) ?? {}, first = '4647-5090', old = at.getItem('gravel-best') ? saved(at, first) : null; if (old) times[first] = old; // a time from the very first version
    return { ...Object.fromEntries(NAMES.map(s => [s, read(at.getItem(SLOTS[s]))])), times: Object.keys(times).length ? times : null };
  }
  private raw<T>(f: () => T): T {
    const owner = this.store.owner, going = this.going;
    this.store.owner = null; this.going = true;
    try { return f(); } finally { this.store.owner = owner; this.going = going; }
  }
  /** Has somebody driven here without an account? */
  get found(): boolean { if (!this.player) return false; const g = this.guest(); return worth(this.clash ? { ...g, career: { ...g.career, season: null } } : g); }
  /** Both have a championship on its way, and one can only drive in one: the one without an account stays where it is. */
  get clash(): boolean {
    const guest = this.guest().career?.season, account = this.local('career')?.season;
    return !!this.player && !!guest && !!account && !same(guest, account);
  }
  /** What was driven without an account moves into this one. */
  async carry(): Promise<void> {
    const me = this.player; if (!me) return;
    await Promise.all(this.recordings);
    if (this.player !== me) return;
    const g = this.guest(), stays = this.clash ? { version: 1, season: g.career!.season, past: [] } : null;
    for (const slot of NAMES) {
      const d = g[slot]; if (!d) continue;
      const mine = this.local(slot), both = bring(slot, slot === 'settings' && mine && !Object.keys(mine).length ? null : mine, slot === 'settings' ? ofPlayer(d) : d);
      if (!same(both, mine) || this.store.pending(SLOTS[slot]) || this.store.pending(`@${me.id}/${SYNC}/${slot}`)) {
        this.put(slot, both); this.touched(slot);
      }
      if (this.store.pending(SLOTS[slot]) || this.store.pending(`@${me.id}/${SYNC}/${slot}`)) {
        this.adopt(); throw new Trouble('Browser storage is full. Your guest save is still here. Free some space and try again.', 0);
      }
    }
    if (!await this.parts.vault.give(me.id)) { this.adopt(); throw new Trouble('The browser could not hand over your runs. Try again.', 0); }
    if (this.player !== me) return;
    if (!same(g, this.guest())) { this.adopt(); throw new Trouble('Another tab changed the guest save. Try again.', 0); }
    this.raw(() => { for (const s of NAMES) if (s !== 'settings') this.store.removeItem(SLOTS[s]); this.store.removeItem('gravel-best'); if (stays) this.store.setItem(SLOTS.career, JSON.stringify(stays)); if (g.settings) this.store.setItem(SLOTS.settings, JSON.stringify(ofComputer(g.settings))); });
    this.adopt(); this.parts.told(); void this.send();
  }
  /** Logout closes the server session and clears synced data. Only an explicit discard also drops unfinished uploads. */
  async logout(anyway = false): Promise<boolean> {
    const me = this.player; if (!me) return true;
    await Promise.all(this.recordings);
    if (this.player !== me) return true;
    const all = await this.send(); if (!all && !anyway) return false;
    await this.queue(async () => {
      if (this.player !== me) return;
      try { await this.ask('POST', 'logout'); } catch (e) { if (!(e instanceof Trouble) || e.status !== 401) throw e; }
    });
    if (this.player !== me) return true;
    const here = ofComputer(read(this.store.getItem(SLOTS.settings)) ?? {});
    for (const s of NAMES) {
      // Another tab may have finished a stage while the logout request was pending. Keep those changes for the next login.
      if (!anyway && this.marker(s)?.dirty) continue;
      this.store.removeItem(SLOTS[s]); this.store.removeItem(`@${me.id}/${SYNC}/${s}`);
    }
    if (read(this.store.getItem(WHO))?.id === me.id) this.store.removeItem(WHO);
    this.be(null);
    this.raw(() => this.store.setItem(SLOTS.settings, JSON.stringify({ ...ofPlayer(read(this.store.getItem(SLOTS.settings)) ?? {}), ...here })));
    this.adopt(); this.parts.told();
    await this.parts.vault.drop(me.id, !anyway); return true;
  }

  // ---- Runs ----
  /** A run is over: keep it, and send it if there is an account. `told` hears where it has ended up. */
  async drove(run: Run, told: (r: Ranked) => void): Promise<void> {
    const me = this.player, recording = this.parts.vault.keep(run, me?.id ?? '', !!me);
    if (me) this.waits.set(run.info.at, told);
    this.recordings.add(recording);
    try { await recording; } finally { this.recordings.delete(recording); }
    if (!me || this.player !== me) { this.waits.delete(run.info.at); return; }
    const waiting = (): void => this.waits.get(run.info.at)?.({ at: run.info.at, state: 'waiting', rank: null, players: 0, best: null }), slow = setTimeout(waiting, SOON);
    await this.send().catch(e => console.error('Not sent', e)); clearTimeout(slow); waiting(); this.waits.delete(run.info.at);
  }
  private waits = new Map<number, (r: Ranked) => void>();
  private async runs(): Promise<boolean> {
    const me = this.player; if (!me) return true;
    const l = await this.parts.vault.unsent(me.id);
    if (this.player !== me) return false; // a storage event may have switched players while IndexedDB was reading
    this.left = l.length; if (this.expired) return !l.length;
    for (const w of l) {
      let r: Ranked | null = null;
      try { const q = await this.json<Omit<Ranked, 'at' | 'state'>>('POST', 'laps', w.bytes); r = { at: w.at, state: 'sent', rank: q.rank, players: q.players, best: q.best }; }
      catch (e) { if (this.player !== me) return false; if (!(e instanceof Trouble) || e.status !== 422 && e.status !== 413) { if (this.failed(e)) this.again(); return false; } console.warn('A run was not accepted:', e.body.why ?? e.message); r = { at: w.at, state: 'refused', rank: null, players: 0, best: null }; }
      if (this.player !== me) return false;
      this.offline = false; await this.parts.vault.sent(me.id, w);
      if (this.player !== me) return false;
      this.left--; if (r.state === 'sent') this.ghosts = null; this.waits.get(w.at)?.(r); this.waits.delete(w.at); this.parts.told();
      if (this.parts.racing()) { this.soon(); return !this.left; } // the next stage has begun: the others can wait
    }
    return true;
  }
  /** Runs that still have to be sent. */ get waiting(): number { return this.left; }
  /** The fastest recording under these names, from here or from another device. */
  async ghost(keys: string[]): Promise<Run | null> {
    const me = this.player, mine = await this.parts.vault.best(keys, me?.id ?? '');
    if (this.player !== me) return null;
    if (!me || this.expired) return mine;
    const soon = (): RequestInit => ({ signal: AbortSignal.timeout(this.parts.brief ?? 5000) }); // the start does not wait for a server that sleeps
    try {
      const g = this.ghosts ?? (await this.json<{ ghosts: Record<string, number> }>('GET', 'ghosts', undefined, soon())).ghosts;
      if (this.player !== me) return null;
      this.ghosts = g;
      const key = keys.filter(k => g[k]).sort((a, b) => g[a] - g[b])[0]; if (!key || mine && mine.info.total * 1000 <= g[key] + 1) return mine;
      const run = await unpack(new Uint8Array(await (await this.ask('GET', `ghost?key=${encodeURIComponent(key)}`, undefined, soon())).arrayBuffer()));
      if (this.player !== me) return null;
      if ((run.info as RunInfo).key !== key) return mine;
      await this.parts.vault.keep(run, me.id); return this.player === me ? run : null;
    } catch { return this.player === me ? mine : null; } // no connection, or a recording this version cannot read
  }
  /** One page of a leaderboard. Everybody may look. */
  async board(w: Wanted): Promise<Board> { return this.json<Board>('GET', `leaderboard?${new URLSearchParams(Object.entries(w).map(([k, v]) => [k, String(v)]))}`); }
}
