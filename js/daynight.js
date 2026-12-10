// Time of day: Day, Sunset or Night (picked in the menu).
// Sunset reuses the forest's golden-hour sky everywhere. Night swaps in a starry shader sky
// (which also lights the scene), dims the sun to moonlight, turns up every glowing material, lights the
// street lamps nearest the car with real point lights, and switches on the car's headlights.
import * as THREE from 'three';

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

  // a deep blue night sky with twinkling stars and a moon (drawn in a shader, so it costs almost nothing)
  nightSky() {
    if (this.sky) return this.sky;
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { time: { value: 0 }, moon: { value: new THREE.Vector3(-0.45, 0.62, 0.35).normalize() } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize((modelMatrix * vec4(position,1.0)).xyz - cameraPosition); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: `uniform float time; uniform vec3 moon; varying vec3 vD;
        float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        void main(){
          vec3 d = normalize(vD); float h = d.y;
          vec3 col = mix(vec3(0.07, 0.11, 0.22), vec3(0.015, 0.025, 0.07), smoothstep(0.0, 0.6, h));
          col = mix(vec3(0.05, 0.07, 0.12), col, smoothstep(-0.05, 0.08, h));
          vec3 g = floor(d * 260.0); float s = hash(g);
          if (s > 0.9965 && h > 0.03) { float tw = 0.6 + 0.4 * sin(time * 3.0 + s * 500.0); col += vec3(0.9, 0.92, 1.0) * tw * smoothstep(0.03, 0.2, h); }
          float md = dot(d, moon);
          col += vec3(0.95, 0.93, 0.85) * smoothstep(0.9993, 0.9996, md) + vec3(0.25, 0.3, 0.45) * pow(max(md, 0.0), 60.0) * 0.6;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), m); this.sky.frustumCulled = false; this.sky.renderOrder = -1;
    return this.sky;
  }

  async enterNight() {
    if (!this.mood.day) this.mood.captureDay();
    this.mood.off = true; this.scene.userData.night = true;
    if (!this.nightEnv) { // light and reflections come from the same dark starry sky
      const sc = new THREE.Scene(), sky = this.nightSky().clone(); sky.position.set(0, 0, 0); sc.add(sky);
      this.nightEnv = new THREE.PMREMGenerator(this.renderer).fromScene(sc, 0, 0.1, 2000).texture;
    }
    if (this.mode !== 'night') return;
    const s = this.scene;
    s.environment = this.nightEnv;
    s.background = new THREE.Color('#050a18'); s.add(this.nightSky()); this.sky.visible = true;
    s.environmentIntensity = 1.0;
    if (this.water) { this.water.material.color.set('#2c3a55'); this.water.material.envMapIntensity = 0.25; }
    this.sunDir.set(-0.45, 0.62, 0.35).normalize();
    this.sun.color.set('#9fb8ff'); this.sun.intensity = 0.75; // moonlight
    this.hemi.color.set('#4a5f94'); this.hemi.groundColor.set('#1c2416'); this.hemi.intensity = 0.5; // enough blue night light to see the roads
    s.fog.color.set('#0e1729'); s.fog.near = 90; s.fog.far = 560;
    this.renderer.toneMappingExposure = 1.05;
    this.glow(true);
    if (!this.lights.length) {
      for (let i = 0; i < 8; i++) { const l = new THREE.PointLight('#ffcf8a', 0, 24, 2); s.add(l); this.lights.push(l); }
      const h = new THREE.SpotLight('#fff4dc', 0, 70, 0.55, 0.6, 1.2); s.add(h, h.target); this.head = h;
    }
    this.lights.forEach((l) => { l.visible = true; l.intensity = 15; });
    this.head.visible = true; this.head.intensity = 650;
    this.lampGlow(true);
  }

  // Every street lamp lights the ground: a soft warm pool under each one and a glowing halo round the bulb.
  // All the pools are one instanced mesh and all the halos one set of points, so this costs very little
  // (only the 8 lamps nearest the car have real lights).
  lampGlow(on) {
    const k = this.knock && this.knock.kinds && this.knock.kinds.get('lamp');
    if (!k) return;
    if (!this.pools) {
      const tex = (inner, outer) => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, inner); g.addColorStop(0.35, outer); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
      const items = k.items;
      this.pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: tex('rgba(255,214,150,0.85)', 'rgba(255,190,110,0.35)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 }), items.length);
      this.pools.frustumCulled = false; this.pools.renderOrder = 2;
      const hp = new Float32Array(items.length * 3);
      this.halos = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(hp, 3)),
        new THREE.PointsMaterial({ map: tex('rgba(255,240,200,1)', 'rgba(255,200,120,0.45)'), size: 4.5, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.halos.frustumCulled = false;
      this.scene.add(this.pools, this.halos);
    }
    this.pools.visible = this.halos.visible = on;
    if (on) this.placeLampGlow();
  }
  placeLampGlow() {
    const k = this.knock.kinds.get('lamp'), d = new THREE.Object3D(), hp = this.halos.geometry.attributes.position;
    k.items.forEach((it, i) => {
      const hx = it.x + Math.sin(it.ry) * 1.6, hz = it.z + Math.cos(it.ry) * 1.6;
      d.position.set(hx, it.y + 0.07, hz); d.scale.setScalar(it.tilt ? 0 : 13); d.updateMatrix(); this.pools.setMatrixAt(i, d.matrix); // knocked-over lamps go dark
      hp.setXYZ(i, hx, it.tilt ? -999 : it.y + 6.1, hz);
    });
    this.pools.instanceMatrix.needsUpdate = true; hp.needsUpdate = true;
  }

  leaveNight() {
    this.lampGlow(false);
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
    if (this.sky) this.sky.visible = false;
    if (this.water) { this.water.material.color.set('#ffffff'); this.water.material.envMapIntensity = 1; }
  }

  // Every material that already glows a little (lamps, windows, signs) glows a lot more at night.
  glow(on) {
    this.scene.traverse((o) => {
      if (!o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m || !m.emissive || m.map || (m.emissive.r + m.emissive.g + m.emissive.b) < 0.05) continue; // textured surfaces (the sea, signs) stay as they are
        if (m.userData.dayE === undefined) m.userData.dayE = m.emissiveIntensity;
        m.emissiveIntensity = on ? Math.max(1.2, m.userData.dayE * 3.2) : m.userData.dayE;
      }
    });
  }

  update(dt, car) {
    if (this.mode !== 'night' || !this.head) return;
    if (this.sky) { this.sky.position.copy(car.camera ? car.camera.position : { x: car.x, y: 0, z: car.z }); this.sky.material.uniforms.time.value += dt; }
    const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
    this.head.position.set(car.x + fx * 2.2, (car.y || 0) + 1.0, car.z + fz * 2.2);
    this.head.target.position.set(car.x + fx * 22, (car.y || 0) - 0.5, car.z + fz * 22);
    // move the real lights to the street lamps closest to the car (every few frames)
    this.acc += dt; if (this.acc < 0.3) return; this.acc = 0;
    if (this.pools && this.pools.visible) this.placeLampGlow(); // (a lamp may have been knocked over or popped back up)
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
