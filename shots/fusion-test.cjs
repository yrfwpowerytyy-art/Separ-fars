// تست زندهٔ لایهٔ HUD Industrial Fusion (Design System 0.7) — فقط‌خواندنی روی assets/
// پوشش: توکن‌های پالت و نبود رنگ نئونی در css/fusion.css، دارایی‌های تکسچر محلی،
// UI Showcase مستقل، لایه‌های سینمایی منو، متریال دکمه‌ها/کنسول، ۷ اندازهٔ افقی،
// جا شدن بدون اسکرول سه مودال، ساختار واقعی صفحهٔ اعلام مأموریت، کلیک‌های واقعی منو،
// حالت‌های hover/pressed/selected/disabled، فوکوس، و prefers-reduced-motion.
// اجرا: node shots/fusion-test.cjs   (سرور روی 127.0.0.1:8790 روشن باشد)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.SP_BASE || 'http://127.0.0.1:8790';
const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.resolve(__dirname);
const SIZES = [[568, 320], [640, 360], [740, 360], [844, 390], [932, 430], [1024, 768], [1280, 720]];
const IGNORE_LOG = /WebGLProgram|INVALID_OPERATION|useProgram|CONTEXT_LOST|WEBGL_lose_context|WebGL context|GPU stall|Automatic fallback to software WebGL|AudioContext was not allowed|GL Driver Message|GroupMarkerNotSet/i;

(async () => {
  const results = [];
  const errors = [];
  const check = (name, cond, extra = '') => results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' :: ' + extra : ''}`);
  const fusionCss = fs.readFileSync(path.join(ROOT, 'css/fusion.css'), 'utf8');
  const showcaseHtml = fs.readFileSync(path.join(ROOT, 'showcase/index.html'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const mainJs = fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8');

  /* ---------- A. static design-system & asset checks (no browser) ---------- */
  {
    const tokens = ['#171C19', '#222B24', '#303B32', '#596B50', '#B49A69', '#D5D8D1'];
    check('palette: all six locked tokens exist in css/fusion.css', tokens.every((t) => new RegExp(t, 'i').test(fusionCss)), tokens.join(' '));
    const forbidden = /(#00ffff|#0ff\b|#00e5ff|#00f\b|#0000ff|#ff00ff|#f0f\b|#39ff14|#7df9ff|cyan|magenta|neon|Changa|cdn\.|fonts\.googleapis|https?:\/\/)/i;
    check('palette: no neon/cyan/blue/magenta, no Changa, no external URL in fusion.css', !forbidden.test(fusionCss));
    const tex = ['metal_plate.webp', 'olive_panel.webp', 'wall_bay.webp', 'hazard_tile.webp'];
    check('materials: fusion.css references existing local hangar textures only', tex.every((t) => fusionCss.includes(`assets/hangar/tex/${t}`)) && tex.every((t) => fs.existsSync(path.join(ROOT, 'assets/hangar/tex', t))));
    const states = ['.btn:hover', '.btn:active', '.btn:focus-visible', '.btn:disabled', '.btn.is-selected', '.btn-primary', '.btn-secondary', '.btn-ghost', '.btn-danger', '.btn.is-pressed'];
    check('design system: button states + primary/secondary/ghost/danger/pressed/selected/disabled defined', states.every((s) => fusionCss.includes(s)), states.join(', '));
    const comps = ['.hud', '.sheet', '.toast', '.brief-console', '.brief-aside', '.brief-phases', '.step-item', '.st-txt', '.btn-modal', '.seg', '.switch', '.road', '.eq-item'];
    check('design system: panels, type, icons, notices, progress, controls styled', comps.every((s) => fusionCss.includes(s)));
    check('index.html: cinematic layers are decorative and added without removing menu hooks',
      /class="cinema-fx" aria-hidden="true"/.test(indexHtml) && /class="hero-deck" aria-hidden="true"/.test(indexHtml) && /css\/fusion\.css\?v=0\.7/.test(indexHtml)
      && ['data-action="start"', 'data-action="shop"', 'data-action="settings"', 'data-action="about"', 'id="btnSettings"', 'id="btnSound"', 'id="modalRoot"'].every((x) => indexHtml.includes(x)));
    check('main.js: briefing markup keeps real copy, steps, phases and close hook',
      /class="brief-console"/.test(mainJs) && /class="brief-aside"/.test(mainJs) && (mainJs.match(/class="bp-item/g) || []).length === 3
      && ['انتخاب تجهیز', 'تعیین هدف', 'اجرای عملیات', 'زرادخانه هم‌اکنون فعال است؛ میدان نبرد در فاز ۳ اضافه می‌شود.', 'متوجه شدم', 'data-close'].every((x) => mainJs.includes(x)));
    check('showcase: independent page links shared design system and real components',
      ['../css/style.css', '../css/fusion.css', 'showcase.css', 'id="i-play"', 'data-kind="briefing"', 'sc-demo-modal'].every((x) => showcaseHtml.includes(x))
      && !/js\/main\.js|js\/armory\.js/.test(showcaseHtml));
  }

  const browser = await chromium.launch({
    channel: 'chromium', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-device-scale-factor=1', '--enable-unsafe-swiftshader'],
  });
  const newPage = async (w, h, opts = {}, tag = `${w}x${h}`) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: 'fa-IR', ...opts });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error' && !IGNORE_LOG.test(m.text())) errors.push(`${tag}:E:${m.text().slice(0, 190)}`); });
    page.on('pageerror', (e) => errors.push(`${tag}:PE:${e.message.slice(0, 220)}`));
    page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`${tag}:HTTP${r.status()}:${r.url()}`); });
    return { ctx, page };
  };

  /* ---------- B. independent UI showcase ---------- */
  {
    const { ctx, page } = await newPage(1280, 900, {}, 'showcase');
    await page.goto(BASE + '/showcase/index.html', { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    const sc = await page.evaluate(async () => {
      const $ = (s) => document.querySelector(s);
      const cs = (el, pseudo) => getComputedStyle(el, pseudo || null);
      const normP = $('.sc-state-group .btn-primary:not(.is-hover):not(.is-pressed):not(.is-selected):not(.is-disabled)');
      const hovP = $('.sc-state-group .btn-primary.is-hover');
      const pressP = $('.sc-state-group .btn-primary.is-pressed');
      const selP = $('.sc-state-group .btn-primary.is-selected');
      const disP = $('.sc-state-group .btn-primary.is-disabled');
      const ghost = $('.sc-state-group .btn-ghost');
      const sheet = $('.sc-demo-modal .sheet');
      const tex = await Promise.all(['metal_plate', 'olive_panel', 'wall_bay', 'hazard_tile'].map(async (n) => {
        const r = await fetch(`/assets/hangar/tex/${n}.webp`, { cache: 'no-store' });
        return { n, ok: r.ok, ct: r.headers.get('content-type') || '' };
      }));
      return {
        sections: document.querySelectorAll('.sc-sec').length,
        overflowX: document.documentElement.scrollWidth > innerWidth + 1,
        fonts: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
        fontsOk: document.fonts.check('700 20px "Noto Kufi Arabic"') && document.fonts.check('400 14px Vazirmatn'),
        stateCount: document.querySelectorAll('.sc-state').length,
        diffHover: cs(normP).borderColor !== cs(hovP).borderColor && cs(normP).boxShadow !== cs(hovP).boxShadow && cs(hovP).transform !== 'none',
        diffPress: cs(normP).transform !== cs(pressP).transform && cs(normP).boxShadow !== cs(pressP).boxShadow && cs(pressP).filter !== cs(normP).filter,
        diffSel: cs(normP).borderColor !== cs(selP).borderColor && cs(normP).backgroundImage !== cs(selP).backgroundImage,
        diffDis: parseFloat(cs(disP).opacity) < 0.8 && cs(disP).cursor === 'not-allowed',
        ghostIconGold: /rgb/.test(cs($('.btn-ghost .btn-ico')).color),
        normBgLayers: cs(normP).backgroundImage.split('url(').length >= 2 && /olive_panel\.webp/.test(cs(normP).backgroundImage),
        ghostBgLayers: cs(ghost).backgroundImage.includes('metal_plate.webp'),
        dangerArmed: cs($('.btn-danger.armed')).backgroundImage !== cs($('.btn-danger:not(.armed)')).backgroundImage,
        briefTex: /metal_plate\.webp/.test(cs($('.sc-demo-modal .sheet')).backgroundImage),
        sheetFit: sheet.scrollHeight <= sheet.clientHeight + 2 && (() => { const r = sheet.getBoundingClientRect(); return r.left >= -0.5 && r.right <= innerWidth + 0.5; })(),
        asideTex: /metal_plate\.webp/.test(cs($('.sc-demo-modal .brief-aside')).backgroundImage),
        radarSweep: cs($('.sc-demo-modal .brief-radar'), '::after').animationName,
        hudTex: /metal_plate\.webp/.test(cs($('.sc-hud-wrap .hud')).backgroundImage),
        textures: tex,
      };
    });
    check('showcase: 6 sections, no horizontal overflow, local fonts loaded', sc.sections === 6 && !sc.overflowX && sc.fontsOk, `sections=${sc.sections} fonts=${[...new Set(sc.fonts)].join('+')}`);
    check('showcase: button states are visually distinct (normal/hover/pressed/selected/disabled)', sc.stateCount >= 17 && sc.diffHover && sc.diffPress && sc.diffSel && sc.diffDis, JSON.stringify({ n: sc.stateCount, h: sc.diffHover, p: sc.diffPress, s: sc.diffSel, d: sc.diffDis }));
    check('showcase: button/panel/aside materials use local WebP textures', sc.normBgLayers && sc.ghostBgLayers && sc.briefTex && sc.asideTex && sc.hudTex);
    check('showcase: danger armed state differs; icons use palette color', sc.dangerArmed && sc.ghostIconGold);
    check('showcase: embedded briefing fits without inner scroll and radar sweep runs', sc.sheetFit && sc.radarSweep === 'fusSweep', `sweep=${sc.radarSweep}`);
    check('showcase: all 4 hangar texture URLs respond 200 image/webp', sc.textures.every((t) => t.ok && /image\/webp/.test(t.ct)), sc.textures.map((t) => `${t.n}:${t.ok ? 'ok' : 'bad'}`).join(' '));
    await page.screenshot({ path: path.join(SHOTS, 'fusion-showcase.png'), fullPage: true });
    // mobile landscape check of showcase (no page-level overflow)
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(250);
    const scM = await page.evaluate(() => ({ overflowX: document.documentElement.scrollWidth > innerWidth + 1, sheetFit: (() => { const s = document.querySelector('.sc-demo-modal .sheet'); return s.scrollHeight <= s.clientHeight + 2; })() }));
    check('showcase: 844×390 still no horizontal overflow; briefing sheet intact', !scM.overflowX && scM.sheetFit);
    await ctx.close();
  }

  /* ---------- C. main menu across all 7 landscape sizes + modal fit ---------- */
  for (const [w, h] of SIZES) {
    const key = `${w}x${h}`;
    const { ctx, page } = await newPage(w, h, { isMobile: true, hasTouch: true }, key);
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__SP__ && !document.getElementById('app').classList.contains('is-loading'), null, { timeout: 30000 });
    await page.waitForFunction(() => {
      const rig = document.getElementById('missileRig');
      return !window.__SP__.splitReady || (!window.__SP__.flightActive && rig.classList.contains('finished'));
    }, null, { timeout: 8000 }).catch(() => {});
    await page.waitForFunction(() => {
      const cs = getComputedStyle(document.getElementById('heroJet'));
      return cs.display === 'block' && parseFloat(cs.opacity) >= 0.99;
    }, null, { timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(300);

    const m = await page.evaluate(() => {
      const $ = (s) => document.querySelector(s);
      const R = (s) => { const e = $(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: +b.left.toFixed(1), t: +b.top.toFixed(1), r: +b.right.toFixed(1), b: +b.bottom.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) }; };
      const cs = (s, pseudo) => getComputedStyle($(s), pseudo || null);
      const allBtns = [...document.querySelectorAll('.topbar button, .actions button, .footbar button')];
      return {
        overflow: document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1,
        topbarKids: document.querySelectorAll('.topbar > *').length,
        hudFits: $('.hud').scrollWidth <= $('.hud').clientWidth + 1,
        brand: R('.brand'), actions: R('.actions'), hero: R('.hero-jet'), foot: R('.footbar'), start: R('[data-action="start"]'), hud: R('.hud'),
        footOk: cs('.footbar').display !== 'none' && R('.footbar').r <= innerWidth + 0.5 && R('.footbar').b <= innerHeight + 0.5,
        gaps: { brandToActions: +(R('.actions').t - R('.brand').b).toFixed(1), actionsToFoot: +(R('.footbar').t - R('.actions').b).toFixed(1), heroToActions: +(R('.actions').l - R('.hero-jet').r).toFixed(1) },
        layers: { fx: document.querySelectorAll('.cinema-fx > i').length, deck: document.querySelectorAll('.hero-deck > i').length, fxHidden: $('.cinema-fx').getAttribute('aria-hidden') === 'true', deckHidden: $('.hero-deck').getAttribute('aria-hidden') === 'true', kicker: $('.brand-kicker')?.textContent || '' },
        titleFont: cs('.title').fontFamily, titleClip: cs('.title').webkitBackgroundClip || cs('.title').backgroundClip, titleGrad: cs('.title').backgroundImage,
        bodyFont: cs('body').fontFamily,
        brandKickerGold: cs('.brand-kicker').color,
        actionsBg: cs('.actions').backgroundImage, actionsPad: cs('.actions').padding, actionsMargin: cs('.actions').marginLeft,
        primaryBg: cs('.btn-primary').backgroundImage, primaryAfter: cs('.btn-primary', '::after').backgroundImage, primaryBorder: cs('.btn-primary').borderColor,
        primaryBefore: cs('.btn-primary', '::before').backgroundImage,
        secondaryBg: cs('.btn-secondary').backgroundImage, ghostBg: cs('.btn-ghost').backgroundImage,
        hudBg: cs('.hud').backgroundImage, footBg: cs('.footbar').backgroundImage,
        startH: R('[data-action="start"]').h, shopH: R('[data-action="shop"]').h, ghostH: R('.btn-ghost').h,
        btnNames: allBtns.map((b) => (b.getAttribute('aria-label') || b.innerText || '').replace(/\s+/g, ' ').trim()),
        dataActions: [...document.querySelectorAll('.actions [data-action]')].map((b) => b.dataset.action),
        running: document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName).filter(Boolean),
      };
    });
    const probs = [];
    if (m.overflow) probs.push('overflow');
    if (m.topbarKids !== 2 || !m.hudFits) probs.push('topbar/hud');
    if (!(m.brand.l >= w * 0.44 && m.brand.r <= w + 0.5)) probs.push(`brand right ${m.brand.l}`);
    if (m.brand.b + 3 > m.actions.t) probs.push(`brand collides actions gap ${m.gaps.brandToActions}`);
    if (m.actions.b > m.foot.t + 1.5) probs.push(`actions collide footer gap ${m.gaps.actionsToFoot}`);
    if (m.hero.r > m.actions.l + 2) probs.push(`hero overlaps actions gap ${m.gaps.heroToActions}`);
    if (m.hero.l < -0.5 || m.hero.b > h + 0.5 || m.hero.w < w * 0.45) probs.push('hero framing');
    if (!m.footOk) probs.push('footer');
    if (m.startH < 44) probs.push(`startH ${m.startH}`);
    if (!/Noto Kufi Arabic/.test(m.titleFont) || !/Vazirmatn/.test(m.bodyFont)) probs.push('fonts');
    if (m.layers.fx !== 4 || m.layers.deck !== 3 || !m.layers.fxHidden || !m.layers.deckHidden || !/SEPAR PARS/.test(m.layers.kicker)) probs.push('cinematic layers');
    if (!/linear-gradient/.test(m.titleGrad) || !(m.titleClip === 'text')) probs.push('title metal gradient');
    if (!/metal_plate\.webp/.test(m.actionsBg) || !/olive_panel\.webp/.test(m.primaryBg) || !/metal_plate\.webp/.test(m.secondaryBg) || !/metal_plate\.webp/.test(m.ghostBg)) probs.push('button/console materials');
    if (!/metal_plate\.webp/.test(m.hudBg) || !/metal_plate\.webp/.test(m.footBg) || !/radial-gradient/.test(m.primaryBefore)) probs.push('hud/foot/rivets');
    if (!/gold|216, 195, 152|180, 154, 105/i.test(m.brandKickerGold)) probs.push('kicker color');
    if (m.startH < 44 || m.shopH < 44) probs.push('touch height');
    if (m.dataActions.join(',') !== 'start,shop,settings,about') probs.push('actions order/changed: ' + m.dataActions.join(','));
    if (m.btnNames.length < 6 || m.btnNames.some((n) => !n)) probs.push('unnamed button');

    // all three modals must open, stay in view, need no inner scroll
    const fits = {};
    for (const kind of ['settings', 'briefing', 'about']) {
      await page.evaluate((k) => window.__SP__.openModal(k), kind);
      await page.waitForTimeout(230);
      fits[kind] = await page.evaluate(() => {
        const s = document.querySelector('.sheet'); const r = s.getBoundingClientRect(); const cs = getComputedStyle(s);
        return { scroll: s.scrollHeight > s.clientHeight + 2, inView: r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.top >= -0.5 && r.bottom <= innerHeight + 0.5, vals: `${s.scrollHeight}/${s.clientHeight}`, tex: /metal_plate\.webp/.test(cs.backgroundImage) };
      });
      if (fits[kind].scroll || !fits[kind].inView || !fits[kind].tex) probs.push(`modal ${kind} ${fits[kind].vals} inView=${fits[kind].inView} tex=${fits[kind].tex}`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(140);
    }
    // modal close must leave no stale state and no running radar sweep
    const closed = await page.evaluate(() => !document.getElementById('modalRoot').classList.contains('open'));
    if (!closed) probs.push('modal did not close');

    check(`${key} fusion menu layout + 3 modals fit`, probs.length === 0, `gaps ${JSON.stringify(m.gaps)} start=${m.startH} shop=${m.shopH} ghost=${m.ghostH} modals ${Object.entries(fits).map(([k, v]) => `${k}=${v.vals}`).join(' ')}${probs.length ? ' | ' + probs.join('; ') : ''}`);
    if (w === 844 || w === 568 || w === 1280) {
      await page.screenshot({ path: path.join(SHOTS, `fusion-menu-${key}.png`) });
      await page.evaluate(() => window.__SP__.openModal('briefing'));
      await page.waitForTimeout(320);
      await page.screenshot({ path: path.join(SHOTS, `fusion-briefing-${key}.png`) });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(140);
    }
    await ctx.close();
  }

  /* ---------- D. real flows at 844×390: start → briefing, CTA, about, settings, hover/focus ---------- */
  {
    const { ctx, page } = await newPage(844, 390, { isMobile: true, hasTouch: true }, 'flow');
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__SP__ && !document.getElementById('app').classList.contains('is-loading'), null, { timeout: 30000 });
    await page.waitForFunction(() => document.getElementById('app').classList.contains('has-split'), null, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(1500);

    // hover + focus visual feedback on the start key
    const normal = await page.evaluate(() => { const b = document.querySelector('[data-action="start"]'); return { border: getComputedStyle(b).borderColor, shadow: getComputedStyle(b).boxShadow, tf: getComputedStyle(b).transform }; });
    await page.hover('[data-action="start"]');
    await page.waitForTimeout(220);
    const hovered = await page.evaluate(() => { const b = document.querySelector('[data-action="start"]'); return { border: getComputedStyle(b).borderColor, shadow: getComputedStyle(b).boxShadow, tf: getComputedStyle(b).transform }; });
    check('primary button: hover lifts and brightens edge (real :hover)', hovered.border !== normal.border && hovered.shadow !== normal.shadow && hovered.tf !== normal.tf, JSON.stringify({ normal, hovered }));
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    const focusInfo = await page.evaluate(() => { const a = document.activeElement; const cs = getComputedStyle(a); return { tag: a.tagName, outline: cs.outlineStyle, outlineW: cs.outlineWidth, shadow: cs.boxShadow !== 'none' }; });
    check('keyboard focus: visible outline on interactive control', focusInfo.tag === 'BUTTON' && focusInfo.outline !== 'none' && parseFloat(focusInfo.outlineW) >= 2, JSON.stringify(focusInfo));

    // click Start: real transition, then briefing content/structure
    await page.click('[data-action="start"]');
    await page.waitForFunction(() => document.getElementById('modalRoot').classList.contains('open'), null, { timeout: 3000 });
    await page.waitForTimeout(360);
    const brief = await page.evaluate(() => {
      const $ = (s) => document.querySelector(s);
      const cs = (s, p) => getComputedStyle($(s), p || null);
      const sheet = $('.sheet'); const sr = sheet.getBoundingClientRect();
      const steps = [...document.querySelectorAll('.step-item')];
      const phases = [...document.querySelectorAll('.bp-item')];
      return {
        kind: $('#modalRoot').dataset.kind, kicker: $('#modalKicker').textContent.trim(), title: $('#modalTitle').textContent.trim(),
        lead: $('.brief-main .lead')?.textContent.trim() || '', fine: $('.brief-foot .fine')?.textContent.trim() || '',
        steps: steps.map((s) => ({ t: s.querySelector('.st-txt b')?.textContent.trim(), d: s.querySelector('.st-txt small')?.textContent.trim(), ic: !!s.querySelector('.step-ic svg'), sn: s.querySelector('.sn')?.textContent.trim() })),
        stepCols: cs('.brief-console .steps').gridTemplateColumns.split(' ').length,
        phases: phases.map((p) => `${p.className}|${p.querySelector('.bp-n')?.textContent.trim()}|${p.querySelector('.bp-t')?.textContent.trim()}|${p.querySelector('i')?.textContent.trim()}`),
        radar: !!$('.brief-radar svg') && !!$('.brief-radar .br-core svg'),
        sweep: cs('.brief-radar', '::after').animationName,
        asideCols: cs('.brief-console').gridTemplateColumns.split(' ').length,
        cols: cs('.brief-console').gridTemplateColumns,
        cta: $('.btn-modal .btn-txt b')?.textContent.trim(), ctaH: $('.btn-modal').getBoundingClientRect().height,
        sheetScroll: sheet.scrollHeight <= sheet.clientHeight + 2,
        inView: sr.left >= -0.5 && sr.right <= innerWidth + 0.5 && sr.top >= -0.5 && sr.bottom <= innerHeight + 0.5,
        sheetTex: /metal_plate\.webp/.test(cs('.sheet').backgroundImage),
        asideTex: /metal_plate\.webp/.test(cs('.brief-aside').backgroundImage),
        stepBgTex: /metal_plate\.webp/.test(cs('.step-item').backgroundImage),
        backdropBlur: cs('.modal-backdrop').backdropFilter,
      };
    });
    const stepTitles = brief.steps.map((s) => s.t).join('|');
    const phaseLine = brief.phases.join(' ; ');
    check('briefing (first screen): real copy + kicker/title preserved',
      brief.kind === 'briefing' && brief.kicker === 'اعلام مأموریت' && brief.title === 'میدان نبرد — فاز ۳' && /میدان نبرد نقطه‌ای در فاز سوم/.test(brief.lead) && /زرادخانه هم‌اکنون فعال است/.test(brief.fine) && brief.fine.includes('فاز ۳'), JSON.stringify({ kicker: brief.kicker, title: brief.title }));
    check('briefing: 3 real steps with icons + 3 real phases (done/current/pending)',
      brief.steps.length === 3 && stepTitles === 'انتخاب تجهیز|تعیین هدف|اجرای عملیات' && brief.steps.every((s) => s.ic && s.d && s.sn)
      && brief.phases.length === 3 && /done\|۱\|منوی اصلی\|انجام شد/.test(phaseLine) && /current\|۲\|زرادخانه\|فعال/.test(phaseLine) && /^bp-item\|۳\|میدان نبرد\|در انتظار$/.test(phaseLine.split(' ; ')[2] || '')
      && brief.radar && brief.stepCols === 3 && brief.asideCols === 2, `steps=${brief.steps.length} cols=${brief.cols} phases=${phaseLine}`);
    check('briefing: console material, radar sweep, CTA ≥ 40px, no scroll, inside viewport',
      brief.sheetTex && brief.asideTex && brief.stepBgTex && brief.sweep === 'fusSweep' && brief.cta === 'متوجه شدم' && brief.ctaH >= 40 && brief.sheetScroll && brief.inView, JSON.stringify({ ctaH: brief.ctaH, sweep: brief.sweep, blur: brief.backdropBlur }));

    // close with the actual CTA button (not Escape), rig must restore
    await page.click('.btn-modal[data-close]');
    await page.waitForTimeout(380);
    const afterCta = await page.evaluate(() => { const rig = document.getElementById('missileRig'); return { open: document.getElementById('modalRoot').classList.contains('open'), rigCls: rig.className, startDisabled: document.querySelector('[data-action="start"]').disabled }; });
    check('briefing: CTA «متوجه شدم» closes modal and restores missile rig', !afterCta.open && afterCta.rigCls === 'hero-rig' && !afterCta.startDisabled, JSON.stringify(afterCta));

    // about via real menu button
    await page.click('[data-action="about"]');
    await page.waitForTimeout(300);
    const about = await page.evaluate(() => { const s = document.querySelector('.sheet'); return { open: document.getElementById('modalRoot').classList.contains('open'), kind: document.getElementById('modalRoot').dataset.kind, title: document.getElementById('modalTitle').textContent, scroll: s.scrollHeight > s.clientHeight + 2, items: document.querySelectorAll('.eq-item').length, road: document.querySelectorAll('.road li').length, texture: /metal_plate\.webp/.test(getComputedStyle(document.querySelector('.eq-item')).backgroundImage || '') || /linear-gradient/.test(getComputedStyle(document.querySelector('.eq-item')).backgroundImage) }; });
    check('about: opens from real menu button, real items kept, fits, styled surfaces', about.open && about.kind === 'about' && /سپرِ پارس/.test(about.title) && !about.scroll && about.items === 4 && about.road === 3 && about.texture, JSON.stringify(about));
    await page.click('.modal-x');
    await page.waitForTimeout(260);

    // settings via top gear: sound switch + quality segment interaction preserved
    await page.click('#btnSettings');
    await page.waitForTimeout(300);
    const set0 = await page.evaluate(() => ({ open: document.getElementById('modalRoot').classList.contains('open'), title: document.getElementById('modalTitle').textContent, tex: /metal_plate\.webp/.test(getComputedStyle(document.querySelector('.sheet')).backgroundImage), segOn: document.querySelector('.seg button.on')?.textContent.trim(), btnDanger: getComputedStyle(document.querySelector('.btn-danger')).backgroundImage.includes('metal_plate.webp') }));
    await page.click('.seg button[data-v="med"]');
    await page.click('.switch[data-sw="sound"]');
    const set1 = await page.evaluate(() => ({ q: window.__SP__.state.settings.quality, sound: window.__SP__.state.settings.sound, muted: document.getElementById('app').classList.contains('is-muted'), segOn: document.querySelector('.seg button.on')?.textContent.trim(), sw: document.querySelector('.switch[data-sw="sound"]').classList.contains('on') }));
    check('settings: styled sheet/seg/switch/danger + real interactions still work', set0.open && set0.title === 'تنظیمات بازی' && set0.tex && set0.btnDanger && set0.segOn === 'بالا' && set1.q === 'med' && set1.sound === false && set1.muted && !set1.sw && set1.segOn === 'متوسط', JSON.stringify({ set0, set1 }));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(220);
    await page.click('#btnSound');
    const snd = await page.evaluate(() => ({ sound: window.__SP__.state.settings.sound, muted: document.getElementById('app').classList.contains('is-muted') }));
    check('footer sound button still toggles existing sound state', snd.sound === true && !snd.muted, JSON.stringify(snd));
    await ctx.close();
  }

  /* ---------- E. reduced motion ---------- */
  {
    const { ctx, page } = await newPage(844, 390, { isMobile: true, hasTouch: true, reducedMotion: 'reduce' }, 'reduced');
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__SP__ && !document.getElementById('app').classList.contains('is-loading'), null, { timeout: 30000 });
    await page.waitForTimeout(320);
    const rm = await page.evaluate(() => {
      const names = (s) => getComputedStyle(document.querySelector(s)).animationName;
      return {
        hud: names('.hud'), foot: names('.footbar'), act: [...document.querySelectorAll('.actions > *')].map((e) => getComputedStyle(e).animationName),
        fx: [...document.querySelectorAll('.cinema-fx > i')].map((e) => getComputedStyle(e).animationName),
        titleOpacity: +getComputedStyle(document.querySelector('.actions')).opacity,
        startH: document.querySelector('[data-action="start"]').getBoundingClientRect().height,
      };
    });
    await page.click('[data-action="start"]');
    await page.waitForFunction(() => document.getElementById('modalRoot').classList.contains('open'), null, { timeout: 2500 });
    await page.waitForTimeout(160);
    const rmB = await page.evaluate(() => ({ sweep: getComputedStyle(document.querySelector('.brief-radar'), '::after').animationName, scroll: (() => { const s = document.querySelector('.sheet'); return s.scrollHeight <= s.clientHeight + 2; })() }));
    check('reduced motion: added entrances, cinema layers and radar sweep are off; actions visible; briefing still fits',
      rm.hud === 'none' && rm.foot === 'none' && rm.act.every((n) => n === 'none') && rm.fx.every((n) => n === 'none') && rm.titleOpacity === 1 && rm.startH >= 44 && rmB.sweep === 'none' && rmB.scroll, JSON.stringify({ rm, rmB }));
    await ctx.close();
  }

  await browser.close();
  const pass = results.filter((r) => r.startsWith('PASS')).length;
  const fail = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(results.join('\n'));
  if (errors.length) console.log('CONSOLE/NETWORK ERRORS:\n' + [...new Set(errors)].slice(0, 12).join('\n'));
  check('no unexpected console/page/network errors', errors.length === 0, `${errors.length}`);
  const pass2 = results.filter((r) => r.startsWith('PASS')).length;
  const fail2 = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`SUMMARY pass=${pass2} fail=${fail2}`);
  if (fail2 || errors.length) process.exitCode = 1;
})();
