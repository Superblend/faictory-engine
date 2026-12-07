// Remote rendering: the heavy work (storyboard stills + full mp4) runs on render workers (Railway, render/worker.py),
// fed through Redis. The platform packs the job with the files it needs (client brand, logo, fonts, voice-over),
// waits while showing the worker's progress, then downloads the results into out/ so everything else stays the same.
// Layout of the Redis keys: see render/worker.py.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient, commandOptions } from 'redis';
import { ROOT, OUT, env } from './config.ts';

const Q = 'eva:render:queue', TASK = 'eva:render:task:', PAYLOAD = 'eva:render:payload:';
const WRITABLE = ['jobs/', 'brands/', 'cache/'];
type Client = ReturnType<typeof createClient>;
let client: Client | null = null, connecting: Promise<Client> | null = null;

export const remoteEnabled = () => !!env.redisUrl;
async function redis(): Promise<Client> {
  if (client?.isReady) return client;
  if (!connecting) connecting = (async () => {
    // pingInterval keeps the public TCP proxy from dropping an idle connection; reconnects back off up to 5 s
    const c = createClient({ url: env.redisUrl, pingInterval: 20_000, socket: { reconnectStrategy: n => Math.min(n * 500, 5000), connectTimeout: 10_000, keepAlive: 10_000 } });
    c.on('error', e => console.error('[redis]', e.message));
    await c.connect(); client = c; connecting = null; return c;
  })().catch(e => { connecting = null; throw e; });
  return connecting;
}

const rel = (abs: string) => path.relative(ROOT, abs).split(path.sep).join('/');
/** Every input file the worker does not have: the job, its brand file and whatever the brand points at (logo, fonts), the voice-over. */
export function packFiles(jobFile: string, job: any): Record<string, string> {
  const files: Record<string, string> = {};
  const add = (abs: string) => { const r = rel(abs); if (WRITABLE.some(w => r.startsWith(w)) && fs.existsSync(abs) && fs.statSync(abs).isFile()) files[r] = fs.readFileSync(abs).toString('base64'); };
  add(jobFile);
  if (typeof job.brand === 'string') {
    const bfile = path.resolve(path.dirname(jobFile), job.brand); add(bfile);
    const walk = (x: any): void => { if (typeof x === 'string') { if (/\.[a-z0-9]{2,5}$/i.test(x) && !/^(data:|https?:)/.test(x)) add(path.resolve(path.dirname(bfile), x)); } else if (x && typeof x === 'object') Object.values(x).forEach(walk); };
    try { walk(JSON.parse(fs.readFileSync(bfile, 'utf8'))); } catch { /* brand unreadable: the worker reports it */ }
  }
  if (job.vo?.file) add(path.resolve(path.dirname(jobFile), job.vo.file));
  return files;
}

export type RemoteProgress = { status: string; progress: number; step: string; worker?: string };
export type RemoteResult = { stills: { t: number; file: string }[]; outputs: { format: string; mp4: string; srt?: string; json?: string }[]; seconds?: number };

/**
 * Render on a worker. The task id is a hash of the inputs: asking again for the same job (a platform restart, a retry)
 * attaches to the task already queued, running or done instead of rendering twice.
 */
export async function renderRemote(jobFile: string, job: any, o: { formats: string[]; stills?: { format: string; times: number[]; dir: string }; full?: boolean; onProgress?: (p: RemoteProgress) => void }): Promise<RemoteResult> {
  const r = await redis();
  const files = packFiles(jobFile, job);
  const payload = { job: rel(jobFile), files, formats: o.formats, stills: o.stills ? { format: o.stills.format, times: o.stills.times } : null, full: o.full !== false, noVo: !env.elevenKey && !job.vo?.file };
  const tid = `${job.id}-${crypto.createHash('sha1').update(JSON.stringify({ ...payload, files: Object.keys(files).sort().map(k => [k, files[k]]) })).digest('hex').slice(0, 12)}`;
  const cur = await r.hGetAll(TASK + tid);
  // a finished task whose files were already collected (they are deleted from Redis after download) is rendered again
  let collected = false;
  if (cur.status === 'done') { const res = JSON.parse(cur.result || '{}'); const first = res.outputs?.[0]?.mp4?.redis || res.stills?.[0]?.redis; collected = !!first && !(await r.exists(first)); }
  if (!cur.status || cur.status === 'failed' || collected) {
    await r.set(PAYLOAD + tid, JSON.stringify(payload), { EX: 2 * 86400 });
    await r.hSet(TASK + tid, { status: 'queued', progress: '0', step: 'In de wachtrij voor een render-worker', heartbeat: String(Math.floor(Date.now() / 1000)), tries: '0' });
    await r.expire(TASK + tid, 7 * 86400);
    await r.lPush(Q, tid);
  }
  // wait: the worker updates the task hash; queued tasks show their place in the queue
  let lost = 0;
  for (;;) {
    let h: Record<string, string>;
    try { h = await (await redis()).hGetAll(TASK + tid); lost = 0; }
    catch (e: any) {  // a dropped connection (laptop asleep, network blip) is not a failed render: the worker keeps going
      if (++lost > 150) throw new Error('Render-worker onbereikbaar (Redis): ' + e.message);
      o.onProgress?.({ status: 'waiting', progress: 0, step: 'Verbinding met de render-workers herstellen…' });
      await new Promise(res => setTimeout(res, 4000)); continue;
    }
    if (h.status === 'done') { o.onProgress?.({ status: 'done', progress: 1, step: 'Bestanden ophalen' }); return download(JSON.parse(h.result || '{}'), job.id, o.stills); }
    if (h.status === 'failed') throw new Error('Render-worker: ' + (h.error || 'mislukt'));
    if (!h.status) throw new Error('Render-taak verdwenen uit Redis');
    let step = h.step || '';
    if (h.status === 'queued') { const q = await (await redis()).lRange(Q, 0, -1).catch(() => [] as string[]); const pos = q.length - q.indexOf(tid); step = q.includes(tid) ? `In de wachtrij (plek ${pos}): wacht op een render-worker` : step; }
    o.onProgress?.({ status: h.status, progress: +(h.progress || 0), step, worker: h.worker });
    await new Promise(res => setTimeout(res, 2000));
  }
}

/** One result file: bytes from Redis (then deleted there) or a presigned link from a bucket. */
async function fetchTo(src: { redis?: string; url?: string } | string, file: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.part';
  if (typeof src === 'object' && src.redis) {
    const r = await redis();
    const buf = await r.get(commandOptions({ returnBuffers: true }), src.redis);
    if (!buf) throw new Error(`Bestand ${path.basename(file)} niet meer in Redis (ouder dan een dag?)`);
    fs.writeFileSync(tmp, buf); fs.renameSync(tmp, file); await r.del(src.redis); return;
  }
  const url = typeof src === 'string' ? src : src.url!;
  const res = await fetch(url); if (!res.ok) throw new Error(`Download ${path.basename(file)}: HTTP ${res.status}`);
  fs.writeFileSync(tmp, Buffer.from(await res.arrayBuffer())); fs.renameSync(tmp, file);
}
async function download(res: any, jobId: string, st?: { format: string; dir: string }): Promise<RemoteResult> {
  const out: RemoteResult = { stills: [], outputs: [], seconds: res.seconds };
  if (st) { const tag = st.format.replace(':', 'x');
    for (const s of res.stills || []) { const file = path.join(st.dir, `still_${tag}_${Number(s.t).toFixed(1).padStart(5, '0')}.png`); await fetchTo(s, file); out.stills.push({ t: s.t, file }); } }
  for (const o of res.outputs || []) {
    const tag = o.format.replace(':', 'x'), base = path.join(OUT, `${jobId}_${tag}`), entry: any = { format: o.format };
    for (const ext of ['mp4', 'srt', 'json']) if (o[ext]) { await fetchTo(o[ext], `${base}.${ext}`); entry[ext] = `${base}.${ext}`; }
    if (entry.mp4) out.outputs.push(entry);
  }
  return out;
}

/** For the engine badge and the health check: is Redis reachable, how many tasks wait, how many workers were seen in the last minutes. */
export async function remoteStatus() {
  if (!remoteEnabled()) return { enabled: false };
  try {
    const r = await redis();
    const [queued, processing] = await Promise.all([r.lLen(Q), r.lLen('eva:render:processing')]);
    return { enabled: true, ok: true, queued, processing };
  } catch (e: any) { return { enabled: true, ok: false, error: e.message }; }
}
