# EVA Studio platform (`platform/`)

The portal on top of the EVA engine. Clients onboard, watch, comment and approve; the EVA team runs production;
the worker drives the director and the renderer. One Node process, one SQLite file, no external services required.

```
platform/
  src/server.ts        Hono API + serves web/dist (SPA)           node src/server.ts  (Node 24 runs .ts directly)
  src/worker.ts        state machines for videos and projects      one video step + one project step per tick
  src/director.ts      Claude (claude-opus-5-5, structured outputs) or deterministic mocks; reads docs/RULES.md + STYLES.md
  src/engine.ts        templates/catalog + schemas, job files, probe + stills via engine/still.html, full render via render/render.py
  src/qa.ts            automatic checks from the director rules (logo, captions, pace, truth)
  src/brandscan.ts     website → colours, logo, fonts, text (never invents a logo)
  src/routes/*.ts      auth, orgs/onboarding/team, production (sources, videos, projects, comments, files), feedback (owner only)
  src/rules.ts         director rules added from feedback: merged into the director prompt, exported into docs/RULES.md
  src/db.ts            node:sqlite schema (orgs, users, sessions, invites, sources, videos, projects, comments, events, files, rules, video_versions)
  src/seed.ts          demo: EVA agency, Coolblue / Treinreiziger / Havenstad / Salland, the approved test jobs, one Studio project
  web/                 Vite + React 19 + Tailwind v4 portal (Dutch UI, EVA brand, MotionSites layouts)
  data/eva.sqlite      the database (git-ignored)
```

## Run
```
cd platform
npm install && npm run web:install
npm run web:build            # or `npm run web:dev` on :5190 with a proxy to the API
npm start                    # http://localhost:8790 — seeds demo data on first start
npm test && npm run typecheck
```
Demo accounts (password `eva-demo`, change with `EVA_DEMO_PASSWORD`): `owner@eva.local`, `producer@eva.local`, `viewer@eva.local`,
`admin@coolblue.local`, `approver@coolblue.local`, `viewer@coolblue.local` (same for `treinreiziger`, `havenstad`), `admin@salland.local` (mid-onboarding).

`.env` at the repo root: `ANTHROPIC_API_KEY` (director; without it the mocks run), `ELEVENLABS_API_KEY` (voice-over + voice list),
`EVA_SCENE_MODEL` (per-scene prompts), `REDIS_URL` (render workers), `PORT`, `PUBLIC_BASE_URL` (invite links), `RENDER_BACKEND=auto|python|stills|mock`, `CHROME`, `EVA_DEMO_PASSWORD`, `EVA_DEV_LOGIN=1` (dev only: `/api/auth/dev-login?as=email&to=/app`).

## Rendering: Railway workers
Films are rendered on **render workers on Railway**, never on the machine that runs the portal (a film takes every core
for minutes). The portal puts a task in **Redis**; a worker (`render/worker.py`, image `Dockerfile.worker`) takes it,
renders the storyboard/QA stills and the mp4 per format with the same engine (`render/render.py`), hands the files back
(through Redis for a day, or a bucket when `BUCKET`… is set) and reports progress in Redis; the portal shows that progress on the video
and downloads the files into `out/`. Scale by adding worker replicas: each replica renders one task at a time on all its
cores (`EVA_RENDER_WORKERS` = Chrome processes per task). A task carries the job plus the client brand, logo, fonts and
voice-over (`src/remote.ts` `packFiles`); engine, templates and assets are baked into the image, so a template change
needs a redeploy of the worker. A worker that dies mid-task leaves its task in `eva:render:processing`; another worker
puts it back after 5 minutes without heartbeat (3 tries). The same job asked twice attaches to the same task (id = hash of the inputs).

| Mode (`RENDER_BACKEND`) | Where | What |
|---|---|---|
| `auto` with `REDIS_URL` = `remote` | Railway workers | stills + mp4/srt/json, voice-over (`ELEVENLABS_API_KEY` on the worker), music |
| `auto` without `REDIS_URL` = `stills` | this machine, Chrome | storyboard + QA stills only, no mp4 |
| `python` | this machine | full local render (only on a dedicated render box) |
Probe (beats, captions), the field map and the scene-editor previews stay local: one Chrome page load each, a second or two.

Railway setup (project `eva-render`): a Redis service and the `worker` service, built from GitHub
`Superblend/faictory-engine` (`main`, Dockerfile path `Dockerfile.worker`, restart on failure; every push to `main`
redeploys it), variables `REDIS_URL=${{Redis.REDIS_URL}}`, `EVA_RENDER_WORKERS=4`, optional `ELEVENLABS_API_KEY` and bucket
credentials. Redis needs its TCP proxy on: the portal's `.env` gets `REDIS_URL` = Redis' public URL.

The job file is the contract: the platform writes `jobs/<client>-<id>.json`; the same file renders anywhere.

## Flows
**Onboarding** (client, 6 steps): company + website scan → brand (colours, SVG logo upload, fonts) → goals / audience / questions / CTA →
tone words + never-say + voice → products → summary. Submit builds the client context (profile, palette, style pack, voice suggestion,
≤ 6 open questions). EVA pastes the kick-off summary (Fathom or notes) → director answers the open questions → **Confirm** writes
`brands/clients/<slug>.json`. Nothing is produced before confirmation (agency staff can override).

**FAiCTORY video**: `queued → directing (source → data + script + truth table) → rendering (probe, stills, mp4 where possible) → qa → review`.
Blocking QA (missing logo, wrong line count, news without source) → `needs_look` (agency queue).
A source that does not fit the chosen template (a blog as "vacancy", an article without a map story as "news") stops at the
director: no job, no render, no credits; the video shows the director's reason to EVA with "try another video type" (retry with
`template`) or "hide", and a plain sentence to the client. Only a video with a job and stills can be released to the client
(`POST /videos/:id/release`, EVA only). The new-video form says per type what fits (`fitClient` in `templates/catalog.json`). Client: approve / request changes (with the second).
Approve deducts credits (2 per started minute + 1 per extra format); `delivered` when an mp4 exists, else `approved` until the render server runs it.

**Studio project**: `brief → concept (client gate) → scripting → script_review (gate) → beating → beats (EVA gate) → storyboard_review (gate) →
production (EVA attaches the engine job built in Claude Code) → review (gate) → delivered`. A client change request goes to EVA (`needs_look`),
never straight back to the AI over EVA's work; an agency change sends the phase back to the director with the note.

**Feedback** (owners only, `can.feedback`; page *Feedback*, and buttons on the video and project pages): every open comment from clients and team
becomes work in one of two ways.
- *Rule*: the director drafts a rule from the comment (section, why, whether `qa.ts` could check it, whether it needs engine work, or that it is a
  one-off fix and not a rule). The owner edits it and saves it as a draft or switches it on. Active rules get the next free number after
  `docs/RULES.md` and are read by the director on every next video. `npm run cli rules:export` writes them into RULES.md between
  `<!-- platform-rules:start/end -->` so they end up in git; that block is ignored at prompt time, so nothing is read twice. Retired rules keep their number.
- *Fix, per scene*: the video is shown as scenes (one per beat) with their time range, story, storyboard still, script line and only the data
  fields that scene draws. Which fields a scene draws comes from the engine itself (`engine/still.html?fieldmap=1` changes one field at a time and
  compares the frames per beat, ≈2 s, cached per job), so it is exact for every template without a hand-kept list. Comments sit in the scene of
  their timestamp. The director can propose the changes (it gets the scenes, their fields and their comments, and reports per comment the scene and
  what it did, or that the visual is fixed in the template and needs engine work); the owner can also edit by hand. "Voorbeeld" renders stills of
  only the changed scenes from a temporary job (nothing is saved) to compare before/after. Applying saves the previous job as a version, resolves
  the comments and sends the video back through render → QA → review. Any version can be restored (the current one is saved first).
  Fields no scene draws are listed as "not visible in this template" (rule 22b). Schema fields a job does not have yet are tested too, so a
  new template field shows up in the editor (empty = the template's default). Without `ANTHROPIC_API_KEY` the mock director handles
  "change X to Y" / "verander X naar Y" by finding X in the fields of the comment's scene, then the job, then the script; anything else it reports.
  *Prompt per scene*: every scene card has an instruction box ("maak de kop korter"). A "change X to Y" is done without the model (free);
  anything else is one small request with only that scene (its own fields, its line, the neighbouring lines, the names used across the video,
  ≤3k chars of source) at low effort on top of the cached rules prefix (`EVA_SCENE_MODEL`, default = `EVA_MODEL`; `claude-haiku-5-5` is ≈40x cheaper).
  The result is guarded (only that scene's fields, same types, schema max lengths, numbers not in the source flagged), can be undone, says which
  other scenes a shared field changes, and when it renames wording the editor offers "Overal aanpassen" for the other scenes that still use it.
  Each prompt is logged (`scene_prompt` event: model, tokens, estimated cost); the editor shows the running total.
  An edited video renders under its own job id (`<client>-<video>`), never over a repo job such as a template sample, and drops the mp4 of the
  unedited job; still and output URLs carry a version from the file itself (mtime + size), so a re-render under the same
  job id (same paths) never leaves the browser showing an old frame at some timestamps. `npm test` runs without API keys
  (`test/setup.ts`), so tests never make paid calls.

**Sources**: careers / news / e-learning (listings and GEO are catalogued as planned). "Make one video now" from a URL or pasted text.
Automatic polling of feeds is not wired yet (`sources.last_checked` is ready for it).

## Roles
Agency: owner (everything, and the only role that processes feedback into rules and video versions), admin, producer (produce, fix, approve, confirm onboarding), viewer.
Client: client_admin (approve, brand, people), client_approver, client_viewer. Everyone with access can still leave comments.
Clients see the video, not EVA's working tools: the automatic QA (score, vision notes, truth table) and the video's event log are
left out of the API for client roles, their activity feed shows only client-facing events (allow-list in `routes/orgs.ts`), and
they approve only a video EVA released for review (`needs_look` / `changes` are EVA's turn; the API answers 409).
Nobody grants a role above their own; the API checks every request, the UI only hides.

## Not done yet (honest list)
- E-mail sending for invites (links are shown to copy), feed polling, publishing to channels, billing.
- Studio renders need a template per project: the platform tracks the gates and attaches a job; the film itself is still built in Claude Code on the film kit.
- Vision QA on stills and the truth check run only with `ANTHROPIC_API_KEY`; the real director has not been run against the API yet (no key here).
