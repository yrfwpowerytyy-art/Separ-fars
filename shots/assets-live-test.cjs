// تست زندهٔ منوی اصلی «سپرِ پارس» با دارایی‌های واقعی AI (فقط‌خواندنی روی assets/)
// پوشش: چیدمان همهٔ اندازه‌ها، مودال‌ها، تنظیمات/بازنشانی، دروازهٔ چرخش، گذار «شروع عملیات»،
// پرتاب موشک، ژیروسکوپ، کاهش حرکت، مسیر WebP با جایگزین PNG، و بارگذاری تنبل ماژول‌ها.
// اجرا: node shots/assets-live-test.cjs   (سرور روی 127.0.0.1:8790 روشن باشد)
const { chromium } = require('playwright');
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

const BASE = 'http://127.0.0.1:8790';
const ASSETS_DIR = path.resolve(__dirname, '..', 'assets');
const SIG = () => {
  const out = {};
  const walk = (dir, rel = '') => {
    for (const f of fs.readdirSync(dir).sort()) {
      const p = path.join(dir, f);
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p, rel + f + '/');
      else out[rel + f] = crypto.createHash('sha1').update(fs.readFileSync(p)).digest('hex').slice(0, 12);
    }
  };
  walk(ASSETS_DIR);
  return out;
};
const SIZES = [[568, 320], [640, 360], [740, 360], [844, 390], [932, 430], [1024, 768], [1280, 720]];
const IGNORE_LOG = /WebGLProgram|INVALID_OPERATION|useProgram|CONTEXT_LOST|WEBGL_lose_context|WebGL context|GPU stall|Automatic fallback to software WebGL|AudioContext was not allowed|GL Driver Message|GroupMarkerNotSet/i;
const LAZY_RE = /\/vendor\/three|armory-viewer|armory-models|armory-env|armory-f14|armory-missiles|armory-mines|armory-f4|armory-mig29|armory-su24|armory-kowsar|armory-kit|\/js\/scene\.js/i;

(async () => {
  const before = SIG();
  const browser = await chromium.launch({
    channel: 'chromium', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-device-scale-factor=1', '--enable-unsafe-swiftshader'],
  });
  const results = [];
  const errors = [];
  const check = (name, cond, extra = '') => results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' :: ' + extra : ''}`);
  const attach = (p, tag) => {
    p.on('console', (m) => { if (m.type() === 'error' && !IGNORE_LOG.test(m.text())) errors.push(`${tag}:E:${m.text().slice(0, 190)}`); });
    p.on('pageerror', (e) => errors.push(`${tag}:PE:${e.message.slice(0, 220)}`));
  };
  const newPage = async (w, h, opts = {}, tag = `${w}x${h}`) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fa-IR', ...opts });
    const page = await ctx.newPage(); attach(page, tag);
    return { ctx, page };
  };
  const boot = async (page, opts = {}) => {
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__SP__ && !document.getElementById('app').classList.contains('is-loading'), null, { timeout: 30000 });
    if (opts.reduce) { await page.waitForTimeout(420); return; }
    // خودکار پرتاب موشک ورودی را تمام کن تا اندازه‌گیری‌ها پایدار باشند
    await page.waitForFunction(() => {
      const rig = document.getElementById('missileRig');
      return !window.__SP__.splitReady || (!window.__SP__.flightActive && rig.classList.contains('finished'));
    }, null, { timeout: 8000 }).catch(() => {});
    // the jet fades in over 0.95s (heroIn); wait until that intro is settled before measuring opacity
    await page.waitForFunction(() => {
      const jet = document.getElementById('heroJet'); const cs = getComputedStyle(jet);
      return cs.display === 'block' && parseFloat(cs.opacity) >= 0.99;
    }, null, { timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(220);
  };

  /* ---- A. layout across landscape sizes + modals ---- */
  for (const [w, h] of SIZES) {
    const key = `${w}x${h}`;
    const { ctx, page } = await newPage(w, h);
    await boot(page);
    const m = await page.evaluate(() => {
      const R = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { l: +b.left.toFixed(1), t: +b.top.toFixed(1), r: +b.right.toFixed(1), b: +b.bottom.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) }; };
      const bg = document.getElementById('menuBg'), jet = document.getElementById('heroJet'), mis = document.getElementById('missileLayer');
      const topKids = [...document.querySelectorAll('.topbar > *')].map((el) => { const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; });
      const hud = document.querySelector('.hud');
      const startBtn = document.querySelector('[data-action="start"]');
      const title = document.querySelector('.brand .title');
      const fs = (el) => getComputedStyle(el);
      const rig = document.getElementById('missileRig');
      return {
        vw: innerWidth, vh: innerHeight, cls: document.getElementById('app').className, scene: !!window.__SP__.scene,
        bgOk: bg.complete && bg.naturalWidth > 0, bgSrc: bg.currentSrc || bg.src,
        jetOk: jet.complete && jet.naturalWidth > 0, jetSrc: jet.currentSrc || jet.src, jetW: jet.naturalWidth,
        misOk: mis.complete && mis.naturalWidth > 0, misSrc: mis.currentSrc || mis.src,
        jetDisp: fs(jet).display, jetOp: fs(jet).opacity, rigDisp: fs(rig).display,
        overflow: document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1,
        brand: R('.brand'), hud: R('.hud'), actions: R('.actions'), hero: R('.hero-jet'), foot: R('.footbar'), crest: R('.crest'),
        start: R('[data-action="start"]'), startH: startBtn.getBoundingClientRect().height,
        topbarOk: topKids.length === 2 && topKids.every((b) => b.l >= -0.5 && b.r <= innerWidth + 0.5 && b.t >= -0.5 && b.b <= innerHeight + 0.5)
          && topKids[1].r <= topKids[0].l + 0.5,
        hudFits: hud.scrollWidth <= hud.clientWidth + 1,
        titleFont: fs(title).fontFamily, titleSize: fs(title).fontSize,
        bodyFont: fs(document.body).fontFamily,
        footVisible: fs(document.querySelector('.footbar')).display !== 'none' && document.querySelector('.footbar').getBoundingClientRect().width > 10,
        sound: !!document.getElementById('btnSound'),
      };
    });
    const probs = [];
    if (!/has-bg/.test(m.cls) || !/has-jet/.test(m.cls)) probs.push('classes');
    if (!/has-split/.test(m.cls)) probs.push('no split layers');
    if (m.scene) probs.push('scene created despite bg');
    if (!m.bgOk || !m.jetOk || !m.misOk) probs.push('images not loaded');
    if (!/\/assets\/opt\/menu-bg\.webp/.test(m.bgSrc) || !/\/assets\/opt\/hero-jet-body\.webp/.test(m.jetSrc) || !/\/assets\/opt\/hero-missile\.webp/.test(m.misSrc)) probs.push('not using WebP derivatives: ' + [m.bgSrc, m.jetSrc, m.misSrc].join(' | '));
    if (m.jetW !== 1672) probs.push('jet natural width ' + m.jetW);
    if (m.jetDisp !== 'block' || m.jetOp !== '1') probs.push('jet hidden');
    if (m.rigDisp !== 'none') probs.push('missile rig still visible after auto flight');
    if (m.overflow) probs.push('overflow');
    if (!m.topbarOk) probs.push('topbar');
    if (!m.hudFits) probs.push('hud overflow');
    if (!(m.brand.l >= w * 0.44 && m.brand.r <= w + 0.5)) probs.push('brand not on right: ' + m.brand.l);
    if (m.brand.t < -0.5 || m.actions.b > h + 0.5) probs.push('lane clipped vertically');
    if (m.actions.b > m.foot.t + 1.5) probs.push(`actions collide footer (${m.actions.b} > ${m.foot.t})`);
    if (m.brand.b + 3 > m.actions.t) probs.push('brand collides actions');
    if (m.hero.r > m.actions.l + 2) probs.push(`hero overlaps actions (${m.hero.r} > ${m.actions.l})`);
    if (m.hero.l < -0.5 || m.hero.b > h + 0.5) probs.push('hero out of view');
    if (m.hero.w < w * 0.45) probs.push(`hero too small ${m.hero.w}/${w}`);
    if (m.startH < 44) probs.push(`start button too short ${m.startH}`);
    if (!/Noto Kufi Arabic/.test(m.titleFont)) probs.push('title font ' + m.titleFont);
    if (!/Vazirmatn/.test(m.bodyFont)) probs.push('body font ' + m.bodyFont);
    if (!m.footVisible || !m.sound) probs.push('footer missing');
    if (m.foot.r > w + 0.5 || m.foot.b > h + 0.5) probs.push('footer out');
    const fits = {};
    for (const kind of ['settings', 'briefing', 'about']) {
      await page.evaluate((k) => window.__SP__.openModal(k), kind);
      await page.waitForTimeout(260);
      fits[kind] = await page.evaluate(() => {
        const s = document.querySelector('.sheet'); const r = s.getBoundingClientRect();
        return { scroll: s.scrollHeight > s.clientHeight + 2, inView: r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.top >= -0.5 && r.bottom <= innerHeight + 0.5, vals: `${s.scrollHeight}/${s.clientHeight}` };
      });
      if (fits[kind].scroll || !fits[kind].inView) probs.push(`modal ${kind} ${fits[kind].vals} inView=${fits[kind].inView}`);
      if (w === 844) await page.screenshot({ path: path.join(__dirname, `ua-${kind}.png`) });
      await page.keyboard.press('Escape'); await page.waitForTimeout(170);
    }
    check(`${key} menu layout + modals`, probs.length === 0, `${probs.join(', ')} | brand ${m.brand.l}-${m.brand.r} y ${m.brand.t}-${m.actions.b}, hero ${m.hero.l}-${m.hero.r} (${m.hero.w}px) | ` + Object.entries(fits).map(([k, v]) => `${k}=${v.vals}`).join(' '));
    if ([844, 640, 1280].includes(w)) await page.screenshot({ path: path.join(__dirname, `ua-${key}.png`) });
    await ctx.close();
  }

  /* ---- B. menu interactions at 844×390 with image background ---- */
  {
    const { ctx, page } = await newPage(844, 390, {}, 'menu');
    await boot(page);
    const head = await page.evaluate(() => ({
      save: localStorage.getItem('separ_pars_save_v1'),
      name: document.getElementById('pName').textContent, rank: document.getElementById('pRank').textContent, level: document.getElementById('pLevel').textContent,
      xp: document.getElementById('xpVal').textContent, xpNow: document.getElementById('xpBar').getAttribute('aria-valuenow'), xpW: document.getElementById('xpFill').style.width,
      coins: document.getElementById('coinVal').textContent, gems: document.getElementById('gemVal').textContent, sound: document.getElementById('soundLbl').textContent,
      conn: document.getElementById('connStatus').textContent, phase: document.getElementById('phaseLabel').textContent, ver: document.querySelector('.footbar .ver').textContent,
    }));
    check('header shows real save data (profile/rank/level/xp/wallet/status)', head.save === null && head.name === 'فرمانده' && head.rank === 'تازه‌کار' && head.level === 'سطح ۱' && head.xp === '۲۲' && head.xpNow === '22' && head.xpW === '22%' && head.coins === '۲٬۵۰۰' && head.gems === '۱۲' && head.sound === 'روشن' && /پایدار/.test(head.conn) && /زرادخانه/.test(head.phase) && head.ver === 'نسخهٔ ۰.۷', JSON.stringify(head));

    await page.click('#btnSettings'); await page.waitForTimeout(300);
    check('settings modal opens from top bar', await page.evaluate(() => document.getElementById('modalRoot').classList.contains('open') && document.getElementById('modalTitle').textContent === 'تنظیمات بازی'));
    check('settings note: image background active, no 3D scene', (await page.locator('#modalBody .fine').first().textContent()).includes('پس‌زمینهٔ تصویری فعال است'));
    await page.click('[data-seg="quality"] button[data-v="med"]');
    check('quality=med saved without 3D scene', await page.evaluate(() => window.__SP__.state.settings.quality === 'med' && JSON.parse(localStorage.getItem('separ_pars_save_v1')).settings.quality === 'med' && window.__SP__.scene === null));
    await page.click('.switch[data-sw="sound"]');
    check('sound off (muted class + header label)', await page.evaluate(() => window.__SP__.state.settings.sound === false && document.getElementById('app').classList.contains('is-muted') && document.getElementById('soundLbl').textContent === 'خاموش'));
    await page.keyboard.press('Escape'); await page.waitForTimeout(220);
    check('Escape closes settings', await page.evaluate(() => !document.getElementById('modalRoot').classList.contains('open')));
    await page.click('#btnSound');
    check('header sound toggles back on', await page.evaluate(() => window.__SP__.state.settings.sound === true && !document.getElementById('app').classList.contains('is-muted')));
    await boot(page);
    check('quality persists after reload', await page.evaluate(() => window.__SP__.state.settings.quality === 'med'));

    await page.click('[data-action="shop"]');
    await page.waitForFunction(() => document.getElementById('armory').classList.contains('open') && window.__SP__.armory && window.__SP__.armory.currentId, null, { timeout: 8000 });
    await page.waitForTimeout(350);
    check('shop action opens armory (detail), not a modal', await page.evaluate(() => {
      const a = window.__SP__.armory;
      return document.getElementById('armory').classList.contains('open') && document.getElementById('armory').getAttribute('aria-hidden') === 'false' && !document.getElementById('modalRoot').classList.contains('open') && a.mode === 'detail' && a.currentId === 'f14' && /زرادخانه/.test(document.getElementById('phaseLabel').textContent);
    }));
    await page.keyboard.press('Escape'); await page.waitForTimeout(450);
    check('Escape closes armory and restores footer phase', await page.evaluate(() => {
      const a = window.__SP__.armory;
      return !a.isOpen() && !document.getElementById('armory').classList.contains('open') && /فاز ۲ از ۳/.test(document.getElementById('phaseLabel').textContent);
    }));

    await page.click('#btnSettings'); await page.waitForTimeout(260);
    await page.click('#resetBtn');
    check('reset armed first tap', await page.evaluate(() => document.getElementById('resetBtn').classList.contains('armed')));
    await page.click('#resetBtn'); await page.waitForTimeout(280);
    check('reset restores defaults, keeps settings', await page.evaluate(() => window.__SP__.state.coins === 2500 && window.__SP__.state.gems === 12 && window.__SP__.state.owned.length === 0 && window.__SP__.state.settings.quality === 'med' && window.__SP__.state.settings.sound === true && !document.getElementById('modalRoot').classList.contains('open') && document.getElementById('coinVal').textContent === '۲٬۵۰۰'));

    await page.setViewportSize({ width: 390, height: 780 }); await page.waitForTimeout(450);
    check('portrait: rotate gate flex & full-screen', await page.evaluate(() => { const g = document.getElementById('rotateGate'); const r = g.getBoundingClientRect(); return getComputedStyle(g).display === 'flex' && r.width >= innerWidth - 1 && r.height >= innerHeight - 1; }));
    await page.screenshot({ path: path.join(__dirname, 'ua-portrait.png') });
    await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(350);
    check('back to landscape: gate hidden', await page.evaluate(() => getComputedStyle(document.getElementById('rotateGate')).display === 'none'));
    await ctx.close();
  }

  /* ---- C. «شروع عملیات»: cinematic transition → briefing, double-click guard, rig restored ---- */
  {
    const { ctx, page } = await newPage(844, 390, {}, 'start');
    await boot(page);
    const t0 = Date.now();
    await page.click('[data-action="start"]');
    // transition starts on the next rendered frame; wait until it is visibly underway (still well before the modal opens)
    await page.waitForFunction(() => {
      const veil = +getComputedStyle(document.querySelector('.launch-veil')).opacity;
      const act = +getComputedStyle(document.querySelector('.actions')).opacity;
      return (veil > 0.04 && act < 0.95) || document.getElementById('modalRoot').classList.contains('open');
    }, null, { timeout: 600 }).catch(() => {});
    const early = await page.evaluate(() => ({
      launching: document.getElementById('app').classList.contains('is-launching'),
      disabled: document.querySelector('[data-action="start"]').disabled,
      veil: +getComputedStyle(document.querySelector('.launch-veil')).opacity,
      actionsOp: +getComputedStyle(document.querySelector('.actions')).opacity,
      flight: window.__SP__.flightActive,
      modal: document.getElementById('modalRoot').classList.contains('open'),
    }));
    const shotT0 = Date.now();
    await page.screenshot({ path: path.join(__dirname, 'ua-start-transition.png') });
    const shotMs = Date.now() - shotT0;
    // second tap during the transition must be ignored
    await page.evaluate(() => document.querySelector('[data-action="start"]').click());
    await page.waitForFunction(() => document.getElementById('modalRoot').classList.contains('open'), null, { timeout: 3000 });
    // Screenshot rendering stalls frames on a software GL device; exclude its wall time from the transition budget.
    // The raw wall time still proves the transition is not instant (the screenshot only runs inside the delay).
    const rawElapsed = Date.now() - t0;
    const elapsed = rawElapsed - shotMs;
    await page.waitForTimeout(260);
    await page.screenshot({ path: path.join(__dirname, 'ua-briefing.png') });
    const opened = await page.evaluate(() => ({
      title: document.getElementById('modalTitle').textContent, kicker: document.getElementById('modalKicker').textContent,
      launching: document.getElementById('app').classList.contains('is-launching'),
      disabled: document.querySelector('[data-action="start"]').disabled,
      veil: +getComputedStyle(document.querySelector('.launch-veil')).opacity,
      open: document.getElementById('modalRoot').classList.contains('open'),
    }));
    check('start: launch veil + actions fade, then briefing modal (no double-open, no long lock)', early.launching && early.disabled && early.veil > 0.05 && early.actionsOp < 0.9 && !early.modal && rawElapsed >= 380 && elapsed <= 1600 && opened.open && /میدان نبرد/.test(opened.title) && /اعلام مأموریت/.test(opened.kicker) && !opened.launching && !opened.disabled && opened.veil < 0.2, JSON.stringify({ early, rawElapsed, elapsed, shotMs, opened }));
    await page.click('.modal-x');
    // the restored rig replays heroIn (0.95s fade-in); wait until it is visibly back
    const restored = await page.waitForFunction(() => {
      const rig = document.getElementById('missileRig');
      if (window.__SP__.flightActive || rig.classList.contains('finished') || rig.classList.contains('launch')) return false;
      const cs = getComputedStyle(rig);
      return cs.display !== 'none' && parseFloat(cs.opacity) > 0.2;
    }, null, { timeout: 4000 }).then(() => true).catch(() => false);
    await page.waitForTimeout(160);
    const afterClose = await page.evaluate(() => {
      const rig = document.getElementById('missileRig'); const cs = getComputedStyle(rig);
      return { modal: document.getElementById('modalRoot').classList.contains('open'), rigCls: rig.className, disp: cs.display, op: cs.opacity, reClick: (() => { const b = document.querySelector('[data-action="start"]'); return { disabled: b.disabled }; })() };
    });
    check('closing briefing restores the missile rig at rest for replay', restored && !afterClose.modal && afterClose.rigCls === 'hero-rig' && afterClose.disp === 'block' && parseFloat(afterClose.op) > 0.2 && !afterClose.reClick.disabled, JSON.stringify(afterClose));
    await page.waitForTimeout(450);
    check('no duplicate modal after the transition settles', await page.evaluate(() => !document.getElementById('modalRoot').classList.contains('open')));
    await ctx.close();
  }

  /* ---- D. hero split layers + missile flight lifecycle (real assets, read-only) ---- */
  {
    const { ctx, page: P } = await newPage(844, 390, {}, 'flight');
    await P.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await P.waitForFunction(() => window.__SP__ && !document.getElementById('app').classList.contains('is-loading') && document.getElementById('app').classList.contains('has-split'), null, { timeout: 30000 });
    const layerInfo = await P.evaluate(async () => {
      const j = await (await fetch('/api/assets', { cache: 'no-store' })).json();
      const L = j.layers || {}, O = (j.opt && j.opt.layers) || {};
      const probe = async (u) => { if (!u) return null; const r = await fetch(u, { cache: 'no-store' }); const b = await r.blob(); return { status: r.status, ct: r.headers.get('content-type'), bytes: b.size, url: u }; };
      return { keys: Object.keys(L), body: await probe(L.heroJetBody && L.heroJetBody.url), missile: await probe(L.heroMissile && L.heroMissile.url), optBody: await probe(O.heroJetBody && O.heroJetBody.url), optMissile: await probe(O.heroMissile && O.heroMissile.url) };
    });
    check('api exposes split layers (PNG) and WebP derivatives', !!(layerInfo.body && layerInfo.missile && layerInfo.optBody && layerInfo.optMissile && layerInfo.body.status === 200 && layerInfo.missile.status === 200 && /png/.test(layerInfo.body.ct) && /png/.test(layerInfo.missile.ct) && /webp/.test(layerInfo.optBody.ct) && /webp/.test(layerInfo.optMissile.ct) && layerInfo.body.bytes > 100000 && layerInfo.missile.bytes > 10000 && layerInfo.optBody.bytes < layerInfo.body.bytes), JSON.stringify(layerInfo));

    const autoStarted = await P.waitForFunction(() => window.__SP__.flightActive || document.getElementById('missileRig').classList.contains('finished'), null, { timeout: 9000 }).then(() => true).catch(() => false);
    const autoDone = await P.waitForFunction(() => !window.__SP__.flightActive && document.getElementById('missileRig').classList.contains('finished'), null, { timeout: 5000 }).then(() => true).catch(() => false);
    check('auto launch starts on entry and finishes hidden', autoStarted && autoDone, `started=${autoStarted} done=${autoDone}`);
    await P.waitForTimeout(1600);
    const post = await P.evaluate(() => {
      const rig = document.getElementById('missileRig'); const jet = document.getElementById('heroJet'); const ex = document.getElementById('exhaustLayer');
      const mf = getComputedStyle(rig.querySelector('.m-flame')).opacity;
      return { cls: document.getElementById('app').className, rigCls: rig.className, rigDisp: getComputedStyle(rig).display, puffs: document.querySelectorAll('.puff').length, exhaustKids: ex.childElementCount, jetW: jet.naturalWidth, jetSrc: jet.currentSrc || jet.getAttribute('src'), flame: mf, active: window.__SP__.flightActive };
    });
    check('after flight: jet body shown, rig hidden, trail cleaned up, WebP body used', /has-jet/.test(post.cls) && /has-split/.test(post.cls) && post.rigDisp === 'none' && post.puffs === 0 && post.exhaustKids === 0 && post.jetW === 1672 && /\/assets\/opt\/hero-jet-body\.webp/.test(post.jetSrc) && !post.active && post.flame === '0', JSON.stringify(post));

    const replay = await P.evaluate(() => new Promise((resolve) => {
      const rig = document.getElementById('missileRig');
      const out = { returned: window.__SP__.replayMissile() };
      out.clsNow = rig.className;
      out.ringAnimNow = getComputedStyle(rig.querySelector('.m-ring')).animationName;
      out.activeNow = window.__SP__.flightActive;
      out.rectNow = rig.getBoundingClientRect().left;
      const t0 = performance.now();
      function poll() {
        const r = rig.getBoundingClientRect();
        const active = window.__SP__.flightActive;
        if (active && r.left > out.rectNow + 20) {
          const st = getComputedStyle(rig);
          out.mid = {
            active, transform: st.transform, opacity: st.opacity, display: st.display,
            flameOpacity: getComputedStyle(rig.querySelector('.m-flame')).opacity,
            puffs: document.querySelectorAll('.puff').length, smoke: document.querySelectorAll('.puff.smoke').length,
            sparks: document.querySelectorAll('.puff.spark').length,
            left: r.left, cls: rig.className, sawMoveAtMs: Math.round(performance.now() - t0),
          };
          resolve(out); return;
        }
        if (!active || performance.now() - t0 > 2500) {
          out.mid = { active, left: r.left, cls: rig.className, puffs: document.querySelectorAll('.puff').length, missedMovingFrame: true };
          resolve(out); return;
        }
        requestAnimationFrame(poll);
      }
      requestAnimationFrame(poll);
    }));
    const midOk = !!(replay.returned && replay.activeNow && /launch/.test(replay.clsNow) && replay.mid && replay.mid.active
      && replay.mid.display !== 'none' && replay.mid.transform && replay.mid.transform !== 'none' && parseFloat(replay.mid.opacity) > 0.5
      && replay.mid.flameOpacity === '1' && replay.mid.puffs >= 3 && replay.mid.smoke >= 1 && replay.mid.sparks >= 1
      && replay.ringAnimNow === 'ringOut' && replay.mid.left > replay.rectNow + 20);
    check('replayMissile: launches fast with flame + smoke trail', midOk, JSON.stringify(replay));
    const replayDone = await P.waitForFunction(() => !window.__SP__.flightActive && document.getElementById('missileRig').classList.contains('finished'), null, { timeout: 5000 }).then(() => true).catch(() => false);
    await P.waitForTimeout(1700);
    check('replay finishes: rig hidden again, no leftover puffs', replayDone && await P.evaluate(() => getComputedStyle(document.getElementById('missileRig')).display === 'none' && document.querySelectorAll('.puff').length === 0 && !window.__SP__.flightActive));

    // cut-out: jet body keeps its uploaded colours (no blend/filter), WebP alpha preserves transparent corner
    const cut = await P.evaluate(async () => {
      const jet = document.getElementById('heroJet'), rig = document.getElementById('missileRig');
      const cs = getComputedStyle(jet), rs = getComputedStyle(rig);
      const load = (src) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
      const [body, orig] = await Promise.all([load(jet.currentSrc || jet.src), load('/assets/hero-jet-body.png')]);
      const cv = document.createElement('canvas'); cv.width = body.naturalWidth; cv.height = body.naturalHeight;
      const cx = cv.getContext('2d', { willReadFrequently: true });
      const read = (img) => { cx.clearRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0); return cx.getImageData(0, 0, cv.width, cv.height).data; };
      const bd = read(body), od = read(orig);
      let vis = 0, opaque = 0, cornerAlphaOrig = od[3];
      for (let i = 0; i < bd.length; i += 64) { if (bd[i + 3] > 0) { vis++; if (bd[i + 3] > 250) opaque++; } }
      return { blend: cs.mixBlendMode, filter: cs.filter, rigBlend: rs.mixBlendMode, visSamples: vis, opaqueSamples: opaque, cornerAlpha: bd[3], cornerAlphaOrig, bodySrc: jet.currentSrc || jet.src, w: body.naturalWidth, h: body.naturalHeight };
    });
    check('jet cut-out: normal blend, no filter, WebP keeps whole alpha shape & transparent corner', cut.blend === 'normal' && cut.filter === 'none' && cut.rigBlend === 'normal' && /\/assets\/opt\/hero-jet-body\.webp/.test(cut.bodySrc) && cut.w === 1672 && cut.visSamples > 9000 && cut.opaqueSamples === cut.visSamples && cut.cornerAlpha === 0 && cut.cornerAlphaOrig === 0, JSON.stringify(cut));

    // gyroscope drift: only the jet body moves, a few smooth pixels on tilt; missile rig stays put
    const gyroRes = await P.evaluate(async () => {
      const jet = document.getElementById('heroJet'), rig = document.getElementById('missileRig');
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      await wait(120);
      const fire = (beta, gamma) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta, gamma }));
      const j0 = jet.getBoundingClientRect();
      const intro = window.__SP__.gyro.introDone;
      fire(40, 0); await wait(160);
      for (let i = 0; i < 8; i++) { fire(62, 0); await wait(40); }
      await wait(750);
      const j1 = jet.getBoundingClientRect();
      const g = window.__SP__.gyro;
      const out = {
        intro, cur: g.cur, dx: Math.round((j1.left - j0.left) * 100) / 100, dy: Math.round((j1.top - j0.top) * 100) / 100,
        tf: getComputedStyle(jet).transform, rigTf: getComputedStyle(rig).transform,
      };
      fire(40, 0); await wait(60);
      return out;
    });
    const gyTf = /matrix\(([^)]+)\)/.exec(gyroRes.tf || '');
    const gyTy = gyTf ? Math.abs(parseFloat(gyTf[1].split(',')[5])) : 99;
    check('gyroscope: small smooth drift on jet only, missile rig untouched', gyroRes.intro === true && Math.abs(gyroRes.dx) >= 0.4 && Math.abs(gyroRes.dx) <= 9 && Math.abs(gyroRes.dy) <= 3.4 && gyTy <= 1.2 && /matrix/.test(gyroRes.tf) && gyroRes.tf !== 'matrix(1, 0, 0, 1, 0, 0)' && gyroRes.rigTf === 'none', JSON.stringify({ ...gyroRes, gyTy }));
    await ctx.close();

    // reduced motion: missile stays parked; start goes straight to briefing; gyro drift off
    const rmCtx = await newPage(844, 390, { reducedMotion: 'reduce' }, 'reduced');
    const R = rmCtx.page;
    await R.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await R.waitForFunction(() => window.__SP__ && !document.getElementById('app').classList.contains('is-loading') && document.getElementById('app').classList.contains('has-split'), null, { timeout: 30000 });
    await R.waitForTimeout(2200);
    const rm = await R.evaluate(() => {
      const rig = document.getElementById('missileRig');
      return { active: window.__SP__.flightActive, cls: rig.className, disp: getComputedStyle(rig).display, flame: getComputedStyle(rig.querySelector('.m-flame')).opacity, puffs: document.querySelectorAll('.puff').length, anim: getComputedStyle(rig).animationName, jetAnim: getComputedStyle(document.getElementById('heroJet')).animationName };
    });
    const rmGyro = await R.evaluate(async () => {
      const fire = (beta, gamma) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta, gamma }));
      fire(40, 0); await new Promise((r) => setTimeout(r, 80)); fire(65, 15); await new Promise((r) => setTimeout(r, 450));
      const jet = document.getElementById('heroJet');
      return { intro: window.__SP__.gyro.introDone, gx: jet.style.getPropertyValue('--gx'), tf: getComputedStyle(jet).transform };
    });
    check('reduced motion: gyro drift is off and missile stays at rest', rmGyro.intro === false && rmGyro.gx === '' && (rmGyro.tf === 'none' || rmGyro.tf === 'matrix(1, 0, 0, 1, 0, 0)') && !rm.active && !/launch|finished/.test(rm.cls) && rm.disp === 'block' && rm.flame === '0' && rm.puffs === 0 && rm.anim === 'none' && rm.jetAnim === 'none', JSON.stringify({ rm, rmGyro }));
    const rt0 = Date.now();
    await R.click('[data-action="start"]');
    await R.waitForFunction(() => document.getElementById('modalRoot').classList.contains('open'), null, { timeout: 2500 });
    const relapsed = Date.now() - rt0;
    const rOpen = await R.evaluate(() => { const rig = document.getElementById('missileRig'); return { title: document.getElementById('modalTitle').textContent, rigCls: rig.className, active: window.__SP__.flightActive, launching: document.getElementById('app').classList.contains('is-launching') }; });
    check('reduced motion: start opens briefing quickly without launching the missile', relapsed <= 900 && /میدان نبرد/.test(rOpen.title) && !/launch|finished/.test(rOpen.rigCls) && !rOpen.active && !rOpen.launching, JSON.stringify({ relapsed, rOpen }));
    await rmCtx.ctx.close();

    // derived layers missing → seamless fallback to the single hero image, no launch
    const fCtx = await newPage(844, 390, {}, 'fallback');
    const F = fCtx.page;
    await F.route('**/api/assets', (route) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ ok: true, assets: { 'menu-bg': { url: '/assets/menu-bg.png?v=t' }, 'hero-jet': { url: '/assets/hero-jet.png?v=t' } }, layers: { heroJetBody: null, heroMissile: null }, opt: {} }),
    }));
    await F.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await F.waitForFunction(() => window.__SP__ && !document.getElementById('app').classList.contains('is-loading') && document.getElementById('app').classList.contains('has-jet'), null, { timeout: 30000 });
    await F.waitForTimeout(2200);
    const fb = await F.evaluate(() => {
      const jet = document.getElementById('heroJet'); const rig = document.getElementById('missileRig'); const bg = document.getElementById('menuBg');
      return { cls: document.getElementById('app').className, splitReady: window.__SP__.splitReady, active: window.__SP__.flightActive, jetW: jet.naturalWidth, jetSrc: jet.currentSrc || jet.getAttribute('src'), bgSrc: bg.currentSrc || bg.getAttribute('src'), rigDisp: getComputedStyle(rig).display, jetDisp: getComputedStyle(jet).display };
    });
    check('fallback: no layers/opt → single original hero PNG at rest, PNG backdrop', /has-jet/.test(fb.cls) && /has-plain-jet/.test(fb.cls) && !/has-split/.test(fb.cls) && fb.splitReady === false && fb.active === false && fb.jetW === 1672 && /\/assets\/hero-jet\.png/.test(fb.jetSrc) && /\/assets\/menu-bg\.png/.test(fb.bgSrc) && fb.rigDisp === 'none' && fb.jetDisp === 'block', JSON.stringify(fb));
    await fCtx.ctx.close();
  }

  /* ---- E. upload page (real assets) reflects uploaded files ---- */
  {
    const { ctx, page: U } = await newPage(390, 844, {}, 'upload');
    await U.goto(BASE + '/upload', { waitUntil: 'domcontentloaded' });
    await U.waitForSelector('.card[data-slot="menu-bg"].filled', { timeout: 15000 });
    await U.waitForSelector('.card[data-slot="hero-jet"].filled', { timeout: 15000 });
    const filledCount = await U.locator('.card.filled').count();
    const shopFilled = (await U.locator('.card[data-slot="shop-bg"].filled').count()) === 1;
    check('upload page: 3 slots, uploaded cards filled', (await U.locator('.card').count()) === 3 && filledCount === 2 + (shopFilled ? 1 : 0), `filled=${filledCount} shop=${shopFilled}`);
    check('upload page: previews load', await U.evaluate(async () => {
      const imgs = [...document.querySelectorAll('.card.filled .thumb img')];
      await Promise.race([Promise.all(imgs.map((i) => (i.complete && i.naturalWidth > 0) ? null : new Promise((r) => { i.onload = r; i.onerror = r; }))), new Promise((r) => setTimeout(r, 8000))]);
      return imgs.length >= 2 && imgs.every((i) => i.naturalWidth > 0);
    }));
    check('upload page: no horizontal overflow', await U.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await ctx.close();
  }

  const after = SIG();
  check('assets untouched by test run', JSON.stringify(before) === JSON.stringify(after));
  check('no unexpected console/page errors', errors.length === 0, errors.slice(0, 6).join(' || '));
  const fails = results.filter((r) => r.startsWith('FAIL'));
  console.log(results.join('\n'));
  console.log(`SUMMARY pass=${results.length - fails.length} fail=${fails.length}`);
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})();
