"""Tạo mặt nạ đất liền gọn cho form khai báo vùng (F2.1, chặn khung chủ yếu là đất).

Nguồn: Natural Earth 1:10m Land (public domain), tải ne_10m_land.geojson từ
https://github.com/nvkelso/natural-earth-vector/tree/master/geojson

Cắt theo cửa sổ Biển Đông và lân cận, đơn giản hóa Douglas-Peucker, làm tròn 3 chữ số thập phân.
Chạy: python3 -I scripts/build-land-mask.py <ne_10m_land.geojson> src/features/map/data/land-bien-dong.json
"""
import json
import sys

WINDOW = (98.0, -3.0, 125.0, 27.0)  # lon_min, lat_min, lon_max, lat_max
TOL = 0.005  # độ (~0,5 km), nhỏ hơn nhiều so với ô lưới 1/12° (~9 km)


def clip(ring, w):
    """Sutherland-Hodgman: cắt vòng đa giác theo hình chữ nhật (lồi)."""
    x0, y0, x1, y1 = w
    edges = [
        (lambda p: p[0] >= x0, lambda a, b: (x0, a[1] + (b[1] - a[1]) * (x0 - a[0]) / (b[0] - a[0]))),
        (lambda p: p[0] <= x1, lambda a, b: (x1, a[1] + (b[1] - a[1]) * (x1 - a[0]) / (b[0] - a[0]))),
        (lambda p: p[1] >= y0, lambda a, b: (a[0] + (b[0] - a[0]) * (y0 - a[1]) / (b[1] - a[1]), y0)),
        (lambda p: p[1] <= y1, lambda a, b: (a[0] + (b[0] - a[0]) * (y1 - a[1]) / (b[1] - a[1]), y1)),
    ]
    out = ring
    for inside, cut in edges:
        src, out = out, []
        if not src:
            break
        prev = src[-1]
        for cur in src:
            if inside(cur):
                if not inside(prev):
                    out.append(cut(prev, cur))
                out.append(cur)
            elif inside(prev):
                out.append(cut(prev, cur))
            prev = cur
    return out


def dp(pts, tol):
    """Douglas-Peucker không đệ quy."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        (ax, ay), (bx, by) = pts[i], pts[j]
        dx, dy = bx - ax, by - ay
        n = (dx * dx + dy * dy) ** 0.5
        best, idx = -1.0, -1
        for k in range(i + 1, j):
            px, py = pts[k]
            d = abs(dy * (px - ax) - dx * (py - ay)) / n if n else ((px - ax) ** 2 + (py - ay) ** 2) ** 0.5
            if d > best:
                best, idx = d, k
        if best > tol:
            keep[idx] = True
            stack += [(i, idx), (idx, j)]
    return [p for p, k in zip(pts, keep) if k]


def main(src, dst):
    geo = json.load(open(src, encoding='utf-8'))
    polys = []
    for f in geo['features']:
        g = f['geometry']
        parts = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        for part in parts:
            rings = []
            for ring in part:
                r = dp(clip([tuple(p[:2]) for p in ring], WINDOW), TOL)
                if len(r) >= 3:
                    rings.append([v for p in r for v in (round(p[0], 3), round(p[1], 3))])
            if rings and len(rings[0]) >= 6:
                polys.append(rings)
    json.dump({'source': 'Natural Earth 1:10m Land (public domain)', 'window': WINDOW, 'polys': polys},
              open(dst, 'w', encoding='utf-8'), separators=(',', ':'))
    print(len(polys), 'đa giác', sum(len(r) // 2 for p in polys for r in p), 'điểm')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
