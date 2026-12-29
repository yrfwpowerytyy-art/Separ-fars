#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
prep-hangar-textures.py — آماده‌سازی شش بافت PNG کاربر برای آشیانهٔ سه‌بعدی

ورودی: آرشیو ZIP کاربر (`separ_pers_hangar_textures.zip`) که در
`assets/files/` ذخیره شده، یا یک پوشه شامل همان شش PNG.
خروجی: `assets/hangar/tex/*.webp` — فقط به‌عنوان نقشهٔ Base Color در GLB.

قواعد:
  * بافت‌ها فقط Base Color اند؛ هیچ normal/roughness ساخته نمی‌شود.
  * هیچ‌کدام واقعاً seamless نیستند؛ پس هرگز خام tile نمی‌شوند:
      - سه بافت کف/سطح (بتن، ورق آج‌دار، نوار خطر) به‌صورت آینه‌ای ۲×۲
        به ۱۰۲۴×۱۰۲۴ می‌روند تا لبه‌ها بدون درز تکرار شوند
        (panels بزرگ‌تر از یک بافت، در UV به همین تصویر آینه‌ای نگاشت می‌شوند).
      - سه بافت دیگر (دیوار، فلز، پنل زیتونی) بافت محدود ۵۱۲×۵۱۲ می‌مانند
        و در Blender فقط روی قاب‌های محدود UV می‌شوند.

اجرا:
  python3 tools/prep-hangar-textures.py \
      --zip assets/files/f-my2nhkae-1c7bef.bin \
      --out assets/hangar/tex

نیازمند: Python 3 + Pillow (PIL) با پشتیبانی WebP.
اگر خروجی از قبل باشد، بدون `--force` دست نمی‌خورد.
"""
import argparse
import io
import os
import sys
import zipfile

try:
    from PIL import Image, ImageOps
except ImportError:  # pragma: no cover
    sys.exit("Pillow لازم است: pip install pillow")


# (نام خروجی، نام فایل در ZIP، آینه‌ای ۲×۲؟، کیفیت WebP)
# کیفیت‌ها همان مقادیر تولیدشدهٔ فعلی assets/hangar/tex را بازتولید می‌کنند.
SPECS = [
    ("floor_tile",   "01_concrete_floor.png",         True,  82),
    ("wall_bay",     "02_industrial_wall.png",        False, 84),
    ("diamond_tile", "03_diamond_plate_steel.png",    True,  80),
    ("hazard_tile",  "04_hazard_stripes.png",         True,  80),
    ("metal_plate",  "05_brushed_metal.png",          False, 84),
    ("olive_panel",  "06_olive_equipment_panel.png",  False, 84),
]


def load_sources(zip_path, src_dir):
    """برگرداندن دیکشنری {نام فایل: bytes} از ZIP یا پوشه."""
    out = {}
    if zip_path and os.path.isfile(zip_path):
        with zipfile.ZipFile(zip_path) as z:
            for name in z.namelist():
                base = os.path.basename(name)
                if base.lower().endswith(".png") and not name.startswith("__MACOSX"):
                    out[base] = z.read(name)
    if src_dir and os.path.isdir(src_dir):
        for name in os.listdir(src_dir):
            if name.lower().endswith(".png"):
                with open(os.path.join(src_dir, name), "rb") as fh:
                    out[name] = fh.read()
    return out


def mirror_2x2(im):
    """کاشی آینه‌ای ۲×۲: لبه‌ها بدون درز تکرار می‌شوند (بدون tile خام)."""
    w, h = im.size
    out = Image.new("RGB", (w * 2, h * 2))
    out.paste(im, (0, 0))
    out.paste(ImageOps.mirror(im), (w, 0))
    out.paste(ImageOps.flip(im), (0, h))
    out.paste(ImageOps.flip(ImageOps.mirror(im)), (w, h))
    return out


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    root = os.path.dirname(here)
    ap = argparse.ArgumentParser(description="آماده‌سازی بافت‌های WebP آشیانه از ZIP کاربر")
    ap.add_argument("--zip", default=os.path.join(root, "assets", "files", "f-my2nhkae-1c7bef.bin"),
                    help="مسیر آرشیو ZIP بافت‌ها (پیش‌فرض: آپلود کاربر در assets/files)")
    ap.add_argument("--src", default="", help="پوشهٔ جایگزین شامل PNGها (اختیاری)")
    ap.add_argument("--out", default=os.path.join(root, "assets", "hangar", "tex"),
                    help="پوشهٔ خروجی WebPها")
    ap.add_argument("--force", action="store_true", help="بازنویسی خروجی‌های موجود")
    args = ap.parse_args()

    sources = load_sources(args.zip, args.src)
    missing = [f for _, f, _, _ in SPECS if f not in sources]
    if missing:
        sys.exit("فایل‌های PNG پیدا نشد: " + ", ".join(missing))

    os.makedirs(args.out, exist_ok=True)
    total = 0
    for name, src, tiled, q in SPECS:
        dst = os.path.join(args.out, name + ".webp")
        if os.path.exists(dst) and not args.force:
            print("skip  %-13s (موجود است؛ برای بازسازی --force)" % (name + ".webp"))
            total += os.path.getsize(dst)
            continue
        im = Image.open(io.BytesIO(sources[src])).convert("RGB")
        if tiled:
            im = mirror_2x2(im)
        im.save(dst, "WEBP", quality=q, method=6)
        size = os.path.getsize(dst)
        total += size
        print("write %-13s %4dx%-4d %7d B  <- %s" % (name + ".webp", im.size[0], im.size[1], size, src))
    print("done: %s (%.2f MB)" % (args.out, total / 1048576.0))


if __name__ == "__main__":
    main()
