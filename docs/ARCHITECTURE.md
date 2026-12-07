# Architecture — EVA engine

## Two products, one engine
| | FAiCTORY (mass) | EVA Studio (custom explainer) |
|---|---|---|
| Input | source content: vacancy, news post, listing, e-learning module, FAQ | client brief + brand book + product material |
| Story | fixed template per product (beat sheet is designed once) | AI director writes a custom script + beat sheet + storyboard |
| Visuals | motion graphics in client brand | motion graphics, UI, and characters where the story has a person |
| Human step | review before publish | script + storyboard approval, then review |
| Output | 16:9 + 9:16 + 1:1, captions, srt, transcript | 16:9 master + social cuts |

## System (as built, Nov 2026 — see docs/PLATFORM.md)
```
Portal (platform/web, React)      API + worker (platform/src, Node 24 + Hono + SQLite)     Engine
- landing, sign-in, invites       - auth, roles, orgs, team                               - templates/*/template.js  frame(t) → SVG
- client onboarding wizard        - onboarding: brand scan → context → kick-off → confirm  - engine/still.html        probe + stills (Chrome only)
- agency overview + queue         - director: Claude structured outputs | mocks            - render/render.py         mp4 + srt + json (Python + ffmpeg)
- videos: review, comments on t   - worker: video + project state machines                 - render/vo.py             ElevenLabs VO, word timings
- studio projects: gated phases   - qa: rules from docs/RULES.md on job + probe            - brands/clients/*.json    written by the platform
```

### Job flow (FAiCTORY)
1. Source arrives (URL, RSS, upload, ATS feed for vacancies).
2. **Extract**: Claude reads the source → fills the template's data schema (role, tasks, benefits…).
3. **Script**: Claude writes the VO per beat (spoken form + caption form), following the director rules and the client's tone.
4. **VO**: TTS in the client's voice / language → word timings → beat times.
5. **Render**: all formats in parallel → mp4 + srt + json.
6. **QA**: stills at each beat checked automatically (text overflow, contrast, empty frames), then a human review in the portal.
7. **Deliver**: download / publish to channels, monthly credits deducted.

### Job flow (Studio)
Kick-off brief → Claude director: concept, script, beat sheet (Character / MG / UI per beat + reason) → client approves script → storyboard stills → approve → render → feedback rounds (comments map to beats) → delivery.

## Next
1. Templates: listing → video, GEO answer; vacancy variants for non-logistics sectors.
2. Render server: run the platform where Python + ffmpeg live (RENDER_BACKEND=python); the job file is the contract.
3. Feed polling for sources, invite e-mails, publishing to channels, billing.
4. Studio: a per-project template scaffold on the film kit so a Studio render starts from the approved beat sheet.

## What existed before the platform
- `engine/` core library, brand theming, player page.
- `templates/vacancy/` first FAiCTORY template (6 beats, 3 formats, captions).
- `render/` parallel renderer, music generator, srt/json sidecars.
- `backend/app.py` minimal API (brands, jobs, status, files), single machine.


## Characters: skeletal rigs (svgrig + rigctl)
- `engine/svgrig.js` turns an illustrator kit into a bone rig: pelvis → legs (hip IK, shoes stay flat), spine → arms (shoulder → elbow → wrist, hand swaps), neck → head (eyes/brows/mouth swaps), back hair with lag. Vector parts stay as drawn; the art arm is mirrored for the other side.
- `engine/rigctl.js` drives it (same controller as the first engine): poses are IK hand targets, spring follow-through, arcs, weight shifts with locked feet, irregular blinks, syllable-rate mouth shapes.
- Build a rig per kit with a small script: `tools/w1rig.py` (woman), `tools/m2rig.py` (hoodie man). Use `tools/elinspect.py parts.json <part> out.png` to see element indices first.
- Job files list rigs under `rigs: {name: {path, recolor}}`; templates call `makeSvgRig(spec.rigs[name].data, {recolor})` and `RIGCTL.pose(timeline, t, id, rig)`.
- Scales in SVG transforms use `f4()` (4 decimals); `f1()` caused visible camera steps.

## Templates (Nov 2026)
- `vacancy-journey` — vacancy film, one continuous story (hero object + POV badge, desk flat-lay, match cuts). Job: `jobs/coolblue-teamlead-v3.json`.
- `news-map` — vertical news short: one map world (cut with `tools/geomap.py` from `@geo-maps/countries-land-1km`), camera fly/roll, push into the line → close-up, word-synced box captions. Job: `jobs/treinreiziger-meppel-leeuwarden.json`.
- `vacancy-mg` — earlier motion-graphics-first version (scene by scene), kept for reference.

## Shared film kit (engine/film.js)
- `camPath(keys,t)` monotone cubic camera through `[t, scale, x, y]`; `filmCam(keys,t,svg)` adds handheld drift + shutter blur from pan/zoom speed;
  `camXY(keys,t,wx,wy)` maps a world point to the screen (for overlays that must follow the world, e.g. flying dots, stamps next to a button).
- New templates use this kit; vacancy-journey keeps its own copy (approved film, untouched).

## Template: elearn-scenario (Nov 2026)
- Scenario micro-lesson as one film: desk world (POV) → monitor screen is the stage (1600x900 internal, mapped at 0.5).
- Act 1 wrong way → **rewind** (frames rendered for t running backwards: free, because frame = f(t)) → act 2 right way → recap → lesson complete.
- Devices: question card ("Wat doe jij?" with thinking bar), split screen (dark = scammer side, light = IT side), focus spotlight
  on the part of the screen being explained, sticky-note recap on the real monitor, completion page as the end card.
- Character used once (IT colleague, pro-animated Lottie in a vignette); the viewer is the cursor.
- Job: jobs/havenstad-elearning-phishing.json (fictional client Havenstad Logistics). Music bpm per job: `"music": {"bpm": 92}`.

## Voice-over (render/vo.py) — automatic
- Every render makes the VO when `ELEVENLABS_API_KEY` is set (environment or `.env`). No key → renders without VO and says so.
- One request per script line to `POST /v1/text-to-speech/{voice_id}/with-timestamps` (model `eleven_multilingual_v2`), with
  `previous_text` / `next_text` so lines flow. Response = mp3 + per-character timings.
- Beats stretch so each line fits (lead 0.2 s, gap 0.35 s, never shorter than the designed beat); the template gets
  `spec.vo.beats` and `spec.vo.lines[i].words` → captions follow the spoken words (`capChunks`), animations can fire on a word (`voWord`).
- Voice: job `voice` > brand `voice` > `ELEVENLABS_VOICE_ID` > house default (Roland, Dutch). `replace` fixes pronunciation in the spoken text only.
- Cache `cache/vo/`: same text + voice + settings never costs credits twice. `--vo-force` for new takes.
- Mix: music ducks under the voice (sidechain), then loudness-normalised to −16 LUFS.
- Offline test: `--vo-mock` (stand-in voice) or `tools/mock_elevenlabs.py` (same HTTP shape as the real API).
