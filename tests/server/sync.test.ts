/** One player in several browsers: the game's own save, sent to a real server and back. */
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Career } from '../../src/game/career/career.ts';
import { Cloud, type Ranked } from '../../src/game/cloud.ts';
import { bring, join, joinTimes, ofPlayer, same } from '../../src/game/saves.ts';
import { listed, saved, Sectors } from '../../src/game/sectors.ts';
import { Setups } from '../../src/game/setups.ts';
import { gameStorage } from '../../src/game/storage.ts';
import type { Run } from '../../src/game/telemetry.ts';
import { Settings } from '../../src/game/ui/settings.ts';
import { Vault } from '../../src/game/vault.ts';
import { Browser, database, lap, like, serve } from './help.ts';

const base = await database('sync'), run = lap(), PASS = 'gravel and rain'; let S: Awaited<ReturnType<typeof serve>>;
/** The game without its picture: everything that reads and writes a save, put together as in main.ts. */
class Game {
  /** Delay delivery of an answer while another tab works. */
  beforeResponse?: (path: string) => Promise<void>;
  net = new Browser(); idle = true; racing = false; adopted = 0; box = new Map<string, string>(); idb = new IDBFactory(); store!: ReturnType<typeof gameStorage>; vault!: Vault; cloud!: Cloud; settings!: Settings; career!: Career; setups!: Setups;
  /** `tab`: a second tab of the same browser. */
  constructor(tab?: Game) { if (tab) { this.box = tab.box; this.net = tab.net; this.idb = tab.idb; } this.open(); }
  /** The page is loaded, for the first time or again. */
  open(): this {
    const m = this.box; this.store = gameStorage(() => ({ getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: k => void m.delete(k) })); this.vault = new Vault(this.idb);
    const request: typeof fetch = async (url, init) => {
      const response = await this.net.fetch(url, init);
      if (this.beforeResponse) await this.beforeResponse(new URL(String(url)).pathname);
      return response;
    };
    this.cloud = new Cloud({ store: this.store, vault: this.vault, idle: () => this.idle, racing: () => this.racing, told: () => undefined, fetch: request, address: S.address, adopt: () => { this.adopted++; this.settings.reload(); this.career.load(); this.setups.load(); } });
    this.settings = new Settings(this.store, () => undefined); this.career = new Career(this.store); this.setups = new Setups(this.store); return this;
  }
  /** Over the line, as main.ts does it. */
  async drive(r: Run): Promise<Ranked | null> { const I = r.info, s = new Sectors(0, 400, I.key, this.store); s.start(); [100, 200, 300, 400].forEach((d, i) => s.update(d, I.sectors.slice(0, i + 1).reduce((a, b) => a + b, 0))); s.finish(I.total, { night: I.night, at: I.at, penalty: I.penalty, tyres: 'rally' }); let out: Ranked | null = null; await this.cloud.drove(r, q => { out = q; }); return out; }
  times(key: string): number[] { return listed(saved(this.store, key)).map(e => +e.total.toFixed(2)); }
  async visit(): Promise<void> { this.cloud.visit(true); await this.cloud.send(); }
}
const laps = async (name: string): Promise<number> => (await base!.db.query('SELECT count(*)::int AS n FROM laps JOIN users u ON u.id = user_id WHERE username = $1', [name])).rows[0].n;

describe('putting saves together', () => {
  const T = (total: number, at: number) => ({ total, at, night: false, penalty: 0 });
  it('times: the best of both, whichever side is asked first, and asking twice changes nothing', () => {
    const a = { x: { best: { total: 100, sectors: [25, 25, 25, 25] }, fastest: [25, null, 24, 25], runs: [T(100, 1), T(104, 2)] }, only: { best: { total: 5, sectors: null }, fastest: [] } }, b = { x: { best: { total: 98, sectors: null }, fastest: [26, 20, 25, 25], runs: [T(98, 3), T(104, 2)] } }, j = joinTimes(a, b); expect(j.x).toEqual({ best: { total: 98, sectors: null }, fastest: [25, 20, 24, 25], runs: [T(98, 3), T(100, 1), T(104, 2)] }); expect(same(j, joinTimes(b, a))).toBe(true); expect(same(joinTimes(j, b), j)).toBe(true); expect(j.only).toBeTruthy(); expect(() => joinTimes({ x: null, y: 3 }, { x: { runs: 'no', fastest: 7 } })).not.toThrow();
  });
  it('setups: new ones from both sides stay, deleted ones are gone, the later change wins', () => {
    const s = (id: string, changed: number, name = id) => ({ id, car: 'car6', name, tune: {}, made: 1, changed, version: 1 }), was = { own: [s('a', 1), s('b', 1), s('c', 1)], now: { car6: { id: 'a' } } }, mine = { own: [s('a', 5, 'mine'), s('c', 1), s('new1', 6)], now: { car6: { id: 'c' } } }, theirs = { own: [s('a', 4, 'theirs'), s('b', 1), s('new2', 6)], now: { car6: { id: 'a' }, car12: { id: 'ice' } } };
    const j = join('setups', was, mine, theirs) as typeof was; expect(j.own.map(q => q.id).sort()).toEqual(['a', 'new1', 'new2']); expect(j.own.find(q => q.id === 'a')!.name).toBe('mine'); expect(j.now).toEqual({ car6: { id: 'c' }, car12: { id: 'ice' } });
  });
  it('championship: the side that has driven on, never a mixture', () => { const s = (n: number, seed = 1, began = 1) => ({ seed, began, runs: [Array.from({ length: n }, () => [1])] }), w = (season: unknown, past: unknown[] = []) => ({ season, past }); expect(join('career', w(s(1)), w(s(1)), w(s(2))).season).toEqual(s(2)); expect(join('career', w(s(1)), w(s(3)), w(s(2))).season).toEqual(s(3)); expect(join('career', w(s(1)), w(null), w(s(1))).season).toBeNull(); expect(join('career', null, w(s(4)), w(s(1, 2, 9))).season).toEqual(s(1, 2, 9)); expect((join('career', null, w(null, [{ number: 1, ended: 5 }]), w(null, [{ number: 1, ended: 5 }, { number: 2, ended: 9 }])).past as unknown[]).length).toBe(2); });
  it('settings: only what was changed here goes over the other side; graphics never leave the computer', () => { expect(join('settings', { a: '1', b: '1' }, { a: '2', b: '1' }, { a: '1', b: '3', c: '4' })).toEqual({ a: '2', b: '3', c: '4' }); const p = ofPlayer({ help: 'off', quality: 'ultra', gTex: '1', gHand: 'gTex', gLevel: '4', full: '1', feel: 'off', driver: 'Å' }); expect(p).toEqual({ help: 'off', feel: 'off', driver: 'Å' }); });
  it('an account with a championship keeps it when somebody brings another', () => { expect(bring('career', { season: { a: 1 }, past: [] }, { season: { b: 1 }, past: [] })).toEqual({ season: { a: 1 }, past: [] }); expect(bring('career', { season: null, past: [] }, { season: { b: 1 }, past: [] })).toEqual({ season: { b: 1 }, past: [] }); });
});

describe.skipIf(!base)('one player, several browsers', () => {
  beforeAll(async () => { S = await serve(base!.url); }, 30_000); afterAll(async () => { S.server.close(); await S.api.stop(); await base!.db.end(); });

  it('picks up where the player left off: times, ghost, championship, setups and settings', async () => {
    const r = like(await run, { night: true }), A = new Game(); await A.cloud.register('Traveller', PASS, PASS); expect(await A.drive(r)).toMatchObject({ state: 'sent', rank: 1, players: 1 });
    A.career.begin('skarv', 'X', 'hard'); A.career.finish(200); const s = A.setups.add('car12', 'Rain')!; A.setups.set('car12', 'final', -3); A.settings.set('help', 'off'); A.settings.set('car', 'car12'); A.settings.set('quality', 'low'); expect(await A.cloud.send()).toBe(true);
    const B = new Game(); B.settings.set('quality', 'ultra'); await B.cloud.login('traveller', PASS); expect(B.adopted).toBeGreaterThan(0); expect(B.cloud.player!.name).toBe('Traveller'); expect(B.times(r.info.key)).toEqual(A.times(r.info.key)); expect(B.career.season).toEqual(A.career.season); expect(B.career.next).toEqual(A.career.next); expect(B.setups.own('car12')[0]).toMatchObject({ id: s.id, name: 'Rain' }); expect(B.setups.now('car12').tune).toEqual({ final: -3 });
    expect(B.settings.v).toMatchObject({ help: 'off', car: 'car12', quality: 'ultra' }); const g = await B.cloud.ghost([r.info.key]); expect(g!.info).toEqual(r.info); B.net.asked = []; await B.cloud.ghost([r.info.key]); expect(B.net.asked.filter(q => q.endsWith('/ghost'))).toHaveLength(0); // from here on it is in this browser, too
  });
  it('nothing leaves the browser without an account', async () => { const A = new Game(); expect(await A.drive(like(await run))).toBeNull(); A.settings.set('help', 'off'); await A.visit(); await A.cloud.ghost(['x']); expect(A.net.asked).toEqual([]); expect(A.times((await run).info.key)).toHaveLength(1); });
  it('a new player keeps what was driven here before, and it goes on the leaderboard once', async () => {
    const A = new Game(), r = like(await run, {}, 0.1); await A.drive(r); A.career.begin('causse', 'Z', 'easy'); A.store.setItem('gravel-best', '190.5'); await A.cloud.register('Starter', PASS, PASS); await A.cloud.send(); expect(A.times(r.info.key)).toContain(+r.info.total.toFixed(2)); expect(A.career.season!.brand).toBe('causse'); expect(await laps('Starter')).toBe(1); expect((await A.cloud.ghost([r.info.key]))!.info.at).toBe(r.info.at);
    expect(saved(A.store, '4647-5090')!.best!.total).toBeLessThanOrEqual(190.5); await A.cloud.logout(); expect(A.times(r.info.key)).toEqual([]); expect(A.career.season).toBeNull(); await A.cloud.register('Second', PASS, PASS); await A.cloud.send(); expect(await laps('Second')).toBe(0); expect(A.times(r.info.key)).toEqual([]);
  });
  it('times of a guest stay apart until the player asks for them', async () => {
    const A = new Game(), r = await run; await A.cloud.register('Host', PASS, PASS); await A.cloud.logout(); await A.drive(like(r, {}, 0.05)); await A.cloud.login('Host', PASS); expect(A.cloud.found).toBe(true); expect(A.times(r.info.key)).toEqual([]); expect(await laps('Host')).toBe(0);
    await A.cloud.carry(); await A.cloud.send(); expect(A.cloud.found).toBe(false); expect(A.times(r.info.key)).toHaveLength(1); expect(await laps('Host')).toBe(1);
  });
  it('two people at one computer never see each other', async () => {
    const A = new Game(), r = await run; await A.cloud.register('Mum', PASS, PASS); await A.drive(like(r, {}, 0.1)); A.setups.add('car17', 'Secret'); expect(await A.cloud.logout()).toBe(true); expect([...A.box.keys()].filter(k => k.startsWith('@'))).toEqual([]); expect(await A.cloud.ghost([r.info.key])).toBeNull(); await A.cloud.register('Kid', PASS, PASS); expect(A.setups.own('car17')).toEqual([]); expect(A.times(r.info.key)).toEqual([]); await A.cloud.logout(); await A.cloud.login('Mum', PASS); expect(A.setups.own('car17')[0].name).toBe('Secret'); expect(A.times(r.info.key)).toHaveLength(1);
  });
  it('without a connection everything goes on, and arrives later, also after the page was closed', async () => {
    const A = new Game(), r = await run; await A.cloud.register('Offline', PASS, PASS); A.net.down = true; expect(await A.drive(like(r))).toMatchObject({ state: 'waiting' }); expect(await A.drive(like(r, {}, 0.1))).toMatchObject({ state: 'waiting' }); A.career.begin('oroshi', 'S', 'easy'); expect(await A.cloud.send()).toBe(false); expect(A.cloud).toMatchObject({ offline: true, unsaved: true, waiting: 2 }); expect((await A.cloud.ghost([r.info.key]))!.info.total).toBeCloseTo(r.info.total - 0.1); await expect(A.cloud.logout()).resolves.toBe(false); await expect(A.cloud.logout(true)).rejects.toThrow(/reached/);
    A.open(); expect(A.cloud.player!.name).toBe('Offline'); expect(A.career.season!.brand).toBe('oroshi'); expect(A.times(r.info.key)).toHaveLength(2); A.net.down = false; await A.visit(); expect(A.cloud).toMatchObject({ offline: false, unsaved: false, waiting: 0 }); expect(await laps('Offline')).toBe(2); const B = new Game(); await B.cloud.login('Offline', PASS); expect(B.career.season!.brand).toBe('oroshi'); expect(B.times(r.info.key)).toHaveLength(2);
  });
  it('two open browsers: neither loses what the other has driven', async () => {
    const A = new Game(), B = new Game(), r = await run, k = r.info.key; await A.cloud.register('Both', PASS, PASS); await B.cloud.login('Both', PASS); A.net.down = B.net.down = true; await A.drive(like(r, {}, 0.1)); await B.drive(like(r, {}, 0.15)); A.setups.add('car6', 'From A'); B.setups.add('car6', 'From B'); A.settings.set('help', 'off'); B.settings.set('driver', 'Bee'); A.net.down = B.net.down = false;
    for (const g of [A, B, A, B]) await g.visit(); for (const g of [A, B]) { expect(g.times(k)).toHaveLength(2); expect(g.setups.own('car6').map(s => s.name).sort()).toEqual(['From A', 'From B']); expect(g.settings.v).toMatchObject({ help: 'off', driver: 'Bee' }); expect(g.cloud.unsaved).toBe(false); }
    B.setups.remove('car6', B.setups.own('car6').find(s => s.name === 'From A')!.id); await B.visit(); await A.visit(); expect(A.setups.own('car6').map(s => s.name)).toEqual(['From B']);
  });
  it('never exchanges a save while the game works with it', async () => {
    const A = new Game(), B = new Game(); await A.cloud.register('Busy', PASS, PASS); await B.cloud.login('Busy', PASS); B.career.begin('harlan', 'S', 'hard'); await B.cloud.send(); A.idle = false; const n = A.adopted; await A.visit(); expect(A.adopted).toBe(n); expect(A.career.season).toBeNull(); A.settings.set('driver', 'A'); expect(A.store.getItem('grus-career-1') ?? '').not.toContain('harlan'); A.idle = true; await A.visit(); expect(A.career.season!.brand).toBe('harlan'); await B.visit(); expect(B.settings.v.driver).toBe('A');
  });
  it('a session that has ended elsewhere: play goes on, and the next login sends it', async () => {
    const A = new Game(), r = await run; await A.cloud.register('Expired', PASS, PASS); await base!.db.query("DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE username = 'Expired')"); await A.drive(like(r)); expect(A.cloud.expired).toBe(true); expect(A.cloud.player!.name).toBe('Expired'); expect(A.times(r.info.key)).toHaveLength(1); expect(await laps('Expired')).toBe(0); await A.cloud.login('Expired', PASS); await A.cloud.send(); expect(A.cloud.expired).toBe(false); expect(await laps('Expired')).toBe(1);
  });
  it('rechecks an expired session when another tab logged back into the same player', async () => {
    const A = new Game();
    await A.cloud.register('Renewed', PASS, PASS);
    const B = new Game(A);
    A.net.cookie = '';
    await A.visit(); await B.visit();
    expect(A.cloud.expired && B.cloud.expired).toBe(true);
    await A.cloud.login('Renewed', PASS);
    await B.visit();
    expect(B.cloud.expired).toBe(false);
    expect(B.cloud.player).toEqual(A.cloud.player);
  });
  it('another tab with another player cannot write into the wrong save', async () => { const A = new Game(); await A.cloud.register('TabOne', PASS, PASS); const tab = new Game(); tab.box = A.box; tab.net = A.net; tab.open(); await tab.cloud.logout(); await tab.cloud.register('TabTwo', PASS, PASS); A.career.begin('skarv', 'Z', 'easy'); await A.cloud.send(); expect(A.cloud.expired).toBe(true); const q = await base!.db.query("SELECT 1 FROM saves s JOIN users u ON u.id = s.user_id WHERE username = 'TabTwo' AND slot = 'career'"); expect(q.rowCount).toBe(0); A.cloud.follow(); expect(A.cloud.player!.name).toBe('TabTwo'); expect(A.career.season).toBeNull(); });
  // ---- What a review has found ----
  const season = async (name: string) => (await base!.db.query("SELECT data->'season' AS s FROM saves JOIN users u ON u.id = user_id WHERE username = $1 AND slot = 'career'", [name])).rows[0]?.s as { brand: string; runs: number[][][] } | null;
  const names = async (name: string): Promise<string[]> => (await base!.db.query("SELECT data->'own' AS s FROM saves JOIN users u ON u.id = user_id WHERE username = $1 AND slot = 'setups'", [name])).rows[0].s.map((q: { name: string }) => q.name).sort();
  it('refreshes a cached ghost after another device improves the time', async () => {
    const A = new Game(), B = new Game(), r = await run;
    await A.cloud.register('GhostSync', PASS, PASS);
    await A.drive(like(r)); await B.cloud.login('GhostSync', PASS);
    expect((await B.cloud.ghost([r.info.key]))?.info.total).toBeCloseTo(r.info.total);
    await A.drive(like(r, {}, 0.1)); await B.visit();
    expect((await B.cloud.ghost([r.info.key]))?.info.total).toBeCloseTo(r.info.total - 0.1);
  });
  it('merges edits from two offline tabs before either gets a storage event', async () => {
    const A = new Game(); await A.cloud.register('Overlap', PASS, PASS); await A.cloud.send();
    const B = new Game(A); A.net.down = true; A.idle = B.idle = false;
    A.setups.add('car17', 'North'); B.setups.add('car17', 'South'); A.setups.add('car17', 'West');
    A.settings.set('driver', 'Ash'); B.settings.set('ghost', 'off');
    const C = new Game(A);
    expect(C.settings.v).toMatchObject({ driver: 'Ash', ghost: 'off' });
    A.net.down = false; expect(await C.cloud.send()).toBe(true);
    expect(await names('Overlap')).toEqual(['North', 'South', 'West']);
  });
  it('a delayed read cannot roll back a newer tab’s confirmed revision', async () => {
    const A = new Game(); await A.cloud.register('LateRead', PASS, PASS);
    A.setups.add('car17', 'First'); await A.cloud.send();
    const B = new Game(A);
    A.beforeResponse = async path => {
      if (path !== '/api/saves') return;
      A.beforeResponse = undefined;
      B.setups.add('car17', 'Second'); await B.cloud.send();
    };
    await A.visit();
    expect(A.setups.own('car17').map(s => s.name).sort()).toEqual(['First', 'Second']);
    expect(A.cloud.unsaved).toBe(false);
  });
  it('restores a missing or stale local slot even when the revision marker survived', async () => {
    const A = new Game(); await A.cloud.register('Missing', PASS, PASS);
    A.setups.add('car17', 'Safe'); A.career.begin('skarv', 'X', 'hard'); await A.cloud.send();
    const prefix = `@${A.cloud.player!.id}/`;
    A.box.delete(prefix + 'grus-setups-1'); A.box.set(prefix + 'grus-career-1', '{"season":null}');
    const B = new Game(A); await B.visit();
    expect(B.setups.own('car17')[0]?.name).toBe('Safe');
    expect(B.career.season?.brand).toBe('skarv');
  });
  it('keeps guest progress until the account copy and its sync marker survive browser quota limits', async () => {
    const A = new Game(); A.setups.add('car17', 'Guest');
    const set = A.box.set.bind(A.box);
    A.box.set = (key, value) => {
      if (key.endsWith('/grus-setups-1')) throw new Error('Quota exceeded');
      return set(key, value);
    };
    await A.cloud.register('Quota', PASS, PASS);
    expect(A.box.get('grus-setups-1')).toContain('Guest'); expect(A.cloud.found).toBe(true);
    expect([...A.box.keys()].some(k => k.endsWith('/grus-sync/setups'))).toBe(false);
    A.box.set = set; await A.cloud.carry(); await A.cloud.send();
    expect(A.box.has('grus-setups-1')).toBe(false);
    expect(await names('Quota')).toEqual(['Guest']);
  });
  it('persists a compact dirty marker if a career edit fits but its full sync metadata does not', async () => {
    const A = new Game(); await A.cloud.register('SmallMarker', PASS, PASS);
    A.career.begin('skarv', 'X', 'hard'); await A.cloud.send();
    const key = `@${A.cloud.player!.id}/grus-sync/career`, limit = A.box.get(key)!.length, set = A.box.set.bind(A.box);
    A.box.set = (k, value) => {
      if (k === key && value.length > limit) throw new Error('Quota exceeded');
      return set(k, value);
    };
    A.career.finish(190);
    expect(JSON.parse(A.box.get(key)!)).toEqual({ dirty: true, rev: 1 });
    const B = new Game(A); await B.visit();
    expect((await season('SmallMarker'))?.runs[0]).toHaveLength(1);
  });
  it('repairs both rolled-back and missing server slots from a previously confirmed local copy', async () => {
    const A = new Game(); await A.cloud.register('Restore', PASS, PASS);
    A.career.begin('skarv', 'X', 'hard'); await A.cloud.send();
    A.career.finish(190); A.setups.add('car17', 'Survivor'); await A.cloud.send();
    const user = A.cloud.player!.id;
    await base!.db.query("UPDATE saves SET rev = 1, data = '{}' WHERE user_id = $1 AND slot = 'career'", [user]);
    await base!.db.query("DELETE FROM saves WHERE user_id = $1 AND slot = 'setups'", [user]);
    await A.visit();
    expect(await A.cloud.logout()).toBe(true);
    expect((await season('Restore'))?.runs[0]).toHaveLength(1);
    expect(await names('Restore')).toEqual(['Survivor']);
  });
  it('finishes storing a guest lap before transferring it to a new account', async () => {
    const A = new Game(), keep = A.vault.keep.bind(A.vault);
    let resume!: () => void;
    const gate = new Promise<void>(resolve => { resume = resolve; });
    A.vault.keep = async (...args) => { await gate; return keep(...args); };
    const drive = A.drive(like(await run));
    A.net.meanwhile = path => { if (path.endsWith('/register')) setTimeout(resume, 30); };
    await Promise.all([drive, A.cloud.register('GuestLap', PASS, PASS)]);
    await A.cloud.send(); expect(await laps('GuestLap')).toBe(1);
    expect(await A.vault.best([(await run).info.key], '')).toBeNull();
  });
  it('never sends a pending lap under a player who logged in while IndexedDB was reading', async () => {
    const A = new Game(), B = new Game(); await A.cloud.register('OldUser', PASS, PASS); await A.cloud.send();
    await B.cloud.register('NewUser', PASS, PASS); await B.cloud.send();
    const old = A.cloud.player!.id, unsent = A.vault.unsent.bind(A.vault);
    await A.vault.keep(like(await run), old, true);
    A.vault.unsent = async id => {
      const pending = await unsent(id);
      if (id === old) {
        A.box.set('grus-account', B.box.get('grus-account')!); A.net.cookie = B.net.cookie;
        A.cloud.follow();
      }
      return pending;
    };
    expect(await A.cloud.send()).toBe(false);
    expect(A.cloud.player?.name).toBe('NewUser');
    expect(await laps('NewUser')).toBe(0);
    expect(await unsent(old)).toHaveLength(1);
  });
  it('logout flushes queued edits from another tab and keeps changes arriving during logout for the same player', async () => {
    const A = new Game(); await A.cloud.register('LateEdit', PASS, PASS); await A.cloud.send();
    const B = new Game(A); B.setups.add('car17', 'Before');
    A.net.meanwhile = path => { if (path.endsWith('/logout')) B.setups.add('car17', 'During'); };
    expect(await A.cloud.logout()).toBe(true);
    expect(A.setups.own('car17')).toEqual([]);
    expect(await names('LateEdit')).toEqual(['Before']);
    await A.cloud.login('LateEdit', PASS); await A.cloud.send();
    expect(await names('LateEdit')).toEqual(['Before', 'During']);
  });
  it('a login that breaks off changes nothing, here or there', async () => {
    const own = new Game(); await own.cloud.register('Broken', PASS, PASS); own.career.begin('skarv', 'X', 'hard'); own.setups.add('car12', 'Mine'); await own.cloud.send();
    const A = new Game(); A.career.begin('causse', 'Z', 'easy'); A.setups.add('car17', 'Guest'); A.net.broken = '/login'; await expect(A.cloud.login('Broken', PASS)).rejects.toMatchObject({ status: 0 }); expect(A.cloud.player).toBeNull(); expect(A.career.season!.brand).toBe('causse'); A.career.finish(200); A.net.broken = ''; await A.visit(); expect((await season('Broken'))!.brand).toBe('skarv'); expect(await names('Broken')).toEqual(['Mine']);
    await A.cloud.login('Broken', PASS); expect(A.career.season!.brand).toBe('skarv'); await A.visit(); expect((await season('Broken'))!.brand).toBe('skarv'); expect(await names('Broken')).toEqual(['Mine']);
  });
  it('what is written while the login is under way stays with whom it belongs to', async () => { const own = new Game(); await own.cloud.register('Slow', PASS, PASS); own.settings.set('driver', 'Slow'); await own.cloud.send(); const A = new Game(); A.net.meanwhile = p => { if (p.endsWith('/login')) A.settings.set('driver', 'Guest'); }; await A.cloud.login('Slow', PASS); A.net.meanwhile = null; await A.visit(); expect(A.settings.v.driver).toBe('Slow'); await own.visit(); expect(own.settings.v.driver).toBe('Slow'); expect(JSON.parse(A.box.get('gravel-settings')!).driver).toBe('Guest'); });
  it('two tabs: the older one takes over what the newer one has saved', async () => {
    const A = new Game(); await A.cloud.register('Tabs', PASS, PASS); A.setups.add('car17', 'First'); await A.cloud.send(); const B = new Game(A); await B.visit(); B.setups.add('car17', 'FromB'); B.career.begin('skarv', 'X', 'hard'); await B.cloud.send(); await A.visit(); expect(A.setups.own('car17').map(s => s.name).sort()).toEqual(['First', 'FromB']); expect(A.career.season!.brand).toBe('skarv'); A.setups.set('car17', 'final', -2); await A.visit(); expect(await names('Tabs')).toEqual(['First', 'FromB']);
    B.setups.add('car17', 'Again'); await B.cloud.send(); A.setups.add('car17', 'Blind'); await A.cloud.send(); expect(await names('Tabs')).toEqual(['Again', 'Blind', 'First', 'FromB']); // A had not looked before it wrote
    B.cloud.heard(null); B.setups.load(); B.setups.add('car17', 'Heard'); A.cloud.heard(`@${A.cloud.player!.id}/grus-setups-1`); await new Promise(r => setTimeout(r, 250)); expect(A.setups.own('car17').map(s => s.name)).toContain('Heard');
  });
  it('two tabs: what is heard at a bad moment is read at the next good one, also without an account', async () => {
    const heard = async (g: Game, slot: string) => { g.cloud.heard(g.cloud.player ? `@${g.cloud.player.id}/${slot}` : slot); await new Promise(r => setTimeout(r, 200)); };
    const A = new Game(); await A.cloud.register('Later', PASS, PASS); A.setups.add('car17', 'S0'); await A.cloud.send(); const B = new Game(A); await B.visit(); A.idle = false; A.net.down = true; B.setups.add('car17', 'OfflineB'); await heard(A, 'grus-setups-1'); expect(A.setups.own('car17')).toHaveLength(1); A.idle = true; A.cloud.follow(); A.setups.add('car17', 'FromA'); A.net.down = false; await A.visit(); expect(await names('Later')).toEqual(['FromA', 'OfflineB', 'S0']);
    const C = new Game(), D = new Game(C); C.idle = false; D.career.begin('skarv', 'X', 'easy'); await heard(C, 'grus-career-1'); expect(C.career.season).toBeNull(); C.idle = true; C.cloud.follow(); expect(C.career.season!.brand).toBe('skarv'); D.settings.set('full', '1'); D.settings.set('help', 'off'); await heard(C, 'gravel-settings'); expect(C.settings.v).toMatchObject({ help: 'off', full: '0' });
  });
  it('two tabs: neither wipes out the mark of the other', async () => { const A = new Game(); await A.cloud.register('Marks', PASS, PASS); A.setups.add('car17', 'S0'); A.settings.set('help', 'off'); await A.cloud.send(); const B = new Game(A); await B.visit(); A.net.down = true; B.setups.add('car17', 'OfflineB'); A.settings.set('ghost', 'any'); A.net.down = false; const C = new Game(A); expect(C.cloud.unsaved).toBe(true); await C.visit(); expect(await names('Marks')).toEqual(['OfflineB', 'S0']); });
  it('a championship without an account is not thrown away for the one in the account', async () => {
    const own = new Game(); await own.cloud.register('Rich', PASS, PASS); own.career.begin('skarv', 'X', 'hard'); await own.cloud.send(); const A = new Game(); A.career.begin('causse', 'Z', 'easy'); A.setups.add('car17', 'Guest'); await A.cloud.login('Rich', PASS); expect(A.cloud).toMatchObject({ found: true, clash: true }); await A.cloud.carry(); await A.cloud.send(); expect(A.career.season!.brand).toBe('skarv'); expect(await names('Rich')).toEqual(['Guest']); expect(A.cloud.found).toBe(false); await A.cloud.logout(); expect(A.career.season!.brand).toBe('causse'); expect(A.setups.own('car17')).toEqual([]);
  });
  it('a line that breaks in the middle of an answer counts as none', async () => { const A = new Game(), r = await run; await A.cloud.register('Middle', PASS, PASS); await A.cloud.send(); A.net.broken = '/laps'; expect(await A.drive(like(r))).toMatchObject({ state: 'waiting' }); expect(A.cloud.offline).toBe(true); A.net.broken = ''; await A.visit(); expect(A.cloud.waiting).toBe(0); expect(await laps('Middle')).toBe(1); });
  it('a deleted account can be left', async () => { const A = new Game(); await A.cloud.register('Deleted', PASS, PASS); await base!.db.query("DELETE FROM users WHERE username = 'Deleted'"); A.setups.add('car17', 'Lost'); await A.cloud.send(); expect(A.cloud.expired).toBe(true); expect(await A.cloud.logout()).toBe(false); expect(await A.cloud.logout(true)).toBe(true); expect(A.cloud.player).toBeNull(); expect([...A.box.keys()].filter(k => k.startsWith('@') || k === 'grus-account')).toEqual([]); });
  it('a tab left behind does not log the next player out', async () => { const A = new Game(); await A.cloud.register('Behind', PASS, PASS); const B = new Game(A); await B.cloud.logout(); await B.cloud.register('Ahead', PASS, PASS); await A.cloud.logout(true); B.setups.add('car17', 'Still here'); expect(await B.cloud.send()).toBe(true); expect(B.cloud.expired).toBe(false); expect(JSON.parse(A.box.get('grus-account')!).name).toBe('Ahead'); });
  it('a refused run does not block the ones behind it', async () => { const A = new Game(), r = await run; await A.cloud.register('Cheat', PASS, PASS); expect(await A.drive(like(r, {}, 30))).toMatchObject({ state: 'refused' }); expect(await A.drive(like(r))).toMatchObject({ state: 'sent', rank: expect.any(Number) }); expect(await laps('Cheat')).toBe(1); });
  it('the own ghost does not wait for a server that sleeps', async () => {
    const A = new Game(), r = await run; await A.cloud.register('Sleeper', PASS, PASS); await A.drive(like(r)); const asleep = ((_u: string, i?: RequestInit) => new Promise((_, no) => i?.signal?.addEventListener('abort', () => no(i.signal!.reason)))) as typeof fetch;
    const late = new Cloud({ store: A.store, vault: A.vault, idle: () => true, racing: () => false, told: () => undefined, adopt: () => undefined, fetch: asleep, address: S.address, brief: 50 }), t = performance.now(); expect((await late.ghost([r.info.key]))?.info.key).toBe(r.info.key); expect(performance.now() - t).toBeLessThan(2000);
  });
  it('a registration whose answer was lost is not told that its own name is taken', async () => {
    const A = new Game(); A.net.broken = '/register'; await expect(A.cloud.register('Lost', PASS, PASS)).rejects.toMatchObject({ status: 0 }); expect(A.cloud['unheard']).toBe('Lost'); A.net.broken = ''; await A.cloud.register('Lost', PASS, PASS); expect(A.cloud.player!.name).toBe('Lost');
    const B = new Game(); B.net.broken = '/register'; await expect(B.cloud.register('Lost', 'another one', 'another one')).rejects.toBeTruthy(); B.net.broken = ''; await expect(B.cloud.register('Lost', 'another one', 'another one')).rejects.toMatchObject({ status: 409 }); expect(B.cloud.player).toBeNull();
  });
  it('wrong passwords and taken names change nothing here', async () => { const A = new Game(), r = await run; await A.drive(like(r)); await expect(A.cloud.login('Traveller', 'not the one')).rejects.toMatchObject({ status: 401, field: 'password' }); await expect(A.cloud.register('traveller', PASS, PASS)).rejects.toMatchObject({ status: 409, field: 'username' }); expect(A.cloud.player).toBeNull(); expect(A.times(r.info.key)).toHaveLength(1); });
});
