// Menu 3D scene for «سپرِ پارس» — dusk airbase, parked fighter, missile launch, radar, flyby.
import * as THREE from '../vendor/three.module.min.js';
import {
  makeTextures, Particles, buildJet, makeJetMaterials, buildMissile, setDecalMap, rng, rand, JET_GEAR_OFFSET,
} from './geo.js';
import { buildLauncher, buildRadar, buildTower, buildHangar, buildLampPole, makeBeamGeo, buildPalm } from './props.js';

const V3 = THREE.Vector3;

const SKY_VERT = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const SKY_FRAG = /* glsl */`
  uniform vec3 uSun;
  uniform float uTime;
  varying vec3 vDir;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 cZen = vec3(0.020, 0.032, 0.125);
    vec3 cMid = vec3(0.170, 0.080, 0.300);
    vec3 cLow = vec3(0.560, 0.185, 0.290);
    vec3 cHor = vec3(1.000, 0.470, 0.215);
    vec3 col = mix(cHor, cLow, smoothstep(-0.02, 0.085, h));
    col = mix(col, cMid, smoothstep(0.055, 0.270, h));
    col = mix(col, cZen, smoothstep(0.220, 0.640, h));
    vec3 sd3 = normalize(uSun);
    float sd = max(dot(d, sd3), 0.0);
    col += vec3(1.0, 0.48, 0.20) * pow(sd, 5.0) * 0.46;
    col += vec3(1.0, 0.70, 0.38) * pow(sd, 70.0) * 0.9;
    col += vec3(1.0, 0.84, 0.60) * smoothstep(0.99972, 0.99990, sd) * 2.4;
    // horizon haze
    col += vec3(0.95, 0.42, 0.20) * 0.16 * exp(-abs(h) * 22.0);
    // stars
    vec2 suv = d.xz / (d.y + 0.42);
    vec2 g = floor(suv * 26.0);
    float n = hash(g);
    vec2 f = fract(suv * 26.0) - 0.5 + (vec2(hash(g + 1.7), hash(g + 4.3)) - 0.5) * 0.6;
    float star = smoothstep(0.22, 0.02, length(f)) * step(0.90, n) * smoothstep(0.10, 0.42, h);
    float tw = 0.62 + 0.38 * sin(uTime * 1.9 + n * 80.0);
    col += mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.86, 0.68), hash(g + 9.1)) * star * tw * 1.5;
    // subtle dithering to avoid banding
    col += (hash(gl_FragCoord.xy) - 0.5) * 0.012;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createMenuScene(canvas, hooks = {}) {
  const tex = makeTextures();
  setDecalMap(tex.decal);

  let qualityMode = 'auto';
  const resolveQ = (q) => {
    if (q === 'low' || q === 'med' || q === 'high') return q;
    const sw = (window.screen && window.screen.width) || Math.max(window.innerWidth, window.innerHeight);
    const cores = navigator.hardwareConcurrency || 4;
    return (sw >= 760 && cores >= 6) ? 'high' : 'med';
  };
  const prCap = () => { const q = resolveQ(qualityMode); return q === 'high' ? 2 : q === 'med' ? 1.5 : 1; };
  const spawnMul = () => (resolveQ(qualityMode) === 'low' ? 0.55 : 1);

  /* ---------- renderer ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x6a3350, 45, 250);
  scene.environment = tex.env;
  if ('environmentIntensity' in scene) scene.environmentIntensity = 1.0;

  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 1400);
  const camBase = new V3(0, 4.6, 22);
  const camTarget = new V3(0.6, 3.6, 0);

  const sunDir = new V3(-0.17, 0.118, -1).normalize();

  /* ---------- sky ---------- */
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
    uniforms: { uSun: { value: sunDir.clone() }, uTime: { value: 0 } },
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 24), skyMat);
  sky.frustumCulled = false;
  scene.add(sky);

  /* ---------- lights ---------- */
  scene.add(new THREE.HemisphereLight(0xff9c76, 0x241a38, 0.62));
  const sun = new THREE.DirectionalLight(0xff8a4c, 2.4);
  sun.position.copy(sunDir).multiplyScalar(80);
  scene.add(sun);

  /* ---------- ground ---------- */
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1000, 1000),
    new THREE.MeshStandardMaterial({ map: tex.sand, roughness: 1, metalness: 0, color: 0xbfa9ac })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  scene.add(ground);

  // concrete apron under the hero jet
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(32, 16),
    new THREE.MeshStandardMaterial({ map: tex.apron, roughness: 0.9, metalness: 0.08 })
  );
  apron.rotation.x = -Math.PI / 2;
  apron.rotation.z = -0.16;
  apron.position.set(1.0, 0.03, 1.2);
  scene.add(apron);

  // runway heading into the distance
  const runway = new THREE.Mesh(
    new THREE.PlaneGeometry(15, 175),
    new THREE.MeshStandardMaterial({ map: tex.runway, roughness: 0.95, metalness: 0.05 })
  );
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(4.5, 0.02, -97);
  scene.add(runway);

  // runway edge lights (instanced)
  {
    const n = 44;
    const geo = new THREE.SphereGeometry(0.11, 6, 5);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const inst = new THREE.InstancedMesh(geo, mat, n);
    const m = new THREE.Matrix4();
    const cA = new THREE.Color(0xffb45c), cB = new THREE.Color(0x66e6ff);
    let k = 0;
    for (let i = 0; i < 11; i++) {
      const z = -13 - i * 7.5;
      for (const side of [-1, 1]) {
        m.makeTranslation(4.5 + side * 7.25, 0.14, z);
        inst.setMatrixAt(k, m);
        inst.setColorAt(k, (i + (side > 0 ? 1 : 0)) % 3 === 0 ? cB : cA);
        k++;
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    scene.add(inst);
  }

  /* ---------- mountains ---------- */
  const makeRidge = (seed, amp, base, color, z) => {
    const r = rng(seed);
    const ph = [r() * 6.283, r() * 6.283, r() * 6.283, r() * 6.283];
    const xspan = 760, n = 90;
    const shape = new THREE.Shape();
    shape.moveTo(-xspan / 2, -6);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = -xspan / 2 + t * xspan;
      const h = base + amp * (0.5 + 0.27 * Math.sin(t * 9 + ph[0]) + 0.16 * Math.sin(t * 23 + ph[1]) + 0.09 * Math.sin(t * 57 + ph[2]) + 0.05 * Math.sin(t * 119 + ph[3]));
      shape.lineTo(x, h);
    }
    shape.lineTo(xspan / 2, -6);
    shape.closePath();
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color, fog: true }));
    mesh.position.z = z;
    return mesh;
  };
  scene.add(makeRidge(5, 20, 8, 0x4c2748, -260));
  scene.add(makeRidge(9, 11, 5, 0x2c1838, -170));

  /* ---------- contact shadow texture ---------- */
  const blobTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(0,0,0,0.85)');
    gr.addColorStop(0.55, 'rgba(0,0,0,0.45)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); return t;
  })();

  /* ---------- hero jet ---------- */
  const jetMats = makeJetMaterials();
  const jet = buildJet(jetMats, { landingGear: true });
  const JET_POS = new V3(1.55, JET_GEAR_OFFSET, 0.6);
  const JET_YAW = -0.62;
  jet.position.copy(JET_POS);
  jet.rotation.y = JET_YAW;
  scene.add(jet);

  // contact shadow under the jet
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.72, depthWrite: false })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.rotation.z = 0.6;
  blob.scale.set(21, 8.5, 1);
  blob.position.set(JET_POS.x + 0.2, 0.045, JET_POS.z);
  scene.add(blob);

  /* ---------- flying jet ---------- */
  const flyMats = makeJetMaterials();
  // catch the last sunset light so the distant jet reads as a warm silhouette, not a black cutout
  for (const key of ['body', 'pale', 'accent', 'radome', 'gold']) {
    if (!flyMats[key]) continue;
    flyMats[key].emissive = new THREE.Color(key === 'gold' ? 0x3d2408 : 0x33201c);
    flyMats[key].emissiveIntensity = 0.6;
  }
  const flyJet = buildJet(flyMats, { landingGear: false, afterburner: true });
  flyJet.visible = false;
  flyJet.scale.setScalar(1.05);
  scene.add(flyJet);

  /* ---------- launcher truck ---------- */
  const launcher = buildLauncher();
  launcher.position.set(-6.4, 0, -5.0);
  launcher.rotation.y = 0.5;
  scene.add(launcher);

  /* ---------- radar station ---------- */
  const radar = buildRadar();
  radar.position.set(6.4, 0, -11.5);
  radar.rotation.y = -0.35;
  scene.add(radar);

  /* ---------- control tower ---------- */
  const tower = buildTower();
  tower.position.set(-18, 0, -30);
  scene.add(tower);

  /* ---------- hangars (far, hazy) ---------- */
  const hangarSpecs = [
    { x: -48, z: -128, ry: 0.2, w: 19, lit: true },
    { x: 4, z: -142, ry: 0.02, w: 20, lit: true },
    { x: 54, z: -126, ry: -0.22, w: 18, lit: false },
  ];
  for (const h of hangarSpecs) {
    const hang = buildHangar({ width: h.w, height: h.w * 0.38, depth: 13, lit: h.lit });
    hang.position.set(h.x, 0, h.z);
    hang.rotation.y = h.ry;
    scene.add(hang);
  }

  /* ---------- lamp poles + volumetric beams ---------- */
  const beamGeo = makeBeamGeo();
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffdfae, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const aimPoint = new V3(1.3, 2.4, 0.5);
  const lampPositions = [new V3(-7.4, 0, 7.2), new V3(9.4, 0, 5.2)];
  for (const lp of lampPositions) {
    const pole = buildLampPole();
    pole.position.copy(lp);
    pole.lookAt(aimPoint.x, 0, aimPoint.z);
    scene.add(pole);
    const lampW = new V3(lp.x, 7.15, lp.z);
    const dir = aimPoint.clone().sub(lampW);
    const len = dir.length();
    dir.normalize();
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.copy(lampW);
    beam.quaternion.setFromUnitVectors(new V3(0, -1, 0), dir);
    const spread = Math.tan(THREE.MathUtils.degToRad(11)) * len;
    beam.scale.set(spread * 0.55, len, spread * 0.55);
    scene.add(beam);
  }

  /* ---------- spotlights ---------- */
  const keySpot = new THREE.SpotLight(0xffe3bd, 220, 46, 0.52, 0.8, 1.6);
  keySpot.position.set(-5.5, 7.6, 8.5);
  keySpot.target.position.set(1.3, 2.6, 0.4);
  scene.add(keySpot, keySpot.target);

  const rimSpot = new THREE.SpotLight(0x7ea6ff, 150, 46, 0.62, 0.85, 1.6);
  rimSpot.position.set(9, 6.4, -6.5);
  rimSpot.target.position.set(1.3, 2.6, 0.4);
  scene.add(rimSpot, rimSpot.target);

  /* ---------- palms (re-staged per orientation in layout()) ---------- */
  const palmDefs = [[6.1, -1.8, 1.05, 3], [-13.5, -10.5, 1.0, 5], [11.2, -17, 1.15, 8]];
  const palms = palmDefs.map(([x, z, s, seed]) => {
    const palm = buildPalm(seed);
    palm.position.set(x, 0, z);
    palm.scale.setScalar(s);
    palm.rotation.y = seed * 1.7;
    scene.add(palm);
    return palm;
  });
  const PALMS_PORTRAIT = [[4.9, -4.4, 0.95, 0.6], [-7.6, -11.5, 1.0, 2.1], [9.6, -16, 1.1, 4.2]];
  const PALMS_LANDSCAPE = [[6.1, -1.8, 1.05, 0.6], [-14.5, -10.5, 1.0, 2.1], [11.2, -17, 1.15, 4.2]];
  const applyPalms = (set) => palms.forEach((p, i) => {
    const [x, z, s, ry] = set[i];
    p.position.set(x, 0, z); p.scale.setScalar(s); p.rotation.y = ry;
  });

  /* ---------- particles ---------- */
  const smokeSys = new Particles(480, { blending: THREE.NormalBlending, softness: 0.14 });
  const glowSys = new Particles(360, { blending: THREE.AdditiveBlending, softness: 0.02 });
  scene.add(smokeSys.points, glowSys.points);

  /* ---------- missile + flash ---------- */
  const missile = buildMissile(tex.glow);
  missile.visible = false;
  scene.add(missile);
  const launchLight = new THREE.PointLight(0xff8f42, 0, 70, 1.7);
  scene.add(launchLight);
  const burst = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex.glow, color: 0xff9a52, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false,
  }));
  burst.visible = false;
  scene.add(burst);
  const burstCore = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex.glow, color: 0xfff0c8, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false,
  }));
  burstCore.visible = false;
  scene.add(burstCore);

  /* ---------- state ---------- */
  // explosion point (set per aspect in layout): open sky right of the title in portrait, upper-centre in landscape
  const launchTarget = new V3(8.8, 9.9, -25);
  const launch = {
    phase: 'idle', t: 0, dir: new V3(), pos: new V3(), start: new V3(), p1: new V3(), p2: new V3(), target: new V3(),
    flyDur: 1.22, next: 2.4,
  };
  const fly = {
    active: false, t: 0, dur: 7.0, next: 7.0, trail: 0,
    curve: new THREE.CatmullRomCurve3([
      new V3(-46, 7.2, -52), new V3(-24, 8.3, -45), new V3(2, 8.6, -42), new V3(28, 8.7, -45), new V3(48, 7.6, -52),
    ]),
  };
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const tmpV = new V3(), tmpV2 = new V3(), tmpQ = new THREE.Quaternion();

  let paused = false, raf = 0, last = 0, elapsedTime = 0, dustTimer = 0, running = true;

  /* ---------- launch logic ---------- */
  function startLaunch() {
    const muzzleW = new V3();
    launcher.userData.muzzle.getWorldPosition(muzzleW);
    launcher.userData.canister.getWorldQuaternion(tmpQ);
    launch.dir.set(0, 0, 1).applyQuaternion(tmpQ).normalize();
    launch.start.copy(muzzleW);
    launch.p1.copy(muzzleW).addScaledVector(launch.dir, 4.0);
    launch.target.copy(launchTarget);
    launch.p2.copy(launch.target).add(new V3(-3.4, -1.8, 5.5));
    launch.pos.copy(muzzleW).addScaledVector(launch.dir, 1.25);
    launch.phase = 'ignite';
    launch.t = 0;
    missile.visible = true;
    missile.position.copy(launch.pos);
    missile.quaternion.copy(tmpQ);
    launchLight.position.copy(launch.pos).addScaledVector(launch.dir, -0.9);
    launchLight.intensity = 60;
    if (hooks.onLaunch) hooks.onLaunch();
  }

  function doBurst() {
    launch.phase = 'burst';
    launch.t = 0;
    missile.visible = false;
    burst.visible = true;
    burst.position.copy(launch.pos);
    burst.scale.setScalar(1);
    burst.material.opacity = 1;
    burstCore.visible = true;
    burstCore.position.copy(launch.pos);
    burstCore.scale.setScalar(1);
    burstCore.material.opacity = 1;
    launchLight.position.copy(launch.pos);
    launchLight.intensity = 480;
    const c = launch.pos;
    const m = spawnMul();
    // fireball puffs
    for (let i = 0; i < Math.round(26 * m); i++) {
      const d = new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
      const sp = rand(3, 16);
      glowSys.spawn({
        x: c.x, y: c.y, z: c.z, vx: d.x * sp, vy: d.y * sp + 1.5, vz: d.z * sp,
        life: rand(0.45, 1.05), size: rand(2.6, 5.2), sizeEnd: rand(0.4, 1.4), alpha: 0.85,
        color: [1, rand(0.48, 0.66), rand(0.18, 0.34)], drag: 1.9,
      });
    }
    // fast sparks
    for (let i = 0; i < Math.round(16 * m); i++) {
      const d = new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
      const sp = rand(14, 34);
      glowSys.spawn({
        x: c.x, y: c.y, z: c.z, vx: d.x * sp, vy: d.y * sp, vz: d.z * sp,
        life: rand(0.7, 1.5), size: rand(0.55, 1.1), sizeEnd: 0.15, alpha: 0.95,
        color: [1, rand(0.7, 0.86), rand(0.35, 0.5)], drag: 0.9,
      });
    }
    // smoke billows that linger over the sky
    for (let i = 0; i < Math.round(11 * m); i++) {
      const d = new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
      const sp = rand(1.5, 5);
      smokeSys.spawn({
        x: c.x + d.x * 0.8, y: c.y + d.y * 0.8, z: c.z + d.z * 0.8,
        vx: d.x * sp, vy: d.y * sp + 1.2, vz: d.z * sp, life: rand(2.2, 3.8),
        size: rand(2.6, 4.2), sizeEnd: rand(9, 14), alpha: 0.17, color: [0.82, 0.66, 0.62], drag: 0.9,
      });
    }
    if (hooks.onBurst) hooks.onBurst();
  }

  function updateLaunch(dt) {
    if (launch.phase === 'idle') {
      launch.next -= dt;
      if (launch.next <= 0) startLaunch();
      return;
    }
    launch.t += dt;
    const flick = 0.82 + 0.18 * Math.sin(elapsedTime * 47) * Math.sin(elapsedTime * 31);
    if (launch.phase === 'ignite') {
      const k = Math.min(1, launch.t / 0.3);
      launchLight.intensity = (80 + 520 * k) * flick;
      missile.position.copy(launch.pos).add(new V3(rand(-0.03, 0.03), rand(-0.03, 0.03), 0));
      // smoke + sparks around the tube exit
      const m = spawnMul();
      smokeSys.spawn({
        x: launch.start.x + rand(-0.4, 0.4), y: launch.start.y + rand(-0.2, 0.4), z: launch.start.z + rand(-0.4, 0.4),
        vx: rand(-1.5, 1.5) - launch.dir.x * 2, vy: rand(0.5, 2.5), vz: rand(-1.5, 1.5) - launch.dir.z * 2,
        life: rand(1.4, 2.4), size: rand(1.0, 1.8), sizeEnd: rand(3.4, 5.2), alpha: 0.34, color: [0.78, 0.64, 0.58], drag: 0.9,
      });
      if (Math.random() < 0.8 * m) {
        glowSys.spawn({
          x: launch.start.x, y: launch.start.y, z: launch.start.z,
          vx: rand(-4, 4), vy: rand(1, 7), vz: rand(-4, 4), life: rand(0.2, 0.45),
          size: rand(0.5, 1.2), sizeEnd: 0.1, alpha: 1, color: [1, 0.66, 0.3], drag: 2,
        });
      }
      if (launch.t >= 0.3) { launch.phase = 'fly'; launch.t = 0; }
      return;
    }
    if (launch.phase === 'fly') {
      // cubic bezier arc: out of the tube, banking right, into the sky target
      const u = Math.min(1, launch.t / launch.flyDur);
      const iu = 1 - u;
      const b0 = iu * iu * iu, b1 = 3 * iu * iu * u, b2 = 3 * iu * u * u, b3 = u * u * u;
      launch.pos.set(0, 0, 0)
        .addScaledVector(launch.start, b0)
        .addScaledVector(launch.p1, b1)
        .addScaledVector(launch.p2, b2)
        .addScaledVector(launch.target, b3);
      // tangent of the bezier
      tmpV.copy(launch.p1).sub(launch.start).multiplyScalar(3 * iu * iu)
        .addScaledVector(tmpV2.copy(launch.p2).sub(launch.p1), 6 * iu * u)
        .addScaledVector(tmpV2.copy(launch.target).sub(launch.p2), 3 * u * u);
      launch.dir.copy(tmpV).normalize();
      missile.position.copy(launch.pos);
      tmpV.copy(launch.pos).addScaledVector(launch.dir, 1.0);
      missile.lookAt(tmpV);
      // flame flicker
      const f1 = missile.userData.flame, f2 = missile.userData.core;
      const s1 = 2.2 + Math.sin(elapsedTime * 55) * 0.25 + rand(-0.08, 0.08);
      f1.scale.set(s1, s1, 1);
      f2.scale.set(1.0 + rand(-0.1, 0.1), 1.0 + rand(-0.1, 0.1), 1);
      launchLight.position.copy(launch.pos).addScaledVector(launch.dir, -1.2);
      launchLight.intensity = (320 + 120 * flick);

      const m = spawnMul();
      const tailX = launch.pos.x - launch.dir.x * 1.6, tailY = launch.pos.y - launch.dir.y * 1.6, tailZ = launch.pos.z - launch.dir.z * 1.6;
      for (let i = 0; i < Math.round(2 * m); i++) {
        smokeSys.spawn({
          x: tailX + rand(-0.15, 0.15), y: tailY + rand(-0.15, 0.15), z: tailZ + rand(-0.15, 0.15),
          vx: rand(-0.7, 0.7) - launch.dir.x * 1.6, vy: rand(-0.3, 0.6), vz: rand(-0.7, 0.7) - launch.dir.z * 1.6,
          life: rand(1.5, 2.6), size: rand(0.8, 1.3), sizeEnd: rand(2.8, 4.4), alpha: 0.2, color: [0.9, 0.72, 0.62], drag: 0.75,
        });
      }
      if (Math.random() < 1.1 * m) {
        glowSys.spawn({
          x: tailX, y: tailY, z: tailZ,
          vx: rand(-1.2, 1.2), vy: rand(-1.2, 0.5), vz: rand(-1.2, 1.2),
          life: rand(0.22, 0.5), size: rand(0.6, 1.2), sizeEnd: 0.1, alpha: 0.9, color: [1, 0.6, 0.26], drag: 1.2,
        });
      }
      if (u >= 1) doBurst();
      return;
    }
    if (launch.phase === 'burst') {
      const k = Math.min(1, launch.t / 1.05);
      burst.scale.setScalar(2.6 + 23 * Math.sqrt(k));
      burst.material.opacity = Math.pow(1 - k, 1.25) * 0.95;
      burstCore.scale.setScalar(1.6 + 10 * Math.sqrt(k));
      burstCore.material.opacity = Math.pow(1 - Math.min(1, k * 2.4), 2);
      launchLight.intensity = 520 * Math.pow(1 - k, 2.2);
      if (k >= 1) {
        launch.phase = 'idle';
        burst.visible = false;
        burst.material.opacity = 0;
        burstCore.visible = false;
        burstCore.material.opacity = 0;
        launchLight.intensity = 0;
        launch.next = 7.5 + Math.random() * 4.5;
      }
    }
  }

  /* ---------- flyby logic ---------- */
  function startFlyby() {
    fly.active = true;
    fly.t = 0;
    fly.trail = 0;
    flyJet.visible = true;
    if (hooks.onFlyby) hooks.onFlyby();
  }

  function updateFlyby(dt) {
    if (!fly.active) {
      fly.next -= dt;
      if (fly.next <= 0) startFlyby();
      return;
    }
    fly.t += dt;
    const k = fly.t / fly.dur;
    if (k >= 1) {
      fly.active = false;
      flyJet.visible = false;
      fly.next = 18 + Math.random() * 7;
      return;
    }
    fly.curve.getPoint(k, tmpV);
    fly.curve.getPoint(Math.min(1, k + 0.012), tmpV2);
    flyJet.position.copy(tmpV);
    flyJet.lookAt(tmpV2);
    flyJet.rotateZ(-0.62 * Math.sin(k * Math.PI));

    // afterburner flicker
    const fl = flyJet.userData.flames;
    for (let i = 0; i < fl.length; i++) {
      const s = 0.88 + 0.22 * Math.sin(elapsedTime * 38 + i * 2.1);
      fl[i].scale.set(1 + 0.08 * Math.sin(elapsedTime * 29 + i), 1 + 0.08 * Math.cos(elapsedTime * 23 + i), s);
    }
    // contrails (soft, overlapping puffs)
    fly.trail += dt;
    if (fly.trail > 0.024) {
      fly.trail = 0;
      const m = spawnMul();
      for (const sx of [-0.6, 0.6]) {
        tmpV2.set(sx, 0, -9.2);
        flyJet.localToWorld(tmpV2);
        smokeSys.spawn({
          x: tmpV2.x, y: tmpV2.y, z: tmpV2.z, vx: rand(-0.25, 0.25), vy: rand(-0.05, 0.25), vz: rand(-0.25, 0.25),
          life: rand(1.3, 2.3), size: 1.3, sizeEnd: rand(3.4, 4.8), alpha: 0.085 * m, color: [0.95, 0.82, 0.8], drag: 0.4,
        });
      }
    }
  }

  /* ---------- ambient dust ---------- */
  function updateDust(dt) {
    dustTimer -= dt;
    if (dustTimer > 0) return;
    dustTimer = 0.35;
    const m = spawnMul();
    if (Math.random() < 0.75 * m) {
      glowSys.spawn({
        x: rand(-14, 16), y: rand(0.6, 9), z: rand(-14, 10),
        vx: rand(0.15, 0.6), vy: rand(0.02, 0.22), vz: rand(-0.25, 0.15),
        life: rand(5, 9), size: rand(0.05, 0.14), sizeEnd: rand(0.03, 0.08), alpha: rand(0.25, 0.55),
        color: [1, 0.72, 0.46], drag: 0,
      });
    }
  }

  /* ---------- layout / camera ---------- */
  function layout() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const aspect = w / h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, prCap()));
    renderer.setSize(w, h, false);
    camera.aspect = aspect;

    if (aspect < 0.82) {
      // portrait phone: launcher & radar stay inside the narrow frame
      camera.fov = 50;
      camBase.set(0.25, 5.4, 24.5);
      camTarget.set(0.55, 3.05, 0.0);
      launcher.position.set(-4.3, 0, -6.6);
      launcher.rotation.y = 0.42;
      radar.position.set(4.2, 0, -11.8);
      radar.rotation.y = -0.3;
      applyPalms(PALMS_PORTRAIT);
    } else if (aspect < 1.45) {
      camera.fov = 46;
      camBase.set(0.2, 4.3, 20.0);
      camTarget.set(1.3, 3.2, 0.0);
      launcher.position.set(-7.2, 0, -4.6);
      launcher.rotation.y = 0.42;
      radar.position.set(4.8, 0, -12.5);
      radar.rotation.y = -0.3;
      applyPalms(PALMS_LANDSCAPE);
    } else {
      // landscape: panel sits on the right → launcher framed at the far left edge
      camera.fov = 40;
      camBase.set(0.8, 3.7, 17.0);
      camTarget.set(2.55, 3.25, 0.0);
      launcher.position.set(-9.7, 0, -2.7);
      launcher.rotation.y = 0.42;
      radar.position.set(-10.2, 0, -15.0);
      radar.rotation.y = 0.55;
      applyPalms(PALMS_LANDSCAPE);
    }
    launchTarget.set(1.0, 12.4, -25).lerp(new V3(8.8, 9.9, -25), Math.max(0, Math.min(1, (1.42 - aspect) / 0.55)));

    camera.updateProjectionMatrix();

    const dpr = renderer.getPixelRatio();
    const pxScale = (h * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    smokeSys.setScale(pxScale);
    glowSys.setScale(pxScale);
  }

  /* ---------- frame update ---------- */
  function update(dt) {
    elapsedTime += dt;
    skyMat.uniforms.uTime.value = elapsedTime;
    sky.position.copy(camera.position);

    // parallax smoothing
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 3.5);
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 3.5);
    camera.position.set(
      camBase.x + pointer.x * 1.1 + Math.sin(elapsedTime * 0.21) * 0.22,
      camBase.y + pointer.y * 0.4 + Math.sin(elapsedTime * 0.33) * 0.08,
      camBase.z
    );
    camera.lookAt(camTarget.x + pointer.x * 0.7, camTarget.y + pointer.y * 0.25, camTarget.z);

    // radar spin + beacons
    radar.userData.dish.rotation.y += dt * 0.75;
    const pulse = 0.55 + 0.45 * Math.sin(elapsedTime * 3.2);
    radar.userData.beaconMat.color.setRGB(1.0 * pulse + 0.15, 0.16 * pulse, 0.1 * pulse);
    tower.userData.beaconMat.color.setRGB(0.2 + 0.8 * (0.5 + 0.5 * Math.sin(elapsedTime * 2.4 + 1.3)), 0.12, 0.08);

    // parked jet: idle engine embers + nav lights
    const ember = 0.16 + 0.05 * Math.sin(elapsedTime * 2.6);
    jet.userData.glowDiscMat.color.setHSL(0.06, 1.0, ember);
    for (const g of jet.userData.glowMats) {
      const k = g.min + (1 - g.min) * (0.5 + 0.5 * Math.sin(elapsedTime * g.freq * 2.2 + g.base * 0.0001));
      g.mat.color.setHex(g.base).multiplyScalar(0.35 + 0.75 * k);
    }

    updateLaunch(dt);
    updateFlyby(dt);
    updateDust(dt);
    smokeSys.update(dt);
    glowSys.update(dt);

    // keep sprite/cone orientation: beams are static (fine)
    skyMat.uniforms.uTime.value = elapsedTime;
  }

  function frame(now) {
    if (paused || !running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    update(dt);
    renderer.render(scene, camera);
    window.__frames = (window.__frames || 0) + 1;
  }
  function start() {
    if (!running) return;
    paused = false;
    last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
  }
  function pause() {
    paused = true;
    cancelAnimationFrame(raf);
  }

  /* ---------- events ---------- */
  const onResize = () => { layout(); };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(onResize);
    ro.observe(canvas);
  }
  const onVis = () => { if (document.hidden) pause(); else start(); };
  document.addEventListener('visibilitychange', onVis);

  layout();
  start();

  /* ---------- public API ---------- */
  return {
    setQuality(q) { qualityMode = q || 'auto'; layout(); },
    setPointer(nx, ny) { pointer.tx = nx; pointer.ty = ny; },
    triggerLaunch() { if (launch.phase === 'idle') { launch.next = 0; } },
    triggerFlyby() { if (!fly.active) fly.next = 0; },
    getInfo() { return { quality: resolveQ(qualityMode), launch: launch.phase, flyby: fly.active }; },
    // test helpers: freeze the live loop while stepping the simulation deterministically
    pause, resume: start,
    debugAdvance(sec, step = 0.033) {
      const n = Math.max(1, Math.ceil(sec / step));
      for (let i = 0; i < n; i++) update(step);
      renderer.render(scene, camera);
      window.__frames = (window.__frames || 0) + 1;
    },
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      document.removeEventListener('visibilitychange', onVis);
      if (ro) ro.disconnect();
      renderer.dispose();
    },
  };
}
