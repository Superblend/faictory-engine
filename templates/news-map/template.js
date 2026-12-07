// NEWS-MAP: news explainer on one real map (OpenStreetMap land data, real station coordinates).
// Only what the article says is shown: which stretch is closed, which dates, who does what, which buses stop where.
//  1 HOOK     a train runs from Zwolle and stops at Meppel; beyond it the line turns red: "9 dagen geen treinen"
//  2 DATES    month calendar: za 21 – zo 29 november fill in
//  3 WORK     push into the closed line -> the track is renewed piece by piece ("ProRail vernieuwt het spoor")
//  4 SNELBUS  route strip with its 3 stops; the stops light up on the map
//  5 STOPBUS  route strip with its 6 stops; the stops light up on the map
//  6 END      source + brand card
TEMPLATES['news-map'] = {
  build(spec, T) {
    const d = spec.data, { W, H } = STAGE, M = spec.geo.map, V = H > W; // V: vertical layout
    const B = (spec.vo && spec.vo.beats) || d.beats || [0, 3.2, 7.4, 10.8, 16.0, 21.4, 25.0];
    const dur = B[B.length - 1];
    const ev = []; const sfx = (t, k, gain = .55) => ev.push({ t: +t.toFixed(3), k, g: gain });
    const raw = spec.script, lines = raw.map(x => typeof x === 'string' ? x : (x.caption || x.vo));
    const C = { red: T.primary, ink: '#262626', grey: T.extra.ink || '#535353', water: '#D3E5F2', waterTxt: '#7FA3BF', land: '#F7F5F0', land2: '#ECE8E0', coast: '#ffffff',
      bus1: '#1F2A44', bus2: mix(T.primary, '#000', .12), soft: mix(T.primary, '#fff', .9), panel: '#FFFFFF' };
    const S = 'Sans', tw = (s, z, w = 800) => twF(s, z, w, S);
    // ---------- geography ----------
    const P = (lon, lat) => [(lon - M.bbox[0]) * M.k * M.sx, (M.bbox[3] - lat) * M.sx];
    const ST = Object.fromEntries(Object.entries(d.stations).map(([n, ll]) => [n, P(ll[0], ll[1])]));
    const catmull = (pts, n = 18) => { const out = []; for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < n; k++) { const a = k / n, a2 = a * a, a3 = a2 * a; out.push([0, 1].map(j => .5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * a + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * a2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * a3))); } } out.push(pts[pts.length - 1]); return out; };
    const polyLen = pts => { const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return L; };
    const pathD = pts => pts.map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ',' + f1(p[1])).join('');
    const along = (pts, L, f) => { const tg = cl(f) * L[L.length - 1]; let i = L.findIndex(v => v >= tg); if (i <= 0) return pts[0]; const k = (tg - L[i - 1]) / (L[i] - L[i - 1] || 1); return [lerp(pts[i - 1][0], pts[i][0], k), lerp(pts[i - 1][1], pts[i][1], k)]; };
    const CLOSED = catmull(d.railStations.map(n => ST[n])), CL_L = polyLen(CLOSED);                 // Leeuwarden -> Meppel
    const OPEN = catmull(d.openLine.map(n => ST[n])), OP_L = polyLen(OPEN);                        // Zwolle -> Meppel (trains run)
    // ---------- camera (monotone cubic: smooth, no overshoot) ----------
    function camPath(keys, t) {
      if (t <= keys[0][0]) return keys[0].slice(1); if (t >= keys[keys.length - 1][0]) return keys[keys.length - 1].slice(1);
      let i = 0; while (t > keys[i + 1][0]) i++;
      const h = keys[i + 1][0] - keys[i][0], u = (t - keys[i][0]) / h;
      return [1, 2, 3].map(j => { const sl = k => (keys[k + 1][j] - keys[k][j]) / (keys[k + 1][0] - keys[k][0]);
        const tan = k => { if (k === 0 || k === keys.length - 1) return 0; const a = sl(k - 1), b = sl(k); return a * b <= 0 ? 0 : 3 * (keys[k + 1][0] - keys[k - 1][0]) / ((2 * (keys[k + 1][0] - keys[k][0]) + (keys[k][0] - keys[k - 1][0])) / a + ((keys[k + 1][0] - keys[k][0]) + 2 * (keys[k][0] - keys[k - 1][0])) / b); };
        const m0 = tan(i) * h, m1 = tan(i + 1) * h, p0 = keys[i][j], p1 = keys[i + 1][j], u2 = u * u, u3 = u2 * u;
        return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * m1; });
    }
    const LE = ST[d.railStations[0]], ME = ST[d.railStations[d.railStations.length - 1]], ZW = ST[d.openLine[0]];
    const SX = V ? W / 2 : 1300;                                 // screen x where the line should sit (map side)
    const fx = (wx, s) => wx - (SX - W / 2) / s;                 // camera focus that puts world x at screen SX
    const midY = (LE[1] + ME[1]) / 2, midX = (LE[0] + ME[0]) / 2;
    const WORK = along(CLOSED, CL_L, .64);
    const sW = V ? .95 : .74;                                    // overview scale
    const K = [[0, 1.55, fx(ME[0], 1.55), ME[1] + 120], [1.4, 1.5, fx(ME[0], 1.5), ME[1] + 40], [B[1] - .2, sW, fx(midX, sW), midY + 90], [B[2] - .25, sW * .98, fx(midX, sW * .98), midY + 80],
      [B[2] + .55, 6.5, WORK[0], WORK[1]], [B[3] - .6, 6.5, WORK[0], WORK[1]], [B[3] + .25, sW, fx(midX, sW), midY + 60], [B[5] - .2, sW * 1.02, fx(midX, sW * 1.02), midY + 60], [dur, sW * .94, fx(midX, sW * .94), midY + 60]];
    // roll so the closed line lies horizontal in the close-up (vertical in the 9:16 layout)
    const WI = CLOSED.findIndex((p, i) => CL_L[i] >= .64 * CL_L[CL_L.length - 1]), WA = CLOSED[Math.max(0, WI - 2)], WB = CLOSED[Math.min(CLOSED.length - 1, WI + 2)];
    const angDeg = Math.atan2(WB[1] - WA[1], WB[0] - WA[0]) * 180 / Math.PI;     // line direction on screen
    const ROLL = V ? 90 - angDeg : -angDeg;
    const sm = x => { x = cl(x); return x * x * (3 - 2 * x); };
    const rollAt = t => ROLL * sm((t - (B[2] - .05)) / .6) * (1 - sm((t - (B[3] - .65)) / .6));
    // ---------- map ----------
    function mapWorld(t, s) {
      const k = 1 / s;
      let o = rect(-5000, -5000, M.w + 10000, M.h + 10000, 0, C.water);
      o += `<path d="${M.land.DEU || ''}" fill="${C.land2}" fill-rule="evenodd" stroke="${C.coast}" stroke-width="${f1(2.5 * k)}"/><path d="${M.land.NLD}" fill="${C.land}" fill-rule="evenodd" stroke="${C.coast}" stroke-width="${f1(3 * k)}"/>`;
      const wl = (n, lon, lat, size, rot = 0) => { const [x, y] = P(lon, lat); return `<text x="${f1(x)}" y="${f1(y)}" transform="rotate(${rot},${f1(x)},${f1(y)})" font-family="${S}" font-size="${f1(size * k)}" font-weight="600" font-style="italic" fill="${C.waterTxt}" letter-spacing="${f1(3 * k)}" text-anchor="middle">${n}</text>`; };
      if (s < 2.5 && t > B[2] + 1) o += wl('Waddenzee', 5.55, 53.42, 30, -12) + wl('IJsselmeer', 5.35, 52.82, 30, 0);
      const lw = Math.max(4, 8 * k);
      const rail = (pts, col, dash) => `<path d="${pathD(pts)}" fill="none" stroke="#fff" stroke-width="${f1(lw + 6 * k)}" stroke-linecap="round"/><path d="${pathD(pts)}" fill="none" stroke="${col}" stroke-width="${f1(lw)}" stroke-linecap="round" ${dash ? `stroke-dasharray="${f1(lw * 2.4)} ${f1(lw * 1.4)}"` : ''}/>`;
      o += rail(OPEN, C.grey, false);
      const red = sm((t - 1.75) / .45), dim = 1 - .55 * sm((t - B[3] - .2) / .6);
      const zq = sm((s - 2.0) / 2.2);
      if (zq > 0) o += trackWorld(t, zq);
      o += `<g opacity="${f1(dim * (1 - zq))}">` + rail(CLOSED, mix(C.grey, C.red, red), red > .5) + `</g>`;
      // "geen treinen" label along the closed stretch
      if (red > .05 && t < B[3] + .3) { const [x, y] = along(CLOSED, CL_L, .38), q = cl(red * 1.4) * (1 - sm((t - B[2] + .1) / .3)) + (t > B[3] - .1 ? sm((t - B[3]) / .3) * 0 : 0);
        if (q > .01) o += g(`translate(${f1(x + 26 * k)},${f1(y)}) scale(${f4(k)})`, rect(0, -26, tw('geen treinen', 28) + 36, 52, 26, C.red) + tf(18, 10, 'geen treinen', 28, '#fff', 800, 'start', S), q); }
      // stations
      const busOn = (n) => (t >= B[3] && t < B[4] && d.snelbus.includes(n) && stripReached('snel', n, t)) || (t >= B[4] && d.stopbus.includes(n) && stripReached('stop', n, t));
      const lab = (n, x, y, size, anchor) => `<text x="${f1(x + (anchor === 'end' ? -24 : 24) * k)}" y="${f1(y + size * .36 * k)}" font-family="${S}" font-size="${f1(size * k)}" font-weight="800" fill="${C.ink}" text-anchor="${anchor}" stroke="#fff" stroke-width="${f1(7 * k)}" paint-order="stroke" stroke-linejoin="round">${esc(n)}</text>`;
      const all = [...new Set([...d.railStations, ...d.openLine])];
      all.forEach(n => { const [x, y] = ST[n], end = n === LE || n === d.railStations[0] || n === d.railStations[d.railStations.length - 1] || n === d.openLine[0];
        const on = busOn(n), col = on ? (t >= B[4] ? C.bus2 : C.bus1) : C.ink, r = (end ? 13 : 9) * k * (on ? 1.45 : 1);
        if (s < 3) o += circ(x, y, r + 4 * k, col) + circ(x, y, r, '#fff');
        const showAll = t > B[1] + .3 && s < 2.5, show = end || on || showAll;
        if (show && s < 2.5) o += lab(n, x, y, end ? 36 : 28, d.labelLeft.includes(n) ? 'end' : 'start');
        if (on) o += g(`translate(${f1(x + (d.labelLeft.includes(n) ? 30 : -30) * k)},${f1(y - 34 * k)}) scale(${f4(k * .8)})`, circ(0, 0, 26, col) + ph('bus', 0, 0, 30, '#fff', 'fill'));
      });
      // train from Zwolle, stops at Meppel (where the closure starts)
      if (t < B[2]) { const f = E.inOut4(cl(t / 1.7)), [x, y] = along(OPEN, OP_L, .04 + .84 * f), q = 1 - sm((t - B[1] - .3) / .4);
        if (q > 0) o += g(`translate(${f1(x)},${f1(y)}) scale(${f4(k)})`, circ(0, 3, 30, '#000', 'opacity=".15"') + circ(0, 0, 30, C.ink) + ph('train', 0, 0, 34, '#fff', 'fill'), q); }
      // credit
      return o;
    }
    // track symbol in world units, matched to the close-up: sleeper every 120px, gauge 300px at zoom ZS
    const ZS = 6.5, SLP = 120 / ZS, GA = 150 / ZS, SL = 230 / ZS, SW = 64 / ZS;
    const NRM = CLOSED.map((p, i) => { const a = CLOSED[Math.max(0, i - 1)], b = CLOSED[Math.min(CLOSED.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    const offs = dd => CLOSED.map((p, i) => [p[0] + NRM[i][0] * dd, p[1] + NRM[i][1] * dd]);
    const RAIL_A = pathD(offs(GA)), RAIL_B = pathD(offs(-GA)), TOT = CL_L[CL_L.length - 1];
    const SLEEP = []; for (let dd = 0; dd < TOT; dd += SLP) { const a = along(CLOSED, CL_L, dd / TOT), b = along(CLOSED, CL_L, Math.min(1, (dd + 2) / TOT)); SLEEP.push([a, Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI]); }
    function trackWorld(t, q) {
      const renewed = t > B[3] - .6, sc = renewed ? '#DCD8D0' : '#8E7A63';
      let o = `<path d="${pathD(CLOSED)}" fill="none" stroke="#C4BEB3" stroke-width="${f1(SL * 2.6)}" stroke-linecap="round" stroke-linejoin="round"/>`;
      SLEEP.forEach(([p, a]) => { o += `<rect x="${f1(-SW / 2)}" y="${f1(-SL)}" width="${f1(SW)}" height="${f1(SL * 2)}" rx="1.2" fill="${sc}" transform="translate(${f1(p[0])},${f1(p[1])}) rotate(${f1(a)})"/>`; });
      o += `<path d="${RAIL_A}" fill="none" stroke="#7A828C" stroke-width="${f1(28 / ZS)}"/><path d="${RAIL_B}" fill="none" stroke="#7A828C" stroke-width="${f1(28 / ZS)}"/>`;
      return `<g opacity="${f1(q)}">${o}</g>`;
    }
    // ---------- track close-up: the track is renewed piece by piece (no invented machines or brands) ----------
    function track(t) {
      const u = t - B[2], horiz = !V;
      const LW = horiz ? W : H, LH = horiz ? H : W;
      let o = rect(-40, -40, LW + 400, LH + 80, 0, '#BDB8AE');
      for (let i = 0; i < 480; i++) o += circ(hash(i) * (LW + 300), hash(i + 999) * LH, 3 + hash(i + 7) * 6, ['#ADA89E', '#CBC6BC', '#A19B90'][i % 3]);
      const cy = LH / 2, gauge = 300, n = Math.ceil(LW / 120) + 5;
      for (let i = 0; i < n; i++) {
        const x = -60 + i * 120, start = .6 + i * .07, p = sm((u - start) / .35);
        const oldA = 1 - sm((u - start + .25) / .25);
        if (oldA > 0) o += rect(x, cy - 230, 64, 460, 8, '#8E7A63', `opacity="${f1(oldA)}"`);
        if (p > 0) o += g(`translate(0,${f1((1 - p) * -60)})`, rect(x, cy - 230, 64, 460, 8, '#DCD8D0') + rect(x, cy + 200, 64, 30, 0, '#C9C4BA'), p);
      }
      const railP = sm((u - .6 - n * .07 * .55) / .5);
      for (const ry of [cy - gauge / 2, cy + gauge / 2]) { o += rect(-20, ry - 14, LW + 400, 28, 6, '#7A828C', `opacity="${f1(.35 + .65 * railP)}"`) + rect(-20, ry - 9, (LW + 400) * railP, 8, 4, '#D0D6DC'); }
      let svg = g(`translate(${f1(-u * 14)},0)`, o);
      if (!horiz) svg = g(`translate(${W},0) rotate(90)`, svg);
      return svg + chip(V ? 60 : 80, V ? 260 : 150, d.workLabel || 'ProRail vernieuwt het spoor', { icon: 'wrench', bg: '#fff', fg: C.ink, iconCol: C.red, size: V ? 36 : 34, p: spr(u, .55, 2.2, .7), shadow: true }).svg;
    }
    // ---------- left panel graphics ----------
    const PX = V ? 60 : 90;                                      // panel left
    function headline(t) {
      const out = sm((t - (B[1] - .25)) / .35); if (out >= 1) return '';
      const a = spr(t, .2, 2.0, .62), b = spr(t, .45, 2.2, .72), c2 = spr(t, .7, 2.2, .72);
      let s = '';
      if (a > 0) s += g(`translate(0,${f1((1 - a) * 40)})`, tf(PX, V ? 330 : 400, d.hookBig || '9 dagen', V ? 170 : 150, C.red, 800, 'start', S), cl(a * 1.6));
      if (b > 0) s += g(`translate(0,${f1((1 - b) * 40)})`, tf(PX, V ? 440 : 500, d.hookSub || 'geen treinen', V ? 92 : 80, C.ink, 800, 'start', S), cl(b * 1.6));
      if (c2 > 0) s += g(`translate(0,${f1((1 - c2) * 30)})`, rect(PX, V ? 480 : 540, tw(d.routeLabel || 'Meppel – Leeuwarden', 36) + 44, 64, 32, C.ink) + tf(PX + 22, V ? 524 : 584, d.routeLabel || 'Meppel – Leeuwarden', 36, '#fff', 800, 'start', S), cl(c2 * 1.6));
      return g(`translate(${f1(-E.in(out) * 120)},0)`, s, 1 - out);
    }
    function calendar(t) {
      const u = t - B[1], p = spr(u, .1, 1.8, .78), out = sm((t - (B[2] - .45)) / .35);
      if (p <= 0 || out >= 1) return '';
      const w = V ? W - 120 : 660, x0 = PX, y0 = V ? 230 : 250, cw = (w - 48 - 6 * 10) / 7, rowH = 96;
      let c = rect(x0, y0 + 16, w, 470, 34, '#000', 'opacity=".1" filter="url(#blur12)"') + rect(x0, y0, w, 470, 34, '#fff');
      c += ph('calendar-x', x0 + 50, y0 + 52, 40, C.red, 'bold') + tf(x0 + 86, y0 + 66, d.calTitle || 'november 2026', 38, C.ink, 800, 'start', S);
      ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].forEach((dn, i) => { c += tf(x0 + 24 + i * (cw + 10) + cw / 2, y0 + 130, dn, 24, C.grey, 700, 'middle', S); });
      const rows = [[16, 17, 18, 19, 20, 21, 22], [23, 24, 25, 26, 27, 28, 29]];
      const closed = n => n >= 21 && n <= 29, order = n => n - 21;
      const fill = cl((u - .55) / 2.8) * 9;
      rows.forEach((row, ri) => row.forEach((n, ci) => {
        const x = x0 + 24 + ci * (cw + 10), y = y0 + 158 + ri * (rowH + 12), on = closed(n) && order(n) < fill, q = on ? spr(u, .55 + order(n) * 2.8 / 9, 3, .55) : 0;
        c += rect(x, y, cw, rowH, 16, on ? C.red : closed(n) ? C.soft : '#F3F1EC') + tf(x + cw / 2, y + rowH / 2 + 16, String(n), 44 + 4 * Math.sin(Math.PI * cl(q)), on ? '#fff' : closed(n) ? C.red : '#B8B3AA', 800, 'middle', S);
      }));
      c += tf(x0 + 24, y0 + 440, `${Math.min(9, Math.floor(fill + .001))} van 9 dagen`, 28, C.grey, 700, 'start', S);
      return g(`translate(${f1(-E.in(out) * 140)},${f1((1 - p) * 60)})`, c, cl(p * 1.5) * (1 - out));
    }
    // route strips: stops in order, a bus rides along and pauses at each stop
    const STRIP = { snel: d.snelbus, stop: d.stopbus };
    const stripT = (key, t) => { const t0 = key === 'snel' ? B[3] + .9 : B[4] + .7, dd = key === 'snel' ? 3.0 : 3.9; return cl((t - t0) / dd); };
    const stripPos = (key, f) => { const n = STRIP[key].length - 1, seg = f * n, i = Math.min(n - 1, Math.floor(seg)), u = seg - i; return (i + sm(cl((u - .25) / .75))) / n; }; // dwell at stops
    const stripReached = (key, name, t) => { const i = STRIP[key].indexOf(name); return i >= 0 && stripPos(key, stripT(key, t)) * (STRIP[key].length - 1) >= i - .02; };
    function strip(key, t, y, col, label, sub) {
      const t0 = key === 'snel' ? B[3] : B[4], p = spr(t, t0 + .05, 2.0, .75); if (p <= 0) return '';
      const stops = STRIP[key], w = V ? W - 160 : 640, x0 = PX + 30, f = stripPos(key, stripT(key, t));
      let s = chip(PX, y, label, { icon: 'bus', bg: col, fg: '#fff', size: 38, p: 1 }).svg + tf(PX + 6, y + 70, sub, 28, C.grey, 700, 'start', S);
      const ly = y + 170, n = stops.length - 1;
      s += rect(x0, ly - 6, w, 12, 6, mix(col, '#fff', .8)) + rect(x0, ly - 6, w * f, 12, 6, col);
      stops.forEach((nm, i) => { const x = x0 + w * i / n, reached = f * n >= i - .02, big = i === 0 || i === n;
        s += circ(x, ly, big ? 18 : 13, reached ? col : '#fff') + `<circle cx="${f1(x)}" cy="${ly}" r="${big ? 18 : 13}" fill="none" stroke="${col}" stroke-width="5"/>`;
        const above = i % 2 === 1 && n > 3 && i !== n, ty = above ? ly - 34 : ly + 54;
        s += tf(x, ty, nm, n > 3 ? 24 : 30, reached ? C.ink : C.grey, 800, i === 0 ? 'start' : i === n ? 'end' : 'middle', S, i === 0 ? `dx="-18"` : i === n ? `dx="18"` : ''); });
      const bx = x0 + w * f; s += g(`translate(${f1(bx)},${ly})`, circ(0, 0, 30, col) + circ(0, 0, 30, 'none', 'stroke="#fff" stroke-width="5"') + ph('bus', 0, 0, 32, '#fff', 'fill'));
      return g(`translate(0,${f1((1 - p) * 50)})`, s, cl(p * 1.5));
    }
    function buses(t) {
      if (t < B[3] - .1 || t > B[5] + .4) return '';
      const out = sm((t - (B[5] - .2)) / .4);
      let s = rect(PX - 30, V ? 210 : 150, V ? W - 60 : 760, V ? 760 : 790, 34, '#fff', `opacity="${f1(.95 * cl((t - B[3] + .1) / .3))}"`);
      s += tf(PX, V ? 290 : 230, d.busTitle || 'NS zet bussen in', 44, C.ink, 800, 'start', S);
      s += strip('snel', t, V ? 360 : 300, C.bus1, d.snelLabel || 'Snelbus', d.snelSub || 'rijdt alleen naar deze stations');
      s += strip('stop', t, V ? 640 : 610, C.bus2, d.stopLabel || 'Stopbus', d.stopSub || 'stopt op elk station');
      return g(`translate(${f1(-E.in(out) * 140)},0)`, s, 1 - out);
    }
    function endCard(t) {
      const u = t - B[5], p = spr(u, .5, 1.6, .8); if (p <= 0) return '';
      let c = rect(0, 0, W, H, 0, C.red, `opacity="${f1(cl(p * 1.4))}"`);
      const yy = H / 2 + (1 - p) * 60;
      c += g(`translate(${W / 2},${f1(yy - 150)}) scale(${f4(spr(u, .8, 2.4, .6))})`, circ(0, 0, 60, '#fff') + ph('train', 0, 0, 70, C.red, 'fill'));
      c += g('', tf(W / 2, yy + 20, d.brandWord || 'Treinreiziger.nl', V ? 96 : 110, '#fff', 800, 'middle', S) + tf(W / 2, yy + 90, d.endLine || 'Meer reisnieuws', 46, mix(C.red, '#fff', .82), 700, 'middle', S), cl(p * 1.5));
      c += tf(W / 2, H - (V ? 300 : 120), `Bron: ${d.source || 'Treinreiziger.nl'}`, 26, mix(C.red, '#fff', .7), 600, 'middle', S);
      return c;
    }
    // ---------- captions: word by word, keywords on red ----------
    const HL = (d.highlight || []).map(w => w.toLowerCase());
    const chunks = capChunks(spec, lines, B, { lead: .12, tail: .18, split: words => { const out = [], maxN = V ? 3 : 6; let k = 0;
      while (k < words.length) { let n = Math.min(maxN, words.length - k); if (words.length - k - n === 1) n = Math.max(1, n - 1);
        for (let j = k + 1; j < k + n; j++) if (/[,.]$/.test(words[j - 1]) && j - k >= 2) { n = j - k; break; }
        out.push(words.slice(k, k + n)); k += n; } return out; } });
    function captions(t) {
      if (t > B[5] + .5) return '';
      const c = chunks.find(q => t >= q.a && t < q.z); if (!c) return '';
      let size = V ? 62 : 42; const gap = V ? 16 : 12, maxW = V ? 900 : 1100;
      let ws = c.words.map(w => ({ w, wd: tw(w, size) })), total = ws.reduce((s2, q) => s2 + q.wd, 0) + gap * (ws.length - 1);
      if (total > maxW) { size *= maxW / total; ws = c.words.map(w => ({ w, wd: tw(w, size) })); total = maxW; }
      const y = V ? 1600 : H - 70, x0 = W / 2 - total / 2;
      let x = x0, s = '', vis = 0;
      ws.forEach((q, i) => { if (t >= c.wt[i] - .02) vis = x + q.wd - x0; x += q.wd + gap; });
      s += rect(x0 - 24, y - size * 1.0, vis + 48, size * 1.42, 18, C.ink, `opacity="${f1(.9 * cl(spr(t, c.a, 4, .7) * 2))}"`);
      x = x0;
      ws.forEach((q, i) => { const tt = c.wt[i] - .02, p = spr(t, tt, 4, .6); if (t < tt) { x += q.wd + gap; return; }
        const key = HL.includes(q.w.toLowerCase().replace(/[.,!?]/g, ''));
        if (key) s += rect(x - 8, y - size * .88, q.wd + 16, size * 1.18, 10, C.red, `opacity="${f1(cl(p * 1.4))}"`);
        s += g(`translate(0,${f1((1 - cl(p)) * 12)})`, `<text x="${f1(x)}" y="${f1(y)}" font-family="${S}" font-size="${f1(size)}" font-weight="800" fill="#fff">${esc(q.w)}</text>`, cl(p * 1.6));
        x += q.wd + gap; });
      return s;
    }
    const bug = () => rect(48, 44, tw('REISNIEUWS', 24) + 40, 50, 8, C.red) + tf(68, 78, 'REISNIEUWS', 24, '#fff', 800, 'start', S) + tf(48 + tw('REISNIEUWS', 24) + 58, 80, d.brandWord || 'Treinreiziger.nl', 30, C.ink, 800, 'start', S, 'stroke="#fff" stroke-width="6" paint-order="stroke"');
    // ---------- frame ----------
    const tIn = B[2] + .5, tOut = B[3] - .55;
    function frame(t) {
      const [s, x, y] = camPath(K, t), hx = Math.sin(t * .4) * 2.5, hy = Math.cos(t * .33) * 2.5;
      let o = `<g transform="translate(${f1(W / 2 + hx)},${f1(H / 2 + hy)}) rotate(${f1(rollAt(t))}) scale(${f4(s)}) translate(${f1(-x)},${f1(-y)})">${mapWorld(t, s)}</g>`;
      if (!V) o += `<defs><linearGradient id="pfade" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".92"/><stop offset=".62" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>` + rect(0, 0, 1000, H, 0, 'url(#pfade)', `opacity="${f1(1 - sm((t - B[2] + .1) / .3) + sm((t - B[3] + .3) / .3))}"`);
      const inP = cl((t - tIn) / .28), outP = cl((t - tOut) / .28);
      if (t > tIn && t < tOut + .35) { const a = inP * (1 - outP), z = t < tOut ? lerp(1.06, 1, E.out(inP)) : lerp(1, 1.06, E.in(outP)); o += g(`translate(${W / 2},${H / 2}) scale(${f4(z)}) translate(${-W / 2},${-H / 2})`, track(t), a); }
      o += headline(t) + calendar(t) + buses(t) + endCard(t);
      if (t < B[5] + .6) o += bug() + tf(W - 24, H - 18, M.credit || '© OpenStreetMap-bijdragers', 16, '#8a8a8a', 600, 'end', S);
      return `<defs>${MG_DEFS}</defs>` + o + captions(t) + grain(T);
    }
    [[.2, 'whoosh'], [1.75, 'thud'], [B[1] + .1, 'swoosh'], ...Array.from({ length: 9 }, (_, i) => [B[1] + .55 + i * 2.8 / 9, 'tick']), [B[2] + .1, 'whoosh'], [B[3] - .55, 'whoosh'],
      [B[3] + .25, 'swoosh'], ...d.snelbus.map((_, i) => [B[3] + .9 + i * 3.0 / (d.snelbus.length - 1), 'pop']), ...d.stopbus.map((_, i) => [B[4] + .7 + i * 3.9 / (d.stopbus.length - 1), 'pop']), [B[5] + .5, 'swoosh'], [B[5] + .8, 'chime']].forEach(([tt, k]) => sfx(tt, k));
    return { duration: dur, beats: B.slice(0, B.length - 1).map((t0, i) => ({ t0, t1: B[i + 1], vo: lines[i] || '' })), frame, captions: chunks.map(c => [c.a, c.z, c.text]), events: ev.sort((a, b) => a.t - b.t) };
  },
};
