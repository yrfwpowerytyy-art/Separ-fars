// ابزارهای مشترک ساخت مدل‌های سه‌بعدی زرادخانه — هندسه‌های خمیده، بال، باله، بافت و مواد
import * as THREE from '../vendor/three.module.min.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

export { THREE };
export const TAU = Math.PI * 2;

export function rng(seed = 1) {
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------
   کش مواد: موادی با همان رنگ/فلزیت/زبری بین همهٔ مدل‌ها و بخش‌های یک مدل
   یک‌بار ساخته می‌شوند. سود: کاهش تعداد شیدرها/برنامه‌های GPU و امکان
   ادغام مش‌ها در چند Draw Call.
   ------------------------------------------------------------------ */
const _matCache = new Map();
const _dsCache = new WeakMap();
const _dsSet = new Set();
export function mat(color, o = {}) {
  const metalness = o.metalness ?? 0.35, roughness = o.roughness ?? 0.5;
  const env = o.env ?? 1.0, side = o.side ?? THREE.FrontSide;
  const emissive = o.emissive ?? 0x000000, ei = o.ei ?? 1;
  const transparent = !!o.transparent, opacity = o.opacity ?? 1;
  const key = `${color}|${metalness}|${roughness}|${env}|${side}|${emissive}|${ei}|${transparent ? 1 : 0}|${opacity}`;
  let m = _matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color, metalness, roughness, envMapIntensity: env, side, emissive, emissiveIntensity: ei,
      transparent, opacity,
    });
    _matCache.set(key, m);
  }
  return m;
}
/** نسخهٔ دوطرفهٔ کش‌شدهٔ یک ماده (برای بال‌ها/پرده‌ها بدون clone تکراری) */
export function doubleSided(material) {
  if (!material) return material;
  if (material.side === THREE.DoubleSide) return material;
  let m = _dsCache.get(material);
  if (!m) {
    m = material.clone();
    m.side = THREE.DoubleSide;
    m.needsUpdate = true;
    _dsCache.set(material, m);
    _dsSet.add(m);
  }
  return m;
}
/** آیا این ماده در کش مشترک ابزارهاست؟ (در آزادسازی مدل نباید dispose شود) */
export function isSharedMaterial(m) {
  if (!m) return false;
  if (m === MAT.glass || m === MAT.goldGlass || m === MAT.lens || m === _flagMat) return true;
  for (const shared of _matCache.values()) if (shared === m) return true;
  if (_dsSet.has(m)) return true;
  for (const shared of _navMats.values()) if (shared === m) return true;
  return false;
}

export const MAT = {
  dark: mat(0x1c211e, { metalness: 0.55, roughness: 0.5 }),
  black: mat(0x0b0d0c, { metalness: 0.2, roughness: 0.72 }),
  steel: mat(0xa5a9a2, { metalness: 0.9, roughness: 0.28 }),
  steelDark: mat(0x565a54, { metalness: 0.85, roughness: 0.36 }),
  titanium: mat(0x8a8780, { metalness: 0.8, roughness: 0.42 }),
  tire: mat(0x111312, { metalness: 0.02, roughness: 0.93 }),
  hub: mat(0x8f938c, { metalness: 0.75, roughness: 0.4 }),
  glass: new THREE.MeshPhysicalMaterial({
    color: 0x2b3a34, metalness: 0.18, roughness: 0.06, transparent: true, opacity: 0.46,
    clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.5, depthWrite: false, side: THREE.DoubleSide,
  }),
  goldGlass: new THREE.MeshPhysicalMaterial({
    color: 0x8d7546, metalness: 0.55, roughness: 0.08, transparent: true, opacity: 0.62,
    clearcoat: 1, envMapIntensity: 1.5, depthWrite: false, side: THREE.DoubleSide,
  }),
  lens: new THREE.MeshPhysicalMaterial({
    color: 0x1f2622, metalness: 0.6, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.7,
  }),
  wire: mat(0x4d504b, { metalness: 0.75, roughness: 0.45 }),
  hole: mat(0x050706, { metalness: 0.25, roughness: 0.82 }),
};

export function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = o.aniso ?? 8;
  if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(o.repeat[0], o.repeat[1]); }
  t.needsUpdate = true;
  return t;
}

let _flagTex = null;
export function flagTex() {
  if (_flagTex) return _flagTex;
  _flagTex = canvasTex(180, 120, (g, w, h) => {
    g.fillStyle = '#1f9a55'; g.fillRect(0, 0, w, h / 3);
    g.fillStyle = '#f4f4ef'; g.fillRect(0, h / 3, w, h / 3);
    g.fillStyle = '#d52b38'; g.fillRect(0, 2 * h / 3, w, h / 3);
    // نشان ساده‌شدهٔ وسط پرچم
    g.strokeStyle = '#c8202e'; g.lineWidth = 4; g.beginPath(); g.arc(w / 2, h / 2, 13, 0, TAU); g.stroke();
    g.fillStyle = '#c8202e';
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      g.beginPath(); g.ellipse(w / 2 + Math.cos(a) * 7, h / 2 + Math.sin(a) * 7, 4.5, 2.2, a, 0, TAU); g.fill();
    }
    g.beginPath(); g.arc(w / 2, h / 2, 3, 0, TAU); g.fill();
    g.fillStyle = 'rgba(200,32,46,.55)';
    for (let x = 2; x < w - 1; x += 5) {
      if (Math.abs(x - w / 2) > 26) { g.fillRect(x, h / 3 + 3, 2, 1); g.fillRect(x, 2 * h / 3 - 4, 2, 1); }
    }
  });
  return _flagTex;
}

let _roundelTex = null;
export function roundelTex() {
  if (_roundelTex) return _roundelTex;
  _roundelTex = canvasTex(128, 128, (g, w) => {
    const c = w / 2;
    g.fillStyle = '#1f9a55'; g.beginPath(); g.arc(c, c, 60, 0, TAU); g.fill();
    g.fillStyle = '#f2f1e8'; g.beginPath(); g.arc(c, c, 39, 0, TAU); g.fill();
    g.fillStyle = '#d52b38'; g.beginPath(); g.arc(c, c, 19, 0, TAU); g.fill();
  });
  return _roundelTex;
}

export function add(group, geo, material, pos, rot, scale) {
  const m = new THREE.Mesh(geo, material);
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) { if (typeof scale === 'number') m.scale.setScalar(scale); else m.scale.set(scale[0], scale[1], scale[2]); }
  m.castShadow = true; m.receiveShadow = true;
  group.add(m);
  return m;
}

export function box(group, material, w, h, d, pos, rot) {
  return add(group, new THREE.BoxGeometry(w, h, d), material, pos, rot);
}
export function cyl(group, material, rt, rb, h, pos, rot, seg = 22) {
  return add(group, new THREE.CylinderGeometry(rt, rb, h, seg), material, pos, rot);
}

/** پوستهٔ چرخشی حول محور Y؛ پروفیل [[شعاع، ارتفاع], ...] */
export function latheGeo(profile, seg = 32) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0002, r), y));
  return new THREE.LatheGeometry(pts, seg);
}
export function lathe(group, profile, material, pos, rot, seg = 32) {
  return add(group, latheGeo(profile, seg), material, pos, rot);
}

/** بدنهٔ دوکی/جعبه‌گرد با مقطع‌های متغیر در راستای Z (سکشن‌ها: {z,rx,ry,y,x,p}) */
export function loft(sections, material, seg = 32) {
  const n = sections.length, ring = seg + 1;
  const pos = [], idx = [];
  for (const s of sections) {
    const rx = s.rx, ry = s.ry ?? s.rx, cy = s.y ?? 0, cx = s.x ?? 0, p = s.p ?? 2.2;
    const e = 2 / p;
    for (let j = 0; j < ring; j++) {
      const a = (j / seg) * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      const X = Math.sign(ca) * Math.pow(Math.abs(ca), e) * rx;
      const Y = Math.sign(sa) * Math.pow(Math.abs(sa), e) * ry;
      pos.push(cx + X, cy + Y, s.z);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * ring + j, d = i * ring + j + 1, c = (i + 1) * ring + j + 1, b = (i + 1) * ring + j;
      idx.push(a, d, c, a, c, b);
    }
  }
  // درپوش‌ها
  const c0 = pos.length / 3; pos.push(sections[0].x ?? 0, sections[0].y ?? 0, sections[0].z);
  for (let j = 0; j < seg; j++) idx.push(c0, j + 1, j);
  const c1 = pos.length / 3; const last = (n - 1) * ring; const ls = sections[n - 1];
  pos.push(ls.x ?? 0, ls.y ?? 0, ls.z);
  for (let j = 0; j < seg; j++) idx.push(c1, last + j, last + j + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}

/** بال/باله با مقطع ایرفویل؛ هر ایستگاه: {le:[x,y,z], te:[x,y,z], t} */
export function panel(stations, material, o = {}) {
  const seg = o.seg ?? 8, n = stations.length;
  const materialDS = doubleSided(material);
  const top = [], bot = [], idxTop = [], idxBot = [];
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3(), nrm = new THREE.Vector3();
  const lerp = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  for (let i = 0; i < n; i++) {
    const s = stations[i];
    const le = new THREE.Vector3(...s.le), te = new THREE.Vector3(...s.te);
    const chord = tmpC.copy(te).sub(le);
    const next = stations[Math.min(n - 1, i + 1)], prev = stations[Math.max(0, i - 1)];
    const span = tmpA.set(...next.le).sub(new THREE.Vector3(...prev.le));
    if (span.lengthSq() < 1e-8) span.set(1, 0, 0);
    nrm.copy(span).cross(chord).normalize();
    const thick = s.t ?? o.t ?? 0.1;
    const camber = (o.camber ?? 0) * chord.length();
    for (let j = 0; j <= seg; j++) {
      const u = j / seg;
      const shape = 10 * (0.2969 * Math.sqrt(u) - 0.1260 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
      const h = Math.max(0, 0.5 * thick * shape);
      const cm = camber * 4 * u * (1 - u);
      const p = lerp(s.le, s.te, u);
      top.push(p[0] + nrm.x * (cm + h), p[1] + nrm.y * (cm + h), p[2] + nrm.z * (cm + h));
      bot.push(p[0] + nrm.x * (cm - h), p[1] + nrm.y * (cm - h), p[2] + nrm.z * (cm - h));
    }
  }
  const rw = seg + 1;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * rw + j, b = (i + 1) * rw + j, c = (i + 1) * rw + j + 1, d = i * rw + j + 1;
      idxTop.push(a, b, c, a, c, d);
      idxBot.push(a, c, b, a, d, c);
    }
  }
  const pos = top.concat(bot), off = top.length / 3, idx = idxTop.concat(idxBot.map((k) => k + off));
  // بستن ریشه و نوک بال
  for (const i of [0, n - 1]) {
    for (let j = 0; j < seg; j++) {
      const t1 = i * rw + j, t2 = i * rw + j + 1, b1 = off + t1, b2 = off + t2;
      idx.push(t1, b1, t2, t2, b1, b2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, materialDS);
}

/** بال دوسویه از ایستگاه‌های سمت راست (x>0)؛ برگردان آینه‌ای برای سمت چپ */
export function mirrorPanel(group, stations, material, o = {}) {
  const addPanel = (sign) => {
    const st = stations.map((s) => ({
      le: [s.le[0] * sign, s.le[1], s.le[2]], te: [s.te[0] * sign, s.te[1], s.te[2]], t: s.t,
    }));
    const m = panel(st, material, o);
    group.add(m);
    return m;
  };
  addPanel(1); addPanel(-1);
}

let _flagMat = null;
export function decalFlag(group, w, h, x, y, z, face) {
  const geo = new THREE.PlaneGeometry(w, h);
  if (!_flagMat) {
    _flagMat = new THREE.MeshStandardMaterial({ map: flagTex(), roughness: 0.6, metalness: 0.1, envMapIntensity: 0.8 });
    _flagMat.name = 'flag-decal';
  }
  const p = add(group, geo, _flagMat, [x, y, z], [0, face === 'left' ? -Math.PI / 2 : Math.PI / 2, 0]);
  p.castShadow = false;
  return p;
}

/** چرخ فرود */
export function wheel(group, r, width, x, y, z) {
  cyl(group, MAT.tire, r, r, width, [x, y, z], [0, 0, Math.PI / 2], 24);
  cyl(group, MAT.hub, r * 0.48, r * 0.48, width + 0.012, [x, y, z], [0, 0, Math.PI / 2], 18);
}
export function gearLeg(group, top, bottom, r = 0.055) {
  const a = new THREE.Vector3(...top), b = new THREE.Vector3(...bottom);
  const len = a.distanceTo(b);
  const m = add(group, new THREE.CylinderGeometry(r, r, len, 12), MAT.steel);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

/** موشک سادهٔ نصب‌شده روی جنگنده (دماغه رو به +Z) */
export function rocketMesh(o = {}) {
  const g = new THREE.Group();
  const len = o.len ?? 2.8, r = o.r ?? 0.09;
  const bodyMat = mat(o.color ?? 0xe4e3dc, { metalness: 0.25, roughness: 0.52 });
  const noseMat = mat(o.noseColor ?? 0x2b302c, { metalness: 0.4, roughness: 0.4 });
  const noseLen = o.noseLen ?? len * 0.17, tail = o.tailLen ?? len * 0.08;
  const section = o.mid ?? Math.max(0.1, len * 0.025), y = o.y ?? 0, x = o.x ?? 0, z0 = o.z ?? 0;
  const body = loft([
    { z: -len / 2, rx: r * 0.84, ry: r * 0.84 },
    { z: -len / 2 + tail, rx: r, ry: r },
    { z: -len / 2 + tail + 0.02, rx: r, ry: r },
    { z: len / 2 - noseLen, rx: r, ry: r },
    { z: len / 2 - noseLen * 0.65, rx: r * 0.97, ry: r * 0.97 },
    { z: len / 2 - noseLen * 0.3, rx: r * 0.7, ry: r * 0.7 },
    { z: len / 2 - noseLen * 0.07, rx: r * 0.26, ry: r * 0.26 },
    { z: len / 2, rx: 0.004, ry: 0.004 },
  ], bodyMat, 16);
  g.add(body);
  const noseBand = loft([
    { z: len / 2 - noseLen, rx: r + 0.005, ry: r + 0.005 },
    { z: len / 2 - noseLen * 0.86, rx: r * 1.03, ry: r * 1.04 },
    { z: len / 2 - noseLen, rx: r + 0.004, ry: r + 0.004 },
  ], noseMat, 16);
  g.add(noseBand);
  if (o.band) {
    const band = add(g, new THREE.CylinderGeometry(r + 0.006, r + 0.006, 0.09, 16), mat(o.band, { roughness: 0.5 }), [0, 0, len * 0.22], [Math.PI / 2, 0, 0]);
    band.castShadow = false;
  }
  // بالک‌های دم (X شکل)
  const finSpan = o.finSpan ?? r * 3.6, finChord = o.finChord ?? len * 0.16;
  if (finSpan > 0) {
    const fm = mat(o.finColor ?? o.color ?? 0xd7d6cf, { metalness: 0.3, roughness: 0.5 });
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + k * Math.PI / 2;
      const fin = box(g, fm, finSpan, 0.018, finChord, [Math.cos(a) * finSpan * 0.48, Math.sin(a) * finSpan * 0.48, -len / 2 + tail + finChord * 0.45], [0, 0, a]);
      fin.scale.z = 1;
    }
  }
  if (o.canards) {
    const cs = o.canardSpan ?? r * 2.3, cc = o.canardChord ?? len * 0.07;
    const cm = mat(o.finColor ?? o.color ?? 0xd7d6cf, { metalness: 0.3, roughness: 0.5 });
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2;
      box(g, cm, cs, 0.014, cc, [Math.cos(a) * cs * 0.48, Math.sin(a) * cs * 0.48, len / 2 - noseLen * 0.44 - cc * 0.4], [0, 0, a]);
    }
  }
  // نازل
  const noz = add(g, new THREE.CylinderGeometry(r * 0.78, r * 0.6, len * 0.045, 16, 1, true), doubleSided(MAT.steelDark), [0, 0, -len / 2 - len * 0.02], [Math.PI / 2, 0, 0]);
  g.position.set(x, y, z0);
  if (o.rot) g.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
  return g;
}

/** نازل موتور جت با باله‌های گلبرگی؛ دهانه رو به -Z */
export function jetNozzle(group, x, y, z, r = 0.52, lid = 1.0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const nozMat = mat(0x77736d, { metalness: 0.9, roughness: 0.36 });
  const darkMat = mat(0x191b1e, { metalness: 0.65, roughness: 0.5 });
  const shell = add(g, latheGeo([
    [r * 1.08, 0.05], [r * 1.02, 0], [r * 0.96, -lid * 0.35], [r * 0.9, -lid * 0.82], [r * 0.84, -lid],
  ], 28), nozMat);
  shell.castShadow = true;
  const inner = add(g, new THREE.CylinderGeometry(r * 0.85, r * 0.62, lid * 1.2, 24, 1, true), doubleSided(darkMat), [0, 0, -lid * 0.46], [Math.PI / 2, 0, 0]);
  const core = add(g, new THREE.ConeGeometry(r * 0.38, lid * 0.9, 20), mat(0x3a3c3b, { metalness: 0.7, roughness: 0.5 }), [0, 0, -lid * 0.62], [Math.PI / 2, 0, 0]);
  core.rotation.x = Math.PI / 2;
  // گلبرگ‌ها
  const petals = 16;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * TAU;
    const p = box(g, nozMat, r * 0.42, 0.035, lid * 0.74, [Math.cos(a) * r * 0.91, Math.sin(a) * r * 0.91, -lid * 0.5], [0, 0, a + Math.PI / 2]);
    p.rotation.z = a + Math.PI / 2;
    p.rotation.y = 0.06;
  }
  const ring = add(g, new THREE.TorusGeometry(r * 1.02, 0.035, 8, 30), nozMat, [0, 0, -lid * 0.68], [0, 0, 0]);
  ring.scale.z = 0.55;
  group.add(g);
  return g;
}

/** پایلون زیر بال */
export function pylon(group, material, x, y, z, len = 1.3, h = 0.22) {
  return box(group, material, 0.12, h, len, [x, y, z], [0, 0, 0]);
}

/** پروب/آنتی‌تن دماغه */
export function pitot(group, x, y, z, len = 0.8, r = 0.022) {
  return cyl(group, MAT.steel, r * 0.4, r, len, [x, y, z + len / 2], [Math.PI / 2, 0, 0], 10);
}

/** حلقهٔ فریم کابین */
export function clearCanopyFrame(group, rx, ry, y, z, t = 0.035) {
  const ring = add(group, new THREE.TorusGeometry(1, t / Math.max(rx, ry), 6, 24), MAT.steelDark, [0, y, z]);
  ring.scale.set(rx, ry, 1);
  return ring;
}
export function helmet(group, x, y, z, color = 0xd9d8cf) {
  add(group, new THREE.SphereGeometry(0.135, 16, 12), mat(color, { metalness: 0.1, roughness: 0.55 }), [x, y, z]);
  add(group, new THREE.BoxGeometry(0.2, 0.07, 0.07), MAT.black, [x, y + 0.01, z + 0.11]);
}
export function seat(group, x, y, z, matSeat = MAT.dark) {
  box(group, matSeat, 0.32, 0.55, 0.12, [x, y, z - 0.15], [-0.14, 0, 0]);
  box(group, matSeat, 0.34, 0.12, 0.34, [x, y - 0.25, z - 0.02]);
  box(group, matSeat, 0.26, 0.2, 0.1, [x, y + 0.27, z - 0.19], [-0.14, 0, 0]);
}
const _navMats = new Map();
// هم‌خوان‌سازی چراغ‌های ناوبری با پالت بازی (سبز نئونی و قرمز تند حذف می‌شوند)
const NAV_COLOR = { 0xff3b30: 0xd07c6c, 0x38e06f: 0xa9be96 };
export function navLights(group, pts) {
  for (const p of pts) {
    const col = NAV_COLOR[p.c] || p.c;
    let nm = _navMats.get(col);
    if (!nm) {
      nm = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.25, roughness: 0.3 });
      nm.name = 'nav-light';
      _navMats.set(col, nm);
    }
    const m = add(group, new THREE.SphereGeometry(p.r || 0.045, 10, 8), nm, [p.x, p.y, p.z]);
    m.castShadow = false;
  }
}
/** بمب/مهمات ساده با بدنهٔ دوکی و بالک */
export function bombMesh(o = {}) {
  const g = new THREE.Group();
  const len = o.len ?? 2.6, r = o.r ?? 0.2;
  const m = mat(o.color ?? 0x5a6450, { metalness: 0.25, roughness: 0.62 });
  g.add(loft([
    { z: -len / 2, rx: r * 0.62, ry: r * 0.62 },
    { z: -len / 2 + len * 0.12, rx: r * 0.92, ry: r * 0.92 },
    { z: -len * 0.12, rx: r, ry: r },
    { z: len * 0.26, rx: r * 0.88, ry: r * 0.88 },
    { z: len * 0.4, rx: r * 0.42, ry: r * 0.42 },
    { z: len / 2, rx: r * 0.12, ry: r * 0.12 },
  ], m, 20));
  if (o.band) {
    add(g, new THREE.CylinderGeometry(r + 0.006, r + 0.006, len * 0.06, 20), mat(o.band, { roughness: 0.5 }), [0, 0, len * 0.04], [Math.PI / 2, 0, 0]);
  }
  if (o.fins !== false) {
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + k * Math.PI / 2;
      box(g, m, r * 2.6, 0.02, len * 0.2, [Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1, -len / 2 + len * 0.12], [0, 0, a]);
    }
  }
  g.position.set(o.x ?? 0, o.y ?? 0, o.z ?? 0);
  return g;
}

/* ------------------------------------------------------------------
   ادغام مش‌های ثابت: هر مدل پس از ساخت از ده‌ها/صدها مش ریز تشکیل شده که
   همگی نسبت به ریشه ثابت‌اند. همهٔ مش‌های هم‌متریال در یک BufferGeometry
   ادغام می‌شوند تا تعداد Draw Call و بارگذاری بافر روی GPU به‌شدت کم شود.
   ------------------------------------------------------------------ */
function _cleanGeometry(src) {
  const pos = src.getAttribute('position');
  if (!pos || !pos.count) return null;
  const g = src.clone();
  // فقط سه صفت لازم برای شیدرهای استاندارد را نگه می‌داریم
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', g.getAttribute('position'));
  let nor = g.getAttribute('normal');
  if (!nor) { g.computeVertexNormals(); nor = g.getAttribute('normal'); }
  out.setAttribute('normal', nor);
  let uv = g.getAttribute('uv');
  if (!uv) uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
  out.setAttribute('uv', uv);
  if (g.index) {
    out.setIndex(g.index.clone());
  } else {
    const n = pos.count;
    const arr = n > 65535 ? new Uint32Array(n) : new Uint16Array(n);
    for (let i = 0; i < n; i++) arr[i] = i;
    out.setIndex(new THREE.BufferAttribute(arr, 1));
  }
  g.dispose();
  return out;
}

function _flipWinding(geo) {
  const idx = geo.index;
  if (!idx) return;
  const a = idx.array;
  for (let i = 0; i + 2 < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
  idx.needsUpdate = true;
}

/**
 * یک ریشهٔ مدل تازه‌ساخته را می‌گیرد و گروهی با حداقل تعداد مش (یکی برای هر
 * ترکیب ماده/سایه/ترتیب رندر) برمی‌گرداند. ماتریس‌های جهانی داخل هندسه پخته می‌شوند.
 */
export function mergeByMaterial(root) {
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh) return;
    const material = o.material;
    if (!material || Array.isArray(material) || !o.geometry || !o.geometry.getAttribute('position')) return;
    if (o.geometry.morphAttributes && Object.keys(o.geometry.morphAttributes).length) return;
    const key = `${material.uuid}|${o.castShadow ? 1 : 0}|${o.receiveShadow ? 1 : 0}|${o.renderOrder || 0}`;
    let b = buckets.get(key);
    if (!b) { b = { material, cast: !!o.castShadow, receive: !!o.receiveShadow, order: o.renderOrder || 0, geos: [] }; buckets.set(key, b); }
    const rel = new THREE.Matrix4().multiplyMatrices(rootInv, o.matrixWorld);
    const cg = _cleanGeometry(o.geometry);
    if (!cg) return;
    cg.applyMatrix4(rel);
    if (rel.determinant() < 0) _flipWinding(cg);
    b.geos.push(cg);
  });
  const out = new THREE.Group();
  out.name = root.name || 'merged';
  let i = 0;
  for (const b of buckets.values()) {
    const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (!merged) {
      for (const gg of b.geos) {
        const m = new THREE.Mesh(gg, b.material);
        m.castShadow = b.cast; m.receiveShadow = b.receive; m.renderOrder = b.order;
        m.name = (out.name || 'part') + '-' + (i++);
        out.add(m);
      }
      continue;
    }
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, b.material);
    mesh.name = (out.name || 'part') + '-' + (i++);
    mesh.castShadow = b.cast; mesh.receiveShadow = b.receive; mesh.renderOrder = b.order;
    out.add(mesh);
  }
  return out;
}
