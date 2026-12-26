/**
 * The first thing that runs, and small on purpose: it says something while the game itself is on its way, and why if it cannot come.
 * The game is only fetched on a device that can play it.
 */
import { guard } from './download.ts';

const box = document.querySelector<HTMLElement>('#boot')!;
/** A message instead of the game, with buttons. */
function say(text: string, ...buttons: [name: string, press: () => void][]): void {
  box.innerHTML = '<b>GRUS</b><p></p>'; box.querySelector('p')!.textContent = text;
  buttons.forEach(([name, press], i) => { const b = document.createElement('button'); b.textContent = name; if (i) b.className = 'second'; b.onclick = press; box.append(b); });
}
/** WebGL2 is the least it takes. Asked of a canvas of its own, for one can only be used for one kind of drawing. */
function draws(): boolean { if ('gpu' in navigator) return true; try { const g = document.createElement('canvas').getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; } }
/** Nothing but a finger to play with: no keys, no mouse, no controller. */
const touchOnly = (): boolean => matchMedia('(hover: none) and (pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;

async function start(): Promise<void> {
  if (!draws()) { say('This browser cannot draw the game. Switch on hardware acceleration in its settings, or try a current Chrome, Edge, Firefox or Safari.', ['Try again', () => location.reload()]); return; }
  if (!/[?&](test|bench)\b/.test(location.search)) void fetch('/api/health').catch(() => undefined); // a server that sleeps can get up while the game loads. The answer does not matter
  say('Loading the game'); guard();
  try { await import('./main.ts'); box.remove(); } catch (e) {
    console.error(e);
    if (e instanceof SyntaxError) say('This browser is too old for the game. Update it, or try a current Chrome, Edge, Firefox or Safari.');
    else say('The game could not be loaded. Check your connection and try again.', ['Try again', () => location.reload()]);
  }
}
if (touchOnly()) say('GRUS is driven with a keyboard or a controller, so it needs a computer. Open this address there.', ['I have a controller connected', () => void start()]); else void start();
