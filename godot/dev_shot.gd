extends SceneTree
# Dev-only harness: boots the real main scene, drives it to a state, saves a screenshot.
# Usage: xvfb-run ... godot --path . --resolution 1280x720 --audio-driver Dummy --script res://dev_shot.gd -- out.png mode [args...]

var _main: Node
var _t0: int


func _init() -> void:
	call_deferred("_run")


func _wait(sec: float) -> void:
	await create_timer(sec).timeout


func _shot(path: String) -> void:
	await process_frame
	await process_frame
	var img := root.get_texture().get_image()
	img.save_png(path)
	print("[shot] ", path, " ", img.get_size())


func _find_btn(n: Node, text: String) -> Button:
	if n is Button:
		var l: Variant = (n as Button).get_meta("label", null)
		if l is Label and (l as Label).text == text:
			return n as Button
	for c in n.get_children():
		var r := _find_btn(c, text)
		if r != null:
			return r
	return null


func _run() -> void:
	_t0 = Time.get_ticks_msec()
	var args := OS.get_cmdline_user_args()
	var out := str(args[0]) if args.size() > 0 else "/tmp/opencode/shot.png"
	var mode := str(args[1]) if args.size() > 1 else "menu"
	var arg2 := str(args[2]) if args.size() > 2 else ""

	_main = load("res://scenes/main.tscn").instantiate()
	root.add_child(_main)
	if mode == "boot":
		await _wait(0.15)
		await _shot(out)
		quit()
		return
	# wait for boot overlay to finish
	await _wait(1.5)
	if mode == "menu":
		await _shot(out)
		quit()
		return
	if mode == "armory" or mode == "armory_cat" or mode == "details" or mode == "buy":
		var menu := _main.get_node("MenuScreen")
		menu.armory_requested.emit()
		await _wait(0.9)
		var arm := _main.get_node("ArmoryScreen")
		if arg2 != "" and mode == "armory":
			# select weapon id via internal method
			arm.call("_select", arg2, true)
			await _wait(0.6)
		if mode == "armory_cat":
			# arg2 = category or armed weapon id
			arm.call("_apply_filter", arg2, true)
			await _wait(0.6)
		if mode == "details":
			arm.call("_select", arg2, true)
			await _wait(0.3)
			arm.info_requested.emit(arg2)
			await _wait(0.5)
		if mode == "buy":
			arm.call("_select", arg2, true)
			await _wait(0.3)
			arm.buy_requested.emit(arg2)
			await _wait(0.5)
		await _shot(out)
		quit()
		return
	if mode.begins_with("modal:"):
		var kind := mode.substr(6)
		_main.call("_open_modal", kind, {})
		await _wait(0.5)
		await _shot(out)
		quit()
		return
	if mode == "tour":
		var menu := _main.get_node("MenuScreen")
		menu.armory_requested.emit()
		await _wait(0.9)
		var arm := _main.get_node("ArmoryScreen")
		var ids: PackedStringArray = arg2.split(",") if arg2 != "" else PackedStringArray()
		var outbase: String = out.trim_suffix(".png")
		for id in ids:
			arm.call("_select", id, true)
			await _wait(0.7)
			await _shot("%s_%s.png" % [outbase, id])
		quit()
		return
	if mode == "settings_tab":
		_main.call("_open_modal", "settings")
		await _wait(0.4)
		await _shot(out)
		quit()
		return
	await _shot(out)
	quit()
