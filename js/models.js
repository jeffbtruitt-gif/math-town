// Optional glTF car models (e.g. free CC-BY models from Sketchfab).
// Put files in models/cars/ and list them in models/cars/manifest.json.
// Any car without a model keeps its built-in shape.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Target length (meters along the car) so every model matches the physics size.
const LENGTH = { compact: 4.1, pickup: 5.3, muscle: 5.03, monster: 5.6, supercar: 4.5, diablo: 4.5, yukon: 7.2, velar: 4.8, stradale: 4.0, humvee: 4.9, vision: 5.3, countach: 4.87, chiron: 4.54, corvette: 4.63, wrangler: 4.75, r8: 4.44, caspita: 4.47, db12: 4.73 };

export const MODELS = {};   // key -> { scene, credit, paintable }
export const CREDITS = [];  // [{ car, title, author, url, license }]

// Big models marked "lazy" in the manifest only download when someone owns that car.
let MANIFEST = null, LOADER = null, BASE = 'models/cars/';
const PENDING = {};
export async function loadCarModels(base = 'models/cars/') {
  BASE = base;
  try {
    const res = await fetch(base + 'manifest.json', { cache: 'no-cache' });
    if (!res.ok) return;
    MANIFEST = await res.json();
  } catch (e) { return; }
  LOADER = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // compressed car models (Dec 14)
  await Promise.all(Object.keys(MANIFEST).filter((k) => !MANIFEST[k].lazy).map((k) => loadOne(k)));
  for (const [k, e] of Object.entries(MANIFEST)) if (e.lazy && e.credit) CREDITS.push({ car: k, ...e.credit });
}
// True when a car has a model that hasn't downloaded yet.
export function modelPending(key) { return !!(MANIFEST && MANIFEST[key] && MANIFEST[key].lazy && !MODELS[key] && !PENDING[key]?.failed); }
export function ensureCarModel(key) {
  if (!MANIFEST || !MANIFEST[key] || MODELS[key]) return Promise.resolve(false);
  if (!PENDING[key]) PENDING[key] = loadOne(key).then(() => !!MODELS[key]);
  return PENDING[key];
}
async function loadOne(key) {
  const entry = MANIFEST[key], base = BASE, loader = LOADER;
  {
    if (!entry || !entry.file || !(LENGTH[key] || (entry.npc && entry.length))) return;
    try {
      const gltf = await loader.loadAsync(base + entry.file);
      const root = gltf.scene;
      root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      // Remove parts that aren't the car: names listed in "hide", and big flat ground planes.
      const hide = (entry.hide || []).map((h) => h.toLowerCase());
      root.updateMatrixWorld(true);
      const meshes = [];
      root.traverse((o) => { if (o.isMesh) meshes.push(o); });
      const boxes = new Map(meshes.map((m) => [m, new THREE.Box3().setFromObject(m)]));
      const drop = [];
      for (const m of meshes) {
        const name = ((m.name || '') + ' ' + (m.parent ? m.parent.name || '' : '')).toLowerCase();
        if (hide.some((h) => name.includes(h))) { drop.push(m); continue; }
        if ((entry.hideMaterial || []).includes(m.material && m.material.name)) { drop.push(m); continue; } // e.g. a display stand under the car
        const b = boxes.get(m), sz = b.getSize(new THREE.Vector3());
        const flat = sz.y < Math.max(sz.x, sz.z) * 0.01;
        if (!flat || meshes.length < 2) continue;
        const rest = new THREE.Box3();
        for (const o of meshes) if (o !== m) rest.union(boxes.get(o));
        const rs = rest.getSize(new THREE.Vector3());
        if (sz.x > rs.x * 1.3 && sz.z > rs.z * 1.3) drop.push(m); // a ground/shadow plane
      }
      for (const m of drop) m.removeFromParent();
      // Normalize: length along +z, sitting on the ground, centered.
      const wrap = new THREE.Group();
      wrap.add(root);
      let box = new THREE.Box3().setFromObject(root);
      let size = box.getSize(new THREE.Vector3());
      if (size.x > size.z) { root.rotation.y = Math.PI / 2; }
      if (entry.flip) root.rotation.y += Math.PI;
      if (entry.rotateY) root.rotation.y += (entry.rotateY * Math.PI) / 180;
      root.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(root);
      size = box.getSize(new THREE.Vector3());
      const s = (entry.length || LENGTH[key]) / Math.max(size.z, 0.001);
      root.scale.multiplyScalar(s);
      root.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(root);
      const c = box.getCenter(new THREE.Vector3());
      root.position.x -= c.x; root.position.z -= c.z; root.position.y -= box.min.y;
      // Optional colour fixes for parts that came out wrong, e.g. { "mat20__Instance": "#1d1d1f" }
      if (entry.materialColors) root.traverse((o) => { if (o.isMesh && !Array.isArray(o.material) && entry.materialColors[o.material.name]) o.material.color.set(entry.materialColors[o.material.name]); });
      // Which materials take the paint color
      const pattern = new RegExp(entry.paintMaterial || 'paint|body|carpaint|car_paint|exterior', 'i');
      const paintable = [];
      root.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => { if (m && pattern.test(m.name || '')) paintable.push(m.name); });
      });
      root.position.y += entry.lift || 0;
      // Separate the four wheels from the body so they can spin and steer, and the body can lean on its springs.
      const freed = entry.tire ? extractWheels(wrap, root, new RegExp(entry.tire, 'i'), entry.tireMax || 0, LENGTH[key] || entry.length) : 0;
      if (entry.merge) mergeModel(root); // join parts after the wheels are out (so a tyre that shares the body's material is still found)
      MODELS[key] = { npc: !!entry.npc, scene: wrap, wheels: entry.wheels || null, paintable: new Set(paintable), spin: entry.spin ? new RegExp(entry.spin, 'i') : null, steer: entry.steer ? new RegExp(entry.steer, 'i') : null };
      if (entry.credit && !entry.lazy) CREDITS.push({ car: key, ...entry.credit });
    } catch (e) {
      console.warn(`Could not load model for ${key}:`, e.message);
      PENDING[key] = PENDING[key] || {}; PENDING[key].failed = true;
    }
  }
}


// ---------- Wheels ----------
// Many models have their four tyres (and rims) baked into one mesh, or into the body. We find the wheels
// from the tyre material: its triangles split into four corners give each wheel's centre, radius and width.
// Then every triangle of the model that lies inside one of those wheel cylinders (tyre, rim, brake disc,
// hub) is cut out into that wheel. Each wheel hangs from two pivots: 'steer' (turns left/right, front only)
// and 'spin' (rolls). Everything else stays in the body.
function extractWheels(wrap, root, tireRe, tireMax, carLen) {
  wrap.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  const meshes = []; root.traverse((o) => { if (o.isMesh && !Array.isArray(o.material)) meshes.push(o); });
  // 1. where are the tyres?
  const quad = [0, 1, 2, 3].map(() => new THREE.Box3());
  for (const m of meshes) {
    if (!tireRe.test(m.material.name || '')) continue;
    const box = new THREE.Box3().setFromObject(m);
    if (tireMax && Math.max(box.max.x - box.min.x, box.max.z - box.min.z) > tireMax * carLen) continue; // a big part in the same material is body, not a wheel
    if (box.min.y > carLen * 0.06) continue; // must reach the ground
    const pos = m.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 6000));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      quad[(v.x > 0 ? 1 : 0) + (v.z > 0 ? 2 : 0)].expandByPoint(v);
    }
  }
  const wheels = quad.map((b, q) => {
    if (b.isEmpty()) return null;
    const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
    const r = Math.max(sz.y, sz.z) / 2;
    if (r < carLen * 0.04 || sz.z > carLen * 0.4) return null; // not a sensible wheel
    return { q, c, r, w: sz.x, front: c.z > 0 };
  });
  if (wheels.some((w) => !w)) { console.warn('Wheels not found; this car keeps fixed wheels', quad.map((b) => b.isEmpty() ? 'empty' : b.getSize(new THREE.Vector3()).toArray().map((n) => +n.toFixed(2)).join('x'))); return 0; }
  // 2. cut each mesh: triangles inside a wheel cylinder go to that wheel
  const inWheel = (p) => {
    for (const w of wheels) {
      if (Math.abs(p.x - w.c.x) > w.w / 2 + carLen * 0.006) continue;
      if (Math.hypot(p.y - w.c.y, p.z - w.c.z) <= w.r * 1.03) return w.q;
    }
    return -1;
  };
  const parts = wheels.map(() => new Map()); // per wheel: material -> { pos, nrm, uv }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  for (const m of meshes) {
    let g = m.geometry; if (!g.attributes.position) continue;
    // quick skip: mesh doesn't touch any wheel
    const mb = new THREE.Box3().setFromObject(m);
    if (!wheels.some((w) => mb.intersectsBox(new THREE.Box3(new THREE.Vector3(w.c.x - w.w / 2, w.c.y - w.r, w.c.z - w.r), new THREE.Vector3(w.c.x + w.w / 2, w.c.y + w.r, w.c.z + w.r))))) continue;
    if (g.index) g = g.toNonIndexed();
    const pos = g.attributes.position, nrm = g.attributes.normal, uv = g.attributes.uv;
    nm.getNormalMatrix(m.matrixWorld);
    const keep = [];
    let cut = 0;
    for (let t = 0; t < pos.count; t += 3) {
      a.fromBufferAttribute(pos, t).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(pos, t + 1).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(pos, t + 2).applyMatrix4(m.matrixWorld);
      const qa = inWheel(a);
      if (qa >= 0 && inWheel(b) === qa && inWheel(c) === qa) {
        const w = wheels[qa];
        let part = parts[qa].get(m.material); if (!part) { part = { pos: [], nrm: [], uv: [] }; parts[qa].set(m.material, part); }
        for (const [k, p] of [[t, a], [t + 1, b], [t + 2, c]]) {
          part.pos.push(p.x - w.c.x, p.y - w.c.y, p.z - w.c.z);
          if (nrm) { const n = new THREE.Vector3().fromBufferAttribute(nrm, k).applyMatrix3(nm).normalize(); part.nrm.push(n.x, n.y, n.z); }
          if (uv) part.uv.push(uv.getX(k), uv.getY(k));
        }
        cut++;
      } else keep.push(t);
    }
    if (!cut) continue;
    // rebuild the body mesh without the wheel triangles (in its own space)
    const ng = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes)) {
      const n = attr.itemSize, src = attr.array, out = new (src.constructor)(keep.length * 3 * n);
      keep.forEach((t, i) => { for (let k = 0; k < 3 * n; k++) out[i * 3 * n + k] = src[t * n + k]; });
      ng.setAttribute(name, new THREE.BufferAttribute(out, n, attr.normalized));
    }
    m.geometry = ng;
  }
  // 3. wheel pivots, children of wrap (next to the body)
  let total = 0;
  for (const w of wheels) {
    const steer = new THREE.Group(); steer.name = 'wheelSteer' + w.q; steer.position.copy(w.c);
    const spin = new THREE.Group(); spin.name = 'wheelSpin' + w.q; steer.add(spin);
    steer.userData = { front: w.front, r: w.r };
    for (const [mat, p] of parts[w.q]) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
      if (p.nrm.length) geo.setAttribute('normal', new THREE.Float32BufferAttribute(p.nrm, 3)); else geo.computeVertexNormals();
      if (p.uv.length) geo.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
      const me = new THREE.Mesh(geo, mat); me.castShadow = true; me.name = mat.name || '';
      spin.add(me); total += p.pos.length / 9;
    }
    wrap.add(steer);
  }
  return total;
}

// Join all meshes that share a material (and the same vertex layout) into one mesh each,
// so a model made of hundreds of parts draws quickly.
function mergeModel(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map();
  const meshes = [];
  root.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && !Array.isArray(o.material)) meshes.push(o); });
  for (const o of meshes) {
    const g = o.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    for (const n of Object.keys(g.morphAttributes)) delete g.morphAttributes[n];
    const sig = o.material.uuid + '|' + Object.keys(g.attributes).sort().join(',') + '|' + (g.index ? 'i' : 'n');
    if (!groups.has(sig)) groups.set(sig, { mat: o.material, geos: [] });
    groups.get(sig).geos.push(g);
    o.removeFromParent();
  }
  for (const { mat, geos } of groups.values()) {
    let merged = null;
    try { merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false); } catch (e) { merged = null; }
    for (const g of merged ? [merged] : geos) {
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.name = mat.name || '';
      root.add(mesh);
    }
  }
  // merged meshes now live in root's space
  for (const c of root.children) if (c.isMesh) { c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.scale.set(1, 1, 1); }
}

// The axis a wheel spins around = its thinnest direction, measured in the node's own space.
function axleAxis(node) {
  node.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(node.matrixWorld).invert();
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  node.traverse((o) => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < pos.count; i += Math.max(1, Math.floor(pos.count / 400))) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(m));
  });
  const s = box.getSize(new THREE.Vector3());
  return s.x <= s.y && s.x <= s.z ? 'x' : s.y <= s.z ? 'y' : 'z';
}
// The axis a steering node turns around = the one closest to world up.
function upAxis(node) {
  node.updateMatrixWorld(true);
  const q = node.getWorldQuaternion(new THREE.Quaternion());
  const axes = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
  let best = 'y', bestDot = -1;
  for (const [k, a] of Object.entries(axes)) { const d = Math.abs(a.applyQuaternion(q).y); if (d > bestDot) { bestDot = d; best = k; } }
  return best;
}

// Wheel nodes in a cloned model: [{node, axis, base}] for spinning and steering.
export function modelWheels(key, group) {
  const M = MODELS[key]; const spin = [], steer = [];
  if (!M) return { spin, steer };
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    if (M.spin && M.spin.test(o.name)) {
      const axis = axleAxis(o);
      // Roll forward: the axle should line up with the car's +x; if it points the other way, spin backwards.
      const v = new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion()));
      const gx = new THREE.Vector3(1, 0, 0).applyQuaternion(group.getWorldQuaternion(new THREE.Quaternion()));
      spin.push({ node: o, axis, sign: v.dot(gx) >= 0 ? 1 : -1 });
    }
    if (M.steer && M.steer.test(o.name)) { const axis = upAxis(o); steer.push({ node: o, axis, base: o.rotation[axis] }); }
  });
  return { spin, steer };
}

// A fresh copy of a loaded model, with its own paintable materials.
export function cloneModel(key, paint) {
  const M = MODELS[key];
  if (!M) return null;
  const g = M.scene.clone(true);
  g.traverse((o) => {
    if (!o.isMesh) return;
    const swap = (m) => {
      if (!m || !M.paintable.has(m.name)) return m;
      const c = m.clone();
      if (paint && c.color) c.color.set(paint);
      return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
  return g;
}

// True when a loaded model has materials the paint color can change.
// Cars the town's traffic and parked cars use: models marked "npc": true in the manifest,
// otherwise the realistic player models that look like everyday cars.
export function npcKeys() {
  const marked = Object.keys(MODELS).filter((k) => MODELS[k].npc);
  return marked.length ? marked : ['pickup', 'compact'].filter((k) => MODELS[k]);
}
export function canPaint(key) { return !MODELS[key] || MODELS[key].paintable.size > 0; }

// ---------- House models (models/houses/manifest.json) ----------
export const HOUSE_MODELS = {};
export async function loadHouseModels(base = 'models/houses/') {
  let manifest;
  try { const res = await fetch(base + 'manifest.json', { cache: 'no-cache' }); if (!res.ok) return; manifest = await res.json(); } catch (e) { return; }
  const loader = new GLTFLoader();
  await Promise.all(Object.entries(manifest).map(async ([key, entry]) => {
    try {
      const gltf = await loader.loadAsync(base + entry.file);
      const root = gltf.scene;
      root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      if (entry.rotateY) root.rotation.y = (entry.rotateY * Math.PI) / 180;
      root.updateMatrixWorld(true);
      let box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      root.scale.multiplyScalar((entry.width || 20) / Math.max(size.x, size.z));
      root.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(root);
      const c = box.getCenter(new THREE.Vector3());
      root.position.x -= c.x; root.position.z -= c.z; root.position.y -= box.min.y;
      const wrap = new THREE.Group(); wrap.add(root);
      const fb = new THREE.Box3().setFromObject(wrap);
      HOUSE_MODELS[key] = { scene: wrap, size: fb.getSize(new THREE.Vector3()) };
      if (entry.credit) CREDITS.push({ car: key, ...entry.credit });
    } catch (e) { console.warn(`Could not load house model ${key}:`, e.message); }
  }));
}
// ---------- The school (Spelling School): "American High School" by novusod, CC BY 4.0 ----------
// The whole campus (building, track, ball field) squeezed onto one town block: 40 m wide, and twice as tall as
// that scale would make it so the building doesn't look like a toy next to the cars.
export let SCHOOL_MODEL = null;
export async function loadSchoolModel(url = 'models/buildings/school.glb', width = 40, yStretch = 2) {
  try {
    const root = (await new GLTFLoader().loadAsync(url)).scene;
    // its one material is marked see-through (for the fences in its texture), which made the whole school draw
    // half-transparent: draw it solid and just cut out the clear pixels; walls are single faces, so both sides
    root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; for (const m of [].concat(o.material)) { m.transparent = false; m.depthWrite = true; m.alphaTest = 0.5; m.side = THREE.DoubleSide; m.needsUpdate = true; } } });
    root.updateMatrixWorld(true);
    let box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3()), s = width / Math.max(size.x, size.z);
    root.scale.set(root.scale.x * s, root.scale.y * s * yStretch, root.scale.z * s); // (the root has no rotation)
    root.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(root);
    const c = box.getCenter(new THREE.Vector3());
    root.position.x -= c.x; root.position.z -= c.z; // its ground stays at y = 0
    const wrap = new THREE.Group(); wrap.add(root);
    SCHOOL_MODEL = { scene: wrap, size: new THREE.Box3().setFromObject(wrap).getSize(new THREE.Vector3()) };
    CREDITS.push({ car: 'school', title: 'American High School', author: 'novusod', url: 'https://sketchfab.com/3d-models/american-high-school-e1a81e3fef9249febf4f84aa73d18176', license: 'CC BY 4.0' });
  } catch (e) { console.warn('Could not load the school model:', e.message); }
}

export function cloneHouse(key) { const M = HOUSE_MODELS[key]; return M ? { group: M.scene.clone(true), size: M.size } : null; }

// ---------- Tropical undergrowth (Poly Haven, CC0), drawn with instancing ----------
const PLANTS = [
  { dir: 'fern_02', scale: 1.1 },
];
export async function loadPlants(scene, spots, base = 'models/plants/') {
  const loader = new GLTFLoader();
  const loaded = [];
  for (const P of PLANTS) {
    try { const g = await loader.loadAsync(`${base}${P.dir}/${P.dir}.gltf`); loaded.push({ ...P, scene: g.scene }); } catch (e) { console.warn('plant', P.dir, e.message); }
  }
  if (!loaded.length) return;
  CREDITS.push({ car: 'plants', title: 'Fern 02 and Coast Sand 01 texture', author: 'Poly Haven', url: 'https://polyhaven.com', license: 'CC0' });
  // split the spots between the plant kinds
  const per = loaded.map(() => []);
  spots.filter((_, i) => i % Math.max(2, Math.ceil(spots.length / 45)) === 0).forEach((s, i) => per[i % loaded.length].push(s)); // at most ~45 ferns: each is ~6k triangles
  const dummy = new THREE.Object3D();
  loaded.forEach((P, k) => {
    const list = per[k];
    P.scene.updateMatrixWorld(true);
    P.scene.traverse((o) => {
      if (!o.isMesh) return;
      const mat = o.material;
      if (mat.map) mat.alphaTest = Math.max(mat.alphaTest || 0, 0.5);
      mat.side = THREE.DoubleSide;
      const inst = new THREE.InstancedMesh(o.geometry, mat, list.length); inst.name = 'plant:' + P.dir;
      list.forEach(([x, z, y], i) => {
        const r = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; const f = r - Math.floor(r);
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, f * Math.PI * 2, 0);
        dummy.scale.setScalar(P.scale * (0.8 + f * 0.5));
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix.clone().multiply(o.matrixWorld));
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = false; inst.receiveShadow = true;
      inst.computeBoundingSphere();
      scene.add(inst);
    });
  });
}
