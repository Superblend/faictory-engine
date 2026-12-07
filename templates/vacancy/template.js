// FAiCTORY template: VACANCY → VIDEO (30–50 s, 16:9 / 9:16 / 1:1)
// Story (director's beat sheet, fixed for this product):
//   1 HOOK     talk to the candidate, not about the company ("Love keeping things moving?") → the role appears
//   2 COMPANY  who they'd work for: logo + one line + 3 facts
//   3 YOUR DAY what the job actually is: tasks tick off one by one
//   4 YOU      what they bring: requirements fly into "your profile" → it's a match
//   5 YOU GET  benefits, one tile each
//   6 APPLY    the button gets clicked, url + logo
// Motion graphics only: a vacancy has no story person, so no characters (director rule).
TEMPLATES.vacancy = {
  defaults: { wps: 2.6, minBeat: 3.6 },
  // default VO lines when the job spec doesn't provide a script (production: Claude writes these per vacancy)
  script(d) {
    return [
      d.hook || `Looking for your next step as ${d.role}?`,
      d.about || `${d.company} is hiring.`,
      `As ${d.role}, you'll ${d.tasks.map(x => x.charAt(0).toLowerCase() + x.slice(1)).join(', ')}.`,
      `You bring ${d.requirements.map(x => x.charAt(0).toLowerCase() + x.slice(1)).join(', ')}.`,
      `In return: ${d.benefits.map(b => (b.value ? b.value + ' ' : '') + b.label.toLowerCase()).join(', ')}.`,
      (d.cta && d.cta.vo) || `Sound like you? Apply today at ${d.cta.url}.`,
    ];
  },
  build(spec, T) {
    const d = spec.data, { W, H } = STAGE;
    const land = W > H * 1.2, port = H > W * 1.2, S = Math.min(W, H) / 1080, M = W * (port ? .08 : .07);
    const capH = spec.captions === false ? 0 : (land ? 170 : port ? 420 : 190);
    const safeB = H - capH;                       // content stays above the caption zone
    const raw = spec.script || this.script(d), lines = raw.map(x => typeof x === 'string' ? x : x.vo), capText = raw.map(x => typeof x === 'string' ? x : (x.caption || x.vo));
    // ---- timing: from the VO timings if we have them, otherwise from word count ----
    let starts;
    if (spec.vo && spec.vo.beats) starts = spec.vo.beats.slice(0, 6);
    else { starts = []; let acc = 0; lines.forEach(l => { starts.push(acc); acc += Math.max(this.defaults.minBeat, l.split(/\s+/).length / this.defaults.wps + 1.0); }); starts.push(acc); }
    const dur = spec.vo && spec.vo.duration ? spec.vo.duration : starts[6] + .8;
    const B = lines.map((l, i) => ({ vo: l, cap: capText[i], t0: starts[i], t1: i < 5 ? starts[i + 1] : dur }));

    // ---------- shared bits ----------
    const bgFlat = col => rect(-400, -400, W + 800, H + 800, 0, col);
    const pill = (x, y, label, size, fill, col, ic, icFill, icCol) => {
      const h = size * 2.0, w = tw(label, size, 600) + (ic ? h + 30 : size * 1.8);
      return { w, h, svg: rect(x, y - h / 2, w, h, h / 2, fill) + (ic ? circ(x + h / 2, y, h / 2 - 7, icFill) + g(tr(x + h / 2, y, size / 30), icon(ic, 1, icCol, 4)) : '') + txt(x + (ic ? h + 8 : size * .9), y + size * .36, label, size, col, 600) };
    };
    const bug = (u, op = 1) => g(tr(M * .6, H * .06), rect(-18, -38 * S, T.logoAspect * 60 * S + 36, 76 * S, 38 * S, '#fff', 'opacity=".95"') + logo(T, 0, 0, 60 * S), op);
    const sceneCam = (fn, keys, b) => { const c = cam(fn, keys); return t => c(t - b.t0); };

    // ---------- 1 HOOK ----------
    const hookHL = d.hookHighlight ? d.hookHighlight.split(' ') : [];
    function S1(u) {
      let s = bgFlat(T.bg) + dotGrid(W, H, T.primary, .07);
      s += g(tr(W / 2, H * (port ? .2 : .16)), logo(T, 0, 0, (port ? 110 : 96) * S, 'middle'), P(u, .1, .5));
      const k = kinetic(W / 2, H * (port ? .36 : .37), d.hook || lines[0], (land ? 118 : port ? 104 : 96) * S, W * (port ? .84 : .8), T.ink, u, .35, { anchor: 'middle', hl: hookHL, hlCol: T.primary, maxLines: port ? 4 : 3 });
      s += k.svg;
      const ly = H * (port ? .36 : .37) + k.h - k.size * .55, lw = Math.min(W * .5, tw(k.lines[k.lines.length - 1], k.size, 700));
      s += underline(W / 2 - lw / 2, ly, lw, P(u, 1.3, .6, 'io'), T.accent, 12 * S);
      const rp = pop(u, 2.0, .5);
      if (rp > 0) { const p1 = pill(0, 0, d.role, 44 * S, T.primary, T.onPrimary, 'brief', 'rgba(255,255,255,.2)', T.onPrimary); s += g(tr(W / 2, ly + 120 * S, rp), g(tr(-p1.w / 2, 0), p1.svg)); }
      if (d.location || d.hours) s += g(tr(W / 2, ly + 210 * S), txt(0, 0, [d.location, d.hours].filter(Boolean).join('  ·  '), 34 * S, T.muted, 600, 'middle'), P(u, 2.5, .5));
      for (let i = 0; i < 5; i++) s += g('', sparkle(W / 2 + Math.cos(i * 1.3 + 1) * W * (port ? .4 : .42), H * .42 + Math.sin(i * 1.3 + 1) * H * .3, (14 + 8 * (i % 2)) * S, i % 2 ? T.accent : T.primary, u, i), P(u, 1.6 + i * .08, .4));
      return s;
    }

    // ---------- 2 COMPANY ----------
    function S2(u) {
      let s = bgFlat(T.bg2) + dotGrid(W, H, T.primary, .05);
      const cardBox = land ? [W * .08, H * .2, W * .36, H * .56] : [M, H * (port ? .14 : .09), W - 2 * M, H * (port ? .2 : .22)];
      const cp = pop(u, .3, .55), [cx, cy, cw, ch] = cardBox;
      s += g(tr(cx + cw / 2, cy + ch / 2, cp), card(-cw / 2, -ch / 2, cw, ch, T.radius * 1.4, '#fff', 3) + logo(T, 0, land ? -ch * .08 : 0, Math.min(ch * (land ? .3 : .42), cw / T.logoAspect * .7), 'middle') +
        (land && d.city ? g(tr(0, ch * .26), circ(-tw(d.city, 30 * S) / 2 - 26 * S, -10 * S, 0, 'none') + g(tr(-tw(d.city, 30 * S) / 2 - 22 * S, -10 * S, S * .9), icon('pin', 1, T.primary, 4)) + txt(10 * S, 0, d.city, 30 * S, T.muted, 600, 'middle')) : ''));
      const col = land ? { x: W * .5, w: W * .42, y: H * .28 } : { x: M, w: W - 2 * M, y: cy + ch + 90 * S };
      const k = kinetic(col.x, col.y, d.about || lines[1], (land ? 62 : port ? 72 : 50) * S, col.w, T.ink, u, .7, { maxLines: 3, stagger: .05 });
      s += k.svg;
      (d.facts || []).slice(0, 3).forEach((f, i) => {
        const fp = pop(u, 1.6 + i * .35, .5); if (fp <= 0) return;
        const y = col.y + k.h + (land ? 40 : 30) * S + i * (port ? 130 : land ? 96 : 84) * S, sz = (port ? 44 : land ? 34 : 30) * S;
        const p1 = pill(0, 0, f, sz, '#fff', T.ink, guessIcon(f, 'star'), T.tint, T.primary);
        s += g(tr(col.x + (1 - fp) * -40, y + sz, fp), p1.svg, cl(fp * 1.5));
      });
      return s;
    }

    // ---------- 3 YOUR DAY ----------
    function S3(u, b) {
      let s = bgFlat(T.bg) + circ(W * .92, H * .1, H * .35, T.tint) + circ(W * .04, H * .95, H * .22, T.tintAccent);
      const tasks = d.tasks.slice(0, 4), n = tasks.length;
      const title = (d.tasksTitle || `As ${d.role}, you'll:`);
      const k = kinetic(W / 2, H * (port ? .14 : .15), title, (land ? 64 : 58) * S, W - 2 * M, T.ink, u, .3, { anchor: 'middle', hl: d.role.split(' '), hlCol: T.primary, maxLines: 2 });
      s += k.svg;
      const cw = Math.min(W - 2 * M, 1150 * S), x0 = W / 2 - cw / 2, tsz = (land ? 38 : port ? 46 : 34) * S;
      const fits = tasks.map(tk => fitText(tk, tsz, cw - 230 * S, port ? 3 : 2, 600));
      const hs = fits.map(f => Math.max(104 * S, f.lines.length * f.size * 1.25 + 52 * S)), gap = (port ? 30 : 22) * S;
      const total = hs.reduce((a, h) => a + h, 0) + gap * (n - 1);
      let y = Math.max(H * (port ? .14 : .15) + k.h + 30 * S, (H * (port ? .14 : .15) + k.h + safeB) / 2 - total / 2);
      const span = (b.t1 - b.t0) - 1.6;
      tasks.forEach((tk, i) => {
        const ti = .8 + i * span / n, p = pop(u, ti, .5), h = hs[i], f = fits[i];
        if (p > 0) {
          let c = card(0, 0, cw, h, T.radius, '#fff', 10 + i) + circ(62 * S, h / 2, 34 * S, T.tint) + g(tr(62 * S, h / 2, S * 1.15), icon(d.taskIcons ? d.taskIcons[i] : guessIcon(tk, 'check'), 1, T.primary, 4));
          f.lines.forEach((ln, j) => c += txt(120 * S, h / 2 + (j - (f.lines.length - 1) / 2) * f.size * 1.25 + f.size * .36, ln, f.size, T.ink, 600));
          const ck = P(u, ti + .55, .4);
          c += rect(cw - 92 * S, h / 2 - 28 * S, 56 * S, 56 * S, 16 * S, ck > 0 ? T.primary : '#fff', `stroke="${ck > 0 ? T.primary : T.line}" stroke-width="${f1(4 * S)}"`) + drawCheck(cw - 64 * S, h / 2, 1.05 * S, ck, '#fff');
          s += g(tr(x0 + cw / 2, y + h / 2 + (1 - cl(p)) * 40, .9 + .1 * p), g(tr(-cw / 2, -h / 2), c), cl(p * 1.6));
        }
        y += h + gap;
      });
      return s + bug(u);
    }

    // ---------- 4 YOU BRING ----------
    function S4(u, b) {
      let s = bgFlat(T.bg2) + dotGrid(W, H, T.primary, .05);
      const cw = Math.min(W - 2 * M, 1320 * S), cx = W / 2 - cw / 2;
      const req = d.requirements.slice(0, 6), sz = (land ? 40 : port ? 44 : 32) * S, hh = sz * 2.1, gap = 20 * S;
      const maxW = cw - 80 * S; let x = 0, y = 0; const slots = [];
      req.forEach(r => { let label = r; let w = tw(label, sz, 600) + hh + 40 * S; if (w > maxW) { label = fitText(r, sz, maxW - hh - 40 * S, 1, 600).lines[0]; w = maxW; } if (x + w > maxW && x > 0) { x = 0; y += hh + gap; } slots.push({ x, y, w, label }); x += w + gap; });
      const rows = y + hh, ch = Math.min(safeB - H * .1, Math.max(176 * S + rows + 160 * S, land ? H * .62 : H * .3)), cy = Math.max(H * .1, (H * .08 + safeB) / 2 - ch / 2);
      const cp = pop(u, .2, .55);
      let c = card(0, 0, cw, ch, T.radius * 1.3, '#fff', 21);
      c += circ(90 * S, 92 * S, 52 * S, T.primary) + circ(90 * S, 80 * S, 17 * S, 'none', `stroke="${T.onPrimary}" stroke-width="${f1(5 * S)}"`) + `<path d="M${f1(62 * S)},${f1(124 * S)} C${f1(66 * S)},${f1(100 * S)} ${f1(114 * S)},${f1(100 * S)} ${f1(118 * S)},${f1(124 * S)}" fill="none" stroke="${T.onPrimary}" stroke-width="${f1(5 * S)}" stroke-linecap="round"/>`;
      c += txt(166 * S, 84 * S, d.youTitle || 'Your profile', 46 * S, T.ink, 700) + txt(166 * S, 128 * S, d.role, 30 * S, T.muted, 600);
      c += rect(40 * S, 176 * S, cw - 80 * S, 3 * S, 2, T.line);
      s += g(tr(W / 2, cy + ch / 2, .92 + .08 * cp), g(tr(-cw / 2, -ch / 2), c), cl(cp * 1.4));
      // requirement chips: flow layout inside the card
      const bx = cx + 40 * S, by = cy + 176 * S + Math.max(36 * S, (ch - 176 * S - rows) / 2 - 20 * S);
      const span = (b.t1 - b.t0) - 2.0;
      slots.forEach((sl, i) => {
        const ti = .9 + i * span / req.length, q = P(u, ti, .6, 'out5'); if (u < ti) return;
        const lineW = slots.filter(o => o.y === sl.y), rowW = lineW[lineW.length - 1].x + lineW[lineW.length - 1].w, off = (maxW - rowW) / 2;
        const tx = bx + off + sl.x, ty = by + sl.y, fx = i % 2 ? W + 200 : -400, fy = H + 100;
        const X = lerp(fx, tx, q), Y = lerp(fy, ty, q), ck = P(u, ti + .5, .35);
        const on = ck > 0;
        let chip = rect(0, 0, sl.w, hh, hh / 2, on ? T.tint : '#fff', `stroke="${on ? T.primary : T.line}" stroke-width="${f1(3 * S)}"`) + circ(hh / 2, hh / 2, hh / 2 - 8 * S, on ? T.primary : T.line) + drawCheck(hh / 2 - 1 * S, hh / 2, .72 * S, ck, '#fff', 6) + txt(hh + 6 * S, hh / 2 + sz * .36, sl.label, sz, T.ink, 600);
        s += g(tr(X, Y, 1, (1 - q) * (i % 2 ? 14 : -14)), chip);
      });
      // it's a match
      const mt = (b.t1 - b.t0) - 1.15, mp = pop(u, mt, .45);
      if (mp > 0) s += g(tr(cx + cw - 150 * S, cy + 88 * S, mp * 1, -8), rect(-120 * S, -42 * S, 240 * S, 84 * S, 42 * S, T.accent) + txt(0, 14 * S, d.matchLabel || "It's a match", 32 * S, T.onAccent, 700, 'middle')) + sparkle(cx + cw - 30 * S, cy + 40 * S, 20 * S * mp, T.accent, u, 3) + sparkle(cx + cw - 280 * S, cy + 30 * S, 14 * S * mp, T.primary, u, 5);
      return s + bug(u);
    }

    // ---------- 5 YOU GET ----------
    function S5(u, b) {
      let s = bgFlat(T.deep) + dotGrid(W, H, '#ffffff', .07);
      const k = kinetic(W / 2, H * (port ? .14 : .17), d.benefitsTitle || 'What you get', (land ? 70 : 64) * S, W - 2 * M, '#fff', u, .3, { anchor: 'middle', maxLines: 2 });
      s += k.svg;
      const bs = d.benefits.slice(0, port ? 6 : 4), n = bs.length, cols = land ? n : 2, rows = Math.ceil(n / cols);
      const gap = 30 * S, aw = Math.min(W - 2 * M, land ? 1600 * S : 1000 * S), tw0 = (aw - gap * (cols - 1)) / cols;
      const top = H * (port ? .14 : .17) + k.h + 30 * S, th = Math.min(land ? 340 * S : port ? 440 * S : 320 * S, (safeB - top - gap * (rows - 1) - 20 * S) / rows);
      const span = (b.t1 - b.t0) - 1.6, gy = top + Math.max(0, (safeB - top - rows * th - (rows - 1) * gap) / 2 - 20 * S);
      bs.forEach((bn, i) => {
        const r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, n - r * cols);
        const x = W / 2 - (inRow * tw0 + (inRow - 1) * gap) / 2 + c * (tw0 + gap), y = gy + r * (th + gap);
        const ti = .8 + i * span / n, p = pop(u, ti, .5); if (p <= 0) return;
        const ic = bn.icon || guessIcon(bn.label + ' ' + (bn.value || ''), 'heart');
        const icR = Math.min(46 * S, th * .17);
        let tile = card(0, 0, tw0, th, T.radius, '#fff', 30 + i) + circ(tw0 / 2, th * .27, icR, T.tintAccent) + g(tr(tw0 / 2, th * .27, icR / 30), icon(ic, 1, T.accent, 4));
        if (bn.value) { const fv = fitText(bn.value, 50 * S, tw0 - 40 * S, 1, 700); tile += txt(tw0 / 2, th * .6, fv.lines[0], fv.size, T.primary, 700, 'middle'); const fl = fitText(bn.label, 28 * S, tw0 - 40 * S, 2, 600); fl.lines.forEach((ln, j) => tile += txt(tw0 / 2, th * .6 + 46 * S + j * fl.size * 1.2, ln, fl.size, T.muted, 600, 'middle')); }
        else { const fl = fitText(bn.label, 36 * S, tw0 - 40 * S, 3, 700); fl.lines.forEach((ln, j) => tile += txt(tw0 / 2, th * .62 + (j - (fl.lines.length - 1) / 2) * fl.size * 1.2, ln, fl.size, T.ink, 700, 'middle')); }
        s += g(tr(x + tw0 / 2, y + th / 2 + (1 - cl(p)) * 60, .85 + .15 * p), g(tr(-tw0 / 2, -th / 2), tile), cl(p * 1.6));
        const sp = cl((u - ti) / .7); if (sp > 0 && sp < 1) for (let j = 0; j < 3; j++) s += sparkle(x + tw0 * (.15 + .35 * j), y - 10 * S + Math.sin(j) * 20, 14 * S * Math.sin(sp * Math.PI), j % 2 ? T.accent : '#ffffff', u, i * 3 + j);
      });
      return s + bug(u);
    }

    // ---------- 6 APPLY ----------
    const BTN = () => [W / 2, H * (port ? .44 : .5)];
    function S6(u, b) {
      let s = bgFlat(T.primary) + dotGrid(W, H, T.onPrimary, .08);
      const k = kinetic(W / 2, H * (port ? .26 : .27), d.cta.headline || 'Sound like you?', (land ? 104 : 92) * S, W - 2 * M, T.onPrimary, u, .3, { anchor: 'middle', maxLines: 2 });
      s += k.svg;
      const [bx, by] = BTN(), lab = d.cta.button || 'Apply now', bsz = 48 * S, bw = tw(lab, bsz, 700) + 160 * S, bh = 112 * S;
      const click = 1.9, press = u > click && u < click + .15 ? .92 : 1, bp = pop(u, .9, .5), done = u > click + .15;
      if (bp > 0) {
        let btn = rect(-bw / 2, -bh / 2, bw, bh, bh / 2, done ? T.accent : '#fff', 'filter="url(#sh)"');
        btn += done ? g(tr(-tw(lab, bsz, 700) / 2 - 40 * S, 0), circ(0, 0, 26 * S, 'rgba(255,255,255,.25)') + drawCheck(0, 0, .8 * S, P(u, click + .15, .35), T.onAccent)) + txt(16 * S, bsz * .36, lab, bsz, T.onAccent, 700, 'middle') : txt(0, bsz * .36, lab, bsz, T.primary, 700, 'middle') + g(tr(bw / 2 - 64 * S, 0, S), icon('arrow', 1, T.primary, 5));
        s += g(tr(bx, by, bp * press), btn);
        const rq = cl((u - click) / .6); if (rq > 0 && rq < 1) s += rect(bx - bw / 2 - 40 * rq * S, by - bh / 2 - 40 * rq * S, bw + 80 * rq * S, bh + 80 * rq * S, bh, 'none', `stroke="${T.onPrimary}" stroke-width="${f1(6 * (1 - rq) * S)}"`);
      }
      if (u > 1.1 && u < click + .6) { const q = E.io(cl((u - 1.1) / (click - 1.1))); s += cursor(lerp(W * .82, bx + bw * .2, q), lerp(H * .86, by + bh * .1, q), 1.5 * S, T.ink, u > click && u < click + .15); }
      const up = pop(u, click + .4, .5), url = d.cta.url, n = Math.floor(url.length * P(u, click + .6, .8, 'lin'));
      if (up > 0) { const uw = Math.max(tw(url, 38 * S, 600) + 120 * S, 460 * S); s += g(tr(W / 2, by + (port ? 190 : 160) * S, up), rect(-uw / 2, -38 * S, uw, 76 * S, 38 * S, 'rgba(255,255,255,.18)') + g(tr(-uw / 2 + 44 * S, 0, S * .85), icon('link', 1, T.onPrimary, 4)) + txt(-uw / 2 + 84 * S, 13 * S, url.slice(0, n), 38 * S, T.onPrimary, 600)); }
      const lp = pop(u, click + 1.2, .5);
      if (lp > 0) { const lh = 84 * S, lw = lh * T.logoAspect + 60 * S; s += g(tr(W / 2, by + (port ? 360 : 300) * S, lp), rect(-lw / 2, -lh / 2 - 22 * S, lw, lh + 44 * S, (lh + 44 * S) / 2, '#fff') + logo(T, 0, 0, lh, 'middle')); }
      return s;
    }

    // ---------- cameras (local time) ----------
    const scenes = [S1, S2, S3, S4, S5, S6].map((fn, i) => {
      const b = B[i], L = b.t1 - b.t0, f = u => fn(u, b);
      const keys = [
        [[0, 1.0, W / 2, H / 2], [L, 1.06, W / 2, H * .48]],
        [[0, 1.04, W * .48, H / 2], [L, 1.0, W / 2, H / 2]],
        [[0, 1.06, W / 2, H * .45], [L, 1.0, W / 2, H / 2]],
        [[0, 1.0, W / 2, H / 2], [L, 1.05, W / 2, H * .5]],
        [[0, 1.05, W / 2, H * .48], [L, 1.0, W / 2, H / 2]],
        [[0, 1.08, W / 2, H * .5], [L, 1.0, W / 2, H / 2]],
      ][i];
      return sceneCam(f, keys, b);
    });
    // transitions between beats (0.7 s, centred on the cut)
    const TR = [
      (t, t0, A, Bf) => TRANS.sweep(t, t0, .7, A, Bf, T.primary),
      (t, t0, A, Bf) => TRANS.whip(t, t0, .7, A, Bf, 1),
      (t, t0, A, Bf) => TRANS.sweep(t, t0, .7, A, Bf, T.accent),
      (t, t0, A, Bf) => TRANS.whip(t, t0, .7, A, Bf, 1),
      (t, t0, A, Bf) => TRANS.zoom(t, t0, .7, A, Bf, W / 2, H / 2),
    ];

    // ---------- captions (burned in: most social video is watched muted) ----------
    const caps = [];
    B.forEach(b => {
      const words = b.cap.split(/\s+/), chunks = []; let cur = [];
      words.forEach(w => { cur.push(w); if (cur.length >= (port ? 5 : 7) || /[.,!?;:]$/.test(w) && cur.length >= 3) { chunks.push(cur.join(' ')); cur = []; } });
      if (cur.length) { if (cur.length < 3 && chunks.length) chunks[chunks.length - 1] += ' ' + cur.join(' '); else chunks.push(cur.join(' ')); }
      const total = words.length, a = b.t0 + .25, z = b.t1 - .2; let acc = 0;
      chunks.forEach(c => { const n = c.split(' ').length; caps.push([a + (z - a) * acc / total, a + (z - a) * (acc + n) / total, c]); acc += n; });
    });
    function captions(t) {
      const c = caps.find(([a, z]) => t >= a && t < z); if (!c) return '';
      const sz = (land ? 46 : port ? 56 : 44) * S, f = fitText(c[2], sz, W * .82, 2, 700), lh = f.size * 1.25;
      const w = Math.max(...f.lines.map(l => tw(l, f.size, 700))) + 60 * S, h = f.lines.length * lh + 34 * S;
      const cy = land ? H - 95 * S : port ? H * .8 : H - 100 * S, a = cl((t - c[0]) / .12) * cl((c[1] - t) / .08 + .3);
      return g(tr(W / 2, cy), rect(-w / 2, -h / 2, w, h, 20 * S, T.ink, 'opacity=".9"') + f.lines.map((l, i) => txt(0, -h / 2 + 17 * S + lh * i + f.size * .95, l, f.size, '#fff', 700, 'middle')).join(''), a);
    }

    function frame(t) {
      let i = B.findIndex(b => t >= b.t0 && t < b.t1); if (i < 0) i = t < 0 ? 0 : 5;
      let s;
      const nb = i < 5 ? B[i].t1 : 1e9, pb = i > 0 ? B[i].t0 : -1e9;
      if (i < 5 && t > nb - .35) s = TR[i](t, nb - .35, scenes[i], scenes[i + 1]);
      else if (i > 0 && t < pb + .35) s = TR[i - 1](t, pb - .35, scenes[i - 1], scenes[i]);
      else s = scenes[i](t);
      return s + (spec.captions === false ? '' : captions(t)) + grain(T);
    }
    return { duration: dur, beats: B, frame, captions: caps };
  },
};
