// RIGCTL: animator-level control layer over SKIN.
// - poses are defined as hand/foot IK targets (not joint angles), so they always read correctly
// - pose-to-pose blending with arcs, spring follow-through (overshoot + settle), procedural idle layers
// - feet stay locked to the floor through weight shifts, squats and lean
(function () {
  const EZ = {
    io: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2, out: x => 1 - Math.pow(1 - x, 3), in: x => x * x * x, lin: x => x,
    back: x => { const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); }
  };
  // hand targets relative to each shoulder socket (kit units, wrist position). +x = outward for that side.
  // pole: elbow preference [outward, down]
  const POSES = {
    idle:     { R: { at: 'hang', off: [2, -4] }, L: { at: 'hang', off: [2, -4] }, face: 'head' },
    hips:     { R: [95, 315], L: [95, 315], pR: [1, .1], pL: [1, .1], face: 'h_happy', lean: 0 },
    wave:     { R: { at: 'wave' }, L: { at: 'hang', off: [6, -10] }, pR: [1, .15], aimR: -92, handR: 'open', face: 'h_happy', head: 6, lean: 3, wave: 1 },
    waveBig:  { R: { at: 'wave', off: [30, -20] }, L: { at: 'hang', off: [-30, -16] }, pR: [1, .1], aimR: -90, handR: 'open', face: 'h_laugh', head: 8, lean: 4, wave: 1.0 },
    present:  { R: [430, 120], L: { at: 'hang', off: [6, -10] }, pR: [.2, 1], face: 'h_happy', head: 7, lean: 4, look: 1 },
    point:    { R: [480, -60], L: { at: 'hang', off: [10, -12] }, pR: [0, 1], face: 'h_happy', head: 6, lean: 5, look: 1 },
    pointUp:  { R: [150, -455], L: { at: 'hang', off: [10, -12] }, pR: [1, .2], aimR: -88, handR: 'pointUp', face: 'h_surprised', head: -4 },
    think:    { R: { at: 'chin', off: [68, -16] }, L: [-10, 300], pR: [1, .9], pL: [1, 1], face: 'h_worried', head: -9, lean: -2 },
    talkA:    { R: [215, 300], L: [200, 315], pR: [.5, 1], pL: [.5, 1], face: 'talk' },
    talkB:    { R: [290, 205], L: [150, 370], pR: [.4, 1], pL: [.6, 1], face: 'talk', head: 5, lean: 2 },
    talkC:    { R: [150, 370], L: [290, 205], pR: [.6, 1], pL: [.4, 1], face: 'talk', head: -5, lean: -2 },
    shrug:    { R: [255, 170], L: [255, 170], pR: [0, 1], pL: [0, 1], face: 'h_worried', head: 10 },
    cheer:    { R: [170, -470], L: [170, -470], pR: [1, .1], pL: [1, .1], aimR: -84, aimL: -96, handR: 'open', handL: 'open', face: 'h_laugh' },
    fistPump: { R: [470, -120], L: [120, -60], pR: [0, 1], pL: [.15, 1], face: 'h_laugh', head: -6, lean: -5 },
    crouch:   { R: [-60, 330], L: [-60, 330], pR: [1, 1], pL: [1, 1], face: 'head', lean: 2 },
  };
  const side = (s, v) => [s === 'L' ? -v[0] : v[0], v[1]];
  // springs: deterministic integration with cache (frames render in order)
  const SPR = {};
  function spring(key, t, target, f = 3.2, z = .5) {
    let st = SPR[key];
    if (!st || t < st.t - 1e-6 || t - st.t > 2) { const t0 = Math.max(0, t - 2.5); st = SPR[key] = { t: t0, x: target(t0).slice(), v: target(t0).map(() => 0) }; } // warm-up: chunked renders match a straight render
    const w = 2 * Math.PI * f, dt = 1 / 240;
    while (st.t + dt <= t) {
      st.t += dt; const g = target(st.t);
      for (let i = 0; i < g.length; i++) { const a = w * w * (g[i] - st.x[i]) - 2 * z * w * st.v[i]; st.v[i] += a * dt; st.x[i] += st.v[i] * dt; }
    }
    return st.x;
  }
  function seg(keys, t) { // keys: [t, pose, dur, ease]
    let i = 0; while (i < keys.length - 1 && t >= keys[i + 1][0]) i++;
    const k = keys[i], prev = keys[i - 1];
    const u = prev ? Math.min(1, (t - k[0]) / (k[2] || .45)) : 1;
    return { from: prev ? prev[1] : k[1], to: k[1], u: EZ[k[3] || 'io'](u), raw: u, k };
  }
  const lerp = (a, b, u) => a + (b - a) * u;
  // raw (pre-spring) controls at time t
  // resolve a hand target: plain [x,y] (authored for a 498u arm) or anchored to a body landmark of this rig
  function tgt(s, v, rig, K) {
    if (Array.isArray(v)) return side(s, v);
    const sp = rig.spec, sh = sp.arms[s].socket || sp.arms[s].chain[0], lm = rig.landmark(v.at, s);
    const off = side(s, v.off || [0, 0]);
    return [(lm[0] - sh[0]) / K + off[0], (lm[1] - sh[1]) / K + off[1]];
  }
  function controls(tl, t, rig, K) {
    const PZ = n => (rig.poses && rig.poses[n]) || POSES[n] || (tl.poseLib && tl.poseLib[n]); const sg = seg(tl.poses, t), A = PZ(sg.from), B = PZ(sg.to), u = sg.u;
    const hand = s => {
      const a = tgt(s, A[s], rig, K), b = tgt(s, B[s], rig, K);
      // arc: lift the midpoint outward/up so hands travel in arcs, not straight lines
      const arc = Math.sin(Math.PI * u) * Math.min(120, Math.hypot(b[0] - a[0], b[1] - a[1]) * .25);
      return [lerp(a[0], b[0], u) + (s === 'L' ? -arc : arc) * .6, lerp(a[1], b[1], u) - arc];
    };
    const num = (k, d = 0) => lerp(A[k] ?? d, B[k] ?? d, u);
    const pole = s => { if (!A['p' + s] && !B['p' + s] && A[s] && A[s].at === 'hang' && B[s] && B[s].at === 'hang') return null; // resting arm: keep drawn elbow side
      const pa = A['p' + s] || [.8, .6], pb = B['p' + s] || [.8, .6]; return side(s, [lerp(pa[0], pb[0], u), lerp(pa[1], pb[1], u)]); };
    const aim = s => { const ka = 'aim' + s, va = A[ka], vb = B[ka]; if (va == null && vb == null) return null; return { a: va ?? vb, b: vb ?? va, wa: va == null ? 0 : 1, wb: vb == null ? 0 : 1, u }; };
    const hand2 = s => (u > .35 ? B : A)['hand' + s] || null;
    return { hdR: hand2('R'), hdL: hand2('L'), aR: aim('R'), aL: aim('L'), hR: hand('R'), hL: hand('L'), pR: pole('R'), pL: pole('L'), head: num('head'), lean: num('lean'), wave: num('wave'), face: (u > .4 ? B : A).face, look: num('look') };
  }
  const hsh = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  // blinks at irregular 2-5s intervals, ~0.13s long; occasional double blink
  function blinkAt(t, id) {
    const seed = (id || 'c').split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    let bt = .6 + hsh(seed) * 1.5, i = 0;
    while (bt < t + .2) { if (t >= bt && t < bt + .13) return true; const dbl = hsh(seed + i * 7.3) < .18; bt += dbl ? .26 : 2 + hsh(seed + i * 3.1) * 3; i++; }
    return false;
  }
  // talking: syllable-rate mouth shapes (≈8/s, irregular lengths), short closed beats between words
  const VIS = ['open', 'small', 'O', 'open', 'grin', 'o', 'open', 'small'];
  function viseme(t, id) {
    const seed = (id || 'c').length * 13.7;
    let u = 0, i = 0;
    while (true) { const d = .085 + hsh(seed + i) * .09; if (u + d > t) break; u += d; i++; }
    if (hsh(seed + i * 1.7) < .14) return 'rest';
    return VIS[Math.floor(hsh(seed + i * 2.3) * VIS.length)];
  }
  // tl: { poses:[[t,pose,dur,ease]], body:[[t,{y,x,weight}],...] , look:[[t,deg]] }
  function pose(tl, t, id = 'c', rig = window.SKIN) {
    const K = rig.armLen('R') / 498; // pose library is authored for a 498u arm: scale to this character
    const c = controls(tl, t, rig, K);
    // spring follow-through on hand targets (wrist leads, shoulder solved by IK)
    const hs = spring(id + 'h', t, tt => { const q = controls(tl, tt, rig, K); return [...q.hR, ...q.hL]; }, 3.1, .5);
    let hR = [hs[0] * K, hs[1] * K], hL = [hs[2] * K, hs[3] * K];
    // body + head on slower, looser springs: hips lead, chest follows, head trails (overlapping action)
    const bs = spring(id + 'b', t, tt => { const q = controls(tl, tt, rig, K), b = tl.body ? tl.body(tt) : {}; return [q.lean, b.weight || 0]; }, 1.9, .62);
    const hd = spring(id + 'd', t, tt => [controls(tl, tt, rig, K).head], 1.5, .42);
    const lean = bs[0], head = hd[0];
    // procedural layers
    const br = Math.sin(t * 2.3);
    hR[1] -= br * 4 * K; hL[1] -= br * 4 * K;
    if (c.wave > 0) { const w = Math.sin(t * 9) * 70 * c.wave * K; hR[0] += w * .75; hR[1] += Math.abs(w) * .1; }
    const body = tl.body ? tl.body(t) : { x: 0, y: 0, weight: 0 };
    const air = (body.y || 0) < -20, wgt = air ? 0 : bs[1], sway = Math.sin(t * .9);
    // contrapposto: hips slide + tilt over the support leg, spine counter-tilts so shoulders go the other way
    const o = {
      x: ((body.x || 0) + wgt * 42 + sway * 5) * K, y: ((body.y || 0) + Math.abs(wgt) * 2 - Math.abs(br) * 1.5) * K,
      pelvis: wgt * 4.2 + sway * .6,
      lean: lean + br * .3 + (body.lean || 0), spineLow: -wgt * 3.2 - sway * .4, chest: -wgt * 3.6 - sway * .5,
      headA: head + Math.sin(t * 1.25) * 1.4 + wgt * 1.8 + (body.head || 0),
      headSY: 1 + br * .004 + (body.squashHead || 0)
    };
    const aR = rig.armIK('R', hR, c.pR), aL = rig.armIK('L', hL, c.pL);
    // wrist: relaxed follow of forearm motion + wave flick
    // wrist: follow the forearm by default; poses with an aim point the hand in world space (blended in/out)
    const chestA = o.lean + o.chest + o.spineLow + o.pelvis;
    const wrist = (s, a, ai, flick) => {
      if (!ai) return flick;
      const w = lerp(ai.wa, ai.wb, ai.u), deg = lerp(ai.a, ai.b, ai.u) + flick;
      return lerp(flick, rig.handAim(s, a[0], a[1], chestA, deg, s === 'R' ? c.hdR : c.hdL), w);
    };
    const wf = c.wave > 0 ? Math.sin(t * 10.5 - .6) * 14 * c.wave : 0;
    o.arm = { R: [aR[0], aR[1], wrist('R', aR, c.aR, wf)], L: [aL[0], aL[1], wrist('L', aL, c.aL, 0)] };
    // feet locked to floor (or driven by body.feet for steps/jumps)
    const fL = rig.restFoot('L'), fR = rig.restFoot('R');
    const fo = JSON.parse(JSON.stringify(body.feet || { L: [0, 0], R: [0, 0] }));
    const sq = Math.max(0, body.y || 0) * .32; fo.L[0] -= sq; fo.R[0] += sq; // feet widen in a squat so knees don't splay
    o.leg = { L: rig.legLock('L', [fL[0] + fo.L[0] * K, fL[1] + fo.L[1] * K], o), R: rig.legLock('R', [fR[0] + fo.R[0] * K, fR[1] + fo.R[1] * K], o) };
    // face
    let face = c.face || 'head';
    o.hair = (spring(id + 'hr', t, tt => [controls(tl, tt, rig, K).head + (tl.body ? (tl.body(tt).weight || 0) * 6 : 0)], 1.05, .28)[0] - head) * 1.3 + Math.sin(t * 1.7 + .6) * .8;
    if (face === 'talk' && rig.svg) { face = 'head'; o.mouth = viseme(t, id); }
    if (face === 'talk') { const n = Math.floor(t * 9), r = Math.abs(Math.sin(n * 12.9898) * 43758.5453 % 1); face = r < .3 ? 'head' : (r < .75 ? 'h_happy' : 'h_laugh'); }
    if (tl.face) face = tl.face(t) || face;
    o.hand = { R: c.hdR, L: c.hdL };
    o.face = face; o.blink = blinkAt(t, id) && !/laugh/.test(face) ? 1 : 0;
    o.armFront = { L: true, R: true };
    return o;
  }
  window.RIGCTL = { POSES, pose, EZ, spring, viseme, blinkAt };
})();
