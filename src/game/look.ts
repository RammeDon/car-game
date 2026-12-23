/** Looking around with the right stick or the mouse. Lets go by itself a moment after the last movement, once the car is rolling. */
export class Look {
  /** Radians: yaw to the right, pitch upwards. */
  yaw = 0; pitch = 0; private idle = 9; private wait = 0.5;
  reset(): void { this.yaw = this.pitch = 0; this.idle = 9; }
  /** `inside`: from the driver's seat or the bonnet, where a head only turns so far. */
  update(dt: number, i: { x: number; y: number; mouseX: number; mouseY: number }, speed: number, inside: boolean): void {
    const m = Math.hypot(i.x, i.y), mouse = Math.abs(i.mouseX) + Math.abs(i.mouseY) > 0; if (m > 0 || mouse) { this.idle = 0; this.wait = mouse ? 1.3 : 0.45; } else this.idle += dt;
    this.yaw += i.x * Math.abs(i.x) * 3.4 * dt + i.mouseX * 0.0024; this.pitch -= i.y * Math.abs(i.y) * 1.7 * dt + i.mouseY * 0.0018; i.mouseX = i.mouseY = 0;
    if (this.idle > this.wait && speed > 2) { const k = Math.exp(-dt * 5); this.yaw *= k; this.pitch *= k; if (Math.abs(this.yaw) + Math.abs(this.pitch) < 0.002) this.yaw = this.pitch = 0; }
    if (inside) { this.yaw = Math.max(-2.1, Math.min(2.1, this.yaw)); this.pitch = Math.max(-0.6, Math.min(0.5, this.pitch)); } else { this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw)); this.pitch = Math.max(-1.05, Math.min(0.16, this.pitch)); }
  }
}
