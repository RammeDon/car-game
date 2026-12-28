import { hang } from './book.ts';
import { weave } from './net.ts';

/** Draws the events and cameras of the city beside the game, so that no picture has to wait for it. */
let net: ReturnType<typeof weave> | null = null;
onmessage = (e: MessageEvent<{ seed: number; trapSeed: number }>): void => { try { net ??= weave(); postMessage({ done: hang(net, e.data.seed, e.data.trapSeed) }); } catch (x) { postMessage({ error: x instanceof Error ? x.message : String(x) }); } };
