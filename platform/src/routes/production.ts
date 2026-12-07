// Templates, voices, factory sources, videos (review/approve), studio projects (phases), comments, output files.
import { Hono } from 'hono';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { all, get, insert, update, run, id, now, J, P, event } from '../db.ts';
import { requireUser, orgAccess } from '../auth.ts';
import { templates, sampleJob, readBrand, outputsFor, jobPath, SIZES } from '../engine.ts';
import { env, OUT, ROOT } from '../config.ts';

export const prod = new Hono();
prod.use('*', requireUser);

const org = (c: any, idOrSlug: string) => { const o = get('SELECT * FROM orgs WHERE id = ? OR slug = ?', idOrSlug, idOrSlug); return o && orgAccess(c, o.id) ? o : null; };
const HOUSE_VOICES = [
  { voice_id: 'h6uBOiAjLKklte8hdYio', name: 'Roland', note: 'Heldere educatieve verteller (NL) — huisstem, nieuws', labels: { gender: 'male', accent: 'dutch' } },
  { voice_id: 'YUdpWWny7k5yb4QCeweX', name: 'Ruth', note: 'Warm en dynamisch (NL) — e-learning', labels: { gender: 'female', accent: 'dutch' } },
  { voice_id: '7qdUFMklKPaaAVMsBTBt', name: 'Roos', note: 'Professioneel (NL) — vacatures', labels: { gender: 'female', accent: 'dutch' } },
];

prod.get('/templates', c => c.json(templates().map(t => ({ ...t, sample: t.sampleJob && sampleJob(t.id) ? { script: sampleJob(t.id).script, data: Object.keys(sampleJob(t.id).data) } : null }))));

prod.get('/voices', async c => {
  if (!env.elevenKey) return c.json({ source: 'house', voices: HOUSE_VOICES });
  try {
    const r = await fetch('https://api.elevenlabs.io/v2/voices?page_size=60', { headers: { 'xi-api-key': env.elevenKey } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j: any = await r.json();
    const voices = (j.voices || []).map((v: any) => ({ voice_id: v.voice_id, name: v.name, note: [v.labels?.accent, v.labels?.gender, v.labels?.use_case || v.labels?.description].filter(Boolean).join(' · '), labels: v.labels || {}, preview_url: v.preview_url }));
    return c.json({ source: 'elevenlabs', voices: [...HOUSE_VOICES.map(h => ({ ...h, preview_url: voices.find((v: any) => v.voice_id === h.voice_id)?.preview_url })), ...voices.filter((v: any) => !HOUSE_VOICES.some(h => h.voice_id === v.voice_id))] });
  } catch (e: any) { return c.json({ source: 'house', voices: HOUSE_VOICES, warning: 'ElevenLabs niet bereikbaar: ' + e.message }); }
});

// ---------- sources (FAiCTORY) ----------
const KIND_TEMPLATE: Record<string, string> = { careers: 'vacancy-journey', news: 'news-map', elearning: 'elearn-scenario', listings: 'listing-walkthrough', faq: 'geo-answer' };
prod.get('/orgs/:id/sources', c => { const o = org(c, c.req.param('id')); if (!o) return c.json({ error: 'Niet gevonden' }, 404); return c.json(all('SELECT * FROM sources WHERE org_id = ? ORDER BY created_at', o.id).map(s => ({ ...s, formats: P(s.formats_json, ['16:9']) }))); });
prod.post('/orgs/:id/sources', async c => {
  const o = org(c, c.req.param('id')); if (!o) return c.json({ error: 'Niet gevonden' }, 404);
  if (!c.get('can').produce && c.get('user').role !== 'client_admin') return c.json({ error: 'Geen rechten' }, 403);
  const b = await c.req.json().catch(() => ({}));
  const template = b.template || KIND_TEMPLATE[b.kind]; const t = templates().find(x => x.id === template);
  if (!t) return c.json({ error: 'Onbekende template' }, 400);
  if (t.status === 'planned') return c.json({ error: `${t.label} is nog niet gebouwd (gepland). Kies vacature, nieuws of e-learning.` }, 400);
  const s = insert('sources', { id: id('src'), org_id: o.id, kind: b.kind || t.type, url: b.url || null, template, label: b.label || t.label, enabled: 1, daily_cap: b.daily_cap ?? 3, formats_json: J(b.formats || t.formats.slice(0, 2)), created_at: now() });
  event(o.id, 'source', s.id, 'connected', { kind: s.kind, url: s.url }, c.get('user').id);
  return c.json(s);
});
prod.patch('/sources/:id', async c => { const s = get('SELECT * FROM sources WHERE id = ?', c.req.param('id')); if (!s || !orgAccess(c, s.org_id)) return c.json({ error: 'Niet gevonden' }, 404); const b = await c.req.json().catch(() => ({})); const patch: any = {}; for (const k of ['url', 'label', 'enabled', 'daily_cap']) if (k in b) patch[k] = b[k]; if (b.formats) patch.formats_json = J(b.formats); update('sources', s.id, patch); return c.json({ ok: true }); });
prod.delete('/sources/:id', c => { const s = get('SELECT * FROM sources WHERE id = ?', c.req.param('id')); if (!s || !orgAccess(c, s.org_id)) return c.json({ error: 'Niet gevonden' }, 404); run('DELETE FROM sources WHERE id = ?', s.id); return c.json({ ok: true }); });
// make one video from this source now (a specific URL/text, or the source URL itself)
prod.post('/sources/:id/run', async c => {
  const s = get('SELECT * FROM sources WHERE id = ?', c.req.param('id')); if (!s || !orgAccess(c, s.org_id)) return c.json({ error: 'Niet gevonden' }, 404);
  const b = await c.req.json().catch(() => ({}));
  const v = createVideo(c, s.org_id, { template: s.template, source_id: s.id, source_url: b.url || s.url, source_text: b.text, title: b.title, formats: P(s.formats_json, ['16:9']) });
  run('UPDATE sources SET last_checked = ? WHERE id = ?', now(), s.id);
  return c.json(v);
});

// ---------- videos ----------
function createVideo(c: any, orgId: string, b: any, product = 'factory', projectId: string | null = null) {
  const t = templates().find(x => x.id === b.template); if (!t) throw new Error('Onbekende template');
  const title = b.title || `${t.label} · ${new Date().toLocaleDateString('nl-NL')}`;
  const o = get('SELECT * FROM orgs WHERE id = ?', orgId)!;
  const v = insert('videos', { id: id('vid'), org_id: orgId, product, project_id: projectId, source_id: b.source_id || null, template: t.id, title, source_url: b.source_url || null, source_text: b.source_text || null,
    status: 'queued', step: 'In de wachtrij', progress: 0, job_id: b.job_id || null, job_json: b.job ? J(b.job) : null, formats_json: J(b.formats || t.formats.slice(0, 1)), created_at: now(), updated_at: now() });
  event(orgId, 'video', v.id, 'created', { template: t.id, title, by: c.get('user').email, client: o.name }, c.get('user').id);
  return v;
}
// Still URLs carry a version from the file itself (mtime + size): a re-render under the same job id writes the same
// paths, so a version from the stills list alone would let the browser keep showing old frames of some timestamps.
const fileStamp = (f: string) => { try { const s = fs.statSync(f); return `${Math.round(s.mtimeMs)}-${s.size}`; } catch { return '0'; } };
export const stillUrl = (v: any, i: number) => {
  const s = P<any[]>(v.stills_json, [])[i];
  const ver = crypto.createHash('sha1').update(String(s?.file || '') + '|' + (s?.file ? fileStamp(s.file) : '')).digest('hex').slice(0, 10);
  return `/api/videos/${v.id}/still/${i}?v=${ver}`;
};
// A video edited in the platform gets its own job id (<client>-<video>). Imported videos share the id of a repo job
// (e.g. jobs/coolblue-teamlead-v3.json, a template sample): rendering an edit under that id would overwrite the sample
// and pick up the old mp4 of the unedited job as if it were the new one.
export function ownJob(v: any, job: any) {
  const o = get('SELECT slug FROM orgs WHERE id = ?', v.org_id);
  const mine = `${o?.slug || 'video'}-${String(v.id).replace(/^vid_/, '')}`;
  return job.id === mine ? job : { ...job, id: mine };
}
const videoOut = (v: any, full = false) => {
  const stills = P<any[]>(v.stills_json, []).map((s, i) => ({ t: s.t, beat: s.beat, storyboard: !!s.storyboard, url: stillUrl(v, i) }));
  const fileUrl = (name: string) => `/api/videos/${v.id}/file/${name}?v=${crypto.createHash('sha1').update(fileStamp(path.join(OUT, path.basename(name)))).digest('hex').slice(0, 10)}`;
  const outputs = P<any[]>(v.outputs_json, []).map(o => ({ format: o.format, mp4: fileUrl(o.mp4), srt: o.srt ? fileUrl(o.srt) : null, json: o.json ? fileUrl(o.json) : null }));
  const base = { id: v.id, org_id: v.org_id, product: v.product, project_id: v.project_id, template: v.template, title: v.title, status: v.status, step: v.step, progress: v.progress, error: v.error, duration: v.duration, credits: v.credits, formats: P(v.formats_json, []), created_at: v.created_at, updated_at: v.updated_at, delivered_at: v.delivered_at, source_url: v.source_url,
    poster: stills.find(s => s.storyboard && s.beat === 0)?.url || stills[0]?.url || null, outputs, hasVideo: outputs.length > 0 };
  if (!full) return base;
  return { ...base, stills, job: P(v.job_json, null), probe: P(v.probe_json, null), qa: P(v.qa_json, null), source_text: v.source_text, job_id: v.job_id,
    comments: all('SELECT * FROM comments WHERE video_id = ? ORDER BY created_at', v.id), events: all('SELECT * FROM events WHERE entity = ? AND entity_id = ? ORDER BY created_at DESC LIMIT 30', 'video', v.id).map(e => ({ ...e, data: P(e.data_json, null) })) };
};
prod.get('/orgs/:id/videos', c => { const o = org(c, c.req.param('id')); if (!o) return c.json({ error: 'Niet gevonden' }, 404); return c.json(all('SELECT * FROM videos WHERE org_id = ? AND hidden = 0 ORDER BY created_at DESC', o.id).map(v => videoOut(v))); });
prod.post('/orgs/:id/videos', async c => {
  const o = org(c, c.req.param('id')); if (!o) return c.json({ error: 'Niet gevonden' }, 404);
  if (!c.get('can').produce && !['client_admin', 'client_approver'].includes(c.get('user').role)) return c.json({ error: 'Geen rechten' }, 403);
  if (o.kind === 'client' && o.onboarding_status !== 'confirmed' && !c.get('can').agency) return c.json({ error: 'Eerst de onboarding afronden' }, 400);
  const b = await c.req.json().catch(() => ({}));
  if (!b.source_url && !b.source_text && !b.job) return c.json({ error: 'Geef een link of plak de brontekst' }, 400);
  try { return c.json(videoOut(createVideo(c, o.id, b))); } catch (e: any) { return c.json({ error: e.message }, 400); }
});
prod.get('/videos/:id', c => { const v = get('SELECT * FROM videos WHERE id = ?', c.req.param('id')); if (!v || !orgAccess(c, v.org_id)) return c.json({ error: 'Niet gevonden' }, 404); const out: any = videoOut(v, true);
  // the automatic QA (vision notes, truth table, score) is EVA's working tool: clients get the video, not the findings
  if (!c.get('can').agency) { delete out.qa; delete out.events; }
  return c.json(out); });
// EVA checked a video QA held back (needs_look) or processed a change, and hands it to the client for review
prod.post('/videos/:id/release', async c => {
  const v = get('SELECT * FROM videos WHERE id = ?', c.req.param('id')); if (!v || !orgAccess(c, v.org_id)) return c.json({ error: 'Niet gevonden' }, 404);
  if (!c.get('can').agency || !c.get('can').produce) return c.json({ error: 'Alleen het EVA-team geeft vrij' }, 403);
  if (!['needs_look', 'changes'].includes(v.status)) return c.json({ error: `Vrijgeven kan niet in status ${v.status}` }, 400);
  if (!v.job_json || !P<any[]>(v.stills_json, []).length) return c.json({ error: 'Er is nog geen video om vrij te geven: de bron paste niet op de template. Kies een andere template of verberg deze aanvraag.' }, 409);
  const b = await c.req.json().catch(() => ({}));
  update('videos', v.id, { status: 'review', step: 'Wacht op review', error: null, updated_at: now() });
  event(v.org_id, 'video', v.id, 'ready_for_review', { by: c.get('user').email, released: true, note: b.note || null }, c.get('user').id);
  return c.json({ ok: true });
});
prod.post('/videos/:id/approve', c => {
  const v = get('SELECT * FROM videos WHERE id = ?', c.req.param('id')); if (!v || !orgAccess(c, v.org_id)) return c.json({ error: 'Niet gevonden' }, 404);
  if (!c.get('can').approve) return c.json({ error: 'Geen rechten' }, 403);
  if (!['review', 'changes', 'needs_look'].includes(v.status)) return c.json({ error: `Kan niet goedkeuren in status ${v.status}` }, 400);
  // a client approves only what EVA released for review; needs_look and changes are EVA's turn first
  if (!c.get('can').agency && v.status !== 'review') return c.json({ error: 'EVA kijkt deze versie nog na; je kunt goedkeuren zodra hij voor review klaarstaat.' }, 409);
  const delivered = P<any[]>(v.outputs_json, []).length > 0;
  update('videos', v.id, { status: delivered ? 'delivered' : 'approved', step: delivered ? 'Opgeleverd' : 'Goedgekeurd; wacht op de renderserver', delivered_at: delivered ? now() : null, updated_at: now() });
  run('UPDATE orgs SET credits_used = credits_used + ? WHERE id = ?', v.credits || 0, v.org_id);
  if (v.project_id) update('projects', v.project_id, { status: delivered ? 'delivered' : 'approved', updated_at: now() });
  event(v.org_id, 'video', v.id, 'approved', { by: c.get('user').email, credits: v.credits }, c.get('user').id);
  return c.json({ ok: true, status: delivered ? 'delivered' : 'approved' });
});
prod.post('/videos/:id/changes', async c => {
  const v = get('SELECT * FROM videos WHERE id = ?', c.req.param('id')); if (!v || !orgAccess(c, v.org_id)) return c.json({ error: 'Niet gevonden' }, 404);
  if (!c.get('can').approve) return c.json({ error: 'Geen rechten' }, 403);
  const b = await c.req.json().catch(() => ({})); if (!b.body) return c.json({ error: 'Schrijf wat er anders moet' }, 400);
  insert('comments', { id: id('cmt'), org_id: v.org_id, video_id: v.id, phase: 'review', user_id: c.get('user').id, author: c.get('user').name || c.get('user').email, t: b.t ?? null, beat: b.beat ?? null, body: b.body, created_at: now() });
  update('videos', v.id, { status: 'changes', step: 'Wijzigingen gevraagd', updated_at: now() });
  event(v.org_id, 'video', v.id, 'changes_requested', { by: c.get('user').email, body: String(b.body).slice(0, 200) }, c.get('user').id);
  return c.json({ ok: true });
});
// producer: send it back through production (from the director or just a new render)
prod.post('/videos/:id/retry', async c => {
  const v = get('SELECT * FROM videos WHERE id = ?', c.req.param('id')); if (!v || !orgAccess(c, v.org_id)) return c.json({ error: 'Niet gevonden' }, 404);
  if (!c.get('can').produce) return c.json({ error: 'Alleen het EVA-team' }, 403);
  const b = await c.req.json().catch(() => ({}));
  let fromDirector = b.from === 'director';
  if (b.template && b.template !== v.template) {
    const t = templates().find(x => x.id === b.template);
    if (!t || t.status === 'planned' || t.product === 'studio') return c.json({ error: 'Onbekende of nog niet gebouwde template' }, 400);
    update('videos', v.id, { template: t.id, title: v.title.replace(/^[^·]+·/, `${t.label} ·`) });
    fromDirector = true;
  }
  if (b.from === 'qa' && v.stills_json && v.job_json) {  // only the automatic checks again, on the stills and files already made
    update('videos', v.id, { status: 'qa', step: 'Automatische QA (opnieuw)', error: null, progress: .9, updated_at: now() });
    event(v.org_id, 'video', v.id, 'retried', { from: 'qa' }, c.get('user').id);
    return c.json({ ok: true });
  }
  update('videos', v.id, { status: 'queued', step: fromDirector ? 'Opnieuw naar de director' : 'Opnieuw renderen', error: null, progress: 0, attempts: (v.attempts || 0) + 1, job_json: fromDirector ? null : v.job_json, updated_at: now() });
  event(v.org_id, 'video', v.id, 'retried', { from: fromDirector ? 'director' : b.from || 'render', template: b.template || undefined }, c.get('user').id);
  return c.json({ ok: true });
});
// producer edits the job (data/script/formats) → re-render
prod.patch('/videos/:id/job', async c => {
  const v = get('SELECT * FROM videos WHERE id = ?', c.req.param('id')); if (!v || !orgAccess(c, v.org_id)) return c.json({ error: 'Niet gevonden' }, 404);
  if (!c.get('can').produce) return c.json({ error: 'Alleen het EVA-team' }, 403);
  const b = await c.req.json().catch(() => ({}));
  const job = P<any>(v.job_json, null); if (!job) return c.json({ error: 'Nog geen job' }, 400);
  if (b.data) job.data = { ...job.data, ...b.data }; if (b.script) job.script = b.script; if (b.formats) job.formats = b.formats; if (b.voice !== undefined) job.voice = b.voice;
  const own = b.render === false ? job : ownJob(v, job);
  update('videos', v.id, { job_json: J(own), job_id: own.id || v.job_id, outputs_json: b.render === false ? v.outputs_json : J([]), formats_json: J(job.formats || ['16:9']), status: b.render === false ? v.status : 'queued', step: 'Job aangepast; opnieuw renderen', progress: 0, title: b.title || v.title, updated_at: now() });
  event(v.org_id, 'video', v.id, 'job_edited', Object.keys(b), c.get('user').id);
  return c.json({ ok: true });
});
prod.post('/videos/:id/hide', c => { const v = get('SELECT * FROM videos WHERE id = ?', c.req.param('id')); if (!v || !orgAccess(c, v.org_id) || !c.get('can').produce) return c.json({ error: 'Niet gevonden' }, 404); update('videos', v.id, { hidden: 1 }); return c.json({ ok: true }); });

// files: mp4/srt/json from out/, stills from out/stills_<job>/
const serveFile = (p: string, mime: string, download = false) => {
  if (!fs.existsSync(p)) return new Response('Niet gevonden', { status: 404 });
  const st = fs.statSync(p);
  // small files (stills, srt, json) as a buffer; mp4 as a proper web stream. Passing a Node stream straight into Response
  // crashed the whole server ("ReadableStream is already closed") when a download finished or was cut off.
  const body = st.size < 8 * 1024 * 1024 ? fs.readFileSync(p) : Readable.toWeb(fs.createReadStream(p)) as any;
  return new Response(body, { headers: { 'content-type': mime, 'content-length': String(st.size), 'cache-control': 'private, max-age=600', ...(download ? { 'content-disposition': `attachment; filename="${path.basename(p)}"` } : {}) } });
};
prod.get('/videos/:id/file/:name', c => {
  const v = get('SELECT * FROM videos WHERE id = ?', c.req.param('id')); if (!v || !orgAccess(c, v.org_id)) return c.json({ error: 'Niet gevonden' }, 404);
  const name = path.basename(c.req.param('name')); if (!name.startsWith(v.job_id + '_')) return c.json({ error: 'Niet van deze video' }, 403);
  const mime = name.endsWith('.mp4') ? 'video/mp4' : name.endsWith('.srt') ? 'text/plain; charset=utf-8' : 'application/json';
  return serveFile(path.join(OUT, name), mime, c.req.query('download') === '1');
});
prod.get('/videos/:id/still/:i', c => {
  const v = get('SELECT * FROM videos WHERE id = ?', c.req.param('id')); if (!v || !orgAccess(c, v.org_id)) return c.json({ error: 'Niet gevonden' }, 404);
  const s = P<any[]>(v.stills_json, [])[+c.req.param('i')]; if (!s) return c.json({ error: 'Geen still' }, 404);
  return serveFile(s.file, 'image/png');
});

// ---------- studio projects ----------
const PHASES = ['brief', 'concept', 'scripting', 'script_review', 'beating', 'beats', 'storyboard_review', 'production', 'review', 'approved', 'delivered', 'needs_look'];
const projOut = (p: any, full = false) => {
  const v = p.video_id ? get('SELECT * FROM videos WHERE id = ?', p.video_id) : null;
  const base = { id: p.id, org_id: p.org_id, title: p.title, tier: p.tier, status: p.status, created_at: p.created_at, updated_at: p.updated_at, video: v ? videoOut(v, full) : null, brief: P(p.brief_json, null) };
  if (!full) return base;
  return { ...base, concept: P(p.concept_json, null), script: P(p.script_json, null), beats: P(p.beats_json, null), storyboard: P(p.storyboard_json, null),
    comments: all('SELECT * FROM comments WHERE project_id = ? ORDER BY created_at', p.id), events: all('SELECT * FROM events WHERE entity = ? AND entity_id = ? ORDER BY created_at DESC LIMIT 30', 'project', p.id).map(e => ({ ...e, data: P(e.data_json, null) })),
    jobsAvailable: fs.readdirSync(path.join(ROOT, 'jobs')).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, '')) };
};
prod.get('/orgs/:id/projects', c => { const o = org(c, c.req.param('id')); if (!o) return c.json({ error: 'Niet gevonden' }, 404); return c.json(all('SELECT * FROM projects WHERE org_id = ? ORDER BY created_at DESC', o.id).map(p => projOut(p))); });
prod.post('/orgs/:id/projects', async c => {
  const o = org(c, c.req.param('id')); if (!o) return c.json({ error: 'Niet gevonden' }, 404);
  if (!c.get('can').produce && c.get('user').role !== 'client_admin') return c.json({ error: 'Geen rechten' }, 403);
  const b = await c.req.json().catch(() => ({}));
  if (!b.title || !b.goal) return c.json({ error: 'Titel en doel zijn nodig' }, 400);
  const p = insert('projects', { id: id('prj'), org_id: o.id, title: b.title, tier: b.tier || o.plan || 'brons', status: 'brief', brief_json: J({ title: b.title, goal: b.goal, audience: b.audience || '', message: b.message || '', mustInclude: b.mustInclude || '', mustAvoid: b.mustAvoid || '', tone: b.tone || '', length: +(b.length || 75), cta: b.cta || '', material: b.material || '', references: b.references || '', notes: '' }), created_at: now(), updated_at: now() });
  event(o.id, 'project', p.id, 'created', { title: p.title, by: c.get('user').email }, c.get('user').id);
  return c.json(projOut(p));
});
prod.get('/projects/:id', c => { const p = get('SELECT * FROM projects WHERE id = ?', c.req.param('id')); if (!p || !orgAccess(c, p.org_id)) return c.json({ error: 'Niet gevonden' }, 404); return c.json(projOut(p, true)); });
prod.patch('/projects/:id', async c => {
  const p = get('SELECT * FROM projects WHERE id = ?', c.req.param('id')); if (!p || !orgAccess(c, p.org_id)) return c.json({ error: 'Niet gevonden' }, 404);
  if (!c.get('can').produce) return c.json({ error: 'Alleen het EVA-team bewerkt concept, script en beats' }, 403);
  const b = await c.req.json().catch(() => ({})); const patch: any = { updated_at: now() };
  for (const [k, col] of [['brief', 'brief_json'], ['concept', 'concept_json'], ['script', 'script_json'], ['beats', 'beats_json'], ['storyboard', 'storyboard_json']] as const) if (b[k]) patch[col] = J(b[k]);
  if (b.title) patch.title = b.title; if (b.tier) patch.tier = b.tier;
  if (b.status && PHASES.includes(b.status)) patch.status = b.status;
  update('projects', p.id, patch);
  event(p.org_id, 'project', p.id, 'edited', Object.keys(b), c.get('user').id);
  return c.json(projOut(get('SELECT * FROM projects WHERE id = ?', p.id), true));
});
// approve the current phase → next phase (engine phases run in the worker)
const NEXT: Record<string, string> = { concept: 'scripting', script_review: 'beating', beats: 'storyboard_review', storyboard_review: 'production', review: 'approved' };
prod.post('/projects/:id/approve', c => {
  const p = get('SELECT * FROM projects WHERE id = ?', c.req.param('id')); if (!p || !orgAccess(c, p.org_id)) return c.json({ error: 'Niet gevonden' }, 404);
  const can = c.get('can'); const agencyOnly = ['beats'];
  if (!can.approve || (agencyOnly.includes(p.status) && !can.produce)) return c.json({ error: 'Geen rechten voor deze stap' }, 403);
  const next = NEXT[p.status]; if (!next) return c.json({ error: `Niets goed te keuren in fase ${p.status}` }, 400);
  update('projects', p.id, { status: next, updated_at: now() });
  if (next === 'approved' && p.video_id) { const v = get('SELECT * FROM videos WHERE id = ?', p.video_id); if (v && ['review', 'changes'].includes(v.status)) { const delivered = P<any[]>(v.outputs_json, []).length > 0; update('videos', v.id, { status: delivered ? 'delivered' : 'approved', delivered_at: delivered ? now() : null, updated_at: now() }); run('UPDATE orgs SET credits_used = credits_used + ? WHERE id = ?', v.credits || 0, v.org_id); if (delivered) update('projects', p.id, { status: 'delivered' }); } }
  event(p.org_id, 'project', p.id, 'phase_approved', { from: p.status, to: next, by: c.get('user').email }, c.get('user').id);
  return c.json({ ok: true, status: next });
});
const BACK: Record<string, string> = { concept: 'brief', script_review: 'scripting', beats: 'beating', storyboard_review: 'beats', review: 'production' };
prod.post('/projects/:id/changes', async c => {
  const p = get('SELECT * FROM projects WHERE id = ?', c.req.param('id')); if (!p || !orgAccess(c, p.org_id)) return c.json({ error: 'Niet gevonden' }, 404);
  if (!c.get('can').approve) return c.json({ error: 'Geen rechten' }, 403);
  const b = await c.req.json().catch(() => ({})); if (!b.body) return c.json({ error: 'Schrijf wat er anders moet' }, 400);
  insert('comments', { id: id('cmt'), org_id: p.org_id, project_id: p.id, phase: p.status, user_id: c.get('user').id, author: c.get('user').name || c.get('user').email, body: b.body, created_at: now() });
  const back = BACK[p.status]; const patch: any = { updated_at: now() };
  if (back === 'brief') { const brief = P<any>(p.brief_json, {}); brief.notes = `${brief.notes || ''}\nFeedback op het concept: ${b.body}`.trim(); patch.brief_json = J(brief); }
  // a client change goes to the manager (needs_look), never straight back to the AI over the manager's work
  patch.status = c.get('can').agency && back ? back : 'needs_look';
  update('projects', p.id, patch);
  event(p.org_id, 'project', p.id, 'changes_requested', { phase: p.status, body: String(b.body).slice(0, 200) }, c.get('user').id);
  return c.json({ ok: true, status: patch.status });
});
// producer attaches the engine job (template + job file built in Claude Code) → the render pipeline takes over
prod.post('/projects/:id/attach', async c => {
  const p = get('SELECT * FROM projects WHERE id = ?', c.req.param('id')); if (!p || !orgAccess(c, p.org_id)) return c.json({ error: 'Niet gevonden' }, 404);
  if (!c.get('can').produce) return c.json({ error: 'Alleen het EVA-team' }, 403);
  const b = await c.req.json().catch(() => ({}));
  let job: any = null;
  if (b.job_id) { const f = jobPath(path.basename(b.job_id)); if (!fs.existsSync(f)) return c.json({ error: `jobs/${b.job_id}.json bestaat niet` }, 400); job = JSON.parse(fs.readFileSync(f, 'utf8')); }
  const template = job?.template || b.template; if (!template) return c.json({ error: 'Template of job_id nodig' }, 400);
  try {
    const v = createVideo(c, p.org_id, { template, title: p.title, job, job_id: job?.id, formats: job?.formats || b.formats || ['16:9'], source_text: job ? null : (P<any>(p.brief_json, {}).material || P<any>(p.brief_json, {}).message) }, 'studio', p.id);
    update('projects', p.id, { video_id: v.id, status: 'production', updated_at: now() });
    return c.json({ ok: true, video: videoOut(v) });
  } catch (e: any) { return c.json({ error: e.message }, 400); }
});

// ---------- comments ----------
prod.post('/comments', async c => {
  const b = await c.req.json().catch(() => ({}));
  const parent = b.video_id ? get('SELECT org_id FROM videos WHERE id = ?', b.video_id) : b.project_id ? get('SELECT org_id FROM projects WHERE id = ?', b.project_id) : null;
  if (!parent || !orgAccess(c, parent.org_id)) return c.json({ error: 'Niet gevonden' }, 404);
  if (!String(b.body || '').trim()) return c.json({ error: 'Leeg' }, 400);
  const cm = insert('comments', { id: id('cmt'), org_id: parent.org_id, video_id: b.video_id || null, project_id: b.project_id || null, phase: b.phase || null, user_id: c.get('user').id, author: c.get('user').name || c.get('user').email, t: b.t ?? null, beat: b.beat ?? null, body: String(b.body).trim(), created_at: now() });
  event(parent.org_id, b.video_id ? 'video' : 'project', b.video_id || b.project_id, 'comment', { t: b.t, body: String(b.body).slice(0, 160) }, c.get('user').id);
  return c.json(cm);
});
prod.post('/comments/:id/resolve', c => { const cm = get('SELECT * FROM comments WHERE id = ?', c.req.param('id')); if (!cm || !orgAccess(c, cm.org_id)) return c.json({ error: 'Niet gevonden' }, 404); update('comments', cm.id, { resolved: cm.resolved ? 0 : 1 }); return c.json({ ok: true }); });

// projects whose video reached review follow it
export function syncProjects() {
  for (const p of all(`SELECT p.id, p.status, v.status AS vs FROM projects p JOIN videos v ON v.id = p.video_id WHERE p.status = 'production'`)) {
    if (p.vs === 'review') update('projects', p.id, { status: 'review', updated_at: now() });
    if (['needs_look', 'failed'].includes(p.vs)) update('projects', p.id, { status: 'needs_look', updated_at: now() });
  }
}
void SIZES; void readBrand; void outputsFor;
