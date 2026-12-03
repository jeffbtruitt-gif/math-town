// Math Town problem generator.
// Equations follow the Hands-On Equations progression: a pawn is x,
// a number cube is a constant, and every answer is a whole number.

const rand = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

export const EQ_LEVELS = [
  null,
  { name: 'Pictures', desc: 'Pawns and cubes on the scale' },
  { name: 'Pawns on both sides', desc: '3x = x + 4' },
  { name: 'Combining like terms', desc: 'x + 2 + 2x = x + 10' },
  { name: 'Bigger numbers', desc: 'x + 2x + 14 = 5x + 2' },
  { name: 'Subtracting pawns', desc: '5x − 3x + x + 8 = 2x + 1 + x + x' },
  { name: 'Parentheses', desc: '2(3x + 1) = x + 22' },
];
export const MAX_EQ_LEVEL = 6;

export const SKILLS = {
  eq:     { name: 'Equations' },
  word:   { name: 'Word problems' },
  mult:   { name: 'Multiplication' },
  div:    { name: 'Division with remainders' },
  frac:   { name: 'Fractions' },
  area:   { name: 'Area and perimeter' },
  change: { name: 'Making change' },
};
export const OTHER_SKILLS = ['word', 'mult', 'div', 'frac', 'area', 'change'];

// ---------- Equations ----------
// A side is a list of terms: {t:'x', c} pawns (c may be negative only at level 5),
// {t:'n', v} a constant, {t:'p', k, inner:[terms]} k(...) at level 6.

function sideValue(terms, x) {
  let s = 0;
  for (const t of terms) {
    if (t.t === 'x') s += t.c * x;
    else if (t.t === 'n') s += t.v;
    else if (t.t === 'p') s += t.k * sideValue(t.inner, x);
  }
  return s;
}
export function simplifySide(terms) {
  let a = 0, b = 0;
  for (const t of terms) {
    if (t.t === 'x') a += t.c;
    else if (t.t === 'n') b += t.v;
    else if (t.t === 'p') { const s = simplifySide(t.inner); a += t.k * s.a; b += t.k * s.b; }
  }
  return { a, b };
}

function termText(t, first) {
  if (t.t === 'x') {
    const mag = Math.abs(t.c);
    const body = (mag === 1 ? '' : mag) + 'x';
    if (first) return (t.c < 0 ? '−' : '') + body;
    return (t.c < 0 ? ' − ' : ' + ') + body;
  }
  if (t.t === 'n') return (first ? '' : ' + ') + t.v;
  if (t.t === 'p') return (first ? '' : ' + ') + t.k + '(' + sideText(t.inner) + ')';
  return '';
}
export function sideText(terms) {
  if (!terms.length) return '0';
  return terms.map((t, i) => termText(t, i === 0)).join('');
}

// Split n into k positive parts.
function splitPositive(n, k) {
  if (k <= 1 || n < k) return [n];
  const cuts = new Set();
  while (cuts.size < k - 1) cuts.add(rand(1, n - 1));
  const sorted = [...cuts].sort((p, q) => p - q);
  const parts = [];
  let prev = 0;
  for (const c of sorted) { parts.push(c - prev); prev = c; }
  parts.push(n - prev);
  return parts;
}

// Build the terms for a side with a pawns and constant b.
function buildSide(a, b, { splitX = 1, splitN = 1, negative = false } = {}) {
  // Units keep "5x − 3x" together so a subtraction always follows a bigger group.
  const units = [];
  if (a > 0) {
    if (negative) {
      const m = rand(1, 3), g = rand(1, Math.min(3, a));
      units.push([{ t: 'x', c: m + g }, { t: 'x', c: -m }]);
      if (a - g > 0) for (const p of splitPositive(a - g, Math.min(splitX, a - g))) units.push([{ t: 'x', c: p }]);
    } else {
      for (const p of splitPositive(a, Math.min(splitX, a))) units.push([{ t: 'x', c: p }]);
    }
  }
  if (b > 0) for (const p of splitPositive(b, Math.min(splitN, b))) units.push([{ t: 'n', v: p }]);
  return shuffle(units).flat();
}

function equationFromSimplified(level, x, a, b, c, d) {
  let left, right;
  if (level <= 2) {
    left = buildSide(a, b); right = buildSide(c, d);
    // Pictures put pawns first, then cubes.
    const order = (ts) => ts.slice().sort((p, q) => (p.t === 'x' ? 0 : 1) - (q.t === 'x' ? 0 : 1));
    left = order(left); right = order(right);
  } else if (level === 3) {
    left = buildSide(a, b, { splitX: 2, splitN: 1 });
    right = buildSide(c, d, { splitX: rand(1, 2), splitN: 1 });
  } else if (level === 4) {
    left = buildSide(a, b, { splitX: rand(2, 3), splitN: rand(1, 2) });
    right = buildSide(c, d, { splitX: rand(1, 2), splitN: 1 });
  } else if (level === 5) {
    left = buildSide(a, b, { splitX: 2, splitN: 1, negative: true });
    right = buildSide(c, d, { splitX: rand(1, 3), splitN: 1 });
  }
  return { left, right };
}

export function genEquation(level) {
  level = Math.max(1, Math.min(MAX_EQ_LEVEL, level));
  for (let tries = 0; tries < 200; tries++) {
    const x = level <= 2 ? rand(1, 9) : rand(1, 10);
    let a, b, c, d, left, right;
    if (level === 6) {
      const k = rand(2, 3);
      const p = rand(1, 3), q = rand(0, 4);
      const extra = Math.random() < 0.35 ? rand(1, 5) : 0;
      a = k * p; b = k * q + extra;
      c = rand(0, Math.max(0, a - 1));
      d = (a - c) * x + b;
      if (d > 40 || d < 1) continue;
      left = [{ t: 'p', k, inner: q > 0 ? [{ t: 'x', c: p }, { t: 'n', v: q }] : [{ t: 'x', c: p }] }];
      if (extra) left.push({ t: 'n', v: extra });
      right = buildSide(c, d, { splitX: rand(1, 2), splitN: 1 });
      if (Math.random() < 0.5) [left, right] = [right, left], [a, b, c, d] = [c, d, a, b];
    } else {
      const maxA = level === 1 ? 3 : level === 2 ? 4 : 5;
      a = rand(1, maxA);
      c = level === 1 ? 0 : rand(level === 2 ? 1 : 0, maxA);
      if (level === 1 && Math.random() < 0.3) { c = rand(1, 3); }
      if (a === c) continue;
      if (a < c) [a, c] = [c, a];
      const maxB = level <= 2 ? 10 : level === 3 ? 12 : 20;
      b = rand(0, maxB);
      d = (a - c) * x + b;
      const maxD = level <= 2 ? 20 : level === 3 ? 30 : 40;
      if (d > maxD || (b === 0 && d === 0)) continue;
      if (level === 4 && Math.max(b, d) < 10) continue;
      if (level === 5 && a < 2) continue;
      ({ left, right } = equationFromSimplified(level, x, a, b, c, d));
      if (Math.random() < 0.5 && level >= 2) [left, right] = [right, left], [a, b, c, d] = [c, d, a, b];
    }
    // Sanity: both sides equal at x, and only at x.
    const sl = simplifySide(left), sr = simplifySide(right);
    if (sl.a === sr.a) continue;
    if (sideValue(left, x) !== sideValue(right, x)) continue;
    const check = sideValue(left, x);
    return {
      skill: 'eq', level, x, left, right,
      simple: { a: sl.a, b: sl.b, c: sr.a, d: sr.b },
      text: sideText(left) + ' = ' + sideText(right),
      answerType: 'number', answer: x, checkValue: check,
      picture: level <= 2,
      explain: explainEquation(sl, sr, x),
    };
  }
  // Fallback that always works.
  return genEquation(1);
}

export function explainEquation(sl, sr, x) {
  let { a, b } = sl; let c = sr.a, d = sr.b;
  const steps = [];
  const fmt = (p, q) => (p ? (p === 1 ? 'x' : p + 'x') : '') + (p && q ? ' + ' : '') + (q || !p ? q : '');
  steps.push(`Start: ${fmt(a, b)} = ${fmt(c, d)}`);
  const m = Math.min(a, c);
  if (m > 0) { a -= m; c -= m; steps.push(`Take ${m === 1 ? '1 pawn' : m + ' pawns'} off both sides: ${fmt(a, b)} = ${fmt(c, d)}`); }
  const n = Math.min(b, d);
  if (n > 0) { b -= n; d -= n; steps.push(`Take ${n} off both sides: ${fmt(a, b)} = ${fmt(c, d)}`); }
  const pawns = a || c, total = a ? d : b;
  if (pawns > 1) steps.push(`${pawns} pawns = ${total}, so each pawn is ${total} ÷ ${pawns} = ${x}`);
  steps.push(`x = ${x}`);
  return steps;
}

// ---------- Other skills ----------
// tier 1..3 scales difficulty with the player's equation level.

const NAMES = ['Cooper', 'Tucker', 'Maya', 'Leo', 'Ava', 'Sam', 'Nora', 'Eli', 'Zoe', 'Max'];

function genWord(tier) {
  const x = rand(2, tier >= 2 ? 12 : 9);
  const name = pick(NAMES);
  const templates = [
    () => { const a = rand(2, 4), b = rand(1, 9); return {
      prompt: `${name} has ${a} boxes of toy cars with the same number in each box, plus ${b} loose cars. That is ${a * x + b} cars in all. How many cars are in each box?`,
      eq: `${a}x + ${b} = ${a * x + b}` }; },
    () => { const a = rand(2, 4), b = rand(2, 9); return {
      prompt: `A pickup costs ${a} times as much as a go-kart, plus ${b} coins. The pickup costs ${a * x + b} coins. How many coins is the go-kart?`,
      eq: `${a}x + ${b} = ${a * x + b}` }; },
    () => { const a = rand(3, 5), c = rand(1, a - 1), b = rand(1, 8); const d = (a - c) * x + b; return {
      prompt: `${name} has ${a} bags of marbles and ${b} extra marbles. A friend has ${c} bag${c > 1 ? 's' : ''} and ${d} extra marbles. Every bag holds the same number, and they have the same total. How many marbles are in one bag?`,
      eq: `${a}x + ${b} = ${c}x + ${d}` }; },
    () => { const a = rand(2, 3), q = rand(1, 4); const total = a * (x + q); return {
      prompt: `Each of ${a} friends has some coins plus ${q} bonus coins. Together they have ${total} coins. How many coins did each friend have before the bonus?`,
      eq: `${a}(x + ${q}) = ${total}` }; },
  ];
  const t = pick(tier >= 2 ? templates : templates.slice(0, 2))();
  return { skill: 'word', prompt: t.prompt, answerType: 'number', answer: x,
    explain: [`Write it as an equation: ${t.eq}`, `Solve it like the scale: x = ${x}`] };
}

function genMult(tier) {
  let a, b;
  if (tier === 1) { a = rand(12, 99); b = rand(3, 9); }
  else if (tier === 2) { a = rand(102, 999); b = rand(3, 9); }
  else { a = rand(12, 49); b = rand(11, 29); }
  return { skill: 'mult', prompt: `${a} × ${b} = ?`, answerType: 'number', answer: a * b,
    explain: tier === 3
      ? [`${a} × ${Math.floor(b / 10) * 10} = ${a * Math.floor(b / 10) * 10}`, `${a} × ${b % 10} = ${a * (b % 10)}`, `Add them: ${a * b}`]
      : [`Break ${a} into ${a - (a % 10)} + ${a % 10}`, `${a - (a % 10)} × ${b} = ${(a - (a % 10)) * b}`, `${a % 10} × ${b} = ${(a % 10) * b}`, `Add them: ${a * b}`] };
}

function genDiv(tier) {
  const dv = rand(3, 9);
  const q = tier === 1 ? rand(3, 12) : tier === 2 ? rand(12, 40) : rand(25, 99);
  const r = rand(1, dv - 1);
  const n = dv * q + r;
  return { skill: 'div', prompt: `${n} ÷ ${dv} = ? R ?`, answerType: 'remainder', answer: { q, r },
    explain: [`${dv} × ${q} = ${dv * q}`, `${n} − ${dv * q} = ${r} left over`, `Answer: ${q} R ${r}`] };
}

function gcd(a, b) { return b ? gcd(b, a % b) : a; }
function genFrac(tier) {
  if (Math.random() < 0.55) {
    let den = pick([2, 3, 4, 5, 6, 8]);
    let num = rand(1, den - 1);
    const g = gcd(num, den); num /= g; den /= g;
    const k = rand(2, tier >= 2 ? 6 : 4);
    if (Math.random() < 0.5) {
      return { skill: 'frac', prompt: `${num}/${den} = ?/${den * k}`, answerType: 'number', answer: num * k,
        explain: [`${den} × ${k} = ${den * k}, so multiply the top by ${k} too`, `${num} × ${k} = ${num * k}`] };
    }
    return { skill: 'frac', prompt: `${num * k}/${den * k} = ?/${den}`, answerType: 'number', answer: num,
      explain: [`${den * k} ÷ ${k} = ${den}, so divide the top by ${k} too`, `${num * k} ÷ ${k} = ${num}`] };
  }
  let p, q, r, s;
  do {
    q = pick([2, 3, 4, 5, 6, 8, 10, 12]); s = pick([2, 3, 4, 5, 6, 8, 10, 12]);
    p = rand(1, q - 1); r = rand(1, s - 1);
  } while (tier < 2 && q !== s && p !== r);
  const left = p * s, right = r * q;
  const ans = left > right ? '>' : left < right ? '<' : '=';
  return { skill: 'frac', prompt: `Which sign goes in the box?  ${p}/${q}  ☐  ${r}/${s}`, answerType: 'choice',
    choices: ['<', '=', '>'], answer: ans,
    explain: [`Cross-multiply: ${p} × ${s} = ${left} and ${r} × ${q} = ${right}`, `${left} ${ans} ${right}, so ${p}/${q} ${ans} ${r}/${s}`] };
}

function genArea(tier) {
  const w = rand(3, tier >= 2 ? 15 : 10), h = rand(3, tier >= 2 ? 12 : 9);
  const kind = pick(tier >= 2 ? ['area', 'perim', 'side', 'sideP'] : ['area', 'perim']);
  if (kind === 'area') return { skill: 'area', prompt: `A house lot is ${w} m long and ${h} m wide. What is its area in square meters?`, answerType: 'number', answer: w * h,
    explain: [`Area = length × width`, `${w} × ${h} = ${w * h}`] };
  if (kind === 'perim') return { skill: 'area', prompt: `How much fence goes around a ${w} m by ${h} m lot? (perimeter in meters)`, answerType: 'number', answer: 2 * (w + h),
    explain: [`Perimeter = add all 4 sides`, `${w} + ${h} + ${w} + ${h} = ${2 * (w + h)}`] };
  if (kind === 'side') return { skill: 'area', prompt: `A garage floor has an area of ${w * h} square meters. It is ${w} m long. How wide is it?`, answerType: 'number', answer: h,
    explain: [`Area = length × width, so ${w} × ? = ${w * h}`, `${w * h} ÷ ${w} = ${h}`] };
  return { skill: 'area', prompt: `A pool has a perimeter of ${2 * (w + h)} m. It is ${w} m long. How wide is it?`, answerType: 'number', answer: h,
    explain: [`Two lengths: ${w} + ${w} = ${2 * w}`, `${2 * (w + h)} − ${2 * w} = ${2 * h} for the two widths`, `${2 * h} ÷ 2 = ${h}`] };
}

function genChange(tier) {
  const paid = tier === 1 ? pick([5, 10]) : pick([10, 20]);
  const cents = tier === 1 ? rand(1, 19) * 25 : rand(101, paid * 100 - 1);
  const price = Math.min(cents, paid * 100 - 5);
  const change = paid * 100 - price;
  const money = (c) => '$' + (c / 100).toFixed(2);
  const item = pick(['a car wash', 'a slushie', 'a tire patch', 'an air freshener', 'a wax job', 'a map of town']);
  return { skill: 'change', prompt: `${item[0].toUpperCase() + item.slice(1)} costs ${money(price)}. You pay with a $${paid} bill. How much change do you get?`,
    answerType: 'money', answer: change,
    explain: [`$${paid}.00 − ${money(price)}`, `Count up from ${money(price)} to $${paid}.00`, `Change: ${money(change)}`] };
}

const OTHER_GEN = { word: genWord, mult: genMult, div: genDiv, frac: genFrac, area: genArea, change: genChange };

export function tierFor(eqLevel) { return eqLevel <= 2 ? 1 : eqLevel <= 4 ? 2 : 3; }

export function genSkill(skill, eqLevel) {
  if (skill === 'eq') return genEquation(eqLevel);
  return OTHER_GEN[skill](tierFor(eqLevel));
}

// ---------- Answer checking ----------
export function checkAnswer(problem, raw) {
  const s = String(raw ?? '').trim().replace(/,/g, '');
  switch (problem.answerType) {
    case 'number': return s !== '' && Number(s) === problem.answer;
    case 'choice': return s === problem.answer;
    case 'remainder': {
      const m = s.match(/^(\d+)\s*(?:r|R|rem|remainder)?\s*(\d+)?$/);
      if (typeof raw === 'object' && raw) return Number(raw.q) === problem.answer.q && Number(raw.r) === problem.answer.r;
      return !!m && Number(m[1]) === problem.answer.q && Number(m[2] || 0) === problem.answer.r;
    }
    case 'money': {
      const v = s.replace(/^\$/, '');
      if (!/^\d+(\.\d{1,2})?$/.test(v)) return false;
      return Math.round(Number(v) * 100) === problem.answer;
    }
  }
  return false;
}

export function answerText(problem) {
  if (problem.answerType === 'remainder') return `${problem.answer.q} R ${problem.answer.r}`;
  if (problem.answerType === 'money') return '$' + (problem.answer / 100).toFixed(2);
  if (problem.skill === 'eq') return `x = ${problem.answer}`;
  return String(problem.answer);
}

// ---------- Adaptive picking ----------
export function skillStats(math, key) {
  if (!math.skills[key]) math.skills[key] = { attempts: 0, correct: 0, recent: [] };
  return math.skills[key];
}

// Choose the next problem for a station. eqShare is the chance of an equation.
export function nextProblem(math, eqShare = 0.4) {
  if (Math.random() < eqShare) {
    // Mostly the current level, sometimes a review of an earlier one.
    const lvl = math.eqLevel > 1 && Math.random() < 0.2 ? rand(1, math.eqLevel - 1) : math.eqLevel;
    return genEquation(lvl);
  }
  // Weak skills come up more often.
  const weights = OTHER_SKILLS.map((k) => {
    const st = math.skills[k];
    if (!st || st.recent.length < 3) return 1.5;
    const acc = st.recent.filter(Boolean).length / st.recent.length;
    return 0.5 + (1 - acc) * 2;
  });
  let r = Math.random() * weights.reduce((p, q) => p + q, 0);
  for (let i = 0; i < OTHER_SKILLS.length; i++) { r -= weights[i]; if (r <= 0) return genSkill(OTHER_SKILLS[i], math.eqLevel); }
  return genSkill(pick(OTHER_SKILLS), math.eqLevel);
}

// Record a result. Returns {leveledUp} when equation level rises.
export function recordResult(math, problem, correct) {
  const key = problem.skill === 'eq' ? 'eq' + problem.level : problem.skill;
  const st = skillStats(math, key);
  st.attempts++; if (correct) st.correct++;
  st.recent.push(!!correct); if (st.recent.length > 10) st.recent.shift();
  let leveledUp = false;
  if (problem.skill === 'eq' && problem.level === math.eqLevel && math.eqLevel < MAX_EQ_LEVEL) {
    const hits = st.recent.filter(Boolean).length;
    if (st.recent.length >= 10 && hits >= 8) { math.eqLevel++; leveledUp = true; }
  }
  return { leveledUp };
}
