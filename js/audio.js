// Engine sound made with the Web Audio API (no sound files).
// Engine tiers make it deeper and louder; turbos add a whistle and a "pssh" when you let off.
export class EngineSound {
  constructor() { this.ctx = null; this.on = false; this.muted = false; this.lastThrottle = false; this.boostLevel = 0; }

  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(ctx.destination);
    // Engine: two sawtooth waves + a square sub, through a low-pass filter
    this.filter = ctx.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 600; this.filter.Q.value = 2;
    this.filter.connect(this.master);
    this.o1 = ctx.createOscillator(); this.o1.type = 'sawtooth';
    this.o2 = ctx.createOscillator(); this.o2.type = 'sawtooth'; this.o2.detune.value = 12;
    this.sub = ctx.createOscillator(); this.sub.type = 'square';
    this.subGain = ctx.createGain(); this.subGain.gain.value = 0.5;
    this.o1.connect(this.filter); this.o2.connect(this.filter); this.sub.connect(this.subGain).connect(this.filter);
    // Turbo whistle: a quiet high sine
    this.whistle = ctx.createOscillator(); this.whistle.type = 'sine';
    this.whistleGain = ctx.createGain(); this.whistleGain.gain.value = 0;
    this.whistle.connect(this.whistleGain).connect(ctx.destination);
    for (const o of [this.o1, this.o2, this.sub, this.whistle]) { o.frequency.value = 50; o.start(); }
    // Noise buffer for the blow-off valve
    const len = ctx.sampleRate * 0.5;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); if (this.whistleGain) this.whistleGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); }

  blowOff(turbo) {
    if (!this.ctx || this.muted) return;
    const src = this.ctx.createBufferSource(); src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400 + turbo * 600; f.Q.value = 0.8;
    const g = this.ctx.createGain(); g.gain.value = 0.05 + turbo * 0.03;
    g.gain.setTargetAtTime(0, this.ctx.currentTime + 0.05, 0.08);
    src.connect(f).connect(g).connect(this.ctx.destination); src.start();
  }

  // ratio = speed / top speed (0..1+), throttle = gas pedal held, active = driving (not in a menu)
  update(ratio, throttle, tune, active) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.muted || !active) {
      this.master.gain.setTargetAtTime(0, t, 0.1); this.whistleGain.gain.setTargetAtTime(0, t, 0.05);
      this.lastThrottle = false; return;
    }
    const e = tune.engine || 0, tb = tune.turbo || 0;
    // Fake gears: rpm climbs within each gear, then drops when it shifts
    const r = Math.max(0, Math.min(1.2, Math.abs(ratio)));
    const gears = 5;
    const inGear = r >= 1 ? 1 : (r * gears) % 1;
    const gear = Math.min(gears - 1, Math.floor(r * gears));
    const rpm = 0.18 + (r < 0.02 ? 0 : 0.35 + inGear * 0.55) * (0.75 + gear * 0.06);
    const base = 30 - e * 2.2; // bigger engines rumble lower
    const f = base + rpm * (110 + e * 10);
    this.o1.frequency.setTargetAtTime(f, t, 0.05);
    this.o2.frequency.setTargetAtTime(f * 1.5, t, 0.05);
    this.sub.frequency.setTargetAtTime(f / 2, t, 0.05);
    this.filter.frequency.setTargetAtTime(350 + rpm * (900 + e * 220 + tb * 250) + (throttle ? 250 : 0), t, 0.08);
    // no idle drone: the engine is only heard on the gas or while rolling (fades out as the car stops)
    const moving = Math.min(1, Math.max(0, (r - 0.015) / 0.08));
    const vol = (0.035 + e * 0.007 + tb * 0.008) * (throttle ? 1 : 0.65 * moving) * (0.6 + rpm * 0.6);
    this.master.gain.setTargetAtTime(vol, t, 0.08);
    // Turbo spools up while you hold the gas
    if (tb > 0) {
      this.boostLevel += ((throttle ? Math.min(1, r * 1.5) : 0) - this.boostLevel) * 0.08;
      this.whistle.frequency.setTargetAtTime(1800 + this.boostLevel * (1600 + tb * 500), t, 0.05);
      this.whistleGain.gain.setTargetAtTime(this.boostLevel * (0.006 + tb * 0.004), t, 0.05);
      if (this.lastThrottle && !throttle && this.boostLevel > 0.35) this.blowOff(tb);
    } else this.whistleGain.gain.setTargetAtTime(0, t, 0.05);
    this.lastThrottle = throttle;
  }
}
