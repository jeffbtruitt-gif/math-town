// Fireworks: glowing particle bursts. Over the pier every few seconds at night,
// and above your car whenever you win something.
import * as THREE from 'three';

const N = 1600; // particle pool
export class Fireworks {
  constructor(scene) {
    this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3); this.vel = new Float32Array(N * 3);
    this.life = new Float32Array(N); this.max = new Float32Array(N); this.base = new Float32Array(N * 3); this.i = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const m = new THREE.PointsMaterial({ size: 1.6, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; scene.add(this.points);
    for (let k = 0; k < N; k++) this.pos[k * 3 + 1] = -999;
    this.timer = 0;
  }
  burst(x, y, z, n = 90, size = 14) {
    const palette = [[1, 0.3, 0.3], [0.3, 0.7, 1], [1, 0.85, 0.2], [0.5, 1, 0.4], [1, 0.4, 1], [1, 1, 1]];
    const c1 = palette[Math.floor(Math.random() * palette.length)], c2 = palette[Math.floor(Math.random() * palette.length)];
    for (let k = 0; k < n; k++) {
      const i = this.i; this.i = (this.i + 1) % N;
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), sp = size * (0.75 + Math.random() * 0.25);
      this.pos.set([x, y, z], i * 3); this.vel.set([r * Math.cos(a) * sp, u * sp, r * Math.sin(a) * sp], i * 3);
      const c = k % 3 ? c1 : c2; this.base.set(c, i * 3); this.col.set(c, i * 3);
      this.max[i] = this.life[i] = 1.6 + Math.random() * 0.6;
    }
  }
  update(dt, night, show) {
    if (night && show) { this.timer -= dt; if (this.timer <= 0) { this.timer = 1.2 + Math.random() * 2; this.burst(show.x + (Math.random() - 0.5) * 50, show.y + 30 + Math.random() * 15, show.z + (Math.random() - 0.5) * 40); } }
    const p = this.pos, v = this.vel;
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3, f = Math.max(0, this.life[i] / this.max[i]);
      if (this.life[i] <= 0) { p[j + 1] = -999; continue; }
      v[j] *= 1 - 1.6 * dt; v[j + 1] = v[j + 1] * (1 - 1.6 * dt) - 6 * dt; v[j + 2] *= 1 - 1.6 * dt;
      p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt;
      const tw = f * (0.7 + 0.3 * Math.sin(i + this.life[i] * 30));
      this.col[j] = this.base[j] * tw; this.col[j + 1] = this.base[j + 1] * tw; this.col[j + 2] = this.base[j + 2] * tw;
    }
    this.points.geometry.attributes.position.needsUpdate = true; this.points.geometry.attributes.color.needsUpdate = true;
  }
}
