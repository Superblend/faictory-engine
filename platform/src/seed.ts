// Demo data: the EVA agency, the test clients from brands/clients/, their approved test videos (imported from jobs/),
// one Studio project. Passwords: EVA_DEMO_PASSWORD (default eva-demo). Nothing here is a secret.
import fs from 'node:fs';
import path from 'node:path';
import { get, insert, all, now, id, J, event, run } from './db.ts';
import { hashPassword, newInviteToken } from './auth.ts';
import { env, ROOT, BRANDS } from './config.ts';
import { readBrand } from './engine.ts';

export function seedIfEmpty() { if (!get('SELECT 1 FROM orgs LIMIT 1')) seed(); }

export function seed(force = false) {
  if (force) for (const t of ['comments', 'events', 'files', 'videos', 'projects', 'sources', 'invites', 'sessions', 'users', 'orgs']) run(`DELETE FROM ${t}`);
  if (get('SELECT 1 FROM orgs LIMIT 1')) { console.log('database is niet leeg; gebruik `npm run cli seed -- --force`'); return; }
  const pw = hashPassword(env.demoPassword);
  const agency = insert('orgs', { id: id('org'), slug: 'eva', name: 'EVA Explainer Video Agency', kind: 'agency', plan: 'agency', credits: 0, credits_used: 0, website: 'explainervideoagency.nl', onboarding_status: 'confirmed', created_at: now() });
  const user = (org: any, email: string, name: string, role: string) => insert('users', { id: id('usr'), org_id: org.id, email, name, role, password_hash: pw, created_at: now() });
  user(agency, 'owner@eva.local', 'Eigenaar EVA', 'owner'); user(agency, 'producer@eva.local', 'Producer EVA', 'producer'); user(agency, 'viewer@eva.local', 'Kijker EVA', 'viewer');

  // havenstad's brand file lives in brands/; the engine's client dir is brands/clients → copy once
  for (const f of ['havenstad.json', 'havenstad-logo.svg']) { const src = path.join(ROOT, 'brands', f), dst = path.join(BRANDS, f); if (fs.existsSync(src) && !fs.existsSync(dst)) fs.copyFileSync(src, dst); }

  const clients: Record<string, any> = {};
  const client = (slug: string, name: string, plan: string, website: string, status: string, profile: any, credits = 60) => {
    const b = readBrand(slug);
    const brand = b ? { colors: Object.values(b.colors || {}), palette: { primary: b.colors?.primary, accent: b.colors?.accent, ink: b.colors?.ink || '#10263A', background: b.colors?.background || '#FFFFFF' }, fonts: b.fonts, logoFile: b.logo || null, tone: b.tone, voiceId: b.voice?.voice_id || null } : null;
    const o = insert('orgs', { id: id('org'), slug, name, kind: 'client', plan, credits, credits_used: 0, website, onboarding_status: status, brand_json: J(brand), profile_json: J(profile), onboarding_json: J({ answers: { company: name, website, whatYouDo: profile.industry, audience: profile.audience, tone: profile.tone || [] }, context: status === 'confirmed' ? { profile, palette: brand?.palette, fonts: brand?.fonts, openQuestions: [] } : null }), created_at: now() });
    clients[slug] = o; return o;
  };
  const coolblue = client('coolblue', 'Coolblue', 'zilver', 'coolblue.nl', 'confirmed', { industry: 'Webwinkel en bezorging van consumentenelektronica', audience: 'Kandidaten voor logistieke en bezorgfuncties (mbo, hands-on)', voice: 'Speels, direct, korte Nederlandse zinnen ("Gewoon doen.", "Yes! We zijn een match.")', goals: ['Meer sollicitaties op logistieke vacatures', 'De werkdag laten zien, niet opsommen'], avoid: ['Beloftes over salaris buiten de vacaturetekst', 'Stockbeelden en AI-mensen'], ctaUrl: 'coolblue.nl/vacatures', evergreen: ['Hoe ziet een dag als teamleider eruit?'], facts: ['Logo en kleuren uit coolblue.nl (nov 2026)', 'Huisfont DobraSlab is gelicentieerd: Open Sans tot het bestand er is'] }, 200);
  const trein = client('treinreiziger', 'Treinreiziger.nl', 'brons', 'treinreiziger.nl', 'confirmed', { industry: 'Reisnieuws voor treinreizigers', audience: 'Forenzen en reizigers in Nederland', voice: 'Nieuws, feitelijk, zonder opsmuk', goals: ['Elk belangrijk artikel binnen een uur als verticale video'], avoid: ['Speculatie', 'Namen van individuele reizigers'], ctaUrl: 'treinreiziger.nl', evergreen: [], facts: ['Alleen een grijze PNG van het logo: vectorlogo opvragen'] });
  const haven = client('havenstad', 'Havenstad Logistics', 'zilver', 'havenstad-logistics.nl', 'confirmed', { industry: 'Logistiek dienstverlener (fictieve testklant)', audience: 'Medewerkers op kantoor en in de loods', voice: 'Rustig, duidelijk, collegiaal', goals: ['Scenario-lessen per onderwerp voor de academy'], avoid: ['Echte namen van collega’s'], ctaUrl: 'academy.havenstad-logistics.nl', evergreen: ['Phishing herkennen', 'Veilig wachtwoordgebruik'], facts: [] });
  const salland = client('salland', 'Salland Zorgverzekeringen', 'goud', 'salland.nl', 'answering', { industry: 'Zorgverzekeraar (werkgeversproposities)', audience: 'Werkgevers en HR-professionals', voice: 'Warm, dichtbij ("Wij zijn er voor je.")', goals: ['De AE-versie van de Werkgever-explainer herbouwen in de engine en vergelijken'], avoid: [], ctaUrl: 'salland.nl/werkgever', evergreen: [], facts: ['Bron: Salland Werkgever projectbestanden (EVA)'] });
  const cu = (o: any, slug: string) => { user(o, `admin@${slug}.local`, `Admin ${o.name}`, 'client_admin'); user(o, `approver@${slug}.local`, `Approver ${o.name}`, 'client_approver'); user(o, `viewer@${slug}.local`, `Kijker ${o.name}`, 'client_viewer'); };
  cu(coolblue, 'coolblue'); cu(trein, 'treinreiziger'); cu(haven, 'havenstad'); user(salland, 'admin@salland.local', 'Admin Salland', 'client_admin');
  insert('invites', { token: newInviteToken(), org_id: salland.id, email: 'hr@salland.nl', role: 'client_approver', created_at: now() });

  // sources
  insert('sources', { id: id('src'), org_id: coolblue.id, kind: 'careers', url: 'https://www.coolblue.nl/vacatures', template: 'vacancy-journey', label: 'Vacatures (logistiek)', enabled: 1, daily_cap: 3, formats_json: J(['16:9', '9:16']), created_at: now() });
  insert('sources', { id: id('src'), org_id: trein.id, kind: 'news', url: 'https://www.treinreiziger.nl/feed/', template: 'news-map', label: 'Nieuwsfeed', enabled: 1, daily_cap: 5, formats_json: J(['9:16', '16:9']), created_at: now() });
  insert('sources', { id: id('src'), org_id: haven.id, kind: 'elearning', url: null, template: 'elearn-scenario', label: 'Academy-modules (upload)', enabled: 1, daily_cap: 2, formats_json: J(['16:9']), created_at: now() });

  // the approved test videos: imported from jobs/ and sent through the worker (stills now, mp4 where Python + ffmpeg exist)
  const importJob = (o: any, file: string, title: string, sourceUrl: string | null) => {
    const p = path.join(ROOT, 'jobs', file); if (!fs.existsSync(p)) return;
    const job = JSON.parse(fs.readFileSync(p, 'utf8'));
    const v = insert('videos', { id: id('vid'), org_id: o.id, product: 'factory', template: job.template, title, source_url: sourceUrl, status: 'queued', step: 'Geïmporteerd uit jobs/', progress: 0, job_id: job.id, job_json: J(job), formats_json: J(job.formats || ['16:9']), created_at: now(), updated_at: now() });
    event(o.id, 'video', v.id, 'imported', { job: file });
  };
  importJob(coolblue, 'coolblue-teamlead-v3.json', 'Logistiek Teamleider Bezorging — Almere (v3.2, goedgekeurd)', 'https://www.coolblue.nl/vacatures/logistiek-teamleider-bezorging');
  importJob(trein, 'treinreiziger-meppel-leeuwarden.json', '9 dagen geen treinen Meppel–Leeuwarden', 'https://www.treinreiziger.nl/');
  importJob(haven, 'havenstad-elearning-phishing.json', 'Phishing herkennen — scenario-les', null);

  // Studio project (the EVA benchmark)
  const prj = insert('projects', { id: id('prj'), org_id: salland.id, title: 'Salland Werkgever — explainer (EVA benchmark)', tier: 'goud', status: 'brief', brief_json: J({ title: 'Salland Werkgever — explainer', goal: 'Werkgevers laten zien wat de collectieve zorgverzekering van Salland voor hun medewerkers doet, en de After Effects-versie benchmarken tegen de engine.', audience: 'HR-managers en ondernemers in Oost-Nederland', message: 'Met Salland Werkgever regel je in één keer een zorgverzekering waar je medewerkers echt iets aan hebben, dichtbij en persoonlijk.', mustInclude: 'Wij zijn er voor je. · collectiviteitskorting · persoonlijk contact', mustAvoid: 'Premiebedragen die niet in de bron staan', tone: 'warm, dichtbij', length: 75, cta: 'Kijk op salland.nl/werkgever', material: 'Salland Werkgever projectbestanden (script + AE-render) in library/', references: 'Yum Yum Videos: Built In, Chargebee', notes: '' }), created_at: now(), updated_at: now() });
  event(salland.id, 'project', prj.id, 'created', { title: prj.title });
  console.log(`seed klaar: ${all('SELECT 1 FROM orgs').length} organisaties, ${all('SELECT 1 FROM users').length} gebruikers, ${all('SELECT 1 FROM videos').length} video's, wachtwoord "${env.demoPassword}"`);
}
