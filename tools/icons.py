"""Write engine/lib/ph-icons.js: a curated Phosphor (duotone/bold/fill) icon set for the motion-graphics kit.
usage: python3 tools/icons.py [extra-icon-names...]"""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
SET = json.loads((ROOT / 'vendor/node_modules/@iconify-json/ph/icons.json').read_text())
BASE = '''truck package map-pin map-trifold path calendar-check calendar-blank chart-bar chart-line-up chats-circle chat-circle-dots graduation-cap
coins currency-eur tag trend-up clipboard-text laptop handshake warehouse clock users-three user-circle check-circle check phone-call
sun-horizon airplane-tilt percent rocket-launch medal star heart smiley lightning arrows-left-right arrows-clockwise storefront shopping-cart
gift cursor-click hand-pointing magnifying-glass envelope-simple briefcase identification-card target flag-banner timer stack
house buildings first-aid heartbeat stethoscope book-open student chalkboard-teacher megaphone sparkle confetti thumbs-up hand-waving
seal-check shield-check wallet bank piggy-bank receipt scales gear lightbulb puzzle-piece play-circle microphone video-camera'''.split() + sys.argv[1:]
out = {}
for n in BASE:
    for v in ('-duotone', '-bold', '-fill', ''):
        k = n + v
        if k in SET['icons']: out[k] = SET['icons'][k]['body']
    if n + '-duotone' not in SET['icons'] and n not in SET['icons']: print('missing', n)
js = 'window.PH = ' + json.dumps({'w': SET.get('width', 256), 'icons': out}) + ';\n'
(ROOT / 'engine/lib/ph-icons.js').write_text(js)
print(len(out), 'icons ->', len(js) // 1024, 'KB')
