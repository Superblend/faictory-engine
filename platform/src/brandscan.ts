// Brand scan: read a client's website and propose the brand file (colours, logo, fonts, tone words).
// Only what the site shows; no invented logos (rule 11): when no vector logo is found we flag it.
import fs from 'node:fs';
import path from 'node:path';
import { UPLOADS, BRANDS } from './config.ts';

export type Scan = {
  url: string; title: string; description: string; colors: { hex: string; count: number }[];
  primary: string | null; accent: string | null; fonts: string[]; logo: { url: string; kind: 'svg' | 'png' | 'other' } | null;
  themeColor: string | null; text: string; warnings: string[];
};

const UA = 'Mozilla/5.0 (compatible; EVA-engine brand scan)';
async function fetchText(url: string, max = 600_000, timeout = 10_000): Promise<string> {
  const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), timeout);
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,text/css,*/*' }, signal: ac.signal, redirect: 'follow' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const t = await r.text();
    return t.length > max ? t.slice(0, max) : t;
  } finally { clearTimeout(tm); }
}

const normUrl = (u: string) => /^https?:\/\//i.test(u) ? u : 'https://' + u.replace(/^\/+/, '');
const abs = (base: string, href: string) => { try { return new URL(href, base).href; } catch { return null; } };
const attr = (tag: string, name: string) => { const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')); return m ? (m[2] ?? m[3] ?? m[4] ?? '') : ''; };
const strip = (html: string) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

export function hexNorm(h: string): string | null {
  let s = h.trim().replace('#', '').toLowerCase();
  if (s.length === 3) s = s.split('').map(c => c + c).join('');
  if (s.length === 8) s = s.slice(0, 6);
  return /^[0-9a-f]{6}$/.test(s) ? '#' + s : null;
}
function rgbNorm(r: number, g: number, b: number) { return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
function hsl(hex: string) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0; if (d) { h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; }
  return { h, s, l };
}
const isNeutral = (hex: string) => { const { s, l } = hsl(hex); return s < .12 || l > .93 || l < .08; };
const dist = (a: string, b: string) => { const A = hsl(a), B = hsl(b); const dh = Math.min(Math.abs(A.h - B.h), 360 - Math.abs(A.h - B.h)) / 180; return Math.hypot(dh * 2, A.s - B.s, (A.l - B.l) * 1.5); };

export function colorsFrom(css: string): Map<string, number> {
  const m = new Map<string, number>();
  const add = (hex: string | null, w = 1) => { if (hex) m.set(hex, (m.get(hex) || 0) + w); };
  for (const x of css.matchAll(/#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})\b/gi)) add(hexNorm(x[1]));
  for (const x of css.matchAll(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/gi)) add(rgbNorm(+x[1], +x[2], +x[3]));
  return m;
}

export function pickPalette(counts: Map<string, number>, themeColor: string | null) {
  const list = [...counts.entries()].filter(([h]) => !isNeutral(h)).sort((a, b) => b[1] - a[1]);
  const picked: { hex: string; count: number }[] = [];
  if (themeColor && !isNeutral(themeColor)) picked.push({ hex: themeColor, count: (counts.get(themeColor) || 0) + 1000 });
  for (const [hex, count] of list) {
    if (picked.length >= 6) break;
    if (picked.some(p => dist(p.hex, hex) < .22)) { continue; }
    picked.push({ hex, count });
  }
  return picked;
}

export async function scanWebsite(input: string): Promise<Scan> {
  const url = normUrl(input);
  const warnings: string[] = [];
  const html = await fetchText(url);
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim();
  const metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map(m => m[0]);
  const meta = (k: string) => metas.find(t => [attr(t, 'name'), attr(t, 'property')].map(v => v.toLowerCase()).includes(k));
  const description = attr(meta('description') || meta('og:description') || '', 'content');
  const themeColor = hexNorm(attr(meta('theme-color') || '', 'content') || '') || null;
  // stylesheets (first 4, same origin preferred) + inline styles
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map(m => m[0]);
  const sheets = links.filter(t => /stylesheet/i.test(attr(t, 'rel'))).map(t => abs(url, attr(t, 'href'))).filter((u): u is string => !!u);
  const origin = new URL(url).origin;
  sheets.sort((a, b) => (a.startsWith(origin) ? 0 : 1) - (b.startsWith(origin) ? 0 : 1));
  let css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]).join('\n') + '\n' + [...html.matchAll(/style="([^"]*)"/gi)].map(m => m[1]).join(';');
  for (const s of sheets.slice(0, 4)) { try { css += '\n' + await fetchText(s, 400_000, 8000); } catch { warnings.push(`Stylesheet niet gelezen: ${s}`); } }
  const counts = colorsFrom(css);
  const colors = pickPalette(counts, themeColor);
  // fonts: Google Fonts families + most used font-family declarations
  const fonts = new Set<string>();
  for (const l of links) { const h = attr(l, 'href'); if (/fonts\.googleapis\.com\/css/i.test(h)) for (const f of h.matchAll(/family=([^&:]+)/g)) fonts.add(decodeURIComponent(f[1]).replace(/\+/g, ' ')); }
  const famCount = new Map<string, number>();
  for (const f of css.matchAll(/font-family\s*:\s*([^;}]+)/gi)) {
    const fam = f[1].split(',')[0].replace(/['"]/g, '').trim();
    if (!fam || /^(inherit|initial|var\(|system-ui|sans-serif|serif|monospace|-apple-system|BlinkMacSystemFont|Segoe UI|Arial|Helvetica|Roboto|inherit)/i.test(fam)) continue;
    famCount.set(fam, (famCount.get(fam) || 0) + 1);
  }
  for (const [f] of [...famCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)) fonts.add(f);
  // logo: an <img> that says logo, svg preferred; else og:image is NOT a logo (don't fake one)
  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map(m => m[0]);
  const scored = imgs.map(t => { const src = attr(t, 'src') || attr(t, 'data-src'); const s = `${src} ${attr(t, 'alt')} ${attr(t, 'class')} ${attr(t, 'id')}`.toLowerCase();
    let score = 0; if (/logo/.test(s)) score += 5; if (/\.svg(\?|$)/.test(src)) score += 3; if (/header|nav|brand/.test(s)) score += 1; if (/icon|sprite|pixel|tracking/.test(s)) score -= 3; return { src, score }; })
    .filter(x => x.src && x.score > 0).sort((a, b) => b.score - a.score);
  let logo: Scan['logo'] = null;
  if (scored.length) { const u = abs(url, scored[0].src); if (u) logo = { url: u, kind: /\.svg(\?|$)/i.test(u) ? 'svg' : /\.png(\?|$)/i.test(u) ? 'png' : 'other' }; }
  if (!logo) warnings.push('Geen logo gevonden op de site: vraag het vectorlogo (SVG) op.');
  else if (logo.kind !== 'svg') warnings.push('Alleen een bitmap-logo gevonden: vraag het vectorlogo (SVG) op voor scherpe weergave.');
  if (!colors.length) warnings.push('Geen merkkleuren gevonden in de stylesheets.');
  const text = strip(html).slice(0, 6000);
  return { url, title, description, colors, primary: colors[0]?.hex || null, accent: colors[1]?.hex || null, fonts: [...fonts].slice(0, 4), logo, themeColor, text, warnings };
}

// download the logo next to the brand file (brands/clients/<slug>-logo.svg|png); returns the file name or null
export async function saveLogo(slug: string, logoUrl: string): Promise<string | null> {
  try {
    const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), 10_000);
    const r = await fetch(logoUrl, { headers: { 'user-agent': UA }, signal: ac.signal }); clearTimeout(tm);
    if (!r.ok) return null;
    const ct = (r.headers.get('content-type') || '').toLowerCase();
    const buf = Buffer.from(await r.arrayBuffer());
    const ext = ct.includes('svg') || /\.svg(\?|$)/i.test(logoUrl) ? '.svg' : ct.includes('png') ? '.png' : ct.includes('jpeg') || ct.includes('jpg') ? '.jpg' : ct.includes('webp') ? '.webp' : null;
    if (!ext || buf.length < 100 || buf.length > 3_000_000) return null;
    fs.mkdirSync(BRANDS, { recursive: true }); fs.mkdirSync(UPLOADS, { recursive: true });
    const name = `${slug}-logo${ext}`;
    fs.writeFileSync(path.join(BRANDS, name), buf);
    return name;
  } catch { return null; }
}
