#!/usr/bin/env python3
"""Build all 15 weapon GLBs for «سپرِ پارس» inside Blender (headless).

Fighters: adapted from Captain_Ahab_62's CC0 Freeciv aircraft kits
(OpenGameArt: «fighter jets» / «adversary aircraft»). We pick the closest
airframes (F-14, F-4, MiG-29, F-111 for Su-24, F-5 for Kowsar), re-material
them for the game and polish shading / bevels.

Missiles & mines: original, custom-modelled hard-surface assets built here
(lathe bodies, swept fins, nozzles, sensors, contact horns, chains) because no
CC0 models of these Iranian systems exist.

Run:
  blender -b --factory-startup --python tools/weapons_src/build_weapons.py -- [out_dir] [id ...]
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, Euler

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC_DIR = os.path.join(ROOT, "assets", "cc0", "freeciv_aircraft")
OUT_DIR = os.path.join(ROOT, "godot", "raw", "weapons")
if "--" in sys.argv:
    args = sys.argv[sys.argv.index("--") + 1:]
    if args:
        OUT_DIR = args[0]
        args = args[1:]
else:
    args = []
WANT = set(args) if args else None

TAU = math.tau
RAD = math.radians

# --------------------------------------------------------------------------- materials
PALETTE = {
    "SP_Body":   ((0.022, 0.024, 0.028), 0.65, 0.34),
    "SP_Dark":   ((0.010, 0.011, 0.013), 0.55, 0.42),
    "SP_Black":  ((0.004, 0.004, 0.005), 0.15, 0.55),
    "SP_Glass":  ((0.020, 0.055, 0.080), 0.85, 0.08),
    "SP_Sensor": ((0.025, 0.090, 0.110), 0.75, 0.10),
    "SP_Accent": ((0.360, 0.045, 0.040), 0.25, 0.40),
    "SP_Gold":   ((0.560, 0.400, 0.160), 0.88, 0.30),
    "SP_White":  ((0.680, 0.680, 0.640), 0.10, 0.46),
}
_MATS = {}


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _MATS.clear()


def mat(name):
    if name in _MATS and name in bpy.data.materials:
        return bpy.data.materials[name]
    col, metal, rough = PALETTE[name]
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*col, 1.0)
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Roughness"].default_value = rough
    m.diffuse_color = (*col, 1.0)
    _MATS[name] = m
    return m


def assign(obj, m):
    obj.data.materials.clear()
    obj.data.materials.append(mat(m) if isinstance(m, str) else m)


# --------------------------------------------------------------------------- mesh helpers
def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def set_smooth(obj, angle_deg=38.0):
    me = obj.data
    for p in me.polygons:
        p.use_smooth = True
    if hasattr(me, "use_auto_smooth"):
        me.use_auto_smooth = True
        me.auto_smooth_angle = RAD(angle_deg)


def add_bevel(obj, width=0.012, segments=2, angle=38.0):
    if width <= 0:
        return
    b = obj.modifiers.new("Bevel", "BEVEL")
    b.width = width
    b.segments = segments
    b.limit_method = "ANGLE"
    b.angle_limit = RAD(angle)
    b.use_clamp_overlap = True
    try:
        b.harden_normals = True
    except Exception:
        pass
    w = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    w.keep_sharp = True
    w.weight = 50


def new_mesh_obj(name, verts, faces, material, smooth=True, angle=38.0):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    link(obj)
    assign(obj, material)
    if smooth:
        set_smooth(obj, angle)
    return obj


def lathe(name, profile, material, seg=28, smooth=True, angle=42.0, loc=(0, 0, 0), rot=None, bevel=0.0):
    """Surface of revolution around local +Z. profile = [(radius, z), ...] bottom→top.
    Radius 0 entries become poles. Handles flat caps when the ends have r>0."""
    verts = []
    rings = []
    for r, z in profile:
        if r <= 1e-6:
            rings.append([len(verts)])
            verts.append((0.0, 0.0, z))
        else:
            ring = []
            for i in range(seg):
                a = i / seg * TAU
                ring.append(len(verts))
                verts.append((math.cos(a) * r, math.sin(a) * r, z))
            rings.append(ring)
    faces = []
    for k in range(len(rings) - 1):
        a, b = rings[k], rings[k + 1]
        if len(a) == 1 and len(b) == 1:
            continue
        if len(a) == 1:
            for i in range(seg):
                faces.append((a[0], b[(i + 1) % seg], b[i]))
        elif len(b) == 1:
            for i in range(seg):
                faces.append((a[i], a[(i + 1) % seg], b[0]))
        else:
            for i in range(seg):
                j = (i + 1) % seg
                faces.append((a[i], a[j], b[j], b[i]))
    if len(rings[0]) > 1:
        faces.append(tuple(reversed(rings[0])))
    if len(rings[-1]) > 1:
        faces.append(tuple(rings[-1]))
    obj = new_mesh_obj(name, verts, faces, material, smooth, angle)
    obj.location = loc
    if rot is not None:
        obj.rotation_euler = rot
    if bevel > 0:
        add_bevel(obj, bevel, 2)
    return obj


def fin_xz(name, pts, thickness, material, angle_deg=0.0, bevel=0.010, mirror_angle=None, z_offset=0.0):
    """Extruded polygon in local XZ plane (thickness along Y), rotated around Z."""
    ang = RAD(angle_deg)
    ca, sa = math.cos(ang), math.sin(ang)
    ys = [-thickness * 0.5, thickness * 0.5]
    n = len(pts)
    verts = []
    for y in ys:
        for x, z in pts:
            verts.append((x * ca - y * sa, x * sa + y * ca, z + z_offset))
    faces = []
    faces.append(tuple(range(n)))  # outer at y=-t/2 (recalc handles direction)
    faces.append(tuple(reversed(range(n, 2 * n))))
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, n + i, n + j, j))
    obj = new_mesh_obj(name, verts, faces, material, smooth=True, angle=30)
    add_bevel(obj, bevel, 2, 35)
    return obj


def fin_yz(name, pts, thickness, material, x_offset=0.0, bevel=0.010):
    """Extruded polygon in local YZ plane (thickness along X) for vertical fins."""
    xs = [x_offset - thickness * 0.5, x_offset + thickness * 0.5]
    n = len(pts)
    verts = []
    for x in xs:
        for y, z in pts:
            verts.append((x, y, z))
    faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, n + i, n + j, j))
    obj = new_mesh_obj(name, verts, faces, material, smooth=True, angle=30)
    add_bevel(obj, bevel, 2, 35)
    return obj


def prim_cylinder(name, r, depth, material, loc=(0, 0, 0), rot=(0, 0, 0), verts=24, bevel=0.0, smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    assign(obj, material)
    if smooth:
        set_smooth(obj, 42)
    if bevel > 0:
        add_bevel(obj, bevel, 2, 35)
    return obj


def prim_sphere(name, r, material, loc=(0, 0, 0), scale=(1, 1, 1), segments=24, rings=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=r, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    assign(obj, material)
    set_smooth(obj, 60)
    return obj


def prim_box(name, size, material, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    assign(obj, material)
    set_smooth(obj, 30)
    if bevel > 0:
        add_bevel(obj, bevel, 2, 35)
    return obj


def prim_torus(name, major, minor, material, loc=(0, 0, 0), rot=(0, 0, 0), maj_seg=24, min_seg=10, smooth=True):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=maj_seg,
                                     minor_segments=min_seg, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    assign(obj, material)
    if smooth:
        set_smooth(obj, 70)
    return obj


def dir_rot(direction):
    """Euler rotation that points local +Z along `direction`."""
    return Vector(direction).normalized().to_track_quat("Z", "Y").to_euler()


def capsule_profile(radius, cyl_half, steps=8, z_center=0.0, squash=1.0):
    """Closed capsule profile along Z (from bottom pole to top pole)."""
    pts = []
    for i in range(steps + 1):
        a = -math.pi / 2 + (math.pi / 2) * i / steps
        pts.append((radius * math.cos(a), z_center - cyl_half + radius * math.sin(a) * squash))
    for i in range(steps + 1):
        a = (math.pi / 2) * i / steps
        pts.append((radius * math.cos(a), z_center + cyl_half + radius * math.sin(a) * squash))
    pts[0] = (0.0, pts[0][1])
    pts[-1] = (0.0, pts[-1][1])
    return pts


def band(name, r, z0, z1, material, lip=0.012, seg=28):
    """Raised ring band around a body."""
    prof = [(r, z0), (r + lip, z0 + lip * 0.5), (r + lip, z1 - lip * 0.5), (r, z1)]
    return lathe(name, prof, material, seg=seg, angle=35, bevel=0.0)


def join_all(name, objs, apply_x_rot=False, recenter=True):
    # apply modifiers first by evaluating each object
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = []
    for o in objs:
        if o is None or o.name not in bpy.data.objects:
            continue
        oe = o.evaluated_get(depsgraph)
        me = bpy.data.meshes.new_from_object(oe)
        ne = bpy.data.objects.new(o.name + "_ev", me)
        link(ne)
        ne.matrix_world = o.matrix_world.copy()
        evaluated.append((o, ne))
    # remove originals
    for o, ne in evaluated:
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.select_all(action="DESELECT")
    ev_objs = [ne for _, ne in evaluated]
    for ne in ev_objs:
        ne.select_set(True)
    bpy.context.view_layer.objects.active = ev_objs[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    obj.data.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if apply_x_rot:
        # nose +Z → -Y (glTF +Z forward)
        obj.rotation_euler = (RAD(90), 0, 0)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if recenter:
        me = obj.data
        xs = [v.co.x for v in me.vertices]
        ys = [v.co.y for v in me.vertices]
        zs = [v.co.z for v in me.vertices]
        c = Vector(((min(xs) + max(xs)) * 0.5, (min(ys) + max(ys)) * 0.5, (min(zs) + max(zs)) * 0.5))
        me.transform(Matrix.Translation(-c))
    return obj


def export_glb(obj, name, out_dir=None):
    out_dir = out_dir or OUT_DIR
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, name + ".glb")
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    me = obj.data
    me.calc_loop_triangles()
    tris = len(me.loop_triangles)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=True, export_apply=True,
        export_yup=True, export_materials="EXPORT", export_cameras=False, export_lights=False,
        export_extras=False, export_texcoords=False, export_normals=True, export_tangents=False,
        export_animations=False,
    )
    print("EXPORTED %s tris=%d size=%dKB" % (name, tris, os.path.getsize(path) // 1024))


# =========================================================================== FIGHTERS
FIGHTERS = {
    # id: (source blend, main object, extra wing objects, real length m)
    "f14":    ("fighter_jets.blend", "f14_tomcat", ["f14_tomcat_wing_l", "f14_tomcat_wing_r"], 19.1),
    "f4":     ("fighter_jets.blend", "f4_phantom_II", [], 19.2),
    "su24":   ("fighter_jets.blend", "f_111_aardvark_fuselage",
               ["f_111_aardvark_wing_l", "f_111_aardvark_wing_r"], 22.4),
    "kowsar": ("fighter_jets.blend", "f5_freedom_fighter", [], 14.5),
    "mig29":  ("adversaries.blend", "mig29", [], 17.3),
}

FIGHTER_MAT_MAP = {
    "glass": "SP_Glass",
    "black": "SP_Dark",
    "dark_gray": "SP_Dark",
    "gray": "SP_Body",
    "lt_gray": "SP_Body",
    "tan": "SP_Body",
    "red": "SP_Dark",
}


def build_fighter(wid):
    blend, main_name, extras, length_m = FIGHTERS[wid]
    reset_scene()
    bpy.ops.wm.open_mainfile(filepath=os.path.join(SRC_DIR, blend))
    keep_names = [main_name] + extras
    targets = []
    for nm in keep_names:
        o = bpy.data.objects.get(nm)
        if o is None or o.type != "MESH":
            print("WARN missing source object", nm)
            continue
        targets.append(o)
    if not targets:
        raise RuntimeError("no source objects for " + wid)
    # delete everything else
    for o in list(bpy.data.objects):
        if o not in targets:
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in targets:
        o.select_set(True)
    bpy.context.view_layer.objects.active = targets[0]
    if len(targets) > 1:
        bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = wid
    obj.data.name = wid
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Normalise source orientation: most kits have the nose along +X in Blender,
    # the MiG-29 along -Y. We want nose along -Y so glTF export (Y-up) puts it
    # on +Z, with wings on X and top on +Y.
    if wid != "mig29":
        obj.rotation_euler = (0.0, 0.0, RAD(-90.0))
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # remap materials by slot name (source material names can carry .001 suffixes)
    seen = {}
    for slot in obj.material_slots:
        old = slot.material.name.lower() if slot.material else ""
        base = old.split(".")[0]
        new_name = FIGHTER_MAT_MAP.get(base, "SP_Body")
        if new_name not in seen:
            seen[new_name] = mat(new_name)
        slot.material = seen[new_name]

    # recompute normals consistently, smooth shading
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    set_smooth(obj, 36.0)

    # scale so fuselage length (Y extent) = real length
    ymin = min(v.co.y for v in me.vertices)
    ymax = max(v.co.y for v in me.vertices)
    span_y = max(1e-4, ymax - ymin)
    s = length_m / span_y
    me.transform(Matrix.Scale(s, 4))
    # center bounds
    xs = [v.co.x for v in me.vertices]
    ys = [v.co.y for v in me.vertices]
    zs = [v.co.z for v in me.vertices]
    c = Vector(((min(xs) + max(xs)) * 0.5, (min(ys) + max(ys)) * 0.5, (min(zs) + max(zs)) * 0.5))
    me.transform(Matrix.Translation(-c))
    me.update()

    # crisp highlights along panel edges + clean weighted normals
    add_bevel(obj, width=0.010, segments=1, angle=36.0)
    export_glb(obj, wid)
    # Also save a blend file for thumbnail rendering
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT_DIR or OUT, wid + ".blend"))


# =========================================================================== MISSILES
def build_fattah():
    reset_scene()
    objs = []
    prof = [
        (0.0, 0.16), (0.22, 0.16), (0.29, 0.22), (0.35, 0.42), (0.42, 0.78),
        (0.42, 2.6), (0.415, 5.4), (0.405, 7.2), (0.422, 7.36), (0.422, 8.92),
        (0.395, 9.45), (0.30, 9.98), (0.19, 10.42), (0.085, 10.82), (0.0, 11.2),
    ]
    objs.append(lathe("body", prof, "SP_Body", seg=32))
    # engine nozzle (recessed dark bell)
    objs.append(lathe("nozzle", [(0.0, 0.0), (0.20, 0.0), (0.25, 0.07), (0.27, 0.18), (0.24, 0.17), (0.22, 0.09), (0.17, 0.05), (0.0, 0.05)], "SP_Dark", seg=28))
    objs.append(band("sep_ring", 0.418, 0.52, 0.60, "SP_Dark", lip=0.012))
    objs.append(band("warhead_ring", 0.404, 7.24, 7.34, "SP_Dark", lip=0.008))
    objs.append(band("gold_band", 0.40, 9.12, 9.24, "SP_Gold", lip=0.006))
    objs.append(band("red_band", 0.396, 7.52, 7.62, "SP_Accent", lip=0.005))
    # tail fins
    for k in range(4):
        a = 90 * k
        objs.append(fin_xz("tail_fin", [(0.38, 0.28), (0.98, 0.28), (1.02, 0.42), (0.80, 1.02), (0.42, 1.62), (0.38, 1.62)], 0.050, "SP_Body", angle_deg=a))
    # mid strakes
    for k in range(4):
        objs.append(fin_xz("mid_strake", [(0.40, 5.85), (0.60, 6.02), (0.56, 6.85), (0.40, 7.42)], 0.036, "SP_Body", angle_deg=45 + 90 * k))
    # forward canards
    for k in range(4):
        objs.append(fin_xz("canard", [(0.40, 8.55), (0.64, 8.62), (0.60, 9.22), (0.40, 9.62)], 0.034, "SP_Body", angle_deg=45 + 90 * k))
    # cable conduits
    for k in range(4):
        a = RAD(22.5 + 90 * k)
        objs.append(prim_cylinder("conduit", 0.020, 6.4, "SP_Dark", loc=(math.cos(a) * 0.412, math.sin(a) * 0.412, 4.0), verts=10))
    obj = join_all("fattah", objs, apply_x_rot=True)
    export_glb(obj, "fattah")


def build_kheibar():
    reset_scene()
    objs = []
    prof = [
        (0.0, 0.10), (0.22, 0.10), (0.29, 0.17), (0.37, 0.42), (0.45, 0.82),
        (0.48, 1.25), (0.48, 2.4), (0.472, 5.6), (0.458, 8.35), (0.485, 8.55),
        (0.485, 9.22), (0.46, 9.42), (0.40, 9.92), (0.30, 10.52), (0.19, 11.05),
        (0.085, 11.62), (0.0, 12.2),
    ]
    objs.append(lathe("body", prof, "SP_Body", seg=32))
    objs.append(lathe("nozzle", [(0.0, 0.0), (0.21, 0.0), (0.26, 0.08), (0.29, 0.20), (0.26, 0.19), (0.23, 0.10), (0.17, 0.05), (0.0, 0.05)], "SP_Dark", seg=28))
    objs.append(band("sep_ring", 0.478, 0.56, 0.64, "SP_Dark", lip=0.012))
    objs.append(band("red_band", 0.462, 9.26, 9.36, "SP_Accent", lip=0.005))
    objs.append(band("gold_band", 0.458, 8.20, 8.30, "SP_Gold", lip=0.006))
    for k in range(4):
        a = 90 * k
        objs.append(fin_xz("tail_fin", [(0.44, 0.22), (1.06, 0.22), (1.08, 0.36), (0.86, 0.92), (0.47, 1.46), (0.44, 1.46)], 0.050, "SP_Body", angle_deg=a))
    for k in range(4):
        objs.append(fin_xz("mid_strake", [(0.46, 5.20), (0.68, 5.34), (0.62, 6.25), (0.46, 6.92)], 0.036, "SP_Body", angle_deg=45 + 90 * k))
    for k in range(4):
        objs.append(fin_xz("front_strake", [(0.46, 8.10), (0.66, 8.20), (0.60, 8.70), (0.46, 9.02)], 0.032, "SP_Body", angle_deg=45 + 90 * k))
    for k in range(4):
        a = RAD(22.5 + 90 * k)
        objs.append(prim_cylinder("conduit", 0.020, 7.2, "SP_Dark", loc=(math.cos(a) * 0.470, math.sin(a) * 0.470, 4.6), verts=10))
    obj = join_all("kheibar", objs, apply_x_rot=True)
    export_glb(obj, "kheibar")


def build_emad():
    reset_scene()
    objs = []
    prof = [
        (0.0, 0.16), (0.26, 0.16), (0.33, 0.24), (0.52, 0.44), (0.63, 0.72),
        (0.64, 0.94), (0.60, 1.16), (0.60, 6.8), (0.605, 11.45), (0.625, 11.72),
        (0.625, 12.85), (0.60, 12.98), (0.52, 13.50), (0.39, 14.25), (0.25, 15.15),
        (0.11, 16.0), (0.0, 16.6),
    ]
    objs.append(lathe("body", prof, "SP_Body", seg=34))
    objs.append(lathe("nozzle", [(0.0, 0.0), (0.27, 0.0), (0.33, 0.08), (0.37, 0.21), (0.34, 0.20), (0.30, 0.11), (0.21, 0.05), (0.0, 0.05)], "SP_Dark", seg=30))
    objs.append(band("sep_ring", 0.624, 11.68, 11.80, "SP_Dark", lip=0.014))
    objs.append(band("red_band", 0.628, 12.86, 12.98, "SP_Accent", lip=0.006))
    objs.append(band("white_band", 0.605, 11.38, 11.46, "SP_White", lip=0.005))
    objs.append(band("gold_band", 0.603, 5.9, 6.0, "SP_Gold", lip=0.006))
    for k in range(4):
        a = 0 + 90 * k
        objs.append(fin_xz("tail_fin", [(0.50, 0.24), (1.24, 0.24), (1.26, 0.40), (1.00, 0.96), (0.61, 1.60), (0.50, 1.60)], 0.060, "SP_Body", angle_deg=a))
    for k in range(4):
        objs.append(fin_xz("mid_strake", [(0.59, 9.35), (0.79, 9.48), (0.72, 10.15), (0.59, 10.55)], 0.042, "SP_Body", angle_deg=45 + 90 * k))
    for k in range(4):
        objs.append(fin_xz("front_strake", [(0.60, 12.15), (0.74, 12.24), (0.68, 12.72), (0.60, 12.94)], 0.034, "SP_Body", angle_deg=45 + 90 * k))
    # cable conduits (two long + two short)
    for k, zc, h in [(0, 6.2, 9.6), (1, 6.2, 9.6), (2, 3.8, 4.6), (3, 3.8, 4.6)]:
        a = RAD(45 + 90 * k)
        objs.append(prim_cylinder("conduit", 0.024, h, "SP_Dark", loc=(math.cos(a) * 0.598, math.sin(a) * 0.598, zc), verts=10))
    obj = join_all("emad", objs, apply_x_rot=True)
    export_glb(obj, "emad")


def build_sejjil():
    reset_scene()
    objs = []
    prof = [
        (0.0, 0.20), (0.36, 0.20), (0.44, 0.28), (0.64, 0.52), (0.78, 0.86),
        (0.82, 1.20), (0.82, 7.35), (0.805, 7.55), (0.755, 7.64), (0.745, 11.25),
        (0.79, 11.42), (0.79, 11.95), (0.70, 12.08), (0.68, 12.30), (0.68, 13.55),
        (0.665, 14.05), (0.61, 14.65), (0.50, 15.35), (0.36, 16.25), (0.20, 17.35),
        (0.08, 18.10), (0.0, 18.6),
    ]
    objs.append(lathe("body", prof, "SP_Body", seg=36))
    # 4-nozzle engine cluster
    objs.append(lathe("nozzle_main", [(0.0, 0.0), (0.30, 0.0), (0.35, 0.09), (0.37, 0.24), (0.34, 0.24), (0.30, 0.12), (0.23, 0.08), (0.0, 0.08)], "SP_Dark", seg=28))
    for sx, sy in [(1, 1), (1, -1), (-1, -1), (-1, 1)]:
        objs.append(lathe("nozzle_bell", [(0.0, 0.0), (0.12, 0.0), (0.16, 0.06), (0.19, 0.20), (0.165, 0.20), (0.135, 0.09), (0.09, 0.05), (0.0, 0.05)], "SP_Dark", seg=22, loc=(sx * 0.30, sy * 0.30, 0.16)))
    objs.append(band("interstage_ring", 0.832, 7.38, 7.56, "SP_Dark", lip=0.016))
    objs.append(band("upper_ring", 0.748, 11.20, 11.34, "SP_Dark", lip=0.014))
    objs.append(band("red_band", 0.684, 13.62, 13.76, "SP_Accent", lip=0.006))
    objs.append(band("gold_band", 0.679, 12.28, 12.38, "SP_Gold", lip=0.006))
    objs.append(band("white_band", 0.752, 8.9, 8.98, "SP_White", lip=0.004))
    for k in range(4):
        objs.append(fin_xz("tail_fin", [(0.74, 0.30), (1.52, 0.30), (1.55, 0.48), (1.22, 1.08), (0.80, 1.90), (0.74, 1.90)], 0.070, "SP_Body", angle_deg=90 * k))
    for k in range(4):
        objs.append(fin_xz("mid_strake", [(0.67, 11.86), (0.91, 11.98), (0.83, 12.72), (0.67, 13.14)], 0.046, "SP_Body", angle_deg=45 + 90 * k))
    for k in range(4):
        objs.append(fin_xz("low_strake", [(0.80, 5.1), (0.94, 5.2), (0.88, 6.0), (0.80, 6.28)], 0.040, "SP_Body", angle_deg=45 + 90 * k))
    for k, zc, h, r in [(0, 3.9, 5.6, 0.817), (1, 3.9, 5.6, 0.817), (2, 9.4, 3.0, 0.742), (3, 9.4, 3.0, 0.742)]:
        a = RAD(22.5 + 90 * k)
        objs.append(prim_cylinder("conduit", 0.024, h, "SP_Dark", loc=(math.cos(a) * r, math.sin(a) * r, zc), verts=10))
    obj = join_all("sejjil", objs, apply_x_rot=True)
    export_glb(obj, "sejjil")


def build_soumar():
    reset_scene()
    objs = []
    prof = [
        (0.0, 0.18), (0.15, 0.18), (0.21, 0.30), (0.245, 0.72), (0.255, 1.4),
        (0.255, 4.35), (0.24, 4.95), (0.195, 5.55), (0.12, 6.10), (0.05, 6.45), (0.0, 6.6),
    ]
    objs.append(lathe("body", prof, "SP_Body", seg=30))
    objs.append(lathe("nozzle", [(0.0, 0.04), (0.13, 0.04), (0.17, 0.14), (0.19, 0.28), (0.165, 0.26), (0.14, 0.15), (0.09, 0.10), (0.0, 0.10)], "SP_Dark", seg=24))
    # seeker nose cap
    objs.append(lathe("seeker", [(0.0, 6.3), (0.08, 6.33), (0.115, 6.45), (0.115, 6.52), (0.0, 6.55)], "SP_Dark", seg=24))
    objs.append(band("red_band", 0.257, 4.56, 4.66, "SP_Accent", lip=0.005))
    objs.append(band("gold_band", 0.256, 1.02, 1.12, "SP_Gold", lip=0.005))
    objs.append(band("mid_ring", 0.256, 2.15, 2.25, "SP_Dark", lip=0.007))
    # under-belly turbofan intake
    objs.append(prim_cylinder("intake", 0.105, 1.25, "SP_Dark", loc=(0, -0.35, 2.72), verts=24, bevel=0.02))
    objs.append(prim_torus("intake_lip", 0.105, 0.022, "SP_Dark", loc=(0, -0.35, 3.35), rot=(0, 0, 0), maj_seg=24, min_seg=10))
    objs.append(prim_cylinder("intake_core", 0.080, 0.04, "SP_Black", loc=(0, -0.35, 3.355), verts=24))
    objs.append(prim_box("intake_pylon", (0.10, 0.16, 0.5), "SP_Dark", loc=(0, -0.27, 2.95), bevel=0.02))
    # main wings (pop-out straight wings)
    wing_r = [(0.20, 2.50), (1.62, 2.92), (1.62, 3.32), (0.20, 4.18)]
    objs.append(fin_xz("wing_r", wing_r, 0.050, "SP_Body", angle_deg=0, bevel=0.012))
    objs.append(fin_xz("wing_l", [(-x, z) for x, z in wing_r], 0.050, "SP_Body", angle_deg=0, bevel=0.012))
    # horizontal tail stabilisers
    tail_h = [(0.22, 0.46), (0.86, 0.72), (0.86, 0.96), (0.22, 1.36)]
    objs.append(fin_xz("tail_h_r", tail_h, 0.038, "SP_Body", angle_deg=0, bevel=0.010))
    objs.append(fin_xz("tail_h_l", [(-x, z) for x, z in tail_h], 0.038, "SP_Body", angle_deg=0, bevel=0.010))
    # vertical fin + ventral fin
    objs.append(fin_yz("fin_up", [(0.21, 0.44), (0.21, 1.82), (0.84, 1.28), (0.78, 0.62)], 0.046, "SP_Body", bevel=0.011))
    objs.append(fin_yz("fin_down", [(-0.21, 0.58), (-0.21, 1.72), (-0.55, 1.20), (-0.52, 0.68)], 0.042, "SP_Body", bevel=0.010))
    # booster lug / small details
    for sx in (-0.19, 0.19):
        objs.append(prim_cylinder("lug", 0.025, 0.18, "SP_Dark", loc=(sx, 0.0, 0.55), verts=10))
    obj = join_all("soumar", objs, apply_x_rot=True)
    export_glb(obj, "soumar")


# =========================================================================== MINES
def horn(prefix, base_r, length, direction, mat_main="SP_Body", mat_collar="SP_Dark", base_loc=(0, 0, 0)):
    """Contact horn pointing along direction from surface point base_loc."""
    out = []
    d = Vector(direction).normalized()
    loc = Vector(base_loc) + d * 0.0
    rot = dir_rot(d)
    # collar ring at base
    out.append(prim_torus(prefix + "_collar", base_r * 1.18, base_r * 0.24, mat_collar, loc=loc + d * 0.005, rot=rot, maj_seg=18, min_seg=8))
    prof = [
        (0.0, 0.02), (base_r, 0.02), (base_r * 1.05, 0.05), (base_r * 0.82, 0.085),
        (base_r * 0.74, 0.13), (base_r * 0.90, length * 0.56), (base_r * 0.86, length * 0.74),
        (base_r * 0.62, length * 0.92), (base_r * 0.30, length * 0.995), (0.0, length),
    ]
    out.append(lathe(prefix, prof, mat_main, seg=16, loc=loc, rot=rot, angle=50))
    return out


def bolts_around(prefix, count, radius, z, size=0.018, depth=0.02, material="SP_Dark", phase=0.0):
    out = []
    for i in range(count):
        a = phase + i / count * TAU
        x, y = math.cos(a) * radius, math.sin(a) * radius
        out.append(prim_cylinder(prefix, size, depth, material, loc=(x, y, z), rot=(0, RAD(90), a), verts=8))
    return out


def build_ym3():
    reset_scene()
    objs = []
    # flat circular mine body (Type 72 style)
    prof = [
        (0.0, 0.0), (0.22, 0.0), (0.275, 0.016), (0.30, 0.040), (0.30, 0.076),
        (0.285, 0.10), (0.255, 0.112), (0.205, 0.112), (0.195, 0.128), (0.16, 0.136),
        (0.128, 0.136), (0.118, 0.15), (0.0, 0.15),
    ]
    objs.append(lathe("body", prof, "SP_Body", seg=44, bevel=0.0))
    # outer rim bump ring
    objs.append(prim_torus("rim_ring", 0.262, 0.014, "SP_Dark", loc=(0, 0, 0.108), maj_seg=40, min_seg=10))
    objs.append(prim_torus("face_ring", 0.19, 0.008, "SP_Dark", loc=(0, 0, 0.134), maj_seg=36, min_seg=8))
    objs.append(band("side_band", 0.30, 0.045, 0.070, "SP_Dark", lip=0.006, seg=44))
    # central fuze cap
    objs.append(prim_cylinder("fuze_cap", 0.105, 0.05, "SP_Body", loc=(0, 0, 0.172), verts=36, bevel=0.012))
    objs.append(prim_cylinder("fuze_top", 0.060, 0.020, "SP_Dark", loc=(0, 0, 0.201), verts=28, bevel=0.004))
    objs.append(prim_torus("fuze_red", 0.083, 0.0065, "SP_Accent", loc=(0, 0, 0.197), maj_seg=30, min_seg=8))
    objs.append(prim_box("fuze_slot_a", (0.082, 0.010, 0.006), "SP_Black", loc=(0, 0, 0.213)))
    objs.append(prim_box("fuze_slot_b", (0.010, 0.082, 0.006), "SP_Black", loc=(0, 0, 0.213)))
    # bolts on the fuze ring
    objs += bolts_around("fuze_bolt", 6, 0.125, 0.142, size=0.012, depth=0.014, phase=RAD(30))
    # carry handle on the side
    objs.append(prim_torus("handle", 0.075, 0.015, "SP_Dark", loc=(0.315, 0.0, 0.062), rot=(RAD(90), 0, 0), maj_seg=24, min_seg=10))
    objs.append(prim_box("handle_mount", (0.05, 0.12, 0.035), "SP_Dark", loc=(0.298, 0.0, 0.062), bevel=0.008))
    # two small lugs opposite
    for sy in (-1, 1):
        objs.append(prim_box("lug", (0.045, 0.06, 0.045), "SP_Dark", loc=(-0.288, sy * 0.085, 0.062), bevel=0.008))
    obj = join_all("ym3", objs, apply_x_rot=False)
    export_glb(obj, "ym3")


def build_maham1():
    reset_scene()
    objs = []
    R = 0.50
    prof = []
    steps = 22
    for i in range(steps + 1):
        t = math.pi * i / steps  # 0 bottom → pi top
        prof.append((R * math.sin(t), -R * math.cos(t)))
    prof[0] = (0.0, -R)
    prof[-1] = (0.0, R)
    objs.append(lathe("body", prof, "SP_Body", seg=36))
    # bolted equator band
    objs.append(lathe("equator_band", [(R - 0.004, -0.050), (R + 0.018, -0.036), (R + 0.018, 0.036), (R - 0.004, 0.050)], "SP_Dark", seg=36, angle=35))
    objs += bolts_around("eq_bolt", 10, R + 0.020, 0.0, size=0.017, depth=0.022)
    # contact horns: 3 rings of 4, alternating phase
    hr = 0.060
    horns = [(RAD(32), [45, 135, 225, 315]), (RAD(86), [0, 90, 180, 270]), (RAD(138), [45, 135, 225, 315])]
    for ti, (theta, azs) in enumerate(horns):
        for ai, az in enumerate(azs):
            a = RAD(az)
            d = Vector((math.sin(theta) * math.cos(a), math.sin(theta) * math.sin(a), math.cos(theta)))
            objs += horn("horn_%d_%d" % (ti, ai), hr, 0.26, d, base_loc=d * (R - 0.004))
    # top mooring lug + ring
    objs.append(prim_cylinder("top_lug", 0.085, 0.08, "SP_Dark", loc=(0, 0, R + 0.02), verts=20, bevel=0.015))
    objs.append(prim_torus("mooring_ring", 0.135, 0.024, "SP_Dark", loc=(0, 0, R + 0.17), rot=(RAD(90), 0, 0), maj_seg=28, min_seg=10))
    objs.append(prim_torus("link_a", 0.058, 0.014, "SP_Dark", loc=(0, 0, R + 0.075), rot=(RAD(90), 0, RAD(90)), maj_seg=20, min_seg=8))
    objs.append(prim_torus("link_b", 0.058, 0.014, "SP_Dark", loc=(0.0, 0.0, R + 0.105), rot=(RAD(90), 0, 0), maj_seg=20, min_seg=8))
    # bottom lug
    objs.append(prim_cylinder("bottom_lug", 0.095, 0.08, "SP_Dark", loc=(0, 0, -R - 0.025), verts=20, bevel=0.015))
    objs.append(prim_torus("bottom_ring", 0.07, 0.018, "SP_Dark", loc=(0, 0, -R - 0.115), rot=(RAD(90), 0, 0), maj_seg=20, min_seg=8))
    obj = join_all("maham1", objs, apply_x_rot=False)
    export_glb(obj, "maham1")


def build_maham2():
    reset_scene()
    objs = []
    # squat cylindrical bottom mine
    prof = [
        (0.0, -0.44), (0.26, -0.44), (0.38, -0.42), (0.44, -0.36), (0.468, -0.26),
        (0.47, 0.0), (0.468, 0.26), (0.44, 0.36), (0.37, 0.42), (0.26, 0.45),
        (0.20, 0.46), (0.18, 0.49), (0.12, 0.50), (0.0, 0.50),
    ]
    objs.append(lathe("body", prof, "SP_Body", seg=36))
    # top sensor dome & ring
    objs.append(prim_torus("top_ring", 0.20, 0.018, "SP_Dark", loc=(0, 0, 0.46), maj_seg=30, min_seg=8))
    objs.append(prim_sphere("top_sensor", 0.085, "SP_Sensor", loc=(0, 0, 0.525), scale=(1.35, 1.35, 0.55)))
    objs.append(prim_cylinder("top_sensor_base", 0.125, 0.045, "SP_Dark", loc=(0, 0, 0.505), verts=28, bevel=0.008))
    # equatorial bolted flange
    objs.append(lathe("flange", [(0.462, -0.060), (0.512, -0.045), (0.512, 0.045), (0.462, 0.060)], "SP_Dark", seg=36, angle=35))
    objs += bolts_around("flange_bolt", 12, 0.514, -0.035, size=0.020, depth=0.030, phase=RAD(15))
    # structural vertical ribs
    for k in range(4):
        a = 45 + 90 * k
        objs.append(fin_xz("rib", [(0.455, -0.30), (0.535, -0.24), (0.535, 0.24), (0.455, 0.30)], 0.045, "SP_Body", angle_deg=a, bevel=0.012))
    # side sensor windows (dark glass) above & below flange
    for z in (-0.19, 0.19):
        for k in range(4):
            a = RAD(90 * k + (22.5 if z < 0 else 45))
            rr = 0.468 if z < 0 else 0.461
            objs.append(prim_cylinder("sensor_port", 0.068, 0.045, "SP_Sensor", loc=(math.cos(a) * (rr + 0.002), math.sin(a) * (rr + 0.002), z), rot=(0, RAD(90), a), verts=20, bevel=0.008))
            objs.append(prim_torus("sensor_bezel", 0.075, 0.013, "SP_Dark", loc=(math.cos(a) * (rr + 0.010), math.sin(a) * (rr + 0.010), z), rot=(0, RAD(90), a), maj_seg=20, min_seg=8))
    objs.append(band("gold_band", 0.467, 0.315, 0.345, "SP_Gold", lip=0.004, seg=36))
    # lifting handles on the shoulders
    for sx in (-0.30, 0.30):
        objs.append(prim_torus("lift_handle", 0.068, 0.017, "SP_Dark", loc=(sx, 0, 0.445), rot=(RAD(90), RAD(90), 0), maj_seg=20, min_seg=8))
    # skid rails
    for sx in (-0.28, 0.28):
        objs.append(prim_box("skid", (0.11, 1.12, 0.09), "SP_Dark", loc=(sx, 0, -0.485), bevel=0.03))
    for sy in (-0.38, 0.38):
        objs.append(prim_box("skid_cross", (0.68, 0.09, 0.075), "SP_Dark", loc=(0, sy, -0.49), bevel=0.025))
    # bottom transducer
    objs.append(prim_cylinder("transducer", 0.14, 0.07, "SP_Dark", loc=(0, 0, -0.47), verts=28, bevel=0.015))
    obj = join_all("maham2", objs, apply_x_rot=False)
    export_glb(obj, "maham2")


def build_maham3():
    reset_scene()
    objs = []
    R = 0.38
    half = 0.38
    prof = capsule_profile(R, half, steps=9)
    objs.append(lathe("body", prof, "SP_Body", seg=34))
    # equator bolted band
    objs.append(lathe("eq_band", [(R - 0.004, -0.050), (R + 0.020, -0.036), (R + 0.020, 0.036), (R - 0.004, 0.050)], "SP_Dark", seg=34, angle=35))
    objs += bolts_around("eq_bolt", 10, R + 0.022, 0.0, size=0.016, depth=0.022)
    objs.append(band("gold_band", R + 0.001, 0.30, 0.33, "SP_Gold", lip=0.004, seg=34))
    # hydrophone ports: 8 around lower-mid + 4 around upper
    for k in range(8):
        a = RAD(22.5 + 45 * k)
        objs.append(prim_cylinder("hydrophone", 0.060, 0.045, "SP_Sensor", loc=(math.cos(a) * (R + 0.004), math.sin(a) * (R + 0.004), -0.15), rot=(0, RAD(90), a), verts=18, bevel=0.008))
        objs.append(prim_torus("hydro_bezel", 0.067, 0.012, "SP_Dark", loc=(math.cos(a) * (R + 0.014), math.sin(a) * (R + 0.014), -0.15), rot=(0, RAD(90), a), maj_seg=18, min_seg=8))
    for k in range(4):
        a = RAD(45 + 90 * k)
        objs.append(prim_cylinder("hydrophone_up", 0.058, 0.045, "SP_Sensor", loc=(math.cos(a) * (R + 0.004), math.sin(a) * (R + 0.004), 0.16), rot=(0, RAD(90), a), verts=18, bevel=0.008))
        objs.append(prim_torus("hydro_bezel_up", 0.064, 0.011, "SP_Dark", loc=(math.cos(a) * (R + 0.014), math.sin(a) * (R + 0.014), 0.16), rot=(0, RAD(90), a), maj_seg=18, min_seg=8))
    # tail stabiliser fins at bottom
    for k in range(4):
        objs.append(fin_xz("tail_fin", [(R - 0.02, -0.74), (0.66, -0.74), (0.66, -0.62), (0.50, -0.46), (R - 0.02, -0.28)], 0.040, "SP_Body", angle_deg=45 + 90 * k, bevel=0.010))
    # top acoustic mast
    objs.append(prim_cylinder("mast_base", 0.11, 0.07, "SP_Dark", loc=(0, 0, 0.77), verts=24, bevel=0.015))
    objs.append(prim_cylinder("mast", 0.045, 0.26, "SP_Dark", loc=(0, 0, 0.90), verts=20, bevel=0.010))
    objs.append(prim_sphere("mast_sensor", 0.085, "SP_Sensor", loc=(0, 0, 1.035), segments=20, rings=12))
    objs.append(prim_cylinder("antenna", 0.010, 0.42, "SP_Dark", loc=(0.0, 0.0, 1.22), verts=10))
    objs.append(prim_sphere("antenna_tip", 0.024, "SP_Accent", loc=(0, 0, 1.44), segments=12, rings=8))
    # bottom mooring lug + ring
    objs.append(prim_cylinder("bottom_lug", 0.085, 0.08, "SP_Dark", loc=(0, 0, -0.79), verts=20, bevel=0.015))
    objs.append(prim_torus("mooring_ring", 0.115, 0.024, "SP_Dark", loc=(0, 0, -0.89), rot=(RAD(90), 0, 0), maj_seg=26, min_seg=10))
    obj = join_all("maham3", objs, apply_x_rot=False)
    export_glb(obj, "maham3")


def build_sadaf2():
    reset_scene()
    objs = []
    R = 0.55
    rz = R * 0.94
    prof = []
    steps = 24
    for i in range(steps + 1):
        t = math.pi * i / steps
        prof.append((R * math.sin(t), -rz * math.cos(t)))
    prof[0] = (0.0, -rz)
    prof[-1] = (0.0, rz)
    objs.append(lathe("body", prof, "SP_Body", seg=38))
    # wide bolted seam band
    objs.append(lathe("seam_band", [(R - 0.004, -0.058), (R + 0.030, -0.042), (R + 0.030, 0.042), (R - 0.004, 0.058)], "SP_Dark", seg=38, angle=35))
    objs += bolts_around("seam_bolt", 12, R + 0.033, 0.0, size=0.020, depth=0.026, phase=RAD(15))
    # raised latitude weld bands
    for zc in (0.27, -0.30):
        rr = math.sqrt(max(0.01, R * R - (zc / 0.94) ** 2))
        objs.append(lathe("lat_band", [(rr - 0.002, zc - 0.024), (rr + 0.012, zc - 0.014), (rr + 0.012, zc + 0.014), (rr - 0.002, zc + 0.024)], "SP_Dark", seg=38, angle=35))
    # gold stripe on upper shoulder
    zg = 0.36
    rg = math.sqrt(max(0.01, R * R - (zg / 0.94) ** 2))
    objs.append(lathe("gold_band", [(rg - 0.002, zg - 0.018), (rg + 0.008, zg - 0.010), (rg + 0.008, zg + 0.010), (rg - 0.002, zg + 0.018)], "SP_Gold", seg=38, angle=35))
    # 16 contact horns in 4 staggered rings
    hr = 0.068
    rings = [(RAD(28), [45, 135, 225, 315]), (RAD(64), [0, 90, 180, 270]), (RAD(116), [45, 135, 225, 315]), (RAD(152), [0, 90, 180, 270])]
    for ti, (theta, azs) in enumerate(rings):
        for ai, az in enumerate(azs):
            a = RAD(az)
            d = Vector((math.sin(theta) * math.cos(a), math.sin(theta) * math.sin(a) * 0.94, math.cos(theta))).normalized()
            surf = Vector((R * math.sin(theta) * math.cos(a), R * math.sin(theta) * math.sin(a), rz * math.cos(theta)))
            objs += horn("horn_%d_%d" % (ti, ai), hr, 0.27, d, base_loc=surf - d * 0.004)
    # top mooring assembly
    objs.append(prim_cylinder("top_lug", 0.095, 0.09, "SP_Dark", loc=(0, 0, rz + 0.02), verts=20, bevel=0.015))
    objs.append(prim_torus("mooring_ring", 0.15, 0.026, "SP_Dark", loc=(0, 0, rz + 0.19), rot=(RAD(90), 0, 0), maj_seg=28, min_seg=10))
    objs.append(prim_torus("link_a", 0.060, 0.015, "SP_Dark", loc=(0, 0, rz + 0.085), rot=(RAD(90), 0, RAD(90)), maj_seg=20, min_seg=8))
    objs.append(prim_torus("link_b", 0.060, 0.015, "SP_Dark", loc=(0, 0, rz + 0.115), rot=(RAD(90), 0, 0), maj_seg=20, min_seg=8))
    # bottom lug + small chain
    objs.append(prim_cylinder("bottom_lug", 0.095, 0.08, "SP_Dark", loc=(0, 0, -rz - 0.02), verts=20, bevel=0.015))
    objs.append(prim_torus("bottom_link", 0.062, 0.016, "SP_Dark", loc=(0, 0, -rz - 0.085), rot=(RAD(90), 0, 0), maj_seg=20, min_seg=8))
    objs.append(prim_torus("bottom_link2", 0.062, 0.016, "SP_Dark", loc=(0, 0.0, -rz - 0.15), rot=(RAD(90), 0, RAD(90)), maj_seg=20, min_seg=8))
    obj = join_all("sadaf2", objs, apply_x_rot=False)
    export_glb(obj, "sadaf2")


# =========================================================================== dispatcher
def main():
    builders = {
        "fattah": build_fattah, "kheibar": build_kheibar, "emad": build_emad,
        "sejjil": build_sejjil, "soumar": build_soumar,
        "ym3": build_ym3, "maham1": build_maham1, "maham2": build_maham2,
        "maham3": build_maham3, "sadaf2": build_sadaf2,
    }
    ids = list(FIGHTERS.keys()) + list(builders.keys())
    for wid in ids:
        if WANT is not None and wid not in WANT:
            continue
        print("=== BUILD", wid)
        if wid in FIGHTERS:
            build_fighter(wid)
        else:
            builders[wid]()
        # Save a blend file for thumbnail rendering
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT_DIR or OUT, wid + ".blend"))


if __name__ == "__main__":
    main()
