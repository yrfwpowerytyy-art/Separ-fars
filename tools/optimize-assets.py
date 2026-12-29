#!/usr/bin/env python3
"""WebP optimisation for «سپرِ پارس» assets.

Reads the uploaded slot images listed in assets/manifest.json plus the split-hero
layers and the 15 armory weapon renders, and writes *derived* WebP copies into
separate opt/ folders. Source files are never modified or deleted.

Outputs:
  assets/opt/<slot>.webp              full-size backdrop / plain jet (max 1920w)
  assets/opt/hero-jet-body.webp       split hero jet body (RGBA kept)
  assets/opt/hero-missile.webp        split missile layer (RGBA kept)
  assets/weapons/opt/<id>-render.webp        640x400 weapon render
  assets/weapons/opt/thumbs/<id>-render.webp 240x150 strip thumbnail

Freshness: an output is skipped when it already exists and is at least as new
as its source (mtime). Use --force to rebuild everything.
The server also exposes opt URLs only when the derived file is newer than its
source, so a stale opt can never shadow a fresh upload.
"""
import json
import os
import sys
import tempfile

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, 'assets')
OPT = os.path.join(ASSETS, 'opt')
WEAPONS = os.path.join(ASSETS, 'weapons')
WEAPONS_OPT = os.path.join(WEAPONS, 'opt')
THUMBS_OPT = os.path.join(WEAPONS_OPT, 'thumbs')

SLOTS = ('menu-bg', 'hero-jet', 'shop-bg')
SLOT_MAX_W = 1920
SLOT_QUALITY = 80
LAYERS = ('hero-jet-body', 'hero-missile')
LAYER_QUALITY = 86
WEAPON_SIZE = (640, 400)
WEAPON_QUALITY = 78
THUMB_SIZE = (240, 150)
THUMB_QUALITY = 70

FORCE = '--force' in sys.argv[1:]


def fresh(out, src):
    if FORCE or not os.path.isfile(out):
        return False
    try:
        return os.path.getmtime(out) + 0.002 >= os.path.getmtime(src)
    except OSError:
        return False


def save_webp(im, out, quality, method=4):
    """Atomic WebP write (temp file in the same folder, then rename)."""
    os.makedirs(os.path.dirname(out), exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix='.opt-', suffix='.webp', dir=os.path.dirname(out))
    os.close(fd)
    try:
        im.save(tmp, 'WEBP', quality=quality, method=method)
        os.replace(tmp, out)
    finally:
        if os.path.exists(tmp):
            try:
                os.remove(tmp)
            except OSError:
                pass


def fit_width(im, max_w):
    w, h = im.size
    if w <= max_w:
        return im
    nh = max(1, round(h * max_w / w))
    return im.resize((max_w, nh), Image.LANCZOS)


def process_slot(slot, file_name):
    src = os.path.join(ASSETS, file_name)
    if not os.path.isfile(src):
        return None
    out = os.path.join(OPT, slot + '.webp')
    if fresh(out, src):
        return ('skip', slot, out)
    with Image.open(src) as im:
        im = im.convert('RGB')
        im = fit_width(im, SLOT_MAX_W)
        save_webp(im, out, SLOT_QUALITY)
    return ('write', slot, out)


def process_layer(name):
    src = os.path.join(ASSETS, name + '.png')
    if not os.path.isfile(src):
        return None
    out = os.path.join(OPT, name + '.webp')
    if fresh(out, src):
        return ('skip', name, out)
    with Image.open(src) as im:
        im = im.convert('RGBA')
        save_webp(im, out, LAYER_QUALITY, method=5)
    return ('write', name, out)


def process_weapons():
    if not os.path.isdir(WEAPONS):
        return []
    done = []
    for f in sorted(os.listdir(WEAPONS)):
        if not (f.endswith('-render.jpg') or f.endswith('-render.png') or f.endswith('-render.webp')):
            continue
        src = os.path.join(WEAPONS, f)
        base = f.rsplit('.', 1)[0]
        out = os.path.join(WEAPONS_OPT, base + '.webp')
        thumb = os.path.join(THUMBS_OPT, base + '.webp')
        if fresh(out, src) and fresh(thumb, src):
            done.append(('skip', base))
            continue
        with Image.open(src) as im:
            im = im.convert('RGB')
            if im.size != WEAPON_SIZE:
                im = im.resize(WEAPON_SIZE, Image.LANCZOS)
            if not fresh(out, src):
                save_webp(im, out, WEAPON_QUALITY)
            if not fresh(thumb, src):
                save_webp(im.resize(THUMB_SIZE, Image.LANCZOS), thumb, THUMB_QUALITY)
        done.append(('write', base))
    return done


def main():
    os.makedirs(OPT, exist_ok=True)
    os.makedirs(WEAPONS_OPT, exist_ok=True)
    os.makedirs(THUMBS_OPT, exist_ok=True)

    # Slot files come from manifest.json (the source of truth for uploads).
    manifest = {}
    mf = os.path.join(ASSETS, 'manifest.json')
    try:
        with open(mf, 'r', encoding='utf-8') as f:
            manifest = json.load(f) or {}
    except Exception:
        manifest = {}

    report = []
    for slot in SLOTS:
        m = manifest.get(slot)
        if not isinstance(m, dict) or not isinstance(m.get('file'), str):
            continue
        if not m['file'].startswith(slot + '.') or '/' in m['file'] or '..' in m['file']:
            continue
        r = process_slot(slot, m['file'])
        if r:
            report.append(r)

    for layer in LAYERS:
        r = process_layer(layer)
        if r:
            report.append(r)

    weapons = process_weapons()

    for action, name, out in report:
        try:
            a = os.path.getsize(out)
        except OSError:
            a = 0
        print(f'[opt] {action:5s} {name:16s} {a/1024:.0f} KB')
    written = sum(1 for a, _ in weapons if a == 'write')
    print(f'[opt] weapons: {written} written, {len(weapons) - written} up to date')


if __name__ == '__main__':
    main()
