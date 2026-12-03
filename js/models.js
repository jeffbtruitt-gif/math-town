// Optional glTF car models (e.g. free CC-BY models from Sketchfab).
// Put files in models/cars/ and list them in models/cars/manifest.json.
// Any car without a model keeps its built-in shape.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Target length (meters along the car) so every model matches the physics size.
const LENGTH = { compact: 4.1, pickup: 5.3, muscle: 5.1, monster: 5.6, supercar: 4.8 };

export const MODELS = {};   // key -> { scene, credit, paintable }
export const CREDITS = [];  // [{ car, title, author, url, license }]

export async function loadCarModels(base = 'models/cars/') {
  let manifest;
  try {
    const res = await fetch(base + 'manifest.json', { cache: 'no-cache' });
    if (!res.ok) return;
    manifest = await res.json();
  } catch (e) { return; }
  const loader = new GLTFLoader();
  await Promise.all(Object.entries(manifest).map(async ([key, entry]) => {
    if (!LENGTH[key] || !entry || !entry.file) return;
    try {
      const gltf = await loader.loadAsync(base + entry.file);
      const root = gltf.scene;
      root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      // Normalize: length along +z, sitting on the ground, centered.
      const wrap = new THREE.Group();
      wrap.add(root);
      let box = new THREE.Box3().setFromObject(root);
      let size = box.getSize(new THREE.Vector3());
      if (size.x > size.z) { root.rotation.y = Math.PI / 2; }
      if (entry.flip) root.rotation.y += Math.PI;
      if (entry.rotateY) root.rotation.y += (entry.rotateY * Math.PI) / 180;
      root.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(root);
      size = box.getSize(new THREE.Vector3());
      const s = (entry.length || LENGTH[key]) / Math.max(size.z, 0.001);
      root.scale.multiplyScalar(s);
      root.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(root);
      const c = box.getCenter(new THREE.Vector3());
      root.position.x -= c.x; root.position.z -= c.z; root.position.y -= box.min.y;
      // Which materials take the paint color
      const pattern = new RegExp(entry.paintMaterial || 'paint|body|carpaint|car_paint|exterior', 'i');
      const paintable = [];
      root.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => { if (m && pattern.test(m.name || '')) paintable.push(m.name); });
      });
      MODELS[key] = { scene: wrap, paintable: new Set(paintable) };
      if (entry.credit) CREDITS.push({ car: key, ...entry.credit });
    } catch (e) {
      console.warn(`Could not load model for ${key}:`, e.message);
    }
  }));
}

// A fresh copy of a loaded model, with its own paintable materials.
export function cloneModel(key, paint) {
  const M = MODELS[key];
  if (!M) return null;
  const g = M.scene.clone(true);
  g.traverse((o) => {
    if (!o.isMesh) return;
    const swap = (m) => {
      if (!m || !M.paintable.has(m.name)) return m;
      const c = m.clone();
      if (paint && c.color) c.color.set(paint);
      return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
  return g;
}
