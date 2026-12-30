#!/usr/bin/env python3
"""Render thumbnails for all 15 weapon GLBs into godot/raw/ui/thumbs/."""
import bpy
import sys
import os
import math
from mathutils import Vector, Matrix
from pathlib import Path

ROOT = Path(__file__).parent.parent  # separ-pars
WEAPONS_DIR = ROOT / "godot" / "raw" / "weapons"
THUMBS_DIR = ROOT / "godot" / "raw" / "ui" / "thumbs"
THUMBS_DIR.mkdir(parents=True, exist_ok=True)

IDS = ["f14", "mig29", "f4", "su24", "kowsar",
       "fattah", "kheibar", "emad", "sejjil", "soumar",
       "ym3", "maham1", "maham2", "maham3", "sadaf2"]

OUT_W, OUT_H = 480, 300  # 2x final, later downscale to 240x150

def setup_render():
    bpy.context.scene.world.color = (0, 0, 0)
    bpy.context.scene.render.film_transparent = True
    bpy.context.scene.render.resolution_x = OUT_W
    bpy.context.scene.render.resolution_y = OUT_H
    bpy.context.scene.render.resolution_percentage = 100
    bpy.context.scene.render.image_settings.file_format = 'PNG'
    bpy.context.scene.render.image_settings.color_mode = 'RGBA'

def create_camera_and_lights():
    # Camera
    cam_data = bpy.data.cameras.new("ThumbCam")
    cam_data.type = 'ORTHO'
    cam = bpy.data.objects.new("ThumbCam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    # Lights
    key = bpy.data.lights.new("Key", type='SUN')
    key.energy = 3.0
    key_obj = bpy.data.objects.new("Key", key)
    bpy.context.scene.collection.objects.link(key_obj)
    key_obj.rotation_euler = (math.radians(-35), math.radians(-30), math.radians(25))
    fill = bpy.data.lights.new("Fill", type='SUN')
    fill.energy = 1.2
    fill_obj = bpy.data.objects.new("Fill", fill)
    bpy.context.scene.collection.objects.link(fill_obj)
    fill_obj.rotation_euler = (math.radians(-25), math.radians(140), math.radians(-15))
    rim = bpy.data.lights.new("Rim", type='SUN')
    rim.energy = 2.0
    rim_obj = bpy.data.objects.new("Rim", rim)
    bpy.context.scene.collection.objects.link(rim_obj)
    rim_obj.rotation_euler = (math.radians(-10), math.radians(175), math.radians(0))
    return cam

def render_weapon(wid):
    blend_path = WEAPONS_DIR / f"{wid}.blend"
    bpy.ops.wm.open_mainfile(filepath=str(blend_path))
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if not meshes:
        print(f"WARN no mesh for {wid}")
        return
    all_verts = []
    for o in meshes:
        mw = o.matrix_world
        for v in o.data.vertices:
            all_verts.append(mw @ v.co)
    mn = Vector(all_verts[0])
    mx = Vector(all_verts[0])
    for p in all_verts:
        mn = Vector(min(mn[i], p[i]) for i in range(3))
        mx = Vector(max(mx[i], p[i]) for i in range(3))
    center = (mn + mx) * 0.5
    dims = mx - mn
    max_dim = max(dims)
    # Setup camera
    cam = create_camera_and_lights()
    cam.data.ortho_scale = max_dim * 1.35
    cam.location = center + Vector((0, -5, 0))
    direction = center - cam.location
    rot = direction.to_track_quat('Y', 'Z').to_euler()
    cam.rotation_euler = (rot.x, rot.y, rot.z)
    # Render
    out_path = str(THUMBS_DIR / f"{wid}_render.png")
    bpy.context.scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED {wid} -> {out_path}")
    # Cleanup: remove camera, lights, meshes (collect names first)
    to_remove = [o.name for o in bpy.context.scene.objects if o.type in ('CAMERA', 'LIGHT')]
    for name in to_remove:
        o = bpy.data.objects.get(name)
        if o: bpy.data.objects.remove(o)
    for name in [m.name for m in meshes]:
        o = bpy.data.objects.get(name)
        if o: bpy.data.objects.remove(o)

def main():
    setup_render()
    for wid in IDS:
        render_weapon(wid)

if __name__ == "__main__":
    main()