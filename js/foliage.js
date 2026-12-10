// Trees, palms and bushes the way games do them:
//  - near: a real trunk + branches with photo "leaf cards" (flat cards with see-through leaf pictures),
//    lit as if the crown were round, swaying in the wind
//  - far:  an "impostor": a picture of the same tree rendered from 8 angles at load time, drawn as one card
// Everything is instanced, so hundreds of trees cost only a few draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const ANGLES = 8, FRAME = 256;

function seeded(seed) {
  let t = seed >>> 0;
  return () => { t += 0x6d2b79f5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}
const loader = new THREE.TextureLoader();

// ---------- geometry builders ----------
function limb(from, to, r0, r1, sides = 6) {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, sides, 1, true);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  g.applyQuaternion(q); g.translate(from.x, from.y, from.z);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len / 2);
  return g;
}
// Three crossed cards at a point; normals point away from the crown center (soft, round lighting).
function cluster(p, size, center, r) {
  const geos = [];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.PlaneGeometry(size, size);
    g.rotateY(r() * Math.PI); g.rotateX((r() - 0.5) * 1.2); g.rotateZ((r() - 0.5) * 0.8);
    g.translate(p.x, p.y, p.z);
    const pos = g.attributes.position, nrm = g.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const n = new THREE.Vector3(pos.getX(i) - center.x, (pos.getY(i) - center.y) * 0.8 + 0.4, pos.getZ(i) - center.z).normalize();
      nrm.setXYZ(i, n.x, n.y, n.z);
    }
    geos.push(g);
  }
  return geos;
}
function frond(len, droop) {
  const g = new THREE.PlaneGeometry(2.0, len, 1, 8);
  g.translate(0, len / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / len;
    p.setXYZ(i, p.getX(i) * (1 - t * 0.45), Math.sin(0.55 - droop * 1.9 * t) * t * len * 0.55, t * len * Math.cos(droop * t));
  }
  g.computeVertexNormals();
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0.2);
  return g;
}

function makeVariant(kind, seed) {
  const r = seeded(seed);
  const wood = [], leaves = [];
  if (kind === 'palm') {
    // coconut palm: a trunk that flares at the base and curves as it leans, a full crown of long drooping fronds
    // with a few young ones standing up in the middle, and a bunch of coconuts under them
    const segs = 11, segH = 0.88 + r() * 0.16, lean = 0.7 + r() * 0.9, dir = r() * Math.PI * 2;
    const rad = (t) => 0.2 + 0.1 * (1 - t) + 0.16 * Math.exp(-t * 14); // swollen foot, slim neck
    let prev = new THREE.Vector3(0, -0.2, 0);
    for (let i = 1; i <= segs; i++) {
      const t = i / segs, off = lean * t * t * 2.6;
      const next = new THREE.Vector3(Math.cos(dir) * off, i * segH, Math.sin(dir) * off);
      wood.push(limb(prev, next, rad((i - 1) / segs), rad(t), 10));
      prev = next;
    }
    const outer = 14;
    for (let i = 0; i < outer; i++) {
      const g = frond(5.0 + r() * 1.6, 0.65 + r() * 0.45);
      g.rotateX(-(r() * 0.25));
      g.rotateY((i / outer) * Math.PI * 2 + r() * 0.25);
      g.translate(prev.x, prev.y + 0.1, prev.z);
      leaves.push(g);
    }
    for (let i = 0; i < 6; i++) {
      const g = frond(3.2 + r() * 1.0, 0.12 + r() * 0.2);
      g.rotateX(-0.3 - r() * 0.2); // stand up a little more
      g.rotateY((i / 6) * Math.PI * 2 + 0.4 + r() * 0.3);
      g.translate(prev.x, prev.y + 0.25, prev.z);
      leaves.push(g);
    }
    // light every frond as part of a round crown (normals point out and up from its middle), so none turn dark
    for (const g of leaves) {
      const pos = g.attributes.position, nrm = g.attributes.normal;
      for (let k = 0; k < pos.count; k++) {
        const n = new THREE.Vector3(pos.getX(k) - prev.x, (pos.getY(k) - prev.y) * 0.6 + 1.6, pos.getZ(k) - prev.z).normalize();
        nrm.setXYZ(k, n.x, n.y, n.z);
      }
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, rr = 0.28 + (i % 2) * 0.1;
      const c = new THREE.SphereGeometry(0.19, 7, 6); c.scale(1, 1.15, 1);
      c.translate(prev.x + Math.cos(a) * rr, prev.y - 0.25 - (i % 3) * 0.14, prev.z + Math.sin(a) * rr); wood.push(c);
    }
  } else if (kind === 'pine') {
    // conifer: straight tapering trunk, whorls of drooping branches covered in fir-twig cards
    const H = 13 + r() * 6, maxR = 3.3 + r() * 0.9, base = 1.8 + r() * 1.2;
    const top = new THREE.Vector3((r() - 0.5) * 0.3, H, (r() - 0.5) * 0.3);
    wood.push(limb(new THREE.Vector3(0, 0, 0), top, 0.38, 0.04, 9));
    const card = (p, dir, len, slot, tiltUp, roll) => {
      // a twig card lying along `dir`; its stem (v = 0) at p
      const g = new THREE.PlaneGeometry(len * 0.75, len);
      g.translate(0, len / 2, 0);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + slot) / 4);
      g.rotateX(Math.PI / 2 - tiltUp); g.rotateZ(roll);            // lie flat-ish, pointing along +z, tip raised a little
      g.rotateY(Math.atan2(dir.x, dir.z));
      g.translate(p.x, p.y, p.z);
      const pos = g.attributes.position, nrm = g.attributes.normal;
      for (let i = 0; i < pos.count; i++) {
        const n = new THREE.Vector3(pos.getX(i) - top.x * pos.getY(i) / H, 0.9, pos.getZ(i) - top.z * pos.getY(i) / H).normalize();
        nrm.setXYZ(i, n.x, n.y, n.z);
      }
      return g;
    };
    for (let y = base; y < H - 0.6; y += 0.55 + r() * 0.25) {
      const t = (y - base) / (H - base);
      const len = maxR * Math.pow(1 - t, 0.85) + 0.5;
      const n = 5 + Math.floor(r() * 3), a0 = r() * 6.28;
      const tp = new THREE.Vector3(top.x * y / H, y, top.z * y / H);
      for (let b = 0; b < n; b++) {
        const a = a0 + (b / n) * Math.PI * 2 + (r() - 0.5) * 0.4;
        const droop = -0.15 - 0.35 * (1 - t) + r() * 0.1;
        const dir = new THREE.Vector3(Math.cos(a), droop, Math.sin(a)).normalize();
        const end = tp.clone().addScaledVector(dir, len);
        if (len > 1.2) wood.push(limb(tp, end, 0.06 * (1 - t) + 0.02, 0.015, 4));
        const steps = Math.max(1, Math.round(len / 0.65));
        const flat = new THREE.Vector3(dir.x, 0, dir.z).normalize(), side = new THREE.Vector3(-flat.z, 0, flat.x);
        for (let k = 0; k < steps; k++) {
          const f = (k + 0.2) / steps, p = tp.clone().addScaledVector(dir, len * f);
          const sz = 1.5 + (1 - f) * 0.9;
          leaves.push(card(p, flat, sz, Math.floor(r() * 4), 0.2 + r() * 0.3, (r() - 0.5) * 0.5));
          for (const sd of [1, -1]) leaves.push(card(p, flat.clone().addScaledVector(side, sd * (0.7 + r() * 0.5)).normalize(), sz * 0.85, Math.floor(r() * 4), 0.15 + r() * 0.4, sd * 0.3));
        }
      }
    }
    for (let k = 0; k < 4; k++) leaves.push(card(new THREE.Vector3(top.x, H - 1.6, top.z), new THREE.Vector3(Math.cos(k * 1.57), 0, Math.sin(k * 1.57)), 2.0, 3, 1.25, 0)); // pointed leader
  } else if (kind === 'bush') {
    const center = new THREE.Vector3(0, 0.8, 0);
    for (let i = 0; i < 7; i++) {
      const a = r() * Math.PI * 2, rr = r() * 0.8;
      leaves.push(...cluster(new THREE.Vector3(Math.cos(a) * rr, 0.6 + r() * 0.7, Math.sin(a) * rr), 1.5 + r() * 0.4, center, r));
    }
  } else {
    // broadleaf / flowering tree: curved trunk, branches, leaf clusters around the crown
    const small = kind === 'flower';
    const H = (small ? 3.4 : 4.6) + r() * 1.6, crownR = (small ? 2.2 : 2.9) + r() * 0.8;
    const lean = new THREE.Vector3((r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.6);
    const top = new THREE.Vector3(lean.x, H, lean.z);
    const mid = new THREE.Vector3(lean.x * 0.4, H * 0.5, lean.z * 0.4);
    wood.push(limb(new THREE.Vector3(0, 0, 0), mid, 0.34, 0.27, 8), limb(mid, top, 0.27, 0.18, 8));
    const center = new THREE.Vector3(top.x, H + crownR * 0.45, top.z);
    const nb = 4 + Math.floor(r() * 3), ends = [];
    for (let b = 0; b < nb; b++) {
      const a = (b / nb) * Math.PI * 2 + r() * 0.5, up = 0.55 + r() * 0.5;
      const start = new THREE.Vector3().lerpVectors(mid, top, 0.4 + r() * 0.6);
      const end = start.clone().add(new THREE.Vector3(Math.cos(a) * crownR * 0.8, crownR * up, Math.sin(a) * crownR * 0.8));
      wood.push(limb(start, end, 0.13, 0.06, 5));
      ends.push(end);
      for (let s = 0; s < 2; s++) {
        const a2 = a + (r() - 0.5) * 1.4;
        const e2 = end.clone().add(new THREE.Vector3(Math.cos(a2) * 0.9, 0.5 + r() * 0.6, Math.sin(a2) * 0.9));
        wood.push(limb(end, e2, 0.06, 0.03, 4)); ends.push(e2);
      }
    }
    for (const e of ends) leaves.push(...cluster(e, 2.1 + r() * 0.6, center, r));
    for (let i = 0; i < 10; i++) {
      const a = r() * Math.PI * 2, el = r() * 1.2 - 0.2;
      const p = center.clone().add(new THREE.Vector3(Math.cos(a) * Math.cos(el) * crownR * 0.75, Math.sin(el) * crownR * 0.6, Math.sin(a) * Math.cos(el) * crownR * 0.75));
      leaves.push(...cluster(p, 2.3, center, r));
    }
  }
  const clean = (list) => list.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; });
  const woodGeo = wood.length ? mergeGeometries(clean(wood)) : null;
  const leafGeo = mergeGeometries(clean(leaves));
  const box = new THREE.Box3().setFromBufferAttribute(leafGeo.attributes.position);
  if (woodGeo) box.union(new THREE.Box3().setFromBufferAttribute(woodGeo.attributes.position));
  return { woodGeo, leafGeo, box };
}

// Palm trunk: pale grey-brown with the rings left by old fronds.
function palmBarkTexture() {
  const W = 128, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), r = seeded(77);
  g.fillStyle = '#9a8b74'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { // grain: short vertical streaks
    const v = 120 + Math.floor(r() * 70); g.fillStyle = `rgba(${v},${v - 12},${v - 30},0.35)`;
    g.fillRect(r() * W, r() * H, 1 + r() * 2, 6 + r() * 20);
  }
  const rings = 14;
  for (let k = 0; k < rings; k++) {
    const y = (k + 0.5) * H / rings + (r() - 0.5) * 6;
    g.fillStyle = 'rgba(60,48,36,0.55)'; g.fillRect(0, y, W, 3 + r() * 3);   // the dark scar
    g.fillStyle = 'rgba(205,192,168,0.45)'; g.fillRect(0, y - 4, W, 3);     // a pale lip above it
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

// ---------- wind ----------
function addWind(mat, uTime, strength) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wpos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float h = max(0.0, position.y - 1.0);
        float w = sin(uTime * 1.3 + wpos.x * 0.21 + wpos.z * 0.17) + 0.4 * sin(uTime * 3.1 + position.x * 1.7);
        transformed.x += w * ${strength.toFixed(3)} * h;
        transformed.z += w * ${(strength * 0.6).toFixed(3)} * h;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal); // both sides lit the same way (no dark back faces)');
  };
}

// ---------- impostor material (camera-facing card, picks the frame for the view angle) ----------
function impostorMaterial(atlas, size) {
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uSize: { value: new THREE.Vector2(size.x, size.y) } }]);
  uniforms.map = { value: atlas }; // render-target textures can't be cloned, so set it after merging
  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    vertexShader: `
      #include <common>
      #include <fog_pars_vertex>
      uniform vec2 uSize; varying vec2 vUv;
      void main() {
        vec3 inst = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float s = length(instanceMatrix[0].xyz);
        vec3 toCam = cameraPosition - inst; toCam.y = 0.0; toCam = normalize(toCam);
        vec3 right = vec3(toCam.z, 0.0, -toCam.x);
        vec3 p = inst + right * position.x * uSize.x * s + vec3(0.0, 1.0, 0.0) * (position.y + 0.5) * uSize.y * s;
        float yaw = atan(-instanceMatrix[0].z, instanceMatrix[0].x);
        float ang = atan(toCam.x, toCam.z) - yaw;
        float idx = mod(floor(ang / 6.2831853 * ${ANGLES}.0 + 0.5), ${ANGLES}.0);
        vUv = vec2((uv.x + idx) / ${ANGLES}.0, uv.y);
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      uniform sampler2D map; varying vec2 vUv;
      void main() {
        vec4 c = texture2D(map, vUv);
        if (c.a < 0.5) discard;
        gl_FragColor = vec4(c.rgb, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

export class Foliage {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer;
    this.items = [];          // {kind, v, x, y, z, yaw, s, down}
    this.uTime = { value: 0 };
    this.nearDist = 120;
    this.dirty = true; this.acc = 0;
  }
  add(kind, x, z, y = 0, scale = 1) {
    if (this.skip && this.skip(x, z)) return null;
    const variant = this.items.length % 3;
    const item = { kind, v: variant, x, y, z, yaw: ((x * 12.9898 + z * 78.233) % 6.283), s: scale * (0.85 + (Math.abs(Math.sin(x * 3.1 + z)) * 0.35)), down: 0, tilt: 0 };
    this.items.push(item);
    return item;
  }
  // Colliders the car uses; the monster truck can knock trees over.
  smalls() {
    return this.items.filter((it) => it.kind !== 'bush').map((it) => ({
      x: it.x, z: it.z, r: it.kind === 'palm' ? 0.5 : 0.6, down: 0,
      knock: (sign) => { it.tilt = sign * 1.35; this.dirty = true; },
      restore: () => { it.tilt = 0; this.dirty = true; },
    }));
  }

  async build() {
    const get = async (url, srgb = true, repeat) => {
      const t = await loader.loadAsync(url);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
      return t;
    };
    const [pineBark, pineBarkN, firTwigs] = await Promise.all([
      get('textures/foliage/pine_bark_diff_512.jpg', true, [1, 1]), get('textures/foliage/pine_bark_nor_512.jpg', false, [1, 1]), get('textures/foliage/fir_twigs.png'),
    ]);
    const [bark, barkN, leavesA, leavesB, flower, frond] = await Promise.all([
      get('textures/foliage/bark_diff_1k.jpg', true, [1, 1]), get('textures/foliage/bark_nor_1k.jpg', false, [1, 1]),
      get('textures/foliage/leaves_a.png'), get('textures/foliage/leaves_b.png'),
      get('textures/foliage/leaves_flower.png'), get('textures/foliage/palm_frond.png'),
    ]);
    const tex = { bark, barkN, leavesA, leavesB, flower, frond };
    const barkMat = new THREE.MeshStandardMaterial({ map: tex.bark, normalMap: tex.barkN, roughness: 0.95 });
    const leafMat = (map, strength) => { const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75 }); addWind(m, this.uTime, strength); return m; };
    const mats = { broad: [leafMat(tex.leavesA, 0.035), leafMat(tex.leavesB, 0.035)], flower: [leafMat(tex.flower, 0.035)], palm: [leafMat(tex.frond, 0.05)], bush: [leafMat(tex.leavesB, 0.02)], pine: [leafMat(firTwigs, 0.012)] };
    mats.pine[0].color.set('#9db58a');
    const pineBarkMat = new THREE.MeshStandardMaterial({ map: pineBark, normalMap: pineBarkN, roughness: 0.95 });
    const palmBarkMat = new THREE.MeshStandardMaterial({ map: palmBarkTexture(), normalMap: tex.barkN, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.92 });
    this.groups = [];
    for (const kind of ['broad', 'flower', 'palm', 'bush', 'pine']) {
      for (let v = 0; v < 3; v++) {
        const list = this.items.filter((it) => it.kind === kind && it.v === v);
        if (!list.length) continue;
        const V = makeVariant(kind, 1000 + v * 77 + kind.length * 13);
        const lm = mats[kind][v % mats[kind].length];
        const bm = kind === 'pine' ? pineBarkMat : kind === 'palm' ? palmBarkMat : barkMat;
        const woodInst = V.woodGeo ? new THREE.InstancedMesh(V.woodGeo, bm, list.length) : null;
        const leafInst = new THREE.InstancedMesh(V.leafGeo, lm, list.length);
        for (const m of [woodInst, leafInst]) if (m) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.name = `foliage:${kind}`; this.scene.add(m); }
        // impostor atlas: render this variant from 8 angles
        const size = new THREE.Vector2(Math.max(V.box.max.x - V.box.min.x, V.box.max.z - V.box.min.z) * 1.05, V.box.max.y * 1.04);
        const atlas = kind === 'bush' ? null : this.renderAtlas(V, bm, lm, size);
        let impInst = null;
        if (atlas) {
          const quad = new THREE.PlaneGeometry(1, 1);
          impInst = new THREE.InstancedMesh(quad, impostorMaterial(atlas, size), list.length);
          impInst.frustumCulled = false; impInst.name = `impostor:${kind}`; this.scene.add(impInst);
        }
        this.groups.push({ kind, list, woodInst, leafInst, impInst });
      }
    }
    this.dirty = true;
  }

  renderAtlas(V, barkMat, leafMat, size) {
    const r = this.renderer;
    const rt = new THREE.WebGLRenderTarget(FRAME * ANGLES, FRAME, { samples: 4 });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight('#e8f3ff', '#4d5a3a', 1.6));
    const sun = new THREE.DirectionalLight('#fff1d6', 2.6); sun.position.set(3, 8, 6); sc.add(sun);
    const holder = new THREE.Group(); sc.add(holder);
    const leafPlain = leafMat.clone(); leafPlain.onBeforeCompile = () => {};
    if (V.woodGeo) holder.add(new THREE.Mesh(V.woodGeo, barkMat));
    holder.add(new THREE.Mesh(V.leafGeo, leafPlain));
    const cam = new THREE.OrthographicCamera(-size.x / 2, size.x / 2, size.y, 0, 0.1, 200);
    cam.position.set(0, 0, 60); cam.lookAt(0, 0, 0);
    const prev = { target: r.getRenderTarget(), color: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha() };
    r.setClearColor(0x000000, 0);
    rt.scissorTest = false; r.setRenderTarget(rt); r.clear();
    rt.scissorTest = true;
    for (let k = 0; k < ANGLES; k++) {
      holder.rotation.y = -(k / ANGLES) * Math.PI * 2;
      // the renderer reads the target's viewport when the target is set, so set it each time
      rt.viewport.set(k * FRAME, 0, FRAME, FRAME); rt.scissor.set(k * FRAME, 0, FRAME, FRAME);
      r.setRenderTarget(rt);
      r.render(sc, cam);
    }
    rt.scissorTest = false;
    rt.viewport.set(0, 0, FRAME * ANGLES, FRAME); rt.scissor.set(0, 0, FRAME * ANGLES, FRAME);
    r.setRenderTarget(prev.target); r.setClearColor(prev.color, prev.alpha);
    return rt.texture;
  }

  update(dt, camera, now) {
    this.uTime.value = now / 1000;
    this.acc += dt;
    if (!this.groups || (!this.dirty && this.acc < 0.35)) return;
    this.acc = 0; this.dirty = false;
    const cx = camera.position.x, cz = camera.position.z, near2 = this.nearDist * this.nearDist;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
    for (const G of this.groups) {
      let n = 0, f = 0;
      for (const it of G.list) {
        e.set(0, it.yaw, it.tilt, 'YXZ'); q.setFromEuler(e);
        pos.set(it.x, it.y, it.z); sc.setScalar(it.s); m.compose(pos, q, sc);
        const d2 = (it.x - cx) ** 2 + (it.z - cz) ** 2;
        if (d2 < (G.kind === 'pine' ? near2 * 0.45 : near2) || !G.impInst) { if (G.woodInst) G.woodInst.setMatrixAt(n, m); G.leafInst.setMatrixAt(n, m); n++; }
        else { G.impInst.setMatrixAt(f, m); f++; }
      }
      if (G.woodInst) { G.woodInst.count = n; G.woodInst.instanceMatrix.needsUpdate = true; }
      G.leafInst.count = n; G.leafInst.instanceMatrix.needsUpdate = true;
      if (G.impInst) { G.impInst.count = f; G.impInst.instanceMatrix.needsUpdate = true; }
    }
  }
}

// One full-detail tree as an ordinary mesh (for special spots like the treehouse in the yard).
let SINGLE_MATS = null;
export function singleTree(kind = 'broad', seed = 7) {
  if (!SINGLE_MATS) {
    const t = (u, srgb = true) => { const x = loader.load(u); if (srgb) x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x; };
    SINGLE_MATS = {
      bark: new THREE.MeshStandardMaterial({ map: t('textures/foliage/bark_diff_1k.jpg'), normalMap: t('textures/foliage/bark_nor_1k.jpg', false), roughness: 0.95 }),
      leaf: new THREE.MeshStandardMaterial({ map: t('textures/foliage/leaves_a.png'), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75 }),
    };
    SINGLE_MATS.leaf.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);'); };
  }
  const V = makeVariant(kind, seed), g = new THREE.Group();
  if (V.woodGeo) { const w = new THREE.Mesh(V.woodGeo, SINGLE_MATS.bark); w.castShadow = w.receiveShadow = true; g.add(w); }
  const l = new THREE.Mesh(V.leafGeo, SINGLE_MATS.leaf); l.castShadow = true; l.receiveShadow = true; g.add(l);
  return g;
}
