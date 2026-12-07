// Sign in and invite acceptance. Two columns on desktop (MotionSites "Aurora Onboard"): video left, form right.
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { api, useFetch } from '../api';
import { Button, ErrorBox, Field, Logo, VideoBg, Loading } from '../ui';
import { useMe } from '../main';

function Split({ steps, title, intro, children }: { steps: [string, boolean][]; title: string; intro: string; children: ReactNode }) {
  return <main className="flex min-h-screen w-full bg-bg p-2 lg:h-screen lg:overflow-hidden lg:p-4">
    <section className="relative hidden w-[52%] flex-col items-center justify-end overflow-hidden rounded-3xl px-12 pb-28 shadow-2xl lg:flex">
      <VideoBg opacity={.7} className="rounded-3xl" />
      <div className="relative z-10 w-full max-w-xs space-y-8">
        <div className="flex justify-center rise"><Logo /></div>
        <div className="text-center rise-2"><h1 className="text-[34px] leading-[1.1]">{title}</h1><p className="mt-4 text-[14px] leading-relaxed text-white/65">{intro}</p></div>
        <div className="space-y-3 rise-3">{steps.map(([t, active], i) => <div key={t} className={`flex h-[54px] items-center gap-3 rounded-xl px-4 text-[15px] font-medium ${active ? 'bg-white text-bg' : 'bg-white/[0.07] text-white hair'}`}><span className={`grid size-[26px] place-items-center rounded-full text-[12px] font-semibold ${active ? 'bg-bg text-white' : 'bg-white/10 text-white/40'}`}>{i + 1}</span>{t}</div>)}</div>
      </div>
    </section>
    <section className="flex flex-1 flex-col items-center justify-center px-4 py-12 sm:px-12 lg:px-16 xl:px-24">
      <div className="w-full max-w-md space-y-8 fade">{children}</div>
    </section>
  </main>;
}

export function Login() {
  const nav = useNavigate(); const [sp] = useSearchParams(); const { reload } = useMe();
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [show, setShow] = useState(false); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(null); try { await api.post('/api/auth/login', { email, password: pw }); reload(); nav(sp.get('to') || '/app'); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  return <Split title="Welkom terug" intro="Je video’s, projecten en merk op één plek. Kijk, keur goed en publiceer." steps={[['Inloggen', true], ['Bekijk wat klaarstaat', false], ['Keur goed of vraag een wijziging', false]]}>
    <div className="lg:hidden"><Logo /></div>
    <div><h2 className="text-[30px] leading-tight">Inloggen</h2><p className="mt-2 text-[14px] text-white/45">Met het account dat EVA voor je heeft aangemaakt.</p></div>
    <form onSubmit={submit} className="space-y-5">
      <Field label="E-mail"><input className="field" type="email" required autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="naam@bedrijf.nl" /></Field>
      <Field label="Wachtwoord"><div className="relative"><input className="field pr-12" type={show ? 'text' : 'password'} required autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} /><button type="button" onClick={() => setShow(!show)} aria-label="Toon wachtwoord" className="absolute right-4 top-1/2 -translate-y-1/2 text-white/60 hover:text-white">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></Field>
      <ErrorBox error={err} />
      <Button type="submit" busy={busy} className="h-14 w-full rounded-xl text-[15px]">Inloggen</Button>
    </form>
    <p className="text-center text-[13.5px] text-white/45">Nog geen account? Je krijgt een uitnodiging van je contactpersoon bij EVA. <Link to="/" className="font-medium text-white">Terug</Link></p>
    <p className="text-center font-mono text-[11px] text-faint">Demo: owner@eva.local · admin@coolblue.local · admin@salland.local — wachtwoord eva-demo</p>
  </Split>;
}

export function Invite() {
  const { token } = useParams(); const nav = useNavigate(); const { reload } = useMe();
  const { data, error, loading } = useFetch<any>(`/api/invites/${token}`);
  const [name, setName] = useState(''); const [pw, setPw] = useState(''); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(null); try { await api.post(`/api/invites/${token}/accept`, { name, password: pw }); reload(); nav(data?.kind === 'client' ? '/onboarding' : '/app'); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  const steps: [string, boolean][] = data?.kind === 'client' ? [['Account aanmaken', true], ['Vertel over je merk', false], ['Kick-off en eerste video', false]] : [['Account aanmaken', true], ['Klanten en wachtrij', false], ['Produceren', false]];
  return <Split title={data ? `Welkom bij ${data.org}` : 'Welkom'} intro={data?.kind === 'client' ? 'Drie korte stappen en je eerste video staat in de planning.' : 'Je bent uitgenodigd voor het EVA-team.'} steps={steps}>
    <div className="lg:hidden"><Logo /></div>
    {loading ? <Loading /> : error ? <ErrorBox error={error} /> : data.accepted ? <><h2 className="text-[30px]">Al geactiveerd</h2><p className="text-muted">Deze uitnodiging is al gebruikt. <Link className="text-white" to="/login">Log in</Link>.</p></> : <>
      <div><h2 className="text-[30px] leading-tight">Maak je account</h2><p className="mt-2 text-[14px] text-white/45">Voor <b className="text-white">{data.email}</b> als {data.role.replace('client_', '').replace('_', ' ')} bij {data.org}.</p></div>
      <form onSubmit={submit} className="space-y-5">
        <Field label="Je naam"><input className="field" required value={name} onChange={e => setName(e.target.value)} placeholder="Voor- en achternaam" /></Field>
        <Field label="Wachtwoord" hint="Minstens 8 tekens"><input className="field" type="password" required minLength={8} autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} /></Field>
        <ErrorBox error={err} />
        <Button type="submit" busy={busy} className="h-14 w-full rounded-xl text-[15px]">Account aanmaken</Button>
      </form></>}
  </Split>;
}
