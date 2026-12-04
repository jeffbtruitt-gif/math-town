// Street race: drive through the START gate, then all 8 checkpoints in order, then back through START.
// Your best time is saved; finishing pays coins (more the first time and for a new record).
import * as THREE from 'three';
import { ROAD_HALF, SIDEWALK, heightAt } from './terrain.js';

// gates: [x, z, heading the road runs]; 0 = north-south road, PI/2 = east-west road
export const GATES = [
  [90, 0, 0], [90, 70, 0], [40, 90, Math.PI / 2], [-30, 55, 0], [-30, -20, 0], [-30, -120, 0], [0, -150, Math.PI / 2], [90, -120, 0], [90, -14, 0],
];
const R = 9; // how close counts as through the gate

function bannerTex(text, bg, fg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const x = c.getContext('2d');
  if (bg === 'checker') { for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * 16, j * 16, 16, 16); } x.fillStyle = 'rgba(0,0,0,0.65)'; x.fillRect(150, 8, 212, 48); }
  else { x.fillStyle = bg; x.fillRect(0, 0, 512, 64); }
  x.fillStyle = fg; x.font = 'bold 40px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Race {
  constructor(scene) {
    this.scene = scene; this.gates = []; this.state = 'idle'; this.next = 1; this.t0 = 0;
    const pole = new THREE.CylinderGeometry(0.18, 0.18, 7, 8), poleM = new THREE.MeshStandardMaterial({ color: '#e9edf0', metalness: 0.5, roughness: 0.4 });
    const span = 2 * (ROAD_HALF + SIDEWALK * 0.5);
    GATES.forEach(([x, z, h], i) => {
      const g = new THREE.Group(), y = heightAt(x, z); g.position.set(x, y, z); g.rotation.y = h; scene.add(g);
      for (const s of [-1, 1]) { const p = new THREE.Mesh(pole, poleM); p.position.set(s * span / 2, 3.5, 0); p.castShadow = true; g.add(p); }
      const start = i === 0;
      const ban = new THREE.Mesh(new THREE.BoxGeometry(span, 1.4, 0.15), [poleM, poleM, poleM, poleM,
        new THREE.MeshStandardMaterial({ map: bannerTex(start ? 'START  /  FINISH' : `CHECKPOINT ${i}`, start ? 'checker' : '#e53935', '#fff'), emissive: '#ffffff', emissiveIntensity: 0.15 }),
        new THREE.MeshStandardMaterial({ map: bannerTex(start ? 'START  /  FINISH' : `CHECKPOINT ${i}`, start ? 'checker' : '#e53935', '#fff'), emissive: '#ffffff', emissiveIntensity: 0.15 })]);
      ban.position.y = 6.6; ban.castShadow = true; g.add(ban);
      // a glowing ring on the next gate you need
      const ring = new THREE.Mesh(new THREE.TorusGeometry(span / 2 - 0.6, 0.18, 8, 48, Math.PI), new THREE.MeshBasicMaterial({ color: '#ffeb3b', transparent: true, opacity: 0.85 }));
      ring.position.y = 0.2; ring.visible = false; g.add(ring);
      this.gates.push({ x, z, g, ring, ban });
    });
    this.hud = document.createElement('div'); this.hud.id = 'raceHud'; this.hud.style.display = 'none'; document.getElementById('hud').appendChild(this.hud);
    this.show();
  }
  show() { this.gates.forEach((gt, i) => { gt.ring.visible = this.state === 'idle' ? i === 0 : i === (this.next % this.gates.length); }); }
  fmt(t) { return `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`; }
  nextGate() { return this.state === 'racing' ? this.gates[this.next % this.gates.length] : this.gates[0]; }
  // returns an event for the game to react to, or null
  update(dt, now, car, best) {
    for (const gt of this.gates) if (gt.ring.visible) gt.ring.rotation.y = now / 600;
    const at = (gt) => Math.hypot(car.x - gt.x, car.z - gt.z) < R;
    if (this.state === 'idle') {
      if (at(this.gates[0]) && !this.cool) { this.state = 'racing'; this.next = 1; this.t0 = now; this.hud.style.display = ''; this.show(); return { type: 'start' }; }
      if (!at(this.gates[0])) this.cool = false;
      return null;
    }
    const t = (now - this.t0) / 1000;
    this.hud.innerHTML = `🏁 <b>${this.fmt(t)}</b> <span>checkpoint ${Math.min(this.next, this.gates.length - 1)}/${this.gates.length - 1}${best ? ` · best ${this.fmt(best)}` : ''}</span>`;
    if (t > 240) { this.stop(); return { type: 'timeout' }; }
    const gt = this.gates[this.next % this.gates.length];
    if (at(gt)) {
      if (this.next === this.gates.length) { this.stop(); return { type: 'finish', time: t }; }
      this.next++; this.show(); return { type: 'checkpoint', n: this.next - 1 };
    }
    return null;
  }
  stop() { this.state = 'idle'; this.cool = true; this.hud.style.display = 'none'; this.show(); }
}
