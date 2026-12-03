// Poly Haven photo textures (CC0) with normal maps, shared between materials.
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const cache = {};
function base(name, kind) {
  const key = name + kind;
  if (!cache[key]) {
    const t = loader.load(`textures/pbr/${name}_${kind}_1k.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (kind === 'diff') t.colorSpace = THREE.SRGBColorSpace;
    cache[key] = t;
  }
  return cache[key];
}
// A material with a photo color map and normal map, tiled repeatX x repeatY times, tinted by color.
export function pbrMat(name, repeatX, repeatY, { color = '#ffffff', normal = true, normalScale = 1, roughness = 0.9, ...extra } = {}) {
  const map = base(name, 'diff').clone(); map.repeat.set(repeatX, repeatY);
  const m = new THREE.MeshStandardMaterial({ map, color, roughness, metalness: 0, ...extra });
  if (normal) { const n = base(name, 'nor').clone(); n.repeat.set(repeatX, repeatY); m.normalMap = n; m.normalScale.set(normalScale, normalScale); }
  return m;
}
// Just a normal map (to add surface bumps to a material that keeps its own color map).
export function normalOnly(name, repeatX, repeatY) {
  const n = base(name, 'nor').clone(); n.repeat.set(repeatX, repeatY); return n;
}
