import type { Direction } from './course.ts';
import { routePoints } from './ui/art.ts';
import { cardOf } from './ui/cards.ts';
import { clock } from './run.ts';
import { nth } from './career/field.ts';
import { CARS, type CarInfo } from './cars.ts';
import { Dial, FACES } from './dial.ts';
import type { Note } from './layout.ts';
import { type Crossing, signed } from './sectors.ts';

const CSS = `
.lapmap{position:absolute;left:2.2rem;bottom:9.6rem;width:min(22rem,25vw);filter:drop-shadow(0 1px 3px #000)}
.lapmap svg{width:100%;overflow:visible}
.lapmap span{display:block;font-weight:600;letter-spacing:.065em;font-size:1.15rem;text-transform:uppercase}
@media(max-height:520px){.lapmap{width:15vw;bottom:6.5rem}}
.hud{font-stretch:62%;position:fixed;inset:0;pointer-events:none;text-shadow:0 0 2px rgba(0,0,0,.65),0 1px .3rem rgba(0,0,0,.6),0 0 1rem rgba(0,0,0,.35);font-variant-numeric:tabular-nums}
.time,.gap,.notes,.dialbox,.prog,.secs{contain:layout style;will-change:transform}/* each a sheet of its own: a new hundredth on the clock repaints the clock and nothing else */
.time{position:absolute;left:2.2rem;top:1.5rem;min-width:12rem;font-size:4.1rem;font-weight:600;font-stretch:50%;line-height:.95}.time b{display:block;font-weight:inherit}.time small{display:block;font-size:1.3rem;font-weight:500;font-stretch:68%;opacity:.85;margin-top:.4rem}.time small:empty{display:none}
.prog{position:absolute;left:2.2rem;right:2.2rem;bottom:1.4rem;height:2px;background:rgba(236,239,241,.25)}.prog i{display:block;height:100%;transform:scaleX(0);transform-origin:0 50%;will-change:transform;background:var(--neon);box-shadow:0 0 .3rem var(--neon),0 0 .9rem var(--neon)}
.bottle{position:absolute;bottom:2.5rem;right:26rem;background:#090e14b0;color:#85e7ff;padding:.25rem .8rem;border-bottom:.22rem solid currentColor;font-size:1.55rem;font-weight:650}
.dialbox{position:absolute;right:1.4rem;bottom:2rem;width:clamp(15rem,22vw,24.5rem);aspect-ratio:1;text-shadow:none}.dial{position:absolute;inset:0;width:100%;height:100%}
.notes{position:absolute;top:1.4rem;left:0;right:0;justify-content:center;display:flex;gap:1.6rem;align-items:flex-start}.note{text-align:center;opacity:.55;transform:scale(.72);transform-origin:top center;transition:transform .18s,opacity .18s}.note.now{opacity:1;transform:none}.note svg{width:4.6rem;height:4.6rem;display:block;margin:0 auto;filter:drop-shadow(0 1px 3px rgba(0,0,0,.7))}.note b{font-size:1.75rem;font-weight:600;display:block;line-height:1.05}.note span{font-size:1.25rem;opacity:.85}
.msg{position:absolute;top:33%;left:0;right:0;text-align:center;font-size:9rem;line-height:.95;font-weight:600;font-stretch:50%}.msg small{display:block;font-size:1.8rem;font-weight:500;font-stretch:70%;margin-top:.5rem;opacity:.95}
.warn{position:absolute;left:0;right:0;top:24%;text-align:center;font-size:3.6rem;font-weight:650;font-stretch:52%;text-transform:uppercase;color:#ff5a48;opacity:0}.warn.on{opacity:1}.pen{color:#ff7d66}.fade{position:fixed;inset:0;background:#000;opacity:0;pointer-events:none}
.gap{position:absolute;left:15.2rem;top:1.75rem;font-size:2.4rem;font-weight:600}.fps{position:absolute;right:2.2rem;top:1.6rem;font:500 .875rem ui-monospace,monospace;text-align:right;white-space:pre;opacity:.85}.assist{white-space:pre-line;position:absolute;left:2.2rem;bottom:2.5rem;font-size:1.25rem;font-stretch:72%;opacity:.75;line-height:1.45}
.prog b{position:absolute;top:-4px;width:1px;height:.6rem;background:rgba(236,239,241,.7)}
.secs{position:absolute;left:2.2rem;top:10.1rem;display:grid;grid-template-columns:auto auto auto;gap:3px .9rem;font-size:1.35rem;line-height:1.2}.secs div{display:contents}.secs span{opacity:.7}.secs .done span,.secs .now span{opacity:1}.secs .now span:first-child{color:var(--neon);filter:brightness(1.35);opacity:1}
.cross{position:absolute;top:17%;left:0;right:0;text-align:center;font-size:1.8rem;font-weight:550}.cross b{display:block;font-size:4.2rem;font-weight:600;font-stretch:50%;line-height:1}.place{position:absolute;left:2.2rem;top:16.6rem;font-size:2.9rem;font-weight:600;font-stretch:50%;line-height:1}.place small{font-size:1.35rem;font-weight:500;font-stretch:68%;opacity:.85;margin-left:.5rem}.place:empty{display:none}.gain,.secs .gain{color:#6fe39a}.loss,.secs .loss{color:#ff7d66}`;

const arrow = (n: Note): string => {
  if (n.extra === 'ice') return `<svg viewBox="0 0 64 64" fill="none" stroke="#a9e4ff" stroke-width="5" stroke-linecap="round">${[0, 60, 120].map(a => `<path transform="rotate(${a} 32 34)" d="M32 10V58M25 16l7 7 7-7M25 52l7-7 7 7"/>`).join('')}</svg>`;
  if (!n.dir) return `<svg viewBox="0 0 64 64" fill="none" stroke="${n.extra === 'big' ? '#ff6a4d' : '#fff'}" stroke-width="6" stroke-linecap="round"><path d="M6 46 Q32 ${n.extra === 'crest' ? 18 : 4} 58 46"/>${n.extra !== 'crest' ? '<path d="M32 22V8M24 15l8-8 8 8" stroke-width="5"/>' : ''}</svg>`;
  const t = n.grade === 0 ? 172 : [0, 0, 104, 82, 60, 40, 24][n.grade], a = t * Math.PI / 180, r = n.grade === 0 ? 11 : 30 - t * 0.1, m = n.dir > 0 ? 'scale(-1,1) translate(-64,0)' : ''; const x0 = n.grade === 0 ? 20 : 24, y1 = 36, ex = x0 + r - r * Math.cos(a), ey = y1 - r * Math.sin(a), dx = Math.sin(a), dy = -Math.cos(a), len = n.grade === 0 ? 14 : 12, tx = ex + dx * len, ty = ey + dy * len, c = n.grade <= 2 ? '#ff5f4a' : n.grade <= 4 ? '#ffc23d' : '#7fe39a';
  return `<svg viewBox="0 0 64 64" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><g transform="${m}"><path d="M${x0} 60V${y1}A${r} ${r} 0 0 1 ${ex.toFixed(1)} ${ey.toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}"/><path d="M${(tx - dx * 9 - dy * 9).toFixed(1)} ${(ty - dy * 9 + dx * 9).toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}L${(tx - dx * 9 + dy * 9).toFixed(1)} ${(ty - dy * 9 - dx * 9).toFixed(1)}"/></g></svg>`;
};
const label = (n: Note): string => n.extra ? (n.extra === 'big' ? 'Big jump' : n.extra === 'jump' ? 'Jump' : n.extra === 'ice' ? 'Ice' : 'Crest') : `${n.dir > 0 ? 'Left' : 'Right'} ${n.grade === 0 ? 'hairpin' : n.grade}${n.angle > 75 && n.grade > 2 ? ' long' : ''}`;

export class Hud {
  private q = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!; private noteKey = ''; private secCount = -1; private splitCount = -1; private splits: number[] | null = null;
  constructor() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    document.body.insertAdjacentHTML('beforeend', `<div class="fade"></div><div class="hud" hidden><div class="lapmap" hidden></div><div class="time"><b>0:00.00</b><small></small><small class="pen"></small></div><div class="gap"></div><div class="secs"></div><div class="place"></div><div class="notes"></div><div class="dialbox"></div><div class="bottle" hidden></div><div class="prog"><i></i>${[1, 2, 3].map(k => `<b style="left:${k * 25}%"></b>`).join('')}</div><div class="msg"></div><div class="cross"></div><div class="warn"></div><div class="fps"></div><div class="assist"></div></div>`); this.car(CARS[0]);
  }
  dial!: Dial; private shown = ''; /** Seconds until the words are looked at again: thirty times a second is faster than anybody reads. */ private wait = 0; private far = -1; private said: Record<string, string> = {}; private spans: Element[] = []; private spots: Record<string, Element> = {};
  /** Write something only if it is new. */
  private say(where: string, text: string): void { if (this.said[where] === text) return; this.said[where] = text; (this.spots[where] ??= this.q(where)).textContent = text; }
  /** The rev counter of the car that is driven. */
  car(c: CarInfo): void { const key = c.id + '/' + c.gauge.boost; if (this.shown === key) return; this.shown = key; this.dial = new Dial(this.q('.dialbox'), c.gauge, c.neon, { ...FACES[c.brand.id], emblem: c.brand.emblem }); }
  private marker: SVGCircleElement | null = null;
  private points: number[][] = [];
  circuit(id: string | undefined, dir: Direction): void {
    const map = this.q('.lapmap');
    map.hidden = !id; this.marker = null;
    if (!id) return;
    const c = cardOf(id), points = this.points = routePoints(c, dir);
    const path = points.map(([x, y]) => Math.round(x) + ',' + Math.round(y)).join(' ');
    map.innerHTML = `<svg viewBox="0 0 1000 520" fill="none" stroke-linejoin="round"><polyline points="${path}" stroke="#080b10" stroke-width="32"/><polyline points="${path}" stroke="white" stroke-width="15"/><rect x="${points[0][0] - 22}" y="${points[0][1] - 22}" width="44" height="44" stroke="white" stroke-width="8" fill="#080b10"/><circle r="30" fill="var(--neon)" stroke="white" stroke-width="10"/></svg><span>Lap 1 / 1 · ${c.km} km</span>`;
    this.marker = map.querySelector('circle');
  }
  show(on: boolean): void { this.q('.hud').hidden = !on; }
  /** The list under the clock: driven sectors with gain or loss, then what there is to beat. */
  sectors(done: { time: number; gain: number | null }[], rival: number[] | null, count: number): void {
    if (count === this.secCount && done.length === this.splitCount && rival === this.splits) return;
    this.secCount = count; this.splitCount = done.length; this.splits = rival;
    this.q('.secs').innerHTML = Array.from({ length: count }, (_, i) => { const d = done[i], g = d?.gain ?? null; return `<div class="${d ? 'done' : i === done.length ? 'now' : ''}"><span>S${i + 1}</span><span>${d ? clock(d.time) : rival ? clock(rival[i]) : ''}</span><span class="${g === null ? '' : g < 0 ? 'gain' : 'loss'}">${g === null ? '' : signed(g)}</span></div>`; }).join('');
  }
  private crossId = 0;
  /** A sector has just been completed. */
  crossing(c: Crossing): void {
    const e = this.q('.cross'), k = ++this.crossId, cls = (v: number | null) => v === null ? '' : v < 0 ? 'gain' : 'loss'; e.innerHTML = `Sector ${c.index + 1}<b class="${cls(c.gain)}">${c.gain === null ? clock(c.time) : signed(c.gain)}</b>${c.lead !== null && c.index > 0 ? `<span class="${cls(c.lead)}">${signed(c.lead)} overall</span>` : c.gain !== null ? clock(c.time) : ''}`; setTimeout(() => { if (k === this.crossId) e.textContent = ''; }, 3200);
  }
  /** The place in the field at the last split, null for none. It stays until the next one. */
  place(n: number | null, of = 0): void { const e = this.q('.place'); if (n === null) { this.crossId++; this.q('.cross').textContent = ''; } e.textContent = n ? nth(n) : ''; if (n) { const s = document.createElement('small'); s.textContent = `of ${of}`; e.append(s); } }
  /** A sector has just been completed in a race against others: the place, and how far it is to the quickest there. */
  standing(c: Crossing, place: number, gap: number, first: string): void { const e = this.q('.cross'), k = ++this.crossId; e.innerHTML = `Sector ${c.index + 1}<b>${nth(place)}</b><span class="${gap <= 0 ? 'gain' : 'loss'}">${signed(gap)}</span> ${gap <= 0 ? 'on' : 'to'} `; e.append(first); setTimeout(() => { if (k === this.crossId) e.textContent = ''; }, 3200); }
  private lastMessage = ''; private lastDetail = '';
  message(t: string, sub = ''): void {
    this.until++;
    if (this.lastMessage === t && this.lastDetail === sub) return;
    this.lastMessage = t; this.lastDetail = sub;
    const m = this.q('.msg'); m.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; m.append(s); } }
  private until = 0;
  /** A message that goes away by itself, unless another one has replaced it. */
  flash(t: string, sub: string, sec: number): void { this.message(t, sub); const k = ++this.until; setTimeout(() => { if (k === this.until) this.message(''); }, sec * 1000); }
  private dark = -1; fade(v: number): void { if (v !== this.dark) { this.dark = v; this.q('.fade').style.opacity = v.toFixed(3); } }
  warn(t: string): void { const w = this.q('.warn'); if (t) w.textContent = t; w.classList.toggle('on', !!t); }
  private lead = ''; /** Seconds behind (+) or ahead of (−) the ghost, null without one. */
  gap(v: number | null): void { const t = v === null ? '' : signed(Math.round(v * 20) / 20).slice(0, -1); if (t === this.lead) return; this.lead = t; const e = this.q('.gap'); e.textContent = t; e.className = `gap ${v === null ? '' : v < 0 ? 'gain' : 'loss'}`; }
  fps(t: string): void { this.q('.fps').textContent = t; }
  update(o: { nitrous?: number; spraying?: boolean; time: number; kmh: number; gear: number; rpm: number; boost: number; throttle: number; brake: number; clutch: boolean; launch: [number, number] | null; dt: number; progress: number; s: number; notes: Note[]; assist: string; best: number; penalty: number }): void {
    this.dial.update(o, o.dt); if ((this.wait -= o.dt) > 0) return; this.wait = Math.max(0, this.wait + 1 / 30);
    const bottle = this.q('.bottle');
    bottle.hidden = o.nitrous === undefined;
    if (!bottle.hidden) {
      this.say('.bottle', 'NOS  ' + Math.ceil(o.nitrous! * 100) + '%');
      bottle.style.color = o.spraying ? '#ffcd53' : '';
    }
    if (this.marker) {
      const t = o.progress * (this.points.length - 1), i = Math.min(this.points.length - 2, Math.floor(t));
      const a = this.points[i], b = this.points[i + 1];
      this.marker.setAttribute('transform', `translate(${a[0] + (b[0] - a[0]) * (t - i)} ${a[1] + (b[1] - a[1]) * (t - i)})`);
    }
    this.say('.time b', clock(o.time)); this.say('.time small', o.best ? `Best ${clock(o.best)}` : ''); this.say('.time .pen', o.penalty ? `Includes ${o.penalty} s penalty` : ''); this.say('.assist', o.assist); const far = Math.round(o.progress * 2000); if (far !== this.far) { this.far = far; this.q<HTMLElement>('.prog i').style.transform = `scaleX(${far / 2000})`; }
    const N = o.notes; let a = 0; while (a < N.length && N[a].s + (N[a].extra === 'ice' ? N[a].radius /* its length: the warning stands until the last patch */ : 0) <= o.s - 6) a++; const next = N.slice(a, a + 3), key = next.map(n => n.s).join(); const box = this.q('.notes'); if (key !== this.noteKey) { this.noteKey = key; box.innerHTML = next.map((n, i) => `<div class="note${i === 0 ? ' now' : ''}">${arrow(n)}<b>${label(n)}</b><span></span></div>`).join(''); this.spans = [...box.children].map(e => e.lastElementChild!); }
    this.spans.forEach((e, i) => { const d = next[i].s - o.s, t = d > 15 ? `${Math.round(d / 10) * 10} m` : ''; if (e.textContent !== t) e.textContent = t; });
  }
}
