// Fishing: two fishing spots (the end of the Math Pier for sea fish, the forest lake for lake fish).
// Pay for bait, wait for a bite, answer a math question to reel it in. Bigger fish pay more coins.
import * as THREE from 'three';
import { heightAt, LAKE } from './terrain.js';
import { makePortal } from './portal.js';

export const FISH_SPOTS = [
  { id: 'pier', name: 'Pier Fishing', water: 'sea', x: 266, z: 164, r: 5, face: 0, color: '#00acc1' },
  { id: 'lake', name: 'Lake Fishing', water: 'lake', x: LAKE.x, z: LAKE.z - LAKE.r - 4, r: 5, face: 0, color: '#26a69a' },
];

export const BAIT = [
  { id: 'worm', name: 'Worm', icon: '🪱', cost: 5, desc: 'Cheap. Mostly small and medium fish.' },
  { id: 'lure', name: 'Shiny lure', icon: '✨', cost: 10, desc: 'Costs more, but big fish love it!' },
];

// size in inches; coins = size × rate (a golden fish pays a big flat prize)
export const FISH = {
  lake: [
    { name: 'Old boot', icon: '🥾', min: 9, max: 11, rate: 0, flat: 2, w: 0.5, junk: true },
    { name: 'Sunfish', icon: '🐟', min: 4, max: 8, rate: 0.8, w: 5 },
    { name: 'Perch', icon: '🐟', min: 6, max: 12, rate: 1, w: 5 },
    { name: 'Rainbow trout', icon: '🐟', min: 10, max: 20, rate: 1.2, w: 4, big: true },
    { name: 'Largemouth bass', icon: '🐟', min: 12, max: 22, rate: 1.3, w: 3, big: true },
    { name: 'Catfish', icon: '🐟', min: 18, max: 36, rate: 1.2, w: 1.5, big: true },
    { name: 'Northern pike', icon: '🐟', min: 24, max: 40, rate: 1.3, w: 1, big: true },
    { name: 'GOLDEN trout', icon: '🌟', min: 20, max: 30, rate: 0, flat: 90, w: 0.25, big: true, rare: true },
  ],
  sea: [
    { name: 'Old boot', icon: '🥾', min: 9, max: 11, rate: 0, flat: 2, w: 0.5, junk: true },
    { name: 'Sardine', icon: '🐟', min: 4, max: 8, rate: 0.8, w: 5 },
    { name: 'Mackerel', icon: '🐟', min: 10, max: 18, rate: 1, w: 5 },
    { name: 'Red snapper', icon: '🐠', min: 12, max: 24, rate: 1.2, w: 4, big: true },
    { name: 'Pufferfish', icon: '🐡', min: 6, max: 14, rate: 1.4, w: 2 },
    { name: 'Tuna', icon: '🐟', min: 24, max: 60, rate: 0.9, w: 1.5, big: true },
    { name: 'Swordfish', icon: '🐟', min: 50, max: 90, rate: 0.8, w: 0.7, big: true },
    { name: 'Shark', icon: '🦈', min: 60, max: 120, rate: 0.7, w: 0.4, big: true },
    { name: 'GOLDEN π-fish', icon: '🌟', min: 31, max: 32, rate: 0, flat: 100, w: 0.25, big: true, rare: true },
  ],
};

// Pick a fish for this water and bait. The lure makes big fish 3× as likely and never hooks a boot.
export function rollFish(water, baitId) {
  const list = FISH[water].filter((f) => !(baitId === 'lure' && f.junk));
  const wt = (f) => f.w * (baitId === 'lure' && f.big ? 3 : 1);
  let r = Math.random() * list.reduce((s, f) => s + wt(f), 0);
  let fish = list[list.length - 1];
  for (const f of list) { r -= wt(f); if (r <= 0) { fish = f; break; } }
  // lures also lean towards the bigger end of each fish's size range
  const k = baitId === 'lure' ? Math.sqrt(Math.random()) : Math.random();
  const size = Math.round((fish.min + (fish.max - fish.min) * k) * 10) / 10;
  const pay = fish.flat != null ? fish.flat : Math.max(1, Math.round(size * fish.rate));
  return { ...fish, size, pay };
}

function signSprite(text) {
  const c = document.createElement('canvas'), x = c.getContext('2d');
  x.font = 'bold 56px system-ui, sans-serif';
  const w = Math.ceil(x.measureText(text).width) + 60; c.width = w; c.height = 96;
  x.font = 'bold 56px system-ui, sans-serif';
  x.fillStyle = '#ffffff'; x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 6;
  x.beginPath(); x.roundRect(3, 3, w - 6, 90, 30); x.fill(); x.stroke();
  x.fillStyle = '#1b1b1b'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true }));
  s.scale.set(w / 96 * 1.6, 1.6, 1);
  return s;
}

// The 3D bits at each spot: a glowing ring to park in, a bench, a rod with a bobbing float and a sign.
export class Fishing {
  constructor(scene) {
    const wood = new THREE.MeshStandardMaterial({ color: '#8d6e4f', roughness: 0.9 });
    const rodM = new THREE.MeshStandardMaterial({ color: '#263238', roughness: 0.4 });
    this.floats = [];
    for (const s of FISH_SPOTS) {
      const y = heightAt(s.x, s.z);
      s.portal = makePortal(s.color, s.r, s.x, y, s.z); scene.add(s.portal);
      const g = new THREE.Group(); g.position.set(s.x, y, s.z); g.rotation.y = s.face; scene.add(g);
      // bench and a bucket at the water's edge (+z of the group points at the water)
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.15, 0.7), wood); seat.position.set(-3.5, 0.6, s.r + 0.6); g.add(seat);
      for (const t of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.6, 0.6), wood); l.position.set(-3.5 + t, 0.3, s.r + 0.6); g.add(l); }
      const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.25, 0.5, 12), new THREE.MeshStandardMaterial({ color: '#1e88e5', roughness: 0.5 })); bucket.position.set(-2, 0.25, s.r + 0.8); g.add(bucket);
      // a rod leaning out over the water, with a line down to a red-and-white float
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 4.5, 6), rodM);
      rod.position.set(3, 1.6, s.r + 1.2); rod.rotation.x = 0.9; g.add(rod);
      const tip = new THREE.Vector3(3, 1.6 + Math.cos(0.9) * 2.25, s.r + 1.2 + Math.sin(0.9) * 2.25);
      const fl = new THREE.Group(); fl.position.set(3, -0.4, s.r + 4.8); g.add(fl);
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#e53935' })); fl.add(top);
      const bot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#ffffff' })); fl.add(bot);
      const lineGeo = new THREE.BufferGeometry().setFromPoints([tip, fl.position.clone()]);
      const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#eeeeee' })); g.add(line);
      // the float sits on the water: pier deck is high above the sea, the lake is just below its shore
      const waterY = s.water === 'sea' ? -0.75 - y : (LAKE.water ?? LAKE.y) - y;
      this.floats.push({ fl, baseY: waterY + 0.05, line, tip });
      const sign = signSprite(`🎣 ${s.name}`); sign.position.set(s.x, y + 7, s.z); scene.add(sign);
      s.sign = sign;
    }
  }
  update(now) {
    for (const f of this.floats) {
      f.fl.position.y = f.baseY + Math.sin(now / 500 + f.baseY) * 0.06;
      const p = f.line.geometry.attributes.position; p.setXYZ(1, f.fl.position.x, f.fl.position.y + 0.1, f.fl.position.z); p.needsUpdate = true;
    }
  }
}
