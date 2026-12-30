/** Full screen. Browsers allow it only right after a key, a click or, in some, a controller button. */
type Keys = { keyboard?: { lock?(k: string[]): Promise<void>; unlock?(): void } };
type OldPage = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?(): void }; type OldRoot = HTMLElement & { webkitRequestFullscreen?(): void };
export class FullScreen {
  constructor(private changed: (on: boolean) => void) { for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, () => { if (!this.on) (navigator as Keys).keyboard?.unlock?.(); this.changed(this.on); }); }
  get on(): boolean { return !!(document.fullscreenElement ?? (document as OldPage).webkitFullscreenElement); }
  get possible(): boolean { const e = document.documentElement as OldRoot; return !!(e.requestFullscreen || e.webkitRequestFullscreen); }
  /** Refused requests are silently dropped: the game goes on in its window, and the next press tries again. */
  async set(on: boolean): Promise<void> {
    if (on === this.on || !this.possible) return; const d = document as OldPage, e = document.documentElement as OldRoot;
    try {
      if (!on) { await (d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen?.()); return; } await (e.requestFullscreen ? e.requestFullscreen({ navigationUI: 'hide' }) : e.webkitRequestFullscreen?.());
      // Chrome and Edge then leave Escape to the game, which pauses with it. Holding it down still ends full screen
      await (navigator as Keys).keyboard?.lock?.(['Escape']);
    } catch { this.changed(this.on); }
  }
}
