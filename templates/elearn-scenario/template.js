// ELEARN-SCENARIO: a scenario micro-lesson ("phishing herkennen") told as one continuous film.
// World = your own desk, front view (POV: "jij" = the viewer, the cursor is your hand). The monitor's screen is the stage.
//  Act 1, the wrong way: a mail arrives -> threat -> "Wat doe jij?" -> you click -> fake login -> your password flies
//         to a scammer (split screen) -> what they can open.
//  Rewind: time literally runs backwards (every frame is a pure function of t) to the moment the mail was opened.
//  Act 2, the right way: sign 1 sender, sign 2 pressure, sign 3 link -> report it -> IT checks and warns colleagues
//         (only character in the film: the IT colleague) -> sticky-note recap on the monitor -> lesson complete.
TEMPLATES['elearn-scenario'] = {
  async init(spec, T) {
    for (const [k, v] of Object.entries(spec.lotties || {})) await lotLoad(k, v.data, { recolor: v.recolor, hide: v.hide, tol: v.tol });
  },
  build(spec, T) {
    const d = spec.data, { W, H } = STAGE;
    const B = (spec.vo && spec.vo.beats) || d.beats;
    const dur = B[B.length - 1];
    const ev = []; const sfx = (t, k, gain = .55) => ev.push({ t: +t.toFixed(3), k, g: gain });
    const raw = spec.script, caps = raw.map(x => typeof x === 'string' ? x : (x.caption || x.vo));
    const C = {
      teal: T.primary, tealD: mix(T.primary, '#000', .25), amber: T.accent, ink: T.ink, red: '#D9433B', redSoft: '#FCEBE9', green: '#1E9E6A', greenSoft: '#E5F4EC',
      wall: '#E9F0F2', light: '#F6FAFB', desk: '#E6D7C3', deskD: '#D6C3AA', bezel: '#1C2731', ui: '#F4F7F9', line: '#E1E8EC', muted: '#667887', dark: '#141922',
      tint: mix(T.primary, '#fff', .9), tint2: mix(T.primary, '#fff', .82),
    };
    const S = 'Sans', HAND = 'Hand';
    const tws = (s, z, w = 700) => twF(s, z, w, S);
    const ease = (t, a, z) => E.io(cl((t - a) / (z - a)));
    // keyframed 2D path [t, x, y] with eased segments (cursor, hands)
    const path2 = (keys, t) => { if (t <= keys[0][0]) return keys[0].slice(1); for (let i = 0; i < keys.length - 1; i++) if (t < keys[i + 1][0]) { const e = ease(t, keys[i][0], keys[i + 1][0]); return [lerp(keys[i][1], keys[i + 1][1], e), lerp(keys[i][2], keys[i + 1][2], e)]; } return keys[keys.length - 1].slice(1); };

    // ---------- the screen: 1600x900 internal units, mapped into the monitor at half size ----------
    const SX = 560, SY = 145, SK = .5, SCR = [560, 145, 1360, 595], FULL = 2.42;
    const I2W = (ix, iy) => [SX + ix * SK, SY + iy * SK];
    const ck = (t, s, wx, wy) => { if (s >= 2.4) { const hw = W / 2 / s, hh = H / 2 / s; wx = cl(wx, SCR[0] + hw, SCR[2] - hw); wy = cl(wy, SCR[1] + hh, SCR[3] - hh); } return [t, s, wx, wy]; };
    const ckI = (t, s, ix, iy) => ck(t, s, ...I2W(ix, iy));

    // mail layout (internal coords)
    const P = d.phish, REAL = d.realDomain, FAKE = P.address.split('@')[1];
    let DIFF = 0; while (DIFF < REAL.length && REAL[DIFF] === FAKE[DIFF]) DIFF++;
    const L = {
      name: [752, 168, 22], addr: [752, 198, 18], subj: [680, 296, 30], body: [680, 360, 21, 34], cd: [680, 520, 440, 56], btn: [680, 606], sig: [680, 724],
      rep: [1322, 74, 254, 40], rows: [250, 136, 92],
    };
    const ADDR = `<${P.address}>`, BTN_W = tws(P.button, 22, 800) + 76, BTN = [L.btn[0] + BTN_W / 2, L.btn[1] + 31];
    const REP = [L.rep[0] + L.rep[2] / 2, L.rep[1] + L.rep[3] / 2];
    const body = P.body; // lines
    const spanX = (line, from, word, size, wt = 400) => { const i = line.indexOf(word); return [from + tws(line.slice(0, i), size, wt), tws(word, size, wt)]; };

    function appMark(x, y, k = 1, cols = [C.teal, C.teal, C.amber]) { // Havenstad mark: three rounded squares
      return g(`translate(${f1(x)},${f1(y)}) scale(${f4(k)})`, rect(-14, 2, 13, 13, 3, cols[0]) + rect(1, 2, 13, 13, 3, cols[1]) + rect(-6.5, -13, 13, 13, 3, cols[2]));
    }
    const fitText = (str, size, wt, maxW) => { let s = str; if (tws(s, size, wt) <= maxW) return s; while (s.length > 3 && tws(s + '…', size, wt) > maxW) s = s.slice(0, -1); return s + '…'; };
    function mailUI(o) {
      let s = rect(0, 0, 1600, 900, 0, '#fff');
      // top bar
      s += rect(0, 0, 1600, 64, 0, C.ui) + rect(0, 63, 1600, 1.5, 0, C.line);
      s += appMark(38, 30, 1.1) + tf(66, 41, d.appName || 'Havenstad Mail', 22, C.ink, 700, 'start', S);
      s += rect(520, 14, 560, 36, 18, '#fff', `stroke="${C.line}" stroke-width="1.5"`) + ph('magnifying-glass', 546, 32, 20, C.muted, 'bold') + tf(566, 39, 'Zoeken', 18, C.muted, 600, 'start', S);
      s += tf(1440, 39, d.clock || 'ma 08:47', 18, C.ink, 700, 'end', S) + ph('bell', 1478, 32, 24, C.ink, 'bold') + circ(1532, 32, 18, C.teal) + ph('user', 1532, 32, 22, '#fff', 'fill');
      // sidebar
      s += rect(0, 64, 250, 836, 0, '#F8FAFB') + rect(249, 64, 1.5, 836, 0, C.line);
      s += rect(24, 90, 202, 48, 24, C.teal) + tf(125, 121, 'Nieuw bericht', 18, '#fff', 700, 'middle', S);
      [['tray', 'Postvak IN', o.count], ['paper-plane-tilt', 'Verzonden'], ['archive', 'Archief'], ['trash', 'Prullenbak']].forEach(([ic, lab, n], i) => {
        const y = 186 + i * 52;
        if (!i) s += rect(12, y - 22, 226, 44, 12, C.tint);
        s += ph(ic, 44, y, 22, i ? C.muted : C.teal, 'bold') + tf(66, y + 7, lab, 18, i ? C.ink : C.teal, i ? 600 : 800, 'start', S);
        if (n) s += rect(194, y - 13, 32, 26, 13, n > 3 ? C.teal : C.line) + tf(210, y + 6, String(n), 15, n > 3 ? '#fff' : C.ink, 800, 'middle', S);
      });
      // message list
      s += rect(639, 64, 1.5, 836, 0, C.line) + tf(276, 112, 'Postvak IN', 24, C.ink, 800, 'start', S);
      const [lx, ly0, rh] = L.rows; const rows = d.inbox;
      const ins = o.ins || 0, rem = o.rem || 0, ph0 = ins * (1 - rem);
      let y = ly0;
      if (ph0 > 0) { // the phishing mail, inserted on top
        const hh = rh * ph0;
        s += `<clipPath id="pr${o.k || 0}"><rect x="250" y="${f1(y)}" width="389" height="${f1(hh)}"/></clipPath><g clip-path="url(#pr${o.k || 0})">` + g(`translate(0,${f1(-(1 - ph0) * rh)})`, row(y, P.name, P.subject, P.time, !o.sel, o.sel, true)) + `</g>`;
        y += hh;
      }
      rows.forEach(r => { s += row(y, r[0], r[1], r[2], r[3], false, false); y += rh; });
      function row(y, from, subj, time, unread, sel, flag) {
        let r = rect(lx, y, 389, rh, 0, sel ? C.tint : '#fff') + rect(lx + 16, y + rh - 1, 357, 1.2, 0, C.line);
        if (unread) r += circ(lx + 14, y + 30, 5, C.teal);
        r += tf(lx + 28, y + 36, fitText(from, 19, unread ? 800 : 600, 250), 19, C.ink, unread ? 800 : 600, 'start', S) + tf(lx + 372, y + 36, time, 15, C.muted, 600, 'end', S);
        r += tf(lx + 28, y + 66, fitText(subj, 16, 400, 336), 16, C.muted, 400, 'start', S);
        return r;
      }
      // reading pane
      const op = o.openP || 0;
      if (op < 1) s += g('', ph('envelope-simple', 1120, 420, 96, '#D3DDE3', 'duotone') + tf(1120, 504, 'Selecteer een bericht', 20, C.muted, 600, 'middle', S), 1 - cl(op * 2));
      if (op > 0) s += g(`translate(0,${f1((1 - cl(op)) * 24)})`, email(o), cl(op * 1.4));
      return s;
    }
    function email(o) {
      let s = '';
      // toolbar
      [['arrow-bend-up-left', 'Beantwoorden', 680], ['arrow-bend-up-right', 'Doorsturen', 870], ['trash', 'Verwijderen', 1046]].forEach(([ic, lab, x]) => { s += ph(ic, x + 12, 94, 22, C.muted, 'bold') + tf(x + 30, 101, lab, 17, C.ink, 600, 'start', S); });
      const rp = o.repHi || 0, rd = o.repDone || 0;
      if (rp > 0) s += rect(L.rep[0] - 8 * rp, L.rep[1] - 8 * rp, L.rep[2] + 16 * rp, L.rep[3] + 16 * rp, 28, C.teal, `opacity="${f1(.18 * rp)}"`);
      s += rect(...L.rep, 20, rd > .5 ? C.green : (o.repPress ? C.tint2 : '#fff'), `stroke="${rd > .5 ? C.green : C.ink}" stroke-width="1.6"`);
      s += ph(rd > .5 ? 'check-circle' : 'shield-warning', L.rep[0] + 26, REP[1], 22, rd > .5 ? '#fff' : C.red, 'bold') + tf(L.rep[0] + 46, REP[1] + 6, rd > .5 ? 'Gemeld' : 'Phishing melden', 17, rd > .5 ? '#fff' : C.ink, 700, 'start', S);
      s += rect(640, 128, 960, 1.2, 0, C.line);
      // header
      s += circ(708, 178, 28, C.teal) + tf(708, 185, 'IT', 19, '#fff', 800, 'middle', S);
      s += tf(L.name[0], L.name[1], P.name, L.name[2], C.ink, 800, 'start', S) + tf(L.addr[0], L.addr[1], ADDR, L.addr[2], C.muted, 600, 'start', S);
      s += tf(752, 226, 'Aan: jij', 16, C.muted, 600, 'start', S) + tf(1570, 168, P.time, 16, C.muted, 600, 'end', S);
      // subject + body
      s += tf(L.subj[0], L.subj[1], fitText(P.subject, L.subj[2], 800, 880), L.subj[2], C.ink, 800, 'start', S);
      body.forEach((ln, i) => { s += tf(L.body[0], L.body[1] + i * L.body[3], ln, L.body[2], C.ink, 400, 'start', S); });
      // countdown
      const sh = o.shake || 0, [cx, cy, cw, chh] = L.cd, mm = Math.floor(o.countdown / 60), ss = Math.floor(o.countdown % 60);
      s += g(`translate(${f1(sh)},0)`, rect(cx, cy, cw, chh, 12, C.redSoft) + ph('timer', cx + 30, cy + chh / 2, 28, C.red, 'bold') + tf(cx + 56, cy + 36, `Nog ${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')} om te bevestigen`, 20, C.red, 700, 'start', S));
      // button
      const hv = o.hover || 0, pr = o.press ? .96 : 1;
      s += g(`translate(${f1(BTN[0])},${f1(BTN[1])}) scale(${f4(pr)}) translate(${f1(-BTN[0])},${f1(-BTN[1])})`, rect(L.btn[0], L.btn[1], BTN_W, 62, 31, mix(C.teal, '#000', .18 * hv)) + tf(BTN[0], BTN[1] + 8, P.button, 22, '#fff', 800, 'middle', S));
      s += tf(L.sig[0], L.sig[1], 'Met vriendelijke groet,', 19, C.muted, 400, 'start', S) + tf(L.sig[0], L.sig[1] + 30, 'IT Servicedesk', 19, C.ink, 600, 'start', S);
      return s;
    }
    // fake login page that opens over the mail app
    function loginPage(o) {
      const p = o.p; if (p <= 0) return '';
      let s = rect(150, 100, 1300, 790, 18, '#0b1b33', 'opacity=".16" filter="url(#blur12)"') + rect(150, 84, 1300, 790, 18, '#fff');
      s += rect(150, 84, 1300, 58, 18, '#EDF1F4') + rect(150, 124, 1300, 18, 0, '#EDF1F4') + rect(150, 141, 1300, 1.5, 0, C.line);
      ['#E36C5D', '#F2B84B', '#62C26B'].forEach((c, i) => { s += circ(182 + i * 24, 113, 7, c); });
      s += rect(268, 96, 900, 34, 17, '#fff', `stroke="${C.line}" stroke-width="1.5"`) + ph('lock-simple', 290, 113, 18, C.muted, 'bold') + tf(308, 119, d.fakeUrl, 17, C.ink, 600, 'start', S);
      s += logo(T, 800, 236, 56, 'middle');
      s += tf(800, 330, 'Inloggen', 34, C.ink, 800, 'middle', S);
      s += tf(560, 394, 'E-mailadres', 17, C.muted, 700, 'start', S) + rect(560, 404, 480, 56, 12, '#fff', `stroke="${o.field === 0 ? C.teal : C.line}" stroke-width="2"`);
      s += tf(580, 440, d.userEmail.slice(0, o.emailN), 20, C.ink, 600, 'start', S);
      s += tf(560, 494, 'Wachtwoord', 17, C.muted, 700, 'start', S) + rect(560, 504, 480, 56, 12, '#fff', `stroke="${o.field === 1 ? C.teal : C.line}" stroke-width="2"`);
      for (let i = 0; i < o.pwN; i++) if (!o.lifted || i >= o.lifted) s += circ(PWD(i)[0], PWD(i)[1], 6, C.ink);
      const caret = (o.field === 0 ? 582 + tws(d.userEmail.slice(0, o.emailN), 20, 600) : 584 + o.pwN * 22 - 8);
      if (o.field != null && Math.floor(o.t * 2.4) % 2 === 0) s += rect(caret, o.field ? 518 : 418, 2.5, 28, 1, C.ink);
      s += g(`translate(800,622) scale(${o.press ? .97 : 1}) translate(-800,-622)`, rect(560, 592, 480, 60, 30, C.teal) + tf(800, 630, 'Inloggen', 22, '#fff', 800, 'middle', S));
      if (o.spin > 0) { const a = o.t * 300; s += g('', `<circle cx="760" cy="712" r="14" fill="none" stroke="${C.line}" stroke-width="4"/><path d="M760,698 A14,14 0 0 1 774,712" fill="none" stroke="${C.teal}" stroke-width="4" stroke-linecap="round" transform="rotate(${f1(a)},760,712)"/>` + tf(786, 719, 'Bezig met inloggen…', 18, C.muted, 600, 'start', S), o.spin); }
      return g(`translate(800,480) scale(${f4(lerp(.92, 1, cl(p)))}) translate(-800,-480)`, s, cl(p * 1.5));
    }
    const PWD = i => [584 + i * 22, 532];

    // ---------- the desk (world, front view) ----------
    function desk(t, screenSvg, o = {}) {
      let s = rect(-1400, -900, 4800, 1600, 0, C.wall);
      s += `<polygon points="60,-200 520,-200 230,690 -230,690" fill="${C.light}" opacity=".75"/><polygon points="600,-200 760,-200 470,690 310,690" fill="${C.light}" opacity=".55"/>`;
      s += rect(-1400, 690, 4800, 900, 0, C.desk) + rect(-1400, 690, 4800, 12, 0, C.deskD, 'opacity=".7"');
      // plant (left)
      const sw = Math.sin(t * 1.1) * 1.5;
      s += g(`rotate(${f1(sw)},330,612)`, [[-38, -70, -24], [0, -96, 0], [36, -72, 26], [-58, -30, -48], [56, -34, 44]].map(([dx, dy, r], i) => `<ellipse cx="${330 + dx}" cy="${612 + dy}" rx="${22 + (i % 2) * 4}" ry="54" fill="${i % 2 ? '#2E8B69' : '#3AA27C'}" transform="rotate(${r},${330 + dx},${612 + dy})"/>`).join(''));
      s += rect(270, 600, 120, 104, 16, '#CCD8DE') + rect(270, 600, 120, 18, 8, '#BCCAD1');
      // notebook + pen
      s += g('rotate(-7,420,880)', rect(320, 820, 220, 150, 10, C.teal) + rect(334, 820, 10, 150, 0, C.tealD) + appMark(470, 892, 1.2, ['#fff', '#fff', C.amber])) + g('rotate(18,560,870)', rect(500, 864, 150, 10, 5, C.amber) + rect(640, 864, 14, 10, 3, C.ink));
      // monitor
      s += `<ellipse cx="960" cy="714" rx="160" ry="20" fill="#000" opacity=".08"/>` + rect(840, 690, 240, 26, 13, '#2E3B47') + rect(926, 600, 68, 100, 8, '#35434F');
      s += rect(520, 110, 880, 520, 24, C.bezel) + circ(960, 127, 4, '#3a4855');
      s += `<clipPath id="scr"><rect x="${SCR[0]}" y="${SCR[1]}" width="800" height="450" rx="4"/></clipPath><g clip-path="url(#scr)"><g transform="translate(${SX},${SY}) scale(${SK})">${screenSvg}</g></g>`;
      // keyboard + mouse
      s += rect(690, 770, 540, 120, 18, '#000', 'opacity=".06" transform="translate(0,8)"') + rect(690, 770, 540, 120, 18, '#F8FAFB');
      for (let r = 0; r < 4; r++) for (let c = 0; c < 14; c++) s += rect(708 + c * 36.5, 786 + r * 24, 31, 18, 4, '#E0E7EB');
      s += rect(830, 882, 260, 0, 0, '#000');
      s += `<ellipse cx="1330" cy="830" rx="36" ry="50" fill="#000" opacity=".06" transform="translate(0,6)"/><ellipse cx="1330" cy="830" rx="36" ry="50" fill="#F8FAFB"/>` + rect(1328, 788, 4, 26, 2, '#E0E7EB');
      // mug (brand) with steam
      s += `<path d="M1622,720 a30,30 0 1 1 0,62" fill="none" stroke="${C.amber}" stroke-width="14"/>` + rect(1510, 690, 112, 120, 18, C.amber) + appMark(1566, 750, 1.6, ['#fff', '#fff', C.ink]);
      for (let k = 0; k < 2; k++) { const ph0 = t * .9 + k * .5, a = Math.sin(Math.PI * ((ph0 % 1))); s += `<path d="M${1550 + k * 34},${676 - (ph0 % 1) * 40} c-12,-16 12,-26 0,-42" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity="${f1(.7 * a)}"/>`; }
      // phone: lights up + buzzes when the mail arrives
      const pb = o.phone || 0, jit = pb > 0 && pb < 1 ? Math.sin(t * 90) * 3 : 0;
      s += g(`translate(${f1(1740 + jit)},880) rotate(12)`, rect(-58, -100, 116, 200, 18, '#000', 'opacity=".08" transform="translate(4,8)"') + rect(-58, -100, 116, 200, 18, '#232D37') + rect(-50, -90, 100, 180, 12, pb > 0 ? mix('#10202d', C.teal, .5) : '#10202d') +
        (pb > 0 ? g('', rect(-44, -60, 88, 50, 8, '#fff') + ph('envelope-simple', -26, -35, 22, C.teal, 'fill') + rect(-10, -46, 46, 6, 3, C.ink) + rect(-10, -32, 36, 6, 3, C.line), cl(pb * 3)) : ''));
      if (o.notes) s += o.notes;
      return s;
    }

    // ---------- timing ----------
    const tArr = d.arriveAt || 1.1, tOpen = B[1] + .6, RW0 = B[5], RW1 = B[5] + 1.5, R0 = B[2] - .5;
    const CD0 = 3600 - 13;
    // camera, act 1 (world coords)
    const PULL = [1, 1341, 410];
    const K1 = [[0, 1.0, 960, 560], [B[1] - .25, 1.2, 960, 440], ck(B[1] + 1.3, FULL, 960, 370), ck(B[2] - .1, FULL, 960, 370), ckI(B[3] - .3, 2.8, BTN[0], BTN[1]),
      ck(B[3] + 1.0, FULL, 960, 370), ck(B[3] + 3.9, FULL, 960, 370), [B[3] + 5.0, ...PULL], [B[5], 1.035, 1336, 410]];
    // camera, act 2
    const K2 = [ck(RW1, FULL, 960, 370), ck(B[6] - .1, FULL, 960, 370), ckI(B[6] + .9, 3.5, 930, 200), ckI(B[7] - .2, 3.5, 930, 205),
      ckI(B[7] + .7, 3.1, 900, 470), ckI(B[8] - .2, 3.1, 905, 480), ckI(B[8] + .8, 3.0, BTN[0] + 120, BTN[1] - 40), ckI(B[9] - .2, 3.0, BTN[0] + 120, BTN[1] - 40),
      ck(B[9] + .7, FULL, 960, 370), ckI(B[9] + 2.0, 2.9, REP[0], REP[1]), ckI(B[9] + 4.9, 2.9, REP[0], REP[1]), ck(B[9] + 5.7, FULL, 960, 370),
      ck(B[10] + .1, FULL, 960, 370), [B[10] + 1.2, ...PULL], [B[11], 1.03, 1338, 410], [B[11] + 1.0, 1.12, 960, 395], [B[12] + .2, 1.14, 960, 392], [B[12] + 1.7, 1.62, 960, 372], [dur, 1.66, 960, 372]];

    // ---------- act 1 ----------
    const CUR1 = [[0, 980, 780], [B[1] - .3, 980, 780], [B[1] + .45, 450, 186], [B[1] + .8, 450, 186], [B[1] + 1.7, 1150, 770], [B[2] + .3, 1150, 770], [B[2] + 1.4, BTN[0] + 60, BTN[1] + 90],
      [B[3] + .05, BTN[0] + 44, BTN[1] + 70], [B[3] + .42, BTN[0] - 10, BTN[1] - 6], [B[3] + 1.0, BTN[0] - 10, BTN[1] - 6], [B[3] + 1.35, 1012, 474], [B[3] + 3.15, 1012, 474], [B[3] + 3.6, 820, 626], [B[5], 820, 626]];
    function screen1(t) {
      const ins = E.out(cl((t - tArr) / .45)), openP = cl(spr(t, tOpen, 2.4, .85));
      const cdv = CD0 - Math.max(0, t - tOpen);
      const hes = t > B[2] + 1.4 && t < B[3] ? Math.sin((t - B[2]) * 5) * 6 : 0;
      let s = mailUI({ k: 1, ins, count: ins > .5 ? 4 : 3, sel: t > tOpen - .05, openP, countdown: cdv, press: t > B[3] + .45 && t < B[3] + .62, hover: cl((t - (B[3] + .3)) / .15) });
      // toast (bottom-right) for the new mail
      const tp = cl(spr(t, tArr + .1, 2, .75)) * (1 - cl((t - (B[1] + .5)) / .3));
      if (tp > 0) s += g(`translate(${f1((1 - tp) * 520)},0)`, rect(1130, 772, 450, 108, 16, '#0b1b33', 'opacity=".14" filter="url(#blur6)"') + rect(1130, 762, 450, 108, 16, '#fff') + rect(1130, 762, 8, 108, 4, C.red) +
        appMark(1172, 796, 1) + tf(1200, 802, P.name, 18, C.ink, 800, 'start', S) + tf(1560, 802, 'nu', 15, C.muted, 600, 'end', S) + tf(1160, 836, fitText(P.toast[0], 17, 600, 400), 17, C.ink, 600, 'start', S) + tf(1160, 860, fitText(P.toast[1], 17, 400, 400), 17, C.muted, 400, 'start', S), tp);
      // question moment: everything dims except the button
      const q = cl((t - (B[2] + .25)) / .5) * (1 - cl((t - (B[3] + .25)) / .3));
      if (q > 0) s += rect(0, 0, 1600, 900, 0, '#0b1b33', `opacity="${f1(.55 * q)}"`) + g('', rect(L.btn[0], L.btn[1], BTN_W, 62, 31, C.teal) + tf(BTN[0], BTN[1] + 8, P.button, 22, '#fff', 800, 'middle', S), q);
      // login page
      const lp = spr(t, B[3] + .7, 2.2, .8), lt = t - B[3];
      if (lp > 0) s += loginPage({ p: lp, t, emailN: Math.floor(cl((lt - 1.5) / 1.1) * d.userEmail.length), pwN: Math.floor(cl((lt - 2.75) / .7) * 10), field: lt < 2.65 ? (lt > 1.3 ? 0 : null) : (lt < 3.5 ? 1 : null),
        press: lt > 3.7 && lt < 3.85, lifted: lt > 3.95 ? Math.min(10, Math.floor((lt - 3.95) / .07) + 1) : 0, spin: cl((lt - 4.2) / .3) });
      const [cx, cy] = path2(CUR1, t), press = (t > B[1] + .47 && t < B[1] + .6) || (t > B[3] + .45 && t < B[3] + .6) || (t > B[3] + 3.7 && t < B[3] + 3.85);
      s += cursor(cx + hes, cy, 1.15, C.ink, press);
      return s;
    }
    // split-screen: where your password goes
    const PAN_X = 1100, AV = [1510, 400];
    function panel(t, t0, t1, col) { const p = E.out(cl((t - t0) / .7)) * (1 - E.in(cl((t - t1) / .6))); return p > 0 ? rect(lerp(W, PAN_X, p), 0, W - PAN_X + 40, H, 0, col) : ''; }
    function overlays1(t) {
      let s = '';
      // "Wat doe jij?"
      const q = cl(spr(t, B[2] + .4, 2, .75)) * (1 - cl((t - (B[3] + .1)) / .3));
      if (q > 0) {
        const cw = 860, chh = 320, x0c = W / 2 - cw / 2, y0c = 110;
        let c = mgCard(x0c, y0c, cw, chh, 32, '#fff', .2) + tf(W / 2, y0c + 112, d.question || 'Wat doe jij?', 72, C.ink, 800, 'middle', S);
        const sel = t > B[3] - .45, c1 = chip(0, 0, d.choiceA || 'Klikken', { icon: 'cursor-click', bg: sel ? C.red : '#EEF3F6', fg: sel ? '#fff' : C.ink, iconCol: sel ? '#fff' : C.red, size: 36 }), c2 = chip(0, 0, d.choiceB || 'Eerst checken', { icon: 'magnifying-glass', bg: '#EEF3F6', fg: C.ink, iconCol: C.teal, size: 36 });
        const gap = 36, x0 = W / 2 - (c1.w + c2.w + gap) / 2, p1 = spr(t, B[2] + .9, 2.2, .7), p2 = spr(t, B[2] + 1.05, 2.2, .7), cyc = y0c + 200;
        c += g(`translate(${f1(x0)},${f1(cyc + (1 - p1) * 30)}) scale(${sel ? f4(1 + .06 * Math.sin(Math.PI * cl((t - (B[3] - .45)) / .25))) : 1})`, c1.svg, cl(p1 * 1.6)) + g(`translate(${f1(x0 + c1.w + gap)},${f1(cyc + (1 - p2) * 30)})`, c2.svg, cl(p2 * 1.6) * (sel ? .45 : 1));
        const tb = cl((t - (B[2] + 1.5)) / (B[3] - .6 - B[2] - 1.5));
        c += rect(W / 2 - 180, y0c + 268, 360, 8, 4, C.line) + rect(W / 2 - 180, y0c + 268, 360 * tb, 8, 4, C.teal);
        s += g(`translate(${W / 2},${y0c + chh / 2}) scale(${f4(.92 + .08 * q)}) translate(${-W / 2},${-(y0c + chh / 2)})`, c, q);
      }
      // the password leaves your screen
      s += panel(t, B[3] + 3.95, RW0 + 99, C.dark);
      const ap = spr(t, B[3] + 4.35, 2, .7), up = ease(t, B[4] + .1, B[4] + .9);
      const av = [AV[0], lerp(AV[1], 300, up)], ar = 86 * lerp(1, .82, up);
      if (ap > 0) {
        s += g(`translate(${f1(av[0])},${f1(av[1])}) scale(${f4(cl(ap))})`, circ(0, 0, ar + 16, '#fff', 'opacity=".05"') + circ(0, 0, ar, '#2A323E') + ph('user', 0, 6, ar * 1.25, '#5F6E7E', 'fill'));
        s += chip(av[0] - tws(d.scammer || 'oplichter', 28) / 2 - 30, av[1] + ar + 44, d.scammer || 'oplichter', { bg: C.red, fg: '#fff', size: 28, p: spr(t, B[3] + 4.7, 2.2, .7) }).svg;
      }
      const PILL = [AV[0], 640 - up * 40];
      for (let i = 0; i < 10; i++) {
        const tl = B[3] + 3.95 + i * .07, p = cl((t - tl) / .95); if (p <= 0) continue;
        const [sx, sy, sc] = camXY(K1, t, ...I2W(...PWD(i))), tg = [PILL[0] - 4.5 * 24 + i * 24, PILL[1]];
        const e = E.io(p), mx = lerp(sx, tg[0], .5), my = Math.min(sy, tg[1]) - 220;
        const x = (1 - e) * (1 - e) * sx + 2 * (1 - e) * e * mx + e * e * tg[0], y = (1 - e) * (1 - e) * sy + 2 * (1 - e) * e * my + e * e * tg[1];
        if (p >= 1 && t > B[4] + .5) continue;
        s += circ(x, y, lerp(6 * SK * sc, 8, e), p >= 1 ? C.red : (e > .5 ? '#fff' : C.ink));
      }
      const pl = cl((t - (B[3] + 5.0)) / .3) * (1 - cl((t - (B[4] + .5)) / .3));
      if (pl > 0) s += rect(PILL[0] - 150, PILL[1] - 26, 300, 52, 26, '#fff', `opacity="${f1(.1 * pl)}"`);
      // what the scammer can open now
      const kp = spr(t, B[4] + .55, 2.2, .7);
      if (kp > 0) s += g(`translate(${f1(av[0] + 110)},${f1(av[1] + 40)}) rotate(${f1(-20 + 20 * cl(kp))}) scale(${f4(cl(kp))})`, circ(0, 0, 40, C.amber) + ph('key', 0, 0, 46, C.ink, 'fill'));
      (d.reach || []).forEach((it, i) => {
        const x = 1270 + i * 240, y = 600, p = spr(t, B[4] + 1.1 + i * .12, 2.2, .72); if (p <= 0) return;
        const ut = voWord(spec, 4, (d.reachWords || [])[i] || '-', B[4] + (d.unlockAt || [3.0, 3.8, 4.6])[i]), u = cl((t - ut) / .25), shake = u > 0 && u < 1 ? Math.sin(t * 60) * 5 * (1 - u) : 0;
        const ln = cl((t - (ut - .6)) / .5);
        if (ln > 0 && u < 1) { const L0 = Math.hypot(x - av[0] - 110, y - 120 - av[1] - 40); s += `<line x1="${f1(av[0] + 110)}" y1="${f1(av[1] + 40)}" x2="${f1(x)}" y2="${f1(y - 120)}" stroke="${C.amber}" stroke-width="4" stroke-dasharray="10 10" stroke-dashoffset="${f1(-t * 40)}" opacity="${f1(.8 * ln * (1 - u))}" stroke-linecap="round"/>`; }
        let c = rect(-100, -110, 200, 220, 22, '#fff') + rect(-100, -110, 200, 220, 22, 'none', `stroke="${C.red}" stroke-width="${f1(6 * u)}"`);
        c += ph(it.icon, 0, -22, 76, u > .5 ? C.red : C.teal, 'duotone') + tf(0, 70, it.label, 24, C.ink, 800, 'middle', S);
        c += g(`translate(${f1(78 + shake)},-96)`, circ(0, 0, 30, u > .5 ? C.red : C.ink) + ph(u > .5 ? 'lock-simple-open' : 'lock-simple', 0, 0, 32, '#fff', 'fill'));
        s += g(`translate(${f1(x)},${f1(y + (1 - p) * 40)}) scale(${f4(.9 + .1 * cl(p))})`, c, cl(p * 1.6));
      });
      return s;
    }
    function act1(t) { const pb = t < tArr || t > B[1] + 3 ? 0 : Math.max(.001, cl((t - tArr) / 1.0)); return filmCam(K1, t, desk(t, screen1(t), { phone: pb })) + overlays1(t); }

    // ---------- rewind ----------
    function rewind(t) {
      const p = cl((t - RW0) / (RW1 - RW0)), st = lerp(RW0, R0, E.io(p));
      let s = act1(st);
      const k = Math.sin(Math.PI * p);
      for (let i = 0; i < 6; i++) { const y = ((hash(i + 3) * H + t * 900 * (1 + hash(i))) % (H + 80)) - 40; s += rect(0, y, W, 6 + hash(i + 9) * 22, 0, '#fff', `opacity="${f1((.08 + hash(i + 5) * .12) * k)}"`); }
      s += rect(0, 0, W, H, 0, C.teal, `opacity="${f1(.1 * k)}"`);
      s += g('', circ(120, 120, 56, C.dark, 'opacity=".75"') + ph('rewind', 120, 120, 64, '#fff', 'fill'), cl(k * 3));
      return s;
    }

    // ---------- act 2 ----------
    const CUR2 = [[RW1, 1150, 770], [B[8] + 1.0, 1150, 770], [B[8] + 1.8, BTN[0] - 6, BTN[1] - 4], [B[8] + 6.4, BTN[0] - 6, BTN[1] - 4], [B[8] + 7.0, BTN[0] + 160, BTN[1] + 120],
      [B[9] + 1.6, BTN[0] + 160, BTN[1] + 120], [B[9] + 3.4, REP[0] - 30, REP[1] - 2], [B[9] + 4.75, REP[0] - 30, REP[1] - 2], [B[9] + 5.5, 1180, 520], [dur, 1180, 520]];
    const tRep = B[9] + 4.5;
    function screen2(t) {
      const cdv = CD0 - (R0 - tOpen) - (t - RW1);
      const rem = E.io(cl((t - (tRep + .5)) / .6)), paneOut = cl((t - (tRep + .4)) / .4);
      const shk = t > B[7] + 2.4 && t < B[7] + 3.4 ? Math.sin(t * 55) * 7 * (1 - cl((t - B[7] - 2.4) / 1)) : 0;
      let s = mailUI({ k: 2, ins: 1, rem, count: rem > .5 ? 3 : 4, sel: rem < .5, openP: 1 - paneOut, countdown: cdv, shake: shk, hover: cl((t - (B[8] + 1.7)) / .15) * (1 - cl((t - (B[8] + 6.4)) / .15)),
        repHi: cl((t - (B[9] + 3.0)) / .3) * (1 - cl((t - tRep) / .3)) * (.6 + .4 * Math.sin(t * 9)), repPress: t > tRep && t < tRep + .14, repDone: cl((t - tRep - .15) / .1) * (1 - paneOut) });
      const fr = focus(t);
      if (fr && paneOut < 1) s += `<path d="M-10,-10H1610V910H-10Z ${rrP(...fr.r, 14)}" fill="#0b1b33" fill-rule="evenodd" opacity="${f1(.42 * fr.a * (1 - paneOut))}"/>`;
      if (paneOut < 1) s += g('', highlights(t, shk), 1 - paneOut);
      // reported: toast
      const tp = cl(spr(t, tRep + .3, 2, .75)) * (1 - cl((t - (B[10] + 1.2)) / .4));
      if (tp > 0) s += g(`translate(${f1((1 - tp) * 520)},0)`, rect(1110, 772, 470, 96, 16, '#0b1b33', 'opacity=".14" filter="url(#blur6)"') + rect(1110, 762, 470, 96, 16, C.green) + ph('check-circle', 1152, 810, 36, '#fff', 'fill') + tf(1182, 803, d.reportedTitle || 'Gemeld bij de IT-servicedesk', 18, '#fff', 800, 'start', S) + tf(1182, 830, d.reportedSub || 'Bedankt! Zij bekijken deze mail.', 17, '#fff', 400, 'start', S), tp);
      const [cx, cy] = path2(CUR2, t);
      if (t < B[11]) s += cursor(cx, cy, 1.15, C.ink, t > tRep && t < tRep + .14);
      // end: lesson complete page on the same screen
      const ep = cl((t - (B[12] + .2)) / .5);
      if (ep > 0) s += g('', lessonDone(t), ep);
      return s;
    }
    const rrP = (x, y, w, h, r) => `M${f1(x + r)},${f1(y)}H${f1(x + w - r)}A${r},${r} 0 0 1 ${f1(x + w)},${f1(y + r)}V${f1(y + h - r)}A${r},${r} 0 0 1 ${f1(x + w - r)},${f1(y + h)}H${f1(x + r)}A${r},${r} 0 0 1 ${f1(x)},${f1(y + h - r)}V${f1(y + r)}A${r},${r} 0 0 1 ${f1(x + r)},${f1(y)}Z`;
    const FR = d.focus || [[666, 128, 930, 116], [664, 398, 474, 190], [664, 594, 900, 146]];
    function focus(t) {
      const a = cl((t - (B[6] + .3)) / .4) * (1 - cl((t - (B[9] + .1)) / .4)); if (a <= 0) return null;
      const k1 = ease(t, B[7] - .1, B[7] + .6), k2 = ease(t, B[8] - .1, B[8] + .6);
      const r = [0, 1, 2, 3].map(j => lerp(lerp(FR[0][j], FR[1][j], k1), FR[2][j], k2));
      return { a, r };
    }
    function highlights(t, shk) {
      let s = '';
      // sign 1: name looks right, the address doesn't, one letter differs
      const n1 = cl((t - (B[6] + 1.3)) / .3) * (1 - cl((t - (B[6] + 2.3)) / .3)), a1 = cl((t - (B[6] + 2.2)) / .3) * (1 - cl((t - (B[7] + .1)) / .3));
      const nw = tws(P.name, L.name[2], 800), aw = tws(ADDR, L.addr[2], 600);
      if (n1 > 0) s += rect(L.name[0] - 10, L.name[1] - 27, nw + 20, 36, 10, 'none', `stroke="${C.teal}" stroke-width="3" opacity="${f1(n1)}"`) + g(`translate(${f1(L.name[0] + nw + 22)},${L.name[1] - 9})`, chip(0, 0, 'naam', { bg: C.teal, fg: '#fff', size: 14, p: 1 }).svg, n1);
      if (a1 > 0) {
        s += rect(L.addr[0] - 10, L.addr[1] - 21, aw * cl(a1 * 1.5) + 20, 30, 9, C.red, `opacity="${f1(.16 * a1)}"`) + rect(L.addr[0] - 10, L.addr[1] - 21, aw + 20, 30, 9, 'none', `stroke="${C.red}" stroke-width="3" opacity="${f1(a1)}"`);
        const lp = spr(t, B[6] + 3.5, 2.2, .55); if (lp > 0) {
          const pre = `<${P.address.split('@')[0]}@${FAKE.slice(0, DIFF)}`, lx = L.addr[0] + tws(pre, L.addr[2], 600), lw = tws(FAKE[DIFF], L.addr[2], 600);
          s += g(`translate(${f1(lx + lw / 2)},${L.addr[1] - 6}) scale(${f4(cl(lp))})`, `<circle r="15" fill="none" stroke="${C.red}" stroke-width="3.5"/>`, a1) + tf(lx + lw / 2, L.addr[1] + 32 + 6 * cl(lp), `${FAKE[DIFF]} ≠ ${REAL[DIFF]}`, 16, C.red, 800, 'middle', S, `opacity="${f1(cl(lp) * a1)}"`);
        }
      }
      // sign 2: pressure words marked, countdown shakes
      const mk = (ln, word, t0, i) => { const p = ease(t, t0, t0 + .45) * (1 - cl((t - (B[8] + .1)) / .3)); if (p <= 0) return ''; const [x, w] = spanX(body[ln], L.body[0], word, L.body[2]); const y = L.body[1] + ln * L.body[3]; return rect(x - 4, y - 21, (w + 8) * p, 30, 6, C.red, `opacity=".22"`) + rect(x - 4, y + 6, (w + 8) * p, 3.5, 2, C.red); };
      (d.pressure || []).forEach((pw, i) => { s += mk(pw[0], pw[1], B[7] + 1.1 + i * .7, i); });
      const ring = cl((t - (B[7] + 2.4)) / .3) * (1 - cl((t - (B[8] + .1)) / .3));
      if (ring > 0) { const [cx, cy, cw, chh] = L.cd; s += g(`translate(${f1(shk)},0)`, rect(cx - 8, cy - 8, cw + 16, chh + 16, 18, 'none', `stroke="${C.red}" stroke-width="4" opacity="${f1(ring * (.6 + .4 * Math.sin(t * 10)))}"`)); }
      // sign 3: hover shows where the link really goes
      const tt = spr(t, B[8] + 2.1, 2.4, .8) * (1 - cl((t - (B[9] + .6)) / .3));
      if (tt > 0) {
        const url = d.linkUrl, dom = d.linkDomain, i = url.indexOf(dom), pre = url.slice(0, i), uw = tws(url, 18, 600) + 12, x0 = BTN[0] - 30, y0 = BTN[1] + 44;
        const hi = ease(t, B[8] + 3.2, B[8] + 3.7);
        let c = rect(x0, y0, uw + 36, 44, 10, '#1E2630') + `<path d="M${x0 + 26},${y0} l10,-10 l10,10 z" fill="#1E2630"/>`;
        c += tf(x0 + 18, y0 + 29, pre, 18, '#fff', 600, 'start', S) + tf(x0 + 18 + tws(pre, 18, 600), y0 + 29, dom, 18, mix('#ffffff', C.red, hi * .65), 800, 'start', S) + tf(x0 + 18 + tws(pre, 18, 600) + tws(dom, 18, 800), y0 + 29, url.slice(i + dom.length), 18, '#fff', 600, 'start', S);
        c += rect(x0 + 18 + tws(pre, 18, 600), y0 + 34, tws(dom, 18, 800) * hi, 3, 1.5, '#FF7B72');
        s += g(`translate(0,${f1((1 - cl(tt)) * -10)})`, c, cl(tt * 1.5));
      }
      return s;
    }
    function lessonDone(t) {
      const u = t - B[12];
      let s = rect(0, 0, 1600, 900, 0, '#F5F8FA') + rect(0, 0, 1600, 84, 0, '#fff') + rect(0, 84, 1600, 1.5, 0, C.line) + logo(T, 60, 42, 46, 'start') + tf(1540, 50, d.academy || 'Havenstad Academy', 20, C.muted, 700, 'end', S);
      const cp = spr(u, .9, 2.2, .6);
      s += g(`translate(800,262) scale(${f4(cl(cp))})`, circ(0, 0, 78, C.greenSoft) + ph('check-circle', 0, 0, 112, C.green, 'fill'));
      s += tf(800, 372, d.doneLabel || 'Les 3 voltooid', 30, C.green, 800, 'middle', S) + tf(800, 456, d.lessonTitle || 'Phishing herkennen', 68, C.ink, 800, 'middle', S);
      const pp = lerp(2, 3, ease(u, 1.6, 2.6)) / (d.lessons || 8);
      s += rect(480, 506, 640, 18, 9, C.line) + rect(480, 506, 640 * pp, 18, 9, C.teal) + tf(800, 566, d.progressLabel || '3 van 8 lessen · Veilig online werken', 24, C.muted, 600, 'middle', S);
      const bp = spr(u, 2.6, 2.2, .75), bw = tws(d.nextLabel, 26, 800) + 120;
      s += g(`translate(0,${f1((1 - cl(bp)) * 20)})`, rect(800 - bw / 2, 616, bw, 74, 37, C.teal) + tf(800 - 22, 662, d.nextLabel, 26, '#fff', 800, 'middle', S) + ph('arrow-right', 800 + bw / 2 - 44, 653, 30, '#fff', 'bold'), cl(bp * 1.5));
      return s;
    }
    // sticky notes on the monitor (recap)
    function notes(t) {
      if (t < B[11]) return '';
      let s = '';
      (d.recap || []).forEach((n, i) => {
        const [x, y, r] = [[500, 300, -6], [1418, 236, 5], [1404, 476, -4]][i], ts = voWord(spec, 11, n.label, B[11] + (d.recapAt || [1.0, 1.7, 2.4])[i]), p = cl((t - ts) / .22);
        if (p <= 0) return;
        const sc = lerp(1.35, 1, E.out(p)), col = ['#FFD45C', '#FFE07A', '#FFCB3D'][i], ck = ease(t, B[11] + 3.3 + i * .3, B[11] + 3.7 + i * .3);
        let c = rect(-92, -84, 184, 184, 4, '#000', `opacity="${f1(.1 + .1 * (1 - p))}" transform="translate(5,${f1(8 + 20 * (1 - p))})"`) + rect(-92, -92, 184, 184, 4, col) + rect(-92, -92, 184, 30, 4, '#000', 'opacity=".05"');
        c += tf(-70, -42, String(i + 1), 38, C.ink, 700, 'start', HAND) + ph(n.icon, 58, -52, 40, C.ink, 'bold') + tf(0, 38, n.label, 50, C.ink, 700, 'middle', HAND);
        if (ck > 0) c += drawCheck(56, 64, 1.3, ck, C.green, 6);
        s += g(`translate(${x},${y}) rotate(${r}) scale(${f4(sc)})`, c);
      });
      return s;
    }
    function overlays2(t) {
      let s = '';
      // after the rewind: what's coming (the three signs)
      const signs = d.signs || [];
      const tp = cl(spr(t, RW1 + .1, 2.2, .78)) * (1 - cl((t - (B[6] - .2)) / .3));
      if (tp > 0) {
        let c = rect(0, 0, W, H, 0, '#0b1b33', `opacity="${f1(.45 * tp)}"`);
        const cw = 980, chh = 330, x0 = W / 2 - cw / 2, y0 = 300;
        let k = mgCard(x0, y0, cw, chh, 32, '#fff', .2) + ph('shield-check', W / 2, y0 + 70, 64, C.teal, 'duotone') + tf(W / 2, y0 + 160, d.howTitle || 'Zo herken je phishing', 56, C.ink, 800, 'middle', S);
        const chs = signs.map((sg, i) => chip(0, 0, `${i + 1}  ${sg}`, { bg: C.tint, fg: C.teal, size: 32 })), tot = chs.reduce((a, c2) => a + c2.w, 0) + 28 * (chs.length - 1); let xx = W / 2 - tot / 2;
        chs.forEach((c2, i) => { const p = spr(t, RW1 + .4 + i * .15, 2.4, .7); k += g(`translate(${f1(xx)},${f1(y0 + 252 + (1 - cl(p)) * 20)})`, c2.svg, cl(p * 1.6)); xx += c2.w + 28; });
        c += g(`translate(${W / 2},${y0 + chh / 2}) scale(${f4(.9 + .1 * tp)}) translate(${-W / 2},${-(y0 + chh / 2)})`, k);
        s += g('', c, tp);
      }
      // sign badge (number + name)
      signs.forEach((sg, i) => {
        const a = B[6 + i] + .15, z = B[7 + i] - .1, p = spr(t, a, 2.2, .7) * (1 - cl((t - z) / .25));
        if (p > 0) { const c = chip(0, 0, sg, { bg: '#fff', fg: C.ink, size: 36, shadow: true }); s += g(`translate(80,${f1(140 + (1 - cl(p)) * 30)})`, circ(56, 0, 60, '#fff') + circ(56, 0, 56, C.teal) + tf(56, 20, String(i + 1), 56, '#fff', 800, 'middle', S) + g('translate(128,0)', c.svg), cl(p * 1.6)); }
      });
      // sign 1: real vs fake, side by side
      const cp = spr(t, B[6] + 3.9, 2.2, .75) * (1 - cl((t - (B[7] + .05)) / .3));
      if (cp > 0) {
        const x0 = W / 2 - 400, y0 = 650;
        let c = mgCard(x0, y0, 800, 240, 26, '#fff', .12);
        const rowD = (y, ok, dom, tag) => { let r = ph(ok ? 'check-circle' : 'x', x0 + 60, y, 44, ok ? C.green : C.red, ok ? 'fill' : 'bold');
          const pre = dom.slice(0, DIFF), mid = dom[DIFF], post = dom.slice(DIFF + 1); let x = x0 + 100;
          r += tf(x, y + 13, pre, 38, C.ink, 700, 'start', S); x += tws(pre, 38, 700);
          r += rect(x - 3, y - 26, tws(mid, 38, 800) + 6, 50, 8, ok ? C.greenSoft : C.redSoft) + tf(x, y + 13, mid, 38, ok ? C.green : C.red, 800, 'start', S); x += tws(mid, 38, 800);
          r += tf(x, y + 13, post, 38, C.ink, 700, 'start', S) + tf(x0 + 760, y + 11, tag, 26, ok ? C.green : C.red, 800, 'end', S); return r; };
        c += rowD(y0 + 70, true, REAL, d.realTag || 'echt') + rect(x0 + 40, y0 + 120, 720, 1.5, 0, C.line) + rowD(y0 + 170, false, FAKE, d.fakeTag || 'nep');
        s += g(`translate(0,${f1((1 - cl(cp)) * 40)})`, c, cl(cp * 1.5));
      }
      // sign 2 note
      const np = spr(t, B[7] + 3.6, 2.2, .7) * (1 - cl((t - (B[8] + .05)) / .3));
      if (np > 0) { const c = chip(0, 0, d.pressureNote || 'Haast + dreigen = alarmsignaal', { icon: 'warning', bg: C.red, fg: '#fff', iconCol: '#fff', size: 34, shadow: true }); s += g(`translate(${f1(W - 80 - c.w)},${f1(880 + (1 - cl(np)) * 30)})`, c.svg, cl(np * 1.5)); }
      // sign 3 verdict
      const vp = spr(t, B[8] + 6.0, 2.4, .6) * (1 - cl((t - (B[9] + .5)) / .3));
      if (vp > 0) { const c = chip(0, 0, d.noClick || 'Niet klikken', { icon: 'prohibit', bg: C.red, fg: '#fff', iconCol: '#fff', size: 40, shadow: true }); const [bx, by] = camXY(K2, t, ...I2W(L.btn[0] + BTN_W, BTN[1])); s += g(`translate(${f1(Math.min(W - 40 - c.w, bx + 40))},${f1(by)}) rotate(-4) scale(${f4(lerp(1.3, 1, cl(vp)))})`, c.svg, cl(vp * 2)); }
      // IT checks it, colleagues get warned (light split screen mirrors the dark one)
      s += panel(t, B[10] + .3, B[11] - .2, C.tint2);
      const vp2 = spr(t, B[10] + .9, 1.8, .72) * (1 - cl((t - (B[11] - .25)) / .35));
      if (vp2 > 0) {
        const cx = 1510, cy = 400, r = 220, id = uid('vg'), k = cl(vp2);
        let c = circ(cx, cy + 14, r * k, '#0b1b33', 'opacity=".12" filter="url(#blur12)"') + circ(cx, cy, r * k + 10, '#fff') + circ(cx, cy, r * k, mix(C.teal, '#fff', .78));
        c += `<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${f1(r * k)}"/></clipPath><g clip-path="url(#${id})">${lotPlace('it', t - B[10], cx, cy + 20, r * 2.3, { crop: d.itCrop || [430, 120, 900, 900] })}</g>`;
        c += chip(cx - (tws(d.itLabel || 'IT-servicedesk', 30) + 100) / 2, cy + r + 46, d.itLabel || 'IT-servicedesk', { icon: 'shield-check', bg: C.teal, fg: '#fff', iconCol: '#fff', size: 30, p: spr(t, B[10] + 1.3, 2.2, .75) }).svg;
        (d.colleagues || []).forEach((ini, i) => { const x = 1240 + i * 180, y = 880, p = spr(t, B[10] + 2.2 + i * .18, 2.4, .65); if (p <= 0) return;
          c += `<line x1="${cx}" y1="${cy + r}" x2="${x}" y2="${y - 40}" stroke="${C.teal}" stroke-width="3" stroke-dasharray="6 8" opacity="${f1(.5 * cl(p))}"/>`;
          c += g(`translate(${x},${y}) scale(${f4(cl(p))})`, circ(0, 0, 40, '#fff') + circ(0, 0, 34, [C.teal, C.amber, '#6C8EA6', C.tealD][i % 4]) + tf(0, 9, ini, 24, '#fff', 800, 'middle', S) + g('translate(30,-30)', circ(0, 0, 18, C.red) + ph('warning', 0, -1, 22, '#fff', 'fill'))); });
        s += g(`translate(${cx},${cy}) scale(${f4(.88 + .12 * k)}) translate(${-cx},${-cy})`, c, cl(vp2 * 1.6));
      }
      return s;
    }
    function act2(t) { return filmCam(K2, t, desk(t, screen2(t), { notes: notes(t) })) + overlays2(t); }

    // ---------- sound ----------
    [[tArr, 'ding', .5], [tArr + .05, 'buzz', .4], [B[1] + .5, 'click'], [B[1] + .55, 'swoosh'], [B[2] + .4, 'riser', .45], [B[2] + .9, 'pop'], [B[2] + 1.05, 'pop'], [B[3] - .45, 'click'], [B[3] + .5, 'click'], [B[3] + .7, 'swoosh'],
      [B[3] + 1.5, 'type', .4], [B[3] + 2.75, 'type', .4], [B[3] + 3.75, 'click'], [B[3] + 3.95, 'whoosh', .7], [B[3] + 4.35, 'thud', .5], [B[3] + 4.7, 'pop'], [B[4] + .55, 'pop'],
      ...[0, 1, 2].map(i => [voWord(spec, 4, (d.reachWords || [])[i] || '-', B[4] + (d.unlockAt || [3.0, 3.8, 4.6])[i]), 'thud', .5]), [RW0, 'rewind', .8], [RW1 + .15, 'swoosh'], [B[6] + .15, 'pop'], [B[6] + 2.2, 'swoosh'], [B[6] + 3.5, 'ding', .4], [B[6] + 3.9, 'swoosh'],
      [B[7] + .15, 'pop'], [B[7] + 1.1, 'scribble', .5], [B[7] + 1.8, 'scribble', .5], [B[7] + 2.4, 'tick'], [B[7] + 2.6, 'tick'], [B[7] + 2.8, 'tick'], [B[7] + 3.6, 'pop'], [B[8] + .15, 'pop'], [B[8] + 2.1, 'pop'], [B[8] + 6.0, 'thud', .5],
      [B[9] + .3, 'swoosh'], [tRep, 'click'], [tRep + .3, 'chime', .5], [B[10] + .3, 'whoosh', .6], [B[10] + .9, 'pop'], ...[0, 1, 2, 3].map(i => [B[10] + 2.2 + i * .18, 'pop', .4]),
      [B[11], 'whoosh', .5], ...[0, 1, 2].map(i => [voWord(spec, 11, ((d.recap || [])[i] || {}).label || '-', B[11] + (d.recapAt || [1.0, 1.7, 2.4])[i]), 'slap', .55]), ...[0, 1, 2].map(i => [B[11] + 3.3 + i * .3, 'scribble', .35]), [B[12] + .3, 'whoosh', .5], [B[12] + 1.1, 'chime', .55]].forEach(([tt, k, gg]) => sfx(tt, k, gg));

    // ---------- captions ----------
    const capList = capChunks(spec, caps, B).map(c => [c.a, c.z, c.text]);
    function captions(t) {
      if (spec.captions === false) return '';
      const cc = capList.find(([a, z]) => t >= a && t < z); if (!cc) return '';
      const sz = 32, w = twF(cc[2], sz, 700, S) + 52, a = cl((t - cc[0]) / .12) * cl((cc[1] - t) / .08 + .3);
      return g(`translate(${W / 2},${H - 58})`, rect(-w / 2, -29, w, 58, 29, C.ink, 'opacity=".86"') + tf(0, 11, cc[2], sz, '#fff', 700, 'middle', S), a);
    }
    function frame(t) {
      const s = t < RW0 ? act1(t) : t < RW1 ? rewind(t) : act2(t);
      return `<defs>${MG_DEFS}</defs>` + s + captions(t) + grain(T);
    }
    return { duration: dur, beats: B.slice(0, B.length - 1).map((t0, i) => ({ t0, t1: B[i + 1], vo: typeof raw[i] === 'string' ? raw[i] : raw[i].vo })), frame, captions: capList, events: ev.sort((a, b) => a.t - b.t) };
  },
};
