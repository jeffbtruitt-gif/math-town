// Close-up grass: a thick field of real grass blades on the lawns around the car (Medium and High only).
// Blades are scattered once around the existing lawn grass spots and stored in a grid of 12-unit squares.
// Each time the car moves into a new square, only the squares near it are copied into one instanced mesh,
// so the whole field is one draw call. Blades shrink away at the edge of the area, so there is no hard line,
// and they sway in the wind like the bigger tufts.
import * as THREE from 'three';

const CELL = 12;

function clumpGeometry() {
  // five curved blades fanned out from one root, each a 3-section strip that narrows to a point
  const pos = [], col = [], nrm = [];
  const root = new THREE.Color('#2f4a17'), tip = new THREE.Color('#a8c860');
  for (let b = 0; b < 5; b++) {
    const a = (b / 5) * Math.PI * 2 + 0.4, r = 0.07, bx = Math.cos(a) * r, bz = Math.sin(a) * r;
    const h = 0.32 + ((b * 37) % 5) * 0.05, lean = 0.12 + ((b * 13) % 3) * 0.05, w = 0.035;
    const dx = Math.cos(a), dz = Math.sin(a), sx = -dz * w, sz = dx * w; // lean outward; width sideways
    const pts = [0, 0.33, 0.66, 1].map((t) => [bx + dx * lean * t * t, h * t, bz + dz * lean * t * t, 1 - t]);
    for (let s = 0; s < 3; s++) {
      const [x0, y0, z0, k0] = pts[s], [x1, y1, z1, k1] = pts[s + 1];
      const L0 = [x0 - sx * k0, y0, z0 - sz * k0], R0 = [x0 + sx * k0, y0, z0 + sz * k0];
      const L1 = [x1 - sx * k1, y1, z1 - sz * k1], R1 = [x1 + sx * k1, y1, z1 + sz * k1];
      const c0 = root.clone().lerp(tip, s / 3), c1 = root.clone().lerp(tip, (s + 1) / 3);
      for (const [p, c] of [[L0, c0], [R0, c0], [R1, c1], [L0, c0], [R1, c1], [L1, c1]]) { pos.push(...p); col.push(c.r, c.g, c.b); nrm.push(0, 1, 0); }
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); // lit like the ground under it
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export class NearGrass {
  // spots: the lawn grass spots [x, z, y, size] the world already worked out
  constructor(scene, spots, { perSpot = 9, spread = 1.1, max = 40000, isRoad = () => false } = {}) {
    this.cells = new Map();
    let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const [sx, sz, sy] of spots) {
      for (let i = 0; i < perSpot; i++) {
        const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * spread, x = sx + Math.cos(a) * r, z = sz + Math.sin(a) * r;
        if (isRoad(x, z)) continue;
        const key = Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
        let c = this.cells.get(key); if (!c) { c = []; this.cells.set(key, c); }
        c.push(x, sy, z, 0.75 + rnd() * 0.6);
      }
    }
    this.max = max;
    const g = clumpGeometry();
    this.data = new Float32Array(max * 4);
    this.attr = new THREE.InstancedBufferAttribute(this.data, 4); this.attr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aSpot', this.attr); g.instanceCount = 0;
    this.uTime = { value: 0 }; this.uCenter = { value: new THREE.Vector3() }; this.uRadius = { value: 30 };
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uTime: this.uTime, uCenter: this.uCenter, uRadius: this.uRadius });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aSpot; uniform float uTime, uRadius; uniform vec3 uCenter; varying vec3 vGW;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        float d = distance(aSpot.xz, uCenter.xz);
        float fade = smoothstep(uRadius, uRadius * 0.7, d);                 // shrink away at the edge
        float ang = fract(sin(dot(aSpot.xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831;
        float c = cos(ang), s = sin(ang);
        transformed = vec3(c * transformed.x - s * transformed.z, transformed.y, s * transformed.x + c * transformed.z) * aSpot.w * fade;
        float sway = sin(uTime * 1.9 + aSpot.x * 0.35 + aSpot.z * 0.27) * 0.12 * transformed.y;
        transformed.x += sway; transformed.z += sway * 0.6;
        transformed += aSpot.xyz;
        vGW = transformed;`)
        .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(transformed, 1.0); gl_Position = projectionMatrix * mvPosition;')
        .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(transformed, 1.0);');
      // tint the blades with the same soft patches as the lawn under them
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vGW;
        float gH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float gN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(gH(i), gH(i + vec2(1.0, 0.0)), f.x), mix(gH(i + vec2(0.0, 1.0)), gH(i + vec2(1.0, 1.0)), f.x), f.y); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= mix(0.7, 1.15, gN(vGW.xz * 0.045) * 0.6 + gN(vGW.xz * 0.23) * 0.4);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.3, 1.08, 0.62), smoothstep(0.55, 0.9, gN(vGW.xz * 0.018 + 7.3)) * 0.7);`);
    };
    mat.customProgramCacheKey = () => 'nearGrass';
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.name = 'nearGrass';
    scene.add(this.mesh);
    this.cellKey = ''; this.radius = 30;
  }

  update(dt, cx, cz, enabled, radius) {
    this.mesh.visible = enabled;
    if (!enabled) return;
    this.uTime.value += dt;
    this.uCenter.value.set(cx, 0, cz); this.uRadius.value = radius;
    const key = Math.floor(cx / CELL) + ',' + Math.floor(cz / CELL) + ',' + radius;
    if (key === this.cellKey) return;
    this.cellKey = key;
    // gather the squares near the car into the instance buffer
    const gx = Math.floor(cx / CELL), gz = Math.floor(cz / CELL), n = Math.ceil(radius / CELL) + 1;
    let k = 0;
    for (let i = -n; i <= n && k < this.max; i++) for (let j = -n; j <= n && k < this.max; j++) {
      const c = this.cells.get((gx + i) + ',' + (gz + j)); if (!c) continue;
      const take = Math.min(c.length / 4, this.max - k);
      this.data.set(c.subarray ? c.subarray(0, take * 4) : c.slice(0, take * 4), k * 4); k += take;
    }
    this.mesh.geometry.instanceCount = k;
    this.attr.clearUpdateRanges(); this.attr.addUpdateRange(0, k * 4); this.attr.needsUpdate = true;
  }
}
