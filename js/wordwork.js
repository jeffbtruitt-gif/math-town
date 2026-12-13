// WORD WORK: quick English quizzes from Cooper's 3rd-grade class (Dec 2026), played in Spelling School.
//   pos      — parts of speech: tap the noun / verb / adjective / adverb in a sentence
//   factop   — fact or opinion?
//   textfeat — nonfiction text features (heading, caption, label, diagram, map, bold words…)
// A round is 10 questions. save.wordwork = { correct, perfect, sets: { pos: { right, tries } … } }

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const coins = (n) => `<span class="coin-ico">●</span>${n.toLocaleString()}`;
export const WORD_PAY = { right: 4, perfect: 15 };
const ROUND = 10;

// ---------- parts of speech ----------
// {word|n} noun, {word|v} verb, {word|adj} adjective, {word|adv} adverb; untagged words are other kinds
const POS_SENTENCES = [
  'The {happy|adj} {puppy|n} {jumped|v} {high|adv}.', '{Cooper|n} {kicked|v} the {red|adj} {ball|n}.',
  'The {tiny|adj} {fish|n} {swam|v} {quickly|adv}.', 'My {brother|n} {reads|v} {quietly|adv} at {night|n}.',
  'The {tall|adj} {giraffe|n} {ate|v} {green|adj} {leaves|n}.', 'A {cold|adj} {wind|n} {blew|v} {loudly|adv}.',
  'We {built|v} a {huge|adj} {snowman|n}.', 'The {fluffy|adj} {cat|n} {slept|v} {peacefully|adv}.',
  '{Grandma|n} {baked|v} {warm|adj} {cookies|n}.', 'The {bus|n} {stopped|v} {suddenly|adv}.',
  'The {brave|adj} {firefighter|n} {climbed|v} the {ladder|n}.', '{Tucker|n} {laughed|v} {happily|adv} at the {funny|adj} {clown|n}.',
  'The {owl|n} {hooted|v} {softly|adv} in the {dark|adj} {forest|n}.', 'Our {teacher|n} {smiled|v} {kindly|adv}.',
  'The {sleepy|adj} {bear|n} {yawned|v}.', '{Snow|n} {fell|v} {gently|adv} on the {roof|n}.',
  'The {little|adj} {frog|n} {hopped|v} into the {pond|n}.', '{Maya|n} {painted|v} a {beautiful|adj} {picture|n}.',
  'The {rocket|n} {flew|v} {fast|adv} into {space|n}.', 'The {noisy|adj} {crowd|n} {cheered|v} {loudly|adv}.',
  'I {carefully|adv} {carried|v} the {full|adj} {cup|n}.', '{Dad|n} {drove|v} the {big|adj} {truck|n} {slowly|adv}.',
  'The {students|n} {worked|v} {hard|adv} on their {project|n}.', 'A {bright|adj} {star|n} {twinkled|v} in the {sky|n}.',
  'The {playful|adj} {dolphins|n} {splashed|v} {wildly|adv}.', '{Penguins|n} {waddle|v} on the {icy|adj} {shore|n}.',
  'She {sang|v} a {sweet|adj} {song|n} {softly|adv}.', 'The {old|adj} {clock|n} {ticked|v} {steadily|adv}.',
  'The {hungry|adj} {lion|n} {roared|v}.', 'The {kids|n} {sledded|v} {down|adv} the {snowy|adj} {hill|n}.',
];
const POS_NAME = { n: 'noun', v: 'verb', adj: 'adjective', adv: 'adverb' };
const POS_TIP = {
  n: 'A noun names a person, place or thing.', v: 'A verb is an action: something you do.',
  adj: 'An adjective describes a noun (what kind, how many, which one).', adv: 'An adverb tells how, when or where something happens. Many end in -ly.',
};
function parseSentence(s) {
  const out = []; const re = /\{([^|}]+)\|(\w+)\}|([^{\s]+)/g; let m;
  while ((m = re.exec(s))) out.push(m[1] ? { w: m[1], pos: m[2] } : { w: m[3], pos: null });
  return out;
}
function genPos() {
  const toks = parseSentence(pick(POS_SENTENCES));
  const have = [...new Set(toks.filter((t) => t.pos).map((t) => t.pos))];
  const pos = pick(have);
  if (Math.random() < 0.3) { // "what kind of word is …?"
    const t = pick(toks.filter((x) => x.pos));
    return { kind: 'choice', html: sentenceHTML(toks, t), ask: `What kind of word is <b>${esc(t.w)}</b>?`,
      choices: ['noun', 'verb', 'adjective', 'adverb'], answer: POS_NAME[t.pos], tip: POS_TIP[t.pos] };
  }
  return { kind: 'tap', toks, pos, ask: `Tap the <b class="pos-${pos}">${POS_NAME[pos].toUpperCase()}</b>${toks.filter((t) => t.pos === pos).length > 1 ? ' (any one)' : ''}.`, tip: POS_TIP[pos] };
}
// join words with spaces, but keep punctuation tight against the word before it
const joinToks = (parts, toks) => parts.map((h, i) => (i && !/^[.,!?]$/.test(toks[i].w) ? ' ' : '') + h).join('');
const sentenceHTML = (toks, hi) => `<div class="ww-sentence">${joinToks(toks.map((t) => `<span class="${t === hi ? 'hi' : ''}">${esc(t.w)}</span>`), toks)}</div>`;

// ---------- fact or opinion ----------
const FACTS = [
  'A week has seven days.', 'Minnesota has more than 10,000 lakes.', 'Water freezes at 32 degrees Fahrenheit.', 'Spiders have eight legs.',
  'The sun rises in the east.', 'Penguins are birds.', 'Bones help hold up your body.', 'An adult person has 206 bones.',
  'Your skull protects your brain.', 'There are 12 months in a year.', 'The Moon travels around the Earth.', 'A triangle has three sides.',
  'Snowflakes are made of tiny ice crystals.', 'Fish breathe with gills.', 'Mexico is south of the United States.', 'A dime is worth ten cents.',
  'Frogs start life as tadpoles.', 'Plants need water and sunlight to grow.',
];
const OPINIONS = [
  'Pizza is the best food in the world.', 'Winter is the most fun season.', 'Cats are cuter than dogs.', 'Math is the easiest subject.',
  'Blue is the prettiest color.', 'Soccer is more exciting than baseball.', 'Snowmen look silly.', 'Reading is the best way to spend a Saturday.',
  'The Moon looks beautiful tonight.', 'Broccoli tastes yucky.', 'Summer vacation is too short.', 'Penguins are the coolest birds.',
  'Skiing is more fun than sledding.', 'Everyone should have a pet.', 'Rainy days are boring.', 'That was the funniest movie ever.',
  'Board games are better than puzzles.', 'Lakes are nicer than oceans.',
];
function genFactOp() {
  const isFact = Math.random() < 0.5, t = pick(isFact ? FACTS : OPINIONS);
  return { kind: 'choice', html: `<div class="ww-sentence big">“${esc(t)}”</div>`, ask: 'Is this a <b>fact</b> or an <b>opinion</b>?',
    choices: ['Fact', 'Opinion'], answer: isFact ? 'Fact' : 'Opinion',
    tip: isFact ? 'A fact can be checked and proven true.' : 'An opinion tells what someone thinks or feels. Clue words: best, fun, cute, boring, should, beautiful.' };
}

// ---------- nonfiction text features ----------
const FEATURES = {
  heading: 'Big words at the top that tell what a section is about', caption: 'Words under a picture that tell what it shows',
  photograph: 'A real picture that shows what something looks like', label: 'Words that name the parts of a picture or diagram',
  diagram: 'A drawing that shows the parts of something', map: 'A picture that shows where places are',
  'bold words': 'Dark, thick words that are extra important', 'table of contents': 'A list at the front that shows the chapters and page numbers',
  glossary: 'An ABC list at the back that tells what important words mean', index: 'An ABC list at the back that tells which page a topic is on',
};
const PAGE_PARTS = ['heading', 'photograph', 'caption', 'bold words', 'diagram', 'label', 'map'];
function pageHTML(mark) {
  const m = (k, html) => `<div class="tf-part ${k === mark ? 'mark' : ''}">${k === mark ? '<b class="tf-q">?</b>' : ''}${html}</div>`;
  return `<div class="tf-page">
    ${m('heading', '<div class="tf-h">All About Penguins</div>')}
    <div class="tf-cols"><div>
      ${m('photograph', '<div class="tf-photo">🐧🐧<br>🧊🧊🧊</div>')}
      ${m('caption', '<div class="tf-cap">Emperor penguins huddle together to stay warm.</div>')}
      ${m('bold words', '<p class="tf-p">Penguins have <b>flippers</b> instead of wings, so they swim but cannot fly.</p>')}
    </div><div>
      ${m('diagram', `<div class="tf-dia">🐧</div>`)}
      ${m('label', '<div class="tf-lab">← beak · ← flipper · ← feet</div>')}
      ${m('map', '<div class="tf-map">🌍 Antarctica ⬇️</div>')}
    </div></div></div>`;
}
function genTextFeat() {
  if (Math.random() < 0.5) {
    const k = pick(PAGE_PARTS), wrong = shuffle(PAGE_PARTS.filter((x) => x !== k)).slice(0, 3);
    return { kind: 'choice', html: pageHTML(k), ask: 'What is the text feature with the <b>?</b> called?', choices: shuffle([k, ...wrong]), answer: k, tip: `${cap(k)}: ${FEATURES[k].toLowerCase()}.` };
  }
  const keys = Object.keys(FEATURES), k = pick(keys), wrong = shuffle(keys.filter((x) => x !== k)).slice(0, 3);
  return { kind: 'choice', html: `<div class="ww-sentence big">${esc(FEATURES[k])}.</div>`, ask: 'Which text feature is this?', choices: shuffle([k, ...wrong]), answer: k, tip: `${cap(k)}: ${FEATURES[k].toLowerCase()}.` };
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export const QUIZZES = { pos: genPos, factop: genFactOp, textfeat: genTextFeat };

// Runs a 10-question round inside the Spelling School box.
export function openWordQuiz(game, box, set, { header, onBack }) {
  const save = game.save;
  const W = save.wordwork = save.wordwork || { correct: 0, perfect: 0, sets: {} };
  const st = W.sets[set.quiz] = W.sets[set.quiz] || { right: 0, tries: 0 };
  let n = 0, right = 0, earned = 0, q = null, done = false, last = '';
  const next = () => {
    if (n >= ROUND) return finish();
    let tries = 0; do { q = QUIZZES[set.quiz](); } while (JSON.stringify(q.html || q.toks) === last && ++tries < 5);
    last = JSON.stringify(q.html || q.toks); done = false;
    box.innerHTML = `${header()}<div class="ms-body ww">
      <div class="sp-count">${esc(set.title)} · question ${n + 1} of ${ROUND} · ✅ ${right}</div>
      ${q.kind === 'tap' ? `<div class="ww-sentence tap">${joinToks(q.toks.map((t, i) => (/^[\p{L}']+$/u.test(t.w) ? `<button class="ww-word" data-i="${i}">${esc(t.w)}</button>` : `<span>${esc(t.w)}</span>`)), q.toks)}</div>` : q.html}
      <div class="ww-ask">${q.ask}</div>
      ${q.kind === 'choice' ? `<div class="choices">${q.choices.map((c) => `<button class="btn choice" data-v="${esc(c)}">${esc(cap(c))}</button>`).join('')}</div>` : ''}
      <div id="wwFb"></div></div>`;
    box.querySelectorAll('.ww-word').forEach((b) => b.onclick = () => answer(q.toks[+b.dataset.i].pos === q.pos, b));
    box.querySelectorAll('.choice').forEach((b) => b.onclick = () => answer(b.dataset.v === q.answer, b));
  };
  function answer(ok, btn) {
    if (done) return; done = true; n++; st.tries++;
    box.querySelectorAll('.ww-word, .choice').forEach((b) => { b.disabled = true; });
    if (q.kind === 'tap') box.querySelectorAll('.ww-word').forEach((b) => { if (q.toks[+b.dataset.i].pos === q.pos) b.classList.add('right'); });
    else box.querySelectorAll('.choice').forEach((b) => { if (b.dataset.v === q.answer) b.classList.add('right'); });
    const fb = box.querySelector('#wwFb');
    if (ok) {
      right++; st.right++; W.correct++; earned += WORD_PAY.right; game.addCoins(WORD_PAY.right); game.sfx('win');
      fb.innerHTML = `<div class="good">✅ ${pick(['Nice!', 'You got it!', 'Correct!', 'Awesome!'])} +${coins(WORD_PAY.right)}</div><div class="ww-tip">${esc(q.tip)}</div>`;
    } else {
      btn.classList.add('wrong'); game.sfx('lose');
      fb.innerHTML = `<div class="bad">Not quite.${q.kind === 'choice' ? ` It's <b>${esc(cap(q.answer))}</b>.` : ' The green words are the answer.'}</div><div class="ww-tip">${esc(q.tip)}</div>`;
    }
    game.persist();
    const row = document.createElement('div'); row.className = 'next-row';
    row.innerHTML = `<button class="btn big" id="wwNext">${n < ROUND ? 'Next ➜' : 'See my score ➜'}</button>`;
    fb.appendChild(row); row.querySelector('#wwNext').onclick = next; setTimeout(() => row.querySelector('#wwNext')?.focus(), 30);
  }
  function finish() {
    const perfect = right === ROUND;
    if (perfect) { earned += WORD_PAY.perfect; game.addCoins(WORD_PAY.perfect); W.perfect++; game.sfx('win'); }
    game.persist();
    box.innerHTML = `${header()}<div class="ms-body sp-done">
      <h2>${perfect ? '🏆 Perfect round!' : '📝 Round done!'}</h2>
      <p class="sp-score">${right} of ${ROUND} right · earned ${coins(earned)}</p>
      <div class="next-row"><button class="btn big" id="wwAgain">Play again</button><button class="btn ghost" id="wwBack">Back</button></div></div>`;
    box.querySelector('#wwAgain').onclick = () => { n = 0; right = 0; earned = 0; next(); };
    box.querySelector('#wwBack').onclick = onBack;
  }
  next();
}
