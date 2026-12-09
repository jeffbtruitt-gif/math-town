// QUICK FIX: drive-through repair canopies over roads all around town. Drive under one with a damaged
// car and it's fixed on the spot, no waiting. It costs a bit more than the Repair shop (you pay for the speed),
// and the price depends on how damaged the car is and how fancy the car is.
import * as THREE from 'three';
import { heightAt, ROAD_HALF } from './terrain.js';
import { REPAIR } from './data.js';

// [x, z, which way the road runs]: 0 = north-south road, 1 = east-west road
export const QUICK_FIX = [
  [150, 120, 0], [-90, 120, 0], [30, 120, 0], [-90, -120, 0], [150, -60, 0],
  [120, -90, 1], [-60, 90, 1], [60, 30, 1], [-60, -150, 1], [0, 150, 1],
].map(([x, z, ew], i) => ({ id: `qf${i}`, x, z, ew: !!ew }));

export const QUICK_FIX_MARKUP = 1.5; // 50% more than the Repair shop, but instant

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
    const W = ROAD_HALF * 2 + 2.4, L = 9, H = 6.2; // width across the road, length along it, height
    this.spots = QUICK_FIX.map((s) => {
      const y = heightAt(s.x, s.z);
      const g = new THREE.Group(); g.position.set(s.x, y, s.z); g.rotation.y = s.ew ? Math.PI / 2 : 0; scene.add(g);
      const add = (geo, m, px, py, pz) => { const me = new THREE.Mesh(geo, m); me.position.set(px, py, pz); me.castShadow = true; me.receiveShadow = true; g.add(me); return me; };
      // four posts on the sidewalks, a red roof over the road
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.25, 0.3, H, 10), steel, sx * W / 2, H / 2, sz * (L / 2 - 0.5));
        const px = s.ew ? s.x + sz * (L / 2 - 0.5) : s.x + sx * W / 2, pz = s.ew ? s.z + sx * W / 2 : s.z + sz * (L / 2 - 0.5);
        colliders.push({ minX: px - 0.35, maxX: px + 0.35, minZ: pz - 0.35, maxZ: pz + 0.35, soft: true });
      }
      add(new THREE.BoxGeometry(W + 1, 0.6, L), red, 0, H + 0.3, 0);
      add(new THREE.BoxGeometry(W + 1.3, 0.2, L + 0.3), steel, 0, H + 0.7, 0);
      // signs facing both ways along the road
      for (const sz of [-1, 1]) { const p = add(new THREE.PlaneGeometry(7, 1.75), sign, 0, H + 1.9, sz * (L / 2 - 0.4)); p.rotation.y = sz > 0 ? 0 : Math.PI; p.castShadow = false; }
      add(new THREE.BoxGeometry(0.3, 1.3, 0.3), steel, -2.4, H + 1, 0); add(new THREE.BoxGeometry(0.3, 1.3, 0.3), steel, 2.4, H + 1, 0);
      // a dark service pad on the road and a light bar that glows green while fixing
      const pad = add(new THREE.BoxGeometry(W - 2.4, 0.04, L - 1), floor, 0, 0.06, 0); pad.castShadow = false;
      const barM = new THREE.MeshStandardMaterial({ color: '#455a64', emissive: '#00e676', emissiveIntensity: 0 });
      add(new THREE.BoxGeometry(W - 2, 0.18, 0.4), barM, 0, H - 0.1, 0);
      // robot arms that spin round while fixing
      const arms = [];
      for (const sx of [-1, 1]) {
        const arm = new THREE.Group(); arm.position.set(sx * (W / 2 - 0.6), H - 0.6, 0); g.add(arm);
        const a1 = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 2.2), steel); a1.position.z = 1.1; arm.add(a1);
        const tool = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.6, 8), red); tool.position.set(0, -0.3, 2.1); arm.add(tool);
        arms.push(arm);
      }
      return { ...s, y, g, barM, arms, inside: false, glow: 0 };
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
      const dx = car.x - s.x, dz = car.z - s.z;
      const along = s.ew ? dx : dz, across = s.ew ? dz : dx;
      const inside = Math.abs(along) < 4.5 && Math.abs(across) < ROAD_HALF + 0.5 && !car.boat && !car.air;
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
