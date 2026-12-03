// The 3D town: ground, roads, sidewalks, blocks, buildings, trees, stations, scenery.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCarMesh } from './car.js';

export const ROAD_LINES = [-150, -90, -30, 30, 90, 150];
export const ROAD_HALF = 7;
export const SIDEWALK = 3;
export const WORLD_HALF = 165;
export const BLOCK_CENTERS = [-120, -60, 0, 60, 120];

export const STATIONS = [
  { id: 'bank', name: 'Math Bank', type: 'math', eqShare: 0.7, block: [0, 0], color: '#2e7d32', icon: '🏦' },
  { id: 'kiosk1', name: 'Quiz Kiosk', type: 'math', eqShare: 0.25, block: [-120, -120], color: '#1565c0', icon: '❓' },
  { id: 'kiosk2', name: 'Quiz Kiosk', type: 'math', eqShare: 0.25, block: [120, 120], color: '#1565c0', icon: '❓' },
  { id: 'dealer', name: 'Car Dealership', type: 'dealer', block: [60, 0], color: '#c62828', icon: '🚗' },
  { id: 'home', name: 'Home', type: 'home', block: [-60, 60], color: '#f9a825', icon: '🏠' },
];
for (const s of STATIONS) s.pad = { x: s.block[0], z: s.block[1] + 17, r: 7 };

const PARKS = [[0, 60], [-120, 0]];
const DIRT = [[120, -120]];
const RESIDENTIAL = [[-120, 60], [-120, 120], [-60, 120], [0, 120], [60, 120]];
const has = (list, cx, cz) => list.some(([a, b]) => a === cx && b === cz);

// Deterministic random so the town looks the same every visit.
function seeded(seed) {
  let t = seed >>> 0;
  return () => { t += 0x6d2b79f5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

export function isRoad(x, z) {
  const lim = WORLD_HALF + ROAD_HALF + SIDEWALK;
  if (Math.abs(x) > lim || Math.abs(z) > lim) return false;
  const edge = ROAD_HALF + SIDEWALK;
  for (const l of ROAD_LINES) if (Math.abs(x - l) <= edge || Math.abs(z - l) <= edge) return true;
  for (const s of STATIONS) {
    if (Math.abs(x - s.pad.x) <= 9 && z >= s.pad.z - 8 && z <= s.block[1] + 30) return true;
  }
  return false;
}

const mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });

// ---------- Batcher: merges thousands of small static pieces into a few meshes ----------
class Batcher {
  constructor() { this.groups = new Map(); this.tmp = new THREE.Object3D(); }
  add(geo, key, matFn, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) {
    this.tmp.position.set(x, y, z); this.tmp.rotation.set(rx, ry, rz); this.tmp.scale.set(sx, sy, sz);
    this.tmp.updateMatrix();
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(this.tmp.matrix);
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!this.groups.has(key)) this.groups.set(key, { mat: matFn(), geos: [] });
    this.groups.get(key).geos.push(g);
  }
  box(w, h, d, key, matFn, o) { this.add(new THREE.BoxGeometry(w, h, d), key, matFn, o); }
  flush(scene) {
    for (const { mat: m, geos } of this.groups.values()) {
      for (let i = 0; i < geos.length; i += 4000) {
        const merged = mergeGeometries(geos.slice(i, i + 4000), false);
        if (!merged) continue;
        const mesh = new THREE.Mesh(merged, m);
        mesh.castShadow = true; mesh.receiveShadow = true;
        scene.add(mesh);
      }
    }
    this.groups.clear();
  }
}
const M = {
  sidewalk: () => mat('#c9c7c1'), curb: () => mat('#a9a69e'), white: () => mat('#f4f4f4'), dash: () => mat('#f5d042'),
  pole: () => mat('#3c4047'), lamp: () => mat('#fff3c4', { emissive: '#c9a84a' }), hydrant: () => mat('#d62828'),
  win: () => mat('#3d5a80'), winLit: () => mat('#ffe8a3', { emissive: '#5c4a10' }), door: () => mat('#5d4037'),
  frame: () => mat('#e9e4da'), roofGrey: () => mat('#6d6d6d'), ac: () => mat('#b0b7bf'), wood: () => mat('#8d6e4f'),
  fence: () => mat('#f2efe8'), path: () => mat('#d9c7a1'), bench: () => mat('#8a5a3b'), metal: () => mat('#505860'),
  water: () => mat('#4fc3f7', { emissive: '#0a3a52' }), stone: () => mat('#cfcac0'), dirt: () => mat('#b08a5a'),
  tire: () => mat('#222222'), mail: () => mat('#2f5f9e'),
  shingle: () => mat('#8d4a3b'), shingle2: () => mat('#4e5d6c'), shingle3: () => mat('#5b7f4d'),
};
const flower = (c) => () => mat(c);

function labelSprite(text, bg = '#ffffff', fg = '#1b1b1b', scale = 1) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = 'bold 56px system-ui, sans-serif';
  const w = Math.ceil(ctx.measureText(text).width) + 60;
  c.width = w; c.height = 96;
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillStyle = bg; ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.roundRect(3, 3, w - 6, 90, 30); ctx.fill(); ctx.stroke();
  ctx.fillStyle = fg; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.fillText(text, w / 2, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  sp.scale.set((w / 96) * 3 * scale, 3 * scale, 1);
  sp.renderOrder = 10;
  return sp;
}

// A flat sign for a building face
function signMesh(text, bg, fg, width) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = fg; ctx.font = 'bold 54px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 52);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, width * 96 / 512), new THREE.MeshLambertMaterial({ map: tex }));
}

function makeTree(rng) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 2.4, 6), mat('#7a5230'));
  trunk.position.y = 1.2; trunk.castShadow = true;
  g.add(trunk);
  const greens = ['#3f9b4b', '#2f8a3e', '#56b35f', '#4a9d3a'];
  const kind = rng() < 0.5;
  const leaf = mat(greens[Math.floor(rng() * 4)], { flatShading: true });
  const top = kind ? new THREE.Mesh(new THREE.ConeGeometry(2, 4.5, 7), leaf) : new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 0), leaf);
  top.position.y = kind ? 4.4 : 4;
  top.castShadow = true;
  g.add(top);
  if (!kind && rng() < 0.6) {
    const top2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 0), leaf);
    top2.position.set(0.9, 5.2, 0.4); top2.castShadow = true; g.add(top2);
  }
  return g;
}

function gableRoofGeo(w, d, h) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 - 0.4, 0); shape.lineTo(w / 2 + 0.4, 0); shape.lineTo(0, h); shape.lineTo(-w / 2 - 0.4, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d + 0.8, bevelEnabled: false });
  geo.translate(0, 0, -(d + 0.8) / 2);
  return geo;
}

// Windows in a grid on all four faces of a box building.
function addWindows(B, rng, x, z, w, d, h, startY = 2.2) {
  const floors = Math.max(1, Math.floor((h - 1.2) / 3.2));
  const faces = [
    { n: Math.max(1, Math.floor(w / 3)), len: w, place: (t, y) => ({ x: x + t, y, z: z + d / 2 + 0.06 }) },
    { n: Math.max(1, Math.floor(w / 3)), len: w, place: (t, y) => ({ x: x + t, y, z: z - d / 2 - 0.06 }) },
    { n: Math.max(1, Math.floor(d / 3)), len: d, place: (t, y) => ({ x: x + w / 2 + 0.06, y, z: z + t, ry: Math.PI / 2 }) },
    { n: Math.max(1, Math.floor(d / 3)), len: d, place: (t, y) => ({ x: x - w / 2 - 0.06, y, z: z + t, ry: Math.PI / 2 }) },
  ];
  for (const f of faces) {
    for (let fl = 0; fl < floors; fl++) {
      const y = startY + fl * 3.2;
      if (y > h - 0.9) break;
      for (let i = 0; i < f.n; i++) {
        const t = -f.len / 2 + (f.len / f.n) * (i + 0.5);
        const p = f.place(t, y);
        B.box(1.5, 1.7, 0.12, 'frame', M.frame, p);
        const lit = rng() < 0.18;
        B.box(1.2, 1.4, 0.16, lit ? 'winLit' : 'win', lit ? M.winLit : M.win, p);
      }
    }
  }
}

function makeBuilding(scene, B, rng, x, z, w, d, h, faceZ) {
  const colors = ['#e8d5b7', '#c9d6df', '#f2c6b4', '#d6e5c3', '#f0e2a8', '#d9c2e8', '#bfc9ca', '#f7f1e3', '#e3b7a0', '#a9c4d8'];
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(colors[Math.floor(rng() * colors.length)]));
  body.position.set(x, h / 2, z); body.castShadow = true; body.receiveShadow = true;
  scene.add(body);
  addWindows(B, rng, x, z, w, d, h, h < 7 ? 3.6 : 2.2);
  B.box(w + 0.5, 0.5, d + 0.5, 'roofGrey', M.roofGrey, { x, y: h + 0.25, z });
  const units = 1 + Math.floor(rng() * 3);
  for (let i = 0; i < units; i++) B.box(1.8, 1.1, 1.6, 'ac', M.ac, { x: x + (rng() - 0.5) * (w - 3), y: h + 1, z: z + (rng() - 0.5) * (d - 3) });
  if (h > 14 && rng() < 0.5) {
    const tx = x + w / 4, tz = z - d / 4;
    for (const [ox, oz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) B.box(0.2, 2.2, 0.2, 'wood', M.wood, { x: tx + ox, y: h + 1.6, z: tz + oz });
    B.add(new THREE.CylinderGeometry(1.4, 1.4, 2.2, 10), 'wood', M.wood, { x: tx, y: h + 3.8, z: tz });
    B.add(new THREE.ConeGeometry(1.6, 1.2, 10), 'roofGrey', M.roofGrey, { x: tx, y: h + 5.5, z: tz });
  }
  // street-facing door + awning
  B.box(1.8, 2.6, 0.2, 'door', M.door, { x, y: 1.3, z: z + faceZ * (d / 2 + 0.08) });
  if (h < 10 || rng() < 0.5) {
    const awn = ['#e63946', '#2a9d8f', '#f4a261', '#457b9d', '#8338ec'][Math.floor(rng() * 5)];
    const aw = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w - 1, 8), 0.25, 1.8), mat(awn));
    aw.position.set(x, 3.3, z + faceZ * (d / 2 + 0.9)); aw.rotation.x = faceZ * 0.25; aw.castShadow = true;
    scene.add(aw);
  }
}

function makeSmallHouse(scene, B, rng, x, z, faceZ) {
  const w = 8 + Math.floor(rng() * 3), d = 7 + Math.floor(rng() * 2), h = 3.6 + rng() * 0.8;
  const colors = ['#f4e1c1', '#cfe8ff', '#ffd6d6', '#d9f2d0', '#fff3b0', '#e2d4f7', '#ffffff'];
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(colors[Math.floor(rng() * colors.length)]));
  body.position.set(x, h / 2, z); body.castShadow = true; body.receiveShadow = true; scene.add(body);
  const roofKey = ['shingle', 'shingle2', 'shingle3'][Math.floor(rng() * 3)];
  B.add(gableRoofGeo(w, d, 2.6), roofKey, M[roofKey], { x, y: h, z });
  const fz = z + faceZ * (d / 2 + 0.08);
  B.box(1.2, 2.2, 0.2, 'door', M.door, { x, y: 1.1, z: fz });
  for (const ox of [-w / 4 - 0.4, w / 4 + 0.4]) {
    B.box(1.5, 1.4, 0.12, 'frame', M.frame, { x: x + ox, y: 2.1, z: fz });
    B.box(1.2, 1.1, 0.16, 'win', M.win, { x: x + ox, y: 2.1, z: fz });
  }
  B.box(1.1, 1.5, 1.1, 'stone', M.stone, { x: x + w / 4, y: h + 1.6, z: z - d / 5 }); // chimney
  // picket fence across the front yard with a gate gap
  const fy = z + faceZ * (d / 2 + 3.2);
  for (let i = -5; i <= 5; i++) {
    if (Math.abs(i) <= 1) continue;
    B.box(0.18, 1.1, 0.12, 'fence', M.fence, { x: x + i, y: 0.55, z: fy });
  }
  for (const side of [-1, 1]) B.box(4.4, 0.12, 0.08, 'fence', M.fence, { x: x + side * 3.6, y: 0.75, z: fy });
  B.box(1.2, 0.04, 3.2, 'path', M.path, { x, y: 0.15, z: z + faceZ * (d / 2 + 1.6) });
  // mailbox
  B.box(0.12, 1.1, 0.12, 'wood', M.wood, { x: x + 2.2, y: 0.55, z: fy + faceZ * 0.6 });
  B.box(0.45, 0.35, 0.7, 'mail', M.mail, { x: x + 2.2, y: 1.2, z: fy + faceZ * 0.6 });
  return { w, d };
}

function makeStationBuilding(scene, B, st) {
  const g = new THREE.Group();
  const small = st.type === 'math' && st.id !== 'bank';
  const w = small ? 10 : 22;
  const d = small ? 8 : 14;
  const h = st.id === 'bank' ? 11 : st.type === 'dealer' ? 8 : 6;
  const [cx, cz] = st.block;
  const bz = cz - 6;
  if (st.id === 'bank') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat('#eeeae0'));
    base.position.y = h / 2; base.castShadow = true; base.receiveShadow = true; g.add(base);
    for (let i = -2; i <= 2; i++) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, h - 1, 12), mat('#ffffff'));
      col.position.set(i * 4.4, (h - 1) / 2, d / 2 + 1.5); col.castShadow = true; g.add(col);
    }
    const steps = new THREE.Mesh(new THREE.BoxGeometry(w + 2, 0.5, 4), mat('#d8d2c2'));
    steps.position.set(0, 0.25, d / 2 + 1.5); steps.receiveShadow = true; g.add(steps);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 2, 1, d + 4), mat('#d8d2c2'));
    roof.position.set(0, h + 0.5, 1.5); roof.castShadow = true; g.add(roof);
    const ped = new THREE.Mesh(gableRoofGeo(w, d + 3, 3), mat('#e7e1d3'));
    ped.position.set(0, h + 1, 1.5); ped.castShadow = true; g.add(ped);
    const sign = signMesh('MATH BANK', '#2e7d32', '#ffffff', 12); sign.position.set(0, h - 1.5, d / 2 + 0.05); g.add(sign);
    const door = new THREE.Mesh(new THREE.BoxGeometry(3, 4, 0.2), mat('#6d4c41')); door.position.set(0, 2.5, d / 2 + 0.05); g.add(door);
    B.add(new THREE.CylinderGeometry(0.12, 0.12, 14, 8), 'metal', M.metal, { x: cx + 15, y: 7, z: bz + 9 });
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.8), mat('#2e7d32', { side: THREE.DoubleSide }));
    flag.position.set(cx + 16.6, 12.8, bz + 9); scene.add(flag);
  } else if (st.type === 'dealer') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat('#f5f5f5'));
    base.position.y = h / 2; base.castShadow = true; g.add(base);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 2, h - 2.5, 0.3), new THREE.MeshPhongMaterial({ color: '#7fb3d5', transparent: true, opacity: 0.6, shininess: 100 }));
    glass.position.set(0, (h - 2.5) / 2 + 0.3, d / 2 + 0.1); g.add(glass);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 1.6, d + 0.4), mat(st.color));
    stripe.position.y = h - 0.8; g.add(stripe);
    const sign = signMesh('CAR DEALERSHIP', st.color, '#ffffff', 16); sign.position.set(0, h - 0.8, d / 2 + 0.22); g.add(sign);
    const show = buildCarMesh('supercar'); show.group.position.set(-4, 0, 3); show.group.rotation.y = 0.6; g.add(show.group);
    const show2 = buildCarMesh('muscle'); show2.group.position.set(4.5, 0, 3); show2.group.rotation.y = -0.6; g.add(show2.group);
    for (let i = 0; i < 6; i++) {
      const fx = cx - 9.5 + (i % 2) * 19, fz = cz + 5 + Math.floor(i / 2) * 8;
      B.add(new THREE.CylinderGeometry(0.08, 0.08, 6, 6), 'metal', M.metal, { x: fx, y: 3, z: fz });
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.4), mat(['#e53935', '#fdd835', '#1e88e5'][i % 3], { side: THREE.DoubleSide }));
      fl.position.set(fx + 0.5, 4.6, fz); scene.add(fl);
    }
  } else if (st.type === 'math') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat('#e3f2fd'));
    base.position.y = h / 2; base.castShadow = true; g.add(base);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(8, 3, 4), mat(st.color, { flatShading: true }));
    roof.rotation.y = Math.PI / 4; roof.position.y = h + 1.5; roof.castShadow = true; g.add(roof);
    const sign = signMesh('QUIZ KIOSK', st.color, '#ffffff', 8); sign.position.set(0, h - 1, d / 2 + 0.05); g.add(sign);
    const door = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 0.2), mat('#5d4037')); door.position.set(0, 1.5, d / 2 + 0.05); g.add(door);
  }
  g.position.set(cx, 0, bz);
  scene.add(g);
  return { w, d };
}

const faceFor = (oz) => (oz >= 0 ? 1 : -1); // buildings face the nearest road

export function buildWorld(scene) {
  const rng = seeded(20261202);
  const B = new Batcher();
  const colliders = [];
  const smalls = [];

  // Ground and far mountains
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), mat('#7cc36a'));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  scene.add(ground);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rng() * 0.2;
    const r = 470 + rng() * 120, h = 60 + rng() * 90, rad = 70 + rng() * 50;
    const mtn = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 6), mat(['#6f8f6a', '#7d9a74', '#86a37c'][i % 3], { flatShading: true }));
    mtn.position.set(Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r); scene.add(mtn);
    if (h > 110) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.3, h * 0.3, 6), mat('#ffffff', { flatShading: true }));
      cap.position.set(mtn.position.x, h - h * 0.15 - 2, mtn.position.z); scene.add(cap);
    }
  }

  // Roads with dashed center lines and crosswalks
  const roadMat = mat('#4a4f57');
  const span = (WORLD_HALF + ROAD_HALF + SIDEWALK) * 2;
  for (const l of ROAD_LINES) {
    const rx = new THREE.Mesh(new THREE.PlaneGeometry(span, ROAD_HALF * 2), roadMat);
    rx.rotation.x = -Math.PI / 2; rx.position.set(0, 0.02, l); rx.receiveShadow = true; scene.add(rx);
    const rz = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, span), roadMat);
    rz.rotation.x = -Math.PI / 2; rz.position.set(l, 0.021, 0); rz.receiveShadow = true; scene.add(rz);
    for (let p = -WORLD_HALF; p < WORLD_HALF; p += 8) {
      if (ROAD_LINES.some((q) => Math.abs(p + 2 - q) < ROAD_HALF + 6)) continue;
      B.box(4, 0.02, 0.4, 'dash', M.dash, { x: p + 2, y: 0.035, z: l });
      B.box(0.4, 0.02, 4, 'dash', M.dash, { x: l, y: 0.036, z: p + 2 });
    }
  }
  for (const ix of ROAD_LINES) for (const iz of ROAD_LINES) {
    for (let k = -5; k <= 5; k += 2) {
      for (const s of [1, -1]) {
        B.box(0.9, 0.02, 3, 'white', M.white, { x: ix + k * 1.15, y: 0.04, z: iz + s * (ROAD_HALF + 2.4) });
        B.box(3, 0.02, 0.9, 'white', M.white, { x: ix + s * (ROAD_HALF + 2.4), y: 0.041, z: iz + k * 1.15 });
      }
    }
  }

  const stationAt = (cx, cz) => STATIONS.find((s) => s.block[0] === cx && s.block[1] === cz);
  const addBox = (x, z, w, d) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  const addTree = (x, z) => {
    const t = makeTree(rng); t.position.set(x, 0, z); scene.add(t);
    smalls.push({ x, z, r: 0.9, obj: t, down: 0 });
  };
  const inner = 30 - ROAD_HALF - SIDEWALK; // 20
  const grassPlane = (cx, cz, color = '#76bf63') => {
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(inner * 2, inner * 2), mat(color));
    gm.rotation.x = -Math.PI / 2; gm.position.set(cx, 0.13, cz); gm.receiveShadow = true; scene.add(gm);
  };

  const beacons = [];
  for (const cx of BLOCK_CENTERS) for (const cz of BLOCK_CENTERS) {
    // Sidewalk, curb, streetlights and hydrants for every block
    B.box(inner * 2 + SIDEWALK * 2, 0.12, inner * 2 + SIDEWALK * 2, 'sidewalk', M.sidewalk, { x: cx, y: 0.06, z: cz });
    B.box(inner * 2 + 0.4, 0.2, inner * 2 + 0.4, 'curb', M.curb, { x: cx, y: 0.02, z: cz });
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const px = cx + sx * (inner + 1.6), pz = cz + sz * (inner + 1.6);
      B.add(new THREE.CylinderGeometry(0.16, 0.22, 7, 8), 'pole', M.pole, { x: px, y: 3.5, z: pz });
      B.box(0.18, 0.18, 2.4, 'pole', M.pole, { x: px, y: 6.9, z: pz + sz * 1.1 });
      B.box(0.7, 0.3, 0.9, 'lamp', M.lamp, { x: px, y: 6.7, z: pz + sz * 2.1 });
      if (Math.abs(cx * 3 + cz * 7 + sx * 11 + sz * 5) % 3 === 0) {
        B.add(new THREE.CylinderGeometry(0.28, 0.32, 0.9, 8), 'hydrant', M.hydrant, { x: px - sx * 2.4, y: 0.55, z: pz });
        B.add(new THREE.SphereGeometry(0.3, 8, 6), 'hydrant', M.hydrant, { x: px - sx * 2.4, y: 1.0, z: pz });
      }
    }

    const st = stationAt(cx, cz);
    if (st) {
      grassPlane(cx, cz, st.type === 'home' ? '#82c96d' : '#76bf63');
      const lot = new THREE.Mesh(new THREE.PlaneGeometry(18, 26), mat('#8a8f98'));
      lot.rotation.x = -Math.PI / 2; lot.position.set(st.pad.x, 0.14, cz + 17); lot.receiveShadow = true; scene.add(lot);
      const ring = new THREE.Mesh(new THREE.RingGeometry(st.pad.r - 0.8, st.pad.r, 40), mat(st.color, { side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(st.pad.x, 0.17, st.pad.z); scene.add(ring);
      const glow = new THREE.Mesh(new THREE.CircleGeometry(st.pad.r - 0.8, 40), mat(st.color, { transparent: true, opacity: 0.25 }));
      glow.rotation.x = -Math.PI / 2; glow.position.set(st.pad.x, 0.16, st.pad.z); scene.add(glow);
      st.glow = glow;
      if (st.type !== 'home') {
        const b = makeStationBuilding(scene, B, st);
        addBox(cx, cz - 6, b.w, b.d);
      }
      const label = labelSprite(`${st.icon} ${st.name}`, '#ffffff', '#1b1b1b', 1.1);
      label.position.set(cx, st.type === 'home' ? 16 : 18, cz - 4); scene.add(label);
      beacons.push({ st, label });
      for (let i = 0; i < 4; i++) addTree(cx + (i < 2 ? -18 : 18), cz - 17 + (i % 2) * 13);
      continue;
    }

    if (has(PARKS, cx, cz)) {
      grassPlane(cx, cz, '#6fbf5e');
      B.box(3, 0.04, inner * 2, 'path', M.path, { x: cx, y: 0.15, z: cz });
      B.box(inner * 2, 0.04, 3, 'path', M.path, { x: cx, y: 0.151, z: cz });
      B.add(new THREE.CylinderGeometry(4.2, 4.5, 0.9, 20), 'stone', M.stone, { x: cx, y: 0.45, z: cz });
      B.add(new THREE.CylinderGeometry(3.7, 3.7, 0.2, 20), 'water', M.water, { x: cx, y: 0.85, z: cz });
      B.add(new THREE.CylinderGeometry(0.5, 0.8, 2.6, 10), 'stone', M.stone, { x: cx, y: 1.6, z: cz });
      B.add(new THREE.CylinderGeometry(1.6, 1.2, 0.3, 14), 'stone', M.stone, { x: cx, y: 2.9, z: cz });
      B.add(new THREE.SphereGeometry(0.7, 10, 8), 'water', M.water, { x: cx, y: 3.4, z: cz });
      colliders.push({ minX: cx - 4.4, maxX: cx + 4.4, minZ: cz - 4.4, maxZ: cz + 4.4, water: true });
      // benches facing the fountain
      for (const [bx, bz, horiz] of [[cx - 7, cz + 3.2, true], [cx + 7, cz - 3.2, true], [cx + 3.2, cz + 7, false], [cx - 3.2, cz - 7, false]]) {
        const ry = horiz ? 0 : Math.PI / 2;
        B.box(2.6, 0.15, 0.8, 'bench', M.bench, { x: bx, y: 0.65, z: bz, ry });
        B.box(2.6, 0.6, 0.12, 'bench', M.bench, { x: bx + (horiz ? 0 : 0.4 * Math.sign(bx - cx)), y: 1.0, z: bz + (horiz ? 0.4 * Math.sign(bz - cz) : 0), ry });
        for (const t of [-1.1, 1.1]) B.box(0.12, 0.6, 0.7, 'metal', M.metal, { x: bx + (horiz ? t : 0), y: 0.3, z: bz + (horiz ? 0 : t), ry });
      }
      const fl = ['#ff6b8b', '#ffd23f', '#b388ff', '#ff8a3d', '#ffffff'];
      const beds = [[-12, -12], [12, -12], [-12, 12], [12, 12]];
      for (const [fx, fz] of beds) {
        B.add(new THREE.CylinderGeometry(3, 3, 0.4, 14), 'dirt', M.dirt, { x: cx + fx, y: 0.3, z: cz + fz });
        for (let i = 0; i < 14; i++) {
          const a = rng() * Math.PI * 2, r = rng() * 2.6, c = fl[Math.floor(rng() * fl.length)];
          B.add(new THREE.IcosahedronGeometry(0.35, 0), 'fl' + c, flower(c), { x: cx + fx + Math.cos(a) * r, y: 0.7, z: cz + fz + Math.sin(a) * r });
        }
      }
      for (let i = 0; i < 14; i++) {
        const x = cx - 18 + rng() * 36, z = cz - 18 + rng() * 36;
        if (Math.abs(x - cx) < 3 || Math.abs(z - cz) < 3 || Math.hypot(x - cx, z - cz) < 10) continue;
        if (beds.some(([a, b]) => Math.hypot(x - cx - a, z - cz - b) < 4.5)) continue;
        addTree(x, z);
      }
      continue;
    }
    if (has(DIRT, cx, cz)) {
      const dirt = new THREE.Mesh(new THREE.PlaneGeometry(inner * 2, inner * 2), M.dirt());
      dirt.rotation.x = -Math.PI / 2; dirt.position.set(cx, 0.13, cz); scene.add(dirt);
      for (let i = 0; i < 12; i++) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8 + rng() * 0.8, 0), mat('#8d8d8d', { flatShading: true }));
        const x = cx - 15 + rng() * 30, z = cz - 15 + rng() * 30;
        rock.position.set(x, 0.5, z); rock.castShadow = true; scene.add(rock);
        smalls.push({ x, z, r: 1.1, obj: rock, down: 0, rock: true });
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.4;
        const x = cx + Math.cos(a) * 18, z = cz + Math.sin(a) * 18;
        for (let k = 0; k < 3; k++) B.add(new THREE.TorusGeometry(0.6, 0.28, 6, 10), 'tire', M.tire, { x, y: 0.3 + k * 0.5, z, rx: Math.PI / 2 });
        smalls.push({ x, z, r: 0.9, obj: new THREE.Object3D(), down: 0, rock: true });
      }
      const sign = labelSprite('⛰️ Off-road Lot', '#fff3e0', '#5d4037', 0.8);
      sign.position.set(cx, 8, cz); scene.add(sign);
      continue;
    }
    if (has(RESIDENTIAL, cx, cz)) {
      grassPlane(cx, cz, '#82c96d');
      for (const [ox, oz] of [[-10, -9], [10, -9], [-10, 9], [10, 9]]) {
        const f = faceFor(oz);
        const hz = cz + oz - f * 3;
        const hs = makeSmallHouse(scene, B, rng, cx + ox, hz, f);
        addBox(cx + ox, hz, hs.w, hs.d);
      }
      addTree(cx, cz); addTree(cx - 18, cz); addTree(cx + 18, cz);
      continue;
    }
    // Downtown: four buildings, taller near the middle of town
    grassPlane(cx, cz);
    for (const [ox, oz] of [[-10, -10], [10, -10], [-10, 10], [10, 10]]) {
      if (rng() < 0.12) { addTree(cx + ox, cz + oz); continue; }
      const w = 10 + Math.floor(rng() * 6), d = 10 + Math.floor(rng() * 6);
      const h = 6 + Math.floor(rng() * 4) * 3.2 + (Math.abs(cx) + Math.abs(cz) <= 120 ? 6.4 : 0);
      makeBuilding(scene, B, rng, cx + ox, cz + oz, w, d, h, faceFor(oz));
      addBox(cx + ox, cz + oz, w, d);
    }
  }

  for (let p = -150; p <= 150; p += 30) {
    for (const [x, z] of [[p + 15, -WORLD_HALF - 16], [p + 15, WORLD_HALF + 16], [-WORLD_HALF - 16, p + 15], [WORLD_HALF + 16, p + 15]]) addTree(x, z);
  }

  B.flush(scene);

  // Clouds drift slowly (moved in the main loop)
  const clouds = [];
  const cloudM = mat('#ffffff', { emissive: '#c8c8c8', flatShading: true });
  for (let i = 0; i < 16; i++) {
    const c = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(6 + rng() * 5, 0), cloudM);
      puff.position.set(k * 7 - 10, rng() * 3, rng() * 5);
      c.add(puff);
    }
    c.position.set((rng() - 0.5) * 700, 85 + rng() * 40, (rng() - 0.5) * 700);
    scene.add(c); clouds.push(c);
  }

  // World edge walls (invisible) so cars stay in town
  const E = WORLD_HALF + 10;
  colliders.push({ minX: -E - 5, maxX: -E, minZ: -E - 5, maxZ: E + 5 });
  colliders.push({ minX: E, maxX: E + 5, minZ: -E - 5, maxZ: E + 5 });
  colliders.push({ minX: -E - 5, maxX: E + 5, minZ: -E - 5, maxZ: -E });
  colliders.push({ minX: -E - 5, maxX: E + 5, minZ: E, maxZ: E + 5 });

  return { colliders, smalls, beacons, clouds };
}

// ---------- Coin pickups ----------
export function buildPickups(scene, count = 30) {
  const coinGeo = new THREE.CylinderGeometry(1, 1, 0.3, 20);
  const coinMat = new THREE.MeshLambertMaterial({ color: '#ffd23f', emissive: '#7a5a00' });
  const pickups = [];
  const rng = seeded(99);
  const spot = () => {
    for (;;) {
      const along = (rng() * 2 - 1) * (WORLD_HALF - 4);
      const line = ROAD_LINES[Math.floor(rng() * ROAD_LINES.length)];
      const off = (rng() < 0.5 ? -1 : 1) * 3;
      const [x, z] = rng() < 0.5 ? [along, line + off] : [line + off, along];
      if (!STATIONS.some((s) => Math.hypot(x - s.pad.x, z - s.pad.z) < 12)) return [x, z];
    }
  };
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(coinGeo, coinMat);
    m.rotation.x = Math.PI / 2;
    const [x, z] = spot();
    m.position.set(x, 1.4, z);
    m.castShadow = true;
    scene.add(m);
    pickups.push({ mesh: m, x, z, respawnAt: 0, spot });
  }
  return pickups;
}
