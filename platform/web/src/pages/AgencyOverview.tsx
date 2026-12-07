// Agency home. Grid after MotionSites "Modern HR Dashboard": greeting + pipeline bar + stats, featured video, production chart,
// clients, studio projects, and one dark "to do" column.
import { Link } from 'react-router-dom';
import { ArrowUpRight, AlertTriangle, Clock, Sparkles, Building2, Film, Coins, Check, Plus } from 'lucide-react';
import { useFetch, fmtDate } from '../api';
import { Panel, Hero, SegmentBar, PosterCard, GlassTag, Status, Spinner, Err, Label, Bars, Stages, ClientMark } from '../kit';
import { useMe } from '../main';

export const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Goedemorgen' : h < 18 ? 'Goedemiddag' : 'Goedenavond'; };
const STEPS = ['Brief', 'Concept', 'Script', 'Beats', 'Board', 'Productie', 'Review'];
export const stageIdx = (s: string) => s === 'brief' ? 0 : s === 'concept' ? 1 : ['scripting', 'script_review'].includes(s) ? 2 : ['beating', 'beats'].includes(s) ? 3 : s === 'storyboard_review' ? 4 : ['production', 'needs_look'].includes(s) ? 5 : s === 'review' ? 6 : 7;

export default function AgencyOverview() {
  const { me } = useMe();
  const { data, error, loading } = useFetch<any>('/api/agency/overview', [], 5000);
  if (loading && !data) return <Spinner />; if (error) return <Err error={error} />;
  const t = data.totals;
  const featured = data.waiting[0] || data.queue[0] || data.busy[0];
  const todo = [...data.queue.map((v: any) => ({ kind: 'look', to: `/app/videos/${v.id}`, title: v.title, sub: `${v.client} · ${v.error || v.step}` })),
    ...data.projects.filter((p: any) => ['beats', 'needs_look'].includes(p.status)).map((p: any) => ({ kind: 'step', to: `/app/projects/${p.id}`, title: p.title, sub: `${p.client} · ${p.status === 'beats' ? 'beat sheet vrijgeven' : 'wijziging van de klant'}` }))];
  const waitingTodo = [...data.waiting.map((v: any) => ({ to: `/app/videos/${v.id}`, title: v.title, sub: `${v.client} · sinds ${fmtDate(v.updated_at)}` })),
    ...data.projects.filter((p: any) => ['concept', 'script_review', 'storyboard_review', 'review'].includes(p.status)).map((p: any) => ({ to: `/app/projects/${p.id}`, title: p.title, sub: `${p.client} · ${p.status.replace('_', ' ')}` }))];
  const labels = data.daily.map((d: any, i: number) => i % 2 === 1 ? '' : new Date(d.d).toLocaleDateString('nl-NL', { day: 'numeric' }));
  const madeTotal = data.daily.reduce((s: number, d: any) => s + d.made, 0);
  return <>
    <Hero title={<>{greeting()}, {me.user!.name.split(' ')[0]}</>}
      stats={[{ icon: Building2, n: t.clients, label: 'Klanten' }, { icon: Film, n: madeTotal, label: 'Video’s, 14 dagen' }, { icon: Coins, n: t.credits_used, label: 'Credits afgeschreven' }]}
      bar={<SegmentBar parts={[{ label: 'In productie', n: t.in_production, kind: 'dark' }, { label: 'Bij de klant', n: t.waiting_client, kind: 'sky' }, { label: 'Blik nodig', n: t.needs_look, kind: 'hatch' }, { label: 'Opgeleverd', n: t.delivered, kind: 'outline' }]} />} />

    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4 xl:grid-rows-[minmax(330px,auto)_minmax(330px,auto)]">
      {/* featured video */}
      <div className="rise-2 xl:row-start-1">
        {featured ? <Link to={`/app/videos/${featured.id}`} className="block h-full"><PosterCard src={featured.poster} aspect="aspect-[4/3] xl:aspect-auto xl:h-full" className="lift h-full" title={featured.title} sub={featured.client} right={<GlassTag>{featured.status === 'review' ? 'Bij klant' : featured.status === 'needs_look' ? 'Blik nodig' : 'Bezig'}</GlassTag>} /></Link>
          : <Panel className="grid h-full place-items-center text-ink-3">Nog geen video’s</Panel>}
      </div>

      {/* production chart */}
      <Panel className="flex flex-col gap-3 rise-2">
        <div className="flex items-center justify-between"><h3 className="text-[18px]">Productie</h3><Link to="/app/clients" className="b b-white b-icon b-sm" aria-label="Naar klanten"><ArrowUpRight size={15} /></Link></div>
        <div className="flex items-end gap-3"><span className="text-[40px] leading-none tracking-[-0.04em]">{madeTotal}</span><span className="pb-1 text-[12px] leading-tight text-ink-3">video’s gemaakt<br />laatste 14 dagen</span></div>
        <div className="mt-auto"><Bars data={data.daily.map((d: any) => d.made)} labels={labels} height={120} /></div>
      </Panel>

      {/* clients */}
      <Panel className="flex flex-col p-0 rise-3 md:col-span-2 xl:col-span-1 xl:col-start-3 xl:row-start-1">
        <div className="flex items-center justify-between px-5 pb-2 pt-5"><h3 className="text-[18px]">Klanten</h3><Link to="/app/clients" className="text-[13px] text-ink-3 hover:text-ink">alle {data.clients.length}</Link></div>
        <div className="flex-1">{data.clients.slice(0, 5).map((c: any) => { const pct = c.credits ? Math.min(100, c.credits_used / c.credits * 100) : 0; return <Link key={c.id} to={`/app/c/${c.slug}`} className="flex items-center gap-3 border-t border-edge px-5 py-3 transition-colors hover:bg-white/50">
          <ClientMark c={c} size={36} /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="min-w-0 max-w-full truncate text-[14px] font-medium">{c.name}</span>{c.onboarding_status !== 'confirmed' ? <span className="chip chip-amber no-dot shrink-0">onboarding</span> : null}</div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-ink/[0.08]"><div className="h-full rounded-full bg-ink" style={{ width: `${pct}%` }} /></div></div>
          <span className="w-14 text-right text-[12px] text-ink-3">{c.credits_used}/{c.credits}</span></Link>; })}</div>
      </Panel>

      {/* to-do column (dark) */}
      <div className="panel-dark flex flex-col gap-2 p-5 rise-3 md:col-span-2 xl:col-span-1 xl:col-start-4 xl:row-span-2 xl:row-start-1">
        <div className="flex items-baseline justify-between"><h3 className="text-[18px]">Te doen</h3><span className="text-[15px] text-white/45">{todo.length}</span></div>
        {todo.length ? todo.map((x, i) => <Link key={i} to={x.to} className="flex items-center gap-3 border-b border-white/[0.06] py-2.5 last:border-0">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10 text-white/70">{x.kind === 'look' ? <AlertTriangle size={13} /> : <Sparkles size={13} />}</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-[14px] text-white">{x.title}</span><span className="block truncate text-[12px] text-white/40">{x.sub}</span></span>
          <span className="size-5 shrink-0 rounded-full border border-white/25" /></Link>)
          : <div className="flex items-center gap-2 py-3 text-[13.5px] text-white/55"><span className="grid size-5 place-items-center rounded-full bg-sky"><Check size={11} className="text-white" /></span>Niets dat op jou wacht</div>}
        <div className="mt-4 flex items-baseline justify-between"><h3 className="text-[15px] text-white/80">Bij klanten</h3><span className="text-[13px] text-white/40">{waitingTodo.length}</span></div>
        {waitingTodo.slice(0, 6).map((x, i) => <Link key={i} to={x.to} className="flex items-center gap-3 border-b border-white/[0.06] py-2.5 last:border-0">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10 text-white/50"><Clock size={13} /></span>
          <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] text-white/75">{x.title}</span><span className="block truncate text-[12px] text-white/35">{x.sub}</span></span></Link>)}
        <div className="mt-auto pt-4"><Link to="/app/clients" className="b b-white b-sm w-full"><Plus size={14} /> Nieuwe klant</Link></div>
      </div>

      {/* in production */}
      <Panel className="flex flex-col gap-1 rise-4 xl:row-start-2">
        <h3 className="mb-2 text-[18px]">In productie</h3>
        {data.busy.length ? data.busy.slice(0, 5).map((v: any) => <Link key={v.id} to={`/app/videos/${v.id}`} className="-mx-2 rounded-2xl px-2 py-2 hover:bg-white/60">
          <div className="flex items-center justify-between gap-2"><span className="truncate text-[13.5px] font-medium">{v.title}</span><span className="shrink-0 text-[11.5px] text-ink-3">{Math.round((v.progress || 0) * 100)}%</span></div>
          <div className="mt-1 truncate text-[12px] text-ink-3">{v.client} · {v.step}</div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-ink/[0.08]"><div className="h-full rounded-full bg-sky transition-all duration-700" style={{ width: `${Math.max(4, (v.progress || 0) * 100)}%` }} /></div></Link>)
          : <p className="text-[13.5px] text-ink-3">De engine is stil. Nieuwe video’s verschijnen hier met hun voortgang.</p>}
      </Panel>

      {/* studio projects */}
      <Panel className="flex flex-col rise-4 md:col-span-2 xl:col-start-2 xl:row-start-2">
        <div className="mb-4 flex items-center justify-between"><h3 className="text-[18px]">Studio-projecten</h3><span className="text-[13px] text-ink-3">{data.projects.length} lopend</span></div>
        {data.projects.length ? <div className="space-y-2">{data.projects.slice(0, 4).map((p: any) => <Link key={p.id} to={`/app/projects/${p.id}`} className="lift block rounded-3xl bg-white/70 p-4 shadow-[inset_0_0_0_1px_rgba(14,26,32,.05)]">
          <div className="mb-3 flex items-start justify-between gap-3"><div className="min-w-0"><div className="truncate text-[15px] font-medium">{p.title}</div><div className="text-[12.5px] text-ink-3">{p.client} · {p.tier}</div></div><Status s={p.status} /></div>
          <Stages steps={STEPS} at={stageIdx(p.status)} done={p.status === 'delivered'} /></Link>)}</div>
          : <p className="text-[13.5px] text-ink-3">Geen lopende projecten. Start er een vanuit een klant.</p>}
      </Panel>
    </div>

    <section className="mt-3 rise-4"><Panel className="p-0">
      <div className="flex items-center justify-between px-6 pb-2 pt-5"><h3 className="text-[18px]">Recente activiteit</h3><Label>live</Label></div>
      <ul className="grid md:grid-cols-2">{data.activity.slice(0, 10).map((e: any) => <li key={e.id} className="flex gap-4 border-t border-edge px-6 py-3 text-[13.5px]">
        <span className="w-[88px] shrink-0 font-[family-name:var(--font-app-mono)] text-[11.5px] text-ink-3">{fmtDate(e.created_at)}</span>
        <span className="min-w-0"><span className="font-medium">{e.client || 'EVA'}</span> <span className="text-ink-2">{label(e)}</span></span></li>)}</ul>
    </Panel></section>
  </>;
}

export function label(e: any) {
  const d = e.data || {};
  return ({ created: `nieuw: ${d.title || d.template || e.entity}`, imported: `geïmporteerd uit ${d.job}`, directed: `script klaar: ${d.title}`, ready_for_review: `klaar voor review (QA ${d.score})`, needs_look: `heeft een blik nodig`, approved: `goedgekeurd door ${d.by}`, changes_requested: `vraagt een wijziging: “${d.body}”`, comment: `opmerking: “${d.body}”`, failed: `mislukt`, render_skipped: 'stills gemaakt', rendered_remote: `gerenderd op een render-worker${d.seconds ? ` (${Math.round(d.seconds / 60)} min)` : ''}`, onboarding_submitted: 'onboarding ingevuld', onboarding_confirmed: 'onboarding bevestigd', kickoff_applied: 'kick-off verwerkt', concept_ready: `concept klaar`, script_ready: `script klaar (${d.lines} regels)`, beats_ready: `beat sheet klaar (${d.beats} beats)`, phase_approved: `stap goedgekeurd`, invited: `nodigde ${d.email} uit`, retried: 'opnieuw in productie', job_edited: 'job aangepast', connected: 'bron gekoppeld', updated: 'profiel bijgewerkt', edited: 'project bewerkt', feedback_applied: `feedback verwerkt door ${d.by} (versie ${d.version} bewaard)`, version_restored: `versie ${d.restored} teruggezet door ${d.by}`, rule_drafted: `regelconcept: “${d.text}”`, rule_activated: `regel aangezet${d.text ? `: “${d.text}”` : ''}` } as any)[e.kind] || e.kind.replace(/_/g, ' ');
}
