// QUICK FIX: little drive-through repair garages just off the road around the edge of town. Drive through one with a
// damaged car and it's fixed on the spot, no waiting. It costs a bit more than the Repair shop (you pay for the speed),
// and the price depends on how damaged the car is and how fancy the car is.
import * as THREE from 'three';
import { heightAt, ROAD_HALF } from './terrain.js';
import { REPAIR } from './data.js';

// Garages just off the road around the edge of town: [x, z, fx, fz], where (fx, fz) points from the
// garage's open front toward the road. You only go in if you want to; the road stays clear.
export const QUICK_FIX = [
  [165.5, -90, -1, 0], [165.5, 0, -1, 0],
  [-60, -165.5, 0, 1], [120, -165.5, 0, 1],
  [-60, 165.5, 0, -1], [60, 165.5, 0, -1], [120, 165.5, 0, -1],
].map(([x, z, fx, fz], i) => ({ id: `qf${i}`, x, z, fx, fz }));

export const QUICK_FIX_MARKUP = 1.25; // a little more than the Repair shop, but instant

export function quickFixCost(carKey, damage) {
  return Math.max(1, Math.ceil(damage * (REPAIR.coinsPerPct[carKey] ?? 1) * QUICK_FIX_MARKUP));
}

function signTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
  for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#e53935' : '#ffffff'; x.beginPath(); x.moveTo(i * 40 - 20, 0); x.lineTo(i * 40 + 20, 0); x.lineTo(i * 40 - 20, 128); x.lineTo(i * 40 - 60, 128); x.fill(); }
  x.fillStyle = '#1b1f27'; x.beginPath(); x.roundRect(24, 14, 464, 100, 18); x.fill();
  x.fillStyle = '#ffd54f'; x.font = 'bold 64px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('🔧 QUICK FIX', 256, 66);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class QuickFix {
  constructor(scene, colliders) {
    const steel = new THREE.MeshStandardMaterial({ color: '#cfd8dc', metalness: 0.7, roughness: 0.35 });
    const red = new THREE.MeshStandardMaterial({ color: '#d32f2f', roughness: 0.45 });
    const sign = new THREE.MeshStandardMaterial({ map: signTex(), roughness: 0.5 });
    const floor = new THREE.MeshStandardMaterial({ color: '#37474f', roughness: 0.5 });
    const W = 10, L = 9, H = 5; // garage width (across the opening), depth, height
    const wallM = new THREE.MeshStandardMaterial({ color: '#eceff1', roughness: 0.8 });
    this.spots = QUICK_FIX.map((s) => {
      const y = heightAt(s.x, s.z);
      const g = new THREE.Group(); g.position.set(s.x, y, s.z); g.rotation.y = Math.atan2(s.fx, s.fz); scene.add(g); // local +z = the open front, toward the road
      const add = (geo, m, px, py, pz) => { const me = new THREE.Mesh(geo, m); me.position.set(px, py, pz); me.castShadow = true; me.receiveShadow = true; g.add(me); return me; };
      // floor, back wall and side walls, a red roof, and a big sign over the opening
      // drive-through: open at both ends, with a paved lane in and out
      const pad = add(new THREE.BoxGeometry(W, 0.1, L + 14), floor, 0, 0.05, -3.5); pad.castShadow = false;
      for (const sx of [-1, 1]) { add(new THREE.BoxGeometry(0.4, H, L), wallM, sx * W / 2, H / 2, 0); for (const ez of [-1, 1]) add(new THREE.BoxGeometry(0.5, H, 0.5), red, sx * W / 2, H / 2, ez * L / 2); }
      add(new THREE.BoxGeometry(W + 0.8, 0.5, L + 0.8), red, 0, H + 0.25, 0.2);
      add(new THREE.BoxGeometry(W + 0.9, 0.15, L + 0.9), steel, 0, H + 0.55, 0.2);
      for (const ez of [-1, 1]) { // a sign over each opening
        const sg = add(new THREE.PlaneGeometry(7, 1.75), sign, 0, H + 1.5, ez * (L / 2 + 0.2)); sg.castShadow = false; if (ez < 0) sg.rotation.y = Math.PI;
        add(new THREE.BoxGeometry(0.3, 1.2, 0.3), steel, -2.6, H + 0.9, ez * L / 2); add(new THREE.BoxGeometry(0.3, 1.2, 0.3), steel, 2.6, H + 0.9, ez * L / 2);
      }
      // tool rack and tyres hung on the side walls, up out of the way
      add(new THREE.BoxGeometry(0.1, 1.6, 4), new THREE.MeshStandardMaterial({ color: '#90a4ae' }), W / 2 - 0.26, 3.0, 0);
      for (let k = 0; k < 3; k++) { const t = add(new THREE.TorusGeometry(0.45, 0.2, 8, 16), new THREE.MeshStandardMaterial({ color: '#212121', roughness: 0.9 }), -W / 2 + 0.5, 3.2, -2 + k * 1.2); t.rotation.y = Math.PI / 2; }
      // light bar that glows green while fixing
      const barM = new THREE.MeshStandardMaterial({ color: '#455a64', emissive: '#00e676', emissiveIntensity: 0 });
      add(new THREE.BoxGeometry(W - 1, 0.18, 0.4), barM, 0, H - 0.2, 0);
      // robot arms that spin round while fixing
      const arms = [];
      for (const sx of [-1, 1]) {
        const arm = new THREE.Group(); arm.position.set(sx * (W / 2 - 0.6), H - 0.8, -0.5); g.add(arm);
        const a1 = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 2.2), steel); a1.position.z = 1.1; arm.add(a1);
        const tool = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.6, 8), red); tool.position.set(0, -0.3, 2.1); arm.add(tool);
        arms.push(arm);
      }
      // solid walls (the garage is turned in steps of 90 degrees, so its walls stay lined up with x and z)
      const toWorld = (lx, lz) => { const ry = g.rotation.y, c = Math.cos(ry), sn = Math.sin(ry); return [s.x + lx * c + lz * sn, s.z - lx * sn + lz * c]; };
      const wallBox = (lx0, lz0, lx1, lz1) => { const [ax, az] = toWorld(lx0, lz0), [bx, bz] = toWorld(lx1, lz1); colliders.push({ minX: Math.min(ax, bx), maxX: Math.max(ax, bx), minZ: Math.min(az, bz), maxZ: Math.max(az, bz) }); };
      wallBox(-W / 2 - 0.25, -L / 2 - 0.25, -W / 2 + 0.25, L / 2 + 0.25); wallBox(W / 2 - 0.25, -L / 2 - 0.25, W / 2 + 0.25, L / 2 + 0.25);
      return { ...s, y, g, barM, arms, inside: false, glow: 0, toLocal: (x, z) => { const ry = g.rotation.y, c = Math.cos(ry), sn = Math.sin(ry), dx = x - s.x, dz = z - s.z; return [dx * c - dz * sn, dx * sn + dz * c]; } };
    });
    // sparkle burst for when a car gets fixed
    const N = 160; this.N = N; this.p = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.life = new Float32Array(N);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    this.pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffe082', size: 0.35, transparent: true, depthWrite: false })); this.pts.frustumCulled = false; scene.add(this.pts);
    for (let i = 0; i < N; i++) this.p[i * 3 + 1] = -99;
    this.k = 0;
  }
  burst(x, y, z) {
    for (let j = 0; j < 80; j++) {
      const i = this.k; this.k = (this.k + 1) % this.N; const a = Math.random() * Math.PI * 2, up = 3 + Math.random() * 5;
      this.p.set([x, y + 1, z], i * 3); this.v.set([Math.cos(a) * 4, up, Math.sin(a) * 4], i * 3); this.life[i] = 0.8 + Math.random() * 0.5;
    }
  }
  // returns the spot the car just drove under (once per visit), or null
  update(dt, car) {
    let hit = null;
    for (const s of this.spots) {
      const [lx, lz] = s.toLocal(car.x, car.z);
      const inside = Math.abs(lx) < 4.3 && lz > -3.5 && lz < 3.5 && !car.boat && !car.air; // pulled into the bay
      if (inside && !s.inside) hit = s;
      s.inside = inside;
      s.glow = Math.max(0, s.glow - dt);
      s.barM.emissiveIntensity = s.glow > 0 ? 1.5 + Math.sin(s.glow * 30) * 0.8 : 0;
      for (const a of s.arms) a.rotation.y += dt * (s.glow > 0 ? 9 : 0.3);
    }
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt; const j = i * 3;
      if (this.life[i] <= 0) { this.p[j + 1] = -99; continue; }
      this.v[j + 1] -= 12 * dt; this.p[j] += this.v[j] * dt; this.p[j + 1] += this.v[j + 1] * dt; this.p[j + 2] += this.v[j + 2] * dt;
    }
    this.pts.geometry.attributes.position.needsUpdate = true;
    return hit;
  }
  celebrate(s, car) { s.glow = 1.2; this.burst(car.x, car.y || s.y, car.z); }
}
