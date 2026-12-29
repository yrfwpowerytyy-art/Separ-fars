extends Node3D
# آزمون بارگذاری منابع خام (GLB/فونت/تصویر) در زمان اجرا و رندر یک فریم

func _ready() -> void:
	var t0 := Time.get_ticks_msec()
	# 1) GLB
	var glb := FileAccess.get_file_as_bytes("res://raw/hangar/hangar.glb")
	print("hangar bytes=", glb.size())
	var doc := GLTFDocument.new()
	var st := GLTFState.new()
	var err := doc.append_from_buffer(glb, "res://raw/hangar/", st)
	print("append err=", err)
	var hangar: Node3D = doc.generate_scene(st)
	add_child(hangar)
	print("hangar children=", hangar.get_child_count(), " ms=", Time.get_ticks_msec() - t0)
	# 2) weapon
	var wglb := FileAccess.get_file_as_bytes("res://raw/weapons/f14.glb")
	var wdoc := GLTFDocument.new()
	var wst := GLTFState.new()
	print("weapon append err=", wdoc.append_from_buffer(wglb, "res://raw/weapons/", wst))
	var weapon: Node3D = wdoc.generate_scene(wst)
	add_child(weapon)
	var meshes := weapon.find_children("*", "MeshInstance3D", true, false)
	print("weapon meshes=", meshes.size())
	# 3) font
	var fbytes := FileAccess.get_file_as_bytes("res://raw/fonts/Vazirmatn-Medium.ttf")
	var ff := FontFile.new()
	ff.data = fbytes
	var ferr := 0
	print("font err=", ferr, " name=", ff.get_font_name())
	# 4) image
	var ib := FileAccess.get_file_as_bytes("res://raw/menu/menu-bg.webp")
	var img := Image.new()
	print("img err=", img.load_webp_from_buffer(ib), " size=", img.get_size())

	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color("#101512")
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color("#9aa596")
	e.ambient_light_energy = 0.55
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	e.glow_enabled = false
	env.environment = e
	add_child(env)

	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-52, -35, 0)
	sun.light_energy = 1.6
	sun.light_color = Color("#ffe6c4")
	sun.shadow_enabled = true
	add_child(sun)

	var cam := Camera3D.new()
	cam.fov = 40
	cam.position = Vector3(3.6, 2.2, 4.4)
	add_child(cam)
	cam.look_at(Vector3(0, -0.6, 0))
	cam.current = true

	var lbl := Label.new()
	lbl.text = "سپرِ پارس — آزمایش بارگذاری"
	lbl.add_theme_font_override("font", ff)
	lbl.add_theme_font_size_override("font_size", 22)
	lbl.position = Vector2(30, 20)
	add_child(lbl)

	await get_tree().process_frame
	await get_tree().process_frame
	await get_tree().process_frame
	var img_out := get_viewport().get_texture().get_image()
	img_out.save_png("res://test-stage.png")
	print("saved shot ", img_out.get_size())
	get_tree().quit()
