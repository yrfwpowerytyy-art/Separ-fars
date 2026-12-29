#!/usr/bin/env python3
"""آیکون‌های برداری سفید (۶۴×۶۴) برای رابط Godot — با ابرنمونه‌برداری ۴× و کوچک‌سازی LANCZOS"""
import math
import os
import sys

from PIL import Image, ImageDraw

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "godot", "raw", "ui", "icons")
os.makedirs(OUT, exist_ok=True)
SIZE = 64          # خروجی
SS = 4             # ضریب ابرنمونه‌برداری
SC = (SIZE * SS) / 24.0   # مختصات طراحی ۲۴×۲۴


def P(*pts):
    return [(x * SC, y * SC) for x, y in pts]


class Pen:
    def __init__(self):
        self.im = Image.new("RGBA", (SIZE * SS, SIZE * SS), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)
        self.col = (255, 255, 255, 255)

    def line(self, pts, w=1.7, col=None, closed=False):
        col = col or self.col
        w = max(1, int(round(w * SC)))
        pp = P(*pts)
        if closed:
            pp = pp + [pp[0]]
        self.d.line(pp, fill=col, width=w, joint="curve")
        r = w / 2.0
        for x, y in pp:
            self.d.ellipse([x - r, y - r, x + r, y + r], fill=col)

    def poly(self, pts, col=None):
        self.d.polygon(P(*pts), fill=col or self.col)

    def circle(self, cx, cy, r, w=1.7, fill=False, col=None):
        col = col or self.col
        box = [(cx - r) * SC, (cy - r) * SC, (cx + r) * SC, (cy + r) * SC]
        if fill:
            self.d.ellipse(box, fill=col)
        else:
            self.d.ellipse(box, outline=col, width=max(1, int(round(w * SC))))

    def rect(self, x0, y0, x1, y1, w=1.7, r=1.6, fill=False, col=None):
        col = col or self.col
        box = [x0 * SC, y0 * SC, x1 * SC, y1 * SC]
        if fill:
            self.d.rounded_rectangle(box, radius=r * SC, fill=col)
        else:
            self.d.rounded_rectangle(box, radius=r * SC, outline=col, width=max(1, int(round(w * SC))))

    def arc(self, cx, cy, r, a0, a1, w=1.7, col=None):
        col = col or self.col
        box = [(cx - r) * SC, (cy - r) * SC, (cx + r) * SC, (cy + r) * SC]
        self.d.arc(box, a0, a1, fill=col, width=max(1, int(round(w * SC))))

    def dot(self, cx, cy, r, col=None):
        self.circle(cx, cy, r, fill=True, col=col)

    def save(self, name):
        im = self.im.resize((SIZE, SIZE), Image.LANCZOS)
        im.save(os.path.join(OUT, name + ".png"))


def icon_jet(p):
    pts = [(21, 12), (15, 10.4), (11.6, 4), (9.6, 4), (10.8, 10.4), (5, 9.4), (3.6, 7.4), (2.2, 7.4),
           (3, 12), (2.2, 16.6), (3.6, 16.6), (5, 14.6), (10.8, 13.6), (9.6, 20), (11.6, 20), (15, 13.6)]
    p.line(pts, 1.6, closed=True)


def icon_missile(p):
    # راکت عمودی
    p.poly([(12, 2.2), (14.6, 8.2), (14.6, 15.8), (12, 15.8), (9.4, 15.8), (9.4, 8.2)])
    p.poly([(9.4, 15.6), (5.2, 20.6), (5.2, 16.4), (9.4, 13.8)])
    p.poly([(14.6, 15.6), (18.8, 20.6), (18.8, 16.4), (14.6, 13.8)])
    p.poly([(11.2, 15.8), (12.8, 15.8), (12, 21.4)])
    p.line([(7.8, 19.6), (7.8, 21.2)], 1.6)
    p.line([(16.2, 19.6), (16.2, 21.2)], 1.6)


def icon_mine(p):
    p.circle(12, 13.4, 5.4, 1.6)
    for ang, ln in [(-90, 3.4), (0, 3.0), (180, 3.0), (45, 2.8), (135, 2.8), (25, 2.6), (155, 2.6)]:
        a = math.radians(ang)
        x0, y0 = 12 + math.cos(a) * 5.6, 13.4 + math.sin(a) * 5.6
        x1, y1 = 12 + math.cos(a) * (5.6 + ln), 13.4 + math.sin(a) * (5.6 + ln)
        p.line([(x0, y0), (x1, y1)], 1.7)
    p.dot(12, 13.4, 1.3)


def icon_grid(p):
    for (x0, y0) in [(4, 4), (13.2, 4), (4, 13.2), (13.2, 13.2)]:
        p.rect(x0, y0, x0 + 6.8, y0 + 6.8, 1.7, 1.7)


def icon_coin(p):
    p.circle(12, 12, 8.6, 1.7)
    star = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        r = 4.9 if i % 2 == 0 else 2.2
        star.append((12 + math.cos(a) * r, 12 + math.sin(a) * r))
    p.poly(star)


def icon_gem(p):
    p.line([(7, 4.8), (17, 4.8), (21, 9.8), (12, 19.8), (3, 9.8)], 1.6, closed=True)
    p.line([(3, 9.8), (21, 9.8)], 1.2)
    p.line([(9.4, 4.8), (8, 9.8), (12, 19.4), (16, 9.8), (14.6, 4.8)], 1.1)


def icon_user(p):
    p.circle(12, 8.4, 3.8, 1.7)
    p.arc(12, 25.2, 9.6, 208, 332, 1.7)


def icon_sliders(p):
    for y, kx in [(7, 15), (12, 9), (17, 14)]:
        p.line([(4, y), (kx - 2.3, y)], 1.7)
        p.line([(kx + 2.3, y), (20, y)], 1.7)
        p.circle(kx, y, 2.2, 1.7)


def icon_info(p):
    p.circle(12, 12, 8.8, 1.7)
    p.dot(12, 7.6, 1.25)
    p.line([(12, 10.9), (12, 16.6)], 1.8)


def icon_play(p):
    p.circle(12, 12, 8.6, 1.6)
    p.circle(12, 12, 7.4, 1.2)
    p.poly([(10, 8.3), (15.6, 12), (10, 15.7)])
    p.dot(12, 1.9, 0.9)
    p.dot(12, 22.1, 0.9)
    p.dot(1.9, 12, 0.9)
    p.dot(22.1, 12, 0.9)


def icon_target(p):
    p.circle(12, 12, 6.6, 1.7)
    p.circle(12, 12, 2.0, 1.5)
    p.line([(12, 2.2), (12, 5.4)], 1.7)
    p.line([(12, 18.6), (12, 21.8)], 1.7)
    p.line([(2.2, 12), (5.4, 12)], 1.7)
    p.line([(18.6, 12), (21.8, 12)], 1.7)


def icon_check(p):
    p.line([(4.8, 12.6), (9.8, 17.6), (19.2, 7)], 2.3)


def icon_chevron_right(p):
    p.line([(9, 5), (16, 12), (9, 19)], 2.3)


def icon_chevron_left(p):
    p.line([(15, 5), (8, 12), (15, 19)], 2.3)


def icon_close(p):
    p.line([(6, 6), (18, 18)], 2.2)
    p.line([(18, 6), (6, 18)], 2.2)


def icon_sound_on(p):
    p.poly([(3.4, 9.4), (7, 9.4), (11.6, 5.4), (11.6, 18.6), (7, 14.6), (3.4, 14.6)])
    p.arc(11.6, 12, 4.0, -52, 52, 1.7)
    p.arc(11.6, 12, 7.6, -50, 50, 1.7)


def icon_sound_off(p):
    p.poly([(3.4, 9.4), (7, 9.4), (11.6, 5.4), (11.6, 18.6), (7, 14.6), (3.4, 14.6)])
    p.line([(15.2, 9.4), (20.6, 14.8)], 1.9)
    p.line([(20.6, 9.4), (15.2, 14.8)], 1.9)


def icon_reset(p):
    p.arc(12, 12.6, 7.2, -70, 230, 1.8)
    p.line([(12.6, 2.8), (16.2, 5.5), (12.4, 8.2)], 1.8)


def icon_radar(p):
    p.circle(12, 12, 8.8, 1.5)
    p.circle(12, 12, 4.6, 1.2)
    p.line([(12, 12), (18.2, 5.8)], 1.8)
    p.dot(15.4, 12.8, 1.25)
    p.dot(8.8, 9.2, 1.1)


def icon_vibrate(p):
    p.rect(8.6, 4.2, 15.4, 19.8, 1.6, 2.0)
    p.line([(4.2, 9.4), (5.8, 10.6), (4.2, 12), (5.8, 13.4), (4.2, 14.6)], 1.5)
    p.line([(19.8, 9.4), (18.2, 10.6), (19.8, 12), (18.2, 13.4), (19.8, 14.6)], 1.5)


def icon_quality(p):
    p.rect(3.4, 4.6, 20.6, 15.2, 1.7, 2.0)
    p.line([(9, 19.6), (15, 19.6)], 1.8)
    p.line([(12, 15.2), (12, 19.6)], 1.8)
    p.arc(12, 10.6, 2.4, 180, 360, 1.5)
    p.line([(9.4, 12.4), (14.6, 12.4)], 1.5)


def icon_crest(p):
    # سپر + جت داخلی
    p.line([(12, 2.2), (19.6, 4.7), (19.6, 11.4), (18.2, 15.6), (15.4, 18.9), (12, 21.4), (8.6, 18.9), (5.8, 15.6), (4.4, 11.4), (4.4, 4.7)], 1.5, closed=True)
    p.poly([(12, 6.6), (13, 10.2), (13, 12.2), (17.2, 14.8), (17.2, 16.1), (13, 14.7), (12.6, 17.2), (14.2, 18.2), (14.2, 19), (12, 18.2), (9.8, 19), (9.8, 18.2), (11.4, 17.2), (11, 14.7), (6.8, 16.1), (6.8, 14.8), (11, 12.2), (11, 10.2)])


def icon_wrench(p):
    p.line([(14.4, 4.4), (19.6, 9.6)], 2.2)
    p.line([(9.6, 9.2), (5.2, 13.6), (10.4, 18.8), (14.8, 14.4)], 1.9)
    p.circle(16.4, 7.6, 3.4, 1.9)
    p.circle(8.6, 15.8, 2.4, 1.5)


def icon_arrow_go(p):
    # فلش «ادامه» در چیدمان راست‌به‌چپ
    p.line([(14.5, 5.5), (8, 12), (14.5, 18.5)], 2.2)


ICONS = {
    "jet": icon_jet, "missile": icon_missile, "mine": icon_mine, "grid": icon_grid, "coin": icon_coin,
    "gem": icon_gem, "user": icon_user, "sliders": icon_sliders, "info": icon_info, "play": icon_play,
    "target": icon_target, "check": icon_check, "chevron_right": icon_chevron_right, "chevron_left": icon_chevron_left,
    "close": icon_close, "sound_on": icon_sound_on, "sound_off": icon_sound_off, "reset": icon_reset,
    "radar": icon_radar, "vibrate": icon_vibrate, "quality": icon_quality, "crest": icon_crest,
    "wrench": icon_wrench, "arrow_go": icon_arrow_go,
}

if __name__ == "__main__":
    for name, fn in ICONS.items():
        pen = Pen()
        fn(pen)
        pen.save(name)
    print("icons:", len(ICONS), "->", OUT)
