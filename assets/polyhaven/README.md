# Poly Haven assets — «سپرِ پارس»

این پوشه فقط برای دارایی‌های اختیاری [Poly Haven](https://polyhaven.com) است که با ابزار
`tools/polyhaven.py` از API رسمی `https://api.polyhaven.com` گرفته می‌شوند.

## اعتبار و مجوز

- دارایی‌های Poly Haven تحت **CC0** هستند و الزام اعتباری برای خودِ فایل‌ها ندارند؛ با این حال اعتبار منبع در اینجا و در `manifest.json` ثبت می‌شود.
- اعتبار پیشنهادی (طبق راهنمای رسمی):
  `3D assets from Poly Haven (https://polyhaven.com), free and CC0 thanks to donations: https://polyhaven.com/support-us`
- اگر روزی در رابط محصول از **API زندهٔ Poly Haven** استفاده شد، طبق شرایط استفادهٔ API باید به‌صورت واضح به کاربر گفته شود محتوا از Poly Haven آمده است (مثلاً «Powered by Poly Haven» یا «دارایی‌ها از Poly Haven»). این ابزار فقط در زمان ساخت/توسعه با API کار می‌کند و بازی در زمان اجرا با API زندهٔ Poly Haven تماس ندارد؛ بنابراین فعلاً نیازی به تغییر رابط بازی نیست.
- شرایط رسمی API: <https://github.com/Poly-Haven/Public-API/blob/master/ToS.md>
- مستندات رسمی: <https://polyhaven.com/our-api>
- آدرس اختصاصی User-Agent این پروژه: `SeparPars/0.7 (https://127.0.0.1:8790; game asset pipeline)`

## ساختار پوشه

```
assets/polyhaven/
├─ README.md                  این فایل
├─ manifest.json              فهرست دارایی‌های دانلودشده (مسیر، نقشه، حجم، md5، منبع)
├─ catalog/                   کش فقط‌خواندنیِ متادیتای API (نه فایل دارایی)
│  ├─ assets_textures.json
│  ├─ assets_models.json
│  ├─ assets_hdris.json
│  └─ files/<asset>.json
├─ textures/<id>/<res>/       نقشه‌های بافت JPG/PNG
├─ models/<id>/<res>/<fmt>/   glTF + .bin + textures برای Three.js، .blend + belongs برای Blender
└─ hdris/<id>/<res>/          فایل HDR/EXR
```

- رزولوشن پیش‌فرض `2k` است تا حافظهٔ گوشی بی‌دلیل پر نشود.
- برای بافت‌ها پیش‌فرض `jpg` است (حجم کمتر از PNG)؛ در صورت نیاز `--texture-format png`.
- برای مدل‌ها پیش‌فرض فقط `gltf` است (هم در Three.js و هم در Blender قابل استفاده؛ کم‌حجم‌تر). `blend` فقط در صورت نیاز و با `--model-formats gltf,blend` اضافه می‌شود؛ چون همراه خود نقشه‌های EXR حجیم می‌آورد.

## دستورها

```bash
cd /root/projects/separ-pars

# بررسی اتصال + ساخت/به‌روزرسانی فهرست متادیتا
python3 tools/polyhaven.py check --full

# جست‌وجوی تکسچر/مدل/HDRI (فقط متادیتا؛ چیزی دانلود نمی‌شود)
python3 tools/polyhaven.py search concrete garage --type all

# مشاهدهٔ فایل‌ها و حجم پیش از دانلود (هیچ دانلودی انجام نمی‌شود)
python3 tools/polyhaven.py sizes garage_floor metal_tool_chest --res 2k

# دانلود واقعی (نیازمند --yes؛ سقف پیش‌فرض ۳۰MB برای هر فایل و ۱۲۰MB برای کل)
python3 tools/polyhaven.py download garage_floor --type textures --res 2k --yes
python3 tools/polyhaven.py download metal_tool_chest --type models --res 2k --yes

# فهرست دارایی‌های دانلودشده
python3 tools/polyhaven.py list
```

### نکات ایمنی

- بدون `--yes` ابزار فقط برنامهٔ دانلود و حجم‌ها را چاپ می‌کند.
- اگر هر فایل از `--max-file-mb` (پیش‌فرض ۳۰MB) یا کل دانلود از `--max-total-mb` (پیش‌فرض ۱۲۰MB) بیشتر شود، ابزار بدون `--allow-large` دانلود را رد می‌کند. `--allow-large` فقط پس از تأیید صاحب پروژه استفاده شود.
- فایل‌های موجود با حجم/`md5` یکسان دوباره دانلود نمی‌شوند؛ دانلود ناقص با فایل موقت `.part` و بررسی `md5` انجام می‌شود.
- دانلود هم‌زمان انجام نمی‌شود و بین درخواست‌ها حداقل ۰٫۳۵ ثانیه فاصله است؛ هدر `User-Agent` اختصاصی پروژه ارسال می‌شود.

## انتخاب‌های پیشنهادی برای آشیانه (فقط کاندیدا؛ هنوز چیزی دانلود نشده)

- کف گاراژ/بتن: `garage_floor`، `concrete_floor_02`، `brushed_concrete`
- بتن صنعتی/دیوار بتنی: `concrete_wall_007`، `rebar_reinforced_concrete`، `painted_concrete_02`
- دیوار فلزی: `factory_wall`، `corrugated_iron`، `box_profile_metal_sheet`
- فلز برس‌خورده: در Poly Haven تکسچر با برچسب دقیق «brushed metal» یافت نشد؛ نزدیک‌ترین‌ها `metal_plate_02` (ورق فلزی فرسوده/نیمه‌براق)، `metal_plate` (ورق طرح‌دار) و `blue_metal_plate` (ورق فولادی رنگ‌شده) هستند.
- تجهیزات صنعتی: `metal_tool_chest`، `hanging_industrial_lamp`، `portable_generator`، `old_drill_press`، `modular_airduct_rectangular_01`
- HDRI داخلی (فقط در صورت نیاز): `autoshop_01`، `machine_shop_02`، `hangar_interior`، `aircraft_workshop_01`
