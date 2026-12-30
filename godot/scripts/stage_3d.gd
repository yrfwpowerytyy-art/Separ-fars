extends Control
## 3D Hangar stage with free camera rotation.
## Replaces the static stage.gd.

const FOCUS_LEFT := 168.0
const FOCUS_RIGHT_PAD := 50.0
const FOCUS_TOP := 62.0
const FOCUS_BOTTOM_PAD := 108.0
const FIT_MARGIN := 1.0
const WEAPON_TARGET_SIZE := 3.6
const STEEL_DIR := "res://raw/materials/black_steel/"

var _viewport: SubViewport
var _tex: TextureRect
var _camera: Camera3D
var _pivot: Node3D
var _weapon: Node3D
var _env: WorldEnvironment
var _light_key: DirectionalLight3D
var _light_fill: DirectionalLight3D
var _light_door: OmniLight3D
var _light_spot: SpotLight3D
var _contact: MeshInstance3D

var _active: bool = false
var _quality: String = "med"
var _px: Vector2i = Vector2i(1024, 576)
var _theta: float = 2.0
var _phi: float = 0.3
var _tilt: float = 0.0
var _look_target: Vector3 = Vector3.ZERO
var _fit_base: float = 3.0
var _shadow_spread: float = 4.0
var _cam_zoom: float = 1.0
var _cam_rot_x: float = 0.0
var _cam_rot_y: float = 0.0
var _drag_on: bool = false
var _drag_last: Vector2 = Vector2.ZERO

var last_load_ms: float = 0.0
var hangar_load_ms: float = 0.0
var _steel_mat: StandardMaterial3D
var _glass_mat: StandardMaterial3D
var _dark_mat: StandardMaterial3D


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	_build_viewport()
	_build_world()
	_load_hangar()


func _build_viewport() -> void:
	_viewport = SubViewport.new()
	_viewport.own_world_3d = true
	_viewport.transparent_bg = false
	_viewport.msaa_3d = Viewport.MSAA_DISABLED
	_viewport.use_debanding = true
	_viewport.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(_viewport)
	_tex = TextureRect.new()
	_tex.texture = _viewport.get_texture()
	_tex.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_tex.stretch_mode = TextureRect.STRETCH_SCALE
	_tex.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(_tex)


func _build_world() -> void:
	_pivot = Node3D.new()
	_viewport.add_child(_pivot)
	_camera = Camera3D.new()
	_camera.fov = 28.0
	_camera.near = 0.08
	_camera.far = 90.0
	_camera.current = true
	_pivot.add_child(_camera)
	_env = WorldEnvironment.new()
	_env.environment = _build_environment()
	_viewport.add_child(_env)
	# Lights — three-point studio rig around the (normalised, origin-centred) weapon
	_light_key = DirectionalLight3D.new()
	_light_key.light_color = Color("fff0dc")
	_light_key.light_energy = 1.35
	_light_key.rotation_degrees = Vector3(-46.0, -34.0, 0.0)
	_light_key.shadow_enabled = true
	_light_key.directional_shadow_max_distance = 26.0
	_viewport.add_child(_light_key)
	_light_fill = DirectionalLight3D.new()
	_light_fill.light_color = Color("a9c3dd")
	_light_fill.light_energy = 0.55
	_light_fill.rotation_degrees = Vector3(-18.0, 138.0, 0.0)
	_viewport.add_child(_light_fill)
	_light_door = OmniLight3D.new()
	_light_door.light_color = Color("ffcf96")
	_light_door.light_energy = 2.2
	_light_door.omni_range = 20.0
	_light_door.omni_attenuation = 1.4
	_light_door.position = Vector3(4.5, 2.4, 4.5)
	_viewport.add_child(_light_door)
	_light_spot = SpotLight3D.new()
	_light_spot.light_color = Color("fff4e4")
	_light_spot.light_energy = 4.0
	_light_spot.spot_range = 24.0
	_light_spot.spot_angle = 34.0
	_light_spot.spot_attenuation = 1.2
	_light_spot.position = Vector3(-2.0, 4.6, 5.6)
	_light_spot.look_at_from_position(_light_spot.position, Vector3(0, 0, 0), Vector3.UP)
	_viewport.add_child(_light_spot)
	_contact = MeshInstance3D.new()
	_contact.mesh = PlaneMesh.new()
	_contact.mesh.size = Vector2(1, 1)
	var sm := StandardMaterial3D.new()
	sm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	sm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	sm.albedo_color = Color(0, 0, 0, 0.0)
	sm.cull_mode = BaseMaterial3D.CULL_DISABLED
	_contact.material_override = sm
	_contact.position = Vector3(0, -1.388, 0)
	_contact.scale = Vector3(4, 1, 4)
	_contact.visible = false
	_viewport.add_child(_contact)


func _build_environment() -> Environment:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("#080a09")
	# Studio-like sky for metallic reflections (the hangar itself fills most of the frame)
	var sky := Sky.new()
	var sm := ProceduralSkyMaterial.new()
	sm.sky_top_color = Color("#1a2026")
	sm.sky_horizon_color = Color("#7d7568")
	sm.ground_horizon_color = Color("#34332d")
	sm.ground_bottom_color = Color("#070908")
	sm.sky_curve = 0.18
	sm.ground_curve = 0.08
	sm.sun_angle_max = 6.0
	sm.sun_curve = 0.1
	sky.sky_material = sm
	sky.radiance_size = Sky.RADIANCE_SIZE_128
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.62
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 1.05
	env.tonemap_white = 1.25
	return env


func _raw_image_texture(path: String, mipmaps: bool = true) -> ImageTexture:
	var bytes := FileAccess.get_file_as_bytes(path)
	var img := Image.new()
	var err := ERR_UNAVAILABLE
	var ext := path.get_extension().to_lower()
	if ext == "png":
		err = img.load_png_from_buffer(bytes)
	elif ext == "webp":
		err = img.load_webp_from_buffer(bytes)
	elif ext == "jpg" or ext == "jpeg":
		err = img.load_jpg_from_buffer(bytes)
	if err != OK:
		push_warning("stage texture failed: %s" % path)
		return null
	if mipmaps:
		img.generate_mipmaps()
	return ImageTexture.create_from_image(img)


func _steel_material() -> StandardMaterial3D:
	if _steel_mat != null:
		return _steel_mat
	var m := StandardMaterial3D.new()
	m.resource_name = "BlackScratchedSteel"
	m.albedo_texture = _raw_image_texture(STEEL_DIR + "albedo.png")
	m.normal_enabled = true
	m.normal_texture = _raw_image_texture(STEEL_DIR + "normal.png")
	m.normal_scale = 0.85
	var orm := _raw_image_texture(STEEL_DIR + "orm.png")
	m.roughness = 1.0
	m.roughness_texture = orm
	m.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN
	m.metallic = 1.0
	m.metallic_texture = orm
	m.metallic_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_BLUE
	m.ao_enabled = true
	m.ao_texture = orm
	m.ao_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_RED
	m.ao_light_affect = 0.35
	m.uv1_triplanar = true
	m.uv1_triplanar_sharpness = 3.0
	m.uv1_scale = Vector3(0.72, 0.72, 0.72)
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	_steel_mat = m
	return m


func _glass_material() -> StandardMaterial3D:
	if _glass_mat != null:
		return _glass_mat
	var m := StandardMaterial3D.new()
	m.resource_name = "CanopyGlass"
	m.albedo_color = Color(0.045, 0.075, 0.095)
	m.metallic = 0.92
	m.roughness = 0.06
	m.metallic_specular = 0.85
	_glass_mat = m
	return m


func _dark_material() -> StandardMaterial3D:
	if _dark_mat != null:
		return _dark_mat
	var m := StandardMaterial3D.new()
	m.resource_name = "DarkSteel"
	m.albedo_color = Color(0.018, 0.019, 0.022)
	m.metallic = 0.72
	m.roughness = 0.46
	_dark_mat = m
	return m


func _apply_stage_materials(node: Node) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh != null:
			for si in mi.mesh.get_surface_count():
				var src: Material = mi.mesh.surface_get_material(si)
				if src == null:
					continue
				var nm := src.resource_name
				if nm.begins_with("SP_Body"):
					mi.mesh.surface_set_material(si, _steel_material())
				elif nm.begins_with("SP_Glass"):
					mi.mesh.surface_set_material(si, _glass_material())
				elif nm.begins_with("SP_Dark"):
					mi.mesh.surface_set_material(si, _dark_material())
	for c in node.get_children():
		_apply_stage_materials(c)


func _load_hangar() -> void:
	var t0 := Time.get_ticks_msec()
	# Load hangar GLB
	var bytes := FileAccess.get_file_as_bytes("res://raw/hangar/hangar.glb")
	var doc := GLTFDocument.new()
	var state := GLTFState.new()
	var err := doc.append_from_buffer(bytes, "res://raw/hangar/", state)
	if err != OK:
		push_warning("hangar GLB failed: %s" % err)
		return
	var scene := doc.generate_scene(state)
	_viewport.add_child(scene)
	hangar_load_ms = float(Time.get_ticks_msec() - t0)
	print("[stage] hangar loaded in %d ms" % int(hangar_load_ms))


func _focus_rect() -> Rect2:
	var w := maxf(320.0, self.size.x)
	var h := maxf(200.0, self.size.y)
	var x0 := FOCUS_LEFT
	var x1 := maxf(x0 + 140.0, w - FOCUS_RIGHT_PAD)
	var y0 := FOCUS_TOP
	var y1 := maxf(y0 + 120.0, h - FOCUS_BOTTOM_PAD)
	return Rect2(x0, y0, x1 - x0, y1 - y0)


func _fit_distance(pts: PackedVector3Array) -> float:
	if pts.is_empty():
		return 6.2
	var fr: Rect2 = _focus_rect()
	var fw: float = fr.size.x / self.size.x * FIT_MARGIN
	var fh: float = fr.size.y / self.size.y * FIT_MARGIN
	var asp: float = float(_px.x) / float(_px.y)
	var tV: float = tan(deg_to_rad(28.0 * 0.5))
	var tH: float = tV * asp
	var ax: float = fw * tH
	var ay: float = fh * tV
	# Camera basis at the current orbit angles (identity zoom / tilt)
	var cp := cos(_phi)
	var u := Vector3(-cp * cos(_theta), sin(_phi), cp * sin(_theta)).normalized()
	var r := Vector3(u.z, 0.0, -u.x).normalized()
	var up_c := u.cross(r).normalized()
	var D := 1.2
	for p in pts:
		var along := p.dot(u)
		D = maxf(D, along + absf(p.dot(r)) / ax)
		D = maxf(D, along + absf(p.dot(up_c)) / ay)
	return clampf(D, 1.2, 40.0)


func _camera_axes() -> Array:
	var cp := cos(_phi)
	var u := Vector3(-cp * cos(_theta), sin(_phi), cp * sin(_theta)).normalized()
	var r := Vector3(u.z, 0.0, -u.x).normalized()
	return [u, r, u.cross(r).normalized()]


func _compute_pan(d: float) -> Vector3:
	# Shift the view so the model is centred inside the focus rect rather than
	# the raw screen centre (the UI panels and top/bottom bars are asymmetric).
	var fr := _focus_rect()
	var fc := fr.position + fr.size * 0.5
	var w := maxf(1.0, self.size.x)
	var h := maxf(1.0, self.size.y)
	var dx := (fc.x - w * 0.5) / (w * 0.5)
	var dy := (h * 0.5 - fc.y) / (h * 0.5)
	var tV := tan(deg_to_rad(28.0 * 0.5))
	var tH := tV * float(_px.x) / float(_px.y)
	var axes := _camera_axes()
	var r: Vector3 = axes[1]
	var up_c: Vector3 = axes[2]
	return -r * (dx * d * tH) - up_c * (dy * d * tV)


func set_active(v: bool) -> void:
	_active = v
	if v:
		request_render()
	else:
		_viewport.render_target_update_mode = SubViewport.UPDATE_DISABLED


func set_quality(q: String) -> void:
	_quality = q
	_apply_quality()
	request_render()


func _apply_quality() -> void:
	var cfg: Dictionary = {"low": {"shadow": false, "msaa": 0}, "med": {"shadow": true, "msaa": 0}, "high": {"shadow": true, "msaa": 2}}
	var c: Dictionary = cfg.get(_quality, cfg["med"])
	_light_key.shadow_enabled = bool(c["shadow"])
	_viewport.msaa_3d = int(c["msaa"])


func set_px_size(px: Vector2i) -> void:
	_px = Vector2i(clampi(px.x, 160, 2560), clampi(px.y, 90, 1440))
	_viewport.size = _px
	_look_target = _compute_pan(_fit_base)
	_apply_camera()
	request_render()


func request_render() -> void:
	if not _active or _viewport == null:
		return
	_viewport.render_target_update_mode = SubViewport.UPDATE_ONCE


func show_weapon(w: Dictionary) -> void:
	var t0 := Time.get_ticks_msec()
	var id := str(w.get("id", ""))
	if id == "":
		return
	# Clear previous
	if _weapon:
		_pivot.remove_child(_weapon)
		_weapon.queue_free()
		_weapon = null
	# Load new
	var path := "res://raw/weapons/%s.glb" % id
	var bytes := FileAccess.get_file_as_bytes(path)
	var doc := GLTFDocument.new()
	var state := GLTFState.new()
	var err := doc.append_from_buffer(bytes, "res://raw/weapons/", state)
	if err != OK:
		push_warning("weapon %s failed: %s" % [id, err])
		return
	var scene := doc.generate_scene(state)
	if scene == null:
		return
	_apply_stage_materials(scene)
	# Measure raw bounds (all vertices, in scene space)
	var raw_meshes: Array = []
	_collect_meshes(scene, scene.transform if scene is Node3D else Transform3D.IDENTITY, raw_meshes)
	var mn := Vector3(INF, INF, INF)
	var mx := Vector3(-INF, -INF, -INF)
	for item in raw_meshes:
		var rmi: MeshInstance3D = item[0]
		var rxf: Transform3D = item[1]
		var rm: Mesh = rmi.mesh
		for si in rm.get_surface_count():
			var arr := rm.surface_get_arrays(si)
			if arr.size() > 0 and arr[0] is PackedVector3Array:
				for v in (arr[0] as PackedVector3Array):
					var p := rxf * v
					mn = mn.min(p)
					mx = mx.max(p)
	if mn.x > mx.x:
		mn = Vector3(-1, -1, -1)
		mx = Vector3(1, 1, 1)
	# Normalise every weapon to the same display size around the origin so that
	# camera framing, lighting and contact positioning are consistent.
	var centre := (mn + mx) * 0.5
	var dims := mx - mn
	var max_dim := maxf(dims.x, maxf(dims.y, dims.z))
	var s := WEAPON_TARGET_SIZE / maxf(max_dim, 0.001)
	var cat := str(w.get("category", ""))
	var holder := Node3D.new()
	holder.name = "WeaponHolder"
	holder.add_child(scene)
	holder.scale = Vector3.ONE * s
	holder.rotation = _display_pose(cat)
	holder.position = -centre * s
	_weapon = holder
	_pivot.add_child(_weapon)
	# Measure normalised bounds for camera fit
	var meshes: Array = []
	_collect_meshes(_weapon, _weapon.transform, meshes)
	var pts := PackedVector3Array()
	for item in meshes:
		var mi: MeshInstance3D = item[0]
		var xf: Transform3D = item[1]
		var m: Mesh = mi.mesh
		for si in m.get_surface_count():
			var arr := m.surface_get_arrays(si)
			if arr.size() > 0 and arr[0] is PackedVector3Array:
				for v in (arr[0] as PackedVector3Array):
					pts.append(xf * v)
	_fit_base = _fit_distance(pts)
	_look_target = _compute_pan(_fit_base)
	_tilt = 0.0
	_pivot.position = Vector3.ZERO
	_pivot.rotation = Vector3.ZERO
	_apply_camera()
	_apply_contact()
	request_render()
	last_load_ms = float(Time.get_ticks_msec() - t0)
	print("[stage] weapon %s ready in %d ms (dist %.2f)" % [id, int(last_load_ms), _fit_base])


func _display_pose(cat: String) -> Vector3:
	# Models are exported with nose on +Z, wings on X, top on +Y.
	# Pose them for a three-quarter hero view from the current camera orbit.
	if cat == "fighters":
		return Vector3(-0.12, -0.30, -0.52)
	if cat == "missiles":
		return Vector3(-0.50, 1.45, 0.35)
	return Vector3(0.0, 0.0, 0.0)


func _collect_meshes(node: Node, xf: Transform3D, out: Array) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh and mi.mesh.get_surface_count() > 0:
			out.append([mi, xf])
	for c in node.get_children():
		var nxf := xf
		if c is Node3D:
			nxf = xf * c.transform
		_collect_meshes(c, nxf, out)


func _apply_camera() -> void:
	var d := _fit_base * _cam_zoom
	var cp := cos(_phi)
	var sp := sin(_phi)
	var u := Vector3(-cp * cos(_theta), sp, cp * sin(_theta))
	_camera.position = _look_target + u * d
	_camera.look_at(_look_target, Vector3.UP)
	_camera.rotation.x += _cam_rot_x
	_camera.rotation.y += _cam_rot_y


func _apply_contact() -> void:
	_contact.visible = true
	_contact.position = Vector3(_look_target.x, -1.388, _look_target.z)
	_contact.scale = Vector3(_shadow_spread, 1, _shadow_spread)


func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.button_index == MOUSE_BUTTON_LEFT:
			if mb.pressed:
				_drag_on = true
				_drag_last = mb.position
			else:
				_drag_on = false
	elif event is InputEventMouseMotion:
		var mm := event as InputEventMouseMotion
		if _drag_on:
			var dx := mm.position.x - _drag_last.x
			var dy := mm.position.y - _drag_last.y
			_drag_last = mm.position
			_cam_rot_y += dx * 0.005
			_cam_rot_x += dy * 0.005
			_cam_rot_x = clampf(_cam_rot_x, -0.5, 0.5)
			_apply_camera()
			request_render()
	elif event is InputEventKey:
		var k := event as InputEventKey
		if k.pressed and not k.echo:
			if k.keycode == KEY_PLUS or k.keycode == KEY_EQUAL:
				_cam_zoom *= 1.1
				_apply_camera()
				request_render()
			elif k.keycode == KEY_MINUS:
				_cam_zoom /= 1.1
				_apply_camera()
				request_render()
