extends Control
## Main menu («سپرِ پارس») — cinematic 2D composite (dusk airbase + F-14 + missile) with RTL command UI.

signal start_requested
signal armory_requested
signal settings_requested
signal about_requested
signal sound_toggle_requested

const Widgets = preload("res://scripts/widgets.gd")

var _bg_clip: Control
var _bg_img: TextureRect
var _hero: Control
var _jet_img: TextureRect
var _missile_img: TextureRect
var _shade_right: TextureRect
var _shade_top: TextureRect
var _shade_bottom: TextureRect
var _scan: TextureRect
var _decor: Widgets.FrameDecor
var _vignette: TextureRect

var _hud: Panel
var _coin_lbl: Label
var _gem_lbl: Label
var _name_lbl: Label
var _rank_lbl: Label
var _xp_fill: Panel
var _xp_lbl: Label

var _brand: Control
var _kicker: Label
var _title: Label
var _subtitle: Label
var _crest: TextureRect

var _panel: Panel
var _panel_w: float = 220.0
var _panel_h: float = 148.0
var _btn_start: Button
var _btn_shop: Button
var _btn_settings: Button
var _btn_about: Button
var _btn_hud_settings: Button

var _footer: Panel
var _btn_sound: Button
var _sound_icon: TextureRect
var _sound_lbl: Label

var _hero_base: Vector2 = Vector2.ZERO
var _hero_size: Vector2 = Vector2.ZERO
var _t: float = 0.0
var _active: bool = true


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_build_background()
	_build_overlays()
	_build_hud()
	_build_brand()
	_build_panel()
	_build_footer()
	resized.connect(_layout)
	Save.changed.connect(refresh)
	refresh()
	call_deferred("_layout")


func _full(c: Control) -> void:
	c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)


func _scan_texture() -> Texture2D:
	var img := Image.create(4, 3, false, Image.FORMAT_RGBA8)
	img.fill(Color(0, 0, 0, 0))
	for x in 4:
		img.set_pixel(x, 0, Color(0, 0, 0, 0.11))
		img.set_pixel(x, 1, Color(1, 1, 1, 0.012))
	return ImageTexture.create_from_image(img)


func _build_background() -> void:
	_bg_clip = Control.new()
	_bg_clip.clip_contents = true
	_bg_clip.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_bg_clip)
	_bg_img = UI.tex_rect(UI.raw_texture("res://raw/menu/menu-bg.webp"))
	_bg_clip.add_child(_bg_img)
	_full(_bg_img)
	# unify palette slightly
	var tint: ColorRect = UI.box(Color(0.075, 0.10, 0.085, 0.20))
	_bg_clip.add_child(tint)
	_full(tint)
	_hero = Control.new()
	_hero.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_bg_clip.add_child(_hero)
	_jet_img = UI.tex_rect(UI.raw_texture("res://raw/menu/hero-jet-body.webp"))
	_hero.add_child(_jet_img)
	_full(_jet_img)
	_missile_img = UI.tex_rect(UI.raw_texture("res://raw/menu/hero-missile.webp"))
	_hero.add_child(_missile_img)
	_full(_missile_img)


func _build_overlays() -> void:
	_vignette = UI.tex_rect(UI.gradient_tex(
		[Color(0, 0, 0, 0.0), Color(0, 0, 0, 0.0), Color(0, 0, 0, 0.58)], [0.0, 0.56, 1.0], false, true), TextureRect.STRETCH_SCALE)
	add_child(_vignette)
	_full(_vignette)
	_shade_right = UI.tex_rect(UI.gradient_tex(
		[Color(0.035, 0.048, 0.040, 0.0), Color(0.035, 0.048, 0.040, 0.46), Color(0.035, 0.048, 0.040, 0.86)], [0.0, 0.55, 1.0], false, false), TextureRect.STRETCH_SCALE)
	add_child(_shade_right)
	_shade_top = UI.tex_rect(UI.gradient_tex(
		[Color(0.03, 0.04, 0.034, 0.78), Color(0.03, 0.04, 0.034, 0.30), Color(0.03, 0.04, 0.034, 0.0)], [0.0, 0.55, 1.0], true, false), TextureRect.STRETCH_SCALE)
	add_child(_shade_top)
	_shade_bottom = UI.tex_rect(UI.gradient_tex(
		[Color(0.03, 0.04, 0.034, 0.0), Color(0.03, 0.04, 0.034, 0.72), Color(0.03, 0.04, 0.034, 0.94)], [0.0, 0.55, 1.0], true, false), TextureRect.STRETCH_SCALE)
	add_child(_shade_bottom)
	_scan = TextureRect.new()
	_scan.texture = _scan_texture()
	_scan.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_scan.stretch_mode = TextureRect.STRETCH_TILE
	_scan.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_scan)
	_full(_scan)
	_decor = Widgets.FrameDecor.new()
	add_child(_decor)
	_full(_decor)


func _vfancy_button(text: String, icon_name: String, on_press: Callable) -> Button:
	var b := Button.new()
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.add_theme_stylebox_override("normal", UI.sb(Color(0.105, 0.14, 0.115, 0.78), 5, Color(1, 1, 1, 0.10), 1))
	b.add_theme_stylebox_override("hover", UI.sb(Color(0.16, 0.21, 0.17, 0.95), 5, Color(UI.GOLD, 0.5), 1))
	b.add_theme_stylebox_override("pressed", UI.sb(Color(0.085, 0.11, 0.09, 0.95), 5, Color(UI.GOLD, 0.7), 1))
	b.add_theme_stylebox_override("focus", StyleBoxEmpty.new())
	b.custom_minimum_size = Vector2(0, 25)
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.tooltip_text = text
	b.pressed.connect(on_press)
	var row := HBoxContainer.new()
	row.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 5)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(row)
	var ic := UI.icon(icon_name, 12.5, UI.GOLD_LIGHT)
	ic.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(ic)
	var l := UI.label(text, 9, UI.TEXT, UI.f_med, HORIZONTAL_ALIGNMENT_CENTER)
	l.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(l)
	for c in row.get_children():
		(c as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE
	return b


func _small_icon_button(icon_name: String, color: Color, tip: String, px: float = 28.0) -> Button:
	var b := Button.new()
	b.custom_minimum_size = Vector2(px, px)
	b.size = Vector2(px, px)
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.tooltip_text = tip
	var n := UI.sb(Color(0.095, 0.125, 0.10, 0.78), 5, Color(1, 1, 1, 0.12), 1)
	var h := UI.sb(Color(0.19, 0.25, 0.19, 0.96), 5, Color(UI.GOLD, 0.6), 1)
	var p := UI.sb(Color(0.075, 0.10, 0.08, 0.96), 5, Color(UI.GOLD, 0.8), 1)
	UI.style_button(b, n, h, p)
	var ic := UI.icon(icon_name, px * 0.52, color)
	ic.position = Vector2((px - px * 0.52) * 0.5, (px - px * 0.52) * 0.5)
	ic.size = Vector2(px * 0.52, px * 0.52)
	b.add_child(ic)
	return b


func _chip(icon_name: String, icon_color: Color, num_text: String, unit_text: String) -> Array:
	var pc := PanelContainer.new()
	var st := UI.sb(Color(0.075, 0.10, 0.082, 0.72), 5, Color(1, 1, 1, 0.08), 1)
	st.content_margin_left = 5
	st.content_margin_right = 5
	st.content_margin_top = 2
	st.content_margin_bottom = 2
	pc.add_theme_stylebox_override("panel", st)
	pc.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	pc.mouse_filter = Control.MOUSE_FILTER_PASS
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 3)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	pc.add_child(row)
	var ic := UI.icon(icon_name, 11.5, icon_color)
	ic.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(ic)
	var num := UI.label(num_text, 9, UI.TEXT_BRIGHT, UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER)
	num.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(num)
	var unit := UI.label(unit_text, 6.8, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_LEFT)
	unit.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(unit)
	for c in row.get_children():
		(c as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE
	pc.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	return [pc, num]


func _build_hud() -> void:
	_hud = Panel.new()
	_hud.mouse_filter = Control.MOUSE_FILTER_STOP
	var st := UI.sb(Color(0.062, 0.082, 0.068, 0.80), 7, Color(UI.GOLD, 0.26), 1)
	st.shadow_color = Color(0, 0, 0, 0.35)
	st.shadow_size = 8
	st.shadow_offset = Vector2(0, 3)
	_hud.add_theme_stylebox_override("panel", st)
	add_child(_hud)
	var row := HBoxContainer.new()
	row.name = "Row"
	row.add_theme_constant_override("separation", 5)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_hud.add_child(row)
	# visual L→R: settings, gems, coins, divider, profile
	var btn_set := _small_icon_button("sliders", UI.TEXT, "تنظیمات", 27.0)
	btn_set.pressed.connect(func() -> void:
		Sfx.play("tap")
		settings_requested.emit())
	row.add_child(btn_set)
	_btn_hud_settings = btn_set
	# gems
	var g := _chip("gem", UI.CYAN, UI.fa(Save.gems()), "الماس")
	row.add_child(g[0])
	_gem_lbl = g[1]
	(g[0] as Control).tooltip_text = "الماس‌ها"
	# coins
	var c := _chip("coin", UI.GOLD_LIGHT, UI.fa(Save.coins()), "سکه")
	row.add_child(c[0])
	_coin_lbl = c[1]
	(c[0] as Control).tooltip_text = "سکه‌های بازی"
	# divider
	var div := ColorRect.new()
	div.color = Color(1, 1, 1, 0.10)
	div.custom_minimum_size = Vector2(1, 22)
	div.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	div.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(div)
	# profile
	var prof := HBoxContainer.new()
	prof.add_theme_constant_override("separation", 5)
	prof.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	prof.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	prof.custom_minimum_size = Vector2(126, 30)
	prof.clip_contents = true
	prof.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(prof)
	# xp (visual left)
	var xpv := VBoxContainer.new()
	xpv.add_theme_constant_override("separation", 1)
	xpv.custom_minimum_size = Vector2(44, 0)
	xpv.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	xpv.mouse_filter = Control.MOUSE_FILTER_IGNORE
	prof.add_child(xpv)
	var xp_track := Panel.new()
	xp_track.custom_minimum_size = Vector2(44, 4)
	xp_track.add_theme_stylebox_override("panel", UI.sb(Color("#1B241E"), 2, Color(1, 1, 1, 0.08), 1))
	xp_track.mouse_filter = Control.MOUSE_FILTER_IGNORE
	xpv.add_child(xp_track)
	_xp_fill = Panel.new()
	_xp_fill.add_theme_stylebox_override("panel", UI.sb(UI.GOLD, 2))
	_xp_fill.position = Vector2(0, 0)
	_xp_fill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	xp_track.add_child(_xp_fill)
	_xp_lbl = UI.label("۲۲ از ۱۰۰ تجربه", 6.4, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_LEFT, true)
	xp_lbl_label(xpv)
	# text (visual center)
	var tv := VBoxContainer.new()
	tv.add_theme_constant_override("separation", -2)
	tv.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	tv.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	tv.mouse_filter = Control.MOUSE_FILTER_IGNORE
	prof.add_child(tv)
	_name_lbl = UI.label("فرمانده", 10.0, UI.TEXT_BRIGHT, UI.f_bold, HORIZONTAL_ALIGNMENT_RIGHT)
	_name_lbl.clip_text = true
	_name_lbl.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	tv.add_child(_name_lbl)
	_rank_lbl = UI.label("تازه‌کار · سطح ۱", 6.8, UI.MUTED, UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
	_rank_lbl.clip_text = true
	_rank_lbl.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	tv.add_child(_rank_lbl)
	# avatar (visual right)
	var av := Panel.new()
	av.custom_minimum_size = Vector2(30, 30)
	av.size_flags_horizontal = Control.SIZE_SHRINK_END
	av.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	av.add_theme_stylebox_override("panel", UI.sb(Color(0.16, 0.21, 0.165, 0.95), 15, Color(UI.GOLD, 0.55), 1))
	av.mouse_filter = Control.MOUSE_FILTER_IGNORE
	prof.add_child(av)
	var avic := UI.icon("user", 15, UI.GOLD_LIGHT)
	av.add_child(avic)
	avic.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	avic.position = Vector2(7.5, 7.5)
	# row sizing is done in _layout (anchors full, margins 7/5)


func xp_lbl_label(parent: VBoxContainer) -> void:
	parent.add_child(_xp_lbl)


func _build_brand() -> void:
	_brand = Control.new()
	_brand.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_brand)
	_kicker = UI.label("S E P A R   P A R S   / /   C O M M A N D", 6.8, UI.GOLD, UI.f_semi, HORIZONTAL_ALIGNMENT_RIGHT, false)
	_kicker.size = Vector2(190, 12)
	_brand.add_child(_kicker)
	_title = UI.label("سپرِ پارس", 27, Color("#EBE9E0"), UI.f_bold, HORIZONTAL_ALIGNMENT_RIGHT)
	_brand.add_child(_title)
	_subtitle = UI.label("سامانهٔ فرماندهی و عملیات", 8.8, Color("#B9C2B4"), UI.f_med, HORIZONTAL_ALIGNMENT_RIGHT)
	_brand.add_child(_subtitle)
	_crest = UI.icon("crest", 40, UI.GOLD_LIGHT)
	_brand.add_child(_crest)


func _build_panel() -> void:
	_panel = Panel.new()
	_panel.mouse_filter = Control.MOUSE_FILTER_STOP
	var st := UI.sb(Color(0.070, 0.092, 0.076, 0.86), 8, Color(UI.GOLD, 0.34), 1)
	UI.sb_shadow(st, Color(0, 0, 0, 0.42), 12, Vector2(0, 5))
	_panel.add_theme_stylebox_override("panel", st)
	add_child(_panel)

	# header
	var head := UI.label("مرکز فرماندهی", 7.8, UI.GOLD, UI.f_semi, HORIZONTAL_ALIGNMENT_RIGHT)
	head.name = "Head"
	_panel.add_child(head)
	var line := ColorRect.new()
	line.name = "HeadLine"
	line.color = Color(1, 1, 1, 0.10)
	line.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_panel.add_child(line)
	var head_dot := Panel.new()
	head_dot.name = "HeadDot"
	head_dot.add_theme_stylebox_override("panel", UI.sb(UI.GOLD, 3))
	head_dot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_panel.add_child(head_dot)

	# ---- primary: start operation ----
	_btn_start = Button.new()
	_btn_start.name = "BtnStart"
	_btn_start.focus_mode = Control.FOCUS_NONE
	_btn_start.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	_btn_start.tooltip_text = "شروع عملیات"
	var n1 := UI.sb(Color("#34432F"), 6, Color(UI.GOLD, 0.92), 1)
	UI.sb_shadow(n1, Color(0, 0, 0, 0.35), 6, Vector2(0, 3))
	var h1 := UI.sb(Color("#43543D"), 6, UI.GOLD_LIGHT, 1)
	UI.sb_shadow(h1, Color(0, 0, 0, 0.3), 6, Vector2(0, 3))
	var p1 := UI.sb(Color("#2A3727"), 6, UI.GOLD, 1)
	UI.style_button(_btn_start, n1, h1, p1)
	_btn_start.pressed.connect(func() -> void:
		Sfx.play("tap")
		start_requested.emit())
	_panel.add_child(_btn_start)
	var s_ico_bg := Panel.new()
	s_ico_bg.name = "IconBg"
	s_ico_bg.add_theme_stylebox_override("panel", UI.sb(Color(0.10, 0.145, 0.10, 0.9), 15, Color(UI.GOLD, 0.62), 1))
	s_ico_bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_btn_start.add_child(s_ico_bg)
	var s_ico := UI.icon("target", 16, UI.GOLD_LIGHT)
	s_ico.name = "Icon"
	s_ico_bg.add_child(s_ico)
	var s_title := UI.label("شروع عملیات", 14.5, Color("#F3F0E4"), UI.f_bold, HORIZONTAL_ALIGNMENT_RIGHT)
	s_title.name = "Title"
	_btn_start.add_child(s_title)
	var s_sub := UI.label("اعلام مأموریت و ورود به میدان نبرد", 8.0, Color("#BAC4B5"), UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
	s_sub.name = "Sub"
	s_sub.clip_text = true
	s_sub.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_btn_start.add_child(s_sub)
	var s_go := UI.icon("chevron_left", 13, Color(UI.GOLD_LIGHT, 0.9))
	s_go.name = "Go"
	_btn_start.add_child(s_go)

	# ---- secondary: armory ----
	_btn_shop = Button.new()
	_btn_shop.name = "BtnShop"
	_btn_shop.focus_mode = Control.FOCUS_NONE
	_btn_shop.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	_btn_shop.tooltip_text = "زرادخانه"
	var n2 := UI.sb(Color(0.105, 0.14, 0.115, 0.92), 6, Color("#3D4B3F"), 1)
	var h2 := UI.sb(Color(0.14, 0.185, 0.15, 0.98), 6, Color(UI.GOLD, 0.66), 1)
	var p2 := UI.sb(Color(0.085, 0.11, 0.09, 0.98), 6, Color(UI.GOLD, 0.8), 1)
	UI.style_button(_btn_shop, n2, h2, p2)
	_btn_shop.pressed.connect(func() -> void:
		Sfx.play("tap")
		armory_requested.emit())
	_panel.add_child(_btn_shop)
	var sh_ico_bg := Panel.new()
	sh_ico_bg.name = "IconBg"
	sh_ico_bg.add_theme_stylebox_override("panel", UI.sb(Color(0.075, 0.10, 0.082, 0.85), 4, Color(1, 1, 1, 0.12), 1))
	sh_ico_bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_btn_shop.add_child(sh_ico_bg)
	var sh_ico := UI.icon("wrench", 14, UI.GOLD_LIGHT)
	sh_ico.name = "Icon"
	sh_ico_bg.add_child(sh_ico)
	var sh_title := UI.label("زرادخانه", 12.5, UI.TEXT_BRIGHT, UI.f_bold, HORIZONTAL_ALIGNMENT_RIGHT)
	sh_title.name = "Title"
	_btn_shop.add_child(sh_title)
	var sh_sub := UI.label("جنگنده‌ها، موشک‌ها و مین‌ها", 7.4, Color("#A9B4A7"), UI.f_reg, HORIZONTAL_ALIGNMENT_RIGHT)
	sh_sub.name = "Sub"
	sh_sub.clip_text = true
	sh_sub.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_btn_shop.add_child(sh_sub)
	var badge := PanelContainer.new()
	badge.name = "Badge"
	badge.add_theme_stylebox_override("panel", UI.sb(Color(UI.GOLD, 0.14), 4, Color(UI.GOLD, 0.5), 1, 5, 1))
	badge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_btn_shop.add_child(badge)
	var bl := UI.label("فاز ۲", 7.2, UI.GOLD_LIGHT, UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER)
	badge.add_child(bl)

	# ---- ghost row ----
	_btn_about = _vfancy_button("دربارهٔ بازی", "info", func() -> void:
		about_requested.emit())
	_btn_settings = _vfancy_button("تنظیمات", "sliders", func() -> void:
		settings_requested.emit())
	_panel.add_child(_btn_about)
	_panel.add_child(_btn_settings)


func _build_footer() -> void:
	_footer = Panel.new()
	_footer.mouse_filter = Control.MOUSE_FILTER_STOP
	var st := UI.sb(Color(0.035, 0.048, 0.040, 0.90), 0)
	st.border_width_top = 1
	st.border_color = Color(UI.GOLD, 0.24)
	_footer.add_theme_stylebox_override("panel", st)
	add_child(_footer)
	var row := HBoxContainer.new()
	row.name = "Row"
	row.add_theme_constant_override("separation", 8)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_footer.add_child(row)
	# visual L→R: sound btn, spacer, version, phase, conn, status
	_btn_sound = Button.new()
	_btn_sound.name = "BtnSound"
	_btn_sound.focus_mode = Control.FOCUS_NONE
	_btn_sound.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	_btn_sound.tooltip_text = "صدای بازی"
	_btn_sound.add_theme_stylebox_override("normal", UI.sb(Color(1, 1, 1, 0.045), 4, Color(1, 1, 1, 0.08), 1, 7, 2))
	_btn_sound.add_theme_stylebox_override("hover", UI.sb(Color(1, 1, 1, 0.10), 4, Color(UI.GOLD, 0.45), 1, 7, 2))
	_btn_sound.add_theme_stylebox_override("pressed", UI.sb(Color(0, 0, 0, 0.2), 4, Color(UI.GOLD, 0.6), 1, 7, 2))
	_btn_sound.add_theme_stylebox_override("focus", StyleBoxEmpty.new())
	_btn_sound.pressed.connect(func() -> void: sound_toggle_requested.emit())
	row.add_child(_btn_sound)
	var sb := HBoxContainer.new()
	sb.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	sb.offset_left = 7
	sb.offset_right = -7
	sb.add_theme_constant_override("separation", 5)
	sb.alignment = BoxContainer.ALIGNMENT_CENTER
	sb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_btn_sound.add_child(sb)
	_sound_icon = UI.icon("sound_on", 11.5, UI.TEXT)
	_sound_icon.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	sb.add_child(_sound_icon)
	_sound_lbl = UI.label("صدا: روشن", 7.6, UI.TEXT, UI.f_med, HORIZONTAL_ALIGNMENT_CENTER)
	_sound_lbl.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	sb.add_child(_sound_lbl)
	for c in sb.get_children():
		(c as Control).mouse_filter = Control.MOUSE_FILTER_IGNORE

	row.add_child(_spacer())
	# separators + labels (visual R→L reading order: status, conn, phase, version)
	var ver := UI.label("نسخهٔ ۰.۷", 7.6, Color(UI.GOLD_LIGHT, 0.9), UI.f_semi, HORIZONTAL_ALIGNMENT_CENTER)
	ver.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(ver)
	row.add_child(_fsep())
	var phase := UI.label("فاز ۲ از ۳ — زرادخانه", 7.6, Color("#AEB9AC"), UI.f_reg, HORIZONTAL_ALIGNMENT_CENTER)
	phase.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(phase)
	row.add_child(_fsep())
	var conn := _footer_dot_item("اتصال: پایدار", Color("#86B27B"))
	row.add_child(conn)
	row.add_child(_fsep())
	var status := _footer_dot_item("وضعیت پایگاه: آماده‌باش", Color("#D7B877"))
	row.add_child(status)


func _spacer() -> Control:
	var c := Control.new()
	c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c


func _fsep() -> ColorRect:
	var r := ColorRect.new()
	r.color = Color(1, 1, 1, 0.14)
	r.custom_minimum_size = Vector2(1, 9)
	r.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return r


func _footer_dot_item(text: String, dot_color: Color) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 4)
	h.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var dot := Panel.new()
	dot.custom_minimum_size = Vector2(5, 5)
	dot.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	dot.add_theme_stylebox_override("panel", UI.sb(dot_color, 3))
	dot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.add_child(dot)
	var l := UI.label(text, 7.6, Color("#AEB9AC"), UI.f_reg, HORIZONTAL_ALIGNMENT_CENTER)
	l.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	h.add_child(l)
	return h


func _rank_for(level: int) -> String:
	if level >= 5:
		return "سرلشکر"
	if level == 4:
		return "سرتیپ"
	if level == 3:
		return "سرهنگ"
	if level == 2:
		return "افسر"
	return "تازه‌کار"


func refresh() -> void:
	if _coin_lbl == null:
		return
	_coin_lbl.text = UI.fa(Save.coins())
	_gem_lbl.text = UI.fa(Save.gems())
	_name_lbl.text = str(Save.state.get("commander", "فرمانده"))
	var lvl := int(Save.state.get("level", 1))
	_rank_lbl.text = "%s · سطح %s" % [_rank_for(lvl), UI.fa(lvl)]
	var xp := clampi(int(Save.state.get("xp", 22)), 0, 100)
	_xp_lbl.text = "%s از ۱۰۰ تجربه" % UI.fa(xp)
	if _xp_fill != null:
		_xp_fill.size = Vector2(44.0 * float(xp) / 100.0, 4.0)
	var snd: bool = Save.setting("sound") != false
	_sound_lbl.text = "صدا: روشن" if snd else "صدا: خاموش"
	_sound_icon.texture = UI.icon_tex("sound_on" if snd else "sound_off")
	_sound_icon.modulate = UI.GOLD_LIGHT if snd else UI.DIM
	_btn_sound.modulate = Color(1, 1, 1, 1.0 if snd else 0.82)


func _layout() -> void:
	var s := size
	if s.x < 10.0 or s.y < 10.0:
		return
	var w := s.x
	var h := s.y
	# background / hero cover frame
	_bg_clip.position = Vector2.ZERO
	_bg_clip.size = Vector2(w, h)
	_full(_bg_img)
	_full(_scan)
	_full(_decor)
	_full(_vignette)
	_bg_img.pivot_offset = Vector2(w * 0.5, h * 0.5)
	var hw := w * 0.70
	var hh := hw * 941.0 / 1672.0
	if hh > h * 0.94:
		hh = h * 0.94
		hw = hh * 1672.0 / 941.0
	_hero_size = Vector2(hw, hh)
	_hero_base = Vector2(0.0, h - hh - h * 0.028)
	_hero.size = _hero_size
	_hero.position = _hero_base
	_hero.pivot_offset = Vector2(hw * 0.5, hh * 0.5)
	_apply_drift()
	# overlays
	_shade_right.position = Vector2(w - 300.0, 0)
	_shade_right.size = Vector2(300.0, h)
	_shade_top.position = Vector2.ZERO
	_shade_top.size = Vector2(w, 76.0)
	_shade_bottom.position = Vector2(0, h - 68.0)
	_shade_bottom.size = Vector2(w, 68.0)
	# HUD
	_hud.position = Vector2(12, 10)
	_hud.size = Vector2(344, 44)
	var hrow: Control = _hud.get_node("Row")
	hrow.position = Vector2(7, 5)
	hrow.size = Vector2(330, 34)
	# profile widths inside HUD
	var prof: Control = _hud.get_node("Row").get_child(_hud.get_node("Row").get_child_count() - 1)
	# brand
	_brand.position = Vector2(w - 12 - 236, 6)
	_brand.size = Vector2(236, 68)
	_kicker.position = Vector2(0, 0)
	_kicker.size = Vector2(192, 11)
	_title.position = Vector2(0, 11)
	_title.size = Vector2(196, 38)
	_subtitle.position = Vector2(0, 49)
	_subtitle.size = Vector2(194, 13)
	_crest.position = Vector2(204, 12)
	_crest.size = Vector2(34, 40)
	# command panel
	_panel.position = Vector2(w - 12 - 218, 118)
	_panel.size = Vector2(218, 148)
	var pw := 218.0
	var head: Label = _panel.get_node("Head")
	head.position = Vector2(pw - 9 - 100, 7)
	head.size = Vector2(100, 12)
	var line: ColorRect = _panel.get_node("HeadLine")
	line.position = Vector2(9, 24)
	line.size = Vector2(pw - 18, 1)
	var dot: Panel = _panel.get_node("HeadDot")
	dot.position = Vector2(pw - 18, 12)
	dot.size = Vector2(4, 4)
	# start button
	_btn_start.position = Vector2(9, 30)
	_btn_start.size = Vector2(pw - 18, 40)
	var ib: Control = _btn_start.get_node("IconBg")
	ib.position = Vector2(pw - 18 - 36, 6)
	ib.size = Vector2(28, 28)
	var ii: Control = ib.get_node("Icon")
	ii.position = Vector2(6, 6)
	ii.size = Vector2(16, 16)
	var st: Label = _btn_start.get_node("Title")
	st.position = Vector2(36, 4)
	st.size = Vector2(pw - 18 - 36 - 46, 17)
	var ss: Label = _btn_start.get_node("Sub")
	ss.position = Vector2(28, 21)
	ss.size = Vector2(pw - 18 - 28 - 46, 12)
	var go: Control = _btn_start.get_node("Go")
	go.position = Vector2(9, 13)
	go.size = Vector2(13, 14)
	# shop button
	_btn_shop.position = Vector2(9, 76)
	_btn_shop.size = Vector2(pw - 18, 32)
	var sib: Control = _btn_shop.get_node("IconBg")
	sib.position = Vector2(pw - 18 - 31, 5)
	sib.size = Vector2(22, 22)
	var si: Control = sib.get_node("Icon")
	si.position = Vector2(4, 4)
	si.size = Vector2(14, 14)
	var sht: Label = _btn_shop.get_node("Title")
	sht.position = Vector2(70, 2)
	sht.size = Vector2(pw - 18 - 70 - 37, 15)
	var shs: Label = _btn_shop.get_node("Sub")
	shs.position = Vector2(37, 17)
	shs.size = Vector2(pw - 18 - 37 - 37, 11)
	var badge: Control = _btn_shop.get_node("Badge")
	badge.position = Vector2(8, 8)
	badge.size = Vector2(30, 16)
	# ghost row
	var gw := (pw - 18 - 6) * 0.5
	_btn_about.position = Vector2(9, 114)
	_btn_about.size = Vector2(gw, 25)
	_btn_settings.position = Vector2(9 + gw + 6, 114)
	_btn_settings.size = Vector2(gw, 25)
	# footer
	_footer.position = Vector2(0, h - 26)
	_footer.size = Vector2(w, 26)
	var frow: Control = _footer.get_node("Row")
	frow.position = Vector2(12, 3)
	frow.size = Vector2(w - 24, 20)
	_btn_sound.custom_minimum_size = Vector2(72, 19)


func _apply_drift() -> void:
	if _hero == null:
		return
	if UI.reduce_motion:
		_hero.scale = Vector2(1.0, 1.0)
		_hero.position = _hero_base
		if _bg_img != null:
			_bg_img.scale = Vector2(1.02, 1.02)
		return
	var breathe := sin(_t * 0.28)
	var dx := 2.2 * sin(_t * 0.17)
	var dy := 1.1 * sin(_t * 0.23 + 0.7)
	_hero.scale = Vector2(1.018 + breathe * 0.008, 1.018 + breathe * 0.008)
	_hero.position = _hero_base + Vector2(dx, dy)
	if _bg_img != null:
		_bg_img.scale = Vector2(1.022 + 0.005 * sin(_t * 0.14 + 1.1), 1.022 + 0.005 * sin(_t * 0.14 + 1.1))


func _process(delta: float) -> void:
	if not _active:
		return
	_t += delta
	_apply_drift()


func set_active(v: bool) -> void:
	_active = v
	set_process(v)


func on_shown() -> void:
	refresh()
	_t = 0.0
	_apply_drift()
