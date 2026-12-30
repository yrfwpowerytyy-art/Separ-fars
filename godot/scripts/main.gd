extends Control
## «سپرِ پارس» — Godot 4.8 application shell.
## Owns the static 3D stage, menu screen, armory screen, modals, toasts, boot overlay,
## portrait rotate-gate, quality/resolution control and reduced-motion handling.

const Widgets = preload("res://scripts/widgets.gd")
const StageScript = preload("res://scripts/stage_3d.gd")
const MenuScript = preload("res://scripts/menu_screen.gd")
const ArmoryScript = preload("res://scripts/armory_screen.gd")
const WarmAssets = preload("res://scripts/warm_assets.gd")

const Q_CAPS := {"low": Vector2i(768, 432), "med": Vector2i(1024, 576), "high": Vector2i(1280, 720)}
const Q_ORDER := ["low", "med", "high"]
const Q_LABELS := {"low": "کم", "med": "متوسط", "high": "بالا"}

var _stage: Node
var _menu: Control
var _armory: Control

var _modal_layer: Control
var _backdrop: ColorRect
var _sheet: Panel
var _modal_kind: String = ""
var _modal_payload: Dictionary = {}
var _modal_tween: Tween
var _quality_btns: Dictionary = {}
var _toggles: Dictionary = {}
var _reset_armed: bool = false
var _reset_token: int = 0
var _reset_lbl: Label
var _reset_btn: Button

var _toast_box: VBoxContainer
var _fade: ColorRect
var _gate: Control
var _boot: Control
var _boot_bar: Panel
var _boot_tween: Tween

var _screen: String = "menu"
var _transitioning: bool = false
var _current_tier: String = "med"
var _current_px: Vector2i = Vector2i(1024, 576)
var _gate_visible: bool = false


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_detect_reduced_motion()
	# Warm asset references so Godot includes GLBs in export
	var _warm = WarmAssets.new()
	add_child(_warm)

	_menu = MenuScript.new()
	_menu.name = "MenuScreen"
	_menu.start_requested.connect(_on_menu_start)
	_menu.armory_requested.connect(_on_menu_armory)
	_menu.settings_requested.connect(func() -> void: _open_modal("settings"))
	_menu.about_requested.connect(func() -> void: _open_modal("about"))
	_menu.sound_toggle_requested.connect(_on_sound_toggle)
	add_child(_menu)

	_armory = ArmoryScript.new()
	_armory.name = "ArmoryScreen"
	_armory.visible = false
	_armory.back_requested.connect(_on_armory_back)
	_armory.buy_requested.connect(func(id: String) -> void: _open_modal("buy", {"id": id}))
	_armory.info_requested.connect(func(id: String) -> void: _open_modal("details", {"id": id}))
	_armory.toast_requested.connect(func(text: String, kind: String) -> void: toast(text, kind))
	add_child(_armory)

	_build_modal_layer()
	_build_toasts()
	_fade = ColorRect.new()
	_fade.color = Color(0.03, 0.04, 0.034, 0.0)
	_fade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_fade.z_index = 20
	add_child(_fade)
	_build_gate()
	_build_boot()

	Save.changed.connect(_on_save_changed)
	resized.connect(_on_resized)
	get_viewport().size_changed.connect(_on_viewport_size_changed)
	_layout_shell()
	_boot_sequence()


# ------------------------------------------------------------------ boot / shell

func _detect_reduced_motion() -> void:
	UI.reduce_motion = false
	if OS.has_feature("web") and ClassDB.class_exists("JavaScriptBridge"):
		var res: Variant = JavaScriptBridge.eval(
			"(function(){try{return !!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);}catch(e){return false;}})()", true)
		if res is bool:
			UI.reduce_motion = bool(res)


func _build_boot() -> void:
	_boot = ColorRect.new()
	(_boot as ColorRect).color = Color("#0B100D")
	_boot.mouse_filter = Control.MOUSE_FILTER_STOP
	_boot.z_index = 40
	add_child(_boot)
	var glow: TextureRect = UI.tex_rect(UI.gradient_tex(
		[Color(0.28, 0.35, 0.26, 0.34), Color(0.14, 0.19, 0.15, 0.10), Color(0.05, 0.07, 0.06, 0.0)],
		[0.0, 0.5, 1.0], false, true), TextureRect.STRETCH_SCALE)
	glow.name = "Glow"
	_boot.add_child(glow)
	var crest := UI.icon("crest", 46, UI.GOLD_LIGHT)
	crest.name = "Crest"
	_boot.add_child(crest)
	var title := UI.label("سپرِ پارس", 25, Color("#EFEDE2"), UI.f_bold, HORIZONTAL_ALIGNMENT_CENTER)
	title.name = "Title"
	_boot.add_child(title)
	var kicker := UI.label("S E P A R   P A R S   / /   C O M M A N D", 6.6, Color(UI.GOLD, 0.9), UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER, false)
	kicker.name = "Kicker"
	_boot.add_child(kicker)
	var track := Panel.new()
	track.name = "Track"
	track.add_theme_stylebox_override("panel", UI.sb(Color(1, 1, 1, 0.08), 1))
	track.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_boot.add_child(track)
	_boot_bar = Panel.new()
	_boot_bar.name = "Bar"
	_boot_bar.add_theme_stylebox_override("panel", UI.sb(UI.GOLD, 1))
	_boot_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	track.add_child(_boot_bar)
	var st := UI.label("در حال آماده‌سازی مرکز فرماندهی…", 7.4, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_CENTER)
	st.name = "Status"
	_boot.add_child(st)


func _layout_boot() -> void:
	if _boot == null:
		return
	var w := size.x
	var h := size.y
	_boot.position = Vector2.ZERO
	_boot.size = Vector2(w, h)
	var glow: Control = _boot.get_node_or_null("Glow") as Control
	if glow != null:
		glow.position = Vector2(w * 0.5 - 260, h * 0.5 - 190)
		glow.size = Vector2(520, 380)
	var crest := _boot.get_node_or_null("Crest") as Control
	if crest != null:
		crest.position = Vector2(w * 0.5 - 23, h * 0.5 - 78)
		crest.size = Vector2(46, 46)
	var title := _boot.get_node_or_null("Title") as Control
	if title != null:
		title.position = Vector2(w * 0.5 - 150, h * 0.5 - 26)
		title.size = Vector2(300, 34)
	var kicker := _boot.get_node_or_null("Kicker") as Control
	if kicker != null:
		kicker.position = Vector2(w * 0.5 - 150, h * 0.5 + 12)
		kicker.size = Vector2(300, 12)
	var track := _boot.get_node_or_null("Track") as Control
	if track != null:
		track.position = Vector2(w * 0.5 - 80, h * 0.5 + 42)
		track.size = Vector2(160, 2)
	var stat := _boot.get_node_or_null("Status") as Control
	if stat != null:
		stat.position = Vector2(w * 0.5 - 160, h * 0.5 + 52)
		stat.size = Vector2(320, 12)


func _boot_sequence() -> void:
	_layout_boot()
	await get_tree().process_frame
	await get_tree().process_frame
	# add the 3D stage behind everything (parses the hangar GLB synchronously)
	_stage = StageScript.new()
	_stage.name = "Stage"
	_stage.visible = false
	add_child(_stage)
	move_child(_stage, 0)
	_armory.stage = _stage
	_on_resized()
	# let the menu + stage settle, then pre-warm the first weapon while the overlay is up
	await get_tree().process_frame
	_prewarm_stage()
	await get_tree().process_frame
	if not UI.reduce_motion:
		await get_tree().create_timer(0.35).timeout
	else:
		await get_tree().create_timer(0.05).timeout
	if _boot == null:
		return
	if UI.reduce_motion:
		_boot.visible = false
		_boot.queue_free()
		_boot = null
		return
	_boot_tween = create_tween()
	_boot_tween.tween_property(_boot, "modulate:a", 0.0, 0.38).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
	await _boot_tween.finished
	if _boot != null:
		_boot.visible = false
		_boot.queue_free()
		_boot = null


func _prewarm_stage() -> void:
	if _stage == null:
		return
	var raw: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://raw/data/weapons.json"))
	if raw is Dictionary:
		var weapons: Array = (raw as Dictionary).get("weapons", [])
		if weapons.size() > 0 and weapons[0] is Dictionary:
			_stage.show_weapon(weapons[0])


func _build_gate() -> void:
	_gate = Control.new()
	_gate.name = "RotateGate"
	_gate.mouse_filter = Control.MOUSE_FILTER_STOP
	_gate.z_index = 30
	_gate.visible = false
	add_child(_gate)
	var bg := ColorRect.new()
	bg.color = Color("#0B100D")
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_gate.add_child(bg)
	var glow: TextureRect = UI.tex_rect(UI.gradient_tex(
		[Color(0.28, 0.35, 0.26, 0.36), Color(0.14, 0.19, 0.15, 0.10), Color(0.05, 0.07, 0.06, 0.0)],
		[0.0, 0.5, 1.0], false, true), TextureRect.STRETCH_SCALE)
	glow.name = "Glow"
	_gate.add_child(glow)
	var ic: Widgets.RotateIcon = Widgets.RotateIcon.new()
	ic.name = "Icon"
	_gate.add_child(ic)
	var t := UI.label("دستگاه را افقی بگیر", 15, Color("#EFEDE2"), UI.f_bold, HORIZONTAL_ALIGNMENT_CENTER)
	t.name = "Title"
	_gate.add_child(t)
	var s := UI.label("سپرِ پارس برای تجربهٔ درست، در حالت افقی طراحی شده است.\nگوشی را بچرخان تا وارد مرکز فرماندهی شوی.", 8.4, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_CENTER)
	s.name = "Sub"
	_gate.add_child(s)
	var v := UI.label("نسخهٔ ۰.۷", 7.2, Color(UI.GOLD, 0.85), UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER)
	v.name = "Ver"
	_gate.add_child(v)


func _layout_gate() -> void:
	if _gate == null:
		return
	var w := size.x
	var h := size.y
	_gate.position = Vector2.ZERO
	_gate.size = Vector2(w, h)
	var glow := _gate.get_node_or_null("Glow") as Control
	if glow != null:
		glow.position = Vector2(w * 0.5 - 240, h * 0.5 - 260)
		glow.size = Vector2(480, 520)
	var ic := _gate.get_node_or_null("Icon") as Control
	if ic != null:
		ic.position = Vector2(w * 0.5 - 48, h * 0.5 - 110)
		ic.size = Vector2(96, 96)
	var t := _gate.get_node_or_null("Title") as Control
	if t != null:
		t.position = Vector2(w * 0.5 - 160, h * 0.5 + 4)
		t.size = Vector2(320, 24)
	var s := _gate.get_node_or_null("Sub") as Control
	if s != null:
		s.position = Vector2(w * 0.5 - 160, h * 0.5 + 32)
		s.size = Vector2(320, 40)
	var v := _gate.get_node_or_null("Ver") as Control
	if v != null:
		v.position = Vector2(w * 0.5 - 100, h - 44)
		v.size = Vector2(200, 16)


func _layout_shell() -> void:
	var w := size.x
	var h := size.y
	if _modal_layer != null:
		_modal_layer.size = Vector2(w, h)
		_backdrop.size = Vector2(w, h)
	if _fade != null:
		_fade.position = Vector2.ZERO
		_fade.size = Vector2(w, h)
	if _toast_box != null:
		_toast_box.position = Vector2(w * 0.5 - 170, 44)
		_toast_box.size = Vector2(340, 10)
	_layout_gate()
	_layout_boot()
	# keep an open modal centred after resize
	if _modal_layer != null and _modal_layer.visible:
		_reposition_sheet()


func _on_resized() -> void:
	_layout_shell()
	_update_gate()
	_update_stage_size()


func _on_viewport_size_changed() -> void:
	_layout_shell()
	_update_gate()
	_update_stage_size()


func _is_portrait() -> bool:
	var ws := DisplayServer.window_get_size()
	return ws.y > ws.x + 4


func _update_gate() -> void:
	if _gate == null:
		return
	var port := _is_portrait()
	if port != _gate_visible:
		_gate_visible = port
		_gate.visible = port
		if port:
			if _modal_layer != null and _modal_layer.visible:
				_close_modal(false)
			_layout_gate()


# ------------------------------------------------------------------ quality / stage sizing

func _resolved_tier() -> String:
	var q := str(Save.setting("quality"))
	if Q_ORDER.has(q):
		return q
	var logical := size
	var phys := DisplayServer.window_get_size()
	var k := float(phys.x) / maxf(1.0, logical.x)
	if k >= 1.4 or logical.x >= 800.0:
		return "high"
	return "med"


func _update_stage_size() -> void:
	if _stage == null:
		return
	var logical := size
	if logical.x < 10.0 or logical.y < 10.0:
		return
	if _is_portrait():
		return
	var phys := DisplayServer.window_get_size()
	var k := float(phys.x) / logical.x
	var tier := _resolved_tier()
	var cap: Vector2i = Q_CAPS.get(tier, Q_CAPS["high"])
	var sc := minf(float(cap.x) / logical.x, float(cap.y) / logical.y)
	sc = clampf(sc, 0.40, maxf(0.5, k))
	var px := Vector2i(int(round(logical.x * sc)), int(round(logical.y * sc)))
	if px.x < 160:
		px.x = 160
	if px.y < 90:
		px.y = 90
	_current_tier = tier
	_current_px = px
	_stage.set_quality(tier)
	_stage.set_px_size(px)


func _on_save_changed() -> void:
	_update_stage_size()
	if _modal_layer != null and _modal_layer.visible and _modal_kind == "settings":
		_refresh_quality_seg()


# ------------------------------------------------------------------ screen switching

func _on_menu_start() -> void:
	_open_modal("briefing")


func _on_menu_armory() -> void:
	if _transitioning or _screen == "armory":
		return
	_go_armory()


func _on_armory_back() -> void:
	if _transitioning or _screen == "menu":
		return
	_go_menu()


func _go_armory() -> void:
	if _transitioning:
		return
	_transitioning = true
	if UI.reduce_motion:
		_apply_armory(true)
		_transitioning = false
		return
	_fade.mouse_filter = Control.MOUSE_FILTER_STOP
	var tw := create_tween()
	tw.tween_property(_fade, "color:a", 1.0, 0.13).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN)
	await tw.finished
	_apply_armory(true)
	await get_tree().process_frame
	var tw2 := create_tween()
	tw2.tween_property(_fade, "color:a", 0.0, 0.22).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
	await tw2.finished
	_fade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_transitioning = false


func _go_menu() -> void:
	if _transitioning:
		return
	_transitioning = true
	if UI.reduce_motion:
		_apply_armory(false)
		_transitioning = false
		return
	_fade.mouse_filter = Control.MOUSE_FILTER_STOP
	var tw := create_tween()
	tw.tween_property(_fade, "color:a", 1.0, 0.13).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN)
	await tw.finished
	_apply_armory(false)
	await get_tree().process_frame
	var tw2 := create_tween()
	tw2.tween_property(_fade, "color:a", 0.0, 0.22).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
	await tw2.finished
	_fade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_transitioning = false


func _apply_armory(on: bool) -> void:
	if on:
		_screen = "armory"
		_menu.set_active(false)
		_menu.visible = false
		if _stage != null:
			_stage.visible = true
			_stage.set_active(true)
		_update_stage_size()
		_armory.set_active(true)
		_armory.visible = true
	else:
		_screen = "menu"
		_armory.set_active(false)
		_armory.visible = false
		if _stage != null:
			_stage.set_active(false)
			_stage.visible = false
		_menu.visible = true
		_menu.set_active(true)
		_menu.on_shown()


func _on_sound_toggle() -> void:
	var cur: bool = Save.setting("sound") != false
	if cur:
		Sfx.play("toggle")
		Save.set_setting("sound", false)
	else:
		Save.set_setting("sound", true)
		Sfx.play("toggle")
	toast("صدا: روشن" if not cur else "صدا: خاموش", "info")


# ------------------------------------------------------------------ toasts

func _build_toasts() -> void:
	_toast_box = VBoxContainer.new()
	_toast_box.name = "Toasts"
	_toast_box.alignment = BoxContainer.ALIGNMENT_BEGIN
	_toast_box.add_theme_constant_override("separation", 5)
	_toast_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_toast_box.z_index = 25
	add_child(_toast_box)


func toast(text: String, kind: String = "info") -> void:
	if _toast_box == null:
		return
	while _toast_box.get_child_count() >= 3:
		var old := _toast_box.get_child(0)
		_toast_box.remove_child(old)
		old.queue_free()
	var col := UI.GOLD
	if kind == "error":
		col = UI.DANGER
	elif kind == "good":
		col = UI.GOOD
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", UI.sb(Color(0.04, 0.055, 0.046, 0.96), 6, Color(col, 0.78), 1, 12, 5))
	p.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var l := UI.label(text, 8.6, UI.TEXT_BRIGHT, UI.f_med, HORIZONTAL_ALIGNMENT_CENTER)
	p.add_child(l)
	_toast_box.add_child(p)
	if not UI.reduce_motion:
		p.modulate.a = 0.0
		var tw := create_tween()
		tw.tween_property(p, "modulate:a", 1.0, 0.16)
	await get_tree().create_timer(2.9).timeout
	if not is_instance_valid(p):
		return
	if UI.reduce_motion:
		p.queue_free()
		return
	var tw2 := create_tween()
	tw2.tween_property(p, "modulate:a", 0.0, 0.25)
	await tw2.finished
	if is_instance_valid(p):
		p.queue_free()


# ------------------------------------------------------------------ modal system

func _build_modal_layer() -> void:
	_modal_layer = Control.new()
	_modal_layer.name = "ModalLayer"
	_modal_layer.visible = false
	_modal_layer.mouse_filter = Control.MOUSE_FILTER_STOP
	_modal_layer.z_index = 15
	add_child(_modal_layer)
	_backdrop = ColorRect.new()
	_backdrop.color = Color(0.02, 0.03, 0.024, 0.72)
	_backdrop.mouse_filter = Control.MOUSE_FILTER_STOP
	_backdrop.gui_input.connect(_on_backdrop_input)
	_modal_layer.add_child(_backdrop)
	_sheet = Panel.new()
	_sheet.mouse_filter = Control.MOUSE_FILTER_STOP
	var st := UI.sb(Color(0.060, 0.080, 0.066, 0.985), 10, Color(UI.GOLD, 0.42), 1)
	UI.sb_shadow(st, Color(0, 0, 0, 0.55), 18, Vector2(0, 8))
	_sheet.add_theme_stylebox_override("panel", st)
	_modal_layer.add_child(_sheet)


func _on_backdrop_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and (event as InputEventMouseButton).pressed and (event as InputEventMouseButton).button_index == MOUSE_BUTTON_LEFT:
		if _modal_kind == "buy":
			_close_modal(true)
		else:
			_close_modal(true)


func _modal_dims(kind: String) -> Vector2:
	match kind:
		"briefing":
			return Vector2(472, 300)
		"settings":
			return Vector2(440, 300)
		"about":
			return Vector2(452, 284)
		"buy":
			return Vector2(364, 236)
		"details":
			return Vector2(470, 308)
	return Vector2(400, 260)


func _open_modal(kind: String, payload: Dictionary = {}) -> void:
	if _gate_visible:
		return
	if _modal_kind == "settings" and kind == "settings":
		return
	_modal_kind = kind
	_modal_payload = payload
	_reset_armed = false
	_reset_token += 1
	for c in _sheet.get_children():
		_sheet.remove_child(c)
		c.queue_free()
	_quality_btns.clear()
	_toggles.clear()
	_reset_lbl = null
	_reset_btn = null
	_modal_layer.visible = true
	_armory.input_locked = true
	var dims := _modal_dims(kind)
	var sw := minf(dims.x, size.x - 16.0)
	var sh := minf(dims.y, size.y - 12.0)
	_sheet.size = Vector2(sw, sh)
	_reposition_sheet()
	match kind:
		"briefing":
			_build_briefing(sw, sh)
		"settings":
			_build_settings(sw, sh)
		"about":
			_build_about(sw, sh)
		"buy":
			_build_buy(sw, sh)
		"details":
			_build_details(sw, sh)
	if not UI.reduce_motion:
		_modal_layer.modulate.a = 0.0
		if _modal_tween != null and _modal_tween.is_valid():
			_modal_tween.kill()
		_modal_tween = create_tween()
		_modal_tween.tween_property(_modal_layer, "modulate:a", 1.0, 0.16).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
	else:
		_modal_layer.modulate.a = 1.0


func _reposition_sheet() -> void:
	if _sheet == null:
		return
	var sw := _sheet.size.x
	var sh := _sheet.size.y
	_sheet.position = Vector2(round((size.x - sw) * 0.5), round((size.y - sh) * 0.5))


func _close_modal(with_sound: bool = true) -> void:
	if not _modal_layer.visible:
		return
	if with_sound:
		Sfx.play("tap")
	_modal_kind = ""
	_modal_payload = {}
	_reset_armed = false
	_reset_token += 1
	if _modal_tween != null and _modal_tween.is_valid():
		_modal_tween.kill()
	_modal_layer.visible = false
	_modal_layer.modulate.a = 1.0
	for c in _sheet.get_children():
		_sheet.remove_child(c)
		c.queue_free()
	_armory.input_locked = false


func _modal_header(kicker: String, title: String, sw: float, title_w: float = -1.0) -> void:
	var pad := 16.0
	var k := UI.label(kicker, 6.9, UI.GOLD, UI.f_semi, HORIZONTAL_ALIGNMENT_RIGHT)
	k.position = Vector2(pad + 30, 12)
	k.size = Vector2(sw - pad * 2 - 30, 10)
	_sheet.add_child(k)
	var t := UI.label(title, 14.5, Color("#F3F0E5"), UI.f_bold, HORIZONTAL_ALIGNMENT_RIGHT)
	t.position = Vector2(pad + 30, 22)
	t.size = Vector2(sw - pad * 2 - 30, 22)
	t.clip_text = true
	t.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_sheet.add_child(t)
	var line := ColorRect.new()
	line.color = Color(1, 1, 1, 0.10)
	line.position = Vector2(pad, 49.5)
	line.size = Vector2(sw - pad * 2, 1)
	line.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_sheet.add_child(line)
	var close := Button.new()
	close.focus_mode = Control.FOCUS_NONE
	close.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	close.tooltip_text = "بستن"
	var cn := UI.sb(Color(1, 1, 1, 0.05), 12, Color(1, 1, 1, 0.16), 1)
	var ch := UI.sb(Color(0.28, 0.15, 0.13, 0.94), 12, Color(UI.DANGER, 0.85), 1)
	var cp := UI.sb(Color(0.2, 0.1, 0.09, 0.96), 12, UI.DANGER, 1)
	UI.style_button(close, cn, ch, cp)
	close.position = Vector2(pad, 12)
	close.size = Vector2(24, 24)
	close.pressed.connect(func() -> void: _close_modal(true))
	_sheet.add_child(close)
	var ci := UI.icon("close", 10.0, UI.TEXT)
	ci.position = Vector2(7, 7)
	ci.size = Vector2(10, 10)
	close.add_child(ci)


func _mk_button(text: String, icon_name: String, kind: String, w: float, h: float, font_px: int = 9.4) -> Button:
	var b := Button.new()
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.size = Vector2(w, h)
	var n: StyleBoxFlat
	var hov: StyleBoxFlat
	var pr: StyleBoxFlat
	var tcol := UI.TEXT_BRIGHT
	var icol := UI.GOLD_LIGHT
	if kind == "primary":
		n = UI.sb(Color("#465940"), 6, Color(UI.GOLD, 0.92), 1)
		UI.sb_shadow(n, Color(0, 0, 0, 0.36), 5, Vector2(0, 2))
		hov = UI.sb(Color("#54694C"), 6, UI.GOLD_LIGHT, 1)
		UI.sb_shadow(hov, Color(0, 0, 0, 0.30), 5, Vector2(0, 2))
		pr = UI.sb(Color("#34452F"), 6, UI.GOLD, 1)
		tcol = Color("#F5F2E7")
	elif kind == "danger":
		n = UI.sb(Color(0.20, 0.105, 0.09, 0.96), 6, Color(UI.DANGER, 0.70), 1)
		hov = UI.sb(Color(0.27, 0.13, 0.115, 0.98), 6, Color("#E9A090"), 1)
		pr = UI.sb(Color(0.16, 0.08, 0.07, 0.98), 6, UI.DANGER, 1)
		tcol = Color("#F2CDC4")
		icol = Color("#E39B8B")
	elif kind == "disabled":
		n = UI.sb(Color(0.08, 0.10, 0.086, 0.9), 6, Color(1, 1, 1, 0.12), 1)
		hov = n
		pr = n
		tcol = UI.DIM
		icol = UI.DIM
	else:
		n = UI.sb(Color(0.09, 0.115, 0.096, 0.94), 6, Color(1, 1, 1, 0.16), 1)
		hov = UI.sb(Color(0.14, 0.18, 0.15, 0.98), 6, Color(UI.GOLD, 0.6), 1)
		pr = UI.sb(Color(0.06, 0.08, 0.066, 0.98), 6, Color(UI.GOLD, 0.8), 1)
		tcol = UI.TEXT
	UI.style_button(b, n, hov, pr)
	if kind == "disabled":
		b.mouse_default_cursor_shape = Control.CURSOR_ARROW
	var row := HBoxContainer.new()
	row.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	row.offset_left = 6
	row.offset_right = -6
	row.layout_direction = Control.LAYOUT_DIRECTION_RTL
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 5)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(row)
	if icon_name != "":
		var ic := UI.icon(icon_name, maxf(10.0, h * 0.42), icol)
		ic.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		row.add_child(ic)
	var l := UI.label(text, font_px, tcol, UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER)
	l.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(l)
	for c in row.get_children():
		(c as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.set_meta("label", l)
	if kind != "disabled":
		b.pressed.connect(func() -> void: Sfx.play("tap"))
	return b


func _btn_text(b: Button) -> Label:
	return b.get_meta("label") as Label


# ---------------- briefing ----------------

func _build_briefing(sw: float, sh: float) -> void:
	_modal_header("اعلام مأموریت", "میدان نبرد — فاز ۳", sw)
	var pad := 16.0
	var aside_w := 152.0
	# ---- aside (left): radar + phases ----
	var rp := Panel.new()
	rp.add_theme_stylebox_override("panel", UI.sb(Color(0.035, 0.05, 0.04, 0.9), 7, Color(UI.GOLD, 0.28), 1))
	rp.position = Vector2(pad, 62)
	rp.size = Vector2(aside_w, 108)
	rp.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_sheet.add_child(rp)
	var radar: Widgets.Radar = Widgets.Radar.new()
	radar.position = Vector2((aside_w - 88) * 0.5, 6)
	radar.size = Vector2(88, 88)
	rp.add_child(radar)
	radar.start()
	var rcap := UI.label("پایش میدان نبرد", 6.6, Color(UI.GOLD_LIGHT, 0.8), UI.f_med, HORIZONTAL_ALIGNMENT_CENTER)
	rcap.position = Vector2(0, 91)
	rcap.size = Vector2(aside_w, 10)
	rp.add_child(rcap)

	var pp := Panel.new()
	pp.add_theme_stylebox_override("panel", UI.sb(Color(0.035, 0.05, 0.04, 0.9), 7, Color(1, 1, 1, 0.10), 1))
	pp.position = Vector2(pad, 176)
	pp.size = Vector2(aside_w, 84)
	pp.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_sheet.add_child(pp)
	var phases := [
		{"n": "۱", "t": "منوی اصلی", "em": "انجام شد", "state": "done"},
		{"n": "۲", "t": "زرادخانه", "em": "فعال", "state": "current"},
		{"n": "۳", "t": "میدان نبرد", "em": "در انتظار", "state": "wait"},
	]
	for i in phases.size():
		var ph: Dictionary = phases[i]
		var y := 10.0 + i * 23.0
		var st: String = ph["state"]
		var badge := Panel.new()
		var bc := Color(0.14, 0.20, 0.15, 0.95)
		var bd := Color(UI.GOOD, 0.75)
		var nc := Color("#CFE6BF")
		if st == "current":
			bc = Color(0.25, 0.30, 0.19, 0.98)
			bd = Color(UI.GOLD, 0.9)
			nc = UI.GOLD_LIGHT
		elif st == "wait":
			bc = Color(0.08, 0.10, 0.088, 0.95)
			bd = Color(1, 1, 1, 0.18)
			nc = UI.MUTED
		badge.add_theme_stylebox_override("panel", UI.sb(bc, 6, bd, 1))
		badge.position = Vector2(aside_w - 9 - 13, y + 1.5)
		badge.size = Vector2(13, 13)
		badge.mouse_filter = Control.MOUSE_FILTER_IGNORE
		pp.add_child(badge)
		var nl := UI.label(str(ph["n"]), 7.0, nc, UI.f_bold, HORIZONTAL_ALIGNMENT_CENTER)
		nl.position = Vector2.ZERO
		nl.size = Vector2(13, 13)
		badge.add_child(nl)
		var tl := UI.label(str(ph["t"]), 8.2, UI.TEXT_BRIGHT if st != "wait" else UI.MUTED, UI.f_semi if st == "current" else UI.f_med, HORIZONTAL_ALIGNMENT_RIGHT)
		tl.position = Vector2(56, y)
		tl.size = Vector2(aside_w - 9 - 18 - 56, 15)
		pp.add_child(tl)
		var ec := UI.GOOD if st == "done" else (UI.GOLD_LIGHT if st == "current" else UI.DIM)
		var el := UI.label(str(ph["em"]), 6.4, ec, UI.f_med, HORIZONTAL_ALIGNMENT_LEFT)
		el.position = Vector2(8, y + 1)
		el.size = Vector2(46, 13)
		pp.add_child(el)
		if i < phases.size() - 1:
			var d := ColorRect.new()
			d.color = Color(1, 1, 1, 0.06)
			d.position = Vector2(9, y + 19.5)
			d.size = Vector2(aside_w - 18, 1)
			d.mouse_filter = Control.MOUSE_FILTER_IGNORE
			pp.add_child(d)

	# ---- main column (right) ----
	var mx := pad + aside_w + 14.0
	var mw := sw - pad - mx
	var lead := UI.label_wrap("فرمانده، میدان نبرد نقطه‌ای در فاز سوم فعال می‌شود. آن‌جا تجهیز را انتخاب می‌کنی، هدف را روی نقشه مشخص می‌کنی و عملیات را به‌صورت انیمیشن اجرا می‌بینی.", 8.5, UI.TEXT, UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
	lead.position = Vector2(mx, 60)
	lead.size = Vector2(mw, 48)
	_sheet.add_child(lead)

	var steps := [
		{"icon": "jet", "t": "انتخاب تجهیز", "s": "جنگنده، موشک یا مین از زرادخانه"},
		{"icon": "target", "t": "تعیین هدف", "s": "نقطهٔ مورد نظر را روی میدان نبرد لمس کن"},
		{"icon": "arrow_go", "t": "اجرای عملیات", "s": "حمله یا رهگیری را روی نقشه تماشا کن"},
	]
	var sy := 114.0
	for i in steps.size():
		var stp: Dictionary = steps[i]
		var y := sy + i * 36.0
		var ib := Panel.new()
		ib.add_theme_stylebox_override("panel", UI.sb(Color(0.10, 0.135, 0.11, 0.92), 5, Color(UI.GOLD, 0.32), 1))
		ib.position = Vector2(mx + mw - 26, y)
		ib.size = Vector2(26, 26)
		ib.mouse_filter = Control.MOUSE_FILTER_IGNORE
		_sheet.add_child(ib)
		var icn := UI.icon(str(stp["icon"]), 14, UI.GOLD_LIGHT)
		icn.position = Vector2(6, 6)
		icn.size = Vector2(14, 14)
		ib.add_child(icn)
		var nl := UI.label(str(i + 1), 6.6, Color(UI.GOLD_LIGHT, 0.95), UI.f_semi, HORIZONTAL_ALIGNMENT_LEFT)
		nl.position = Vector2(mx, y + 1)
		nl.size = Vector2(16, 12)
		_sheet.add_child(nl)
		var tl := UI.label(str(stp["t"]), 8.9, UI.TEXT_BRIGHT, UI.f_semi, HORIZONTAL_ALIGNMENT_RIGHT)
		tl.position = Vector2(mx + 18, y + 1)
		tl.size = Vector2(mw - 26 - 8 - 18, 13)
		_sheet.add_child(tl)
		var sl := UI.label(str(stp["s"]), 7.2, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
		sl.position = Vector2(mx + 18, y + 15)
		sl.size = Vector2(mw - 26 - 8 - 18, 11)
		_sheet.add_child(sl)
		if i < steps.size() - 1:
			var d := ColorRect.new()
			d.color = Color(1, 1, 1, 0.06)
			d.position = Vector2(mx, y + 32)
			d.size = Vector2(mw, 1)
			d.mouse_filter = Control.MOUSE_FILTER_IGNORE
			_sheet.add_child(d)

	var fine := UI.label_wrap("زرادخانه هم‌اکنون فعال است؛ میدان نبرد در فاز ۳ اضافه می‌شود.", 6.9, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
	fine.position = Vector2(mx, sh - 40)
	fine.size = Vector2(mw - 118, 26)
	_sheet.add_child(fine)
	var ok := _mk_button("متوجه شدم", "check", "primary", 108, 28)
	ok.position = Vector2(sw - pad - 108, sh - pad - 28)
	ok.pressed.connect(func() -> void:
		Sfx.play("confirm")
		_close_modal(false))
	_sheet.add_child(ok)


# ---------------- settings ----------------

func _build_settings(sw: float, sh: float) -> void:
	_modal_header("تنظیمات", "تنظیمات بازی", sw)
	var pad := 16.0
	var ih := sw - pad * 2.0
	var note := UI.label("تغییرات بلافاصله اعمال و ذخیره می‌شوند.", 7.2, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
	note.position = Vector2(pad, 54)
	note.size = Vector2(ih, 11)
	_sheet.add_child(note)

	var specs := [
		{"key": "quality", "title": "کیفیت گرافیک", "sub": "جلوه‌های صحنه و وضوح تصویر"},
		{"key": "sound", "title": "صدای بازی", "sub": "جلوه‌های صوتی دکمه‌ها و خرید"},
		{"key": "vibrate", "title": "لرزش لمسی", "sub": "بازخورد لرزش هنگام لمس دکمه‌ها"},
	]
	var y0 := 70.0
	var row_h := 40.0
	for i in specs.size():
		var sp: Dictionary = specs[i]
		var key: String = sp["key"]
		var y := y0 + i * row_h
		var tl := UI.label(str(sp["title"]), 9.5, UI.TEXT_BRIGHT, UI.f_semi, HORIZONTAL_ALIGNMENT_RIGHT)
		tl.position = Vector2(pad + 168, y + 1)
		tl.size = Vector2(ih - 168, 14)
		_sheet.add_child(tl)
		var sl := UI.label(str(sp["sub"]), 7.2, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
		sl.position = Vector2(pad + 168, y + 16)
		sl.size = Vector2(ih - 168, 11)
		_sheet.add_child(sl)
		if key == "quality":
			for j in 3:
				var val: String = Q_ORDER[j]
				var b := Button.new()
				b.focus_mode = Control.FOCUS_NONE
				b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
				b.position = Vector2(pad + j * 53.0, y + 4)
				b.size = Vector2(50, 26)
				b.pressed.connect(func() -> void: _on_quality_pressed(val))
				_sheet.add_child(b)
				var l := UI.label(str(Q_LABELS[val]), 8.4, UI.TEXT, UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER)
				l.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
				l.mouse_filter = Control.MOUSE_FILTER_IGNORE
				b.add_child(l)
				_quality_btns[val] = b
		else:
			var tg: Widgets.ToggleSwitch = Widgets.ToggleSwitch.new()
			tg.position = Vector2(pad + 4, y + 8)
			tg.size = Vector2(38, 20)
			tg.set_on(bool(Save.setting(key)), false)
			tg.toggled.connect(_on_toggle_changed.bind(key, tg))
			_sheet.add_child(tg)
			_toggles[key] = tg
		var d := ColorRect.new()
		d.color = Color(1, 1, 1, 0.07)
		d.position = Vector2(pad, y + row_h - 4.0)
		d.size = Vector2(ih, 1)
		d.mouse_filter = Control.MOUSE_FILTER_IGNORE
		_sheet.add_child(d)

	# reset block
	var ry := y0 + specs.size() * row_h + 2.0
	var rt := UI.label("داده‌های ذخیره‌شده", 9.5, UI.TEXT_BRIGHT, UI.f_semi, HORIZONTAL_ALIGNMENT_RIGHT)
	rt.position = Vector2(pad, ry)
	rt.size = Vector2(ih, 14)
	_sheet.add_child(rt)
	var rs := UI.label("سکه‌ها، الماس‌ها و تجهیزات خریداری‌شده به حالت اولیه برمی‌گردند (تنظیمات می‌مانند).", 7.0, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
	rs.position = Vector2(pad, ry + 14)
	rs.size = Vector2(ih, 11)
	rs.clip_text = true
	rs.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_sheet.add_child(rs)

	_reset_btn = _mk_button("بازنشانی پیشرفت", "reset", "danger", ih, 28.0, 9.0)
	_reset_btn.position = Vector2(pad, sh - pad - 28.0)
	_reset_btn.pressed.connect(_on_reset_pressed)
	_sheet.add_child(_reset_btn)
	_reset_lbl = _btn_text(_reset_btn)

	_refresh_quality_seg()


func _refresh_quality_seg() -> void:
	var cur := _resolved_tier()
	for val in Q_ORDER:
		var b: Button = _quality_btns.get(val)
		if b == null:
			continue
		var on: bool = val == cur
		if on:
			var n := UI.sb(Color(0.215, 0.27, 0.20, 0.98), 5, Color(UI.GOLD, 0.9), 1)
			UI.sb_shadow(n, Color(0, 0, 0, 0.3), 4, Vector2(0, 2))
			var h := UI.sb(Color(0.25, 0.31, 0.235, 0.99), 5, UI.GOLD_LIGHT, 1)
			var p := UI.sb(Color(0.17, 0.22, 0.16, 0.99), 5, UI.GOLD, 1)
			UI.style_button(b, n, h, p)
		else:
			var n2 := UI.sb(Color(0.04, 0.055, 0.046, 0.86), 5, Color(1, 1, 1, 0.13), 1)
			var h2 := UI.sb(Color(0.10, 0.13, 0.105, 0.95), 5, Color(UI.GOLD, 0.5), 1)
			var p2 := UI.sb(Color(0.03, 0.042, 0.035, 0.95), 5, Color(UI.GOLD, 0.7), 1)
			UI.style_button(b, n2, h2, p2)
		for c in b.get_children():
			if c is Label:
				(c as Label).add_theme_color_override("font_color", UI.TEXT_BRIGHT if on else UI.MUTED)


func _on_quality_pressed(val: String) -> void:
	Sfx.play("toggle")
	Save.set_setting("quality", val)
	_refresh_quality_seg()


func _on_toggle_changed(v: bool, key: String, _widget: Control) -> void:
	if key == "sound":
		if v:
			Save.set_setting("sound", true)
			Sfx.play("toggle")
		else:
			Sfx.play("toggle")
			Save.set_setting("sound", false)
	elif key == "vibrate":
		Save.set_setting("vibrate", v)
		if v:
			Sfx.play("toggle")
			_vibrate(25)
		else:
			Sfx.play("toggle")


func _vibrate(ms: int) -> void:
	if Save.setting("vibrate") == false:
		return
	if OS.has_feature("web") and ClassDB.class_exists("JavaScriptBridge"):
		JavaScriptBridge.eval("try{navigator.vibrate&&navigator.vibrate(%d);}catch(e){}" % ms, true)


func _on_reset_pressed() -> void:
	if _reset_btn == null or _reset_lbl == null:
		return
	if not _reset_armed:
		_reset_armed = true
		_reset_token += 1
		var tok := _reset_token
		Sfx.play("tap")
		_reset_lbl.text = "مطمئنی؟ برای بازنشانی دوباره بزن"
		var n := UI.sb(Color(0.36, 0.14, 0.11, 0.98), 6, Color("#F0A090"), 1)
		var h := UI.sb(Color(0.42, 0.16, 0.125, 1.0), 6, Color("#FFD0C4"), 1)
		var p := UI.sb(Color(0.26, 0.10, 0.085, 1.0), 6, UI.DANGER, 1)
		UI.style_button(_reset_btn, n, h, p)
		await get_tree().create_timer(3.0).timeout
		if tok == _reset_token:
			_disarm_reset()
	else:
		_reset_token += 1
		_reset_armed = false
		Save.reset_progress()
		Sfx.play("confirm")
		toast("پیشرفت بازی بازنشانی شد؛ سکه‌ها و تجهیزات به حالت اولیه برگشتند.", "good")
		_reset_lbl.text = "بازنشانی پیشرفت"
		var n := UI.sb(Color(0.20, 0.105, 0.09, 0.96), 6, Color(UI.DANGER, 0.70), 1)
		var h := UI.sb(Color(0.27, 0.13, 0.115, 0.98), 6, Color("#E9A090"), 1)
		var p := UI.sb(Color(0.16, 0.08, 0.07, 0.98), 6, UI.DANGER, 1)
		UI.style_button(_reset_btn, n, h, p)


func _disarm_reset() -> void:
	_reset_armed = false
	if _reset_btn == null or _reset_lbl == null or not is_instance_valid(_reset_btn):
		return
	_reset_lbl.text = "بازنشانی پیشرفت"
	var n := UI.sb(Color(0.20, 0.105, 0.09, 0.96), 6, Color(UI.DANGER, 0.70), 1)
	var h := UI.sb(Color(0.27, 0.13, 0.115, 0.98), 6, Color("#E9A090"), 1)
	var p := UI.sb(Color(0.16, 0.08, 0.07, 0.98), 6, UI.DANGER, 1)
	UI.style_button(_reset_btn, n, h, p)


# ---------------- about ----------------

func _build_about(sw: float, sh: float) -> void:
	_modal_header("دربارهٔ بازی", "سپرِ پارس چیست؟", sw)
	var pad := 18.0
	var ih := sw - pad * 2.0
	var lead := UI.label_wrap("یک بازی دفاع و حملهٔ نقطه‌ای سه‌بعدی: تجهیزات ایرانی را انتخاب می‌کنی، روی میدان نبرد نقطه می‌زنی و عملیات را از نزدیک می‌بینی.", 8.6, UI.TEXT, UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
	lead.position = Vector2(pad, 58)
	lead.size = Vector2(ih, 34)
	_sheet.add_child(lead)

	var equip := [
		{"icon": "jet", "t": "جنگندهٔ کوثر", "s": "برتری هوایی"},
		{"icon": "missile", "t": "موشک فتاح", "s": "هایپرسونیک نقطه‌زن"},
		{"icon": "crest", "t": "باور ۳۷۳", "s": "سپر آسمان"},
		{"icon": "target", "t": "شاهد ۱۳۶", "s": "پهپاد انتحاری"},
	]
	var cw := (ih - 8.0) * 0.5
	for i in equip.size():
		var eq: Dictionary = equip[i]
		var col := i % 2
		var rowi := int(i / 2)
		var x := pad if col == 0 else pad + cw + 8.0
		var y := 96.0 + rowi * 36.0
		var p := Panel.new()
		p.add_theme_stylebox_override("panel", UI.sb(Color(0.085, 0.11, 0.092, 0.92), 6, Color(1, 1, 1, 0.10), 1))
		p.position = Vector2(x, y)
		p.size = Vector2(cw, 32)
		p.mouse_filter = Control.MOUSE_FILTER_IGNORE
		_sheet.add_child(p)
		var ib := Panel.new()
		ib.add_theme_stylebox_override("panel", UI.sb(Color(0.14, 0.18, 0.145, 0.95), 5, Color(UI.GOLD, 0.36), 1))
		ib.position = Vector2(cw - 5 - 24, 4)
		ib.size = Vector2(24, 24)
		ib.mouse_filter = Control.MOUSE_FILTER_IGNORE
		p.add_child(ib)
		var icn := UI.icon(str(eq["icon"]), 13, UI.GOLD_LIGHT)
		icn.position = Vector2(5.5, 5.5)
		icn.size = Vector2(13, 13)
		ib.add_child(icn)
		var tl := UI.label(str(eq["t"]), 8.8, UI.TEXT_BRIGHT, UI.f_semi, HORIZONTAL_ALIGNMENT_RIGHT)
		tl.position = Vector2(8, 5)
		tl.size = Vector2(cw - 5 - 24 - 14, 12)
		p.add_child(tl)
		var sl := UI.label(str(eq["s"]), 7.1, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
		sl.position = Vector2(8, 17)
		sl.size = Vector2(cw - 5 - 24 - 14, 11)
		p.add_child(sl)

	# roadmap
	var road := [
		{"n": "۱", "t": "منوی اصلی و صحنهٔ سه‌بعدی", "em": "انجام شد", "state": "done"},
		{"n": "۲", "t": "زرادخانه: نمایش سه‌بعدی و برگهٔ مشخصات", "em": "اکنون", "state": "current"},
		{"n": "۳", "t": "میدان نبرد نقطه‌ای و انیمیشن عملیات", "em": "به‌زودی", "state": "wait"},
	]
	var ry := 176.0
	for i in road.size():
		var rd: Dictionary = road[i]
		var y := ry + i * 17.0
		var st: String = rd["state"]
		var bc := Color(0.14, 0.20, 0.15, 0.95)
		var bd := Color(UI.GOOD, 0.75)
		var nc := Color("#CFE6BF")
		if st == "current":
			bc = Color(0.25, 0.30, 0.19, 0.98)
			bd = Color(UI.GOLD, 0.9)
			nc = UI.GOLD_LIGHT
		elif st == "wait":
			bc = Color(0.08, 0.10, 0.088, 0.95)
			bd = Color(1, 1, 1, 0.18)
			nc = UI.MUTED
		var badge := Panel.new()
		badge.add_theme_stylebox_override("panel", UI.sb(bc, 6, bd, 1))
		badge.position = Vector2(sw - pad - 13, y + 1.5)
		badge.size = Vector2(13, 13)
		badge.mouse_filter = Control.MOUSE_FILTER_IGNORE
		_sheet.add_child(badge)
		var nl := UI.label(str(rd["n"]), 7.0, nc, UI.f_bold, HORIZONTAL_ALIGNMENT_CENTER)
		nl.position = Vector2.ZERO
		nl.size = Vector2(13, 13)
		badge.add_child(nl)
		var tl := UI.label(str(rd["t"]), 8.2, UI.TEXT_BRIGHT if st != "wait" else UI.MUTED, UI.f_med, HORIZONTAL_ALIGNMENT_RIGHT)
		tl.position = Vector2(70, y)
		tl.size = Vector2(ih - 18 - 70, 15)
		_sheet.add_child(tl)
		var ec := UI.GOOD if st == "done" else (UI.GOLD_LIGHT if st == "current" else UI.DIM)
		var el := UI.label(str(rd["em"]), 6.6, ec, UI.f_semi, HORIZONTAL_ALIGNMENT_LEFT)
		el.position = Vector2(pad, y + 1)
		el.size = Vector2(52, 13)
		_sheet.add_child(el)

	var fine := UI.label_wrap("ساخته‌شده با Godot ۴.۸ — مدل‌ها و جلوه‌ها کدمحور، تصاویر پس‌زمینه و جنگنده با هوش مصنوعی، بدون بلندر", 6.8, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
	fine.position = Vector2(pad, sh - 34)
	fine.size = Vector2(ih, 24)
	_sheet.add_child(fine)


# ---------------- buy confirm ----------------

func _build_buy(sw: float, sh: float) -> void:
	var pad := 16.0
	var ih := sw - pad * 2.0
	var id: String = str(_modal_payload.get("id", ""))
	var w := _weapon_by_id(id)
	if w.is_empty():
		_close_modal(false)
		return
	var name := str(w.get("name", ""))
	var price := int(w.get("price", 0))
	var have := Save.coins()
	var left := have - price
	var afford := left >= 0

	_modal_header("تأیید خرید", "خرید %s" % name, sw)

	var body := UI.label_wrap("«%s» را با %s سکه از زرادخانه می‌خری؟" % [name, UI.fa(price)], 9.2, UI.TEXT, UI.f_med, HORIZONTAL_ALIGNMENT_RIGHT)
	body.position = Vector2(pad, 58)
	body.size = Vector2(ih, 36)
	_sheet.add_child(body)

	# sum box
	var box := Panel.new()
	box.add_theme_stylebox_override("panel", UI.sb(Color(0.035, 0.05, 0.04, 0.88), 7, Color(1, 1, 1, 0.10), 1))
	box.position = Vector2(pad, 96)
	box.size = Vector2(ih, 46)
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_sheet.add_child(box)
	var cells := [
		{"k": "قیمت", "v": "%s سکه" % UI.fa(price), "c": UI.GOLD_LIGHT},
		{"k": "موجودی فعلی", "v": "%s سکه" % UI.fa(have), "c": UI.TEXT_BRIGHT},
		{"k": "موجودی پس از خرید", "v": "%s سکه" % UI.fa(maxi(left, 0)), "c": UI.GOOD if afford else UI.DANGER},
	]
	var cw := ih / 3.0
	for i in cells.size():
		var cell: Dictionary = cells[i]
		# RTL: first cell on the right
		var cx := pad + (2 - i) * cw
		var kl := UI.label(str(cell["k"]), 6.6, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_CENTER)
		kl.position = Vector2(cx, 102)
		kl.size = Vector2(cw, 11)
		_sheet.add_child(kl)
		var vl := UI.label(str(cell["v"]), 9.4, cell["c"], UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER)
		vl.position = Vector2(cx, 115)
		vl.size = Vector2(cw, 14)
		_sheet.add_child(vl)
		if i < 2:
			var dv := ColorRect.new()
			dv.color = Color(1, 1, 1, 0.08)
			dv.position = Vector2(cx + cw - 0.5, 103)
			dv.size = Vector2(1, 28)
			dv.mouse_filter = Control.MOUSE_FILTER_IGNORE
			_sheet.add_child(dv)

	var fine := UI.label_wrap("پرداخت فقط با سکهٔ درون‌بازی انجام می‌شود؛ پول واقعی مصرف نمی‌شود.", 6.8, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
	fine.position = Vector2(pad, 148)
	fine.size = Vector2(ih, 20)
	_sheet.add_child(fine)

	var ok_w := 140.0
	var cancel_w := 84.0
	var by := sh - pad - 30.0
	var ok := _mk_button("تأیید و خرید" if afford else "سکه کافی نیست", "check" if afford else "close", "primary" if afford else "disabled", ok_w, 30.0, 9.2)
	ok.position = Vector2(sw - pad - ok_w, by)
	if not afford:
		ok.set_meta("label", _btn_text(ok))
	_sheet.add_child(ok)
	var cancel := _mk_button("انصراف", "", "ghost", cancel_w, 30.0, 9.0)
	cancel.position = Vector2(sw - pad - ok_w - 8.0 - cancel_w, by)
	cancel.pressed.connect(func() -> void: _close_modal(true))
	_sheet.add_child(cancel)
	if afford:
		ok.pressed.connect(func() -> void: _confirm_buy(id))
	else:
		ok.pressed.connect(func() -> void:
			Sfx.play("error")
			_vibrate(30)
			toast("سکه کافی نیست؛ %s سکهٔ دیگر لازم است." % UI.fa(price - have), "error"))


func _weapon_by_id(id: String) -> Dictionary:
	var raw: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://raw/data/weapons.json"))
	if raw is Dictionary:
		for wi in (raw as Dictionary).get("weapons", []):
			if wi is Dictionary and str((wi as Dictionary).get("id", "")) == id:
				return wi
	return {}


func _confirm_buy(id: String) -> void:
	var w := _weapon_by_id(id)
	if w.is_empty():
		_close_modal(false)
		return
	var price := int(w.get("price", 0))
	var ok := Save.buy_weapon(id, price)
	if ok:
		Sfx.play("purchase")
		_vibrate(35)
		_close_modal(false)
		toast("«%s» به زرادخانه اضافه شد" % str(w.get("name", "")), "good")
	else:
		Sfx.play("error")
		toast("سکه کافی نیست؛ %s سکهٔ دیگر لازم است." % UI.fa(maxi(price - Save.coins(), 0)), "error")
		_close_modal(false)


# ---------------- weapon details ----------------

func _build_details(sw: float, sh: float) -> void:
	var pad := 16.0
	var id: String = str(_modal_payload.get("id", ""))
	var w := _weapon_by_id(id)
	if w.is_empty():
		_close_modal(false)
		return
	var cat := str(w.get("category", ""))
	var raw_cats: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://raw/data/weapons.json"))
	var single := cat
	if raw_cats is Dictionary:
		for ci in (raw_cats as Dictionary).get("categories", []):
			if ci is Dictionary and str((ci as Dictionary).get("id", "")) == cat:
				single = str((ci as Dictionary).get("single", cat))
	_modal_header("برگهٔ مشخصات · %s · %s" % [single, str(w.get("code", ""))], str(w.get("name", "")), sw)

	var sub := UI.label("%s  ·  %s  ·  %s" % [str(w.get("full", "")), str(w.get("role", "")), str(w.get("origin", ""))], 7.1, Color(UI.GOLD_LIGHT, 0.82), UI.f_med, HORIZONTAL_ALIGNMENT_RIGHT)
	sub.position = Vector2(pad, 53)
	sub.size = Vector2(sw - pad * 2.0, 11)
	sub.clip_text = true
	sub.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_sheet.add_child(sub)

	var view_h := sh - 68.0 - 44.0
	var scroll := ScrollContainer.new()
	scroll.position = Vector2(pad, 68)
	scroll.size = Vector2(sw - pad * 2.0, view_h)
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_AUTO
	scroll.follow_focus = false
	_sheet.add_child(scroll)
	# slim custom scrollbar
	var vsb := scroll.get_v_scroll_bar()
	vsb.custom_minimum_size.x = 5.0
	vsb.add_theme_stylebox_override("scroll", UI.sb(Color(1, 1, 1, 0.05), 2))
	vsb.add_theme_stylebox_override("grabber", UI.sb(Color(UI.GOLD_LIGHT, 0.5), 2))
	vsb.add_theme_stylebox_override("grabber_highlight", UI.sb(Color(UI.GOLD_LIGHT, 0.75), 2))
	vsb.add_theme_stylebox_override("grabber_pressed", UI.sb(UI.GOLD_LIGHT, 2))

	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 3)
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(col)

	var desc := UI.label_wrap(str(w.get("desc", "")), 8.2, UI.TEXT, UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
	col.add_child(desc)

	_add_detail_section(col, "مشخصات فنی", w.get("specs", []))
	_add_detail_section(col, "جزئیات بیشتر", w.get("more", []))
	var an_head := UI.label("تحلیل", 7.2, UI.GOLD, UI.f_semi, HORIZONTAL_ALIGNMENT_RIGHT)
	an_head.custom_minimum_size = Vector2(0, 18)
	col.add_child(an_head)
	var an := UI.label_wrap(str(w.get("analysis", "")), 8.2, Color("#BCC5B8"), UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
	col.add_child(an)
	var spacer := Control.new()
	spacer.custom_minimum_size = Vector2(0, 4)
	col.add_child(spacer)

	var close := _mk_button("بستن", "check", "primary", 96, 28.0, 9.2)
	close.position = Vector2(sw - pad - 96, sh - pad - 28.0)
	close.pressed.connect(func() -> void: _close_modal(true))
	_sheet.add_child(close)
	var info := UI.label("برای مشاهدهٔ بقیهٔ جزئیات، فهرست را پایین بکش.", 6.8, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
	info.position = Vector2(pad, sh - pad - 22.0)
	info.size = Vector2(sw - pad * 2.0 - 108, 11)
	_sheet.add_child(info)


func _add_detail_section(col: VBoxContainer, title: String, rows: Variant) -> void:
	var head := UI.label(title, 7.2, UI.GOLD, UI.f_semi, HORIZONTAL_ALIGNMENT_RIGHT)
	head.custom_minimum_size = Vector2(0, 18)
	col.add_child(head)
	if not (rows is Array):
		return
	var first := true
	for r in rows:
		if not (r is Array) or (r as Array).size() < 2:
			continue
		if not first:
			var d := ColorRect.new()
			d.color = Color(1, 1, 1, 0.055)
			d.custom_minimum_size = Vector2(0, 1)
			col.add_child(d)
		first = false
		var row := HBoxContainer.new()
		row.layout_direction = Control.LAYOUT_DIRECTION_RTL
		row.add_theme_constant_override("separation", 10)
		col.add_child(row)
		var k := UI.label(str(r[0]), 7.5, UI.MUTED, UI.f_med, HORIZONTAL_ALIGNMENT_RIGHT)
		k.custom_minimum_size = Vector2(86, 0)
		k.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
		row.add_child(k)
		var v := UI.label_wrap(str(r[1]), 7.9, UI.TEXT_BRIGHT, UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(v)
		var sp := Control.new()
		sp.custom_minimum_size = Vector2(0, 2)
		col.add_child(sp)


# ------------------------------------------------------------------ input

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		if (event as InputEventKey).keycode == KEY_ESCAPE and _modal_layer != null and _modal_layer.visible:
			get_viewport().set_input_as_handled()
			_close_modal(true)
