"""LEGACY — replaced by the EVA Studio platform in platform/ (see docs/PLATFORM.md). Kept for reference only.

FAiCTORY engine API — first version (single machine).

  pip install fastapi uvicorn
  uvicorn backend.app:app --reload

POST /brands              create/update a client brand (name, colours, logo upload)
POST /jobs                submit a video job (template + brand + data/script) -> job id
GET  /jobs/{id}           status + output files
GET  /files/{name}        download an output (mp4 / srt / json)

Production: swap the in-process thread for a queue (Redis + RQ/Celery or Cloud Tasks) and
run render workers on separate machines; store outputs in object storage (S3/GCS).
"""
import json, subprocess, sys, threading, uuid
from pathlib import Path
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parent.parent
BRANDS, JOBS, OUT = ROOT / 'brands', ROOT / 'jobs', ROOT / 'out'
TEMPLATES = {p.parent.name for p in (ROOT / 'templates').glob('*/template.js')}
STATUS: dict[str, dict] = {}
app = FastAPI(title='FAiCTORY engine')


@app.post('/brands')
async def create_brand(slug: str = Form(...), name: str = Form(...), primary: str = Form(...),
                       accent: str = Form(None), ink: str = Form(None), logo: UploadFile = File(None)):
    brand = {'name': name, 'colors': {k: v for k, v in {'primary': primary, 'accent': accent, 'ink': ink}.items() if v}}
    if logo:
        ext = Path(logo.filename).suffix.lower() or '.png'
        (BRANDS / f'{slug}-logo{ext}').write_bytes(await logo.read())
        brand['logo'] = f'{slug}-logo{ext}'
    (BRANDS / f'{slug}.json').write_text(json.dumps(brand, indent=2))
    return {'brand': slug}


class Job(BaseModel):
    template: str
    brand: str                     # brand slug
    formats: list[str] = ['16:9', '9:16', '1:1']
    captions: bool = True
    data: dict
    script: list | None = None     # optional: director/Claude-written VO per beat
    vo: dict | None = None         # optional: recorded VO {file, beats:[t0..]}; otherwise ElevenLabs VO is made automatically
    voice: dict | bool | None = None  # optional: {voice_id, style, speed, replace:{}}; false = no VO


def _run(job_id: str, path: Path):
    STATUS[job_id]['status'] = 'rendering'
    r = subprocess.run([sys.executable, str(ROOT / 'render' / 'render.py'), str(path)], capture_output=True, text=True)
    STATUS[job_id]['status'] = 'done' if r.returncode == 0 else 'failed'
    STATUS[job_id]['log'] = (r.stdout + r.stderr)[-4000:]
    STATUS[job_id]['files'] = sorted(p.name for p in OUT.glob(f'{job_id}_*'))


@app.post('/jobs')
def create_job(job: Job):
    if job.template not in TEMPLATES:
        raise HTTPException(400, f'unknown template, have: {sorted(TEMPLATES)}')
    if not (BRANDS / f'{job.brand}.json').exists():
        raise HTTPException(400, 'unknown brand')
    job_id = f'{job.brand}-{uuid.uuid4().hex[:8]}'
    spec = job.model_dump(exclude_none=True) | {'id': job_id, 'brand': f'../brands/{job.brand}.json'}
    path = JOBS / f'{job_id}.json'
    path.write_text(json.dumps(spec, indent=2, ensure_ascii=False))
    STATUS[job_id] = {'status': 'queued', 'files': []}
    threading.Thread(target=_run, args=(job_id, path), daemon=True).start()
    return {'id': job_id}


@app.get('/jobs/{job_id}')
def get_job(job_id: str):
    if job_id not in STATUS:
        raise HTTPException(404)
    return STATUS[job_id]


@app.get('/files/{name}')
def get_file(name: str):
    p = (OUT / name).resolve()
    if p.parent != OUT.resolve() or not p.exists():
        raise HTTPException(404)
    return FileResponse(p)
