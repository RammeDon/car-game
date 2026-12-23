import { Dial, dialArt } from './dial.ts';
import type { Note } from './layout.ts';
import { type Crossing, signed } from './sectors.ts';

const CSS = `
.hud{font-stretch:80%;position:fixed;inset:0;pointer-events:none;text-shadow:0 0 2px rgba(0,0,0,.55),0 1px 0.3125rem rgba(0,0,0,.55),0 0 1rem rgba(0,0,0,.28);font-variant-numeric:tabular-nums}
.time{position:absolute;left:2.125rem;top:1.625rem;font-size:2.875rem;font-weight:700;font-style:italic;line-height:1}.time small{display:block;font-size:1.062rem;font-weight:500;opacity:.85;margin-top:0.375rem}.time small:empty{display:none}
.prog{position:absolute;left:2.125rem;right:2.125rem;bottom:1.375rem;height:3px;background:rgba(255,255,255,.22)}.prog i{display:block;height:100%;width:0;background:#ffab0f}
.dialbox{position:absolute;right:1.625rem;bottom:2.125rem;width:clamp(11.88rem,17.5vw,18.12rem);text-shadow:none}.dial{display:block;width:100%;height:auto;font-family:inherit;overflow:visible}
.notes{position:absolute;top:1.5rem;left:50%;transform:translateX(-50%);display:flex;gap:1.625rem;align-items:flex-start}.note{text-align:center;opacity:.55;transform:scale(.72);transform-origin:top center;transition:transform .18s,opacity .18s}.note.now{opacity:1;transform:none}.note svg{width:4.625rem;height:4.625rem;display:block;margin:0 auto;filter:drop-shadow(0 1px 3px rgba(0,0,0,.6))}.note b{font-size:1.562rem;font-weight:600;display:block;line-height:1.05}.note span{font-size:1.125rem;opacity:.85}
.msg{position:absolute;top:34%;left:0;right:0;text-align:center;font-size:7rem;line-height:1;font-weight:850;font-style:italic;font-stretch:112%}.msg small{display:block;font-size:1.625rem;font-weight:500;margin-top:0.375rem;opacity:.95}
.warn{position:absolute;left:0;right:0;top:25%;text-align:center;font-size:2.75rem;font-weight:850;font-style:italic;font-stretch:108%;color:#ffab0f;opacity:0}.warn.on{opacity:1}.pen{color:#ff8a6b}.fade{position:fixed;inset:0;background:#000;opacity:0;pointer-events:none}
.gap{position:absolute;left:17rem;top:1.9rem;font-size:1.9rem;font-weight:700;font-variant-numeric:tabular-nums}.fps{position:absolute;right:2.125rem;top:1.625rem;font:500 0.875rem ui-monospace,monospace;text-align:right;white-space:pre;opacity:.85}.assist{position:absolute;left:2.125rem;bottom:2.625rem;font-size:1.125rem;opacity:.82;line-height:1.45}
.prog b{position:absolute;top:-3px;width:2px;height:0.5625rem;background:rgba(255,255,255,.65)}
.secs{position:absolute;left:2.125rem;top:7.625rem;display:grid;grid-template-columns:auto auto auto;gap:3px 0.875rem;font-size:1.188rem;line-height:1.2}.secs div{display:contents}.secs span{opacity:.78}.secs .done span,.secs .now span{opacity:1}.secs .now span:first-child{color:#ffab0f;opacity:1}
.cross{position:absolute;top:17%;left:0;right:0;text-align:center;font-size:1.688rem;font-weight:600}.cross b{display:block;font-size:3.375rem;font-weight:700;line-height:1.05}.gain,.secs .gain{color:#7fe08a}.loss,.secs .loss{color:#ff8a6b}`;

const arrow = (n: Note): string => {
  if (!n.dir) return `<svg viewBox="0 0 64 64" fill="none" stroke="${n.extra === 'big' ? '#ff6a4d' : '#fff'}" stroke-width="6" stroke-linecap="round"><path d="M6 46 Q32 ${n.extra === 'crest' ? 18 : 4} 58 46"/>${n.extra !== 'crest' ? '<path d="M32 22V8M24 15l8-8 8 8" stroke-width="5"/>' : ''}</svg>`;
  const t = n.grade === 0 ? 172 : [0, 0, 104, 82, 60, 40, 24][n.grade], a = t * Math.PI / 180, r = n.grade === 0 ? 11 : 30 - t * 0.1, m = n.dir > 0 ? 'scale(-1,1) translate(-64,0)' : ''; const x0 = n.grade === 0 ? 20 : 24, y1 = 36, ex = x0 + r - r * Math.cos(a), ey = y1 - r * Math.sin(a), dx = Math.sin(a), dy = -Math.cos(a), len = n.grade === 0 ? 14 : 12, tx = ex + dx * len, ty = ey + dy * len, c = n.grade <= 2 ? '#ff6a4d' : n.grade <= 4 ? '#ffab0f' : '#8fe07a';
  return `<svg viewBox="0 0 64 64" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><g transform="${m}"><path d="M${x0} 60V${y1}A${r} ${r} 0 0 1 ${ex.toFixed(1)} ${ey.toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}"/><path d="M${(tx - dx * 9 - dy * 9).toFixed(1)} ${(ty - dy * 9 + dx * 9).toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}L${(tx - dx * 9 + dy * 9).toFixed(1)} ${(ty - dy * 9 - dx * 9).toFixed(1)}"/></g></svg>`;
};
const label = (n: Note): string => n.extra ? (n.extra === 'big' ? 'Big jump' : n.extra === 'jump' ? 'Jump' : 'Crest') : `${n.dir > 0 ? 'Left' : 'Right'} ${n.grade === 0 ? 'hairpin' : n.grade}${n.angle > 75 && n.grade > 2 ? ' long' : ''}`;
export const clock = (t: number): string => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;

export class Hud {
  private q = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!; private noteKey = ''; private secKey = '';
  constructor() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    document.body.insertAdjacentHTML('beforeend', `<div class="fade"></div><div class="hud" hidden><div class="time">0:00.00<small></small><small class="pen"></small></div><div class="gap"></div><div class="secs"></div><div class="notes"></div><div class="dialbox">${dialArt()}</div><div class="prog"><i></i>${[1, 2, 3].map(k => `<b style="left:${k * 25}%"></b>`).join('')}</div><div class="msg"></div><div class="cross"></div><div class="warn"></div><div class="fps"></div><div class="assist"></div></div>`); this.dial = new Dial(this.q('.dialbox'));
  }
  private dial!: Dial;
  show(on: boolean): void { this.q('.hud').hidden = !on; }
  /** The list under the clock: driven sectors with gain or loss, then what there is to beat. */
  sectors(done: { time: number; gain: number | null }[], rival: number[] | null, count: number): void {
    const key = `${done.length}|${done[0]?.time ?? 0}|${rival?.[0] ?? 0}`; if (key === this.secKey) return; this.secKey = key;
    this.q('.secs').innerHTML = Array.from({ length: count }, (_, i) => { const d = done[i], g = d?.gain ?? null; return `<div class="${d ? 'done' : i === done.length ? 'now' : ''}"><span>S${i + 1}</span><span>${d ? clock(d.time) : rival ? clock(rival[i]) : ''}</span><span class="${g === null ? '' : g < 0 ? 'gain' : 'loss'}">${g === null ? '' : signed(g)}</span></div>`; }).join('');
  }
  private crossId = 0;
  /** A sector has just been completed. */
  crossing(c: Crossing): void {
    const e = this.q('.cross'), k = ++this.crossId, cls = (v: number | null) => v === null ? '' : v < 0 ? 'gain' : 'loss'; e.innerHTML = `Sector ${c.index + 1}<b class="${cls(c.gain)}">${c.gain === null ? clock(c.time) : signed(c.gain)}</b>${c.lead !== null && c.index > 0 ? `<span class="${cls(c.lead)}">${signed(c.lead)} overall</span>` : c.gain !== null ? clock(c.time) : ''}`; setTimeout(() => { if (k === this.crossId) e.textContent = ''; }, 3200);
  }
  message(t: string, sub = ''): void { this.until++; const m = this.q('.msg'); m.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; m.append(s); } }
  private until = 0;
  /** A message that goes away by itself, unless another one has replaced it. */
  flash(t: string, sub: string, sec: number): void { this.message(t, sub); const k = ++this.until; setTimeout(() => { if (k === this.until) this.message(''); }, sec * 1000); }
  private dark = -1; fade(v: number): void { if (v !== this.dark) { this.dark = v; this.q('.fade').style.opacity = v.toFixed(3); } }
  warn(t: string): void { const w = this.q('.warn'); if (t) w.textContent = t; w.classList.toggle('on', !!t); }
  private lead = ''; /** Seconds behind (+) or ahead of (−) the ghost, null without one. */
  gap(v: number | null): void { const t = v === null ? '' : signed(Math.round(v * 20) / 20).slice(0, -1); if (t === this.lead) return; this.lead = t; const e = this.q('.gap'); e.textContent = t; e.className = `gap ${v === null ? '' : v < 0 ? 'gain' : 'loss'}`; }
  fps(t: string): void { this.q('.fps').textContent = t; }
  update(o: { time: number; kmh: number; gear: number; rpm: number; boost: number; throttle: number; brake: number; progress: number; s: number; notes: Note[]; assist: string; best: number; penalty: number }): void {
    const t = this.q('.time'); t.firstChild!.textContent = clock(o.time); t.querySelector('small')!.textContent = o.best ? `Best ${clock(o.best)}` : ''; t.querySelector('.pen')!.textContent = o.penalty ? `Includes ${o.penalty} s penalty` : ''; this.dial.update(o.rpm, o.gear, o.kmh, o.boost, o.throttle, o.brake, performance.now() / 1000); this.q<HTMLElement>('.prog i').style.width = `${o.progress * 100}%`; this.q('.assist').textContent = o.assist;
    const next = o.notes.filter(n => n.s > o.s - 6).slice(0, 3), key = next.map(n => n.s).join(); const box = this.q('.notes'); if (key !== this.noteKey) { this.noteKey = key; box.innerHTML = next.map((n, i) => `<div class="note${i === 0 ? ' now' : ''}">${arrow(n)}<b>${label(n)}</b><span></span></div>`).join(''); }
    [...box.children].forEach((e, i) => { const d = next[i].s - o.s; e.lastElementChild!.textContent = d > 15 ? `${Math.round(d / 10) * 10} m` : ''; });
  }
}
