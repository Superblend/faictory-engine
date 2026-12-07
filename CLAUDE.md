# EVA engine — instructions for Claude

You are the director and the engineer of this engine. Read `docs/RULES.md` before writing any script, shot list or template code:
it holds every rule that came out of client reviews. `docs/STYLES.md` has the style per video type. `docs/PLATFORM.md` describes the portal.

## Products (EVA Explainer Video Agency, Amsterdam)
- **FAiCTORY**: mass videos from a fixed template per type (vacancy, news, listing, e-learning, GEO answer). Sources → video, client approves, publish.
- **EVA Studio**: custom explainers; you write concept → script → beat sheet (per beat: motion graphics or character, and why) → the client approves each gate → you build the template job → render.
- **EVA Studio platform** (`platform/`): the portal where clients onboard, review and approve, and where the EVA team runs production. Node 24 + Hono + SQLite + React.

## How it works
- A video = template + brand + job. `frame(t)` is a pure function → SVG; Chrome renders frames; ffmpeg encodes; music + SFX + VO are mixed.
- Shared kit: `engine/core.js`, `brand.js`, `mg.js` (Phosphor icons, chips, cards), `film.js` (`camPath`/`filmCam`/`camXY`, `capChunks`, `voAt`, `voWord`), `lottie.js`.
- VO: `render/vo.py` (ElevenLabs, automatic when `ELEVENLABS_API_KEY` is set). Templates must read beats from `spec.vo.beats || d.beats`
  and build captions with `capChunks(spec, captions, B)` so they follow the spoken words; fire key animations with `voWord(spec, line, word, fallback)`.
- Keep designed beat lengths in `job.data.beats`; VO only ever stretches beats.
- Every production template has `templates/<name>/schema.json` (story per beat, data fields, script line count) and an entry in `templates/catalog.json`;
  the platform's director (`platform/src/director.ts`) fills the schema from a source. A new template is not done until both exist.
- `engine/still.html` renders one frame with Chrome alone (no Python): the platform uses it for storyboard and QA stills.

## Workflow (every video)
1. Beat sheet first (comment at the top of the template): beat → what the viewer must understand → visual → why.
2. Truth check: only show what the source says; unknown details become generic/schematic visuals.
3. Render stills at the busiest moments and mid-transition (`--stills`), look at every one, fix, then render the full video.
4. Delivery note: what changed, which assets (icons, maps, clips) with credit/licence.
5. After a review: turn each comment into a rule in `docs/RULES.md` and, if it's reusable, a part in `engine/` (or a check in `platform/src/qa.ts`).
   Owners do this in the platform (Feedback page); `npm run cli rules:export` in `platform/` brings those rules into RULES.md. Rules marked
   "needs engine work" still need the code part.

## Never
- AI-generated images, video or people in the output. Invented logos, vehicles, routes or brand items.
- Recolouring skin or hair tones. Text floating over busy UI (use a card or a focus spotlight).
- Secrets in jobs, brands or git: keys live in `.env` only (`ELEVENLABS_API_KEY`, `ANTHROPIC_API_KEY`).

## Commands
```
python3 render/render.py jobs/x.json --stills 2,8,15 --formats 16:9
python3 render/render.py jobs/x.json            # full render (+ VO)
python3 render/vo.py jobs/x.json --mock         # VO timeline without API
cd platform && npm install && npm run web:install && npm run web:build && npm start   # portal on :8790 (seeds demo data)
cd platform && npm test && npm run typecheck    # backend tests + types
```
