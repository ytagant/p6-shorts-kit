# Stick Tales Shorts Kit (project-6 format)
Vertical 1080x1920, 30 fps, three.js stick-figure engine — the kit that made "The Day a Wave of Molasses Hit Boston".
- web/ — the engine + staging (story.js is the Molasses story: REPLACE it with your short's scenes, following the SCENE_BRIEF you were sent; keep the same exports: TOTAL, SHOTLIST, frameState).
- render.mjs — node render.mjs frames "A-B" (RESUME=1 skips existing), node render.mjs stills/<dir> "f1,f2,..." for QC stills.
- audio/ — stem builders + mix.py (music under voice at -6 dB). audio.py is the Molasses version: adapt its timings to your short's phrases.
- finish.sh — assembles frames + mix into the final MP4 (title as argument).
- timing.py — python3 timing.py voice.mp3 script.txt --out work
QC rule: render stills of EVERY shot and eyeball them before the full render.
