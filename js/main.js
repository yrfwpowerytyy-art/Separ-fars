// UI logic for «سپرِ پارس» — main menu, modals, lazy armory, missile FX
import { createAudio } from './audio.js';

const SAVE_KEY = 'separ_pars_save_v1';
const app = document.getElementById('app');
const $ = (id) => document.getElementById(id);

/* ---------------- helpers ---------------- */
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
function faNum(n) {
  return Math.round(Number(n) || 0).toLocaleString('en-US').replace(/,/g, '٬').replace(/\d/g, (d) => FA_DIGITS[+d]);
}
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

/* ---------------- save state ---------------- */
const DEFAULT_STATE = {
  commander: 'فرمانده',
  coins: 2500,
  gems: 12,
  level: 1,
  xp: 22,
  settings: { quality: 'auto', sound: true, vibrate: true },
  stats: { launchesSeen: 0, flybysSeen: 0 },
  owned: [],
};
function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
      settings: { ...DEFAULT_STATE.settings, ...(parsed.settings || {}) },
      stats: { ...DEFAULT_STATE.stats, ...(parsed.stats || {}) },
    };
  } catch (e) {
    return structuredClone(DEFAULT_STATE);
  }
}
let state = loadState();
function saveState() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* storage may be unavailable */ }
}

/* ---------------- audio ---------------- */
const audio = createAudio();
audio.setEnabled(state.settings.sound);
let audioUnlocked = false;
function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  audio.setEnabled(state.settings.sound);
  audio.unlock();
}
function vibrate(ms = 8) {
  if (!state.settings.vibrate) return;
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ }
}
window.addEventListener('pointerdown', unlockAudio, { capture: true, passive: true });

/* ---------------- assets (AI images uploaded via /upload) ---------------- */
const bgImg = $('menuBg');
const heroImg = $('heroJet');
const missileRig = $('missileRig');
const missileLayer = $('missileLayer');
const exhaustLayer = $('exhaustLayer');
const assetInfo = { 'menu-bg': false, 'hero-jet': false, 'shop-bg': false };
const assetUrls = { menuBg: '', heroJet: '', shopBg: '', weaponOpt: {} };
const reduceMotion = (typeof window.matchMedia === 'function')
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false };

function fetchAssets() {
  return new Promise((resolve) => {
    if (!window.fetch) return resolve({ assets: {}, layers: {}, opt: {} });
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => { if (ctrl) ctrl.abort(); resolve({ assets: {}, layers: {}, opt: {} }); }, 2500);
    fetch('/api/assets', { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        clearTimeout(timer);
        resolve((j && j.ok)
          ? { assets: j.assets || {}, layers: j.layers || {}, opt: j.opt || {} }
          : { assets: {}, layers: {}, opt: {} });
      })
      .catch(() => { clearTimeout(timer); resolve({ assets: {}, layers: {}, opt: {} }); });
  });
}

function loadImg(img, url, timeoutMs = 7000) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      if (ok) img.dataset.loaded = '1'; else img.removeAttribute('src');
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.src = url;
  });
}
/** Try the preferred (WebP) URL first, then legacy fallbacks. */
async function loadFirst(img, urls) {
  for (const u of urls) {
    if (!u) continue;
    if (await loadImg(img, u)) return u;
  }
  return '';
}
function optUrl(opt, slot) {
  return (opt && opt.slots && opt.slots[slot] && opt.slots[slot].url) || '';
}
function layerOptUrl(opt, key) {
  return (opt && opt.layers && opt.layers[key] && opt.layers[key].url) || '';
}

/* ---------------- 3D fallback scene (lazy: skipped when AI background is present) ---------------- */
let scene = null;
let sceneLoading = null;
function initScene() {
  if (scene) return Promise.resolve(scene);
  if (sceneLoading) return sceneLoading;
  sceneLoading = import('./scene.js')
    .then((m) => {
      if (scene) return scene;
      try {
        scene = m.createMenuScene($('scene'), {
          onLaunch: () => { audio.whoosh(); },
          onBurst: () => {
            audio.boom();
            state.stats.launchesSeen = (state.stats.launchesSeen || 0) + 1;
            saveState();
          },
          onFlyby: () => {
            audio.flyby();
            state.stats.flybysSeen = (state.stats.flybysSeen || 0) + 1;
            saveState();
          },
        });
        audio.setEnabled(state.settings.sound);
        // apply a saved non-auto quality choice right away
        if (state.settings.quality !== 'auto' && scene.setQuality) scene.setQuality(state.settings.quality);
      } catch (err) {
        console.warn('[separ-pars] WebGL scene unavailable, using fallback background.', err);
        app.classList.add('no-webgl');
      }
      return scene;
    })
    .catch((err) => {
      console.warn('[separ-pars] menu scene module unavailable.', err);
      app.classList.add('no-webgl');
      return null;
    })
    .finally(() => { sceneLoading = null; });
  return sceneLoading;
}

/* ---------------- header / status ---------------- */
const RANKS = ['تازه‌کار', 'افسر', 'فرمانده', 'سردار'];
function renderHeader() {
  $('coinVal').textContent = faNum(state.coins);
  $('gemVal').textContent = faNum(state.gems);
  const pn = $('pName');
  if (pn) pn.textContent = state.commander || 'فرمانده';
  const lvl = Math.max(1, Math.round(Number(state.level) || 1));
  const xp = Math.max(0, Math.min(100, Number(state.xp) || 0));
  const pr = $('pRank');
  if (pr) pr.textContent = RANKS[Math.min(RANKS.length - 1, lvl - 1)];
  const pl = $('pLevel');
  if (pl) pl.textContent = 'سطح ' + faNum(lvl);
  const bar = $('xpBar');
  if (bar) bar.setAttribute('aria-valuenow', String(xp));
  const xf = $('xpFill');
  if (xf) xf.style.width = xp + '%';
  const xv = $('xpVal');
  if (xv) xv.textContent = faNum(xp);
  const sl = $('soundLbl');
  if (sl) sl.textContent = state.settings.sound ? 'روشن' : 'خاموش';
  app.classList.toggle('is-muted', !state.settings.sound);
  const sb = $('btnSound');
  sb.setAttribute('aria-pressed', String(!!state.settings.sound));
  sb.title = state.settings.sound ? 'صدا: روشن' : 'صدا: خاموش';
}
function renderConn() {
  const el = $('connStatus');
  if (!el) return;
  const online = (typeof navigator.onLine === 'boolean') ? navigator.onLine : true;
  el.classList.toggle('is-off', !online);
  el.innerHTML = `<i aria-hidden="true"></i>اتصال: <b>${online ? 'پایدار' : 'قطع'}</b>`;
}
window.addEventListener('online', renderConn);
window.addEventListener('offline', renderConn);

/* ---------------- toast ---------------- */
function showToast(msg) {
  const root = $('toastRoot');
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  root.appendChild(t);
  setTimeout(() => { t.remove(); }, 2900);
}

/* ---------------- modal ---------------- */
const modalRoot = $('modalRoot');
const modalTitle = $('modalTitle');
const modalKicker = $('modalKicker');
const modalBody = $('modalBody');
let modalOpenKind = null;

const ICONS = {
  lock: '<svg class="lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="9.5" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>',
  jet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12l-6-1.6L11.6 4h-2l1.2 6.4L5 9.4l-1.4-2H2.2l.8 4.6-.8 4.6h1.4l1.4-2 5.8-1V20h2l3.4-6.4L21 12z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  missile: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 3.5c2.6.4 4.9 2 6 4.9-2.3 1.2-4.3 2.9-5.8 5L8 20.1l-1.6-1.6 4.9-6.6c2-1.6 3.6-3.6 4.4-5.9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M9.5 12.2l2.4 2.4M6.2 15.6l2.3 2.3M4 20l2.2-2.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 2.6v5.2c0 4.6-2.8 7.7-7 10-4.2-2.3-7-5.4-7-10V5.6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8.6 11.6l2.4 2.4 4.4-4.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  drone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5v15M5 8.5l14 7M19 8.5l-14 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3.4 6.6l3 .9M20.6 6.6l-3 .9M3.4 17.4l3-.9M20.6 17.4l-3-.9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  target: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="2.4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 2.4v4M12 17.6v4M2.4 12h4M17.6 12h4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  launch: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.6 3.4c2.7.4 5 2.1 6.1 5-2.4 1.2-4.4 3-6 5.1L8 20l-1.7-1.7 4.9-6.7c2-1.6 3.6-3.6 4.4-6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M10.4 14.2c-1.9.2-3 1.3-3.5 3.3 2 .3 3.2-.2 4.2-1.6M5 19.2l2.3-2.3M3.4 20.6c1.3-.1 2.1-.6 2.7-1.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M7.9 12.2l2.8 2.8 5.5-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  radar: '<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" fill="none" stroke="currentColor" stroke-width="1" opacity=".4"/><circle cx="60" cy="60" r="36" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3 5" opacity=".55"/><circle cx="60" cy="60" r="21" fill="none" stroke="currentColor" stroke-width="1" opacity=".65"/><path d="M60 2v14M60 104v14M2 60h14M104 60h14" stroke="currentColor" stroke-width="1.4" opacity=".7"/><path d="M60 60 98 33" stroke="currentColor" stroke-width="1.6" opacity=".75"/><circle cx="86" cy="41" r="2.4" fill="currentColor"/><path d="M60 60l-24 20" stroke="currentColor" stroke-width="1" opacity=".35"/></svg>',
};

function settingsHTML() {
  const resolved = (scene && scene.getInfo) ? scene.getInfo().quality : 'high';
  const q = state.settings.quality === 'auto' ? resolved : state.settings.quality;
  const note = scene
    ? 'تغییرات بلافاصله اعمال و ذخیره می‌شوند.'
    : 'پس‌زمینهٔ تصویری فعال است؛ تنظیم کیفیت روی صحنه‌های سه‌بعدی و زرادخانه اثر می‌گذارد.';
  return `
    <p class="fine" style="margin:0 0 4px">${note}</p>
    <div class="set-row">
      <div class="lbl"><b>کیفیت گرافیک</b><small>جلوه‌های صحنه و وضوح تصویر</small></div>
      <div class="seg" data-seg="quality" role="group" aria-label="کیفیت گرافیک">
        <button type="button" data-v="low" class="${q === 'low' ? 'on' : ''}">کم</button>
        <button type="button" data-v="med" class="${q === 'med' ? 'on' : ''}">متوسط</button>
        <button type="button" data-v="high" class="${q === 'high' ? 'on' : ''}">بالا</button>
      </div>
    </div>
    <div class="set-row">
      <div class="lbl"><b>صدای بازی</b><small>موسیقی محیط، پرتاب و انفجار</small></div>
      <button type="button" class="switch ${state.settings.sound ? 'on' : ''}" data-sw="sound" role="switch" aria-checked="${state.settings.sound}" aria-label="صدای بازی"></button>
    </div>
    <div class="set-row">
      <div class="lbl"><b>لرزش لمسی</b><small>بازخورد لرزش هنگام لمس دکمه‌ها</small></div>
      <button type="button" class="switch ${state.settings.vibrate ? 'on' : ''}" data-sw="vibrate" role="switch" aria-checked="${state.settings.vibrate}" aria-label="لرزش لمسی"></button>
    </div>
    <div class="set-row" style="border-bottom:none; padding-bottom:3px">
      <div class="lbl"><b>داده‌های ذخیره‌شده</b><small>سکه‌ها، الماس‌ها و تنظیمات به حالت اولیه برمی‌گردند</small></div>
    </div>
    <button type="button" class="btn-danger" id="resetBtn">بازنشانی پیشرفت</button>
  `;
}

const MODALS = {
  briefing: {
    kicker: 'اعلام مأموریت',
    title: 'میدان نبرد — فاز ۳',
    html: () => `
      <div class="brief-console">
        <aside class="brief-aside" aria-label="مراحل عملیات">
          <div class="brief-radar" aria-hidden="true">
            ${ICONS.radar}
            <span class="br-core">${ICONS.shield}</span>
          </div>
          <div class="brief-phases">
            <div class="bp-item done"><span class="bp-n">۱</span><span class="bp-t">منوی اصلی</span><i>انجام شد</i></div>
            <div class="bp-item current"><span class="bp-n">۲</span><span class="bp-t">زرادخانه</span><i>فعال</i></div>
            <div class="bp-item"><span class="bp-n">۳</span><span class="bp-t">میدان نبرد</span><i>در انتظار</i></div>
          </div>
        </aside>
        <div class="brief-main">
          <p class="lead">فرمانده، میدان نبرد نقطه‌ای در فاز سوم فعال می‌شود. آن‌جا تجهیز را انتخاب می‌کنی، هدف را روی نقشه مشخص می‌کنی و عملیات را به‌صورت انیمیشن اجرا می‌بینی.</p>
          <div class="steps">
            <div class="step-item"><span class="sn">۱</span><span class="step-ic">${ICONS.jet}</span><span class="st-txt"><b>انتخاب تجهیز</b><small>جنگنده، موشک یا مین از زرادخانه</small></span></div>
            <div class="step-item"><span class="sn">۲</span><span class="step-ic">${ICONS.target}</span><span class="st-txt"><b>تعیین هدف</b><small>نقطهٔ مورد نظر را روی میدان نبرد لمس کن</small></span></div>
            <div class="step-item"><span class="sn">۳</span><span class="step-ic">${ICONS.launch}</span><span class="st-txt"><b>اجرای عملیات</b><small>حمله یا رهگیری را روی نقشه تماشا کن</small></span></div>
          </div>
          <div class="brief-foot">
            <p class="fine">زرادخانه هم‌اکنون فعال است؛ میدان نبرد در فاز ۳ اضافه می‌شود.</p>
            <div class="modal-cta"><button class="btn btn-primary btn-modal" data-close type="button"><span class="btn-ico" aria-hidden="true">${ICONS.check}</span><span class="btn-txt"><b>متوجه شدم</b></span></button></div>
          </div>
        </div>
      </div>
    `,
  },
  settings: {
    kicker: 'تنظیمات',
    title: 'تنظیمات بازی',
    html: settingsHTML,
  },
  about: {
    kicker: 'دربارهٔ بازی',
    title: 'سپرِ پارس چیست؟',
    html: () => `
      <p class="lead">یک بازی <span class="hl">دفاع و حملهٔ نقطه‌ای سه‌بعدی</span>: تجهیزات ایرانی را انتخاب می‌کنی، روی میدان نبرد نقطه می‌زنی و عملیات را از نزدیک می‌بینی.</p>
      <div class="eq-grid">
        <div class="eq-item"><span class="eq-ic">${ICONS.jet}</span><span><b>جنگندهٔ کوثر</b><small>برتری هوایی</small></span></div>
        <div class="eq-item"><span class="eq-ic">${ICONS.missile}</span><span><b>موشک فتاح</b><small>هایپرسونیک نقطه‌زن</small></span></div>
        <div class="eq-item"><span class="eq-ic">${ICONS.shield}</span><span><b>باور ۳۷۳</b><small>سپر آسمان</small></span></div>
        <div class="eq-item"><span class="eq-ic">${ICONS.drone}</span><span><b>شاهد ۱۳۶</b><small>پهپاد انتحاری</small></span></div>
      </div>
      <ol class="road">
        <li class="done"><span class="n">۱</span><span>منوی اصلی و صحنهٔ سه‌بعدی</span><em>انجام شد</em></li>
        <li class="done"><span class="n">۲</span><span>زرادخانه: نمایش سه‌بعدی و برگهٔ مشخصات</span><em>اکنون</em></li>
        <li><span class="n">۳</span><span>میدان نبرد نقطه‌ای و انیمیشن عملیات</span></li>
      </ol>
      <p class="fine">ساخته‌شده با JavaScript و Three.js — مدل‌ها و جلوه‌ها کدمحور، تصاویر پس‌زمینه و جنگنده با هوش مصنوعی، بدون بلندر</p>
    `,
  },
};

function openModal(kind) {
  const def = MODALS[kind];
  if (!def) return;
  modalOpenKind = kind;
  modalRoot.dataset.kind = kind;
  modalKicker.textContent = def.kicker;
  modalTitle.textContent = def.title;
  modalBody.innerHTML = def.html();
  modalRoot.classList.add('open');
  modalRoot.setAttribute('aria-hidden', 'false');
  modalRoot.querySelector('.sheet').scrollTop = 0;
  // focus first focusable inside the sheet for accessibility
  requestAnimationFrame(() => {
    const f = modalRoot.querySelector('.sheet button, .sheet [href]');
    if (f) f.focus({ preventScroll: true });
  });
}
function restoreMissile() {
  if (!splitReady || !missileRig) return;
  const restore = () => { if (!flightActive) missileRig.classList.remove('finished', 'launch'); };
  if (flightActive) setTimeout(restore, 1050); else restore();
}
function closeModal(silent = false) {
  if (!modalRoot.classList.contains('open')) return;
  const was = modalOpenKind;
  modalRoot.classList.remove('open');
  modalRoot.setAttribute('aria-hidden', 'true');
  modalOpenKind = null;
  if (!silent) audio.ui('back');
  if (was === 'briefing') restoreMissile();
}
modalRoot.addEventListener('click', (e) => {
  if (e.target.closest('[data-close]')) { closeModal(); return; }
  if (e.target === modalRoot.querySelector('.modal-backdrop')) closeModal();
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && modalOpenKind) closeModal();
});

/* settings interactions (delegated) */
modalBody.addEventListener('click', (e) => {
  const segBtn = e.target.closest('[data-seg="quality"] button');
  if (segBtn) {
    const v = segBtn.dataset.v;
    state.settings.quality = v;
    saveState();
    if (scene) scene.setQuality(v);
    if (armory) armory.applyQuality();
    modalBody.querySelectorAll('[data-seg="quality"] button').forEach((b) => b.classList.toggle('on', b === segBtn));
    audio.ui('tap'); vibrate(6);
    return;
  }
  const sw = e.target.closest('.switch[data-sw]');
  if (sw) {
    const key = sw.dataset.sw;
    state.settings[key] = !state.settings[key];
    sw.classList.toggle('on', state.settings[key]);
    sw.setAttribute('aria-checked', String(state.settings[key]));
    if (key === 'sound') {
      audio.setEnabled(state.settings.sound);
      renderHeader();
      if (state.settings.sound) { audio.unlock(); audio.ui('toggle'); }
    } else if (key === 'vibrate') {
      vibrate(12);
      audio.ui('toggle');
    }
    saveState();
    return;
  }
  if (e.target.closest('#resetBtn')) {
    const btn = e.target.closest('#resetBtn');
    if (!btn.classList.contains('armed')) {
      btn.classList.add('armed');
      btn.textContent = 'مطمئنی؟ برای پاک‌کردن دوباره بزن';
      audio.ui('toggle');
      return;
    }
    const keepSettings = { ...state.settings };
    state = structuredClone(DEFAULT_STATE);
    state.settings = keepSettings;
    saveState();
    renderHeader();
    if (scene) scene.setQuality(state.settings.quality);
    if (armory) { armory.applyQuality(); armory.refreshWallet(); }
    closeModal(true);
    showToast('پیشرفت به حالت اولیه برگشت');
    audio.ui('heavy');
  }
});

/* ---------------- armory (phase 2) — lazy loaded on first open ---------------- */
let armory = null;
let armoryLoading = null;
let armoryFailed = false;
const phaseLabel = $('phaseLabel');
const phaseLabelBase = phaseLabel ? phaseLabel.textContent : '';
const PHASE_ARMORY = 'فاز فعال: ۲ از ۳ — زرادخانه';

function ensureArmory() {
  if (armory) return Promise.resolve(armory);
  if (armoryFailed) return Promise.resolve(null);
  if (armoryLoading) return armoryLoading;
  armoryLoading = import('./armory.js')
    .then((m) => {
      try {
        armory = m.createArmory({
          getState: () => state,
          persist: saveState,
          refreshHeader: renderHeader,
          audio, vibrate, toast: showToast, faNum, esc,
          weaponOpt: assetUrls.weaponOpt || {},
          onOpen: () => {
            if (phaseLabel) phaseLabel.textContent = PHASE_ARMORY;
            if (scene && scene.setPaused) { try { scene.setPaused(true); } catch (_) {} }
          },
          onClose: () => {
            if (phaseLabel) phaseLabel.textContent = phaseLabelBase;
            if (scene && scene.setPaused) { try { scene.setPaused(false); } catch (_) {} }
          },
        });
        return armory;
      } catch (err) {
        console.warn('[separ-pars] armory unavailable', err);
        armoryFailed = true;
        return null;
      }
    })
    .catch((err) => {
      console.warn('[separ-pars] armory module unavailable', err);
      armoryFailed = true;
      return null;
    })
    .finally(() => { armoryLoading = null; });
  return armoryLoading;
}
async function openArmory() {
  const a = await ensureArmory();
  if (!a) { showToast('زرادخانه در حال حاضر در دسترس نیست'); return false; }
  try {
    if (assetUrls.shopBg) a.applyBg(assetUrls.shopBg);
    else if (assetUrls.menuBg) a.applyBg(assetUrls.menuBg);
  } catch (_) { /* backdrop stays on the built-in scene */ }
  a.open();
  return true;
}
function closeArmory() {
  if (armory) armory.close();
}
// Warm the small armory-data/UI module when the browser is idle so the first tap is instant.
// Three.js and the 3D viewer stay unloaded until the armory is actually opened.
function prewarmArmory() {
  const run = () => { if (!armory && !armoryFailed) import('./armory.js').catch(() => {}); };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 2600 });
  else setTimeout(run, 1200);
}

/* ---------------- start operation (short cinematic transition) ---------------- */
let starting = false;
let startTimer = 0;
function startOperation(btn) {
  if (starting) return;
  if (modalRoot.classList.contains('open')) return;
  if (!btn || btn.disabled) return;
  starting = true;
  vibrate(12);
  audio.ui('heavy');
  btn.disabled = true;
  app.classList.add('is-launching');
  const reduce = reduceMotion.matches;
  const flew = (!reduce && splitReady) ? launchMissile() : false;
  const delay = reduce ? 70 : (flew ? 540 : 360);
  clearTimeout(startTimer);
  startTimer = setTimeout(() => {
    app.classList.remove('is-launching');
    btn.disabled = false;
    starting = false;
    openModal('briefing');
  }, delay);
}

/* ---------------- menu buttons ---------------- */
document.querySelectorAll('[data-action]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const action = btn.dataset.action;
    vibrate(9);
    if (action === 'start') { startOperation(btn); return; }
    if (action === 'shop') {
      if (btn.dataset.busy === '1') return;
      btn.dataset.busy = '1';
      audio.ui('tap');
      openArmory().finally(() => { delete btn.dataset.busy; });
      return;
    }
    const kind = { settings: 'settings', about: 'about' }[action];
    audio.ui('tap');
    if (kind) openModal(kind);
  });
});
document.addEventListener('visibilitychange', () => {
  if (!armory || !armory.isOpen()) return;
  const v = armory.viewer;
  if (!v) return;
  try { if (document.hidden) v.stop(); else if (armory.mode === 'detail' && !armory.viewerBroken) v.start(); } catch (_) {}
});

$('btnSettings').addEventListener('click', () => { audio.ui('tap'); vibrate(7); openModal('settings'); });
$('btnSound').addEventListener('click', () => {
  state.settings.sound = !state.settings.sound;
  saveState();
  renderHeader();
  audio.setEnabled(state.settings.sound);
  if (state.settings.sound) { unlockAudio(); audio.ui('toggle'); }
  vibrate(7);
  showToast(state.settings.sound ? 'صدا روشن شد' : 'صدا خاموش شد');
  if (modalOpenKind === 'settings') modalBody.innerHTML = settingsHTML();
});

/* ---------------- pointer parallax (3D fallback only) ---------------- */
window.addEventListener('pointermove', (e) => {
  if (!scene || e.pointerType === 'touch') return;
  scene.setPointer((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
}, { passive: true });

// gentle device tilt (3D fallback scene + hero jet gyroscope drift)
window.addEventListener('deviceorientation', (e) => {
  if (e.gamma == null && e.beta == null) return;
  if (scene && e.gamma != null) {
    const nx = Math.max(-1, Math.min(1, e.gamma / 28));
    const ny = Math.max(-1, Math.min(1, ((e.beta || 45) - 45) / 28));
    scene.setPointer(nx, -ny);
  }
  feedJetGyro(e);
}, { passive: true });

/* ---------------- hero jet gyroscope drift (jet only — never the missile rig) ---------------- */
// Phone tilt is projected into screen axes (works in landscape and portrait). The response
// is tiny and eased: a few pixels of parallax drift + a whisper of roll, nothing more.
const GYRO = {
  range: 0.34,          // gravity component (≈20° tilt) that reaches the full offset
  maxX: 7, maxY: 4.5,   // px
  maxRoll: 0.8,         // deg
  follow: 0.085,        // easing per frame (soft, no jumps)
  settle: 0.0018,       // neutral pose slowly follows a held tilt so the jet eases back to rest
  introDone: false,     // heroIn owns `transform` until it finishes
  latest: null,         // latest projected tilt { h, v }
  base: null,           // neutral holding pose
  target: { x: 0, y: 0, r: 0 },
  cur: { x: 0, y: 0, r: 0 },
  raf: 0,
};
function clampNum(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function screenTilt(e) {
  const beta = (Number(e.beta) || 0) * Math.PI / 180;
  const gamma = clampNum(Number(e.gamma) || 0, -90, 90) * Math.PI / 180;
  const gx = Math.cos(beta) * Math.sin(gamma); // gravity along device +x
  const gy = -Math.sin(beta);                  // gravity along device +y
  let ang = 0;
  if (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number') ang = window.screen.orientation.angle;
  else if (typeof window.orientation === 'number') ang = window.orientation;
  ang = ((ang % 360) + 360) % 360;
  if (ang === 90) return { h: -gy, v: -gx };   // landscape, top edge to the left
  if (ang === 270) return { h: gy, v: gx };    // landscape, top edge to the right
  return { h: gx, v: -gy };                    // portrait
}
function applyGyroVars() {
  if (!heroImg) return;
  heroImg.style.setProperty('--gx', GYRO.cur.x.toFixed(2) + 'px');
  heroImg.style.setProperty('--gy', GYRO.cur.y.toFixed(2) + 'px');
  heroImg.style.setProperty('--gr', GYRO.cur.r.toFixed(3) + 'deg');
}
function gyroStep() {
  GYRO.raf = 0;
  if (!heroImg || reduceMotion.matches || !GYRO.introDone) return;
  let settling = false;
  const L = GYRO.latest, B = GYRO.base;
  if (L && B) {
    B.h += (L.h - B.h) * GYRO.settle;
    B.v += (L.v - B.v) * GYRO.settle;
    settling = Math.abs(L.h - B.h) > 0.004 || Math.abs(L.v - B.v) > 0.004;
    const dx = clampNum((L.h - B.h) / GYRO.range, -1, 1);
    const dy = clampNum((L.v - B.v) / GYRO.range, -1, 1);
    // gentle opposite drift (parallax float) + a whisper of roll
    GYRO.target.x = -dx * GYRO.maxX;
    GYRO.target.y = -dy * GYRO.maxY;
    GYRO.target.r = -dx * GYRO.maxRoll;
  }
  for (const axis of ['x', 'y', 'r']) GYRO.cur[axis] += (GYRO.target[axis] - GYRO.cur[axis]) * GYRO.follow;
  applyGyroVars();
  const moving = Math.abs(GYRO.target.x - GYRO.cur.x) + Math.abs(GYRO.target.y - GYRO.cur.y) + Math.abs(GYRO.target.r - GYRO.cur.r) > 0.015;
  if (moving || settling) GYRO.raf = requestAnimationFrame(gyroStep);
}
function feedJetGyro(e) {
  // only the separated jet body drifts; the missile rig and everything else stay put
  if (!splitReady || reduceMotion.matches || !heroImg) return;
  const t = screenTilt(e);
  if (!GYRO.base) GYRO.base = { h: t.h, v: t.v };
  GYRO.latest = t;
  if (GYRO.introDone && !GYRO.raf) GYRO.raf = requestAnimationFrame(gyroStep);
}
if (heroImg) {
  // hand `transform` over from the intro animation to the drift once the intro has ended
  heroImg.addEventListener('animationend', (e) => {
    if (e.animationName !== 'heroIn') return;
    heroImg.style.animation = 'none';
    GYRO.introDone = true;
    if (GYRO.latest && !GYRO.raf) GYRO.raf = requestAnimationFrame(gyroStep);
  });
}
// iOS-style sensor permission prompt (no-op on Android/Chromium); needs a user gesture
window.addEventListener('pointerdown', () => {
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    try { DeviceOrientationEvent.requestPermission().catch(() => {}); } catch (e) { /* ignore */ }
  }
}, { once: true, passive: true });
if (window.screen && window.screen.orientation && window.screen.orientation.addEventListener) {
  window.screen.orientation.addEventListener('change', () => {
    // orientation angle changed: take a fresh neutral pose on the next sensor sample
    GYRO.base = null;
    GYRO.latest = null;
    GYRO.target.x = GYRO.target.y = GYRO.target.r = 0;
    if (!GYRO.raf && GYRO.introDone && !reduceMotion.matches) GYRO.raf = requestAnimationFrame(gyroStep);
  });
}

/* ---------------- missile launch (split hero layer) ---------------- */
// Geometry of assets/hero-jet.png (1672×941): nozzle at (51.55%, 17.85%), nose tip at x≈89.9%.
const TAIL_X = 0.5155;
const TAIL_Y = 0.1785;
let splitReady = false;
let flightActive = false;
let flightRAF = 0;
let flightEndTimer = 0;
let launchTimer = 0;

function clearFlight() {
  if (flightRAF) { cancelAnimationFrame(flightRAF); flightRAF = 0; }
  if (flightEndTimer) { clearTimeout(flightEndTimer); flightEndTimer = 0; }
  flightActive = false;
  if (exhaustLayer) exhaustLayer.replaceChildren();
  if (missileRig) missileRig.classList.remove('launch', 'finished');
}
function scheduleLaunch(delay = 1300) {
  clearTimeout(launchTimer);
  if (!splitReady || reduceMotion.matches) return;
  launchTimer = setTimeout(() => { launchMissile(); }, delay);
}
function spawnPuff(x, y, bx, by, kind) {
  if (!exhaustLayer) return;
  const smoke = kind === 'smoke';
  const spark = kind === 'spark';
  const el = document.createElement('span');
  el.className = spark ? 'puff spark' : smoke ? 'puff smoke' : 'puff';
  const sz = spark ? 2.6 + Math.random() * 3.4 : smoke ? 12 + Math.random() * 14 : 6 + Math.random() * 7;
  const life = Math.round(spark ? 250 + Math.random() * 290 : smoke ? 700 + Math.random() * 520 : 280 + Math.random() * 230);
  // hot puffs shoot straight back along the missile axis; smoke drifts back and curls up; sparks fly far
  const speed = spark ? 95 + Math.random() * 115 : smoke ? 18 + Math.random() * 32 : 26 + Math.random() * 36;
  const spreadX = (Math.random() - 0.5) * (smoke ? 24 : spark ? 30 : 13);
  const spreadY = (Math.random() - 0.5) * (smoke ? 24 : spark ? 30 : 13) - (smoke ? 10 : spark ? 6 : 5);
  el.style.left = (x + (Math.random() - 0.5) * 5).toFixed(1) + 'px';
  el.style.top = (y + (Math.random() - 0.5) * 5).toFixed(1) + 'px';
  el.style.setProperty('--sz', sz.toFixed(1) + 'px');
  el.style.setProperty('--dx', (bx * speed + spreadX).toFixed(1) + 'px');
  el.style.setProperty('--dy', (by * speed + spreadY).toFixed(1) + 'px');
  el.style.setProperty('--life', life + 'ms');
  exhaustLayer.appendChild(el);
  el.addEventListener('animationend', () => el.remove(), { once: true });
  setTimeout(() => el.remove(), life + 150);
}
function finishFlight() {
  if (flightRAF) { cancelAnimationFrame(flightRAF); flightRAF = 0; }
  if (flightEndTimer) { clearTimeout(flightEndTimer); flightEndTimer = 0; }
  flightActive = false;
  if (missileRig) {
    missileRig.classList.add('finished');
    missileRig.classList.remove('launch');
  }
}
function launchMissile() {
  if (!splitReady || !missileRig || reduceMotion.matches) return false;
  clearFlight();
  const rig = missileRig;
  const base = rig.getBoundingClientRect();
  const W = base.width, H = base.height;
  if (!W || !H) return false;
  const vw = window.innerWidth, vh = window.innerHeight;
  // carry the whole missile (and its flame) past the right edge of the screen, climbing toward the top-right
  const dist = Math.max(140, vw - base.left - TAIL_X * W + 0.25 * W + 24);
  const lift = -(vh * 0.16);
  const durMs = 700;
  rig.style.setProperty('--mx', dist.toFixed(1) + 'px');
  rig.style.setProperty('--my', lift.toFixed(1) + 'px');
  rig.style.setProperty('--launch-dur', (durMs / 1000) + 's');
  void rig.offsetWidth;
  rig.classList.add('launch');
  flightActive = true;
  if (audio.whoosh) audio.whoosh();

  // follow the CSS animation's own clock so trail emission stays in sync with the motion
  let launchAnim = null;
  try {
    const anims = typeof rig.getAnimations === 'function' ? rig.getAnimations() : [];
    launchAnim = anims.find((a) => (a.animationName || '') === 'missileLaunch') || null;
  } catch (_) { launchAnim = null; }

  // spawn flame/smoke puffs at the real (animated) nozzle position
  const originX = base.left + TAIL_X * W;
  const originY = base.top + TAIL_Y * H;
  const start = performance.now();
  let emitted = 0;
  const count = Math.round(durMs / 14);
  function frame(now) {
    if (!flightActive) return;
    let t = Math.min(1, (now - start) / durMs);
    if (launchAnim) {
      try {
        const ct = Number(launchAnim.currentTime);
        if (isFinite(ct)) t = Math.min(1, Math.max(0, ct / durMs));
      } catch (_) { /* keep wall-clock estimate */ }
    }
    // actual interpolated transform matrix of the rig (translate + rotate around nozzle)
    let a = 1, b = 0, e = 0, f = 0;
    const m = getComputedStyle(rig).transform;
    if (m && m !== 'none') {
      const mm = m.match(/matrix\(([^)]+)\)/);
      if (mm) {
        const n = mm[1].split(',');
        a = +n[0]; b = +n[1]; e = +n[4]; f = +n[5];
      }
    }
    const len = Math.hypot(a, b) || 1;
    const bx = -a / len, by = -b / len; // exhaust direction (opposite the nose)
    const tailX = originX + e, tailY = originY + f;
    const due = Math.min(count, Math.ceil(t * count) + 1);
    while (emitted < due) {
      emitted++;
      if (t < 0.97 && tailX < vw + 6) {
        // steady mix: 2 fire puffs, 2 smoke puffs, 2 sparks per 6 emissions
        const mod = emitted % 6;
        const kind = (mod === 0 || mod === 3) ? 'smoke' : (mod === 1 || mod === 4) ? 'spark' : 'fire';
        // spawn behind the nozzle (at the flame tip), not on the metal
        const back = kind === 'spark'
          ? W * (0.005 + Math.random() * 0.05)
          : kind === 'smoke' ? W * (0.075 + Math.random() * 0.09) : W * (0.03 + Math.random() * 0.05);
        spawnPuff(tailX + bx * back, tailY + by * back, bx, by, kind);
      }
    }
    if (t < 1) flightRAF = requestAnimationFrame(frame);
    else finishFlight();
  }
  flightRAF = requestAnimationFrame(frame);
  flightEndTimer = setTimeout(() => { if (flightActive) finishFlight(); }, durMs + 400);
  return true;
}

/* ---------------- boot ---------------- */
renderHeader();
renderConn();
const fontsReady = (document.fonts && document.fonts.ready)
  ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))])
  : Promise.resolve();
let revealed = false;
function finishBoot() {
  if (revealed) return;
  revealed = true;
  clearTimeout(safetyTimer);
  fontsReady
    .then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    .then(() => app.classList.remove('is-loading'));
}

async function boot() {
  let hasBg = false;
  try {
    const info = await fetchAssets();
    const assets = (info && info.assets) || {};
    const layers = (info && info.layers) || {};
    const opt = (info && info.opt) || {};
    assetUrls.weaponOpt = opt.weapons || {};
    const bg = assets['menu-bg'];
    const jet = assets['hero-jet'];
    // armory background: prefer WebP derivative, keep the original as fallback
    const shopUrl = optUrl(opt, 'shop-bg') || (assets['shop-bg'] && assets['shop-bg'].url) || '';
    if (shopUrl) { assetInfo['shop-bg'] = true; assetUrls.shopBg = shopUrl; }
    const bgUrl = optUrl(opt, 'menu-bg') || (bg && bg.url) || '';
    if (bgUrl) {
      hasBg = await loadFirst(bgImg, [bgUrl, bg && bg.url]);
      if (hasBg) { app.classList.add('has-bg'); assetInfo['menu-bg'] = true; assetUrls.menuBg = bgUrl; }
    }
    if (jet && jet.url) {
      // preferred: split layers (jet body + separate missile) so the missile can launch on entry
      const bodyL = layers && layers.heroJetBody;
      const misL = layers && layers.heroMissile;
      if (bodyL && bodyL.url && misL && misL.url && missileRig && missileLayer) {
        const [okBody, okMis] = await Promise.all([
          loadFirst(heroImg, [layerOptUrl(opt, 'heroJetBody'), bodyL.url]),
          loadFirst(missileLayer, [layerOptUrl(opt, 'heroMissile'), misL.url]),
        ]);
        if (okBody && okMis) {
          app.classList.add('has-jet', 'has-split');
          assetInfo['hero-jet'] = true;
          splitReady = true;
        } else {
          // stale / half-generated layers: fall back to the single hero image
          if (okMis) missileLayer.removeAttribute('src');
        }
      }
      if (!splitReady) {
        const okUrl = await loadFirst(heroImg, [optUrl(opt, 'hero-jet'), jet.url]);
        if (okUrl) { app.classList.add('has-jet', 'has-plain-jet'); assetInfo['hero-jet'] = true; }
      }
    }
  } catch (e) { /* fall through to the 3D / CSS backdrop */ }
  if (!hasBg) await initScene();
  finishBoot();
  // fire the missile as soon as the menu reveal starts (the boot fade is 0.38s)
  if (splitReady && !reduceMotion.matches) scheduleLaunch(480);
  prewarmArmory();
}
const safetyTimer = setTimeout(finishBoot, 3400); // never leave the splash stuck
boot();

// expose for debugging / testing
window.__SP__ = {
  get state() { return state; },
  get scene() { return scene; },
  get splitReady() { return splitReady; },
  get flightActive() { return flightActive; },
  get gyro() { return { introDone: GYRO.introDone, cur: { ...GYRO.cur }, target: { ...GYRO.target }, base: GYRO.base && { ...GYRO.base } }; },
  assets: assetInfo,
  get armory() { return armory; },
  openArmory, closeArmory, openModal, closeModal, showToast,
  replayMissile: () => launchMissile(),
  launchMissile,
};
