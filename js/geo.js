// Procedural textures, particles and aircraft built purely with JS + Three.js (no Blender).
import * as THREE from '../vendor/three.module.min.js';

const V2 = THREE.Vector2;
const V3 = THREE.Vector3;

/* ---------------- utils ---------------- */
export function rng(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
export const rand = (a, b) => a + Math.random() * (b - a);

export function canvasTex(w, h, draw, { repeat = null, wrap = true, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  return t;
}

/* ---------------- textures ---------------- */
export function makeTextures() {
  // desert sand (tileable-ish noise, repeated over ground)
  const sand = canvasTex(512, 512, (g, w, h) => {
    const r = rng(11);
    g.fillStyle = '#3d2c38';
    g.fillRect(0, 0, w, h);
    // soft dunes
    for (let i = 0; i < 26; i++) {
      const y = r() * h, amp = 8 + r() * 18;
      const grd = g.createLinearGradient(0, y - amp, 0, y + amp);
      const light = r() > 0.5;
      grd.addColorStop(0, 'rgba(0,0,0,0)');
      grd.addColorStop(0.5, light ? 'rgba(118,84,74,0.20)' : 'rgba(14,10,22,0.24)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(0, y - amp, w, amp * 2);
    }
    for (let i = 0; i < 9000; i++) {
      const x = r() * w, y = r() * h, s = 0.6 + r() * 1.8;
      g.fillStyle = r() > 0.5 ? `rgba(130,98,86,${0.04 + r() * 0.1})` : `rgba(12,8,18,${0.05 + r() * 0.12})`;
      g.fillRect(x, y, s, s);
    }
  }, { repeat: [34, 34] });

  // concrete apron with golden Persian star roster & taxi lines
  const apron = canvasTex(1024, 512, (g, w, h) => {
    const r = rng(23);
    g.fillStyle = '#191c23';
    g.fillRect(0, 0, w, h);
    // slab joints
    g.strokeStyle = 'rgba(0,0,0,0.42)';
    g.lineWidth = 2;
    for (let x = 0; x <= w; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    // noise & stains
    for (let i = 0; i < 5200; i++) {
      const x = r() * w, y = r() * h, s = 1 + r() * 3;
      g.fillStyle = r() > 0.5 ? `rgba(122,128,140,${0.03 + r() * 0.05})` : `rgba(0,0,0,${0.05 + r() * 0.12})`;
      g.fillRect(x, y, s, s);
    }
    for (let i = 0; i < 22; i++) {
      const x = r() * w, y = r() * h, rad = 26 + r() * 70;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(0,0,0,0.28)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // yellow edge lines
    g.strokeStyle = 'rgba(214,166,62,0.72)';
    g.lineWidth = 9;
    g.strokeRect(26, 26, w - 52, h - 52);
    // dashed taxi line
    g.strokeStyle = 'rgba(236,224,196,0.55)';
    g.lineWidth = 7;
    g.setLineDash([58, 46]);
    g.beginPath(); g.moveTo(0, h * 0.5); g.lineTo(w, h * 0.5); g.stroke();
    g.setLineDash([]);
    // RTL stop bars near the right (heading) side
    for (let i = 0; i < 4; i++) {
      g.fillStyle = 'rgba(214,166,62,0.62)';
      g.fillRect(w - 150 - i * 22, h * 0.34, 11, h * 0.32);
    }
    // circular star parking roster (Persian 8-point star)
    const cx = w * 0.32, cy = h * 0.5;
    g.save();
    g.translate(cx, cy);
    g.strokeStyle = 'rgba(226,180,78,0.55)';
    g.lineWidth = 7;
    g.beginPath(); g.arc(0, 0, 168, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, 118, 0, Math.PI * 2); g.stroke();
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, rr = i % 2 === 0 ? 112 : 54;
      if (i === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.closePath(); g.stroke();
    g.restore();
    // tire scuffs
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 12;
    g.beginPath(); g.moveTo(w * 0.58, h * 0.62); g.quadraticCurveTo(w * 0.72, h * 0.5, w * 0.9, h * 0.4); g.stroke();
    g.beginPath(); g.moveTo(w * 0.6, h * 0.66); g.quadraticCurveTo(w * 0.74, h * 0.54, w * 0.92, h * 0.44); g.stroke();
  }, { wrap: false });

  // runway strip (runs away from camera)
  const runway = canvasTex(256, 1024, (g, w, h) => {
    const r = rng(31);
    g.fillStyle = '#11141a';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 3200; i++) {
      const x = r() * w, y = r() * h;
      g.fillStyle = r() > 0.5 ? `rgba(110,118,132,${0.03 + r() * 0.06})` : `rgba(0,0,0,${0.06 + r() * 0.1})`;
      g.fillRect(x, y, 2, 2);
    }
    g.fillStyle = 'rgba(208,164,66,0.55)';
    g.fillRect(22, 0, 7, h);
    g.fillRect(w - 29, 0, 7, h);
    g.fillStyle = 'rgba(240,234,220,0.72)';
    for (let y = 20; y < h; y += 150) g.fillRect(w / 2 - 8, y, 16, 84);
  }, { repeat: [1, 5] });

  // environment map (equirect gradient + low sun)
  const env = canvasTex(512, 256, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#0a1030');
    grd.addColorStop(0.32, '#2a1c5c');
    grd.addColorStop(0.46, '#8a3663');
    grd.addColorStop(0.52, '#ff8a45');
    grd.addColorStop(0.55, '#c96a48');
    grd.addColorStop(0.56, '#3a2434');
    grd.addColorStop(1, '#120d18');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    // sun glow (left of forward view)
    const sx = w * 0.64, sy = h * 0.5;
    let sg = g.createRadialGradient(sx, sy, 0, sx, sy, 110);
    sg.addColorStop(0, 'rgba(255,238,196,1)');
    sg.addColorStop(0.08, 'rgba(255,196,110,0.95)');
    sg.addColorStop(0.35, 'rgba(255,130,60,0.42)');
    sg.addColorStop(1, 'rgba(255,110,50,0)');
    g.fillStyle = sg;
    g.fillRect(0, 0, w, h);
    // cool fill opposite
    let cg = g.createRadialGradient(w * 0.15, h * 0.3, 0, w * 0.15, h * 0.3, 130);
    cg.addColorStop(0, 'rgba(90,130,220,0.35)');
    cg.addColorStop(1, 'rgba(90,130,220,0)');
    g.fillStyle = cg;
    g.fillRect(0, 0, w, h);
  }, { wrap: false });
  env.mapping = THREE.EquirectangularReflectionMapping;

  // radial glow sprite
  const glow = canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, 'rgba(255,255,255,0.72)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.2)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  }, { wrap: false });

  // gold wing roundel decal (alpha)
  const decal = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.translate(w / 2, h / 2);
    g.strokeStyle = 'rgba(233,186,86,0.95)';
    g.lineWidth = 10;
    g.beginPath(); g.arc(0, 0, 92, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, 70, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(240,196,98,0.96)';
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 - Math.PI / 2, rr = i % 2 === 0 ? 62 : 26;
      if (i === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(20,16,30,0.92)';
    g.beginPath(); g.arc(0, 0, 14, 0, Math.PI * 2); g.fill();
  }, { wrap: false });

  return { sand, apron, runway, env, glow, decal };
}

/* ---------------- particles ---------------- */
const P_VERT = /* glsl */`
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  varying float vAlpha;
  varying vec3 vColor;
  uniform float uScale;
  void main() {
    vAlpha = aAlpha;
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uScale / max(0.5, -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;
const P_FRAG = /* glsl */`
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.06, d) * vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vColor, a);
  }
`;

export class Particles {
  constructor(max, { blending = THREE.NormalBlending, softness = 0.06 } = {}) {
    this.max = max;
    this.cursor = 0;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.acc = new Float32Array(max * 3);
    this.drag = new Float32Array(max);
    this.s0 = new Float32Array(max);
    this.s1 = new Float32Array(max);
    this.a0 = new Float32Array(max);
    this.active = 0;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(new V3(0, 10, 0), 600);

    this.material = new THREE.ShaderMaterial({
      vertexShader: P_VERT,
      fragmentShader: P_FRAG.replace('0.06', softness.toFixed(2)),
      uniforms: { uScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.geo = geo;
  }

  setScale(px) { this.material.uniforms.uScale.value = px; }

  spawn({ x, y, z, vx = 0, vy = 0, vz = 0, ax = 0, ay = 0, az = 0, drag = 0, life = 1, size = 1, sizeEnd = size, alpha = 1, color = [1, 1, 1] }) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    const i3 = i * 3;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.acc[i3] = ax; this.acc[i3 + 1] = ay; this.acc[i3 + 2] = az;
    this.col[i3] = color[0]; this.col[i3 + 1] = color[1]; this.col[i3 + 2] = color[2];
    this.life[i] = life; this.maxLife[i] = life;
    this.s0[i] = size; this.s1[i] = sizeEnd;
    this.a0[i] = alpha; this.alpha[i] = alpha; this.size[i] = size;
    this.drag[i] = drag;
  }

  update(dt) {
    const { pos, vel, acc, life, maxLife, size, s0, s1, alpha, a0, drag } = this;
    let any = false;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) continue;
      any = true;
      life[i] -= dt;
      const i3 = i * 3;
      if (life[i] <= 0) { alpha[i] = 0; size[i] = 0; continue; }
      const k = 1 - life[i] / maxLife[i]; // 0 → 1
      let d = drag[i] > 0 ? Math.max(0, 1 - drag[i] * dt) : 1;
      vel[i3] = (vel[i3] + acc[i3] * dt) * d;
      vel[i3 + 1] = (vel[i3 + 1] + acc[i3 + 1] * dt) * d;
      vel[i3 + 2] = (vel[i3 + 2] + acc[i3 + 2] * dt) * d;
      pos[i3] += vel[i3] * dt;
      pos[i3 + 1] += vel[i3 + 1] * dt;
      pos[i3 + 2] += vel[i3 + 2] * dt;
      size[i] = s0[i] + (s1[i] - s0[i]) * Math.sqrt(k);
      // fade in quickly, ease out
      alpha[i] = a0[i] * Math.min(1, k * 9) * (1 - k * k);
    }
    if (any) {
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.aSize.needsUpdate = true;
      this.geo.attributes.aAlpha.needsUpdate = true;
      // colors are written on spawn, so they must be re-uploaded too
      this.geo.attributes.aColor.needsUpdate = true;
    }
  }

  clear() {
    this.life.fill(0);
    this.alpha.fill(0);
    this.size.fill(0);
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }
}

/* ---------------- geometry helpers ---------------- */
// Planform extruded from 2D points [a, b]:
//  mode 'wing' → (span=a, forward=b, thick)  maps to world x=a, y=thick, z=b
//  mode 'fin'  → (height=a, forward=b, thick) maps to world x=thick, y=a, z=b
export function extrudePlanform(points, thick, { bevel = 0.05, mode = 'wing' } = {}) {
  const shape = new THREE.Shape();
  points.forEach(([a, b], i) => (i ? shape.lineTo(a, b) : shape.moveTo(a, b)));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thick, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1, curveSegments: 4,
  });
  g.translate(0, 0, -thick / 2);
  g.rotateX(Math.PI / 2);
  if (mode === 'fin') g.rotateZ(Math.PI / 2);
  return g;
}

export const JET_GEAR_OFFSET = 1.93;

/* ---------------- jet materials ---------------- */
export function makeJetMaterials() {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  return {
    body: std({ color: 0xbab4a3, metalness: 0.5, roughness: 0.42, envMapIntensity: 1.15 }),
    pale: std({ color: 0xd8d2c2, metalness: 0.35, roughness: 0.5, envMapIntensity: 1.0 }),
    radome: std({ color: 0x8e897d, metalness: 0.55, roughness: 0.4, envMapIntensity: 1.1 }),
    accent: std({ color: 0x3a4350, metalness: 0.75, roughness: 0.36 }),
    dark: std({ color: 0x1d2129, metalness: 0.6, roughness: 0.5 }),
    gold: std({ color: 0xdba744, metalness: 0.95, roughness: 0.28, envMapIntensity: 1.45 }),
    nozzle: std({ color: 0x50525c, metalness: 0.95, roughness: 0.32, side: THREE.DoubleSide }),
    glass: std({ color: 0x0b2634, metalness: 0.95, roughness: 0.08, emissive: 0x143240, emissiveIntensity: 0.5, envMapIntensity: 1.6 }),
    hole: new THREE.MeshBasicMaterial({ color: 0x05070b }),
  };
}

/* ---------------- fighter jet (twin-tail, F-14 / Kowsar inspired original design) ---------------- */
export function buildJet(mats, { landingGear = true, afterburner = false } = {}) {
  const root = new THREE.Group();
  const M = mats;
  const flames = [];
  const glowMats = [];
  let glowDiscMat = null;

  /* fuselage (lathe profile, flattened) */
  const prof = [[0.03, -8.6], [0.5, -8.35], [0.86, -7.2], [1.06, -5.2], [1.18, -2.5], [1.23, 0.5], [1.19, 3.2], [1.0, 5.2], [0.7, 6.6], [0.36, 7.6], [0.03, 8.3]]
    .map((p) => new V2(p[0], p[1]));
  const spline = new THREE.SplineCurve(prof);
  const lathePts = spline.getPoints(44).map((v) => new V2(Math.max(0.02, v.x), v.y));
  const fusGeo = new THREE.LatheGeometry(lathePts, 30);
  fusGeo.rotateX(Math.PI / 2);
  fusGeo.scale(1.22, 0.8, 1);
  fusGeo.computeVertexNormals();
  root.add(new THREE.Mesh(fusGeo, M.body));

  /* radome (darker nose) + pitot */
  const radGeo = new THREE.SphereGeometry(0.4, 18, 12);
  radGeo.scale(1.22, 0.8, 1.35);
  const radome = new THREE.Mesh(radGeo, M.radome || M.accent);
  radome.position.set(0, 0, 7.5);
  root.add(radome);
  const pitotGeo = new THREE.CylinderGeometry(0.022, 0.022, 1.15, 6);
  pitotGeo.rotateX(Math.PI / 2);
  const pitot = new THREE.Mesh(pitotGeo, M.dark);
  pitot.position.set(0, 0, 8.75);
  root.add(pitot);

  /* golden sensor band behind nose */
  const bandGeo = new THREE.CylinderGeometry(0.9, 1.02, 0.42, 36, 1, true);
  bandGeo.rotateX(Math.PI / 2);
  bandGeo.scale(1.22, 0.82, 1);
  bandGeo.translate(0, 0, 5.5);
  const band = new THREE.Mesh(bandGeo, M.gold);
  band.material.side = THREE.DoubleSide;
  root.add(band);

  /* canopy + frame */
  const canGeo = new THREE.SphereGeometry(1, 26, 18);
  canGeo.scale(0.64, 0.6, 2.25);
  const canopy = new THREE.Mesh(canGeo, M.glass);
  canopy.position.set(0, 0.84, 3.45);
  root.add(canopy);
  const frameGeo = new THREE.TorusGeometry(0.67, 0.05, 8, 36);
  frameGeo.rotateX(Math.PI / 2);
  frameGeo.scale(1.0, 1, 3.3);
  frameGeo.translate(0, 0.88, 3.45);
  root.add(new THREE.Mesh(frameGeo, M.dark));
  // canopy bow (between pilot & RIO)
  const bowGeo = new THREE.TorusGeometry(0.62, 0.045, 8, 24, Math.PI);
  bowGeo.rotateY(Math.PI / 2); // arc spans over the canopy (X→Y plane rotated into Z→Y)
  bowGeo.scale(1, 0.98, 1);
  const bow = new THREE.Mesh(bowGeo, M.dark);
  bow.position.set(0, 0.86, 3.4);
  root.add(bow);

  /* intakes */
  for (const s of [-1, 1]) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.9, 3.5), M.body);
    box.position.set(s * 1.32, -0.3, 0.55);
    root.add(box);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.98, 0.22), M.accent);
    lip.position.set(s * 1.32, -0.3, 2.36);
    root.add(lip);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.8, 0.06), M.hole);
    mouth.position.set(s * 1.32, -0.3, 2.49);
    root.add(mouth);
  }

  /* wings (with dihedral, leading-edge strips, roundels, rails, tip lights) */
  for (const s of [-1, 1]) {
    const wg = new THREE.Group();
    const pts = [[0.5, 3.3], [6.7, 0.1], [6.7, -0.95], [0.5, -2.95]].map(([a, b]) => [a * s, b]);
    wg.add(new THREE.Mesh(extrudePlanform(pts, 0.16, { bevel: 0.06 }), M.body));

    const le = [[0.55, 3.38], [6.78, 0.17], [6.78, -0.18], [0.55, 3.02]].map(([a, b]) => [a * s, b]);
    wg.add(new THREE.Mesh(extrudePlanform(le, 0.2, { bevel: 0.05 }), M.accent));

    // wing fences (small fins on top of wing)
    for (const k of [0.42, 0.68]) {
      const fx = k * 6.7 * s;
      const fz = 0.0 + (1 - k) * 2.2 - 0.4;
      const fg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 1.3), M.accent);
      fg.position.set(fx, 0.24, fz);
      fg.scale.z = 1 - k * 0.55;
      wg.add(fg);
    }

    // wing roundel (decal)
    const dec = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 2.5),
      new THREE.MeshBasicMaterial({ map: decalMap, transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
    );
    dec.rotation.x = -Math.PI / 2;
    dec.position.set(3.9 * s, 0.17, 0.6);
    dec.renderOrder = 2;
    wg.add(dec);

    // wingtip rail
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 2.7), M.accent);
    rail.position.set(6.74 * s, 0.06, 0.25);
    wg.add(rail);

    // tip navigation light
    const tipMat = new THREE.MeshBasicMaterial({ color: s > 0 ? 0x46ff8a : 0xff4a4a });
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), tipMat);
    tip.position.set(6.84 * s, 0.1, 1.15);
    wg.add(tip);
    glowMats.push({ mat: tipMat, base: s > 0 ? 0x46ff8a : 0xff4a4a, freq: 1.7, min: 0.45 });

    wg.rotation.z = 0.058 * s;
    root.add(wg);
  }

  /* underwing pylons */
  for (const s of [-1, 1]) {
    const py = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.4, 1.6), M.accent);
    py.position.set(s * 2.7, -0.28, 0.45);
    root.add(py);
  }

  /* horizontal stabilizers */
  for (const s of [-1, 1]) {
    const sg = new THREE.Group();
    const pts = [[0.45, 1.35], [3.35, -0.15], [3.35, -1.05], [0.45, -1.7]].map(([a, b]) => [a * s, b]);
    sg.add(new THREE.Mesh(extrudePlanform(pts, 0.12, { bevel: 0.04 }), M.body));
    const le = [[0.5, 1.42], [3.42, -0.08], [3.42, -0.34], [0.5, 1.16]].map(([a, b]) => [a * s, b]);
    sg.add(new THREE.Mesh(extrudePlanform(le, 0.15, { bevel: 0.035 }), M.accent));
    sg.position.set(0, 0.02, -5.9);
    sg.rotation.z = -0.045 * s;
    root.add(sg);
  }

  /* twin vertical fins */
  for (const s of [-1, 1]) {
    const fg = new THREE.Group();
    const pts = [[0, 1.95], [3.12, 0.4], [3.12, -0.72], [0, -1.98]];
    fg.add(new THREE.Mesh(extrudePlanform(pts, 0.16, { bevel: 0.05, mode: 'fin' }), M.body));
    // top cap strip (accent)
    const cap = [[2.86, 0.5], [3.18, 0.34], [3.18, -0.76], [2.86, -0.64]];
    fg.add(new THREE.Mesh(extrudePlanform(cap, 0.2, { bevel: 0.045, mode: 'fin' }), M.accent));
    // gold emblem plate
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 0.5), M.gold);
    plate.position.set(0, 2.15, -0.2);
    fg.add(plate);
    fg.position.set(s * 0.98, 0.62, -4.8);
    fg.rotation.z = -0.19 * s;
    root.add(fg);
  }

  /* engine nozzles + glow discs */
  glowDiscMat = new THREE.MeshBasicMaterial({ color: afterburner ? 0xffa040 : 0x8a3410 });
  for (const s of [-1, 1]) {
    const ng = new THREE.CylinderGeometry(0.5, 0.42, 1.5, 20, 1, true);
    ng.rotateX(Math.PI / 2);
    const nz = new THREE.Mesh(ng, M.nozzle);
    nz.position.set(s * 0.6, 0.0, -8.25);
    root.add(nz);

    const coneGeo = new THREE.ConeGeometry(0.3, 0.8, 14);
    coneGeo.rotateX(-Math.PI / 2);
    const plug = new THREE.Mesh(coneGeo, M.dark);
    plug.position.set(s * 0.6, 0, -8.55);
    root.add(plug);

    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20), glowDiscMat);
    disc.rotation.y = Math.PI;
    disc.position.set(s * 0.6, 0, -8.93);
    root.add(disc);

    if (afterburner) {
      const fg = new THREE.Group();
      const mk = (r, len, color, op) => {
        const g = new THREE.ConeGeometry(r, len, 14, 1, true);
        g.rotateX(-Math.PI / 2);
        g.translate(0, 0, -len / 2);
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
          color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
        }));
        return m;
      };
      const f1 = mk(0.46, 6.2, 0xff5f1a, 0.55);
      const f2 = mk(0.32, 4.0, 0xff9a3c, 0.75);
      const f3 = mk(0.17, 2.4, 0xffe9b8, 0.95);
      fg.add(f1, f2, f3);
      fg.position.set(s * 0.6, 0, -8.95);
      root.add(fg);
      flames.push(fg);
    }
  }
  if (afterburner) glowDiscMat.color.setHex(0xffd28a);

  /* landing gear */
  if (landingGear) {
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x101116, roughness: 0.92, metalness: 0.1 });
    const strutMat = M.pale;
    const mkGear = (x, z, len, wheelR, wheelW) => {
      const gg = new THREE.Group();
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, len, 8), strutMat);
      strut.position.y = -len / 2;
      gg.add(strut);
      const wg = new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 18);
      wg.rotateZ(Math.PI / 2);
      const wheel = new THREE.Mesh(wg, wheelMat);
      wheel.position.y = -len;
      gg.add(wheel);
      const hg = new THREE.CylinderGeometry(wheelR * 0.42, wheelR * 0.42, wheelW + 0.04, 10);
      hg.rotateZ(Math.PI / 2);
      const hub = new THREE.Mesh(hg, M.gold);
  hub.position.y = -len;
  gg.add(hub);
      // gear door
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.05, len * 0.6, 0.6), M.body);
      door.position.set(x > 0 ? 0.2 : -0.2, -len * 0.45, -0.1);
      door.rotation.z = x > 0 ? -0.35 : 0.35;
      gg.add(door);
      gg.position.set(x, -0.55, z);
      return gg;
    };
    root.add(mkGear(0, 3.7, 1.04, 0.32, 0.2));
    root.add(mkGear(1.35, -1.25, 1.0, 0.36, 0.26));
    root.add(mkGear(-1.35, -1.25, 1.0, 0.36, 0.26));
  }

  root.userData = { flames, glowMats, glowDiscMat, afterburner };
  return root;
}

/* ---------------- missile ---------------- */
export function buildMissile(glowTex) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xded8c8, metalness: 0.4, roughness: 0.42 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb5301f, metalness: 0.35, roughness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x22262e, metalness: 0.6, roughness: 0.45 });

  const bodyGeo = new THREE.CylinderGeometry(0.17, 0.17, 2.4, 14);
  bodyGeo.rotateX(Math.PI / 2);
  g.add(new THREE.Mesh(bodyGeo, bodyMat));

  const noseGeo = new THREE.ConeGeometry(0.17, 0.7, 14);
  noseGeo.rotateX(Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, redMat);
  nose.position.z = 1.55;
  g.add(nose);

  const ringGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.2, 14);
  ringGeo.rotateX(Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, darkMat);
  ring.position.z = -1.12;
  g.add(ring);

  // gold band
  const bandGeo = new THREE.CylinderGeometry(0.175, 0.175, 0.12, 14);
  bandGeo.rotateX(Math.PI / 2);
  const band = new THREE.Mesh(bandGeo, new THREE.MeshStandardMaterial({ color: 0xdba744, metalness: 0.9, roughness: 0.3 }));
  band.position.z = 0.62;
  g.add(band);

  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.58), darkMat);
    fin.position.set(Math.cos(a) * 0.32, Math.sin(a) * 0.32, -1.02);
    fin.rotation.z = a - Math.PI / 2;
    g.add(fin);
  }

  const spriteMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xff9a40, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.95 });
  const flame = new THREE.Sprite(spriteMat);
  flame.scale.set(2.4, 2.4, 1);
  flame.position.z = -1.5;
  g.add(flame);

  const coreMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xfff0cf, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 1 });
  const core = new THREE.Sprite(coreMat);
  core.scale.set(1.0, 1.0, 1);
  core.position.z = -1.35;
  g.add(core);

  g.userData = { flame, core };
  return g;
}

/* decal texture needs to be injected (module-level slot) */
let decalMap = null;
export function setDecalMap(tex) { decalMap = tex; }
