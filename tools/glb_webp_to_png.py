#!/usr/bin/env python3
"""Rewrite a GLB's WebP-embedded textures as PNG so Godot can load it at runtime
without relying on EXT_texture_webp. Usage: glb_webp_to_png.py in.glb out.glb"""
import io
import json
import struct
import sys

from PIL import Image


def convert(src, dst):
    data = open(src, "rb").read()
    magic, ver, length = struct.unpack("<4sII", data[:12])
    assert magic == b"glTF", "not a GLB"
    clen, ctype = struct.unpack("<II", data[12:20])
    j = json.loads(data[20:20 + clen])
    off = 20 + clen
    blen, btype = struct.unpack("<II", data[off:off + 8])
    bin_chunk = bytearray(data[off + 8: off + 8 + blen])

    # collect bufferViews holding images
    img_bv = {im["bufferView"]: im for im in j.get("images", []) if "bufferView" in im}
    for bv_idx, im in img_bv.items():
        if im.get("mimeType") == "image/webp":
            bv = j["bufferViews"][bv_idx]
            raw = bytes(bin_chunk[bv.get("byteOffset", 0): bv.get("byteOffset", 0) + bv["byteLength"]])
            pic = Image.open(io.BytesIO(raw)).convert("RGB")
            if pic.width > 512:
                pic = pic.resize((512, round(pic.height * 512 / pic.width)), Image.LANCZOS)
            enc = io.BytesIO()
            pic.save(enc, "JPEG", quality=86, optimize=True)
            pb = enc.getvalue()
            im_mime = "image/jpeg"
            # append to binary buffer, 4-byte aligned
            while len(bin_chunk) % 4:
                bin_chunk.append(0)
            new_off = len(bin_chunk)
            bin_chunk += pb
            j["bufferViews"].append({"buffer": 0, "byteOffset": new_off, "byteLength": len(pb)})
            im["bufferView"] = len(j["bufferViews"]) - 1
            im["mimeType"] = im_mime

    # textures: replace EXT_texture_webp with plain source
    for t in j.get("textures", []):
        ext = t.get("extensions", {}) or {}
        if "EXT_texture_webp" in ext:
            t["source"] = ext["EXT_texture_webp"]["source"]
            ext.pop("EXT_texture_webp")
            if not ext:
                t.pop("extensions", None)
    for key in ("extensionsUsed", "extensionsRequired"):
        if key in j:
            j[key] = [e for e in j[key] if e != "EXT_texture_webp"]
            if not j[key]:
                j.pop(key)

    j["buffers"][0]["byteLength"] = len(bin_chunk)
    while len(bin_chunk) % 4:
        bin_chunk.append(0)
    jbytes = json.dumps(j, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    while len(jbytes) % 4:
        jbytes += b" "
    total = 12 + 8 + len(jbytes) + 8 + len(bin_chunk)
    with open(dst, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, total))
        f.write(struct.pack("<II", len(jbytes), 0x4E4F534A))
        f.write(jbytes)
        f.write(struct.pack("<II", len(bin_chunk), 0x004E4942))
        f.write(bin_chunk)
    print("wrote", dst, total, "bytes")


if __name__ == "__main__":
    convert(sys.argv[1], sys.argv[2])
