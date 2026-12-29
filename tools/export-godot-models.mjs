// خروج مدل‌های سه‌بعدی زرادخانه به‌صورت GLB برای Godot (بدون نیاز به مرورگر)
// اجرا: node tools/export-godot-models.mjs [id ...]
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'godot', 'raw', 'weapons');
const TEX_DIR = path.join(OUT_DIR, 'tex');

/* ---------------- مرورگر ساختگی ---------------- */
const noop = () => {};
function makeCtx(rec) {
  return new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop: noop });
      if (k === 'measureText') return () => ({ width: 12 });
      if (k === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
      if (k === 'fillText' || k === 'strokeText') return (text) => { rec.texts.push(String(text)); };
      if (k === 'fillRect' || k === 'strokeRect' || k === 'clearRect') return () => {};
      return noop;
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}
globalThis.document = {
  createElement(tag) {
    if (tag !== 'canvas') return { style: {}, setAttribute: noop, addEventListener: noop };
    const rec = { texts: [] };
    const canvas = { width: 0, height: 0, style: {}, __rec: rec };
    canvas.getContext = () => makeCtx(rec);
    canvas.toDataURL = () => '';
    return canvas;
  },
};
globalThis.window = globalThis.window || {};

const THREE = await import(path.join(ROOT, 'vendor', 'three.module.min.js'));
const { BUILDERS } = await import(path.join(ROOT, 'js', 'armory-models.js'));

/* ---------------- PNG embed helper ---------------- */
function pngSize(buf) {
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

/* ---------------- GLB writer ---------------- */
class BinBuilder {
  constructor() { this.parts = []; this.len = 0; this.views = []; this.accessors = []; }
  addView(buf, target) {
    while (this.len % 4) { this.parts.push(Buffer.alloc(1)); this.len++; }
    const view = { buffer: 0, byteOffset: this.len, byteLength: buf.length };
    if (target) view.target = target;
    this.views.push(view);
    this.parts.push(buf); this.len += buf.length;
    return this.views.length - 1;
  }
  addAccessor(view, componentType, count, type, extra = {}) {
    this.accessors.push({ bufferView: view, componentType, count, type, ...extra });
    return this.accessors.length - 1;
  }
  buffer() { return Buffer.concat(this.parts); }
}

function textureFor(material) {
  const map = material.map;
  if (!map) return null;
  if (material.name === 'flag-decal') return { file: 'flag.png', unlit: false };
  const rec = map.image && map.image.__rec;
  const text = rec && rec.texts && rec.texts[0];
  if (text) return { file: 'plate_' + text.replace(/-/g, '_') + '.png', unlit: material.isMeshBasicMaterial === true };
  return null;
}

function exportModel(id) {
  const root = BUILDERS[id]();
  root.updateMatrixWorld(true);
  const bin = new BinBuilder();
  const materials = [];
  const matIndex = new Map();
  const images = [];
  const textures = [];
  const texIndex = new Map();
  const sampling = [];
  const primitives = [];
  let triTotal = 0;

  const texMap = new Map();
  for (const [name, b] of Object.entries(BUILDERS)) {
    if (name !== id) continue;
  }

  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const n = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  const v = new THREE.Vector3(), nn = new THREE.Vector3();

  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    const pos = g.attributes.position;
    if (!pos) return;
    const nrm = g.attributes.normal;
    const uv = g.attributes.uv;
    const idx = g.index ? g.index.array : null;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!mat) return;

    let mi = matIndex.get(mat);
    if (mi === undefined) {
      const col = mat.color || { r: 0.6, g: 0.6, b: 0.6 };
      const em = mat.emissive || { r: 0, g: 0, b: 0 };
      const ei = mat.emissiveIntensity ?? 1;
      const metal = mat.metalness ?? 0.2;
      const rough = mat.roughness ?? 0.6;
      const alpha = mat.transparent ? (mat.opacity ?? 1) : (mat.opacity ?? 1);
      const pbr = {
        baseColorFactor: [+col.r.toFixed(4), +col.g.toFixed(4), +col.b.toFixed(4), +alpha.toFixed(4)],
        metallicFactor: +metal.toFixed(3),
        roughnessFactor: +rough.toFixed(3),
      };
      const gm = {
        name: (mat.name && mat.name !== '') ? mat.name : `m_${mat.color ? mat.color.getHexString() : 'x'}_${metal.toFixed(2)}_${rough.toFixed(2)}`,
        pbrMetallicRoughness: pbr,
      };
      if (em.r + em.g + em.b > 0.001) {
        pbr.emissiveFactor = [+Math.min(1, em.r * ei).toFixed(4), +Math.min(1, em.g * ei).toFixed(4), +Math.min(1, em.b * ei).toFixed(4)];
      }
      if (alpha < 0.999) gm.alphaMode = 'BLEND';
      const doubleSided = mat.side === THREE.DoubleSide;
      if (doubleSided) gm.doubleSided = true;
      const tx = textureFor(mat);
      if (tx) {
        const texPath = path.join(TEX_DIR, tx.file);
        if (!fs.existsSync(texPath)) throw new Error('missing texture ' + texPath);
        const png = fs.readFileSync(texPath);
        let ti = texIndex.get(tx.file);
        if (ti === undefined) {
          const view = bin.addView(png);
          images.push({ bufferView: view, mimeType: 'image/png', name: tx.file });
          textures.push({ sampler: 0, source: images.length - 1, name: tx.file });
          ti = textures.length - 1;
          texIndex.set(tx.file, ti);
        }
        pbr.baseColorTexture = { index: ti };
        pbr.baseColorFactor = [1, 1, 1, 1];
        pbr.metallicFactor = tx.unlit ? 0 : metal;
        pbr.roughnessFactor = tx.unlit ? 1 : 0.55;
        if (tx.unlit) {
          gm.extensions = { KHR_materials_unlit: {} };
          delete gm.pbrMetallicRoughness.emissiveFactor;
        }
        gm.doubleSided = true;
      }
      mi = materials.length;
      materials.push(gm);
      matIndex.set(mat, mi);
    }

    nm.getNormalMatrix(o.matrixWorld);
    const pArr = [], nArr = [], uArr = [], iArr = [];
    const vmap = new Map();
    const emitVert = (vi) => {
      v.fromBufferAttribute(pos, vi).applyMatrix4(o.matrixWorld);
      if (nrm) nn.fromBufferAttribute(nrm, vi).applyMatrix3(nm).normalize();
      else nn.set(0, 1, 0);
      const u0 = uv ? +uv.getX(vi).toFixed(4) : 0;
      const v0 = uv ? +uv.getY(vi).toFixed(4) : 0;
      const key = Math.round(v.x * 2000) + ',' + Math.round(v.y * 2000) + ',' + Math.round(v.z * 2000) + ',' +
        Math.round(nn.x * 200) + ',' + Math.round(nn.y * 200) + ',' + Math.round(nn.z * 200) + ',' + Math.round(u0 * 500) + ',' + Math.round(v0 * 500);
      let k = vmap.get(key);
      if (k === undefined) {
        k = pArr.length / 3;
        vmap.set(key, k);
        pArr.push(+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4));
        nArr.push(+nn.x.toFixed(3), +nn.y.toFixed(3), +nn.z.toFixed(3));
        if (uv) uArr.push(u0, v0);
      }
      return k;
    };
    const count = idx ? idx.length : pos.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const i0 = idx ? idx[i] : i, i1 = idx ? idx[i + 1] : i + 1, i2 = idx ? idx[i + 2] : i + 2;
      if (!Number.isFinite(pos.getX(i0) + pos.getY(i0) + pos.getZ(i0))) continue;
      // جهت مثلث (برای حذف مثلث‌های تباه‌شده)
      a.fromBufferAttribute(pos, i0).applyMatrix4(o.matrixWorld);
      b.fromBufferAttribute(pos, i1).applyMatrix4(o.matrixWorld);
      c.fromBufferAttribute(pos, i2).applyMatrix4(o.matrixWorld);
      ab.subVectors(b, a); ac.subVectors(c, a); n.crossVectors(ab, ac);
      if (n.lengthSq() < 1e-16) continue;
      const k0 = emitVert(i0), k1 = emitVert(i1), k2 = emitVert(i2);
      if (k0 === k1 || k1 === k2 || k0 === k2) continue;
      iArr.push(k0, k1, k2);
    }
    if (!iArr.length) return;
    const nv = pArr.length / 3;
    const vb = Buffer.from(new Float32Array(pArr).buffer);
    const posAcc = bin.addAccessor(bin.addView(vb, 34962), 5126, nv, 'VEC3', { min: [Math.min(...pArr.filter((_, i) => i % 3 === 0)), Math.min(...pArr.filter((_, i) => i % 3 === 1)), Math.min(...pArr.filter((_, i) => i % 3 === 2))], max: [Math.max(...pArr.filter((_, i) => i % 3 === 0)), Math.max(...pArr.filter((_, i) => i % 3 === 1)), Math.max(...pArr.filter((_, i) => i % 3 === 2))] });
    const nrmAcc = bin.addAccessor(bin.addView(Buffer.from(new Float32Array(nArr).buffer), 34962), 5126, nv, 'VEC3');
    const attrs = { POSITION: posAcc, NORMAL: nrmAcc };
    if (uv) attrs.TEXCOORD_0 = bin.addAccessor(bin.addView(Buffer.from(new Float32Array(uArr).buffer), 34962), 5126, nv, 'VEC2');
    const ia = new Uint32Array(iArr);
    const idxAcc = bin.addAccessor(bin.addView(Buffer.from(ia.buffer), 34963), 5125, iArr.length, 'SCALAR');
    primitives.push({ attributes: attrs, indices: idxAcc, material: mi, mode: 4 });
    triTotal += iArr.length / 3;
  });

  const gltf = {
    asset: { version: '2.0', generator: 'separ-pars export-godot-models' },
    scene: 0,
    scenes: [{ name: 'weapon_' + id, nodes: [0] }],
    nodes: [{ name: 'weapon_' + id, mesh: 0 }],
    meshes: [{ name: 'weapon_' + id, primitives }],
    materials,
    accessors: bin.accessors,
    bufferViews: bin.views,
    buffers: [{ byteLength: 0 }],
  };
  if (textures.length) {
    gltf.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }];
    gltf.textures = textures;
    gltf.images = images;
  }
  if (materials.some((m) => m.extensions && m.extensions.KHR_materials_unlit)) gltf.extensionsUsed = ['KHR_materials_unlit'];
  let binBuf = bin.buffer();
  while (binBuf.length % 4) binBuf = Buffer.concat([binBuf, Buffer.alloc(1)]);
  gltf.buffers[0].byteLength = binBuf.length;
  let jbuf = Buffer.from(JSON.stringify(gltf), 'utf8');
  while (jbuf.length % 4) jbuf = Buffer.concat([jbuf, Buffer.from(' ')]);
  const total = 12 + 8 + jbuf.length + 8 + binBuf.length;
  const head = Buffer.alloc(12); head.write('glTF', 0, 'ascii'); head.writeUInt32LE(2, 4); head.writeUInt32LE(total, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(jbuf.length, 0); jh.writeUInt32LE(0x4E4F534A, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(binBuf.length, 0); bh.writeUInt32LE(0x004E4942, 4);
  const outPath = path.join(OUT_DIR, id + '.glb');
  fs.writeFileSync(outPath, Buffer.concat([head, jh, jbuf, bh, binBuf]));
  return { id, tris: triTotal, materials: materials.length, size: total, textures: textures.length };
}

const only = process.argv.slice(2);
const ids = Object.keys(BUILDERS).filter((id) => !only.length || only.includes(id));
for (const id of ids) {
  const r = exportModel(id);
  console.log(id.padEnd(8), String(r.tris).padStart(8), 'tris', String(r.materials).padStart(3), 'mats', (r.size / 1024).toFixed(0).padStart(6), 'KB', r.textures ? r.textures + ' tex' : '');
}
