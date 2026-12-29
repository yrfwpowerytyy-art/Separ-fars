#!/usr/bin/env python3
"""بافت محیط استودیویی (نقشهٔ پانوراما) برای بازتاب‌ها و نور محیطی صحنهٔ زرادخانه.

همان پالت armory-env.js نسخهٔ وب: سقف زغالی، نوار نور گرم سقفی، سافت‌باکس گرم چپ،
سافت‌باکس زیتونی راست و کف گرافیتی. خروجی به‌صورت خطی (linear) در PNG ذخیره می‌شود
تا sky شیدر گودو مستقیم همان روشنایی را بخواند.
"""
import math
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFilter

W, H = 512, 256
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
    os.path.dirname(__file__), "..", "godot", "raw", "hangar", "studio_env.png"
)


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def lerp(a, b, t):
    return a + (b - a) * t


def make_srgb_canvas():
    img = Image.new("RGB", (W, H))
    px = img.load()
    # vertical gradient stops
    stops = [(0.00, "#3a4238"), (0.28, "#4a5546"), (0.48, "#3c463a"),
             (0.54, "#232a23"), (0.78, "#171c18"), (1.00, "#0c100d")]
    cols = [(p, hex_rgb(c)) for p, c in stops]
    for y in range(H):
        v = y / (H - 1)
        for i in range(len(cols) - 1):
            p0, c0 = cols[i]
            p1, c1 = cols[i + 1]
            if p0 <= v <= p1:
                t = (v - p0) / max(1e-6, p1 - p0)
                col = tuple(int(round(lerp(c0[k], c1[k], t))) for k in range(3))
                break
        else:
            col = cols[-1][1]
        for x in range(W):
            px[x, y] = col

    # softboxes as blurred ellipses in additive-ish alpha overlay
    def add_layer(rgba):
        nonlocal img
        base = img.convert("RGBA")
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw_layer = ImageDraw.Draw(layer)
        rgba(draw_layer)
        layer = layer.filter(ImageFilter.GaussianBlur(rgba.blur))
        base = Image.alpha_composite(base, layer)
        img = base.convert("RGB")

    def ellipse(d, cx, cy, rx, ry, col, alpha):
        d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=col + (int(alpha * 255),))

    # بزرگ‌نمایی عمودی: نوار سقفی
    def top_strip(d):
        ellipse(d, W * 0.5, H * 0.10, W * 0.34, 9, (255, 244, 224), 0.96)
    top_strip.blur = 14
    add_layer(top_strip)

    # سافت‌باکس گرم چپ
    def left_soft(d):
        ellipse(d, W * 0.30, H * 0.30, 78, 48, (255, 232, 198), 0.92)
    left_soft.blur = 26
    add_layer(left_soft)

    # سافت‌باکس زیتونی راست
    def right_soft(d):
        ellipse(d, W * 0.74, H * 0.31, 68, 44, (176, 194, 154), 0.82)
    right_soft.blur = 24
    add_layer(right_soft)

    # نوارهای باریک برای درخشش لبه‌ها
    def strip(x0, y0, x1, y1, col, alpha):
        def fn(d):
            for off, a in ((0, alpha), (-4, alpha * 0.5), (4, alpha * 0.5)):
                d.line([(x0, y0 + off), (x1, y1 + off)], fill=col + (int(a * 255),), width=5)
        fn.blur = 9
        add_layer(fn)

    strip(W * 0.06, H * 0.20, W * 0.06, H * 0.62, (224, 228, 208), 0.72)
    strip(W * 0.52, H * 0.38, W * 0.52, H * 0.66, (230, 214, 182), 0.72)
    strip(W * 0.93, H * 0.22, W * 0.93, H * 0.58, (184, 200, 168), 0.62)

    # بازتاب کم‌رنگ کف
    def floor(d):
        d.rectangle([0, H * 0.58, W, H], fill=(40, 50, 40, 150))
    floor.blur = 22
    add_layer(floor)
    return img


def srgb_to_linear(v):
    v = v / 255.0
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def main():
    img = make_srgb_canvas()
    src = img.load()
    out = Image.new("RGB", (W, H))
    op = out.load()
    rnd = random.Random(7)
    for y in range(H):
        for x in range(W):
            r, g, b = src[x, y]
            # ذخیرهٔ مقادیر خطی (۸ بیت) + دیترینگ برای حذف باندینگ
            lr = srgb_to_linear(r) * 255.0 + (rnd.random() - 0.5)
            lg = srgb_to_linear(g) * 255.0 + (rnd.random() - 0.5)
            lb = srgb_to_linear(b) * 255.0 + (rnd.random() - 0.5)
            op[x, y] = (max(0, min(255, int(round(lr)))),
                        max(0, min(255, int(round(lg)))),
                        max(0, min(255, int(round(lb)))))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    out.save(OUT, optimize=True)
    print("wrote", OUT, os.path.getsize(OUT), "bytes", out.size)


if __name__ == "__main__":
    main()
