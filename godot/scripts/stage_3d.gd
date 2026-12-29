extends Control
## 3D Hangar stage with free camera rotation.
## Replaces the static stage.gd.

const FOCUS_LEFT := 166.0
const FOCUS_RIGHT_PAD := 52.0
const FOCUS_TOP := 30.0
const FOCUS_BOTTOM_PAD := 66.0
const FIT_MARGIN := 1.0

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


func _ready() -> void:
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
	_viewport.add_child(_env)
	# Lights
	_light_key = DirectionalLight3D.new()
	_light_key.light_color = Color("fff3e2")
	_light_key.light_energy = 0.95
	_light_key.shadow_enabled = true
	_viewport.add_child(_light_key)
	_light_fill = DirectionalLight3D.new()
	_light_fill.light_color = Color("b9c9d6")
	_light_fill.light_energy = 0.26
	_viewport.add_child(_light_fill)
	_light_door = OmniLight3D.new()
	_light_door.light_color = Color("ffd6a0")
	_light_door.light_energy = 1.7
	_light_door.omni_range = 17.0
	_viewport.add_child(_light_door)
	_light_spot = SpotLight3D.new()
	_light_spot.light_color = Color("fff2df")
	_light_spot.light_energy = 2.0
	_light_spot.spot_range = 16.0
	_viewport.add_child(_light_spot)
	_contact = MeshInstance3D.new()
	_contact.mesh = PlaneMesh.new()
	_contact.mesh.size = Vector2(1, 1)
	var sm := StandardMaterial3D.new()
	sm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	sm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	sm.albedo_color = Color(1, 1, 1, 0.72)
	sm.cull_mode = BaseMaterial3D.CULL_DISABLED
	_contact.material_override = sm
	_contact.position = Vector3(0, -1.388, 0)
	_contact.scale = Vector3(4, 1, 4)
	_contact.visible = false
	_viewport.add_child(_contact)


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
	var D := 1.2
	var max_x := 0.0
	var max_y := 0.0
	for p in pts:
		var px := absf(p.x)
		var py := absf(p.y)
		var pz := p.z
		D = maxf(D, pz + px / ax)
		D = maxf(D, pz + py / ay)
		max_x = maxf(max_x, px)
		max_y = maxf(max_y, py)
	D = maxf(D, maxf(1.2, maxf(max_x * 0.7, max_y * 0.7)))
	return clampf(D, 1.2, 9.0)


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
	_weapon = scene as Node3D
	_pivot.add_child(_weapon)
	# Measure
	var meshes: Array = []
	_collect_meshes(_weapon, Transform3D.IDENTITY, meshes)
	var pts := PackedVector3Array()
	for item in meshes:
		var mi: MeshInstance3D = item[0]
		var xf: Transform3D = item[1]
		var m: Mesh = mi.mesh
		for si in m.get_surface_count():
			var arr := m.surface_get_arrays(si)
			if arr.size() > 0 and arr[0] is PackedVector3Array:
				var verts: PackedVector3Array = arr[0]
				for vi in range(0, verts.size(), 32):
					pts.append(xf * verts[vi])
	_fit_base = _fit_distance(pts)
	_look_target = Vector3.ZERO
	_tilt = -0.118 if str(w.get("category", "")) == "missiles" else (-0.035 if str(w.get("category", "")) == "fighters" else 0.0)
	_pivot.position = Vector3.ZERO
	_pivot.rotation = Vector3(_tilt, 0, 0)
	_apply_camera()
	_apply_contact()
	last_load_ms = float(Time.get_ticks_msec() - t0)
	print("[stage] weapon %s ready in %d ms (dist %.2f)" % [id, int(last_load_ms), _fit_base])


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
