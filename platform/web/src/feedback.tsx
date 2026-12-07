// Owner-only feedback tools, shared by the Feedback page, the video page and the project page.
//   RuleModal      one comment → director draft → owner edits → save as draft or switch on
//   RevisionModal  open comments on a video → director proposal → owner edits → apply (old job kept as a version) → re-render
//   VersionsPanel  earlier jobs of a video, restore one
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Sparkles, BookPlus, History, RotateCcw, Check, AlertTriangle, Minus, Eye, Wand2 } from 'lucide-react';

/** Replace old wording with new in one field (strings, deep) or one script line: the client half of the consistency suggestions. */
function applyEcho(e: { from: string; to: string; field?: string; line?: number }, data: any, script: Line[]) {
  const re = new RegExp(`(^|[^\\p{L}])${e.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}])`, 'giu');
  const swap = (x: any): any => typeof x === 'string' ? x.replace(re, (_m: string, pre: string) => pre + e.to) : Array.isArray(x) ? x.map(swap) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, swap(v)])) : x;
  if (e.field) return { data: { ...data, [e.field]: swap(data[e.field]) }, script };
  if (e.line != null) return { data, script: script.map((l, i) => i === e.line ? { vo: swap(l.vo), caption: swap(l.caption) } : l) };
  return { data, script };
}
import { api, fmtDate, fmtT, cx, useFetch } from './api';
import { Btn, Err, Field, Label, Modal, Panel } from './kit';

export const SECTIONS = ['Story', 'Truth (no invented visuals)', 'Look (must not look AI-made)', 'Characters', 'Motion & camera', 'Format & text', 'QA before delivery'];
export const SECTION_NL: Record<string, string> = { 'Story': 'Verhaal', 'Truth (no invented visuals)': 'Waarheid', 'Look (must not look AI-made)': 'Uitstraling', 'Characters': 'Personages', 'Motion & camera': 'Beweging en camera', 'Format & text': 'Formaat en tekst', 'QA before delivery': 'QA voor oplevering' };

type Draft = { text: string; section: string; why: string; check_hint: string; needs_engine: boolean };
const emptyDraft: Draft = { text: '', section: 'Story', why: '', check_hint: '', needs_engine: false };

/** Make (or edit) a director rule. With `comment`: the director drafts it from that comment first. With `rule`: edit an existing one. */
export function RuleModal({ open, onClose, comment, rule, onSaved }: { open: boolean; onClose: () => void; comment?: any; rule?: any; onSaved: (msg: string) => void }) {
  const [d, setD] = useState<Draft>(emptyDraft); const [meta, setMeta] = useState<{ generalisable?: boolean; duplicateOf?: string; note?: string; machineCheckable?: boolean } | null>(null);
  const [drafting, setDrafting] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setErr(null); setMeta(null);
    if (rule) { setD({ text: rule.text, section: rule.section, why: rule.why || '', check_hint: rule.check_hint || '', needs_engine: !!rule.needs_engine }); return; }
    setD({ ...emptyDraft, text: comment?.body || '' });
    if (!comment) return;
    setDrafting(true);
    api.post(`/api/comments/${comment.id}/rule-draft`).then(r => { setD({ text: r.text, section: r.section, why: r.why, check_hint: r.checkHint || '', needs_engine: !!r.needsEngine }); setMeta(r); })
      .catch(e => setErr(e.message)).finally(() => setDrafting(false));
  }, [open, comment?.id, rule?.id]);
  const save = async (activate: boolean) => {
    setBusy(true); setErr(null);
    try {
      if (rule) { await api.patch(`/api/rules/${rule.id}`, d); if (activate && rule.status !== 'active') await api.post(`/api/rules/${rule.id}/status`, { status: 'active' }); onSaved('Regel bijgewerkt'); }
      else { await api.post('/api/rules', { ...d, source_comment_id: comment?.id, activate }); onSaved(activate ? 'Regel staat aan: de director gebruikt hem vanaf de volgende video' : 'Opgeslagen als concept'); }
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const submit = (e: FormEvent) => { e.preventDefault(); save(true); };
  return <Modal open={open} onClose={onClose} title={rule ? `Regel ${rule.n ?? ''}`.trim() : 'Regel maken van feedback'} wide>
    <form onSubmit={submit} className="space-y-4">
      {comment ? <div className="rounded-2xl bg-white p-4 text-[13.5px] shadow-[inset_0_0_0_1px_rgba(14,26,32,.08)]"><Label className="mb-1">Opmerking van {comment.author}{comment.t != null ? ` · ${fmtT(comment.t)}` : ''}</Label><p className="text-ink">{comment.body}</p></div> : null}
      {drafting ? <div className="flex items-center gap-3 rounded-2xl bg-sky-soft px-4 py-3 text-[13.5px] text-ink-2"><span className="size-4 animate-spin rounded-full border-2 border-sky border-t-transparent" /> De director schrijft een voorstel…</div> : null}
      {meta && meta.generalisable === false ? <div className="flex gap-2 rounded-2xl bg-[#FFF4DE] px-4 py-3 text-[13.5px] text-ink-2"><AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber" />Dit lijkt een eenmalige fix voor deze video, geen regel. Overweeg "Verwerk in video" in plaats daarvan.</div> : null}
      {meta?.duplicateOf ? <div className="flex gap-2 rounded-2xl bg-[#FFF4DE] px-4 py-3 text-[13.5px] text-ink-2"><AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber" />Regel {meta.duplicateOf} zegt dit al grotendeels. Het voorstel is een scherpere versie.</div> : null}
      <Field label="Regel" hint="gebiedende wijs, voor elke video"><textarea className="inp min-h-[96px]" value={d.text} onChange={e => setD({ ...d, text: e.target.value })} disabled={drafting} required /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Sectie in RULES.md"><select className="inp" value={d.section} onChange={e => setD({ ...d, section: e.target.value })}>{SECTIONS.map(s => <option key={s} value={s}>{SECTION_NL[s]} ({s})</option>)}</select></Field>
        <Field label="Waarom" hint="welke review, wat ging mis"><input className="inp" value={d.why} onChange={e => setD({ ...d, why: e.target.value })} /></Field>
      </div>
      <Field label="Automatische check" hint="optioneel: wat qa.ts zou kunnen testen"><input className="inp" value={d.check_hint} onChange={e => setD({ ...d, check_hint: e.target.value })} placeholder={meta?.machineCheckable === false ? 'Niet automatisch te controleren' : ''} /></Field>
      <label className="flex items-center gap-2.5 text-[13.5px]"><input type="checkbox" checked={d.needs_engine} onChange={e => setD({ ...d, needs_engine: e.target.checked })} /> Vraagt engine-werk (nieuwe code in engine/ of een template)</label>
      {meta?.note ? <p className="text-[12.5px] text-ink-3">{meta.note}</p> : null}
      <Err error={err} />
      <div className="flex flex-wrap justify-end gap-2"><Btn type="button" v="light" onClick={onClose}>Annuleer</Btn>{!rule || rule.status === 'draft' ? <Btn type="button" v="light" busy={busy} disabled={drafting || !d.text.trim()} onClick={() => save(false)}>{rule ? 'Opslaan' : 'Bewaar als concept'}</Btn> : null}<Btn type="submit" busy={busy} disabled={drafting || !d.text.trim()}><BookPlus size={15} /> {rule && rule.status === 'active' ? 'Opslaan' : 'Zet aan'}</Btn></div>
    </form>
  </Modal>;
}

const OUTCOME: Record<string, { label: string; cls: string; icon: any }> = { done: { label: 'verwerkt', cls: 'chip-good', icon: Check }, partly: { label: 'deels', cls: 'chip-amber', icon: Minus }, declined: { label: 'niet verwerkt', cls: 'chip-rose', icon: AlertTriangle } };

type Line = { vo: string; caption: string };
type Scene = { i: number; t0: number; t1: number; story: string | null; line: Line | null; fields: string[]; comments: any[]; still: string | null };
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '');   // a missing field = empty = template default
const sceneLabel = (s: Scene) => `Scène ${s.i + 1} · ${fmtT(s.t0)}–${fmtT(s.t1)}`;

/**
 * Feedback per scene. Each scene shows its timestamp range, the comments placed in it, the storyboard still before and
 * (after "Voorbeeld") the still of the edited version, its script line and only the data fields that scene draws
 * (the engine works that out per field). The director can fill in a first proposal; the owner can also edit by hand.
 */
export function RevisionModal({ open, onClose, v, onApplied }: { open: boolean; onClose: () => void; v: any; onApplied: (msg: string) => void }) {
  const openComments = (v.comments || []).filter((c: any) => !c.resolved);
  const [view, setView] = useState<any>(null); const [step, setStep] = useState<'pick' | 'edit'>('pick');
  const [sel, setSel] = useState<string[]>([]);
  const [data, setData] = useState<any>({}); const [script, setScript] = useState<Line[]>([]); const [title, setTitle] = useState('');
  const [changes, setChanges] = useState<any[]>([]); const [warnings, setWarnings] = useState<string[]>([]);
  const [preview, setPreview] = useState<{ stills: Record<string, string>; changed: number[]; invisible: string[]; stamp: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  // per-scene prompts: what you asked per scene (with undo), consistency suggestions, and what the director cost this session
  const [ask, setAsk] = useState<Record<number, string>>({}); const [asking, setAsking] = useState<number | null>(null);
  const [hist, setHist] = useState<Record<number, any[]>>({}); const [echo, setEcho] = useState<Record<number, any[]>>({}); const [spent, setSpent] = useState({ n: 0, cost: 0 });
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    setStep('pick'); setErr(null); setPreview(null); setChanges([]); setWarnings([]); setView(null); setAsk({}); setHist({}); setEcho({}); setSpent({ n: 0, cost: 0 }); setSel(openComments.map((c: any) => c.id));
    setBusy('scenes'); api.get(`/api/videos/${v.id}/scenes`).then(r => setView(r)).catch(e => setErr(e.message)).finally(() => setBusy(null));
  }, [open]);
  const start = (r: { title: string; data: any; script: Line[] }) => { setTitle(r.title); setData(r.data); setScript(r.script); setStep('edit'); };
  const manual = () => { setChanges([]); setWarnings([]); start(view.before); };
  const propose = async () => {
    setBusy('propose'); setErr(null);
    try { const r = await api.post(`/api/videos/${v.id}/revise`, { comment_ids: sel }); setView((x: any) => ({ ...x, ...r, before: r.before })); setChanges(r.changes); setWarnings(r.warnings || []); start(r.after); }
    catch (e: any) { setErr(e.message); } finally { setBusy(null); }
  };
  // jump to the first scene with a selected comment once the editor is open
  useEffect(() => { if (step !== 'edit' || !view) return; const first = view.scenes.find((s: Scene) => s.comments.some(c => sel.includes(c.id))); if (first) setTimeout(() => listRef.current?.querySelector(`[data-scene="${first.i}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80); }, [step]);
  const stamp = JSON.stringify({ data, script });
  const doPreview = async () => {
    setBusy('preview'); setErr(null);
    try { const r = await api.post(`/api/videos/${v.id}/preview`, { data, script }); setPreview({ ...r, stamp }); }
    catch (e: any) { setErr(e.message); } finally { setBusy(null); }
  };
  const apply = async (e: FormEvent) => {
    e.preventDefault(); setBusy('apply'); setErr(null);
    try { const r = await api.post(`/api/videos/${v.id}/revision`, { title, data, script, comment_ids: sel }); onApplied(`Toegepast. Versie ${r.version} is bewaard; de video rendert opnieuw.`); }
    catch (e: any) { setErr(e.message); } finally { setBusy(null); }
  };
  if (!open) return null;
  const before = view?.before;
  const fieldChanged = (k: string) => before && !same(before.data?.[k], data?.[k]);
  const lineChanged = (i: number) => before && !same(before.script?.[i], script[i]);
  const sceneChanged = (s: Scene) => s.fields.some(fieldChanged) || (view?.lineMode && lineChanged(s.i));
  const dirtyCount = view ? view.scenes.filter(sceneChanged).length : 0;
  const stale = preview && preview.stamp !== stamp;
  const setField = (k: string, val: any) => setData((d: any) => ({ ...d, [k]: val }));
  const setLine = (i: number, l: Line) => setScript(sc => sc.map((x, j) => j === i ? l : x));
  const promptScene = async (i: number) => {
    const p = (ask[i] || '').trim(); if (!p) return;
    setAsking(i); setErr(null);
    try {
      const r = await api.post(`/api/videos/${v.id}/scenes/${i}/prompt`, { prompt: p, data, script });
      const undo = { fields: Object.fromEntries(Object.keys(r.fields).map(k => [k, data[k]])), line: r.line ? script[i] : null };
      if (Object.keys(r.fields).length) setData((d: any) => ({ ...d, ...r.fields }));
      if (r.line) setLine(i, r.line);
      setHist(h => ({ ...h, [i]: [...(h[i] || []), { prompt: p, ...r, undo, undone: false }] }));
      setEcho(e => ({ ...e, [i]: r.echoes || [] }));
      setSpent(s => ({ n: s.n + (r.by === 'director' ? 1 : 0), cost: s.cost + (r.cost || 0) }));
      setAsk(a => ({ ...a, [i]: '' }));
    } catch (e: any) { setErr(e.message); } finally { setAsking(null); }
  };
  const undoPrompt = (i: number, k: number) => {
    const h = hist[i]?.[k]; if (!h || h.undone) return;
    if (Object.keys(h.undo.fields).length) setData((d: any) => ({ ...d, ...h.undo.fields }));
    if (h.undo.line) setLine(i, h.undo.line);
    setHist(x => ({ ...x, [i]: x[i].map((y, j) => j === k ? { ...y, undone: true } : y) })); setEcho(e => ({ ...e, [i]: [] }));
  };
  const applyEchoes = (i: number, list: any[]) => {
    let d = data, sc = script;
    for (const e of list) { const r = applyEcho(e, d, sc); d = r.data; sc = r.script; }
    setData(d); setScript(sc); setEcho(x => ({ ...x, [i]: [] }));
  };

  // scene strip in the modal header: jump to a scene; blue = changed, amber dot = open comments
  const strip = view && step !== 'pick' ? <nav aria-label="Scènes" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5 [scrollbar-width:none]">{view.scenes.map((s: Scene) => { const d = sceneChanged(s), c = s.comments.some(x => !x.resolved);
        return <button key={s.i} type="button" title={sceneLabel(s)} onClick={() => listRef.current?.querySelector(`[data-scene="${s.i}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          className={cx('relative h-8 min-w-8 shrink-0 rounded-full px-2.5 text-[12.5px] font-medium transition-colors', d ? 'bg-sky text-white' : 'bg-white text-ink shadow-[inset_0_0_0_1px_rgba(14,26,32,.12)] hover:bg-ink/[0.04]')}>
          {s.i + 1}{c ? <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-amber ring-2 ring-[#FAFAF8]" /> : null}</button>; })}
        <span className="ml-auto hidden shrink-0 items-center gap-3 pl-3 text-[11.5px] text-ink-3 sm:flex"><span className="flex items-center gap-1"><span className="size-2 rounded-full bg-sky" />gewijzigd</span><span className="flex items-center gap-1"><span className="size-2 rounded-full bg-amber" />opmerking</span></span></nav> : undefined;
  return <Modal open={open} onClose={onClose} title="Feedback per scène" xl toolbar={strip}>
    {!view ? (busy === 'scenes' ? <div className="flex items-center gap-3 py-10 text-[14px] text-ink-3"><span className="size-4 animate-spin rounded-full border-2 border-sky border-t-transparent" /> Scènes bepalen: de engine zoekt per scène welke velden je ziet…</div> : <Err error={err} />)
    : step === 'pick' ? <div className="space-y-4">
      <p className="text-[14px] text-ink-2">De video in {view.scenes.length} scènes. Elke opmerking staat bij de scène van zijn tijdstip. Laat de director een voorstel maken, of pas de scènes zelf aan.</p>
      <ol className="space-y-2">{view.scenes.map((s: Scene) => { const cs = s.comments.filter(c => !c.resolved); return <li key={s.i} className={cx('flex gap-3 rounded-2xl p-2.5', cs.length ? 'bg-white shadow-[inset_0_0_0_1px_rgba(14,26,32,.08)]' : 'opacity-70')}>
        {s.still ? <img src={s.still} alt="" className="aspect-video w-28 shrink-0 rounded-xl object-cover" /> : <span className="grid aspect-video w-28 shrink-0 place-items-center rounded-xl bg-ink/[0.05] text-[11px] text-ink-3">geen still</span>}
        <div className="min-w-0 flex-1"><div className="text-[12.5px] text-ink-3"><span className="font-medium text-ink">{sceneLabel(s)}</span>{s.story ? ` · ${s.story.split(':')[0]}` : ''}</div>
          {cs.length ? <ul className="mt-1 space-y-1">{cs.map(c => <li key={c.id}><label className="flex cursor-pointer items-start gap-2 text-[13.5px]"><input type="checkbox" className="mt-1" checked={sel.includes(c.id)} onChange={e => setSel(e.target.checked ? [...sel, c.id] : sel.filter(x => x !== c.id))} /><span><span className="font-[family-name:var(--font-app-mono)] text-[11.5px] text-sky">{c.t != null ? fmtT(c.t) : '–'}</span> {c.body} <span className="text-ink-3">· {c.author}</span></span></label></li>)}</ul>
            : <p className="mt-1 text-[12.5px] text-ink-3">{s.line?.caption || 'Geen opmerkingen'}</p>}</div></li>; })}</ol>
      {!openComments.length ? <p className="text-[13px] text-ink-3">Geen open opmerkingen: je kunt de scènes wel zelf aanpassen.</p> : null}
      <Err error={err} />
      <div className="flex flex-wrap justify-end gap-2"><Btn type="button" v="light" onClick={onClose}>Annuleer</Btn><Btn type="button" v="light" onClick={manual}>Zelf per scène aanpassen</Btn><Btn busy={busy === 'propose'} disabled={!sel.length || !!busy} onClick={propose}><Sparkles size={15} /> {busy === 'propose' ? 'Director denkt na…' : 'Voorstel van de director'}</Btn></div>
    </div>
    : <form onSubmit={apply} className="space-y-4">
      {warnings.length ? <div className="space-y-1 rounded-2xl bg-[#FFF4DE] px-4 py-3 text-[13px] text-ink-2">{warnings.map((w, i) => <div key={i} className="flex gap-2"><AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber" />{w}</div>)}</div> : null}
      <div ref={listRef} className="space-y-3">{view.scenes.map((s: Scene) => {
        const dirty = sceneChanged(s); const after = preview && !stale ? preview.stills[s.i] : null;
        const cs = s.comments.filter(c => !c.resolved);
        return <section key={s.i} data-scene={s.i} className={cx('scroll-mt-4 rounded-3xl p-4', dirty ? 'bg-sky-soft/60 shadow-[inset_0_0_0_1.5px_var(--color-sky)]' : 'bg-white shadow-[inset_0_0_0_1px_rgba(14,26,32,.08)]')}>
          <div className="mb-3 flex flex-wrap items-center gap-2"><h4 className="text-[16px]">{sceneLabel(s)}</h4>{s.story ? <span className="text-[12.5px] text-ink-3">{s.story}</span> : null}<span className="ml-auto flex gap-1.5">{cs.length ? <span className="chip chip-amber">{cs.length} opmerking{cs.length > 1 ? 'en' : ''}</span> : null}{dirty ? <span className="chip chip-sky">gewijzigd</span> : null}</span></div>
          <div className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-5">
          {/* left: what the scene looks like now, and after the change once there is a preview */}
          <div className="mb-3 space-y-2 lg:mb-0">
            <figure><figcaption className="label mb-1">{after ? 'Nu' : 'Zo ziet de scène eruit'}</figcaption><Still src={s.still} alt={`scène ${s.i + 1} nu`} /></figure>
            {after ? <figure><figcaption className="label mb-1 text-sky">Na je wijziging</figcaption><Still src={after} alt={`scène ${s.i + 1} na`} ring /></figure>
              : dirty ? <p className="rounded-2xl border border-dashed border-sky/40 px-3 py-2 text-[12px] text-ink-2">{stale || !preview ? 'Gewijzigd. Klik onderaan op "Voorbeeld" om deze scène opnieuw te zien.' : 'Ziet er hetzelfde uit: alleen tekst of stem gewijzigd.'}</p> : null}
          </div>
          {/* right: ask, history, comments, the line and the fields of this scene */}
          <div className="min-w-0">
          <div className="mb-3 flex gap-2"><input className="inp flex-1" value={ask[s.i] || ''} onChange={e => setAsk(a => ({ ...a, [s.i]: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); promptScene(s.i); } }} placeholder={`Wat moet er anders in scène ${s.i + 1}? Bijv. "maak de kop korter" of "verander X naar Y"`} aria-label={`opdracht voor scène ${s.i + 1}`} disabled={asking !== null} />
            <Btn type="button" sm busy={asking === s.i} disabled={asking !== null || !(ask[s.i] || '').trim()} onClick={() => promptScene(s.i)}><Wand2 size={14} /> Pas aan</Btn></div>
          {(hist[s.i] || []).length ? <ul className="mb-3 space-y-1.5">{hist[s.i].map((h, k) => <li key={k} className={cx('rounded-2xl bg-white/80 p-2.5 text-[13px]', h.undone && 'opacity-50')}>
            <div className="flex items-start gap-2"><span className="min-w-0 flex-1"><span className="font-medium">“{h.prompt}”</span> <span className="text-ink-3">· {h.by === 'regel' ? 'tekstwissel, gratis' : h.by === 'director' ? `director${h.cost ? `, ≈ $${h.cost.toFixed(3)}` : ''}` : 'niet uitgevoerd'}</span></span>{!h.undone && (Object.keys(h.fields).length || h.line) ? <button type="button" onClick={() => undoPrompt(s.i, k)} className="shrink-0 text-[12px] text-ink-3 hover:text-ink">ongedaan maken</button> : null}</div>
            {h.how ? <p className="mt-1 text-ink-2">{h.how}</p> : null}
            {h.outOfScope ? <p className="mt-1 text-amber">{h.outOfScope}</p> : null}
            {h.alsoScenes?.length ? <p className="mt-1 text-[12px] text-ink-3">Verandert ook scène {h.alsoScenes.map((x: number) => x + 1).join(', ')} (gedeeld veld).</p> : null}
            {h.warnings?.map((w: string, j: number) => <p key={j} className="mt-1 flex gap-1.5 text-[12px] text-amber"><AlertTriangle size={12} className="mt-0.5 shrink-0" />{w}</p>)}</li>)}</ul> : null}
          {echo[s.i]?.length ? <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl bg-[#FFF4DE] px-3 py-2.5 text-[13px]"><span className="min-w-0 flex-1">Consistent houden: {[...new Set(echo[s.i].map((e: any) => `“${e.from}” → “${e.to}”`))].join(', ')} staat ook in {[...new Set(echo[s.i].flatMap((e: any) => e.scenes))].sort((a: any, b: any) => a - b).map((x: any) => `scène ${x + 1}`).join(', ') || 'de video'}.</span><Btn type="button" sm v="light" onClick={() => applyEchoes(s.i, echo[s.i])}>Overal aanpassen</Btn><button type="button" onClick={() => setEcho(e => ({ ...e, [s.i]: [] }))} className="text-[12px] text-ink-3">negeren</button></div> : null}
          {cs.length ? <ul className="mb-3 space-y-1.5">{cs.map(c => { const ch = changes.find(x => x.comment_id === c.id); const o = ch ? OUTCOME[ch.outcome] || OUTCOME.declined : null; return <li key={c.id} className="rounded-2xl bg-white/80 p-2.5 text-[13px]"><div className="flex items-start gap-2"><span className="font-[family-name:var(--font-app-mono)] text-[11.5px] text-sky">{c.t != null ? fmtT(c.t) : '–'}</span><span className="min-w-0 flex-1">“{c.body}” <span className="text-ink-3">· {c.author}</span></span>{o ? <span className={cx('chip shrink-0', o.cls)}>{o.label}</span> : null}</div>{ch ? <p className="mt-1 pl-9 text-ink-2">{ch.how}</p> : null}</li>; })}</ul> : null}
          {s.line ? <div className="mt-3"><div className="grid gap-2 sm:grid-cols-2">
            {/* each box carries its own label, so they stay paired when the columns stack on a phone */}
            <label className="block"><Label className="mb-1">Gesproken</Label><textarea className={cx('inp min-h-[56px] text-[13.5px]', lineChanged(s.i) && 'ring-2 ring-sky')} value={script[s.i]?.vo || ''} onChange={e => setLine(s.i, { ...script[s.i], vo: e.target.value })} aria-label={`gesproken scène ${s.i + 1}`} /></label>
            <label className="block"><Label className="mb-1">Ondertitel</Label><textarea className={cx('inp min-h-[56px] text-[13.5px]', lineChanged(s.i) && 'ring-2 ring-sky')} value={script[s.i]?.caption || ''} onChange={e => setLine(s.i, { ...script[s.i], caption: e.target.value })} aria-label={`ondertitel scène ${s.i + 1}`} /></label></div>
            {lineChanged(s.i) ? <p className="mt-1 text-[12px] text-ink-3 line-through">{before.script[s.i]?.vo}</p> : null}</div> : null}
          {s.fields.length ? <div className="mt-3 grid gap-2.5 sm:grid-cols-2">{s.fields.map(k => <DataField key={k} k={k} value={data[k]} was={before.data?.[k]} changed={!!fieldChanged(k)} onChange={val => setField(k, val)} shared={view.scenes.filter((x: Scene) => x.fields.includes(k)).length > 1} />)}</div>
            : <p className="mt-3 text-[12.5px] text-ink-3">Deze scène heeft geen eigen velden: wat je ziet ligt vast in de template{s.line ? ', alleen de tekst hierboven is aan te passen' : ''}. Een visuele wijziging hier vraagt engine-werk.</p>}
          </div></div>
        </section>; })}</div>

      {view.global.length ? <section className="rounded-3xl bg-white p-4 shadow-[inset_0_0_0_1px_rgba(14,26,32,.08)]"><h4 className="mb-1 text-[16px]">Hele video</h4><p className="mb-3 text-[12.5px] text-ink-3">Deze velden zie je in (bijna) elke scène.</p><div className="grid gap-2.5 sm:grid-cols-2">{view.global.map((k: string) => <DataField key={k} k={k} value={data[k]} was={before.data?.[k]} changed={!!fieldChanged(k)} onChange={val => setField(k, val)} />)}</div></section> : null}
      {view.unused.length ? <details className="rounded-3xl bg-white/60 p-4 text-[13px]"><summary className="cursor-pointer font-medium">Niet zichtbaar in deze template · {view.unused.length}</summary><p className="mt-2 text-ink-3">De engine tekent deze velden nergens; aanpassen verandert niets in beeld: {view.unused.join(', ')}.</p></details> : null}
      <Field label="Titel"><input className="inp" value={title} onChange={e => setTitle(e.target.value)} /></Field>
      {preview && !stale && preview.invisible?.length ? <p className="text-[12.5px] text-amber">Gewijzigd maar niet zichtbaar: {preview.invisible.join(', ')}</p> : null}
      <Err error={err} />
      <div className="sticky bottom-0 -mx-6 flex flex-wrap items-center justify-end gap-2 border-t border-edge bg-[#FAFAF8]/95 px-6 py-3 backdrop-blur md:-mx-7 md:px-7">
        <span className="mr-auto text-[13px] text-ink-3">{dirtyCount ? `${dirtyCount} scène${dirtyCount > 1 ? 's' : ''} gewijzigd` : 'Nog niets gewijzigd'}{spent.n ? ` · director ${spent.n}× ≈ $${spent.cost.toFixed(3)}` : ''}</span>
        <Btn type="button" v="light" onClick={() => setStep('pick')}>Terug</Btn>
        <Btn type="button" v="light" busy={busy === 'preview'} disabled={!dirtyCount || !!busy} onClick={doPreview}><Eye size={15} /> {preview && !stale ? 'Voorbeeld is actueel' : 'Voorbeeld'}</Btn>
        <Btn type="submit" busy={busy === 'apply'} disabled={!!busy || (!dirtyCount && title === before.title)}><Check size={15} /> Toepassen en renderen</Btn>
      </div>
    </form>}
  </Modal>;
}

/** "choiceA" → "choice A", "hookChip" → "hook chip": readable without a hand-kept list per template. */
const fieldLabel = (k: string) => { const w = k.replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/_/g, ' ').toLowerCase().replace(/ ([a-z])$/, (_m, c) => ' ' + c.toUpperCase()); return w.charAt(0).toUpperCase() + w.slice(1); };
/** A scene still that never shows a broken image: a quiet placeholder when there is none or it fails to load. */
function Still({ src, alt, ring }: { src: string | null | undefined; alt: string; ring?: boolean }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  return src && !bad ? <img src={src} alt={alt} onError={() => setBad(true)} className={cx('aspect-video w-full rounded-2xl object-cover', ring && 'ring-2 ring-sky')} />
    : <div className="grid aspect-video place-items-center rounded-2xl bg-ink/[0.05] text-[12px] text-ink-3">Nog geen beeld van deze scène</div>;
}
/** One data field: text, number or (for lists and objects) JSON. Shows the old value when it changed. */
function DataField({ k, value, was, changed, onChange, shared }: { k: string; value: any; was: any; changed: boolean; onChange: (v: any) => void; shared?: boolean }) {
  const complex = value !== null && typeof value === 'object';
  const [text, setText] = useState(() => complex ? JSON.stringify(value, null, 1) : ''); const [bad, setBad] = useState(false);
  useEffect(() => { if (complex) { setText(JSON.stringify(value, null, 1)); setBad(false); } }, [JSON.stringify(value)]);
  const ring = cx(changed && 'ring-2 ring-sky', bad && 'ring-2 ring-rose');
  return <label className={cx('block', complex && 'sm:col-span-2')}>
    <span className="mb-1 flex items-baseline justify-between gap-2"><span className="text-[12.5px] font-medium text-ink-2" title={k}>{fieldLabel(k)}</span>{shared ? <span className="text-[11px] text-ink-3">ook in andere scènes</span> : null}</span>
    {complex ? <textarea className={cx('inp min-h-[90px] font-[family-name:var(--font-app-mono)] text-[12px]', ring)} value={text} spellCheck={false} onChange={e => { setText(e.target.value); try { onChange(JSON.parse(e.target.value)); setBad(false); } catch { setBad(true); } }} />
      : typeof value === 'number' ? <input type="number" step="any" className={cx('inp', ring)} value={value} onChange={e => onChange(e.target.value === '' ? 0 : +e.target.value)} />
      : typeof value === 'boolean' ? <input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} />
      : String(value ?? '').length > 60 ? <textarea className={cx('inp min-h-[56px] text-[13.5px]', ring)} value={value ?? ''} onChange={e => onChange(e.target.value)} />
      : <input className={cx('inp', ring)} value={value ?? ''} onChange={e => onChange(e.target.value)} placeholder={value === undefined ? 'leeg = standaardtekst van de template' : undefined} />}
    {bad ? <span className="mt-1 block text-[11.5px] text-rose">Geen geldige JSON</span> : changed && !complex ? <span className="mt-1 block truncate text-[11.5px] text-ink-3 line-through">{String(was ?? '')}</span> : null}
  </label>;
}

/** Earlier jobs of a video (saved whenever feedback was applied or a version restored). */
export function VersionsPanel({ v, onRestored }: { v: any; onRestored: (msg: string) => void }) {
  const { data, reload } = useFetch<any[]>(`/api/videos/${v.id}/versions`, [v.id, v.updated_at]);
  const [busy, setBusy] = useState<string | null>(null);
  if (!data?.length) return null;
  const busyVideo = ['queued', 'directing', 'rendering', 'qa'].includes(v.status);
  const restore = async (ver: any) => {
    if (!confirm(`Versie ${ver.n} terugzetten? De huidige versie wordt eerst bewaard.`)) return;
    setBusy(ver.id); try { await api.post(`/api/videos/${v.id}/versions/${ver.id}/restore`); reload(); onRestored(`Versie ${ver.n} teruggezet; opnieuw renderen`); } catch (e: any) { onRestored(e.message); } finally { setBusy(null); }
  };
  return <Panel className="rise-4"><div className="mb-3 flex items-center gap-2"><History size={16} className="text-sky" /><h3 className="text-[18px]">Versies</h3><span className="text-ink-3">{data.length}</span></div>
    <ul className="space-y-1">{data.map(ver => <li key={ver.id} className="flex items-center gap-3 rounded-2xl p-2 hover:bg-white/60"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink/[0.06] font-[family-name:var(--font-app-mono)] text-[12px]">v{ver.n}</span><span className="min-w-0 flex-1"><span className="block truncate text-[13.5px]">{ver.note}{ver.comment_ids.length ? ` · ${ver.comment_ids.length} opmerking(en)` : ''}</span><span className="block text-[12px] text-ink-3">{ver.by || 'onbekend'} · {fmtDate(ver.created_at)}</span></span><Btn sm v="light" busy={busy === ver.id} disabled={busyVideo} onClick={() => restore(ver)} title="Terugzetten"><RotateCcw size={13} /></Btn></li>)}</ul></Panel>;
}
