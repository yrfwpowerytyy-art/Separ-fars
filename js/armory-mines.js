// مدل‌های سه‌بعدی مین‌های ایرانی — ابعاد واقعی (متر)، بالای مدل +Y
import {
  THREE, TAU, MAT, mat, loft, add, box, cyl, lathe, latheGeo, canvasTex, decalFlag,
} from './armory-kit.js';

/** میله/مخروط بین دو نقطه */
function rod(g, material, a, b, r1, r2 = r1, seg = 16) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, len, seg), material);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  m.castShadow = true; m.receiveShadow = true;
  g.add(m);
  return m;
}

function radialDir(az, elev) {
  const ce = Math.cos(elev), se = Math.sin(elev);
  return new THREE.Vector3(Math.cos(az) * ce, se, Math.sin(az) * ce);
}

/** شاخک تماسی مین: پایهٔ فلزی، گردن و کلاهک لاستیکی */
function horn(g, dir, basePos, len = 0.24, rad = 0.062, mats) {
  const d = dir.clone().normalize();
  const p0 = basePos.clone().sub(d.clone().multiplyScalar(0.05));
  const p1 = basePos.clone().add(d.clone().multiplyScalar(0.045));
  const p2 = basePos.clone().add(d.clone().multiplyScalar(len * 0.72));
  const p3 = basePos.clone().add(d.clone().multiplyScalar(len));
  rod(g, mats.collar, p0, p1, rad * 1.5, rad * 1.28, 18);
  rod(g, mats.hornMetal, p1, p2, rad, rad * 0.9, 16);
  rod(g, mats.hornRubber, p2, p3, rad * 1.14, rad * 0.9, 16);
  const tip = add(g, new THREE.SphereGeometry(rad * 0.95, 16, 10), mats.hornRubber, [p3.x, p3.y, p3.z]);
  tip.scale.set(1, 0.82, 1);
  // حلقهٔ عایق سرامیکی/فلزی روی گردن
  const ringDir = d.clone();
  const circ = new THREE.TorusGeometry(rad * 0.98, rad * 0.17, 6, 18);
  const ring = add(g, circ, mats.collar, [p1.x + d.x * 0.05, p1.y + d.y * 0.05, p1.z + d.z * 0.05]);
  ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ringDir);
}

/** زنجیر کوتاه نمایشی از نقطهٔ اتصال به پایین + لنگر/وزنه */
function mooring(g, yTop, mats, o = {}) {
  const links = o.links ?? 6, step = 0.075;
  const top = [0, yTop, 0];
  // حلقهٔ اتصال
  const lug = add(g, new THREE.TorusGeometry(0.06, 0.018, 8, 20), mats.chain, [0, yTop - 0.055, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < links; i++) {
    const t = add(g, new THREE.TorusGeometry(0.035, 0.011, 7, 14), mats.chain, [0, yTop - 0.12 - i * step, 0], [0, i % 2 ? Math.PI / 2 : 0, 0]);
    t.scale.set(1, 1.45, 1);
  }
  const yEnd = yTop - 0.16 - links * step;
  if (o.sinker !== false) {
    const sr = o.sinkerR ?? 0.2, sh = o.sinkerH ?? 0.13;
    const cy = yEnd - 0.07 - sh / 2;
    add(g, latheGeo([
      [0.0002, -sh / 2], [sr * 0.82, -sh / 2], [sr, -sh / 2 + 0.022],
      [sr, sh / 2 - 0.022], [sr * 0.82, sh / 2], [0.0002, sh / 2],
    ], 28), mats.sinker, [0, cy, 0]);
    add(g, new THREE.TorusGeometry(0.06, 0.017, 8, 18), mats.chain, [0, yEnd - 0.008, 0], [0, Math.PI / 2, 0]);
    // حلقهٔ مهار روی وزنه
    add(g, new THREE.TorusGeometry(0.045, 0.014, 8, 16), mats.chain, [0, cy + sh / 2 + 0.025, 0], [0, Math.PI / 2, 0]);
  }
  return yEnd;
}

function plate(g, text, w, h, pos, rot, color = '#e8dfbd') {
  const tex = canvasTex(512, 192, (c, cw, ch) => {
    c.clearRect(0, 0, cw, ch);
    c.fillStyle = 'rgba(0,0,0,0)'; c.fillRect(0, 0, cw, ch);
    c.strokeStyle = color; c.lineWidth = 7; c.strokeRect(10, 10, cw - 20, ch - 20);
    c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '800 96px Vazirmatn, Tahoma, sans-serif';
    c.fillText(text, cw / 2, ch / 2 + 4);
  });
  tex.transparent = true;
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const p = add(g, new THREE.PlaneGeometry(w, h), m, pos, rot);
  p.castShadow = false; p.receiveShadow = false;
  return p;
}

function baseMats() {
  return {
    collar: mat(0x4f5654, { metalness: 0.68, roughness: 0.52 }),
    hornMetal: mat(0x4b5658, { metalness: 0.62, roughness: 0.48 }),
    hornRubber: mat(0x1d2426, { metalness: 0.18, roughness: 0.74 }),
    chain: mat(0x5c5a55, { metalness: 0.78, roughness: 0.52 }),
    sinker: mat(0x4c4e4a, { metalness: 0.35, roughness: 0.78 }),
  };
}

/* ============================================================
   YM-III — مین انفجاری ضدتانک دایره‌ای
   ============================================================ */
export function buildYM3() {
  const g = new THREE.Group();
  const bodyMat = mat(0x555c3d, { metalness: 0.06, roughness: 0.74 });
  const bodyDark = mat(0x373d2b, { metalness: 0.08, roughness: 0.72 });
  const plateMat = mat(0x6a4c37, { metalness: 0.08, roughness: 0.68 });
  const rubber = mat(0x252825, { metalness: 0.05, roughness: 0.86 });
  const metal = mat(0x7b7f7a, { metalness: 0.65, roughness: 0.46 });

  // بدنهٔ اصلی (قطر ۰٫۲۷ و ارتفاع ۰٫۱۱۰ متر)
  g.add(add(g, latheGeo([
    [0.0002, -0.055], [0.118, -0.055], [0.132, -0.045], [0.137, -0.025],
    [0.137, 0.022], [0.132, 0.04], [0.118, 0.05], [0.108, 0.054], [0.0002, 0.054],
  ], 44), bodyMat));
  // رینگ‌های لبه و دنده‌های محیطی
  g.add(add(g, latheGeo([[0.134, -0.029], [0.14, -0.022], [0.14, -0.006], [0.134, 0.0]], 44), bodyDark));
  g.add(add(g, latheGeo([[0.134, 0.004], [0.14, 0.011], [0.14, 0.027], [0.134, 0.034]], 44), bodyDark));
  // دنده‌های عمودی دور بدنه (کمک به گرفتن و استحکام)
  for (let i = 0; i < 20; i++) {
    const a = i * TAU / 20;
    const m = box(g, bodyDark, 0.012, 0.04, 0.018, [Math.cos(a) * 0.137, -0.004, Math.sin(a) * 0.137], [0, -a + Math.PI / 2, 0]);
    m.castShadow = true;
  }
  // صفحهٔ فشار بالا با آج و فیوز مرکزی
  g.add(add(g, latheGeo([
    [0.0002, 0.05], [0.1, 0.05], [0.105, 0.054], [0.105, 0.062], [0.095, 0.068], [0.0002, 0.068],
  ], 44), plateMat));
  for (const r of [0, 1, 2]) {
    const a = r * Math.PI / 3;
    const z = Math.abs(Math.cos(a)) * 0.075;
    box(g, bodyDark, 0.018, 0.012, 0.16, [0, 0.068, 0], [0, a, 0]);
  }
  // فیوز مرکزی و درپوش
  g.add(add(g, latheGeo([
    [0.0002, 0.058], [0.04, 0.058], [0.042, 0.066], [0.04, 0.082], [0.030, 0.09], [0.0002, 0.092],
  ], 32), metal));
  box(g, MAT.dark, 0.035, 0.008, 0.012, [0, 0.093, 0], [0, 0.6, 0]);
  add(g, new THREE.CylinderGeometry(0.016, 0.016, 0.006, 20), MAT.hole, [0, 0.095, 0]);
  // پلاک مشخصات و نشان
  plate(g, 'YM-III', 0.075, 0.028, [0, 0.071, -0.058], [-Math.PI / 2, 0, 0]);
  // دستگیرهٔ حمل
  const hg = add(g, new THREE.TorusGeometry(0.032, 0.007, 8, 18, Math.PI), rubber, [0.139, -0.002, 0], [0, 0, -Math.PI / 2]);
  hg.scale.set(1, 1, 1.1);
  // چهار پایهٔ کوتاه زیر بدنه
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    cyl(g, rubber, 0.024, 0.028, 0.008, [Math.cos(a) * 0.09, -0.059, Math.sin(a) * 0.09], [0, 0, 0], 16);
  }
  // حلقهٔ لاستیکی زیر لبه
  add(g, new THREE.TorusGeometry(0.119, 0.007, 8, 40), rubber, [0, -0.056, 0], [Math.PI / 2, 0, 0]);
  // نوار زرد شناسایی
  add(g, new THREE.TorusGeometry(0.1385, 0.0035, 6, 40), mat(0xc2a13c, { roughness: 0.6 }), [0, 0.017, 0], [Math.PI / 2, 0, 0]);
  return g;
}

/* ============================================================
   مهام-۱ — مین لنگرانداز تماسی
   ============================================================ */
export function buildMaham1() {
  const g = new THREE.Group();
  const M = baseMats();
  const hull = mat(0x3e4a40, { metalness: 0.42, roughness: 0.55 });
  const hullDark = mat(0x2d3632, { metalness: 0.46, roughness: 0.52 });
  const rust = mat(0x66503c, { metalness: 0.55, roughness: 0.62 });

  // بدنهٔ شناور: تقریباً کروی-استوانه‌ای
  g.add(add(g, latheGeo([
    [0.0002, -0.48], [0.18, -0.48], [0.27, -0.43], [0.33, -0.32], [0.355, -0.16],
    [0.355, 0.12], [0.32, 0.29], [0.24, 0.39], [0.13, 0.435], [0.0002, 0.445],
  ], 40), hull));
  // نیمهٔ پایین و نوارهای جوش
  g.add(add(g, latheGeo([
    [0.0002, -0.487], [0.18, -0.487], [0.274, -0.436], [0.336, -0.322], [0.36, -0.17], [0.36, -0.115],
  ], 40), rust));
  add(g, new THREE.TorusGeometry(0.359, 0.014, 8, 40), MAT.steelDark, [0, -0.105, 0], [Math.PI / 2, 0, 0]);
  add(g, new THREE.TorusGeometry(0.34, 0.011, 8, 40), hullDark, [0, 0.235, 0], [Math.PI / 2, 0, 0]);
  add(g, new THREE.TorusGeometry(0.296, 0.011, 8, 40), hullDark, [0, 0.35, 0], [Math.PI / 2, 0, 0]);
  // رینگ زرد شناسایی
  add(g, new THREE.TorusGeometry(0.359, 0.012, 6, 40), mat(0xb79836, { metalness: 0.3, roughness: 0.56 }), [0, 0.02, 0], [Math.PI / 2, 0, 0]);
  // شاخک‌های تماسی: یکی در بالا + شش شاخک اطراف کلاهک
  const center = new THREE.Vector3(0, 0.0, 0);
  horn(g, new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0.425, 0), 0.22, 0.06, M);
  for (let i = 0; i < 6; i++) {
    const az = i * TAU / 6 + 0.32;
    const d = radialDir(az, 0.52);
    // نقطهٔ شروع روی سطح بدنه (شعاع تقریبی ۰٫۳۵)
    const base = d.clone().multiplyScalar(0.33);
    horn(g, d, base, 0.245, 0.062, M);
  }
  for (let i = 0; i < 3; i++) {
    const az = i * TAU / 3 + 0.9;
    const d = radialDir(az, -0.06);
    horn(g, d, d.clone().multiplyScalar(0.35), 0.2, 0.052, M);
  }
  // حلقه‌ها و پلاک
  plate(g, 'MAHAM-1', 0.2, 0.075, [-0.356, -0.03, 0.0], [0, -Math.PI / 2, 0]);
  // اتصال مهار و زنجیر + وزنه
  box(g, MAT.steelDark, 0.14, 0.1, 0.12, [0, -0.51, 0]);
  mooring(g, -0.51, M, { links: 6, sinkerR: 0.19, sinkerH: 0.12 });
  return g;
}

/* ============================================================
   مهام-۲ — مین کف‌نشین تأثیری
   ============================================================ */
export function buildMaham2() {
  const g = new THREE.Group();
  const body = mat(0x3c4844, { metalness: 0.48, roughness: 0.55 });
  const dome = mat(0x2e3836, { metalness: 0.5, roughness: 0.52 });
  const band = mat(0x4b5751, { metalness: 0.52, roughness: 0.5 });
  const rust = mat(0x615140, { metalness: 0.45, roughness: 0.68 });
  const steel = mat(0x6d7477, { metalness: 0.78, roughness: 0.48 });
  const yellow = mat(0xb49637, { metalness: 0.3, roughness: 0.55 });
  const lens = MAT.lens;

  // بدنهٔ کپسولی افقی در راستای Z (طول ≈۲٫۳ متر، قطر ۱٫۲ متر)
  const bodyMesh = add(g, latheGeo([
    [0.0002, -1.16], [0.16, -1.145], [0.3, -1.085], [0.42, -0.98], [0.52, -0.82],
    [0.58, -0.62], [0.6, -0.4], [0.6, 0.0], [0.6, 0.4], [0.58, 0.62],
    [0.52, 0.82], [0.42, 0.98], [0.3, 1.085], [0.16, 1.145], [0.0002, 1.16],
  ], 44), body);
  bodyMesh.rotation.x = Math.PI / 2;
  // کلاهک‌های انتهایی
  for (const s of [-1, 1]) {
    const cap = add(g, latheGeo([
      [0.0002, -0.2], [0.16, -0.18], [0.3, -0.11], [0.405, 0.0], [0.405, 0.07],
    ], 40), dome);
    cap.rotation.x = s * Math.PI / 2;
    cap.position.z = s * 1.085;
    // پیچ‌های محیطی دور فلنج
    for (let i = 0; i < 16; i++) {
      const a = i * TAU / 16;
      cyl(g, steel, 0.032, 0.032, 0.045, [Math.cos(a) * 0.5, Math.sin(a) * 0.5, s * 0.955], [Math.PI / 2, 0, 0], 10);
    }
    // حلقهٔ فلنج
    add(g, new THREE.TorusGeometry(0.548, 0.032, 10, 44), band, [0, 0, s * 0.93], [0, 0, 0]);
    // سنسور/ترانسدیوسر مرکزی
    add(g, new THREE.CylinderGeometry(0.13, 0.13, 0.056, 26), steel, [0, 0, s * 1.235], [Math.PI / 2, 0, 0]);
    add(g, new THREE.CylinderGeometry(0.085, 0.085, 0.02, 24), lens, [0, 0, s * 1.265], [Math.PI / 2, 0, 0]);
    add(g, new THREE.TorusGeometry(0.13, 0.016, 8, 26), band, [0, 0, s * 1.262], [0, 0, 0]);
    // سه سنسور کوچک‌تر اطراف
    for (let i = 0; i < 3; i++) {
      const a = i * TAU / 3 + 0.5;
      const x = Math.cos(a) * 0.235, y = Math.sin(a) * 0.235;
      add(g, new THREE.CylinderGeometry(0.055, 0.055, 0.06, 18), steel, [x, y, s * 1.105], [Math.PI / 2, 0, 0]);
      add(g, new THREE.CylinderGeometry(0.034, 0.034, 0.018, 16), lens, [x, y, s * 1.135], [Math.PI / 2, 0, 0]);
    }
  }
  // نوارهای جوش/مهار دور بدنه
  for (const z of [-0.6, 0.0, 0.6]) {
    add(g, new THREE.TorusGeometry(0.605, 0.022, 10, 46), band, [0, 0, z], [0, 0, 0]);
  }
  add(g, new THREE.TorusGeometry(0.604, 0.028, 8, 46), yellow, [0, 0, -0.22], [0, 0, 0]);
  // نوار زنگ‌زدگی روی بخش پایین
  const rustArc = add(g, new THREE.TorusGeometry(0.601, 0.06, 8, 22, Math.PI), rust, [0, 0, 0.3], [0, 0, -Math.PI / 2]);
  rustArc.scale.set(1, 1, 0.16);
  // پدهای بلندکردن روی بالا
  for (const z of [-0.42, 0.42]) {
    box(g, band, 0.22, 0.08, 0.14, [0, 0.61, z]);
    add(g, new THREE.TorusGeometry(0.075, 0.028, 8, 18), steel, [0, 0.675, z], [0, Math.PI / 2, 0]);
  }
  // شکاف‌های سنسور/پورت روی پهلو (سمت دوربین)
  for (const z of [-0.25, 0.25]) {
    add(g, new THREE.CylinderGeometry(0.09, 0.09, 0.03, 22), steel, [-0.59, 0.1, z], [0, 0, Math.PI / 2]);
    add(g, new THREE.CylinderGeometry(0.058, 0.058, 0.018, 20), lens, [-0.61, 0.1, z], [0, 0, Math.PI / 2]);
  }
  plate(g, 'MAHAM-2', 0.26, 0.1, [-0.603, -0.2, 0.36], [0, -Math.PI / 2, 0], '#d8d2ad');
  // کابل اتصال و کانکتور در یک سر
  cyl(g, MAT.dark, 0.05, 0.06, 0.14, [0.29, -0.25, 1.19], [Math.PI / 2, 0, 0], 14);
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.29, -0.25, 1.25), new THREE.Vector3(0.35, -0.45, 1.42),
    new THREE.Vector3(0.17, -0.55, 1.55), new THREE.Vector3(-0.14, -0.48, 1.62),
  ]);
  add(g, new THREE.TubeGeometry(cableCurve, 28, 0.03, 10, false), MAT.black);
  // سورتمه/پایه‌های کف دریا
  for (const z of [-0.55, 0.55]) {
    box(g, band, 1.18, 0.16, 0.2, [0, -0.65, z]);
    box(g, band, 0.2, 0.3, 0.28, [0, -0.5, z]);
    for (const x of [-0.48, 0.48]) {
      box(g, rust, 0.12, 0.09, 0.7, [x, -0.745, z], [0, 0, 0]);
    }
  }
  return g;
}

/* ============================================================
   مهام-۳ — مین لنگرانداز صوتی
   ============================================================ */
export function buildMaham3() {
  const g = new THREE.Group();
  const M = baseMats();
  const hull = mat(0x3b4952, { metalness: 0.46, roughness: 0.52 });
  const dome = mat(0x52616a, { metalness: 0.42, roughness: 0.5 });
  const lower = mat(0x323d42, { metalness: 0.46, roughness: 0.55 });
  const steel = mat(0x778186, { metalness: 0.78, roughness: 0.42 });
  const rust = mat(0x65523d, { metalness: 0.48, roughness: 0.64 });
  const yellow = mat(0xb79837, { metalness: 0.3, roughness: 0.55 });
  const lens = MAT.lens;

  // بدنهٔ استوانه‌ای با دو سر گنبدی (قطر ۰٫۸ متر، طول ۱٫۳۲۴ متر)
  g.add(add(g, latheGeo([
    [0.0002, -0.66], [0.2, -0.652], [0.31, -0.61], [0.38, -0.52], [0.4, -0.4],
    [0.4, 0.4], [0.38, 0.52], [0.31, 0.61], [0.2, 0.652], [0.0002, 0.66],
  ], 44), hull));
  // کلاهک بالا و پایین
  g.add(add(g, latheGeo([
    [0.0002, 0.43], [0.39, 0.43], [0.402, 0.47], [0.39, 0.555], [0.32, 0.625], [0.2, 0.66], [0.0002, 0.668],
  ], 44), dome));
  g.add(add(g, latheGeo([
    [0.0002, -0.668], [0.2, -0.66], [0.32, -0.625], [0.385, -0.555], [0.385, -0.45],
  ], 44), lower));
  // حلقه‌های تقویت و نوار شناسایی
  for (const y of [-0.48, -0.12, 0.18, 0.45]) {
    add(g, new THREE.TorusGeometry(y > 0.44 ? 0.392 : 0.404, 0.019, 10, 46), steel, [0, y, 0], [Math.PI / 2, 0, 0]);
  }
  add(g, new THREE.TorusGeometry(0.405, 0.024, 8, 46), yellow, [0, 0.03, 0], [Math.PI / 2, 0, 0]);
  add(g, new THREE.TorusGeometry(0.403, 0.018, 8, 46), rust, [0, -0.3, 0], [Math.PI / 2, 0, 0]);
  // پنجره‌های صوتی بزرگ روی بدنه (۳ جهت)
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + i * TAU / 3;
    const nx = Math.cos(a), nz = Math.sin(a);
    const port = add(g, new THREE.BoxGeometry(0.26, 0.27, 0.045), steel, [nx * 0.386, -0.2, nz * 0.386], [0, -a + Math.PI / 2, 0]);
    port.castShadow = true;
    add(g, new THREE.BoxGeometry(0.205, 0.21, 0.03), lens, [nx * 0.407, -0.2, nz * 0.407], [0, -a + Math.PI / 2, 0]);
    // رگه‌های محافظ
    for (const dy of [-0.07, 0, 0.07]) {
      box(g, steel, 0.225, 0.018, 0.03, [nx * 0.418, -0.2 + dy, nz * 0.418], [0, -a + Math.PI / 2, 0]);
    }
    const pr = add(g, new THREE.TorusGeometry(0.135, 0.016, 8, 28), steel, [nx * 0.41, -0.2, nz * 0.41]);
    pr.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(nx, 0, nz));
  }
  // آرایهٔ صوتی بالای کلاهک (چند حسگر دایره‌ای)
  add(g, new THREE.CylinderGeometry(0.11, 0.13, 0.05, 24), steel, [0, 0.685, 0]);
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5;
    add(g, new THREE.CylinderGeometry(0.045, 0.045, 0.035, 16), lens, [Math.cos(a) * 0.22, 0.655, Math.sin(a) * 0.22]);
    add(g, new THREE.TorusGeometry(0.048, 0.012, 6, 18), steel, [Math.cos(a) * 0.22, 0.66, Math.sin(a) * 0.22], [Math.PI / 2, 0, 0]);
  }
  // گوی/چشمک‌های ریز روی کلاهک
  for (let i = 0; i < 10; i++) {
    const a = i * TAU / 10;
    cyl(g, steel, 0.018, 0.02, 0.04, [Math.cos(a) * 0.34, 0.625, Math.sin(a) * 0.34], [0, 0, 0], 10);
  }
  // چشمی‌های بلندکردن
  for (const s of [-1, 1]) {
    add(g, new THREE.TorusGeometry(0.06, 0.022, 8, 18), steel, [s * 0.3, 0.55, 0], [0, 0, 0]);
  }
  // پلاک و پرچم
  plate(g, 'MAHAM-3', 0.25, 0.095, [-0.403, 0.255, 0], [0, -Math.PI / 2, 0]);
  decalFlag(g, 0.19, 0.127, 0.404, 0.29, 0, 'right');
  // اتصال مهار، زنجیر و وزنه
  box(g, steel, 0.16, 0.1, 0.12, [0, -0.71, 0]);
  mooring(g, -0.71, M, { links: 5, sinkerR: 0.25, sinkerH: 0.14 });
  return g;
}

/* ============================================================
   صدف-۰۲ — مین لنگرانداز تماسی کلاسیک
   ============================================================ */
export function buildSadaf2() {
  const g = new THREE.Group();
  const M = baseMats();
  const hull = mat(0x46503f, { metalness: 0.42, roughness: 0.58 });
  const lower = mat(0x5a4738, { metalness: 0.48, roughness: 0.6 });
  const band = mat(0x2e3732, { metalness: 0.48, roughness: 0.52 });
  const steel = mat(0x6d7678, { metalness: 0.76, roughness: 0.46 });
  const yellow = mat(0xb79636, { metalness: 0.3, roughness: 0.56 });

  // بدنهٔ کلاسیک مین تماسی (قطر ≈۰٫۸ متر)
  g.add(add(g, latheGeo([
    [0.0002, -0.36], [0.21, -0.355], [0.32, -0.29], [0.385, -0.17], [0.4, -0.02],
    [0.4, 0.14], [0.365, 0.28], [0.29, 0.39], [0.17, 0.45], [0.0002, 0.465],
  ], 42), hull));
  g.add(add(g, latheGeo([
    [0.0002, -0.372], [0.21, -0.366], [0.326, -0.3], [0.39, -0.18], [0.403, -0.04], [0.402, 0.0],
  ], 42), lower));
  // حلقه‌های فلزی و نوار زرد
  add(g, new THREE.TorusGeometry(0.404, 0.024, 10, 44), steel, [0, 0.015, 0], [Math.PI / 2, 0, 0]);
  add(g, new THREE.TorusGeometry(0.403, 0.022, 8, 44), yellow, [0, -0.06, 0], [Math.PI / 2, 0, 0]);
  add(g, new THREE.TorusGeometry(0.386, 0.015, 8, 44), band, [0, 0.17, 0], [Math.PI / 2, 0, 0]);
  add(g, new THREE.TorusGeometry(0.33, 0.015, 8, 42), band, [0, 0.34, 0], [Math.PI / 2, 0, 0]);
  // شاخک‌های تماسی متعدد: بالا + شش حلقهٔ بالایی + سه حلقهٔ پایینی
  horn(g, new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0.445, 0), 0.22, 0.06, M);
  for (let i = 0; i < 6; i++) {
    const az = i * TAU / 6 + 0.18;
    const d = radialDir(az, 0.42);
    horn(g, d, d.clone().multiplyScalar(0.355), 0.25, 0.064, M);
  }
  for (let i = 0; i < 3; i++) {
    const az = i * TAU / 3 + 0.72;
    const d = radialDir(az, -0.1);
    horn(g, d, d.clone().multiplyScalar(0.385), 0.21, 0.054, M);
  }
  // حلقهٔ لاستیکی/فلزی اطراف بدنه
  add(g, new THREE.TorusGeometry(0.398, 0.012, 6, 40), MAT.black, [0, -0.18, 0], [Math.PI / 2, 0, 0]);
  plate(g, 'SADAF-02', 0.21, 0.08, [-0.404, -0.13, 0], [0, -Math.PI / 2, 0], '#e4dbb8');
  // زنجیر مهار و وزنه
  box(g, steel, 0.14, 0.1, 0.12, [0, -0.395, 0]);
  mooring(g, -0.395, M, { links: 6, sinkerR: 0.2, sinkerH: 0.13 });
  return g;
}
