// Spec for the Freepik constructor guy, built from the auto-rig data (rig.js + rig2.js)
window.FP_SPEC = (() => {
  const R = window.FP_RIG, P = R.parts, J = R.J, F = window.FP2, hd = P.head;
  const tex = {};
  for (const n of ['head', 'h_angry', 'h_annoyed', 'h_happy', 'h_laugh', 'h_worried', 'h_surprised', 'torso', 'a_downL', 'a_downR']) tex[n] = { src: n + '.png', w: P[n].w, h: P[n].h };
  for (const s of 'LR') tex['leg' + s] = { src: 'leg' + s + '.png', w: F['leg' + s].w, h: F['leg' + s].h };
  tex.waist = { src: 'waist.png', w: P.pants.w, h: P.pants.h };
  const faces = {};
  for (const n of ['h_angry', 'h_annoyed', 'h_happy', 'h_laugh', 'h_worried', 'h_surprised']) faces[n] = { tex: n, x: hd.x + hd.w / 2 - P[n].w / 2, y: hd.y + 6, w: P[n].w, h: P[n].h };
  const arm = s => ({ tex: 'a_down' + s, w: P['a_down' + s].w, h: P['a_down' + s].h, chain: F['arm' + s].chain, socket: J['shT_' + s], rest: s === 'L' ? [3, 13, 0] : [-3, -2, 0], hem: 150 });
  const leg = s => Object.assign({ tex: 'leg' + s }, F['leg' + s]);
  return {
    base: '../assets/rigs/fp/', KW: { x: 700, y: 300, w: 2500, h: 3250 }, ground: 3013, centerX: 1951, unit: 1, legW: .84,
    hipP: J.hipP, hipT: J.hipT, neckT: J.neckT, neckH: J.neckH, tex,
    torso: { tex: 'torso', x: P.torso.x, y: P.torso.y, w: P.torso.w, h: P.torso.h, chain: [[1951, 1910], [1951, 1790], [1951, 1530], [1951.5, 1212]] },
    crotch: { cx: 1955, y: 2128, half: 12, up: 70, down: 40, col: '#623a33' },
    waist: { tex: 'waist', x: P.pants.x, y: P.pants.y, w: P.pants.w, h: P.pants.h },
    arms: { L: arm('L'), R: arm('R') }, legs: { L: leg('L'), R: leg('R') },
    head: { tex: 'head', x: hd.x, y: hd.y, w: hd.w, h: hd.h, faces, blink: { type: 'lids', eyes: J.eyes, skin: R.skin } }
  };
})();
