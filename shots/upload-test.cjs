// End-to-end test of /upload + menu consuming the uploaded AI assets.
// Usage: node upload-test.cjs   (expects shots/mock/bg.png and shots/mock/jet.png)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = 'http://127.0.0.1:8790';
const MOCK_BG = path.resolve(__dirname, 'mock/bg.png');
const MOCK_JET = path.resolve(__dirname, 'mock/jet.png');

(async () => {
  const browser = await chromium.launch({
    channel: 'chromium', headless: false,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-device-scale-factor=1'],
    env: { ...process.env, DISPLAY: process.env.DISPLAY || ':99' },
  });
  const results = [];
  const logs = [];
  const check = (name, cond, extra = '') => results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' :: ' + extra : ''}`);
  const attach = (p, tag) => {
    p.on('console', (m) => { if (m.type() === 'error') logs.push(`${tag}:E:${m.text().slice(0, 200)}`); });
    p.on('pageerror', (e) => logs.push(`${tag}:PE:${e.message.slice(0, 200)}`));
  };
  const api = async () => (await (await fetch(BASE + '/api/assets')).json()).assets;

  /* ---------------- A. upload page (portrait phone) ---------------- */
  const ctxA = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fa-IR' });
  await ctxA.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const A = await ctxA.newPage();
  attach(A, 'upload');
  A.on('dialog', (d) => d.accept());
  await A.goto(BASE + '/upload', { waitUntil: 'domcontentloaded' });
  await A.waitForSelector('.card[data-slot="menu-bg"]');
  check('upload page: 3 cards rendered', (await A.locator('.card').count()) === 3);
  check('upload page: prompts present', await A.evaluate(() => {
    const p = document.querySelectorAll('.prompt');
    return p.length === 2 && p[0].textContent.includes('desert military airbase at blue hour') && p[1].textContent.includes('HESA Saeqeh / Kowsar');
  }));
  check('upload page: no horizontal overflow', await A.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await A.screenshot({ path: 'shots/w1-upload-top.png' });
  await A.screenshot({ path: 'shots/w1-upload-full.png', fullPage: true });

  // copy prompt
  await A.locator('.card[data-slot="menu-bg"] [data-copy]').click();
  await A.waitForTimeout(250);
  check('copy button feedback', (await A.locator('.card[data-slot="menu-bg"] [data-copy]').textContent()).includes('کپی شد'));
  const clip = await A.evaluate(async () => { try { return await navigator.clipboard.readText(); } catch (e) { return 'ERR:' + e.message; } });
  check('prompt actually copied to clipboard', clip.includes('Photorealistic cinematic wide establishing shot') && clip.includes('no watermarks'), clip.startsWith('ERR') ? clip : '');

  // upload background
  await A.setInputFiles('.card[data-slot="menu-bg"] input[type=file]', MOCK_BG);
  await A.waitForSelector('.card[data-slot="menu-bg"].filled', { timeout: 20000 });
  check('bg uploaded → card filled', (await A.locator('.card[data-slot="menu-bg"] [data-state-title]').textContent()).includes('فعال'));
  check('bg preview loads', await A.evaluate(async () => { const i = document.querySelector('.card[data-slot="menu-bg"] .thumb img'); if (!i.complete) await new Promise((r) => { i.onload = r; i.onerror = r; }); return i.naturalWidth > 0; }));
  let a = await api();
  check('API: menu-bg registered as jpg/png', !!(a['menu-bg'] && /^menu-bg\.(jpg|png)$/.test(a['menu-bg'].file)), JSON.stringify(a['menu-bg'] && a['menu-bg'].url));

  // upload jet
  await A.setInputFiles('.card[data-slot="hero-jet"] input[type=file]', MOCK_JET);
  await A.waitForSelector('.card[data-slot="hero-jet"].filled', { timeout: 20000 });
  a = await api();
  check('API: hero-jet registered', !!(a['hero-jet'] && /^hero-jet\.(jpg|png)$/.test(a['hero-jet'].file)), JSON.stringify(a['hero-jet'] && a['hero-jet'].file));
  check('upload ok message shown (jet)', (await A.locator('.card[data-slot="hero-jet"] [data-msg]').textContent()).includes('آپلود شد'));
  await A.locator('.card[data-slot="hero-jet"]').scrollIntoViewIfNeeded();
  await A.waitForTimeout(300);
  await A.screenshot({ path: 'shots/w1-upload-after.png' });
  await A.screenshot({ path: 'shots/w1-upload-full-after.png', fullPage: true });

  /* ---------------- B. game menu using the uploaded images ---------------- */
  const ctxB = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fa-IR' });
  const B = await ctxB.newPage();
  attach(B, 'menu');
  await B.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await B.waitForFunction(() => window.__SP__ && !document.getElementById('app').classList.contains('is-loading'), null, { timeout: 30000 });
  await B.waitForTimeout(400);
  const st = await B.evaluate(() => {
    const app = document.getElementById('app');
    const bg = document.getElementById('menuBg'), jet = document.getElementById('heroJet');
    const r = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; };
    const lane = r(document.querySelector('.brand'));
    const act = r(document.querySelector('.actions'));
    return {
      cls: app.className, scene: !!window.__SP__.scene,
      bgOk: bg.complete && bg.naturalWidth > 0, jetOk: jet.complete && jet.naturalWidth > 0,
      bgDisplay: getComputedStyle(bg).display, jetDisplay: getComputedStyle(jet).display,
      bgInView: (bg.complete && bg.naturalWidth > 0) && bg.getBoundingClientRect().width > innerWidth * 0.98,
      jet: r(jet), lane, act, vw: innerWidth, vh: innerHeight,
      overflow: document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1,
    };
  });
  check('menu: has-bg + has-jet active', /\bhas-bg\b/.test(st.cls) && /\bhas-jet\b/.test(st.cls), st.cls);
  check('menu: WebGL fallback scene skipped (lighter on phone)', st.scene === false);
  check('menu: bg image loaded & displayed covering viewport', st.bgOk && st.bgDisplay === 'block' && st.bgInView);
  check('menu: hero jet loaded & displayed', st.jetOk && st.jetDisplay === 'block');
  check('menu: no overflow', !st.overflow);
  check('menu lane inside viewport on right', st.lane.l >= st.vw * 0.55 && st.lane.r <= st.vw && st.act.b <= st.vh && st.act.t >= 48, `lane x ${Math.round(st.lane.l)}..${Math.round(st.lane.r)}, actions y ${Math.round(st.act.t)}..${Math.round(st.act.b)}`);
  check('hero jet sits on the left, clear of menu lane', st.jet.l < 30 && st.jet.r <= st.lane.l + 1, `jet right ${Math.round(st.jet.r)} vs lane left ${Math.round(st.lane.l)}`);
  await B.screenshot({ path: 'shots/w1-home-bg.png' });

  // settings with pictorial bg
  await B.click('#btnSettings');
  await B.waitForTimeout(320);
  const note = await B.locator('#modalBody .fine').first().textContent();
  check('settings notes image background active', note.includes('پس‌زمینهٔ تصویری فعال است'), note);
  check('settings (no scene) sheet fits', await B.evaluate(() => { const s = document.querySelector('.sheet'); return s.scrollHeight <= s.clientHeight + 2; }));
  await B.click('[data-seg="quality"] button[data-v="med"]');
  check('quality still saves without 3D scene', await B.evaluate(() => window.__SP__.state.settings.quality === 'med' && JSON.parse(localStorage.getItem('separ_pars_save_v1')).settings.quality === 'med'));
  await B.screenshot({ path: 'shots/w1-settings-bg.png' });
  await B.keyboard.press('Escape');
  await B.waitForTimeout(250);

  // portrait gate with images
  await B.setViewportSize({ width: 390, height: 780 });
  await B.waitForTimeout(400);
  check('portrait gate shown over image menu', await B.evaluate(() => getComputedStyle(document.getElementById('rotateGate')).display === 'flex'));
  await B.screenshot({ path: 'shots/w1-portrait-bg.png' });
  await B.setViewportSize({ width: 844, height: 390 });
  await B.waitForTimeout(300);

  /* ---------------- C. remove assets from upload page ---------------- */
  check('upload page status after game test still filled', await A.locator('.card.filled').count() === 2);
  await A.locator('.card[data-slot="menu-bg"] .remove-btn').click();
  await A.waitForSelector('.card[data-slot="menu-bg"].empty', { timeout: 10000 });
  await A.locator('.card[data-slot="hero-jet"] .remove-btn').click();
  await A.waitForSelector('.card[data-slot="hero-jet"].empty', { timeout: 10000 });
  a = await api();
  check('API: both assets removed', a['menu-bg'] === null && a['hero-jet'] === null, JSON.stringify(a));
  const expFiles = ['menu-bg.png', 'menu-bg.jpg', 'hero-jet.png', 'hero-jet.jpg'].filter((f) => fs.existsSync(path.join(__dirname, '..', 'assets', f)));
  check('assets folder cleaned', expFiles.length === 0, expFiles.join(','));

  /* ---------------- D. menu falls back cleanly without assets ---------------- */
  await B.reload({ waitUntil: 'domcontentloaded' });
  await B.waitForFunction(() => window.__SP__ && !document.getElementById('app').classList.contains('is-loading'), null, { timeout: 45000 });
  await B.waitForTimeout(500);
  const fb = await B.evaluate(() => {
    const app = document.getElementById('app');
    const shown = (el) => el && getComputedStyle(el).display !== 'none';
    return {
      cls: app.className, scene: !!window.__SP__.scene,
      hasBg: app.classList.contains('has-bg'), hasJet: app.classList.contains('has-jet'),
      bgDisplay: getComputedStyle(document.getElementById('menuBg')).display,
      fallbackDisplay: getComputedStyle(document.querySelector('.fallback-bg')).display,
      sceneDisplay: getComputedStyle(document.getElementById('scene')).display,
    };
  });
  check('fallback: no asset classes after removal', !fb.hasBg && !fb.hasJet && fb.bgDisplay === 'none', JSON.stringify(fb));
  check('fallback: either 3D scene or CSS backdrop is visible', (fb.scene && fb.sceneDisplay !== 'none') || fb.fallbackDisplay !== 'none');
  await B.screenshot({ path: 'shots/w1-home-noassets.png' });

  console.log(results.join('\n'));
  console.log('LOGS', JSON.stringify(logs.slice(0, 12)));
  await ctxA.close(); await ctxB.close(); await browser.close();
})();
