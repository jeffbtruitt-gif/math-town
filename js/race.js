// Street race: drive through the START gate and say yes to racing, then all 8 checkpoints in order, then back through START.
// Racing is always a choice: the gate only asks, and you can quit any time.
// Your best time is saved; finishing pays coins (more the first time and for a new record).
import * as THREE from 'three';
import { ROAD_HALF, SIDEWALK, heightAt } from './terrain.js';

// gates: [x, z, heading the road runs]; 0 = north-south road, PI/2 = east-west road
export const GATES = [
  [90, 0, 0], [90, 70, 0], [40, 90, Math.PI / 2], [0, 30, Math.PI / 2], [-30, -20, 0], [-30, -120, 0], [0, -150, Math.PI / 2], [90, -120, 0], [90, -14, 0],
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
    // "Want to race?" button, shown for a few seconds after driving through START
    this.ask = document.createElement('button'); this.ask.id = 'raceAsk'; this.ask.style.display = 'none';
    this.ask.innerHTML = '🏁 Want to race? <b>Tap here</b> or press <kbd>R</kbd>';
    document.getElementById('hud').appendChild(this.ask);
    this.ask.addEventListener('click', (e) => { e.currentTarget.blur(); this.wantStart = true; });
    this.hud.addEventListener('click', (e) => { if (e.target.closest('.quit')) this.wantQuit = true; });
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
      // driving through START only asks; nothing starts unless you say yes
      if (at(this.gates[0]) && !this.cool) { this.cool = true; this.askUntil = now + 6000; this.ask.style.display = ''; }
      if (!at(this.gates[0]) && Math.hypot(car.x - this.gates[0].x, car.z - this.gates[0].z) > R + 6) this.cool = false;
      if (this.askUntil && now > this.askUntil) { this.askUntil = 0; this.ask.style.display = 'none'; this.wantStart = false; }
      if (this.wantStart && this.askUntil) { this.wantStart = false; this.askUntil = 0; this.ask.style.display = 'none'; this.state = 'racing'; this.next = 1; this.t0 = now; this.hud.style.display = ''; this.show(); return { type: 'start' }; }
      this.wantStart = false;
      return null;
    }
    if (this.wantQuit) { this.wantQuit = false; this.stop(); return { type: 'quit' }; }
    const t = (now - this.t0) / 1000;
    const html = `🏁 <b>${this.fmt(t)}</b> <span>checkpoint ${Math.min(this.next, this.gates.length - 1)}/${this.gates.length - 1}${best ? ` · best ${this.fmt(best)}` : ''}</span> <button class="quit">✖ Quit race</button>`;
    if (html !== this.lastHtml) { this.hud.innerHTML = html; this.lastHtml = html; }
    if (t > 240) { this.stop(); return { type: 'timeout' }; }
    const gt = this.gates[this.next % this.gates.length];
    if (at(gt)) {
      if (this.next === this.gates.length) { this.stop(); return { type: 'finish', time: t }; }
      this.next++; this.show(); return { type: 'checkpoint', n: this.next - 1 };
    }
    return null;
  }
  // R: say yes to a race when asked, or quit one you're in
  key() { if (this.state === 'racing') this.wantQuit = true; else if (this.askUntil) this.wantStart = true; }
  stop() { this.state = 'idle'; this.cool = true; this.hud.style.display = 'none'; this.lastHtml = ''; this.show(); }
}
