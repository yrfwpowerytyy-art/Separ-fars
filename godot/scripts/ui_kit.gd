extends Node
## UI kit for «سپرِ پارس» — palette, runtime fonts, icons, style helpers and formatting.

const BG := Color("#171C19")
const BG_DEEP := Color("#0C110E")
const PANEL := Color("#222B24")
const PANEL_2 := Color("#303B32")
const OLIVE := Color("#596B50")
const OLIVE_DARK := Color("#3A4736")
const GOLD := Color("#B49A69")
const GOLD_LIGHT := Color("#D8C49B")
const TEXT := Color("#D5D8D1")
const TEXT_BRIGHT := Color("#ECEBE2")
const MUTED := Color("#93A091")
const DIM := Color("#6F7C71")
const DANGER := Color("#C97666")
const DANGER_DARK := Color("#5A2E28")
const GOOD := Color("#8DB07E")
const GOOD_DARK := Color("#2C4030")
const CYAN := Color("#A9C7C4")
const FA_DIGITS := "۰۱۲۳۴۵۶۷۸۹"

var f_reg: FontFile
var f_med: FontFile
var f_semi: FontFile
var f_bold: FontFile
var icons: Dictionary = {}
var reduce_motion: bool = false
var _tex_cache: Dictionary = {}
var _grad_cache: Dictionary = {}


func _ready() -> void:
	_load_fonts()
	_load_icons()


func _load_font(path: String) -> FontFile:
	var f := FontFile.new()
	f.data = FileAccess.get_file_as_bytes(path)
	f.antialiasing = TextServer.FONT_ANTIALIASING_GRAY
	f.hinting = TextServer.HINTING_LIGHT
	f.subpixel_positioning = TextServer.SUBPIXEL_POSITIONING_AUTO
	return f


func _load_fonts() -> void:
	f_reg = _load_font("res://raw/fonts/Vazirmatn-Regular.ttf")
	f_med = _load_font("res://raw/fonts/Vazirmatn-Medium.ttf")
	f_semi = _load_font("res://raw/fonts/Vazirmatn-SemiBold.ttf")
	f_bold = _load_font("res://raw/fonts/Vazirmatn-Bold.ttf")


func _load_icons() -> void:
	var names := [
		"jet", "missile", "mine", "grid", "coin", "gem", "user", "sliders", "info",
		"play", "target", "check", "chevron_left", "chevron_right", "close", "sound_on",
		"sound_off", "reset", "radar", "vibrate", "quality", "crest", "wrench", "arrow_go",
	]
	for n in names:
		var img := Image.new()
		var err := img.load_png_from_buffer(FileAccess.get_file_as_bytes("res://raw/ui/icons/%s.png" % n))
		if err == OK:
			icons[n] = ImageTexture.create_from_image(img)


func icon_tex(name: String) -> Texture2D:
	return icons.get(name, null)


## Raw runtime texture from res://raw (webp / png), cached by path.
func raw_texture(path: String) -> Texture2D:
	if _tex_cache.has(path):
		return _tex_cache[path]
	var bytes := FileAccess.get_file_as_bytes(path)
	var img := Image.new()
	var ext := path.get_extension().to_lower()
	var err := ERR_UNAVAILABLE
	if ext == "webp":
		err = img.load_webp_from_buffer(bytes)
	elif ext == "png":
		err = img.load_png_from_buffer(bytes)
	elif ext == "jpg" or ext == "jpeg":
		err = img.load_jpg_from_buffer(bytes)
	if err != OK:
		push_warning("UI.raw_texture failed: %s" % path)
		return null
	var t := ImageTexture.create_from_image(img)
	_tex_cache[path] = t
	return t


func fa(n: int) -> String:
	var neg := n < 0
	var s := str(absi(n))
	var out := ""
	var c := 0
	for i in range(s.length() - 1, -1, -1):
		if c > 0 and c % 3 == 0:
			out = "٬" + out
		out = FA_DIGITS[s.unicode_at(i) - 48] + out
		c += 1
	if neg:
		out = "−" + out
	return out


func fa2(n: int) -> String:
	# two-digit Persian number (for counters, XP)
	var s := str(absi(n))
	if s.length() < 2:
		s = "0" + s
	var out := ""
	for i in s.length():
		out += FA_DIGITS[s.unicode_at(i) - 48]
	return out


func label(text: String, size: float, color: Color = TEXT, font: Font = null, align: int = HORIZONTAL_ALIGNMENT_RIGHT, rtl: bool = true) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_override("font", font if font != null else f_reg)
	l.add_theme_font_size_override("font_size", maxi(1, int(round(size))))
	l.add_theme_color_override("font_color", color)
	l.horizontal_alignment = align
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	l.text_direction = Control.TEXT_DIRECTION_RTL if rtl else Control.TEXT_DIRECTION_LTR
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


func label_wrap(text: String, size: float, color: Color = TEXT, font: Font = null, align: int = HORIZONTAL_ALIGNMENT_RIGHT, rtl: bool = true) -> Label:
	var l := label(text, size, color, font, align, rtl)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return l


func icon(name: String, px: float, color: Color = TEXT) -> TextureRect:
	var r := TextureRect.new()
	r.texture = icon_tex(name)
	r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	r.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	r.custom_minimum_size = Vector2(px, px)
	r.size = Vector2(px, px)
	r.modulate = color
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return r


func tex_rect(texture: Texture2D, stretch: int = TextureRect.STRETCH_KEEP_ASPECT_COVERED) -> TextureRect:
	var r := TextureRect.new()
	r.texture = texture
	r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	r.stretch_mode = stretch
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return r


func box(color: Color = Color(0, 0, 0, 0)) -> ColorRect:
	var c := ColorRect.new()
	c.color = color
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c


func sb(bg: Color, radius: int = 6, border: Color = Color(0, 0, 0, 0), bw: int = 0, pad_h: int = 0, pad_v: int = 0) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.set_corner_radius_all(radius)
	s.set_border_width_all(bw)
	s.border_color = border
	s.content_margin_left = pad_h
	s.content_margin_right = pad_h
	s.content_margin_top = pad_v
	s.content_margin_bottom = pad_v
	s.anti_aliasing = true
	return s


func sb_shadow(s: StyleBoxFlat, color: Color = Color(0, 0, 0, 0.45), size_px: int = 10, offset: Vector2 = Vector2(0, 4)) -> StyleBoxFlat:
	s.shadow_color = color
	s.shadow_size = size_px
	s.shadow_offset = offset
	return s


func style_button(b: Button, normal: StyleBox, hover: StyleBox, pressed: StyleBox, disabled: StyleBox = null, focus: StyleBox = null) -> void:
	b.add_theme_stylebox_override("normal", normal)
	b.add_theme_stylebox_override("hover", hover)
	b.add_theme_stylebox_override("pressed", pressed)
	b.add_theme_stylebox_override("disabled", disabled if disabled != null else normal)
	b.add_theme_stylebox_override("focus", focus if focus != null else StyleBoxEmpty.new())
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND


func gradient_tex(colors: Array, offsets: Array = [], vertical: bool = false, radial: bool = false) -> GradientTexture2D:
	var key := str(colors) + str(offsets) + str(vertical) + str(radial)
	if _grad_cache.has(key):
		return _grad_cache[key]
	var g := Gradient.new()
	g.colors = PackedColorArray(colors)
	if offsets.size() == colors.size():
		g.offsets = PackedFloat32Array(offsets)
	var t := GradientTexture2D.new()
	t.gradient = g
	if radial:
		t.fill = GradientTexture2D.FILL_RADIAL
		t.fill_from = Vector2(0.5, 0.5)
		t.fill_to = Vector2(1.0, 0.5)
		t.width = 256
		t.height = 144
	else:
		t.fill = GradientTexture2D.FILL_LINEAR
		if vertical:
			t.fill_from = Vector2(0.0, 0.0)
			t.fill_to = Vector2(0.0, 1.0)
			t.width = 4
			t.height = 128
		else:
			t.fill_from = Vector2(0.0, 0.0)
			t.fill_to = Vector2(1.0, 0.0)
			t.width = 128
			t.height = 4
	t.use_hdr = false
	_grad_cache[key] = t
	return t


## Full-rect gradient overlay added to parent (parent may be any Control with size).
func add_grad(parent: Control, colors: Array, offsets: Array = [], vertical: bool = false, radial: bool = false) -> TextureRect:
	var r := tex_rect(gradient_tex(colors, offsets, vertical, radial), TextureRect.STRETCH_SCALE)
	r.set_anchors_preset(Control.PRESET_FULL_RECT)
	parent.add_child(r)
	return r


func ease_out_cubic(t: float) -> float:
	var u := 1.0 - clampf(t, 0.0, 1.0)
	return 1.0 - u * u * u


func strip_bbcode(s: String) -> String:
	return s
