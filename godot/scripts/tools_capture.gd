extends Node
## Dev-only capture harness: drives the real game shell and saves PNG screenshots.
## Usage: godot --path godot res://scenes/tools_capture.tscn -- <out_dir> [menu|armory|weapons|all]

var _main: Control
var _out_dir: String = "/tmp/shots"
var _mode: String = "all"


func _ready() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() > 0:
		_out_dir = args[0]
	if args.size() > 1:
		_mode = args[1]
	DirAccess.make_dir_recursive_absolute(_out_dir)
	# skip boot + transitions
	UI.reduce_motion = true
	_main = load("res://scenes/main.tscn").instantiate()
	add_child(_main)
	await _frames(6)
	if _mode in ["menu", "all"]:
		await _snap("menu")
	if _mode in ["armory", "weapons", "all"]:
		_main.call("_on_menu_armory")
		await _frames(12)
		await _snap("armory")
	if _mode == "all" or _mode == "weapons":
		var ids := ["f14", "mig29", "f4", "su24", "kowsar", "fattah", "kheibar", "emad", "sejjil", "soumar", "ym3", "maham1", "maham2", "maham3", "sadaf2"]
		var args2 := OS.get_cmdline_user_args()
		if args2.size() > 2:
			ids = Array(args2[2].split(","))
		var armory := _main.get_node("ArmoryScreen")
		for id in ids:
			armory.call("_select", id, false)
			await _frames(8)
			await _snap("weapon_" + id)
	get_tree().quit()


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _snap(name: String) -> void:
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	img.save_png("%s/%s.png" % [_out_dir, name])
	print("[capture] ", name, " ", img.get_size())
