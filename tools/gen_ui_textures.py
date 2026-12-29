#!/usr/bin/env python3
"""
Generate scratched metal textures for UI buttons.
Procedural black metal with realistic scratches.
"""
import os, sys, math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import random

ROOT = Path(__file__).parent.parent
UI_DIR = ROOT / "godot" / "raw" / "ui"
BUTTONS_DIR = UI_DIR / "buttons"
MENU_DIR = ROOT / "godot" / "raw" / "menu"

def gen_scratched_metal(w, h, roughness=0.6, scratch_count=200, seed=42):
    """Generate scratched black metal texture."""
    random.seed(seed)
    # Base: dark metal gradient
    img = Image.new("RGB", (w, h))
    draw = ImageDraw.Draw(img)
    # Vertical gradient: dark to slightly lighter
    for y in range(h):
        v = y / h
        col = int(20 + v * 30)
        draw.line([(0, y), (w, y)], fill=(col, col, col))
    # Add noise/grain
    pixels = img.load()
    for y in range(h):
        for x in range(w):
            n = random.gauss(0, 8)
            r, g, b = pixels[x, y]
            pixels[x, y] = (
                int(max(0, min(255, r + n))),
                int(max(0, min(255, g + n))),
                int(max(0, min(255, b + n)))
            )
    # Add scratches: thin bright lines
    for _ in range(scratch_count):
        x0 = random.randint(0, w)
        y0 = random.randint(0, h)
        length = random.randint(10, 80)
        angle = random.uniform(0, math.pi * 2)
        x1 = int(x0 + length * math.cos(angle))
        y1 = int(y0 + length * math.sin(angle))
        width = random.randint(1, 2)
        brightness = random.randint(60, 120)
        draw.line([(x0, y0), (x1, y1)], fill=(brightness, brightness, brightness), width=width)
    # Blur slightly
    img = img.filter(ImageFilter.GaussianBlur(0.5))
    # Add more noise for realism
    pixels = img.load()
    for y in range(h):
        for x in range(w):
            n = random.gauss(0, 5)
            r, g, b = pixels[x, y]
            pixels[x, y] = (
                int(max(0, min(255, r + n))),
                int(max(0, min(255, g + n))),
                int(max(0, min(255, b + n)))
            )
    return img

def gen_button_texture(w, h, seed=42):
    """Generate button texture: scratched metal with bevel."""
    img = gen_scratched_metal(w, h, seed=seed)
    draw = ImageDraw.Draw(img)
    # Bevel: light top-left, dark bottom-right
    draw.line([(0, 0), (w-1, 0)], fill=(80, 80, 80), width=1)
    draw.line([(0, 0), (0, h-1)], fill=(80, 80, 80), width=1)
    draw.line([(0, h-1), (w-1, h-1)], fill=(20, 20, 20), width=1)
    draw.line([(w-1, 0), (w-1, h-1)], fill=(20, 20, 20), width=1)
    return img

def gen_panel_texture(w, h, seed=42):
    """Generate panel texture: scratched metal."""
    return gen_scratched_metal(w, h, seed=seed)

def main():
    print("🎨 Generating UI textures...")
    BUTTONS_DIR.mkdir(parents=True, exist_ok=True)
    # Button states
    for state in ["normal", "hover", "pressed", "disabled"]:
        seed = {"normal": 42, "hover": 13, "pressed": 7, "disabled": 99}[state]
        img = gen_button_texture(256, 64, seed=seed)
        img.save(BUTTONS_DIR / f"button_{state}.png")
        print(f"✅ button_{state}.png")
    # Panel
    img = gen_panel_texture(512, 512, seed=42)
    img.save(UI_DIR / "panel_metal.png")
    print(f"✅ panel_metal.png")
    # Menu background
    MENU_DIR.mkdir(parents=True, exist_ok=True)
    img = gen_scratched_metal(1920, 1080, scratch_count=500, seed=42)
    img.save(MENU_DIR / "menu_bg_metal.png")
    print(f"✅ menu_bg_metal.png")
    print("✅ Done!")

if __name__ == "__main__":
    main()
