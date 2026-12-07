// Owner-only: every open review comment across clients, and the director rules that came out of feedback.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, BookOpen, FileEdit, BookPlus, Wand2, Lock, Terminal } from 'lucide-react';
import { api, useFetch, fmtDate, fmtT, cx } from '../api';
import { Avatar, Btn, Empty, Hero, Panel, Spinner, Tabs, useToast, STATUS_UI } from '../kit';
import { useMe } from '../main';
import { RuleModal, SECTION_NL } from '../feedback';

export default function Feedback() {
  const { me } = useMe();
  if (!me.can?.feedback) return <Empty title="Alleen voor eigenaren" icon={<Lock size={20} />}>Feedback verwerken tot regels en nieuwe versies doen de eigenaren van EVA.</Empty>;
  return <FeedbackOwner />;
}

function FeedbackOwner() {
  const [tab, setTab] = useState('open');
  const inbox = useFetch<any>('/api/feedback', [], 15000);
  const rules = useFetch<any>('/api/rules');
  const [ruleFor, setRuleFor] = useState<{ comment?: any; rule?: any } | null>(null);
  const { toast, el } = useToast();
  if ((inbox.loading && !inbox.data) || (rules.loading && !rules.data)) return <Spinner />;
  const open: any[] = inbox.data?.open || []; const all: any[] = rules.data?.rules || [];
  const counts = inbox.data?.counts || {};
  const saved = (msg: string) => { setRuleFor(null); toast(msg); inbox.reload(); rules.reload(); };
  const setStatus = async (r: any, status: string) => { try { await api.post(`/api/rules/${r.id}/status`, { status }); rules.reload(); toast(status === 'active' ? 'Regel staat aan' : status === 'retired' ? 'Regel vervallen' : 'Terug naar concept'); } catch (e: any) { toast(e.message); } };
  const remove = async (r: any) => { if (!confirm('Dit concept verwijderen?')) return; try { await api.del(`/api/rules/${r.id}`); rules.reload(); inbox.reload(); } catch (e: any) { toast(e.message); } };
  const [draft, active, retired] = ['draft', 'active', 'retired'].map(s => all.filter(r => r.status === s));
  const ruleTab = tab === 'rules' ? active : tab === 'drafts' ? draft : retired;
  return <>
    <Hero title="Feedback" sub="Elke opmerking van klanten en team wordt werk: een nieuwe versie van de video, of een regel die de director vanaf de volgende video volgt. Alleen eigenaren zien dit."
      stats={[{ icon: MessageSquare, n: open.length, label: 'Open opmerkingen' }, { icon: FileEdit, n: counts.draft ?? draft.length, label: 'Concepten' }, { icon: BookOpen, n: counts.active ?? active.length, label: 'Actieve regels' }]} />
    <Tabs tabs={[{ key: 'open', label: 'Open feedback', n: open.length }, { key: 'drafts', label: 'Concepten', n: draft.length }, { key: 'rules', label: 'Actieve regels', n: active.length }, { key: 'retired', label: 'Vervallen', n: retired.length }]} value={tab} onChange={setTab} />

    {tab === 'open' ? (open.length ? <Panel className="p-0"><ul>{open.map(c => <li key={c.id} className="flex flex-wrap gap-4 border-t border-edge px-6 py-4 first:border-0">
      <Avatar name={c.author} size={34} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-ink-3"><span className="font-medium text-ink">{c.author}</span><span>· {c.client}</span>
          {c.video_id ? <Link to={`/app/videos/${c.video_id}`} className="text-sky hover:underline">{c.video_title}</Link> : <Link to={`/app/projects/${c.project_id}`} className="text-sky hover:underline">{c.project_title}</Link>}
          {c.t != null ? <span className="rounded-full bg-sky-soft px-2 font-[family-name:var(--font-app-mono)] text-[11.5px] text-sky">{fmtT(c.t)}</span> : null}
          {c.phase && !c.video_id ? <span>· {STATUS_UI[c.phase]?.label || c.phase}</span> : null}<span>· {fmtDate(c.created_at)}</span>
          {c.rule_id ? <span className="chip chip-violet">regel gemaakt</span> : null}</div>
        <p className="mt-1 text-[14.5px]">{c.body}</p>
      </div>
      <div className="flex shrink-0 items-start gap-2">
        {c.video_id ? <Link to={`/app/videos/${c.video_id}?verwerk=1`} className="b b-light b-sm"><Wand2 size={14} /> Verwerk in video</Link> : null}
        <Btn sm v={c.rule_id ? 'light' : 'dark'} onClick={() => setRuleFor({ comment: c })}><BookPlus size={14} /> {c.rule_id ? 'Nog een regel' : 'Maak regel'}</Btn>
      </div></li>)}</ul></Panel>
      : <Empty title="Geen open feedback" icon={<MessageSquare size={20} />}>Nieuwe opmerkingen op video’s en Studio-stappen verschijnen hier.</Empty>)
    : <>
      {ruleTab.length ? <div className="grid gap-3">{ruleTab.map(r => <Panel key={r.id} className="flex flex-wrap items-start gap-4">
        <span className={cx('grid size-10 shrink-0 place-items-center rounded-full font-[family-name:var(--font-app-mono)] text-[13px]', r.status === 'active' ? 'bg-ink text-white' : 'bg-ink/[0.06] text-ink-3')}>{r.n ?? '–'}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-ink-3"><span className="chip no-dot chip-ink">{SECTION_NL[r.section] || r.section}</span>{r.needs_engine ? <span className="chip chip-amber">vraagt engine-werk</span> : null}{r.check_hint ? <span className="chip chip-sky">automatisch te checken</span> : null}<span>{r.activated_at ? `aan sinds ${fmtDate(r.activated_at)}` : `gemaakt ${fmtDate(r.created_at)}`}</span></div>
          <p className={cx('mt-1.5 text-[15px]', r.status === 'retired' && 'text-ink-3 line-through')}>{r.text}</p>
          {r.why ? <p className="mt-1 text-[13px] text-ink-3">{r.why}</p> : null}
          {r.check_hint ? <p className="mt-1 text-[12.5px] text-ink-3">Check: {r.check_hint}</p> : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Btn sm v="light" onClick={() => setRuleFor({ rule: r })}>Bewerk</Btn>
          {r.status === 'draft' ? <><Btn sm onClick={() => setStatus(r, 'active')}>Zet aan</Btn><Btn sm v="light" onClick={() => remove(r)}>Verwijder</Btn></> : null}
          {r.status === 'active' ? <Btn sm v="light" onClick={() => setStatus(r, 'retired')}>Laat vervallen</Btn> : null}
          {r.status === 'retired' ? <Btn sm v="light" onClick={() => setStatus(r, 'active')}>Weer aanzetten</Btn> : null}
        </div></Panel>)}</div>
        : <Empty title={tab === 'drafts' ? 'Geen concepten' : tab === 'rules' ? 'Nog geen regels uit het platform' : 'Niets vervallen'} icon={<BookOpen size={20} />}>{tab === 'rules' ? 'Maak een regel van een opmerking onder "Open feedback". De vaste regels staan in docs/RULES.md.' : null}</Empty>}
      {tab === 'rules' ? <Panel className="mt-3 flex gap-3 text-[13.5px] text-ink-2"><Terminal size={16} className="mt-0.5 shrink-0 text-sky" /><div>De director leest <b className="text-ink">docs/RULES.md</b> plus de actieve regels hierboven, bij elke volgende video. Zet ze ook in git met <code className="rounded bg-ink/[0.06] px-1.5 py-0.5 font-[family-name:var(--font-app-mono)] text-[12px]">npm run cli rules:export</code> in platform/. Regels met "vraagt engine-werk" hebben daarnaast code nodig in engine/ of qa.ts.</div></Panel> : null}
    </>}

    <RuleModal open={!!ruleFor} onClose={() => setRuleFor(null)} comment={ruleFor?.comment} rule={ruleFor?.rule} onSaved={saved} />
    {el}
  </>;
}
