// Animals: deer in the pine forest, bunnies in the town parks, a duck family on the forest lake,
// and dolphins jumping out at sea. They wander on their own and run (or hop) away when a car comes
// close, so nobody ever gets hit. The first time you spot each kind, you get a little message.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt, FOREST, LAKE, RIVER, ISLAND, islandPoint, PIER, openSea } from './terrain.js';

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
const M = {
  deer: std('#9a6440'), deerDark: std('#6b4329'), cream: std('#f1e6d2'), black: std('#1a1a1a'),
  antler: std('#d9c7a3'), bunny: std('#d8cfc4'), bunnyB: std('#8d6e57'), pink: std('#f4a7b9'),
  duck: std('#7a5a3a'), drake: std('#1b5e20', { roughness: 0.4 }), white: std('#fafafa'), beak: std('#ffb300'),
  duckling: std('#ffe066'), dolphin: new THREE.MeshPhysicalMaterial({ color: '#7d93a8', roughness: 0.3, clearcoat: 0.8 }),
  belly: std('#dfe6ec'), fox: std('#d9682b'), squirrel: std('#a0522d'), shell: std('#4e6b3a'), turtle: std('#8fae6b'),
  crab: std('#e5533d'), goose: std('#6d6d6d'), gooseDark: std('#262626'),
};
const BIRD_COLORS = ['#d32f2f', '#1e88e5', '#fdd835', '#43a047', '#8e24aa', '#fb8c00', '#ffffff'];
const BUTTERFLY_COLORS = ['#ff9800', '#ab47bc', '#29b6f6', '#ffeb3b', '#ec407a'];
const part = (geo, mat, x = 0, y = 0, z = 0, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; if (parent) parent.add(m); return m; };
const SEEN = {
  deer: '🦌 You spotted a deer in the forest!',
  bunny: '🐰 A bunny! It hopped away.',
  duck: '🦆 A duck family is swimming on the lake!',
  dolphin: '🐬 Dolphins are jumping next to you!',
  fox: '🦊 A fox just ran through the forest!',
  squirrel: '🐿️ A squirrel is scampering around the park!',
  turtle: '🐢 A sea turtle is on the beach!',
  crab: '🦀 Crabs on the beach! Watch them scuttle sideways.',
  butterfly: '🦋 Butterflies are fluttering in the park!',
};

// ---------- builders (each returns { group, legs, head, ... }) ----------
function leg(len, r, mat, x, y, z, parent) {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z); parent.add(pivot);
  part(new THREE.CylinderGeometry(r, r * 0.7, len, 6), mat, 0, -len / 2, 0, pivot);
  part(new THREE.CylinderGeometry(r * 0.8, r * 0.8, 0.08, 6), M.black, 0, -len, 0, pivot); // hoof
  return pivot;
}
function buildDeer(buck) {
  const g = new THREE.Group();
  const body = part(new THREE.CapsuleGeometry(0.42, 1.1, 4, 10).rotateX(Math.PI / 2), M.deer, 0, 1.35, 0, g);
  body.scale.set(0.85, 1, 1);
  part(new THREE.CapsuleGeometry(0.3, 0.8, 3, 8).rotateX(Math.PI / 2), M.cream, 0, 1.12, 0, g).scale.set(0.9, 0.6, 1); // belly
  const tail = part(new THREE.ConeGeometry(0.1, 0.3, 6), M.cream, 0, 1.5, -0.95, g); tail.rotation.x = -2.3;
  const neck = new THREE.Group(); neck.position.set(0, 1.55, 0.7); g.add(neck);
  part(new THREE.CylinderGeometry(0.15, 0.22, 0.8, 7), M.deer, 0, 0.35, 0.1, neck).rotation.x = 0.45;
  const head = new THREE.Group(); head.position.set(0, 0.75, 0.3); neck.add(head);
  part(new THREE.BoxGeometry(0.3, 0.3, 0.42), M.deer, 0, 0, 0.05, head);
  part(new THREE.BoxGeometry(0.2, 0.18, 0.3), M.deerDark, 0, -0.06, 0.32, head); // snout
  part(new THREE.SphereGeometry(0.05, 6, 5), M.black, 0, -0.03, 0.48, head); // nose
  for (const sx of [-1, 1]) {
    part(new THREE.SphereGeometry(0.04, 6, 5), M.black, sx * 0.15, 0.05, 0.15, head); // eyes
    const ear = part(new THREE.ConeGeometry(0.08, 0.3, 5), M.deer, sx * 0.17, 0.2, -0.05, head); ear.rotation.z = -sx * 0.9;
    if (buck) { // little branching antlers
      const a = part(new THREE.CylinderGeometry(0.025, 0.035, 0.55, 5), M.antler, sx * 0.1, 0.4, -0.02, head); a.rotation.z = -sx * 0.35;
      const t1 = part(new THREE.CylinderGeometry(0.02, 0.025, 0.28, 5), M.antler, sx * 0.2, 0.52, 0.08, head); t1.rotation.set(0.6, 0, -sx * 0.2);
      const t2 = part(new THREE.CylinderGeometry(0.02, 0.025, 0.25, 5), M.antler, sx * 0.27, 0.62, -0.05, head); t2.rotation.z = -sx * 0.9;
    }
  }
  const legs = [];
  for (const [x, z] of [[-0.22, 0.55], [0.22, 0.55], [-0.22, -0.55], [0.22, -0.55]]) legs.push(leg(1.1, 0.07, M.deer, x, 1.15, z, g));
  return { group: g, legs, neck, head };
}
function buildBunny(brown) {
  const g = new THREE.Group(), fur = brown ? M.bunnyB : M.bunny;
  part(new THREE.SphereGeometry(0.28, 10, 8), fur, 0, 0.28, 0, g).scale.set(0.85, 0.85, 1.15);
  const head = new THREE.Group(); head.position.set(0, 0.48, 0.26); g.add(head);
  part(new THREE.SphereGeometry(0.17, 10, 8), fur, 0, 0, 0, head);
  for (const sx of [-1, 1]) {
    const ear = part(new THREE.CapsuleGeometry(0.045, 0.28, 3, 6), fur, sx * 0.07, 0.25, -0.03, head); ear.rotation.z = -sx * 0.15;
    part(new THREE.CapsuleGeometry(0.02, 0.2, 3, 5), M.pink, sx * 0.07, 0.25, -0.005, head).rotation.z = -sx * 0.15;
    part(new THREE.SphereGeometry(0.03, 6, 5), M.black, sx * 0.09, 0.04, 0.13, head);
  }
  part(new THREE.SphereGeometry(0.03, 6, 5), M.pink, 0, -0.02, 0.17, head);
  part(new THREE.SphereGeometry(0.09, 8, 6), M.white, 0, 0.32, -0.3, g); // cotton tail
  for (const sx of [-1, 1]) part(new THREE.CapsuleGeometry(0.06, 0.2, 3, 6).rotateX(Math.PI / 2), fur, sx * 0.15, 0.08, -0.08, g);
  return { group: g, head };
}
function buildDuck(kind) {
  const g = new THREE.Group(), s = kind === 'baby' ? 0.45 : 1;
  const bodyM = kind === 'baby' ? M.duckling : M.duck;
  part(new THREE.SphereGeometry(0.32, 10, 8), bodyM, 0, 0.12, 0, g).scale.set(0.85, 0.65, 1.25);
  part(new THREE.ConeGeometry(0.14, 0.3, 6), bodyM, 0, 0.22, -0.38, g).rotation.x = -1.9; // tail
  const head = new THREE.Group(); head.position.set(0, 0.42, 0.28); g.add(head);
  part(new THREE.SphereGeometry(0.15, 10, 8), kind === 'drake' ? M.drake : bodyM, 0, 0, 0, head);
  if (kind === 'drake') part(new THREE.TorusGeometry(0.11, 0.025, 5, 12).rotateX(Math.PI / 2), M.white, 0, -0.12, 0, head);
  part(new THREE.BoxGeometry(0.12, 0.04, 0.16), M.beak, 0, -0.03, 0.17, head);
  for (const sx of [-1, 1]) part(new THREE.SphereGeometry(0.025, 6, 5), M.black, sx * 0.09, 0.04, 0.08, head);
  g.scale.setScalar(s);
  return { group: g, head };
}
function buildDolphin() {
  const g = new THREE.Group();
  // a smooth torpedo body: fat in front of the middle, tapering to the tail (lathe turned to lie along z)
  const prof = [[0, -1.5], [0.12, -1.35], [0.22, -0.9], [0.36, -0.3], [0.46, 0.25], [0.44, 0.7], [0.34, 1.05], [0.18, 1.25], [0.11, 1.45], [0.08, 1.62], [0, 1.68]].map(([r, z]) => new THREE.Vector2(r, z));
  const body = part(new THREE.LatheGeometry(prof, 16).rotateX(Math.PI / 2), M.dolphin, 0, 0, 0, g); body.scale.set(0.85, 0.9, 1); body.rotation.z = 0;
  part(new THREE.SphereGeometry(0.33, 12, 8), M.belly, 0, -0.17, 0.35, g).scale.set(0.95, 0.5, 2.2); // pale belly
  const fin = part(new THREE.ConeGeometry(0.2, 0.5, 4), M.dolphin, 0, 0.45, -0.05, g); fin.rotation.x = -0.6; fin.scale.z = 0.25;
  const fluke = new THREE.Group(); fluke.position.set(0, 0, -1.45); g.add(fluke);
  for (const sx of [-1, 1]) { const f = part(new THREE.BoxGeometry(0.5, 0.04, 0.26), M.dolphin, sx * 0.22, 0, -0.08, fluke); f.rotation.y = sx * 0.45; }
  for (const sx of [-1, 1]) {
    const f = part(new THREE.BoxGeometry(0.36, 0.04, 0.2), M.dolphin, sx * 0.38, -0.22, 0.55, g); f.rotation.set(0.2, -sx * 0.5, sx * 0.4);
    part(new THREE.SphereGeometry(0.045, 6, 5), M.black, sx * 0.2, 0.06, 1.12, g); // eyes
  }
  g.userData.fluke = fluke;
  return { group: g };
}

function buildFox() {
  const g = new THREE.Group();
  part(new THREE.CapsuleGeometry(0.22, 0.6, 4, 8).rotateX(Math.PI / 2), M.fox, 0, 0.55, 0, g);
  part(new THREE.CapsuleGeometry(0.15, 0.4, 3, 6).rotateX(Math.PI / 2), M.cream, 0, 0.45, 0.05, g).scale.set(0.9, 0.7, 1);
  const tail = part(new THREE.CapsuleGeometry(0.13, 0.55, 3, 8), M.fox, 0, 0.62, -0.62, g); tail.rotation.x = -1.1;
  part(new THREE.SphereGeometry(0.1, 8, 6), M.white, 0, 0.42, -0.98, g); // white tail tip
  const neck = new THREE.Group(); neck.position.set(0, 0.7, 0.42); g.add(neck);
  const head = new THREE.Group(); head.position.set(0, 0.08, 0.12); neck.add(head);
  part(new THREE.SphereGeometry(0.17, 8, 6), M.fox, 0, 0, 0, head);
  part(new THREE.ConeGeometry(0.09, 0.28, 6).rotateX(Math.PI / 2), M.cream, 0, -0.04, 0.2, head);
  part(new THREE.SphereGeometry(0.035, 6, 5), M.black, 0, -0.03, 0.35, head);
  for (const sx of [-1, 1]) { part(new THREE.ConeGeometry(0.07, 0.2, 4), M.fox, sx * 0.1, 0.18, -0.02, head); part(new THREE.SphereGeometry(0.03, 6, 5), M.black, sx * 0.08, 0.05, 0.12, head); }
  const legs = [];
  for (const [x, z] of [[-0.12, 0.3], [0.12, 0.3], [-0.12, -0.3], [0.12, -0.3]]) legs.push(leg(0.45, 0.04, M.gooseDark, x, 0.45, z, g));
  return { group: g, legs, neck, head };
}
function buildSquirrel() {
  const g = new THREE.Group();
  part(new THREE.SphereGeometry(0.14, 8, 6), M.squirrel, 0, 0.16, 0, g).scale.set(0.8, 0.9, 1.3);
  const head = new THREE.Group(); head.position.set(0, 0.28, 0.14); g.add(head);
  part(new THREE.SphereGeometry(0.09, 8, 6), M.squirrel, 0, 0, 0, head);
  for (const sx of [-1, 1]) { part(new THREE.ConeGeometry(0.03, 0.08, 4), M.squirrel, sx * 0.05, 0.09, -0.01, head); part(new THREE.SphereGeometry(0.018, 5, 4), M.black, sx * 0.05, 0.02, 0.07, head); }
  const tail = part(new THREE.CapsuleGeometry(0.08, 0.3, 3, 6), M.squirrel, 0, 0.35, -0.2, g); tail.rotation.x = 0.35;
  return { group: g, head };
}
function buildTurtle() {
  const g = new THREE.Group();
  part(new THREE.SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.shell, 0, 0.12, 0, g).scale.set(0.85, 0.55, 1);
  part(new THREE.CylinderGeometry(0.44, 0.44, 0.08, 12), M.turtle, 0, 0.12, 0, g).scale.set(0.85, 1, 1);
  const head = new THREE.Group(); head.position.set(0, 0.18, 0.48); g.add(head);
  part(new THREE.SphereGeometry(0.13, 8, 6), M.turtle, 0, 0, 0.06, head).scale.set(0.9, 0.8, 1.2);
  for (const sx of [-1, 1]) part(new THREE.SphereGeometry(0.025, 5, 4), M.black, sx * 0.07, 0.04, 0.15, head);
  const flips = [];
  for (const [x, z] of [[-0.42, 0.28], [0.42, 0.28], [-0.36, -0.3], [0.36, -0.3]]) { const f = part(new THREE.BoxGeometry(0.32, 0.05, 0.16), M.turtle, x, 0.08, z, g); f.rotation.y = x > 0 ? -0.4 : 0.4; flips.push(f); }
  return { group: g, head, flips };
}
function buildCrab() {
  const g = new THREE.Group();
  part(new THREE.SphereGeometry(0.2, 8, 6), M.crab, 0, 0.14, 0, g).scale.set(1.3, 0.55, 1);
  for (const sx of [-1, 1]) {
    part(new THREE.SphereGeometry(0.08, 6, 5), M.crab, sx * 0.3, 0.17, 0.18, g); // claws
    part(new THREE.CylinderGeometry(0.015, 0.015, 0.12, 4), M.crab, sx * 0.07, 0.24, 0.12, g);
    part(new THREE.SphereGeometry(0.03, 5, 4), M.black, sx * 0.07, 0.3, 0.12, g);
    for (let i = 0; i < 3; i++) { const l = part(new THREE.BoxGeometry(0.22, 0.03, 0.03), M.crab, sx * 0.27, 0.08, -0.08 + i * 0.09, g); l.rotation.z = sx * -0.5; }
  }
  return { group: g };
}
function buildButterfly(color) {
  const g = new THREE.Group(), m = std(color, { side: THREE.DoubleSide });
  part(new THREE.CapsuleGeometry(0.02, 0.12, 2, 4).rotateX(Math.PI / 2), M.black, 0, 0, 0, g);
  const wings = [];
  for (const sx of [-1, 1]) { const w = new THREE.Group(); g.add(w); const p = part(new THREE.CircleGeometry(0.12, 8).rotateX(-Math.PI / 2), m, sx * 0.11, 0, 0.02, w); p.scale.z = 1.3; wings.push(w); }
  return { group: g, wings };
}
function buildBird(color, size = 1, wingColor) {
  const g = new THREE.Group(), m = std(color), wm = std(wingColor || color, { side: THREE.DoubleSide });
  part(new THREE.CapsuleGeometry(0.1, 0.3, 3, 6).rotateX(Math.PI / 2), m, 0, 0, 0, g);
  part(new THREE.SphereGeometry(0.09, 6, 5), m, 0, 0.05, 0.22, g);
  part(new THREE.ConeGeometry(0.035, 0.12, 4).rotateX(Math.PI / 2), M.beak, 0, 0.04, 0.34, g);
  part(new THREE.ConeGeometry(0.08, 0.2, 4).rotateX(-Math.PI / 2), m, 0, 0, -0.27, g).scale.y = 0.3; // tail
  const wings = [];
  for (const sx of [-1, 1]) { const w = new THREE.Group(); g.add(w); part(new THREE.PlaneGeometry(0.45, 0.2).translate(sx * 0.24, 0, 0).rotateX(-Math.PI / 2), wm, 0, 0, 0, w); wings.push(w); }
  g.scale.setScalar(size);
  return { group: g, wings };
}

// ---------- making animals cheap to draw ----------
// Each animal is built from many little shapes. Drawing each shape separately is slow, so we glue all the
// shapes that move together (the body, a leg, a wing…) into one piece with the colours painted on.
// An animal ends up as a handful of pieces instead of 10–25.
const BAKED = { solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), two: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }) };
function bake(obj, shadows = true) {
  for (const child of [...obj.children]) if (!child.isMesh) bake(child, shadows);
  const meshes = obj.children.filter((c) => c.isMesh);
  if (meshes.length === 0) return obj;
  const parts = { solid: [], two: [] };
  for (const m of meshes) {
    m.updateMatrix();
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrix);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const c = m.material.color, n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts[m.material.side === THREE.DoubleSide ? 'two' : 'solid'].push(g);
    obj.remove(m);
  }
  for (const k of ['solid', 'two']) {
    if (!parts[k].length) continue;
    const merged = new THREE.Mesh(mergeGeometries(parts[k]), BAKED[k]);
    merged.castShadow = shadows; merged.receiveShadow = false;
    obj.add(merged);
  }
  return obj;
}

// ---------- helpers ----------
const rnd = (a, b) => a + Math.random() * (b - a);
const angleTo = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const inForest = (x, z) => x > FOREST.x0 + 30 && x < FOREST.x1 - 25 && z > FOREST.z0 + 14 && z < FOREST.z1 - 30 && Math.hypot(x - LAKE.x, z - LAKE.z) > LAKE.r + 4;

export class Animals {
  constructor(scene) {
    this.scene = scene; this.seen = {}; this.list = [];
    // deer: small herds in the forest
    for (const [hx, hz] of [[-20, 230], [70, 255], [140, 215], [20, 290], [-60, 260], [110, 290]]) {
      for (let i = 0; i < 3; i++) {
        const d = buildDeer(i === 0);
        const a = { kind: 'deer', ...d, x: hx + rnd(-8, 8), z: hz + rnd(-8, 8), h: rnd(0, 6.28), home: { x: hx, z: hz, r: 30 }, state: 'graze', t: rnd(1, 5), speed: 0, phase: rnd(0, 6) };
        if (!inForest(a.x, a.z)) { a.x = hx; a.z = hz; }
        this.add(a);
      }
    }
    // bunnies in the two town parks (away from the fountain in the middle)
    for (const [cx, cz] of [[0, 0], [-60, 0]]) {
      for (let i = 0; i < 6; i++) {
        const b = buildBunny(i % 2 === 1);
        const ang = rnd(0, 6.28), r = rnd(9, 18);
        this.add({ kind: 'bunny', ...b, x: cx + Math.cos(ang) * r, z: cz + Math.sin(ang) * r, h: rnd(0, 6.28), home: { x: cx, z: cz, r: 20 }, state: 'sit', t: rnd(0.5, 3), hop: 0 });
      }
    }
    // a duck family paddling round the forest lake
    const fam = ['drake', 'hen', 'baby', 'baby', 'baby', 'baby'];
    fam.forEach((k, i) => {
      const d = buildDuck(k);
      this.add({ kind: 'duck', ...d, lane: i < 2 ? LAKE.r - 10 - i * 1.2 : LAKE.r - 11, ang: -i * (i < 2 ? 0.12 : 0.07) - (i >= 2 ? 0.3 : 0), dir: 1, x: LAKE.x, z: LAKE.z, h: 0 });
    });
    // dolphin pods out at sea, along the boat routes
    // (moved to the nearest open water if there's land in the way, e.g. the Monster Truck Park)
    const pods = [];
    for (const [wx, wz] of [[318, 90], [300, -200], [360, -60], [215, -440], [395, -150]]) {
      const spot = openSea(wx, wz, 25, pods); if (!spot) continue;
      pods.push(spot); const px = spot.x, pz = spot.z;
      for (let i = 0; i < 3; i++) {
        const d = buildDolphin();
        this.add({ kind: 'dolphin', ...d, cx: px, cz: pz, ang: rnd(0, 6.28) + i * 0.4, rad: rnd(14, 22), jumpT: rnd(0, 4), x: px, z: pz, h: 0 });
      }
    }
    // foxes trotting through the forest (they use the deer's walking and running brain)
    for (const [hx, hz] of [[30, 225], [-40, 300], [150, 260], [90, 310]]) {
      const f = buildFox();
      this.add({ kind: 'fox', ...f, x: hx, z: hz, h: rnd(0, 6.28), home: { x: hx, z: hz, r: 35 }, state: 'walk', t: rnd(1, 4), speed: 0, phase: rnd(0, 6), fox: true });
    }
    // squirrels and butterflies in the parks
    for (const [cx, cz] of [[0, 0], [-60, 0]]) {
      for (let i = 0; i < 4; i++) {
        const q = buildSquirrel(), ang = rnd(0, 6.28), r = rnd(10, 20);
        this.add({ kind: 'squirrel', ...q, x: cx + Math.cos(ang) * r, z: cz + Math.sin(ang) * r, h: rnd(0, 6.28), home: { x: cx, z: cz, r: 21 }, state: 'sit', t: rnd(0.3, 2), hop: 0, squirrel: true });
      }
      for (let i = 0; i < 6; i++) {
        const b = buildButterfly(BUTTERFLY_COLORS[i % BUTTERFLY_COLORS.length]);
        this.add({ kind: 'butterfly', ...b, cx: cx + rnd(-14, 14), cz: cz + rnd(-14, 14), ph: rnd(0, 6.28), x: cx, z: cz, h: 0 });
      }
    }
    // sea turtles and crabs on the sandy beach round the island
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2 + rnd(-0.1, 0.1);
      const [x, z] = islandPoint(ang, rnd(192, 204));
      if (x > PIER.x0 - 10 && Math.abs(z - PIER.z) < 25) continue; // not on the pier
      if (i % 3 === 0) { const t = buildTurtle(); this.add({ kind: 'turtle', ...t, x, z, h: rnd(0, 6.28), ang, dir: Math.random() < 0.5 ? 1 : -1, state: 'walk', t: rnd(2, 6) }); }
      else { const c = buildCrab(); this.add({ kind: 'crab', ...c, x, z, h: ang, ang, side: Math.random() < 0.5 ? 1 : -1, t: rnd(0.5, 2) }); }
    }
    // birds: little flocks swooping in loops over town and the forest, and geese flying in a V
    this.birds = [];
    for (const [cx, cz, y, r, n] of [[0, 0, 28, 60, 7], [100, 90, 34, 45, 6], [-60, -100, 30, 50, 6], [50, 250, 55, 70, 8], [-170, 40, 45, 40, 6]]) {
      const flock = { cx, cz, y, r, ang: rnd(0, 6.28), spd: rnd(0.25, 0.4) * (Math.random() < 0.5 ? 1 : -1), members: [] };
      for (let i = 0; i < n; i++) {
        const b = buildBird(BIRD_COLORS[(i + n) % BIRD_COLORS.length], rnd(1.4, 2));
        bake(b.group, false); this.scene.add(b.group);
        flock.members.push({ ...b, off: [rnd(-6, 6), rnd(-2.5, 2.5), rnd(-6, 6)], ph: rnd(0, 6.28) });
      }
      this.birds.push(flock);
    }
    this.geese = [];
    for (let k = 0; k < 2; k++) {
      const v = { k, t: rnd(0, 60), members: [] };
      for (let i = 0; i < 9; i++) {
        const b = buildBird('#7a7a7a', 3.2, '#5a5a5a');
        part(new THREE.SphereGeometry(0.07, 6, 5), M.gooseDark, 0, 0.08, 0.3, b.group); // dark head
        bake(b.group, false); this.scene.add(b.group);
        const row = Math.ceil(i / 2), side = i === 0 ? 0 : (i % 2 ? 1 : -1);
        v.members.push({ ...b, ox: side * row * 3.2, oz: -row * 3.2, ph: i * 0.5 });
      }
      this.geese.push(v);
    }
  }
  add(a) { bake(a.group, !['butterfly', 'crab', 'squirrel'].includes(a.kind)); a.group.position.set(a.x, 0, a.z); this.scene.add(a.group); this.list.push(a); }

  update(dt, t, car, spotted) {
    const cs = Math.abs(car.speed || 0);
    for (const a of this.list) {
      const dc = Math.hypot(a.x - car.x, a.z - car.z);
      const near = dc < (a.kind === 'deer' || a.kind === 'fox' || a.kind === 'dolphin' ? 200 : 110);
      a.group.visible = near;
      if (!near) continue;
      if (dc < (a.kind === 'dolphin' ? 45 : 30) && !this.seen[a.kind] && (a.kind !== 'dolphin' || car.boat)) { this.seen[a.kind] = true; spotted && spotted(SEEN[a.kind]); }
      if (a.kind === 'deer' || a.kind === 'fox') this.deer(a, dt, t, car, dc, cs);
      else if (a.kind === 'bunny' || a.kind === 'squirrel') this.bunny(a, dt, t, car, dc, cs);
      else if (a.kind === 'turtle') this.turtle(a, dt, t, dc);
      else if (a.kind === 'crab') this.crab(a, dt, t, dc);
      else if (a.kind === 'butterfly') this.butterfly(a, dt, t);
      else if (a.kind === 'duck') this.duck(a, dt, t);
      else if (a.kind === 'dolphin') this.dolphin(a, dt, t);
    }
    this.flyBirds(dt, t, car);
  }

  flyBirds(dt, t, car) {
    for (const f of this.birds) {
      f.ang += dt * f.spd;
      // a wobbly loop, with the flock swooping up and down
      const cx = f.cx + Math.cos(f.ang) * f.r, cz = f.cz + Math.sin(f.ang * 1.3) * f.r * 0.7, cy = f.y + Math.sin(f.ang * 2) * 6;
      const h = Math.atan2(-Math.sin(f.ang) * f.r * f.spd, Math.cos(f.ang * 1.3) * 1.3 * f.r * 0.7 * f.spd);
      for (const b of f.members) {
        const far = Math.hypot(cx - car.x, cz - car.z) > 220; b.group.visible = !far; if (far) continue;
        b.group.position.set(cx + b.off[0] + Math.sin(t * 0.8 + b.ph) * 1.5, cy + b.off[1] + Math.sin(t * 1.4 + b.ph) * 0.8, cz + b.off[2]);
        b.group.rotation.set(0, h, Math.sin(t + b.ph) * 0.3, 'YXZ');
        const flap = Math.sin(t * 16 + b.ph) * 0.8;
        b.wings[0].rotation.z = -flap; b.wings[1].rotation.z = flap; // wing 0 is on the right (+x)
      }
    }
    // geese fly straight across the whole sky in a V, then start over from the other side
    for (const v of this.geese) {
      v.t += dt;
      const L = 900, sp = 14, d = (v.t * sp) % L - L / 2;
      const dir = v.k ? [0.8, 0.6] : [-0.6, 0.8], side = v.k ? [-0.6, 0.8] : [0.8, 0.6];
      const base = [dir[0] * d + side[0] * (v.k ? 60 : -40), 70 + v.k * 12, dir[1] * d + side[1] * (v.k ? 60 : -40)];
      const h = Math.atan2(dir[0], dir[1]);
      for (const b of v.members) {
        b.group.position.set(base[0] + side[0] * b.ox + dir[0] * b.oz, base[1], base[2] + side[1] * b.ox + dir[1] * b.oz);
        b.group.rotation.set(0, h, 0);
        const flap = Math.sin(t * 6 + b.ph) * 0.55;
        b.wings[0].rotation.z = -flap; b.wings[1].rotation.z = flap;
      }
    }
  }

  turtle(a, dt, t, dc) {
    // slow walk along the sand; when a car is close it tucks its head in and waits
    const scared = dc < 10;
    a.t -= dt;
    if (a.t <= 0) { a.state = a.state === 'walk' ? 'rest' : 'walk'; a.t = rnd(3, 7); }
    if (!scared && a.state === 'walk') {
      a.ang += dt * 0.004 * a.dir;
      const [x, z] = islandPoint(a.ang, 196 + Math.sin(t * 0.1 + a.ang * 10) * 5); a.h = Math.atan2(x - a.x, z - a.z) || a.h; a.x = x; a.z = z;
      a.flips.forEach((f, i) => { f.rotation.x = Math.sin(t * 4 + i * 1.6) * 0.4; });
    }
    a.head.position.z += ((scared ? 0.25 : 0.48) - a.head.position.z) * Math.min(1, dt * 6);
    a.group.position.set(a.x, heightAt(a.x, a.z) + 0.02, a.z); a.group.rotation.y = a.h;
  }

  crab(a, dt, t, dc) {
    // crabs scuttle sideways along the sand, and dash off sideways faster if a car comes by
    a.t -= dt; if (a.t <= 0) { a.t = rnd(0.6, 2.5); a.side *= -1; a.pause = Math.random() < 0.4; }
    const sp = dc < 12 ? 0.05 : a.pause ? 0 : 0.008;
    a.ang += dt * sp * a.side;
    const [x, z] = islandPoint(a.ang, 198 + Math.sin(a.ang * 40) * 3);
    a.x = x; a.z = z;
    a.group.position.set(a.x, heightAt(a.x, a.z) + 0.02 + (sp ? Math.abs(Math.sin(t * 20)) * 0.03 : 0), a.z);
    a.group.rotation.y = a.ang + Math.PI / 2; // facing the sea, walking sideways
  }

  butterfly(a, dt, t) {
    a.ph += dt;
    a.x = a.cx + Math.sin(a.ph * 0.7) * 4 + Math.sin(a.ph * 1.9) * 1.2; a.z = a.cz + Math.cos(a.ph * 0.5) * 4;
    const y = heightAt(a.x, a.z) + 1.2 + Math.sin(a.ph * 2.3) * 0.5;
    a.group.position.set(a.x, y, a.z); a.group.rotation.y = a.ph * 0.6;
    const flap = Math.sin(t * 22 + a.cx) * 1.0;
    a.wings[0].rotation.z = flap; a.wings[1].rotation.z = -flap;
  }

  deer(a, dt, t, car, dc, cs) {
    // a car coming close (or fast) scares them: they bound away from it
    if (dc < 16 + cs * 0.6 && a.state !== 'flee') { a.state = 'flee'; a.t = rnd(2.5, 4); a.h = Math.atan2(a.x - car.x, a.z - car.z) + rnd(-0.4, 0.4); }
    a.t -= dt;
    if (a.t <= 0) {
      if (a.state === 'flee' || a.state === 'walk') { a.state = 'graze'; a.t = rnd(3, 8); }
      else { a.state = 'walk'; a.t = rnd(2, 5); const back = Math.hypot(a.x - a.home.x, a.z - a.home.z) > a.home.r; a.h = back ? Math.atan2(a.home.x - a.x, a.home.z - a.z) : a.h + rnd(-1.2, 1.2); }
    }
    const want = a.state === 'flee' ? (a.fox ? 9 : 11) : a.state === 'walk' ? (a.fox ? 2.6 : 1.6) : 0;
    a.speed += (want - a.speed) * Math.min(1, dt * 3);
    const nx = a.x + Math.sin(a.h) * a.speed * dt, nz = a.z + Math.cos(a.h) * a.speed * dt;
    if (inForest(nx, nz)) { a.x = nx; a.z = nz; } else { a.h += Math.PI * 0.6; if (a.state === 'walk') a.state = 'graze'; }
    a.phase += dt * (a.state === 'flee' ? 11 : 6);
    const bound = a.state === 'flee' ? Math.abs(Math.sin(a.phase)) * 0.55 : 0;
    a.group.position.set(a.x, heightAt(a.x, a.z) + bound, a.z);
    a.group.rotation.y = a.h;
    a.group.rotation.x = a.state === 'flee' ? Math.cos(a.phase) * 0.12 : 0;
    const swing = a.speed > 0.2 ? Math.sin(a.phase) * (a.state === 'flee' ? 0.8 : 0.35) : 0;
    a.legs.forEach((l, i) => { l.rotation.x = (a.state === 'flee' ? (i < 2 ? swing : -swing) : (i === 0 || i === 3 ? swing : -swing)); });
    // grazing: head goes down to the grass now and then
    const graze = a.state === 'graze' ? Math.max(0, Math.sin(t * 0.7 + a.x)) : 0;
    a.neck.rotation.x += ((graze > 0.3 ? 1.5 : a.state === 'flee' ? -0.15 : 0) - a.neck.rotation.x) * Math.min(1, dt * 3);
  }

  bunny(a, dt, t, car, dc, cs) {
    if (dc < 11 + cs * 0.3 && a.state !== 'flee') { a.state = 'flee'; a.t = rnd(1.5, 2.5); a.h = Math.atan2(a.x - car.x, a.z - car.z) + rnd(-0.6, 0.6); }
    a.t -= dt;
    if (a.t <= 0) {
      if (a.state === 'sit') { a.state = 'hop'; a.t = rnd(0.8, 2); const back = Math.hypot(a.x - a.home.x, a.z - a.home.z) > a.home.r; a.h = back ? Math.atan2(a.home.x - a.x, a.home.z - a.z) : a.h + rnd(-1.5, 1.5); }
      else { a.state = 'sit'; a.t = rnd(1.5, 4); }
    }
    let y = 0;
    if (a.state !== 'sit') {
      const sp = a.state === 'flee' ? (a.squirrel ? 8 : 7) : (a.squirrel ? 3.2 : 2.2);
      a.hop += dt * (a.state === 'flee' ? 7 : 4.5);
      const nx = a.x + Math.sin(a.h) * sp * dt, nz = a.z + Math.cos(a.h) * sp * dt;
      const dHome = Math.hypot(nx - a.home.x, nz - a.home.z);
      if (dHome > 5.5 && dHome < a.home.r + 6) { a.x = nx; a.z = nz; } else a.h += Math.PI * 0.7; // stay in the park, out of the fountain
      y = Math.abs(Math.sin(a.hop)) * (a.state === 'flee' ? 0.6 : 0.35);
    } else a.hop = 0;
    a.group.position.set(a.x, heightAt(a.x, a.z) + 0.12 + y * (a.squirrel ? 0.5 : 1), a.z);
    a.group.rotation.y = a.h;
    a.head.rotation.x = a.state === 'sit' ? Math.sin(t * 9 + a.x) * 0.06 : -0.15; // sniffing
  }

  duck(a, dt, t) {
    a.ang += dt * 0.12 * a.dir;
    a.x = LAKE.x + Math.cos(a.ang) * a.lane; a.z = LAKE.z + Math.sin(a.ang) * a.lane;
    a.h = Math.atan2(-Math.sin(a.ang), Math.cos(a.ang)) ; // facing along the circle
    a.group.position.set(a.x, (LAKE.water ?? LAKE.y) + 0.02 + Math.sin(t * 2 + a.ang * 5) * 0.03, a.z);
    a.group.rotation.y = a.h;
    a.head.rotation.x = Math.max(0, Math.sin(t * 1.3 + a.ang * 7)) > 0.97 ? 0.9 : 0; // a quick dip
  }

  dolphin(a, dt, t) {
    // swim in a big lazy circle; every few seconds leap out of the water in an arc
    a.ang += dt * 0.35;
    a.x = a.cx + Math.cos(a.ang) * a.rad; a.z = a.cz + Math.sin(a.ang) * a.rad;
    a.h = Math.atan2(-Math.sin(a.ang), Math.cos(a.ang));
    a.jumpT -= dt;
    const J = 1.3; // seconds in the air
    let y = RIVER.water - 1.2, pitch = 0;
    if (a.jumpT < J && a.jumpT > 0) {
      const k = 1 - a.jumpT / J; // 0 → 1 over the leap
      y = RIVER.water - 0.6 + Math.sin(k * Math.PI) * 3.2;
      pitch = (k - 0.5) * 2.2;
    } else if (a.jumpT <= 0) a.jumpT = rnd(3, 7);
    a.group.position.set(a.x, y, a.z);
    a.group.rotation.set(pitch, a.h, 0, 'YXZ');
    a.group.userData.fluke.rotation.x = Math.sin(t * 8) * 0.3;
  }
}
