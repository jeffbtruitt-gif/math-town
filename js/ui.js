// All the overlay screens: profile picker, math stations, dealership, home, parent stats.
import { BOATS, BOAT_ORDER } from './boat.js';
import { tagActivity } from './activity.js';
import { openRocketMath } from './rocketmath.js';
import { CARS, CAR_ORDER, UPGRADES, UPGRADE_ORDER, PAINTS, HOUSES, ADDONS, HOUSE_COLORS, PAYOUT, SELL_BACK, REPAIR } from './data.js';
import { nextProblem, checkAnswer, recordResult, answerText, EQ_LEVELS, SKILLS, OTHER_SKILLS, MAX_EQ_LEVEL, G1_LEVELS, G1_SKILLS, MAX_G1_LEVEL, playerLevel, levelLabel } from './math/generator.js';
import { EquationScale } from './math/scale.js';
import { canPaint } from './models.js';
import { BAIT, rollFish } from './fishing.js';

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const coins = (n) => `<span class="coin-ico">●</span>${n.toLocaleString()}`;

// Choice buttons. Short answers (<, =, >) are small squares; longer answers get a wide button that wraps;
// coin answers are drawn as little coins with the words underneath, like the class worksheets.
const COIN_ORDER = ['b', 'q', 'd', 'n', 'p'];
function choicesHTML(problem) {
  const long = problem.choices.some((c) => String(c).length > 3);
  return `<div class="choices${long ? ' wide' : ''}${problem.choiceCoins ? ' coins' : ''}">${problem.choices.map((c) => {
    const cc = problem.choiceCoins && problem.choiceCoins[c];
    const pic = cc ? `<span class="coinrow mini">${COIN_ORDER.flatMap((k) => Array(cc[k] || 0).fill(k)).map((k) => `<span class="mcoin ${k}"><b>${COIN_FACE[k][0]}</b></span>`).join('')}</span>` : '';
    return `<button class="btn choice" data-v="${esc(c)}">${pic}<span class="ctext">${esc(c)}</span></button>`;
  }).join('')}</div>`;
}
// A Tens | Ones chart for the tens-and-ones fill-ins; the box marks the part the question asks for.
function placeValueHTML({ n, hide }) {
  const t = Math.floor(n / 10), o = n % 10, box = '<span class="pv-box">☐</span>';
  return `<div class="pv"><table><tr><th>Tens</th><th>Ones</th></tr><tr><td>${hide === 'tens' ? box : t}</td><td>${hide === 'ones' ? box : o}</td></tr></table>
    <div class="pv-note">${hide === 'make' ? `${t} tens and ${o} ones make the number ${box}` : `The <b>tens</b> digit is on the left, the <b>ones</b> digit is on the right.`}</div></div>`;
}
// A round clock face with numbers and two hands (hour and half-hour questions).
function clockHTML({ h, m }) {
  const R = 90, nums = Array.from({ length: 12 }, (_, i) => { const a = (i + 1) / 12 * Math.PI * 2; return `<text x="${(Math.sin(a) * 70).toFixed(1)}" y="${(-Math.cos(a) * 70 + 8).toFixed(1)}">${i + 1}</text>`; }).join('');
  const ticks = Array.from({ length: 60 }, (_, i) => { const a = i / 60 * Math.PI * 2, r1 = i % 5 ? 84 : 80; return `<line x1="${(Math.sin(a) * r1).toFixed(1)}" y1="${(-Math.cos(a) * r1).toFixed(1)}" x2="${(Math.sin(a) * 87).toFixed(1)}" y2="${(-Math.cos(a) * 87).toFixed(1)}" stroke="#455a64" stroke-width="${i % 5 ? 1.5 : 3}"/>`; }).join('');
  const ha = ((h % 12) + m / 60) / 12 * 360, ma = m / 60 * 360;
  return `<div class="clockface"><svg viewBox="-100 -100 200 200" width="210" height="210" aria-label="clock">
    <circle r="${R + 6}" fill="#1565c0"/><circle r="${R}" fill="#fffdf5"/>${ticks}<g class="cnum">${nums}</g>
    <line x1="0" y1="10" x2="0" y2="-45" stroke="#263238" stroke-width="8" stroke-linecap="round" transform="rotate(${ha})"/>
    <line x1="0" y1="12" x2="0" y2="-72" stroke="#e53935" stroke-width="4.5" stroke-linecap="round" transform="rotate(${ma})"/>
    <circle r="6" fill="#263238"/></svg></div>`;
}
// Base-ten blocks: a rod of 10 cubes for each ten, single cubes for the ones.
function blocksHTML(groups) {
  const one = (n) => { const t = Math.floor(n / 10), o = n % 10;
    return `<div class="b10">${Array.from({ length: t }, () => `<div class="rod">${'<i></i>'.repeat(10)}</div>`).join('')}<div class="ones">${'<i></i>'.repeat(o)}</div></div>`; };
  return `<div class="blocks${groups.length > 1 ? ' two' : ''}">${groups.map((g) => `<div class="bgroup">${g.label ? `<b class="blabel">${g.label}</b>` : ''}${one(g.n)}</div>`).join('')}</div>`;
}
// Measuring pictures: each object is a bar that starts at the same line; cubes underneath when we count them.
function measureHTML(problem) {
  const unit = 30;
  return `<div class="mbars">${problem.bars.map((b) => `<div class="mbar-row"><span class="mbar-name">${b.emoji} ${b.name}</span>
    <div class="mbar-wrap"><div class="mbar" style="width:${b.n * unit}px;background:${b.color}"><span>${b.emoji}</span></div>
    ${b.cubes ? `<div class="mcubes">${'<i></i>'.repeat(b.n)}</div>` : ''}</div></div>`).join('')}</div>`;
}
// Coins drawn to scale-ish (a dime is the smallest!) for the 1st-grade money questions
const COIN_FACE = { b: ['$1', 'bill'], q: ['25¢', 'quarter'], d: ['10¢', 'dime'], n: ['5¢', 'nickel'], p: ['1¢', 'penny'] };
export function coinRowHTML(problem) {
  if (problem.bars) return measureHTML(problem);
  if (problem.placeValue) return placeValueHTML(problem.placeValue);
  if (problem.clock) return clockHTML(problem.clock);
  if (problem.blocks) return blocksHTML(problem.blocks);
  if (!problem.coins) return '';
  return `<div class="coinrow">${problem.coins.map((k) => `<span class="mcoin ${k}" title="${COIN_FACE[k][1]}"><b>${COIN_FACE[k][0]}</b><i>${COIN_FACE[k][1]}</i></span>`).join('')}</div>`;
}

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

// Parking spots shown beside the house (display only: you can own any number of cars).
export function stallCount(save) { return Math.min(6, Math.max(HOUSES[save.house.tier].stalls + (save.house.addons.stall || 0), Object.keys(save.cars).length - 1)); }
const ownedCount = (save) => Object.keys(save.cars).length;

// ================= Profile picker =================
const AVATARS = ['🚗', '🏎️', '🚙', '🛻', '🚓', '🚕', '🦖', '🦈', '🐯', '🚀', '⚡', '👾'];
const PCOLORS = ['#3b82f6', '#ef4444', '#f59e0b', '#22c55e', '#a855f7', '#ec4899', '#14b8a6', '#64748b'];

export const familyLink = (code) => `${location.origin}${location.pathname}?family=${encodeURIComponent(code)}`;

export function showFamilyGate(onCode, onOffline, error, onCreate) {
  const el = $('#start');
  el.innerHTML = `
    <div class="start-card gate">
      <h1>Math <span>Town</span></h1>
      <p class="tag">Solve math. Earn coins. Build your town.</p>
      <div class="gate-grid">
        <div class="gate-box">
          <h3>🔑 I have a family code</h3>
          <label class="field">Type your family code
            <input id="fam" placeholder="ABCD-EFGH-JKLM" autocomplete="off" spellcheck="false" />
          </label>
          ${error ? `<p class="err">${esc(error)}</p>` : ''}
          <button class="btn big" id="famGo">Let's go</button>
        </div>
        <div class="gate-box new">
          <h3>✨ New here?</h3>
          <p>No family code yet? Make one in one click. It's free, and it keeps your town saved.</p>
          <button class="btn big alt" id="famNew">Make a family code</button>
          <p class="small">One code per family: brothers and sisters can all play under the same code.</p>
        </div>
      </div>
    </div>`;
  el.classList.add('open');
  const go = () => onCode($('#fam').value.trim().toUpperCase());
  $('#famGo').onclick = go;
  $('#fam').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  $('#famNew').onclick = async () => {
    const b = $('#famNew'); b.disabled = true; b.textContent = 'Making your code…';
    try { await onCreate(); } catch (e) { b.disabled = false; b.textContent = 'Make a family code'; showFamilyGate(onCode, onOffline, 'Could not make a code just now (' + e.message + '). Please try again.', onCreate); }
  };
  $('#fam').focus();
}

// Shown once, right after a new family code is made: save the link so you never type the code again.
export function showNewFamily(code, onContinue) {
  const el = $('#start'), link = familyLink(code);
  history.replaceState(null, '', link); // so bookmarking this page saves the code too
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  el.innerHTML = `
    <div class="start-card gate">
      <h1>🎉 You're all set!</h1>
      <p class="tag">This is your family code:</p>
      <div class="famcode">${esc(code)}</div>
      <p class="saved-note">💾 <b>This code is how your progress is saved.</b> Your coins, cars, house and town are stored under it, so you can keep playing on any computer or tablet. Without it you'd have to start over.</p>
      <div class="save-link">
        <h3>⭐ Save this link now!</h3>
        <p>It has your code built in, so it takes you straight into your town next time. No typing the code.</p>
        <div class="linkrow"><input id="famLink" readonly value="${esc(link)}" /><button class="btn" id="copyLink">📋 Copy link</button></div>
        <ul>
          <li><b>Bookmark this page now:</b> press <kbd>${mac ? '⌘ Cmd' : 'Ctrl'}</kbd> + <kbd>D</kbd> (on a tablet, tap Share → Add Bookmark).</li>
          <li>Or copy the link and email it to yourself or a grown-up.</li>
          <li>Write the code down too: ${esc(code)}</li>
        </ul>
      </div>
      <button class="btn big" id="famCont">I saved it, let's play! →</button>
    </div>`;
  el.classList.add('open');
  $('#famLink').onclick = (e) => e.target.select();
  $('#copyLink').onclick = async () => {
    try { await navigator.clipboard.writeText(link); } catch { $('#famLink').select(); document.execCommand && document.execCommand('copy'); }
    $('#copyLink').textContent = '✅ Copied!';
  };
  $('#famCont').onclick = onContinue;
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
      <p class="sub">${online ? '☁️ Saving to the cloud' : '💾 Saving on this computer'} · <button class="link inline" id="chFam">${online ? 'Change family code' : 'Use a family code'}</button>${online ? ` · <button class="link inline" id="cpFam">🔗 Copy our family link</button>` : ''} · Version: Dec 16 · build 158</p>
    </div>`;
  el.classList.add('open');
  el.querySelectorAll('.profile[data-id]').forEach((b) => b.onclick = () => onPick(profiles.find((p) => String(p.id) === b.dataset.id)));
  $('#chFam').onclick = onChangeFamily;
  const cp = $('#cpFam'); if (cp) cp.onclick = async () => { const l = familyLink(localStorage.getItem('mathtown.family') || ''); try { await navigator.clipboard.writeText(l); cp.textContent = '✅ Link copied: bookmark or email it'; } catch { prompt('Your family link:', l); } };
  $('#addP').onclick = () => {
    let avatar = AVATARS[0], color = PCOLORS[0], grade = 3;
    el.innerHTML = `
      <div class="start-card">
        <h1>New <span>player</span></h1>
        <label class="field">Name <input id="pname" maxlength="16" autocomplete="off" /></label>
        <div class="pick-row" id="avs">${AVATARS.map((a, i) => `<button class="av-pick ${i ? '' : 'sel'}" data-v="${a}">${a}</button>`).join('')}</div>
        <div class="pick-row" id="pcs">${PCOLORS.map((c, i) => `<button class="swatch ${i ? '' : 'sel'}" data-v="${c}" style="background:${c}"></button>`).join('')}</div>
        <div class="grade-pick"><span>Math level</span><div class="pick-row" id="grs"><button class="btn ghost" data-v="1">1st grade</button><button class="btn ghost sel" data-v="3">3rd grade</button></div></div>
        <p class="err" id="perr"></p>
        <button class="btn big" id="pmake">Start playing</button>
        <button class="link" id="pback">Back</button>
      </div>`;
    el.querySelectorAll('#avs button').forEach((b) => b.onclick = () => { el.querySelectorAll('#avs button').forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); avatar = b.dataset.v; });
    el.querySelectorAll('#grs button').forEach((b) => b.onclick = () => { el.querySelectorAll('#grs button').forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); grade = Number(b.dataset.v); });
    el.querySelectorAll('#pcs button').forEach((b) => b.onclick = () => { el.querySelectorAll('#pcs button').forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); color = b.dataset.v; });
    $('#pback').onclick = () => showProfilePicker(profiles, { onPick, onCreate, onChangeFamily, online });
    const make = async () => {
      const name = $('#pname').value.trim();
      if (!name) { $('#perr').textContent = 'Type a name first.'; return; }
      $('#pmake').disabled = true;
      try { await onCreate(name, avatar, color, grade); } catch (e) { $('#perr').textContent = e.message; $('#pmake').disabled = false; }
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
  tagActivity(card, 'math');
  const box = $('#ms', card);

  const header = () => `
    <div class="ms-head" style="--sc:${station.color}">
      <div><span class="ms-icon">${station.icon}</span> <b>${esc(station.name)}</b></div>
      <div class="ms-meta" id="msMeta">${metaHTML()}</div>
      <button class="btn rm-open" id="rmOpen" title="One-minute math fact sprint">🚀 Rocket Math</button>
    </div>`;
  const metaHTML = () => `${levelLabel(math)}
        · Streak <b>${math.streak}</b>🔥 · Wallet ${coins(save.coins)}`;
  const refreshMeta = () => { const m = $('#msMeta', box); if (m) m.innerHTML = metaHTML(); };

  const basePay = () => (problem.skill === 'eq' ? PAYOUT.equationBase + PAYOUT.equationPerLevel * problem.level : PAYOUT.otherSkill) * (station.payMult || 1);

  function inputHTML() {
    switch (problem.answerType) {
      case 'choice': return choicesHTML(problem);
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
        <div class="skill-tag">${isEq ? `Equation · Level ${problem.level}` : SKILLS[problem.skill].name}${problem.g1 ? ' · 1st grade' : ''} · worth ${coins(pay)}</div>
        ${isEq ? `<div class="eq-text">${esc(problem.text)}</div>` : `<div class="prompt${problem.g1 ? ' g1' : ''}">${esc(problem.prompt)}</div>${coinRowHTML(problem)}`}
        <div id="scaleBox"></div>
        ${isEq && !problem.picture ? `<button class="link" id="hintBtn">🔍 Show it on the scale (half coins)</button>` : ''}
        ${inputHTML()}
        <div id="feedback"></div>
      </div>`;
    if (isEq && problem.picture) mountScale();
    const hintBtn = $('#hintBtn', box);
    if (hintBtn) hintBtn.onclick = () => { usedHint = true; math.misses.hint++; hintBtn.remove(); mountScale(); };
    wireAnswer();
    $('#rmOpen', box).onclick = () => openRocketMath(game, box, { onBack: showProblem });
    const first = $('input.ans', box); if (first) setTimeout(() => { first.value = ''; first.focus(); }, 60);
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
    const allowed = problem.answerType === 'money' ? /[^0-9.]/g : /[^0-9]/g;
    box.querySelectorAll('input.ans').forEach((inp) => {
      inp.value = '';
      inp.addEventListener('input', () => { const v = inp.value.replace(allowed, ''); if (v !== inp.value) inp.value = v; });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); grade(read()); } });
    });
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
    if (problem.answerType === 'choice') box.querySelectorAll('.choice').forEach((n) => { if (n.dataset.v === String(problem.answer)) n.classList.add('right'); });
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
        const lvT = math.grade === 1 ? `level ${math.g1Level}: ${G1_LEVELS[math.g1Level].name}` : `equation level ${math.eqLevel}: ${EQ_LEVELS[math.eqLevel].name}`;
        fb.innerHTML += `<div class="levelup">🎉 Level up! You reached ${lvT}</div>`;
        toast(`🎉 Level up! ${math.grade === 1 ? 'Level ' + math.g1Level : 'Equation level ' + math.eqLevel} unlocked!`, 'gold');
      }
      showNext(fb);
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

// ================= Fishing =================
// Pay for bait → wait for a bite → answer a math question to reel it in → bigger fish, more coins.
export function openFishing(game, spot) {
  const save = game.save, math = save.math;
  save.fishing = save.fishing || { caught: 0, biggest: null, kinds: {} };
  const F = save.fishing;
  let timer = null, problem = null, answered = false, bait = null;
  const card = openModal(`<div id="ms"></div>`, { wide: true, onClose: () => { if (timer) clearTimeout(timer); timer = null; game.persist(); } });
  tagActivity(card, 'fish');
  const box = $('#ms', card);
  const header = () => `
    <div class="ms-head" style="--sc:${spot.color}">
      <div><span class="ms-icon">🎣</span> <b>${esc(spot.name)}</b></div>
      <div class="ms-meta">Fish caught <b>${F.caught}</b>${F.biggest ? ` · Biggest: ${esc(F.biggest.name)} ${F.biggest.size}″` : ''} · Wallet ${coins(save.coins)}</div>
    </div>`;
  const stop = () => { if (timer) clearTimeout(timer); timer = null; };

  function chooseBait(msg = '') {
    stop();
    box.innerHTML = `${header()}
      <div class="ms-body fish">
        ${msg}
        <p class="fish-intro">${spot.water === 'sea' ? '🌊 Sea fish swim here: sardines, tuna, swordfish… maybe even a shark!' : '🌲 Lake fish swim here: sunfish, trout, bass, pike…'}
        Pick your bait. When a fish bites, answer the math question to reel it in. <b>Bigger fish = more coins!</b></p>
        <div class="bait-row">${BAIT.map((b) => `
          <button class="btn bait" data-b="${b.id}" ${save.coins < b.cost ? 'disabled' : ''}>
            <span class="bi">${b.icon}</span><b>${esc(b.name)}</b><small>${esc(b.desc)}</small><span class="bc">${coins(b.cost)}</span>
          </button>`).join('')}</div>
        ${save.coins < BAIT[0].cost ? '<p class="note">You need a few more coins for bait. Earn some at the 🏦 Math Bank!</p>' : ''}
        <div class="next-row"><button class="btn ghost" id="leave">Back to driving</button></div>
      </div>`;
    box.querySelectorAll('.bait').forEach((btn) => btn.onclick = () => cast(BAIT.find((b) => b.id === btn.dataset.b)));
    $('#leave', box).onclick = closeModal;
  }

  function cast(b) {
    if (save.coins < b.cost) return;
    bait = b; game.spend(b.cost); game.sfx('hop');
    box.innerHTML = `${header()}
      <div class="ms-body fish">
        <div class="pond ${spot.water}"><div class="bobber"></div><div class="ripple"></div></div>
        <p class="fish-wait">${b.icon} Casting your ${esc(b.name.toLowerCase())}… waiting for a bite…</p>
      </div>`;
    timer = setTimeout(bite, 1500 + Math.random() * 2500);
  }

  function bite() {
    timer = null;
    problem = nextProblem(math, 0.3); game.currentProblem = problem; answered = false;
    const isEq = problem.skill === 'eq';
    box.innerHTML = `${header()}
      <div class="ms-body fish">
        <div class="pond ${spot.water} biting"><div class="bobber"></div><div class="ripple"></div></div>
        <div class="bite">🐟 Something's biting! Answer to reel it in!</div>
        ${isEq ? `<div class="eq-text">${esc(problem.text)}</div>` : `<div class="prompt${problem.g1 ? ' g1' : ''}">${esc(problem.prompt)}</div>${coinRowHTML(problem)}`}
        <div id="scaleBox"></div>
        ${answerInputHTML(problem)}
        <div id="feedback"></div>
      </div>`;
    if (isEq && problem.picture) { const sb = $('#scaleBox', box); sb.classList.add('on'); new EquationScale(sb, problem.simple); }
    wireAnswerInputs(box, problem, reel);
  }

  function reel(value) {
    if (answered) return;
    answered = true;
    const ok = checkAnswer(problem, value);
    const { leveledUp } = recordResult(math, problem, ok);
    save.stats.questions++;
    math.log.push({ t: Date.now(), s: problem.skill, l: problem.level || 0, ok });
    if (math.log.length > 120) math.log.shift();
    box.querySelectorAll('input, .choice, #submit').forEach((n) => n.disabled = true);
    const fb = $('#feedback', box);
    if (ok) {
      save.stats.correct++; math.streak++; math.bestStreak = Math.max(math.bestStreak, math.streak);
      const fish = rollFish(spot.water, bait.id);
      const record = !fish.junk && (!F.biggest || fish.size > F.biggest.size);
      if (!fish.junk) { F.caught++; F.kinds[fish.name] = (F.kinds[fish.name] || 0) + 1; }
      if (record) F.biggest = { name: fish.name, size: fish.size };
      game.addCoins(fish.pay); game.sfx(fish.rare || fish.size >= 30 ? 'buy' : 'win');
      const big = fish.rare ? 'WOW! A super-rare catch!' : fish.junk ? 'Ha! Not a fish… but it still counts for 2 coins.' : fish.size >= 40 ? 'That\'s a MONSTER!' : fish.size >= 20 ? 'Nice big one!' : 'Got one!';
      fb.innerHTML = `<div class="catch${fish.rare ? ' rare' : ''}">
          <div class="fish-icon" style="font-size:${Math.min(96, 40 + fish.size)}px">${fish.icon}</div>
          <div><b>${esc(fish.name)}</b>${fish.junk ? '' : ` · <b>${fish.size} inches</b>`}<br>${big}</div>
          <div class="good">✅ Correct! +${coins(fish.pay)}</div>
          ${record && F.caught > 1 ? '<div class="levelup">🏆 Your biggest catch ever!</div>' : ''}
        </div>`;
      if (leveledUp) toast(`🎉 Level up! ${math.grade === 1 ? 'Level ' + math.g1Level : 'Equation level ' + math.eqLevel} unlocked!`, 'gold');
    } else {
      math.streak = 0; math.misses.answer++; game.sfx('lose');
      fb.innerHTML = `<div class="bad">💦 Splash! The fish got away. The answer was <b>${esc(answerText(problem))}</b>.</div>
        <ol class="explain">${problem.explain.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`;
    }
    { const h = $('.ms-head', box); if (h) h.outerHTML = header(); } // show the new fish count and wallet
    const row = document.createElement('div'); row.className = 'next-row';
    row.innerHTML = `<button class="btn big" id="again">🎣 Fish again</button><button class="btn ghost" id="leave">Back to driving</button>`;
    fb.appendChild(row);
    $('#again', row).onclick = () => chooseBait();
    $('#leave', row).onclick = closeModal;
    game.persist();
  }

  chooseBait();
}

// Shared answer box for a problem (used by fishing): calls done(value) on submit.
export function answerInputHTML(problem) {
  switch (problem.answerType) {
    case 'choice': return choicesHTML(problem);
    case 'remainder': return `<div class="ans-row"><input class="ans" id="ansQ" inputmode="numeric" placeholder="?" /><span class="rlabel">R</span><input class="ans small" id="ansR" inputmode="numeric" placeholder="?" /><button class="btn" id="submit">Reel it in!</button></div>`;
    case 'money': return `<div class="ans-row"><span class="rlabel">$</span><input class="ans" id="ans" inputmode="decimal" placeholder="0.00" /><button class="btn" id="submit">Reel it in!</button></div>`;
    default: return `<div class="ans-row">${problem.skill === 'eq' ? '<span class="rlabel">x =</span>' : ''}<input class="ans" id="ans" inputmode="numeric" placeholder="?" /><button class="btn" id="submit">Reel it in!</button></div>`;
  }
}
export function wireAnswerInputs(box, problem, done) {
  const read = () => problem.answerType === 'remainder' ? { q: $('#ansQ', box).value, r: $('#ansR', box).value || '0' } : $('#ans', box).value;
  const go = () => { const v = read(); if (v === '' || (typeof v === 'object' && v.q === '')) return; done(v); };
  const submit = $('#submit', box); if (submit) submit.onclick = go;
  const allowed = problem.answerType === 'money' ? /[^0-9.]/g : /[^0-9]/g;
  box.querySelectorAll('input.ans').forEach((inp) => {
    inp.addEventListener('input', () => { const v = inp.value.replace(allowed, ''); if (v !== inp.value) inp.value = v; });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  });
  box.querySelectorAll('.choice').forEach((b) => b.onclick = () => done(b.dataset.v));
  const first = $('input.ans', box); if (first) setTimeout(() => first.focus(), 60);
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
    const lvl = playerLevel(save.math);
    const active = save.activeCar;
    const ac = save.cars[active];
    box.innerHTML = `
      <div class="ms-head" style="--sc:#c62828"><div><span class="ms-icon">🚗</span> <b>Car Dealership</b></div>
        <div class="ms-meta">Wallet ${coins(save.coins)} · You own ${owned} car${owned > 1 ? 's' : ''} · Equation level ${lvl}</div></div>
      <div class="tabs"><button class="${tab === 'cars' ? 'on' : ''}" data-t="cars">Cars</button><button class="${tab === 'tune' ? 'on' : ''}" data-t="tune">Upgrade my ${esc(CARS[active].name)}</button><button class="${tab === 'repair' ? 'on' : ''}" data-t="repair">🔧 Repair shop</button><button class="${tab === 'boats' ? 'on' : ''}" data-t="boats">⛵ Boats</button></div>
      <div class="dl-body">${tab === 'cars' ? carsHTML() : tab === 'tune' ? tuneHTML() : tab === 'boats' ? boatsHTML() : repairHTML()}</div>`;
    box.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => { tab = b.dataset.t; render(); });

    function carsHTML() {
      return `<div class="car-grid">${CAR_ORDER.map((k) => {
        const c = CARS[k];
        const own = !!save.cars[k];
        let action;
        if (own && k === active) action = `<span class="pill on">Driving</span>`;
        else if (own && game.inShop(k)) action = `<span class="pill lock">🔧 In the repair shop</span>`;
        else if (own) action = `<span class="pill">Owned: switch at a garage</span>${k !== 'compact' ? `<button class="link" data-sell="${k}">Sell for ${Math.round(c.price * SELL_BACK)}</button>` : ''}`;
        else if (lvl < c.unlockLevel) action = `<span class="pill lock">🔒 Equation level ${c.unlockLevel}</span>`;
        else action = `<button class="btn" data-buy="${k}" ${save.coins < c.price ? 'disabled' : ''}>Buy ${coins(c.price)}</button>`;
        return `<div class="car-card ${own ? 'own' : ''}" style="--cc:${c.color}">
          <div class="car-swatch"></div>
          <h3>${esc(c.name)}</h3><p class="str">${esc(c.strength)}</p>
          ${statBar('Speed', c.stats.speed)}${statBar('Acceleration', c.stats.accel)}${statBar('Handling', c.stats.handling)}${statBar('Off-road', c.stats.offroad)}
          <div class="car-act">${action}</div></div>`;
      }).join('')}</div>`;
    }
    function boatsHTML() {
      const B = save.boats || { owned: ['ferry'], use: 'ferry' };
      return `<p class="note">Take a boat from any dock (the end of the pier or the south beach). The ferry carries your car; your own boat swaps in for the car until you get back to a dock.</p>
        <div class="car-grid">${BOAT_ORDER.map((k) => {
          const b = BOATS[k], own = B.owned.includes(k);
          let action;
          if (own && B.use === k) action = `<span class="pill on">Using this one</span>`;
          else if (own) action = `<button class="btn" data-useboat="${k}">Use this boat</button>`;
          else if (lvl < (b.unlockLevel || 0)) action = `<span class="pill lock">🔒 Equation level ${b.unlockLevel}</span>`;
          else action = `<button class="btn" data-buyboat="${k}" ${save.coins < b.price ? 'disabled' : ''}>Buy ${coins(b.price)}</button>`;
          return `<div class="car-card ${own ? 'own' : ''}" style="--cc:${({ tow: '#e53935', racer: '#222', bowrider: '#5c6bc0' })[k] || '#1e88e5'}"><div class="car-swatch"></div>
            <h3>${b.icon} ${esc(b.name)}</h3><p class="str">${esc(b.desc)}</p>
            ${statBar('Speed', Math.round(b.T.max / 46 * 10))}${statBar('Turning', Math.round(b.T.turn / 1.6 * 10))}
            <div class="car-act">${action}</div></div>`;
        }).join('')}</div>`;
    }
    function repairHTML() {
      const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
      return `<p class="note">Crashes damage your car and slow it down. Repairs cost coins and take time. While a car is in the shop you get a loaner.</p>
        <div class="tune">${Object.keys(save.cars).map((k) => {
          const c = save.cars[k]; const dmg = Math.round(c.damage || 0); const cond = 100 - dmg;
          let act;
          if (game.inShop(k)) act = `<span class="pill lock">In the shop: ${fmt((c.repairUntil - Date.now()) / 1000)} left</span>`;
          else if (dmg <= 0) act = `<span class="pill on">Perfect condition</span>`;
          else { const cost = Math.ceil(dmg * REPAIR.coinsPerPct[k]); act = `<button class="btn" data-fix="${k}" ${save.coins < cost ? 'disabled' : ''}>Fix: ${coins(cost)} · ${fmt(dmg * REPAIR.secondsPerPct)}</button>`; }
          return `<div class="up-row"><div><b>${esc(CARS[k].name)}</b>${k === active ? ' <small>(yours now)</small>' : ''}<p>Condition ${cond}%${cond <= 0 ? ': broken down' : ''}</p></div>
            <div class="cond-big"><i style="width:${cond}%;background:${cond > 60 ? '#22c55e' : cond > 25 ? '#f59e0b' : '#ef4444'}"></i></div><div>${act}</div></div>`;
        }).join('')}</div>`;
    }
    function tuneHTML() {
      return `<div class="tune">${UPGRADE_ORDER.map((u) => {
        const U = UPGRADES[u]; const st = ac[u] || 0; const max = U.costs.length;
        let action;
        if (st >= max) action = `<span class="pill on">Maxed out</span>`;
        else if (lvl < U.levels[st]) action = `<span class="pill lock">🔒 ${esc(U.tiers[st])}: equation level ${U.levels[st]}</span>`;
        else action = `<button class="btn" data-up="${u}" ${save.coins < U.costs[st] ? 'disabled' : ''}>${esc(U.tiers[st])}: ${coins(U.costs[st])}</button>`;
        return `<div class="up-row"><div><b>${U.name}</b>${st ? ` <small>· ${esc(U.tiers[st - 1])}</small>` : ''}<p>${U.desc}</p></div>
          <div class="pips">${U.costs.map((_, i) => `<i class="${i < st ? 'on' : ''}"></i>`).join('')}</div><div>${action}</div></div>`;
      }).join('')}
        ${!canPaint(active) ? `<div class="up-row"><div><b>Paint</b><p>This car keeps its original look.</p></div></div>` : ''}
        ${canPaint(active) ? `<div class="up-row"><div><b>Paint</b><p>Free for cars you own</p></div><div class="pick-row">${PAINTS.map((c) => `<button class="swatch ${((ac.paint || CARS[active].color) === c) ? 'sel' : ''}" data-paint="${c}" style="background:${c}"></button>`).join('')}</div></div>` : ''}
      </div>`;
    }

    box.querySelectorAll('[data-buy]').forEach((b) => b.onclick = () => {
      const k = b.dataset.buy; const price = CARS[k].price;
      if (save.coins < price) return;
      game.spend(price);
      save.cars[k] = { engine: 0, tires: 0, nitro: 0, paint: null };
      save.activeCar = k;
      game.refreshCar(); game.refreshHouse();
      toast(`🎉 You bought the ${CARS[k].name}! Drive it off the lot. Switch cars any time at your garages.`, 'gold'); game.sfx('buy');
      render();
    });
    box.querySelectorAll('[data-buyboat]').forEach((b) => b.onclick = () => {
      const k = b.dataset.buyboat, price = BOATS[k].price; if (save.coins < price) return;
      game.spend(price); save.boats = save.boats || { owned: ['ferry'], use: 'ferry' };
      if (!save.boats.owned.includes(k)) save.boats.owned.push(k); save.boats.use = k; game.persist && game.persist();
      toast(`🎉 You bought the ${BOATS[k].name}! Take it from any boat dock.`, 'gold'); game.sfx('buy'); render();
    });
    box.querySelectorAll('[data-useboat]').forEach((b) => b.onclick = () => {
      save.boats.use = b.dataset.useboat; game.persist && game.persist();
      toast(`${BOATS[save.boats.use].icon} You'll take the ${BOATS[save.boats.use].name} next time you're at a dock.`); render();
    });
    box.querySelectorAll('[data-fix]').forEach((b) => b.onclick = () => {
      const k = b.dataset.fix; const c = save.cars[k];
      const dmg = c.damage || 0; const cost = Math.ceil(dmg * REPAIR.coinsPerPct[k]);
      if (save.coins < cost) return;
      game.spend(cost);
      c.repairUntil = Date.now() + dmg * REPAIR.secondsPerPct * 1000;
      if (k === save.activeCar) game.refreshCar(true);
      toast(`🔧 Your ${CARS[k].name} is in the shop. ${k === save.activeCar ? 'Here is a loaner to drive meanwhile!' : ''}`, 'gold'); game.sfx('buy');
      render();
    });
    if (tab === 'repair') { clearTimeout(box._t); box._t = setTimeout(() => { if (document.body.contains(box)) render(); }, 1000); }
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
      toast(`🔧 ${UPGRADES[u].tiers[st]} ${UPGRADES[u].name.toLowerCase()} installed!`, 'gold'); game.sfx('buy'); game.rev && game.rev();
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
    const save = game.save; const h = save.house; const lvl = playerLevel(save.math);
    const cur = HOUSES[h.tier]; const next = HOUSES[h.tier + 1];
    let upgrade;
    if (!next) upgrade = `<span class="pill on">You have the biggest house in town!</span>`;
    else if (lvl < next.level) upgrade = `<span class="pill lock">🔒 ${next.name} needs equation level ${next.level}</span>`;
    else upgrade = `<button class="btn big" id="upHouse" ${save.coins < next.price ? 'disabled' : ''}>Upgrade to ${next.name}: ${coins(next.price)}</button>`;
    box.innerHTML = `
      <div class="ms-head" style="--sc:#f9a825"><div><span class="ms-icon">🏠</span> <b>Home</b></div>
        <div class="ms-meta">Wallet ${coins(save.coins)} · ${cur.name} · ${ownedCount(save)} car${ownedCount(save) > 1 ? 's' : ''}</div></div>
      <div class="home-grid">
        <section><h3>Your house: ${cur.name}</h3>
          <div class="tiers">${HOUSES.map((x, i) => `<span class="tier ${i <= h.tier ? 'on' : ''}">${x.name}<small>${x.stalls} parking spot${x.stalls > 1 ? 's' : ''}</small></span>`).join('<span class="arr">›</span>')}</div>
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
          <h3>Garage: pick a car to drive</h3>
          <div class="garage">${Object.keys(save.cars).map((k) => `<button class="gcar ${k === save.activeCar ? 'on' : ''}" data-g="${k}" style="--cc:${save.cars[k].paint || CARS[k].color}"><i></i>${esc(CARS[k].name)}${k === save.activeCar ? ' · driving' : ''}${game.inShop(k) ? ' · 🔧 in the shop' : save.cars[k].damage >= 100 ? ' · broken down' : ''}</button>`).join('')}</div>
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
    box.querySelectorAll('[data-g]').forEach((b) => b.onclick = () => { game.switchCar(b.dataset.g); render(); });
    $('#statsBtn', box).onclick = () => openStats(game);
  };
  render();
}

// ================= Parent stats =================
export function openStats(game) {
  const save = game.save; const math = save.math; const s = save.stats;
  const pct = (a, b) => b ? Math.round((a / b) * 100) + '%' : '—';
  const rows = [];
  if (math.grade === 1) {
    for (let l = 1; l <= MAX_G1_LEVEL; l++) rows.push({ name: `1st grade L${l}: ${G1_LEVELS[l].name}`, st: math.skills['g1L' + l], locked: l > (math.g1Level || 1) });
    for (const k of G1_SKILLS) rows.push({ name: SKILLS[k].name, st: math.skills[k] });
  }
  for (let l = 1; l <= MAX_EQ_LEVEL && math.grade !== 1; l++) {
    const st = math.skills['eq' + l];
    rows.push({ name: `Equations L${l}: ${EQ_LEVELS[l].name}`, st, locked: l > math.eqLevel });
  }
  if (math.grade !== 1) for (const k of OTHER_SKILLS) rows.push({ name: SKILLS[k].name, st: math.skills[k] });
  const misses = math.misses;
  const missTop = Object.entries({ 'Wrong answer': misses.answer, 'Needed the scale hint': misses.hint })
    .sort((a, b) => b[1] - a[1])[0];
  const mins = Math.round((s.playSeconds || 0) / 60);
  openModal(`
    <div class="ms-head" style="--sc:#455a64"><div><span class="ms-icon">📊</span> <b>Grown-up stats: ${esc(game.profile.name)}</b></div>
      <div class="ms-meta">${mins} min played · ${s.questions} questions · ${pct(s.correct, s.questions)} correct</div></div>
    <div class="stats-body">
      <div class="kpis">
        <div><b>${playerLevel(math)}</b><span>${math.grade === 1 ? '1st grade level' : 'Equation level'}</span></div>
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
        <div><kbd>J</kbd></div><span>Jump! Press J again in the air for a front flip. Steer in the air to spin. Tricks earn coins!</span>
        <div><kbd>B</kbd></div><span>Beep the horn!</span>
        <div>🎢</div><span>Loop-the-loop on the south beach: hit the blue boost pad, then drive straight in</span>
        <div>⛵</div><span>Boats! Drive onto a blue dock ring (end of the Math Pier or the south beach) and press E. Sail to Pi Island or Fraction Isle: their banks pay double!</span>
        <div>🏁</div><span>Street race (only if you want to!): drive through the START gate downtown and tap “Want to race?” (or press R), then hit every checkpoint and come back to finish. Tap ✖ Quit race (or press R) to stop any time.</span>
        <div>🔧</div><span>Quick Fix: drive through a red 🔧 QUICK FIX garage (they're just off the road around the edge of town, shown on the map) and your car is fixed on the spot. It costs the same as the Repair shop, with no waiting. Bigger damage and fancier cars cost more.</span>
        <div>🎣</div><span>Fishing: park on a 🎣 ring at the end of the Math Pier or by the forest lake. Pay for bait, then answer the math question when a fish bites to reel it in. Bigger fish pay more coins!</span>
        <div>🐦</div><span>A bird bam mahjong tile is hidden in the pine forest. Find it and get a math question right to win 20 coins. Then it hides somewhere new!</span>
        <div><kbd>Shift</kbd></div><span>Nitro boost (after a Nitro upgrade)</span>
        <div><kbd>E</kbd> or <kbd>Enter</kbd></div><span>Go inside when you're on a glowing circle</span>
        <div><kbd>C</kbd></div><span>Change camera</span>
        <div><kbd>M</kbd></div><span>Sound on/off</span>
        <div><kbd>Esc</kbd></div><span>Menu</span>
      </div>
      <ul>
        <li>🏦 <b>Math Bank</b>: mostly equations. They pay the most!</li>
        <li>❓ <b>Quiz Kiosks</b>: word problems, multiplication, fractions and more.</li>
        <li>🚗 <b>Dealership</b>: buy cars, upgrade your engine, tires and nitro, and fix crash damage in the 🔧 Repair Shop.</li>
        <li>💥 Crashing hurts your car's condition and makes it slower. Repairs cost coins and take a little time.</li>
        <li>🏠 <b>Home</b>: upgrade your house all the way to a mansion. Switch cars at your home garage.</li>
        <li>🅿️ <b>Garages</b>: buy the East and South garages to switch cars there too.</li>
        <li>🌉 Cross the river on the bridges, and try the ⛰️ Hill Climb!</li>
        <li>● Grab gold coins on the roads, and follow the map in the corner.</li>
      </ul>
    </div>`, { wide: true });
}

export function openCredits(credits) {
  openModal(`
    <div class="ms-head" style="--sc:#5c6bc0"><div><span class="ms-icon">🎨</span> <b>Car model credits</b></div></div>
    <div class="help"><ul class="credits">${credits.map((c) => `<li><b>${esc(c.title || c.car)}</b> by ${esc(c.author || 'unknown')}${c.license ? ` · ${esc(c.license)}` : ''}${c.url ? ` · <a href="${esc(c.url)}" target="_blank" rel="noopener">source</a>` : ''}</li>`).join('')}</ul>
    <p class="note">Models are used under their Creative Commons licenses.</p>
    <p class="note">Downtown buildings use the <a href="https://polyhaven.com/a/modular_urban_apartments_facade" target="_blank" rel="noopener">Modular Urban Apartments Facade</a> kit; the street furniture (trash cans, benches, planters, café tables, manholes and more), sky, plants and textures come from <a href="https://polyhaven.com" target="_blank" rel="noopener">Poly Haven</a> (CC0).</p></div>`, { wide: true });
}

// ================= Garages around town =================
export function openGarage(game, station) {
  const card = openModal(`<div id="gg"></div>`, { wide: true, onClose: () => game.persist() });
  const box = $('#gg', card);
  const render = () => {
    const save = game.save;
    const owned = save.garages.includes(station.id);
    box.innerHTML = `
      <div class="ms-head" style="--sc:${station.color}"><div><span class="ms-icon">${station.icon}</span> <b>${esc(station.name)}</b></div>
        <div class="ms-meta">Wallet ${coins(save.coins)} · You own ${ownedCount(save)} car${ownedCount(save) > 1 ? 's' : ''}</div></div>
      <div class="help">${owned ? `
        <h3>Pick a car to drive</h3>
        <div class="garage">${Object.keys(save.cars).map((k) => `<button class="gcar ${k === save.activeCar ? 'on' : ''}" data-g="${k}" ${game.inShop(k) ? 'disabled' : ''} style="--cc:${save.cars[k].paint || CARS[k].color}"><i></i>${esc(CARS[k].name)}${k === save.activeCar ? ' · driving' : ''}${game.inShop(k) ? ' · 🔧 in the shop' : save.cars[k].damage >= 100 ? ' · broken down' : ''}</button>`).join('')}</div>`
      : `<p class="prompt">Buy this garage and you can switch cars here, not just at home.</p>
         <button class="btn big" id="buyG" ${save.coins < station.price ? 'disabled' : ''}>Buy ${esc(station.name)}: ${coins(station.price)}</button>`}
      </div>`;
    const bg = $('#buyG', box);
    if (bg) bg.onclick = () => {
      if (save.coins < station.price) return;
      game.spend(station.price); save.garages.push(station.id);
      toast(`🅿️ ${station.name} is yours!`, 'gold'); game.sfx('buy'); render();
    };
    box.querySelectorAll('[data-g]').forEach((b) => b.onclick = () => { game.switchCar(b.dataset.g); render(); });
  };
  render();
}
