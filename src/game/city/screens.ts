import type { Kind } from '../../city/events.ts';
import { badge, type Badge, SAY, TINT } from '../../city/signs.ts';
import './city.css';

/** A sign as a picture for the page. */
const drawn = new Map<string, string>();
export function sign(k: Badge, ink = '#fff'): string { const key = k + ink; let u = drawn.get(key); if (!u) { const c = document.createElement('canvas'); c.width = c.height = 96; badge(c.getContext('2d')!, k, 48, 48, 92, ink); drawn.set(key, u = c.toDataURL()); } return `<img class="sg" src="${u}" alt="">`; }
export const rhomb = (k: Badge, done = false): string => `<i class="rhomb${done ? ' done' : ''}" style="--t:${TINT[k]}">${sign(k)}</i>`;
export const starry = (n: number): string => `<span class="stars" aria-label="${n} of 3 stars">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
export interface Line { do: string; name: string; small?: string }

/** What covers the picture while one is out in the city: loading, the map, a pause, the result. Moves with the same keys as the menus of the garage. */
export class Screens {
  readonly root: HTMLElement; name = ''; /** Called when something has been chosen, or only looked at. */ onDo: (what: string) => void = () => undefined; onLook: (what: string) => void = () => undefined; onBack: () => void = () => undefined; sound: (k: 'move' | 'ok' | 'back') => void = () => undefined;
  constructor() {
    document.body.insertAdjacentHTML('beforeend', '<main class="ui town" hidden></main>'); this.root = document.querySelector<HTMLElement>('.ui.town')!;
    this.root.addEventListener('pointermove', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]'); if (b && !b.classList.contains('sel')) this.focus(b); });
    this.root.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]'); if (!b) return; this.focus(b, false); this.press(); });
  }
  get open(): boolean { return this.name !== ''; }
  q<T extends HTMLElement>(s: string): T | null { return this.root.querySelector<T>(s); }
  private get items(): HTMLElement[] { return [...this.root.querySelectorAll<HTMLElement>('[data-do]')]; }
  get at(): string { return this.q('.sel')?.dataset.do ?? ''; }
  show(name: string, html: string, at = ''): void { this.name = name; this.root.hidden = false; this.root.dataset.on = name; this.root.innerHTML = html; const l = this.items, e = l.find(b => b.dataset.do === at) ?? l[0]; if (e) this.focus(e, false); }
  hide(): void { this.name = ''; this.root.hidden = true; this.root.innerHTML = ''; }
  private focus(e: HTMLElement, sound = true): void { const s = this.q('.sel'); if (s === e) return; s?.classList.remove('sel'); e.classList.add('sel'); e.scrollIntoView({ block: 'nearest' }); if (sound) this.sound('move'); this.onLook(e.dataset.do!); }
  private press(): void { const d = this.at; if (d) { this.sound('ok'); this.onDo(d); } }
  nav(a: string): void {
    if (!this.open || this.name === 'load') return; if (a === 'menu-ok') { this.press(); return; } if (a === 'menu-back') { this.sound('back'); this.onBack(); return; }
    const l = this.items, i = l.indexOf(this.q('.sel')!), d = a === 'menu-up' || a === 'menu-left' || a === 'menu-prev' ? -1 : a === 'menu-down' || a === 'menu-right' || a === 'menu-next' ? 1 : 0; if (d && l.length) this.focus(l[(i + d + l.length) % l.length]);
  }
  /** `share` 0 to 1. */
  loading(title: string, text: string, share: number): void { if (this.name !== 'load') this.show('load', '<div class="shade black"></div><div class="loadcity"><p></p><h1></h1><div class="bar2"><i></i></div></div>'); this.q('h1')!.textContent = title; this.q('p')!.textContent = text; this.q<HTMLElement>('.bar2 i')!.style.width = `${Math.round(share * 100)}%`; }
}
export const list = (l: Line[]): string => `<nav class="list short">${l.map((b, i) => `<button data-do="${b.do}" style="--i:${i}">${b.name}${b.small ? `<small>${b.small}</small>` : ''}</button>`).join('')}</nav>`;
export const keys = (l: [string, string][]): string => `<div class="hints">${l.map(([k, n]) => `<span><em>${k}</em>${n}</span>`).join('')}</div>`;

/** The figures over the picture while driving through the city: a round map, the sign one stands at, and all there is to know about an event. */
export class CityHud {
  readonly root: HTMLElement; readonly round: HTMLCanvasElement; private said = new Map<string, string>(); private parts = new Map<string, HTMLElement>(); private toastId = 0;
  constructor() {
    document.querySelector('.hud')!.insertAdjacentHTML('beforeend', `<div class="cityhud" hidden><canvas class="round" width="380" height="380"></canvas><div class="where"><b></b><span></span></div><div class="job"><div class="kind"></div><div class="main"></div><div class="sub"></div><div class="run"><i></i></div></div><div class="clockdown"></div><ol class="ranks"></ol><div class="slide"><b></b><span></span><em></em></div><div class="offer"></div><div class="toast"></div><div class="tally"></div></div>`); this.root = document.querySelector<HTMLElement>('.cityhud')!; this.round = this.root.querySelector('canvas')!;
  }
  show(on: boolean): void { this.root.hidden = !on; document.querySelector('.hud')!.classList.toggle('incity', on); }
  private part(s: string): HTMLElement { let e = this.parts.get(s); if (!e) this.parts.set(s, e = this.root.querySelector<HTMLElement>(s)!); return e; }
  /** Writes only what has changed. */
  put(where: string, html: string): void { if (this.said.get(where) === html) return; this.said.set(where, html); this.part(where).innerHTML = html; }
  set(where: string, cls: string, on: boolean): void { this.part(where).classList.toggle(cls, on); }
  tint(k: Kind | null): void { this.root.style.setProperty('--t', k ? TINT[k] : 'var(--neon)'); }
  run(share: number): void { this.part('.run i').style.transform = `scaleX(${share.toFixed(4)})`; }
  toast(html: string, seconds = 3): void { const e = this.part('.toast'), k = ++this.toastId; e.innerHTML = html; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); setTimeout(() => { if (k === this.toastId) e.classList.remove('on'); }, seconds * 1000); }
  clear(): void { for (const s of ['.kind', '.main', '.sub', '.clockdown', '.ranks', '.slide b', '.slide span', '.slide em', '.offer']) this.put(s, ''); this.set('.job', 'on', false); this.set('.offer', 'on', false); this.run(0); this.toastId++; this.part('.toast').classList.remove('on'); }
}
export { SAY, TINT };
