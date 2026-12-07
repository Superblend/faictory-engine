#!/usr/bin/env python3
"""FAiCTORY engine renderer.

  python3 render/render.py jobs/havenstad-teamlead.json            # all formats in the job
  python3 render/render.py jobs/x.json --formats 9:16               # one format
  python3 render/render.py jobs/x.json --stills 2,8,15 --formats 16:9   # QA stills only
  python3 render/render.py jobs/x.json --vo-mock    # offline stand-in voice (pipeline test, no credits)
  python3 render/render.py jobs/x.json --no-vo      # render without voice-over

Voice-over is automatic (render/vo.py, ElevenLabs) when ELEVENLABS_API_KEY is set (environment or .env):
the script is spoken line by line, beats stretch to fit the voice, captions follow the spoken words.

Pipeline per format: Chrome renders SVG frames -> JPEG -> ffmpeg (one mp4 per chunk, chunks in
parallel) -> concat -c copy -> music (+ VO if given) -> loudnorm -> out/<id>_<format>.mp4
"""
import zlib, argparse, asyncio, base64, json, mimetypes, os, shutil, subprocess, sys, time
from multiprocessing import Pool
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLAYER = (ROOT / 'engine' / 'player.html').as_uri()
# CHROME: a Chrome binary; empty or missing = Playwright's own Chromium (the render worker image ships it)
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
ARGS = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files']
SIZES = {'16:9': (1920, 1080), '9:16': (1080, 1920), '1:1': (1080, 1080), '4:5': (1080, 1350)}
FPS = 30
sys.path.insert(0, str(Path(__file__).parent))


def data_url(path):
    mt = mimetypes.guess_type(str(path))[0] or 'application/octet-stream'
    return f'data:{mt};base64,' + base64.b64encode(Path(path).read_bytes()).decode()


def load_job(job_path):
    job_path = Path(job_path).resolve()
    job = json.loads(job_path.read_text(encoding='utf-8'))
    bpath = (job_path.parent / job['brand']).resolve()
    brand = json.loads(bpath.read_text(encoding='utf-8'))
    if brand.get('logo') and not str(brand['logo']).startswith('data:'):
        brand['logo'] = data_url(bpath.parent / brand['logo'])
    if brand.get('font', {}).get('files'):
        brand['font']['files'] = {w: (bpath.parent / f).resolve().as_uri() for w, f in brand['font']['files'].items()}
    job['brand'] = brand
    if job.get('kits'):  # character kits: {name: {path, recolor}}
        job['kits'] = {k: dict(v, data=json.loads((ROOT / v['path']).read_text(encoding='utf-8'))) for k, v in job['kits'].items()}
        for k, v in job['kits'].items():
            ho = (ROOT / v['path']).parent / 'head_offsets.json'
            if ho.exists(): v['headOffsets'] = json.loads(ho.read_text(encoding='utf-8'))
    if job.get('lotties'):  # pro-animated clips: {key: {path, recolor:[{from,to}], hide:[layer names]}}
        job['lotties'] = {k: dict(v, data=(ROOT / v['path']).read_text(encoding='utf-8')) for k, v in job['lotties'].items()}
    if job.get('geo'):  # map data cut with tools/geomap.py
        job['geo'] = {k: json.loads((ROOT / v).read_text(encoding='utf-8')) for k, v in job['geo'].items()}
    if job.get('rigs'):  # skeletal rigs: {name: {path, recolor}} (tools/w1rig.py output)
        job['rigs'] = {k: dict(v, data=json.loads((ROOT / v['path']).read_text(encoding='utf-8'))) for k, v in job['rigs'].items()}
    if job.get('vo', {}).get('file'):
        job['vo']['file'] = str((job_path.parent / job['vo']['file']).resolve())
    return job


FRAME_TIMEOUT = int(os.environ.get('EVA_FRAME_TIMEOUT_MS', '180000'))  # heavy frames (blur, many layers) on a busy laptop


RECYCLE = int(os.environ.get('EVA_RECYCLE_FRAMES', '300'))  # fresh browser every N frames: memory never piles up
MAX_RESTARTS = 6                                           # crashed tabs a chunk may recover from before it gives up


def total_ram_gb():
    try:
        if sys.platform == 'win32':
            import ctypes
            class MS(ctypes.Structure):
                _fields_ = [('l', ctypes.c_ulong), ('load', ctypes.c_ulong), ('total', ctypes.c_ulonglong), ('avail', ctypes.c_ulonglong),
                            ('tp', ctypes.c_ulonglong), ('ap', ctypes.c_ulonglong), ('tv', ctypes.c_ulonglong), ('av', ctypes.c_ulonglong), ('x', ctypes.c_ulonglong)]
            m = MS(); m.l = ctypes.sizeof(MS); ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m))
            return m.total / 2 ** 30
        return os.sysconf('SC_PAGE_SIZE') * os.sysconf('SC_PHYS_PAGES') / 2 ** 30
    except Exception:
        return 16


def default_workers():
    """One Chrome per physical core (logical/2) and per 4 GB of RAM, at most 6: more Chromes than that makes frames time out or tabs crash."""
    if os.environ.get('EVA_RENDER_WORKERS'):
        return max(1, int(os.environ['EVA_RENDER_WORKERS']))
    return max(1, min(6, (os.cpu_count() or 4) // 2, int(total_ram_gb() // 4)))


async def open_page(p, spec):
    exe = CHROME if CHROME and os.path.exists(CHROME) else None
    b = await p.chromium.launch(executable_path=exe, args=ARGS)
    pg = await b.new_page(viewport={'width': spec['size'][0], 'height': spec['size'][1]})
    pg.set_default_timeout(FRAME_TIMEOUT)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(PLAYER)
    info = await pg.evaluate('spec => setup(spec)', spec)
    if errs:
        raise RuntimeError('page error: ' + '; '.join(errs))
    return b, pg, info


async def _chunk(spec, f0, f1, out):
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b, pg, _ = await open_page(p, spec)
        tmp = out.replace('.mp4', '.tmp.mp4')
        ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'image2pipe', '-framerate', str(FPS), '-c:v', 'mjpeg', '-i', '-',
                               '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', str(FPS), tmp], stdin=subprocess.PIPE)
        restarts, since = 0, 0

        async def fresh():  # frame(t) is pure, so a new browser picks up at any frame with the same result
            nonlocal b, pg, since
            try: await b.close()
            except Exception: pass
            b, pg, _ = await open_page(p, spec); since = 0

        k = f0
        while k < f1:
            if since >= RECYCLE: await fresh()
            try:
                await pg.evaluate(f'render({k / FPS})')
                shot = await pg.screenshot(type='jpeg', quality=92)
            except Exception as e:  # stuck frame or crashed tab: new browser, same frame
                restarts += 1
                if restarts > MAX_RESTARTS: raise
                print(f'restart at frame {k}: {str(e).splitlines()[0][:120]}', flush=True)
                await fresh(); continue
            ff.stdin.write(shot); k += 1; since += 1
            if (k - f0) % 60 == 0:
                print(f'progress {k - f0}/{f1 - f0} frames', flush=True)
        ff.stdin.close()
        ok = ff.wait() == 0
        try: await b.close()
        except Exception: pass
        if not ok:
            raise RuntimeError('ffmpeg failed on ' + out)
        os.replace(tmp, out)


def chunk_worker(a):
    asyncio.run(_chunk(*a))
    return a[3]


async def probe(spec):
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b, pg, info = await open_page(p, spec)
        await b.close()
        return info


async def stills(spec, ts, outdir, ext='jpg'):
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b, pg, info = await open_page(p, spec)
        for t in ts:
            await pg.evaluate(f'render({t})')
            if ext == 'png':  # PNG screenshots on the worker's Chromium come out with reduced colour depth (RGB565):
                # take the same JPEG path as the film frames and convert, so stills match the mp4's colours
                tmp = f'{outdir}/still_{t:05.1f}.tmp.jpg'
                await pg.screenshot(path=tmp, type='jpeg', quality=95)
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, f'{outdir}/still_{t:05.1f}.png'], check=True)
                os.remove(tmp)
            else: await pg.screenshot(path=f'{outdir}/still_{t:05.1f}.jpg', type='jpeg', quality=88)
        await b.close()


def render_format(job, fmt, workers, outdir):
    spec = {k: v for k, v in job.items() if k not in ('formats',)}
    spec['size'] = list(SIZES[fmt])
    info = asyncio.run(probe(spec))
    dur = info['duration']
    n = int(round(dur * FPS))
    print(f'frames {n}', flush=True)  # the render worker turns "frames" + "progress" lines into a percentage
    tag = fmt.replace(':', 'x')
    work = outdir / f'.work_{job["id"]}_{tag}'
    shutil.rmtree(work, ignore_errors=True); work.mkdir(parents=True)
    step = -(-n // workers)
    tasks = [(spec, i, min(n, i + step), str(work / f'c{i // step:02d}.mp4')) for i in range(0, n, step)]
    t0 = time.time()
    with Pool(len(tasks)) as pool:
        parts = pool.map(chunk_worker, tasks)
    (work / 'list.txt').write_text(''.join(f"file '{Path(p).as_posix()}'\n" for p in parts), encoding='utf-8')
    silent = work / 'silent.mp4'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(work / 'list.txt'), '-c', 'copy', str(silent)], check=True)
    # sound: music bed shaped to the beats (+ VO, music ducked under it)
    import music
    bed = work / 'music.wav'
    mu = job.get('music', {})
    music.make(dur, [b['t0'] for b in info['beats']][1:], str(bed), seed=mu.get('seed', zlib.crc32(job['id'].encode()) % 1000), bpm=mu.get('bpm', 108), key=mu.get('key'), voice=bool(job.get('vo', {}).get('file')))
    out = outdir / f'{job["id"]}_{tag}.mp4'
    import sfx
    fx = work / 'sfx.wav'
    sfx.make(info.get('events', []), dur, str(fx))
    has_vo = bool(job.get('vo', {}).get('file'))
    ins = ['-i', str(silent), '-i', str(bed), '-i', str(fx)] + (['-i', job['vo']['file']] if has_vo else [])
    if has_vo:  # music ducks under the voice (sidechain), effects sit a little lower
        off = int(job['vo'].get('offset', 0) * 1000)
        fmt = 'aformat=sample_rates=44100:channel_layouts=stereo'
        af = (f'[3:a]{fmt},adelay={off}|{off},asplit=2[v][vk];[1:a]{fmt},volume=0.5[m0];'
              f'[m0][vk]sidechaincompress=threshold=0.015:ratio=8:attack=20:release=450[m];[2:a]{fmt},volume=0.45[x];'
              f'[m][x][v]amix=inputs=3:normalize=0,loudnorm=I=-16:TP=-1.5[a]')
    else:
        af = '[1:a]volume=0.55[m];[2:a]volume=0.8[x];[m][x]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5[a]'
    cmd = ['ffmpeg', '-v', 'error', '-y'] + ins + ['-filter_complex', af, '-map', '0:v', '-map', '[a]']
    subprocess.run(cmd + ['-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', str(out)], check=True)
    # sidecar: beats + captions (SRT) for the platform / YouTube upload
    (outdir / f'{job["id"]}_{tag}.json').write_text(json.dumps(info, indent=2), encoding='utf-8')
    srt = []
    for i, (a, z, c) in enumerate(info['captions'], 1):
        ts = lambda x: '%02d:%02d:%02d,%03d' % (x // 3600, x % 3600 // 60, x % 60, round((x % 1) * 1000) % 1000)
        srt.append(f'{i}\n{ts(a)} --> {ts(z)}\n{c}\n')
    (outdir / f'{job["id"]}_{tag}.srt').write_text('\n'.join(srt), encoding='utf-8')
    shutil.rmtree(work, ignore_errors=True)
    print(f'{out.name}: {dur:.1f}s, {n} frames, {time.time() - t0:.0f}s', flush=True)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('job')
    ap.add_argument('--formats')
    ap.add_argument('--workers', type=int, default=default_workers())
    ap.add_argument('--stills')
    ap.add_argument('--out', default=str(ROOT / 'out'))
    ap.add_argument('--no-vo', action='store_true', help='render without voice-over')
    ap.add_argument('--vo-force', action='store_true', help='new VO takes (ignore the cache)')
    ap.add_argument('--vo-mock', action='store_true', help='offline stand-in voice, no API calls')
    a = ap.parse_args()
    job = load_job(a.job)
    if not a.no_vo and not job.get('vo', {}).get('file'):
        import vo
        v = vo.make(job, ROOT, force=a.vo_force, mock=a.vo_mock)
        if v: job['vo'] = v
    outdir = Path(a.out); outdir.mkdir(parents=True, exist_ok=True)
    fmts = a.formats.split(',') if a.formats else job.get('formats', ['16:9'])
    for fmt in fmts:
        if a.stills:
            spec = dict(job, size=list(SIZES[fmt]))
            d = outdir / f'stills_{job["id"]}_{fmt.replace(":", "x")}'; d.mkdir(exist_ok=True)
            asyncio.run(stills(spec, [float(x) for x in a.stills.split(',')], d))
            print('stills ->', d)
        else:
            render_format(job, fmt, a.workers, outdir)


if __name__ == '__main__':
    main()
