// Tests for /upload notes under uploaded images + the extra-image inbox.
// Restores notes/inbox baseline and never leaves slot images changed (uses shop-bg, which is empty, then removes it).
// Usage: node shots/upload-notes-test.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const fsp = require('fs/promises');
const crypto = require('crypto');
const path = require('path');

const BASE = 'http://127.0.0.1:8790';
const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const INBOX_DIR = path.join(ASSETS, 'inbox');
const NOTES_FILE = path.join(ASSETS, 'notes.json');
const MOCK1 = path.join(__dirname, 'mock', 'bg.png');
const MOCK2 = path.join(__dirname, 'mock', 'jet.png');
const NOT_IMAGE = '/tmp/opencode/upload-notes-not-image.txt';

const api = async (p, opts) => {
  const r = await fetch(BASE + p, opts);
  let j = null;
  try { j = await r.json(); } catch (_) {}
  return { status: r.status, j };
};
const post = (p, body) => api(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const SIG = () => {
  const out = {};
  for (const f of fs.readdirSync(ASSETS).sort()) {
    const fp = path.join(ASSETS, f);
    if (fs.statSync(fp).isFile()) out[f] = crypto.createHash('sha1').update(fs.readFileSync(fp)).digest('hex').slice(0, 12);
  }
  return out;
};
const waitApi = async (fn, ms = 5000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try { if (await fn()) return true; } catch (_) {}
    await new Promise((r) => setTimeout(r, 120));
  }
  return false;
};

(async () => {
  fs.mkdirSync('/tmp/opencode', { recursive: true });
  fs.writeFileSync(NOT_IMAGE, 'this is not an image, just plain text');
  const before = SIG();
  const baseAssets = (await api('/api/assets')).j;
  const baseNotes = baseAssets.notes || {};
  const baseInbox = ((await api('/api/inbox')).j.items || []).slice();
  const baseInboxIds = new Set(baseInbox.map((it) => it.id));
  const baseFilled = ['menu-bg', 'hero-jet', 'shop-bg'].filter((s) => baseAssets.assets && baseAssets.assets[s] && baseAssets.assets[s].file);
  const B = baseInbox.length;
  const baseInboxFirst = baseInbox[0] ? { id: baseInbox[0].id, name: baseInbox[0].originalName, note: baseInbox[0].note || '' } : null;
  const hadShopBg = baseFilled.includes('shop-bg');
  const createdIds = new Set();

  const browser = await chromium.launch({
    channel: 'chromium', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-device-scale-factor=1'],
  });
  const results = [];
  const logs = [];
  const check = (name, cond, extra = '') => results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' :: ' + extra : ''}`);
  const attach = (p, tag) => {
    p.on('console', (m) => { if (m.type() === 'error') logs.push(`${tag}:E:${m.text().slice(0, 220)}`); });
    p.on('pageerror', (e) => logs.push(`${tag}:PE:${e.message.slice(0, 220)}`));
    p.on('dialog', (d) => d.accept().catch(() => {}));
  };
  const stateText = (p, sel) => p.locator(sel).textContent();
  const waitSaved = (p, sel) => p.waitForFunction((s) => {
    const el = document.querySelector(s);
    return el && /ذخیره شد/.test(el.textContent || '');
  }, sel, { timeout: 6000 });
  const notesOf = async () => ((await api('/api/assets')).j.notes || {});
  const inboxOf = async () => ((await api('/api/inbox')).j.items || []);

  try {
    /* ================= A. page in portrait phone ================= */
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fa-IR' });
    const P = await ctx.newPage(); attach(P, 'phone');
    await P.goto(BASE + '/upload', { waitUntil: 'domcontentloaded' });
    await P.waitForSelector('.card[data-slot="shop-bg"]', { timeout: 15000 });
    await P.waitForFunction(() => document.querySelectorAll('.card.filled').length >= 2, null, { timeout: 15000 });
    await P.waitForTimeout(350);

    const base = await P.evaluate(() => {
      const card = (s) => document.querySelector(`.card[data-slot="${s}"]`);
      const disp = (s) => getComputedStyle(card(s).querySelector('.note-box')).display;
      const stepBold = document.querySelector('.how li span b');
      const sb = stepBold ? getComputedStyle(stepBold) : null;
      return {
        cards: document.querySelectorAll('.card').length,
        filled: document.querySelectorAll('.card.filled').length,
        slotOrder: [...document.querySelectorAll('.card')].map((c) => c.dataset.slot).join(','),
        noteDisp: { menu: disp('menu-bg'), jet: disp('hero-jet'), shop: disp('shop-bg') },
        noteLabels: [...document.querySelectorAll('.card.filled .note-lbl')].map((e) => e.textContent).join('|'),
        placeholders: [...document.querySelectorAll('.card.filled .note-input')].map((e) => (e.getAttribute('placeholder') || '').length),
        maxLengths: [...document.querySelectorAll('.note-input')].map((e) => e.getAttribute('maxlength')),
        h1: document.querySelector('h1').textContent,
        lead: document.querySelector('.lead').textContent,
        stepBoldBadge: sb ? { bg: sb.backgroundColor, w: sb.width } : null,
        inboxTitle: document.querySelector('#inboxTitle').textContent,
        inboxEmptyHidden: document.getElementById('inboxEmpty').hidden,
        inboxItems: document.querySelectorAll('.inbox-item').length,
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    });
    check('upload page: 3 slot cards, filled count matches uploaded assets', base.cards === 3 && base.filled === baseFilled.length && baseFilled.length >= 2 && base.slotOrder === 'menu-bg,hero-jet,shop-bg', JSON.stringify({ cards: base.cards, filled: base.filled, baseFilled }));
    const expDisp = { menu: baseFilled.includes('menu-bg') ? 'block' : 'none', jet: baseFilled.includes('hero-jet') ? 'block' : 'none', shop: baseFilled.includes('shop-bg') ? 'block' : 'none' };
    check('note box hidden on empty slot, shown under filled slot images', base.noteDisp.menu === expDisp.menu && base.noteDisp.jet === expDisp.jet && base.noteDisp.shop === expDisp.shop, JSON.stringify(base.noteDisp));
    check('note editor has label, placeholder, 4000 limit on every slot', /توضیح شما برای این تصویر/.test(base.noteLabels) && base.placeholders.length === baseFilled.length && base.placeholders.every((n) => n > 30) && base.maxLengths.every((n) => n === '4000'), JSON.stringify({ labels: base.noteLabels, ph: base.placeholders }));
    check('page explains writing the instruction under the image', /زیر همان عکس/.test(base.lead) && /توضیح/.test(base.h1) && base.stepBoldBadge && base.stepBoldBadge.bg === 'rgba(0, 0, 0, 0)' && base.stepBoldBadge.w !== '20px', JSON.stringify(base.stepBoldBadge));
    check('inbox section present with upload control and consistent empty/list state', base.inboxTitle === 'صندوق عکس‌ها' && base.inboxItems === B && base.inboxEmptyHidden === (B > 0), JSON.stringify({ items: base.inboxItems, B, emptyHidden: base.inboxEmptyHidden }));
    check('portrait upload page: no horizontal overflow', base.overflow <= 1, `overflow=${base.overflow}`);
    await P.screenshot({ path: 'shots/up-notes-top.png' });

    /* ---- B. slot note: auto-save, reload persistence, manual save, blur, clear ---- */
    const note1 = 'خط اول: این پس‌زمینه را کمی تیره‌تر کن\nخط دوم: مه پایین تصویر را کمتر کن';
    await P.fill('.card[data-slot="menu-bg"] [data-note]', note1);
    await waitSaved(P, '.card[data-slot="menu-bg"] [data-note-state]');
    const auto1 = await notesOf();
    const st1 = await P.evaluate(() => {
      const c = document.querySelector('.card[data-slot="menu-bg"]');
      const s = c.querySelector('[data-note-state]');
      return { text: s.textContent, cls: s.className, btn: c.querySelector('[data-note-save]').textContent, val: c.querySelector('[data-note]').value };
    });
    check('slot note auto-saves ~1s after typing (multi-line, no button click)', auto1['menu-bg'] && auto1['menu-bg'].note === note1 && /ذخیره شد/.test(st1.text) && /ok/.test(st1.cls) && st1.btn === 'ذخیرهٔ توضیح' && st1.val === note1, JSON.stringify({ api: auto1['menu-bg'] && auto1['menu-bg'].note, st: st1.text }));

    await P.reload({ waitUntil: 'domcontentloaded' });
    await P.waitForFunction(() => document.querySelectorAll('.card.filled').length >= 2, null, { timeout: 15000 });
    await P.waitForFunction(() => /ذخیره شد/.test((document.querySelector('.card[data-slot="menu-bg"] [data-note-state]') || {}).textContent || ''), null, { timeout: 10000 });
    const afterReload = await P.evaluate(() => {
      const c = document.querySelector('.card[data-slot="menu-bg"]');
      return { val: c.querySelector('[data-note]').value, st: c.querySelector('[data-note-state]').textContent, filled: c.classList.contains('filled'), disp: getComputedStyle(c.querySelector('.note-box')).display };
    });
    check('slot note persists after reload and shows saved under the image', afterReload.val === note1 && /ذخیره شد/.test(afterReload.st) && afterReload.filled && afterReload.disp === 'block', JSON.stringify(afterReload));

    // manual save button + toast
    const note2 = note1 + '\nخط سوم: رنگ آسمان را حفظ کن';
    await P.fill('.card[data-slot="menu-bg"] [data-note]', note2);
    await P.click('.card[data-slot="menu-bg"] [data-note-save]');
    await P.waitForSelector('#toast.on', { timeout: 4000 });
    const toastTxt = await P.locator('#toast').textContent();
    const manualOk = await waitApi(async () => ((await notesOf())['menu-bg'] || {}).note === note2);
    check('manual save button stores edit and shows confirmation toast', manualOk && /توضیح ذخیره شد/.test(toastTxt), toastTxt);

    // blur auto-save
    const note3 = note2 + ' — با کلیک روی جای دیگر هم ذخیره می‌شود';
    await P.fill('.card[data-slot="menu-bg"] [data-note]', note3);
    await P.click('h1');
    const blurOk = await waitApi(async () => ((await notesOf())['menu-bg'] || {}).note === note3);
    const stBlur = await stateText(P, '.card[data-slot="menu-bg"] [data-note-state]');
    check('leaving the note field (blur) saves immediately', blurOk && /ذخیره شد/.test(stBlur), stBlur);

    // long unbroken token must not cause horizontal overflow
    const longToken = 'X'.repeat(180);
    await P.fill('.card[data-slot="menu-bg"] [data-note]', longToken);
    await waitSaved(P, '.card[data-slot="menu-bg"] [data-note-state]');
    const longOverflow = await P.evaluate(() => {
      const ta = document.querySelector('.card[data-slot="menu-bg"] [data-note]');
      return { doc: document.documentElement.scrollWidth - innerWidth, ta: ta.scrollWidth - ta.clientWidth };
    });
    check('long unbroken note text does not overflow page or textarea box', longOverflow.doc <= 1 && longOverflow.ta <= 1, JSON.stringify(longOverflow));

    // clear note
    await P.fill('.card[data-slot="menu-bg"] [data-note]', '');
    await P.click('.card[data-slot="menu-bg"] [data-note-save]');
    const cleared = await waitApi(async () => !(await notesOf())['menu-bg']);
    await P.waitForFunction(() => /هنوز توضیحی/.test((document.querySelector('.card[data-slot="menu-bg"] [data-note-state]') || {}).textContent || ''), null, { timeout: 5000 });
    const stClear = await stateText(P, '.card[data-slot="menu-bg"] [data-note-state]');
    check('clearing the note removes it on server and resets the hint', cleared && /هنوز توضیحی/.test(stClear), stClear);

    /* ---- C. empty slot: upload → note box appears → note → replace → remove clears note ---- */
    if (!hadShopBg) {
      await P.setInputFiles('.card[data-slot="shop-bg"] input[type=file]', MOCK1);
      await P.waitForSelector('.card[data-slot="shop-bg"].filled', { timeout: 20000 });
      const msg = await P.locator('.card[data-slot="shop-bg"] [data-msg]').textContent();
      const shopState = await P.evaluate(() => {
        const c = document.querySelector('.card[data-slot="shop-bg"]');
        const nb = c.querySelector('.note-box');
        const ntop = c.querySelector('.file-state').getBoundingClientRect();
        const r = nb.getBoundingClientRect();
        return { disp: getComputedStyle(nb).display, below: r.top >= ntop.bottom - 2, st: c.querySelector('[data-note-state]').textContent, val: c.querySelector('[data-note]').value };
      });
      check('uploading into an empty slot reveals its note box under the image', shopState.disp === 'block' && shopState.below && shopState.val === '' && /هنوز توضیحی/.test(shopState.st), JSON.stringify(shopState));
      check('upload message tells user to write the instruction under the image', /زیر همین عکس/.test(msg) && /توضیح/.test(msg), msg);

      await P.fill('.card[data-slot="shop-bg"] [data-note]', 'پس‌زمینهٔ زرادخانه را برای شروع خوب کن');
      await waitSaved(P, '.card[data-slot="shop-bg"] [data-note-state]');
      const shopNote = (await notesOf())['shop-bg'];
      check('note for newly uploaded slot persists', shopNote && shopNote.note === 'پس‌زمینهٔ زرادخانه را برای شروع خوب کن', JSON.stringify(shopNote));

      // replacing the image keeps the note attached to the slot
      await P.setInputFiles('.card[data-slot="shop-bg"] input[type=file]', MOCK2);
      await P.waitForFunction(() => {
        const c = document.querySelector('.card[data-slot="shop-bg"]');
        const img = c.querySelector('.thumb img');
        return c.classList.contains('filled') && img && /shop-bg\.(png|jpg|jpeg|webp)/.test(img.getAttribute('src') || '') && /آپلود شد/.test((c.querySelector('[data-msg]') || {}).textContent || '');
      }, null, { timeout: 20000 });
      await P.waitForTimeout(350);
      const replaced = await P.evaluate(() => {
        const c = document.querySelector('.card[data-slot="shop-bg"]');
        return { val: c.querySelector('[data-note]').value, st: c.querySelector('[data-note-state]').textContent };
      });
      const noteAfterReplace = (await notesOf())['shop-bg'];
      check('replacing the slot image keeps its note', replaced.val === 'پس‌زمینهٔ زرادخانه را برای شروع خوب کن' && noteAfterReplace && noteAfterReplace.note === replaced.val, JSON.stringify(replaced));

      // remove the image → note cleared too
      await P.click('.card[data-slot="shop-bg"] .remove-btn');
      await P.waitForSelector('.card[data-slot="shop-bg"].empty', { timeout: 10000 });
      await P.waitForTimeout(200);
      const removedShop = await P.evaluate(() => {
        const c = document.querySelector('.card[data-slot="shop-bg"]');
        return { disp: getComputedStyle(c.querySelector('.note-box')).display, val: c.querySelector('[data-note]').value, msg: c.querySelector('[data-msg]').textContent };
      });
      const notesAfterRemove = await notesOf();
      const shopFiles = fs.readdirSync(ASSETS).filter((f) => /^shop-bg\./.test(f));
      check('removing the slot image hides/resets the note box and clears the server note', removedShop.disp === 'none' && removedShop.val === '' && !notesAfterRemove['shop-bg'] && shopFiles.length === 0, JSON.stringify({ removedShop, shopFiles }));
    } else {
      check('shop-bg baseline occupied (skipped empty-slot flow)', true, 'all slots already have user-uploaded images');
    }

    /* ---- D. inbox: upload, note under the image, reload, second image, delete ---- */
    await P.locator('#inboxSection').scrollIntoViewIfNeeded();
    await P.setInputFiles('#inboxFile', MOCK1);
    await P.waitForFunction((n) => document.querySelectorAll('.inbox-item').length === n, B + 1, { timeout: 20000 });
    await P.waitForFunction(() => {
      const img = document.querySelector('.inbox-item .ib-thumb img');
      return img && img.complete && img.naturalWidth > 0;
    }, null, { timeout: 10000 });
    const firstItem = (await inboxOf())[0];
    if (firstItem && !baseInboxIds.has(firstItem.id)) createdIds.add(firstItem.id);
    const ib1 = await P.evaluate(() => {
      const el = document.querySelector('.inbox-item');
      const thumb = el.querySelector('.ib-thumb').getBoundingClientRect();
      const nb = el.querySelector('.note-box').getBoundingClientRect();
      const img = el.querySelector('.ib-thumb img');
      return {
        count: document.querySelectorAll('.inbox-item').length,
        id: el.dataset.id, name: el.querySelector('[data-ib-name]').textContent,
        sub: el.querySelector('[data-ib-sub]').textContent,
        noteDisp: getComputedStyle(el.querySelector('.note-box')).display,
        below: nb.top >= thumb.bottom - 2,
        val: el.querySelector('[data-note]').value,
        st: el.querySelector('[data-note-state]').textContent,
        imgOk: img.complete && img.naturalWidth > 0,
        hint: document.getElementById('inboxHint').textContent,
        emptyHidden: document.getElementById('inboxEmpty').hidden,
        msg: document.getElementById('inboxMsg').textContent,
        overflow: document.documentElement.scrollWidth - innerWidth,
        saveBtn: el.querySelector('[data-note-save]').textContent,
        maxLen: el.querySelector('[data-note]').getAttribute('maxlength'),
      };
    });
    check('inbox upload creates item with loaded preview, meta and empty note field', ib1.count === B + 1 && ib1.imgOk && ib1.name === 'bg.png' && /کیلوبایت|مگابایت/.test(ib1.sub) && ib1.emptyHidden === true && /در صندوق: .* از ۶۰/.test(ib1.hint) && ib1.maxLen === '4000' && ib1.saveBtn === 'ذخیرهٔ توضیح', JSON.stringify(ib1));
    check('inbox note box sits directly under the uploaded image and is visible', ib1.noteDisp === 'block' && ib1.below && ib1.val === '' && /هنوز توضیحی/.test(ib1.st), JSON.stringify({ disp: ib1.noteDisp, below: ib1.below }));
    check('inbox message points user to write the instruction under that image', /زیر همان عکس/.test(ib1.msg), ib1.msg);
    check('inbox upload: no horizontal overflow', ib1.overflow <= 1, `overflow=${ib1.overflow}`);
    await P.screenshot({ path: 'shots/up-notes-inbox.png' });
    await P.locator('#inboxSection').screenshot({ path: 'shots/up-notes-inbox-section.png' });

    const ibNote1 = 'این پس‌زمینه را برای منوی اصلی تیره‌تر کن و آشیانه را نگه دار';
    await P.fill('.inbox-item [data-note]', ibNote1);
    await waitSaved(P, '.inbox-item [data-note-state]');
    const ibApi1 = await inboxOf();
    check('inbox note auto-saves under the image', ibApi1.length === B + 1 && ibApi1[0].note === ibNote1 && ibApi1[0].noteUpdatedAt > 0, JSON.stringify(ibApi1.map((i) => ({ id: i.id, note: i.note }))));
    const served = await fetch(BASE + ibApi1[0].url);
    check('inbox image is served with an image content-type', served.status === 200 && /^image\//.test(served.headers.get('content-type') || ''), `${served.status} ${served.headers.get('content-type')}`);

    await P.reload({ waitUntil: 'domcontentloaded' });
    await P.waitForSelector('.inbox-item', { timeout: 15000 });
    await P.waitForFunction(() => {
      const img = document.querySelector('.inbox-item .ib-thumb img');
      return img && img.complete && img.naturalWidth > 0;
    }, null, { timeout: 10000 });
    await P.waitForTimeout(250);
    const ibReload = await P.evaluate(() => {
      const el = document.querySelector('.inbox-item');
      return { count: document.querySelectorAll('.inbox-item').length, id: el.dataset.id, val: el.querySelector('[data-note]').value, st: el.querySelector('[data-note-state]').textContent, emptyHidden: document.getElementById('inboxEmpty').hidden };
    });
    check('inbox item and its note persist after reload (image still loads)', ibReload.count === B + 1 && ibReload.val === ibNote1 && /ذخیره شد/.test(ibReload.st) && ibReload.emptyHidden === true, JSON.stringify(ibReload));

    // second image → newest first, first item's note untouched
    await P.setInputFiles('#inboxFile', MOCK2);
    await P.waitForFunction((n) => document.querySelectorAll('.inbox-item').length === n, B + 2, { timeout: 20000 });
    await P.waitForFunction(() => {
      const img = document.querySelector('.inbox-item .ib-thumb img');
      return img && img.complete && img.naturalWidth > 0;
    }, null, { timeout: 10000 });
    const ib2 = await P.evaluate(() => [...document.querySelectorAll('.inbox-item')].map((el) => ({
      id: el.dataset.id, name: el.querySelector('[data-ib-name]').textContent, val: el.querySelector('[data-note]').value,
      st: el.querySelector('[data-note-state]').textContent, fresh: el.classList.contains('fresh'),
    })));
    (await inboxOf()).forEach((it) => { if (!baseInboxIds.has(it.id)) createdIds.add(it.id); });
    check('second inbox upload appears first (newest on top) with its own empty note; older item keeps its note', ib2.length === B + 2 && ib2[0].name === 'jet.png' && ib2[0].val === '' && /هنوز توضیحی/.test(ib2[0].st) && ib2[1].name === 'bg.png' && ib2[1].val === ibNote1 && /ذخیره شد/.test(ib2[1].st) && ib2[0].fresh && (B === 0 || (ib2[2].name === baseInboxFirst.name && ib2[2].val === baseInboxFirst.note)), JSON.stringify(ib2.map((i) => ({ n: i.name, v: i.val.slice(0, 20), f: i.fresh }))));

    // each note is independent: save manually on the older item
    const ibNote1b = ibNote1 + ' — و رنگ چراغ‌ها گرم‌تر شود';
    await P.locator('.inbox-item').nth(1).locator('[data-note]').fill(ibNote1b);
    await P.locator('.inbox-item').nth(1).locator('[data-note-save]').click();
    await P.waitForSelector('#toast.on', { timeout: 4000 });
    const ibManualOk = await waitApi(async () => {
      const items = await inboxOf();
      return items.length === B + 2 && items[0].note === '' && items[1].note === ibNote1b && (B === 0 || (items[B + 1].id === baseInboxFirst.id && (items[B + 1].note || '') === baseInboxFirst.note));
    });
    check('notes of two inbox images stay independent (manual save)', ibManualOk, JSON.stringify((await inboxOf()).map((i) => ({ n: i.originalName, note: i.note.slice(0, 18) }))));

    // long Latin token in the newest item must not widen the page
    await P.locator('.inbox-item').first().locator('[data-note]').fill('Y'.repeat(200) + ' متن فارسی');
    await P.locator('.inbox-item').first().locator('[data-note-state]').waitFor();
    await P.waitForFunction(() => /ذخیره شد/.test((document.querySelector('.inbox-item [data-note-state]') || {}).textContent || ''), null, { timeout: 6000 });
    const ibOverflow = await P.evaluate(() => {
      const ta = document.querySelector('.inbox-item [data-note]');
      return { doc: document.documentElement.scrollWidth - innerWidth, ta: ta.scrollWidth - ta.clientWidth };
    });
    check('long unbroken note in inbox does not overflow page or textarea', ibOverflow.doc <= 1 && ibOverflow.ta <= 1, JSON.stringify(ibOverflow));

    // non-image file rejected in inbox UI
    await P.setInputFiles('#inboxFile', NOT_IMAGE);
    await P.waitForTimeout(400);
    const badUi = await P.evaluate(() => ({ msg: document.getElementById('inboxMsg').textContent, cls: document.getElementById('inboxMsg').className, count: document.querySelectorAll('.inbox-item').length, pickTxt: document.querySelector('[data-inbox-pick-label]').textContent, busy: document.querySelector('[data-inbox-pick]').classList.contains('busy') }));
    check('non-image file is rejected in inbox UI without adding an item', /فقط تصویر/.test(badUi.msg) && /err/.test(badUi.cls) && badUi.count === B + 2 && badUi.pickTxt === 'افزودن عکس به صندوق' && !badUi.busy, JSON.stringify(badUi));
    await P.screenshot({ path: 'shots/up-notes-page-full.png', fullPage: true });

    /* ---- E. landscape layout with items present ---- */
    const ctxL = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, locale: 'fa-IR' });
    const L = await ctxL.newPage(); attach(L, 'landscape');
    await L.goto(BASE + '/upload', { waitUntil: 'domcontentloaded' });
    await L.waitForFunction((n) => document.querySelectorAll('.inbox-item').length === n && document.querySelectorAll('.card.filled').length >= 2, B + 2, { timeout: 15000 });
    await L.waitForTimeout(500);
    const land = await L.evaluate(() => {
      const el = document.querySelector('.inbox-item');
      const box = el.getBoundingClientRect();
      const ta = el.querySelector('[data-note]').getBoundingClientRect();
      const btn = el.querySelector('[data-note-save]').getBoundingClientRect();
      const img = el.querySelector('.ib-thumb img').getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        itemW: box.width, itemLeft: box.left, itemRight: box.right, vw: innerWidth,
        taW: ta.width, taLeft: ta.left, taRight: ta.right,
        btnVisible: btn.width > 40 && btn.height > 20 && btn.right <= innerWidth + 1,
        imgH: img.height, imgW: img.width,
        msgOk: /فقط تصویر|عکس اضافه/.test(document.getElementById('inboxMsg').textContent || ''),
      };
    });
    check('landscape upload page: inbox item, textarea and save button fit without overflow', land.overflow <= 1 && land.itemLeft >= 0 && land.itemRight <= land.vw + 1 && land.taW > 300 && land.taLeft >= 0 && land.taRight <= land.vw + 1 && land.btnVisible && land.imgH <= 300, JSON.stringify(land));
    await L.locator('#inboxSection').scrollIntoViewIfNeeded();
    await L.waitForTimeout(200);
    await L.locator('#inboxSection').screenshot({ path: 'shots/up-notes-landscape-section.png' });
    await ctxL.close();

    /* ---- F. delete inbox items from UI ---- */
    await P.locator('.inbox-item').first().locator('.ib-remove').click();
    await P.waitForFunction((n) => document.querySelectorAll('.inbox-item').length === n, B + 1, { timeout: 8000 });
    const afterDel1 = await P.evaluate(() => {
      const el = document.querySelector('.inbox-item');
      return { id: el.dataset.id, name: el.querySelector('[data-ib-name]').textContent, val: el.querySelector('[data-note]').value, overflow: document.documentElement.scrollWidth - innerWidth };
    });
    const apiAfterDel1 = await inboxOf();
    check('deleting newest inbox image keeps the older image with its note', afterDel1.name === 'bg.png' && afterDel1.val === ibNote1b && apiAfterDel1.length === B + 1 && apiAfterDel1[0].originalName === 'bg.png' && afterDel1.overflow <= 1, JSON.stringify({ name: afterDel1.name, api: apiAfterDel1.map((i) => i.originalName) }));

    await P.locator('.inbox-item').first().locator('.ib-remove').click();
    await P.waitForFunction((n) => document.querySelectorAll('.inbox-item').length === n, B, { timeout: 8000 });
    await P.waitForTimeout(200);
    const emptyAgain = await P.evaluate(() => ({
      emptyHidden: document.getElementById('inboxEmpty').hidden,
      hint: document.getElementById('inboxHint').textContent,
      msg: document.getElementById('inboxMsg').textContent,
      overflow: document.documentElement.scrollWidth - innerWidth,
    }));
    const apiEmpty = await inboxOf();
    const inboxFiles = fs.existsSync(INBOX_DIR) ? fs.readdirSync(INBOX_DIR).filter((f) => /\.(png|jpg|jpeg|webp)$/i.test(f)) : [];
    const delOk = B === 0
      ? (apiEmpty.length === 0 && emptyAgain.emptyHidden === false && /تا ۶۰ عکس/.test(emptyAgain.hint) && inboxFiles.length === 0)
      : (apiEmpty.length === B && emptyAgain.emptyHidden === true && /در صندوق: .* از ۶۰/.test(emptyAgain.hint) && apiEmpty[0].id === baseInboxFirst.id && (apiEmpty[0].note || '') === baseInboxFirst.note && inboxFiles.length === B);
    check('deleting our inbox images removes their files and keeps baseline inbox items intact', delOk && emptyAgain.overflow <= 1, JSON.stringify({ B, emptyAgain, inboxFiles, apiLen: apiEmpty.length }));

    /* ---- G. API validation + path safety ---- */
    const e1 = await post('/api/assets/note', { slot: 'bad-slot', note: 'x' });
    const e2 = await post('/api/assets/note', { slot: 'menu-bg', note: 'x'.repeat(4001) });
    const e3 = await post('/api/inbox/note', { id: 'img-doesnotexist-000000', note: 'x' });
    const e4 = await post('/api/inbox/remove', { id: 'img-doesnotexist-000000' });
    const e5 = await api('/api/inbox/upload?name=x', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'not an image' });
    const indexLeak = await fetch(BASE + '/assets/inbox/index.json');
    const notesLeak = await fetch(BASE + '/assets/notes.json');
    check('API validates slot, note length and unknown ids', e1.status === 400 && e2.status === 400 && /۴۰۰۰/.test(e2.j.error || '') && e3.status === 404 && e4.status === 404, JSON.stringify({ e1: e1.status, e2: e2.status, e3: e3.status, e4: e4.status }));
    check('API rejects non-image upload and never serves notes/index files', e5.status === 415 && indexLeak.status === 404 && notesLeak.status === 404, JSON.stringify({ upload: e5.status, index: indexLeak.status, notes: notesLeak.status }));

    // odd upload name is sanitized and kept inside assets/inbox
    const odd = await api('/api/inbox/upload?name=' + encodeURIComponent('../../evil/name.png'), { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: fs.readFileSync(MOCK1) });
    const oddItem = odd.j && odd.j.item;
    if (oddItem) createdIds.add(oddItem.id);
    const oddPath = oddItem ? path.join(INBOX_DIR, oddItem.file) : '';
    check('inbox upload sanitizes names and stores files inside assets/inbox', odd.status === 200 && oddItem && !/[\\/]/.test(oddItem.originalName) && !/\.\./.test(oddItem.file) && fs.existsSync(oddPath) && path.dirname(oddPath) === INBOX_DIR, JSON.stringify(oddItem && { orig: oddItem.originalName, file: oddItem.file }));
    if (oddItem) await post('/api/inbox/remove', { id: oddItem.id });

    /* ---- H. real slot assets untouched ---- */
    const after = SIG();
    const watched = ['menu-bg.png', 'hero-jet.png', 'hero-jet-body.png', 'hero-missile.png', 'manifest.json', ...(before['shop-bg.png'] ? ['shop-bg.png'] : [])];
    const same = watched.every((f) => before[f] === after[f]);
    const shopLeft = fs.readdirSync(ASSETS).filter((f) => /^shop-bg\./.test(f));
    check('real slot images and manifest are untouched; shop-bg state unchanged', same && (hadShopBg ? shopLeft.length >= 1 : shopLeft.length === 0), JSON.stringify(watched.map((f) => `${f}:${before[f]}→${after[f]}`)));
  } catch (err) {
    check('test run completed without throwing', false, (err && err.stack ? err.stack : String(err)).split('\n').slice(0, 6).join(' | '));
  } finally {
    try { await browser.close(); } catch (_) {}
    // restore baseline: remove any inbox items created by this test
    try {
      for (const it of await inboxOf()) {
        if (!baseInboxIds.has(it.id)) await post('/api/inbox/remove', { id: it.id });
      }
      // restore notes for the slots this test may touch
      const nowNotes = await notesOf();
      for (const slot of ['menu-bg', 'hero-jet', 'shop-bg']) {
        const baseText = baseNotes[slot] ? baseNotes[slot].note : '';
        const nowText = nowNotes[slot] ? nowNotes[slot].note : '';
        if (baseText !== nowText) await post('/api/assets/note', { slot, note: baseText });
      }
      // restore shop-bg empty state if it was empty before
      if (!hadShopBg) {
        const a = (await api('/api/assets')).j.assets || {};
        if (a['shop-bg']) await post('/api/assets/remove', { slot: 'shop-bg' });
      }
      // tidy empty state files created by the test (only when baseline had none)
      const leftInbox = (await api('/api/inbox')).j.items || [];
      if (leftInbox.length === 0 && baseInbox.length === 0) {
        await fsp.rm(INBOX_DIR, { recursive: true, force: true });
      }
      if (Object.keys(baseNotes).length === 0) {
        try {
          const raw = JSON.parse(await fsp.readFile(NOTES_FILE, 'utf8'));
          if (!raw || Object.keys(raw).length === 0) await fsp.unlink(NOTES_FILE);
        } catch (_) {}
      }
      try { fs.unlinkSync(NOT_IMAGE); } catch (_) {}
    } catch (e) { logs.push('cleanup:' + (e && e.message)); }
  }

  const pass = results.filter((r) => r.startsWith('PASS')).length;
  const fail = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(results.join('\n'));
  console.log('LOGS', JSON.stringify(logs.slice(0, 12)));
  console.log(`SUMMARY pass=${pass} fail=${fail}`);
  process.exit(fail || logs.length ? 1 : 0);
})();
