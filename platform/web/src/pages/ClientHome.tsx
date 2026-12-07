// One client: the client's own home, and the agency's view of that client. Same layout language as the agency home.
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Plus, ArrowRight, ArrowUpRight, Film, Sparkles, Rss, Check, Clock, Coins, Upload, Play, Pause, Globe } from 'lucide-react';
import { api, useFetch, fmtDate, cx } from '../api';
import { Btn, Panel, Hero, SegmentBar, PosterCard, GlassTag, Status, Spinner, Err, Empty, Field, Modal, Tabs, Ring, Stages, ClientMark, Label, useToast, isBusy, STATUS_UI } from '../kit';
import { useMe } from '../main';
import { TeamPanel } from './Team';
import { greeting, stageIdx, label as evLabel } from './AgencyOverview';

const STEPS = ['Brief', 'Concept', 'Script', 'Beats', 'Board', 'Productie', 'Review'];

export default function ClientHome() {
  const { slug, tab = 'overview' } = useParams(); const nav = useNavigate(); const { me } = useMe();
  const { data: org, loading, error, reload } = useFetch<any>(`/api/orgs/${slug}`, [slug], 8000);
  const { data: videos, reload: reloadV } = useFetch<any[]>(org ? `/api/orgs/${org.id}/videos` : null, [org?.id], 4000);
  const { data: projects, reload: reloadP } = useFetch<any[]>(org ? `/api/orgs/${org.id}/projects` : null, [org?.id], 6000);
  const [newVideo, setNewVideo] = useState(false); const [newProject, setNewProject] = useState(false);
  if (loading && !org) return <Spinner />; if (error) return <Err error={error} />;
  const agency = !!me.can?.agency; const V = videos || []; const Pj = projects || [];
  const waiting = V.filter(v => ['review'].includes(v.status));
  const gates = Pj.filter(p => ['concept', 'script_review', 'storyboard_review', 'review'].includes(p.status));
  const n = (f: (v: any) => boolean) => V.filter(f).length;
  const canVideo = me.can?.produce || ['client_admin', 'client_approver'].includes(me.user!.role);
  const canProject = me.can?.produce || me.user!.role === 'client_admin';
  const tabs = [{ key: 'overview', label: 'Overzicht' }, { key: 'videos', label: 'Video’s', n: V.length }, { key: 'projects', label: 'Studio', n: Pj.length }, { key: 'sources', label: 'Bronnen' }, { key: 'brand', label: 'Merk' }, { key: 'people', label: 'Mensen' }, ...(agency ? [{ key: 'onboarding', label: 'Onboarding' }] : [])];
  const yourTurn = waiting.length + gates.length;
  return <>
    <Hero
      kicker={agency ? <><Link to="/app/clients" className="text-[13px] text-ink-3 hover:text-ink">Klanten</Link><span className="text-ink-3">/</span><ClientMark c={org} size={28} /><span className={cx('chip', org.onboarding_status === 'confirmed' ? 'chip-good' : 'chip-amber')}>{org.onboarding_status === 'confirmed' ? 'Profiel bevestigd' : `Onboarding: ${org.onboarding_status}`}</span><span className="chip no-dot chip-ink capitalize">{org.plan}</span></> : null}
      title={agency ? org.name : <>{greeting()}, {me.user!.name.split(' ')[0]}</>}
      sub={agency ? `${org.website || 'geen website'} · ${org.users?.length || 0} mensen` : yourTurn ? `${yourTurn === 1 ? 'Er wacht één ding' : `Er wachten ${yourTurn} dingen`} op jouw oordeel. Niets gaat naar buiten zonder jouw ja.` : 'Alles is bijgewerkt. Nieuwe video’s verschijnen hier zodra ze klaar zijn voor jouw review.'}
      stats={[{ icon: Film, n: V.length, label: 'Video’s' }, { icon: Clock, n: yourTurn, label: agency ? 'Bij de klant' : 'Wacht op jou', tone: yourTurn ? 'amber' : undefined }, { icon: Coins, n: Math.max(0, org.credits - org.credits_used), label: 'Credits over' }]}
      actions={tab === 'overview' || tab === 'videos' || tab === 'projects' ? <>{canVideo ? <Btn onClick={() => setNewVideo(true)}><Film size={16} /> Nieuwe video</Btn> : null}{canProject ? <Btn v="light" onClick={() => setNewProject(true)}><Sparkles size={16} /> Studio-project</Btn> : null}</> : null}
      bar={tab === 'overview' ? <SegmentBar parts={[{ label: 'In productie', n: n(v => isBusy(v.status) || v.status === 'changes'), kind: 'dark' }, { label: agency ? 'Bij de klant' : 'Wacht op jou', n: waiting.length, kind: 'sky' }, { label: 'EVA kijkt mee', n: n(v => ['needs_look', 'failed'].includes(v.status)), kind: 'hatch' }, { label: 'Opgeleverd', n: n(v => ['approved', 'delivered'].includes(v.status)), kind: 'outline' }]} /> : null} />

    {agency ? <Tabs tabs={tabs} value={tab} onChange={k => nav(`/app/c/${slug}${k === 'overview' ? '' : '/' + k}`)} /> : <div className="mb-6" />}
    {tab === 'overview' && <Overview org={org} videos={V} projects={Pj} agency={agency} />}
    {tab === 'videos' && <VideoList videos={V} client={!agency} />}
    {tab === 'projects' && (Pj.length ? <ProjectList projects={Pj} client={!agency} /> : <Empty icon={<Sparkles size={20} />} title="Nog geen Studio-project" action={canProject ? <Btn onClick={() => setNewProject(true)}>Start een project</Btn> : undefined}>Een explainer op maat begint met een briefing. De director schrijft een concept dat je eerst goedkeurt, dan het script, dan het storyboard.</Empty>)}
    {tab === 'sources' && <Sources org={org} onRun={() => { reloadV(); nav(`/app/c/${slug}/videos`); }} />}
    {tab === 'brand' && <Brand org={org} onSaved={reload} />}
    {tab === 'people' && <TeamPanel orgId={org.id} kind="client" />}
    {tab === 'onboarding' && agency && <OnboardingAdmin org={org} onChange={reload} />}
    <NewVideo open={newVideo} onClose={() => setNewVideo(false)} org={org} onDone={() => { setNewVideo(false); reloadV(); nav(`/app/c/${slug}/videos`); }} />
    <NewProject open={newProject} onClose={() => setNewProject(false)} org={org} onDone={() => { setNewProject(false); reloadP(); nav(`/app/c/${slug}/projects`); }} />
  </>;
}

function Overview({ org, videos, projects, agency }: { org: any; videos: any[]; projects: any[]; agency: boolean }) {
  const featured = videos.find(v => v.status === 'review') || videos.find(v => v.poster) || videos[0];
  const left = Math.max(0, org.credits - org.credits_used);
  const todo = [...videos.filter(v => v.status === 'review').map(v => ({ to: `/app/videos/${v.id}`, title: v.title, sub: 'video · keur goed of vraag een wijziging', icon: Film })),
    ...projects.filter(p => ['concept', 'script_review', 'storyboard_review', 'review'].includes(p.status)).map(p => ({ to: `/app/projects/${p.id}`, title: p.title, sub: `Studio · ${(STATUS_UI[p.status]?.label || p.status).toLowerCase()}`, icon: Sparkles }))];
  const busy = videos.filter(v => isBusy(v.status) || ['changes', 'needs_look'].includes(v.status));
  const bf = org.brandFile || {}; const swatches = Object.values(bf.colors || {}).slice(0, 5) as string[];
  const project = projects.find(p => p.status !== 'delivered') || projects[0];
  return <>
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4 xl:grid-rows-[minmax(320px,auto)_minmax(300px,auto)]">
      <div className="rise-2 md:col-span-2">
        {featured ? <Link to={`/app/videos/${featured.id}`} className="block h-full"><PosterCard src={featured.poster} aspect="aspect-video xl:aspect-auto xl:h-full" className="lift h-full" title={featured.title} sub={`${featured.template}${featured.duration ? ` · ${Math.round(featured.duration)} s` : ''} · ${fmtDate(featured.updated_at)}`}
          right={featured.status === 'review' ? <span className="b b-white b-sm">{agency ? 'Bekijk' : 'Bekijk en keur goed'} <ArrowRight size={14} /></span> : <GlassTag>{(!agency && STATUS_UI[featured.status]?.client) || STATUS_UI[featured.status]?.label}</GlassTag>}>
          <div className="absolute left-4 top-4"><Status s={featured.status} client={!agency} /></div></PosterCard></Link>
          : <Empty title="Nog geen video’s">Koppel een bron of maak er één met een link naar je eigen pagina.</Empty>}
      </div>
      <Panel className="flex flex-col items-center gap-2 rise-2">
        <div className="flex w-full items-center justify-between"><h3 className="text-[18px]">Credits</h3><Label>deze maand</Label></div>
        <Ring value={org.credits ? org.credits_used / org.credits : 0} size={170} label={`${org.credits_used}`} sub={`van ${org.credits}`} color={left < org.credits * .15 ? '#CF4F3A' : '#179ED9'} />
        <p className="mt-auto text-center text-[12.5px] leading-snug text-ink-3">2 credits per begonnen minuut, 1 per extra formaat. Afgeschreven bij goedkeuring.</p>
      </Panel>
      <div className="panel-dark flex flex-col gap-2 p-5 rise-3 md:col-span-2 xl:col-span-1 xl:row-span-2">
        <div className="flex items-baseline justify-between"><h3 className="text-[18px]">{agency ? 'Bij de klant' : 'Wacht op jou'}</h3><span className="text-[15px] text-white/45">{todo.length}</span></div>
        {todo.length ? todo.map((x, i) => <Link key={i} to={x.to} className="flex items-center gap-3 border-b border-white/[0.06] py-2.5 last:border-0"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10 text-white/70"><x.icon size={13} /></span><span className="min-w-0 flex-1"><span className="block truncate text-[14px] text-white">{x.title}</span><span className="block truncate text-[12px] text-white/40">{x.sub}</span></span><span className="size-5 shrink-0 rounded-full border border-white/25" /></Link>)
          : <div className="flex items-center gap-2 py-3 text-[13.5px] text-white/55"><span className="grid size-5 place-items-center rounded-full bg-sky"><Check size={11} className="text-white" /></span>Niets dat op {agency ? 'de klant' : 'je'} wacht</div>}
        <div className="mt-4 flex items-baseline justify-between"><h3 className="text-[15px] text-white/80">In productie bij EVA</h3><span className="text-[13px] text-white/40">{busy.length}</span></div>
        {busy.slice(0, 5).map(v => <Link key={v.id} to={`/app/videos/${v.id}`} className="border-b border-white/[0.06] py-2.5 last:border-0"><div className="flex justify-between gap-2"><span className="truncate text-[13.5px] text-white/80">{v.title}</span><span className="shrink-0 text-[11.5px] text-white/40">{STATUS_UI[v.status]?.client || STATUS_UI[v.status]?.label}</span></div>{isBusy(v.status) ? <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-sky transition-all duration-700" style={{ width: `${Math.max(4, (v.progress || 0) * 100)}%` }} /></div> : null}</Link>)}
        {!busy.length ? <p className="py-2 text-[12.5px] text-white/40">Geen video’s in productie.</p> : null}
      </div>
      <Panel className="flex flex-col rise-3 md:col-span-2 xl:col-span-2">
        <div className="mb-4 flex items-center justify-between"><h3 className="text-[18px]">Studio</h3>{project ? <Link to={`/app/projects/${project.id}`} className="b b-white b-icon b-sm" aria-label="Open project"><ArrowUpRight size={15} /></Link> : null}</div>
        {project ? <Link to={`/app/projects/${project.id}`} className="flex flex-1 flex-col">
          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="text-[22px] leading-tight tracking-[-0.03em]">{project.title}</div><div className="mt-1 text-[13px] text-ink-3">{project.tier} · {project.brief?.length || 75} seconden</div></div><Status s={project.status} client={!agency} /></div>
          <div className="mt-auto pt-6"><Stages steps={STEPS} at={stageIdx(project.status)} done={project.status === 'delivered'} /></div></Link>
          : <p className="text-[13.5px] text-ink-3">Nog geen Studio-project. Een explainer op maat begint met een briefing.</p>}
      </Panel>
      <Link to={`/app/c/${org.slug}/brand`} className="panel lift flex flex-col gap-4 p-5 rise-4">
        <div className="flex items-center justify-between"><h3 className="text-[18px]">Merk</h3><span className="b b-white b-icon b-sm"><ArrowUpRight size={15} /></span></div>
        <div className="flex h-20 items-center justify-center overflow-hidden rounded-2xl bg-white p-3">{bf.logo ? <img src={`/api/orgs/${org.id}/logo`} alt="logo" className="h-full w-full object-contain" /> : <span className="text-[12.5px] text-amber">Nog geen logo</span>}</div>
        <div className="mt-auto flex gap-1.5">{swatches.map(h => <span key={h} className="h-9 flex-1 rounded-xl shadow-[inset_0_0_0_1px_rgba(14,26,32,.08)]" style={{ background: h }} title={h} />)}</div>
      </Link>
    </div>
    {videos.length > 1 ? <section className="mt-8 rise-4"><div className="mb-4 flex items-end justify-between"><h2 className="text-[24px]">Recente video’s</h2><Link to={`/app/c/${org.slug}/videos`} className="text-[13.5px] text-ink-3 hover:text-ink">alle video’s</Link></div><VideoGrid videos={videos.slice(0, 3)} client={!agency} /></section> : null}
    {org.activity?.length ? <section className="mt-8 rise-4"><Panel className="p-0"><div className="px-6 pb-2 pt-5"><h3 className="text-[18px]">Activiteit</h3></div><ul>{org.activity.slice(0, 8).map((e: any) => <li key={e.id} className="flex gap-4 border-t border-edge px-6 py-3 text-[13.5px]"><span className="w-[88px] shrink-0 font-[family-name:var(--font-app-mono)] text-[11.5px] text-ink-3">{fmtDate(e.created_at)}</span><span className="text-ink-2">{evLabel(e)}</span></li>)}</ul></Panel></section> : null}
  </>;
}

export function VideoGrid({ videos, client }: { videos: any[]; client?: boolean }) {
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{videos.map((v, i) => <Link key={v.id} to={`/app/videos/${v.id}`} className="block rise" style={{ animationDelay: `${i * 50}ms` }}>
    <PosterCard src={v.poster} className="lift" progress={isBusy(v.status) ? v.progress || 0 : null} title={v.title} sub={`${v.template}${v.duration ? ` · ${Math.round(v.duration)} s` : ''} · ${fmtDate(v.updated_at)}`} right={v.hasVideo ? <GlassTag><Play size={11} className="mr-1" />mp4</GlassTag> : null}>
      <div className="absolute left-4 top-4"><Status s={v.status} client={client} /></div>
    </PosterCard></Link>)}</div>;
}
function VideoList({ videos, client }: { videos: any[]; client: boolean }) {
  const [filter, setFilter] = useState('all');
  const groups: [string, string, (v: any) => boolean][] = [['all', 'Alles', () => true], ['review', client ? 'Wacht op jou' : 'Bij de klant', v => ['review', 'changes'].includes(v.status)], ['busy', 'In productie', v => isBusy(v.status) || ['needs_look', 'failed'].includes(v.status)], ['done', 'Opgeleverd', v => ['approved', 'delivered'].includes(v.status)]];
  const f = videos.filter(groups.find(g => g[0] === filter)![2]);
  return <><div className="mb-5 flex flex-wrap gap-2">{groups.map(([k, l, fn]) => <button key={k} onClick={() => setFilter(k)} className={cx('h-9 rounded-full px-4 text-[13.5px] transition-colors', filter === k ? 'bg-ink text-white' : 'bg-white/60 text-ink-2 shadow-[inset_0_0_0_1px_rgba(14,26,32,.08)] hover:bg-white')}>{l} <span className="ml-1 opacity-60">{videos.filter(fn).length}</span></button>)}</div>
    {f.length ? <VideoGrid videos={f} client={client} /> : <Empty title="Geen video’s in deze groep" />}</>;
}
export function ProjectList({ projects, client }: { projects: any[]; client?: boolean }) {
  return <div className="grid gap-3 lg:grid-cols-2">{projects.map(p => <Link key={p.id} to={`/app/projects/${p.id}`} className="panel lift flex flex-col gap-5 p-6">
    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="text-[21px] leading-tight tracking-[-0.03em]">{p.title}</div><div className="mt-1 text-[13px] text-ink-3">{p.tier} · {p.brief?.length || 75} s · bijgewerkt {fmtDate(p.updated_at)}</div></div><Status s={p.status} client={client} /></div>
    {p.brief?.message ? <p className="line-clamp-2 text-[14px] text-ink-2">{p.brief.message}</p> : null}
    <div className="mt-auto"><Stages steps={STEPS} at={stageIdx(p.status)} done={p.status === 'delivered'} /></div></Link>)}</div>;
}

const KINDS = [['careers', 'Vacatures', 'vacancy-journey', 'Elke nieuwe vacature wordt een film van de werkdag.'], ['news', 'Nieuws / RSS', 'news-map', 'Artikelen worden verticale nieuwsvideo’s met kaart en bron.'], ['elearning', 'E-learning', 'elearn-scenario', 'Modules worden scenario-lessen op het scherm.'], ['listings', 'Woningaanbod', 'listing-walkthrough', 'Gepland.'], ['faq', 'Klantvragen (GEO)', 'geo-answer', 'Gepland.']];
function Sources({ org, onRun }: { org: any; onRun: () => void }) {
  const { me } = useMe(); const { data, reload } = useFetch<any[]>(`/api/orgs/${org.id}/sources`, [org.id]);
  const [open, setOpen] = useState(false); const [f, setF] = useState({ kind: 'careers', url: '', label: '' }); const [err, setErr] = useState<string | null>(null);
  const [run, setRun] = useState<any>(null); const [runUrl, setRunUrl] = useState(''); const [runText, setRunText] = useState(''); const [busy, setBusy] = useState(false);
  const { toast, el } = useToast();
  const add = async (e: FormEvent) => { e.preventDefault(); setErr(null); try { await api.post(`/api/orgs/${org.id}/sources`, f); setOpen(false); reload(); } catch (e: any) { setErr(e.message); } };
  const doRun = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(null); try { await api.post(`/api/sources/${run.id}/run`, { url: runUrl || undefined, text: runText || undefined }); setRun(null); toast('Video in de wachtrij'); onRun(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  const canEdit = me.can?.produce || me.user!.role === 'client_admin';
  return <>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-[24px]">Bronnen</h2><p className="mt-1 max-w-xl text-[14px] text-ink-2">Elke nieuwe pagina in een bron wordt een video, tot het dagmaximum. Of maak er nu één van een specifieke link.</p></div>{canEdit ? <Btn onClick={() => { setOpen(true); setErr(null); }}><Plus size={16} /> Bron koppelen</Btn> : null}</div>
    {data?.length ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{data.map(s => <Panel key={s.id} className="flex flex-col gap-4">
      <div className="flex items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-ink text-white"><Rss size={18} /></span><div className="min-w-0 flex-1"><div className="text-[16px] font-medium">{s.label}</div><div className="truncate text-[12.5px] text-ink-3">{s.url || 'upload of plakken'}</div></div><span className={cx('chip', s.enabled ? 'chip-good' : 'chip-ink')}>{s.enabled ? 'Aan' : 'Gepauzeerd'}</span></div>
      <div className="flex flex-wrap gap-1.5"><span className="chip no-dot chip-ink">{s.template}</span><span className="chip no-dot chip-ink">max {s.daily_cap}/dag</span>{s.formats.map((x: string) => <span key={x} className="chip no-dot chip-sky">{x}</span>)}</div>
      {canEdit ? <div className="mt-auto flex gap-2"><Btn sm onClick={() => { setRun(s); setRunUrl(''); setRunText(''); setErr(null); }}>Maak nu één video</Btn><Btn sm v="light" icon aria-label={s.enabled ? 'Pauzeer' : 'Zet aan'} onClick={async () => { await api.patch(`/api/sources/${s.id}`, { enabled: s.enabled ? 0 : 1 }); reload(); }}>{s.enabled ? <Pause size={14} /> : <Play size={14} />}</Btn></div> : null}
    </Panel>)}</div> : <Empty icon={<Rss size={20} />} title="Nog geen bronnen" action={canEdit ? <Btn onClick={() => setOpen(true)}>Bron koppelen</Btn> : undefined}>Een vacaturepagina, nieuwsfeed of map met modules. Grote vacaturebanken en Funda weigeren we: koppel je eigen site.</Empty>}
    <Modal open={open} onClose={() => setOpen(false)} title="Bron koppelen"><form onSubmit={add} className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-2">{KINDS.map(([k, l, t, d]) => <button type="button" key={k} disabled={d === 'Gepland.'} onClick={() => setF({ ...f, kind: k })} className={cx('rounded-2xl p-3.5 text-left transition-colors disabled:opacity-40', f.kind === k ? 'bg-ink text-white' : 'bg-white shadow-[inset_0_0_0_1px_rgba(14,26,32,.08)] hover:bg-white/70')}><div className="text-[14px] font-medium">{l}</div><div className={cx('text-[12px]', f.kind === k ? 'text-white/60' : 'text-ink-3')}>{d === 'Gepland.' ? `${t} · gepland` : d}</div></button>)}</div>
      <Field label="URL" hint="vacaturepagina, RSS-feed of overzicht"><input className="inp" value={f.url} onChange={e => setF({ ...f, url: e.target.value })} placeholder="https://" /></Field>
      <Field label="Naam"><input className="inp" value={f.label} onChange={e => setF({ ...f, label: e.target.value })} placeholder="bijv. Vacatures logistiek" /></Field>
      <Err error={err} /><div className="flex justify-end gap-2"><Btn type="button" v="light" onClick={() => setOpen(false)}>Annuleer</Btn><Btn type="submit">Koppelen</Btn></div></form></Modal>
    <Modal open={!!run} onClose={() => setRun(null)} title="Eén video maken"><form onSubmit={doRun} className="space-y-4"><p className="text-[14px] text-ink-2">Uit <b className="text-ink">{run?.label}</b>. De director leest de bron, schrijft het script en de engine maakt het storyboard.</p>
      <Field label="Link naar de pagina"><input className="inp" value={runUrl} onChange={e => setRunUrl(e.target.value)} placeholder={run?.url || 'https://'} /></Field>
      <Field label="Of plak de tekst"><textarea className="inp min-h-[150px]" value={runText} onChange={e => setRunText(e.target.value)} placeholder="De vacature, het artikel of de module" /></Field>
      <Err error={err} /><div className="flex justify-end gap-2"><Btn type="button" v="light" onClick={() => setRun(null)}>Annuleer</Btn><Btn type="submit" busy={busy}>In productie <ArrowRight size={16} /></Btn></div></form></Modal>
    {el}
  </>;
}

function NewVideo({ open, onClose, org, onDone }: { open: boolean; onClose: () => void; org: any; onDone: () => void }) {
  const { data: templates } = useFetch<any[]>(open ? '/api/templates' : null, [open]);
  const [f, setF] = useState({ template: 'vacancy-journey', title: '', source_url: '', source_text: '', formats: ['16:9'] }); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const prodT = (templates || []).filter(t => t.status === 'production' && t.product === 'factory');
  const t = prodT.find(x => x.id === f.template);
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(null); try { await api.post(`/api/orgs/${org.id}/videos`, f); onDone(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  return <Modal open={open} onClose={onClose} title="Nieuwe video" wide><form onSubmit={submit} className="space-y-5">
    <div><Label className="mb-2">Soort video</Label><div className="grid gap-2 sm:grid-cols-3">{prodT.map(x => <button type="button" key={x.id} onClick={() => setF({ ...f, template: x.id, formats: x.formats.slice(0, 1) })} className={cx('rounded-2xl p-4 text-left transition-colors', f.template === x.id ? 'bg-ink text-white' : 'bg-white shadow-[inset_0_0_0_1px_rgba(14,26,32,.08)] hover:bg-white/70')}><div className="text-[15px] font-medium">{x.label}</div><div className={cx('mt-0.5 text-[12.5px]', f.template === x.id ? 'text-white/60' : 'text-ink-3')}>{x.duration.join('–')} seconden</div></button>)}</div>
      {t ? <p className="mt-2 text-[12.5px] text-ink-3">Geschikt voor: {t.fitClient || t.fit} Iets anders, zoals een blog of productpagina? Dat wordt een Studio-project.</p> : null}</div>
    <Field label="Link naar de bron"><input className="inp" value={f.source_url} onChange={e => setF({ ...f, source_url: e.target.value })} placeholder="https://" /></Field>
    <Field label="Of plak de tekst"><textarea className="inp min-h-[130px]" value={f.source_text} onChange={e => setF({ ...f, source_text: e.target.value })} /></Field>
    <div className="grid gap-4 sm:grid-cols-2"><Field label="Titel" hint="optioneel"><input className="inp" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></Field>
      <Field label="Formaten"><div className="flex gap-2">{(t?.formats || ['16:9']).map((fm: string) => { const on = f.formats.includes(fm); return <button type="button" key={fm} onClick={() => setF({ ...f, formats: on ? f.formats.filter(x => x !== fm) : [...f.formats, fm] })} className={cx('h-11 flex-1 rounded-2xl text-[13.5px] font-medium', on ? 'bg-ink text-white' : 'bg-white text-ink-2 shadow-[inset_0_0_0_1px_rgba(14,26,32,.08)]')}>{fm}</button>; })}</div></Field></div>
    <Err error={err} /><div className="flex justify-end gap-2"><Btn type="button" v="light" onClick={onClose}>Annuleer</Btn><Btn type="submit" busy={busy}>In productie <ArrowRight size={16} /></Btn></div></form></Modal>;
}

function NewProject({ open, onClose, org, onDone }: { open: boolean; onClose: () => void; org: any; onDone: () => void }) {
  const [f, setF] = useState({ title: '', goal: '', audience: '', message: '', mustInclude: '', mustAvoid: '', tone: '', length: 75, cta: '', material: '', references: '', tier: org.plan || 'brons' }); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(null); try { await api.post(`/api/orgs/${org.id}/projects`, f); onDone(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  return <Modal open={open} onClose={onClose} title="Briefing voor een explainer" wide><form onSubmit={submit} className="space-y-4">
    <p className="text-[14px] text-ink-2">Het meeste weet de director al uit de onboarding. Je keurt eerst het concept goed, dan het script, dan het storyboard. Pas daarna wordt er gerenderd.</p>
    <div><Label className="mb-2">Pakket</Label><div className="grid grid-cols-3 gap-2">{[['brons', 'Brons', '€950/min'], ['zilver', 'Zilver', '€1.950/min'], ['goud', 'Goud', '€4.000/min']].map(([k, l, p]) => <button type="button" key={k} onClick={() => setF({ ...f, tier: k })} className={cx('rounded-2xl p-3.5 text-left', f.tier === k ? 'bg-ink text-white' : 'bg-white shadow-[inset_0_0_0_1px_rgba(14,26,32,.08)]')}><div className="text-[15px] font-medium">{l}</div><div className={cx('text-[12.5px]', f.tier === k ? 'text-white/60' : 'text-ink-3')}>{p}</div></button>)}</div></div>
    <div className="grid gap-4 sm:grid-cols-[1fr_140px]"><Field label="Werktitel"><input className="inp" required value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></Field><Field label="Lengte (s)"><input className="inp" type="number" min={30} max={180} value={f.length} onChange={e => setF({ ...f, length: +e.target.value })} /></Field></div>
    <Field label="Wat moet de video bereiken?"><textarea className="inp min-h-[76px]" required value={f.goal} onChange={e => setF({ ...f, goal: e.target.value })} /></Field>
    <div className="grid gap-4 sm:grid-cols-2"><Field label="Voor wie?"><input className="inp" value={f.audience} onChange={e => setF({ ...f, audience: e.target.value })} /></Field><Field label="Call-to-action"><input className="inp" value={f.cta} onChange={e => setF({ ...f, cta: e.target.value })} /></Field></div>
    <Field label="De ene boodschap" hint="wat de kijker moet onthouden"><input className="inp" value={f.message} onChange={e => setF({ ...f, message: e.target.value })} /></Field>
    <div className="grid gap-4 sm:grid-cols-2"><Field label="Moet erin"><textarea className="inp min-h-[70px]" value={f.mustInclude} onChange={e => setF({ ...f, mustInclude: e.target.value })} /></Field><Field label="Mag er niet in"><textarea className="inp min-h-[70px]" value={f.mustAvoid} onChange={e => setF({ ...f, mustAvoid: e.target.value })} /></Field></div>
    <Field label="Materiaal" hint="links, brochures, bestaande video’s"><textarea className="inp min-h-[70px]" value={f.material} onChange={e => setF({ ...f, material: e.target.value })} /></Field>
    <Err error={err} /><div className="flex justify-end gap-2"><Btn type="button" v="light" onClick={onClose}>Annuleer</Btn><Btn type="submit" busy={busy}>Start het project <ArrowRight size={16} /></Btn></div></form></Modal>;
}

function Brand({ org, onSaved }: { org: any; onSaved: () => void }) {
  const { me } = useMe(); const b = org.brand || {}; const bf = org.brandFile || {};
  const [colors, setColors] = useState<string[]>(b.colors?.length ? b.colors : Object.values(bf.colors || {})); const [fonts, setFonts] = useState(b.fonts || bf.fonts || { heading: '', body: '' }); const [tone, setTone] = useState(b.tone || bf.tone || ''); const [busy, setBusy] = useState(false);
  const { toast, el } = useToast();
  const canEdit = me.can?.manage || me.user!.role === 'client_admin';
  const save = async () => { setBusy(true); try { await api.patch(`/api/orgs/${org.id}`, { brand: { ...b, colors, palette: { ...(b.palette || {}), primary: colors[0], accent: colors[1] }, fonts, tone } }); toast('Merk opgeslagen. Nieuwe video’s gebruiken het.'); onSaved(); } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  const upload = async (file: File) => { const fd = new FormData(); fd.append('file', file); fd.append('kind', 'logo'); try { await api.post(`/api/orgs/${org.id}/files`, fd); toast('Logo opgeslagen'); onSaved(); } catch (e: any) { toast(e.message); } };
  const names = ['Primair', 'Accent', 'Inkt', 'Achtergrond', 'Extra', 'Extra'];
  const p = org.profile;
  return <div className="grid gap-3 lg:grid-cols-3">
    <Panel className="flex flex-col gap-4 lg:row-span-2">
      <div className="flex items-center justify-between"><h3 className="text-[18px]">Logo</h3>{canEdit ? <label className="b b-light b-sm cursor-pointer"><Upload size={14} /> Upload<input type="file" accept=".svg,.png" hidden onChange={e => e.target.files?.[0] && upload(e.target.files[0])} /></label> : null}</div>
      <div className="grid aspect-[4/3] place-items-center rounded-3xl bg-white p-8 shadow-[inset_0_0_0_1px_rgba(14,26,32,.06)]">{bf.logo ? <img src={`/api/orgs/${org.id}/logo?${org.updated_at}`} alt="logo" className="max-h-full max-w-full object-contain" /> : <span className="text-[13.5px] text-ink-3">Nog geen logo</span>}</div>
      <div className="grid aspect-[4/3] place-items-center rounded-3xl p-8" style={{ background: colors[0] || '#0E1A20' }}>{bf.logo_variants?.white ? <span className="text-[12px] text-white/70">witte variant: {bf.logo_variants.white}</span> : bf.logo ? <img src={`/api/orgs/${org.id}/logo?${org.updated_at}`} alt="" className="max-h-full max-w-full object-contain opacity-90 [filter:brightness(0)_invert(1)]" /> : null}</div>
      <p className={cx('text-[12.5px]', bf.logo ? 'text-ink-3' : 'text-amber')}>{bf.logo ? `Bestand: ${bf.logo}. De engine gebruikt dit logo in elke video.` : 'Zonder vectorlogo rendert de engine de naam als tekst, en de kwaliteitscheck houdt levering tegen. We verzinnen nooit een logo.'}</p>
    </Panel>
    <Panel className="lg:col-span-2">
      <div className="mb-4 flex items-center justify-between"><h3 className="text-[18px]">Kleuren</h3>{canEdit && colors.length < 6 ? <Btn sm v="light" onClick={() => setColors([...colors, '#179ED9'])}><Plus size={14} /> Kleur</Btn> : null}</div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">{colors.map((c, i) => <div key={i} className="group relative">
        <label className="block aspect-[3/4] cursor-pointer rounded-3xl shadow-[inset_0_0_0_1px_rgba(14,26,32,.08)] transition-transform hover:-translate-y-0.5" style={{ background: c }}>{canEdit ? <input type="color" value={c} onChange={e => setColors(colors.map((x, j) => j === i ? e.target.value.toUpperCase() : x))} className="sr-only" /> : null}</label>
        <div className="mt-2 text-[12.5px] font-medium">{names[i]}</div><div className="font-[family-name:var(--font-app-mono)] text-[11.5px] uppercase text-ink-3">{c}</div>
        {canEdit ? <button onClick={() => setColors(colors.filter((_, j) => j !== i))} aria-label="Verwijder kleur" className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-white/90 text-[13px] text-ink-3 opacity-0 transition-opacity group-hover:opacity-100">×</button> : null}</div>)}</div>
    </Panel>
    <Panel className="flex flex-col gap-4">
      <h3 className="text-[18px]">Typografie</h3>
      <div className="rounded-3xl bg-white p-5"><div className="text-[30px] leading-tight tracking-[-0.03em]">Aa Koppen</div><div className="text-[12.5px] text-ink-3">{fonts.heading || 'huisfont'}</div><div className="mt-3 text-[14px] text-ink-2">De snelle bruine vos springt over de luie hond.</div><div className="text-[12.5px] text-ink-3">{fonts.body || 'huisfont'}</div></div>
      {canEdit ? <div className="grid grid-cols-2 gap-2"><input className="inp" aria-label="Kopfont" value={fonts.heading || ''} onChange={e => setFonts({ ...fonts, heading: e.target.value })} placeholder="Koppen" /><input className="inp" aria-label="Tekstfont" value={fonts.body || ''} onChange={e => setFonts({ ...fonts, body: e.target.value })} placeholder="Tekst" /></div> : null}
      <p className="text-[12px] text-ink-3">Gelicentieerde fonts rendert de engine pas als het fontbestand er is; tot dan het huisfont.</p>
    </Panel>
    <Panel className="flex flex-col gap-3">
      <h3 className="text-[18px]">Toon</h3>
      <textarea className="inp min-h-[110px]" disabled={!canEdit} value={tone} onChange={e => setTone(e.target.value)} />
      {canEdit ? <Btn busy={busy} onClick={save} className="mt-auto"><Check size={16} /> Opslaan</Btn> : null}
    </Panel>
    {p ? <Panel className="lg:col-span-3"><h3 className="mb-4 text-[18px]">Wat de director over {org.name} weet</h3>
      <dl className="grid gap-5 text-[14px] md:grid-cols-3">{[['Wat ze doen', p.industry], ['Voor wie', p.audience], ['Hoe ze klinken', p.voice], ['Call-to-action', p.ctaUrl], ['Doelen', (p.goals || []).join(' · ')], ['Nooit', (p.avoid || []).join(' · ')]].map(([k, v]) => <div key={k as string}><dt className="label mb-1">{k}</dt><dd className="text-ink">{v || '—'}</dd></div>)}</dl>
      {p.facts?.length ? <div className="mt-5 border-t border-edge pt-4"><div className="label mb-2">Feiten uit onboarding en kick-off</div><ul className="space-y-1 text-[13.5px] text-ink-2">{p.facts.map((x: string, i: number) => <li key={i}>· {x}</li>)}</ul></div> : null}
    </Panel> : null}
    {el}
  </div>;
}

function OnboardingAdmin({ org, onChange }: { org: any; onChange: () => void }) {
  const ob = org.onboarding || {}; const ctx = ob.context;
  const [summary, setSummary] = useState(ob.kickoff?.summary || ''); const [busy, setBusy] = useState(false); const { toast, el } = useToast();
  const kickoff = async () => { setBusy(true); try { await api.post(`/api/orgs/${org.id}/onboarding/kickoff`, { summary }); toast('Kick-off verwerkt'); onChange(); } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  const confirm = async () => { setBusy(true); try { await api.post(`/api/orgs/${org.id}/onboarding/confirm`, {}); toast('Profiel bevestigd: productie kan starten'); onChange(); } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  const steps = ['invited', 'answering', 'context', 'kickoff', 'confirmed']; const at = steps.indexOf(org.onboarding_status);
  return <div className="space-y-3">
    <Panel><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h3 className="text-[18px]">Onboarding</h3>{org.invites?.[0] ? <span className="text-[12.5px] text-ink-3">Open uitnodiging voor {org.invites[0].email}</span> : null}</div><Stages steps={['Uitgenodigd', 'Vult in', 'Profiel klaar', 'Kick-off', 'Bevestigd']} at={at} done={org.onboarding_status === 'confirmed'} /></Panel>
    {ctx ? <div className="grid gap-3 lg:grid-cols-3">
      <Panel className="lg:col-span-2"><h3 className="mb-4 text-[18px]">Profiel van de director</h3>
        <dl className="grid gap-4 text-[14px] sm:grid-cols-2">{[['Toon', ctx.profile.voice], ['Lettertypen', `${ctx.fonts?.heading} · ${ctx.fonts?.body}`], ['Stijlpakket', `${ctx.stylePack} · ${ctx.motion}`], ['Stem', ctx.voiceSuggestion], ['Publiek', ctx.profile.audience], ['Call-to-action', ctx.profile.ctaUrl]].map(([k, v]) => <div key={k as string}><dt className="label mb-1">{k}</dt><dd>{v || '—'}</dd></div>)}</dl>
        <div className="mt-5 flex gap-1.5">{(org.brand?.colors || []).map((h: string) => <span key={h} className="h-10 flex-1 rounded-xl" style={{ background: h }} />)}</div></Panel>
      <div className="panel-dark p-5"><div className="mb-3 flex items-baseline justify-between"><h3 className="text-[18px]">Open vragen</h3><span className="text-white/45">{ctx.openQuestions.length}</span></div>
        <ol className="space-y-3">{ctx.openQuestions.map((q: any, i: number) => <li key={i} className="flex gap-3 text-[13.5px]"><span className={cx('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full', q.answer ? 'bg-sky' : 'border border-white/25')}>{q.answer ? <Check size={11} /> : null}</span><div><div className="text-white">{q.question}</div><div className="text-[12px] text-white/40">{q.answer ? `→ ${q.answer}` : q.why}</div></div></li>)}</ol></div>
      <Panel className="lg:col-span-3"><h3 className="mb-1 text-[18px]">Kick-off</h3><p className="mb-3 text-[13.5px] text-ink-2">Plak de samenvatting van het gesprek (Fathom of eigen notities). De director beantwoordt de open vragen en voegt de feiten toe.</p>
        <textarea className="inp min-h-[140px]" value={summary} onChange={e => setSummary(e.target.value)} />
        <div className="mt-3 flex flex-wrap justify-end gap-2"><Btn v="light" busy={busy} onClick={kickoff} disabled={!summary.trim()}>Verwerk kick-off</Btn><Btn busy={busy} onClick={confirm} disabled={org.onboarding_status === 'confirmed'}><Check size={16} /> Bevestig profiel</Btn></div></Panel>
    </div> : <Empty icon={<Globe size={20} />} title="De klant vult de onboarding nog in">Zodra de antwoorden binnen zijn, schrijft de director het klantprofiel met open vragen voor de kick-off.</Empty>}
    {el}
  </div>;
}
