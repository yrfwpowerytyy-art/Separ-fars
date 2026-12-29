// زرادخانهٔ «سپرِ پارس» — آشیانهٔ سه‌بعدی (GLB) + مدل سلاح، پنل فشردهٔ ویژگی‌ها در چپ،
// نوار تصویرمحور پایین، خرید با تأیید. همهٔ قیمت‌ها/سکه‌ها/مالکیت از همان منطق ذخیره‌سازی قبلی می‌آید.
import { WEAPONS, CATEGORIES, WEAPONS_BY_ID, weaponsIn, PRICES_ARE_PLACEHOLDER } from './armory-data.js';

const SVG = {
  grid: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="13" y="4" width="7" height="7" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="4" y="13" width="7" height="7" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="13" y="13" width="7" height="7" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
  jet: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12l-6-1.6L11.6 4h-2l1.2 6.4L5 9.4l-1.4-2H2.2l.8 4.6-.8 4.6h1.4l1.4-2 5.8-1V20h2l3.4-6.4L21 12z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  missile: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 3.5c2.6.4 4.9 2 6 4.9-2.3 1.2-4.3 2.9-5.8 5L8 20.1l-1.6-1.6 4.9-6.6c2-1.6 3.6-3.6 4.4-5.9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M9.5 12.2l2.4 2.4M6.2 15.6l2.3 2.3M4 20l2.2-2.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  mine: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="6.6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 6.4V2.8M12 2.8l-1.7 1.7M12 2.8l1.7 1.7M18.6 13H22M5.4 13H2M16.6 8.4l2.5-2.5M7.4 8.4 4.9 5.9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  coin: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 6.6l1.8 3.6 4 .6-2.9 2.8.7 4-3.6-1.9-3.6 1.9.7-4-2.9-2.8 4-.6z" fill="currentColor"/></svg>',
};
const CAT_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
const ALL = { id: 'all', label: 'همه', single: 'سامانه', en: 'ALL', icon: 'grid' };
const reduceMotion = (typeof window.matchMedia === 'function')
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false };

/* ------------------------------------------------------------------
   نوارهای ویژگی: فقط از اعداد موجود در همان ردیف specs ساخته می‌شوند.
   هر عدد به یکای پایه تبدیل و با بزرگ‌ترین مقدار «همان ویژگی در همان دسته»
   سنجیده می‌شود؛ اگر ویژگی در دسته یگانه باشد، با بزرگ‌ترین عدد هم‌خانواده
   در همان دسته سنجیده می‌شود. ردیف بدون عدد → بدون نوار (چیزی ساخته نمی‌شود).
   ------------------------------------------------------------------ */
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const UNIT_INFO = [
  // [الگو، بُعد، ضریب تبدیل به یکای پایه]
  [/^(km\/h|kmh|کیلومتر\s*بر\s*ساعت)$/i, 'speed', 1],
  [/^(ماخ|mach)$/i, 'speed', 1225],
  [/^(km|کیلومتر)$/i, 'length', 1000],
  [/^(سانتی[\u200c]?متر|cm)$/i, 'length', 0.01],
  [/^(میلی[\u200c]?متر|mm)$/i, 'length', 0.001],
  [/^(متر|m)$/i, 'length', 1],
  [/^(کیلو[\u200c]?گرم|kg)$/i, 'mass', 1],
  [/^(تن|ton)$/i, 'mass', 1000],
  [/^(گرم|g)$/i, 'mass', 0.001],
  [/^(نفر)$/i, 'count', 1],
  [/^(درصد|%)$/i, 'percent', 1],
];
const clampPct = (v) => Math.max(6, Math.min(100, Math.round(v)));
const baseSpecKey = (k) => String(k).replace(/\([^)]*\)/g, '').replace(/（[^）]*）/g, '').trim();

function parseSpecNumber(raw) {
  let t = String(raw || '');
  t = t.replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d))).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  t = t.replace(/٫/g, '.').replace(/[٬،,]/g, '');
  const re = /(\d+(?:\.\d+)?)\s*(?:تا|–|—|-)\s*(\d+(?:\.\d+)?)?\s*([A-Za-z\u0600-\u06FF%\/\u200c]+)?|(\d+(?:\.\d+)?)\s*([A-Za-z\u0600-\u06FF%\/\u200c]+)?/g;
  let m;
  while ((m = re.exec(t))) {
    const n1 = parseFloat(m[1] != null ? m[1] : m[4]);
    let n2 = null, unit = (m[3] || m[5] || '').trim();
    if (m[1] != null && m[2] != null) n2 = parseFloat(m[2]);
    if (!isFinite(n1) || !unit) continue;
    const info = UNIT_INFO.find(([ure]) => ure.test(unit));
    if (!info) continue;
    const val = (n2 != null && isFinite(n2)) ? (n1 + n2) / 2 : n1;
    return { num: val * info[2], dim: info[1] };
  }
  return null;
}

const FEATURE_META = (() => {
  const parsed = {}, gmax = {}, gcount = {}, dmax = {};
  for (const w of WEAPONS) {
    parsed[w.id] = (w.specs || []).map(([k, v]) => {
      const p = parseSpecNumber(v);
      if (!p) return null;
      const gk = w.category + '|' + baseSpecKey(k) + '|' + p.dim;
      const dk = w.category + '|' + p.dim;
      gmax[gk] = Math.max(gmax[gk] || 0, p.num);
      gcount[gk] = (gcount[gk] || 0) + 1;
      dmax[dk] = Math.max(dmax[dk] || 0, p.num);
      return { p, gk, dk };
    });
  }
  const out = {};
  for (const w of WEAPONS) {
    const rows = parsed[w.id];
    const pcts = rows.map((x) => {
      if (!x) return null;
      const den = (gcount[x.gk] >= 2 ? gmax[x.gk] : dmax[x.dk]) || x.p.num;
      return clampPct((x.p.num / den) * 100);
    });
    let bestIdx = -1, best = -1;
    pcts.forEach((p, i) => { if (p != null && p > best) { best = p; bestIdx = i; } });
    out[w.id] = pcts.map((p, i) => ({ pct: p, gold: p != null && i === bestIdx }));
  }
  return out;
})();

export function createArmory(ctx) {
  const { getState, persist, refreshHeader, audio, vibrate, toast, faNum, esc, onOpen, onClose } = ctx;
  const weaponOpt = ctx.weaponOpt || {};
  const $ = (id) => document.getElementById(id);
  const root = $('armory');
  const bgImg = $('armBg');
  const chipsEl = $('armChips');
  const strip = $('armStrip');
  const stripWrap = $('armStripWrap');
  const stage = $('armStage');
  let canvas = $('armCanvas');
  const panel = $('armPanel');
  const panelScroll = $('armPanelScroll');
  const buyBox = $('armBuyBox');
  const titleEl = $('armTitle');
  const kickerEl = $('armKicker');
  const coinsEl = $('armCoins');
  const priceEl = $('armPrice');
  const buyBtn = $('armBuy');
  const autoBtn = null;
  const catTag = $('armCatTag');
  const stageName = $('armStageName');
  const fallbackEl = $('armFallback');
  const fallbackImg = $('armFallbackImg');
  const loadEl = $('armLoad');
  const envErrEl = $('armEnvErr');
  const envRetryBtn = $('armEnvRetry');
  const buyDialog = $('buyDialog');
  const buyOk = $('buyOk');
  const buyCancel = $('buyCancel');

  let filter = 'all';
  let mode = 'browse';
  let currentId = null;
  let viewer = null;
  let viewerLoading = null;
  let viewerToken = 0;
  let viewerBroken = false;
  let onContextLost = null;
  let auto = true;
  let lastFocus = null;
  let buyOpen = false;
  let layoutRaf = 0;

  /* ---------------- helpers ---------------- */
  const isOpen = () => root.classList.contains('open');
  const isOwned = (id) => { const s = getState(); return Array.isArray(s.owned) && s.owned.includes(id); };
  const listFor = (f) => (f === 'all' ? WEAPONS : weaponsIn(f));
  const iconFor = (c) => SVG[c && c.icon] || SVG.jet;
  const optFor = (id) => weaponOpt[id + '-render'] || null;
  const artUrl = (w) => { const o = optFor(w.id); return (o && o.url) ? o.url : w.image; };
  const thumbUrl = (w) => {
    const o = optFor(w.id);
    return (o && ((o.thumb && o.thumb.url) || o.url)) || w.image;
  };
  const costText = (n) => faNum(n) + ' سکه';

  function renderCoins() { coinsEl.textContent = faNum(getState().coins); }

  /* ---------------- category chips (compact floating row) ---------------- */
  function renderRail() {
    const counts = { all: WEAPONS.length };
    for (const c of CATEGORIES) counts[c.id] = weaponsIn(c.id).length;
    const items = [ALL, ...CATEGORIES];
    chipsEl.innerHTML = items.map((c) => {
      const on = c.id === filter;
      return `<button class="arm-chip ${on ? 'is-on' : ''}" data-cat="${c.id}" type="button" role="tab" aria-selected="${on}" title="${esc(c.label)}">
        <span class="ac-ic" aria-hidden="true">${iconFor(c)}</span>
        <b>${esc(c.label)}</b>
        <i class="ac-count" aria-label="${faNum(counts[c.id])} مورد">${faNum(counts[c.id])}</i>
      </button>`;
    }).join('');
  }

  /* ---------------- bottom equipment strip (image-first) ---------------- */
  function cardHTML(w) {
    const cat = CAT_LABEL[w.category] || {};
    const owned = isOwned(w.id);
    const active = w.id === currentId;
    const art = thumbUrl(w);
    const fb = art !== w.image;
    return `<button class="arm-card ${active ? 'is-active' : ''} ${owned ? 'is-owned' : ''}" data-id="${w.id}" type="button" role="option" aria-selected="${active}" aria-label="${esc(w.name)}${owned ? ' — در اختیار' : ' — ' + faNum(w.price) + ' سکه'}" title="${esc(w.full)}">
      <span class="ac-media">
        <img src="${esc(art)}" alt="" loading="lazy" decoding="async" draggable="false"${fb ? ` data-fallback data-orig="${esc(w.image)}"` : ''} onerror="if(this.dataset.fb){this.closest('.ac-media').classList.add('noimg');}else{this.dataset.fb='1';this.src=this.dataset.orig||'';}">
        <i class="ac-ph" aria-hidden="true">${iconFor(cat)}</i>
        ${owned ? '<span class="ac-owned">در اختیار</span>' : ''}
        <span class="ac-price">${owned ? 'در زرادخانه' : costText(w.price)}</span>
      </span>
      <span class="ac-info"><b class="ac-name">${esc(w.name)}</b></span>
    </button>`;
  }

  function scrollActiveIntoView(instant = false) {
    if (!currentId) return;
    const el = strip.querySelector(`.arm-card[data-id="${currentId}"]`);
    if (!el || !el.scrollIntoView) return;
    try {
      el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: (instant || reduceMotion.matches) ? 'auto' : 'smooth' });
    } catch (_) { try { el.scrollIntoView(false); } catch (__) {} }
  }

  function renderStrip(opts = {}) {
    const list = listFor(filter);
    strip.innerHTML = list.map(cardHTML).join('');
    if (opts.toStart) requestAnimationFrame(() => { strip.scrollLeft = 0; });
    else requestAnimationFrame(() => scrollActiveIntoView(opts.instant));
  }

  /* ---------------- features panel (left) ---------------- */
  function featureRows(w) {
    const meta = FEATURE_META[w.id] || [];
    return (w.specs || []).map(([k, v], i) => {
      const m = meta[i];
      const hasBar = m && m.pct != null;
      const cls = 'ap-spec' + (hasBar ? (m.gold ? ' is-gold' : '') : ' no-bar');
      return `<div class="${cls}">
        <div class="ap-spec-top"><span class="ap-spec-k">${esc(k)}</span><b class="ap-spec-v">${esc(v)}</b></div>
        ${hasBar ? `<i class="ap-bar" aria-hidden="true"><i style="width:${m.pct}%"></i></i>` : ''}
      </div>`;
    }).join('');
  }

  function featureRowsCompact(w) {
    const meta = FEATURE_META[w.id] || [];
    const allSpecs = w.specs || [];
    // فقط ۴ مشخصهٔ اصلی: سرعت، وزن کلاهک، بُرد، قدرت
    const wantedKeys = ['سرعت', 'سرعت بیشینه', 'وزن کلاهک', 'بُرد', 'قدرت'];
    const specs = allSpecs.filter(([k]) => wantedKeys.some(wk => k.includes(wk))).slice(0, 4);
    if (!specs.length) return '<p class="ap-no-specs">بدون مشخصات فنی</p>';
    return specs.map(([k, v], i) => {
      const m = meta[i];
      const pct = m && m.pct != null ? m.pct : 50;
      const gold = m && m.gold;
      return `<div class="ap-spec-c ${gold ? 'is-gold' : ''}">
        <span class="ap-spec-ck">${esc(k)}</span>
        <b class="ap-spec-cv">${esc(v)}</b>
        <i class="ap-bar-c"><i style="width:${pct}%"></i></i>
      </div>`;
    }).join('');
  }

  function panelHTML(w) {
    const more = (w.more || []).map(([k, v]) => `<div class="ap-row"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
    return `
      <div class="ap-specs-compact">${featureRowsCompact(w)}</div>
      <details class="ap-details">
        <summary>جزئیات</summary>
        <p class="ap-desc">${esc(w.desc)}</p>
        <dl class="ap-more">${more}</dl>
      </details>
    `;
  }

  function fillPanel(w) {
    panelScroll.innerHTML = panelHTML(w);
    panelScroll.scrollTop = 0;
    titleEl.textContent = 'زرادخانه';
    const cat = CAT_LABEL[w.category] || {};
    kickerEl.textContent = `${cat.label || ''} · ${w.code}`;
    catTag.textContent = cat.label || 'سامانه';
    stageName.innerHTML = `<b>${esc(w.name)}</b>`;
    updateBuy();
  }

  function updateBuy() {
    const w = WEAPONS_BY_ID[currentId];
    if (!w) return;
    buyBtn.classList.remove('is-bought');
    const owned = isOwned(w.id);
    const coins = Number(getState().coins) || 0;
    const short = w.price - coins;
    priceEl.textContent = faNum(w.price);
    buyBtn.classList.toggle('is-owned', owned);
    buyBtn.classList.toggle('is-poor', !owned && short > 0);
    buyBtn.disabled = owned || short > 0;
    buyBtn.textContent = owned ? 'دارید' : (short > 0 ? `کمبود ${faNum(short)}` : 'خرید');
    buyBtn.title = owned
      ? 'این سلاح در زرادخانهٔ شماست'
      : (short > 0 ? `${faNum(short)} سکهٔ دیگر لازم است` : `خرید «${w.name}»`);
    if (buyOpen) refreshBuyDialog();
  }

  /* ---------------- layout ↔ viewer focus sync ---------------- */
  function scheduleLayout() {
    if (layoutRaf) return;
    layoutRaf = requestAnimationFrame(() => { layoutRaf = 0; syncLayout(); });
  }

  /** کادر آزاد صحنه (راست پنل ویژگی‌ها، زیر چیپ‌ها، بالای پنل خرید) را به CSS و نمایشگر می‌دهد */
  function syncLayout() {
    if (!isOpen() || !stage) return;
    const sw = stage.clientWidth || window.innerWidth || 1;
    const sh = stage.clientHeight || window.innerHeight || 1;
    const pr = panel.getBoundingClientRect();
    const cr = chipsEl.getBoundingClientRect();
    const br = buyBox.getBoundingClientRect();
    const fl = Math.max(60, Math.min(pr.right + 8, sw - 150));
    const fr = 8;
    const ftBase = cr.bottom + 4;
    // کلاس CSS حالت‌ها (بارگذاری/خطای محیط/جایگزین) از بالای کادر آزاد شروع می‌شود؛
    // اگر کادر خطای محیط باز باشد، کادربندی مدل از زیر همان کادر حساب می‌شود
    // (بدون اینکه --f-t را جابه‌جا کنیم تا تداخل/حلقهٔ چیدمان پیش نیاید).
    let ftView = ftBase;
    if (!envErrEl.hidden) {
      const er = envErrEl.getBoundingClientRect();
      if (er.height) ftView = Math.max(ftView, er.bottom + 3);
    }
    const fb = Math.max(70, sh - br.top + 4);
    const cx = (fl + (sw - fr)) / 2;
    const cy = (ftView + (sh - fb)) / 2;
    root.style.setProperty('--f-l', fl.toFixed(1) + 'px');
    root.style.setProperty('--f-r', fr + 'px');
    root.style.setProperty('--f-t', ftBase.toFixed(1) + 'px');
    root.style.setProperty('--f-b', fb.toFixed(1) + 'px');
    root.style.setProperty('--f-cx', cx.toFixed(1) + 'px');
    root.style.setProperty('--f-cy', cy.toFixed(1) + 'px');
    if (viewer && viewer.setFocus) {
      try { viewer.setFocus({ x0: fl / sw, y0: ftView / sh, x1: (sw - fr) / sw, y1: (sh - fb) / sh }); } catch (_) {}
    }
  }

  /* ---------------- overlays: loading / environment error / WebGL fallback ---------------- */
  function setLoad(on) {
    if (loadEl) loadEl.hidden = !on;
  }
  function setEnvErr(on) {
    if (!envErrEl) return;
    const changed = envErrEl.hidden === !!on;
    envErrEl.hidden = !on;
    if (changed) scheduleLayout();
  }
  function setFallback(on, w, kind = 'broken') {
    fallbackEl.hidden = !on;
    stage.classList.toggle('has-fallback', !!on);
    fallbackEl.classList.toggle('is-broken', !!on && kind === 'broken');
    if (on && w) {
      const src = artUrl(w);
      if (fallbackImg.getAttribute('src') !== src) fallbackImg.src = src;
      fallbackImg.alt = w.full;
    }
    if (on) scheduleLayout();
  }

  /* ---------------- 3D viewer (lazy Three.js; hangar GLB loaded once per viewer) ---------------- */
  function viewerQuality() {
    const q = getState().settings && getState().settings.quality;
    return (!q || q === 'auto') ? 'auto' : q;
  }

  function handleEnvState(state) {
    if (state === 'loading') { setEnvErr(false); setLoad(true); }
    else if (state === 'ready') { setLoad(false); setEnvErr(false); }
    else if (state === 'error') { setLoad(false); setEnvErr(true); }
    scheduleLayout();
  }

  function destroyViewer() {
    viewerToken++;
    const old = viewer;
    viewer = null;
    if (onContextLost) { try { canvas.removeEventListener('webglcontextlost', onContextLost, false); } catch (_) {} onContextLost = null; }
    if (old) { try { old.dispose(); } catch (_) {} }
    // پس از forceContextLoss، همان بوم دیگر زمینهٔ WebGL سالمی برای بازکردن بعدی نمی‌دهد؛
    // بوم را با نمونه‌ای تازه جایگزین می‌کنیم تا هر بار زرادخانه باز شد، نمایشگر نو ساخته شود.
    try {
      const fresh = canvas.cloneNode(false);
      if (canvas.parentNode) canvas.parentNode.replaceChild(fresh, canvas);
      canvas = fresh;
    } catch (_) {}
    viewerLoading = null;
    stage.classList.remove('has-viewer');
  }

  function showBroken(w) {
    viewerBroken = true;
    destroyViewer();
    setLoad(false);
    setEnvErr(false);
    setFallback(true, w || WEAPONS_BY_ID[currentId], 'broken');
    syncLayout();
  }

  async function ensureViewer(w) {
    if (viewerBroken) { setLoad(false); setEnvErr(false); setFallback(true, w, 'broken'); return; }
    if (!viewer && !viewerLoading) {
      const token = ++viewerToken;
      if (w) setLoad(true);
      viewerLoading = import('./armory-viewer.js').then((mod) => {
        if (token !== viewerToken || !isOpen() || viewerBroken) return null;
        if (!viewer) {
          let inst;
          try {
            inst = new mod.ArmoryViewer(canvas, { onEnvState: handleEnvState });
          } catch (err) {
            console.warn('[separ-pars] armory viewer unavailable', err);
            viewerBroken = true;
            setLoad(false);
            setFallback(true, WEAPONS_BY_ID[currentId], 'broken');
            return null;
          }
          viewer = inst;
          inst.setAuto(auto);
          inst.setQuality(viewerQuality());
          onContextLost = (e) => {
            e.preventDefault();
            showBroken(WEAPONS_BY_ID[currentId]);
          };
          canvas.addEventListener('webglcontextlost', onContextLost, false);
          syncLayout();
        }
        return viewer;
      }).catch((err) => {
        console.warn('[separ-pars] armory viewer unavailable', err);
        if (token === viewerToken) {
          viewerBroken = true;
          setLoad(false);
          setFallback(true, WEAPONS_BY_ID[currentId], 'broken');
        }
        return null;
      }).finally(() => { if (token === viewerToken) viewerLoading = null; });
    }
    if (viewerLoading) await viewerLoading;
    if (!viewer || viewerBroken || !isOpen()) return;
    const cur = WEAPONS_BY_ID[currentId];
    if (!cur) return;
    try {
      setFallback(false);
      stage.classList.add('has-viewer');
      viewer.setWeapon(cur);
      viewer.setAuto(auto);
      viewer.start();
      syncLayout();
    } catch (err) {
      console.warn('[separ-pars] armory model failed', err);
      showBroken(cur);
    }
  }

  function updateAutoBtn() {
    if (!autoBtn) return;
    autoBtn.setAttribute('aria-pressed', String(auto));
    const st = autoBtn.querySelector('.tool-state');
    if (st) st.textContent = auto ? 'روشن' : 'خاموش';
    autoBtn.title = auto ? 'چرخش خودکار روشن است' : 'چرخش خودکار خاموش است';
  }

  /* ---------------- modes ---------------- */
  function goBrowse(silent = false) {
    mode = 'browse';
    currentId = null;
    if (viewer) viewer.stop();
    if (!silent) audio.ui('back');
    titleEl.textContent = 'زرادخانه';
    kickerEl.textContent = 'زرادخانهٔ سپرِ پارس';
    catTag.textContent = 'سامانه';
    stageName.innerHTML = '';
    panelScroll.innerHTML = `<div class="ap-empty"><b>یک تجهیز را انتخاب کن</b><p>از نوار تصویرمحور پایین یا نشانگرهای کنار مدل، تجهیز مورد نظر را برگزین تا ویژگی‌ها، مدل سه‌بعدی و قیمت آن را ببینی.</p></div>`;
    panelScroll.scrollTop = 0;
    priceEl.textContent = '—';
    buyBtn.disabled = true;
    buyBtn.classList.remove('is-owned', 'is-poor', 'is-bought');
    buyBtn.textContent = 'خرید و افزودن';
    setLoad(false);
    setEnvErr(false);
    setFallback(false);
    stage.classList.remove('has-viewer');
    renderStrip();
    scheduleLayout();
  }

  function openDetail(id, opts = {}) {
    const w = WEAPONS_BY_ID[id];
    if (!w) return;
    const firstOpen = mode !== 'detail';
    currentId = id;
    mode = 'detail';
    if (!opts.silent && firstOpen) audio.ui('tap');
    if (!opts.quiet) vibrate(6);
    closeBuyDialog(true);
    fillPanel(w);
    renderStrip(opts);
    ensureViewer(w);
    // انتقال ملایم هنگام تعویض تجهیز (صحنه + پنل)
    if (!opts.first && !reduceMotion.matches) {
      for (const el of [stage, panel]) { el.classList.remove('is-swap'); void el.offsetWidth; el.classList.add('is-swap'); }
    }
    requestAnimationFrame(() => {
      renderCoins();
      syncLayout();
      if (viewer && viewer.refresh) viewer.refresh();
    });
  }

  function stepDetail(dir) {
    const list = listFor(filter);
    const idx = list.findIndex((w) => w.id === currentId);
    if (idx < 0 || list.length < 2) return;
    const n = (idx + dir + list.length) % list.length;
    openDetail(list[n].id, { silent: true });
  }

  /* ---------------- buying (confirmation dialog; in-game coins only) ---------------- */
  function refreshBuyDialog() {
    const w = WEAPONS_BY_ID[currentId];
    if (!w) return;
    const st = getState();
    $('buyText').textContent = `«${w.name}» را با ${costText(w.price)} از زرادخانه می‌خری؟`;
    $('buyPrice').textContent = costText(w.price);
    $('buyHave').textContent = costText(st.coins || 0);
    $('buyLeft').textContent = costText(Math.max(0, (st.coins || 0) - w.price));
    $('buyTitle').textContent = `خرید ${w.name}`;
    const okAfford = (st.coins || 0) >= w.price;
    buyOk.disabled = !okAfford;
    buyOk.textContent = okAfford ? 'تأیید و خرید' : 'سکه کافی نیست';
  }
  function openBuyDialog() {
    const w = WEAPONS_BY_ID[currentId];
    if (!w || isOwned(w.id)) return;
    const st = getState();
    if ((Number(st.coins) || 0) < w.price) {
      toast(`سکه کافی نیست؛ ${faNum(w.price - (Number(st.coins) || 0))} سکهٔ دیگر لازم است.`);
      audio.ui('back'); vibrate(10);
      return;
    }
    buyOpen = true;
    refreshBuyDialog();
    buyDialog.classList.add('open');
    buyDialog.setAttribute('aria-hidden', 'false');
    // focus after the dialog's visibility transition has actually started
    setTimeout(() => { if (buyOpen) { try { buyCancel.focus({ preventScroll: true }); } catch (_) {} } }, 50);
  }
  function closeBuyDialog(silent = false) {
    if (!buyOpen) return;
    buyOpen = false;
    buyDialog.classList.remove('open');
    buyDialog.setAttribute('aria-hidden', 'true');
    if (!silent) {
      audio.ui('back');
      try { buyBtn.focus({ preventScroll: true }); } catch (_) {}
    }
  }
  function confirmBuy() {
    const w = WEAPONS_BY_ID[currentId];
    if (!w || isOwned(w.id)) { closeBuyDialog(true); return; }
    const st = getState();
    const coins = Number(st.coins) || 0;
    if (coins < w.price) {
      closeBuyDialog(true);
      toast(`سکه کافی نیست؛ ${faNum(w.price - coins)} سکهٔ دیگر لازم است.`);
      audio.ui('back'); vibrate(10);
      updateBuy();
      return;
    }
    closeBuyDialog(true);
    st.coins = coins - w.price;
    if (!Array.isArray(st.owned)) st.owned = [];
    st.owned.push(w.id);
    persist();
    refreshHeader();
    renderCoins();
    renderStrip({ instant: true });
    // keep the open panel in sync (ownership badge) without resetting its scroll
    const ownBadge = panelScroll.querySelector('.ap-own');
    if (ownBadge) {
      ownBadge.textContent = 'در اختیار شما';
      ownBadge.classList.add('is-owned');
    }
    updateBuy();
    buyBtn.classList.remove('is-bought'); void buyBtn.offsetWidth; buyBtn.classList.add('is-bought');
    audio.ui('heavy');
    vibrate(22);
    toast(`«${w.name}» به زرادخانه اضافه شد`);
    try { buyBtn.focus({ preventScroll: true }); } catch (_) {}
  }

  /* ---------------- open / close ---------------- */
  function applyBg(url) {
    if (!url) return;
    bgImg.onerror = () => { bgImg.onerror = null; bgImg.src = 'assets/armory-bg.svg'; };
    if (bgImg.getAttribute('src') !== url) bgImg.src = url;
  }
  function open() {
    if (isOpen()) return;
    lastFocus = document.activeElement;
    root.classList.add('open');
    root.setAttribute('aria-hidden', 'false');
    buyOpen = false;
    buyDialog.classList.remove('open');
    buyDialog.setAttribute('aria-hidden', 'true');
    viewerBroken = false; // fresh session: try WebGL again
    setFallback(false);
    setEnvErr(false);
    setLoad(false);
    renderRail();
    renderCoins();
    updateAutoBtn();
    const list = listFor(filter);
    if (list.length) {
      openDetail(list[0].id, { silent: true, quiet: true, first: true, instant: true, toStart: true });
    } else {
      goBrowse(true);
      renderStrip();
    }
    if (onOpen) { try { onOpen(); } catch (_) {} }
    requestAnimationFrame(() => {
      syncLayout();
      const f = root.querySelector('#armBack');
      if (f) { try { f.focus({ preventScroll: true }); } catch (_) {} }
    });
  }
  function close() {
    if (!isOpen()) return;
    closeBuyDialog(true);
    if (viewer) { try { viewer.stop(); } catch (_) {} }
    root.classList.remove('open');
    root.setAttribute('aria-hidden', 'true');
    destroyViewer(); // free Three.js/WebGL resources (hangar GLB + weapon) while the menu is showing
    setFallback(false);
    setLoad(false);
    setEnvErr(false);
    audio.ui('back');
    if (onClose) { try { onClose(); } catch (_) {} }
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (_) {} }
  }

  /* ---------------- events ---------------- */
  chipsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b || !b.dataset.cat) return;
    const next = b.dataset.cat;
    if (next === filter) return;
    filter = next;
    audio.ui('tap'); vibrate(6);
    renderRail();
    scheduleLayout();
    const list = listFor(filter);
    if (!list.length) { goBrowse(true); return; }
    if (!list.some((w) => w.id === currentId)) {
      mode = 'browse'; // force fresh selection animation path
      openDetail(list[0].id, { silent: true, first: true, toStart: true, instant: true });
    } else {
      renderStrip({ toStart: true, instant: true });
      updateBuy();
    }
  });

  strip.addEventListener('click', (e) => {
    const card = e.target.closest('.arm-card');
    if (!card) return;
    const id = card.dataset.id;
    if (mode === 'detail' && id === currentId) return;
    openDetail(id);
  });

  // mouse wheel / trackpad vertical scroll → horizontal strip
  strip.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    // RTL strip: reducing scrollLeft moves toward the next (left-side) cards
    strip.scrollLeft -= e.deltaY * 0.85;
    e.preventDefault();
  }, { passive: false });

  $('armBack').addEventListener('click', () => close());
  $('armPrev').addEventListener('click', () => stepDetail(-1));
  $('armNext').addEventListener('click', () => stepDetail(1));
  buyBtn.addEventListener('click', () => openBuyDialog());
  buyOk.addEventListener('click', () => confirmBuy());
  buyCancel.addEventListener('click', () => closeBuyDialog());
  buyDialog.addEventListener('click', (e) => {
    if (e.target.closest('[data-buy-cancel]')) { closeBuyDialog(); return; }
    if (e.target === buyDialog) closeBuyDialog();
  });
  $('armReset').addEventListener('click', () => { if (viewer) { viewer.resetView(); audio.ui('toggle'); } });
  autoBtn.addEventListener('click', () => {
    auto = !auto;
    updateAutoBtn();
    if (viewer) viewer.setAuto(auto);
    audio.ui('toggle'); vibrate(5);
  });
  $('armRetry').addEventListener('click', () => {
    viewerBroken = false;
    setFallback(false);
    const w = WEAPONS_BY_ID[currentId];
    if (w) ensureViewer(w);
  });
  if (envRetryBtn) envRetryBtn.addEventListener('click', () => {
    audio.ui('tap'); vibrate(5);
    if (viewer && viewer.reloadEnvironment) {
      setEnvErr(false);
      setLoad(true);
      viewer.reloadEnvironment();
    } else {
      const w = WEAPONS_BY_ID[currentId];
      if (w) ensureViewer(w);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    const modalOpen = document.getElementById('modalRoot').classList.contains('open');
    if (e.key === 'Escape' && !modalOpen) {
      e.preventDefault();
      if (buyOpen) { closeBuyDialog(); return; }
      close();
      return;
    }
    if (buyOpen) {
      if (e.key === 'Tab') {
        // keep focus inside the confirmation sheet
        const f = [buyOk, buyCancel].filter((b) => !b.disabled);
        if (f.length) {
          const idx = f.indexOf(document.activeElement);
          const n = e.shiftKey ? (idx - 1 + f.length) % f.length : (idx + 1) % f.length;
          e.preventDefault(); f[n].focus();
        }
      }
      return;
    }
    if (mode === 'detail' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const list = listFor(filter);
      const idx = list.findIndex((w) => w.id === currentId);
      if (idx >= 0 && list.length > 1) {
        e.preventDefault();
        const n = e.key === 'ArrowLeft' ? (idx + 1) % list.length : (idx - 1 + list.length) % list.length;
        openDetail(list[n].id, { silent: true });
      }
    }
  });

  window.addEventListener('resize', scheduleLayout);
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(scheduleLayout);
    ro.observe(root); ro.observe(chipsEl); ro.observe(buyBox); ro.observe(panel);
  }

  updateAutoBtn();

  return {
    open, close, isOpen,
    applyBg,
    applyQuality: () => { if (viewer) viewer.setQuality(viewerQuality()); },
    refreshWallet: () => { renderCoins(); if (isOpen()) { renderStrip(); updateBuy(); } },
    resetView: () => { if (viewer) viewer.resetView(); },
    get mode() { return mode; },
    get currentId() { return currentId; },
    get filter() { return filter; },
    get viewerBroken() { return viewerBroken; },
    get viewer() { return viewer; },
    get buyOpen() { return buyOpen; },
    get autoRotate() { return auto; },
    get envState() { return viewer ? viewer.envState : 'idle'; },
    get loadingShown() { return !!(loadEl && !loadEl.hidden); },
    get envErrorShown() { return !!(envErrEl && !envErrEl.hidden); },
    get focusRect() {
      return {
        l: parseFloat(root.style.getPropertyValue('--f-l')) || 0, t: parseFloat(root.style.getPropertyValue('--f-t')) || 0,
        b: parseFloat(root.style.getPropertyValue('--f-b')) || 0, cx: parseFloat(root.style.getPropertyValue('--f-cx')) || 0,
      };
    },
    openBuyDialog,
    setFilter: (f) => {
      if (f !== 'all' && !CATEGORIES.some((c) => c.id === f)) return;
      filter = f;
      if (isOpen()) {
        renderRail();
        scheduleLayout();
        const list = listFor(filter);
        if (list.length && !list.some((w) => w.id === currentId)) {
          mode = 'browse';
          openDetail(list[0].id, { silent: true, first: true, toStart: true, instant: true });
        } else renderStrip({ toStart: true, instant: true });
      }
    },
  };
}
