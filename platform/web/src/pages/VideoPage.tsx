// Review one video: player (or storyboard), beat timeline, storyboard strip, script; right column: the decision, QA ring, comments, files.
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Download, MessageSquare, RotateCcw, Wand2, AlertTriangle, Info, CheckCircle2, Film, Sparkles, BookPlus } from 'lucide-react';
import { api, useFetch, fmtDate, fmtT, cx } from '../api';
import { Avatar, Btn, Err, Field, Modal, Panel, Ring, Spinner, Status, useToast, isBusy, Label } from '../kit';
import { useMe } from '../main';
import { RuleModal, RevisionModal, VersionsPanel } from '../feedback';

export default function VideoPage() {
  const { id } = useParams(); const { me } = useMe(); const nav = useNavigate();
  const { data: v, loading, error, reload } = useFetch<any>(`/api/videos/${id}`, [id], 3000);
  const [t, setT] = useState(0); const [fmt, setFmt] = useState<string | null>(null); const [changes, setChanges] = useState(false); const [body, setBody] = useState(''); const [cbody, setCbody] = useState(''); const [busy, setBusy] = useState(false); const [edit, setEdit] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null); const { toast, el } = useToast();
  // owner-only feedback tools (?verwerk=1 opens the revision straight from the Feedback page)
  const [params, setParams] = useSearchParams(); const [revise, setRevise] = useState(false); const [ruleFor, setRuleFor] = useState<any>(null);
  useEffect(() => { if (v && params.get('verwerk') === '1' && me.can?.feedback && v.job && !isBusy(v.status)) { setRevise(true); setParams({}, { replace: true }); } }, [v?.id, params]);
  useEffect(() => { if (v && !fmt && v.outputs?.length) setFmt(v.outputs[0].format); }, [v, fmt]);
  const still = useMemo(() => { const st: any[] = v?.stills || []; if (!st.length) return null; let best = st[0]; for (const s of st) if (Math.abs(s.t - t) < Math.abs(best.t - t)) best = s; return best; }, [v?.stills, t]);
  if (loading && !v) return <Spinner />; if (error) return <Err error={error} />;
  const agency = !!me.can?.agency;
  const out = v.outputs.find((o: any) => o.format === fmt) || v.outputs[0];
  const beats: any[] = v.probe?.beats || []; const dur = v.probe?.duration || v.duration || 1;
  const storyboard = v.stills.filter((s: any) => s.storyboard);
  const curBeat = beats.findIndex(b => t >= b.t0 && t < b.t1);
  const seek = (x: number) => { setT(x); if (videoRef.current) videoRef.current.currentTime = x; };
  const act = async (fn: () => Promise<any>, msg: string) => { setBusy(true); try { await fn(); toast(msg); reload(); } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  const busyStatus = isBusy(v.status);
  const canApprove = me.can?.approve && (agency ? ['review', 'changes'] : ['review']).includes(v.status);  // needs_look has its own EVA panel (release / approve on behalf)
  const qa = v.qa || {}; const issues: any[] = qa.issues || [];
  const format = fmt || v.formats[0];
  const canRender = ['python', 'remote'].includes(me.system?.render); // this machine makes the mp4 itself (Python + ffmpeg)
  const noFit = !v.job && !busyStatus && ['needs_look', 'review', 'changes'].includes(v.status);  // the director refused the source: nothing was made
  const owner = !!me.can?.feedback; const openComments = v.comments.filter((c: any) => !c.resolved).length;
  // open comments first; resolved ones fold away so the work left is what you see
  const openList = v.comments.filter((c: any) => !c.resolved), doneList = v.comments.filter((c: any) => c.resolved);
  const commentRow = (c: any) => <li key={c.id} className="flex gap-3"><Avatar name={c.author} size={30} /><div className="min-w-0 flex-1">
    <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-ink-3"><span className="font-medium text-ink">{c.author}</span>{c.t != null ? <button onClick={() => seek(c.t)} className="rounded-full bg-sky-soft px-2 font-[family-name:var(--font-app-mono)] text-[11.5px] text-sky">{fmtT(c.t)}</button> : null}<span>{fmtDate(c.created_at)}</span>{agency && c.rule_id ? <span className="chip chip-violet">regel</span> : null}</div>
    <div className={cx('mt-0.5 text-[14px]', c.resolved && 'text-ink-3')}>{c.body}</div>
    <div className="mt-1 flex gap-3">{me.can?.produce ? <button onClick={() => act(() => api.post(`/api/comments/${c.id}/resolve`), c.resolved ? 'Heropend' : 'Opgelost')} className="text-[12px] text-ink-3 hover:text-ink">{c.resolved ? 'heropen' : 'markeer opgelost'}</button> : null}{owner ? <button onClick={() => setRuleFor(c)} className="inline-flex items-center gap-1 text-[12px] text-ink-3 hover:text-ink"><BookPlus size={12} /> maak regel</button> : null}</div>
  </div></li>;
  const comment = async (e: FormEvent) => { e.preventDefault(); if (!cbody.trim()) return; await act(() => api.post('/api/comments', { video_id: v.id, t: +t.toFixed(1), beat: curBeat >= 0 ? curBeat : null, body: cbody }), 'Opmerking geplaatst'); setCbody(''); };
  return <>
    <div className="mb-5 flex flex-wrap items-center gap-2 rise"><button onClick={() => nav(-1)} className="b b-light b-sm"><ArrowLeft size={14} /> Terug</button><Status s={v.status} client={!agency} /><span className="text-[13px] text-ink-3">{v.template} · {v.formats.join(' · ')}</span></div>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 rise"><div className="min-w-0"><h1 className="text-[30px] leading-[1.05] sm:text-[40px]">{v.title}</h1><p className="mt-2 text-[14px] text-ink-2">{v.duration ? `${Math.round(v.duration)} seconden · ` : ''}{v.credits || 0} credits · bijgewerkt {fmtDate(v.updated_at)}</p></div>
      {agency && me.can?.produce ? <div className="flex flex-wrap gap-2">{owner ? <Btn onClick={() => setRevise(true)} disabled={!v.job || busyStatus}><Sparkles size={15} /> Feedback per scène{openComments ? ` (${openComments})` : ''}</Btn> : null}<Btn v="light" onClick={() => setEdit(true)} disabled={!v.job}><Wand2 size={15} /> Script en data</Btn><Btn v="light" busy={busy} disabled={busyStatus} onClick={() => act(() => api.post(`/api/videos/${v.id}/retry`, { from: 'render' }), 'Opnieuw in productie')}><RotateCcw size={15} /> Opnieuw renderen</Btn>{v.stills.length ? <Btn v="light" disabled={busyStatus} onClick={() => act(() => api.post(`/api/videos/${v.id}/retry`, { from: 'qa' }), 'Kwaliteitscheck loopt opnieuw')} title="Alleen de automatische checks opnieuw, zonder te renderen"><CheckCircle2 size={15} /> Opnieuw controleren</Btn> : null}
        {busyStatus ? <p className="basis-full text-right text-[12.5px] text-ink-3">De video wordt gemaakt ({Math.round((v.progress || 0) * 100)}%). Aanpassen kan zodra hij klaar is.</p> : null}</div> : null}
    </div>

    <div className="grid gap-3 lg:grid-cols-3">
      <div className="min-w-0 space-y-3 lg:col-span-2">
        <div className="overflow-hidden rounded-[28px] bg-ink shadow-[0_20px_60px_-20px_rgba(14,26,32,.5)] rise">
          <div className={cx('relative mx-auto', format === '9:16' ? 'aspect-[9/16] max-h-[72vh]' : format === '1:1' ? 'aspect-square max-h-[72vh]' : 'aspect-video')}>
            {out ? <video ref={videoRef} key={out.mp4} src={out.mp4} controls playsInline className="h-full w-full bg-black" onTimeUpdate={e => setT((e.target as HTMLVideoElement).currentTime)} />
              : still ? <img src={still.url} alt="" className="h-full w-full object-contain" />
              : <div className="grid h-full place-items-center text-center text-white/60">{busyStatus ? <div><div className="mx-auto mb-3 size-6 animate-spin rounded-full border-2 border-sky border-t-transparent" />{v.step}</div> : noFit ? <div className="max-w-sm px-6"><Film size={28} className="mx-auto mb-3" /><p className="text-[14px]">Nog geen video: de bron paste niet bij dit videotype.</p></div> : <Film size={28} />}</div>}
            {busyStatus ? <div className="absolute inset-x-0 bottom-0 h-1 bg-white/10"><div className="h-full bg-sky transition-all duration-1000" style={{ width: `${Math.max(3, (v.progress || 0) * 100)}%` }} /></div> : null}
            {!out && still ? <div className="absolute left-4 top-4 flex flex-wrap gap-2"><span className="inline-flex h-7 items-center rounded-full bg-black/45 px-3 text-[12px] text-white backdrop-blur-md">Storyboard · {fmtT(still.t)}</span>{!v.hasVideo && !busyStatus ? <span className="inline-flex h-7 items-center rounded-full bg-white/85 px-3 text-[12px] text-ink backdrop-blur-md">{canRender ? 'Nog geen mp4: kies Opnieuw renderen' : 'De mp4 komt van de renderserver'}</span> : null}</div> : null}
          </div>
          {beats.length ? <div className="px-5 pb-5 pt-4">
            <div className="relative h-10 w-full cursor-pointer select-none" onClick={e => { const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * dur); }}>
              <div className="absolute inset-x-0 top-4 flex h-2 gap-[3px]">{beats.map((b, i) => <div key={i} className={cx('h-full rounded-full transition-colors', i === curBeat ? 'bg-sky' : i < curBeat ? 'bg-white/50' : 'bg-white/15')} style={{ width: `${((b.t1 - b.t0) / dur) * 100}%` }} title={`Beat ${i + 1}`} />)}</div>
              {v.comments.map((c: any) => c.t != null ? <span key={c.id} className="absolute top-0.5 size-3 -translate-x-1/2 rounded-full bg-amber ring-2 ring-ink" style={{ left: `${(c.t / dur) * 100}%` }} title={c.body} /> : null)}
              <div className="absolute top-2.5 h-5 w-[3px] -translate-x-1/2 rounded-full bg-white" style={{ left: `${(t / dur) * 100}%` }} />
            </div>
            <div className="flex items-center justify-between gap-4 text-[12.5px] text-white/60"><span className="shrink-0 whitespace-nowrap font-[family-name:var(--font-app-mono)]">{fmtT(t)} / {fmtT(dur)}</span><span className="truncate">{curBeat >= 0 ? `Beat ${curBeat + 1} · ${beats[curBeat].vo || ''}` : ''}</span></div>
          </div> : null}
        </div>

        {storyboard.length ? <Panel className="rise-2"><div className="mb-3 flex items-center justify-between"><h3 className="text-[18px]">Storyboard</h3><span className="text-[12.5px] text-ink-3">één still per beat</span></div>
          <div className="-mx-6 flex gap-3 overflow-x-auto px-6 pb-1 [scrollbar-width:none]">{storyboard.map((s: any, i: number) => <button key={i} onClick={() => seek(s.t)} className={cx('relative w-44 shrink-0 overflow-hidden rounded-2xl transition-all', still?.t === s.t ? 'ring-2 ring-sky ring-offset-2 ring-offset-[#F6F6F4]' : 'opacity-85 hover:opacity-100')}><img src={s.url} alt="" className="aspect-video w-full object-cover" /><span className="absolute bottom-1.5 left-1.5 inline-flex h-6 items-center gap-1.5 rounded-full bg-white/90 px-2 text-[11px] font-medium text-ink">beat {s.beat + 1}<span className="text-ink-3">{fmtT(s.t)}</span></span></button>)}</div></Panel> : null}

        {v.job?.script ? <Panel className="p-0 rise-3"><div className="px-6 pb-2 pt-5"><h3 className="text-[18px]">Script</h3></div><ol>{v.job.script.map((l: any, i: number) => { const b = beats[i]; const cap = typeof l === 'string' ? l : l.caption || l.vo; return <li key={i} onClick={() => b && seek(b.t0 + .3)} className={cx('flex cursor-pointer gap-4 border-t border-edge px-6 py-3 transition-colors', i === curBeat ? 'bg-sky-soft/70' : 'hover:bg-white/50')}><span className="w-11 shrink-0 pt-0.5 font-[family-name:var(--font-app-mono)] text-[11.5px] text-sky">{b ? fmtT(b.t0) : `#${i + 1}`}</span><span className="text-[14.5px]">{cap}</span></li>; })}</ol></Panel> : null}
      </div>

      <div className="min-w-0 space-y-3">
        <div className="panel-dark p-6 rise-2">
          {noFit ? <NoFit v={v} agency={agency && !!me.can?.produce} act={act} busy={busy} />
            : canApprove ? <><h3 className="text-[22px] leading-tight">{agency ? 'Klaar voor de klant' : 'Wat vind je ervan?'}</h3><p className="mt-2 text-[13.5px] text-white/55">{agency ? 'De klant keurt goed of vraagt een wijziging. Je kunt ook namens de klant goedkeuren.' : 'Keur goed als alles klopt. Iets anders? Zet de speler op het moment en schrijf wat er moet veranderen.'}</p>
            <div className="mt-5 grid gap-2"><Btn v="white" busy={busy} onClick={() => act(() => api.post(`/api/videos/${v.id}/approve`), v.hasVideo ? 'Goedgekeurd en opgeleverd' : (canRender ? 'Goedgekeurd. Render de mp4 met Opnieuw renderen.' : 'Goedgekeurd. De renderserver levert de mp4.'))}><Check size={16} /> Goedkeuren</Btn><Btn v="glass" onClick={() => { setBody(''); setChanges(true); }}><MessageSquare size={16} /> Wijziging vragen op {fmtT(t)}</Btn></div></>
            : busyStatus ? <><h3 className="text-[22px] leading-tight">Wordt gemaakt</h3><p className="mt-2 text-[13.5px] text-white/55">{v.step}</p><div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-sky transition-all duration-1000" style={{ width: `${Math.max(4, (v.progress || 0) * 100)}%` }} /></div></>
            : ['approved', 'delivered'].includes(v.status) ? <><span className="grid size-10 place-items-center rounded-full bg-sky"><Check size={18} /></span><h3 className="mt-4 text-[22px] leading-tight">{v.status === 'delivered' ? 'Opgeleverd' : 'Goedgekeurd'}</h3><p className="mt-2 text-[13.5px] text-white/55">{v.status === 'delivered' ? 'Download de bestanden hieronder.' : (canRender ? 'Nog geen mp4: EVA rendert hem met Opnieuw renderen.' : 'De renderserver maakt de mp4, srt en json op dezelfde job.')}</p></>
            : agency && me.can?.produce && v.status === 'needs_look' ? <><h3 className="text-[22px] leading-tight">Eerst even kijken</h3><p className="mt-2 text-[13.5px] text-white/55">De kwaliteitscheck hield deze versie tegen. Pas aan of renderen opnieuw, of geef hem vrij als hij goed is: dan ziet de klant hem.</p>
              <div className="mt-5 grid gap-2"><Btn v="white" busy={busy} onClick={() => act(() => api.post(`/api/videos/${v.id}/release`, {}), 'Vrijgegeven: de klant kan nu beoordelen')}><Check size={16} /> Vrijgeven voor de klant</Btn><Btn v="glass" busy={busy} onClick={() => act(() => api.post(`/api/videos/${v.id}/approve`), v.hasVideo ? 'Goedgekeurd en opgeleverd' : 'Goedgekeurd')}>Namens de klant goedkeuren</Btn></div></>
            : <><h3 className="text-[22px] leading-tight">{v.status === 'changes' ? 'Wijziging bij EVA' : 'EVA kijkt mee'}</h3><p className="mt-2 text-[13.5px] text-white/55">{agency ? (v.error || v.step) : v.status === 'changes' ? 'EVA verwerkt je wijziging. Je krijgt een nieuwe versie om te bekijken.' : 'EVA controleert deze versie nog. Je kunt hem goedkeuren zodra hij voor review klaarstaat.'}</p></>}
        </div>

        {agency ? <Panel className="rise-3"><div className="flex items-center justify-between"><h3 className="text-[18px]">Kwaliteitscheck</h3><Label>automatisch</Label></div>
          {qa.score != null ? <><div className="flex items-center gap-4"><Ring value={qa.score / 100} size={124} label={qa.score} color={qa.score >= 80 ? '#15936A' : qa.score >= 50 ? '#B87708' : '#CF4F3A'} /><div className="text-[14px] text-ink-2">{qa.summary}{qa.truthCheck ? <div className="mt-2 flex items-center gap-1.5 text-[13px]"><CheckCircle2 size={14} className={qa.truthCheck.ok ? 'text-good' : 'text-amber'} />{qa.truthCheck.ok ? 'Alle feiten uit de bron' : `${qa.truthCheck.issues.length} feit(en) nakijken`}</div> : null}</div></div>
            <IssueList issues={issues} seek={seek} />
            {qa.truth?.length ? <details className="mt-2 rounded-2xl bg-white/60 p-3 text-[13px]"><summary className="cursor-pointer font-medium">Feitentabel · {qa.truth.length}</summary><ul className="mt-2 space-y-1.5 text-ink-2">{qa.truth.map((x: any, i: number) => <li key={i}><span className="font-medium text-ink">{x.claim}</span> ← {x.source}</li>)}</ul></details> : null}</>
            : <p className="mt-2 text-[13.5px] text-ink-3">Nog niet gecontroleerd.</p>}
        </Panel> : null}

        <Panel className="rise-3"><h3 className="mb-4 text-[18px]">Opmerkingen <span className="text-ink-3">{openComments ? `${openComments} open` : ''}</span></h3>
          <ul className="mb-4 space-y-4">{openList.length ? openList.map(commentRow) : <li className="text-[13.5px] text-ink-3">{v.comments.length ? 'Alles is verwerkt.' : 'Zet de speler op een moment en schrijf wat je ziet.'}</li>}</ul>
          {doneList.length ? <details className="mb-4 rounded-2xl bg-white/50 px-3 py-2"><summary className="cursor-pointer text-[13px] text-ink-2">{doneList.length} opgeloste opmerking{doneList.length > 1 ? 'en' : ''}</summary><ul className="mt-3 space-y-4 pb-1">{doneList.map(commentRow)}</ul></details> : null}
          <form onSubmit={comment} className="space-y-2"><textarea className="inp min-h-[80px]" value={cbody} onChange={e => setCbody(e.target.value)} placeholder={`Opmerking op ${fmtT(t)}${curBeat >= 0 ? ` · beat ${curBeat + 1}` : ''}`} /><div className="flex justify-end"><Btn sm type="submit" busy={busy} disabled={!cbody.trim()}>Plaats op {fmtT(t)}</Btn></div></form>
        </Panel>

        <Panel className="rise-4"><h3 className="mb-3 text-[18px]">Bestanden</h3>{v.outputs.length ? <ul className="space-y-2">{v.outputs.map((o: any) => <li key={o.format} className={cx('flex items-center justify-between gap-2 rounded-2xl p-2 pl-4', fmt === o.format ? 'bg-white' : 'hover:bg-white/60')}><button onClick={() => setFmt(o.format)} className="text-[14px] font-medium">{o.format}</button><span className="flex gap-1">{[['mp4', o.mp4], ['srt', o.srt], ['json', o.json]].filter(x => x[1]).map(([l, u]) => <a key={l as string} href={`${u}&download=1`} className="b b-light b-sm h-8 px-3 text-[12px]"><Download size={12} /> {l}</a>)}</span></li>)}</ul>
          : <p className="text-[13.5px] text-ink-3">{busyStatus ? 'De engine is bezig.' : (!agency ? 'De bestanden (mp4, ondertitels) verschijnen hier zodra de video is opgeleverd.' : noFit ? 'Nog geen video: er is niets gerenderd.' : canRender ? 'Nog geen mp4 voor deze versie. Kies Opnieuw renderen om mp4, srt en json te maken.' : 'Op deze machine zijn alleen stills gemaakt. De renderserver levert mp4, srt en json op dezelfde job.')}{v.job_id && agency ? <span className="mt-1 block font-[family-name:var(--font-app-mono)] text-[12px]">jobs/{v.job_id}.json</span> : null}</p>}</Panel>

        {owner ? <VersionsPanel v={v} onRestored={msg => { toast(msg); reload(); }} /> : null}

        {v.source_url || v.source_text ? <Panel className="rise-4"><h3 className="mb-2 text-[18px]">Bron</h3>{v.source_url ? <a href={v.source_url} target="_blank" rel="noreferrer" className="break-all text-[13px] text-sky hover:underline">{v.source_url}</a> : null}{v.source_text ? <p className="mt-2 line-clamp-6 whitespace-pre-line text-[13px] text-ink-3">{v.source_text}</p> : null}</Panel> : null}
      </div>
    </div>

    <Modal open={changes} onClose={() => setChanges(false)} title="Wat moet er anders?"><form onSubmit={async e => { e.preventDefault(); await act(() => api.post(`/api/videos/${v.id}/changes`, { body, t: +t.toFixed(1), beat: curBeat >= 0 ? curBeat : null }), 'Wijziging doorgegeven aan EVA'); setChanges(false); }} className="space-y-4"><p className="text-[14px] text-ink-2">Je opmerking gaat met het moment <b className="text-ink">{fmtT(t)}</b> naar het EVA-team. Je krijgt een nieuwe versie om te bekijken.</p><textarea className="inp min-h-[130px]" autoFocus value={body} onChange={e => setBody(e.target.value)} /><div className="flex justify-end gap-2"><Btn type="button" v="light" onClick={() => setChanges(false)}>Annuleer</Btn><Btn type="submit" busy={busy} disabled={!body.trim()}>Verstuur</Btn></div></form></Modal>
    {owner && v.job ? <RevisionModal open={revise} onClose={() => setRevise(false)} v={v} onApplied={msg => { setRevise(false); toast(msg); reload(); }} /> : null}
    {owner ? <RuleModal open={!!ruleFor} onClose={() => setRuleFor(null)} comment={ruleFor} onSaved={msg => { setRuleFor(null); toast(msg); reload(); }} /> : null}
    {v.job ? <JobEditor open={edit} onClose={() => setEdit(false)} v={v} onSaved={() => { setEdit(false); reload(); toast('Opgeslagen; opnieuw in productie'); }} /> : null}
    {el}
  </>;
}

// The director refused the source for this template. EVA sees the reason and can try another template or hide the request;
// the client gets a plain sentence (nothing was made, EVA follows up), never an approve button for a video that does not exist.
function NoFit({ v, agency, act, busy }: { v: any; agency: boolean; act: (fn: () => Promise<any>, msg: string) => void; busy: boolean }) {
  const { data: tpls } = useFetch<any[]>(agency ? '/api/templates' : null, []);
  const options = (tpls || []).filter(t => t.status === 'production' && t.product !== 'studio' && t.id !== v.template);
  const [pick, setPick] = useState('');
  const label = (tpls || []).find(t => t.id === v.template)?.label || v.template;
  if (!agency) return <><h3 className="text-[22px] leading-tight">Hier kunnen we nog geen video van maken</h3><p className="mt-2 text-[13.5px] text-white/55">Deze bron past niet bij het gekozen videotype. EVA kijkt of een ander type of een maatwerkvideo (Studio) past en laat het je weten. Er zijn geen credits gebruikt.</p></>;
  return <><h3 className="text-[22px] leading-tight">Bron past niet bij “{label}”</h3>
    {v.error ? <p className="mt-2 line-clamp-6 text-[13.5px] text-white/60">{v.error}</p> : null}
    <label className="mt-5 block text-[12.5px] text-white/55">Probeer een ander videotype
      <select className="inp mt-1.5 w-full" value={pick} onChange={e => setPick(e.target.value)}><option value="">Kies…</option>{options.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
    <div className="mt-3 grid gap-2"><Btn v="white" busy={busy} disabled={!pick} onClick={() => act(() => api.post(`/api/videos/${v.id}/retry`, { template: pick }), 'Opnieuw naar de director met het nieuwe type')}><RotateCcw size={16} /> Opnieuw met dit type</Btn>
      <Btn v="glass" busy={busy} onClick={() => act(() => api.post(`/api/videos/${v.id}/hide`), 'Aanvraag verborgen')}>Aanvraag verbergen</Btn></div>
    <p className="mt-3 text-[12px] text-white/45">Geen passend type? Een Studio-project maakt er een maatwerkvideo van.</p></>;
}

// QA findings grouped: what blocks delivery first, then what to look at, small notes folded away. Each jumps to its moment.
function IssueList({ issues, seek }: { issues: any[]; seek: (t: number) => void }) {
  const row = (i: any, k: number) => <li key={k}>
    <button type="button" disabled={i.t == null} onClick={() => i.t != null && seek(i.t)} className={cx('flex w-full gap-2.5 rounded-2xl p-2.5 text-left text-[13px]', i.t != null && 'hover:bg-white/70')}>
      {i.level === 'error' ? <AlertTriangle size={15} className="mt-0.5 shrink-0 text-rose" /> : i.level === 'warn' ? <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber" /> : <Info size={15} className="mt-0.5 shrink-0 text-ink-3" />}
      <span className="min-w-0 flex-1 text-ink-2">{i.msg}</span>
      {i.t != null ? <span className="shrink-0 self-start rounded-full bg-sky-soft px-2 font-[family-name:var(--font-app-mono)] text-[11px] leading-5 text-sky">{fmtT(i.t)}</span> : null}
    </button></li>;
  const errs = issues.filter(i => i.level === 'error'), warns = issues.filter(i => i.level === 'warn'), infos = issues.filter(i => i.level !== 'error' && i.level !== 'warn');
  if (!issues.length) return null;
  return <div className="mt-3 space-y-3">
    {errs.length ? <div><div className="mb-0.5 px-2.5 text-[12px] font-medium text-rose">Blokkerend · {errs.length}</div><ul>{errs.map(row)}</ul></div> : null}
    {warns.length ? <div><div className="mb-0.5 px-2.5 text-[12px] font-medium text-amber">Nakijken · {warns.length}</div><ul>{warns.map(row)}</ul></div> : null}
    {infos.length ? <details className="rounded-2xl bg-white/50 px-2.5 py-2"><summary className="cursor-pointer text-[12.5px] text-ink-3">{infos.length} kleine opmerking{infos.length > 1 ? 'en' : ''}</summary><ul className="mt-1">{infos.map(row)}</ul></details> : null}
  </div>;
}

function JobEditor({ open, onClose, v, onSaved }: { open: boolean; onClose: () => void; v: any; onSaved: () => void }) {
  const [script, setScript] = useState<any[]>([]); const [data, setData] = useState(''); const [title, setTitle] = useState(v.title); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setScript((v.job.script || []).map((l: any) => typeof l === 'string' ? { vo: l, caption: l } : { ...l })); setData(JSON.stringify(v.job.data, null, 2)); setTitle(v.title); } }, [open, v]);
  const save = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(null); try { const d = JSON.parse(data); await api.patch(`/api/videos/${v.id}/job`, { script, data: d, title }); onSaved(); } catch (e: any) { setErr(e instanceof SyntaxError ? 'Data is geen geldige JSON' : e.message); } finally { setBusy(false); } };
  return <Modal open={open} onClose={onClose} title="Script en data" wide><form onSubmit={save} className="space-y-5">
    <p className="text-[13.5px] text-ink-2">Gesproken vorm links (wat de stem zegt), geschreven vorm rechts (de ondertitel). Beats rekken mee met de voice-over.</p>
    <Field label="Titel"><input className="inp" value={title} onChange={e => setTitle(e.target.value)} /></Field>
    <div><div className="mb-2 hidden grid-cols-2 gap-2 sm:grid"><Label>Gesproken</Label><Label>Ondertitel</Label></div><div className="space-y-3">{script.map((l, i) => <div key={i} className="grid gap-2 sm:grid-cols-2"><label className="block"><Label className="mb-1 sm:hidden">Gesproken {i + 1}</Label><textarea className="inp min-h-[64px] text-[13.5px]" value={l.vo} onChange={e => setScript(script.map((x, j) => j === i ? { ...x, vo: e.target.value } : x))} aria-label={`gesproken ${i + 1}`} /></label><label className="block"><Label className="mb-1 sm:hidden">Ondertitel {i + 1}</Label><textarea className="inp min-h-[64px] text-[13.5px]" value={l.caption} onChange={e => setScript(script.map((x, j) => j === i ? { ...x, caption: e.target.value } : x))} aria-label={`ondertitel ${i + 1}`} /></label></div>)}</div></div>
    <Field label="Data (JSON)"><textarea className="inp min-h-[240px] font-[family-name:var(--font-app-mono)] text-[12px]" value={data} onChange={e => setData(e.target.value)} spellCheck={false} /></Field>
    <Err error={err} /><div className="flex justify-end gap-2"><Btn type="button" v="light" onClick={onClose}>Annuleer</Btn><Btn type="submit" busy={busy}>Opslaan en renderen</Btn></div></form></Modal>;
}
