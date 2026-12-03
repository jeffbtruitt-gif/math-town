// Car models (built from simple shapes) and arcade driving physics.
import * as THREE from 'three';
import { CARS } from './data.js';
import { isRoad } from './world.js';

const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });

function wheel(radius, width) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 14), lam('#1e1e1e'));
  tire.rotation.z = Math.PI / 2; tire.castShadow = true;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, width + 0.05, 8), lam('#c0c0c0'));
  hub.rotation.z = Math.PI / 2;
  g.add(tire, hub);
  return g;
}

function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z); mesh.castShadow = true;
  return mesh;
}

// Returns a group facing +z, plus its wheels so they can spin.
export function buildCarMesh(key, paint) {
  const color = paint || CARS[key].color;
  const body = lam(color);
  const glass = lam('#9cc9e8');
  const dark = lam('#2b2b2b');
  const g = new THREE.Group();
  const wheels = [];
  const addWheels = (r, w, xOff, zF, zB, y = r) => {
    for (const [x, z] of [[xOff, zF], [-xOff, zF], [xOff, zB], [-xOff, zB]]) {
      const wh = wheel(r, w); wh.position.set(x, y, z); g.add(wh); wheels.push(wh);
    }
  };
  if (key === 'compact') {
    g.add(box(2.2, 0.9, 3.8, body, 0, 0.9, 0));
    g.add(box(1.9, 0.8, 2.0, body, 0, 1.75, -0.2));
    g.add(box(1.95, 0.6, 0.1, glass, 0, 1.8, 0.82));
    g.add(box(2.25, 0.3, 0.3, dark, 0, 0.6, 1.95));
    addWheels(0.45, 0.4, 1.1, 1.25, -1.25);
  } else if (key === 'pickup') {
    g.add(box(2.4, 1.0, 5.0, body, 0, 1.2, 0));
    g.add(box(2.2, 1.0, 1.9, body, 0, 2.2, 0.9));
    g.add(box(2.1, 0.7, 0.1, glass, 0, 2.3, 1.86));
    g.add(box(2.2, 0.5, 2.1, dark, 0, 1.75, -1.3));
    g.add(box(2.5, 0.3, 0.3, dark, 0, 0.8, 2.55));
    addWheels(0.6, 0.5, 1.2, 1.6, -1.6);
  } else if (key === 'muscle') {
    g.add(box(2.4, 0.8, 5.0, body, 0, 0.85, 0));
    g.add(box(2.0, 0.7, 2.2, body, 0, 1.6, -0.5));
    g.add(box(1.95, 0.5, 0.1, glass, 0, 1.65, 0.62));
    g.add(box(0.5, 0.82, 4.9, lam('#ffffff'), 0.45, 0.87, 0));
    g.add(box(0.5, 0.82, 4.9, lam('#ffffff'), -0.45, 0.87, 0));
    g.add(box(0.9, 0.35, 1.2, dark, 0, 1.4, 1.4)); // hood scoop
    g.add(box(2.4, 0.15, 0.5, dark, 0, 1.6, -2.4)); // spoiler
    addWheels(0.55, 0.55, 1.2, 1.6, -1.6);
  } else if (key === 'monster') {
    g.add(box(2.6, 1.2, 4.6, body, 0, 2.6, 0));
    g.add(box(2.2, 1.0, 1.8, body, 0, 3.7, -0.2));
    g.add(box(2.1, 0.7, 0.1, glass, 0, 3.8, 0.72));
    g.add(box(1.6, 0.4, 3.6, dark, 0, 1.7, 0)); // frame
    g.add(box(3.2, 0.25, 0.4, lam('#ffeb3b'), 0, 4.3, 0.2)); // light bar
    addWheels(1.3, 1.0, 1.7, 1.6, -1.6, 1.3);
  } else if (key === 'supercar') {
    g.add(box(2.4, 0.6, 4.8, body, 0, 0.65, 0));
    g.add(box(1.8, 0.5, 1.8, body, 0, 1.2, -0.4));
    g.add(box(1.75, 0.4, 0.1, glass, 0, 1.25, 0.52));
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 1.2, 1.2, 4), body);
    nose.rotation.set(Math.PI / 2, Math.PI / 4, 0); nose.scale.set(1.4, 1, 0.35); nose.position.set(0, 0.55, 2.6); g.add(nose);
    g.add(box(2.6, 0.12, 0.6, dark, 0, 1.45, -2.2));
    g.add(box(0.15, 0.5, 0.15, dark, 0.8, 1.15, -2.2));
    g.add(box(0.15, 0.5, 0.15, dark, -0.8, 1.15, -2.2));
    addWheels(0.5, 0.5, 1.2, 1.5, -1.5);
  }
  // headlights
  const hl = lam('#fff8d6', { emissive: '#665e30' });
  const front = { compact: 1.95, pickup: 2.55, muscle: 2.55, monster: 2.35, supercar: 2.45 }[key];
  const hy = { compact: 1.0, pickup: 1.3, muscle: 0.95, monster: 2.7, supercar: 0.7 }[key];
  g.add(box(0.5, 0.25, 0.1, hl, 0.7, hy, front), box(0.5, 0.25, 0.1, hl, -0.7, hy, front));
  // nitro flame (hidden until boosting)
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.6, 8), lam('#4fc3ff', { emissive: '#1e88e5', transparent: true, opacity: 0.85 }));
  flame.rotation.x = -Math.PI / 2;
  flame.position.set(0, hy, -front - 0.9);
  flame.visible = false;
  g.add(flame);
  return { group: g, wheels, flame };
}

// Turn a car's stats and upgrades into physics numbers.
export function carTuning(key, up) {
  const s = CARS[key].stats;
  const e = up.engine || 0, t = up.tires || 0, n = up.nitro || 0;
  return {
    maxSpeed: 16 + s.speed * 2.6 + e * 4,          // units/sec
    accel: 7 + s.accel * 1.5 + e * 2.5,
    grip: 2.2 + s.handling * 0.35 + t * 0.9,         // lateral slip damping
    turn: 1.5 + s.handling * 0.1 + t * 0.14,
    offroad: s.offroad,
    nitro: n,
    radius: key === 'monster' ? 2.7 : key === 'pickup' ? 2.3 : 2.0,
    crusher: key === 'monster',
  };
}

export class Car {
  constructor(scene) {
    this.scene = scene;
    this.x = 0; this.z = 0; this.heading = 0;
    this.vx = 0; this.vz = 0;
    this.nitroFuel = 1;
    this.boosting = false;
    this.mesh = null;
  }

  setModel(key, paint, upgrades) {
    if (this.mesh) this.scene.remove(this.mesh.group);
    this.key = key;
    this.mesh = buildCarMesh(key, paint);
    this.scene.add(this.mesh.group);
    this.tune = carTuning(key, upgrades);
    this.syncMesh();
  }

  setUpgrades(upgrades) { this.tune = carTuning(this.key, upgrades); }

  place(x, z, heading) { this.x = x; this.z = z; this.heading = heading; this.vx = this.vz = 0; this.syncMesh(); }

  get speed() { return Math.hypot(this.vx, this.vz); }
  get forwardSpeed() { return this.vx * Math.sin(this.heading) + this.vz * Math.cos(this.heading); }

  update(dt, input, colliders, smalls, now) {
    const T = this.tune;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const rx = fz, rz = -fx;
    let vF = this.vx * fx + this.vz * fz;
    let vL = this.vx * rx + this.vz * rz;

    const onRoad = isRoad(this.x, this.z);
    const terrain = onRoad ? 1 : 0.45 + T.offroad * 0.055;
    let maxF = T.maxSpeed * terrain;
    let accel = T.accel * (onRoad ? 1 : 0.6 + T.offroad * 0.04);

    // Nitro
    this.boosting = false;
    if (input.boost && T.nitro > 0 && this.nitroFuel > 0.02 && input.up) {
      this.boosting = true;
      maxF *= 1.2 + 0.1 * T.nitro;
      accel *= 1.8;
      this.nitroFuel = Math.max(0, this.nitroFuel - dt / (2 + T.nitro));
    } else {
      this.nitroFuel = Math.min(1, this.nitroFuel + dt * 0.12);
    }

    if (input.up) vF += accel * dt;
    if (input.down) vF -= (vF > 0.5 ? accel * 2.2 : accel * 0.7) * dt;
    if (!input.up && !input.down) vF -= Math.sign(vF) * Math.min(Math.abs(vF), 5 * dt);
    vF = Math.max(-10, Math.min(maxF, vF));
    if (vF > maxF) vF -= (vF - maxF) * 3 * dt;
    // Off-road drag pulls fast cars down to the terrain limit
    if (vF > maxF) vF = maxF + (vF - maxF) * Math.exp(-3 * dt);

    // Steering scales with speed so you can't spin in place
    const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const speedFactor = Math.max(-1, Math.min(1, vF / 6));
    const sharp = 1 - Math.min(0.45, Math.abs(vF) / (T.maxSpeed * 2.2));
    this.heading += steer * T.turn * sharp * speedFactor * dt * (input.brake ? 1.35 : 1);

    // Lateral grip: low grip = drift
    const grip = input.brake ? T.grip * 0.25 : T.grip * (onRoad ? 1 : 0.8);
    vL *= Math.exp(-grip * dt);
    if (input.brake) vF -= Math.sign(vF) * Math.min(Math.abs(vF), 6 * dt);

    const nfx = Math.sin(this.heading), nfz = Math.cos(this.heading);
    const nrx = nfz, nrz = -nfx;
    this.vx = nfx * vF + nrx * vL;
    this.vz = nfz * vF + nrz * vL;

    this.x += this.vx * dt;
    this.z += this.vz * dt;

    this.collide(colliders, smalls, now);
    this.syncMesh(dt, vF);
    return { onRoad };
  }

  collide(colliders, smalls, now) {
    const r = this.tune.radius;
    for (const b of colliders) {
      const cx = Math.max(b.minX, Math.min(this.x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(this.z, b.maxZ));
      const dx = this.x - cx, dz = this.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (b.water && this.tune.crusher) continue; // monster trucks splash through ponds
        const d = Math.sqrt(d2) || 0.001;
        const nx = d2 ? dx / d : (this.x > (b.minX + b.maxX) / 2 ? 1 : -1);
        const nz = d2 ? dz / d : 0;
        this.x += nx * (r - d); this.z += nz * (r - d);
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) { this.vx -= vn * nx * 1.4; this.vz -= vn * nz * 1.4; this.vx *= 0.7; this.vz *= 0.7; }
      }
    }
    for (const s of smalls) {
      if (s.down > now) continue;
      const dx = this.x - s.x, dz = this.z - s.z;
      const rr = r + s.r;
      if (dx * dx + dz * dz < rr * rr) {
        if (this.tune.crusher && this.speed > 4) {
          s.down = now + 20000; // knocked over; pops back up in 20 s
          s.obj.rotation.z = Math.PI / 2.2 * (dx > 0 ? -1 : 1);
          s.obj.position.y = s.rock ? 0.2 : 0.4;
          continue;
        }
        const d = Math.hypot(dx, dz) || 0.001;
        const nx = dx / d, nz = dz / d;
        this.x = s.x + nx * rr; this.z = s.z + nz * rr;
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) { this.vx -= vn * nx * 1.3; this.vz -= vn * nz * 1.3; this.vx *= 0.75; this.vz *= 0.75; }
      }
    }
  }

  syncMesh(dt = 0, vF = 0) {
    if (!this.mesh) return;
    const g = this.mesh.group;
    g.position.set(this.x, 0, this.z);
    g.rotation.y = this.heading;
    for (const w of this.mesh.wheels) w.children[0].rotation.x += vF * dt * 1.5;
    this.mesh.flame.visible = this.boosting;
    if (this.boosting) this.mesh.flame.scale.setScalar(0.8 + Math.random() * 0.5);
  }
}
