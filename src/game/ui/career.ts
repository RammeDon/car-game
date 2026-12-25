import { BRANDS, emblem, GROUPS, mark, word } from '../brands.ts';
import { carOf } from '../cars.ts';
import { type Career, GIVEN_UP, type Line, POWER, type Standing } from '../career/career.ts';
import { DRIVERS, seatOf, YOU } from '../career/drivers.ts';
import { carFor, gradeOf, type Level, nth } from '../career/field.ts';
import { signed } from '../sectors.ts';
import { rallyById, stageOf } from '../stages.ts';
import { hills, moon, route } from './art.ts';
import { big, clock, plate } from './bits.ts';
import { cardOf } from './cards.ts';

/** The screens of the championship, drawn from what career.ts knows. Nothing in here changes anything. */
export interface Offer { brand: string; group: string; level: Level }
const makerOf = (id: string) => BRANDS.find(b => b.id === id)!;
/** The emblems once for all tables: twenty lines with an outline each would be a long page. */
export const sprite = (): string => `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${BRANDS.map(b => `<symbol id="e-${b.id}" viewBox="-104 -104 208 208"><path fill="currentColor" fill-rule="evenodd" d="${b.emblem}"/></symbol>`).join('')}</svg>`;
const badge = (brand: string): string => { const b = makerOf(brand); return `<svg class="badge" style="color:${b.neon}" role="img" aria-label="${b.name}"><use href="#e-${b.id}"/></svg>`; };
/** Behind the first, in thousandths of a second. */
export const behind = (ms: number): string => ms < 60_000 ? signed(ms / 1000) : `+${clock(ms / 1000)}`;
export const total = (ms: number): string => clock(ms / 1000);
const pts = (n: number): string => `${n} ${n === 1 ? 'point' : 'points'}`;

/** Of a long table the part that matters: the top, and the lines around the player. `null` is a gap. */
export function part<T extends { id: string }>(l: T[], most: number): (T | null)[] {
  if (l.length <= most) return l; const i = l.findIndex(q => q.id === YOU); if (i < most - 1) return l.slice(0, most); const top = Math.max(1, most - 5), from = Math.min(l.length - (most - top - 1), i - 2); return [...l.slice(0, top), null, ...l.slice(from, from + most - top - 1)];
}
/** Times of a stage or a weekend. */
export const times = (l: Line[], who: (id: string) => string, most = 99): string => `<table class="field">${part(l, most).map((q, i) => q ? `<tr style="--i:${i}"${q.id === YOU ? ' class="me"' : ''}><td>${q.place}</td><td>${badge(q.brand)}</td><td>${who(q.id)}</td><td>${total(q.time)}</td><td>${q.gap ? behind(q.gap) : ''}</td></tr>` : `<tr class="skip" style="--i:${i}"><td colspan="5"></td></tr>`).join('')}</table>`;
const moved = (q: Standing): string => !q.was || q.was === q.place ? '<i class="same"></i>' : `<i class="${q.was > q.place ? 'up' : 'down'}" title="${nth(q.was)} before"></i>`;
/** The championship in short: place, name, points. */
export const ranking = (l: Standing[], who: (id: string) => string, most: number): string => `<table class="field">${part(l, most).map((q, i) => q ? `<tr style="--i:${i}"${q.id === YOU ? ' class="me"' : ''}><td>${q.place}${moved(q)}</td><td>${badge(q.brand)}</td><td>${who(q.id)}</td><td></td><td>${q.points}</td></tr>` : `<tr class="skip"><td colspan="5"></td></tr>`).join('')}</table>`;
const makers = (C: Career): string => { const l = C.teams(), most = Math.max(1, l[0]?.points ?? 1); return `<div class="makerbars">${l.map((q, i) => { const b = makerOf(q.brand); return `<div class="${q.brand === C.season!.brand ? 'me' : ''}" style="--c:${b.neon};--i:${i}"><span>${q.place}</span>${badge(q.brand)}<b>${b.name}</b><i><em style="width:${(q.points / most * 100).toFixed(1)}%"></em></i><strong>${q.points}</strong></div>`; }).join('')}</div>`; };

/** On the home screen: how the season stands, or an invitation. */
export function tile(C: Career): string {
  const s = C.season; if (!s) return `<small>${C.past.length ? `${C.past.length} ${C.past.length === 1 ? 'season' : 'seasons'} driven${C.titles.length ? `, ${C.titles.length} won` : ''}` : 'Seven rallies, five makers, twenty drivers'}</small><div class="row5">${BRANDS.map(b => badge(b.id)).join('')}</div><strong>Career</strong><p>Sign for a maker and drive for the title.</p>`;
  const me = C.table().find(q => q.id === YOU), n = C.next, r = n && rallyById(s.plan[n.rally].rally); return `<small>Season ${s.number}, Group ${s.group}, ${gradeOf(s.level).name}</small><div class="pips">${s.plan.map((_, i) => { const l = i < C.done ? C.rally(i).find(q => q.id === YOU)! : null; return `<i class="${l ? l.place < 4 ? 'done top' : 'done' : n?.rally === i ? 'now' : ''}">${l ? l.place : ''}</i>`; }).join('')}${me && C.done ? `<b>${nth(me.place)}<span>${pts(me.points)}</span></b>` : ''}</div><strong>Career</strong><p>${r ? `${n!.stage ? `Stage ${n!.stage + 1} of ${s.plan[n!.rally].stages.length}` : 'Next'}: ${r.name}, ${r.country}` : `The season is over. ${nth(me!.place)} with ${pts(me!.points)}`}</p>`;
}

/** The year: seven weekends in a row, and below them how it stands. */
export function hub(C: Career, who: (id: string) => string, sure: boolean): string {
  const s = C.season!, n = C.next, me = C.table().find(q => q.id === YOU)!, team = C.teams().find(q => q.brand === s.brand)!, car = C.car!, any = C.done > 0;
  return `<div class="page hub"><header><div><h1>Season ${s.number}</h1><p class="soft">${plate(car)}&ensp;Group ${s.group}, ${gradeOf(s.level).name}</p></div><div class="stand">${any ? `<div><b>${nth(me.place)}</b>${pts(me.points)}</div><div><b>${nth(team.place)}</b>${makerOf(s.brand).name}</div>` : ''}<div><b>${C.done}<small>/${s.plan.length}</small></b>rallies</div></div></header>
<div class="cal" data-line>${s.plan.map((w, i) => { const r = rallyById(w.rally), over = i < C.done, now = n?.rally === i, l = over ? C.scores(i).find(q => q.id === YOU)! : null, k = C.driven(i); return `<button data-do="weekend ${i}" class="${over ? 'over' : now ? 'now' : ''}" style="--i:${i + 1}"><small>${r.month}<span>${r.country}</span></small><b>${l ? nth(l.place) : now && k ? `${k}/${w.stages.length}` : i + 1}</b><strong>${big(r.short)}</strong><em>${l ? l.points ? pts(l.points) : 'No points' : r.surface}</em></button>`; }).join('')}</div>
<div class="boards"><div class="sheet"><h2>Drivers</h2>${any ? ranking(C.table(), who, 8) : crew(C, who)}</div><div class="sheet"><h2>Makers</h2>${makers(C)}<p class="soft">The two best of a team score on every rally.</p></div></div>
<div class="tabs acts" data-line>${any ? '<button data-do="go standings">Every rally, every driver</button>' : ''}<button data-do="leave">${sure ? 'Really leave? This season is lost' : 'Leave the team'}</button></div></div>`;
}
/** Before the first rally there is no table yet: who is who in the own team. */
const crew = (C: Career, who: (id: string) => string): string => `<div class="crew"><div class="me"><b>${who(YOU)}</b><span>You have the seat of ${seatOf(C.season!.brand).name}, who says it is fine.</span></div>${DRIVERS.filter(d => d.brand === C.season!.brand && d !== seatOf(C.season!.brand)).map(d => `<div><b>${d.name}</b><span>${d.line}</span></div>`).join('')}</div>`;

/** Everybody on every rally. */
export function standings(C: Career, who: (id: string) => string, teams: boolean): string {
  const s = C.season!, head = s.plan.map(w => `<th>${rallyById(w.rally).short.slice(0, 3)}</th>`).join(''), tabs = `<div class="tabs" data-line><button data-do="tab drivers"${teams ? '' : ' class="on"'}>Drivers</button><button data-do="tab makers"${teams ? ' class="on"' : ''}>Makers</button></div>`;
  const cells = (each: number[]) => s.plan.map((_, i) => `<td class="${each[i] === undefined ? 'soft' : ''}">${each[i] ?? '·'}</td>`).join('');
  const body = teams ? C.teams().map((q, i) => { const each = Array.from({ length: C.done }, (_, r) => C.teams(r + 1).find(t => t.brand === q.brand)!.points - (r ? C.teams(r).find(t => t.brand === q.brand)!.points : 0)); return `<tr style="--i:${i}"${q.brand === s.brand ? ' class="me"' : ''}><td>${q.place}</td><td>${badge(q.brand)}</td><td>${makerOf(q.brand).name}</td>${cells(each)}<td>${q.points}</td></tr>`; }).join('') : C.table().map((q, i) => `<tr style="--i:${i}"${q.id === YOU ? ' class="me"' : ''}><td>${q.place}${moved(q)}</td><td>${badge(q.brand)}</td><td>${who(q.id)}</td>${cells(q.each)}<td>${q.points}</td></tr>`).join('');
  return `<div class="page full-table"><header><h1>Standings</h1>${tabs}</header><div style="margin-top:1.6rem"><table class="field wide"><tr><th></th><th></th><th></th>${head}<th>Points</th></tr>${body}</table></div></div>`;
}

/** Every championship that was driven to its end, the latest first. */
export const seasons = (C: Career): string => C.past.length ? `<table class="field wide past"><tr><th></th><th></th><th></th><th>Class</th><th>Difficulty</th><th>Rallies won</th><th>Makers</th><th>Points</th></tr>${[...C.past].reverse().map((p, i) => `<tr style="--i:${i}"${p.place === 1 ? ' class="me"' : ''}><td>${nth(p.place)}</td><td>${badge(p.brand)}</td><td>Season ${p.number}, ${makerOf(p.brand).name}</td><td>Group ${p.group}</td><td>${gradeOf(p.level).name}</td><td>${p.wins || ''}</td><td>${nth(p.team)}</td><td>${p.points}</td></tr>`).join('')}</table>` : '<p class="soft" style="margin-top:1rem">No season has been driven to its end yet.</p>';

/** What can be read about a line of a weekend: its road if it is still to come, its times if it is driven, and the result so far. */
export function beside(C: Career, rally: number, on: string, who: (id: string) => string): string {
  const w = C.season!.plan[rally]; if (on === 'all') return `<div class="sheet"><h2>After ${C.driven(rally)} of ${w.stages.length} stages</h2>${times(C.rally(rally), who, 16)}</div>`; const i = Number(on); if (i < C.driven(rally)) return `<div class="sheet"><h2>${stageOf(w.stages[i].id).name}</h2>${times(C.stage(rally, i), who, 16)}</div>`;
  const g = stageOf(w.stages[i].id), c = cardOf(g.id); return `<div class="map"><p class="soft">${g.about}</p>${route(c)}<div>${hills(c)}<div class="facts">${facts(g.id, 'forward')}</div></div></div>`;
}
/** Length, corners and what else there is to say in numbers. */
export function facts(id: string, dir: string): string { const c = cardOf(id), up = dir === 'back' ? c.fall : c.climb, down = dir === 'back' ? c.climb : c.fall, S: [string | number, string][] = [[`${c.km} km`, 'long'], [c.corners, 'corners'], [c.hairpins, c.hairpins === 1 ? 'hairpin' : 'hairpins'], ...(!c.jumps ? [[`${up} m`, 'up'], [`${down} m`, 'down']] : [[c.jumps, c.jumps === 1 ? 'jump' : 'jumps'], [`${c.straight} m`, 'longest straight']]) as [string | number, string][]]; return S.filter(q => q[0] !== '0 m' && q[0] !== 0).map(([n, t]) => `<div><b>${n}</b>${t}</div>`).join(''); }
/** A weekend: its four stages, what is driven and what comes next. */
export function weekend(C: Career, rally: number): string {
  const s = C.season!, w = s.plan[rally], r = rallyById(w.rally), n = C.next, k = C.driven(rally), here = n?.rally === rally, me = k ? C.rally(rally).find(q => q.id === YOU)! : null;
  return `<div class="page rally"><header><div><p class="soft">Round ${rally + 1} of ${s.plan.length}, ${r.month}. ${r.place}, ${r.country}</p><h1>${big(r.name)}</h1></div></header><div class="choose"><div><div class="strips">${w.stages.map((x, i) => { const g = stageOf(x.id), c = cardOf(x.id), l = i < k ? C.stage(rally, i).find(q => q.id === YOU)! : null, now = here && n!.stage === i; return `<button class="strip ss ${l ? 'over' : now ? 'now' : ''}" data-do="ss ${i}" style="--i:${i + 1}"><i>${i + 1}</i><strong>${big(g.name)}${x.night ? moon : ''}</strong><small>${c.km} km. ${g.short}${i === w.stages.length - 1 ? `. ${POWER[0]} extra points` : ''}</small><div class="you">${l ? `${nth(l.place)}<b>${total(l.time)}</b>` : now ? '<b class="tube">Next</b>' : ''}</div></button>`; }).join('')}${me ? `<button class="strip ss all" data-do="ss all" style="--i:6"><i></i><strong>${k === w.stages.length ? 'Result' : 'Overall'}</strong><small>${k === w.stages.length ? 'All four stages together' : `After ${k} of ${w.stages.length} stages`}</small><div class="you">${nth(me.place)}<b>${total(me.time)}</b></div></button>` : ''}</div><p class="soft">${here ? left(C) : k ? '' : r.about}</p></div><div class="beside"></div></div></div>`;
}
/** Fresh starts in words. */
export const left = (C: Career): string => { const n = C.left; return n === null ? 'You may start a stage again as often as you like.' : n ? `${n} fresh ${n === 1 ? 'start' : 'starts'} left on this rally.` : 'No fresh start left on this rally.'; };
/** What leaving a running stage would cost. */
export const price = (C: Career): string => C.left === null ? 'The stage waits for you' : C.left ? 'Costs a fresh start' : `Gives the stage up: last, by ${GIVEN_UP} s`;

/** Three steps, the winner in the middle. */
const steps = (l: { id: string; brand: string; note: string }[], who: (id: string) => string): string => `<div class="steps">${[1, 0, 2].map(i => { const q = l[i]; return `<div class="s${i + 1}${q.id === YOU ? ' me' : ''}" style="--c:${makerOf(q.brand).neon}">${emblem(makerOf(q.brand))}<b>${who(q.id)}</b><span>${q.note}</span><i>${i + 1}</i></div>`; }).join('')}</div>`;
/** A weekend is over: who stands where, and what it is worth. */
export function podium(C: Career, rally: number, who: (id: string) => string): string {
  const s = C.season!, r = rallyById(s.plan[rally].rally), l = C.scores(rally), me = l.find(q => q.id === YOU)!, say = me.place === 1 ? 'You have won it.' : me.place < 4 ? 'On the podium.' : me.points ? 'In the points.' : 'No points this time.';
  return `<div class="page after"><header><div><p class="soft">Round ${rally + 1} of ${s.plan.length}. ${r.place}, ${r.country}</p><h1>${big(r.name)}</h1></div><div class="stand"><div><b>${nth(me.place)}</b>${total(me.time)}</div><div><b>+${me.points}</b>${me.points === 1 ? 'point' : 'points'}</div></div></header><div class="split"><div><p class="verdict"><span class="tag">${say}</span></p>${steps(l.slice(0, 3).map((q, i) => ({ ...q, note: i ? behind(q.time - l[0].time) : total(q.time) })), who)}</div><div class="sheet"><table class="field pts"><tr><th></th><th></th><th></th><th>Time</th><th>Last stage</th><th>Points</th></tr>${part(l, 14).map((q, i) => q ? `<tr style="--i:${i}"${q.id === YOU ? ' class="me"' : ''}><td>${q.place}</td><td>${badge(q.brand)}</td><td>${who(q.id)}</td><td>${total(q.time)}</td><td>${q.power ? `+${q.power}` : ''}</td><td>${q.points || ''}</td></tr>` : '<tr class="skip"><td colspan="6"></td></tr>').join('')}</table></div></div><div class="tabs acts" data-line><button class="go" data-do="on">${C.over ? 'The championship' : 'Back to the calendar'}</button></div></div>`;
}
/** The year is over. */
export function champion(C: Career, who: (id: string) => string): string {
  const s = C.season!, t = C.table(), me = t.find(q => q.id === YOU)!, team = C.teams().find(q => q.brand === s.brand)!, b = makerOf(s.brand), best = me.each.indexOf(Math.max(...me.each)), up = s.level === 'easy' ? 'Medium' : s.level === 'medium' ? 'Hard' : '';
  const say = me.place === 1 ? 'Champion.' : me.place < 4 ? 'So close.' : 'There is always next year.', text = me.place === 1 ? `${b.town} has closed the works for a day. ${up ? `The next step would be ${up}.` : 'There is nothing harder than this.'}` : me.place < 4 && up ? `On the podium at the end of the year. You are ready for ${up}.` : `${b.name} would take you again. So would four others.`;
  return `<div class="page after"><header><div>${mark(b)}<h1>Season ${s.number}</h1><p class="soft">Group ${s.group}, ${gradeOf(s.level).name}</p></div><div class="stand"><div><b>${nth(me.place)}</b>${pts(me.points)}</div><div><b>${nth(team.place)}</b>${b.name}</div></div></header><div class="split"><div><p class="verdict"><span class="tag">${say}</span></p><p class="soft">${text}</p>${steps(t.slice(0, 3).map(q => ({ ...q, note: pts(q.points) })), who)}</div><div class="sheet">${ranking(t, who, 12)}<div class="facts many"><div><b>${me.wins}</b>${me.wins === 1 ? 'rally' : 'rallies'} won</div><div><b>${me.podiums}</b>on the podium</div><div><b>${s.runs.flat().filter((_, i) => { const w = Math.floor(i / 4); return C.stage(w, i % 4).find(q => q.id === YOU)?.place === 1; }).length}</b>stages won</div><div><b>${rallyById(s.plan[best].rally).short}</b>best weekend</div></div></div></div><div class="tabs acts" data-line><button class="go" data-do="anew">New season</button><button data-do="go standings">Every rally, every driver</button><button data-do="go home">Main menu</button></div></div>`;
}

/** The contract: which car, how hard, under which name. The maker has been chosen before. */
export function sign(o: Offer, name: string): string {
  const b = makerOf(o.brand), car = carFor(o.brand, o.group), C = carOf(car); return `<div class="page"><div>${mark(b)}<h1 class="model" style="margin-top:1.4rem!important">${word(b.models[car], C.name)}</h1></div><div class="plan"><div class="rows">${[['group', 'Class', GROUPS.find(g => g.id === o.group)!.name], ['level', 'Difficulty', gradeOf(o.level).name], ['driver', 'Your name', name]].map(([k, n, v]) => `<div class="row${k === 'driver' ? ' more' : ''}" data-k="${k}" tabindex="-1"><b>${n}</b><span>${k === 'driver' ? `<u>${v}</u>` : `<i></i><u>${v}</u><i></i>`}</span></div>`).join('')}</div><div class="terms"><p>${terms(o)}</p><h2>Your team</h2>${DRIVERS.filter(d => d.brand === o.brand && d !== seatOf(o.brand)).map(d => `<p><b>${d.name}</b> <span class="soft">${d.line}</span></p>`).join('')}</div><button class="go" data-do="sign">Sign for the season</button></div></div>`;
}
const terms = (o: Offer): string => { const C = carOf(carFor(o.brand, o.group)); return `${C.drive}, ${C.facts.hp} hp, ${C.facts.kg} kg. All five makers bring one car of this group, so nobody has an excuse. ${gradeOf(o.level).say}`; };
