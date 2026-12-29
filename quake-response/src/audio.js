/* Procedural Web Audio SFX for QuakeResponse: Metro Command */
(function () {
  'use strict';

  class QuakeAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.master = null;
    }

    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.enabled ? 0.35 : 0;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    toggle() {
      this.enabled = !this.enabled;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.enabled ? 0.35 : 0, this.ctx.currentTime, 0.03);
      }
      return this.enabled;
    }

    _ok() {
      return this.enabled && this.ctx && this.ctx.state === 'running';
    }

    playQuake() {
      if (!this._ok()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(58, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.8);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 140;
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(lp); lp.connect(g); g.connect(this.master);
      osc.start(now); osc.stop(now + 0.92);
    }

    playDispatch() {
      if (!this._ok()) return;
      const now = this.ctx.currentTime;
      [660, 880].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + i * 0.06);
        g.gain.setValueAtTime(0.14, now + i * 0.06);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.1);
        osc.connect(g); g.connect(this.master);
        osc.start(now + i * 0.06); osc.stop(now + i * 0.06 + 0.11);
      });
    }

    playResolved() {
      if (!this._ok()) return;
      const now = this.ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + i * 0.05);
        g.gain.setValueAtTime(0.12, now + i * 0.05);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.25);
        osc.connect(g); g.connect(this.master);
        osc.start(now + i * 0.05); osc.stop(now + i * 0.05 + 0.26);
      });
    }
  }

  window.QuakeAudio = QuakeAudio;
})();
