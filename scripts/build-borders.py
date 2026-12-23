"""N14: đường biên giới quốc gia trên đất liền cho bản đồ (vẽ đè lên nền không chữ, không ranh giới).

Nguồn: Natural Earth 1:10m Admin 0 Boundary Lines Land (public domain), tải ne_10m_admin_0_boundary_lines_land.geojson từ
https://github.com/nvkelso/natural-earth-vector/tree/master/geojson

Chỉ lấy biên giới trên đất liền (không có đường trên biển, không có yêu sách biển). Lọc theo quan điểm Việt Nam
(cột FCLASS_VN): bỏ đường Việt Nam không công nhận. Bỏ ranh giới đặc khu (Hồng Kông, Ma Cao).
Cắt theo cùng cửa sổ với mặt nạ đất liền, đơn giản hóa Douglas-Peucker, làm tròn 3 chữ số thập phân.
Chạy: python3 -I scripts/build-borders.py <ne_10m_admin_0_boundary_lines_land.geojson> src/features/map/data/borders-bien-dong.json
"""
import json
import sys

WINDOW = (98.0, -3.0, 125.0, 27.0)  # lon_min, lat_min, lon_max, lat_max (giống build-land-mask.py)
TOL = 0.005
SKIP = {'HKG', 'MAC'}
KEEP_CLASS = 'International boundary'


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


def inside(p):
    return WINDOW[0] <= p[0] <= WINDOW[2] and WINDOW[1] <= p[1] <= WINDOW[3]


def runs(line):
    """Tách đường thành các đoạn liên tiếp nằm trong cửa sổ (biên giới đất liền không cần cắt chính xác ở mép)."""
    cur = []
    for p in line:
        if inside(p):
            cur.append(p)
        elif cur:
            yield cur
            cur = []
    if cur:
        yield cur


def main(src, dst):
    geo = json.load(open(src, encoding='utf-8'))
    lines = []
    for f in geo['features']:
        pr = f['properties']
        if pr['ADM0_A3_L'] in SKIP or pr['ADM0_A3_R'] in SKIP:
            continue
        cls = pr.get('FCLASS_VN') or pr['FEATURECLA']
        if not cls.startswith(KEEP_CLASS):
            continue
        g = f['geometry']
        parts = g['coordinates'] if g['type'] == 'MultiLineString' else [g['coordinates']]
        for part in parts:
            for r in runs([tuple(p[:2]) for p in part]):
                r = dp(r, TOL)
                if len(r) >= 2:
                    lines.append([v for p in r for v in (round(p[0], 3), round(p[1], 3))])
    json.dump({'source': 'Natural Earth 1:10m Admin 0 Boundary Lines Land (public domain), lọc theo FCLASS_VN',
               'window': WINDOW, 'lines': lines}, open(dst, 'w', encoding='utf-8'), separators=(',', ':'))
    print(len(lines), 'đường', sum(len(r) // 2 for r in lines), 'điểm')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
