// مدل‌های سه‌بعدی موشک‌های ایرانی — دماغه +Z، بالا +Y؛ نمایشگر آن‌ها را افقی با دماغهٔ کمی بالازده نشان می‌دهد
import {
  THREE, MAT, mat, loft, panel, add, box, cyl, lathe, decalFlag,
} from './armory-kit.js';

/** بالک شعاعی با مقطع ایرفویل حول محور Z؛ زاویه بر حسب رادیان */
function radialFin(g, material, o) {
  const r = o.r, span = o.span, z = o.z, a = o.angle ?? 0, sweep = o.sweep ?? 0.4;
  const rc = o.rootChord, tc = o.tipChord, th = o.thick ?? 0.06;
  const c = Math.cos(a), s = Math.sin(a);
  const r0 = r - 0.02, r1 = r + span;
  const zRoot = z, zTip = z - sweep * span;
  const st = [
    { le: [c * r0, s * r0, zRoot + rc / 2], te: [c * r0, s * r0, zRoot - rc / 2], t: th },
    { le: [c * r1, s * r1, zTip + tc / 2], te: [c * r1, s * r1, zTip - tc / 2], t: th * 0.45 },
  ];
  const m = panel(st, material, { camber: 0, seg: o.seg ?? 5 });
  g.add(m);
  return m;
}
function finSet(g, material, n, o, offset = 0) {
  for (let i = 0; i < n; i++) radialFin(g, material, { ...o, angle: offset + i * Math.PI * 2 / n });
}
function ringBand(g, r, w, z, material, seg = 36) {
  return add(g, new THREE.CylinderGeometry(r, r, w, seg), material, [0, 0, z], [Math.PI / 2, 0, 0]);
}
function nozzle(g, zTail, r, len, material = MAT.steelDark) {
  g.add(loft([
    { z: zTail + 0.05, rx: r, ry: r },
    { z: zTail - len * 0.35, rx: r * 0.94, ry: r * 0.94 },
    { z: zTail - len, rx: r * 0.72, ry: r * 0.72 },
  ], material, 28));
  add(g, new THREE.CylinderGeometry(r * 0.74, r * 0.74, 0.02, 28), MAT.hole, [0, 0, zTail - len - 0.008], [Math.PI / 2, 0, 0]);
}
function flagOn(g, r, z, w = 0.72, h = 0.48) {
  decalFlag(g, w, h, -r - 0.012, 0, z, 'left');
  decalFlag(g, w, h, r + 0.012, 0, z, 'right');
}
function cableDuct(g, material, r, z0, z1) {
  for (const s of [-1, 1]) {
    box(g, material, 0.085, 0.11, z1 - z0, [s * (r + 0.025), 0.05, (z0 + z1) / 2]);
  }
}

/* ============================================================
   فتاح-۱ — بالستیک میان‌برد دو مرحله‌ای با کلاهک مانورپذیر
   ============================================================ */
export function buildFattah() {
  const g = new THREE.Group();
  const cream = mat(0xd6d2c4, { metalness: 0.26, roughness: 0.54 });
  const shade = mat(0xaaa696, { metalness: 0.3, roughness: 0.52 });
  const noseMat = mat(0x4c4d43, { metalness: 0.3, roughness: 0.52 });
  const green = mat(0x3e6b55, { metalness: 0.35, roughness: 0.48 });
  const red = mat(0xa53b34, { metalness: 0.32, roughness: 0.48 });
  const steel = MAT.steelDark;
  const R = 0.46;

  // مرحلهٔ نخست
  g.add(loft([
    { z: -5.95, rx: R * 0.74, ry: R * 0.74, p: 2.0 },
    { z: -5.55, rx: R * 0.96, ry: R * 0.96, p: 2.0 },
    { z: -5.3, rx: R, ry: R, p: 2.0 },
    { z: -2.5, rx: R, ry: R, p: 2.0 },
    { z: -1.28, rx: R, ry: R, p: 2.0 },
    { z: -1.15, rx: R * 0.95, ry: R * 0.95, p: 2.0 },
  ], cream, 36));
  // حلقه‌های اتصال و نوارها
  ringBand(g, R + 0.016, 0.14, -1.18, MAT.steelDark);
  ringBand(g, R + 0.012, 0.11, -4.95, green);
  ringBand(g, R + 0.012, 0.05, -4.74, red);
  ringBand(g, R + 0.012, 0.05, -4.6, green);
  ringBand(g, R + 0.011, 0.045, -2.25, shade);
  ringBand(g, R + 0.011, 0.045, -2.05, shade);
  cableDuct(g, shade, R, -5.15, -1.35);

  // مرحلهٔ دوم
  g.add(loft([
    { z: -1.25, rx: R * 0.92, ry: R * 0.92, p: 2.0 },
    { z: -0.95, rx: R * 0.9, ry: R * 0.9, p: 2.0 },
    { z: 0.9, rx: R * 0.9, ry: R * 0.9, p: 2.0 },
    { z: 1.25, rx: R * 0.98, ry: R * 0.98, p: 2.0 },
  ], shade, 32));
  ringBand(g, R * 0.92, 0.06, 0.15, green);
  ringBand(g, R * 0.92, 0.04, -0.2, red);
  // پیشرانهٔ کوچک کلاهک (۴ نازل ریز اطراف گردن)
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    add(g, new THREE.CylinderGeometry(0.075, 0.11, 0.25, 12), steel, [Math.cos(a) * 0.34, Math.sin(a) * 0.34, 1.02], [Math.PI / 2, 0, 0]);
  }
  // کلاهک مانورپذیر (MaRV) با بینی کند و بدنهٔ متورم
  g.add(loft([
    { z: 1.18, rx: R * 0.94, ry: R * 0.94, p: 2.1 },
    { z: 1.38, rx: 0.58, ry: 0.58, p: 2.2 },
    { z: 2.05, rx: 0.67, ry: 0.67, p: 2.3 },
    { z: 3.05, rx: 0.67, ry: 0.67, p: 2.3 },
    { z: 3.95, rx: 0.55, ry: 0.55, p: 2.2 },
    { z: 4.75, rx: 0.34, ry: 0.34, p: 2.1 },
    { z: 5.35, rx: 0.15, ry: 0.15, p: 2.0 },
    { z: 5.62, rx: 0.045, ry: 0.045, p: 2.0 },
    { z: 5.66, rx: 0.005, ry: 0.005, p: 2.0 },
  ], noseMat, 38));
  ringBand(g, 0.685, 0.075, 2.25, green);
  ringBand(g, 0.685, 0.045, 2.42, red);
  // بالک‌های کنترلی کلاهک (۴ عدد) + بالک‌های دم (۴ عدد)
  finSet(g, noseMat, 4, { r: 0.62, span: 0.88, rootChord: 1.15, tipChord: 0.34, z: 1.92, sweep: 0.42, thick: 0.075 }, Math.PI / 4);
  finSet(g, cream, 4, { r: R * 0.95, span: 1.18, rootChord: 1.35, tipChord: 0.42, z: -5.25, sweep: 0.38, thick: 0.085 }, Math.PI / 4);
  finSet(g, shade, 4, { r: R * 0.97, span: 0.36, rootChord: 0.5, tipChord: 0.2, z: -5.4, sweep: 0.45, thick: 0.05 });
  nozzle(g, -5.9, 0.3, 0.48);
  flagOn(g, R + 0.025, -3.35, 0.78, 0.52);
  // لولهٔ پیتو/سنسور دماغه
  cyl(g, steel, 0.015, 0.028, 0.55, [0, 0, 5.9], [Math.PI / 2, 0, 0], 10);
  return g;
}

/* ============================================================
   خیبرشکن — بالستیک میان‌برد سوخت جامد با کلاهک مانورپذیر
   ============================================================ */
export function buildKheibar() {
  const g = new THREE.Group();
  const cream = mat(0xd8d4c7, { metalness: 0.25, roughness: 0.55 });
  const olive = mat(0x5c5b4c, { metalness: 0.28, roughness: 0.56 });
  const shade = mat(0xb2ae9e, { metalness: 0.3, roughness: 0.52 });
  const green = mat(0x3e6b55, { metalness: 0.35, roughness: 0.48 });
  const red = mat(0xa53b34, { metalness: 0.32, roughness: 0.48 });
  const R = 0.405;

  g.add(loft([
    { z: -5.82, rx: R * 0.72, ry: R * 0.72, p: 2.0 },
    { z: -5.45, rx: R * 0.94, ry: R * 0.94, p: 2.0 },
    { z: -5.15, rx: R, ry: R, p: 2.0 },
    { z: -2.4, rx: R, ry: R, p: 2.0 },
    { z: 0.55, rx: R, ry: R, p: 2.0 },
    { z: 1.72, rx: R, ry: R, p: 2.0 },
    { z: 1.86, rx: R * 0.88, ry: R * 0.88, p: 2.0 },
  ], cream, 36));
  // نوارهای بدنه
  ringBand(g, R + 0.012, 0.12, 1.84, MAT.steelDark);
  ringBand(g, R + 0.01, 0.1, -4.9, green);
  ringBand(g, R + 0.01, 0.045, -4.7, red);
  ringBand(g, R + 0.01, 0.045, -4.56, green);
  for (const z of [-3.9, -3.1, -2.3, -1.5, -0.7, 0.1]) ringBand(g, R + 0.007, 0.035, z, shade);
  cableDuct(g, shade, R, -5.0, 1.3);
  // کلاهک مخروطی سه‌بخشی/مانورپذیر
  g.add(loft([
    { z: 1.78, rx: R * 0.86, ry: R * 0.86, p: 2.1 },
    { z: 1.98, rx: 0.5, ry: 0.5, p: 2.3 },
    { z: 2.45, rx: 0.58, ry: 0.58, p: 2.4 },
    { z: 3.05, rx: 0.58, ry: 0.58, p: 2.4 },
    { z: 3.7, rx: 0.51, ry: 0.51, p: 2.3 },
    { z: 4.45, rx: 0.36, ry: 0.36, p: 2.2 },
    { z: 5.15, rx: 0.2, ry: 0.2, p: 2.1 },
    { z: 5.65, rx: 0.075, ry: 0.075, p: 2.0 },
    { z: 5.9, rx: 0.022, ry: 0.022, p: 2.0 },
    { z: 5.96, rx: 0.004, ry: 0.004, p: 2.0 },
  ], olive, 38));
  ringBand(g, 0.595, 0.07, 2.55, green);
  ringBand(g, 0.595, 0.042, 2.7, red);
  // سه نوار برجستهٔ طولی روی کلاهک (سه‌بخشی بودن)
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + Math.PI / 2;
    box(g, shade, 0.045, 0.05, 2.15, [Math.cos(a) * 0.57, Math.sin(a) * 0.57, 3.05], [0, 0, a + Math.PI / 2]);
  }
  finSet(g, olive, 4, { r: 0.54, span: 0.72, rootChord: 1.05, tipChord: 0.28, z: 2.35, sweep: 0.42, thick: 0.07 }, Math.PI / 4);
  finSet(g, cream, 4, { r: R * 0.96, span: 1.08, rootChord: 1.45, tipChord: 0.38, z: -5.1, sweep: 0.4, thick: 0.08 }, Math.PI / 4);
  finSet(g, shade, 4, { r: R * 0.98, span: 0.3, rootChord: 0.48, tipChord: 0.18, z: -5.3, sweep: 0.4, thick: 0.05 });
  nozzle(g, -5.78, 0.27, 0.46);
  flagOn(g, R + 0.025, -3.25, 0.7, 0.47);
  return g;
}

/* ============================================================
   عماد — بالستیک میان‌برد سوخت مایع با کلاهک مانورپذیر
   ============================================================ */
export function buildEmad() {
  const g = new THREE.Group();
  const cream = mat(0xd4d1c5, { metalness: 0.25, roughness: 0.56 });
  const olive = mat(0x4d5345, { metalness: 0.28, roughness: 0.54 });
  const shade = mat(0xacaa9e, { metalness: 0.3, roughness: 0.52 });
  const green = mat(0x3d6a54, { metalness: 0.35, roughness: 0.48 });
  const red = mat(0xa63d35, { metalness: 0.32, roughness: 0.48 });
  const R = 0.625;

  g.add(loft([
    { z: -8.35, rx: R * 0.72, ry: R * 0.72, p: 2.0 },
    { z: -7.95, rx: R * 0.94, ry: R * 0.94, p: 2.0 },
    { z: -7.6, rx: R, ry: R, p: 2.0 },
    { z: -4.2, rx: R, ry: R, p: 2.0 },
    { z: -1.0, rx: R, ry: R, p: 2.0 },
    { z: 2.15, rx: R, ry: R, p: 2.0 },
    { z: 3.15, rx: R, ry: R, p: 2.0 },
    { z: 3.34, rx: R * 0.82, ry: R * 0.82, p: 2.0 },
  ], cream, 38));
  // نوارها و اتصالات
  ringBand(g, R + 0.015, 0.2, 3.26, MAT.steelDark);
  ringBand(g, R + 0.014, 0.3, -1.25, shade);
  ringBand(g, R + 0.016, 0.14, -1.12, MAT.steelDark);
  ringBand(g, R + 0.012, 0.13, -7.1, green);
  ringBand(g, R + 0.012, 0.055, -6.86, red);
  ringBand(g, R + 0.012, 0.055, -6.7, green);
  for (const z of [-5.4, -4.7, -4.0, -3.3, -2.6, 0.1, 0.8, 1.5, 2.2]) ringBand(g, R + 0.008, 0.05, z, shade);
  cableDuct(g, shade, R, -6.7, 2.8);
  // کلاهک بطری‌شکل با کلاهک مانورپذیر
  g.add(loft([
    { z: 3.24, rx: R * 0.8, ry: R * 0.8, p: 2.0 },
    { z: 3.48, rx: 0.76, ry: 0.76, p: 2.2 },
    { z: 4.15, rx: 0.82, ry: 0.82, p: 2.3 },
    { z: 4.95, rx: 0.78, ry: 0.78, p: 2.3 },
    { z: 5.9, rx: 0.58, ry: 0.58, p: 2.2 },
    { z: 6.8, rx: 0.38, ry: 0.38, p: 2.1 },
    { z: 7.45, rx: 0.2, ry: 0.2, p: 2.0 },
    { z: 7.9, rx: 0.07, ry: 0.07, p: 2.0 },
    { z: 8.08, rx: 0.015, ry: 0.015, p: 2.0 },
    { z: 8.12, rx: 0.003, ry: 0.003, p: 2.0 },
  ], olive, 38));
  ringBand(g, 0.835, 0.085, 4.25, green);
  ringBand(g, 0.835, 0.05, 4.44, red);
  ringBand(g, 0.835, 0.05, 4.6, green);
  // چهار بالک کنترلی کلاهک و چهار بالک اصلی دم
  finSet(g, olive, 4, { r: 0.76, span: 0.98, rootChord: 1.55, tipChord: 0.42, z: 3.5, sweep: 0.46, thick: 0.085 }, Math.PI / 4);
  finSet(g, cream, 4, { r: R * 0.96, span: 1.34, rootChord: 1.95, tipChord: 0.5, z: -7.0, sweep: 0.4, thick: 0.1 }, Math.PI / 4);
  finSet(g, shade, 4, { r: R * 0.98, span: 0.34, rootChord: 0.55, tipChord: 0.2, z: -7.2, sweep: 0.4, thick: 0.055 });
  // چهار نازل کوچک فرمان (ورنیه) دور بدنهٔ عقب
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    add(g, new THREE.CylinderGeometry(0.065, 0.095, 0.3, 12), MAT.steel, [Math.cos(a) * 0.69, Math.sin(a) * 0.69, 3.0 - 11.15], [Math.PI / 2, 0, 0]);
  }
  nozzle(g, -8.3, 0.42, 0.62);
  flagOn(g, R + 0.025, -2.0, 0.95, 0.63);
  return g;
}

/* ============================================================
   سجیل — بالستیک دو مرحله‌ای تمام‌جامد دوربرد
   ============================================================ */
export function buildSejjil() {
  const g = new THREE.Group();
  const cream = mat(0xd6d2c5, { metalness: 0.25, roughness: 0.56 });
  const olive = mat(0x505244, { metalness: 0.28, roughness: 0.54 });
  const shade = mat(0xadaa9d, { metalness: 0.3, roughness: 0.52 });
  const green = mat(0x3d6a54, { metalness: 0.35, roughness: 0.48 });
  const red = mat(0xa63d35, { metalness: 0.32, roughness: 0.48 });
  const R = 0.625;

  // مرحلهٔ ۱ (جامد)
  g.add(loft([
    { z: -9.05, rx: R * 0.72, ry: R * 0.72, p: 2.0 },
    { z: -8.7, rx: R * 0.94, ry: R * 0.94, p: 2.0 },
    { z: -8.35, rx: R, ry: R, p: 2.0 },
    { z: -4.95, rx: R, ry: R, p: 2.0 },
    { z: -4.62, rx: R * 0.985, ry: R * 0.985, p: 2.0 },
    { z: -4.5, rx: R * 0.94, ry: R * 0.94, p: 2.0 },
    { z: -2.0, rx: R * 0.94, ry: R * 0.94, p: 2.0 },
  ], cream, 38));
  // مرحلهٔ ۲
  g.add(loft([
    { z: -2.18, rx: R * 0.9, ry: R * 0.9, p: 2.0 },
    { z: -1.85, rx: R * 0.96, ry: R * 0.96, p: 2.0 },
    { z: -0.3, rx: R, ry: R, p: 2.0 },
    { z: 2.4, rx: R, ry: R, p: 2.0 },
    { z: 4.85, rx: R, ry: R, p: 2.0 },
    { z: 5.25, rx: R * 0.94, ry: R * 0.94, p: 2.0 },
  ], cream, 38));
  // اتصال بین مرحله‌ای و نوارها
  ringBand(g, R * 0.99, 0.34, -4.78, shade);
  ringBand(g, R * 0.965, 0.14, -4.6, MAT.steelDark);
  ringBand(g, R * 0.91, 0.2, -2.05, MAT.steelDark);
  ringBand(g, R + 0.017, 0.16, -1.76, shade);
  for (const z of [-8.05, -7.25, -6.45, -5.65, -3.6, -2.7, -0.9, -0.1, 0.7, 1.5, 2.3, 3.1, 3.9, 4.5]) ringBand(g, R + 0.008, 0.05, z, z < 0 ? shade : cream);
  for (const z of [-7.65, -1.2, 1.9]) ringBand(g, R + 0.011, 0.08, z, MAT.steelDark);
  ringBand(g, R + 0.014, 0.12, 4.55, green);
  ringBand(g, R + 0.014, 0.05, 4.73, red);
  // کلاهک/بینی دوکی
  g.add(loft([
    { z: 5.15, rx: R * 0.93, ry: R * 0.93, p: 2.0 },
    { z: 5.5, rx: 0.66, ry: 0.66, p: 2.1 },
    { z: 6.4, rx: 0.67, ry: 0.67, p: 2.1 },
    { z: 7.3, rx: 0.56, ry: 0.56, p: 2.1 },
    { z: 8.05, rx: 0.4, ry: 0.4, p: 2.0 },
    { z: 8.65, rx: 0.22, ry: 0.22, p: 2.0 },
    { z: 9.0, rx: 0.07, ry: 0.07, p: 2.0 },
    { z: 9.12, rx: 0.01, ry: 0.01, p: 2.0 },
  ], olive, 38));
  ringBand(g, 0.685, 0.08, 5.8, green);
  ringBand(g, 0.685, 0.05, 5.98, red);
  ringBand(g, 0.685, 0.05, 6.14, green);
  cableDuct(g, shade, R, -8.15, 3.2);
  // هشت بالک دم (۴ بزرگ + ۴ کوچک)
  finSet(g, cream, 4, { r: R * 0.96, span: 1.42, rootChord: 1.95, tipChord: 0.5, z: -8.0, sweep: 0.4, thick: 0.1 }, Math.PI / 4);
  finSet(g, shade, 4, { r: R * 0.98, span: 1.02, rootChord: 1.55, tipChord: 0.4, z: -8.1, sweep: 0.48, thick: 0.075 });
  // چهار بالک میانی کوچک
  finSet(g, shade, 4, { r: R * 0.99, span: 0.32, rootChord: 0.62, tipChord: 0.22, z: -0.5, sweep: 0.4, thick: 0.055 }, Math.PI / 4);
  finSet(g, olive, 4, { r: 0.63, span: 0.6, rootChord: 0.95, tipChord: 0.26, z: 5.6, sweep: 0.38, thick: 0.065 }, Math.PI / 4);
  nozzle(g, -9.0, 0.42, 0.64);
  flagOn(g, R + 0.025, -3.0, 0.95, 0.63);
  return g;
}

/* ============================================================
   سومار — موشک کروز حملهٔ زمینی با بال‌های تاشوی بازشده
   ============================================================ */
export function buildSoumar() {
  const g = new THREE.Group();
  const light = mat(0xc8c7c0, { metalness: 0.28, roughness: 0.52 });
  const shade = mat(0x8c8e8c, { metalness: 0.34, roughness: 0.5 });
  const dark = mat(0x353a3f, { metalness: 0.42, roughness: 0.48 });
  const radome = mat(0x4d545b, { metalness: 0.32, roughness: 0.48 });
  const R = 0.26;

  // بدنهٔ کشیده
  g.add(loft([
    { z: -3.18, rx: R * 0.68, ry: R * 0.68, p: 2.0 },
    { z: -2.9, rx: R * 0.9, ry: R * 0.9, p: 2.0 },
    { z: -2.35, rx: R, ry: R, p: 2.0 },
    { z: -1.3, rx: R, ry: R, p: 2.0 },
    { z: 0.3, rx: R, ry: R, p: 2.0 },
    { z: 1.55, rx: R, ry: R, p: 2.0 },
    { z: 2.25, rx: R * 0.94, ry: R * 0.94, p: 2.0 },
    { z: 2.75, rx: R * 0.64, ry: R * 0.64, p: 2.0 },
    { z: 3.1, rx: R * 0.24, ry: R * 0.24, p: 2.0 },
    { z: 3.22, rx: 0.01, ry: 0.01, p: 2.0 },
  ], light, 34));
  // دماغهٔ رادوم تیره
  g.add(loft([
    { z: 2.1, rx: R * 1.005, ry: R * 1.005, p: 2.0 },
    { z: 2.46, rx: R * 0.9, ry: R * 0.9, p: 2.0 },
    { z: 2.78, rx: R * 0.61, ry: R * 0.61, p: 2.0 },
    { z: 3.12, rx: R * 0.22, ry: R * 0.22, p: 2.0 },
    { z: 3.24, rx: 0.008, ry: 0.008, p: 2.0 },
  ], radome, 32));
  ringBand(g, R + 0.012, 0.08, 2.08, dark);
  // نوارها و پنل‌های بدنه
  ringBand(g, R + 0.011, 0.09, 1.3, mat(0x3e6b55, { roughness: 0.5 }));
  ringBand(g, R + 0.011, 0.04, 1.17, mat(0xa53b34, { roughness: 0.5 }));
  for (const z of [0.85, 0.4, -0.05, -0.5, -1.65, -2.15]) ringBand(g, R + 0.008, 0.04, z, shade);
  // شکاف بال تاشو روی بدنه
  box(g, shade, 2 * R + 0.02, 0.1, 1.25, [0, 0.03, -0.25]);
  box(g, MAT.hole, 0.32, 0.035, 1.05, [0, 0.092, -0.25]);
  // بال‌های بازشده (دو طرف)
  for (const s of [-1, 1]) {
    const m = panel([
      { le: [s * 0.23, 0.02, 0.42], te: [s * 0.23, 0.02, -0.95], t: 0.075 },
      { le: [s * 1.02, 0.06, 0.1], te: [s * 1.02, 0.06, -0.88], t: 0.045 },
      { le: [s * 1.56, 0.075, -0.16], te: [s * 1.56, 0.075, -0.85], t: 0.024 },
    ], light, { camber: 0.02, seg: 8 });
    m.material.side = THREE.DoubleSide;
    g.add(m);
    // ریل زیر بال
    box(g, shade, 0.05, 0.045, 0.95, [s * 1.08, 0.03, -0.42]);
  }
  // بالهٔ عمودی بالا و دو بالهٔ افقی/پایینی
  g.add(panel([
    { le: [0, 0.2, -1.55], te: [0, 0.2, -3.02], t: 0.065 },
    { le: [0, 0.68, -2.0], te: [0, 0.68, -3.08], t: 0.045 },
    { le: [0, 0.98, -2.38], te: [0, 0.98, -3.08], t: 0.022 },
  ], light, { camber: 0.006, seg: 7 }));
  for (const s of [-1, 1]) {
    const m = panel([
      { le: [s * 0.24, 0.0, -1.55], te: [s * 0.24, 0.0, -3.02], t: 0.06 },
      { le: [s * 0.88, -0.09, -2.1], te: [s * 0.88, -0.09, -3.05], t: 0.035 },
      { le: [s * 1.04, -0.12, -2.45], te: [s * 1.04, -0.12, -3.05], t: 0.02 },
    ], light, { camber: 0.005, seg: 7 });
    m.material.side = THREE.DoubleSide;
    g.add(m);
  }
  // دهانهٔ ورودی موتور توربوجت زیر بدنه + کانال
  g.add(loft([
    { z: -1.55, rx: 0.1, ry: 0.09, y: -0.34, p: 2.6 },
    { z: -1.35, rx: 0.2, ry: 0.18, y: -0.39, p: 2.8 },
    { z: -2.55, rx: 0.24, ry: 0.23, y: -0.41, p: 2.8 },
    { z: -3.05, rx: 0.22, ry: 0.22, y: -0.36, p: 2.5 },
  ], shade, 22));
  box(g, MAT.hole, 0.3, 0.24, 0.02, [0, -0.39, -1.33]);
  box(g, dark, 0.38, 0.04, 0.55, [0, -0.24, -1.85], [-0.12, 0, 0]);
  // نازل توربوجت
  g.add(loft([
    { z: -3.05, rx: 0.25, ry: 0.25, y: 0.0, p: 2.0 },
    { z: -3.22, rx: 0.23, ry: 0.27, y: 0.0, p: 1.8 },
    { z: -3.42, rx: 0.16, ry: 0.21, y: 0.0, p: 1.8 },
  ], MAT.steelDark, 26));
  add(g, new THREE.CylinderGeometry(0.15, 0.15, 0.02, 24), MAT.hole, [0, 0, -3.425], [Math.PI / 2, 0, 0]);
  // پرتابگر/بوستر کوچک زیر بدنه؟ (سومار زمین‌پایه با بوستر جامد ترسیم نمی‌شود؛ کانتینر پرتاب جدا است)
  // علامت و پرچم روی باله
  decalFlag(g, 0.5, 0.34, -0.05, 0.6, -2.52, 'left');
  decalFlag(g, 0.5, 0.34, 0.05, 0.6, -2.52, 'right');
  decalFlag(g, 0.42, 0.3, -R - 0.013, 13.8 - 13.8, 1.55, 'left');
  decalFlag(g, 0.42, 0.3, R + 0.013, 0.0, 1.55, 'right');
  // حسگر دماغه
  add(g, new THREE.SphereGeometry(0.055, 14, 10), MAT.lens, [0, 0, 3.2]);
  // آنتن‌های کوچک
  box(g, shade, 0.045, 0.16, 0.28, [0, 0.33, 0.95], [0.2, 0, 0]);
  box(g, shade, 0.5, 0.035, 0.3, [0, -0.14, 1.7]);
  return g;
}
