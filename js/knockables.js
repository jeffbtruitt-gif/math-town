// Street lamps and traffic lights that a car can knock over. Every copy of a kind shares one
// instanced mesh per material; knocking one over just changes its own matrix.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const UP = new THREE.Vector3(0, 1, 0);
const FALL = 1.45; // radians: lying on the ground

export class Knockables {
  constructor(scene) { this.scene = scene; this.kinds = new Map(); this.moving = new Set(); }

  // parts: [{ geo, mat }] in the kind's own space (base at the origin, standing up).
  kind(name, parts) {
    const byMat = new Map();
    for (const { geo, mat } of parts) {
      let g = geo.index ? geo.toNonIndexed() : geo;
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!byMat.has(mat)) byMat.set(mat, []);
      byMat.get(mat).push(g);
    }
    this.kinds.set(name, { parts: [...byMat].map(([mat, geos]) => ({ mat, geo: mergeGeometries(geos, false) })), items: [] });
  }

  // Place one; returns the object the car's collision code uses (a "small").
  add(name, x, y, z, ry, r = 0.35) {
    const k = this.kinds.get(name);
    const it = { k, i: k.items.length, x, y, z, ry, tilt: 0, target: 0, axis: new THREE.Vector3(1, 0, 0) };
    k.items.push(it);
    return {
      x, z, r, obj: null, down: 0, breakable: true,
      knock: (sign, dx = sign, dz = 0) => {
        const l = Math.hypot(dx, dz) || 1;
        it.axis.set(dz / l, 0, -dx / l); // tip over away from the car
        it.target = FALL; this.moving.add(it);
      },
      restore: () => { it.target = 0; this.moving.add(it); },
    };
  }

  finish() {
    for (const k of this.kinds.values()) {
      k.meshes = k.parts.map(({ mat, geo }) => {
        const im = new THREE.InstancedMesh(geo, mat, Math.max(1, k.items.length));
        im.castShadow = true; im.receiveShadow = true; im.name = 'knockable';
        this.scene.add(im);
        return im;
      });
      for (const it of k.items) this.write(it);
    }
  }

  write(it) {
    const m = new THREE.Matrix4().makeRotationY(it.ry);
    if (it.tilt) m.premultiply(new THREE.Matrix4().makeRotationAxis(it.axis, it.tilt));
    m.setPosition(it.x, it.y, it.z);
    for (const im of it.k.meshes) { im.setMatrixAt(it.i, m); im.instanceMatrix.needsUpdate = true; }
  }

  update(dt) {
    for (const it of this.moving) {
      const d = it.target - it.tilt;
      const step = (it.target > it.tilt ? 4.5 : 3) * dt; // falls fast, stands back up slower
      if (Math.abs(d) <= step) { it.tilt = it.target; this.moving.delete(it); } else it.tilt += Math.sign(d) * step;
      this.write(it);
    }
  }
}
export { UP };
