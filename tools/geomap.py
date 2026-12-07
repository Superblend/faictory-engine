"""Cut a land map for a region from geo-maps countries-land (OSM, ODbL) into SVG paths (projected, world units).
usage: python3 tools/geomap.py name lon0 lat0 lon1 lat1 [width] [res: 1km|100m] [simplify]"""
import json, math, sys
from pathlib import Path
name, *bb = sys.argv[1:6]; lon0, lat0, lon1, lat1 = map(float, bb)
W = float(sys.argv[6]) if len(sys.argv) > 6 else 4000; res = sys.argv[7] if len(sys.argv) > 7 else '1km'; tol = float(sys.argv[8]) if len(sys.argv) > 8 else 1.2
d = json.loads(Path(f'vendor/node_modules/@geo-maps/countries-land-{res}/map.geo.json').read_text())
k = math.cos(math.radians((lat0 + lat1) / 2)); sx = W / ((lon1 - lon0) * k); H = (lat1 - lat0) * sx
proj = lambda lon, lat: ((lon - lon0) * k * sx, (lat1 - lat) * sx)
pad = .5
def near(ring): return any(lon0 - pad <= x <= lon1 + pad and lat0 - pad <= y <= lat1 + pad for x, y in ring[::7] or ring)
def rdp(pts, eps):
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]; dx, dy = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dy) or 1e-9
    i, dm = 0, 0
    for j in range(1, len(pts) - 1):
        dd = abs(dy * pts[j][0] - dx * pts[j][1] + b[0] * a[1] - b[1] * a[0]) / L
        if dd > dm: i, dm = j, dd
    if dm > eps: return rdp(pts[:i + 1], eps)[:-1] + rdp(pts[i:], eps)
    return [a, b]
def area(r): return abs(sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r)))) / 2
sys.setrecursionlimit(100000)
HOLE = float(sys.argv[9]) if len(sys.argv) > 9 else 1e12
SMOOTH = int(sys.argv[10]) if len(sys.argv) > 10 else 1
paths = {}
for f in d['features']:
    a3 = f['properties']['A3']; g = f['geometry']; polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
    out = []
    for poly in polys:
        if not near(poly[0]): continue
        for ri, ring in enumerate(poly):
            pts = [proj(x, y) for x, y in ring]
            if area(pts) < (HOLE if ri else 1500): continue      # drop specks: tiny islands; inner lakes unless very large
            if pts[0] == pts[-1]: pts = pts[:-1]
            h = len(pts) // 2
            pts = rdp(pts[:h + 1], tol)[:-1] + rdp(pts[h:] + [pts[0]], tol)[:-1]   # closed ring: simplify two open halves
            if len(pts) < 4: continue
            for _ in range(SMOOTH):  # chaikin: soft, drawn-by-hand coast instead of stair-steps
                pts = [q for i in range(len(pts)) for q in ((pts[i][0] * .75 + pts[(i + 1) % len(pts)][0] * .25, pts[i][1] * .75 + pts[(i + 1) % len(pts)][1] * .25), (pts[i][0] * .25 + pts[(i + 1) % len(pts)][0] * .75, pts[i][1] * .25 + pts[(i + 1) % len(pts)][1] * .75))]
            out.append('M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in pts) + 'Z')
    if out: paths[a3] = ''.join(out)
res_ = {'name': name, 'bbox': [lon0, lat0, lon1, lat1], 'w': W, 'h': round(H, 1), 'k': k, 'sx': sx, 'land': paths, 'credit': '© OpenStreetMap-bijdragers'}
Path(f'assets/geo/{name}.json').write_text(json.dumps(res_))
print(name, {a: len(p) for a, p in paths.items()}, 'size', W, round(H))
