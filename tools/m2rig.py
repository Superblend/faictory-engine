"""Skeletal rig (rig.json) for the m2 hoodie-man kit. Body = pose_peace; the raised arm is dropped and the
hanging (screen-left) arm is split at the elbow with clip paths and mirrored for the other side."""
import json, math, io, subprocess
import xml.dom.minidom
from pathlib import Path
import numpy as np
from PIL import Image

K = Path('assets/chars/m2'); D = json.loads((K / 'parts.json').read_text()); DEFS = D['defs']
def els(name):
    dom = xml.dom.minidom.parseString(f'<root xmlns:xlink="http://www.w3.org/1999/xlink">{D["parts"][name]["svg"]}</root>')
    return [n.toxml() for n in dom.documentElement.childNodes if n.nodeType == 1]
def pick(name, idx): e = els(name); return ''.join(e[i] for i in idx)
deg = lambda v: math.degrees(math.atan2(v[1], v[0]))
P = 'pose_peace'
S, E, W = np.array([283.5, 97.0]), np.array([269.5, 131.0]), np.array([270.5, 163.5])
u1 = (E - S) / np.linalg.norm(E - S); u2 = (W - E) / np.linalg.norm(W - E); n = (u1 + u2); n /= np.linalg.norm(n); t = np.array([n[1], -n[0]])
def poly(side, ov=1.0):
    c = E + n * (ov if side < 0 else -ov)  # each half overlaps the cut a little
    a, b = c + t * 60, c - t * 60
    far = n * (90 * side)
    return ' '.join(f'{p[0]:.2f},{p[1]:.2f}' for p in [a, b, b + far, a + far])
clips = f'<clipPath id="m2-cu" clipPathUnits="userSpaceOnUse"><polygon points="{poly(-1)}"/></clipPath><clipPath id="m2-cf" clipPathUnits="userSpaceOnUse"><polygon points="{poly(1)}"/></clipPath>'
arm = pick(P, [79])
off = {'head_1': 331.7, 'head_2': 445.95, 'head_4': 672.85}
BODY_EM, SC = [313.7, 57.0], 6.5 / 11.8
def feat(h, idx, sx=1, sy=1):
    em = [off[h], 388.05]; mc = [314.2, 63.4]  # variants scale about the mouth centre
    inner = f'<g transform="translate({BODY_EM[0]},{BODY_EM[1]}) scale({SC:.4f}) translate({-em[0]:.2f},{-em[1]:.2f})">{pick(h, idx)}</g>'
    return inner if sx == sy == 1 else f'<g transform="translate({mc[0]},{mc[1]}) scale({sx},{sy}) translate({-mc[0]},{-mc[1]})">{inner}</g>'
eyes = pick(P, [66, 67])
F = {
    'eyes': {'open': eyes, 'closed': f'<g transform="translate(0,57) scale(1,.14) translate(0,-57)">{eyes}</g>', 'happy': f'<g transform="translate(0,57.6) scale(1,.3) translate(0,-57.6)">{eyes}</g>'},
    'brows': {'normal': pick(P, [68, 69]), 'worried': feat('head_1', [26, 27]), 'up': feat('head_4', [28, 29])},
    'mouth': {'rest': pick(P, [70]), 'small': feat('head_4', [15], .62, .7), 'open': feat('head_4', [15]), 'grin': feat('head_2', [14]),
              'o': feat('head_4', [15], .55, .9), 'O': feat('head_4', [15], .85, 1.5), 'flat': feat('head_1', [13])},
}
G = {
    'shadow': '', 'neck': pick(P, [58, 59]),
    'headBase': pick(P, [60, 61, 62, 63, 64, 65, 71, 72, 73, 74, 75, 76]),
    'legL': pick(P, [26, 27, 28, 29, 30]), 'shoeL': pick(P, [31, 32, 33] + list(range(34, 42))),
    'legR': pick(P, [5, 19, 20, 21, 22]), 'shoeR': pick(P, [6, 7, 13] + list(range(8, 13)) + list(range(14, 19))),
    'hips': pick(P, [4, 23, 24, 25, 42, 43]),
    'torso': pick(P, [44, 45, 46, 47, 48, 49, 50, 51, 81, 82]), 'strap': pick(P, [52, 53, 54, 55, 56, 57]), 'hoodFront': pick(P, [77, 78]), 'farFill': '<circle cx="332.5" cy="92.5" r="8" fill="#ff415e"/>',
    'upper': f'<g clip-path="url(#m2-cu)">{arm}</g>' + pick(P, [84]),
    'fore': f'<g clip-path="url(#m2-cf)">{arm}</g>' + pick(P, [80]),
}
hands = {'rest': {'svg': pick(P, [83]), 'wrist': [float(W[0]), float(W[1])], 'fdir': round(deg(u2), 1), 'hdir': round(deg(np.array([273.6, 177.6]) - W), 1)}}
J = {'sh': S.tolist(), 'el': E.tolist(), 'wr': W.tolist(), 'ax': 310.0, 'hipL': [305, 166], 'hipR': [331, 167], 'ankleL': [312.5, 289], 'ankleR': [336, 289],
     'pelvis': [318, 160], 'waist': [316, 150], 'neck': [308, 74], 'eyeMid': BODY_EM}
R = {'kit': 'm2', 'defs': DEFS.replace('</defs>', clips + '</defs>'), 'groups': G, 'hands': hands, 'feats': F, 'J': J, 'artSide': 'L',
     'caps': {'elbow': {'r': 8.2, 'color': '#ff415e'}}, 'order': ['legs', 'hips', 'torso', 'farFill', 'armR', 'strap', 'head', 'hoodFront', 'armL'],
     'ground': 307.6, 'cx': 318, 'top': 45.7, 'palette': {'skin': '#ff8d62', 'top': '#ff415e'}}
(K / 'rig.json').write_text(json.dumps(R))
print('ok', hands['rest']['fdir'], hands['rest']['hdir'])
