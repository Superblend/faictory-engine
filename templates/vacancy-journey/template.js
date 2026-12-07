// VACANCY-JOURNEY: "one parcel's day" — a film, not slides.
// Threads: the hero parcel (orange, blue band) and the viewer's ID badge ("jij" = POV). Shots are joined by
// motivated moves: whip back in time, push through the hub door, cut on motion, map line -> chart line, badge flip,
// drop onto the desk, push into the parcel that opens into the apply button.
//  A doorstep (clip)  B hub + badge + team (clip)  C morning screen + high-five (clip)  D van -> map -> laptop -> floor
//  E meeting room interview (clip) + phone  F badge back: profile  G desk flat-lay: offer  H parcel -> apply button
TEMPLATES['vacancy-journey'] = {
  async init(spec, T) {
    for (const [k, v] of Object.entries(spec.lotties || {})) await lotLoad(k, v.data, { recolor: v.recolor, hide: v.hide, tol: v.tol });
  },
  build(spec, T) {
    const d = spec.data, { W, H } = STAGE;
    const B = (spec.vo && spec.vo.beats) || [0, 4.4, 9.6, 15.6, 23.2, 29.2, 34.4, 43.4, 49.0];
    const dur = B[8];
    const ev = []; const sfx = (t, k, gain = .55) => ev.push({ t: +t.toFixed(3), k, g: gain });
    const raw = spec.script, caps = raw.map(x => typeof x === 'string' ? x : (x.caption || x.vo));
    const C = {
      blue: T.primary, blueD: mix(T.primary, '#002b55', .22), deep: '#0b2a4a', ink: T.extra.ink || T.ink, orange: T.accent, orangeD: mix(T.accent, '#5a1c00', .25), green: T.extra.cta || '#008A00',
      light: T.extra.background || mix(T.primary, '#fff', .94), sky: mix(T.primary, '#fff', .9), sky2: mix(T.primary, '#fff', .8), sky3: mix(T.primary, '#fff', .62),
      muted: mix(T.extra.ink || T.ink, '#fff', .45), line: mix(T.primary, '#fff', .86), floor: '#E3EEF8', wall: '#F4F8FC',
    };
    const S = 'Sans', HAND = 'Hand';
    const tw = (s, z, w = 800) => twF(s, z, w, S);
    // ---------- every on-screen text comes from the job data (fallbacks = the approved Coolblue v3 copy) ----------
    const BRAND = (spec.brand && spec.brand.name) || '';
    const cap1 = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
    const nums = s => (String(s || '').match(/\d[\d.]*/g) || []).map(x => +x.replace(/\./g, '')).filter(n => !isNaN(n));
    const BEN = d.benefits || [];
    const benOf = kind => BEN.find(b => b && b.kind === kind);
    const TXT = {
      chip: d.hookChip || ('Vacature' + (BRAND ? ' · ' + BRAND : '')),
      hook: d.hookText || 'Elk pakket met een glimlach?',
      you: (d.youLabel || 'jij').toUpperCase(),
      profile: d.profileTitle || 'Wie zoeken we?',
      morning: cap1(d.morningLabel || 'startoverleg'),
      admin: d.adminLabel || 'administratie & analyses',
      floor: d.floorLabel || 'meehelpen op de vloer',
      contact: (d.contactLabel || 'eerste aanspreekpunt').replace(/!*$/, '!'),
      van: (BRAND || 'coolblue').toLowerCase(),
      facts: (d.roleSub || [d.city || 'Almere', '40 uur', 'mbo'].join(' · ')).split('·').map(x => x.trim()).filter(Boolean).slice(0, 3),
      next: ((benOf('steps') || {}).sub || 'naar Teammanager Logistiek').replace(/^naar\s+/i, '').split(' '),
      pay: benOf('coins') || { title: '€3.500 – €4.200', sub: 'bruto per maand' },
      discount: benOf('tag'),
    };
    // hook: wrap into short lines, the highlight word in the accent colour
    const HOOK = (() => {
      const hl = d.hookHighlight || 'glimlach', q = /\?\s*$/.test(TXT.hook), words = TXT.hook.replace(/\?\s*$/, '').trim().split(/\s+/);
      const out = []; let cur = [];
      for (const w of words) { if (cur.length && (cur.join(' ') + ' ' + w).length > 11) { out.push(cur); cur = []; } cur.push(w); }
      if (cur.length) out.push(cur);
      let at = null;
      const lines = out.map((ws, li) => {
        const segs = []; let plain = [];
        ws.forEach((w, wi) => { const clean = w.replace(/[^\p{L}\p{N}-]/gu, '');
          if (at === null && clean.toLowerCase() === hl.toLowerCase()) { if (plain.length) segs.push([plain.join(' ') + ' ', C.ink]); at = { line: li, x: plain.length ? tw(plain.join(' ') + ' ', 108) : 0, w: tw(w, 108) }; segs.push([w, C.orange]); plain = []; }
          else plain.push(w); });
        if (plain.length) segs.push([(segs.length ? ' ' : '') + plain.join(' '), C.ink]);
        if (q && li === out.length - 1) segs.push(['?', C.ink]);
        return segs.length === 1 && segs[0][1] === C.ink ? segs[0][0] : segs;
      });
      return { lines, at };
    })();
    // ---------- camera: catmull-rom through keys [t, scale, x, y] (no stop-start), plus handheld drift ----------
    // camera: monotone cubic through keys [t, scale, x, y] — smooth velocity, never overshoots a hold
    function camPath(keys, t) {
      if (t <= keys[0][0]) return keys[0].slice(1);
      if (t >= keys[keys.length - 1][0]) return keys[keys.length - 1].slice(1);
      let i = 0; while (t > keys[i + 1][0]) i++;
      const h = keys[i + 1][0] - keys[i][0], u = (t - keys[i][0]) / h;
      return [1, 2, 3].map(j => {
        const sl = k => (keys[k + 1][j] - keys[k][j]) / (keys[k + 1][0] - keys[k][0]);
        const tan = k => { if (k === 0 || k === keys.length - 1) return 0; const a = sl(k - 1), b = sl(k); return a * b <= 0 ? 0 : 3 * (keys[k + 1][0] - keys[k - 1][0]) / ((2 * (keys[k + 1][0] - keys[k][0]) + (keys[k][0] - keys[k - 1][0])) / a + ((keys[k + 1][0] - keys[k][0]) + 2 * (keys[k][0] - keys[k - 1][0])) / b); };
        const m0 = tan(i) * h, m1 = tan(i + 1) * h, p0 = keys[i][j], p1 = keys[i + 1][j], u2 = u * u, u3 = u2 * u;
        return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * m1;
      });
    }
    const drift = t => [Math.sin(t * .37) * 3 + Math.sin(t * .91) * 1.2, Math.cos(t * .31) * 2.4];
    const blurX = (svg, amt) => { if (amt < .6) return svg; const id = uid('mb'); return `<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${f1(amt)} 0"/></filter><g filter="url(#${id})">${svg}</g>`; };
    const cam = (keys, t, svg) => {
      const [s, x, y] = camPath(keys, t), [hx, hy] = drift(t);
      const [s2, x2] = camPath(keys, t + 1 / 60), [s0, x0] = camPath(keys, t - 1 / 60);
      const v = Math.abs((x2 - x0) * 30 * s), blur = Math.min(26, v / 140); // screen px/s -> shutter-style blur
      return blurX(`<g transform="translate(${f1(W / 2 + hx)},${f1(H / 2 + hy)}) scale(${f4(s)}) translate(${f1(-x)},${f1(-y)})">${svg}</g>`, blur);
    };
    const clipAt = (key, tl, cx, cy, w, crop, p = 1) => p <= 0 ? '' : g(`translate(0,${f1((1 - p) * 50)})`, lotPlace(key, tl, cx, cy, w, { crop }), cl(p * 1.5));
    const shadow = (x, y, rx, op = .1) => `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(rx)}" ry="${f1(rx * .09)}" fill="${C.deep}" opacity="${op}"/>`;

    // ---------- props (clean flat shapes, one style) ----------
    function parcel(x, y, w, h, o = {}) { // bottom-centre anchored
      const lid = o.lid || 0, x0 = x - w / 2, y0 = y - h;
      let s = shadow(x, y + 4, w * .62, .12) + rect(x0, y0, w, h, w * .06, C.orange) + rect(x0, y0, w, h * .18, w * .06, C.orangeD, 'opacity=".35"');
      s += rect(x - w * .1, y0, w * .2, h, 0, C.blue);
      if (o.tag) s += o.tag;
      if (lid > 0) { // flaps open outward
        const fl = w * .5;
        s += g(`translate(${f1(x0)},${f1(y0)}) rotate(${f1(-lid * 115)})`, `<path d="M0,0 L${f1(fl)},0 L${f1(fl * .9)},${f1(-h * .16)} L${f1(fl * .1)},${f1(-h * .16)}Z" fill="${C.orangeD}" transform="scale(1,-1)"/>`);
        s += g(`translate(${f1(x0 + w)},${f1(y0)}) rotate(${f1(lid * 115)})`, `<path d="M0,0 L${f1(-fl)},0 L${f1(-fl * .9)},${f1(-h * .16)} L${f1(-fl * .1)},${f1(-h * .16)}Z" fill="${C.orangeD}" transform="scale(1,-1)"/>`);
      }
      return s;
    }
    function van(x, y, s2 = 1, o = {}) { // bottom-centre at wheels
      let v = shadow(0, 6, 300, .14) + rect(-300, -250, 430, 230, 30, '#fff') + `<path d="M130,-200 L215,-200 Q250,-200 268,-160 L300,-95 Q306,-80 306,-62 L306,-40 Q306,-20 286,-20 L130,-20 Z" fill="#fff"/>`;
      v += rect(-300, -110, 606, 26, 0, C.blue) + `<path d="M150,-188 L210,-188 Q232,-188 244,-162 L266,-118 L150,-118 Z" fill="${C.sky3}"/>`;
      v += tf(-90, -150, TXT.van, Math.min(54, 360 / Math.max(1, twF(TXT.van, 1, 800, S))), C.blue, 800, 'middle', S) + rect(-300, -32, 606, 14, 7, C.line);
      if (o.doors != null) v += rect(-300 + 215 * (1 - o.doors), -250, 215 * o.doors, 230, 0, mix('#fff', C.line, .4)) + rect(-85 - 0, -250, 0, 0, 0, '#fff');
      for (const wx of [-190, 200]) { const rot = (o.spin || 0) * 360; v += circ(wx, -20, 46, C.deep) + circ(wx, -20, 20, '#cfd8e3') + g(`translate(${wx},-20) rotate(${f1(rot)})`, rect(-3, -18, 6, 36, 3, C.deep)); }
      return g(`translate(${f1(x)},${f1(y)}) scale(${f4(s2)})`, v);
    }
    function idCard(x, y, rot, o = {}) { // hanging from a lanyard at (x, y-?)
      const fl = o.flip || 0, sx = Math.cos(fl * Math.PI), back = fl > .5;
      let c = rect(-170, 0, 340, 460, 30, '#fff') + rect(-170, 0, 340, 120, 30, C.blue) + rect(-170, 90, 340, 30, 0, C.blue) + rect(-40, 22, 80, 16, 8, mix(C.blue, '#fff', .3));
      if (!back) {
        c += circ(0, 175, 62, C.sky) + ph('user-circle', 0, 175, 110, C.blue, 'duotone');
        const role = (d.role || 'Logistiek Teamleider Bezorging').split(' ');
        c += tf(0, 280, TXT.you, 22, C.muted, 800, 'middle', S);
        role.forEach((w, i) => { c += tf(0, 320 + i * 36, w, 32, C.ink, 800, 'middle', S); });
        c += rect(-120, 400, 240, 0, 0, '#fff');
        if (o.title2 != null && o.title2 > 0) { // promotion: title swaps
          const p = o.title2; c += rect(-150, 290, 300, 120, 16, '#fff', `opacity="${f1(cl(p * 2))}"`) + g(`translate(0,${f1((1 - p) * 30)})`, tf(0, 340, TXT.next[0], 36, C.orange, 800, 'middle', S) + tf(0, 380, TXT.next.slice(1).join(' '), 30, C.ink, 800, 'middle', S), cl(p * 2));
        }
      } else {
        c += tf(0, 190, TXT.profile, Math.min(34, 300 / Math.max(1, twF(TXT.profile, 1, 800, S))), C.ink, 800, 'middle', S);
        const req = d.requirementsShort || ['mbo-niveau', 'hands-on op de vloer', 'schakelt makkelijk'];
        req.slice(0, 3).forEach((r, i) => {
          const p = o.checks ? o.checks[i] : 1; if (p <= 0) return;
          c += g(`translate(${f1(-40 * (1 - p))},0)`, badge('check', -128, 254 + i * 62, 17, C.green, '#fff', cl(p * 1.2), 'bold') + tf(-100, 262 + i * 62, r, Math.min(24, 240 / Math.max(1, twF(r, 1, 700, S))), C.ink, 700, 'start', S), cl(p * 1.5));
        });
      }
      const card = `<g transform="scale(${f4(Math.max(.02, Math.abs(sx)))},1)">${c}</g>`;
      return g(`translate(${f1(x)},${f1(y)}) rotate(${f1(rot)})`, (o.noLanyard ? `<path d="M-14,6 C-40,-40 -90,-30 -120,-60 M14,6 C40,-40 90,-30 130,-50" stroke="${C.blue}" stroke-width="14" stroke-linecap="round" fill="none"/>` : `<path d="M-60,-420 L-14,6 M60,-420 L14,6" stroke="${C.blue}" stroke-width="14" stroke-linecap="round" fill="none"/>`) + rect(-26, -14, 52, 40, 10, '#9fb3c8') + rect(-174, 6, 348, 468, 32, C.deep, 'opacity=".12" filter="url(#blur6)"') + card);
    }
    function phone(x, y, msgs, t0, t) {
      let p = rect(-190, -360, 380, 760, 52, C.deep) + rect(-172, -342, 344, 724, 40, '#F7FAFD') + rect(-50, -330, 100, 22, 11, C.deep);
      p += tf(-140, -270, 'Team ' + (d.city || 'Almere'), 28, C.ink, 800, 'start', S) + tf(-140, -238, d.teamSize ? `${d.teamSize} bezorgers · online` : 'je team · online', 20, C.muted, 600, 'start', S);
      msgs.forEach(([who, text, col], i) => {
        const q = spr(t, t0 + i * .45, 2.4, .65); if (q <= 0) return;
        const yy = -180 + i * 130;
        p += g(`translate(0,${f1((1 - q) * 40)})`, circ(-128, yy + 34, 26, col) + tf(-128, yy + 43, who[0], 24, '#fff', 800, 'middle', S) +
          rect(-90, yy, 250, 82, 22, '#fff') + tf(-72, yy + 32, who, 20, C.muted, 700, 'start', S) + tf(-72, yy + 62, text, 24, C.ink, 700, 'start', S), cl(q * 1.5));
      });
      return g(`translate(${f1(x)},${f1(y)})`, rect(-186, -346, 380, 760, 52, '#000', 'opacity=".12" filter="url(#blur12)"') + p);
    }
    const hand = (x, y, t, txt0, col = '#fff', size = 64, rot = -4) => g(`translate(${f1(x)},${f1(y)}) rotate(${rot})`, tf(0, 0, txt0, size, col, 700, 'middle', HAND));

    // ===================== A: doorstep (hook) =====================
    const KA = [[0, 1.07, 1020, 555], [2.0, 1.04, 1000, 548], [4.4, 1.0, 980, 540]];
    function shotA(t) {
      const u = t - B[0];
      let s = rect(-600, -600, W + 1200, H + 1200, 0, '#fff');
      s += circ(1300, 520, 420 * spr(u, 0, 1.4, .7), C.sky);
      s += rect(-600, 930, W + 1200, 600, 0, C.light);
      s += clipAt('delivery', u, 1290, 560, 860, [440, 150, 860, 830], 1);
      s += chip(150, 300, TXT.chip, { icon: 'briefcase', bg: C.sky, fg: C.blue, size: 26, p: spr(u, .25, 2.2, .7) }).svg;
      s += reveal(150, 450, HOOK.lines, 108, C.ink, t, B[0] + .3, { stagger: .11 });
      const pu = cl((u - 1.3) / .55); if (pu > 0 && HOOK.at) s += underline(150 + HOOK.at.x, 450 + HOOK.at.line * 116 + 26, HOOK.at.w, E.out(pu), C.orange, 13);
      const sp = spr(u, 1.9, 2.4, .5); if (sp > 0) s += sparkle(1395, 330, 26 * sp, C.orange, t, 3) + sparkle(1440, 380, 14 * sp, C.blue, t, 5);
      return cam(KA, u, s);
    }
    // ===================== B: your badge + your team (on brand blue) =====================
    const KB = [[0, 1.0, 900, 540], [1.9, 1.0, 920, 540], [3.0, 1.02, 1080, 540], [5.2, 1.04, 1100, 540]];
    function vignette(key, tl, cx, cy, r, crop, p, ring = '#fff', bg = C.sky) { // a person-moment framed in a circle
      if (p <= 0) return '';
      const id = uid('vg'), k = cl(p);
      let s = circ(cx, cy + 14, r * k, C.deep, 'opacity=".14" filter="url(#blur12)"') + circ(cx, cy, r * k + 10, ring) + circ(cx, cy, r * k, bg);
      s += `<clipPath id="${id}"><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r * k)}"/></clipPath><g clip-path="url(#${id})">${lotPlace(key, tl, cx, cy + r * .12, r * 2.15, { crop })}</g>`;
      return g(`translate(${f1(cx)},${f1(cy)}) scale(${f4(.85 + .15 * k)}) translate(${f1(-cx)},${f1(-cy)})`, s, cl(p * 1.6));
    }
    let NOBADGE = false;
    function shotB(t) {
      const u = t - B[1];
      let s = rect(-900, -900, W + 1800, H + 1800, 0, C.blue) + circ(260, 940, 300, C.blueD, 'opacity=".28"') + circ(1760, 120, 260, C.blueD, 'opacity=".28"');
      const bp = spr(u, -.2, 1.2, .38), sw = Math.sin((u + .2) * 4.2) * 9 * Math.exp(-(u + .2) * 1.2);
      if (bp > 0 && !NOBADGE) s += g('translate(620,170) scale(1.25) translate(-620,-170)', idCard(620, lerp(-560, 170, cl(bp)), u > -.2 ? sw : 0, {}));
      TXT.facts.map((lab, i) => [['map-pin', 'clock', 'graduation-cap'][i], lab]).forEach(([ic, lab], i) => {
        s += chip(900, 420 + i * 92, lab, { icon: ic, bg: '#fff', fg: C.ink, iconCol: C.blue, size: 30, p: spr(u, 1.0 + i * .14, 2.4, .62) }).svg;
      });
      const vp = spr(u, 2.2, 1.6, .75);
      s += vignette('team', u - 2.2, 1500, 540, 330, [300, 40, 1080, 980], vp, '#fff', mix(C.blue, '#fff', .82));
      if (u > 2.9) { const lp = cl((u - 2.9) / .45);
        s += g('', hand(1290, 205, t, d.teamLabel ? d.teamLabel + '!' : 'jouw team!', '#fff', 62, -6) + `<path d="M1370,225 C1420,235 1450,260 1468,300" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-dasharray="120" stroke-dashoffset="${f1(120 * (1 - lp))}"/>`, lp); }
      return cam(KB, u, s);
    }
    // ===================== DAY: one desk, the camera travels through the day (beats 2-4) =====================
    const BARS = [62, 70, 66, 78];
    const ROUTE = [[230, 860], [470, 780], [640, 600], [930, 640], [1150, 470], [1440, 500], [1660, 330]];
    const RS = (() => { const P = ROUTE, pts = []; for (let i = 0; i < P.length - 1; i++) { const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)]; for (let k = 0; k < 40; k++) { const a = k / 40, a2 = a * a, a3 = a2 * a; pts.push([0, 1].map(j => .5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * a + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * a2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * a3))); } } pts.push(P[P.length - 1]); return pts; })();
    const routeAt = f => RS[Math.min(RS.length - 1, Math.floor(f * (RS.length - 1)))];
    function mapCard(u) { // card in its own 1920x1080 space: x 150..1770, y 200..960
      const x0 = 150, y0 = 200, w = 1620, h = 760, id = uid('mp');
      let s = mgCard(x0, y0, w, h, 44, '#EAF5FD', .1) + `<clipPath id="${id}"><rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="44"/></clipPath><g clip-path="url(#${id})">`;
      [[300, 300, 260, 160], [620, 280, 300, 200], [1000, 300, 280, 120], [1330, 280, 340, 140], [260, 560, 180, 220], [760, 760, 300, 160], [1280, 640, 360, 220], [1640, 520, 200, 300]].forEach(([bx, by, bw, bh], i) => { s += rect(bx, by, bw, bh, 22, i % 3 ? '#D9ECFA' : '#CFE7F8'); });
      s += `<path d="M100,700 C500,650 700,760 1100,720 S1600,600 1900,640 M560,200 C600,500 520,700 600,1000 M1220,200 C1180,450 1260,700 1200,1000" fill="none" stroke="#fff" stroke-width="40" stroke-linecap="round"/>`;
      const pr = E.io(cl(u / 1.7)), n = Math.max(2, Math.floor(RS.length * pr));
      s += `<path d="${RS.slice(0, n).map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ',' + f1(p[1])).join(' ')}" fill="none" stroke="${C.orange}" stroke-width="10" stroke-linecap="round" stroke-dasharray="2 24"/>`;
      [.32, .64, .97].forEach((f, i) => { const [hx, hy] = routeAt(f), q = spr(u, -.3 + i * .1, 2.4, .62); if (q <= 0) return;
        s += g(`translate(${f1(hx)},${f1(hy - 64 * q)}) scale(${f4(q)})`, `<path d="M0,40 C-18,18 -36,4 -36,-16 A36,36 0 0 1 36,-16 C36,4 18,18 0,40Z" fill="#fff"/>` + ph('house', 0, -16, 40, C.blue, 'fill'));
        const dn = spr(u, 1.7 * f + .05, 2.6, .55); if (dn > 0) s += badge('check', hx + 30, hy - 100, 20, C.green, '#fff', dn, 'bold'); });
      const vp = routeAt(Math.max(.001, pr));
      s += g(`translate(${f1(vp[0])},${f1(vp[1])})`, circ(0, 6, 50, C.deep, 'opacity=".15"') + circ(0, 0, 50, C.blue) + ph('truck', 0, 0, 56, '#fff', 'fill'));
      return s + '</g>';
    }
    function tablet(x, y, u) { // dashboard screen lying on the desk (top-down)
      const w = 900, h = 580, x0 = x - w / 2, y0 = y - h / 2;
      let s = rect(x0 - 26, y0 - 26 + 16, w + 52, h + 52, 44, C.deep, 'opacity=".14" filter="url(#blur12)"') + rect(x0 - 26, y0 - 26, w + 52, h + 52, 44, C.deep) + rect(x0, y0, w, h, 14, '#F7FAFD');
      s += rect(x0, y0, 84, h, 14, C.blue) + ['house', 'chart-bar', 'users-three', 'calendar-check'].map((ic, i) => ph(ic, x0 + 42, y0 + 60 + i * 74, 32, i === 1 ? '#fff' : mix(C.blue, '#fff', .55), 'bold')).join('');
      s += tf(x0 + 116, y0 + 58, 'Bezorging · ' + (d.city || 'Almere'), 26, C.ink, 800, 'start', S);
      ['Op tijd', 'Pakketten', 'Klantscore'].forEach((lab, i) => { const kx = x0 + 116 + i * 250, kp = spr(u, .1 + i * .12, 2.2, .7);
        s += g(`translate(0,${f1((1 - kp) * 16)})`, rect(kx, y0 + 84, 232, 104, 14, '#fff') + tf(kx + 18, y0 + 118, lab, 18, C.muted, 600, 'start', S) +
          tf(kx + 18, y0 + 166, [Math.round(lerp(0, 97, E.out(cl((u - .2) / 1.1)))) + '%', Math.round(lerp(0, 1248, E.out(cl((u - .3) / 1.1)))).toLocaleString('nl-NL'), lerp(0, 9.1, E.out(cl((u - .4) / 1.1))).toFixed(1)][i], 38, i === 2 ? C.orange : C.ink, 800, 'start', S), cl(kp * 1.5)); });
      const gx = x0 + 116, gy = y0 + 214, gw = w - 146, gh = h - 244;
      s += rect(gx, gy, gw, gh, 14, '#fff');
      for (let i = 1; i < 4; i++) s += `<line x1="${gx + 24}" x2="${gx + gw - 24}" y1="${gy + 30 + i * 62}" y2="${gy + 30 + i * 62}" stroke="${C.line}" stroke-width="2"/>`;
      const pts = [.62, .55, .68, .6, .74, .7, .82, .78, .9].map((v, i) => [gx + 36 + i * (gw - 72) / 8, gy + gh - 34 - v * (gh - 80)]);
      const LL = 1000, lp = E.io(cl((u - .5) / 1.2));
      s += `<path d="${pts.map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ',' + f1(p[1])).join(' ')}" fill="none" stroke="${C.blue}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${LL}" stroke-dashoffset="${f1(LL * (1 - lp))}"/>`;
      if (lp > .98) s += circ(pts[8][0], pts[8][1], 12 * spr(u, 1.75, 2.6, .5), C.orange);
      return s;
    }
    function beltVignette(cx, cy, r, p, t) { // the warehouse floor, framed like the people moments
      if (p <= 0) return '';
      const id = uid('bv'), k = cl(p);
      let inner = rect(cx - r, cy - r, 2 * r, 2 * r, 0, mix(C.sky, '#fff', .3)) + rect(cx - r, cy + 70, 2 * r, r, 0, C.floor);
      inner += rect(cx - r - 40, cy + 40, 2 * r + 80, 34, 17, C.deep);
      for (let i = 0; i < 14; i++) inner += circ(cx - r + ((i * 46 + t * 140) % (2 * r)), cy + 57, 5, mix(C.deep, '#fff', .25));
      for (let i = 0; i < 4; i++) { const bx = cx - r - 120 + ((t * 140 + i * 190) % (2 * r + 240)); inner += parcel(bx, cy + 40, i % 2 ? 110 : 90, i % 2 ? 92 : 80, {}); }
      inner += rect(cx + 40, cy - 160, 18, 200, 9, C.blue) + rect(cx + 150, cy - 160, 18, 200, 9, C.blue) + rect(cx + 40, cy - 176, 128, 30, 15, C.blue) + circ(cx + 104, cy - 160, 10, Math.sin(t * 6) > 0 ? C.green : mix(C.green, '#fff', .5));
      let s = circ(cx, cy + 14, r * k, C.deep, 'opacity=".14" filter="url(#blur12)"') + circ(cx, cy, r * k + 10, '#fff');
      s += `<clipPath id="${id}"><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r * k)}"/></clipPath><g clip-path="url(#${id})">${inner}</g>`;
      return g(`translate(${f1(cx)},${f1(cy)}) scale(${f4(.85 + .15 * k)}) translate(${f1(-cx)},${f1(-cy)})`, s, cl(p * 1.6));
    }
    function agenda(x, y, u) {
      const w = 560, h = 330, x0 = x - w / 2, y0 = y - h / 2;
      let s = rect(x0, y0 + 14, w, h, 26, C.deep, 'opacity=".1" filter="url(#blur12)"') + rect(x0, y0, w, h, 26, '#fff') + rect(x0, y0, w, 74, 26, C.blue) + rect(x0, y0 + 50, w, 24, 0, C.blue);
      s += ph('calendar-check', x0 + 46, y0 + 38, 34, '#fff', 'bold') + tf(x0 + 78, y0 + 48, 'Agenda vandaag', 28, '#fff', 800, 'start', S);
      const items = [[d.card1Time || '14:30', d.card1Title || 'Sollicitatiegesprek', .5], [d.card2Time || '16:00', d.card2Title || 'Beoordelingsgesprek', 1.1]];
      // one title size for both rows (the smallest that fits), so a long title never breaks the hierarchy
      const tsz = Math.min(28, ...items.map(([, ti]) => (w - 56 - 132 - 64) / Math.max(1, twF(ti, 1, 700, S))));
      // "done" only for an appointment earlier than the day clock shows in this zone; later ones are still to come (rule 22c)
      const clockNow = apptOk ? mins(APPT) : null;
      items.forEach(([tm, ti, t0], i) => {
        const p = spr(u, t0, 2.2, .65); if (p <= 0) return;
        const yy = y0 + 112 + i * 104, done = clockNow != null && mins(tm) != null && mins(tm) < clockNow;
        s += g(`translate(${f1((1 - p) * 40)},0)`, rect(x0 + 28, yy, w - 56, 86, 18, i ? '#FFF3C4' : '#DDF0FF') + tf(x0 + 52, yy + 54, tm, 30, C.ink, 800, 'start', S) + tf(x0 + 160, yy + 54, ti, tsz, C.ink, 700, 'start', S) + (done ? badge('check', x0 + w - 70, yy + 43, 18, C.green, '#fff', spr(u, t0 + .5, 2.6, .55), 'bold') : ''), cl(p * 1.5));
      });
      return s;
    }
    function mug(x, y) { return circ(x, y + 10, 78, C.deep, 'opacity=".1" filter="url(#blur6)"') + rect(x + 54, y - 18, 56, 36, 18, '#fff') + circ(x, y, 74, '#fff') + circ(x, y, 56, '#7A4A2B') + circ(x - 14, y - 14, 14, '#9b6a4a', 'opacity=".6"'); }
    // camera through the day (u = t - B[2]); zones: morning x~960, road x~2900, office x~4750, people x~6950
    const DU = [B[3] - B[2], B[4] - B[2], B[5] - B[2]]; // 6.0, 13.6, 19.6
    const KD = [[0, 1.08, 900, 545], [2.4, 1.02, 950, 540], [5.35, 1.05, 1010, 540], [6.35, 1.02, 2880, 540], [8.0, 1.04, 2930, 540], [9.0, 1.02, 4580, 540], [10.7, 1.04, 4610, 540], [11.6, 1.04, 4900, 540], [13.2, 1.05, 4940, 540], [14.2, 1.02, 6930, 540], [19.6, 1.06, 7000, 540]];
    // time-of-day chip through the day. In the people zone it shows the first appointment of the agenda, so the two never
    // contradict; an appointment earlier than the clock already showed (e.g. 10:00 after 13:30) hides the chip there instead.
    const mins = s2 => { const m = /^(\d{1,2})[:.](\d{2})/.exec(String(s2 || '')); return m ? +m[1] * 60 + +m[2] : null; };
    const APPT = d.card1Time || '14:30', apptOk = (mins(APPT) ?? 0) > mins('13:30');
    const CLOCK = [[0, '08:00'], [6.0, '09:15'], [8.6, '11:00'], [11.4, '13:30'], [13.8, apptOk ? APPT : null]];
    const DESKB = [190, 560, .5, -10]; let NODESKBADGE = false;
    function shotDay(t) {
      const u = t - B[2];
      let s = rect(-1200, -1200, 9800, H + 2400, 0, '#EEF4FA');
      for (let k = 0; k < 9; k++) s += rect(-1200, -600 + k * 260, 9800, 4, 0, '#E2EBF4');
      // morning: clock card, coffee, score report, high-five when it improves
      s += g('translate(330,300) rotate(-6)', rect(-150, -70, 300, 140, 22, C.deep, 'opacity=".08" filter="url(#blur6)"') + rect(-150, -76, 300, 140, 22, '#fff') + ph('users-three', -92, -6, 60, C.blue, 'duotone') + tf(-46, 2, TXT.morning, Math.min(34, 200 / Math.max(1, twF(TXT.morning, 1, 800, S))), C.ink, 800, 'start', S) + tf(-46, 38, 'team ' + (d.city || 'Almere'), 22, C.muted, 700, 'start', S));
      s += mug(420, 860) + (NODESKBADGE ? '' : g(`translate(${DESKB[0]},${DESKB[1]}) rotate(${DESKB[3]}) scale(${DESKB[2]}) translate(-620,-170)`, idCard(620, 170, 0, { noLanyard: true })));
      const sc = spr(u, .1, 1.8, .8);
      if (sc > 0) {
        let c = rect(560, 300, 720, 500, 30, C.deep, 'opacity=".1" filter="url(#blur12)"') + rect(560, 286, 720, 500, 30, '#fff') + rect(560, 286, 720, 80, 30, C.blue) + rect(560, 340, 720, 26, 0, C.blue);
        // no score figure: the vacancy names none (rule 2: unknown details stay schematic); a number only when the job has one
        c += tf(600, 338, d.scoreLabel || 'Scores van het team', 28, '#fff', 800, 'start', S);
        if (d.scoreValue) c += tf(1240, 440, String(d.scoreValue), 72, u > 2.6 ? C.blue : C.ink, 800, 'end', S);
        [...BARS, 0].forEach((h0, i) => { const bx = 610 + i * 120, gp = spr(u, .5 + i * .1, 2.0, .75); let h = h0 * 2.6 * gp; if (i === 4) h = lerp(0, 190, spr(u, 1.1, 1.8, .7)) + lerp(0, 70, spr(u, 2.6, 1.8, .6));
          c += rect(bx, 730 - h, 84, h, 16, i === 4 ? C.blue : C.sky2) + tf(bx + 42, 762, ['ma', 'di', 'wo', 'do', 'vr'][i], 20, C.muted, 600, 'middle', S); });
        const bb = spr(u, 3.4, 2.6, .55); if (bb > 0) c += chip(1040, 520, d.betterLabel || 'beter!', { icon: 'trend-up', bg: C.green, fg: '#fff', size: 28, p: bb, scale: true }).svg;
        s += g(`translate(0,${f1((1 - sc) * 60)})`, c, cl(sc * 1.4));
      }
      s += vignette('highfive', u - 3.3, 1590, 520, 270, [380, 60, 780, 920], spr(u, 3.3, 1.8, .7), '#fff');
      // desk props between zones
      s += g('translate(2010,820) rotate(24)', rect(-110, -12, 220, 24, 12, C.deep) + rect(80, -12, 30, 24, 0, C.orange)) + g('translate(3780,330) rotate(-8)', rect(-90, -90, 180, 180, 8, '#FFE58A') + tf(0, 10, d.noteLabel || '✓ planning', 26, C.ink, 700, 'middle', HAND));
      // road: the team is on the road
      const mu = u - 6.3;
      s += g('translate(2900,560) scale(.82) translate(-960,-580)', mapCard(mu));
      s += chip(2300, 210, d.onRouteLabel || 'onderweg!', { icon: 'map-pin', bg: '#fff', fg: C.ink, iconCol: C.orange, size: 30, p: spr(u, 6.5, 2.2, .7), shadow: true }).svg;
      // office: admin & analyses, then the floor
      s += tablet(4500, 540, u - 8.9);
      s += hand(4500, 175, t, TXT.admin, C.deep, 50, -2);
      s += beltVignette(5320, 560, 250, spr(u, 11.2, 1.8, .7), t);
      if (u > 11.6) s += g('', hand(5320, 245, t, TXT.floor, C.deep, 48, -3), cl((u - 11.6) / .4));
      // people: interviews, first point of contact
      s += agenda(6380, 400, u - 14.3);
      s += vignette('interview', u - 14.2, 6960, 640, 290, [300, 100, 960, 900], spr(u, 14.2, 1.8, .72), '#fff');
      const pp = spr(u, 16.9, 1.6, .78);
      if (pp > 0) s += g(`translate(7520,${f1(lerp(1400, 560, pp))}) rotate(4) scale(.82) translate(-1640,-560)`, phone(1640, 560, [['Sanne', 'Mijn route is klaar!', C.orange], ['Mo', 'Kun je even helpen?', C.blue], ['Lisa', 'Top, dank je!', C.green]], B[2] + 17.3, t));
      if (u > 17.4) s += g('', hand(7520, 190, t, TXT.contact, C.deep, 46, -3), cl((u - 17.4) / .4));
      let out = cam(KD, u, s);
      // time-of-day chip (screen space)
      let cur = CLOCK[0]; for (const c2 of CLOCK) if (u >= c2[0]) cur = c2;
      const fp = cl((u - cur[0]) / .3);
      if (cur[1]) out += chip(60, 70, cur[1], { icon: 'clock', bg: '#fff', fg: C.ink, iconCol: C.orange, size: 28, p: u < .3 ? spr(u, 0, 2.4, .7) : 1, shadow: true }).svg.replace('<text', `<text opacity="${f1(.4 + .6 * fp)}"`);
      return out;
    }
    // ===================== F: badge flips — who we are looking for =====================
    function shotF(t) {
      const u = t - B[5];
      let s = rect(-600, -600, W + 1200, H + 1200, 0, C.blue) + circ(300, 200, 260, C.blueD, 'opacity=".3"') + circ(1700, 950, 320, C.blueD, 'opacity=".3"');
      const fl = E.io(cl((u - .25) / .55));
      const ck = [spr(u, .9, 2.4, .6), spr(u, 2.0, 2.4, .6), spr(u, 3.2, 2.4, .6)];
      s += g('translate(960,190) scale(1.45) translate(-960,-190)', idCard(960, 190, Math.sin(u * 2.2) * 2 * Math.exp(-u * .6), { flip: fl, checks: ck }));
      return cam([[0, 1.0, 960, 540], [5.2, 1.08, 960, 560]], u, s);
    }
    // ===================== G: desk flat-lay — the offer =====================
    // flat-lay layout, spaced so every camera stop shows its item whole and its neighbours not at all (rule 22d):
    // payslip (520,420), calendar (1470,290), parcel (1640,900), badge (760,920, lanyard included)
    const OFF = [[0, 1.0, 960, 560], [.6, 1.35, 520, 430], [2.9, 1.35, 540, 440], [3.4, 1.4, 1470, 284], [4.8, 1.4, 1480, 290], [5.2, 1.4, 1680, 862], [6.6, 1.4, 1690, 868], [7.0, 1.35, 700, 1090], [8.6, 1.3, 710, 1090], [9.0, 1.0, 960, 750]];
    function shotG(t) {
      const u = t - B[6];
      let s = rect(-900, -900, W + 1800, H + 1800, 0, '#EEF4FA');
      for (let k = 0; k < 9; k++) s += rect(-900, -600 + k * 260, W + 1800, 4, 0, '#E2EBF4');
      const bens = d.benefits || [];
      // payslip: the salary from the job data (one amount or a range counts up; text without numbers is shown as is)
      const m = cl((u - .9) / 1.3);
      const pn = nums(TXT.pay.title), eur = n => '€' + countTo(0, n, m);
      const payText = pn.length >= 2 ? eur(pn[0]) + ' – ' + eur(pn[1]) : pn.length === 1 ? eur(pn[0]) : (TXT.pay.title || '');
      const disc = TXT.discount ? nums(TXT.discount.big || TXT.discount.title)[0] : null;
      s += g('translate(520,420) rotate(-6)', rect(-240, -170, 480, 340, 18, '#000', 'opacity=".08" filter="url(#blur12)"') + rect(-240, -180, 480, 340, 18, '#fff') + rect(-240, -180, 480, 64, 18, C.blue) + rect(-240, -136, 480, 20, 0, C.blue) +
        tf(-208, -136, 'Loonstrook', 26, '#fff', 800, 'start', S) + tf(-208, -50, TXT.pay.sub || '', 24, C.muted, 600, 'start', S) + tf(-208, 30, payText, Math.min(46, 420 / Math.max(1, twF(payText.replace(/\d/g, '8'), 1, 800, S))), C.ink, 800, 'start', S) +
        rect(-208, 70, 300, 12, 6, C.line) + rect(-208, 100, 220, 12, 6, C.line));
      // desk calendar
      const cd = Math.round(lerp(1, +(bens[1] && bens[1].big) || 29, E.out(cl((u - 3.4) / 1.0))));
      s += g('translate(1470,290) rotate(4)', rect(-170, -170, 340, 360, 22, '#000', 'opacity=".08" filter="url(#blur12)"') + rect(-170, -180, 340, 360, 22, '#fff') + rect(-170, -180, 340, 90, 22, C.orange) + rect(-170, -110, 340, 20, 0, C.orange) +
        tf(0, -118, 'vakantie', 30, '#fff', 800, 'middle', S) + tf(0, 70, String(cd), 150, C.ink, 800, 'middle', S) + tf(0, 140, 'dagen', 30, C.muted, 700, 'middle', S));
      // hero parcel with a price tag
      const tg = spr(u, 5.3, 1.6, .35), sw = Math.sin((u - 5.3) * 5) * 10 * Math.exp(-(u - 5.3) * .9);
      const tag = tg > 0 && disc != null ? g(`translate(1710,680) rotate(${f1(-12 + (u > 5.3 ? sw : 0))})`, `<path d="M0,0 L60,${f1(60 * tg)}" stroke="${C.deep}" stroke-width="4"/>` + g(`translate(60,${f1(60 * tg)}) scale(${f4(tg)})`, `<path d="M0,0 L170,0 L210,50 L170,100 L0,100Z" fill="#fff" stroke="${C.orange}" stroke-width="5"/>` + circ(188, 50, 9, C.orange) + tf(20, 46, 'tot €' + countTo(0, disc || 0, cl((u - 5.4) / .8)), 32, C.orange, 800, 'start', S) + tf(20, 82, 'korting', 24, C.ink, 700, 'start', S))) : '';
      s += parcel(1640, 900, 300, 220, {}) + tag;
      // badge (promotion)
      s += idCard(760, 920, -4, { noLanyard: true, title2: spr(u, 7.4, 2.0, .7) }) + (u > 7.6 ? g(`translate(970,1120) scale(${f4(spr(u, 7.6, 2.4, .6))})`, badge('trend-up', 0, 0, 40, C.orange, '#fff', 1, 'bold')) : '');
      return cam(OFF, u, s);
    }
    // ===================== H: the parcel opens into the apply button =====================
    function shotH(t) {
      const u = t - B[7];
      let s = rect(-600, -600, W + 1200, H + 1200, 0, C.blue) + circ(960, 560, 620, C.blueD, 'opacity=".25"');
      const lid = E.io(cl((u - .3) / .5)), up = spr(u, .65, 1.8, .6);
      s += parcel(960, 960, 520, 360, { lid });
      const lab = d.ctaButton || 'Solliciteer direct', bw = tw(lab, 46) + 190, by = lerp(720, 560, up);
      const click = 2.6, press = u > click && u < click + .16 ? .93 : 1, rp = cl((u - click) / .6);
      if (up > 0) {
        const idc = uid('pk');
        let btn = rect(-bw / 2, -50, bw, 116, 58, C.deep, 'opacity=".25"') + rect(-bw / 2, -58, bw, 116, 58, C.green) + tf(-bw / 2 + 64, 16, lab, 46, '#fff', 800, 'start', S) + ph('arrow-right', bw / 2 - 70, 0, 46, '#fff', 'bold');
        if (rp > 0 && rp < 1) btn += `<rect x="${f1(-bw / 2)}" y="-58" width="${f1(bw)}" height="116" rx="58" fill="none" stroke="#fff" stroke-width="${f1(8 * (1 - rp))}" opacity="${f1(1 - rp)}" transform="scale(${f4(1 + rp * .25)})"/>`;
        s += `<clipPath id="${idc}"><rect x="-600" y="-600" width="${W + 1200}" height="1210"/></clipPath><g clip-path="url(#${idc})">` + g(`translate(960,${f1(by)}) scale(${f4(Math.max(.3, up) * press)})`, btn) + '</g>';
      }
      const lp = spr(u, 1.2, 2.2, .7);
      if (lp > 0) s += g(`translate(960,170) scale(${f4(lp)})`, logo(T, 0, 0, 100, 'middle', 1, C.blue));
      s += reveal(960, 360, ['Klinkt als jij?'], 100, '#fff', t, B[7] + 1.0, { anchor: 'middle' });
      s += g(`translate(0,${f1((1 - spr(u, 1.8, 2, .8)) * 20)})`, tf(960, 440, d.ctaUrl || 'coolblue.nl/vacatures', 34, mix(C.blue, '#fff', .8), 700, 'middle', S), cl(spr(u, 1.8, 2, .8)));
      const cu = cl((u - 1.8) / .7);
      if (u > 1.8) s += cursor(lerp(1500, 1010, E.io(cu)), lerp(1000, 590, E.io(cu)), 1.3, C.deep, u > click && u < click + .16);
      return cam([[0, 1.1, 960, 620], [1.4, 1.0, 960, 560], [5.6, 1.02, 960, 560]], u, s);
    }
    if (!PH.icons['arrow-right-bold']) PH.icons['arrow-right-bold'] = '<path fill="currentColor" d="M224.49 136.49l-72 72a12 12 0 0 1-17-17L187 140H40a12 12 0 0 1 0-24h147l-51.49-51.51a12 12 0 0 1 17-17l72 72a12 12 0 0 1 -.02 17z"/>';

    // ===================== transitions =====================
    function whip(t, t0, dd, A, Bf, dir) { // camera whips sideways with motion blur
      const p = cl((t - t0) / dd), e = E.inOut4(p), v = Math.sin(Math.PI * p);
      const ca = uid('wa'), cb = uid('wb'); // each shot clipped to its own frame (backgrounds bleed past the edges)
      return blurX(`<clipPath id="${ca}"><rect x="0" y="-100" width="${W}" height="${H + 200}"/></clipPath><clipPath id="${cb}"><rect x="0" y="-100" width="${W}" height="${H + 200}"/></clipPath>` +
        g(`translate(${f1(-dir * W * e)},0)`, `<g clip-path="url(#${ca})">${A(t)}</g>`) + g(`translate(${f1(dir * W * (1 - e))},0)`, `<g clip-path="url(#${cb})">${Bf(t)}</g>`), 60 * v);
    }
    function push(t, t0, dd, A, Bf, cx, cy) { // push through a point (door, parcel), next shot opens from it
      const p = cl((t - t0) / dd), z = 1 + 4 * E.in(cl(p / .7));
      let s = g(`translate(${f1(cx)},${f1(cy)}) scale(${f4(z)}) translate(${f1(-cx)},${f1(-cy)})`, A(t));
      const wp = cl((p - .4) / .6); if (wp > 0) { const id = uid('pw'); s += `<clipPath id="${id}"><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(Math.hypot(W, H) * E.io(wp))}"/></clipPath><g clip-path="url(#${id})">${g(`translate(${f1(cx)},${f1(cy)}) scale(${f4(lerp(1.25, 1, E.out(wp)))}) translate(${f1(-cx)},${f1(-cy)})`, Bf(t))}</g>`; }
      return s;
    }
    function drop(t, t0, dd, A, Bf) { // the badge falls away onto the desk
      const p = cl((t - t0) / dd), e = E.io(p);
      return g(`translate(960,540) scale(${f4(lerp(1, 1.4, e))}) translate(-960,-540)`, Bf(t), cl(p * 1.6)) + g(`translate(960,540) scale(${f4(lerp(1, .55, e))}) translate(-960,-540)`, A(t), 1 - E.in(p));
    }
    function badgeDrop(t, t0, dd) { // match cut: the swinging badge lands on the desk
      const p = cl((t - t0) / dd), e = E.inOut4(p);
      NODESKBADGE = true; const day = shotDay(t); NODESKBADGE = false;
      NOBADGE = true; const bshot = shotB(t); NOBADGE = false;
      // badge transform: from B (screen) to its desk spot seen through the day camera at t
      const uD = t - B[2], uB = t - B[1];
      const [cs, cx, cy] = camPath(KD, uD), [dx1, dy1] = drift(uD), [bs, bx, by] = camPath(KB, uB), [dx0, dy0] = drift(uB);
      const end = [W / 2 + dx1 + (DESKB[0] - cx) * cs, H / 2 + dy1 + (DESKB[1] - cy) * cs], st = [W / 2 + dx0 + (620 - bx) * bs, H / 2 + dy0 + (170 - by) * bs];
      const sc = lerp(1.25 * bs, DESKB[2] * cs, e), rot = lerp(0, DESKB[3], e);
      const pos = [lerp(st[0], end[0], e), lerp(st[1], end[1], e) - Math.sin(Math.PI * e) * 60];
      const badgeSvg = g(`translate(${f1(pos[0])},${f1(pos[1])}) rotate(${f1(rot)}) scale(${f4(sc)}) translate(-620,-170)`, idCard(620, 170, 0, { noLanyard: e > .5 }));
      const fo = E.io(cl(p / .38));
      return day + (fo < 1 ? g(`translate(960,540) scale(${f4(lerp(1, .86, fo))}) translate(-960,-540)`, bshot, 1 - fo) : '') + badgeSvg;
    }
    const SH = [shotA, shotB, shotDay, shotF, shotG, shotH];
    const STARTS = [B[0], B[1], B[2], B[5], B[6], B[7]];
    const TR = [
      (t, A, Bf) => whip(t, B[1] - .35, .7, A, Bf, -1),              // back to the start of the day
      (t, A, Bf) => badgeDrop(t, B[2] - .45, .9),                     // the badge lands on the desk (match cut)
      (t, A, Bf) => circleWipe(t, B[5] - .45, .9, A, Bf, 1500, 560, C.blue), // from the phone to the badge
      (t, A, Bf) => drop(t, B[6] - .35, .7, A, Bf),                   // badge drops onto the desk again
      (t, A, Bf) => push(t, B[7] - .4, .8, A, Bf, 1380, 800),         // into the parcel
    ];
    const TRS = [B[1] - .35, B[2] - .45, B[5] - .45, B[6] - .35, B[7] - .4], TRD = [.7, .9, .9, .7, .8];
    TRS.forEach((t0, i) => sfx(t0, ['whoosh', 'swoosh', 'swoosh', 'swoosh', 'whoosh'][i], .7));
    [[.3, 'pop'], [B[1] + .3, 'swoosh'], [B[1] + 1.0, 'pop'], [B[1] + 2.2, 'pop'], [B[2] + .5, 'tick'], [B[2] + 3.4, 'ding'], [B[2] + 3.3, 'pop'], [B[2] + 5.7, 'whoosh'], [B[2] + 6.5, 'pop'],
      [B[2] + 8.4, 'whoosh'], [B[2] + 11.2, 'pop'], [B[2] + 13.5, 'whoosh'], [B[2] + 14.8, 'tick'], [B[2] + 15.4, 'tick'], [B[2] + 17.3, 'pop'], [B[2] + 17.75, 'pop'], [B[2] + 18.2, 'pop'],
      [B[5] + .3, 'swoosh'], [B[5] + .9, 'tick'], [B[5] + 2.0, 'tick'], [B[5] + 3.2, 'tick'],
      [B[6] + .6, 'whoosh'], [B[6] + 3.4, 'whoosh'], [B[6] + 5.3, 'pop'], [B[6] + 7.4, 'chime'], [B[7] + .3, 'pop'], [B[7] + 2.6, 'click'], [B[7] + 2.65, 'chime']].forEach(([tt, k]) => sfx(tt, k));
    // captions
    const capList = capChunks(spec, caps, B).map(c => [c.a, c.z, c.text]);
    function captions(t) {
      if (spec.captions === false) return '';
      const cc = capList.find(([a, z]) => t >= a && t < z); if (!cc) return '';
      const sz = 32, w = twF(cc[2], sz, 700, S) + 52, a = cl((t - cc[0]) / .12) * cl((cc[1] - t) / .08 + .3);
      return g(`translate(${W / 2},${H - 58})`, rect(-w / 2, -29, w, 58, 29, C.deep, 'opacity=".85"') + tf(0, 11, cc[2], sz, '#fff', 700, 'middle', S), a);
    }
    function frame(t) {
      let i = 0; while (i < TRS.length && t >= TRS[i]) i++;
      let s;
      if (i > 0 && t < TRS[i - 1] + TRD[i - 1]) s = TR[i - 1](t, SH[i - 1], SH[i]);
      else s = SH[i](t);
      return `<defs>${MG_DEFS}</defs>` + s + captions(t) + grain(T);
    }
    return { duration: dur, beats: B.slice(0, 8).map((t0, i) => ({ t0, t1: B[i + 1], vo: typeof raw[i] === 'string' ? raw[i] : raw[i].vo })), frame, captions: capList, events: ev.sort((a, b) => a.t - b.t) };
  },
};
