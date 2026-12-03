// Water geysers from fire hydrants that get knocked over: a column of spray that falls back down.
import * as THREE from 'three';

const MAX = 1400;

function dropTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(225,242,255,0.8)'); g.addColorStop(1, 'rgba(200,230,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Geysers {
  constructor(scene) {
    this.jets = []; // { x, y, z, until }
    this.pos = new Float32Array(MAX * 3);
    this.vel = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX);
    this.next = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.55, map: dropTexture(), transparent: true, depthWrite: false, color: '#e9f6ff', opacity: 0.85 }));
    this.points.frustumCulled = false;
    this.pos.fill(-999);
    scene.add(this.points);
    this.onBurst = null;
  }

  start(x, y, z, seconds = 12) {
    this.jets.push({ x, y, z, until: performance.now() / 1000 + seconds });
    if (this.onBurst) this.onBurst(x, z);
  }

  // Is there a jet right here? (cars driving through get pushed up a little)
  at(x, z) { return this.jets.some((j) => (j.x - x) ** 2 + (j.z - z) ** 2 < 4); }

  update(dt) {
    const now = performance.now() / 1000;
    this.jets = this.jets.filter((j) => j.until > now);
    for (const j of this.jets) {
      const fade = Math.min(1, (j.until - now) / 3); // the jet dies down at the end
      const n = Math.ceil(220 * dt * (0.3 + fade));
      for (let k = 0; k < n; k++) {
        const i = this.next; this.next = (this.next + 1) % MAX;
        const a = Math.random() * Math.PI * 2, s = Math.random() * 1.3;
        this.pos[i * 3] = j.x + Math.cos(a) * 0.15; this.pos[i * 3 + 1] = j.y + 0.8; this.pos[i * 3 + 2] = j.z + Math.sin(a) * 0.15;
        this.vel[i * 3] = Math.cos(a) * s; this.vel[i * 3 + 1] = (11 + Math.random() * 5) * (0.5 + 0.5 * fade); this.vel[i * 3 + 2] = Math.sin(a) * s;
        this.life[i] = 3;
      }
    }
    let any = false;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= 9.8 * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.life[i] <= 0 || this.pos[i * 3 + 1] < -0.5) { this.life[i] = 0; this.pos[i * 3 + 1] = -999; }
    }
    this.points.visible = any;
    if (any) this.points.geometry.attributes.position.needsUpdate = true;
  }
}
