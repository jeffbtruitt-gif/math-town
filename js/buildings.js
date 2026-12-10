// Downtown buildings made from Poly Haven's "Modular Urban Apartments Facade" kit (CC0).
// Our own code builds the plaster walls (with real window holes, reveals and dark rooms behind),
// then places the kit's window frames, doors and mouldings. Window frames and doors are drawn as
// instanced meshes and only shown for buildings near the camera, so the town stays fast.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbrMat } from './textures.js';

const KIT = { ready: false, pieces: {}, mats: [] };

// Wall-hole rectangles for each opening piece (in the piece's own space: x from -3..0, y up, facing +z).
const HOLES = {
  window_centered_large_01: [[-2.45, -0.55, 0.46, 2.15]], window_centered_large_02: [[-2.45, -0.55, 0.46, 2.15]],
  window_centered_double_01: [[-2.75, -1.75, 0.46, 2.15], [-1.25, -0.25, 0.46, 2.15]],
  window_centered_double_02: [[-2.75, -1.75, 0.375, 2.25], [-1.25, -0.25, 0.375, 2.25]],
  window_centered_small_01: [[-2, -1, 0.46, 2.15]], window_centered_small_02: [[-2, -1, 0.46, 2.15]],
  window_offset_small_01: [[-1.25, -0.25, 0.46, 2.15]], window_offset_small_02: [[-2.75, -1.75, 0.46, 2.15]],
  door_centered_large_01: [[-2.4, -0.6, 0, 2.6]], door_centered_small_01: [[-2, -1, 0, 2.6]], door_centered_small_02: [[-2, -1, 0, 2.25]],
  door_window_small_01: [[-2.75, -1.75, 0.46, 2.15], [-1.25, -0.25, 0, 2.25]],
  door_window_small_05: [[-2.75, -1.75, 0.375, 2.25], [-1.25, -0.25, 0, 2.25]],
};
const STYLES = [
  { up: ['window_centered_large_01', 'window_centered_large_02'] },
  { up: ['window_centered_double_01', 'window_centered_double_02'] },
  { up: ['window_centered_small_01', 'window_centered_small_02'] },
  { up: ['window_offset_small_01', 'window_offset_small_02'] },
];
// Wall finishes: the kit's red brick (lightly tinted) or painted stucco in island pastels.
const FINISHES = [
  'brick:#ffffff', 'brick:#f1e2d6', 'brick:#e4d3c6',
  'stucco:#f6f0e4', 'stucco:#f3d8ad', 'stucco:#cfe5d6', 'stucco:#c9dcee', 'stucco:#f3c8bb', 'stucco:#f5e6a2', 'stucco:#e3d6f0',
];
const REVEAL = 0.32; // how deep the window holes go

function tex(name, color) {
  const t = new THREE.TextureLoader().load(`textures/facade/${name}_1k.jpg`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function kitMat(name, extra = {}) {
  const arm = tex(name + '_arm');
  return new THREE.MeshStandardMaterial({ map: tex(name + '_diff', true), normalMap: tex(name + '_nor_gl'), roughnessMap: arm, metalnessMap: arm, aoMap: arm, ...extra });
}

export async function loadFacadeKit() {
  try {
    const [index, bin] = await Promise.all([
      fetch('models/buildings/facade_kit.json').then((r) => r.json()),
      fetch('models/buildings/facade_kit.bin').then((r) => r.arrayBuffer()),
    ]);
    // objects, glass, trim_01, trim_02, plaster
    KIT.mats = [
      kitMat('objects', { side: THREE.DoubleSide }),
      new THREE.MeshPhysicalMaterial({ color: '#9fb6c4', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.38, envMapIntensity: 1.6, depthWrite: false }),
      kitMat('trim_01'), kitMat('trim_02'),
      null, // plaster is tinted per building (see plaster())
    ];
    for (const [name, prims] of Object.entries(index.pieces)) {
      KIT.pieces[name] = prims.map((p) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, p.pos[0], p.count * 3), 3));
        g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(bin, p.nor[0], p.count * 3), 3));
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin, p.uv[0], p.count * 2), 2));
        g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, p.idx[0], p.idx[1] / 2), 1));
        return { mat: p.mat, geo: g };
      });
    }
    KIT.ready = true;
  } catch (e) { console.warn('Facade kit not loaded:', e.message); }
}
export const kitReady = () => KIT.ready;

const plasterCache = new Map();
function plaster(finish) {
  const [kind, color] = finish.split(':');
  if (!plasterCache.has(finish)) plasterCache.set(finish, kind === 'brick' ? kitMat('plaster', { color }) : pbrMat('white_stucco_02', 0.75, 0.75, { color: new THREE.Color(color).multiplyScalar(1.3), normalScale: 0.8 }));
  return plasterCache.get(finish);
}
const interiorMats = [
  new THREE.MeshStandardMaterial({ color: '#23272c', roughness: 0.9 }),
  new THREE.MeshStandardMaterial({ color: '#3a3128', roughness: 0.9, emissive: '#3b2a12', emissiveIntensity: 0.6 }),
];

// Collects every building, then turns them into a few big meshes in finish().
export class Downtown {
  constructor() {
    this.walls = new Map();   // tint -> [geometry]
    this.inside = [[], []];   // dark / warm rooms behind the glass
    this.trims = new Map();   // material index -> [geometry] (mouldings, always drawn)
    this.buildings = [];      // { x, z, items: [{ key, m }] } window frames and doors (drawn when near)
    this.range = 140;
  }

  // x,z center; w,d footprint; h wanted height; faceZ / faceX: which sides face the street.
  add(x, z, w, d, h, faceZ, faceX, rng, shopName) {
    const upper = Math.max(1, Math.round((h - 4) / 3));
    const H = 4 + upper * 3;
    const tint = FINISHES[Math.floor(rng() * FINISHES.length)];
    const style = STYLES[Math.floor(rng() * STYLES.length)];
    const b = { x, z, items: [] };
    const sides = [
      { nx: 0, nz: 1, L: w, cx: x, cz: z + d / 2 }, { nx: 0, nz: -1, L: w, cx: x, cz: z - d / 2 },
      { nx: 1, nz: 0, L: d, cx: x + w / 2, cz: z }, { nx: -1, nz: 0, L: d, cx: x - w / 2, cz: z },
    ];
    for (const s of sides) {
      const front = s.nz !== 0 && s.nz === faceZ;
      const street = front || (s.nx !== 0 && s.nx === faceX);
      const n = Math.floor(s.L / 3);
      const a0 = -n * 1.5; // modules are centered on the side
      const holes = []; // [a0, a1, y0, y1]
      const place = (key, mi, y, back = false) => {
        const right = a0 + (mi + 1) * 3; // piece origin is the right end of its module
        for (const [hx0, hx1, hy0, hy1] of HOLES[key]) holes.push([right + hx0, right + hx1, y + hy0, y + hy1]);
        b.items.push({ key, back, m: this.matrix(s, right, y) });
      };
      // ground floor
      const mid = Math.floor(n / 2);
      for (let i = 0; i < n; i++) {
        if (front && i === mid) place('door_centered_large_01', i, 0);
        else if (front && shopName) place(i % 2 ? 'door_window_small_05' : 'door_window_small_01', i, 0);
        else if (street) place(style.up[0], i, 0.5);
        else if (i % 2 === 0) place('window_centered_small_02', i, 0.5, true);
      }
      // upper floors
      for (let f = 0; f < upper; f++) {
        const y = 4 + f * 3;
        for (let i = 0; i < n; i++) {
          if (street) place(style.up[f === 0 ? 0 : 1], i, y);
          else place('window_centered_small_02', i, y, true); // walls facing into the block: drawn only up close
        }
      }
      this.wall(s, H, holes, tint, rng);
      // mouldings stretched along the whole side (their profile doesn't change along x)
      const sx = (s.L + 0.7) / 3;
      this.trim('crown_standard_standard_01', s, s.L / 2 + 0.35, H, sx);
      this.trim('cornice_standard_standard_01', s, s.L / 2 + 0.35, 4, sx);
      for (let f = 1; f < upper; f++) this.trim('dado_standard_standard_01', s, s.L / 2 + 0.35, 4 + f * 3 - 0.02, sx, 0.4);
      const doorA = front ? a0 + mid * 3 : null;
      // stone plinth, skipping the front door
      if (doorA === null) this.trim('base_standard_01', s, s.L / 2 + 0.2, 0, (s.L + 0.4) / 3, 0.7);
      else {
        const left = doorA - (-s.L / 2 - 0.2), right = s.L / 2 + 0.2 - (doorA + 3);
        this.trim('base_standard_01', s, doorA, 0, left / 3, 0.7);
        this.trim('base_standard_01', s, s.L / 2 + 0.2, 0, right / 3, 0.7);
      }
    }
    // corner columns
    for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const g = new THREE.BoxGeometry(0.5, H, 0.5); g.translate(x + ox * w / 2, H / 2, z + oz * d / 2);
      this.push(this.walls, tint, scaleUV(g, 0.5, H / 3));
    }
    this.buildings.push(b);
    return H + 0.75;
  }

  matrix(s, a, y, sx = 1, sy = 1) {
    const ry = Math.atan2(s.nx, s.nz);
    const tx = s.nz, tz = -s.nx; // along-the-wall direction (local +x)
    const m = new THREE.Matrix4().makeRotationY(ry);
    m.scale(new THREE.Vector3(sx, sy, 1));
    m.setPosition(s.cx + tx * a, y, s.cz + tz * a);
    return m;
  }

  trim(key, s, a, y, sx, sy = 1) {
    for (const p of KIT.pieces[key]) {
      const g = p.geo.clone().applyMatrix4(this.matrix(s, a, y, sx, sy));
      this.push(this.trims, p.mat, g);
    }
  }

  push(map, key, g) { if (!map.has(key)) map.set(key, []); map.get(key).push(g); }

  // A flat plaster wall with rectangular holes, the reveals inside each hole and a dark room behind it.
  wall(s, H, holes, tint, rng) {
    const P = [], N = [], U = [];
    const tx = s.nz, tz = -s.nx;
    const pt = (a, y, depth = 0) => [s.cx + tx * a - s.nx * depth, y, s.cz + tz * a - s.nz * depth];
    const quad = (p0, p1, p2, p3, n, uv) => { // p0..p3 counter-clockwise seen from outside
      for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...[p0, p1, p2, p3][i]); N.push(...n); U.push(...uv[i]); }
    };
    const out = [s.nx, 0, s.nz];
    const rect = (a0, a1, y0, y1) => {
      if (a1 - a0 < 1e-3 || y1 - y0 < 1e-3) return;
      quad(pt(a0, y0), pt(a1, y0), pt(a1, y1), pt(a0, y1), out, [[a0 / 3, y0 / 3], [a1 / 3, y0 / 3], [a1 / 3, y1 / 3], [a0 / 3, y1 / 3]]);
    };
    // split the wall into horizontal bands at every hole's top and bottom
    const ys = [...new Set([0, H, ...holes.flatMap((h) => [h[2], h[3]])])].sort((p, q) => p - q);
    for (let k = 0; k < ys.length - 1; k++) {
      const y0 = ys[k], y1 = ys[k + 1];
      const cut = holes.filter((h) => h[2] <= y0 + 1e-4 && h[3] >= y1 - 1e-4).sort((p, q) => p[0] - q[0]);
      let a = -s.L / 2;
      for (const h of cut) { rect(a, h[0], y0, y1); a = h[1]; }
      rect(a, s.L / 2, y0, y1);
    }
    const inside = [[], []];
    for (const [a0, a1, y0, y1] of holes) {
      const d = REVEAL;
      const tan = [tx, 0, tz], ntan = [-tx, 0, -tz];
      // reveals: bottom (faces up), top (faces down), left, right
      quad(pt(a0, y0), pt(a1, y0), pt(a1, y0, d), pt(a0, y0, d), [0, 1, 0], [[a0 / 3, 0], [a1 / 3, 0], [a1 / 3, d / 3], [a0 / 3, d / 3]]);
      quad(pt(a0, y1, d), pt(a1, y1, d), pt(a1, y1), pt(a0, y1), [0, -1, 0], [[a0 / 3, 0], [a1 / 3, 0], [a1 / 3, d / 3], [a0 / 3, d / 3]]);
      quad(pt(a0, y0), pt(a0, y0, d), pt(a0, y1, d), pt(a0, y1), tan, [[0, y0 / 3], [d / 3, y0 / 3], [d / 3, y1 / 3], [0, y1 / 3]]);
      quad(pt(a1, y0, d), pt(a1, y0), pt(a1, y1), pt(a1, y1, d), ntan, [[0, y0 / 3], [d / 3, y0 / 3], [d / 3, y1 / 3], [0, y1 / 3]]);
      // the room behind
      const g = new THREE.BufferGeometry();
      const p = [pt(a0, y0, d), pt(a1, y0, d), pt(a1, y1, d), pt(a0, y0, d), pt(a1, y1, d), pt(a0, y1, d)].flat();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill(out).flat(), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
      inside[rng() < 0.38 ? 1 : 0].push(g); // more rooms with their lights on (they glow at night)
    }
    inside.forEach((list, i) => this.inside[i].push(...list));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    this.push(this.walls, tint, g);
  }

  // Build the meshes. Returns an update(camera) function that shows frames/doors near the camera.
  finish(scene) {
    const add = (geos, mat, shadow = true) => {
      if (!geos.length) return;
      const merged = mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)), false);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.name = 'downtown';
      scene.add(mesh);
    };
    for (const [tint, geos] of this.walls) add(geos, plaster(tint));
    this.inside.forEach((geos, i) => add(geos, interiorMats[i], false));
    for (const [mi, geos] of this.trims) add(geos, KIT.mats[mi]);
    // instanced frames and doors
    const counts = {};
    for (const b of this.buildings) for (const it of b.items) counts[it.key] = (counts[it.key] || 0) + 1;
    this.inst = {};
    for (const [key, count] of Object.entries(counts)) {
      this.inst[key] = KIT.pieces[key].map((p) => {
        const im = new THREE.InstancedMesh(p.geo, KIT.mats[p.mat], count);
        im.castShadow = p.mat !== 1; im.receiveShadow = true; im.count = 0; im.frustumCulled = false;
        im.name = 'kit:' + key;
        scene.add(im);
        return im;
      });
    }
    let last = -1, lx = 1e9, lz = 1e9;
    const update = (camera, now) => {
      const cx = camera.position.x, cz = camera.position.z;
      if (now - last < 0.25 && Math.hypot(cx - lx, cz - lz) < 6) return;
      last = now; lx = cx; lz = cz;
      for (const list of Object.values(this.inst)) for (const im of list) im.count = 0;
      const r2 = this.range * this.range, near2 = r2 * 0.3;
      for (const b of this.buildings) {
        const d2 = (b.x - cx) ** 2 + (b.z - cz) ** 2;
        if (d2 > r2) continue;
        for (const it of b.items) if (!it.back || d2 < near2) for (const im of this.inst[it.key]) im.setMatrixAt(im.count++, it.m);
      }
      for (const list of Object.values(this.inst)) for (const im of list) im.instanceMatrix.needsUpdate = true;
    };
    update.dt = this;
    return update;
  }
}

function scaleUV(g, su, sv) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return g;
}
