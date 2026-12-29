extends SceneTree
func _init() -> void:
	await process_frame
	await process_frame
	await process_frame
	var img := root.get_texture().get_image()
	print("img size=", img.get_size(), " window=", root.size, " visible=", root.get_visible_rect().size, " out_size=", root.get_window().get_output_size() if root.get_window().has_method("get_output_size") else "?", " screen_scale=", DisplayServer.screen_get_scale(), " ds_scale=", DisplayServer.screen_get_dpi())
	img.save_png("/tmp/opencode/probe_root.png")
	quit()
