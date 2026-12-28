import type { RawInput } from './control.ts';
import { type Buzz, motor } from './rumble.ts';

export type PadKind = 'xbox' | 'playstation' | 'nintendo' | 'other';
/** What the buttons on this controller look like. The browser tells the maker in the name. */
export function padKind(id: string): PadKind {
  if (/054c|dualsense|dualshock|playstation|ps[345]\b|^wireless controller/i.test(id)) return 'playstation';
  if (/057e|nintendo|pro controller|joy-?con|switch/i.test(id)) return 'nintendo';
  return /045e|xbox|xinput|x-box/i.test(id) ? 'xbox' : 'other';
}
/** Any controller in the same order: buttons 0-15 by position (bottom, right, left, top of the four, shoulders, triggers, small buttons, sticks, cross), both sticks. */
export interface PadState { b: number[]; lx: number; ly: number; rx: number; ry: number }
interface PadLike { id: string; mapping: string; axes: readonly number[]; buttons: readonly { pressed: boolean; value: number }[] }
/**
 * How far a trigger is pulled, 0-1. Browsers call it "pressed" after a slight pull already, so that only counts where a trigger is a
 * plain switch and gives no way of its own. A little play at both ends, so that nothing drags at rest and full is always reached.
 */
export const travel = (v: number, pressed: boolean): number => pressed && v <= 0 ? 1 : Math.max(0, Math.min(1, (v - 0.03) / 0.93));
export function readPad(p: PadLike): PadState {
  const v = (i: number) => { const b = p.buttons[i]; return !b ? 0 : i === 6 || i === 7 ? travel(b.value, b.pressed) : Math.max(b.value, b.pressed ? 1 : 0); }, a = (i: number) => p.axes[i] ?? 0;
  if (p.mapping === 'standard' || padKind(p.id) !== 'playstation') return { b: Array.from({ length: 16 }, (_, i) => v(i)), lx: a(0), ly: a(1), rx: a(2), ry: a(3) };
  // PlayStation controllers that the browser passes on as they are: square, cross, circle, triangle; the cross is one axis that turns clockwise from up
  const b = [1, 2, 0, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(v), h = a(9), turn = p.axes.length > 9 && h > -1.1 && h < 1.1 ? Math.round((h + 1) * 3.5) : -1, trig = p.axes.length > 5;
  if (trig) for (const [k, x] of [[6, a(3)], [7, a(4)]]) b[k] = x !== 0 ? travel((x + 1) / 2, false) : p.buttons[k]?.pressed ? 0.5 : 0; // the way is on an axis, which also reads 0 until the first touch; the button beside it only says on or off
  b.push(+[7, 0, 1].includes(turn), +[3, 4, 5].includes(turn), +[5, 6, 7].includes(turn), +[1, 2, 3].includes(turn)); return { b, lx: a(0), ly: a(1), rx: a(2), ry: trig ? a(5) : a(3) };
}

/** Button by position -> what it does on the road, and in a menu. `up-key`: yes to what is offered in the city, the lamps anywhere else. Button 0 (handbrake), button 4 (clutch) and the triggers are read directly. */
export const PAD_ACTIONS: Record<number, string> = { 1: 'up', 2: 'down', 3: 'camera', 5: 'up', 8: 'reset', 9: 'pause', 10: 'map', 12: 'up-key', 13: 'song-toggle', 14: 'song-prev', 15: 'song-next' };
const PAD_MENU: Record<number, string> = { 0: 'menu-ok', 1: 'menu-back', 2: 'menu-x', 3: 'menu-y', 4: 'menu-prev', 5: 'menu-next', 9: 'menu-back', 12: 'menu-up', 13: 'menu-down', 14: 'menu-left', 15: 'menu-right' };
/** Nothing on Ctrl: with W, the throttle, it closes the tab, and no page can keep the browser from that. */
const KEYMAP: Record<string, string> = { KeyC: 'camera', KeyR: 'reset', KeyE: 'up', KeyQ: 'down', ShiftLeft: 'up', KeyG: 'gearbox', KeyN: 'song-next', KeyB: 'song-prev', KeyM: 'song-toggle', KeyL: 'lamps', KeyH: 'assist', KeyT: 'ghost', KeyP: 'pause', Escape: 'pause', KeyF: 'full', KeyI: 'fps', Enter: 'enter', NumpadEnter: 'enter', Tab: 'map', KeyV: 'map' };
const KEYS_MENU: Record<string, string> = { KeyL: 'lamps', ArrowUp: 'menu-up', KeyW: 'menu-up', ArrowDown: 'menu-down', KeyS: 'menu-down', ArrowLeft: 'menu-left', KeyA: 'menu-left', ArrowRight: 'menu-right', KeyD: 'menu-right', Enter: 'menu-ok', Space: 'menu-ok', Escape: 'menu-back', Backspace: 'menu-back', KeyQ: 'menu-prev', KeyE: 'menu-next', KeyT: 'menu-y', KeyX: 'menu-x', KeyP: 'menu-back', KeyF: 'full', KeyN: 'song-next', KeyB: 'song-prev', KeyM: 'song-toggle' };
const dead = (v: number, d: number) => Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d);

/** The Gamepad API may exist but throw when the page is embedded without permission. */
function controller(): Gamepad | undefined {
  try { return navigator.getGamepads?.().find((g): g is Gamepad => !!g && g.connected && g.axes.length >= 2); }
  catch { return undefined; }
}

export class Input {
  nitrous = false; orbit = 0;
  private keys = new Set<string>(); readonly raw: RawInput = { left: 0, right: 0, up: 0, down: 0, handbrake: 0, clutch: 0, analogue: false, steer: 0, throttle: 0, brake: 0 };
  private padPrev: boolean[] = []; private confirmHeld = false; private stickWait = 0; padName = ''; onPad: (k: PadKind | 'keys') => void = () => undefined;
  /** Any button or key while a menu is open. Returns true if that was all it was for. */ onAny: () => boolean = () => false;
  /** While a name is written: letters go there. Only arrows still move, Escape gives up. */ typing: ((key: string) => void) | null = null;
  /** Throttle for the car in the garage, which works although a menu is open. */ rev = 0;
  /** A menu is open: buttons move through it, the car gets nothing. */
  menu = true;
  /** Right stick, -1 to 1, and mouse movement in pixels since the last look. */
  readonly look = { x: 0, y: 0, mouseX: 0, mouseY: 0 };
  constructor(private onAction: (a: string) => void) {
    addEventListener('keydown', e => {
      // In a field the keys belong to the browser, with its password manager and its clipboard. Only the way out and to the next line is ours
      if (this.menu && e.target instanceof HTMLInputElement) { const a = e.isComposing ? undefined : ({ ArrowUp: 'menu-up', ArrowDown: 'menu-down', Enter: 'menu-ok', NumpadEnter: 'menu-ok', Escape: 'menu-back' } as Record<string, string>)[e.code]; if (!a) return; e.preventDefault(); if (e.repeat && a !== 'menu-up' && a !== 'menu-down') return; this.onPad('keys'); this.onAction(a); return; }
      if (this.menu && this.typing && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter')) { e.preventDefault(); this.onPad('keys'); this.typing(e.key); return; }
      if (this.menu) { const a = KEYS_MENU[e.code]; if (a || e.code === 'Tab') e.preventDefault(); if (!e.repeat) { this.keys.add(e.code); this.onPad('keys'); if (this.onAny()) return; } if (a && (!e.repeat || /up|down|left|right/.test(a))) this.onAction(a); return; }
      if (e.ctrlKey || e.metaKey) return; // meant for the browser
      if (KEYMAP[e.code] || ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) { this.keys.add(e.code); const a = KEYMAP[e.code]; if (a) this.onAction(a); this.raw.analogue = false; }
    });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.release());
    addEventListener('mousemove', e => { if (!this.menu || e.buttons & 1) { this.look.mouseX += e.movementX; this.look.mouseY += e.movementY; } });
  }
  /** Let go of everything, so that no key stays down behind a menu. */
  release(): void { this.keys.clear(); this.nitrous = false; this.orbit = 0; Object.assign(this.raw, { left: 0, right: 0, up: 0, down: 0, handbrake: 0, clutch: 0, steer: 0, throttle: 0, brake: 0 }); this.look.x = this.look.y = this.look.mouseX = this.look.mouseY = 0; }
  private k(...c: string[]): number { return c.some(x => this.keys.has(x)) ? 1 : 0; }
  /** Once per picture, also while a menu is open. */
  poll(dt = 1 / 60): void {
    const r = this.raw; if (!this.menu) { r.left = this.k('ArrowLeft', 'KeyA'); r.right = this.k('ArrowRight', 'KeyD'); r.up = this.k('ArrowUp', 'KeyW'); r.down = this.k('ArrowDown', 'KeyS'); r.handbrake = this.k('Space'); r.clutch = this.k('KeyX'); }
    this.nitrous = !this.menu && !!this.k('KeyZ'); this.orbit = this.k('KeyJ') - this.k('KeyK');
    const p = controller(); this.rev = this.menu ? this.k('ArrowUp', 'KeyW') : 0; if (!p) {
      r.analogue = false; r.steer = r.throttle = r.brake = 0;
      if (this.padName) { this.padName = ''; this.stickWait = 0; this.onPad('keys'); }
      this.look.x = this.menu ? this.k('ArrowRight', 'KeyD') - this.k('ArrowLeft', 'KeyA') : 0; this.look.y = 0; this.padPrev = []; this.confirmHeld = false; return;
    }
    if (this.padName !== p.id) { this.padPrev = []; this.padName = p.id; this.onPad(padKind(p.id)); }
    const s = readPad(p), on = s.b.map(v => v > 0.5), first = this.padPrev.length === 0, map = this.menu ? PAD_MENU : PAD_ACTIONS;
    if (this.menu || !on[0]) this.confirmHeld = on[0];
    if (this.menu) { // the left stick also moves through the menu, repeating while held
      this.stickWait -= dt; const a = s.ly < -0.6 ? 'menu-up' : s.ly > 0.6 ? 'menu-down' : s.lx < -0.7 ? 'menu-left' : s.lx > 0.7 ? 'menu-right' : ''; if (!a) this.stickWait = 0; else if (this.stickWait <= 0) { this.stickWait = 0.24; this.onPad(padKind(p.id)); this.onAction(a); } this.orbit += dead(s.rx, 0.15); this.look.x = dead(s.rx, 0.15) + this.k('ArrowRight', 'KeyD') - this.k('ArrowLeft', 'KeyA'); this.look.y = dead(s.ry, 0.15); this.rev = Math.max(this.rev, s.b[7]);
    } else {
      const st = -dead(s.lx, 0.07), th = s.b[7], br = s.b[6]; if (Math.abs(st) > 0.05 || th > 0.05 || br > 0.05) r.analogue = true; if (r.analogue) { r.steer = st; r.throttle = th; r.brake = br; }
      if (on[0] && !this.confirmHeld) r.handbrake = 1;
      if (on[11]) this.nitrous = true;
      if (on[4]) r.clutch = 1;
      this.look.x = dead(s.rx, 0.15); this.look.y = dead(s.ry, 0.15);
    }
    // One press, one action. The button that closed a menu must not act on the road as well
    const was = this.padPrev; this.padPrev = on; if (first) return; if (this.menu && on.some((b, i) => b && !was[i])) { this.onPad(padKind(p.id)); if (this.onAny()) return; } on.forEach((b, i) => { if (b && !was[i] && map[i]) this.onAction(map[i]); });
  }
  /** Strength of the vibration as set by the player, 1 = as intended. */ strength = 1; private sent = 0; private quiet = true;
  /** Hands the vibration to the controller, 30 times a second and at once when something knocks. Triggers join in where the browser can move them. */
  rumble(b: Buzz | null): void {
    try { this.vibrate(b); } catch { /* optional actuator disconnected or unsupported */ }
  }
  private vibrate(b: Buzz | null): void {
    const p = controller() as (Gamepad & { vibrationActuator?: { effects?: string[]; playEffect(t: string, o: object): Promise<unknown>; reset?(): Promise<unknown> } }) | undefined, a = p?.vibrationActuator; if (!a?.playEffect) return;
    if (!b || this.strength <= 0 || !this.raw.analogue && !this.menu) { if (!this.quiet) { this.quiet = true; this.level = 0; void a.reset?.()?.catch?.(() => undefined); } return; }
    const q = (x: number) => motor(x, this.strength), low = q(b.low), high = q(b.high), left = q(b.left), right = q(b.right), now = performance.now(), sum = low + high + left + right, knock = sum > this.level + 0.3; if (now - this.sent < 32 && !knock) return; if (sum === 0 && this.quiet) return;
    this.sent = now; this.level = sum; this.quiet = sum === 0; const o = { startDelay: 0, duration: 110, strongMagnitude: low, weakMagnitude: high }; void (a.effects?.includes('trigger-rumble') ? a.playEffect('trigger-rumble', { ...o, leftTrigger: left, rightTrigger: right }) : a.playEffect('dual-rumble', { ...o, strongMagnitude: Math.min(1, low + left * 0.35), weakMagnitude: Math.min(1, high + right * 0.35) }))?.catch?.(() => undefined);
  }
  private level = 0;
}
