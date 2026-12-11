// Tyre tracks in the sand: dark marks dropped under the back wheels while driving on a beach. A ring of
// instances, so the oldest marks are reused once there are enough (about 150 m of track).
import * as THREE from 'three';

const N = 700, STEP = 0.42;
export class Tracks {
  constructor(scene, isSand, groundY, look = {}) {
    this.isSand = isSand; this.groundY = groundY;
    const geo = new THREE.PlaneGeometry(0.34, 0.5); geo.rotateX(-Math.PI / 2);
    // tread: soft-edged rows of ridges, so the marks join into a tyre track instead of a row of tiles
    const c = document.createElement('canvas'); c.width = 32; c.height = 64; const g = c.getContext('2d');
    for (let y = 0; y < 64; y++) for (let x = 0; x < 32; x++) {
      const edge = Math.min(1, Math.min(x, 31 - x) / 6), ridge = (y % 8) < 4 ? 1 : 0.55;
      g.fillStyle = `rgba(255,255,255,${(edge * ridge).toFixed(3)})`; g.fillRect(x, y, 1, 1);
    }
    const tread = new THREE.CanvasTexture(c);
    const mat = new THREE.MeshStandardMaterial({ map: tread, color: look.color || '#5a4630', roughness: 1, transparent: true, opacity: look.opacity || 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.mesh = new THREE.InstancedMesh(geo, mat, N);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.name = look.name || 'sandTracks';
    scene.add(this.mesh);
    this.i = 0; this.last = null;
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3((look.width || 0.34) / 0.34, 1, 1); this.up = new THREE.Vector3(0, 1, 0);
  }
  update(car) {
    if (car.boat || car.air || car.scripted || Math.abs(car.speed || 0) < 0.8) { this.last = null; return; }
    if (!this.last) { this.last = { x: car.x, z: car.z }; return; }
    const dx = car.x - this.last.x, dz = car.z - this.last.z, dist = Math.hypot(dx, dz);
    if (dist < STEP) return;
    if (dist > 8) { this.last = { x: car.x, z: car.z }; return; } // a teleport (or a jump landing), not driving
    const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
    this.q.setFromAxisAngle(this.up, car.heading);
    const n = Math.floor(dist / STEP); // fill the whole stretch since last time, however slow the frame was
    let any = false;
    for (let k = 1; k <= n; k++) {
      const cx = this.last.x + dx * (k / n), cz = this.last.z + dz * (k / n);
      for (const sd of [-1, 1]) {
        const x = cx - fx * 1.2 + fz * sd * 0.78, z = cz - fz * 1.2 - fx * sd * 0.78;
        if (!this.isSand(x, z)) continue;
        this.p.set(x, this.groundY(x, z) + 0.06, z);
        this.m.compose(this.p, this.q, this.s);
        this.mesh.setMatrixAt(this.i, this.m); this.i = (this.i + 1) % N; any = true;
        if (this.mesh.count < N) this.mesh.count = Math.max(this.mesh.count, this.i);
      }
    }
    this.last = { x: car.x, z: car.z };
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
