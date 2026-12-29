extends Control
## Static 3D hangar stage for the armory («سپرِ پارس»).
## A SubViewport renders the hangar + one weapon once per change (no orbit, no auto-rotation),
## the result is shown behind the 2D armory UI. Camera framing is a port of js/armory-viewer.js.

const FOV := 28.0
const THETA_OFFSET := 1.15
const PAD_TOP := -1.4
const ZOOM := 1.0
const MAX_DIM := 2.32
## Free screen area (logical px) that the weapon is fitted into:
## right of the stats panel, left of the big next arrow, below the top bar, above the strip.
const FOCUS_LEFT := 162.0
const FOCUS_RIGHT_PAD := 46.0
const FOCUS_TOP := 26.0
const FOCUS_BOTTOM_PAD := 64.0
const FIT_MARGIN := 1.0

const QUALITY := {
	"low": {"shadow": false, "msaa": Viewport.MSAA_DISABLED},
	"med": {"shadow": true, "msaa": Viewport.MSAA_DISABLED},
	"high": {"shadow": true, "msaa": Viewport.MSAA_2X},
}

var _viewport: SubViewport
var _tex: TextureRect
var _world: Node3D
var _pivot: Node3D
var _raw: Node3D
var _camera: Camera3D
var _env_node: WorldEnvironment
var _env: Environment
var _key: DirectionalLight3D
var _fill: DirectionalLight3D
var _door: OmniLight3D
var _spot: SpotLight3D
var _contact: MeshInstance3D

var _quality: String = "med"
var _active: bool = false
var _px: Vector2i = Vector2i(1024, 576)
var _weapon: Dictionary = {}
var _current_id: String = ""
var _look_target: Vector3 = Vector3.ZERO
var _fit_base: float = 3.0
var _theta: float = 2.0
var _phi: float = 0.3
var _tilt: float = 0.0
var _fit_cache: Dictionary = {}
var _mat_cache: Dictionary = {}
var _grain_tex: ImageTexture
var _hangar_ready: bool = false

# diagnostics (exposed to the app for the QA overlay / logs)
var last_load_ms: float = 0.0
var hangar_load_ms: float = 0.0


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	clip_contents = true
	_build_grain()
	_build_viewport()
	_build_world()
	_load_hangar()


func _build_grain() -> void:
	# Subtle monochrome grain used as a roughness multiplier on flat PBR materials.
	var img := Image.create(96, 96, true, Image.FORMAT_RGBA8)
	var rng := RandomNumberGenerator.new()
	rng.seed = 1337
	for y in 96:
		for x in 96:
			var n := 0.78 + 0.18 * rng.randf() + 0.04 * sin(float(x) * 0.9) * cos(float(y) * 0.7)
			img.set_pixel(x, y, Color(n, n, n, 1.0))
	img.generate_mipmaps()
	_grain_tex = ImageTexture.create_from_image(img)


func _build_viewport() -> void:
	_viewport = SubViewport.new()
	_viewport.name = "StageViewport"
	_viewport.own_world_3d = true
	_viewport.transparent_bg = false
	_viewport.handle_input_locally = false
	_viewport.gui_disable_input = true
	_viewport.msaa_3d = Viewport.MSAA_DISABLED
	_viewport.screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED
	_viewport.use_debanding = true
	_viewport.positional_shadow_atlas_size = 1024
	_viewport.render_target_update_mode = SubViewport.UPDATE_DISABLED
	_viewport.render_target_clear_mode = SubViewport.CLEAR_MODE_ALWAYS
	_viewport.size = _px
	add_child(_viewport)

	_tex = TextureRect.new()
	_tex.name = "StageImage"
	_tex.texture = _viewport.get_texture()
	_tex.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_tex.stretch_mode = TextureRect.STRETCH_SCALE
	_tex.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_tex.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(_tex)


func _aim(node: Node3D, pos: Vector3, target: Vector3) -> void:
	node.transform = Transform3D(Basis(), pos).looking_at(target, Vector3.UP)


func _build_world() -> void:
	_world = Node3D.new()
	_world.name = "World"
	_viewport.add_child(_world)

	# --- environment: studio panorama for reflections/ambient, dark clear color, light fog ---
	var sky_mat := PanoramaSkyMaterial.new()
	var env_img := Image.new()
	env_img.load_png_from_buffer(FileAccess.get_file_as_bytes("res://raw/hangar/studio_env.png"))
	env_img.generate_mipmaps()
	var env_tex := ImageTexture.create_from_image(env_img)
	sky_mat.panorama = env_tex
	sky_mat.filter = true
	var sky := Sky.new()
	sky.sky_material = sky_mat
	sky.radiance_size = Sky.RADIANCE_SIZE_128
	sky.process_mode = Sky.PROCESS_MODE_REALTIME

	_env = Environment.new()
	_env.background_mode = Environment.BG_COLOR
	_env.background_color = Color("0c100e")
	_env.sky = sky
	_env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	_env.ambient_light_sky_contribution = 1.0
	_env.ambient_light_energy = 0.62
	_env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	_env.tonemap_mode = Environment.TONE_MAPPER_ACES
	_env.tonemap_exposure = 1.0
	_env.tonemap_white = 1.0
	_env.fog_enabled = true
	_env.fog_light_color = Color("101512")
	_env.fog_light_energy = 1.0
	_env.fog_density = 0.0115
	_env.fog_sky_affect = 0.0
	_env_node = WorldEnvironment.new()
	_env_node.environment = _env
	_world.add_child(_env_node)

	# --- lights (ported from armory-viewer.js) ---
	_key = DirectionalLight3D.new()
	_key.name = "KeyLight"
	_key.light_color = Color("fff3e2")
	_key.light_energy = 0.95
	_key.light_specular = 1.0
	_key.shadow_enabled = true
	_key.shadow_bias = 0.06
	_key.shadow_normal_bias = 1.2
	_key.shadow_blur = 1.4
	_key.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	_key.directional_shadow_max_distance = 26.0
	_world.add_child(_key)
	_aim(_key, Vector3(4.2, 7.5, 5.8), Vector3.ZERO)

	_fill = DirectionalLight3D.new()
	_fill.name = "FillLight"
	_fill.light_color = Color("b9c9d6")
	_fill.light_energy = 0.34
	_fill.light_specular = 0.35
	_fill.shadow_enabled = false
	_world.add_child(_fill)
	_aim(_fill, Vector3(-5.5, 3.2, 6.0), Vector3.ZERO)

	_door = OmniLight3D.new()
	_door.name = "DoorGlow"
	_door.light_color = Color("ffd6a0")
	_door.light_energy = 0.9
	_door.light_specular = 1.0
	_door.omni_range = 17.0
	_door.omni_attenuation = 1.2
	_door.shadow_enabled = false
	_door.position = Vector3(0, 2.6, -8.6)
	_world.add_child(_door)

	_spot = SpotLight3D.new()
	_spot.name = "PadSpot"
	_spot.light_color = Color("fff2df")
	_spot.light_energy = 2.0
	_spot.light_specular = 1.2
	_spot.spot_range = 16.0
	_spot.spot_angle = 34.0
	_spot.spot_angle_attenuation = 0.7
	_spot.spot_attenuation = 1.0
	_spot.shadow_enabled = false
	_world.add_child(_spot)
	_aim(_spot, Vector3(-1.4, 5.6, 3.0), Vector3(0, -0.2, 0.2))

	# --- soft contact shadow above the display pad ---
	_contact = MeshInstance3D.new()
	_contact.name = "ContactShadow"
	var pm := PlaneMesh.new()
	pm.size = Vector2(1, 1)
	_contact.mesh = pm
	var sm := StandardMaterial3D.new()
	sm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	sm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	sm.albedo_texture = UI.gradient_tex(
		[Color(0, 0, 0, 0.72), Color(0, 0, 0, 0.42), Color(0, 0, 0, 0.11), Color(0, 0, 0, 0.0)],
		[0.0, 0.30, 0.62, 1.0], false, true, Vector2(0.5, 0.5))
	sm.albedo_color = Color(1, 1, 1, 1)
	sm.cull_mode = BaseMaterial3D.CULL_DISABLED
	sm.disable_receive_shadows = true
	sm.render_priority = 1
	_contact.material_override = sm
	_contact.position = Vector3(0, PAD_TOP + 0.012, 0)
	_contact.scale = Vector3(4.0, 1.0, 4.0)
	_contact.visible = false
	_world.add_child(_contact)

	_pivot = Node3D.new()
	_pivot.name = "WeaponPivot"
	_world.add_child(_pivot)

	_camera = Camera3D.new()
	_camera.name = "StageCamera"
	_camera.fov = FOV
	_camera.near = 0.08
	_camera.far = 90.0
	_camera.keep_aspect = Camera3D.KEEP_HEIGHT
	_camera.current = true
	_world.add_child(_camera)
	_apply_quality()


func _tune_hangar_mat(src: Material) -> Material:
	if src == null or not (src is StandardMaterial3D):
		return src
	if _mat_cache.has(src):
		return _mat_cache[src]
	var st: StandardMaterial3D = (src as StandardMaterial3D).duplicate()
	if st.resource_name == "LampGlow":
		st.emission_enabled = true
		st.emission = st.albedo_color
		st.emission_energy_multiplier = 2.6
	else:
		# slightly calmer reflections on the bay so the weapon stays the hero
		if st.metallic > 0.35:
			st.metallic = 0.35
		st.roughness = clampf(st.roughness, 0.42, 0.95)
	_mat_cache[src] = st
	return st


func _load_hangar() -> void:
	var t0 := Time.get_ticks_msec()
	var bytes := FileAccess.get_file_as_bytes("res://raw/hangar/hangar.glb")
	var doc := GLTFDocument.new()
	var state := GLTFState.new()
	var err := doc.append_from_buffer(bytes, "res://raw/hangar/", state)
	if err != OK:
		push_warning("hangar GLB failed to parse: %s" % str(err))
		return
	var scene: Node = doc.generate_scene(state)
	if scene == null:
		push_warning("hangar scene is null")
		return
	var root := Node3D.new()
	root.name = "Hangar"
	root.add_child(scene)
	_world.add_child(root)
	# material pass
	for m in root.find_children("*", "MeshInstance3D", true, false):
		var mi := m as MeshInstance3D
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		if mi.mesh == null:
			continue
		for si in mi.mesh.get_surface_count():
			var mat := mi.mesh.surface_get_material(si)
			if mat != null:
				mi.set_surface_override_material(si, _tune_hangar_mat(mat))
	_hangar_ready = true
	hangar_load_ms = float(Time.get_ticks_msec() - t0)
	print("[stage] hangar loaded in %d ms" % int(hangar_load_ms))


# ------------------------------------------------------------------ public API

func set_active(v: bool) -> void:
	_active = v
	if v:
		request_render()
	else:
		_viewport.render_target_update_mode = SubViewport.UPDATE_DISABLED


func set_quality(q: String) -> void:
	if not QUALITY.has(q):
		q = "med"
	if _quality == q and _camera != null:
		return
	_quality = q
	if _camera != null:
		_apply_quality()
		request_render()


func _apply_quality() -> void:
	var cfg: Dictionary = QUALITY.get(_quality, QUALITY["med"])
	_key.shadow_enabled = bool(cfg["shadow"])
	_viewport.msaa_3d = int(cfg["msaa"])
	# small exposure lift on low (no shadows) so weapons don't read flat
	_env.tonemap_exposure = 1.0 if _quality != "low" else 1.06


func set_px_size(px: Vector2i) -> void:
	px.x = clampi(px.x, 160, 2560)
	px.y = clampi(px.y, 90, 1440)
	if px == _px:
		return
	_px = px
	_viewport.size = _px
	if _raw != null:
		_apply_camera_from_cache()
	request_render()


func request_render() -> void:
	if not _active or _viewport == null:
		return
	_viewport.render_target_update_mode = SubViewport.UPDATE_ONCE


func current_id() -> String:
	return _current_id


func clear_weapon() -> void:
	if _raw != null:
		_pivot.remove_child(_raw)
		_raw.queue_free()
		_raw = null
	_contact.visible = false
	_current_id = ""
	_weapon = {}


## Load and show a weapon from the armory data dictionary.
func show_weapon(w: Dictionary) -> void:
	var t0 := Time.get_ticks_msec()
	var id: String = str(w.get("id", ""))
	if id == "":
		return
	if id == _current_id and _raw != null:
		return
	_current_id = id
	_weapon = w
	if _raw != null:
		_pivot.remove_child(_raw)
		_raw.queue_free()
		_raw = null
	_mat_cache.clear()
	var path := "res://raw/weapons/%s.glb" % id
	var bytes := FileAccess.get_file_as_bytes(path)
	var doc := GLTFDocument.new()
	var state := GLTFState.new()
	var err := doc.append_from_buffer(bytes, "res://raw/weapons/", state)
	if err != OK:
		push_warning("weapon %s failed to parse: %s" % [id, str(err)])
		return
	var scene: Node = doc.generate_scene(state)
	if not (scene is Node3D):
		push_warning("weapon %s scene is not Node3D" % id)
		return
	_raw = scene as Node3D
	_raw.name = "WeaponRaw"
	_pivot.add_child(_raw)
	_pivot.position = Vector3.ZERO
	_pivot.basis = Basis.IDENTITY

	var cat: String = str(w.get("category", "missiles"))
	_tilt = -0.118 if cat == "missiles" else (-0.035 if cat == "fighters" else 0.0)
	var view: Dictionary = w.get("view", {}) if w.get("view", {}) is Dictionary else {}
	_theta = float(view.get("theta", 0.44))
	if cat == "fighters":
		# low hero angle: slightly below/at eye level looking a touch upward, hangar bay behind
		_phi = clampf(float(view.get("phi", 0.33)) * 0.32, 0.06, 0.14)
	elif cat == "mines":
		# mines are squat/wide; use a slightly higher camera so the bay fits vertically
		_phi = clampf(float(view.get("phi", 0.42)) * 0.55, 0.22, 0.28)
	else:
		_phi = clampf(float(view.get("phi", 0.28)), 0.2, 0.4)

	if _fit_cache.has(id):
		var c: Dictionary = _fit_cache[id]
		_look_target = c["target"]
		_fit_base = float(c["dist"])
		_base_y = float(c["base_y"])
		_shadow_spread = float(c["spread"])
		_pivot.position = Vector3(0, _base_y, 0)
		_pivot.rotation = Vector3(_tilt, 0, 0)
		_raw.scale = Vector3.ONE * float(c["scale"])
		_raw.position = c["offset"]
		_apply_fit_materials()
		_apply_contact()
		_apply_camera()
		last_load_ms = float(Time.get_ticks_msec() - t0)
		request_render()
		return

	# ---- first time for this weapon: measure, scale, place on the pad, sample points ----
	var meshes: Array = []
	_collect_meshes(_raw, Transform3D.IDENTITY, meshes)
	if meshes.is_empty():
		push_warning("weapon %s has no meshes" % id)
		return
	var aabb := AABB()
	var first := true
	var total_verts := 0
	for item in meshes:
		var mi: MeshInstance3D = item[0]
		var xf: Transform3D = item[1]
		var m: Mesh = mi.mesh
		var ma: AABB = xf * mi.get_aabb()
		if first:
			aabb = ma
			first = false
		else:
			aabb = aabb.merge(ma)
	var size := aabb.size
	var center := aabb.get_center()
	var max_dim := maxf(size.x, maxf(size.y, size.z))
	var s: float = MAX_DIM / maxf(max_dim, 0.001)
	var offset: Vector3 = -center * s
	var tilt_b := Basis(Vector3.RIGHT, _tilt)
	var place := Transform3D(Basis().scaled(Vector3.ONE * s), offset)
	# AABB after scale + tilt, before base_y
	var aabb2 := AABB()
	var first2 := true
	for item in meshes:
		var mi2: MeshInstance3D = item[0]
		var xf2: Transform3D = Transform3D(tilt_b, Vector3.ZERO) * place * (item[1] as Transform3D)
		var ma2: AABB = xf2 * mi2.get_aabb()
		if first2:
			aabb2 = ma2
			first2 = false
		else:
			aabb2 = aabb2.merge(ma2)
	var base_y: float = PAD_TOP + 0.03 - aabb2.position.y
	var look := aabb2.get_center() + Vector3(0, base_y, 0)
	var lift := Transform3D(Basis(), Vector3(0, base_y, 0))

	# sample real vertices (relative to look target) for tight framing
	var pts := PackedVector3Array()
	total_verts = 0
	for item in meshes:
		var mi3: MeshInstance3D = item[0]
		var m3: Mesh = mi3.mesh
		for si in m3.get_surface_count():
			var arr := m3.surface_get_arrays(si)
			if arr.size() > Mesh.ARRAY_VERTEX:
				var verts: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
				total_verts += verts.size()
	if total_verts == 0:
		# fall back to the 8 corners of the bounding box
		for cx in 2:
			for cy in 2:
				for cz in 2:
					var corner := Vector3(
						aabb2.position.x + aabb2.size.x * cx,
						aabb2.position.y + aabb2.size.y * cy,
						aabb2.position.z + aabb2.size.z * cz) + Vector3(0, base_y, 0) - look
					pts.append(corner)
		var stride := 32
		for item in meshes:
			var mi4: MeshInstance3D = item[0]
			var xf4: Transform3D = lift * Transform3D(tilt_b, Vector3.ZERO) * place * (item[1] as Transform3D)
			var m4: Mesh = mi4.mesh
			for si in m4.get_surface_count():
				var arr4 := m4.surface_get_arrays(si)
				if arr4.size() <= Mesh.ARRAY_VERTEX:
					continue
				var verts4: PackedVector3Array = arr4[Mesh.ARRAY_VERTEX]
				for vi in range(0, verts4.size(), stride):
					pts.append(xf4 * verts4[vi] - look)
	else:
		var step := maxi(1, int(ceil(float(total_verts) / 1400.0)))
		for item in meshes:
			var mi5: MeshInstance3D = item[0]
			var xf5: Transform3D = lift * Transform3D(tilt_b, Vector3.ZERO) * place * (item[1] as Transform3D)
			var m5: Mesh = mi5.mesh
			for si in m5.get_surface_count():
				var arr5 := m5.surface_get_arrays(si)
				if arr5.size() <= Mesh.ARRAY_VERTEX:
					continue
				var verts5: PackedVector3Array = arr5[Mesh.ARRAY_VERTEX]
				for vi in range(0, verts5.size(), step):
					pts.append(xf5 * verts5[vi] - look)

	# minimum spread for mines / short missiles so they are not framed too tight
	if cat == "mines" or (cat == "missiles" and max_dim < 1.2):
		var min_spread := 1.8
		var mn := Vector2(INF, INF)
		var mx := Vector2(-INF, -INF)
		for p in pts:
			mn.x = minf(mn.x, p.x)
			mn.y = minf(mn.y, p.z)
			mx.x = maxf(mx.x, p.x)
			mx.y = maxf(mx.y, p.z)
		if mx.x - mn.x < min_spread or mx.y - mn.y < min_spread:
			var h := min_spread * 0.5
			pts.append(Vector3(-h, 0, -h))
			pts.append(Vector3(h, 0, -h))
			pts.append(Vector3(h, 0, h))
			pts.append(Vector3(-h, 0, h))
	# fighters: if the model is tall, add vertical corners so it is not cut top/bottom
	if cat == "fighters":
		var maxy := 0.0
		for p in pts:
			maxy = maxf(maxy, absf(p.y))
		if maxy > 0.6:
			var hh := maxy * 1.25
			var ww := 0.5
			pts.append(Vector3(-ww, hh, -ww))
			pts.append(Vector3(ww, hh, -ww))
			pts.append(Vector3(ww, hh, ww))
			pts.append(Vector3(-ww, hh, ww))
			pts.append(Vector3(-ww, -hh, -ww))
			pts.append(Vector3(ww, -hh, -ww))
			pts.append(Vector3(ww, -hh, ww))
			pts.append(Vector3(-ww, -hh, ww))

	_fit_base = _fit_distance(pts)
	_look_target = look
	_base_y = base_y
	_shadow_spread = clampf(maxf(maxf(size.x, size.z), 1.6) * 1.78 * s, 3.2, 5.6)
	# store cache (vertex points are not kept – only what re-framing needs)
	_fit_cache[id] = {
		"target": look, "dist": _fit_base, "base_y": base_y, "scale": s,
		"offset": offset, "spread": _shadow_spread,
	}
	_raw.scale = Vector3.ONE * s
	_raw.position = offset
	_pivot.position = Vector3(0, base_y, 0)
	_pivot.rotation = Vector3(_tilt, 0, 0)
	_apply_fit_materials()
	_apply_contact()
	_apply_camera()
	last_load_ms = float(Time.get_ticks_msec() - t0)
	print("[stage] weapon %s ready in %d ms (dist %.2f, scale %.3f, pts %d)" % [id, int(last_load_ms), _fit_base, s, pts.size()])
	request_render()


var _base_y: float = 0.0
var _shadow_spread: float = 4.0


func _collect_meshes(node: Node, xf: Transform3D, out: Array) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh != null and mi.mesh.get_surface_count() > 0:
			out.append([mi, xf])
	for c in node.get_children():
		var nxf := xf
		if c is Node3D:
			nxf = xf * (c as Node3D).transform
		_collect_meshes(c, nxf, out)


func _tune_weapon_mat(src: Material) -> Material:
	if src == null:
		return null
	if _mat_cache.has(src):
		return _mat_cache[src]
	if not (src is StandardMaterial3D):
		return src
	var st: StandardMaterial3D = (src as StandardMaterial3D).duplicate()
	if st.resource_name == "LampGlow" or st.emission_enabled:
		# keep emissive bits (nav lights etc.)
		pass
	if st.albedo_texture != null:
		# decal / flag / plate textures: keep authored look
		st.roughness = clampf(st.roughness, 0.32, 0.9)
		st.metallic = clampf(st.metallic, 0.0, 0.55)
	else:
		st.roughness = clampf(st.roughness, 0.30, 0.86)
		st.metallic = clampf(st.metallic, 0.0, 0.50)
		if st.transparency == BaseMaterial3D.TRANSPARENCY_DISABLED and not st.emission_enabled:
			# subtle surface grain in roughness for flat-colour PBR paint
			st.roughness_texture = _grain_tex
			st.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_RED
			st.uv1_scale = Vector3(5.0, 5.0, 5.0)
	_mat_cache[src] = st
	return st


func _apply_fit_materials() -> void:
	if _raw == null:
		return
	for n in _raw.find_children("*", "MeshInstance3D", true, false):
		var mi := n as MeshInstance3D
		if mi.mesh == null:
			continue
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		for si in mi.mesh.get_surface_count():
			var mat := mi.mesh.surface_get_material(si)
			if mat != null:
				mi.set_surface_override_material(si, _tune_weapon_mat(mat))


func _apply_contact() -> void:
	_contact.visible = true
	_contact.position = Vector3(_look_target.x, PAD_TOP + 0.012, _look_target.z)
	_contact.scale = Vector3(_shadow_spread, 1.0, _shadow_spread)


func _apply_camera_from_cache() -> void:
	if _current_id != "" and _raw != null:
		_apply_camera()


func _apply_camera() -> void:
	if _camera == null:
		return
	var d := _fit_base * ZOOM
	var cp := cos(_phi)
	var sp := sin(_phi)
	var u := Vector3(-cp * cos(_theta), sp, cp * sin(_theta))
	_camera.position = _look_target + u * d
	_camera.look_at(_look_target, Vector3.UP)
	var asp := float(_px.x) / float(_px.y)
	var tV := tan(deg_to_rad(FOV * 0.5))
	var tH := tV * asp
	var fr := _focus_rect()
	var cx := (fr.position.x + fr.size.x * 0.5) / maxf(1.0, _logical_w())
	var cy := (fr.position.y + fr.size.y * 0.5) / maxf(1.0, _logical_h())
	# Off-axis "lens shift" equivalent of Three's setViewOffset: move the camera sideways/up
	# so the look target lands at the centre of the free frame.
	_camera.h_offset = -(2.0 * cx - 1.0) * d * tH
	_camera.v_offset = (2.0 * cy - 1.0) * d * tV


func _logical_w() -> float:
	return maxf(320.0, size.x)


func _logical_h() -> float:
	return maxf(200.0, size.y)


## Free frame in logical stage pixels (same space as the armory HUD).
func _focus_rect() -> Rect2:
	var w := _logical_w()
	var h := _logical_h()
	var x0 := FOCUS_LEFT
	var x1 := maxf(x0 + 140.0, w - FOCUS_RIGHT_PAD)
	var y0 := FOCUS_TOP
	var y1 := maxf(y0 + 120.0, h - FOCUS_BOTTOM_PAD)
	return Rect2(x0, y0, x1 - x0, y1 - y0)


func _fit_distance(pts: PackedVector3Array) -> float:
	if pts.is_empty():
		return 6.2
	var aspect := float(_px.x) / float(_px.y)
	var fr := _focus_rect()
	var fw := maxf(0.1, fr.size.x / _logical_w()) * FIT_MARGIN
	var fh := maxf(0.1, fr.size.y / _logical_h()) * FIT_MARGIN
	var tV := tan(deg_to_rad(FOV * 0.5))
	var tH := tV * aspect
	var ax := fw * tH
	var ay := fh * tV
	var cp := cos(_phi)
	var sp := sin(_phi)
	var u := Vector3(-cp * cos(_theta), sp, cp * sin(_theta))
	var fwd := -u
	var right := fwd.cross(Vector3.UP).normalized()
	var up := right.cross(fwd).normalized()
	var D := 1.2
	var max_x := 0.0
	var max_y := 0.0
	for p in pts:
		var px := absf(p.dot(right))
		var py := absf(p.dot(up))
		var pz := p.dot(u)
		D = maxf(D, pz + px / ax)
		D = maxf(D, pz + py / ay)
		max_x = maxf(max_x, px)
		max_y = maxf(max_y, py)
	D = maxf(D, maxf(1.2, maxf(max_x * 0.7, max_y * 0.7)))
	return clampf(D, 1.2, 9.0)
