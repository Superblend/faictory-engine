"""List the elements of a kit part with bbox + fill, and write an index-labelled preview.
usage: python3 tools/elinspect.py parts.json part out.png [scale]"""
import asyncio, json, re, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from kitcut import CHROME

async def measure(defs, els, vb):
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 1200})
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="{vb}" width="1600">{defs}' + ''.join(f'<g id="e{i}">{e}</g>' for i, e in enumerate(els)) + '</svg>'
        await pg.set_content(f'<html><body style="margin:0">{svg}</body></html>')
        res = await pg.evaluate('''(n) => { const svg = document.querySelector('svg'), vb = svg.viewBox.baseVal, r0 = svg.getBoundingClientRect(), k = vb.width / r0.width;
          return [...Array(n).keys()].map(i => { const r = document.getElementById('e' + i).getBoundingClientRect(); return [vb.x + (r.left - r0.left) * k, vb.y + (r.top - r0.top) * k, r.width * k, r.height * k]; }); }''', len(els))
        await b.close(); return res

def fills(x):
    return sorted(set('#' + ''.join(f'{round(float(v.strip().rstrip("%")) * 2.55):02x}' for v in m.split(',')) for m in re.findall(r'fill="rgb\(([^)]*)\)"', x)))

if __name__ == '__main__':
    pj, name, out = sys.argv[1:4]
    d = json.loads(Path(pj).read_text()); p = d['parts'][name]; bx = p['bbox']
    if 'els' not in p:
        import xml.dom.minidom
        dom = xml.dom.minidom.parseString(f'<root xmlns:xlink="http://www.w3.org/1999/xlink">{p["svg"]}</root>')
        p['els'] = [n.toxml() for n in dom.documentElement.childNodes if n.nodeType == 1]
    vb = f'{bx[0]-5} {bx[1]-5} {bx[2]+10} {bx[3]+10}'
    bb = asyncio.run(measure(d['defs'], p['els'], vb))
    rows = []
    for i, (e, b) in enumerate(zip(p['els'], bb)):
        rows.append({'i': i, 'bbox': [round(v, 1) for v in b], 'fill': fills(e)[:3], 'tag': e[1:e.index(' ')] if ' ' in e[:12] else e[1:6]})
        print(i, rows[-1]['tag'], rows[-1]['bbox'], rows[-1]['fill'])
    Path(out).with_suffix('.json').write_text(json.dumps(rows))
    lab = ''.join(f'<text x="{b[0]+b[2]/2:.1f}" y="{b[1]+b[3]/2:.1f}" font-size="4" fill="#f0f" stroke="#fff" stroke-width=".3" paint-order="stroke" text-anchor="middle">{i}</text>' for i, b in enumerate(bb) if b[2] > 0)
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="{vb}"><rect x="-9999" y="-9999" width="99999" height="99999" fill="#fff"/>{d["defs"]}{p["svg"]}{lab}</svg>'
    Path('/tmp/_ei.svg').write_text(svg)
    subprocess.run(['rsvg-convert', '-w', sys.argv[4] if len(sys.argv) > 4 else '900', '/tmp/_ei.svg', '-o', out])
