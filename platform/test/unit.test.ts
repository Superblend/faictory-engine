// node --test test/   — pure functions only; nothing here opens the database
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, checkPassword, canOf, outranks } from '../src/auth.ts';
import { colorsFrom, pickPalette, hexNorm } from '../src/brandscan.ts';
import { checkJob } from '../src/qa.ts';
import { mockFactory, mockContext, mockConcept, mockScript, mockBeats } from '../src/director.ts';
import { templates, sampleJob, qaTimes, storyboardTimes } from '../src/engine.ts';
import { mockRuleDraft, mockRevision, finishRevision } from '../src/director.ts';
import { stripBlock, maxFileNumber, nextNumber, renderBlock, mergeIntoRulesMd, START, END } from '../src/rules.ts';

import { buildScenes, changedScenes, invisibleChanges, beatAt, sceneOf } from '../src/scenes.ts';

test('scenes: fields per scene from the field map, comments by timestamp, changed scenes after an edit', () => {
  const fm = { beats: [{ t0: 0, t1: 4 }, { t0: 4, t1: 9 }, { t0: 9, t1: 15 }, { t0: 15, t1: 20 }], fields: { hook: [0], role: [1, 2], app: [0, 1, 2, 3], hidden: [], cta: [3] } };
  const job = { data: { hook: 'Hoi?', role: 'Planner', app: 'X', hidden: 'nooit', cta: 'Solliciteer', beats: [0, 4, 9, 15, 20] }, script: ['a', 'b', 'c', 'd'] };
  const comments = [{ id: 'c1', t: 5.2, beat: 0 }, { id: 'c2', t: null, beat: 3 }, { id: 'c3', t: 25 }];
  const v = buildScenes(fm, job, ['HOOK', 'ROLE', 'DAY', 'CTA'], comments, b => b === 1 ? '/s/1' : null);
  assert.deepEqual(v.scenes.map(s => s.fields), [['hook'], ['role'], ['role'], ['cta']]);
  assert.deepEqual(v.global, ['app']); assert.deepEqual(v.unused, ['hidden']); assert.ok(v.lineMode);
  assert.equal(v.scenes[1].still, '/s/1'); assert.equal(v.scenes[2].story, 'DAY'); assert.deepEqual(v.scenes[3].line, { vo: 'd', caption: 'd' });
  assert.deepEqual(v.scenes[1].comments.map(c => c.id), ['c1'], 'the timestamp wins over a stale beat');
  assert.deepEqual(v.scenes[3].comments.map(c => c.id), ['c2', 'c3'], 'no timestamp → stored beat; past the end → last scene');
  assert.equal(beatAt(fm.beats, 4), 1); assert.equal(sceneOf(fm.beats, { beat: 2 }), 2);
  const after = { data: { ...job.data, role: 'Chauffeur', hidden: 'ander' }, script: ['a', 'b', 'c', 'D!'] };
  assert.deepEqual(changedScenes(fm, job, after), [1, 2, 3]);
  assert.deepEqual(invisibleChanges(fm, job.data, after.data), ['hidden']);
  assert.deepEqual(changedScenes(fm, job, { data: { ...job.data }, script: job.script }), []);
});

test('mock director: "change X to Y" lands in the field of the comment\'s scene, also a field the job does not have yet', () => {
  const job = { template: 'vacancy-journey', data: { hookHighlight: 'glimlach', ctaButton: 'Solliciteer direct', beats: [0, 4] }, script: [{ vo: 'Wil jij zorgen dat elk pakket aankomt?', caption: 'Wil jij zorgen dat elk pakket aankomt?' }] };
  const hint = { fieldsIn: (i: number) => i === 0 ? ['hookChip', 'hookHighlight'] : ['ctaButton'], schemaData: { hookChip: { ex: 'Vacature · Coolblue' }, ctaButton: { ex: 'x' } } };
  const r = mockRevision(job, 'T', [
    { id: 'a', beat: 0, body: 'On this scene on screen, change the text Vacature coolblue to coolblue vacature' },
    { id: 'b', beat: 1, body: 'verander "Solliciteer direct" naar "Reageer nu"' },
    { id: 'c', beat: 0, body: 'change elk pakket to ieder pakket' },
    { id: 'd', beat: 0, body: 'De kleur van de bus moet anders' },
    { id: 'e', beat: 0, body: 'change the van to a bike' },
  ], hint);
  assert.equal(r.data.hookChip, 'coolblue vacature');
  assert.equal(r.data.ctaButton, 'Reageer nu');
  assert.equal(r.script[0].caption, 'Wil jij zorgen dat ieder pakket aankomt?');
  assert.deepEqual(r.changes.map(c => c.outcome), ['done', 'done', 'done', 'declined', 'declined']);
  assert.match(r.changes[4].how, /engine-werk/);
});

import { guardPatch, replaced, echoes, applyEcho } from '../src/scenes.ts';
import { promptScene } from '../src/director.ts';

test('scene prompt: guard keeps the patch in its scene, flags new numbers, names shared scenes', () => {
  const g = guardPatch({ fields: { role: 'Teamlead', ctaUrl: 'x.nl', city: 3, benefits: [] }, line: { vo: 'a', caption: 'Verdien €9.999 per maand' } },
    { allowed: ['role', 'city', 'hookChip'], current: { role: 'Teamleider', city: 'Almere' }, schema: { role: { max: 6 } }, shared: { role: [2, 4] }, source: 'Salaris €3.500', known: '' });
  assert.deepEqual(Object.keys(g.fields), ['role']);
  assert.ok(g.warnings.some(w => w.includes('ctaUrl')) && g.warnings.some(w => w.includes('city: verkeerd type')));
  assert.ok(g.warnings.some(w => w.includes('max 6')) && g.warnings.some(w => w.includes('9999')));
  assert.deepEqual(g.alsoScenes, [2, 4]);
});
test('scene prompt: a renamed word is found in the other scenes and replaced in one go', () => {
  assert.deepEqual(replaced('Logistiek Teamleider Bezorging', 'Logistiek Teamlead Bezorging'), { from: 'Teamleider', to: 'Teamlead' });
  assert.equal(replaced('kort', 'een hele andere zin van zes woorden'), null);
  const fm = { beats: [{ t0: 0, t1: 1 }, { t0: 1, t1: 2 }, { t0: 2, t1: 3 }], fields: { role: [1], card1Title: [2] } };
  const data = { role: 'Logistiek Teamlead Bezorging', card1Title: 'Gesprek met je teamleider', beats: [] };
  const script = [{ vo: 'a', caption: 'a' }, { vo: 'Als teamleider ben jij', caption: 'Als Teamleider ben jij' }, { vo: 'b', caption: 'b' }];
  const e = echoes([{ from: 'Teamleider', to: 'Teamlead' }], data, script, fm, { fields: ['role'], line: 0 });
  assert.deepEqual(e.map(x => x.field ?? `line${x.line}`), ['card1Title', 'line1']);
  let d: any = data, sc = script; for (const x of e) { const r = applyEcho(x, d, sc); d = r.data; sc = r.script; }
  assert.equal(d.card1Title, 'Gesprek met je Teamlead'); assert.equal(sc[1].caption, 'Als Teamlead ben jij');
  assert.equal(applyEcho({ from: 'lead', to: 'X', field: 'role' }, data, script).data.role, data.role, 'whole words only');
});
test('scene prompt: "verander X naar Y" costs nothing and stays in the scene', async () => {
  const r = await promptScene({ prompt: 'verander "Solliciteer direct" naar "Reageer nu"', scene: 7, story: null, t0: 43, t1: 49, fields: { ctaButton: 'Solliciteer direct', ctaUrl: 'coolblue.nl' }, shared: {}, schema: {},
    line: { vo: 'Klinkt als jij?', caption: 'Klinkt als jij?' }, prev: null, next: null, context: { title: 'T', template: 'vacancy-journey', names: {} }, source: '' });
  assert.equal(r.by, 'regel'); assert.equal(r.cost, 0); assert.deepEqual(r.fields, { ctaButton: 'Reageer nu' }); assert.equal(r.line, null);
  const m = await promptScene({ prompt: 'maak het vrolijker', scene: 0, story: null, t0: 0, t1: 4, fields: { hookChip: 'x' }, shared: {}, schema: {}, line: null, prev: null, next: null, context: { title: 'T', template: 'vacancy-journey', names: {} }, source: '' });
  assert.equal(m.by, 'mock'); assert.deepEqual(m.fields, {});
});

test('feedback: only owners may process feedback', () => {
  const as = (role: any) => canOf({ id: 'u', org_id: 'o', email: '', name: '', role, org: {} }).feedback;
  assert.equal(as('owner'), true);
  for (const r of ['admin', 'producer', 'viewer', 'client_admin', 'client_approver', 'client_viewer']) assert.equal(as(r), false, r);
});
test('rules: numbers continue after RULES.md, the exported block round-trips and is never read twice', () => {
  const md = '# Rules\n\n## Story\n1. One.\n2. Two.\n\n## QA before delivery\n25. Last.\n';
  assert.equal(maxFileNumber(md), 25); assert.equal(nextNumber(md, []), 26); assert.equal(nextNumber(md, [26, 30, null]), 31);
  const rules = [
    { id: 'a', n: 27, section: 'Format & text', text: 'Captions never cover a face.', why: 'Coolblue v3', status: 'active' },
    { id: 'b', n: 26, section: 'Story', text: 'Name the benefit before the feature.', status: 'active' },
    { id: 'c', n: 28, section: 'Story', text: 'Retired one.', status: 'retired' },
    { id: 'd', n: null, section: 'Story', text: 'Draft.', status: 'draft' },
  ];
  const block = renderBlock(rules);
  assert.ok(block.indexOf('### Story') < block.indexOf('### Format & text'));
  assert.ok(block.includes('26. Name the benefit') && block.includes('27. Captions never cover a face. _(Coolblue v3)_'));
  assert.ok(!block.includes('Retired') && !block.includes('Draft.'));
  const merged = mergeIntoRulesMd(md, block);
  assert.ok(merged.includes(START) && merged.includes(END));
  assert.equal(maxFileNumber(merged), 25, 'numbers inside the block are not counted as hand-written');
  assert.equal(stripBlock(merged).trim(), md.trim());
  assert.equal(mergeIntoRulesMd(merged, block), merged, 'export is idempotent');
  assert.equal(mergeIntoRulesMd(merged, '').trim(), md.trim(), 'no active rules removes the block');
});
test('feedback: rule drafts pick a section, one-off fixes are not generalisable', () => {
  assert.equal(mockRuleDraft({ id: 'c', body: 'De ondertitel overlapt het logo' }).section, 'Format & text');
  assert.equal(mockRuleDraft({ id: 'c', body: 'Die route klopt niet, die bestaat niet' }).section, 'Truth (no invented visuals)');
  assert.equal(mockRuleDraft({ id: 'c', body: 'Typfout in de functietitel' }).generalisable, false);
});
test('feedback: a revision stays inside the template', () => {
  const job = { template: 'x', data: { role: 'Planner', beats: [0, 3, 6] }, script: [{ vo: 'a', caption: 'a' }, { vo: 'b', caption: 'b' }] };
  const c = [{ id: 'c1', body: 'x' }, { id: 'c2', body: 'y' }];
  const r = finishRevision(job, { title: 'T', data: { role: 'Chauffeur', beats: [9], invented: 1 }, script: [{ vo: 'only one', caption: '' }], changes: [{ comment_id: 'c1', outcome: 'done', how: 'role' }, { comment_id: 'zzz', outcome: 'done', how: '' }] }, c);
  assert.equal(r.data.role, 'Chauffeur'); assert.deepEqual(r.data.beats, [0, 3, 6]); assert.ok(!('invented' in r.data));
  assert.equal(r.script.length, 2); assert.equal(r.warnings.length, 2);
  assert.deepEqual(r.changes.map(x => x.comment_id), ['c1', 'c2']); assert.equal(r.changes[1].outcome, 'declined');
  const m = mockRevision(job, 'T', c); assert.deepEqual(m.data, job.data); assert.ok(m.changes.every(x => x.outcome === 'declined'));
});

test('passwords: scrypt hash verifies and rejects', () => {
  const h = hashPassword('eva-demo');
  assert.ok(checkPassword('eva-demo', h)); assert.ok(!checkPassword('wrong', h)); assert.ok(!checkPassword('x', null));
});
test('roles: clients cannot act for the agency, nobody outranks the owner', () => {
  const client = canOf({ id: 'u', org_id: 'o', email: '', name: '', role: 'client_approver', org: {} });
  assert.equal(client.agency, false); assert.equal(client.approve, true); assert.equal(client.produce, false);
  assert.ok(outranks('owner', 'admin')); assert.ok(!outranks('producer', 'admin')); assert.ok(!outranks('client_admin', 'viewer'));
});
test('brand scan: colours from css, neutrals dropped, near-duplicates merged', () => {
  const css = 'a{color:#179ED9}b{background:#179ed9;border-color:#fff}c{color:rgb(23,158,217)}d{color:#FFCE32}e{color:#222}f{color:#1aa0dc}';
  const counts = colorsFrom(css);
  assert.equal(counts.get('#179ed9'), 3);
  const pal = pickPalette(counts, null);
  assert.deepEqual(pal.map(p => p.hex), ['#179ed9', '#ffce32']);
  assert.equal(hexNorm('#ABC'), '#aabbcc'); assert.equal(hexNorm('#12345678'), '#123456'); assert.equal(hexNorm('red'), null);
});
test('templates: catalog + schemas load and sample jobs match their script line count', () => {
  const t = templates(); assert.ok(t.length >= 6);
  for (const x of t.filter(x => x.status === 'production' && x.product === 'factory')) {
    const s = sampleJob(x.id); assert.ok(s, `sample for ${x.id}`); assert.equal(s.script.length, x.schema.scriptLines, `${x.id} script lines`);
    assert.equal(s.data.beats?.length ?? x.schema.beats.length, x.schema.beats.length);
  }
});
test('qa: missing logo blocks, long captions warn, clean job scores high', () => {
  const job = sampleJob('vacancy-journey');
  const probe = { duration: 49, beats: job.data.beats.slice(0, -1).map((t0: number, i: number) => ({ t0, t1: job.data.beats[i + 1], vo: '' })), captions: [[1, 3, 'kort'], [5, 7, 'x'.repeat(60)]] as any, events: [] };
  const bad = checkJob(job, probe, { colors: {} });
  assert.ok(bad.issues.some(i => i.rule === '11 merk' && i.level === 'error'));
  assert.ok(bad.issues.some(i => i.rule === '21 captions'));
  const good = checkJob(job, { ...probe, captions: [] }, { logo: 'x.svg', colors: {} });
  assert.ok(good.score >= 80, `score ${good.score}: ${good.summary}`);
  assert.ok(!good.issues.some(i => i.level === 'error'));
});
test('qa times: hook, each beat start + mid-transition, all inside the film', () => {
  const p = { duration: 25, beats: [{ t0: 0, t1: 3.2 }, { t0: 3.2, t1: 7.4 }, { t0: 7.4, t1: 25 }], captions: [], events: [] } as any;
  const ts = qaTimes(p); assert.ok(ts.includes(1.2)); assert.ok(ts.includes(3.8)); assert.ok(ts.includes(3.1)); assert.ok(ts.every(t => t >= 0 && t < 25));
  assert.equal(storyboardTimes(p).length, 3);
});
test('director mocks: vacancy facts are read from the source and never invented', () => {
  const sample = sampleJob('vacancy-journey');
  const fill = mockFactory('vacancy-journey', { url: 'https://werkenbij.example.nl/vacatures/planner', text: 'Vacature: Planner Transport\nStandplaats: Utrecht\n36 uur per week, mbo\nSalaris €2.900 - €3.400 bruto per maand\n25 vakantiedagen' }, { name: 'Example' }, sample);
  assert.equal(fill.data.role, 'Planner Transport'); assert.equal(fill.data.city, 'Utrecht');
  assert.equal(fill.data.benefits[0].title, '€2.900 – €3.400'); assert.equal(fill.data.benefits[1].big, '25');
  assert.equal(fill.script.length, sample.script.length);
  assert.ok(fill.truth.some(t => t.claim.includes('2.900')));
});
test('director mocks: context asks the open questions it cannot answer', () => {
  const ctx = mockContext({ company: 'X', website: 'x.nl', whatYouDo: 'Zorg voor ouderen', goals: 'a\nb', audience: 'mantelzorgers', questions: '', ctaUrl: '', tone: ['warm'], toneNotes: '', avoid: '', colors: [], fonts: '', likes: '', dislikes: '', products: [], voiceId: '', language: 'nl' }, null);
  assert.ok(ctx.openQuestions.length <= 6 && ctx.openQuestions.length >= 3);
  assert.equal(ctx.stylePack, 'science-depth'); assert.deepEqual(ctx.profile.goals, ['a', 'b']);
  const concept = mockConcept({ title: 'T', goal: 'G', message: 'M', audience: 'A', length: 60, cta: 'C' }, { name: 'B' });
  const script = mockScript({ cta: 'C' }, concept); const beats = mockBeats(concept, script);
  assert.equal(beats.beats.length, script.lines.length);
  assert.ok(beats.beats.every(b => b.visual && b.why && b.transitionIn));
});

test('remote render: a task carries the job, its brand and the files the brand points at, never engine code', async () => {
  const { packFiles } = await import('../src/remote.ts');
  const path = await import('node:path'); const fs = await import('node:fs');
  const jobFile = path.resolve('../jobs/coolblue-6TIwMCAL.json');
  if (!fs.existsSync(jobFile)) return;
  const files = packFiles(jobFile, JSON.parse(fs.readFileSync(jobFile, 'utf8')));
  assert.ok(files['jobs/coolblue-6TIwMCAL.json'] && files['brands/clients/coolblue.json'] && files['brands/clients/coolblue-logo.svg']);
  assert.ok(Object.keys(files).every(k => /^(jobs|brands|cache)\//.test(k)));
});
