/**
 * The soundtrack in a real browser: do the files really play, is there no gap between two songs, does the memory stay flat?
 * Starts its own server, needs no build, takes about four minutes. tsx tests/visual/music.ts [changes]
 */
import { mkdtempSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright'), CHANGES = Number(process.argv[2] ?? 120);
let bad = 0; const say = (ok: boolean, text: string) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', text); };
const server = await createServer({ configFile: false, logLevel: 'error', cacheDir: mkdtempSync(join(tmpdir(), 'music-')), optimizeDeps: { noDiscovery: true, include: [] }, server: { port: 5391, hmr: false, watch: null } }); await server.listen(); const url = `http://localhost:${(server.httpServer!.address() as { port: number }).port}/`;
async function page(args: string[]) {
  const b = await chromium.launch({ args }), p = await b.newPage(), got: string[] = [], errors: string[] = []; p.on('pageerror', (e: Error) => errors.push(e.message)); p.on('request', (r: { url(): string }) => { const f = /music\/([^/]+)\.webm/.exec(r.url()); if (f && got[got.length - 1] !== f[1]) got.push(f[1]); });
  await p.route('**/blank', (r: any) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><button>x</button>' })); await p.addInitScript('window.__name = f => f'); await p.goto(url + 'blank');
  await p.evaluate(async () => {
    const w = window as any, { Music } = await import(/* @vite-ignore */ '/src/audio/music.ts' as string); w.m = new Music(); w.told = []; w.m.onSong = (s: { id: string }) => w.told.push(s.id); await w.m.ready;
    w.attach = () => { const c = w.c ??= new AudioContext(), a = w.a ??= new AnalyserNode(c, { fftSize: 2048 }); a.connect(c.destination); w.m.attach(c, a); };
    // Loudness of what reaches the speakers, in windows of 43 ms, for some seconds
    w.watch = (s: number) => new Promise(done => { const x = new Float32Array(2048), v: number[] = [], t0 = performance.now(), f = () => { w.a.getFloatTimeDomainData(x); let e = 0; for (const q of x) e += q * q; v.push(Math.sqrt(e / 2048)); if (performance.now() - t0 > s * 1000) done(v); else setTimeout(f, 20); }; f(); });
    w.state = () => ({ id: w.m.song?.id, uses: w.m.song?.uses, style: w.m.song?.style, at: w.m.position, len: w.m.duration, playing: w.m.playing, running: w.m.decks.filter((d: any) => !d.el.paused).length });
  });
  return { b, p, got, errors, ev: (f: string) => p.evaluate(f) as Promise<any>, wait: (s: number) => p.waitForTimeout(s * 1000) };
}
const dB = (v: number) => (20 * Math.log10(v + 1e-9)).toFixed(1), quiet = (v: number[]) => { let run = 0, most = 0; for (const q of v) { run = q < 0.002 ? run + 1 : 0; most = Math.max(most, run); } return most * 20; };
const FREE = ['--autoplay-policy=no-user-gesture-required'], songs = JSON.parse(readFileSync('public/assets/music/songs.json', 'utf8')) as { id: string; seconds: number }[];

{ // 1. Formats, playing, crossfades, coming back
  const { b, p, ev, wait, got, errors } = await page(FREE); console.log('     canPlayType:', JSON.stringify(await ev(`Object.fromEntries(['audio/webm; codecs="opus"','audio/ogg; codecs="opus"','audio/mpeg','audio/mp4; codecs="mp4a.40.2"'].map(t => [t, new Audio().canPlayType(t) || 'no']))`)));
  // Use continuous audio for the dropout check. The branky-beat file has a built-in rest at 6.61–6.77 s.
  say(got.length === 0, 'nothing fetched before the first click'); await ev(`m.style = 'techno', m.songs.filter(q => q.use === 'drive' && !['triple-10', 'xteq-nasrex'].includes(q.id) || q.id === 'string-theory').forEach(q => m.enable(q.id, false))`); /* these have no breaks between their own beats, so any silence is the player's fault */ await ev(`attach(), m.enter('home')`); await wait(3); let s = await ev('state()'); say(s.playing && s.id === 'club-diver' && s.at > 1.5, `home plays ${s.id}, at ${s.at.toFixed(1)} s`); const h = await ev('watch(2)'); say(Math.max(...h) > 0.05, `it can be heard, ${dB(Math.sqrt(h.reduce((a: number, v: number) => a + v * v, 0) / h.length))} dB`);
  const cross = async (name: string, act: string, sec = 4) => { const [v] = await Promise.all([ev(`watch(${sec})`), ev(`new Promise(d => setTimeout(() => { ${act}; d(0); }, 500))`)]); s = await ev('state()'); const q = quiet(v); say(q <= 60 && s.playing && s.running === 1, `${name}: ${s.id}, longest silence ${q} ms, quietest 43 ms ${dB(Math.min(...v))} dB`); };
  await cross('home to drive', `m.enter('drive')`); say(s.uses.includes('drive'), 'a driving song'); const d = s.id; await cross('pause', `m.enter('pause')`, 2); say(s.id === d, 'pause keeps the song'); await cross('back to drive', `m.enter('drive')`, 2); say(s.id === d, 'still the same song'); await cross('finish', `m.enter('finish')`); await cross('home again', `m.enter('home')`); say(s.id === 'club-diver' && s.at > 7 && s.at < 20, `the home song goes on at ${s.at.toFixed(1)} s`); say(got.filter(i => i === s.id).length === 1, 'without a second download');
  // Press Back well before the four-second threshold where it restarts the current song.
  await cross('next', 'm.next()', 2.5);
  say(s.id !== 'club-diver' && s.at < 3.5, 'the next song is still in its opening seconds');
  await cross('back', 'm.prev()'); say(s.id === 'club-diver', 'the song before'); await ev(`m.live.el.currentTime = m.duration - 5`); await wait(1); /* the jump itself is silent for a moment */ await cross('by itself at the end of a song', '0', 7); say(s.id !== 'club-diver', 'the next song');
  await ev('m.toggle()'); await wait(0.6); s = await ev('state()'); say(!s.playing && s.running === 0, 'paused'); await ev('m.toggle()'); await wait(0.8); s = await ev('state()'); say(s.playing && s.running === 1, 'goes on');
  // The finish line: how long until the first blow of its song is heard, and is it louder than the driving before it?
  await ev(`m.songs.forEach(q => m.enable(q.id, true))`); const ids = new Set<string>(); for (const style of ['hiphop', 'techno']) for (let i = 0; i < 3; i++) {
    await ev(`m.style = '${style}', m.enter('drive')`); await wait(5); const r = await ev(`(async () => { const loud = v => Math.sqrt(v.reduce((a, q) => a + q * q, 0) / v.length), before = loud(await watch(0.6)), t = performance.now(); m.enter('finish'); const id = m.song.id; while (!(m.playing && m.live.song.id === id && m.position > m.song.drop + 0.1) && performance.now() - t < 5000) await new Promise(d => setTimeout(d, 4)); const ms = performance.now() - t; return { id, style: m.song.style, ms, before, after: loud(await watch(0.6)), running: state().running }; })()`); ids.add(r.id);
    say(r.style === style && r.ms < 400 && r.after > r.before && r.running === 1, `finish with ${r.id} (${r.style}): the blow comes after ${r.ms.toFixed(0)} ms, ${dB(r.before)} -> ${dB(r.after)} dB`);
  }
  say(ids.size >= 5, `${ids.size} different songs in six finishes`); // the one just driven to is left out, so a style with three can repeat one
  say(errors.length === 0, `no errors ${errors.join(' ')}`); await b.close(); void p;
}
{ // 2. Missing files, and the click a browser insists on. The page does it all by itself: a call from here would count as a click
  const b = await chromium.launch({ args: ['--autoplay-policy=document-user-activation-required'] }), p = await b.newPage(), errors: string[] = []; let s = { ctx: '', id: '', at: 0, playing: false }; p.on('pageerror', (e: Error) => errors.push(e.message)); p.on('console', (m: { text(): string }) => { if (m.text().startsWith('{')) s = JSON.parse(m.text()); });
  await p.route('**/*.webm', (r: any) => ['club-diver', '256x-oversampling', 'blue.webm', 'drown-in-noise', 'system-warning', 'irukandji'].some(i => r.request().url().includes(i)) ? r.fulfill({ status: 404, body: '' }) : r.continue());
  await p.route('**/alone', (r: any) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><button>x</button><script type="module">import { Music } from '/src/audio/music.ts'; const m = new Music(), c = new AudioContext(); m.style = 'techno'; m.attach(c); m.enter('home'); setInterval(() => console.log(JSON.stringify({ ctx: c.state, id: m.song?.id, at: m.position, playing: m.playing })), 200);</script>` }));
  await p.goto(url + 'alone'); await p.waitForTimeout(3000); say(!s.playing && s.ctx === 'suspended', `without a click the browser keeps quiet (${s.ctx}, at ${s.at} s)`); await p.click('button'); await p.waitForTimeout(3000); say(s.playing && s.id === 'string-theory' && s.at > 0.5 && s.at < 4, `after the click it plays, past the missing files: ${s.id} at ${s.at.toFixed(1)} s`); say(errors.length === 0, `no errors ${errors.join(' ')}`); await b.close();
}
{ // 3. Every file from start to end, then many changes and the memory of the browser
  const x = await page([...FREE, '--js-flags=--expose-gc']); const all = await x.ev(`Promise.all(${JSON.stringify(songs.map(q => q.id))}.map(async id => { const a = await (await fetch('/assets/music/' + id + '.webm')).arrayBuffer(), e = new Audio('/assets/music/' + id + '.webm'); await new Promise(d => { e.onloadedmetadata = e.onerror = d; }); const len = e.duration; e.removeAttribute('src'); e.load(); return [id, len, a.byteLength]; }))`) as [string, number, number][]; say(all.every(([id, len]) => Math.abs(len - songs.find(q => q.id === id)!.seconds) < 0.2), `the browser reads the right length of all ${all.length} files`);
  const cdp = await x.b.newBrowserCDPSession(), mem = async () => { await x.ev('gc()'); await x.wait(0.5); const { processInfo } = await cdp.send('SystemInfo.getProcessInfo'); let kb = 0; for (const q of processInfo) try { kb += Number(/RssAnon:\s+(\d+)/.exec(readFileSync(`/proc/${q.id}/status`, 'utf8'))![1]); } catch { /* gone */ } return [kb / 1024, await x.ev('performance.memory.usedJSHeapSize') / 1048576]; };
  // The browser keeps what it has loaded lately, so the first changes cost memory. After that it has to stay level
  await x.ev(`attach(), m.enter('drive')`); await x.wait(1.5); const row = [await mem()], before = await x.ev('told.length'); let same = 0, last = ''; for (let i = 1; i <= CHANGES; i++) { await x.ev(i % 6 === 5 ? `m.enter(m.scene === 'drive' ? 'home' : 'drive')` : 'm.next()'); await x.wait(0.75); const s = await x.ev('state()'); if (s.id === last || !s.playing) same++; last = s.id; if (i % 20 === 0) row.push(await mem()); }
  const end = row.slice(-3), up = (k: number) => end[2][k] - end[0][k];
  say(same === 0 && await x.ev('told.length') - before >= CHANGES - 1, `${CHANGES} changes, each to another song that plays`);
  if (end.length < 3) console.log('Memory trend needs at least 40 changes. Run with the default 120 for the full check.');
  else say(up(0) < 20 && up(1) < 1, `memory of the whole browser after every 20 changes: ${row.map(q => q[0].toFixed(0)).join(', ')} MB, scripts ${row[0][1].toFixed(1)} -> ${end[2][1].toFixed(1)} MB`);
  say(x.errors.length === 0, `no errors ${x.errors.join(' ')}`); await x.b.close();
}
await server.close(); console.log(bad ? `${bad} problems` : 'all fine'); process.exit(bad ? 1 : 0);
