import type { Note } from './layout.ts';

const CSS = `
:root{color-scheme:dark}*{box-sizing:border-box}html,body{margin:0;height:100%;background:#0b0d0c;overflow:hidden;font-family:"Barlow Condensed","Roboto Condensed","Arial Narrow",system-ui,sans-serif;color:#f3f5f2}
canvas#view{position:fixed;inset:0;width:100vw;height:100vh;display:block}
.hud{position:fixed;inset:0;pointer-events:none;text-shadow:0 1px 3px rgba(0,0,0,.55);font-variant-numeric:tabular-nums}
.time{position:absolute;left:34px;top:26px;font-size:46px;font-weight:600;letter-spacing:.5px;line-height:1}.time small{display:block;font-size:17px;font-weight:500;opacity:.85;margin-top:7px}
.prog{position:absolute;left:34px;right:34px;bottom:22px;height:3px;background:rgba(255,255,255,.22)}.prog i{display:block;height:100%;width:0;background:#f2e21f}
.drive{position:absolute;right:38px;bottom:42px;display:flex;align-items:flex-end;gap:20px}.gear{font-size:104px;font-weight:700;line-height:.78;min-width:58px;text-align:right}.speed{font-size:54px;font-weight:600;line-height:.9;text-align:right}.speed small{display:block;font-size:17px;font-weight:500;opacity:.8;margin-top:5px}
.rpm{position:absolute;right:38px;bottom:154px;width:228px;height:7px;background:rgba(0,0,0,.35)}.rpm i{display:block;height:100%;width:0;background:#f3f5f2}.rpm.hot i{background:#ff4a2e}
.notes{position:absolute;top:24px;left:50%;transform:translateX(-50%);display:flex;gap:26px;align-items:flex-start}.note{text-align:center;opacity:.55;transform:scale(.72);transform-origin:top center;transition:transform .18s,opacity .18s}.note.now{opacity:1;transform:none}.note svg{width:74px;height:74px;display:block;margin:0 auto;filter:drop-shadow(0 1px 3px rgba(0,0,0,.6))}.note b{font-size:25px;font-weight:600;display:block;line-height:1.05}.note span{font-size:18px;opacity:.85}
.msg{position:absolute;top:36%;left:0;right:0;text-align:center;font-size:84px;font-weight:700}.msg small{display:block;font-size:26px;font-weight:500;margin-top:6px;opacity:.95}
.warn{position:absolute;left:0;right:0;top:25%;text-align:center;font-size:44px;font-weight:700;color:#ffd23c;opacity:0}.warn.on{opacity:1}.pen{color:#ff8a6b}.fade{position:fixed;inset:0;background:#000;opacity:0;pointer-events:none}
.fps{position:absolute;right:34px;top:26px;font:500 14px ui-monospace,monospace;text-align:right;white-space:pre;opacity:.85}.assist{position:absolute;left:34px;bottom:42px;font-size:18px;opacity:.82;line-height:1.45}
.panel{position:fixed;inset:0;display:grid;place-items:safe center;overflow:auto;padding:20px;background:linear-gradient(180deg,rgba(9,12,11,.55),rgba(9,12,11,.88));transition:opacity .5s}.panel[hidden]{display:none}.panel>div{width:min(620px,92vw)}.panel h1{font-size:64px;font-weight:700;margin:0;line-height:1}.panel p{font-size:20px;line-height:1.45;opacity:.9;margin:12px 0 22px;max-width:52ch}
.bar{height:4px;background:rgba(255,255,255,.18)}.bar i{display:block;height:100%;width:0;background:#f2e21f;transition:width .25s}.panel button{font-family:inherit;font-size:26px;font-weight:600;line-height:1;color:#10120f;background:#f2e21f;border:0;padding:15px 30px;cursor:pointer;border-radius:3px}.panel button:focus-visible{outline:3px solid #fff;outline-offset:3px}.panel button[hidden]{display:none}
.keys{display:grid;grid-template-columns:repeat(2,auto 1fr);gap:7px 16px;font-size:18px;margin:24px 0 0}.keys b{font-weight:600}.keys span{opacity:.82}.set{display:flex;flex-wrap:wrap;gap:12px 26px;font-size:18px;margin:22px 0 0}.set label{display:flex;gap:9px;align-items:center;pointer-events:auto}.set select,.set input{font:inherit;color:inherit;accent-color:#f2e21f}.set select{background:#1b211e;border:1px solid #46504b;border-radius:3px;padding:4px 8px}`;

const arrow = (n: Note): string => {
  if (!n.dir) return `<svg viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"><path d="M6 46 Q32 ${n.extra === 'jump' ? 4 : 18} 58 46"/>${n.extra === 'jump' ? '<path d="M32 22V8M24 15l8-8 8 8" stroke-width="5"/>' : ''}</svg>`;
  const t = n.grade === 0 ? 172 : [0, 0, 104, 82, 60, 40, 24][n.grade], a = t * Math.PI / 180, r = n.grade === 0 ? 11 : 30 - t * 0.1, m = n.dir > 0 ? 'scale(-1,1) translate(-64,0)' : ''; const x0 = n.grade === 0 ? 20 : 24, y1 = 36, ex = x0 + r - r * Math.cos(a), ey = y1 - r * Math.sin(a), dx = Math.sin(a), dy = -Math.cos(a), len = n.grade === 0 ? 14 : 12, tx = ex + dx * len, ty = ey + dy * len, c = n.grade <= 2 ? '#ff6a4d' : n.grade <= 4 ? '#ffd23c' : '#8fe07a';
  return `<svg viewBox="0 0 64 64" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><g transform="${m}"><path d="M${x0} 60V${y1}A${r} ${r} 0 0 1 ${ex.toFixed(1)} ${ey.toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}"/><path d="M${(tx - dx * 9 - dy * 9).toFixed(1)} ${(ty - dy * 9 + dx * 9).toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}L${(tx - dx * 9 + dy * 9).toFixed(1)} ${(ty - dy * 9 - dx * 9).toFixed(1)}"/></g></svg>`;
};
const label = (n: Note): string => n.extra ? (n.extra === 'jump' ? 'Jump' : 'Crest') : `${n.dir > 0 ? 'Left' : 'Right'} ${n.grade === 0 ? 'hairpin' : n.grade}${n.angle > 75 && n.grade > 2 ? ' long' : ''}`;
export const clock = (t: number): string => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;

export class Hud {
  private q = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!; private noteKey = ''; readonly settings: Record<string, string> = JSON.parse(localStorage.getItem('gravel-settings') ?? '{}');
  constructor(onStart: () => void, private onSetting: (k: string, v: string) => void) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); const sel = (k: string, name: string, o: [string, string][], d: string) => `<label>${name}<select data-k="${k}">${o.map(([v, t]) => `<option value="${v}"${(this.settings[k] ?? d) === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
    document.body.insertAdjacentHTML('beforeend', `<div class="fade"></div><div class="hud" hidden><div class="time">0:00.00<small></small><small class="pen"></small></div><div class="notes"></div><div class="rpm"><i></i></div><div class="drive"><div class="speed">0<small>km/h</small></div><div class="gear">1</div></div><div class="prog"><i></i></div><div class="msg"></div><div class="warn"></div><div class="fps"></div><div class="assist"></div></div>
    <div class="panel"><div><h1>Skogslandet</h1><p class="status">Building the forest</p><div class="bar"><i></i></div><button hidden>Drive</button>
    <div class="set">${sel('quality', 'Quality', [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], 'high')}${sel('feel', 'Speed effects', [['strong', 'Strong'], ['normal', 'Normal'], ['off', 'Off']], 'strong')}${sel('assistKeys', 'Steering help, keyboard', [['1', 'Full'], ['0.6', 'Some'], ['0', 'Off']], '1')}${sel('assistPad2', 'Steering help, gamepad', [['1', 'Full'], ['0.6', 'Some'], ['0', 'Off']], '1')}${sel('gearbox', 'Gearbox', [['auto', 'Automatic'], ['manual', 'Manual']], 'auto')}<label>Volume<input type="range" min="0" max="1" step="0.05" data-k="volume" value="${this.settings.volume ?? '0.8'}"></label></div>
    <div class="keys"><b>Arrows / WASD</b><span>Steer, throttle, brake</span><b>Space</b><span>Handbrake</span><b>C</b><span>Camera</span><b>E / Q</b><span>Gear up / down, also left Shift / Ctrl</span><b>R</b><span>Back to the road</span><b>L</b><span>Lamps</span><b>P</b><span>Pause</span><b>F</b><span>Frame rate</span></div></div></div>`);
    this.q('.panel button').addEventListener('click', onStart); document.querySelectorAll<HTMLInputElement>('[data-k]').forEach(e => { e.addEventListener('input', () => { this.settings[e.dataset.k!] = e.value; localStorage.setItem('gravel-settings', JSON.stringify(this.settings)); this.onSetting(e.dataset.k!, e.value); }); });
  }
  progress(v: number, text: string): void { this.q('.bar i').style.width = `${v * 100}%`; this.q('.status').textContent = text; }
  ready(text: string, button = 'Drive'): void { this.q('.bar').style.visibility = 'hidden'; this.q('.status').textContent = text; const b = this.q<HTMLButtonElement>('.panel button'); b.hidden = false; b.textContent = button; b.focus(); }
  panel(on: boolean): void { this.q('.panel').hidden = !on; this.q('.hud').hidden = false; }
  message(t: string, sub = ''): void { this.until++; const m = this.q('.msg'); m.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; m.append(s); } }
  private until = 0;
  /** A message that goes away by itself, unless another one has replaced it. */
  flash(t: string, sub: string, sec: number): void { this.message(t, sub); const k = ++this.until; setTimeout(() => { if (k === this.until) this.message(''); }, sec * 1000); }
  private dark = -1; fade(v: number): void { if (v !== this.dark) { this.dark = v; this.q('.fade').style.opacity = v.toFixed(3); } }
  warn(t: string): void { const w = this.q('.warn'); if (t) w.textContent = t; w.classList.toggle('on', !!t); }
  fps(t: string): void { this.q('.fps').textContent = t; }
  update(o: { time: number; kmh: number; gear: number; rpm: number; progress: number; s: number; notes: Note[]; assist: string; split: string; penalty: number }): void {
    const t = this.q('.time'); t.firstChild!.textContent = clock(o.time); t.querySelector('small')!.textContent = o.split; t.querySelector('.pen')!.textContent = o.penalty ? `Includes ${o.penalty} s penalty` : ''; this.q('.speed').firstChild!.textContent = String(Math.round(o.kmh)); this.q('.gear').textContent = o.gear > 0 ? String(o.gear) : o.gear < 0 ? 'R' : 'N'; const r = this.q('.rpm'); r.classList.toggle('hot', o.rpm > 6700); (r.firstChild as HTMLElement).style.width = `${Math.min(100, o.rpm / 75)}%`; this.q<HTMLElement>('.prog i').style.width = `${o.progress * 100}%`; this.q('.assist').textContent = o.assist;
    const next = o.notes.filter(n => n.s > o.s - 6).slice(0, 3), key = next.map(n => n.s).join(); const box = this.q('.notes'); if (key !== this.noteKey) { this.noteKey = key; box.innerHTML = next.map((n, i) => `<div class="note${i === 0 ? ' now' : ''}">${arrow(n)}<b>${label(n)}</b><span></span></div>`).join(''); }
    [...box.children].forEach((e, i) => { const d = next[i].s - o.s; e.lastElementChild!.textContent = d > 15 ? `${Math.round(d / 10) * 10} m` : ''; });
  }
}
