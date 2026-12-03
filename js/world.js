// The 3D town: ground, roads, blocks, buildings, trees, stations, coin pickups.
import * as THREE from 'three';

export const ROAD_LINES = [-150, -90, -30, 30, 90, 150];
export const ROAD_HALF = 7;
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

// Deterministic random so the town looks the same every visit.
function seeded(seed) {
  let t = seed >>> 0;
  return () => { t += 0x6d2b79f5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

export function isRoad(x, z) {
  if (Math.abs(x) > WORLD_HALF + 2 || Math.abs(z) > WORLD_HALF + 2) return false;
  for (const l of ROAD_LINES) if (Math.abs(x - l) <= ROAD_HALF || Math.abs(z - l) <= ROAD_HALF) return true;
  for (const s of STATIONS) {
    if (Math.abs(x - s.pad.x) <= 9 && z >= s.pad.z - 8 && z <= s.block[1] + 30) return true;
  }
  return false;
}

const mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });

function labelSprite(text, bg = '#ffffff', fg = '#1b1b1b', scale = 1) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = 'bold 56px system-ui, sans-serif';
  const w = Math.ceil(ctx.measureText(text).width) + 60;
  c.width = w; c.height = 96;
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillStyle = bg; ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 6;
  const r = 30;
  ctx.beginPath(); ctx.roundRect(3, 3, w - 6, 90, r); ctx.fill(); ctx.stroke();
  ctx.fillStyle = fg; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.fillText(text, w / 2, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  sp.scale.set((w / 96) * 3 * scale, 3 * scale, 1);
  sp.renderOrder = 10;
  return sp;
}

function makeTree(rng) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 2.4, 6), mat('#7a5230'));
  trunk.position.y = 1.2; trunk.castShadow = true;
  g.add(trunk);
  const greens = ['#3f9b4b', '#2f8a3e', '#56b35f', '#4a9d3a'];
  const kind = rng() < 0.5;
  const top = kind
    ? new THREE.Mesh(new THREE.ConeGeometry(2, 4.5, 7), mat(greens[Math.floor(rng() * 4)], { flatShading: true }))
    : new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 0), mat(greens[Math.floor(rng() * 4)], { flatShading: true }));
  top.position.y = kind ? 4.4 : 4;
  top.castShadow = true;
  g.add(top);
  return g;
}

function makeBuilding(rng, w, d, h) {
  const g = new THREE.Group();
  const colors = ['#e8d5b7', '#c9d6df', '#f2c6b4', '#d6e5c3', '#f0e2a8', '#d9c2e8', '#bfc9ca', '#f7f1e3'];
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(colors[Math.floor(rng() * colors.length)]));
  body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true;
  g.add(body);
  // windows as dark strips
  const winMat = mat('#4b6584');
  const floors = Math.max(1, Math.floor(h / 4));
  for (let f = 0; f < floors; f++) {
    const y = 2.4 + f * 4;
    if (y > h - 1) break;
    for (const side of [1, -1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, 1.2, 0.2), winMat);
      strip.position.set(0, y, side * (d / 2 + 0.05));
      g.add(strip);
    }
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.6, d + 0.6), mat('#6d6d6d'));
  roof.position.y = h + 0.3;
  g.add(roof);
  return g;
}

function makeStationBuilding(st) {
  const g = new THREE.Group();
  const w = st.type === 'math' && st.id !== 'bank' ? 10 : 22;
  const d = st.type === 'math' && st.id !== 'bank' ? 8 : 14;
  const h = st.id === 'bank' ? 11 : st.type === 'dealer' ? 8 : 6;
  if (st.id === 'bank') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat('#eeeae0'));
    base.position.y = h / 2; base.castShadow = true; g.add(base);
    for (let i = -2; i <= 2; i++) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, h - 1, 10), mat('#ffffff'));
      col.position.set(i * 4.4, (h - 1) / 2, d / 2 + 1.5); col.castShadow = true; g.add(col);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 2, 1, d + 4), mat('#d8d2c2'));
    roof.position.y = h + 0.5; g.add(roof);
  } else if (st.type === 'dealer') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat('#f5f5f5'));
    base.position.y = h / 2; base.castShadow = true; g.add(base);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(w - 2, h - 2.5, 0.3), mat('#7fb3d5', { transparent: true, opacity: 0.8 }));
    glass.position.set(0, (h - 2.5) / 2 + 0.3, d / 2 + 0.1); g.add(glass);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 1.4, d + 0.4), mat(st.color));
    stripe.position.y = h - 0.7; g.add(stripe);
  } else if (st.type === 'math') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat('#e3f2fd'));
    base.position.y = h / 2; base.castShadow = true; g.add(base);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(8, 3, 4), mat(st.color, { flatShading: true }));
    roof.rotation.y = Math.PI / 4; roof.position.y = h + 1.5; g.add(roof);
  }
  return { group: g, w, d };
}

export function buildWorld(scene) {
  const rng = seeded(20261202);
  const colliders = [];   // {minX,maxX,minZ,maxZ}
  const smalls = [];      // trees and cones: {x,z,r,obj,down:0}

  // Ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), mat('#7cc36a'));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  scene.add(ground);

  // Roads
  const roadMat = mat('#4a4f57');
  const lineMat = mat('#f5d042');
  const span = WORLD_HALF * 2 + ROAD_HALF * 2;
  for (const l of ROAD_LINES) {
    const rx = new THREE.Mesh(new THREE.PlaneGeometry(span, ROAD_HALF * 2), roadMat);
    rx.rotation.x = -Math.PI / 2; rx.position.set(0, 0.02, l); rx.receiveShadow = true; scene.add(rx);
    const rz = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, span), roadMat);
    rz.rotation.x = -Math.PI / 2; rz.position.set(l, 0.021, 0); rz.receiveShadow = true; scene.add(rz);
    // dashed center lines
    for (let p = -WORLD_HALF; p < WORLD_HALF; p += 8) {
      if (ROAD_LINES.some((q) => Math.abs(p + 2 - q) < ROAD_HALF + 1)) continue;
      const d1 = new THREE.Mesh(new THREE.PlaneGeometry(4, 0.4), lineMat);
      d1.rotation.x = -Math.PI / 2; d1.position.set(p + 2, 0.03, l); scene.add(d1);
      const d2 = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 4), lineMat);
      d2.rotation.x = -Math.PI / 2; d2.position.set(l, 0.031, p + 2); scene.add(d2);
    }
  }

  // Station lookup by block
  const stationAt = (cx, cz) => STATIONS.find((s) => s.block[0] === cx && s.block[1] === cz);
  const special = { park: [[0, 60], [-120, 0]], dirt: [[120, -120]] };
  const isSpecial = (cx, cz, key) => special[key].some(([a, b]) => a === cx && b === cz);

  const addBox = (x, z, w, d) => colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  const addTree = (x, z) => {
    const t = makeTree(rng); t.position.set(x, 0, z); scene.add(t);
    smalls.push({ x, z, r: 0.9, obj: t, down: 0 });
  };

  const beacons = [];
  for (const cx of BLOCK_CENTERS) for (const cz of BLOCK_CENTERS) {
    const st = stationAt(cx, cz);
    if (st) {
      // paved lot and pad
      const lot = new THREE.Mesh(new THREE.PlaneGeometry(18, 26), mat('#8a8f98'));
      lot.rotation.x = -Math.PI / 2; lot.position.set(st.pad.x, 0.015, cz + 17); lot.receiveShadow = true; scene.add(lot);
      const ring = new THREE.Mesh(new THREE.RingGeometry(st.pad.r - 0.8, st.pad.r, 40), mat(st.color, { side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(st.pad.x, 0.05, st.pad.z); scene.add(ring);
      const glow = new THREE.Mesh(new THREE.CircleGeometry(st.pad.r - 0.8, 40), mat(st.color, { transparent: true, opacity: 0.25 }));
      glow.rotation.x = -Math.PI / 2; glow.position.set(st.pad.x, 0.045, st.pad.z); scene.add(glow);
      st.glow = glow;
      if (st.type !== 'home') {
        const b = makeStationBuilding(st);
        b.group.position.set(cx, 0, cz - 6); scene.add(b.group);
        addBox(cx, cz - 6, b.w, b.d);
      }
      // floating label
      const label = labelSprite(`${st.icon} ${st.name}`, '#ffffff', '#1b1b1b', 1.1);
      label.position.set(cx, st.type === 'home' ? 16 : 18, cz - 4); scene.add(label);
      beacons.push({ st, label });
      // trees around the edges
      for (let i = 0; i < 4; i++) addTree(cx + (i < 2 ? -19 : 19), cz - 18 + (i % 2) * 14);
      continue;
    }
    if (isSpecial(cx, cz, 'park')) {
      const pond = new THREE.Mesh(new THREE.CircleGeometry(7, 24), mat('#4fc3f7'));
      pond.rotation.x = -Math.PI / 2; pond.position.set(cx + 6, 0.04, cz - 4); scene.add(pond);
      colliders.push({ minX: cx + 1, maxX: cx + 11, minZ: cz - 9, maxZ: cz + 1, water: true });
      for (let i = 0; i < 14; i++) {
        const x = cx - 20 + rng() * 40, z = cz - 20 + rng() * 40;
        if (Math.hypot(x - cx - 6, z - cz + 4) < 9) continue;
        addTree(x, z);
      }
      continue;
    }
    if (isSpecial(cx, cz, 'dirt')) {
      const dirt = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), mat('#b08a5a'));
      dirt.rotation.x = -Math.PI / 2; dirt.position.set(cx, 0.012, cz); scene.add(dirt);
      for (let i = 0; i < 10; i++) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8 + rng() * 0.8, 0), mat('#8d8d8d', { flatShading: true }));
        const x = cx - 18 + rng() * 36, z = cz - 18 + rng() * 36;
        rock.position.set(x, 0.5, z); rock.castShadow = true; scene.add(rock);
        smalls.push({ x, z, r: 1.1, obj: rock, down: 0, rock: true });
      }
      const sign = labelSprite('⛰️ Off-road Lot', '#fff3e0', '#5d4037', 0.8);
      sign.position.set(cx, 8, cz); scene.add(sign);
      continue;
    }
    // Regular block: 2-4 buildings around the edges + trees
    const spots = [[-12, -12], [12, -12], [-12, 12], [12, 12]];
    for (const [ox, oz] of spots) {
      if (rng() < 0.2) { addTree(cx + ox, cz + oz); continue; }
      const w = 10 + Math.floor(rng() * 8), d = 10 + Math.floor(rng() * 8), h = 5 + Math.floor(rng() * 14);
      const b = makeBuilding(rng, w, d, h);
      b.position.set(cx + ox, 0, cz + oz); scene.add(b);
      addBox(cx + ox, cz + oz, w, d);
    }
    if (rng() < 0.7) addTree(cx + (rng() - 0.5) * 6, cz + (rng() - 0.5) * 6);
  }

  // Street-side trees along the outer ring
  for (let p = -150; p <= 150; p += 30) {
    for (const [x, z] of [[p + 15, -WORLD_HALF - 12], [p + 15, WORLD_HALF + 12], [-WORLD_HALF - 12, p + 15], [WORLD_HALF + 12, p + 15]]) addTree(x, z);
  }

  // World edge walls (invisible) so cars stay in town
  const E = WORLD_HALF + 10;
  colliders.push({ minX: -E - 5, maxX: -E, minZ: -E - 5, maxZ: E + 5 });
  colliders.push({ minX: E, maxX: E + 5, minZ: -E - 5, maxZ: E + 5 });
  colliders.push({ minX: -E - 5, maxX: E + 5, minZ: -E - 5, maxZ: -E });
  colliders.push({ minX: -E - 5, maxX: E + 5, minZ: E, maxZ: E + 5 });

  return { colliders, smalls, beacons };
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
