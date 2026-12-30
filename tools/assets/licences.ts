/** Collects the licence texts of everything that is shipped with the game into public/licences.txt. tsx tools/assets/licences.ts */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
const read = (f: string): string => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8').trim(), rule = '='.repeat(78);
const songs = JSON.parse(read('public/assets/music/songs.json')) as { title: string; artist: string; licence: string; licenceUrl: string; pageUrl: string; changes: string }[];
const APACHE = 'Apache License, Version 2.0. The full text: https://www.apache.org/licenses/LICENSE-2.0\nCopyright 2020-2026 Dimforge EURL. The files are used unchanged.', rapier = ['node_modules/@dimforge/rapier3d-compat/LICENSE', '.cache/rapier-LICENSE'].find(f => existsSync(new URL(`../../${f}`, import.meta.url)));
/** The MIT licence with somebody's copyright line. */
const MIT = (who: string): string => `MIT License\n\n${who}\n\n${read('node_modules/three/LICENSE').split(/\n\s*\n/).slice(2).join('\n\n')}`;
const parts: [string, string][] = [
  ['three.js (MIT)', read('node_modules/three/LICENSE')], ['Rapier physics engine (Apache-2.0)', rapier ? read(rapier) : APACHE],
  ...readdirSync(new URL('../../src/game/ui/fonts', import.meta.url)).filter(f => f.startsWith('OFL')).map(f => [`Font ${f.replace(/OFL-|\.txt/g, '')} (SIL Open Font License 1.1)`, read(`src/game/ui/fonts/${f}`)] as [string, string]),
  ['meshoptimizer (MIT)', MIT('Copyright (c) 2016-2026 Arseny Kapoulkine')], ['Spectators: Microsoft Rocketbox (MIT)', MIT('Copyright (c) 2020 Microsoft')],
  ['Music', songs.map(s => `"${s.title}" by ${s.artist}\n${s.licence}: ${s.licenceUrl}\n${s.pageUrl}\nChanges: ${s.changes}`).join('\n\n')], ['Everything else', 'Models, textures, sky and sound recordings are in the public domain (CC0). They are listed with their authors under Credits in the game and in CREDITS.md.'],
];
writeFileSync(new URL('../../public/licences.txt', import.meta.url), `GRUS\nLicences of the software, fonts and music shipped with this game.\n\n${parts.map(([t, x]) => `${rule}\n${t}\n${rule}\n\n${x}\n`).join('\n')}`); console.log(parts.map(p => p[0]).join(', '));
