// تست زندهٔ زرادخانهٔ «سپرِ پارس» (نسخهٔ ۰.۷) — آشیانهٔ سه‌بعدی GLB + مدل سلاح
// پوشش: چیدمان موبایل‌لندسکیپ (۵۶۸×۳۲۰، ۶۴۰×۳۶۰، ۸۴۴×۳۹۰، ۱۲۸۰×۷۲۰)، فوکوس صحنه و عدم تداخل،
// کادربندی هر ۱۵ مدل، تعویض مدل بدون بارگذاری دوبارهٔ محیط، چرخش/زوم/بازنشانی،
// فیلتر دسته‌ها، پنل ویژگی‌ها با نوارهای نسبی، دیالوگ خرید، کمبود سکه، مالکیت، ماندگاری، بازنشانی،
// بارگذاری/خطای محیط/جایگزین WebGL، چرخهٔ آزادسازی منابع، و بررسی‌های داده/دارایی.
// اجرا: node shots/armory-test.cjs   (سرور روی 127.0.0.1:8790 روشن باشد)
// این دستگاه (لینوکس بدون GPU): ANGLE/EGL روی llvmpipe با کامپوزیت نرم‌افزاری.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.SP_BASE || 'http://127.0.0.1:8790';
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.resolve(__dirname);
const ARGS = (process.env.SP_ARGS || '--no-sandbox,--disable-dev-shm-usage,--use-gl=angle,--use-angle=gles-egl,--ignore-gpu-blocklist,--hide-scrollbars,--force-device-scale-factor=1,--disable-gpu-compositing,--disable-gpu-rasterization,--disable-oop-rasterization').split(',');
const IDS = ['f14', 'mig29', 'f4', 'su24', 'kowsar', 'fattah', 'kheibar', 'emad', 'sejjil', 'soumar', 'ym3', 'maham1', 'maham2', 'maham3', 'sadaf2'];
const PRICES = { f14: 2400, mig29: 2100, f4: 1900, su24: 2050, kowsar: 1600, fattah: 1150, kheibar: 950, emad: 900, sejjil: 1000, soumar: 800, ym3: 350, maham1: 480, maham2: 650, maham3: 700, sadaf2: 520 };
const IGNORE_GPU = /GPU stall|GL Driver Message|GroupMarkerNotSet|Automatic fallback to software WebGL/i;

const results = [];
let passCount = 0, failCount = 0;
function check(name, cond, extra = '') {
  const ok = !!cond;
  if (ok) passCount++; else failCount++;
  results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' :: ' + extra : ''}`);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' :: ' + String(extra).slice(0, 260) : ''}`);
}

(async () => {
  const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ARGS });
  const newPage = async (w, h, opts = {}, tag = `${w}x${h}`) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: w < 1100, hasTouch: true, locale: 'fa-IR', ...opts });
    const page = await ctx.newPage();
    const logs = [];
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { const t = m.text(); if (!IGNORE_GPU.test(t)) logs.push(`[${m.type()}] ${t.slice(0, 200)}`); } });
    page.on('pageerror', (e) => logs.push('PAGEERROR ' + String(e.message).slice(0, 240)));
    return { ctx, page, logs, tag };
  };
  const T = (ms) => ({ timeout: ms, polling: 150 });
  const waitFn = (page, fn, arg, timeout = 30000, polling = 150) => page.waitForFunction(fn, arg, { timeout, polling });
  const warm = async (page, timeout = 90000) => {
    await waitFn(page, () => window.__SP__ && !document.getElementById('app').classList.contains('is-loading'), null, timeout, 200);
    await page.waitForTimeout(250);
  };
  const openShopClick = (page) => page.evaluate(() => document.querySelector('[data-action="shop"]').click());
  const waitReady = async (page, timeout = 220000, settle = 400) => {
    await waitFn(page, () => {
      const a = window.__SP__.armory; const fb = document.getElementById('armFallback');
      const st = document.getElementById('armStage');
      return !!(a && a.viewer && a.viewer.envState === 'ready' && a.viewer.raw && fb.hidden && st.classList.contains('has-viewer') && document.getElementById('armLoad').hidden && document.getElementById('armEnvErr').hidden);
    }, null, timeout, 200);
    await page.waitForTimeout(settle);
  };
  const openArmory = async (page, timeout = 220000) => {
    await openShopClick(page);
    await waitFn(page, () => { const a = window.__SP__.armory; return a && a.isOpen() && a.currentId; }, null, 15000, 100);
    await waitReady(page, timeout);
  };
  const clickCard = async (page, id, timeout = 45000) => {
    await page.evaluate((id) => { const c = document.querySelector(`#armStrip .arm-card[data-id="${id}"]`); if (c) c.click(); }, id);
    await waitFn(page, (id) => { const a = window.__SP__.armory; return a && a.currentId === id; }, id, timeout, 120);
    await page.waitForTimeout(260);
  };
  const shot = async (page, name) => { await page.screenshot({ path: path.join(SHOTS, name) }); return name; };

  /* =====================================================================
     A. چیدمان در چهار اندازهٔ موبایل‌لندسکیپ و دسکتاپ (با نمایشگر واقعی WebGL)
     ===================================================================== */
  {
    const SIZES = [[568, 320], [640, 360], [844, 390], [1280, 720]];
    for (const [w, h] of SIZES) {
      const key = `${w}x${h}`;
      const { ctx, page, logs } = await newPage(w, h, {}, key);
      const t0 = Date.now();
      await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await warm(page);
      await openArmory(page, 260000);
      const loadMs = Date.now() - t0;
      await page.waitForTimeout(900);
      const m = await page.evaluate(async () => {
        const R = (sel) => { const e = typeof sel === 'string' ? document.querySelector(sel) : sel; if (!e) return null; const b = e.getBoundingClientRect(); return { l: +b.left.toFixed(1), t: +b.top.toFixed(1), r: +b.right.toFixed(1), b: +b.bottom.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) }; };
        const Q = (s) => document.querySelector(s);
        const cs = (s, p) => getComputedStyle(Q(s), p || null);
        const root = Q('#armory'), panel = Q('#armPanel'), ps = Q('#armPanelScroll'), stage = Q('#armStage'), strip = Q('#armStrip'), stripWrap = Q('#armStripWrap');
        const top = Q('.arm-top'), chipsEl = Q('#armChips'), buyBox = Q('#armBuyBox'), tools = Q('.arm-tools');
        const cards = [...strip.querySelectorAll('.arm-card')];
        const stripR = R(strip);
        const visCards = cards.filter((c) => { const r = c.getBoundingClientRect(); return r.left >= stripR.l - 1 && r.right <= stripR.r + 1; });
        const visMedia = visCards.map((c) => { const md = R(c.querySelector('.ac-media')); const im = c.querySelector('img'); const cr = R(c); const pr = R(c.querySelector('.ac-price')); return { id: c.dataset.id, mw: Math.round(md.w), mh: Math.round(md.h), cw: Math.round(cr.w), ch: Math.round(cr.h), price: c.querySelector('.ac-price').textContent, priceInside: pr.l >= cr.l - 0.5 && pr.r <= cr.r + 0.5 && pr.b <= cr.b + 0.5 && pr.t >= cr.t - 0.5, ok: !!(im && im.complete && im.naturalWidth > 0), src: im ? (im.currentSrc || im.getAttribute('src')) : '' }; });
        const chipEls = [...chipsEl.querySelectorAll('.arm-chip')];
        const a = window.__SP__.armory, v = a.viewer, fr = a.focusRect;
        const specBars = [...document.querySelectorAll('#armPanelScroll .ap-bar > i')].map((e) => Math.round(parseFloat(e.style.width)));
        const chipOn = Q('#armChips .arm-chip.is-on');
        const activeCard = Q('#armStrip .arm-card.is-active');
        const rootCS = getComputedStyle(document.documentElement);
        const gv = (n) => rootCS.getPropertyValue(n).trim().toUpperCase();
        let envInfo = null;
        try { envInfo = { envChildren: v.envRoot ? v.envRoot.children.length : 0, bg: v.scene.background ? v.scene.background.getHexString() : null, bgObj: !!v.scene.background, lights: v.scene.children.filter((o) => o.isLight).length, castShadowLights: v.scene.children.filter((o) => o.isLight && o.castShadow).length, canvasW: v.w, canvasH: v.h, envRootSame: !!v.envRoot }; } catch (_) {}
        return {
          vw: innerWidth, vh: innerHeight,
          root: R(root), top: R(top), topKids: top.children.length, back: R(Q('#armBack')), heading: R(Q('.arm-heading')), wallet: R(Q('.arm-wallet')), h2: Q('#armTitle').textContent, h2Font: cs('#armTitle').fontFamily, h2Size: parseFloat(cs('#armTitle').fontSize),
          chips: R(chipsEl), chipsOverflow: chipsEl.scrollWidth > chipsEl.clientWidth + 1, chipRows: chipEls.map((c) => ({ cat: c.dataset.cat, h: +c.getBoundingClientRect().height.toFixed(1), txt: c.textContent.replace(/\s+/g, ' ').trim(), count: c.querySelector('.ac-count').textContent })), chipCat: chipOn && chipOn.dataset.cat, chipBg: chipOn ? getComputedStyle(chipOn).backgroundImage : '', chipFont: chipOn ? parseFloat(getComputedStyle(chipOn).fontSize) : 0,
          panel: R(panel), panelBg: cs('#armPanel').backgroundImage, panelBlur: cs('#armPanel').backdropFilter || cs('#armPanel').webkitBackdropFilter, panelRadius: parseFloat(cs('#armPanel').borderTopLeftRadius),
          head: R(Q('.arm-stage-head')), tag: Q('#armCatTag').textContent, stageName: Q('#armStageName').textContent, ps: R(ps),
          psOverflowY: cs('#armPanelScroll').overflowY, psScrollH: ps.scrollHeight, psClientH: ps.clientHeight, psScrollable: ps.scrollHeight > ps.clientHeight + 20, panelOverflowX: ps.scrollWidth > ps.clientWidth + 1,
          specs: document.querySelectorAll('#armPanelScroll .ap-spec').length, specBars, goldBars: document.querySelectorAll('#armPanelScroll .ap-spec.is-gold').length, rows: document.querySelectorAll('#armPanelScroll .ap-row').length, sources: document.querySelectorAll('#armPanelScroll .ap-sources a').length, photo: !!Q('#armPanelScroll .ap-photo'), desc: !!Q('#armPanelScroll .ap-desc'), h3: Q('.ap-head h3') ? Q('.ap-head h3').textContent : '', h3Size: Q('.ap-head h3') ? parseFloat(cs('.ap-head h3').fontSize) : 0, own: Q('.ap-own') ? Q('.ap-own').textContent : '',
          buyBox: R(buyBox), buyBtn: R(Q('#armBuy')), buyTxt: Q('#armBuy').textContent, buyFont: parseFloat(cs('#armBuy').fontSize), buyBg: cs('#armBuy').backgroundImage, priceTxt: Q('#armPrice').textContent, priceFont: parseFloat(cs('#armPrice').fontSize),
          tools: R(tools), toolBtns: [...tools.querySelectorAll('.arm-tool')].map((b) => ({ w: +b.getBoundingClientRect().width.toFixed(1), h: +b.getBoundingClientRect().height.toFixed(1), txt: b.textContent.replace(/\s+/g, ' ').trim() })),
          prev: R(Q('#armPrev')), next: R(Q('#armNext')), prevRadius: cs('#armPrev').borderTopLeftRadius, prevFont: 0,
          stripWrap: R(stripWrap), strip: stripR, cardH: cards[0] ? +cards[0].getBoundingClientRect().height.toFixed(1) : 0, cardW: cards[0] ? +cards[0].getBoundingClientRect().width.toFixed(1) : 0,
          cards: cards.length, cardIds: cards.map((c) => c.dataset.id), visCount: visCards.length, visMedia, activeCard: activeCard ? R(activeCard) : null, activeId: activeCard ? activeCard.dataset.id : null, activeBorder: activeCard ? getComputedStyle(activeCard).borderTopColor : '',
          stripScrollable: strip.scrollWidth > strip.clientWidth + 10,
          bgOk: Q('#armBg').complete && Q('#armBg').naturalWidth > 0, bgSrc: Q('#armBg').currentSrc || Q('#armBg').getAttribute('src'),
          overflow: document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1,
          a: { mode: a.mode, cur: a.currentId, filter: a.filter, envState: a.envState, broken: a.viewerBroken, loading: a.loadingShown, envErr: a.envErrorShown, hasViewer: stage.classList.contains('has-viewer'), hasFallback: stage.classList.contains('has-fallback'), loadHidden: Q('#armLoad').hidden, envErrHidden: Q('#armEnvErr').hidden, fbHidden: Q('#armFallback').hidden, focus: fr, baseDist: v ? +v.baseDist.toFixed(2) : null, camY: v ? +v.camera.position.y.toFixed(2) : null, dpr: v ? v.renderer.getPixelRatio() : null },
          envInfo,
          tokens: { bg: gv('--bg'), graphite: gv('--graphite'), panel: gv('--panel'), olive: gv('--olive'), gold: gv('--gold'), text: gv('--text'), moss: gv('--moss') },
          canvas: R(Q('#armCanvas')), canvasVis: getComputedStyle(Q('#armCanvas')).visibility,
        };
      });
      const P = [], cy = (m.a.focus.t + (h - m.a.focus.b)) / 2;
      if (!m.root || Math.abs(m.root.l) > 0.5 || Math.abs(m.root.t) > 0.5 || Math.abs(m.root.w - w) > 0.5 || Math.abs(m.root.h - h) > 0.5) P.push('root not fullscreen');
      if (m.overflow) P.push('page overflow');
      if (m.topKids !== 3) P.push('header has extra children: ' + m.topKids);
      if (m.top.h > 56) P.push('header too tall ' + m.top.h);
      if (!(m.back.l >= m.heading.r - 1 && m.heading.l >= m.wallet.r - 1 && m.back.r <= w + 0.5 && m.wallet.l >= -0.5)) P.push('header RTL order wrong');
      if (m.back.t < 0 || m.back.b > m.top.b + 0.5 || m.wallet.t < 0 || m.wallet.b > m.top.b + 0.5) P.push('header controls outside header');
      if (!/Noto Kufi Arabic/.test(m.h2Font) || m.h2Size < 17 || !/زرادخانه/.test(m.h2)) P.push('title typography ' + m.h2Font + ' ' + m.h2Size);
      // backdrop isn't required while WebGL hangar is opaque: check only that armBg loaded when displayed
      // chips
      if (m.chipRows.length !== 4 || m.chipRows.map((c) => c.cat).join(',') !== 'all,fighters,missiles,mines' || m.chipRows.map((c) => c.count).join(',') !== '۱۵,۵,۵,۵') P.push('chips wrong ' + JSON.stringify(m.chipRows.map((c) => [c.cat, c.count])));
      if (m.chipCat !== 'all') P.push('default chip not همه');
      if (m.chips.r > w + 0.5 || m.chips.l < m.panel.r + 2) P.push(`chips overlap panel / out (chips ${m.chips.l}-${m.chips.r}, panel.r ${m.panel.r})`);
      if (m.chips.t < m.top.b - 1 || m.chips.b > m.buyBox.t) P.push('chips vertical position');
      const minChip = h <= 348 ? 36 : 39;
      if (m.chipRows.some((c) => c.h < minChip)) P.push('chip touch height ' + JSON.stringify(m.chipRows.map((c) => c.h)));
      if (m.chipsOverflow) P.push('chips overflow horizontally');
      if (!/rgba?\(89, 107, 80/.test(m.chipBg)) P.push('active chip not olive: ' + m.chipBg);
      // panel
      const pw = m.panel.w / w;
      if (m.panel.l > 24 || m.panel.l < 5) P.push('panel not at left edge ' + m.panel.l);
      if (pw < 0.165 || pw > 0.235) P.push('panel width ratio ' + pw.toFixed(3));
      if (m.panel.t < m.top.b - 0.5 || m.panel.t > m.top.b + 6) P.push('panel top gap ' + m.panel.t + ' vs header ' + m.top.b);
      if (m.panel.b > m.strip.t + 1) P.push(`panel overlaps strip (${m.panel.b} > ${m.strip.t})`);
      if (m.panel.r > m.buyBox.l - 4) P.push(`panel overlaps buy (${m.panel.r} > ${m.buyBox.l})`);
      if (m.panel.r > m.next.l - 4) P.push('panel overlaps next arrow');
      if (!/linear-gradient/.test(m.panelBg) || !/rgba\(25, 31, 27|rgba\(15, 20, 17/.test(m.panelBg)) P.push('panel glass surface wrong: ' + m.panelBg.slice(0, 80));
      if (!/blur/.test(m.panelBlur)) P.push('panel backdrop blur missing');
      if (m.psOverflowY !== 'auto' && m.psOverflowY !== 'scroll') P.push('panel not scrollable');
      if (m.panelOverflowX) P.push('panel horizontal overflow');
      if (h <= 400 && !m.psScrollable) P.push('panel content does not scroll on short screen');
      if (!m.tag || !/تامکت/.test(m.stageName)) P.push('panel stage head wrong: ' + m.tag + '/' + m.stageName);
      if (m.specs < 4 || m.specBars.length < 1 || m.goldBars !== 1) P.push(`spec rows/bars wrong specs=${m.specs} bars=${m.specBars.length} gold=${m.goldBars}`);
      if (m.specBars.some((b) => b < 6 || b > 100)) P.push('bar width out of range ' + m.specBars);
      if (m.rows < 3 || m.sources < 1 || !m.photo || !m.desc) P.push('details content missing');
      if (!/تامکت/.test(m.h3) || !/خریدنی|در اختیار/.test(m.own)) P.push('panel head text wrong ' + m.h3 + '/' + m.own);
      // buy
      if (m.buyBox.b > m.strip.t - 1) P.push(`buy overlaps strip (${m.buyBox.b} > ${m.strip.t})`);
      if (m.buyBox.r > m.tools.l - 2) P.push(`buy overlaps tools (${m.buyBox.r} > ${m.tools.l})`);
      if (m.buyBox.t < m.chips.b) P.push('buy overlaps chips');
      const minBuyH = h <= 348 ? 42 : 46;
      if (m.buyBox.h < minBuyH) P.push('buy panel too short ' + m.buyBox.h);
      if (m.buyBtn.h < (h <= 348 ? 36 : 40)) P.push('buy button touch height ' + m.buyBtn.h);
      if (m.buyFont < (w >= 1100 ? 14 : 11.5)) P.push('buy font too small ' + m.buyFont);
      if (!/۲٬۴۰۰/.test(m.priceTxt) || !/خرید و افزودن/.test(m.buyTxt)) P.push('buy text wrong ' + m.priceTxt + '/' + m.buyTxt);
      if (!/rgb\(104, 124, 93\)|rgb\(89, 107, 80\)|rgb\(75, 91, 67\)/.test(m.buyBg)) P.push('buy button not olive: ' + m.buyBg);
      if (m.tools.r > w + 0.5 || m.tools.b > m.strip.t - 1) P.push('tools out of place ' + JSON.stringify(m.tools));
      if (m.toolBtns.some((b) => b.h < (h <= 348 ? 36 : 40))) P.push('tool touch height ' + JSON.stringify(m.toolBtns.map((b) => [b.w, b.h])));
      // nav
      const navSize = w >= 1100 ? 46 : (h <= 348 ? 38 : 42);
      if (Math.abs(m.prev.w - navSize) > 1 || Math.abs(m.prev.h - navSize) > 1 || Math.abs(m.next.w - navSize) > 1 || Math.abs(m.next.h - navSize) > 1) P.push(`nav size ${m.prev.w}x${m.prev.h}/${m.next.w}x${m.next.h} want ${navSize}`);
      if (!/50%/.test(m.prevRadius)) P.push('nav not circular');
      if (m.next.l < m.panel.r + 8 || m.next.l > m.panel.r + 30) P.push('next arrow not at left of stage ' + m.next.l);
      if (m.prev.r > w + 0.5 || m.prev.r < w - 26) P.push('prev arrow not at right edge ' + m.prev.r);
      if (Math.abs((m.prev.t + m.prev.b) / 2 - cy) > 2.5 || Math.abs((m.next.t + m.next.b) / 2 - cy) > 2.5) P.push(`nav not centered on focus (${(m.prev.t + m.prev.b) / 2} vs ${cy})`);
      if (m.prev.b > m.buyBox.t && m.prev.l < m.buyBox.r) P.push('prev overlaps buy');
      if (m.next.b > m.buyBox.t && m.next.l < m.buyBox.r) P.push('next overlaps buy');
      // strip
      if (m.stripWrap.b > h + 0.5 || m.stripWrap.l < -1 || m.stripWrap.r > w + 1) P.push('strip wrap out of viewport');
      if (m.cards !== 15 || m.cardIds.join(',') !== ['f14', 'mig29', 'f4', 'su24', 'kowsar', 'fattah', 'kheibar', 'emad', 'sejjil', 'soumar', 'ym3', 'maham1', 'maham2', 'maham3', 'sadaf2'].join(',')) P.push('cards order/count wrong');
      if (!m.stripScrollable) P.push('strip not scrollable');
      if (m.cardH > (h <= 348 ? 74 : h >= 520 ? 108 : 90) || m.cardH < (h <= 348 ? 58 : h >= 520 ? 88 : 66)) P.push('card height out of range ' + m.cardH);
      if (m.visCount < 3) P.push('too few visible cards ' + m.visCount);
      if (!m.activeCard || m.activeCard.l < m.strip.l - 1 || m.activeCard.r > m.strip.r + 1) P.push('active card not visible');
      if (m.activeId !== 'f14') P.push('default active card not f14');
      if (!m.visMedia.every((x) => x.ok && /\/assets\/weapons\/opt\/thumbs\/.*\.webp/.test(x.src))) P.push('thumbs not loaded WebP');
      if (!m.visMedia.every((x) => x.mw >= x.cw - 4 && x.mh >= x.ch - 4)) P.push('media does not fill card ' + JSON.stringify(m.visMedia.map((x) => [x.mw, x.cw, x.mh, x.ch])));
      if (!m.visMedia.every((x) => x.priceInside && /سکه/.test(x.price))) P.push('price badge not inside card');
      if (!/rgb\(169, 186, 152\)|rgb\(89, 107, 80\)/.test(m.activeBorder)) P.push('active card frame not olive: ' + m.activeBorder);
      // viewer & overlays
      if (m.a.broken || !m.a.hasViewer || m.a.hasFallback || !m.a.fbHidden || !m.a.loadHidden || !m.a.envErrHidden || m.a.envErr || m.a.loading) P.push('viewer/overlay state wrong ' + JSON.stringify(m.a));
      if (m.a.envState !== 'ready' || m.a.mode !== 'detail' || m.a.cur !== 'f14') P.push('armory state wrong');
      if (!(m.a.baseDist >= 2.4 && m.a.baseDist <= 14)) P.push('baseDist out of range ' + m.a.baseDist);
      if (!(m.a.camY > -1.48)) P.push('camera under floor ' + m.a.camY);
      if (!m.envInfo || !m.envInfo.bgObj || m.envInfo.envChildren < 1 || m.envInfo.lights < 4 || m.envInfo.castShadowLights > 1) P.push('env/light info wrong ' + JSON.stringify(m.envInfo));
      if (m.canvas.w !== w || m.canvas.h !== h || m.canvasVis === 'hidden' || (m.envInfo && (m.envInfo.canvasW !== w || m.envInfo.canvasH !== h))) P.push('canvas size/visibility wrong');
      if (m.tokens.bg !== '#111512' || m.tokens.graphite !== '#171C19' || m.tokens.panel !== '#222B24' || m.tokens.olive !== '#596B50' || m.tokens.gold !== '#B49A69' || m.tokens.moss !== '#303B32') P.push('palette tokens ' + JSON.stringify(m.tokens));
      if (!(m.panel.l >= 0 && m.panel.r <= w && m.panel.t >= 0 && m.panel.b <= h)) P.push('panel outside viewport');
      check(`${key} armory layout (hangar GLB + model)`, P.length === 0, `${P.join(', ')} | panel=${m.panel.w}x${m.panel.h} (${(pw * 100).toFixed(1)}%) chips=${m.chips.w}x${m.chips.h} stripH=${m.cardH} dist=${m.a.baseDist} load=${Math.round(loadMs / 1000)}s`);
      await page.waitForTimeout(500);
      await shot(page, `hangar-armory-${key}.png`);

      if (w === 844) {
        await clickCard(page, 'fattah'); await page.waitForTimeout(600); await shot(page, 'hangar-armory-844-detail-fattah.png');
        await clickCard(page, 'ym3'); await page.waitForTimeout(600); await shot(page, 'hangar-armory-844-detail-ym3.png');
        const sc = await page.evaluate(() => { const ps = document.getElementById('armPanelScroll'); ps.scrollTop = 260; return { top: ps.scrollTop, max: ps.scrollHeight - ps.clientHeight }; });
        check('844 detail panel scrolls to details', sc.top > 120, JSON.stringify(sc));
        await clickCard(page, 'f14');
      }
      if (w === 568) {
        await page.evaluate(() => document.getElementById('armBuy').click());
        await waitFn(page, () => document.getElementById('buyDialog').classList.contains('open'), null, 5000, 50);
        await page.waitForTimeout(320);
        const bd = await page.evaluate(() => { const d = document.getElementById('buyDialog'), s = d.querySelector('.buy-sheet'), r = s.getBoundingClientRect(); return { open: d.classList.contains('open'), l: r.left, r: r.right, t: r.top, b: r.bottom, scroll: s.scrollHeight > s.clientHeight + 2, vals: `${s.scrollHeight}/${s.clientHeight}` }; });
        check('568×320 buy confirmation sheet fits inside viewport', bd.open && bd.l >= -0.5 && bd.r <= 568.5 && bd.t >= -0.5 && bd.b <= 320.5 && !bd.scroll, JSON.stringify(bd));
        await shot(page, 'hangar-armory-568x320-buy.png');
        await page.keyboard.press('Escape'); await page.waitForTimeout(260);
        check('568×320 Escape closes buy dialog first (armory stays open)', await page.evaluate(() => !document.getElementById('buyDialog').classList.contains('open') && window.__SP__.armory.isOpen()));
      }
      if (w === 640) { await clickCard(page, 'fattah'); await page.waitForTimeout(500); await shot(page, 'hangar-armory-640x360-fattah.png'); }
      if (w === 1280) { await clickCard(page, 'fattah'); await page.waitForTimeout(700); await shot(page, 'hangar-armory-1280x720-fattah.png'); }
      check(`${key} zero console errors`, logs.length === 0, logs.slice(0, 3).join(' || '));
      await ctx.close();
    }
  }

  /* =====================================================================
     B. تعامل‌ها: فیلترها، پنل/نوارها، کادربندی ۱۵ مدل، چرخش/زوم، خرید، ماندگاری، چرخهٔ عمر
     ===================================================================== */
  {
    const { ctx, page, logs } = await newPage(844, 390, {}, 'interact');
    const reqs = [];
    page.on('request', (r) => { try { const u = new URL(r.url()).pathname; if (/armory-viewer\.js|vendor\/three\.module\.min\.js|armory-viewer\.js|armory-models\.js|armory-f14\.js|armory-missiles\.js|hangar_environment\.glb/.test(u)) reqs.push(u); } catch (_) {} });
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await warm(page);
    const lazyBefore = await page.evaluate(() => ({ viewer: !!(window.__SP__.armory && window.__SP__.armory.viewer), armoryLoaded: !!window.__SP__.armory }));
    const reqsBefore = [...reqs];
    check('lazy: viewer module / armory models / hangar GLB not requested before armory opens', !lazyBefore.viewer && !reqsBefore.some((p) => /armory-viewer\.js|armory-models\.js|armory-env\.js|hangar_environment\.glb/.test(p)), JSON.stringify({ lazyBefore, reqsBefore }));
    await openArmory(page);
    const reqsAfterOpen = [...reqs];
    check('first open loads viewer + hangar GLB once, Three.js module fetched once total', ['js/armory-viewer.js', 'assets/hangar/hangar_environment.glb'].every((p) => reqsAfterOpen.filter((x) => x === p || x.endsWith(p)).length === 1) && reqsAfterOpen.filter((x) => /vendor\/three\.module\.min\.js$/.test(x)).length === 1, JSON.stringify(reqsAfterOpen));
    const glbBefore = reqs.filter((p) => /hangar_environment\.glb$/.test(p)).length;

    // ---- filters ----
    const clickChip = async (cat) => { await page.evaluate((cat) => document.querySelector(`#armChips .arm-chip[data-cat="${cat}"]`).click(), cat); await page.waitForTimeout(320); };
    const idsOf = () => page.evaluate(() => [...document.querySelectorAll('#armStrip .arm-card')].map((c) => c.dataset.id));
    await clickChip('fighters');
    const fighters = await idsOf();
    const fCur = await page.evaluate(() => ({ id: window.__SP__.armory.currentId, chip: document.querySelector('#armChips .arm-chip.is-on').dataset.cat, tag: document.getElementById('armCatTag').textContent, filters: window.__SP__.armory.filter }));
    await clickChip('missiles');
    const missiles = await idsOf();
    const mCur = await page.evaluate(() => ({ id: window.__SP__.armory.currentId, tag: document.getElementById('armCatTag').textContent, price: document.getElementById('armPrice').textContent, h3: document.querySelector('.ap-head h3').textContent, bars: document.querySelectorAll('#armPanelScroll .ap-bar > i').length, gold: document.querySelectorAll('#armPanelScroll .ap-spec.is-gold').length }));
    const fattahBars = await page.evaluate(() => [...document.querySelectorAll('#armPanelScroll .ap-spec')].map((r) => ({ k: r.querySelector('.ap-spec-k').textContent, v: r.querySelector('.ap-spec-v').textContent, bar: r.querySelector('.ap-bar > i') ? parseInt(r.querySelector('.ap-bar > i').style.width, 10) : null, gold: r.classList.contains('is-gold') })));
    await clickChip('mines');
    const mines = await idsOf();
    const nCur = await page.evaluate(() => ({ id: window.__SP__.armory.currentId, tag: document.getElementById('armCatTag').textContent, h3: document.querySelector('.ap-head h3').textContent }));
    await clickChip('all');
    check('category chips filter 5/5/5 and select the first item', JSON.stringify(fighters) === JSON.stringify(['f14', 'mig29', 'f4', 'su24', 'kowsar']) && JSON.stringify(missiles) === JSON.stringify(['fattah', 'kheibar', 'emad', 'sejjil', 'soumar']) && JSON.stringify(mines) === JSON.stringify(['ym3', 'maham1', 'maham2', 'maham3', 'sadaf2']) && fCur.id === 'f14' && fCur.chip === 'fighters' && fCur.tag === 'جنگنده‌ها' && mCur.id === 'fattah' && mCur.tag === 'موشک‌ها' && /فتاح/.test(mCur.h3) && nCur.id === 'ym3' && nCur.tag === 'مین‌ها' && (await idsOf()).length === 15, JSON.stringify({ fCur, mCur: { ...mCur, h3: '' }, nCur }));
    check('fattah feature bars derive from its own data (speed 100% gold, range 56%, warhead 40%)', mCur.bars === 3 && mCur.gold === 1 && fattahBars[0] && fattahBars[0].bar === 100 && fattahBars[0].gold && /بُرد/.test(fattahBars[1].k) && fattahBars[1].bar === 56 && /سرجنگی/.test(fattahBars[2].k) && fattahBars[2].bar === 40, JSON.stringify(fattahBars));

    // ---- all 15 weapons: panel content + prices + active card + stage, and 3D framing/fit ----
    const priceFa = Object.fromEntries(Object.entries(PRICES).map(([k, v]) => [k, v.toLocaleString('fa-IR')]));
    const allUi = await page.evaluate(async ({ ids, priceFa }) => {
      const bad = [];
      for (const id of ids) {
        const card = document.querySelector(`#armStrip .arm-card[data-id="${id}"]`);
        if (!card) { bad.push(id + ':nocard'); continue; }
        card.click();
        await new Promise((r) => setTimeout(r, 30));
        const ps = document.getElementById('armPanelScroll');
        if (window.__SP__.armory.currentId !== id) bad.push(id + ':cur');
        if (ps.querySelectorAll('.ap-spec').length < 4) bad.push(id + ':spec');
        if (ps.querySelectorAll('.ap-row').length < 3) bad.push(id + ':rows');
        if (ps.querySelectorAll('.ap-sources a').length < 1) bad.push(id + ':src');
        if (!ps.querySelector('.ap-photo')) bad.push(id + ':photo');
        if (!ps.querySelector('.ap-desc')) bad.push(id + ':desc');
        if (!document.querySelector(`#armStrip .arm-card[data-id="${id}"].is-active`)) bad.push(id + ':active');
        if (!ps.querySelector('.ap-own') || !/خریدنی|در اختیار/.test(ps.querySelector('.ap-own').textContent)) bad.push(id + ':own');
        const pr = document.getElementById('armPrice').textContent;
        if (!pr.includes(priceFa[id])) bad.push(id + ':price=' + pr + ' want ' + priceFa[id]);
        if (!document.getElementById('armCatTag').textContent) bad.push(id + ':tag');
        const bars = [...ps.querySelectorAll('.ap-bar > i')].map((e) => parseInt(e.style.width, 10));
        if (bars.some((b) => !(b >= 6 && b <= 100))) bad.push(id + ':bar-range');
        if (ps.querySelectorAll('.ap-spec.is-gold').length !== (bars.length ? 1 : 0)) bad.push(id + ':gold');
        // every bar row must have a numeric spec value (no invented bar for unknown unit)
        for (const s of ps.querySelectorAll('.ap-spec')) {
          const hasBar = !!s.querySelector('.ap-bar');
          const v = s.querySelector('.ap-spec-v').textContent;
          if (hasBar && !/[0-9۰-۹]/.test(v)) bad.push(id + ':bar-without-number');
        }
      }
      return { bad, cur: window.__SP__.armory.currentId };
    }, { ids: IDS, priceFa });
    check('all 15 weapons open panel from existing data (specs, rows, sources, photo, price, tag, bars)', allUi.bad.length === 0, JSON.stringify(allUi.bad));

    const fitAll = await page.evaluate(async () => {
      const THREE = await import('/vendor/three.module.min.js');
      const { WEAPONS, WEAPONS_BY_ID } = await import('/js/armory-data.js');
      const a = window.__SP__.armory, v = a.viewer;
      const W = v.w, H = v.h, f = v.focus;
      // با setViewOffset، NDC صفر روی مرکز کادر آزاد می‌افتد و نیم‌عرض کادر آزاد در NDC برابر (x1-x0) و (y1-y0) است
      const fwN = f.x1 - f.x0, fhN = f.y1 - f.y0;
      const rect = { l: Math.round(f.x0 * W), r: Math.round(f.x1 * W), t: Math.round(f.y0 * H), b: Math.round(f.y1 * H) };
      const vec = new THREE.Vector3();
      const out = [];
      for (const w of WEAPONS) {
        v.setWeapon(w);
        const pts = v.fitPts;
        let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
        for (let i = 0; i < pts.length; i += 3) {
          vec.set(pts[i], pts[i + 1], pts[i + 2]).add(v.lookTarget).project(v.camera);
          if (vec.x < minX) minX = vec.x; if (vec.x > maxX) maxX = vec.x;
          if (vec.y < minY) minY = vec.y; if (vec.y > maxY) maxY = vec.y;
        }
        const fillW = (maxX - minX) / (2 * fwN), fillH = (maxY - minY) / (2 * fhN);
        // با setViewOffset مرکز محور دوربین در NDC روی (ox, oy) می‌افتد؛ انحراف مدل باید نسبت به همان سنجیده شود
        const ox = f.x0 + f.x1 - 1, oy = 1 - f.y0 - f.y1;
        const inside = (minX - ox) >= -fwN - 0.012 && (maxX - ox) <= fwN + 0.012 && (minY - oy) >= -fhN - 0.012 && (maxY - oy) <= fhN + 0.012;
        out.push({ id: w.id, inside, fillW: +fillW.toFixed(2), fillH: +fillH.toFixed(2), dist: +v.baseDist.toFixed(2), camY: +v.camera.position.y.toFixed(2), minX: +minX.toFixed(3), maxX: +maxX.toFixed(3), minY: +minY.toFixed(3), maxY: +maxY.toFixed(3) });
      }
      // restore current weapon
      v.setWeapon(WEAPONS_BY_ID[a.currentId]);
      return { out, rect };
    });
    const badFit = fitAll.out.filter((o) => !o.inside || Math.max(o.fillW, o.fillH) < 0.66 || o.camY < -1.45 || o.dist < 2.4 || o.dist > 14);
    check('all 15 weapon models fit inside the free stage region and fill it (no clipping, no camera under floor)', badFit.length === 0, `rect=${JSON.stringify(fitAll.rect)} ` + JSON.stringify(badFit.length ? badFit : fitAll.out.map((o) => `${o.id}:${Math.max(o.fillW, o.fillH)}`)));

    // ---- switching model does not reload environment ----
    const envBefore = await page.evaluate(() => { const v = window.__SP__.armory.viewer; return { envUuid: v.envRoot && v.envRoot.uuid, rawUuid: v.raw && v.raw.uuid, glb: v.envRoot ? v.envRoot.uuid : null }; });
    await clickCard(page, 'fattah');
    const envAfter = await page.evaluate(() => { const v = window.__SP__.armory.viewer; return { envUuid: v.envRoot && v.envRoot.uuid, rawUuid: v.raw && v.raw.uuid, envState: v.envState, cur: window.__SP__.armory.currentId }; });
    const glbAfterSwitch = reqs.filter((p) => /hangar_environment\.glb$/.test(p)).length;
    check('switching weapon swaps only the model (same hangar root, new raw model, GLB not requested again)', envBefore.envUuid && envAfter.envUuid === envBefore.envUuid && envAfter.rawUuid !== envBefore.rawUuid && envAfter.cur === 'fattah' && glbAfterSwitch === glbBefore, JSON.stringify({ envBefore, envAfter, glbBefore, glbAfterSwitch }));

    // ---- prev/next buttons + arrow keys (RTL) ----
    await page.evaluate(() => document.getElementById('armNext').click()); await page.waitForTimeout(260);
    const navBtn1 = await page.evaluate(() => window.__SP__.armory.currentId);
    await page.evaluate(() => document.getElementById('armPrev').click()); await page.waitForTimeout(260);
    const navBtn2 = await page.evaluate(() => window.__SP__.armory.currentId);
    check('circular prev/next buttons switch weapons', navBtn1 === 'kheibar' && navBtn2 === 'fattah', `${navBtn1} → ${navBtn2}`);
    await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(260);
    const nav1 = await page.evaluate(() => window.__SP__.armory.currentId);
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(260);
    const nav2 = await page.evaluate(() => window.__SP__.armory.currentId);
    check('arrow keys move next/previous (RTL)', nav1 === 'kheibar' && nav2 === 'fattah', `${nav1} → ${nav2}`);

    // ---- drag orbit + wheel zoom + touch pinch + reset + auto-rotate toggle ----
    const cx = await page.evaluate(() => { const f = window.__SP__.armory.focusRect; return { x: f.cx, y: (f.t + (innerHeight - f.b)) / 2 }; });
    const rot0 = await page.evaluate(() => { const v = window.__SP__.armory.viewer; return { theta: v.target.theta, phi: v.target.phi, zoom: v.target.zoom, baseTheta: v.base.theta, basePhi: v.base.phi }; });
    await page.mouse.move(cx.x, cx.y); await page.mouse.down(); await page.mouse.move(cx.x + 70, cx.y + 18, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(120);
    const rot1 = await page.evaluate(() => { const v = window.__SP__.armory.viewer; return { theta: v.target.theta, phi: v.target.phi }; });
    check('drag rotates the model (theta/phi)', Math.abs((rot1.theta - rot0.theta) + 70 * 0.0078) < 0.02 && rot1.phi < rot0.phi, JSON.stringify({ rot0, rot1 }));
    await page.mouse.move(cx.x, cx.y);
    await page.mouse.wheel(0, -900); await page.waitForTimeout(120);
    const zoomIn = await page.evaluate(() => { const v = window.__SP__.armory.viewer; return { z: v.target.zoom }; });
    await page.mouse.wheel(0, 9000); await page.waitForTimeout(120);
    const zoomOut = await page.evaluate(() => { const v = window.__SP__.armory.viewer; return { z: v.target.zoom }; });
    check('wheel zooms in/out within clamp [0.62, 1.28]', zoomIn.z < 0.95 && zoomIn.z >= 0.619 && zoomOut.z > 1.2 && zoomOut.z <= 1.281, JSON.stringify({ zoomIn, zoomOut }));
    const pinch = await page.evaluate(() => {
      const v = window.__SP__.armory.viewer; const c = v.canvas; const r = c.getBoundingClientRect();
      const z0 = v.target.zoom; const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const ev = (type, id, px, py) => c.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: px, clientY: py, bubbles: true, cancelable: true, isPrimary: id === 31 }));
      ev('pointerdown', 31, x - 30, y); ev('pointerdown', 32, x + 30, y);
      ev('pointermove', 31, x - 70, y); ev('pointermove', 32, x + 70, y);
      const z1 = v.target.zoom;
      ev('pointerup', 31, x - 70, y); ev('pointerup', 32, x + 70, y);
      return { z0, z1, pointers: v.pointers.size };
    });
    check('two-finger pinch zooms the model', pinch.pointers === 0 && pinch.z1 < pinch.z0 - 0.1, JSON.stringify(pinch));
    await page.evaluate(() => document.getElementById('armReset').click());
    await waitFn(page, () => { const v = window.__SP__.armory.viewer; return Math.abs(v.target.theta - v.base.theta) < 0.001 && Math.abs(v.target.zoom - v.base.zoom) < 0.001; }, null, 4000, 80);
    const resetOk = await page.evaluate(() => { const v = window.__SP__.armory.viewer; return { dTheta: Math.abs(v.target.theta - v.base.theta), dZoom: Math.abs(v.target.zoom - v.base.zoom), dPhi: Math.abs(v.target.phi - v.base.phi) }; });
    check('reset button restores base view', resetOk.dTheta < 0.001 && resetOk.dZoom < 0.001 && resetOk.dPhi < 0.001, JSON.stringify(resetOk));

    const auto0 = await page.locator('#armAuto').getAttribute('aria-pressed');
    await page.evaluate(() => document.getElementById('armAuto').click()); await page.waitForTimeout(160);
    const auto1 = await page.evaluate(() => ({ pressed: document.getElementById('armAuto').getAttribute('aria-pressed'), txt: document.getElementById('armAuto').textContent.replace(/\s+/g, ' ').trim(), auto: window.__SP__.armory.autoRotate, vAuto: window.__SP__.armory.viewer.auto }));
    await page.evaluate(() => document.getElementById('armAuto').click()); await page.waitForTimeout(160);
    const auto2 = await page.locator('#armAuto').getAttribute('aria-pressed');
    check('auto-rotate toggle flips state/label and back', auto0 === 'true' && auto1.pressed === 'false' && /خاموش/.test(auto1.txt) && auto1.auto === false && auto1.vAuto === false && auto2 === 'true', JSON.stringify(auto1));
    // auto-rotate advances theta while idle (wait past the 2.4s re-center pause)
    const th0 = await page.evaluate(() => window.__SP__.armory.viewer.target.theta);
    await page.waitForTimeout(3300);
    const th1 = await page.evaluate(() => window.__SP__.armory.viewer.target.theta);
    check('auto-rotate slowly turns the view after idle pause', Math.abs(th1 - th0) > 0.004, `${th0.toFixed(3)} → ${th1.toFixed(3)}`);

    // ---- strip wheel ----
    const wheel = await page.evaluate(async () => { const s = document.getElementById('armStrip'); const s0 = s.scrollLeft; s.dispatchEvent(new WheelEvent('wheel', { deltaY: 160, deltaX: 0, bubbles: true, cancelable: true })); await new Promise((r) => setTimeout(r, 150)); return { s0, s1: s.scrollLeft }; });
    check('mouse wheel over strip scrolls it horizontally', Math.abs(wheel.s1 - wheel.s0) > 40, JSON.stringify(wheel));

    // ---- purchase flow ----
    await clickCard(page, 'f14');
    await page.evaluate(() => document.getElementById('armBuy').click());
    await waitFn(page, () => document.getElementById('buyDialog').classList.contains('open'), null, 3000, 50);
    await waitFn(page, () => document.activeElement && document.activeElement.id === 'buyCancel', null, 2000, 50).catch(() => {});
    const dlg = await page.evaluate(() => {
      const d = document.getElementById('buyDialog'), s = d.querySelector('.buy-sheet'), r = s.getBoundingClientRect();
      return { open: d.classList.contains('open'), aria: d.getAttribute('aria-hidden'), title: document.getElementById('buyTitle').textContent, price: document.getElementById('buyPrice').textContent, have: document.getElementById('buyHave').textContent, left: document.getElementById('buyLeft').textContent, ok: document.getElementById('buyOk').textContent, okDisabled: document.getElementById('buyOk').disabled, cancel: document.getElementById('buyCancel').textContent, rect: [r.left, r.top, r.right, r.bottom], scroll: s.scrollHeight > s.clientHeight + 2, focus: document.activeElement && document.activeElement.id, buyOpen: window.__SP__.armory.buyOpen, fine: d.querySelector('.buy-fine').textContent };
    });
    check('buy opens confirmation dialog with correct price/have/left and focus inside', dlg.open && dlg.aria === 'false' && /اف-۱۴ تامکت/.test(dlg.title) && /۲٬۴۰۰/.test(dlg.price) && /۲٬۵۰۰/.test(dlg.have) && /۱۰۰/.test(dlg.left) && dlg.ok === 'تأیید و خرید' && !dlg.okDisabled && dlg.cancel === 'انصراف' && /پول واقعی/.test(dlg.fine) && !dlg.scroll && dlg.rect[0] >= -0.5 && dlg.rect[2] <= 844.5 && dlg.rect[1] >= -0.5 && dlg.rect[3] <= 390.5 && dlg.focus === 'buyCancel' && dlg.buyOpen === true, JSON.stringify(dlg));
    await shot(page, 'hangar-armory-844-buy-dialog.png');
    await page.evaluate(() => document.getElementById('buyCancel').click()); await page.waitForTimeout(300);
    check('cancel closes dialog with no purchase and focus restored', await page.evaluate(() => !document.getElementById('buyDialog').classList.contains('open') && window.__SP__.state.coins === 2500 && window.__SP__.state.owned.length === 0 && document.activeElement.id === 'armBuy' && window.__SP__.armory.buyOpen === false));
    await page.evaluate(() => document.getElementById('armBuy').click());
    await waitFn(page, () => document.getElementById('buyDialog').classList.contains('open'), null, 3000, 50); await page.waitForTimeout(120);
    await page.keyboard.press('Escape'); await page.waitForTimeout(260);
    check('Escape closes buy dialog first, armory stays open', await page.evaluate(() => !document.getElementById('buyDialog').classList.contains('open') && window.__SP__.armory.isOpen() && window.__SP__.armory.currentId === 'f14' && window.__SP__.state.coins === 2500));
    await page.evaluate(() => document.getElementById('armBuy').click());
    await waitFn(page, () => document.getElementById('buyDialog').classList.contains('open'), null, 3000, 50); await page.waitForTimeout(280);
    await page.evaluate(() => document.querySelector('#buyDialog .buy-backdrop').click()); await page.waitForTimeout(260);
    check('backdrop tap cancels purchase', await page.evaluate(() => !document.getElementById('buyDialog').classList.contains('open') && window.__SP__.state.coins === 2500 && window.__SP__.state.owned.length === 0));
    await page.evaluate(() => document.getElementById('armBuy').click());
    await waitFn(page, () => document.getElementById('buyDialog').classList.contains('open'), null, 3000, 50);
    await page.waitForTimeout(160);
    await page.evaluate(() => document.getElementById('buyOk').click());
    await waitFn(page, () => window.__SP__.state.coins === 100, null, 3000, 50);
    await page.waitForTimeout(300);
    const afterBuy = await page.evaluate(() => ({
      coins: window.__SP__.state.coins, owned: [...(window.__SP__.state.owned || [])], saved: JSON.parse(localStorage.getItem('separ_pars_save_v1') || '{}'),
      header: document.getElementById('coinVal').textContent, wallet: document.getElementById('armCoins').textContent, dialogOpen: document.getElementById('buyDialog').classList.contains('open'), buyOpen: window.__SP__.armory.buyOpen,
      buyDisabled: document.getElementById('armBuy').disabled, buyTxt: document.getElementById('armBuy').textContent, buyCls: document.getElementById('armBuy').className,
      cardCls: document.querySelector('#armStrip .arm-card[data-id="f14"]').className, cardBadge: (document.querySelector('#armStrip .arm-card[data-id="f14"] .ac-owned') || {}).textContent, cardPrice: document.querySelector('#armStrip .arm-card[data-id="f14"] .ac-price').textContent,
      badge: document.querySelector('.ap-own') && document.querySelector('.ap-own').textContent, badgeOwned: document.querySelector('.ap-own').classList.contains('is-owned'), toast: document.getElementById('toastRoot').textContent,
    }));
    check('confirm purchase f14: 2500→100, owned saved, dialog closes, strip/panel/buy/wallet synced, toast', afterBuy.coins === 100 && afterBuy.owned.includes('f14') && afterBuy.saved.coins === 100 && (afterBuy.saved.owned || []).includes('f14') && afterBuy.header === '۱۰۰' && afterBuy.wallet === '۱۰۰' && !afterBuy.dialogOpen && !afterBuy.buyOpen && afterBuy.buyDisabled && afterBuy.buyTxt === 'در اختیار شماست' && /is-owned/.test(afterBuy.buyCls) && /is-bought/.test(afterBuy.buyCls) && /is-owned/.test(afterBuy.cardCls) && afterBuy.cardBadge === 'در اختیار' && afterBuy.cardPrice === 'در زرادخانه' && afterBuy.badge === 'در اختیار شما' && afterBuy.badgeOwned && /اف-۱۴ تامکت/.test(afterBuy.toast), JSON.stringify(afterBuy));
    await shot(page, 'hangar-armory-844-owned.png');
    await clickCard(page, 'mig29');
    const poor = await page.evaluate(() => ({ txt: document.getElementById('armBuy').textContent, disabled: document.getElementById('armBuy').disabled, cls: document.getElementById('armBuy').className, price: document.getElementById('armPrice').textContent, h3: document.querySelector('.ap-head h3').textContent }));
    await page.evaluate(() => document.getElementById('armBuy').click()); await page.waitForTimeout(180);
    const poorAfter = await page.evaluate(() => ({ coins: window.__SP__.state.coins, owned: window.__SP__.state.owned.length, dialog: document.getElementById('buyDialog').classList.contains('open') }));
    check('too expensive: buy disabled with shortage text, no dialog/purchase', poor.disabled && /کمبود ۲٬۰۰۰ سکه/.test(poor.txt) && /is-poor/.test(poor.cls) && !/is-owned/.test(poor.cls) && /میکویان|MiG-29/.test(poor.h3) && /۲٬۱۰۰/.test(poor.price) && poorAfter.coins === 100 && poorAfter.owned === 1 && !poorAfter.dialog, JSON.stringify({ poor, poorAfter }));
    await shot(page, 'hangar-armory-844-shortage.png');

    // ---- persistence after reload ----
    await page.reload({ waitUntil: 'domcontentloaded' });
    await warm(page);
    const reloaded = await page.evaluate(() => ({ coins: window.__SP__.state.coins, owned: [...(window.__SP__.state.owned || [])], header: document.getElementById('coinVal').textContent }));
    check('purchase persists after reload', reloaded.coins === 100 && reloaded.owned.includes('f14') && reloaded.header === '۱۰۰', JSON.stringify(reloaded));
    await openArmory(page);
    const ownedCard = await page.evaluate(() => { const c = document.querySelector('#armStrip .arm-card[data-id="f14"]'); return { owned: c.classList.contains('is-owned'), badge: c.querySelector('.ac-owned') && c.querySelector('.ac-owned').textContent, price: c.querySelector('.ac-price').textContent, cur: window.__SP__.armory.currentId, buy: document.getElementById('armBuy').textContent, buyDis: document.getElementById('armBuy').disabled, panelBadge: document.querySelector('.ap-own') && document.querySelector('.ap-own').textContent }; });
    check('after reload: owned weapon marked in strip/panel, buy shows owned', ownedCard.owned && ownedCard.badge === 'در اختیار' && ownedCard.price === 'در زرادخانه' && ownedCard.cur === 'f14' && ownedCard.buy === 'در اختیار شماست' && ownedCard.buyDis && ownedCard.panelBadge === 'در اختیار شما', JSON.stringify(ownedCard));
    await clickCard(page, 'mig29');
    check('after reload: unaffordable weapon still shows shortage', await page.evaluate(() => document.getElementById('armBuy').disabled && /کمبود ۲٬۰۰۰ سکه/.test(document.getElementById('armBuy').textContent) && /is-poor/.test(document.getElementById('armBuy').className)));

    // ---- close → dispose, settings reset, reopen ----
    const glbBeforeCycle = reqs.filter((p) => /hangar_environment\.glb$/.test(p)).length;
    const viewerReqsBefore = reqs.filter((p) => /armory-viewer\.js$/.test(p)).length;
    const pre = await page.evaluate(() => {
      const a = window.__SP__.armory, v = a.viewer; window.__lc = { dispose: 0, loss: 0 }; window.__oldViewer = v;
      const d = v.dispose.bind(v); v.dispose = () => { window.__lc.dispose++; try { return d(); } catch (_) {} };
      const r = v.renderer; if (r.forceContextLoss) { const f = r.forceContextLoss.bind(r); r.forceContextLoss = () => { window.__lc.loss++; try { return f(); } catch (_) {} }; }
      return { hadViewer: !!v };
    });
    await page.evaluate(() => document.getElementById('armBack').click());
    await waitFn(page, () => { const a = document.getElementById('armory'); const cs = getComputedStyle(a); return !window.__SP__.armory.isOpen() && cs.visibility === 'hidden' && cs.pointerEvents === 'none'; }, null, 5000, 100);
    const afterClose = await page.evaluate(() => ({ open: window.__SP__.armory.isOpen(), viewer: window.__SP__.armory.viewer, lc: window.__lc, stageHasViewer: document.getElementById('armStage').classList.contains('has-viewer'), fbHidden: document.getElementById('armFallback').hidden, loadHidden: document.getElementById('armLoad').hidden, envErrHidden: document.getElementById('armEnvErr').hidden, phase: document.getElementById('phaseLabel').textContent }));
    check('back button closes armory and disposes viewer/WebGL resources', !afterClose.open && afterClose.viewer === null && !afterClose.stageHasViewer && afterClose.fbHidden && afterClose.loadHidden && afterClose.envErrHidden && afterClose.lc.dispose >= 1 && afterClose.lc.loss >= 1 && /فاز ۲ از ۳/.test(afterClose.phase), JSON.stringify({ pre, afterClose }));
    // reset save from settings
    await page.evaluate(() => document.getElementById('btnSettings').click());
    await waitFn(page, () => document.getElementById('modalRoot').classList.contains('open'), null, 4000, 80);
    await page.waitForTimeout(200);
    await page.click('#resetBtn'); await page.waitForTimeout(80); await page.click('#resetBtn'); await page.waitForTimeout(380);
    check('settings reset restores coins/owned and closes modal', await page.evaluate(() => window.__SP__.state.coins === 2500 && window.__SP__.state.owned.length === 0 && !document.getElementById('modalRoot').classList.contains('open')));
    await openArmory(page);
    const resetArm = await page.evaluate(() => { const c = document.querySelector('#armStrip .arm-card[data-id="f14"]'); return { wallet: document.getElementById('armCoins').textContent, f14Owned: c.classList.contains('is-owned'), badge: !!c.querySelector('.ac-owned'), cardPrice: c.querySelector('.ac-price').textContent, buy: document.getElementById('armBuy').textContent, buyDis: document.getElementById('armBuy').disabled, cur: window.__SP__.armory.currentId, panelBadge: document.querySelector('.ap-own') && document.querySelector('.ap-own').textContent }; });
    check('reset reflected in armory (wallet, card, panel, buy button)', resetArm.wallet === '۲٬۵۰۰' && !resetArm.f14Owned && !resetArm.badge && resetArm.cardPrice === '۲٬۴۰۰ سکه' && resetArm.buy === 'خرید و افزودن' && !resetArm.buyDis && resetArm.cur === 'f14' && resetArm.panelBadge === 'خریدنی', JSON.stringify(resetArm));
    const glbAfterReopen = reqs.filter((p) => /hangar_environment\.glb$/.test(p)).length;
    const viewerReqsAfter = reqs.filter((p) => /armory-viewer\.js$/.test(p)).length;
    check('reopening builds a fresh viewer without re-downloading viewer module or hangar GLB', reqs.filter((p) => /hangar_environment\.glb$/.test(p)).length === glbBeforeCycle && viewerReqsAfter === viewerReqsBefore, JSON.stringify({ glbBeforeCycle, glbAfterReopen, viewerReqsBefore, viewerReqsAfter }));
    // Escape closes directly with hidden/inert state
    await page.keyboard.press('Escape');
    await waitFn(page, () => { const a = document.getElementById('armory'); const cs = getComputedStyle(a); return cs.visibility === 'hidden' && cs.pointerEvents === 'none' && a.getAttribute('aria-hidden') === 'true'; }, null, 4000, 100).catch(() => {});
    const closedState = await page.evaluate(() => { const a = document.getElementById('armory'); const cs = getComputedStyle(a); const rig = document.getElementById('missileRig'); return { open: window.__SP__.armory.isOpen(), vis: cs.visibility, pe: cs.pointerEvents, aria: a.getAttribute('aria-hidden'), phase: document.getElementById('phaseLabel').textContent, viewer: window.__SP__.armory.viewer, flight: window.__SP__.flightActive }; });
    check('Escape in detail closes armory; hidden/inert; viewer released; phase restored', !closedState.open && closedState.vis === 'hidden' && closedState.pe === 'none' && closedState.aria === 'true' && closedState.viewer === null && /فاز ۲ از ۳/.test(closedState.phase) && !closedState.flight, JSON.stringify(closedState));
    check('interaction session zero console errors', logs.length === 0, logs.slice(0, 4).join(' || '));
    await ctx.close();
  }

  /* =====================================================================
     C. حالت‌ها: خطای بارگذاری آشیانه + تلاش دوباره، حالت بارگذاری، جایگزین WebGL
     ===================================================================== */
  {
    // C1 — GLB fails first (aborted), model still shown, error banner, retry succeeds
    const { ctx, page, logs } = await newPage(844, 390, {}, 'env-error');
    let block = true, glbHits = 0;
    await page.route('**/hangar_environment.glb*', (route) => { glbHits++; if (block) route.abort(); else route.continue(); });
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await warm(page);
    await openShopClick(page);
    await waitFn(page, () => { const a = window.__SP__.armory; return a && a.isOpen() && a.viewer && a.viewer.envState === 'error'; }, null, 90000, 150);
    await page.waitForTimeout(450);
    const errState = await page.evaluate(() => { const a = window.__SP__.armory, v = a.viewer; const R = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; };
      return { envErrShown: a.envErrorShown, envErrHidden: document.getElementById('armEnvErr').hidden, loadHidden: document.getElementById('armLoad').hidden, fbHidden: document.getElementById('armFallback').hidden, hasViewer: document.getElementById('armStage').classList.contains('has-viewer'), raw: !!v.raw, bgNull: v.scene.background === null, envErrState: v.envState, txt: document.getElementById('armEnvErr').textContent.replace(/\s+/g, ' ').trim(), errRect: R('#armEnvErr'), retryRect: R('#armEnvRetry'), focus: [Math.round(a.focusRect.l), Math.round(a.focusRect.t), Math.round(a.focusRect.b)], buyRect: R('#armBuyBox'), bgOk: document.getElementById('armBg').complete && document.getElementById('armBg').naturalWidth > 0 };
    });
    check('GLB failure: understandable Persian banner + retry, weapon model still rendered, loading hidden', errState.envErrShown && !errState.envErrHidden && errState.loadHidden && errState.fbHidden && errState.hasViewer && errState.raw && errState.bgNull && errState.envErrState === 'error' && /محیط آشیانه بارگذاری نشد/.test(errState.txt) && /تلاش دوباره/.test(errState.txt) && errState.errRect[1] >= errState.focus[1] - 2 && errState.errRect[2] <= 844 && errState.retryRect[2] <= 844 && errState.errRect[3] <= errState.buyRect[1] - 2, JSON.stringify(errState));
    await shot(page, 'hangar-armory-844-env-error.png');
    block = false;
    await page.evaluate(() => document.getElementById('armEnvRetry').click());
    await waitReady(page, 260000, 500);
    const retryState = await page.evaluate(() => { const a = window.__SP__.armory, v = a.viewer; return { envState: a.envState, envErrHidden: document.getElementById('armEnvErr').hidden, loadHidden: document.getElementById('armLoad').hidden, bgHex: v.scene.background && v.scene.background.getHexString(), envRoot: !!v.envRoot, raw: !!v.raw, hasViewer: document.getElementById('armStage').classList.contains('has-viewer') }; });
    check('retry button reloads hangar and recovers (background, env root, overlays cleared)', retryState.envState === 'ready' && retryState.envErrHidden && retryState.loadHidden && retryState.bgHex && retryState.envRoot && retryState.raw && retryState.hasViewer && glbHits === 2, JSON.stringify({ retryState, glbHits }));
    const expectedLogs = logs.filter((l) => !/ERR_FAILED|Failed to load resource|hangar environment failed/.test(l));
    check('env-error session: only the expected network failure was logged', expectedLogs.length === 0, expectedLogs.slice(0, 3).join(' || '));
    await ctx.close();
  }
  {
    // C2 — loading state visible while GLB is in flight
    const { ctx, page, logs } = await newPage(844, 390, {}, 'loading');
    let release; const gate = new Promise((r) => { release = r; }); let hit = false;
    await page.route('**/hangar_environment.glb*', async (route) => { hit = true; await gate; route.continue(); });
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await warm(page);
    await openShopClick(page);
    await waitFn(page, () => { const a = window.__SP__.armory; return a && a.isOpen() && a.viewer && a.loadingShown; }, null, 30000, 100);
    await page.waitForTimeout(350);
    const loadState = await page.evaluate(() => { const a = window.__SP__.armory, v = a.viewer; const l = document.getElementById('armLoad'); const sp = l.querySelector('.arm-spin'); const R = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; };
      return { loading: a.loadingShown, loadHidden: l.hidden, txt: l.textContent.replace(/\s+/g, ' ').trim(), spinAnim: sp ? getComputedStyle(sp).animationName : '', envState: a.envState, bgNull: v.scene.background === null, fbHidden: document.getElementById('armFallback').hidden, envErrHidden: document.getElementById('armEnvErr').hidden, loadRect: R('#armLoad'), focus: [Math.round(a.focusRect.l), Math.round(a.focusRect.t), Math.round(a.focusRect.b)], bgOk: document.getElementById('armBg').complete && document.getElementById('armBg').naturalWidth > 0 };
    });
    check('loading overlay shows spinner + Persian status while hangar GLB streams and background stays transparent', loadState.loading && !loadState.loadHidden && /در حال آماده‌سازی آشیانه/.test(loadState.txt) && loadState.spinAnim === 'armSpin' && loadState.envState === 'loading' && loadState.bgNull && loadState.fbHidden && loadState.envErrHidden && loadState.loadRect[1] >= loadState.focus[1] - 2 && loadState.loadRect[2] <= 844 && hit, JSON.stringify({ ...loadState, hit }));
    await shot(page, 'hangar-armory-844-loading.png');
    release();
    await waitReady(page, 260000, 400);
    const afterLoad = await page.evaluate(() => ({ envState: window.__SP__.armory.envState, loadHidden: document.getElementById('armLoad').hidden, bgObj: !!window.__SP__.armory.viewer.scene.background, raw: !!window.__SP__.armory.viewer.raw }));
    check('loading overlay disappears when hangar is ready', afterLoad.envState === 'ready' && afterLoad.loadHidden && afterLoad.bgObj && afterLoad.raw, JSON.stringify(afterLoad));
    check('loading session zero console errors', logs.length === 0, logs.slice(0, 3).join(' || '));
    await ctx.close();
  }
  {
    // C3 — WebGL unavailable → graceful fallback with reference art + usable armory
    const { ctx, page, logs } = await newPage(844, 390, {}, 'fallback');
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) { if (/webgl/i.test(String(type))) return null; return orig.call(this, type, ...args); };
    });
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await warm(page);
    await openShopClick(page);
    await waitFn(page, () => { const a = window.__SP__.armory; const f = document.getElementById('armFallback'); return a && a.isOpen() && a.viewerBroken && !f.hidden && document.getElementById('armStage').classList.contains('has-fallback') && !a.loadingShown; }, null, 15000, 100);
    await page.waitForTimeout(400);
    const fb = await page.evaluate(() => { const a = window.__SP__.armory, f = document.getElementById('armFallback'), im = document.getElementById('armFallbackImg'); const R = (e) => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
      const panel = R(document.getElementById('armPanel')), fr = R(f), img = R(im), txt = R(f.querySelector('.arm-fb-txt')), btn = R(document.getElementById('armRetry')), chips = R(document.getElementById('armChips')), buy = R(document.getElementById('armBuyBox')), strip = R(document.getElementById('armStrip'));
      return { broken: a.viewerBroken, viewer: a.viewer, hidden: f.hidden, hasFallback: document.getElementById('armStage').classList.contains('has-fallback'), imgOk: im.complete && im.naturalWidth > 0, src: im.currentSrc || im.getAttribute('src'), txt: f.textContent.replace(/\s+/g, ' ').trim(), panel, fr, img, txtRect: txt, btn, chips, buy, strip, activeId: a.currentId, cards: document.querySelectorAll('#armStrip .arm-card').length, specs: document.querySelectorAll('#armPanelScroll .ap-spec').length, loadHidden: document.getElementById('armLoad').hidden, envErrHidden: document.getElementById('armEnvErr').hidden, overflow: f.scrollHeight > f.clientHeight + 1 || f.scrollWidth > f.clientWidth + 1 };
    });
    const fbProbs = [];
    if (fb.hidden || !fb.hasFallback || fb.broken !== true || fb.viewer !== null) fbProbs.push('fallback not active');
    if (!fb.imgOk || !/\/assets\/weapons\/opt\/f14-render\.webp/.test(fb.src)) fbProbs.push('fallback image not loaded WebP: ' + fb.src);
    if (!/نمایش سه‌بعدی فعال نشد/.test(fb.txt) || !/WebGL/.test(fb.txt) || !/تلاش دوباره/.test(fb.txt)) fbProbs.push('fallback message missing');
    if (fb.fr.l < fb.panel.r + 2 || fb.fr.r > 844 || fb.fr.t < fb.chips.b || fb.fr.b > fb.buy.t) fbProbs.push('fallback box overlaps UI');
    if (fb.img.l < fb.fr.l - 1 || fb.img.r > fb.fr.r + 1 || fb.img.t < fb.fr.t - 1 || fb.img.b > fb.fr.b + 1) fbProbs.push('fallback image out of box');
    if (fb.btn.r > fb.fr.r + 1 || fb.btn.b > fb.fr.b + 1 || fb.txtRect.r > fb.fr.r + 1) fbProbs.push('fallback controls clipped');
    if (fb.overflow) fbProbs.push('fallback content overflows its box');
    if (!fb.loadHidden || !fb.envErrHidden) fbProbs.push('loading/envErr still shown');
    if (fb.cards !== 15 || fb.specs < 4) fbProbs.push('armory content not rendered in fallback');
    check('WebGL unavailable: Persian fallback with reference art, retry, no overlap, rest of armory usable', fbProbs.length === 0, fbProbs.join(', ') + ' | ' + JSON.stringify({ fr: fb.fr, img: fb.img, broken: fb.broken, viewerNull: fb.viewer === null, hidden: fb.hidden, hasFallback: fb.hasFallback }));
    await shot(page, 'hangar-armory-844-fallback.png');
    // fallback still lets user switch weapons / buy
    await page.evaluate(() => document.querySelector('#armStrip .arm-card[data-id="fattah"]').click()); await page.waitForTimeout(260);
    const fb2 = await page.evaluate(() => ({ id: window.__SP__.armory.currentId, src: document.getElementById('armFallbackImg').currentSrc || document.getElementById('armFallbackImg').getAttribute('src'), price: document.getElementById('armPrice').textContent, h3: document.querySelector('.ap-head h3').textContent }));
    check('fallback: switching weapon updates reference art, panel and price', fb2.id === 'fattah' && /fattah-render\.webp/.test(fb2.src) && /۱٬۱۵۰/.test(fb2.price) && /فتاح/.test(fb2.h3), JSON.stringify(fb2));
    await page.evaluate(() => document.getElementById('armRetry').click()); await page.waitForTimeout(450);
    const fb3 = await page.evaluate(() => ({ broken: window.__SP__.armory.viewerBroken, hidden: document.getElementById('armFallback').hidden, imgOk: document.getElementById('armFallbackImg').complete && document.getElementById('armFallbackImg').naturalWidth > 0, cur: window.__SP__.armory.currentId }));
    check('fallback: retry without WebGL returns cleanly to the fallback', fb3.broken && !fb3.hidden && fb3.imgOk && fb3.cur === 'fattah', JSON.stringify(fb3));
    // small landscape fallback fit
    await page.setViewportSize({ width: 568, height: 320 }); await page.waitForTimeout(450);
    const fbS = await page.evaluate(() => { const f = document.getElementById('armFallback'); const R = (e) => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; }; const fr = R(f), im = R(document.getElementById('armFallbackImg')), btn = R(document.getElementById('armRetry')), panel = R(document.getElementById('armPanel')), strip = R(document.getElementById('armStrip')), buy = R(document.getElementById('armBuyBox')); return { fr, im, btn, panel, strip, buy, overflow: f.scrollHeight > f.clientHeight + 1 || f.scrollWidth > f.clientWidth + 1, hidden: f.hidden }; });
    check('568×320 WebGL fallback fits without overflow or UI overlap', !fbS.hidden && !fbS.overflow && fbS.fr.l >= fbS.panel.r && fbS.fr.b <= fbS.buy.t && fbS.im.t >= fbS.fr.t - 1 && fbS.im.b <= fbS.fr.b + 1 && fbS.btn.r <= fbS.fr.r + 1 && fbS.btn.b <= fbS.fr.b + 1 && fbS.fr.t >= 70 && fbS.fr.b <= fbS.strip.t, JSON.stringify(fbS));
    await shot(page, 'hangar-armory-568x320-fallback.png');
    const pageErrs = logs.filter((l) => /^PAGEERROR/.test(l));
    check('fallback session has no uncaught page errors', pageErrs.length === 0, pageErrs.slice(0, 3).join(' || '));
    await ctx.close();
  }

  /* =====================================================================
     D. داده‌ها، دارایی‌ها و فایل‌های تحویلی (بدون تغییر در داده‌های بازیکن)
     ===================================================================== */
  {
    const { ctx, page } = await newPage(844, 390, {}, 'data');
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    const h = await (await page.request.get(BASE + '/api/health')).json();
    check('health: version 0.7, phase 2', h.ok && h.version === '0.7' && h.phase === 2, JSON.stringify(h));
    const html = await (await page.request.get(BASE + '/')).text();
    check('index keeps v=0.7 cache-busting, footer ۰.۷, and new armory structure hooks', /style\.css\?v=0\.7/.test(html) && /main\.js\?v=0\.7/.test(html) && /نسخهٔ ۰\.۷/.test(html) && /id="armLoad"/.test(html) && /id="armEnvErr"/.test(html) && /id="armEnvRetry"/.test(html) && /id="armFallback"/.test(html) && /id="armStage"/.test(html) && /id="armCanvas"/.test(html) && /id="armPanel"/.test(html) && /id="armBuyBox"/.test(html) && /id="armChips"/.test(html));
    const glb = await page.evaluate(async () => { const r = await fetch('/assets/hangar/hangar_environment.glb', { cache: 'no-store' }); const b = await r.arrayBuffer(); const u = new Uint8Array(b, 0, 12); return { status: r.status, ct: r.headers.get('content-type'), cc: r.headers.get('cache-control'), bytes: b.byteLength, magic: String.fromCharCode(u[0], u[1], u[2], u[3]), version: new DataView(b, 4, 4).getUint32(0, true) }; });
    check('hangar GLB served as model/gltf-binary, valid glTF v2, cacheable, ~1.6MB', glb.status === 200 && /model\/gltf-binary/.test(glb.ct || '') && /max-age=86400/.test(glb.cc || '') && glb.magic === 'glTF' && glb.version === 2 && glb.bytes > 1200000 && glb.bytes < 2500000, JSON.stringify(glb));
    const tex = await page.evaluate(async () => { const names = ['floor_tile', 'wall_bay', 'diamond_tile', 'hazard_tile', 'metal_plate', 'olive_panel']; const out = []; for (const n of names) { const r = await fetch(`/assets/hangar/tex/${n}.webp`, { cache: 'no-store' }); const b = await r.blob(); out.push({ n, s: r.status, ct: r.headers.get('content-type'), bytes: b.size }); } return out; });
    check('6 supplied textures are preprocessed to WebP under assets/hangar/tex', tex.length === 6 && tex.every((t) => t.s === 200 && /image\/webp/.test(t.ct) && t.bytes > 20000), JSON.stringify(tex.map((t) => [t.n, Math.round(t.bytes / 1024) + 'KB'])));
    const upload = await page.evaluate(async () => { const idx = await (await fetch('/api/files', { cache: 'no-store' })).json(); const it = (idx.items || []).find((x) => x.originalName === 'separ_pers_hangar_textures.zip'); const r = it ? await fetch(it.url || ('/files/' + it.id), { cache: 'no-store' }) : null; const b = r ? await r.arrayBuffer() : null; return { found: !!it, id: it && it.id, url: it && it.url, bytes: b ? b.byteLength : 0, status: r ? r.status : 0 }; });
    check('uploaded texture ZIP preserved untouched in assets/files', upload.found && upload.status === 200 && upload.bytes > 3000000, JSON.stringify(upload));
    const data = await page.evaluate(async () => {
      const d = await import('/js/armory-data.js');
      const bad = [];
      for (const w of d.WEAPONS) {
        if (!w.specs || w.specs.length < 4) bad.push(w.id + ':specs');
        if (!w.more || w.more.length < 3) bad.push(w.id + ':more');
        if (!w.sources || w.sources.length < 1) bad.push(w.id + ':sources');
        if (!w.desc || !w.analysis || !w.full || !w.name) bad.push(w.id + ':text');
        if (d.PRICES && d.PRICES[w.id] != null && d.PRICES[w.id] !== w.price) bad.push(w.id + ':price');
        const r = await fetch('/' + w.image, { cache: 'no-store' }); if (r.status !== 200) bad.push(w.id + ':image');
      }
      return { n: d.WEAPONS.length, bad, prices: Object.fromEntries(d.WEAPONS.map((w) => [w.id, w.price])), placeholder: d.PRICES_ARE_PLACEHOLDER, cats: d.CATEGORIES.map((c) => c.id), ids: d.WEAPONS.map((w) => w.id) };
    });
    data.missing = data.ids.filter((id) => !IDS.includes(id));
    check('weapon data intact: 15 systems, 3 categories, existing prices/specs/sources/renders', data.n === 15 && data.bad.length === 0 && data.placeholder === true && JSON.stringify(data.cats) === JSON.stringify(['fighters', 'missiles', 'mines']) && IDS.every((id) => data.prices[id] === PRICES[id]) && data.missing.length === 0, JSON.stringify({ bad: data.bad, prices: data.prices }));
    const css = await (await page.request.get(BASE + '/css/style.css')).text();
    const viewerSrc = await (await page.request.get(BASE + '/js/armory-viewer.js')).text();
    const forbidden = ['#3ef2c8', '#39d98a', '#a9c6e4', '#00e5ff', '#4cc9f0', '#18e0c0', '#2de2c8', '#5ff2c8', '#00d1b2', 'rgba(0, 229, 255', 'rgba(62, 242, 200', '#9fc6ff', '#dce9ff', '0xa9c6e4', '0x9fc6ff', '0xdce9ff'];
    const foundCss = forbidden.filter((c) => css.toLowerCase().includes(c.toLowerCase()));
    const foundHtml = forbidden.filter((c) => html.toLowerCase().includes(c.toLowerCase()));
    check('no old neon/cyan/blue remnants in CSS/HTML; palette tokens present', foundCss.length === 0 && foundHtml.length === 0 && ['#111512', '#171C19', '#222B24', '#303B32', '#596B50', '#B49A69', '#E3E6DF'].every((c) => css.toUpperCase().includes(c)), JSON.stringify({ foundCss, foundHtml }));
    check('viewer implementation: GLTFLoader + hangar GLB, vertex-fit framing, view offset, dispose/context-loss, no old ring/blue lights', /GLTFLoader/.test(viewerSrc) && /hangar_environment\.glb/.test(viewerSrc) && /setViewOffset/.test(viewerSrc) && /forceContextLoss/.test(viewerSrc) && /disposeObject3D/.test(viewerSrc) && /fitPts/.test(viewerSrc) && !/RingGeometry|0x5566ff|6aa9ff|3a7bd5/i.test(viewerSrc));
    const files = ['assets/hangar/hangar_environment.glb', 'assets/hangar/hangar_environment.blend', 'assets/hangar/tex/floor_tile.webp', 'assets/hangar/tex/wall_bay.webp', 'assets/hangar/tex/diamond_tile.webp', 'assets/hangar/tex/hazard_tile.webp', 'assets/hangar/tex/metal_plate.webp', 'assets/hangar/tex/olive_panel.webp', 'tools/build-hangar.py', 'tools/prep-hangar-textures.py', 'vendor/GLTFLoader.js', 'vendor/BufferGeometryUtils.js', 'js/armory-viewer.js'];
    const missing = files.filter((f) => !fs.existsSync(path.join(ROOT, f)) || fs.statSync(path.join(ROOT, f)).size < 200);
    check('deliverable files exist (GLB, .blend, 6 WebP textures, Blender/prep tools, vendored GLTFLoader, viewer)', missing.length === 0, missing.join(', '));
    await ctx.close();
  }

  await browser.close();
  const summary = `\n==== ARMORY TEST: ${passCount} passed, ${failCount} failed, ${passCount + failCount} total ====`;
  console.log(summary);
  const outFile = path.join(SHOTS, 'armory-test-report.txt');
  try { fs.writeFileSync(outFile, results.join('\n') + '\n' + summary + '\n'); } catch (_) {}
  process.exit(failCount ? 1 : 0);
})().catch((e) => { console.error('TEST CRASH', e); process.exit(2); });
