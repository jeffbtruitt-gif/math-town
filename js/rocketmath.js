// ROCKET MATH: one-minute math-fact sprints, levels A–Z, like Tucker's class program.
// Get 21 right in one minute to blast up to the next level. Two tracks:
//   'add'  — addition & subtraction facts (1st grade; Tucker's class started this Dec 2026)
//   'mult' — multiplication & division facts (3rd grade)
// save.rocket = { track, add: { level, best: {A: n}, runs }, mult: { … } }
import { recordResult } from './math/generator.js';

const SPRINT_SEC = 60, PASS = 21;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const rand = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Each level is a name and a fact maker returning [text, answer].
const add = (a, b) => [`${a} + ${b}`, a + b], sub = (a, b) => [`${a} − ${b}`, a - b];
const plus = (k, max = 10) => () => { const n = rand(0, max - k); return Math.random() < 0.5 ? add(n, k) : add(k, n); };
const minus = (k, max = 10) => () => { const n = rand(k, max); return sub(n, k); };
const ADD_LEVELS = [
  ['Plus 1', plus(1)], ['Plus 2', plus(2)], ['Take away 1', minus(1)], ['Take away 2', minus(2)],
  ['Doubles to 5 + 5', () => { const n = rand(1, 5); return add(n, n); }],
  ['Plus 0 and take away all', () => { const n = rand(1, 10); return pick([add(n, 0), sub(n, 0), sub(n, n)]); }],
  ['Plus 3', plus(3)], ['Take away 3', minus(3)],
  ['Make 10', () => { const n = rand(1, 9); return add(n, 10 - n); }],
  ['10 take away', () => sub(10, rand(1, 9))],
  ['Doubles to 10 + 10', () => { const n = rand(5, 10); return add(n, n); }],
  ['Doubles plus 1', () => { const n = rand(2, 9); return Math.random() < 0.5 ? add(n, n + 1) : add(n + 1, n); }],
  ['Plus 4', plus(4, 14)], ['Take away 4', minus(4, 14)], ['Plus 5', plus(5, 15)], ['Take away 5', minus(5, 15)],
  ['Plus 9', () => { const n = rand(1, 9); return Math.random() < 0.5 ? add(n, 9) : add(9, n); }],
  ['Take away 9', () => sub(rand(10, 18), 9)],
  ['Plus 6', plus(6, 16)], ['Take away 6', minus(6, 16)], ['Plus 7', plus(7, 17)], ['Take away 7', minus(7, 17)],
  ['Plus 8', plus(8, 18)], ['Take away 8', minus(8, 18)],
  ['Mixed adding to 20', () => { const a = rand(2, 10), b = rand(2, 10); return add(a, b); }],
  ['Mixed adding and taking away to 20', () => { const a = rand(2, 10), b = rand(2, 10); return Math.random() < 0.5 ? add(a, b) : sub(a + b, b); }],
];
const mul = (a, b) => [`${a} × ${b}`, a * b], div = (p, d) => [`${p} ÷ ${d}`, p / d];
const times = (k) => () => { const n = rand(0, 10); return Math.random() < 0.5 ? mul(n, k) : mul(k, n); };
const divBy = (...ks) => () => { const d = pick(ks), q = rand(1, 10); return div(d * q, d); };
const MULT_LEVELS = [
  ['Times 1', times(1)], ['Times 2', times(2)], ['Times 10', times(10)], ['Times 5', times(5)],
  ['Times 3', times(3)], ['Times 4', times(4)],
  ['Times 0 and mixed 1–5', () => (Math.random() < 0.3 ? mul(rand(0, 10), 0) : mul(rand(1, 5), rand(1, 10)))],
  ['Divide by 2', divBy(2)], ['Divide by 5 and 10', divBy(5, 10)], ['Divide by 3', divBy(3)], ['Divide by 4', divBy(4)],
  ['Times 9', times(9)], ['Divide by 9', divBy(9)],
  ['Squares (6 × 6)', () => { const n = rand(2, 10); return mul(n, n); }],
  ['Times 6', times(6)], ['Divide by 6', divBy(6)], ['Times 7', times(7)], ['Divide by 7', divBy(7)],
  ['Times 8', times(8)], ['Divide by 8', divBy(8)],
  ['Mixed times 6–9', () => mul(rand(6, 9), rand(2, 10))], ['Mixed divide by 6–9', divBy(6, 7, 8, 9)],
  ['All times facts', () => mul(rand(2, 10), rand(2, 10))], ['All divide facts', divBy(2, 3, 4, 5, 6, 7, 8, 9, 10)],
  ['Times and divide mixed', () => (Math.random() < 0.5 ? mul(rand(2, 10), rand(2, 10)) : divBy(2, 3, 4, 5, 6, 7, 8, 9)())],
  ['Missing factor (? × 7 = 56)', () => { const a = rand(2, 10), b = rand(2, 10); return [`? × ${b} = ${a * b}`, a]; }],
];
export const TRACKS = {
  add: { name: 'Add & Subtract', icon: '➕', levels: ADD_LEVELS },
  mult: { name: 'Times & Divide', icon: '✖️', levels: MULT_LEVELS },
};

export function rocketState(save) {
  const R = save.rocket = save.rocket || {};
  R.track = R.track || (save.math && save.math.grade === 1 ? 'add' : 'mult');
  for (const k of Object.keys(TRACKS)) R[k] = R[k] || { level: 0, best: {}, runs: 0 };
  return R;
}

// The next fact: mostly this level, sometimes a review of an earlier one; never the same fact twice in a row.
function nextFact(track, level, last) {
  const L = TRACKS[track].levels;
  let f, tries = 0;
  do {
    const lv = level > 0 && Math.random() < 0.25 ? rand(0, level - 1) : level;
    f = L[lv][1]();
  } while (last && f[0] === last && ++tries < 8);
  return f;
}

// Opens Rocket Math inside an open modal card's box. onBack returns to the station.
export function openRocketMath(game, box, { onBack, color = '#311b92' } = {}) {
  const save = game.save, R = rocketState(save);
  let timer = null, endAt = 0, fact = null, right = 0, wrong = 0, misses = [], running = false;

  const stop = () => { running = false; if (timer) cancelAnimationFrame(timer); timer = null; };
  const cleanup = new MutationObserver(() => { if (!box.isConnected) { stop(); cleanup.disconnect(); } });
  cleanup.observe(document.body, { childList: true, subtree: true });

  const head = () => `<div class="ms-head" style="--sc:${color}"><div><span class="ms-icon">🚀</span> <b>Rocket Math</b></div>
    <div class="ms-meta">Get ${PASS} right in 1 minute to level up</div></div>`;

  function intro(msg = '') {
    stop();
    const T = R[R.track], lv = T.level, levels = TRACKS[R.track].levels, done = lv >= levels.length;
    box.innerHTML = `${head()}<div class="ms-body rm">
      <div class="rm-tracks">${Object.entries(TRACKS).map(([k, t]) => `<button class="btn ${k === R.track ? '' : 'ghost'}" data-track="${k}">${t.icon} ${t.name} · Level ${LETTERS[Math.min(R[k].level, 25)]}</button>`).join('')}</div>
      ${msg}
      ${done ? `<div class="rm-level"><div class="rm-letter">🏆</div><div><b>You finished all 26 levels!</b><br>Play again to beat your best score.</div></div>` :
      `<div class="rm-level"><div class="rm-letter">${LETTERS[lv]}</div><div><b>Level ${LETTERS[lv]}: ${esc(levels[lv][0])}</b><br>
        <span class="muted">Example: ${esc(levels[lv][1]()[0])} = ?</span><br>
        <span class="muted">Best at this level: ${T.best[LETTERS[lv]] || 0} right</span></div></div>`}
      <ul class="rm-rules"><li>⏱️ You have <b>1 minute</b>. Type the answer: it checks itself.</li>
        <li>🚀 ${PASS} right = blast off to the next level (+20 coins)</li><li>🪙 1 coin for every right answer</li></ul>
      <div class="next-row"><button class="btn big" id="rmGo">Start the countdown!</button>${onBack ? '<button class="btn ghost" id="rmBack">Back</button>' : ''}</div>
    </div>`;
    box.querySelectorAll('[data-track]').forEach((b) => b.onclick = () => { R.track = b.dataset.track; game.persist(); intro(); });
    box.querySelector('#rmGo').onclick = countdown;
    if (onBack) box.querySelector('#rmBack').onclick = () => { stop(); onBack(); };
    setTimeout(() => box.querySelector('#rmGo')?.focus(), 30);
  }

  function countdown() {
    let n = 3;
    const tick = () => {
      if (!box.isConnected) return;
      box.innerHTML = `${head()}<div class="ms-body rm"><div class="rm-count">${n || 'GO!'}</div></div>`;
      game.sfx && game.sfx(n ? 'click' : 'win');
      if (n-- > 0) setTimeout(tick, 650); else setTimeout(sprint, 450);
    };
    tick();
  }

  function sprint() {
    const T = R[R.track], lv = Math.min(T.level, TRACKS[R.track].levels.length - 1);
    right = 0; wrong = 0; misses = []; running = true; fact = null;
    const secs = window.__rmSec || SPRINT_SEC; // tests can stretch the clock (slow software rendering)
    endAt = performance.now() + secs * 1000;
    box.innerHTML = `${head()}<div class="ms-body rm">
      <div class="rm-bar"><i id="rmTime"></i></div>
      <div class="rm-track"><div class="rm-goal">🌕</div><div class="rm-ship" id="rmShip">🚀</div></div>
      <div class="rm-score"><span>✅ <b id="rmRight">0</b></span><span class="muted">Level ${LETTERS[lv]} · need ${PASS}</span><span>⏱️ <b id="rmSec">60</b></span></div>
      <div class="rm-fact" id="rmFact"></div>
      <input class="ans rm-ans" id="rmAns" inputmode="numeric" autocomplete="off" />
      <div class="rm-fb" id="rmFb"></div></div>`;
    const inp = box.querySelector('#rmAns');
    const show = () => { fact = nextFact(R.track, lv, fact && fact[0]); box.querySelector('#rmFact').textContent = `${fact[0]} =`; inp.value = ''; inp.focus(); };
    const judge = () => {
      if (!running || inp.value === '') return;
      const ok = Number(inp.value) === fact[1];
      const fb = box.querySelector('#rmFb');
      record(ok);
      if (ok) { right++; fb.innerHTML = '<span class="good">✓</span>'; game.sfx && game.sfx('coin'); }
      else { wrong++; misses.push(`${fact[0]} = ${fact[1]}`); fb.innerHTML = `<span class="bad">${esc(fact[0])} = <b>${fact[1]}</b></span>`; }
      box.querySelector('#rmRight').textContent = right;
      box.querySelector('#rmShip').style.left = `${Math.min(100, right / PASS * 100)}%`;
      if (right === PASS) box.querySelector('#rmShip').classList.add('lift');
      show();
    };
    // Checks itself: a right answer counts the moment it's typed. A wrong one counts after a short pause (so a
    // kid typing "1" on the way to "10" isn't marked wrong), or right away once it has too many digits. Enter works too.
    let wait = null;
    inp.addEventListener('input', () => {
      inp.value = inp.value.replace(/[^0-9]/g, '');
      clearTimeout(wait);
      const need = String(fact[1]).length;
      if (Number(inp.value) === fact[1] && inp.value.length === need) judge();
      else if (inp.value.length > need) judge();
      else if (inp.value.length === need) wait = setTimeout(judge, 900);
    });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(wait); judge(); } });
    show();
    const loop = () => {
      if (!running) return;
      const left = Math.max(0, endAt - performance.now());
      box.querySelector('#rmTime').style.width = `${left / (secs * 10)}%`;
      box.querySelector('#rmSec').textContent = Math.ceil(left / 1000);
      if (left <= 0 || window.__rmEnd) { window.__rmEnd = 0; return finish(lv); }
      timer = requestAnimationFrame(loop);
    };
    timer = requestAnimationFrame(loop);
  }

  // every answer counts as a math question in the stats and report
  function record(ok) {
    const math = save.math;
    recordResult(math, { skill: 'rocket' }, ok);
    save.stats.questions++; if (ok) save.stats.correct++;
    math.log.push({ t: Date.now(), s: 'rocket', l: R[R.track].level, ok });
    if (math.log.length > 120) math.log.shift();
  }

  function finish(lv) {
    stop();
    const T = R[R.track], L = LETTERS[lv], passed = right >= PASS && T.level === lv;
    const best = T.best[L] || 0, newBest = right > best;
    T.best[L] = Math.max(best, right); T.runs++;
    let pay = right + (passed ? 20 : 0) + (newBest && !passed && best > 0 ? 5 : 0);
    if (passed) T.level = Math.min(TRACKS[R.track].levels.length, lv + 1);
    if (pay) game.addCoins(pay);
    game.sfx && game.sfx(passed ? 'buy' : right ? 'win' : 'lose');
    game.persist();
    const next = TRACKS[R.track].levels[T.level];
    const msg = `<div class="rm-result ${passed ? 'pass' : ''}">
      <div class="rm-big">${passed ? '🚀 BLAST OFF!' : right >= PASS - 4 ? 'So close!' : 'Time!'}</div>
      <div><b>${right}</b> right${wrong ? ` · ${wrong} to practice` : ''} · +${pay} 🪙${newBest && best > 0 ? ' · new best!' : ''}</div>
      ${passed ? `<div>You reached <b>Level ${LETTERS[Math.min(T.level, 25)]}</b>${next ? `: ${esc(next[0])}` : ' — all levels done!'}</div>` : `<div class="muted">Get ${PASS} to move up. You need ${Math.max(0, PASS - right)} more.</div>`}
      ${misses.length ? `<div class="rm-miss">Practice these: ${misses.slice(0, 6).map((m) => `<span class="chip">${esc(m)}</span>`).join(' ')}</div>` : ''}
    </div>`;
    intro(msg);
  }

  intro();
  return { stop };
}
