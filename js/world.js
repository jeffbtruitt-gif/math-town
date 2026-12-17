// The 3D town: ground, roads, sidewalks, blocks, buildings, trees, stations, scenery.
import * as THREE from 'three';
import { WASH } from './carwash.js';
import { LOOP } from './stunts.js';
import { QUICK_FIX } from './quickfix.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCarMesh } from './car.js';
import { Foliage } from './foliage.js';
import { pbrMat, normalOnly } from './textures.js';
import { Downtown, kitReady } from './buildings.js';
import { NearInstances } from './props.js';
import { npcKeys, SCHOOL_MODEL } from './models.js';
import { PROPS } from './streetprops.js';
import { Geysers } from './geyser.js';
import { Knockables } from './knockables.js';
import { makePortal } from './portal.js';

import { CAMPUS, inCampus, campusBlock } from './terrain.js';
import { trackAt, trackDist } from './mpark.js';
import { ROAD_HALF, SIDEWALK, WORLD_HALF, GX, GZ, BX, BZ, GRID_WEST, RIVER, BRIDGE, HILL, ISLAND, HIGH, HOME_LOT, HOME_Y,
  smooth, hump, hillAt, islandD, islandPoint, terrainY, heightAt, highRoadDist, HROADS, LOTS, FOREST, forestAt, LAKE, BULB_R, RAMPS, rampAt, groundAt, inRampLane, onRunway, PIER, pierAt, ISLES, isleSand, SOUTH, CITY, onCityPlate, onSouthRoad, SROADS, CLOSED_STUB, MOON, onCauseway, inMpark, MPARK, openSea } from './terrain.js';
import { buildSouthCity } from './southcity.js';
import { buildHeights } from './heights.js';
export { ROAD_HALF, SIDEWALK, WORLD_HALF, GX, GZ, RIVER, BRIDGE, HILL, ISLAND, hump, hillAt, terrainY, heightAt };

export const STATIONS = [
  { id: 'bank', name: 'Math Bank', type: 'math', eqShare: 0.7, block: [-60, 60], color: '#2e7d32', icon: '🏦' },
  { id: 'kiosk1', name: 'Quiz Kiosk', type: 'math', eqShare: 0.25, block: [-60, 120], color: '#1565c0', icon: '❓' },
  { id: 'kiosk2', name: 'Quiz Kiosk', type: 'math', eqShare: 0.25, block: [120, 120], color: '#1565c0', icon: '❓' },
  { id: 'dealer', name: 'Car Dealership', type: 'dealer', block: [60, 0], color: '#c62828', icon: '🚗' },
  { id: 'home', name: 'Home', type: 'home', block: [HOME_LOT.x, HOME_LOT.z], color: '#f9a825', icon: '🏠' },
  { id: 'garageE', name: 'East Garage', type: 'garage', price: 600, block: [120, 60], color: '#6d4c41', icon: '🅿️' },
  { id: 'garageS', name: 'South Garage', type: 'garage', price: 900, block: [-60, -120], color: '#6d4c41', icon: '🅿️' },
  { id: 'school', name: 'Spelling School', type: 'spell', block: [-30, 90], color: '#3949ab', icon: '🏫' }, // the campus (CAMPUS)
];
// Island banks: reached by boat, and they pay double
STATIONS.push(
  { id: 'isle_pi', name: 'Pi Island Bank', type: 'math', eqShare: 0.7, block: [400, 22], color: '#00897b', icon: '🏝️', isle: 'pi', payMult: 2 },
  { id: 'isle_frac', name: 'Fraction Isle Bank', type: 'math', eqShare: 0.7, block: [330, -338], color: '#6a1b9a', icon: '🏝️', isle: 'frac', payMult: 2 },
);
for (const s of STATIONS) s.pad = { x: s.block[0], z: s.block[1] + 17, r: 7 };
// the school's ring sits at the front of its big campus, its drive running out to the road along the campus's south side
for (const s of STATIONS) if (s.type === 'spell') { s.pad = { x: CAMPUS.cx, z: CAMPUS.z1 - 22, r: 7 }; s.driveTo = CAMPUS.z1 - ROAD_HALF; }
// Boat docks: drive onto the ring on land and press E; the boat waits at the end of the jetty
export const DOCKS = [
  { id: 'pier', name: 'Math Pier', land: { x: 278, z: 136, h: -Math.PI / 2 }, water: { x: 302, z: 136, h: Math.PI / 2 }, jetty: false },
  { id: 'south', name: 'South Beach', land: { x: 150, z: -207 - SOUTH.ext, h: 0 }, water: { x: 150, z: -252 - SOUTH.ext, h: Math.PI }, jetty: true },
  { id: 'pi', name: 'Pi Island', land: { x: 358, z: 30, h: Math.PI / 2 }, water: { x: 322, z: 30, h: -Math.PI / 2 }, jetty: true },
  { id: 'frac', name: 'Fraction Isle', land: { x: 297, z: -298, h: Math.PI * 0.75 }, water: { x: 272, z: -273, h: -Math.PI * 0.25 }, jetty: true },
  { id: 'mars', name: 'Red Rock Isle', land: { x: 539, z: 330, h: Math.PI / 2 }, water: { x: 503, z: 330, h: -Math.PI / 2 }, jetty: true },
];

const PARKS = [[0, 0], [-60, 0]]; // the fountain park, then the playground (they moved when the school campus took their blocks)
const DIRT = [[120, -120]]; // hill-climb lot
const RESIDENTIAL = []; // homes now live up in the Heights (see heights.js)
const has = (list, cx, cz) => list.some(([a, b]) => a === cx && b === cz);

// Deterministic random so the town looks the same every visit.
function seeded(seed) {
  let t = seed >>> 0;
  return () => { t += 0x6d2b79f5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

// 0 = grass, 1 = sand
function sandAt(x, z, y) {
  const d = islandD(x, z);
  if (y > 4) return 0;
  // the main island's beach and the sea floor around it stay sand (they used to turn to grass past d = 232,
  // which showed as a green strip at the waterline wherever the beach runs further out)
  if (d > ISLAND.beachEnd + 20) return Math.max(isleSand(x, z), smooth(ISLAND.sea + 90, ISLAND.sea + 60, d));
  return Math.max(smooth(ISLAND.town + 4, ISLAND.town + 14, d), smooth(RIVER.bank + 6, RIVER.bank, Math.abs(z - RIVER.z)) * 0.8 * smooth(RIVER.west - 12, RIVER.west, x));
}

// True on beach sand (not on roads, the boardwalk or ramps): where tyres leave tracks.
// The visible ground height on a beach: the ground mesh is a 4 m grid, so interpolate its corners like the GPU does
// (the true curve can dip below the drawn surface), and never below where the cars drive.
export function sandY(x, z) {
  const gx = (x + 700) / 4, gz = (z + 700) / 4, ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz;
  const X0 = ix * 4 - 700, Z0 = iz * 4 - 700;
  const a = terrainY(X0, Z0), b = terrainY(X0 + 4, Z0), c = terrainY(X0, Z0 + 4), d = terrainY(X0 + 4, Z0 + 4);
  return Math.max(heightAt(x, z), (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz);
}
export function onSand(x, z) { const y = terrainY(x, z); return y > RIVER.water + 0.05 && sandAt(x, z, y) > 0.6 && !isRoad(x, z); }

export function isRoad(x, z) {
  if (x > MOON.x0) return true; // moon dust is hard-packed: full grip
  if (rampAt(x, z) || onRunway(x, z)) return true; // full grip and speed on the jumps
  if (x > PIER.x0 && pierAt(x, z) !== null) return true; // the pier's boardwalk
  if (x > LOOP.x - 45 && x < LOOP.x + 25 && Math.abs(z - LOOP.z) < LOOP.w) return true; // the loop's paved run-up
  if (onCauseway(x, z)) return true; // the causeway out to the Monster Truck Park
  const lim = WORLD_HALF + ROAD_HALF + SIDEWALK;
  const edge = ROAD_HALF + SIDEWALK;
  if (x < GRID_WEST - SIDEWALK) return highRoadDist(x, z) < 6.5 || isHomeLot(x, z);
  if (z > WORLD_HALF + ROAD_HALF + SIDEWALK - 2) return highRoadDist(x, z) < 6.5 || (Math.abs(x - 30) <= ROAD_HALF && z < 176);
  if (z < -lim + 1 && (onCityPlate(x, z) || onSouthRoad(x, z))) return true; // South City and its streets
  if (z < CLOSED_STUB.z - 0.5 && Math.abs(x - CLOSED_STUB.x) <= ROAD_HALF && !onSouthRoad(x, z) && !onCityPlate(x, z)) return false;
  if (Math.abs(x) > lim || Math.abs(z) > lim) return false;
  if (inCampus(x, z)) return STATIONS.some((s) => s.type === 'spell' && Math.abs(x - s.pad.x) <= 9 && z >= s.pad.z - 8 && z <= s.driveTo); // only the school's drive
  for (const l of GX) if (Math.abs(x - l) <= edge) return true;
  for (const l of GZ) if (Math.abs(z - l) <= edge) return true;
  for (const s of STATIONS) {
    if (s.type === 'home') continue;
    if (Math.abs(x - s.pad.x) <= 9 && z >= s.pad.z - 8 && z <= (s.driveTo ?? s.block[1] + 30)) return true;
  }
  return false;
}
// How far the visible surface sits above heightAt(): roads are painted a few cm up and the town's
// sidewalks and block lawns are 12-13 cm up, so cars ride on top of them instead of sinking in.
export function surfaceLift(x, z) {
  if (rampAt(x, z) || (x > PIER.x0 && pierAt(x, z) !== null)) return 0.02;
  const lim = WORLD_HALF + ROAD_HALF + SIDEWALK;
  if (z < -lim + 1) { if (onCityPlate(x, z)) return CITY.y + 0.06; if (onSouthRoad(x, z)) return 0.05; }
  if (x < GRID_WEST - SIDEWALK || Math.abs(x) > lim || Math.abs(z) > lim) return 0.03;
  if (z > BRIDGE.z0 && z < BRIDGE.z1) return 0.03;
  if (inCampus(x, z)) return 0.14;
  let dr = Infinity;
  for (const l of GX) dr = Math.min(dr, Math.abs(x - l));
  for (const l of GZ) dr = Math.min(dr, Math.abs(z - l));
  return dr <= ROAD_HALF + 0.1 ? 0.05 : 0.14;
}
const isHomeLot = (x, z) => x - HOME_LOT.x >= -13 && x - HOME_LOT.x <= 21 && z >= HOME_LOT.z + 9 && z <= HOME_LOT.z + 30;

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
  const CITY_LOOK = !(typeof location !== 'undefined' && /[?&]roadstyle=old\b/.test(location.search)); // South City's dark asphalt and white edge lines everywhere (?roadstyle=old for the previous grey)
  x.fillStyle = CITY_LOOK ? '#2d2b29' : '#585c62'; x.fillRect(0, 0, N, N);
  for (let i = 0; i < 9000; i++) { const v = CITY_LOOK ? 34 + r() * 26 : 70 + r() * 40; x.fillStyle = CITY_LOOK ? `rgb(${v + 2},${v},${v - 2})` : `rgb(${v},${v + 2},${v + 6})`; x.globalAlpha = 0.35; const w = 1 + r() * 2; x.fillRect(r() * N, r() * N, w, w); }
  if (CITY_LOOK) { x.globalAlpha = 0.95; x.fillStyle = '#e9e7e2'; for (const t of [0.055, 0.945]) x.fillRect(0, t * N - 3.5, N, 7); } // white edge lines, like the city's streets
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
  x.save(); x.translate(256, 128); x.scale(-1, -1); x.scale(1, 1.4); x.fillText('STOP', 128, 46); x.restore(); // drawn turned half round: the road decal shows it that way round, so drivers read it the right way up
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
  if (name === 'trail') TEX[name] = photoTex('textures/pbr/rocky_trail_diff_1k.jpg', () => noiseTex('#8a7a62', ['#7a6a52', '#9a8a72'], { count: 900, seed: 13 }));
  if (name === 'lot') TEX[name] = noiseTex('#8c9199', ['#7d828a', '#9aa0a8'], { count: 900, seed: 11 });
  return TEX[name];
}
// A seamless water-ripple normal map, made from a few overlapping wave patterns (all whole numbers of waves
// across the tile, so the edges match up).
function rippleNormals(N = 256) {
  const h = new Float32Array(N * N), T = Math.PI * 2;
  const waves = [[3, 1, 1.0, 0.3], [1, 4, 0.8, 1.7], [5, -2, 0.5, 2.9], [-2, 6, 0.4, 0.8], [7, 3, 0.25, 4.1], [-6, 5, 0.22, 5.3], [9, -7, 0.12, 0.4], [11, 4, 0.1, 2.2]];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0; for (const [a, b, amp, ph] of waves) v += amp * Math.sin(T * (a * x + b * y) / N + ph);
    h[y * N + x] = v;
  }
  const c = document.createElement('canvas'); c.width = c.height = N; const ctx = c.getContext('2d'), img = ctx.createImageData(N, N);
  const at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 2.2, dy = (at(x, y + 1) - at(x, y - 1)) * 2.2, l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
    img.data[i] = (-dx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

// Grass that isn't one flat colour: big soft darker and lighter patches, smaller clumps, and a few
// sun-dried yellowish areas, worked out from the position on the ground (no extra pictures to load).
const GRASS_NOISE = `
float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y); }
varying vec3 vGW;`;
// Sand at the water's edge is darker and shinier (wet), with a lighter tide line just above it.
const WET_SAND = `float wetSand = clamp(vSand, 0.0, 1.0) * smoothstep(${(RIVER.water + 0.4).toFixed(2)}, ${(RIVER.water + 0.06).toFixed(2)}, vGW.y);
float tideLine = clamp(vSand, 0.0, 1.0) * smoothstep(${(RIVER.water + 0.38).toFixed(2)}, ${(RIVER.water + 0.46).toFixed(2)}, vGW.y) * smoothstep(${(RIVER.water + 0.62).toFixed(2)}, ${(RIVER.water + 0.5).toFixed(2)}, vGW.y);
diffuseColor.rgb *= mix(vec3(1.0), vec3(0.6, 0.57, 0.52), wetSand);
diffuseColor.rgb *= 1.0 + tideLine * 0.08;
{ // wind ripples in the dry sand: faint wavy light and dark lines
  float rip = sin(dot(vGW.xz, vec2(0.8, 0.6)) * 5.2 + gNoise(vGW.xz * 0.3) * 7.0);
  diffuseColor.rgb *= 1.0 + rip * 0.075 * clamp(vSand, 0.0, 1.0) * (1.0 - wetSand);
}
{ // shadows of the clouds drifting over the land
  vec2 cq = vGW.xz * 0.0055 + vec2(uTime * 0.0042, uTime * 0.0027);
  if (uDetail > 0.5) diffuseColor.rgb *= mix(1.0, 0.74, smoothstep(0.56, 0.74, gNoise(cq) * 0.62 + gNoise(cq * 2.4 + 5.0) * 0.38));
}
{ // sunlight focused by the waves: bright wobbling lines on the sea floor in the shallows
  float under = ${RIVER.water.toFixed(2)} - vGW.y;
  if (uDetail > 0.5 && under > 0.02 && under < 7.0) {
    vec2 cp = vGW.xz * 0.55, ci = cp; float cc = 1.0, ct = uTime * 0.55;
    for (int n = 0; n < 3; n++) {
      float tt = ct * (1.0 - 3.5 / float(n + 1));
      ci = cp + vec2(cos(tt - ci.x) + sin(tt + ci.y), sin(tt - ci.y) + cos(tt + ci.x));
      cc += 1.0 / length(vec2(cp.x / (sin(ci.x + tt) / 0.005), cp.y / (cos(ci.y + tt) / 0.005)));
    }
    cc /= 3.0; cc = 1.17 - pow(cc, 1.4); cc = pow(abs(cc), 7.0);
    float cfade = smoothstep(0.02, 0.4, under) * (1.0 - smoothstep(2.5, 7.0, under));
    diffuseColor.rgb *= 1.0 + clamp(cc, 0.0, 2.0) * 0.55 * cfade;
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.82, 0.92, 0.9), smoothstep(0.0, 3.0, under)); // light gets bluer and dimmer with depth
  }
}`;
const GRASS_COLOUR = `
{
  float gBig = gNoise(vGW.xz * 0.045), gSmall = gNoise(vGW.xz * 0.23), gDry = gNoise(vGW.xz * 0.018 + 7.3);
  diffuseColor.rgb *= vec3(0.41, 0.5, 0.33) * mix(0.6, 1.3, gBig * 0.6 + gSmall * 0.4); // a deeper, less neon green with darker and lighter patches
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.3, 1.08, 0.62), smoothstep(0.55, 0.9, gDry) * 0.7);
}`;
// Snow that settles when it snows: lawns, fields, hills and beaches turn white (roads and sidewalks are separate
// surfaces, so they stay clear). SNOW_LEVEL rises while it snows and melts when it stops.
export const SNOW_LEVEL = { value: 0 };
const SNOW_COVER = `
{
  float sN = fract(sin(dot(floor(vGW.xz * 2.5), vec2(12.9898, 78.233))) * 43758.5453);
  float sBig = gNoise(vGW.xz * 0.08);
  float snowAmt = clamp(uSnow * 1.3 - 0.25 * sBig - 0.08 * sN, 0.0, 1.0) * smoothstep(${(RIVER.water + 0.05).toFixed(2)}, ${(RIVER.water + 0.35).toFixed(2)}, vGW.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.94, 0.98) * (0.93 + 0.07 * sN), snowAmt);
}`;
// Snow on everything else that faces up (roofs, sidewalks, cars, trees, benches…), but not the roads.
const SNOW_TOP = `
{
  float sUp = smoothstep(0.45, 0.8, vSnowN.y);
  float sN2 = fract(sin(dot(floor(vSnowP.xz * 3.0), vec2(12.9898, 78.233))) * 43758.5453);
  float sAmt = clamp(uSnowTop * 1.25 - 0.1 * sN2, 0.0, 1.0) * sUp;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.94, 0.98) * (0.94 + 0.06 * sN2), sAmt);
}`;
const noSnow = (m) => { m.userData.noSnow = true; return m; }; // road paint stays clear with the road
export function snowMaterial(m) {
  if (!m || m.userData.snowy || m.userData.noSnow || m.transparent || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) return;
  m.userData.snowy = true;
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    sh.uniforms.uSnowTop = SNOW_LEVEL;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSnowN;\nvarying vec3 vSnowP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 sn = objectNormal; vec4 sp = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n sn = mat3(instanceMatrix) * sn; sp = instanceMatrix * sp;\n#endif\n vSnowN = normalize(mat3(modelMatrix) * sn); vSnowP = (modelMatrix * sp).xyz; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnowTop;\nvarying vec3 vSnowN;\nvarying vec3 vSnowP;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + SNOW_TOP);
  };
  m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + '|snowTop'; };
  m.needsUpdate = true;
}
function addGrassVariation(sh, withSnow = true) {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  sh.uniforms.uSnow = SNOW_LEVEL;
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow;\n' + GRASS_NOISE)
    .replace('#include <map_fragment>', '#include <map_fragment>\n' + GRASS_COLOUR + (withSnow ? SNOW_COVER : ''));
}
function texMat(name, repeatX, repeatY = repeatX, extra = {}) {
  const base = tex(name);
  const t = base.clone(); t.repeat.set(repeatX, repeatY); // clones share the image, so they update when it loads
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.92, metalness: 0, ...extra });
  if (name === 'grass') { m.onBeforeCompile = addGrassVariation; m.customProgramCacheKey = () => 'grassVar'; m.userData.noSnow = true; } // (grass has its own snow)
  if (name.startsWith('road')) m.userData.noSnow = true; // roads stay clear
  return m;
}

// ---------- Tropical water: colour by depth, see-through shallows, surf at the shore ----------
// The sea floor's height is drawn once from above into a small picture (a 'depth map'). The water then reads how deep it
// is at each spot: pale clear aqua over the sand, turquoise further out, deep blue in open water, and white foam where
// the waves meet the beach.
const WATER_SPAN = 1400, DEPTH_MAX = 9;
export const WATER_TIME = { value: 0 };
export const WATER_DETAIL = { value: 1 }; // 0 on Low quality: skip the swell, reef patches, fine chop, cloud shadows and caustics
function tropicalWater(renderer, groundGeo, mat, mounds = []) { // mounds: [x, z, r] rocks standing in the surf
  const RES = 1024;
  const rt = new THREE.WebGLRenderTarget(RES, RES, { depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const s = new THREE.Scene(); s.background = new THREE.Color(1, 1, 1); // outside the ground = open ocean
  const heightMat = new THREE.ShaderMaterial({
    vertexShader: 'varying float vY; void main() { vY = (modelMatrix * vec4(position, 1.0)).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying float vY; void main() { float d = clamp((${RIVER.water.toFixed(2)} - vY) / ${DEPTH_MAX.toFixed(1)}, 0.0, 1.0); gl_FragColor = vec4(d, d, d, 1.0); }`,
  });
  s.add(new THREE.Mesh(groundGeo, heightMat));
  // each rock in the surf as a little cone of 'sea floor', so foam wraps round it and the water is shallower beside it
  const cone = new THREE.ConeGeometry(1, 1, 16);
  for (const [x, z, r] of mounds) { const m = new THREE.Mesh(cone, heightMat); m.scale.set(r * 1.5, 2.4, r * 1.5); m.position.set(x, RIVER.water + 0.4, z); s.add(m); }
  const H = WATER_SPAN / 2, cam = new THREE.OrthographicCamera(-H, H, H, -H, 1, 600);
  cam.position.set(0, 300, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); // screen right = +x, screen bottom = +z
  const prevT = renderer.getRenderTarget(), prevTM = renderer.toneMapping, prevCS = renderer.outputColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(rt); renderer.render(s, cam); renderer.setRenderTarget(prevT);
  renderer.toneMapping = prevTM;
  heightMat.dispose(); cone.dispose();
  // A blurred copy: how close the nearest land or sandbank is (spreads ~70 m). Far from it the sea turns deep blue.
  const rt2 = new THREE.WebGLRenderTarget(256, 256, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { src: { value: rt.texture } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D src; varying vec2 vUv;
      void main() {
        float sum = 0.0, wsum = 0.0;
        for (int i = -7; i <= 7; i++) for (int j = -7; j <= 7; j++) {
          vec2 o = vec2(float(i), float(j)) / 7.0; float w = exp(-dot(o, o) * 2.0);
          float d = texture2D(src, vUv + o * ${(70 / WATER_SPAN).toFixed(4)}).r * ${DEPTH_MAX.toFixed(1)};
          sum += w * (1.0 - smoothstep(0.3, 2.6, d)); wsum += w;
        }
        float near = sum / wsum; gl_FragColor = vec4(near, near, near, 1.0);
      }`,
    depthTest: false, depthWrite: false,
  }));
  const qs = new THREE.Scene(); qs.add(quad);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(rt2); renderer.render(qs, cam); renderer.setRenderTarget(prevT);
  renderer.toneMapping = prevTM;
  quad.material.dispose(); quad.geometry.dispose();
  mat.customProgramCacheKey = () => 'tropicalWater';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.depthMap = { value: rt.texture };
    sh.uniforms.nearMap = { value: rt2.texture };
    sh.uniforms.uTime = WATER_TIME;
    sh.uniforms.uDetail = WATER_DETAIL;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D depthMap; uniform sampler2D nearMap; uniform float uTime; uniform float uDetail; varying vec2 vWXZ; float wFoam; vec2 wSwell;
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  vec2 duv = vec2((vWXZ.x + ${H.toFixed(1)}) / ${WATER_SPAN.toFixed(1)}, (${H.toFixed(1)} - vWXZ.y) / ${WATER_SPAN.toFixed(1)});
  float inside = step(0.0, duv.x) * step(duv.x, 1.0) * step(0.0, duv.y) * step(duv.y, 1.0);
  float d = mix(1.0, texture2D(depthMap, duv).r, inside) * ${DEPTH_MAX.toFixed(1)}; // metres of water here
  // swell: low waves rolling in toward the beach, steepening in the shallows (tilts the surface; see the normals)
  vec2 ge = vec2(${(2 / 1024).toFixed(5)}, 0.0);
  vec2 grad = vec2(texture2D(depthMap, duv + ge.xy).r - texture2D(depthMap, duv - ge.xy).r, texture2D(depthMap, duv + ge.yx).r - texture2D(depthMap, duv - ge.yx).r);
  if (uDetail < 0.5) grad = vec2(0.0);
  float gl = length(grad);
  float swellPh = d * 2.2 + uTime * 1.25;
  wSwell = gl > 1e-5 ? -(grad / gl) * cos(swellPh) * 0.32 * smoothstep(0.08, 0.5, d) * (1.0 - smoothstep(1.6, 3.2, d)) * inside : vec2(0.0);
  float var = dot(diffuseColor.rgb, vec3(0.33)) / max(dot(diffuse, vec3(0.33)), 0.001); // the old ripple-colour noise, as a brightness wobble
  float nearLand = inside * texture2D(nearMap, duv).r;
  float open = (1.0 - smoothstep(0.03, 0.45, nearLand)) * smoothstep(1.6, 2.6, d); // open sea, away from every beach
  vec3 shallow = vec3(0.56, 0.93, 0.88), turq = vec3(0.11, 0.70, 0.77), deep = vec3(0.03, 0.36, 0.60), ocean = vec3(0.01, 0.16, 0.38);
  vec3 c = mix(shallow, turq, smoothstep(0.15, 1.8, d));
  c = mix(c, deep, smoothstep(2.2, 6.0, d));
  c = mix(c, mix(deep, ocean, smoothstep(0.5, 1.0, open)), smoothstep(0.0, 0.6, open));
  // dark patches of coral and sea grass on the lagoon floor, seen through the water
  float reef = uDetail < 0.5 ? 0.0 : smoothstep(0.58, 0.78, wNoise(vWXZ * 0.045 + 3.1) * 0.7 + wNoise(vWXZ * 0.21) * 0.3) * smoothstep(0.7, 1.4, d) * (1.0 - open) * inside;
  c *= mix(vec3(1.0), vec3(0.42, 0.66, 0.62), reef * 0.75);
  // the river through town is fresh water: a deeper green-teal, not lagoon turquoise
  float river = (1.0 - smoothstep(${(RIVER.bank + 2).toFixed(1)}, ${(RIVER.bank + 10).toFixed(1)}, abs(vWXZ.y - ${RIVER.z.toFixed(1)}))) * (1.0 - smoothstep(${(ISLAND.town - 10).toFixed(1)}, ${(ISLAND.town + 15).toFixed(1)}, vWXZ.x));
  c = mix(c, vec3(0.07, 0.36, 0.34) * mix(0.85, 1.1, smoothstep(0.0, 2.0, d)), river * 0.85);
  vec2 cq = vWXZ * 0.0055 + vec2(uTime * 0.0042, uTime * 0.0027); // the same cloud shadows as on the land
  if (uDetail > 0.5) c *= mix(1.0, 0.72, smoothstep(0.56, 0.74, wNoise(cq) * 0.62 + wNoise(cq * 2.4 + 5.0) * 0.38));
  diffuseColor.rgb = c * diffuse * mix(0.9, 1.12, clamp(var - 0.6, 0.0, 1.0));
  diffuseColor.a = opacity * mix(0.3, 0.88, smoothstep(0.0, 2.6, d)); // you can see the sand through the shallows
  diffuseColor.a = mix(diffuseColor.a, opacity, open);
  diffuseColor.a = mix(diffuseColor.a, max(diffuseColor.a, 0.8), river);
  if (uDetail < 0.5) diffuseColor.a = max(diffuseColor.a, 0.62); // Low draws straight to the screen, where see-through water over sand blends too green
  // surf: a foam line right at the shore that swells and pulls back, plus thin lines of waves rolling in
  float n = wNoise(vWXZ * 0.55 + vec2(uTime * 0.3, uTime * 0.2)) * 0.6 + wNoise(vWXZ * 1.7 - uTime * 0.4) * 0.4;
  float edge = 1.0 - smoothstep(0.0, 0.07 + 0.09 * (0.5 + 0.5 * sin(uTime * 1.1 + vWXZ.x * 0.05 + vWXZ.y * 0.04)), d);
  float rollers = smoothstep(0.86, 0.99, sin(swellPh + 1.2 + n * 0.8)) * (1.0 - smoothstep(0.3, 1.6, d)) * inside;
  wFoam = clamp(edge * smoothstep(0.3, 0.7, n + 0.1) + rollers * smoothstep(0.35, 0.7, n) * 0.85, 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 0.99, 1.0) * diffuse, wFoam);
  diffuseColor.a = max(diffuseColor.a, wFoam * 0.95);
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.85, wFoam);')
      // at night the breaking surf glows a faint blue, like the bioluminescent plankton on tropical beaches
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.15, 0.65, 1.0) * wFoam * (1.0 - smoothstep(0.25, 0.6, dot(diffuse, vec3(0.33)))) * 0.38;')
      // far water fades into a blue haze, never the pale band the land fog gives
      .replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor * vec3(0.78, 0.88, 1.0), fogFactor * 0.6 );'))
      // three layers of ripples at different sizes and directions, so the repeating tile pattern disappears; calmer far away
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', `
    vec2 ru = vNormalMapUv; mat2 rot = mat2(0.799, -0.602, 0.602, 0.799);
    vec3 n1 = texture2D(normalMap, ru).xyz * 2.0 - 1.0;
    vec3 n2 = texture2D(normalMap, rot * ru * 0.41 + vec2(uTime * 0.004, -uTime * 0.003)).xyz * 2.0 - 1.0;
    vec3 n3 = texture2D(normalMap, rot * rot * ru * 0.09 - vec2(uTime * 0.0015, 0.0)).xyz * 2.0 - 1.0;
    vec3 n0 = uDetail > 0.5 ? texture2D(normalMap, rot * ru * 3.1 + vec2(-uTime * 0.012, uTime * 0.009)).xyz * 2.0 - 1.0 : vec3(0.0, 0.0, 1.0); // fine chop
    float vd = length(vViewPosition); // fine ripples fade out with distance before their repeating tiles can show
    vec2 rip = n0.xy * 0.45 * (1.0 - smoothstep(15.0, 90.0, vd)) + n1.xy * 0.45 * (1.0 - 0.75 * smoothstep(60.0, 300.0, vd)) + n2.xy * 0.35 + n3.xy * (0.2 + 0.25 * smoothstep(100.0, 400.0, vd));
    vec3 mapN = vec3(rip * mix(1.0, 0.45, smoothstep(30.0, 260.0, vd)), 1.0);
    mapN.xy *= mix(1.0, 0.35, wFoam);
    mapN.xy += wSwell;`));
  };
  mat.needsUpdate = true;
  return rt;
}

// Beach umbrella canvas: coloured and white stripes round the cone
const STRIPES = {};
function stripeTex(col) {
  if (STRIPES[col]) return STRIPES[col];
  const c = document.createElement('canvas'); c.width = 256; c.height = 16; const g = c.getContext('2d');
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f7f4ee' : col; g.fillRect(i * 32, 0, 32, 16); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (STRIPES[col] = t);
}
// Palapa thatch: streaky dry palm leaves
let THATCH = null;
function thatchMat() {
  if (THATCH) return THATCH;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'), r = seeded(31);
  g.fillStyle = '#b08d57'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 700; i++) { const v = r(); g.strokeStyle = `rgba(${Math.round(120 + v * 90)},${Math.round(90 + v * 70)},${Math.round(45 + v * 40)},0.8)`; g.lineWidth = 1 + r() * 2; const x = r() * 256; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - 0.5) * 8, 128); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1);
  return (THATCH = new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 1 }));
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
  sidewalk: () => pbrMat('concrete_pavers_02', 18, 18, { color: '#e8e4dc' }), curb: () => pbrMat('brushed_concrete', 12, 0.4, { color: '#d9d6cf', roughness: 0.95 }), white: () => noSnow(mat('#f4f4f4')), dash: () => noSnow(mat('#f5d042')),
  pole: () => mat('#3c4047'), lamp: () => mat('#fff3c4', { emissive: '#c9a84a' }), hydrant: () => mat('#d62828'),
  win: () => new THREE.MeshStandardMaterial({ color: '#557ea8', roughness: 0.1, metalness: 0.45 }), winLit: () => mat('#ffe8a3', { emissive: '#5c4a10' }), door: () => mat('#5d4037'),
  frame: () => mat('#e9e4da'), roofGrey: () => mat('#6d6d6d'), ac: () => mat('#b0b7bf'), wood: () => mat('#8d6e4f'),
  fence: () => mat('#f2efe8'), path: () => mat('#d9c7a1'), bench: () => mat('#8a5a3b'), metal: () => mat('#505860'),
  water: () => new THREE.MeshStandardMaterial({ color: '#4fc3f7', roughness: 0.1, metalness: 0.2 }), stone: () => mat('#cfcac0'), dirt: () => mat('#b08a5a'),
  edge: () => noSnow(mat('#f4f4f4')), bush: () => mat('#3f8f45', { flatShading: true }), bin: () => mat('#2e5e4e'), glassP: () => new THREE.MeshStandardMaterial({ color: '#a8d8f0', transparent: true, opacity: 0.45, roughness: 0.05, metalness: 0.3 }),
  red: () => mat('#d32f2f'), yellowM: () => mat('#fbc02d'), blueM: () => mat('#1e88e5'), sand: () => mat('#e8d39a'),
  tire: () => mat('#222222'), mail: () => mat('#2f5f9e'),
  shingle: () => pbrMat('clay_roof_tiles_02', 0.4, 0.4), shingle2: () => pbrMat('grey_roof_tiles', 0.4, 0.4), shingle3: () => pbrMat('clay_roof_tiles_02', 0.4, 0.4, { color: '#e0a080' }),
};
const flower = (c) => () => mat(c);

export function labelSprite(text, bg = '#ffffff', fg = '#1b1b1b', scale = 1) {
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

// A billboard face: a joke on top and its punchline underneath, shrunk to fit.
function jokeTexture(q, a, i) {
  const W = 1024, H = 450, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const themes = [['#1d3557', '#ffd23f', '#ffffff'], ['#6a1b9a', '#ffe082', '#ffffff'], ['#00695c', '#fff176', '#ffffff'], ['#c62828', '#ffffff', '#ffe0b2']];
  const [bg, top, bottom] = themes[i % themes.length];
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(255,255,255,0.25)'; x.lineWidth = 6;
  // a few chalk-style math doodles in the corners
  x.font = 'bold 60px system-ui, sans-serif'; x.fillStyle = 'rgba(255,255,255,0.12)';
  x.fillText('π', 30, 80); x.fillText('÷', W - 80, 80); x.fillText('√', 40, H - 30); x.fillText('∞', W - 100, H - 30);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  const fit = (text, size, maxW, weight) => { let s = size; do { x.font = `${weight} ${s}px system-ui, sans-serif`; s -= 2; } while (x.measureText(text).width > maxW && s > 20); };
  const wrap = (text, maxW) => { const words = text.split(' '); const lines = ['']; for (const w of words) { const t = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w; if (x.measureText(t).width > maxW && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = t; } return lines; };
  x.font = 'bold 64px system-ui, sans-serif';
  let lines = wrap(q, W - 120);
  if (lines.length > 2) { x.font = 'bold 52px system-ui, sans-serif'; lines = wrap(q, W - 120); }
  x.fillStyle = top;
  lines.forEach((l, k) => x.fillText(l, W / 2, 95 + k * 72 - (lines.length - 1) * 20));
  fit(a, 84, W - 100, '900');
  x.fillStyle = bottom; x.fillText(a, W / 2, H - 105);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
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
  mat.color.setRGB(1.5, 1.55, 1.15); // the photo is darker than the lawns; without this the tufts read as dark specks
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
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal); // both sides lit the same way (no dark back faces)');
  };
  const inst = new THREE.InstancedMesh(geo, mat, spots.length);
  inst.name = 'grassTufts';
  const d = new THREE.Object3D();
  spots.forEach(([x, z, y, s], i) => { d.position.set(x, y, z); d.rotation.set(0, (i * 2.399) % 6.283, 0); d.scale.set(s, s * (0.8 + ((i * 7) % 5) * 0.1), s); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); });
  if (spots.some((p) => p[4])) { // optional tint per tuft (dune grass is drier and paler)
    const white = new THREE.Color(1, 1, 1), tint = new THREE.Color();
    spots.forEach((p, i) => inst.setColorAt(i, p[4] ? tint.set(p[4]) : white));
  }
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
        const lit = rng() < 0.33; // about a third of the rooms have their lights on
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
const prop = (key, x, y, z, ry = 0, sc = 1) => STREET && (key === 'tyre' || !(inRampLane(x, z) || (Math.abs(x - WASH.x) < 9 && Math.abs(z - WASH.z) < WASH.len / 2 + 14) || (Math.abs(x - LOOP.x) < 50 && Math.abs(z - LOOP.z) < 14))) && STREET.place(key, x, y, z, ry, sc);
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

const houseMats = new Map();
// Painted clapboard siding: white boards with a shadow under each one (tinted per house).
let clapCache = null;
function clapboardTex() {
  if (clapCache) return clapCache;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  for (let b = 0; b < 8; b++) {
    const g = x.createLinearGradient(0, b * 32, 0, b * 32 + 32);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.8, '#ecebe6'); g.addColorStop(0.93, '#b9b7b0'); g.addColorStop(1, '#8f8d87');
    x.fillStyle = g; x.fillRect(0, b * 32, 256, 32);
  }
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.04})`; x.fillRect(Math.random() * 256, Math.random() * 256, 3, 1); }
  clapCache = new THREE.CanvasTexture(c); clapCache.colorSpace = THREE.SRGBColorSpace; clapCache.wrapS = clapCache.wrapT = THREE.RepeatWrapping; clapCache.repeat.set(0.35, 0.35); clapCache.anisotropy = 8;
  return clapCache;
}
function makeSmallHouse(scene, B, rng, x, z, faceZ) {
  const w = 8 + Math.floor(rng() * 3), d = 7 + Math.floor(rng() * 2), h = 3.6 + rng() * 0.8;
  // island cottages: pastel stucco or painted siding, white trim, coloured shutters
  const colors = ['#f6e3c3', '#cfe6fb', '#ffd9d2', '#d6f0cf', '#fff1a8', '#e3d7f6', '#fdfdfb', '#c9efe8'];
  const ci = Math.floor(rng() * colors.length), stucco = rng() < 0.5;
  const mkey = (stucco ? 's' : 'p') + ci;
  if (!houseMats.has(mkey)) houseMats.set(mkey, stucco
    ? pbrMat('white_stucco_02', 0.35, 0.35, { color: new THREE.Color(colors[ci]).multiplyScalar(1.25), normalScale: 0.7 })
    : new THREE.MeshStandardMaterial({ map: clapboardTex(), bumpMap: clapboardTex(), bumpScale: 2, color: colors[ci], roughness: 0.8 }));
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), houseMats.get(mkey));
  // box UVs: scale so the texture keeps the same size on every wall
  { const uv = body.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) { const f = Math.floor(i / 4); const sx = f < 2 ? d : w, sy = f === 2 || f === 3 ? d : h; uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy); } }
  body.position.set(x, h / 2, z); body.castShadow = true; body.receiveShadow = true; scene.add(body);
  B.box(w + 0.2, 0.5, d + 0.2, 'base', () => mat('#8f8a80'), { x, y: 0.25, z }); // foundation
  // white corner boards and a band under the eaves
  for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.box(0.22, h, 0.22, 'frame', M.frame, { x: x + ox * w / 2, y: h / 2, z: z + oz * d / 2 });
  B.box(w + 0.3, 0.3, d + 0.3, 'frame', M.frame, { x, y: h - 0.15, z });
  // front steps and a small porch roof on two posts over the door
  B.box(2, 0.25, 1.2, 'stone', M.stone, { x, y: 0.12, z: z + faceZ * (d / 2 + 0.6) });
  B.box(2.8, 0.15, 1.8, 'frame', M.frame, { x, y: 2.75, z: z + faceZ * (d / 2 + 0.9) });
  for (const ox of [-1.25, 1.25]) B.box(0.16, 2.7, 0.16, 'frame', M.frame, { x: x + ox, y: 1.35, z: z + faceZ * (d / 2 + 1.65) });
  const shutter = ['#2f6f8f', '#3c7a4a', '#9b3d3d', '#5c5c8a', '#2b4c6f'][Math.floor(rng() * 5)];
  const shutterKey = 'shut' + shutter;
  const win = (wx, wz, face, rot) => { // a window with frame, sill and shutters, on any wall
    B.box(1.5, 1.4, 0.12, 'frame', M.frame, { x: wx, y: 2.1, z: wz, ry: rot });
    B.box(1.2, 1.1, 0.16, 'win', M.win, { x: wx, y: 2.1, z: wz, ry: rot });
    B.box(1.7, 0.1, 0.3, 'frame', M.frame, { x: wx + Math.sin(rot) * 0.1 * face, y: 1.38, z: wz + Math.cos(rot) * 0.1 * face, ry: rot });
    for (const s of [-1, 1]) B.box(0.5, 1.4, 0.08, shutterKey, () => mat(shutter), { x: wx + Math.cos(rot) * s * 1.05, y: 2.1, z: wz - Math.sin(rot) * s * 1.05, ry: rot });
  };
  const roofKey = ['shingle', 'shingle2', 'shingle3'][Math.floor(rng() * 3)];
  B.add(gableRoofGeo(w, d, 2.6), roofKey, M[roofKey], { x, y: h, z });
  const fz = z + faceZ * (d / 2 + 0.08);
  B.box(1.5, 2.45, 0.14, 'frame', M.frame, { x, y: 1.2, z: fz });
  B.box(1.2, 2.2, 0.2, 'door', M.door, { x, y: 1.1, z: fz });
  for (const ox of [-w / 4 - 0.4, w / 4 + 0.4]) win(x + ox, fz, faceZ, 0);
  for (const sx of [-1, 1]) win(x + sx * (w / 2 + 0.08), z, sx, Math.PI / 2);   // side windows
  win(x, z - faceZ * (d / 2 + 0.08), -faceZ, 0);                                  // back window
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

// A small house at any spot, height and angle (used on the winding streets of the Heights).
function placeHouse(scene, B, rng, x, y, z, ry, colliders) {
  const Bh = new Batcher(), g = new THREE.Group();
  const hs = makeSmallHouse(g, Bh, rng, 0, 0, 1);
  const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  for (const [key, grp] of Bh.groups) {
    if (!B.groups.has(key)) B.groups.set(key, { mat: grp.mat, geos: [] });
    for (const geo of grp.geos) B.groups.get(key).geos.push(geo.applyMatrix4(m));
  }
  g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
  // a stone plinth so the house never floats where the ground slopes
  B.box(hs.w + 0.5, 2.4, hs.d + 0.5, 'stone', M.stone, { x, y: y - 1.0, z, ry });
  // collision: small boxes covering the turned footprint
  const c = Math.cos(ry), s = Math.sin(ry);
  for (let u = -hs.w / 2 + 1.2; u <= hs.w / 2 - 1.2 + 0.01; u += (hs.w - 2.4) / 2) {
    for (let v = -hs.d / 2 + 1.2; v <= hs.d / 2 - 1.2 + 0.01; v += (hs.d - 2.4) / 2) {
      const px = x + u * c + v * s, pz = z - u * s + v * c;
      colliders.push({ minX: px - 1.4, maxX: px + 1.4, minZ: pz - 1.4, maxZ: pz + 1.4, top: y + 8 });
    }
  }
  return hs;
}

// Merge every mesh in a group into one mesh per material (a building of 400 pieces draws in ~20 calls).
function mergeByMaterial(g) {
  g.updateMatrixWorld(true);
  const by = new Map();
  g.traverse((o) => {
    if (!o.isMesh) return;
    let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    geo.applyMatrix4(o.matrixWorld);
    for (const n of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(n)) geo.deleteAttribute(n);
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!by.has(o.material)) by.set(o.material, { geos: [], shadow: o.castShadow });
    by.get(o.material).geos.push(geo);
  });
  const out = new THREE.Group();
  for (const [m, { geos, shadow }] of by) {
    const merged = mergeGeometries(geos, false); if (!merged) continue;
    const mesh = new THREE.Mesh(merged, m); mesh.castShadow = shadow; mesh.receiveShadow = true; out.add(mesh);
  }
  return out;
}
function bandTex(text, bg, fg, W, H, { font = 'bold', border = null } = {}) {
  const cw = 1024, ch = Math.max(32, Math.round(1024 * H / W)), c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, cw, ch);
  if (border) { x.strokeStyle = border; x.lineWidth = ch * 0.08; x.strokeRect(ch * 0.06, ch * 0.06, cw - ch * 0.12, ch - ch * 0.12); }
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  let size = ch * 0.72; x.font = `${font} ${size}px Georgia, 'Times New Roman', serif`;
  while (x.measureText(text).width > cw * 0.9 && size > 8) { size -= 2; x.font = `${font} ${size}px Georgia, 'Times New Roman', serif`; }
  if (fg === '#ffd54f' || fg === '#f6c445') { x.shadowColor = 'rgba(0,0,0,0.5)'; x.shadowBlur = 4; x.shadowOffsetY = 2; }
  x.fillText(text, cw / 2, ch * 0.54);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function plaque(text, bg, fg, W, H, opts) {
  return new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: bandTex(text, bg, fg, W, H, opts), roughness: 0.5 }));
}
function flutedColumn(r, h, flutes = 16) {
  const geo = new THREE.CylinderGeometry(r, r * 1.06, h, flutes * 4, 1, true);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 - 0.07 * Math.pow(Math.max(0, Math.cos(a * flutes)), 2);
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  geo.computeVertexNormals(); return geo;
}

// ---------- The Math Bank: a classical bank with a portico, a pediment, a copper dome and a gold coin ----------
function buildBank(g, w, d, h, st = {}) {
  const add = (geo, m, x, y, z, ry = 0, rx = 0, rz = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); me.castShadow = true; me.receiveShadow = true; g.add(me); return me; };
  const box = (bw, bh, bd, m, x, y, z, ry = 0) => add(new THREE.BoxGeometry(bw, bh, bd), m, x, y, z, ry);
  const stone = pbrMat('white_stucco_02', 3, 2, { color: '#f3ead6', normalScale: 0.5 });
  const lime = mat('#efe6d3', { roughness: 0.7 }), lime2 = mat('#e2d6bf', { roughness: 0.8 }), marble = mat('#f8f5ee', { roughness: 0.45 });
  const granite = pbrMat('brushed_concrete', 4, 1, { color: '#a49d90' });
  const groove = mat('#bfb39b'), glass = new THREE.MeshStandardMaterial({ color: '#2e4a5e', roughness: 0.08, metalness: 0.6 });
  const bronze = mat('#6b4a2b', { roughness: 0.35, metalness: 0.6 }), gold = mat('#d8a92a', { roughness: 0.28, metalness: 0.85 });
  const copper = mat('#5fae92', { roughness: 0.55, metalness: 0.25 }), lead = mat('#7d8a90', { roughness: 0.6 }), black = mat('#22262b', { roughness: 0.5 });
  const lampM = new THREE.MeshStandardMaterial({ color: '#fff4cf', emissive: '#ffcf6b', emissiveIntensity: 1.3 });
  const P = 1.2, front = d / 2;
  // podium, porch and steps
  box(w + 2, P, d + 2, granite, 0, P / 2, 0);
  box(w - 1, P, 4.6, granite, 0, P / 2, front + 2.2);
  box(w + 2.3, 0.18, d + 2.3, lime2, 0, P - 0.05, 0);
  box(w - 0.4, 0.8, 1.1, lime2, 0, 0.4, front + 5.0);
  box(w + 0.4, 0.4, 2.2, lime2, 0, 0.2, front + 5.5);
  // the hall: limestone with rusticated lower courses, a belt course and corner pilasters
  box(w, h - P, d, stone, 0, P + (h - P) / 2, 0);
  for (let y = P + 0.7; y < 4.6; y += 0.7) box(w + 0.05, 0.07, d + 0.05, groove, 0, y, 0);
  box(w + 0.4, 0.4, d + 0.4, lime, 0, 4.8, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(1.2, h - P, 1.2, lime, sx * (w / 2 - 0.4), P + (h - P) / 2, sz * (d / 2 - 0.4));
  // tall arched windows with stone surrounds, keystones and sills
  const archWin = (x, z, ry, y0 = 5.6, ww = 1.7, wh = 3.0) => {
    const wg = new THREE.Group(); wg.position.set(x, 0, z); wg.rotation.y = ry; g.add(wg);
    const m = (geo, mm, px, py, pz, rz = 0) => { const me = new THREE.Mesh(geo, mm); me.position.set(px, py, pz); me.rotation.z = rz; me.castShadow = true; wg.add(me); };
    m(new THREE.BoxGeometry(ww, wh, 0.1), glass, 0, y0 + wh / 2, 0.02);
    m(new THREE.CylinderGeometry(ww / 2, ww / 2, 0.1, 18, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), glass, 0, y0 + wh, 0.02);
    for (const sx of [-1, 1]) m(new THREE.BoxGeometry(0.22, wh, 0.22), lime, sx * (ww / 2 + 0.11), y0 + wh / 2, 0.08);
    m(new THREE.TorusGeometry(ww / 2 + 0.11, 0.11, 6, 18, Math.PI), lime, 0, y0 + wh, 0.08);
    m(new THREE.BoxGeometry(0.4, 0.5, 0.3), lime2, 0, y0 + wh + ww / 2 + 0.1, 0.1);
    m(new THREE.BoxGeometry(ww + 0.7, 0.16, 0.4), lime, 0, y0 - 0.08, 0.15);
    m(new THREE.BoxGeometry(0.06, wh, 0.12), bronze, 0, y0 + wh / 2, 0.08);
    for (let k = 1; k < 3; k++) m(new THREE.BoxGeometry(ww, 0.06, 0.12), bronze, 0, y0 + k * wh / 3, 0.08);
  };
  for (const sx of [-1, 1]) for (const z of [-4, 0, 4]) archWin(sx * (w / 2 + 0.02), z, sx * Math.PI / 2);
  for (const x of [-7.5, -2.5, 2.5, 7.5]) archWin(x, -d / 2 - 0.02, Math.PI);
  for (const x of [-6.8, 6.8]) archWin(x, front + 0.02, 0);
  // lower windows (small and square) on the rusticated part
  for (const sx of [-1, 1]) for (const z of [-4, 0, 4]) { const wg = box(0.1, 1.3, 1.3, glass, sx * (w / 2 + 0.03), 2.9, z); box(0.16, 0.12, 1.6, lime, sx * (w / 2 + 0.06), 2.2, z); }
  // the grand entrance: bronze doors, a glass transom and a little pediment
  box(4.2, 6.1, 0.3, lime, 0, P + 3.05, front + 0.1);
  box(3.2, 4.1, 0.2, bronze, 0, P + 2.05, front + 0.2);
  box(0.06, 4.1, 0.24, black, 0, P + 2.05, front + 0.22);
  for (const sx of [-1, 1]) { for (let r = 0; r < 3; r++) box(1.2, 1.0, 0.04, mat('#5a3d22', { roughness: 0.4, metalness: 0.6 }), sx * 0.8, P + 0.8 + r * 1.25, front + 0.31); box(0.1, 0.8, 0.12, gold, sx * 0.2, P + 2.1, front + 0.36); }
  box(3.2, 1.3, 0.12, glass, 0, P + 4.85, front + 0.22);
  add(gableRoofGeo(4.0, 0.6, 0.9), lime, 0, P + 6.1, front + 0.3);
  // portico: six fluted marble columns with bases and capitals
  const colH = h - P - 0.9, cz = front + 2.9;
  const shaft = flutedColumn(0.5, colH - 0.9);
  for (let i = 0; i < 6; i++) {
    const x = -8.75 + i * 3.5;
    box(1.4, 0.3, 1.4, lime2, x, P + 0.15, cz);
    add(new THREE.TorusGeometry(0.58, 0.14, 8, 20).rotateX(Math.PI / 2), marble, x, P + 0.42, cz);
    add(shaft, marble, x, P + 0.45 + (colH - 0.9) / 2, cz);
    const top = P + 0.45 + colH - 0.9;
    add(new THREE.CylinderGeometry(0.75, 0.55, 0.3, 20), marble, x, top + 0.15, cz);
    for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.2, 0.2, 1.1, 12).rotateX(Math.PI / 2), marble, x + sx * 0.62, top + 0.18, cz);
    box(1.6, 0.22, 1.5, marble, x, top + 0.41, cz);
  }
  // entablature: architrave, a frieze with the name, dentils and a cornice
  const ez = (-d / 2 - 0.6 + cz + 1.1) / 2, ed = cz + 1.1 + d / 2 + 0.6;
  box(w + 1.2, 0.75, ed, lime, 0, h + 0.375, ez);
  box(w + 0.8, 1.0, ed - 0.3, stone, 0, h + 1.25, ez);
  box(w + 2.0, 0.36, ed + 1.0, lime, 0, h + 1.93, ez);
  const fz = ez + ed / 2;
  for (let x = -w / 2 - 0.5; x <= w / 2 + 0.5; x += 0.6) box(0.24, 0.22, 0.3, lime2, x, h + 1.64, fz - 0.05);
  for (const sx of [-1, 1]) for (let z = -d / 2; z < fz; z += 0.6) box(0.3, 0.22, 0.24, lime2, sx * (w / 2 + 0.45), h + 1.64, z);
  const name = plaque(st.isle ? st.name.toUpperCase() : 'MATH BANK', '#f1e8d4', '#2b5d34', w - 1, 0.85); name.position.set(0, h + 1.25, fz - 0.14); g.add(name);
  const est = plaque('EST. 1 + 1 = 2', '#efe6d3', '#7a6a50', 6, 0.45); est.position.set(0, h + 0.38, fz + 0.01); g.add(est);
  // the pediment, with a gold coin in it
  add(gableRoofGeo(w + 1.0, 1.0, 3.4), lime, 0, h + 2.1, fz - 0.4);
  add(gableRoofGeo(w - 1.2, 0, 2.6), lime2, 0, h + 2.35, fz + 0.16);
  add(gableRoofGeo(w + 1.4, 7.7, 3.6), lead, 0, h + 2.08, 7.25);
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.16, 32).rotateX(Math.PI / 2), [gold, new THREE.MeshStandardMaterial({ map: coinFace(), roughness: 0.3, metalness: 0.7 }), gold]);
  coin.position.set(0, h + 3.3, fz + 0.66); coin.rotation.z = Math.PI / 2; g.userData.keepOut = [coin];
  // a balustrade around the roof behind the pediment
  const by = h + 2.1;
  const ball = new THREE.CylinderGeometry(0.09, 0.13, 0.7, 8);
  for (const sx of [-1, 1]) { for (let z = -d / 2 - 0.6; z < 3; z += 0.55) add(ball, marble, sx * (w / 2 + 0.5), by + 0.35, z); box(0.3, 0.14, 10.6, lime, sx * (w / 2 + 0.5), by + 0.77, -2.3); }
  for (let x = -w / 2 - 0.5; x <= w / 2 + 0.5; x += 0.55) add(ball, marble, x, by + 0.35, -d / 2 - 0.6);
  box(w + 1.3, 0.14, 0.3, lime, 0, by + 0.77, -d / 2 - 0.6);
  // the dome: a drum with pilasters and round windows, ribbed copper, a lantern and a gold finial
  const dz = -2.2, dy = by + 0.5, R = 4.0;
  add(new THREE.CylinderGeometry(R + 0.4, R + 0.6, 0.5, 40), lime, 0, dy - 0.25, dz);
  add(new THREE.CylinderGeometry(R, R, 2.6, 40), stone, 0, dy + 1.3, dz);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, c = Math.cos(a), s2 = Math.sin(a);
    box(0.4, 2.6, 0.25, lime, c * (R + 0.08), dy + 1.3, dz + s2 * (R + 0.08), -a + Math.PI / 2);
    const b = i / 12 * Math.PI * 2 + Math.PI / 12;
    add(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 14).rotateZ(Math.PI / 2), glass, Math.cos(b) * (R + 0.02), dy + 1.4, dz + Math.sin(b) * (R + 0.02), -b);
  }
  add(new THREE.CylinderGeometry(R + 0.35, R + 0.2, 0.35, 40), lime, 0, dy + 2.75, dz);
  add(new THREE.SphereGeometry(R + 0.1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), copper, 0, dy + 2.9, dz);
  const ribM = mat('#4b9479', { roughness: 0.5, metalness: 0.3 });
  for (let i = 0; i < 8; i++) add(new THREE.TorusGeometry(R + 0.13, 0.07, 5, 20, Math.PI / 2), ribM, 0, dy + 2.9, dz, i / 8 * Math.PI * 2, 0, Math.PI / 2).rotation.order = 'YXZ';
  const ly = dy + 2.9 + R + 0.05;
  add(new THREE.CylinderGeometry(0.9, 1.0, 0.2, 20), lime, 0, ly, dz);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(new THREE.CylinderGeometry(0.07, 0.07, 1.2, 6), marble, Math.cos(a) * 0.75, ly + 0.7, dz + Math.sin(a) * 0.75); }
  add(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 14), lampM, 0, ly + 0.7, dz);
  add(new THREE.SphereGeometry(0.95, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), copper, 0, ly + 1.3, dz);
  add(new THREE.CylinderGeometry(0.03, 0.12, 1.4, 8), gold, 0, ly + 2.8, dz);
  add(new THREE.SphereGeometry(0.28, 14, 10), gold, 0, ly + 2.25, dz);
  // lanterns by the door, and planters on the porch
  for (const sx of [-1, 1]) {
    const x = sx * 3.0;
    add(new THREE.CylinderGeometry(0.1, 0.16, 2.6, 8), black, x, P + 1.3, front + 1.2);
    add(new THREE.SphereGeometry(0.32, 14, 10), lampM, x, P + 2.85, front + 1.2);
    add(new THREE.CylinderGeometry(0.38, 0.2, 0.18, 10), black, x, P + 3.2, front + 1.2);
    add(new THREE.CylinderGeometry(0.55, 0.45, 0.8, 12), lime2, sx * 9.5, 0.4, front + 5.6);
    add(new THREE.SphereGeometry(0.7, 10, 8), mat('#3e7d3a', { roughness: 1 }), sx * 9.5, 1.15, front + 5.6);
  }
  // an ATM in the side wall
  box(1.3, 2.2, 0.35, mat('#37474f', { metalness: 0.5, roughness: 0.4 }), w / 2 + 0.18, 2.3, 2.5, Math.PI / 2);
  box(0.05, 0.6, 0.8, new THREE.MeshStandardMaterial({ color: '#7fd3ff', emissive: '#3aa0d8', emissiveIntensity: 1 }), w / 2 + 0.37, 2.75, 2.5);
  const atm = plaque('ATM', '#2e7d32', '#ffffff', 1.1, 0.3); atm.position.set(w / 2 + 0.37, 3.55, 2.5); atm.rotation.y = Math.PI / 2; g.add(atm);
}
let COIN_FACE = null;
function coinFace() {
  if (COIN_FACE) return COIN_FACE;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  const gr = x.createRadialGradient(110, 100, 10, 128, 128, 128); gr.addColorStop(0, '#ffe98a'); gr.addColorStop(1, '#c8901c');
  x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = '#a8761a'; x.lineWidth = 10; x.beginPath(); x.arc(128, 128, 108, 0, Math.PI * 2); x.stroke();
  x.fillStyle = '#9a6a12'; x.font = 'bold 150px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('π', 128, 138);
  COIN_FACE = new THREE.CanvasTexture(c); COIN_FACE.colorSpace = THREE.SRGBColorSpace; return COIN_FACE;
}

// ---------- A service garage: brick, roll-up doors, an open bay with a car up on a lift ----------
function rollDoorTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d');
  for (let y = 0; y < 256; y += 16) { const gr = x.createLinearGradient(0, y, 0, y + 16); gr.addColorStop(0, '#f4f6f7'); gr.addColorStop(0.5, '#d9dee2'); gr.addColorStop(0.85, '#b9c1c7'); gr.addColorStop(1, '#8f989f'); x.fillStyle = gr; x.fillRect(0, y, 128, 16); }
  x.fillStyle = '#25313a'; for (let i = 0; i < 4; i++) x.fillRect(8 + i * 30, 72, 24, 10); // a row of little windows
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildGarage(g, w, d, st) {
  const add = (geo, m, x, y, z, ry = 0, rx = 0, rz = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); me.castShadow = true; me.receiveShadow = true; g.add(me); return me; };
  const box = (bw, bh, bd, m, x, y, z, ry = 0) => add(new THREE.BoxGeometry(bw, bh, bd), m, x, y, z, ry);
  const H = 7, front = d / 2, bayD = 6.2, backD = d - bayD;
  const brick = pbrMat('brick_wall_02', 6, 2, { color: '#d9a58a' });
  const brickS = pbrMat('brick_wall_02', 3, 2, { color: '#d9a58a' });
  const conc = pbrMat('brushed_concrete', 4, 1, { color: '#c9c5bd' }), floor = pbrMat('brushed_concrete', 3, 2, { color: '#9a9892', roughness: 0.6 });
  const steel = mat('#4a545c', { roughness: 0.45, metalness: 0.6 }), trim = mat(st.color), dark = mat('#3a3f44', { roughness: 0.9 });
  const inside = mat('#d8d4cc', { roughness: 0.95 }), yellow = mat('#f5c518'), black = mat('#1f2326');
  const doorM = new THREE.MeshStandardMaterial({ map: rollDoorTex(), roughness: 0.45, metalness: 0.35 });
  const lightM = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff3d6', emissiveIntensity: 1.4 });
  const glass = new THREE.MeshStandardMaterial({ color: '#3a5466', roughness: 0.1, metalness: 0.5 });
  // the back half is a plain brick block; the front half holds three bays
  box(w, H, backD, brick, 0, H / 2, -d / 2 + backD / 2);
  const bz0 = -d / 2 + backD, bzc = bz0 + bayD / 2;
  box(w - 0.6, 0.12, bayD, floor, 0, 0.06, bzc);
  box(w - 0.6, 0.3, bayD, inside, 0, 5.05, bzc);
  box(w - 0.6, 4.9, 0.1, inside, 0, 2.5, bz0 + 0.06);
  const bays = [-7, 0, 7], bw = 5.6;
  const piers = [-w / 2 + 0.6, -3.5, 3.5, w / 2 - 0.6];
  for (const px of piers) { const pw = Math.abs(px) > 9 ? 1.2 : 1.4; box(pw, H, bayD, brickS, px, H / 2, bzc); }
  box(w, H - 5.2, 0.6, brick, 0, 5.2 + (H - 5.2) / 2, front - 0.3); // header over the doors
  box(w + 0.1, 0.8, d + 0.1, conc, 0, 0.4, 0); // concrete base course
  for (const px of piers.slice(1, 3)) box(1.5, 0.8, 0.7, conc, px, 0.4, front - 0.3);
  // roll-up doors: one shut, one open with a car on the lift, one half up
  const openFrac = [0, 1, 0.55];
  bays.forEach((x, i) => {
    const hgt = 5.0 * (1 - openFrac[i]);
    box(bw + 0.4, 0.55, 0.6, steel, x, 5.0, front - 0.65); // the drum housing
    for (const sx of [-1, 1]) box(0.14, 5.0, 0.2, steel, x + sx * bw / 2, 2.5, front - 0.4);
    if (hgt > 0.1) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(bw, hgt, 0.1), doorM);
      const uv = door.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (1 - uv.getY(k)) * hgt / 5.0);
      door.position.set(x, 5.0 - hgt / 2, front - 0.45); door.castShadow = true; g.add(door);
      box(bw, 0.12, 0.16, black, x, 5.0 - hgt + 0.06, front - 0.42);
    }
    // a light over each bay, and a hazard bollard by each pier
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 6).rotateX(Math.PI / 2), black, x, 6.65, front + 0.3);
    add(new THREE.ConeGeometry(0.35, 0.3, 14, 1, true), black, x, 6.55, front + 0.65);
    add(new THREE.CircleGeometry(0.33, 14).rotateX(Math.PI / 2), lightM, x, 6.41, front + 0.65);
    add(new THREE.BoxGeometry(bw - 1, 0.06, 0.5), lightM, x, 4.88, bzc);
  });
  for (const px of [-3.5, 3.5]) for (const sx of [-1, 1]) {
    const bx = px + sx * 0.5;
    add(new THREE.CylinderGeometry(0.16, 0.16, 1.0, 12), yellow, bx, 0.5, front + 0.5);
    add(new THREE.CylinderGeometry(0.165, 0.165, 0.14, 12), black, bx, 0.62, front + 0.5);
  }
  // the lift in the open bay, a workbench, a tool chest and a pegboard of tools
  for (const sx of [-1, 1]) { box(0.35, 4.6, 0.35, mat('#1e5fa8', { metalness: 0.4, roughness: 0.4 }), sx * 1.9, 2.3, bzc - 0.2); box(1.5, 0.12, 0.25, steel, sx * 1.2, 1.55, bzc - 1.6); box(1.5, 0.12, 0.25, steel, sx * 1.2, 1.55, bzc + 1.2); }
  box(2.6, 0.9, 0.7, mat('#8d6e4f'), -1.0, 0.45 + 0.45, bz0 + 0.45);
  box(1.0, 1.3, 0.6, mat('#c62828', { metalness: 0.3, roughness: 0.4 }), 1.6, 0.65, bz0 + 0.4);
  for (let k = 0; k < 4; k++) box(0.95, 0.04, 0.02, black, 1.6, 0.35 + k * 0.3, bz0 + 0.71);
  box(2.4, 1.2, 0.05, mat('#c8a46e'), -1.0, 2.4, bz0 + 0.14);
  for (let k = 0; k < 6; k++) box(0.1, 0.5 + (k % 3) * 0.15, 0.06, steel, -2.0 + k * 0.4, 2.4, bz0 + 0.19);
  // tires stacked in the half-open bay
  for (let k = 0; k < 4; k++) add(new THREE.TorusGeometry(0.42, 0.18, 8, 18).rotateX(Math.PI / 2), black, 8.3, 0.3 + k * 0.36, bzc - 1.2);
  for (let k = 0; k < 3; k++) add(new THREE.TorusGeometry(0.42, 0.18, 8, 18).rotateX(Math.PI / 2), black, 6.6, 0.3 + k * 0.36, bzc - 1.8);
  // parapet with a false front, a big sign, gooseneck lamps, and the roof's machinery
  box(w + 0.4, 0.3, d + 0.4, steel, 0, H + 0.15, 0);
  box(w - 4, 2.0, 0.5, brick, 0, H + 1.0, front - 0.25);
  box(w - 3.6, 0.25, 0.7, steel, 0, H + 2.1, front - 0.25);
  const sign = plaque(st.name.toUpperCase(), st.color, '#ffffff', w - 6, 1.4, { font: 'bold', border: '#ffffff' }); sign.position.set(0, H + 1.0, front + 0.02); g.add(sign);
  for (const sx of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 6).rotateX(Math.PI / 2), black, sx * 5, H + 2.2, front + 0.3);
    add(new THREE.ConeGeometry(0.28, 0.25, 12, 1, true), black, sx * 5, H + 2.1, front + 0.85);
    add(new THREE.CircleGeometry(0.26, 12).rotateX(Math.PI / 2), lightM, sx * 5, H + 1.98, front + 0.85);
  }
  const wrench = plaque('🔧 SERVICE · TIRES · PAINT', '#263238', '#ffd54f', 9, 0.6); wrench.position.set(-1.5, 5.75, front + 0.02); g.add(wrench);
  box(3, 1.4, 2.2, mat('#b0b7bf', { metalness: 0.5, roughness: 0.4 }), -6, H + 0.85, -2);
  box(2.2, 1.2, 1.8, mat('#b0b7bf', { metalness: 0.5, roughness: 0.4 }), 5, H + 0.75, -3);
  for (const [x, z] of [[8, 0], [-2, -4]]) add(new THREE.CylinderGeometry(0.25, 0.25, 1.2, 10), steel, x, H + 0.6, z);
  for (const x of [-2, 2]) box(2.4, 0.3, 1.6, glass, x, H + 0.3, -4.5);
  // side walls: windows, a side door with an awning, downspouts
  for (const sx of [-1, 1]) {
    for (const z of [-4.5, -1]) { box(0.12, 1.4, 2.0, glass, sx * (w / 2 + 0.02), 3.6, z); box(0.25, 0.14, 2.3, conc, sx * (w / 2 + 0.06), 2.85, z); box(0.2, 0.3, 2.3, conc, sx * (w / 2 + 0.05), 4.45, z); }
    box(0.12, 2.3, 1.1, mat('#455a64', { metalness: 0.3 }), sx * (w / 2 + 0.03), 1.95, 2.6);
    box(0.9, 0.08, 1.6, trim, sx * (w / 2 + 0.45), 3.4, 2.6);
    for (const z of [-d / 2 + 0.2, front - 0.2]) add(new THREE.CylinderGeometry(0.08, 0.08, H, 6), steel, sx * (w / 2 + 0.12), H / 2, z);
  }
  // a concrete apron out to the lot, with an oil drum and an air pump
  box(w, 0.06, 3.4, conc, 0, 0.11, front + 1.7);
  add(new THREE.CylinderGeometry(0.4, 0.4, 1.1, 14), mat('#1565c0', { metalness: 0.3, roughness: 0.5 }), -w / 2 - 0.9, 0.55, front - 1);
  add(new THREE.CylinderGeometry(0.4, 0.4, 1.1, 14), mat('#c62828', { metalness: 0.3, roughness: 0.5 }), -w / 2 - 0.9, 0.55, front - 2);
  box(0.5, 1.4, 0.4, mat('#d32f2f'), w / 2 + 1.0, 0.7, front + 0.6);
  // the car on the lift (kept out of the merge so its paint keeps its own materials)
  const car = buildCarMesh('compact', st.id === 'garageE' ? '#e53935' : '#1e88e5', { builtin: true });
  car.group.position.set(0, 1.62, bzc - 0.2); car.group.rotation.y = Math.PI;
  g.userData.keepOut = [car.group];
}

// ---------- Quiz kiosk: a little shop with a glass front, a striped awning and a big "?" on the roof ----------
function awningTex(color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#ffffff' : color; x.fillRect(i * 32, 0, 32, 64); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildKiosk(g, w, d, h, st) {
  const add = (geo, m, x, y, z, ry = 0, rx = 0, rz = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); me.castShadow = true; me.receiveShadow = true; g.add(me); return me; };
  const box = (bw, bh, bd, m, x, y, z, ry = 0) => add(new THREE.BoxGeometry(bw, bh, bd), m, x, y, z, ry);
  const wall = pbrMat('white_stucco_02', 2, 1.5, { color: '#fdf6e8', normalScale: 0.6 });
  const brick = pbrMat('brick_wall_02', 3, 0.4, { color: '#d9a58a' });
  const col = mat(st.color), trim = mat('#ffffff', { roughness: 0.5 }), dark = mat('#2b2f36', { roughness: 0.4, metalness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: '#7fb3cc', roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.55 });
  const front = d / 2;
  box(w, h, d, wall, 0, h / 2, 0);
  box(w + 0.1, 1.0, d + 0.1, brick, 0, 0.5, 0);
  // glass shop front with a door, showing a lit room with a chalkboard inside
  box(w - 1.6, 3.2, 0.1, glass, 0, 2.6, front + 0.05);
  for (const x of [-(w - 1.6) / 2, -1.2, 1.2, (w - 1.6) / 2]) box(0.14, 3.3, 0.18, dark, x, 2.6, front + 0.08);
  for (const y of [1.0, 4.2]) box(w - 1.5, 0.14, 0.18, dark, 0, y, front + 0.08);
  box(w - 2, 3, 0.05, new THREE.MeshStandardMaterial({ color: '#fff7e0', emissive: '#ffe6a8', emissiveIntensity: 0.5 }), 0, 2.6, front - 0.35);
  const board = plaque('2 + 3 = ?', '#2f4f3a', '#ffffff', 3, 1.2, { font: 'bold' }); board.position.set(-3, 2.9, front - 0.3); g.add(board);
  // striped awning and the name above it
  const awn = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.12, 1.8), new THREE.MeshStandardMaterial({ map: awningTex(st.color), roughness: 0.8 }));
  awn.position.set(0, 4.75, front + 0.85); awn.rotation.x = 0.28; awn.castShadow = true; g.add(awn);
  for (let i = 0; i < 10; i++) add(new THREE.CylinderGeometry(0.22, 0.22, w / 10 - 0.02, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), i % 2 ? trim : col, -w / 2 + (i + 0.5) * (w / 10), 4.5, front + 1.7, 0, Math.PI / 2);
  const name = plaque('QUIZ KIOSK', st.color, '#ffffff', w - 1.5, 0.8, { border: '#ffffff' }); name.position.set(0, 5.45, front + 0.06); g.add(name);
  // a cornice and a giant question mark on the roof
  box(w + 0.6, 0.4, d + 0.6, trim, 0, h + 0.2, 0);
  box(w + 0.3, 0.2, d + 0.3, col, 0, h - 0.1, 0);
  const qy = h + 0.4;
  add(new THREE.CylinderGeometry(0.9, 1.1, 0.5, 20), dark, 0, qy + 0.25, 0);
  add(new THREE.TorusGeometry(1.0, 0.32, 12, 28, Math.PI * 1.45), col, 0, qy + 4.0, 0, 0, 0, -Math.PI * 0.45);
  add(new THREE.CylinderGeometry(0.32, 0.32, 1.1, 14), col, 0, qy + 2.55, 0);
  add(new THREE.SphereGeometry(0.42, 18, 12), col, 0, qy + 1.15, 0);
  // side windows and a bench by the door
  for (const sx of [-1, 1]) { box(0.1, 1.6, 2.2, glass, sx * (w / 2 + 0.03), 3.0, -0.5); box(0.2, 0.15, 2.5, trim, sx * (w / 2 + 0.08), 2.15, -0.5); box(0.18, 0.2, 2.5, col, sx * (w / 2 + 0.07), 3.9, -0.5); }
}

function makeStationBuilding(scene, B, st) {
  if (st.type === 'spell' && SCHOOL_MODEL) { // the school campus model fills the back of the block, facing the pad
    const school = SCHOOL_MODEL.scene.clone(true);
    school.position.set(st.block[0], 0.16, st.block[1] - 6);
    scene.add(school);
    return { w: Math.min(40, SCHOOL_MODEL.size.x), d: Math.min(28, SCHOOL_MODEL.size.z), extra: [] };
  }
  const g = new THREE.Group();
  const small = st.type === 'math' && st.id !== 'bank';
  const w = small ? 10 : 22;
  const d = small ? 8 : 14;
  const h = st.id === 'bank' || st.isle ? 11 : st.type === 'dealer' ? 8 : 6;
  const [cx, cz] = st.block;
  const bz = cz - 6;
  const extra = [];
  if (st.id === 'bank' || st.isle) {
    buildBank(g, w, d, h, st);
    B.add(new THREE.CylinderGeometry(0.12, 0.12, 14, 8), 'metal', M.metal, { x: cx + 15, y: 7, z: bz + 9 });
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.8), mat('#2e7d32', { side: THREE.DoubleSide }));
    flag.position.set(cx + 16.6, 12.8, bz + 9); scene.add(flag);
    extra.push([cx, bz + d / 2 + 3, w - 1, 6]); // the porch and steps
  } else if (st.type === 'dealer') {
    // a glass showroom you can see into: polished floor, back and side walls, glass front with
    // dark mullions, a roof that overhangs as a canopy, ceiling lights and two cars on display
    const white = pbrMat('white_stucco_02', 5, 2, { color: '#f6f5f1', normalScale: 0.6 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), mat('#dedbd6', { roughness: 0.15, metalness: 0.1 })); floor.position.y = 0.15; floor.receiveShadow = true; g.add(floor);
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.4), white); back.position.set(0, h / 2, -d / 2 + 0.2); back.castShadow = true; g.add(back);
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.4, h, d * 0.45), white); side.position.set(sx * (w / 2 - 0.2), h / 2, -d / 2 + d * 0.225); side.castShadow = true; g.add(side);
      const sg = new THREE.Mesh(new THREE.BoxGeometry(0.12, h - 0.6, d * 0.55), new THREE.MeshPhysicalMaterial({ color: '#9cc3d6', transparent: true, opacity: 0.28, roughness: 0.03, metalness: 0.2, envMapIntensity: 1.5 }));
      sg.position.set(sx * (w / 2 - 0.2), (h - 0.6) / 2 + 0.3, d / 2 - d * 0.275); g.add(sg);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 3, 0.7, d + 5), mat('#e9e7e2')); roof.position.set(0, h + 0.35, 2); roof.castShadow = true; g.add(roof);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, h - 0.6, 0.1), new THREE.MeshPhysicalMaterial({ color: '#9cc3d6', transparent: true, opacity: 0.25, roughness: 0.03, metalness: 0.2, envMapIntensity: 1.6, clearcoat: 1 }));
    glass.position.set(0, (h - 0.6) / 2 + 0.3, d / 2); g.add(glass);
    const frame = mat('#2b2f36', { roughness: 0.4, metalness: 0.6 });
    for (let x = -w / 2 + 0.2; x <= w / 2 - 0.19; x += (w - 0.4) / 6) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, h - 0.3, 0.18), frame); m.position.set(x, (h - 0.3) / 2 + 0.15, d / 2 + 0.05); g.add(m); }
    for (const y of [0.35, h - 2.2]) { const t = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 0.18), frame); t.position.set(0, y, d / 2 + 0.05); g.add(t); }
    for (const x of [-w / 2 - 1, w / 2 + 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, h, 12), frame); c.position.set(x, h / 2, d / 2 + 3.6); c.castShadow = true; g.add(c); }
    for (let i = -2; i <= 2; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 1.2), new THREE.MeshStandardMaterial({ color: '#fffaf0', emissive: '#fff2d6', emissiveIntensity: 1.2 })); l.position.set(i * 4, h - 0.05, 0.5); g.add(l); }
    // the back and sides: a colour band, a service door with its sign, windows and roof units
    const band = mat(st.color), darkG = new THREE.MeshStandardMaterial({ color: '#2e4a5e', roughness: 0.1, metalness: 0.5 });
    const bk = (bw, bh, bd, m, x, y, z) => { const me = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m); me.position.set(x, y, z); me.castShadow = true; g.add(me); return me; };
    bk(w + 0.1, 0.6, 0.1, band, 0, h - 0.9, -d / 2 - 0.02);
    for (const sx of [-1, 1]) bk(0.1, 0.6, d * 0.45, band, sx * (w / 2 + 0.02), h - 0.9, -d / 2 + d * 0.225);
    const sd = new THREE.Mesh(new THREE.BoxGeometry(5, 4.2, 0.12), new THREE.MeshStandardMaterial({ map: rollDoorTex(), roughness: 0.45, metalness: 0.35 })); sd.position.set(-5, 2.1, -d / 2 - 0.08); g.add(sd);
    bk(5.6, 0.35, 0.4, mat('#4a545c', { metalness: 0.5 }), -5, 4.4, -d / 2 - 0.2);
    const svc = plaque('SERVICE', '#263238', '#ffffff', 3.2, 0.7); svc.position.set(-5, 5.2, -d / 2 - 0.07); svc.rotation.y = Math.PI; g.add(svc);
    for (const x of [2, 5.5, 9]) { bk(2.4, 1.6, 0.1, darkG, x, 4.2, -d / 2 - 0.06); bk(2.7, 0.15, 0.3, mat('#d9d6cf'), x, 3.35, -d / 2 - 0.12); }
    const big = plaque('CAR DEALERSHIP', st.color, '#ffffff', 10, 1.2, { border: '#ffffff' }); big.position.set(3, h - 2.2 + 0.05, -d / 2 - 0.07); big.rotation.y = Math.PI; g.add(big);
    for (const [x, z] of [[-6, -2], [6, -3.5]]) bk(2.6, 1.2, 1.8, mat('#b0b7bf', { metalness: 0.5, roughness: 0.4 }), x, h + 1.3, z);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 3.1, 1.6, 0.3), mat(st.color)); stripe.position.set(0, h + 0.35, d / 2 + 4.6); g.add(stripe);
    const sign = signMesh('CAR DEALERSHIP', st.color, '#ffffff', 16); sign.position.set(0, h + 0.35, d / 2 + 4.77); g.add(sign);
    // the real Falcon 4S model is 650k triangles: too heavy for a window display, so the showroom uses simpler cars
    const show = buildCarMesh('supercar', undefined, { builtin: true }); show.group.position.set(-4.5, 0.3, 1); show.group.rotation.y = 0.6; g.add(show.group);
    const show2 = buildCarMesh('muscle'); show2.group.position.set(4.5, 0.3, 1); show2.group.rotation.y = -0.6; g.add(show2.group);
    for (let i = 0; i < 6; i++) {
      const fx = cx - 9.5 + (i % 2) * 19, fz = cz + 5 + Math.floor(i / 2) * 8;
      B.add(new THREE.CylinderGeometry(0.08, 0.08, 6, 6), 'metal', M.metal, { x: fx, y: 3, z: fz });
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.4), mat(['#e53935', '#fdd835', '#1e88e5'][i % 3], { side: THREE.DoubleSide }));
      fl.position.set(fx + 0.5, 4.6, fz); scene.add(fl);
    }
  } else if (st.type === 'garage') {
    buildGarage(g, w, d, st);
  } else if (st.type === 'spell') { // (only if the school model didn't load) a plain red-brick schoolhouse
    const brick = mat('#a4473a'), trim = mat('#f3efe6');
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brick); body.position.y = h / 2; body.castShadow = true; g.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1, 0.6, d + 1), trim); roof.position.y = h + 0.3; g.add(roof);
    const door = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 0.3), mat('#3b2a20')); door.position.set(0, 1.5, d / 2 + 0.1); g.add(door);
  } else if (st.type === 'math') {
    buildKiosk(g, w, d, h, st);
    prop('chalkboard', cx + 3.5, 0.15, bz + d / 2 + 2.2, 0.3);
    prop('planter', cx - 4.2, 0.15, bz + d / 2 + 1.2, 0);
  }
  const out = mergeByMaterial(g);
  for (const o of g.userData.keepOut || []) out.add(o);
  out.position.set(cx, 0, bz);
  scene.add(out);
  return { w, d, h, extra };
}

// ---------- Jump ramps: curved wooden kickers with hazard-striped sides, flags and a sign ----------
function hazardTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#f5c518'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#1d1d1d';
  for (let i = -64; i < 256 + 64; i += 48) { x.beginPath(); x.moveTo(i, 64); x.lineTo(i + 24, 64); x.lineTo(i + 88, 0); x.lineTo(i + 64, 0); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function buildRamps(scene, B) {
  const top = pbrMat('weathered_plank_siding', 1, 1, { color: '#e6c9a0', roughness: 0.85 });
  top.map.wrapS = top.map.wrapT = THREE.RepeatWrapping; top.normalMap.wrapS = top.normalMap.wrapT = THREE.RepeatWrapping;
  const sideM = new THREE.MeshStandardMaterial({ map: hazardTex(), roughness: 0.7 });
  const trimM = mat('#d84315');
  const P = 1.45;
  for (const r of RAMPS) {
    const us = []; for (let i = 0; i <= 16; i++) us.push(r.L * i / 16); us.push(r.len);
    const hOf = (u) => u <= r.L ? r.H * Math.pow(u / r.L, P) : r.H * (1 - (u - r.L) / r.back);
    const at = (u, v) => [r.x0 + r.s * u + r.c * v, r.z0 + r.c * u - r.s * v];
    const pos = [], uv = [], idx = [];
    // top surface
    for (const u of us) for (const v of [-r.w / 2, r.w / 2]) {
      const [x, z] = at(u, v); pos.push(x, groundAt(x, z) + hOf(u) + 0.02, z); uv.push((v + r.w / 2) / 2.2, u / 2.2);
    }
    for (let i = 0; i < us.length - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); tg.setIndex(idx); tg.computeVertexNormals();
    // fix winding if the normals point down
    if (tg.attributes.normal.getY(2) < 0) { tg.setIndex(idx.map((_, k) => idx[k - (k % 3) + [0, 2, 1][k % 3]])); tg.computeVertexNormals(); }
    const tm = new THREE.Mesh(tg, top); tm.castShadow = true; tm.receiveShadow = true; scene.add(tm);
    if (r.runway) { // a concrete run-up with yellow edge lines
      const rp = [], ri = [], ruv = [];
      for (let i = 0, n = Math.ceil(r.runway / 3); i <= n; i++) {
        const u = -r.runway + i * r.runway / n;
        for (const v of [-r.w / 2, r.w / 2]) { const [x, z] = at(u, v); rp.push(x, groundAt(x, z) + 0.05, z); ruv.push((v + r.w / 2) / 3, u / 3); }
        if (i) { const a = (i - 1) * 2; ri.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(ruv, 2)); rg.setIndex(ri); rg.computeVertexNormals();
      if (rg.attributes.normal.getY(0) < 0) { rg.setIndex(ri.map((_, k) => ri[k - (k % 3) + [0, 2, 1][k % 3]])); rg.computeVertexNormals(); }
      const rm = new THREE.Mesh(rg, pbrMat('brushed_concrete', 1, 1, { color: '#bdb9b0' })); rm.material.map.wrapS = rm.material.map.wrapT = THREE.RepeatWrapping; rm.material.normalMap.wrapS = rm.material.normalMap.wrapT = THREE.RepeatWrapping; rm.receiveShadow = true; scene.add(rm);
      for (const v of [-r.w / 2 + 0.4, r.w / 2 - 0.4]) for (let u = -r.runway + 2; u < -1; u += 4) { const [x, z] = at(u, v); B.box(0.25, 0.02, 2.2, 'dash', M.dash, { x, y: groundAt(x, z) + 0.08, z, ry: r.a }); }
    }
    // two sides
    for (const v of [-r.w / 2, r.w / 2]) {
      const sp = [], su = [], si = [];
      us.forEach((u, i) => {
        const [x, z] = at(u, v), g = groundAt(x, z);
        sp.push(x, g - 0.3, z, x, g + hOf(u) + 0.02, z); su.push(u / 3, 0, u / 3, (hOf(u) + 0.3) / 3);
        if (i) { const a = (i - 1) * 2; si.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      });
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
      sg.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); sg.setIndex(si); sg.computeVertexNormals();
      const sm = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: sideM.map, roughness: 0.7, side: THREE.DoubleSide })); sm.castShadow = true; scene.add(sm);
      // orange rail along the top edge
      const [lx, lz] = at(r.L, v), ly = groundAt(lx, lz) + r.H;
      const [mx, mz] = at(r.L * 0.55, v), my = groundAt(mx, mz) + hOf(r.L * 0.55);
      const len = Math.hypot(lx - mx, lz - mz, ly - my);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, len), trimM);
      rail.position.set((lx + mx) / 2, (ly + my) / 2 + 0.1, (lz + mz) / 2); rail.lookAt(lx, ly + 0.1, lz); scene.add(rail);
      // a flag on a pole at each corner of the lip
      const [fx, fz] = at(r.L, v + Math.sign(v) * 0.5), fg = groundAt(fx, fz);
      B.add(new THREE.CylinderGeometry(0.06, 0.06, r.H + 2.4, 6), 'metal', M.metal, { x: fx, y: fg + (r.H + 2.4) / 2, z: fz });
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), mat(v < 0 ? '#e53935' : '#1e88e5', { side: THREE.DoubleSide }));
      flag.position.set(fx - r.s * 0.55, fg + r.H + 2.0, fz - r.c * 0.55); flag.rotation.y = r.a + Math.PI / 2; scene.add(flag);
    }
    // a lip edge strip and a "JUMP!" sign by the run-up
    const [ex, ez] = at(r.L, 0);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(r.w + 0.1, 0.12, 0.3), trimM);
    lip.position.set(ex, groundAt(ex, ez) + r.H + 0.06, ez); lip.rotation.y = r.a; scene.add(lip);
    const [sx, sz] = at(-2.5, r.w / 2 + 1.6), sgY = groundAt(sx, sz);
    B.add(new THREE.CylinderGeometry(0.07, 0.07, 2.2, 6), 'metal', M.metal, { x: sx, y: sgY + 1.1, z: sz });
    const sign = signMesh(r.mega ? 'MEGA JUMP!' : 'JUMP!', r.mega ? '#e53935' : '#f5c518', r.mega ? '#ffffff' : '#1d1d1d', r.mega ? 5 : 2.6); sign.position.set(sx, sgY + 2.3, sz); sign.rotation.y = r.a + Math.PI; scene.add(sign);
    const back = sign.clone(); back.rotation.y = r.a; back.position.x += r.s * 0.01; back.position.z += r.c * 0.01; scene.add(back);
  }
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
  foliage.skip = (x, z) => inRampLane(x, z) || QUICK_FIX.some((q) => { const f = (x - q.x) * q.fx + (z - q.z) * q.fz, sd = Math.abs((x - q.x) * q.fz - (z - q.z) * q.fx); return sd < 8 && f > -20 && f < 4; }) || (x > 184 && Math.abs(z - PIER.z) < PIER.half + 3) || (Math.abs(x - WASH.x) < 9 && Math.abs(z - WASH.z) < WASH.len / 2 + 14) || (Math.abs(x - LOOP.x) < 50 && Math.abs(z - LOOP.z) < 14)
    || !!trackAt(x, z) || (x > MPARK.road.x0 - 4 && x < MPARK.road.x1 && Math.abs(z - MPARK.road.z) < MPARK.road.half + 5); // the Monster Truck Park and its causeway
  FOLIAGE = foliage;
  DT = kitReady() ? new Downtown() : null;
  STREET = new NearInstances(100);
  for (const [k, g] of Object.entries(PROPS)) STREET.addModel(k, g);
  const prng = seeded(4242); // separate random stream so props don't shift the rest of the town
  const rng = seeded(20261202);
  const B = new Batcher();
  const colliders = [];
  const sig = {
    zR: mat('#5a1010'), zY: mat('#5a4a10'), zG: mat('#0f4a1a'),
    xR: mat('#5a1010'), xY: mat('#5a4a10'), xG: mat('#0f4a1a'),
  };
  const sigM = (k) => () => sig[k];
  const smalls = [];
  const geysers = new Geysers(scene);
  // Street lamps and traffic lights can be knocked over (they stand back up after a while).
  const knock = new Knockables(scene);
  {
    const poleM = M.pole(), lampM = M.lamp(), boxM = mat('#222222');
    const at = (g, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0) => { g.scale(sx, sy, sz); if (rx) g.rotateX(rx); return g.translate(x, y, z); };
    const arm = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 6.7, 0), new THREE.Vector3(0.2, 7.6, 0), new THREE.Vector3(2.0, 7.35, 0));
    knock.kind('lamp', [
      { geo: at(new THREE.CylinderGeometry(0.3, 0.36, 0.7, 14), 0, 0.47, 0), mat: poleM },
      { geo: at(new THREE.CylinderGeometry(0.1, 0.19, 6.6, 12), 0, 3.6, 0), mat: poleM },
      { geo: new THREE.TubeGeometry(arm, 12, 0.075, 8, false), mat: poleM },
      { geo: at(new THREE.SphereGeometry(0.5, 16, 10), 2.35, 7.33, 0, 1.5, 0.32, 0.75), mat: poleM },
      { geo: at(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 16), 2.35, 7.2, 0, 1.45, 1, 0.8), mat: lampM },
    ]);
    const L = ROAD_HALF + 2.6 - 2.5, parts = [
      { geo: at(new THREE.CylinderGeometry(0.18, 0.22, 6.4, 8), 0, 3.2, 0), mat: poleM },
      { geo: at(new THREE.BoxGeometry(L, 0.2, 0.2), -L / 2, 6.2, 0), mat: poleM },
      { geo: at(new THREE.BoxGeometry(0.9, 2.4, 0.6), -L, 5.0, 0), mat: boxM },
      { geo: at(new THREE.BoxGeometry(0.2, 0.2, L), 0, 6.2, -L / 2), mat: poleM },
      { geo: at(new THREE.BoxGeometry(0.6, 2.4, 0.9), 0, 5.0, -L), mat: boxM },
    ];
    for (const [k, y] of [['R', 5.75], ['Y', 5.0], ['G', 4.25]]) {
      parts.push({ geo: at(new THREE.SphereGeometry(0.26, 10, 8), -L, y, 0.33), mat: sig['z' + k] });
      parts.push({ geo: at(new THREE.SphereGeometry(0.26, 10, 8), 0.33, y, -L), mat: sig['x' + k] });
    }
    knock.kind('signal', parts);
  }
  const addLamp = (x, y, z, dx, dz) => smalls.push(knock.add('lamp', x, y, z, Math.atan2(-dz, dx), 0.35));
  const hydrantGeo = (() => {
    const prof = [[0, 0], [0.3, 0], [0.3, 0.08], [0.22, 0.12], [0.2, 0.7], [0.26, 0.72], [0.26, 0.8], [0.2, 0.82], [0.2, 0.9], [0.12, 1.02], [0.05, 1.06], [0.06, 1.14], [0, 1.15]].map(([r, y]) => new THREE.Vector2(r, y));
    const parts = [new THREE.LatheGeometry(prof, 16), new THREE.CylinderGeometry(0.08, 0.08, 0.6, 10).rotateZ(Math.PI / 2).translate(0, 0.5, 0), new THREE.CylinderGeometry(0.11, 0.11, 0.18, 10).rotateX(Math.PI / 2).translate(0, 0.5, 0.25)];
    return mergeGeometries(parts.map((g) => { g = g.index ? g.toNonIndexed() : g; return g; }), false);
  })();
  const hydrantMat = M.hydrant();
  const addHydrant = (hx, hz) => {
    const h = new THREE.Mesh(hydrantGeo, hydrantMat);
    h.position.set(hx, 0.12, hz); h.castShadow = true; scene.add(h);
    smalls.push({ x: hx, z: hz, r: 0.45, obj: h, down: 0, baseY: 0.12, breakable: true,
      knock: (sign) => { h.rotation.z = sign * 1.45; h.position.y = 0.25; geysers.start(hx, 0.12, hz); },
      restore: () => { h.rotation.z = 0; h.position.y = 0.12; } });
  };
  const boats = [];
  const wires = [];
  const plantSpots = []; // [x, z, y] where tropical undergrowth goes

  // Ground and far mountains
  const tgeo = new THREE.PlaneGeometry(1400, 1400, 350, 350);
  tgeo.rotateX(-Math.PI / 2);
  const tp = tgeo.attributes.position;
  const sandA = new Float32Array(tp.count);
  const forestA = new Float32Array(tp.count);
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), z = tp.getZ(i), y = terrainY(x, z); tp.setY(i, y);
    forestA[i] = forestAt(x, z, y); sandA[i] = sandAt(x, z, y) * (1 - forestA[i]);
    const tr = highRoadDist(x, z); if (z > FOREST.z0 - 20 && tr < 9) forestA[i] = Math.max(forestA[i], 0.6 * smooth(9, 5, tr)); // trail edges
  }
  tgeo.setAttribute('sand', new THREE.BufferAttribute(sandA, 1));
  tgeo.setAttribute('forest', new THREE.BufferAttribute(forestA, 1));
  tgeo.computeVertexNormals();
  // Grass and sand photo textures, blended per vertex
  const groundMat = texMat('grass', 160, 160);
  const sandTex = tex('sandPhoto');
  const forestTex = new THREE.TextureLoader().load('textures/pbr/forest_ground_04_diff_1k.jpg');
  forestTex.colorSpace = THREE.SRGBColorSpace; forestTex.wrapS = forestTex.wrapT = THREE.RepeatWrapping; forestTex.anisotropy = 8;
  groundMat.customProgramCacheKey = () => 'ground';
  groundMat.onBeforeCompile = (sh) => {
    sh.uniforms.sandMap = { value: sandTex };
    sh.uniforms.uTime = WATER_TIME;
    sh.uniforms.uDetail = WATER_DETAIL;
    sh.uniforms.forestMap = { value: forestTex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float sand;\nattribute float forest;\nvarying float vSand;\nvarying float vForest;\nvarying vec2 vWorldXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSand = sand;\nvForest = forest;\nvWorldXZ = (modelMatrix * vec4(position,1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uDetail;\nuniform sampler2D sandMap;\nuniform sampler2D forestMap;\nvarying float vSand;\nvarying float vForest;\nvarying vec2 vWorldXZ;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.38, wetSand);')
      .replace('#include <map_fragment>', '#include <map_fragment>\nvec3 sandC = texture2D(sandMap, vWorldXZ / 6.0).rgb;\nsandC = mix(sandC, vec3(dot(sandC, vec3(0.3, 0.59, 0.11))) * vec3(1.0, 0.92, 0.78), 0.35) * 1.34;\ndiffuseColor.rgb = mix(diffuseColor.rgb, sandC, clamp(vSand, 0.0, 1.0));\n' + WET_SAND + '\nvec3 forC = mix(texture2D(forestMap, vWorldXZ / 3.2).rgb * vec3(0.8, 0.9, 0.7), diffuseColor.rgb * 0.75, 0.4);\ndiffuseColor.rgb = mix(diffuseColor.rgb, forC, clamp(vForest, 0.0, 1.0));' + SNOW_COVER);
    addGrassVariation(sh, false); // goes in right after the grass texture is read, before sand and forest floor are mixed over it
  };
  const ground = new THREE.Mesh(tgeo, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);
  // One big sea: the river and the ocean are the same water
  const waterTex = noiseTex('#2aa8c4', ['#46c3d8', '#1f8fb0', '#7fdcea', '#1a7fa3'], { count: 900, seed: 21 });
  waterTex.repeat.set(220, 220);
  // Ripples: a seamless bumpy 'normal map' that slowly drifts, so the sky and sun glint off moving water
  const ripples = rippleNormals(); ripples.repeat.set(150, 150);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ map: waterTex, normalMap: ripples, normalScale: new THREE.Vector2(0.55, 0.55), color: '#ffffff', transparent: true, opacity: 0.93, roughness: 0.05, metalness: 0.15, envMapIntensity: 1.25 }));
  water.rotation.x = -Math.PI / 2; water.position.set(0, RIVER.water, 0); scene.add(water);
  // Other islands far out on the horizon: hazy blue-green peaks, like the view from any tropical beach
  {
    const hz = seeded(5150), haze = new THREE.Color('#9fb6c8');
    const isleMat = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false });
    const spots = [[-0.35, 1230, 120, 80], [0.25, 1060, 80, 46], [1.05, 980, 150, 88], [2.3, 1040, 110, 60], [3.0, 1000, 70, 38], [4.0, 1080, 130, 75], [5.2, 1020, 90, 52]];
    for (const [ang, dist, rad, h] of spots) {
      const geo = new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2);
      const pos = geo.attributes.position, col = []; // a dome pulled into a ridge of peaks
      const p1 = hz() * 6, p2 = hz() * 6, stretch = 1.4 + hz() * 1.2;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), a = Math.atan2(z, x);
        const ridgeA = 0.25 * Math.sin(a * 3 + p1) + 0.15 * Math.sin(a * 7 + p2) + 0.06 * Math.sin(a * 17 + p1 * 2);
        const ridge = 0.55 + ridgeA * Math.min(1, Math.hypot(x, z) / 0.3); // fades to one summit (the pole has no direction)
        const bumps = 1 + 0.12 * Math.sin(x * 11 + p1) * Math.sin(z * 9 + p2) + 0.06 * Math.sin(x * 23 + z * 19);
        const yy = Math.pow(y, 1.6) * ridge * (y > 0.05 ? bumps : 1);
        pos.setXYZ(i, x * rad * stretch, yy * h - 2, z * rad);
        const c = new THREE.Color().setHSL(0.30 + hz() * 0.04, 0.45, 0.09 + yy * 0.05).lerp(haze, 0.6);
        col.push(c.r, c.g, c.b);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, isleMat);
      m.position.set(Math.cos(ang) * dist, RIVER.water, Math.sin(ang) * dist); m.rotation.y = -ang + hz() * 0.6;
      m.name = 'farIsland'; scene.add(m);
    }
  }
  // River banks block cars except on bridges
  const xs = [RIVER.west - 14, ...GX, ISLAND.town + 30];
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i] + (i === 0 ? 0 : BRIDGE.half), b = xs[i + 1] - (i === xs.length - 2 ? 0 : BRIDGE.half);
    // gaps in the bank where a river-jump ramp runs out over the water
    const gaps = RAMPS.filter((r) => r.river && r.x0 > a && r.x0 < b).map((r) => [r.x0 - r.w / 2 - 1, r.x0 + r.w / 2 + 1]).sort((p, q) => p[0] - q[0]);
    let x0 = a;
    for (const [g0, g1] of gaps) { colliders.push({ minX: x0, maxX: g0, minZ: RIVER.z - RIVER.bank, maxZ: RIVER.z + RIVER.bank, soft: true, river: true }); x0 = g1; }
    colliders.push({ minX: x0, maxX: b, minZ: RIVER.z - RIVER.bank, maxZ: RIVER.z + RIVER.bank, soft: true, river: true });
  }
  for (let i = 0; i < 26 * 4; i++) rng(); // (distant islands removed; keep the random sequence the same)

  // Roads with dashed center lines and crosswalks
  const span = (WORLD_HALF + ROAD_HALF + SIDEWALK) * 2;
  const xRoad0 = GRID_WEST, xRoad1 = span / 2, xLen = xRoad1 - xRoad0; // east-west roads stop where the Heights begin
  const roadMatX = texMat('roadX', xLen / 14, 1, { roughness: 0.78 }); // a little sheen: lamps and headlights glint off it
  roadMatX.normalMap = normalOnly('asphalt_02', xLen / 3, ROAD_HALF * 2 / 3); roadMatX.normalScale.set(0.7, 0.7);
  for (const l of GZ) {
    const rx = new THREE.Mesh(new THREE.PlaneGeometry(xLen, ROAD_HALF * 2), roadMatX);
    rx.rotation.x = -Math.PI / 2; rx.position.set((xRoad0 + xRoad1) / 2, 0.02, l); rx.receiveShadow = true; scene.add(rx);
    for (let p = GRID_WEST + 6; p < WORLD_HALF; p += 8) {
      if (GX.some((q) => Math.abs(p + 2 - q) < ROAD_HALF + 6) || inCampus(p + 2, l, 4)) continue;
      B.box(4, 0.02, 0.4, 'dash', M.dash, { x: p + 2, y: 0.035, z: l });
    }
  }
  for (const l of GX) {
    const north0 = BRIDGE.z1, north1 = span / 2, south0 = l === CLOSED_STUB.x ? CLOSED_STUB.z : -span / 2, south1 = BRIDGE.z0;
    for (const [z0, z1] of [[south0, south1], [north0, north1]]) {
      const len = z1 - z0;
      const m = texMat('roadZ', 1, len / 14, { roughness: 0.78 });
      m.normalMap = normalOnly('asphalt_02', ROAD_HALF * 2 / 3, len / 3); m.normalScale.set(0.7, 0.7);
      const rz = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, len), m);
      rz.rotation.x = -Math.PI / 2; rz.position.set(l, 0.021, (z0 + z1) / 2); rz.receiveShadow = true; scene.add(rz);
    }
    buildBridge(scene, B, l);
    for (let p = -WORLD_HALF; p < WORLD_HALF; p += 8) {
      if (GZ.some((q) => Math.abs(p + 2 - q) < ROAD_HALF + 6)) continue;
      if (p + 2 > BRIDGE.z0 - 2 && p + 2 < BRIDGE.z1 + 2) continue;
      if (inCampus(l, p + 2, 4) || (l === CLOSED_STUB.x && p + 2 < CLOSED_STUB.z)) continue;
      B.box(0.4, 0.02, 4, 'dash', M.dash, { x: l, y: 0.036, z: p + 2 });
    }
  }
  // South City's streets: the outer avenues carry on south, and Ocean Drive runs along the new beach
  for (const r of SROADS) {
    const len = r.b - r.a, alongZ = r.axis === 'z', H = r.half || ROAD_HALF;
    const m = texMat(alongZ ? 'roadZ' : 'roadX', alongZ ? 1 : len / 14, alongZ ? len / 14 : 1, { roughness: 0.78 });
    m.normalMap = alongZ ? normalOnly('asphalt_02', ROAD_HALF * 2 / 3, len / 3) : normalOnly('asphalt_02', len / 3, ROAD_HALF * 2 / 3); m.normalScale.set(0.7, 0.7);
    const g = new THREE.Mesh(new THREE.PlaneGeometry(alongZ ? H * 2 : len, alongZ ? len : H * 2), m);
    g.rotation.x = -Math.PI / 2; g.position.set(alongZ ? r.at : (r.a + r.b) / 2, r.y || (alongZ ? 0.022 : 0.023), alongZ ? (r.a + r.b) / 2 : r.at); g.receiveShadow = true; scene.add(g);
    if (r.link) continue; // short links into the city: no centre line
    for (let p = r.a + 10; p < r.b - 10; p += 8) {
      if (alongZ && Math.abs(p + 2 - r.a - ROAD_HALF) < ROAD_HALF + 4) continue;
      if (!alongZ && SROADS.some((q) => q.axis === 'z' && Math.abs(p + 2 - q.at) < ROAD_HALF + 4)) continue;
      if (alongZ) B.box(0.4, 0.02, 4, 'dash', M.dash, { x: r.at, y: 0.037, z: p + 2 }); else B.box(4, 0.02, 0.4, 'dash', M.dash, { x: p + 2, y: 0.038, z: r.at });
    }
  }
  const southCity = buildSouthCity(scene, colliders);
  B.box(8, 0.05, 21, 'sidewalk', M.sidewalk, { x: -1, y: 0.07, z: -185.5 }); // the city's old exit toward downtown, now a plaza
  for (const z of [-178, -186, -194]) foliage.add('bush', -1, z, 0.1, 1.1);
  { // palms down the new avenues and along Ocean Drive, shade trees on the lawns beside South City
    const srng = seeded(4242), OZ = SROADS[2].at, kickX = [-30, 30, 90];
    for (let x = -84; x <= 144; x += 14) for (const side of [-1, 1]) {
      const z = OZ + side * (ROAD_HALF + 3.5);
      if (side < 0 && kickX.some((k) => Math.abs(x - k) < 9)) continue; // keep the jump run-ups clear
      if (side > 0 && x > CITY.x0 - 4 && x < CITY.x1 + 4) continue; // the city's own edge
      if (Math.abs(x + 90) < 10 || Math.abs(x - 150) < 10) continue;
      foliage.add('palm', x + (srng() - 0.5) * 3, z, 0.05, 0.9 + srng() * 0.35);
    }
    for (const ax of [-90, 150]) for (let z = -186; z > OZ + 12; z -= 16) for (const side of [-1, 1]) {
      const x = ax + side * (ROAD_HALF + 3.5); if (x > CITY.x0 - 4 && x < CITY.x1 + 4) continue;
      if (onSouthRoad(x, z, 3)) continue;
      foliage.add('palm', x, z + (srng() - 0.5) * 3, 0.05, 0.85 + srng() * 0.4);
    }
    for (const [x0, x1] of [[-80, CITY.x0 - 8], [CITY.x1 + 8, 140]]) for (let i = 0; i < 26; i++) {
      const x = x0 + srng() * (x1 - x0), z = -184 - srng() * (-184 - (OZ + 14)), r = srng();
      if (onSouthRoad(x, z, 4) || Math.hypot(x + 60, z + 250) < 34) continue; // (and off the moon rocket's launch pad)
      foliage.add(r < 0.55 ? 'broad' : r < 0.75 ? 'flower' : 'bush', x, z, 0.05, 0.8 + srng() * 0.5);
    }
  }
  buildRamps(scene, B);
  // lane edges and manholes: east-west roads between the north-south ones, and the other way round
  for (const l of GZ) for (let i = 0; i < GX.length - 1; i++) {
    const a = GX[i] + ROAD_HALF + 4.5, b = GX[i + 1] - ROAD_HALF - 4.5, mid = (a + b) / 2, len = b - a;
    if (inCampus(mid, l)) continue; // no road through the school campus
    for (const sd of [1, -1]) B.box(len, 0.02, 0.25, 'edge', M.edge, { x: mid, y: 0.034, z: l + sd * (ROAD_HALF - 0.5) });
    prop('manhole', mid + (prng() - 0.5) * 12, -0.03, l + (prng() < 0.5 ? -1 : 1) * 3.4, prng() * 6.28);
  }
  for (const l of GX) for (let i = 0; i < GZ.length - 1; i++) {
    const a = GZ[i] + ROAD_HALF + 4.5, b = GZ[i + 1] - ROAD_HALF - 4.5, mid = (a + b) / 2, len = b - a;
    if (inCampus(l, mid)) continue;
    for (const sd of [1, -1]) {
      if (GZ[i] !== -90) B.box(0.25, 0.02, len, 'edge', M.edge, { x: l + sd * (ROAD_HALF - 0.5), y: 0.034, z: mid });
      else for (const [s0, s1] of [[a, BRIDGE.z0], [BRIDGE.z1, b]]) B.box(0.25, 0.02, s1 - s0, 'edge', M.edge, { x: l + sd * (ROAD_HALF - 0.5), y: 0.034, z: (s0 + s1) / 2 });
    }
    if (GZ[i] !== -90) prop('manhole', l + (prng() < 0.5 ? -1 : 1) * 3.4, -0.03, mid + (prng() - 0.5) * 12, prng() * 6.28);
  }
  // Only some grid streets carry on west up into the Heights; elsewhere the west edge is a T-junction.
  const westArm = (ix, iz) => ix !== GX[0] || [-90, -30, 90].includes(iz);
  for (const ix of GX) for (const iz of GZ) {
    for (let k = -5; k <= 5; k += 2) {
      for (const s of [1, -1]) {
        if (inCampus(ix, iz + s * (ROAD_HALF + 2.4))) continue;
        B.box(0.9, 0.02, 3, 'white', M.white, { x: ix + k * 1.15, y: 0.04, z: iz + s * (ROAD_HALF + 2.4) });
        if (inCampus(ix + s * (ROAD_HALF + 2.4), iz)) continue;
        if (s > 0 || westArm(ix, iz)) B.box(3, 0.02, 0.9, 'white', M.white, { x: ix + s * (ROAD_HALF + 2.4), y: 0.041, z: iz + k * 1.15 });
      }
    }
  }

  // Stop lines with STOP painted before each intersection
  const stopMat = () => new THREE.MeshStandardMaterial({ map: stopTex(), transparent: true, roughness: 0.9, depthWrite: false });
  for (const ix of GX) for (const iz of GZ) {
    for (const sd of [1, -1]) {
      // approaching along z (north-south road): right-hand lane is at x = ix - sd*3.5 when heading -sd
      const zl = iz + sd * (ROAD_HALF + 4.6);
      if (!(zl > BRIDGE.z0 - 1 && zl < BRIDGE.z1 + 1) && !inCampus(ix, zl)) {
        B.box(6.2, 0.02, 0.5, 'white', M.white, { x: ix - sd * 3.3, y: 0.042, z: zl });
        B.add(new THREE.PlaneGeometry(4.4, 2.2), 'stop', stopMat, { x: ix - sd * 3.4, y: 0.043, z: zl + sd * 2.2, rx: -Math.PI / 2, rz: sd > 0 ? Math.PI : 0 });
      }
      if (sd < 0 && !westArm(ix, iz)) continue;
      const xl = ix + sd * (ROAD_HALF + 4.6);
      if (inCampus(xl, iz)) continue;
      B.box(0.5, 0.02, 6.2, 'white', M.white, { x: xl, y: 0.042, z: iz + sd * 3.3 });
      B.add(new THREE.PlaneGeometry(4.4, 2.2), 'stop', stopMat, { x: xl + sd * 2.2, y: 0.044, z: iz + sd * 3.4, rx: -Math.PI / 2, rz: sd > 0 ? Math.PI / 2 : -Math.PI / 2 });
    }
  }

  // Traffic lights: two poles per intersection, each with a signal for each direction.
  // The six light materials are shared, so changing them switches every signal in town at once.
  for (const ix of GX) for (const iz of GZ) {
    if (inCampus(ix, iz)) continue; // (the crossroads the campus replaced)
    for (const s of [1, -1]) smalls.push(knock.add('signal', ix + s * (ROAD_HALF + 2.6), 0, iz + s * (ROAD_HALF + 2.6), s > 0 ? 0 : Math.PI, 0.3));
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
  const parked = new NearInstances(95);
  for (const k of pool) parked.addModel(k, buildCarMesh(k).group);
  const nearDriveway = (x, z) => STATIONS.some((st) => Math.abs(x - st.pad.x) < 14 && Math.abs(z - (st.driveTo ? st.driveTo + ROAD_HALF : st.block[1] + 30)) < 8);
  const parkSegs = [];
  for (const l of GZ) for (let i = 0; i < GX.length - 1; i++) parkSegs.push([l, GX[i], GX[i + 1], 'x']);
  for (const l of GX) for (let i = 0; i < GZ.length - 1; i++) parkSegs.push([l, GZ[i], GZ[i + 1], 'z']);
  for (const [l, s0, s1, along] of parkSegs) {
    for (let p = s0 + 16; p < s1 - 16; p += 11) {
      for (const sd of [1, -1]) {
        {
          if (rng() > 0.17) continue;
          const off = l + sd * (ROAD_HALF - 1.5);
          const x = along === 'x' ? p : off, z = along === 'x' ? off : p;
          if (z > BRIDGE.z0 - 4 && z < BRIDGE.z1 + 4 && along === 'z') continue;
          if (Math.abs(z - RIVER.z) < RIVER.bank + 4) continue;
          if (nearDriveway(x, z) || Math.abs(x) > WORLD_HALF || Math.abs(z) > WORLD_HALF || inCampus(x, z, 3)) continue;
          const ry = along === 'x' ? (sd > 0 ? -Math.PI / 2 : Math.PI / 2) : (sd > 0 ? Math.PI : 0);
          if (pool.length) parked.place(pool[Math.floor(rng() * pool.length)], x, 0, z, ry);
          else {
            const key = PARK_KEYS[Math.floor(rng() * PARK_KEYS.length)];
            const car = buildCarMesh(key, PARK_COLORS[Math.floor(rng() * PARK_COLORS.length)], { builtin: true });
            car.group.position.set(x, 0, z); car.group.rotation.y = ry;
            B.bake(car.group);
          }
          const hw = 1.1, hl = 2.5;
          colliders.push(along === 'x' ? { minX: x - hl, maxX: x + hl, minZ: z - hw, maxZ: z + hw, top: 1.8, car: true } : { minX: x - hw, maxX: x + hw, minZ: z - hl, maxZ: z + hl, top: 1.8, car: true });
        }
      }
    }
  }

  // Billboards with math jokes (question on top, punchline below)
  const JOKES = [
    ['Why was 6 afraid of 7?', 'Because 7 8 9!'],
    ['Why is the obtuse angle always grumpy?', "Because it's never right!"],
    ["What's a math teacher's favorite tree?", 'GEOMETREE!'],
    ['Why did the student wear glasses in math?', 'To improve di-VISION!'],
    ['Parallel lines have so much in common...', "Too bad they'll never meet!"],
    ['Why was the math book sad?', 'It had too many problems!'],
  ];
  const BOARDS = [[-75, -78, 0], [105, -42, Math.PI], [GRID_WEST - 8, 60, Math.PI / 2], [150 + 14, -20, -Math.PI / 2], [-128, 8, Math.PI / 2], [-178, 70, Math.PI]];
  BOARDS.forEach(([bx, bz, ry], i) => {
    if (bx < GRID_WEST && LOTS.some((l) => Math.hypot(l.x - bx, l.z - bz) < 15)) return;
    const [q, a] = JOKES[i % JOKES.length];
    const g = new THREE.Group();
    for (const ox of [-3, 3]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 9, 0.4), mat('#5d5d5d')); leg.position.set(ox, 2.5, 0); leg.castShadow = true; g.add(leg); }
    const board = new THREE.Mesh(new THREE.BoxGeometry(10.4, 4.8, 0.4), mat('#ffffff')); board.position.y = 8.6; board.castShadow = true; g.add(board);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(10, 4.4), new THREE.MeshStandardMaterial({ map: jokeTexture(q, a, i), roughness: 0.6 }));
    face.position.set(0, 8.6, 0.21); g.add(face);
    const back = face.clone(); back.rotation.y = Math.PI; back.position.z = -0.21; g.add(back);
    const y = bx < GRID_WEST ? terrainY(bx, bz) : 0;
    g.position.set(bx, y, bz); g.rotation.y = ry; scene.add(g);
    const c = Math.cos(ry), sn = Math.sin(ry);
    for (const ox of [-3, 3]) { const px = bx + ox * c, pz = bz - ox * sn; colliders.push({ minX: px - 0.35, maxX: px + 0.35, minZ: pz - 0.35, maxZ: pz + 0.35 }); }
  });

  const stationAt = (cx, cz) => STATIONS.find((s) => s.block[0] === cx && s.block[1] === cz);
  // top: how high the thing is, so a car flying higher than that sails right over it (no top = always solid)
  const addBox = (x, z, w, d, top) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, top });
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
  for (const cx of BX) for (const cz of BZ) {
    if (campusBlock(cx, cz)) continue; // the school campus is built on its own below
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
      addLamp(px, 0, pz, sx, sz); // tapered pole, curved arm, cobra-head lamp (knockable)
    }
    // Hydrants, trash cans
    if (!isStation && Math.abs(cx * 3 + cz * 7) % 3 === 0) {
      // fire hydrant (runs over it and it bursts into a geyser)
      addHydrant(cx - 12, cz + inner + 1.4);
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
      if (cx === 0 || cx === -60) {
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
      const hg = new THREE.PlaneGeometry(inner * 2, inner * 2, 90, 90);
      hg.rotateX(-Math.PI / 2);
      const hp = hg.attributes.position;
      for (let i = 0; i < hp.count; i++) hp.setY(i, hillAt(hp.getX(i) + cx, hp.getZ(i) + cz) + 0.12);
      hg.computeVertexNormals();
      const hill = new THREE.Mesh(hg, pbrMat('rocky_trail', 7, 7, { color: '#d8c8b0', normalScale: 1.2 })); // Poly Haven rocky trail
      hill.position.set(cx, 0, cz); hill.receiveShadow = true; hill.castShadow = true; scene.add(hill);
      for (let i = 0; i < 10; i++) {
        const size = 0.7 + rng() * 0.7;
        const rockKeys = Object.keys(PROPS).filter((k) => /^rock[AB]\d+$/.test(k));
        const rock = rockKeys.length ? PROPS[rockKeys[i % rockKeys.length]].clone() : new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), mat('#8d8d8d', { flatShading: true }));
        if (rockKeys.length) rock.scale.setScalar(size * 0.9);
        const x = cx - 16 + rng() * 32, z = cz - 16 + rng() * 32;
        if (Math.hypot(x - cx, z - cz) < 6) continue;
        const ry = rockKeys.length ? hillAt(x, z) - 0.2 : hillAt(x, z) + 0.4;
        rock.position.set(x, ry, z); rock.castShadow = true; scene.add(rock);
        smalls.push({ x, z, r: 1.0, obj: rock, down: 0, rock: true, baseY: ry });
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
      // the lot runs from the building to the curb (it used to spill out over the road)
      const lot0 = st.type === 'spell' ? 8 : 4; // the school's own front walk reaches further forward
      const lot = new THREE.Mesh(new THREE.PlaneGeometry(18, 30 - ROAD_HALF - lot0), texMat('lot', 2, 2.3));
      lot.rotation.x = -Math.PI / 2; lot.position.set(st.pad.x, 0.14, cz + (lot0 + 30 - ROAD_HALF) / 2); lot.receiveShadow = true; scene.add(lot);
      st.portal = makePortal(st.color, st.pad.r, st.pad.x, 0, st.pad.z); scene.add(st.portal);
      if (st.type !== 'home') {
        const b = makeStationBuilding(scene, B, st);
        addBox(cx, cz - 6, b.w, b.d, b.h + 1.5);
        for (const e of b.extra) addBox(...e, 3);
      }
      const label = labelSprite(`${st.icon} ${st.name}`, '#ffffff', '#1b1b1b', 1.1);
      label.position.set(cx, st.type === 'home' ? 16 : st.id === 'bank' ? 26 : 18, cz - 4); scene.add(label);
      beacons.push({ st, label });
      if (st.type !== 'spell') for (let i = 0; i < 4; i++) addTree(cx + (i < 2 ? -18 : 18), cz - 17 + (i % 2) * 13); // (the school campus fills its block)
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
      const play = cx === PARKS[1][0] && cz === PARKS[1][1];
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
        if (real) for (let k = 0; k < 3; k++) { // real flowering plants (Poly Haven gazania; each patch is heavy, so a few big ones)
          const a = (k / 3) * Math.PI * 2 + prng() * 0.5, r = 1.2;
          prop('flowers', cx + fx + Math.cos(a) * r, 0.52, cz + fz + Math.sin(a) * r, prng() * 6.28, 2.3);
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
      addBox(cx + ox, cz + oz, w, d, h + 0.6);
    }
  }

  // The Heights: winding roads, cul-de-sacs, houses and the player's home up on the west plateau
  const heights = buildHeights({ addLamp, scene, B, M, mat, texMat, normalOnly, rng: seeded(777), foliage, prop, colliders, plantSpots, placeHouse, labelSprite, beacons, STATIONS });

  // Palms all along the beach
  const nearRiver = (x, z, m) => Math.abs(z - RIVER.z) < RIVER.bank + m && x > RIVER.west - 12;
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2 + rng() * 0.03;
    const rr = ISLAND.town + 8 + rng() * 20;
    const [x, z] = islandPoint(a, rr); // along the rounded-square island shape
    if (nearRiver(x, z, 6)) continue;
    if (terrainY(x, z) < 0.1 && terrainY(x, z) > -0.5 || terrainY(x, z) >= -0.5) addPalm(B, rng, x, z, colliders, Math.max(0, terrainY(x, z)));
  }
  // undergrowth along the top of the beach
  for (let i = 0; i < 70; i++) {
    const a = rng() * Math.PI * 2;
    const [x, z] = islandPoint(a, ISLAND.town + 2 + rng() * 6); if (nearRiver(x, z, 4)) continue;
    plantSpots.push([x, z, Math.max(0, terrainY(x, z))]);
  }
  // beach umbrellas and towels
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2;
    const [x, z] = islandPoint(a, ISLAND.town + 22); if (nearRiver(x, z, 6) || inRampLane(x, z) || (Math.abs(x - LOOP.x) < 50 && Math.abs(z - LOOP.z) < 14) || (x > 184 && Math.abs(z - PIER.z) < 12) || Math.hypot(x - 204, z + 204 + SOUTH.ext) < 14) continue;
    const y = Math.max(0, terrainY(x, z)), col = ['#e53935', '#fdd835', '#1e88e5', '#ff7043', '#ab47bc'][i % 5];
    const sea = Math.atan2(x, z); // straight out from the island's middle: the loungers face the sea
    if (i % 2) { // a thatched palapa on a wooden post
      B.add(new THREE.CylinderGeometry(0.09, 0.11, 2.7, 8), 'wood', M.wood, { x, y: y + 1.35, z });
      B.add(new THREE.ConeGeometry(2.1, 1.0, 18, 1, true), 'thatch', thatchMat, { x, y: y + 2.95, z });
      B.add(new THREE.CylinderGeometry(2.1, 2.15, 0.35, 18, 1, true), 'thatch', thatchMat, { x, y: y + 2.3, z }); // ragged fringe
    } else { // a striped canvas umbrella with a white pole
      B.add(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 6), 'umbPole', () => mat('#f2f2f2', { roughness: 0.4 }), { x, y: y + 1.3, z });
      B.add(new THREE.ConeGeometry(1.8, 0.55, 16, 1, true), 'umb' + col, () => new THREE.MeshStandardMaterial({ map: stripeTex(col), side: THREE.DoubleSide, roughness: 0.75 }), { x, y: y + 2.55, z });
    }
    for (const sd of [-1, 1]) { // tiki torches either side, landward: bamboo pole, a cup, and a flame that glows at night
      const tx = x + Math.cos(sea) * sd * 2.4 - Math.sin(sea) * 1.6, tz = z - Math.sin(sea) * sd * 2.4 - Math.cos(sea) * 1.6;
      B.add(new THREE.CylinderGeometry(0.05, 0.06, 1.9, 6), 'bamboo', () => mat('#b89a5c', { roughness: 0.7 }), { x: tx, y: y + 0.95, z: tz });
      B.add(new THREE.CylinderGeometry(0.13, 0.08, 0.22, 8), 'tikiCup', () => mat('#5a3d22'), { x: tx, y: y + 1.98, z: tz });
      B.add(new THREE.ConeGeometry(0.1, 0.38, 7), 'tikiFlame', () => mat('#ffb347', { emissive: '#ff6a00', emissiveIntensity: 0.35, roughness: 1 }), { x: tx, y: y + 2.27, z: tz });
    }
    for (const sd of [-1, 1]) { // two wooden sun loungers with a towel on each
      const lx = x + Math.cos(sea) * sd * 0.9 + Math.sin(sea) * 0.6, lz = z - Math.sin(sea) * sd * 0.9 + Math.cos(sea) * 0.6;
      B.box(0.7, 0.08, 1.4, 'wood', M.wood, { x: lx, y: y + 0.32, z: lz, ry: sea });
      B.box(0.7, 0.08, 0.75, 'wood', M.wood, { x: lx - Math.sin(sea) * 0.95, y: y + 0.55, z: lz - Math.cos(sea) * 0.95, ry: sea, rx: 0.75, order: 'YXZ' }); // backrest, raised at the land end
      for (const [fx, fz] of [[-0.3, 0.6], [0.3, 0.6], [-0.3, -0.55], [0.3, -0.55]]) B.box(0.06, 0.3, 0.06, 'wood', M.wood, { x: lx + Math.cos(sea) * fx + Math.sin(sea) * fz, y: y + 0.15, z: lz - Math.sin(sea) * fx + Math.cos(sea) * fz });
      B.box(0.62, 0.03, 1.3, 'towel' + col, () => mat(col), { x: lx, y: y + 0.38, z: lz, ry: sea });
    }
  }

  // ---- The school campus: four blocks joined into one lot, the school model filling it ----
  {
    const C = CAMPUS, st = STATIONS.find((s) => s.type === 'spell');
    const W = C.x1 - C.x0 - ROAD_HALF * 2, D = C.z1 - C.z0 - ROAD_HALF * 2, cin = W / 2 - SIDEWALK; // 106 m to the road edges; 50 m to the lawn edge
    B.box(W, 0.12, D, 'sidewalk', M.sidewalk, { x: C.cx, y: 0.06, z: C.cz });
    B.box(cin * 2 + 0.4, 0.2, cin * 2 + 0.4, 'curb', M.curb, { x: C.cx, y: 0.02, z: C.cz });
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(cin * 2, cin * 2), texMat('grass', 12, 12, { color: '#ffffff' }));
    gm.rotation.x = -Math.PI / 2; gm.position.set(C.cx, 0.13, C.cz); gm.receiveShadow = true; scene.add(gm);
    const front = st.pad.z - 10; // where the school's own front lawn ends and the drive begins
    let depth = 70;
    if (SCHOOL_MODEL) {
      const school = SCHOOL_MODEL.scene.clone(true);
      depth = SCHOOL_MODEL.size.z;
      school.position.set(C.cx, 0.16, front - depth / 2); scene.add(school);
      // only the buildings, grandstand and scoreboards are solid: the football field, track and ball field are
      // open to drive on. (Footprints traced from the model's heights, in metres at its 100 m width, from its middle.)
      const kx = SCHOOL_MODEL.size.x / 100, kz = SCHOOL_MODEL.size.z / 72.7, mz = front - depth / 2;
      for (const [x0, x1, z0, z1, top] of [
        [-11, 13.5, -36.4, 7.6, 15],   // the main building running back between the fields
        [-49, 49, 7.6, 25.7, 13],      // the long front wing
        [-17, 17, 25.7, 33.7, 7],      // the entrance
        [-49.5, -40, -24.5, -2.3, 10], // the football grandstand
        [42, 49, -34.5, -30, 7], [-48, -42, -34.5, -29, 7], [-29, -24, 1.6, 4.6, 5], // scoreboards and the backstop
      ]) colliders.push({ minX: C.cx + x0 * kx, maxX: C.cx + x1 * kx, minZ: mz + z0 * kz, maxZ: mz + z1 * kz, top });
    } else {
      const b = makeStationBuilding(scene, B, { ...st, block: [C.cx, front - 4] });
      colliders.push({ minX: C.cx - b.w / 2, maxX: C.cx + b.w / 2, minZ: front - 10 - b.d / 2, maxZ: front - 10 + b.d / 2 });
    }
    // the drive from the road up to the ring
    const lotLen = C.z1 - ROAD_HALF - front;
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(18, lotLen), texMat('lot', 2, lotLen / 9));
    lot.rotation.x = -Math.PI / 2; lot.position.set(st.pad.x, 0.17, front + lotLen / 2); lot.receiveShadow = true; scene.add(lot);
    st.portal = makePortal(st.color, st.pad.r, st.pad.x, 0, st.pad.z); scene.add(st.portal);
    const label = labelSprite(`${st.icon} ${st.name}`, '#ffffff', '#1b1b1b', 1.4);
    label.position.set(C.cx, (SCHOOL_MODEL ? SCHOOL_MODEL.size.y : 10) + 10, front - 20); scene.add(label);
    beacons.push({ st, label });
    // street lamps round the campus (not across the drive), trees along the front lawns
    for (let t = -cin + 8; t <= cin - 8; t += 23) {
      for (const [sx, sz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const px = C.cx + sx * (cin + 1.6) + (sz ? t : 0), pz = C.cz + sz * (cin + 1.6) + (sx ? t : 0);
        if (sz === 1 && Math.abs(px - st.pad.x) < 14) continue;
        addLamp(px, 0, pz, sx, sz);
      }
    }
    for (const x of [C.cx - 44, C.cx - 32, C.cx - 20, C.cx + 20, C.cx + 32, C.cx + 44]) addTree(x, C.z1 - ROAD_HALF - SIDEWALK - 4);
  }

  // Grass tufts on every lawn (not on roads, lots, paths or inside buildings)
  const grassSpots = [];
  const blocked = (x, z) => colliders.some((b) => !b.soft && x > b.minX - 0.6 && x < b.maxX + 0.6 && z > b.minZ - 0.6 && z < b.maxZ + 0.6);
  for (const cx of BX) for (const cz of BZ) {
    if (has(DIRT, cx, cz) || campusBlock(cx, cz)) continue;
    const st = stationAt(cx, cz);
    if (st && (st.type === 'home' || st.type === 'spell')) continue; // the house changes size, so its lawn stays plain (and the school campus has its own)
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
    const a = rng() * Math.PI * 2;
    const [x, z] = islandPoint(a, ISLAND.town - 12 + rng() * 18);
    if (isRoad(x, z) || nearRiver(x, z, 2) || blocked(x, z)) continue;
    const y = Math.max(0, terrainY(x, z)); if (sandAt(x, z, y) > 0.5) continue;
    grassSpots.push([x, z, y + 0.02, 0.7 + rng() * 0.6]);
  }
  // ---- Along every beach: rocks the surf breaks on, pebble patches, shells and driftwood ----
  {
    const brng = seeded(7171), W = RIVER.water, picked = { coast: [], pebbles: [], shell: [], drift: [] };
    const want = { coast: [0, 16], pebbles: [0, 12], shell: [300, 4], drift: [45, 22] }; // how many, how far apart
    const clear = (x, z) => !isRoad(x, z) && !(x > 184 && Math.abs(z - PIER.z) < PIER.half + 8) && !(x < ISLAND.town && Math.abs(z - RIVER.z) < 26)
      && !DOCKS.some((d) => Math.hypot(x - d.land.x, z - d.land.z) < 22 || Math.hypot(x - d.water.x, z - d.water.z) < 22) && !(x > MPARK.fx0 - 8 && trackAt(x, z));
    const far = (list, x, z, gap) => list.every(([px, pz]) => (px - x) ** 2 + (pz - z) ** 2 > gap * gap);
    for (let i = 0; i < 60000; i++) {
      const x = (brng() - 0.5) * 1380, z = (brng() - 0.5) * 1380, y = terrainY(x, z);
      if (y < W - 0.6 || y > W + 1.6) continue;
      const kind = y < W + 0.25 ? (brng() < 0.45 ? 'coast' : 'pebbles') : y > W + 0.6 && brng() < 0.25 ? 'drift' : 'shell';
      if (kind === 'pebbles' && y < W - 0.12) continue; // just at the edge, not under the water
      if ((kind === 'shell' || kind === 'drift') && sandAt(x, z, y) < 0.5) continue;
      const [n, gap] = want[kind];
      if (picked[kind].length >= n || !clear(x, z) || !far(picked[kind], x, z, gap)) continue;
      picked[kind].push([x, z, y]);
    }
    const mounds = [];
    for (const [x, z, y] of picked.coast) {
      const sc = 0.8 + brng() * 0.8;
      if (prop('coast', x, y - 0.1 * sc, z, brng() * 6.28, sc)) mounds.push([x, z, 1.6 * sc]);
      if (y > W - 0.5) colliders.push({ minX: x - 1.5 * sc, maxX: x + 1.5 * sc, minZ: z - 1.5 * sc, maxZ: z + 1.5 * sc });
    }
    if (renderer) tropicalWater(renderer, tgeo, water.material, mounds); // after the rocks are placed: they make surf too
    for (const [x, z, y] of picked.pebbles) prop('pebbles', x, y - 0.05, z, brng() * 6.28, 0.6 + brng() * 0.5);
    for (const [x, z, y] of picked.shell) prop('shell', x, y - 0.01, z, brng() * 6.28, 2.6 + brng() * 1.4);
    // starfish on the wet sand and in the shallows
    const star = (() => {
      const sh = new THREE.Shape();
      for (let k = 0; k <= 10; k++) { const ang = k / 10 * Math.PI * 2, rr = k % 2 ? 0.07 : 0.2; const px = Math.cos(ang) * rr, pz = Math.sin(ang) * rr; if (k) sh.lineTo(px, pz); else sh.moveTo(px, pz); }
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
      g.rotateX(-Math.PI / 2); return g;
    })();
    const starCols = ['#e8642c', '#d9472b', '#f0a03a', '#b8326a'];
    for (let i = 0, n = 0; i < 20000 && n < 90; i++) {
      const x = (brng() - 0.5) * 1380, z = (brng() - 0.5) * 1380, y = terrainY(x, z);
      if (y < W - 0.5 || y > W + 0.3 || !clear(x, z)) continue;
      const col = starCols[n % 4], sc = 0.8 + brng() * 0.7;
      B.add(star, 'star' + col, () => mat(col, { roughness: 0.7 }), { x, y: y + 0.01, z, ry: brng() * 6.28, sx: sc, sy: sc, sz: sc }); n++;
    }
    for (const [x, z, y] of picked.drift) prop('drift', x, y - 0.05, z, brng() * 6.28, 0.7 + brng() * 0.4);
    // grass tufts over the islands' lawns
    for (const I of ISLES) for (let k = 0; k < 900; k++) {
      const a = brng() * 6.283, r = Math.sqrt(brng()) * (I.r - 14), x = I.x + Math.cos(a) * r, z = I.z + Math.sin(a) * r, y = terrainY(x, z);
      if (r < 26 || y < W + 0.6 || isRoad(x, z) || inRampLane(x, z) || !clear(x, z) || sandAt(x, z, y) > 0.5) continue; // not on the bank's plaza
      grassSpots.push([x, z, y + 0.02, 0.6 + brng() * 0.6]);
    }
    // the Monster Truck Park: palms, bushes and grass on the land inside and around the circuit
    for (let i = 0, trees = []; i < 1500; i++) {
      const x = MPARK.fx0 + brng() * (MPARK.fx1 - MPARK.fx0), z = MPARK.fz0 + brng() * (MPARK.fz1 - MPARK.fz0);
      if (!inMpark(x, z, -4) || trackAt(x, z) || (x < 305 && Math.abs(z - MPARK.gateZ) < 18)) continue;
      grassSpots.push([x, z, 0.02, 0.6 + brng() * 0.6]);
      if (trees.length < 130 && far(trees, x, z, 11) && trackDist(x, z) > 20) { trees.push([x, z]); const k = brng(); foliage.add(k < 0.6 ? 'palm' : k < 0.9 ? 'bush' : 'flower', x, z, 0, 0.9 + brng() * 0.5); }
    }
    // tufts of dune grass where the sand starts to turn to soil
    for (let i = 0, made = 0; i < 40000 && made < 900; i++) {
      const x = (brng() - 0.5) * 1380, z = (brng() - 0.5) * 1380, y = terrainY(x, z);
      if (y < W + 0.5 || y > 4) continue;
      const sd = sandAt(x, z, y);
      if (sd < 0.35 || sd > 0.95 || isRoad(x, z) || !clear(x, z) || inRampLane(x, z)) continue;
      const n = 3 + Math.floor(brng() * 5);
      for (let k = 0; k < n; k++) { grassSpots.push([x + (brng() - 0.5) * 2.5, z + (brng() - 0.5) * 2.5, y + 0.02, 0.7 + brng() * 0.6, brng() < 0.5 ? '#d9cf86' : '#bfc77a']); made++; }
    }
    // the green edge behind the sand: clumps of shrubs, the odd flowering tree and groups of palms, with gaps
    const veg = [];
    for (let i = 0; i < 70000 && veg.length < 340; i++) {
      const x = (brng() - 0.5) * 1380, z = (brng() - 0.5) * 1380, y = terrainY(x, z);
      if (y < W + 0.35 || y > 4) continue;
      const sd = sandAt(x, z, y);
      if (sd < 0.25 || sd > 0.8 || !clear(x, z) || isRoad(x + 4, z) || isRoad(x - 4, z) || isRoad(x, z + 4) || isRoad(x, z - 4)) continue;
      if (!far(veg, x, z, 5.5)) continue;
      veg.push([x, z, y]);
      const roll = brng();
      if (roll < 0.62) {
        foliage.add('bush', x, z, y - 0.05, 0.9 + brng() * 0.8);
        if (brng() < 0.5) foliage.add('bush', x + (brng() - 0.5) * 3, z + (brng() - 0.5) * 3, y - 0.05, 0.7 + brng() * 0.5);
      } else if (roll < 0.72) foliage.add('flower', x, z, y - 0.05, 0.8 + brng() * 0.3);
      else {
        const n = 1 + Math.floor(brng() * 3); // palms grow in little groups
        for (let k = 0; k < n; k++) foliage.add('palm', x + (brng() - 0.5) * 5, z + (brng() - 0.5) * 5, y - 0.1, 0.85 + brng() * 0.4);
      }
    }
  }
  // ---- The pine forest on the northern mountain (Poly Haven pine forest collection) ----
  const forestGrass = [];
  {
    const frng = seeded(9090);
    const lakeD = (x, z) => Math.hypot(x - LAKE.x, z - LAKE.z);
    const okFor = (x, z, gap) => highRoadDist(x, z) > gap && Math.hypot(x - 152, z - 258) > 22 && lakeD(x, z) > LAKE.r + 3 + gap * 0.5;
    let placed = 0;
    for (let i = 0; i < 6000 && placed < 850; i++) {
      const x = FOREST.x0 + frng() * (FOREST.x1 - FOREST.x0), z = FOREST.z0 + frng() * (FOREST.z1 - FOREST.z0 + 160);
      const y = terrainY(x, z);
      if (y < 0.8 || !okFor(x, z, 9)) continue;
      foliage.add('pine', x, z, y - 0.2, 0.8 + frng() * 0.5); placed++;
    }
    // forest floor: mossy rocks, stumps, fallen branches, a dead trunk and ferns
    // only the lighter rocks (some in the sets are 30k+ triangles), and a budget for the heavy props
    const tris = (g) => { let t = 0; g.traverse((o) => { if (o.isMesh) t += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return t; };
    const rocks = Object.keys(PROPS).filter((k) => /^rock[AB]\d+$/.test(k) && tris(PROPS[k]) < 12000);
    const budget = { rock: 70, stump: 10, branches: 18 };
    let ferns = 0;
    for (let i = 0; i < 700; i++) {
      const x = FOREST.x0 + 20 + frng() * (FOREST.x1 - FOREST.x0 - 40), z = FOREST.z0 + 6 + frng() * 120;
      const y = terrainY(x, z);
      if (y < 0.8 || !okFor(x, z, 6.5)) continue;
      const roll = frng();
      if (roll < 0.25 && rocks.length && budget.rock-- > 0) { const k = rocks[Math.floor(frng() * rocks.length)]; prop(k, x, y - 0.15, z, frng() * 6.28, 0.7 + frng() * 0.8); colliders.push({ minX: x - 1, maxX: x + 1, minZ: z - 1, maxZ: z + 1 }); }
      else if (roll < 0.33 && budget.stump-- > 0) prop(frng() < 0.5 ? 'stumpA' : 'stumpB', x, y - 0.05, z, frng() * 6.28);
      else if (roll < 0.45 && budget.branches-- > 0) prop('branches', x, y, z, frng() * 6.28);
      else if (roll < 0.62 && ferns++ < 20) plantSpots.push([x, z, y]);
      else if (roll < 0.9) forestGrass.push([x, z, y + 0.02, 0.9 + frng() * 0.6]);
    }
    for (let i = 0; i < 4000; i++) {
      const x = FOREST.x0 + 15 + frng() * (FOREST.x1 - FOREST.x0 - 30), z = FOREST.z0 + frng() * 110, y = terrainY(x, z);
      if (y > 0.8 && okFor(x, z, 6)) forestGrass.push([x, z, y + 0.02, 0.8 + frng() * 0.7]);
    }
    // ---- the lake: still water, a wooden pier, reeds, wildflowers and stones round the shore ----
    {
      const water = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r + 1, 64).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({
        color: '#2f4f52', roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.9, envMapIntensity: 1.6, clearcoat: 1, clearcoatRoughness: 0.05,
        normalMap: (() => { const t = rippleNormals(); t.repeat.set(5, 5); return t; })(), normalScale: new THREE.Vector2(0.35, 0.35), // gentle ripples
      }));
      water.position.set(LAKE.x, LAKE.water, LAKE.z); water.name = 'lake'; scene.add(water);
      // pier on the clearing side, reaching out over the water
      const ang = Math.atan2(258 - LAKE.z, 152 - LAKE.x), sx = LAKE.x + Math.cos(ang) * (LAKE.r - 3), sz = LAKE.z + Math.sin(ang) * (LAKE.r - 3);
      prop('pier', sx, LAKE.y - 0.6, sz, Math.atan2(-Math.cos(ang), -Math.sin(ang))); // runs from the shore out over the water
      for (let i = 0; i < 1800; i++) {
        const a = frng() * Math.PI * 2, rr = LAKE.r - 4 + frng() * 22;
        const x = LAKE.x + Math.cos(a) * rr, z = LAKE.z + Math.sin(a) * rr, y = terrainY(x, z);
        if (Math.abs(a - ang) < 0.25 && rr < LAKE.r + 2) continue; // keep the pier clear
        if (Math.hypot(x - 152, z - 258) < BULB_R + 5) continue; // and the gravel clearing
        if (rr < LAKE.r) forestGrass.push([x, z, Math.max(y, LAKE.water - 0.3), 1.6 + frng() * 0.9]); // reeds at the water's edge
        else if (frng() < 0.5) forestGrass.push([x, z, y + 0.02, 1.0 + frng() * 0.7]);
        else if (frng() < 0.35) prop('dande' + (3 + Math.floor(frng() * 2)), x, y, z, frng() * 6.28, 1.4);
        else if (frng() < 0.3 && rocks.length && budget.rock-- > -60) prop(rocks[Math.floor(frng() * rocks.length)], x, y - 0.1, z, frng() * 6.28, 0.15 + frng() * 0.25);
      }
    }
    // the clearing at the end of the trail: picnic tables, a fire pit and a sign
    const [cx0, cz0] = [152, 258], cy = terrainY(cx0, cz0);
    for (const [ox, oz, ry] of [[-14, 4, 0.3], [14, -2, -0.4], [2, 15, 1.4]]) { prop('picnic', cx0 + ox, terrainY(cx0 + ox, cz0 + oz) + 0.05, cz0 + oz, ry); colliders.push({ minX: cx0 + ox - 1.4, maxX: cx0 + ox + 1.4, minZ: cz0 + oz - 1.4, maxZ: cz0 + oz + 1.4 }); }
    prop('firepit', cx0 - 6, terrainY(cx0 - 6, cz0 + 13) + 0.02, cz0 + 13, 0);
    const sign = signMesh('PINE RIDGE FOREST', '#3e2723', '#ffe082', 11); sign.position.set(30, 3.4, 180); sign.rotation.y = Math.PI; scene.add(sign);
    for (const ox of [-5.6, 5.6]) { B.box(0.35, 4.4, 0.35, 'wood', M.wood, { x: 30 + ox, y: 2.2, z: 180.1 }); colliders.push({ minX: 30 + ox - 0.3, maxX: 30 + ox + 0.3, minZ: 179.8, maxZ: 180.4 }); }
  }
  grassSpots.push(...heights.grassSpots, ...forestGrass);
  const grassTime = buildGrass(scene, grassSpots);
  // fallen coconuts in the sand under some of the palms
  {
    const crng = seeded(6060), coco = new THREE.SphereGeometry(0.19, 8, 6); coco.scale(1, 0.85, 1.15);
    for (const it of foliage.items) {
      if (it.kind !== 'palm' || crng() > 0.4) continue;
      const n = 1 + Math.floor(crng() * 2);
      for (let k = 0; k < n; k++) {
        const a = crng() * 6.28, r = 0.8 + crng() * 2.2, x = it.x + Math.cos(a) * r, z = it.z + Math.sin(a) * r;
        if (isRoad(x, z)) continue;
        B.add(coco, 'coconut', () => mat('#6b4a2b', { roughness: 0.9 }), { x, y: Math.max(terrainY(x, z), RIVER.water + 0.1) + 0.14, z, ry: crng() * 6.28, rz: crng() * 0.8 });
      }
    }
  }
  smalls.push(...foliage.smalls());
  const foliageReady = foliage.build();

  // ---------- Fun extras from Poly Haven (CC0) ----------
  const fit = (key, h) => { const o = PROPS[key]; if (!o) return 1; const b = new THREE.Box3().setFromObject(o); return h / Math.max(0.01, b.max.y - b.min.y); };
  const big = (key, h, x, y, z, ry = 0) => { if (!PROPS[key]) return null; const o = PROPS[key].clone(); o.scale.setScalar(fit(key, h)); o.position.set(x, y, z); o.rotation.y = ry; scene.add(o); return o; };
  // tire stacks beside each jump ramp
  if (PROPS.tyre) {
    const ts = fit('tyre', 0.24);
    for (const r of RAMPS) for (const side of [-1, 1]) for (const u of [-1.5, r.L + 1.5]) {
      const v = side * (r.w / 2 + 1.4), x = r.x0 + r.s * u + r.c * v, z = r.z0 + r.c * u - r.s * v, g = groundAt(x, z);
      const n = u < 0 ? 3 : 4; for (let k = 0; k < n; k++) prop('tyre', x + (k % 2) * 0.05, g + k * 0.24, z, k * 0.7, ts);
    }
  }
  // garden gnomes in some front yards up in the Heights
  if (PROPS.gnome) { const gs = fit('gnome', 0.75); LOTS.forEach((l, i) => { if (i % 3) return; const fx = Math.sin(l.ry), fz = Math.cos(l.ry); const x = l.x + fx * 7 + fz * 4.5, z = l.z + fz * 7 - fx * 4.5; prop('gnome', x, l.y, z, l.ry, gs); }); }
  // covered cars waiting beside the garages
  if (PROPS.covered) for (const st of STATIONS) if (st.type === 'garage') { const cs = fit('covered', 1.45); prop('covered', st.block[0] + 15.5, 0.12, st.block[1] - 4, 0.15, cs); prop('covered', st.block[0] + 15.8, 0.12, st.block[1] - 10, -0.1, cs); }
  // a bronze whale leaping out of the fountain in the bank-side park
  if (PROPS.whale) { const [px, pz] = PARKS[0]; big('whale', 2.6, px, 2.95, pz, 0.8); }
  // a pirate ship sailing round the island, buoys bobbing offshore, giant rubber ducks, and treasure on the beach
  const ship = big('ship', 30, 0, RIVER.water - 2.2, 0);
  // The ship's course hugs the coast but always stays in deep water: for each bearing, find the
  // furthest shallows or land out from the centre and keep the hull well clear of it.
  const SHIP_N = 180, shipR = new Float32Array(SHIP_N);
  {
    const raw = new Float32Array(SHIP_N);
    for (let i = 0; i < SHIP_N; i++) {
      const a = i / SHIP_N * Math.PI * 2, cx = Math.cos(a), sz = Math.sin(a); let last = 200;
      for (let r = 200; r <= 860; r += 4) {
        const x = cx * r, z = sz * r;
        if (ISLES.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + 40)) continue; // the far islands sit well off this course
        if (terrainY(x, z) > -3.1 || pierAt(x, z) !== null) last = r; // land, sand or shallows the hull would scrape
      }
      let R = Math.max(280, last + 38);
      while (R < 700 && ISLES.some((q) => Math.hypot(cx * R - q.x, sz * R - q.z) < q.r + 35)) R += 4; // swing wide round a far island
      raw[i] = R;
    }
    for (let i = 0; i < SHIP_N; i++) { let m = 0; for (let k = -8; k <= 8; k++) m = Math.max(m, raw[(i + k + SHIP_N) % SHIP_N]); shipR[i] = m; }
    const tmp = Float32Array.from(shipR);
    for (let i = 0; i < SHIP_N; i++) { let s2 = 0; for (let k = -6; k <= 6; k++) s2 += tmp[(i + k + SHIP_N) % SHIP_N]; shipR[i] = Math.max(tmp[i], s2 / 13); }
    // smoothing can bulge the course toward a far island, so push those bearings out past it and blend again
    const clear = (i, R) => { const a = i / SHIP_N * Math.PI * 2; while (R < 700 && ISLES.some((q) => Math.hypot(Math.cos(a) * R - q.x, Math.sin(a) * R - q.z) < q.r + 35)) R += 4; return R; };
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < SHIP_N; i++) shipR[i] = clear(i, shipR[i]);
      const t2 = Float32Array.from(shipR);
      for (let i = 0; i < SHIP_N; i++) { let m = 0; for (let k = -5; k <= 5; k++) m = Math.max(m, t2[(i + k + SHIP_N) % SHIP_N] - Math.abs(k) * 6); shipR[i] = Math.max(t2[i], m); }
    }
  }
  const shipAt = (a) => { const f = ((a / (Math.PI * 2)) % 1 + 1) % 1 * SHIP_N, i = Math.floor(f), u = f - i, R = shipR[i] * (1 - u) + shipR[(i + 1) % SHIP_N] * u; return [Math.cos(a) * R, Math.sin(a) * R]; };
  // Sailboats out on the open sea, beyond the islands, slowly circling
  const sails = [];
  {
    const hullM = mat('#f4f4f2', { roughness: 0.5 }), sailM = mat('#fbfaf5', { side: THREE.DoubleSide, roughness: 0.9 }), mastM = mat('#9a9a9a', { roughness: 0.4 });
    const stripeCols = ['#1e88e5', '#e53935', '#00897b', '#fdd835', '#5e35b1', '#f4511e'];
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group(), L = 7 + (i % 3) * 2.5;
      const shape = new THREE.Shape(); // hull seen from above: pointed bow, square stern
      shape.moveTo(-L * 0.16, -L / 2); shape.lineTo(L * 0.16, -L / 2); shape.quadraticCurveTo(L * 0.2, L * 0.1, 0, L / 2); shape.quadraticCurveTo(-L * 0.2, L * 0.1, -L * 0.16, -L / 2);
      const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 1.1, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.2, bevelSegments: 2 }), hullM);
      hull.rotation.x = Math.PI / 2; hull.position.y = 1.2; g.add(hull);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(L * 0.33, 0.18, L * 0.8), mat(stripeCols[i])); stripe.position.y = 0.55; g.add(stripe);
      const mastH = L * 1.45, mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, mastH, 6), mastM);
      mast.position.set(0, 1.2 + mastH / 2, L * 0.08); g.add(mast);
      const main = new THREE.BufferGeometry(); // mainsail: mast to boom
      main.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.9, L * 0.06, 0, 1.2 + mastH * 0.97, L * 0.07, 0, 1.9, -L * 0.38], 3)); main.computeVertexNormals();
      const jib = new THREE.BufferGeometry(); // jib: masthead to bow
      jib.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.2 + mastH * 0.8, L * 0.12, 0, 1.6, L * 0.47, 0, 1.6, L * 0.14], 3)); jib.computeVertexNormals();
      for (const sg of [main, jib]) { const m = new THREE.Mesh(sg, sailM); m.rotation.y = 0.25; g.add(m); }
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      scene.add(g);
      sails.push({ g, L, R: 570 + (i % 3) * 90 + i * 12, a0: i * 1.05 + 0.4, w: (i % 2 ? 1 : -1) * (0.006 + i * 0.0007) });
    }
  }
  // Dolphins: two little pods leaping out of the deep water off the islands every few seconds
  const dolphins = [];
  {
    const prof = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16; prof.push(new THREE.Vector2(Math.max(0.001, 0.34 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.9) * (1 - 0.35 * t)), (t - 0.5) * 2.4)); }
    const body = new THREE.LatheGeometry(prof, 14); body.rotateX(Math.PI / 2); body.scale(1, 0.85, 1); // nose at -z, tail at +z
    const fin = new THREE.BufferGeometry(); fin.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.2, -0.1, 0, 0.62, 0.32, 0, 0.2, 0.45], 3)); fin.computeVertexNormals();
    const fluke = new THREE.BufferGeometry(); fluke.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 1.05, -0.42, 0, 1.38, 0, 0, 1.25, 0, 0, 1.05, 0, 0, 1.25, 0.42, 0, 1.38], 3)); fluke.computeVertexNormals();
    const flip = new THREE.BufferGeometry(); flip.setAttribute('position', new THREE.Float32BufferAttribute([-0.22, -0.12, -0.45, -0.55, -0.3, -0.2, -0.22, -0.15, -0.25, 0.22, -0.12, -0.45, 0.22, -0.15, -0.25, 0.55, -0.3, -0.2], 3)); flip.computeVertexNormals();
    const skin = mat('#6f8796', { roughness: 0.35, side: THREE.DoubleSide }), belly = mat('#d8e0e4', { roughness: 0.4 });
    const pods = [{ cx: 470, cz: 110, R: 40 }, { cx: 420, cz: -420, R: 46 }];
    pods.forEach((P, pi) => {
      const spot = openSea(P.cx, P.cz, P.R + 4); if (!spot) return; // keep the whole circle in open water
      P.cx = spot.x; P.cz = spot.z;
      for (let k = 0; k < 2; k++) {
        const g = new THREE.Group();
        const b = new THREE.Mesh(body, skin); g.add(b);
        const bl = new THREE.Mesh(body, belly); bl.scale.set(0.92, 0.7, 0.94); bl.position.y = -0.06; g.add(bl);
        for (const geo of [fin, fluke, flip]) g.add(new THREE.Mesh(geo, skin));
        g.scale.setScalar(1.1 + k * 0.15); g.visible = false; scene.add(g);
        dolphins.push({ g, P, off: k * 0.5 + pi * 1.7, lag: k * 2.2 });
      }
    });
  }
  const buoys = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.3, [bx, bz] = islandPoint(a, 252), b = big('buoy', 2.4, bx, RIVER.water - 0.3, bz); if (b) buoys.push(b); }
  const ducks = [];
  const lakeDuck = big('duck', 3.2, LAKE.x, LAKE.water - 0.2, LAKE.z); if (lakeDuck) ducks.push({ o: lakeDuck, path: (t) => [LAKE.x + Math.cos(t * 0.12) * 11, LAKE.z + Math.sin(t * 0.12) * 11, -t * 0.12], y: LAKE.water - 0.2 });
  const riverDuck = big('duck', 2.6, 0, RIVER.water - 0.2, RIVER.z); if (riverDuck) ducks.push({ o: riverDuck, path: (t) => [Math.sin(t * 0.08) * 18, RIVER.z + Math.sin(t * 0.21) * 3, Math.cos(t * 0.08) > 0 ? Math.PI / 2 : -Math.PI / 2], y: RIVER.water - 0.2 });
  const chestSpots = [[196, -120], [130, -197 - SOUTH.ext], [196, 40], [60, -197 - SOUTH.ext]];
  const chest = big('chest', 1.2, 0, 0, 0);
  const treasure = { o: chest, i: 0, next: 0 };
  const placeChest = () => { if (!chest) return; const [x, z] = chestSpots[treasure.i % chestSpots.length]; chest.position.set(x, Math.max(0, terrainY(x, z)), z); chest.rotation.y = treasure.i * 1.3; chest.visible = true; treasure.x = x; treasure.z = z; };
  placeChest();
  const fun = (dt, now, car, onTreasure) => {
    const t = now / 1000;
    if (ship) { const a = t * 0.012, [x, z] = shipAt(a), [x2, z2] = shipAt(a + 0.01); ship.position.set(x, RIVER.water - 2.2 + Math.sin(t * 0.7) * 0.25, z); ship.rotation.set(Math.sin(t * 0.5) * 0.03, Math.atan2(x2 - x, z2 - z) - Math.PI / 2, Math.sin(t * 0.6) * 0.04); }
    for (const D of dolphins) { // swim round a circle; every 5 s leap for 1.3 s
      const a = (t + D.lag) * 0.09 + D.off, cyc = window.__dolphCyc ?? ((t + D.lag * 0.35 + D.off * 1.9) % 5) / 1.3; // (__dolphCyc: tests can freeze a leap)
      if (cyc > 1) { D.g.visible = false; continue; }
      const x = D.P.cx + Math.cos(a) * D.P.R, z = D.P.cz + Math.sin(a) * D.P.R;
      D.g.visible = true;
      D.g.position.set(x, RIVER.water - 0.6 + Math.sin(cyc * Math.PI) * 2.2, z);
      D.g.rotation.set(0, 0, 0); D.g.rotation.order = 'YXZ';
      D.g.rotation.y = Math.PI - a; // nose (-z) along the direction of travel
      D.g.rotation.x = Math.cos(cyc * Math.PI) * 0.75; // nose up going out, nose down diving back in
    }
    for (const b of sails) { const a = b.a0 + t * b.w, [sx, sz] = shipAt(a), R = Math.max(b.R, Math.hypot(sx, sz) + 40 + b.L); b.g.position.set(Math.cos(a) * R, RIVER.water - 0.55 + Math.sin(t * 0.8 + b.a0) * 0.15, Math.sin(a) * R); b.g.rotation.set(Math.sin(t * 0.6 + b.a0) * 0.04, Math.atan2(-Math.sin(a) * Math.sign(b.w), Math.cos(a) * Math.sign(b.w)), 0.12 * Math.sign(b.w) + Math.sin(t * 0.7) * 0.03); }
    buoys.forEach((b, i) => { b.position.y = RIVER.water - 0.3 + Math.sin(t * 1.3 + i) * 0.2; b.rotation.z = Math.sin(t * 0.9 + i * 2) * 0.12; });
    for (const d of ducks) { const [x, z, ry] = d.path(t); d.o.position.set(x, d.y + Math.sin(t * 1.7) * 0.1, z); d.o.rotation.y = ry; d.o.rotation.z = Math.sin(t * 1.1) * 0.06; }
    if (chest) {
      if (!chest.visible && now > treasure.next) { treasure.i++; placeChest(); }
      const cd = Math.hypot(car.x - treasure.x, car.z - treasure.z);
      for (const ch of chest.children) ch.visible = cd < 140; // 95k triangles: only draw it when you're near
      if (cd > 8) treasure.asked = false;
      if (chest.visible && cd < 3.2 && !treasure.asked && onTreasure) { // the chest stays until it's opened (a right answer calls take)
        treasure.asked = true;
        onTreasure(() => { chest.visible = false; treasure.next = performance.now() + 5 * 60000; });
      }
    }
  };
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
  const E = ISLAND.beachEnd + 40, EW = E / ISLAND.west; // (out past the shallows: the car's own depth check stops it first)
  // edge: true = the water's edge. It stops the car with a splash but never does crash damage.
  const ES = E + SOUTH.ext; // the south shore is further out since the island grew
  colliders.push({ minX: -EW - 5, maxX: -EW, minZ: -ES - 5, maxZ: E + 5, edge: true });
  const mpGap = [-205, -45]; // a gap for the causeway out to the Monster Truck Park (the deep-water check guards the sea there)
  colliders.push({ minX: E, maxX: E + 5, minZ: -ES - 5, maxZ: mpGap[0], edge: true }, { minX: E, maxX: E + 5, minZ: mpGap[1], maxZ: PIER.plat.z0, edge: true }, { minX: E, maxX: E + 5, minZ: PIER.plat.z1, maxZ: E + 5, edge: true }); // a gap for the pier
  colliders.push({ minX: -EW - 5, maxX: E + 5, minZ: -ES - 5, maxZ: -ES, edge: true });
  colliders.push({ minX: -EW - 5, maxX: FOREST.x0, minZ: E, maxZ: E + 5, edge: true }, { minX: FOREST.x1, maxX: E + 5, minZ: E, maxZ: E + 5, edge: true }); // the forest mountain stays open

  buildIsles(scene, B, colliders, beacons, foliage, rng);
  const pier = buildPier(scene, B, colliders);
  const lighthouse = buildLighthouse(scene, colliders);
  B.flush(scene);
  knock.finish();
  const fun2 = (dt, now, car, onTreasure) => { fun(dt, now, car, onTreasure); pier.update(dt, now / 1000); lighthouse.update(dt, now / 1000, scene); };
  return { knock, geysers, colliders, smalls, beacons, clouds, boats, water, signals, plantSpots, grassTime, grassSpots, foliage, foliageReady, updateDowntown, fun: fun2 };
}

// ---------- The islands: a bank, palms, rocks, two jump ramps each, and boat docks with jetties ----------
function buildIsles(scene, B, colliders, beacons, foliage, rng) {
  for (const st of STATIONS.filter((x) => x.isle)) {
    const [cx, cz] = st.block;
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(18, 22), texMat('lot', 2, 2.3));
    lot.rotation.x = -Math.PI / 2; lot.position.set(st.pad.x, 0.06, cz + 13); lot.receiveShadow = true; scene.add(lot);
    st.portal = makePortal(st.color, st.pad.r, st.pad.x, 0, st.pad.z); scene.add(st.portal);
    const b = makeStationBuilding(scene, B, st);
    colliders.push({ minX: cx - b.w / 2, maxX: cx + b.w / 2, minZ: cz - 6 - b.d / 2, maxZ: cz - 6 + b.d / 2, top: b.h + 1.5 });
    for (const e of b.extra) colliders.push({ minX: e[0] - e[2] / 2, maxX: e[0] + e[2] / 2, minZ: e[1] - e[3] / 2, maxZ: e[1] + e[3] / 2, top: 3 });
    const label = labelSprite(`${st.icon} ${st.name}`, '#ffffff', '#1b1b1b', 1.1); label.position.set(cx, 26, cz - 4); scene.add(label);
    beacons.push({ st, label });
  }
  for (const I of ISLES) {
    // palms round the edge, a few in the middle
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + rng() * 0.2, r = I.r - 16 + rng() * 6, x = I.x + Math.cos(a) * r, z = I.z + Math.sin(a) * r;
      if (inRampLane(x, z) || DOCKS.some((d) => Math.hypot(x - d.land.x, z - d.land.z) < 14)) continue;
      foliage.add('palm', x, z, 0.05, 0.9 + rng() * 0.35);
    }
    for (let i = 0; i < 10; i++) {
      const a = rng() * Math.PI * 2, r = I.r - 8 + rng() * 10, x = I.x + Math.cos(a) * r, z = I.z + Math.sin(a) * r;
      if (inRampLane(x, z)) continue;
      rng(); rng(); // (no rocks on the islands' beaches any more; keep the random sequence the same)
    }
    const sign = labelSprite(`🏝️ ${I.name}`, '#fff8e1', '#4e342e', 1.0); sign.position.set(I.x, 34, I.z); scene.add(sign);
  }
  // docks: a wooden jetty from the shore out to where the boat waits, and a ring to stand on
  const wood = mat('#8d6e4f', { roughness: 0.9 }), post = mat('#5d4037');
  for (const d of DOCKS) {
    d.portal = makePortal('#0288d1', 5, d.land.x, 0, d.land.z); scene.add(d.portal);
    const lbl = labelSprite('⛵ Boat dock', '#e1f5fe', '#01579b', 0.8); lbl.position.set(d.land.x, 9, d.land.z); scene.add(lbl);
    if (!d.jetty) continue;
    const dx = d.water.x - d.land.x, dz = d.water.z - d.land.z, len = Math.hypot(dx, dz), ang = Math.atan2(dx, dz);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, len), wood);
    deck.position.set(d.land.x + dx / 2, 0.35, d.land.z + dz / 2); deck.rotation.y = ang; deck.receiveShadow = true; deck.castShadow = true; scene.add(deck);
    for (let k = 4; k < len; k += 5) for (const sd of [-1, 1]) {
      const px = d.land.x + dx * k / len + Math.cos(ang) * sd * 2, pz = d.land.z + dz * k / len - Math.sin(ang) * sd * 2;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 4, 8), post); p.position.set(px, -1.2, pz); scene.add(p);
    }
  }
}

// ---------- A red-and-white lighthouse on the south-east point; its beam sweeps the sea at night ----------
function buildLighthouse(scene, colliders) {
  const L = { x: 204, z: -204 - SOUTH.ext }, y0 = Math.max(0, terrainY(L.x, L.z));
  const g = new THREE.Group(); g.position.set(L.x, y0, L.z); scene.add(g);
  const add = (geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; me.receiveShadow = true; g.add(me); return me; };
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d');
  for (let i = 0; i < 5; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#d32f2f'; x.fillRect(0, i * 256 / 5, 64, 256 / 5 + 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const stone = pbrMat('brushed_concrete', 2, 1, { color: '#9e9a90' });
  add(new THREE.CylinderGeometry(4.2, 4.8, 1.4, 24), stone, 0, 0.7, 0);
  add(new THREE.CylinderGeometry(1.9, 2.7, 17, 28), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }), 0, 9.9, 0);
  const black = mat('#262b31', { roughness: 0.5, metalness: 0.4 });
  add(new THREE.CylinderGeometry(2.7, 2.5, 0.4, 24), black, 0, 18.6, 0); // the gallery
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; add(new THREE.CylinderGeometry(0.04, 0.04, 1, 4), black, Math.cos(a) * 2.6, 19.3, Math.sin(a) * 2.6); }
  add(new THREE.TorusGeometry(2.6, 0.05, 4, 32).rotateX(Math.PI / 2), black, 0, 19.8, 0);
  add(new THREE.CylinderGeometry(1.5, 1.5, 2.2, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#cfe8f5', transparent: true, opacity: 0.35, roughness: 0.05, side: THREE.DoubleSide }), 0, 19.9, 0);
  const lamp = add(new THREE.SphereGeometry(0.7, 16, 12), new THREE.MeshStandardMaterial({ color: '#fff7d6', emissive: '#ffe082', emissiveIntensity: 1.5 }), 0, 19.9, 0);
  add(new THREE.ConeGeometry(1.9, 1.6, 16), mat('#b71c1c'), 0, 21.8, 0);
  add(new THREE.SphereGeometry(0.25, 10, 8), black, 0, 22.7, 0);
  // a little door and windows
  add(new THREE.BoxGeometry(1.2, 2.2, 0.3), mat('#3e2a1e'), 0, 2.5, 2.62);
  for (const yy of [7, 11.5, 15.5]) add(new THREE.BoxGeometry(0.6, 0.9, 0.3), mat('#2e4a5e'), 0, yy, 2.35 - (yy - 2) * 0.045);
  // keeper's cottage
  add(new THREE.BoxGeometry(6, 3.2, 4.4), mat('#fafafa'), -8, 1.6, 2);
  const roof = add(gableRoofGeo(6.2, 4.6, 1.8), mat('#b71c1c'), -8, 3.2, 2); roof.rotation.y = Math.PI / 2;
  add(new THREE.BoxGeometry(1, 1.9, 0.2), mat('#1e6fd9'), -8, 0.95, 4.25);
  for (const sx of [-1.8, 1.8]) add(new THREE.BoxGeometry(0.9, 0.9, 0.2), mat('#2e4a5e'), -8 + sx, 1.8, 4.25);
  colliders.push({ minX: L.x - 4.6, maxX: L.x + 4.6, minZ: L.z - 4.6, maxZ: L.z + 4.6 }, { minX: L.x - 11.2, maxX: L.x - 4.8, minZ: L.z - 0.4, maxZ: L.z + 4.4 });
  // the beam: two long soft cones that sweep round (only at night)
  const beamM = new THREE.MeshBasicMaterial({ color: '#fff3c0', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Group(); beam.position.set(L.x, y0 + 19.9, L.z); scene.add(beam);
  for (const s of [1, -1]) { const b = new THREE.Mesh(new THREE.ConeGeometry(9, 120, 24, 1, true).translate(0, -60, 0).rotateZ(s * Math.PI / 2), beamM); b.rotation.z += s * 0.04; beam.add(b); }
  beam.visible = false;
  return { update(dt, t, sc) { const night = !!sc.userData.night; beam.visible = night; if (night) beam.rotation.y = t * 0.6; lamp.material.emissiveIntensity = night ? 3 : 1.5; } };
}

// ---------- The Math Pier: boardwalk, pilings, lamps, a Ferris wheel, a carousel and snack stands ----------
function stripeCone(r, h, n, a, b) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const x = c.getContext('2d');
  for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? b : a; x.fillRect(i * 512 / n, 0, 512 / n + 1, 64); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.ConeGeometry(r, h, n * 2, 1, true), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.7 }));
}
function buildPier(scene, B, colliders) {
  const P = PIER, PL = P.plat, Y = P.y;
  const g = new THREE.Group(); scene.add(g);
  const add = (geo, m, x, y, z, ry = 0, rx = 0, rz = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); me.castShadow = true; me.receiveShadow = true; g.add(me); return me; };
  const deckM = pbrMat('weathered_plank_siding', 1, 1, { color: '#d8bf98', roughness: 0.85 });
  deckM.map.wrapS = deckM.map.wrapT = THREE.RepeatWrapping; deckM.normalMap.wrapS = deckM.normalMap.wrapT = THREE.RepeatWrapping;
  const wood = mat('#6d4c33', { roughness: 0.9 }), white = mat('#f4f1ea', { roughness: 0.6 }), red = mat('#d62d2d'), blue = mat('#1e6fd9'), yellow = mat('#f6c445');
  const bulb = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffd36b', emissiveIntensity: 1.2 });
  const steel = mat('#e9edf0', { metalness: 0.6, roughness: 0.35 });
  const deck = (x0, x1, z0, z1) => { // a plank deck that follows the beach ramp at its start
    const nx = Math.max(1, Math.ceil((x1 - x0) / 2)), pos = [], uv = [], idx = [];
    for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx; for (const z of [z0, z1]) { pos.push(x, (pierAt(x, (z0 + z1) / 2) ?? Y) + 0.04, z); uv.push(z / 2.6, x / 2.6); } if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    if (geo.attributes.normal.getY(0) < 0) { geo.setIndex(idx.map((_, k) => idx[k - (k % 3) + [0, 2, 1][k % 3]])); geo.computeVertexNormals(); }
    const m = new THREE.Mesh(geo, deckM); m.receiveShadow = true; g.add(m);
    add(new THREE.BoxGeometry(x1 - x0, 0.5, z1 - z0), wood, (x0 + x1) / 2, Y - 0.28, (z0 + z1) / 2).visible = x0 >= P.ramp - 1; // the deck's thickness (over water only)
  };
  deck(P.x0, P.ramp, P.z - P.half, P.z + P.half); deck(P.ramp, PL.x0, P.z - P.half, P.z + P.half); deck(PL.x0, PL.x1, PL.z0, PL.z1);
  // pilings into the sea
  const pile = new THREE.CylinderGeometry(0.32, 0.36, 9, 8);
  for (let x = P.ramp + 2; x <= PL.x1; x += 7) for (const z of (x < PL.x0 ? [P.z - P.half + 0.6, P.z + P.half - 0.6] : [PL.z0 + 0.6, (PL.z0 + PL.z1) / 2, PL.z1 - 0.6])) add(pile, wood, x, Y - 4.6, z);
  // white railings with posts, and lamp posts with glowing globes
  const rail = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(x1 - x0, z1 - z0);
    add(new THREE.BoxGeometry(0.12, 0.12, len), white, (x0 + x1) / 2, Y + 1.05, (z0 + z1) / 2, ang);
    add(new THREE.BoxGeometry(0.08, 0.08, len), white, (x0 + x1) / 2, Y + 0.6, (z0 + z1) / 2, ang);
    for (let k = 0; k <= len; k += 2) add(new THREE.BoxGeometry(0.14, 1.1, 0.14), white, x0 + (x1 - x0) * k / len, Y + 0.55, z0 + (z1 - z0) * k / len);
    const t = 0.6; colliders.push({ minX: Math.min(x0, x1) - t, maxX: Math.max(x0, x1) + t, minZ: Math.min(z0, z1) - t, maxZ: Math.max(z0, z1) + t });
  };
  for (const sz of [-1, 1]) rail(P.ramp, P.z + sz * P.half, PL.x0, P.z + sz * P.half);
  rail(PL.x0, PL.z0, PL.x0, P.z - P.half); rail(PL.x0, P.z + P.half, PL.x0, PL.z1);
  rail(PL.x0, PL.z0, PL.x1, PL.z0); rail(PL.x0, PL.z1, PL.x1, PL.z1); rail(PL.x1, PL.z0, PL.x1, PL.z1);
  for (let x = P.ramp + 4; x < PL.x0; x += 11) for (const sz of [-1, 1]) {
    const z = P.z + sz * (P.half - 0.5);
    add(new THREE.CylinderGeometry(0.1, 0.14, 4.2, 8), mat('#2a3138'), x, Y + 2.1, z);
    add(new THREE.SphereGeometry(0.38, 14, 10), bulb, x, Y + 4.45, z);
  }
  // the entrance arch: "MATH PIER" with a row of bulbs
  for (const sz of [-1, 1]) add(new THREE.BoxGeometry(0.7, 7, 0.7), white, P.ramp - 1, Y + 3.5, P.z + sz * (P.half + 0.5));
  add(new THREE.BoxGeometry(0.8, 1.8, 2 * P.half + 2), blue, P.ramp - 1, Y + 7.2, P.z);
  const sign = plaque('MATH PIER', '#1e6fd9', '#ffffff', 2 * P.half, 1.3, { border: '#f6c445' });
  sign.position.set(P.ramp - 1.45, Y + 7.2, P.z); sign.rotation.y = -Math.PI / 2; g.add(sign);
  for (let k = -P.half - 0.5; k <= P.half + 0.5; k += 1.1) add(new THREE.SphereGeometry(0.16, 8, 6), bulb, P.ramp - 1.5, Y + 8.2, P.z + k);
  colliders.push({ minX: P.ramp - 1.5, maxX: P.ramp - 0.5, minZ: P.z - P.half - 1, maxZ: P.z - P.half }, { minX: P.ramp - 1.5, maxX: P.ramp - 0.5, minZ: P.z + P.half, maxZ: P.z + P.half + 1 });
  // the Ferris wheel (turns slowly; the cars always hang level)
  const fw = { x: 280, z: 160, r: 13, hub: Y + 16 };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const lx = fw.x + sx * 2.2, lz = fw.z + sz * 7;
    const len = Math.hypot(fw.hub - Y, 7), leg = add(new THREE.CylinderGeometry(0.35, 0.45, len, 10), steel, (lx + fw.x + sx * 2.2) / 2, (Y + fw.hub) / 2, (lz + fw.z) / 2);
    leg.rotation.x = -sz * Math.atan2(7, fw.hub - Y);
  }
  colliders.push({ minX: fw.x - 3.5, maxX: fw.x + 3.5, minZ: fw.z - 8, maxZ: fw.z + 8 });
  add(new THREE.CylinderGeometry(0.7, 0.7, 5.2, 16).rotateZ(Math.PI / 2), steel, fw.x, fw.hub, fw.z);
  const wheel = new THREE.Group(); wheel.position.set(fw.x, fw.hub, fw.z); scene.add(wheel);
  const W = (geo, m, x, y, z, rx = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.x = rx; me.castShadow = true; wheel.add(me); return me; };
  for (const sx of [-1.6, 1.6]) {
    W(new THREE.TorusGeometry(fw.r, 0.22, 8, 64).rotateY(Math.PI / 2), steel, sx, 0, 0);
    W(new THREE.TorusGeometry(fw.r * 0.55, 0.14, 6, 40).rotateY(Math.PI / 2), steel, sx, 0, 0);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; W(new THREE.CylinderGeometry(0.08, 0.08, fw.r, 6), steel, sx, Math.sin(a) * fw.r / 2, Math.cos(a) * fw.r / 2, Math.PI / 2 - a); }
  }
  for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; W(new THREE.SphereGeometry(0.17, 8, 6), bulb, 0, Math.sin(a) * (fw.r + 0.3), Math.cos(a) * (fw.r + 0.3)); }
  const cars = [], cols = ['#e53935', '#1e88e5', '#fdd835', '#43a047', '#8e24aa', '#fb8c00'];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, c = new THREE.Group();
    const cm = mat(cols[i % cols.length], { roughness: 0.5 });
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.8, 1.4, 12), cm); cab.position.y = -1.2; cab.castShadow = true; c.add(cab);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.1, 0.6, 12), cm); roof.position.y = -0.2; c.add(roof);
    const hang = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 5), steel); hang.position.y = 0.2; c.add(hang);
    wheel.add(c); cars.push({ c, a });
  }
  // a carousel with a striped roof and bobbing seats
  const cr = { x: 263, z: 141 };
  const carousel = new THREE.Group(); carousel.position.set(cr.x, Y, cr.z); scene.add(carousel);
  const C = (geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; me.receiveShadow = true; carousel.add(me); return me; };
  C(new THREE.CylinderGeometry(6, 6.2, 0.6, 32), mat('#c9a46a'), 0, 0.3, 0);
  C(new THREE.CylinderGeometry(0.6, 0.6, 5, 16), mat('#f6c445', { metalness: 0.4, roughness: 0.3 }), 0, 3, 0);
  const roofC = stripeCone(6.6, 2.4, 12, '#d62d2d', '#ffffff'); roofC.position.y = 6.4; carousel.add(roofC);
  C(new THREE.CylinderGeometry(6.6, 6.6, 0.6, 32, 1, true), mat('#1e6fd9'), 0, 5.0, 0);
  const seats = [];
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2, x = Math.cos(a) * 4.3, z = Math.sin(a) * 4.3;
    C(new THREE.CylinderGeometry(0.05, 0.05, 4.4, 6), steel, x, 2.8, z);
    const seat = C(new THREE.BoxGeometry(0.5, 0.9, 1.4), mat(cols[i % cols.length]), x, 1.8, z); seat.rotation.y = -a;
    seats.push({ seat, ph: i * 0.9 });
  }
  colliders.push({ minX: cr.x - 6, maxX: cr.x + 6, minZ: cr.z - 6, maxZ: cr.z + 6 });
  // snack stands along the platform
  const stand = (x, z, label, col) => {
    add(new THREE.BoxGeometry(4.2, 2.4, 3), white, x, Y + 1.2, z);
    add(new THREE.BoxGeometry(3.6, 1.0, 0.1), mat('#2b2f36'), x, Y + 1.7, z + 1.52);
    const aw = stripeCone(3.4, 1.0, 8, col, '#ffffff'); aw.position.set(x, Y + 3.0, z); aw.rotation.y = Math.PI / 8; g.add(aw);
    const sg = plaque(label, col, '#ffffff', 3.6, 0.6); sg.position.set(x, Y + 2.65, z + 1.55); g.add(sg);
    colliders.push({ minX: x - 2.3, maxX: x + 2.3, minZ: z - 1.7, maxZ: z + 1.7 });
  };
  stand(259, 165.5, '🍦 ICE CREAM', '#ec407a'); stand(268, 165.5, '🍿 POPCORN', '#f9a825'); stand(286, 140, '🥧 PI SHOP', '#6d4c41');
  // a big "3.14" buoy and benches facing the sea
  for (const z of [136, 146]) { add(new THREE.BoxGeometry(0.6, 0.5, 2.4), mat('#8d6e4f'), 290, Y + 0.45, z); colliders.push({ minX: 289.4, maxX: 290.6, minZ: z - 1.3, maxZ: z + 1.3 }); }
  return {
    update(dt, t) {
      const a = t * 0.12;
      wheel.rotation.x = a;
      for (const k of cars) { k.c.position.set(0, Math.sin(k.a) * fw.r, Math.cos(k.a) * fw.r); k.c.rotation.x = -a; } // hang level
      carousel.rotation.y = t * 0.5;
      for (const s of seats) s.seat.position.y = 1.8 + Math.sin(t * 2.2 + s.ph) * 0.35;
    },
  };
}

// ---------- Coin pickups ----------
// A shiny gold coin: raised rim, a star on both faces, and a soft glow around it.
export function coinGeometry() {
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
export function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,225,120,0.75)'); gr.addColorStop(0.35, 'rgba(255,200,60,0.28)'); gr.addColorStop(1, 'rgba(255,190,40,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const coinMaterial = () => new THREE.MeshPhysicalMaterial({ color: '#ffc83a', metalness: 1, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.15, emissive: '#5a3a00', emissiveIntensity: 0.35, envMapIntensity: 1.4 });
export function buildPickups(scene, count = 30) {
  const coinGeo = coinGeometry();
  const coinMat = coinMaterial();
  const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const pickups = [];
  const rng = seeded(99);
  const spot = () => {
    for (;;) {
      let x, z;
      if (rng() < 0.3) { // up in the Heights
        const r = HROADS[Math.floor(rng() * HROADS.length)], sm = r.samples[Math.floor(rng() * r.samples.length)];
        const off = (rng() < 0.5 ? -1 : 1) * 2.4;
        x = sm.x - sm.tz * off; z = sm.z + sm.tx * off;
      } else {
        const along = (rng() * 2 - 1) * (WORLD_HALF - 4);
        const off = (rng() < 0.5 ? -1 : 1) * 3;
        if (rng() < 0.5) { x = Math.max(GRID_WEST + 4, along); z = GZ[Math.floor(rng() * GZ.length)] + off; } else { x = GX[Math.floor(rng() * GX.length)] + off; z = along; }
      }
      if (!STATIONS.some((s) => Math.hypot(x - s.pad.x, z - s.pad.z) < 12) && !inCampus(x, z, 2)) return [x, z];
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
  // Sky coins: arcs over every jump ramp, and rows floating over streets that you need to jump (J) for
  const sky = (x, z, y) => {
    const m = new THREE.Group();
    const spin = new THREE.Mesh(coinGeo, coinMat); spin.castShadow = true; m.add(spin);
    const glow = new THREE.Sprite(glowMat); glow.scale.setScalar(3.6); m.add(glow);
    m.position.set(x, y, z); scene.add(m);
    pickups.push({ mesh: m, spin, x, z, yAbs: y, respawnAt: 0, spot: () => [x, z] });
  };
  for (const r of RAMPS) {
    const [lx, lz] = [r.x0 + r.s * r.L, r.z0 + r.c * r.L], g0 = groundAt(lx, lz);
    const span = 8 + r.H * 7, n = r.mega ? 8 : 5;
    for (let k = 0; k < n; k++) { const d = 3 + k * (span / n); sky(lx + r.s * d, lz + r.c * d, g0 + r.H + 0.6 + r.H * 0.95 * Math.sin(Math.PI * (d + 2) / (span + 4))); }
  }
  const hops = [[0, -150], [60, -90], [120, -30], [-60, 30], [-60, 90], [60, 150], [120, 90], [-60, -90]];
  hops.forEach(([x, z], i) => {
    const alongX = i % 2 === 0; // over an east-west street or a north-south one
    for (let k = -1; k <= 1; k++) { const cx = alongX ? x + k * 4 : GX[Math.floor(i / 2) % GX.length], cz = alongX ? z : BZ[i % BZ.length] + k * 4; sky(cx, cz, heightAt(cx, cz) + 2.2); }
  });
  return pickups;
}
