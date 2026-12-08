// Procedural Web Audio API synthesizer — zero external assets required.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.masterGain = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.25;
    this.masterGain.connect(this.ctx.destination);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.25, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _tone({ type = 'sine', freqStart = 440, freqEnd = 220, duration = 0.12, volume = 0.3, delay = 0 }) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playShoot() {
    this._tone({ type: 'triangle', freqStart: 780, freqEnd: 260, duration: 0.08, volume: 0.22 });
  }

  playDash() {
    this._tone({ type: 'sawtooth', freqStart: 220, freqEnd: 880, duration: 0.16, volume: 0.24 });
    this._tone({ type: 'sine', freqStart: 520, freqEnd: 1120, duration: 0.12, volume: 0.15, delay: 0.03 });
  }

  playGraze() {
    this._tone({ type: 'sine', freqStart: 960, freqEnd: 1440, duration: 0.07, volume: 0.18 });
  }

  playHit() {
    this._tone({ type: 'square', freqStart: 190, freqEnd: 70, duration: 0.09, volume: 0.18 });
  }

  playKill(combo = 1) {
    const pitchBoost = Math.min(combo * 24, 360);
    this._tone({ type: 'sawtooth', freqStart: 320 + pitchBoost, freqEnd: 95, duration: 0.15, volume: 0.25 });
    this._tone({ type: 'triangle', freqStart: 560 + pitchBoost, freqEnd: 180, duration: 0.12, volume: 0.15, delay: 0.02 });
  }

  playPlayerDamage() {
    this._tone({ type: 'sawtooth', freqStart: 160, freqEnd: 45, duration: 0.28, volume: 0.45 });
    this._tone({ type: 'square', freqStart: 110, freqEnd: 38, duration: 0.25, volume: 0.3, delay: 0.04 });
  }

  playWaveClear() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      this._tone({ type: 'triangle', freqStart: freq, freqEnd: freq * 1.02, duration: 0.2, volume: 0.22, delay: i * 0.07 });
    });
  }

  playUpgrade() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this._tone({ type: 'sine', freqStart: freq, freqEnd: freq, duration: 0.18, volume: 0.24, delay: i * 0.05 });
    });
  }

  playBossWarning() {
    for (let i = 0; i < 3; i++) {
      this._tone({ type: 'sawtooth', freqStart: 220, freqEnd: 150, duration: 0.22, volume: 0.3, delay: i * 0.28 });
    }
  }
}
