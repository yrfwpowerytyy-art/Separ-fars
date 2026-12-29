// خروج هندسهٔ مدل‌های زرادخانه به JSON برای رندر آفلاین کارت‌ها (بدون WebGL)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const noop = () => {};
const grad = { addColorStop: noop };
function makeCtx() {
  return new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
      if (k === 'measureText') return () => ({ width: 12 });
      if (k === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
      return noop;
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}
globalThis.document = {
  createElement(tag) {
    return { width: 0, height: 0, style: {}, getContext: () => makeCtx(), toDataURL: () => '' };
  },
};
globalThis.window = globalThis.window || {};
globalThis.self = globalThis;

const THREE = await import('../vendor/three.module.min.js');
const { BUILDERS } = await import('../js/armory-models.js');

const OUT = '/tmp/opencode/models';
fs.mkdirSync(OUT, { recursive: true });
const only = process.argv.slice(2);
const ids = Object.keys(BUILDERS).filter((id) => !only.length || only.includes(id));

for (const id of ids) {
  const root = BUILDERS[id]();
  root.updateMatrixWorld(true);
  const tris = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    const pos = g.attributes.position;
    if (!pos) return;
    const idx = g.index ? g.index.array : null;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const mat = mats[0];
    if (!mat || mat.map) return; // پلاک‌ها/پرچم‌های بافت‌دار در رندر آفلاین حذف می‌شوند
    const col = mat.color || { r: 0.6, g: 0.6, b: 0.6 };
    const em = mat.emissive || { r: 0, g: 0, b: 0 };
    const metal = mat.metalness ?? 0.2, rough = mat.roughness ?? 0.6;
    const ei = mat.emissiveIntensity ?? 1;
    const double = mat.side === THREE.DoubleSide;
    const v = new THREE.Vector3();
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const ab = new THREE.Vector3(), ac = new THREE.Vector3(), n = new THREE.Vector3();
    const getV = (i, out) => { out.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); return out; };
    const nrmAttr = g.attributes.normal;
    const nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
    const vn = (i) => {
      if (!nrmAttr) return null;
      const t = new THREE.Vector3().fromBufferAttribute(nrmAttr, i).applyMatrix3(nm).normalize();
      return [+t.x.toFixed(3), +t.y.toFixed(3), +t.z.toFixed(3)];
    };
    const count = idx ? idx.length : pos.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const i0 = idx ? idx[i] : i, i1 = idx ? idx[i + 1] : i + 1, i2 = idx ? idx[i + 2] : i + 2;
      getV(i0, a); getV(i1, b); getV(i2, c);
      ab.subVectors(b, a); ac.subVectors(c, a); n.crossVectors(ab, ac);
      const len = n.length();
      if (!(len > 1e-10)) continue;
      n.multiplyScalar(1 / len);
      // حذف مثلث‌های تباه‌شده
      if (![a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z].every(Number.isFinite)) continue;
      const na = vn(i0) || [n.x, n.y, n.z], nb = vn(i1) || [n.x, n.y, n.z], nc = vn(i2) || [n.x, n.y, n.z];
      tris.push([
        +a.x.toFixed(4), +a.y.toFixed(4), +a.z.toFixed(4),
        +b.x.toFixed(4), +b.y.toFixed(4), +b.z.toFixed(4),
        +c.x.toFixed(4), +c.y.toFixed(4), +c.z.toFixed(4),
        ...na, ...nb, ...nc,
        +n.x.toFixed(3), +n.y.toFixed(3), +n.z.toFixed(3),
        +col.r.toFixed(4), +col.g.toFixed(4), +col.b.toFixed(4),
        +metal.toFixed(2), +rough.toFixed(2),
        +(em.r * ei).toFixed(3), +(em.g * ei).toFixed(3), +(em.b * ei).toFixed(3),
        double ? 1 : 0,
      ]);
    }
  });
  fs.writeFileSync(path.join(OUT, id + '.json'), JSON.stringify({ id, tris }));
  console.log(id, tris.length, 'tris');
}
