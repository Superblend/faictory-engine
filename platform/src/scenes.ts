// A video as scenes (one per beat) for feedback: time range, story, script line, the data fields it draws
// (from the engine field map, engine/still.html ?fieldmap=1), the comments at its timestamps and its storyboard still.
// Pure functions: the routes feed them the field map, the job and the comments.
import type { FieldMap } from './engine.ts';

export type Line = { vo: string; caption: string };
export type Scene = { i: number; t0: number; t1: number; story: string | null; line: Line | null; fields: string[]; comments: any[]; still: string | null };
export type SceneView = { scenes: Scene[]; global: string[]; unused: string[]; lineMode: boolean };

export const lines = (script: any[] = []): Line[] => script.map(l => typeof l === 'string' ? { vo: l, caption: l } : { vo: l.vo || '', caption: l.caption || l.vo || '' });
export const beatAt = (beats: { t0: number; t1: number }[], t: number | null | undefined) => {
  if (t == null || !beats.length) return -1;
  const i = beats.findIndex(b => t >= b.t0 && t < b.t1);
  return i >= 0 ? i : t >= beats[beats.length - 1].t1 ? beats.length - 1 : 0;
};
/** The scene a comment belongs to: its timestamp first (that is what the reviewer pointed at), then its stored beat. */
export const sceneOf = (beats: { t0: number; t1: number }[], c: { t?: number | null; beat?: number | null }) => c.t != null ? beatAt(beats, c.t) : c.beat ?? -1;

/** Fields drawn in (almost) every scene, like the app name or a clock, are listed once under "whole video". */
const isGlobal = (beatsOfField: number[], n: number) => n > 2 && beatsOfField.length >= Math.ceil(n * .7);

export function buildScenes(fm: FieldMap, job: any, story: string[] | null, comments: any[], stillUrlFor: (beat: number) => string | null): SceneView {
  const n = fm.beats.length, script = lines(job.script);
  const lineMode = script.length === n;                       // one script line per beat (all production templates)
  const global: string[] = [], unused: string[] = [];
  const perScene: string[][] = fm.beats.map(() => []);
  for (const [k, bs] of Object.entries(fm.fields)) {
    if (!bs.length) unused.push(k);
    else if (isGlobal(bs, n)) global.push(k);
    else for (const b of bs) perScene[b]?.push(k);
  }
  const scenes = fm.beats.map((b, i) => ({
    i, t0: b.t0, t1: b.t1, story: story && story.length === n ? story[i] : null, line: lineMode ? script[i] : null, fields: perScene[i],
    comments: comments.filter(c => sceneOf(fm.beats, c) === i), still: stillUrlFor(i),
  }));
  return { scenes, global, unused, lineMode };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Which scenes look or sound different after an edit: scenes of the changed fields, plus the beat of each changed script line. */
export function changedScenes(fm: FieldMap, before: { data: any; script: any[] }, after: { data: any; script: any[] }): number[] {
  const out = new Set<number>();
  for (const k of new Set([...Object.keys(before.data || {}), ...Object.keys(after.data || {})])) {
    if (k === 'beats' || same(before.data?.[k], after.data?.[k])) continue;
    for (const b of fm.fields[k] || []) out.add(b);
  }
  const a = lines(before.script), z = lines(after.script);
  if (a.length === fm.beats.length) z.forEach((l, i) => { if (!same(l, a[i])) out.add(i); });
  return [...out].sort((x, y) => x - y);
}
// ---------- guarding a scene patch and keeping the video consistent ----------
const typeOf = (v: unknown) => Array.isArray(v) ? 'array' : v === null || v === undefined ? 'empty' : typeof v;
const numbersIn = (v: unknown) => (JSON.stringify(v ?? '').match(/\d+(?:[.,]\d+)*/g) || []).map(n => n.replace(/[.,]/g, ''));

/**
 * Keep a scene patch inside its scene: drop keys the scene does not draw, keep types, flag schema length limits and
 * numbers that are neither in the source nor already in the video (rule 6), and name the other scenes a shared field changes.
 */
export function guardPatch(p: { fields: Record<string, any>; line: Line | null }, ctx: { allowed: string[]; current: Record<string, any>; schema: Record<string, any>; shared: Record<string, number[]>; source: string; known: string }) {
  const warnings: string[] = [], fields: Record<string, any> = {};
  for (const [k, v] of Object.entries(p.fields || {})) {
    if (!ctx.allowed.includes(k)) { warnings.push(`${k} hoort niet bij deze scène; genegeerd.`); continue; }
    const was = ctx.current[k];
    if (typeOf(was) !== 'empty' && typeOf(v) !== typeOf(was)) { warnings.push(`${k}: verkeerd type; genegeerd.`); continue; }
    const max = ctx.schema[k]?.max;
    if (max && typeof v === 'string' && v.length > max) warnings.push(`${k} is ${v.length} tekens (max ${max}): past mogelijk niet.`);
    fields[k] = v;
  }
  const haystack = (ctx.source + ' ' + ctx.known).replace(/[.,]/g, '');
  const fresh = [...numbersIn(fields), ...numbersIn(p.line)].filter(n => n.length > 1 && !haystack.includes(n));
  if (fresh.length) warnings.push(`Getal${fresh.length > 1 ? 'len' : ''} ${[...new Set(fresh)].join(', ')} staat niet in de bron: controleer (regel 6).`);
  if (p.line && p.line.caption.length > 90) warnings.push(`Ondertitel is ${p.line.caption.length} tekens: lang voor één scène.`);
  const alsoScenes = [...new Set(Object.keys(fields).flatMap(k => ctx.shared[k] || []))].sort((a, b) => a - b);
  return { fields, line: p.line, warnings, alsoScenes };
}

/** What an edit replaced: the differing middle of two strings, trimmed to whole words ("Teamleider Bezorging" → "Teamlead Bezorging" gives Teamleider → Teamlead). */
export function replaced(before: string, after: string): { from: string; to: string } | null {
  if (typeof before !== 'string' || typeof after !== 'string' || before === after) return null;
  const a = before.split(/(\s+)/), b = after.split(/(\s+)/);
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const from = a.slice(i, a.length - j).join('').trim(), to = b.slice(i, b.length - j).join('').trim();
  const words = (s: string) => s ? s.split(/\s+/).length : 0;
  return from.length >= 3 && words(from) <= 4 && words(to) <= 4 ? { from, to } : null;   // a rewrite is not a rename
}
/** Where else the old wording still appears (other fields, other script lines), so one click keeps the video consistent. */
export function echoes(swaps: { from: string; to: string }[], data: Record<string, any>, script: Line[], fm: FieldMap, skip: { fields: string[]; line: number | null }) {
  const out: { from: string; to: string; field?: string; line?: number; scenes: number[] }[] = [];
  for (const s of swaps) {
    const re = new RegExp(`(^|[^\\p{L}])${s.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}])`, 'iu');
    for (const [k, v] of Object.entries(data)) if (k !== 'beats' && !skip.fields.includes(k) && re.test(JSON.stringify(v ?? ''))) out.push({ ...s, field: k, scenes: fm.fields[k] || [] });
    script.forEach((l, i) => { if (i !== skip.line && (re.test(l.vo) || re.test(l.caption))) out.push({ ...s, line: i, scenes: [i] }); });
  }
  return out;
}
/** Apply one echo: replace the old wording in that field (deep, strings only) or script line. */
export function applyEcho(e: { from: string; to: string; field?: string; line?: number }, data: Record<string, any>, script: Line[]) {
  const re = new RegExp(`(^|[^\\p{L}])${e.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}])`, 'giu');
  const swap = (x: any): any => typeof x === 'string' ? x.replace(re, (_m, pre) => pre + e.to) : Array.isArray(x) ? x.map(swap) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, swap(v)])) : x;
  if (e.field) return { data: { ...data, [e.field]: swap(data[e.field]) }, script };
  if (e.line != null) return { data, script: script.map((l, i) => i === e.line ? { vo: swap(l.vo), caption: swap(l.caption) } : l) };
  return { data, script };
}

/** Fields the edit changed that the template never draws: changing them does nothing on screen. */
export const invisibleChanges = (fm: FieldMap, before: any, after: any) =>
  Object.keys(after || {}).filter(k => k !== 'beats' && !same(before?.[k], after?.[k]) && !(fm.fields[k] || []).length);
