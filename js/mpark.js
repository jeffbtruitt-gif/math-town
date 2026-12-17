// MONSTER TRUCK PARK: the land and the race circuit (Dec 16 2026, about 10 times the first version).
// Pure math, no meshes: the cars, the dirt mesh, the map and the props all read the same numbers from here.
// The circuit is one closed winding loop, left and right turns, ridden from the start arch by the gate all the way
// round and back. Positions along it are given by s (steps along the middle line) and v (steps to the side).
const smooth = (e0, e1, v) => { const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

export const MPARK = {
  x: 320,                                        // (the causeway's sand spit runs up to here)
  // the fenced land: a west part by the gate and a big east part, joined into one
  rects: [{ x0: 268, x1: 450, z0: -230, z1: -74 }, { x0: 438, x1: 650, z0: -398, z1: -74 }],
  fx0: 268, fx1: 650, fz0: -398, fz1: -74,       // everything inside these
  gateZ: -150, gateHalf: 7,                       // the gate, in the west fence
  road: { z: -150, x0: 166, x1: 268, half: 7 },  // the causeway road from the east end of the z = -150 street
  W: 8.5,                                         // half the width of the dirt track
  berm: 4,                                        // a dirt bank along both sides
};
export const inMpark = (x, z, m = 0) => x > MPARK.fx0 - m && x < MPARK.fx1 + m && z > MPARK.fz0 - m && z < MPARK.fz1 + m
  && MPARK.rects.some((r) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m);
// how far outside the fence (0 inside)
function outside(x, z) {
  let d = 1e9;
  for (const r of MPARK.rects) d = Math.min(d, Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1)));
  return d;
}
const faraway = (x, z) => x < 150 || x > 704 || z < -452 || z > -20;
// Height of the park's land and the causeway (-99 far away): flat ground, a sandy rim, then down into the sea.
export function mparkLandY(x, z) {
  if (faraway(x, z)) return -99;
  const P = MPARK, d = outside(x, z);
  let y = d < 9 ? 0 : -0.25 * smooth(9, 18, d) - 3.8 * smooth(18, 45, d);
  if (x > 160 && x < P.x) { const dz = Math.abs(z - P.road.z); y = Math.max(y, dz < 10 ? 0 : -0.25 * smooth(10, 14, dz) - 3.6 * smooth(14, 32, dz)); }
  return y;
}
export function mparkSand(x, z) {
  if (faraway(x, z)) return 0;
  let s = smooth(2, 9, outside(x, z)); // a sandy rim round the land
  if (x > 160 && x < 266 && Math.abs(z - MPARK.road.z) < 16) s = 1; // the causeway is a sand spit
  return s;
}
export const onCauseway = (x, z) => x >= MPARK.road.x0 && x <= MPARK.road.x1 && Math.abs(z - MPARK.road.z) <= MPARK.road.half;

// ---------- the middle line of the track ----------
const CTRL = [
  [303, -182], [303, -150], [303, -118], [318, -96], [345, -92], [370, -104], [388, -128], [412, -142], [438, -132], [452, -108],
  [476, -93], [510, -92], [545, -97], [580, -93], [612, -95], [630, -116], [628, -144], [604, -158], [572, -157], [540, -152],
  [512, -162], [500, -188], [514, -212], [545, -216], [580, -208], [612, -212], [630, -236], [624, -264], [596, -276], [566, -270],
  [538, -276], [530, -302], [548, -324], [580, -326], [610, -330], [626, -352], [612, -376], [580, -380], [545, -376], [508, -380],
  [474, -376], [458, -352], [468, -324], [484, -298], [482, -268], [462, -240], [458, -212], [440, -188], [412, -184], [388, -196],
  [362, -211], [328, -211], [308, -202],
];
export const TRACK = (() => {
  const n = CTRL.length, raw = [];
  for (let i = 0; i < n; i++) { // a smooth curve through the points (uniform cubic B-spline: no kinks at all)
    const P = [-1, 0, 1, 2].map((k) => CTRL[(i + k + n) % n]);
    for (let j = 0; j < 24; j++) {
      const t = j / 24, b = [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6];
      raw.push([0, 1].map((c) => b.reduce((a, w, k) => a + w * P[k][c], 0)));
    }
  }
  // even spacing, about 1 step apart
  let L = 0; const at = [0]; for (let i = 0; i < raw.length; i++) { const a = raw[i], b = raw[(i + 1) % raw.length]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); at.push(L); }
  const N = Math.round(L), step = L / N, pts = []; let j = 0;
  for (let i = 0; i < N; i++) { const s = i * step; while (at[j + 1] < s) j++; const u = (s - at[j]) / (at[j + 1] - at[j]), a = raw[j], b = raw[(j + 1) % raw.length]; pts.push({ s, x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u }); }
  for (let i = 0; i < N; i++) { const a = pts[(i + N - 1) % N], b = pts[(i + 1) % N], l = Math.hypot(b.x - a.x, b.z - a.z); pts[i].tx = (b.x - a.x) / l; pts[i].tz = (b.z - a.z) / l; }
  for (let i = 0; i < N; i++) { const a = pts[(i + N - 4) % N], b = pts[(i + 4) % N]; pts[i].k = Math.asin(Math.max(-1, Math.min(1, a.tz * b.tx - a.tx * b.tz))) / (8 * step); } // how hard it bends: + = heading grows (a left turn)
  return { pts, N, L, step };
})();
const CELL = 8, cells = new Map();
TRACK.pts.forEach((p, i) => { // every square near the track knows which points are close to it
  const R = MPARK.W + MPARK.berm + 2;
  for (let a = Math.floor((p.x - R) / CELL); a <= Math.floor((p.x + R) / CELL); a++) for (let b = Math.floor((p.z - R) / CELL); b <= Math.floor((p.z + R) / CELL); b++) {
    const k = a * 4096 + b; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i);
  }
});
// Where is (x, z) on the track? { s, v, i, tx, tz }, or null when it's off the dirt. v > 0 is the left side.
export function trackAt(x, z) {
  const list = cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); if (!list) return null;
  const P = TRACK.pts, N = TRACK.N; let bi = -1, bd = 1e9;
  for (const i of list) { const d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (d < bd) { bd = d; bi = i; } }
  const p = P[bi], along = (x - p.x) * p.tx + (z - p.z) * p.tz, v = (x - p.x) * p.tz - (z - p.z) * p.tx;
  if (Math.abs(v) > MPARK.W + MPARK.berm) return null;
  return { s: (p.s + along / (1 - v * p.k) + TRACK.L) % TRACK.L, v, i: bi, tx: p.tx, tz: p.tz, n: N };
}
// The point at s along and v to the side, with the heading of the track there.
// How far (x, z) is from the middle line (slow: for placing things when the game loads).
export const trackDist = (x, z) => Math.sqrt(TRACK.pts.reduce((m, p) => Math.min(m, (p.x - x) ** 2 + (p.z - z) ** 2), 1e9));
export function trackPoint(s, v = 0) {
  const u = ((s % TRACK.L) + TRACK.L) % TRACK.L / TRACK.step, i = Math.floor(u) % TRACK.N, f = u - Math.floor(u), a = TRACK.pts[i], b = TRACK.pts[(i + 1) % TRACK.N];
  const tx = a.tx + (b.tx - a.tx) * f, tz = a.tz + (b.tz - a.tz) * f;
  return { x: a.x + (b.x - a.x) * f + tz * v, z: a.z + (b.z - a.z) * f - tx * v, h: Math.atan2(tx, tz), k: a.k };
}

// ---------- what's on the track ----------
// kick = a dirt jump, table = a jump with a flat top, whoops = a row of bumps, logs = tree trunks to bounce over,
// cars = old cars parked across the track to drive over (with a little ramp up to them), mud = a slow splashy puddle.
const SIZES = {
  hop: { kind: 'kick', L: 6, H: 0.75, back: 1.8 }, // a low one that's safe to jump in a bend
  small: { kind: 'kick', L: 7, H: 1.05, back: 2 }, medium: { kind: 'kick', L: 9, H: 2.0, back: 2.6 }, big: { kind: 'kick', L: 13, H: 3.6, back: 3.2 },
  tabletop: { kind: 'table', L: 8, H: 2.0, T: 8, D: 9 }, bumps: { kind: 'whoops', len: 31.2, wave: 5.2, H: 0.75 }, minibumps: { kind: 'whoops', len: 20.8, wave: 5.2, H: 0.6 },
  logs: { kind: 'logs', len: 13, gap: 3.2, count: 4, H: 0.5 }, cars: { kind: 'cars', L: 5, H: 0.95, rows: 4, len: 5 + 4 * 2.3 + 3.4 }, mud: { kind: 'mud', len: 13 },
};
const lenOf = (f) => (f.kind === 'table' ? f.L + f.T + f.D : f.kind === 'kick' ? f.L + f.back : f.len);
// straights get the jumps (bigger ones need more room to land), bends get things you can drive over while turning
const JUMPS = ['big', 'cars', 'tabletop', 'medium', 'small', 'big', 'tabletop', 'medium', 'cars', 'small'], BENDS = ['hop', 'minibumps', 'hop', 'logs', 'hop', 'mud', 'hop', 'bumps'];
// how straight the track must be, and for how far past the start of the jump (you fly straight on, so a bend would throw you off)
const ROOM = { small: [20, 52], medium: [30, 68], big: [42, 85], tabletop: [32, 68], cars: [20, 34] };
const GAP = { small: 10, medium: 15, big: 22, tabletop: 9, cars: 7, hop: 9 };
export const MP_FEATURES = (() => {
  const out = [], P = TRACK.pts, N = TRACK.N, L = TRACK.L, START = trackS(303, -150);
  const bend = (a, b) => { let m = 0; for (let s = a; s <= b; s += 2) m = Math.max(m, Math.abs(P[Math.floor(((s % L) / TRACK.step)) % N].k)); return m; };
  let s = START + 16, b = 0; const todo = [...JUMPS];
  while (s < START + L - 34) {
    // the next jump on the list that fits here (it then goes to the back of the list)
    let put = null;
    for (let i = 0; i < todo.length; i++) { const z = todo[i], len = lenOf(SIZES[z]); if (out.slice(z === 'cars' ? -6 : -1).some((q) => q.size === z)) continue; if (bend(s, s + Math.max(len, ROOM[z][0])) < 1 / ROOM[z][1] && s + len < START + L - 20) { put = z; todo.splice(i, 1); todo.push(z); break; } }
    if (!put) { let z = BENDS[b++ % BENDS.length]; if (z === 'hop' && bend(s, s + 20) > 1 / 24) z = BENDS[b++ % BENDS.length]; put = z; }
    const f = { size: put, ...SIZES[put], s0: s % L }; f.len = lenOf(f); out.push(f);
    s += f.len + (GAP[put] || 5);
  }
  return out;
})();
function trackS(x, z) { const t = trackAt(x, z); return t ? t.s : 0; }
export const MP_START = trackS(303, -150); // the start / finish line
const featAt = (() => { // which features cover each step of the track
  const t = Array.from({ length: Math.ceil(TRACK.L) + 1 }, () => []);
  for (const f of MP_FEATURES) for (let k = -1; k <= f.len + 1; k++) t[Math.floor((f.s0 + k + TRACK.L) % TRACK.L)].push(f);
  return (s) => t[Math.floor(s)];
})();
const along = (f, s) => { const u = s - f.s0; return u < -TRACK.L / 2 ? u + TRACK.L : u > TRACK.L / 2 ? u - TRACK.L : u; };
const FACE = 1.6; // a curved jump face: steeper at the lip, so it throws you upward
export function featureY(f, u) {
  if (u <= 0 || u >= f.len) return 0;
  if (f.kind === 'kick') return u < f.L ? f.H * Math.pow(u / f.L, FACE) : f.H * (1 - (u - f.L) / f.back);
  if (f.kind === 'table') return u < f.L ? f.H * Math.pow(u / f.L, FACE) : u < f.L + f.T ? f.H : f.H * (1 - smooth(f.L + f.T, f.len, u));
  if (f.kind === 'cars') return u < f.L ? f.H * smooth(0, f.L, u) : 0; // just the ramp; the cars themselves are in crushLift
  if (f.kind === 'whoops') return f.H * (0.5 - 0.5 * Math.cos((2 * Math.PI * u) / f.wave));
  if (f.kind === 'logs') { const k = (u - 1.5) / f.gap, r = Math.round(k), d = (k - r) * f.gap; return r >= 0 && r < f.count && Math.abs(d) < 0.95 ? f.H * Math.sqrt(1 - (d / 0.95) ** 2) : 0; }
  return 0;
}
// Height of the dirt above the flat ground (0 off the track).
export function mparkY(x, z) {
  const t = trackAt(x, z); return t ? Math.max(dirtY(t.s, t.v), onTop(t.s, t.v)) : 0;
}
// Things lying on the dirt that a truck rides over: the logs, and the parked cars' squashed roofs (level with the ramp).
function onTop(s, v) {
  for (const f of featAt(s)) if (f.kind === 'logs') return featureY(f, along(f, s)) * smooth(MPARK.W, MPARK.W - 1, Math.abs(v));
  for (const f of featAt(s)) if (f.kind === 'cars') { const u = along(f, s), b = f.len - 3; if (u >= f.L && u < f.len) return f.H * smooth(f.len, b, u) * smooth(5.6, 4.6, Math.abs(v)); }
  return 0;
}
export function dirtY(s, v) {
  const W = MPARK.W, a = Math.abs(v);
  let h = 0;
  for (const f of featAt(((s % TRACK.L) + TRACK.L) % TRACK.L)) if (f.kind !== 'logs') h = Math.max(h, featureY(f, along(f, s))); // (logs lie on top of the dirt: see onTop)
  h *= smooth(W + 1.2, W - 1.4, a); // rounded shoulders
  const gap = smooth(13, 9, Math.abs(along({ s0: MP_START }, s))); // no bank at the start line, where you drive in from the gate
  const bank = 0.85 * smooth(W - 1, W + 1.6, a) * smooth(W + MPARK.berm, W + 2, a) * (1 - gap);
  return Math.max(h, bank) + 0.06 * (Math.sin(s * 0.5) * Math.sin(v * 0.9) + 1) * smooth(W + MPARK.berm, W, a);
}
// The up-slope of a jump's face, like rampAt for the town's ramps: driving up it gives the car upward speed, and it
// keeps that speed off the lip, so it gets air at ordinary speeds (a plain hill only launches you when fast).
export function mparkLip(x, z) {
  const t = inMpark(x, z) && trackAt(x, z); if (!t || Math.abs(t.v) > MPARK.W - 1) return null;
  for (const f of featAt(t.s)) {
    if (f.kind !== 'kick' && f.kind !== 'table') continue;
    const u = along(f, t.s), lip = f.kind === 'table' ? 1.2 : 0; // a tabletop's flat top: keep the upward speed across the lip
    if (u <= 0.3 || u >= f.L + lip) continue;
    const dh = u >= f.L ? 0 : f.H * FACE * Math.pow(u / f.L, FACE - 1) / f.L;
    return { gx: dh * t.tx, gz: dh * t.tz, ramp: f };
  }
  return null;
}
// The old cars to drive over: two nose to nose across the track, in rows.
export const MP_CARS = [];
for (const f of MP_FEATURES) if (f.kind === 'cars') for (let r = 0; r < f.rows; r++) for (const side of [-1, 1]) {
  const s = f.s0 + f.L + 1.2 + r * 2.3, p = trackPoint(s, side * 2.45); MP_CARS.push({ x: p.x, z: p.z, h: p.h + side * Math.PI / 2, s, v: side * 2.45, squash: 0 });
}
export const inMud = (x, z) => { const t = inMpark(x, z) && trackAt(x, z); return !!t && Math.abs(t.v) < MPARK.W - 2 && featAt(t.s).some((f) => f.kind === 'mud' && along(f, t.s) > 1 && along(f, t.s) < f.len - 1); };
