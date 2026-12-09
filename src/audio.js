// Procedural Web Audio API synthesizer for Ashfall Protocol.

export class TacticalAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.24;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.24, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  _osc({ type = 'triangle', f0 = 320, f1 = 140, dur = 0.14, vol = 0.3, delay = 0 }) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(24, f1), t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  playCardSelect() {
    this._osc({ type: 'sine', f0: 520, f1: 720, dur: 0.06, vol: 0.18 });
  }

  playMove() {
    this._osc({ type: 'sawtooth', f0: 160, f1: 420, dur: 0.15, vol: 0.22 });
  }

  playImpact() {
    this._osc({ type: 'sawtooth', f0: 150, f1: 42, dur: 0.2, vol: 0.38 });
    this._osc({ type: 'square', f0: 95, f1: 35, dur: 0.18, vol: 0.25, delay: 0.02 });
  }

  playArc() {
    this._osc({ type: 'sawtooth', f0: 1200, f1: 340, dur: 0.16, vol: 0.24 });
    this._osc({ type: 'triangle', f0: 880, f1: 1600, dur: 0.12, vol: 0.18, delay: 0.04 });
  }

  playShield() {
    this._osc({ type: 'sine', f0: 360, f1: 680, dur: 0.18, vol: 0.24 });
    this._osc({ type: 'triangle', f0: 540, f1: 810, dur: 0.16, vol: 0.18, delay: 0.04 });
  }

  playChasmKill() {
    this._osc({ type: 'sawtooth', f0: 480, f1: 58, dur: 0.36, vol: 0.35 });
    this._osc({ type: 'sine', f0: 660, f1: 990, dur: 0.16, vol: 0.22, delay: 0.18 });
  }

  playVictory() {
    [392, 493.88, 587.33, 783.99].forEach((f, i) => {
      this._osc({ type: 'triangle', f0: f, f1: f * 1.01, dur: 0.24, vol: 0.22, delay: i * 0.08 });
    });
  }
}
