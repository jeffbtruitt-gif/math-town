// The Heights: the raised residential west side of the island. Winding two-lane roads follow
// the ground, with cul-de-sacs, street lamps, houses on their own levelled lots, gardens and
// trees, and the player's home lot at the top.
import * as THREE from 'three';
import { HROADS, JUNCTIONS, LOTS, HROAD_HALF, BULB_R, HOME_LOT, HOME_Y, terrainY, highRoadDist, islandD, ISLAND, GRID_WEST, RIVER } from './terrain.js';

const LIFT = 0.07; // road surface sits just above the levelled ground

// A strip that follows a list of centerline samples, from offset a to offset b across the road.
function strip(samples, a, b, lift, closed, uvScale = 14) {
  const P = [], U = [], I = [];
  const n = samples.length;
  for (let i = 0; i < n; i++) {
    const s = samples[i];
    const nx = -s.tz, nz = s.tx; // left of travel
    for (const [k, off] of [[0, a], [1, b]]) {
      const x = s.x + nx * off, z = s.z + nz * off;
      P.push(x, terrainY(x, z) + lift, z);
      U.push(k, s.d / uvScale);
    }
  }
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const j = (i + 1) % n;
    const p0 = i * 2, p1 = i * 2 + 1, q0 = j * 2, q1 = j * 2 + 1;
    I.push(p0, q0, p1, p1, q0, q1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  // make sure the strip faces up whichever way the road was drawn
  const nrm = g.attributes.normal;
  if (nrm.getY(0) < 0) { const idx = g.index.array; for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.computeVertexNormals(); }
  return g;
}
const nearJunction = (x, z, r) => JUNCTIONS.some(([jx, jz]) => Math.hypot(x - jx, z - jz) < r);

export function buildHeights(ctx) {
  const { scene, B, M, mat, texMat, normalOnly, rng, foliage, prop, colliders, plantSpots, placeHouse, labelSprite, beacons, STATIONS } = ctx;
  const grassSpots = [];

  // ---- Road surfaces ----
  const asphalt = texMat('roadZ', 1, 1);
  asphalt.normalMap = normalOnly('asphalt_02', HROAD_HALF * 2 / 3, 14 / 3); asphalt.normalScale.set(0.7, 0.7);
  asphalt.polygonOffset = true; asphalt.polygonOffsetFactor = -2; asphalt.polygonOffsetUnits = -2;
  const lineMat = (c) => { const m = mat(c); m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -4; return m; };
  const white = lineMat('#f2f2ee'), yellow = lineMat('#f5d042');
  const roadGeos = [], whiteGeos = [], yellowGeos = [];
  HROADS.forEach((r, ri) => {
    const S = r.samples;
    roadGeos.push(strip(S, -HROAD_HALF, HROAD_HALF, LIFT + ri * 0.004, r.closed));
    // markings: edge lines and a dashed center line, left off where roads meet
    let run = [];
    const flush = (list, a, b, out) => { if (list.length > 1) out.push(strip(list, a, b, LIFT + 0.03, false, 1)); };
    for (const side of [1, -1]) {
      run = [];
      for (const s of S) {
        if (nearJunction(s.x, s.z, 10)) { flush(run, side * (HROAD_HALF - 0.55), side * (HROAD_HALF - 0.35), whiteGeos); run = []; continue; }
        run.push(s);
      }
      flush(run, side * (HROAD_HALF - 0.55), side * (HROAD_HALF - 0.35), whiteGeos);
    }
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      if (Math.floor(s.d / 4) % 2 || nearJunction(s.x, s.z, 13)) continue;
      const seg = [s]; let j = i + 1;
      while (j < S.length && Math.floor(S[j].d / 4) % 2 === 0 && S[j].d - s.d < 4) seg.push(S[j++]);
      if (j < S.length) seg.push(S[j]);
      flush(seg, -0.12, 0.12, yellowGeos);
      i = j;
    }
    // cul-de-sac: a round turning circle at the end
    if (r.bulb) {
      const e = S[S.length - 1];
      const cg = new THREE.CircleGeometry(BULB_R, 36); cg.rotateX(-Math.PI / 2);
      const p = cg.attributes.position, uv = cg.attributes.uv;
      for (let k = 0; k < p.count; k++) { const x = p.getX(k) + e.x, z = p.getZ(k) + e.z; p.setXYZ(k, x, terrainY(x, z) + LIFT + 0.01, z); uv.setXY(k, x / 14, z / 14); }
      cg.computeVertexNormals();
      roadGeos.push(cg);
      // a little island of palms in the middle
      const ry = terrainY(e.x, e.z);
      B.add(new THREE.CylinderGeometry(3.2, 3.4, 0.35, 24), 'stone', M.stone, { x: e.x, y: ry + 0.2, z: e.z });
      foliage.add('palm', e.x, e.z, ry + 0.3, 0.9);
      colliders.push({ minX: e.x - 3, maxX: e.x + 3, minZ: e.z - 3, maxZ: e.z + 3 });
    }
  });
  const merge = (list, m, name) => {
    for (const g of list) { if (!g.index) continue; }
    const geos = list.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; });
    for (const g of geos) {
      const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.name = name; scene.add(mesh);
    }
  };
  merge(roadGeos, asphalt, 'heights-road');
  merge(whiteGeos, white, 'heights-lines');
  merge(yellowGeos, yellow, 'heights-lines');

  // ---- Street lamps along the roads ----
  HROADS.forEach((r) => {
    const S = r.samples;
    let side = 1;
    for (let i = 6; i < S.length - 3; i += 21) {
      const s = S[i];
      if (nearJunction(s.x, s.z, 16)) continue;
      const nx = -s.tz * side, nz = s.tx * side;
      const px = s.x + nx * (HROAD_HALF + 1.6), pz = s.z + nz * (HROAD_HALF + 1.6), y = terrainY(px, pz);
      B.add(new THREE.CylinderGeometry(0.26, 0.32, 0.6, 12), 'pole', M.pole, { x: px, y: y + 0.3, z: pz });
      B.add(new THREE.CylinderGeometry(0.09, 0.16, 6.0, 10), 'pole', M.pole, { x: px, y: y + 3.2, z: pz });
      const arm = new THREE.QuadraticBezierCurve3(new THREE.Vector3(px, y + 6.1, pz), new THREE.Vector3(px - nx * 0.2, y + 6.9, pz - nz * 0.2), new THREE.Vector3(px - nx * 1.8, y + 6.7, pz - nz * 1.8));
      B.add(new THREE.TubeGeometry(arm, 10, 0.07, 8, false), 'pole', M.pole, {});
      const hx = px - nx * 2.1, hz = pz - nz * 2.1, ry = Math.atan2(nx, nz);
      B.add(new THREE.SphereGeometry(0.5, 14, 8), 'pole', M.pole, { x: hx, y: y + 6.68, z: hz, ry, sx: 0.75, sy: 0.32, sz: 1.5 });
      B.add(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 14), 'lamp', M.lamp, { x: hx, y: y + 6.55, z: hz, ry, sx: 0.8, sz: 1.45 });
      colliders.push({ minX: px - 0.35, maxX: px + 0.35, minZ: pz - 0.35, maxZ: pz + 0.35 });
      side = -side;
    }
  });

  // ---- Houses ----
  for (const l of LOTS) {
    const y = terrainY(l.x, l.z);
    placeHouse(scene, B, rng, l.x, y, l.z, l.ry, colliders);
    // a driveway from the road to the house
    const fx = Math.sin(l.ry), fz = Math.cos(l.ry);
    const dl = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 9), mat('#a7a39b'));
    const dx = l.x + fx * 11 + Math.cos(l.ry) * 3.2, dz = l.z + fz * 11 - Math.sin(l.ry) * 3.2;
    const g = dl.geometry; g.rotateX(-Math.PI / 2); g.rotateY(l.ry);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k) + dx, z = p.getZ(k) + dz; p.setXYZ(k, x, terrainY(x, z) + 0.06, z); }
    g.computeVertexNormals(); dl.receiveShadow = true; scene.add(dl);
    // garden: a tree or palm, shrubs and flowers
    const side = rng() < 0.5 ? -1 : 1;
    const tx = l.x + Math.cos(l.ry) * side * 8 + fx * 4, tz = l.z - Math.sin(l.ry) * side * 8 + fz * 4;
    foliage.add(rng() < 0.5 ? 'palm' : rng() < 0.4 ? 'flower' : 'broad', tx, tz, terrainY(tx, tz) - 0.1, 0.8 + rng() * 0.3);
    for (let k = 0; k < 3; k++) {
      const a = l.ry + (rng() - 0.5) * 2.4, r = 6.5 + rng() * 2;
      const bx = l.x + Math.sin(a) * r, bz = l.z + Math.cos(a) * r;
      foliage.add('bush', bx, bz, terrainY(bx, bz), 0.6 + rng() * 0.3);
    }
    plantSpots.push([l.x - Math.sin(l.ry) * 5, l.z - Math.cos(l.ry) * 5, terrainY(l.x, l.z)]);
    if (rng() < 0.3) prop('picnic', l.x - fx * 8, terrainY(l.x - fx * 8, l.z - fz * 8), l.z - fz * 8, l.ry);
  }

  // ---- The player's home lot ----
  const home = STATIONS.find((s) => s.type === 'home');
  {
    const { x: cx, z: cz } = HOME_LOT, y = HOME_Y;
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(18, 26), texMat('lot', 2, 3));
    lot.rotation.x = -Math.PI / 2; lot.position.set(home.pad.x, y + 0.14, cz + 17); lot.receiveShadow = true; scene.add(lot);
    const ring = new THREE.Mesh(new THREE.RingGeometry(home.pad.r - 0.8, home.pad.r, 40), mat(home.color, { side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(home.pad.x, y + 0.17, home.pad.z); scene.add(ring);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(home.pad.r - 0.8, 40), mat(home.color, { transparent: true, opacity: 0.25 }));
    glow.rotation.x = -Math.PI / 2; glow.position.set(home.pad.x, y + 0.16, home.pad.z); scene.add(glow);
    home.glow = glow;
    const label = labelSprite(`${home.icon} ${home.name}`, '#ffffff', '#1b1b1b', 1.1);
    label.position.set(cx, y + 16, cz - 4); scene.add(label);
    beacons.push({ st: home, label });
    for (const [ox, oz] of [[-24, -18], [-24, 8], [24, -18], [24, 8], [-10, -24], [10, -24]]) foliage.add(rng() < 0.5 ? 'palm' : 'broad', cx + ox, cz + oz, y, 1);
    // a low stone wall round the back and sides of the lot
    for (const [x0, z0, x1, z1] of [[-22, -21, 22, -21], [-22, -21, -22, 12], [22, -21, 22, 12]]) {
      const len = Math.hypot(x1 - x0, z1 - z0);
      B.box(x0 === x1 ? 0.5 : len, 0.9, x0 === x1 ? len : 0.5, 'stone', M.stone, { x: cx + (x0 + x1) / 2, y: y + 0.45, z: cz + (z0 + z1) / 2 });
    }
  }

  // ---- Trees, undergrowth and grass across the Heights ----
  const free = (x, z, m) => highRoadDist(x, z) > HROAD_HALF + m
    && !LOTS.some((l) => Math.hypot(l.x - x, l.z - z) < 11)
    && !(Math.abs(x - HOME_LOT.x) < 25 && Math.abs(z - HOME_LOT.z) < 31)
    && islandD(x, z) < ISLAND.town - 2 && !(Math.abs(z - RIVER.z) < RIVER.bank + 3 && x > RIVER.west - 12);
  for (let i = 0; i < 260; i++) {
    const x = GRID_WEST - 6 - rng() * 170, z = -175 + rng() * 350;
    if (!free(x, z, 5)) continue;
    const y = terrainY(x, z);
    foliage.add(rng() < 0.4 ? 'palm' : rng() < 0.2 ? 'flower' : 'broad', x, z, y - 0.1, 0.9 + rng() * 0.5);
  }
  for (let i = 0; i < 160; i++) {
    const x = GRID_WEST - 4 - rng() * 170, z = -175 + rng() * 350;
    if (free(x, z, 3)) plantSpots.push([x, z, terrainY(x, z)]);
  }
  for (let i = 0; i < 6000; i++) {
    const x = GRID_WEST - 2 - rng() * 175, z = -178 + rng() * 356;
    if (!free(x, z, 1.5)) continue;
    grassSpots.push([x, z, terrainY(x, z) + 0.02, 0.7 + rng() * 0.6]);
  }
  return { grassSpots };
}
