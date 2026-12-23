import type { RawInput } from './control.ts';

export class Input {
  private keys = new Set<string>(); readonly raw: RawInput = { left: 0, right: 0, up: 0, down: 0, handbrake: 0, analogue: false, steer: 0, throttle: 0, brake: 0 }; private pressed = new Set<string>(); private padPrev: boolean[] = []; padName = '';
  constructor(private onAction: (a: string) => void) {
    addEventListener('keydown', e => { if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); if (!e.repeat) { this.keys.add(e.code); const a = KEYMAP[e.code]; if (a) this.onAction(a); this.raw.analogue = false; } });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
  }
  private k(...c: string[]): number { return c.some(x => this.keys.has(x)) ? 1 : 0; }
  poll(): void {
    const r = this.raw; r.left = this.k('ArrowLeft', 'KeyA'); r.right = this.k('ArrowRight', 'KeyD'); r.up = this.k('ArrowUp', 'KeyW'); r.down = this.k('ArrowDown', 'KeyS'); r.handbrake = this.k('Space');
    const p = navigator.getGamepads?.().find(g => g && g.connected && g.axes.length >= 2); if (!p) return; this.padName = p.id;
    const dz = (v: number, d: number) => Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d), st = -dz(p.axes[0], 0.07), th = p.buttons[7]?.value ?? 0, br = p.buttons[6]?.value ?? 0; if (Math.abs(st) > 0.05 || th > 0.05 || br > 0.05) r.analogue = true;
    if (r.analogue) { r.steer = st; r.throttle = th; r.brake = br; r.handbrake = Math.max(r.handbrake, p.buttons[0]?.pressed || p.buttons[1]?.pressed ? 1 : 0); }
    const MAP: Record<number, string> = { 5: 'up', 4: 'down', 3: 'camera', 9: 'pause', 8: 'reset', 2: 'up' }; p.buttons.forEach((b, i) => { if (b.pressed && !this.padPrev[i] && MAP[i]) this.onAction(MAP[i]); this.padPrev[i] = b.pressed; });
  }
  rumble(strong: number, weak: number): void {
    const p = navigator.getGamepads?.().find(g => g && g.connected) as (Gamepad & { vibrationActuator?: { playEffect(t: string, o: object): Promise<unknown> } }) | undefined; if (!this.raw.analogue || !p?.vibrationActuator) return; p.vibrationActuator.playEffect('dual-rumble', { duration: 60, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => undefined);
  }
}
const KEYMAP: Record<string, string> = { KeyC: 'camera', KeyR: 'reset', KeyE: 'up', KeyQ: 'down', ShiftLeft: 'up', ControlLeft: 'down', KeyM: 'gearbox', KeyL: 'lamps', KeyH: 'assist', KeyP: 'pause', Escape: 'pause', KeyF: 'fps', Enter: 'start' };
