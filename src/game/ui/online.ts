import { GROUPS } from '../brands.ts';
import { carOf } from '../cars.ts';
import type { Board, Cloud, Place, Ranked, Wanted } from '../cloud.ts';
import { grid, meetings, meetingOf } from '../disciplines.ts';
import { roadOf, stageOf } from '../stages.ts';
import { moon } from './art.ts';
import { list, num, plate, way } from './bits.ts';
import { behind, total } from './career.ts';
import { wrench } from './tune.ts';

/** The screens that need the server: the account and the leaderboards. */
export const safe = (t: string): string => t.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// ---- The account ----
export type Field = 'username' | 'password' | 'confirm';
/** What is being written, and what came back. */
export interface Entry { how: 'login' | 'register'; username: string; password: string; confirm: string; on: Field; busy: boolean; error: string; wrong: string; /** For the letters on the screen. */ shift: boolean; clear: boolean; /** Logging out waits for a second press. */ sure: boolean }
export const blank = (how: Entry['how'] = 'login', username = ''): Entry => ({ how, username, password: '', confirm: '', on: username ? 'password' : 'username', busy: false, error: '', wrong: '', shift: false, clear: false, sure: false });
export const fields = (e: Entry): Field[] => e.how === 'login' ? ['username', 'password'] : ['username', 'password', 'confirm'];
export const LENGTHS: Record<Field, number> = { username: 18, password: 200, confirm: 200 };
const KEYS = ['1234567890', 'qwertyuiop', 'asdfghjklå', 'zxcvbnmäö-', '_.,!?@#+*/'], TITLES: Record<Field, string> = { username: 'Username', password: 'Password', confirm: 'Password again' };
const letters = (e: Entry): string => `<div class="letters small">${KEYS.map(r => `<div>${[...r].map(c => e.shift ? c.toUpperCase() : c).map(c => `<button data-do="char ${c}">${c}</button>`).join('')}</div>`).join('')}<div class="wide"><button data-do="char shift">${e.shift ? 'abc' : 'ABC'}</button><button data-do="char clear">${e.clear ? 'Hide' : 'Show'}</button><button data-do="char back">Delete</button></div></div>`;
/** `pad`: no keyboard at hand, so there are letters to pick. */
export function door(e: Entry, pad: boolean, again: string | null): string {
  const join = e.how === 'register', auto: Record<Field, string> = { username: 'username', password: join ? 'new-password' : 'current-password', confirm: 'new-password' };
  return `<h1>${join ? 'Register' : 'Log in'}</h1><div><div class="tabs" data-line><button data-do="entry login"${join ? '' : ' class="on"'}>Log in</button><button data-do="entry register"${join ? ' class="on"' : ''}>Register</button></div><p class="soft">${again ? `${safe(again)} has been logged out. Log in again, and everything since then is saved.` : join ? 'A name and a password, nothing else. What you have driven in this browser comes with you.' : 'Your times, championship and setups, in every browser, and your name on the leaderboards.'}</p><form class="rows entry" novalidate>${fields(e).map(f => `<label class="row${e.wrong === f ? ' wrong' : ''}" data-k="field ${f}"><b>${TITLES[f]}</b><input name="${f}" type="${f === 'username' || e.clear ? 'text' : 'password'}" value="${safe(e[f])}" maxlength="${LENGTHS[f]}" autocomplete="${auto[f]}" autocapitalize="none" autocorrect="off" spellcheck="false"${pad ? ' inputmode="none"' : ''}></label>`).join('')}</form><p class="wrongs" role="alert">${safe(e.error)}</p><button class="go" data-do="submit"${e.busy ? ' aria-busy="true"' : ''}>${e.busy ? 'One moment' : join ? 'Register' : 'Log in'}</button>${join ? '<p class="soft small">There is no mail address, so a forgotten password cannot be sent to you. Choose one you can remember.</p>' : ''}${again ? `<div style="margin-top:2.4rem">${list([['logout', e.sure ? 'Go on and lose it' : 'Go on without an account', e.sure ? 'What is not saved yet is lost' : 'Your save stays on the server and leaves this browser']], 'short')}</div>` : ''}${pad ? letters(e) : ''}</div>`;
}
/** How it stands with the server, in one line. */
export function standing(c: Cloud): string {
  if (c.offline) return `The server cannot be reached. ${c.waiting ? `${c.waiting} ${c.waiting === 1 ? 'run waits' : 'runs wait'} here and will be sent later.` : 'What you do is kept here and sent later.'}`;
  return c.waiting ? `Sending ${c.waiting} ${c.waiting === 1 ? 'run' : 'runs'}.` : c.unsaved ? 'Saving.' : 'Everything is saved.';
}
export const home = (c: Cloud, e: Entry): string => `<div><p class="soft">Logged in as</p><h1 class="name">${safe(c.player!.name)}</h1></div><div class="split"><div>${list([...(c.found ? [['carry', 'Take the times along', 'Somebody has driven in this browser without an account'] as [string, string, string]] : []), ['go leaderboard', 'Leaderboard', 'You against everybody else'], ['go records', 'Your records', 'Your best runs on every road'], ['logout', e.sure ? 'Log out anyway' : 'Log out', e.sure ? 'What is not saved yet is lost' : 'Your save stays on the server']], 'short')}<p class="wrongs" role="alert">${safe(e.error)}</p></div><div class="sheet"><h2>Your save</h2><p class="standing">${standing(c)}</p><p class="soft" style="margin-top:1rem">Times, ghosts, championship, setups, driving help and music follow you into every browser. The graphics settings stay with the computer they were made for.</p>${c.found ? `<p style="margin-top:1rem">There are times in this browser that belong to no account. If they are yours, take them along: they join your records and go on the leaderboards.${c.clash ? ' Only the championship stays behind, for your account has one already.' : ''}</p>` : ''}</div></div>`;

// ---- Leaderboards ----
export const LIGHTS: [string, string][] = [['all', 'Day and night'], ['day', 'Day'], ['night', 'Night']], TUNES: [string, string][] = [['all', 'Any tune'], ['default', 'Default tune'], ['own', 'Own tune']];
export interface World { want: Wanted; board: Board | null; /** Which question `board` answers. */ of: string; busy: boolean; error: string }
export const question = (w: Wanted): string => JSON.stringify([w.stage, w.dir, w.car, w.light, w.tune, w.offset]);
const tabs = (l: [string, string, boolean][]): string => l.map(([d, n, on]) => `<button data-do="${d}"${on ? ' class="on"' : ''}>${n}</button>`).join('');
export const filters = (w: Wanted): string => `<div class="tabs" data-line>${tabs(meetings.map(q => [`world rally ${q.id}`, q.short, q === meetingOf(w.stage)]))}</div><div class="tabs" data-line>${tabs(meetingOf(w.stage).stages.map(s => [`world stage ${s.id}`, stageOf(s.id).name, s.id === w.stage]))}</div><div class="tabs" data-line>${tabs(['forward', 'back'].map(d => [`world dir ${d}`, way(w.stage, d), d === w.dir]))}<span class="gap"></span>${tabs(LIGHTS.map(([k, n]) => [`world light ${k}`, n, k === w.light]))}<span class="gap"></span>${tabs(TUNES.map(([k, n]) => [`world tune ${k}`, n, k === w.tune]))}</div><div class="tabs" data-line><button data-do="world car all"${w.car === 'all' ? ' class="on"' : ''}>All cars</button>${tabs(GROUPS.map(g => [`world car ${g.id}`, g.name, g.id === w.car]))}${grid(w.stage).map(c => `<button class="car${w.car === c.id ? ' on' : ''}" data-do="world car ${c.id}">${num(c.id)}</button>`).join('')}</div>`;
/** Own tune with a wrench, as in the records. Tyres are only worth a word if they are not the ones the road asks for. */
const how = (p: Place, stage: string): string => `${p.tune === 'own' ? `<span class="with own">${wrench}Own tune</span>` : '<span class="with">Default tune</span>'}${(p.tyres === 'street') === (roadOf(stage) === 'tarmac') ? '' : `<span class="with">${p.tyres === 'street' ? 'Street' : 'Rally'} tyres</span>`}`;
const light = (night: boolean): string => night ? `${moon} Night` : 'Day';
const day = (at: number): string => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
function nothing(w: World, name: string | null): string { return `<p class="soft none">${w.error ? safe(w.error) : !w.board ? 'Asking the server' : `Nobody has driven this one yet. ${name ? 'Be the first.' : 'Log in and be the first.'}`}</p>`; }
/** The table with its pages. `name`: of the player, null without an account. */
export function ranking(w: World, name: string | null): string {
  const b = w.board, W = w.want; if (w.error || !b || !b.players) return nothing(w, name);
  const line = (p: Place, i: number): string => `<tr style="--i:${i}"${p.mine ? ' class="me"' : ''}><td>${p.rank}</td><td>${safe(p.name)}</td><td>${total(p.total)}</td><td>${p.total > b.first! ? behind(p.total - b.first!) : ''}</td><td>${num(p.car)}${plate(p.car)}</td><td>${light(p.night)}</td><td>${how(p, W.stage)}</td><td>${p.penalty ? `${p.penalty / 1000} s penalty` : ''}</td><td>${day(p.at)}</td></tr>`;
  const last = Math.min(b.players, b.offset + b.rows.length), mine = b.me && !b.rows.some(r => r.mine) ? `<tr class="skip"><td colspan="9"></td></tr>${line(b.me, b.rows.length)}` : '', at = b.me ? Math.floor((b.me.place - 1) / b.page) * b.page : -1;
  const pages: [string, string][] = b.players > b.page ? [...(b.offset > 0 ? [[`page 0`, 'Top'], [`page ${Math.max(0, b.offset - b.page)}`, 'Faster']] : []) as [string, string][], ...(last < b.players ? [[`page ${b.offset + b.page}`, 'Slower']] : []) as [string, string][], ...(at >= 0 && at !== b.offset ? [[`page ${at}`, 'My place']] : []) as [string, string][]].filter(([d], i, l) => l.findIndex(q => q[0] === d) === i) : [];
  return `<table class="field wide world"><tr><th></th><th>Player</th><th>Time</th><th>Behind</th><th>Car</th><th>Light</th><th>Tune</th><th></th><th></th></tr>${b.rows.map(line).join('')}${mine}</table><div class="tabs pages" data-line>${pages.map(([d, n]) => `<button data-do="${d}">${n}</button>`).join('')}<span class="soft">${b.rows.length ? `${b.offset + 1} to ${last} of ${b.players} ${b.players === 1 ? 'player' : 'players'}` : ''}${name ? b.me ? '' : '. You have no time here yet' : '. Log in to see your place'}</span></div>`;
}
/** The first ten beside a result. */
export function top(w: World, name: string | null): string {
  const b = w.board; if (w.error || !b || !b.players) return nothing(w, name);
  const line = (p: Place): string => `<tr${p.mine ? ' class="me"' : ''}><td>${p.rank}</td><td>${safe(p.name)}${p.night ? moon : ''}${p.tune === 'own' ? ` ${wrench}` : ''}</td><td>${total(p.total)}</td><td>${p.total > b.first! ? behind(p.total - b.first!) : ''}</td></tr>`;
  return `<table class="field world">${b.rows.map(line).join('')}${b.me && !b.rows.some(r => r.mine) ? `<tr class="skip"><td colspan="4"></td></tr>${line(b.me)}` : ''}</table><p class="soft" style="margin-top:.8rem">Best time of every player with ${carOf(w.want.car).name}, by day and night. ${b.players} ${b.players === 1 ? 'player' : 'players'}.</p>`;
}
/** One line under a result. */
export function placed(r: Ranked | null, time: number, c: Pick<Cloud, 'player' | 'expired'>): string {
  if (!c.player) return 'Not on the leaderboard: you are not logged in.'; if (c.expired) return 'Not on the leaderboard yet: log in again to send this run.'; if (!r) return 'Leaderboard: sending your time.';
  if (r.state === 'waiting') return 'The server cannot be reached. This run goes on the leaderboard as soon as it can.'; if (r.state === 'refused' || r.rank === null) return 'The server did not accept this run for the leaderboard.';
  const n = r.players === 1 ? 'the only player' : `of ${r.players} players`; return `Leaderboard: <b>place ${r.rank}</b>, ${n} with this car${r.best !== null && r.best < Math.round(time * 1000) ? `, with your ${total(r.best)}` : ''}.`;
}
