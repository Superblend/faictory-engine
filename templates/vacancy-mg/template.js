// VACANCY-MG: motion-graphics-first vacancy film (FAiCTORY template).
// Rule: characters only where the line is about people doing that exact thing, and only pro-animated clips.
// "jij" is the viewer: we show what they will see (the customer, their team, a candidate) — never a stand-in hero.
//  0 HOOK      bezorger hands a parcel to a smiling customer (clip) + headline              "pakket met een glimlach"
//  1 ROLE      role title, location/hours/level chips, panel: your team says hi (clip)     "leid je eigen team"
//  2 MORNING   startoverleg: team score dashboard improves, team high-five (clip)          "scores, wat beter kan"
//  3 DAY       route map with van (onderweg) -> laptop dashboard (analyses) -> floor belt  "administratie, vloer"
//  4 PEOPLE    interview at a desk (clip) + interview cards + first point of contact       "gesprekken, aanspreekpunt"
//  5 PROFILE   checklist card                                                               "mbo, vloer, schakelt"
//  6 OFFER     four benefit tiles with counters                                             "salaris, dagen, korting, groei"
//  7 APPLY     headline, button click, url, logo                                            "solliciteer direct"
TEMPLATES['vacancy-mg'] = {
  async init(spec, T) {
    const L = spec.lotties || {};
    for (const [k, v] of Object.entries(L)) await lotLoad(k, v.data, { recolor: v.recolor, hide: v.hide, tol: v.tol });
  },
  build(spec, T) {
    const d = spec.data, { W, H } = STAGE;
    const B = (spec.vo && spec.vo.beats) || [0, 4.4, 9.6, 15.6, 23.2, 29.2, 34.4, 43.4, 49.0];
    const dur = B[8];
    const ev = []; const sfx = (t, k, gain = 1) => ev.push({ t: +t.toFixed(3), k, g: gain });
    const raw = spec.script, caps = raw.map(x => typeof x === 'string' ? x : (x.caption || x.vo));
    const C = {
      blue: T.primary, blueD: mix(T.primary, '#002b55', .22), deep: '#0b2a4a', ink: T.extra.ink || T.ink, orange: T.accent, green: T.extra.cta || '#008A00',
      bg: '#ffffff', light: T.extra.background || mix(T.primary, '#fff', .94), sky: mix(T.primary, '#fff', .9), sky2: mix(T.primary, '#fff', .8), sky3: mix(T.primary, '#fff', .62),
      muted: mix(T.extra.ink || T.ink, '#fff', .45), line: mix(T.primary, '#fff', .86),
    };
    const SANS = 'Sans', HAND = 'Hand';
    const tw = (s, z, w = 800) => twF(s, z, w, SANS);
    const drift = t => [Math.sin(t * .37) * 3 + Math.sin(t * .91) * 1.2, Math.cos(t * .31) * 2.4];
    const camWrap = (t, s, fx, fy, svg) => { const [hx, hy] = drift(t); return `<g transform="translate(${f1(W / 2 + hx)},${f1(H / 2 + hy)}) scale(${f4(s)}) translate(${f1(-fx)},${f1(-fy)})">${svg}</g>`; };
    const rise = (p, dy = 40) => `translate(0,${f1((1 - p) * dy)})`;
    const clip = (key, tl, cx, cy, w, crop, p = 1) => p <= 0 ? '' : g(`translate(0,${f1((1 - p) * 50)})`, lotPlace(key, tl, cx, cy, w, { crop }), cl(p * 1.5));

    // ================= 0 HOOK =================
    function s0(t) {
      const u = t - B[0];
      let s = rect(-100, -100, W + 200, H + 200, 0, C.bg);
      const pc = spr(u, .1, 1.5, .62);
      s += circ(1300, 540, 400 * pc, C.sky) + circ(1300, 540, 300 * spr(u, .22, 1.5, .7), C.sky2, 'opacity=".55"');
      s += `<ellipse cx="1290" cy="${f1(965)}" rx="${f1(330 * pc)}" ry="22" fill="${C.deep}" opacity=".08"/>`;
      s += clip('delivery', u - .3, 1290, 560, 840, [440, 150, 860, 830], spr(u, .3, 1.6, .8));
      s += chip(150, 300, 'Vacature · Coolblue', { icon: 'briefcase', bg: C.sky, fg: C.blue, size: 26, p: spr(u, .25, 2.2, .7) }).svg;
      const hl = d.hookHighlight || 'glimlach';
      s += reveal(150, 450, ['Elk pakket', 'met een', [[hl, C.orange], ['?', C.ink]]], 108, C.ink, t, B[0] + .45, { stagger: .11 });
      const pu = cl((u - 1.45) / .55);
      if (pu > 0) s += underline(150, 450 + 2 * 116 + 26, tw(hl, 108), E.out(pu), C.orange, 13);
      return s;
    }
    // ================= 1 ROLE =================
    function s1(t) {
      const u = t - B[1];
      let s = rect(-100, -100, W + 200, H + 200, 0, C.blue);
      s += circ(1650, 120, 260 + Math.sin(t * .6) * 8, C.blueD, 'opacity=".35"') + circ(240, 980, 200, C.blueD, 'opacity=".3"');
      s += reveal(150, 330, ['Jouw nieuwe rol'], 32, mix(C.blue, '#fff', .7), t, B[1] + .1, { weight: 700 });
      const words = (d.role || 'Logistiek Teamleider Bezorging').split(' ');
      s += reveal(150, 430, words, 88, '#fff', t, B[1] + .25, { stagger: .1 });
      let x = 150;
      [['map-pin', d.city || 'Almere'], ['clock', '40 uur'], ['graduation-cap', 'mbo']].forEach(([ic, lab], i) => {
        const c = chip(x, 430 + words.length * 95 + 40, lab, { icon: ic, bg: '#fff', fg: C.ink, iconCol: C.blue, size: 30, p: spr(u, .95 + i * .14, 2.4, .62) });
        s += c.svg; x += c.w + 18;
      });
      // panel: your team (pro-animated clip)
      const pp = spr(u, 2.15, 1.4, .78);
      if (pp > 0) {
        const px = lerp(W + 40, 1040, pp);
        s += rect(px + 10, 168, 760, 760, 56, C.deep, 'opacity=".18" filter="url(#blur12)"') + rect(px, 150, 760, 760, 56, '#fff');
        const id = uid('pn');
        s += `<clipPath id="${id}"><rect x="${f1(px)}" y="150" width="760" height="760" rx="56"/></clipPath><g clip-path="url(#${id})">` + circ(px + 380, 560, 300, C.sky) +
          lotPlace('team', u - 2.3, px + 380, 560, 660, { crop: [300, 40, 1080, 980] }) + `</g>`;
        const pl = cl((u - 3.0) / .5);
        if (pl > 0) {
          s += g(`translate(${f1(px - 40)},880) rotate(-4)`, tf(0, 0, d.teamLabel ? d.teamLabel + '!' : 'jouw team!', 64, '#fff', 700, 'end', HAND), cl(pl * 2));
          const L = 170; s += `<path d="M${f1(px - 30)},830 C${f1(px + 10)},800 ${f1(px + 40)},780 ${f1(px + 80)},760" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-dasharray="${L}" stroke-dashoffset="${f1(L * (1 - E.out(pl)))}"/>`;
          if (pl > .8) s += `<path d="M${f1(px + 58)},752 L${f1(px + 82)},759 L${f1(px + 72)},782" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity="${f1((pl - .8) * 5)}"/>`;
        }
      }
      return s;
    }
    // ================= 2 MORNING =================
    const BARS = [62, 70, 66, 78, 0];
    function s2(t) {
      const u = t - B[2];
      let s = rect(-100, -100, W + 200, H + 200, 0, C.light);
      s += chip(150, 180, '08:00 · ' + (d.morningLabel ? d.morningLabel[0].toUpperCase() + d.morningLabel.slice(1) : 'Startoverleg'), { icon: 'clock', bg: '#fff', fg: C.ink, iconCol: C.blue, size: 28, p: spr(u, .15, 2.3, .65), shadow: true }).svg;
      const cp = spr(u, .35, 1.8, .8);
      if (cp > 0) {
        let c = mgCard(150, 270, 880, 640, 36);
        c += tf(210, 345, d.scoreLabel || 'Teamscore', 38, C.ink, 800, 'start', SANS) + tf(210, 385, 'deze week', 24, C.muted, 600, 'start', SANS);
        const cnt = cl((u - 2.4) / 1.2), val = u < 2.4 ? 82 : Math.round(lerp(82, 94, E.out(cnt)));
        c += tf(970, 370, val + '%', 72, u > 2.4 ? C.blue : C.ink, 800, 'end', SANS);
        const base = 840, days = ['ma', 'di', 'wo', 'do', 'vr'];
        BARS.forEach((h0, i) => {
          const bx = 230 + i * 150, gp = spr(u, .7 + i * .12, 2.0, .75);
          let h = h0 * 4 * gp;
          if (i === 4) h = lerp(0, 300, spr(u, 1.4, 1.8, .7)) + lerp(0, 90, spr(u, 2.6, 1.8, .6));
          c += rect(bx, base - h, 92, h, 18, i === 4 ? C.blue : C.sky2);
          c += tf(bx + 46, base + 44, days[i], 24, C.muted, 600, 'middle', SANS);
        });
        const bp = spr(u, 3.35, 2.6, .55);
        if (bp > 0) c += chip(720, 455, d.betterLabel || 'beter!', { icon: 'trend-up', bg: C.green, fg: '#fff', size: 28, p: bp, scale: true }).svg;
        s += g(rise(cp, 60), c, cl(cp * 1.4));
      }
      const hp = spr(u, 1.6, 1.6, .8);
      if (hp > 0) { s += blob(1460, 560, 340 * hp, C.sky, t, 2); s += clip('highfive', u - 1.6, 1460, 560, 640, [380, 60, 780, 920], hp); }
      return s;
    }
    // ================= 3 DAY (one strip, camera travels) =================
    const ROUTE = [[230, 860], [470, 780], [640, 600], [930, 640], [1150, 470], [1440, 500], [1660, 330]];
    const RS = (() => { // catmull-rom sampled
      const P = ROUTE, pts = [];
      for (let i = 0; i < P.length - 1; i++) {
        const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
        for (let k = 0; k < 40; k++) { const t2 = k / 40, t3 = t2 * t2, t4 = t3 * t2; pts.push([0, 1].map(j => .5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t2 + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t3 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t4))); }
      }
      pts.push(P[P.length - 1]); const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      return { pts, L, tot: L[L.length - 1] };
    })();
    const routeAt = f => { const target = f * RS.tot; let i = RS.L.findIndex(v => v >= target); if (i <= 0) return RS.pts[0]; const a = RS.L[i - 1], b = RS.L[i], k = (target - a) / (b - a || 1); return [lerp(RS.pts[i - 1][0], RS.pts[i][0], k), lerp(RS.pts[i - 1][1], RS.pts[i][1], k)]; };
    function mapPanel(u, t) {
      let s = rect(0, 0, W, H, 0, C.light);
      s += reveal(150, 180, [d.onRouteLabel ? 'Je team is ' + d.onRouteLabel.replace('!', '') : 'Je team is onderweg'], 52, C.ink, u, .15, {});
      const id = uid('mp'); const x0 = 150, y0 = 240, w = 1620, h = 720;
      s += mgCard(x0, y0, w, h, 40, '#EAF5FD', .06);
      s += `<clipPath id="${id}"><rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="40"/></clipPath><g clip-path="url(#${id})">`;
      [[300, 300, 260, 160], [620, 280, 300, 200], [1000, 300, 280, 120], [1330, 280, 340, 140], [260, 560, 180, 220], [760, 760, 300, 160], [1280, 640, 360, 220], [1640, 520, 200, 300]]
        .forEach(([bx, by, bw, bh], i) => { s += rect(bx, by, bw, bh, 22, i % 3 ? '#D9ECFA' : '#CFE7F8'); });
      const road = 'M100,700 C500,650 700,760 1100,720 S1600,600 1900,640 M560,200 C600,500 520,700 600,1000 M1220,200 C1180,450 1260,700 1200,1000';
      s += `<path d="${road}" fill="none" stroke="#fff" stroke-width="40" stroke-linecap="round"/>`;
      const pr = E.inOut4(cl((u - .7) / 1.7));
      const n = Math.max(2, Math.floor(RS.pts.length * pr));
      const dp = RS.pts.slice(0, n).map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ',' + f1(p[1])).join(' ');
      if (pr > 0) s += `<path d="${dp}" fill="none" stroke="${C.orange}" stroke-width="9" stroke-linecap="round" stroke-dasharray="2 22"/>`;
      [.32, .64, .97].forEach((f, i) => {
        const [hx, hy] = routeAt(f), pp = spr(u, .3 + i * .12, 2.4, .62);
        if (pp <= 0) return;
        s += g(`translate(${f1(hx)},${f1(hy - 64 * pp)}) scale(${f4(pp)})`, `<path d="M0,40 C-18,18 -36,4 -36,-16 A36,36 0 0 1 36,-16 C36,4 18,18 0,40Z" fill="#fff"/>` + ph('house', 0, -16, 40, C.blue, 'fill'));
        const done = spr(u, .7 + 1.7 * (f < .5 ? f * .9 : f) + .05, 2.6, .55);
        if (done > 0) s += badge('check', hx + 30, hy - 100, 18, C.green, '#fff', done, 'bold');
      });
      const vp = routeAt(Math.max(.001, pr));
      s += g(`translate(${f1(vp[0])},${f1(vp[1])}) scale(${f4(spr(u, .45, 2.4, .6))})`, circ(0, 6, 46, C.deep, 'opacity=".15"') + circ(0, 0, 46, C.blue) + ph('truck', 0, 0, 52, '#fff', 'fill'));
      s += '</g>';
      return s;
    }
    function lapPanel(u, t) {
      let s = rect(0, 0, W, H, 0, '#fff');
      s += reveal(150, 440, ['Administratie', '& analyses'], 76, C.ink, u, .2, {});
      s += chip(150, 600, 'jouw dashboard', { icon: 'chart-line-up', bg: C.sky, fg: C.blue, size: 26, p: spr(u, .7, 2.2, .7) }).svg;
      const lp = spr(u, .1, 1.6, .8);
      if (lp <= 0) return s;
      let L = '';
      const sx = 820, sy = 210, sw = 980, sh = 600;
      L += rect(sx - 26, sy - 26, sw + 52, sh + 52, 34, C.deep) + rect(sx, sy, sw, sh, 10, '#F7FAFD');
      L += `<path d="M${sx - 120},${sy + sh + 26} L${sx + sw + 120},${sy + sh + 26} L${sx + sw + 70},${sy + sh + 70} L${sx - 70},${sy + sh + 70}Z" fill="#C9D6E6"/>` + rect(sx + sw / 2 - 90, sy + sh + 26, 180, 14, 7, '#AFC0D6');
      L += rect(sx, sy, 92, sh, 10, C.blue) + ['house', 'chart-bar', 'users-three', 'calendar-check'].map((ic, i) => ph(ic, sx + 46, sy + 60 + i * 78, 34, i === 1 ? '#fff' : mix(C.blue, '#fff', .55), 'bold')).join('');
      L += tf(sx + 130, sy + 62, 'Bezorging · Almere', 26, C.ink, 800, 'start', SANS);
      ['Op tijd', 'Pakketten', 'Klantscore'].forEach((lab, i) => {
        const kx = sx + 130 + i * 280, kp = spr(u, .6 + i * .15, 2.2, .7);
        L += g(rise(kp, 20), rect(kx, sy + 96, 256, 112, 16, '#fff') + tf(kx + 22, sy + 136, lab, 20, C.muted, 600, 'start', SANS) +
          tf(kx + 22, sy + 186, [Math.round(lerp(0, 97, E.out(cl((u - .7) / 1.2)))) + '%', Math.round(lerp(0, 1248, E.out(cl((u - .8) / 1.2)))).toLocaleString('nl-NL'), (lerp(0, 9.1, E.out(cl((u - .9) / 1.2)))).toFixed(1)][i], 40, i === 2 ? C.orange : C.ink, 800, 'start', SANS), cl(kp * 1.5));
      });
      const gx = sx + 130, gy = sy + 240, gw = 820, gh = 320;
      L += rect(gx, gy, gw, gh, 16, '#fff');
      const pts = [.62, .55, .68, .6, .74, .7, .82, .78, .9].map((v, i) => [gx + 40 + i * (gw - 80) / 8, gy + gh - 40 - v * (gh - 90)]);
      const dd = pts.map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ',' + f1(p[1])).join(' '), LL = 1100, lpp = E.inOut4(cl((u - .9) / 1.4));
      for (let i = 1; i < 4; i++) L += `<line x1="${gx + 30}" x2="${gx + gw - 30}" y1="${gy + 40 + i * 62}" y2="${gy + 40 + i * 62}" stroke="${C.line}" stroke-width="2"/>`;
      L += `<path d="${dd}" fill="none" stroke="${C.blue}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${LL}" stroke-dashoffset="${f1(LL * (1 - lpp))}"/>`;
      if (lpp > .98) L += circ(pts[8][0], pts[8][1], 12 * spr(u, 2.35, 2.6, .5), C.orange);
      s += g(`translate(0,${f1((1 - lp) * 80)})`, L, cl(lp * 1.4));
      return s;
    }
    function floorPanel(u, t) {
      let s = rect(0, 0, W, H, 0, C.light);
      s += reveal(150, 440, ['Meehelpen', 'op de vloer'], 76, C.ink, u, .2, {});
      s += chip(150, 600, 'hands-on', { icon: 'package', bg: '#fff', fg: C.ink, iconCol: C.orange, size: 26, p: spr(u, .7, 2.2, .7), shadow: true }).svg;
      const by = 760, bx0 = 760, bx1 = 1860;
      let F = rect(bx0, by, bx1 - bx0, 46, 23, C.deep);
      for (let i = 0; i < 22; i++) { const rx = bx0 + 30 + ((i * 50 + t * 160) % (bx1 - bx0 - 60)); F += circ(rx, by + 23, 7, mix(C.deep, '#fff', .25)); }
      F += rect(bx0 + 40, by + 46, 26, 140, 8, mix(C.deep, '#fff', .2)) + rect(bx1 - 66, by + 46, 26, 140, 8, mix(C.deep, '#fff', .2));
      const gate = 1380; F += rect(gate - 110, by - 330, 24, 330, 12, C.blue) + rect(gate + 86, by - 330, 24, 330, 12, C.blue) + rect(gate - 110, by - 350, 220, 40, 20, C.blue);
      const sizes = [[150, 120], [120, 150], [170, 110], [130, 130]];
      for (let i = 0; i < 6; i++) {
        const [w, h] = sizes[i % 4], x = bx0 - 200 + ((t * 160 + i * 300) % 1500);
        if (x < bx0 - 180 || x > bx1) continue;
        F += g(`translate(${f1(x)},${by - h})`, rect(0, 0, w, h, 14, i % 2 ? C.blue : mix(C.blue, C.deep, .25)) + rect(w / 2 - 14, 0, 28, h, 0, '#fff', 'opacity=".25"') + tf(w / 2, h / 2 + 10, 'coolblue', 22, '#fff', 800, 'middle', SANS));
      }
      const lamp = Math.sin(t * 6) > 0 ? C.green : mix(C.green, '#fff', .5);
      F += circ(gate, by - 330, 14, lamp);
      F += g(`translate(${gate},${by - 390})`, badge('check', 0, 0, 30, C.green, '#fff', spr(u, 1.2, 2.4, .6), 'bold'));
      const fp = spr(u, .15, 1.6, .8);
      s += g(`translate(0,${f1((1 - fp) * 80)})`, F, cl(fp * 1.4));
      return s;
    }
    function s3(t) {
      const u = t - B[3], a = 2.3, b = 4.75;
      const m1 = E.inOut4(cl((u - a) / .8)), m2 = E.inOut4(cl((u - b) / .8));
      const ox = (m1 + m2) * W;
      let s = '';
      if (ox < W) s += g(`translate(${f1(-ox)},0)`, mapPanel(u, t));
      if (ox > 0 && ox < 2 * W) s += g(`translate(${f1(W - ox)},0)`, lapPanel(u - a, t));
      if (ox > W) s += g(`translate(${f1(2 * W - ox)},0)`, floorPanel(u - b, t));
      return s;
    }
    // ================= 4 PEOPLE =================
    function s4(t) {
      const u = t - B[4];
      let s = rect(-100, -100, W + 200, H + 200, 0, '#fff');
      const bp = spr(u, .05, 1.5, .7);
      s += blob(560, 560, 380 * bp, C.sky, t, 4);
      s += clip('interview', u - .2, 560, 560, 760, [300, 100, 960, 900], spr(u, .2, 1.6, .8));
      [[d.card1Title || 'Sollicitatiegesprek', d.card1Time || '10:00', 'calendar-check', .5], [d.card2Title || 'Beoordelingsgesprek', d.card2Time || '14:30', 'calendar-check', 1.15]].forEach(([ti, tm, ic, t0], i) => {
        const p = spr(u, t0, 1.8, .75); if (p <= 0) return;
        const x = 1060 + (1 - p) * 700, y = 230 + i * 190;
        s += g('', mgCard(x, y, 700, 150, 32) + badge(ic, x + 80, y + 75, 44, C.sky, C.blue, 1) + tf(x + 150, y + 68, ti, 36, C.ink, 800, 'start', SANS) +
          ph('clock', x + 164, y + 104, 26, C.muted, 'bold') + tf(x + 186, y + 113, tm, 26, C.muted, 600, 'start', SANS), cl(p * 1.5));
      });
      const ap = spr(u, 3.1, 2.2, .62);
      if (ap > 0) s += chip(1060, 700, d.contactLabel ? d.contactLabel[0].toUpperCase() + d.contactLabel.slice(1) + ' voor je team' : 'Eerste aanspreekpunt voor je team', { icon: 'users-three', bg: C.orange, fg: '#fff', size: 30, p: ap, scale: true }).svg;
      return s;
    }
    // ================= 5 PROFILE =================
    function s5(t) {
      const u = t - B[5];
      let s = rect(-100, -100, W + 200, H + 200, 0, C.blue);
      s += circ(240, 160, 220, C.blueD, 'opacity=".3"') + circ(1820, 980, 300, C.blueD, 'opacity=".3"');
      s += reveal(150, 450, ['Wie zoeken', 'we?'], 100, '#fff', t, B[5] + .1, {});
      const cp = spr(u, .2, 1.6, .8);
      if (cp > 0) {
        let c = mgCard(980, 210, 800, 660, 40, '#fff', .15);
        const req = d.requirementsShort || ['mbo-niveau', 'hands-on op de vloer', 'schakelt makkelijk'];
        const icons = ['graduation-cap', 'package', 'lightning'], ts = [.55, 1.7, 3.0];
        req.slice(0, 3).forEach((r, i) => {
          const p = spr(u, ts[i], 2.2, .72), y = 330 + i * 200; if (p <= 0) return;
          let row = badge(icons[i], 1080, y, 52, C.sky, C.blue, 1) + tf(1160, y + 14, r, 40, C.ink, 800, 'start', SANS);
          const ck = spr(u, ts[i] + .35, 2.6, .55); row += badge('check', 1690, y, 26, C.green, '#fff', ck, 'bold');
          if (i < 2) row += `<line x1="1040" x2="1720" y1="${y + 100}" y2="${y + 100}" stroke="${C.line}" stroke-width="2"/>`;
          c += g(`translate(${f1((1 - p) * 60)},0)`, row, cl(p * 1.5));
        });
        s += g(rise(cp, 70), c, cl(cp * 1.4));
      }
      return s;
    }
    // ================= 6 OFFER =================
    function s6(t) {
      const u = t - B[6];
      let s = rect(-100, -100, W + 200, H + 200, 0, '#fff');
      s += blob(1700, 120, 220, C.light, t, 6) + blob(200, 980, 180, C.light, t, 7);
      s += reveal(150, 250, ['Wat krijg je?'], 72, C.ink, t, B[6] + .05, {});
      const bens = d.benefits || [], ts = [.35, 3.3, 5.0, 6.9], icons = ['coins', 'sun-horizon', 'tag', 'trend-up'];
      bens.slice(0, 4).forEach((b, i) => {
        const p = spr(u, ts[i], 1.8, .72); if (p <= 0) return;
        const x = 150 + i * 410, y = 340, w = 390, h = 460;
        let c = rect(x, y, w, h, 40, i === 0 ? C.blue : C.light);
        const on = i === 0, fg = on ? '#fff' : C.ink, sub = on ? mix(C.blue, '#fff', .75) : C.muted, acc = on ? '#fff' : C.blue;
        c += badge(icons[i], x + 84, y + 94, 50, on ? mix(C.blue, '#fff', .18) : '#fff', on ? '#fff' : C.blue, spr(u, ts[i] + .15, 2.4, .6));
        let val;
        if (i === 0) { const m = cl((u - ts[i] - .2) / 1.3); val = '€' + countTo(0, 3500, m) + '–' + countTo(0, 4200, m); }
        else if (i === 1) val = countTo(0, +(b.big || 29), cl((u - ts[i] - .2) / 1.0));
        else if (i === 2) val = 'tot €' + countTo(0, 500, cl((u - ts[i] - .2) / 1.0));
        else val = null;
        if (val != null) { const fs = Math.min(i === 0 ? 54 : 96, 330 / Math.max(1, tw(val, 1) )); c += tf(x + 46, y + 270, val, fs, acc, 800, 'start', SANS); }
        else { // growth steps
          for (let k = 0; k < 3; k++) { const sp = spr(u, ts[i] + .3 + k * .15, 2.4, .65); c += rect(x + 46 + k * 92, y + 280 - (k + 1) * 46 * sp, 80, (k + 1) * 46 * sp, 12, k === 2 ? C.orange : C.sky3); }
          const fp2 = spr(u, ts[i] + .6, 2.4, .65); if (fp2 > 0) c += g(`translate(${x + 46 + 2 * 92 + 40},${y + 280 - 138 - 34}) scale(${f4(fp2)})`, ph('flag-banner', 0, 0, 48, C.blue, 'fill'));
        }
        const title = i === 0 ? (b.sub || 'bruto per maand') : i === 2 ? 'korting' : (b.title || ''), subT = i === 0 ? '' : (b.sub || '');
        const tl = wrap(title, 34, w - 92, 800);
        c += tl.map((ln, k) => tf(x + 46, y + 345 + k * 40, ln, 34, fg, 800, 'start', SANS)).join('');
        c += wrap(subT, 26, w - 92, 600).map((ln, k) => tf(x + 46, y + 350 + tl.length * 40 + 8 + k * 34, ln, 26, sub, 600, 'start', SANS)).join('');
        s += g(rise(p, 80), c, cl(p * 1.5));
      });
      return s;
    }
    // ================= 7 APPLY =================
    function s7(t) {
      const u = t - B[7];
      let s = rect(-100, -100, W + 200, H + 200, 0, C.blue);
      s += circ(960, 540, 700, C.blueD, 'opacity=".25"');
      const lp = spr(u, .15, 2.2, .7);
      if (lp > 0) s += g(`translate(960,230) scale(${f4(lp)})`, logo(T, 0, 0, 110, 'middle'));
      s += reveal(960, 490, ['Klinkt als jij?'], 112, '#fff', t, B[7] + .3, { anchor: 'middle' });
      const bp = spr(u, .9, 2.0, .65);
      const click = 2.35, press = u > click && u < click + .16 ? .93 : 1, rp = cl((u - click) / .6);
      if (bp > 0) {
        const lab = d.ctaButton || 'Solliciteer direct', bw = tw(lab, 46, 800) + 190;
        let btn = rect(-bw / 2, -58 + 8, bw, 116, 58, C.deep, 'opacity=".25"') + rect(-bw / 2, -58, bw, 116, 58, C.green) + tf(-bw / 2 + 64, 16, lab, 46, '#fff', 800, 'start', SANS) + ph('arrow-right', bw / 2 - 70, 0, 46, '#fff', 'bold');
        if (rp > 0 && rp < 1) btn += `<rect x="${f1(-bw / 2)}" y="-58" width="${f1(bw)}" height="116" rx="58" fill="none" stroke="#fff" stroke-width="${f1(8 * (1 - rp))}" opacity="${f1(1 - rp)}" transform="scale(${f4(1 + rp * .25)})"/>`;
        s += g(`translate(960,640) scale(${f4(bp * press)})`, btn);
      }
      const cu = cl((u - 1.5) / .8), cx = lerp(1500, 1020, E.inOut4(cu)), cy = lerp(1000, 660, E.inOut4(cu));
      if (u > 1.5) s += cursor(cx, cy, 1.3, C.deep, u > click && u < click + .16);
      s += g(rise(spr(u, 1.2, 2, .8), 20), tf(960, 790, d.ctaUrl || 'coolblue.nl/vacatures', 36, mix(C.blue, '#fff', .8), 700, 'middle', SANS), cl(spr(u, 1.2, 2, .8)));
      return s;
    }
    if (!PH.icons['arrow-right-bold']) PH.icons['arrow-right-bold'] = '<path fill="currentColor" d="M224.49 136.49l-72 72a12 12 0 0 1-17-17L187 140H40a12 12 0 0 1 0-24h147l-51.49-51.51a12 12 0 0 1 17-17l72 72a12 12 0 0 1 -.02 17z"/>';
    if (!PH.icons['house-fill'] && PH.icons['house-duotone']) PH.icons['house-fill'] = PH.icons['house-duotone'];

    // ================= timeline + transitions =================
    const S = [s0, s1, s2, s3, s4, s5, s6, s7];
    const TR = [
      (t, A, Bf) => circleWipe(t, B[1] - .4, .8, A, Bf, 1300, 540, C.blue),
      (t, A, Bf) => panelWipe(t, B[2] - .4, .8, A, Bf, C.orange),
      (t, A, Bf) => TRANS.zoom(t, B[3] - .4, .75, A, Bf, 876, 640),
      (t, A, Bf) => panelWipe(t, B[4] - .4, .8, A, Bf, C.blue),
      (t, A, Bf) => circleWipe(t, B[5] - .4, .8, A, Bf, 1100, 700, C.blue),
      (t, A, Bf) => panelWipe(t, B[6] - .4, .8, A, Bf, C.orange),
      (t, A, Bf) => circleWipe(t, B[7] - .4, .8, A, Bf, 345, 550, C.blue),
    ];
    const TRD = [.8, .8, .75, .8, .8, .8, .8];
    // whooshes on every transition
    TR.forEach((_, i) => sfx(B[i + 1] - .45, i % 2 ? 'whoosh' : 'swoosh', .7));
    [[.3, 'pop'], [B[1] + 1.0, 'pop'], [B[1] + 2.2, 'swoosh'], [B[2] + .4, 'pop'], [B[2] + 3.35, 'ding'], [B[3] + .5, 'pop'], [B[3] + 2.6, 'whoosh'], [B[3] + 5.2, 'whoosh'],
      [B[4] + .5, 'swoosh'], [B[4] + 1.15, 'swoosh'], [B[4] + 3.1, 'pop'], [B[5] + .9, 'tick'], [B[5] + 2.05, 'tick'], [B[5] + 3.35, 'tick'],
      [B[6] + .35, 'pop'], [B[6] + 3.3, 'pop'], [B[6] + 5.0, 'pop'], [B[6] + 6.9, 'pop'], [B[7] + 2.35, 'click'], [B[7] + 2.4, 'chime']].forEach(([tt, k]) => sfx(tt, k, .55));
    // captions
    const capList = [];
    caps.forEach((cap, i) => {
      const a = B[i] + .2, z = B[i + 1] - .25, words = cap.split(/\s+/), chunks = []; let cur = [];
      words.forEach(w => { cur.push(w); if (cur.length >= 7 || (/[.,!?:]$/.test(w) && cur.length >= 3)) { chunks.push(cur.join(' ')); cur = []; } });
      if (cur.length) { if (cur.length < 3 && chunks.length) chunks[chunks.length - 1] += ' ' + cur.join(' '); else chunks.push(cur.join(' ')); }
      let acc = 0; chunks.forEach(ch => { const n = ch.split(' ').length; capList.push([a + (z - a) * acc / words.length, a + (z - a) * (acc + n) / words.length, ch]); acc += n; });
    });
    function captions(t) {
      if (spec.captions === false) return '';
      const cc = capList.find(([a, z]) => t >= a && t < z); if (!cc) return '';
      const sz = 32, w = twF(cc[2], sz, 700, SANS) + 52, a = cl((t - cc[0]) / .12) * cl((cc[1] - t) / .08 + .3);
      return g(`translate(${W / 2},${H - 58})`, rect(-w / 2, -29, w, 58, 29, C.deep, 'opacity=".85"') + tf(0, 11, cc[2], sz, '#fff', 700, 'middle', SANS), a);
    }
    function frame(t) {
      let i = 0; while (i < 7 && t >= B[i + 1] - .4) i++;
      let s;
      const t0 = B[i] - .4;
      if (i > 0 && t < t0 + TRD[i - 1]) s = TR[i - 1](t, S[i - 1], S[i]);
      else s = S[i](t);
      return `<defs>${MG_DEFS}</defs>` + s + captions(t) + grain(T);
    }
    return { duration: dur, beats: B.slice(0, 8).map((t0, i) => ({ t0, t1: B[i + 1], vo: typeof raw[i] === 'string' ? raw[i] : raw[i].vo })), frame, captions: capList, events: ev.sort((a, b) => a.t - b.t) };
  },
};
