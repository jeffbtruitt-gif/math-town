// The car ferry speedboat: at a dock your car drives aboard; steer it across the sea to another dock.
import * as THREE from 'three';
import { terrainY, RIVER, pierAt, PIER } from './terrain.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CREDITS } from './models.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// Boats you can own. The ferry carries your car on its deck; the others swap in for the car while you're at sea.
export const BOATS = {
  ferry: { name: 'Car Ferry', icon: '⛵', price: 0, desc: 'The town speedboat. Your car rides along on the deck.', T: { max: 28, acc: 12, rev: 6, drag: 0.35, turn: 1.25 } },
  tow: { name: 'Tow Boat', icon: '🚤', price: 1200, unlockLevel: 2, desc: 'A rescue tow boat with twin motors: faster and turns sharper. Your car waits at the dock while you drive it.',
    T: { max: 34, acc: 15, rev: 7, drag: 0.33, turn: 1.45 }, file: 'models/boats/tow_boat.glb', y: -0.25,
    credit: { title: 'Tow Boat', author: 'BoatUS Foundation', url: 'https://sketchfab.com/3d-models/tow-boat-86939cf48b914951aa3c6ed2bc8bb446', license: 'CC BY 4.0' } },
  bowrider: { name: 'Bowrider', icon: '🛥️', price: 600, unlockLevel: 1, desc: 'A zippy little runabout that turns on a dime. Your car waits at the dock.',
    T: { max: 31, acc: 14, rev: 7, drag: 0.34, turn: 1.6 }, file: 'models/boats/bowrider.glb', len: 7, rotY: Math.PI / 2, bottom: -0.45,
    credit: { title: 'Boat power', author: 'Leafia dev.', url: 'https://sketchfab.com/3d-models/boat-power-56438f0f1f5042b0851610c6cbd78465', license: 'CC BY 4.0' } },
  racer: { name: 'Racing Powerboat', icon: '🏁', price: 2500, unlockLevel: 4, desc: 'A twin-hull race boat. The fastest thing on the water! Your car waits at the dock.',
    T: { max: 46, acc: 20, rev: 7, drag: 0.32, turn: 1.3 }, file: 'models/boats/racer.glb', len: 12, rotY: Math.PI, bottom: -0.35,
    credit: { title: 'Boat (logos painted out)', author: 'milamila', url: 'https://sketchfab.com/3d-models/boat-bd6166ae8e294bd4a7d4e46be7f80f5d', license: 'CC BY 4.0' } },
};
export const BOAT_ORDER = ['ferry', 'bowrider', 'tow', 'racer'];
for (const k of BOAT_ORDER) if (BOATS[k].credit) CREDITS.push({ car: k, ...BOATS[k].credit });
const boatModels = {}, boatLoading = {};
// Loads a boat model the first time it's needed; returns it once ready (null until then)
export function boatModel(kind) {
  const B = BOATS[kind]; if (!B || !B.file) return null;
  if (boatModels[kind]) return boatModels[kind];
  if (!boatLoading[kind]) {
    const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
    boatLoading[kind] = L.loadAsync(B.file).then((g) => {
      const root = new THREE.Group(), inner = new THREE.Group(); inner.add(g.scene); root.add(inner);
      if (B.len) { // fit to length, bow pointing +z, centred, keel at B.bottom
        inner.rotation.y = B.rotY || 0; inner.updateMatrixWorld(true);
        let bb = new THREE.Box3().setFromObject(inner); const sz = bb.getSize(new THREE.Vector3());
        inner.scale.setScalar(B.len / Math.max(sz.x, sz.z)); inner.updateMatrixWorld(true);
        bb = new THREE.Box3().setFromObject(inner); const c = bb.getCenter(new THREE.Vector3());
        inner.position.set(-c.x, (B.bottom || 0) - bb.min.y, -c.z);
      } else g.scene.position.y = B.y || 0;
      g.scene.traverse((o) => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true;
        for (const m of [].concat(o.material)) if (m.transparent) { m.transparent = false; m.alphaTest = 0; m.opacity = 1; m.depthWrite = true; } });
      boatModels[kind] = root; return root;
    }).catch((e) => { console.warn('boat model', kind, e.message); boatLoading[kind] = null; });
  }
  return null;
}

// A real-looking speedboat (front = +z): a V-hull that narrows to a raised, pointed bow, red bottom paint,
// a navy stripe and white sides, a teak deck the car parks on, chrome bow rails, a windshield,
// a swim platform and twin outboard motors whose propellers spin.
const HULL = [ // z, half-width, keel depth, sheer (top edge) height
  [-4.8, 2.15, 0.5, 0.78], [-3.4, 2.28, 0.55, 0.78], [-1.5, 2.32, 0.58, 0.8], [0.5, 2.32, 0.6, 0.82], [2.3, 2.24, 0.6, 0.88],
  [3.8, 2.0, 0.58, 0.98], [5.0, 1.6, 0.52, 1.1], [6.0, 1.05, 0.4, 1.22], [6.7, 0.5, 0.15, 1.32], [7.15, 0.04, -0.35, 1.4],
];
// one cross-section, from the keel up to the top edge (x >= 0 side)
function section([z, b, k, h]) {
  return [[0, -k], [b * 0.8, -k * 0.3], [b * 0.97, 0.02], [b, 0.18], [b * 1.01, 0.32], [b * 1.04, h]].map(([x, y]) => [x, y, z]);
}
// a skin between section points i0..i1 along the hull, both sides
function hullBand(i0, i1) {
  const pos = [];
  const secs = HULL.map(section);
  for (let s = 0; s < secs.length - 1; s++) for (let i = i0; i < i1; i++) for (const sx of [1, -1]) {
    const a = secs[s][i], b = secs[s][i + 1], c = secs[s + 1][i + 1], d = secs[s + 1][i];
    const P = (q) => [q[0] * sx, q[1], q[2]];
    const tri = sx > 0 ? [a, d, c, a, c, b] : [a, c, d, a, b, c];
    for (const q of tri) pos.push(...P(q));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}
function sheerCurve(sx, lift = 0, inset = 1) {
  return new THREE.CatmullRomCurve3(HULL.slice(0, -1).map(([z, b, , h]) => new THREE.Vector3(sx * b * 1.04 * inset, h + lift, z)).concat([new THREE.Vector3(0, HULL[HULL.length - 1][3] + lift, HULL[HULL.length - 1][0] - 0.05)]));
}
function nameTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const x = c.getContext('2d');
  x.font = 'bold italic 44px system-ui, sans-serif'; x.fillStyle = '#0d2a52'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('MATH TOWN FERRY', 256, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function outboard(mats) {
  const o = new THREE.Group();
  const cowl = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.55, 4, 10), mats.motor); cowl.scale.set(0.9, 1, 1.25); cowl.position.y = 1.35; o.add(cowl);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.12, 1.0), mats.chrome); cap.position.y = 1.0; o.add(cap); // the seam under the engine cover
  for (const sx of [-1, 1]) { const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.07, 0.9), mats.red); stripe.position.set(sx * 0.39, 1.25, 0); o.add(stripe); }
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.3, 0.42), mats.motor); leg.position.y = 0.3; o.add(leg);
  const gear = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.5, 3, 8).rotateX(Math.PI / 2), mats.motor); gear.position.set(0, -0.38, 0.05); o.add(gear);
  const skeg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.3), mats.motor); skeg.position.set(0, -0.6, -0.05); o.add(skeg);
  const prop = new THREE.Group(); prop.position.set(0, -0.38, -0.32);
  for (let i = 0; i < 3; i++) { const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.12), mats.chrome); blade.position.y = 0.17; const arm = new THREE.Group(); arm.rotation.z = (i / 3) * Math.PI * 2; blade.rotation.y = 0.5; arm.add(blade); prop.add(arm); }
  o.add(prop);
  o.userData.prop = prop;
  return o;
}

export function buildBoatMesh() {
  const g = new THREE.Group();
  const add = (geo, m, x = 0, y = 0, z = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; me.receiveShadow = true; g.add(me); return me; };
  const mats = {
    white: new THREE.MeshPhysicalMaterial({ color: '#f7f8fa', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1, side: THREE.DoubleSide }),
    navy: new THREE.MeshPhysicalMaterial({ color: '#12305e', roughness: 0.3, clearcoat: 1, side: THREE.DoubleSide }),
    bottom: new THREE.MeshStandardMaterial({ color: '#9c2a24', roughness: 0.7, side: THREE.DoubleSide }),
    teak: new THREE.MeshStandardMaterial({ color: '#b07d4f', roughness: 0.8, side: THREE.DoubleSide }),
    chrome: new THREE.MeshStandardMaterial({ color: '#e8ebef', roughness: 0.12, metalness: 1 }),
    motor: new THREE.MeshPhysicalMaterial({ color: '#202428', roughness: 0.35, clearcoat: 0.8 }),
    red: new THREE.MeshStandardMaterial({ color: '#e53935', roughness: 0.4 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#9fd3ff', roughness: 0.05, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
  };
  // hull skin: red bottom paint below the water, a navy stripe at the waterline, white sides above
  add(hullBand(0, 2), mats.bottom);
  add(hullBand(2, 4), mats.navy);
  add(hullBand(4, 5), mats.white);
  // the flat transom across the back
  {
    const s0 = section(HULL[0]), pts = [];
    for (let i = 0; i < s0.length - 1; i++) { const a = s0[i], b = s0[i + 1]; pts.push(a[0], a[1], a[2], -b[0], b[1], b[2], b[0], b[1], b[2], a[0], a[1], a[2], -a[0], a[1], a[2], -b[0], b[1], b[2]); }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); tg.computeVertexNormals();
    add(tg, mats.white);
  }
  // teak deck where the car parks, from the transom to the windshield
  {
    const sh = new THREE.Shape(), side = HULL.filter(([z]) => z <= 4.1);
    sh.moveTo(-side[0][1] * 0.98, side[0][0]);
    for (const [z, b] of side) sh.lineTo(b * 0.98, z);
    for (const [z, b] of [...side].reverse()) sh.lineTo(-b * 0.98, z);
    const dg = new THREE.ShapeGeometry(sh); dg.rotateX(Math.PI / 2); // shape y -> +z
    add(dg, mats.teak, 0, 0.62, 0);
    // planks
    for (let x = -1.8; x <= 1.81; x += 0.45) add(new THREE.BoxGeometry(0.03, 0.01, 8.6), new THREE.MeshStandardMaterial({ color: '#6d4c33' }), x, 0.63, -0.5);
  }
  // raised white foredeck in front of the windshield, rising with the bow
  {
    const pos = [], fore = HULL.filter(([z]) => z >= 3.8);
    for (let i = 0; i < fore.length - 1; i++) {
      const [z0, b0, , h0] = fore[i], [z1, b1, , h1] = fore[i + 1];
      pos.push(-b0 * 1.03, h0, z0, b0 * 1.03, h0, z0, b1 * 1.03, h1, z1, -b0 * 1.03, h0, z0, b1 * 1.03, h1, z1, -b1 * 1.03, h1, z1);
    }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.computeVertexNormals();
    add(fg, mats.white);
    // a step down from the foredeck to the teak deck
    add(new THREE.BoxGeometry(4.0, HULL[5][3] - 0.62, 0.1), mats.white, 0, (HULL[5][3] + 0.62) / 2, 3.85);
  }
  // gunwale caps and a chrome rub rail along both sides
  for (const sx of [-1, 1]) {
    add(new THREE.TubeGeometry(sheerCurve(sx), 40, 0.09, 6), mats.white);
    add(new THREE.TubeGeometry(sheerCurve(sx, -0.12, 1.012), 40, 0.04, 5), mats.chrome);
  }
  // chrome bow rail (the pulpit) on posts
  {
    const curve = (sx) => new THREE.CatmullRomCurve3(HULL.filter(([z]) => z >= 3.8).map(([z, b, , h]) => new THREE.Vector3(sx * Math.max(0.1, b * 0.9), h + 0.55, Math.min(z, 6.9))));
    for (const sx of [-1, 1]) {
      add(new THREE.TubeGeometry(curve(sx), 24, 0.035, 6), mats.chrome);
      for (const [z, b, , h] of HULL.filter(([z]) => z >= 3.8 && z < 7)) add(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 5), mats.chrome, sx * Math.max(0.1, b * 0.9), h + 0.27, z);
    }
  }
  // a wrap-around windshield with a chrome frame
  {
    const panes = [[0, 2.0, 0], [-1.45, 1.0, 0.55], [1.45, 1.0, -0.55]];
    for (const [x, w, ry] of panes) {
      const z = 4.05 - Math.abs(x) * 0.28;
      const pane = add(new THREE.PlaneGeometry(w, 0.75), mats.glass, x, HULL[5][3] + 0.42, z); pane.rotation.set(-0.35, ry, 0, 'YXZ'); pane.castShadow = false;
      const top = add(new THREE.BoxGeometry(w, 0.05, 0.05), mats.chrome, x, HULL[5][3] + 0.78, z - 0.12); top.rotation.set(0, ry, 0);
    }
  }
  // the boat's name on both sides of the bow
  {
    const nm = new THREE.MeshBasicMaterial({ map: nameTexture(), transparent: true, depthWrite: false });
    for (const sx of [-1, 1]) { const p = add(new THREE.PlaneGeometry(3.2, 0.4), nm, sx * 2.37, 0.58, 1.2); p.rotation.y = sx * Math.PI / 2; p.castShadow = false; }
  }
  // red/green running lights at the bow, cleats, swim platform with a ladder
  add(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshStandardMaterial({ color: '#ff1744', emissive: '#d50000', emissiveIntensity: 1.5 }), -1.08, 1.27, 5.95);
  add(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshStandardMaterial({ color: '#00e676', emissive: '#00c853', emissiveIntensity: 1.5 }), 1.08, 1.27, 5.95);
  for (const [x, z] of [[-1.9, -4.2], [1.9, -4.2], [-1.6, 4.6], [1.6, 4.6]]) add(new THREE.BoxGeometry(0.1, 0.08, 0.36), mats.chrome, x, (z > 0 ? 1.08 : 0.86), z);
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.95, 0.12, 0.75), mats.teak, sx * 1.6, 0.32, -5.2); // swim platforms either side of the motors
  for (const x of [1.4, 1.8]) add(new THREE.BoxGeometry(0.04, 0.7, 0.04), mats.chrome, x, 0.0, -5.55); // a little ladder
  // twin outboard motors on the transom
  const props = [];
  for (const x of [-0.75, 0.75]) { const o = outboard(mats); o.position.set(x, 0.0, -5.05); o.rotation.x = -0.08; o.traverse((m) => { if (m.isMesh) m.castShadow = true; }); g.add(o); props.push(o.userData.prop); }
  g.userData.props = props;
  // a flag on a staff at the stern
  add(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6), mats.chrome, -1.7, 1.85, -4.55);
  const flag = add(new THREE.PlaneGeometry(1.0, 0.6), mats.red.clone(), -1.2, 2.7, -4.55); flag.material.side = THREE.DoubleSide; flag.rotation.y = Math.PI / 2;
  g.userData.flag = flag;
  return g;
}

export class Wake {
  // White water behind the boat: churned foam straight behind, and two arms of a V that spread out sideways and
  // fade over a few seconds, like a real boat's wake.
  constructor(scene) {
    const N = 700; this.N = N; this.p = new Float32Array(N * 3); this.c = new Float32Array(N * 3); this.v = new Float32Array(N * 2); this.life = new Float32Array(N); this.k = 0;
    for (let i = 0; i < N; i++) this.p[i * 3 + 1] = -99;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.9, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.pts.frustumCulled = false; scene.add(this.pts);
  }
  update(dt, car) {
    const LIFE = 3.6;
    if ((car.boat || car.wading) && Math.abs(car.forwardSpeed || 0) > 3) { // (a car wading through the shallows leaves a wake too)
      const sp = Math.abs(car.forwardSpeed), fx = Math.sin(car.heading), fz = Math.cos(car.heading);
      // spread this frame's foam along the whole stretch travelled since last frame, so a slow frame leaves no gaps
      const lx = this.lx ?? car.x, lz = this.lz ?? car.z, moved = Math.hypot(car.x - lx, car.z - lz);
      const n = Math.min(120, Math.max(Math.ceil(dt * (60 + sp * 6)), Math.ceil((moved < 12 ? moved : 0) * 7)));
      for (let j = 0; j < n; j++) {
        const t = moved < 12 ? (j + Math.random()) / n : 1, bx = lx + (car.x - lx) * t, bz = lz + (car.z - lz) * t;
        const i = this.k; this.k = (this.k + 1) % this.N;
        const arm = Math.random() < 0.65 ? (Math.random() < 0.5 ? -1 : 1) : 0; // the two arms of the V, or the churn in the middle
        const sd = arm ? arm * (1.1 + Math.random() * 0.4) : (Math.random() - 0.5) * 1.6;
        this.p.set([bx - fx * 4.6 + fz * sd, RIVER.water + 0.12, bz - fz * 4.6 - fx * sd], i * 3);
        const out = arm * (0.25 + sp * 0.11); this.v[i * 2] = fz * out; this.v[i * 2 + 1] = -fx * out; // spreads sideways
        this.life[i] = (arm ? LIFE : LIFE * 0.6) - (1 - t) * dt; // the older ones along the stretch are a little older
      }
      // the bow wave: short-lived white water peeling off both sides of the front
      for (let j = 0, m = Math.ceil(dt * sp * 4); j < m; j++) {
        const i = this.k, side = Math.random() < 0.5 ? -1 : 1; this.k = (this.k + 1) % this.N;
        this.p.set([car.x + fx * 1.6 + fz * side * 0.95, RIVER.water + 0.14, car.z + fz * 1.6 - fx * side * 0.95], i * 3);
        const out = side * (1.5 + sp * 0.12); this.v[i * 2] = fz * out - fx * sp * 0.3; this.v[i * 2 + 1] = -fx * out - fz * sp * 0.3;
        this.life[i] = 0.7 + Math.random() * 0.4;
      }
      this.lx = car.x; this.lz = car.z;
    } else { this.lx = this.lz = undefined; }
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.p[i * 3 + 1] = -99; continue; }
      this.p[i * 3] += this.v[i * 2] * dt; this.p[i * 3 + 2] += this.v[i * 2 + 1] * dt;
      const b = Math.min(1, this.life[i] / LIFE * 1.3) * 0.85; this.c[i * 3] = this.c[i * 3 + 1] = this.c[i * 3 + 2] = b;
    }
    this.pts.geometry.attributes.position.needsUpdate = true; this.pts.geometry.attributes.color.needsUpdate = true;
  }
}

// Boat physics (called from Car.update while car.boat is set)
export function boatUpdate(car, dt, input) {
  const T = (BOATS[car.boatKind] || BOATS.ferry).T;
  let v = car.boatV || 0;
  if (input.up) v += T.acc * dt; else if (input.down) v -= (v > 0 ? T.acc * 1.4 : T.rev) * dt;
  if (input.boost && car.nitroFuel > 0 && v > 5) { v += T.acc * 0.8 * dt; car.boosting = true; } else car.boosting = false;
  v -= v * T.drag * dt; v = Math.max(-8, Math.min(T.max * (car.boosting ? 1.35 : 1), v));
  const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  car.heading += steer * T.turn * dt * Math.min(1, Math.abs(v) / 6) * Math.sign(v || 1);
  const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
  const nx = car.x + fx * v * dt, nz = car.z + fz * v * dt;
  // stay in deep enough water (the front of the boat checks ahead too)
  const ok = (x, z) => terrainY(x, z) < -1.4 && Math.abs(x) < 680 && Math.abs(z) < 680 && !(x > PIER.x0 && pierAt(x, z) !== null);
  let hit = 0;
  if (ok(nx, nz) && ok(nx + fx * 5 * Math.sign(v || 1), nz + fz * 5 * Math.sign(v || 1))) { car.x = nx; car.z = nz; }
  else { hit = Math.abs(v); v = -v * 0.25; }
  car.boatV = v; car.vx = fx * v; car.vz = fz * v; car.steer = steer;
  car.boatRoll = (car.boatRoll || 0) + ((-steer * Math.min(1, Math.abs(v) / 15) * 0.12) - (car.boatRoll || 0)) * Math.min(1, dt * 3);
  car.boatPitch = (car.boatPitch || 0) + ((Math.min(0.12, Math.max(0, v) * 0.004) + (input.up ? 0.03 : 0)) - (car.boatPitch || 0)) * Math.min(1, dt * 2);
  return { onRoad: true, hit: hit > 6 ? 0.1 : 0 };
}
