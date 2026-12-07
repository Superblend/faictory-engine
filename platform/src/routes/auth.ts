import { Hono } from 'hono';
import { get, run, insert, update, id, now, J, P } from '../db.ts';
import { checkPassword, hashPassword, createSession, destroySession, userFromRequest, canOf, requireUser } from '../auth.ts';
import { tools, env } from '../config.ts';
import { renderMode } from '../engine.ts';

export const auth = new Hono();

auth.post('/login', async c => {
  const { email, password } = await c.req.json().catch(() => ({}));
  const u = get('SELECT * FROM users WHERE lower(email) = lower(?)', String(email || ''));
  if (!u || !checkPassword(String(password || ''), u.password_hash)) return c.json({ error: 'E-mail of wachtwoord klopt niet' }, 401);
  createSession(c, u.id);
  return c.json({ ok: true });
});
auth.post('/logout', c => { destroySession(c); return c.json({ ok: true }); });
// local development / screenshots only: EVA_DEV_LOGIN=1 node src/server.ts → /api/auth/dev-login?as=owner@eva.local&to=/app
auth.get('/dev-login', c => {
  if (process.env.EVA_DEV_LOGIN !== '1') return c.json({ error: 'Uit' }, 404);
  const u = get('SELECT * FROM users WHERE lower(email) = lower(?)', String(c.req.query('as') || ''));
  if (!u) return c.json({ error: 'Onbekende gebruiker' }, 404);
  createSession(c, u.id);
  return c.redirect(String(c.req.query('to') || '/app'));
});

auth.get('/me', c => {
  const u = userFromRequest(c);
  const t = tools();
  const system = { render: renderMode(), director: t.director, vo: t.vo, chrome: !!t.chrome, python: !!t.python, ffmpeg: !!t.ffmpeg, model: env.model };
  if (!u) return c.json({ user: null, system });
  const org = u.org;
  return c.json({ user: { id: u.id, email: u.email, name: u.name, role: u.role, org_id: u.org_id }, can: canOf(u),
    org: { id: org.id, slug: org.slug, name: org.name, kind: org.kind, plan: org.plan, onboarding_status: org.onboarding_status, credits: org.credits, credits_used: org.credits_used }, system });
});

// invites: anyone with the link can see who invited them and set a password
auth.get('/invites/:token', c => {
  const inv = get('SELECT i.*, o.name AS org_name, o.kind AS org_kind FROM invites i JOIN orgs o ON o.id = i.org_id WHERE token = ?', c.req.param('token'));
  if (!inv) return c.json({ error: 'Uitnodiging niet gevonden' }, 404);
  return c.json({ email: inv.email, role: inv.role, org: inv.org_name, kind: inv.org_kind, accepted: !!inv.accepted_at });
});
auth.post('/invites/:token/accept', async c => {
  const inv = get('SELECT * FROM invites WHERE token = ?', c.req.param('token'));
  if (!inv) return c.json({ error: 'Uitnodiging niet gevonden' }, 404);
  if (inv.accepted_at) return c.json({ error: 'Deze uitnodiging is al gebruikt. Log in.' }, 400);
  const { name, password } = await c.req.json().catch(() => ({}));
  if (!password || String(password).length < 8) return c.json({ error: 'Kies een wachtwoord van minstens 8 tekens' }, 400);
  let u = get('SELECT * FROM users WHERE lower(email) = lower(?)', inv.email);
  if (u) update('users', u.id, { password_hash: hashPassword(password), name: name || u.name, role: inv.role, org_id: inv.org_id });
  else u = insert('users', { id: id('usr'), org_id: inv.org_id, email: inv.email, name: name || inv.email.split('@')[0], role: inv.role, password_hash: hashPassword(password), created_at: now() });
  run('UPDATE invites SET accepted_at = ? WHERE token = ?', now(), inv.token);
  const org = get('SELECT * FROM orgs WHERE id = ?', inv.org_id)!;
  if (org.kind === 'client' && org.onboarding_status === 'invited') update('orgs', org.id, { onboarding_status: 'answering', updated_at: now() });
  createSession(c, u.id);
  return c.json({ ok: true });
});

auth.post('/password', requireUser, async c => {
  const { password } = await c.req.json().catch(() => ({}));
  if (!password || String(password).length < 8) return c.json({ error: 'Minstens 8 tekens' }, 400);
  update('users', c.get('user').id, { password_hash: hashPassword(password) });
  return c.json({ ok: true });
});
void J; void P;
