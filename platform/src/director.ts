// AI director: turns onboarding answers into a client context, a source into template data + script,
// and a Studio brief into concept → script → beat sheet. Reads docs/RULES.md + docs/STYLES.md first, like CLAUDE.md says.
// Claude (claude-opus-5-5, structured outputs) when ANTHROPIC_API_KEY is set; otherwise deterministic mocks that follow the same rules.
import fs from 'node:fs';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { ROOT, env, tools } from './config.ts';
import { template, sampleJob } from './engine.ts';
import { directorRules, SECTIONS } from './rules.ts';

const read = (p: string) => { try { return fs.readFileSync(path.join(ROOT, p), 'utf8'); } catch { return ''; } };
let _client: Anthropic | null = null;
const client = () => (_client ??= new Anthropic({ apiKey: env.anthropicKey }));
const isMock = () => tools().director === 'mock';

// Stable prefix (cached): role + the director rules. Volatile task text comes after it.
// docs/RULES.md + the rules owners activated in the platform (src/rules.ts)
const RULES = () => `# Director rules (from client reviews)\n${directorRules()}\n\n# Style playbook\n${read('docs/STYLES.md')}`;
const ROLE = `You are the director of the EVA engine (EVA Explainer Video Agency, Amsterdam). Videos are rendered by our own code (SVG frame(t) → Chrome → ffmpeg), never by an AI video generator.
You write Dutch unless the source is in another language. You never invent facts, numbers, logos, vehicles, routes or brand items: only what the source or the client says. Unknown → generic.
Captions carry the written form (€3.500, 29 dagen), the spoken form (vo) writes numbers out so the voice reads them right.`;

export type Usage = { model: string; input: number; output: number; cacheRead: number; cacheWrite: number };
async function structured<T extends z.ZodType>(task: string, schema: T, user: string, effort: 'low' | 'medium' | 'high' = 'high', opts: { model?: string; onUsage?: (u: Usage) => void } = {}): Promise<z.infer<T>> {
  const model = opts.model || env.model;
  const res = await client().beta.messages.parse({
    model, max_tokens: 16000,
    // a safety decline re-runs on a fallback model; Haiku has no server-side fallback
    ...(model.includes('haiku') ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }),
    output_config: { effort, format: betaZodOutputFormat(schema) },
    system: [{ type: 'text', text: ROLE + '\n\n' + RULES(), cache_control: { type: 'ephemeral' } }, { type: 'text', text: `Task: ${task}` }],
    messages: [{ role: 'user', content: user }],
  });
  const u: any = res.usage || {};
  opts.onUsage?.({ model: res.model || model, input: u.input_tokens || 0, output: u.output_tokens || 0, cacheRead: u.cache_read_input_tokens || 0, cacheWrite: u.cache_creation_input_tokens || 0 });
  if (res.stop_reason === 'refusal') throw new Error('De director weigerde deze opdracht (veiligheidsfilter).');
  if (!res.parsed_output) throw new Error('De director gaf geen geldig antwoord terug.');
  return res.parsed_output;
}
// list prices per million tokens (input, output); cache reads are 10%, cache writes 125% of input
const PRICE: Record<string, [number, number]> = { 'claude-opus-5-5': [4, 20], 'claude-sonnet-5-5': [2, 10], 'claude-haiku-5-5': [0.1, 0.5] };
export const costOf = (u: Usage) => { const [i, o] = PRICE[Object.keys(PRICE).find(k => u.model.startsWith(k)) || 'claude-opus-5-5']; return (u.input * i + u.cacheRead * i * .1 + u.cacheWrite * i * 1.25 + u.output * o) / 1e6; };

// ---------- onboarding → client context ----------
export const OnboardingAnswers = z.object({
  company: z.string(), website: z.string().default(''), whatYouDo: z.string().default(''), goals: z.string().default(''), audience: z.string().default(''),
  questions: z.string().default(''), ctaUrl: z.string().default(''), tone: z.array(z.string()).default([]), toneNotes: z.string().default(''), avoid: z.string().default(''),
  colors: z.array(z.string()).default([]), fonts: z.string().default(''), likes: z.string().default(''), dislikes: z.string().default(''),
  products: z.array(z.string()).default([]), voiceId: z.string().default(''), language: z.string().default('nl'),
});
export type Answers = z.infer<typeof OnboardingAnswers>;
export const ClientContext = z.object({
  profile: z.object({ industry: z.string(), audience: z.string(), voice: z.string(), goals: z.array(z.string()), avoid: z.array(z.string()), ctaUrl: z.string(), evergreen: z.array(z.string()), facts: z.array(z.string()) }),
  palette: z.object({ primary: z.string(), accent: z.string(), ink: z.string(), background: z.string() }),
  fonts: z.object({ heading: z.string(), body: z.string() }),
  motion: z.enum(['calm', 'snappy', 'bouncy']),
  stylePack: z.enum(['brand-tinted-flat', 'grain-geometric', 'science-depth', 'airy-people', 'bold-character']),
  voiceSuggestion: z.string(),
  openQuestions: z.array(z.object({ question: z.string(), why: z.string(), answer: z.string().nullable() })).max(6),
});
export type Context = z.infer<typeof ClientContext>;
const lines = (s: string) => String(s || '').split(/\r?\n|;/).map(x => x.trim().replace(/^[-•*]\s*/, '')).filter(Boolean);

export async function buildContext(a: Answers, scan: { title?: string; description?: string; text?: string; colors?: { hex: string }[]; fonts?: string[] } | null): Promise<Context> {
  if (isMock()) return mockContext(a, scan);
  const user = `Onboarding answers:\n${JSON.stringify(a, null, 2)}\n\nWebsite: ${scan ? `${scan.title}\n${scan.description}\n${(scan.text || '').slice(0, 5000)}\nColours seen: ${(scan.colors || []).map(c => c.hex).join(', ') || 'none'}\nFonts seen: ${(scan.fonts || []).join(', ') || 'none'}` : 'not available'}`;
  return structured('Write the client context every scriptwriter and director reads: profile (how they talk, in one or two sentences), goals, avoid list, call to action, evergreen questions, the facts we know, a palette from their colours (primary, accent, ink, background), fonts, motion feel, a style pack from the playbook, a voice-over suggestion (gender/tone/pace), and at most 6 open questions for the kick-off (each with why it matters). Only from what they wrote or the site shows.', ClientContext, user, 'medium');
}
export function mockContext(a: Answers, scan: any): Context {
  const colors = a.colors.length ? a.colors : (scan?.colors || []).map((c: any) => c.hex);
  const cta = a.ctaUrl || a.website || '';
  const goals = lines(a.goals), avoid = lines(a.avoid), evergreen = lines(a.questions);
  const open: Context['openQuestions'] = [];
  if (!a.ctaUrl) open.push({ question: 'Waar moet de kijker aan het eind van elke video heen?', why: cta ? `Elke video eindigt met een call-to-action; we gaan nu uit van ${cta}.` : 'Elke video eindigt met een call-to-action.', answer: null });
  if (!colors.length) open.push({ question: 'Welke merkkleuren gebruiken we?', why: 'Geen kleuren opgegeven of gevonden op de site.', answer: null });
  open.push({ question: 'Hebben jullie een SVG-logo en een merkboek (lettertypen)?', why: 'We gebruiken alleen het echte logo en de echte fonts (regel 11).', answer: null });
  if (!evergreen.length) open.push({ question: 'Welke vragen stellen klanten jullie het vaakst?', why: 'Die worden video’s als er geen nieuws is.', answer: null });
  open.push({ question: 'Wat moet vooraf goedgekeurd worden (claims, prijzen, juridisch)?', why: 'Houdt elke video veilig om te publiceren.', answer: null });
  if (!avoid.length) open.push({ question: 'Zijn er woorden, onderwerpen of concurrenten die we nooit noemen?', why: 'Er is niets opgegeven om te vermijden.', answer: null });
  const tone = a.tone.length ? a.tone.join(', ') : 'helder, vriendelijk';
  return {
    profile: { industry: (a.whatYouDo.split(/[.\n]/)[0] || scan?.description || '').slice(0, 140), audience: a.audience, voice: `${tone}. ${a.toneNotes}`.trim(), goals: goals.length ? goals : ['Uitleggen voordat het gesprek begint'], avoid, ctaUrl: cta || 'nog bevestigen', evergreen, facts: scan?.description ? [scan.description.slice(0, 200)] : [] },
    palette: { primary: colors[0] || '#179ED9', accent: colors[1] || '#FFB020', ink: '#10263A', background: '#FFFFFF' },
    fonts: { heading: a.fonts || (scan?.fonts?.[0] || 'Poppins'), body: scan?.fonts?.[1] || 'Open Sans' },
    motion: a.tone.some(t => /speels|energiek|playful/i.test(t)) ? 'bouncy' : a.tone.some(t => /rustig|calm|premium/i.test(t)) ? 'calm' : 'snappy',
    stylePack: /zorg|health|bio|lab/i.test(a.whatYouDo) ? 'science-depth' : /saas|software|fintech|platform/i.test(a.whatYouDo) ? 'grain-geometric' : /onderwijs|hr|school|opleid/i.test(a.whatYouDo) ? 'airy-people' : 'brand-tinted-flat',
    voiceSuggestion: /zorg|health|onderwijs/i.test(a.whatYouDo) ? 'Warme, rustige vrouwenstem (Ruth), tempo 1.0' : 'Heldere, zakelijke stem (Roland), tempo 1.0',
    openQuestions: open.slice(0, 6),
  };
}

export const MeetingUpdate = z.object({ answers: z.array(z.object({ question: z.string(), answer: z.string().nullable() })), facts: z.array(z.string()), profilePatch: z.object({ voice: z.string().nullable(), ctaUrl: z.string().nullable(), audience: z.string().nullable() }) });
export async function applyMeeting(ctx: Context, summary: string): Promise<z.infer<typeof MeetingUpdate>> {
  if (isMock()) {
    const low = summary.toLowerCase();
    return { answers: ctx.openQuestions.map(q => ({ question: q.question, answer: low.includes('logo') && /logo/i.test(q.question) ? 'Besproken in de kick-off: zie samenvatting.' : null })), facts: lines(summary).slice(0, 8).map(s => s.slice(0, 160)), profilePatch: { voice: null, ctaUrl: null, audience: null } };
  }
  return structured('Update the client context after the kick-off meeting: answer each open question only from the summary (null when it was not covered), list the new facts that matter for making their videos (short lines), and give profile fields the meeting clearly changed (null otherwise).', MeetingUpdate, `Client context:\n${JSON.stringify({ profile: ctx.profile, openQuestions: ctx.openQuestions }, null, 2)}\n\nKick-off summary:\n${summary.slice(0, 12000)}`, 'medium');
}

// ---------- FAiCTORY: source → template data + script ----------
export const FactoryFill = z.object({
  title: z.string(), fits: z.boolean(), fitNote: z.string(),
  data_json: z.string().describe('JSON object with exactly the keys of the template data (same shapes as the sample), filled from the source'),
  script: z.array(z.object({ vo: z.string(), caption: z.string() })),
  truth: z.array(z.object({ claim: z.string(), source: z.string() })).describe('every number/name on screen with the source sentence it comes from'),
  highlight: z.array(z.string()).default([]),
});
export type Fill = { title: string; fits: boolean; fitNote: string; data: any; script: { vo: string; caption: string }[]; truth: { claim: string; source: string }[] };

export async function directFactory(tid: string, source: { url?: string; text: string }, brand: any, ctx: Context | null): Promise<Fill> {
  const t = template(tid); if (!t) throw new Error(`Onbekende template ${tid}`);
  const sample = sampleJob(tid);
  if (!sample) throw new Error(`Template ${tid} heeft nog geen voorbeeldjob (status ${t.status}).`);
  if (isMock()) return mockFactory(tid, source, brand, sample);
  const user = `Template: ${t.id} — ${t.label}\nFit: ${t.fit}\nStory per beat:\n${(t.schema?.story || []).map((s: string, i: number) => `${i + 1}. ${s}`).join('\n')}\nRules: ${(t.schema?.rules || []).join(' | ')}\nData schema: ${JSON.stringify(t.schema?.data || {})}\nSample data (keep every key, keep the shape; replace the content with the source's facts, keep generic labels when the source is silent):\n${JSON.stringify(sample.data)}\nSample script (${sample.script.length} lines, same beats):\n${JSON.stringify(sample.script)}\n\nBrand: ${JSON.stringify({ name: brand?.name, tone: brand?.tone, colors: brand?.colors })}\nClient context: ${ctx ? JSON.stringify(ctx.profile) : 'none'}\n\nSOURCE${source.url ? ` (${source.url})` : ''}:\n${source.text.slice(0, 14000)}`;
  const out = await structured(`Fill the ${t.id} template from the source: data_json (same keys as the sample data; do not add keys; keep beats as in the sample), ${t.schema?.scriptLines || sample.script.length} script lines (vo spoken form, caption written form, each ≤ 24 words, in the client's tone), the truth table, and whether the source fits this template (fits=false with fitNote when it does not: e.g. a non-logistics vacancy for a parcel-journey film).`, FactoryFill, user);
  let data: any = {};
  try { data = JSON.parse(out.data_json); } catch { throw new Error('Director leverde ongeldige data_json'); }
  const merged = { ...sample.data, ...Object.fromEntries(Object.entries(data).filter(([k]) => k in sample.data)) , beats: sample.data.beats };
  if (out.highlight.length && 'highlight' in sample.data) merged.highlight = out.highlight;
  return { title: out.title, fits: out.fits, fitNote: out.fitNote, data: merged, script: out.script, truth: out.truth };
}

// deterministic stand-in: the sample story with the facts we can read from the source by pattern
export function mockFactory(tid: string, source: { url?: string; text: string }, brand: any, sample: any): Fill {
  const txt = source.text || '';
  const data = JSON.parse(JSON.stringify(sample.data));
  const script = JSON.parse(JSON.stringify(sample.script));
  const truth: Fill['truth'] = [];
  const first = (re: RegExp) => { const m = txt.match(re); return m ? m[1].trim() : null; };
  let title = `${brand?.name || 'Video'} — ${template(tid)?.label || tid}`;
  if (tid === 'vacancy-journey') {
    const role = first(/(?:vacature|functie|job title|role)[:\s-]+([^\n.]{4,60})/i) || first(/^([A-Z][^\n]{6,60})\n/m);
    const city = first(/\b(?:locatie|standplaats|plaats|in)[:\s]+([A-Z][a-zA-Z' -]{2,30})\b/i);
    const hours = first(/(\d{2})\s*(?:uur|u\b|hours)/i);
    const salary = txt.match(/€\s?([\d.]{4,6})\s*(?:-|–|tot)\s*€?\s?([\d.]{4,6})/);
    const days = first(/(\d{2})\s*(?:vakantiedagen|verlofdagen|vrije dagen)/i);
    if (role) { data.role = role; title = `${brand?.name || ''} — ${role}`.trim(); truth.push({ claim: role, source: 'functietitel' }); }
    if (city) { data.city = city; }
    data.roleSub = [city, hours ? `${hours} uur` : null, first(/\b(mbo|hbo|wo)\b/i)].filter(Boolean).join(' · ') || data.roleSub;
    if (salary) { data.benefits[0] = { kind: 'coins', title: `€${salary[1]} – €${salary[2]}`, sub: 'bruto per maand' }; truth.push({ claim: data.benefits[0].title, source: salary[0] }); }
    if (days) { data.benefits[1] = { kind: 'calendar', big: days, title: 'vakantiedagen', sub: 'bij een fulltime contract' }; truth.push({ claim: `${days} vakantiedagen`, source: `${days} vakantiedagen` }); }
    if (brand?.name) { data.ctaUrl = (source.url ? source.url.replace(/^https?:\/\/(www\.)?/, '').split('/').slice(0, 2).join('/') : data.ctaUrl); }
    script[1] = { vo: `Als ${data.role} in ${data.city} leid je je eigen team.`, caption: `Als ${data.role} in ${data.city} leid je je eigen team.` };
    const b = data.benefits; script[6] = { vo: `Daarvoor krijg je ${b[0].title.replace(/€/g, '').replace(/\./g, '')} euro per maand, ${b[1].big} vakantiedagen, ${b[2].title} en ${b[3].title}.`, caption: `Daarvoor krijg je ${b[0].title} per maand, ${b[1].big} vakantiedagen, ${b[2].title} en ${b[3].title}.` };
  } else if (tid === 'elearn-scenario') {
    const app = first(/(?:intranet|portal|mail(?:box)?|systeem)[:\s]+([A-Z][\w -]{3,30})/) ; if (app) data.appName = app;
    if (brand?.name) { data.academy = `${brand.name} Academy`; data.realDomain = (source.url ? new URL(/^https?:/.test(source.url) ? source.url : 'https://' + source.url).hostname.replace(/^www\./, '') : data.realDomain); }
    title = `${brand?.name || ''} — Phishing herkennen`.trim();
  } else if (tid === 'news-map') {
    const n = first(/(\d+)\s*dagen/i); if (n) { data.hookBig = `${n} dagen`; truth.push({ claim: data.hookBig, source: `${n} dagen` }); }
    if (brand?.name) data.brandWord = brand.name;
    data.source = source.url ? `Bron: ${source.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]}` : data.source;
    title = `${brand?.name || ''} — ${data.hookBig} ${data.hookSub}`.trim();
  }
  return { title, fits: true, fitNote: 'Mock-director: voorbeeldverhaal met de feiten die uit de bron te lezen zijn. Zet ANTHROPIC_API_KEY voor de echte director.', data, script, truth };
}

// ---------- Studio: brief → concept → script → beat sheet ----------
export const Brief = z.object({ title: z.string(), goal: z.string(), audience: z.string(), message: z.string(), mustInclude: z.string().default(''), mustAvoid: z.string().default(''), tone: z.string().default(''), length: z.number().default(75), cta: z.string().default(''), material: z.string().default(''), references: z.string().default('') });
export const Concept = z.object({
  title: z.string(), logline: z.string(), oneIdea: z.string().describe('the one thing the viewer must leave with'),
  analogy: z.string().describe('the one true image or analogy that carries the film'), thread: z.string().describe('hero object or POV the camera follows through one continuous world'),
  world: z.string(), stylePack: z.string(), characters: z.string().describe('where a person is needed and why; "none" when motion graphics carry it'),
  durationSec: z.number(), hook: z.string(), structure: z.array(z.string()),
});
export const Script = z.object({ lines: z.array(z.object({ vo: z.string(), caption: z.string(), intent: z.string().describe('what the viewer must understand after this line') })) });
export const Beats = z.object({ beats: z.array(z.object({
  n: z.number(), line: z.number().describe('script line index, 0-based'), understand: z.string(), visual: z.string(), mode: z.enum(['mg', 'ui', 'pov', 'character', 'data', 'map']),
  why: z.string(), transitionIn: z.string(), sfx: z.string(), seconds: z.number(), textOnScreen: z.string().describe('only numbers, names, key words; empty when none'),
})) });
export type ConceptT = z.infer<typeof Concept>; export type ScriptT = z.infer<typeof Script>; export type BeatsT = z.infer<typeof Beats>;

export async function studioConcept(brief: z.infer<typeof Brief>, ctx: Context | null, brand: any): Promise<ConceptT> {
  if (isMock()) return mockConcept(brief, brand);
  return structured('Write the concept for a custom explainer (Studio): logline, the one idea, one true analogy, the thread the camera follows through one continuous world, the world, a style pack from the playbook, where characters are needed (only for people doing that exact thing), duration, the hook (first 1–2 s) and a 5–7 step structure (problem → solution → how it works → benefits → CTA).', Concept, `Brief:\n${JSON.stringify(brief, null, 2)}\n\nBrand: ${JSON.stringify({ name: brand?.name, tone: brand?.tone, colors: brand?.colors })}\nClient context: ${ctx ? JSON.stringify(ctx.profile) : 'none'}`);
}
export async function studioScript(brief: any, concept: ConceptT, ctx: Context | null): Promise<ScriptT> {
  if (isMock()) return mockScript(brief, concept);
  return structured(`Write the narration as beats (each becomes one shot): hook, tension, turn, how it works (2–4), proof, CTA. ${Math.round(concept.durationSec / 5)}–${Math.round(concept.durationSec / 3.6)} lines, each ≤ 22 words, spoken Dutch, vo = spoken form, caption = written form. Every line must name something that can be shown.`, Script, `Brief:\n${JSON.stringify(brief)}\nConcept:\n${JSON.stringify(concept)}\nClient voice: ${ctx?.profile.voice || ''}`);
}
export async function studioBeats(concept: ConceptT, script: ScriptT): Promise<BeatsT> {
  if (isMock()) return mockBeats(concept, script);
  return structured('Write the beat sheet: per script line one beat with what the viewer must understand, the visual (concrete, in the one world, thread continuous), the mode (mg motion graphics / ui / pov hands+screens / character only when a person does that exact thing / data / map), why that mode, the motivated transition in (match cut, push-through, whip, shape carried), the sound, seconds, and the only text allowed on screen.', Beats, `Concept:\n${JSON.stringify(concept)}\nScript:\n${JSON.stringify(script.lines)}`);
}
export function mockConcept(brief: any, brand: any): ConceptT {
  return { title: brief.title, logline: `${brief.message || brief.goal} — in één doorlopende wereld, zonder slides.`, oneIdea: brief.message || brief.goal, analogy: 'Een rode draad die van probleem naar oplossing loopt (connector line).', thread: 'Eén herkenbaar object van de klant dat door elke scène reist', world: `De werkdag van de doelgroep (${brief.audience || 'de kijker'}), in de merkkleuren van ${brand?.name || 'de klant'}`, stylePack: 'brand-tinted-flat', characters: 'Alleen in de beat waar iemand het product echt gebruikt (pro-animated clip, POV waar het over "jij" gaat).', durationSec: brief.length || 75, hook: `De meest verrassende zin uit de brief in de eerste 2 seconden: "${(brief.message || brief.goal).split(/[.!?]/)[0]}".`, structure: ['Hook: het moment dat het misgaat', 'Spanning: wat het nu kost', 'Wending: de oplossing wordt genoemd', 'Hoe het werkt: 3 stappen langs de rode draad', 'Bewijs: het grootste bezwaar beantwoord', 'CTA: ' + (brief.cta || 'meer weten')] };
}
export function mockScript(brief: any, concept: ConceptT): ScriptT {
  const L = (vo: string, intent: string) => ({ vo, caption: vo, intent });
  return { lines: [
    L(concept.hook.replace(/^.*?"|"\.?$/g, '') || 'Herken je dit?', 'de kijker herkent het probleem'),
    L(`Elke dag kost dat tijd, geld en energie.`, 'het probleem doet pijn'),
    L(`${concept.title} lost dat op.`, 'de oplossing heeft een naam'),
    L('Stap één: je begint met wat je al hebt.', 'eerste stap is concreet'),
    L('Stap twee: het systeem doet het zware werk.', 'tweede stap'),
    L('Stap drie: jij ziet het resultaat, meteen.', 'derde stap en het resultaat'),
    L('En ja, het werkt ook voor jouw situatie.', 'het grootste bezwaar is weg'),
    L(brief.cta ? `${brief.cta}.` : 'Meer weten? Kijk op onze site.', 'wat de kijker nu doet'),
  ] };
}
export function mockBeats(concept: ConceptT, script: ScriptT): BeatsT {
  const modes: BeatsT['beats'][number]['mode'][] = ['pov', 'mg', 'mg', 'ui', 'mg', 'data', 'character', 'mg'];
  const tr = ['hard cut op de hook', 'push-through', 'match cut: vorm wordt logo', 'camera reist langs de rode draad', 'whip pan', 'lijn wordt grafiek', 'iris op de persoon', 'object landt in de knop'];
  const per = concept.durationSec / script.lines.length;
  return { beats: script.lines.map((l, i) => ({ n: i + 1, line: i, understand: l.intent, visual: `${concept.thread} in ${concept.world.split(',')[0]} — ${l.caption}`, mode: modes[i % modes.length], why: modes[i % modes.length] === 'character' ? 'iemand doet hier precies dit' : 'motion graphics dragen de zin; geen decoratie', transitionIn: tr[i % tr.length], sfx: i === 0 ? 'whoosh' : i === script.lines.length - 1 ? 'chime' : 'tick', seconds: +per.toFixed(1), textOnScreen: i === script.lines.length - 1 ? 'CTA' : '' })) };
}

// ---------- truth check on a filled job (second pass) ----------
export const Truth = z.object({ ok: z.boolean(), issues: z.array(z.object({ where: z.string(), problem: z.string(), fix: z.string() })) });
export async function truthCheck(source: string, data: any, script: any[]): Promise<z.infer<typeof Truth>> {
  if (isMock()) return { ok: true, issues: [] };
  return structured('Truth check (rule 6/7/24): compare every number, name, date and claim in data + script against the source. List anything not supported by the source, with where it is and the fix (remove, or make generic).', Truth, `SOURCE:\n${source.slice(0, 14000)}\n\nDATA:\n${JSON.stringify(data)}\n\nSCRIPT:\n${JSON.stringify(script)}`, 'medium');
}

// ---------- feedback (owner only, see routes/feedback.ts) ----------
export type FeedbackComment = { id: string; body: string; author?: string | null; t?: number | null; beat?: number | null; phase?: string | null };

// one comment → a draft director rule the owner edits and switches on
export const RuleDraft = z.object({
  generalisable: z.boolean().describe('false when the comment is a one-off fix for this video only (a date, a name, a typo): then it should not become a rule'),
  text: z.string().describe('the rule, imperative, one or two sentences, in the style of docs/RULES.md (English)'),
  section: z.enum(SECTIONS),
  why: z.string().describe('short reason, e.g. which client review it came from and what went wrong'),
  machineCheckable: z.boolean().describe('could platform/src/qa.ts check this on the job/probe without a human?'),
  checkHint: z.string().describe('if machineCheckable: what the check would test; else empty'),
  needsEngine: z.boolean().describe('true when following the rule needs new code in engine/ or a template, not just director behaviour'),
  duplicateOf: z.string().describe('number of an existing rule that already says this, or empty'),
  note: z.string().describe('one line for the owner: anything to watch out for'),
});
export type RuleDraftT = z.infer<typeof RuleDraft>;

export async function draftRule(c: FeedbackComment, context: { client?: string; template?: string; title?: string }): Promise<RuleDraftT> {
  if (isMock()) return mockRuleDraft(c, context);
  return structured('Turn one review comment into a director rule for docs/RULES.md. Generalise it so it helps every future video, not just this one; if it only makes sense for this video say generalisable=false. Check the existing rules first: if one already covers it, give its number in duplicateOf and propose a sharper wording instead of a new rule.',
    RuleDraft, `Comment by ${c.author || 'reviewer'}${c.t != null ? ` at ${c.t}s` : ''}${c.beat != null ? ` (beat ${c.beat + 1})` : ''}${c.phase ? ` in phase ${c.phase}` : ''}:\n"${c.body}"\n\nClient: ${context.client || '?'} · template: ${context.template || '?'} · video: ${context.title || '?'}`, 'medium');
}
const SECTION_HINTS: [RegExp, typeof SECTIONS[number]][] = [
  [/\b(tekst|caption|ondertitel|lettertype|leesbaar|overlap|9:16|1:1|formaat)\b/i, 'Format & text'],
  [/\b(logo|kleur|kleuren|font|icoon|iconen|stijl|ai[- ]?achtig|nep)\b/i, 'Look (must not look AI-made)'],
  [/\b(klopt niet|feit|feiten|bron|verzonnen|bestaat niet|onjuist|route|kaart)\b/i, 'Truth (no invented visuals)'],
  [/\b(persoon|personen|karakter|poppetje|mens|mensen|gezicht|huid)\b/i, 'Characters'],
  [/\b(camera|overgang|transitie|sneller|trager|traag|tempo|beweging|zoom|stilstand|geluid)\b/i, 'Motion & camera'],
];
export function mockRuleDraft(c: FeedbackComment, context: { client?: string } = {}): RuleDraftT {
  const body = c.body.trim().replace(/\s+/g, ' ');
  const section = SECTION_HINTS.find(([re]) => re.test(body))?.[1] || 'Story';
  const oneOff = /\b(\d{1,2}[-/ ]\d{1,2}|typfout|spelfout|datum|naam van)\b/i.test(body);
  return { generalisable: !oneOff, text: body.endsWith('.') ? body : body + '.', section, why: `Review ${context.client || 'klant'}${c.author ? `, ${c.author}` : ''}`, machineCheckable: section === 'Format & text', checkHint: section === 'Format & text' ? 'Controleer captions/tekst in de probe.' : '', needsEngine: false, duplicateOf: '', note: 'Mock-director: herschrijf de regel zodat hij voor elke video geldt.' };
}

// the open comments on a video → a revised job (data + script), with per comment what was done
export const Revision = z.object({
  title: z.string(),
  data_json: z.string().describe('the full revised template data as a JSON object: the same keys and shapes as the current data'),
  script: z.array(z.object({ vo: z.string(), caption: z.string() })),
  changes: z.array(z.object({ comment_id: z.string(), scene: z.number().describe('0-based scene (beat) index the change is in; -1 when it is not about one scene'), outcome: z.enum(['done', 'partly', 'declined']), how: z.string().describe('what changed where (which field or script line), or why not (e.g. it breaks rule 6: not in the source; or the scene has no field for it, so the template needs engine work)') })),
});
export type RevisionT = { title: string; data: any; script: { vo: string; caption: string }[]; changes: { comment_id: string; scene?: number; outcome: 'done' | 'partly' | 'declined'; how: string }[]; warnings: string[] };

/** sceneInfo: per scene its time, story, the data fields it draws (from the engine field map) and the comments in it. */
export async function reviseJob(job: any, title: string, comments: FeedbackComment[], source: string, probe: any, sceneInfo = '', hint: SceneHint = {}): Promise<RevisionT> {
  if (isMock()) return mockRevision(job, title, comments, hint);
  const t = template(job.template);
  const lines = (job.script || []).map((l: any) => typeof l === 'string' ? { vo: l, caption: l } : { vo: l.vo, caption: l.caption || l.vo });
  const beats = (probe?.beats || []).map((b: any, i: number) => `beat ${i + 1}: ${b.t0?.toFixed?.(1)}–${b.t1?.toFixed?.(1)} s`).join(', ');
  const user = `Template: ${job.template}${t ? ` — ${t.label}\nStory per beat:\n${(t.schema?.story || []).map((s: string, i: number) => `${i + 1}. ${s}`).join('\n')}\nRules: ${(t.schema?.rules || []).join(' | ')}` : ''}\nBeat timing: ${beats || 'unknown'}\n${sceneInfo ? `\nSCENES (what each scene draws; a comment about what is seen in a scene is fixed by changing that scene's fields, a comment about what is said by its script line):\n${sceneInfo}\n` : ''}\nCURRENT TITLE: ${title}\nCURRENT DATA:\n${JSON.stringify(job.data)}\nCURRENT SCRIPT (${lines.length} lines, keep exactly ${lines.length}):\n${JSON.stringify(lines)}\n\nREVIEW COMMENTS:\n${comments.map(c => `[${c.id}] ${c.author || 'reviewer'}${c.t != null ? ` @${c.t}s` : ''}${c.beat != null ? ` (beat ${c.beat + 1})` : ''}: ${c.body}`).join('\n')}\n\nSOURCE:\n${(source || '(none)').slice(0, 14000)}`;
  const out = await structured('Apply the review comments to this video job, scene by scene: each comment belongs to the scene at its timestamp. For what is seen, change the data fields that scene draws; for what is said, change its script line. Change only what the comments ask for; keep every data key and shape, keep the beats array and the number of script lines. vo is the spoken form, caption the written form. Never add facts that are not in the source (rule 6): decline those and say why. If a scene has no field for what the comment asks (the visual is fixed in the template), say so: that needs engine work. Report for every comment id the scene and what you did.', Revision, user);
  let data: any;
  try { data = JSON.parse(out.data_json); } catch { throw new Error('De director leverde ongeldige data_json'); }
  return finishRevision(job, { title: out.title, data, script: out.script, changes: out.changes }, comments);
}
/** Keep the revision inside the template: only data keys the job or the template schema knows, beats untouched, same script length. */
export function finishRevision(job: any, r: { title: string; data: any; script: { vo: string; caption: string }[]; changes: RevisionT['changes'] }, comments: FeedbackComment[], schemaKeys: string[] = Object.keys(template(job.template)?.schema?.data || {})): RevisionT {
  const warnings: string[] = [];
  const cur = job.data || {};
  const known = (k: string) => k in cur || schemaKeys.includes(k);
  const dropped = Object.keys(r.data || {}).filter(k => !known(k));
  if (dropped.length) warnings.push(`Nieuwe datavelden genegeerd: ${dropped.join(', ')}`);
  const data = { ...cur, ...Object.fromEntries(Object.entries(r.data || {}).filter(([k]) => known(k))) };
  if ('beats' in cur) data.beats = cur.beats;
  const n = (job.script || []).length;
  let script = r.script;
  if (n && script.length !== n) { warnings.push(`Script had ${script.length} regels in plaats van ${n}; teruggezet naar de huidige regels.`); script = (job.script || []).map((l: any) => typeof l === 'string' ? { vo: l, caption: l } : l); }
  const asked = new Set(comments.map(c => c.id));
  const changes = r.changes.filter(ch => asked.has(ch.comment_id));
  for (const c of comments) if (!changes.some(ch => ch.comment_id === c.id)) changes.push({ comment_id: c.id, scene: c.beat ?? -1, outcome: 'declined', how: 'De director gaf voor deze opmerking geen antwoord; bekijk hem zelf.' });
  return { title: r.title || '', data, script, changes, warnings };
}
/** Context for the mock: the fields each scene draws and the schema (its examples stand in for fields the job does not have yet). */
export type SceneHint = { fieldsIn?: (scene: number) => string[]; schemaData?: Record<string, any> };
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** a regex for these words with any punctuation/spaces between them ("Vacature coolblue" matches "Vacature · Coolblue") */
const wordsRe = (ws: string[]) => new RegExp(ws.map(escRe).join('[^\\p{L}\\p{N}]+'), 'iu');

/**
 * The deterministic stand-in for the director (no API key): handles "change X to Y" / "verander X naar Y" comments by finding X in the
 * fields of the comment's own scene (then the whole job, then the script) and replacing it. Anything else is reported, not guessed.
 */
export function mockRevision(job: any, title: string, comments: FeedbackComment[], hint: SceneHint = {}): RevisionT {
  const script = (job.script || []).map((l: any) => typeof l === 'string' ? { vo: l, caption: l } : { vo: l.vo, caption: l.caption || l.vo });
  const data = JSON.parse(JSON.stringify(job.data || {}));
  const changes = comments.map(c => {
    const scene = c.beat ?? -1;
    const m = c.body.match(/^(.*)\s(?:to|naar|into|->|→)\s+(.+?)\s*$/i);
    if (!m) return { comment_id: c.id, scene, outcome: 'declined' as const, how: 'Mock-director (geen ANTHROPIC_API_KEY) verwerkt alleen "verander X naar Y". Pas de scène hieronder zelf aan.' };
    const to = m[2].replace(/^["'“‘]+|["'”’.!]+$/g, '').trim();
    const words = m[1].replace(/["'“”‘’]/g, ' ').trim().split(/\s+/);
    const inScene = scene >= 0 && hint.fieldsIn ? hint.fieldsIn(scene) : [];
    const all = [...new Set([...inScene, ...Object.keys(data), ...Object.keys(hint.schemaData || {})])].filter(k => k !== 'beats');
    const valueOf = (k: string) => typeof data[k] === 'string' ? data[k] : data[k] === undefined && typeof hint.schemaData?.[k]?.ex === 'string' ? hint.schemaData[k].ex : null;
    // the longest tail of the words before "to" that occurs in a field ("... change the text Vacature coolblue" → "Vacature coolblue")
    for (let n = Math.min(words.length, 8); n >= 1; n--) {
      const from = norm(words.slice(-n).join(' ')); if (from.length < 3) continue;
      const k = all.find(k => { const v = valueOf(k); return v != null && norm(v).includes(from); });
      if (k) {
        const old = valueOf(k)!;
        data[k] = norm(old) === from ? to : old.replace(wordsRe(words.slice(-n)), to);
        return { comment_id: c.id, scene, outcome: 'done' as const, how: `Veld ${k}: "${old}" → "${data[k]}"${inScene.includes(k) ? '' : ' (dit veld staat niet in de scène van de opmerking; controleer het)'}` };
      }
      const li = script.findIndex((l: any) => norm(l.caption).includes(from) || norm(l.vo).includes(from));
      if (li >= 0 && n >= 2) {
        const re = wordsRe(words.slice(-n));
        script[li] = { vo: script[li].vo.replace(re, to), caption: script[li].caption.replace(re, to) };
        return { comment_id: c.id, scene, outcome: 'done' as const, how: `Scriptregel ${li + 1}: "${words.slice(-n).join(' ')}" → "${to}"` };
      }
    }
    return { comment_id: c.id, scene, outcome: 'declined' as const, how: `"${words.slice(-3).join(' ')}" staat in geen enkel veld of scriptregel. Staat het wel in beeld, dan ligt die tekst vast in de template: dat vraagt engine-werk.` };
  });
  return finishRevision(job, { title, data, script, changes }, comments, hint.schemaData ? Object.keys(hint.schemaData) : undefined);
}

// ---------- one scene, one instruction (owner prompts a scene in the scene editor) ----------
// Cheap by design: a "change X to Y" is done without the model; otherwise one small request with only this scene
// (its fields, its line, the neighbouring lines, the global names) at low effort, on top of the cached rules prefix.
export const ScenePatch = z.object({
  fields_json: z.string().describe('JSON object with ONLY the fields you change (keys from ALLOWED FIELDS), same types and shapes as now; "{}" when no field changes'),
  line: z.object({ vo: z.string(), caption: z.string() }).nullable().describe('the new script line of this scene, or null when it stays'),
  how: z.string().describe('one or two short sentences for the owner: what you changed'),
  outOfScope: z.string().describe('empty, or what you could not do and why (not in the source: rule 6; the visual is fixed in the template: needs engine work)'),
});
export type SceneInput = {
  prompt: string; scene: number; story: string | null; t0: number; t1: number;
  fields: Record<string, any>;            // this scene's own fields and their current (draft) values
  shared: Record<string, number[]>;       // field → other scenes that also draw it
  schema: Record<string, any>;            // schema notes per field (type, max, note)
  line: { vo: string; caption: string } | null; prev: string | null; next: string | null;
  context: { title: string; brand?: string; tone?: string; template: string; names: Record<string, any> };
  source: string;
};
export type SceneResult = { fields: Record<string, any>; line: { vo: string; caption: string } | null; how: string; outOfScope: string; by: 'regel' | 'director' | 'mock'; usage: Usage | null; cost: number };

export async function promptScene(inp: SceneInput): Promise<SceneResult> {
  // 1. free path: "change X to Y" inside this scene
  const job = { template: inp.context.template, data: { ...inp.fields }, script: inp.line ? [inp.line] : [] };
  const quick = mockRevision(job, inp.context.title, [{ id: 'p', body: inp.prompt, beat: 0 }], { fieldsIn: () => Object.keys(inp.fields), schemaData: Object.fromEntries(Object.keys(inp.fields).map(k => [k, inp.schema[k] || {}])) });
  const ch = quick.changes[0];
  if (ch?.outcome === 'done') {
    const fields = Object.fromEntries(Object.entries(quick.data).filter(([k, v]) => k in inp.fields && JSON.stringify(v) !== JSON.stringify(inp.fields[k])));
    const line = inp.line && JSON.stringify(quick.script[0]) !== JSON.stringify(inp.line) ? quick.script[0] : null;
    if (Object.keys(fields).length || line) return { fields, line, how: ch.how, outOfScope: '', by: 'regel', usage: null, cost: 0 };
  }
  if (isMock()) return { fields: {}, line: null, how: '', outOfScope: 'Zonder ANTHROPIC_API_KEY verwerkt de editor alleen "verander X naar Y". Pas de velden van deze scène zelf aan.', by: 'mock', usage: null, cost: 0 };
  // 2. one small request for this scene only
  let usage: Usage | null = null;
  const fieldList = Object.entries(inp.fields).map(([k, v]) => `- ${k} = ${JSON.stringify(v)}${inp.schema[k] ? `  (${[inp.schema[k].type, inp.schema[k].max ? `max ${inp.schema[k].max} chars` : '', inp.schema[k].note].filter(Boolean).join(', ')})` : ''}${inp.shared[k]?.length ? `  [also drawn in scene ${inp.shared[k].map(s => s + 1).join(', ')}]` : ''}`).join('\n');
  const user = `VIDEO: ${inp.context.title} · template ${inp.context.template}${inp.context.brand ? ` · brand ${inp.context.brand}` : ''}${inp.context.tone ? ` · tone: ${inp.context.tone}` : ''}
NAMES USED ACROSS THE VIDEO (keep them consistent unless the instruction changes them): ${JSON.stringify(inp.context.names)}

SCENE ${inp.scene + 1} (${inp.t0.toFixed(1)}–${inp.t1.toFixed(1)} s)${inp.story ? `: ${inp.story}` : ''}
ALLOWED FIELDS (only these may change):
${fieldList || '(none: this scene draws no data field; only its script line can change)'}
SCRIPT LINE: ${inp.line ? JSON.stringify(inp.line) : '(none)'}
previous line: ${inp.prev ?? '-'}
next line: ${inp.next ?? '-'}

SOURCE (facts allowed on screen):
${(inp.source || '(none)').slice(0, 3000)}

INSTRUCTION FROM THE OWNER FOR THIS SCENE:
${inp.prompt}`;
  const out = await structured('Edit one scene of an existing video, following the owner\'s instruction. Change as little as possible: only the allowed fields of this scene and/or its script line. Keep types, shapes, length limits, language and tone; keep it consistent with the previous and next line and with the names used across the video. A field that is also drawn in other scenes changes there too: only change it when the instruction means that. Never add facts that are not in the source (rule 6). vo = spoken form, caption = written form.', ScenePatch, user, 'low', { model: env.sceneModel, onUsage: u => { usage = u; } });
  let fields: Record<string, any> = {};
  try { fields = JSON.parse(out.fields_json || '{}'); } catch { throw new Error('De director leverde ongeldige velden'); }
  return { fields, line: out.line, how: out.how, outOfScope: out.outOfScope, by: 'director', usage, cost: usage ? costOf(usage) : 0 };
}

// ---------- vision QA on stills ----------
export const VisionQA = z.object({ issues: z.array(z.object({ still: z.number(), problem: z.string(), rule: z.string(), severity: z.enum(['error', 'warn']) })) });
export async function visionQA(stillFiles: string[]): Promise<z.infer<typeof VisionQA>> {
  if (isMock() || !stillFiles.length) return { issues: [] };
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  stillFiles.slice(0, 12).forEach((f, i) => { content.push({ type: 'text', text: `Still ${i} (${path.basename(f)})` }); content.push({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: fs.readFileSync(f).toString('base64') } }); });
  content.push({ type: 'text', text: 'Check each still against the director rules: text cut off or overlapping, text floating over busy UI without a card/spotlight, empty frame, logo covered by captions, recoloured skin tones, anything that looks AI-made. Only real problems.' });
  const res = await client().beta.messages.parse({ model: env.model, max_tokens: 8000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', output_config: { effort: 'medium', format: betaZodOutputFormat(VisionQA) }, system: ROLE + '\n\n' + RULES(), messages: [{ role: 'user', content }] });
  return res.parsed_output || { issues: [] };
}
