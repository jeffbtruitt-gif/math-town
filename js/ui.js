// All the overlay screens: profile picker, math stations, dealership, home, parent stats.
import { CARS, CAR_ORDER, UPGRADES, UPGRADE_ORDER, PAINTS, HOUSES, ADDONS, HOUSE_COLORS, PAYOUT, SELL_BACK } from './data.js';
import { nextProblem, checkAnswer, recordResult, answerText, EQ_LEVELS, SKILLS, OTHER_SKILLS, MAX_EQ_LEVEL } from './math/generator.js';
import { EquationScale } from './math/scale.js';

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const coins = (n) => `<span class="coin-ico">●</span>${n.toLocaleString()}`;

export function openModal(html, { wide = false, onClose } = {}) {
  const root = $('#modal');
  root.innerHTML = `<div class="modal-card ${wide ? 'wide' : ''}"><button class="close" title="Close (Esc)">✕</button>${html}</div>`;
  root.classList.add('open');
  const close = () => { root.classList.remove('open'); root.innerHTML = ''; onClose && onClose(); };
  $('.close', root).addEventListener('click', close);
  root._close = close;
  return root.firstElementChild;
}
export function closeModal() { const root = $('#modal'); if (root._close && root.classList.contains('open')) root._close(); }
export function modalOpen() { return $('#modal').classList.contains('open'); }

export function toast(msg, kind = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.innerHTML = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3200);
}

export function stallCount(save) { return HOUSES[save.house.tier].stalls + (save.house.addons.stall || 0); }
const ownedCount = (save) => Object.keys(save.cars).length;

// ================= Profile picker =================
const AVATARS = ['🚗', '🏎️', '🚙', '🛻', '🚓', '🚕', '🦖', '🦈', '🐯', '🚀', '⚡', '👾'];
const PCOLORS = ['#3b82f6', '#ef4444', '#f59e0b', '#22c55e', '#a855f7', '#ec4899', '#14b8a6', '#64748b'];

export function showFamilyGate(onCode, onOffline, error) {
  const el = $('#start');
  el.innerHTML = `
    <div class="start-card">
      <h1>Math <span>Town</span></h1>
      <p class="tag">Solve equations. Earn coins. Build your town.</p>
      <label class="field">Family code
        <input id="fam" placeholder="TOWN-XXXX-XXXX" autocomplete="off" spellcheck="false" />
      </label>
      ${error ? `<p class="err">${esc(error)}</p>` : ''}
      <button class="btn big" id="famGo">Let's go</button>
      <button class="link" id="offline">Play on this computer only</button>
    </div>`;
  el.classList.add('open');
  const go = () => onCode($('#fam').value.trim().toUpperCase());
  $('#famGo').onclick = go;
  $('#fam').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  $('#offline').onclick = onOffline;
  $('#fam').focus();
}

export function showProfilePicker(profiles, { onPick, onCreate, onChangeFamily, online }) {
  const el = $('#start');
  el.innerHTML = `
    <div class="start-card">
      <h1>Math <span>Town</span></h1>
      <p class="tag">Who's playing?</p>
      <div class="profiles">
        ${profiles.map((p) => `
          <button class="profile" data-id="${p.id}" style="--pc:${p.color}">
            <span class="av">${esc(p.avatar)}</span>
            <span class="nm">${esc(p.name)}</span>
            <span class="pc">${coins(p.coins || 0)}</span>
          </button>`).join('')}
        <button class="profile add" id="addP"><span class="av">＋</span><span class="nm">New player</span></button>
      </div>
      <p class="sub">${online ? '☁️ Saving to the cloud' : '💾 Saving on this computer'} · <button class="link inline" id="chFam">${online ? 'Change family code' : 'Use a family code'}</button></p>
    </div>`;
  el.classList.add('open');
  el.querySelectorAll('.profile[data-id]').forEach((b) => b.onclick = () => onPick(profiles.find((p) => String(p.id) === b.dataset.id)));
  $('#chFam').onclick = onChangeFamily;
  $('#addP').onclick = () => {
    let avatar = AVATARS[0], color = PCOLORS[0];
    el.innerHTML = `
      <div class="start-card">
        <h1>New <span>player</span></h1>
        <label class="field">Name <input id="pname" maxlength="16" autocomplete="off" /></label>
        <div class="pick-row" id="avs">${AVATARS.map((a, i) => `<button class="av-pick ${i ? '' : 'sel'}" data-v="${a}">${a}</button>`).join('')}</div>
        <div class="pick-row" id="pcs">${PCOLORS.map((c, i) => `<button class="swatch ${i ? '' : 'sel'}" data-v="${c}" style="background:${c}"></button>`).join('')}</div>
        <p class="err" id="perr"></p>
        <button class="btn big" id="pmake">Start playing</button>
        <button class="link" id="pback">Back</button>
      </div>`;
    el.querySelectorAll('#avs button').forEach((b) => b.onclick = () => { el.querySelectorAll('#avs button').forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); avatar = b.dataset.v; });
    el.querySelectorAll('#pcs button').forEach((b) => b.onclick = () => { el.querySelectorAll('#pcs button').forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); color = b.dataset.v; });
    $('#pback').onclick = () => showProfilePicker(profiles, { onPick, onCreate, onChangeFamily, online });
    const make = async () => {
      const name = $('#pname').value.trim();
      if (!name) { $('#perr').textContent = 'Type a name first.'; return; }
      $('#pmake').disabled = true;
      try { await onCreate(name, avatar, color); } catch (e) { $('#perr').textContent = e.message; $('#pmake').disabled = false; }
    };
    $('#pmake').onclick = make;
    $('#pname').addEventListener('keydown', (e) => { if (e.key === 'Enter') make(); });
    $('#pname').focus();
  };
}

// ================= Math station =================
export function openMathStation(game, station) {
  const save = game.save;
  const math = save.math;
  let problem, usedHint, answered, scale;

  const card = openModal(`<div id="ms"></div>`, { wide: true, onClose: () => game.persist() });
  const box = $('#ms', card);

  const header = () => `
    <div class="ms-head" style="--sc:${station.color}">
      <div><span class="ms-icon">${station.icon}</span> <b>${esc(station.name)}</b></div>
      <div class="ms-meta" id="msMeta">${metaHTML()}</div>
    </div>`;
  const metaHTML = () => `Equation level <b>${math.eqLevel}</b>: ${EQ_LEVELS[math.eqLevel].name}
        · Streak <b>${math.streak}</b>🔥 · Wallet ${coins(save.coins)}`;
  const refreshMeta = () => { const m = $('#msMeta', box); if (m) m.innerHTML = metaHTML(); };

  const basePay = () => problem.skill === 'eq' ? PAYOUT.equationBase + PAYOUT.equationPerLevel * problem.level : PAYOUT.otherSkill;

  function inputHTML() {
    switch (problem.answerType) {
      case 'choice': return `<div class="choices">${problem.choices.map((c) => `<button class="btn choice" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>`;
      case 'remainder': return `<div class="ans-row"><input class="ans" id="ansQ" inputmode="numeric" placeholder="?" /><span class="rlabel">R</span><input class="ans small" id="ansR" inputmode="numeric" placeholder="?" /><button class="btn" id="submit">Check answer</button></div>`;
      case 'money': return `<div class="ans-row"><span class="rlabel">$</span><input class="ans" id="ans" inputmode="decimal" placeholder="0.00" /><button class="btn" id="submit">Check answer</button></div>`;
      default: return `<div class="ans-row">${problem.skill === 'eq' ? '<span class="rlabel">x =</span>' : ''}<input class="ans" id="ans" inputmode="numeric" placeholder="?" /><button class="btn" id="submit">Check answer</button></div>`;
    }
  }

  function showProblem() {
    problem = nextProblem(math, station.eqShare);
    game.currentProblem = problem;
    usedHint = false; answered = false;
    const isEq = problem.skill === 'eq';
    const pay = basePay();
    box.innerHTML = `${header()}
      <div class="ms-body">
        <div class="skill-tag">${isEq ? `Equation · Level ${problem.level}` : SKILLS[problem.skill].name} · worth ${coins(pay)}${isEq ? ` + ${PAYOUT.checkBonus} for checking` : ''}</div>
        ${isEq ? `<div class="eq-text">${esc(problem.text)}</div>` : `<div class="prompt">${esc(problem.prompt)}</div>`}
        <div id="scaleBox"></div>
        ${isEq && !problem.picture ? `<button class="link" id="hintBtn">🔍 Show it on the scale (half coins)</button>` : ''}
        ${inputHTML()}
        <div id="feedback"></div>
      </div>`;
    if (isEq && problem.picture) mountScale();
    const hintBtn = $('#hintBtn', box);
    if (hintBtn) hintBtn.onclick = () => { usedHint = true; math.misses.hint++; hintBtn.remove(); mountScale(); };
    wireAnswer();
    const first = $('input.ans', box); if (first) first.focus();
  }

  function mountScale() {
    const sb = $('#scaleBox', box);
    sb.classList.add('on');
    scale = new EquationScale(sb, problem.simple);
  }

  function wireAnswer() {
    const submit = $('#submit', box);
    const read = () => problem.answerType === 'remainder'
      ? { q: $('#ansQ', box).value, r: $('#ansR', box).value || '0' }
      : $('#ans', box).value;
    if (submit) submit.onclick = () => grade(read());
    box.querySelectorAll('input.ans').forEach((inp) => inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); grade(read()); } }));
    box.querySelectorAll('.choice').forEach((b) => b.onclick = () => grade(b.dataset.v));
  }

  function grade(value) {
    if (answered) return;
    if (value === '' || (typeof value === 'object' && value.q === '')) return;
    answered = true;
    const ok = checkAnswer(problem, value);
    const { leveledUp } = recordResult(math, problem, ok);
    save.stats.questions++;
    math.log.push({ t: Date.now(), s: problem.skill, l: problem.level || 0, ok });
    if (math.log.length > 120) math.log.shift();
    box.querySelectorAll('input, .choice, #submit, #hintBtn').forEach((n) => n.disabled = true);
    const fb = $('#feedback', box);
    if (ok) {
      save.stats.correct++;
      math.streak++; math.bestStreak = Math.max(math.bestStreak, math.streak);
      let pay = Math.round(basePay() * (usedHint ? PAYOUT.hintPenalty : 1));
      let extra = '';
      if (math.streak % PAYOUT.streakEvery === 0) { pay += PAYOUT.streakBonus; extra = ` <span class="streak">+${PAYOUT.streakBonus} streak bonus!</span>`; }
      game.addCoins(pay);
      game.sfx('win');
      fb.innerHTML = `<div class="good">✅ Correct! +${coins(pay)}${extra}</div>`;
      if (leveledUp) {
        fb.innerHTML += `<div class="levelup">🎉 Level up! You reached equation level ${math.eqLevel}: ${EQ_LEVELS[math.eqLevel].name}</div>`;
        toast(`🎉 Equation level ${math.eqLevel} unlocked!`, 'gold');
      }
      if (problem.skill === 'eq') showCheck(fb); else showNext(fb);
    } else {
      math.streak = 0; math.misses.answer++;
      game.sfx('lose');
      fb.innerHTML = `<div class="bad">Not quite. The answer is <b>${esc(answerText(problem))}</b>.</div>
        <ol class="explain">${problem.explain.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`;
      showNext(fb);
    }
    refreshMeta();
    game.persist();
  }

  function showCheck(fb) {
    const div = document.createElement('div');
    div.className = 'check';
    div.innerHTML = `<p><b>Check it!</b> Put x = ${problem.x} back into <span class="mono">${esc(problem.text)}</span>. What does each side equal?</p>
      <div class="ans-row"><input class="ans" id="chk" inputmode="numeric" placeholder="?" /><button class="btn" id="chkGo">Check</button><button class="link" id="chkSkip">Skip</button></div>`;
    fb.appendChild(div);
    const inp = $('#chk', div); inp.focus();
    const done = () => { div.querySelectorAll('input,button').forEach((n) => n.disabled = true); showNext(fb); };
    const go = () => {
      if (inp.value.trim() === '') return;
      if (Number(inp.value) === problem.checkValue) {
        save.stats.checks++;
        game.addCoins(PAYOUT.checkBonus);
        div.insertAdjacentHTML('beforeend', `<div class="good">✅ ${problem.checkValue} = ${problem.checkValue}. Checked! +${coins(PAYOUT.checkBonus)}</div>`);
      } else {
        math.misses.check++;
        div.insertAdjacentHTML('beforeend', `<div class="bad">Each side equals <b>${problem.checkValue}</b> when x = ${problem.x}.</div>`);
      }
      refreshMeta();
      game.persist();
      done();
    };
    $('#chkGo', div).onclick = go;
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    $('#chkSkip', div).onclick = done;
  }

  function showNext(fb) {
    const row = document.createElement('div');
    row.className = 'next-row';
    row.innerHTML = `<button class="btn big" id="nextP">Next problem ➜</button><button class="btn ghost" id="leave">Back to driving</button>`;
    fb.appendChild(row);
    $('#nextP', row).onclick = showProblem;
    $('#leave', row).onclick = closeModal;
    setTimeout(() => $('#nextP', row)?.focus(), 30);
  }

  showProblem();
}

// ================= Dealership =================
const statBar = (label, v) => `<div class="stat"><span>${label}</span><div class="bar"><i style="width:${v * 10}%"></i></div></div>`;

export function openDealer(game) {
  const card = openModal(`<div id="dl"></div>`, { wide: true, onClose: () => game.persist() });
  const box = $('#dl', card);
  let tab = 'cars';
  const render = () => {
    const save = game.save;
    const stalls = stallCount(save);
    const owned = ownedCount(save);
    const lvl = save.math.eqLevel;
    const active = save.activeCar;
    const ac = save.cars[active];
    box.innerHTML = `
      <div class="ms-head" style="--sc:#c62828"><div><span class="ms-icon">🚗</span> <b>Car Dealership</b></div>
        <div class="ms-meta">Wallet ${coins(save.coins)} · Garage ${owned}/${stalls} stalls · Equation level ${lvl}</div></div>
      <div class="tabs"><button class="${tab === 'cars' ? 'on' : ''}" data-t="cars">Cars</button><button class="${tab === 'tune' ? 'on' : ''}" data-t="tune">Upgrade my ${esc(CARS[active].name)}</button></div>
      <div class="dl-body">${tab === 'cars' ? carsHTML() : tuneHTML()}</div>`;
    box.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => { tab = b.dataset.t; render(); });

    function carsHTML() {
      return `<div class="car-grid">${CAR_ORDER.map((k) => {
        const c = CARS[k];
        const own = !!save.cars[k];
        let action;
        if (own && k === active) action = `<span class="pill on">Driving</span>`;
        else if (own) action = `<button class="btn" data-drive="${k}">Drive it</button>${k !== 'compact' ? `<button class="link" data-sell="${k}">Sell for ${Math.round(c.price * SELL_BACK)}</button>` : ''}`;
        else if (lvl < c.unlockLevel) action = `<span class="pill lock">🔒 Equation level ${c.unlockLevel}</span>`;
        else if (owned >= stalls) action = `<span class="pill lock">Garage full: upgrade your house</span>`;
        else action = `<button class="btn" data-buy="${k}" ${save.coins < c.price ? 'disabled' : ''}>Buy ${coins(c.price)}</button>`;
        return `<div class="car-card ${own ? 'own' : ''}" style="--cc:${c.color}">
          <div class="car-swatch"></div>
          <h3>${esc(c.name)}</h3><p class="str">${esc(c.strength)}</p>
          ${statBar('Speed', c.stats.speed)}${statBar('Acceleration', c.stats.accel)}${statBar('Handling', c.stats.handling)}${statBar('Off-road', c.stats.offroad)}
          <div class="car-act">${action}</div></div>`;
      }).join('')}</div>`;
    }
    function tuneHTML() {
      return `<div class="tune">${UPGRADE_ORDER.map((u) => {
        const U = UPGRADES[u]; const st = ac[u] || 0;
        let action;
        if (st >= 3) action = `<span class="pill on">Maxed out</span>`;
        else if (lvl < U.levels[st]) action = `<span class="pill lock">🔒 Equation level ${U.levels[st]}</span>`;
        else action = `<button class="btn" data-up="${u}" ${save.coins < U.costs[st] ? 'disabled' : ''}>Stage ${st + 1}: ${coins(U.costs[st])}</button>`;
        return `<div class="up-row"><div><b>${U.name}</b><p>${U.desc}</p></div>
          <div class="pips">${[0, 1, 2].map((i) => `<i class="${i < st ? 'on' : ''}"></i>`).join('')}</div><div>${action}</div></div>`;
      }).join('')}
        <div class="up-row"><div><b>Paint</b><p>Free for cars you own</p></div><div class="pick-row">${PAINTS.map((c) => `<button class="swatch ${((ac.paint || CARS[active].color) === c) ? 'sel' : ''}" data-paint="${c}" style="background:${c}"></button>`).join('')}</div></div>
      </div>`;
    }

    box.querySelectorAll('[data-buy]').forEach((b) => b.onclick = () => {
      const k = b.dataset.buy; const price = CARS[k].price;
      if (save.coins < price) return;
      game.spend(price);
      save.cars[k] = { engine: 0, tires: 0, nitro: 0, paint: null };
      save.activeCar = k;
      game.refreshCar(); game.refreshHouse();
      toast(`🎉 You bought the ${CARS[k].name}!`, 'gold'); game.sfx('buy');
      render();
    });
    box.querySelectorAll('[data-drive]').forEach((b) => b.onclick = () => { save.activeCar = b.dataset.drive; game.refreshCar(); game.refreshHouse(); render(); });
    box.querySelectorAll('[data-sell]').forEach((b) => b.onclick = () => {
      const k = b.dataset.sell;
      if (!confirm(`Sell the ${CARS[k].name} for ${Math.round(CARS[k].price * SELL_BACK)} coins? Its upgrades are lost.`)) return;
      delete save.cars[k];
      game.addCoins(Math.round(CARS[k].price * SELL_BACK), true);
      game.refreshHouse(); render();
    });
    box.querySelectorAll('[data-up]').forEach((b) => b.onclick = () => {
      const u = b.dataset.up; const st = ac[u] || 0; const cost = UPGRADES[u].costs[st];
      if (save.coins < cost) return;
      game.spend(cost);
      ac[u] = st + 1;
      game.refreshCar(true);
      toast(`🔧 ${UPGRADES[u].name} stage ${st + 1} installed!`, 'gold'); game.sfx('buy');
      render();
    });
    box.querySelectorAll('[data-paint]').forEach((b) => b.onclick = () => { ac.paint = b.dataset.paint; game.refreshCar(true); render(); });
  };
  render();
}

// ================= Home =================
export function openHome(game) {
  const card = openModal(`<div id="hm"></div>`, { wide: true, onClose: () => game.persist() });
  const box = $('#hm', card);
  const render = () => {
    const save = game.save; const h = save.house; const lvl = save.math.eqLevel;
    const cur = HOUSES[h.tier]; const next = HOUSES[h.tier + 1];
    let upgrade;
    if (!next) upgrade = `<span class="pill on">You have the biggest house in town!</span>`;
    else if (lvl < next.level) upgrade = `<span class="pill lock">🔒 ${next.name} needs equation level ${next.level}</span>`;
    else upgrade = `<button class="btn big" id="upHouse" ${save.coins < next.price ? 'disabled' : ''}>Upgrade to ${next.name}: ${coins(next.price)}</button>`;
    box.innerHTML = `
      <div class="ms-head" style="--sc:#f9a825"><div><span class="ms-icon">🏠</span> <b>Home</b></div>
        <div class="ms-meta">Wallet ${coins(save.coins)} · ${cur.name} · Garage ${ownedCount(save)}/${stallCount(save)}</div></div>
      <div class="home-grid">
        <section><h3>Your house: ${cur.name}</h3>
          <div class="tiers">${HOUSES.map((x, i) => `<span class="tier ${i <= h.tier ? 'on' : ''}">${x.name}<small>${x.stalls} stall${x.stalls > 1 ? 's' : ''}</small></span>`).join('<span class="arr">›</span>')}</div>
          ${upgrade}
          <h4>House color</h4>
          <div class="pick-row">${HOUSE_COLORS.map((c) => `<button class="swatch ${h.color === c ? 'sel' : ''}" data-hc="${c}" style="background:${c}"></button>`).join('')}</div>
        </section>
        <section><h3>Add-ons</h3>
          ${Object.entries(ADDONS).map(([k, A]) => {
            const have = h.addons[k] || 0;
            let act;
            if (have >= A.max) act = `<span class="pill on">${A.max > 1 ? `${have}/${A.max}` : 'Built'}</span>`;
            else if (h.tier < A.minTier) act = `<span class="pill lock">Needs a ${HOUSES[A.minTier].name}</span>`;
            else act = `<button class="btn" data-add="${k}" ${save.coins < A.price ? 'disabled' : ''}>${coins(A.price)}</button>`;
            return `<div class="up-row"><div><b>${A.name}</b>${A.max > 1 ? ` <small>(${have}/${A.max})</small>` : ''}<p>${A.desc}</p></div><div>${act}</div></div>`;
          }).join('')}
          <h3>Garage</h3>
          <div class="garage">${Object.keys(save.cars).map((k) => `<button class="gcar ${k === save.activeCar ? 'on' : ''}" data-g="${k}" style="--cc:${save.cars[k].paint || CARS[k].color}"><i></i>${esc(CARS[k].name)}${k === save.activeCar ? ' · driving' : ''}</button>`).join('')}</div>
        </section>
      </div>
      <div class="next-row"><button class="btn ghost" id="statsBtn">📊 Grown-up stats</button></div>`;
    const up = $('#upHouse', box);
    if (up) up.onclick = () => {
      if (save.coins < next.price) return;
      game.spend(next.price); h.tier++;
      game.refreshHouse(); toast(`🏡 Welcome to your new ${next.name}!`, 'gold'); game.sfx('buy'); render();
    };
    box.querySelectorAll('[data-hc]').forEach((b) => b.onclick = () => { h.color = b.dataset.hc; game.refreshHouse(); render(); });
    box.querySelectorAll('[data-add]').forEach((b) => b.onclick = () => {
      const k = b.dataset.add; const A = ADDONS[k];
      if (save.coins < A.price) return;
      game.spend(A.price); h.addons[k] = (h.addons[k] || 0) + 1;
      game.refreshHouse(); toast(`✨ ${A.name} added!`, 'gold'); game.sfx('buy'); render();
    });
    box.querySelectorAll('[data-g]').forEach((b) => b.onclick = () => { save.activeCar = b.dataset.g; game.refreshCar(); game.refreshHouse(); render(); });
    $('#statsBtn', box).onclick = () => openStats(game);
  };
  render();
}

// ================= Parent stats =================
export function openStats(game) {
  const save = game.save; const math = save.math; const s = save.stats;
  const pct = (a, b) => b ? Math.round((a / b) * 100) + '%' : '—';
  const rows = [];
  for (let l = 1; l <= MAX_EQ_LEVEL; l++) {
    const st = math.skills['eq' + l];
    rows.push({ name: `Equations L${l}: ${EQ_LEVELS[l].name}`, st, locked: l > math.eqLevel });
  }
  for (const k of OTHER_SKILLS) rows.push({ name: SKILLS[k].name, st: math.skills[k] });
  const misses = math.misses;
  const missTop = Object.entries({ 'Wrong answer': misses.answer, 'Check step wrong': misses.check, 'Needed the scale hint': misses.hint })
    .sort((a, b) => b[1] - a[1])[0];
  const mins = Math.round((s.playSeconds || 0) / 60);
  openModal(`
    <div class="ms-head" style="--sc:#455a64"><div><span class="ms-icon">📊</span> <b>Grown-up stats: ${esc(game.profile.name)}</b></div>
      <div class="ms-meta">${mins} min played · ${s.questions} questions · ${pct(s.correct, s.questions)} correct · ${s.checks} checks done</div></div>
    <div class="stats-body">
      <div class="kpis">
        <div><b>${math.eqLevel}</b><span>Equation level</span></div>
        <div><b>${math.bestStreak}</b><span>Best streak</span></div>
        <div><b>${(save.totalEarned || 0).toLocaleString()}</b><span>Coins earned</span></div>
        <div><b>${missTop && missTop[1] ? missTop[0] : '—'}</b><span>Most common slip</span></div>
      </div>
      <table class="stats"><thead><tr><th>Skill</th><th>Last 10</th><th>All time</th><th>Tries</th></tr></thead><tbody>
        ${rows.map((r) => {
          const st = r.st;
          const recent = st && st.recent.length ? pct(st.recent.filter(Boolean).length, st.recent.length) : '—';
          return `<tr class="${r.locked ? 'locked' : ''}"><td>${esc(r.name)}${r.locked ? ' 🔒' : ''}</td><td>${recent}</td><td>${st ? pct(st.correct, st.attempts) : '—'}</td><td>${st ? st.attempts : 0}</td></tr>`;
        }).join('')}
      </tbody></table>
      <p class="note">A new equation level unlocks after 8 of the last 10 at the current level are right. Skills with lower accuracy come up more often at the Quiz Kiosks.</p>
    </div>`, { wide: true });
}

export function openHelp() {
  openModal(`
    <div class="ms-head" style="--sc:#5c6bc0"><div><span class="ms-icon">🎮</span> <b>How to play</b></div></div>
    <div class="help">
      <div class="keys">
        <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows</div><span>Drive</span>
        <div><kbd>Space</kbd></div><span>Handbrake (drift!)</span>
        <div><kbd>Shift</kbd></div><span>Nitro boost (after a Nitro upgrade)</span>
        <div><kbd>E</kbd> or <kbd>Enter</kbd></div><span>Go inside when you're on a glowing circle</span>
        <div><kbd>C</kbd></div><span>Change camera</span>
        <div><kbd>M</kbd></div><span>Sound on/off</span>
        <div><kbd>Esc</kbd></div><span>Menu</span>
      </div>
      <ul>
        <li>🏦 <b>Math Bank</b>: mostly equations. They pay the most!</li>
        <li>❓ <b>Quiz Kiosks</b>: word problems, multiplication, fractions and more.</li>
        <li>🚗 <b>Dealership</b>: buy cars and upgrade your engine, tires and nitro.</li>
        <li>🏠 <b>Home</b>: upgrade your house to get more garage stalls.</li>
        <li>● Grab gold coins on the roads, and follow the map in the corner.</li>
      </ul>
    </div>`, { wide: true });
}
