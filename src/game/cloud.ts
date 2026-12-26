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
  constructor(private parts: Parts) {
    const who = read(this.store.getItem(WHO)); if (typeof who?.id === 'string' && typeof who.name === 'string') this.be({ id: who.id, name: who.name });
    this.store.onWrite = key => { const slot = NAMES.find(s => SLOTS[s] === key); if (slot && this.player && !this.going) this.touched(slot); };
  }
  /** From here on the store reads and writes the save of this player. */
  private be(p: Player | null): void { this.player = p; this.store.owner = p?.id ?? null; this.sync = this.known(); this.ghosts = null; this.seen = 0; this.expired = false; }
  /** What the browser has written down about each part. One record for each, or two tabs would wipe out each other's marks. */
  private known(): Sync { const p = this.player; return p ? Object.fromEntries(NAMES.flatMap(s => { const q = read(this.store.getItem(`@${p.id}/${SYNC}/${s}`)); return q ? [[s, q]] : []; })) : {}; }
  private note(slot: Slot): void { if (this.player) this.store.setItem(`@${this.player.id}/${SYNC}/${slot}`, JSON.stringify(this.sync[slot])); }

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
  /** What has just been written was made from the state this tab knows, and that is what goes on record with it: if another tab was further, the server says so and both are put together. */
  private touched(slot: Slot): void { const s = this.sync[slot] ??= { rev: 0 }, was = s.dirty; s.dirty = true; this.note(slot); if (!was) this.parts.told(); this.soon(); }
  private soon(ms = BIT): void { if (this.timer !== undefined || !this.player || this.expired) return; this.timer = setTimeout(() => { this.timer = undefined; if (this.parts.racing()) this.soon(); else void this.send(); }, ms); (this.timer as { unref?(): void }).unref?.(); }
  private local(slot: Slot): Data | null { const d = read(this.store.getItem(SLOTS[slot])); return d && slot === 'settings' ? ofPlayer(d) : d; }
  private put(slot: Slot, d: Data): void { this.going = true; try { this.store.setItem(SLOTS[slot], JSON.stringify(slot === 'settings' ? { ...ofPlayer(d), ...ofComputer(read(this.store.getItem(SLOTS.settings)) ?? {}) } : d)); } finally { this.going = false; } }
  /** Both now have this. Times need no memory of it, for they only ever get better. */
  private agree(slot: Slot, rev: number, d: Data, dirty = false): void { this.sync[slot] = { rev, ...(slot === 'times' ? {} : { base: d }), ...(dirty ? { dirty } : {}) }; }
  get unsaved(): boolean { return NAMES.some(s => this.sync[s]?.dirty); }
  /** Sends everything that has changed, then the runs. Returns whether the server has it all. */
  send(): Promise<boolean> { return this.queue(async () => { const a = await this.push(), me = this.player; let b = false; if (a || !this.offline) b = await this.runs(); else if (me) this.left = (await this.parts.vault.unsent(me.id)).length; this.parts.told(); return a && b; }); } // whoever has just waited in vain need not do so again for the runs
  private async push(keep = false): Promise<boolean> {
    const me = this.player; let later = false; if (!me || this.expired) return !this.unsaved;
    for (const slot of NAMES) for (let turn = 0; this.sync[slot]?.dirty && turn < 5; turn++) {
      const s = this.sync[slot]!, d = this.local(slot); if (!d || s.rev && s.base && same(d, s.base)) { delete s.dirty; this.note(slot); break; }
      try {
        const q = await this.json<{ rev: number }>('PUT', `saves/${slot}`, { base: s.rev, data: d }, keep && JSON.stringify(d).length < 50_000 ? { keepalive: true } : {});
        if (this.player !== me) return false; this.offline = false; this.agree(slot, q.rev, d, !same(this.local(slot), d)); this.note(slot); // something may have been written in the meantime
      } catch (e) {
        if (this.player !== me) return false; const theirs = e instanceof Trouble && e.status === 409 ? e.body : null;
        if (!theirs) { if (this.failed(e)) { this.again(); return false; } if (this.expired) return false; console.warn(`Not saved: ${slot}`, e); break; } // this part is refused, the others need not suffer for it
        const idle = this.parts.idle(); if (!idle && slot !== 'times') { later = true; break; } // the game is using what would be exchanged. Times it reads anew every time
        const other = theirs.data as Data | null; if (other) { const both = join(slot, s.base ?? null, this.local(slot) ?? {}, other); this.put(slot, both); this.agree(slot, Number(theirs.rev), other, true); } else this.sync[slot] = { rev: 0, dirty: true }; this.note(slot); if (idle) this.parts.adopt();
      }
    }
    if (later) this.again(); else this.late = 0; return !this.unsaved;
  }
  /** Tries again after a while, and less often the longer it takes. */
  private again(): void { this.late = Math.min(120_000, (this.late || 4000) * 2); this.soon(this.late); }
  /** Fetches what other devices have saved and puts it together with what is here. */
  private async pull(): Promise<void> {
    const me = this.player; if (!me) return; const q = await this.json<{ user: Player; saves: Saves }>('GET', 'saves');
    if (this.player !== me) return; this.offline = false; this.expired = false; if (!this.parts.idle()) return; // later, on the next screen where nothing is being worked with
    if (q.user.name !== me.name) { me.name = q.user.name; this.store.setItem(WHO, JSON.stringify(me)); } if (this.take(q.saves)) this.parts.adopt(); if (this.unsaved) this.soon();
  }
  /** Puts the server's save together with the one in the browser. Returns whether the game has to read it again. */
  private take(saves: Saves): boolean {
    const had = this.sync; let news = false; this.sync = this.known();
    for (const slot of NAMES) {
      const t = saves[slot], s = this.sync[slot], mine = this.local(slot); if (!t) { if (mine) { this.sync[slot] = { rev: 0, dirty: true }; this.note(slot); } continue; }
      if (had[slot]?.rev !== t.rev) news = true; // also if another tab has fetched it already: this one still works with the old one
      if (s?.rev === t.rev) continue; const both = mine && (s?.dirty || slot === 'times') ? join(slot, s?.base ?? null, mine, t.data) : t.data; if (!same(both, mine)) this.put(slot, both); this.agree(slot, t.rev, t.data, !same(both, t.data)); this.note(slot);
    }
    this.seen = Date.now(); return news;
  }
  /** At the start, on every screen where nothing is being worked with, when the player comes back to this tab, and when the connection is back. `now`: do not wait until it is due. */
  visit(now = false): void {
    if (!this.player || this.expired || !now && Date.now() - this.seen < FRESH) return; if (!this.parts.idle()) { this.seen = 0; if (this.unsaved || this.left) this.soon(); return; }
    this.seen = Date.now(); void this.queue(async () => { try { await this.pull(); if (!this.parts.idle()) this.seen = 0; } catch (e) { this.seen = 0; if (this.failed(e)) this.again(); } this.parts.told(); }).then(() => this.send()).catch(e => console.error(e));
  }
  /** Another tab has written something. What this one holds in its hands is old then, and must not be written back. */
  heard(key: string | null): void {
    if (key === WHO) { this.follow(); return; } if (this.stale !== undefined || !NAMES.some(s => s !== 'times' && under(this.store.owner, SLOTS[s]) === key)) return; // times are read anew every time
    this.stale = setTimeout(() => { this.stale = undefined; this.missed = true; this.catchUp(); }, 150);
  }
  /** Reads what another tab has written, now or on the next screen where nothing is being worked with. */
  private catchUp(): void { if (!this.missed || !this.parts.idle()) return; this.missed = false; this.sync = this.known(); this.parts.adopt(); this.parts.told(); }
  /** The tab is going away: what is small enough still makes it. The rest is sent at the next visit. */
  leave(): void { if (this.player && !this.expired && this.unsaved) void this.queue(() => this.push(true)); }
  /** Another tab has logged in or out, or written something. Only when nothing is being worked with. */
  follow(): void { this.catchUp(); const who = read(this.store.getItem(WHO)), id = typeof who?.id === 'string' ? who.id : null; if (id === (this.player?.id ?? null) || !this.parts.idle()) return; this.be(id ? { id, name: String(who!.name) } : null); this.parts.adopt(); this.parts.told(); this.visit(true); }

  // ---- In and out ----
  async login(username: string, password: string): Promise<void> { await this.enter('login', { username, password }); }
  /** A new player keeps what has been driven in this browser so far. */
  async register(username: string, password: string, confirm: string): Promise<void> {
    const who = JSON.stringify([username, password]), again = this.unheard === who; this.unheard = '';
    try { await this.enter('register', { username, password, confirm }); } catch (e) {
      if (!(e instanceof Trouble)) throw e; if (e.status === 0 || e.status >= 500) this.unheard = who; if (!again || e.status !== 409) throw e;
      await this.enter('login', { username, password }).catch(() => { throw e; }); // the first attempt did get through, only its answer was lost
    }
    await this.carry().catch(e => { if (!(e instanceof Trouble)) throw e; }); // then the account page still offers it
  }
  /** A registration that has never been answered. */ private unheard = '';
  private enter(how: string, what: Data): Promise<void> {
    return this.queue(async () => {
      const q = await this.json<{ user: Player; saves: Saves }>('POST', how, what); if (!q.user || !q.saves) throw new Trouble(NO_LINE, 0); // nothing saved is an empty list, never a missing one
      // The answer holds the save as well, and nothing below waits: at no moment does the game hold one player's save and write it into another's
      const fresh = this.player?.id !== q.user.id, here = ofComputer(read(this.store.getItem(SLOTS.settings)) ?? {}); clearTimeout(this.timer); this.timer = undefined; this.be(q.user); this.store.setItem(WHO, JSON.stringify(q.user)); this.offline = false;
      if (fresh && !this.store.getItem(SLOTS.settings)) { this.going = true; try { this.store.setItem(SLOTS.settings, JSON.stringify(here)); } finally { this.going = false; } } // the picture stays as this computer needs it
      const news = this.take(q.saves); if (fresh || news) this.parts.adopt(); this.parts.told(); this.soon(0);
    });
  }
  /** The save without an account. */
  private guest(): Partial<Record<Slot, Data | null>> {
    const at = { getItem: (k: string) => this.raw(() => this.store.getItem(k)), setItem: () => undefined }, times = read(at.getItem(SLOTS.times)) ?? {}, first = '4647-5090', old = at.getItem('gravel-best') ? saved(at, first) : null; if (old) times[first] = old; // a time from the very first version
    return { ...Object.fromEntries(NAMES.map(s => [s, read(at.getItem(SLOTS[s]))])), times: Object.keys(times).length ? times : null };
  }
  private raw<T>(f: () => T): T { const o = this.store.owner; this.store.owner = null; try { return f(); } finally { this.store.owner = o; } }
  /** Has somebody driven here without an account? */
  get found(): boolean { if (!this.player) return false; const g = this.guest(); return worth(this.clash ? { ...g, career: { ...g.career, season: null } } : g); }
  /** Both have a championship on its way, and one can only drive in one: the one without an account stays where it is. */
  get clash(): boolean { return !!this.player && !!this.guest().career?.season && !!this.local('career')?.season; }
  /** What was driven without an account moves into this one. */
  async carry(): Promise<void> {
    const me = this.player; if (!me) return; if (!await this.parts.vault.give(me.id)) throw new Trouble('The browser could not hand over your runs. Try again.', 0); if (this.player !== me) return; const g = this.guest(), stays = this.clash ? { version: 1, season: g.career!.season, past: [] } : null;
    for (const slot of NAMES) { const d = g[slot]; if (!d) continue; const mine = this.sync[slot]?.rev || slot !== 'settings' ? this.local(slot) : null, both = bring(slot, mine, slot === 'settings' ? ofPlayer(d) : d); if (!same(both, mine)) { this.put(slot, both); this.touched(slot); } }
    this.raw(() => { for (const s of NAMES) if (s !== 'settings') this.store.removeItem(SLOTS[s]); this.store.removeItem('gravel-best'); if (stays) this.store.setItem(SLOTS.career, JSON.stringify(stays)); if (g.settings) this.store.setItem(SLOTS.settings, JSON.stringify(ofComputer(g.settings))); });
    this.parts.adopt(); this.parts.told(); void this.send();
  }
  /** Returns false if something could not be saved yet; `anyway` leaves it behind. Nothing of the player stays in this browser, so it needs a connection: the server has to forget this browser as well. */
  async logout(anyway = false): Promise<boolean> {
    const me = this.player; if (!me) return true; const all = await this.send(); if (!all && !anyway) return false;
    await this.queue(async () => { try { await this.ask('POST', 'logout'); } catch (e) { if (!(e instanceof Trouble) || e.status !== 401) throw e; } }); if (this.player !== me) return true;
    clearTimeout(this.timer); this.timer = undefined; const here = ofComputer(read(this.store.getItem(SLOTS.settings)) ?? {}); for (const s of NAMES) this.store.removeItem(SLOTS[s]); for (const s of NAMES) this.store.removeItem(`@${me.id}/${SYNC}/${s}`); if (read(this.store.getItem(WHO))?.id === me.id) this.store.removeItem(WHO); // or another tab has somebody else by now
     await this.parts.vault.drop(me.id); this.be(null); this.offline = false;
    this.store.setItem(SLOTS.settings, JSON.stringify({ ...ofPlayer(read(this.store.getItem(SLOTS.settings)) ?? {}), ...here })); this.parts.adopt(); this.parts.told(); return true;
  }

  // ---- Runs ----
  /** A run is over: keep it, and send it if there is an account. `told` hears where it has ended up. */
  async drove(run: Run, told: (r: Ranked) => void): Promise<void> {
    const me = this.player; if (me) this.waits.set(run.info.at, told); await this.parts.vault.keep(run, me?.id ?? '', !!me); if (!me) return;
    const waiting = (): void => this.waits.get(run.info.at)?.({ at: run.info.at, state: 'waiting', rank: null, players: 0, best: null }), slow = setTimeout(waiting, SOON);
    await this.send().catch(e => console.error('Not sent', e)); clearTimeout(slow); waiting(); this.waits.delete(run.info.at);
  }
  private waits = new Map<number, (r: Ranked) => void>();
  private async runs(): Promise<boolean> {
    const me = this.player; if (!me) return true; const l = await this.parts.vault.unsent(me.id); this.left = l.length; if (this.expired) return !l.length;
    for (const w of l) {
      let r: Ranked | null = null;
      try { const q = await this.json<Omit<Ranked, 'at' | 'state'>>('POST', 'laps', w.bytes); r = { at: w.at, state: 'sent', rank: q.rank, players: q.players, best: q.best }; }
      catch (e) { if (this.player !== me) return false; if (!(e instanceof Trouble) || e.status !== 422 && e.status !== 413) { if (this.failed(e)) this.again(); return false; } console.warn('A run was not accepted:', e.body.why ?? e.message); r = { at: w.at, state: 'refused', rank: null, players: 0, best: null }; }
      if (this.player !== me) return false; this.offline = false; await this.parts.vault.sent(me.id, w); this.left--; if (r.state === 'sent') this.ghosts = null; this.waits.get(w.at)?.(r); this.waits.delete(w.at); this.parts.told();
      if (this.parts.racing()) { this.soon(); return !this.left; } // the next stage has begun: the others can wait
    }
    return true;
  }
  /** Runs that still have to be sent. */ get waiting(): number { return this.left; }
  /** The fastest recording under these names, from here or from another device. */
  async ghost(keys: string[]): Promise<Run | null> {
    const me = this.player, mine = await this.parts.vault.best(keys, me?.id ?? ''); if (!me || this.expired) return mine; const soon = (): RequestInit => ({ signal: AbortSignal.timeout(this.parts.brief ?? 5000) }); // the start does not wait for a server that sleeps
    try {
      this.ghosts ??= (await (await this.ask('GET', 'ghosts', undefined, soon())).json() as { ghosts: Record<string, number> }).ghosts; const g = this.ghosts, key = keys.filter(k => g[k]).sort((a, b) => g[a] - g[b])[0]; if (!key || mine && mine.info.total * 1000 <= g[key] + 1) return mine;
      const run = await unpack(new Uint8Array(await (await this.ask('GET', `ghost?key=${encodeURIComponent(key)}`, undefined, soon())).arrayBuffer())); if (this.player !== me || (run.info as RunInfo).key !== key) return mine; await this.parts.vault.keep(run, me.id); return run;
    } catch { return mine; } // no connection, or a recording this version cannot read
  }
  /** One page of a leaderboard. Everybody may look. */
  async board(w: Wanted): Promise<Board> { return this.json<Board>('GET', `leaderboard?${new URLSearchParams(Object.entries(w).map(([k, v]) => [k, String(v)]))}`); }
}
