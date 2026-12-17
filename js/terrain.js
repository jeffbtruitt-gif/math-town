// The shape of the island: the downtown street grid, the river, and the raised west side
// ("the Heights") with its own winding roads, cul-de-sacs and house lots.
// Everything here is pure math (no meshes), so cars, traffic and the world builder all agree.
import * as THREE from 'three';

export const ROAD_HALF = 7;
export const SIDEWALK = 3;
export const WORLD_HALF = 165;
// Downtown grid: north-south roads at x = GX, east-west roads at z = GZ.
export const GX = [-90, -30, 30, 90, 150];
export const GZ = [-150, -90, -30, 30, 90, 150];
// The school campus: four blocks (x -30..90, z 30..150 between road centerlines) joined into one big lot.
// The road x = 30 and the road z = 90 don't run through it.
export const CAMPUS = { x0: -30, x1: 90, z0: 30, z1: 150, cx: 30, cz: 90 };
export const inCampus = (x, z, m = 0) => x > CAMPUS.x0 + 7 - m && x < CAMPUS.x1 - 7 + m && z > CAMPUS.z0 + 7 - m && z < CAMPUS.z1 - 7 + m;
export const campusBlock = (cx, cz) => cx > CAMPUS.x0 && cx < CAMPUS.x1 && cz > CAMPUS.z0 && cz < CAMPUS.z1;
export const BX = [-60, 0, 60, 120];
export const BZ = [-120, -60, 0, 60, 120];
export const GRID_WEST = GX[0] - ROAD_HALF; // where the grid ends and the Heights begin

export const RIVER = { z: -60, bank: 12, bed: 7, depth: 2.6, water: -0.75, west: -112 };
export const BRIDGE = { z0: -78, z1: -42, h: 3.4, half: ROAD_HALF + 1.5 };
export const HILL = { x: 120, z: -120, half: 20 };
// The island; its west side reaches further out (x is squeezed by `west` when measuring).
// Islands out at sea, reached by boat. Flat on top (like town), sandy round the edge.
export const ISLES = [
  { id: 'pi', name: 'Pi Island', x: 400, z: 30, r: 52 },
  { id: 'frac', name: 'Fraction Isle', x: 330, z: -330, r: 50 },
  { id: 'mars', name: 'Red Rock Isle', x: 585, z: 330, r: 58 }, // the far island with the Mars rocket (Dec 14 2026)
];
export function isleY(x, z) {
  let y = -99;
  for (const I of ISLES) {
    const d = Math.hypot(x - I.x, z - I.z); if (d > I.r + 40) continue;
    const ang = Math.atan2(z - I.z, x - I.x), wob = 3 * Math.sin(ang * 4 + I.x) + 2 * Math.sin(ang * 9);
    y = Math.max(y, d < I.r - 14 + wob ? 0.0 : -0.25 * smooth(I.r - 14 + wob, I.r - 4 + wob, d) - 3.6 * smooth(I.r - 4 + wob, I.r + 26 + wob, d));
  }
  return y;
}
export function isleSand(x, z) {
  let s = 0;
  for (const I of ISLES) { const d = Math.hypot(x - I.x, z - I.z); if (d < I.r + 40) s = Math.max(s, smooth(I.r - 20, I.r - 10, d)); }
  return Math.max(s, mparkSand(x, z));
}
export function onIsle(x, z) { return ISLES.find((I) => Math.hypot(x - I.x, z - I.z) < I.r + 10) || null; }
export const ISLAND = { town: 180, beachEnd: 212, sea: 236, west: 0.7, peak: { x: 40, z: 330, r: 150, h: 70 } };
// The Heights: ground rises from x0 to x1, then stays up as a plateau.
export const HIGH = { h: 16, x0: -100, x1: -165 };
export const HROAD_HALF = 5;
export const HOME_LOT = { x: -195, z: 85 }; // the player's house sits up on the plateau

export const smooth = (e0, e1, v) => { const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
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
// The Moon: a crater world far out past the edge of the map (x = 20 km), reached by rocket.
// Its heights come from the crater model, baked into a 256 x 256 grid (centimetres).
export const MOON = { x: 20000, z: 0, size: 800, n: 256, x0: 15000 };
let MOON_H = null;
export const setMoonHeights = (h) => { MOON_H = h; };
export const isMoon = (x) => x > MOON.x0;
export function moonHeight(x, z) {
  if (!MOON_H) return 0;
  const N = MOON.n, fx = ((x - MOON.x) / MOON.size + 0.5) * (N - 1), fz = ((z - MOON.z) / MOON.size + 0.5) * (N - 1);
  const i = Math.max(0, Math.min(N - 2, Math.floor(fx))), k = Math.max(0, Math.min(N - 2, Math.floor(fz)));
  const u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - k));
  const h = (a, b) => MOON_H[b * N + a];
  return (h(i, k) * (1 - u) + h(i + 1, k) * u) * (1 - v) + (h(i, k + 1) * (1 - u) + h(i + 1, k + 1) * u) * v;
}

// The island was stretched south to make room for South City: everything south of z = -150 slid 175 m
// further out, so the shape is measured as if that band weren't there.
export const SOUTH = { z: -150, ext: 175 };
export const unstretchZ = (z) => (z < SOUTH.z ? Math.min(SOUTH.z, z + SOUTH.ext) : z);
// South City: the city-block model sits in the new land, north edge on the last downtown street.
export const CITY = { x0: -29, x1: 89, z0: -305, z1: -175, y: 0.04 }; // (the model is turned so its open side faces downtown)
export const onCityPlate = (x, z) => x >= CITY.x0 && x <= CITY.x1 && z >= CITY.z0 && z <= CITY.z1;
// New streets round it: the outer avenues run on south to Ocean Drive along the new beach.
export const OCEAN_Z = -332;
export const SROADS = [
  { axis: 'z', at: -90, a: OCEAN_Z - 7, b: -175 },
  { axis: 'z', at: 150, a: OCEAN_Z - 7, b: -175 },
  { axis: 'x', at: OCEAN_Z, a: -97, b: 157 },
  // links into South City's own streets (they line up with the model's street ends)
  { axis: 'z', at: -30, a: -206.5, b: -175, y: 0.075, link: true }, // -30 St bends into the city's south street
  { axis: 'z', at: 30, a: -198, b: -175, y: 0.075, link: true }, // 30th St runs straight in
  { axis: 'z', at: 17, a: OCEAN_Z + 6, b: -304, half: 4.5, link: true }, // city to Ocean Drive
  { axis: 'x', at: -217.5, a: 88, b: 144, half: 4.5, link: true }, // two side streets out to the east avenue
  { axis: 'x', at: -287.5, a: 88, b: 144, half: 4.5, link: true },
];
// 90th St used to run on past the last downtown street into a dead end; it now stops there.
export const CLOSED_STUB = { x: 90, z: -150 - ROAD_HALF };
export const onSouthRoad = (x, z, m = 0) => SROADS.some((r) => r.axis === 'z'
  ? Math.abs(x - r.at) <= (r.half || ROAD_HALF) + m && z >= r.a && z <= r.b
  : Math.abs(z - r.at) <= (r.half || ROAD_HALF) + m && x >= r.a && x <= r.b);
const roundedD = (x, z) => { const p = 6; return Math.pow(Math.pow(Math.abs(x), p) + Math.pow(Math.abs(z), p), 1 / p); };
// Distance from the island's middle in its own rounded-square shape.
export const islandD = (x, z) => roundedD(x < 0 ? x * ISLAND.west : x, unstretchZ(z));
// The point at "distance" rr in direction a (inverse of islandD).
export function islandPoint(a, rr) {
  const c = Math.cos(a), s = Math.sin(a);
  const k = rr / Math.pow(Math.pow(Math.abs(c), 6) + Math.pow(Math.abs(s), 6), 1 / 6);
  let x = c * k, z = s * k;
  if (x < 0) x /= ISLAND.west;
  if (z < SOUTH.z) z -= SOUTH.ext;
  return [x, z];
}

// ---------- Monster Truck Park (Dec 15 2026): new land east of town, reached by a causeway off the z = -150 road ----------
// A dirt BMX-style course inside a fence: kickers of different sizes, a tabletop, a big double, a whoops section
// (a row of bumps) and a dirt hill in the middle. The gate needs a monster truck or an SUV and two right answers.
export const MPARK = {
  x: 320, z: -125, half: 66,                     // the new land (a rounded square)
  fx0: 268, fx1: 372, fz0: -178, fz1: -72,       // the fence
  gateZ: -150, gateHalf: 7,                       // the gate, in the west fence
  road: { z: -150, x0: 166, x1: 268, half: 7 },  // the causeway road from the east end of the z = -150 street
};
const proundD = (x, z) => { const p = 6; return Math.pow(Math.pow(Math.abs(x), p) + Math.pow(Math.abs(z), p), 1 / p); };
// Height of the park's land and the causeway (-99 far away): flat ground, a sandy rim, then down into the sea.
export function mparkLandY(x, z) {
  if (x < 150 || x > 420 || z < -230 || z > -20) return -99;
  const P = MPARK, d = proundD(x - P.x, z - P.z);
  let y = d < P.half - 10 ? 0 : -0.25 * smooth(P.half - 10, P.half, d) - 3.6 * smooth(P.half, P.half + 28, d);
  if (x > 160 && x < P.x) { const dz = Math.abs(z - P.road.z); y = Math.max(y, dz < 10 ? 0 : -0.25 * smooth(10, 14, dz) - 3.6 * smooth(14, 32, dz)); }
  return y;
}
export function mparkSand(x, z) {
  if (x < 150 || x > 420 || z < -230 || z > -20) return 0;
  const P = MPARK, d = proundD(x - P.x, z - P.z);
  let s = smooth(P.half - 16, P.half - 8, d); // a sandy rim round the new land
  if (x > 160 && x < P.x - P.half + 12 && Math.abs(z - P.road.z) < 16) s = 1; // the causeway is a sand spit
  return s;
}
export const onCauseway = (x, z) => x >= MPARK.road.x0 && x <= MPARK.road.x1 && Math.abs(z - MPARK.road.z) <= MPARK.road.half;
export const inMpark = (x, z, m = 0) => x > MPARK.fx0 - m && x < MPARK.fx1 + m && z > MPARK.fz0 - m && z < MPARK.fz1 + m;
// The course features. a = the heading you ride over it (0 = +z, PI/2 = +x).
const feat = (kind, x0, z0, a, o) => { const f = { kind, x0, z0, a, s: Math.sin(a), c: Math.cos(a), ...o }; f.len = kind === 'table' ? f.L + f.T + f.D : kind === 'whoops' ? f.len : f.L + f.back; return f; };
export const MP_FEATURES = [
  // north straight, riding east: two small kickers, a medium one, then a tabletop
  feat('kick', 283, -86, Math.PI / 2, { L: 5, H: 1.1, back: 1.6, w: 9, size: 'small' }),
  feat('kick', 298, -86, Math.PI / 2, { L: 5.5, H: 1.4, back: 1.8, w: 9, size: 'small' }),
  feat('kick', 314, -86, Math.PI / 2, { L: 8, H: 2.4, back: 2.4, w: 10, size: 'medium' }),
  feat('table', 334, -86, Math.PI / 2, { L: 7, H: 2.2, T: 7, D: 7, w: 10, size: 'tabletop' }),
  // east straight, riding south: the BIG jump and its landing hill, then a medium kicker
  feat('kick', 358, -96, Math.PI, { L: 13, H: 4.6, back: 2.8, w: 12, size: 'big' }),
  feat('table', 358, -128, Math.PI, { L: 3, H: 2.6, T: 2, D: 12, w: 13, size: 'landing' }),
  feat('kick', 358, -150, Math.PI, { L: 7, H: 2.2, back: 2.2, w: 10, size: 'medium' }),
  // south straight, riding west: the whoops (a row of bumps)
  feat('whoops', 350, -166, -Math.PI / 2, { len: 58, wave: 5.2, H: 0.8, w: 13, size: 'bumps' }),
  // west straight, riding north: a medium kicker and a small one
  feat('kick', 281, -140, 0, { L: 7, H: 2.0, back: 2.2, w: 10, size: 'medium' }),
  feat('kick', 281, -118, 0, { L: 5, H: 1.2, back: 1.6, w: 9, size: 'small' }),
];
// The up-slope of a dirt jump's face, like rampAt for the town's ramps: driving up it gives the car upward speed,
// and it keeps that speed off the lip, so it gets air at ordinary speeds (a plain hill only launches you when fast).
export function mparkLip(x, z) {
  if (!inMpark(x, z)) return null;
  for (const f of MP_FEATURES) {
    if (f.kind === 'whoops' || f.size === 'landing') continue;
    const u = (x - f.x0) * f.s + (z - f.z0) * f.c, v = (x - f.x0) * f.c - (z - f.z0) * f.s;
    const lip = f.kind === 'table' ? 1.2 : 0; // a tabletop's flat top: keep the face's upward speed across the lip so it still launches
    if (u <= 0.3 || u >= f.L + lip || Math.abs(v) > f.w / 2 - 0.5) continue;
    const dh = u >= f.L ? 0 : f.H * 1.6 * Math.pow(u / f.L, 0.6) / f.L;
    return { gx: dh * f.s, gz: dh * f.c, ramp: f };
  }
  return null;
}
export const MP_HILL = { x: 320, z: -126, r: 15, h: 5.5 };
// Height of the course's dirt above the flat ground (0 outside the fence).
export function mparkY(x, z) {
  if (!inMpark(x, z)) return 0;
  const P = MPARK;
  let h = 0;
  for (const f of MP_FEATURES) {
    const u = (x - f.x0) * f.s + (z - f.z0) * f.c, v = (x - f.x0) * f.c - (z - f.z0) * f.s;
    if (u <= 0 || u >= f.len || Math.abs(v) > f.w / 2 + 2) continue;
    let y;
    if (f.kind === 'kick') y = u < f.L ? f.H * Math.pow(u / f.L, 1.6) : f.H * (1 - (u - f.L) / f.back);
    else if (f.kind === 'table') y = u < f.L ? (f.size === 'landing' ? f.H * smooth(0, f.L, u) : f.H * Math.pow(u / f.L, 1.6)) : u < f.L + f.T ? f.H : f.H * (1 - smooth(f.L + f.T, f.len, u));
    else y = f.H * (0.5 - 0.5 * Math.cos((2 * Math.PI * u) / f.wave)) * smooth(0, 2, u) * smooth(f.len, f.len - 2, u);
    y *= smooth(f.w / 2 + 2, f.w / 2 - 0.5, Math.abs(v)); // rounded dirt shoulders
    h = Math.max(h, y);
  }
  const hd = Math.hypot(x - MP_HILL.x, z - MP_HILL.z);
  if (hd < MP_HILL.r) h = Math.max(h, MP_HILL.h * (0.5 + 0.5 * Math.cos(Math.PI * hd / MP_HILL.r)));
  // gentle rollers so the dirt isn't table-flat, fading out at the fence
  h += 0.12 * (Math.sin(x * 0.31) * Math.sin(z * 0.27) + 1) * smooth(P.fx0, P.fx0 + 4, x) * smooth(P.fx1, P.fx1 - 4, x) * smooth(P.fz0, P.fz0 + 4, z) * smooth(P.fz1, P.fz1 - 4, z);
  return h;
}

// Natural ground before roads and lots are levelled into it.
export function baseY(x, z) {
  const dz = Math.abs(z - RIVER.z);
  const river = (dz < RIVER.bed ? -RIVER.depth : dz < RIVER.bank ? -RIVER.depth * (1 - smooth(RIVER.bed, RIVER.bank, dz)) : 0)
    * smooth(RIVER.west - 10, RIVER.west + 2, x); // the river starts in a pond at the foot of the Heights
  const d = islandD(x, z);
  const ang = Math.atan2(unstretchZ(z), x);
  const wobble = 6 * Math.sin(ang * 5) + 4 * Math.sin(ang * 11 + 1);
  const beach = -3.2 * smooth(ISLAND.beachEnd + wobble, ISLAND.sea + 14 + wobble, d) - 0.25 * smooth(ISLAND.town, ISLAND.beachEnd, d);
  const pk = ISLAND.peak, pd = Math.hypot(x - pk.x, z - pk.z);
  const peak = pk.h * Math.exp(-(pd * pd) / (2 * (pk.r * 0.42) ** 2)) * smooth(150, 230, z) * (1 + 0.08 * Math.sin(x * 0.05) * Math.cos(z * 0.04));
  const far = -6 * smooth(420, 560, Math.hypot(x, unstretchZ(z)));
  const high = HIGH.h * smooth(HIGH.x0, HIGH.x1, x) * (1 - smooth(ISLAND.town - 14, ISLAND.town + 6, d))
    + 1.2 * smooth(HIGH.x0 - 20, HIGH.x1, x) * Math.sin(x * 0.045) * Math.cos(z * 0.05); // gentle rolling on top
  const main = river * smooth(ISLAND.beachEnd + 30, ISLAND.beachEnd, d) + Math.max(beach + far, peak > 1 ? peak - 0.5 : beach + far) + high;
  if (d > ISLAND.town - 4) { const mp = mparkLandY(x, z); if (mp > main) return Math.max(mp, d > ISLAND.beachEnd ? isleY(x, z) : -99); }
  return d > ISLAND.beachEnd ? Math.max(main, isleY(x, z)) : main;
}

// ---------- Roads of the Heights ----------
// Control points; a smooth curve is drawn through them. `ends` says which ends meet another road.
const LOOP = { x: -210, z: -15, rx: 30, rz: 60 };
const loopPts = []; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; loopPts.push([LOOP.x + LOOP.rx * Math.cos(a), LOOP.z + LOOP.rz * Math.sin(a)]); }
export const HROADS = [
  { name: 'Hillside Drive', pts: [[-97, 90], [-118, 92], [-140, 102], [-160, 113], [-185, 115], [-210, 115], [-228, 105], [-236, 80], [-233, 55], [-229.8, 30]] },
  { name: 'Ridge Road', pts: [[-97, -30], [-120, -32], [-142, -24], [-160, -14], [-180, -15]] },
  { name: 'Cliffside Road', pts: [[-97, -90], [-122, -95], [-148, -100], [-172, -98], [-192, -88], [-200, -71.6]] },
  { name: 'Palm Loop', pts: loopPts, closed: true },
  { name: 'Bayview Court', pts: [[-150.5, -19.5], [-152, -40], [-150, -58]], bulb: true },
  { name: 'Sunset Court', pts: [[-160, -99.5], [-163, -120], [-168, -138]], bulb: true },
  // a gravel trail from the north end of 30th Street into the pine forest on the mountain
  { name: 'Pine Ridge Trail', pts: [[30, 174], [30, 192], [70, 210], [115, 222], [140, 238], [152, 258]], bulb: true, trail: true },
];
// The pine forest covers the foot of the northern mountain.
export const FOREST = { x0: -110, x1: 215, z0: 186, z1: 340 };
// A lake in the forest, next to the trail's clearing.
export const LAKE = { x: 180, z: 250, r: 24 };
export const forestAt = (x, z, y) => smooth(FOREST.z0 - 4, FOREST.z0 + 12, z) * smooth(0.2, 1.4, y) * smooth(FOREST.x0, FOREST.x0 + 25, x) * smooth(FOREST.x1, FOREST.x1 - 25, x);
export const JUNCTIONS = [[30, 174], [-97, 90], [-97, -30], [-97, -90], [-229.8, 30], [-180, -15], [-200, -71.6], [-150.5, -19.5], [-160, -99.5]];
export const BULB_R = 11;

for (const r of HROADS) {
  const curve = new THREE.CatmullRomCurve3(r.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), !!r.closed, 'centripetal');
  const n = Math.max(8, Math.round(curve.getLength() / 2));
  r.samples = curve.getSpacedPoints(n).map((v) => ({ x: v.x, z: v.z }));
  if (r.closed) r.samples.pop();
  const S = r.samples, N = S.length;
  let dist = 0;
  for (let i = 0; i < N; i++) {
    const a = S[r.closed ? (i - 1 + N) % N : Math.max(0, i - 1)], b = S[r.closed ? (i + 1) % N : Math.min(N - 1, i + 1)];
    const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1;
    S[i].tx = tx / l; S[i].tz = tz / l;
    if (i > 0) dist += Math.hypot(S[i].x - S[i - 1].x, S[i].z - S[i - 1].z);
    S[i].d = dist;
    S[i].y0 = baseY(S[i].x, S[i].z);
  }
  // smooth the road's rise and fall so it climbs evenly
  for (let i = 0; i < N; i++) {
    let sum = 0, c = 0;
    for (let k = -6; k <= 6; k++) { const j = r.closed ? (i + k + N) % N : i + k; if (j < 0 || j >= N) continue; sum += S[j].y0; c++; }
    S[i].y = sum / c;
  }
  // where the road meets the downtown grid it must be at street level
  if (r.trail) for (let i = 0; i < N; i++) S[i].y *= smooth(WORLD_HALF + 10, WORLD_HALF + 30, S[i].z);
  else if (!r.closed && S[0].x > GRID_WEST - 1) for (let i = 0; i < N; i++) S[i].y *= smooth(GRID_WEST - 3, GRID_WEST - 30, S[i].x);
  r.length = dist;
}

// ---------- Spatial lookup ----------
const CELL = 8;
const ck = (i, j) => (i + 4096) * 8192 + (j + 4096);
function makeHash() { return new Map(); }
function hashAdd(map, item, x, z, reach) {
  const i0 = Math.floor((x - reach) / CELL), i1 = Math.floor((x + reach) / CELL);
  const j0 = Math.floor((z - reach) / CELL), j1 = Math.floor((z + reach) / CELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = ck(i, j); if (!map.has(k)) map.set(k, []); map.get(k).push(item); }
}
const cellOf = (map, x, z) => map.get(ck(Math.floor(x / CELL), Math.floor(z / CELL)));

// Road centerline points, for "how far am I from a road of the Heights?"
const ROADHASH = makeHash();
HROADS.forEach((r, ri) => r.samples.forEach((s) => hashAdd(ROADHASH, { ...s, ri }, s.x, s.z, 16)));
// Nearest road point within 16 m, or null.
export function nearestRoad(x, z) {
  const list = cellOf(ROADHASH, x, z); if (!list) return null;
  let best = null, bd = 1e9;
  for (const s of list) { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; best = s; } }
  return best && { s: best, d: Math.sqrt(bd) };
}
export function highRoadDist(x, z) { const n = nearestRoad(x, z); let d = n ? n.d : 99; for (const r of HROADS) if (r.bulb) { const e = r.samples[r.samples.length - 1]; d = Math.min(d, Math.hypot(x - e.x, z - e.z) - (BULB_R - HROAD_HALF)); } return d; }

// ---------- House lots on the Heights ----------
export const LOTS = [];
const inHomeLot = (x, z, m = 0) => Math.abs(x - HOME_LOT.x) < 22 + m && Math.abs(z - HOME_LOT.z) < 20 + m;
{
  for (const r of HROADS) {
    const S = r.samples;
    for (let i = 5; i < S.length - 4; i += 11) {
      for (const side of [1, -1]) {
        const s = S[i];
        const nx = -s.tz * side, nz = s.tx * side;
        const x = s.x + nx * 16, z = s.z + nz * 16;
        if (x > GRID_WEST - 14 || islandD(x, z) > ISLAND.town - 16) continue;
        if (Math.abs(z - RIVER.z) < RIVER.bank + 8 && x > RIVER.west - 18) continue;
        if (highRoadDist(x, z) < 13.5 || inHomeLot(x, z, 9)) continue;
        if (LOTS.some((l) => Math.hypot(l.x - x, l.z - z) < 20)) continue;
        LOTS.push({ x, z, ry: Math.atan2(s.x - x, s.z - z), y: baseY(x, z) });
      }
    }
  }
}

// ---------- Levelling: roads, cul-de-sacs, house lots and the home lot are flat pads ----------
const FLAT = makeHash();
const flat = (x, z, r, fade, y) => hashAdd(FLAT, { x, z, r, fade, y }, x, z, r + fade);
for (const r of HROADS) {
  for (const s of r.samples) flat(s.x, s.z, HROAD_HALF + 1.5, 9, s.y);
  if (r.bulb) { const e = r.samples[r.samples.length - 1]; flat(e.x, e.z, BULB_R + 1, 8, e.y); }
}
for (const l of LOTS) flat(l.x, l.z, 8, 8, l.y);
export const HOME_Y = baseY(HOME_LOT.x, HOME_LOT.z);
// level a wide shelf round the lake, then dig the basin in terrainY
LAKE.y = Math.max(1.5, baseY(LAKE.x, LAKE.z));
for (let a = 0; a < 24; a++) for (const rr of [0, 10, 20, 30]) {
  if (rr === 0 && a) continue;
  flat(LAKE.x + Math.cos(a / 24 * 6.283) * rr, LAKE.z + Math.sin(a / 24 * 6.283) * rr, 7, 12, LAKE.y + 0.6);
}
LAKE.water = LAKE.y + 0.1;
export const inLake = (x, z) => Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r - 3.5;
for (let x = -20; x <= 20; x += 5) for (let z = -18; z <= 30; z += 6) flat(HOME_LOT.x + x, HOME_LOT.z + z, 4, 10, HOME_Y);

export function terrainY(x, z) {
  if (x > MOON.x0) return moonHeight(x, z);
  const base = baseY(x, z);
  const north = z > WORLD_HALF + 8;
  if (x > GRID_WEST && !north) return base;
  const list = cellOf(FLAT, x, z); if (!list) return base;
  let num = 0, den = 0, wmax = 0;
  for (const f of list) {
    const d = Math.hypot(x - f.x, z - f.z);
    if (d >= f.r + f.fade) continue;
    const w = d <= f.r ? 1 : 1 - smooth(f.r, f.r + f.fade, d);
    num += w * f.y; den += w; if (w > wmax) wmax = w;
  }
  if (!den) return base;
  const y = base + (num / den - base) * wmax;
  if (north) {
    const ld = Math.hypot(x - LAKE.x, z - LAKE.z);
    return ld < LAKE.r ? y - 2.4 * smooth(LAKE.r, LAKE.r - 9, ld) : y;
  }
  return y + (base - y) * smooth(GRID_WEST - 12, GRID_WEST - 4, x); // meet the grid streets exactly
}

// Ground height where cars drive.
// ---------- Jumps: wooden kicker ramps at the dead ends and on the grass strips ----------
// x0,z0 = where the ramp starts, a = the heading you drive up it (0 = +z), L = run up to the lip,
// H = lip height, back = the short slope down behind it, w = width.
const kick = (x0, z0, a, o = {}) => ({ x0, z0, a, L: 10, H: 2.4, back: 2.6, w: 6.5, ...o });
export const RAMPS = [
  kick(-30, -169 - SOUTH.ext, Math.PI), kick(30, -169 - SOUTH.ext, Math.PI, { H: 2.8, L: 11 }), kick(90, -169 - SOUTH.ext, Math.PI), // off Ocean Drive onto the sand
  kick(169, -30, Math.PI / 2), kick(169, 30, Math.PI / 2, { H: 2.8, L: 11 }), kick(169, 90, Math.PI / 2),
  kick(168, -136, 0, { w: 7 }), kick(168, 136, Math.PI, { w: 7 }), // along the east strip
  kick(60, -82, 0, { L: 11, H: 3.2, w: 7, river: true }), kick(-60, -38, Math.PI, { L: 11, H: 3.2, w: 7, river: true }), // jump the river!
  kick(197, -112, 0, { L: 20, H: 6.5, w: 10, back: 4, mega: true, clear: 75, runway: 55, river: true }), // the MEGA ramp on the east beach
  kick(428, 0, 0, { w: 6.5 }), kick(372, 55, Math.PI, { w: 6.5, H: 2.8, L: 11 }), // Pi Island
  kick(358, -355, 0, { w: 6.5, H: 2.8, L: 11 }), kick(302, -305, Math.PI, { w: 6.5 }), // Fraction Isle
  kick(-20, -168, Math.PI / 2, { w: 7 }), kick(80, -168, -Math.PI / 2, { w: 7 }), // along the south strip
];
for (const r of RAMPS) { r.s = Math.sin(r.a); r.c = Math.cos(r.a); r.len = r.L + r.back; r.cx = r.x0 + r.s * r.len / 2; r.cz = r.z0 + r.c * r.len / 2; r.rad = Math.hypot(r.len / 2, r.w / 2) + 0.5; }
// A paved run-up in front of a ramp (so you can get up to speed on the sand)
export function onRunway(x, z) {
  for (const r of RAMPS) {
    if (!r.runway) continue;
    const u = (x - r.x0) * r.s + (z - r.z0) * r.c, v = (x - r.x0) * r.c - (z - r.z0) * r.s;
    if (u > -r.runway && u <= 0.5 && Math.abs(v) < r.w / 2 + 0.5) return true;
  }
  return false;
}
// Keep trees and props off a ramp, its run-up and where you land.
export function inRampLane(x, z) {
  for (const r of RAMPS) {
    const u = (x - r.x0) * r.s + (z - r.z0) * r.c, v = (x - r.x0) * r.c - (z - r.z0) * r.s;
    if (u > -10 - (r.runway || 0) && u < r.len + (r.clear || 30) && Math.abs(v) < r.w / 2 + 3) return true;
  }
  return false;
}
const RAMP_P = 1.45; // a curved kicker: steeper at the lip, so it throws you upward
// Height of the ramp surface above the ground, plus its slope along x and z (0 when off every ramp).
export function rampAt(x, z) {
  for (const r of RAMPS) {
    const dx = x - r.cx, dz = z - r.cz; if (dx * dx + dz * dz > r.rad * r.rad) continue;
    const u = (x - r.x0) * r.s + (z - r.z0) * r.c, v = (x - r.x0) * r.c - (z - r.z0) * r.s;
    if (u <= 0 || u >= r.len || Math.abs(v) > r.w / 2) continue;
    let h, dh;
    if (u < r.L) { const t = u / r.L; h = r.H * Math.pow(t, RAMP_P); dh = r.H * RAMP_P * Math.pow(t, RAMP_P - 1) / r.L; }
    else { h = r.H * (1 - (u - r.L) / r.back); dh = -r.H / r.back; }
    return { h, gx: dh * r.s, gz: dh * r.c, ramp: r };
  }
  return null;
}
export function heightAt(x, z) {
  const r = rampAt(x, z);
  return groundAt(x, z) + (r ? r.h : 0);
}
// ---------- The Math Pier: a boardwalk off the east beach with a fun fair at the end ----------
export const PIER = { z: 150, half: 7, x0: 190, ramp: 206, x1: 250, y: 2.0, plat: { x0: 250, x1: 292, z0: 130, z1: 170 } };
export function pierAt(x, z) {
  const P = PIER, p = P.plat;
  const onDeck = (Math.abs(z - P.z) <= P.half && x >= P.x0 && x <= P.x1 + 1) || (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1);
  if (!onDeck) return null;
  if (x < P.ramp) { const g = Math.max(0, terrainY(x, z)); return Math.max(g, g + (P.y - g) * ((x - P.x0) / (P.ramp - P.x0))); }
  return P.y;
}
// Driving into the sea: cars can wade out over the sand until the water is about 2.5 m deep (about 20 m from
// the shore on most beaches), slower and slower the deeper it gets. Past that is deep water.
export const WADE_FLOOR = RIVER.water - 2.5;
export const waterDepth = (x, z) => Math.max(0, RIVER.water - terrainY(x, z));
export const deepSea = (x, z) => Math.max(Math.abs(x), Math.abs(z)) > ISLAND.town && terrainY(x, z) < WADE_FLOOR && !(x > PIER.x0 && pierAt(x, z) !== null);
// The nearest spot to (cx, cz) where a whole circle of sea (radius R) is open deep water: no land, beach, causeway or
// pier in it. Swimming things (dolphins) use it, so if new land is ever added on top of them they move out of its way.
export function openSea(cx, cz, R, taken = []) {
  const clear = (x, z) => {
    if (taken.some((q) => Math.hypot(q.x - x, q.z - z) < q.R + R)) return false;
    for (let r = R; r > 0; r -= 4) for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2; if (!deepSea(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false; }
    return deepSea(x, z);
  };
  for (let d = 0; d < 400; d += 6) for (let i = 0, n = d ? Math.ceil(d / 2) : 1; i < n; i++) { const a = i / n * Math.PI * 2, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (clear(x, z)) return { x, z, R }; }
  return null;
}
export const wading = (x, z) => Math.max(Math.abs(x), Math.abs(z)) > ISLAND.town && terrainY(x, z) < RIVER.water - 0.05 && !(x > PIER.x0 && pierAt(x, z) !== null); // (not up on the pier's deck)
// On the beach the cars used to ride on a flat y = 0 even where the sand dips below it; near the water they
// now follow the sand down, so they roll into the shallows instead of hovering over them.
// (In deeper water they stop sinking at 1 m under the surface, so the car never vanishes.)
const beachGround = (g) => (g >= -0.2 ? Math.max(0, g) : Math.max(RIVER.water - 1, g * Math.min(1, (-0.2 - g) / 0.55)));
export function groundAt(x, z) {
  if (x > MOON.x0) return moonHeight(x, z);
  if (x > PIER.x0) { const py = pierAt(x, z); if (py !== null) return py; }
  if (x > MPARK.fx0 && inMpark(x, z)) return mparkY(x, z); // the monster truck course's dirt
  if (z > BRIDGE.z0 && z < BRIDGE.z1) for (const l of GX) if (Math.abs(x - l) <= BRIDGE.half + 1) return hump(z);
  if (x < GRID_WEST) return beachGround(terrainY(x, z));
  if (islandD(x, z) > ISLAND.town - 2 && Math.abs(z - RIVER.z) > RIVER.bank) return beachGround(terrainY(x, z));
  return hillAt(x, z);
}

// ---------- A sightseeing route for traffic: up Ridge Road, round Palm Loop, down Hillside Drive ----------
function lanePath(points, lane) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    out.push([points[i][0] - (dz / l) * lane, points[i][1] + (dx / l) * lane]);
  }
  return out;
}
export const TOUR = (() => {
  const ridge = HROADS[1].samples.map((s) => [s.x, s.z]);
  const loop = HROADS[3].samples;
  const iEast = 0; // loop starts at its east point (-180, -15)
  let iWest = 0, bd = 1e9; loop.forEach((s, i) => { const d = Math.hypot(s.x + 229.8, s.z - 30); if (d < bd) { bd = d; iWest = i; } });
  const arc = loop.slice(iEast, iWest + 1).map((s) => [s.x, s.z]);
  const hill = HROADS[0].samples.map((s) => [s.x, s.z]).reverse();
  const grid = []; for (let z = 90; z >= -30; z -= 3) grid.push([GX[0], z]);
  const pts = [...ridge, ...arc.slice(1), ...hill.slice(1), [GX[0], 90], ...grid.slice(1)];
  // thin out to ~3 m spacing
  const thin = [pts[0]];
  for (const p of pts) { const q = thin[thin.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= 3) thin.push(p); }
  return lanePath(thin, 2.5);
})();
