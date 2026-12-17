// Yen in South City: Japanese coins and notes float along the city's streets. Grab them and they're changed
// into coins at today's real exchange rate (1 coin = 1 US dollar), fetched once a day. Like real money,
// a ¥100 coin is worth well under one coin, so the leftover cents are saved up until they make a whole coin.
import * as THREE from 'three';
import * as UI from './ui.js';
import { prizeQuiz } from './prizequiz.js';

const FALLBACK_YEN_PER_DOLLAR = 157; // used if the live rate can't be fetched
const RESPAWN = 90000;
// the city's own streets (world coordinates), as [x0, z0, x1, z1] centre lines
const STREETS = [[-1, -198, -1, -286], [-28, -199.5, 44, -199.5], [49, -202, 49, -288], [0, -287.5, 88, -287.5], [17, -290, 17, -304], [52, -217.5, 88, -217.5]];
const KINDS = [ // value in yen, how often, look
  { yen: 100, w: 6, label: '¥100', kind: 'coin', color: '#d9dde2', size: 1 },
  { yen: 500, w: 3, label: '¥500', kind: 'coin', color: '#e6c25a', size: 1.2 },
  { yen: 1000, w: 2, label: '¥1000', kind: 'note', color: '#8fb7d9' },
  { yen: 5000, w: 1, label: '¥5000', kind: 'note', color: '#c9a3c9', quiz: true }, // worth about 30 coins: takes a right answer
];

function face(text, bg, fg, w = 128, h = 128, round = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  if (round) { x.fillStyle = bg; x.beginPath(); x.arc(w / 2, h / 2, w / 2, 0, 7); x.fill(); x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 6; x.beginPath(); x.arc(w / 2, h / 2, w / 2 - 8, 0, 7); x.stroke(); }
  else { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 6; x.strokeRect(8, 8, w - 16, h - 16); x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.arc(w * 0.75, h / 2, h * 0.28, 0, 7); x.fill(); }
  x.fillStyle = fg; x.font = `bold ${round ? 54 : 70}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, round ? w / 2 : w * 0.36, h / 2 + 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Yen {
  constructor(scene, game, heightAt) {
    this.game = game; this.items = [];
    this.perYen = 1 / FALLBACK_YEN_PER_DOLLAR; this.live = false;
    this.fetchRate();
    let s = 77; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const pickKind = () => { const tot = KINDS.reduce((a, k) => a + k.w, 0); let r = rnd() * tot; for (const k of KINDS) { if ((r -= k.w) < 0) return k; } return KINDS[0]; };
    const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    const mats = {};
    for (const K of KINDS) {
      if (K.kind === 'coin') {
        const f = face('¥', K.color, '#5b4a1e');
        mats[K.yen] = [new THREE.MeshStandardMaterial({ color: K.color, metalness: 0.9, roughness: 0.25 }), new THREE.MeshStandardMaterial({ map: f, metalness: 0.6, roughness: 0.3 })];
      } else {
        mats[K.yen] = new THREE.MeshStandardMaterial({ map: face(K.label, K.color, '#1d2b3a', 256, 128, false), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.15 });
      }
    }
    const coinGeo = new THREE.CylinderGeometry(0.75, 0.75, 0.14, 28).rotateX(Math.PI / 2), noteGeo = new THREE.PlaneGeometry(2.2, 1.1);
    for (const [x0, z0, x1, z1] of STREETS) {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.floor(len / 16));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, K = pickKind();
        const g = new THREE.Group(); let spin;
        if (K.kind === 'coin') { spin = new THREE.Mesh(coinGeo, [mats[K.yen][0], mats[K.yen][1], mats[K.yen][1]]); spin.scale.setScalar(K.size); }
        else { spin = new THREE.Group(); const f = new THREE.Mesh(noteGeo, mats[K.yen]), bk = new THREE.Mesh(noteGeo, mats[K.yen]); bk.rotation.y = Math.PI; bk.position.z = -0.01; spin.add(f, bk); } // two faces so the writing never reads backwards
        spin.traverse((o) => { o.castShadow = true; }); g.add(spin);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: K.kind === 'coin' ? '#fff3c4' : '#cfe6ff', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); glow.scale.setScalar(3.2); g.add(glow);
        g.position.set(x, heightAt(x, z) + 1.5, z); scene.add(g);
        this.items.push({ g, spin, K, x, z, back: 0, ph: rnd() * 6 });
      }
    }
  }
  fetchRate() {
    try {
      const c = JSON.parse(localStorage.getItem('mathtown.yenRate') || 'null');
      if (c && Date.now() - c.t < 12 * 3600 * 1000) { this.perYen = c.perYen; this.live = true; return; }
    } catch { /* ignore */ }
    fetch('https://api.frankfurter.app/latest?from=JPY&to=USD').then((r) => r.json()).then((j) => {
      const v = j && j.rates && j.rates.USD; if (!(v > 0)) return;
      this.perYen = v; this.live = true;
      try { localStorage.setItem('mathtown.yenRate', JSON.stringify({ perYen: v, t: Date.now() })); } catch { /* ignore */ }
    }).catch(() => {});
  }
  get yenPerCoin() { return Math.round(1 / this.perYen); }
  update(dt, car, now) {
    if (!this.items.length) return;
    const near = Math.abs(car.z + 240) < 140 && car.x > -60 && car.x < 130; // only bother when you're in or near the city
    for (const it of this.items) {
      if (it.back && now >= it.back) { it.back = 0; it.g.visible = true; }
      if (!it.g.visible || !near) continue;
      it.spin.rotation.y += dt * (it.K.kind === 'coin' ? 3 : 1.6);
      it.g.position.y += Math.sin(now * 0.003 + it.ph) * dt * 0.3;
      if (it.asked && Math.hypot(car.x - it.x, car.z - it.z) > 8) it.asked = false; // said "not now": drive away and back to be asked again
      if (!it.asked && Math.abs(car.x - it.x) < 3 && Math.abs(car.z - it.z) < 3 && Math.abs((car.y || 0) - it.g.position.y) < 4) {
        if (!it.K.quiz) { this.collect(it, now); continue; }
        it.asked = true;
        prizeQuiz(this.game, car, { icon: '💴', title: `A ${it.K.label} note!`, button: '💴 Grab it!', onWin: () => { it.asked = false; this.collect(it, performance.now()); } });
        return;
      }
    }
  }
  collect(it, now) {
    const save = this.game.save; save.yen = save.yen || { total: 0, carry: 0 };
    const worth = it.K.yen * this.perYen; // in coins (US dollars)
    save.yen.total += it.K.yen; save.yen.carry += worth;
    const whole = Math.floor(save.yen.carry); save.yen.carry -= whole;
    if (whole > 0) this.game.addCoins(whole);
    it.g.visible = false; it.back = now + RESPAWN;
    this.game.sfx && this.game.sfx('coin');
    UI.toast(`💴 ${it.K.label} = ${worth.toFixed(2)} coins <small>(${this.live ? "today's" : 'about the'} rate: ¥${this.yenPerCoin} = 1 coin)</small>${whole ? ` · +${whole} 🪙` : ''}`);
    this.game.persist();
  }
}
