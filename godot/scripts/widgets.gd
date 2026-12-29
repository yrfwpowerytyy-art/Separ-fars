extends RefCounted
## Custom-drawn small widgets (inner classes; no global class cache needed for raw PCK loading).

class ToggleSwitch extends Control:
	signal toggled(value: bool)
	var on: bool = false
	var _t: float = 0.0
	var _anim: Tween

	func _init(initial: bool = false) -> void:
		on = initial
		_t = 1.0 if on else 0.0
		custom_minimum_size = Vector2(38, 20)
		mouse_filter = Control.MOUSE_FILTER_STOP
		mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
		focus_mode = Control.FOCUS_NONE

	func set_on(v: bool, animate: bool = true, emit: bool = false) -> void:
		on = v
		if animate:
			if _anim != null and _anim.is_valid():
				_anim.kill()
			if UI.reduce_motion:
				_t = 1.0 if on else 0.0
				queue_redraw()
			else:
				_anim = create_tween()
				_anim.tween_method(_set_t, _t, 1.0 if on else 0.0, 0.16).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
		else:
			_t = 1.0 if on else 0.0
			queue_redraw()
		if emit:
			toggled.emit(on)

	func _set_t(v: float) -> void:
		_t = v
		queue_redraw()

	func _gui_input(event: InputEvent) -> void:
		if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
			accept_event()
			set_on(not on, true, true)

	func _draw() -> void:
		var r := Rect2(Vector2.ZERO, size)
		var rad := size.y * 0.5
		var bg := UI.PANEL_2.lerp(UI.GOLD, _t * 0.8)
		var border := Color(1, 1, 1, 0.14).lerp(UI.GOLD_LIGHT, _t)
		var sb := StyleBoxFlat.new()
		sb.bg_color = bg
		sb.set_corner_radius_all(int(rad))
		sb.set_border_width_all(1)
		sb.border_color = border
		draw_style_box(sb, r)
		var kr := rad - 3.0
		var kx := lerpf(rad, size.x - rad, _t)
		var kc := Vector2(kx, size.y * 0.5)
		draw_circle(kc + Vector2(0, 0.8), kr, Color(0, 0, 0, 0.28))
		draw_circle(kc, kr, UI.TEXT_BRIGHT.lerp(Color("#FFF7E4"), _t))


class StatBar extends Control:
	var label_text: String = ""
	var value_text: String = ""
	var pct: float = 0.0
	var gold: bool = false
	var font_size: int = 9
	var _shown: float = 0.0
	var _target: float = 0.0
	var _anim: Tween

	func _init() -> void:
		custom_minimum_size = Vector2(0, 27)
		mouse_filter = Control.MOUSE_FILTER_IGNORE
		size_flags_horizontal = Control.SIZE_EXPAND_FILL

	func set_data(p_label: String, p_value: String, p_pct: float, p_gold: bool, animate: bool = true) -> void:
		label_text = p_label
		value_text = p_value
		pct = clampf(p_pct, 0.0, 100.0)
		gold = p_gold
		_target = pct
		if _anim != null and _anim.is_valid():
			_anim.kill()
		if animate and not UI.reduce_motion:
			_anim = create_tween()
			_anim.tween_method(_set_shown, _shown, _target, 0.42).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
		else:
			_shown = _target
		queue_redraw()

	func _set_shown(v: float) -> void:
		_shown = v
		queue_redraw()

	func _draw() -> void:
		var w := size.x
		var fs := font_size
		var f_label: Font = UI.f_med
		var f_val: Font = UI.f_semi
		var base_y := float(fs) + 3.0
		var lw := f_label.get_string_size(label_text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
		draw_string(f_label, Vector2(w - lw, base_y), label_text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, UI.TEXT)
		var vw := f_val.get_string_size(value_text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
		draw_string(f_val, Vector2(0, base_y), value_text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, UI.GOLD_LIGHT if gold else UI.TEXT_BRIGHT)
		# bar
		var by := size.y - 6.0
		var bh := 4.0
		var bg := StyleBoxFlat.new()
		bg.bg_color = Color("#2A342C")
		bg.set_corner_radius_all(2)
		draw_style_box(bg, Rect2(0, by, w, bh))
		var fw := maxf(3.0, w * (_shown / 100.0))
		if _shown > 0.5:
			var fg := StyleBoxFlat.new()
			fg.bg_color = UI.GOLD if gold else Color("#8FA27F")
			fg.set_corner_radius_all(2)
			draw_style_box(fg, Rect2(0, by, fw, bh))
			# small bright tick at the value end
			var tick := StyleBoxFlat.new()
			tick.bg_color = UI.GOLD_LIGHT if gold else UI.TEXT_BRIGHT
			tick.bg_color.a = 0.85
			tick.set_corner_radius_all(2)
			draw_style_box(tick, Rect2(clampf(fw - 5.0, 0.0, w - 5.0), by, 5.0, bh))


class RotateIcon extends Control:
	func _init() -> void:
		custom_minimum_size = Vector2(96, 96)
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		var c := size * 0.5
		var col := UI.GOLD
		var w := 2.6
		# phone (portrait) in the middle
		var ph := Rect2(c + Vector2(-17, -31), Vector2(34, 62))
		draw_style_box(_line_box(6, col, w), ph)
		draw_line(c + Vector2(-5, 24), c + Vector2(5, 24), Color(col, 0.85), 2.2, true)
		draw_circle(c + Vector2(0, -21), 1.8, Color(col, 0.9))
		# rotation arcs
		draw_arc(c, 44, deg_to_rad(-155), deg_to_rad(-70), 28, col, w, true)
		draw_arc(c, 44, deg_to_rad(25), deg_to_rad(110), 28, col, w, true)
		_arrow_head(c + Vector2(-15.0, -42.0), deg_to_rad(20), col)
		_arrow_head(c + Vector2(15.0, 42.0), deg_to_rad(200), col)

	func _line_box(radius: int, col: Color, bw: float) -> StyleBoxFlat:
		var s := StyleBoxFlat.new()
		s.bg_color = Color(0, 0, 0, 0)
		s.set_corner_radius_all(radius)
		s.set_border_width_all(int(round(bw)))
		s.border_color = col
		return s

	func _arrow_head(p: Vector2, ang: float, col: Color) -> void:
		var d := 9.0
		var a1 := ang + deg_to_rad(150)
		var a2 := ang - deg_to_rad(150)
		draw_line(p, p + Vector2(cos(a1), sin(a1)) * d, col, 2.6, true)
		draw_line(p, p + Vector2(cos(a2), sin(a2)) * d, col, 2.6, true)


class FrameDecor extends Control:
	func _init() -> void:
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		var w := size.x
		var h := size.y
		# inner hairline
		draw_rect(Rect2(6, 6, w - 12, h - 12), Color(UI.GOLD, 0.16), false, 1.0)
		# corner ticks
		var l := 16.0
		var c := Color(UI.GOLD, 0.62)
		var o := 3.0
		for corner in [[Vector2(o, o), 1, 1], [Vector2(w - o, o), -1, 1], [Vector2(o, h - o), 1, -1], [Vector2(w - o, h - o), -1, -1]]:
			var p: Vector2 = corner[0]
			var sx: int = corner[1]
			var sy: int = corner[2]
			draw_line(p, p + Vector2(l * sx, 0), c, 1.6, true)
			draw_line(p, p + Vector2(0, l * sy), c, 1.6, true)
		# tiny center-top marker
		draw_circle(Vector2(w * 0.5, 7), 1.4, Color(UI.GOLD, 0.5))


class Radar extends Control:
	var _phase: float = 0.0
	var _live: bool = false

	func _init() -> void:
		custom_minimum_size = Vector2(92, 92)
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func start() -> void:
		_live = not UI.reduce_motion
		set_process(_live)

	func _process(delta: float) -> void:
		_phase = fmod(_phase + delta * 0.55, TAU)
		queue_redraw()

	func _draw() -> void:
		var c := size * 0.5
		var r := minf(size.x, size.y) * 0.5 - 3.0
		var col := UI.GOLD
		draw_circle(c, r, Color(0.07, 0.11, 0.085, 0.85))
		for i in range(3):
			draw_arc(c, r * (0.38 + 0.30 * i), 0, TAU, 48, Color(col, 0.35 + 0.1 * i), 1.0, true)
		draw_line(c + Vector2(-r, 0), c + Vector2(r, 0), Color(col, 0.28), 1.0, true)
		draw_line(c + Vector2(0, -r), c + Vector2(0, r), Color(col, 0.28), 1.0, true)
		# sweep wedge
		var ang := _phase - PI * 0.5
		var pts := PackedVector2Array([c])
		for i in 13:
			var a := ang - float(i) * 0.085
			pts.append(c + Vector2(cos(a), sin(a)) * r)
		draw_colored_polygon(pts, Color(col, 0.14))
		draw_line(c, c + Vector2(cos(ang), sin(ang)) * r, Color(UI.GOLD_LIGHT, 0.9), 1.6, true)
		# static blips
		draw_circle(c + Vector2(r * 0.42, -r * 0.28), 2.4, UI.GOLD_LIGHT)
		draw_circle(c + Vector2(-r * 0.35, r * 0.36), 1.8, Color(UI.GOOD, 0.9))
		draw_circle(c + Vector2(r * 0.16, r * 0.5), 1.6, Color(UI.TEXT, 0.8))
		# centre mark
		draw_arc(c, 7.0, 0, TAU, 20, Color(UI.GOLD_LIGHT, 0.95), 1.4, true)
		draw_circle(c, 2.0, UI.GOLD_LIGHT)


class Divider extends Control:
	var color: Color = Color(1, 1, 1, 0.08)

	func _init() -> void:
		custom_minimum_size = Vector2(0, 1)
		mouse_filter = Control.MOUSE_FILTER_IGNORE
		size_flags_horizontal = Control.SIZE_EXPAND_FILL

	func _draw() -> void:
		draw_rect(Rect2(0, 0, size.x, 1), color)
