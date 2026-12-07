// LOTTIE: pro-animated clips (characters, scenes, icons) inside the SVG engine.
// - deterministic: lotFrame(key, t) seeks the clip to time t and returns its SVG markup for this frame
// - brand recolour: palette anchors {from: hex, to: hex}; nearby shades keep their offset from the anchor
const LOT = {};
(function () {
  const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  function mapRGB(c, A, tol) {
    let best = null, bd = 1e9;
    for (const a of A) { const d = Math.hypot(c[0] - a.f[0], c[1] - a.f[1], c[2] - a.f[2]); if (d < bd) { bd = d; best = a; } }
    if (!best || bd > tol) return c;
    // keep the shade relationship: scale towards the target by the anchor->colour ratio in each channel
    return [0, 1, 2].map(i => Math.max(0, Math.min(1, best.t[i] + (c[i] - best.f[i]) * (best.k || 1))));
  }
  // heads keep the illustrator's colours: skin, hair and headwear are never brand-recoloured (rule 12a). The stock clips
  // name these layers "Character 2_Head" etc.; their palette fills are stylised hair (e.g. indigo #5864ac became brand blue).
  const KEEP = /head|hair|face|skin/i;
  function recolor(o, A, tol) {
    if (Array.isArray(o)) { o.forEach(v => recolor(v, A, tol)); return; }
    if (!o || typeof o !== 'object') return;
    if (typeof o.nm === 'string' && KEEP.test(o.nm) && (o.ty !== undefined || o.shapes || o.it)) return;
    if ((o.ty === 'fl' || o.ty === 'st') && o.c) {
      const c = o.c;
      if (c.a === 0 && Array.isArray(c.k)) { const m = mapRGB(c.k, A, tol); c.k = [m[0], m[1], m[2], c.k[3] ?? 1]; }
      else if (c.a === 1 && Array.isArray(c.k)) for (const kf of c.k) for (const key of ['s', 'e']) if (Array.isArray(kf[key])) { const m = mapRGB(kf[key], A, tol); kf[key] = [m[0], m[1], m[2], kf[key][3] ?? 1]; }
    }
    if ((o.ty === 'gf' || o.ty === 'gs') && o.g && o.g.k) {
      const p = o.g.p, gk = o.g.k;
      const fix = arr => { for (let i = 0; i < p; i++) { const m = mapRGB(arr.slice(i * 4 + 1, i * 4 + 4), A, tol); arr[i * 4 + 1] = m[0]; arr[i * 4 + 2] = m[1]; arr[i * 4 + 3] = m[2]; } };
      if (gk.a === 0) fix(gk.k); else if (Array.isArray(gk.k)) gk.k.forEach(kf => { if (kf.s) fix(kf.s); if (kf.e) fix(kf.e); });
    }
    for (const k in o) if (k !== 'c' && k !== 'g') recolor(o[k], A, tol);
  }
  // hide layers by name (e.g. a decorative blob behind the characters)
  function hide(data, names) {
    const walk = layers => (layers || []).forEach(l => { if (names.some(n => (l.nm || '').toLowerCase().includes(n.toLowerCase()))) l.hd = true; });
    walk(data.layers); (data.assets || []).forEach(a => walk(a.layers));
  }
  window.lotLoad = function (key, src, opt = {}) {
    const data = JSON.parse(typeof src === 'string' ? src : JSON.stringify(src));
    // tolerance .10: palette shades sit within ~.07 of their anchor; skin tones of the stock clips sit at .11-.13 from the
    // red/orange anchors (#c55727 dark skin, #f49856 light skin) and must never be recoloured (rule: no recoloured skin)
    if (opt.recolor) recolor(data, opt.recolor.map(r => ({ f: hx(r.from), t: hx(r.to), k: r.k })), opt.tol || .10);
    if (opt.hide) hide(data, opt.hide);
    const div = document.createElement('div');
    div.style.cssText = `position:absolute;left:-9000px;top:0;width:${data.w}px;height:${data.h}px;visibility:hidden`;
    document.body.appendChild(div);
    const anim = lottie.loadAnimation({ container: div, renderer: 'svg', loop: false, autoplay: false, animationData: data, rendererSettings: { preserveAspectRatio: 'xMidYMid meet' } });
    LOT[key] = { div, anim, w: data.w, h: data.h, fr: data.fr, frames: data.op - data.ip, ip: data.ip };
    return new Promise(r => anim.addEventListener('DOMLoaded', () => r(LOT[key])));
  };
  // markup of clip `key` at clip-time tl (seconds). opts: loop (default true), rate, hold (freeze at end)
  window.lotFrame = function (key, tl, o = {}) {
    const L = LOT[key]; if (!L) return '';
    const n = L.frames, rate = o.rate || 1;
    let f = Math.max(0, tl) * L.fr * rate;
    f = o.loop === false ? Math.min(f, n - 1) : ((f % n) + n) % n;
    L.anim.goToAndStop(f, true);
    const svg = L.div.firstElementChild;
    return `<svg x="0" y="0" width="${L.w}" height="${L.h}" viewBox="0 0 ${L.w} ${L.h}" overflow="visible">${svg.innerHTML}</svg>`;
  };
  // place a clip: box centre (cx,cy), width w (keeps aspect); crop = [x,y,w,h] in clip units to frame a part of the scene
  window.lotPlace = function (key, tl, cx, cy, w, o = {}) {
    const L = LOT[key]; if (!L) return '';
    const cr = o.crop || [0, 0, L.w, L.h], k = w / cr[2], h = cr[3] * k;
    const inner = lotFrame(key, tl, o);
    const id = uid('lc');
    const clip = o.crop ? `<clipPath id="${id}"><rect x="${cr[0]}" y="${cr[1]}" width="${cr[2]}" height="${cr[3]}"/></clipPath>` : '';
    return `<g transform="translate(${f1(cx - w / 2)},${f1(cy - h / 2)}) scale(${f4(k)}) translate(${-cr[0]},${-cr[1]})">${clip}<g ${o.crop ? `clip-path="url(#${id})"` : ''}>${inner}</g></g>`;
  };
})();
