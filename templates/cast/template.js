// Character acting test: illustrator kit characters on skeletal rigs (svgrig) driven by RIGCTL
// (IK hand targets, spring follow-through, weight shifts with locked feet, hand swaps, blinks, visemes, hair lag).
// Two actors in a short dialogue, camera follows whoever speaks.
TEMPLATES.cast = {
  build(spec, T) {
    const { W, H } = STAGE;
    const ev = [], sfx = (t, k, g = 1) => ev.push({ t, k, g });
    const D = 16.0, GY = 965;
    const chn = keys => t => { if (t <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) { const [t0, v0] = keys[i - 1], [t1, v1] = keys[i]; return v0 + (v1 - v0) * E.io((t - t0) / (t1 - t0)); } return keys[keys.length - 1][1]; };
    const within = (t, ws) => ws.some(([a, b]) => t > a && t < b);
    const mk = (name) => { const r = spec.rigs[name]; return makeSvgRig(r.data, { recolor: r.recolor || {} }); };
    // ---- actors ----
    const A = [
      { id: 'w1', rig: mk('w1'), x: 500, sc: 2.05, flip: false,
        tl: { poses: [[0, 'listen'], [.5, 'wave', .5, 'back'], [2.2, 'explain', .4], [3.0, 'talkB', .35], [3.7, 'talkC', .35], [4.4, 'talkA', .35],
          [5.15, 'present', .5, 'back'], [6.6, 'listen', .5], [7.4, 'nod', .4], [7.9, 'listen', .4], [8.4, 'nod', .4], [9.0, 'point', .4, 'back'], [10.5, 'listen', .5],
          [12.0, 'thumbsUp', .4, 'back'], [13.4, 'welcome', .5, 'back'], [14.6, 'waveBig', .45, 'back']],
          body: (w => t => ({ weight: w(t) }))(chn([[0, 0], [.5, 0], [.9, -.7], [2.2, -.6], [2.6, .3], [3.2, .6], [3.9, -.5], [4.6, .2], [5.2, .2], [5.7, .8], [6.6, .7], [7.0, -.2], [9.0, -.2], [9.4, .8], [10.5, .7], [10.9, 0], [12.0, 0], [12.4, .7], [13.4, .6], [13.8, -.3]])) },
        talk: [[2.25, 5.0], [5.4, 6.4], [9.1, 10.3], [13.5, 14.3]], look: t => (t > 5.2 && t < 6.5) || t > 6.6 ? 1 : 0, faceOver: t => null },
      { id: 'm2', rig: mk('m2'), x: 1380, sc: 3.0, flip: true,
        tl: { poses: [[0, 'listen'], [1.15, 'wave', .5, 'back'], [2.4, 'listen', .5], [3.2, 'nod', .4], [3.7, 'listen', .4], [4.3, 'nod', .4], [4.9, 'listen', .4],
          [6.5, 'welcome', .35, 'back'], [7.3, 'talkB', .35], [8.0, 'talkC', .35], [8.6, 'talkA', .35], [9.2, 'listen', .5], [10.4, 'think', .5],
          [12.0, 'cheer', .3, 'out'], [13.4, 'listen', .5], [14.75, 'wave', .45, 'back']],
          body: (w => t => ({ weight: w(t) }))(chn([[0, 0], [1.1, 0], [1.5, .6], [2.4, .5], [2.8, -.4], [6.4, -.4], [6.8, .5], [7.4, .6], [8.1, -.5], [8.8, .2], [9.3, .2], [10.5, -.6], [11.9, -.5], [12.1, 0], [13.4, 0], [13.8, .5]])) },
        talk: [[7.35, 9.1], [12.1, 12.9]], look: t => 1, faceOver: t => (t > 6.5 && t < 7.3) ? 'h_surprised' : null },
    ];
    // ---- camera: per-beat targets smoothed by a critically damped spring (no stop-start moves) ----
    const CK = [[0, 1.0, 960, 545], [2.1, 1.22, 720, 560], [5.0, 1.0, 960, 530], [7.2, 1.2, 1200, 560], [9.0, 1.12, 860, 530], [10.4, 1.18, 1180, 545], [11.9, 1.0, 960, 530]];
    const camT = t => { let k = CK[0]; for (const c of CK) if (t >= c[0]) k = c; return [k[1], k[2], k[3]]; };
    const camAt = t => RIGCTL.spring('cam', t, camT, .5, .95);
    // ---- set dressing ----
    const card = t => {
      const p = RIGCTL.spring('card', t, tt => [tt > 5.2 ? 1 : 0], 1.5, .6)[0];
      if (p < .003) return '';
      const w = 450, h = 270, x = 1010 - w / 2, y = 205 + (1 - p) * 60;
      let s = `<g opacity="${f1(cl(p * 1.4))}" transform="translate(1010,${f1(y + h / 2)}) scale(${f4(.85 + .15 * p)}) translate(-1010,${f1(-(y + h / 2))})">`;
      s += rect(x + 8, y + 14, w, h, 28, '#000', 'opacity=".08"') + rect(x, y, w, h, 28, '#fff');
      s += rect(x + 50, y + 32, 140, 40, 20, T.tint) + txt(x + 120, y + 59, 'Vacature', 20, T.primary, 700, 'middle');
      s += txt(x + 50, y + 120, 'Teamleider Bezorging', 32, T.ink, 700);
      s += txt(x + 50, y + 185, '€3.500 – €4.200', 46, T.primary, 700);
      s += txt(x + 50, y + 236, 'Almere · 40 uur · MBO', 24, T.muted, 600);
      const ck = RIGCTL.spring('ck', t, tt => [tt > 12.1 ? 1 : 0], 2.2, .45)[0];
      if (ck > .01) s += g(`translate(${x + w - 44},${y + 44}) scale(${f4(ck)})`, circ(0, 0, 38, T.extra.cta || '#008A00') + `<path d="M-15,2 L-4,13 L16,-10" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`);
      return s + '</g>';
    };
    const thought = t => {
      const p = RIGCTL.spring('th', t, tt => [tt > 10.6 && tt < 11.9 ? 1 : 0], 2.4, .5)[0];
      if (p < .01) return '';
      const x = 1250, y = 140;
      return g(`translate(${x},${y}) scale(${f4(p)})`, circ(60, 120, 9, '#fff') + circ(35, 82, 14, '#fff') + rect(-110, -30, 150, 86, 43, '#fff') +
        [0, 1, 2].map(i => circ(-70 + i * 35, 13 + Math.sin(t * 7 + i) * 4, 8, T.primary)).join(''));
    };
    const confetti = t => {
      if (t < 12.05) return '';
      const u = t - 12.05; let s = '';
      for (let i = 0; i < 54; i++) {
        const a = -Math.PI / 2 + (hash(i) - .5) * 2.6, v = 520 + hash(i + 50) * 560;
        const x = 1010 + Math.cos(a) * v * u, y = 300 + Math.sin(a) * v * u + 720 * u * u, rot = u * (200 + hash(i + 9) * 500);
        const col = [T.primary, T.accent, '#ffd23f', T.extra.cta || '#008A00'][i % 4];
        s += g(`translate(${f1(x)},${f1(y)}) rotate(${f1(rot)})`, rect(-7, -4, 14, 8, 2, col), cl(2.4 - u));
      }
      return s;
    };
    function actor(a, t) {
      const o = RIGCTL.pose(a.tl, t, a.id, a.rig);
      const fo = a.faceOver(t); if (fo) o.face = fo;
      if (within(t, a.talk) && (o.face === 'head' || o.face === 'h_happy' || o.face === 'h_grin')) o.mouth = RIGCTL.viseme(t, a.id);
      o.look = a.look(t);
      o.brow = within(t, a.talk) ? Math.max(0, Math.sin(t * 5.3 + a.x)) * .6 : 0;
      o.breath = 1 + Math.sin(t * 2.3 + a.x) * .006;
      const r = a.rig, fl = a.flip ? -1 : 1;
      return `<ellipse cx="${a.x}" cy="${GY + 4}" rx="${f1(110 * a.sc / 2)}" ry="${f1(12 * a.sc / 2)}" fill="${T.ink}" opacity=".08"/>` +
        g(`translate(${a.x},${GY}) scale(${f4(a.sc * fl)},${f4(a.sc)}) translate(${-r.CX},${-r.GROUND})`, r.frame(o));
    }
    function world(t) {
      let s = rect(-500, -500, W + 1000, H + 1000, 0, T.bg);
      s += circ(500, GY - 390, 400, T.tint) + circ(1380, GY - 420, 380, mix(T.tint, '#fff', .35)) + circ(1640, 160, 70, mix(T.tint, '#fff', .3));
      s += rect(-500, GY, W + 1000, 700, 0, mix(T.bg, T.primary, .06));
      s += card(t) + A.map(a => actor(a, t)).join('');  // card sits behind the actors so hands can point at it
      return s + thought(t) + confetti(t);
    }
    sfx(.5, 'swoosh', .4); sfx(1.15, 'swoosh', .35); sfx(5.15, 'whoosh', .8); sfx(6.5, 'pop', .5); sfx(10.6, 'pop', .6); sfx(12.05, 'chime', .8); sfx(12.1, 'ding', .6);
    function frame(t) {
      const [s, fx, fy] = camAt(t);
      const hx = Math.sin(t * .37) * 3, hy = Math.cos(t * .31) * 2.5;
      return A.map(a => a.rig.defs).join('') + `<g transform="translate(${f1(W / 2 + hx)},${f1(H / 2 + hy)}) scale(${f4(s)}) translate(${f1(-fx)},${f1(-fy)})">${world(t)}</g>` +
        g(`translate(${W - 70},${H - 64})`, logo(T, -44 * T.logoAspect, 0, 44), cl((t - 14.6) / .5)) + grain(T);
    }
    const beats = [[0, 2.2], [2.2, 5.15], [5.15, 7.3], [7.3, 9.0], [9.0, 12.0], [12.0, D]].map(([t0, t1]) => ({ t0, t1, vo: '' }));
    return { duration: D, beats, frame, captions: [], events: ev };
  }
};
