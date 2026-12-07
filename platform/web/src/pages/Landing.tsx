// Public landing: cinematic hero on a background video (MotionSites "Cinematic Landing Page" structure), EVA's own brand.
import { Link } from 'react-router-dom';
import { ArrowRight, Film, Factory, Sparkles, ShieldCheck, Mic, Layers, Check } from 'lucide-react';
import { Logo, VideoBg, Mono } from '../ui';

const PRODUCTS = [
  { icon: Factory, title: 'FAiCTORY', kicker: 'Massa, vast formaat', text: 'Je eigen content wordt vanzelf video: vacatures, nieuws, woningen, e-learningmodules, GEO-antwoorden. Eén template per type, in jouw huisstijl, met voice-over en ondertitels in 16:9, 9:16 en 1:1.', points: ['Koppel een feed of vacaturepagina', 'Elke nieuwe pagina → video binnen het uur', 'Jij keurt goed, wij publiceren'] },
  { icon: Sparkles, title: 'EVA Studio', kicker: 'Op maat, één verhaal', text: 'Een explainer die alleen van jou is. De AI-director schrijft concept, script en beat sheet; ons team regisseert; jij keurt elke stap goed vóór er gerenderd wordt.', points: ['Concept → script → storyboard → film', 'Eén doorlopende wereld, geen slides', 'Brons, Zilver of Goud'] },
];
const STEPS = [
  ['01', 'Onboarding', 'We lezen je website, halen kleuren en logo op en stellen de open vragen voor de kick-off.'],
  ['02', 'Director', 'Claude schrijft per beat wat de kijker moet begrijpen, wat er in beeld komt en waarom.'],
  ['03', 'Engine', 'Elke frame wordt getekend in code: SVG → Chrome → ffmpeg. Geen AI-beeld, geen stockmensen.'],
  ['04', 'Review', 'Je kijkt in het platform, zet een opmerking op de seconde en keurt goed. Dan pas naar buiten.'],
];
const TIERS = [
  { name: 'Brons', price: '€950', per: 'per minuut', tone: 'brons', text: 'AI-pakket in EVA-stijl met jouw kleuren. Kick-off, script, voice-over en tot drie uur custom editwerk.' },
  { name: 'Zilver', price: '€1.950', per: 'per minuut', tone: 'zilver', text: 'Een stijl die alleen van jou is: eigen illustraties, personages uit pro-geanimeerde clips, twee feedbackrondes.' },
  { name: 'Goud', price: '€4.000', per: 'per minuut', tone: 'goud', text: 'Volledig maatwerk met art direction, storyboard-sessies en onbeperkte taalversies.' },
];
const RULES = ['Film, geen presentatie: één wereld, de camera reist', 'Alleen wat de bron zegt; onbekend wordt schematisch', 'Phosphor-iconen en echte logo’s, nooit verzonnen', 'Personages alleen als iemand precies dát doet', 'Elke overgang gemotiveerd: match cut, push-through', 'Ondertitels op het woord, nooit over het logo'];

export default function Landing() {
  return <div className="min-h-screen bg-bg text-text">
    <header className="fixed inset-x-0 top-0 z-40 flex items-center justify-between px-5 py-4 md:px-10 backdrop-blur-md bg-bg/40">
      <Link to="/"><Logo /></Link>
      <nav className="hidden items-center gap-8 text-[13.5px] font-medium text-muted md:flex"><a href="#producten" className="hover:text-white">Producten</a><a href="#werkwijze" className="hover:text-white">Werkwijze</a><a href="#prijzen" className="hover:text-white">Prijzen</a><a href="https://www.explainervideoagency.nl" className="hover:text-white">explainervideoagency.nl</a></nav>
      <Link to="/login" className="btn btn-ghost btn-sm">Inloggen</Link>
    </header>

    <section className="relative flex min-h-[100svh] flex-col justify-end overflow-hidden px-5 pb-16 pt-28 md:px-10 md:pb-20">
      <VideoBg opacity={.6} />
      <div className="relative mx-auto grid w-full max-w-[1320px] gap-10 md:grid-cols-12 md:items-end">
        <div className="md:col-span-8">
          <Mono className="mb-5 whitespace-normal rise">EVA Explainer Video Agency · Amsterdam · sinds 2016</Mono>
          <h1 className="text-[38px] leading-[1] md:text-[88px] md:leading-[.98] rise-2">Video’s die <em className="h">uitleggen</em>, <br className="hidden md:block" />in jouw huisstijl, <br className="hidden md:block" />uit je eigen content.</h1>
        </div>
        <div className="md:col-span-4 md:pb-3">
          <p className="max-w-sm text-[16px] leading-relaxed text-text/85 rise-3">FAiCTORY maakt elke vacature, elk nieuwsbericht en elke module vanzelf tot film. EVA Studio maakt de explainer die alleen van jou is. Jij keurt goed op één plek.</p>
          <div className="mt-6 flex flex-wrap gap-3 rise-4"><Link to="/login" className="btn btn-primary">Naar het platform <ArrowRight size={16} /></Link><a href="#werkwijze" className="btn btn-ghost">Hoe het werkt</a></div>
        </div>
      </div>
    </section>

    <div className="relative overflow-hidden border-y border-line py-5">
      <div className="marquee flex w-max gap-12 whitespace-nowrap text-[13px] uppercase tracking-[.2em] text-muted/70">{[...Array(2)].flatMap((_, k) => ['Allianz', 'DHL', 'APG', 'Miele', 'Salland', 'Coolblue', 'Hartstichting', 'ANWB', 'Layer', 'TIP Trailer'].map(n => <span key={n + k}>{n}</span>))}</div>
    </div>

    <section id="producten" className="mx-auto max-w-[1320px] px-5 py-20 md:px-10 md:py-28">
      <Mono className="mb-3">01 — Twee producten, één engine</Mono>
      <h2 className="max-w-3xl text-[32px] leading-[1.05] md:text-[48px]">Massa waar het kan, <em className="h">maatwerk</em> waar het moet.</h2>
      <div className="mt-10 grid gap-5 md:grid-cols-2">
        {PRODUCTS.map(p => <div key={p.title} className="group relative card glow p-7 md:p-9">
          <span className="cb cb-tl" /><span className="cb cb-tr" /><span className="cb cb-bl" /><span className="cb cb-br" />
          <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-2xl bg-sky/15 text-sky-2 ring-1 ring-sky/40"><p.icon size={20} /></span><div><Mono>{p.kicker}</Mono><h3 className="text-[24px]">{p.title}</h3></div></div>
          <p className="mt-5 text-[15px] leading-relaxed text-text/85">{p.text}</p>
          <ul className="mt-5 space-y-2 text-[14px]">{p.points.map(x => <li key={x} className="flex items-center gap-2.5"><Check size={15} className="text-sky-2" />{x}</li>)}</ul>
        </div>)}
      </div>
    </section>

    <section id="werkwijze" className="border-y border-line bg-bg-2/60">
      <div className="mx-auto max-w-[1320px] px-5 py-20 md:px-10 md:py-28">
        <Mono className="mb-3">02 — Werkwijze</Mono>
        <h2 className="max-w-3xl text-[32px] leading-[1.05] md:text-[48px]">Van bron naar film in vier stappen, met een mens op elke drempel.</h2>
        <div className="mt-12 grid gap-px overflow-hidden rounded-[22px] bg-line md:grid-cols-4">
          {STEPS.map(([n, t, d]) => <div key={n} className="bg-bg p-7"><div className="font-mono text-[12px] text-sky-2">{n}</div><h3 className="mt-3 text-[19px]">{t}</h3><p className="mt-2 text-[14px] leading-relaxed text-muted">{d}</p></div>)}
        </div>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {[[Film, 'Eigen renderer', 'Elk beeld is een functie van de tijd. Geen AI-video, geen stock, dus elke render is exact herhaalbaar en volledig in je huisstijl.'], [Mic, 'Voice-over op het woord', 'ElevenLabs spreekt het script per regel in; beats rekken mee en ondertitels volgen het gesproken woord.'], [ShieldCheck, 'Waarheidscheck', 'De director zet elk getal en elke naam tegenover de bron. Wat niet in de bron staat, komt niet in beeld.']].map(([I, t, d]: any) => <div key={t} className="card p-7"><I size={20} className="text-sky-2" /><h3 className="mt-4 text-[18px]">{t}</h3><p className="mt-2 text-[14px] leading-relaxed text-muted">{d}</p></div>)}
        </div>
      </div>
    </section>

    <section className="mx-auto max-w-[1320px] px-5 py-20 md:px-10 md:py-28">
      <div className="grid gap-10 md:grid-cols-12">
        <div className="md:col-span-5"><Mono className="mb-3">03 — Directieregels</Mono><h2 className="text-[32px] leading-[1.05] md:text-[44px]">Elke klantreview wordt een <em className="h">regel</em>.</h2><p className="mt-4 text-[15px] text-muted">Wat één keer fout ging, blijft gefixt: de regels uit alle reviews staan in de engine en de QA checkt ze vóór een render naar buiten gaat.</p></div>
        <ul className="grid gap-3 md:col-span-7 md:grid-cols-2">{RULES.map((r, i) => <li key={r} className="card flex gap-3 p-5"><span className="font-mono text-[12px] text-sky-2">{String(i + 1).padStart(2, '0')}</span><span className="text-[14px]">{r}</span></li>)}</ul>
      </div>
    </section>

    <section id="prijzen" className="border-t border-line bg-bg-2/60">
      <div className="mx-auto max-w-[1320px] px-5 py-20 md:px-10 md:py-28">
        <Mono className="mb-3">04 — Pakketten</Mono>
        <h2 className="max-w-3xl text-[32px] leading-[1.05] md:text-[48px]">Je betaalt per minuut video. Taalversies zonder meerprijs.</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {TIERS.map(t => <div key={t.name} className="card relative overflow-hidden p-7"><div className="absolute inset-x-0 top-0 h-1" style={{ background: `var(--color-${t.tone})` }} /><Mono>{t.name}</Mono><div className="mt-3 flex items-baseline gap-2"><span className="font-head text-[40px] font-medium tracking-tight text-white">{t.price}</span><span className="text-[13px] text-muted">{t.per}</span></div><p className="mt-4 text-[14px] leading-relaxed text-muted">{t.text}</p></div>)}
        </div>
        <p className="mt-6 text-[13px] text-faint">Hybride video met presentator vanaf €5.000 tot twee minuten · 10% seriekorting vanaf vijf video’s · FAiCTORY op credits per maand.</p>
      </div>
    </section>

    <section className="relative overflow-hidden">
      <VideoBg opacity={.35} />
      <div className="relative mx-auto max-w-[1320px] px-5 py-24 md:px-10 md:py-36 text-center">
        <Layers size={28} className="mx-auto text-sky-2" />
        <h2 className="mx-auto mt-6 max-w-3xl text-[36px] leading-[1.02] md:text-[64px]">Klaar om je eerste <em className="h">film</em> te zien?</h2>
        <div className="mt-8 flex justify-center gap-3"><Link to="/login" className="btn btn-primary">Inloggen <ArrowRight size={16} /></Link><a href="mailto:eva@explainervideoagency.nl" className="btn btn-ghost">Uitnodiging aanvragen</a></div>
      </div>
    </section>

    <footer className="border-t border-line px-5 py-10 md:px-10"><div className="mx-auto flex max-w-[1320px] flex-col justify-between gap-6 md:flex-row md:items-center"><Logo /><div className="text-[13px] text-muted">EVA Explainer Video Agency · Vlierweg 12, 1032 LG Amsterdam · +31 20 261 2489 · eva@explainervideoagency.nl</div><div className="font-mono text-[11px] uppercase tracking-[.16em] text-faint">© {new Date().getFullYear()} EVA</div></div></footer>
  </div>;
}
