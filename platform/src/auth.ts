// Passwords (scrypt), sessions (cookie), roles. The API checks every request; the UI only hides what a user can't do.
import crypto from 'node:crypto';
import type { Context, Next } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { get, run, insert, now, id, type Row } from './db.ts';
import { env } from './config.ts';

export const AGENCY_ROLES = ['owner', 'admin', 'producer', 'viewer'] as const;
export const CLIENT_ROLES = ['client_admin', 'client_approver', 'client_viewer'] as const;
export type Role = typeof AGENCY_ROLES[number] | typeof CLIENT_ROLES[number];
const RANK: Record<Role, number> = { owner: 7, admin: 6, producer: 5, viewer: 4, client_admin: 3, client_approver: 2, client_viewer: 1 };

export function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
}
export function checkPassword(pw: string, stored: string | null) {
  if (!stored) return false;
  const [salt, hash] = stored.split(':');
  const h = crypto.scryptSync(pw, salt, 32);
  const s = Buffer.from(hash, 'hex');
  return h.length === s.length && crypto.timingSafeEqual(h, s);
}

export type User = { id: string; org_id: string; email: string; name: string; role: Role; org: Row };
export type Can = { agency: boolean; manage: boolean; produce: boolean; approve: boolean; invite: boolean; team: boolean; feedback: boolean };

export function canOf(u: User): Can {
  const agency = (AGENCY_ROLES as readonly string[]).includes(u.role);
  return {
    agency,
    manage: ['owner', 'admin'].includes(u.role),
    produce: ['owner', 'admin', 'producer'].includes(u.role),
    approve: ['owner', 'admin', 'producer', 'client_admin', 'client_approver'].includes(u.role),
    invite: ['owner', 'admin', 'client_admin'].includes(u.role),
    team: ['owner', 'admin'].includes(u.role),
    // processing feedback (fixing a video from comments, turning comments into director rules) is for owners only
    feedback: u.role === 'owner',
  };
}
export const outranks = (a: Role, b: Role) => RANK[a] >= RANK[b];

export function createSession(c: Context, userId: string) {
  const token = crypto.randomBytes(24).toString('base64url');
  const exp = new Date(Date.now() + env.sessionDays * 864e5).toISOString();
  insert('sessions', { token, user_id: userId, expires_at: exp, created_at: now() });
  setCookie(c, 'eva_session', token, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: env.sessionDays * 86400 });
  return token;
}
export function destroySession(c: Context) {
  const t = getCookie(c, 'eva_session');
  if (t) run('DELETE FROM sessions WHERE token = ?', t);
  deleteCookie(c, 'eva_session', { path: '/' });
}

export function userFromRequest(c: Context): User | null {
  const t = getCookie(c, 'eva_session') || (c.req.header('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!t) return null;
  const s = get('SELECT * FROM sessions WHERE token = ?', t);
  if (!s || s.expires_at < now()) return null;
  const u = get('SELECT * FROM users WHERE id = ?', s.user_id);
  if (!u) return null;
  const org = get('SELECT * FROM orgs WHERE id = ?', u.org_id)!;
  run('UPDATE users SET last_seen = ? WHERE id = ?', now(), u.id);
  return { id: u.id, org_id: u.org_id, email: u.email, name: u.name, role: u.role, org };
}

declare module 'hono' { interface ContextVariableMap { user: User; can: Can } }

export async function requireUser(c: Context, next: Next) {
  const u = userFromRequest(c);
  if (!u) return c.json({ error: 'Niet ingelogd' }, 401);
  c.set('user', u); c.set('can', canOf(u));
  await next();
}
export function requireOwner(c: Context, next: Next) {
  if (!c.get('can').feedback) return c.json({ error: 'Alleen eigenaren verwerken feedback' }, 403);
  return next();
}
export function requireAgency(c: Context, next: Next) {
  if (!c.get('can').agency) return c.json({ error: 'Alleen voor het EVA-team' }, 403);
  return next();
}
// a user may act on an org when they are agency staff or a member of that org
export function orgAccess(c: Context, orgId: string) {
  const u = c.get('user');
  if (c.get('can').agency) return true;
  return u.org_id === orgId;
}
export const newInviteToken = () => id('inv') + crypto.randomBytes(8).toString('base64url');
