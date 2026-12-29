// Read-only UI smoke test for the v0.7 redesign (real assets, isolated browser context).
// Covers: menu boot, start transition → briefing → rig restore, settings, armory open/close, reset, portrait gate.
// Usage: PLAYWRIGHT_BROWSERS_PATH=/root/.cache/ms-playwright NODE_PATH=/usr/local/lib/node_modules node shots/ui-test.cjs [shot-prefix] [width] [height]
const { chromium } = require('playwright');

const [prefix = 'shots/ui', W = '844', H = '390'] = process.argv.slice(2);
const BASE = 'http://127.0.0.1:8790';
const IGNORE = /WebGLProgram|INVALID_OPERATION|useProgram|CONTEXT_LOST|WEBGL_lose_context|WebGL context|GPU stall|Automatic fallback to software WebGL|AudioContext was not allowed|GL Driver Message|GroupMarkerNotSet/i;

(async () => {
  const browser = await chromium.launch({
    channel: 'chromium', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-device-scale-factor=1', '--enable-unsafe-swiftshader'],
  });
  const ctx = await browser.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fa-IR' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push('E:' + m.text().slice(0, 180)); });
  page.on('pageerror', (e) => errors.push('PE:' + e.message.slice(0, 200)));
  const results = [];
  const check = (name, cond, extra = '') => results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' :: ' + extra : ''}`);
  const shot = (name, delay = 250) => page.waitForTimeout(delay).then(() => page.screenshot({ path: `${prefix}-${name}.png` }));

  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__SP__ && !document.getElementById('app').classList.contains('is-loading'), null, { timeout: 30000 });
  await page.waitForFunction(() => !window.__SP__.splitReady || (!window.__SP__.flightActive && document.getElementById('missileRig').classList.contains('finished')), null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(400);

  const boot = await page.evaluate(() => ({
    save: localStorage.getItem('separ_pars_save_v1'),
    cls: document.getElementById('app').className,
    scene: window.__SP__.scene,
    bg: document.getElementById('menuBg').currentSrc, jet: document.getElementById('heroJet').currentSrc,
    gate: getComputedStyle(document.getElementById('rotateGate')).display,
    overflow: document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1,
  }));
  check('menu boots with WebP split assets and no 3D scene on top of AI background', boot.save === null && /has-bg/.test(boot.cls) && /has-split/.test(boot.cls) && boot.scene === null && /\/assets\/opt\/menu-bg\.webp/.test(boot.bg) && /\/assets\/opt\/hero-jet-body\.webp/.test(boot.jet) && boot.gate === 'none' && !boot.overflow, JSON.stringify(boot));
  await shot('menu', 250);

  // start transition → briefing modal → close restores the missile rig for replay
  const t0 = Date.now();
  await page.click('[data-action="start"]');
  await page.waitForFunction(() => document.getElementById('app').classList.contains('is-launching') && document.querySelector('[data-action="start"]').disabled, null, { timeout: 700 }).catch(() => {});
  const early = await page.evaluate(() => ({ launching: document.getElementById('app').classList.contains('is-launching'), disabled: document.querySelector('[data-action="start"]').disabled, flight: window.__SP__.flightActive }));
  await page.evaluate(() => document.querySelector('[data-action="start"]').click()); // double tap must be ignored
  await page.waitForFunction(() => document.getElementById('modalRoot').classList.contains('open'), null, { timeout: 3000 });
  const elapsed = Date.now() - t0;
  await page.waitForTimeout(260);
  const brief = await page.evaluate(() => ({ title: document.getElementById('modalTitle').textContent, open: document.getElementById('modalRoot').classList.contains('open'), launching: document.getElementById('app').classList.contains('is-launching'), disabled: document.querySelector('[data-action="start"]').disabled }));
  check('start plays short launch transition then opens briefing once', early.launching && early.disabled && early.flight && elapsed >= 380 && elapsed <= 1800 && brief.open && /میدان نبرد/.test(brief.title) && !brief.launching && !brief.disabled, JSON.stringify({ early, elapsed, brief }));
  await shot('briefing', 100);
  await page.click('.modal-x');
  const restored = await page.waitForFunction(() => { const r = document.getElementById('missileRig'); return !window.__SP__.flightActive && r.className === 'hero-rig' && getComputedStyle(r).display === 'block' && !document.querySelector('[data-action="start"]').disabled; }, null, { timeout: 5000 }).then(() => true).catch(() => false);
  check('closing briefing restores the missile rig at rest (replayable)', restored);

  // header real data + settings persistence
  const head = await page.evaluate(() => ({ name: document.getElementById('pName').textContent, coins: document.getElementById('coinVal').textContent, gems: document.getElementById('gemVal').textContent, sound: document.getElementById('soundLbl').textContent, phase: document.getElementById('phaseLabel').textContent }));
  check('header shows real save data', head.name === 'فرمانده' && head.coins === '۲٬۵۰۰' && head.gems === '۱۲' && head.sound === 'روشن' && /زرادخانه/.test(head.phase), JSON.stringify(head));
  await page.click('#btnSettings'); await page.waitForTimeout(300);
  await page.click('[data-seg="quality"] button[data-v="low"]');
  await page.click('.switch[data-sw="sound"]');
  const st = await page.evaluate(() => { const s = window.__SP__.state.settings; const saved = JSON.parse(localStorage.getItem('separ_pars_save_v1') || '{}'); return { q: s.quality, sound: s.sound, savedQ: saved.settings && saved.settings.quality, savedSound: saved.settings && saved.settings.sound, muted: document.getElementById('app').classList.contains('is-muted'), label: document.getElementById('soundLbl').textContent }; });
  check('settings apply + persist (quality low, sound off reflected in header)', st.q === 'low' && st.savedQ === 'low' && st.sound === false && st.savedSound === false && st.muted && st.label === 'خاموش', JSON.stringify(st));
  await page.click('.switch[data-sw="sound"]');
  await page.keyboard.press('Escape'); await page.waitForTimeout(260);
  check('Escape closes settings', await page.evaluate(() => !document.getElementById('modalRoot').classList.contains('open') && window.__SP__.state.settings.sound === true));

  // armory via shop button (lazy 3D), filters, close
  await page.click('[data-action="shop"]');
  await page.waitForFunction(() => { const a = window.__SP__.armory; return document.getElementById('armory').classList.contains('open') && a && a.currentId === 'f14' && a.mode === 'detail'; }, null, { timeout: 9000 });
  await page.waitForFunction(() => { const a = window.__SP__.armory; const fb = document.getElementById('armFallback'); return a.viewerBroken || (a.viewer && fb.hidden); }, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(700);
  await shot('armory', 150);
  await page.click('#armChips .arm-chip[data-cat="missiles"]');
  await page.waitForFunction(() => window.__SP__.armory.currentId === 'fattah', null, { timeout: 4000 });
  const af = await page.evaluate(() => ({ id: window.__SP__.armory.currentId, tag: document.getElementById('armCatTag').textContent, cards: document.querySelectorAll('#armStrip .arm-card').length, price: document.getElementById('armPrice').textContent }));
  check('armory opens from shop, filters missiles (5 cards) and selects فتاح', af.id === 'fattah' && af.tag === 'موشک‌ها' && af.cards === 5 && /۱٬۱۵۰/.test(af.price), JSON.stringify(af));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => { const a = document.getElementById('armory'); const cs = getComputedStyle(a); return !window.__SP__.armory.isOpen() && cs.visibility === 'hidden' && cs.pointerEvents === 'none'; }, null, { timeout: 3000 }).catch(() => {});
  check('Escape closes armory and returns to menu', await page.evaluate(() => !window.__SP__.armory.isOpen() && document.getElementById('armory').getAttribute('aria-hidden') === 'true' && /زرادخانه/.test(document.getElementById('phaseLabel').textContent)));

  // reset progress (two-tap) → defaults + wallet restored
  await page.click('#btnSettings'); await page.waitForTimeout(260);
  await page.click('#resetBtn'); await page.waitForTimeout(70); await page.click('#resetBtn'); await page.waitForTimeout(340);
  const reset = await page.evaluate(() => ({ coins: window.__SP__.state.coins, owned: window.__SP__.state.owned.length, q: window.__SP__.state.settings.quality, modal: document.getElementById('modalRoot').classList.contains('open'), header: document.getElementById('coinVal').textContent }));
  check('reset restores defaults (coins 2500, no owned) and closes settings', reset.coins === 2500 && reset.owned === 0 && reset.modal === false && reset.header === '۲٬۵۰۰', JSON.stringify(reset));

  // portrait gate
  await page.setViewportSize({ width: 390, height: 780 }); await page.waitForTimeout(420);
  const gate = await page.evaluate(() => { const g = document.getElementById('rotateGate'); const r = g.getBoundingClientRect(); return getComputedStyle(g).display === 'flex' && r.width >= innerWidth - 1 && r.height >= innerHeight - 1; });
  await page.screenshot({ path: `${prefix}-portrait-gate.png` });
  await page.setViewportSize({ width: +W, height: +H }); await page.waitForTimeout(380);
  check('portrait shows the full-screen rotate gate and hides it back in landscape', gate && await page.evaluate(() => getComputedStyle(document.getElementById('rotateGate')).display === 'none'));

  check('no unexpected console/page errors', errors.length === 0, errors.slice(0, 4).join(' || '));
  console.log(results.join('\n'));
  const fails = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(`SUMMARY pass=${results.length - fails} fail=${fails}`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})();
