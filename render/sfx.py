"""Sound-effect library, synthesized (no samples, no licences) and placed on animation events.
Templates emit events [{t, k, g}]; make() renders them to one stereo wav."""
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

SR = 44100
rng = np.random.default_rng(7)
def _t(d): return np.arange(int(d * SR)) / SR
def _f(x, lo=None, hi=None):
    if lo: x = sosfilt(butter(2, lo, 'high', fs=SR, output='sos'), x)
    if hi: x = sosfilt(butter(2, hi, 'low', fs=SR, output='sos'), x)
    return x
def _env(n, a, r): t = np.arange(n) / SR; return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / max(r, 1e-4))
def _noise(d): return rng.standard_normal(int(d * SR))

def whoosh(d=.55, hi=1):
    n = int(d * SR); t = np.arange(n) / n; x = _noise(d)
    lo = _f(x, 200, 900 * hi); mid = _f(x, 600, 3500 * hi)
    sig = lo * (1 - t) + mid * t; env = np.sin(np.pi * t) ** 1.6
    return sig * env * .9
def swoosh(): return whoosh(.32, 1.6) * .8
def pop():
    d = .12; t = _t(d); f = 520 * np.exp(-t * 22) + 240 + rng.uniform(-40, 40)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * _env(len(t), .002, .045) * .9 + _f(_noise(d), 1500) * _env(len(t), .0005, .006) * .3
def thud():
    d = .35; t = _t(d); f = 95 * np.exp(-t * 9) + 45
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * _env(len(t), .002, .12) + _f(_noise(d), None, 600) * _env(len(t), .001, .03) * .5
def tick():
    d = .05; t = _t(d); return np.sin(2 * np.pi * 2300 * t) * _env(len(t), .0005, .012) * .6
def click():
    d = .06; t = _t(d); return (np.sin(2 * np.pi * 1300 * t) * .6 + _f(_noise(d), 2000) * .5) * _env(len(t), .0003, .01)
def ding(f0=1320):
    d = .9; t = _t(d); s = sum(a * np.sin(2 * np.pi * f0 * m * t) * np.exp(-t * (3 + m)) for m, a in ((1, 1), (2.01, .45), (3.02, .2), (4.2, .08)))
    return s * np.minimum(1, t / .002) * .5
def chime():
    a = ding(880); b = ding(1320); out = np.zeros(len(a) + int(.09 * SR)); out[:len(a)] += a; out[int(.09 * SR):] += b; return out * .8
def scribble():
    d = .55; n = int(d * SR); x = _f(_noise(d), 2500, 7000)
    am = np.abs(np.sin(np.linspace(0, 2 * np.pi * 9, n))) ** 2 * (0.6 + .4 * rng.random(n).cumsum() % 1)
    return x * am * np.sin(np.linspace(0, np.pi, n)) * .35
def rollup():
    d = .7; n = int(d * SR); x = _f(_noise(d), 300, 2200); am = .5 + .5 * np.sign(np.sin(np.linspace(0, 2 * np.pi * 24, n)))
    return x * am * np.sin(np.linspace(0, np.pi, n)) * .45
def van():
    d = 1.8; t = _t(d); n = len(t); hum = np.sin(2 * np.pi * (180 + 90 * t / d) * t) * .25 + np.sin(2 * np.pi * (360 + 180 * t / d) * t) * .1
    return (hum + whoosh(d, .7)[:n] * .6) * np.sin(np.linspace(0, np.pi, n)) * .7
def printer():
    d = .85; t = _t(d); n = len(t); m = np.sign(np.sin(2 * np.pi * 160 * t)) * .3 + np.sin(2 * np.pi * 320 * t) * .2
    return _f(m * (.6 + .4 * np.sin(2 * np.pi * 11 * t)), None, 2500) * np.minimum(1, np.minimum(t / .03, (d - t) / .05)) * .5
def slap():
    d = .2; t = _t(d); return _f(_noise(d), 300, 3000) * _env(len(t), .0005, .03) * 1.0 + thud()[:len(t)] * .6
def riser():
    d = .65; t = _t(d); n = len(t); f = 300 + 900 * (t / d) ** 2
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * .25 + _f(_noise(d), 1000, 6000) * .4) * (t / d) ** 2 * .8

def rewind():
    d = 1.1; t = _t(d); n = len(t)
    f = 2400 * np.exp(-t * 1.2) * (1 + .35 * np.sign(np.sin(2 * np.pi * 9 * t)))
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * .18
    hiss = _f(_noise(d), 1500, 8000) * .35 * (.6 + .4 * np.sin(2 * np.pi * 14 * t))
    return (tone + hiss) * np.minimum(1, np.minimum(t / .04, (d - t) / .12))
def buzz():
    d = .5; t = _t(d); return np.sin(2 * np.pi * 150 * t) * (np.sin(2 * np.pi * 150 * t) > 0) * .3 * (np.sin(2 * np.pi * 8 * t) > -.2) * np.minimum(1, (d - t) / .05)
def type_():
    d = .9; n = int(d * SR); out = np.zeros(n)
    for i in range(9):
        k = int((i * .095 + rng.uniform(0, .03)) * SR); c = click()[: n - k] * rng.uniform(.4, .8); out[k:k + len(c)] += c
    return out
LIB = {'rewind': rewind, 'buzz': buzz, 'type': type_, 'whoosh': whoosh, 'swoosh': swoosh, 'pop': pop, 'thud': thud, 'tick': tick, 'click': click, 'ding': ding, 'chime': chime,
       'scribble': scribble, 'rollup': rollup, 'van': van, 'print': printer, 'slap': slap, 'riser': riser}

def make(events, duration, path):
    N = int((duration + 1) * SR); L = np.zeros(N); R = np.zeros(N)
    for e in events:
        fn = LIB.get(e['k'])
        if not fn: continue
        x = fn() * e.get('g', 1)
        pan = rng.uniform(-.25, .25)
        i = int(e['t'] * SR)
        if i >= N: continue
        x = x[:N - i]
        L[i:i + len(x)] += x * (1 - pan); R[i:i + len(x)] += x * (1 + pan)
    mix = np.stack([L, R], 1)[:int(duration * SR)]
    peak = np.abs(mix).max()
    if peak > .95: mix *= .95 / peak
    wavfile.write(path, SR, (mix * 32767).astype(np.int16))
