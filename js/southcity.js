// South City: a modular city-block model ("Neighbourhood City Modular lowpoly" by golukumar on Sketchfab)
// set in the land the island gained in the south. The model is big, so it streams in after the game starts;
// its buildings are solid straight away (boxes worked out from its geometry, in the model's own units).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { CITY } from './terrain.js';
import { CREDITS } from './models.js';

// The model's paved base plate, in model units.
const PLATE = { x0: -18.31, x1: 23.69, z0: -20.13, z1: 17.95 };
// It's turned a quarter so its open east side (no buildings on that edge) faces the downtown streets:
// the model's +x points north (+z) and its +z points west (-x).
export const CITY_SCALE = (CITY.z1 - CITY.z0) / (PLATE.x1 - PLATE.x0);
const MXC = (PLATE.x0 + PLATE.x1) / 2, MZC = (PLATE.z0 + PLATE.z1) / 2, CX = (CITY.x0 + CITY.x1) / 2, CZ = (CITY.z0 + CITY.z1) / 2;
const toX = (mz) => CX - (mz - MZC) * CITY_SCALE;
const toZ = (mx) => CZ + (mx - MXC) * CITY_SCALE;
// [minX, maxX, minZ, maxZ, top] per building piece (model units)
const BOXES = [
  [1.5, 3.75, -21.25, -20.75, 3.3],[2, 3.25, -20.75, -20.25, 4.4],[1.5, 3.75, -20.25, -10, 6.2],[1, 1.5, -19.75, -18.25, 5.5],[3.75, 4.25, -19.75, -18.25, 5.8],[-6.25, -4.25, -19.25, -19, 2.6],
  [-0.5, 0.75, -19.25, -18.75, 3.3],[4.75, 5.75, -19.25, -18.75, 3.3],[-7.75, -4.5, -19, -17.25, 10],[-8.5, -7.75, -18.75, -9.5, 10],[0, 1, -18.75, -18.25, 5.5],[-1.25, -1, -18.25, -16.25, 3.2],
  [-1, -0.5, -18.25, -16.25, 5.8],[-0.5, 1.5, -18.25, -16, 6],[3.75, 5.75, -18.25, -16, 6],[5.75, 6.5, -18.25, -17, 5.8],[6.5, 6.75, -18.25, -16.25, 2.6],[-9.25, -9, -17.75, -15.75, 7.9],
  [-9, -8.5, -17.75, -10, 9.9],[-4.25, -3.5, -17.75, -10, 9.9],[-3.5, -3.25, -17.75, -15.75, 7.9],[-7.75, -5, -17.25, -9.25, 10],[-5, -4.25, -17.25, -16.25, 10.2],[-5, -4.25, -16.25, -10, 10],
  [-0.5, 0, -16, -14.25, 3.2],[0, 1.5, -16, -14.25, 5.5],[3.75, 5.5, -16, -14.25, 5.5],[-9.25, -9, -14.5, -11.5, 7.2],[-3.5, -3.25, -14.5, -12, 7.2],[-9.5, -9.25, -14.25, -12, 7.1],
  [-0.5, 1.5, -14.25, -12, 6],[3.75, 5.75, -14.25, -12, 6.6],[-1, -0.5, -13.75, -12.5, 5.5],[5.75, 6.5, -13.75, -12.5, 5.6],[-18.25, -16, -13.25, -13, 6.6],[-16, -14.5, -13.25, -12.25, 9.9],
  [-18, -16, -13, -12.25, 9.9],[-18.25, -14.25, -12.25, -8, 10],[0, 1.5, -12, -11.5, 5.4],[3.75, 5.5, -12, -11.5, 5.5],[-14.25, -13.75, -11.75, -8, 9.8],[-13.75, -13.5, -11.5, -8, 9.2],
  [0.75, 1.5, -11.5, -10.5, 5.4],[3.75, 4.5, -11.5, -10, 5.5],[-13.5, -13.25, -10.5, -8, 3.2],[1.5, 2, -10, -9, 3.5],[2, 3.25, -10, -9.5, 4.4],[2, 3.75, -9.5, -9, 3.2],
  [-18.25, -16.25, -8, -2, 10],[-16.25, -14.25, -8, -6.25, 9.8],[-14.25, -14, -8, -5.75, 7.8],[-16.25, -14.25, -6.25, -2, 10],[-13.5, -13, -6.25, -2.25, 5.8],[-14.25, -13.75, -5.75, -2.5, 9.8],
  [-13.75, -13.5, -5.5, -2.5, 8.9],[-5.5, -3.25, -5.25, -4.75, 7.5],[-3.25, -1.25, -5.25, -5, 5.2],[-7, -1.5, -4.75, -4.25, 9.5],[-8.25, -7.5, -4.25, -2.25, 9.2],[-7.5, -1.25, -4.25, 0, 10.6],
  [-1.25, -0.25, -4.25, -2.25, 9.5],[-8, -7.5, -2.25, -1, 9.8],[-1.25, -0.5, -2.25, -1, 9.8],[-18, -14.5, -2, -1.5, 9],[-18, -14.25, -1.5, -1, 5.8],[6.5, 10.75, -1.5, -0.5, 3.8],
  [10.75, 11.5, -1.5, -0.25, 1.9],[-16.25, -14.25, -1, -0.75, 5.8],[6.5, 7.5, -0.5, 4.75, 3.9],[7.5, 9.75, -0.5, 3.75, 4],[9.75, 10.75, -0.5, 4.75, 3.9],[10.75, 11, -0.25, 4.5, 1.8],
  [-6.5, -6, 0, 1.75, 7.2],[-6, -5.5, 0, 1.75, 8.4],[-5.5, -3.25, 0, 6, 10],[-3.25, -2.5, 0, 1.75, 9.6],[-2.5, -2, 0, 1.75, 7.2],[6, 6.5, 0.5, 1.75, 1.9],
  [-7.5, -5.5, 1.75, 6, 10],[-3.25, -1.25, 1.75, 6, 10],[-7.75, -7.5, 2.25, 6, 9.2],[-1.25, -0.75, 2.25, 6, 9.8],[-0.75, -0.5, 2.5, 6, 9.2],[-8.25, -8, 3.75, 5.75, 6.6],
  [-8, -7.75, 3.75, 6, 9.2],[-0.5, -0.25, 3.75, 5.75, 6.6],[7.5, 9.75, 3.75, 4.75, 3.5],[-16, -14.5, 5.75, 6.25, 11.9],[-17.75, -16.5, 6, 6.75, 13.5],[-7, -1.5, 6, 6.5, 9.5],
  [-16.5, -14.5, 6.25, 6.75, 13.5],[-7, -5.5, 6.5, 7, 5.2],[-5.5, -3.25, 6.5, 7, 7.2],[-3.25, -1.25, 6.5, 7, 5.2],[-18.25, -14.25, 6.75, 17, 14],[-14.25, -13, 6.75, 7.5, 13.5],
  [-14.25, -13.25, 7.5, 9, 13.5],[-14.25, -13.5, 9, 17, 13.9],[-13.5, -13.25, 9, 11.25, 11.9],[-2.25, 1.75, 11.5, 12, 5.8],[-8, -6.5, 11.75, 12.25, 7.9],[-6.5, -4.25, 11.75, 12, 3.2],
  [-5.75, -4.5, 12, 12.75, 9.4],[-1.25, 1.75, 12, 12.25, 5.8],[-8, -5.75, 12.25, 12.75, 9.4],[-2, 1.5, 12.25, 12.75, 9],[-13.5, -13.25, 12.5, 15, 11.2],[-8.5, -4.25, 12.75, 17, 10],
  [-4.25, -2.5, 12.75, 14.75, 9.6],[-2.5, 1.75, 12.75, 17, 10],[2.5, 3, 12.75, 16.75, 5.8],[-9.25, -8.5, 13, 16.5, 9.9],[1.75, 2.25, 13.25, 16.5, 9.8],[2.25, 2.5, 13.5, 16.5, 8.9],
  [-4.25, -2.5, 14.75, 17, 10],[-18.25, -14.75, 17, 17.5, 13.4],[-16.75, -14.25, 17.5, 17.75, 11.2],[-16.5, -14.25, 17.75, 18, 11.1]
];

export function buildSouthCity(scene, colliders, beacons) {
  const S = CITY_SCALE;
  for (const [a, b, c, d, h] of BOXES) colliders.push({ minX: toX(d), maxX: toX(c), minZ: toZ(a), maxZ: toZ(b), top: CITY.y + h * S });
  const group = new THREE.Group(); group.name = 'southCity'; scene.add(group);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(CITY.x1 - CITY.x0, CITY.z1 - CITY.z0), new THREE.MeshStandardMaterial({ color: '#5d5f63', roughness: 0.95 }));
  under.rotation.x = -Math.PI / 2; under.position.set(CX, CITY.y - 0.015, CZ); under.receiveShadow = true; group.add(under);
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  loader.loadAsync('models/city/south_city.glb').then((g) => {
    const root = g.scene;
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      for (const m of [].concat(o.material)) if (/^Wall_3\.056_4$/.test(m.name)) m.userData.noSnow = true; // the city's streets stay clear
      for (const m of [].concat(o.material)) { if (m.map) m.map.anisotropy = 4; if (m.transparent && !m.alphaMap) { m.alphaTest = Math.max(m.alphaTest, 0.4); } }
    });
    root.scale.setScalar(S);
    root.rotation.y = -Math.PI / 2; root.position.set(toX(0), CITY.y, toZ(0));
    group.add(root); if (typeof window !== 'undefined') window.__mtCity = root.children.length || 1;
    CREDITS.push({ car: 'southcity', title: 'Neighbourhood City Modular lowpoly', author: 'golukumar', url: 'https://sketchfab.com/3d-models/neighbourhood-city-modular-lowpoly-6a0e3b97a8a54f2a909d351322916293', license: 'Sketchfab Standard' });
  }).catch((e) => console.warn('Could not load South City:', e.message));
  return group;
}
