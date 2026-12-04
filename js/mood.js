// Golden hour in the forest: when you drive into Pine Ridge the sky turns to a sunset
// (Poly Haven "Belfast Sunset" HDRI), the sun drops low and warm, and a soft haze rolls in.
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { FOREST } from './terrain.js';

const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

function brightestDir(hdr) {
  const { data, width, height } = hdr.image;
  const half = data instanceof Uint16Array;
  const val = (i) => (half ? THREE.DataUtils.fromHalfFloat(data[i]) : data[i]);
  let best = 0, bx = 0, by = 0;
  for (let y = 0; y < height / 2; y += 2) for (let x = 0; x < width; x += 2) {
    const i = (y * width + x) * 4; const l = val(i) + val(i + 1) + val(i + 2);
    if (l > best) { best = l; bx = x; by = y; }
  }
  const el = (0.5 - by / height) * Math.PI, az = (bx / width) * Math.PI * 2 - Math.PI;
  return new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
}

export class Mood {
  constructor({ scene, renderer, sun, hemi, sunDir }) {
    Object.assign(this, { scene, renderer, sun, hemi, sunDir });
    this.f = 0; this.side = 'day'; this.day = null; this.sunset = null;
    this.fade = document.createElement('div');
    Object.assign(this.fade.style, { position: 'fixed', inset: '0', background: 'radial-gradient(circle at 50% 40%, #ffd9a0, #c4703a)', opacity: '0', pointerEvents: 'none', transition: 'opacity 0.35s', zIndex: 5 });
    document.body.appendChild(this.fade);
    new RGBELoader().load('textures/hdri/belfast_sunset_puresky_1k.hdr', (hdr) => {
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      const pm = new THREE.PMREMGenerator(renderer);
      this.sunset = { bg: hdr, env: pm.fromEquirectangular(hdr).texture, dir: brightestDir(hdr) };
      if (this.sunset.dir.y < 0.12) { this.sunset.dir.y = 0.12; this.sunset.dir.normalize(); }
    }, undefined, () => {});
  }

  // Remember the daytime look (call once the day sky has loaded, or any time before entering the forest).
  captureDay() {
    const s = this.scene;
    this.day = { bg: s.background, env: s.environment, envI: s.environmentIntensity, bgI: s.backgroundIntensity, dir: this.sunDir.clone(),
      fog: s.fog.color.clone(), near: s.fog.near, far: s.fog.far, sun: this.sun.color.clone(), sunI: this.sun.intensity, hemi: this.hemi.color.clone(), exp: this.renderer.toneMappingExposure };
  }

  inForest(x, z) { return smooth(FOREST.z0 - 18, FOREST.z0 + 6, z) * smooth(FOREST.x0, FOREST.x0 + 20, x) * smooth(FOREST.x1, FOREST.x1 - 20, x); }

  update(dt, x, z) {
    if (!this.sunset || this.off) return; // off: the night sky is in charge
    if (!this.day || (this.side === 'day' && this.f === 0)) this.captureDay();
    const target = this.forceSunset ? 1 : this.inForest(x, z);
    this.f += (target - this.f) * Math.min(1, dt * 1.5);
    if (Math.abs(this.f - target) < 0.002) this.f = target;
    const f = this.f, D = this.day, S = this.sunset, s = this.scene;
    // swap the sky halfway, behind a quick warm flash
    const want = f > 0.5 ? 'sunset' : 'day';
    if (want !== this.side) {
      this.side = want;
      this.fade.style.opacity = '0.55'; setTimeout(() => { this.fade.style.opacity = '0'; }, 380);
      s.background = want === 'sunset' ? S.bg : D.bg;
      s.environment = want === 'sunset' ? S.env : D.env;
      s.backgroundIntensity = want === 'sunset' ? 0.75 : D.bgI;
      s.environmentIntensity = want === 'sunset' ? 0.55 : D.envI;
    }
    if (f === 0 && want === 'day') return;
    this.sunDir.lerpVectors(D.dir, S.dir, f).normalize();
    s.fog.color.copy(D.fog).lerp(new THREE.Color('#c9a08e'), f);
    s.fog.near = THREE.MathUtils.lerp(D.near, 70, f); s.fog.far = THREE.MathUtils.lerp(D.far, 620, f); // light haze; thick fog turned the sea into an orange "desert"
    this.sun.color.copy(D.sun).lerp(new THREE.Color('#ff9a4a'), f);
    this.sun.intensity = THREE.MathUtils.lerp(D.sunI, 2.6, f);
    this.hemi.color.copy(D.hemi).lerp(new THREE.Color('#ffc58f'), f);
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(D.exp, 0.95, f);
  }
}
