// MATH WASH: a drive-through car wash on the east grass strip. Spinning brushes, sprays and foam;
// drive all the way through for a sparkle and a few coins (once every few minutes).
import * as THREE from 'three';
import { heightAt } from './terrain.js';

export const WASH = { x: 168, z: 60, len: 18, w: 7.6 };

function signTex(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 512, 0); gr.addColorStop(0, '#00acc1'); gr.addColorStop(1, '#3949ab');
  x.fillStyle = gr; x.fillRect(0, 0, 512, 128); x.strokeStyle = '#fff'; x.lineWidth = 8; x.strokeRect(8, 8, 496, 112);
  x.fillStyle = '#fff'; x.font = 'bold 70px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 68);
  for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(30 + i * 57, 20 + (i % 2) * 90, 9, 0, 7); x.fillStyle = 'rgba(255,255,255,0.7)'; x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class CarWash {
  constructor(scene, colliders) {
    const { x, z, len, w } = WASH, y = heightAt(x, z), H = 5.2;
    const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g); this.g = g;
    const add = (geo, m, px, py, pz) => { const me = new THREE.Mesh(geo, m); me.position.set(px, py, pz); me.castShadow = true; me.receiveShadow = true; g.add(me); return me; };
    const wall = new THREE.MeshStandardMaterial({ color: '#eceff1', roughness: 0.6 }), teal = new THREE.MeshStandardMaterial({ color: '#00acc1', roughness: 0.5 });
    const glass = new THREE.MeshStandardMaterial({ color: '#80deea', transparent: true, opacity: 0.45, roughness: 0.05 });
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.6, H, len), wall, s * (w / 2 + 0.3), H / 2, 0);
      add(new THREE.BoxGeometry(0.62, 0.5, len), teal, s * (w / 2 + 0.3), 0.25, 0);
      add(new THREE.BoxGeometry(0.1, 1.4, len - 4), glass, s * (w / 2 + 0.62), 3.2, 0);
      colliders.push({ minX: x + s * (w / 2 + 0.3) - 0.4, maxX: x + s * (w / 2 + 0.3) + 0.4, minZ: z - len / 2, maxZ: z + len / 2 });
    }
    add(new THREE.BoxGeometry(w + 1.6, 0.5, len + 0.6), teal, 0, H + 0.25, 0);
    // a wavy roof sign at both ends
    for (const s of [-1, 1]) { const sg = new THREE.Mesh(new THREE.PlaneGeometry(w + 1.2, 1.8), new THREE.MeshStandardMaterial({ map: signTex('MATH WASH'), roughness: 0.5 })); sg.position.set(0, H + 1.4, s * (len / 2 + 0.31)); if (s < 0) sg.rotation.y = Math.PI; g.add(sg); add(new THREE.BoxGeometry(w + 1.4, 2.0, 0.3), teal, 0, H + 1.4, s * (len / 2 + 0.15)); }
    // the floor: a blue mat with yellow guide rails
    add(new THREE.BoxGeometry(w, 0.06, len), new THREE.MeshStandardMaterial({ color: '#455a64', roughness: 0.4, metalness: 0.2 }), 0, 0.04, 0);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.2, 0.15, len), new THREE.MeshStandardMaterial({ color: '#fdd835' }), s * 1.6, 0.1, 0);
    // spinning brushes: two pairs of tall side brushes and a top roller
    const bristle = (col) => new THREE.MeshStandardMaterial({ color: col, roughness: 1 });
    this.brushes = [];
    for (const [bz, col] of [[-3.5, '#1e88e5'], [3.5, '#e53935']]) {
      for (const s of [-1, 1]) { const b = add(new THREE.CylinderGeometry(0.75, 0.75, 3.6, 16, 6), bristle(col), s * (w / 2 - 1.0), 2.0, bz); for (let k = 0; k < 6; k++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.07, 4, 16).rotateX(Math.PI / 2), bristle('#ffffff')); ring.position.y = -1.5 + k * 0.6; b.add(ring); } this.brushes.push({ b, dir: s }); }
    }
    const roller = add(new THREE.CylinderGeometry(0.6, 0.6, w - 1, 16).rotateZ(Math.PI / 2), bristle('#fdd835'), 0, 3.6, 0); this.roller = roller;
    // spray arches
    for (const az of [-7, 7]) { add(new THREE.TorusGeometry(w / 2, 0.12, 6, 24, Math.PI), new THREE.MeshStandardMaterial({ color: '#b0bec5', metalness: 0.6 }), 0, 0.2, az); }
    // water and foam particles
    const N = 500; this.N = N; this.p = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.life = new Float32Array(N); this.c = new Float32Array(N * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); geo.setAttribute('color', new THREE.BufferAttribute(this.c, 3));
    const cv = document.createElement('canvas'); cv.width = cv.height = 32; const cx = cv.getContext('2d'); const gr = cx.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 32, 32);
    this.pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.5, map: new THREE.CanvasTexture(cv), vertexColors: true, transparent: true, depthWrite: false })); g.add(this.pts);
    for (let i = 0; i < N; i++) this.p[i * 3 + 1] = -99;
    this.k = 0; this.inside = false; this.lastPay = -1e9;
  }
  spawn(n) {
    const { w } = WASH;
    for (let j = 0; j < n; j++) {
      const i = this.k; this.k = (this.k + 1) % this.N;
      const foam = Math.random() < 0.4, az = Math.random() < 0.5 ? -7 : 7, a = Math.random() * Math.PI;
      this.p.set([Math.cos(a) * (w / 2 - 0.2), 0.2 + Math.sin(a) * (w / 2 - 0.2), az], i * 3);
      this.v.set([-Math.cos(a) * 3, -Math.sin(a) * 3, (Math.random() - 0.5)], i * 3);
      const col = foam ? [[1, 0.6, 0.85], [0.6, 0.85, 1], [1, 1, 0.7]][j % 3] : [0.7, 0.9, 1];
      this.c.set(col, i * 3); this.life[i] = 0.7 + Math.random() * 0.5;
    }
  }
  // returns true when the car has just driven all the way through
  update(dt, t, car) {
    for (const { b, dir } of this.brushes) b.rotation.y += dir * dt * 9;
    this.roller.rotation.x += dt * 6;
    const lx = car.x - WASH.x, lz = car.z - WASH.z, near = Math.abs(lx) < 30 && Math.abs(lz) < 40;
    if (near) this.spawn(Math.ceil(dt * 260));
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt; const j = i * 3;
      if (this.life[i] <= 0) { this.p[j + 1] = -99; continue; }
      this.v[j + 1] -= 9 * dt; this.p[j] += this.v[j] * dt; this.p[j + 1] = Math.max(0.1, this.p[j + 1] + this.v[j + 1] * dt); this.p[j + 2] += this.v[j + 2] * dt;
    }
    this.pts.geometry.attributes.position.needsUpdate = true; this.pts.geometry.attributes.color.needsUpdate = true;
    const inTunnel = Math.abs(lx) < WASH.w / 2 && Math.abs(lz) < WASH.len / 2;
    if (inTunnel && !this.inside) { this.inside = true; this.enteredAt = Math.sign(lz) || 1; }
    if (!inTunnel && this.inside) {
      this.inside = false;
      const through = Math.sign(lz) === -this.enteredAt && Math.abs(lx) < WASH.w;
      if (through) { const pay = t - this.lastPay > 180; if (pay) this.lastPay = t; return { pay }; }
    }
    return null;
  }
}
