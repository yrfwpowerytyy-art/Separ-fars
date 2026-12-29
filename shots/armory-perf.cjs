// اندازه‌گیری عملکرد زرادخانه — پیش/پس از بازطراحی (Chromium نرم‌افزاری، بدون GPU واقعی)
// اجرا: NODE_PATH=/usr/local/lib/node_modules node shots/armory-perf.cjs [برچسب]
// خروجی: چاپ خلاصه + shots/armory-perf-<برچسب>.json
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.SP_BASE || 'http://127.0.0.1:8790';
const ARGS = (process.env.SP_ARGS || '--no-sandbox,--disable-dev-shm-usage,--use-gl=angle,--use-angle=gles-egl,--ignore-gpu-blocklist,--hide-scrollbars,--force-device-scale-factor=1,--disable-gpu-compositing,--disable-gpu-rasterization,--disable-oop-rasterization').split(',');
const LABEL = process.argv[2] || 'run';
const IDS = ['f14', 'mig29', 'f4', 'su24', 'kowsar', 'fattah', 'kheibar', 'emad', 'sejjil', 'soumar', 'ym3', 'maham1', 'maham2', 'maham3', 'sadaf2'];

(async () => {
  const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ARGS });
  const out = { label: LABEL, at: new Date().toISOString(), sizes: {} };

  async function runSize(w, h, dpr) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true, locale: 'fa-IR' });
    const page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => window.__SP__ && !document.getElementById('app').classList.contains('is-loading'), null, { timeout: 90000, polling: 200 });
    const t0 = Date.now();
    await page.evaluate(() => document.querySelector('[data-action="shop"]').click());
    await page.waitForFunction(() => { const a = window.__SP__.armory; return a && a.isOpen() && a.viewer && a.viewer.envState === 'ready' && a.viewer.raw; }, null, { timeout: 220000, polling: 150 });
    const openMs = Date.now() - t0;
    await page.waitForTimeout(500);

    const first = await page.evaluate(() => {
      const a = window.__SP__.armory, v = a.viewer, r = v.renderer;
      v.renderOnce();
      const info = r.info;
      let envMeshes = 0, envTris = 0, weaponMeshes = 0;
      if (v.envRoot) v.envRoot.traverse((o) => { if (o.isMesh) { envMeshes++; const g = o.geometry; envTris += (g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0)) / 3; } });
      if (v.raw) v.raw.traverse((o) => { if (o.isMesh) weaponMeshes++; });
      return {
        calls: info.render.calls, tris: info.render.triangles, points: info.render.points, lines: info.render.lines,
        geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs ? info.programs.length : null,
        envMeshes, envTris: Math.round(envTris), weaponMeshes,
        dpr: r.getPixelRatio(), canvas: [v.w, v.h], quality: v.quality, auto: v.auto,
        shadow: r.shadowMap.enabled, shadowMap: v.key.shadow.mapSize.x,
        context: (() => { try { const gl = r.getContext(); const d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'n/a'; } catch (_) { return 'n/a'; } })(),
      };
    });
    await page.screenshot({ path: path.join(__dirname, `perf-${LABEL}-${w}x${h}@${dpr}.png`) });

    // per-weapon draw calls + switch timing
    const perWeapon = {};
    for (const id of IDS) {
      const r = await page.evaluate(async (id) => {
        const a = window.__SP__.armory, v = a.viewer;
        const oldUuid = v.raw && v.raw.uuid;
        const t0 = performance.now();
        if (a.currentId !== id) document.querySelector(`#armStrip .arm-card[data-id="${id}"]`).click();
        for (let k = 0; v.raw && v.raw.uuid === oldUuid && k < 600; k++) await new Promise((res) => setTimeout(res, 0));
        const syncMs = performance.now() - t0;
        await new Promise((res) => requestAnimationFrame(() => res()));
        v.renderOnce();
        const i = v.renderer.info;
        let meshes = 0, mats = new Set(), tris = 0;
        v.raw.traverse((o) => { if (o.isMesh) { meshes++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => mats.add(m)); } });
        return { syncMs: +syncMs.toFixed(1), calls: i.render.calls, tris: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs ? i.programs.length : null, weaponMeshes: meshes, weaponMats: mats.size, weaponTris: Math.round(tris) };
      }, id);
      perWeapon[id] = r;
    }

    // rAF cadence with auto on, then auto off + page visibility idle render check
    const frames = await page.evaluate(async () => {
      const sample = async (ms) => {
        const arr = []; let last = performance.now(); const end = last + ms;
        await new Promise((res) => { const tick = (t) => { arr.push(t - last); last = t; if (t < end) requestAnimationFrame(tick); else res(); }; requestAnimationFrame(tick); });
        arr.shift(); arr.sort((a, b) => a - b);
        return { n: arr.length, median: +arr[Math.floor(arr.length / 2)].toFixed(1), p95: +arr[Math.floor(arr.length * 0.95)].toFixed(1) };
      };
      const v = window.__SP__.armory.viewer, a = window.__SP__.armory;
      const autoOn = await sample(2200);
      const f0 = v.renderer.info.render.frame; await new Promise((r) => setTimeout(r, 400)); const autoOnFrames = v.renderer.info.render.frame - f0;
      if (a.autoRotate) document.getElementById('armAuto').click(); // auto off
      await new Promise((r) => setTimeout(r, 300));
      const f1 = v.renderer.info.render.frame; await new Promise((r) => setTimeout(r, 800)); const autoOffFrames = v.renderer.info.render.frame - f1;
      if (!a.autoRotate) document.getElementById('armAuto').click();
      return { autoOn, autoOnFrames400: autoOnFrames, autoOffFrames800: autoOffFrames };
    });

    const mem = await page.evaluate(() => (performance.memory ? { usedJSHeapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), totalJSHeapMB: +(performance.memory.totalJSHeapSize / 1048576).toFixed(1) } : null));
    out.sizes[`${w}x${h}@${dpr}`] = { openMs, first, perWeapon, frames, mem };
    await ctx.close();
  }

  await runSize(844, 390, 1);
  await runSize(844, 390, 2);
  await runSize(1280, 720, 1);
  await browser.close();

  const f = path.join(__dirname, `armory-perf-${LABEL}.json`);
  fs.writeFileSync(f, JSON.stringify(out, null, 2));
  for (const [k, v] of Object.entries(out.sizes)) {
    console.log(`\n== ${LABEL} ${k} open=${Math.round(v.openMs)}ms ==`);
    console.log('first-view', JSON.stringify({ calls: v.first.calls, tris: v.first.tris, geo: v.first.geometries, tex: v.first.textures, prog: v.first.programs, envMeshes: v.first.envMeshes, envTris: v.first.envTris, weaponMeshes: v.first.weaponMeshes, dpr: v.first.dpr, quality: v.first.quality, shadow: v.first.shadow, shadowMap: v.first.shadowMap }));
    console.log('weapons', Object.entries(v.perWeapon).map(([id, x]) => `${id}:${x.calls}c/${x.weaponMeshes}m/${x.weaponMats}mat/${x.weaponTris}t`).join(' '));
    console.log('switchMs', Object.entries(v.perWeapon).map(([id, x]) => `${id}:${x.syncMs}`).join(' '));
    console.log('frames(auto on)', JSON.stringify(v.frames.autoOn), 'frames/400ms(no input)', v.frames.autoOnFrames400, 'autoOff frames/800ms', v.frames.autoOffFrames800, 'mem', JSON.stringify(v.mem));
  }
})().catch((e) => { console.error(e); process.exit(1); });
