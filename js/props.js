// Base props built procedurally with JS (launcher truck, radar, tower, hangars, lamps, palms).
import * as THREE from '../vendor/three.module.min.js';
import { rng } from './geo.js';

const V3 = THREE.Vector3;

function std(color, metalness = 0.3, roughness = 0.7, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
}

/* ---------------- missile launcher truck ---------------- */
export function buildLauncher() {
  const group = new THREE.Group();
  const olive = std(0x37402e, 0.3, 0.8);
  const oliveDark = std(0x222819, 0.3, 0.85);
  const rubber = std(0x0f1014, 0.05, 0.95);
  const glass = std(0x0d2634, 0.9, 0.12, { emissive: 0x133543, emissiveIntensity: 0.45 });
  const cream = std(0xd8d0bd, 0.35, 0.5);
  const redMat = std(0xa82e1e, 0.3, 0.55);
  const gold = std(0xd9a441, 0.95, 0.3);

  // chassis + cab
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 5.7), oliveDark);
  chassis.position.y = 0.98;
  group.add(chassis);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.2, 1.55), olive);
  cab.position.set(0, 1.84, 1.95);
  group.add(cab);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.1, 1.3), oliveDark);
  roof.position.set(0, 2.48, 1.9);
  group.add(roof);
  const shield = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.52, 0.06), glass);
  shield.position.set(0, 2.1, 2.74);
  shield.rotation.x = -0.12;
  group.add(shield);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, 0.06), rubber);
  grille.position.set(0, 1.55, 2.75);
  group.add(grille);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xffe3ad });
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.06), headMat);
    hl.position.set(s * 0.74, 1.62, 2.76);
    group.add(hl);
    // mirrors
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.16), oliveDark);
    mir.position.set(s * 1.12, 2.15, 2.5);
    group.add(mir);
  }
  // bumper + winch
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.24, 0.22), oliveDark);
  bumper.position.set(0, 0.86, 2.84);
  group.add(bumper);

  // wheels (3 axles)
  const wheelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.38, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.42, 12);
  hubGeo.rotateZ(Math.PI / 2);
  for (const z of [1.9, -0.75, -2.05]) {
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(wheelGeo, rubber);
      w.position.set(s * 1.08, 0.52, z);
      group.add(w);
      const h = new THREE.Mesh(hubGeo, olive);
      h.position.set(s * 1.08, 0.52, z);
      group.add(h);
      const fender = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 1.25), oliveDark);
      fender.position.set(s * 1.06, 1.1, z);
      group.add(fender);
    }
  }

  // outrigger feet
  for (const z of [0.7, -2.45]) {
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.7, 0.16), oliveDark);
      leg.position.set(s * 1.25, 0.65, z);
      group.add(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.42), oliveDark);
      foot.position.set(s * 1.25, 0.24, z);
      group.add(foot);
    }
  }

  // launch pedestal
  const ped = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 1.5), oliveDark);
  ped.position.set(0, 1.5, -0.95);
  group.add(ped);
  const turntable = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 0.24, 18), olive);
  turntable.position.set(0, 1.86, -0.95);
  group.add(turntable);

  // canister cluster (tilts up toward +Z)
  const canister = new THREE.Group();
  canister.position.set(0, 1.98, -0.95);
  canister.rotation.x = -THREE.MathUtils.degToRad(52);
  const tubeGeo = new THREE.CylinderGeometry(0.255, 0.255, 3.6, 16, 1, true);
  tubeGeo.rotateX(Math.PI / 2);
  const capGeo = new THREE.ConeGeometry(0.255, 0.55, 16);
  capGeo.rotateX(Math.PI / 2);
  const ringGeo = new THREE.TorusGeometry(0.27, 0.035, 8, 18);
  for (const x of [-0.3, 0.3]) {
    for (const y of [-0.3, 0.3]) {
      const tube = new THREE.Mesh(tubeGeo, std(0x3f4a34, 0.35, 0.72, { side: THREE.DoubleSide }));
      tube.position.set(x, y, 0);
      canister.add(tube);
      // front collar ring
      const collar = new THREE.Mesh(ringGeo, gold);
      collar.position.set(x, y, 1.8);
      canister.add(collar);
      // rear plate
      const back = new THREE.Mesh(new THREE.CircleGeometry(0.255, 16), new THREE.MeshBasicMaterial({ color: 0x0b0c10 }));
      back.rotation.y = Math.PI;
      back.position.set(x, y, -1.82);
      canister.add(back);
      // nose cap present on the three reserve tubes
      if (!(x > 0 && y > 0)) {
        const cap = new THREE.Mesh(capGeo, cream);
        cap.position.set(x, y, 2.08);
        canister.add(cap);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), redMat);
        tip.position.set(x, y, 2.38);
        canister.add(tip);
      }
    }
  }
  // cross braces
  for (const z of [-1.2, 1.2]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 0.14), oliveDark);
    brace.position.set(0, 0, z);
    canister.add(brace);
  }
  group.add(canister);

  // muzzle marker (exit of the firing tube)
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0.3, 0.3, 2.35);
  canister.add(muzzle);

  group.userData = { canister, muzzle };
  return group;
}

/* ---------------- radar station ---------------- */
export function buildRadar() {
  const group = new THREE.Group();
  const baseMat = std(0x2b2e3b, 0.35, 0.7);
  const trim = std(0xd9a441, 0.9, 0.32);
  const panelMat = std(0xb9bec7, 0.55, 0.38);
  const dark = std(0x15171f, 0.5, 0.6);

  const bunker = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.9, 2.8), baseMat);
  bunker.position.y = 0.95;
  group.add(bunker);
  const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.18, 3.0), dark);
  roofSlab.position.y = 1.95;
  group.add(roofSlab);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(3.62, 0.1, 2.82), trim);
  strip.position.y = 1.55;
  group.add(strip);
  // gold geometric emblem on the bunker front
  const em = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), new THREE.MeshBasicMaterial({
    map: (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'); g.translate(64, 64); g.strokeStyle = '#f2c66d'; g.lineWidth = 6;
      g.strokeRect(-34, -34, 68, 68); g.strokeRect(-34, -34, 68, 68); g.rotate(Math.PI / 4); g.strokeRect(-34, -34, 68, 68);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })(),
    transparent: true, opacity: 0.9,
  }));
  em.position.set(0, 0.95, 1.42);
  group.add(em);

  // mast
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 2.7, 10), baseMat);
  mast.position.y = 3.3;
  group.add(mast);
  const mast2 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.6, 8), dark);
  mast2.position.y = 5.2;
  group.add(mast2);

  const dish = new THREE.Group();
  dish.position.y = 4.55;
  const panel = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.65, 0.22), panelMat);
  panel.position.z = 0.35;
  panel.rotation.x = -0.22;
  dish.add(panel);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(3.24, 1.8, 0.1), dark);
  frame.position.set(0, 0.02, 0.22);
  frame.rotation.x = -0.22;
  dish.add(frame);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.09, 0.03), new THREE.MeshBasicMaterial({ color: 0x5ef0e2 }));
  stripe.position.set(0, 0.4, 0.49);
  stripe.rotation.x = -0.22;
  dish.add(stripe);
  const stripe2 = new THREE.Mesh(new THREE.BoxGeometry(3.14, 0.12, 0.12), trim);
  stripe2.position.set(0, -0.84, 0.2);
  dish.add(stripe2);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.5, 12), dark);
  dish.add(hub);
  group.add(dish);

  // beacon
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff4030 });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), beaconMat);
  beacon.position.y = 6.05;
  group.add(beacon);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.3, 6), dark);
  ant.position.y = 5.6;
  ant.position.x = 0.5;
  group.add(ant);

  group.userData = { dish, beaconMat };
  return group;
}

/* ---------------- control tower (far background) ---------------- */
export function buildTower() {
  const group = new THREE.Group();
  const concrete = std(0x232637, 0.2, 0.85);
  const dark = std(0x151725, 0.3, 0.7);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.7, 9, 14), concrete);
  shaft.position.y = 4.5;
  group.add(shaft);
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 1.8, 0.7, 14), dark);
  deck.position.y = 9.3;
  group.add(deck);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 1.6, 14), concrete);
  cab.position.y = 10.45;
  group.add(cab);
  const glassMat = new THREE.MeshBasicMaterial({ color: 0x7ce4de, transparent: true, opacity: 0.85 });
  const glassRing = new THREE.Mesh(new THREE.CylinderGeometry(2.14, 2.14, 0.75, 14, 1, true), glassMat);
  glassRing.position.y = 10.55;
  group.add(glassRing);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.2, 0.35, 14), dark);
  cap.position.y = 11.4;
  group.add(cap);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 3.2, 6), dark);
  spire.position.y = 13.1;
  group.add(spire);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff4030 });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), beaconMat);
  beacon.position.y = 14.75;
  group.add(beacon);
  group.userData = { beaconMat };
  return group;
}

/* ---------------- arched hangar ---------------- */
export function buildHangar({ width = 11, height = 4.2, depth = 9, lit = true } = {}) {
  const group = new THREE.Group();
  const wallMat = std(0x1f2233, 0.25, 0.8);
  const roofMat = std(0x2a2c42, 0.35, 0.65);
  // walls
  const walls = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMat);
  walls.position.y = height / 2;
  group.add(walls);
  // arched roof (extruded semicircle along Z)
  const r = width / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-r, 0);
  shape.lineTo(-r, 0.01);
  shape.absarc(0, 0, r, Math.PI, 0, true);
  shape.lineTo(r, 0);
  shape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: depth + 0.3, bevelEnabled: false, curveSegments: 18 });
  roofGeo.translate(0, height, -(depth + 0.3) / 2);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  group.add(roof);
  // arch trim ring at the front
  const ringGeo = new THREE.TorusGeometry(r, 0.12, 6, 28, Math.PI);
  const ringMat = std(0xd9a441, 0.85, 0.35);
  for (const z of [depth / 2 + 0.08, -depth / 2 - 0.08]) {
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(0, height, z);
    group.add(ring);
  }
  if (lit) {
    // warm doorway glow
    const doorMat = new THREE.MeshBasicMaterial({ color: 0xffb455 });
    const door = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.46, height * 0.74), doorMat);
    door.position.set(0, height * 0.37, depth / 2 + 0.02);
    group.add(door);
    const doorDark = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.32, height * 0.5), new THREE.MeshBasicMaterial({ color: 0x2a1608 }));
    doorDark.position.set(0, height * 0.25, depth / 2 + 0.04);
    group.add(doorDark);
    // side windows
    for (const x of [-width * 0.34, width * 0.34]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.45), new THREE.MeshBasicMaterial({ color: 0xffc46a }));
      win.position.set(x, height * 0.72, depth / 2 + 0.02);
      group.add(win);
    }
  }
  return group;
}

/* ---------------- floodlight pole ---------------- */
export function buildLampPole() {
  const group = new THREE.Group();
  const metal = std(0x23252f, 0.5, 0.6);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 7.4, 8), metal);
  pole.position.y = 3.7;
  group.add(pole);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.7), std(0x1a1b24, 0.3, 0.8));
  base.position.y = 0.15;
  group.add(base);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 0.16), metal);
  bar.position.y = 7.3;
  group.add(bar);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff1cf });
  for (const x of [-0.55, 0, 0.55]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.26), lampMat);
    lamp.position.set(x, 7.28, 0.06);
    group.add(lamp);
  }
  group.userData = { lampY: 7.2 };
  return group;
}

/* beam cone: apex at origin extending along -Y (length 1, unit radius base 1) — scale to aim */
export function makeBeamGeo() {
  const g = new THREE.ConeGeometry(1, 1, 20, 1, true);
  g.translate(0, -0.5, 0);
  return g;
}

/* ---------------- date palm ---------------- */
export function buildPalm(seed = 1) {
  const r = rng(seed * 97 + 13);
  const group = new THREE.Group();
  const trunkMat = std(0x2a201f, 0.1, 0.9);
  const leafMat = std(0x1d3328, 0.15, 0.8, { side: THREE.DoubleSide });
  const segs = 7;
  const h = 5.2 + r() * 1.6;
  const bend = (r() - 0.5) * 1.4;
  let px = 0, py = 0;
  for (let i = 0; i < segs; i++) {
    const t = (i + 0.5) / segs;
    const segH = h / segs;
    const rad = 0.26 - t * 0.11;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.9, rad, segH * 1.06, 7), trunkMat);
    const x = bend * t * t;
    seg.position.set(x, py + segH / 2, 0);
    seg.rotation.z = -bend * t * 0.14;
    group.add(seg);
    py += segH;
    px = x;
  }
  // crown
  const crown = new THREE.Group();
  crown.position.set(px, py, 0);
  const frondCount = 9;
  for (let i = 0; i < frondCount; i++) {
    const a = (i / frondCount) * Math.PI * 2 + r() * 0.3;
    const len = 2.6 + r() * 0.9;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(len * 0.5, 0.55, len, 0.05);
    shape.quadraticCurveTo(len * 0.5, -0.3, 0, 0);
    const g = new THREE.ShapeGeometry(shape, 6);
    // bend the frond downwards gradually (local x = along frond)
    const pos = g.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k);
      const tt = x / len;
      pos.setY(k, pos.getY(k) - tt * tt * (1.2 + r() * 0.5));
      pos.setZ(k, (r() - 0.5) * 0.1);
    }
    g.computeVertexNormals();
    const frond = new THREE.Mesh(g, leafMat);
    frond.rotation.y = a;
    frond.rotation.z = 0.5 + r() * 0.45;
    // rotate first about Y (hang direction) then tilt up: simplest set order
    frond.rotation.order = 'YXZ';
    crown.add(frond);
  }
  group.add(crown);
  group.userData = { crown };
  return group;
}
