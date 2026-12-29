// Usage: node shoot.cjs <width> <height> <out.png> [action] [waitMs]
// Runs full Chromium (headed) on Xvfb with Mesa llvmpipe (software OpenGL) for real WebGL2.
const { chromium } = require('playwright');

(async () => {
  const [w, h, out, action = '', waitMs = '2600'] = process.argv.slice(2);
  const browser = await chromium.launch({
    channel: 'chromium',
    headless: false,
    args: [
      '--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--no-sandbox',
      '--disable-dev-shm-usage', '--hide-scrollbars', '--force-device-scale-factor=1',
    ],
    env: { ...process.env, DISPLAY: process.env.DISPLAY || ':99', LIBGL_ALWAYS_SOFTWARE: '1', GALLIUM_DRIVER: 'llvmpipe' },
  });
  const ctx = await browser.newContext({
    viewport: { width: +w, height: +h },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    locale: 'fa-IR',
  });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text().slice(0, 500)}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message.slice(0, 500)}`));
  await page.goto('http://127.0.0.1:8790/', { waitUntil: 'load' });
  await page.waitForTimeout(+waitMs);

  if (action === 'settings') {
    await page.click('#btnSettings');
    await page.waitForTimeout(700);
  } else if (action === 'start') {
    await page.click('[data-action="start"]');
    await page.waitForTimeout(800);
  } else if (action === 'shop') {
    await page.click('[data-action="shop"]');
    await page.waitForTimeout(800);
  } else if (action === 'about') {
    await page.click('[data-action="about"]');
    await page.waitForTimeout(800);
  } else if (action.startsWith('wait:')) {
    await page.waitForTimeout(+action.slice(5));
  } else if (action.startsWith('wait:') || action === 'launch' || action === 'flyby') {
    // handled below after initial wait
  }
  if (action === 'launch') {
    await page.evaluate(() => window.__SP__.scene && window.__SP__.scene.triggerLaunch());
    await page.waitForTimeout(3200);
  } else if (action === 'launch2') {
    await page.evaluate(() => window.__SP__.scene && window.__SP__.scene.triggerLaunch());
    await page.waitForTimeout(11000);
  } else if (action === 'flyby') {
    await page.evaluate(() => window.__SP__.scene && window.__SP__.scene.triggerFlyby());
    await page.waitForTimeout(4200);
  }

  const info = await page.evaluate(() => ({
    webgl: !document.getElementById('app').classList.contains('no-webgl'),
    sceneInfo: window.__SP__ && window.__SP__.scene ? window.__SP__.scene.getInfo() : null,
    loading: document.getElementById('app').classList.contains('is-loading'),
    frames: window.__frames || null,
  })).catch((e) => ({ error: String(e) }));

  await page.screenshot({ path: out, type: 'png' });
  console.log(JSON.stringify({ out, info, logs: logs.slice(0, 10) }, null, 1));
  await browser.close();
})();
