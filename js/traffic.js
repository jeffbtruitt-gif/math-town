// Ambient traffic: cars that loop around blocks in the right-hand lane and stop for the player.
import { buildCarMesh } from './car.js';
import { npcKeys } from './models.js';
import { heightAt, TOUR } from './terrain.js';

const LANE = 3.4;
// Built-in shapes, used only when no realistic model loaded.
const KEYS = ['compact', 'pickup', 'muscle', 'compact', 'pickup', 'supercar', 'compact', 'muscle'];
const PAINTS = ['#e0533d', '#f5f5f5', '#222831', '#4fa3ff', '#ffb020', '#00c2c7', '#8d6e63', '#38c172'];

// A loop is a rectangle of road centerlines; cars drive it clockwise (seen from above).
const LOOPS = [
  [-90, -30, -30, 30], [-90, -30, 90, 150], [30, 90, -90, -30], [-90, -30, -150, -90],
  [90, 150, -30, 90], [-30, 90, 30, 150], [-30, 90, -150, -90], [90, 150, 30, 150],
  'tour', 'tour',
  [-90, 150, -332, -150], // round South City along Ocean Drive
];

function loopPath([x0, x1, z0, z1]) {
  // corners in driving order, then shift each leg into its right-hand lane
  const pts = [[x0, z0], [x0, z1], [x1, z1], [x1, z0]];
  const path = [];
  for (let i = 0; i < 4; i++) {
    const a = pts[i], b = pts[(i + 1) % 4];
    const dx = Math.sign(b[0] - a[0]), dz = Math.sign(b[1] - a[1]);
    const rx = -dz, rz = dx; // right-hand side of the direction of travel
    path.push([a[0] + rx * LANE + dx * LANE, a[1] + rz * LANE + dz * LANE]);
    path.push([b[0] + rx * LANE - dx * LANE, b[1] + rz * LANE - dz * LANE]);
  }
  return path;
}

export class Traffic {
  constructor(scene) {
    this.cars = [];
    const pool = npcKeys();
    LOOPS.forEach((loop, i) => {
      const key = pool.length ? pool[i % pool.length] : KEYS[i % KEYS.length];
      const m = buildCarMesh(key, PAINTS[i % PAINTS.length], { builtin: !pool.length });
      scene.add(m.group);
      const path = loop === 'tour' ? TOUR : loopPath(loop);
      const start = loop === 'tour' ? (i === 8 ? 0 : Math.floor(TOUR.length / 2)) : Math.floor((i * 3) % path.length);
      const [x, z] = path[start];
      this.cars.push({ m, path, next: (start + 1) % path.length, x, z, heading: 0, speed: 0, cruise: 9 + (i % 3) * 2, r: key === 'pickup' ? 2.5 : 2.0 });
    });
  }

  update(dt, player) {
    for (const c of this.cars) {
      const [tx, tz] = c.path[c.next];
      const dx = tx - c.x, dz = tz - c.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.5) { c.next = (c.next + 1) % c.path.length; continue; }
      const want = Math.atan2(dx, dz);
      let diff = want - c.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      c.heading += diff * Math.min(1, dt * 4);
      // slow for corners, stop if the player (or another car) is just ahead
      let target = Math.abs(diff) > 0.4 ? c.cruise * 0.45 : c.cruise;
      const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
      const blocked = (ox, oz) => { const ax = ox - c.x, az = oz - c.z; const ahead = ax * fx + az * fz; const side = Math.abs(ax * fz - az * fx); return ahead > 0 && ahead < 10 && side < 2.8; };
      if (blocked(player.x, player.z)) target = 0;
      for (const o of this.cars) if (o !== c && blocked(o.x, o.z)) target = Math.min(target, 0);
      c.speed += (target - c.speed) * Math.min(1, dt * (target < c.speed ? 4 : 1.2));
      c.x += fx * c.speed * dt; c.z += fz * c.speed * dt;
      const hf = heightAt(c.x + fx * 1.7, c.z + fz * 1.7), hb = heightAt(c.x - fx * 1.7, c.z - fz * 1.7);
      c.m.group.position.set(c.x, heightAt(c.x, c.z), c.z);
      c.m.group.rotation.order = 'YXZ';
      c.m.group.rotation.set(-Math.atan2(hf - hb, 3.4), c.heading, 0);
      for (const w of c.m.wheels) w.children[0].rotation.x += c.speed * dt * 1.6;
      for (const w of c.m.modelSpin || []) w.node.rotation[w.axis] += w.sign * c.speed * dt * 1.6;
      c.m.tailM.emissive.set(c.speed < target - 0.5 || target === 0 ? '#ff1a1a' : '#5a0000');
    }
  }

  // Moving obstacles for the player's collision check
  get obstacles() { return this.cars; }
}

