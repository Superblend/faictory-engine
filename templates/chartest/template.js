// Character test: illustrator kit characters, rigged (face swaps, blinks, talk, arm gestures, pose pops)
TEMPLATES.chartest = {
  build(spec, T) {
    const { W, H } = STAGE, c = flatPalette(T);
    for (const [k, v] of Object.entries(spec.kits)) registerKit(k, v.data, v.recolor || {});
    const HO = spec.kits.w1.headOffsets;
    const ev = []; const sfx = (t, k, g = 1) => ev.push({ t, k, g });
    const ARMS = { wave: [394.9, 201.0], thumb: [500.75, 212.7], peace: [400.5, 287.3] };
    // ---- the hero ("jij"): rig from the woman kit ----
    function face(t, talking) {
      const blink = [0.9, 3.9, 6.2].some(b => t > b && t < b + .13);
      if (blink) return 'head_10';
      for (const [a, z, h] of FACES) if (t >= a && t < z) return h;
      if (talking(t)) { const k = Math.floor(t * 9) % 4; return ['head_01', 'head_12', 'head_03', 'head_12'][k]; }
      return 'head_01';
    }
    const FACES = [[3.1, 4.2, 'head_08'], [6.6, 8.6, 'head_03']];
    const talking = t => (t > 1.0 && t < 3.0) || (t > 4.4 && t < 6.4);
    const ARMPLAN = [[0, 1.3, 'hang'], [1.3, 3.0, 'wave'], [3.0, 6.6, 'hang'], [6.6, 9, 'thumb']];
    function hero(x, y, s, t) {
      const FEET = [245, 430], SH = [259.1, 135.2];
      const at = (px, py) => [(px - FEET[0]), (py - FEET[1])];
      let o = '';
      const seg = ARMPLAN.find(([a, z]) => t >= a && t < z);
      const arm = seg[2], u = t - seg[0];
      if (arm === 'hang') o += part('w1', 'armR_hang', ...at(285, 197), 1, 0, [285, 197]);
      else {
        let rot = lerp(-38, 0, E.back(cl(u / .32)));
        if (arm === 'wave') rot += Math.sin(u * 15) * 9 * cl((u - .3) / .2);
        o += part('w1', 'arm_' + arm, ...at(...SH), 1, rot, ARMS[arm]);
      }
      o += part('w1', 'torso', 0, 0, 1, 0, FEET);
      const h = face(t, talking), off = HO[h], [hx, hy] = at(244.3, 101.1), id = uid('fc');
      o += `<clipPath id="${id}"><ellipse cx="${374 + off[0]}" cy="${55.5 + off[1]}" rx="18.5" ry="17"/></clipPath>` + part('w1', h, hx, hy, 1.59, 0, [373.55 + off[0], 52.7 + off[1]], `clip-path="url(#${id})"`);
      const breathe = 1 + Math.sin(t * 2.4) * .007, sway = Math.sin(t * 1.15) * .6;
      return `<ellipse cx="${f1(x)}" cy="${f1(y + 4)}" rx="${f1(150 * s / 1.9)}" ry="${f1(16 * s / 1.9)}" fill="${c.navy}" opacity=".12"/>` +
        `<g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(sway)}) scale(${f4(s)},${f4(s * breathe)})">${o}</g>`;
    }
    // ---- team: pose-to-pose with a squash pop on every pose change ----
    function poser(kit, plan, x, y, s, t, i) {
      const seg = plan.filter(([a]) => t >= a).pop(); if (!seg || seg[1] === 'out') return '';
      const [a, pose] = seg, u = t - a, P0 = KITS[kit].parts[pose].bbox;
      const feet = [P0[0] + P0[2] / 2, P0[1] + P0[3] - 2];
      const k = E.back(cl(u / .35)), sq = Math.exp(-u * 9) * Math.sin(u * 28) * .06;
      const bob = Math.sin(t * 2.2 + i) * .004;
      return `<ellipse cx="${f1(x)}" cy="${f1(y + 4)}" rx="${f1(110 * k)}" ry="12" fill="${c.navy}" opacity=".12"/>` +
        `<g transform="translate(${f1(x)},${f1(y)}) scale(${f4(s * k * (1 + sq))},${f4(s * k * (1 - sq + bob))})">${part(kit, pose, 0, 0, 1, 0, feet)}</g>`;
    }
    const M2 = [[4.6, 'pose_walk'], [5.3, 'pose_peace'], [7.0, 'pose_hip']];
    const M1 = [[5.0, 'pose_wave'], [6.9, 'pose_hips']];
    sfx(1.3, 'swoosh', .5); sfx(4.6, 'pop', .7); sfx(5.0, 'pop', .7); sfx(5.3, 'pop', .4); sfx(6.6, 'swoosh', .5); sfx(6.7, 'ding', .5);
    // ---- camera: one smooth move, no stops ----
    const camS = t => lerp(1.12, 1.0, E.io(cl(t / 9))), camX = t => lerp(820, 960, E.io(cl((t - 3.8) / 3.2)));
    function frame(t) {
      let s = `<defs>${kitDefs()}${HT_DEFS(c)}</defs>` + rect(0, 0, W, H, 0, c.sky);
      let w = rect(-800, 860, 3600, 600, 0, c.sky2);
      w += circ(760, 560, 330, c.orangeXL) + circ(1500, 600, 260, c.sky3, 'opacity=".6"');
      w += hero(760, 920, 1.9, t);
      w += poser('m2', M2, 1290, 930, 2.75, t, 1) + poser('m1', M1, 1620, 930, 2.7, t, 2);
      const sc = camS(t), fx = camX(t);
      s += `<g transform="translate(${W / 2},${H / 2}) scale(${f4(sc)}) translate(${f1(-fx)},-560)">${w}</g>`;
      return s + grain(T);
    }
    return { duration: 9, beats: [{ t0: 0, t1: 9, vo: '' }], frame, captions: [], events: ev };
  },
};
