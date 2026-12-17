// Car models (built from simple shapes) and arcade driving physics.
import * as THREE from 'three';
import { CARS } from './data.js';
import { isRoad, heightAt, terrainY, ISLAND, surfaceLift } from './world.js';
import { deepSea, wading, waterDepth, MOON } from './terrain.js';
import { rampAt, RIVER as RV, mparkLip, MPARK } from './terrain.js';
import { inMud } from './mpark.js';
import { buildBoatMesh, boatUpdate, boatModel } from './boat.js';
import { inLake } from './terrain.js';
import { MODELS, cloneModel, modelWheels } from './models.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const lam = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...extra });
const phong = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.8, ...extra });
const paintMat = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 });

// Side profiles (z = along the car, y = height). Body = below the beltline incl. hood/trunk.
// Cabin = the greenhouse above the beltline: [windshield base, windshield top, roof back, rear window base].
const SHAPES = {
  compact: {
    W: 1.9, wheelR: 0.42, wheelW: 0.34, axle: [1.28, -1.28], track: 0.82,
    body: [[-2.0, 0.35], [2.0, 0.35], [2.08, 0.72], [1.92, 0.94], [0.75, 1.08], [-1.95, 1.14], [-2.08, 0.78]],
    cabin: [[0.75, 1.08], [-0.15, 1.72], [-1.45, 1.72], [-1.93, 1.14]], cabinW: 1.68,
    hl: 0.82, tl: 0.98,
  },
  pickup: {
    W: 2.2, wheelR: 0.56, wheelW: 0.42, axle: [1.65, -1.65], track: 0.98,
    body: [[-2.65, 0.6], [2.6, 0.6], [2.68, 1.12], [2.5, 1.42], [1.05, 1.52], [-2.65, 1.52]],
    cabin: [[1.05, 1.52], [0.55, 2.32], [-0.65, 2.32], [-0.75, 1.52]], cabinW: 2.0,
    hl: 1.2, tl: 1.25, bed: [-0.95, -2.5],
  },
  muscle: {
    W: 2.15, wheelR: 0.5, wheelW: 0.44, axle: [1.6, -1.6], track: 0.94,
    body: [[-2.5, 0.35], [2.5, 0.35], [2.58, 0.72], [2.42, 0.94], [0.45, 1.04], [-2.42, 1.06], [-2.56, 0.72]],
    cabin: [[0.45, 1.04], [-0.3, 1.58], [-1.05, 1.58], [-2.25, 1.07]], cabinW: 1.86,
    hl: 0.8, tl: 0.88,
  },
  monster: {
    W: 2.4, wheelR: 1.25, wheelW: 0.95, axle: [1.7, -1.7], track: 1.55, lift: 1.45,
    body: [[-2.55, 0.6], [2.5, 0.6], [2.58, 1.1], [2.42, 1.4], [1.0, 1.5], [-2.55, 1.5]],
    cabin: [[1.0, 1.5], [0.5, 2.3], [-0.6, 2.3], [-0.7, 1.5]], cabinW: 2.2,
    hl: 1.15, tl: 1.2, bed: [-0.9, -2.4],
  },
  supercar: {
    W: 2.1, wheelR: 0.46, wheelW: 0.46, axle: [1.45, -1.5], track: 0.92,
    body: [[-2.35, 0.25], [2.35, 0.25], [2.45, 0.42], [2.22, 0.58], [0.55, 0.84], [-2.25, 0.96], [-2.4, 0.62]],
    cabin: [[0.55, 0.84], [-0.45, 1.3], [-1.05, 1.3], [-2.05, 0.95]], cabinW: 1.6,
    hl: 0.5, tl: 0.72,
  },
};

function extrudeProfile(points, width, material, bevel = 0.07) {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const depth = Math.max(0.01, width - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(-Math.PI / 2); // shape x -> car z, extrusion -> across the car
  const m = new THREE.Mesh(geo, material);
  m.castShadow = true;
  return m;
}

function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z); mesh.castShadow = true;
  return mesh;
}

// A thin bar between two side-profile points (for window pillars).
function pillar(a, b, x, thick, m) {
  const dz = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dz, dy);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(thick, len + 0.05, thick), m);
  mesh.position.set(x, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2);
  mesh.rotation.x = Math.atan2(dz, dy);
  mesh.castShadow = true;
  return mesh;
}

function wheel(r, w, rimColor = '#d7dbe0') {
  const outer = new THREE.Group();
  const spin = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 18), lam('#1c1c1c'));
  tire.rotation.z = Math.PI / 2; tire.castShadow = true;
  const rimM = phong(rimColor);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.04, 14), lam('#3a3a3a'));
  rim.rotation.z = Math.PI / 2;
  spin.add(tire, rim);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, r * 0.14, r * 1.15), rimM);
    spoke.rotation.x = (i / 5) * Math.PI;
    spin.add(spoke);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.18, r * 0.18, w + 0.1, 8), rimM);
  hub.rotation.z = Math.PI / 2; spin.add(hub);
  outer.add(spin);
  return outer;
}

// Returns a group facing +z, plus its wheels so they can spin and steer.
// Boost / nitro: a jet-engine afterburner out of the back. Layered glowing cones (a white-hot core, a yellow
// flame, an orange plume), a few shock diamonds and a soft glow, all additive so they burn bright.
// No real light (turning lights on and off makes every material recompile); it flickers in syncMesh.
let JET_MATS = null;
function jetFlame() {
  if (!JET_MATS) {
    const add = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const gc = document.createElement('canvas'); gc.width = gc.height = 64; const x = gc.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,200,120,1)'); gr.addColorStop(0.35, 'rgba(255,120,30,0.55)'); gr.addColorStop(1, 'rgba(255,60,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    JET_MATS = { core: add('#eaf6ff', 0.95), mid: add('#ffd23f', 0.85), outer: add('#ff5a00', 0.6), diamond: add('#fff3c4', 0.9),
      glow: new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }) };
  }
  const g = new THREE.Group(), M = JET_MATS;
  const cone = (r, len, m) => { const c = new THREE.Mesh(new THREE.ConeGeometry(r, len, 14, 1, true), m); c.rotation.x = -Math.PI / 2; c.position.z = -len / 2; c.renderOrder = 5; return c; };
  g.add(cone(0.42, 2.6, M.outer), cone(0.3, 1.8, M.mid), cone(0.16, 1.0, M.core));
  for (const dz of [0.55, 1.05, 1.5]) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.11 - dz * 0.03, 8, 6), M.diamond); d.scale.z = 1.8; d.position.z = -dz; g.add(d); }
  const glow = new THREE.Sprite(M.glow); glow.scale.setScalar(2.4); glow.position.z = -0.6; g.add(glow);
  g.userData.jet = true;
  return g;
}
export function buildCarMesh(key, paint, { builtin = false } = {}) {
  if (MODELS[key] && !builtin) return buildFromModel(key, paint);
  if (!SHAPES[key]) key = (CARS[key] && CARS[key].shape) || 'supercar'; // cars without a built-in shape borrow one (shown while their model loads)
  const S = SHAPES[key];
  const color = paint || (CARS[key] ? CARS[key].color : '#ffd400');
  const bodyM = paintMat(color);
  const glassM = new THREE.MeshStandardMaterial({ color: '#16222e', roughness: 0.04, metalness: 0.9 });
  const trimM = lam('#202227');
  const chromeM = new THREE.MeshStandardMaterial({ color: '#e3e6ea', roughness: 0.12, metalness: 1 });
  const headM = lam('#fffbe6', { emissive: '#8a8450' });
  const tailM = lam('#ff2a2a', { emissive: '#5a0000' });
  const g = new THREE.Group();
  const lift = S.lift || 0;
  const body = new THREE.Group();
  body.position.y = lift;
  g.add(body);

  const zs = S.body.map((p) => p[0]);
  const front = Math.max(...zs), rear = Math.min(...zs);
  const bottom = Math.min(...S.body.map((p) => p[1]));

  // Main body, cabin glass, roof and pillars
  body.add(extrudeProfile(S.body, S.W, bodyM, 0.09));
  body.add(extrudeProfile(S.cabin, S.cabinW, glassM, 0.05));
  const [c0, c1, c2, c3] = S.cabin;
  const roofLen = c1[0] - c2[0];
  body.add(box(S.cabinW + 0.04, 0.09, roofLen + 0.1, bodyM, 0, c1[1] + 0.06, (c1[0] + c2[0]) / 2));
  for (const sx of [1, -1]) {
    const x = sx * (S.cabinW / 2 + 0.02);
    body.add(pillar(c0, c1, x, 0.13, bodyM));
    body.add(pillar(c2, c3, x, 0.16, bodyM));
    const bz = (c0[0] + c3[0]) / 2 - 0.1;
    body.add(box(0.1, c1[1] - c0[1], 0.18, bodyM, x, (c0[1] + c1[1]) / 2, bz));
    // mirror
    body.add(box(0.22, 0.16, 0.26, bodyM, sx * (S.W / 2 + 0.12), c0[1] + 0.12, c0[0] - 0.15));
    // door line + handle
    body.add(box(0.02, (c0[1] - bottom) * 0.7, 0.03, trimM, sx * (S.W / 2 + 0.05), bottom + (c0[1] - bottom) * 0.55, bz));
    body.add(box(0.04, 0.05, 0.22, chromeM, sx * (S.W / 2 + 0.07), c0[1] - 0.18, bz - 0.35));
    // side skirt
    body.add(box(0.06, 0.16, front - rear - 1.2, trimM, sx * (S.W / 2 + 0.03), bottom + 0.1, (front + rear) / 2));
  }

  // Bumpers, grille, lights, plate
  body.add(box(S.W + 0.1, 0.24, 0.3, trimM, 0, bottom + 0.14, front + 0.02));
  body.add(box(S.W + 0.1, 0.24, 0.3, trimM, 0, bottom + 0.14, rear - 0.02));
  body.add(box(S.W * 0.42, Math.max(0.16, S.hl - bottom - 0.32), 0.08, trimM, 0, (S.hl + bottom + 0.28) / 2 - 0.02, front + 0.08));
  for (const sx of [1, -1]) {
    body.add(box(0.46, 0.17, 0.08, headM, sx * (S.W / 2 - 0.36), S.hl, front + 0.06));
    body.add(box(0.44, 0.15, 0.08, tailM, sx * (S.W / 2 - 0.34), S.tl, rear - 0.06));
  }
  body.add(box(0.62, 0.22, 0.04, lam('#f4f4f4'), 0, bottom + 0.42, rear - 0.07));

  // Per-class details
  if (S.bed) {
    const [b0, b1] = S.bed;
    body.add(box(S.W - 0.36, 0.06, b0 - b1, trimM, 0, S.body[4][1] + 0.005, (b0 + b1) / 2));
  }
  if (key === 'muscle') {
    for (const sx of [0.32, -0.32]) {
      body.add(box(0.3, 0.02, front - rear - 0.3, lam('#ffffff'), sx, 1.09, 0.05));
    }
    body.add(box(0.85, 0.24, 1.0, trimM, 0, 1.12, 1.4)); // hood scoop
    body.add(box(S.W, 0.08, 0.42, bodyM, 0, 1.36, rear + 0.3)); // spoiler
    for (const sx of [0.8, -0.8]) body.add(box(0.08, 0.28, 0.08, trimM, sx, 1.2, rear + 0.3));
    for (const sx of [0.35, -0.35]) { const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.3, 8), chromeM); ex.rotation.x = Math.PI / 2; ex.position.set(sx, 0.36, rear - 0.12); body.add(ex); }
  }
  if (key === 'supercar') {
    body.add(box(S.W + 0.2, 0.06, 0.55, trimM, 0, 1.32, rear + 0.35)); // rear wing
    for (const sx of [0.7, -0.7]) body.add(box(0.07, 0.38, 0.22, trimM, sx, 1.12, rear + 0.35));
    for (const sx of [1, -1]) body.add(box(0.05, 0.22, 0.8, trimM, sx * (S.W / 2 + 0.04), 0.6, -0.9)); // side intakes
    body.add(box(S.W * 0.7, 0.12, 0.2, trimM, 0, 0.3, rear + 0.05)); // diffuser
  }
  if (key === 'pickup' || key === 'monster') {
    for (const sx of [1, -1]) body.add(box(0.1, 0.1, S.bed[0] - S.bed[1], chromeM, sx * (S.W / 2 - 0.08), S.body[4][1] + 0.06, (S.bed[0] + S.bed[1]) / 2));
  }
  if (key === 'monster') {
    body.add(box(S.W + 0.5, 0.16, 0.36, lam('#fff59d', { emissive: '#7a7020' }), 0, 2.42, 0.1)); // light bar
    // frame and shocks (in the outer group, below the lifted body)
    g.add(box(1.5, 0.35, 4.2, trimM, 0, 1.55, 0));
    for (const z of S.axle) {
      g.add(box(S.track * 2, 0.24, 0.3, trimM, 0, S.wheelR, z));
      for (const sx of [1, -1]) {
        const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.3, 8), lam('#ffcc00'));
        shock.position.set(sx * 0.7, S.wheelR + 0.6, z); shock.rotation.z = sx * 0.35; shock.castShadow = true; g.add(shock);
      }
    }
  }

  mergeByMaterial(body, [tailM]);
  if (key === 'monster') mergeByMaterial(g, [], (o) => o !== body);

  // Wheels
  const wheels = [], frontWheels = [];
  for (const z of S.axle) for (const sx of [1, -1]) {
    const w = wheel(S.wheelR, S.wheelW, key === 'monster' ? '#ffcc00' : key === 'supercar' ? '#2b2b2b' : '#d7dbe0');
    w.position.set(sx * S.track, S.wheelR, z);
    if (key !== 'monster') w.position.x = sx * (S.W / 2 - S.wheelW / 2 + 0.06);
    g.add(w); wheels.push(w);
    if (z > 0) frontWheels.push(w);
  }

  // Nitro flame (hidden until boosting)
  const flame = jetFlame();
  flame.position.set(0, lift + bottom + 0.3, rear - 0.1);
  flame.visible = false;
  g.add(flame);
  const springs = addSuspension(g, wheels, 0.4);
  return { group: g, body: springs, wheels, frontWheels, flame, tailM };
}

// Merge a group's direct mesh children that share a material into one mesh each (fewer draw calls).
function mergeByMaterial(group, keepSeparate = [], filter = () => true) {
  const byMat = new Map();
  for (const o of [...group.children]) {
    if (!o.isMesh || !filter(o) || keepSeparate.includes(o.material)) continue;
    o.updateMatrix();
    let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    geo.applyMatrix4(o.matrix);
    for (const n of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(n)) geo.deleteAttribute(n);
    if (!geo.attributes.uv) continue;
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(geo);
    group.remove(o);
  }
  for (const [m, geos] of byMat) {
    const merged = mergeGeometries(geos, false);
    const mesh = new THREE.Mesh(merged, m);
    mesh.castShadow = true;
    group.add(mesh);
  }
}

// Suspension: put everything except the wheels (and the under-glow) on a "body" pivot about wheel-centre
// height, so the body can lean back, dip forward and roll in turns while the wheels stay on the road.
function addSuspension(g, keepOut, pivotY) {
  const body = new THREE.Group(); body.name = 'body'; body.position.y = pivotY;
  const inner = new THREE.Group(); inner.position.y = -pivotY; body.add(inner);
  for (const c of [...g.children]) if (!keepOut.includes(c)) inner.add(c);
  g.add(body);
  return body;
}

function buildFromModel(key, paint) {
  const g = new THREE.Group();
  const model = cloneModel(key, paint);
  g.add(model);
  // wheels cut out of the model when it loaded: move them up next to the body
  const freeWheels = [];
  for (let q = 0; q < 4; q++) {
    const steer = model.getObjectByName('wheelSteer' + q); if (!steer) continue;
    g.add(steer); freeWheels.push({ steer, spin: steer.children[0], front: steer.userData.front, r: steer.userData.r });
  }
  const box = new THREE.Box3().setFromObject(g);
  const flame = jetFlame();
  flame.position.set(0, box.min.y + (box.max.y - box.min.y) * 0.3, box.min.z - 0.05);
  flame.visible = false;
  g.add(flame);
  const mw = modelWheels(key, g);
  // Optional wheels added by the game (for models whose own wheels are missing or sunk)
  const wheels = [], frontWheels = [];
  const W = MODELS[key].wheels;
  if (W) {
    for (const z of W.axle) for (const sx of [1, -1]) {
      const w = wheel(W.r, W.width || 0.3, W.rim || '#d7dbe0');
      w.position.set(sx * W.track, W.r, z);
      g.add(w); wheels.push(w);
      if (z > 0) frontWheels.push(w);
    }
  }
  const keepOut = [...wheels, ...freeWheels.map((w) => w.steer)];
  const pivotY = freeWheels.length ? freeWheels[0].steer.position.y : W ? W.r : 0.4;
  const body = addSuspension(g, keepOut, pivotY);
  return { group: g, body, wheels, frontWheels, freeWheels, modelSpin: mw.spin, modelSteer: mw.steer, flame, tailM: lam('#000000') };
}

// Turn a car's stats and upgrades into physics numbers.
const CAR_ROOF = 1.35; // how high a monster truck rides when it's on top of a car

export function carTuning(key, up) {
  const s = CARS[key].stats;
  const bonus = CARS[key].topBonus || 0;
  const e = up.engine || 0, t = up.tires || 0, n = up.nitro || 0, tb = up.turbo || 0;
  return {
    maxSpeed: 16 + s.speed * 2.6 + bonus + e * 2.6 + tb * 1.8,          // units/sec
    accel: 7 + s.accel * 1.5 + e * 1.6 + tb * 1.4,
    engine: e, turbo: tb,
    grip: 2.2 + s.handling * 0.35 + t * 0.9,         // lateral slip damping
    turn: 1.5 + s.handling * 0.1 + t * 0.14,
    offroad: s.offroad,
    nitro: n,
    hop: 7.5 + (up.springs || 0) * 1.9,   // jump speed (J)
    radius: key === 'monster' ? 3.1 : key === 'yukon' ? 2.7 : key === 'pickup' || key === 'humvee' ? 2.3 : key === 'velar' ? 2.15 : 2.0,
    crusher: key === 'monster',
  };
}

export class Car {
  constructor(scene) {
    this.scene = scene;
    this.x = 0; this.z = 0; this.heading = 0;
    this.vx = 0; this.vz = 0;
    this.nitroFuel = 1;
    this.boosting = false;
    this.mesh = null;
  }

  setModel(key, paint, upgrades, opts) {
    if (this.mesh) this.mesh.group.removeFromParent();
    this.key = key;
    this.mesh = buildCarMesh(key, paint, opts);
    this.scene.add(this.mesh.group);
    this.tune = carTuning(key, upgrades);
    this.neon = null;
    if (upgrades && upgrades.neon) { // a soft glowing pad under the car
      if (!Car.neonTex) { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 64, 4, 32, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.55, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 128); Car.neonTex = new THREE.CanvasTexture(c); }
      const L = (this.mesh.length || 4.4) + 1.6;
      this.neon = new THREE.Mesh(new THREE.PlaneGeometry(3.2, L).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: Car.neonTex, color: '#00e5ff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.neon.position.y = 0.06; this.neon.renderOrder = 2; this.mesh.group.add(this.neon);
    }
    this.syncMesh();
  }

  setUpgrades(upgrades) { this.tune = carTuning(this.key, upgrades); }

  place(x, z, heading) { this.x = x; this.z = z; this.heading = heading; this.vx = this.vz = 0; this.syncMesh(); }

  get speed() { return Math.hypot(this.vx, this.vz); }
  get forwardSpeed() { return this.vx * Math.sin(this.heading) + this.vz * Math.cos(this.heading); }

  update(dt, input, colliders, smalls, now, movers = []) {
    if (this.scripted) { this.syncMesh(dt, 0); return { onRoad: true, hit: 0 }; } // riding the loop
    if (this.boat) { const r = boatUpdate(this, dt, input); this.syncMesh(dt, this.boatV || 0); return r; } // out at sea
    const T = this.tune;
    this.hit = 0;
    if (this.graceT > 0) this.graceT -= dt; // no-damage time after landing a jump
    if (this.splashT > 0) this.splashT -= dt;
    // Damage: 0-100. Worse damage = slower; at 100 the car limps along.
    const dmg = this.damage || 0;
    const perf = dmg >= 100 ? 0.22 : 1 - dmg * 0.004;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const rx = fz, rz = -fx;
    let vF = this.vx * fx + this.vz * fz;
    let vL = this.vx * rx + this.vz * rz;

    const onRoad = isRoad(this.x, this.z);
    const terrain = onRoad ? 1 : 0.45 + T.offroad * 0.055;
    let maxF = T.maxSpeed * terrain * perf;
    let accel = T.accel * (onRoad ? 1 : 0.6 + T.offroad * 0.04) * Math.max(0.35, perf);
    if (!onRoad && (this.snow || 0) > 0.3) { maxF *= 1 - 0.2 * this.snow; accel *= 1 - 0.25 * this.snow; } // ploughing through snow
    this.muddy = !this.air && this.x > MPARK.fx0 && this.x < MOON.x0 && inMud(this.x, this.z); // a mud hole on the truck course
    if (this.muddy) { maxF *= 0.6; accel *= 0.85; }
    this.wading = !this.air && !this.boat && wading(this.x, this.z);
    if (this.wading) { // splashing through the shallows slows you a little, and more the deeper it gets
      const deep = Math.min(1, waterDepth(this.x, this.z) / 2.5);
      maxF *= 0.75 - 0.55 * deep; accel *= 0.85 - 0.5 * deep;
    }

    if (this.air) {
      // in the air: no grip and no engine, you keep flying the way you launched.
      // Steering still turns the car a little, so you can line up the landing.
      const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
      this.steer = steer; this.boosting = false; this.braking = false;
      const spin = steer * 4.4 * dt; // spin tricks!
      this.heading += spin; this.spinAcc += spin;
      this.vx *= 1 - 0.05 * dt; this.vz *= 1 - 0.05 * dt;
    } else {
      // Nitro
      this.boosting = false;
      if (input.boost && T.nitro > 0 && this.nitroFuel > 0.02 && input.up) {
        this.boosting = true;
        maxF *= 1.2 + 0.1 * T.nitro;
        accel *= 1.8;
        this.nitroFuel = Math.max(0, this.nitroFuel - dt / (2 + T.nitro));
      } else {
        this.nitroFuel = Math.min(1, this.nitroFuel + dt * 0.12);
      }

      // a speed pad: for a couple of seconds the top speed goes way up and the car surges forward
      if (this.padBoost > 0) { this.padBoost -= dt; maxF = Math.max(maxF, T.maxSpeed) * 1.7; if (vF > 0 && input.up) vF += 18 * dt; } // only surges while you're pressing go
      if (input.up) vF += accel * dt;
      if (input.down) vF -= (vF > 0.5 ? accel * 2.2 : accel * 0.7) * dt;
      if (!input.up && !input.down) vF -= Math.sign(vF) * Math.min(Math.abs(vF), (12 + Math.abs(vF) * 0.5) * dt); // let go and the car stops in about a second and a half
      vF = Math.max(-10, Math.min(maxF, vF));
      if (vF > maxF) vF -= (vF - maxF) * 3 * dt;
      // Off-road drag pulls fast cars down to the terrain limit
      if (vF > maxF) vF = maxF + (vF - maxF) * Math.exp(-3 * dt);

      // Steering scales with speed so you can't spin in place
      // Steering eases in (about 0.2 s to full lock) and eases back to straight when you let go,
      // so a tap of left/right is a small, smooth turn instead of a sudden twitch.
      const target = (input.left ? 1 : 0) - (input.right ? 1 : 0);
      const ss = this.steerS || 0;
      const rate = target === 0 ? 10 : Math.sign(target) !== Math.sign(ss) && ss !== 0 ? 12 : 8;
      this.steerS = ss + Math.max(-rate * dt, Math.min(rate * dt, target - ss));
      const steer = this.steerS;
      this.steer = steer;
      this.braking = input.brake || (input.down && vF > 0.5);
      let speedFactor = Math.max(-1, Math.min(1, vF / 6));
      // Pushing against something with the gas held? Let the car still turn (slowly) so you can steer away
      // instead of being stuck until you think to back up.
      if (Math.abs(speedFactor) < 0.45 && (input.up || input.down)) speedFactor = input.down && !input.up ? -0.45 : 0.45;
      const sharp = 1 - Math.min(0.5, Math.abs(vF) / (T.maxSpeed * 2)); // gentler at top speed
      this.heading += steer * T.turn * sharp * speedFactor * dt * (input.brake ? 1.35 : 1);

      // Lateral grip: tires hold the road firmly (no icy sliding); Space (drift) lets the back slide out.
      const grip = input.brake ? T.grip * 0.25 : T.grip * 3 * (onRoad ? 1 : 0.75);
      const vL0 = vL;
      vL *= Math.exp(-grip * dt);
      // the tires turn sideways speed back into forward speed, so the car carries its speed round corners
      if (!input.brake && vF > 0) vF = Math.min(Math.max(vF, maxF), Math.sqrt(vF * vF + (vL0 * vL0 - vL * vL) * 0.85));
      if (input.brake) vF -= Math.sign(vF) * Math.min(Math.abs(vF), 6 * dt);

      // Hills and bridges: gravity slows you going up and speeds you going down
      if (this.pitch) vF -= Math.sin(this.pitch) * 9 * dt;

      const nfx = Math.sin(this.heading), nfz = Math.cos(this.heading);
      const nrx = nfz, nrz = -nfx;
      this.vx = nfx * vF + nrx * vL;
      this.vz = nfz * vF + nrz * vL;
    }

    const ox = this.x, oz = this.z;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    // The ocean: you can drive on the sand and out into the shallows, but not into deep water
    if (!this.air && deepSea(this.x, this.z)) { // too deep: the car just can't go further (it's crawling by now anyway)
      this.x = ox; this.z = oz; this.vx *= 0.2; this.vz *= 0.2;
    }
    // the side of a jump ramp is a wall when you're on the ground. (Not if you were already driving on the ramp: with
    // nitro and a boost pad together, one step up a steep ramp can rise over 0.9 m, and that used to bounce you back.)
    if (!this.air && rampAt(this.x, this.z) && !rampAt(ox, oz) && heightAt(this.x, this.z) - this.y > 0.9) { this.x = ox; this.z = oz; this.impact(this.speed, 0.4); this.vx *= -0.3; this.vz *= -0.3; }
    if (inLake(this.x, this.z)) { this.x = ox; this.z = oz; this.vx *= -0.3; this.vz *= -0.3; } // the forest lake

    this.collide(colliders, smalls, now, movers);
    this.syncMesh(dt, vF);
    return { onRoad, hit: this.hit };
  }

  // Press J: hop into the air (only from the ground)
  jump() {
    if (this.air && !this.flip && this.y - heightAt(this.x, this.z) > 0.9) { this.flip = { t: 0, done: false }; return 'flip'; } // J again in the air: front flip!
    if (this.air || !this.mesh) return false;
    this.air = true; this.vy = this.tune.hop; this.airTime = 0; this.bounced = false; this.spinAcc = 0; this.flip = null; this.launchRamp = null;
    this.airPitch = this.pitch || 0; this.squash = 0.12;
    return true;
  }

  // Record how hard we hit something (impact speed into the obstacle).
  impact(v, factor = 1) {
    // Jumps are for fun: flying off a ramp, and the first couple of seconds after landing, never cost damage.
    if (this.graceT > 0 || (this.air && this.launchRamp)) return;
    if (v > 15) this.hit = Math.max(this.hit, (v - 15) * 0.4 * factor); // forgiving: bumps and scrapes are free; only a real crash (head-on, fast) costs condition
  }

  // The car's real footprint, measured from its 3D model: half its width and half its length.
  // (Collisions used to treat every car as one big circle 4-5 steps wide, so it "hit" things
  // it was only driving next to, and got stuck in narrow spots.)
  footprint() {
    const m = this.mesh;
    if (m && this.footFor !== m) {
      const g = m.group, rot = g.rotation.clone(), pos = g.position.clone();
      // leave out the under-glow and the (hidden) nitro flame: they stick out past the car itself
      const extras = [this.neon, m.flame].filter((o) => o && o.parent === g);
      for (const o of extras) g.remove(o);
      g.rotation.set(0, 0, 0); g.position.set(0, 0, 0); g.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g); g.rotation.copy(rot); g.position.copy(pos);
      for (const o of extras) g.add(o);
      g.updateMatrixWorld(true);
      const sx = box.max.x - box.min.x, sz = box.max.z - box.min.z;
      if (Number.isFinite(sx) && sx > 0.5 && sz > 1) { // (a model still loading measures tiny: try again later)
        const w = Math.min(sx, sz), l = Math.max(sx, sz);
        this.foot = { hw: Math.min(1.6, Math.max(0.8, w / 2 * 0.9)), hl: Math.min(3.4, Math.max(1.8, l / 2 * 0.92)) }; // a little inside the paint: mirrors and bumpers can brush things
        this.footFor = m;
      }
    }
    if (!this.foot) { const r = this.tune.radius; this.foot = { hw: r * 0.5, hl: r * 1.15 }; }
    return this.foot;
  }
  // three overlapping circles from the back bumper to the front bumper
  circles() {
    const { hw, hl } = this.footprint(), fx = Math.sin(this.heading), fz = Math.cos(this.heading), off = Math.max(0, hl - hw);
    return [[this.x + fx * off, this.z + fz * off], [this.x, this.z], [this.x - fx * off, this.z - fz * off], hw];
  }

  // push the car out along (nx, nz) by `depth`, and take the bump: `dmg` is how much it can hurt (0 = never)
  bump(nx, nz, depth, dmg, bounce = 1.1, keep = 0.88) {
    this.x += nx * depth; this.z += nz * depth;
    const vn = this.vx * nx + this.vz * nz;
    if (vn >= 0) return 0;
    // Only a real head-on hit hurts. Brushing past or scraping along something at an angle costs nothing.
    if (dmg > 0) this.impact(-vn, dmg);
    this.vx -= vn * nx * bounce; this.vz -= vn * nz * bounce;
    // scraping along a wall: keep most of your speed instead of grinding to a halt
    this.vx *= keep; this.vz *= keep;
    return -vn;
  }

  collide(colliders, smalls, now, movers = []) {
    // Monster truck: its giant wheels roll right up and over parked cars and traffic instead of bumping into them.
    // carLiftTarget is how high it should ride (on a car's roof); syncMesh eases it up and down.
    const climber = this.tune.crusher && !this.boat;
    this.carLiftTarget = 0;
    if (climber) {
      const R = 1.6; // how far past a car's edge the wheels start climbing
      for (const b of colliders) {
        if (!b.car || this.x < b.minX - R || this.x > b.maxX + R || this.z < b.minZ - R || this.z > b.maxZ + R) continue;
        const out = Math.max(b.minX - this.x, this.x - b.maxX, b.minZ - this.z, this.z - b.maxZ, 0); // 0 = right over it
        this.carLiftTarget = Math.max(this.carLiftTarget, CAR_ROOF * (1 - out / R));
      }
      for (const m of movers) {
        const dx = this.x - m.x, dz = this.z - m.z;
        if (Math.abs(dx) > 6 || Math.abs(dz) > 6) continue;
        const fx = Math.sin(m.heading || 0), fz = Math.cos(m.heading || 0);
        const along = Math.abs(dx * fx + dz * fz) - ((m.r || 2) >= 2.4 ? 2.6 : 2.2), side = Math.abs(dx * fz - dz * fx) - 0.95;
        const out = Math.max(along, side, 0);
        if (out < R) this.carLiftTarget = Math.max(this.carLiftTarget, CAR_ROOF * (1 - out / R));
      }
    }
    if (this.air && this.y - heightAt(this.x, this.z) > 1.1) { smalls = []; movers = []; } // jumping over traffic and lamp posts
    const flying = this.air && this.y - heightAt(this.x, this.z) > 0.4;
    for (const b of colliders) {
      if (b.off) continue; // switched off (an open gate)
      if (flying && b.river) continue; // sail over the river bank
      if (b.top !== undefined && this.y > b.top) continue; // high enough to clear it: fly right over (buildings, parked cars)
      if (b.water && this.tune.crusher) continue; // monster trucks splash through ponds
      if (b.car && climber) continue; // ...and climb over parked cars
      // quick skip: nowhere near this box
      const reach = this.foot ? this.foot.hl + 0.5 : 4;
      if (this.x < b.minX - reach || this.x > b.maxX + reach || this.z < b.minZ - reach || this.z > b.maxZ + reach) continue;
      const [c0, c1, c2, rc] = this.circles();
      let best = null;
      for (const [px, pz] of [c0, c1, c2]) {
        const cx = Math.max(b.minX, Math.min(px, b.maxX)), cz = Math.max(b.minZ, Math.min(pz, b.maxZ));
        const dx = px - cx, dz = pz - cz, d2 = dx * dx + dz * dz;
        if (d2 >= rc * rc) continue;
        let nx, nz, depth;
        if (d2 > 1e-6) { const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; depth = rc - d; }
        else { // the circle's centre is inside the box: push out the shortest way
          const l = px - b.minX, rgt = b.maxX - px, dn = pz - b.minZ, up = b.maxZ - pz, m = Math.min(l, rgt, dn, up);
          if (m === l) { nx = -1; nz = 0; } else if (m === rgt) { nx = 1; nz = 0; } else if (m === dn) { nx = 0; nz = -1; } else { nx = 0; nz = 1; }
          depth = m + rc;
        }
        if (!best || depth > best.depth) best = { nx, nz, depth };
      }
      if (!best) continue;
      const small = b.maxX - b.minX < 1.6 && b.maxZ - b.minZ < 1.6; // signs and posts barely hurt
      if (b.edge) { // the water's edge: a splash, no damage
        const v = this.bump(best.nx, best.nz, best.depth, 0);
        if (v > 8 && !(this.splashT > 0) && this.x < MOON.x0) { this.splashT = 1; this.edgeSplash = true; } // (the Moon's edge walls are dust, not water)
      } else this.bump(best.nx, best.nz, best.depth, b.soft ? 0.3 : small ? 0.2 : 1);
    }
    for (const s of smalls) {
      if (s.down > now) continue;
      if (Math.abs(this.x - s.x) > 5 || Math.abs(this.z - s.z) > 5) continue;
      const [c0, c1, c2, rc] = this.circles();
      const rr = rc + s.r;
      let best = null;
      for (const [px, pz] of [c0, c1, c2]) {
        const dx = px - s.x, dz = pz - s.z, d2 = dx * dx + dz * dz;
        if (d2 < rr * rr) { const d = Math.sqrt(d2) || 0.001; if (!best || rr - d > best.depth) best = { nx: dx / d, nz: dz / d, depth: rr - d, dx }; }
      }
      if (!best) continue;
      if ((this.tune.crusher && this.speed > 4) || (s.breakable && Math.abs(this.speed) > 2)) {
        s.down = now + 20000; // knocked over; pops back up in 20 s
        if (s.knock) s.knock(best.dx > 0 ? -1 : 1, this.vx || -best.nx, this.vz || -best.nz);
        else { s.obj.rotation.z = Math.PI / 2.2 * (best.dx > 0 ? -1 : 1); s.obj.position.y = s.rock ? 0.2 : 0.4; }
        if (s.breakable && !this.tune.crusher) { this.vx *= 0.85; this.vz *= 0.85; } // bump, slow a little, keep going
        continue;
      }
      this.bump(best.nx, best.nz, best.depth, 0.3);
    }
    if (climber) movers = []; // drives over traffic too
    for (const m of movers) {
      if (Math.abs(this.x - m.x) > 9 || Math.abs(this.z - m.z) > 9) continue;
      // traffic cars are long and narrow too
      const mhl = (m.r || 2) >= 2.4 ? 2.6 : 2.2, mhw = 0.95, moff = mhl - mhw, mfx = Math.sin(m.heading || 0), mfz = Math.cos(m.heading || 0);
      const mc = [[m.x + mfx * moff, m.z + mfz * moff], [m.x, m.z], [m.x - mfx * moff, m.z - mfz * moff]];
      const [c0, c1, c2, rc] = this.circles();
      const rr = rc + mhw;
      let best = null;
      for (const [px, pz] of [c0, c1, c2]) for (const [qx, qz] of mc) {
        const dx = px - qx, dz = pz - qz, d2 = dx * dx + dz * dz;
        if (d2 < rr * rr) { const d = Math.sqrt(d2) || 0.001; if (!best || rr - d > best.depth) best = { nx: dx / d, nz: dz / d, depth: rr - d }; }
      }
      if (best) this.bump(best.nx, best.nz, best.depth, 0.5, 1.15, 0.85);
    }
  }

  syncMesh(dt = 0, vF = 0) {
    if (!this.mesh || this.strapped) return; // (strapped to the rocket: it moves with the rocket, see moon.js)
    const g = this.mesh.group;
    if (this.boat && this.boatKind && this.boatKind !== 'ferry') { // your own boat: it takes the car's place while you're at sea
      const m = boatModel(this.boatKind);
      if (m) {
        if (m.parent !== this.scene) this.scene.add(m);
        if (this.ownBoat && this.ownBoat !== m) this.ownBoat.visible = false; // switched boats
        if (this.boatMesh) this.boatMesh.visible = false;
        const t = performance.now() / 1000, y = RV.water + Math.sin(t * 1.8) * 0.12;
        m.visible = true; m.position.set(this.x, y, this.z); m.rotation.order = 'YXZ';
        m.rotation.set(-(this.boatPitch || 0) + Math.sin(t * 1.3) * 0.02, this.heading, (this.boatRoll || 0) + Math.sin(t * 1.1) * 0.03);
        g.visible = false; this.ownBoat = m; this.y = y + 1; this.air = false; this.pitch = 0; this.mesh.flame.visible = false;
        return;
      }
    }
    if (this.ownBoat && (!this.boat || this.boatKind === 'ferry')) { this.ownBoat.visible = false; this.ownBoat = null; }
    g.visible = true;
    if (this.boat) { // the car rides on the boat's deck; the boat bobs on the waves
      if (!this.boatMesh) { this.boatMesh = buildBoatMesh(); this.scene.add(this.boatMesh); }
      const t = performance.now() / 1000, y = RV.water + 0.05 + Math.sin(t * 1.8) * 0.12;
      this.boatMesh.visible = true; this.boatMesh.position.set(this.x, y, this.z); this.boatMesh.rotation.order = 'YXZ';
      this.boatMesh.rotation.set(-(this.boatPitch || 0) + Math.sin(t * 1.3) * 0.02, this.heading, (this.boatRoll || 0) + Math.sin(t * 1.1) * 0.03);
      this.boatMesh.updateMatrixWorld();
      const seat = new THREE.Vector3(0, 0.65, -0.4).applyMatrix4(this.boatMesh.matrixWorld);
      g.position.copy(seat); g.rotation.order = 'YXZ'; g.rotation.copy(this.boatMesh.rotation);
      this.y = seat.y; this.air = false; this.pitch = 0;
      this.boatMesh.userData.flag.rotation.z = Math.sin(t * 6) * 0.2;
      for (const pr of this.boatMesh.userData.props || []) pr.rotation.z += (this.boatV || 0) * dt * 3; // propellers spin with speed
      this.mesh.flame.visible = false;
      return;
    }
    if (this.boatMesh) this.boatMesh.visible = false;
    if (this.scripted && this.loopY != null) { // on the loop: wheels on the track, roof towards the middle
      this.y = this.loopY; this.air = false;
      g.position.set(this.x, this.loopY, this.z); g.rotation.order = 'YXZ'; g.rotation.set(-this.loopPitch, this.heading, 0);
      for (const w of this.mesh.wheels || []) w.rotation.x += dt * 12;
      return;
    }
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    // riding up over a car (monster truck): ease up onto the roof and back down
    this.carLift = (this.carLift || 0) + ((this.carLiftTarget || 0) - (this.carLift || 0)) * Math.min(1, (dt || 0) * 9);
    if (this.carLift < 0.01) this.carLift = 0;
    const ground = heightAt(this.x, this.z) + this.carLift;
    const G = 18; // a bit stronger than real gravity: snappy, cartoon jumps
    let y = ground;
    if (!dt || this.y === undefined) { this.air = false; this.vy = 0; this.rampVy = 0; }
    else if (this.air) {
      this.prevGv = undefined; // (start the hill check fresh after landing)
      this.vy -= G * (this.x > MOON.x0 ? 0.7 : 1) * dt; y = this.y + this.vy * dt; this.airTime += dt; // a little floatier in the air on the Moon
      if (y <= ground) {
        const hitV = -this.vy; y = ground;
        if (hitV > 9 && !this.bounced) { this.vy = hitV * 0.2; this.bounced = true; y = ground + 0.01; }
        else { this.air = false; this.vy = 0; if (this.launchRamp) this.graceT = 2; this.landed = { t: this.airTime, v: hitV, spin: this.spinAcc || 0, flip: this.flip ? (this.flip.t >= 0.8 ? 'done' : 'wobble') : null, ramp: this.launchRamp || null, from: this.launchFrom }; this.flip = null; this.squash = Math.min(0.3, hitV * 0.025); }
      }
    } else if (this.rampVy > 2.5 && ground < this.y + this.rampVy * dt * 0.5) {
      // off the lip of a ramp: launch!
      this.air = true; this.vy = this.rampVy; this.airTime = 0; this.bounced = false; this.spinAcc = 0; this.flip = null;
      this.launchRamp = this.lastRamp || null;
      y = this.y + this.vy * dt; this.airPitch = this.pitch;
    }
    if (!this.air) {
      const rp = rampAt(this.x, this.z) || (this.x > MPARK.fx0 ? mparkLip(this.x, this.z) : null); // (and the Monster Truck Park's dirt jumps)
      // keep the climbing speed from the up-slope while crossing the lip, so a fast car still takes off
      if (rp) { const v = rp.gx * this.vx + rp.gz * this.vz; if (v > 0 || this.rampVy <= 0) this.rampVy = v; this.prevGv = undefined; }
      else if (dt && !this.air) {
        // hills and humps (the hill-climb mound, bridges, the Heights): how fast the ground is rising under the car.
        // Steep enough and fast enough, and when the slope stops at the crest the car keeps going up: air!
        const e = 0.06, gv = (heightAt(this.x + this.vx * e, this.z + this.vz * e) - heightAt(this.x - this.vx * e, this.z - this.vz * e)) / (2 * e);
        // Look a moment ahead: if the ground there falls away faster than (cartoon-strength) gravity could pull
        // the car down, it can't stay stuck to it: over a crest, or tipping fast onto a downhill (the slope down to
        // the beach, anywhere the road drops away), it takes off with the up/down speed it had.
        const prev = this.prevGv ?? gv, sp = Math.hypot(this.vx, this.vz), T = 0.22, DROP = 0.08;
        const ahead = heightAt(this.x + this.vx * T, this.z + this.vz * T), flight = ground - this.carLift + prev * T - 0.25 * G * T * T; // (measured from the road, not a car roof)
        // On the Moon the ground is bumpy everywhere, so it takes more: a real hill (the ground was rising), more
        // speed and a bigger drop-away, so you get air off the crater hills without hopping over every little bump.
        const moon = this.x > MOON.x0;
        if (moon ? (sp > 13 && prev > 0.5 && ahead < flight - 0.25) : (sp > 11 && ahead < flight - DROP)) {
          this.air = true; this.vy = prev; this.airTime = 0; this.bounced = false; this.spinAcc = 0; this.flip = null;
          this.launchRamp = null; this.airPitch = this.pitch || 0; this.hillAirs = (this.hillAirs || 0) + 1;
        }
        this.prevGv = gv; this.rampVy = 0;
      } else { this.rampVy = 0; this.prevGv = 0; }
      this.lastRamp = rp ? rp.ramp : null;
    }
    if (!this.air && dt && !deepSea(this.x, this.z)) this.lastLand = { x: this.x, z: this.z, h: this.heading };
    this.inSea = !this.air && deepSea(this.x, this.z);
    let roll = 0;
    if (this.air) {
      const hs = Math.hypot(this.vx, this.vz) || 1;
      this.airPitch += (Math.atan2(this.vy, hs) * 0.8 - this.airPitch) * Math.min(1, dt * 2.5);
      this.pitch = this.airPitch;
    } else {
      const hf = heightAt(this.x + fx * 1.7, this.z + fz * 1.7), hb = heightAt(this.x - fx * 1.7, this.z - fz * 1.7);
      const hr = heightAt(this.x + fz * 0.9, this.z - fx * 0.9), hl = heightAt(this.x - fz * 0.9, this.z + fx * 0.9);
      this.pitch = Math.atan2(hf - hb, 3.4);
      roll = Math.atan2(hr - hl, 1.8);
    }
    this.y = y;
    this.squash = Math.max(0, (this.squash || 0) - dt * 1.2);
    const liftT = surfaceLift(this.x, this.z); // sit on top of the painted road / sidewalk, not in it
    this.lift = this.lift === undefined || !dt ? liftT : this.lift + (liftT - this.lift) * Math.min(1, dt * 14);
    g.position.set(this.x, y + this.lift - this.squash * Math.sin(Math.min(1, this.squash * 8) * Math.PI) * 0.6, this.z);
    g.rotation.order = 'YXZ';
    let flipA = 0;
    if (this.flip) { this.flip.t += dt; const k = Math.min(1, this.flip.t / 0.8); flipA = Math.PI * 2 * k * k * (3 - 2 * k); }
    g.rotation.set(-this.pitch + flipA, this.heading, roll);
    if (flipA) { // turn around the middle of the car, not its wheels
      const c = 0.8, dy = c - c * Math.cos(flipA), dz = -c * Math.sin(flipA);
      g.position.x += fx * dz; g.position.z += fz * dz; g.position.y += dy;
    }
    // --- suspension: lean back when speeding up, dip forward when braking, roll outward in turns ---
    if (this.mesh.body && dt > 0) {
      const S = this.susp || (this.susp = { p: 0, pv: 0, r: 0, rv: 0, aL: 0, lastV: vF, lastH: this.heading });
      const accel = (vF - S.lastV) / dt; let dh = this.heading - S.lastH; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      S.lastV = vF; S.lastH = this.heading;
      S.aL += (Math.max(-40, Math.min(40, accel)) - S.aL) * Math.min(1, dt * 8);  // smooth the push of the engine / brakes
      const lat = this.air ? 0 : vF * (dh / dt);                                     // sideways push in a turn
      const tp = this.air ? 0 : Math.max(-0.055, Math.min(0.055, -S.aL * 0.0034));   // nose up when speeding up, down when braking (about 3 degrees)
      const tr = Math.max(-0.06, Math.min(0.06, lat * 0.0033));                      // body rolls to the outside of the turn
      const K = 95, C = 9.5; // spring stiffness and damping: a little bounce, then it settles
      S.pv += (K * (tp - S.p) - C * S.pv) * dt; S.p += S.pv * dt;
      S.rv += (K * (tr - S.r) - C * S.rv) * dt; S.r += S.rv * dt;
      this.mesh.body.rotation.set(S.p, 0, S.r);
    }
    for (const w of this.mesh.freeWheels || []) {
      w.spin.rotation.x += (vF / Math.max(0.2, w.r)) * dt;                          // roll at the speed the car is going
      if (w.front) w.steer.rotation.y += ((this.steer || 0) * 0.42 - w.steer.rotation.y) * Math.min(1, dt * 12);
    }
    for (const w of this.mesh.wheels) w.children[0].rotation.x += vF * dt * 1.6;
    for (const w of this.mesh.modelSpin || []) w.node.rotation[w.axis] += w.sign * vF * dt * 1.6;
    for (const w of this.mesh.modelSteer || []) w.node.rotation[w.axis] += (w.base + (this.steer || 0) * 0.45 - w.node.rotation[w.axis]) * Math.min(1, dt * 10);
    for (const w of this.mesh.frontWheels) w.rotation.y += ((this.steer || 0) * 0.45 - w.rotation.y) * Math.min(1, dt * 10);
    this.mesh.tailM.emissive.set(this.braking ? '#ff1a1a' : '#5a0000');
    this.boostFlame = Math.max(0, (this.boostFlame || 0) - dt);
    this.mesh.flame.visible = this.boosting || this.boostFlame > 0;
    if (this.neon) this.neon.material.color.setHSL((performance.now() / 4000) % 1, 1, 0.55);
    if (this.mesh.flame.visible) { const f = this.mesh.flame, k = 0.85 + Math.random() * 0.35; f.scale.set(0.9 + Math.random() * 0.2, 0.9 + Math.random() * 0.2, k * (this.boosting ? 1.15 : 1)); } // afterburner flicker
  }
}
