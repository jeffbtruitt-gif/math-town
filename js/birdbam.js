// The hidden bird bam: a big "1 bam" mahjong tile (the one with a bird on it) tucked between the trees in the pine
// forest. Find it and get a math question right to win coins; then it hides in a new spot a few minutes later.
// There's no light beam and nothing on the minimap: it only twinkles once you're close.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as UI from './ui.js';
import { prizeQuiz } from './prizequiz.js';
import { blocked } from './finds.js';
import { heightAt, highRoadDist, HROADS, FOREST, LAKE } from './terrain.js';

export const BIRD_BAM_REWARD = 20;
const HIDE_AGAIN = 5 * 60000, SPOTS = 8;

// The tile's face: a colorful bird standing on a stalk of bamboo
function birdTex() {
  const c = document.createElement('canvas'); c.width = 384; c.height = 512; const x = c.getContext('2d');
  const GREEN = '#1b7f4b', RED = '#c62828', BLUE = '#1f4e9c', GOLD = '#e0a020';
  const oval = (cx, cy, rx, ry, rot, fill) => { x.fillStyle = fill; x.beginPath(); x.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); x.fill(); };
  x.fillStyle = '#fbf6e6'; x.fillRect(0, 0, 384, 512);
  x.lineCap = 'round'; x.lineJoin = 'round';
  // tail feathers sweeping down to the left, each with a round "eye" at the tip
  [[62, 214], [48, 270], [58, 328], [92, 376]].forEach(([tx, ty], i) => {
    x.strokeStyle = i % 2 ? BLUE : GREEN; x.lineWidth = 17; x.beginPath(); x.moveTo(188, 262); x.quadraticCurveTo(120, 236 + i * 26, tx, ty); x.stroke();
    oval(tx, ty, 23, 23, 0, i % 2 ? BLUE : GREEN); oval(tx, ty, 14, 14, 0, GOLD); oval(tx, ty, 7, 7, 0, RED);
  });
  // legs, and the bamboo it stands on
  x.strokeStyle = RED; x.lineWidth = 9;
  for (const lx of [206, 236]) { x.beginPath(); x.moveTo(lx, 318); x.lineTo(lx + 4, 398); x.stroke(); }
  x.strokeStyle = GREEN; x.lineWidth = 26; x.beginPath(); x.moveTo(130, 412); x.lineTo(318, 412); x.stroke();
  x.strokeStyle = '#0d5a33'; x.lineWidth = 6; for (const bx of [176, 224, 272]) { x.beginPath(); x.moveTo(bx, 398); x.lineTo(bx, 426); x.stroke(); }
  // body, neck and head
  oval(218, 268, 74, 54, -0.5, GREEN);
  x.strokeStyle = GREEN; x.lineWidth = 42; x.beginPath(); x.moveTo(252, 238); x.quadraticCurveTo(282, 196, 264, 140); x.stroke();
  oval(262, 128, 34, 30, 0, GREEN);
  oval(244, 282, 34, 30, -0.5, RED); // chest
  // wing
  oval(196, 262, 50, 27, -0.35, BLUE);
  x.strokeStyle = '#fbf6e6'; x.lineWidth = 5; for (const o of [-20, 2, 24]) { x.beginPath(); x.arc(190 + o, 262 - o * 0.35, 15, -0.9, 1.3); x.stroke(); }
  // beak, eye and crest
  x.fillStyle = GOLD; x.beginPath(); x.moveTo(290, 114); x.lineTo(336, 132); x.lineTo(290, 144); x.fill();
  oval(270, 122, 10, 10, 0, '#ffffff'); oval(272, 122, 5.5, 5.5, 0, '#1a1a1a');
  x.strokeStyle = RED; x.lineWidth = 7; for (const [hx, hy] of [[226, 66], [252, 54], [280, 62]]) { x.beginPath(); x.moveTo(256, 102); x.lineTo(hx, hy); x.stroke(); oval(hx, hy, 8, 8, 0, RED); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}

// Hiding places: off the trail but not too far from it, on fairly flat ground, with room for a car to reach them.
function hidingSpots(colliders, smalls) {
  let s = 1234; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out = [], trail = HROADS.find((r) => r.trail).samples;
  for (let i = 0; i < 6000 && out.length < SPOTS; i++) {
    const x = FOREST.x0 + 30 + rnd() * (FOREST.x1 - FOREST.x0 - 60), z = FOREST.z0 + 14 + rnd() * 100, d = highRoadDist(x, z), y = heightAt(x, z);
    if (d < 16 || d > 48 || y < 1 || Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 8) continue;
    if ([[3, 0], [-3, 0], [0, 3], [0, -3]].some(([ox, oz]) => Math.abs(heightAt(x + ox, z + oz) - y) > 1.2)) continue;
    if (blocked(x, z, colliders, smalls) || out.some((o) => Math.hypot(o.x - x, o.z - z) < 26)) continue;
    const near = trail.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
    out.push({ x, z, y, ry: Math.atan2(near.x - x, near.z - z) }); // the bird faces the trail
  }
  return out;
}

export class BirdBam {
  constructor(scene, game, colliders = [], smalls = []) {
    this.game = game; this.spots = hidingSpots(colliders, smalls); this.at = -1; this.asked = false;
    const g = this.g = new THREE.Group(); g.name = 'birdBam'; g.visible = false; scene.add(g);
    const tile = new THREE.Group(); tile.position.y = 0.95; tile.rotation.x = -0.12; g.add(tile); // leaning back a little
    const tex = birdTex(); // (the tile glows a little, so it isn't lost in the shade or at night)
    const add = (geo, m, z) => { const o = new THREE.Mesh(geo, m); o.position.z = z; o.castShadow = o.receiveShadow = true; tile.add(o); };
    add(new RoundedBoxGeometry(1.5, 2, 0.6, 4, 0.12), new THREE.MeshStandardMaterial({ color: '#fbf6e6', emissive: '#f7ead0', emissiveIntensity: 0.45, roughness: 0.3 }), 0.12);
    add(new RoundedBoxGeometry(1.5, 2, 0.5, 4, 0.12), new THREE.MeshStandardMaterial({ color: '#1b7f4b', roughness: 0.3 }), -0.27);
    add(new THREE.PlaneGeometry(1.26, 1.68), new THREE.MeshStandardMaterial({ map: tex, emissive: '#fff1d6', emissiveMap: tex, emissiveIntensity: 0.45, roughness: 0.35 }), 0.425);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: '#fff3c4', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    this.glow.position.set(0.6, 1.9, 0.6); g.add(this.glow);
  }
  // Each player's save remembers how many they've found (which picks the hiding place) and when it hides again.
  update(car, now) {
    if (!this.spots.length) return;
    const st = this.game.save.birdBam || { found: 0, next: 0 }, i = st.found % this.spots.length, p = this.spots[i];
    if (i !== this.at) {
      this.at = i; this.asked = false; this.g.position.set(p.x, p.y, p.z);
      this.g.rotation.y = p.ry;
    }
    this.g.visible = Date.now() >= st.next;
    if (!this.g.visible) return;
    const d = Math.hypot(car.x - p.x, car.z - p.z);
    const tw = Math.max(0, Math.sin(now * 0.004)); // twinkles when you're close
    this.glow.material.opacity = d < 35 ? tw * 0.9 : 0; this.glow.scale.setScalar(0.4 + tw * 1.1);
    if (d > 8) this.asked = false; // said "not now": drive away and back to be asked again
    if (this.asked || d > 3.6 || Math.abs((car.y || 0) - p.y) > 3) return;
    this.asked = true;
    prizeQuiz(this.game, car, { icon: '🐦', title: 'You found the hidden bird bam!', button: '🪙 Win 20 coins!', onWin: () => this.win() });
  }
  win() {
    const game = this.game, st = game.save.birdBam || { found: 0 };
    game.save.birdBam = { found: st.found + 1, next: Date.now() + HIDE_AGAIN };
    this.g.visible = false;
    game.addCoins(BIRD_BAM_REWARD); game.sfx && game.sfx('win');
    UI.toast(`🐦 Bird bam! +${BIRD_BAM_REWARD} coins. It will hide somewhere new in the forest in a few minutes…`);
    game.persist();
  }
}
