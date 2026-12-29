# راهنمای ساخت APK با GitHub Actions

## مراحل استفاده

### ۱. پوش پروژه را به GitHub آپلود کنید
```bash
cd /root/projects/separ-pars
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/separ-pars.git
git push -u origin main
```

### ۲. GitHub Actions را فعال کنید
- به صفحه ریپازیتوری در GitHub بروید
- تب **Actions** را باز کنید
- اگر پیامی دیدید، روی **Enable workflows** کلیک کنید

### ۳. ساخت خودکار APK
- هر بار که به `main` پوش کنید، GitHub Actions به طور خودکار APK می‌سازد
- یا به تب **Actions** → **Build Android APK** → **Run workflow** بروید

### ۴. دانلود APK
- بعد از اتمام build (حدود ۵-۱۰ دقیقه)
- به تب **Actions** → آخرین build → **Artifacts** بروید
- روی `separ-pars-apk` کلیک کنید تا دانلود شود

---

## ساخت دستی (Local Test)

اگر می‌خواهید در محیط محلی تست کنید:

```bash
cd /root/projects/separ-pars/godot
/opt/godot_472_arm64/Godot_v4.7.2-stable_linux.arm64 \
  --path . \
  --headless \
  --audio-driver Dummy \
  --export-debug Android \
  /root/projects/separ-pars/build/separ-pars.apk
```

⚠️ توجه: این دستور ممکن است به دلیل مشکل ARM64 کرش کند. روش GitHub Actions مطمئن‌تر است.

---

## فایل‌های ایجاد شده

| فایل | توضیح |
|------|--------|
| `.github/workflows/build-apk.yml` | GitHub Actions workflow |
| `godot/export_presets.cfg` | تنظیمات خروجی اندروید |

---

## نکات مهم

1. **نسخه گودات**: 4.7.2-stable (پایدارترین نسخه برای export)
2. **معماری**: ARM64 (arm64-v8a) - مناسب گوشی‌های اندروید جدید
3. **Android SDK**: 34 (Android 14)
4. **Min SDK**: 24 (Android 7.0)
5. **Package Name**: com.separpars.game

---

## عیب‌یابی

### Build شکست خورد
- به تب **Actions** → build ناموفق → لاگ‌ها را بررسی کنید
- معمولاً مشکل از export preset یا فایل‌های پروژه است

### APK نصب نمی‌شود
- گوشی را به **Unknown Sources** فعال کنید
- یا APK را با ADB نصب کنید: `adb install separ-pars.apk`

### کرش در محیط محلی
- این مشکل شناخته شده ARM64 + Godot 4.x است
- از GitHub Actions استفاده کنید (x86_64)
