// نمایشگر سه‌بعدی زرادخانه — آشیانهٔ واقعی سه‌بعدی (GLB ساخته‌شده با Blender) + مدل سلاح (کد Three.js)
// محیط یک‌بار در هر نشست بارگذاری می‌شود؛ تعویض سلاح فقط مدل (از کش ادغام‌شده) را عوض می‌کند.
// رندر On-Demand: فقط وقتی چیزی تغییر کند (چرخش/زوم/چرخش خودکار/بارگذاری) فریم رسم می‌شود؛
// در سکون کامل، حلقهٔ رندر متوقف می‌ماند تا GPU/باتری گوشی مصرف نکند. بدون نیاز به Blender در زمان اجرا.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { buildWeaponModel, disposeModel, releaseWeaponTemplates } from './armory-models.js';
import { makeStudioEnv } from './armory-env.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ENV_URL = new URL('../assets/hangar/hangar_environment.glb', import.meta.url).href;
const PAD_TOP = -1.4;                  // ارتفاع سطح سکوی نمایش در GLB
const THETA_OFFSET = 1.15;             // زاویهٔ دوربین: بقل-روبه‌بالا
const FOV = 28;
const MIN_ZOOM = 0.4, MAX_ZOOM = 0.85; // زوم نزدیک‌تر
const PHI_MIN = 0.2, PHI_MAX = 0.4;
const AUTO_SPEED = 0;                  // بدون چرخش خودکار
const QUALITY = {
  low:  { shadow: false, mapSize: 512,  dprCap: 1.0,  softShadow: false, extras: false, minFrameMs: 0 },
  med:  { shadow: true,  mapSize: 768,  dprCap: 1.25, softShadow: false, extras: true,  minFrameMs: 0 },
  high: { shadow: true,  mapSize: 1024, dprCap: 1.65, softShadow: true,  extras: true,  minFrameMs: 0 },
};
const tierOf = (q) => (q === 'low' || q === 'med') ? q : 'high';

// بافر GLB آشیانه یک‌بار در هر نشست گرفته و نگه داشته می‌شود؛ باز کردن دوبارهٔ زرادخانه
// محیط را دوباره از شبکه نمی‌گیرد (فقط برای نمایشگر تازه parse می‌شود).
let envBufPromise = null;
function loadEnvBuffer() {
  if (!envBufPromise) {
    envBufPromise = fetch(ENV_URL).then((res) => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.arrayBuffer();
    });
  }
  return envBufPromise;
}

// بوم سایهٔ تماس یک‌بار در سطح ماژول ساخته می‌شود و بین نمایشگرها به اشتراک می‌رود
let _shadowCanvas = null;
function shadowCanvas() {
  if (_shadowCanvas) return _shadowCanvas;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 6, 128, 128, 124);
  gr.addColorStop(0, 'rgba(0,0,0,0.70)');
  gr.addColorStop(0.42, 'rgba(0,0,0,0.40)');
  gr.addColorStop(0.78, 'rgba(0,0,0,0.11)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  _shadowCanvas = c;
  return c;
}

function disposeObject3D(root) {
  if (!root) return;
  const mats = new Set(), geos = new Set(), texs = new Set();
  root.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) {
      if (!m) continue;
      mats.add(m);
      for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap']) {
        if (m[k] && m[k].isTexture) texs.add(m[k]);
      }
    }
  });
  for (const t of texs) { try { t.dispose(); } catch (_) {} }
  for (const g of geos) { try { g.dispose(); } catch (_) {} }
  for (const m of mats) { try { m.dispose(); } catch (_) {} }
}

export class ArmoryViewer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.opts = opts || {};
    this.weapon = null;
    this.raw = null;
    this.active = false;
    this.auto = true;
    this.disposed = false;
    this.reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.qualityMode = opts.quality || 'auto';
    this.quality = this.resolveQuality(this.qualityMode, null);
    this.wakeTimer = 0;
    this.theta = 0.62 + 1.0; this.phi = 0.36; this.zoom = 1;
    this.target = { theta: this.theta, phi: this.phi, zoom: 1 };
    this.base = { theta: this.theta, phi: this.phi, zoom: 1 };
    this.baseDist = 6.2;
    this.focus = { x0: 0.06, y0: 0.08, x1: 0.96, y1: 0.9 };
    this.lookTarget = new THREE.Vector3(0, 0, 0);
    this.fitBox = null;
    this.fitPts = null;                  // نقاط نمونهٔ واقعی مدل (نسبت به lookTarget) برای کادربندی دقیق
    this.baseY = 0;                      // ارتفاع استقرار مدل روی سکوی نمایش
    this.pointers = new Map();
    this.lastTap = 0; this.tapPos = { x: 0, y: 0 };
    this.pinchDist = 0;
    this.autoPauseUntil = 0;
    this.lastTime = 0; this.raf = 0;
    this.lastRender = 0;
    this._loop = this.loop.bind(this);
    this.ready = false;
    this.envState = 'idle';
    this.envError = null;
    this.envRoot = null;
    this.envToken = 0;
    this.weaponBox = null;
    this.frameStats = { rendered: 0, skipped: 0 };

    // MSAA فقط وقتی ارزش هزینه دارد: کیفیت بالا، یا کیفیت متوسط با نمایشگر 1x (بدون ابرنمونه‌برداری DPR)
    const dpr0 = window.devicePixelRatio || 1;
    const aa = this.quality === 'high' ? true : (this.quality === 'med' ? dpr0 <= 1.25 : false);
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: aa, powerPreference: 'high-performance' });
    this.aa = aa;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAniso = Math.min(4, this.renderer.capabilities.getMaxAnisotropy ? this.renderer.capabilities.getMaxAnisotropy() : 1);

    // تشخیص واقعی کیفیت خودکار پس از دسترسی به نام پردازندهٔ گرافیکی
    if (this.qualityMode === 'auto') this.quality = this.resolveQuality('auto', this.glRendererName());

    this.scene = new THREE.Scene();
    this.scene.background = null;          // تا پیش از آماده‌شدن آشیانه، پس‌زمینهٔ تیرهٔ زیرین دیده می‌شود
    this.scene.fog = new THREE.FogExp2(0x101512, 0.0115);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.08, 90);

    this.envTex = makeStudioEnv();
    this.scene.environment = this.envTex;

    // نورپردازی آشیانه: کلید گرم سقفی (با سایه) + پرکنندهٔ سرد-خنثی + چراغ‌های گرم دیوار/سکو
    this.hemi = new THREE.HemisphereLight(0xe8dcc4, 0x262d27, 0.95);
    this.scene.add(this.hemi);
    this.key = new THREE.DirectionalLight(0xffe0ba, 2.55);
    this.key.position.set(4.2, 7.5, 5.8);
    this.key.target.position.set(0, 0, 0);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    const sc = this.key.shadow.camera;
    sc.left = -4.2; sc.right = 4.2; sc.top = 4.2; sc.bottom = -4.2; sc.near = 0.5; sc.far = 22;
    this.key.shadow.bias = -0.0005; this.key.shadow.normalBias = 0.025; this.key.shadow.radius = 3;
    this.scene.add(this.key); this.scene.add(this.key.target);
    this.fill = new THREE.DirectionalLight(0xaebbb2, 0.55);
    this.fill.position.set(-5.5, 3.2, 6.0);
    this.scene.add(this.fill);
    this.doorGlow = new THREE.PointLight(0xffcf94, 55, 17, 2);
    this.doorGlow.position.set(0, 2.6, -8.6);
    this.scene.add(this.doorGlow);
    this.padSpot = new THREE.SpotLight(0xfff0d8, 140, 16, 0.62, 0.75, 2);
    this.padSpot.position.set(-1.4, 5.6, 3.0);
    this.padSpot.target.position.set(0, -0.2, 0.2);
    this.scene.add(this.padSpot); this.scene.add(this.padSpot.target);

    // سایهٔ تماس نرم روی سطح سکوی نمایش (بالاتر از کف آشیانه)
    this.shadowTex = new THREE.CanvasTexture(shadowCanvas());
    this.shadowTex.colorSpace = THREE.SRGBColorSpace;
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, opacity: 0.62, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.set(0, PAD_TOP + 0.012, 0);
    this.shadow.renderOrder = 1;
    this.scene.add(this.shadow);

    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);

    // رویدادهای تعامل
    this._onDown = this.onDown.bind(this);
    this._onMove = this.onMove.bind(this);
    this._onUp = this.onUp.bind(this);
    this._onWheel = this.onWheel.bind(this);
    this._onDbl = this.onDouble.bind(this);
    canvas.addEventListener('pointerdown', this._onDown);
    canvas.addEventListener('pointermove', this._onMove);
    canvas.addEventListener('pointerup', this._onUp);
    canvas.addEventListener('pointercancel', this._onUp);
    canvas.addEventListener('wheel', this._onWheel, { passive: false });
    canvas.addEventListener('dblclick', this._onDbl);

    this.applyQuality(true);
    this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas.parentElement || canvas);
    }
    this.ready = true;
    this.loadEnvironment();
  }

  /** نام پردازندهٔ گرافیکی (برای تشخیص رندر نرم‌افزاری در حالت خودکار) */
  glRendererName() {
    try {
      const gl = this.renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    } catch (_) { return ''; }
  }

  /**
   * کیفیت واقعی را تعیین می‌کند. حالت auto پیش‌تر همیشه high بود؛ حالا بر پایهٔ
   * حافظه/هسته‌های دستگاه، چگالی پیکسل و نام پردازندهٔ گرافیکی انتخاب می‌شود.
   * low برای دستگاه‌های بسیار ضعیف (حافظهٔ ≤۲GB)، high فقط برای دستگاه‌های
   * توانمند با نمایشگر بزرگ‌تر، و med پیش‌فرض بیشتر گوشی‌های میان‌رده است.
   */
  resolveQuality(mode, gpuName) {
    if (mode === 'low' || mode === 'med' || mode === 'high') return mode;
    const nav = window.navigator || {};
    const mem = Number(nav.deviceMemory) || 0;
    const cores = Number(nav.hardwareConcurrency) || 4;
    const dpr = window.devicePixelRatio || 1;
    const sw = window.screen || {};
    const longSide = Math.max(Number(sw.width) || 0, Number(sw.height) || 0, window.innerWidth || 0, window.innerHeight || 0);
    const gpu = String(gpuName || '').toLowerCase();
    const software = /llvmpipe|swiftshader|software|softpipe|basic render|lavapipe/.test(gpu);
    if (mem && mem <= 2) return 'low';
    if (cores <= 2 && dpr >= 2) return 'low';
    if (software) return 'med';            // رندر نرم‌افزاری: سایه و جزئیات متوسط، بدون MSAA سنگین
    if (cores >= 8 && mem >= 6 && longSide >= 900 && dpr <= 2.5) return 'high';
    if (cores >= 6 && mem >= 4 && dpr >= 2) return 'med';
    return longSide >= 1000 && cores >= 8 ? 'high' : 'med';
  }

  /* ---------------- environment lifecycle ---------------- */
  setEnvState(state) {
    this.envState = state;
    if (typeof this.opts.onEnvState === 'function') {
      try { this.opts.onEnvState(state, { error: this.envError }); } catch (_) {}
    }
  }

  loadEnvironment() {
    if (this.disposed) return Promise.resolve(false);
    if (this.envState === 'loading' || this.envState === 'ready') return Promise.resolve(this.envState === 'ready');
    this.envError = null;
    this.setEnvState('loading');
    const token = ++this.envToken;
    let loader;
    try { loader = new GLTFLoader(); } catch (err) {
      this.envError = String((err && err.message) || err);
      this.setEnvState('error');
      return Promise.resolve(false);
    }
    return loadEnvBuffer().then((buf) => {
      if (token !== this.envToken || this.disposed) return null;
      return new Promise((resolve, reject) => {
        try {
          loader.parse(buf, '', (gltf) => resolve(gltf), (err) => reject(err));
        } catch (err) { reject(err); }
      });
    }).then((gltf) => {
      if (!gltf) return false;
      if (token !== this.envToken || this.disposed) { disposeObject3D(gltf.scene); return false; }
      this.installEnvironment(gltf.scene);
      this.setEnvState('ready');
      this.renderOnce();
      return true;
    }).catch((err) => {
      if (envBufPromise) envBufPromise = null; // اجازهٔ تلاش دوباره در بارگذاری بعدی
      if (token !== this.envToken || this.disposed) return false;
      console.warn('[separ-pars] hangar environment failed', err);
      this.envError = String((err && (err.message || err.type)) || 'load error');
      this.setEnvState('error');
      return false;
    });
  }

  installEnvironment(root) {
    root.name = 'hangar-environment';
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = false;
      o.receiveShadow = true;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) {
        if (!m) continue;
        if ('envMapIntensity' in m) m.envMapIntensity = 0.38;
        if (m.name === 'LampGlow') { m.emissiveIntensity = 2.6; m.toneMapped = true; }
        if (m.map && 'anisotropy' in m.map) m.map.anisotropy = this.maxAniso;
      }
    });
    this.envRoot = root;
    this.scene.add(root);
    this.scene.background = new THREE.Color(0x0c100e);
    // تنظیم مجدد حالت سایه پس از بارگذاری محیط
    this.applyQuality();
  }

  /** تلاش دوباره برای بارگذاری آشیانه (فقط وقتی بارگذاری قبلی ناموفق بوده) */
  reloadEnvironment() {
    if (this.disposed) return Promise.resolve(false);
    if (this.envState === 'loading' || this.envState === 'ready') return Promise.resolve(this.envState === 'ready');
    return this.loadEnvironment();
  }

  /* ---------------- quality ---------------- */
  setQuality(q) {
    this.qualityMode = (q === 'low' || q === 'med' || q === 'high') ? q : 'auto';
    const next = this.resolveQuality(this.qualityMode, this.qualityMode === 'auto' ? this.glRendererName() : null);
    const changed = next !== this.quality;
    this.quality = next;
    this.applyQuality(changed);
    this.resize();
    if (this.active) this.requestFrame();
  }

  /** اعمال تنظیمات کیفیت: سایه، اندازهٔ نقشهٔ سایه، چگالی پیکسل و چراغ‌های اضافه */
  applyQuality(force = false) {
    const t = QUALITY[this.quality] || QUALITY.high;
    const r = this.renderer;
    const wantType = t.softShadow ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    const shadowChanged = r.shadowMap.enabled !== t.shadow || r.shadowMap.type !== wantType;
    r.shadowMap.enabled = t.shadow;
    r.shadowMap.type = wantType;
    if (this.key.castShadow !== t.shadow) this.key.castShadow = t.shadow;
    if (this.key.shadow.mapSize.x !== t.mapSize) {
      this.key.shadow.mapSize.set(t.mapSize, t.mapSize);
      if (this.key.shadow.map) { try { this.key.shadow.map.dispose(); } catch (_) {} this.key.shadow.map = null; }
    }
    this.key.shadow.radius = t.softShadow ? 3 : 2;
    // چراغ‌های کمکی (نقطه‌ای/نقطه‌زن) در کیفیت پایین خاموش‌اند تا شیدر سبک‌تر شود
    this.doorGlow.visible = t.extras;
    this.padSpot.visible = t.extras;
    this.fill.intensity = this.quality === 'high' ? 0.55 : 0.62;
    if (!t.extras) this.doorGlow.intensity = 55;
    // اگر پس از اولین رندر کیفیت عوض شد، برنامه‌های شیدر باید با defineهای تازه ساخته شوند
    if (shadowChanged && force) {
      this.scene.traverse((o) => {
        if (!o.isMesh) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) if (m) m.needsUpdate = true;
      });
    }
  }

  /* ---------------- framing ---------------- */
  /** کادر آزاد صحنه (کسری از بوم) که مدل باید داخل آن جا شود؛ از armory.js تنظیم می‌شود */
  setFocus(f) {
    if (!f) return;
    const prev = this.focus;
    this.focus = {
      x0: clamp(Number(f.x0) || 0, 0, 0.9), y0: clamp(Number(f.y0) || 0, 0, 0.9),
      x1: clamp(Number(f.x1) || 1, 0.1, 1), y1: clamp(Number(f.y1) || 1, 0.1, 1),
    };
    if (Math.abs(prev.x0 - this.focus.x0) + Math.abs(prev.y0 - this.focus.y0) + Math.abs(prev.x1 - this.focus.x1) + Math.abs(prev.y1 - this.focus.y1) < 0.002) return;
    if (this.fitBox) this.baseDist = this.fitDistance();
    this.syncView();
  }

  /** فاصلهٔ لازم تا همهٔ نقاط واقعی مدل در کادر آزاد (در نمای پایه) جا شوند */
  fitDistance() {
    const pts = this.fitPts;
    if (!pts || !pts.length) return 6.2;
    const W = this.w || 1, H = this.h || 1;
    const fw = Math.max(0.1, (this.focus.x1 - this.focus.x0)) * 0.93;
    const fh = Math.max(0.1, (this.focus.y1 - this.focus.y0)) * 0.93;
    const tV = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const tH = tV * this.camera.aspect;
    const ax = fw * tH, ay = fh * tV;
    const theta = this.base.theta, phi = this.base.phi;
    const u = new THREE.Vector3(-Math.cos(phi) * Math.cos(theta), Math.sin(phi), Math.cos(phi) * Math.sin(theta));
    const fwd = u.clone().negate();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
    let D = 1.2;
    let maxX = 0, maxY = 0, maxZ = 0;
    for (let i = 0; i < pts.length; i += 3) {
      const dx = pts[i], dy = pts[i + 1], dz = pts[i + 2];
      const px = Math.abs(dx * right.x + dy * right.y + dz * right.z);
      const py = Math.abs(dx * up.x + dy * up.y + dz * up.z);
      const pz = dx * u.x + dy * u.y + dz * u.z;
      const dxNeed = pz + px / ax, dyNeed = pz + py / ay;
      if (dxNeed > D) D = dxNeed;
      if (dyNeed > D) D = dyNeed;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
      if (pz > maxZ) maxZ = pz;
    }
    if (!isFinite(D)) return 3.5;
    const minDBySpread = Math.max(1.2, maxX * 0.7, maxY * 0.7);
    D = Math.max(D, minDBySpread);
    return clamp(D, 1.2, 4.5);
  }

  /** جای‌گذاری دوربین + جابه‌جایی مرکز تصویر به مرکز کادر آزاد */
  applyCamera() {
    const W = this.w, H = this.h;
    const d = this.baseDist * this.zoom;
    const cp = Math.cos(this.phi), sp = Math.sin(this.phi);
    const ux = -cp * Math.cos(this.theta), uy = sp, uz = cp * Math.sin(this.theta);
    this.camera.position.set(this.lookTarget.x + d * ux, this.lookTarget.y + d * uy, this.lookTarget.z + d * uz);
    this.camera.lookAt(this.lookTarget);
    const cx = (this.focus.x0 + this.focus.x1) * 0.5 * W;
    const cy = (this.focus.y0 + this.focus.y1) * 0.5 * H;
    this.camera.setViewOffset(W, H, -(cx - W / 2), (H / 2 - cy), W, H);
    this.camera.updateProjectionMatrix();
  }

  syncView() {
    if (!this.renderer || !this.w) return;
    this.camera.aspect = this.w / this.h;
    this.applyCamera();
    // در حالت فعال، حلقهٔ درخواستی فریم بعدی را می‌زند؛ در غیر این صورت همان‌جا رسم کن
    if (this.active) this.requestFrame(); else this.renderOnce();
  }

  resize() {
    if (!this.renderer || this.disposed) return;
    const parent = this.canvas.parentElement || this.canvas;
    const w = Math.max(1, parent.clientWidth || window.innerWidth || 1);
    const h = Math.max(1, parent.clientHeight || window.innerHeight || 1);
    const t = QUALITY[this.quality] || QUALITY.high;
    const dpr = Math.min(window.devicePixelRatio || 1, t.dprCap);
    const dprChanged = this.renderer.getPixelRatio() !== dpr;
    if (dprChanged) this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    const sizeChanged = this.w !== w || this.h !== h;
    this.w = w; this.h = h;
    this.camera.aspect = w / h;
    if (this.fitBox) this.baseDist = this.fitDistance();
    this.applyCamera();
    if (sizeChanged || dprChanged) {
      if (this.active) this.requestFrame(); else this.renderOnce();
    }
  }

  /* ---------------- weapon ---------------- */
  /** بارگذاری یک سامانه بر اساس دادهٔ armory-data */
  setWeapon(weapon) {
    if (this.disposed) return;
    this.weapon = weapon;
    this.clearModel();
    const raw = buildWeaponModel(weapon.id);
    const box = new THREE.Box3().setFromObject(raw);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const s = 2.32 / maxDim;
    raw.scale.setScalar(s);
    raw.position.copy(center).multiplyScalar(-s);
    raw.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = false;
    });
    // زاویهٔ پایه: جنگنده‌ها کمی بالازده، موشک‌ها افقی با دماغهٔ کمی رو به بالا، مین‌ها عادی
    const tiltX = weapon.category === 'missiles' ? -0.118 : weapon.category === 'fighters' ? -0.035 : 0;
    this.pivot.rotation.set(tiltX, 0, 0);
    this.pivot.position.set(0, 0, 0);
    this.pivot.add(raw);
    this.raw = raw;
    this.weaponBox = box.clone();

    // جعبهٔ مدل پس از مقیاس/چرخش، برای کادربندی و سایهٔ تماس
    this.pivot.position.set(0, 0, 0);
    this.pivot.updateMatrixWorld(true);
    const wb = new THREE.Box3().setFromObject(this.pivot);
    const wc = wb.getCenter(new THREE.Vector3());
    // استقرار مدل روی سکوی نمایش (پایین‌ترین نقطهٔ مدل روی سطح سکو)
    this.baseY = PAD_TOP + 0.03 - wb.min.y;
    this.lookTarget.set(wc.x, wc.y + this.baseY, wc.z);
    this.pivot.position.set(0, this.baseY, 0);
    this.pivot.updateMatrixWorld(true);
    this.fitBox = wb.clone().translate(new THREE.Vector3(0, this.baseY, 0));

    // نمونه‌برداری از رأس‌های واقعی مدل (نه فقط گوشه‌های جعبهٔ محیطی) تا کادربندی سفت‌وسفت نشود
    const pts = [];
    const tv = new THREE.Vector3();
    this.pivot.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      const pos = o.geometry.attributes && o.geometry.attributes.position;
      if (!pos || !pos.count) return;
      const step = Math.max(1, Math.floor(pos.count / 1200));
      for (let i = 0; i < pos.count; i += step) {
        tv.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        pts.push(tv.x - this.lookTarget.x, tv.y - this.lookTarget.y, tv.z - this.lookTarget.z);
      }
    });
    this.fitPts = new Float32Array(pts);

    // برای مین‌ها و موشک‌های کوتاه، حداقل گسترهٔ نقاط را افزایش بده تا fitDistance فاصلهٔ معقول بدهد
    if (weapon.category === 'mines' || (weapon.category === 'missiles' && maxDim < 1.2)) {
      const minSpread = 1.8;
      if (this.fitPts && this.fitPts.length) {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (let i = 0; i < this.fitPts.length; i += 3) {
          const x = this.fitPts[i], z = this.fitPts[i + 2];
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
        }
        const spreadX = maxX - minX, spreadZ = maxZ - minZ;
        if (spreadX < minSpread || spreadZ < minSpread) {
          const extra = [];
          const h = minSpread / 2;
          extra.push(-h, 0, -h, h, 0, -h, h, 0, h, -h, 0, h);
          const all = new Float32Array(this.fitPts.length + extra.length);
          all.set(this.fitPts); all.set(extra, this.fitPts.length);
          this.fitPts = all;
        }
      }
    }
    
    // برای جنگنده‌ها، گسترهٔ عمودی را محدود کن تا مدل خیلی بلند دیده نشود
    if (weapon.category === 'fighters' && this.fitPts && this.fitPts.length) {
      let maxY = 0;
      for (let i = 1; i < this.fitPts.length; i += 3) {
        const y = Math.abs(this.fitPts[i]);
        if (y > maxY) maxY = y;
      }
      // اگر ارتفاع مدل خیلی بزرگ است، نقاط اضافی در چهار گوشهٔ عمودی اضافه کن تا fitDistance فاصلهٔ کافی بدهد
      if (maxY > 0.6) {
        const extra = [];
        const h = maxY * 1.25;
        const w = 0.5;
        extra.push(-w, h, -w, w, h, -w, w, h, w, -w, h, w, -w, -h, -w, w, -h, -w, w, -h, w, -w, -h, w);
        const all = new Float32Array(this.fitPts.length + extra.length);
        all.set(this.fitPts); all.set(extra, this.fitPts.length);
        this.fitPts = all;
      }
    }

    const wsize = wb.getSize(new THREE.Vector3());
    const spread = clamp(Math.max(wsize.x, wsize.z, 1.6) * 1.78, 3.2, 5.6);
    this.shadow.position.set(this.lookTarget.x, PAD_TOP + 0.012, this.lookTarget.z);
    this.shadow.scale.set(spread, spread, 1);
    this.shadow.material.opacity = 0.62;

    // دوربین: ثابت، بدون چرخش، زوم نزدیک
    const v = weapon.view || {};
    const th = (v.theta ?? 0.25) + THETA_OFFSET;
    const ph = clamp(v.phi ?? 0.28, 0.2, 0.4);
    this.base = { theta: th, phi: ph, zoom: 0.6 };
    this.theta = this.target.theta = th;
    this.phi = this.target.phi = ph;
    this.zoom = this.target.zoom = 0.6;
    this.baseDist = this.fitDistance();
    this.applyCamera();
    this.renderOnce();
  }

  clearModel() {
    if (this.raw) {
      this.pivot.remove(this.raw);
      disposeModel(this.raw);
      this.raw = null;
    }
    this.fitBox = null;
    this.fitPts = null;
  }

  /* ---------------- on-demand render loop ---------------- */
  start() {
    if (this.disposed) return;
    this.active = true;
    this.lastTime = performance.now();
    this.autoPauseUntil = performance.now() + 2200;
    this.resize();
    this.requestFrame();
  }

  stop() {
    this.active = false;
    if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
    this.clearWake();
    this.pointers.clear();
    this.canvas.classList.remove('grabbing');
  }

  clearWake() {
    if (this.wakeTimer) { clearTimeout(this.wakeTimer); this.wakeTimer = 0; }
  }

  /** در سکون با چرخش خودکارِ موقتاً متوقف، در پایان مهلت، حلقه را دوباره بیدار می‌کند */
  scheduleWake(now) {
    if (this.wakeTimer || !this.active || this.disposed || !this.auto || this.reduced || this.pointers.size) return;
    const delay = Math.max(30, this.autoPauseUntil - now);
    this.wakeTimer = setTimeout(() => {
      this.wakeTimer = 0;
      if (this.active && !this.disposed) this.requestFrame();
    }, delay);
  }

  /** درخواست یک فریم (اگر حلقه متوقف است، دوباره راه می‌افتد) */
  requestFrame() {
    if (!this.active || this.disposed || this.raf) return;
    this.clearWake();
    this.raf = requestAnimationFrame(this._loop);
  }

  /** حلقهٔ رندر: فقط تا وقتی جنبشی هست (چرخش خودکار، فنر دوربین، لمس) ادامه دارد */
  loop(now) {
    this.raf = 0;
    if (!this.active || this.disposed) return;
    const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    const interacting = this.pointers.size > 0;
    // بدون چرخش خودکار — دوربین کاملاً ثابت
    const idle = false;
    const k = 1 - Math.exp(-dt * 13);
    this.theta += (this.target.theta - this.theta) * k;
    this.phi += (this.target.phi - this.phi) * k;
    this.zoom += (this.target.zoom - this.zoom) * k;
    const settling = Math.abs(this.target.theta - this.theta) > 0.0004
      || Math.abs(this.target.phi - this.phi) > 0.0004
      || Math.abs(this.target.zoom - this.zoom) > 0.0004;
    if (!settling) { this.theta = this.target.theta; this.phi = this.target.phi; this.zoom = this.target.zoom; }
    // شناوری ملایم مدل فقط وقتی صحنه در جنبش است؛ در سکون، مدل روی سکو آرام می‌گیرد
    let bob = false;
    if (!this.reduced) {
      if (idle || interacting || settling) {
        const w = Math.sin(now * 0.0007);
        this.pivot.position.y = this.baseY + w * 0.018;
        this.shadow.material.opacity = 0.62 - w * 0.035;
        bob = true;
      } else if (this.pivot.position.y !== this.baseY) {
        this.pivot.position.y = this.baseY;
        this.shadow.material.opacity = 0.62;
      }
    }
    // در سکون کامل (چرخش خودکار خاموش/کاهش حرکت) هیچ فریمی رسم یا زمان‌بندی نمی‌شود
    const animating = idle || settling || bob;
    if (animating) {
      this.renderOnce();
      this.frameStats.rendered++;
      this.requestFrame();
    } else {
      this.frameStats.skipped++;
      this.scheduleWake(now);
    }
  }

  /** پس از پایان انتقال باز/بسته شدن، اندازه را دوباره بگیر */
  refresh() { this.resize(); }

  setAuto(on) {
    this.auto = !!on;
    this.autoPauseUntil = performance.now() + 400;
    if (this.active) this.requestFrame();
  }

  resetView() {
    this.target.theta = this.base.theta;
    this.target.phi = this.base.phi;
    this.target.zoom = this.base.zoom;
    this.autoPauseUntil = performance.now() + 1800;
    if (this.active) this.requestFrame();
  }

  renderOnce() {
    if (!this.renderer || this.disposed || !this.w) return;
    this.applyCamera();
    this.renderer.render(this.scene, this.camera);
    this.lastRender = performance.now();
  }

  /* ---------------- pointer / touch orbit ---------------- */
  onDown(e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: 0 });
    this.autoPauseUntil = performance.now() + 2800;
    this.canvas.classList.add('grabbing');
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
    this.requestFrame();
  }

  onMove(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.moved += Math.abs(dx) + Math.abs(dy);
    if (this.pointers.size === 1) {
      this.target.theta -= dx * 0.0078;
      this.target.phi = clamp(this.target.phi - dy * 0.0052, PHI_MIN, PHI_MAX);
    } else if (this.pointers.size === 2) {
      p.x = e.clientX; p.y = e.clientY;
      const [a, b] = [...this.pointers.values()];
      const nd = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinchDist > 4 && nd > 4) {
        this.target.zoom = clamp(this.target.zoom * (this.pinchDist / nd), MIN_ZOOM, MAX_ZOOM);
      }
      this.pinchDist = nd;
      this.requestFrame();
      return;
    }
    p.x = e.clientX; p.y = e.clientY;
    this.autoPauseUntil = performance.now() + 2800;
    this.requestFrame();
  }

  onUp(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);
    try { if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId); } catch (_) {}
    if (!this.pointers.size) this.canvas.classList.remove('grabbing');
    this.pinchDist = 0;
    const upT = performance.now();
    const wasTap = p.moved < 9 && upT - p.t < 360;
    if (wasTap) {
      // دو بار لمس/کلیک = بازگشت به نمای اولیه
      const now = Date.now();
      if (now - this.lastTap < 340 && Math.hypot(p.sx - this.tapPos.x, p.sy - this.tapPos.y) < 28) {
        this.resetView();
        this.lastTap = 0;
        this.autoPauseUntil = now + 1500;
      } else {
        this.lastTap = now; this.tapPos = { x: p.sx, y: p.sy };
      }
    }
    this.autoPauseUntil = performance.now() + 2600;
    this.requestFrame();
  }

  onDouble(e) { e.preventDefault(); this.resetView(); }

  onWheel(e) {
    e.preventDefault();
    const dy = e.deltaMode === 1 ? e.deltaY * 24 : e.deltaY;
    this.target.zoom = clamp(this.target.zoom * Math.exp(dy * 0.0011), MIN_ZOOM, MAX_ZOOM);
    this.autoPauseUntil = performance.now() + 3200;
    this.requestFrame();
  }

  dispose() {
    this.disposed = true;
    this.envToken++;
    this.stop();
    this.clearWake();
    this.clearModel();
    try { releaseWeaponTemplates(); } catch (_) {}
    this.canvas.removeEventListener('pointerdown', this._onDown);
    this.canvas.removeEventListener('pointermove', this._onMove);
    this.canvas.removeEventListener('pointerup', this._onUp);
    this.canvas.removeEventListener('pointercancel', this._onUp);
    this.canvas.removeEventListener('wheel', this._onWheel);
    this.canvas.removeEventListener('dblclick', this._onDbl);
    if (this.ro) { try { this.ro.disconnect(); } catch (_) {} this.ro = null; }
    try { if (this.envRoot) { this.scene.remove(this.envRoot); disposeObject3D(this.envRoot); this.envRoot = null; } } catch (_) {}
    try { this.shadowTex.dispose(); } catch (_) {}
    try { this.shadow.geometry.dispose(); this.shadow.material.dispose(); } catch (_) {}
    try { this.envTex.dispose(); } catch (_) {}
    try { this.scene.environment = null; } catch (_) {}
    try { this.renderer.dispose(); } catch (_) {}
    try { if (this.renderer.forceContextLoss) this.renderer.forceContextLoss(); } catch (_) {}
    this.ready = false;
  }
}
