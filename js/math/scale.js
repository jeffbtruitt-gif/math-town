// The Equation Scale: pawns (x) and number cubes on a balance.
// Kids remove the same thing from both sides until one pawn stands alone.

function splitCubes(total) {
  const cubes = [];
  let t = total;
  while (t > 10) { cubes.push(10); t -= 10; }
  if (t > 0) cubes.push(t);
  return cubes;
}

export class EquationScale {
  // simple = {a, b, c, d}: a pawns + b on the left, c pawns + d on the right
  constructor(container, simple, { onMove } = {}) {
    this.el = container;
    this.onMove = onMove || (() => {});
    this.left = { pawns: simple.a, cubes: splitCubes(simple.b) };
    this.right = { pawns: simple.c, cubes: splitCubes(simple.d) };
    this.moves = 0;
    this.render();
  }

  total(side) { return side.cubes.reduce((p, q) => p + q, 0); }

  removeFrom(side, amount) {
    // Prefer removing a cube with exactly that value, else rebuild cubes from the new total.
    const i = side.cubes.indexOf(amount);
    if (i >= 0) { side.cubes.splice(i, 1); return; }
    side.cubes = splitCubes(this.total(side) - amount);
  }

  clickPawn(which) {
    if (this.left.pawns > 0 && this.right.pawns > 0) {
      this.left.pawns--; this.right.pawns--;
      this.moves++;
      this.flash(`Took 1 pawn off both sides.`);
      this.render(); this.onMove(this);
    } else {
      this.shake(which, 'Both sides need a pawn to take one away.');
    }
  }

  clickCube(which, idx) {
    const side = which === 'L' ? this.left : this.right;
    const other = which === 'L' ? this.right : this.left;
    const v = side.cubes[idx];
    const ot = this.total(other);
    if (ot === 0) { this.shake(which, 'The other side has no numbers to match.'); return; }
    const m = Math.min(v, ot);
    side.cubes.splice(idx, 1);
    if (v - m > 0) side.cubes.push(v - m);
    this.removeFrom(other, m);
    this.moves++;
    this.flash(`Took ${m} off both sides.`);
    this.render(); this.onMove(this);
  }

  solvedForm() {
    const L = this.left, R = this.right;
    if (L.pawns > 0 && R.pawns === 0 && L.cubes.length === 0) return { pawns: L.pawns, total: this.total(R) };
    if (R.pawns > 0 && L.pawns === 0 && R.cubes.length === 0) return { pawns: R.pawns, total: this.total(L) };
    return null;
  }

  shake(which, msg) {
    const pan = this.el.querySelector(which === 'L' ? '.pan-left' : '.pan-right');
    if (pan) { pan.classList.remove('shake'); void pan.offsetWidth; pan.classList.add('shake'); }
    this.flash(msg, true);
  }

  flash(msg, bad) {
    const n = this.el.querySelector('.scale-msg');
    if (n) { n.textContent = msg; n.className = 'scale-msg' + (bad ? ' bad' : ''); }
  }

  sideHTML(side, which) {
    const pawns = Array.from({ length: side.pawns }, () => `<button class="pawn" data-side="${which}" title="Pawn (x)">♟</button>`).join('');
    const cubes = side.cubes.map((v, i) => `<button class="cube" data-side="${which}" data-i="${i}" title="Number cube">${v}</button>`).join('');
    return pawns + cubes || '<span class="empty">empty</span>';
  }

  render() {
    const solved = this.solvedForm();
    const tilt = 0; // the scale is always balanced: both sides are equal
    this.el.innerHTML = `
      <div class="scale">
        <div class="beam" style="transform:rotate(${tilt}deg)">
          <div class="pan pan-left">${this.sideHTML(this.left, 'L')}</div>
          <div class="fulcrum-gap">=</div>
          <div class="pan pan-right">${this.sideHTML(this.right, 'R')}</div>
        </div>
        <div class="fulcrum"></div>
        <div class="scale-msg">${solved
          ? (solved.pawns === 1 ? `One pawn is left alone. It equals ${solved.total}!` : `${solved.pawns} pawns = ${solved.total}. What is one pawn?`)
          : 'Tap a pawn or a cube to take it off <b>both</b> sides.'}</div>
      </div>`;
    this.el.querySelectorAll('.pawn').forEach((b) => b.addEventListener('click', () => this.clickPawn(b.dataset.side)));
    this.el.querySelectorAll('.cube').forEach((b) => b.addEventListener('click', () => this.clickCube(b.dataset.side, Number(b.dataset.i))));
  }
}
