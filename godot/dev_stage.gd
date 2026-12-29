extends SceneTree
# Dev-only: stage lighting/material experiments at a small size.
# Usage: xvfb-run ... godot --path . --resolution 844x390 --script res://dev_stage.gd -- <weapon> <outprefix> <scenario>

var _stage: Control
var _out: String


func _init() -> void:
	call_deferred("_run")


func _snap(tag: String) -> void:
	_stage.call("request_render")
	await process_frame
	await process_frame
	var img := root.get_texture().get_image()
	img.save_png("%s_%s.png" % [_out, tag])
	print("[snap] ", tag)


func _run() -> void:
	var args := OS.get_cmdline_user_args()
	var wid := str(args[0]) if args.size() > 0 else "f14"
	_out = str(args[1]) if args.size() > 1 else "/tmp/opencode/stage"
	var scen := str(args[2]) if args.size() > 2 else "lights"
	_stage = load("res://scripts/stage.gd").new()
	root.add_child(_stage)
	_stage.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	await process_frame
	_stage.call("set_quality", "low")
	var sz := root.get_visible_rect().size
	print("logical size=", sz, " win=", DisplayServer.window_get_size())
	_stage.call("set_px_size", Vector2i(int(sz.x), int(sz.y)))
	var raw: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://raw/data/weapons.json"))
	var weapon: Dictionary = {}
	for w in (raw as Dictionary).get("weapons", []):
		if str((w as Dictionary).get("id", "")) == wid:
			weapon = w
	_stage.call("set_active", true)
	_stage.call("show_weapon", weapon)
	await _snap("base")
	var env: Environment = _stage.get("_env")
	var key: DirectionalLight3D = _stage.get("_key")
	var fill: DirectionalLight3D = _stage.get("_fill")
	var door: OmniLight3D = _stage.get("_door")
	var spot: SpotLight3D = _stage.get("_spot")
	if scen == "lights":
		# variant A: neutral-warm key, cool fill, dimmer warm practicals
		key.light_color = Color("fff3e2")
		key.light_energy = 0.95
		fill.light_color = Color("b9c9d6")
		fill.light_energy = 0.34
		door.light_color = Color("ffd6a0")
		door.light_energy = 0.9
		spot.light_color = Color("fff2df")
		spot.light_energy = 2.0
		env.tonemap_exposure = 1.0
		await _snap("A")
		# variant B: brighter, still neutral
		key.light_energy = 1.15
		fill.light_energy = 0.42
		spot.light_energy = 2.6
		env.tonemap_exposure = 1.08
		await _snap("B")
		# variant C: dimmer moodier
		key.light_energy = 0.80
		fill.light_energy = 0.26
		spot.light_energy = 1.5
		env.tonemap_exposure = 0.96
		await _snap("C")
	elif scen == "phi":
		key.light_color = Color("fff3e2")
		key.light_energy = 0.95
		fill.light_color = Color("b9c9d6")
		fill.light_energy = 0.34
		door.light_color = Color("ffd6a0")
		door.light_energy = 0.9
		spot.light_color = Color("fff2df")
		spot.light_energy = 2.0
		env.tonemap_exposure = 1.0
		for ph in [0.24, 0.14, 0.02, -0.06]:
			_stage.set("_phi", ph)
			_stage.call("_apply_camera")
			await _snap("phi%s" % str(ph).replace(".", "_").replace("-", "m"))
	quit()
