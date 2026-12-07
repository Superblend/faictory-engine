"""Build a skeletal rig (rig.json) for the w1 woman kit from its cut parts.
Body = pose1 (both arms rebuilt from the hanging right arm, mirrored for the left).
Hands come from the kit's gesture arms; face features from the 12 expression heads."""
import json, math, subprocess, sys, io
import xml.dom.minidom
from pathlib import Path
import numpy as np
from PIL import Image

K = Path('assets/chars/w1'); D = json.loads((K / 'parts.json').read_text()); DEFS = D['defs']
def els(name):
    dom = xml.dom.minidom.parseString(f'<root xmlns:xlink="http://www.w3.org/1999/xlink">{D["parts"][name]["svg"]}</root>')
    return [n.toxml() for n in dom.documentElement.childNodes if n.nodeType == 1]
def pick(name, idx): e = els(name); return ''.join(e[i] for i in idx)
def mask(svg, box, ppu=12):
    x, y, w, h = box
    s = f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="{x} {y} {w} {h}" width="{int(w*ppu)}" height="{int(h*ppu)}">{DEFS}{svg}</svg>'
    png = subprocess.run(['rsvg-convert'], input=s.encode(), capture_output=True).stdout
    a = np.array(Image.open(io.BytesIO(png)).convert('RGBA'))[..., 3] > 100
    ys, xs = np.nonzero(a)
    return np.stack([x + xs / ppu, y + ys / ppu], 1)
def axis(pts):
    c = pts.mean(0); u, s, vt = np.linalg.svd(pts - c, full_matrices=False); return c, vt[0]
def deg(v): return math.degrees(math.atan2(v[1], v[0]))

BOX = [300, 180, 450, 140]
def hand(part, fore, hnd, lines=()):
    fp = mask(pick(part, fore), BOX); hp = mask(pick(part, hnd), BOX)
    c, a = axis(fp); hc = hp.mean(0)
    if np.dot(hc - c, a) < 0: a = -a
    proj = (fp - c) @ a; wr = c + a * np.percentile(proj, 97)
    # pull the pin back a little so the hand art overlaps the forearm
    return {'svg': pick(part, list(hnd) + list(lines)), 'wrist': [round(float(v), 2) for v in wr], 'fdir': round(deg(a), 1), 'hdir': round(deg(hc - wr), 1)}

P = 'pose1'
# ---- pose1 skeleton (kit units) ----
fp = mask(pick(P, [61, 62]), [100, 180, 50, 100]); hp = mask(pick(P, [63]), [100, 180, 50, 100])
c, a = axis(fp)
if np.dot(hp.mean(0) - c, a) < 0: a = -a
proj = (fp - c) @ a
wr = c + a * np.percentile(proj, 97); el = c + a * np.percentile(proj, 1)
up = mask(pick(P, [20]), [95, 135, 50, 80]); cu, au = axis(up)
if au[1] < 0: au = -au
# shoulder: up the upper-arm axis from the elbow, by the upper arm's visible length + the part under the sleeve
pu = (up - cu) @ au
sh = cu + au * np.percentile(pu, 4)
J = {'sh': sh, 'el': el, 'wr': wr}
J = {k: [round(float(x), 2) for x in v] for k, v in J.items()}
hands = {
    'rest': {'svg': pick(P, [63, 64, 65]), 'wrist': J['wr'], 'fdir': round(deg(a), 1), 'hdir': round(deg(hp.mean(0) - wr), 1)},
    'open': hand('arm_wave', [7], [3, 4], [5, 6]),
    'peace': hand('arm_peace', [4], [5, 6, 7], [8, 9, 10]),
    'thumb': hand('arm_thumb', [4], [5, 6, 11], [7, 8, 9, 10]),
    'point': hand('arm_point', [4], [5, 6], [7, 8, 9, 10]),
    'palm': hand('arm_palm', [0], [5, 6], [7, 8, 9]),
}
# ---- face features from the expression heads (front row 01-06), placed on the body face ----
off = json.loads((K / 'head_offsets.json').read_text())
BODY_EM, KIT_EM, SC = [89.45, 101.1], [373.55, 52.7], 1.59
def feat(i, idx):
    o = off['head_%02d' % i]; em = [KIT_EM[0] + o[0], KIT_EM[1] + o[1]]
    return f'<g transform="translate({BODY_EM[0]},{BODY_EM[1]}) scale({SC}) translate({-em[0]:.2f},{-em[1]:.2f})">{pick("head_%02d" % i, idx)}</g>'
F = {
    'eyes': {'open': feat(1, [13, 14]), 'closed': feat(4, [16, 17]), 'happy': feat(2, [16, 17])},
    'brows': {'normal': feat(1, [16, 17]), 'worried': feat(5, [16, 17]), 'up': feat(6, [15, 16])},
    'mouth': {'rest': pick(P, [16]), 'small': feat(1, [18]), 'open': feat(2, [18]), 'grin': feat(3, [18, 19]), 'o': feat(4, [18]), 'O': feat(6, [18, 19]), 'flat': feat(5, [18])},
}
G = {
    'shadow': pick(P, [0]), 'hairBack': pick(P, [1]), 'neck': pick(P, [2]),
    'headBase': pick(P, [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]), 'frontHair': pick(P, [17]),
    'legL': pick(P, [59, 74, 39]), 'shoeL': pick(P, [40, 77, 41, 42, 43, 44, 45, 46, 47, 48, 49]),
    'legR': pick(P, [60, 28]), 'shoeR': pick(P, [29, 78, 30, 31, 32, 33, 34, 35, 36, 37, 38]),
    'hips': pick(P, [50, 51, 52, 53, 54, 55, 56, 57, 58]),
    'upper': pick(P, [20, 76]), 'sleeve': pick(P, [22, 23, 24]), 'torso': pick(P, [25, 26, 27]),
    'fore': pick(P, [61, 62]),
}
R = {'kit': 'w1', 'defs': DEFS, 'groups': G, 'hands': hands, 'feats': F,
     'J': dict(J, ax=86, hipL=[66, 241], hipR=[110, 241], ankleL=[52.5, 402], ankleR=[112, 402], pelvis=[88, 222], waist=[88, 206], neck=[90, 127], eyeMid=BODY_EM),
     'artSide': 'R', 'caps': {'elbow': {'r': 6.6, 'color': '#e98c7b'}, 'shoulder': {'r': 10.5, 'color': '#f6c500', 'dx': 2, 'dy': 5}},
     'ground': 433.2, 'cx': 86, 'top': 64.7, 'palette': {'skin': '#e98c7b', 'hair': '#190f0d', 'top': '#f6c500'}}
(K / 'rig.json').write_text(json.dumps(R))
print(json.dumps({'J': R['J'], 'hands': {k: {kk: vv for kk, vv in v.items() if kk != 'svg'} for k, v in hands.items()}}, indent=0))
