import { sections } from '../customs.ts';
import { isStreet } from '../tuning.ts';
import type { Measured } from '../measure.ts';
import type { Chosen, Setups } from '../setups.ts';
import { READY, SLIDERS, speedIn, STEPS, type Slider, tabsFor, type Tune, tuned } from '../tuning.ts';
import type { CarPhysics } from '../../physics/vehicle.ts';
import { curves } from './art.ts';

/** One line of the workshop: the scale has its zero in the middle, that is the factory. */
export const tuneRow = (s: Slider): string => s.pick ? `<div class="row tuner" data-k="tune ${s.key}" tabindex="-1"><b>${s.name}</b><span><i></i><u></u><i></i></span></div>` : `<div class="row tuner" data-k="tune ${s.key}" tabindex="-1"><b>${s.name}<small class="fig"></small></b><span><i></i><u class="mid"><s><em></em><q></q></s><small class="ends"><span>${s.low}</span><span>${s.high}</span></small></u><i></i></span></div>`;
export function setTuneRow(e: HTMLElement, s: Slider, v: number, car: CarPhysics): void {
  if (s.pick) { e.querySelector('u')!.textContent = s.pick[v]; e.classList.toggle('moved', v !== 0); return; }
  const k = v / STEPS * 50, em = e.querySelector<HTMLElement>('em')!, q = e.querySelector<HTMLElement>('q')!; em.style.left = `${Math.min(50, 50 + k)}%`; em.style.width = `${Math.abs(k)}%`; q.style.left = `${50 + k}%`; e.querySelector('.fig')!.textContent = s.show?.(car) ?? (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : 'Factory'); e.classList.toggle('moved', v !== 0);
}
export const tabOf = (car: CarPhysics, id: string) => { const l = tabsFor(car); return l.find(t => t.id === id) ?? l[0]; };

/** Engine speed over road speed in every gear, the factory's behind it. */
export function gearChart(now: CarPhysics, base: CarPhysics): string {
  const top = Math.max(speedIn(now, now.drive.gears.length - 1), speedIn(base, base.drive.gears.length - 1), 200), most = now.engine.limiter, X = (v: number) => 40 + v / top * 950, Y = (r: number) => 250 - r / most * 216; let g = ''; for (let v = 0; v <= top; v += 50) g += `<path d="M${X(v)} 30V250" stroke="rgba(236,239,241,.09)" stroke-width="2"/><text x="${X(v)}" y="282" text-anchor="middle" fill="#9da5ac" font-size="23">${v}</text>`;
  const saw = (c: CarPhysics) => c.drive.gears.map((_, i) => { const end = speedIn(c, i), from = i ? speedIn(c, i - 1) : 0; return `M${X(from).toFixed(1)} ${Y(most * from / end).toFixed(1)}L${X(end).toFixed(1)} ${Y(most).toFixed(1)}`; }).join('');
  return `<svg class="curve" viewBox="0 0 1000 292" fill="none" role="img" aria-label="Engine speed over road speed in every gear">${g}<path d="${saw(base)}" stroke="#7d868d" stroke-width="3" stroke-dasharray="7 7"/><path d="${saw(now)}" stroke="var(--neon)" stroke-width="5" stroke-linejoin="round" style="filter:drop-shadow(0 0 8px var(--neon))"/>${now.drive.gears.map((_, i) => `<text x="${X(speedIn(now, i))}" y="24" text-anchor="middle" fill="#eceff1" font-size="24" font-weight="600">${i + 1}</text>`).join('')}</svg>`;
}
/** Beside the settings: what the chosen one does, and for engine and gears a picture of it. */
export const picture = (tab: string, base: CarPhysics, tune: Tune): string => { const c = tuned(base, tune); return tab === 'engine' ? curves(c.engine, base.engine) : tab === 'gears' ? gearChart(c, base) : ''; };

const LINES: { key: keyof Measured; name: string; unit: string; digits: number; /** Is less better? Nothing for a matter of taste. */ less?: boolean; ends?: [string, string]; least: number }[] = [
  { key: 'to60', name: '0 to 60 km/h', unit: 's', digits: 2, less: true, least: 0.03 }, { key: 'to100', name: '0 to 100 km/h', unit: 's', digits: 2, less: true, least: 0.04 }, { key: 'top', name: 'Top speed', unit: 'km/h', digits: 0, less: false, least: 1 }, { key: 'stop', name: 'Braking distance', unit: 'm', digits: 1, less: true, least: 0.3 }, { key: 'grip', name: 'Grip in corners', unit: 'g', digits: 2, less: false, least: 0.008 },
  { key: 'lift', name: 'Foot off in a corner', unit: '', digits: 2, ends: ['Pushes wide', 'Tail comes round'], least: 0.03 }, { key: 'power', name: 'Foot down in a corner', unit: '', digits: 2, ends: ['Pushes wide', 'Tail comes round'], least: 0.03 },
];
/** The test bench: this setup against the factory's. */
export function bench(now: Measured | null, base: Measured | null, busy: boolean): string {
  if (!now || !base) return `<p class="soft">${busy ? 'Out on the test track' : 'The test track could not be reached.'}</p>`;
  return `<table class="bench${busy ? ' busy' : ''}">${LINES.filter(l => now[l.key]).map(l => { const a = now[l.key], b = base[l.key], d = a - b, small = Math.abs(d) < l.least; if (l.ends) { const x = (v: number) => (50 + Math.max(-1, Math.min(1, v)) * 48).toFixed(1); return `<tr><td>${l.name}</td><td colspan="2"><div class="lean"><s><q class="was" style="left:${x(b)}%"></q><q style="left:${x(a)}%"></q></s><small><span>${l.ends[0]}</span><span>${l.ends[1]}</span></small></div></td></tr>`; } return `<tr><td>${l.name}</td><td>${a.toFixed(l.digits)}<small> ${l.unit}</small></td><td class="${small ? 'soft' : (d < 0) === !!l.less ? 'gain' : 'loss'}">${small ? 'same' : `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(l.digits)}`}</td></tr>`; }).join('')}</table>`;
}

/** How far a setting is from the factory's, 0-1. */
const far = (s: Slider, t: Tune): number => s.pick ? 1 : Math.abs(t[s.key]) / STEPS;
/** What is different from the factory, in words, for the list of setups. */
export const changes = (t: Tune, car: CarPhysics): string => { const packages = sections.Performance.filter(s => t[s.key]);
  const l = SLIDERS.filter(s => t[s.key] && !(isStreet(car.id) && s.key === 'tyres') && (!s.has || s.has(car))).sort((a, b) => far(b, t) - far(a, t)); if (packages.length) return packages.slice(0, 6).map(p => `<li><span>${p.label}</span><b>${p.picks[t[p.key]]}</b><em style="width:${t[p.key] * 100 / 3}%"></em></li>`).join('') + (packages.length > 6 || l.length ? '<li class="soft">See workshop for full setup</li>' : '');
  return l.length ? l.slice(0, 7).map(s => `<li><span>${s.name}</span><b>${t[s.key] > 0 ? s.high : s.low}</b><em style="width:${far(s, t) * 100}%"></em></li>`).join('') + (l.length > 7 ? `<li class="soft">and ${l.length - 7} more</li>` : '') : '<li class="soft">Everything as it left the factory.</li>'; };
export const aboutSetup = (S: Setups, car: string, id: string, base: CarPhysics): string => { const r = isStreet(car) && id === 'factory' ? { name: 'Stock', about: 'Factory settings on road tyres.', tune: { tyres: 1 } } : READY.find(q => q.id === id), o = S.own(car).find(q => q.id === id), t = r?.tune ?? o?.tune ?? {}; return `<h2>${r?.name ?? o?.name ?? ''}</h2><p class="soft">${r?.about ?? (o?.changed ? `Saved on ${new Date(o.changed).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}.` : '')}</p><ul class="diff">${changes(t, base)}</ul>`; };
export const setupName = (n: Chosen): string => n.open && n.id === 'factory' && n.name.endsWith('changed') ? 'Not saved yet' : n.name;

/** Letters for a name, so that a controller can write as well. */
export const LETTERS = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKLÅ', 'ZXCVBNMÄÖ-'];
export const letters = (): string => `<div class="letters">${LETTERS.map(r => `<div>${[...r].map(c => `<button data-do="letter ${c}">${c}</button>`).join('')}</div>`).join('')}<div class="wide"><button data-do="letter space">Space</button><button data-do="letter back">Delete</button><button data-do="letter done">Done</button></div></div>`;
export const wrench = '<svg class="wrench" viewBox="0 0 24 24" role="img" aria-label="With an own setup"><path d="M21.500 6.400l-3.700 3.700-3.200-.7-.7-3.200 3.700-3.700a6 6 0 0 0-7.700 7.700L2.700 17.400a2.750 2.750 0 0 0 3.900 3.900l7.200-7.200a6 6 0 0 0 7.700-7.700z"/></svg>';
