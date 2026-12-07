// FILM: shared camera + transition kit (one continuous world, not slides).
// camPath: monotone cubic through keys [t, scale, x, y] — smooth velocity, never overshoots a hold.
function camPath(keys, t) {
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[keys.length - 1][0]) return keys[keys.length - 1].slice(1);
  let i = 0; while (t > keys[i + 1][0]) i++;
  const h = keys[i + 1][0] - keys[i][0], u = (t - keys[i][0]) / h;
  return [1, 2, 3].map(j => {
    const sl = k => (keys[k + 1][j] - keys[k][j]) / (keys[k + 1][0] - keys[k][0]);
    const tan = k => { if (k === 0 || k === keys.length - 1) return 0; const a = sl(k - 1), b = sl(k); return a * b <= 0 ? 0 : 3 * (keys[k + 1][0] - keys[k - 1][0]) / ((2 * (keys[k + 1][0] - keys[k][0]) + (keys[k][0] - keys[k - 1][0])) / a + ((keys[k + 1][0] - keys[k][0]) + 2 * (keys[k][0] - keys[k - 1][0])) / b); };
    const m0 = tan(i) * h, m1 = tan(i + 1) * h, p0 = keys[i][j], p1 = keys[i + 1][j], u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * m1;
  });
}
const camDrift = (t, a = 1) => [(Math.sin(t * .37) * 3 + Math.sin(t * .91) * 1.2) * a, Math.cos(t * .31) * 2.4 * a];
const blurX = (svg, amt) => { if (amt < .6) return svg; const id = uid('mb'); return `<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${f1(amt)} 0"/></filter><g filter="url(#${id})">${svg}</g>`; };
const blurXY = (svg, amt) => { if (amt < .6) return svg; const id = uid('mb'); return `<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${f1(amt)}"/></filter><g filter="url(#${id})">${svg}</g>`; };
// world -> screen with camera (and drift); returns [x, y, s]
function camXY(keys, t, wx, wy, drift = 1) { const { W, H } = STAGE; const [s, x, y] = camPath(keys, t), [hx, hy] = camDrift(t, drift); return [W / 2 + hx + (wx - x) * s, H / 2 + hy + (wy - y) * s, s]; }
// film camera: transform + shutter-style motion blur from pan/zoom speed
function filmCam(keys, t, svg, o = {}) {
  const { W, H } = STAGE, dr = o.drift == null ? 1 : o.drift;
  const [s, x, y] = camPath(keys, t), [hx, hy] = camDrift(t, dr);
  const [s2, x2, y2] = camPath(keys, t + 1 / 60), [s0, x0, y0] = camPath(keys, t - 1 / 60);
  const vx = Math.abs((x2 - x0) * 30 * s), vz = Math.abs(Math.log(s2 / s0)) * 30 * 900;
  const blur = o.blur === false ? 0 : Math.min(22, Math.max(vx, vz * .5) / 150);
  const inner = `<g transform="translate(${f1(W / 2 + hx)},${f1(H / 2 + hy)}) scale(${f4(s)}) translate(${f1(-x)},${f1(-y)})">${svg}</g>`;
  return vx > vz * .5 ? blurX(inner, blur) : blurXY(inner, blur * .3);
}

// ---------- voice-over sync ----------
// spec.vo.lines[i] = {start, end, words: [[word, t0, t1], ...]} from render/vo.py (ElevenLabs timings).
// Without a VO everything falls back to even spacing inside the beat, so templates work with or without voice.
const voLine = (spec, i) => spec && spec.vo && spec.vo.lines && spec.vo.lines[i];
// time at fraction f (by characters) through line i's speech; fallback: a..z
function voAt(spec, i, f, a, z) {
  const L = voLine(spec, i); if (!L || !L.words || !L.words.length) return lerp(a, z, cl(f));
  const Wd = L.words, tot = Wd.reduce((s, w) => s + w[0].length + 1, 0), tg = cl(f) * tot; let acc = 0;
  for (const w of Wd) { const n = w[0].length + 1; if (acc + n >= tg) return lerp(w[1], w[2], cl((tg - acc) / n)); acc += n; }
  return Wd[Wd.length - 1][2];
}
const _norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
// start time of a spoken word in line i (first match at or after `from`); fallback fb. Use it to fire an animation on the word.
function voWord(spec, i, word, fb, from = 0) {
  const L = voLine(spec, i); if (!L || !L.words) return fb;
  const k = _norm(word), w = L.words.find(x => x[1] >= from && _norm(x[0]).startsWith(k));
  return w ? w[1] : fb;
}
// caption chunks per line: {a, z, text, words, wt (start time per caption word), line}
// split(words) -> array of word arrays; default: up to 7 words, break after punctuation once 3+ words.
function capChunks(spec, caps, B, o = {}) {
  const split = o.split || (words => { const out = []; let cur = [];
    words.forEach(w => { cur.push(w); if (cur.length >= (o.maxN || 7) || (/[.,!?:]$/.test(w) && cur.length >= 3)) { out.push(cur); cur = []; } });
    if (cur.length) { if (cur.length < 3 && out.length) out[out.length - 1].push(...cur); else out.push(cur); } return out; });
  const lead = o.lead == null ? .2 : o.lead, tail = o.tail == null ? .25 : o.tail, res = [];
  caps.forEach((cap, i) => {
    if (B[i + 1] == null) return;
    const a = B[i] + lead, z = B[i + 1] - tail, words = String(cap).split(/\s+/).filter(Boolean), tot = words.join(' ').length || 1, L = voLine(spec, i);
    let c0 = 0; const chunks = split(words);
    chunks.forEach((ws, k) => {
      const text = ws.join(' '), wt = []; let cc = c0;
      ws.forEach(w => { wt.push(voAt(spec, i, cc / tot, a, z)); cc += w.length + 1; });
      const t0 = wt[0], last = k === chunks.length - 1;
      let t1 = voAt(spec, i, Math.min(1, (c0 + text.length) / tot), a, z);
      if (last && L) t1 = Math.min(B[i + 1] - .1, t1 + .45);
      res.push({ a: t0, z: Math.max(t1, t0 + .5), text, words: ws, wt, line: i });
      c0 += text.length + 1;
    });
  });
  for (let k = 0; k < res.length - 1; k++) if (res[k + 1].line === res[k].line) res[k].z = res[k + 1].a; // no gaps inside a line
  return res;
}
