// Animation-state screenshots using deterministic simulation stepping with the live loop paused.
// Usage: node anim.cjs <width> <height> <prefix> [mode]
const { chromium } = require('playwright');

(async () => {
  const [w, h, prefix, mode = 'all'] = process.argv.slice(2);
  const browser = await chromium.launch({
    channel: 'chromium', headless: false,
    args: ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-device-scale-factor=1'],
    env: { ...process.env, DISPLAY: process.env.DISPLAY || ':99', LIBGL_ALWAYS_SOFTWARE: '1', GALLIUM_DRIVER: 'llvmpipe' },
  });
  const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fa-IR' });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => logs.push('PAGEERR ' + e.message.slice(0, 300)));
  await page.goto('http://127.0.0.1:8790/', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__SP__ && window.__SP__.scene && window.__frames >= 1, null, { timeout: 120000 });
  await page.waitForTimeout(2600);

  const run = (code, arg) => page.evaluate(code, arg);
  const adv = async (sec) => {
    await run((s) => {
      const sc = window.__SP__.scene;
      sc.debugAdvance(s);
    }, sec);
    await page.waitForTimeout(120);
  };
  const state = async () => page.evaluate(() => ({ info: window.__SP__.scene.getInfo(), frames: window.__frames }));
  const shot = async (name) => { await page.screenshot({ path: `${prefix}-${name}.png` }); console.log('shot', name, JSON.stringify(await state())); };

  // freeze the live loop for deterministic frames
  await run(() => window.__SP__.scene.pause());

  console.log('t0', JSON.stringify(await state()));
  if (mode === 'all' || mode === 'launch') {
    await adv(2.43);            // idle -> ignite
    await shot('ignite');
    await adv(0.5);             // into flight
    await shot('fly1');
    await adv(0.5);
    await shot('fly2');
    await adv(0.36);            // reaches target -> burst starts
    await shot('fly3');
    await adv(0.22);            // burst begins
    await shot('burst');
    await adv(0.3);
    await shot('burst2');
    await adv(0.35);
    await shot('burst3');
    await adv(0.7);             // back to idle
    await shot('after');
  }
  if (mode === 'all' || mode === 'flyby') {
    await run(() => window.__SP__.scene.triggerFlyby());
    await adv(2.8);
    await shot('flyby1');
    await adv(1.2);
    await shot('flyby2');
    await adv(1.2);
    await shot('flyby3');
  }
  console.log('logs', logs.slice(0, 6));
  await browser.close();
})();
