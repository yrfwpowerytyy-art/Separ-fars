// تبدیل دادهٔ زرادخانهٔ وب (js/armory-data.js) به JSON برای Godot + ویژگی‌های چهارگانهٔ نمایشی
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const { WEAPONS, CATEGORIES, PRICES_ARE_PLACEHOLDER } = await import(path.join(ROOT, 'js', 'armory-data.js'));

const FA = '۰۱۲۳۴۵۶۷۸۹';
const fa = (n) => String(n).replace(/\d/g, (d) => FA[+d]);

// مقادیر عددی برای نوارهای مقایسه‌ای (در هر دسته نرمال می‌شوند)
const TABLE = {
  f14:    { speed: 2485,  speedText: '۲٬۴۸۵ km/h', load: 6600, loadText: '۶٬۶۰۰ kg', range: 2960, rangeText: '۲٬۹۶۰ km', power: 90 },
  mig29:  { speed: 2817,  speedText: '۲٫۳ ماخ',     load: 3500, loadText: '۳٬۵۰۰ kg', range: 1430, rangeText: '۱٬۴۳۰ km', power: 68 },
  f4:     { speed: 2370,  speedText: '۲٬۳۷۰ km/h', load: 6400, loadText: '۶٬۴۰۰ kg', range: 2699, rangeText: '۲٬۶۹۹ km', power: 85 },
  su24:   { speed: 1654,  speedText: '۱٬۶۵۴ km/h', load: 8000, loadText: '۸٬۰۰۰ kg', range: 2775, rangeText: '۲٬۷۷۵ km', power: 82 },
  kowsar: { speed: 1700,  speedText: '۱٬۷۰۰ km/h', load: 4500, loadText: '≈۴٬۵۰۰ kg', range: 2900, rangeText: '۲٬۹۰۰ km', power: 70 },

  fattah:  { speed: 17150, speedText: '۱۳ تا ۱۵ ماخ',        warhead: 400,  warheadText: '۳۵۰ تا ۴۵۰ kg',  range: 1400, rangeText: '۱٬۴۰۰ km',        power: 73 },
  kheibar: { speed: 3063,  speedText: '۲ تا ۳ ماخ (اصابت)',  warhead: 525,  warheadText: '۴۵۰ تا ۶۰۰ kg',  range: 1450, rangeText: '۱٬۴۵۰ km',        power: 45 },
  emad:    { speed: null,  speedText: 'اعلام‌نشده',           warhead: 750,  warheadText: '۷۵۰ kg',          range: 1700, rangeText: '۱٬۷۰۰ km',        power: 48 },
  sejjil:  { speed: null,  speedText: 'اعلام‌نشده',           warhead: 1000, warheadText: '۵۰۰ تا ۱٬۵۰۰ kg', range: 2000, rangeText: '۲٬۰۰۰ km',        power: 60 },
  soumar:  { speed: 980,   speedText: '≈۰٫۸ ماخ',            warhead: 410,  warheadText: '≈۴۱۰ kg',         range: 1850, rangeText: '۷۰۰ تا ۳٬۰۰۰ km', power: 42 },

  ym3:    { speed: 0, speedText: 'ثابت', warhead: 5.7, warheadText: '۵٫۷ kg',   rangeText: 'تماسی · فشار',       rangePct: 25,  power: 8 },
  maham1: { speed: 0, speedText: 'ثابت', warhead: 120, warheadText: '۱۲۰ kg',    rangeText: 'تماسی · شاخکی',      rangePct: 30,  power: 36 },
  maham2: { speed: 0, speedText: 'ثابت', warhead: 320, warheadText: '۳۲۰ kg',    rangeText: 'تأثیری · کف‌نشین',   rangePct: 65,  power: 91 },
  maham3: { speed: 0, speedText: 'ثابت', warhead: 120, warheadText: '۱۲۰ kg',    rangeText: 'صوتی · تا ۱۰۰ متر', rangePct: 100, power: 53 },
  sadaf2: { speed: 0, speedText: 'ثابت', warhead: 115, warheadText: '۱۱۵ kg',    rangeText: 'تماسی · شاخکی',      rangePct: 30,  power: 35 },
};

const byCat = {};
for (const w of WEAPONS) (byCat[w.category] ||= []).push(w);
const maxOf = (cat, key) => Math.max(...(byCat[cat].map((w) => TABLE[w.id][key] ?? 0)), 1e-9);
const pct = (v, max) => (v == null ? 0 : Math.max(6, Math.min(100, Math.round((v / max) * 100))));

const weapons = WEAPONS.map((w) => {
  const t = TABLE[w.id];
  const isMine = w.category === 'mines';
  const isFighter = w.category === 'fighters';
  const sMax = maxOf(w.category, 'speed');
  const wMax = isFighter ? maxOf(w.category, 'load') : maxOf(w.category, 'warhead');
  const rMax = maxOf(w.category, 'range');
  const stats = [
    { key: 'speed', label: 'سرعت', value: t.speedText, pct: isMine ? 4 : pct(t.speed, sMax) },
    isFighter
      ? { key: 'warhead', label: 'بار جنگی', value: t.loadText, pct: pct(t.load, wMax) }
      : { key: 'warhead', label: 'وزن کلاهک', value: t.warheadText, pct: pct(t.warhead, wMax) },
    { key: 'range', label: isMine ? 'بُرد اثر' : 'بُرد', value: t.rangeText, pct: isMine ? t.rangePct : pct(t.range, rMax) },
    { key: 'power', label: 'قدرت', value: fa(t.power) + ' از ۱۰۰', pct: t.power },
  ];
  let best = 0;
  stats.forEach((s, i) => { if (s.pct > stats[best].pct) best = i; });
  stats.forEach((s, i) => { s.gold = i === best; });
  return {
    id: w.id, category: w.category, name: w.name, full: w.full, en: w.en, code: w.code,
    role: w.role, origin: w.origin, price: w.price, desc: w.desc, analysis: w.analysis || '',
    specs: w.specs || [], more: w.more || [], stats,
    view: w.view || { theta: 0.3, phi: 0.3 },
  };
});

const out = {
  version: 1,
  pricesArePlaceholder: !!PRICES_ARE_PLACEHOLDER,
  categories: CATEGORIES.map((c) => ({ id: c.id, label: c.label, single: c.single, en: c.en, icon: c.icon })),
  weapons,
};
const dst = path.join(ROOT, 'godot', 'raw', 'data', 'weapons.json');
fs.mkdirSync(path.dirname(dst), { recursive: true });
fs.writeFileSync(dst, JSON.stringify(out, null, 1));
console.log('wrote', dst, weapons.length, 'weapons', (fs.statSync(dst).size / 1024).toFixed(0), 'KB');
for (const w of weapons) console.log(w.id.padEnd(8), w.stats.map((s) => `${s.label}:${s.value}(${s.pct}${s.gold ? '*' : ''})`).join(' | '));
