// SVGRIG: skeletal cut-out rig for illustrator kits (vector parts stay exactly as drawn).
// Same interface as SKIN.makeRig, so RIGCTL (IK poses, springs, weight shifts, feet lock) drives it.
// Hierarchy: pelvis -> legs (hip IK, shoes stay flat) | spine -> sleeves, upper arm -> forearm -> hand (swappable)
//            spine -> neck -> head (features swap: eyes, brows, mouth visemes) ; back hair lags behind the head.
(function () {
  const D2R = Math.PI / 180;
  const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ss = x => { x = cl(x); return x * x * (3 - 2 * x); };
  const n2 = v => (Math.round(v * 100) / 100), n4 = v => (Math.round(v * 1e4) / 1e4);
  const rotP = (p, c, a) => { const s = Math.sin(a * D2R), co = Math.cos(a * D2R), x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + x * co - y * s, c[1] + x * s + y * co]; };
  const dg = v => Math.atan2(v[1], v[0]) / D2R;
  const wrap = a => ((a + 540) % 360) - 180;
  function solve2(chain, target, pole) {
    const [A, B, Cc] = chain, L1 = Math.hypot(B[0] - A[0], B[1] - A[1]), L2 = Math.hypot(Cc[0] - B[0], Cc[1] - B[1]);
    const dx = target[0] - A[0], dy = target[1] - A[1], d = Math.max(Math.abs(L1 - L2) + .5, Math.min(Math.hypot(dx, dy), L1 + L2 - .2));
    const base = Math.atan2(dy, dx), ca = Math.acos(cl((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), ck = Math.acos(cl((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
    const r1 = Math.atan2(B[1] - A[1], B[0] - A[0]), r2 = Math.atan2(Cc[1] - B[1], Cc[0] - B[0]) - r1;
    let best = null;
    for (const sg of [1, -1]) {
      const th = base - sg * ca, kn = sg * (Math.PI - ck), el = [A[0] + Math.cos(th) * L1, A[1] + Math.sin(th) * L1];
      const score = (el[0] - A[0]) * pole[0] + (el[1] - A[1]) * pole[1];
      if (!best || score > best.score) best = { score, a0: wrap((th - r1) / D2R), a1: wrap((kn - r2) / D2R) };
    }
    return [best.a0, best.a1];
  }
  // brand recolour of raw kit svg: rgb(…%) fills/strokes -> hex, then exact-colour remap
  function hexOf(rgb) { const v = rgb.slice(4, -1).split(',').map(x => parseFloat(x)); return '#' + v.map(x => Math.round(x * 2.55).toString(16).padStart(2, '0')).join(''); }
  function recolor(s, map) { return s.replace(/(fill|stroke)="(rgb\([^)]*\))"/g, (m, a, c) => { const h = hexOf(c); return `${a}="${map[h] || h}"`; }).replace(/(fill|stroke)="(#[0-9a-fA-F]{6})"/g, (m, a, h) => `${a}="${map[h.toLowerCase()] || h}"`); }

  // hands per pose for kit rigs (the skin rigs only know 'open' / 'pointUp')
  const KITHANDS = {
    point: { handR: 'point' }, present: { handR: 'palm', aimR: -60 }, shrug: { handR: 'palm', handL: 'palm', aimR: -40, aimL: -140 },
    fistPump: { handR: 'thumb' }, pointUp: { handR: 'point', aimR: -88 },
  };
  const KITPOSES = {
    talkA: { R: [285, 330], L: [265, 345], pR: [-.2, 1], pL: [-.2, 1], handR: 'palm', handL: 'palm', aimR: -35, aimL: -145, face: 'talk' },
    talkB: { R: [300, 210], L: [80, 455], pR: [.3, 1], pL: [.2, 1], handR: 'palm', aimR: -50, face: 'talk', head: 5, lean: 2 },
    talkC: { R: [80, 455], L: [300, 210], pR: [.2, 1], pL: [.3, 1], handL: 'palm', aimL: -130, face: 'talk', head: -5, lean: -2 },
    think: { R: [42, -222], L: [95, 315], pR: [1, -.25], pL: [1, .1], handR: 'open', aimR: -150, face: 'h_worried', head: -7, lean: -2, look: -1 },
    thumbsUp: { R: [300, 60], L: { at: 'hang', off: [6, -10] }, pR: [.3, 1], handR: 'thumb', aimR: -80, face: 'h_grin', head: 6, lean: 3 },
    peace: { R: [260, -150], L: { at: 'hang', off: [6, -10] }, pR: [1, .5], handR: 'peace', aimR: -95, face: 'h_happy', head: 8, lean: 3 },
    explain: { R: [330, 150], L: [80, 455], pR: [.3, 1], pL: [.2, 1], handR: 'palm', aimR: -55, face: 'talk', head: 4, lean: 2 },
    welcome: { R: [420, 60], L: [420, 60], pR: [.2, 1], pL: [.2, 1], handR: 'palm', handL: 'palm', aimR: -50, aimL: -130, face: 'h_happy', head: 3 },
    listen: { R: { at: 'hang', off: [4, -6] }, L: { at: 'hang', off: [4, -6] }, face: 'head', head: -5, lean: -1.5 },
    nod: { R: { at: 'hang', off: [4, -6] }, L: { at: 'hang', off: [4, -6] }, face: 'h_happy', head: 7 },
  };
  function makeSvgRig(R, opt = {}) {
    const map = Object.fromEntries(Object.entries(opt.recolor || {}).map(([a, b]) => [a.toLowerCase(), b]));
    const fix = s => recolor(s, map);
    const G = {}; for (const [k, v] of Object.entries(R.groups)) G[k] = fix(v);
    const HANDS = {}; for (const [k, v] of Object.entries(R.hands)) HANDS[k] = Object.assign({}, v, { svg: fix(v.svg) });
    const F = {}; for (const [k, v] of Object.entries(R.feats)) { F[k] = {}; for (const [kk, vv] of Object.entries(v)) F[k][kk] = fix(vv); }
    const J = R.J, AX = J.ax, mir = p => [2 * AX - p[0], p[1]], AS = R.artSide || 'R', OS = AS === 'R' ? 'L' : 'R';
    const CH = { [AS]: [J.sh, J.el, J.wr], [OS]: [mir(J.sh), mir(J.el), mir(J.wr)] };
    const L1 = Math.hypot(J.el[0] - J.sh[0], J.el[1] - J.sh[1]), L2 = Math.hypot(J.wr[0] - J.el[0], J.wr[1] - J.el[1]);
    const RFD = dg([J.wr[0] - J.el[0], J.wr[1] - J.el[1]]);      // rest forearm direction (R side, art space)
    const HIP = { L: J.hipL, R: J.hipR }, ANK = { L: J.ankleL, R: J.ankleR };
    const spec = { arms: { R: { chain: CH.R, socket: CH.R[0] }, L: { chain: CH.L, socket: CH.L[0] } }, head: { y: R.top }, ground: R.ground };
    const bend = h => { const H = HANDS[h || 'rest'] || HANDS.rest; return wrap(H.hdir - H.fdir); };

    function armIK(s, rel, pole) {
      const ch = CH[s], tgt = [ch[0][0] + rel[0], ch[0][1] + rel[1]];
      if (!pole) { // keep the elbow on the side the illustrator drew it (prevents IK flips)
        const ax = ch[2][0] - ch[0][0], ay = ch[2][1] - ch[0][1], ex = ch[1][0] - ch[0][0], ey = ch[1][1] - ch[0][1], k = (ex * ax + ey * ay) / (ax * ax + ay * ay);
        const elb = [ex - ax * k, ey - ay * k];
        pole = Math.hypot(elb[0], elb[1]) > 1 ? elb : [s === 'L' ? -.8 : .8, .6];
      }
      return solve2(ch, tgt, pole);
    }
    function handAim(s, a0, a1, chest, deg, hand) {
      const b = bend(hand);
      if (s === AS) return wrap(deg - b - (RFD + chest + a0 + a1));
      return wrap(deg + b - ((180 - RFD) + chest + a0 + a1));
    }
    const armLen = () => L1 + L2;
    const hang = s => CH[s][2];
    const waveLM = s => { const st = CH[s][0], sd = s === 'L' ? -1 : 1; return [st[0] + sd * L1 * .9, st[1] + L1 * .12 - L2 * .97]; };
    const landmark = (n, s) => n === 'wave' ? waveLM(s) : n === 'hang' ? hang(s) : n === 'chin' ? [J.eyeMid[0], J.eyeMid[1] + 20] : n === 'hip' ? HIP[s] : n === 'chest' ? [J.waist[0], J.waist[1] - 40] : J.neck;
    const restFoot = s => ANK[s].slice();
    // pelvis transform as a point map (for leg IK)
    const pelvisPt = (o, p) => { const q = rotP(p, J.pelvis, o.pelvis || 0); return [q[0] + (o.x || 0), q[1] + (o.y || 0)]; };
    function legLock(s, foot, o) {
      const hw = pelvisPt(o, HIP[s]), v0 = [ANK[s][0] - HIP[s][0], ANK[s][1] - HIP[s][1]], v = [foot[0] - hw[0], foot[1] - hw[1]];
      return [wrap(dg(v) - dg(v0)), Math.hypot(v[0], v[1]) / Math.hypot(v0[0], v0[1]), 0, foot[0], foot[1]];
    }

    function face(o) {
      const fc = o.face || 'head';
      let eyes = 'open', brows = 'normal', mouth = 'rest';
      if (fc === 'h_happy') mouth = 'open';
      else if (fc === 'h_laugh') { mouth = 'open'; eyes = 'happy'; }
      else if (fc === 'h_worried') { mouth = 'flat'; brows = 'worried'; }
      else if (fc === 'h_surprised') { mouth = 'O'; brows = 'up'; }
      else if (fc === 'h_grin') mouth = 'grin';
      if (o.mouth) mouth = o.mouth;
      if (o.blink && eyes === 'open') eyes = 'closed';
      const lx = cl(o.look || 0, -1, 1) * 1.6, by = -(o.brow || 0) * 2.2;
      return `<g transform="translate(${n2(lx)},0)">${F.eyes[eyes]}</g><g transform="translate(${n2(lx * .7)},${n2(by)})">${F.brows[brows]}</g>` + (F.mouth[mouth] || F.mouth.rest);
    }
    function frame(o) {
      const arm = o.arm || {}, leg = o.leg || {}, hand = o.hand || {};
      const Mp = `translate(${n2(o.x || 0)},${n2(o.y || 0)}) rotate(${n2(o.pelvis || 0)},${J.pelvis[0]},${J.pelvis[1]})`;
      const spineA = (o.lean || 0) + (o.spineLow || 0) + (o.chest || 0);
      const sy = o.breath != null ? o.breath : 1;
      const Mt = `${Mp} rotate(${n2(spineA)},${J.waist[0]},${J.waist[1]}) translate(0,${n4(J.waist[1] * (1 - sy))}) scale(1,${n4(sy)})`;
      const hsy = o.headSY || 1;
      const Mh = `${Mt} rotate(${n2(o.headA || 0)},${J.neck[0]},${J.neck[1]}) translate(${n4(J.neck[0] * (hsy - 1))},${n4(J.neck[1] * (1 - hsy))}) scale(${n4(2 - hsy)},${n4(hsy)})`;
      // legs: rigid pants rotate at the hip (tiny stretch keeps the foot planted), shoes stay flat on the floor
      let legs = '';
      for (const s of 'LR') {
        const l = leg[s] || [0, 1, 0], hw = pelvisPt(o, HIP[s]), th0 = dg([ANK[s][0] - HIP[s][0], ANK[s][1] - HIP[s][1]]), st = cl(l[1] || 1, .9, 1.06);
        const ft = l.length > 3 ? [l[3], l[4]] : ANK[s];
        legs += `<g transform="translate(${n2(hw[0])},${n2(hw[1])}) rotate(${n2(l[0] + th0 - 90)}) scale(1,${n4(st)}) rotate(${n2(90 - th0)}) translate(${-HIP[s][0]},${-HIP[s][1]})">${G['leg' + s]}</g>`;
        legs += `<g transform="translate(${n2(ft[0] - ANK[s][0])},${n2(ft[1] - ANK[s][1])})">${G['shoe' + s]}</g>`;
      }
      // arms: the art side is drawn as cut, the other side mirrored with negated angles (identical art, both sides)
      const A = {}, sm = `translate(${2 * AX},0) scale(-1,1)`, CAP = R.caps || {};
      const capOf = (c, x, y) => c ? `<circle cx="${n2(x + (c.dx || 0))}" cy="${n2(y + (c.dy || 0))}" r="${c.r}" fill="${map[c.color] || c.color}"/>` : '';
      for (const s of 'LR') {
        const a = arm[s] || [0, 0, 0], sg = s === AS ? 1 : -1;
        const lift = ss((Math.abs(a[0]) - 70) / 90), raise = `translate(${n2(-2.2 * lift)},${n2(-4.5 * lift)})`;
        const base = `${Mt} ${s !== AS ? sm : ''} ${raise}`;
        const tU = `${base} rotate(${n2(sg * a[0])},${J.sh[0]},${J.sh[1]})`;
        const tF = `${tU} rotate(${n2(sg * a[1])},${J.el[0]},${J.el[1]})`;
        const H = HANDS[hand[s]] || HANDS.rest;
        const tH = `${tF} rotate(${n2(sg * (a[2] || 0))},${J.wr[0]},${J.wr[1]}) translate(${J.wr[0]},${J.wr[1]}) rotate(${n2(RFD - H.fdir)}) translate(${-H.wrist[0]},${-H.wrist[1]})`;
        const sk = o.sleeveK != null ? o.sleeveK : (a[0] < 0 ? .7 : .9), tS = `${base} rotate(${n2(sg * a[0] * sk)},${J.sh[0]},${J.sh[1]})`;
        const elbow = `<g transform="${tF}">${capOf(CAP.elbow, J.el[0], J.el[1])}</g>`;
        A[s] = { upper: `<g transform="${tU}">${G.upper}</g>`,
          sleeve: G.sleeve ? `<g transform="${tS}">${G.sleeve}</g><g transform="${base}">${capOf(CAP.shoulder, J.sh[0], J.sh[1])}</g>` : '',
          fore: (CAP.elbowUnder ? '' : elbow) + `<g transform="${tF}">${G.fore}</g><g transform="${tH}">${H.svg}</g>`, elbow };
        A[s].arm = elbow + A[s].upper + `<g transform="${tF}">${G.fore}</g><g transform="${tH}">${H.svg}</g>`;
      }
      const hairA = (o.headA || 0) * .85 + (o.hair || 0);
      const Mhair = `${Mt} rotate(${n2(hairA)},${J.crown ? J.crown[0] : J.neck[0]},${J.crown ? J.crown[1] : J.neck[1] - 46})`;
      const LY = {
        legs, hips: `<g transform="${Mp}">${G.hips}</g>`, hairBack: G.hairBack ? `<g transform="${Mhair}">${G.hairBack}</g>` : '',
        upperL: A.L.upper, upperR: A.R.upper, sleeveL: A.L.sleeve, sleeveR: A.R.sleeve, foreL: A.L.fore, foreR: A.R.fore, armL: A.L.arm, armR: A.R.arm,
        torso: `<g transform="${Mt}">${G.neck || ''}${G.torso}</g>`, head: `<g transform="${Mh}">${G.headBase}${face(o)}${G.frontHair || ''}</g>`,
        hoodFront: G.hoodFront ? `<g transform="${Mt}">${G.hoodFront}</g>` : '', strap: G.strap ? `<g transform="${Mt}">${G.strap}</g>` : '', farFill: G.farFill ? `<g transform="${Mt}">${G.farFill}</g>` : '',
      };
      const order = R.order || ['legs', 'hips', 'hairBack', 'upperL', 'upperR', 'sleeveL', 'sleeveR', 'torso', 'head', 'foreL', 'foreR'];
      return `<g>${order.map(k => LY[k] || '').join('')}</g>`;
    }
    const shadow = G.shadow;
    let PO = null; // pose overrides for kit hands (point/palm/thumb/peace), merged over RIGCTL's library on first use
    const poses = () => PO || (PO = Object.assign({}, ...Object.entries(Object.assign({}, window.RIGCTL.POSES, KITPOSES)).map(([k, v]) => ({ [k]: Object.assign({}, window.RIGCTL.POSES[k] || {}, v, (KITHANDS[k] || {})) }))));
    return { get poses() { return poses(); }, spec, landmark, handAim, armIK, legLock, restFoot, armLen, frame, shadow, GROUND: R.ground, CX: R.cx, TOP: R.top, defs: R.defs, svg: true, J, CH };
  }
  window.makeSvgRig = makeSvgRig;
})();
