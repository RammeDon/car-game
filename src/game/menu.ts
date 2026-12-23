import { PRESET_SETTINGS } from './aids.ts';
import type { PadKind } from './input.ts';
import { keyArt, padArt } from './padart.ts';
import { STAGES, stageOf } from './stages.ts';

type Option = [value: string, name: string];
const HELP_TEXT: Record<string, string> = {
  full: 'Tidy and safe. The car catches every slide by itself.', slides: 'Half steering is clean cornering, full steering throws the car into a slide and holds it there. Let go to straighten up. Works with a flick, the throttle or the handbrake.',
  off: 'Nothing steers or brakes for you. Full stick is just past the best grip, and in a slide there is always enough opposite lock. The wheels can lock on loose stones.', custom: 'Your own mix of the settings below.',
};
const DEVICES: [string, string][] = [['keys', 'Keyboard'], ['xbox', 'Xbox'], ['playstation', 'PlayStation'], ['nintendo', 'Nintendo'], ['other', 'Other']];
const CSS = `
.panel{position:fixed;inset:0;display:grid;place-items:safe center;overflow:auto;padding:28px 34px;background:linear-gradient(180deg,rgba(9,12,11,.66),rgba(9,12,11,.90))}.panel[hidden]{display:none}
.sheet{width:min(1240px,100%);display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.18fr);gap:26px 64px;align-items:start}@media(max-width:960px){.sheet{grid-template-columns:minmax(0,1fr)}}
.panel h1{font-size:60px;font-weight:700;margin:0;line-height:1}.panel h2{font-size:21px;font-weight:600;margin:24px 0 10px}.panel p{font-size:19px;line-height:1.42;opacity:.9;margin:10px 0 18px;max-width:54ch}.panel .hint{font-size:16.5px;opacity:.78;margin:8px 0 12px;min-height:2.8em}
.bar{height:4px;background:rgba(255,255,255,.18)}.bar i{display:block;height:100%;width:0;background:#f2e21f;transition:width .25s}.bar[hidden]{display:none}
.go{display:flex;gap:12px;flex-wrap:wrap}.panel button{font-family:inherit;font-size:25px;font-weight:600;line-height:1;color:#10120f;background:#f2e21f;border:2px solid #f2e21f;padding:14px 28px;cursor:pointer;border-radius:3px}.panel button.second{background:transparent;color:#f3f5f2;border-color:#7f8b85}.panel button[hidden]{display:none}
.panel :is(button,select,input):focus-visible,.panel .sel{outline:3px solid #fff;outline-offset:3px}
.set{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px 26px;font-size:17px;margin:0}@media(max-width:560px){.set{grid-template-columns:minmax(0,1fr)}}.set label{display:flex;gap:10px;align-items:center;justify-content:space-between}.set select{font:inherit;color:inherit;background:#1b211e;border:1px solid #56615b;border-radius:3px;padding:5px 8px;min-width:118px}.set input{accent-color:#f2e21f;width:118px}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px}.panel .tabs button{font-size:16px;padding:8px 13px;background:#1b211e;color:#f3f5f2;border:1px solid #56615b}.panel .tabs button[aria-pressed=true]{background:#f3f5f2;color:#10120f;border-color:#f3f5f2}.panel .pick .tabs{margin:0}.panel .pick .tabs button{text-align:left;font-size:19px;padding:10px 16px}.tabs small{display:block;font-size:14px;font-weight:500;opacity:.75;margin-top:5px}.art svg{width:100%;height:auto;display:block;font-family:inherit}
.keys{display:grid;grid-template-columns:auto 1fr;gap:7px 20px;font-size:17px;margin:0;align-items:center}.keys dt{display:flex;gap:4px;align-items:center;justify-content:flex-end}.keys dd{margin:0;opacity:.9}.keys i{font-style:normal;opacity:.6;margin:0 5px}kbd{font:600 14px/1 ui-monospace,Consolas,monospace;background:#262e2a;border:1px solid #79857f;border-bottom-width:3px;border-radius:4px;padding:5px 8px;min-width:14px;text-align:center}
.times{border-collapse:collapse;font-size:20px;font-variant-numeric:tabular-nums;margin:0 0 20px}.times[hidden]{display:none}.times th{font-weight:500;opacity:.72;font-size:16px}.times :is(th,td){text-align:right;padding:5px 0 5px 30px}.times :is(th,td):first-child{text-align:left;padding-left:0}.times .sum td{border-top:1px solid #7f8b85;font-weight:700}.gain{color:#7fe08a}.loss{color:#ff8a6b}`;

/** Start, pause and finish screen: settings, controls for every device, times. Works with mouse, keyboard and controller. */
export class Menu {
  readonly settings: Record<string, string> = {}; private root: HTMLElement; private device = 'keys'; private chosen = false;
  constructor(on: { drive(): void; restart(): void; setting(k: string, v: string): void }) {
    try { Object.assign(this.settings, JSON.parse(localStorage.getItem('gravel-settings') ?? '{}')); } catch { /* unreadable settings: use the standard ones */ }
    // From the version with one steering help per device
    if (!this.settings.help) { const old = this.settings.assistKeys ?? this.settings.assistPad2, pad = this.settings.assistPad2 ?? old; this.settings.help = old === '0' || pad === '0' ? 'off' : 'full'; } delete this.settings.assistKeys; delete this.settings.assistPad2; if (this.settings.help !== 'custom') Object.assign(this.settings, PRESET_SETTINGS[this.settings.help] ?? PRESET_SETTINGS.full);
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); const sel = (k: string, name: string, o: Option[], d: string) => `<label>${name}<select data-k="${k}">${o.map(([v, t]) => `<option value="${v}"${(this.settings[k] ?? d) === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
    document.body.insertAdjacentHTML('beforeend', `<div class="panel"><div class="sheet"><section><h1>${stageOf(new URLSearchParams(location.search).get('stage') ?? this.settings.stage).name}</h1><p class="status">Building the forest</p><div class="bar"><i></i></div><table class="times" hidden></table><div class="go"><button class="drive-on" hidden>Drive</button><button class="again second" hidden>Start over</button></div>
      <div class="pick"><h2>Stage</h2><div class="tabs">${STAGES.map(s => `<button data-stage="${s.id}" aria-pressed="${s.id === stageOf(new URLSearchParams(location.search).get('stage') ?? this.settings.stage).id}">${s.name}<small>${s.short}</small></button>`).join('')}</div></div><h2>Driving help</h2><div class="set">${sel('help', 'Preset', [['full', 'Full'], ['slides', 'Slides'], ['off', 'Off'], ['custom', 'Custom']], 'full')}${sel('gearbox', 'Gearbox', [['auto', 'Automatic'], ['manual', 'Manual']], 'auto')}</div><p class="hint"></p>
      <div class="set">${sel('aidCounter', 'Countersteering', [['1', 'Full'], ['0.85', 'Strong'], ['0.5', 'Some'], ['0.25', 'Little'], ['0', 'Off']], '1')}${sel('aidAngle', 'Slide angle', [['small', 'Small'], ['large', 'Large'], ['free', 'Very large']], 'small')}${sel('aidLimit', 'Steering limit', [['1', 'Full'], ['0.75', 'Some'], ['0.4', 'Little'], ['0', 'Off']], '1')}${sel('aidBrake', 'Anti-lock brakes', [['1', 'On'], ['0.5', 'Some'], ['0', 'Off']], '1')}${sel('aidTraction', 'Traction control', [['0', 'Off'], ['0.5', 'Some'], ['1', 'Full']], '0')}</div>
      <h2>Picture and sound</h2><div class="set">${sel('quality', 'Quality', [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], 'high')}${sel('feel', 'Speed effects', [['strong', 'Strong'], ['normal', 'Normal'], ['off', 'Off']], 'strong')}<label>Volume<input type="range" min="0" max="1" step="0.05" data-k="volume" value="${this.settings.volume ?? '0.8'}"></label></div></section>
      <section><h2 style="margin-top:8px">Controls</h2><div class="tabs">${DEVICES.map(([k, n]) => `<button data-device="${k}">${n}</button>`).join('')}</div><div class="art"></div></section></div></div>`);
    this.root = document.querySelector<HTMLElement>('.panel')!; this.q('.drive-on').addEventListener('click', on.drive); this.q('.again').addEventListener('click', on.restart);
    this.root.querySelectorAll<HTMLElement>('[data-device]').forEach(b => b.addEventListener('click', () => { this.chosen = true; this.show(b.dataset.device!); })); this.show('keys'); this.describe();
    this.root.querySelectorAll<HTMLElement>('[data-stage]').forEach(b => b.addEventListener('click', () => { if (b.getAttribute('aria-pressed') === 'true') return; this.settings.stage = b.dataset.stage!; this.store(); on.setting('stage', b.dataset.stage!); }));
    this.root.querySelectorAll<HTMLInputElement>('[data-k]').forEach(e => e.addEventListener('input', () => {
      const k = e.dataset.k!, s = this.settings; s[k] = e.value; const send = [k]; if (k === 'help' && e.value !== 'custom') for (const [a, v] of Object.entries(PRESET_SETTINGS[e.value])) { s[a] = v; this.root.querySelector<HTMLSelectElement>(`[data-k=${a}]`)!.value = v; send.push(a); }
      if (k.startsWith('aid')) { s.help = Object.keys(PRESET_SETTINGS).find(p => Object.entries(PRESET_SETTINGS[p]).every(([a, v]) => (s[a] ?? PRESET_SETTINGS.full[a]) === v)) ?? 'custom'; this.root.querySelector<HTMLSelectElement>('[data-k=help]')!.value = s.help; send.push('help'); }
      this.describe(); this.store(); for (const q of send) on.setting(q, s[q]);
    }));
  }
  private q<T extends HTMLElement>(s: string): T { return this.root.querySelector<T>(s)!; }
  private store(): void { try { localStorage.setItem('gravel-settings', JSON.stringify(this.settings)); } catch { /* settings last until the page is closed */ } }
  private describe(): void { this.q('.hint').textContent = HELP_TEXT[this.settings.help] ?? ''; }
  /** Change a setting from outside, as if picked here. */
  pick(k: string, v: string): void { const e = this.q<HTMLSelectElement>(`[data-k=${k}]`); e.value = v; e.dispatchEvent(new Event('input')); }
  private show(device: string): void { this.device = device; this.root.querySelectorAll<HTMLElement>('[data-device]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.device === device))); this.q('.art').innerHTML = device === 'keys' ? keyArt() : padArt(device as PadKind); }
  /** A controller has been found: show its own layout, unless the player is looking at another. */
  found(k: PadKind): void { if (!this.chosen) this.show(k); }

  get open(): boolean { return !this.root.hidden; }
  progress(v: number, text: string): void { this.q('.bar i').style.width = `${v * 100}%`; this.q('.status').textContent = text; }
  /** `again`: offer to start over. `rows`: sector table at the finish or during a run. */
  display(text: string, button: string, again: boolean, rows: { name: string; time: string; best: string; diff: number | null }[] = []): void {
    this.root.hidden = false; this.q('.bar').hidden = true; this.q('.status').textContent = text; const b = this.q('.drive-on'), a = this.q('.again'); b.hidden = false; b.textContent = button; a.hidden = !again; this.q('.pick').hidden = again; /* changing the stage in the middle of a run would throw it away */ const t = this.q('.times'); t.hidden = rows.length === 0;
    t.innerHTML = rows.length ? `<tr><th></th><th>This run</th><th>Best run</th><th></th></tr>${rows.map(r => `<tr${r.name === 'Stage' ? ' class="sum"' : ''}><td>${r.name}</td><td>${r.time}</td><td>${r.best}</td><td class="${r.diff === null ? '' : r.diff < 0 ? 'gain' : 'loss'}">${r.diff === null ? '' : `${r.diff < 0 ? '−' : '+'}${Math.abs(r.diff).toFixed(2)}`}</td></tr>`).join('')}` : ''; this.focus(b); this.root.scrollTop = 0;
  }
  close(): void { this.root.hidden = true; this.root.querySelector('.sel')?.classList.remove('sel'); (document.activeElement as HTMLElement | null)?.blur?.(); }

  // ---- By controller ----
  private items(): HTMLElement[] { return [...this.root.querySelectorAll<HTMLElement>('button,select,input')].filter(e => !e.hidden && !e.closest('[hidden]')); }
  private focus(e: HTMLElement, mark = false): void { this.root.querySelector('.sel')?.classList.remove('sel'); e.focus(); if (mark) { e.classList.add('sel'); e.scrollIntoView({ block: 'nearest' }); } }
  /** menu-up, menu-down, menu-left, menu-right, menu-ok. */
  nav(a: string): void {
    const l = this.items(), now = l.indexOf(document.activeElement as HTMLElement), e = l[now]; if (!e) { this.focus(l[0], true); return; }
    if (a === 'menu-up' || a === 'menu-down') { this.focus(l[(now + (a === 'menu-up' ? l.length - 1 : 1)) % l.length], true); return; }
    const d = a === 'menu-left' ? -1 : 1; if (e instanceof HTMLSelectElement) { e.selectedIndex = (e.selectedIndex + d + e.options.length) % e.options.length; e.dispatchEvent(new Event('input')); } else if (e instanceof HTMLInputElement) { if (a !== 'menu-ok') { e.value = String(Number(e.value) + d * 0.05); e.dispatchEvent(new Event('input')); } } else if (a === 'menu-ok') e.click(); else this.focus(l[(now + d + l.length) % l.length], true);
  }
}
