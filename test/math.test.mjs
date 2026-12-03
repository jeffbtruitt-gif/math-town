import { genEquation, genSkill, OTHER_SKILLS, checkAnswer, simplifySide, nextProblem, recordResult } from '../js/math/generator.js';
let fails = 0; const samples = {};
function val(terms, x){let s=0;for(const t of terms){if(t.t==='x')s+=t.c*x;else if(t.t==='n')s+=t.v;else s+=t.k*val(t.inner,x);}return s;}
for (let lvl = 1; lvl <= 6; lvl++) {
  samples[lvl] = [];
  for (let i = 0; i < 20000; i++) {
    const p = genEquation(lvl);
    const ok = p.level === lvl && Number.isInteger(p.x) && p.x >= 1 && p.x <= 10
      && val(p.left, p.x) === val(p.right, p.x) && p.checkValue === val(p.left,p.x)
      && simplifySide(p.left).a !== simplifySide(p.right).a
      && p.simple.b >= 0 && p.simple.d >= 0 && !/NaN|undefined/.test(p.text)
      && !/^−|= −/.test(p.text) && checkAnswer(p, String(p.x)) && !checkAnswer(p, String(p.x + 1));
    // unique solution: (a-c)x = d-b
    const {a,b,c,d}=p.simple; if ((d-b)/(a-c)!==p.x) { fails++; if (fails<5) console.log('nonunique', p.text); }
    if (!ok) { fails++; if (fails < 10) console.log('FAIL', lvl, p.text, p.x); }
    if (i < 6) samples[lvl].push(`${p.text}   (x=${p.x}, check ${p.checkValue})`);
  }
}
for (const sk of OTHER_SKILLS) for (const eqL of [1,3,6]) {
  for (let i = 0; i < 3000; i++) {
    const p = genSkill(sk, eqL);
    let right;
    if (p.answerType==='remainder') right = `${p.answer.q} R ${p.answer.r}`;
    else if (p.answerType==='money') right = (p.answer/100).toFixed(2);
    else right = String(p.answer);
    if (!checkAnswer(p, right) || /NaN|undefined/.test(p.prompt)) { fails++; if (fails<20) console.log('FAIL', sk, p.prompt, right); }
  }
  const p = genSkill(sk, eqL); samples[sk+eqL] = [p.prompt + '  → ' + JSON.stringify(p.answer)];
}
// remainder parsing variants
const d = { answerType:'remainder', answer:{q:7,r:3} };
for (const s of ['7 R 3','7r3','7 r 3','7R3']) if(!checkAnswer(d,s)) {fails++; console.log('parse',s);}
if (checkAnswer({answerType:'money',answer:635},'$6.35')!==true) fails++;
// level-up
const math={eqLevel:1,skills:{}}; for(let i=0;i<10;i++) recordResult(math,{skill:'eq',level:1},true); if(math.eqLevel!==2){fails++;console.log('levelup')}
for (let i=0;i<1000;i++){ nextProblem(math); }
console.log(JSON.stringify(samples,null,1));
console.log(fails ? `FAILURES: ${fails}` : 'ALL PASS');
process.exit(fails?1:0);
