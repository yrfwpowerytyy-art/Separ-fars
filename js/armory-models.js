// نقطهٔ ورود مدل‌های سه‌بعدی زرادخانه — هر ۱۵ سامانه با کد Three.js ساخته می‌شوند.
// بهینه‌سازی: هر مدل یک‌بار ساخته و مش‌های هم‌متریال آن ادغام می‌شوند؛ خروجی در کش
// LRU نگه داشته می‌شود تا تعویض سلاح بدون ساخت دوبارهٔ هندسه/متریال و بدون آپلود مجدد
// بافرها روی GPU انجام شود. مدل فعال همیشه در کش می‌ماند (سیاست LRU).
import * as THREE from '../vendor/three.module.min.js';
import { mergeByMaterial, isSharedMaterial } from './armory-kit.js';
import { buildF14 } from './armory-f14.js';
import { buildMig29 } from './armory-mig29.js';
import { buildF4 } from './armory-f4.js';
import { buildSu24 } from './armory-su24.js';
import { buildKowsar } from './armory-kowsar.js';
import { buildFattah, buildKheibar, buildEmad, buildSejjil, buildSoumar } from './armory-missiles.js';
import { buildYM3, buildMaham1, buildMaham2, buildMaham3, buildSadaf2 } from './armory-mines.js';

export const BUILDERS = {
  f14: buildF14,
  mig29: buildMig29,
  f4: buildF4,
  su24: buildSu24,
  kowsar: buildKowsar,
  fattah: buildFattah,
  kheibar: buildKheibar,
  emad: buildEmad,
  sejjil: buildSejjil,
  soumar: buildSoumar,
  ym3: buildYM3,
  maham1: buildMaham1,
  maham2: buildMaham2,
  maham3: buildMaham3,
  sadaf2: buildSadaf2,
};

const TEMPLATE_LIMIT = (Number(window.navigator && window.navigator.deviceMemory) || 4) <= 2 ? 3 : 15; // حداکثر مدل ادغام‌شدهٔ کش‌شده
const templates = new Map();           // id → Group (ترتیب = LRU، جدیدترین در انتها)
const wrappers = new WeakMap();        // wrapper → template

function disposeTemplate(tpl) {
  if (!tpl) return;
  if (tpl.parent) tpl.parent.remove(tpl);
  const mats = new Set();
  tpl.traverse((o) => {
    if (o.geometry) { try { o.geometry.dispose(); } catch (_) {} }
    if (o.material) mats.add(o.material);
  });
  // مواد مشترک (کش ابزارها) هرگز dispose نمی‌شوند؛ فقط مواد اختصاصی همین مدل (مثل پلاک مین‌ها)
  for (const m of mats) {
    if (isSharedMaterial(m)) continue;
    for (const k of ['map', 'alphaMap', 'emissiveMap']) {
      if (m[k] && m[k].isTexture) { try { m[k].dispose(); } catch (_) {} }
    }
    try { m.dispose(); } catch (_) {}
  }
}

function evictTemplate(id) {
  const tpl = templates.get(id);
  if (!tpl) return;
  templates.delete(id);
  disposeTemplate(tpl);
}

function getTemplate(id) {
  const hit = templates.get(id);
  if (hit) {
    // تازه‌سازی جایگاه LRU
    templates.delete(id); templates.set(id, hit);
    return hit;
  }
  const fn = BUILDERS[id];
  if (!fn) throw new Error('مدل ناشناخته: ' + id);
  const raw = fn();
  raw.name = 'weapon-' + id;
  raw.updateMatrixWorld(true);
  const merged = mergeByMaterial(raw);
  merged.name = 'weapon-' + id;
  merged.traverse((o) => {
    if (!o.isMesh) return;
    o.receiveShadow = false;
    const m = o.material;
    if (m) {
      m.envMapIntensity = 1.2;
      m.roughness = 0.35;
      m.metalness = 0.75;
      if ('envMapIntensity' in m) m.envMapIntensity = 1.2;
    }
  });
  templates.set(id, merged);
  while (templates.size > TEMPLATE_LIMIT) evictTemplate(templates.keys().next().value);
  return merged;
}

/** مدل آمادهٔ نمایش یک سامانه را برمی‌گرداند؛ هندسه/متریال بین فراخوانی‌ها مشترک است. */
export function buildWeaponModel(id) {
  const tpl = getTemplate(id);
  if (tpl.parent) tpl.parent.remove(tpl);
  const wrap = new THREE.Group();
  wrap.name = 'weapon-' + id;
  wrap.add(tpl);
  wrappers.set(wrap, tpl);
  return wrap;
}

/** جداکردن مدل از صحنه؛ آزادسازی واقعی با releaseWeaponTemplates هنگام بستن نمایشگر انجام می‌شود. */
export function disposeModel(root) {
  if (!root) return;
  const tpl = wrappers.get(root);
  if (tpl) {
    wrappers.delete(root);
    if (tpl.parent === root) root.remove(tpl);
    while (root.children.length) root.remove(root.children[0]);
    return;
  }
  // مسیر سازگاری برای ریشه‌های غیرکش‌شده
  root.traverse((o) => {
    if (o.geometry) { try { o.geometry.dispose(); } catch (_) {} }
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m || isSharedMaterial(m)) continue;
        for (const k of ['map', 'alphaMap', 'emissiveMap']) {
          if (m[k] && m[k].isTexture) { try { m[k].dispose(); } catch (_) {} }
        }
        try { m.dispose(); } catch (_) {}
      }
    }
  });
}

/** آزادسازی همهٔ مدل‌های کش‌شده (هنگام بستن زرادخانه / dispose نمایشگر) */
export function releaseWeaponTemplates() {
  for (const id of [...templates.keys()]) evictTemplate(id);
}
