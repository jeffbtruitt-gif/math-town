// Pedestrians who stroll around the block sidewalks and hop out of the way of cars.
import * as THREE from 'three';
import { BLOCK_CENTERS, RIVER, STATIONS } from './world.js';

const SKIN = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
const SHIRT = ['#e63946', '#457b9d', '#2a9d8f', '#f4a261', '#8338ec', '#ffffff', '#264653', '#ffb703', '#6a994e'];
const PANTS = ['#1d3557', '#2b2d42', '#6c584c', '#3a5a40', '#4a4e69', '#adb5bd'];
const HAIR = ['#2b1d0e', '#4a2e12', '#a0522d', '#e5c07b', '#111111'];
const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });

function person(r) {
  const g = new THREE.Group();
  const pick = (a) => a[Math.floor(r() * a.length)];
  const skin = mat(pick(SKIN)), shirt = mat(pick(SHIRT)), pants = mat(pick(PANTS)), hair = mat(pick(HAIR));
  const limb = (w, h, d, m, x, y) => { const pivot = new THREE.Group(); pivot.position.set(x, y, 0); const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.y = -h / 2; b.castShadow = true; pivot.add(b); g.add(pivot); return pivot; };
  const legL = limb(0.22, 0.85, 0.24, pants, -0.13, 0.88), legR = limb(0.22, 0.85, 0.24, pants, 0.13, 0.88);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.28), shirt); torso.position.y = 1.2; torso.castShadow = true; g.add(torso);
  const armL = limb(0.15, 0.62, 0.16, shirt, -0.33, 1.48), armR = limb(0.15, 0.62, 0.16, shirt, 0.33, 1.48);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), skin); head.position.y = 1.72; head.castShadow = true; g.add(head);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), hair); cap.position.y = 1.74; g.add(cap);
  const s = 0.95 + r() * 0.12; g.scale.setScalar(s);
  return { g, legL, legR, armL, armR };
}

export class People {
  constructor(scene, count = 22) {
    let t = 99; const r = () => { t = (t * 16807) % 2147483647; return t / 2147483647; };
    const blocks = [];
    for (const cx of BLOCK_CENTERS) for (const cz of BLOCK_CENTERS) {
      if (cz === RIVER.z) continue;
      blocks.push([cx, cz]);
    }
    this.list = [];
    for (let i = 0; i < count; i++) {
      const [cx, cz] = blocks[Math.floor(r() * blocks.length)];
      const p = person(r);
      scene.add(p.g);
      const station = STATIONS.some((s) => s.block[0] === cx && s.block[1] === cz);
      this.list.push({ ...p, cx, cz, half: 20.9, along: r() * 4, dir: r() < 0.5 ? 1 : -1, speed: 1.1 + r() * 0.6, phase: r() * 6, dodge: 0, station });
    }
  }

  // Position on the loop around a block: s in [0,4), one unit per side.
  static loop(cx, cz, half, s) {
    const side = Math.floor(s) % 4, f = s - Math.floor(s), a = -half + f * 2 * half;
    if (side === 0) return [cx + a, cz + half, 1, 0];
    if (side === 1) return [cx + half, cz - a, 0, -1];
    if (side === 2) return [cx - a, cz - half, -1, 0];
    return [cx - half, cz + a, 0, 1];
  }

  update(dt, car) {
    for (const p of this.list) {
      const [x0, z0] = People.loop(p.cx, p.cz, p.half, p.along);
      const near = Math.hypot(car.x - x0, car.z - z0) < 5 && car.speed > 2;
      if (near) p.dodge = 1.5;
      p.dodge = Math.max(0, p.dodge - dt);
      const walking = p.dodge <= 0;
      if (walking) p.along = (p.along + (p.dir * p.speed * dt) / (2 * p.half) + 4) % 4;
      const [x, z, dx, dz] = People.loop(p.cx, p.cz, p.half, p.along);
      // step in toward the grass while dodging
      const inward = p.dodge > 0 ? 2.6 : 0;
      const ix = x + (p.cx - x) / p.half * inward, iz = z + (p.cz - z) / p.half * inward;
      p.g.position.set(ix, 0.12, iz);
      p.g.rotation.y = Math.atan2(dx * p.dir, dz * p.dir);
      p.phase += dt * (walking ? 7 * p.speed : 0);
      const sw = walking ? Math.sin(p.phase) * 0.6 : 0;
      p.legL.rotation.x = sw; p.legR.rotation.x = -sw;
      p.armL.rotation.x = -sw * 0.8; p.armR.rotation.x = sw * 0.8;
      if (p.dodge > 0) { p.armL.rotation.z = -2.6; p.armR.rotation.z = 2.6; } else { p.armL.rotation.z = 0; p.armR.rotation.z = 0; }
    }
  }
}
