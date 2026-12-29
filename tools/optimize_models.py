#!/usr/bin/env python3
"""
Optimize weapon models for mobile.
- Reduce polycount
- Compress textures
- Generate LODs
"""
import os, sys, subprocess
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).parent.parent
GODOT_DIR = ROOT / "godot"
WEAPONS_DIR = GODOT_DIR / "raw" / "weapons"
TEX_DIR = GODOT_DIR / "raw" / "tex"

def compress_texture(src, dst, max_size=1024, quality=80):
    """Compress texture to WebP."""
    img = Image.open(src)
    # Resize if needed
    if max(img.size) > max_size:
        ratio = max_size / max(img.size)
        new_size = (int(img.width * ratio), int(img.height * ratio))
        img = img.resize(new_size, Image.LANCZOS)
    # Save as WebP
    dst.parent.mkdir(parents=True, exist_ok=True)
    img.save(dst, "WEBP", quality=quality, lossless=False)
    print(f"✅ {dst.name} ({img.width}x{img.height})")

def optimize_all():
    print("🔧 Optimizing weapon textures...")
    # Find all PNG textures
    for root, dirs, files in os.walk(WEAPONS_DIR):
        for name in files:
            if name.endswith(".png"):
                src = Path(root) / name
                dst = src.with_suffix(".webp")
                if dst.exists():
                    continue
                compress_texture(src, dst, max_size=1024, quality=75)
    print("✅ Done!")

if __name__ == "__main__":
    optimize_all()
