#!/usr/bin/env python3
"""Split assets/hero-jet.(png|jpg) into two aligned RGBA cut-out layers for the menu:
   - assets/hero-jet-body.png : the jet alone (missile area removed, black backdrop keyed out)
   - assets/hero-missile.png   : only the missile that floats above the jet
The uploaded source sits on pure black. Instead of relying on blend modes (which tint the
aircraft with the background and wash its colours out), the black backdrop is keyed out
with a transparent alpha channel while every visible pixel keeps its exact original RGB
value. The original uploaded file is left untouched.
Run after uploading a new hero-jet image whose missile sits in the upper-right on black.
"""
from pathlib import Path
from PIL import Image
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'assets'
# Region of the missile inside the 1672x941 hero image (generous margins, no jet pixels inside).
MISSILE_BOX = (820, 40, 1640, 345)  # left, top, right(excl), bottom(excl)
# Pixels at or below this value (max of R,G,B) count as black backdrop / compression noise.
BLACK_MAX = 3
# Tiny opaque islands (noise specks) smaller than this many pixels are dropped.
MIN_PIXELS = 40


def find_hero():
    for ext in ('png', 'jpg', 'webp'):
        p = ASSETS / f'hero-jet.{ext}'
        if p.exists():
            return p
    raise SystemExit('no hero-jet image found in assets/')


def foreground_mask(arr):
    """Opaque mask of everything that is not part of the black backdrop.

    Background = near-black pixels connected to the image border. Dark pixels enclosed by
    the aircraft (tyres, canopy shadow, panel gaps) stay opaque, so the jet keeps its full
    original colours.
    """
    maxc = arr.max(axis=2)
    near_black = maxc <= BLACK_MAX
    try:
        from scipy import ndimage
        lab, _ = ndimage.label(near_black)
        border = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
        border = border[border > 0]
        bg = np.isin(lab, border)
        fg = ~bg
        flab, count = ndimage.label(fg)
        sizes = np.bincount(flab.ravel())
        keep = sizes >= MIN_PIXELS
        keep[0] = False
        return keep[flab], count
    except Exception:
        # Fallback without scipy: plain luminance key (slightly stricter threshold).
        return maxc > 8, 0


def main():
    src = find_hero()
    im = Image.open(src).convert('RGB')
    w, h = im.size
    arr = np.asarray(im).copy()
    x0, y0, x1, y1 = MISSILE_BOX
    x1 = min(x1, w)
    y1 = min(y1, h)

    fg, _ = foreground_mask(arr)
    in_box = np.zeros_like(fg)
    in_box[y0:y1, x0:x1] = True
    missile_mask = fg & in_box
    body_mask = fg & ~in_box

    def write_layer(mask, name):
        rgba = np.zeros((h, w, 4), dtype=np.uint8)
        rgba[..., :3] = np.where(mask[..., None], arr, 0)
        rgba[..., 3] = mask.astype(np.uint8) * 255
        out = ASSETS / name
        Image.fromarray(rgba, 'RGBA').save(out, optimize=True)
        return out.stat().st_size

    body_bytes = write_layer(body_mask, 'hero-jet-body.png')
    missile_bytes = write_layer(missile_mask, 'hero-missile.png')
    print(f'{src.name} {w}x{h} -> hero-jet-body.png ({body_bytes} B, {int(body_mask.sum())} px) '
          f'+ hero-missile.png ({missile_bytes} B, {int(missile_mask.sum())} px), RGBA cut-out, '
          f'original colours kept (box {x0},{y0}..{x1},{y1})')


if __name__ == '__main__':
    main()
