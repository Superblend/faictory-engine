#!/usr/bin/env python3
"""Render an SVG snippet that uses engine/core.js + kit-flat.js + rig.js to a PNG, for rig calibration.
  python3 tools/rigtest.py script.js out.png [w h]   (script.js must define function scene() returning svg)"""
import asyncio, sys, json
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
async def main(js, out, w=1920, h=1080):
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--allow-file-access-from-files'])
        pg = await b.new_page(viewport={'width': w, 'height': h})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto((ROOT / 'engine' / 'player.html').as_uri())
        for extra in sys.argv[5:]: await pg.add_script_tag(path=extra)
        await pg.add_script_tag(content=Path(js).read_text())
        await pg.evaluate(f'''async () => {{ STAGE={{W:{w},H:{h}}}; const s=document.getElementById('s'); s.setAttribute('width',{w}); s.setAttribute('height',{h}); s.setAttribute('viewBox','0 0 {w} {h}');
          if (window.prep) await prep(); s.innerHTML = scene(); }}''')
        if errs: print('ERR', errs)
        await pg.screenshot(path=out)
        await b.close()
asyncio.run(main(sys.argv[1], sys.argv[2], *map(int, sys.argv[3:5])))  # extra script paths after w h
