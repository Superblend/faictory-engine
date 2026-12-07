// Client onboarding wizard: website scan → brand → story → voice → products → context + open questions.
// Layout from MotionSites "Aurora Onboard": steps on a video panel left, one page of questions right.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Globe, Play, Upload } from 'lucide-react';
import { api, useFetch } from '../api';
import { Button, ErrorBox, Field, Logo, VideoBg, Mono, Pill } from '../ui';
import { useMe } from '../main';

const PAGES = [
  { key: 'company', title: 'Wie zijn jullie?', sub: 'We lezen je website om kleuren, logo en toon alvast op te halen.' },
  { key: 'brand', title: 'Je merk', sub: 'Klopt wat we vonden? Pas aan of upload je SVG-logo.' },
  { key: 'story', title: 'Voor wie en waarom', sub: 'Wat de video’s moeten doen en voor wie ze zijn.' },
  { key: 'tone', title: 'Hoe klink je?', sub: 'Toon, stem en wat we nooit mogen zeggen.' },
  { key: 'products', title: 'Wat gaan we maken?', sub: 'FAiCTORY uit je eigen content, Studio op maat, of allebei.' },
  { key: 'done', title: 'Klaar voor de kick-off', sub: 'Dit is wat de director over je weet, en wat we nog vragen.' },
];
const TONES = ['warm', 'zakelijk', 'speels', 'direct', 'rustig', 'premium', 'energiek', 'nuchter', 'deskundig', 'persoonlijk'];
const PRODUCTS = [['careers', 'Vacatures → video', 'Elke nieuwe vacature wordt een film van de werkdag.'], ['news', 'Nieuws → video', 'Artikelen worden verticale nieuwsvideo’s met kaart en bron.'], ['elearning', 'E-learning → video', 'Modules worden scenario-lessen op het scherm.'], ['listings', 'Woningen → video', 'Rondleiding uit foto’s en plattegrond (binnenkort).'], ['faq', 'Vragen → GEO-antwoord', 'Korte antwoordvideo’s op klantvragen (binnenkort).'], ['studio', 'Studio explainer', 'Eén explainer op maat: concept, script, storyboard, film.']];

export default function Onboarding() {
  const { me, reload } = useMe(); const nav = useNavigate();
  const orgId = me.org!.id;
  const { data: org } = useFetch<any>(`/api/orgs/${orgId}`);
  const [page, setPage] = useState(0);
  const [a, setA] = useState<any>({ company: me.org!.name, website: '', whatYouDo: '', goals: '', audience: '', questions: '', ctaUrl: '', tone: [], toneNotes: '', avoid: '', colors: [], fonts: '', likes: '', dislikes: '', products: [], voiceId: '', voiceName: '' });
  const [scan, setScan] = useState<any>(null); const [scanning, setScanning] = useState(false); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any>(null);
  const { data: voices } = useFetch<any>('/api/voices');
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (k: string, v: any) => setA((x: any) => ({ ...x, [k]: v }));
  useEffect(() => { if (!org) return; const ob = org.onboarding || {}; if (ob.answers) setA((x: any) => ({ ...x, ...ob.answers, company: ob.answers.company || x.company })); if (ob.scan) setScan(ob.scan); if (ob.context) { setResult({ context: ob.context, brand: org.brand }); setPage(5); } else if (ob.step) setPage(Math.min(4, ob.step)); }, [org]);
  const save = (step = page) => api.put(`/api/orgs/${orgId}/onboarding`, { ...a, step }).catch(() => {});
  const doScan = async () => { if (!a.website) return; setScanning(true); setErr(null); try { const s = await api.post(`/api/orgs/${orgId}/onboarding/scan`, { website: a.website }); setScan(s); if (!a.colors.length) set('colors', s.colors.map((c: any) => c.hex).slice(0, 4)); if (!a.fonts && s.fonts?.length) set('fonts', s.fonts.slice(0, 2).join(', ')); if (!a.whatYouDo && s.description) set('whatYouDo', s.description); } catch (e: any) { setErr(e.message); } finally { setScanning(false); } };
  const upload = async (f: File) => { const fd = new FormData(); fd.append('file', f); fd.append('kind', 'logo'); try { const r = await api.post(`/api/orgs/${orgId}/files`, fd); setScan((s: any) => ({ ...(s || {}), logoFile: r.logoFile, logo: r.logoFile ? { url: `/api/orgs/${orgId}/logo?${Date.now()}`, kind: r.logoFile.endsWith('.svg') ? 'svg' : 'png' } : s?.logo })); } catch (e: any) { setErr(e.message); } };
  const next = async () => { setErr(null); if (page === 4) { setBusy(true); try { const r = await api.post(`/api/orgs/${orgId}/onboarding/submit`, { ...a, voiceName: a.voiceName }); setResult(r); setPage(5); reload(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } return; } await save(page + 1); setPage(page + 1); };
  const valid = useMemo(() => page === 0 ? !!a.company && !!a.whatYouDo : page === 2 ? !!a.goals && !!a.audience : page === 4 ? a.products.length > 0 : true, [page, a]);
  const logoUrl = scan?.logoFile ? `/api/orgs/${orgId}/logo?${scan.logoFile}` : scan?.logo?.url;

  return <main className="flex min-h-screen w-full bg-bg p-2 lg:h-screen lg:overflow-hidden lg:p-4">
    <section className="relative hidden w-[40%] flex-col justify-between overflow-hidden rounded-3xl p-10 lg:flex">
      <VideoBg opacity={.65} className="rounded-3xl" />
      <div className="relative"><Logo /></div>
      <div className="relative space-y-6">
        <div><Mono className="mb-2">Onboarding · {me.org!.name}</Mono><h1 className="text-[34px] leading-[1.08]">Vertel het ons één keer.<br /><em className="h">Elke video</em> weet het daarna.</h1></div>
        <ol className="space-y-2.5">{PAGES.map((p, i) => <li key={p.key} className={`flex h-[50px] items-center gap-3 rounded-xl px-4 text-[14.5px] font-medium transition-colors ${i === page ? 'bg-white text-bg' : i < page ? 'bg-white/10 text-white' : 'bg-white/[0.05] text-white/70 hair'}`}><span className={`grid size-6 place-items-center rounded-full text-[11px] font-semibold ${i === page ? 'bg-bg text-white' : i < page ? 'bg-ok/30 text-ok' : 'bg-white/10 text-white/40'}`}>{i < page ? <Check size={12} /> : i + 1}</span>{p.title}</li>)}</ol>
      </div>
    </section>
    <section className="flex flex-1 flex-col overflow-y-auto px-4 py-8 sm:px-10 lg:px-16">
      <div className="mx-auto w-full max-w-2xl">
        <div className="mb-6 flex items-center justify-between lg:hidden"><Logo /><Mono>stap {page + 1}/{PAGES.length}</Mono></div>
        <div key={page} className="rise">
          <Mono className="mb-2">Stap {page + 1} van {PAGES.length}</Mono>
          <h2 className="text-[30px] leading-[1.1]">{PAGES[page].title}</h2>
          <p className="mt-2 text-[14.5px] text-muted">{PAGES[page].sub}</p>
          <div className="mt-8 space-y-5">
            {page === 0 && <>
              <Field label="Bedrijfsnaam"><input className="field" required value={a.company} onChange={e => set('company', e.target.value)} /></Field>
              <Field label="Website" hint="We lezen kleuren, logo en hoe je jezelf omschrijft"><div className="flex gap-2"><input className="field" placeholder="bedrijf.nl" value={a.website} onChange={e => set('website', e.target.value)} onBlur={doScan} /><Button type="button" variant="ghost" busy={scanning} onClick={doScan} className="shrink-0"><Globe size={16} /> Lezen</Button></div></Field>
              {scan && <div className="card flex items-start gap-4 p-4 text-[13.5px]">{logoUrl ? <img src={logoUrl} alt="" className="h-10 max-w-[120px] rounded bg-white/90 object-contain p-1.5" /> : null}<div className="min-w-0"><div className="truncate font-medium text-white">{scan.title}</div><div className="mt-0.5 line-clamp-2 text-muted">{scan.description}</div><div className="mt-2 flex items-center gap-1.5">{scan.colors?.slice(0, 6).map((c: any) => <span key={c.hex} className="size-5 rounded-full ring-1 ring-white/20" style={{ background: c.hex }} title={c.hex} />)}{scan.fonts?.length ? <span className="ml-2 text-faint">{scan.fonts.slice(0, 2).join(' · ')}</span> : null}</div>{scan.warnings?.map((w: string) => <div key={w} className="mt-1.5 text-[12.5px] text-warn">{w}</div>)}</div></div>}
              <Field label="Wat doen jullie?" hint="Twee of drie zinnen, zoals je het een nieuwe klant vertelt"><textarea className="field" required value={a.whatYouDo} onChange={e => set('whatYouDo', e.target.value)} /></Field>
            </>}
            {page === 1 && <>
              <Field label="Merkkleuren" hint="Belangrijkste eerst, maximaal zes"><div className="flex flex-wrap items-center gap-2">{a.colors.map((c: string, i: number) => <span key={i} className="flex items-center gap-2 rounded-full bg-white/[0.05] py-1 pl-1 pr-3 hair"><input type="color" aria-label={`Kleur ${i + 1}`} value={c} onChange={e => set('colors', a.colors.map((x: string, j: number) => j === i ? e.target.value.toUpperCase() : x))} className="size-7 cursor-pointer rounded-full border-0 bg-transparent p-0" /><span className="font-mono text-[12px]">{c}</span><button type="button" aria-label="Verwijder" onClick={() => set('colors', a.colors.filter((_: any, j: number) => j !== i))} className="text-faint hover:text-bad">×</button></span>)}{a.colors.length < 6 && <button type="button" onClick={() => set('colors', [...a.colors, '#179ED9'])} className="btn btn-ghost btn-sm">+ kleur</button>}</div></Field>
              <Field label="Logo" hint="SVG het liefst; PNG kan tijdelijk"><div className="flex items-center gap-4"><div className="grid h-16 w-40 place-items-center rounded-xl bg-white/90 p-2">{logoUrl ? <img src={logoUrl} alt="logo" className="max-h-full max-w-full object-contain" /> : <span className="text-[12px] text-bg/50">geen logo</span>}</div><input ref={fileRef} type="file" accept=".svg,.png" hidden onChange={e => e.target.files?.[0] && upload(e.target.files[0])} /><Button type="button" variant="ghost" onClick={() => fileRef.current?.click()}><Upload size={16} /> Upload logo</Button></div>{!scan?.logoFile && <p className="mt-2 text-[12.5px] text-warn">Zonder vectorlogo rendert de engine de naam als tekst en zet QA de video op “EVA kijkt mee”. We verzinnen nooit een logo.</p>}</Field>
              <Field label="Lettertypen" hint="Als je het weet"><input className="field" placeholder="bijv. Poppins voor koppen, Open Sans voor tekst" value={a.fonts} onChange={e => set('fonts', e.target.value)} /></Field>
              <div className="grid gap-5 md:grid-cols-2"><Field label="Video’s of stijlen die je mooi vindt" hint="links of een paar woorden"><textarea className="field min-h-[72px]" value={a.likes} onChange={e => set('likes', e.target.value)} /></Field><Field label="En wat juist niet"><textarea className="field min-h-[72px]" value={a.dislikes} onChange={e => set('dislikes', e.target.value)} /></Field></div>
            </>}
            {page === 2 && <>
              <Field label="Wat moeten de video’s bereiken?" hint="Eén doel per regel"><textarea className="field" required value={a.goals} onChange={e => set('goals', e.target.value)} placeholder={'minder basisvragen aan sales\nmeer sollicitaties op logistieke vacatures'} /></Field>
              <Field label="Voor wie zijn ze?" hint="Wie kijkt, waar zitten ze mee, wat weten ze al"><textarea className="field min-h-[80px]" required value={a.audience} onChange={e => set('audience', e.target.value)} /></Field>
              <Field label="Vragen die klanten het vaakst stellen" hint="Eén per regel; dit worden video’s als er geen nieuws is"><textarea className="field" value={a.questions} onChange={e => set('questions', e.target.value)} /></Field>
              <Field label="Waar moet de kijker heen aan het eind?" hint="De pagina waar elke video naar wijst"><input className="field" placeholder="bedrijf.nl/start" value={a.ctaUrl} onChange={e => set('ctaUrl', e.target.value)} /></Field>
            </>}
            {page === 3 && <>
              <Field label="Kies maximaal vier woorden voor je toon"><div className="flex flex-wrap gap-2">{TONES.map(t => { const on = a.tone.includes(t); return <button type="button" key={t} onClick={() => set('tone', on ? a.tone.filter((x: string) => x !== t) : a.tone.length < 4 ? [...a.tone, t] : a.tone)} className={`h-9 rounded-full px-4 text-[13.5px] font-medium transition-colors ${on ? 'bg-white text-bg' : 'bg-white/[0.05] text-text hair hover:bg-white/10'}`}>{t}</button>; })}</div></Field>
              <Field label="Nog iets over hoe je klinkt?" hint="bijv. als een behulpzame buurman die toevallig ingenieur is"><textarea className="field min-h-[72px]" value={a.toneNotes} onChange={e => set('toneNotes', e.target.value)} /></Field>
              <Field label="Nooit zeggen of laten zien" hint="Eén per regel: claims, prijzen, concurrenten, onderwerpen"><textarea className="field min-h-[80px]" value={a.avoid} onChange={e => set('avoid', e.target.value)} /></Field>
              <Field label="Voice-over" hint={voices?.source === 'elevenlabs' ? 'Uit je ElevenLabs-workspace' : 'Huisstemmen; eigen stem na de kick-off'}><div className="grid gap-2 sm:grid-cols-2">{(voices?.voices || []).slice(0, 8).map((v: any) => <button type="button" key={v.voice_id} onClick={() => { set('voiceId', v.voice_id); set('voiceName', v.name); }} className={`flex items-center gap-3 rounded-xl p-3 text-left transition-colors ${a.voiceId === v.voice_id ? 'bg-white text-bg' : 'bg-white/[0.05] hair hover:bg-white/10'}`}><span className={`grid size-9 shrink-0 place-items-center rounded-full ${a.voiceId === v.voice_id ? 'bg-bg text-white' : 'bg-sky/20 text-sky-2'}`}>{v.preview_url ? <a href={v.preview_url} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} aria-label="Luister"><Play size={14} /></a> : <Play size={14} />}</span><span className="min-w-0"><span className="block truncate text-[14px] font-medium">{v.name}</span><span className={`block truncate text-[12px] ${a.voiceId === v.voice_id ? 'text-bg/60' : 'text-muted'}`}>{v.note}</span></span></button>)}</div></Field>
            </>}
            {page === 4 && <>
              <div className="grid gap-3 sm:grid-cols-2">{PRODUCTS.map(([k, t, d]) => { const on = a.products.includes(k); const soon = /binnenkort/.test(d); return <button type="button" key={k} onClick={() => set('products', on ? a.products.filter((x: string) => x !== k) : [...a.products, k])} className={`relative rounded-2xl p-4 text-left transition-colors ${on ? 'bg-white text-bg' : 'bg-white/[0.04] hair hover:bg-white/[0.08]'}`}><div className="flex items-center justify-between"><span className="text-[15px] font-semibold">{t}</span>{on ? <Check size={16} /> : soon ? <Pill tone="mute">gepland</Pill> : null}</div><p className={`mt-1 text-[13px] ${on ? 'text-bg/65' : 'text-muted'}`}>{d}</p></button>; })}</div>
              <p className="text-[13px] text-faint">Na de kick-off zet EVA de bronnen (feeds, vacaturepagina, modules) aan. Tot die tijd wordt er niets gemaakt.</p>
            </>}
            {page === 5 && result && <Summary result={result} />}
          </div>
          <ErrorBox error={err} />
          <div className="mt-8 flex items-center justify-between">
            {page > 0 && page < 5 ? <Button type="button" variant="ghost" onClick={() => setPage(page - 1)}><ArrowLeft size={16} /> Terug</Button> : <span />}
            {page < 5 ? <Button type="button" onClick={next} disabled={!valid} busy={busy}>{page === 4 ? 'Afronden' : 'Volgende'} <ArrowRight size={16} /></Button> : <Button type="button" onClick={() => nav('/app')}>Naar het platform <ArrowRight size={16} /></Button>}
          </div>
        </div>
      </div>
    </section>
  </main>;
}

export function Summary({ result }: { result: any }) {
  const c = result.context; const b = result.brand;
  return <div className="space-y-5">
    <div className="card p-5"><Mono className="mb-3">Merkprofiel</Mono>
      <div className="flex flex-wrap items-center gap-2">{(b?.colors || []).map((h: string) => <span key={h} className="flex items-center gap-2 rounded-full bg-white/[0.05] py-1 pl-1 pr-3 hair"><span className="size-6 rounded-full" style={{ background: h }} /><span className="font-mono text-[12px]">{h}</span></span>)}</div>
      <dl className="mt-4 grid gap-3 text-[13.5px] sm:grid-cols-2"><div><dt className="text-faint">Toon</dt><dd className="text-white">{c.profile.voice}</dd></div><div><dt className="text-faint">Lettertypen</dt><dd className="text-white">{c.fonts.heading} · {c.fonts.body}</dd></div><div><dt className="text-faint">Stijlpakket</dt><dd className="text-white">{c.stylePack} · {c.motion}</dd></div><div><dt className="text-faint">Stem</dt><dd className="text-white">{b?.voiceName || c.voiceSuggestion}</dd></div><div className="sm:col-span-2"><dt className="text-faint">Call-to-action</dt><dd className="text-white">{c.profile.ctaUrl}</dd></div></dl>
    </div>
    <div className="card p-5"><Mono className="mb-3">Open vragen voor de kick-off</Mono>
      <ol className="space-y-3">{c.openQuestions.map((q: any, i: number) => <li key={i} className="flex gap-3 text-[14px]"><span className="font-mono text-[12px] text-sky-2">{String(i + 1).padStart(2, '0')}</span><div><div className="text-white">{q.question}</div><div className="text-[12.5px] text-muted">{q.why}</div>{q.answer ? <div className="mt-1 text-[13px] text-ok">→ {q.answer}</div> : null}</div></li>)}</ol>
    </div>
    <p className="text-[13.5px] text-muted">Je contactpersoon bij EVA plant de kick-off. Daarna bevestigen we het profiel en start de productie.</p>
  </div>;
}
