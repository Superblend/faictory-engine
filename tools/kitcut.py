#!/usr/bin/env python3
"""Cut an illustrator's character/constructor sheet (AI/EPS/PDF/SVG) into named parts.

  python3 tools/kitcut.py kit.ai regions.json out_dir

regions.json: {"prefix": "w1", "parts": {"head_smile": [x, y, w, h], ...}, "exclude": [[x,y,w,h], ...]}
Coordinates are in the sheet's own units (points). Each top-level drawing element of the sheet is
assigned to the region that contains its bbox centre (and is at least 70% inside it).
Output: parts.json {defs, parts: {name: {svg, bbox}}} + preview.png with every part outlined.
"""
import asyncio, json, re, subprocess, sys
from pathlib import Path

CHROME = '/usr/bin/google-chrome'


def to_svg(src, out):
    src = Path(src)
    if src.suffix.lower() == '.svg':
        return src.read_text()
    subprocess.run(['pdftocairo', '-svg', '-f', '1', '-l', '1', str(src), str(out)], check=True)
    return Path(out).read_text()


async def measure(svg_text):
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1600, 'height': 1200})
        await pg.set_content(f'<html><body style="margin:0">{svg_text}</body></html>')
        res = await pg.evaluate('''() => {
          const svg = document.querySelector('svg'); const vb = svg.viewBox.baseVal;
          const r0 = svg.getBoundingClientRect(); const k = vb.width / r0.width;
          const out = [];
          [...svg.children].forEach((el, i) => {
            if (el.tagName === 'defs' || el.tagName === 'style') return;
            const r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) { out.push({i, skip: true}); return; }
            out.push({i, x: vb.x + (r.left - r0.left) * k, y: vb.y + (r.top - r0.top) * k, w: r.width * k, h: r.height * k});
          });
          return {w: vb.width, h: vb.height, els: out};
        }''')
        await b.close()
        return res


def main(src, regions_path, out_dir):
    out = Path(out_dir); out.mkdir(parents=True, exist_ok=True)
    cfg = json.loads(Path(regions_path).read_text())
    pre = cfg.get('prefix', 'k')
    svg = to_svg(src, out / 'sheet.svg')
    # namespace every id so several kits can live in one frame
    svg = re.sub(r'id="([^"]+)"', lambda m: f'id="{pre}-{m.group(1)}"', svg)
    svg = re.sub(r'url\(#([^)]+)\)', lambda m: f'url(#{pre}-{m.group(1)})', svg)
    svg = re.sub(r'href="#([^"]+)"', lambda m: f'href="#{pre}-{m.group(1)}"', svg)
    (out / 'sheet_ns.svg').write_text(svg)
    info = asyncio.run(measure(svg))
    # split the raw svg into top-level children (same order as the DOM walk)
    body = svg[svg.index('>', svg.index('<svg')) + 1: svg.rindex('</svg>')]
    import xml.dom.minidom
    dom = xml.dom.minidom.parseString(f'<root xmlns:xlink="http://www.w3.org/1999/xlink">{body}</root>')
    kids = [n for n in dom.documentElement.childNodes if n.nodeType == 1]
    defs = ''.join(n.toxml() for n in kids if n.tagName == 'defs')
    drawn = [n for n in kids if n.tagName not in ('defs', 'style')]
    els = [e for e in info['els']]
    assert len(els) == len(drawn), (len(els), len(drawn))
    parts = {k: [] for k in cfg['parts']}
    boxes = {k: None for k in cfg['parts']}
    unassigned = 0
    for e, node in zip(els, drawn):
        if e.get('skip'):
            continue
        cx, cy = e['x'] + e['w'] / 2, e['y'] + e['h'] / 2
        if any(x <= cx <= x + w and y <= cy <= y + h for x, y, w, h in cfg.get('exclude', [])):
            continue
        xml0 = node.toxml()[:400]
        mf = re.search(r'fill="rgb\(([^)]*)\)"', xml0) if node.tagName == 'path' else None
        if mf:
            hx = '#' + ''.join(f'{round(float(v.strip().rstrip("%")) * 2.55):02x}' for v in mf.group(1).split(','))
            if hx in [c.lower() for c in cfg.get('excludeFill', [])]:
                continue
        hit = None
        for name, (x, y, w, h) in cfg['parts'].items():
            if x <= cx <= x + w and y <= cy <= y + h:
                ix = max(0, min(e['x'] + e['w'], x + w) - max(e['x'], x)); iy = max(0, min(e['y'] + e['h'], y + h) - max(e['y'], y))
                if e['w'] * e['h'] == 0 or ix * iy / (e['w'] * e['h']) >= .7 or (e['w'] < w * 1.05 and e['h'] < h * 1.05):
                    hit = name; break
        if not hit:
            unassigned += 1; continue
        xml = node.toxml()
        if node.tagName == 'g' and cfg.get('excludeFill'):
            def _hx(m):
                return '#' + ''.join(f'{round(float(v.strip().rstrip("%")) * 2.55):02x}' for v in m.split(','))
            xml = re.sub(r'<path[^>]*fill="rgb\(([^)]*)\)"[^>]*/>', lambda m: '' if _hx(m.group(1)) in [c.lower() for c in cfg['excludeFill']] else m.group(0), xml)
        parts[hit].append(xml)
        b = boxes[hit]
        boxes[hit] = [e['x'], e['y'], e['x'] + e['w'], e['y'] + e['h']] if b is None else [min(b[0], e['x']), min(b[1], e['y']), max(b[2], e['x'] + e['w']), max(b[3], e['y'] + e['h'])]
    res = {'prefix': pre, 'sheet': [info['w'], info['h']], 'defs': defs, 'parts': {}}
    for k, v in parts.items():
        if not v:
            print('EMPTY part', k); continue
        b = boxes[k]
        res['parts'][k] = {'svg': ''.join(v), 'els': v, 'bbox': [round(b[0], 2), round(b[1], 2), round(b[2] - b[0], 2), round(b[3] - b[1], 2)], 'n': len(v)}
    (out / 'parts.json').write_text(json.dumps(res))
    # preview: every part outlined + labelled
    lab = ''.join(f'<rect x="{p["bbox"][0]}" y="{p["bbox"][1]}" width="{p["bbox"][2]}" height="{p["bbox"][3]}" fill="none" stroke="#f0f" stroke-width="0.8"/><text x="{p["bbox"][0]}" y="{p["bbox"][1] - 1}" font-size="6" fill="#f0f">{k}</text>' for k, p in res['parts'].items())
    prev = f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 {info["w"]} {info["h"]}" width="{info["w"]}" height="{info["h"]}"><rect width="100%" height="100%" fill="#fff"/>{defs}' + ''.join(p['svg'] for p in res['parts'].values()) + lab + '</svg>'
    (out / 'preview.svg').write_text(prev)
    subprocess.run(['rsvg-convert', '-w', '1800', str(out / 'preview.svg'), '-o', str(out / 'preview.png')])
    print(f'{len(res["parts"])} parts, {unassigned} unassigned elements ->', out)


if __name__ == '__main__':
    main(*sys.argv[1:4])
