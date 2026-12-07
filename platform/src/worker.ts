// Production engine: one tick at a time moves videos and projects through their state machines.
//   factory video:  queued → directing → rendering → qa → review → (changes → directing|rendering) → approved → delivered
//   studio project: brief → concept → script_review → beats → storyboard_review → production → review → approved → delivered
import fs from 'node:fs';
import path from 'node:path';
import { all, get, update, event, now, J, P } from './db.ts';
import { env, OUT, DATA_DIR, BRANDS, tools } from './config.ts';
import * as engine from './engine.ts';
import * as director from './director.ts';
import * as remote from './remote.ts';
import { checkJob, scoreOf } from './qa.ts';

const WORKING = new Set<string>();
let timer: NodeJS.Timeout | null = null;
export const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), '[worker]', ...a);

export function startWorker() {
  if (timer) return;
  timer = setInterval(() => { tick().catch(e => log('tick error', e)); }, env.workerInterval);
  log('started; render mode =', engine.renderMode(), '; director =', tools().director);
}
export function stopWorker() { if (timer) clearInterval(timer); timer = null; }

export async function tick() {
  // one video step and one project step per tick, so Studio projects never wait behind the factory queue
  const v = all(`SELECT id FROM videos WHERE status IN ('queued','directing','rendering','qa') ORDER BY created_at LIMIT 10`).find(r => !WORKING.has(r.id));
  const p = all(`SELECT id FROM projects WHERE status IN ('brief','scripting','beating') ORDER BY created_at LIMIT 10`).find(r => !WORKING.has('p' + r.id));
  const jobs: Promise<void>[] = [];
  if (v) { WORKING.add(v.id); jobs.push(stepVideo(v.id).catch(e => fail(v.id, e)).finally(() => WORKING.delete(v.id))); }
  if (p) { WORKING.add('p' + p.id); jobs.push(stepProject(p.id).catch(e => { update('projects', p.id, { status: 'needs_look', updated_at: now() }); event(null, 'project', p.id, 'failed', { error: String(e?.message || e) }); log('project failed', p.id, e); }).finally(() => WORKING.delete('p' + p.id))); }
  await Promise.all(jobs);
}

function fail(id: string, e: any) {
  log('video failed', id, e?.message || e);
  update('videos', id, { status: 'failed', error: String(e?.message || e).slice(0, 2000), updated_at: now() });
  const v = get('SELECT org_id FROM videos WHERE id = ?', id);
  event(v?.org_id || null, 'video', id, 'failed', { error: String(e?.message || e).slice(0, 500) });
}
const setStep = (id: string, patch: Record<string, unknown>) => update('videos', id, { ...patch, updated_at: now() });

async function sourceText(v: any): Promise<string> {
  if (v.source_text) return v.source_text;
  if (!v.source_url) return '';
  const { scanWebsite } = await import('./brandscan.ts');
  try { const s = await scanWebsite(v.source_url); return `${s.title}\n${s.description}\n\n${s.text}`; } catch (e: any) { throw new Error(`Bron niet te lezen (${v.source_url}): ${e.message}`); }
}

export async function stepVideo(id: string) {
  const v = get('SELECT * FROM videos WHERE id = ?', id); if (!v) return;
  const org = get('SELECT * FROM orgs WHERE id = ?', v.org_id)!;
  const brand = engine.readBrand(org.slug) || P(org.brand_json, null);
  const ctx = P<director.Context | null>(org.onboarding_json, null) as any;
  if (v.status === 'queued') {
    if (v.job_json) { setStep(id, { status: 'rendering', step: 'Job klaar; renderen', progress: .3 }); return; }
    setStep(id, { status: 'directing', step: 'Bron lezen', progress: .05 }); return;
  }
  if (v.status === 'directing') {
    const text = await sourceText(v);
    if (!text.trim()) throw new Error('Geen bron: plak de tekst of geef een URL.');
    setStep(id, { step: 'Director schrijft data en script', progress: .15, source_text: text.slice(0, 60000) });
    const fill = await director.directFactory(v.template, { url: v.source_url, text }, brand, ctx?.context || null);
    if (!fill.fits) { setStep(id, { status: 'needs_look', step: 'Bron past niet op de template', error: fill.fitNote, progress: .2 }); event(org.id, 'video', id, 'needs_look', { note: fill.fitNote }); return; }
    const sample = engine.sampleJob(v.template) || {};
    const voice = brand?.voice || sample.voice || undefined;
    const jobId = `${org.slug}-${id.replace(/^vid_/, '')}`;
    const job: any = { id: jobId, template: v.template, brand: `../brands/clients/${org.slug}.json`, formats: P(v.formats_json, ['16:9']), captions: true, data: fill.data, script: fill.script };
    for (const k of ['lotties', 'geo', 'music', 'kits', 'rigs']) if (sample[k]) job[k] = sample[k];
    if (voice) job.voice = voice;
    const truth = await director.truthCheck(text, fill.data, fill.script);
    setStep(id, { status: 'rendering', step: 'Script klaar; renderen', progress: .3, title: fill.title || v.title, job_id: jobId, job_json: J(job), qa_json: J({ truth: fill.truth, truthCheck: truth }) });
    event(org.id, 'video', id, 'directed', { title: fill.title, truth: truth.ok });
    return;
  }
  if (v.status === 'rendering') {
    const job = P<any>(v.job_json, null); if (!job) throw new Error('Geen job');
    if (!fs.existsSync(path.join(BRANDS, `${org.slug}.json`)) && brand) engine.writeBrand(org.slug, brand);
    const jobFile = engine.writeJob(job);
    const fmt = (job.formats || ['16:9'])[0];
    setStep(id, { step: 'Template doorrekenen (beats, captions)', progress: .35 });
    const probe = await engine.probe(jobFile, fmt);
    setStep(id, { probe_json: J(probe), duration: probe.duration });
    const stillDir = path.join(OUT, `stills_${job.id}`);
    const times = [...new Set([...engine.storyboardTimes(probe), ...engine.qaTimes(probe)])].sort((a, b) => a - b);
    const sb = engine.storyboardTimes(probe);
    const asStills = (made: { t: number; file: string }[]) => made.map(m => ({ t: m.t, file: m.file, beat: probe.beats.findIndex(b => m.t >= b.t0 && m.t < b.t1), storyboard: sb.includes(m.t) }));
    const mode = engine.renderMode();
    const fmts: string[] = job.formats || ['16:9'];
    let outputs: any[] = engine.outputsFor(job.id, job.formats);
    if (mode === 'remote') {
      // stills + mp4 on a render worker (Railway): this machine only waits and shows the worker's progress
      let last = 0;
      const r = await remote.renderRemote(jobFile, job, { formats: fmts, stills: { format: fmt, times, dir: stillDir }, onProgress: p => {
        if (p.status === 'waiting') { setStep(id, { step: p.step }); return; }  // connection blip: keep the progress bar where it was
        const prog = +(.4 + .5 * p.progress).toFixed(3);
        if (Math.abs(prog - last) >= .01 || p.status !== 'running') { last = prog; setStep(id, { step: p.step || 'Render-worker bezig', progress: prog }); }
      } });
      setStep(id, { stills_json: J(asStills(r.stills)) });
      outputs = r.outputs;
      event(org.id, 'video', id, 'rendered_remote', { seconds: r.seconds, formats: fmts });
    } else {
      setStep(id, { step: 'Stills maken', progress: .45 });
      const made = await engine.stills(jobFile, times, stillDir, fmt);
      setStep(id, { stills_json: J(asStills(made)), progress: .55 });
      if (mode === 'python') {
        setStep(id, { step: `Volledige render (${fmts.join(', ')})${env.elevenKey ? ' met voice-over' : ''}`, progress: .6 });
        // render.py prints "progress …" every 60 frames per chunk: count them against the total frames for a live progress bar
        const total = Math.max(1, Math.round(probe.duration * 30) * fmts.length);
        let frames = 0, last = 0;
        const r = await engine.renderPython(jobFile, fmts, { onLog: s => {
          frames += (s.match(/^progress /gm) || []).length * 60;
          const p = Math.min(1, frames / total);
          if (p - last >= .02) { last = p; setStep(id, { step: `Volledige render: ${Math.round(p * 100)}% van de frames`, progress: +(.6 + .28 * p).toFixed(3) }); }
        } });
        outputs = r.outputs;
      } else if (!outputs.length) {
        event(org.id, 'video', id, 'render_skipped', { mode, note: 'Geen render-workers ingesteld (REDIS_URL): storyboard-stills gemaakt, nog geen mp4.' });
      }
    }
    setStep(id, { status: 'qa', step: 'Automatische QA', progress: .9, outputs_json: J(outputs.map(o => ({ format: o.format, mp4: path.basename(o.mp4), srt: o.srt && path.basename(o.srt), json: o.json && path.basename(o.json) }))) });
    return;
  }
  if (v.status === 'qa') {
    const job = P<any>(v.job_json, null), probe = P<engine.Probe | null>(v.probe_json, null);
    const qa = checkJob(job, probe, brand);
    const stills = P<any[]>(v.stills_json, []);
    // the vision check numbers only the storyboard stills: look the timestamp up in that same list (not in all stills)
    const board = stills.filter(s => s.storyboard);
    try { const vq = await director.visionQA(board.map(s => s.file)); for (const i of vq.issues) { const st = board[i.still]; qa.issues.push({ level: i.severity, rule: i.rule, msg: `Scène ${st ? st.beat + 1 : i.still + 1}: ${i.problem}`, t: st?.t }); } } catch (e: any) { qa.issues.push({ level: 'info', rule: 'vision', msg: 'Vision-check overgeslagen: ' + e.message }); }
    Object.assign(qa, scoreOf(qa.issues));  // vision findings count in the score and summary too
    const prev = P<any>(v.qa_json, {});
    const credits = Math.max(1, Math.ceil((v.duration || 30) / 60)) * 2 + Math.max(0, (job.formats || ['16:9']).length - 1);
    const blocking = qa.issues.some(i => i.level === 'error');
    setStep(id, { status: blocking ? 'needs_look' : 'review', step: blocking ? 'QA vond een blokkerend punt' : 'Wacht op review', progress: 1, qa_json: J({ ...prev, ...qa }), credits });
    event(org.id, 'video', id, blocking ? 'needs_look' : 'ready_for_review', { score: qa.score, summary: qa.summary });
    log('video', id, '→', blocking ? 'needs_look' : 'review', qa.summary);
  }
}

export async function stepProject(id: string) {
  const p = get('SELECT * FROM projects WHERE id = ?', id); if (!p) return;
  const org = get('SELECT * FROM orgs WHERE id = ?', p.org_id)!;
  const brand = engine.readBrand(org.slug) || P(org.brand_json, null);
  const ctx = (P<any>(org.onboarding_json, null) || {}).context || null;
  const brief = P<any>(p.brief_json, {});
  if (p.status === 'brief') {
    const concept = await director.studioConcept(brief, ctx, brand);
    update('projects', id, { status: 'concept', concept_json: J(concept), updated_at: now() });
    event(org.id, 'project', id, 'concept_ready', { title: concept.title });
  } else if (p.status === 'scripting') {
    const concept = P<any>(p.concept_json, null);
    const script = await director.studioScript(brief, concept, ctx);
    update('projects', id, { status: 'script_review', script_json: J(script), updated_at: now() });
    event(org.id, 'project', id, 'script_ready', { lines: script.lines.length });
  } else if (p.status === 'beating') {
    const concept = P<any>(p.concept_json, null), script = P<any>(p.script_json, null);
    const beats = await director.studioBeats(concept, script);
    update('projects', id, { status: 'beats', beats_json: J(beats), updated_at: now() });
    event(org.id, 'project', id, 'beats_ready', { beats: beats.beats.length });
  }
}

export const dataDir = () => DATA_DIR;
