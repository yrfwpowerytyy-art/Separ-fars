// Screenshot the menu with the user's real AI assets at several landscape sizes.
// Usage: node user-assets-shot.cjs [tag]
const { chromium } = require('playwright');
(async () => {
  const tag = process.argv[2] || 'ua';
  const SIZES = [[844, 390], [932, 430], [640, 360], [1280, 720]];
  const browser = await chromium.launch({
    channel: 'chromium', headless: false,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-device-scale-factor=1'],
    env: { ...process.env, DISPLAY: process.env.DISPLAY || ':99' },
  });
  const logs = [];
  for (const [w, h] of SIZES) {
    // reduced motion keeps the missile parked at rest for clean stills (no launch during the screenshot)
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fa-IR', reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') logs.push(`${w}x${h}:E:${m.text().slice(0, 160)}`); });
    page.on('pageerror', (e) => logs.push(`${w}x${h}:PE:${e.message.slice(0, 160)}`));
    await page.goto('http://127.0.0.1:8790/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__SP__ && !document.getElementById('app').classList.contains('is-loading') && document.getElementById('app').classList.contains('has-bg') && document.getElementById('app').classList.contains('has-jet'), null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    const m = await page.evaluate(() => {
      const R = (sel) => { const b = document.querySelector(sel).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; };
      const bg = document.getElementById('menuBg'), jet = document.getElementById('heroJet');
      return {
        cls: document.getElementById('app').className, scene: !!window.__SP__.scene,
        bgNatural: [bg.naturalWidth, bg.naturalHeight], jetNatural: [jet.naturalWidth, jet.naturalHeight],
        brand: R('.brand'), actions: R('.actions'), foot: R('.footbar'), hero: R('.hero-jet'), crest: R('.crest'),
        top: [...document.querySelectorAll('.topbar > *')].map((el) => { const b = el.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; }),
        overflow: document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1,
      };
    });
    console.log(`${w}x${h}`, JSON.stringify(m));
    await page.screenshot({ path: `shots/${tag}-${w}x${h}-home.png` });
    if (w === 844) {
      await page.click('#btnSettings'); await page.waitForTimeout(350);
      await page.screenshot({ path: `shots/${tag}-settings.png` });
      await page.keyboard.press('Escape'); await page.waitForTimeout(250);
      await page.click('[data-action="shop"]'); await page.waitForTimeout(350);
      await page.screenshot({ path: `shots/${tag}-shop.png` });
      await page.keyboard.press('Escape'); await page.waitForTimeout(250);
      await page.click('[data-action="about"]'); await page.waitForTimeout(350);
      await page.screenshot({ path: `shots/${tag}-about.png` });
      await page.keyboard.press('Escape'); await page.waitForTimeout(250);
      await page.click('[data-action="start"]'); await page.waitForTimeout(350);
      await page.screenshot({ path: `shots/${tag}-start.png` });
      await page.keyboard.press('Escape'); await page.waitForTimeout(250);
      await page.setViewportSize({ width: 390, height: 780 }); await page.waitForTimeout(500);
      await page.screenshot({ path: `shots/${tag}-portrait.png` });
    }
    await ctx.close();
  }
  console.log('LOGS', JSON.stringify(logs.slice(0, 12)));
  await browser.close();
})();
