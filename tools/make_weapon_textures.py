#!/usr/bin/env python3
"""Decal/label textures used by the weapon models (flag, unit stencils)."""
import math
import os
import sys

from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "godot", "raw", "weapons", "tex")
FONT = os.path.join(os.path.dirname(__file__), "..", "godot", "raw", "fonts", "Vazirmatn-Bold.ttf")
os.makedirs(OUT, exist_ok=True)


def flag():
    w, h = 180, 120
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w, h / 3], fill="#1f9a55")
    d.rectangle([0, h / 3, w, 2 * h / 3], fill="#f4f4ef")
    d.rectangle([0, 2 * h / 3, w, h], fill="#d52b38")
    # emblem: ring + 4 petals + centre dot
    d.ellipse([w / 2 - 13, h / 2 - 13, w / 2 + 13, h / 2 + 13], outline="#c8202e", width=4)
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        cx = w / 2 + math.cos(a) * 7
        cy = h / 2 + math.sin(a) * 7
        # small ellipse tangent to the ring
        e = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        ed = ImageDraw.Draw(e)
        ed.ellipse([cx - 4.5, cy - 2.2, cx + 4.5, cy + 2.2], fill="#c8202e")
        e = e.rotate(-math.degrees(a), center=(cx, cy), resample=Image.BICUBIC)
        im.alpha_composite(e)
    d = ImageDraw.Draw(im)
    d.ellipse([w / 2 - 3, h / 2 - 3, w / 2 + 3, h / 2 + 3], fill="#c8202e")
    for x in range(2, w - 1, 5):
        if abs(x - w / 2) > 26:
            d.rectangle([x, h / 3 + 3, x + 1, h / 3 + 3], fill=(200, 32, 46, 140))
            d.rectangle([x, 2 * h / 3 - 4, x + 1, 2 * h / 3 - 4], fill=(200, 32, 46, 140))
    im.save(os.path.join(OUT, "flag.png"))


def plate(text, color):
    w, h = 512, 192
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    rgb = tuple(int(color[i:i + 2], 16) for i in (1, 3, 5))
    d.rounded_rectangle([10, 10, w - 10, h - 10], radius=10, outline=rgb + (255,), width=7)
    font = ImageFont.truetype(FONT, 96)
    try:
        d.text((w / 2, h / 2 + 4), text, font=font, fill=rgb + (255,), anchor="mm", stroke_width=2, stroke_fill=rgb + (255,))
    except Exception as exc:  # pragma: no cover
        print("text error", exc)
    im.save(os.path.join(OUT, "plate_" + text.replace("-", "_") + ".png"))


if __name__ == "__main__":
    flag()
    plate("YM-III", "#e8dfbd")
    plate("MAHAM-1", "#e8dfbd")
    plate("MAHAM-2", "#d8d2ad")
    plate("MAHAM-3", "#e8dfbd")
    plate("SADAF-02", "#e4dbb8")
    print("textures in", OUT, sorted(os.listdir(OUT)))
