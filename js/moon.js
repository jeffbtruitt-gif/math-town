// Moon Mission: a rocket on the lawn beside South City. Pay 5 coins, then answer 5 countdown questions in a row
// (a bit harder than usual). One wrong answer scrubs the launch. All right: liftoff! On the Moon you drive around a
// real crater in low gravity, scooping up coins until your oxygen runs low, then fly home. The rocket then refuels.
import * as THREE from 'three';
import { tagActivity } from './activity.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MOON, moonHeight, setMoonHeights, isMoon } from './terrain.js';
import { CREDITS } from './models.js';
import { nextProblem, checkAnswer, answerText, MAX_EQ_LEVEL, MAX_G1_LEVEL } from './math/generator.js';
import * as UI from './ui.js';
import { spellingGate, openSpellingSchool } from './spelling.js';
import { STATIONS } from './world.js';
import { coinGeometry, glowTexture, coinMaterial } from './world.js';

export const PAD = { x: -60, z: -250, r: 15 }; // the launch pad (west lawn of South City)
const TICKET = 5, QUESTIONS = 5, OXYGEN = 180; // seconds on the Moon
const REFUEL_TRIP = 60 * 60 * 1000, REFUEL_SCRUB = 10 * 60 * 1000;
const SPAWN = { x: MOON.x + 40, z: MOON.z + 120 }; // where the lander touches down (flat ground on the crater floor)
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtMin = (ms) => { const m = Math.ceil(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
CREDITS.push({ car: 'moon', title: 'Moon - Petavius crater', author: 'SebastianSosnowski', url: 'https://sketchfab.com/3d-models/moon-petavius-crater-ce9c009b517b421eab8c8429b536382f', license: 'CC BY 4.0' });

// ---------- the rocket ----------
function decal(text) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#f4f6f8'; x.fillRect(0, 0, 128, 512);
  x.save(); x.translate(64, 256); x.rotate(-Math.PI / 2); x.font = 'bold 64px system-ui, sans-serif'; x.fillStyle = '#c62828'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 0, 4); x.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildRocket(scale = 1) {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.35, metalness: 0.1 });
  const red = new THREE.MeshStandardMaterial({ color: '#d32f2f', roughness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2b2f36', roughness: 0.5, metalness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: '#7fd3ff', roughness: 0.1, metalness: 0.3, emissive: '#1b4b6b', emissiveIntensity: 0.6 });
  const add = (geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; me.receiveShadow = true; g.add(me); return me; };
  // body with the name running down it
  const body = add(new THREE.CylinderGeometry(2, 2.2, 18, 32, 1, true), [white], 0, 13, 0);
  body.material = new THREE.MeshStandardMaterial({ map: decal('MATH TOWN'), roughness: 0.35 });
  add(new THREE.CircleGeometry(2, 32).rotateX(Math.PI / 2), white, 0, 4, 0);
  add(new THREE.ConeGeometry(2, 6.5, 32), red, 0, 25.25, 0); // nose
  add(new THREE.CylinderGeometry(2.05, 2.05, 0.7, 32), red, 0, 21.4, 0); // red band
  add(new THREE.CylinderGeometry(2.25, 2.25, 0.5, 32), dark, 0, 4.4, 0);
  for (const y of [17.5, 14.5]) add(new THREE.CircleGeometry(0.6, 20), glass, 0, y, 2.02); // portholes
  const engine = add(new THREE.CylinderGeometry(1.2, 1.9, 2.4, 24, 1, true), dark, 0, 2.9, 0); engine.material.side = THREE.DoubleSide;
  for (let i = 0; i < 4; i++) { // fins
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.25, 5, 2.6), red); const a = i * Math.PI / 2 + Math.PI / 4;
    f.position.set(Math.cos(a) * 2.6, 5.8, Math.sin(a) * 2.6); f.rotation.y = -a; f.castShadow = true; g.add(f);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.6, 8), dark); leg.position.set(Math.cos(a) * 3.6, 2.2, Math.sin(a) * 3.6); leg.rotation.z = 0; g.add(leg);
  }
  // engine flame + glow (hidden until it fires)
  const flame = new THREE.Group(); flame.visible = false; g.add(flame);
  for (const [r, h, col, op] of [[1.5, 9, '#ffcc33', 0.85], [1.0, 13, '#ff6d00', 0.6], [0.6, 16, '#ffffff', 0.9]]) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 18, 1, true).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.y = 1.6 - h / 2; flame.add(m);
  }
  const glow = new THREE.PointLight('#ff9b3d', 0, 60, 2); glow.position.y = -1; flame.add(glow); flame.userData.glow = glow;
  g.userData.flame = flame;
  g.scale.setScalar(scale);
  return g;
}
function buildTower() {
  const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: '#9aa3ad', roughness: 0.6, metalness: 0.5 });
  const beam = (w, h, d, x, y, z, rz = 0, rx = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.set(rx, 0, rz); b.castShadow = true; g.add(b); };
  for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) beam(0.3, 30, 0.3, x, 15, z);
  for (let y = 2; y < 30; y += 4) { beam(3.3, 0.2, 0.2, 0, y, -1.5); beam(3.3, 0.2, 0.2, 0, y, 1.5); beam(0.2, 0.2, 3.3, -1.5, y, 0); beam(0.2, 0.2, 3.3, 1.5, y, 0); beam(0.15, 4.2, 0.15, 0, y + 2, -1.5, 0.64); beam(0.15, 4.2, 0.15, 0, y + 2, 1.5, -0.64); }
  beam(4.2, 0.3, 0.6, 3.5, 20, 0); beam(4.2, 0.3, 0.6, 3.5, 12, 0); // arms reaching to the rocket
  return g;
}

// ---------- space sky ----------
function starSky() {
  const W = 2048, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = '#01020a'; x.fillRect(0, 0, W, H);
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) { const a = 0.35 + r() * 0.65, sz = r() < 0.04 ? 2 : 1; x.fillStyle = `rgba(${220 + r() * 35},${220 + r() * 35},255,${a})`; x.fillRect(r() * W, r() * H, sz, sz); }
  const g = x.createLinearGradient(0, H * 0.2, W, H * 0.6); g.addColorStop(0, 'rgba(90,70,160,0)'); g.addColorStop(0.5, 'rgba(120,110,200,0.12)'); g.addColorStop(1, 'rgba(90,70,160,0)');
  x.fillStyle = g; x.fillRect(0, H * 0.25, W, H * 0.3); // a faint Milky Way band
  const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function earthTexture() {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  x.fillStyle = '#1f5fbf'; x.fillRect(0, 0, N, N);
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 40; i++) { x.fillStyle = r() < 0.5 ? '#3f8f3a' : '#6b8f3a'; x.beginPath(); x.ellipse(r() * N, r() * N, 20 + r() * 70, 12 + r() * 40, r() * 3, 0, 7); x.fill(); }
  x.fillStyle = 'rgba(255,255,255,0.75)'; for (let i = 0; i < 70; i++) { x.beginPath(); x.ellipse(r() * N, r() * N, 10 + r() * 60, 4 + r() * 10, r() * 3, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class MoonMission {
  constructor({ scene, game, car, sun, hemi, dayNight, colliders, sfx, getTime }) {
    Object.assign(this, { scene, game, car, sun, hemi, dayNight, sfx, getTime });
    this.state = 'idle'; // idle | launching | moon | returning
    // launch pad in town
    const pad = new THREE.Group(); pad.position.set(PAD.x, 0, PAD.z); scene.add(pad); this.pad = pad;
    const conc = new THREE.MeshStandardMaterial({ color: '#b9bcc0', roughness: 0.9 });
    const slab = new THREE.Mesh(new THREE.CylinderGeometry(13, 14, 0.5, 40), conc); slab.position.y = 0.2; slab.receiveShadow = true; pad.add(slab);
    const ring = new THREE.Mesh(new THREE.RingGeometry(9.5, 10.2, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f5c518' })); ring.position.y = 0.47; pad.add(ring);
    const sign = this.makeSign(); sign.position.set(0, 0, 14.5); pad.add(sign);
    this.rocket = buildRocket(1); this.rocket.position.set(0, 0.45, -2); pad.add(this.rocket);
    const tower = buildTower(); tower.position.set(-7, 0, -2); pad.add(tower);
    colliders.push({ minX: PAD.x - 3.3, maxX: PAD.x + 3.3, minZ: PAD.z - 5.3, maxZ: PAD.z + 1.3, top: 30 });
    colliders.push({ minX: PAD.x - 9, maxX: PAD.x - 5, minZ: PAD.z - 4, maxZ: PAD.z, top: 30 });
    // smoke puffs (shared by launch and scrub)
    this.smoke = []; const sm = new THREE.MeshStandardMaterial({ color: '#e8e8e8', roughness: 1, transparent: true, opacity: 0.8, depthWrite: false });
    for (let i = 0; i < 40; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), sm.clone()); p.visible = false; scene.add(p); this.smoke.push({ m: p, t: 0, life: 0 }); }
    // the Moon itself (built lazily the first time someone launches)
    this.moon = null; this.moonReady = false;
    fetch('models/moon/petavius_height.u16').then((r) => r.arrayBuffer()).then((b) => { const u = new Uint16Array(b), f = new Float32Array(u.length); for (let i = 0; i < u.length; i++) f[i] = u[i] / 100; setMoonHeights(f); }).catch(() => {});
    // moon edge walls and the lander
    const E = MOON.size / 2 - 12;
    colliders.push({ minX: MOON.x - E - 5, maxX: MOON.x - E, minZ: MOON.z - E - 5, maxZ: MOON.z + E + 5, edge: true });
    colliders.push({ minX: MOON.x + E, maxX: MOON.x + E + 5, minZ: MOON.z - E - 5, maxZ: MOON.z + E + 5, edge: true });
    colliders.push({ minX: MOON.x - E - 5, maxX: MOON.x + E + 5, minZ: MOON.z - E - 5, maxZ: MOON.z - E, edge: true });
    colliders.push({ minX: MOON.x - E - 5, maxX: MOON.x + E + 5, minZ: MOON.z + E, maxZ: MOON.z + E + 5, edge: true });
    colliders.push({ minX: SPAWN.x - 3, maxX: SPAWN.x + 3, minZ: SPAWN.z - 3, maxZ: SPAWN.z + 3, top: 200 });
    // HUD
    const hud = document.createElement('div'); hud.id = 'moonHud'; hud.innerHTML = `<div class="mh-row"><b>🌕 Moon coins</b> <span id="mhCoins">0</span></div><div class="mh-row">🫧 Oxygen <div class="mh-bar"><i id="mhO2"></i></div> <span id="mhTime"></span></div><div class="mh-row small" id="mhLander"></div>`;
    document.body.appendChild(hud); this.hud = hud;
    const fade = document.createElement('div'); fade.id = 'moonFade'; document.body.appendChild(fade); this.fadeEl = fade;
  }

  makeSign() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
    x.fillStyle = '#0b1026'; x.fillRect(0, 0, 512, 256); x.strokeStyle = '#f5c518'; x.lineWidth = 10; x.strokeRect(5, 5, 502, 246);
    x.fillStyle = '#ffffff'; x.font = 'bold 64px system-ui, sans-serif'; x.textAlign = 'center'; x.fillText('MOON MISSION', 256, 100);
    x.fillStyle = '#f5c518'; x.font = 'bold 40px system-ui, sans-serif'; x.fillText('🚀 5 coins · 5 questions', 256, 175);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.Group();
    const board = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.5), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.35 })); board.position.y = 3.6; g.add(board);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.5).rotateY(Math.PI), new THREE.MeshStandardMaterial({ color: '#0b1026' })); back.position.y = 3.6; g.add(back);
    for (const sx of [-3.2, 3.2]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5.4, 8), new THREE.MeshStandardMaterial({ color: '#555' })); p.position.set(sx, 2.7, -0.05); g.add(p); }
    return g;
  }

  get save() { const s = this.game.save; s.moon = s.moon || { readyAt: 0, trips: 0, best: 0, scrubs: 0 }; return s.moon; }
  near() { return this.state === 'idle' && !this.car.boat && Math.hypot(this.car.x - PAD.x, this.car.z - (PAD.z + 13)) < PAD.r; }
  nearLander() { return this.state === 'moon' && Math.hypot(this.car.x - SPAWN.x, this.car.z - SPAWN.z) < 14; }
  promptHTML() {
    if (this.nearLander()) return '🚀 <b>Lander</b>: press <kbd>E</kbd> to fly home with your moon coins';
    if (!this.near()) return null;
    const wait = this.save.readyAt - Date.now();
    return wait > 0 ? `🚀 <b>Moon rocket</b>: ⛽ refueling, ready in ${fmtMin(wait)}` : `🚀 <b>Moon Mission</b>: press <kbd>E</kbd> to board (ticket ${TICKET} coins)`;
  }
  // E pressed: returns true if the moon handled it
  useKey() {
    if (this.nearLander()) { this.goHome('early'); return true; }
    if (!this.near()) return false;
    const wait = this.save.readyAt - Date.now();
    if (wait > 0) { UI.toast(`⛽ The rocket is still refueling. Ready in ${fmtMin(wait)}.`); return true; }
    this.car.vx = this.car.vz = 0;
    spellingGate(this.game).then((g) => (g.locked ? this.showStudyFirst(g) : this.openMissionControl())).catch(() => this.openMissionControl());
    return true;
  }
  // 3rd grade: study the week's spelling words first (see spellingGate)
  showStudyFirst(g) {
    const card = UI.openModal(`<div class="moonmc"><div class="ms-head" style="--sc:#1a237e"><div><span class="ms-icon">🚀</span> <b>Mission Control</b></div><div class="ms-meta">Launch locked</div></div>
      <div class="ms-body sp-start" style="text-align:center">
        <div style="font-size:64px">📚</div>
        <h2>Spelling first, astronaut!</h2>
        <p>Practice this week's spelling words to unlock the Moon for today.</p>
        <p class="study-days">${Array.from({ length: g.need }, (_, i) => (i < g.done ? '✅' : '⬜')).join(' ')}<br><small>${g.done} of ${g.need} study days this week. After ${g.need} days, the Moon stays open all week.</small></p>
        <div class="next-row"><button class="btn big" id="toSpell">📝 Go to Spelling School</button><button class="btn ghost" id="notNow">Not now</button></div>
      </div></div>`, { wide: true });
    card.querySelector('#notNow').onclick = () => UI.closeModal();
    card.querySelector('#toSpell').onclick = () => {
      UI.closeModal();
      const st = STATIONS.find((s) => s.type === 'spell');
      if (st) { this.car.place(st.pad.x, st.pad.z, 0); setTimeout(() => openSpellingSchool(this.game, st), 150); }
    };
  }

  // ---------- Mission Control (ticket + countdown quiz) ----------
  openMissionControl() {
    const game = this.game, save = game.save;
    this.car.vx = this.car.vz = 0;
    const card = UI.openModal(`<div id="mm" class="moonmc"></div>`, { wide: true, onClose: () => { if (this.quizState === 'quiz') this.scrub(null, true); game.persist(); } });
    tagActivity(card, 'math');
    const box = card.querySelector('#mm');
    const head = (sub) => `<div class="ms-head" style="--sc:#1a237e"><div><span class="ms-icon">🚀</span> <b>Mission Control</b></div><div class="ms-meta">${sub}</div></div>`;
    this.quizState = 'ticket';
    box.innerHTML = `${head(`Wallet 🪙 ${save.coins} · Trips to the Moon: ${this.save.trips}`)}
      <div class="ms-body mc-intro">
        <div class="mc-rocket">🚀</div>
        <h2>Ready for the Moon?</h2>
        <ol class="mc-steps">
          <li>🎫 Buy a ticket: <b>${TICKET} coins</b>.</li>
          <li>🔥 Answer <b>${QUESTIONS} countdown questions</b> in a row. They're a little harder than usual, and they don't pay coins.</li>
          <li>💥 <b>Get one wrong and the launch is scrubbed.</b> The rocket stays on the ground.</li>
          <li>🌕 Get them all right: <b>LIFTOFF!</b> Drive around the Moon and grab as many coins as you can before your oxygen runs out (3 minutes). Big risk, big payout!</li>
        </ol>
        <div class="next-row"><button class="btn big" id="buy" ${save.coins < TICKET ? 'disabled' : ''}>🎫 Buy ticket (${TICKET} coins)</button><button class="btn ghost" id="leave">Not today</button></div>
        ${save.coins < TICKET ? '<p class="note">You need 5 coins for a ticket. Earn some at the 🏦 Math Bank!</p>' : ''}
      </div>`;
    box.querySelector('#leave').onclick = UI.closeModal;
    box.querySelector('#buy').onclick = () => { if (save.coins < TICKET) return; game.spend(TICKET); this.sfx('buy'); this.quizState = 'quiz'; ask(0); };
    // one step harder than the player's normal level
    const harder = () => { const m = JSON.parse(JSON.stringify(save.math)); if (m.grade === 1) m.g1Level = Math.min(MAX_G1_LEVEL, (m.g1Level || 1) + 1); else m.eqLevel = Math.min(MAX_EQ_LEVEL, (m.eqLevel || 1) + 1); return m; };
    const ask = (i) => {
      const problem = nextProblem(harder(), 0.5); game.currentProblem = problem;
      const isEq = problem.skill === 'eq';
      box.innerHTML = `${head(`Question ${i + 1} of ${QUESTIONS} · no coins for these: they're your launch codes`)}
        <div class="ms-body mc-quiz">
          <div class="mc-count">${[5, 4, 3, 2, 1].map((n, k) => `<span class="${k < i ? 'lit' : k === i ? 'cur' : ''}">${n}</span>`).join('')}</div>
          <div class="mc-engines">${Array.from({ length: QUESTIONS }, (_, k) => `<i class="${k < i ? 'on' : ''}"></i>`).join('')}</div>
          ${isEq ? `<div class="eq-text">${esc(problem.text)}</div>` : `<div class="prompt${problem.g1 ? ' g1' : ''}">${esc(problem.prompt)}</div>${UI.coinRowHTML(problem)}`}
          ${UI.answerInputHTML(problem)}
          <div id="feedback"></div>
        </div>`;
      const sub = box.querySelector('#submit'); if (sub) sub.textContent = '🔥 Fire engine!';
      let done = false;
      UI.wireAnswerInputs(box, problem, (v) => {
        if (done) return; done = true;
        const ok = checkAnswer(problem, v);
        game.save.stats.questions++; if (ok) game.save.stats.correct++;
        if (!ok) { this.quizState = 'over'; return this.scrub({ box, head, problem }); }
        this.sfx('hop');
        if (i + 1 < QUESTIONS) { box.querySelector('#feedback').innerHTML = `<div class="good">✅ Engine ${i + 1} is go!</div>`; setTimeout(() => ask(i + 1), 650); return; }
        this.quizState = 'over';
        box.innerHTML = `${head('All systems go!')}<div class="ms-body mc-go"><div class="mc-count">${[5, 4, 3, 2, 1].map((n) => `<span class="lit">${n}</span>`).join('')}</div><h1>🚀 LIFTOFF!</h1></div>`;
        this.sfx('win');
        setTimeout(() => { UI.closeModal(); this.launch(); }, 1200);
      });
    };
  }
  scrub(ctx, quit) {
    this.save.readyAt = Date.now() + REFUEL_SCRUB; this.save.scrubs++;
    this.puff(14, 0.6); this.sfx('lose');
    if (quit || !ctx) { UI.toast('🛑 Launch scrubbed. The rocket needs 10 minutes to refuel.'); return; }
    const { box, head, problem } = ctx;
    box.innerHTML = `${head('Launch scrubbed')}
      <div class="ms-body mc-scrub"><div class="mc-rocket">💨</div><h2>"Houston, we have a problem!"</h2>
        <p>The engines sputtered out. The answer was <b>${esc(answerText(problem))}</b>.</p>
        <ol class="explain">${problem.explain.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
        <p class="note">The rocket needs <b>10 minutes</b> to refuel. Practice at the 🏦 Math Bank and try again!</p>
        <div class="next-row"><button class="btn big" id="ok">Back to driving</button></div></div>`;
    box.querySelector('#ok').onclick = UI.closeModal;
    this.game.persist();
  }

  // ---------- liftoff / landing ----------
  puff(n, spread = 1, at = null) {
    const base = at || new THREE.Vector3(PAD.x, 1, PAD.z - 2);
    let k = 0;
    for (const p of this.smoke) { if (k >= n) break; if (p.life > 0) continue; k++;
      p.life = 2 + Math.random() * 1.5; p.t = 0; p.m.visible = true; const a = Math.random() * Math.PI * 2, r = (2 + Math.random() * 6) * spread;
      p.m.position.set(base.x + Math.cos(a) * r, base.y + Math.random(), base.z + Math.sin(a) * r); p.v = new THREE.Vector3(Math.cos(a) * 3 * spread, 1 + Math.random() * 2, Math.sin(a) * 3 * spread); p.m.scale.setScalar(1.5 + Math.random() * 2); }
  }
  rumble(sec = 4) { // a low engine roar made from filtered noise
    try {
      const ac = this.ac = this.ac || new (window.AudioContext || window.webkitAudioContext)(); if (this.game.isMuted && this.game.isMuted()) return;
      const n = ac.sampleRate * sec, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.min(1, i / (ac.sampleRate * 0.4)) * Math.min(1, (n - i) / (ac.sampleRate * 1.2));
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = buf; f.type = 'lowpass'; f.frequency.value = 260; g.gain.value = 0.55;
      s.connect(f).connect(g).connect(ac.destination); s.start();
    } catch { /* no sound, no problem */ }
  }
  fade(on, ms = 600, color = '#fff') { this.fadeEl.style.background = color; this.fadeEl.style.transition = `opacity ${ms}ms`; this.fadeEl.classList.toggle('on', on); }

  launch() {
    const car = this.car, game = this.game;
    this.state = 'launching'; this.t = 0;
    car.scripted = true; car.vx = car.vz = 0;
    if (car.mesh) car.mesh.group.visible = false; // you're inside the rocket now
    this.rocket.userData.flame.visible = true; this.rumble(6);
    UI.toast('🔥 Ignition! 3… 2… 1…', 'gold');
  }
  enterMoon() {
    const car = this.car;
    this.buildMoon();
    // space look: stars, no haze, a bright low sun, Earth in the sky
    this.saved = { bg: this.scene.background, env: this.scene.environmentIntensity, fog: this.scene.fog, sunI: this.sun.intensity, sunC: this.sun.color.clone(), hemiI: this.hemi.intensity, hemiG: this.hemi.groundColor.clone(), hemiS: this.hemi.color.clone() };
    this.scene.background = this.stars = this.stars || starSky(); this.scene.fog = this.spaceFog = this.spaceFog || new THREE.Fog('#000000', 5000, 6000); // (no haze in space) this.scene.environmentIntensity = 0.35;
    this.sun.intensity = 3.4; this.sun.color.set('#ffffff'); this.hemi.intensity = 0.35; this.hemi.color.set('#9aa4b8'); this.hemi.groundColor.set('#30323a');
    this.moon.visible = true;
    car.place(SPAWN.x + 10, SPAWN.z + 6, Math.PI * 0.75); car.scripted = false; if (car.mesh) car.mesh.group.visible = true;
    this.game.freezeCam = null;
    this.state = 'moon'; this.o2 = OXYGEN; this.got = 0; this.warned = false;
    for (const c of this.coins) { c.m.visible = true; c.taken = false; }
    this.hud.classList.add('on'); this.updateHud();
    this.sfx('buy'); UI.toast('🌕 Welcome to the Moon! Grab coins before your oxygen runs out. Big glowing coins are worth 15!', 'gold');
    this.fade(false, 900);
  }
  goHome(why) {
    if (this.state !== 'moon') return;
    this.state = 'returning'; this.hud.classList.remove('on');
    const got = this.got;
    this.fade(true, 700, '#000');
    setTimeout(() => {
      const s = this.save; s.trips++; s.best = Math.max(s.best, got); s.readyAt = Date.now() + REFUEL_TRIP;
      if (this.saved) { this.scene.background = this.saved.bg; this.scene.fog = this.saved.fog; this.scene.environmentIntensity = this.saved.env; this.sun.intensity = this.saved.sunI; this.sun.color.copy(this.saved.sunC); this.hemi.intensity = this.saved.hemiI; this.hemi.color.copy(this.saved.hemiS); this.hemi.groundColor.copy(this.saved.hemiG); }
      if (this.getTime) this.dayNight.set(this.getTime());
      this.moon.visible = false;
      this.car.place(PAD.x, PAD.z + 20, 0); this.car.vx = this.car.vz = 0;
      // the rocket comes back down onto its pad
      this.rocket.position.y = 60; this.rocket.userData.flame.visible = true; this.state = 'landing'; this.t = 0;
      this.game.freezeCam = { x: PAD.x + 26, z: PAD.z + 30, h: 9, lx: PAD.x, ly: 14, lz: PAD.z - 2 };
      this.car.scripted = true;
      this.fade(false, 700);
      this.game.persist();
      this.homeMsg = why === 'o2' ? `🫧 Oxygen low! Mission Control flew you home. +${got} coins from the Moon!` : `🎉 Mission complete! You brought home ${got} moon coins!`;
    }, 750);
  }

  buildMoon() {
    if (this.moon) return;
    const g = new THREE.Group(); g.visible = false; this.scene.add(g); this.moon = g;
    // the crater model (looks); its baked height grid is what you drive on
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    loader.loadAsync('models/moon/petavius.glb').then((m) => {
      const root = m.scene; const S = 359.72; // the same scale the height grid was baked at
      root.scale.setScalar(S); root.position.set(MOON.x, 0.10645 * S - 9.5 - 0.15, MOON.z);
      root.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; for (const mm of [].concat(o.material)) { mm.roughness = 1; mm.metalness = 0; mm.color && mm.color.multiplyScalar(1.1); } } });
      g.add(root);
    }).catch((e) => console.warn('moon model', e.message));
    // a dusty plain all around the crater, out to the horizon
    const plain = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#56575b', roughness: 1 }));
    plain.position.set(MOON.x, -1, MOON.z); g.add(plain);
    // the lander you arrived in
    const lander = buildRocket(0.55); lander.position.set(SPAWN.x, moonHeight(SPAWN.x, SPAWN.z) || 0, SPAWN.z); g.add(lander); this.lander = lander;
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 0.3, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#4fc3f7', transparent: true, opacity: 0.5, side: THREE.DoubleSide })); g.add(beacon); this.beacon = beacon;
    // Earth hanging in the sky
    const earth = new THREE.Mesh(new THREE.SphereGeometry(130, 40, 30), new THREE.MeshBasicMaterial({ map: earthTexture(), fog: false })); g.add(earth); this.earth = earth;
    const halo = new THREE.Mesh(new THREE.SphereGeometry(138, 40, 30), new THREE.MeshBasicMaterial({ color: '#6ab8ff', transparent: true, opacity: 0.25, side: THREE.BackSide, fog: false })); earth.add(halo);
    // coins: lots of small ones, big ones up on the rims and hills
    // the same gold coins as in town (big ones are twice the size and glow brighter)
    const geo = coinGeometry(), mat = coinMaterial(), glow = new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    const geoB = geo, geoS = geo, big = mat, small = mat; this.glowMat = glow;
    this.coins = [];
    let s = 99; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const R = MOON.size / 2 - 30, spots = [];
    for (let i = 0; i < 400; i++) { const x = MOON.x + (rnd() * 2 - 1) * R, z = MOON.z + (rnd() * 2 - 1) * R; spots.push({ x, z, h: moonHeight(x, z) }); }
    spots.sort((a, b) => b.h - a.h);
    const pick = (list, n, minGap) => { const out = []; for (const p of list) { if (out.length >= n) break; if (Math.hypot(p.x - SPAWN.x, p.z - SPAWN.z) < 25) continue; if (out.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > minGap)) out.push(p); } return out; };
    const bigs = pick(spots, 12, 60); // 20% more coins than the first version (was 10 big, 70 small, 8 trail)
    const rest = pick(spots.slice().sort(() => rnd() - 0.5), 90, 22).filter((p) => bigs.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 10));
    for (const p of bigs) this.addCoin(g, p, geoB, big, 15);
    for (const p of rest) this.addCoin(g, p, geoS, small, 3);
    // a trail of coins leading away from the lander so the first seconds are exciting
    for (let i = 1; i <= 10; i++) { const x = SPAWN.x - 10 - i * 7, z = SPAWN.z - i * 5; this.addCoin(g, { x, z, h: moonHeight(x, z) }, geoS, small, 3); }
  }
  addCoin(g, p, geo, mat, value) {
    const m = new THREE.Group(), spin = new THREE.Mesh(geo, mat); spin.castShadow = true; m.add(spin);
    const glow = new THREE.Sprite(this.glowMat); glow.scale.setScalar(3.6); m.add(glow);
    if (value > 3) m.scale.setScalar(2);
    m.position.set(p.x, (p.h || 0) + (value > 3 ? 3 : 1.4), p.z); g.add(m); this.coins.push({ m, spin, value, x: p.x, z: p.z, taken: false });
  }
  updateHud() {
    const t = Math.max(0, this.o2), pct = t / OXYGEN * 100;
    this.hud.querySelector('#mhCoins').textContent = this.got;
    const bar = this.hud.querySelector('#mhO2'); bar.style.width = pct + '%'; bar.style.background = pct > 40 ? '#4fc3f7' : pct > 15 ? '#ffb300' : '#ef5350';
    this.hud.querySelector('#mhTime').textContent = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    const d = Math.hypot(this.car.x - SPAWN.x, this.car.z - SPAWN.z);
    this.hud.querySelector('#mhLander').textContent = d > 20 ? `🚀 Lander: ${Math.round(d)} m away. Press E there to fly home early.` : '🚀 You\'re at the lander. Press E to fly home.';
  }

  update(dt, now) {
    // smoke
    for (const p of this.smoke) if (p.life > 0) { p.t += dt; p.m.position.addScaledVector(p.v, dt); p.v.multiplyScalar(0.98); p.m.scale.multiplyScalar(1 + dt * 0.6); p.m.material.opacity = 0.8 * (1 - p.t / p.life); if (p.t >= p.life) { p.life = 0; p.m.visible = false; } }
    const fl = this.rocket.userData.flame;
    if (fl.visible) { fl.scale.set(1 + Math.sin(now * 0.05) * 0.08, 1 + Math.random() * 0.25, 1 + Math.sin(now * 0.05) * 0.08); fl.userData.glow.intensity = 60 + Math.random() * 30; }
    if (this.state === 'launching') {
      this.t += dt; const t = this.t;
      const lift = t < 1.2 ? 0 : 0.5 * 9 * (t - 1.2) ** 2; this.rocket.position.y = 0.45 + lift;
      if (t < 1.2) this.rocket.position.x = Math.sin(now * 0.08) * 0.05; // shaking on the pad
      if (Math.random() < dt * 30) this.puff(1, t < 1.5 ? 1.2 : 0.5, new THREE.Vector3(PAD.x, Math.max(1, this.rocket.position.y - 2), PAD.z - 2));
      const ry = this.rocket.position.y + 14;
      this.game.freezeCam = { x: PAD.x + 34, z: PAD.z + 40, h: 6 + Math.min(lift * 0.25, 30), lx: PAD.x, ly: Math.min(ry, 90), lz: PAD.z - 2 };
      if (t > 5.2 && !this.faded) { this.faded = true; this.fade(true, 800, '#fff'); }
      if (t > 6.2) { this.faded = false; fl.visible = false; this.rocket.position.set(0, 0.45, -2); this.rocket.visible = false; this.enterMoon(); }
      return;
    }
    if (this.state === 'landing') {
      this.t += dt; const t = this.t; this.rocket.visible = true;
      this.rocket.position.y = Math.max(0.45, 60 - 60 * Math.min(1, t / 3.2) * (2 - Math.min(1, t / 3.2)));
      if (Math.random() < dt * 20) this.puff(1, 0.8);
      if (t > 3.4) {
        fl.visible = false; this.state = 'idle'; this.car.scripted = false; this.game.freezeCam = null; this.puff(16, 1);
        if (this.homeMsg) { UI.toast(this.homeMsg, 'gold'); this.sfx('win'); this.homeMsg = null; }
      }
      return;
    }
    if (this.state !== 'moon') { if (isMoon(this.car.x) && this.state === 'idle') this.car.place(PAD.x, PAD.z + 20, 0); return; } // (a reload on the Moon puts you back at the pad)
    // on the Moon
    this.o2 -= dt;
    if (this.o2 < 30 && !this.warned) { this.warned = true; UI.toast('🫧 Oxygen getting low! 30 seconds left!'); this.sfx('lose'); }
    if (this.o2 <= 0) { this.goHome('o2'); return; }
    const car = this.car, cy = car.y || 0;
    for (const c of this.coins) {
      if (c.taken) continue;
      c.spin.rotation.y += dt * 3;
      if (Math.abs(c.x - car.x) < 3.6 && Math.abs(c.z - car.z) < 3.6 && Math.abs(c.m.position.y - cy) < 6) {
        c.taken = true; c.m.visible = false; this.got += c.value; this.game.addCoins(c.value); this.sfx('coin');
        if (c.value > 3) UI.toast(`🌟 Big moon coin! +${c.value}`);
      }
    }
    this.earth.position.set(car.x - 450, 360, car.z - 650); this.earth.rotation.y += dt * 0.02;
    const lh = this.lander.position; this.beacon.position.set(lh.x, lh.y + 0.2 + Math.sin(now * 0.004) * 0.15, lh.z);
    this.hudT = (this.hudT || 0) + dt; if (this.hudT > 0.2) { this.hudT = 0; this.updateHud(); }
  }
  // the day/night system shouldn't repaint the sky while we're in space
  get inSpace() { return this.state === 'moon' || this.state === 'returning'; }
}
