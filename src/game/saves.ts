import { LOOKS } from './graphics.ts';
import { LISTED } from './sectors.ts';
import { START as MUSIC } from '../audio/start.ts';
import { ALL } from './ui/settings.ts';

/** The parts of a save, as the server keeps them, and where each lies in the browser. */
export const SLOTS = { settings: 'gravel-settings', times: 'gravel-sectors-1', setups: 'grus-setups-1', career: 'grus-career-1', music: 'grus-music' } as const;
export type Slot = keyof typeof SLOTS;
export const NAMES = Object.keys(SLOTS) as Slot[];
export type Data = Record<string, unknown>;

/** Settings that are about this computer and not about the player: a laptop must not get the picture of a big machine. They stay in the browser. */
const HERE = new Set([...[...LOOKS.values()].filter(l => l.kind !== 'taste').map(l => l.key), 'gLevel', 'gHand', 'gOwn', 'gKept', 'gHeld']);
export const ofPlayer = (settings: Data): Data => Object.fromEntries(Object.entries(settings).filter(([k]) => !HERE.has(k)));
export const ofComputer = (settings: Data): Data => Object.fromEntries(Object.entries(settings).filter(([k]) => HERE.has(k)));

const object = (v: unknown): v is Data => !!v && typeof v === 'object' && !Array.isArray(v);
const obj = (v: unknown): Data => object(v) ? v : {}, arr = (v: unknown): Data[] => Array.isArray(v) ? v.filter(object) : [];
const num = (v: unknown): number => typeof v === 'number' && Number.isFinite(v) ? v : 0;
/** The same content, whatever the order of the keys: the database has its own. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true; if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
  if (!object(a) || !object(b)) return false; const k = Object.keys(a).filter(q => a[q] !== undefined), l = Object.keys(b).filter(q => b[q] !== undefined);
  return k.length === l.length && k.every(q => Object.hasOwn(b, q) && same(a[q], b[q]));
}

/** Every time that was ever driven counts, wherever that was. */
export function joinTimes(a: Data, b: Data): Data {
  const out: Data = {};
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const p = obj(a[id]), q = obj(b[id]), best = [p.best, q.best].filter(object).filter(t => num(t.total) > 0).sort((x, y) => num(x.total) - num(y.total) || Number(!!y.sectors) - Number(!!x.sectors))[0] ?? null;
    const runs = [...new Map([...arr(p.runs), ...arr(q.runs)].map(r => [`${num(r.at)}/${num(r.total)}`, r])).values()].sort((x, y) => num(x.total) - num(y.total)).slice(0, LISTED);
    const f = [p.fastest, q.fastest].map(l => Array.isArray(l) ? l as unknown[] : []), fastest = Array.from({ length: Math.max(f[0].length, f[1].length) }, (_, i) => { const t = f.map(l => num(l[i])).filter(v => v > 0); return t.length ? Math.min(...t) : null; });
    Object.defineProperty(out, id, { value: { best, fastest, ...(runs.length ? { runs } : {}) }, enumerable: true, configurable: true, writable: true });
  }
  return out;
}
/** What has been changed here since both were alike stays, everything else is as the other side has it. */
function joinKeys(base: Data, mine: Data, theirs: Data): Data { const out: Data = {}; for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) { const v = same(mine[k], base[k]) ? theirs[k] : mine[k]; if (v !== undefined && k !== '__proto__') out[k] = v; } return out; }
function joinSetups(base: Data, mine: Data, theirs: Data): Data {
  const by = (d: Data) => new Map(arr(d.own).map(s => [String(s.id), s])), B = by(base), M = by(mine), T = by(theirs), own: Data[] = [];
  for (const id of new Set([...T.keys(), ...M.keys()])) {
    const b = B.get(id), m = M.get(id), t = T.get(id); if (m && t) { own.push(num(m.changed) > num(t.changed) ? m : t); continue; }
    const left = (m ?? t)!; if (!b || num(left.changed) > num(b.changed)) own.push(left); // otherwise the other side has deleted it
  }
  return { ...theirs, ...mine, own, ...(mine.looks || theirs.looks ? { looks: joinKeys(obj(base.looks), obj(mine.looks), obj(theirs.looks)) } : {}), now: joinKeys(obj(base.now), obj(mine.now), obj(theirs.now)) };
}
const driven = (s: Data): number => (Array.isArray(s.runs) ? s.runs : []).reduce((n: number, r) => n + (Array.isArray(r) ? r.length : 0), 0);
function joinCareer(base: Data | null, mine: Data, theirs: Data): Data {
  const past = [...new Map([...arr(theirs.past), ...arr(mine.past)].map(p => [`${num(p.number)}/${num(p.ended)}`, p])).values()].sort((a, b) => num(a.ended) - num(b.ended)), m = mine.season ?? null, t = theirs.season ?? null;
  const season = base && same(m, base.season ?? null) ? t : base && same(t, base.season ?? null) ? m : !object(m) || !object(t) ? m ?? t : m.seed === t.seed && m.began === t.began ? driven(t) > driven(m) ? t : m : num(t.began) > num(m.began) ? t : m;
  return { version: 1, season, past };
}
/** Puts together what was saved here and on another device. `base`: what both had before, null if that is not known. */
export function join(slot: Slot, base: Data | null, mine: Data, theirs: Data): Data {
  if (slot === 'times') return joinTimes(mine, theirs); if (slot === 'career') return joinCareer(base, mine, theirs);
  // What is missing in the settings, or in those of the music, stands at its standard value: that must not win against something that was chosen
  return slot === 'setups' ? joinSetups(base ?? {}, mine, theirs) : joinKeys({ ...(slot === 'settings' ? Object.fromEntries(ALL.map(s => [s.key, s.start])) : MUSIC), ...base }, mine, theirs);
}
/** What was driven without an account comes into one. Times, setups and finished championships are added; settings and a championship on its way only where the account has none. */
export function bring(slot: Slot, account: Data | null, guest: Data): Data {
  if (!account) return guest; if (slot === 'times') return joinTimes(account, guest);
  if (slot === 'setups') return { ...account, ...(guest.looks ? { looks: { ...obj(guest.looks), ...obj(account.looks) } } : {}), own: [...arr(account.own), ...arr(guest.own).filter(g => !arr(account.own).some(s => s.id === g.id))], now: { ...obj(guest.now), ...obj(account.now) } };
  if (slot === 'career') return { ...account, season: account.season ?? guest.season ?? null, past: joinCareer(null, account, guest).past };
  return account;
}
/** Is there anything worth taking along? Settings alone are not. */
export const worth = (d: Partial<Record<Slot, Data | null>>): boolean => Object.values(obj(d.times)).some(t => object(obj(t).best)) || arr(d.setups?.own).length > 0 || Object.values(obj(d.setups?.looks)).some(l => Object.values(obj(l)).some(Boolean)) || Object.values(obj(d.setups?.now)).some(n => Object.keys(obj(obj(n).tune)).some(k => k.startsWith('part_'))) || !!d.career?.season || arr(d.career?.past).length > 0;
