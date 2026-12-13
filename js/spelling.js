// Spelling School: hear a word, type it, earn coins. Works like the family's Spanish-Spelling app:
// a big 🔊 button reads the word aloud (it also plays by itself when the word comes up), the player types it with
// the real keyboard or the on-screen one, wrong letters show up in red, and missed words come back at the end.
//
// The words come from this week's newsletter. The weekly newsletter job publishes spelling-words.json next to
// its index.html; we read that, falling back to the copy in this repo (spelling/words.json). Only one week is
// ever in the file, so only the current week's words are in the game.
import { openModal, closeModal, toast } from './ui.js';
import { tagActivity } from './activity.js';
import { PRACTICE_SETS } from './practice-sets.js';
import { openWordQuiz, WORD_PAY } from './wordwork.js';

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const coins = (n) => `<span class="coin-ico">●</span>${n.toLocaleString()}`;

export const SPELL_PAY = { first: 10, repeat: 3, perfect: 20 }; // first right answer of the day / after that / perfect round

const SOURCES = [
  'https://jeffbtruitt-gif.github.io/Kids-School-Weekly-Newsletter/spelling-words.json',
  'https://raw.githubusercontent.com/jeffbtruitt-gif/Kids-School-Weekly-Newsletter/main/spelling-words.json',
  'spelling/words.json',
];
let wordsPromise = null;
// Read every source and keep the newest week (the newsletter's copy normally wins).
export function loadSpellingWords(force = false) {
  if (wordsPromise && !force) return wordsPromise;
  wordsPromise = Promise.all(SOURCES.map((u) => fetch(u, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)))
    .then((all) => {
      // the newest week wins, even if it has no words (then the game says so rather than reusing an old week)
      const good = all.filter((d) => d && Array.isArray(d.lists));
      good.sort((a, b) => String(b.weekOf || '').localeCompare(String(a.weekOf || '')));
      const d = good[0];
      if (d) d.lists = d.lists.filter((l) => Array.isArray(l.words) && l.words.length);
      return d && d.lists.length ? d : null;
    });
  return wordsPromise;
}

// Which list belongs to this player: by name first (Cooper / Tucker), then by math grade.
function pickList(data, game) {
  const name = String(game.profile?.name || '').trim().toLowerCase();
  const byName = data.lists.find((l) => l.kid && name && (name === l.kid.toLowerCase() || name.startsWith(l.kid.toLowerCase())));
  if (byName) return byName;
  const grade = game.save?.math?.grade === 1 ? 1 : 3;
  return data.lists.find((l) => Number(l.grade) === grade) || data.lists[0];
}


// ---------- Study first: 3rd grade must practice the week's spelling words before the Moon (Jeff, Dec 13 2026) ----------
// A whole round of this week's list, with at least half the words right, counts as studying that day. Until the player has studied on 3 different days
// in the week, the Moon Mission is locked each day until that day's round is done; after 3 days it stays open.
// Only when this week's words are out (the newsletter's week, from the Friday before through that Sunday).
export const STUDY_DAYS = 3;
const isoDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function studyDays(S, weekOf) {
  S.study = S.study && S.study.week === weekOf ? S.study : { week: weekOf, days: [] };
  return S.study.days;
}
const isGated = (game) => (game.save?.math?.grade ?? 3) !== 1; // 3rd grade (Cooper); 1st grade isn't gated
export async function spellingGate(game) {
  const open = { locked: false };
  if (!isGated(game)) return open;
  const data = await loadSpellingWords();
  if (!data || !data.weekOf) return open;
  const name = String(game.profile?.name || '').trim().toLowerCase();
  const list = data.lists.find((l) => l.kid && name && name.startsWith(l.kid.toLowerCase())) || data.lists.find((l) => Number(l.grade) === 3);
  if (!list) return open; // no 3rd-grade words this week
  const mon = new Date(data.weekOf + 'T12:00'), now = new Date();
  const from = new Date(mon.getTime() - 3 * 864e5), to = new Date(mon.getTime() + 7 * 864e5);
  if (now < from || now >= to) return open; // words are for another week (a break, or no newsletter yet)
  const S = game.save.spelling = game.save.spelling || { correct: 0, perfect: 0, paid: {} };
  const days = studyDays(S, data.weekOf), today = isoDay();
  const studiedToday = days.includes(today), done = days.length;
  return { locked: done < STUDY_DAYS && !studiedToday, done, studiedToday, need: STUDY_DAYS, label: data.label || '' };
}

// ---------- speech ----------
// Voices: the browser's built-in ones vary a lot by device. Rank the natural-sounding ones first, skip the
// novelty voices, and let the player pick (remembered per language on this device).
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|grandma|grandpa|eddy|flo\b|reed|rocko|sandy|shelley|hysterical|deranged/i;
const voiceScore = (v) => {
  const n = v.name || ''; let s = 0;
  if (NOVELTY.test(n)) s -= 100;
  if (/ava.*natural|natural.*ava/i.test(n) && /en-us/i.test(v.lang)) s += 200; // the family's pick: Microsoft Ava Online (Natural)
  if (/natural/i.test(n) && /dalia|jorge|es-mx/i.test(n + v.lang)) s += 120; // the matching Microsoft voices for Spanish
  if (/natural|neural|premium|enhanced|siri/i.test(n)) s += 40;
  if (/google/i.test(n)) s += 30;
  if (/online/i.test(n)) s += 20;
  if (/samantha|ava|allison|aria|jenny|zoe|evan|nathan|joelle|paulina|monica|sabina|dalia|jorge/i.test(n)) s += 15;
  if (/espeak|compact/i.test(n)) s -= 30;
  if (/en-us|es-mx|es-us|es-419/i.test(v.lang)) s += 5;
  return s;
};
const VKEY = (base) => 'mathtown.voice.' + base;
export const voicesFor = (lang) => {
  const base = lang.slice(0, 2).toLowerCase();
  const vs = window.speechSynthesis ? speechSynthesis.getVoices() : [];
  return vs.filter((v) => (v.lang || '').toLowerCase().replace('_', '-').startsWith(base)).sort((a, b) => voiceScore(b) - voiceScore(a));
};
const voiceFor = (lang) => {
  const list = voicesFor(lang), base = lang.slice(0, 2).toLowerCase();
  let chosen = null; try { chosen = localStorage.getItem(VKEY(base)); } catch {}
  return (chosen && list.find((v) => v.name === chosen)) || list[0] || null;
};
const setVoice = (lang, name) => { try { localStorage.setItem(VKEY(lang.slice(0, 2).toLowerCase()), name); } catch {} };
function say(word, lang, slow, btn) {
  if (!window.speechSynthesis) { toast('🔇 This browser can\'t read words aloud. Try Chrome or Safari.'); return; }
  speechSynthesis.cancel();
  setTimeout(() => {
    const u = new SpeechSynthesisUtterance(word);
    const v = voiceFor(lang);
    u.lang = v ? v.lang : lang; if (v) u.voice = v;
    u.rate = slow ? 0.65 : 0.9; // near-normal speed keeps the sounds natural; slow only stretches a little
    if (btn) { u.onstart = () => btn.classList.add('spk'); u.onend = u.onerror = () => btn.classList.remove('spk'); }
    speechSynthesis.speak(u);
  }, 60);
}

const norm = (s) => s.trim().toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ');
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

export function openSpellingSchool(game, station) {
  const save = game.save;
  save.spelling = save.spelling || { paid: {}, day: '', correct: 0, perfect: 0 };
  const S = save.spelling;
  if (S.day !== todayKey()) { S.day = todayKey(); S.paid = {}; } // full pay again each new day
  let data = null, list = null, queue = [], idx = 0, typed = '', good = [], bad = [], retried = new Set(), earned = 0, busy = false, slow = false;

  const card = openModal(`<div id="sp" class="spell"></div>`, { wide: true, onClose: () => { if (window.speechSynthesis) speechSynthesis.cancel(); document.removeEventListener('keydown', onKey, true); game.persist(); } });
  tagActivity(card, 'spell');
  const box = $('#sp', card);
  const isEs = () => (list?.lang || 'en').startsWith('es');
  const muted = () => !!(game.isMuted && game.isMuted());
  // Sound matters here (the words are read aloud), so the pop-up has its own sound switch, and a banner when it's off.
  const header = () => `
    <div class="ms-head" style="--sc:${station.color}">
      <div><span class="ms-icon">${station.icon}</span> <b>${esc(station.name)}</b></div>
      <div class="ms-meta">${data ? `${esc(data.label || 'This week')}` : ''} · Wallet ${coins(save.coins)}
        <button class="sp-sound ${muted() ? 'off' : ''}" id="spSound" title="${muted() ? 'Turn sound on' : 'Turn sound off'}">${muted() ? '🔇 Sound off' : '🔊 Sound on'}</button></div>
    </div>
    ${muted() ? `<div class="sp-muted">🔇 Sound is off, so you won't hear the words. <button class="btn" id="spUnmute">🔊 Turn sound on</button></div>` : ''}`;
  const toggleSound = (on) => {
    game.setMuted && game.setMuted(!on);
    const t = box.querySelector('.ms-head'), banner = box.querySelector('.sp-muted');
    if (banner) banner.remove();
    const b = $('#spSound', box);
    if (b) { b.classList.toggle('off', !on); b.textContent = on ? '🔊 Sound on' : '🔇 Sound off'; b.title = on ? 'Turn sound off' : 'Turn sound on'; }
    if (!on && t) t.insertAdjacentHTML('afterend', `<div class="sp-muted">🔇 Sound is off, so you won't hear the words. <button class="btn" id="spUnmute">🔊 Turn sound on</button></div>`);
    if (on && queue[idx] && $('#hear', box)) say(queue[idx], list.lang || 'en-US', slow, $('#hear', box));
  };
  box.addEventListener('click', (e) => {
    if (e.target.closest('#spUnmute')) toggleSound(true);
    else if (e.target.closest('#spSound')) toggleSound(muted());
  });
  const spoken = (w) => (list && list.type === 'contractions' ? list.parts[w].replace(' + ', ' ') : w);
  const speak = (word, lang, sl, btn) => {
    word = spoken(word);
    if (muted()) { // don't read it out while the game is muted; point at the switch instead
      const banner = box.querySelector('.sp-muted');
      if (banner) { banner.classList.remove('flash'); void banner.offsetWidth; banner.classList.add('flash'); }
      return;
    }
    say(word, lang, sl, btn);
  };

  box.innerHTML = `${header()}<div class="ms-body"><p class="sp-wait">📚 Getting this week's spelling words…</p></div>`;
  let allLists = [];
  loadSpellingWords().then((d) => {
    data = d || { weekOf: 'none', label: 'Practice', lists: [] };
    allLists = [...data.lists, ...PRACTICE_SETS];
    list = data.lists.length ? pickList(data, game) : PRACTICE_SETS[0];
    showStart();
  });

  function showStart() {
    const tabs = allLists.length > 1 ? `<div class="sp-tabs">${allLists.map((l, i) => `<button class="btn ${l === list ? '' : 'ghost'}" data-l="${i}">${l.type ? '✍️ ' : ''}${esc(l.kid || l.title)}</button>`).join('')}</div>` : '';
    const isC = list.type === 'contractions';
    const n = list.words.length;
    box.innerHTML = `${header()}
      <div class="ms-body sp-start">
        ${tabs}
        <div class="skill-tag">${esc(list.type ? 'Practice' + (list.note ? ' · ' + list.note : '') : list.kid ? `${list.kid}'s words` : 'Spelling words')}${list.test ? ` · test ${esc(list.test)}` : ''}</div>
        <h2>${esc(list.title || 'Spelling words')}</h2>
        ${list.type === 'quiz' ? `<p>${esc(list.intro || '')}</p><p class="sp-pay">10 questions. Each right answer earns ${coins(WORD_PAY.right)}, and a perfect round adds ${coins(WORD_PAY.perfect)}.</p>` : isC ? `<p>${n} contractions. You'll see two words, like <b>do + not</b>. Squish them into one word and type it: <b>don't</b>. Don't forget the apostrophe <b class="sp-apos">'</b> where letters were taken out!</p>`
          : `<p>${n} word${n === 1 ? '' : 's'}${isEs() ? ' en español' : ''}. Tap <b>🔊</b> to hear each word, then type it.</p>`}
        ${!data.lists.length ? '<p class="sp-pay">This week\'s spelling words aren\'t out yet. They come from the weekly school newsletter.</p>' : ''}
        ${list.type === 'quiz' ? '' : `<p class="sp-pay">Each word right earns ${coins(SPELL_PAY.first)} the first time today (${coins(SPELL_PAY.repeat)} after that), and a perfect round adds ${coins(SPELL_PAY.perfect)}.</p>`}
        <div class="next-row"><button class="btn big" id="go">${list.type === 'quiz' ? "Let's go ➜" : 'Start spelling ➜'}</button>${list.bonus && list.bonus.length ? `<button class="btn ghost" id="bonus">Bonus words (${list.bonus.length})</button>` : ''}</div>
      </div>`;
    box.querySelectorAll('[data-l]').forEach((b) => b.onclick = () => { list = allLists[+b.dataset.l]; showStart(); });
    $('#go', box).onclick = () => (list.type === 'quiz' ? openWordQuiz(game, box, list, { header, onBack: showStart }) : start(list.words));
    const bb = $('#bonus', box); if (bb) bb.onclick = () => start(list.bonus);
    setTimeout(() => $('#go', box)?.focus(), 30);
  }

  let fullRound = false;
  function start(words) {
    fullRound = !list.type && words === list.words; // a whole round of this week's list counts as studying today
    queue = shuffle(words.slice()); idx = 0; good = []; bad = []; retried = new Set(); earned = 0; results.length = 0;
    document.removeEventListener('keydown', onKey, true);
    document.addEventListener('keydown', onKey, true);
    showWord();
  }

  const KEYS_EN = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  function showWord() {
    typed = ''; busy = false;
    const total = queue.length;
    box.innerHTML = `${header()}
      <div class="ms-body sp-quiz">
        <div class="sp-dots">${queue.map(() => '<span></span>').join('')}</div>
        <div class="sp-count">Word ${idx + 1} of ${total}</div>
        <div class="sp-hear-row"><button class="sp-hear" id="hear" title="Hear the word">🔊</button><button class="btn ghost small" id="slow">🐢 Slower</button><button class="btn ghost small" id="voiceBtn">🎙️ Voice</button></div>
        ${list.type === 'contractions' ? `<div class="sp-parts">${esc(list.parts[queue[idx]])} = ?</div>` : ''}
        <div class="sp-voicename" id="voiceName"></div>
        <div class="sp-voices" id="voices" hidden></div>
        <div class="sp-typed" id="typed"></div>
        <div class="sp-kbd" id="kbd">
          ${(isEs() ? [...KEYS_EN.slice(0, 2), KEYS_EN[2] + 'ñ'] : KEYS_EN).map((r) => `<div class="krow">${[...r].map((k) => `<button class="key" data-k="${k}">${k}</button>`).join('')}</div>`).join('')}
          ${isEs() ? `<div class="krow">${[...'áéíóúü'].map((k) => `<button class="key acc" data-k="${k}">${k}</button>`).join('')}</div>` : ''}
          <div class="krow">${isEs() ? '' : `<button class="key" data-k="'" title="Apostrophe">'</button>`}<button class="key wide" data-k="DEL">⌫ Delete</button><button class="key wide" data-k=" ">space</button><button class="key wide ok" data-k="OK">Check ✓</button></div>
        </div>
        <div id="feedback"></div>
      </div>`;
    // the dots: green for words already right, red for misses, outlined for this one
    const dots = box.querySelectorAll('.sp-dots span');
    dots.forEach((d, i) => { d.className = i < idx ? (results[i] ? 'c' : 'w') : i === idx ? 'cur' : ''; });
    renderTyped();
    const hear = $('#hear', box);
    hear.onclick = () => speak(queue[idx], list.lang || 'en-US', slow, hear);
    $('#slow', box).onclick = (e) => { slow = !slow; e.currentTarget.classList.toggle('on', slow); speak(queue[idx], list.lang || 'en-US', slow, hear); };
    box.querySelectorAll('.key').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('pressed'); setTimeout(() => b.classList.remove('pressed'), 130); press(b.dataset.k); }));
    const lang = list.lang || 'en-US', vn = $('#voiceName', box);
    const showName = () => { const v = voiceFor(lang); vn.textContent = v ? `Voice: ${v.name}` : ''; };
    showName(); if (window.speechSynthesis) speechSynthesis.onvoiceschanged = showName;
    $('#voiceBtn', box).onclick = () => {
      const panel = $('#voices', box);
      if (!panel.hidden) { panel.hidden = true; return; }
      const vs = voicesFor(lang), cur = voiceFor(lang);
      panel.innerHTML = vs.length ? `<div class="sp-vhead">Tap ▶ to hear each voice say the word, then pick the clearest. (${vs.length} on this device)</div>` + vs.map((v, i) => `
        <div class="sp-vrow${cur && v.name === cur.name ? ' on' : ''}" data-i="${i}">
          <button class="btn small vplay" data-i="${i}">▶</button>
          <span class="vname">${v.name}<small>${v.lang}${v.localService ? '' : ' · online'}</small></span>
          <button class="btn small ghost vuse" data-i="${i}">${cur && v.name === cur.name ? '✓ Using' : 'Use this'}</button>
        </div>`).join('') : '<div class="sp-vhead">This browser has no voices for this language.</div>';
      panel.hidden = false;
      panel.querySelectorAll('.vplay').forEach((b) => b.onclick = () => {
        const v = vs[+b.dataset.i]; speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(spoken(queue[idx])); u.voice = v; u.lang = v.lang; u.rate = slow ? 0.65 : 0.9; speechSynthesis.speak(u);
      });
      panel.querySelectorAll('.vuse').forEach((b) => b.onclick = () => {
        setVoice(lang, vs[+b.dataset.i].name); showName(); panel.hidden = true; $('#voiceBtn', box).click(); // redraw with the new pick
      });
    };
    setTimeout(() => speak(queue[idx], list.lang || 'en-US', slow, hear), 350); // reads the word out by itself
  }
  const results = []; // per position in the queue: true = right first go

  function renderTyped() {
    const el = $('#typed', box); if (!el) return;
    el.innerHTML = typed.length ? [...typed].map((c) => (c === ' ' ? '<span class="tl sp"></span>' : `<span class="tl">${esc(c)}</span>`)).join('') : '<span class="sp-ph">Type the word…</span>';
  }
  function press(k) {
    if (busy) return;
    if (k === 'DEL') typed = typed.slice(0, -1);
    else if (k === 'OK') return check();
    else if (typed.length < 40) typed += k;
    renderTyped();
  }
  function onKey(e) {
    if (!$('#typed', box)) return; // only while a word is up
    if (e.key === 'Escape') return; // the modal closes itself
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Backspace') { e.preventDefault(); press('DEL'); }
    else if (e.key === 'Enter') { e.preventDefault(); if (busy) $('#nextW', box)?.click(); else press('OK'); }
    else if (e.key === ' ') { e.preventDefault(); if (!busy) press(' '); }
    else if (/^[\p{L}'’-]$/u.test(e.key)) { e.preventDefault(); press(e.key === '’' ? "'" : e.key.toLowerCase()); }
  }

  function check() {
    if (!typed.trim() || busy) return;
    busy = true;
    const word = queue[idx], ok = norm(typed) === norm(word);
    const tiles = box.querySelectorAll('#typed .tl');
    const w = [...norm(word)];
    tiles.forEach((t, i) => setTimeout(() => t.classList.add([...typed][i]?.toLowerCase() === w[i] ? 'c' : 'w'), i * 40));
    const fb = $('#feedback', box);
    results[idx] = ok;
    if (ok) {
      good.push(word);
      const key = `${list.type ? 'practice' : data.weekOf}|${list.kid}|${word}`;
      const pay = S.paid[key] ? SPELL_PAY.repeat : SPELL_PAY.first;
      S.paid[key] = true; S.correct = (S.correct || 0) + 1;
      earned += pay; game.addCoins(pay); game.sfx('win');
      fb.innerHTML = `<div class="good">✅ ${esc(pick(isEs() ? ['¡Excelente!', '¡Muy bien!', '¡Perfecto!'] : ['Great spelling!', 'You got it!', 'Perfect!', 'Awesome!']))} +${coins(pay)}</div>`;
    } else {
      bad.push(word); game.sfx('lose');
      fb.innerHTML = `<div class="bad">Not quite. ${list.type === 'contractions' ? `${esc(list.parts[word])} → ` : "It's spelled "}<b class="sp-word">${esc(word)}</b>
        <div class="sp-diff">You typed: ${diffHTML(typed, word)}</div></div>`;
      if (!retried.has(word)) { retried.add(word); queue.push(word); } // one more try at the end
    }
    game.persist();
    const row = document.createElement('div'); row.className = 'next-row';
    row.innerHTML = `<button class="btn big" id="nextW">${idx + 1 < queue.length ? 'Next word ➜' : 'See my score ➜'}</button>${ok ? '' : `<button class="btn ghost" id="again">🔊 Hear it again</button>`}`;
    fb.appendChild(row);
    $('#nextW', row).onclick = () => { idx++; if (idx < queue.length) showWord(); else finish(); };
    const ag = $('#again', row); if (ag) ag.onclick = () => speak(word, list.lang || 'en-US', true);
    setTimeout(() => $('#nextW', row)?.focus(), 30);
  }

  function finish() {
    document.removeEventListener('keydown', onKey, true);
    const firstTry = new Set(); const missed = new Set(bad);
    for (const w of good) if (!missed.has(w)) firstTry.add(w);
    const unique = new Set(queue).size, perfect = missed.size === 0;
    if (perfect) { earned += SPELL_PAY.perfect; game.addCoins(SPELL_PAY.perfect); S.perfect = (S.perfect || 0) + 1; game.sfx('win'); toast(`🏆 Perfect spelling! +${SPELL_PAY.perfect} coins`, 'gold'); }
    if (fullRound && new Set(good).size >= unique / 2) { // counts as studying if at least half the words came out right (no button-mashing)
      const days = studyDays(S, data.weekOf), was = days.length, today = isoDay();
      if (!days.includes(today)) days.push(today);
      if (days.length > was && isGated(game)) toast(days.length >= STUDY_DAYS ? `📚 ${STUDY_DAYS} study days this week! The Moon is open all week. 🚀` : `📚 Spelling done for today (${days.length} of ${STUDY_DAYS} days). The Moon is unlocked for today! 🚀`, 'gold');
    }
    game.persist();
    box.innerHTML = `${header()}
      <div class="ms-body sp-done">
        <h2>${perfect ? '🏆 Perfect round!' : '📝 Round done!'}</h2>
        <p class="sp-score">${firstTry.size} of ${unique} right on the first try · earned ${coins(earned)}</p>
        <div class="sp-lists">
          <div><h4>✅ Got them</h4>${[...firstTry].map((w) => `<span class="chip c">${esc(w)}</span>`).join('') || '<i>—</i>'}</div>
          <div><h4>🔁 Keep practicing</h4>${[...missed].map((w) => `<span class="chip w">${esc(w)}</span>`).join('') || '<i>None! 🎉</i>'}</div>
        </div>
        <div class="next-row">
          ${missed.size ? `<button class="btn big" id="redo">Practice the missed words</button>` : ''}
          <button class="btn ${missed.size ? 'ghost' : 'big'}" id="again">Play again</button>
          <button class="btn ghost" id="leave">Back to driving</button>
        </div>
      </div>`;
    const r = $('#redo', box); if (r) r.onclick = () => start([...missed]);
    $('#again', box).onclick = showStart;
    $('#leave', box).onclick = closeModal;
  }
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];
function diffHTML(t, c) {
  const a = [...norm(t)], b = [...norm(c)];
  let h = '';
  for (let i = 0; i < Math.max(a.length, b.length); i++) h += `<span class="${a[i] === b[i] ? 'ok' : 'no'}">${esc(a[i] || '_')}</span>`;
  return h;
}
