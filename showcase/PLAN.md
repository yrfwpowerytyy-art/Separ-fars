# برنامهٔ بازطراحی «HUD Industrial Fusion» — سپرِ پارس

## ۱) بررسی معماری فعلی (قبل از تغییر)

- پروژه یک SPA ایستا بدون build است: `index.html` + `css/style.css` + `js/main.js` (ES module). سرور `serve.js` روی `127.0.0.1:8790` فایل‌ها و API را سرو می‌کند.
- **منوی اصلی** در `index.html` است: لایه‌های `.bg-layer/#menuBg`، `#scene`، `.grade`، `.atmo`، `#heroJet`، `#missileRig`، `.frame`، `.launch-veil`، `.topbar` (برند + `.hud`)، `main.menu > nav.actions` با چهار دکمهٔ `[data-action="start|shop|settings|about"]`، `.footbar`، `#boot` و `#rotateGate`. استایل در `css/style.css` (خطوط ۱ تا ~۱۰۴۸) و منطق در `js/main.js` است.
- **صفحهٔ اول بازی**: با بررسی کد مشخص شد تنها صفحه‌ای که بازیکن پس از ورود/«شروع عملیات» می‌بیند، مودال «اعلام مأموریت» است (`MODALS.briefing` در `js/main.js` که پس از انیمیشن کوتاه `startOperation` در `#modalRoot > .sheet` باز می‌شود). تنظیمات و دربارهٔ بازی هم از همین پوستهٔ مودال استفاده می‌کنند. بنابراین صفحهٔ اول = همان صفحهٔ اعلام مأموریت؛ صفحهٔ دیگری جایگزین نمی‌شود.
- **دارایی‌های موجود و ابزارهای قبلی**: `assets/opt/menu-bg.webp`، `assets/opt/hero-jet-body.webp`، `assets/opt/hero-missile.webp` (مشتق WebP با `tools/optimize-assets.py`)، تکسچرهای محلی `assets/hangar/tex/{metal_plate,olive_panel,wall_bay,hazard_tile,...}.webp` (مشتق از آپلودهای کاربر برای آشیانه)، و `tools/polyhaven.py` + کاتالوگ متادیتای کش‌شده (بدون فایل باینری دانلودشده). برای UI از همین تکسچرهای محلی به‌عنوان متریال فلز/پنل استفاده می‌کنیم و منبع جدیدی دانلود نمی‌شود.

## ۲) جهت هنری

- **HUD Industrial Fusion**: ترکیب فلز رنگ‌شده/فولاد برس‌خورده/پنل زیتونی با ترکیب‌بندی سینمایی و نور گرم.
- پالت پایه: گرافیتی `#171C19`، پنل `#222B24`، خزه `#303B32`، زیتونی `#596B50`، طلایی مات `#B49A69`، متن `#D5D8D1`.
- دکمه‌ها: بدنهٔ فلزی چندلایه با بافت واقعی فولاد، لبهٔ bevel، پیچ/شیار، بازخورد فشردن عمقی، حالت‌های hover/focus/pressed/disabled/selected.
- منوی اصلی: قاب HUD، تیتر فلزی، کنسول فرماندهی روی پلیت تیره، نورپردازی حجمی ملایم، سکوی جنگنده، نوار وضعیت صنعتی.
- صفحهٔ اعلام مأموریت: کنسول بریفینگ دو ستونه با پنل مراحل واقعی (منوی اصلی انجام‌شده، زرادخانه فعال، میدان نبرد در انتظار فاز ۳)، سه کارت مأموریت و CTA فلزی؛ در ارتفاع‌های کم فشرده و بدون اسکرول.

## ۳) فایل‌ها

- جدید: `css/fusion.css` (لایهٔ Design System روی `style.css`، فقط منو/مودال‌ها؛ بدون دست‌زدن به `.armory`)، `showcase/index.html` + `showcase/showcase.css` + همین برنامه، تست جدید `shots/fusion-test.cjs`.
- ویرایش محدود: `index.html` (لینک CSS جدید، لایه‌های تزئینی `aria-hidden`، sprinkle برند)، `js/main.js` (افزودن `data-kind` به مودال + مارکاپ غنی‌تر briefing با حفظ متن/اتصال‌ها)، `README.md`.
- پشتیبان: `/root/projects/separ-pars-backup-0.7-pre-fusion/`.
- خارج از محدوده و دست‌نخورده: `serve.js`، `js/armory*.js`، بخش `.armory` در `css/style.css`، `js/scene.js`، داده‌ها/ذخیره‌سازی/قیمت‌ها/مالکیت.
