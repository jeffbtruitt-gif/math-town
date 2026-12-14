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
  mstory: { name: 'Money story problems' },
  rocket: { name: 'Rocket Math facts' },
};
export const OTHER_SKILLS = ['word', 'mult', 'div', 'frac', 'area', 'change', 'mstory'];

// ---------- First grade ----------
// Six levels; each one adds new kinds of questions and keeps the earlier ones for practice.
export const G1_LEVELS = [
  null,
  { name: 'Counting to 10' },
  { name: 'Adding to 10' },
  { name: 'Add & subtract to 20' },
  { name: 'Tens and ones' },
  { name: 'Bigger numbers' },
  { name: 'Two-digit math' },
];
export const MAX_G1_LEVEL = 6;
Object.assign(SKILLS, {
  g1count: { name: 'Counting' }, g1add: { name: 'Adding' }, g1sub: { name: 'Taking away' }, g1miss: { name: 'Missing number' },
  g1comp: { name: 'Bigger or smaller' }, g1tens: { name: 'Tens and ones' }, g1skip: { name: 'Skip counting' }, g1word: { name: 'Story problems' },
  g1coins: { name: 'Counting coins' }, g1coinword: { name: 'Coin clues' }, g1make: { name: 'Make the amount' }, g1least: { name: 'Fewest coins' }, g1expand: { name: 'Expanded form' }, g1measure: { name: 'Measuring' }, g1time: { name: 'Telling time' }, g1blocks: { name: 'Base-ten blocks' },
});
export const G1_SKILLS = ['g1count', 'g1add', 'g1sub', 'g1miss', 'g1comp', 'g1tens', 'g1skip', 'g1word', 'g1coins', 'g1coinword', 'g1make', 'g1least', 'g1expand', 'g1measure', 'g1time', 'g1blocks'];
// which kinds of questions each level uses
const G1_MIX = {
  1: ['g1count', 'g1count', 'g1add'],
  2: ['g1count', 'g1add', 'g1add', 'g1sub', 'g1word', 'g1measure'],
  3: ['g1add', 'g1sub', 'g1miss', 'g1word', 'g1comp', 'g1coins', 'g1measure', 'g1time'],
  // money and place value, like Tucker's class worksheets, come up a lot from level 4
  4: ['g1add', 'g1sub', 'g1miss', 'g1tens', 'g1comp', 'g1skip', 'g1word', 'g1coins', 'g1coins', 'g1coinword', 'g1expand', 'g1measure', 'g1time', 'g1blocks'],
  5: ['g1add', 'g1sub', 'g1miss', 'g1tens', 'g1comp', 'g1skip', 'g1word', 'g1coins', 'g1coins', 'g1coinword', 'g1make', 'g1expand', 'g1expand', 'g1measure', 'g1time', 'g1blocks'],
  6: ['g1add', 'g1sub', 'g1miss', 'g1tens', 'g1comp', 'g1skip', 'g1word', 'g1coins', 'g1coins', 'g1coinword', 'g1make', 'g1least', 'g1expand', 'g1expand', 'g1measure', 'g1measure', 'g1time', 'g1time', 'g1blocks', 'g1blocks', 'g1comp'],
};
const EMO = ['🚗', '🍎', '⭐', '🐶', '🎈', '🪙', '🌮', '🦖', '⚽', '🍪'];
const row = (e, n) => Array(n).fill(e).join('');

function g1Count(L) {
  const e = pick(EMO), n = rand(L <= 1 ? 3 : 5, L <= 1 ? 10 : 20);
  // group by fives so it's easy to count
  const groups = []; for (let i = 0; i < n; i += 5) groups.push(row(e, Math.min(5, n - i)));
  return { skill: 'g1count', prompt: `How many ${e} are there?\n${groups.join('  ')}`, answerType: 'number', answer: n,
    explain: [`Count in groups of 5: ${groups.map((g, i) => Math.min(5 * (i + 1), n)).join(', ')}`, `There are ${n}`] };
}
function g1Add(L) {
  let a, b;
  if (L <= 2) { a = rand(1, 6); b = rand(1, 10 - a); }
  else if (L <= 4) { a = rand(2, 10); b = rand(1, Math.min(10, 20 - a)); }
  else if (L === 5) { a = rand(11, 40); b = rand(2, 9); }
  else { a = rand(10, 60); b = pick([10, 20, 30]) + (Math.random() < 0.5 ? 0 : rand(1, 9)); if (a % 10 + b % 10 >= 10) b -= b % 10; }
  const e = pick(EMO), pic = a + b <= 10 ? `\n${row(e, a)}  +  ${row(e, b)}` : '';
  return { skill: 'g1add', prompt: `${a} + ${b} = ?${pic}`, answerType: 'number', answer: a + b,
    explain: a + b <= 20 ? [`Start at ${Math.max(a, b)} and count up ${Math.min(a, b)} more`, `${a} + ${b} = ${a + b}`] : [`Add the tens: ${a - a % 10} + ${b - b % 10} = ${a - a % 10 + b - b % 10}`, `Add the ones: ${a % 10} + ${b % 10} = ${a % 10 + b % 10}`, `${a} + ${b} = ${a + b}`] };
}
function g1Sub(L) {
  let a, b;
  if (L <= 2) { a = rand(3, 10); b = rand(1, a - 1); }
  else if (L <= 4) { a = rand(8, 20); b = rand(1, Math.min(10, a - 1)); }
  else if (L === 5) { a = rand(20, 49); b = rand(1, a % 10 || 1); }
  else { a = rand(30, 99); b = pick([10, 20, 30]); }
  const e = pick(EMO), pic = a <= 10 ? `\n${row(e, a)}  (take away ${b})` : '';
  return { skill: 'g1sub', prompt: `${a} − ${b} = ?${pic}`, answerType: 'number', answer: a - b,
    explain: [`Start at ${a} and count back ${b}`, `${a} − ${b} = ${a - b}`] };
}
function g1Miss(L) {
  const tot = L <= 3 ? rand(5, 10) : L <= 4 ? rand(10, 20) : rand(12, 20), a = rand(1, tot - 1);
  return { skill: 'g1miss', prompt: `${a} + ? = ${tot}`, answerType: 'number', answer: tot - a,
    explain: [`Count up from ${a} to ${tot}`, `${a} + ${tot - a} = ${tot}`] };
}
function g1Comp(L) {
  let a = rand(1, L <= 3 ? 20 : 99), b = rand(1, L <= 3 ? 20 : 99); if (Math.random() < 0.15) b = a;
  const ans = a > b ? '>' : a < b ? '<' : '=';
  return { skill: 'g1comp', prompt: `Which sign goes in the box?\n${a}  ☐  ${b}`, answerType: 'choice', choices: ['<', '=', '>'], answer: ans,
    explain: [`The open mouth of > or < eats the bigger number`, `${a} ${ans} ${b}`] };
}
// Tens and ones as fill-in-the-blanks ("75 = ☐ tens and 5 ones"), with a Tens | Ones chart. (Dec 14: "How many ones
// are in 75?" read like 75 ÷ 1, so the question now shows the whole sentence with the box where the answer goes.)
function g1Tens(L) {
  const n = rand(11, L >= 5 ? 99 : 59), t = Math.floor(n / 10), o = n % 10;
  const kind = pick(['tens', 'ones', 'make']);
  const pv = { n, hide: kind };
  const ten = (k) => `${k} ${k === 1 ? 'ten' : 'tens'}`, one = (k) => `${k} ${k === 1 ? 'one' : 'ones'}`;
  if (kind === 'tens') return { skill: 'g1tens', prompt: `Fill in the box:\n${n} = ☐ tens and ${one(o)}`, placeValue: pv, answerType: 'number', answer: t,
    explain: [`The tens digit is the first digit of ${n}`, `${n} = ${ten(t)} and ${one(o)}`, `The box is ${t}`] };
  if (kind === 'ones') return { skill: 'g1tens', prompt: `Fill in the box:\n${n} = ${ten(t)} and ☐ ones`, placeValue: pv, answerType: 'number', answer: o,
    explain: [`The ones digit is the last digit of ${n}`, `${n} = ${ten(t)} and ${one(o)}`, `The box is ${o}`] };
  return { skill: 'g1tens', prompt: `Fill in the box:\n${ten(t)} and ${one(o)} = ☐`, placeValue: { n, hide: 'make' }, answerType: 'number', answer: n,
    explain: [`${ten(t)} = ${t * 10}`, `${t * 10} + ${o} = ${n}`] };
}
function g1Skip(L) {
  const by = pick(L >= 5 ? [2, 5, 10] : [2, 5, 10, 10]), start = by * rand(0, 4), seq = [0, 1, 2, 3, 4].map((i) => start + by * i), hole = rand(2, 4);
  return { skill: 'g1skip', prompt: `Count by ${by}s. What number is missing?\n${seq.map((v, i) => (i === hole ? '?' : v)).join(',  ')}`, answerType: 'number', answer: seq[hole],
    explain: [`Each number is ${by} more than the one before`, `${seq[hole - 1]} + ${by} = ${seq[hole]}`] };
}
function g1Word(L) {
  const name = pick(NAMES), big = L >= 5;
  const t = pick([
    () => { const a = rand(2, big ? 15 : 8), b = rand(1, big ? 9 : 8); return { p: `${name} has ${a} toy cars. ${name} gets ${b} more. How many toy cars now?`, ans: a + b, ex: [`${a} + ${b} = ${a + b}`] }; },
    () => { const a = rand(5, big ? 20 : 12), b = rand(1, a - 1); return { p: `There are ${a} coins on the road. ${name}'s car picks up ${b} of them. How many coins are left on the road?`, ans: a - b, ex: [`${a} − ${b} = ${a - b}`] }; },
    () => { const a = rand(2, 9), b = rand(2, 9); return { p: `${a} red cars and ${b} blue cars are parked at the bank. How many cars in all?`, ans: a + b, ex: [`${a} + ${b} = ${a + b}`] }; },
    () => { const a = rand(6, big ? 20 : 12), b = rand(1, a - 2); return { p: `${name} had ${a} stickers and gave ${b} to a friend. How many stickers does ${name} have now?`, ans: a - b, ex: [`${a} − ${b} = ${a - b}`] }; },
  ])();
  return { skill: 'g1word', prompt: t.p, answerType: 'number', answer: t.ans, explain: t.ex };
}
// ---- money (quarters, dimes, nickels, pennies, and a dollar bill at the top level) ----
const COIN = { b: 100, q: 25, d: 10, n: 5, p: 1 };
const COIN_NAME = { b: ['dollar bill', 'dollar bills'], q: ['quarter', 'quarters'], d: ['dime', 'dimes'], n: ['nickel', 'nickels'], p: ['penny', 'pennies'] };
const coinWord = (k, n) => `${n} ${COIN_NAME[k][n === 1 ? 0 : 1]}`;
const listAnd = (a) => (a.length <= 1 ? a.join('') : a.length === 2 ? a.join(' and ') : a.slice(0, -1).join(', ') + ', and ' + a[a.length - 1]);
const cents = (v) => (v >= 100 ? '$' + (v / 100).toFixed(2) : v + '¢');
const countsOf = (list) => { const c = { b: 0, q: 0, d: 0, n: 0, p: 0 }; for (const k of list) c[k]++; return c; };
const setText = (c) => listAnd(['b', 'q', 'd', 'n', 'p'].filter((k) => c[k]).map((k) => coinWord(k, c[k])));
const valueOf = (c) => Object.keys(c).reduce((t, k) => t + COIN[k] * c[k], 0);
// fewest coins for an amount
const fewest = (v) => { const c = { b: 0, q: 0, d: 0, n: 0, p: 0 }; for (const k of ['q', 'd', 'n', 'p']) { c[k] = Math.floor(v / COIN[k]); v -= c[k] * COIN[k]; } return c; };
// a random handful of coins for this level
function coinHandful(L) {
  const kinds = L <= 3 ? ['d', 'n', 'p'] : ['q', 'd', 'n', 'p'], c = { b: 0, q: 0, d: 0, n: 0, p: 0 };
  const cap = L <= 3 ? 50 : L <= 4 ? 99 : L <= 5 ? 99 : 199;
  if (L >= 6 && Math.random() < 0.4) c.b = 1;
  for (let tries = 0; tries < 40; tries++) {
    for (const k of kinds) c[k] = rand(0, k === 'q' ? 3 : k === 'p' ? 4 : 3);
    if (kinds.filter((k) => c[k]).length >= 2 && valueOf(c) > 5 && valueOf(c) <= cap) break;
  }
  return c;
}
const coinList = (c) => ['b', 'q', 'd', 'n', 'p'].flatMap((k) => Array(c[k]).fill(k));
const countUp = (c) => { let t = 0; return coinList(c).map((k) => (t += COIN[k])); };
function g1Coins(L) {
  const c = coinHandful(L), v = valueOf(c), steps = countUp(c);
  return { skill: 'g1coins', prompt: `How many cents is this?${v >= 100 ? ' (a dollar is 100¢)' : ''}`, coins: coinList(c), answerType: 'number', answer: v,
    explain: [`Start with the biggest and count on: ${steps.join(', ')}`, `That's ${v}¢${v >= 100 ? ' = ' + cents(v) : ''}`] };
}
function g1CoinWord(L) {
  const c = coinHandful(L), v = valueOf(c), who = pick(['I', pick(NAMES)]);
  const have = who === 'I' ? 'I have' : `${who} has`, q = who === 'I' ? 'How much money do I have' : `How much money does ${who} have`;
  const parts = ['b', 'q', 'd', 'n', 'p'].filter((k) => c[k]).map((k) => `${coinWord(k, c[k])} = ${COIN[k] * c[k]}¢`);
  return { skill: 'g1coinword', prompt: `${have} ${setText(c)}.\n${q}? (cents)`, answerType: 'number', answer: v,
    explain: [...parts, `${parts.map((p) => p.split('= ')[1]).join(' + ')} = ${v}¢`] };
}
function g1Make(L) {
  // Which coins make this amount? (one right, the others are a little off)
  const c = coinHandful(Math.min(L, 5)), v = valueOf(c), right = setText(c), opts = new Set([right]), choiceCoins = { [right]: c };
  for (let t = 0; opts.size < 3 && t < 50; t++) {
    const w = { ...c }, k = pick(['q', 'd', 'n', 'p'].filter((x) => L >= 4 || x !== 'q'));
    w[k] = Math.max(0, w[k] + pick([-1, 1, 2]));
    if (valueOf(w) !== v && valueOf(w) > 0 && !opts.has(setText(w))) { opts.add(setText(w)); choiceCoins[setText(w)] = w; }
  }
  // choiceCoins lets the game draw each choice as coins, like the class worksheets
  return { skill: 'g1make', prompt: `Which coins make ${v}¢?`, answerType: 'choice', choices: shuffle([...opts]), answer: right, choiceCoins,
    explain: [`Count it up: ${countUp(c).join(', ')}`, `${right} make ${v}¢`] };
}
function g1Least() {
  const v = rand(31, 99), f = fewest(v), n = f.q + f.d + f.n + f.p;
  return { skill: 'g1least', prompt: `Make ${v}¢ with as few coins as you can.\nHow many coins do you need?`, answerType: 'number', answer: n,
    explain: [`Use the biggest coins first`, `${setText(f)} = ${v}¢`, `That's ${n} coins`] };
}
function g1Expand(L) {
  const n = L <= 4 ? rand(21, 99) : rand(101, L >= 6 ? 999 : 199), h = Math.floor(n / 100) * 100, t = Math.floor((n % 100) / 10) * 10, o = n % 10;
  const parts = [h, t, o].filter(Boolean), exp = parts.join(' + ');
  // (a number with only one part, like 50, has nothing to expand: use the picture-free 'join' form only when there are 2+ parts)
  if (parts.length < 2) return g1Expand(L);
  const kind = pick(['missing', 'join', L >= 5 ? 'pick' : 'missing']);
  if (kind === 'join') return { skill: 'g1expand', prompt: `${exp} = ☐`, answerType: 'number', answer: n, explain: [`${parts.map((p) => p >= 100 ? `${p / 100} hundred` : p >= 10 ? `${p / 10} tens` : `${p} ones`).join(', ')}`, `${exp} = ${n}`] };
  if (kind === 'pick') {
    const wrong = new Set(); const fake = (a) => a.filter(Boolean).join(' + ');
    wrong.add(fake([h, o * 10, t / 10])); wrong.add(fake([h / 10, t, o])); wrong.add(fake([h + 100, t, o]));
    const choices = shuffle([exp, ...[...wrong].filter((w) => w !== exp).slice(0, 2)]);
    return { skill: 'g1expand', prompt: `Which one is ${n} in expanded form?`, answerType: 'choice', choices, answer: exp, explain: [`${n} = ${h / 100} hundred, ${t / 10} ${t === 10 ? 'ten' : 'tens'}, ${o} ${o === 1 ? 'one' : 'ones'}`, `${n} = ${exp}`] };
  }
  const hide = pick(parts.length > 1 ? parts.slice(0, parts.length) : parts), shown = [h, t, o].filter(Boolean).map((p) => (p === hide ? '?' : p)).join(' + ');
  return { skill: 'g1expand', prompt: `Fill in the box:\n${n} = ${shown.replace('?', '☐')}`, answerType: 'number', answer: hide, explain: [`${n} = ${exp}`, `The missing part is ${hide}`] };
}

// Measurement (Tucker's class, Dec 2026): longer/shorter, measuring with cubes, how much longer, ordering.
// The objects are drawn as bars (problem.bars), with unit cubes under them when the question is about cubes.
const MEASURE_THINGS = [['pencil', '✏️', '#f9a825'], ['crayon', '🖍️', '#e53935'], ['snake', '🐍', '#43a047'], ['worm', '🪱', '#d81b60'],
  ['train', '🚂', '#1e88e5'], ['ribbon', '🎀', '#ec407a'], ['bus', '🚌', '#fdd835'], ['carrot', '🥕', '#fb8c00'], ['ruler', '📏', '#8d6e63'], ['eel', '🐟', '#26a69a']];
function g1Measure(L) {
  const things = shuffle(MEASURE_THINGS.slice()), max = L <= 2 ? 8 : L <= 4 ? 12 : 15;
  const kind = pick(L <= 2 ? ['longer', 'measure', 'measure'] : L <= 3 ? ['longer', 'measure', 'diff', 'order'] : ['measure', 'diff', 'diff', 'order', 'longer']);
  const bar = (t, n, cubes) => ({ name: t[0], emoji: t[1], color: t[2], n, cubes });
  if (kind === 'measure') {
    const t = things[0], n = rand(2, max);
    return { skill: 'g1measure', prompt: `How many cubes long is the ${t[0]}?`, answerType: 'number', answer: n, bars: [bar(t, n, true)],
      explain: [`Count the cubes from one end of the ${t[0]} to the other`, `It is ${n} cubes long`] };
  }
  if (kind === 'diff') {
    const a = rand(4, max), b = rand(2, a - 1), A = things[0], B = things[1];
    return { skill: 'g1measure', prompt: `How many cubes longer is the ${A[0]} than the ${B[0]}?`, answerType: 'number', answer: a - b,
      bars: [bar(A, a, true), bar(B, b, true)], explain: [`The ${A[0]} is ${a} cubes. The ${B[0]} is ${b} cubes.`, `${a} − ${b} = ${a - b}`] };
  }
  if (kind === 'order') {
    const ns = shuffle([rand(2, 4), rand(5, 8), rand(9, max)]), ts = things.slice(0, 3), want = pick(['shortest', 'longest']);
    const idx = want === 'shortest' ? ns.indexOf(Math.min(...ns)) : ns.indexOf(Math.max(...ns));
    return { skill: 'g1measure', prompt: `Which one is the ${want}?`, answerType: 'choice', choices: ts.map((t) => t[0]), answer: ts[idx][0],
      bars: ts.map((t, i) => bar(t, ns[i], L >= 4)), explain: [`Line them up at the start and look at where each one ends`, `The ${ts[idx][0]} is the ${want}`] };
  }
  const a = rand(3, max), b = pick([rand(2, a - 1), rand(a + 1, max + 2)]), A = things[0], B = things[1], want = pick(['longer', 'shorter']);
  const ans = (want === 'longer') === (a > b) ? A[0] : B[0];
  return { skill: 'g1measure', prompt: `Which is ${want}, the ${A[0]} or the ${B[0]}?`, answerType: 'choice', choices: [A[0], B[0]], answer: ans,
    bars: [bar(A, a, false), bar(B, b, false)], explain: [`Both start at the same line`, `The ${ans} is ${want}`] };
}

// Telling time to the hour and half hour on a clock face (Tucker's Math Unit 4, Dec 2026). problem.clock draws it.
const timeText = (h, m) => `${h}:${m ? '30' : '00'}`;
function g1Time(L) {
  const h = rand(1, 12), m = L <= 3 ? 0 : pick([0, 30, 30]);
  const kind = pick(L <= 4 ? ['read', 'read', 'words'] : ['read', 'words', 'later']);
  const opts = (right, wrongs) => shuffle([...new Set([right, ...wrongs])].slice(0, 4));
  const next = (x) => (x % 12) + 1, prev = (x) => ((x + 10) % 12) + 1;
  if (kind === 'later') {
    const t2 = next(h);
    return { skill: 'g1time', prompt: 'What time will it be in 1 hour?', answerType: 'choice', clock: { h, m },
      choices: opts(timeText(t2, m), [timeText(h, m), timeText(next(t2), m), timeText(t2, m ? 0 : 30)]), answer: timeText(t2, m),
      explain: [`The clock says ${timeText(h, m)}`, `One hour later the hour hand moves to the next number: ${timeText(t2, m)}`] };
  }
  if (kind === 'words') {
    const say = m ? `half past ${h}` : `${h} o'clock`, wrong = [m ? `${next(h)} o'clock` : `half past ${h}`, m ? `half past ${prev(h)}` : `${next(h)} o'clock`, m ? `${h} o'clock` : `half past ${prev(h)}`];
    return { skill: 'g1time', prompt: 'What time does the clock show?', answerType: 'choice', clock: { h, m }, choices: opts(say, wrong), answer: say,
      explain: m ? ['The long minute hand points to the 6: that means half past', `The short hour hand is just past the ${h}: half past ${h}`] : ['The long minute hand points straight up to the 12: that means o\'clock', `The short hour hand points to the ${h}: ${h} o'clock`] };
  }
  const right = timeText(h, m);
  const om = m ? 0 : 30, wrongs = [timeText(next(h), m), timeText(h, om), timeText(prev(h), m), timeText(next(h), om)]; // (a classic mix-up: reading the hands the wrong way round)
  return { skill: 'g1time', prompt: 'What time is it?', answerType: 'choice', clock: { h, m }, choices: opts(right, wrongs), answer: right,
    explain: m ? ['Long hand on the 6 = 30 minutes (half past)', `Short hand between ${h} and ${next(h)}: ${right}`] : ['Long hand on the 12 = :00', `Short hand on the ${h}: ${right}`] };
}

// Base-ten blocks: tens rods and ones cubes (Tucker's class, Dec 2026). problem.blocks draws them.
function g1Blocks(L) {
  const max = L >= 5 ? 99 : 59, kind = pick(['count', 'count', 'compare', 'tens']);
  const n = rand(11, max), t = Math.floor(n / 10), o = n % 10;
  if (kind === 'compare') {
    let b = rand(11, max); if (Math.random() < 0.2) b = n; else if (Math.random() < 0.4) b = Math.floor(b / 10) * 10 + o; // same ones: look at the tens
    const ans = n > b ? '>' : n < b ? '<' : '=';
    return { skill: 'g1blocks', prompt: 'Which sign goes in the box?\nA  ☐  B', answerType: 'choice', choices: ['<', '=', '>'], answer: ans, blocks: [{ n, label: 'A' }, { n: b, label: 'B' }],
      explain: [`A is ${t} tens and ${o} ones = ${n}. B is ${Math.floor(b / 10)} tens and ${b % 10} ones = ${b}.`, 'Compare the tens first; if they match, compare the ones', `${n} ${ans} ${b}`] };
  }
  if (kind === 'tens') {
    const ask = pick(['tens', 'ones']);
    return { skill: 'g1blocks', prompt: ask === 'tens' ? 'Count the long blue rods. Each rod is 1 ten.\nHow many tens?' : 'Count the little orange cubes. Each cube is 1 one.\nHow many ones?', answerType: 'number', answer: ask === 'tens' ? t : o, blocks: [{ n }],
      explain: [`Each long rod is 1 ten. Each little cube is 1 one.`, `${t} tens and ${o} ones = ${n}`] };
  }
  return { skill: 'g1blocks', prompt: 'What number do the blocks show?', answerType: 'number', answer: n, blocks: [{ n }],
    explain: [`Count the tens: ${Array.from({ length: t }, (_, i) => (i + 1) * 10).join(', ')}`, `Then the ones: ${t * 10} + ${o} = ${n}`] };
}
const G1_GEN = { g1time: g1Time, g1blocks: g1Blocks, g1measure: g1Measure, g1coins: g1Coins, g1coinword: g1CoinWord, g1make: g1Make, g1least: g1Least, g1expand: g1Expand, g1count: g1Count, g1add: g1Add, g1sub: g1Sub, g1miss: g1Miss, g1comp: g1Comp, g1tens: g1Tens, g1skip: g1Skip, g1word: g1Word };
function genG1(L) {
  const lvl = L > 1 && Math.random() < 0.2 ? rand(1, L - 1) : L; // sometimes review an earlier level
  const p = G1_GEN[pick(G1_MIX[lvl])](lvl); p.g1 = true; p.level = lvl; return p;
}
// The level used for unlocking cars and upgrades, and its label
export function playerLevel(math) { return math.grade === 1 ? (math.g1Level || 1) : math.eqLevel; }
export function levelLabel(math) { return math.grade === 1 ? `1st grade · Level <b>${math.g1Level || 1}</b> <small>${G1_LEVELS[math.g1Level || 1].name}</small>` : `Equation level <b>${math.eqLevel}</b> <small>${EQ_LEVELS[math.eqLevel].name}</small>`; }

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


// Money story problems with subtraction and regrouping (3rd grade, Dec 2026: "number stories that involve money").
// Amounts are picked so you have to borrow, often across a zero ($5.00 − $2.37).
function genMoneyStory(tier) {
  const money = (c) => '$' + (c / 100).toFixed(2);
  const name = pick(NAMES);
  let have, cost, cost2 = 0;
  const borrows = (a, b) => (a % 10) < (b % 10) || (Math.floor(a / 10) % 10) < (Math.floor(b / 10) % 10);
  do {
    have = tier === 1 ? rand(3, 9) * 100 + pick([0, 0, 50, 25]) : tier === 2 ? rand(5, 20) * 100 + pick([0, 0, 5, 10, 25, 50]) : rand(1000, 5000);
    cost = rand(Math.floor(have * 0.2), Math.floor(have * 0.7));
    if (tier === 3) cost2 = rand(50, Math.floor((have - cost) * 0.6));
  } while (!borrows(have, cost) || have - cost - cost2 <= 0);
  const left = have - cost - cost2;
  const things = ['a model rocket kit', 'a book about sharks', 'a soccer ball', 'a puzzle', 'a toy race car', 'a kite', 'a sketchbook', 'a sled'];
  const t1 = pick(things), t2 = pick(things.filter((x) => x !== t1));
  const templates = cost2 ? [
    `${name} has ${money(have)} saved. ${name} buys ${t1} for ${money(cost)} and ${t2} for ${money(cost2)}. How much money is left?`,
  ] : [
    `${name} has ${money(have)}. ${name} buys ${t1} for ${money(cost)}. How much money does ${name} have left?`,
    ...(have % 100 === 0 ? [`${t1[0].toUpperCase() + t1.slice(1)} costs ${money(cost)}. ${name} pays with ${money(have)}. How much change should ${name} get back?`] : []),
    `${name} had ${money(have)} in a piggy bank and spent ${money(cost)} at the fair. How much is still in the bank?`,
  ];
  const explain = cost2
    ? [`First: ${money(have)} − ${money(cost)} = ${money(have - cost)}`, `Then: ${money(have - cost)} − ${money(cost2)} = ${money(left)}`, `Line up the dots and borrow when the top digit is smaller`]
    : [`${money(have)} − ${money(cost)}`, `Line up the decimal points. When the top digit is smaller, borrow from the next place${have % 100 === 0 ? ' (borrow across the zeros: $' + (have / 100) + '.00 = $' + (have / 100 - 1) + ' + 100¢)' : ''}`, `Answer: ${money(left)}`];
  return { skill: 'mstory', prompt: pick(templates), answerType: 'money', answer: left, explain };
}

const OTHER_GEN = { word: genWord, mult: genMult, div: genDiv, frac: genFrac, area: genArea, change: genChange, mstory: genMoneyStory };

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
  if (math.grade === 1) return genG1(math.g1Level || 1);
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
  if (problem.g1) { // first grade: 8 of the last 10 at your level moves you up
    const L = math.g1Level || 1, ls = skillStats(math, 'g1L' + L);
    if (problem.level === L) { ls.attempts++; if (correct) ls.correct++; ls.recent.push(!!correct); if (ls.recent.length > 10) ls.recent.shift(); }
    if (problem.level === L && L < MAX_G1_LEVEL && ls.recent.length >= 10 && ls.recent.filter(Boolean).length >= 8) { math.g1Level = L + 1; leveledUp = true; }
    return { leveledUp };
  }
  if (problem.skill === 'eq' && problem.level === math.eqLevel && math.eqLevel < MAX_EQ_LEVEL) {
    const hits = st.recent.filter(Boolean).length;
    if (st.recent.length >= 10 && hits >= 8) { math.eqLevel++; leveledUp = true; }
  }
  return { leveledUp };
}
