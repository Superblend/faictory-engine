// FAiCTORY template: VACANCY → "ROUTE" film (Brand-tinted Flat style, 16:9)
// Director's beat sheet (one continuous world, no hard cuts, the parcel is the anchor object):
//  1 HOOK      parcel drops onto the route, the brand smile appears          "Elk pakket met een glimlach?"
//  2 ROLE      camera pulls back: the hub, the vans, your team               role + location
//  3 MORNING   zoom through the dock door: start-up meeting, team scores     daily start + scores
//  4 ON ROUTE  pan: vans leave through the dock window, conveyor, laptop     admin/analysis + floor
//  5 PEOPLE    zoom into the laptop: interview cards → you at the centre     interviews + first contact
//  6 YOU       centre node becomes the parcel, a label prints your profile   requirements
//  7 YOU GET   the parcel opens, benefits come out                           salary, leave, discount, growth
//  8 APPLY     the parcel lands in a phone, thumb taps apply, logo reveal    CTA
TEMPLATES['vacancy-route'] = {
  build(spec, T) {
    const d = spec.data, c = flatPalette(T), { W, H } = STAGE;
    const B = (spec.vo && spec.vo.beats) || [0, 4.4, 9.6, 15.6, 23.2, 29.2, 34.4, 43.4, 49.0];
    const dur = B[8];
    const ev = []; const sfx = (t, k, gain = 1) => ev.push({ t: +t.toFixed(3), k, g: gain });
    const raw = spec.script, caps = raw.map(x => typeof x === 'string' ? x : (x.caption || x.vo));

    // ---------- camera helpers ----------
    function camAt(keys, t) {
      let k0 = keys[0], k1 = keys[keys.length - 1];
      for (let i = 0; i < keys.length - 1; i++) if (t >= keys[i][0] && t <= keys[i + 1][0]) { k0 = keys[i]; k1 = keys[i + 1]; break; }
      const p = t <= keys[0][0] ? 0 : t >= keys[keys.length - 1][0] ? 1 : (k1[0] > k0[0] ? E.io(cl((t - k0[0]) / (k1[0] - k0[0]))) : 1);
      if (t <= keys[0][0]) return { s: keys[0][1], fx: keys[0][2], fy: keys[0][3] };
      if (t >= keys[keys.length - 1][0]) { const k = keys[keys.length - 1]; return { s: k[1], fx: k[2], fy: k[3] }; }
      return { s: lerp(k0[1], k1[1], p), fx: lerp(k0[2], k1[2], p), fy: lerp(k0[3], k1[3], p) };
    }
    const drift = t => [Math.sin(t * .37) * 4 + Math.sin(t * .91) * 1.5, Math.cos(t * .31) * 3];
    const wrapCam = (cs, t, svg, k = 1) => { const [hx, hy] = drift(t); const s = 1 + (cs.s - 1) * k; return `<g transform="translate(${f1(W / 2 + hx)},${f1(H / 2 + hy)}) scale(${f4(s)}) translate(${f1(-cs.fx)},${f1(-cs.fy)})">${svg}</g>`; };
    const toScreen = (cs, x, y) => [W / 2 + (x - cs.fx) * cs.s, H / 2 + (y - cs.fy) * cs.s];
    const bgFlat = col => rect(-3000, -3000, 12000, 9000, 0, col);
    const cloud = (x, y, s, col) => g(tr(x, y, s), circ(0, 0, 60, col) + circ(70, 10, 48, col) + circ(-64, 16, 40, col) + rect(-104, 16, 222, 44, 22, col));
    const tree = (x, y, s, t, i) => g(tr(x, y, s), `<ellipse cx="0" cy="4" rx="70" ry="12" fill="${c.navy}" opacity=".12"/>` + rect(-9, -110, 18, 112, 6, c.blueDD) + g(`rotate(${f1(Math.sin(t * 1.3 + i) * 1.5)} 0 -110)`, circ(0, -170, 78, c.sky4) + circ(-38, -140, 52, c.sky4) + circ(40, -136, 56, c.sky4) + pth('M-60,-150 Q-40,-210 10,-226 Q-30,-196 -30,-140Z', c.sky3, 'opacity=".7"') + circ(28, -150, 60, 'url(#ht)', 'opacity=".14"')));

    function racks(x, y, t) { // warehouse shelving with parcels, origin bottom-left
      let r = '';
      for (let k = 0; k < 3; k++) { const yy = y - 150 - k * 170; r += rect(x, yy, 520, 14, 4, c.sky4); for (let i = 0; i < 5; i++) { const sz = .26 + hash(k * 7 + i) * .1; if (hash(k * 13 + i * 3) > .25) r += parcel(c, x + 50 + i * 100, yy, sz, { smile: 1 }); } }
      r += rect(x, y - 520, 16, 520, 4, c.sky4) + rect(x + 504, y - 520, 16, 520, 4, c.sky4);
      return g('', r, .9);
    }
    // ====================== SCENE A: outside (beats 1–2) ======================
    const GROUND = 860, ROAD = 925, DOOR = [1545, 775];
    const A_KEYS = [[B[0], 2.3, 320, 742], [B[0] + 3.1, 2.3, 345, 742], [B[1] + 1.3, 1.0, 1400, 610], [B[2] - .45, 1.07, 1480, 650]];
    function parcelA(t) {
      const tDrop = B[0] + .25, tLand = B[0] + .75, tGo = B[0] + 3.0, tArrive = B[1] + 1.8;
      let x = 300, y = ROAD, sq = 0, s = 1, op = 1;
      if (t < tLand) { const q = cl((t - tDrop) / (tLand - tDrop)); y = lerp(-500, ROAD, E.in(q)); sq = -.35 * q; }
      else { const k = t - tLand; sq = Math.exp(-k * 7) * Math.cos(k * 26) * .9; }
      if (t > tGo) { const q = E.io(cl((t - tGo) / (tArrive - tGo))); x = lerp(300, 1545, q); }
      if (t > tArrive) { const q = cl((t - tArrive) / .5); y = lerp(ROAD, GROUND + 2, E.io(q)); s = lerp(1, .78, q); op = 1 - cl((t - tArrive - .35) / .25); }
      const smile = .15 + .85 * E.back(cl((t - B[0] - 1.05) / .45));
      return g('', parcel(c, x, y, s, { squash: sq, smile }), op);
    }
    function worldA(t) {
      let s = '';
      s += rect(-3000, GROUND, 9000, 2000, 0, c.sky2) + rect(-3000, ROAD - 40, 9000, 90, 0, c.sky3, 'opacity=".55"');
      s += tree(-80, GROUND, 1.0, t, 1) + tree(2240, GROUND, 1.1, t, 2) + tree(2460, GROUND, .8, t, 3) + tree(-420, GROUND, .9, t, 4);
      const doorOpen = E.io(cl((t - B[1] - 1.0) / .6));
      s += hub(c, T, 1150, GROUND, 1, doorOpen);
      s += route(`M-600,${ROAD} L1400,${ROAD} Q1545,${ROAD} 1545,${GROUND - 10}`, c.orange, cl((t - B[0] - .9) / 3.2), 9, 2400);
      s += van(c, T, 930, GROUND + 22, .95, 1, t) + van(c, T, 2180, GROUND + 26, .95, -1, t);
      // your team, above the vans
      const tTeam = B[1] + 2.0;
      for (let i = 0; i < 5; i++) { const p = pop(t, tTeam + i * .12, .45); if (p > 0) s += g(tr(560 + i * 118, 600, p), avatarDisc(c, 0, 0, 48, i + 1)); }
      if (t > tTeam + .5) s += hand(640, 528, d.teamLabel || 'jouw team', 54, c.blueDD, P(t, tTeam + .5, .6, 'lin'), -4);
      s += g('', `<path d="M560,656 L560,700 M1030,656 L1030,700" stroke="${c.sky4}" stroke-width="4" stroke-dasharray="4 8"/>`, P(t, tTeam + .7, .4));
      // Almere pin
      const pp = pop(t, B[1] + 1.1, .5);
      if (pp > 0) s += g(tr(1260, 430, pp), pth('M0,40 C-26,10 -36,-6 -36,-22 A36,36 0 0 1 36,-22 C36,-6 26,10 0,40Z', c.orange) + circ(0, -22, 13, '#fff')) + hand(1310, 418, d.city || 'Almere', 64, c.blueDD, P(t, B[1] + 1.3, .6, 'lin'), -3);
      s += parcelA(t);
      return s;
    }
    function skyA(t, cs) {
      let s = bgFlat(c.sky);
      const far = cloud(300, 260, 1.2, c.white) + cloud(1300, 180, .9, c.white) + cloud(2200, 300, 1.3, c.white) + cloud(-500, 220, 1, c.white);
      s += wrapCam(cs, t, g(`translate(${f1(Math.sin(t * .2) * 30)},0)`, far, .9), .35);
      s += wrapCam(cs, t, pth('M-1500,880 Q-800,620 0,800 Q700,640 1500,800 Q2300,620 3200,820 L3200,1400 L-1500,1400Z', c.sky2, 'opacity=".55"'), .6);
      return s;
    }
    function sceneA(t) {
      const cs = camAt(A_KEYS, t);
      let s = skyA(t, cs) + wrapCam(cs, t, worldA(t));
      // screen overlays
      const hookOut = cl((t - B[0] - 3.3) / .4);
      if (t < B[0] + 3.8) {
        FONT.fam = 'Slab';
        const k = kinetic(130, 210, d.hookText, 96, 900, c.ink, t, B[0] + .9, { hl: (d.hookHighlight || '').split(' '), hlCol: c.orange, maxLines: 2, weight: 800, stagger: .09 });
        FONT.fam = 'Brand';
        s += g(`translate(0,${f1(-60 * E.in(hookOut))})`, k.svg, 1 - hookOut);
        s += g('', hand(1360, 380, d.hookNote || 'jij?', 84, c.orange, P(t, B[0] + 2.0, .45, 'lin'), -8) + arrowHand(1380, 420, 1250, 520, .25, c.orange, P(t, B[0] + 2.35, .45), 7), 1 - hookOut);
      }
      const cp = pop(t, B[1] + .6, .5), cOut = cl((t - B[2] + 1.1) / .35);
      if (cp > 0 && cOut < 1) {
        const rs = Math.min(46, 46 * 600 / twF(d.role, 46, 800, 'Slab')); const inner = tf(-286, -12, d.role, rs, c.ink, 800, 'start', 'Slab') + tf(-286, 38, d.roleSub, 28, c.muted, 600, 'start', 'Sans') + rect(-320, -75, 10, 150, 5, c.orange);
        s += g(`translate(0,${f1(-40 * E.in(cOut))})`, skewCard(470, 150, 680, 150, '#fff', inner, -4, 0), cp * (1 - cOut));
      }
      return s;
    }
    sfx(B[0] + .75, 'thud', 1.1); sfx(B[0] + 1.05, 'pop', .6); sfx(B[0] + .9, 'swoosh', .5); sfx(B[0] + 2.0, 'scribble', .5);
    sfx(B[0] + 3.0, 'whoosh', .8); sfx(B[1] + .6, 'pop', .7); sfx(B[1] + 1.0, 'rollup', .6); sfx(B[1] + 1.1, 'pop', .5);
    for (let i = 0; i < 5; i++) sfx(B[1] + 2.0 + i * .12, 'pop', .45); sfx(B[1] + 2.5, 'scribble', .4);

    // ====================== SCENE I: inside the hub (beats 3–4) ======================
    const LAP = [3650, 760], LAPS = .9, LAPSCR = [3650, 760 - 187 * .9];
    const I_KEYS = [[B[2] - .3, 1.36, 860, 600], [B[3] - .3, 1.24, 880, 575], [B[3] + 1.3, 1.12, 2420, 470], [B[3] + 2.5, 1.12, 2420, 470], [B[3] + 3.5, 1.22, 3500, 590], [B[3] + 5.0, 1.15, 2950, 640], [B[4] - .45, 1.2, 3650, 560]];
    const SCORES = [.62, .8, .42, .88];
    function dash(w, h, t, t0) { // laptop/dashboard screen (same in scene I and the start of scene U)
      let s = rect(0, 0, w, h, 0, '#fff') + rect(0, 0, w, h * .14, 0, c.sky) + circ(w * .05, h * .07, h * .025, c.orange) + rect(w * .09, h * .055, w * .25, h * .03, 4, c.sky4);
      const bars = [.5, .72, .58, .86, .66, .92];
      bars.forEach((v, i) => { const q = E.out(cl((t - t0 - i * .12) / .5)); s += rect(w * .07 + i * w * .085, h * .9 - h * .55 * v * q, w * .06, h * .55 * v * q, 4, i === 5 ? c.orange : c.blue); });
      const lp = cl((t - t0 - .6) / 1.0), pts = [[.62, .72], [.7, .62], [.78, .66], [.86, .44], [.94, .3]].map(([x, y]) => [x * w, y * h]);
      const L = 400; s += `<path d="M${pts.map(p => f1(p[0]) + ',' + f1(p[1])).join(' L')}" fill="none" stroke="${c.green}" stroke-width="${f1(h * .025)}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${L}" stroke-dashoffset="${f1(L * (1 - lp))}"/>`;
      return s;
    }
    function worldI(t) {
      let s = rect(-2000, -2000, 8000, 2720, 0, c.sky) + rect(-2000, 720, 8000, 2000, 0, c.sky2) + rect(-2000, 716, 8000, 8, 0, c.sky3);
      for (let x = -400; x < 4400; x += 320) s += rect(x, 80, 6, 636, 3, c.sky2);
      // --- standup ---
      const t3 = B[2];
      // wall clock 08:00
      s += racks(1330, 716, t) + circ(1180, 300, 62, '#fff') + circ(1180, 300, 62, 'none', `stroke="${c.blueDD}" stroke-width="10"`) + `<path d="M1180,300 L1180,258 M1180,300 L1212,300" stroke="${c.ink}" stroke-width="8" stroke-linecap="round"/>` + circ(1180, 300, 7, c.orange);
      s += hand(1050, 430, d.morningLabel || 'startoverleg', 58, c.blueDD, P(t, t3 + .5, .8, 'lin'), -3);
      // scoreboard
      const sb = SCORES.map((v, i) => { const grow = i === 2 ? lerp(v, .78, E.back(cl((t - t3 - 3.9) / .6))) : v; const q = E.out(cl((t - t3 - 1.0 - i * .18) / .6)); return rect(-150 + i * 82, 100 - 190 * grow * q, 56, 190 * grow * q, 6, i === 2 ? c.orange : c.blue); }).join('');
      const sbIn = tf(-170, -106, d.scoreLabel || 'Teamscore', 34, c.ink, 800, 'start', 'Slab') + rect(-170, 110, 340, 4, 2, c.sky3) + sb;
      s += skewCard(360, 390, 420, 330, '#fff', sbIn, -6, 0);
      if (t > t3 + 3.9) s += arrowHand(560, 250, 432, 318, .25, c.orange, P(t, t3 + 3.9, .5), 6) + hand(530, 222, d.betterLabel || 'beter!', 56, c.orange, P(t, t3 + 4.1, .5, 'lin'), -6);
      // team behind the table
      const ax = [650, 790, 930, 1070, 1210];
      ax.forEach((x, i) => { const bob = Math.sin(t * 2.2 + i) * 2; s += avatar(c, x, 772 + bob, .92, i, { you: i === 0 }); });
      if (t > t3 + .9) s += hand(560, 560, d.youLabel || 'jij', 52, c.orange, P(t, t3 + .9, .4, 'lin'), -6);
      s += poly([[560, 744], [1360, 744], [1420, 804], [500, 804]], '#fff') + rect(500, 804, 920, 30, 6, c.sky3) + rect(540, 834, 18, 110, 6, c.sky4) + rect(1360, 834, 18, 110, 6, c.sky4);
      s += parcel(c, 1290, 796, .42, { smile: 1 });
      [[1, 2.0], [3, 2.5]].forEach(([i, ts]) => { const bp = pop(t, t3 + ts, .35), out = cl((t - t3 - ts - 1.4) / .3); if (bp > 0 && out < 1) s += g('', bubble(c, ax[i] + 20, 590, bp * .9, i === 1 ? c.blue : c.orange, t), 1 - out); });
      // --- on route: dock window, conveyor, desk ---
      const t4 = B[3];
      s += rect(2040, 160, 760, 450, 20, c.navy);
      const wid = uid('win');
      s += `<clipPath id="${wid}"><rect x="2060" y="180" width="720" height="410" rx="10"/></clipPath><g clip-path="url(#${wid})">` + rect(2060, 180, 720, 410, 0, mix(c.sky, '#fff', .3)) + cloud(2250, 260, .5, '#fff') + cloud(2600, 230, .4, '#fff') +
        rect(2060, 470, 720, 140, 0, c.sky2) + route(`M2060,540 L2780,540`, c.orange, 1, 7, 800) +
        [0, 1].map(k => { const q = cl((t - t4 - .3 - k * .5) / 2.0); const x = lerp(1900, 3000, E.in(q)); return van(c, T, x, 566 - k * 40, .62 - k * .1, 1, t, { moving: q > 0 && q < 1 }); }).join('') + tree(2700, 470, .45, t, 7) + '</g>';
      s += rect(2030, 150, 780, 30, 10, c.blueDD);
      s += hand(2150, 120, d.onRouteLabel || 'onderweg!', 60, c.orange, P(t, t4 + .6, .6, 'lin'), -3);
      s += racks(2900, 716, t);
      // conveyor + parcels
      const belt = conveyor(c, 1960, 800, 1380, t);
      let small = '';
      for (let i = 0; i < 7; i++) { const x = 1980 + ((t * 90 + i * 210) % 1400); small += parcel(c, x, 800, .3, { smile: 1 }); }
      const ax2 = lerp(2000, 3180, E.io(cl((t - t4 - .2) / 4.6)));
      s += avatar(c, 3160, 818, 1.18, 0, { you: true });
      s += small + parcel(c, ax2, 800, .44, { smile: 1 }) + belt;
      s += hand(2420, 690, d.floorLabel || 'meehelpen op de vloer', 52, c.blueDD, P(t, t4 + 5.0, .7, 'lin'), -3);
      // desk + laptop
      s += poly([[3420, 750], [3930, 750], [3970, 790], [3380, 790]], '#fff') + rect(3380, 790, 590, 26, 6, c.sky3) + rect(3410, 816, 18, 120, 6, c.sky4) + rect(3920, 816, 18, 120, 6, c.sky4);
      s += laptop(c, LAP[0], LAP[1], LAPS, (w, h) => dash(w, h, t, t4 + 2.6));
      s += hand(3480, 360, d.adminLabel || 'administratie & analyses', 50, c.blueDD, P(t, t4 + 2.8, .8, 'lin'), -3);
      return s;
    }
    const sceneI = t => wrapCam(camAt(I_KEYS, t), t, worldI(t));
    sfx(B[2] - .45, 'whoosh', .9); sfx(B[2] + .5, 'scribble', .4); for (let i = 0; i < 4; i++) sfx(B[2] + 1.0 + i * .18, 'tick', .5);
    sfx(B[2] + 2.0, 'pop', .5); sfx(B[2] + 2.5, 'pop', .5); sfx(B[2] + 3.9, 'ding', .7); sfx(B[2] + 4.1, 'scribble', .4);
    sfx(B[3] - .1, 'whoosh', .6); sfx(B[3] + .3, 'van', .8); sfx(B[3] + .6, 'scribble', .4); sfx(B[3] + 2.6, 'whoosh', .5);
    for (let i = 0; i < 6; i++) sfx(B[3] + 2.6 + i * .12, 'tick', .35); sfx(B[3] + 2.8, 'scribble', .4); sfx(B[3] + 5.0, 'scribble', .4); sfx(B[4] - .45, 'whoosh', .9);

    // ====================== SCENE U: inside the laptop (beat 5) ======================
    const NET = [960, 520], NETR = [440, 250];
    const netPos = i => { const a = -Math.PI / 2 + i * Math.PI * 2 / 6 + .3; return [NET[0] + Math.cos(a) * NETR[0], NET[1] + Math.sin(a) * NETR[1]]; };
    function uiElems(t) {
      const t5 = B[4]; let s = '';
      // the dashboard we zoomed into slides away
      const dOut = cl((t - t5 - .2) / .5);
      if (dOut < 1) s += g(`translate(${f1(260 - 900 * E.in(dOut))},150)`, rect(-20, -20, 1440, 820, 30, c.navy) + dash(1400, 780, t, B[3] + 2.6), 1 - dOut);
      // interview cards
      const cOut = cl((t - t5 - 2.7) / .4);
      [[700, 440, d.card1Title || 'Sollicitatiegesprek', d.card1Time || 'ma 10:00', 2, .5, 1.9], [1240, 610, d.card2Title || 'Beoordelingsgesprek', d.card2Time || 'do 14:30', 3, 1.3, 2.4]].forEach(([x, y, ti, tm, av, tin, tck]) => {
        const p = pop(t, t5 + tin, .5); if (p <= 0 || cOut >= 1) return;
        const inner = rect(-260, -115, 520, 62, 18, c.blue) + rect(-260, -70, 520, 18, 0, c.blue) + g('translate(-222,-84) scale(1.05)', icon('cal', 1, '#fff', 4)) + tf(-188, -72, tm, 28, '#fff', 700, 'start', 'Sans') +
          tf(-226, 0, ti, Math.min(38, 38 * 380 / twF(ti, 38, 800, 'Slab')), c.ink, 800, 'start', 'Slab') + rect(-226, 30, 230, 12, 6, c.sky3) + rect(-226, 56, 160, 12, 6, c.sky3) + avatarDisc(c, 180, 40, 46, av) + drawCheck(-20, 50, 1.4, P(t, t5 + tck, .4), c.green, 7);
        s += g(`translate(0,${f1(-120 * E.in(cOut))})`, skewCard(x, y, 520, 230, '#fff', inner, -6, 0), cl(p * 1.5) * (1 - cOut));
      });
      // first point of contact: you at the centre of the team
      const nIn = t5 + 2.9, nOut = cl((t - B[5] + .45) / .4);
      if (t > nIn) {
        const k = 1 - E.in(nOut);
        for (let i = 0; i < 6; i++) {
          const [x, y] = netPos(i), lp = cl((t - nIn - .1 - i * .06) / .5);
          const ex = lerp(NET[0], x, k), ey = lerp(NET[1], y, k);
          s += `<line x1="${f1(NET[0])}" y1="${f1(NET[1])}" x2="${f1(lerp(NET[0], ex, lp))}" y2="${f1(lerp(NET[1], ey, lp))}" stroke="${c.sky4}" stroke-width="5" stroke-dasharray="3 12" stroke-linecap="round"/>`;
          const ap = pop(t, nIn + i * .08, .45); if (ap > 0) s += g(tr(ex, ey, ap * k), avatarDisc(c, 0, 0, 56, i + 1));
        }
        [[0, .8], [3, 1.3], [1, 1.8], [4, 2.3], [2, 2.7]].forEach(([i, dt]) => { const q = cl((t - nIn - dt) / .55); if (q <= 0 || q >= 1 || nOut > 0) return; const [x, y] = netPos(i); s += bubble(c, lerp(x, NET[0], E.io(q)) + 20, lerp(y, NET[1], E.io(q)) - 10, .55, i % 2 ? c.orange : c.blue, t); });
        const pulse = Math.max(0, ...[.8, 1.3, 1.8, 2.3, 2.7].map(dt => { const q = t - nIn - dt - .55; return q > 0 && q < .35 ? 1 - q / .35 : 0; }));
        const cp = pop(t, nIn, .5) * (1 - E.in(nOut));
        if (cp > 0) s += g(tr(NET[0], NET[1], cp * (1 + .1 * pulse)), avatarDisc(c, 0, 0, 92, 0, { you: true, ring: c.orange }));
        s += g('', hand(NET[0], NET[1] + 330, d.contactLabel || 'het eerste aanspreekpunt', 56, c.orange, P(t, nIn + .7, .8, 'lin'), -2, 'middle'), 1 - nOut);
      }
      return s;
    }
    const sceneU = t => bgFlat(c.sky) + dotGrid(W, H, c.blue, .06) + uiElems(t);
    sfx(B[4] + .5, 'pop', .6); sfx(B[4] + 1.3, 'pop', .6); sfx(B[4] + 1.9, 'ding', .5); sfx(B[4] + 2.4, 'ding', .5); sfx(B[4] + 2.7, 'whoosh', .5);
    for (let i = 0; i < 6; i++) sfx(B[4] + 2.9 + i * .08, 'pop', .35); [.8, 1.3, 1.8, 2.3, 2.7].forEach(dt => sfx(B[4] + 2.9 + dt + .55, 'tick', .45)); sfx(B[4] + 3.6, 'scribble', .4);

    // ====================== SCENE P: the parcel (beats 6–8) ======================
    const REQ = d.requirementsShort;
    const BEN = d.benefits;
    function labelSvg(t) {
      let l = rect(-130, -10, 260, 300, 10, '#fff') + rect(-130, -10, 260, 56, 10, c.blue) + rect(-130, 30, 260, 16, 0, c.blue) + tf(0, 30, d.profileTitle || 'PROFIEL', 30, '#fff', 800, 'middle', 'Slab');
      REQ.forEach((r, i) => { const y = 92 + i * 66; const ck = P(t, B[5] + 1.4 + i * .9, .35); l += rect(-108, y - 24, 34, 34, 8, ck > 0 ? c.green : '#fff', `stroke="${ck > 0 ? c.green : c.sky4}" stroke-width="4"`) + drawCheck(-91, y - 7, .62, ck, '#fff', 7) + tf(-60, y + 2, r, 23, c.ink, 700, 'start', 'Sans'); });
      return l;
    }
    function sceneP(t) {
      const t6 = B[5], t7 = B[6], t8 = B[7];
      let s = bgFlat(c.sky) + dotGrid(W, H, c.blue, .06);
      s += route(`M-100,880 C400,800 700,960 1100,880 S1700,820 2100,900`, c.orange, cl((t - t6 + .2) / 1.6), 9, 2600);
      // parcel position/scale through beats 6-8
      let px = 800, py = 900, ps = 1.45;
      if (t > t7) { const q = E.io(cl((t - t7) / .8)); px = lerp(800, 960, q); ps = lerp(1.45, 1.32, q); }
      const toPhone = E.io(cl((t - t8 - .35) / .75));
      if (toPhone > 0) { px = lerp(960, 960, toPhone); py = lerp(900, 545, toPhone); ps = lerp(1.32, .52, toPhone); }
      const pIn = pop(t, t6 - .1, .55);
      const open = E.out(cl((t - t7 - .25) / .5)) * (1 - E.io(cl((t - t8 - .2) / .35)));
      const lab = t > t6 + 4.4 ? 1 : 0;
      // phone rises behind? (phone is drawn first, parcel lands in its screen)
      const ph = E.out(cl((t - t8 - .15) / .8));
      if (ph > 0) {
        const tap = t8 + 1.35, thumbP = E.io(cl((t - t8 - .9) / .45)), press = t > tap && t < tap + .18 ? 1 : 0, done = t > tap + .1;
        const screen = (w, h) => {
          let sc = rect(0, 0, w, h, 0, '#fff') + rect(0, 0, w, 120, 0, c.sky) + (T.logo ? logo(T, w / 2, 70, 70, 'middle') : '');
          const tl = fitText(d.role, 30, w - 50, 2, 800);
          tl.lines.forEach((ln, i) => sc += tf(w / 2, 410 + i * 36, ln, tl.size, c.ink, 800, 'middle', 'Slab'));
          sc += tf(w / 2, 410 + tl.lines.length * 36 + 6, d.roleSub, 22, c.muted, 600, 'middle', 'Sans');
          const by = 590; sc += rect(30, by - 36, w - 60, 72, 36, done ? c.green : c.orange) + (done ? drawCheck(w / 2, by, 1.1, P(t, tap + .1, .3), '#fff', 7) : tf(w / 2, by + 10, d.ctaButton || 'Solliciteer direct', 27, '#fff', 800, 'middle', 'Sans'));
          if (press) sc += rect(30, by - 36, w - 60, 72, 36, '#000', 'opacity=".12"');
          return sc;
        };
        s += phoneInHand(c, 960, lerp(1500, 560, ph), .98, screen, { x: lerp(120, 0, thumbP), y: lerp(330, 250, thumbP), press });
      }
      // printer + label (beat 6)
      const prIn = E.out(cl((t - t6 - .1) / .6)), prOut = E.in(cl((t - t7) / .5));
      const lp = cl((t - t6 - .6) / .8);
      const fly = cl((t - t6 - 3.9) / .5);
      if (prIn > 0 && prOut < 1) s += printer(c, lerp(2200, 1430, prIn) + 900 * prOut, 960, 1.0, fly > 0 ? '' : labelSvg(t), lp);
      if (fly > 0 && fly < 1) { const a = [1430, 640], b = [px + 48 * ps, py - 92 * ps]; const q = E.io(fly); const m = [lerp(a[0], b[0], .5), Math.min(a[1], b[1]) - 220]; const x = (1 - q) * (1 - q) * a[0] + 2 * (1 - q) * q * m[0] + q * q * b[0], y = (1 - q) * (1 - q) * a[1] + 2 * (1 - q) * q * m[1] + q * q * b[1]; s += g(`translate(${f1(x)},${f1(y)}) rotate(${f1(-20 * q)}) scale(${f4(lerp(1, .38, q))})`, g('translate(0,-140)', labelSvg(t))); }
      // the parcel
      if (pIn > 0) s += parcel(c, px, py, ps * pIn, { smile: 1, open, label: lab ? E.back(cl((t - t6 - 4.4) / .35)) : 0, squash: lab ? Math.exp(-(t - t6 - 4.4) * 8) * Math.cos((t - t6 - 4.4) * 30) * .5 : 0 });
      if (t > t6 + 4.5 && t < t7 + .3) s += g('', hand(430, 560, d.matchLabel || 'match!', 90, c.orange, P(t, t6 + 4.5, .4, 'lin'), -8) + arrowHand(560, 590, 690, 660, -.25, c.orange, P(t, t6 + 4.7, .4), 7), 1 - cl((t - t7) / .3));
      s += sparkleBurst(px + 48 * ps, py - 92 * ps, t6 + 4.4, t, c.orange, c.blue, 7, 150);
      // benefits out of the box (beat 7)
      const slots = [[420, 420], [790, 250], [1150, 250], [1500, 420]];
      const tb = [.8, 3.6, 5.2, 7.2];
      BEN.slice(0, 4).forEach((bn, i) => {
        const tin = t7 + tb[i], q = cl((t - tin) / .55); if (q <= 0) return;
        const back = E.in(cl((t - t8) / .45 - i * .08));
        if (back >= 1) return;
        const from = [px + 30, py - 230 * ps], to = slots[i], e = E.out(q);
        const m = [lerp(from[0], to[0], .5), Math.min(from[1], to[1]) - 160];
        let x = (1 - e) * (1 - e) * from[0] + 2 * (1 - e) * e * m[0] + e * e * to[0], y = (1 - e) * (1 - e) * from[1] + 2 * (1 - e) * e * m[1] + e * e * to[1];
        x = lerp(x, from[0], back); y = lerp(y, from[1], back);
        const sc = lerp(.25, 1, E.back(q)) * (1 - back * .8), fl = Math.sin(t * 2 + i) * 6;
        let obj = '';
        if (bn.kind === 'coins') obj = coins(c, 0, 60, 1, 5, cl((t - tin) / .7));
        if (bn.kind === 'calendar') obj = calendar(c, 0, 0, 1, bn.big, -6);
        if (bn.kind === 'tag') obj = priceTag(c, -60, 0, 1, bn.big, -10);
        if (bn.kind === 'steps') obj = steps(c, -90, 70, 1, cl((t - tin) / .9));
        s += g(`translate(${f1(x)},${f1(y + fl)}) scale(${f4(sc)})`, obj);
        const cpp = P(t, tin + .3, .4) * (1 - back);
        if (cpp > 0) s += g(`translate(${f1(to[0])},${f1(to[1] + 150)})`, tf(0, 0, bn.title, 40, c.ink, 800, 'middle', 'Slab') + (bn.sub ? tf(0, 38, bn.sub, 26, c.muted, 600, 'middle', 'Sans') : ''), cpp);
        s += sparkleBurst(to[0], to[1], tin + .4, t, c.orange, c.blue, 5, 110);
      });
      // logo reveal: the brand's orange circle grows out of the apply button
      const ir = cl((t - t8 - 2.0) / .65);
      if (ir > 0) {
        const bx = 960, by = 560 - 346 * .98 + 590 * .98;
        s += circ(bx, by, Math.hypot(W, H) * E.in(ir), c.orange);
        const lp2 = pop(t, t8 + 2.45, .55);
        if (lp2 > 0 && T.logo) s += g(`translate(960,470) scale(${f4(lp2)})`, logo(T, 0, 0, 330, 'middle'));
        s += g('', tf(960, 760, d.ctaUrl, 46, '#fff', 700, 'middle', 'Sans'), P(t, t8 + 2.9, .4));
        s += hand(960, 870, d.ctaNote || 'Tot snel!', 76, '#fff', P(t, t8 + 3.3, .5, 'lin'), -4, 'middle');
      }
      return s;
    }
    sfx(B[5] - .1, 'pop', .8); sfx(B[5] + .1, 'swoosh', .5); sfx(B[5] + .6, 'print', .7); REQ.forEach((r, i) => sfx(B[5] + 1.4 + i * .9, 'tick', .6));
    sfx(B[5] + 3.9, 'whoosh', .5); sfx(B[5] + 4.4, 'slap', 1.0); sfx(B[5] + 4.45, 'chime', .6); sfx(B[5] + 4.5, 'scribble', .4);
    sfx(B[6] + .25, 'swoosh', .7); [.8, 3.6, 5.2, 7.2].forEach(dt => { sfx(B[6] + dt, 'pop', .7); sfx(B[6] + dt + .4, 'ding', .35); });
    sfx(B[7], 'whoosh', .6); sfx(B[7] + .2, 'thud', .5); sfx(B[7] + .15, 'swoosh', .6); sfx(B[7] + 1.35, 'click', .9); sfx(B[7] + 1.45, 'chime', .5);
    sfx(B[7] + 2.0, 'riser', .7); sfx(B[7] + 2.5, 'thud', .8); sfx(B[7] + 3.3, 'scribble', .4);

    // ---------- transitions between scenes (continuous: zoom-through, morph) ----------
    function zoomInto(t, t0, dd, A, Bf, pt) {
      const p = cl((t - t0) / dd), z = 1 + 5 * E.in(p);
      let s = g(`translate(${f1(pt[0])},${f1(pt[1])}) scale(${f4(z)}) translate(${f1(-pt[0])},${f1(-pt[1])})`, A(t));
      const wp = cl((p - .35) / .65);
      if (wp > 0) { const id = uid('zi'); s += `<clipPath id="${id}"><circle cx="${f1(pt[0])}" cy="${f1(pt[1])}" r="${f1(Math.hypot(W, H) * E.in(wp))}"/></clipPath><g clip-path="url(#${id})">${Bf(t)}</g>`; }
      return s;
    }
    // ---------- captions ----------
    const capList = [];
    caps.forEach((cap, i) => {
      const a = B[i] + .2, z = B[i + 1] - .25, words = cap.split(/\s+/); const chunks = []; let cur = [];
      words.forEach(w => { cur.push(w); if (cur.length >= 7 || (/[.,!?:]$/.test(w) && cur.length >= 3)) { chunks.push(cur.join(' ')); cur = []; } });
      if (cur.length) { if (cur.length < 3 && chunks.length) chunks[chunks.length - 1] += ' ' + cur.join(' '); else chunks.push(cur.join(' ')); }
      let acc = 0; chunks.forEach(ch => { const n = ch.split(' ').length; capList.push([a + (z - a) * acc / words.length, a + (z - a) * (acc + n) / words.length, ch]); acc += n; });
    });
    function captions(t) {
      if (spec.captions === false) return '';
      const cc = capList.find(([a, z]) => t >= a && t < z); if (!cc) return '';
      const sz = 34, w = twF(cc[2], sz, 700, 'Sans') + 52, a = cl((t - cc[0]) / .12) * cl((cc[1] - t) / .08 + .3);
      return g(`translate(${W / 2},${H - 64})`, rect(-w / 2, -30, w, 60, 30, c.ink, 'opacity=".82"') + tf(0, 12, cc[2], sz, '#fff', 700, 'middle', 'Sans'), a);
    }

    function frame(t) {
      let s;
      const zA = B[2] - .45, zI = B[4] - .45;
      if (t < zA) s = sceneA(t);
      else if (t < zA + .7) { const cs = camAt(A_KEYS, zA); s = zoomInto(t, zA, .7, sceneA, sceneI, toScreen(cs, DOOR[0], DOOR[1])); }
      else if (t < zI) s = sceneI(t);
      else if (t < zI + .7) { const cs = camAt(I_KEYS, zI); s = zoomInto(t, zI, .7, sceneI, sceneU, toScreen(cs, LAPSCR[0], LAPSCR[1])); }
      else if (t < B[5] - .1) s = sceneU(t);
      else if (t < B[5] + .05) s = sceneP(t) + uiElems(t);
      else s = sceneP(t);
      return `<defs>${HT_DEFS(c)}</defs>` + s + captions(t) + grain(T);
    }
    return { duration: dur, beats: B.slice(0, 8).map((t0, i) => ({ t0, t1: B[i + 1], vo: typeof raw[i] === 'string' ? raw[i] : raw[i].vo })), frame, captions: capList, events: ev.sort((a, b) => a.t - b.t) };
  },
};
