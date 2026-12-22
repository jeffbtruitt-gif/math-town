// Falling snow (Weather: Snow in the menu).
import * as THREE from 'three';
import { heightAt } from './terrain.js';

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
  set on(v) { this.want = v; this.pts.visible = v && !this.away; }
  get on() { return !!this.want; }
  update(dt, cam) {
    this.away = !!cam.space; // no snow falls in space (on the Moon or Mars)
    this.pts.visible = !!this.want && !this.away;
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
