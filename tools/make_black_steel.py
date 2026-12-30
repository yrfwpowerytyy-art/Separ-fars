#!/usr/bin/env python3
"""Build the game's signature «black scratched steel» PBR material.

Base maps come from Poly Haven's CC0 `blue_metal_plate` texture (painted steel
with natural scuffs and panel seams). We re-tint the paint to a deep natural
black and add procedural fine scratches, gouges and chipped patches that expose
bare iron/steel underneath.

Outputs (into godot/raw/materials/black_steel/):
  albedo.png  - sRGB base colour
  normal.png  - OpenGL normal map (base normal + scratch grooves)
  orm.png     - R: AO, G: roughness, B: metallic (for StandardMaterial3D channels)

Usage: python3 tools/make_black_steel.py
"""
import io
import math
import os
import random
import sys

import numpy as np
import requests
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "godot", "raw", "materials", "black_steel")
CACHE = os.path.join(ROOT, "assets", "polyhaven", "blue_metal_plate_1k")
ASSET = "blue_metal_plate"
SIZE = 1024
SS = 2  # supersampling for crisp antialiased scratches

MAPS = {"Diffuse": "diff", "Rough": "rough", "AO": "ao", "nor_gl": "nor_gl", "Displacement": "disp"}


def fetch_maps():
    os.makedirs(CACHE, exist_ok=True)
    if all(os.path.exists(os.path.join(CACHE, f"{n}.jpg")) for n in MAPS.values()):
        return
    info = requests.get(f"https://api.polyhaven.com/files/{ASSET}", timeout=30,
                        headers={"User-Agent": "SeparPars/0.7 (game asset build)"}).json()
    for key, name in MAPS.items():
        url = info[key]["1k"]["jpg"]["url"]
        data = requests.get(url, timeout=90, headers={"User-Agent": "SeparPars/0.7"}).content
        with open(os.path.join(CACHE, f"{name}.jpg"), "wb") as f:
            f.write(data)
        print("downloaded", name, len(data))


def load_map(name, mode):
    return Image.open(os.path.join(CACHE, f"{name}.jpg")).convert(mode).resize((SIZE, SIZE), Image.LANCZOS)


def scratch_layer():
    """Return float32 mask (SIZE x SIZE, 0..1) of scratches / gouges / chips, wrapped."""
    rng = random.Random(7319)
    W = SIZE * SS
    img = Image.new("L", (W, W), 0)
    d = ImageDraw.Draw(img)

    def wrapped_line(p0, p1, width, level):
        # wrap by drawing translated copies when close to an edge
        x0, y0 = p0
        x1, y1 = p1
        for ox in (-W, 0, W):
            if min(x0, x1) + ox > W + 8 or max(x0, x1) + ox < -8:
                continue
            for oy in (-W, 0, W):
                if min(y0, y1) + oy > W + 8 or max(y0, y1) + oy < -8:
                    continue
                d.line([(x0 + ox, y0 + oy), (x1 + ox, y1 + oy)], fill=level, width=width)

    def wrapped_poly(pts, level):
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        for ox in (-W, 0, W):
            if max(xs) + ox < -8 or min(xs) + ox > W + 8:
                continue
            for oy in (-W, 0, W):
                if max(ys) + oy < -8 or min(ys) + oy > W + 8:
                    continue
                d.polygon([(x + ox, y + oy) for x, y in pts], fill=level)

    # --- chipped / worn patches (clusters of small irregular flakes) ---
    for _ in range(34):
        cx, cy = rng.uniform(0, W), rng.uniform(0, W)
        n = rng.randint(2, 7)
        base = rng.uniform(0.35, 0.85)
        for _ in range(n):
            px = cx + rng.gauss(0, 16 * SS)
            py = cy + rng.gauss(0, 9 * SS)
            r = rng.uniform(1.6, 5.2) * SS
            k = rng.randint(5, 9)
            pts = []
            for i in range(k):
                a = i / k * math.tau + rng.uniform(-0.25, 0.25)
                rr = r * rng.uniform(0.45, 1.15)
                pts.append((px + math.cos(a) * rr * 1.5, py + math.sin(a) * rr * 0.8))
            wrapped_poly(pts, int(255 * base * rng.uniform(0.7, 1.0)))

    # --- scratch clusters: groups of fine parallel-ish lines ---
    clusters = rng.randint(16, 22)
    for _ in range(clusters):
        cx, cy = rng.uniform(0, W), rng.uniform(0, W)
        ang = rng.gauss(0.0, 0.35) + rng.choice([0.0, 0.35, -0.35, math.pi / 2]) * rng.random()
        cnt = rng.randint(5, 13)
        spread = rng.uniform(8, 30) * SS
        for _ in range(cnt):
            ox = rng.gauss(0, spread)
            oy = rng.gauss(0, spread * 0.45)
            length = rng.uniform(20, 190) * SS * (0.5 + rng.random())
            x0 = cx + ox - math.cos(ang) * length * 0.5
            y0 = cy + oy - math.sin(ang) * length * 0.5
            # slightly bent two-segment scratch
            bend = rng.gauss(0, 0.04) * length
            xm = (x0 + cx + ox + math.cos(ang) * length * 0.5) * 0.5 - math.sin(ang) * bend
            ym = (y0 + cy + oy + math.sin(ang) * length * 0.5) * 0.5 + math.cos(ang) * bend
            x1 = cx + ox + math.cos(ang) * length * 0.5
            y1 = cy + oy + math.sin(ang) * length * 0.5
            width = rng.choice([1, 1, 1, 2, 2, 3]) * SS
            level = int(255 * rng.uniform(0.28, 0.85))
            wrapped_line((x0, y0), (xm, ym), width, level)
            wrapped_line((xm, ym), (x1, y1), width, level)

    # --- random single fine scratches across the whole surface ---
    for _ in range(95):
        cx, cy = rng.uniform(0, W), rng.uniform(0, W)
        ang = rng.uniform(0, math.tau)
        length = rng.uniform(15, 160) * SS * (0.4 + rng.random())
        if rng.random() < 0.3:
            ang = rng.gauss(0.0, 0.12) if rng.random() < 0.5 else math.pi / 2 + rng.gauss(0.0, 0.12)
        x1 = cx + math.cos(ang) * length
        y1 = cy + math.sin(ang) * length
        wrapped_line((cx, cy), (x1, y1), rng.choice([1, 1, 2]) * SS, int(255 * rng.uniform(0.2, 0.65)))

    # --- heavier gouges with bright core ---
    for _ in range(16):
        cx, cy = rng.uniform(0, W), rng.uniform(0, W)
        ang = rng.uniform(0, math.tau)
        length = rng.uniform(30, 110) * SS
        x1 = cx + math.cos(ang) * length
        y1 = cy + math.sin(ang) * length
        wrapped_line((cx, cy), (x1, y1), rng.choice([4, 5, 6]) * SS, int(255 * rng.uniform(0.5, 0.85)))
        wrapped_line((cx, cy), (x1, y1), rng.choice([1, 2]) * SS, 255)

    img = img.resize((SIZE, SIZE), Image.LANCZOS)
    return np.asarray(img, dtype=np.float32) / 255.0


def box_blur(a, r):
    img = Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8))
    return np.asarray(img.filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255.0


def main():
    fetch_maps()
    os.makedirs(OUT, exist_ok=True)

    diff = np.asarray(load_map("diff", "RGB"), dtype=np.float32) / 255.0
    rough = np.asarray(load_map("rough", "L"), dtype=np.float32) / 255.0
    ao = np.asarray(load_map("ao", "L"), dtype=np.float32) / 255.0
    nor = np.asarray(load_map("nor_gl", "RGB"), dtype=np.float32) / 255.0
    disp = np.asarray(load_map("disp", "L"), dtype=np.float32) / 255.0

    # paint pigment variation from the original paint (luminance, softly blurred)
    lum = diff @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    lum_mean = float(lum.mean())
    paint_var = box_blur(lum / max(lum_mean, 1e-4), 1.2)
    paint_var = np.clip(paint_var, 0.55, 1.45)
    paint_rough = box_blur(rough, 0.8)

    mask = scratch_layer()
    # slight soft falloff around scratches (burnished paint edge)
    halo = box_blur(mask, 1.6)
    # add wear coming from the original texture's own light scratches (diffuse highlights) and AO creases
    src_wear = np.clip((lum - box_blur(lum, 4.0)) * 3.5, 0.0, 0.35)
    wear = np.clip(mask + src_wear * (0.4 + 0.6 * (1.0 - ao)), 0.0, 1.0)
    # chipped patches: use raw mask for sharp steel, halo adds a raised paint lip
    steel_mix = np.clip(wear + halo * 0.14, 0.0, 1.0)

    # --- albedo ---
    # deep natural black paint, subtle cool/neutral variation
    paint = np.array([0.082, 0.089, 0.098], dtype=np.float32)
    var = (paint_var - 1.0) * 0.30 + 1.0
    paint_col = paint[None, None, :] * var[..., None]
    # darken recesses slightly from AO
    paint_col *= (0.72 + 0.28 * ao)[..., None]
    # bare iron/steel revealed in scratches: cool grey with warm tinge and micro variation
    steel_base = np.array([0.58, 0.585, 0.60], dtype=np.float32)
    micro = 0.80 + 0.35 * np.clip((lum / max(lum_mean, 1e-4) - 0.5), -0.4, 0.6)
    steel_col = steel_base[None, None, :] * micro[..., None] * (0.82 + 0.18 * ao)[..., None]
    # slight dark oxide rim just around exposed metal
    rim = np.clip(halo - mask, 0.0, 1.0)
    albedo = paint_col * (1.0 - steel_mix[..., None]) + steel_col * steel_mix[..., None]
    albedo *= (1.0 - rim[..., None] * 0.35)

    # --- ORM ---
    # paint: slightly glossy (low roughness ~0.30) with natural blotches from source rough
    rough_paint = 0.27 + (paint_rough - float(paint_rough.mean())) * 0.22 + (1.0 - ao) * 0.06
    rough_steel = 0.46 + (paint_rough - float(paint_rough.mean())) * 0.30
    rough_out = np.clip(rough_paint * (1.0 - steel_mix) + rough_steel * steel_mix + halo * 0.06, 0.12, 0.95)
    metal_out = np.clip(0.03 + steel_mix * 0.92, 0.0, 1.0)
    ao_out = np.clip(0.55 + ao * 0.45, 0.0, 1.0)
    orm = np.stack([ao_out, rough_out, metal_out], axis=-1)

    # --- normal map: base normal + grooves for scratches (height = -wear) ---
    height = -box_blur(wear, 0.7) * 0.9 - src_wear * 0.4
    gy, gx = np.gradient(height)
    strength = 7.0
    nx = (nor[..., 0] - 0.5) * 2.0
    ny = (nor[..., 1] - 0.5) * 2.0
    nz = (nor[..., 2] - 0.5) * 2.0
    # scratch normal (OpenGL: +Y points up in image, image y grows down)
    sx = -gx * strength
    sy = gy * strength
    nx2 = nx + sx
    ny2 = ny + sy
    nz2 = nz
    ln = np.sqrt(nx2 * nx2 + ny2 * ny2 + nz2 * nz2) + 1e-6
    normal = np.stack([nx2 / ln, ny2 / ln, nz2 / ln], axis=-1) * 0.5 + 0.5

    def save_rgb(arr, name):
        a = np.clip(arr * 255.0 + 0.5, 0, 255).astype(np.uint8)
        Image.fromarray(a, "RGB").save(os.path.join(OUT, name), optimize=True)
        print("wrote", name, os.path.getsize(os.path.join(OUT, name)) // 1024, "KB")

    save_rgb(albedo, "albedo.png")
    save_rgb(normal, "normal.png")
    save_rgb(orm, "orm.png")

    # preview strip (albedo | normal | roughness | metallic | AO) for quick inspection
    prev = np.concatenate([albedo, normal, np.repeat(rough_out[..., None], 3, 2),
                           np.repeat(metal_out[..., None], 3, 2), np.repeat(ao_out[..., None], 3, 2)], axis=1)
    pim = Image.fromarray(np.clip(prev * 255, 0, 255).astype(np.uint8), "RGB")
    pim.save(os.path.join(OUT, "_preview.jpg"), quality=88)
    print("saved preview", pim.size, "coverage", round(float((steel_mix > 0.1).mean()) * 100, 1), "%")


if __name__ == "__main__":
    main()
