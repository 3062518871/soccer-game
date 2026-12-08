// Harbor Lights Soccer — every sound is synthesised with WebAudio.
// One job: whistle, kicks, saves and a crowd that swells after a goal.
// No audio files, no network: everything below is an oscillator or filtered noise.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.crowdGain = null;
    this.crowdLevel = 0.05;
  }

  // Called on the first user gesture (and once at boot, best effort).
  ensure() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.startCrowdBed();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null; // headless or blocked: the game stays silent, never crashes
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.crowdGain && this.ctx) {
      this.crowdGain.gain.setTargetAtTime(muted ? 0 : this.crowdLevel, this.ctx.currentTime, 0.1);
    }
  }

  setCrowd(level) {
    this.crowdLevel = level;
    if (this.crowdGain && this.ctx && !this.muted) {
      this.crowdGain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.4);
    }
  }

  // A looping bed of filtered noise: the crowd murmur under the whole match.
  startCrowdBed() {
    try {
      const ctx = this.ctx;
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 420;
      filter.Q.value = 0.6;
      const gain = ctx.createGain();
      gain.gain.value = this.muted ? 0 : this.crowdLevel;
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start();
      this.crowdGain = gain;
    } catch {
      this.crowdGain = null;
    }
  }

  // Short burst of noise through a low-pass filter: a boot on the ball.
  thump(power) {
    if (!this.ctx || this.muted) return;
    try {
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150 + 90 * power, t);
      osc.frequency.exponentialRampToValueAtTime(55, t + 0.12);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.35 + 0.35 * power, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.16);
    } catch { /* silent */ }
  }

  // A soft tick for a pass.
  tick() {
    if (!this.ctx || this.muted) return;
    try {
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 660;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.08);
    } catch { /* silent */ }
  }

  // Two blasts: kickoff and full time. One long blast: a goal.
  whistle(blasts) {
    if (!this.ctx || this.muted) return;
    try {
      const ctx = this.ctx;
      const t0 = ctx.currentTime;
      for (let i = 0; i < blasts; i++) {
        const t = t0 + i * 0.28;
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(2150, t);
        osc.frequency.linearRampToValueAtTime(2350, t + 0.09);
        osc.frequency.linearRampToValueAtTime(2150, t + 0.18);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.14, t + 0.02);
        gain.gain.setValueAtTime(0.14, t + 0.16);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      }
    } catch { /* silent */ }
  }

  // A rising swell of noise plus a little melody: the crowd after a goal.
  goalCheer() {
    if (!this.ctx || this.muted) return;
    try {
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const len = ctx.sampleRate * 1.6;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(500, t);
      filter.frequency.linearRampToValueAtTime(1100, t + 1.2);
      filter.Q.value = 0.8;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.5, t + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(t);
      [523, 659, 784].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const g = ctx.createGain();
        const st = t + 0.1 + i * 0.09;
        g.gain.setValueAtTime(0.0001, st);
        g.gain.exponentialRampToValueAtTime(0.12, st + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, st + 0.5);
        osc.connect(g).connect(ctx.destination);
        osc.start(st);
        osc.stop(st + 0.55);
      });
    } catch { /* silent */ }
  }

  // A dull glove thud for a save.
  saveThud() {
    if (!this.ctx || this.muted) return;
    try {
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(70, t + 0.1);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.3, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.14);
    } catch { /* silent */ }
  }
}
