// The Golden π hunt: spinning golden π symbols hidden around the island.
// Each pays coins the first time you find it; finding all ten pays a big bonus.
import * as THREE from 'three';
import { heightAt } from './terrain.js';

export const FINDS = [
  { id: 'pier', x: 288, z: 150, hint: 'At the very end of the Math Pier' },
  { id: 'lighthouse', x: 189, z: -366, hint: 'Next to the lighthouse' },
  { id: 'wash', x: 164, z: 82, hint: 'Behind the car wash' },
  { id: 'lake', x: 150, z: 262, hint: 'By the forest lake' },
  { id: 'sunset', x: -168, z: -138, hint: 'At the end of Sunset Court (the Heights)' },
  { id: 'bayview', x: -150, z: -58, hint: 'At the end of Bayview Court (the Heights)' },
  { id: 'hill', x: 120, z: -120, hint: 'On top of the Hill Climb' },
  { id: 'loop', x: 158, z: -365, hint: 'Where you come out of the loop' },
  { id: 'trail', x: 30, z: 192, hint: 'At the start of the Pine Ridge Trail' },
  { id: 'beach', x: 197, z: -30, hint: 'Where the MEGA jump lands' },
  { id: 'isle_pi', x: 424, z: 52, hint: 'On Pi Island (take a boat!)' },
  { id: 'isle_frac', x: 312, z: -352, hint: 'On Fraction Isle (take a boat!)' },
];
export const FIND_REWARD = 10, FIND_BONUS = 100;

function piTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(56, 50, 6, 64, 64, 64); g.addColorStop(0, '#fff3b0'); g.addColorStop(0.6, '#ffc107'); g.addColorStop(1, '#b07800');
  x.fillStyle = g; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill();
  x.fillStyle = '#7a4f00'; x.font = 'bold 92px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('π', 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Is (x, z) a spot the car can actually reach? Not inside (or hugging) something solid, and not on a tree.
export function blocked(x, z, colliders, smalls) {
  const pad = 2.2; // room for the car next to a wall
  for (const b of colliders) {
    if (b.water || b.soft) continue;
    if (x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad) return true;
  }
  for (const s of smalls) if (Math.hypot(x - s.x, z - s.z) < (s.r || 0.5) + 1.6) return true;
  return false;
}

export class Finds {
  constructor(scene, colliders = [], smalls = []) {
    const tex = piTex();
    const face = new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffb300', emissiveIntensity: 0.6, emissiveMap: tex, metalness: 0.5, roughness: 0.3 });
    const rim = new THREE.MeshStandardMaterial({ color: '#ffca28', emissive: '#ff8f00', emissiveIntensity: 0.5, metalness: 0.8, roughness: 0.25 });
    const beamM = new THREE.MeshBasicMaterial({ color: '#ffe082', transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false });
    this.items = FINDS.map((f0) => {
      // a π that landed inside something solid (like the palm island at the end of a court) can't be picked up:
      // slide it out to the nearest open spot (searching outward in rings)
      let f = f0;
      if (blocked(f.x, f.z, colliders, smalls)) {
        search: for (let r = 2; r <= 16; r += 1) for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2, x = f0.x + Math.cos(a) * r, z = f0.z + Math.sin(a) * r;
          if (!blocked(x, z, colliders, smalls)) { f = { ...f0, x, z }; break search; }
        }
      }
      const y = heightAt(f.x, f.z), g = new THREE.Group(); g.position.set(f.x, y + 1.8, f.z); scene.add(g);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.22, 32).rotateX(Math.PI / 2), [rim, face, face]); disc.castShadow = true; g.add(disc);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.4, 40, 16, 1, true).translate(0, 18, 0), beamM); g.add(beam); // a light beam so you can spot it from far away
      return { ...f, y, g, disc, beam };
    });
  }
  sync(found) { for (const it of this.items) it.g.visible = !found[it.id]; }
  update(dt, t, car, found) {
    for (const it of this.items) {
      if (!it.g.visible) continue;
      it.disc.rotation.y = t * 2; it.g.position.y = it.y + 1.8 + Math.sin(t * 2 + it.x) * 0.25;
      if (Math.hypot(car.x - it.x, car.z - it.z) < 3.6 && Math.abs((car.y || 0) - it.y) < 3) { found[it.id] = Date.now(); it.g.visible = false; return it; }
    }
    return null;
  }
}
