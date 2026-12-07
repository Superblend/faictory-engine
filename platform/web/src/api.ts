import { useCallback, useEffect, useState } from 'react';

export class ApiError extends Error { status: number; constructor(m: string, s: number) { super(m); this.status = s; } }
async function req<T = any>(method: string, url: string, body?: any): Promise<T> {
  const r = await fetch(url, { method, headers: body && !(body instanceof FormData) ? { 'content-type': 'application/json' } : undefined, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(j.error || `Fout ${r.status}`, r.status);
  return j as T;
}
export const api = { get: <T = any>(u: string) => req<T>('GET', u), post: <T = any>(u: string, b?: any) => req<T>('POST', u, b), put: <T = any>(u: string, b?: any) => req<T>('PUT', u, b), patch: <T = any>(u: string, b?: any) => req<T>('PATCH', u, b), del: <T = any>(u: string) => req<T>('DELETE', u) };

export function useFetch<T = any>(url: string | null, deps: any[] = [], pollMs?: number) {
  const [data, setData] = useState<T | null>(null); const [error, setError] = useState<string | null>(null); const [loading, setLoading] = useState(!!url);
  const reload = useCallback(() => { if (!url) return; return api.get<T>(url).then(d => { setData(d); setError(null); }).catch(e => setError(e.message)).finally(() => setLoading(false)); }, [url]);
  useEffect(() => { setLoading(!!url); reload(); }, [url, ...deps]);
  useEffect(() => { if (!pollMs || !url) return; const t = setInterval(reload, pollMs); return () => clearInterval(t); }, [url, pollMs, reload]);
  return { data, error, loading, reload, setData };
}

export type Me = { user: { id: string; email: string; name: string; role: string; org_id: string } | null; can?: Record<string, boolean>; org?: { id: string; slug: string; name: string; kind: string; plan: string; onboarding_status: string; credits: number; credits_used: number }; system: { render: string; director: string; vo: boolean; chrome: boolean; python: boolean; ffmpeg: boolean; model: string } };

export const STATUS: Record<string, { label: string; tone: string }> = {
  queued: { label: 'In de wachtrij', tone: 'mute' }, directing: { label: 'Director schrijft', tone: 'violet' }, rendering: { label: 'Rendert', tone: 'violet' }, qa: { label: 'QA', tone: 'violet' },
  review: { label: 'Wacht op jouw oordeel', tone: 'warn' }, changes: { label: 'Wijzigingen gevraagd', tone: 'warn' }, needs_look: { label: 'EVA kijkt mee', tone: 'bad' }, failed: { label: 'Mislukt', tone: 'bad' },
  approved: { label: 'Goedgekeurd', tone: 'ok' }, delivered: { label: 'Opgeleverd', tone: 'ok' },
  brief: { label: 'Briefing', tone: 'mute' }, concept: { label: 'Concept ter goedkeuring', tone: 'warn' }, scripting: { label: 'Script wordt geschreven', tone: 'violet' }, script_review: { label: 'Script ter goedkeuring', tone: 'warn' },
  beating: { label: 'Beat sheet wordt gemaakt', tone: 'violet' }, beats: { label: 'Beat sheet bij EVA', tone: 'violet' }, storyboard_review: { label: 'Storyboard ter goedkeuring', tone: 'warn' }, production: { label: 'In productie', tone: 'violet' },
};
export const statusOf = (s: string) => STATUS[s] || { label: s, tone: 'mute' };
export const fmtDate = (s?: string | null) => s ? new Date(s).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
export const fmtT = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');
