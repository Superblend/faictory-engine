// Studio project: brief → concept → script → beat sheet → storyboard → production → review → delivered.
// The engine drafts, EVA polishes, the client approves each gate. A client change goes to EVA, never straight back to the AI.
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, MessageSquare, Film, Pencil, Sparkles, Lightbulb, BookPlus } from 'lucide-react';
import { RuleModal } from '../feedback';
import { api, useFetch, fmtDate, cx } from '../api';
import { Avatar, Btn, Empty, Err, Field, Label, Modal, Panel, Spinner, Stages, Status, useToast, STATUS_UI } from '../kit';
import { useMe } from '../main';
import { VideoGrid } from './ClientHome';
import { label as evLabel } from './AgencyOverview';

const STAGES = ['Briefing', 'Concept', 'Script', 'Beat sheet', 'Storyboard', 'Productie', 'Review', 'Opgeleverd'];
const stageOf = (s: string) => s === 'brief' ? 0 : s === 'concept' ? 1 : ['scripting', 'script_review'].includes(s) ? 2 : ['beating', 'beats'].includes(s) ? 3 : s === 'storyboard_review' ? 4 : ['production', 'needs_look'].includes(s) ? 5 : s === 'review' ? 6 : 7;
const GATE: Record<string, [string, string, string]> = {
  concept: ['Het concept is klaar', 'Keur het concept goed', 'Daarna schrijft de director het script.'],
  script_review: ['Het script is klaar', 'Keur het script goed', 'Daarna maakt de director de beat sheet.'],
  beats: ['Beat sheet controleren', 'Vrijgeven voor de klant', 'EVA checkt per beat: motion graphics of personage, en waarom. Daarna ziet de klant het storyboard.'],
  storyboard_review: ['Het storyboard is klaar', 'Keur het storyboard goed', 'Dan bouwt EVA de film in de engine.'],
  review: ['De film is klaar', 'Keur de film goed', 'Daarna wordt hij opgeleverd.'],
};
const MODE: Record<string, [string, string]> = { mg: ['Motion graphics', 'chip-sky'], ui: ['Interface', 'chip-ink'], pov: ['POV', 'chip-amber'], character: ['Personage', 'chip-violet'], data: ['Data', 'chip-good'], map: ['Kaart', 'chip-good'] };

export default function ProjectPage() {
  const { id } = useParams(); const { me } = useMe(); const nav = useNavigate();
  const { data: p, loading, error, reload } = useFetch<any>(`/api/projects/${id}`, [id], 4000);
  const [busy, setBusy] = useState(false); const [changes, setChanges] = useState(false); const [body, setBody] = useState(''); const [cbody, setCbody] = useState(''); const [edit, setEdit] = useState<string | null>(null); const [attach, setAttach] = useState(false);
  const { toast, el } = useToast(); const [ruleFor, setRuleFor] = useState<any>(null);
  if (loading && !p) return <Spinner />; if (error) return <Err error={error} />;
  const agency = !!me.can?.agency;
  const act = async (fn: () => Promise<any>, msg: string) => { setBusy(true); try { await fn(); toast(msg); reload(); } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  const gate = GATE[p.status]; const agencyGate = p.status === 'beats';
  const canGate = !!gate && me.can?.approve && (!agencyGate || me.can?.produce);
  const engineBusy = ['brief', 'scripting', 'beating'].includes(p.status);
  const canAttach = me.can?.produce && ['storyboard_review', 'production', 'needs_look'].includes(p.status) && !p.video;
  return <>
    <div className="mb-5 flex flex-wrap items-center gap-2 rise"><button onClick={() => nav(-1)} className="b b-light b-sm"><ArrowLeft size={14} /> Terug</button><Status s={p.status} client={!agency} /><span className="chip no-dot chip-ink capitalize">{p.tier}</span><span className="text-[13px] text-ink-3">Studio · {p.brief?.length || 75} seconden</span></div>
    <h1 className="mb-6 text-[30px] leading-[1.05] sm:text-[44px] rise">{p.title}</h1>

    <div className="mb-3 grid gap-3 lg:grid-cols-3">
      <Panel className="flex flex-col justify-between gap-6 rise lg:col-span-2">
        <div className="flex items-center justify-between"><h3 className="text-[18px]">Waar staan we</h3><span className="text-[13px] text-ink-3">bijgewerkt {fmtDate(p.updated_at)}</span></div>
        <Stages steps={STAGES} at={stageOf(p.status)} done={p.status === 'delivered'} />
      </Panel>
      <div className="panel-dark flex flex-col p-6 rise-2">
        {gate ? <><h3 className="text-[22px] leading-tight">{gate[0]}</h3><p className="mt-2 text-[13.5px] text-white/55">{gate[2]}</p>
          <div className="mt-auto grid gap-2 pt-5">{canGate ? <Btn v="white" busy={busy} onClick={() => act(() => api.post(`/api/projects/${p.id}/approve`), 'Goedgekeurd')}><Check size={16} /> {gate[1]}</Btn> : <p className="text-[13px] text-white/45">{agencyGate ? 'EVA controleert de beat sheet.' : 'Wacht op de klant.'}</p>}{me.can?.approve ? <Btn v="glass" onClick={() => { setBody(''); setChanges(true); }}><MessageSquare size={16} /> Wijziging vragen</Btn> : null}</div></>
          : engineBusy ? <><h3 className="text-[22px] leading-tight">De director is bezig</h3><p className="mt-2 text-[13.5px] text-white/55">{STATUS_UI[p.status]?.label}. Dit duurt ongeveer een halve minuut.</p><div className="mt-auto pt-5"><div className="h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full w-1/3 animate-pulse rounded-full bg-sky" /></div></div></>
          : p.status === 'delivered' ? <><span className="grid size-10 place-items-center rounded-full bg-sky"><Check size={18} /></span><h3 className="mt-4 text-[22px]">Opgeleverd</h3></>
          : <><h3 className="text-[22px] leading-tight">{p.status === 'needs_look' ? 'Bij EVA' : 'In productie'}</h3><p className="mt-2 text-[13.5px] text-white/55">{agency ? (canAttach ? 'Bouw de film in Claude Code op de film-kit en koppel de job hier.' : 'De engine rendert; de film verschijnt hieronder.') : 'EVA bouwt de film. De eerste versie verschijnt hier, met opmerkingen op de seconde.'}</p>{canAttach ? <div className="mt-auto pt-5"><Btn v="white" onClick={() => setAttach(true)} className="w-full"><Film size={16} /> Koppel engine-job</Btn></div> : null}</>}
      </div>
    </div>

    <div className="grid gap-3 lg:grid-cols-3">
      <div className="min-w-0 space-y-3 lg:col-span-2">
        {p.video ? <section className="rise"><VideoGrid videos={[p.video]} client={!agency} /></section> : null}

        {p.concept ? <Phase title="Concept" onEdit={me.can?.produce ? () => setEdit('concept') : undefined} active={p.status === 'concept'}>
          <p className="text-[22px] leading-snug tracking-[-0.02em]">{p.concept.logline}</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">{[['Het ene idee', p.concept.oneIdea], ['Beeld', p.concept.analogy], ['Rode draad', p.concept.thread], ['Wereld', p.concept.world], ['Personages', p.concept.characters], ['Stijl', `${p.concept.stylePack} · ${p.concept.durationSec} s`]].map(([k, v]) => <div key={k as string} className="rounded-3xl bg-white/70 p-4"><Label className="mb-1">{k}</Label><div className="text-[14px] text-ink">{v}</div></div>)}</div>
          <div className="mt-3 flex gap-3 rounded-3xl bg-sky-soft/70 p-4"><Lightbulb size={18} className="mt-0.5 shrink-0 text-sky" /><div><Label className="mb-1">Hook · eerste 2 seconden</Label><div className="text-[14px]">{p.concept.hook}</div></div></div>
          <ol className="mt-5 space-y-2">{p.concept.structure.map((s: string, i: number) => <li key={i} className="flex gap-3 text-[14.5px]"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-[11px] text-white">{i + 1}</span><span className="pt-0.5">{s}</span></li>)}</ol>
        </Phase> : null}

        {p.script ? <Phase title={`Script · ${p.script.lines.length} regels`} onEdit={me.can?.produce ? () => setEdit('script') : undefined} active={p.status === 'script_review'}>
          <ol className="-mx-6">{p.script.lines.map((l: any, i: number) => <li key={i} className="grid gap-1 border-t border-edge px-6 py-3.5 sm:grid-cols-[2.5rem_1fr]"><span className="font-[family-name:var(--font-app-mono)] text-[12px] text-sky">{String(i + 1).padStart(2, '0')}</span><div><div className="text-[15.5px]">{l.caption}</div>{l.vo !== l.caption ? <div className="mt-0.5 text-[12.5px] text-ink-3">gesproken: {l.vo}</div> : null}<div className="mt-1 text-[12.5px] text-ink-3">De kijker begrijpt: {l.intent}</div></div></li>)}</ol>
        </Phase> : null}

        {p.beats ? <Phase title={`Beat sheet · ${p.beats.beats.length} beats`} onEdit={me.can?.produce ? () => setEdit('beats') : undefined} active={['beats', 'storyboard_review'].includes(p.status)}>
          <p className="mb-4 text-[13.5px] text-ink-2">Per beat: wat de kijker moet begrijpen, wat er in beeld komt, en waarom motion graphics of een personage. Dit storyboard keur je goed voordat er gerenderd wordt.</p>
          <div className="grid gap-2 md:grid-cols-2">{p.beats.beats.map((b: any) => { const m = MODE[b.mode] || [b.mode, 'chip-ink']; return <div key={b.n} className="flex flex-col gap-3 rounded-3xl bg-white/75 p-4 shadow-[inset_0_0_0_1px_rgba(14,26,32,.05)]">
            <div className="flex items-center justify-between"><span className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-full bg-ink text-[12px] text-white">{b.n}</span><span className="font-[family-name:var(--font-app-mono)] text-[11.5px] text-ink-3">{b.seconds}s</span></span><span className={`chip ${m[1]}`}>{m[0]}</span></div>
            <div className="text-[15px] font-medium leading-snug">{b.understand}</div>
            <div className="text-[13.5px] text-ink-2">{b.visual}</div>
            <div className="mt-auto border-t border-edge pt-2.5 text-[12.5px] text-ink-3"><span className="text-ink-2">Waarom:</span> {b.why}<br />{b.transitionIn} · {b.sfx}{b.textOnScreen ? ` · “${b.textOnScreen}”` : ''}</div>
          </div>; })}</div>
        </Phase> : null}

        {!p.concept && engineBusy ? <Panel className="flex items-center gap-3 text-ink-2"><span className="size-4 animate-spin rounded-full border-2 border-sky border-t-transparent" /> De director schrijft het concept op basis van de briefing en het merkprofiel.</Panel> : null}
        {!p.concept && !engineBusy ? <Empty icon={<Sparkles size={20} />} title="Nog geen concept" /> : null}
      </div>

      <div className="min-w-0 space-y-3">
        <Panel className="rise-2"><div className="mb-3 flex items-center justify-between"><h3 className="text-[18px]">Briefing</h3>{me.can?.produce ? <button onClick={() => setEdit('brief')} className="b b-white b-icon b-sm" aria-label="Bewerk briefing"><Pencil size={13} /></button> : null}</div>
          <dl className="space-y-3 text-[13.5px]">{[['Doel', p.brief.goal], ['Publiek', p.brief.audience], ['Boodschap', p.brief.message], ['Moet erin', p.brief.mustInclude], ['Niet', p.brief.mustAvoid], ['Call-to-action', p.brief.cta], ['Materiaal', p.brief.material], ['Notities', p.brief.notes]].filter(x => x[1]).map(([k, v]) => <div key={k}><dt className="label mb-0.5">{k}</dt><dd className="whitespace-pre-line text-ink">{v}</dd></div>)}</dl></Panel>
        <Panel className="rise-3"><h3 className="mb-4 text-[18px]">Opmerkingen</h3>
          <ul className="mb-4 space-y-4">{p.comments.length ? p.comments.map((c: any) => <li key={c.id} className="flex gap-3"><Avatar name={c.author} size={30} /><div className="min-w-0"><div className="text-[12.5px] text-ink-3"><span className="font-medium text-ink">{c.author}</span> · {STATUS_UI[c.phase]?.label || c.phase} · {fmtDate(c.created_at)}</div><div className="mt-0.5 text-[14px]">{c.body}</div>{me.can?.feedback ? <button onClick={() => setRuleFor(c)} className="mt-1 inline-flex items-center gap-1 text-[12px] text-ink-3 hover:text-ink"><BookPlus size={12} /> {c.rule_id ? 'nog een regel' : 'maak regel'}</button> : null}</div></li>) : <li className="text-[13.5px] text-ink-3">Nog geen opmerkingen.</li>}</ul>
          <form onSubmit={async (e: FormEvent) => { e.preventDefault(); if (!cbody.trim()) return; await act(() => api.post('/api/comments', { project_id: p.id, phase: p.status, body: cbody }), 'Geplaatst'); setCbody(''); }} className="space-y-2"><textarea className="inp min-h-[76px]" value={cbody} onChange={e => setCbody(e.target.value)} placeholder="Opmerking bij deze stap" /><div className="flex justify-end"><Btn sm type="submit" disabled={!cbody.trim()} busy={busy}>Plaats</Btn></div></form></Panel>
        <Panel className="p-0 rise-4"><div className="px-6 pb-2 pt-5"><h3 className="text-[18px]">Verloop</h3></div><ul>{p.events.slice(0, 10).map((e: any) => <li key={e.id} className="flex gap-4 border-t border-edge px-6 py-2.5 text-[13px]"><span className="w-[84px] shrink-0 font-[family-name:var(--font-app-mono)] text-[11px] text-ink-3">{fmtDate(e.created_at)}</span><span className="text-ink-2">{evLabel(e)}</span></li>)}</ul></Panel>
      </div>
    </div>

    <Modal open={changes} onClose={() => setChanges(false)} title="Wat moet er anders?"><form onSubmit={async e => { e.preventDefault(); await act(() => api.post(`/api/projects/${p.id}/changes`, { body }), 'Doorgegeven'); setChanges(false); }} className="space-y-4"><p className="text-[14px] text-ink-2">{agency ? 'Als EVA stuur je deze stap terug naar de director met jouw notitie.' : 'Je opmerking gaat naar het EVA-team. Zij passen het aan en leggen het opnieuw aan je voor.'}</p><textarea className="inp min-h-[130px]" autoFocus value={body} onChange={e => setBody(e.target.value)} /><div className="flex justify-end gap-2"><Btn type="button" v="light" onClick={() => setChanges(false)}>Annuleer</Btn><Btn type="submit" busy={busy} disabled={!body.trim()}>Verstuur</Btn></div></form></Modal>
    <Modal open={attach} onClose={() => setAttach(false)} title="Engine-job koppelen" wide><AttachForm p={p} onDone={() => { setAttach(false); reload(); }} /></Modal>
    {edit ? <EditJson p={p} what={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} /> : null}
    {me.can?.feedback ? <RuleModal open={!!ruleFor} onClose={() => setRuleFor(null)} comment={ruleFor} onSaved={msg => { setRuleFor(null); toast(msg); reload(); }} /> : null}
    {el}
  </>;
}

const Phase = ({ title, children, onEdit, active }: { title: string; children: any; onEdit?: () => void; active?: boolean }) => <Panel className={cx('rise', active && 'shadow-[0_2px_20px_rgba(14,26,32,.06),inset_0_0_0_2px_#179ED9]')}>
  <div className="mb-4 flex items-center justify-between gap-3"><div className="flex items-center gap-2"><h2 className="text-[22px]">{title}</h2>{active ? <span className="chip chip-sky">nu aan de beurt</span> : null}</div>{onEdit ? <button onClick={onEdit} className="b b-white b-sm"><Pencil size={13} /> Bewerk</button> : null}</div>{children}</Panel>;

function AttachForm({ p, onDone }: { p: any; onDone: () => void }) {
  const { data: templates } = useFetch<any[]>('/api/templates');
  const [mode, setMode] = useState<'job' | 'template'>('job'); const [jobId, setJobId] = useState(''); const [template, setTemplate] = useState('vacancy-journey'); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(null); try { await api.post(`/api/projects/${p.id}/attach`, mode === 'job' ? { job_id: jobId } : { template }); onDone(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  return <form onSubmit={submit} className="space-y-4">
    <p className="text-[14px] text-ink-2">Een Studio-film is een eigen template op de film-kit. Koppel het jobbestand dat je in Claude Code bouwde, of start vanaf een bestaande template.</p>
    <div className="grid grid-cols-2 gap-2">{([['job', 'Bestaand jobbestand'], ['template', 'Vanuit een template']] as const).map(([k, l]) => <button type="button" key={k} onClick={() => setMode(k)} className={cx('h-11 rounded-2xl text-[14px] font-medium', mode === k ? 'bg-ink text-white' : 'bg-white shadow-[inset_0_0_0_1px_rgba(14,26,32,.08)]')}>{l}</button>)}</div>
    {mode === 'job' ? <Field label="jobs/<id>.json"><select className="inp" value={jobId} onChange={e => setJobId(e.target.value)}><option value="">Kies een job…</option>{(p.jobsAvailable || []).map((j: string) => <option key={j} value={j}>{j}</option>)}</select></Field>
      : <Field label="Template"><select className="inp" value={template} onChange={e => setTemplate(e.target.value)}>{(templates || []).filter(t => t.status === 'production' && t.product === 'factory').map(t => <option key={t.id} value={t.id}>{t.label} ({t.id})</option>)}</select></Field>}
    <Err error={err} /><div className="flex justify-end"><Btn type="submit" busy={busy} disabled={mode === 'job' && !jobId}><Sparkles size={16} /> In productie</Btn></div></form>;
}

function EditJson({ p, what, onClose, onSaved }: { p: any; what: string; onClose: () => void; onSaved: () => void }) {
  const [txt, setTxt] = useState(''); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => setTxt(JSON.stringify(p[what], null, 2)), [p, what]);
  const save = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(null); try { await api.patch(`/api/projects/${p.id}`, { [what]: JSON.parse(txt) }); onSaved(); } catch (e: any) { setErr(e instanceof SyntaxError ? 'Geen geldige JSON' : e.message); } finally { setBusy(false); } };
  const names: Record<string, string> = { brief: 'Briefing', concept: 'Concept', script: 'Script', beats: 'Beat sheet' };
  return <Modal open onClose={onClose} title={`${names[what] || what} bewerken`} wide><form onSubmit={save} className="space-y-4"><textarea className="inp min-h-[440px] font-[family-name:var(--font-app-mono)] text-[12px]" value={txt} onChange={e => setTxt(e.target.value)} spellCheck={false} /><Err error={err} /><div className="flex justify-end gap-2"><Btn type="button" v="light" onClick={onClose}>Annuleer</Btn><Btn type="submit" busy={busy}>Opslaan</Btn></div></form></Modal>;
}
