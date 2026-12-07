// EVA Studio platform API + static portal. `node src/server.ts` (Node 24 runs TypeScript directly).
import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { logger } from 'hono/logger';
import { env, tools, WEB_DIST } from './config.ts';
import { db } from './db.ts';
import { auth } from './routes/auth.ts';
import { orgs } from './routes/orgs.ts';
import { prod, syncProjects } from './routes/production.ts';
import { feedback } from './routes/feedback.ts';
import { startWorker } from './worker.ts';
import { renderMode } from './engine.ts';
import { remoteStatus } from './remote.ts';
import { seedIfEmpty } from './seed.ts';

export function createApp() {
  const app = new Hono();
  if (process.env.EVA_QUIET !== '1') app.use('*', logger((s) => { if (!/\/api\/videos\/\w+\/still\//.test(s)) console.log(s); }));
  app.get('/api/health', async c => { const t = tools(); return c.json({ ok: true, render: renderMode(), workers: await remoteStatus(), director: t.director, vo: t.vo, chrome: !!t.chrome, python: !!t.python, ffmpeg: !!t.ffmpeg, model: env.model, time: new Date().toISOString() }); });
  app.route('/api/auth', auth);
  app.route('/api', auth);           // /api/me, /api/invites/*
  app.route('/api', orgs);
  app.route('/api', prod);
  app.route('/api', feedback);       // owner-only: rules from comments, video revisions, versions
  app.notFound(c => {
    if (c.req.path.startsWith('/api/')) return c.json({ error: 'Niet gevonden' }, 404);
    return staticFile(c.req.path);
  });
  app.onError((e, c) => { console.error(e); return c.json({ error: e.message || 'Serverfout' }, 500); });
  return app;
}

const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webp': 'image/webp' };
function staticFile(reqPath: string): Response {
  const safe = path.normalize(decodeURIComponent(reqPath)).replace(/^(\.\.[/\\])+/, '');
  let p = path.join(WEB_DIST, safe);
  if (!p.startsWith(WEB_DIST)) return new Response('Nope', { status: 403 });
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(WEB_DIST, 'index.html');      // SPA fallback
  if (!fs.existsSync(p)) return new Response('<h1>EVA Studio</h1><p>Portal nog niet gebouwd: <code>npm run web:build</code> in platform/.</p>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
  const ext = path.extname(p).toLowerCase();
  const cache = /\/assets\//.test(p) ? 'public, max-age=31536000, immutable' : 'no-cache';
  return new Response(fs.readFileSync(p), { headers: { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': cache } });
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  db(); seedIfEmpty();
  const app = createApp();
  serve({ fetch: app.fetch, port: env.port, hostname: '0.0.0.0' }, info => {
    const t = tools();
    console.log(`EVA Studio platform → http://localhost:${info.port}`);
    console.log(`  render: ${renderMode()} (python ${t.python ? 'ok' : '–'}, ffmpeg ${t.ffmpeg ? 'ok' : '–'}, chrome ${t.chrome ? 'ok' : '–'}) · director: ${t.director} (${env.model}) · VO: ${t.vo ? 'ElevenLabs' : 'uit'}`);
    startWorker();
    setInterval(syncProjects, 3000);
  });
}
