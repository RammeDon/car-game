interface Thing { destroy(): void }
interface Queue { submit(list: object[]): void; writeBuffer(buffer: object, ...rest: unknown[]): void; writeTexture(to: { texture: object }, ...rest: unknown[]): void; copyExternalImageToTexture(from: unknown, to: { texture: object }, ...rest: unknown[]): void }

/**
 * three.js sends every pass of a picture to the graphics card by itself, about ten times per picture, and each time costs the browser work. This
 * collects them and sends them together.
 *
 * Values written to a buffer count at once, commands only when they are sent. So if a value is written a second time while a pass that may still need
 * the first one is waiting, everything waiting is sent before. That happens where one material is drawn several times per picture, the glow for instance.
 * Nor may anything be thrown away that a waiting pass still draws with: the browser would refuse everything sent together with it.
 */
export class Parcel {
  private waiting: object[] = []; /** What was written since the last sending, and how many passes were waiting then. */ private written = new Map<object, number>(); private open = false;
  /** How often something was sent, for measurements. */ sent = 0;
  private direct: (list: object[]) => void;
  /** `things`: the prototypes of what can be thrown away, buffers and textures. */
  constructor(queue: Queue, things: Thing[] = []) {
    const before = (): void => { if (this.open) this.send(); }; for (const t of things) { const own = t.destroy; t.destroy = function (this: Thing) { before(); own.call(this); }; }
    const submit = this.direct = queue.submit.bind(queue), buffer = queue.writeBuffer.bind(queue), texture = queue.writeTexture.bind(queue), image = queue.copyExternalImageToTexture.bind(queue);
    queue.submit = list => { if (this.open) this.waiting.push(...list); else { this.sent++; submit(list); } };
    queue.writeBuffer = (b, ...r) => { this.touch(b); buffer(b, ...r); };
    queue.writeTexture = (t, ...r) => { this.touch(t.texture); texture(t, ...r); };
    queue.copyExternalImageToTexture = (f, t, ...r) => { this.touch(t.texture); image(f, t, ...r); };
  }
  private touch(what: object): void { if (!this.open) return; const n = this.waiting.length, at = this.written.get(what); if (at !== undefined && at < n) this.send(); this.written.set(what, this.waiting.length); }
  /** From here on passes wait for each other. */
  begin(): void { this.open = true; }
  /** Sends what has come together. */
  send(): void { this.written.clear(); if (this.waiting.length) { this.sent++; this.direct(this.waiting); this.waiting = []; } }
  end(): void { this.open = false; this.send(); }
}
