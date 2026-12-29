// محیط بازتاب استودیویی برای مدل‌های زرادخانه — بافت اکوی‌رکتانگولار روی بوم (بدون نیاز به PMREM)
// پالت: زغالی/گرافیتی + سافت‌باکس گرم + لبهٔ زیتونی ملایم (بدون آبی/فیروزه‌ای)
import * as THREE from '../vendor/three.module.min.js';

/** @returns {THREE.CanvasTexture} محیط استودیوی گرم-خنثی با سافت‌باکس‌های گرم و نوار لبهٔ زیتونی */
export function makeStudioEnv() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  const w = c.width, h = c.height;

  // سقف زغالی روشن‌تر، افق گرم-خاکی، کف گرافیتی تیره
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#3a4238');
  bg.addColorStop(0.28, '#4a5546');
  bg.addColorStop(0.48, '#3c463a');
  bg.addColorStop(0.54, '#232a23');
  bg.addColorStop(0.78, '#171c18');
  bg.addColorStop(1, '#0c100d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);

  const blob = (x, y, rx, ry, stops) => {
    g.save();
    g.translate(x, y); g.scale(1, ry / rx);
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    for (const [p, col] of stops) rg.addColorStop(p, col);
    g.fillStyle = rg; g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill();
    g.restore();
  };
  const strip = (x0, y0, x1, y1, th, col, blur = 34) => {
    g.save();
    g.lineCap = 'round'; g.lineWidth = th; g.strokeStyle = col;
    g.shadowColor = col; g.shadowBlur = blur;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.restore();
  };

  // نوار نور سقفی بزرگ (گرم-کرم ملایم)
  strip(w * 0.2, h * 0.1, w * 0.8, h * 0.1, 44, 'rgba(255, 244, 224, 0.94)');
  // سافت‌باکس گرم سمت چپ
  blob(w * 0.3, h * 0.3, 170, 108, [
    [0, 'rgba(255, 240, 216, 0.95)'], [0.34, 'rgba(255, 226, 190, 0.78)'],
    [0.7, 'rgba(214, 190, 150, 0.22)'], [1, 'rgba(214, 190, 150, 0)'],
  ]);
  // سافت‌باکس زیتونی/خزه‌ای سمت راست (نور لبهٔ ملایم)
  blob(w * 0.74, h * 0.31, 150, 96, [
    [0, 'rgba(186, 202, 166, 0.86)'], [0.36, 'rgba(143, 162, 126, 0.62)'],
    [0.72, 'rgba(89, 107, 80, 0.2)'], [1, 'rgba(89, 107, 80, 0)'],
  ]);
  // نوارهای باریک برای درخشش لبه‌ها
  strip(w * 0.06, h * 0.2, w * 0.06, h * 0.62, 18, 'rgba(214, 220, 200, 0.72)');
  strip(w * 0.52, h * 0.38, w * 0.52, h * 0.66, 14, 'rgba(224, 208, 176, 0.74)');
  strip(w * 0.93, h * 0.22, w * 0.93, h * 0.58, 16, 'rgba(176, 192, 158, 0.66)');

  // بازتاب کم‌رنگ کف
  const floor = g.createLinearGradient(0, h * 0.58, 0, h);
  floor.addColorStop(0, 'rgba(48, 59, 48, 0)');
  floor.addColorStop(0.5, 'rgba(48, 59, 48, 0.34)');
  floor.addColorStop(1, 'rgba(11, 14, 12, 0.92)');
  g.fillStyle = floor; g.fillRect(0, h * 0.58, w, h * 0.42);

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
