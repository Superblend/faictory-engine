// Platform configuration: paths into the engine repo, keys from .env (never from jobs/brands), feature detection.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..', '..');            // engine repo root (engine/, templates/, jobs/, brands/, render/)
export const PLATFORM = path.resolve(here, '..');
export const DATA_DIR = process.env.EVA_DATA_DIR || path.join(PLATFORM, 'data');
export const UPLOADS = path.join(DATA_DIR, 'uploads');
export const OUT = path.join(ROOT, 'out');
export const JOBS = path.join(ROOT, 'jobs');
export const BRANDS = path.join(ROOT, 'brands', 'clients');
export const WEB_DIST = path.join(PLATFORM, 'web', 'dist');

// .env at the repo root (same file the renderer reads). Values already in the environment win.
export function loadEnv(root = ROOT) {
  const f = path.join(root, '.env');
  if (!fs.existsSync(f)) return;
  for (const ln of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const s = ln.trim();
    if (!s || s.startsWith('#') || !s.includes('=')) continue;
    const i = s.indexOf('=');
    const k = s.slice(0, i).trim(), v = s.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!(k in process.env)) process.env[k] = v;
  }
}
loadEnv();

export const env = {
  port: +(process.env.PORT || 8790),
  baseUrl: process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 8790}`,
  anthropicKey: process.env.ANTHROPIC_API_KEY || '',
  elevenKey: process.env.ELEVENLABS_API_KEY || '',
  model: process.env.EVA_MODEL || 'claude-opus-5-5',
  // per-scene prompts: same model by default (shares the cached rules prefix); set EVA_SCENE_MODEL=claude-haiku-5-5 for ~40x cheaper edits
  sceneModel: process.env.EVA_SCENE_MODEL || process.env.EVA_MODEL || 'claude-opus-5-5',
  sessionDays: 30,
  // render backend: auto (python when available, else stills), python, stills, mock
  // auto = remote workers when REDIS_URL is set, else storyboard stills only. A local mp4 render (Python + ffmpeg on this
  // machine) happens only with RENDER_BACKEND=python: rendering a film takes every core for minutes.
  render: (process.env.RENDER_BACKEND || 'auto') as 'auto' | 'remote' | 'python' | 'stills' | 'mock',
  redisUrl: process.env.REDIS_URL || process.env.REDIS_PUBLIC_URL || '',
  workerInterval: +(process.env.WORKER_INTERVAL_MS || 1500),
  demoPassword: process.env.EVA_DEMO_PASSWORD || 'eva-demo',
};

function which(cmd: string, args: string[] = ['--version']): string | null {
  try {
    const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 8000, windowsHide: true });
    if (r.status === 0 || (r.stdout && r.stdout.trim())) return cmd;
  } catch {}
  return null;
}

const CHROME_CANDIDATES = [
  process.env.CHROME || '',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

export type Tools = { python: string | null; ffmpeg: string | null; chrome: string | null; vo: boolean; director: 'claude' | 'mock' };
let _tools: Tools | null = null;
export function tools(): Tools {
  if (_tools) return _tools;
  // the Windows Store "python" alias prints an install hint and exits non-zero: `which` above rejects it
  // also look where winget / the python.org installer put them, so a fresh install works before the shell PATH refreshes
  const la = process.env.LOCALAPPDATA || '';
  const known = (cands: string[]) => cands.find(p => p && fs.existsSync(p)) || null;
  const pyFile = known([process.env.EVA_PYTHON || '', ...['313', '312', '311', '310'].map(v => path.join(la, 'Programs', 'Python', 'Python' + v, 'python.exe'))]);
  const python = which('python3') || which('python') || which('py', ['-3', '--version']) || (pyFile && which(pyFile));
  const ffFile = known([process.env.EVA_FFMPEG || '', path.join(la, 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'), 'C:/ffmpeg/bin/ffmpeg.exe']);
  const ffmpeg = which('ffmpeg', ['-version']) || (ffFile && which(ffFile, ['-version']));
  const chrome = CHROME_CANDIDATES.find(p => p && fs.existsSync(p)) || null;
  _tools = { python, ffmpeg, chrome, vo: !!env.elevenKey, director: env.anthropicKey ? 'claude' : 'mock' };
  return _tools;
}

export function ensureDirs() {
  for (const d of [DATA_DIR, UPLOADS, OUT, JOBS]) fs.mkdirSync(d, { recursive: true });
}
