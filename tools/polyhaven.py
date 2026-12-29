#!/usr/bin/env python3
"""
Poly Haven API integration for «سپرِ پارس».
Downloads CC0 textures and models for the game.
"""
import os, sys, json, hashlib, requests
from pathlib import Path
from PIL import Image

API_BASE = "https://api.polyhaven.com"
FILES_BASE = "https://api.polyhaven.com/files"
USER_AGENT = "SeparPars/0.7 (https://github.com/separ-pars; game assets for mobile)"

# Project directories
ROOT = Path(__file__).parent.parent
GODOT_DIR = ROOT / "godot"
RAW_DIR = GODOT_DIR / "raw"
HANGAR_DIR = RAW_DIR / "hangar"
WEAPONS_DIR = RAW_DIR / "weapons"
TEX_DIR = RAW_DIR / "tex"
UI_DIR = RAW_DIR / "ui"
MENU_DIR = RAW_DIR / "menu"
THUMBS_DIR = UI_DIR / "thumbs"

# Downloaded assets manifest
MANIFEST_FILE = RAW_DIR / "polyhaven_manifest.json"

def load_manifest():
    if MANIFEST_FILE.exists():
        return json.load(open(MANIFEST_FILE))
    return {"assets": {}}

def save_manifest(manifest):
    json.dump(manifest, open(MANIFEST_FILE, "w"), indent=2)

def file_hash(path):
    return hashlib.md5(open(path, "rb").read()).hexdigest()

def check_duplicate(path, expected_hash=None):
    if not path.exists():
        return False
    if expected_hash is None:
        return True
    return file_hash(path) == expected_hash

def download_file(url, path, expected_hash=None):
    if check_duplicate(path, expected_hash):
        print(f"⏭️  {path.name} (exists)")
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    r = requests.get(url, stream=True)
    if r.status_code != 200:
        raise Exception(f"Failed: {url} ({r.status_code})")
    with open(path, "wb") as f:
        for chunk in r.iter_content(chunk_size=8192):
            f.write(chunk)
    if expected_hash and file_hash(path) != expected_hash:
        raise Exception(f"Hash mismatch: {path}")
    print(f"✅ {path.name}")
    return True

def search_assets(asset_type=None, category=None, tags=None, max_res=2048):
    """Search Poly Haven assets."""
    api = requests.Session()
    api.headers["User-Agent"] = USER_AGENT
    url = f"{API_BASE}/assets"
    params = {}
    if asset_type:
        params["type"] = asset_type
    if category:
        params["category"] = category
    if tags:
        params["tags"] = ",".join(tags)
    r = api.get(url, params=params)
    if r.status_code != 200:
        raise Exception(f"API error: {r.status_code}")
    assets = r.json()
    # Filter by max resolution
    filtered = {}
    for aid, info in assets.items():
        if info.get("max_resolution", [0, 0])[0] <= max_res * 2:
            filtered[aid] = info
    return filtered

def get_files(asset_id):
    """Get download URLs for an asset."""
    api = requests.Session()
    api.headers["User-Agent"] = USER_AGENT
    r = api.get(f"{FILES_BASE}/{asset_id}")
    if r.status_code != 200:
        raise Exception(f"Files error: {r.status_code}")
    return r.json()

def download_texture(asset_id, quality="2k", dest_dir=None):
    """Download a texture asset."""
    manifest = load_manifest()
    if asset_id in manifest["assets"]:
        print(f"⏭️  {asset_id} (already downloaded)")
        return manifest["assets"][asset_id]
    files_info = get_files(asset_id)
    downloaded = {}
    # Download texture maps
    for map_name, map_files in files_info.items():
        if map_name in ["blend", "usd", "gltf", "fbx", "obj"]:
            continue
        if isinstance(map_files, dict):
            # Pick quality
            q = quality if quality in map_files else "2k" if "2k" in map_files else "1k"
            if q not in map_files:
                q = list(map_files.keys())[0]
            file_info = map_files[q]
            if isinstance(file_info, dict):
                url = file_info.get("url")
                expected_hash = file_info.get("md5")
                if url:
                    ext = url.split(".")[-1].split("?")[0]
                    name = f"{asset_id}_{map_name}.{ext}"
                    dest = (dest_dir or TEX_DIR / asset_id) / name
                    download_file(url, dest, expected_hash)
                    downloaded[map_name] = str(dest)
    manifest["assets"][asset_id] = downloaded
    save_manifest(manifest)
    return downloaded

def download_model(asset_id, quality="2k", dest_dir=None):
    """Download a model asset."""
    manifest = load_manifest()
    if asset_id in manifest["assets"]:
        print(f"⏭️  {asset_id} (already downloaded)")
        return manifest["assets"][asset_id]
    files_info = get_files(asset_id)
    downloaded = {}
    # Download model files (glb/gltf)
    for fmt in ["gltf", "glb", "fbx", "obj"]:
        if fmt in files_info:
            fmt_files = files_info[fmt]
            q = quality if quality in fmt_files else "2k" if "2k" in fmt_files else "1k"
            if q not in fmt_files:
                q = list(fmt_files.keys())[0]
            file_info = fmt_files[q]
            if isinstance(file_info, dict):
                url = file_info.get("url")
                expected_hash = file_info.get("md5")
                if url:
                    ext = url.split(".")[-1].split("?")[0]
                    name = f"{asset_id}.{ext}"
                    dest = (dest_dir or WEAPONS_DIR / "models") / name
                    download_file(url, dest, expected_hash)
                    downloaded["model"] = str(dest)
            break
    # Download textures
    if "include" in files_info:
        for tex_name, tex_info in files_info["include"].items():
            url = tex_info.get("url")
            expected_hash = tex_info.get("md5")
            if url:
                ext = url.split(".")[-1].split("?")[0]
                dest = (dest_dir or WEAPONS_DIR / "models" / f"{asset_id}_tex") / tex_name
                download_file(url, dest, expected_hash)
                downloaded.setdefault("textures", []).append(str(dest))
    manifest["assets"][asset_id] = downloaded
    save_manifest(manifest)
    return downloaded

def main():
    print("🔍 Searching Poly Haven assets...")
    # Search for metal/scratched textures for UI
    textures = search_assets(asset_type="textures", tags=["metal", "scratched", "rust", "industrial"], max_res=4096)
    print(f"📦 Found {len(textures)} textures")
    for aid, info in list(textures.items())[:5]:
        print(f"  - {info['name']}")
        download_texture(aid, quality="2k")
    # Search for weapon/vehicle models
    models = search_assets(asset_type="models", tags=["vehicle", "military", "tank", "aircraft", "missile"], max_res=4096)
    print(f"📦 Found {len(models)} models")
    for aid, info in list(models.items())[:5]:
        print(f"  - {info['name']}")
        download_model(aid, quality="2k")
    print("✅ Done!")

if __name__ == "__main__":
    main()
