import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ArrowUpRight, Copy, Search, Building2, Clock, CheckCircle2 } from 'lucide-react';
import { api, useFetch, cx } from '../api';
import { Btn, Err, Field, Hero, Modal, Spinner, useToast, ClientMark } from '../kit';
import { useMe } from '../main';

const PLAN: Record<string, string> = { brons: 'chip-amber', zilver: 'chip-ink', goud: 'chip-amber' };

export default function Clients() {
  const { me } = useMe(); const { data, loading, error, reload } = useFetch<any[]>('/api/clients');
  const [open, setOpen] = useState(false); const [q, setQ] = useState('');
  const [f, setF] = useState({ name: '', website: '', email: '', plan: 'brons', credits: 60 }); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [invite, setInvite] = useState<string | null>(null);
  const { toast, el } = useToast();
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(null); try { const r = await api.post('/api/clients', f); setInvite(r.invite); reload(); if (!r.invite) setOpen(false); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  if (loading && !data) return <Spinner />; if (error) return <Err error={error} />;
  const list = data!.filter(c => !q || c.name.toLowerCase().includes(q.toLowerCase()));
  const sum = (k: string) => data!.reduce((s, c) => s + (c.stats?.[k] || 0), 0);
  return <>
    <Hero title="Klanten" sub="Voeg een klant toe met alleen een naam en stuur een uitnodiging. De klant onboardt zelf; tot EVA het profiel bevestigt, wordt er niets gemaakt."
      stats={[{ icon: Building2, n: data!.length, label: 'Klanten' }, { icon: Clock, n: sum('waiting_client'), label: 'Wachten op klant', tone: 'amber' }, { icon: CheckCircle2, n: sum('delivered'), label: 'Opgeleverd' }]}
      actions={<><label className="relative"><Search size={15} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-3" /><input className="inp h-[42px] w-60 rounded-full pl-10" placeholder="Zoek een klant" value={q} onChange={e => setQ(e.target.value)} /></label>{me.can?.produce ? <Btn onClick={() => { setOpen(true); setInvite(null); }}><Plus size={16} /> Nieuwe klant</Btn> : null}</>} />

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {list.map((c, i) => { const pct = c.credits ? Math.min(100, c.credits_used / c.credits * 100) : 0; const ok = c.onboarding_status === 'confirmed';
        return <Link key={c.id} to={`/app/c/${c.slug}`} className="panel lift flex flex-col gap-5 p-6 rise" style={{ animationDelay: `${i * 60}ms` }}>
          <div className="flex items-start gap-3"><ClientMark c={c} size={48} /><div className="min-w-0 flex-1"><div className="truncate text-[19px] font-medium tracking-[-0.02em]">{c.name}</div><div className="truncate text-[13px] text-ink-3">{c.website || 'geen website'}</div></div><span className="b b-white b-icon b-sm"><ArrowUpRight size={15} /></span></div>
          <div className="grid grid-cols-3 gap-2">{[['In productie', c.stats.in_production], ['Bij klant', c.stats.waiting_client], ['Opgeleverd', c.stats.delivered]].map(([l, n]) => <div key={l as string}><div className="text-[30px] leading-none tracking-[-0.04em]">{n}</div><div className="mt-1 text-[12px] text-ink-3">{l}</div></div>)}</div>
          <div className="mt-auto space-y-3">
            <div><div className="mb-1.5 flex justify-between text-[12px] text-ink-3"><span>Credits deze maand</span><span>{c.credits_used} / {c.credits}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-ink/[0.08]"><div className="h-full rounded-full bg-ink" style={{ width: `${pct}%` }} /></div></div>
            <div className="flex items-center gap-2"><span className={cx('chip no-dot capitalize', PLAN[c.plan] || 'chip-ink')}>{c.plan}</span><span className={cx('chip', ok ? 'chip-good' : 'chip-amber')}>{ok ? 'Profiel bevestigd' : `Onboarding: ${c.onboarding_status}`}</span></div>
          </div>
        </Link>; })}
      {me.can?.produce ? <button onClick={() => { setOpen(true); setInvite(null); }} className="lift flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-[28px] border-2 border-dashed border-ink/15 text-ink-3 transition-colors hover:border-sky hover:text-sky">
        <span className="grid size-12 place-items-center rounded-full bg-white/70"><Plus size={22} /></span><span className="text-[14px] font-medium">Klant toevoegen</span></button> : null}
    </div>

    <Modal open={open} onClose={() => setOpen(false)} title={invite ? 'Uitnodiging klaar' : 'Nieuwe klant'}>
      {invite ? <div className="space-y-4"><p className="text-[14px] text-ink-2">Stuur deze link naar <b className="text-ink">{f.email}</b>. Ze maken een account en vullen de onboarding in (e-mail versturen is nog niet gekoppeld).</p>
        <div className="flex items-center gap-2 rounded-2xl bg-white p-2 pl-4 shadow-[inset_0_0_0_1px_rgba(14,26,32,.08)]"><span className="min-w-0 flex-1 truncate font-[family-name:var(--font-app-mono)] text-[12.5px]">{invite}</span><Btn sm v="light" onClick={() => { navigator.clipboard.writeText(invite); toast('Link gekopieerd'); }}><Copy size={14} /> Kopieer</Btn></div>
        <div className="flex justify-end"><Btn onClick={() => setOpen(false)}>Klaar</Btn></div></div>
        : <form onSubmit={submit} className="space-y-4">
          <Field label="Bedrijfsnaam"><input className="inp" required autoFocus value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Website" hint="optioneel"><input className="inp" value={f.website} onChange={e => setF({ ...f, website: e.target.value })} placeholder="bedrijf.nl" /></Field>
          <Field label="E-mail contactpersoon" hint="krijgt de onboarding-uitnodiging"><input className="inp" type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-4"><Field label="Pakket"><select className="inp" value={f.plan} onChange={e => setF({ ...f, plan: e.target.value })}><option value="brons">Brons</option><option value="zilver">Zilver</option><option value="goud">Goud</option></select></Field><Field label="Credits per maand"><input className="inp" type="number" min={0} value={f.credits} onChange={e => setF({ ...f, credits: +e.target.value })} /></Field></div>
          <Err error={err} /><div className="flex justify-end gap-2"><Btn type="button" v="light" onClick={() => setOpen(false)}>Annuleer</Btn><Btn type="submit" busy={busy}>Klant aanmaken</Btn></div>
        </form>}
    </Modal>
    {el}
  </>;
}
