extends SceneTree
func _init() -> void:
	probe()
	quit()
func aabb_of(n: Node, xf: Transform3D, out: Array) -> void:
	var t := xf
	if n is Node3D:
		t = xf * (n as Node3D).transform
	if n is MeshInstance3D:
		var mi := n as MeshInstance3D
		var ab: AABB = t * mi.get_aabb()
		out.append([mi.name, ab])
	for c in n.get_children():
		aabb_of(c, t, out)
func probe() -> void:
	for path in ["res://raw/hangar/hangar.glb", "res://raw/weapons/f14.glb", "res://raw/weapons/fattah.glb", "res://raw/weapons/ym3.glb", "res://raw/weapons/maham2.glb"]:
		var b := FileAccess.get_file_as_bytes(path)
		var doc := GLTFDocument.new(); var st := GLTFState.new()
		var err := doc.append_from_buffer(b, "res://raw/", st)
		var root: Node3D = doc.generate_scene(st)
		var out := []
		aabb_of(root, Transform3D.IDENTITY, out)
		var total := AABB()
		var first := true
		for e in out:
			var ab: AABB = e[1]
			total = ab if first else total.merge(ab)
			first = false
			if path.ends_with("hangar.glb"):
				print("  H ", e[0], " pos=", ab.position.snapped(Vector3(0.01,0.01,0.01)), " size=", ab.size.snapped(Vector3(0.01,0.01,0.01)))
		print(path, " err=", err, " total pos=", total.position.snapped(Vector3(0.01,0.01,0.01)), " size=", total.size.snapped(Vector3(0.01,0.01,0.01)), " meshes=", out.size())
		if path.ends_with("f14.glb"):
			for c in root.get_children(): print(" child ", c, " ", c.get_class())
			for m in root.find_children("*", "MeshInstance3D", true, false):
				var mi := m as MeshInstance3D
				for s in mi.mesh.get_surface_count():
					var mat = mi.mesh.surface_get_material(s)
					print("  surf ", s, " ", mat, " ", (mat as StandardMaterial3D).albedo_color if mat is StandardMaterial3D else "")
		root.free()
