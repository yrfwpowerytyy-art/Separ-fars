#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ساخت آشیانهٔ سه‌بعدی زرادخانهٔ «سپرِ پارس» با Blender (بدون نیاز به Blender در زمان اجرا)
خروجی: assets/hangar/hangar_environment.glb  (+ فایل منبع .blend و رندرهای پیش‌نمایش)

اجرا:
  blender -b --factory-startup --python tools/build-hangar.py -- \
      --tex /tmp/opencode/hangar_png --out assets/hangar/hangar_environment.glb --render /tmp/opencode

مختصات مدل‌سازی (فضای glTF): X راست، Y بالا، Z به سمت دوربین پیش‌فرض.
کف آشیانه روی y = FLOOR (-1.5) و مدل سلاح در مرکز (0,0,0) شناور است.
"""
import bpy
import math
import os
import sys
import time
from mathutils import Vector

T0 = time.time()
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ---------- args ----------
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default):
    return argv[argv.index(name) + 1] if name in argv else default

TEX_DIR = arg('--tex', '/tmp/opencode/hangar_png')
OUT_GLB = arg('--out', os.path.join(HERE, 'assets/hangar/hangar_environment.glb'))
RENDER_DIR = arg('--render', '')
BLEND_OUT = arg('--blend', os.path.join(HERE, 'assets/hangar/hangar_environment.blend'))

# ---------- dimensions ----------
FLOOR = -1.5
HX, HZ = 11.0, 12.0          # half extents of interior
EAVE = 4.9                   # wall top / eave height
RIDGE = 6.55                 # roof ridge height
BAY_BOT = FLOOR + 0.35       # top of concrete plinth
BAY_TOP = 1.85               # top of industrial bay band
BAY_W = 2.0
PAD_R = 2.85
PAD_H = 0.10
PAD_TOP = FLOOR + PAD_H      # -1.4
DOOR_X0, DOOR_X1 = -5.0, 5.0
DOOR_TOP = 3.1
PI = math.pi


# ============================================================
#  materials
# ============================================================
def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def hexlin(h):
    h = h.lstrip('#')
    return tuple(srgb_to_lin(int(h[i:i + 2], 16) / 255.0) for i in (0, 2, 4))

MATS = {}

def mat_solid(name, hexcol, rough, metal=0.0, emit=None, emit_strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*hexlin(hexcol), 1.0)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*hexlin(emit), 1.0)
        b.inputs['Emission Strength'].default_value = emit_strength
    m.use_backface_culling = False
    MATS[name] = m
    return m

def mat_tex(name, png, rough, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes.get('Principled BSDF')
    img = bpy.data.images.load(os.path.join(TEX_DIR, png))
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    tex.interpolation = 'Linear'
    nt.links.new(tex.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    m.use_backface_culling = False
    MATS[name] = m
    return m

def make_materials():
    # textured (six supplied PNGs, Base Color only — no normal/roughness maps derived from them)
    mat_tex('Floor', 'floor_tile.png', 0.90, 0.0)
    mat_tex('WallBay', 'wall_bay.png', 0.76, 0.18)
    mat_tex('Diamond', 'diamond_tile.png', 0.52, 0.55)
    mat_tex('Hazard', 'hazard_tile.png', 0.70, 0.05)
    mat_tex('MetalPlate', 'metal_plate.png', 0.46, 0.62)
    mat_tex('OliveCrate', 'olive_panel.png', 0.78, 0.08)
    # solid PBR surfaces (paint / steel / rubber / light)
    mat_solid('ConcreteDark', '#343A36', 0.94, 0.0)
    mat_solid('UpperWall', '#262D29', 0.74, 0.22)
    mat_solid('SteelDark', '#242A27', 0.56, 0.65)
    mat_solid('SteelMid', '#4A534D', 0.50, 0.60)
    mat_solid('OlivePaint', '#4B5A45', 0.64, 0.16)
    mat_solid('OliveDark', '#2F3A31', 0.72, 0.12)
    mat_solid('Rubber', '#141715', 0.95, 0.0)
    mat_solid('LampGlow', '#3A3024', 0.4, 0.0, emit='#FFD9A6', emit_strength=5.0)


# ============================================================
#  geometry accumulator
# ============================================================
G = {}

def to_b(p):
    # gltf (x, y, z) -> blender (x, -z, y); exporter converts back to gltf (x, y, z)
    return (p[0], -p[2], p[1])

def add_face(mat, pts, uvs=None):
    g = G.setdefault(mat, {'v': [], 'f': [], 'uv': []})
    base = len(g['v'])
    if uvs is None:
        uvs = [(0.0, 0.0)] * len(pts)
    for p in pts:
        g['v'].append(to_b(p))
    g['f'].append(tuple(range(base, base + len(pts))))
    for (u, v) in uvs:          # uvs are (u, v_from_top) -> blender v = 1 - v_from_top
        g['uv'].append((u, 1.0 - v))

def add_quad(mat, p0, p1, p2, p3, uv=(0.0, 0.0, 1.0, 1.0)):
    """p0=bottom-left, p1=bottom-right, p2=top-right, p3=top-left (seen from the front)."""
    u0, v0, u1, v1 = uv
    add_face(mat, [p0, p1, p2, p3], [(u0, v1), (u1, v1), (u1, v0), (u0, v0)])

def add_floor_quad(mat, x0, z0, x1, z1, y, tile=1.0, uvo=(0.0, 0.0)):
    p0 = (x0, y, z1); p1 = (x1, y, z1); p2 = (x1, y, z0); p3 = (x0, y, z0)
    uv = [(x0 / tile + uvo[0], z1 / tile + uvo[1]), (x1 / tile + uvo[0], z1 / tile + uvo[1]),
          (x1 / tile + uvo[0], z0 / tile + uvo[1]), (x0 / tile + uvo[0], z0 / tile + uvo[1])]
    add_face(mat, [p0, p1, p2, p3], uv)

def box(mat, c, s, uvscale=None, fits=None):
    x0, x1 = c[0] - s[0] / 2, c[0] + s[0] / 2
    y0, y1 = c[1] - s[1] / 2, c[1] + s[1] / 2
    z0, z1 = c[2] - s[2] / 2, c[2] + s[2] / 2
    faces = {
        '+z': ((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1), s[0], s[1]),
        '-z': ((x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0), s[0], s[1]),
        '+x': ((x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1), s[2], s[1]),
        '-x': ((x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0), s[2], s[1]),
        '+y': ((x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0), s[0], s[2]),
        '-y': ((x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), s[0], s[2]),
    }
    for k, (p0, p1, p2, p3, w, h) in faces.items():
        m = mat
        uv = (0.0, 0.0, 1.0, 1.0)
        if fits and k in fits:
            m, uv = fits[k]
        elif uvscale:
            if k == '+y':
                uv = (x0 / uvscale, z0 / uvscale, x1 / uvscale, z1 / uvscale)
            elif k == '-y':
                uv = (x0 / uvscale, z0 / uvscale, x1 / uvscale, z1 / uvscale)
            else:
                uv = (0.0, 0.0, w / uvscale, h / uvscale)
        add_quad(m, p0, p1, p2, p3, uv)

def bar(mat, a, b, w, h, uvscale=None):
    A = Vector(a); B = Vector(b)
    ax = B - A
    L = ax.length
    if L < 1e-6:
        return
    d = ax / L
    upv = Vector((0, 1, 0))
    if abs(d.dot(upv)) > 0.97:
        upv = Vector((0, 0, 1))
    side = d.cross(upv).normalized()
    upn = side.cross(d).normalized()
    def P(t, u, v):
        return tuple(A + d * (L * t) + side * (u * w / 2) + upn * (v * h / 2))
    c = {
        (0, -1, -1): P(0, -1, -1), (0, 1, -1): P(0, 1, -1), (0, 1, 1): P(0, 1, 1), (0, -1, 1): P(0, -1, 1),
        (1, -1, -1): P(1, -1, -1), (1, 1, -1): P(1, 1, -1), (1, 1, 1): P(1, 1, 1), (1, -1, 1): P(1, -1, 1),
    }
    us = uvscale or 1.0
    uvl = L / us
    add_quad(mat, c[(0, 1, 1)], c[(1, 1, 1)], c[(1, 1, -1)], c[(0, 1, -1)], (0, 0, uvl, h / us))   # +upn
    add_quad(mat, c[(0, -1, -1)], c[(1, -1, -1)], c[(1, -1, 1)], c[(0, -1, 1)], (0, 0, uvl, h / us)) # -upn
    add_quad(mat, c[(0, 1, -1)], c[(1, 1, -1)], c[(1, -1, -1)], c[(0, -1, -1)], (0, 0, uvl, w / us)) # +side
    add_quad(mat, c[(0, -1, 1)], c[(1, -1, 1)], c[(1, 1, 1)], c[(0, 1, 1)], (0, 0, uvl, w / us))     # -side
    add_quad(mat, c[(0, -1, -1)], c[(0, -1, 1)], c[(0, 1, 1)], c[(0, 1, -1)], (0, 0, w / us, h / us))
    add_quad(mat, c[(1, -1, 1)], c[(1, -1, -1)], c[(1, 1, -1)], c[(1, 1, 1)], (0, 0, w / us, h / us))

def cylinder(mat, a, b, r0, r1=None, seg=12, cap_a=False, cap_b=False, cap_mat=None, side_uv=(1.0, 1.0)):
    A = Vector(a); B = Vector(b)
    r1 = r0 if r1 is None else r1
    d = B - A
    if d.length < 1e-6:
        return
    d.normalize()
    ref = Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))
    u = d.cross(ref).normalized()
    v = d.cross(u).normalized()
    ringA = []; ringB = []
    for i in range(seg):
        ang = 2 * PI * i / seg
        off = u * math.cos(ang) + v * math.sin(ang)
        ringA.append(tuple(A + off * r0))
        ringB.append(tuple(B + off * r1))
    su, sv = side_uv
    for i in range(seg):
        j = (i + 1) % seg
        u0 = i / seg * su; u1 = (i + 1) / seg * su
        add_face(mat, [ringA[i], ringA[j], ringB[j], ringB[i]], [(u0, sv), (u1, sv), (u1, 0.0), (u0, 0.0)])
    if cap_a:
        add_face(cap_mat or mat, list(reversed(ringA)))
    if cap_b:
        add_face(cap_mat or mat, ringB)

def crate(x, y_base, z, size=0.95, rot=0.0, depth=None, front='OliveCrate', body='OlivePaint'):
    d = depth if depth else size * 0.86
    hw, hd = size / 2, d / 2
    ca, sa = math.cos(rot), math.sin(rot)
    def T(lx, ly, lz):
        return (x + lx * ca + lz * sa, y_base + ly, z - lx * sa + lz * ca)
    add_quad(front, T(-hw, 0, hd), T(hw, 0, hd), T(hw, size, hd), T(-hw, size, hd), (0, 0, 1, 1))
    add_quad(body, T(hw, 0, -hd), T(-hw, 0, -hd), T(-hw, size, -hd), T(hw, size, -hd))
    add_quad(body, T(hw, 0, hd), T(hw, 0, -hd), T(hw, size, -hd), T(hw, size, hd))
    add_quad(body, T(-hw, 0, -hd), T(-hw, 0, hd), T(-hw, size, hd), T(-hw, size, -hd))
    add_quad(body, T(-hw, size, hd), T(hw, size, hd), T(hw, size, -hd), T(-hw, size, -hd))
    add_quad(body, T(-hw, 0, -hd), T(hw, 0, -hd), T(hw, 0, hd), T(-hw, 0, hd))


# ============================================================
#  walls
# ============================================================
WALL_LEN = {'N': 2 * HX, 'S': 2 * HX, 'W': 2 * HZ, 'E': 2 * HZ}

def wpt(wall, s, y, inset=0.0):
    if wall == 'N': return (s, y, -HZ + inset)
    if wall == 'S': return (-s, y, HZ - inset)
    if wall == 'W': return (-HX + inset, y, s)
    return (HX - inset, y, -s)  # E

def wquad(wall, mat, s0, s1, y0, y1, uv=(0, 0, 1, 1), inset=0.0):
    add_quad(mat, wpt(wall, s0, y0, inset), wpt(wall, s1, y0, inset),
             wpt(wall, s1, y1, inset), wpt(wall, s0, y1, inset), uv)

def wledge(wall, mat, s0, s1, y, inset0, inset1):
    add_quad(mat, wpt(wall, s0, y, inset0), wpt(wall, s1, y, inset0),
             wpt(wall, s1, y, inset1), wpt(wall, s0, y, inset1))


def build_floor_and_pad():
    add_floor_quad('Floor', -HX - 0.5, -HZ - 0.5, HX + 0.5, HZ + 0.5, FLOOR, tile=7.4)
    # hazard ring around pad (planar-mapped, seamless mirror tile)
    seg = 48
    r0, r1 = 2.86, 3.24
    y = FLOOR + 0.006
    for i in range(seg):
        a0 = 2 * PI * i / seg; a1 = 2 * PI * (i + 1) / seg
        p0 = (r0 * math.cos(a0), y, r0 * math.sin(a0)); p1 = (r1 * math.cos(a0), y, r1 * math.sin(a0))
        p2 = (r1 * math.cos(a1), y, r1 * math.sin(a1)); p3 = (r0 * math.cos(a1), y, r0 * math.sin(a1))
        uv = [(p[0] / 1.7, p[2] / 1.7) for p in (p0, p1, p2, p3)]
        add_face('Hazard', [p0, p1, p2, p3], uv)
    # pad rim (steel) + thin olive band
    cylinder('SteelDark', (0, FLOOR, 0), (0, FLOOR + 0.075, 0), PAD_R, seg=48)
    cylinder('SteelMid', (0, FLOOR + 0.075, 0), (0, PAD_TOP - 0.012, 0), PAD_R, seg=48)
    cylinder('OlivePaint', (0, FLOOR + 0.028, 0), (0, FLOOR + 0.056, 0), PAD_R + 0.012, seg=48)
    # pad top disc (diamond tread plate)
    ring = []
    for i in range(seg):
        a = 2 * PI * i / seg
        ring.append((PAD_R * math.cos(a), PAD_TOP, PAD_R * math.sin(a)))
    uv = [(p[0] / 2.7 + 0.5, p[2] / 2.7 + 0.5) for p in ring]
    add_face('Diamond', ring, uv)
    # inner accent ring (painted olive thin ring flush on pad, radius 1.95..2.0)
    for i in range(seg):
        a0 = 2 * PI * i / seg; a1 = 2 * PI * (i + 1) / seg
        yb = PAD_TOP + 0.003
        add_face('OlivePaint', [(1.93 * math.cos(a0), yb, 1.93 * math.sin(a0)), (2.0 * math.cos(a0), yb, 2.0 * math.sin(a0)),
                                (2.0 * math.cos(a1), yb, 2.0 * math.sin(a1)), (1.93 * math.cos(a1), yb, 1.93 * math.sin(a1))])
    # floor guide stripes from hangar door toward pad
    for gx in (-4.3, 4.3):
        x0, x1 = gx - 0.09, gx + 0.09
        z0, z1 = -HZ + 0.72, -3.5
        yg = FLOOR + 0.005
        add_face('Hazard', [(x0, yg, z1), (x1, yg, z1), (x1, yg, z0), (x0, yg, z0)],
                 [(x0 / 0.9, z1 / 0.9), (x1 / 0.9, z1 / 0.9), (x1 / 0.9, z0 / 0.9), (x0 / 0.9, z0 / 0.9)])
    # hazard threshold in front of door
    add_face('Hazard', [(-5.2, FLOOR + 0.005, -HZ + 0.70), (5.2, FLOOR + 0.005, -HZ + 0.70),
                        (5.2, FLOOR + 0.005, -HZ + 0.30), (-5.2, FLOOR + 0.005, -HZ + 0.30)],
             [(-5.2 / 0.9, (-HZ + 0.70) / 0.9), (5.2 / 0.9, (-HZ + 0.70) / 0.9),
              (5.2 / 0.9, (-HZ + 0.30) / 0.9), (-5.2 / 0.9, (-HZ + 0.30) / 0.9)])


def build_walls():
    L = 2 * HX  # 22 -> 11 bays
    for wall in ('N', 'S', 'W', 'E'):
        length = WALL_LEN[wall]
        nb = int(round(length / BAY_W))
        s_start = -length / 2
        door = (wall == 'N')
        for i in range(nb):
            s0 = s_start + i * BAY_W
            s1 = s0 + BAY_W
            sc = (s0 + s1) / 2
            if door and DOOR_X0 <= sc <= DOOR_X1:
                continue
            # industrial bay (floor to BAY_TOP, 2.0 × 3.0) — texture used as a finite bay
            wquad(wall, 'WallBay', s0, s1, BAY_BOT, BAY_TOP, (0, 0, 1, 1), inset=0.02)
            # upper wall + inset vent/light panel
            if not door:
                wquad(wall, 'UpperWall', s0, s1, BAY_TOP + 0.14, EAVE, (0, 0, 1, 1), inset=0.02)
                wquad(wall, 'SteelDark', s0 + 0.22, s1 - 0.22, 2.28, 3.02, inset=0.035)
                if i % 4 == 2:
                    wquad(wall, 'OlivePaint', s0 + 0.30, s1 - 0.30, 2.36, 2.94, inset=0.055)
                    for k in range(3):
                        yy = 2.48 + k * 0.16
                        wquad(wall, 'SteelDark', s0 + 0.34, s1 - 0.34, yy, yy + 0.04, inset=0.065)
                else:
                    wquad(wall, 'MetalPlate', s0 + 0.30, s1 - 0.30, 2.36, 2.94, (0, 0, 1, 1), inset=0.055)
        # plinth + hazard skirting + cornice
        segs = [(-length / 2, length / 2)] if not door else [(-length / 2, -5.3), (5.3, length / 2)]
        for (a, b) in segs:
            wquad(wall, 'ConcreteDark', a, b, FLOOR, BAY_BOT, inset=0.09)
            wledge(wall, 'ConcreteDark', a, b, BAY_BOT, 0.09, 0.02)
            # hazard base line on the plinth face
            nseg = max(1, int((b - a) / 0.9))
            wquad(wall, 'Hazard', a, b, FLOOR + 0.05, FLOOR + 0.21, (0, 0, (b - a) / 0.9, 0.18 / 0.9), inset=0.095)
            # cornice beam between bay band and upper wall
            wquad(wall, 'SteelDark', a, b, BAY_TOP, BAY_TOP + 0.14, inset=0.13)
            wledge(wall, 'SteelDark', a, b, BAY_TOP, 0.13, 0.02)
            wledge(wall, 'SteelMid', a, b, BAY_TOP + 0.14, 0.13, 0.02)
        # long wall conduits (thin strips)
        wquad(wall, 'SteelMid', -length / 2, length / 2, 3.30, 3.36, inset=0.075)
        wquad(wall, 'SteelDark', -length / 2, length / 2, 4.18, 4.26, inset=0.065)
        # top eave beam under roof
        wquad(wall, 'SteelDark', -length / 2, length / 2, EAVE - 0.22, EAVE, inset=0.10)

    # ---- N wall hero: sliding hangar door ----
    # backing so nothing shows through gaps
    wquad('N', 'ConcreteDark', DOOR_X0 - 0.3, DOOR_X1 + 0.3, FLOOR, DOOR_TOP + 0.36, inset=0.03)
    # upper wall above door + upper side segments
    wquad('N', 'UpperWall', -HX, DOOR_X0 - 0.3, BAY_TOP + 0.14, EAVE, inset=0.02)
    wquad('N', 'UpperWall', DOOR_X1 + 0.3, HX, BAY_TOP + 0.14, EAVE, inset=0.02)
    wquad('N', 'UpperWall', DOOR_X0 - 0.3, DOOR_X1 + 0.3, DOOR_TOP + 0.36, EAVE, inset=0.02)
    # panels above the door
    for cx in (-3.3, 0.0, 3.3):
        wquad('N', 'SteelDark', cx - 1.5, cx + 1.5, 3.66, 4.74, inset=0.035)
        wquad('N', 'MetalPlate', cx - 1.4, cx + 1.4, 3.75, 4.65, (0, 0, 1, 1), inset=0.055)
    # door frame: jambs + header (boxes protruding from wall)
    jd = 0.24
    for sx in (-1, 1):
        cx = sx * 5.14
        box('SteelDark', (cx, (FLOOR + DOOR_TOP) / 2, -HZ + 0.02 + jd / 2), (0.28, DOOR_TOP - FLOOR, jd))
        # hazard wrap on jamb front lower half
        zf = -HZ + 0.02 + jd + 0.004
        add_quad('Hazard', (cx - 0.14, FLOOR + 0.05, zf), (cx + 0.14, FLOOR + 0.05, zf),
                 (cx + 0.14, FLOOR + 0.75, zf), (cx - 0.14, FLOOR + 0.75, zf),
                 (0, 0, 0.3, 0.8))
        # hazard wrap inner return of jamb is skipped
    box('OlivePaint', (0, DOOR_TOP + 0.18, -HZ + 0.02 + 0.15), (10.86, 0.36, 0.30))
    # header bottom lip (SteelDark)
    box('SteelDark', (0, DOOR_TOP - 0.02, -HZ + 0.20), (10.2, 0.06, 0.34))
    # slide rail above door header
    box('SteelMid', (0, DOOR_TOP + 0.41, -HZ + 0.16), (11.0, 0.07, 0.12))
    # door leaves: 5 leaves × 2 plate rows
    door_z = -HZ + 0.095
    for li in range(5):
        cx = -4.0 + li * 2.0
        for (yb, yt) in ((FLOOR + 0.06, 0.77), (0.83, DOOR_TOP - 0.03)):
            add_quad('MetalPlate', (cx - 0.90, yb, door_z + 0.02), (cx + 0.90, yb, door_z + 0.02),
                     (cx + 0.90, yt, door_z + 0.02), (cx - 0.90, yt, door_z + 0.02), (0, 0, 1, 1))
    # leaf dividers (vertical) + bottom rail + mid rail
    for vx in (-5.0, -3.0, -1.0, 1.0, 3.0, 5.0):
        box('SteelDark', (vx, (FLOOR + DOOR_TOP) / 2, door_z + 0.045), (0.10, DOOR_TOP - FLOOR, 0.09))
    box('SteelDark', (0, FLOOR + 0.035, door_z + 0.06), (10.0, 0.07, 0.12))
    box('SteelDark', (0, 0.80, door_z + 0.06), (10.0, 0.07, 0.12))
    box('SteelDark', (0, DOOR_TOP - 0.05, door_z + 0.05), (10.0, 0.07, 0.10))
    # door handles (steel)
    for hx in (-1.4, 1.4):
        box('SteelMid', (hx, 0.05, door_z + 0.10), (0.07, 0.42, 0.06))
    # wall lamps on header face (housing protrudes in front of header, lens faces the room +z)
    hdr_front = -HZ + 0.02 + 0.30
    for lx in (-3.75, -1.25, 1.25, 3.75):
        box('SteelDark', (lx, DOOR_TOP + 0.18, hdr_front + 0.05), (0.76, 0.22, 0.10))
        lz = hdr_front + 0.104
        add_quad('LampGlow', (lx - 0.29, DOOR_TOP + 0.14, lz), (lx + 0.29, DOOR_TOP + 0.14, lz),
                 (lx + 0.29, DOOR_TOP + 0.22, lz), (lx - 0.29, DOOR_TOP + 0.22, lz))


# ============================================================
#  structure: columns, roof trusses, lamps
# ============================================================
def column(cx, cz, h, w=0.20, d=0.16, base=True):
    cy = FLOOR + h / 2
    box('SteelDark', (cx, cy, cz), (w, h, d))
    if base:
        box('SteelDark', (cx, FLOOR + 0.03, cz), (w + 0.14, 0.06, d + 0.14))
        hz = 0.40
        box('Hazard', (cx, FLOOR + 0.06 + hz / 2, cz), (w + 0.022, hz, d + 0.022), uvscale=0.8)

def corner_column(cx, cz):
    box('SteelDark', (cx, FLOOR + (EAVE - FLOOR) / 2, cz), (0.34, EAVE - FLOOR, 0.34))
    box('SteelDark', (cx, FLOOR + 0.05, cz), (0.48, 0.10, 0.48))
    box('Hazard', (cx, FLOOR + 0.12 + 0.22, cz), (0.365, 0.44, 0.365), uvscale=0.8)
    # corbel bracket at top
    box('SteelDark', (cx, EAVE - 0.35, cz), (0.42, 0.14, 0.42))

def build_columns():
    h = EAVE - FLOOR
    corner_column(-HX + 0.17, -HZ + 0.17)
    corner_column(HX - 0.17, -HZ + 0.17)
    corner_column(-HX + 0.17, HZ - 0.17)
    corner_column(HX - 0.17, HZ - 0.17)
    for x in (-9.0, -7.0, 7.0, 9.0):
        column(x, -HZ + 0.08, h, 0.20, 0.16)
    for x in (-9, -7, -5, -3, -1, 1, 3, 5, 7, 9):
        column(float(x), HZ - 0.08, h, 0.20, 0.16)
    for x in range(-10, 11, 2):
        column(-HX + 0.08, float(x), h, 0.16, 0.20)
        column(HX - 0.08, float(x), h, 0.16, 0.20)


def build_roof():
    def ytop(x):
        return EAVE + (RIDGE - EAVE) * (1.0 - abs(x) / HX)
    zs = [-10.0, -6.0, -2.0, 2.0, 6.0, 10.0]
    for z in zs:
        # bottom chord + top chords
        bar('SteelDark', (-HX + 0.25, EAVE + 0.03, z), (HX - 0.25, EAVE + 0.03, z), 0.18, 0.22)
        bar('SteelDark', (-HX + 0.1, EAVE, z), (0, RIDGE, z), 0.16, 0.20)
        bar('SteelDark', (0, RIDGE, z), (HX - 0.1, EAVE, z), 0.16, 0.20)
        # verticals + diagonals (W pattern)
        for x in (-7.0, 7.0):
            bar('SteelMid', (x, EAVE + 0.03, z), (x, ytop(x) - 0.05, z), 0.10, 0.12)
        bar('SteelMid', (0, EAVE + 0.03, z), (0, RIDGE - 0.05, z), 0.10, 0.12)
        for x in (-3.5, 3.5):
            bar('SteelMid', (x, EAVE + 0.03, z), (x, ytop(x) - 0.05, z), 0.09, 0.11)
        bar('SteelMid', (-7.0, EAVE + 0.12, z), (-3.5, ytop(-3.5) - 0.08, z), 0.09, 0.11)
        bar('SteelMid', (-3.5, ytop(-3.5) - 0.08, z), (0, EAVE + 0.12, z), 0.09, 0.11)
        bar('SteelMid', (0, EAVE + 0.12, z), (3.5, ytop(3.5) - 0.08, z), 0.09, 0.11)
        bar('SteelMid', (3.5, ytop(3.5) - 0.08, z), (7.0, EAVE + 0.12, z), 0.09, 0.11)
    # roof deck (two slopes, visible from inside)
    add_quad('UpperWall', (-HX, EAVE, -HZ), (0, RIDGE, -HZ), (0, RIDGE, HZ), (-HX, EAVE, HZ))
    add_quad('UpperWall', (0, RIDGE, -HZ), (HX, EAVE, -HZ), (HX, EAVE, HZ), (0, RIDGE, HZ))
    # ridge beam + purlins
    bar('SteelDark', (0, RIDGE - 0.10, -HZ), (0, RIDGE - 0.10, HZ), 0.16, 0.22)
    for px in (-8.25, -5.5, -2.75, 2.75, 5.5, 8.25):
        bar('SteelMid', (px, ytop(px) - 0.12, -HZ), (px, ytop(px) - 0.12, HZ), 0.09, 0.12)
    # gable end infill above eave on N/S walls
    for z, zn in ((-HZ + 0.03, -1), (HZ - 0.03, 1)):
        add_face('UpperWall', [(-HX, EAVE, z), (0, RIDGE, z), (HX, EAVE, z)])
    # eave beams along Z on both sides
    bar('SteelDark', (-HX + 0.12, EAVE - 0.1, -HZ), (-HX + 0.12, EAVE - 0.1, HZ), 0.16, 0.24)
    bar('SteelDark', (HX - 0.12, EAVE - 0.1, -HZ), (HX - 0.12, EAVE - 0.1, HZ), 0.16, 0.24)


def pendant(x, z, lamp_y):
    top_y = EAVE + 0.02
    cylinder('Rubber', (x, top_y, z), (x, lamp_y + 0.34, z), 0.022, seg=6)
    box('SteelDark', (x, lamp_y + 0.37, z), (0.20, 0.08, 0.20))
    cylinder('SteelDark', (x, lamp_y + 0.34, z), (x, lamp_y, z), 0.11, 0.46, seg=18)
    # glowing lens
    ring = []
    for i in range(18):
        a = 2 * PI * i / 18
        ring.append((x + 0.40 * math.cos(a), lamp_y - 0.008, z + 0.40 * math.sin(a)))
    add_face('LampGlow', list(reversed(ring)))
    cylinder('SteelDark', (x, lamp_y - 0.03, z), (x, lamp_y - 0.012, z), 0.46, 0.42, seg=18)

def build_lamps():
    for (x, z) in ((-3.5, -3.0), (3.5, -3.0), (-3.5, 3.0), (3.5, 3.0)):
        pendant(x, z, 3.35)
    for (x, z) in ((0.0, -7.2), (0.0, 6.6)):
        pendant(x, z, 3.65)
    # wall lamps on E and W walls (small housings + glowing lens)
    for wx, sx in ((HX - 0.05, -1), (-HX + 0.05, 1)):
        for wz in (-6.0, -1.0, 4.0, 9.0):
            box('SteelDark', (wx, 3.05, wz), (0.12, 0.22, 0.70))
            xf = wx + sx * 0.064
            add_quad('LampGlow', (xf, 2.99, wz + 0.28) if sx < 0 else (xf, 2.99, wz - 0.28),
                     (xf, 2.99, wz - 0.28) if sx < 0 else (xf, 2.99, wz + 0.28),
                     (xf, 3.11, wz - 0.28) if sx < 0 else (xf, 3.11, wz + 0.28),
                     (xf, 3.11, wz + 0.28) if sx < 0 else (xf, 3.11, wz - 0.28))


# ============================================================
#  props
# ============================================================
def barrel(x, z, mat='OliveDark', r=0.30, h=0.9):
    y0 = FLOOR
    cylinder(mat, (x, y0, z), (x, y0 + h, z), r, seg=14)
    cylinder('Rubber', (x, y0 + h - 0.035, z), (x, y0 + h, z), r + 0.012, seg=14, cap_b=True, cap_mat='SteelDark')
    for ry in (h * 0.32, h * 0.68):
        cylinder('Rubber', (x, y0 + ry - 0.022, z), (x, y0 + ry + 0.022, z), r + 0.013, seg=14)
    cylinder('SteelDark', (x, y0, z), (x, y0 + 0.02, z), r * 0.98, seg=14, cap_a=True)


def build_workbench():
    wx = HX  # east wall
    top_y = FLOOR + 0.95
    zc = -7.0
    # top slab, legs, lower shelf
    box('SteelMid', (wx - 0.42, top_y - 0.04, zc), (0.80, 0.08, 2.66))
    box('SteelDark', (wx - 0.42, top_y - 0.115, zc), (0.72, 0.07, 2.56))
    for lz in (zc - 1.24, zc + 1.24):
        for lx in (wx - 0.74, wx - 0.12):
            bar('SteelDark', (lx, FLOOR, lz), (lx, top_y - 0.09, lz), 0.07, 0.07)
    box('SteelDark', (wx - 0.42, FLOOR + 0.26, zc), (0.68, 0.04, 2.50))
    # drawer unit under bench (left half)
    box('OliveDark', (wx - 0.42, FLOOR + 0.50, zc - 0.62), (0.60, 0.62, 0.86))
    for i, dy in enumerate((0.36, 0.64)):
        xf = wx - 0.42 - 0.302
        add_quad('SteelDark', (xf, FLOOR + dy - 0.11, zc - 0.62 - 0.38), (xf, FLOOR + dy - 0.11, zc - 0.62 + 0.38),
                 (xf, FLOOR + dy + 0.11, zc - 0.62 + 0.38), (xf, FLOOR + dy + 0.11, zc - 0.62 - 0.38))
        box('SteelMid', (xf - 0.02, FLOOR + dy - 0.07, zc - 0.62), (0.03, 0.035, 0.42))
    # items on bench top: toolbox, vice, parts tray
    box('OlivePaint', (wx - 0.44, top_y + 0.16, zc + 1.02), (0.42, 0.30, 0.64))
    box('SteelMid', (wx - 0.44, top_y + 0.335, zc + 1.02), (0.44, 0.035, 0.66))
    box('SteelMid', (wx - 0.64, top_y + 0.23, zc + 1.02), (0.03, 0.10, 0.16))
    box('SteelMid', (wx - 0.24, top_y + 0.23, zc + 1.02), (0.03, 0.10, 0.16))
    # vice
    box('SteelDark', (wx - 0.30, top_y + 0.07, zc - 0.25), (0.26, 0.14, 0.20))
    box('SteelMid', (wx - 0.16, top_y + 0.17, zc - 0.25), (0.10, 0.18, 0.13))
    box('SteelMid', (wx - 0.44, top_y + 0.17, zc - 0.25), (0.10, 0.18, 0.13))
    # parts tray + spray cans
    box('SteelDark', (wx - 0.52, top_y + 0.03, zc + 0.30), (0.34, 0.06, 0.52))
    for cy in (0.0, 1.0):
        cylinder('OlivePaint', (wx - 0.36, top_y, zc - 0.05 + cy * 0.60), (wx - 0.36, top_y + 0.20, zc - 0.05 + cy * 0.60), 0.045, seg=8, cap_b=True, cap_mat='SteelMid')
    # pegboard / tool board between wall columns
    z0, z1 = -7.86, -6.14
    wquad('E', 'SteelDark', -z1, -z0, -0.42, 0.96, inset=0.055) if False else None
    # (explicit world quads on the E wall at inset 0.055 facing -x)
    xi = wx - 0.055
    add_quad('SteelDark', (xi, -0.42, z0), (xi, -0.42, z1), (xi, 0.98, z1), (xi, 0.98, z0))
    xi2 = wx - 0.07
    add_quad('MetalPlate', (xi2, -0.34, z0 + 0.08), (xi2, -0.34, z1 - 0.08), (xi2, 0.90, z1 - 0.08), (xi2, 0.90, z0 + 0.08))
    # hanging tools (simple steel silhouettes)
    for (tz, ty, th, tw) in ((-7.55, 0.38, 0.44, 0.05), (-7.30, 0.34, 0.36, 0.07), (-7.02, 0.42, 0.52, 0.045), (-6.72, 0.30, 0.28, 0.10), (-6.45, 0.40, 0.46, 0.05)):
        box('SteelMid', (xi2 - 0.035, ty, tz), (0.07, th, tw))
    # small shelf above pegboard with two olive boxes
    box('SteelDark', (wx - 0.14, 1.06, (z0 + z1) / 2), (0.26, 0.04, 1.72))
    box('OlivePaint', (wx - 0.15, 1.20, -7.5), (0.20, 0.24, 0.36))
    box('OliveDark', (wx - 0.15, 1.19, -7.05), (0.20, 0.22, 0.30))
    box('SteelMid', (wx - 0.15, 1.18, -6.62), (0.18, 0.20, 0.24))


def build_tool_cabinet():
    wx = HX
    zc = -4.30
    h = 1.62
    box('OliveDark', (wx - 0.39, FLOOR + h / 2, zc), (0.70, h, 1.25))
    box('SteelDark', (wx - 0.39, FLOOR + h + 0.025, zc), (0.76, 0.05, 1.31))
    xf = wx - 0.39 - 0.352
    bands = ((0.08, 0.48), (0.52, 0.86), (0.90, 1.24), (1.28, 1.56))
    for (a, b) in bands:
        y0, y1 = FLOOR + a, FLOOR + b
        # front facing -x: viewer at -x sees right = +z
        add_quad('MetalPlate', (xf, y0, zc - 0.55), (xf, y0, zc + 0.55), (xf, y1, zc + 0.55), (xf, y1, zc - 0.55), (0, 0, 1, 1))
        box('SteelMid', (xf - 0.03, y1 - 0.07, zc), (0.035, 0.035, 0.52))
    # small crate on top
    crate(wx - 0.42, FLOOR + h + 0.05, zc + 0.18, 0.52, rot=-PI / 2)
    barrel(wx - 0.32, zc - 0.42, 'SteelDark', r=0.16, h=0.34)


def build_rack_west(zc, length=3.0):
    xf = -HX + 0.72
    xb = -HX + 0.10
    top = 2.34
    for dz in (-length / 2, length / 2):
        bar('SteelMid', (xf, FLOOR, zc + dz), (xf, FLOOR + top, zc + dz), 0.06, 0.06)
        bar('SteelMid', (xb, FLOOR, zc + dz), (xb, FLOOR + top, zc + dz), 0.06, 0.06)
        bar('SteelMid', (xb, FLOOR + top, zc + dz), (xf, FLOOR + top, zc + dz), 0.05, 0.05)
    levels = (0.24, 0.86, 1.48, 2.08)
    for yr in levels:
        bar('SteelMid', (xf, FLOOR + yr - 0.04, zc - length / 2), (xf, FLOOR + yr - 0.04, zc + length / 2), 0.05, 0.07)
        box('SteelDark', (-HX + 0.41, FLOOR + yr - 0.02, zc), (0.62, 0.04, length - 0.08))
    # stored boxes on shelves: (shelf, z offset, len z, height, mat, extra depth)
    items = [
        (0, -0.90, 0.80, 0.40, 'OlivePaint', 0), (0, 0.05, 0.55, 0.34, 'SteelDark', 0), (0, 0.72, 0.70, 0.42, 'OliveDark', 0),
        (1, -0.95, 0.68, 0.38, 'SteelDark', 0), (1, -0.10, 0.74, 0.40, 'OlivePaint', 0), (1, 0.88, 0.62, 0.34, 'OliveDark', 0),
        (2, -0.80, 0.82, 0.36, 'OlivePaint', 0), (2, 0.22, 0.90, 0.40, 'OliveDark', 0), (2, 0.98, 0.42, 0.30, 'SteelDark', 0),
        (3, -0.78, 0.64, 0.32, 'OliveDark', 0), (3, 0.36, 0.60, 0.28, 'SteelDark', 0),
    ]
    for (lvl, dz, lz, hh, mat, _) in items:
        yb = FLOOR + levels[lvl]
        box(mat, (-HX + 0.43, yb + hh / 2, zc + dz), (0.50, hh, lz))
    # one olive crate facing the room
    crate(-HX + 0.45, FLOOR + levels[1], zc - 0.95 - 0.36, 0.58, rot=PI / 2, depth=0.46) if False else None


def build_cable_reel():
    cx, cz = -9.86, 0.55
    r = 0.66
    y0 = FLOOR + r
    for dx in (-0.56, 0.56):
        cylinder('SteelMid', (cx + dx - 0.035, y0, cz), (cx + dx + 0.035, y0, cz), r, seg=22, cap_a=True, cap_b=True)
    cylinder('OliveDark', (cx - 0.54, y0, cz), (cx + 0.54, y0, cz), 0.40, seg=22)
    cylinder('SteelDark', (cx - 0.62, y0, cz), (cx + 0.62, y0, cz), 0.085, seg=10, cap_a=True, cap_b=True)


def build_mezzanine():
    z_front = 10.22
    x0, x1 = -8.3, 8.3
    top = 0.82
    # deck slab + top surface
    box('SteelDark', ((x0 + x1) / 2, top - 0.07, (z_front + HZ) / 2), (x1 - x0, 0.14, HZ - z_front))
    add_floor_quad('Diamond', x0, z_front + 0.02, x1, HZ - 0.02, top + 0.004, tile=1.5)
    # front fascia beam (olive painted) + kick rail
    box('OlivePaint', ((x0 + x1) / 2, top - 0.10, z_front - 0.04), (x1 - x0 + 0.1, 0.26, 0.09))
    box('SteelDark', ((x0 + x1) / 2, top + 0.08, z_front - 0.02), (x1 - x0, 0.16, 0.035))
    # support brackets
    for bx in range(-8, 9, 2):
        bar('SteelDark', (bx, FLOOR + 1.15, HZ - 0.04), (bx, top - 0.16, z_front + 0.42), 0.10, 0.12)
        box('SteelDark', (bx, FLOOR + 1.15, z_front + 0.28), (0.12, 0.12, 0.56))
    # railing
    zr = z_front + 0.06
    posts = [x0 + 0.06 + i * (x1 - x0 - 0.12) / 8 for i in range(9)]
    for px in posts:
        bar('SteelMid', (px, top, zr), (px, top + 1.04, zr), 0.055, 0.055)
    bar('SteelMid', (x0, top + 1.04, zr), (x1, top + 1.04, zr), 0.07, 0.06)
    bar('SteelMid', (x0, top + 0.56, zr), (x1, top + 0.56, zr), 0.045, 0.045)
    # ladder at the left end (x ~ -7.7)
    lx0, lx1 = -7.86, -7.36
    zl = z_front - 0.14
    for lx in (lx0, lx1):
        bar('SteelMid', (lx, FLOOR, zl), (lx, top + 1.06, zl), 0.055, 0.055)
    for i in range(7):
        ry = FLOOR + 0.30 + i * 0.33
        bar('SteelMid', (lx0, ry, zl), (lx1, ry, zl), 0.05, 0.045)
    # things stored on the mezzanine
    crate(-5.0, top, 11.25, 0.92, rot=PI)
    crate(-3.96, top, 11.30, 0.80, rot=PI + 0.07)
    box('OlivePaint', (1.4, top + 0.42, 11.30), (2.3, 0.84, 0.86))
    box('SteelDark', (1.4, top + 0.87, 11.30), (2.34, 0.06, 0.90))
    box('OliveDark', (5.6, top + 0.55, 11.32), (1.25, 1.10, 0.72))
    add_quad('MetalPlate', (4.97, top + 0.03, 11.12), (4.97, top + 0.03, 10.50), (4.97, top + 1.07, 10.50), (4.97, top + 1.07, 11.12), (0, 0, 1, 1)) if False else None
    crate(5.0, top, 11.15, 0.66, rot=PI, depth=0.5)


def build_props_misc():
    # NE corner cluster (right of the default camera view, near workbench & hero door)
    crate(8.85, FLOOR, -10.95, 1.05, rot=0.0)
    crate(8.88, FLOOR + 1.05, -10.92, 0.86, rot=-0.10)
    crate(9.95, FLOOR, -11.00, 0.80, rot=0.10)
    barrel(10.35, -10.26)
    barrel(9.72, -10.12, 'SteelDark')
    # east wall drums near the tool cabinet
    barrel(10.46, -2.55)
    barrel(10.44, -1.90, 'SteelDark')
    # west wall crates and drums
    crate(-10.22, FLOOR, 8.25, 1.0, rot=PI / 2)
    crate(-10.24, FLOOR + 1.0, 8.23, 0.74, rot=PI / 2 - 0.10)
    crate(-10.26, FLOOR, 9.36, 0.90, rot=PI / 2 + 0.08)
    barrel(-10.45, 2.60)
    barrel(-9.85, 2.92, 'SteelDark')
    # crates tucked under the mezzanine / along the south wall
    crate(-4.6, FLOOR, 11.22, 0.95, rot=PI)
    crate(-3.52, FLOOR, 11.28, 0.80, rot=PI + 0.06)
    crate(3.9, FLOOR, 11.22, 0.90, rot=PI - 0.05)
    # wall-mounted first-aid / fire cabinet on the west wall
    box('OlivePaint', (-HX + 0.14, FLOOR + 0.62, -1.55), (0.20, 0.86, 0.62))
    box('SteelMid', (-HX + 0.25, FLOOR + 0.62, -1.55), (0.025, 0.10, 0.30))
    # gas cylinders (tall drums) by the door jamb on the west side
    for (gx, gz, m) in ((7.55, -11.35, 'OlivePaint'), (8.1, -11.42, 'SteelDark')):
        cylinder(m, (gx, FLOOR, gz), (gx, FLOOR + 1.15, gz), 0.15, seg=12)
        cylinder('SteelMid', (gx, FLOOR + 1.15, gz), (gx, FLOOR + 1.24, gz), 0.07, seg=10, cap_b=True)
    # floor drain grates near the door (dark inset strips)
    for gx in (-2.6, 2.6):
        box('Rubber', (gx, FLOOR + 0.012, -10.9), (1.4, 0.024, 0.22))


# ============================================================
#  build → blender objects → export
# ============================================================
def make_objects():
    for mat, g in G.items():
        me = bpy.data.meshes.new('M_' + mat)
        me.from_pydata(g['v'], [], g['f'])
        me.update()
        uvl = me.uv_layers.new(name='UVMap')
        flat = [c for uv in g['uv'] for c in uv]
        if len(uvl.data) != len(flat) // 2:
            raise RuntimeError('uv count mismatch on %s: %d vs %d' % (mat, len(uvl.data), len(flat) // 2))
        uvl.data.foreach_set('uv', flat)
        for p in me.polygons:
            p.use_smooth = False
        ob = bpy.data.objects.new(mat, me)
        bpy.context.scene.collection.objects.link(ob)
        me.materials.append(MATS[mat])


def export_glb():
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB, export_format='GLB', use_selection=True,
        export_image_format='WEBP', export_image_quality=82,
        export_apply=True, export_yup=True, export_cameras=False, export_lights=False,
        export_animations=False, export_extras=False, export_materials='EXPORT',
    )


# ============================================================
#  preview render (Blender Eevee, not part of the exported GLB)
# ============================================================
def bp(p):
    return Vector((p[0], -p[2], p[1]))

def look_at(obj, target):
    d = target - obj.location
    obj.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()

def setup_preview():
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.eevee.taa_render_samples = 24
    sc.eevee.use_gtao = True
    sc.eevee.gtao_distance = 1.2
    sc.eevee.shadow_cube_size = '1024'
    sc.eevee.shadow_cascade_size = '2048'
    sc.view_settings.exposure = 0.55
    world = bpy.data.worlds.new('HangarWorld')
    sc.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.028, 0.036, 0.032, 1.0)
    bg.inputs[1].default_value = 1.0

    def sun(name, gpos, energy, color):
        ld = bpy.data.lights.new(name, 'SUN')
        ld.energy = energy; ld.color = color; ld.angle = math.radians(6)
        ob = bpy.data.objects.new(name, ld); sc.collection.objects.link(ob)
        ob.location = bp(gpos); look_at(ob, Vector((0, 0, 0)))
        return ob

    sun('KeyWarm', (-4.0, 9.0, 5.0), 3.4, (1.0, 0.86, 0.68))
    sun('FillCool', (6.0, 5.0, -7.0), 0.9, (0.70, 0.80, 0.86))

    def area(name, gpos, gtarget, energy, color, size):
        ld = bpy.data.lights.new(name, 'AREA')
        ld.energy = energy; ld.color = color; ld.size = size
        ob = bpy.data.objects.new(name, ld); sc.collection.objects.link(ob)
        ob.location = bp(gpos); look_at(ob, bp(gtarget))
        return ob

    area('CeilA', (-2.6, 4.55, -2.4), (-2.0, 0.0, -2.0), 300, (1.0, 0.85, 0.66), 3.0)
    area('CeilB', (2.9, 4.55, -1.6), (2.2, 0.0, -1.4), 260, (1.0, 0.86, 0.68), 3.0)
    area('CeilC', (0.0, 4.55, 5.5), (0.0, 0.0, 3.5), 240, (1.0, 0.88, 0.72), 3.5)
    area('DoorSpill', (0.0, 2.4, -11.4), (0.0, 0.0, -6.0), 90, (1.0, 0.82, 0.6), 5.0)

    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'

def render_preview(name, gpos, gtarget, fov, w=960, h=440):
    sc = bpy.context.scene
    cd = bpy.data.cameras.new('Cam_' + name)
    cd.sensor_fit = 'VERTICAL'
    cd.angle_y = math.radians(fov)
    cd.clip_start = 0.05; cd.clip_end = 120
    cam = bpy.data.objects.new('Cam_' + name, cd)
    sc.collection.objects.link(cam)
    cam.location = bp(gpos)
    look_at(cam, bp(gtarget))
    sc.camera = cam
    sc.render.resolution_x = w; sc.render.resolution_y = h
    sc.render.filepath = os.path.join(RENDER_DIR, 'hangar-%s.png' % name)
    bpy.ops.render.render(write_still=True)
    print('[hangar] rendered', sc.render.filepath)

def render_previews():
    render_preview('hero', (-3.62, 0.95, 2.10), (0.0, 0.25, 0.0), 38.0)
    render_preview('door', (-2.6, 1.1, 5.2), (1.0, 0.6, -7.0), 46.0)
    render_preview('south', (3.6, 1.6, -6.0), (-0.5, 0.3, 2.0), 50.0)
    render_preview('wide', (-7.5, 3.8, 8.5), (0.0, 0.4, -1.0), 55.0)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    make_materials()
    build_floor_and_pad()
    build_walls()
    build_columns()
    build_roof()
    build_lamps()
    build_workbench()
    build_tool_cabinet()
    build_rack_west(-5.5)
    build_rack_west(5.5)
    build_cable_reel()
    build_mezzanine()
    build_props_misc()
    tris = sum(sum(len(f) - 2 for f in g['f']) for g in G.values())
    print('[hangar] materials=%d tris=%d verts=%d' % (len(G), tris, sum(len(g['v']) for g in G.values())))
    make_objects()
    export_glb()
    print('[hangar] exported %s (%d bytes) in %.1fs' % (OUT_GLB, os.path.getsize(OUT_GLB), time.time() - T0))
    setup_preview()
    if RENDER_DIR:
        os.makedirs(RENDER_DIR, exist_ok=True)
        render_previews()
    # pack images into the .blend so the source file is self-contained
    try:
        bpy.ops.file.pack_all()
    except Exception as e:
        print('[hangar] pack_all skipped:', e)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print('[hangar] saved %s' % BLEND_OUT)
    print('[hangar] total %.1fs' % (time.time() - T0))


if __name__ == '__main__':
    main()
