// Stunt features: a giant loop-the-loop on the south beach and glowing speed-boost pads.
import * as THREE from 'three';
import { heightAt } from './terrain.js';

// The loop: you drive east along the beach; it is a slight corkscrew so you come out beside where you went in.
export const LOOP = { x: 142, z: -369, r: 9, w: 6.5, shift: 7, minSpeed: 13 };
// Boost pads: [x, z, heading]
export const PADS = [
  [112, -197.5, Math.PI / 2], [197, -150, 0], [60, -89, 0], [-60, -27, Math.PI], [90, -132, 0], [-30, 20, Math.PI], [30, -157, Math.PI], [-30, -157, Math.PI],
];

function chevronTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#0b3d5c'; x.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 4; i++) { const y = 20 + i * 64; x.fillStyle = i % 2 ? '#29b6f6' : '#80deea'; x.beginPath(); x.moveTo(10, y + 40); x.lineTo(64, y); x.lineTo(118, y + 40); x.lineTo(118, y + 58); x.lineTo(64, y + 18); x.lineTo(10, y + 58); x.closePath(); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; return t;
}

export class Stunts {
  constructor(scene, colliders) {
    this.scene = scene;
    // ----- the loop -----
    const L = LOOP, y0 = heightAt(L.x, L.z);
    const track = new THREE.MeshStandardMaterial({ color: '#e53935', roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide });
    const edge = new THREE.MeshStandardMaterial({ color: '#fdd835', roughness: 0.5 });
    const steel = new THREE.MeshStandardMaterial({ color: '#b0bec5', metalness: 0.7, roughness: 0.3 });
    const N = 96, pos = [], idx = [], ep = [];
    for (let i = 0; i <= N; i++) {
      const th = (i / N) * Math.PI * 2, x = L.x + Math.sin(th) * L.r, y = y0 + L.r - Math.cos(th) * L.r, zc = L.z + (i / N - 0.5) * L.shift;
      // the inside surface of the loop faces the middle
      pos.push(x, y + 0.0, zc - L.w / 2, x, y, zc + L.w / 2);
      if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      ep.push([x, y, zc]);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const ribbon = new THREE.Mesh(geo, track); ribbon.castShadow = true; ribbon.receiveShadow = true; scene.add(ribbon);
    // yellow rails along both edges, and the outside of the loop slightly thicker so it reads as solid
    for (const side of [-1, 1]) {
      const pts = ep.map(([x, y, z]) => new THREE.Vector3(x, y, z + side * L.w / 2));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.22, 6, false), edge); tube.castShadow = true; scene.add(tube);
      const back = ep.map(([x, y, z]) => { const dx = x - L.x, dy = y - (y0 + L.r), l = Math.hypot(dx, dy) || 1; return new THREE.Vector3(x + dx / l * 0.5, y + dy / l * 0.5, z + side * (L.w / 2 - 0.3)); });
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(back), 160, 0.18, 5, false), steel));
    }
    // support legs to the top of the loop
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
      const fx = L.x + sx * (L.r + 3), fz = L.z + sz * (L.shift / 2 + L.w / 2 + 3.5), tx = L.x + sx * 1.5, ty = y0 + 2 * L.r, tz = L.z + sz * (L.shift / 2 + L.w / 2 + 0.6);
      const len = Math.hypot(tx - fx, ty - y0, tz - fz), leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, len, 8), steel);
      leg.position.set((fx + tx) / 2, (y0 + ty) / 2, (fz + tz) / 2); leg.lookAt(tx, ty, tz); leg.rotateX(Math.PI / 2); leg.castShadow = true; scene.add(leg);
      colliders.push({ minX: fx - 0.6, maxX: fx + 0.6, minZ: fz - 0.6, maxZ: fz + 0.6 });
    }
    // a paved run-up and run-out along the beach
    const pave = new THREE.Mesh(new THREE.BoxGeometry(70, 0.1, L.w * 2), new THREE.MeshStandardMaterial({ color: '#8a8f96', roughness: 0.85 }));
    pave.position.set(L.x - 10, y0 + 0.03, L.z); pave.receiveShadow = true; scene.add(pave);
    // entry and exit pads on the sand
    const padM = new THREE.MeshStandardMaterial({ color: '#c62828', roughness: 0.6 });
    for (const [dx, dz] of [[-L.r - 5, -L.shift / 2], [L.r + 5, L.shift / 2]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(10, 0.1, L.w), padM); p.position.set(L.x + dx, y0 + 0.06, L.z + dz); p.receiveShadow = true; scene.add(p); }
    const c = document.createElement('canvas'); c.width = 512; c.height = 96; const cx = c.getContext('2d'); cx.fillStyle = '#e53935'; cx.fillRect(0, 0, 512, 96); cx.fillStyle = '#fff'; cx.font = 'bold 64px system-ui'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('LOOP-THE-LOOP!', 256, 52);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.9), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(c) })); sign.material.map.colorSpace = THREE.SRGBColorSpace;
    sign.position.set(L.x - L.r - 10, y0 + 5, L.z - L.shift / 2 - L.w / 2 - 2.5); sign.rotation.y = Math.PI / 2; scene.add(sign);
    for (const s of [-4, 4]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 5, 6), steel); p.position.set(sign.position.x - 0.05, y0 + 2.5, sign.position.z + s); scene.add(p); }
    this.y0 = y0; this.loopState = null;
    // ----- boost pads -----
    this.tex = chevronTex();
    const padMat = new THREE.MeshStandardMaterial({ map: this.tex, emissive: '#29b6f6', emissiveIntensity: 0.6, emissiveMap: this.tex, roughness: 0.4 });
    this.pads = PADS.map(([x, z, h]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 7).rotateX(-Math.PI / 2), padMat); m.position.set(x, heightAt(x, z) + 0.07, z); m.rotation.y = h + Math.PI; m.receiveShadow = true; scene.add(m);
      return { x, z, h, cool: 0 };
    });
  }

  // Called every frame before the car's own physics. Returns an event or null.
  update(dt, t, car) {
    this.tex.offset.y = (this.tex.offset.y - dt * 1.2) % 1;
    for (const p of this.pads) p.cool = Math.max(0, p.cool - dt);
    if (this.loopState) return this.runLoop(dt, car);
    // speed boost
    for (const p of this.pads) {
      if (p.cool || car.air) continue;
      const dx = car.x - p.x, dz = car.z - p.z, fx = Math.sin(p.h), fz = Math.cos(p.h);
      const along = dx * fx + dz * fz, side = dx * fz - dz * fx;
      if (Math.abs(along) < 3.5 && Math.abs(side) < 2.6) {
        const v = car.vx * fx + car.vz * fz;
        if (v > 2) { const target = Math.min(car.tune.maxSpeed * 1.7, Math.max(v, 10) + 16); car.vx += fx * (target - v); car.vz += fz * (target - v); p.cool = 1.2; return { type: 'boost' }; }
      }
    }
    // the loop's entrance (driving east along the beach)
    const L = LOOP, ex = L.x - L.r - 1, ez = L.z - L.shift / 2;
    if (!car.air && Math.abs(car.x - ex) < 2.2 && Math.abs(car.z - ez) < L.w / 2 && car.vx > 0) {
      const sp = car.speed;
      if (sp >= L.minSpeed && Math.abs(Math.sin(car.heading) - 1) < 0.35) { this.loopState = { th: 0, sp, x0: car.x }; car.scripted = true; return { type: 'loopStart' }; }
      if (!this.warned) { this.warned = true; setTimeout(() => (this.warned = false), 4000); return { type: 'tooSlow' }; }
    }
    return null;
  }
  runLoop(dt, car) {
    const L = LOOP, s = this.loopState;
    car.heading = Math.PI / 2; car.vx = 0; car.vz = 0;
    if (car.x < L.x && s.th === 0) { // roll up to the bottom of the loop
      car.x = Math.min(L.x, car.x + s.sp * dt); car.z = L.z - L.shift / 2; car.loopY = this.y0; car.loopPitch = 0;
      return null;
    }
    s.th += (s.sp / L.r) * dt * 0.85;
    const th = Math.min(Math.PI * 2, s.th);
    car.x = L.x + Math.sin(th) * L.r;
    car.z = L.z + (th / (Math.PI * 2) - 0.5) * L.shift;
    car.loopY = this.y0 + L.r - Math.cos(th) * L.r; car.loopPitch = th;
    if (th >= Math.PI * 2) {
      this.loopState = null; car.scripted = false; car.loopY = null; car.loopPitch = null;
      car.x = L.x + 0.3; car.vx = s.sp; car.vz = 0; car.y = this.y0;
      return { type: 'loopDone' };
    }
    return null;
  }
}
