#!/usr/bin/env python3
"""رندر آفلاین کارت‌های زرادخانه از روی هندسهٔ واقعی مدل‌های Three.js (بدون WebGL).
خروجی: assets/weapons/<id>-render.jpg در ابعاد ۶۴۰×۴۰۰"""
import json, math, os, sys, time
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
MODELS = '/tmp/opencode/models'
OUT = os.path.join(ROOT, 'assets', 'weapons')
OW, OH = 640, 400
SS = 2
W, H = OW * SS, OH * SS

CFG = {
    'f14': ('fighters', 2.8, -0.04, 0.5, 0.27, 4.55),
    'mig29': ('fighters', 2.8, -0.04, 0.5, 0.27, 4.55),
    'f4': ('fighters', 2.8, -0.04, 0.5, 0.27, 4.55),
    'su24': ('fighters', 2.8, -0.04, 0.5, 0.27, 4.55),
    'kowsar': ('fighters', 2.8, -0.04, 0.5, 0.27, 4.55),
    'fattah': ('missiles', 2.7, -0.118, 0.42, 0.2, 4.15),
    'kheibar': ('missiles', 2.7, -0.118, 0.42, 0.2, 4.15),
    'emad': ('missiles', 2.7, -0.118, 0.42, 0.2, 4.15),
    'sejjil': ('missiles', 2.7, -0.118, 0.42, 0.2, 4.15),
    'soumar': ('missiles', 2.7, -0.118, 0.42, 0.2, 4.15),
    'ym3': ('mines', 2.45, 0.0, 0.55, 0.66, 4.95),
    'maham1': ('mines', 2.45, 0.0, 0.52, 0.42, 4.35),
    'maham2': ('mines', 2.55, 0.0, 0.46, 0.32, 4.35),
    'maham3': ('mines', 2.45, 0.0, 0.52, 0.42, 5.15),
    'sadaf2': ('mines', 2.45, 0.0, 0.52, 0.42, 4.95),
}


def srgb2lin(c):
    c = np.asarray(c, dtype=np.float64) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def lin2srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def norm(v):
    v = np.asarray(v, dtype=np.float64)
    return v / np.linalg.norm(v)


SKY = srgb2lin([0xdc, 0xe9, 0xff])
GND = srgb2lin([0x1b, 0x22, 0x2a])
KEY_C = srgb2lin([0xff, 0xf2, 0xe0]) * 2.2
RIM_C = srgb2lin([0x9f, 0xc6, 0xff]) * 1.6
FILL_C = srgb2lin([0xff, 0xe0, 0xc0]) * 0.7
L_KEY = norm([-5, 6.5, 4.5])
L_RIM = norm([5, 3.5, -5])
L_FILL = norm([2, 0.6, 6])
LIGHTS = [(L_KEY, KEY_C), (L_RIM, RIM_C), (L_FILL, FILL_C)]
WARM = srgb2lin([255, 240, 218])
COOL = srgb2lin([190, 218, 255])
FLOOR_ENV = srgb2lin([22, 30, 40])


def env_color(R):
    """محیط استودیویی تحلیلی: گرادیان سرد + دو سافت‌باکس گرم/خنک + نوار سقفی"""
    up = R[:, 1] * 0.5 + 0.5
    top = srgb2lin([74, 103, 136])
    hor = srgb2lin([52, 73, 95])
    mid = np.clip(up * 2, 0, 1)[:, None]
    hi = np.clip((up - 0.5) * 2, 0, 1)[:, None]
    c = FLOOR_ENV * (1 - mid) + hor * mid
    c = c * (1 - hi) + top * hi
    warm = np.clip(R @ norm([-0.45, 0.55, 0.55]), 0, 1) ** 9 * 8.0
    cool = np.clip(R @ norm([0.55, 0.45, -0.45]), 0, 1) ** 8 * 6.0
    strip = np.clip(R[:, 1], 0, 1) ** 30 * 5.0
    c = c + warm[:, None] * WARM + cool[:, None] * COOL + strip[:, None] * WARM
    return c


def aces(x):
    x = np.maximum(x, 0)
    return np.clip((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1)


def shade(n, V, base, metal, rough, emis):
    metal = np.asarray(metal, dtype=np.float64).reshape(-1, 1)
    rough = np.asarray(rough, dtype=np.float64).reshape(-1, 1)
    emis = np.asarray(emis, dtype=np.float64).reshape(-1, 3)
    ndv = np.clip(np.sum(n * V, axis=1), 0, 1)[:, None]
    amb = (GND * (0.5 - 0.5 * n[:, 1:2]) + SKY * (0.5 + 0.5 * n[:, 1:2])) * 0.62
    diff = np.zeros_like(n)
    spec = np.zeros_like(n)
    spec_tint = 0.04 * (1 - metal) + base * metal
    shin = np.clip(2.0 / (rough ** 4 + 0.002) - 2.0, 2.0, 360.0)
    for L, C in LIGHTS:
        ndl = np.clip(n @ L, 0, 1)[:, None]
        diff += ndl * C
        Hv = L[None, :] + V
        Hv = Hv / np.linalg.norm(Hv, axis=1, keepdims=True)
        ndh = np.clip(np.sum(n * Hv, axis=1), 0, 1)[:, None]
        spec += (np.power(ndh, shin) * ((shin + 8) / 24.0) * 0.42) * C * spec_tint
    c = base * (1 - metal) * (amb + diff)
    R = 2 * ndv * n - V
    R = R / np.linalg.norm(R, axis=1, keepdims=True)
    ec = env_color(R)
    fres = 0.04 + 0.96 * (1 - ndv) ** 5
    env_strength = (1 - rough * 0.82)
    c += ec * (spec_tint * 0.85 * env_strength + fres * 0.28 * env_strength)
    c += spec
    c += emis * 2.4
    return c


def make_bg():
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    u = xx / W
    v = yy / H
    # گرادیان عمودی
    stops = [(0.0, srgb2lin([0x0c, 0x1a, 0x2a])), (0.48, srgb2lin([0x12, 0x25, 0x38])), (1.0, srgb2lin([0x08, 0x12, 0x1d]))]
    img = np.zeros((H, W, 3), dtype=np.float32)
    for (p0, c0), (p1, c1) in zip(stops[:-1], stops[1:]):
        m = (v >= p0) & (v <= p1)
        t = ((v - p0) / (p1 - p0))[..., None]
        seg = c0 * (1 - t) + c1 * t
        img = np.where(m[..., None], seg, img)
    # هالهٔ نورانی مرکز
    r = np.sqrt(((u - 0.5) * 1.09) ** 2 + ((v - 0.42) * 1.28) ** 2)
    glow = np.clip(1 - r / 0.62, 0, 1) ** 1.6
    gc = srgb2lin([0x74, 0x9e, 0xcc])
    img = img + glow[..., None] * gc * 0.48
    # تیرگی پایین
    low = np.clip((v - 0.55) / 0.55, 0, 1) ** 1.4
    img *= (1 - 0.55 * low)[..., None]
    # خطوط شبکهٔ ظریف
    grid = ((yy.astype(int) % (46 * SS)) == 0) | ((xx.astype(int) % (160 * SS)) == 0)
    img = np.where(grid[..., None], img + np.array([0.012, 0.02, 0.03], dtype=np.float32), img)
    # خط افقی نزدیک پایین
    line_y = int(338 * SS)
    fade = np.exp(-((np.arange(W) - W / 2) / (W * 0.34)) ** 2)
    img[line_y:line_y + SS] += (fade[:, None] * 0.09 * np.array([0.55, 0.75, 1.0], dtype=np.float32))[None, :, :].squeeze(0)
    return img


def render(mid):
    cat, target, tilt_x, theta, phi, dist = CFG[mid]
    data = json.load(open(os.path.join(MODELS, mid + '.json')))
    t = np.array(data['tris'], dtype=np.float64)
    N = len(t)
    P = t[:, 0:9].reshape(N, 3, 3)
    VN = t[:, 9:18].reshape(N, 3, 3)
    FN = t[:, 18:21]
    COL = t[:, 21:24]
    MET = t[:, 24:25]
    RGH = t[:, 25:26]
    EMI = t[:, 26:29]
    DBL = t[:, 29] > 0.5

    flat = P.reshape(-1, 3)
    mn, mx = flat.min(0), flat.max(0)
    center = (mn + mx) / 2
    size = mx - mn
    maxd = max(size.max(), 1e-4)
    sc = target / maxd
    P = (P - center) * sc
    # چرخش حول X (شیب)
    cx, sx = math.cos(tilt_x), math.sin(tilt_x)
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    P = P @ Rx.T
    VN = VN @ Rx.T
    FN = FN @ Rx.T
    sz = P.reshape(-1, 3).max(0) - P.reshape(-1, 3).min(0)

    # دوربین
    cp, sp = math.cos(phi), math.sin(phi)
    cam = np.array([-dist * cp * math.cos(theta), dist * sp, dist * cp * math.sin(theta)])
    fwd = norm(-cam)
    right = norm(np.cross(fwd, [0, 1, 0]))
    up = np.cross(right, fwd)
    rel = P - cam
    xc = rel @ right
    yc = rel @ up
    zc = rel @ fwd
    tf = math.tan(math.radians(15.0))
    aspect = W / H
    sx_p = (xc / (zc * tf * aspect) * 0.5 + 0.5) * W
    sy_p = (0.5 - yc / (zc * tf) * 0.5) * H

    # حذف پشت‌صحنه و نزدیک‌تر از دوربین
    cen = P.mean(1)
    tocam = cam - cen
    face_ok = np.sum(FN * tocam, axis=1) > 0
    keep = (zc.min(1) > 0.15) & (face_ok | DBL)
    # برای دوطرفه‌ها، نرمال‌های رو به دوربین را برمی‌گردانیم
    ndv_v = np.sum(VN * tocam[:, None, :], axis=2)
    VN = np.where((ndv_v < 0)[..., None] & DBL[:, None, None], -VN, VN)

    P, VN, COL, MET, RGH, EMI, DBL = P[keep], VN[keep], COL[keep], MET[keep], RGH[keep], EMI[keep], DBL[keep]
    sx_p, sy_p, zc = sx_p[keep], sy_p[keep], zc[keep]
    N = len(P)

    img = make_bg()
    zbuf = np.full((H, W), 1e9, dtype=np.float32)

    # سایهٔ نرم زیر مدل
    floor_y = P[:, :, 1].min()
    # تصویر مرکز کف
    pc = np.array([0.0, floor_y, 0.0])
    rc = pc - cam
    zc0 = rc @ fwd
    xc0, yc0 = rc @ right, rc @ up
    px0 = (xc0 / (zc0 * tf * aspect) * 0.5 + 0.5) * W
    py0 = (0.5 - yc0 / (zc0 * tf) * 0.5) * H
    pxu = (H / 2) / (zc0 * tf)
    spread = max(sz[0], sz[2], 1.3) * 1.28
    sh_w, sh_h = spread * 0.62 * pxu, spread * 0.10 * pxu
    mask = Image.new('L', (W, H), 0)
    from PIL import ImageDraw
    dr = ImageDraw.Draw(mask)
    dr.ellipse([px0 - sh_w, py0 - sh_h, px0 + sh_w, py0 + sh_h], fill=120)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=float(spread * pxu * 0.055 + 6)))
    m = np.asarray(mask, dtype=np.float32)[..., None] / 255.0
    img = img * (1 - m * 0.82)

    rgb_acc = np.zeros((H, W, 3), dtype=np.float32)
    t0 = time.time()
    for i in range(N):
        x0, x1, x2 = sx_p[i]
        y0, y1, y2 = sy_p[i]
        minx = max(int(math.floor(min(x0, x1, x2))), 0)
        maxx = min(int(math.ceil(max(x0, x1, x2))), W - 1)
        miny = max(int(math.floor(min(y0, y1, y2))), 0)
        maxy = min(int(math.ceil(max(y0, y1, y2))), H - 1)
        if minx > maxx or miny > maxy:
            continue
        area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(area) < 1e-7:
            continue
        xs = np.arange(minx, maxx + 1, dtype=np.float64) + 0.5
        ys = np.arange(miny, maxy + 1, dtype=np.float64) + 0.5
        gx, gy = np.meshgrid(xs, ys)
        w0 = ((x1 - gx) * (y2 - gy) - (x2 - gx) * (y1 - gy)) / area
        w1 = ((x2 - gx) * (y0 - gy) - (x0 - gx) * (y2 - gy)) / area
        w2 = 1.0 - w0 - w1
        inside = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
        if not inside.any():
            continue
        z = w0 * zc[i, 0] + w1 * zc[i, 1] + w2 * zc[i, 2]
        zb = zbuf[miny:maxy + 1, minx:maxx + 1]
        msk = inside & (z < zb - 1e-5)
        if not msk.any():
            continue
        ww = np.stack([w0[msk], w1[msk], w2[msk]], axis=1)
        n = ww @ VN[i]
        nl = np.linalg.norm(n, axis=1, keepdims=True)
        n = n / np.maximum(nl, 1e-9)
        p = ww @ P[i]
        V = cam[None, :] - p
        V = V / np.linalg.norm(V, axis=1, keepdims=True)
        M = n.shape[0]
        c = shade(
            n, V,
            np.broadcast_to(COL[i], (M, 3)),
            MET[i],
            RGH[i],
            EMI[i],
        )
        c = aces(c)
        c = lin2srgb(c)
        yy, xx = np.nonzero(msk)
        img[miny + yy, minx + xx] = c
        zb[msk] = z[msk]
    print(f'{mid}: {N} tris, {time.time() - t0:.1f}s')
    out = Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8))
    out = out.resize((OW, OH), Image.LANCZOS)
    os.makedirs(OUT, exist_ok=True)
    fn = os.path.join(OUT, mid + '-render.jpg')
    out.save(fn, quality=90, optimize=True)
    return fn


if __name__ == '__main__':
    ids = sys.argv[1:] or list(CFG.keys())
    for mid in ids:
        print('OK', render(mid), os.path.getsize(os.path.join(OUT, mid + '-render.jpg')))
