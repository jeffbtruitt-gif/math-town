// The car ferry speedboat: at a dock your car drives aboard; steer it across the sea to another dock.
import * as THREE from 'three';
import { terrainY, RIVER, pierAt, PIER } from './terrain.js';

export function buildBoatMesh() {
  const g = new THREE.Group();
  const add = (geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; me.receiveShadow = true; g.add(me); return me; };
  const white = new THREE.MeshStandardMaterial({ color: '#f5f7fa', roughness: 0.35 }), blue = new THREE.MeshStandardMaterial({ color: '#1565c0', roughness: 0.4 });
  const red = new THREE.MeshStandardMaterial({ color: '#e53935', roughness: 0.4 }), deck = new THREE.MeshStandardMaterial({ color: '#a1887f', roughness: 0.85 });
  // hull: a pointed shape extruded downwards (front = +z)
  const sh = new THREE.Shape(); sh.moveTo(-2.1, -4.6); sh.lineTo(2.1, -4.6); sh.lineTo(2.2, 2.4); sh.quadraticCurveTo(1.6, 5.4, 0, 6.6); sh.quadraticCurveTo(-1.6, 5.4, -2.2, 2.4); sh.closePath();
  const hull = new THREE.ExtrudeGeometry(sh, { depth: 1.3, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.25, bevelSegments: 2 });
  hull.rotateX(Math.PI / 2); hull.translate(0, 0.55, 0);
  add(hull, white, 0, 0, 0);
  const stripe = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: false }); stripe.rotateX(Math.PI / 2); stripe.scale(1.04, 1, 1.01); stripe.translate(0, 0.05, 0);
  add(stripe, blue, 0, 0, 0);
  const top = new THREE.ShapeGeometry(sh); top.rotateX(-Math.PI / 2); add(top, deck, 0, 0.62, 0);
  // low rails, a windscreen, an outboard motor and a flag
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.12, 0.35, 8.2), white, sx * 2.15, 0.85, 0.6);
  add(new THREE.BoxGeometry(3.6, 0.9, 0.1), new THREE.MeshStandardMaterial({ color: '#90caf9', transparent: true, opacity: 0.5, roughness: 0.05 }), 0, 1.2, 3.4).rotation.x = -0.4;
  add(new THREE.BoxGeometry(0.9, 1.4, 0.8), new THREE.MeshStandardMaterial({ color: '#263238', roughness: 0.4, metalness: 0.4 }), 0, 1.0, -5.0);
  add(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), white, -1.6, 1.9, -4.2);
  const flag = add(new THREE.PlaneGeometry(1.0, 0.6), red, -1.1, 2.9, -4.2); flag.material = red.clone(); flag.material.side = THREE.DoubleSide; flag.rotation.y = Math.PI / 2;
  g.userData.flag = flag;
  return g;
}

export class Wake {
  constructor(scene) {
    const N = 360; this.N = N; this.p = new Float32Array(N * 3); this.life = new Float32Array(N); this.k = 0;
    for (let i = 0; i < N; i++) this.p[i * 3 + 1] = -99;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.4, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); this.pts.frustumCulled = false; scene.add(this.pts);
  }
  update(dt, car) {
    if (car.boat && Math.abs(car.forwardSpeed || 0) > 3) {
      const n = Math.ceil(dt * 90), fx = Math.sin(car.heading), fz = Math.cos(car.heading);
      for (let j = 0; j < n; j++) { const i = this.k; this.k = (this.k + 1) % this.N; const sd = (Math.random() - 0.5) * 4; this.p.set([car.x - fx * 5 + fz * sd, RIVER.water + 0.15, car.z - fz * 5 - fx * sd], i * 3); this.life[i] = 1.4; }
    }
    for (let i = 0; i < this.N; i++) { if (this.life[i] <= 0) continue; this.life[i] -= dt; if (this.life[i] <= 0) this.p[i * 3 + 1] = -99; }
    this.pts.geometry.attributes.position.needsUpdate = true;
  }
}

// Boat physics (called from Car.update while car.boat is set)
export function boatUpdate(car, dt, input) {
  const T = { max: 28, acc: 12, rev: 6, drag: 0.35, turn: 1.25 };
  let v = car.boatV || 0;
  if (input.up) v += T.acc * dt; else if (input.down) v -= (v > 0 ? T.acc * 1.4 : T.rev) * dt;
  if (input.boost && car.nitroFuel > 0 && v > 5) { v += T.acc * 0.8 * dt; car.boosting = true; } else car.boosting = false;
  v -= v * T.drag * dt; v = Math.max(-8, Math.min(T.max * (car.boosting ? 1.35 : 1), v));
  const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  car.heading += steer * T.turn * dt * Math.min(1, Math.abs(v) / 6) * Math.sign(v || 1);
  const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
  const nx = car.x + fx * v * dt, nz = car.z + fz * v * dt;
  // stay in deep enough water (the front of the boat checks ahead too)
  const ok = (x, z) => terrainY(x, z) < -1.4 && Math.abs(x) < 680 && Math.abs(z) < 680 && !(x > PIER.x0 && pierAt(x, z) !== null);
  let hit = 0;
  if (ok(nx, nz) && ok(nx + fx * 5 * Math.sign(v || 1), nz + fz * 5 * Math.sign(v || 1))) { car.x = nx; car.z = nz; }
  else { hit = Math.abs(v); v = -v * 0.25; }
  car.boatV = v; car.vx = fx * v; car.vz = fz * v; car.steer = steer;
  car.boatRoll = (car.boatRoll || 0) + ((-steer * Math.min(1, Math.abs(v) / 15) * 0.12) - (car.boatRoll || 0)) * Math.min(1, dt * 3);
  car.boatPitch = (car.boatPitch || 0) + ((Math.min(0.12, Math.max(0, v) * 0.004) + (input.up ? 0.03 : 0)) - (car.boatPitch || 0)) * Math.min(1, dt * 2);
  return { onRoad: true, hit: hit > 6 ? 0.1 : 0 };
}
