// The player's house on the Home lot: tiers, add-ons, garage stalls and parked cars.
import * as THREE from 'three';
import { HOUSES } from './data.js';
import { buildCarMesh } from './car.js';

const lam = (c, e = {}) => new THREE.MeshLambertMaterial({ color: c, ...e });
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

export function buildHouse(tier, color, addons) {
  const g = new THREE.Group();
  const wall = lam(color);
  const roofM = lam('#8d4a3b');
  const door = lam('#6d4c41');
  const key = HOUSES[tier].key;
  let footprint = { w: 6, d: 6 };
  if (key === 'tent') {
    const tent = new THREE.Mesh(new THREE.ConeGeometry(3.4, 3.6, 4), lam('#ef8354', { flatShading: true }));
    tent.rotation.y = Math.PI / 4; tent.position.y = 1.8; tent.castShadow = true; g.add(tent);
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1, 6), lam('#ff9800', { emissive: '#ff5722' }));
    fire.position.set(4, 0.5, 2.5); g.add(fire);
    footprint = { w: 6, d: 6 };
  } else if (key === 'cabin') {
    g.add(box(8, 3.4, 6, lam('#a1673f'), 0, 1.7, 0));
    const r = gableRoof(8, 6, 2.4, roofM); r.position.y = 3.4; g.add(r);
    g.add(box(1.3, 2.2, 0.2, door, 0, 1.1, 3.05));
    windowRow(g, 8, 2, 3, 2);
    footprint = { w: 8, d: 6 };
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
  // Add-ons in the yard
  if (addons.treehouse) {
    const tx = -15, tz = -8;
    g.add(box(0.8, 6, 0.8, lam('#7a5230'), tx, 3, tz));
    const top = new THREE.Mesh(new THREE.IcosahedronGeometry(3.2, 0), lam('#3f9b4b', { flatShading: true })); top.position.set(tx, 8, tz); g.add(top);
    g.add(box(3, 2, 3, lam('#c58b4c'), tx, 6, tz + 0.5));
    const tr = gableRoof(3, 3, 1.2, roofM); tr.position.set(tx, 7, tz + 0.5); g.add(tr);
  }
  if (addons.pool) {
    const px = 13, pz = -9;
    g.add(box(8, 0.3, 5, lam('#e0e0e0'), px, 0.15, pz));
    const water = new THREE.Mesh(new THREE.BoxGeometry(7, 0.32, 4), lam('#29b6f6', { emissive: '#01579b' }));
    water.position.set(px, 0.2, pz); g.add(water);
  }
  return { group: g, footprint };
}

// Stall positions in the driveway area, beside the pad.
export function stallSpots(cx, cz, count) {
  const spots = [];
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const k = Math.floor(i / 2);
    spots.push({ x: cx + side * (13 + k * 6.5), z: cz + 14 });
  }
  return spots;
}

export function buildParkedCars(save, cx, cz, totalStalls) {
  const g = new THREE.Group();
  const spots = stallSpots(cx, cz, totalStalls);
  const others = Object.keys(save.cars).filter((k) => k !== save.activeCar);
  others.slice(0, spots.length).forEach((k, i) => {
    const m = buildCarMesh(k, save.cars[k].paint);
    m.group.position.set(spots[i].x, 0, spots[i].z);
    m.group.rotation.y = Math.PI; // nose to the house
    g.add(m.group);
  });
  // stall outlines
  for (const s of spots) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(4, 6.5), lam('#cfd8dc', { transparent: true, opacity: 0.35 }));
    line.rotation.x = -Math.PI / 2; line.position.set(s.x, 0.04, s.z); g.add(line);
  }
  return g;
}
