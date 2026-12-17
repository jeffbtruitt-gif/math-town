// Monster Truck Park: land east of town, across a causeway at the end of the z = -150 street.
// A winding dirt circuit (left and right bends, start and finish at the arch by the gate) packed with jumps, bumps,
// logs, mud holes and rows of old cars to drive over. The layout itself is worked out in mpark.js.
// The gate only opens for a monster truck or an SUV, and only after two right answers. That buys 5 minutes on the
// course; when the time runs out, two more right answers buy another 5.
import * as THREE from 'three';
import { MPARK, MP_FEATURES, MP_START, MP_CARS, TRACK, trackAt, trackPoint, dirtY, featureY, inMpark } from './mpark.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbrMat, normalOnly } from './textures.js';
import { labelSprite } from './world.js';
import { makePortal } from './portal.js';
import { CARS } from './data.js';
import { nextProblem, checkAnswer, answerText } from './math/generator.js';
import { tagActivity } from './activity.js';
import * as UI from './ui.js';

// Monster trucks and SUVs: the cars allowed on the course
export const MPARK_CARS = ['monster', 'yukon', 'humvee', 'velar', 'wrangler'];
const QUESTIONS = 2;
const P = MPARK, GATE = { x: P.fx0, z: P.gateZ }, PAD = { x: P.fx0 - 9, z: P.gateZ, r: 5 };
const STAY = 300; // seconds on the course for each set of right answers
const FLAG = { hop: '#43a047', small: '#43a047', medium: '#fdd835', tabletop: '#fb8c00', big: '#e53935', bumps: '#1e88e5', minibumps: '#1e88e5' };
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class DirtPark {
  constructor({ scene, game, car, colliders, sfx, smalls = [] }) {
    Object.assign(this, { scene, game, car, colliders, sfx, smalls });
    this.open = false; this.arm = 0; this.left = STAY; this.inside = false; this.lap = null;
    const g = this.group = new THREE.Group(); scene.add(g);
    this.buildRoad(); this.buildCourse(); this.buildCars(); this.buildFence(); this.buildGate(); this.buildFlags(); this.buildTurnSigns(); this.buildHud();
  }

  // ---------- the causeway road ----------
  buildRoad() {
    const R = P.road, len = R.x1 - R.x0;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(len, R.half * 2), new THREE.MeshStandardMaterial({ color: '#3d4046', roughness: 0.92, normalMap: normalOnly('asphalt_02', len / 6, 2.3) }));
    road.rotation.x = -Math.PI / 2; road.position.set((R.x0 + R.x1) / 2, 0.045, R.z); road.receiveShadow = true; this.group.add(road);
    const line = new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.7 }), yel = new THREE.MeshStandardMaterial({ color: '#ffca28', roughness: 0.7 });
    for (const sd of [-1, 1]) { const e = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.25), line); e.rotation.x = -Math.PI / 2; e.position.set((R.x0 + R.x1) / 2, 0.05, R.z + sd * (R.half - 0.5)); this.group.add(e); }
    for (let x = R.x0 + 2; x < R.x1 - 2; x += 6) { const d = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.25), yel); d.rotation.x = -Math.PI / 2; d.position.set(x + 1.5, 0.05, R.z); this.group.add(d); }
    // a big sign where the causeway leaves town. Its arrow turns to point the right way for you (see update)
    this.wayIn = {};
    for (const [k, text] of [['left', '⬅ 🛻 Monster Truck Park'], ['right', '🛻 Monster Truck Park ➡'], ['ahead', '⬆ 🛻 Monster Truck Park ⬆']]) {
      const s = labelSprite(text, '#fff3e0', '#4e342e', 1.0); s.position.set(R.x0 + 10, 7, R.z + R.half + 3); s.visible = k === 'ahead'; this.group.add(s); this.wayIn[k] = s;
    }
  }

  // ---------- the dirt (a long ribbon, built from the same height function the cars drive on) ----------
  buildCourse() {
    const L = TRACK.L, rows = Math.round(L / 0.75), W = P.W + P.berm, cols = 18, pos = [], uv = [], col = [], idx = [];
    for (let i = 0; i <= rows; i++) {
      const s = (i / rows) * L;
      for (let j = 0; j <= cols; j++) {
        const v = (j / cols * 2 - 1) * W, p = trackPoint(s, v), a = Math.abs(v);
        pos.push(p.x, dirtY(s, v) + 0.05, p.z); uv.push(p.x / 7, p.z / 7);
        const k = a > W - 0.5 ? 0.62 : a > P.W ? 0.82 : 0.94 + 0.06 * Math.sin(s * 0.21 + v) - (Math.abs(a - 1.6) < 0.8 ? 0.12 : 0); // darker banks and wheel ruts
        col.push(k, k * (a > W - 0.5 ? 1.12 : 1), k);
        if (i < rows && j < cols) { const q = i * (cols + 1) + j; idx.push(q, q + cols + 1, q + 1, q + 1, q + cols + 1, q + cols + 2); }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const dirtM = pbrMat('rocky_trail', 1, 1, { color: '#c8956a', normalScale: 1.1, vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const per = 80; // in pieces, so only the part you can see is drawn
    for (let r = 0; r < rows; r += per) {
      const n = Math.min(per, rows - r), g = new THREE.BufferGeometry(); for (const k of ['position', 'uv', 'color', 'normal']) g.setAttribute(k, geo.attributes[k]);
      g.setIndex(idx.slice(r * cols * 6, (r + n) * cols * 6));
      const m = trackPoint((r + n / 2) / rows * L); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(m.x, 1, m.z), n * 0.75 / 2 + W + 4); g.boundingBox = new THREE.Box3().setFromCenterAndSize(g.boundingSphere.center, new THREE.Vector3(1, 1, 1).multiplyScalar(g.boundingSphere.radius * 2));
      const d = new THREE.Mesh(g, dirtM); d.receiveShadow = true; d.castShadow = true; this.group.add(d);
    }
    // dirt from the gate in to the start line
    const ax1 = 303 - P.W, apron = new THREE.Mesh(new THREE.PlaneGeometry(ax1 - P.fx0 + 14, P.gateHalf * 2 + 4), pbrMat('rocky_trail', 6, 2.5, { color: '#c8956a' }));
    apron.rotation.x = -Math.PI / 2; apron.position.set((P.fx0 - 14 + ax1) / 2, 0.035, P.gateZ); apron.receiveShadow = true; this.group.add(apron);
    // a strip lying on the track: mud holes and the start line
    const strip = (s0, len, half, mat, lift) => {
      const n = Math.ceil(len), p = [], u = [], ix = [];
      for (let i = 0; i <= n; i++) for (let j = 0; j <= 6; j++) { const s = s0 + len * i / n, v = (j / 3 - 1) * half, q = trackPoint(s, v); p.push(q.x, dirtY(s, v) + lift, q.z); u.push(j / 6, i / n); if (i < n && j < 6) { const a = i * 7 + j; ix.push(a, a + 7, a + 1, a + 1, a + 7, a + 8); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; this.group.add(m);
    };
    const off = { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };
    const mc = document.createElement('canvas'); mc.width = mc.height = 128; const mx = mc.getContext('2d'); let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 46; i++) { const r = 12 + rnd() * 16, x = 28 + rnd() * 72, y = 28 + rnd() * 72, g = mx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, '#3a2414'); g.addColorStop(0.75, '#3a2414'); g.addColorStop(1, 'rgba(58,36,20,0)'); mx.fillStyle = g; mx.beginPath(); mx.arc(x, y, r, 0, 7); mx.fill(); }
    const mt = new THREE.CanvasTexture(mc); mt.colorSpace = THREE.SRGBColorSpace;
    const mudM = new THREE.MeshStandardMaterial({ map: mt, transparent: true, roughness: 0.12, metalness: 0.1, depthWrite: false, ...off });
    const logs = [];
    for (const f of MP_FEATURES) {
      if (f.kind === 'mud') strip(f.s0, f.len, P.W - 0.5, mudM, 0.09);
      if (f.kind === 'logs') for (let k = 0; k < f.count; k++) logs.push(trackPoint(f.s0 + 1.5 + k * f.gap));
    }
    const len = P.W * 2 - 1.6, wood = new THREE.CylinderGeometry(0.5, 0.5, len, 12).rotateZ(Math.PI / 2);
    const lm = new THREE.InstancedMesh(wood, [new THREE.MeshStandardMaterial({ color: '#6b4a2f', roughness: 0.95 }), new THREE.MeshStandardMaterial({ color: '#d7b98a', roughness: 0.9 }), new THREE.MeshStandardMaterial({ color: '#d7b98a', roughness: 0.9 })], logs.length);
    logs.forEach((q, i) => lm.setMatrixAt(i, new THREE.Matrix4().makeRotationY(q.h).setPosition(q.x, 0.06, q.z))); lm.castShadow = lm.receiveShadow = true; this.group.add(lm);
    // the start line and its arch
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#fff' : '#151515'; x.fillRect(i * 16, j * 16, 16, 16); }
    const ck = new THREE.CanvasTexture(c); ck.colorSpace = THREE.SRGBColorSpace; strip(MP_START - 1.5, 3, P.W, new THREE.MeshStandardMaterial({ map: ck, roughness: 0.8, ...off }), 0.08);
    const b = document.createElement('canvas'); b.width = 1024; b.height = 128; const y = b.getContext('2d');
    y.fillStyle = '#d84315'; y.fillRect(0, 0, 1024, 128); y.drawImage(c, 0, 0, 256, 64, 0, 0, 130, 128); y.drawImage(c, 0, 0, 256, 64, 894, 0, 130, 128);
    y.fillStyle = '#fff'; y.font = 'bold 74px system-ui, sans-serif'; y.textAlign = 'center'; y.textBaseline = 'middle'; y.fillText('START · FINISH', 512, 68);
    const bt = new THREE.CanvasTexture(b); bt.colorSpace = THREE.SRGBColorSpace;
    const q = trackPoint(MP_START), arch = new THREE.Group(), wide = P.W * 2 + 5, postM = new THREE.MeshStandardMaterial({ color: '#37474f', roughness: 0.5, metalness: 0.4 });
    arch.position.set(q.x, 0, q.z); arch.rotation.y = q.h; this.group.add(arch);
    for (const sd2 of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 8, 0.8), postM); post.position.set(sd2 * wide / 2, 4, 0); post.castShadow = true; arch.add(post);
      const at = trackPoint(MP_START, sd2 * wide / 2); this.colliders.push({ minX: at.x - 0.5, maxX: at.x + 0.5, minZ: at.z - 0.5, maxZ: at.z + 0.5, soft: true });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(wide, wide / 8), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.6 })); face.position.set(0, 7.6, sd2 * 0.42); if (sd2 < 0) face.rotation.y = Math.PI; arch.add(face);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(wide + 0.8, wide / 8, 0.8), postM); beam.position.y = 7.6; beam.castShadow = true; arch.add(beam);
    const sign = labelSprite('🛻 Monster Truck Park', '#fff3e0', '#4e342e', 1.2); sign.position.set(q.x, 14, q.z); this.group.add(sign);
  }

  // ---------- old cars parked across the track: they squash when a truck rolls over them, then pop back up ----------
  buildCars() {
    const N = MP_CARS.length, body = new THREE.Shape([[-2.1, 0.38], [-2.15, 0.82], [-1.5, 0.95], [1.0, 0.95], [2.1, 0.78], [2.15, 0.38]].map(([a, b]) => new THREE.Vector2(a, b)));
    const cabin = new THREE.Shape([[-1.75, 0.9], [-1.25, 1.42], [0.35, 1.42], [1.05, 0.9]].map(([a, b]) => new THREE.Vector2(a, b)));
    const ext = (sh, w, bev) => new THREE.ExtrudeGeometry(sh, { depth: w - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2 }).translate(0, 0, -w / 2 + bev).rotateY(-Math.PI / 2);
    const wheels = []; for (const z of [-1.35, 1.35]) for (const sx of [-0.82, 0.82]) wheels.push(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14).rotateZ(Math.PI / 2).translate(sx, 0.36, z));
    const roof = new THREE.BoxGeometry(1.36, 0.07, 1.5).translate(0, 1.47, -0.45);
    const paint = new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.2 }), glass = new THREE.MeshStandardMaterial({ color: '#26323a', roughness: 0.25, metalness: 0.4 }), tyre = new THREE.MeshStandardMaterial({ color: '#1c1c1c', roughness: 0.95 }), lampM = new THREE.MeshStandardMaterial({ color: '#f5f0d8', roughness: 0.3 });
    const lamps = [-0.6, 0.6].map((sx) => new THREE.BoxGeometry(0.34, 0.16, 0.08).translate(sx, 0.68, 2.2));
    const join = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)), false);
    this.carMeshes = [[join([ext(body, 1.76, 0.06), roof]), paint], [ext(cabin, 1.42, 0.05), glass], [join(wheels), tyre], [join(lamps), lampM]].map(([g, m]) => { const im = new THREE.InstancedMesh(g, m, N); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; this.group.add(im); return im; });
    const cols = ['#b5533c', '#4f7f9b', '#c9a23b', '#6d8f5a', '#a9a9a0', '#7a5c86', '#c77b3a', '#54707a'], C = new THREE.Color();
    MP_CARS.forEach((k, i) => { this.carMeshes[0].setColorAt(i, C.set(cols[(i * 5 + (i >> 3)) % cols.length])); this.writeCar(i); });
  }
  writeCar(i) {
    const k = MP_CARS[i], m = new THREE.Matrix4().makeRotationY(k.h).scale(new THREE.Vector3(1 + k.squash * 0.08, 1 - k.squash * 0.4, 1 + k.squash * 0.03)).setPosition(k.x, 0.03, k.z);
    for (const im of this.carMeshes) { im.setMatrixAt(i, m); im.instanceMatrix.needsUpdate = true; }
  }

  // ---------- the fence: posts and two rails all the way round, with a gap for the gate ----------
  buildFence() {
    const H = 1.6, post = new THREE.CylinderGeometry(0.14, 0.16, H + 0.4, 6), woodM = new THREE.MeshStandardMaterial({ color: '#7b5a3c', roughness: 0.95 });
    const railM = new THREE.MeshStandardMaterial({ color: '#d84315', roughness: 0.7 });
    const runs = []; // [x0, z0, x1, z1]
    const g0 = P.gateZ - P.gateHalf, g1 = P.gateZ + P.gateHalf;
    const [A, B] = P.rects; // the west part by the gate and the east part: one fence round both (in two pieces each side of the gate)
    const path = [[A.x0, g1], [A.x0, A.z1], [B.x1, B.z1], [B.x1, B.z0], [B.x0, B.z0], [B.x0, A.z0], [A.x0, A.z0], [A.x0, g0]];
    for (let i = 0; i + 1 < path.length; i++) runs.push([...path[i], ...path[i + 1]]);
    const spots = [];
    for (const [x0, z0, x1, z1] of runs) {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 3));
      for (let k = 0; k <= n; k++) spots.push([x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n]);
      for (const y of [0.7, 1.35]) {
        const r = new THREE.Mesh(new THREE.BoxGeometry(x0 === x1 ? 0.12 : len, 0.22, x0 === x1 ? len : 0.12), railM);
        r.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); r.castShadow = true; this.group.add(r);
      }
      // solid all the way up (no flying over the fence, in or out)
      this.colliders.push({ minX: Math.min(x0, x1) - 0.35, maxX: Math.max(x0, x1) + 0.35, minZ: Math.min(z0, z1) - 0.35, maxZ: Math.max(z0, z1) + 0.35, fence: true, soft: true });
    }
    const posts = new THREE.InstancedMesh(post, woodM, spots.length), m = new THREE.Matrix4();
    spots.forEach(([x, z], i) => { m.makeTranslation(x, (H + 0.4) / 2, z); posts.setMatrixAt(i, m); });
    posts.castShadow = true; this.group.add(posts);
  }

  // ---------- the gate: a striped arm that swings up ----------
  buildGate() {
    const g0 = P.gateZ - P.gateHalf, g1 = P.gateZ + P.gateHalf, postM = new THREE.MeshStandardMaterial({ color: '#455a64', roughness: 0.6 });
    for (const z of [g0, g1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.4, 0.6), postM); p.position.set(GATE.x, 1.2, z); p.castShadow = true; this.group.add(p); }
    // the arm, hinged at the south post, striped red and white
    const c = document.createElement('canvas'); c.width = 256; c.height = 16; const x = c.getContext('2d');
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#e53935'; x.fillRect(i * 32, 0, 32, 16); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const len = P.gateHalf * 2 - 0.4, stripe = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 });
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, len), [stripe, stripe, stripe, stripe, postM, postM]);
    arm.position.z = len / 2; arm.castShadow = true;
    const hinge = this.hinge = new THREE.Group(); hinge.position.set(GATE.x, 1.6, g0 + 0.2); hinge.add(arm); this.group.add(hinge);
    // the gate's collider: switched off (off: true) while the gate is open
    this.gateBox = { minX: GATE.x - 0.6, maxX: GATE.x + 0.6, minZ: g0, maxZ: g1, fence: true, soft: true };
    this.colliders.push(this.gateBox);
    // the glowing ring you stop in to ask for the gate
    this.portal = makePortal('#ff7043', PAD.r, PAD.x, 0, PAD.z); this.group.add(this.portal);
    const s = labelSprite('🚧 Monster trucks & SUVs only', '#fff3e0', '#bf360c', 0.75); s.position.set(PAD.x, 6.5, PAD.z); this.group.add(s);
  }

  // ---------- flags on the jumps: green small, yellow medium, orange tabletop, red BIG, blue bumps ----------
  buildFlags() {
    const spots = []; for (const f of MP_FEATURES) if (FLAG[f.size]) for (const sd of [-1, 1]) spots.push({ ...trackPoint(f.s0 + (f.L || 1), sd * (P.W + 2)), col: FLAG[f.size], big: f.size === 'big' ? 1.5 : 1 });
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6).translate(0, 1.3, 0), new THREE.MeshStandardMaterial({ color: '#eeeeee', roughness: 0.5 }), spots.length);
    const flags = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 0.55).translate(0.45, 2.3, 0), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), spots.length), C = new THREE.Color();
    spots.forEach((p, i) => { const m = new THREE.Matrix4().makeRotationY(p.h).scale(new THREE.Vector3(p.big, p.big, p.big)).setPosition(p.x, 0.75, p.z); poles.setMatrixAt(i, m); flags.setMatrixAt(i, m); flags.setColorAt(i, C.set(p.col)); });
    this.group.add(poles, flags);
    for (const f of MP_FEATURES) if (f.size === 'big') { const p = trackPoint(f.s0 + f.L), t = labelSprite('🔥 BIG JUMP', '#ffebee', '#b71c1c', 0.65); t.position.set(p.x, 10, p.z); t.material.depthTest = true; this.group.add(t); }
  }

  // ---------- arrow boards round the outside of the bends (knock one over and it stands back up) ----------
  buildTurnSigns() {
    const list = { '1': [], '-1': [] };
    for (let i = 0; i < TRACK.N; i += 9) { const p = TRACK.pts[i]; if (Math.abs(p.k) < 1 / 33) continue; const sd = Math.sign(p.k); list[sd].push(trackPoint(p.s, -sd * (P.W + P.berm + 1.6))); }
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#ffd600'; x.fillRect(0, 0, 256, 128);
    x.fillStyle = '#151515'; for (let i = 0; i < 3; i++) { const a = 24 + i * 74; x.beginPath(); x.moveTo(a + 46, 14); x.lineTo(a + 72, 14); x.lineTo(a + 26, 64); x.lineTo(a + 72, 114); x.lineTo(a + 46, 114); x.lineTo(a, 64); x.fill(); } // ◀◀◀
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const postM = new THREE.MeshStandardMaterial({ color: '#8d6e63', roughness: 0.9 }), faceM = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, side: THREE.DoubleSide });
    for (const dir of [1, -1]) {
      const spots = list[dir]; if (!spots.length) continue;
      const face = new THREE.PlaneGeometry(2.8, 1.4); if (dir < 0) { const u = face.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, 1 - u.getX(i)); }
      face.rotateY(Math.PI).translate(0, 1.7, -0.08); // faces the trucks coming round
      const posts = mergeGeometries([-1, 1].map((sx) => new THREE.BoxGeometry(0.14, 2.4, 0.14).translate(sx, 1.2, 0)), false);
      const ims = [new THREE.InstancedMesh(face, faceM, spots.length), new THREE.InstancedMesh(posts, postM, spots.length)];
      ims.forEach((im) => { im.castShadow = true; this.group.add(im); });
      spots.forEach((p, i) => {
        const set = (tilt) => { const m = new THREE.Matrix4().makeRotationY(p.h).multiply(new THREE.Matrix4().makeRotationX(tilt)).setPosition(p.x, 0, p.z); for (const im of ims) { im.setMatrixAt(i, m); im.instanceMatrix.needsUpdate = true; } };
        set(0);
        this.smalls.push({ x: p.x, z: p.z, r: 0.5, obj: null, down: 0, breakable: true, knock: () => set(1.4), restore: () => set(0) });
      });
    }
  }

  // ---------- the clock and lap panel ----------
  buildHud() {
    const el = this.hud = document.createElement('div'); el.id = 'parkHud';
    el.innerHTML = '<div><span class="ph-k">⏱️ Math in</span> <b id="phLeft"></b></div><div><span class="ph-k">🏁 Lap</span> <b id="phLap"></b></div><div><span class="ph-k">🏆 Best</span> <b id="phBest"></b></div>';
    document.body.appendChild(el);
  }
  showHud() {
    const S = this.game.save.mpark || {}, set = (id, t) => { const e = this.hud.querySelector(id); if (e.textContent !== t) e.textContent = t; };
    set('#phLeft', clock(Math.max(0, Math.ceil(this.left)))); set('#phLap', this.lap ? clock(this.lap.t) : '–'); set('#phBest', S.best ? clock(S.best) : '–');
    this.hud.classList.toggle('low', this.left < 30);
  }

  // ---------- the gate rules ----------
  carOk() { return MPARK_CARS.includes(this.car.key); }
  nearPad() { return Math.hypot(this.car.x - PAD.x, this.car.z - PAD.z) < PAD.r + 1.5 && !this.car.boat; }
  setOpen(on) {
    if (on === this.open) return;
    this.open = on;
    this.gateBox.off = on; // (the game drives on copies of the collider list, so the gate box stays in it and is switched off)
  }
  promptHTML() {
    if (!this.nearPad() || this.open) return null;
    return this.carOk() ? '🛻 <b>Monster Truck Park</b>: press <kbd>E</kbd> or tap here to open the gate (2 questions)'
      : '🛻 <b>Monster Truck Park</b>: monster trucks and SUVs only. Press <kbd>E</kbd> to see which cars can go in';
  }
  useKey() {
    if (!this.nearPad() || this.open) return false;
    this.car.vx = this.car.vz = 0;
    if (!this.carOk()) { this.showCarsOnly(); return true; }
    this.openQuiz();
    return true;
  }
  showCarsOnly() {
    const list = MPARK_CARS.map((k) => `<li><b>${esc(CARS[k].name)}</b>${this.game.save.cars[k] ? ' ✅ <i>you have this one: swap to it at home</i>' : ` · ${CARS[k].price.toLocaleString()} coins at the dealer`}</li>`).join('');
    const card = UI.openModal(`<div class="mp-gate"><h2>🚧 Monster trucks & SUVs only</h2>
      <p>The ${esc(CARS[this.car.key] ? CARS[this.car.key].name : 'car')} is too low for these dirt jumps! You need one of these:</p><ul>${list}</ul>
      <div class="next-row"><button class="btn big" id="ok">OK</button></div></div>`);
    card.querySelector('#ok').onclick = UI.closeModal;
  }
  // stay = the 5 minutes are up: get both right for 5 more, or head back out of the gate
  openQuiz(stay = false) {
    const game = this.game, save = game.save;
    let passed = false;
    const card = UI.openModal('<div id="mpq" class="mp-gate"></div>', { onClose: () => { if (stay && !passed) this.driveOut(); } });
    // (it can pop up while you're driving: don't let a held key type into the answer box)
    card.addEventListener('keydown', (e) => { if (e.repeat && e.key !== 'Backspace') e.preventDefault(); }, true);
    tagActivity(card, 'math');
    const box = card.querySelector('#mpq');
    const head = (sub) => `<h2>🛻 Monster Truck Park</h2><p class="sub">${sub}</p>`;
    const ask = (i) => {
      const problem = nextProblem(save.math, 0.5); game.currentProblem = problem;
      const isEq = problem.skill === 'eq';
      box.innerHTML = `${head(stay ? `⏱️ Time's up! Question ${i + 1} of ${QUESTIONS}: get both right for 5 more minutes` : `Gate question ${i + 1} of ${QUESTIONS}: get both right for 5 minutes on the course`)}
        ${isEq ? `<div class="eq-text">${esc(problem.text)}</div>` : `<div class="prompt${problem.g1 ? ' g1' : ''}">${esc(problem.prompt)}</div>${UI.coinRowHTML(problem)}`}
        ${UI.answerInputHTML(problem)}
        <div id="feedback"></div>`;
      const sub = box.querySelector('#submit'); if (sub) sub.textContent = stay ? '🛻 Keep me in!' : '🚧 Open the gate!';
      let done = false;
      UI.wireAnswerInputs(box, problem, (v) => {
        if (done) return; done = true;
        const ok = checkAnswer(problem, v);
        save.stats.questions++; if (ok) save.stats.correct++;
        if (!ok) {
          this.sfx('lose');
          box.innerHTML = `${head(stay ? 'Not quite! Want another go?' : 'The gate stays shut… this time!')}
            <p>The answer was <b>${esc(answerText(problem))}</b>.</p>
            ${problem.explain ? `<ol class="explain">${problem.explain.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
            <div class="next-row"><button class="btn big" id="again">Try again</button><button class="btn ghost" id="leave">${stay ? 'Leave the park' : 'Not now'}</button></div>`;
          box.querySelector('#again').onclick = () => ask(0);
          box.querySelector('#leave').onclick = UI.closeModal;
          game.persist(); return;
        }
        this.sfx('hop');
        if (i + 1 < QUESTIONS) { box.querySelector('#feedback').innerHTML = '<div class="good">✅ Right! One more…</div>'; setTimeout(() => ask(i + 1), 650); return; }
        this.sfx('win'); game.persist(); passed = true; this.left = STAY; this.warned = 0;
        if (stay) { UI.closeModal(); UI.toast('🛻 Nice work! 5 more minutes on the course!', 'gold'); return; }
        box.innerHTML = `${head('Gate open!')}<h1 style="text-align:center">🛻💨</h1><p style="text-align:center">Race round the dirt track and back to the arch! Roll over the old cars, bounce over the logs and splash through the mud. Green flags are small jumps, yellow medium, orange flat-topped, <b>red BIG</b>, and blue is bumps. You have <b>5 minutes</b>, then it's math time again.</p>
          <div class="next-row"><button class="btn big" id="go">Let's ride!</button></div>`;
        box.querySelector('#go').onclick = UI.closeModal;
        this.setOpen(true);
        UI.toast('🚧 The gate is open. Have fun on the jumps!', 'gold');
      });
    };
    ask(0);
  }

  // out of time (or done): back on the road outside, with the gate shut
  driveOut() {
    this.car.place(PAD.x - 10, PAD.z, -Math.PI / 2); this.car.air = false; this.setOpen(false); this.left = STAY;
    UI.toast('🚧 Thanks for riding! Come back to the gate any time.');
  }

  update(dt) {
    const car = this.car, inside = !car.boat && inMpark(car.x, car.z), busy = UI.modalOpen();
    // leaving: the gate opens for you from the inside, and shuts again once you've driven away
    if (inside && !this.open && Math.hypot(car.x - GATE.x, car.z - GATE.z) < 16) this.setOpen(true);
    if (this.open && Math.hypot(car.x - GATE.x, car.z - GATE.z) > 45) this.setOpen(false);
    if (this.open && !inside && !this.carOk()) this.setOpen(false); // (swapped cars outside: the gate shuts)
    this.arm += ((this.open ? 1 : 0) - this.arm) * Math.min(1, dt * 3);
    this.hinge.rotation.x = -this.arm * Math.PI * 0.47; // swing up
    const near = Math.hypot(car.x - PAD.x, car.z - PAD.z) < 60;
    this.portal.visible = !this.open && near;
    if (this.portal.visible) this.portal.userData.update(performance.now(), this.nearPad(), dt);
    // the sign by the road: which way is the park from where you are and the way you're facing?
    { const a = Math.atan2(PAD.x - car.x, P.road.z - car.z) - car.heading, d = Math.atan2(Math.sin(a), Math.cos(a)), way = Math.abs(d) < 0.6 ? 'ahead' : d > 0 ? 'left' : 'right';
      if (way !== this.way) { this.way = way; for (const k in this.wayIn) this.wayIn[k].visible = k === way; } }
    // on the course: the clock, laps and squashed cars
    if (inside !== this.inside) { this.inside = inside; this.hud.classList.toggle('on', inside); this.lap = null; this.warned = 0; if (!inside) this.left = STAY; }
    if (!inside || busy) return;
    this.left -= dt;
    if (this.left < 60 && this.warned < 1) { this.warned = 1; UI.toast('⏱️ One minute left, then it\'s math time!'); }
    if (this.left <= 0 && !car.air) { car.vx = car.vz = 0; this.openQuiz(true); return; } // (never in the middle of a jump)
    const t = trackAt(car.x, car.z);
    if (t) this.laps(dt, t);
    if (car.muddy && !this.inMud && car.speed > 5) this.sfx('splash');
    this.inMud = car.muddy;
    let crunch = false;
    MP_CARS.forEach((k, i) => {
      const d = Math.hypot(car.x - k.x, car.z - k.z);
      if (d < 3.4 && !car.air) { k.back = 12; if (k.squash < 0.1) crunch = true; }
      if (k.back > 0 && d > 20) k.back -= dt;
      const want = k.back > 0 ? 1 : 0;
      if (Math.abs(want - k.squash) > 0.01) { k.squash += (want - k.squash) * Math.min(1, dt * (want ? 18 : 3)); this.writeCar(i); }
    });
    if (crunch && performance.now() > (this.crunchAt || 0)) { this.crunchAt = performance.now() + 600; this.sfx('land'); }
    this.showHud();
  }
  // a lap = past the arch, through every eighth of the track in order, and back to the arch
  laps(dt, t) {
    const u = (t.s - MP_START + TRACK.L) % TRACK.L, part = Math.floor(u / TRACK.L * 8), L = this.lap, car = this.car;
    if (L) L.t += dt;
    if (!L) { if (u < 25) this.lap = { t: 0, next: 1 }; }
    else if (part === L.next % 8) {
      if (++L.next > 8) {
        const S = this.game.save.mpark = this.game.save.mpark || { best: 0, laps: 0 }, best = !S.best || L.t < S.best;
        S.laps++; if (best) S.best = Math.round(L.t * 10) / 10;
        this.sfx('win'); UI.toast(`🏁 Lap done in ${clock(L.t)}!${best ? ' 🏆 NEW BEST LAP!' : ` Best: ${clock(S.best)}`}`, 'gold'); this.game.persist();
        this.lap = { t: 0, next: 1 };
      }
    }
    this.wrong = car.vx * t.tx + car.vz * t.tz < -5 ? (this.wrong || 0) + dt : 0;
    if (this.wrong > 2.5) { this.wrong = -6; UI.toast('↩️ Wrong way! Follow the yellow arrows.'); }
  }
}
