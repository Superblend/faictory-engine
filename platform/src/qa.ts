// Automatic QA before a human looks: the director rules (docs/RULES.md) that a machine can check on the job + probe.
// Vision checks on the stills (overflow, empty frames) are done by the director when Claude is available.
import type { Probe } from './engine.ts';
import { template } from './engine.ts';

export type Issue = { level: 'error' | 'warn' | 'info'; rule: string; msg: string; t?: number; beat?: number };
export type QA = { score: number; issues: Issue[]; checked_at: string; summary: string };

const words = (s: string) => String(s || '').trim().split(/\s+/).filter(Boolean).length;

export function checkJob(job: any, probe: Probe | null, brand: any): QA {
  const issues: Issue[] = [];
  const t = template(job.template);
  const lines: { vo: string; caption: string }[] = (job.script || []).map((x: any) => typeof x === 'string' ? { vo: x, caption: x } : { vo: x.vo || x.caption, caption: x.caption || x.vo });
  // script
  if (t?.schema?.scriptLines && lines.length !== t.schema.scriptLines) issues.push({ level: 'error', rule: 'template', msg: `Script heeft ${lines.length} regels, de template verwacht ${t.schema.scriptLines}.` });
  lines.forEach((l, i) => {
    const n = words(l.vo);
    if (n > 26) issues.push({ level: 'warn', rule: '5 tekst', msg: `Regel ${i + 1} is lang (${n} woorden): korter maakt het beeld leidend.`, beat: i });
    if (/\b(AI|artificial)\b/i.test(l.caption) && !/ie-tie|a-i/i.test(l.vo)) issues.push({ level: 'info', rule: 'uitspraak', msg: `Regel ${i + 1}: controleer de uitspraak van afkortingen (voice.replace).`, beat: i });
  });
  // beats vs words (pace)
  if (probe) {
    probe.beats.forEach((b, i) => {
      const L = lines[i]; if (!L) return;
      const dur = b.t1 - b.t0, wps = words(L.vo) / Math.max(.1, dur);
      if (wps > 3.3) issues.push({ level: 'warn', rule: '18 ritme', msg: `Beat ${i + 1}: ${words(L.vo)} woorden in ${dur.toFixed(1)} s is te snel; de VO rekt de beat op.`, beat: i, t: b.t0 });
      // dead hold: no event for > 2.6 s inside a beat
      const ev = probe.events.filter(e => e.t >= b.t0 && e.t < b.t1).map(e => e.t).sort((a, c) => a - c);
      const marks = [b.t0, ...ev, b.t1]; let gap = 0, at = b.t0;
      for (let k = 1; k < marks.length; k++) if (marks[k] - marks[k - 1] > gap) { gap = marks[k] - marks[k - 1]; at = marks[k - 1]; }
      // sound events are a proxy for action; beats without them for a while get a look, not a block
      if (gap > 3.2 && dur > 3) issues.push({ level: 'info', rule: '18 dead hold', msg: `Beat ${i + 1}: ${gap.toFixed(1)} s zonder geluidsmoment vanaf ${at.toFixed(1)} s. Check de still op secundaire beweging.`, beat: i, t: at + .5 });
    });
    // captions
    for (const [a, , text] of probe.captions) {
      if (text.length > 52) issues.push({ level: 'warn', rule: '21 captions', msg: `Caption op ${a.toFixed(1)} s is ${text.length} tekens; past die in de veilige breedte?`, t: a });
    }
    if (t?.duration && (probe.duration < t.duration[0] * .8 || probe.duration > t.duration[1] * 1.25)) issues.push({ level: 'info', rule: 'duur', msg: `Duur ${probe.duration.toFixed(0)} s valt buiten de range van de template (${t.duration[0]}–${t.duration[1]} s).` });
  } else issues.push({ level: 'info', rule: 'probe', msg: 'Geen probe-informatie: beats en captions zijn niet gecontroleerd.' });
  // brand
  if (!brand?.logo) issues.push({ level: 'error', rule: '11 merk', msg: 'Geen logo-bestand in het merk: vraag het SVG-logo op, nooit een logo verzinnen.' });
  if (brand?.fonts && Object.values(brand.fonts).some((f: any) => /licen|ask|vraag/i.test(String(f)))) issues.push({ level: 'info', rule: '11 merk', msg: 'Merklettertype is gelicentieerd of onbekend: de render gebruikt het huisfont tot het bestand er is.' });
  // truth: news needs a source on screen
  if (t?.type === 'news' && !job.data?.source) issues.push({ level: 'error', rule: '8 bron', msg: 'Nieuws zonder bron op het scherm.' });
  // data field lengths from the schema
  const sch = t?.schema?.data || {};
  for (const [k, def] of Object.entries<any>(sch)) {
    const v = job.data?.[k];
    if (def.max && typeof v === 'string' && v.length > def.max) issues.push({ level: 'warn', rule: 'template', msg: `Veld ${k} is ${v.length} tekens (max ${def.max}): kan buiten zijn kaart vallen.` });
    if (def.len && Array.isArray(v) && v.length !== def.len) issues.push({ level: 'warn', rule: 'template', msg: `Veld ${k} heeft ${v.length} items, de template toont er ${def.len}.` });
  }
  return { ...scoreOf(issues), issues, checked_at: new Date().toISOString() };
}
/** Score + summary from all issues (job checks and the vision check on the stills): recomputed after every merge, so the
 *  ring never says "all green" next to blocking findings. */
export function scoreOf(issues: Issue[]) {
  const errs = issues.filter(i => i.level === 'error').length, warns = issues.filter(i => i.level === 'warn').length;
  const score = Math.max(0, 100 - errs * 25 - warns * 8);
  const summary = errs ? `${errs} blokkerend, ${warns} aandachtspunt(en)` : warns ? `${warns} aandachtspunt(en), niets blokkerends` : 'Alle automatische checks groen';
  return { score, summary };
}
