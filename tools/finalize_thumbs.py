#!/usr/bin/env python3
"""Downscale rendered thumbnails to 240x150 and add soft glow."""
from PIL import Image, ImageFilter, ImageDraw
import numpy as np
from pathlib import Path

ROOT = Path(__file__).parent.parent
THUMBS_DIR = ROOT / "godot" / "raw" / "ui" / "thumbs"
IDS = ["f14", "mig29", "f4", "su24", "kowsar",
       "fattah", "kheibar", "emad", "sejjil", "soumar",
       "ym3", "maham1", "maham2", "maham3", "sadaf2"]

FINAL_W, FINAL_H = 240, 150

def add_glow_and_downscale(render_path, final_path):
    im = Image.open(render_path).convert("RGBA")
    # Create glow: alpha channel blurred and tinted cyan
    alpha = im.split()[3]
    glow = alpha.filter(ImageFilter.GaussianBlur(12))
    # Tint glow cyan
    glow_colored = Image.new("RGBA", glow.size, (0, 200, 255, 0))
    glow_colored.putalpha(glow)
    # Composite glow behind weapon
    base = Image.new("RGBA", im.size, (0, 0, 0, 0))
    base = Image.alpha_composite(base, glow_colored)
    base = Image.alpha_composite(base, im)
    # Downscale with Lanczos
    final = base.resize((FINAL_W, FINAL_H), Image.LANCZOS)
    final.save(final_path, optimize=True)
    print(f"FINAL {final_path}")

def main():
    for wid in IDS:
        render_path = THUMBS_DIR / f"{wid}_render.png"
        final_path = THUMBS_DIR / f"{wid}.png"
        if not render_path.exists():
            print(f"WARN missing {render_path}")
            continue
        add_glow_and_downscale(str(render_path), str(final_path))

if __name__ == "__main__":
    main()