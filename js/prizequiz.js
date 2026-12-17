// PRIZE QUIZ: big prizes lying around the island (the treasure chest, the ¥5000 note) take one right answer to win.
// A wrong answer shows how it's done and offers a new question; closing the card leaves the prize where it is.
import * as UI from './ui.js';
import { tagActivity } from './activity.js';
import { nextProblem, checkAnswer, answerText } from './math/generator.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function prizeQuiz(game, car, { icon, title, button, onWin }) {
  const save = game.save, sfx = (n) => game.sfx && game.sfx(n);
  car.vx = car.vz = 0;
  const card = UI.openModal('<div id="pzq" class="mp-gate"></div>', { onClose: () => game.persist() });
  tagActivity(card, 'math');
  // you drive into these with keys held down: don't let a held key type into the answer box
  card.addEventListener('keydown', (e) => { if (e.repeat && e.key !== 'Backspace') e.preventDefault(); }, true);
  const box = card.querySelector('#pzq'), head = (t, sub = '') => `<h2>${icon} ${t}</h2>${sub && `<p class="sub">${sub}</p>`}`;
  const ask = () => {
    const problem = nextProblem(save.math, 0.5); game.currentProblem = problem;
    box.innerHTML = `${head(title, 'Get this one right and it\'s yours!')}
      ${problem.skill === 'eq' ? `<div class="eq-text">${esc(problem.text)}</div>` : `<div class="prompt${problem.g1 ? ' g1' : ''}">${esc(problem.prompt)}</div>${UI.coinRowHTML(problem)}`}
      ${UI.answerInputHTML(problem)}`;
    const sub = box.querySelector('#submit'); if (sub) sub.textContent = button;
    let done = false;
    UI.wireAnswerInputs(box, problem, (v) => {
      if (done) return; done = true;
      save.stats.questions++;
      if (checkAnswer(problem, v)) { save.stats.correct++; onWin(); UI.closeModal(); return; }
      sfx('lose');
      box.innerHTML = `${head('Not quite! It\'s still here…')}
        <p>The answer was <b>${esc(answerText(problem))}</b>.</p>
        ${problem.explain ? `<ol class="explain">${problem.explain.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
        <div class="next-row"><button class="btn big" id="again">Try a new one</button><button class="btn ghost" id="leave">Not now</button></div>`;
      box.querySelector('#again').onclick = ask;
      box.querySelector('#leave').onclick = UI.closeModal;
      game.persist();
    });
  };
  ask();
}
