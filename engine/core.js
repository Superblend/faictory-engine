// FAiCTORY engine — core drawing library.
// Every video is a pure function render(t) -> SVG string. No state between frames,
// so any frame can be rendered by any worker in any order.

// ---------- math / easing ----------
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, p) => a + (b - a) * p;
const E = {
  lin: p => p,
  out: p => 1 - Math.pow(1 - p, 3),
  out5: p => 1 - Math.pow(1 - p, 5),
  in: p => p * p * p,
  io: p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2,
  back: p => { const c1 = 1.70158 * 1.15, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); },
};
const P = (t, s, d, e = 'out') => E[e](cl((t - s) / d));      // 0→1 progress with easing
const pop = (t, s, d = .45) => E.back(cl((t - s) / d));          // overshoot pop-in
const f1 = n => Math.round(n * 100) / 100;
const f4 = n => Math.round(n * 1e4) / 1e4;   // scales need 4 decimals: 0.01 steps jump ~10px on a full frame
const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
let _uid = 0; const uid = p => p + (_uid++);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---------- svg primitives ----------
const g = (tr, c, op = 1, extra = '') => `<g${tr ? ` transform="${tr}"` : ''}${op < 1 ? ` opacity="${f1(cl(op))}"` : ''} ${extra}>${c}</g>`;
const rect = (x, y, w, h, r, fill, extra = '') => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(Math.max(0, w))}" height="${f1(Math.max(0, h))}" rx="${f1(r)}" fill="${fill}" ${extra}/>`;
const circ = (x, y, r, fill, extra = '') => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(Math.max(0, r))}" fill="${fill}" ${extra}/>`;
const FONT = { fam: 'Brand' };
const txt = (x, y, s, size, fill, weight = 600, anchor = 'start', extra = '') =>
  `<text x="${f1(x)}" y="${f1(y)}" font-family="${FONT.fam}" font-size="${f1(size)}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" ${extra}>${esc(s)}</text>`;
const tr = (x, y, s = 1, r = 0) => `translate(${f1(x)},${f1(y)})${r ? ` rotate(${f1(r)})` : ''}${s !== 1 ? ` scale(${f4(s)})` : ''}`;

// ---------- text measuring + wrapping ----------
const _cv = document.createElement('canvas').getContext('2d');
function tw(str, size, weight = 600) { _cv.font = `${weight} ${size}px ${FONT.fam}`; return _cv.measureText(str).width; }
function wrap(str, size, maxW, weight = 600) {
  const words = String(str).split(/\s+/), out = []; let line = '';
  for (const w of words) { const test = line ? line + ' ' + w : w; if (tw(test, size, weight) > maxW && line) { out.push(line); line = w; } else line = test; }
  if (line) out.push(line); return out;
}
// shrink until the text fits in maxLines
function fitText(str, size, maxW, maxLines, weight = 700) {
  let s = size, lines = wrap(str, s, maxW, weight);
  const over = () => lines.length > maxLines || lines.some(l => tw(l, s, weight) > maxW);
  while (over() && s > size * .4) { s *= .93; lines = wrap(str, s, maxW, weight); }
  return { size: s, lines };
}
// kinetic headline: words rise in one by one
function kinetic(x, y, str, size, maxW, col, t, t0, opts = {}) {
  const { lines, size: s } = fitText(str, size, maxW, opts.maxLines || 3, opts.weight || 700);
  const lh = s * 1.15, anchor = opts.anchor || 'start'; let out = '', k = 0;
  lines.forEach((ln, li) => {
    const words = ln.split(' '); const full = tw(ln, s, opts.weight || 700);
    let cx = anchor === 'middle' ? x - full / 2 : x;
    words.forEach(w => {
      const p = P(t, t0 + k * (opts.stagger || .07), .5, 'out5'); k++;
      if (p > 0) out += g(`translate(0,${f1((1 - p) * s * .6)})`, txt(cx, y + li * lh, w, s, (opts.hl && opts.hl.includes(w.replace(/[.,!?]/g, ''))) ? opts.hlCol : col, opts.weight || 700), p);
      cx += tw(w + ' ', s, opts.weight || 700);
    });
  });
  return { svg: out, h: lines.length * lh, size: s, lines };
}

// ---------- shapes in the house style (slightly hand-made, soft shadow) ----------
function card(x, y, w, h, r, fill, seed = 1, shadow = true) {
  const j = k => (hash(seed * 31 + k) - .5) * 3;
  const d = `M${x + r + j(1)},${y + j(2)} L${x + w - r + j(3)},${y + j(4)} Q${x + w},${y} ${x + w + j(5)},${y + r} L${x + w + j(6)},${y + h - r} Q${x + w},${y + h} ${x + w - r},${y + h + j(7)} L${x + r},${y + h + j(8)} Q${x},${y + h} ${x + j(9)},${y + h - r} L${x + j(10)},${y + r} Q${x},${y} ${x + r + j(1)},${y + j(2)}Z`;
  return (shadow ? `<path d="${d}" transform="translate(6,10)" fill="#000" opacity=".08"/>` : '') + `<path d="${d}" fill="${fill}"/>`;
}
function sparkle(x, y, s, col, t = 0, seed = 1) {
  const k = s * (1 + Math.sin(t * 3 + seed) * .12);
  return g(tr(x, y, 1, hash(seed) * 30), `<path d="M0,${-k} C${f1(k * .12)},${f1(-k * .14)} ${f1(k * .14)},${f1(-k * .12)} ${k},0 C${f1(k * .14)},${f1(k * .12)} ${f1(k * .12)},${f1(k * .14)} 0,${k} C${f1(-k * .12)},${f1(k * .14)} ${f1(-k * .14)},${f1(k * .12)} ${-k},0 C${f1(-k * .14)},${f1(-k * .12)} ${f1(-k * .12)},${f1(-k * .14)} 0,${-k}Z" fill="${col}"/>`);
}
function drawCheck(x, y, s, p, col, w = 5.5) {
  const L = 46 * s;
  return `<path d="M${x - 14 * s},${y + s} C${x - 9 * s},${y + 5 * s} ${x - 6 * s},${y + 9 * s} ${x - 3 * s},${y + 13 * s} C${x + 4 * s},${y + 2 * s} ${x + 10 * s},${y - 7 * s} ${x + 18 * s},${y - 14 * s}" fill="none" stroke="${col}" stroke-width="${f1(w * s)}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${f1(L)}" stroke-dashoffset="${f1(L * (1 - p))}"/>`;
}
function underline(x, y, w, p, col, sw = 10) { // hand-drawn marker swoosh
  const L = w * 1.1;
  return `<path d="M${x},${y} C${x + w * .3},${y + 8} ${x + w * .7},${y - 6} ${x + w},${y + 2}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${f1(L)}" stroke-dashoffset="${f1(L * (1 - p))}"/>`;
}
function dotGrid(W, H, col, op = .08, step = 56) {
  const id = uid('dg');
  return `<pattern id="${id}" width="${step}" height="${step}" patternUnits="userSpaceOnUse"><circle cx="${step / 2}" cy="${step / 2}" r="2.4" fill="${col}"/></pattern><rect x="-400" y="-400" width="${W + 800}" height="${H + 800}" fill="url(#${id})" opacity="${op}"/>`;
}
function cursor(x, y, s = 1, col = '#1A1B3A', press = false) {
  return g(tr(x, y, s * (press ? .88 : 1), -18), `<path d="M0,0 L0,38 L10,29 L17,44 L24,41 L17,26 L30,26 Z" fill="${col}" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>`);
}

// ---------- line icons (one stroke style, recolourable) ----------
function icon(name, s = 1, col = '#fff', sw = 4) {
  const st = `fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"`;
  const I = {
    brief: `<rect x="-16" y="-9" width="32" height="22" rx="4" ${st}/><path d="M-6,-9 L-6,-14 L6,-14 L6,-9 M-16,1 L16,1" ${st}/>`,
    coin: `<circle cx="0" cy="0" r="15" ${st}/><path d="M5,-7 C2,-10 -6,-10 -6,-4 C-6,2 6,0 6,5 C6,10 -3,11 -6,7 M0,-13 L0,13" ${st}/>`,
    people: `<circle cx="-7" cy="-6" r="6" ${st}/><circle cx="9" cy="-4" r="5" ${st}/><path d="M-18,13 C-17,3 3,3 4,13 M6,12 C7,5 18,5 19,12" ${st}/>`,
    check: `<path d="M-9,1 L-3,7 L10,-7" ${st}/>`,
    mail: `<rect x="-16" y="-11" width="32" height="22" rx="4" ${st}/><path d="M-14,-8 L0,3 L14,-8" ${st}/>`,
    chat: `<path d="M-15,-11 L15,-11 Q18,-11 18,-8 L18,6 Q18,9 15,9 L-2,9 L-10,16 L-10,9 L-15,9 Q-18,9 -18,6 L-18,-8 Q-18,-11 -15,-11Z" ${st}/>`,
    building: `<rect x="-12" y="-15" width="24" height="30" rx="3" ${st}/><path d="M-5,-7 L-3,-7 M3,-7 L5,-7 M-5,1 L-3,1 M3,1 L5,1 M-2,15 L-2,9 L2,9 L2,15" ${st}/>`,
    cal: `<rect x="-15" y="-12" width="30" height="27" rx="4" ${st}/><path d="M-15,-3 L15,-3 M-7,-17 L-7,-9 M7,-17 L7,-9" ${st}/>`,
    clock: `<circle cx="0" cy="0" r="15" ${st}/><path d="M0,-8 L0,0 L6,4" ${st}/>`,
    pin: `<path d="M0,16 C-8,6 -13,0 -13,-5 A13,13 0 0 1 13,-5 C13,0 8,6 0,16Z" ${st}/><circle cx="0" cy="-5" r="4.5" ${st}/>`,
    chart: `<path d="M-14,14 L-14,2 M-4,14 L-4,-8 M6,14 L6,-2 M16,14 L16,-14" ${st}/>`,
    heart: `<path d="M0,13 C-14,3 -17,-4 -14,-9 C-11,-14 -4,-14 0,-8 C4,-14 11,-14 14,-9 C17,-4 14,3 0,13Z" ${st}/>`,
    grad: `<path d="M-18,-3 L0,-11 L18,-3 L0,5Z M-10,1 L-10,9 C-4,13 4,13 10,9 L10,1 M18,-3 L18,7" ${st}/>`,
    rocket: `<path d="M0,-17 C8,-10 9,0 6,9 L-6,9 C-9,0 -8,-10 0,-17Z M-6,3 L-12,9 L-12,14 L-6,11 M6,3 L12,9 L12,14 L6,11 M-3,13 L0,18 L3,13" ${st}/><circle cx="0" cy="-4" r="3" ${st}/>`,
    gear: `<circle cx="0" cy="0" r="6" ${st}/><circle cx="0" cy="0" r="12" ${st}/><path d="${[0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = i * Math.PI / 4; return `M${f1(Math.cos(a) * 12)},${f1(Math.sin(a) * 12)} L${f1(Math.cos(a) * 17)},${f1(Math.sin(a) * 17)}`; }).join(' ')}" ${st}/>`,
    star: `<path d="M0,-15 L4.5,-5 L15,-4.6 L7,2.4 L9.4,13 L0,7 L-9.4,13 L-7,2.4 L-15,-4.6 L-4.5,-5Z" ${st}/>`,
    bike: `<circle cx="-10" cy="6" r="7" ${st}/><circle cx="10" cy="6" r="7" ${st}/><path d="M-10,6 L-3,-6 L6,-6 L10,6 M-3,-6 L1,6 L6,-6 M-6,-10 L0,-10" ${st}/>`,
    laptop: `<rect x="-13" y="-11" width="26" height="17" rx="2" ${st}/><path d="M-18,10 L18,10" ${st}/>`,
    truck: `<path d="M-17,-8 L4,-8 L4,8 L-17,8Z M4,-3 L12,-3 L17,3 L17,8 L4,8" ${st}/><circle cx="-10" cy="10" r="3.5" ${st}/><circle cx="11" cy="10" r="3.5" ${st}/>`,
    link: `<path d="M-4,4 L4,-4 M-2,-8 L3,-13 Q9,-18 14,-13 Q19,-8 14,-3 L9,2 M2,8 L-3,13 Q-9,18 -14,13 Q-19,8 -14,3 L-9,-2" ${st}/>`,
    arrow: `<path d="M-12,0 L12,0 M4,-8 L12,0 L4,8" ${st}/>`,
  };
  return g(s !== 1 ? `scale(${f4(s)})` : '', I[name] || I.star);
}
const ICON_GUESS = [ // pick an icon from words in the text when the spec doesn't name one
  [/salar|pay|€|eur|loon|salaris|bonus/i, 'coin'], [/hour|uur|part|full|time|flex/i, 'clock'], [/home|remote|thuis|hybrid/i, 'laptop'],
  [/team|colleag|collega|people|mensen/i, 'people'], [/learn|train|course|opleid|grow|groei|develop/i, 'grad'], [/holiday|vacation|vakantie|leave|dagen/i, 'cal'],
  [/office|kantoor|locat|city|amsterdam|rotterdam|utrecht/i, 'pin'], [/bike|fiets|travel|reis|lease|car|auto/i, 'bike'], [/health|pension|pensioen|care|zorg/i, 'heart'],
  [/drive|deliver|truck|logist|transport|rijbewijs|license/i, 'truck'], [/custom|klant|client|service|chat|talk|commun/i, 'chat'], [/plan|organ|schedul|roost/i, 'cal'],
  [/data|report|analy|number|cijfer/i, 'chart'], [/tech|tool|system|softw|it\b/i, 'gear'], [/years?|jaar|experience|ervaring/i, 'star'], [/degree|mbo|hbo|wo\b|bachelor|diploma/i, 'grad'],
  [/start|grow|scale|innov/i, 'rocket'], [/email|mail/i, 'mail'],
];
const guessIcon = (s, fallback = 'star') => (ICON_GUESS.find(([re]) => re.test(s)) || [0, fallback])[1];

// ---------- camera ----------
// keys: [[t, scale, focusX, focusY], ...]; adds a gentle handheld drift
let STAGE = { W: 1920, H: 1080 };
function cam(fn, keys) {
  return t => {
    let k0 = keys[0], k1 = keys[keys.length - 1];
    for (let i = 0; i < keys.length - 1; i++) if (t >= keys[i][0] && t <= keys[i + 1][0]) { k0 = keys[i]; k1 = keys[i + 1]; break; }
    const p = t < keys[0][0] ? 0 : t > k1[0] ? 1 : (k1[0] > k0[0] ? E.io(cl((t - k0[0]) / (k1[0] - k0[0]))) : 1);
    const s = lerp(k0[1], k1[1], p), fx = lerp(k0[2], k1[2], p), fy = lerp(k0[3], k1[3], p);
    const hx = Math.sin(t * .37) * 5 + Math.sin(t * .91) * 2, hy = Math.cos(t * .31) * 4;
    return `<g transform="translate(${f1(STAGE.W / 2 + hx)},${f1(STAGE.H / 2 + hy)}) scale(${f4(s)}) translate(${f1(-fx)},${f1(-fy)})">${fn(t)}</g>`;
  };
}

// ---------- transitions (A, B are render functions of t) ----------
const TRANS = {
  // a brand-colour panel sweeps across, the next scene is behind it
  sweep(t, t0, d, A, B, col) {
    const { W, H } = STAGE, p = cl((t - t0) / d), a = E.io(cl(p / .55)), b = E.io(cl((p - .45) / .55));
    const x0 = lerp(W + 200, -200, a), x1 = lerp(W + 200, -W - 400, b);
    return (p < .5 ? A(t) : B(t)) + `<path d="M${f1(x1)},-50 L${f1(x0 + 200)},-50 L${f1(x0)},${H + 50} L${f1(x1 - 200)},${H + 50}Z" fill="${col}"/>`;
  },
  // push the camera through a point, the next scene opens in a circle from it
  zoom(t, t0, d, A, B, cx, cy) {
    const { W, H } = STAGE, p = cl((t - t0) / d), z = 1 + 3 * E.in(p);
    let s = g(`translate(${f1(cx)},${f1(cy)}) scale(${f4(z)}) translate(${f1(-cx)},${f1(-cy)})`, A(t));
    const wp = cl((p - .45) / .55); if (wp > 0) { const id = uid('zw'); s += `<clipPath id="${id}"><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(Math.hypot(W, H) * E.in(wp))}"/></clipPath><g clip-path="url(#${id})">${B(t)}</g>`; }
    return s;
  },
  // whip pan with motion blur bands
  whip(t, t0, d, A, B, dir = 1) {
    const { W } = STAGE, p = E.io(cl((t - t0) / d));
    return g(`translate(${f1(-dir * W * p)},0)`, A(t)) + g(`translate(${f1(dir * W * (1 - p))},0)`, B(t));
  },
  // iris closes onto an element and opens the next scene
  iris(t, t0, d, A, B, cx, cy) {
    const { W, H } = STAGE, p = cl((t - t0) / d), R = Math.hypot(W, H);
    const id = uid('ir'), r = p < .5 ? lerp(R, 0, E.in(p * 2)) : lerp(0, R, E.out((p - .5) * 2));
    return `<rect x="-50" y="-50" width="${W + 100}" height="${H + 100}" fill="#000"/><clipPath id="${id}"><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}"/></clipPath><g clip-path="url(#${id})">${p < .5 ? A(t) : B(t)}</g>`;
  },
};

// ---------- colour utils (derive a full palette from 1–3 brand colours) ----------
function hex2rgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function rgb2hex(r, g2, b) { return '#' + [r, g2, b].map(v => Math.round(cl(v, 0, 255)).toString(16).padStart(2, '0')).join(''); }
function mix(a, b, p) { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(lerp(A[0], B[0], p), lerp(A[1], B[1], p), lerp(A[2], B[2], p)); }
function lum(h) { const [r, g2, b] = hex2rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g2 + .0722 * b; }
function contrast(a, b) { const A = lum(a), B = lum(b); return (Math.max(A, B) + .05) / (Math.min(A, B) + .05); }
const onColor = bg => contrast(bg, '#ffffff') >= 3 ? '#ffffff' : '#141428';
