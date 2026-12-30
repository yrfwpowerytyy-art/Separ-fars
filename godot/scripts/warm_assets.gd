extends Node
## Preload all weapon GLBs so Godot includes them in export.

const WEAPONS = [
	"res://raw/weapons/f14.glb",
	"res://raw/weapons/mig29.glb",
	"res://raw/weapons/f4.glb",
	"res://raw/weapons/su24.glb",
	"res://raw/weapons/kowsar.glb",
	"res://raw/weapons/fattah.glb",
	"res://raw/weapons/kheibar.glb",
	"res://raw/weapons/emad.glb",
	"res://raw/weapons/sejjil.glb",
	"res://raw/weapons/soumar.glb",
	"res://raw/weapons/ym3.glb",
	"res://raw/weapons/maham1.glb",
	"res://raw/weapons/maham2.glb",
	"res://raw/weapons/maham3.glb",
	"res://raw/weapons/sadaf2.glb",
]

func _ready():
	# Just reference the paths so Godot's export includes them
	for path in WEAPONS:
		assert(FileAccess.file_exists(path), "Missing: " + path)
	print("All %d weapon GLBs present" % WEAPONS.size())