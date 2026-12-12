// ACTIVITY TRACKING: how a player's time splits between homework (math station, spelling school,
// Moon mission questions) and play (driving, fishing, shops), plus a per-day log for the parents' report.
// Time only counts while someone is actually using the game (a key, click or touch in the last 90 s),
// so a tab left open on the kitchen table doesn't count as hours of play.
//
// save.stats.time = { math, spell, fish, shop, drive }   (seconds, all-time since tracking started)
// save.days['YYYY-MM-DD'] = { m, s, f, o, d, q, c, w, e } (seconds per bucket, questions, correct,
//                                                         spelling words right, coins earned)
const IDLE_MS = 90000, KEEP_DAYS = 120;
let lastInput = performance.now(), acc = {}, base = null, baseSave = null, flushAt = 0;
for (const ev of ['keydown', 'pointerdown', 'touchstart', 'wheel', 'mousemove'])
  addEventListener(ev, () => { lastInput = performance.now(); }, { passive: true, capture: true });
addEventListener('gamepadconnected', () => { lastInput = performance.now(); });

// Which bucket is the player in right now? Modals tag themselves with data-act.
function bucket() {
  const m = document.getElementById('modal');
  if (m && m.classList.contains('open')) {
    const t = m.querySelector('[data-act]');
    return t ? t.dataset.act : 'shop';
  }
  return 'drive';
}
const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const snap = (s) => ({ q: s.stats.questions || 0, c: s.stats.correct || 0, w: (s.spelling && s.spelling.correct) || 0, e: s.totalEarned || 0 });

// Mark a modal card so its time goes to the right bucket: 'math' | 'spell' | 'fish'.
export function tagActivity(card, act) { if (card) card.dataset.act = act; }

// Call every frame with the real (unclamped) frame time.
export function trackActivity(save, rawDt, now) {
  if (!save) return;
  if (baseSave !== save) { baseSave = save; base = snap(save); acc = {}; }
  const gamepadActive = navigator.getGamepads && [...navigator.getGamepads()].some((g) => g && (g.buttons.some((b) => b.pressed) || g.axes.some((a) => Math.abs(a) > 0.3)));
  if (gamepadActive) lastInput = now;
  if (rawDt > 0 && rawDt < 1 && !document.hidden && now - lastInput < IDLE_MS) {
    const b = bucket();
    acc[b] = (acc[b] || 0) + rawDt;
  }
  if (now < flushAt) return;
  flushAt = now + 10000;
  flush(save);
}

function flush(save) {
  const T = save.stats.time = save.stats.time || { math: 0, spell: 0, fish: 0, shop: 0, drive: 0 };
  save.days = save.days || {};
  const k = dayKey();
  const D = save.days[k] = save.days[k] || { m: 0, s: 0, f: 0, o: 0, d: 0, q: 0, c: 0, w: 0, e: 0 };
  const short = { math: 'm', spell: 's', fish: 'f', shop: 'o', drive: 'd' };
  for (const [b, sec] of Object.entries(acc)) {
    const whole = Math.floor(sec);
    if (!whole) continue;
    T[b] = (T[b] || 0) + whole; D[short[b] || 'o'] += whole; acc[b] = sec - whole;
  }
  const s = snap(save);
  for (const key of ['q', 'c', 'w', 'e']) D[key] += Math.max(0, s[key] - base[key]);
  base = s;
  const keys = Object.keys(save.days).sort();
  while (keys.length > KEEP_DAYS) delete save.days[keys.shift()];
}
