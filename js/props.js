// Many copies of a detailed model (e.g. parked cars), drawn as instanced meshes and only near the camera.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export class NearInstances {
  constructor(range = 120) { this.range = range; this.protos = new Map(); this.spots = []; }

  // Turn a model group (at the origin) into one geometry per material.
  addModel(key, group) {
    group.updateMatrixWorld(true);
    const byMat = new Map();
    group.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      for (let p = o; p; p = p.parent) if (!p.visible) return;
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
      const keep = ['position', 'normal', 'uv', ...(o.material.vertexColors ? ['color'] : [])];
      for (const n of Object.keys(g.attributes)) if (!keep.includes(n)) g.deleteAttribute(n);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!byMat.has(o.material)) byMat.set(o.material, []);
      byMat.get(o.material).push(g);
    });
    const parts = [];
    for (const [mat, geos] of byMat) { const g = mergeGeometries(geos, false); if (g) parts.push({ mat, geo: g }); }
    this.protos.set(key, { parts, count: 0 });
  }

  has(key) { return this.protos.has(key); }

  place(key, x, y, z, ry = 0, scale = 1) {
    const p = this.protos.get(key); if (!p) return false;
    p.count++;
    const m = new THREE.Matrix4().makeRotationY(ry).scale(new THREE.Vector3(scale, scale, scale)).setPosition(x, y, z);
    this.spots.push({ key, x, z, m });
    return true;
  }

  finish(scene) {
    for (const [key, p] of this.protos) {
      p.meshes = p.parts.map(({ mat, geo }) => {
        const im = new THREE.InstancedMesh(geo, mat, Math.max(1, p.count));
        im.count = 0; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.name = 'near:' + key;
        scene.add(im);
        return im;
      });
    }
    let last = -1;
    return (camera, now) => {
      if (now - last < 0.3) return;
      last = now;
      const cx = camera.position.x, cz = camera.position.z, r2 = this.range * this.range;
      for (const p of this.protos.values()) for (const im of p.meshes) im.count = 0;
      for (const s of this.spots) {
        if ((s.x - cx) ** 2 + (s.z - cz) ** 2 > r2) continue;
        for (const im of this.protos.get(s.key).meshes) im.setMatrixAt(im.count++, s.m);
      }
      for (const p of this.protos.values()) for (const im of p.meshes) im.instanceMatrix.needsUpdate = true;
    };
  }
}
