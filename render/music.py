"""Light, upbeat corporate bed, generated to any length and shaped to the beat cuts.
No samples, no licences: pure synthesis (numpy). Soft whoosh into each cut, resolve at the end."""
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

SR = 44100
KEYS = {'C': 261.63, 'D': 293.66, 'E': 329.63, 'F': 349.23, 'G': 392.0, 'A': 440.0}


def _lp(x, fc): return sosfilt(butter(2, fc, 'low', fs=SR, output='sos'), x)
def _hp(x, fc): return sosfilt(butter(2, fc, 'high', fs=SR, output='sos'), x)
def _t(d): return np.arange(int(d * SR)) / SR


def make(duration, cuts, path, seed=0, bpm=108, key=None, voice=False):
    rng = np.random.default_rng(seed)
    key = key or list(KEYS)[seed % len(KEYS)]
    root = KEYS[key] / 2
    N = int((duration + 1.0) * SR)
    L = np.zeros(N); R = np.zeros(N)

    def add(t, sig, g=1.0, pan=0.0):
        i = int(t * SR)
        if i >= N: return
        sig = sig[:N - i]
        L[i:i + len(sig)] += sig * g * (1 - pan) ** .5
        R[i:i + len(sig)] += sig * g * (1 + pan) ** .5

    beat = 60 / bpm
    prog = [0, 7, 9, 5]                      # I – V – vi – IV
    triad = lambda r, minor: [r, r + (3 if minor else 4), r + 7]
    f = lambda semi: root * 2 ** (semi / 12)

    def pluck(fr, d=.5):
        t = _t(d); s = sum(np.sin(2 * np.pi * fr * k * t) / k ** 1.6 for k in (1, 2, 3, 4))
        return s * np.exp(-t * 7) * np.minimum(1, t * 400)

    def pad(frs, d):
        t = _t(d); s = sum(np.sin(2 * np.pi * fr * t + np.sin(2 * np.pi * .3 * t) * .4) + .4 * np.sin(2 * np.pi * fr * 2.003 * t) for fr in frs)
        env = np.minimum(1, t / .4) * np.minimum(1, (d - t) / .4)
        return _lp(s * env, 1800) / len(frs)

    def kick():
        t = _t(.35); return np.sin(2 * np.pi * (48 + 90 * np.exp(-t * 30)) * t) * np.exp(-t * 9)

    def hat():
        t = _t(.06); return _hp(rng.standard_normal(len(t)), 7000) * np.exp(-t * 70)

    def clap():
        t = _t(.18); return _lp(_hp(rng.standard_normal(len(t)), 900), 4000) * np.exp(-t * 22)

    bar = 4 * beat
    nb = int(duration / bar) + 2
    intro = 2 * beat
    for b in range(nb):
        t0 = b * bar
        if t0 > duration: break
        ch = prog[b % 4]; minor = ch == 9
        notes = triad(ch, minor)
        add(t0, pad([f(n + 12) for n in notes], bar + .3), .09)
        add(t0, pluck(f(ch - 12), bar * .9) * 1.0, .16)             # bass
        arp = notes + [notes[1] + 12]
        for k in range(8):                                           # 8th-note arp
            tt = t0 + k * beat / 2
            if tt < duration - .3: add(tt, pluck(f(arp[(k + b) % 4] + 24), .4), .055 * (.75 if k % 2 else 1), .35 if k % 2 else -.35)
        if t0 >= intro:
            for k in range(4):
                tt = t0 + k * beat
                if tt < duration - beat: add(tt, kick(), .30 if k % 2 == 0 else .18)
                if tt < duration - beat: add(tt + beat / 2, hat(), .05)
                if k % 2 and tt < duration - beat: add(tt, clap(), .06)
    for c in cuts:                                                   # whoosh into each cut
        t = _t(.7); w = _hp(_lp(rng.standard_normal(len(t)), 3500), 300) * (t / .7) ** 2
        add(max(0, c - .6), w, .07)
    # end: one held chord resolve
    add(duration - 1.6, pad([f(n + 12) for n in triad(0, False)], 2.2), .14)
    add(duration - 1.6, pluck(f(-12), 2.0), .2)
    mix = np.stack([L, R], 1)
    fade = np.ones(N); fo = int(1.2 * SR); e = int(duration * SR)
    fade[e - fo:e] = np.linspace(1, 0, fo); fade[e:] = 0
    mix *= fade[:, None]
    if voice: mix *= .8
    mix = mix[:e]
    mix /= max(1e-6, np.abs(mix).max()) / .8
    wavfile.write(path, SR, (mix * 32767).astype(np.int16))
