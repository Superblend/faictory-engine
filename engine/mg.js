// MG: motion-graphics kit — clean, brand-styled building blocks (no hand-drawn wobble, no fake illustrations).
// Icons: Phosphor (engine/lib/ph-icons.js). Characters/scenes: Lottie clips (engine/lottie.js).
// spring step response: 0 -> 1 with a natural overshoot (f = frequency Hz, z = damping)
function spr(t, t0, f = 2.2, z = .55) {
  const u = t - t0; if (u <= 0) return 0;
  const w = 2 * Math.PI * f, wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * u) * (Math.cos(wd * u) + (z * w / wd) * Math.sin(wd * u));
}
// in/out window helper: rises at a, falls at b (both springy)
const win = (t, a, b, f = 2.4, z = .7) => cl(spr(t, a, f, z)) * (b == null ? 1 : 1 - cl(spr(t, b, f * 1.2, .9)));
// Phosphor icon centred at (x,y), size px. v: duotone | bold | fill | ''
function ph(name, x, y, size, col, v = 'duotone', extra = '') {
  const I = window.PH && (PH.icons[name + (v ? '-' + v : '')] || PH.icons[name + '-duotone'] || PH.icons[name]);
  if (!I) return '';
  const k = size / PH.w;
  return `<g transform="translate(${f1(x - size / 2)},${f1(y - size / 2)}) scale(${f4(k)})" color="${col}" ${extra}>${I}</g>`;
}
// round icon badge that springs in
function badge(name, x, y, r, bg, fg, p = 1, v = 'duotone') {
  if (p <= 0) return '';
  return g(`translate(${f1(x)},${f1(y)}) scale(${f4(p)})`, circ(0, 0, r, bg) + ph(name, 0, 0, r * 1.15, fg, v));
}
// pill / chip: left-centre anchored at (x,y); returns {svg, w}
function chip(x, y, label, o = {}) {
  const size = o.size || 30, fam = o.fam || 'Sans', wt = o.weight || 700, padX = size * .72, ic = o.icon ? size * 1.25 : 0, gap = o.icon ? size * .4 : 0;
  const w = padX * 2 + ic + gap + twF(label, size, wt, fam), h = size * 1.9;
  const p = o.p == null ? 1 : o.p;
  if (p <= 0) return { svg: '', w };
  let s = rect(0, -h / 2, w, h, h / 2, o.bg || '#fff', o.shadow === false ? '' : '');
  if (o.icon) s += ph(o.icon, padX + ic / 2, 0, ic, o.iconCol || o.fg || '#000', o.iconV || 'bold');
  s += tf(padX + ic + gap, size * .36, label, size, o.fg || '#000', wt, 'start', fam);
  const sc = o.scale ? p : 1;
  return { svg: g(`translate(${f1(x)},${f1(y)}) translate(0,${f1((1 - p) * 26)}) scale(${f4(sc)})`, (o.shadow ? rect(4, -h / 2 + 8, w, h, h / 2, '#000', 'opacity=".07"') : '') + s, cl(p * 1.6)), w, h };
}
// clean card with soft shadow
function mgCard(x, y, w, h, r = 28, fill = '#fff', sh = .08) {
  return rect(x, y + 14, w, h, r, '#0b1b33', `opacity="${sh}" filter="url(#blur12)"`) + rect(x, y, w, h, r, fill);
}
// headline that rises line by line out of a mask (pro "type reveal")
function reveal(x, y, lines, size, col, t, t0, o = {}) {
  const fam = o.fam || 'Sans', wt = o.weight || 800, lh = size * (o.lh || 1.08), st = o.stagger || .09, anchor = o.anchor || 'start';
  let s = '';
  lines.forEach((ln, i) => {
    const p = spr(t, t0 + i * st, o.f || 2.0, o.z || .78), out = o.out != null ? cl((t - o.out) / .35) : 0;
    if (p <= 0) return;
    const id = uid('rv'), yy = y + i * lh, w = twF(typeof ln === 'string' ? ln : ln.map(q => q[0]).join(''), size, wt, fam);
    const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
    const dy = (1 - p) * lh * 1.05 - E.in(out) * lh * 1.05;
    let content;
    if (typeof ln === 'string') content = tf(x0, yy, ln, size, col, wt, 'start', fam);
    else { let cx = x0; content = ln.map(([txt0, c2]) => { const s2 = tf(cx, yy, txt0, size, c2 || col, wt, 'start', fam); cx += twF(txt0, size, wt, fam); return s2; }).join(''); }
    s += `<clipPath id="${id}"><rect x="${f1(x0 - 40)}" y="${f1(yy - size * 1.05)}" width="${f1(w + 80)}" height="${f1(lh * 1.12)}"/></clipPath><g clip-path="url(#${id})"><g transform="translate(0,${f1(dy)})">${content}</g></g>`;
  });
  return s;
}
// count-up number with easing
const countTo = (v0, v1, p, fmt = v => Math.round(v).toLocaleString('nl-NL')) => fmt(lerp(v0, v1, E.out(cl(p))));
// soft blob background shape (organic but clean, slowly breathing)
function blob(cx, cy, r, col, t = 0, seed = 1, op = 1) {
  const n = 8, pts = [];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, rr = r * (1 + .06 * Math.sin(t * .8 + seed * 3 + i * 1.7)); pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
  let d = '';
  for (let i = 0; i < n; i++) { const p0 = pts[i], p1 = pts[(i + 1) % n], m = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2]; d += (i ? ' Q' : `M${f1((pts[n - 1][0] + p0[0]) / 2)},${f1((pts[n - 1][1] + p0[1]) / 2)} Q`) + `${f1(p0[0])},${f1(p0[1])} ${f1(m[0])},${f1(m[1])}`; }
  return `<path d="${d}Z" fill="${col}" opacity="${op}"/>`;
}
// filters used by the kit (put once per frame)
const MG_DEFS = `<filter id="blur12" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="12"/></filter><filter id="blur6" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>`;
// transition: brand panel with rounded edges slides across; scene swaps while the frame is covered
function panelWipe(t, t0, d, A, B, col) {
  const { W, H } = STAGE, p = cl((t - t0) / d), R = 160;
  if (p <= 0) return A(t); if (p >= 1) return B(t);
  const xl = p < .5 ? lerp(W + 40, -R - 40, E.io(p / .5)) : -R - 40;
  const xr = p < .5 ? W + 3 * R : lerp(W + R + 40, -R - 40, E.io((p - .5) / .5));
  return (p < .5 ? A(t) : B(t)) + rect(xl, -R, xr - xl, H + 2 * R, R, col);
}
// circle grows from a point to fill the frame in colour, next scene revealed inside a second circle
function circleWipe(t, t0, d, A, B, cx, cy, col) {
  const { W, H } = STAGE, p = cl((t - t0) / d), R = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 40;
  const r1 = R * E.io(cl(p / .62)), r2 = R * E.io(cl((p - .38) / .62));
  if (p <= 0) return A(t); if (p >= 1) return B(t);
  const id = uid('cw');
  return A(t) + circ(cx, cy, r1, col) + (r2 > 0 ? `<clipPath id="${id}"><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r2)}"/></clipPath><g clip-path="url(#${id})">${B(t)}</g>` : '');
}
if (!E.inOut4) E.inOut4 = x => x < .5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
