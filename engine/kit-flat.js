// Style kit: "Brand-tinted Flat" (Yum Yum level). Every object is drawn in the brand palette,
// shaded with a halftone pattern, no outlines. Origins are documented per object.
const FAM = { sans: 'Sans', slab: 'Slab', hand: 'Hand' };
const tf = (x, y, s, size, fill, weight = 600, anchor = 'start', fam = 'Sans', extra = '') =>
  `<text x="${f1(x)}" y="${f1(y)}" font-family="${fam}" font-size="${f1(size)}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" ${extra}>${esc(s)}</text>`;
function twF(str, size, weight, fam) { _cv.font = `${weight} ${size}px ${fam}`; return _cv.measureText(str).width; }
const poly = (pts, fill, extra = '') => `<polygon points="${pts.map(p => f1(p[0]) + ',' + f1(p[1])).join(' ')}" fill="${fill}" ${extra}/>`;
const pth = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;

// palette derived from the brand (brand-tinted world)
function flatPalette(T) {
  const b = T.primary, o = T.accent;
  return {
    blue: b, blueD: mix(b, '#0B2545', .25), blueDD: mix(b, '#0B2545', .55), navy: mix(b, '#0B1B33', .7),
    sky: mix(b, '#ffffff', .91), sky2: mix(b, '#ffffff', .83), sky3: mix(b, '#ffffff', .7), sky4: mix(b, '#ffffff', .55),
    orange: o, orangeL: mix(o, '#ffffff', .3), orangeXL: mix(o, '#ffffff', .82), cream: '#FFF9EC', white: '#ffffff',
    ink: T.ink, muted: mix(T.ink, '#ffffff', .45), green: (T.extra && T.extra.cta) || '#1F9D55',
    kraft: '#E8BD84', kraftL: '#F2D3A6', kraftD: '#D4A466', kraftDD: '#B98646', kraftIn: '#8C5E2E',
    skin: ['#F3C9A8', '#E0AA84', '#B97B55', '#8A5636', '#5E3A24'], hair: ['#2A1E16', '#5B3A22', '#C9904B', '#16171C', '#8C4A2B'],
  };
}
const HT_DEFS = c => `<pattern id="ht" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="4.5" cy="4.5" r="1.7" fill="${c.navy}"/></pattern>` +
  `<pattern id="htw" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="4.5" cy="4.5" r="1.5" fill="#ffffff"/></pattern>` +
  `<filter id="sh2" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="${c.navy}" flood-opacity=".16"/></filter>`;
const shade = (pts, op = .16) => poly(pts, 'url(#ht)', `opacity="${op}"`);

// handwritten label, written on left→right
function hand(x, y, str, size, col, p = 1, rot = -3, anchor = 'start') {
  if (p <= 0) return '';
  const w = twF(str, size, 700, 'Hand') + 20, id = uid('hw'), x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  return `<clipPath id="${id}"><rect x="${f1(x0 - 10)}" y="${f1(y - size * 1.2)}" width="${f1(w * cl(p) + 10)}" height="${f1(size * 1.8)}"/></clipPath>` +
    g(`rotate(${rot} ${f1(x)} ${f1(y)})`, tf(x, y, str, size, col, 700, anchor, 'Hand', `clip-path="url(#${id})"`));
}
// hand-drawn arrow (curved, with head), drawn on
function arrowHand(x1, y1, x2, y2, bend, col, p, w = 5) {
  if (p <= 0) return '';
  const mx = (x1 + x2) / 2 - (y2 - y1) * bend, my = (y1 + y2) / 2 + (x2 - x1) * bend;
  const L = Math.hypot(x2 - x1, y2 - y1) * 1.25, a = Math.atan2(y2 - my, x2 - mx);
  let s = `<path d="M${f1(x1)},${f1(y1)} Q${f1(mx)},${f1(my)} ${f1(x2)},${f1(y2)}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${f1(L)}" stroke-dashoffset="${f1(L * (1 - cl(p / .8)))}"/>`;
  const hp = cl((p - .75) / .25);
  if (hp > 0) { const h = 18 * hp; s += `<path d="M${f1(x2 - Math.cos(a - .5) * h)},${f1(y2 - Math.sin(a - .5) * h)} L${f1(x2)},${f1(y2)} L${f1(x2 - Math.cos(a + .5) * h)},${f1(y2 - Math.sin(a + .5) * h)}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`; }
  return s;
}
// dashed route line (the connector through the film)
function route(d, col, p = 1, w = 9, len = 4000) {
  const id = uid('rt');
  return `<clipPath id="${id}"><path d="${d}" fill="none" stroke="#000" stroke-width="${w + 8}" stroke-dasharray="${len}" stroke-dashoffset="${f1(len * (1 - cl(p)))}"/></clipPath>` +
    `<g clip-path="url(#${id})"><path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="2 22"/></g>`;
}

// PARCEL — origin: bottom-centre of the front face. opts: open 0..1, squash -1..1, smile 0..1, label 0..1
function parcel(c, x, y, s = 1, o = {}) {
  const sq = o.squash || 0, op = o.open || 0, sm = o.smile == null ? 1 : o.smile;
  let p = '';
  p += `<ellipse cx="40" cy="6" rx="${f1(170 * (1 + sq * .1))}" ry="22" fill="${c.navy}" opacity=".13"/>`;
  p += poly([[110, 0], [110, -160], [180, -208], [180, -48]], c.kraftD) + shade([[110, 0], [110, -160], [180, -208], [180, -48]], .2);
  p += rect(-110, -160, 220, 160, 4, c.kraft);
  p += rect(-110, -160, 220, 14, 0, c.kraftL, 'opacity=".55"');
  if (op <= 0) {
    p += poly([[-110, -160], [110, -160], [180, -208], [-40, -208]], c.kraftL);
    p += poly([[-16, -160], [16, -160], [86, -208], [54, -208]], c.blue);
  } else {
    p += poly([[-110, -160], [110, -160], [180, -208], [-40, -208]], c.kraftIn);
    p += poly([[-40, -208], [180, -208], [180 + 6 * op, -208 - 70 * op], [-40 + 6 * op, -208 - 70 * op]], c.kraftD);
    p += poly([[-110, -160], [-40, -208], [-40 - 64 * op, -208 - 26 * op], [-110 - 64 * op, -160 - 26 * op]], c.kraft);
    p += poly([[110, -160], [180, -208], [180 + 60 * op, -208 - 22 * op], [110 + 60 * op, -160 - 22 * op]], c.kraftD);
  }
  p += rect(-16, -160, 32, op > 0 ? 18 : 64, 0, c.blue);
  if (op > 0) p += poly([[-110, -160], [110, -160], [116, -160 - 74 * op], [-104, -160 - 74 * op]], c.kraftL) + rect(-16 + 3 * op, -160 - 74 * op, 32, 46 * op, 0, c.blue);
  // smile sticker (the brand's own smile)
  p += circ(-58, -78, 31, c.orange) + `<path d="M-76,${f1(-84 + 2 * (1 - sm))} Q-58,${f1(-84 + 20 * sm)} -40,${f1(-84 + 2 * (1 - sm))}" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round"/>`;
  if (o.label > 0) {
    const L = cl(o.label);
    p += g(`translate(48,-92) rotate(${f1(-5 + 5 * L)}) scale(${f4(L)})`, rect(-38, -48, 76, 96, 5, '#fff') + rect(-38, -48, 76, 18, 4, c.blue) + [0, 1, 2].map(i => rect(-28, -18 + i * 22, 12, 12, 3, c.green) + rect(-10, -14 + i * 22, 36, 5, 2, c.sky4)).join(''));
  }
  const k = `scale(${f4(s * (1 + .14 * sq))},${f4(s * (1 - .14 * sq))})`;
  return g(`translate(${f1(x)},${f1(y)}) ${k}`, p);
}

// VAN — origin: ground under the middle; dir 1 = facing right
function van(c, T, x, y, s = 1, dir = 1, t = 0, o = {}) {
  const bob = o.moving ? Math.sin(t * 22) * 1.6 : 0;
  let v = `<ellipse cx="0" cy="4" rx="190" ry="18" fill="${c.navy}" opacity=".14"/>`;
  let b = rect(-175, -168, 250, 138, 16, c.blue) + pth('M70,-168 L112,-168 Q126,-168 134,-154 L170,-96 Q176,-86 176,-74 L176,-44 Q176,-30 162,-30 L70,-30 Z', c.blue);
  b += rect(-175, -62, 351, 32, 10, c.blueD);
  b += pth('M84,-154 L112,-154 Q118,-154 122,-148 L152,-100 L84,-100 Z', c.sky3) + pth('M86,-152 L100,-152 L96,-104 L86,-104 Z', '#fff', 'opacity=".5"');
  b += rect(-160, -158, 220, 8, 4, c.sky3, 'opacity=".35"');
  if (T.logo) b += g(`translate(-52,0) scale(${dir},1) translate(52,0)`, logo(T, -52, -105, 74, 'middle'));
  b += rect(160, -84, 16, 12, 4, '#FFE7A3');
  v += g(`translate(0,${f1(bob)})`, b);
  for (const wx of [-108, 104]) v += circ(wx, -28, 30, '#1C2333') + circ(wx, -28, 12, c.sky3) + (o.moving ? `<path d="M${wx - 8},-28 L${wx + 8},-28" stroke="${c.sky4}" stroke-width="3" transform="rotate(${f1(t * 900 % 360)} ${wx} -28)"/>` : '');
  return g(`translate(${f1(x)},${f1(y)}) scale(${f4(s * dir)},${f4(s)})`, v);
}

// HUB building, 2.5D — origin: bottom-left of the facade. doorOpen 0..1 opens the middle dock
function hub(c, T, x, y, s = 1, doorOpen = 0) {
  let h = '';
  h += poly([[760, 0], [760, -330], [880, -400], [880, -70]], c.sky3) + shade([[760, 0], [760, -330], [880, -400], [880, -70]], .22);
  h += poly([[0, -330], [760, -330], [880, -400], [120, -400]], c.blueDD);
  h += rect(0, -330, 760, 330, 0, '#F6FAFE');
  h += rect(0, -330, 760, 64, 0, c.blue) + rect(0, -270, 760, 6, 0, c.blueD);
  for (let i = 0; i < 9; i++) h += rect(40 + i * 78, -238, 46, 34, 4, c.sky2);
  [120, 320, 520].forEach((dx, i) => {
    h += rect(dx, -176, 150, 176, 4, c.sky2);
    const open = i === 1 ? doorOpen : 0;
    if (open > 0) h += rect(dx + 6, -170, 138, 170, 2, c.navy) + rect(dx + 6, -170, 138, 170 * (1 - open), 2, c.sky3);
    else for (let k = 0; k < 8; k++) h += rect(dx + 6, -170 + k * 21, 138, 3, 1, c.sky4, 'opacity=".55"');
  });
  if (T.logo) h += logo(T, 690, -300, 92, 'middle');
  return g(`translate(${f1(x)},${f1(y)}) scale(${f4(s)})`, h);
}

// AVATAR bust — origin: bottom-centre of the shoulders. i picks skin/hair. you=true → orange shirt
function avatar(c, x, y, s = 1, i = 0, o = {}) {
  const skin = c.skin[i % c.skin.length], hair = c.hair[(i * 3 + 1) % c.hair.length], shirt = o.you ? c.orange : (i % 2 ? c.blue : c.blueD);
  let a = pth('M-62,0 Q-62,-62 0,-66 Q62,-62 62,0 Z', shirt) + pth('M-16,-64 L0,-46 L16,-64 Z', '#fff', 'opacity=".9"');
  a += rect(-11, -80, 22, 20, 6, mix(skin, '#000', .08));
  a += circ(0, -112, 36, skin);
  const style = i % 4;
  if (style === 0) a += pth('M-37,-112 Q-38,-152 0,-152 Q38,-152 37,-112 Q30,-134 0,-134 Q-22,-134 -37,-112Z', hair);
  if (style === 1) a += pth('M-38,-104 Q-44,-156 0,-152 Q44,-156 38,-104 L38,-82 Q30,-118 22,-128 Q-10,-122 -30,-128 Q-36,-118 -38,-82Z', hair);
  if (style === 2) a += circ(0, -128, 30, hair) + circ(-26, -110, 14, hair) + circ(26, -110, 14, hair) + circ(0, -112, 30, skin);
  if (style === 3) a += pth('M-36,-116 Q-30,-150 4,-150 Q34,-148 37,-118 Q20,-128 -4,-130 Q-24,-128 -36,-116Z', hair) + circ(30, -146, 13, hair);
  a += circ(-12, -110, 3.6, c.ink) + circ(12, -110, 3.6, c.ink) + `<path d="M-8,-96 Q0,-90 8,-96" fill="none" stroke="${c.ink}" stroke-width="3" stroke-linecap="round"/>`;
  if (o.cap) a += pth('M-37,-124 Q-34,-152 0,-152 Q34,-152 37,-124 Z', c.orange) + rect(-4, -124, 52, 9, 4, c.orange);
  return g(`translate(${f1(x)},${f1(y)}) scale(${f4(s)})`, a);
}
// avatar in a round frame (for networks / teams)
function avatarDisc(c, x, y, r, i, o = {}) {
  const id = uid('ad');
  return `<clipPath id="${id}"><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}"/></clipPath>` + circ(x, y, r + (o.ring ? 7 : 4), o.ring || '#fff') +
    `<g clip-path="url(#${id})">${circ(x, y, r, o.bg || c.sky2)}${avatar(c, x, y + r * 1.02, r / 92, i, o)}</g>`;
}

// tilted card (skewed perspective, like Yum Yum UI cards) — origin: centre
function skewCard(x, y, w, h, fill, content, skew = -8, rot = 0) {
  return g(`translate(${f1(x)},${f1(y)}) rotate(${rot}) skewY(${skew})`, rect(-w / 2, -h / 2, w, h, 18, fill, 'filter="url(#sh2)"') + content);
}
// speech bubble with three dots — origin: tail tip
function bubble(c, x, y, s, col, t) {
  let b = pth('M0,0 L10,-24 L-26,-24 Q-50,-24 -50,-48 L-50,-70 Q-50,-94 -26,-94 L46,-94 Q70,-94 70,-70 L70,-48 Q70,-24 46,-24 L22,-24 Z', col);
  for (let i = 0; i < 3; i++) b += circ(-16 + i * 22, -59, 6, '#fff', `opacity="${f1(.55 + .45 * Math.max(0, Math.sin(t * 9 - i * .8)))}"`);
  return g(`translate(${f1(x)},${f1(y)}) scale(${f4(s)})`, b);
}
// LAPTOP 2.5D — origin: front-centre of the base; screen(w,h) returns svg for the screen
function laptop(c, x, y, s, screen) {
  let l = poly([[-230, 0], [230, 0], [200, -40], [-200, -40]], c.sky3) + rect(-60, -10, 120, 6, 3, c.sky4);
  l += rect(-196, -330, 392, 286, 16, c.navy) + rect(-182, -316, 364, 258, 8, '#fff');
  l += g('translate(-182,-316)', screen(364, 258));
  return g(`translate(${f1(x)},${f1(y)}) scale(${f4(s)})`, l);
}
// LABEL PRINTER — origin: bottom-centre. p = how far the label is out (0..1)
function printer(c, x, y, s, labelSvg, p) {
  let d = `<ellipse cx="0" cy="6" rx="170" ry="16" fill="${c.navy}" opacity=".14"/>`;
  const id = uid('pc');
  d += `<clipPath id="${id}"><rect x="-400" y="-2000" width="800" height="${2000 - 158}"/></clipPath><g clip-path="url(#${id})">` + g(`translate(0,${f1(-150 - 310 * E.out(cl(p)))})`, labelSvg) + '</g>';
  d += rect(-150, -170, 300, 170, 26, c.navy) + rect(-150, -170, 300, 40, 20, c.blueDD) + rect(-110, -160, 220, 14, 7, '#0B1220');
  d += circ(100, -70, 16, c.green) + rect(-110, -88, 120, 10, 5, c.blueD) + rect(-110, -62, 80, 10, 5, c.blueD);
  return g(`translate(${f1(x)},${f1(y)}) scale(${f4(s)})`, d);
}
// COIN STACK — origin: bottom-centre
function coins(c, x, y, s, n, p) {
  let o = '';
  for (let i = 0; i < n; i++) { const q = cl(p * n - i); if (q <= 0) break; const yy = -i * 22 - (1 - E.out(q)) * 60; o += g(`translate(0,${f1(yy)})`, `<ellipse cx="0" cy="0" rx="64" ry="20" fill="#E0A21E"/><rect x="-64" y="-14" width="128" height="14" fill="#E0A21E"/><ellipse cx="0" cy="-14" rx="64" ry="20" fill="#F7C548"/><ellipse cx="0" cy="-14" rx="40" ry="11" fill="none" stroke="#E0A21E" stroke-width="4"/>`, cl(q * 3)); }
  return g(`translate(${f1(x)},${f1(y)}) scale(${f4(s)})`, o);
}
// CALENDAR page — origin: centre
function calendar(c, x, y, s, num, rot = 0) {
  return g(`translate(${f1(x)},${f1(y)}) rotate(${rot}) scale(${f4(s)})`, rect(-80, -78, 160, 160, 20, '#fff', 'filter="url(#sh2)"') + rect(-80, -78, 160, 48, 18, c.orange) + rect(-80, -48, 160, 18, 0, c.orange) +
    rect(-46, -92, 12, 30, 6, c.navy) + rect(34, -92, 12, 30, 6, c.navy) + tf(0, 50, num, 72, c.ink, 800, 'middle', 'Slab'));
}
// PRICE TAG — origin: hole
function priceTag(c, x, y, s, label, rot = -12) {
  return g(`translate(${f1(x)},${f1(y)}) rotate(${rot}) scale(${f4(s)})`, pth('M0,-40 L130,-40 Q150,-40 150,-20 L150,20 Q150,40 130,40 L0,40 L-40,0 Z', c.blue) + circ(-12, 0, 9, '#fff') + tf(62, 15, label, 42, '#fff', 800, 'middle', 'Slab'));
}
// GROWTH STEPS with arrow — origin: bottom-left
function steps(c, x, y, s, p) {
  let o = '';
  for (let i = 0; i < 4; i++) { const q = cl(p * 4 - i); o += rect(i * 46, -40 - i * 34, 46, 40 + i * 34, 4, i === 3 ? c.orange : c.sky4, `opacity="${f1(q)}"`); }
  o += arrowHand(-10, -40, 190, -190, -.18, c.blueD, cl((p - .4) / .6), 7);
  return g(`translate(${f1(x)},${f1(y)}) scale(${f4(s)})`, o);
}
// PHONE held by a hand — origin: centre of the phone. screen(w,h) draws the screen
function phoneInHand(c, x, y, s, screen, thumb = { x: 120, y: 330, press: 0 }, sleeve) {
  let o = '';
  const skin = c.skin[1], skinD = mix(c.skin[1], '#7a4a2e', .25);
  o += pth('M60,560 L250,560 L230,330 Q215,280 160,280 L40,300 Z', sleeve || c.orange);
  o += pth('M-120,250 Q-190,300 -180,420 Q-150,520 -20,540 L170,540 Q230,420 180,300 Q150,250 80,250 Z', skin);
  o += rect(-170, -360, 340, 720, 46, c.navy) + rect(-156, -346, 312, 692, 34, '#fff');
  o += g('translate(-156,-346)', screen(312, 692));
  o += rect(-40, -336, 80, 16, 8, c.navy);
  for (let i = 0; i < 4; i++) o += rect(-196, 80 + i * 56, 54, 46, 23, i % 2 ? skin : mix(skin, '#fff', .06)) + rect(-196, 80 + i * 56 + 30, 40, 8, 4, skinD, 'opacity=".35"');
  const tx = thumb.x, ty = thumb.y;
  o += `<path d="M175,430 Q${f1(tx + 70)},${f1(ty + 70)} ${f1(tx)},${f1(ty)}" fill="none" stroke="${skin}" stroke-width="60" stroke-linecap="round"/>` + `<ellipse cx="${f1(tx - 2)}" cy="${f1(ty - 6)}" rx="16" ry="12" fill="#fff" opacity=".35"/>`;
  return g(`translate(${f1(x)},${f1(y)}) scale(${f4(s)})`, o);
}
// CONVEYOR — origin: left end of the belt top. w = length; t moves the belt
function conveyor(c, x, y, w, t) {
  let o = rect(0, 0, w, 34, 17, c.navy) + rect(6, 6, w - 12, 10, 5, c.blueDD);
  const off = (t * 90) % 60;
  for (let i = -1; i < w / 60; i++) o += circ(30 + i * 60 + off, 17, 8, c.blueD);
  for (let i = 0; i < Math.floor(w / 300); i++) o += rect(40 + i * 300, 34, 18, 70, 4, c.sky4);
  return g(`translate(${f1(x)},${f1(y)})`, o);
}
function sparkleBurst(x, y, t0, t, col1, col2, n = 6, R = 120) {
  const p = cl((t - t0) / .7); if (p <= 0 || p >= 1) return '';
  let o = '';
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + .3, r = R * E.out(p); o += sparkle(x + Math.cos(a) * r, y + Math.sin(a) * r * .8, 16 * Math.sin(p * Math.PI), i % 2 ? col1 : col2, t, i); }
  return o;
}
