// The 3D town: ground, roads, sidewalks, blocks, buildings, trees, stations, scenery.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCarMesh } from './car.js';
import { Foliage } from './foliage.js';
import { pbrMat, normalOnly } from './textures.js';
import { Downtown, kitReady } from './buildings.js';
import { NearInstances } from './props.js';
import { npcKeys } from './models.js';
import { PROPS } from './streetprops.js';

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
  { id: 'garageE', name: 'East Garage', type: 'garage', price: 600, block: [120, 60], color: '#6d4c41', icon: '🅿️' },
  { id: 'garageS', name: 'South Garage', type: 'garage', price: 900, block: [-60, -120], color: '#6d4c41', icon: '🅿️' },
];
for (const s of STATIONS) s.pad = { x: s.block[0], z: s.block[1] + 17, r: 7 };

const PARKS = [[0, 60], [-120, 0]];
const DIRT = [[120, -120]]; // hill-climb lot
const RESIDENTIAL = [[-120, 60], [-120, 120], [-60, 120], [0, 120], [60, 120]];
const has = (list, cx, cz) => list.some(([a, b]) => a === cx && b === cz);

// Deterministic random so the town looks the same every visit.
function seeded(seed) {
  let t = seed >>> 0;
  return () => { t += 0x6d2b79f5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

// ---------- Elevation ----------
// A river runs east-west across the south of town. Every north-south road crosses it on an arched bridge.
export const RIVER = { z: -60, bank: 12, bed: 7, depth: 2.6, water: -0.75 };
export const BRIDGE = { z0: -78, z1: -42, h: 3.4, half: ROAD_HALF + 1.5 };
export const HILL = { x: 120, z: -120, half: 20 };
const smooth = (e0, e1, v) => { const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
export function hump(z) {
  if (z <= BRIDGE.z0 || z >= BRIDGE.z1) return 0;
  const t = (z - RIVER.z) / ((BRIDGE.z1 - BRIDGE.z0) / 2);
  return BRIDGE.h * Math.cos((t * Math.PI) / 2) ** 2;
}
export function hillAt(x, z) {
  const dx = x - HILL.x, dz = z - HILL.z;
  const edge = Math.max(Math.abs(dx), Math.abs(dz));
  if (edge >= HILL.half) return 0;
  const fade = smooth(HILL.half, HILL.half - 7, edge);
  const big = 9 * Math.exp(-(dx * dx + dz * dz) / (2 * 7.5 * 7.5));
  const bumps = 0.7 * (Math.sin(dx * 0.55) * Math.sin(dz * 0.5) + 1);
  return (big + bumps) * fade;
}
// The town sits on a tropical island: beaches all around, then the ocean. A lush peak rises to the north.
export const ISLAND = { town: 180, beachEnd: 212, sea: 236, peak: { x: 40, z: 330, r: 150, h: 70 } };
const roundedD = (x, z) => { const p = 6; return Math.pow(Math.pow(Math.abs(x), p) + Math.pow(Math.abs(z), p), 1 / p); };
// Ground height where cars drive.
export function heightAt(x, z) {
  if (z > BRIDGE.z0 && z < BRIDGE.z1) for (const l of ROAD_LINES) if (Math.abs(x - l) <= BRIDGE.half + 1) return hump(z);
  if (roundedD(x, z) > ISLAND.town - 2 && Math.abs(z - RIVER.z) > RIVER.bank) return Math.max(0, terrainY(x, z));
  return hillAt(x, z);
}
// Terrain height: flat town, river valley, beaches sloping into the sea, and the island's peak.
export function terrainY(x, z) {
  const dz = Math.abs(z - RIVER.z);
  const river = dz < RIVER.bed ? -RIVER.depth : dz < RIVER.bank ? -RIVER.depth * (1 - smooth(RIVER.bed, RIVER.bank, dz)) : 0;
  const d = roundedD(x, z);
  const wobble = 6 * Math.sin(Math.atan2(z, x) * 5) + 4 * Math.sin(Math.atan2(z, x) * 11 + 1);
  const beach = -3.2 * smooth(ISLAND.beachEnd + wobble, ISLAND.sea + 14 + wobble, d) - 0.25 * smooth(ISLAND.town, ISLAND.beachEnd, d);
  const pk = ISLAND.peak, pd = Math.hypot(x - pk.x, z - pk.z);
  const peak = pk.h * Math.exp(-(pd * pd) / (2 * (pk.r * 0.42) ** 2)) * smooth(150, 230, z) * (1 + 0.08 * Math.sin(x * 0.05) * Math.cos(z * 0.04));
  const far = -6 * smooth(420, 560, Math.hypot(x, z));
  return river * smooth(ISLAND.beachEnd + 30, ISLAND.beachEnd, d) + Math.max(beach + far, peak > 1 ? peak - 0.5 : beach + far) ;
}
// 0 = grass, 1 = sand
function sandAt(x, z, y) {
  const d = roundedD(x, z);
  if (y > 4) return 0;
  return Math.max(smooth(ISLAND.town + 4, ISLAND.town + 14, d), smooth(RIVER.bank + 6, RIVER.bank, Math.abs(z - RIVER.z)) * 0.8);
}

export function isRoad(x, z) {
  const lim = WORLD_HALF + ROAD_HALF + SIDEWALK;
  if (Math.abs(x) > lim || Math.abs(z) > lim) return false;
  const edge = ROAD_HALF + SIDEWALK;
  for (const l of ROAD_LINES) if (Math.abs(x - l) <= edge || Math.abs(z - l) <= edge) return true;
  for (const s of STATIONS) {
    const wide = s.type === 'home' ? [-13, 21] : [-9, 9];
    if (x - s.pad.x >= wide[0] && x - s.pad.x <= wide[1] && z >= s.pad.z - 8 && z <= s.block[1] + 30) return true;
  }
  return false;
}

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0, ...extra });

// Small procedural textures so big flat surfaces don't look like plastic.
function noiseTex(base, spots, { size = 128, count = 900, tile = null, repeat = 1, seed = 7 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, size, size);
  const r = seeded(seed);
  for (let i = 0; i < count; i++) {
    x.fillStyle = spots[Math.floor(r() * spots.length)];
    x.globalAlpha = 0.25 + r() * 0.5;
    const w = 1 + r() * 2.5;
    x.fillRect(r() * size, r() * size, w, w);
  }
  x.globalAlpha = 1;
  if (tile) { x.strokeStyle = tile; x.lineWidth = 2; x.strokeRect(1, 1, size - 2, size - 2); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.repeat.set(repeat, repeat);
  return t;
}
// A 14 m x 14 m tile of worn road: tire tracks along the lanes, cracks, patches and oil stains.
function roadTile(vertical) {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'); const r = seeded(vertical ? 41 : 42);
  x.fillStyle = '#585c62'; x.fillRect(0, 0, N, N);
  for (let i = 0; i < 9000; i++) { const v = 70 + r() * 40; x.fillStyle = `rgb(${v},${v + 2},${v + 6})`; x.globalAlpha = 0.35; const w = 1 + r() * 2; x.fillRect(r() * N, r() * N, w, w); }
  x.globalAlpha = 1;
  // darker worn tire tracks: two per lane (lanes are each side of the middle)
  for (const t of [0.17, 0.33, 0.67, 0.83]) {
    const g = x.createLinearGradient(0, t * N - 22, 0, t * N + 22);
    g.addColorStop(0, 'rgba(30,32,36,0)'); g.addColorStop(0.5, 'rgba(30,32,36,0.38)'); g.addColorStop(1, 'rgba(30,32,36,0)');
    x.fillStyle = g; x.fillRect(0, t * N - 22, N, 44);
  }
  // patches
  for (let i = 0; i < 3; i++) { x.fillStyle = `rgba(40,42,46,${0.25 + r() * 0.2})`; x.fillRect(r() * N, r() * N, 40 + r() * 90, 20 + r() * 50); }
  // cracks
  x.strokeStyle = 'rgba(25,25,28,0.7)'; x.lineWidth = 1.5;
  for (let i = 0; i < 7; i++) { let px = r() * N, py = r() * N; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += (r() - 0.5) * 40; py += (r() - 0.3) * 30; x.lineTo(px, py); } x.stroke(); }
  // oil stains in the middle of the lanes
  for (let i = 0; i < 4; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 22); g.addColorStop(0, 'rgba(20,20,22,0.45)'); g.addColorStop(1, 'rgba(20,20,22,0)'); x.save(); x.translate(r() * N, (r() < 0.5 ? 0.25 : 0.75) * N); x.fillStyle = g; x.fillRect(-22, -22, 44, 44); x.restore(); }
  let out = c;
  if (vertical) { // rotate 90° so the tracks run along z
    out = document.createElement('canvas'); out.width = out.height = N;
    const y = out.getContext('2d'); y.translate(N / 2, N / 2); y.rotate(Math.PI / 2); y.drawImage(c, -N / 2, -N / 2);
  }
  const t = new THREE.CanvasTexture(out); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function slabTile() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'); const r = seeded(77);
  x.fillStyle = '#c9c5bc'; x.fillRect(0, 0, N, N);
  for (let i = 0; i < 2500; i++) { const v = 180 + r() * 40; x.fillStyle = `rgb(${v},${v - 3},${v - 9})`; x.globalAlpha = 0.4; x.fillRect(r() * N, r() * N, 2, 2); }
  x.globalAlpha = 1;
  for (let i = 0; i < 5; i++) { x.fillStyle = `rgba(120,110,95,${0.08 + r() * 0.1})`; x.beginPath(); x.arc(r() * N, r() * N, 8 + r() * 25, 0, 7); x.fill(); }
  x.strokeStyle = '#9d988f'; x.lineWidth = 3; x.strokeRect(0, 0, N, N); x.beginPath(); x.moveTo(N / 2, 0); x.lineTo(N / 2, N); x.moveTo(0, N / 2); x.lineTo(N, N / 2); x.lineWidth = 1.5; x.stroke();
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function stopTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d'); x.fillStyle = 'rgba(0,0,0,0)'; x.fillRect(0, 0, 256, 128);
  x.fillStyle = '#f2f2ee'; x.font = 'bold 110px Arial Narrow, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.save(); x.scale(1, 1.4); x.fillText('STOP', 128, 46); x.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function grassTile() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'); const r = seeded(3);
  x.fillStyle = '#4a9a3a'; x.fillRect(0, 0, N, N);
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(${50 + r() * 40},${120 + r() * 45},${35 + r() * 20},0.35)`; x.beginPath(); x.arc(r() * N, r() * N, 10 + r() * 30, 0, 7); x.fill(); }
  for (let i = 0; i < 6000; i++) { const g = 100 + r() * 70; x.fillStyle = `rgba(${g * 0.5},${g},${g * 0.35},0.55)`; x.fillRect(r() * N, r() * N, 1, 2 + r() * 2); }
  for (let i = 0; i < 3; i++) { x.fillStyle = 'rgba(140,120,70,0.1)'; x.beginPath(); x.arc(r() * N, r() * N, 6 + r() * 12, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// Wall textures are grey-scale so each building can tint them with its own color.
function wallTile(kind) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'); const r = seeded(kind.length * 13);
  if (kind === 'brick') {
    x.fillStyle = '#b9b9b9'; x.fillRect(0, 0, N, N);
    const bh = 16, bw = 42;
    for (let row = 0; row < N / bh; row++) for (let col = -1; col < N / bw + 1; col++) {
      const v = 200 + r() * 55; x.fillStyle = `rgb(${v},${v},${v})`;
      x.fillRect(col * bw + (row % 2) * bw / 2 + 2, row * bh + 2, bw - 3, bh - 3);
    }
  } else if (kind === 'siding') {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, N, N);
    for (let y = 0; y < N; y += 21) { x.fillStyle = 'rgba(0,0,0,0.16)'; x.fillRect(0, y, N, 3); x.fillStyle = 'rgba(255,255,255,0.5)'; x.fillRect(0, y + 3, N, 2); }
  } else {
    x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, N, N);
    for (let i = 0; i < 5000; i++) { const v = 200 + r() * 55; x.fillStyle = `rgba(${v},${v},${v},0.6)`; x.fillRect(r() * N, r() * N, 2, 2); }
    for (let i = 0; i < 8; i++) { x.fillStyle = 'rgba(0,0,0,0.05)'; x.fillRect(0, r() * N, N, 6 + r() * 20); }
  }
  for (let i = 0; i < 6; i++) { x.fillStyle = 'rgba(0,0,0,0.05)'; x.beginPath(); x.arc(r() * N, N - r() * 40, 20 + r() * 40, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const TEX = {};
// Poly Haven photo textures (CC0); fall back to the drawn texture if the file can't load.
function photoTex(file, fallback) {
  const loader = new THREE.TextureLoader();
  const t = loader.load(file, undefined, undefined, () => { t.source.data = fallback().image; t.source.needsUpdate = true; });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function tex(name) {
  if (TEX[name]) return TEX[name];
  if (name === 'grassPhoto') TEX[name] = photoTex('textures/leafy_grass_diffuse_1k.jpg', grassTile);
  if (name === 'sandPhoto') TEX[name] = photoTex('textures/coast_sand_01_diffuse_1k.jpg', () => noiseTex('#d9c49a', ['#cbb184', '#e6d5ad'], { count: 1500 }));
  if (name === 'asphalt') TEX[name] = noiseTex('#4b5058', ['#3c4047', '#5c616a', '#6b7079', '#353840'], { count: 1400 });
  if (name === 'grass') TEX[name] = grassTile();
  if (name === 'brick') TEX[name] = wallTile('brick');
  if (name === 'stucco') TEX[name] = wallTile('stucco');
  if (name === 'siding') TEX[name] = wallTile('siding');
  if (name === 'roadX') TEX[name] = roadTile(false);
  if (name === 'roadZ') TEX[name] = roadTile(true);
  if (name === 'slab') TEX[name] = slabTile();
  if (name === 'sidewalk') TEX[name] = noiseTex('#cbc8c1', ['#bdb9b1', '#d6d3cc'], { count: 300, tile: '#aaa69e', seed: 5 });
  if (name === 'dirt') TEX[name] = noiseTex('#b08a5a', ['#9c784c', '#c29c6a', '#8a6a42'], { count: 1400, seed: 9 });
  if (name === 'lot') TEX[name] = noiseTex('#8c9199', ['#7d828a', '#9aa0a8'], { count: 900, seed: 11 });
  return TEX[name];
}
function texMat(name, repeatX, repeatY = repeatX, extra = {}) {
  const base = tex(name);
  const t = base.clone(); t.repeat.set(repeatX, repeatY); // clones share the image, so they update when it loads
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.92, metalness: 0, ...extra });
}

// ---------- Batcher: merges thousands of small static pieces into a few meshes ----------
class Batcher {
  constructor() { this.groups = new Map(); this.tmp = new THREE.Object3D(); }
  add(geo, key, matFn, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, order = 'XYZ' } = {}) {
    this.tmp.position.set(x, y, z); this.tmp.rotation.set(rx, ry, rz, order); this.tmp.scale.set(sx, sy, sz);
    this.tmp.updateMatrix();
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(this.tmp.matrix);
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!this.groups.has(key)) this.groups.set(key, { mat: matFn(), geos: [] });
    this.groups.get(key).geos.push(g);
  }
  box(w, h, d, key, matFn, o) { this.add(new THREE.BoxGeometry(w, h, d), key, matFn, o); }
  // Bake every mesh of a group (already positioned) into the batch, sharing materials by color.
  bake(group) {
    group.updateMatrixWorld(true);
    group.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      let hidden = false; for (let p = o; p; p = p.parent) if (!p.visible) hidden = true;
      if (hidden) return; // e.g. the nitro flame
      const m = o.material;
      const key = 'bk' + m.type + m.color.getHexString() + (m.emissive ? m.emissive.getHexString() : '') + (m.transparent ? 't' : '');
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
      if (!g.attributes.uv) return;
      if (!this.groups.has(key)) this.groups.set(key, { mat: m, geos: [] });
      this.groups.get(key).geos.push(g);
    });
  }
  flush(scene) {
    for (const [key, { mat: m, geos }] of this.groups.entries()) {
      for (let i = 0; i < geos.length; i += 4000) {
        const merged = mergeGeometries(geos.slice(i, i + 4000), false);
        if (!merged) continue;
        const mesh = new THREE.Mesh(merged, m); mesh.name = 'batch:' + key;
        mesh.castShadow = true; mesh.receiveShadow = true;
        scene.add(mesh);
      }
    }
    this.groups.clear();
  }
}
const M = {
  sidewalk: () => pbrMat('concrete_pavers_02', 18, 18, { color: '#e8e4dc' }), curb: () => pbrMat('brushed_concrete', 12, 0.4, { color: '#d9d6cf', roughness: 0.95 }), white: () => mat('#f4f4f4'), dash: () => mat('#f5d042'),
  pole: () => mat('#3c4047'), lamp: () => mat('#fff3c4', { emissive: '#c9a84a' }), hydrant: () => mat('#d62828'),
  win: () => new THREE.MeshStandardMaterial({ color: '#557ea8', roughness: 0.1, metalness: 0.45 }), winLit: () => mat('#ffe8a3', { emissive: '#5c4a10' }), door: () => mat('#5d4037'),
  frame: () => mat('#e9e4da'), roofGrey: () => mat('#6d6d6d'), ac: () => mat('#b0b7bf'), wood: () => mat('#8d6e4f'),
  fence: () => mat('#f2efe8'), path: () => mat('#d9c7a1'), bench: () => mat('#8a5a3b'), metal: () => mat('#505860'),
  water: () => new THREE.MeshStandardMaterial({ color: '#4fc3f7', roughness: 0.1, metalness: 0.2 }), stone: () => mat('#cfcac0'), dirt: () => mat('#b08a5a'),
  edge: () => mat('#f4f4f4'), bush: () => mat('#3f8f45', { flatShading: true }), bin: () => mat('#2e5e4e'), glassP: () => new THREE.MeshStandardMaterial({ color: '#a8d8f0', transparent: true, opacity: 0.45, roughness: 0.05, metalness: 0.3 }),
  red: () => mat('#d32f2f'), yellowM: () => mat('#fbc02d'), blueM: () => mat('#1e88e5'), sand: () => mat('#e8d39a'),
  tire: () => mat('#222222'), mail: () => mat('#2f5f9e'),
  shingle: () => pbrMat('clay_roof_tiles_02', 0.4, 0.4), shingle2: () => pbrMat('grey_roof_tiles', 0.4, 0.4), shingle3: () => pbrMat('clay_roof_tiles_02', 0.4, 0.4, { color: '#e0a080' }),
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
  return new THREE.Mesh(new THREE.PlaneGeometry(width, width * 96 / 512), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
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

// ---------- 3D grass tufts (lightweight: 4 triangles each, thousands of them) ----------
function bladeTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const x = c.getContext('2d'); x.clearRect(0, 0, 128, 128);
  const r = seeded(5);
  for (let i = 0; i < 38; i++) {
    const bx = 8 + r() * 112, h = 50 + r() * 76, lean = (r() - 0.5) * 30;
    const g = 125 + r() * 45;
    x.strokeStyle = `rgb(${Math.round(g * 0.5)},${Math.round(g)},${Math.round(g * 0.33)})`;
    x.lineWidth = 2 + r() * 2.5; x.lineCap = 'round';
    x.beginPath(); x.moveTo(bx, 128); x.quadraticCurveTo(bx + lean * 0.3, 128 - h * 0.6, bx + lean, 128 - h); x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function buildGrass(scene, spots) {
  const geo = new THREE.BufferGeometry();
  const w = 1.0, h = 0.62;
  const pos = [], uv = [];
  for (const a of [0, Math.PI / 2]) {
    const cx = Math.cos(a) * w / 2, cz = Math.sin(a) * w / 2;
    pos.push(-cx, 0, -cz, cx, 0, cz, cx, h, cz, -cx, 0, -cz, cx, h, cz, -cx, h, -cz);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const n = new Float32Array(pos.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; // light them like the ground
  geo.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  // Real grass clumps cut from Poly Haven's grass_medium_01 texture: 4 kinds + 1 with flowers
  const atlas = new THREE.TextureLoader().load('textures/foliage/grass_atlas.png', undefined, undefined, () => { mat.map = bladeTexture(); mat.needsUpdate = true; slots = 1; });
  atlas.colorSpace = THREE.SRGBColorSpace;
  let slots = 5;
  const mat = new THREE.MeshStandardMaterial({ map: atlas, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 });
  const clump = new Float32Array(spots.length);
  spots.forEach((_, i) => { const f = Math.abs(Math.sin(i * 91.7)); clump[i] = f < 0.08 ? 4 : Math.floor(f * 4.99) % 4; });
  geo.setAttribute('clump', new THREE.InstancedBufferAttribute(clump, 1));
  const uTime = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute float clump;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv.x = (vMapUv.x + clump) / 5.0;\n#endif')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sway = sin(uTime * 1.8 + wp.x * 0.35 + wp.z * 0.27) * 0.18 * position.y;
        transformed.x += sway; transformed.z += sway * 0.6;`);
  };
  const inst = new THREE.InstancedMesh(geo, mat, spots.length);
  inst.name = 'grassTufts';
  const d = new THREE.Object3D();
  spots.forEach(([x, z, y, s], i) => { d.position.set(x, y, z); d.rotation.set(0, (i * 2.399) % 6.283, 0); d.scale.set(s, s * (0.8 + ((i * 7) % 5) * 0.1), s); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); });
  inst.receiveShadow = true; inst.frustumCulled = false;
  scene.add(inst);
  return uTime;
}

// A feather-shaped palm frond: a textured strip that arches up and droops at the tip.
let FROND_TEX = null;
function frondTexture() {
  if (FROND_TEX) return FROND_TEX;
  const c = document.createElement('canvas'); c.width = 128; c.height = 512;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 128, 512);
  x.strokeStyle = '#4b6b2a'; x.lineWidth = 5; x.beginPath(); x.moveTo(64, 512); x.lineTo(64, 0); x.stroke();
  for (let y = 500; y > 8; y -= 9) {
    const t = y / 512, len = 58 * Math.sin(Math.PI * Math.min(1, (1 - t) * 1.1 + 0.08));
    for (const sd of [-1, 1]) {
      x.strokeStyle = `rgb(${50 + Math.random() * 30},${120 + Math.random() * 40},${40 + Math.random() * 20})`;
      x.lineWidth = 4; x.beginPath(); x.moveTo(64, y); x.quadraticCurveTo(64 + sd * len * 0.6, y - 6, 64 + sd * len, y - 22); x.stroke();
    }
  }
  FROND_TEX = new THREE.CanvasTexture(c); FROND_TEX.colorSpace = THREE.SRGBColorSpace;
  return FROND_TEX;
}
const frondMat = () => new THREE.MeshStandardMaterial({ map: frondTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
function frondGeo(len, droop) {
  const g = new THREE.PlaneGeometry(1.6, len, 1, 8);
  g.translate(0, len / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / len;           // 0 at the trunk, 1 at the tip
    const along = t * len * Math.cos(droop * t);
    const height = Math.sin(0.6 - droop * 1.8 * t) * t * len * 0.55;
    p.setXYZ(i, p.getX(i) * (1 - t * 0.5), height, along); // lie it out along +z, arching then drooping
  }
  g.computeVertexNormals();
  return g;
}

// Palm tree: a gently curving trunk and drooping fronds (static, baked)
let FOLIAGE = null; // set by buildWorld
function addPalm(B, rng, x, z, colliders, baseY = 0) { FOLIAGE.add('palm', x, z, baseY + 0.05, 0.9 + rng() * 0.3); }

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

function makeBuilding(scene, B, rng, x, z, w, d, h, faceZ, shopName = null) {
  if (DT) return makeKitBuilding(scene, B, rng, x, z, w, d, h, faceZ, shopName);
  const colors = ['#e8d5b7', '#c9d6df', '#f2c6b4', '#d6e5c3', '#f0e2a8', '#d9c2e8', '#bfc9ca', '#f7f1e3', '#e3b7a0', '#a9c4d8'];
  const kind = rng() < 0.45 ? 'brick' : 'stucco';
  const tint = kind === 'brick' ? ['#b5654a', '#a0553f', '#c07a5a', '#8e4b3a', '#b88a6a'][Math.floor(rng() * 5)] : colors[Math.floor(rng() * colors.length)];
  const wallMat = kind === 'brick'
    ? pbrMat('brick_wall_02', w / 3, h / 3, { color: ['#ffffff', '#f2e0d6', '#e8d2c0', '#fff4ec'][Math.floor(rng() * 4)] })
    : pbrMat('white_stucco_02', w / 4, h / 4, { color: tint, normalScale: 0.8 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.set(x, h / 2, z); body.castShadow = true; body.receiveShadow = true;
  scene.add(body);
  addWindows(B, rng, x, z, w, d, h, h < 7 ? 3.6 : 2.2);
  B.box(w + 0.3, 0.6, d + 0.3, 'base', () => mat('#8f8a80'), { x, y: 0.3, z }); // stone base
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
  if (h < 10 || rng() < 0.5 || shopName) {
    const awn = ['#e63946', '#2a9d8f', '#f4a261', '#457b9d', '#8338ec'][Math.floor(rng() * 5)];
    const aw = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w - 1, 8), 0.25, 1.8), mat(awn));
    aw.position.set(x, 3.3, z + faceZ * (d / 2 + 0.9)); aw.rotation.x = faceZ * 0.25; aw.castShadow = true;
    scene.add(aw);
    if (shopName) {
      const sg = signMesh(shopName, '#fffdf5', awn, 6);
      sg.position.set(x, 4.5, z + faceZ * (d / 2 + 0.07)); if (faceZ < 0) sg.rotation.y = Math.PI;
      scene.add(sg);
      // shop windows
      for (const ox of [-2.6, 2.6]) B.box(2.2, 1.8, 0.14, 'shopwin', () => new THREE.MeshStandardMaterial({ color: '#9fd3f5', roughness: 0.05, metalness: 0.6 }), { x: x + ox, y: 1.6, z: z + faceZ * (d / 2 + 0.06) });
    }
  }
  // bushes along the front
  for (let i = 0; i < 3; i++) FOLIAGE.add('bush', x - w / 2 + 1 + rng() * (w - 2), z + faceZ * (d / 2 + 1.0), 0.12, 0.6);
}


// Realistic version: plaster facade with real windows/doors from the Poly Haven kit.
let DT = null;
let STREET = null; // street furniture drawn near the camera (Poly Haven props)
const prop = (key, x, y, z, ry = 0, sc = 1) => STREET && STREET.place(key, x, y, z, ry, sc);
function makeKitBuilding(scene, B, rng, x, z, w, d, h, faceZ, shopName) {
  const faceX = Math.sign(x - Math.round(x / 60) * 60) || 1; // the side street this corner building also faces
  const top = DT.add(x, z, w, d, h, faceZ, faceX, rng, shopName);
  const H = top - 0.75;
  B.box(w - 0.1, 0.5, d - 0.1, 'roofGrey', M.roofGrey, { x, y: H + 0.25, z });
  const units = 1 + Math.floor(rng() * 3);
  for (let i = 0; i < units; i++) {
    const ax = x + (rng() - 0.5) * (w - 4), az = z + (rng() - 0.5) * (d - 4);
    B.box(1.8, 1.1, 1.6, 'ac', M.ac, { x: ax, y: H + 1.05, z: az });
    B.add(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 14), 'roofGrey', M.roofGrey, { x: ax, y: H + 1.63, z: az });
  }
  if (h > 14 && rng() < 0.5) {
    const tx = x + w / 4, tz = z - d / 4;
    for (const [ox, oz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) B.box(0.2, 2.2, 0.2, 'wood', M.wood, { x: tx + ox, y: H + 1.6, z: tz + oz });
    B.add(new THREE.CylinderGeometry(1.4, 1.4, 2.2, 14), 'wood', M.wood, { x: tx, y: H + 3.8, z: tz });
    B.add(new THREE.ConeGeometry(1.6, 1.2, 14), 'roofGrey', M.roofGrey, { x: tx, y: H + 5.5, z: tz });
  }
  if (shopName) {
    const awn = ['#c0392b', '#1f7a6d', '#d9822b', '#2c5d87', '#5b3a8c'][Math.floor(rng() * 5)];
    const fz = z + faceZ * (d / 2);
    const aw = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w - 1.5, 9), 0.12, 1.6), mat(awn));
    aw.position.set(x, 3.05, fz + faceZ * 0.8); aw.rotation.x = faceZ * 0.3; aw.castShadow = true;
    scene.add(aw);
    const sg = signMesh(shopName, '#fffdf5', awn, 5);
    sg.position.set(x, 3.6, fz + faceZ * 0.1); sg.scale.setScalar(0.8); if (faceZ < 0) sg.rotation.y = Math.PI;
    scene.add(sg);
  }
  for (let i = 0; i < 2; i++) FOLIAGE.add('bush', x - w / 2 + 1.5 + rng() * (w - 3), z + faceZ * (d / 2 + 0.9), 0.12, 0.5);
  // Street furniture: planters by the door, café tables and a chalkboard at food shops,
  // barrels and trash bags round the back.
  const fz = z + faceZ * (d / 2), ry = faceZ > 0 ? 0 : Math.PI;
  for (const ox of [-2.3, 2.3]) prop('planter', x + ox, 0.12, fz + faceZ * 0.45, ry + Math.PI / 2);
  if (shopName && /PIZZA|BAKERY|ICE CREAM|CAFE|TACOS|CANDY/.test(shopName)) {
    prop('chalkboard', x + 3.8, 0.12, fz + faceZ * 1.6, ry + 0.4);
    for (const ox of [-5.5, -3.4]) if (Math.abs(ox) < w / 2 - 0.5) prop('cafe', x + ox, 0.12, fz + faceZ * 1.9, ry);
  }
  const bz = z - faceZ * (d / 2 + 0.7), bx = x + (rng() - 0.5) * (w - 4);
  prop('barrel', bx, 0.12, bz, rng() * 6);
  prop('trashbag', bx + 1.1, 0.12, bz + (rng() - 0.5) * 0.4, rng() * 6);
  if (rng() < 0.5) prop('trashbag', bx + 1.7, 0.12, bz - 0.3, rng() * 6, 0.85);
}

function makeSmallHouse(scene, B, rng, x, z, faceZ) {
  const w = 8 + Math.floor(rng() * 3), d = 7 + Math.floor(rng() * 2), h = 3.6 + rng() * 0.8;
  const colors = ['#f4e1c1', '#cfe8ff', '#ffd6d6', '#d9f2d0', '#fff3b0', '#e2d4f7', '#ffffff'];
  const sidingColor = new THREE.Color(colors[Math.floor(rng() * colors.length)]).multiplyScalar(1.9); // the photo is dark weathered wood
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), pbrMat('weathered_plank_siding', w / 2.5, h / 2.5, { color: sidingColor }));
  body.position.set(x, h / 2, z); body.castShadow = true; body.receiveShadow = true; scene.add(body);
  B.box(w + 0.2, 0.5, d + 0.2, 'base', () => mat('#8f8a80'), { x, y: 0.25, z }); // foundation
  // front steps and a low retaining wall along the front yard
  B.box(2, 0.25, 1.2, 'stone', M.stone, { x, y: 0.12, z: z + faceZ * (d / 2 + 0.6) });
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
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 2, h - 2.5, 0.3), new THREE.MeshStandardMaterial({ color: '#7fb3d5', transparent: true, opacity: 0.6, roughness: 0.05, metalness: 0.5 }));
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
  } else if (st.type === 'garage') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 7, d), mat('#d7ccc8'));
    base.position.y = 3.5; base.castShadow = true; base.receiveShadow = true; g.add(base);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.6, d + 0.6), mat('#5d4037')); roof.position.y = 7.3; g.add(roof);
    for (const ox of [-6.5, 0, 6.5]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.6, 0.2), mat('#eceff1')); door.position.set(ox, 2.3, d / 2 + 0.05); g.add(door);
      for (let r = 0; r < 5; r++) { const ln = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.06, 0.24), mat('#b0bec5')); ln.position.set(ox, 0.6 + r * 0.9, d / 2 + 0.06); g.add(ln); }
    }
    const sign = signMesh(st.name.toUpperCase(), '#5d4037', '#ffffff', 12); sign.position.set(0, 6.0, d / 2 + 0.12); g.add(sign);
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

function makeBoat(scene, x, z, color) {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 5), mat(color)); hull.position.y = 0.2; hull.castShadow = true; g.add(hull);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.6, 4), mat(color)); bow.rotation.set(Math.PI / 2, Math.PI / 4, 0); bow.scale.set(1, 1, 0.55); bow.position.set(0, 0.2, 3.2); g.add(bow);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2, 0.2, 0.6), mat('#f5f5f5')); seat.position.set(0, 0.5, -0.5); g.add(seat);
  g.position.set(x, RIVER.water, z); g.rotation.y = Math.random() * 0.6 - 0.3;
  scene.add(g);
  return g;
}

// An arched bridge carrying the north-south road at x = l over the river.
function buildBridge(scene, B, l) {
  const W = BRIDGE.half * 2, L = BRIDGE.z1 - BRIDGE.z0, segs = 36;
  const geo = new THREE.PlaneGeometry(W, L, 1, segs);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, hump(p.getZ(i) + RIVER.z) + 0.03);
  geo.computeVertexNormals();
  const deck = new THREE.Mesh(geo, texMat('roadZ', W / (ROAD_HALF * 2), L / 14));
  deck.position.set(l, 0, RIVER.z); deck.receiveShadow = true; deck.castShadow = true; scene.add(deck);
  // underside (so it reads as a thick bridge from the riverbank)
  const under = new THREE.Mesh(geo.clone(), mat('#9e9a92', { side: THREE.BackSide }));
  under.position.set(l, -0.9, RIVER.z); scene.add(under);
  const step = L / segs;
  for (let k = 0; k < segs; k++) {
    const z1 = BRIDGE.z0 + k * step, z2 = z1 + step, y1 = hump(z1), y2 = hump(z2);
    const len = Math.hypot(step, y2 - y1), rx = -Math.atan2(y2 - y1, step), zm = (z1 + z2) / 2, ym = (y1 + y2) / 2;
    for (const sd of [1, -1]) {
      B.box(0.5, 1.0, len + 0.05, 'stone', M.stone, { x: l + sd * (BRIDGE.half + 0.25), y: ym - 0.35, z: zm, rx });            // side wall
      B.box(0.22, 0.14, len + 0.05, 'pole', M.pole, { x: l + sd * (BRIDGE.half + 0.2), y: ym + 1.05, z: zm, rx });            // top rail
      if (k % 2 === 0) B.box(0.12, 0.9, 0.12, 'pole', M.pole, { x: l + sd * (BRIDGE.half + 0.2), y: ym + 0.55, z: zm });     // posts
      B.box(0.25, 0.02, len, 'edge', M.edge, { x: l + sd * (ROAD_HALF - 0.5), y: ym + 0.06, z: zm, rx });                   // lane edge
    }
    if (k % 3 === 0) B.box(0.4, 0.02, len, 'dash', M.dash, { x: l, y: ym + 0.065, z: zm, rx });
  }
  // stone piers and an arch underneath
  for (const pz of [RIVER.z - 6, RIVER.z + 6]) B.box(W - 2, hump(pz) + RIVER.depth - 0.6, 2.2, 'stone', M.stone, { x: l, y: (hump(pz) - 0.9 - RIVER.depth) / 2, z: pz });
  // lamps on the bridge
  for (const sd of [1, -1]) {
    const lz = RIVER.z + sd * 8;
    B.add(new THREE.CylinderGeometry(0.12, 0.14, 4, 8), 'pole', M.pole, { x: l + sd * (BRIDGE.half + 0.2), y: hump(lz) + 2.6, z: lz });
    B.add(new THREE.SphereGeometry(0.4, 10, 8), 'lamp', M.lamp, { x: l + sd * (BRIDGE.half + 0.2), y: hump(lz) + 4.7, z: lz });
  }
}

const faceFor = (oz) => (oz >= 0 ? 1 : -1); // buildings face the nearest road

export function buildWorld(scene, renderer) {
  const foliage = new Foliage(scene, renderer);
  FOLIAGE = foliage;
  DT = kitReady() ? new Downtown() : null;
  STREET = new NearInstances(100);
  for (const [k, g] of Object.entries(PROPS)) STREET.addModel(k, g);
  const prng = seeded(4242); // separate random stream so props don't shift the rest of the town
  const rng = seeded(20261202);
  const B = new Batcher();
  const colliders = [];
  const smalls = [];
  const boats = [];
  const wires = [];
  const plantSpots = []; // [x, z, y] where tropical undergrowth goes

  // Ground and far mountains
  const tgeo = new THREE.PlaneGeometry(1400, 1400, 240, 240);
  tgeo.rotateX(-Math.PI / 2);
  const tp = tgeo.attributes.position;
  const sandA = new Float32Array(tp.count);
  for (let i = 0; i < tp.count; i++) { const x = tp.getX(i), z = tp.getZ(i), y = terrainY(x, z); tp.setY(i, y); sandA[i] = sandAt(x, z, y); }
  tgeo.setAttribute('sand', new THREE.BufferAttribute(sandA, 1));
  tgeo.computeVertexNormals();
  // Grass and sand photo textures, blended per vertex
  const groundMat = texMat('grass', 160, 160);
  const sandTex = tex('sandPhoto');
  groundMat.onBeforeCompile = (sh) => {
    sh.uniforms.sandMap = { value: sandTex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float sand;\nvarying float vSand;\nvarying vec2 vWorldXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSand = sand;\nvWorldXZ = (modelMatrix * vec4(position,1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D sandMap;\nvarying float vSand;\nvarying vec2 vWorldXZ;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nvec3 sandC = texture2D(sandMap, vWorldXZ / 6.0).rgb;\ndiffuseColor.rgb = mix(diffuseColor.rgb, sandC, clamp(vSand, 0.0, 1.0));');
  };
  const ground = new THREE.Mesh(tgeo, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);
  // One big sea: the river and the ocean are the same water
  const waterTex = noiseTex('#2aa8c4', ['#46c3d8', '#1f8fb0', '#7fdcea', '#1a7fa3'], { count: 900, seed: 21 });
  waterTex.repeat.set(220, 220);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ map: waterTex, color: '#ffffff', transparent: true, opacity: 0.93, roughness: 0.06, metalness: 0.3 }));
  water.rotation.x = -Math.PI / 2; water.position.set(0, RIVER.water, 0); scene.add(water);
  // River banks block cars except on bridges
  const xs = [-ISLAND.town - 30, ...ROAD_LINES, ISLAND.town + 30];
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i] + (i === 0 ? 0 : BRIDGE.half), b = xs[i + 1] - (i === xs.length - 2 ? 0 : BRIDGE.half);
    colliders.push({ minX: a, maxX: b, minZ: RIVER.z - RIVER.bank, maxZ: RIVER.z + RIVER.bank, soft: true });
  }
  for (let i = 0; i < 26 * 4; i++) rng(); // (distant islands removed; keep the random sequence the same)

  // Roads with dashed center lines and crosswalks
  const span = (WORLD_HALF + ROAD_HALF + SIDEWALK) * 2;
  const roadMatX = texMat('roadX', span / 14, 1);
  roadMatX.normalMap = normalOnly('asphalt_02', span / 3, ROAD_HALF * 2 / 3); roadMatX.normalScale.set(0.7, 0.7);
  const roadMatZ = texMat('asphalt', ROAD_HALF * 2 / 10, span / 10);
  for (const l of ROAD_LINES) {
    const rx = new THREE.Mesh(new THREE.PlaneGeometry(span, ROAD_HALF * 2), roadMatX);
    rx.rotation.x = -Math.PI / 2; rx.position.set(0, 0.02, l); rx.receiveShadow = true; scene.add(rx);
    const north0 = BRIDGE.z1, north1 = span / 2, south0 = -span / 2, south1 = BRIDGE.z0;
    for (const [z0, z1] of [[south0, south1], [north0, north1]]) {
      const len = z1 - z0;
      const m = texMat('roadZ', 1, len / 14);
      m.normalMap = normalOnly('asphalt_02', ROAD_HALF * 2 / 3, len / 3); m.normalScale.set(0.7, 0.7);
      const rz = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, len), m);
      rz.rotation.x = -Math.PI / 2; rz.position.set(l, 0.021, (z0 + z1) / 2); rz.receiveShadow = true; scene.add(rz);
    }
    buildBridge(scene, B, l);
    for (let p = -WORLD_HALF; p < WORLD_HALF; p += 8) {
      if (ROAD_LINES.some((q) => Math.abs(p + 2 - q) < ROAD_HALF + 6)) continue;
      B.box(4, 0.02, 0.4, 'dash', M.dash, { x: p + 2, y: 0.035, z: l });
      if (p + 2 > BRIDGE.z0 - 2 && p + 2 < BRIDGE.z1 + 2) continue;
      B.box(0.4, 0.02, 4, 'dash', M.dash, { x: l, y: 0.036, z: p + 2 });
    }
  }
  for (const l of ROAD_LINES) {
    for (let i = 0; i < ROAD_LINES.length - 1; i++) {
      const a = ROAD_LINES[i] + ROAD_HALF + 4.5, b = ROAD_LINES[i + 1] - ROAD_HALF - 4.5, mid = (a + b) / 2, len = b - a;
      for (const sd of [1, -1]) {
        B.box(len, 0.02, 0.25, 'edge', M.edge, { x: mid, y: 0.034, z: l + sd * (ROAD_HALF - 0.5) });
        if (ROAD_LINES[i] !== -90) B.box(0.25, 0.02, len, 'edge', M.edge, { x: l + sd * (ROAD_HALF - 0.5), y: 0.034, z: mid });
        else for (const [s0, s1] of [[a, BRIDGE.z0], [BRIDGE.z1, b]]) B.box(0.25, 0.02, s1 - s0, 'edge', M.edge, { x: l + sd * (ROAD_HALF - 0.5), y: 0.034, z: (s0 + s1) / 2 });
      }
      // manhole covers in the lanes
      const along = mid + (prng() - 0.5) * 12, lane = (prng() < 0.5 ? -1 : 1) * 3.4;
      prop('manhole', along, -0.03, l + lane, prng() * 6.28);
      if (ROAD_LINES[i] !== -90) prop('manhole', l - lane, -0.03, mid + (prng() - 0.5) * 12, prng() * 6.28);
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

  // Stop lines with STOP painted before each intersection
  const stopMat = () => new THREE.MeshStandardMaterial({ map: stopTex(), transparent: true, roughness: 0.9, depthWrite: false });
  for (const ix of ROAD_LINES) for (const iz of ROAD_LINES) {
    for (const sd of [1, -1]) {
      // approaching along z (north-south road): right-hand lane is at x = ix - sd*3.5 when heading -sd
      const zl = iz + sd * (ROAD_HALF + 4.6);
      if (!(zl > BRIDGE.z0 - 1 && zl < BRIDGE.z1 + 1)) {
        B.box(6.2, 0.02, 0.5, 'white', M.white, { x: ix - sd * 3.3, y: 0.042, z: zl });
        B.add(new THREE.PlaneGeometry(4.4, 2.2), 'stop', stopMat, { x: ix - sd * 3.4, y: 0.043, z: zl + sd * 2.2, rx: -Math.PI / 2, rz: sd > 0 ? Math.PI : 0 });
      }
      const xl = ix + sd * (ROAD_HALF + 4.6);
      B.box(0.5, 0.02, 6.2, 'white', M.white, { x: xl, y: 0.042, z: iz + sd * 3.3 });
      B.add(new THREE.PlaneGeometry(4.4, 2.2), 'stop', stopMat, { x: xl + sd * 2.2, y: 0.044, z: iz + sd * 3.4, rx: -Math.PI / 2, rz: sd > 0 ? Math.PI / 2 : -Math.PI / 2 });
    }
  }

  // Traffic lights: two poles per intersection, each with a signal for each direction.
  // The six light materials are shared, so changing them switches every signal in town at once.
  const sig = {
    zR: mat('#5a1010'), zY: mat('#5a4a10'), zG: mat('#0f4a1a'),
    xR: mat('#5a1010'), xY: mat('#5a4a10'), xG: mat('#0f4a1a'),
  };
  const sigM = (k) => () => sig[k];
  for (const ix of ROAD_LINES) for (const iz of ROAD_LINES) {
    for (const s of [1, -1]) {
      const px = ix + s * (ROAD_HALF + 2.6), pz = iz + s * (ROAD_HALF + 2.6);
      B.add(new THREE.CylinderGeometry(0.18, 0.22, 6.4, 8), 'pole', M.pole, { x: px, y: 3.2, z: pz });
      // arm over the north-south road (x = ix) with a head facing traffic coming toward this corner
      B.box(ROAD_HALF + 2.6 - 2.5, 0.2, 0.2, 'pole', M.pole, { x: px - s * (ROAD_HALF + 2.6 - 2.5) / 2, y: 6.2, z: pz });
      const hx = ix + s * 2.5;
      B.box(0.9, 2.4, 0.6, 'sigbox', () => mat('#222222'), { x: hx, y: 5.0, z: pz });
      for (const [k, y] of [['zR', 5.75], ['zY', 5.0], ['zG', 4.25]]) B.add(new THREE.SphereGeometry(0.26, 10, 8), k, sigM(k), { x: hx, y, z: pz + s * 0.33 });
      // arm over the east-west road (z = iz)
      B.box(0.2, 0.2, ROAD_HALF + 2.6 - 2.5, 'pole', M.pole, { x: px, y: 6.2, z: pz - s * (ROAD_HALF + 2.6 - 2.5) / 2 });
      const hz = iz + s * 2.5;
      B.box(0.6, 2.4, 0.9, 'sigbox', () => mat('#222222'), { x: px, y: 5.0, z: hz });
      for (const [k, y] of [['xR', 5.75], ['xY', 5.0], ['xG', 4.25]]) B.add(new THREE.SphereGeometry(0.26, 10, 8), k, sigM(k), { x: px + s * 0.33, y, z: hz });
    }
  }
  const signals = {
    set(t) {
      const c = t % 20;
      const zState = c < 8 ? 'G' : c < 10 ? 'Y' : 'R';
      const xState = c < 10 ? 'R' : c < 18 ? 'G' : 'Y';
      const on = { R: '#ff2a2a', Y: '#ffc400', G: '#2bff5a' }, off = { R: '#3a0c0c', Y: '#3a300c', G: '#0c3a14' };
      for (const L of ['R', 'Y', 'G']) {
        sig['z' + L].color.set(zState === L ? on[L] : off[L]); sig['z' + L].emissive.set(zState === L ? on[L] : '#000000');
        sig['x' + L].color.set(xState === L ? on[L] : off[L]); sig['x' + L].emissive.set(xState === L ? on[L] : '#000000');
      }
      this.z = zState; this.x = xState;
    },
  };
  signals.set(0);

  // Cars parked along the curbs (baked into a few meshes; each one is a solid obstacle)
  const PARK_KEYS = ['compact', 'pickup', 'muscle', 'compact', 'supercar'];
  const PARK_COLORS = ['#e0533d', '#f5f5f5', '#222831', '#4fa3ff', '#ffb020', '#00c2c7', '#8d6e63', '#38c172', '#9e9e9e', '#c2185b'];
  // Realistic models are drawn up close only (instanced); built-in shapes are baked if none loaded.
  const pool = npcKeys();
  const parked = new NearInstances(130);
  for (const k of pool) parked.addModel(k, buildCarMesh(k).group);
  const nearDriveway = (x, z) => STATIONS.some((st) => Math.abs(x - st.pad.x) < 14 && Math.abs(z - (st.block[1] + 30)) < 8);
  for (const l of ROAD_LINES) for (let i = 0; i < ROAD_LINES.length - 1; i++) {
    for (let p = ROAD_LINES[i] + 16; p < ROAD_LINES[i + 1] - 16; p += 11) {
      for (const sd of [1, -1]) {
        for (const along of ['x', 'z']) {
          if (rng() > 0.17) continue;
          const off = l + sd * (ROAD_HALF - 1.5);
          const x = along === 'x' ? p : off, z = along === 'x' ? off : p;
          if (z > BRIDGE.z0 - 4 && z < BRIDGE.z1 + 4 && along === 'z') continue;
          if (Math.abs(z - RIVER.z) < RIVER.bank + 4) continue;
          if (nearDriveway(x, z) || Math.abs(x) > WORLD_HALF || Math.abs(z) > WORLD_HALF) continue;
          const ry = along === 'x' ? (sd > 0 ? -Math.PI / 2 : Math.PI / 2) : (sd > 0 ? Math.PI : 0);
          if (pool.length) parked.place(pool[Math.floor(rng() * pool.length)], x, 0, z, ry);
          else {
            const key = PARK_KEYS[Math.floor(rng() * PARK_KEYS.length)];
            const car = buildCarMesh(key, PARK_COLORS[Math.floor(rng() * PARK_COLORS.length)], { builtin: true });
            car.group.position.set(x, 0, z); car.group.rotation.y = ry;
            B.bake(car.group);
          }
          const hw = 1.1, hl = 2.5;
          colliders.push(along === 'x' ? { minX: x - hl, maxX: x + hl, minZ: z - hw, maxZ: z + hw } : { minX: x - hw, maxX: x + hw, minZ: z - hl, maxZ: z + hl });
        }
      }
    }
  }

  // Billboards with math tips
  for (const [bx, bz, ry, text] of [[-75, -78, 0, '7 × 8 = 56'], [105, -42, Math.PI, 'Balance both sides!'], [-150 - 14, 60, Math.PI / 2, 'Check: plug x back in'], [150 + 14, -20, -Math.PI / 2, 'Math Bank pays the most!']]) {
    const g = new THREE.Group();
    for (const ox of [-3, 3]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7, 0.4), mat('#5d5d5d')); leg.position.set(ox, 3.5, 0); g.add(leg); }
    const board = new THREE.Mesh(new THREE.BoxGeometry(10, 4.4, 0.4), mat('#ffffff')); board.position.y = 8.6; board.castShadow = true; g.add(board);
    const face = signMesh(text, '#1d3557', '#ffd23f', 9.4); face.scale.y = 4 / (9.4 * 96 / 512); face.position.set(0, 8.6, 0.22); g.add(face);
    const back = face.clone(); back.rotation.y = Math.PI; back.position.z = -0.22; g.add(back);
    g.position.set(bx, 0, bz); g.rotation.y = ry; scene.add(g);
  }

  const stationAt = (cx, cz) => STATIONS.find((s) => s.block[0] === cx && s.block[1] === cz);
  const addBox = (x, z, w, d) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  const addTree = (x, z) => { foliage.add(rng() < 0.25 ? 'flower' : 'broad', x, z, 0.12); };
  const inner = 30 - ROAD_HALF - SIDEWALK; // 20
  const grassPlane = (cx, cz, color = '#ffffff') => {
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(inner * 2, inner * 2), texMat('grass', 5, 5, { color }));
    gm.rotation.x = -Math.PI / 2; gm.position.set(cx, 0.13, cz); gm.receiveShadow = true; scene.add(gm);
  };

  const beacons = [];
  const SHOPS = ['PIZZA', 'BAKERY', 'TOYS', 'BOOKS', 'ICE CREAM', 'PET SHOP', 'CAFE', 'SHOES', 'TACOS', 'BIKES', 'MUSIC', 'CANDY'];
  let shopI = 0;
  const riverside = (cz) => cz === RIVER.z;
  for (const cx of BLOCK_CENTERS) for (const cz of BLOCK_CENTERS) {
    // Sidewalks + curb (riverside blocks only get the sidewalks along the east-west roads)
    if (!riverside(cz)) {
      B.box(inner * 2 + SIDEWALK * 2, 0.12, inner * 2 + SIDEWALK * 2, 'sidewalk', M.sidewalk, { x: cx, y: 0.06, z: cz });
      B.box(inner * 2 + 0.4, 0.2, inner * 2 + 0.4, 'curb', M.curb, { x: cx, y: 0.02, z: cz });
    } else {
      for (const sz of [1, -1]) B.box(inner * 2 + SIDEWALK * 2, 0.12, SIDEWALK + 0.4, 'sidewalk', M.sidewalk, { x: cx, y: 0.06, z: cz + sz * (inner + SIDEWALK / 2 - 0.2) });
    }
    // Streetlights along each side (the corners have traffic lights)
    const isStation = STATIONS.some((st) => st.block[0] === cx && st.block[1] === cz);
    for (const [sx, sz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      if (riverside(cz) && sx !== 0) continue;
      if (isStation && sz === 1) continue; // keep driveways clear
      const px = cx + sx * (inner + 1.6) + (sz ? 12 : 0), pz = cz + sz * (inner + 1.6) + (sx ? -12 : 0);
      // tapered pole on a base, a curved arm and a cobra-head lamp
      B.add(new THREE.CylinderGeometry(0.3, 0.36, 0.7, 14), 'pole', M.pole, { x: px, y: 0.47, z: pz });
      B.add(new THREE.CylinderGeometry(0.1, 0.19, 6.6, 12), 'pole', M.pole, { x: px, y: 3.6, z: pz });
      const arm = new THREE.QuadraticBezierCurve3(new THREE.Vector3(px, 6.7, pz), new THREE.Vector3(px + sx * 0.2, 7.6, pz + sz * 0.2), new THREE.Vector3(px + sx * 2.0, 7.35, pz + sz * 2.0));
      B.add(new THREE.TubeGeometry(arm, 12, 0.075, 8, false), 'pole', M.pole, {});
      const hx = px + sx * 2.35, hz = pz + sz * 2.35, hry = sx ? 0 : Math.PI / 2;
      B.add(new THREE.SphereGeometry(0.5, 16, 10), 'pole', M.pole, { x: hx, y: 7.33, z: hz, sx: sx ? 1.5 : 0.75, sy: 0.32, sz: sz ? 1.5 : 0.75 });
      B.add(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 16), 'lamp', M.lamp, { x: hx, y: 7.2, z: hz, sx: sx ? 1.45 : 0.8, sz: sz ? 1.45 : 0.8 });
    }
    // Hydrants, trash cans
    if (!isStation && Math.abs(cx * 3 + cz * 7) % 3 === 0) {
      // fire hydrant: base flange, barrel, side nozzles and a domed cap with a nut
      const hx = cx - 12, hz = cz + inner + 1.4;
      const prof = [[0, 0], [0.3, 0], [0.3, 0.08], [0.22, 0.12], [0.2, 0.7], [0.26, 0.72], [0.26, 0.8], [0.2, 0.82], [0.2, 0.9], [0.12, 1.02], [0.05, 1.06], [0.06, 1.14], [0, 1.15]].map(([r, y]) => new THREE.Vector2(r, y));
      B.add(new THREE.LatheGeometry(prof, 16), 'hydrant', M.hydrant, { x: hx, y: 0.12, z: hz });
      B.add(new THREE.CylinderGeometry(0.08, 0.08, 0.6, 10), 'hydrant', M.hydrant, { x: hx, y: 0.62, z: hz, rz: Math.PI / 2 });
      B.add(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 10), 'hydrant', M.hydrant, { x: hx, y: 0.62, z: hz + 0.25, rx: Math.PI / 2 });
      for (const t of [-0.32, 0.32]) B.add(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 6), 'metal', M.metal, { x: hx + t, y: 0.62, z: hz, rz: Math.PI / 2 });
    }
    for (const sz of [1, -1]) {
      if (isStation && sz === 1) continue;
      if (!prop('trash', cx + 14, 0.12, cz + sz * (inner + 1.3), sz > 0 ? Math.PI : 0)) B.add(new THREE.CylinderGeometry(0.4, 0.35, 1.0, 10), 'bin', M.bin, { x: cx + 14, y: 0.62, z: cz + sz * (inner + 1.3) });
      // a utility box near the corner, against the inner edge of the sidewalk
      if (!riverside(cz) && prng() < 0.6) prop('utility', cx - 17, 0.12, cz + sz * (inner + 0.45), sz > 0 ? 0 : Math.PI);
    }
    if (!riverside(cz) && !isStation && Math.abs(cx * 7 + cz * 3) % 4 === 0) {
      // bus stop shelter facing the road on the north side
      const bx = cx - 6, bz = cz + inner + 1.7;
      B.box(4, 2.4, 0.1, 'glassP', M.glassP, { x: bx, y: 1.4, z: bz - 0.9 });
      for (const ox of [-2, 2]) B.box(0.1, 2.4, 1.8, 'glassP', M.glassP, { x: bx + ox, y: 1.4, z: bz });
      for (const [ox, oz] of [[-2, -0.9], [2, -0.9], [-2, 0.9], [2, 0.9]]) B.box(0.12, 2.6, 0.12, 'pole', M.pole, { x: bx + ox, y: 1.4, z: bz + oz });
      B.box(4.4, 0.15, 2.2, 'blueM', M.blueM, { x: bx, y: 2.75, z: bz });
      B.box(3, 0.12, 0.6, 'bench', M.bench, { x: bx, y: 0.7, z: bz - 0.5 });
      B.box(0.6, 0.6, 0.06, 'blueM', M.blueM, { x: bx + 2.6, y: 2.4, z: bz + 0.9 });
      B.add(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), 'pole', M.pole, { x: bx + 2.6, y: 1.2, z: bz + 0.9 });
    }

    if (riverside(cz)) {
      // Grass strips on both banks, trees, benches, a dock with boats
      for (const sz of [1, -1]) {
        const gz = cz + sz * (RIVER.bank + (inner - RIVER.bank) / 2);
        const gm = new THREE.Mesh(new THREE.PlaneGeometry(inner * 2 + SIDEWALK * 2, inner - RIVER.bank), texMat('grass', 5, 1));
        gm.rotation.x = -Math.PI / 2; gm.position.set(cx, 0.1, gz); gm.receiveShadow = true; scene.add(gm);
        for (let i = 0; i < 3; i++) { const tx = cx - 15 + i * 15 + (rng() - 0.5) * 4, tz = gz + (rng() - 0.5) * 3; if (i === 1) addTree(tx, tz); else addPalm(B, rng, tx, tz, colliders); }
        for (let i = 0; i < 4; i++) plantSpots.push([cx - 20 + rng() * 40, gz + (rng() - 0.5) * 4, 0.1]);
        if (!prop('bench', cx + 7, 0.1, gz - sz * 1.3, sz > 0 ? Math.PI : 0)) {
          B.box(2.6, 0.15, 0.8, 'bench', M.bench, { x: cx + 7, y: 0.65, z: gz - sz * 1.5 });
          B.box(2.6, 0.6, 0.12, 'bench', M.bench, { x: cx + 7, y: 1.0, z: gz - sz * 1.1 });
        }
      }
      if (cx === 0 || cx === -120) {
        const dz = cz + RIVER.bank - 1;
        B.box(4, 0.25, 9, 'wood', M.wood, { x: cx - 8, y: RIVER.water + 0.55, z: dz - 3.5 });
        for (const [ox, oz] of [[-1.8, 0], [1.8, 0], [-1.8, -7], [1.8, -7]]) B.box(0.3, 2.6, 0.3, 'wood', M.wood, { x: cx - 8 + ox, y: RIVER.water - 0.4, z: dz + oz });
        boats.push(makeBoat(scene, cx - 2, cz + 2, cx === 0 ? '#e53935' : '#1e88e5'));
      }
      if (cx === 60) boats.push(makeBoat(scene, cx + 6, cz - 3, '#fdd835'));
      continue;
    }
    if (has(DIRT, cx, cz)) {
      // Hill-climb lot: a real hill with bumps, built from the same height function the cars use
      const hg = new THREE.PlaneGeometry(inner * 2, inner * 2, 40, 40);
      hg.rotateX(-Math.PI / 2);
      const hp = hg.attributes.position;
      for (let i = 0; i < hp.count; i++) hp.setY(i, hillAt(hp.getX(i) + cx, hp.getZ(i) + cz) + 0.12);
      hg.computeVertexNormals();
      const hill = new THREE.Mesh(hg, texMat('dirt', 5, 5));
      hill.position.set(cx, 0, cz); hill.receiveShadow = true; hill.castShadow = true; scene.add(hill);
      for (let i = 0; i < 10; i++) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7 + rng() * 0.7, 0), mat('#8d8d8d', { flatShading: true }));
        const x = cx - 16 + rng() * 32, z = cz - 16 + rng() * 32;
        if (Math.hypot(x - cx, z - cz) < 6) continue;
        rock.position.set(x, hillAt(x, z) + 0.4, z); rock.castShadow = true; scene.add(rock);
        smalls.push({ x, z, r: 1.0, obj: rock, down: 0, rock: true, baseY: hillAt(x, z) + 0.4 });
      }
      // flag on the summit
      B.add(new THREE.CylinderGeometry(0.08, 0.08, 5, 6), 'metal', M.metal, { x: cx, y: hillAt(cx, cz) + 2.5, z: cz });
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.2), mat('#ff7a1a', { side: THREE.DoubleSide }));
      flag.position.set(cx + 1, hillAt(cx, cz) + 4.4, cz); scene.add(flag);
      const sign = labelSprite('⛰️ Hill Climb', '#fff3e0', '#5d4037', 0.8);
      sign.position.set(cx, 14, cz); scene.add(sign);
      continue;
    }
    const st = stationAt(cx, cz);
    if (st) {
      grassPlane(cx, cz, st.type === 'home' ? '#f4fff0' : '#ffffff');
      const lot = new THREE.Mesh(new THREE.PlaneGeometry(18, 26), texMat('lot', 2, 3));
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
      grassPlane(cx, cz, '#eaffea');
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
        const face = horiz ? (bz > cz ? Math.PI : 0) : (bx > cx ? -Math.PI / 2 : Math.PI / 2);
        if (prop('bench', bx, 0.15, bz, face)) continue;
        B.box(2.6, 0.15, 0.8, 'bench', M.bench, { x: bx, y: 0.65, z: bz, ry });
        B.box(2.6, 0.6, 0.12, 'bench', M.bench, { x: bx + (horiz ? 0 : 0.4 * Math.sign(bx - cx)), y: 1.0, z: bz + (horiz ? 0.4 * Math.sign(bz - cz) : 0), ry });
        for (const t of [-1.1, 1.1]) B.box(0.12, 0.6, 0.7, 'metal', M.metal, { x: bx + (horiz ? t : 0), y: 0.3, z: bz + (horiz ? 0 : t), ry });
      }
      for (const [ox, oz, ry] of [[-6, -16, 0], [16, 6, Math.PI / 2], [-16, 5, Math.PI / 2.3]]) {
        if (prop('picnic', cx + ox, 0.15, cz + oz, ry)) colliders.push({ minX: cx + ox - 1.4, maxX: cx + ox + 1.4, minZ: cz + oz - 1.4, maxZ: cz + oz + 1.4 });
      }
      const fl = ['#ff6b8b', '#ffd23f', '#b388ff', '#ff8a3d', '#ffffff'];
      const beds = [[-12, -12], [12, -12], [-12, 12], [12, 12]];
      const play = cx === -120;
      if (play) {
        // playground: slide, swings and a sandbox where the NE flower bed would be
        const px = cx + 12, pz = cz - 12;
        B.box(7, 0.1, 7, 'sand', M.sand, { x: px, y: 0.16, z: pz });
        B.box(2, 0.2, 2, 'red', M.red, { x: px - 1.5, y: 2.2, z: pz - 1.5 });
        for (const [ox, oz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) B.box(0.15, 2.2, 0.15, 'metal', M.metal, { x: px - 1.5 + ox, y: 1.1, z: pz - 1.5 + oz });
        B.box(1.2, 0.12, 4, 'yellowM', M.yellowM, { x: px - 1.5, y: 1.15, z: pz + 1.8, rx: -0.55 });
        for (let r = 0; r < 4; r++) B.box(1, 0.08, 0.08, 'metal', M.metal, { x: px - 1.5, y: 0.5 + r * 0.5, z: pz - 2.5 });
        for (const ox of [1.4, 3.4]) {
          B.box(0.12, 2.8, 0.12, 'blueM', M.blueM, { x: px + ox, y: 1.4, z: pz - 2.6 });
          B.box(0.12, 2.8, 0.12, 'blueM', M.blueM, { x: px + ox, y: 1.4, z: pz + 0.6 });
        }
        B.box(0.15, 0.15, 3.4, 'blueM', M.blueM, { x: px + 2.4, y: 2.8, z: pz - 1 });
        for (const oz of [-1.8, -0.2]) { B.box(0.7, 0.08, 0.4, 'red', M.red, { x: px + 2.4, y: 0.7, z: pz + oz }); B.box(0.03, 2, 0.03, 'metal', M.metal, { x: px + 2.4, y: 1.8, z: pz + oz }); }
      }
      for (const [fx, fz] of beds) {
        if (play && fx === 12 && fz === -12) continue;
        B.add(new THREE.CylinderGeometry(3.2, 3.25, 0.42, 28), 'stone', M.stone, { x: cx + fx, y: 0.31, z: cz + fz }); // stone edging
        B.add(new THREE.CylinderGeometry(2.95, 2.95, 0.44, 28), 'mulch', () => mat('#4a3626', { roughness: 1 }), { x: cx + fx, y: 0.32, z: cz + fz });
        const real = STREET && STREET.has('flowers');
        for (let i = 0; i < 14; i++) {
          const a = rng() * Math.PI * 2, r = rng() * 2.6, c = fl[Math.floor(rng() * fl.length)];
          if (!real) B.add(new THREE.IcosahedronGeometry(0.35, 0), 'fl' + c, flower(c), { x: cx + fx + Math.cos(a) * r, y: 0.7, z: cz + fz + Math.sin(a) * r });
        }
        if (real) for (let k = 0; k < 7; k++) { // real flowering plants (Poly Haven gazania)
          const a = (k / 6) * Math.PI * 2 + prng() * 0.5, r = k === 6 ? 0 : 1.7;
          prop('flowers', cx + fx + Math.cos(a) * r, 0.52, cz + fz + Math.sin(a) * r, prng() * 6.28, 1.7);
        }
      }
      for (const [ox, oz] of [[-6, 9], [6, -9], [9, 6], [-9, -6], [-18, 5], [18, -5], [5, 18], [-5, -18], [-17, -17], [17, 17]]) plantSpots.push([cx + ox, cz + oz, 0.12]);
      for (let i = 0; i < 14; i++) {
        const x = cx - 18 + rng() * 36, z = cz - 18 + rng() * 36;
        if (Math.abs(x - cx) < 3 || Math.abs(z - cz) < 3 || Math.hypot(x - cx, z - cz) < 10) continue;
        if (beds.some(([a, b]) => Math.hypot(x - cx - a, z - cz - b) < 4.5)) continue;
        addTree(x, z);
      }
      continue;
    }
    if (has(RESIDENTIAL, cx, cz)) {
      grassPlane(cx, cz, '#f4fff0');
      for (const [ox, oz] of [[-10, -9], [10, -9], [-10, 9], [10, 9]]) {
        const f = faceFor(oz);
        const hz = cz + oz - f * 3;
        const hs = makeSmallHouse(scene, B, rng, cx + ox, hz, f);
        addBox(cx + ox, hz, hs.w, hs.d);
      }
      addTree(cx, cz);
      for (const [ox, oz] of [[-16, 15], [16, 15], [-16, -15], [16, -15], [0, 17]]) addPalm(B, rng, cx + ox, cz + oz, colliders);
      for (const [ox, oz] of [[-15, 4], [-5, 4], [5, 4], [15, 4], [-15, -4], [-5, -4], [5, -4], [15, -4], [-18, 12], [18, 12], [-18, -12], [18, -12]]) plantSpots.push([cx + ox + (rng() - 0.5) * 2, cz + oz + (rng() - 0.5) * 2, 0.12]);
      // hedges between the yards and along the back
      for (let hx = -17; hx <= 17; hx += 2.3) foliage.add('bush', cx + hx, cz + (rng() - 0.5) * 0.4, 0.12, 0.8);
      // utility poles + wires along the north side
      const poles = [-18, 0, 18].map((ox) => [cx + ox, cz + inner + 2.6]);
      for (const [x, z] of poles) {
        B.add(new THREE.CylinderGeometry(0.16, 0.2, 10, 7), 'wood', M.wood, { x, y: 5, z });
        B.box(2.6, 0.18, 0.18, 'wood', M.wood, { x, y: 9.2, z });
        B.add(new THREE.CylinderGeometry(0.35, 0.35, 0.8, 8), 'ac', M.ac, { x: x + 0.6, y: 8.4, z: z + 0.3 });
      }
      for (let i = 0; i < poles.length - 1; i++) for (const ox of [-1.1, 0, 1.1]) wires.push([poles[i][0] + ox, 9.35, poles[i][1], poles[i + 1][0] + ox, 9.35, poles[i + 1][1]]);
      continue;
    }
    // Downtown: four buildings, taller near the middle of town
    grassPlane(cx, cz);
    for (const [ox, oz] of [[-10, -10], [10, -10], [-10, 10], [10, 10]]) {
      if (rng() < 0.12) { addTree(cx + ox, cz + oz); continue; }
      const w = 10 + Math.floor(rng() * 6), d = 10 + Math.floor(rng() * 6);
      const h = 6 + Math.floor(rng() * 4) * 3.2 + (Math.abs(cx) + Math.abs(cz) <= 120 ? 6.4 : 0);
      plantSpots.push([cx + ox - 5, cz + oz + faceFor(oz) * (8.5), 0.12], [cx + ox + 5, cz + oz + faceFor(oz) * 8.5, 0.12]);
      const isShop = rng() < 0.55;
      makeBuilding(scene, B, rng, cx + ox, cz + oz, w, d, h, faceFor(oz), isShop ? SHOPS[shopI++ % SHOPS.length] : null);
      addBox(cx + ox, cz + oz, w, d);
    }
  }

  // Palms all along the beach
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2 + rng() * 0.03;
    const rr = ISLAND.town + 8 + rng() * 20;
    // place along the rounded-square island shape
    const cx0 = Math.cos(a), sz0 = Math.sin(a);
    const k = rr / Math.pow(Math.pow(Math.abs(cx0), 6) + Math.pow(Math.abs(sz0), 6), 1 / 6);
    const x = cx0 * k, z = sz0 * k;
    if (Math.abs(z - RIVER.z) < RIVER.bank + 6) continue;
    if (terrainY(x, z) < 0.1 && terrainY(x, z) > -0.5 || terrainY(x, z) >= -0.5) addPalm(B, rng, x, z, colliders, Math.max(0, terrainY(x, z)));
  }
  // undergrowth along the top of the beach
  for (let i = 0; i < 70; i++) {
    const a = rng() * Math.PI * 2, cx0 = Math.cos(a), sz0 = Math.sin(a);
    const k = (ISLAND.town + 2 + rng() * 6) / Math.pow(Math.pow(Math.abs(cx0), 6) + Math.pow(Math.abs(sz0), 6), 1 / 6);
    const x = cx0 * k, z = sz0 * k; if (Math.abs(z - RIVER.z) < RIVER.bank + 4) continue;
    plantSpots.push([x, z, Math.max(0, terrainY(x, z))]);
  }
  // beach umbrellas and towels
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2, cx0 = Math.cos(a), sz0 = Math.sin(a);
    const k = (ISLAND.town + 22) / Math.pow(Math.pow(Math.abs(cx0), 6) + Math.pow(Math.abs(sz0), 6), 1 / 6);
    const x = cx0 * k, z = sz0 * k; if (Math.abs(z - RIVER.z) < RIVER.bank + 6) continue;
    const y = Math.max(0, terrainY(x, z)), col = ['#e53935', '#fdd835', '#1e88e5', '#ff7043', '#ab47bc'][i % 5];
    B.add(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), 'metal', M.metal, { x, y: y + 1.3, z });
    B.add(new THREE.ConeGeometry(1.8, 0.7, 10), 'umb' + col, () => mat(col, { side: THREE.DoubleSide }), { x, y: y + 2.6, z });
    B.box(1.0, 0.04, 2.0, 'towel' + col, () => mat(col), { x: x + 1.4, y: y + 0.05, z: z + 0.4, ry: a });
  }

  // Grass tufts on every lawn (not on roads, lots, paths or inside buildings)
  const grassSpots = [];
  const blocked = (x, z) => colliders.some((b) => !b.soft && x > b.minX - 0.6 && x < b.maxX + 0.6 && z > b.minZ - 0.6 && z < b.maxZ + 0.6);
  for (const cx of BLOCK_CENTERS) for (const cz of BLOCK_CENTERS) {
    if (has(DIRT, cx, cz)) continue;
    const st = stationAt(cx, cz);
    if (st && st.type === 'home') continue; // the house changes size, so its lawn stays plain
    const park = has(PARKS, cx, cz);
    for (let i = 0; i < 520; i++) {
      const x = cx - inner + 0.6 + rng() * (inner * 2 - 1.2), z = cz - inner + 0.6 + rng() * (inner * 2 - 1.2);
      if (riverside(cz) && Math.abs(z - RIVER.z) < RIVER.bank + 0.5) continue;
      if (st && Math.abs(x - st.pad.x) < (st.type === 'home' ? 22 : 10) && z > cz + 3) continue;
      if (st && st.type !== 'home' && Math.abs(x - cx) < 13 && Math.abs(z - (cz - 6)) < 9) continue;
      if (park && (Math.abs(x - cx) < 2.2 || Math.abs(z - cz) < 2.2 || Math.hypot(x - cx, z - cz) < 5.5)) continue;
      if (blocked(x, z)) continue;
      grassSpots.push([x, z, 0.12, 0.6 + rng() * 0.5]);
    }
  }
  for (let i = 0; i < 2600; i++) { // the grassy edge of the island before the sand
    const a = rng() * Math.PI * 2, c0 = Math.cos(a), s0 = Math.sin(a);
    const k = (ISLAND.town - 12 + rng() * 18) / Math.pow(Math.pow(Math.abs(c0), 6) + Math.pow(Math.abs(s0), 6), 1 / 6);
    const x = c0 * k, z = s0 * k;
    if (isRoad(x, z) || Math.abs(z - RIVER.z) < RIVER.bank + 2 || blocked(x, z)) continue;
    const y = Math.max(0, terrainY(x, z)); if (sandAt(x, z, y) > 0.5) continue;
    grassSpots.push([x, z, y + 0.02, 0.7 + rng() * 0.6]);
  }
  const grassTime = buildGrass(scene, grassSpots);
  smalls.push(...foliage.smalls());
  // Forest on the island's peak (far away, so these draw as impostors)
  for (let i = 0; i < 1300; i++) {
    const x = -230 + rng() * 520, z = 200 + rng() * 300;
    const y = terrainY(x, z);
    if (y < 1.5 || roundedD(x, z) < ISLAND.town + 25) continue;
    foliage.add(rng() < 0.22 ? 'palm' : rng() < 0.15 ? 'flower' : 'broad', x, z, y - 0.2, 1.1 + rng() * 0.6);
  }
  const foliageReady = foliage.build();

  B.flush(scene);
  const downtownUpdate = DT ? DT.finish(scene) : () => {};
  const parkedUpdate = parked.finish(scene);
  const streetUpdate = STREET.finish(scene);
  const updateDowntown = (camera, now) => { downtownUpdate(camera, now); parkedUpdate(camera, now); streetUpdate(camera, now); };
  updateDowntown.dt = downtownUpdate.dt; updateDowntown.parked = parked; updateDowntown.street = STREET;
  STREET = null;
  DT = null;

  // Power lines: sagging wires between utility poles
  if (wires.length) {
    const pts = [];
    for (const [x1, y1, z1, x2, y2, z2] of wires) {
      const n = 10;
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n;
        const sag = (t) => -1.1 * 4 * t * (1 - t);
        pts.push(x1 + (x2 - x1) * t0, y1 + sag(t0), z1 + (z2 - z1) * t0, x1 + (x2 - x1) * t1, y1 + sag(t1), z1 + (z2 - z1) * t1);
      }
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    scene.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#1e1e1e' })));
  }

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
  const E = ISLAND.beachEnd + 6;
  colliders.push({ minX: -E - 5, maxX: -E, minZ: -E - 5, maxZ: E + 5 });
  colliders.push({ minX: E, maxX: E + 5, minZ: -E - 5, maxZ: E + 5 });
  colliders.push({ minX: -E - 5, maxX: E + 5, minZ: -E - 5, maxZ: -E });
  colliders.push({ minX: -E - 5, maxX: E + 5, minZ: E, maxZ: E + 5 });

  return { colliders, smalls, beacons, clouds, boats, water, signals, plantSpots, grassTime, foliage, foliageReady, updateDowntown };
}

// ---------- Coin pickups ----------
// A shiny gold coin: raised rim, a star on both faces, and a soft glow around it.
function coinGeometry() {
  const prof = [[0, 0.1], [0.74, 0.1], [0.8, 0.135], [0.93, 0.15], [1, 0.11], [1, -0.11], [0.93, -0.15], [0.8, -0.135], [0.74, -0.1], [0, -0.1]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.LatheGeometry(prof, 40);
  body.rotateX(Math.PI / 2); // faces point along z
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.22 : 0.52;
    if (i === 0) star.moveTo(Math.cos(a) * r, Math.sin(a) * r); else star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const front = new THREE.ExtrudeGeometry(star, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
  front.translate(0, 0, 0.09);
  const back = front.clone(); back.rotateY(Math.PI);
  const parts = [body, front, back].map((g) => { g = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n); return g; });
  return mergeGeometries(parts, false);
}
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,225,120,0.75)'); gr.addColorStop(0.35, 'rgba(255,200,60,0.28)'); gr.addColorStop(1, 'rgba(255,190,40,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function buildPickups(scene, count = 30) {
  const coinGeo = coinGeometry();
  const coinMat = new THREE.MeshPhysicalMaterial({ color: '#ffc83a', metalness: 1, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.15, emissive: '#5a3a00', emissiveIntensity: 0.35, envMapIntensity: 1.4 });
  const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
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
    const m = new THREE.Group();
    const spin = new THREE.Mesh(coinGeo, coinMat);
    spin.castShadow = true;
    m.add(spin);
    const glow = new THREE.Sprite(glowMat); glow.scale.setScalar(3.6); m.add(glow);
    const [x, z] = spot();
    m.position.set(x, 1.4 + heightAt(x, z), z);
    scene.add(m);
    pickups.push({ mesh: m, spin, x, z, respawnAt: 0, spot });
  }
  return pickups;
}
