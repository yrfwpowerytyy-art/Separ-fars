// Regenerate documentation previews in shots/previews/ from the live app (v0.7 design).
// READ-ONLY on assets/: uses the user's real uploaded images (never uploads/removes).
// Usage: DISPLAY=:99 node shots/previews-shot.cjs   (or without DISPLAY → headless)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = 'http://127.0.0.1:8790';
const OUT = path.resolve(__dirname, 'previews');
const FRAMES = path.resolve(__dirname, 'flight-frames');
const IGNORE = /WebGLProgram|INVALID_OPERATION|useProgram|CONTEXT_LOST|WEBGL_lose_context|WebGL context|GPU stall|Automatic fallback to software WebGL|AudioContext was not allowed|GL Driver Message|GroupMarkerNotSet/i;

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  fs.rmSync(FRAMES, { recursive: true, force: true });
  fs.mkdirSync(FRAMES, { recursive: true });

  const useDisplay = !!process.env.DISPLAY;
  const headless = !useDisplay;
  const browser = await chromium.launch({
    channel: 'chromium', headless,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-device-scale-factor=1', '--enable-unsafe-swiftshader'],
    env: { ...process.env, DISPLAY: process.env.DISPLAY || ':99' },
  });
  const logs = [];
  const notes = [];
  const attach = (p, tag) => {
    p.on('console', (m) => { if (m.type() === 'error' && !IGNORE.test(m.text())) logs.push(`${tag}:E:${m.text().slice(0, 160)}`); });
    p.on('pageerror', (e) => logs.push(`${tag}:PE:${e.message.slice(0, 160)}`));
  };
  const newCtx = (w, h, extra = {}) => browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fa-IR', ...extra });
  const boot = async (p, timeout = 30000) => {
    await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.__SP__ && !document.getElementById('app').classList.contains('is-loading') && document.getElementById('app').classList.contains('has-split'), null, { timeout });
    await p.waitForTimeout(800);
  };
  const openArmory = async (p, tag) => {
    await p.click('[data-action="shop"]');
    await p.waitForFunction(() => {
      const a = window.__SP__.armory;
      return document.getElementById('armory').classList.contains('open') && a && a.currentId;
    }, null, { timeout: 9000 });
    await p.waitForFunction(() => {
      const a = window.__SP__.armory; const fb = document.getElementById('armFallback');
      return a.viewerBroken || (a.viewer && fb.hidden);
    }, null, { timeout: 12000 }).catch(() => {});
    await p.waitForTimeout(1300);
    const st = await p.evaluate(() => ({ broken: window.__SP__.armory.viewerBroken, viewer: !!window.__SP__.armory.viewer }));
    notes.push(`${tag}: ${st.broken ? 'fallback image' : st.viewer ? 'WebGL viewer' : 'no viewer'}`);
    return st;
  };

  // A) 844×390: menu → modals → armory; static reduced motion
  {
    const ctx = await newCtx(844, 390, { reducedMotion: 'reduce' });
    const p = await ctx.newPage(); attach(p, 'menu');
    await boot(p);
    await p.waitForTimeout(500);
    await p.screenshot({ path: path.join(OUT, 'menu-844x390.png') });

    await p.click('#btnSettings'); await p.waitForTimeout(380);
    await p.screenshot({ path: path.join(OUT, 'modal-settings.png') });
    await p.keyboard.press('Escape'); await p.waitForTimeout(260);

    await p.click('[data-action="about"]'); await p.waitForTimeout(380);
    await p.screenshot({ path: path.join(OUT, 'modal-about.png') });
    await p.keyboard.press('Escape'); await p.waitForTimeout(260);

    await p.click('[data-action="start"]'); await p.waitForTimeout(420);
    await p.screenshot({ path: path.join(OUT, 'modal-briefing.png') });
    await p.keyboard.press('Escape'); await p.waitForTimeout(320);

    await openArmory(p, 'armory-844x390');
    await p.screenshot({ path: path.join(OUT, 'armory-844x390.png') });
    await p.click('#armStrip .arm-card[data-id="fattah"]'); await p.waitForTimeout(1100);
    await p.screenshot({ path: path.join(OUT, 'armory-844x390-missile.png') });
    await p.click('#armBuy'); await p.waitForTimeout(420);
    await p.screenshot({ path: path.join(OUT, 'armory-844x390-buy.png') });
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await p.click('#armBack'); await p.waitForTimeout(450);

    await p.setViewportSize({ width: 390, height: 780 }); await p.waitForTimeout(520);
    await p.screenshot({ path: path.join(OUT, 'rotate-gate-portrait.png') });
    await ctx.close();
  }

  // B) other landscape sizes: menu + armory at each size
  for (const [w, h] of [[568, 320], [640, 360], [1280, 720]]) {
    const ctx = await newCtx(w, h, { reducedMotion: 'reduce' });
    const p = await ctx.newPage(); attach(p, `menu-${w}`);
    await boot(p);
    await p.waitForTimeout(500);
    await p.screenshot({ path: path.join(OUT, `menu-${w}x${h}.png`) });
    await openArmory(p, `armory-${w}x${h}`);
    await p.screenshot({ path: path.join(OUT, `armory-${w}x${h}.png`) });
    if (w === 568) {
      await p.click('#armBuy'); await p.waitForTimeout(420);
      await p.screenshot({ path: path.join(OUT, 'armory-568x320-buy.png') });
      await p.keyboard.press('Escape'); await p.waitForTimeout(280);
    }
    await ctx.close();
  }

  // C) upload page (mobile portrait, real files + notes + inbox)
  {
    const ctx = await newCtx(390, 844);
    const p = await ctx.newPage(); attach(p, 'upload');
    await p.goto(BASE + '/upload', { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.card[data-slot="menu-bg"].filled', { timeout: 15000 });
    await p.waitForSelector('.card[data-slot="hero-jet"].filled', { timeout: 15000 });
    await p.waitForTimeout(650);
    await p.screenshot({ path: path.join(OUT, 'upload-page-mobile.png') });
    await p.screenshot({ path: path.join(OUT, 'upload-page-mobile-full.png'), fullPage: true });
    await ctx.close();
  }

  // D) real flight frames (no reduced motion) → shots/flight-frames/fNNN.jpg + picked previews
  {
    const ctx = await newCtx(844, 390);
    const p = await ctx.newPage(); attach(p, 'flight');
    await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.__SP__ && !document.getElementById('app').classList.contains('is-loading') && document.getElementById('app').classList.contains('has-split'), null, { timeout: 30000 });
    // let the automatic launch finish first, then replay it for the screencast
    await p.waitForFunction(() => window.__SP__.flightActive || document.getElementById('missileRig').classList.contains('finished'), null, { timeout: 9000 }).catch(() => {});
    await p.waitForFunction(() => !window.__SP__.flightActive && document.getElementById('missileRig').classList.contains('finished'), null, { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(1400);
    const cdp = await ctx.newCDPSession(p);
    let n = 0;
    const stamps = [];
    cdp.on('Page.screencastFrame', async (ev) => {
      const i = n++;
      stamps.push(Math.round(ev.metadata.timestamp * 1000));
      fs.writeFileSync(path.join(FRAMES, `f${String(i).padStart(3, '0')}.jpg`), Buffer.from(ev.data, 'base64'));
      try { await cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }); } catch (_) {}
    });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 85, maxWidth: 844, maxHeight: 390, everyNthFrame: 1 });
    await p.waitForTimeout(250);
    await p.evaluate(() => {
      window.__ft = { launchAt: 0, finishAt: 0 };
      const rig = document.getElementById('missileRig');
      const tick = () => {
        if (!window.__ft.launchAt && /\blaunch\b/.test(rig.className)) window.__ft.launchAt = Date.now();
        if (window.__ft.launchAt && !window.__ft.finishAt && /\bfinished\b/.test(rig.className)) { window.__ft.finishAt = Date.now(); return; }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const ok = await p.evaluate(() => window.__SP__.replayMissile());
    await p.waitForTimeout(2300);
    await cdp.send('Page.stopScreencast');
    const ft = await p.evaluate(() => window.__ft);
    const picks = {};
    if (ft.launchAt) {
      for (const [name, off] of [['ignition', 280], ['mid', 600], ['exit', 800]]) {
        let best = 0, bestD = Infinity;
        for (let i = 0; i < stamps.length; i++) {
          const d = Math.abs(stamps[i] - (ft.launchAt + off));
          if (d < bestD) { bestD = d; best = i; }
        }
        picks[name] = best;
        const src = path.join(FRAMES, `f${String(best).padStart(3, '0')}.jpg`);
        if (fs.existsSync(src)) fs.copyFileSync(src, path.join(OUT, `menu-flight-${name}.jpg`));
      }
    }
    fs.writeFileSync(path.join(FRAMES, 'meta.json'), JSON.stringify({ ok, stamps, flight: ft, picks }));
    notes.push(`flight frames: ${n}, replay: ${ok}, picks: ${JSON.stringify(picks)}`);
    await ctx.close();
  }

  await browser.close();

  // E) optional 3D procedural menu fallback under software GL (assets hidden via request interception; nothing on disk is touched)
  if (useDisplay) {
    const gl = await chromium.launch({
      channel: 'chromium', headless: false,
      args: ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-device-scale-factor=1'],
      env: { ...process.env, DISPLAY: process.env.DISPLAY || ':99', LIBGL_ALWAYS_SOFTWARE: '1', GALLIUM_DRIVER: 'llvmpipe' },
    });
    try {
      const ctx = await gl.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fa-IR', reducedMotion: 'reduce' });
      await ctx.route('**/api/assets', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, assets: {}, layers: {} }) }));
      const p = await ctx.newPage(); attach(p, 'fallback3d');
      await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
      await p.waitForFunction(() => window.__SP__ && window.__SP__.scene && !document.getElementById('app').classList.contains('is-loading'), null, { timeout: 45000 });
      await p.waitForTimeout(1800);
      await p.screenshot({ path: path.join(OUT, 'menu-landscape-3d-fallback.png'), timeout: 60000 });
      notes.push('3D fallback scene: rendered');
      await ctx.close();
    } catch (e) {
      notes.push('3D fallback preview skipped: ' + String(e.message || e).slice(0, 140));
    }
    await gl.close();
  }

  const files = fs.readdirSync(OUT).sort();
  console.log(notes.join('\n'));
  console.log('previews:', files.length, files.join(', '));
  console.log('LOGS', JSON.stringify(logs.slice(0, 12)));
})();
