// December fun: falling snow (Weather: Snow in the menu), a giant Christmas tree in the park,
// and Santa's sleigh with reindeer flying over town.
import * as THREE from 'three';
import { heightAt } from './terrain.js';

export const XMAS = { x: 50, z: 130 };
const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...o });

export class Snow {
  constructor(scene) {
    const N = 2600; this.N = N; this.box = 70;
    const p = new Float32Array(N * 3); this.p = p; this.ph = new Float32Array(N);
    for (let i = 0; i < N; i++) { p[i * 3] = (Math.random() - 0.5) * this.box * 2; p[i * 3 + 1] = Math.random() * 40; p[i * 3 + 2] = (Math.random() - 0.5) * this.box * 2; this.ph[i] = Math.random() * 7; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.35, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, color: '#ffffff' }));
    this.pts.frustumCulled = false; this.pts.visible = false; scene.add(this.pts);
  }
  set on(v) { this.pts.visible = v; }
  get on() { return this.pts.visible; }
  update(dt, cam) {
    if (!this.pts.visible) return;
    const p = this.p, B = this.box, t = performance.now() / 1000;
    this.pts.position.set(Math.round(cam.x), 0, Math.round(cam.z));
    const ox = this.pts.position.x, oz = this.pts.position.z;
    for (let i = 0; i < this.N; i++) {
      const j = i * 3;
      p[j + 1] -= dt * (2.2 + (i % 5) * 0.25);
      p[j] += Math.sin(t * 0.8 + this.ph[i]) * dt * 0.6;
      if (p[j + 1] < cam.groundY - 1) { p[j + 1] = cam.groundY + 30 + Math.random() * 10; }
      // keep the flakes in a box around the camera as it moves
      let wx = p[j] + ox - cam.x; if (wx > B) p[j] -= 2 * B; else if (wx < -B) p[j] += 2 * B;
      let wz = p[j + 2] + oz - cam.z; if (wz > B) p[j + 2] -= 2 * B; else if (wz < -B) p[j + 2] += 2 * B;
    }
    this.pts.geometry.attributes.position.needsUpdate = true;
  }
}

export function buildChristmasTree(scene, x, z, colliders) {
  const y = heightAt(x, z), g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
  const add = (geo, m, px, py, pz) => { const me = new THREE.Mesh(geo, m); me.position.set(px, py, pz); me.castShadow = true; g.add(me); return me; };
  add(new THREE.CylinderGeometry(0.8, 1.0, 2.2, 12), M('#5d4037'), 0, 1.1, 0);
  const green = M('#1b5e20', { roughness: 0.9 }), green2 = M('#2e7d32', { roughness: 0.9 });
  for (let i = 0; i < 6; i++) add(new THREE.ConeGeometry(6.2 - i * 0.95, 3.6, 18), i % 2 ? green2 : green, 0, 3.0 + i * 2.1, 0);
  // a glowing star on top
  const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.55 : 1.3, a = i / 10 * Math.PI * 2 + Math.PI / 2; const px = Math.cos(a) * r, py = Math.sin(a) * r; if (i) star.lineTo(px, py); else star.moveTo(px, py); }
  const st = add(new THREE.ExtrudeGeometry(star, { depth: 0.3, bevelEnabled: false }).translate(0, 0, -0.15), new THREE.MeshStandardMaterial({ color: '#ffe082', emissive: '#ffc107', emissiveIntensity: 1.6 }), 0, 15.9, 0);
  // ornaments and twinkling lights spiralling round
  const bulbs = [], cols = ['#e53935', '#fdd835', '#1e88e5', '#43a047', '#ff6d00', '#ec407a'];
  for (let i = 0; i < 90; i++) {
    const t = i / 90, h = 2.2 + t * 12.6, r = (6.0 - t * 5.4) * 0.92, a = t * Math.PI * 14;
    const m = new THREE.MeshStandardMaterial({ color: cols[i % cols.length], emissive: cols[i % cols.length], emissiveIntensity: 0.9 });
    bulbs.push(add(new THREE.SphereGeometry(i % 3 ? 0.17 : 0.3, 10, 8), m, Math.cos(a) * r, h, Math.sin(a) * r));
  }
  // presents under the tree
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + 0.4, r = 4.4 + (i % 2) * 0.8, s = 0.8 + (i % 3) * 0.3, c = cols[(i + 2) % cols.length];
    const b = add(new THREE.BoxGeometry(s, s * 0.8, s), M(c), Math.cos(a) * r, s * 0.4, Math.sin(a) * r); b.rotation.y = a;
    add(new THREE.BoxGeometry(s + 0.02, s * 0.8 + 0.02, 0.16), M('#ffffff'), Math.cos(a) * r, s * 0.4, Math.sin(a) * r).rotation.y = a;
  }
  colliders.push({ minX: x - 3, maxX: x + 3, minZ: z - 3, maxZ: z + 3 });
  return { update(t) { st.rotation.y = t * 0.8; bulbs.forEach((b, i) => { b.material.emissiveIntensity = 0.5 + 0.9 * (0.5 + 0.5 * Math.sin(t * 3 + i * 1.7)); }); } };
}

export class Santa {
  constructor(scene) {
    const g = new THREE.Group(); this.g = g; scene.add(g);
    const add = (geo, m, x, y, z, p = g) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; p.add(me); return me; };
    const red = M('#c62828'), gold = M('#ffca28', { metalness: 0.6, roughness: 0.3 }), white = M('#fafafa'), brown = M('#6d4c41'), dark = M('#3e2723');
    // sleigh (facing +z)
    add(new THREE.BoxGeometry(2.2, 1.1, 3.4), red, 0, 0.9, 0);
    add(new THREE.BoxGeometry(2.3, 1.6, 0.3), red, 0, 1.4, -1.6);
    for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.12, 0.12, 4.4), gold, s * 0.9, 0.1, 0.2); add(new THREE.TorusGeometry(0.35, 0.06, 6, 12, Math.PI).rotateY(Math.PI / 2), gold, s * 0.9, 0.45, 2.4); }
    // Santa
    add(new THREE.CylinderGeometry(0.55, 0.7, 1.2, 12), red, 0, 1.9, -0.6);
    add(new THREE.SphereGeometry(0.38, 12, 10), M('#ffccbc'), 0, 2.75, -0.6);
    add(new THREE.SphereGeometry(0.33, 10, 8), white, 0, 2.55, -0.38);
    add(new THREE.ConeGeometry(0.36, 0.7, 12), red, 0, 3.25, -0.6);
    add(new THREE.SphereGeometry(0.12, 8, 6), white, 0, 3.6, -0.6);
    add(new THREE.SphereGeometry(0.6, 10, 8), M('#8d6e63'), 0.4, 1.8, -1.2); // the sack of presents
    // reindeer in pairs, the lead one with a red nose
    this.deer = [];
    for (let i = 0; i < 4; i++) {
      const d = new THREE.Group(); d.position.set((i % 2 ? 0.8 : -0.8), 1.0, 4.2 + Math.floor(i / 2) * 2.4); g.add(d);
      add(new THREE.BoxGeometry(0.6, 0.6, 1.4), brown, 0, 0.6, 0, d);
      add(new THREE.BoxGeometry(0.35, 0.4, 0.55), brown, 0, 1.05, 0.75, d);
      for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.03, 0.04, 0.6, 4), dark, s * 0.15, 1.45, 0.65, d).rotation.z = s * 0.4;
      for (const [lx, lz] of [[-0.2, -0.5], [0.2, -0.5], [-0.2, 0.5], [0.2, 0.5]]) add(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 5), brown, lx, 0.05, lz, d);
      if (i >= 2 && i === 3) add(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshStandardMaterial({ color: '#ff1744', emissive: '#ff1744', emissiveIntensity: 2 }), 0, 1.05, 1.05, d);
      this.deer.push(d);
    }
    g.scale.setScalar(1.6);
  }
  update(t) {
    // a big lazy circle over town, swooping up and down
    const a = t * 0.05, R = 150;
    const x = Math.cos(a) * R + 20, z = Math.sin(a) * R, y = 55 + Math.sin(t * 0.4) * 8;
    this.g.position.set(x, y, z);
    this.g.rotation.set(Math.sin(t * 0.4 + 1.5) * -0.08, Math.atan2(-Math.sin(a), Math.cos(a)), 0.18);
    this.deer.forEach((d, i) => { d.position.y = 1.0 + Math.sin(t * 6 + i) * 0.25; });
  }
}
