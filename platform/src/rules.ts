// Director rules that owners add from feedback in the platform.
// docs/RULES.md is the base the director always reads. Active platform rules are appended to it at prompt time, and
// `npm run cli rules:export` writes them into RULES.md between the markers below so they end up in git.
// The block in the file is ignored at prompt time (the database is the truth for it), so a rule is never read twice.
import fs from 'node:fs';
import path from 'node:path';
import { all, get } from './db.ts';
import { ROOT } from './config.ts';

export const SECTIONS = ['Story', 'Truth (no invented visuals)', 'Look (must not look AI-made)', 'Characters', 'Motion & camera', 'Format & text', 'QA before delivery'] as const;
export const START = '<!-- platform-rules:start -->';
export const END = '<!-- platform-rules:end -->';
export type RuleRow = { id: string; n: number | null; section: string; text: string; why?: string | null; check_hint?: string | null; needs_engine?: number; status: string };

const RULES_MD = () => path.join(ROOT, 'docs', 'RULES.md');
export const readRulesMd = () => { try { return fs.readFileSync(RULES_MD(), 'utf8'); } catch { return ''; } };

/** RULES.md without the exported platform block. */
export function stripBlock(md: string): string {
  const a = md.indexOf(START), b = md.indexOf(END);
  if (a < 0 || b < a) return md;
  return (md.slice(0, a).replace(/\s+$/, '') + '\n' + md.slice(b + END.length).replace(/^\s+/, '\n')).replace(/\n{3,}/g, '\n\n');
}

/** Highest rule number written by hand in RULES.md ("25. ..."). */
export function maxFileNumber(md: string): number {
  let max = 0;
  for (const m of stripBlock(md).matchAll(/^(\d+)\.\s/gm)) max = Math.max(max, +m[1]);
  return max;
}

/** Next free number: after the hand-written rules and after every number the platform already gave out. */
export function nextNumber(md: string, used: (number | null | undefined)[]): number {
  return Math.max(maxFileNumber(md), ...used.map(n => n || 0)) + 1;
}

/** The markdown block for the active rules, grouped by section in the RULES.md order. */
export function renderBlock(rules: RuleRow[]): string {
  const active = rules.filter(r => r.status === 'active').sort((a, b) => (a.n || 0) - (b.n || 0));
  if (!active.length) return '';
  const order = (s: string) => { const i = (SECTIONS as readonly string[]).indexOf(s); return i < 0 ? SECTIONS.length : i; };
  const sections = [...new Set(active.map(r => r.section))].sort((a, b) => order(a) - order(b));
  const out = ['## Added from feedback in the platform', 'Owner-approved in EVA Studio (Feedback → Regels). Edit them there; this block is rewritten by `npm run cli rules:export`.', ''];
  for (const s of sections) {
    out.push(`### ${s}`);
    for (const r of active.filter(x => x.section === s)) out.push(`${r.n}. ${r.text.trim()}${r.why ? ` _(${r.why.trim()})_` : ''}${r.needs_engine ? ' **[needs engine work]**' : ''}`);
    out.push('');
  }
  return out.join('\n').trimEnd();
}

/** RULES.md with the platform block replaced (or appended, or removed when there are no active rules). */
export function mergeIntoRulesMd(md: string, block: string): string {
  const base = stripBlock(md).trimEnd();
  return block ? `${base}\n\n${START}\n${block}\n${END}\n` : base + '\n';
}

// ---------- database ----------
export const listRules = (status?: string) => status
  ? all<RuleRow & Record<string, any>>('SELECT * FROM rules WHERE status = ? ORDER BY COALESCE(n, 99999), created_at', status)
  : all<RuleRow & Record<string, any>>('SELECT * FROM rules ORDER BY CASE status WHEN \'draft\' THEN 0 WHEN \'active\' THEN 1 ELSE 2 END, COALESCE(n, 99999), created_at');
export const usedNumbers = () => all<{ n: number }>('SELECT n FROM rules WHERE n IS NOT NULL').map(r => r.n);
export const ruleById = (id: string) => get<RuleRow & Record<string, any>>('SELECT * FROM rules WHERE id = ?', id);

/** What the director reads: RULES.md (without the exported block) + the active platform rules from the database. */
export function directorRules(): string {
  const md = stripBlock(readRulesMd());
  let block = '';
  try { block = renderBlock(listRules('active')); } catch { /* database not open (tests, CLI without db) */ }
  return block ? `${md.trimEnd()}\n\n${block}\n` : md;
}

export function exportRules(): { file: string; count: number } {
  const active = listRules('active');
  fs.writeFileSync(RULES_MD(), mergeIntoRulesMd(readRulesMd(), renderBlock(active)));
  return { file: RULES_MD(), count: active.length };
}
