// Feedback → work, owners only (can.feedback). Two ways to process a review comment:
//   1. Rule: the director drafts a rule from the comment, the owner edits it and switches it on; active rules are read by
//      the director on every next video (src/rules.ts) and exported to docs/RULES.md with `npm run cli rules:export`.
//   2. Fix: the director proposes a revised job (data + script) from the open comments on a video; the owner edits and
//      applies it. The previous job is kept as a version, the video re-renders and goes through QA and review again.
// Note: requireOwner is set per route. A `use('*')` here would also run for every other /api route (Hono flattens sub-apps).
import { Hono } from 'hono';
import { all, get, insert, update, run, id, now, J, P, event } from '../db.ts';
import { requireUser, requireOwner, requireAgency } from '../auth.ts';
import { draftRule, reviseJob, promptScene, type FeedbackComment } from '../director.ts';
import { ownJob, stillUrl } from './production.ts';
import { SECTIONS, listRules, ruleById, usedNumbers, nextNumber, readRulesMd } from '../rules.ts';
import { buildScenes, changedScenes, invisibleChanges, sceneOf, lines, guardPatch, replaced, echoes } from '../scenes.ts';
import * as engine from '../engine.ts';
import type { FieldMap } from '../engine.ts';
import { OUT } from '../config.ts';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const isBusyStatus = (s: string) => ['queued', 'directing', 'rendering', 'qa'].includes(s);

export const feedback = new Hono();
feedback.use('*', requireUser);

const cmtOut = (c: any): FeedbackComment => ({ id: c.id, body: c.body, author: c.author, t: c.t, beat: c.beat, phase: c.phase });
const clean = (s: unknown, max = 2000) => String(s ?? '').trim().slice(0, max);

// ---------- inbox ----------
feedback.get('/feedback', requireOwner, c => {
  const open = all(`SELECT cm.*, o.name AS client, o.slug, v.title AS video_title, v.status AS video_status, v.template, p.title AS project_title, p.status AS project_status
    FROM comments cm JOIN orgs o ON o.id = cm.org_id LEFT JOIN videos v ON v.id = cm.video_id LEFT JOIN projects p ON p.id = cm.project_id
    WHERE cm.resolved = 0 ORDER BY cm.created_at DESC LIMIT 200`);
  const counts = { open: open.length, draft: get<any>(`SELECT count(*) n FROM rules WHERE status = 'draft'`)?.n || 0, active: get<any>(`SELECT count(*) n FROM rules WHERE status = 'active'`)?.n || 0 };
  return c.json({ open, counts });
});

// ---------- rules ----------
feedback.get('/rules', requireAgency, c => c.json({ rules: listRules(c.req.query('status') || undefined), sections: SECTIONS, canEdit: c.get('can').feedback }));

feedback.post('/comments/:id/rule-draft', requireOwner, async c => {
  const cm = get('SELECT * FROM comments WHERE id = ?', c.req.param('id')); if (!cm) return c.json({ error: 'Niet gevonden' }, 404);
  const o = get('SELECT name FROM orgs WHERE id = ?', cm.org_id);
  const v = cm.video_id ? get('SELECT title, template FROM videos WHERE id = ?', cm.video_id) : null;
  const p = cm.project_id ? get('SELECT title FROM projects WHERE id = ?', cm.project_id) : null;
  try { return c.json(await draftRule(cmtOut(cm), { client: o?.name, template: v?.template, title: v?.title || p?.title })); }
  catch (e: any) { return c.json({ error: e.message }, 502); }
});

function ruleFields(b: any) {
  const patch: Record<string, any> = {};
  if ('text' in b) { const t = clean(b.text, 1200); if (!t) throw new Error('De regel is leeg'); patch.text = t; }
  if ('section' in b) { if (!(SECTIONS as readonly string[]).includes(b.section)) throw new Error('Onbekende sectie'); patch.section = b.section; }
  if ('why' in b) patch.why = clean(b.why, 400) || null;
  if ('check_hint' in b) patch.check_hint = clean(b.check_hint, 400) || null;
  if ('needs_engine' in b) patch.needs_engine = b.needs_engine ? 1 : 0;
  return patch;
}
const activate = (ruleId: string, userId: string) => {
  const r = ruleById(ruleId)!;
  update('rules', ruleId, { status: 'active', n: r.n || nextNumber(readRulesMd(), usedNumbers()), approved_by: userId, activated_at: now(), updated_at: now() });
};

feedback.post('/rules', requireOwner, async c => {
  const b = await c.req.json().catch(() => ({}));
  let f: Record<string, any>;
  try { f = ruleFields({ section: 'Story', ...b }); if (!f.text) throw new Error('De regel is leeg'); } catch (e: any) { return c.json({ error: e.message }, 400); }
  const cm = b.source_comment_id ? get('SELECT * FROM comments WHERE id = ?', b.source_comment_id) : null;
  if (b.source_comment_id && !cm) return c.json({ error: 'Opmerking niet gevonden' }, 404);
  const u = c.get('user');
  const r = insert('rules', { id: id('rule'), n: null, ...f, status: 'draft', source_comment_id: cm?.id || null, source_org_id: cm?.org_id || null, created_by: u.id, created_at: now(), updated_at: now() });
  if (b.activate) activate(r.id, u.id);
  if (cm) update('comments', cm.id, { rule_id: r.id });
  event(cm?.org_id || u.org_id, 'rule', r.id, b.activate ? 'rule_activated' : 'rule_drafted', { text: f.text.slice(0, 160), from_comment: cm?.id || null, by: u.email }, u.id);
  return c.json(ruleById(r.id));
});

feedback.patch('/rules/:id', requireOwner, async c => {
  const r = ruleById(c.req.param('id')!); if (!r) return c.json({ error: 'Niet gevonden' }, 404);
  const b = await c.req.json().catch(() => ({}));
  try { const f = ruleFields(b); if (Object.keys(f).length) update('rules', r.id, { ...f, updated_at: now() }); } catch (e: any) { return c.json({ error: e.message }, 400); }
  event(c.get('user').org_id, 'rule', r.id, 'rule_edited', Object.keys(b), c.get('user').id);
  return c.json(ruleById(r.id));
});

feedback.post('/rules/:id/status', requireOwner, async c => {
  const r = ruleById(c.req.param('id')!); if (!r) return c.json({ error: 'Niet gevonden' }, 404);
  const { status } = await c.req.json().catch(() => ({}));
  if (!['draft', 'active', 'retired'].includes(status)) return c.json({ error: 'Onbekende status' }, 400);
  if (status === 'active') activate(r.id, c.get('user').id);
  else update('rules', r.id, { status, updated_at: now() });       // a retired rule keeps its number, so numbers are never reused
  event(c.get('user').org_id, 'rule', r.id, `rule_${status === 'active' ? 'activated' : status}`, { n: r.n, by: c.get('user').email }, c.get('user').id);
  return c.json(ruleById(r.id));
});

feedback.delete('/rules/:id', requireOwner, c => {
  const r = ruleById(c.req.param('id')!); if (!r) return c.json({ error: 'Niet gevonden' }, 404);
  if (r.status !== 'draft') return c.json({ error: 'Alleen concepten verwijder je; een actieve regel zet je op "vervallen".' }, 400);
  run('UPDATE comments SET rule_id = NULL WHERE rule_id = ?', r.id);
  run('DELETE FROM rules WHERE id = ?', r.id);
  return c.json({ ok: true });
});

// ---------- fixing a video from its comments ----------
const openComments = (videoId: string, ids?: string[]) => {
  const rows = all('SELECT * FROM comments WHERE video_id = ? AND resolved = 0 ORDER BY created_at', videoId);
  return ids?.length ? rows.filter(r => ids.includes(r.id)) : rows;
};

feedback.post('/videos/:id/revise', requireOwner, async c => {
  const v = get('SELECT * FROM videos WHERE id = ?', c.req.param('id')); if (!v) return c.json({ error: 'Niet gevonden' }, 404);
  const job = P<any>(v.job_json, null); if (!job) return c.json({ error: 'Deze video heeft nog geen job om aan te passen' }, 400);
  const b = await c.req.json().catch(() => ({}));
  const comments = openComments(v.id, Array.isArray(b.comment_ids) ? b.comment_ids : undefined);
  if (!comments.length) return c.json({ error: 'Geen open opmerkingen op deze video' }, 400);
  try {
    const fm = await fieldMapFor(v, job);
    const view = sceneView(v, job, fm);
    const cm = comments.map(x => ({ ...cmtOut(x), beat: sceneOf(fm.beats, x) }));
    const r = await reviseJob(job, v.title, cm, v.source_text || '', P(v.probe_json, null), sceneText(view, job), { fieldsIn: i => [...(view.scenes[i]?.fields || []), ...view.global], schemaData: engine.template(job.template)?.schema?.data || {} });
    const before = { title: v.title, data: job.data, script: lines(job.script) };
    const after = { title: r.title || v.title, data: r.data, script: r.script };
    return c.json({ before, after, changes: r.changes, warnings: r.warnings, comments, ...view, changed: changedScenes(fm, before, after), invisible: invisibleChanges(fm, before.data, after.data) });
  } catch (e: any) { return c.json({ error: e.message }, 502); }
});

// ---------- scenes: the video per beat, with the fields each scene draws ----------
// The field map comes from the engine (engine/still.html ?fieldmap=1, ≈2 s) and is cached per job content.
const FM = new Map<string, FieldMap>();
// the template code is part of the answer: a changed template.js gives a new key
const FM_VERSION_OF = (tid: string) => { try { return String(fs.statSync(path.join(engine.TEMPLATES_DIR, tid, 'template.js')).mtimeMs); } catch { return ''; } };
let FM_VERSION = '';
async function fieldMapFor(v: any, job: any): Promise<FieldMap> {
  FM_VERSION = FM_VERSION_OF(job.template);
  const key = crypto.createHash('sha1').update((v.job_json || '') + FM_VERSION).digest('hex');
  const hit = FM.get(key); if (hit) return hit;
  const tmp = engine.writeJob({ ...job, id: `${job.id}-fieldmap-${key.slice(0, 8)}` });
  try {
    const fm = await engine.fieldMap(tmp, (job.formats || ['16:9'])[0], Object.keys(engine.template(job.template)?.schema?.data || {}));
    if (FM.size > 200) FM.clear();
    FM.set(key, fm); return fm;
  } finally { fs.rmSync(tmp, { force: true }); }
}
function sceneView(v: any, job: any, fm: FieldMap) {
  const stills = P<any[]>(v.stills_json, []);
  const story = engine.template(job.template)?.schema?.story || null;
  const comments = all('SELECT * FROM comments WHERE video_id = ? ORDER BY created_at', v.id);
  return buildScenes(fm, job, story, comments, b => { let i = stills.findIndex(s => s.storyboard && s.beat === b); if (i < 0) i = stills.findIndex(s => s.beat === b); return i >= 0 ? stillUrl(v, i) : null; });
}
const sceneText = (view: ReturnType<typeof buildScenes>, job: any) => view.scenes.map(s =>
  `Scene ${s.i} (${s.t0.toFixed(1)}–${s.t1.toFixed(1)} s)${s.story ? ` ${s.story}` : ''}\n  draws fields: ${s.fields.join(', ') || '(none of its own)'}${s.line ? `\n  script line ${s.i}: ${JSON.stringify(s.line)}` : ''}${s.comments.filter(c => !c.resolved).length ? `\n  comments here: ${s.comments.filter(c => !c.resolved).map(c => `[${c.id}] ${c.body}`).join(' | ')}` : ''}`).join('\n')
  + (view.global.length ? `\nWhole video (every scene) draws: ${view.global.join(', ')}` : '') + (view.unused.length ? `\nNot drawn anywhere in this template (changing them does nothing): ${view.unused.join(', ')}` : '') + `\nCurrent data for reference: ${JSON.stringify(job.data).slice(0, 200)}…`;

// one instruction for one scene, applied to the owner's unsaved draft (data + script in the body); nothing is saved here
feedback.post('/videos/:id/scenes/:i/prompt', requireOwner, async c => {
  const v = get('SELECT * FROM videos WHERE id = ?', c.req.param('id')); if (!v) return c.json({ error: 'Niet gevonden' }, 404);
  const job = P<any>(v.job_json, null); if (!job) return c.json({ error: 'Nog geen job' }, 400);
  const b = await c.req.json().catch(() => ({}));
  const prompt = clean(b.prompt, 600); if (!prompt) return c.json({ error: 'Schrijf wat er anders moet in deze scène' }, 400);
  const data = b.data && typeof b.data === 'object' && !Array.isArray(b.data) ? { ...job.data, ...b.data } : job.data;
  const script = lines(Array.isArray(b.script) ? b.script : job.script);
  try {
    const fm = await fieldMapFor(v, job);
    const i = +c.req.param('i')!; if (!(i >= 0 && i < fm.beats.length)) return c.json({ error: 'Onbekende scène' }, 400);
    const t = engine.template(job.template); const schema = t?.schema?.data || {};
    const view = buildScenes(fm, { ...job, data, script }, t?.schema?.story || null, [], () => null);
    const s = view.scenes[i];
    const shared = Object.fromEntries(s.fields.map(k => [k, (fm.fields[k] || []).filter(x => x !== i)]));
    // names that recur across the video, so a scene edit stays consistent with the rest (compact: strings only)
    const names = Object.fromEntries(Object.entries(data).filter(([k, val]) => typeof val === 'string' && ((fm.fields[k] || []).length > 1 || view.global.includes(k))).slice(0, 12));
    const org = get('SELECT name FROM orgs WHERE id = ?', v.org_id);
    const r = await promptScene({ prompt, scene: i, story: s.story, t0: s.t0, t1: s.t1, fields: Object.fromEntries(s.fields.map(k => [k, data[k]])), shared, schema,
      line: s.line, prev: view.lineMode && i > 0 ? script[i - 1].caption : null, next: view.lineMode && i < script.length - 1 ? script[i + 1].caption : null,
      context: { title: v.title, brand: org?.name, template: job.template, names }, source: v.source_text || '' });
    const g = guardPatch({ fields: r.fields, line: view.lineMode ? r.line : null }, { allowed: s.fields, current: data, schema, shared, source: v.source_text || '', known: JSON.stringify(job.data) + JSON.stringify(job.script) });
    // consistency: the wording this edit replaced, wherever else it still appears
    const swaps = [...Object.entries(g.fields).map(([k, val]) => replaced(data[k], val)), ...(g.line ? [replaced(s.line?.caption || '', g.line.caption)] : [])].filter(Boolean) as { from: string; to: string }[];
    const after = { ...data, ...g.fields };
    const echo = echoes(swaps, after, g.line ? script.map((l, j) => j === i ? g.line! : l) : script, fm, { fields: Object.keys(g.fields), line: g.line ? i : null });   // only skip this scene's line when the edit already rewrote it
    event(v.org_id, 'video', v.id, 'scene_prompt', { scene: i + 1, by: r.by, model: r.usage?.model || null, tokens: r.usage ? r.usage.input + r.usage.output + r.usage.cacheRead : 0, cost: +r.cost.toFixed(5), prompt: prompt.slice(0, 120) }, c.get('user').id);
    return c.json({ ...g, how: r.how, outOfScope: r.outOfScope, echoes: echo, by: r.by, cost: r.cost, model: r.usage?.model || null });
  } catch (e: any) { return c.json({ error: e.message }, 502); }
});

feedback.get('/videos/:id/scenes', requireOwner, async c => {
  const v = get('SELECT * FROM videos WHERE id = ?', c.req.param('id')); if (!v) return c.json({ error: 'Niet gevonden' }, 404);
  const job = P<any>(v.job_json, null); if (!job) return c.json({ error: 'Deze video heeft nog geen job' }, 400);
  try { const fm = await fieldMapFor(v, job); return c.json({ before: { title: v.title, data: job.data, script: lines(job.script) }, ...sceneView(v, job, fm) }); }
  catch (e: any) { return c.json({ error: 'Scènes niet te bepalen: ' + e.message }, 502); }
});

// preview: stills of only the scenes an edit changes, from a temporary job; nothing is saved on the video
const PREVIEWS = new Map<string, { dir: string; video_id: string; files: Record<number, string>; at: number }>();
const PREVIEW_ROOT = path.join(OUT, 'previews');
function sweepPreviews() {
  for (const [k, p] of PREVIEWS) if (Date.now() - p.at > 3600_000) { fs.rmSync(p.dir, { recursive: true, force: true }); PREVIEWS.delete(k); }
}
feedback.post('/videos/:id/preview', requireOwner, async c => {
  const v = get('SELECT * FROM videos WHERE id = ?', c.req.param('id')); if (!v) return c.json({ error: 'Niet gevonden' }, 404);
  const job = P<any>(v.job_json, null); if (!job) return c.json({ error: 'Nog geen job' }, 400);
  const b = await c.req.json().catch(() => ({}));
  if (b.data && (typeof b.data !== 'object' || Array.isArray(b.data))) return c.json({ error: 'Data moet een object zijn' }, 400);
  const after = { data: b.data ? { ...job.data, ...b.data, ...('beats' in (job.data || {}) ? { beats: job.data.beats } : {}) } : job.data, script: Array.isArray(b.script) ? b.script : job.script };
  try {
    const fm = await fieldMapFor(v, job);
    const changed = changedScenes(fm, { data: job.data, script: job.script }, after);
    const invisible = invisibleChanges(fm, job.data, after.data);
    if (!changed.length) return c.json({ changed, invisible, stills: {} });
    sweepPreviews();
    const token = crypto.randomBytes(9).toString('base64url');
    const dir = path.join(PREVIEW_ROOT, token);
    const tmp = engine.writeJob({ ...job, id: `${job.id}-preview-${token}`, data: after.data, script: after.script });
    try {
      const fmt = (job.formats || ['16:9'])[0];
      const probe = await engine.probe(tmp, fmt);
      const times = engine.storyboardTimes(probe);
      const made = await engine.stills(tmp, changed.map(i => times[i]).filter(t => t != null), dir, fmt);
      const files: Record<number, string> = {};
      for (const i of changed) { const m = made.find(x => x.t === times[i]); if (m) files[i] = m.file; }
      PREVIEWS.set(token, { dir, video_id: v.id, files, at: Date.now() });
      return c.json({ changed, invisible, stills: Object.fromEntries(Object.keys(files).map(i => [i, `/api/previews/${token}/${i}`])) });
    } finally { fs.rmSync(tmp, { force: true }); }
  } catch (e: any) { return c.json({ error: 'Voorbeeld mislukt: ' + e.message }, 502); }
});
feedback.get('/previews/:token/:beat', requireOwner, c => {
  const p = PREVIEWS.get(c.req.param('token')!); const f = p?.files[+c.req.param('beat')!];
  if (!f || !fs.existsSync(f)) return c.json({ error: 'Voorbeeld verlopen' }, 404);
  return new Response(fs.readFileSync(f), { headers: { 'content-type': 'image/png', 'cache-control': 'private, max-age=3600' } });
});

function saveVersion(v: any, userId: string, note: string, commentIds: string[] = []) {
  const n = (get<any>('SELECT MAX(n) n FROM video_versions WHERE video_id = ?', v.id)?.n || 0) + 1;
  return insert('video_versions', { id: id('ver'), video_id: v.id, n, title: v.title, job_json: v.job_json, note, comment_ids_json: J(commentIds), created_by: userId, created_at: now() });
}
const requeue = (v: any, job: any, title: string, step: string) => {
  const own = ownJob(v, job);
  update('videos', v.id, { job_json: J(own), job_id: own.id, title, formats_json: J(own.formats || P(v.formats_json, ['16:9'])), status: 'queued', step, progress: 0, error: null, outputs_json: J([]), attempts: (v.attempts || 0) + 1, updated_at: now() });
};

feedback.post('/videos/:id/revision', requireOwner, async c => {
  const v = get('SELECT * FROM videos WHERE id = ?', c.req.param('id')); if (!v) return c.json({ error: 'Niet gevonden' }, 404);
  if (isBusyStatus(v.status)) return c.json({ error: 'De video wordt nu gemaakt; wacht tot hij klaar is' }, 409);
  const job = P<any>(v.job_json, null); if (!job) return c.json({ error: 'Nog geen job' }, 400);
  const b = await c.req.json().catch(() => ({}));
  if (b.data && (typeof b.data !== 'object' || Array.isArray(b.data))) return c.json({ error: 'Data moet een object zijn' }, 400);
  if (b.script && (!Array.isArray(b.script) || b.script.some((l: any) => typeof l?.vo !== 'string'))) return c.json({ error: 'Script is ongeldig' }, 400);
  if (b.script && job.script?.length && b.script.length !== job.script.length) return c.json({ error: `Het script moet ${job.script.length} regels houden` }, 400);
  const ids: string[] = Array.isArray(b.comment_ids) ? b.comment_ids.filter((x: any) => typeof x === 'string') : [];
  const u = c.get('user');
  const ver = saveVersion(v, u.id, clean(b.note, 400) || 'Voor feedbackronde', ids);
  const next = { ...job, data: b.data ? { ...job.data, ...b.data, ...('beats' in (job.data || {}) ? { beats: job.data.beats } : {}) } : job.data, script: b.script || job.script };
  requeue(v, next, clean(b.title, 200) || v.title, 'Feedback verwerkt; opnieuw renderen');
  for (const cid of ids) run('UPDATE comments SET resolved = 1, version_id = ? WHERE id = ? AND video_id = ?', ver.id, cid, v.id);
  event(v.org_id, 'video', v.id, 'feedback_applied', { version: ver.n, comments: ids.length, by: u.email }, u.id);
  return c.json({ ok: true, version: ver.n });
});

feedback.get('/videos/:id/versions', requireOwner, c => {
  const v = get('SELECT id FROM videos WHERE id = ?', c.req.param('id')); if (!v) return c.json({ error: 'Niet gevonden' }, 404);
  return c.json(all('SELECT vv.id, vv.n, vv.title, vv.note, vv.comment_ids_json, vv.created_at, u.name AS by FROM video_versions vv LEFT JOIN users u ON u.id = vv.created_by WHERE vv.video_id = ? ORDER BY vv.n DESC', v.id)
    .map(r => ({ ...r, comment_ids: P(r.comment_ids_json, []) })));
});

feedback.post('/videos/:id/versions/:vid/restore', requireOwner, c => {
  const v = get('SELECT * FROM videos WHERE id = ?', c.req.param('id')); if (!v) return c.json({ error: 'Niet gevonden' }, 404);
  if (isBusyStatus(v.status)) return c.json({ error: 'De video wordt nu gemaakt; wacht tot hij klaar is' }, 409);
  const old = get('SELECT * FROM video_versions WHERE id = ? AND video_id = ?', c.req.param('vid'), v.id); if (!old) return c.json({ error: 'Versie niet gevonden' }, 404);
  const u = c.get('user');
  const ver = v.job_json ? saveVersion(v, u.id, `Voor terugzetten naar versie ${old.n}`) : null;
  requeue(v, P(old.job_json, {}), old.title || v.title, `Versie ${old.n} teruggezet; opnieuw renderen`);
  event(v.org_id, 'video', v.id, 'version_restored', { restored: old.n, saved_as: ver?.n, by: u.email }, u.id);
  return c.json({ ok: true });
});
