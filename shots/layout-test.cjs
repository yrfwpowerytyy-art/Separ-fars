// Read-only layout check across 7 landscape sizes using the live app and the real uploaded assets.
// No uploads, removals or mocks: assets/ is never modified. (Supersedes the old mock-upload layout test.)
// Usage: PLAYWRIGHT_BROWSERS_PATH=/root/.cache/ms-playwright NODE_PATH=/usr/local/lib/node_modules node shots/layout-test.cjs
const { chromium } = require('playwright');

const BASE = 'http://127.0.0.1:8790';
const SIZES = [[568, 320], [640, 360], [740, 360], [844, 390], [932, 430], [1024, 768], [1280, 720]];

(async () => {
  const browser = await chromium.launch({
    channel: 'chromium', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-device-scale-factor=1', '--enable-unsafe-swiftshader'],
  });
  const results = [];
  const errors = [];
  const check = (name, cond, extra = '') => results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' :: ' + extra : ''}`);

  for (const [w, h] of SIZES) {
    const key = `${w}x${h}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fa-IR', reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error' && !/WebGLProgram|INVALID_OPERATION|useProgram|CONTEXT_LOST|WEBGL_lose_context|WebGL context|GPU stall|Automatic fallback|AudioContext was not allowed|GL Driver Message/i.test(m.text())) errors.push(`[${key}] ${m.text().slice(0, 160)}`); });
    page.on('pageerror', (e) => errors.push(`[${key}] PE ${e.message.slice(0, 160)}`));
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__SP__ && !document.getElementById('app').classList.contains('is-loading'), null, { timeout: 30000 });
    await page.waitForTimeout(650);

    const m = await page.evaluate(() => {
      const R = (s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
      const bg = document.getElementById('menuBg'), jet = document.getElementById('heroJet');
      return {
        app: document.getElementById('app').className, bgOk: bg.complete && bg.naturalWidth > 0, bgSrc: bg.currentSrc || bg.src,
        jetOk: jet.complete && jet.naturalWidth > 0, jetSrc: jet.currentSrc || jet.src, jetDisp: getComputedStyle(jet).display,
        brand: R('.brand'), actions: R('.actions'), hero: R('#heroJet'), foot: R('.footbar'), start: R('[data-action="start"]'),
        overflowX: document.documentElement.scrollWidth > innerWidth + 1, overflowY: document.documentElement.scrollHeight > innerHeight + 1,
        titleFont: getComputedStyle(document.querySelector('.title')).fontFamily,
      };
    });
    const probs = [];
    if (!m.bgOk || !m.jetOk) probs.push('AI images not loaded');
    if (!/\/assets\/opt\/menu-bg\.webp/.test(m.bgSrc) || !/\/assets\/opt\/hero-jet-body\.webp/.test(m.jetSrc)) probs.push('expected WebP derivatives');
    if (m.overflowX || m.overflowY) probs.push('page overflow');
    if (!/Noto Kufi Arabic/.test(m.titleFont)) probs.push('title font');
    if (!m.actions || m.actions.l < 0 || m.actions.r > w + 0.5 || m.actions.b > m.foot.t + 2 || m.actions.t < m.brand.b - 1) probs.push('menu lane out of bounds / collides');
    if (!m.brand || m.brand.l < w * 0.42 || m.brand.r > w + 0.5 || m.brand.t < -0.5) probs.push('brand lane');
    if (!m.hero || m.hero.l < -0.5 || m.hero.r > m.actions.l + 2 || m.hero.b > h + 0.5 || m.hero.w < w * 0.4) probs.push('hero lane');
    if (!m.start || m.start.h < 44) probs.push('start button too short');
    if (!m.foot || m.foot.b > h + 0.5 || m.foot.l < -0.5) probs.push('footer');
    // modals (settings / briefing / about) must fit without inner scroll on every size
    for (const kind of ['settings', 'briefing', 'about']) {
      await page.evaluate((k) => window.__SP__.openModal(k), kind);
      await page.waitForTimeout(230);
      const fit = await page.evaluate(() => { const s = document.querySelector('.sheet'); const r = s.getBoundingClientRect(); return { scroll: s.scrollHeight > s.clientHeight + 2, inside: r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.top >= -0.5 && r.bottom <= innerHeight + 0.5, vals: `${s.scrollHeight}/${s.clientHeight}` }; });
      if (fit.scroll || !fit.inside) probs.push(`modal ${kind} ${fit.vals} inside=${fit.inside}`);
      await page.keyboard.press('Escape'); await page.waitForTimeout(160);
    }
    check(`${key} layout`, probs.length === 0, probs.join(', '));
    await ctx.close();
  }
  check('no unexpected console errors', errors.length === 0, errors.slice(0, 4).join(' || '));
  console.log(results.join('\n'));
  const fails = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`SUMMARY pass=${results.length - fails} fail=${fails}`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})();
