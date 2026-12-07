#!/usr/bin/env python3
"""Automatic voice-over with the ElevenLabs API.

script lines -> one TTS request per line (previous/next line sent along, so the read flows naturally)
-> audio + character timings -> beats stretched so every line fits (never shorter than the designed beat)
-> one vo.wav + word timings. Templates use the word timings for captions and to fire animations on a word.

  key    ELEVENLABS_API_KEY in the environment or in .env at the repo root. Never in a job file, never in git.
  voice  job["voice"] > brand["voice"] > ELEVENLABS_VOICE_ID > house default. "voice": false = no VO for that job.
  cache  cache/vo/<hash>.audio + .json: the same text + voice + settings never costs credits twice.

  python3 render/vo.py jobs/x.json              make / refresh the VO, print the timeline
  python3 render/vo.py jobs/x.json --mock       offline stand-in voice with realistic timing (no API, no credits)
  python3 render/vo.py jobs/x.json --force      ignore the cache (new takes)
"""
import base64, hashlib, io, json, os, re, subprocess, sys, time, urllib.error, urllib.request, wave
from pathlib import Path
import numpy as np

SR = 44100
ROOT = Path(__file__).resolve().parent.parent
API = os.environ.get('ELEVENLABS_BASE_URL', 'https://api.elevenlabs.io').rstrip('/')
HOUSE_VOICE = 'h6uBOiAjLKklte8hdYio'  # "Roland - Clear Educational Narrator" (Dutch); override per brand/job
DEFAULTS = {
    'model_id': 'eleven_multilingual_v2', 'output_format': 'mp3_44100_128',
    'stability': .5, 'similarity_boost': .75, 'style': .1, 'use_speaker_boost': True, 'speed': 1.0,
    'lead_first': .35,  # silence before the first line
    'lead': .2,         # silence between a beat cut and its line
    'gap': .35,         # breathing room after a line before the next beat may start
    'tail': .9,         # hold after the last line
    'min_ratio': 1.0,   # beats never get shorter than designed (animations are timed inside them)
    'replace': {},      # pronunciation fixes applied to the spoken text only, e.g. {"IT": "ie-tie"}
}
SETTINGS_KEYS = ('stability', 'similarity_boost', 'style', 'use_speaker_boost', 'speed')


def load_env(root=ROOT):
    f = root / '.env'
    if f.exists():
        for ln in f.read_text(encoding='utf-8').splitlines():
            ln = ln.strip()
            if ln and not ln.startswith('#') and '=' in ln:
                k, v = ln.split('=', 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def voice_cfg(job):
    if job.get('voice') is False:
        return None
    brand = job.get('brand') if isinstance(job.get('brand'), dict) else {}
    cfg = dict(DEFAULTS)
    cfg['voice_id'] = os.environ.get('ELEVENLABS_VOICE_ID') or HOUSE_VOICE
    for src in (brand.get('voice') or {}, job.get('voice') or {}):
        cfg.update({k: v for k, v in src.items() if v is not None})
    return cfg


def spoken(item, cfg):
    txt = item if isinstance(item, str) else (item.get('vo') or item.get('caption') or '')
    for a, b in (cfg.get('replace') or {}).items():
        txt = re.sub(r'(?<!\w)' + re.escape(a) + r'(?!\w)', b, txt)
    return txt.strip()


# ---------- ElevenLabs ----------
def tts_request(text, prev, nxt, cfg, key):
    url = f"{API}/v1/text-to-speech/{cfg['voice_id']}/with-timestamps?output_format={cfg['output_format']}"
    body = {'text': text, 'model_id': cfg['model_id'], 'voice_settings': {k: cfg[k] for k in SETTINGS_KEYS if k in cfg}}
    if prev: body['previous_text'] = prev
    if nxt: body['next_text'] = nxt
    if cfg.get('language_code') and 'multilingual_v2' not in cfg['model_id']: body['language_code'] = cfg['language_code']
    if cfg.get('seed') is not None: body['seed'] = cfg['seed']
    data = json.dumps(body).encode()
    for attempt in range(4):
        req = urllib.request.Request(url, data=data, method='POST', headers={'xi-api-key': key, 'Content-Type': 'application/json', 'Accept': 'application/json'})
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                res = json.loads(r.read())
            al = res.get('alignment') or res.get('normalized_alignment') or {}
            return base64.b64decode(res['audio_base64']), al
        except urllib.error.HTTPError as e:
            msg = e.read().decode(errors='replace')[:400]
            if e.code in (429, 500, 502, 503, 504) and attempt < 3:
                time.sleep(2 * (attempt + 1)); continue
            raise RuntimeError(f'ElevenLabs {e.code}: {msg}') from None
        except urllib.error.URLError as e:
            if attempt < 3:
                time.sleep(2 * (attempt + 1)); continue
            raise RuntimeError(f'ElevenLabs not reachable: {e.reason}') from None


# ---------- offline stand-in: speech-like mumble with real-ish Dutch timing ----------
def fake_voice(text, seed=0):
    from scipy.signal import butter, sosfilt
    rng = np.random.default_rng(seed + len(text))
    chars, t0s, t1s, t = [], [], [], 0.0
    for ch in text:
        d = .072 if ch.isalnum() else (.3 if ch in ',;:' else .42 if ch in '.!?' else .05)
        chars.append(ch); t0s.append(round(t, 3)); t += d; t1s.append(round(t, 3))
    n = int((t + .15) * SR); x = np.zeros(n)
    for m in re.finditer(r'\S+', text):
        a, b = t0s[m.start()], t1s[m.end() - 1]
        syl = max(1, round(len(re.sub(r'\W', '', m.group())) / 3))
        for k in range(syl):
            s0, s1 = a + (b - a) * k / syl, a + (b - a) * (k + .85) / syl
            i0, i1 = int(s0 * SR), int(s1 * SR); L = i1 - i0
            if L <= 0: continue
            tt = np.arange(L) / SR; f0 = 125 + 25 * np.sin(k + rng.random() * 3)
            src = np.sign(np.sin(2 * np.pi * f0 * tt)) * .6 + rng.standard_normal(L) * .15
            v = sosfilt(butter(2, [500, 1500], 'band', fs=SR, output='sos'), src) + .5 * sosfilt(butter(2, [1800, 2800], 'band', fs=SR, output='sos'), src)
            x[i0:i1] += v * np.hanning(L)
    x = x / (np.abs(x).max() + 1e-9) * .5
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype(np.int16).tobytes())
    return buf.getvalue(), {'characters': chars, 'character_start_times_seconds': t0s, 'character_end_times_seconds': t1s}


# ---------- audio helpers ----------
def decode(audio):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', 'pipe:0', '-f', 'f32le', '-ac', '1', '-ar', str(SR), 'pipe:1'], input=audio, capture_output=True, check=True)
    return np.frombuffer(p.stdout, dtype=np.float32).copy()


def words_from(al):
    ch, a, b = al.get('characters') or [], al.get('character_start_times_seconds') or [], al.get('character_end_times_seconds') or []
    out, cur, s, e = [], '', None, None
    for c, t0, t1 in zip(ch, a, b):
        if c.isspace():
            if cur: out.append([cur, s, e]); cur = ''
            continue
        if not cur: s = t0
        cur += c; e = t1
    if cur: out.append([cur, s, e])
    return out


def write_wav(path, x):
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())


# ---------- main entry ----------
def make(job, root=ROOT, force=False, mock=False, log=print):
    """Returns {'file', 'beats', 'lines', 'offset', 'voice', 'model'} or None when VO is off / impossible."""
    load_env(root)
    cfg = voice_cfg(job)
    if cfg is None:
        return None
    key = os.environ.get('ELEVENLABS_API_KEY', '')
    if not key and not mock:
        log('VO: skipped (no ELEVENLABS_API_KEY in the environment or .env)')
        return None
    items = job.get('script') or []
    texts = [spoken(it, cfg) for it in items]
    designed = (job.get('data') or {}).get('beats') or job.get('beats')
    cache = root / 'cache' / 'vo'; cache.mkdir(parents=True, exist_ok=True)
    settings = {k: cfg[k] for k in SETTINGS_KEYS if k in cfg}
    clips, fresh = [], 0
    for i, txt in enumerate(texts):
        prev = texts[i - 1] if i else None
        nxt = texts[i + 1] if i + 1 < len(texts) else None
        h = hashlib.sha1(json.dumps({'t': txt, 'p': prev, 'n': nxt, 'v': cfg['voice_id'], 'm': cfg['model_id'], 's': settings, 'f': cfg['output_format'], 'mock': mock}, sort_keys=True).encode()).hexdigest()[:16]
        fa, fj = cache / f'{h}.audio', cache / f'{h}.json'
        if txt and fa.exists() and fj.exists() and not force:
            audio, al = fa.read_bytes(), json.loads(fj.read_text(encoding='utf-8'))
        elif txt:
            audio, al = fake_voice(txt, i) if mock else tts_request(txt, prev, nxt, cfg, key)
            fa.write_bytes(audio); fj.write_text(json.dumps(al)); fresh += 1
        else:
            audio, al = None, {}
        x = decode(audio) if audio else np.zeros(0, np.float32)
        clips.append((x, words_from(al)))
    # timeline: every beat holds its line (+ breathing room), never shorter than designed
    B, starts = [0.0], []
    for i, (x, words) in enumerate(clips):
        it = items[i] if isinstance(items[i], dict) else {}
        dur = len(x) / SR
        st = B[i] + (cfg['lead_first'] if i == 0 else cfg['lead'])
        need = (st - B[i]) + dur + cfg['gap'] + float(it.get('pause', 0)) + (cfg['tail'] if i == len(clips) - 1 else 0)
        mn = (designed[i + 1] - designed[i]) * cfg['min_ratio'] if designed and len(designed) > i + 1 else 0
        B.append(round(B[i] + max(need, mn, float(it.get('min', 0))), 3)); starts.append(round(st, 3))
    total = B[-1]
    mix = np.zeros(int((total + .5) * SR), np.float32)
    lines = []
    for i, ((x, words), st) in enumerate(zip(clips, starts)):
        i0 = int(st * SR); mix[i0:i0 + len(x)] += x[:len(mix) - i0]
        lines.append({'start': st, 'end': round(st + len(x) / SR, 3), 'text': texts[i], 'words': [[w, round(st + a, 3), round(st + b, 3)] for w, a, b in words]})
    peak = np.abs(mix).max()
    if peak > 0: mix *= .89 / peak
    wav = cache / f"{job.get('id', 'job')}{'_mock' if mock else ''}.wav"
    write_wav(wav, mix)
    info = {'file': str(wav), 'beats': B, 'lines': lines, 'offset': 0, 'voice': cfg['voice_id'], 'model': cfg['model_id'], 'mock': mock}
    (cache / f"{job.get('id', 'job')}{'_mock' if mock else ''}.json").write_text(json.dumps(info, indent=1, ensure_ascii=False), encoding='utf-8')
    stretch = total - (designed[-1] if designed else total)
    log(f"VO: {len(lines)} lines, {fresh} new / {len(lines) - fresh} cached, voice {cfg['voice_id']}{' (MOCK)' if mock else ''}, "
        f"video {total:.1f}s" + (f" ({stretch:+.1f}s vs design)" if designed else ''))
    return info


if __name__ == '__main__':
    import argparse
    sys.path.insert(0, str(Path(__file__).parent))
    from render import load_job
    ap = argparse.ArgumentParser(); ap.add_argument('job'); ap.add_argument('--mock', action='store_true'); ap.add_argument('--force', action='store_true')
    a = ap.parse_args()
    v = make(load_job(a.job), force=a.force, mock=a.mock)
    if v:
        for i, (L, b0, b1) in enumerate(zip(v['lines'], v['beats'], v['beats'][1:])):
            print(f"  beat {i:2d}  {b0:6.2f}-{b1:6.2f}  speech {L['start']:6.2f}-{L['end']:6.2f}  {L['text'][:60]}")
