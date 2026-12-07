// Agency overview, clients, team, invites, onboarding (answers → context → kick-off → confirm), brand.
import { Hono } from 'hono';
import fs from 'node:fs';
import path from 'node:path';
import { all, get, insert, update, run, id, now, J, P, event } from '../db.ts';
import { requireUser, requireAgency, orgAccess, newInviteToken, outranks, AGENCY_ROLES, CLIENT_ROLES, hashPassword, type Role } from '../auth.ts';
import { scanWebsite, saveLogo } from '../brandscan.ts';
import { buildContext, applyMeeting, OnboardingAnswers, type Context } from '../director.ts';
import { writeBrand, readBrand, type BrandSpec } from '../engine.ts';
import { env, UPLOADS, BRANDS } from '../config.ts';

export const orgs = new Hono();
orgs.use('*', requireUser);

const slugify = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'client';
const orgOut = (o: any) => ({ id: o.id, slug: o.slug, name: o.name, kind: o.kind, plan: o.plan, website: o.website, credits: o.credits, credits_used: o.credits_used, onboarding_status: o.onboarding_status, created_at: o.created_at,
  brand: P(o.brand_json, null), profile: P(o.profile_json, null), onboarding: P(o.onboarding_json, null) });

function stats(orgId: string) {
  const row = (st: string) => get<any>(`SELECT count(*) n FROM videos WHERE org_id = ? AND hidden = 0 AND status IN (${st})`, orgId)?.n || 0;
  return { in_production: row(`'queued','directing','rendering','qa'`), waiting_client: row(`'review'`), needs_look: row(`'needs_look','failed'`), delivered: row(`'approved','delivered'`),
    projects_open: get<any>(`SELECT count(*) n FROM projects WHERE org_id = ? AND status NOT IN ('delivered')`, orgId)?.n || 0 };
}

// ---------- agency ----------
orgs.get('/agency/overview', requireAgency, c => {
  const clients = all(`SELECT * FROM orgs WHERE kind = 'client' ORDER BY name`).map(o => ({ ...orgOut(o), stats: stats(o.id) }));
  const poster = (v: any) => { const st = P<any[]>(v.stills_json, []); const i = Math.max(0, st.findIndex(s => s.storyboard && s.beat === 0)); return st.length ? `/api/videos/${v.id}/still/${i}` : null; };
  const vrow = (v: any) => { const { stills_json, ...rest } = v; return { ...rest, poster: poster(v) }; };
  const queue = all(`SELECT v.id, v.title, v.status, v.step, v.error, v.updated_at, v.template, v.stills_json, o.name AS client, o.slug FROM videos v JOIN orgs o ON o.id = v.org_id WHERE v.status IN ('needs_look','failed') AND v.hidden = 0 ORDER BY v.updated_at DESC LIMIT 50`).map(vrow);
  const waiting = all(`SELECT v.id, v.title, v.status, v.updated_at, v.template, v.duration, v.stills_json, o.name AS client, o.slug FROM videos v JOIN orgs o ON o.id = v.org_id WHERE v.status = 'review' AND v.hidden = 0 ORDER BY v.updated_at DESC LIMIT 50`).map(vrow);
  const busy = all(`SELECT v.id, v.title, v.status, v.step, v.progress, v.updated_at, v.stills_json, o.name AS client, o.slug FROM videos v JOIN orgs o ON o.id = v.org_id WHERE v.status IN ('queued','directing','rendering','qa','changes') AND v.hidden = 0 ORDER BY v.updated_at DESC LIMIT 20`).map(vrow);
  // last 14 days: videos made (created) and approved/delivered, per day
  const days = [...Array(14)].map((_, i) => { const d = new Date(Date.now() - (13 - i) * 864e5); return d.toISOString().slice(0, 10); });
  const made = all(`SELECT substr(created_at,1,10) d, count(*) n FROM videos WHERE hidden = 0 GROUP BY d`);
  const done = all(`SELECT substr(created_at,1,10) d, count(*) n FROM events WHERE kind = 'approved' GROUP BY d`);
  const daily = days.map(d => ({ d, made: made.find(x => x.d === d)?.n || 0, approved: done.find(x => x.d === d)?.n || 0 }));
  const projects = all(`SELECT p.id, p.title, p.status, p.tier, p.updated_at, o.name AS client, o.slug FROM projects p JOIN orgs o ON o.id = p.org_id WHERE p.status != 'delivered' ORDER BY p.updated_at DESC LIMIT 50`);
  const activity = all(`SELECT e.*, o.name AS client FROM events e LEFT JOIN orgs o ON o.id = e.org_id ORDER BY e.created_at DESC LIMIT 40`).map(e => ({ ...e, data: P(e.data_json, null) }));
  const totals = { clients: clients.length, in_production: clients.reduce((s, x) => s + x.stats.in_production, 0), waiting_client: clients.reduce((s, x) => s + x.stats.waiting_client, 0), needs_look: queue.length, delivered: clients.reduce((s, x) => s + x.stats.delivered, 0), credits_used: clients.reduce((s, x) => s + (x.credits_used || 0), 0) };
  return c.json({ clients, queue, waiting, busy, projects, activity, totals, daily });
});

orgs.get('/clients', requireAgency, c => c.json(all(`SELECT * FROM orgs WHERE kind = 'client' ORDER BY name`).map(o => ({ ...orgOut(o), stats: stats(o.id) }))));
orgs.post('/clients', requireAgency, async c => {
  if (!c.get('can').produce) return c.json({ error: 'Geen rechten' }, 403);
  const b = await c.req.json().catch(() => ({}));
  const name = String(b.name || '').trim(); if (!name) return c.json({ error: 'Naam ontbreekt' }, 400);
  let slug = slugify(b.slug || name); if (get('SELECT 1 FROM orgs WHERE slug = ?', slug)) slug += '-' + Math.random().toString(36).slice(2, 5);
  const o = insert('orgs', { id: id('org'), slug, name, kind: 'client', plan: b.plan || 'brons', credits: b.credits ?? 60, credits_used: 0, website: b.website || null, onboarding_status: 'invited', created_at: now() });
  event(o.id, 'org', o.id, 'created', { by: c.get('user').email }, c.get('user').id);
  let invite: string | null = null;
  if (b.email) { const token = newInviteToken(); insert('invites', { token, org_id: o.id, email: String(b.email).toLowerCase(), role: 'client_admin', invited_by: c.get('user').id, created_at: now() }); invite = `${env.baseUrl}/invite/${token}`; }
  return c.json({ ...orgOut(o), invite });
});

// ---------- one org ----------
orgs.get('/orgs/:id', c => {
  const o = get('SELECT * FROM orgs WHERE id = ? OR slug = ?', c.req.param('id'), c.req.param('id'));
  if (!o || !orgAccess(c, o.id)) return c.json({ error: 'Niet gevonden' }, 404);
  const users = all('SELECT id, email, name, role, last_seen, created_at FROM users WHERE org_id = ? ORDER BY created_at', o.id);
  const invites = all('SELECT token, email, role, created_at, accepted_at FROM invites WHERE org_id = ? AND accepted_at IS NULL ORDER BY created_at DESC', o.id).map(i => ({ ...i, url: `${env.baseUrl}/invite/${i.token}` }));
  const brandFile = readBrand(o.slug);
  // clients see what concerns them (their actions, what waits for them, what got approved); EVA's production steps
  // (renders, retries, QA, feedback processing) stay internal. Allow-list, so a new internal event never leaks.
  const CLIENT_EVENTS = ['created', 'ready_for_review', 'approved', 'delivered', 'changes_requested', 'comment', 'connected', 'invited', 'onboarding_submitted', 'onboarding_confirmed', 'concept_ready', 'script_ready', 'phase_approved'];
  const agencyView = c.get('can').agency;
  const activity = all('SELECT * FROM events WHERE org_id = ? ORDER BY created_at DESC LIMIT 60', o.id)
    .filter(e => agencyView || CLIENT_EVENTS.includes(e.kind)).slice(0, 30).map(e => ({ ...e, data: P(e.data_json, null) }));
  return c.json({ ...orgOut(o), brandFile, users, invites, stats: stats(o.id), activity });
});
orgs.patch('/orgs/:id', async c => {
  const o = get('SELECT * FROM orgs WHERE id = ?', c.req.param('id')); if (!o || !orgAccess(c, o.id)) return c.json({ error: 'Niet gevonden' }, 404);
  const can = c.get('can'); if (!(can.manage || (c.get('user').role === 'client_admin' && c.get('user').org_id === o.id))) return c.json({ error: 'Geen rechten' }, 403);
  const b = await c.req.json().catch(() => ({}));
  const patch: any = { updated_at: now() };
  for (const k of ['name', 'website', 'plan']) if (k in b) patch[k] = b[k];
  if ('credits' in b && can.manage) patch.credits = +b.credits;
  if (b.profile) patch.profile_json = J({ ...P(o.profile_json, {}), ...b.profile });
  if (b.brand) { const brand = { ...P(o.brand_json, {}), ...b.brand }; patch.brand_json = J(brand); writeBrand(o.slug, toBrandFile(o, brand)); }
  update('orgs', o.id, patch);
  event(o.id, 'org', o.id, 'updated', Object.keys(b), c.get('user').id);
  return c.json(orgOut(get('SELECT * FROM orgs WHERE id = ?', o.id)));
});

// the brand record the engine reads (brands/clients/<slug>.json)
function toBrandFile(o: any, brand: any): BrandSpec {
  const colors: Record<string, string> = {};
  const pal = brand.palette || {}; const list: string[] = brand.colors || [];
  if (pal.primary || list[0]) colors.primary = pal.primary || list[0];
  if (pal.accent || list[1]) colors.accent = pal.accent || list[1];
  if (pal.ink) colors.ink = pal.ink; if (pal.background) colors.background = pal.background;
  list.slice(2, 6).forEach((h: string, i: number) => { colors[`extra${i + 1}`] = h; });
  // merge into the existing brand file: a hand-made file (logo variants, extra colours, voice) must never lose fields to the platform
  const prev = readBrand(o.slug) || ({} as BrandSpec);
  const logo = brand.logoFile || prev.logo || null;
  const next: BrandSpec = { ...prev, name: o.name, logo, colors: { ...(prev.colors || {}), ...colors },
    fonts: brand.fonts || prev.fonts, tone: brand.tone || brand.profile?.voice || prev.tone,
    voice: brand.voiceId ? { ...(prev.voice || {}), voice_id: brand.voiceId, name: brand.voiceName } : prev.voice,
    source: prev.source ? `${String(prev.source).replace(/ · EVA platform .*$/, '')} · EVA platform ${now().slice(0, 10)}` : `EVA platform onboarding ${now().slice(0, 10)}` };
  if (logo) delete next.logo_note; else next.logo_note = 'Geen SVG-logo ontvangen: vraag het op (regel 11).';
  return next;
}

// ---------- onboarding ----------
orgs.post('/orgs/:id/onboarding/scan', async c => {
  const o = get('SELECT * FROM orgs WHERE id = ?', c.req.param('id')); if (!o || !orgAccess(c, o.id)) return c.json({ error: 'Niet gevonden' }, 404);
  const { website } = await c.req.json().catch(() => ({}));
  if (!website) return c.json({ error: 'Geen website' }, 400);
  try {
    const scan = await scanWebsite(website);
    let logoFile: string | null = null;
    if (scan.logo) logoFile = await saveLogo(o.slug, scan.logo.url);
    const ob = P<any>(o.onboarding_json, {});
    update('orgs', o.id, { website: scan.url, onboarding_json: J({ ...ob, scan: { ...scan, text: scan.text.slice(0, 6000), logoFile } }), updated_at: now() });
    return c.json({ ...scan, text: undefined, logoFile });
  } catch (e: any) { return c.json({ error: `Site niet te lezen: ${e.message}` }, 400); }
});
orgs.put('/orgs/:id/onboarding', async c => {
  const o = get('SELECT * FROM orgs WHERE id = ?', c.req.param('id')); if (!o || !orgAccess(c, o.id)) return c.json({ error: 'Niet gevonden' }, 404);
  const answers = await c.req.json().catch(() => ({}));
  const ob = P<any>(o.onboarding_json, {});
  update('orgs', o.id, { onboarding_json: J({ ...ob, answers, step: answers.step ?? ob.step }), onboarding_status: o.onboarding_status === 'invited' ? 'answering' : o.onboarding_status, website: answers.website || o.website, updated_at: now() });
  return c.json({ ok: true });
});
orgs.post('/orgs/:id/onboarding/submit', async c => {
  const o = get('SELECT * FROM orgs WHERE id = ?', c.req.param('id')); if (!o || !orgAccess(c, o.id)) return c.json({ error: 'Niet gevonden' }, 404);
  const body = await c.req.json().catch(() => ({}));
  const ob = P<any>(o.onboarding_json, {});
  const parsed = OnboardingAnswers.safeParse({ ...(ob.answers || {}), ...body, company: body.company || ob.answers?.company || o.name });
  if (!parsed.success) return c.json({ error: 'Antwoorden onvolledig', issues: parsed.error.issues }, 400);
  const a = parsed.data;
  const ctx = await buildContext(a, ob.scan || null);
  const brand = { colors: a.colors.length ? a.colors : (ob.scan?.colors || []).map((x: any) => x.hex), palette: ctx.palette, fonts: ctx.fonts, logoFile: ob.scan?.logoFile || ob.logoFile || null, voiceId: a.voiceId || null, voiceName: body.voiceName || null, tone: ctx.profile.voice, motion: ctx.motion, stylePack: ctx.stylePack };
  update('orgs', o.id, { onboarding_json: J({ ...ob, answers: a, context: ctx, submitted_at: now() }), onboarding_status: 'context', brand_json: J(brand), profile_json: J(ctx.profile), name: a.company || o.name, updated_at: now() });
  writeBrand(o.slug, toBrandFile({ ...o, name: a.company || o.name }, brand));
  event(o.id, 'org', o.id, 'onboarding_submitted', { openQuestions: ctx.openQuestions.length }, c.get('user').id);
  return c.json({ context: ctx, brand });
});
orgs.post('/orgs/:id/onboarding/kickoff', async c => {
  const o = get('SELECT * FROM orgs WHERE id = ?', c.req.param('id')); if (!o || !orgAccess(c, o.id)) return c.json({ error: 'Niet gevonden' }, 404);
  if (!c.get('can').produce) return c.json({ error: 'Alleen het EVA-team verwerkt de kick-off' }, 403);
  const { summary } = await c.req.json().catch(() => ({}));
  const ob = P<any>(o.onboarding_json, {}); const ctx: Context | null = ob.context || null;
  if (!ctx) return c.json({ error: 'Eerst de onboarding-antwoorden' }, 400);
  const upd = await applyMeeting(ctx, String(summary || ''));
  const answered = ctx.openQuestions.map(q => ({ ...q, answer: upd.answers.find(a => a.question === q.question)?.answer ?? q.answer }));
  const profile = { ...ctx.profile, facts: [...ctx.profile.facts, ...upd.facts], ...(upd.profilePatch.voice ? { voice: upd.profilePatch.voice } : {}), ...(upd.profilePatch.ctaUrl ? { ctaUrl: upd.profilePatch.ctaUrl } : {}), ...(upd.profilePatch.audience ? { audience: upd.profilePatch.audience } : {}) };
  const ctx2 = { ...ctx, profile, openQuestions: answered };
  update('orgs', o.id, { onboarding_json: J({ ...ob, context: ctx2, kickoff: { summary, at: now() } }), profile_json: J(profile), onboarding_status: 'kickoff', updated_at: now() });
  event(o.id, 'org', o.id, 'kickoff_applied', { facts: upd.facts.length }, c.get('user').id);
  return c.json({ context: ctx2 });
});
orgs.post('/orgs/:id/onboarding/confirm', async c => {
  const o = get('SELECT * FROM orgs WHERE id = ?', c.req.param('id')); if (!o || !orgAccess(c, o.id)) return c.json({ error: 'Niet gevonden' }, 404);
  if (!c.get('can').produce) return c.json({ error: 'Alleen het EVA-team bevestigt' }, 403);
  const b = await c.req.json().catch(() => ({}));
  const ob = P<any>(o.onboarding_json, {});
  const profile = { ...P(o.profile_json, {}), ...(b.profile || {}) };
  const brand = { ...P(o.brand_json, {}), ...(b.brand || {}) };
  update('orgs', o.id, { onboarding_status: 'confirmed', profile_json: J(profile), brand_json: J(brand), onboarding_json: J({ ...ob, confirmed_at: now() }), updated_at: now() });
  writeBrand(o.slug, toBrandFile(o, brand));
  event(o.id, 'org', o.id, 'onboarding_confirmed', null, c.get('user').id);
  return c.json({ ok: true });
});

// logo / brand file upload (multipart)
orgs.post('/orgs/:id/files', async c => {
  const o = get('SELECT * FROM orgs WHERE id = ?', c.req.param('id')); if (!o || !orgAccess(c, o.id)) return c.json({ error: 'Niet gevonden' }, 404);
  const form = await c.req.formData();
  const f = form.get('file'); const kind = String(form.get('kind') || 'brand');
  if (!(f instanceof File)) return c.json({ error: 'Geen bestand' }, 400);
  if (f.size > 8_000_000) return c.json({ error: 'Max 8 MB' }, 400);
  const ext = path.extname(f.name).toLowerCase() || '.bin';
  const buf = Buffer.from(await f.arrayBuffer());
  fs.mkdirSync(UPLOADS, { recursive: true });
  const fid = id('file'); const name = `${o.slug}-${kind}-${fid}${ext}`;
  fs.writeFileSync(path.join(UPLOADS, name), buf);
  insert('files', { id: fid, org_id: o.id, kind, name: f.name, path: name, mime: f.type, size: f.size, created_at: now() });
  let logoFile: string | null = null;
  if (kind === 'logo' && ['.svg', '.png'].includes(ext)) {
    fs.mkdirSync(BRANDS, { recursive: true }); logoFile = `${o.slug}-logo${ext}`; fs.writeFileSync(path.join(BRANDS, logoFile), buf);
    const brand = { ...P(o.brand_json, {}), logoFile }; const ob = P<any>(o.onboarding_json, {});
    update('orgs', o.id, { brand_json: J(brand), onboarding_json: J({ ...ob, logoFile }), updated_at: now() });
    writeBrand(o.slug, toBrandFile(o, brand));
  }
  return c.json({ id: fid, name: f.name, logoFile, url: `/api/files/${fid}` });
});
orgs.get('/files/:id', c => {
  const f = get('SELECT * FROM files WHERE id = ?', c.req.param('id')); if (!f || !orgAccess(c, f.org_id)) return c.json({ error: 'Niet gevonden' }, 404);
  const p = path.join(UPLOADS, f.path); if (!fs.existsSync(p)) return c.json({ error: 'Weg' }, 404);
  return new Response(fs.readFileSync(p), { headers: { 'content-type': f.mime || 'application/octet-stream', 'cache-control': 'private, max-age=3600' } });
});
orgs.get('/orgs/:id/logo', c => {
  const o = get('SELECT * FROM orgs WHERE id = ? OR slug = ?', c.req.param('id'), c.req.param('id')); if (!o) return c.body(null, 404);
  const b = readBrand(o.slug); const logo = b?.logo; if (!logo) return c.body(null, 404);
  const p = path.join(BRANDS, logo); if (!fs.existsSync(p)) return c.body(null, 404);
  const mt = logo.endsWith('.svg') ? 'image/svg+xml' : logo.endsWith('.png') ? 'image/png' : 'application/octet-stream';
  return new Response(fs.readFileSync(p), { headers: { 'content-type': mt, 'cache-control': 'private, max-age=600' } });
});

// ---------- team & invites ----------
orgs.post('/orgs/:id/invite', async c => {
  const o = get('SELECT * FROM orgs WHERE id = ?', c.req.param('id')); if (!o || !orgAccess(c, o.id)) return c.json({ error: 'Niet gevonden' }, 404);
  const me = c.get('user'); const { email, role } = await c.req.json().catch(() => ({}));
  const allowed: readonly string[] = o.kind === 'agency' ? AGENCY_ROLES : CLIENT_ROLES;
  if (!allowed.includes(role)) return c.json({ error: 'Ongeldige rol' }, 400);
  if (!c.get('can').invite || !outranks(me.role, role as Role)) return c.json({ error: 'Je kunt geen rol boven je eigen rol geven' }, 403);
  const token = newInviteToken();
  insert('invites', { token, org_id: o.id, email: String(email || '').toLowerCase(), role, invited_by: me.id, created_at: now() });
  event(o.id, 'org', o.id, 'invited', { email, role }, me.id);
  return c.json({ url: `${env.baseUrl}/invite/${token}`, token });
});
orgs.delete('/invites/:token', c => {
  const inv = get('SELECT * FROM invites WHERE token = ?', c.req.param('token')); if (!inv || !orgAccess(c, inv.org_id)) return c.json({ error: 'Niet gevonden' }, 404);
  run('DELETE FROM invites WHERE token = ?', inv.token); return c.json({ ok: true });
});
orgs.patch('/users/:id', async c => {
  const u = get('SELECT * FROM users WHERE id = ?', c.req.param('id')); if (!u || !orgAccess(c, u.org_id)) return c.json({ error: 'Niet gevonden' }, 404);
  const me = c.get('user'); const b = await c.req.json().catch(() => ({}));
  if (b.role) { if (!c.get('can').invite || !outranks(me.role, b.role) || !outranks(me.role, u.role)) return c.json({ error: 'Geen rechten' }, 403); update('users', u.id, { role: b.role }); }
  if (b.name && (me.id === u.id || c.get('can').manage)) update('users', u.id, { name: b.name });
  if (b.password && c.get('can').manage) update('users', u.id, { password_hash: hashPassword(b.password) });
  return c.json({ ok: true });
});
orgs.delete('/users/:id', c => {
  const u = get('SELECT * FROM users WHERE id = ?', c.req.param('id')); if (!u || !orgAccess(c, u.org_id)) return c.json({ error: 'Niet gevonden' }, 404);
  const me = c.get('user'); if (me.id === u.id || !c.get('can').invite || !outranks(me.role, u.role)) return c.json({ error: 'Geen rechten' }, 403);
  run('DELETE FROM sessions WHERE user_id = ?', u.id); run('DELETE FROM users WHERE id = ?', u.id); return c.json({ ok: true });
});
