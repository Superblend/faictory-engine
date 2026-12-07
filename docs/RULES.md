# FAiCTORY engine — director rules (from client feedback)

Every video the engine makes must pass these. They come straight from review comments on the test videos
(Layer explainer, Coolblue vacancy v1–v3.2, Treinreiziger news v1–v2). The AI director reads this file before it
writes a shot list; the QA step checks it before a render goes out.

## How the work is split
- **AI = director.** Turns the brief/article/vacancy into: script → beats → shot per beat → the data each shot needs.
  It decides per beat: motion graphics only, or a character (only if the rules below allow it).
- **Engine = our own renderer.** Deterministic `frame(t)` per template, SVG → headless Chrome → ffmpeg.
  No third-party video generator, no AI image or video generation in the output.

## Story
1. Film, not presentation: one continuous world, the camera travels; no "title left, card right" slides.
2. Hook in the first 1–2 s (the most interesting moment or fact).
3. Every shot shows what its voice-over line says, literally and clearly. Nothing added without a reason.
4. One idea on screen at a time; remove an element once it has done its job.
5. Text only for numbers, names, key words. Show it, don't write it.

## Truth (no invented visuals)
6. Only show what the source says. No made-up machines, vehicles, routes, roads, buildings or brand items.
   If a detail is unknown, use a generic or schematic visual (route strip, diagram) instead of a guess.
7. Real data where it exists: map land from OpenStreetMap (credit "© OpenStreetMap-bijdragers" on screen),
   real coordinates, dates checked against the real calendar, numbers copied from the source.
8. Always put the source on screen for news/facts.

## Look (must not look AI-made)
9. Icons: Phosphor Icons (open-source, human-designed) or the client's own icons. One icon style per video.
10. Characters: only illustrators' original art / pro-animated clips (Lottie/Bodymovin). No code-drawn people,
    no redrawn limbs, no AI-generated people.
11. Brand: the client's colours, font and real logo (SVG). If no logo file, flag it — don't fake one.
12. Restraint: flat, clean, few colours, consistent line weights, real typography hierarchy.
12a. Recolouring clips to the brand: clothes and props only. Never touch skin or hair tones (tight tolerance; check the stills).
     `engine/lottie.js` maps a colour only within .10 of an anchor: palette shades sit within ~.07, but the stock clips' skin
     tones sit at .11–.13 from the red/orange anchors (#c55727 dark skin became teal, #f49856 light skin turned orange at the
     old .16; Coolblue v3 render on Railway, 2026-12-07). Layers named head/hair/face/skin are never recoloured (stylised
     indigo hair became brand blue). A new clip: list which colours each anchor catches before using it.

## Characters
13. Only in beats about people doing that exact thing, doing a relevant motion. Never as decoration.
14. "Jij" = the viewer → POV (hands, screens, people looking at camera), not a stand-in hero.
15. Code-rigged acting is retired until a rig passes the stress-pose QA sheet. Prefer pro-animated clips in vignettes.

## Motion & camera
16. Camera paths: monotone cubic (no overshoot, no jumps); scales with 4 decimals; motion blur on fast moves;
    subtle handheld drift only.
17. Every transition is motivated: match cut, whip (per-shot clip), push-through, shape carried across the cut.
    No muddy dissolves; crossfades ≤ 0.3 s.
18. A visual change every 2–3 s; no dead hold > 1.5 s; a zoom-in must land on something (never an empty frame).
19. Every action has a sound (whoosh, tick, thud, pop, chime), on the music beat where possible.

## Format & text
20. 16:9 is the default master. 9:16 / 1:1 / 4:5 are extra renders, never a silent replacement.
21. Captions: word-synced, fit the safe width, key words highlighted, never covering the key visual or the logo.
22. No text overlapping other text, the brand bug or the credit line.
22a. Text over a busy screen/UI sits on a card, or the rest of the screen is dimmed (focus spotlight). Never float text over content.
22b. Every word on screen in a template comes from the job data (a field in schema.json); a literal is only a fallback. Client names,
     numbers (salary, hours, discount) and job facts are never typed into template code. Check with the platform's scene view:
     a schema field "not visible in this template" or a visual text no field changes is a template bug. (Coolblue v3 review, 2026-11-30:
     "Vacature · Coolblue" and the salary were hardcoded, so feedback could not change them.)
22c. No invented figures or details as decoration: a score, team size, route number or time on screen comes from the job
     data or is not shown (schematic bars, "je team", "✓ planning"). Times in one frame never contradict each other
     (the day clock hides when the agenda's first appointment is earlier than it). (Coolblue v3, 2026-12-07: "Teamscore 82%",
     "12 bezorgers", "route 4" and a 14:30 clock over a 10:00 agenda.)
22d. A camera hold never shows a neighbouring card cut at the frame edge, and the caption band never covers a character's
     face or avatar: lay the flat-lay out so neighbours are fully in or fully out at every hold.

## QA before delivery
23. Render stills at the busiest moments and mid-transition; look at every one.
23a. The storyboard still of a beat is taken once its entrances settle (beat start + min(2.4 s, half the beat)): a counter
     caught mid-count (€2.684 on the way to €3.500) misleads the client and the vision check.
24. Check every visual against the source (rule 6) and the script (rule 3).
25. List the assets used (icons, maps, clips, fonts) with their licence/credit in the delivery note.
