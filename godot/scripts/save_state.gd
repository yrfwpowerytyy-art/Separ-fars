extends Node
## Persistent save state («سپرِ پارس») — localStorage on web, user:// on desktop.
## Same JSON shape and key as the legacy web game: separ_pars_save_v1

signal changed

const SAVE_KEY := "separ_pars_save_v1"
const FILE_PATH := "user://separ_pars_save.json"
const QUALITIES := ["auto", "low", "med", "high"]

var state: Dictionary = {}
var storage_ok: bool = false


func _ready() -> void:
	load_state()


func default_state() -> Dictionary:
	return {
		"commander": "فرمانده",
		"coins": 2500,
		"gems": 12,
		"level": 1,
		"xp": 22,
		"settings": {"quality": "auto", "sound": true, "vibrate": true},
		"stats": {"launchesSeen": 0, "flybysSeen": 0},
		"owned": [],
	}


func _is_web() -> bool:
	return OS.has_feature("web")


func _read_raw() -> String:
	if _is_web():
		if not ClassDB.class_exists("JavaScriptBridge"):
			return ""
		var res: Variant = JavaScriptBridge.eval(
			"(function(){try{return window.localStorage.getItem('%s')||'';}catch(e){return '';}})()" % SAVE_KEY, true)
		if res is String:
			return res
		return ""
	if FileAccess.file_exists(FILE_PATH):
		return FileAccess.get_file_as_string(FILE_PATH)
	return ""


func _write_raw(payload: String) -> void:
	if _is_web():
		if not ClassDB.class_exists("JavaScriptBridge"):
			return
		# JSON is a valid JS literal; embed it directly after validating with JSON.parse.
		var js := "(function(){try{JSON.parse(%s);window.localStorage.setItem('%s',%s);return 1;}catch(e){return 0;}})()" % [JSON.stringify(payload), SAVE_KEY, JSON.stringify(payload)]
		var res: Variant = JavaScriptBridge.eval(js, true)
		storage_ok = (res is int or res is float) and int(res) == 1
		return
	var f := FileAccess.open(FILE_PATH, FileAccess.WRITE)
	if f != null:
		f.store_string(payload)
		f.close()
		storage_ok = true


func _merge(raw: Dictionary) -> Dictionary:
	var d := default_state()
	for k in raw.keys():
		d[k] = raw[k]
	var settings: Dictionary = d.get("settings", {}) if d.get("settings", {}) is Dictionary else {}
	var def_s: Dictionary = default_state()["settings"]
	for k in def_s.keys():
		if settings.has(k):
			def_s[k] = settings[k]
	if not (def_s["quality"] is String) or not QUALITIES.has(def_s["quality"]):
		def_s["quality"] = "auto"
	def_s["sound"] = bool(def_s["sound"])
	def_s["vibrate"] = bool(def_s["vibrate"])
	d["settings"] = def_s
	var stats_raw: Dictionary = d.get("stats", {}) if d.get("stats", {}) is Dictionary else {}
	var stats := {"launchesSeen": int(stats_raw.get("launchesSeen", 0)), "flybysSeen": int(stats_raw.get("flybysSeen", 0))}
	d["stats"] = stats
	d["commander"] = str(d.get("commander", "فرمانده"))
	d["coins"] = int(d.get("coins", 2500))
	d["gems"] = int(d.get("gems", 12))
	d["level"] = maxi(1, int(d.get("level", 1)))
	d["xp"] = clampi(int(d.get("xp", 22)), 0, 100)
	var owned: Array = []
	if d.get("owned", []) is Array:
		for item in d["owned"]:
			if item is String and not owned.has(item):
				owned.append(item)
	d["owned"] = owned
	return d


func load_state() -> void:
	var raw := ""
	raw = _read_raw()
	if raw.strip_edges() != "":
		var parsed: Variant = JSON.parse_string(raw)
		if parsed is Dictionary:
			state = _merge(parsed)
			storage_ok = true
			return
	state = default_state()


func save_state() -> void:
	_write_raw(JSON.stringify(state))


func emit_changed() -> void:
	changed.emit()


# ---------------- gameplay / settings API ----------------
func coins() -> int:
	return int(state.get("coins", 0))


func gems() -> int:
	return int(state.get("gems", 0))


func owned() -> Array:
	return state.get("owned", [])


func is_owned(id: String) -> bool:
	return owned().has(id)


func setting(key: String) -> Variant:
	var s: Dictionary = state.get("settings", {})
	return s.get(key, null)


func set_setting(key: String, value: Variant) -> void:
	var s: Dictionary = state.get("settings", {})
	s[key] = value
	state["settings"] = s
	save_state()
	changed.emit()


## Returns true when the weapon was purchased. Re-checks funds for safety.
func buy_weapon(id: String, price: int) -> bool:
	if is_owned(id):
		return false
	var have := coins()
	if have < price:
		return false
	state["coins"] = have - price
	var own: Array = owned()
	own.append(id)
	state["owned"] = own
	save_state()
	changed.emit()
	return true


## Resets coins, gems, level, XP, stats and owned weapons while keeping settings.
func reset_progress() -> void:
	var keep: Dictionary = (state.get("settings", {}) as Dictionary).duplicate(true)
	state = default_state()
	state["settings"] = keep
	save_state()
	changed.emit()
