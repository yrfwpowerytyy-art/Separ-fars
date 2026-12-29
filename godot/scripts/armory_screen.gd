extends Control
## Armory («زرادخانه») — full-screen 2D HUD floating above the static 3D stage (stage.gd).
## RTL Persian layout: slim top bar, category pills, stats panel on the left, big circular
## prev/next arrows, compact buy bar, image-first scrollable weapon strip at the bottom.

signal back_requested
signal buy_requested(id: String)
signal info_requested(id: String)
signal toast_requested(text: String, kind: String)

const Widgets = preload("res://scripts/widgets.gd")

const CW := 78.0      # card width
const CH := 62.0      # card height
const GAP := 5.0
const PAD := 12.0
const STRIP_H := 72.0
const PANEL_W := 148.0
const PANEL_H := 208.0
const BUY_W := 268.0
const BUY_H := 34.0
const ARROW_D := 46.0

const TAB_ORDER := ["all", "fighters", "missiles", "mines"]
const TAB_WIDTHS := [56.0, 86.0, 76.0, 62.0]
const TAB_GAP := 6.0

var stage: Node = null
var input_locked: bool = false

var _active: bool = false
var _data_ok: bool = false
var _weapons: Array = []
var _cats: Array = []
var _cat_by_id: Dictionary = {}
var _by_id: Dictionary = {}
var _filter: String = "all"
var _list: Array = []
var _sel: String = ""
var _first_open: bool = true

# layout
var _shade_left: TextureRect
var _shade_top: TextureRect
var _shade_bottom: TextureRect
var _vignette: TextureRect
var _stage_dim: ColorRect
var _strip_line: ColorRect

# top bar
var _btn_back: Button
var _heading: Control
var _title_lbl: Label
var _kicker_lbl: Label
var _wallet: HBoxContainer
var _coin_lbl: Label
var _gem_lbl: Label
var _owned_lbl: Label

# tabs
var _tabs: Control
var _tab_btns: Dictionary = {}
var _tab_titles: Dictionary = {}
var _tab_counts: Dictionary = {}

# panel
var _panel: Panel
var _tag_pill: PanelContainer
var _tag_ic: TextureRect
var _tag_lbl: Label
var _code_lbl: Label
var _name_lbl: Label
var _en_lbl: Label
var _role_lbl: Label
var _stat_bars: Array = []
var _btn_info: Button
var _price_row: HBoxContainer
var _pr_kicker: Label
var _pr_coin: TextureRect
var _pr_val: Label
var _pr_check: TextureRect
var _pr_owned: Label

# arrows + buy bar
var _btn_left: Button
var _btn_right: Button
var _buy_bar: Panel
var _buy_btn: Button
var _buy_btn_ic: TextureRect
var _buy_btn_lbl: Label
var _buy_info: Control
var _b_price_kicker: Label
var _b_coin: TextureRect
var _b_price: Label
var _b_check: TextureRect
var _b_owned: Label
var _b_note: Label

# strip
var _strip_wrap: Control
var _strip_content: Control
var _fade_l: TextureRect
var _fade_r: TextureRect
var _thumb_track: ColorRect
var _thumb: Panel
var _cards: Array = []
var _scroll: float = 0.0
var _max_scroll: float = 0.0
var _drag_on: bool = false
var _drag_moved: bool = false
var _press_x: float = 0.0
var _drag_start: float = 0.0
var _hover_idx: int = -1
var _scroll_tween: Tween
var _dim_tween: Tween
var _open_tween: Tween
var _shake_tween: Tween


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_load_data()
	_build_layers()
	if _data_ok:
		_build_top_bar()
		_build_tabs()
		_build_panel()
		_build_arrows()
		_build_buy_bar()
		_build_strip()
		_build_initial_selection()
	Save.changed.connect(_on_save_changed)
	resized.connect(_layout)
	call_deferred("_layout")


func _load_data() -> void:
	var raw: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://raw/data/weapons.json"))
	if not (raw is Dictionary):
		push_warning("weapons.json failed to load")
		return
	var d: Dictionary = raw
	_weapons = d.get("weapons", [])
	_cats = d.get("categories", [])
	for c in _cats:
		_cat_by_id[str((c as Dictionary).get("id", ""))] = c
	for w in _weapons:
		_by_id[str((w as Dictionary).get("id", ""))] = w
	_data_ok = _weapons.size() > 0


# ------------------------------------------------------------------ build helpers

func _grad_h(c0: Color, c1: Color, c2: Color, o1: float = 0.55) -> TextureRect:
	var r: TextureRect = UI.tex_rect(UI.gradient_tex([c0, c1, c2], [0.0, o1, 1.0], false, false), TextureRect.STRETCH_SCALE)
	return r


func _grad_v(c0: Color, c1: Color, c2: Color, o1: float = 0.55) -> TextureRect:
	var r: TextureRect = UI.tex_rect(UI.gradient_tex([c0, c1, c2], [0.0, o1, 1.0], true, false), TextureRect.STRETCH_SCALE)
	return r


func _build_layers() -> void:
	var dark := Color(0.030, 0.041, 0.034)
	_shade_left = _grad_h(Color(dark, 0.80), Color(dark, 0.42), Color(dark, 0.0), 0.50)
	add_child(_shade_left)
	_shade_top = _grad_v(Color(dark, 0.86), Color(dark, 0.42), Color(dark, 0.0), 0.55)
	add_child(_shade_top)
	_shade_bottom = _grad_v(Color(dark, 0.0), Color(dark, 0.62), Color(dark, 0.94), 0.42)
	add_child(_shade_bottom)
	_vignette = UI.tex_rect(UI.gradient_tex(
		[Color(0, 0, 0, 0.0), Color(0, 0, 0, 0.0), Color(0, 0, 0, 0.42)], [0.0, 0.62, 1.0], false, true),
		TextureRect.STRETCH_SCALE)
	add_child(_vignette)
	_stage_dim = UI.box(Color(0.02, 0.03, 0.025, 0.0))
	add_child(_stage_dim)


func _pill_button(icon_name: String, text: String, px_h: float, icon_px: float, font_px: int) -> Button:
	var b := Button.new()
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.custom_minimum_size = Vector2(0, px_h)
	var n := UI.sb(Color(0.055, 0.072, 0.060, 0.82), 5, Color(1, 1, 1, 0.13), 1)
	var h := UI.sb(Color(0.15, 0.19, 0.155, 0.96), 5, Color(UI.GOLD, 0.62), 1)
	var p := UI.sb(Color(0.04, 0.055, 0.045, 0.96), 5, Color(UI.GOLD, 0.8), 1)
	UI.style_button(b, n, h, p)
	var row := HBoxContainer.new()
	row.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	row.offset_left = 6
	row.offset_right = -9
	row.layout_direction = Control.LAYOUT_DIRECTION_RTL
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 4)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(row)
	var ic := UI.icon(icon_name, icon_px, UI.GOLD_LIGHT)
	ic.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(ic)
	var l := UI.label(text, font_px, UI.TEXT_BRIGHT, UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER)
	l.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(l)
	for c in row.get_children():
		(c as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE
	return b


func _build_top_bar() -> void:
	# thin hairline under the top bar
	var line := ColorRect.new()
	line.name = "TopLine"
	line.color = Color(UI.GOLD, 0.20)
	line.mouse_filter = Control.MOUSE_FILTER_IGNORE
	line.set_meta("topline", true)
	add_child(line)

	_btn_back = _pill_button("chevron_right", "بازگشت", 24.0, 11.0, 8.4)
	_btn_back.tooltip_text = "بازگشت به منوی اصلی"
	_btn_back.pressed.connect(func() -> void:
		Sfx.play("tap")
		back_requested.emit())
	add_child(_btn_back)

	_heading = Control.new()
	_heading.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_heading)
	_title_lbl = UI.label("زرادخانه", 14, Color("#F0EEE3"), UI.f_bold, HORIZONTAL_ALIGNMENT_RIGHT)
	_title_lbl.position = Vector2(0, 0)
	_title_lbl.size = Vector2(158, 19)
	_heading.add_child(_title_lbl)
	_kicker_lbl = UI.label("", 6.5, Color(UI.GOLD_LIGHT, 0.80), UI.f_med, HORIZONTAL_ALIGNMENT_RIGHT)
	_kicker_lbl.position = Vector2(0, 19)
	_kicker_lbl.size = Vector2(158, 10)
	_kicker_lbl.clip_text = true
	_kicker_lbl.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_heading.add_child(_kicker_lbl)

	_wallet = HBoxContainer.new()
	_wallet.add_theme_constant_override("separation", 5)
	_wallet.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_wallet)
	var c1: Array = _wallet_chip("coin", UI.GOLD_LIGHT, "موجودی", UI.fa(Save.coins()), "سکه")
	_coin_lbl = c1[1]
	(c1[0] as Control).tooltip_text = "سکه‌های بازی"
	_wallet.add_child(c1[0])
	var c2: Array = _wallet_chip("gem", UI.CYAN, "", UI.fa(Save.gems()), "الماس")
	_gem_lbl = c2[1]
	(c2[0] as Control).tooltip_text = "الماس‌ها"
	_wallet.add_child(c2[0])
	var c3: Array = _wallet_chip("check", UI.GOOD, "", "%s از %s" % [UI.fa(Save.owned().size()), UI.fa(_weapons.size())], "")
	_owned_lbl = c3[1]
	(c3[0] as Control).tooltip_text = "تجهیزات خریداری‌شده"
	_wallet.add_child(c3[0])

	_update_kicker()


func _wallet_chip(icon_name: String, icon_color: Color, kicker: String, value: String, unit: String) -> Array:
	var pc := PanelContainer.new()
	var st := UI.sb(Color(0.055, 0.072, 0.060, 0.80), 5, Color(1, 1, 1, 0.10), 1, 6, 2)
	pc.add_theme_stylebox_override("panel", st)
	pc.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	pc.mouse_filter = Control.MOUSE_FILTER_PASS
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 3)
	row.layout_direction = Control.LAYOUT_DIRECTION_RTL
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	pc.add_child(row)
	if kicker != "":
		var k := UI.label(kicker, 6.4, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_CENTER)
		k.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		row.add_child(k)
	var ic := UI.icon(icon_name, 10.0, icon_color)
	ic.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(ic)
	var v := UI.label(value, 8.8, UI.TEXT_BRIGHT, UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER)
	v.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(v)
	if unit != "":
		var u := UI.label(unit, 6.4, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_CENTER)
		u.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		row.add_child(u)
	for c in row.get_children():
		(c as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE
	return [pc, v]


func _update_kicker() -> void:
	var nf := 0
	var nm := 0
	var nn := 0
	for w in _weapons:
		var c := str((w as Dictionary).get("category", ""))
		if c == "fighters":
			nf += 1
		elif c == "missiles":
			nm += 1
		elif c == "mines":
			nn += 1
	_kicker_lbl.text = "%s سامانهٔ ایرانی · %s جنگنده · %s موشک · %s مین" % [UI.fa(_weapons.size()), UI.fa(nf), UI.fa(nm), UI.fa(nn)]


func _build_tabs() -> void:
	_tabs = Control.new()
	_tabs.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_tabs)
	for i in TAB_ORDER.size():
		var cid: String = TAB_ORDER[i]
		var b := Button.new()
		b.focus_mode = Control.FOCUS_NONE
		b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
		b.mouse_filter = Control.MOUSE_FILTER_STOP
		_tabs.add_child(b)
		var row := HBoxContainer.new()
		row.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		row.layout_direction = Control.LAYOUT_DIRECTION_RTL
		row.alignment = BoxContainer.ALIGNMENT_CENTER
		row.add_theme_constant_override("separation", 3)
		row.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(row)
		var title := ""
		var count := _weapons.size() if cid == "all" else 0
		if cid != "all":
			for w in _weapons:
				if str((w as Dictionary).get("category", "")) == cid:
					count += 1
			var ci: Dictionary = _cat_by_id.get(cid, {})
			title = str(ci.get("label", cid))
		else:
			title = "همه"
		var tl := UI.label(title, 8.2, UI.MUTED, UI.f_med, HORIZONTAL_ALIGNMENT_CENTER)
		tl.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		row.add_child(tl)
		var cl := UI.label(UI.fa(count), 7.0, UI.MUTED, UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER)
		cl.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		row.add_child(cl)
		for c in row.get_children():
			(c as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.pressed.connect(_on_tab_pressed.bind(cid))
		_tab_btns[cid] = b
		_tab_titles[cid] = tl
		_tab_counts[cid] = cl


func _tab_total_w() -> float:
	var t := 0.0
	for w in TAB_WIDTHS:
		t += float(w)
	return t + TAB_GAP * float(TAB_ORDER.size() - 1)


func _refresh_tabs() -> void:
	for cid in TAB_ORDER:
		var b: Button = _tab_btns.get(cid)
		if b == null:
			continue
		var on: bool = cid == _filter
		var n: Texture = null
		var h: Texture = null
		var p: Texture = null
		if on:
			var n1 := UI.sb(Color(0.205, 0.262, 0.195, 0.96), 12, Color(UI.GOLD, 0.88), 1)
			UI.sb_shadow(n1, Color(0, 0, 0, 0.35), 5, Vector2(0, 2))
			var h1 := UI.sb(Color(0.235, 0.30, 0.225, 0.98), 12, UI.GOLD_LIGHT, 1)
			var p1 := UI.sb(Color(0.17, 0.22, 0.16, 0.98), 12, UI.GOLD, 1)
			UI.style_button(b, n1, h1, p1)
		else:
			var n2 := UI.sb(Color(0.045, 0.060, 0.050, 0.72), 12, Color(1, 1, 1, 0.11), 1)
			var h2 := UI.sb(Color(0.10, 0.13, 0.105, 0.92), 12, Color(UI.GOLD, 0.48), 1)
			var p2 := UI.sb(Color(0.035, 0.047, 0.039, 0.94), 12, Color(UI.GOLD, 0.65), 1)
			UI.style_button(b, n2, h2, p2)
		var tl: Label = _tab_titles.get(cid)
		var cl: Label = _tab_counts.get(cid)
		if tl != null:
			tl.add_theme_color_override("font_color", UI.TEXT_BRIGHT if on else UI.MUTED)
			tl.add_theme_font_override("font", UI.f_semi if on else UI.f_med)
		if cl != null:
			cl.add_theme_color_override("font_color", UI.GOLD_LIGHT if on else UI.DIM)


func _build_panel() -> void:
	_panel = Panel.new()
	_panel.mouse_filter = Control.MOUSE_FILTER_STOP
	var st := UI.sb(Color(0.050, 0.066, 0.054, 0.88), 8, Color(UI.GOLD, 0.32), 1)
	UI.sb_shadow(st, Color(0, 0, 0, 0.45), 12, Vector2(0, 5))
	_panel.add_theme_stylebox_override("panel", st)
	add_child(_panel)

	# tag pill (category) at top-right + code at top-left
	_tag_pill = PanelContainer.new()
	_tag_pill.add_theme_stylebox_override("panel", UI.sb(Color(UI.GOLD, 0.14), 4, Color(UI.GOLD, 0.46), 1, 5, 1))
	_tag_pill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_panel.add_child(_tag_pill)
	var tag_row := HBoxContainer.new()
	tag_row.add_theme_constant_override("separation", 3)
	tag_row.layout_direction = Control.LAYOUT_DIRECTION_RTL
	tag_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_tag_pill.add_child(tag_row)
	_tag_ic = UI.icon("jet", 9.0, UI.GOLD_LIGHT)
	_tag_ic.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	tag_row.add_child(_tag_ic)
	_tag_lbl = UI.label("جنگنده", 7.0, UI.GOLD_LIGHT, UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER)
	_tag_lbl.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	tag_row.add_child(_tag_lbl)

	_code_lbl = UI.label("F-14A", 7.4, Color(UI.GOLD_LIGHT, 0.78), UI.f_semi, HORIZONTAL_ALIGNMENT_LEFT, false)
	_code_lbl.clip_text = true
	_panel.add_child(_code_lbl)

	_name_lbl = UI.label("", 14.5, Color("#F1EFE5"), UI.f_bold, HORIZONTAL_ALIGNMENT_RIGHT)
	_name_lbl.clip_text = true
	_name_lbl.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_panel.add_child(_name_lbl)

	_en_lbl = UI.label("", 6.6, Color(UI.GOLD_LIGHT, 0.74), UI.f_med, HORIZONTAL_ALIGNMENT_RIGHT, false)
	_en_lbl.clip_text = true
	_en_lbl.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_panel.add_child(_en_lbl)

	_role_lbl = UI.label("", 7.3, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
	_role_lbl.clip_text = true
	_role_lbl.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_panel.add_child(_role_lbl)

	var div := ColorRect.new()
	div.color = Color(1, 1, 1, 0.10)
	div.mouse_filter = Control.MOUSE_FILTER_IGNORE
	div.position = Vector2(10, 74)
	div.size = Vector2(PANEL_W - 20, 1)
	_panel.add_child(div)

	_stat_bars.clear()
	for i in range(4):
		var bar: Widgets.StatBar = Widgets.StatBar.new()
		bar.font_size = 8.3
		bar.custom_minimum_size = Vector2(PANEL_W - 20, 25)
		bar.position = Vector2(10, 78 + i * 25)
		bar.size = Vector2(PANEL_W - 20, 25)
		_panel.add_child(bar)
		_stat_bars.append(bar)

	var hair := ColorRect.new()
	hair.color = Color(1, 1, 1, 0.08)
	hair.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hair.position = Vector2(10, 180.5)
	hair.size = Vector2(PANEL_W - 20, 1)
	_panel.add_child(hair)

	# info button (bottom-left)
	_btn_info = Button.new()
	_btn_info.focus_mode = Control.FOCUS_NONE
	_btn_info.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	_btn_info.tooltip_text = "مشخصات کامل تجهیز"
	var ni := UI.sb(Color(0.09, 0.12, 0.098, 0.92), 9, Color(1, 1, 1, 0.20), 1)
	var hi := UI.sb(Color(0.18, 0.23, 0.185, 0.98), 9, Color(UI.GOLD, 0.75), 1)
	var pi := UI.sb(Color(0.06, 0.08, 0.066, 0.98), 9, UI.GOLD, 1)
	UI.style_button(_btn_info, ni, hi, pi)
	_btn_info.position = Vector2(10, 184)
	_btn_info.size = Vector2(18, 18)
	_btn_info.pressed.connect(func() -> void:
		Sfx.play("tap")
		info_requested.emit(_sel))
	_panel.add_child(_btn_info)
	var info_ic := UI.icon("info", 10.0, UI.TEXT)
	info_ic.position = Vector2(4, 4)
	info_ic.size = Vector2(10, 10)
	_btn_info.add_child(info_ic)

	# price / owned status (bottom-right, RTL row)
	_price_row = HBoxContainer.new()
	_price_row.position = Vector2(32, 184)
	_price_row.size = Vector2(PANEL_W - 42, 18)
	_price_row.layout_direction = Control.LAYOUT_DIRECTION_RTL
	_price_row.alignment = BoxContainer.ALIGNMENT_BEGIN
	_price_row.add_theme_constant_override("separation", 3)
	_price_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_panel.add_child(_price_row)
	_pr_kicker = UI.label("قیمت", 6.4, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_CENTER)
	_pr_kicker.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_price_row.add_child(_pr_kicker)
	_pr_coin = UI.icon("coin", 9.0, UI.GOLD_LIGHT)
	_pr_coin.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_price_row.add_child(_pr_coin)
	_pr_val = UI.label("۰", 9.2, UI.GOLD_LIGHT, UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER)
	_pr_val.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_price_row.add_child(_pr_val)
	_pr_check = UI.icon("check", 9.5, UI.GOOD)
	_pr_check.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_price_row.add_child(_pr_check)
	_pr_owned = UI.label("در زرادخانه", 7.8, UI.GOOD, UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER)
	_pr_owned.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_price_row.add_child(_pr_owned)
	for c in _price_row.get_children():
		(c as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE


func _circle_button(icon_name: String, tip: String, on_press: Callable) -> Button:
	var b := Button.new()
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.tooltip_text = tip
	b.custom_minimum_size = Vector2(ARROW_D, ARROW_D)
	var r := int(ARROW_D * 0.5)
	var n := UI.sb(Color(0.050, 0.066, 0.054, 0.80), r, Color(UI.GOLD, 0.55), 1)
	UI.sb_shadow(n, Color(0, 0, 0, 0.42), 8, Vector2(0, 3))
	var h := UI.sb(Color(0.155, 0.20, 0.16, 0.95), r, UI.GOLD_LIGHT, 1)
	UI.sb_shadow(h, Color(0, 0, 0, 0.38), 8, Vector2(0, 3))
	var p := UI.sb(Color(0.10, 0.13, 0.105, 0.98), r, UI.GOLD, 1)
	UI.style_button(b, n, h, p)
	var ic := UI.icon(icon_name, 17.0, UI.GOLD_LIGHT)
	ic.position = Vector2((ARROW_D - 17.0) * 0.5, (ARROW_D - 17.0) * 0.5)
	ic.size = Vector2(17, 17)
	b.add_child(ic)
	b.pressed.connect(on_press)
	return b


func _build_arrows() -> void:
	# Left button = "next" in RTL reading order (later items sit to the left in the strip).
	_btn_left = _circle_button("chevron_left", "تجهیز بعدی", func() -> void: _on_arrow(+1))
	add_child(_btn_left)
	_btn_right = _circle_button("chevron_right", "تجهیز قبلی", func() -> void: _on_arrow(-1))
	add_child(_btn_right)


func _build_buy_bar() -> void:
	_buy_bar = Panel.new()
	_buy_bar.mouse_filter = Control.MOUSE_FILTER_STOP
	var st := UI.sb(Color(0.052, 0.068, 0.056, 0.92), 8, Color(UI.GOLD, 0.34), 1)
	UI.sb_shadow(st, Color(0, 0, 0, 0.48), 12, Vector2(0, 5))
	_buy_bar.add_theme_stylebox_override("panel", st)
	add_child(_buy_bar)

	_buy_info = Control.new()
	_buy_info.position = Vector2(8, 4)
	_buy_info.size = Vector2(108, 26)
	_buy_info.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_buy_bar.add_child(_buy_info)

	var row := HBoxContainer.new()
	row.position = Vector2(0, 1)
	row.size = Vector2(108, 13)
	row.layout_direction = Control.LAYOUT_DIRECTION_RTL
	row.alignment = BoxContainer.ALIGNMENT_BEGIN
	row.add_theme_constant_override("separation", 3)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_buy_info.add_child(row)
	_b_price_kicker = UI.label("قیمت", 6.3, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_CENTER)
	_b_price_kicker.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(_b_price_kicker)
	_b_coin = UI.icon("coin", 9.0, UI.GOLD_LIGHT)
	_b_coin.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(_b_coin)
	_b_price = UI.label("۰", 9.2, UI.GOLD_LIGHT, UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER)
	_b_price.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(_b_price)
	_b_check = UI.icon("check", 9.5, UI.GOOD)
	_b_check.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(_b_check)
	_b_owned = UI.label("دارایی شما", 7.8, UI.GOOD, UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER)
	_b_owned.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(_b_owned)
	for c in row.get_children():
		(c as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE

	_b_note = UI.label("", 6.3, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
	_b_note.position = Vector2(0, 14)
	_b_note.size = Vector2(108, 10)
	_b_note.clip_text = true
	_b_note.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_buy_info.add_child(_b_note)

	_buy_btn = Button.new()
	_buy_btn.focus_mode = Control.FOCUS_NONE
	_buy_btn.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	_buy_btn.position = Vector2(BUY_W - 6 - 140, 4)
	_buy_btn.size = Vector2(140, 26)
	_buy_btn.pressed.connect(_on_buy_pressed)
	_buy_bar.add_child(_buy_btn)
	var brow := HBoxContainer.new()
	brow.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	brow.offset_left = 6
	brow.offset_right = -6
	brow.layout_direction = Control.LAYOUT_DIRECTION_RTL
	brow.alignment = BoxContainer.ALIGNMENT_CENTER
	brow.add_theme_constant_override("separation", 5)
	brow.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_buy_btn.add_child(brow)
	_buy_btn_lbl = UI.label("خرید و افزودن", 9.3, Color("#F4F1E6"), UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER)
	_buy_btn_lbl.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	brow.add_child(_buy_btn_lbl)
	_buy_btn_ic = UI.icon("coin", 11.0, UI.GOLD_LIGHT)
	_buy_btn_ic.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	brow.add_child(_buy_btn_ic)
	for c in brow.get_children():
		(c as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE


func _build_strip() -> void:
	_strip_line = ColorRect.new()
	_strip_line.color = Color(UI.GOLD, 0.22)
	_strip_line.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_strip_line)

	_strip_wrap = Control.new()
	_strip_wrap.clip_contents = true
	_strip_wrap.mouse_filter = Control.MOUSE_FILTER_STOP
	_strip_wrap.mouse_default_cursor_shape = Control.CURSOR_DRAG
	_strip_wrap.gui_input.connect(_on_strip_input)
	_strip_wrap.mouse_exited.connect(_on_strip_exited)
	add_child(_strip_wrap)

	_strip_content = Control.new()
	_strip_content.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_strip_wrap.add_child(_strip_content)

	# edge fades + scrollbar (over the strip, below nothing else)
	_fade_l = _grad_h(Color(0.03, 0.04, 0.033, 0.96), Color(0.03, 0.04, 0.033, 0.55), Color(0.03, 0.04, 0.033, 0.0), 0.5)
	_fade_l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_fade_l)
	_fade_r = _grad_h(Color(0.03, 0.04, 0.033, 0.0), Color(0.03, 0.04, 0.033, 0.55), Color(0.03, 0.04, 0.033, 0.96), 0.5)
	_fade_r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_fade_r)

	_thumb_track = ColorRect.new()
	_thumb_track.color = Color(1, 1, 1, 0.06)
	_thumb_track.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_thumb_track)
	_thumb = Panel.new()
	_thumb.add_theme_stylebox_override("panel", UI.sb(Color(UI.GOLD_LIGHT, 0.55), 2))
	_thumb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_thumb)


func _build_initial_selection() -> void:
	_sel = ""
	_apply_filter("all", false)
	_first_open = true


# ------------------------------------------------------------------ cards

func _card_style(selected: bool, owned: bool, hov: bool) -> StyleBoxFlat:
	var bg := Color(0.058, 0.074, 0.064, 0.88)
	var border := Color(1, 1, 1, 0.10)
	var bw := 1
	if selected:
		bg = Color(0.125, 0.16, 0.125, 0.97)
		border = Color(UI.GOLD, 0.95)
		bw = 1
	elif hov:
		bg = Color(0.10, 0.13, 0.105, 0.95)
		border = Color(UI.GOLD, 0.52)
	return UI.sb(bg, 5, border, bw)


func _make_radial_glow() -> TextureRect:
	var r: TextureRect = UI.tex_rect(UI.gradient_tex(
		[Color(0.62, 0.72, 0.52, 0.26), Color(0.45, 0.56, 0.38, 0.10), Color(0.3, 0.4, 0.28, 0.0)],
		[0.0, 0.55, 1.0], false, true), TextureRect.STRETCH_SCALE)
	return r


func _rebuild_cards() -> void:
	for c in _cards:
		(c["root"] as Node).queue_free()
	_cards.clear()
	var n := _list.size()
	var content_w := PAD * 2.0 + n * CW + maxf(0.0, n - 1) * GAP
	_strip_content.size = Vector2(content_w, CH)
	for i in n:
		var id: String = _list[i]
		var w: Dictionary = _by_id[id]
		var root := Control.new()
		root.mouse_filter = Control.MOUSE_FILTER_IGNORE
		root.size = Vector2(CW, CH)
		root.position = Vector2(PAD + (n - 1 - i) * (CW + GAP), 0)
		_strip_content.add_child(root)

		var bg := Panel.new()
		bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
		bg.position = Vector2.ZERO
		bg.size = Vector2(CW, CH)
		root.add_child(bg)

		var glow := _make_radial_glow()
		glow.position = Vector2(6, 1)
		glow.size = Vector2(CW - 12, 44)
		root.add_child(glow)

		var thumb := TextureRect.new()
		thumb.texture = UI.raw_texture("res://raw/ui/thumbs/%s.png" % id)
		thumb.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		thumb.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		thumb.mouse_filter = Control.MOUSE_FILTER_IGNORE
		thumb.position = Vector2(3, 2)
		thumb.size = Vector2(CW - 6, 42)
		root.add_child(thumb)

		var name_lbl := UI.label(str(w.get("name", id)), 7.6, UI.MUTED, UI.f_med, HORIZONTAL_ALIGNMENT_CENTER)
		name_lbl.clip_text = true
		name_lbl.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		name_lbl.position = Vector2(3, 43)
		name_lbl.size = Vector2(CW - 6, 17)
		root.add_child(name_lbl)

		# tiny price pill (top-left)
		var pill := PanelContainer.new()
		pill.add_theme_stylebox_override("panel", UI.sb(Color(0.025, 0.036, 0.03, 0.82), 6, Color(1, 1, 1, 0.08), 1, 3, 0))
		pill.mouse_filter = Control.MOUSE_FILTER_IGNORE
		pill.position = Vector2(3, 3)
		root.add_child(pill)
		var prow := HBoxContainer.new()
		prow.add_theme_constant_override("separation", 2)
		prow.layout_direction = Control.LAYOUT_DIRECTION_RTL
		prow.mouse_filter = Control.MOUSE_FILTER_IGNORE
		pill.add_child(prow)
		var pic := UI.icon("coin", 7.0, UI.GOLD_LIGHT)
		pic.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		prow.add_child(pic)
		var pl := UI.label(UI.fa(int(w.get("price", 0))), 6.3, UI.GOLD_LIGHT, UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER)
		pl.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		prow.add_child(pl)
		for c2 in prow.get_children():
			(c2 as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE
		pill.reset_size()

		# owned check badge (top-right)
		var badge := Panel.new()
		badge.add_theme_stylebox_override("panel", UI.sb(Color(0.14, 0.22, 0.15, 0.96), 7, Color(UI.GOOD, 0.85), 1))
		badge.mouse_filter = Control.MOUSE_FILTER_IGNORE
		badge.position = Vector2(CW - 3 - 14, 3)
		badge.size = Vector2(14, 14)
		root.add_child(badge)
		var bic := UI.icon("check", 8.5, Color("#CFE6BF"))
		bic.position = Vector2(2.75, 2.75)
		bic.size = Vector2(8.5, 8.5)
		badge.add_child(bic)

		# selected marker line
		var sel_line := Panel.new()
		sel_line.add_theme_stylebox_override("panel", UI.sb(UI.GOLD, 2))
		sel_line.mouse_filter = Control.MOUSE_FILTER_IGNORE
		sel_line.position = Vector2(14, CH - 2.5)
		sel_line.size = Vector2(CW - 28, 2)
		root.add_child(sel_line)

		_cards.append({
			"id": id, "root": root, "bg": bg, "glow": glow, "thumb": thumb,
			"name": name_lbl, "pill": pill, "pill_lbl": pl, "badge": badge, "sel_line": sel_line,
		})


func _refresh_cards() -> void:
	var coins := Save.coins()
	for i in _cards.size():
		var c: Dictionary = _cards[i]
		var id: String = c["id"]
		var w: Dictionary = _by_id[id]
		var selected: bool = id == _sel
		var owned: bool = Save.is_owned(id)
		var hov: bool = i == _hover_idx
		var bg: Panel = c["bg"]
		bg.add_theme_stylebox_override("panel", _card_style(selected, owned, hov))
		var thumb: TextureRect = c["thumb"]
		thumb.modulate = Color(1, 1, 1, 1) if (selected or hov) else Color(0.80, 0.84, 0.80, 1.0)
		var glow: TextureRect = c["glow"]
		glow.modulate = Color(1, 1, 1, 1.0 if selected else (0.7 if hov else 0.42))
		var nl: Label = c["name"]
		nl.add_theme_color_override("font_color", UI.TEXT_BRIGHT if selected else (UI.TEXT if hov else Color("#A9B6A8")))
		nl.add_theme_font_override("font", UI.f_semi if selected else UI.f_med)
		var pill: PanelContainer = c["pill"]
		pill.visible = not owned
		var pl: Label = c["pill_lbl"]
		var price := int(w.get("price", 0))
		pl.add_theme_color_override("font_color", UI.GOLD_LIGHT if coins >= price else UI.DANGER)
		var badge: Panel = c["badge"]
		badge.visible = owned
		var sel_line: Panel = c["sel_line"]
		sel_line.visible = selected


# ------------------------------------------------------------------ refresh logic

func _apply_filter(cat: String, announce: bool) -> void:
	_filter = cat
	_list.clear()
	for w in _weapons:
		if cat == "all" or str((w as Dictionary).get("category", "")) == cat:
			_list.append(str((w as Dictionary).get("id", "")))
	if _list.is_empty():
		return
	if _sel == "" or not _list.has(_sel):
		_sel = _list[0]
	_rebuild_cards()
	_refresh_tabs()
	_refresh_wallet()
	_refresh_panel(true)
	_refresh_buy_bar()
	_refresh_cards()
	_max_scroll = maxf(0.0, _content_width() - _strip_wrap.size.x)
	_scroll = clampf(_scroll, 0.0, _max_scroll)
	_apply_strip_scroll()
	var idx := _list.find(_sel)
	if _strip_wrap.size.x > 1.0:
		_ensure_visible(idx, true)
	if stage != null and stage.has_method("show_weapon"):
		stage.show_weapon(_by_id[_sel])
	_flash_stage(announce)


func _content_width() -> float:
	var n := _list.size()
	if n == 0:
		return 0.0
	return PAD * 2.0 + n * CW + maxf(0.0, n - 1) * GAP


func _refresh_wallet() -> void:
	if _coin_lbl == null:
		return
	_coin_lbl.text = UI.fa(Save.coins())
	_gem_lbl.text = UI.fa(Save.gems())
	_owned_lbl.text = "%s از %s" % [UI.fa(Save.owned().size()), UI.fa(_weapons.size())]


func _refresh_panel(animate: bool = false) -> void:
	if _sel == "" or not _by_id.has(_sel):
		return
	var w: Dictionary = _by_id[_sel]
	var cat := str(w.get("category", ""))
	var ci: Dictionary = _cat_by_id.get(cat, {})
	_tag_lbl.text = str(ci.get("single", cat))
	_tag_ic.texture = UI.icon_tex(str(ci.get("icon", "jet")))
	var tag_row := _tag_pill.get_child(0) as Control
	_tag_pill.reset_size()
	var tsz := _tag_pill.get_combined_minimum_size()
	_tag_pill.position = Vector2(PANEL_W - 10.0 - tsz.x, 9)
	_tag_pill.size = Vector2(tsz.x, 16)
	_code_lbl.text = str(w.get("code", ""))
	_code_lbl.position = Vector2(10, 9)
	_code_lbl.size = Vector2(52, 16)
	_name_lbl.text = str(w.get("name", ""))
	_name_lbl.position = Vector2(8, 26)
	_name_lbl.size = Vector2(PANEL_W - 16, 20)
	_en_lbl.text = str(w.get("en", "")).to_upper()
	_en_lbl.position = Vector2(8, 46)
	_en_lbl.size = Vector2(PANEL_W - 16, 10)
	_role_lbl.text = str(w.get("role", ""))
	_role_lbl.position = Vector2(8, 57)
	_role_lbl.size = Vector2(PANEL_W - 16, 12)
	var stats: Array = w.get("stats", [])
	for i in range(4):
		var bar: Widgets.StatBar = _stat_bars[i]
		if i < stats.size() and stats[i] is Dictionary:
			var s: Dictionary = stats[i]
			bar.set_data(str(s.get("label", "")), str(s.get("value", "")), float(s.get("pct", 0.0)), bool(s.get("gold", false)), animate)
		else:
			bar.set_data("", "", 0.0, false, false)
	# price row
	var owned := Save.is_owned(_sel)
	var price := int(w.get("price", 0))
	var afford := Save.coins() >= price
	_pr_kicker.visible = not owned
	_pr_coin.visible = not owned
	_pr_val.visible = not owned
	_pr_check.visible = owned
	_pr_owned.visible = owned
	if not owned:
		_pr_val.text = UI.fa(price)
		_pr_val.add_theme_color_override("font_color", UI.GOLD_LIGHT if afford else UI.DANGER)
		_pr_coin.modulate = UI.GOLD_LIGHT if afford else UI.DANGER


func _refresh_buy_bar() -> void:
	if _sel == "" or not _by_id.has(_sel):
		return
	var w: Dictionary = _by_id[_sel]
	var owned := Save.is_owned(_sel)
	var price := int(w.get("price", 0))
	var coins := Save.coins()
	var afford := coins >= price
	var cat := str(w.get("category", ""))
	var ci: Dictionary = _cat_by_id.get(cat, {})
	var single := str(ci.get("single", "تجهیز"))

	_b_price_kicker.visible = not owned
	_b_coin.visible = not owned
	_b_price.visible = not owned
	_b_check.visible = owned
	_b_owned.visible = owned

	var n_ok := UI.sb(Color("#3D4E36"), 6, Color(UI.GOLD, 0.92), 1)
	UI.sb_shadow(n_ok, Color(0, 0, 0, 0.38), 5, Vector2(0, 2))
	var h_ok := UI.sb(Color("#4B6042"), 6, UI.GOLD_LIGHT, 1)
	UI.sb_shadow(h_ok, Color(0, 0, 0, 0.32), 5, Vector2(0, 2))
	var p_ok := UI.sb(Color("#2E3B2A"), 6, UI.GOLD, 1)

	if owned:
		var n_o := UI.sb(Color(0.13, 0.19, 0.14, 0.90), 6, Color(UI.GOOD, 0.55), 1)
		var h_o := UI.sb(Color(0.16, 0.23, 0.17, 0.95), 6, Color(UI.GOOD, 0.8), 1)
		UI.style_button(_buy_btn, n_o, h_o, n_o)
		_buy_btn_lbl.text = "در زرادخانهٔ شما"
		_buy_btn_lbl.add_theme_color_override("font_color", Color("#D5E7C7"))
		_buy_btn_ic.texture = UI.icon_tex("check")
		_buy_btn_ic.modulate = UI.GOOD
		_b_owned.text = "دارایی شما"
		_b_note.text = "%s · %s" % [str(w.get("code", "")), str(w.get("role", ""))]
		_b_note.add_theme_color_override("font_color", UI.MUTED)
	elif afford:
		UI.style_button(_buy_btn, n_ok, h_ok, p_ok)
		_buy_btn_lbl.text = "خرید و افزودن"
		_buy_btn_lbl.add_theme_color_override("font_color", Color("#F4F1E6"))
		_buy_btn_ic.texture = UI.icon_tex("coin")
		_buy_btn_ic.modulate = UI.GOLD_LIGHT
		_b_price.text = UI.fa(price)
		_b_price.add_theme_color_override("font_color", UI.GOLD_LIGHT)
		_b_coin.modulate = UI.GOLD_LIGHT
		_b_note.text = "موجودی شما: %s سکه" % UI.fa(coins)
		_b_note.add_theme_color_override("font_color", UI.MUTED)
	else:
		var n_p := UI.sb(Color(0.16, 0.085, 0.075, 0.92), 6, Color(UI.DANGER, 0.75), 1)
		UI.sb_shadow(n_p, Color(0, 0, 0, 0.35), 5, Vector2(0, 2))
		var h_p := UI.sb(Color(0.21, 0.11, 0.10, 0.96), 6, Color("#E39B8B"), 1)
		var p_p := UI.sb(Color(0.13, 0.07, 0.062, 0.98), 6, UI.DANGER, 1)
		UI.style_button(_buy_btn, n_p, h_p, p_p)
		_buy_btn_lbl.text = "موجودی ناکافی"
		_buy_btn_lbl.add_theme_color_override("font_color", Color("#F0C7BD"))
		_buy_btn_ic.texture = UI.icon_tex("close")
		_buy_btn_ic.modulate = Color("#E39B8B")
		_b_price.text = UI.fa(price)
		_b_price.add_theme_color_override("font_color", Color("#E39B8B"))
		_b_coin.modulate = Color("#E39B8B")
		_b_note.text = "%s سکهٔ دیگر لازم است" % UI.fa(price - coins)
		_b_note.add_theme_color_override("font_color", Color("#DE9C8D"))
	_buy_btn.tooltip_text = "" if owned else "خرید «%s»" % str(w.get("name", ""))


func _on_save_changed() -> void:
	if not _data_ok:
		return
	_refresh_wallet()
	_refresh_panel(false)
	_refresh_buy_bar()
	_refresh_cards()


# ------------------------------------------------------------------ selection / navigation

func _flash_stage(strong: bool = true) -> void:
	if _stage_dim == null:
		return
	if _dim_tween != null and _dim_tween.is_valid():
		_dim_tween.kill()
	if UI.reduce_motion:
		_stage_dim.color.a = 0.0
		return
	_stage_dim.color.a = 0.44 if strong else 0.22
	_dim_tween = create_tween()
	_dim_tween.tween_property(_stage_dim, "color:a", 0.0, 0.30).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)


func _select(id: String, user: bool = true) -> void:
	if id == "" or id == _sel or not _by_id.has(id):
		return
	_sel = id
	if stage != null and stage.has_method("show_weapon"):
		stage.show_weapon(_by_id[_sel])
	_refresh_panel(true)
	_refresh_buy_bar()
	_refresh_cards()
	_flash_stage(true)
	var idx := _list.find(_sel)
	_ensure_visible(idx, false)


func _on_tab_pressed(cat: String) -> void:
	if cat == _filter:
		Sfx.play("tap")
		return
	Sfx.play("tap")
	_hover_idx = -1
	_scroll = 0.0
	_apply_filter(cat, true)
	if _strip_wrap.size.x > 1.0:
		_ensure_visible(_list.find(_sel), true)


func _on_arrow(dir: int) -> void:
	if _list.is_empty():
		return
	var idx := _list.find(_sel)
	if idx < 0:
		idx = 0
	var nxt := (idx + dir + _list.size()) % _list.size()
	Sfx.play("servo", 1.0)
	_select(_list[nxt], true)


func _on_buy_pressed() -> void:
	if _sel == "":
		return
	var w: Dictionary = _by_id[_sel]
	var price := int(w.get("price", 0))
	if Save.is_owned(_sel):
		Sfx.play("tap")
		toast_requested.emit("«%s» از قبل در زرادخانهٔ شماست." % str(w.get("name", "")), "info")
		return
	if Save.coins() < price:
		Sfx.play("error")
		_vibrate(30)
		_shake_buy_bar()
		toast_requested.emit("سکه کافی نیست؛ %s سکهٔ دیگر لازم است." % UI.fa(price - Save.coins()), "error")
		return
	Sfx.play("tap")
	buy_requested.emit(_sel)


func _shake_buy_bar() -> void:
	if UI.reduce_motion or _buy_bar == null:
		return
	if _shake_tween != null and _shake_tween.is_valid():
		_shake_tween.kill()
	_shake_tween = create_tween()
	var x0 := _buy_bar.position.x
	for i in range(4):
		var amp := 5.0 if i % 2 == 0 else -4.0
		_shake_tween.tween_property(_buy_bar, "position:x", x0 + amp, 0.035)
	_shake_tween.tween_property(_buy_bar, "position:x", x0, 0.04)


func _vibrate(ms: int) -> void:
	if Save.setting("vibrate") == false:
		return
	if OS.has_feature("web") and ClassDB.class_exists("JavaScriptBridge"):
		JavaScriptBridge.eval("try{navigator.vibrate&&navigator.vibrate(%d);}catch(e){}" % ms, true)


# ------------------------------------------------------------------ strip scrolling

func _on_strip_input(event: InputEvent) -> void:
	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.button_index == MOUSE_BUTTON_LEFT:
			if mb.pressed:
				_drag_on = true
				_drag_moved = false
				_press_x = mb.position.x
				_drag_start = _scroll
				_kill_scroll_tween()
				_strip_wrap.accept_event()
			else:
				if _drag_on:
					_drag_on = false
					_strip_wrap.mouse_default_cursor_shape = Control.CURSOR_DRAG
					if not _drag_moved:
						var idx := _card_at(mb.position.x)
						if idx >= 0 and idx < _list.size():
							var id: String = _list[idx]
							if id != _sel:
								Sfx.play("tap")
								_select(id, true)
							else:
								Sfx.play("tap")
					_strip_wrap.accept_event()
		elif mb.pressed and (mb.button_index == MOUSE_BUTTON_WHEEL_DOWN or mb.button_index == MOUSE_BUTTON_WHEEL_LEFT):
			_scroll_by(CW + GAP)
			_strip_wrap.accept_event()
		elif mb.pressed and (mb.button_index == MOUSE_BUTTON_WHEEL_UP or mb.button_index == MOUSE_BUTTON_WHEEL_RIGHT):
			_scroll_by(-(CW + GAP))
			_strip_wrap.accept_event()
	elif event is InputEventMouseMotion:
		var mm := event as InputEventMouseMotion
		if _drag_on:
			var dx := mm.position.x - _press_x
			if absf(dx) > 5.0:
				_drag_moved = true
				_strip_wrap.mouse_default_cursor_shape = Control.CURSOR_ARROW
			if _drag_moved:
				_set_hover(-1)
				_set_scroll(_drag_start - dx)
		else:
			_set_hover(_card_at(mm.position.x))


func _on_strip_exited() -> void:
	if not _drag_on:
		_set_hover(-1)


func _card_at(x: float) -> int:
	var n := _list.size()
	if n == 0 or _strip_wrap.size.x <= 1.0:
		return -1
	var base := _strip_wrap.size.x - _content_width() + _scroll
	var cx := x - base - PAD
	if cx < 0.0:
		return -1
	var col := int(floor(cx / (CW + GAP)))
	if col < 0 or col >= n:
		return -1
	var within := cx - float(col) * (CW + GAP)
	if within > CW:
		return -1
	return n - 1 - col


func _set_hover(idx: int) -> void:
	if idx == _hover_idx:
		return
	_hover_idx = idx
	_refresh_cards()


func _set_scroll(v: float) -> void:
	_scroll = clampf(v, 0.0, _max_scroll)
	_apply_strip_scroll()


func _scroll_by(delta: float) -> void:
	_kill_scroll_tween()
	_set_scroll(_scroll + delta)


func _kill_scroll_tween() -> void:
	if _scroll_tween != null and _scroll_tween.is_valid():
		_scroll_tween.kill()


func _apply_strip_scroll() -> void:
	if _strip_wrap == null:
		return
	var wrap_w := _strip_wrap.size.x
	var content_w := _content_width()
	_max_scroll = maxf(0.0, content_w - wrap_w)
	_scroll = clampf(_scroll, 0.0, _max_scroll)
	var base := wrap_w - content_w + _scroll
	_strip_content.position = Vector2(base, 4)
	# edge fades: left side shows later items (content overflows left when scroll < max)
	_fade_l.modulate.a = 1.0 if _scroll < _max_scroll - 1.0 else 0.0
	_fade_r.modulate.a = 1.0 if _scroll > 1.0 else 0.0
	# scrollbar
	if wrap_w > 80.0:
		var track_l := 24.0
		var track_w := wrap_w - 48.0
		_thumb_track.visible = _max_scroll > 0.5
		_thumb.visible = _max_scroll > 0.5
		if _max_scroll > 0.5:
			var thumb_w := clampf(track_w * wrap_w / maxf(1.0, content_w), 24.0, track_w)
			var frac := _scroll / _max_scroll
			_thumb.size = Vector2(thumb_w, 2.5)
			_thumb.position = Vector2(track_l + (track_w - thumb_w) * (1.0 - frac), _strip_wrap.position.y + 66.5)
	else:
		_thumb_track.visible = false
		_thumb.visible = false


func _ensure_visible(idx: int, instant: bool) -> void:
	if idx < 0 or idx >= _list.size() or _strip_wrap.size.x <= 1.0:
		return
	var wrap_w := _strip_wrap.size.x
	var content_w := _content_width()
	_max_scroll = maxf(0.0, content_w - wrap_w)
	if _max_scroll <= 0.5:
		_set_scroll(0.0)
		return
	var margin := PAD + 2.0
	var base0 := wrap_w - content_w
	var n := _list.size()
	var card_l := PAD + float(n - 1 - idx) * (CW + GAP)
	var card_r := card_l + CW
	# base + scroll + card_l >= margin   and   base + scroll + card_r <= wrap_w - margin
	var lo := margin - base0 - card_l
	var hi := wrap_w - margin - base0 - card_r
	var target := _scroll
	if _scroll < lo:
		target = lo
	elif _scroll > hi:
		target = hi
	else:
		return
	target = clampf(target, 0.0, _max_scroll)
	_kill_scroll_tween()
	if instant or UI.reduce_motion:
		_set_scroll(target)
		return
	_scroll_tween = create_tween()
	_scroll_tween.tween_method(_set_scroll, _scroll, target, 0.20).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)


# ------------------------------------------------------------------ lifecycle / layout / input

func set_active(v: bool) -> void:
	if _active == v and visible == v:
		return
	_active = v
	visible = v
	if v:
		if stage != null:
			stage.set_active(true)
			if _sel != "" and _data_ok:
				stage.show_weapon(_by_id[_sel])
		call_deferred("_on_open")
	else:
		if stage != null:
			stage.set_active(false)
		_kill_scroll_tween()
		if _dim_tween != null and _dim_tween.is_valid():
			_dim_tween.kill()
		if _open_tween != null and _open_tween.is_valid():
			_open_tween.kill()
		_drag_on = false


func _on_open() -> void:
	if not _active or not _data_ok:
		return
	_layout()
	_refresh_wallet()
	_refresh_tabs()
	_refresh_panel(true)
	_refresh_buy_bar()
	_refresh_cards()
	_apply_strip_scroll()
	_ensure_visible(_list.find(_sel), true)
	if stage != null and stage.has_method("show_weapon"):
		stage.show_weapon(_by_id[_sel])
	if UI.reduce_motion:
		modulate.a = 1.0
		_stage_dim.color.a = 0.0
	else:
		modulate.a = 0.0
		_open_tween = create_tween()
		_open_tween.tween_property(self, "modulate:a", 1.0, 0.22).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
		_flash_stage(true)
	_first_open = false


func _layout() -> void:
	if not _data_ok:
		return
	var s := size
	if s.x < 10.0 or s.y < 10.0:
		return
	var w := s.x
	var h := s.y
	var top_line := get_node_or_null("TopLine") as ColorRect
	if top_line != null:
		top_line.position = Vector2(0, 35.5)
		top_line.size = Vector2(w, 1)
	_shade_left.position = Vector2.ZERO
	_shade_left.size = Vector2(minf(w * 0.42, 300.0), h)
	_shade_top.position = Vector2.ZERO
	_shade_top.size = Vector2(w, 78)
	_shade_bottom.position = Vector2(0, h - 118.0)
	_shade_bottom.size = Vector2(w, 118.0)
	_vignette.position = Vector2.ZERO
	_vignette.size = Vector2(w, h)
	_stage_dim.position = Vector2.ZERO
	_stage_dim.size = Vector2(w, h)

	# top bar
	_btn_back.position = Vector2(w - 10.0 - 78.0, 6.0)
	_btn_back.size = Vector2(78.0, 24.0)
	_heading.position = Vector2(w - 10.0 - 78.0 - 10.0 - 158.0, 3.0)
	_heading.size = Vector2(158.0, 30.0)
	_wallet.position = Vector2(10.0, 7.0)
	_wallet.size = Vector2(240.0, 22.0)

	# tabs (RTL: first tab at the right)
	var total := _tab_total_w()
	_tabs.position = Vector2(round(w * 0.5 - total * 0.5), 38.0)
	_tabs.size = Vector2(total, 23.0)
	var x := total
	for i in TAB_ORDER.size():
		var cid: String = TAB_ORDER[i]
		var b: Button = _tab_btns.get(cid)
		var tw: float = TAB_WIDTHS[i]
		x -= tw
		if b != null:
			b.position = Vector2(x, 0)
			b.size = Vector2(tw, 23.0)
		x -= TAB_GAP

	# stats panel (left)
	_panel.position = Vector2(10.0, 62.0)
	_panel.size = Vector2(PANEL_W, PANEL_H)

	# big round arrows
	_btn_left.position = Vector2(184.0 - ARROW_D * 0.5, h - 103.0 - ARROW_D * 0.5)
	_btn_left.size = Vector2(ARROW_D, ARROW_D)
	_btn_right.position = Vector2(w - 27.0 - ARROW_D * 0.5, h - 103.0 - ARROW_D * 0.5)
	_btn_right.size = Vector2(ARROW_D, ARROW_D)

	# buy bar centred under the stage focus
	_buy_bar.position = Vector2(w * 0.5 + 57.0 - BUY_W * 0.5, h - 122.0)
	_buy_bar.size = Vector2(BUY_W, BUY_H)

	# bottom strip
	_strip_line.position = Vector2(0, h - STRIP_H - 1.0)
	_strip_line.size = Vector2(w, 1.0)
	_strip_wrap.position = Vector2(0, h - STRIP_H)
	_strip_wrap.size = Vector2(w, STRIP_H)
	_fade_l.position = Vector2(0, h - STRIP_H)
	_fade_l.size = Vector2(28.0, STRIP_H)
	_fade_r.position = Vector2(w - 28.0, h - STRIP_H)
	_fade_r.size = Vector2(28.0, STRIP_H)
	_thumb_track.position = Vector2(24.0, h - 5.0)
	_thumb_track.size = Vector2(maxf(0.0, w - 48.0), 1.0)
	_max_scroll = maxf(0.0, _content_width() - _strip_wrap.size.x)
	_scroll = clampf(_scroll, 0.0, _max_scroll)
	_apply_strip_scroll()
	if _sel != "":
		_ensure_visible(_list.find(_sel), true)


func _unhandled_input(event: InputEvent) -> void:
	if not _active or input_locked:
		return
	if event is InputEventKey and event.pressed and not event.echo:
		var k := (event as InputEventKey).keycode
		if k == KEY_ESCAPE:
			get_viewport().set_input_as_handled()
			Sfx.play("tap")
			back_requested.emit()
		elif k == KEY_LEFT:
			get_viewport().set_input_as_handled()
			_on_arrow(+1)
		elif k == KEY_RIGHT:
			get_viewport().set_input_as_handled()
			_on_arrow(-1)
