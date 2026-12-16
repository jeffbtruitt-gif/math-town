// Monster Truck Park (Dec 15 2026): new land east of town, across a causeway at the end of the z = -150 street.
// A fenced dirt course, BMX style: small and medium kickers, a tabletop, a BIG jump with a landing hill,
// a whoops section (a row of bumps) and a dirt hill in the middle.
// The gate only opens for a monster truck or an SUV, and only after two right answers.
import * as THREE from 'three';
import { MPARK, MP_FEATURES, MP_HILL, mparkY, inMpark } from './terrain.js';
import { pbrMat, normalOnly } from './textures.js';
import { labelSprite } from './world.js';
import { makePortal } from './portal.js';
import { CARS } from './data.js';
import { nextProblem, checkAnswer, answerText } from './math/generator.js';
import { tagActivity } from './activity.js';
import * as UI from './ui.js';

// Monster trucks and SUVs: the cars allowed on the course
export const MPARK_CARS = ['monster', 'yukon', 'humvee', 'velar', 'wrangler'];
const QUESTIONS = 2;
const P = MPARK, GATE = { x: P.fx0, z: P.gateZ }, PAD = { x: P.fx0 - 9, z: P.gateZ, r: 5 };
const FLAG = { small: '#43a047', medium: '#fdd835', tabletop: '#fb8c00', big: '#e53935', landing: '#e53935', bumps: '#1e88e5' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class DirtPark {
  constructor({ scene, game, car, colliders, sfx }) {
    Object.assign(this, { scene, game, car, colliders, sfx });
    this.open = false; this.arm = 0;
    const g = this.group = new THREE.Group(); scene.add(g);
    this.buildRoad(); this.buildCourse(); this.buildFence(); this.buildGate(); this.buildFlags();
  }

  // ---------- the causeway road ----------
  buildRoad() {
    const R = P.road, len = R.x1 - R.x0;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(len, R.half * 2), new THREE.MeshStandardMaterial({ color: '#3d4046', roughness: 0.92, normalMap: normalOnly('asphalt_02', len / 6, 2.3) }));
    road.rotation.x = -Math.PI / 2; road.position.set((R.x0 + R.x1) / 2, 0.045, R.z); road.receiveShadow = true; this.group.add(road);
    const line = new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.7 }), yel = new THREE.MeshStandardMaterial({ color: '#ffca28', roughness: 0.7 });
    for (const sd of [-1, 1]) { const e = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.25), line); e.rotation.x = -Math.PI / 2; e.position.set((R.x0 + R.x1) / 2, 0.05, R.z + sd * (R.half - 0.5)); this.group.add(e); }
    for (let x = R.x0 + 2; x < R.x1 - 2; x += 6) { const d = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.25), yel); d.rotation.x = -Math.PI / 2; d.position.set(x + 1.5, 0.05, R.z); this.group.add(d); }
    // a big sign where the causeway leaves town
    const s = labelSprite('🛻 Monster Truck Park ➜', '#fff3e0', '#4e342e', 1.0); s.position.set(R.x0 + 10, 7, R.z + R.half + 3); this.group.add(s);
  }

  // ---------- the dirt (built from the same height function the cars drive on) ----------
  buildCourse() {
    const W = P.fx1 - P.fx0, D = P.fz1 - P.fz0;
    const geo = new THREE.PlaneGeometry(W, D, Math.round(W * 2), Math.round(D * 2)); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, cx = (P.fx0 + P.fx1) / 2, cz = (P.fz0 + P.fz1) / 2;
    for (let i = 0; i < pos.count; i++) pos.setY(i, mparkY(pos.getX(i) + cx, pos.getZ(i) + cz) + 0.03);
    geo.computeVertexNormals();
    const dirt = new THREE.Mesh(geo, pbrMat('rocky_trail', W / 7, D / 7, { color: '#c8956a', normalScale: 1.1 }));
    dirt.position.set(cx, 0, cz); dirt.receiveShadow = true; dirt.castShadow = true; this.group.add(dirt);
    // a dirt apron outside the gate, so the road doesn't end in grass
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(14, P.gateHalf * 2 + 6), pbrMat('rocky_trail', 2, 3, { color: '#c8956a' }));
    apron.rotation.x = -Math.PI / 2; apron.position.set(P.fx0 - 7, 0.035, P.gateZ); apron.receiveShadow = true; this.group.add(apron);
    const sign = labelSprite('🛻 Monster Truck Park', '#fff3e0', '#4e342e', 1.2); sign.position.set(MP_HILL.x, 22, MP_HILL.z); this.group.add(sign);
  }

  // ---------- the fence: posts and two rails all the way round, with a gap for the gate ----------
  buildFence() {
    const H = 1.6, post = new THREE.CylinderGeometry(0.14, 0.16, H + 0.4, 6), woodM = new THREE.MeshStandardMaterial({ color: '#7b5a3c', roughness: 0.95 });
    const railM = new THREE.MeshStandardMaterial({ color: '#d84315', roughness: 0.7 });
    const runs = []; // [x0, z0, x1, z1]
    const g0 = P.gateZ - P.gateHalf, g1 = P.gateZ + P.gateHalf;
    runs.push([P.fx0, P.fz0, P.fx0, g0], [P.fx0, g1, P.fx0, P.fz1]); // west, split by the gate
    runs.push([P.fx0, P.fz1, P.fx1, P.fz1], [P.fx1, P.fz1, P.fx1, P.fz0], [P.fx1, P.fz0, P.fx0, P.fz0]);
    const spots = [];
    for (const [x0, z0, x1, z1] of runs) {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 3));
      for (let k = 0; k <= n; k++) spots.push([x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n]);
      for (const y of [0.7, 1.35]) {
        const r = new THREE.Mesh(new THREE.BoxGeometry(x0 === x1 ? 0.12 : len, 0.22, x0 === x1 ? len : 0.12), railM);
        r.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); r.castShadow = true; this.group.add(r);
      }
      // solid all the way up (no flying over the fence, in or out)
      this.colliders.push({ minX: Math.min(x0, x1) - 0.35, maxX: Math.max(x0, x1) + 0.35, minZ: Math.min(z0, z1) - 0.35, maxZ: Math.max(z0, z1) + 0.35, fence: true, soft: true });
    }
    const posts = new THREE.InstancedMesh(post, woodM, spots.length), m = new THREE.Matrix4();
    spots.forEach(([x, z], i) => { m.makeTranslation(x, (H + 0.4) / 2, z); posts.setMatrixAt(i, m); });
    posts.castShadow = true; this.group.add(posts);
  }

  // ---------- the gate: a striped arm that swings up ----------
  buildGate() {
    const g0 = P.gateZ - P.gateHalf, g1 = P.gateZ + P.gateHalf, postM = new THREE.MeshStandardMaterial({ color: '#455a64', roughness: 0.6 });
    for (const z of [g0, g1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.4, 0.6), postM); p.position.set(GATE.x, 1.2, z); p.castShadow = true; this.group.add(p); }
    // the arm, hinged at the south post, striped red and white
    const c = document.createElement('canvas'); c.width = 256; c.height = 16; const x = c.getContext('2d');
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#e53935'; x.fillRect(i * 32, 0, 32, 16); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const len = P.gateHalf * 2 - 0.4, stripe = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 });
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, len), [stripe, stripe, stripe, stripe, postM, postM]);
    arm.position.z = len / 2; arm.castShadow = true;
    const hinge = this.hinge = new THREE.Group(); hinge.position.set(GATE.x, 1.6, g0 + 0.2); hinge.add(arm); this.group.add(hinge);
    // the gate's collider: switched off (off: true) while the gate is open
    this.gateBox = { minX: GATE.x - 0.6, maxX: GATE.x + 0.6, minZ: g0, maxZ: g1, fence: true, soft: true };
    this.colliders.push(this.gateBox);
    // the glowing ring you stop in to ask for the gate
    this.portal = makePortal('#ff7043', PAD.r, PAD.x, 0, PAD.z); this.group.add(this.portal);
    const s = labelSprite('🚧 Monster trucks & SUVs only', '#fff3e0', '#bf360c', 0.75); s.position.set(PAD.x, 6.5, PAD.z); this.group.add(s);
  }

  // ---------- flags on the jumps: green small, yellow medium, orange tabletop, red BIG, blue bumps ----------
  buildFlags() {
    const poleM = new THREE.MeshStandardMaterial({ color: '#eeeeee', roughness: 0.5 });
    for (const f of MP_FEATURES) {
      if (f.size === 'landing') continue;
      const at = f.kind === 'whoops' ? 1 : f.kind === 'table' ? f.L : f.L; // the lip (or the start of the bumps)
      for (const sd of [-1, 1]) {
        const x = f.x0 + f.s * at + f.c * sd * (f.w / 2 + 1.2), z = f.z0 + f.c * at - f.s * sd * (f.w / 2 + 1.2), y = mparkY(x, z);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), poleM); pole.position.set(x, y + 1.3, z); this.group.add(pole);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55), new THREE.MeshStandardMaterial({ color: FLAG[f.size], side: THREE.DoubleSide, roughness: 0.8 }));
        flag.position.set(x, y + 2.3, z + 0.45); flag.rotation.y = Math.PI / 2; this.group.add(flag);
      }
      if (f.size === 'big' || f.size === 'bumps') {
        const t = labelSprite(f.size === 'big' ? '🔥 BIG JUMP' : '〰️ Bumps', f.size === 'big' ? '#ffebee' : '#e3f2fd', f.size === 'big' ? '#b71c1c' : '#0d47a1', 0.65);
        t.position.set(f.x0 + f.s * (f.kind === 'whoops' ? f.len / 2 : f.L), mparkY(f.x0, f.z0) + 9, f.z0 + f.c * (f.kind === 'whoops' ? f.len / 2 : f.L)); this.group.add(t);
      }
    }
  }

  // ---------- the gate rules ----------
  carOk() { return MPARK_CARS.includes(this.car.key); }
  nearPad() { return Math.hypot(this.car.x - PAD.x, this.car.z - PAD.z) < PAD.r + 1.5 && !this.car.boat; }
  setOpen(on) {
    if (on === this.open) return;
    this.open = on;
    this.gateBox.off = on; // (the game drives on copies of the collider list, so the gate box stays in it and is switched off)
  }
  promptHTML() {
    if (!this.nearPad() || this.open) return null;
    return this.carOk() ? '🛻 <b>Monster Truck Park</b>: press <kbd>E</kbd> or tap here to open the gate (2 questions)'
      : '🛻 <b>Monster Truck Park</b>: monster trucks and SUVs only. Press <kbd>E</kbd> to see which cars can go in';
  }
  useKey() {
    if (!this.nearPad() || this.open) return false;
    this.car.vx = this.car.vz = 0;
    if (!this.carOk()) { this.showCarsOnly(); return true; }
    this.openQuiz();
    return true;
  }
  showCarsOnly() {
    const list = MPARK_CARS.map((k) => `<li><b>${esc(CARS[k].name)}</b>${this.game.save.cars[k] ? ' ✅ <i>you have this one: swap to it at home</i>' : ` · ${CARS[k].price.toLocaleString()} coins at the dealer`}</li>`).join('');
    const card = UI.openModal(`<div class="mp-gate"><h2>🚧 Monster trucks & SUVs only</h2>
      <p>The ${esc(CARS[this.car.key] ? CARS[this.car.key].name : 'car')} is too low for these dirt jumps! You need one of these:</p><ul>${list}</ul>
      <div class="next-row"><button class="btn big" id="ok">OK</button></div></div>`);
    card.querySelector('#ok').onclick = UI.closeModal;
  }
  openQuiz() {
    const game = this.game, save = game.save;
    const card = UI.openModal('<div id="mpq" class="mp-gate"></div>');
    tagActivity(card, 'math');
    const box = card.querySelector('#mpq');
    const head = (sub) => `<h2>🛻 Monster Truck Park</h2><p class="sub">${sub}</p>`;
    const ask = (i) => {
      const problem = nextProblem(save.math, 0.5); game.currentProblem = problem;
      const isEq = problem.skill === 'eq';
      box.innerHTML = `${head(`Gate question ${i + 1} of ${QUESTIONS}: get both right and the gate opens`)}
        ${isEq ? `<div class="eq-text">${esc(problem.text)}</div>` : `<div class="prompt${problem.g1 ? ' g1' : ''}">${esc(problem.prompt)}</div>${UI.coinRowHTML(problem)}`}
        ${UI.answerInputHTML(problem)}
        <div id="feedback"></div>`;
      const sub = box.querySelector('#submit'); if (sub) sub.textContent = '🚧 Open the gate!';
      let done = false;
      UI.wireAnswerInputs(box, problem, (v) => {
        if (done) return; done = true;
        const ok = checkAnswer(problem, v);
        save.stats.questions++; if (ok) save.stats.correct++;
        if (!ok) {
          this.sfx('lose');
          box.innerHTML = `${head('The gate stays shut… this time!')}
            <p>The answer was <b>${esc(answerText(problem))}</b>.</p>
            ${problem.explain ? `<ol class="explain">${problem.explain.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
            <div class="next-row"><button class="btn big" id="again">Try again</button><button class="btn ghost" id="leave">Not now</button></div>`;
          box.querySelector('#again').onclick = () => ask(0);
          box.querySelector('#leave').onclick = UI.closeModal;
          game.persist(); return;
        }
        this.sfx('hop');
        if (i + 1 < QUESTIONS) { box.querySelector('#feedback').innerHTML = '<div class="good">✅ Right! One more…</div>'; setTimeout(() => ask(i + 1), 650); return; }
        this.sfx('win'); game.persist();
        box.innerHTML = `${head('Gate open!')}<h1 style="text-align:center">🛻💨</h1><p style="text-align:center">Ride the jumps! Green flags are small, yellow medium, orange the tabletop, <b>red is the BIG one</b>, and blue is the bumps.</p>
          <div class="next-row"><button class="btn big" id="go">Let's ride!</button></div>`;
        box.querySelector('#go').onclick = UI.closeModal;
        this.setOpen(true);
        UI.toast('🚧 The gate is open. Have fun on the jumps!', 'gold');
      });
    };
    ask(0);
  }

  update(dt) {
    const car = this.car, inside = inMpark(car.x, car.z);
    // leaving: the gate opens for you from the inside, and shuts again once you've driven away
    if (inside && !this.open && Math.hypot(car.x - GATE.x, car.z - GATE.z) < 16) this.setOpen(true);
    if (this.open && !inside && Math.hypot(car.x - GATE.x, car.z - GATE.z) > 45) this.setOpen(false);
    if (this.open && !inside && !this.carOk()) this.setOpen(false); // (swapped cars outside: the gate shuts)
    this.arm += ((this.open ? 1 : 0) - this.arm) * Math.min(1, dt * 3);
    this.hinge.rotation.x = -this.arm * Math.PI * 0.47; // swing up
    const near = Math.hypot(car.x - PAD.x, car.z - PAD.z) < 60;
    this.portal.visible = !this.open && near;
    if (this.portal.visible) this.portal.userData.update(performance.now(), this.nearPad(), dt);
  }
}
