// SKIN: generic bone rig with mesh-deformed limbs (original art only). WebGL render -> <image> for the SVG engine.
// makeRig(spec) builds one character; spec describes textures, joint chains and attachments (see fpspec.js / agency specs).
(function () {
  const D2R = Math.PI / 180;
  const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  const T = (x, y) => [1, 0, 0, 1, x, y];
  const Rot = (a, cx = 0, cy = 0) => { const c = Math.cos(a * D2R), s = Math.sin(a * D2R); return [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]; };
  const Sc = (sx, sy, cx = 0, cy = 0) => [sx, 0, 0, sy, cx - sx * cx, cy - sy * cy];
  const ap = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
  const inv = m => { const d = m[0] * m[3] - m[1] * m[2]; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; };
  const rotP = (p, c, a) => { const s = Math.sin(a * D2R), co = Math.cos(a * D2R), x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + x * co - y * s, c[1] + x * s + y * co]; };
  const ss = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });

  function grid(x0, y0, w, h, chain, radii, nx, ny) {
    const segs = []; let S = 0; const Sk = [0];
    for (let k = 0; k < chain.length - 1; k++) { const a = chain[k], b = chain[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); segs.push([a, b, L, S]); S += L; Sk.push(S); }
    const V = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const p = [x0 + w * i / nx, y0 + h * j / ny];
      let best = 1e9, sv = 0;
      segs.forEach((sg, k) => {
        const [a, b, L, s0] = sg; let t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L);
        if (k > 0) t = Math.max(t, 0); if (k < segs.length - 1) t = Math.min(t, 1);
        const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (d < best) { best = d; sv = s0 + t * L; }
      });
      const wts = chain.map((_, k) => k === 0 ? 1 : (radii[k] <= 1 ? (sv >= Sk[k] ? 1 : 0) : ss((sv - Sk[k] + radii[k]) / (2 * radii[k]))));
      V.push({ p, uv: [i / nx, j / ny], wts, s: sv });
    }
    return { V, nx, ny, chain, segs, Sk, radii };
  }
  function chainM(chain, angles) { let m = [1, 0, 0, 1, 0, 0]; for (let k = 0; k < chain.length; k++) if (angles[k]) m = mul(m, Rot(angles[k], chain[k][0], chain[k][1])); return m; }
  // 2-bone solve; pole = preferred direction of the middle joint
  function solve2(chain, target, pole) {
    const [A, B, Cc] = chain, L1 = Math.hypot(B[0] - A[0], B[1] - A[1]), L2 = Math.hypot(Cc[0] - B[0], Cc[1] - B[1]);
    const dx = target[0] - A[0], dy = target[1] - A[1], d = Math.max(Math.abs(L1 - L2) + 1, Math.min(Math.hypot(dx, dy), L1 + L2 - .5));
    const base = Math.atan2(dy, dx), ca = Math.acos(cl((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), ck = Math.acos(cl((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
    const r1 = Math.atan2(B[1] - A[1], B[0] - A[0]), r2 = Math.atan2(Cc[1] - B[1], Cc[0] - B[0]) - r1;
    let best = null;
    for (const sg of [1, -1]) {
      const th = base - sg * ca, kn = sg * (Math.PI - ck), el = [A[0] + Math.cos(th) * L1, A[1] + Math.sin(th) * L1];
      const score = (el[0] - A[0]) * pole[0] + (el[1] - A[1]) * pole[1];
      let a1 = (kn - r2) / D2R; a1 = ((a1 + 540) % 360) - 180;
      let a0 = (th - r1) / D2R; a0 = ((a0 + 540) % 360) - 180; // wrap: the soft-shoulder split needs the short way round
      if (!best || score > best.score) best = { score, a0, a1 };
    }
    return [best.a0, best.a1];
  }

  function makeRig(S) {
    const KW = S.KW, U = S.unit || 1, hp = S.hipP, ht = S.hipT || S.hipP;
    let gl, cvs, loc = {}, RS, LEGW = S.legW || 1;
    const TEX = {}, MESH = {};
    function mkTex(source, w, h) {
      const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(w * RS * 1.25)); c.height = Math.max(2, Math.round(h * RS * 1.25));
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(source, 0, 0, c.width, c.height);
      if (S.recolor && S.recolor.length) { // brand recolour: shift matching colours, keep the illustrator's shading
        const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), lum = c => .299 * c[0] + .587 * c[1] + .114 * c[2];
        const R = S.recolor.map(r => ({ f: hx(r.from), t: hx(r.to), tol: r.tol || 40 })).map(r => Object.assign(r, { fl: lum(r.f) }));
        const id = x.getImageData(0, 0, c.width, c.height), d = id.data;
        for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; const px = [d[i], d[i + 1], d[i + 2]];
          for (const r of R) { const dist = Math.hypot(px[0] - r.f[0], px[1] - r.f[1], px[2] - r.f[2]); if (dist < r.tol) { const k = lum(px) / r.fl; d[i] = Math.min(255, r.t[0] * k); d[i + 1] = Math.min(255, r.t[1] * k); d[i + 2] = Math.min(255, r.t[2] * k); break; } } }
        x.putImageData(id, 0, 0);
      }
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    }
    function lidsCanvas(hd, b) {
      const c = document.createElement('canvas'); c.width = hd.w; c.height = hd.h; const x = c.getContext('2d');
      for (const e of b.eyes) {
        const ex = e[0] - hd.x, ey = e[1] - hd.y; x.fillStyle = b.skin; x.beginPath(); x.ellipse(ex, ey, e[2] * .8, e[3] * .8, 0, 0, 7); x.fill();
        x.strokeStyle = b.line || '#3a2c2a'; x.lineWidth = 5 * U; x.lineCap = 'round'; x.beginPath(); x.moveTo(ex - e[2] * .55, ey + 2 * U); x.quadraticCurveTo(ex, ey + 9 * U, ex + e[2] * .55, ey + 2 * U); x.stroke();
      }
      return c;
    }
    async function init(rs = .42) {
      RS = rs; cvs = document.createElement('canvas'); cvs.width = Math.round(KW.w * RS); cvs.height = Math.round(KW.h * RS);
      gl = cvs.getContext('webgl', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: true, alpha: true });
      const vs = `attribute vec2 p;attribute vec2 u;attribute float l;uniform vec4 w;varying vec2 v;varying float m;void main(){vec2 q=(p-w.xy)/w.zw*2.-1.;gl_Position=vec4(q.x,-q.y,0,1);v=u;m=l;}`;
      const fs = `precision mediump float;varying vec2 v;varying float m;uniform sampler2D t;uniform float a;void main(){gl_FragColor=texture2D(t,v)*a*m;}`;
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog); gl.useProgram(prog);
      for (const n of ['p', 'u', 'l']) loc[n] = gl.getAttribLocation(prog, n); for (const n of ['w', 't', 'a']) loc[n] = gl.getUniformLocation(prog, n);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.enableVertexAttribArray(loc.p); gl.enableVertexAttribArray(loc.u); gl.enableVertexAttribArray(loc.l);
      gl.vertexAttribPointer(loc.p, 2, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(loc.u, 2, gl.FLOAT, false, 20, 8); gl.vertexAttribPointer(loc.l, 1, gl.FLOAT, false, 20, 16);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const names = Object.keys(S.tex), imgs = await Promise.all(names.map(n => loadImg(S.base + S.tex[n].src)));
      names.forEach((n, i) => { if (imgs[i]) TEX[n] = mkTex(imgs[i], S.tex[n].w, S.tex[n].h); else console.error('missing tex ' + n); });
      for (const s of 'LR') for (const [hn, h] of Object.entries(S.arms[s].hands || {})) { const im = await loadImg(S.base + h.src); if (im) TEX['hand_' + s + hn] = mkTex(im, h.w * (h.scale || 1), h.h * (h.scale || 1)); }
      if (S.crotch) { const c = document.createElement('canvas'); c.width = c.height = 4; const x = c.getContext('2d'); x.fillStyle = S.crotch.col; x.fillRect(0, 0, 4, 4); TEX._crotch = mkTex(c, 4 / RS / 1.25, 4 / RS / 1.25); }
      const hd = S.head; if (hd.blink && hd.blink.type === 'lids') TEX._lids = mkTex(lidsCanvas(hd, hd.blink), hd.w, hd.h);
      const to = S.torso; MESH.torso = grid(to.x, to.y, to.w, to.h, to.chain, [0, 75 * U, 130 * U, 1], 10, 48);
      for (const s of 'LR') {
        const a = S.arms[s], c = a.chain, d = [c[1][0] - c[0][0], c[1][1] - c[0][1]], dl = Math.hypot(d[0], d[1]);
        if (a.cutout) { const l = S.legs[s]; MESH['leg' + s] = grid(l.x, l.y, l.w, l.h, l.chain, [0, 90 * U, 64 * U, 28 * U, 1], 10, 96); continue; }
        // soft shoulder: duplicate pivot so the sleeve cap follows only 80% of the shoulder rotation
        MESH['arm' + s] = grid(0, 0, a.w, a.h, [c[0], [c[0][0] + d[0] / dl * 2, c[0][1] + d[1] / dl * 2], c[1], c[2]], [0, 80 * U, 72 * U, 40 * U], 10, 80);
        const l = S.legs[s]; MESH['leg' + s] = grid(l.x, l.y, l.w, l.h, l.chain, [0, 90 * U, 64 * U, 28 * U, 1], 10, 96);
      }
    }
    function deform(mesh, angles, M, mask) {
      const { V, nx, ny, chain } = mesh, out = new Array(V.length);
      for (let v = 0; v < V.length; v++) {
        let p = V[v].p;
        for (let k = chain.length - 1; k >= 1; k--) if (angles[k]) p = rotP(p, chain[k], angles[k] * V[v].wts[k]);
        if (angles[0]) p = rotP(p, chain[0], angles[0]);
        out[v] = ap(M, p);
      }
      const data = [], push = v => { data.push(out[v][0], out[v][1], V[v].uv[0], V[v].uv[1], mask ? mask(V[v].s) : 1); };
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; push(a); push(b); push(c); push(b); push(d); push(c); }
      return new Float32Array(data);
    }
    function deformPt(mesh, angles, M, p) {
      const { segs, Sk, radii, chain } = mesh; let best = 1e9, sv = 0;
      segs.forEach((sg, k) => { const [a, b, L, s0] = sg; let t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L); if (k > 0) t = Math.max(t, 0); if (k < segs.length - 1) t = Math.min(t, 1);
        const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < best) { best = d; sv = s0 + t * L; } });
      let r = p;
      for (let k = chain.length - 1; k >= 1; k--) if (angles[k]) { const w = radii[k] <= 1 ? (sv >= Sk[k] ? 1 : 0) : ss((sv - Sk[k] + radii[k]) / (2 * radii[k])); r = rotP(r, chain[k], angles[k] * w); }
      if (angles[0]) r = rotP(r, chain[0], angles[0]);
      return ap(M, r);
    }
    // gusset: flat trouser-colour fill between the thighs with a smooth arch, rebuilt every frame from the leg pose
    function gusset(leg, Ml) {
      const C = S.crotch; if (!C) return;
      const P = s => { const a = leg[s] || [0, 0, 0], m = MESH['leg' + s], ang = [0, a[0], a[1], a[2] || 0, 0], sd = s === 'L' ? -1 : 1;
        return { top: deformPt(m, ang, Ml, [C.cx + sd * 2, C.y - C.up]), corner: deformPt(m, ang, Ml, [C.cx + sd * C.half, C.y]), low: deformPt(m, ang, Ml, [C.cx + sd * C.half, C.y + C.down]) }; };
      const l = P('L'), r = P('R'), apex = ap(Ml, [C.cx, C.y]);
      // arch: from left corner, up through the apex, down to right corner (quadratic), closed over the top
      const pts = [l.top, l.corner], n = 10, c0 = l.corner, c2 = r.corner, ctrl = [apex[0], apex[1] + 6];
      for (let i = 1; i < n; i++) { const t = i / n, u = 1 - t; pts.push([u * u * c0[0] + 2 * u * t * ctrl[0] + t * t * c2[0], u * u * c0[1] + 2 * u * t * ctrl[1] + t * t * c2[1]]); }
      pts.push(r.corner, r.top);
      const cxy = [(l.top[0] + r.top[0]) / 2, (l.top[1] + r.top[1]) / 2], data = [];
      for (let i = 0; i < pts.length - 1; i++) data.push(cxy[0], cxy[1], .5, .5, 1, pts[i][0], pts[i][1], .5, .5, 1, pts[i + 1][0], pts[i + 1][1], .5, .5, 1);
      draw(TEX._crotch, new Float32Array(data));
    }
    function quad(b, M, x = b.x, y = b.y) {
      const c = [[x, y, 0, 0], [x + b.w, y, 1, 0], [x, y + b.h, 0, 1], [x + b.w, y + b.h, 1, 1]].map(q => { const r = ap(M, q); return [r[0], r[1], q[2], q[3], 1]; });
      return new Float32Array([...c[0], ...c[1], ...c[2], ...c[1], ...c[3], ...c[2]]);
    }
    function draw(tex, data, alpha = 1) {
      if (!tex || alpha <= 0) return; gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1f(loc.a, alpha);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, data.length / 5);
    }
    const pelvisM = o => mul(T(o.x || 0, o.y || 0), Rot(o.pelvis || 0, ht[0], ht[1]));
    const legM = Mp => mul(mul(Mp, T(ht[0] - hp[0], ht[1] - hp[1])), Sc(LEGW, 1, hp[0], 0));
    function frame(o) {
      gl.viewport(0, 0, cvs.width, cvs.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(loc.w, KW.x, KW.y, KW.w, KW.h);
      const Mp = pelvisM(o), lean = o.lean || 0, spine = [0, lean * .4 + (o.spineLow || 0), lean * .6 + (o.chest || 0), 0];
      const Mt = mul(Mp, chainM(S.torso.chain, spine)), Ml = legM(Mp);
      const nT = S.neckT, nH = S.neckH || S.neckT, sy = o.headSY || 1;
      const Mh = mul(mul(mul(Mt, T(nT[0], nT[1])), Rot(o.headA || 0)), mul(Sc(2 - sy, sy), T(-nH[0], -nH[1])));
      const leg = o.leg || {}, arm = o.arm || {};
      for (const s of 'LR') { const a = leg[s] || [0, 0, 0]; draw(TEX[S.legs[s].tex], deform(MESH['leg' + s], [0, a[0], a[1], a[2] || 0, 0], Ml)); }
      gusset(leg, Ml);
      if (S.waist) draw(TEX[S.waist.tex], quad(S.waist, Ml));
      // cut-out limb (agency/After-Effects style): rigid pieces rotating at their round joints
      const cutArm = (s, pass) => {
        const A = S.arms[s]; if ((A.layer || 'front') !== pass) return;
        const a0 = arm[s] || [0, 0, 0], r = A.rest || [0, 0, 0], a = [a0[0] + r[0], (a0[1] || 0) + r[1], (a0[2] || 0) + r[2]], c = A.chain;
        const lift = ss((Math.abs(a[0]) - 75) / 85), inw = s === 'L' ? 1 : -1;
        const Ma = mul(Mt, T(inw * 10 * U * lift, -22 * U * lift));
        const M0 = mul(Ma, Rot(a[0], c[0][0], c[0][1])), M1 = mul(M0, Rot(a[1], c[1][0], c[1][1])), M2 = mul(M1, Rot(a[2], c[2][0], c[2][1])), Ms = [M0, M1, M2];
        const hs = o.hand && o.hand[s] && A.hands && A.hands[o.hand[s]] && A.pieces.length && !A.holds ? A.hands[o.hand[s]] : null; // never swap a hand that holds a prop
        for (const p of A.pieces) if (!(hs && p.bone === 2)) draw(TEX[p.tex], quad(p, Ms[p.bone]));
        if (hs) { // swapped hand pinned at the wrist, rotated with the hand bone
          const dl = Math.hypot(c[2][0] - c[1][0], c[2][1] - c[1][1]), fwd = [c[2][0] + (c[2][0] - c[1][0]) / dl * 100, c[2][1] + (c[2][1] - c[1][1]) / dl * 100];
          const W0 = ap(M2, c[2]), W1 = ap(M2, fwd), wa = Math.atan2(W1[1] - W0[1], W1[0] - W0[0]) / D2R, sc = hs.scale || 1, mir = s === 'L' ? -1 : 1, dir = mir < 0 ? 180 - hs.dir : hs.dir;
          const sink = 14 * U, Wp = [W0[0] - Math.cos(wa * D2R) * sink, W0[1] - Math.sin(wa * D2R) * sink];
          draw(TEX['hand_' + s + o.hand[s]], quad({ x: 0, y: 0, w: hs.w, h: hs.h }, mul(mul(mul(T(Wp[0], Wp[1]), Rot(wa - dir)), Sc(sc * mir, sc)), T(-hs.wrist[0], -hs.wrist[1]))));
        }
      };
      const armDraw = (s, pass) => {
        if (S.arms[s].cutout) return cutArm(s, pass);
        const A = S.arms[s], a0 = arm[s] || [0, 0, 0], r = A.rest || [0, 0, 0], a = [a0[0] + r[0], (a0[1] || 0) + r[1], (a0[2] || 0) + r[2]], st = A.socket || A.chain[0];
        const lift = ss((Math.abs(a[0]) - 75) / 85), inw = s === 'L' ? 1 : -1;
        const Ma = mul(Mt, T(st[0] - A.chain[0][0] + inw * 14 * U * lift, st[1] - A.chain[0][1] - 30 * U * lift));
        const ang = [a[0] * .8, a[0] * .2, a[1], a[2]];
        const hs = o.hand && o.hand[s] && A.hands && A.hands[o.hand[s]] ? A.hands[o.hand[s]] : null;
        const c = A.chain, wS = Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]) + Math.hypot(c[2][0] - c[1][0], c[2][1] - c[1][1]);
        const hideHand = hs ? (sv => 1 - ss((sv - wS - 6 * U) / (4 * U))) : (() => 1); // keep the forearm right up to the wrist
        if (pass === 'back') draw(TEX[A.tex], deform(MESH['arm' + s], ang, Ma, hideHand));
        else {
          draw(TEX[A.tex], deform(MESH["arm" + s], ang, Ma, sv => ss((sv - A.hem + 4 * U) / (7 * U)) * hideHand(sv))); // sleeve tucked under torso, forearm on top
          if (hs) { // swapped hand: wrist pinned to the arm's wrist, rotated with the hand bone
            const dl = Math.hypot(c[2][0] - c[1][0], c[2][1] - c[1][1]), fwd = [c[2][0] + (c[2][0] - c[1][0]) / dl * 100, c[2][1] + (c[2][1] - c[1][1]) / dl * 100];
            const W0 = deformPt(MESH['arm' + s], ang, Ma, c[2]), W1 = deformPt(MESH['arm' + s], ang, Ma, fwd), wa = Math.atan2(W1[1] - W0[1], W1[0] - W0[0]) / D2R;
            const sc = hs.scale || 1, mir = s === 'L' ? -1 : 1, dir = mir < 0 ? 180 - hs.dir : hs.dir;
            const sink = 14 * U, Wp = [W0[0] - Math.cos(wa * D2R) * sink, W0[1] - Math.sin(wa * D2R) * sink]; // hand overlaps the forearm slightly
            const M = mul(mul(mul(T(Wp[0], Wp[1]), Rot(wa - dir)), Sc(sc * mir, sc)), T(-hs.wrist[0], -hs.wrist[1]));
            draw(TEX['hand_' + s + o.hand[s]], quad({ x: 0, y: 0, w: hs.w, h: hs.h }, M));
          }
        }
      };
      for (const s of 'LR') armDraw(s, 'back');
      draw(TEX[S.torso.tex], deform(MESH.torso, spine, Mp));
      // head: base + expression swaps or layered eyes/lips
      const H = S.head; draw(TEX[H.tex], quad(H, Mh));
      const e = o.face && H.faces && H.faces[o.face] ? H.faces[o.face] : null;
      if (e) draw(TEX[e.tex], quad(e, Mh));
      if (H.lip) { const L = H.lip, k = o.mouth != null ? o.mouth : (o.face === 'h_laugh' ? 1.5 : o.face === 'h_happy' || o.face === 'talkOpen' ? 1.25 : 1); draw(TEX[L.tex], quad(L, mul(Mh, Sc(1 + (k - 1) * .35, k, L.pivot[0], L.pivot[1])))); }
      if (H.eye) { const E = H.eye, b = o.blink ? Math.max(.08, 1 - o.blink) : 1; draw(TEX[E.tex], quad(E, mul(Mh, Sc(1, b, E.pivot[0], E.pivot[1])))); }
      if (!e && o.blink && TEX._lids) draw(TEX._lids, quad(H, Mh), o.blink);
      const front = o.armFront || { L: true, R: true };
      for (const p of S.props || []) if ((p.layer || 'front') === 'front') draw(TEX[p.tex], quad(p, p.attach === 'head' ? Mh : p.attach === 'pelvis' ? Mp : Mt)); // props ride on chest/head/pelvis
      for (const s of 'LR') if (front[s]) armDraw(s, 'front');
      return { href: cvs.toDataURL('image/png'), x: KW.x, y: KW.y, w: KW.w, h: KW.h };
    }
    function armIK(s, rel, pole) {
      const A = S.arms[s], ch = A.chain, tgt = [ch[0][0] + rel[0], ch[0][1] + rel[1]], r0 = A.rest || [0, 0, 0];
      if (!pole) { // no explicit pole: keep the elbow on the side the illustrator drew it (prevents IK flips)
        const ax = ch[2][0] - ch[0][0], ay = ch[2][1] - ch[0][1], ex = ch[1][0] - ch[0][0], ey = ch[1][1] - ch[0][1];
        const L = Math.hypot(ax, ay) || 1, off = (ax * ey - ay * ex) / L; // signed elbow offset from the shoulder-wrist line
        if (Math.abs(off) > 40 * U) pole = [-ay / L * Math.sign(off) * -1, ax / L * Math.sign(off)];
        else pole = [(s === 'L' ? -1 : 1) * .8, .6];
      }
      const r = solve2(ch, tgt, pole);
      return [r[0] - r0[0], r[1] - r0[1]];
    }
    function legLock(s, foot, o, pole) {
      const d = [ht[0] - hp[0], ht[1] - hp[1]], q = ap(inv(pelvisM(o)), foot), loc2 = [hp[0] + (q[0] - d[0] - hp[0]) / LEGW, q[1] - d[1]];
      const ch = S.legs[s].chain, r = solve2([ch[1], ch[2], ch[3]], loc2, pole || [s === 'L' ? -.35 : .35, 1]);
      return [r[0], r[1], -(r[0] + r[1]) - (o.pelvis || 0)];
    }
    const restFoot = s => { const a = S.legs[s].chain[3]; return [hp[0] + (a[0] - hp[0]) * LEGW + ht[0] - hp[0], a[1] + ht[1] - hp[1]]; };
    const armLen = s => { const c = S.arms[s].chain; return Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]) + Math.hypot(c[2][0] - c[1][0], c[2][1] - c[1][1]); };
    // natural hang: wrist position of the arm at rest (incl. rest angles), in socket space
    const hang = s => { const A = S.arms[s], c = A.chain, r = A.rest || [0, 0, 0], st = A.socket || c[0];
      let w = rotP(c[2], c[1], r[1]); w = rotP(w, c[0], r[0]); return [st[0] + w[0] - c[0][0], st[1] + w[1] - c[0][1]]; };
    const waveLM = s => { const A = S.arms[s], c = A.chain, st = A.socket || c[0], L1 = Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]), L2 = Math.hypot(c[2][0] - c[1][0], c[2][1] - c[1][1]), sd = s === 'L' ? -1 : 1;
      return [st[0] + sd * L1 * .9, st[1] + L1 * .12 - L2 * .97]; };
    const landmark = (n, s) => n === 'wave' ? waveLM(s) : n === 'hang' ? hang(s) : n === 'chin' ? (S.chin || S.neckH || S.neckT) : n === 'hip' ? hp : n === 'chest' ? S.torso.chain[2] : S.neckT;
    // hand aim: wrist angle so the hand points along world angle `deg` (screen degrees, -90 = up), given arm angles + chest tilt
    const handAim = (s, a0, a1, chest, deg) => { const A = S.arms[s], c = A.chain, r = A.rest || [0, 0, 0];
      const restDir = Math.atan2(c[2][1] - c[1][1], c[2][0] - c[1][0]) / D2R, cur = restDir + chest + (a0 + r[0]) + (a1 + r[1]);
      let d = deg - cur - r[2]; return ((d + 540) % 360) - 180; };
    return { landmark, handAim, init, frame, armIK, legLock, restFoot, armLen, setLegW: v => { LEGW = v; }, GROUND: S.ground, CX: S.centerX || hp[0], spec: S, KW };
  }
  window.makeRig = makeRig;
})();
