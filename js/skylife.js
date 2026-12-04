// Life in the sky: striped hot-air balloons drifting over town and seagulls circling the beaches.
import * as THREE from 'three';

function stripes(a, b, n = 12) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 32; const x = c.getContext('2d');
  for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect(i * 256 / n, 0, 256 / n + 1, 32); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
function balloon(a, b) {
  const g = new THREE.Group();
  // a teardrop envelope from a lathe
  const pts = []; for (let i = 0; i <= 20; i++) { const t = i / 20, y = -6 + t * 13; const r = t < 0.25 ? 1.2 + t * 14 : 5.2 * Math.sin(Math.min(Math.PI, (t - 0.25) / 0.75 * Math.PI * 0.62 + 0.8)) ; pts.push(new THREE.Vector2(Math.max(0.3, r), y)); }
  pts.push(new THREE.Vector2(0.01, 7.2));
  const env = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), new THREE.MeshStandardMaterial({ map: stripes(a, b), roughness: 0.7, side: THREE.DoubleSide }));
  env.castShadow = true; g.add(env);
  const basket = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.6), new THREE.MeshStandardMaterial({ color: '#8d6e4f', roughness: 0.9 })); basket.position.y = -9.2; g.add(basket);
  const rope = new THREE.MeshStandardMaterial({ color: '#5d4037' });
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 4), rope); r.position.set(sx * 0.75, -7.4, sz * 0.75); g.add(r); }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.9, 8), new THREE.MeshStandardMaterial({ color: '#ffb300', emissive: '#ff8f00', emissiveIntensity: 2 })); flame.position.y = -7.6; g.add(flame);
  g.userData.flame = flame;
  return g;
}
function gullGeo() {
  // a simple V-winged bird: body + two wings (flapped by bending)
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.8, side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.6, 3, 6).rotateX(Math.PI / 2), m); g.add(body);
  const wingGeo = new THREE.PlaneGeometry(1.1, 0.35).translate(0.55, 0, 0).rotateX(-Math.PI / 2);
  const tip = new THREE.MeshStandardMaterial({ color: '#455a64', side: THREE.DoubleSide });
  const L = new THREE.Mesh(wingGeo, m), R = new THREE.Mesh(wingGeo, m); R.scale.x = -1;
  g.add(L, R); g.userData.wings = [L, R];
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 5).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#ffb300' })); beak.position.z = 0.45; g.add(beak);
  void tip; return g;
}

export class SkyLife {
  constructor(scene) {
    this.balloons = [['#e53935', '#ffeb3b', -40, 20, 70], ['#1e88e5', '#ffffff', 90, -60, 85], ['#43a047', '#ff9800', -150, 80, 95]].map(([a, b, x, z, y], i) => {
      const o = balloon(a, b); o.position.set(x, y, z); scene.add(o); return { o, x, z, y, ph: i * 2.1 };
    });
    this.gulls = [];
    for (const [cx, cz, n] of [[195, -60, 4], [0, -200, 3], [240, 150, 4], [180, 40, 3]]) for (let i = 0; i < n; i++) {
      const o = gullGeo(); scene.add(o);
      this.gulls.push({ o, cx, cz, r: 14 + Math.random() * 22, h: 14 + Math.random() * 10, sp: (0.25 + Math.random() * 0.2) * (Math.random() < 0.5 ? 1 : -1), ph: Math.random() * 7 });
    }
  }
  update(dt, t) {
    for (const b of this.balloons) {
      b.o.position.set(b.x + Math.sin(t * 0.02 + b.ph) * 120, b.y + Math.sin(t * 0.15 + b.ph) * 4, b.z + Math.cos(t * 0.017 + b.ph) * 90);
      b.o.rotation.y = t * 0.05 + b.ph;
      b.o.userData.flame.scale.setScalar(0.7 + 0.4 * Math.abs(Math.sin(t * 6 + b.ph)));
    }
    for (const g of this.gulls) {
      const a = t * g.sp + g.ph, x = g.cx + Math.cos(a) * g.r, z = g.cz + Math.sin(a) * g.r;
      g.o.position.set(x, g.h + Math.sin(t * 0.9 + g.ph) * 1.5, z);
      g.o.rotation.y = -a + (g.sp > 0 ? 0 : Math.PI);
      g.o.rotation.z = g.sp > 0 ? 0.25 : -0.25;
      const f = Math.sin(t * 7 + g.ph * 3) * 0.55;
      g.o.userData.wings[0].rotation.z = f; g.o.userData.wings[1].rotation.z = -f;
    }
  }
}
