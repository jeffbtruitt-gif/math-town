// Time of day: Day, Sunset or Night (picked in the menu).
// Sunset reuses the forest's golden-hour sky everywhere. Night swaps in a starry Poly Haven sky
// (Qwantani Night, CC0), dims the sun to moonlight, turns up every glowing material, lights the
// street lamps nearest the car with real point lights, and switches on the car's headlights.
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

export const TIMES = ['day', 'sunset', 'night'];
export const TIME_LABEL = { day: '☀️ Day', sunset: '🌅 Sunset', night: '🌙 Night' };

export class DayNight {
  constructor({ scene, renderer, sun, hemi, sunDir, mood, knock }) {
    Object.assign(this, { scene, renderer, sun, hemi, sunDir, mood, knock });
    this.mode = 'day'; this.night = null; this.lights = []; this.head = null; this.acc = 0; this.hemiDay = hemi.intensity;
  }

  set(mode) {
    if (!TIMES.includes(mode)) mode = 'day';
    const was = this.mode; this.mode = mode;
    this.mood.forceSunset = mode === 'sunset';
    if (mode === 'night') this.enterNight();
    else if (was === 'night') this.leaveNight();
  }

  loadNight() {
    if (this.nightLoading) return this.nightLoading;
    this.nightLoading = new Promise((res) => new RGBELoader().load('textures/hdri/qwantani_night_puresky_1k.hdr', (hdr) => {
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      const pm = new THREE.PMREMGenerator(this.renderer);
      this.night = { bg: hdr, env: pm.fromEquirectangular(hdr).texture };
      res(true);
    }, undefined, () => res(false)));
    return this.nightLoading;
  }

  async enterNight() {
    if (!this.mood.day) this.mood.captureDay();
    this.mood.off = true; this.scene.userData.night = true;
    await this.loadNight();
    if (this.mode !== 'night') return;
    const s = this.scene;
    if (this.night) { s.background = this.night.bg; s.environment = this.night.env; }
    s.backgroundIntensity = 0.16; s.environmentIntensity = 0.12;
    this.sunDir.set(-0.45, 0.62, 0.35).normalize();
    this.sun.color.set('#9fb8ff'); this.sun.intensity = 0.5;
    this.hemi.color.set('#4a5f94'); this.hemi.groundColor.set('#1c2416'); this.hemi.intensity = 0.3;
    s.fog.color.set('#0e1729'); s.fog.near = 90; s.fog.far = 560;
    this.renderer.toneMappingExposure = 1.05;
    this.glow(true);
    if (!this.lights.length) {
      for (let i = 0; i < 8; i++) { const l = new THREE.PointLight('#ffcf8a', 0, 24, 2); s.add(l); this.lights.push(l); }
      const h = new THREE.SpotLight('#fff4dc', 0, 70, 0.55, 0.6, 1.2); s.add(h, h.target); this.head = h;
    }
    this.lights.forEach((l) => { l.visible = true; l.intensity = 15; });
    this.head.visible = true; this.head.intensity = 900;
  }

  leaveNight() {
    this.mood.off = false; this.scene.userData.night = false;
    const D = this.mood.day, s = this.scene;
    if (D) {
      s.background = D.bg; s.environment = D.env; s.backgroundIntensity = D.bgI; s.environmentIntensity = D.envI;
      this.sunDir.copy(D.dir); this.sun.color.copy(D.sun); this.sun.intensity = D.sunI; this.hemi.color.copy(D.hemi);
      s.fog.color.copy(D.fog); s.fog.near = D.near; s.fog.far = D.far; this.renderer.toneMappingExposure = D.exp;
      this.mood.side = 'day'; this.mood.f = 0;
    }
    this.hemi.groundColor.set('#5d6b45'); this.hemi.intensity = this.hemiDay;
    this.glow(false);
    this.lights.forEach((l) => { l.visible = false; });
    if (this.head) this.head.visible = false;
  }

  // Every material that already glows a little (lamps, windows, signs) glows a lot more at night.
  glow(on) {
    this.scene.traverse((o) => {
      if (!o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m || !m.emissive || (m.emissive.r + m.emissive.g + m.emissive.b) < 0.05) continue;
        if (m.userData.dayE === undefined) m.userData.dayE = m.emissiveIntensity;
        m.emissiveIntensity = on ? Math.max(1.2, m.userData.dayE * 3.2) : m.userData.dayE;
      }
    });
  }

  update(dt, car) {
    if (this.mode !== 'night' || !this.head) return;
    const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
    this.head.position.set(car.x + fx * 2.2, (car.y || 0) + 1.0, car.z + fz * 2.2);
    this.head.target.position.set(car.x + fx * 22, (car.y || 0) - 0.5, car.z + fz * 22);
    // move the real lights to the street lamps closest to the car (every few frames)
    this.acc += dt; if (this.acc < 0.3) return; this.acc = 0;
    const k = this.knock && this.knock.kinds && this.knock.kinds.get('lamp');
    if (!k) return;
    const near = k.items.filter((it) => !it.tilt).map((it) => [it, (it.x - car.x) ** 2 + (it.z - car.z) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, this.lights.length);
    this.lights.forEach((l, i) => {
      const it = near[i] && near[i][0];
      if (!it) { l.intensity = 0; return; }
      l.intensity = 15; l.position.set(it.x + Math.sin(it.ry) * 1.6, it.y + 6.2, it.z + Math.cos(it.ry) * 1.6);
    });
  }
}
