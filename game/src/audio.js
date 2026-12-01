// audio.js — every sound is synthesised with WebAudio oscillators and noise.
// One job: the sound engine. No game logic, no DOM except the AudioContext itself.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuf = null;
  }

  // Created on the first user gesture (browsers block audio before one).
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const len = Math.floor(this.ctx.sampleRate * 0.5);
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, dur, type, gain, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, gain, filterFreq = 1200, delay = 0) {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(this.ctx.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  shoot() {
    this.tone(920, 0.07, 'square', 0.045, 620);
  }

  explosion() {
    this.noise(0.28, 0.22, 900);
    this.tone(220, 0.25, 'sine', 0.2, 42);
  }

  graze() {
    this.tone(1350, 0.035, 'sine', 0.07, 1750);
  }

  hit() {
    this.noise(0.3, 0.3, 500);
    this.tone(130, 0.32, 'sine', 0.3, 48);
  }

  nova() {
    this.tone(200, 0.55, 'sawtooth', 0.12, 1900);
    this.tone(400, 0.5, 'sine', 0.1, 2400, 0.05);
    this.noise(0.4, 0.08, 4000);
  }

  waveClear() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.12, null, i * 0.09));
  }

  gameOver() {
    const notes = [392, 329.63, 261.63, 196];
    notes.forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.14, null, i * 0.22));
  }
}
