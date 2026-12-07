// SQLite (node:sqlite, no native build). One file in platform/data/. Every state change is also written to `events`.
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR, ensureDirs } from './config.ts';

export type Row = Record<string, any>;
let _db: DatabaseSync | null = null;

export function db(): DatabaseSync {
  if (_db) return _db;
  ensureDirs();
  _db = new DatabaseSync(path.join(DATA_DIR, 'eva.sqlite'));
  _db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  migrate(_db);
  return _db;
}

export const id = (prefix: string) => `${prefix}_${crypto.randomBytes(6).toString('base64url')}`;
export const now = () => new Date().toISOString();
export const J = (v: unknown) => JSON.stringify(v ?? null);
export const P = <T = any>(s: unknown, fallback: T): T => { if (s == null || s === '') return fallback; try { return JSON.parse(String(s)) as T; } catch { return fallback; } };

export function get<T = Row>(sql: string, ...params: any[]): T | undefined { return db().prepare(sql).get(...params) as T | undefined; }
export function all<T = Row>(sql: string, ...params: any[]): T[] { return db().prepare(sql).all(...params) as T[]; }
export function run(sql: string, ...params: any[]) { return db().prepare(sql).run(...params); }

export function insert(table: string, row: Row) {
  const keys = Object.keys(row);
  run(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`, ...keys.map(k => row[k]));
  return row;
}
export function update(table: string, idv: string, patch: Row) {
  const keys = Object.keys(patch);
  if (!keys.length) return;
  run(`UPDATE ${table} SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`, ...keys.map(k => patch[k]), idv);
}

export function event(org_id: string | null, entity: string, entity_id: string, kind: string, data: unknown = null, user_id: string | null = null) {
  insert('events', { id: id('ev'), org_id, entity, entity_id, kind, data_json: J(data), user_id, created_at: now() });
}

function migrate(d: DatabaseSync) {
  d.exec(`
  CREATE TABLE IF NOT EXISTS orgs (
    id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL,          -- agency | client
    plan TEXT DEFAULT 'brons', credits INTEGER DEFAULT 0, credits_used INTEGER DEFAULT 0,
    brand_json TEXT, profile_json TEXT, onboarding_status TEXT DEFAULT 'invited',                -- invited | answering | context | kickoff | confirmed
    onboarding_json TEXT, website TEXT, created_at TEXT NOT NULL, updated_at TEXT
  );
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES orgs(id), email TEXT UNIQUE NOT NULL, name TEXT,
    role TEXT NOT NULL,                                                                            -- owner admin producer viewer | client_admin client_approver client_viewer
    password_hash TEXT, created_at TEXT NOT NULL, last_seen TEXT
  );
  CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS invites (token TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES orgs(id), email TEXT NOT NULL, role TEXT NOT NULL, invited_by TEXT, created_at TEXT NOT NULL, accepted_at TEXT);
  CREATE TABLE IF NOT EXISTS sources (
    id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES orgs(id), kind TEXT NOT NULL,                 -- careers | news | listings | elearning | faq
    url TEXT, template TEXT NOT NULL, label TEXT, enabled INTEGER DEFAULT 1, daily_cap INTEGER DEFAULT 5,
    formats_json TEXT, last_checked TEXT, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES orgs(id), title TEXT NOT NULL, tier TEXT DEFAULT 'brons',
    status TEXT NOT NULL,                                                                          -- brief | concept | script_review | beats | storyboard_review | production | review | approved | delivered
    brief_json TEXT, concept_json TEXT, script_json TEXT, beats_json TEXT, storyboard_json TEXT, video_id TEXT,
    created_at TEXT NOT NULL, updated_at TEXT
  );
  CREATE TABLE IF NOT EXISTS videos (
    id TEXT PRIMARY KEY, org_id TEXT NOT NULL REFERENCES orgs(id), product TEXT NOT NULL,              -- factory | studio
    project_id TEXT, source_id TEXT, template TEXT NOT NULL, title TEXT NOT NULL, source_url TEXT, source_text TEXT,
    status TEXT NOT NULL,            -- queued extracting scripting rendering qa review changes approved delivered failed
    step TEXT, progress REAL DEFAULT 0, error TEXT,
    job_id TEXT, job_json TEXT, formats_json TEXT, outputs_json TEXT, stills_json TEXT, probe_json TEXT, qa_json TEXT,
    duration REAL, credits INTEGER DEFAULT 0, attempts INTEGER DEFAULT 0, hidden INTEGER DEFAULT 0,
    created_at TEXT NOT NULL, updated_at TEXT, delivered_at TEXT
  );
  CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY, org_id TEXT NOT NULL, video_id TEXT, project_id TEXT, phase TEXT, user_id TEXT, author TEXT,
    t REAL, beat INTEGER, body TEXT NOT NULL, resolved INTEGER DEFAULT 0, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY, org_id TEXT, entity TEXT NOT NULL, entity_id TEXT NOT NULL, kind TEXT NOT NULL, data_json TEXT, user_id TEXT, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS files (
    id TEXT PRIMARY KEY, org_id TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, path TEXT NOT NULL, mime TEXT, size INTEGER, created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS videos_org ON videos(org_id, created_at);
  CREATE INDEX IF NOT EXISTS events_entity ON events(entity, entity_id, created_at);
  CREATE INDEX IF NOT EXISTS comments_video ON comments(video_id, created_at);
  -- director rules added from feedback in the platform (owner-approved). docs/RULES.md stays the base; \`npm run cli rules:export\` writes these into it.
  CREATE TABLE IF NOT EXISTS rules (
    id TEXT PRIMARY KEY, n INTEGER, section TEXT NOT NULL, text TEXT NOT NULL, why TEXT, check_hint TEXT, needs_engine INTEGER DEFAULT 0,
    status TEXT NOT NULL,                                                                          -- draft | active | retired
    source_comment_id TEXT, source_org_id TEXT, created_by TEXT, approved_by TEXT, created_at TEXT NOT NULL, activated_at TEXT, updated_at TEXT
  );
  -- every job a video had before an owner applied a feedback revision (or restored an older one)
  CREATE TABLE IF NOT EXISTS video_versions (
    id TEXT PRIMARY KEY, video_id TEXT NOT NULL, n INTEGER NOT NULL, title TEXT, job_json TEXT NOT NULL, note TEXT, comment_ids_json TEXT, created_by TEXT, created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS versions_video ON video_versions(video_id, n);
  `);
  // columns added after the first release
  const cols = (t: string) => (d.prepare(`PRAGMA table_info(${t})`).all() as Row[]).map(r => r.name);
  const cc = cols('comments');
  if (!cc.includes('rule_id')) d.exec('ALTER TABLE comments ADD COLUMN rule_id TEXT');
  if (!cc.includes('version_id')) d.exec('ALTER TABLE comments ADD COLUMN version_id TEXT');
}
