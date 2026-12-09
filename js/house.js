// The player's house on the Home lot: tiers, add-ons, garage stalls and parked cars.
import * as THREE from 'three';
import { singleTree } from './foliage.js';
import { HOUSES } from './data.js';
import { buildCarMesh } from './car.js';
import { cloneHouse } from './models.js';
import { pbrMat } from './textures.js';
import { PROPS } from './streetprops.js';

const lam = (c, e = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0, ...e });
const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true; return b; };

function gableRoof(w, d, h, m) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 - 0.5, 0); shape.lineTo(w / 2 + 0.5, 0); shape.lineTo(0, h); shape.lineTo(-w / 2 - 0.5, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d + 1, bevelEnabled: false });
  geo.translate(0, 0, -(d + 1) / 2);
  const r = new THREE.Mesh(geo, m); r.castShadow = true;
  return r;
}

function windowRow(g, w, y, zFront, count) {
  const m = lam('#a7d3f2');
  for (let i = 0; i < count; i++) {
    const x = -w / 2 + (w / (count + 1)) * (i + 1);
    g.add(box(1.4, 1.4, 0.15, m, x, y, zFront + 0.05));
  }
}

function addAddons(g, addons, roofM, mansion) {
  // Add-ons in the yard
  if (addons.treehouse) {
    const tx = mansion ? 18 : -15, tz = mansion ? -6 : -8;
    g.add(buildTreehouse(tx, tz, roofM));
  }
  if (addons.pool) {
    const px = 13, pz = -9;
    g.add(box(8, 0.3, 5, lam('#e0e0e0'), px, 0.15, pz));
    const water = new THREE.Mesh(new THREE.BoxGeometry(7, 0.32, 4), lam('#29b6f6', { emissive: '#01579b' }));
    water.position.set(px, 0.2, pz); g.add(water);
  }
}

// A real treehouse: a big oak, a plank deck round the trunk, a cabin with a shingle roof,
// railings, a ladder and a rope swing.
function plankTex(base) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d');
  for (let i = 0; i < 8; i++) { const l = 0.85 + Math.random() * 0.25; x.fillStyle = base; x.globalAlpha = 1; x.fillRect(0, i * 32, 256, 32); x.fillStyle = `rgba(0,0,0,${0.08 + Math.random() * 0.08})`; x.fillRect(0, i * 32 + 30, 256, 2); x.fillStyle = `rgba(255,255,255,${(l - 0.85) * 0.4})`; x.fillRect(0, i * 32, 256, 30); for (let k = 0; k < 40; k++) { x.fillStyle = `rgba(60,30,10,${Math.random() * 0.12})`; x.fillRect(Math.random() * 256, i * 32 + Math.random() * 30, 20 + Math.random() * 60, 1); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function shingleTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#5b3a29'; x.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 12; r++) for (let k = 0; k < 9; k++) { const off = (r % 2) * 14; x.fillStyle = `hsl(18, 35%, ${22 + Math.random() * 12}%)`; x.fillRect(k * 30 - off, r * 22, 28, 20); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function buildTreehouse(tx, tz) {
  const g = new THREE.Group(); g.position.set(tx, 0, tz);
  const tree = singleTree('broad', 4242); tree.scale.setScalar(1.75); g.add(tree);
  const planks = new THREE.MeshStandardMaterial({ map: plankTex('#9a6b43'), roughness: 0.85 });
  const wall = new THREE.MeshStandardMaterial({ map: plankTex('#b98552'), roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: '#4e3424', roughness: 0.9 });
  const roofM = new THREE.MeshStandardMaterial({ map: shingleTex(), roughness: 0.9 });
  const add = (geo, m, x, y, z, ry = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.y = ry; me.castShadow = true; me.receiveShadow = true; g.add(me); return me; };
  const Y = 4.2; // deck height
  // the deck and its support posts and braces
  add(new THREE.BoxGeometry(6, 0.3, 6), planks, 0.6, Y, 0.6);
  for (const [px, pz] of [[-2.2, -2.2], [3.4, -2.2], [-2.2, 3.4], [3.4, 3.4]]) {
    add(new THREE.CylinderGeometry(0.16, 0.18, Y, 8), dark, px, Y / 2, pz);
    const br = add(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 6), dark, (px + 0.6) / 2 + px / 4, Y - 0.9, (pz + 0.6) / 2 + pz / 4); br.lookAt(0.6, Y - 0.2, 0.6); br.rotateX(Math.PI / 2);
  }
  // the cabin
  add(new THREE.BoxGeometry(3.4, 2.4, 3.0), wall, 1.4, Y + 1.35, 1.2);
  const door = add(new THREE.BoxGeometry(0.9, 1.6, 0.08), dark, 1.0, Y + 0.95, 2.74);
  for (const [wx, wz, ry] of [[2.2, 2.72, 0], [-0.32, 1.2, Math.PI / 2], [3.12, 1.2, Math.PI / 2]]) {
    add(new THREE.BoxGeometry(0.8, 0.7, 0.06), new THREE.MeshStandardMaterial({ color: '#7fb6d6', roughness: 0.1, metalness: 0.3 }), wx, Y + 1.6, wz, ry);
    add(new THREE.BoxGeometry(0.95, 0.1, 0.12), dark, wx, Y + 1.2, wz, ry);
  }
  // shingle roof (two slopes and gable ends)
  for (const s of [-1, 1]) { const r = add(new THREE.BoxGeometry(3.9, 0.12, 2.0), roofM, 1.4, Y + 3.05, 1.2 + s * 0.85); r.rotation.x = s * 0.62; }
  const gab = new THREE.Shape(); gab.moveTo(-1.5, 0); gab.lineTo(1.5, 0); gab.lineTo(0, 1.05); gab.closePath();
  for (const s of [-1, 1]) { const gm = add(new THREE.ShapeGeometry(gab), wall, 1.4 + s * 1.7, Y + 2.55, 1.2, Math.PI / 2); gm.material = wall; }
  // railing round the open sides of the deck
  const rail = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0); add(new THREE.BoxGeometry(0.1, 0.1, len), dark, (x0 + x1) / 2, Y + 1.0, (z0 + z1) / 2, a); for (let k = 0; k <= len; k += 0.6) add(new THREE.BoxGeometry(0.07, 0.85, 0.07), dark, x0 + (x1 - x0) * k / len, Y + 0.55, z0 + (z1 - z0) * k / len); };
  rail(-2.4, -2.4, 3.6, -2.4); rail(-2.4, -2.4, -2.4, 3.6); rail(3.6, -2.4, 3.6, 0.0);
  // a ladder up the front, and a rope swing hanging from a branch
  for (const s of [-0.35, 0.35]) add(new THREE.BoxGeometry(0.1, Y + 0.6, 0.1), dark, -0.2 + s, (Y + 0.6) / 2, 3.75);
  for (let k = 0.5; k < Y; k += 0.45) add(new THREE.BoxGeometry(0.8, 0.07, 0.09), planks, -0.2, k, 3.75);
  for (const s of [-0.35, 0.35]) add(new THREE.CylinderGeometry(0.025, 0.025, 4.4, 4), new THREE.MeshStandardMaterial({ color: '#c9b48a' }), -3.6 + s, 3.4, -1.0);
  add(new THREE.BoxGeometry(0.95, 0.08, 0.35), planks, -3.6, 1.2, -1.0);
  return g;
}

// Canvas for the tent: nylon with stitched seams.
function tentTexture(base, seam) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  x.strokeStyle = seam; x.lineWidth = 3; x.setLineDash([6, 4]);
  for (const v of [64, 128, 192]) { x.beginPath(); x.moveTo(v, 0); x.lineTo(v, 256); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// A ridge tent with a rain fly, open door flaps, guy ropes, and a little campsite in front.
function buildTent(g) {
  const W = 3.4, H = 2.3, L = 4.4;
  const body = new THREE.MeshStandardMaterial({ map: tentTexture('#e8763c', 'rgba(120,40,10,0.6)'), roughness: 0.85, side: THREE.DoubleSide });
  const fly = new THREE.MeshStandardMaterial({ map: tentTexture('#3d6b4f', 'rgba(10,30,15,0.6)'), roughness: 0.8, side: THREE.DoubleSide });
  const shape = new THREE.Shape(); shape.moveTo(-W / 2, 0); shape.lineTo(W / 2, 0); shape.lineTo(0, H); shape.closePath();
  const prism = new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false }); prism.translate(0, 0, -L / 2);
  const tent = new THREE.Mesh(prism, body); tent.castShadow = true; tent.receiveShadow = true; g.add(tent);
  // the dark doorway on the front
  const door = new THREE.Shape(); door.moveTo(-0.85, 0); door.lineTo(0.85, 0); door.lineTo(0, 1.7); door.closePath();
  const dm = new THREE.Mesh(new THREE.ShapeGeometry(door), new THREE.MeshStandardMaterial({ color: '#2a1a12', roughness: 1 }));
  dm.position.z = L / 2 + 0.01; g.add(dm);
  // door flaps tied back
  for (const s of [-1, 1]) {
    const f = new THREE.Shape(); f.moveTo(0, 0); f.lineTo(s * 0.85, 0); f.lineTo(0, 1.7); f.closePath();
    const fm = new THREE.Mesh(new THREE.ShapeGeometry(f), body); fm.position.set(s * 0.85, 0, L / 2 + 0.02); fm.rotation.y = s * 1.1; g.add(fm);
  }
  // rain fly over the ridge, a bit longer than the tent
  const slope = Math.hypot(W / 2 + 0.35, H + 0.12);
  const ang = Math.atan2(H + 0.12, W / 2 + 0.35);
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(slope, 0.04, L + 0.9), fly);
    p.position.set(s * (W / 2 + 0.35) / 2, (H + 0.12) / 2 - 0.05, 0); p.rotation.z = -s * ang; p.castShadow = true; g.add(p);
  }
  // poles at each end and guy ropes to stakes
  const metal = lam('#9aa0a6', { metalness: 0.6, roughness: 0.4 }), rope = lam('#e8e2c8');
  for (const z of [-L / 2 - 0.42, L / 2 + 0.42]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, H + 0.35, 6), metal); pole.position.set(0, (H + 0.35) / 2, z); g.add(pole);
    const top = new THREE.Vector3(0, H + 0.3, z), stake = new THREE.Vector3(0, 0.05, z + Math.sign(z) * 1.6);
    const len = top.distanceTo(stake), mid = top.clone().add(stake).multiplyScalar(0.5);
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 4), rope); r.position.copy(mid);
    r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), stake.clone().sub(top).normalize()); g.add(r);
  }
  for (const s of [-1, 1]) for (const z of [-L / 3, L / 3]) {
    const top = new THREE.Vector3(s * (W / 2 + 0.3), 0.15, z), stake = new THREE.Vector3(s * (W / 2 + 1.1), 0.05, z);
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, top.distanceTo(stake), 4), rope);
    r.position.copy(top.clone().add(stake).multiplyScalar(0.5)); r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), stake.clone().sub(top).normalize()); g.add(r);
  }
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, 0.04, L + 0.4), lam('#4a4f57')); sheet.position.y = 0.02; g.add(sheet);
  // the campsite: fire pit with flames, folding stools and a lantern (Poly Haven), or simple stand-ins
  const fx = 0.5, fz = L / 2 + 3.2;
  if (PROPS.firepit) { const p = PROPS.firepit.clone(); p.position.set(fx, 0, fz); g.add(p); }
  const flame = new THREE.Group(); flame.name = 'flames';
  for (const [r, h, c] of [[0.35, 1.0, '#ff7a1a'], [0.22, 1.35, '#ffb020'], [0.12, 0.9, '#fff1a8']]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.6, transparent: true, opacity: 0.85, depthWrite: false }));
    f.position.y = 0.25 + h / 2; flame.add(f);
  }
  for (let i = 0; i < 3; i++) { const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.8, 6), lam('#5b3a24')); log.rotation.set(Math.PI / 2 - 0.5, i * 2.1, 0); log.position.y = 0.3; flame.add(log); }
  flame.position.set(fx, 0, fz); g.add(flame);
  if (PROPS.stool) for (const [ox, oz, ry] of [[-1.5, 0.4, 0.9], [1.7, 0.9, -1.1]]) { const s = PROPS.stool.clone(); s.position.set(fx + ox, 0, fz + oz); s.rotation.y = ry; g.add(s); }
  if (PROPS.lantern) { const l = PROPS.lantern.clone(); l.position.set(W / 2 + 0.3, 0, L / 2 + 0.6); g.add(l); }
  g.userData.flames = flame;
}

// The Cabin: a classic A-frame. A steep dark roof that comes right down to the ground, a big triangle
// of windows across the front that glows warm at night, a wooden deck with railings, and a stone chimney.
function buildAFrame(g) {
  const W = 9, H = 8.2, D = 7, base = 0.45, z0 = -2.2; // width at the ground, ridge height, depth, foundation, centre of the A
  const roofM = lam('#2f3439', { roughness: 0.6, metalness: 0.3 });
  const trimM = lam('#e9e1d3');
  const woodM = pbrMat('weathered_plank_siding', 2, 2, { color: new THREE.Color('#b9875a') });
  const deckM = lam('#a0714a');
  const glassM = new THREE.MeshStandardMaterial({ color: '#6f9bbd', emissive: '#ffcf87', emissiveIntensity: 0.12, roughness: 0.04, metalness: 0.55 }); // sky-blue glass with a cosy glow inside
  const stoneM = lam('#8b8680', { roughness: 0.95 });
  // stone foundation
  g.add(box(W + 0.4, base, D + 0.2, stoneM, 0, base / 2, z0));
  // the two roof slabs, meeting at the ridge, running past the walls front and back
  const half = W / 2 + 0.35, slope = Math.atan2(H, half), len = Math.hypot(H, half) + 0.3;
  for (const sx of [-1, 1]) {
    const slab = box(len, 0.35, D + 1.4, roofM, sx * half / 2, base + H / 2 - 0.05, z0);
    slab.rotation.z = -sx * slope; g.add(slab);
    // white trim along the front and back edges of the roof
    for (const ez of [D / 2 + 0.72, -D / 2 - 0.72]) { const t = box(len, 0.42, 0.14, trimM, sx * half / 2, base + H / 2 - 0.05, z0 + ez); t.rotation.z = -sx * slope; g.add(t); }
  }
  g.add(box(0.5, 0.5, D + 1.5, roofM, 0, base + H + 0.05, z0)); // ridge cap
  // triangle walls: back is wood, front is mostly glass in a wood frame
  const tri = (w, h) => { const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, h); sh.lineTo(-w / 2, 0); return sh; };
  const wallGeo = (w, h, t) => new THREE.ExtrudeGeometry(tri(w, h), { depth: t, bevelEnabled: false });
  const back = new THREE.Mesh(wallGeo(W - 0.2, H - 0.2, 0.25), woodM); back.position.set(0, base, z0 - D / 2); back.castShadow = back.receiveShadow = true; g.add(back);
  const front = new THREE.Mesh(wallGeo(W - 0.2, H - 0.2, 0.25), woodM); front.position.set(0, base, z0 + D / 2 - 0.25); front.castShadow = true; g.add(front);
  const glass = new THREE.Mesh(wallGeo(W - 2.2, H - 2.0, 0.1), glassM); glass.position.set(0, base + 0.35, z0 + D / 2 + 0.02); g.add(glass);
  // window frame: posts and cross beams, cut to the triangle
  const gw = W - 2.2, gh = H - 2.0, gy = base + 0.35, fz = z0 + D / 2 + 0.14;
  for (const x of [-gw / 4, 0, gw / 4]) { const h = gh * (1 - Math.abs(x) / (gw / 2)); g.add(box(0.16, h, 0.12, trimM, x, gy + h / 2, fz)); }
  for (const y of [2.7, 5.0]) { const w = gw * (1 - (y - 0.35) / gh); if (w > 0.4) g.add(box(w, 0.16, 0.12, trimM, 0, gy + y - 0.35, fz)); }
  // front door in the middle of the glass
  g.add(box(1.4, 2.4, 0.14, lam('#5d3a22'), 0, base + 1.2, fz + 0.02));
  g.add(box(0.12, 0.12, 0.1, lam('#d4af37', { metalness: 0.8, roughness: 0.3 }), 0.5, base + 1.2, fz + 0.1));
  // a warm light over the door
  g.add(box(0.35, 0.35, 0.35, lam('#fff3c4', { emissive: '#ffcc66', emissiveIntensity: 1.2 }), 0, base + 2.85, fz + 0.2));
  // wooden deck across the front with railings and steps down the middle
  const dz0 = z0 + D / 2, dd = 3.2, dzc = dz0 + dd / 2;
  g.add(box(W + 0.4, 0.3, dd, deckM, 0, base - 0.05, dzc));
  for (let i = 0; i < 9; i++) g.add(box(0.03, 0.02, dd, lam('#6d4c33'), -W / 2 + 0.5 + i * (W - 1) / 8, base + 0.11, dzc));
  const rail = (x, z, w, d) => g.add(box(w, 0.1, d, trimM, x, base + 1.05, z));
  for (const sx of [-1, 1]) {
    rail(sx * (W / 2 + 0.1), dzc, 0.1, dd); // sides
    rail(sx * (W / 4 + 0.6), dz0 + dd, W / 2 - 1.0, 0.1); // front, with a gap for the steps
    for (const [x, z] of [[sx * (W / 2 + 0.1), dz0 + 0.2], [sx * (W / 2 + 0.1), dz0 + dd], [sx * 1.1, dz0 + dd]]) g.add(box(0.14, 1.1, 0.14, trimM, x, base + 0.5, z));
    for (let k = 1; k < 5; k++) g.add(box(0.05, 0.95, 0.05, trimM, sx * (W / 2 + 0.1), base + 0.5, dz0 + 0.2 + k * (dd - 0.2) / 5));
  }
  for (let k = 0; k < 2; k++) g.add(box(2.2, 0.15, 0.45, deckM, 0, base - 0.25 - k * 0.2, dz0 + dd + 0.25 + k * 0.45)); // steps
  // stone chimney coming up through the right-hand roof slope
  const cx = 2.1, cz = z0 - 1.2, roofY = base + H * (1 - cx / half);
  g.add(box(1.1, roofY + 1.6 - base, 1.1, stoneM, cx, base + (roofY + 1.6 - base) / 2, cz));
  g.add(box(1.3, 0.2, 1.3, lam('#5f5b56'), cx, roofY + 1.7, cz));
  // a little stack of firewood by the deck
  for (let i = 0; i < 6; i++) { const log = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.2, 8), lam(i % 2 ? '#7b5133' : '#8d5f3c')); log.rotation.z = Math.PI / 2; log.position.set(-W / 2 - 1.3, 0.2 + Math.floor(i / 3) * 0.33, z0 + 1.3 + (i % 3) * 0.36 + (i >= 3 ? 0.18 : 0)); log.castShadow = true; g.add(log); }
  return { w: W + 0.6, d: D + dd + 0.8 };
}

export function buildHouse(tier, color, addons) {
  const g = new THREE.Group();
  const wall = pbrMat('weathered_plank_siding', 3, 1.5, { color: new THREE.Color(color).multiplyScalar(1.9) });
  const roofM = pbrMat('clay_roof_tiles_02', 0.4, 0.4);
  const door = lam('#6d4c41');
  const key = HOUSES[tier].key;
  let footprint = { w: 6, d: 6 };
  if (key === 'tent') {
    buildTent(g);
    footprint = { w: 6, d: 6 };
  } else if (key === 'cabin') {
    footprint = buildAFrame(g);
  } else if (key === 'house') {
    g.add(box(12, 4.2, 8, wall, 0, 2.1, 0));
    const r = gableRoof(12, 8, 3.2, roofM); r.position.y = 4.2; g.add(r);
    g.add(box(1.5, 2.6, 0.2, door, 0, 1.3, 4.05));
    windowRow(g, 12, 2.4, 4, 4);
    g.add(box(0.9, 2.2, 0.9, lam('#9e9e9e'), 3.5, 6.2, -1)); // chimney
    footprint = { w: 12, d: 8 };
  } else if (key === 'twostory') {
    g.add(box(13, 7.6, 9, wall, 0, 3.8, 0));
    const r = gableRoof(13, 9, 3.4, roofM); r.position.y = 7.6; g.add(r);
    g.add(box(1.6, 2.7, 0.2, door, 0, 1.35, 4.55));
    windowRow(g, 13, 2.4, 4.5, 4);
    windowRow(g, 13, 5.8, 4.5, 4);
    g.add(box(5, 0.3, 2, lam('#ffffff'), 0, 3.2, 5.4)); // porch roof
    footprint = { w: 13, d: 9 };
  } else if (key === 'mansion' && cloneHouse('mansion')) {
    const m = cloneHouse('mansion');
    m.group.position.set(-5.5, 0, -2);
    g.add(m.group);
    const boxes = [{ x: -5.5, z: -2, w: m.size.x * 0.92, d: m.size.z * 0.92 }];
    // Garage with a door that tilts open when you drive up
    const gx = 14.5, gz = 6, gw = 10, gd = 8, gh = 4.6;
    const wallM = lam('#e8dcc8'), trim = lam('#6d4c41');
    g.add(box(0.4, gh, gd, wallM, gx - gw / 2, gh / 2, gz));
    g.add(box(0.4, gh, gd, wallM, gx + gw / 2, gh / 2, gz));
    g.add(box(gw, gh, 0.4, wallM, gx, gh / 2, gz - gd / 2));
    g.add(box(gw + 0.4, 0.8, 0.4, wallM, gx, gh - 0.4, gz + gd / 2)); // header above the door
    const gr = gableRoof(gw, gd, 2, roofM); gr.position.set(gx, gh, gz); g.add(gr);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(gw, gd), lam('#9e9e9e')); floor.rotation.x = -Math.PI / 2; floor.position.set(gx, 0.15, gz); g.add(floor);
    const light = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 0.4), lam('#fff8e1', { emissive: '#bfa760' })); light.position.set(gx, gh - 0.15, gz); g.add(light);
    const door = new THREE.Group();
    door.position.set(gx, gh - 0.8, gz + gd / 2 + 0.05); // hinge along the top of the opening
    const panel = box(gw - 0.6, gh - 0.8, 0.18, lam('#fafafa'), 0, -(gh - 0.8) / 2, 0);
    door.add(panel);
    for (let r = 0; r < 4; r++) door.add(box(gw - 0.6, 0.06, 0.24, lam('#cfd8dc'), 0, -0.5 - r * 0.9, 0));
    door.add(box(0.8, 0.1, 0.26, trim, 0, -(gh - 0.8) + 0.4, 0.02));
    g.add(door);
    boxes.push({ x: gx - gw / 2, z: gz, w: 0.6, d: gd }, { x: gx + gw / 2, z: gz, w: 0.6, d: gd }, { x: gx, z: gz - gd / 2, w: gw, d: 0.6 });
    // Big paved driveway from the street to the mansion and garage
    const paver = lam('#b9b2a6');
    const drive = new THREE.Mesh(new THREE.PlaneGeometry(34, 21), paver); drive.rotation.x = -Math.PI / 2; drive.position.set(3, 0.145, 20.5); drive.receiveShadow = true; g.add(drive);
    const cut = new THREE.Mesh(new THREE.PlaneGeometry(30, 3.4), paver); cut.rotation.x = -Math.PI / 2; cut.position.set(3, 0.13, 32.6); g.add(cut);
    for (const x of [-14, 20]) for (let z = 12; z <= 30; z += 6) {
      const lampPost = box(0.2, 2.2, 0.2, lam('#3c4047'), x, 1.1, z); g.add(lampPost);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), lam('#fff3c4', { emissive: '#c9a84a' })); bulb.position.set(x, 2.4, z); g.add(bulb);
    }
    addAddons(g, addons, roofM, true);
    return { group: g, footprint: { w: 0, d: 0 }, boxes, door, doorAt: { x: gx, z: gz + gd / 2 }, mansion: true };
  } else if (key === 'mansion') {
    g.add(box(18, 8, 11, wall, 0, 4, 0));
    g.add(box(7, 6, 9, wall, -10.5, 3, 0.5));
    g.add(box(7, 6, 9, wall, 10.5, 3, 0.5));
    const r = gableRoof(18, 11, 4, roofM); r.position.y = 8; g.add(r);
    for (const sx of [-10.5, 10.5]) { const wr = gableRoof(7, 9, 2.4, roofM); wr.position.set(sx, 6, 0.5); g.add(wr); }
    for (let i = -1; i <= 1; i += 2) g.add(box(0.8, 7, 0.8, lam('#ffffff'), i * 2.5, 3.5, 6.2));
    g.add(box(7, 0.5, 2.2, lam('#ffffff'), 0, 7.2, 6.2));
    g.add(box(2, 3, 0.2, door, 0, 1.5, 5.55));
    windowRow(g, 18, 2.6, 5.5, 5); windowRow(g, 18, 6, 5.5, 5);
    const gold = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), lam('#ffd54f', { emissive: '#6d5300' }));
    gold.position.set(0, 12.6, 0); g.add(gold);
    footprint = { w: 32, d: 11 };
  }
  addAddons(g, addons, roofM, false);
  return { group: g, footprint, boxes: [{ x: 0, z: 0, w: footprint.w, d: footprint.d }] };
}

// Stall positions in the driveway area, beside the pad.
export function stallSpots(cx, cz, count, mansion = false) {
  const spots = [];
  if (mansion) {
    // two inside the garage (noses out), the rest along the left of the driveway
    const fixed = [[12.2, -2, 0], [16.8, -2, 0], [-11, 12, Math.PI], [-16, 12, Math.PI], [-11, 4, Math.PI], [-16, 4, Math.PI]];
    for (let i = 0; i < Math.min(count, fixed.length); i++) spots.push({ x: cx + fixed[i][0], z: cz + fixed[i][1], rot: fixed[i][2] });
    return spots;
  }
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const k = Math.floor(i / 2);
    spots.push({ x: cx + side * (13 + k * 6.5), z: cz + 14, rot: Math.PI });
  }
  return spots;
}

export function buildParkedCars(save, cx, cz, totalStalls, mansion = false) {
  const g = new THREE.Group();
  const spots = stallSpots(cx, cz, totalStalls, mansion);
  const others = Object.keys(save.cars).filter((k) => k !== save.activeCar);
  others.slice(0, spots.length).forEach((k, i) => {
    const m = buildCarMesh(k, save.cars[k].paint);
    m.group.position.set(spots[i].x, 0, spots[i].z);
    m.group.rotation.y = spots[i].rot;
    g.add(m.group);
  });
  // stall outlines
  for (const s of spots) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(4, 6.5), lam('#cfd8dc', { transparent: true, opacity: 0.35 }));
    line.rotation.x = -Math.PI / 2; line.position.set(s.x, 0.04, s.z); g.add(line);
  }
  return g;
}
