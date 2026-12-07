"""EVA render worker: takes render tasks from Redis, renders them with the engine, puts the files in object storage.

Runs on Railway (Dockerfile.worker). Scale by adding replicas: every replica takes one task at a time and uses all its
cores for that task (render.py splits the film into chunks, one Chrome per chunk).

Redis layout (the platform writes tasks, workers take them):
  eva:render:queue            list of task ids waiting          (platform LPUSH, worker BLMOVE → processing)
  eva:render:processing       list of task ids being rendered   (a task whose heartbeat stops is put back in the queue)
  eva:render:payload:<id>     task payload, JSON                (files + what to render)
  eva:render:task:<id>        hash: status queued|running|done|failed, progress 0..1, step, worker, heartbeat, result, error

Payload: {"job": "jobs/<id>.json", "files": {"jobs/<id>.json": b64, "brands/clients/<slug>.json": b64, ...},
          "formats": ["16:9"], "stills": {"format": "16:9", "times": [0.6, ...]} | null, "full": true}
Result:  {"stills": [{"t": 0.6, "redis"|"url": ...}], "outputs": [{"format": "16:9", "mp4": {...}, "srt": {...}, "json": {...}}]}
Each file is {"redis": key} (bytes in Redis for a day, deleted by the platform after download) or, when a bucket is
configured, {"url": presigned link}. The platform downloads them into its own out/ folder.

Env: REDIS_URL, optional bucket credentials (BUCKET/ENDPOINT/ACCESS_KEY_ID/SECRET_ACCESS_KEY/REGION, or the AWS_* names),
     ELEVENLABS_API_KEY (optional: voice-over), EVA_RENDER_WORKERS (optional: Chrome processes per task).
"""
import asyncio, base64, json, os, re, shutil, socket, subprocess, sys, tempfile, threading, time, traceback
from pathlib import Path

import redis

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'render'))
import render  # noqa: E402  (same engine as a local render)

Q, PROC = 'eva:render:queue', 'eva:render:processing'
TASK, PAYLOAD = 'eva:render:task:', 'eva:render:payload:'
WORKER = os.environ.get('RAILWAY_REPLICA_ID') or socket.gethostname()
STALE = 300          # seconds without heartbeat before another worker takes the task over
KEEP = 7 * 86400     # task state and links live for a week
WRITABLE = ('jobs/', 'brands/', 'cache/')  # a payload may only write inputs here, never engine or template code

env = lambda *names, default=None: next((os.environ[n] for n in names if os.environ.get(n)), default)
# timeouts longer than the 20 s blocking wait, keep-alive checks, retry on timeouts: the private network may drop idle sockets
_RCFG = dict(socket_connect_timeout=10, socket_timeout=45, socket_keepalive=True, health_check_interval=25, retry_on_timeout=True)
REDIS_URL = env('REDIS_URL', 'REDIS_PRIVATE_URL', 'REDIS_PUBLIC_URL')
r = redis.Redis.from_url(REDIS_URL, decode_responses=True, **_RCFG)
rb = redis.Redis.from_url(REDIS_URL, **_RCFG)  # binary client for result files
BUCKET = env('BUCKET', 'AWS_S3_BUCKET_NAME', 'S3_BUCKET')
FILE = 'eva:render:file:'   # result files go through Redis (1 day) when no bucket is configured; the portal deletes them after download
s3 = None
if BUCKET:  # optional object storage (Railway bucket / any S3): presigned links instead of bytes in Redis
    import boto3
    from botocore.config import Config
    s3 = boto3.client('s3', endpoint_url=env('ENDPOINT', 'AWS_ENDPOINT_URL', 'S3_ENDPOINT'), region_name=env('REGION', 'AWS_DEFAULT_REGION', default='auto'),
                      aws_access_key_id=env('ACCESS_KEY_ID', 'AWS_ACCESS_KEY_ID'), aws_secret_access_key=env('SECRET_ACCESS_KEY', 'AWS_SECRET_ACCESS_KEY'),
                      config=Config(signature_version='s3v4', s3={'addressing_style': 'virtual' if env('S3_VIRTUAL_HOST') else 'path'}))


def log(*a): print(time.strftime('%H:%M:%S'), f'[{WORKER[:12]}]', *a, flush=True)


def state(tid, **kw):
    kw['heartbeat'] = str(int(time.time()))
    r.hset(TASK + tid, mapping={k: (v if isinstance(v, str) else json.dumps(v)) for k, v in kw.items()})
    r.expire(TASK + tid, KEEP)


def upload(tid, path, key_prefix):
    """Store one result file; returns {"url": presigned link} with a bucket, else {"redis": key} (bytes in Redis for a day)."""
    key = f'{key_prefix}/{Path(path).name}'
    if s3:
        ctype = {'.mp4': 'video/mp4', '.png': 'image/png', '.jpg': 'image/jpeg', '.srt': 'text/plain; charset=utf-8', '.json': 'application/json'}.get(Path(path).suffix, 'application/octet-stream')
        s3.upload_file(str(path), BUCKET, key, ExtraArgs={'ContentType': ctype})
        return {'url': s3.generate_presigned_url('get_object', Params={'Bucket': BUCKET, 'Key': key}, ExpiresIn=KEEP)}
    rkey = FILE + key
    rb.set(rkey, Path(path).read_bytes(), ex=86400)
    return {'redis': rkey}


def write_inputs(files):
    for rel, b64 in (files or {}).items():
        rel = rel.replace('\\', '/').lstrip('/')
        dest = (ROOT / rel).resolve()
        if not rel.startswith(WRITABLE) or ROOT.resolve() not in dest.parents:
            raise ValueError(f'payload may not write {rel}')
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(base64.b64decode(b64))


def run(tid, p):
    write_inputs(p.get('files'))
    job_file = ROOT / p['job']
    job = render.load_job(job_file)
    prefix = f"renders/{job['id']}/{tid}"
    result = {'stills': [], 'outputs': []}
    fmts = p.get('formats') or job.get('formats') or ['16:9']
    # 1. stills (storyboard + QA moments): one browser, PNG like the platform's own stills
    st = p.get('stills')
    if st and st.get('times'):
        state(tid, step=f"Stills maken ({len(st['times'])})", progress=0.05)
        d = Path(tempfile.mkdtemp(prefix='stills_'))
        spec = dict(job, size=list(render.SIZES[st.get('format', fmts[0])]))
        asyncio.run(render.stills(spec, [float(t) for t in st['times']], d, ext='png'))
        for t in st['times']:
            f = d / f'still_{float(t):05.1f}.png'
            if f.exists(): result['stills'].append({'t': float(t), **upload(tid, f, prefix + '/stills')})
        shutil.rmtree(d, ignore_errors=True)
    # 2. the films: render.py per format, its progress lines become the task's progress
    if p.get('full', True):
        out = Path(tempfile.mkdtemp(prefix='out_'))
        for i, fmt in enumerate(fmts):
            cmd = [sys.executable, str(ROOT / 'render' / 'render.py'), str(job_file), '--formats', fmt, '--out', str(out)]
            if p.get('noVo'): cmd.append('--no-vo')
            proc = subprocess.Popen(cmd, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace', env={**os.environ, 'PYTHONIOENCODING': 'utf-8'})
            total, done, tail, last = 1, 0, [], 0.0
            for line in proc.stdout:
                tail = (tail + [line.rstrip()])[-40:]
                if m := re.match(r'frames (\d+)', line): total = max(1, int(m.group(1)))
                elif line.startswith('progress '): done += 60
                elif line.startswith('restart at frame'): log(line.strip())
                frac = (i + min(1, done / total)) / len(fmts)
                if frac - last >= .01 or line.startswith('restart'):
                    last = frac; state(tid, step=f'Volledige render {fmt}: {round(min(1, done / total) * 100)}%', progress=round(.1 + .85 * frac, 3))
            if proc.wait() != 0:
                raise RuntimeError('render.py faalde:\n' + '\n'.join(tail[-15:]))
            tag = fmt.replace(':', 'x')
            o = {'format': fmt}
            for ext in ('mp4', 'srt', 'json'):
                f = out / f"{job['id']}_{tag}.{ext}"
                if f.exists(): o[ext] = upload(tid, f, prefix)
            result['outputs'].append(o)
        shutil.rmtree(out, ignore_errors=True)
    return result


def heartbeat(tid, stop):
    while not stop.wait(30):
        r.hset(TASK + tid, 'heartbeat', str(int(time.time())))


def requeue_stale():
    """A worker that died (redeploy, crash, out of memory) leaves its task in processing: put it back after STALE seconds."""
    for tid in r.lrange(PROC, 0, -1):
        h = r.hgetall(TASK + tid)
        if not h or h.get('status') in ('done', 'failed'):
            r.lrem(PROC, 0, tid); continue
        if time.time() - int(h.get('heartbeat') or 0) > STALE and r.lrem(PROC, 1, tid):
            tries = int(h.get('tries') or 0) + 1
            if tries > 3: state(tid, status='failed', error='Drie keer afgebroken (worker gestopt).'); continue
            state(tid, status='queued', step='Opnieuw in de wachtrij (worker gestopt)', tries=str(tries)); r.rpush(Q, tid)
            log('requeued stale task', tid)


def main():
    log('render worker ready; chrome processes per task =', render.default_workers())
    last_reap = 0
    while True:
        try:
            if time.time() - last_reap > 60: requeue_stale(); last_reap = time.time()
            tid = r.blmove(Q, PROC, 20, 'RIGHT', 'LEFT')
        except (redis.exceptions.ConnectionError, redis.exceptions.TimeoutError) as e:
            log('redis not reachable, retrying in 3 s:', e); time.sleep(3); continue
        if not tid: continue
        raw = r.get(PAYLOAD + tid)
        if not raw:
            r.lrem(PROC, 1, tid); continue
        log('task', tid)
        state(tid, status='running', worker=WORKER, step='Gestart', progress=0.02, started=str(int(time.time())))
        stop = threading.Event(); threading.Thread(target=heartbeat, args=(tid, stop), daemon=True).start()
        t0 = time.time()
        try:
            res = run(tid, json.loads(raw))
            state(tid, status='done', progress=1, step='Klaar', result=res, seconds=str(round(time.time() - t0)))
            log('done', tid, f'{time.time() - t0:.0f}s')
        except Exception as e:
            traceback.print_exc()
            state(tid, status='failed', error=str(e)[-2000:], step='Mislukt')
        finally:
            stop.set(); r.lrem(PROC, 1, tid); r.delete(PAYLOAD + tid)


if __name__ == '__main__':
    main()
