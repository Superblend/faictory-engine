// Bridge to the EVA engine: templates + schemas, job files, probe (duration/beats/captions), stills, full renders.
// Full render = render/render.py (Python + Chrome + ffmpeg, VO via ElevenLabs). Stills = Chrome alone (engine/still.html).
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { ROOT, JOBS, OUT, BRANDS, tools, env } from './config.ts';

export type TemplateInfo = { id: string; product: string; type: string; label: string; status: string; duration: number[]; formats: string[]; sampleJob?: string; fit: string; description: string; schema?: any };
export const SIZES: Record<string, [number, number]> = { '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350] };

export function templates(): TemplateInfo[] {
  const cat = JSON.parse(fs.readFileSync(path.join(ROOT, 'templates', 'catalog.json'), 'utf8')).templates as TemplateInfo[];
  for (const t of cat) { const s = path.join(ROOT, 'templates', t.id, 'schema.json'); if (fs.existsSync(s)) t.schema = JSON.parse(fs.readFileSync(s, 'utf8')); }
  return cat;
}
export const template = (idv: string) => templates().find(t => t.id === idv);
export function sampleJob(tid: string): any | null {
  const t = template(tid); if (!t?.sampleJob) return null;
  const p = path.join(ROOT, t.sampleJob); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
}

// ---------- brand files (the engine reads brands/clients/<slug>.json) ----------
export type BrandSpec = { name: string; logo?: string | null; logo_note?: string; colors: Record<string, string>; fonts?: Record<string, string>; tone?: string; source?: string; voice?: any; radius?: number; grain?: number };
export function writeBrand(slug: string, brand: BrandSpec) {
  fs.mkdirSync(BRANDS, { recursive: true });
  const p = path.join(BRANDS, `${slug}.json`);
  fs.writeFileSync(p, JSON.stringify(brand, null, 2) + '\n');
  return p;
}
export function readBrand(slug: string): BrandSpec | null {
  const p = path.join(BRANDS, `${slug}.json`); if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

// ---------- jobs ----------
export function writeJob(job: any) {
  fs.mkdirSync(JOBS, { recursive: true });
  const p = path.join(JOBS, `${job.id}.json`);
  fs.writeFileSync(p, JSON.stringify(job, null, 1) + '\n');
  return p;
}
export const jobPath = (jobId: string) => path.join(JOBS, `${jobId}.json`);

// ---------- Chrome-only probe + stills (engine/still.html) ----------
export const TEMPLATES_DIR = path.join(ROOT, 'templates');
const STILL = pathToFileURL(path.join(ROOT, 'engine', 'still.html')).href;
function stillUrl(jobFile: string, q: Record<string, string | number>) {
  const u = new URL(STILL); u.searchParams.set('job', pathToFileURL(jobFile).href);
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, String(v));
  return u.href;
}
function chromeArgs(extra: string[], w: number, h: number) {
  return ['--headless=new', '--disable-gpu', '--no-sandbox', '--allow-file-access-from-files', '--hide-scrollbars', '--virtual-time-budget=30000', `--window-size=${w},${h}`, '--log-level=3', ...extra];
}
function runChrome(args: string[], timeout = 60_000): Promise<{ code: number | null; out: string; err: string }> {
  const chrome = tools().chrome;
  if (!chrome) return Promise.reject(new Error('Chrome niet gevonden (zet CHROME in .env)'));
  return new Promise((res, rej) => {
    const p = spawn(chrome, args, { windowsHide: true });
    let out = '', err = '';
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d);
    const tm = setTimeout(() => { p.kill(); rej(new Error('Chrome timeout')); }, timeout);
    p.on('close', code => { clearTimeout(tm); res({ code, out, err }); });
    p.on('error', e => { clearTimeout(tm); rej(e); });
  });
}
export type Probe = { duration: number; beats: { t0: number; t1: number; vo?: string }[]; captions: [number, number, string][]; events: { t: number; k: string; g?: number }[] };
export async function probe(jobFile: string, fmt = '16:9'): Promise<Probe> {
  const [w, h] = SIZES[fmt] || SIZES['16:9'];
  const r = await runChrome(chromeArgs(['--dump-dom', stillUrl(jobFile, { t: 0, w, h })], w, h));
  const err = r.out.match(/data-error="([^"]*)"/); if (err) throw new Error('Template error: ' + decodeEnt(err[1]).split('\n')[0]);
  const m = r.out.match(/data-info="([^"]*)"/); if (!m) throw new Error('Probe gaf geen info terug' + (r.err ? ': ' + r.err.slice(-300) : ''));
  return JSON.parse(decodeEnt(m[1]));
}
// which beats each data field draws in (engine/still.html ?fieldmap=1): { beats, fields: { key: [beat, ...] } }
export type FieldMap = { beats: { t0: number; t1: number }[]; fields: Record<string, number[]> };
export async function fieldMap(jobFile: string, fmt = '16:9', schemaFields: string[] = []): Promise<FieldMap> {
  const [w, h] = SIZES[fmt] || SIZES['16:9'];
  const r = await runChrome(chromeArgs(['--dump-dom', stillUrl(jobFile, { t: 0, w, h, fieldmap: 1, fields: schemaFields.join(',') })], w, h), 120_000);
  const err = r.out.match(/data-error="([^"]*)"/); if (err) throw new Error('Template error: ' + decodeEnt(err[1]).split('\n')[0]);
  const m = r.out.match(/data-fieldmap="([^"]*)"/); if (!m) throw new Error('Fieldmap gaf niets terug' + (r.err ? ': ' + r.err.slice(-300) : ''));
  return JSON.parse(decodeEnt(m[1]));
}
const decodeEnt = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// stills at the given times -> PNG files in outDir; a few in parallel (each Chrome run ≈ 1 s)
export async function stills(jobFile: string, times: number[], outDir: string, fmt = '16:9', vo?: string): Promise<{ t: number; file: string }[]> {
  fs.mkdirSync(outDir, { recursive: true });
  const [w, h] = SIZES[fmt] || SIZES['16:9'];
  const tag = fmt.replace(':', 'x');
  const todo = times.map(t => ({ t, file: path.join(outDir, `still_${tag}_${t.toFixed(1).padStart(5, '0')}.png`) }));
  const queue = [...todo]; const workers = Array.from({ length: Math.min(3, queue.length) }, async () => {
    while (queue.length) { const it = queue.shift()!; const q: Record<string, string | number> = { t: it.t, w, h }; if (vo) q.vo = pathToFileURL(vo).href;
      await runChrome(chromeArgs([`--screenshot=${it.file}`, stillUrl(jobFile, q)], w, h)); }
  });
  await Promise.all(workers);
  return todo.filter(x => fs.existsSync(x.file));
}

// ---------- full render through the Python pipeline ----------
export type RenderResult = { outputs: { format: string; mp4: string; srt?: string; json?: string }[]; log: string };
export function renderPython(jobFile: string, formats: string[], opts: { noVo?: boolean; mock?: boolean; onLog?: (s: string) => void } = {}): Promise<RenderResult> {
  const py = tools().python; if (!py) return Promise.reject(new Error('Python niet gevonden: volledige render kan alleen op de renderserver'));
  const args = [path.join(ROOT, 'render', 'render.py'), jobFile, '--formats', formats.join(',')];
  if (opts.noVo) args.push('--no-vo'); if (opts.mock) args.push('--vo-mock');
  const cmd = py === 'py' ? 'py' : py; const full = py === 'py' ? ['-3', ...args] : args;
  return new Promise((res, rej) => {
    // render.py calls plain `ffmpeg` and reads CHROME: put the detected ffmpeg on PATH and hand over the detected Chrome
    const t = tools(), ffDir = t.ffmpeg && path.isAbsolute(t.ffmpeg) ? path.dirname(t.ffmpeg) : '';
    const PATH = [ffDir, process.env.PATH || process.env.Path || ''].filter(Boolean).join(path.delimiter);
    const p = spawn(cmd, full, { cwd: ROOT, windowsHide: true, env: { ...process.env, PATH, Path: PATH, CHROME: process.env.CHROME || t.chrome || '', PYTHONIOENCODING: 'utf-8' } });
    let log = '';
    const push = (d: Buffer) => { const s = d.toString(); log += s; opts.onLog?.(s); if (log.length > 60_000) log = log.slice(-40_000); };
    p.stdout.on('data', push); p.stderr.on('data', push);
    p.on('error', rej);
    p.on('close', code => {
      if (code !== 0) return rej(new Error('render.py faalde: ' + log.slice(-600)));
      const jobId = path.basename(jobFile, '.json');
      res({ outputs: outputsFor(jobId, formats), log });
    });
  });
}
export function outputsFor(jobId: string, formats?: string[]) {
  const out: RenderResult['outputs'] = [];
  for (const f of formats || Object.keys(SIZES)) {
    const tag = f.replace(':', 'x'); const mp4 = path.join(OUT, `${jobId}_${tag}.mp4`);
    if (fs.existsSync(mp4)) out.push({ format: f, mp4, srt: exists(path.join(OUT, `${jobId}_${tag}.srt`)), json: exists(path.join(OUT, `${jobId}_${tag}.json`)) });
  }
  return out;
}
const exists = (p: string) => fs.existsSync(p) ? p : undefined;

export function renderMode(): 'remote' | 'python' | 'stills' | 'mock' {
  const t = tools();
  if (env.render === 'mock') return 'mock';
  if (env.render === 'python') return t.python && t.ffmpeg ? 'python' : t.chrome ? 'stills' : 'mock';
  if (env.render === 'stills') return t.chrome ? 'stills' : 'mock';
  if (env.redisUrl) return 'remote';
  return t.chrome ? 'stills' : 'mock';
}
// QA still times: each beat start + 0.6 s (busy moment), mid-transition at each cut - 0.15 s, and the hook at 1.2 s
export function qaTimes(p: Probe): number[] {
  const ts = new Set<number>([Math.min(1.2, p.duration - .1)]);
  for (const b of p.beats) { ts.add(+Math.min(p.duration - .1, b.t0 + .6).toFixed(1)); if (b.t0 > 0) ts.add(+Math.max(0, b.t0 - .15).toFixed(1)); }
  return [...ts].sort((a, b) => a - b);
}
// storyboard still per beat once its entrances settle (counters, reveals run ~1-2.2 s): reviewers and the vision check see final values
export const storyboardTimes = (p: Probe) => p.beats.map(b => +Math.min(p.duration - .1, b.t0 + Math.min(2.4, (b.t1 - b.t0) * .5)).toFixed(1));
