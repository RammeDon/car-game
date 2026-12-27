import { pack, type Run, type RunInfo, unpack } from './telemetry.ts';

/** How many of the latest runs stay besides the best ones. */
export const LATEST = 20;
interface Row { id?: number; key: string; car: string; total: number; at: number; info: RunInfo; bytes: Uint8Array; /** Id of the account that has driven it, missing without one. */ owner?: string; /** Still has to go to the server. */ unsent?: boolean }
/** A recording that waits for the server. */
export interface Waiting { id: number | null; at: number; bytes: Uint8Array }
/** Never let the index alone decide which recording can replace another. */
async function read(row: Row): Promise<Run | null> {
  try {
    const run = await unpack(row.bytes);
    if (run.info.key === row.key && run.info.car === row.car && run.info.total === row.total) return run;
  } catch { /* try the next recording */ }
  return null;
}
/**
 * Recorded runs in the browser's own database: the fastest of every stage, direction and car for good, and the latest twenty. When the
 * browser gives no room, in a private window for instance, the best runs stay available for this visit.
 */
export class Vault {
  private db: Promise<IDBDatabase | null>; /** The fastest runs of this visit, also when nothing can be stored. */ private here = new Map<string, Run>(); /** Those of them that wait for the server and could not be stored. */ private loose: { owner: string; at: number; bytes: Uint8Array }[] = [];
  constructor(factory?: IDBFactory | null) { this.db = this.open(factory); }
  private open(factory?: IDBFactory | null): Promise<IDBDatabase | null> {
    return new Promise(done => { try {
      // Some private or embedded contexts throw even on reading the property.
      const source = factory === undefined ? globalThis.indexedDB : factory;
      if (!source) { done(null); return; }
      const q = source.open('grus', 1); q.onupgradeneeded = () => { const s = q.result.createObjectStore('runs', { keyPath: 'id', autoIncrement: true }); s.createIndex('key', 'key'); }; q.onsuccess = () => done(q.result); q.onerror = q.onblocked = () => done(null); } catch { done(null); } });
  }
  /** Only the runs under these keys: a run is up to a megabyte, and there may be many. */
  private async of(keys: string[]): Promise<Row[]> { const db = await this.db; if (!db) return []; try { const by = db.transaction('runs').objectStore('runs').index('key'); return (await Promise.all(keys.map(k => new Promise<Row[]>(done => { const q = by.getAll(k); q.onsuccess = () => done(q.result as Row[]); q.onerror = () => done([]); })))).flat(); } catch { return []; } }
  /** A sync can find its pending uploads without retaining every ghost in the browser in memory. */
  private async rows(owner: string, unsent: boolean): Promise<Row[]> {
    const db = await this.db; if (!db) return [];
    return new Promise(done => {
      try {
        const out: Row[] = [], q = db.transaction('runs').objectStore('runs').openCursor();
        q.onsuccess = () => {
          const c = q.result;
          if (!c) { done(out); return; }
          const row = c.value as Row;
          if ((row.owner ?? '') === owner && !!row.unsent === unsent) out.push(row);
          c.continue();
        };
        q.onerror = () => done([]);
      } catch { done([]); }
    });
  }
  private async change(f: (s: IDBObjectStore) => void): Promise<boolean> { const db = await this.db; if (!db) return false; return new Promise(done => { try { const t = db.transaction('runs', 'readwrite'); t.oncomplete = () => done(true); t.onerror = t.onabort = () => done(false); f(t.objectStore('runs')); } catch { done(false); } }); }
  /** Keeps a run and lets go of what is neither among the latest nor the fastest of its kind. */
  async keep(run: Run, owner = '', unsent = false): Promise<boolean> {
    const k = run.info.key, mine = `${owner} ${k}`, h = this.here.get(mine); if (!h || run.info.total < h.info.total) this.here.set(mine, run); let bytes: Uint8Array; try { bytes = await pack(run); } catch { return false; }
    if (!await this.change(s => { s.add({ key: k, car: run.info.car, total: run.info.total, at: run.info.at, info: run.info, bytes, ...(owner ? { owner } : {}), ...(unsent ? { unsent } : {}) } satisfies Row); })) { if (unsent) this.loose.push({ owner, at: run.info.at, bytes }); return false; }
    // Once committed, IndexedDB owns this recording. Keep only pending and unsaved runs in RAM.
    if (this.here.get(mine) === run) this.here.delete(mine);
    const rows = await this.rows(owner, false);
    rows.sort((a, b) => b.at - a.at || b.id! - a.id!);
    if (rows.length <= LATEST) return true;
    const stay = new Set(rows.slice(0, LATEST).map(r => r.id));
    const groups = new Map<string, Row[]>();
    for (const row of rows) {
      const group = groups.get(row.key) ?? [];
      group.push(row);
      groups.set(row.key, group);
    }
    const gone: Row[] = [];
    for (const group of groups.values()) {
      // Only decode a challenger when it would displace an older run.
      // Keep the last fallback even if the browser cannot decode any of them.
      group.sort((a, b) => a.total - b.total);
      const old = group.filter(r => !stay.has(r.id));
      if (!old.length) continue;
      const fallback = old[old.length - 1];
      for (const row of group) {
        if (row === fallback || await read(row)) {
          gone.push(...old.filter(r => r !== row));
          break;
        }
      }
    }
    return gone.length ? this.change(s => {
      for (const r of gone) {
        const q = s.get(r.id!);
        q.onsuccess = () => {
          const current = q.result as Row | undefined;
          if (current && !current.unsent && (current.owner ?? '') === owner) s.delete(r.id!);
        };
      }
    }) : true;
  }
  /** What still has to go to the server, latest first: that is the one the player is looking at. */
  async unsent(owner: string): Promise<Waiting[]> { return [...(await this.rows(owner, true)).map(r => ({ id: r.id!, at: r.at, bytes: r.bytes })), ...this.loose.filter(l => l.owner === owner).map(l => ({ id: null, at: l.at, bytes: l.bytes }))].sort((a, b) => b.at - a.at); }
  /** The server has it. */
  async sent(owner: string, w: Waiting): Promise<void> { if (w.id === null) { this.loose = this.loose.filter(l => l.owner !== owner || l.at !== w.at); return; } await this.change(s => { const q = s.get(w.id!); q.onsuccess = () => { const r = q.result as Row | undefined; if (r?.owner === owner && r.at === w.at) { delete r.unsent; s.put(r); } }; }); }
  /** Everything that was driven without an account belongs to this one from now on, and goes to the server. */
  async give(owner: string): Promise<boolean> {
    for (const [k, run] of [...this.here]) if (k.startsWith(' ')) { this.here.delete(k); this.here.set(owner + k, run); try { this.loose.push({ owner, at: run.info.at, bytes: await pack(run) }); } catch { /* then it stays a ghost for this visit */ } }
    return !await this.db || this.change(s => { const q = s.openCursor(); q.onsuccess = () => { const c = q.result; if (!c) return; const r = c.value as Row; if (!r.owner) c.update({ ...r, owner, unsent: true }); c.continue(); }; });
  }
  /** Clear this account's recordings, optionally preserving late arrivals for the next login. */
  async drop(owner: string, keepUnsent = false): Promise<void> {
    for (const k of [...this.here.keys()]) if (k.startsWith(`${owner} `)) this.here.delete(k);
    if (!keepUnsent) this.loose = this.loose.filter(l => l.owner !== owner);
    await this.change(s => {
      const q = s.openCursor();
      q.onsuccess = () => {
        const c = q.result; if (!c) return;
        const row = c.value as Row;
        if (row.owner === owner && !(keepUnsent && row.unsent)) c.delete();
        c.continue();
      };
    });
  }
  /** The fastest recording among these keys, or null. A damaged one is skipped. */
  async best(keys: string[], owner = ''): Promise<Run | null> {
    let from: Run | null = null;
    const pending = () => {
      for (const k of keys) {
        const h = this.here.get(`${owner} ${k}`);
        if (h && (!from || h.info.total < from.info.total)) from = h;
      }
      return from;
    };
    pending();
    const rows = (await this.of(keys)).filter(r => (r.owner ?? '') === owner).sort((a, b) => a.total - b.total);
    const local = pending();
    for (const row of rows) {
      if (local && local.info.total <= row.total) break;
      const run = await read(row);
      if (run) return run;
    }
    return local;
  }
}
