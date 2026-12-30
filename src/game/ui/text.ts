const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Links, bold and code inside a line. Only web addresses become links. */
const inline = (s: string): string => esc(s).replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '$1');
/** The credits file as a page: headings, paragraphs, lists and tables are all it uses. A comment ends the part for players. */
export function page(md: string): string {
  md = md.split('<!-- What follows')[0];
  const out: string[] = [], rows: string[][] = []; let para: string[] = []; const flush = (): void => { if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`); para = []; if (rows.length) out.push(`<table>${rows.map((r, i) => `<tr>${r.map(c => i ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`).join('')}</tr>`).join('')}</table>`); rows.length = 0; };
  for (const l of md.split('\n')) { if (/^# /.test(l)) continue; const h = /^#{2,4} (.*)/.exec(l); if (h) { flush(); out.push(`<h2>${inline(h[1])}</h2>`); } else if (l.startsWith('|')) { if (!/^\|[\s:|-]+\|$/.test(l)) rows.push(l.slice(1, -1).split('|').map(c => c.trim())); } else if (!l.trim()) flush(); else if (/^[-*] /.test(l)) { flush(); out.push(`<p>${inline(l.slice(2))}</p>`); } else para.push(l.trim()); } flush(); return out.join('');
}
