// Character rig built from an illustrator's kit (cut with tools/kitcut.py).
// Parts stay exactly as the illustrator drew them; we only place, swap, rotate and recolour them.
const KITS = {};
function hexOf(rgb) { const v = rgb.slice(4, -1).split(',').map(x => parseFloat(x)); return '#' + v.map(x => Math.round(x * 2.55).toString(16).padStart(2, '0')).join(''); }
function registerKit(name, data, recolor = {}) {
  // recolor: {'#f6c500': '#ff6600', ...} exact kit colours → new colours
  const map = Object.fromEntries(Object.entries(recolor).map(([a, b]) => [a.toLowerCase(), b]));
  const fix = s => s.replace(/(fill|stroke)="(rgb\([^)]*\))"/g, (m, a, c) => { const h = hexOf(c); return `${a}="${map[h] || h}"`; });
  const parts = {};
  for (const [k, p] of Object.entries(data.parts)) parts[k] = { svg: fix(p.svg), bbox: p.bbox };
  KITS[name] = { defs: data.defs, parts, prefix: data.prefix };
  return KITS[name];
}
function kitDefs() { return Object.values(KITS).map(k => k.defs).join(''); }
// place a part: its pivot (sheet coords) goes to (x,y), then rotate/scale around it
function part(kit, name, x, y, s = 1, rot = 0, pivot = null, extra = '') {
  const p = KITS[kit].parts[name]; if (!p) return '';
  const pv = pivot || [p.bbox[0] + p.bbox[2] / 2, p.bbox[1] + p.bbox[3] / 2];
  return `<g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(rot)}) scale(${f4(s)}) translate(${f1(-pv[0])},${f1(-pv[1])})" ${extra}>${p.svg}</g>`;
}
function clipPoly(id, pts) { return `<clipPath id="${id}"><polygon points="${pts.map(p => p.join(',')).join(' ')}"/></clipPath>`; }
