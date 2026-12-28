/* Procedural Web Audio synthesizer for Frost-Valve Polariscope */
(function () {
  'use strict';

  class FrostAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.master = null;
      this.noiseBuffer = null;
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.enabled ? 0.42 : 0;
        this.master.connect(this.ctx.destination);
        this._buildNoiseBuffer();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    _buildNoiseBuffer() {
      const length = this.ctx.sampleRate * 1.2;
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }

    setEnabled(val) {
      this.enabled = !!val;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.enabled ? 0.42 : 0, this.ctx.currentTime, 0.03);
      }
    }

    toggle() {
      this.setEnabled(!this.enabled);
      return this.enabled;
    }

    _ready() {
      return this.enabled && this.ctx && this.ctx.state === 'running';
    }

    // Crisp mechanical brass/ice valve detent click
    playDetent(pitchOffset = 0, coupled = false) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const base = coupled ? 420 : 540;
      osc.frequency.setValueAtTime(base + pitchOffset * 32, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.055);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.07);

      // High crystalline tick
      const hi = this.ctx.createOscillator();
      const hg = this.ctx.createGain();
      hi.type = 'sine';
      hi.frequency.setValueAtTime(1920 + pitchOffset * 90, now);
      hg.gain.setValueAtTime(0.06, now);
      hg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      hi.connect(hg);
      hg.connect(this.master);
      hi.start(now);
      hi.stop(now + 0.05);
    }

    // Shimmering harmonic chord when an exact match & move refund triggers
    playExactMatch(combo = 1) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const notes = combo > 1 ? [587.33, 880, 1174.66, 1760] : [523.25, 783.99, 1046.5, 1567.98];
      notes.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        const t = now + i * 0.045;
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.14 - i * 0.02, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.55);
        osc.connect(g);
        g.connect(this.master);
        osc.start(t);
        osc.stop(t + 0.58);
      });
    }

    // Subtle soft chime for orthogonal cross-lock
    playCrossLock() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      [392.0, 587.33, 1174.66].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.03);
        g.gain.setValueAtTime(0.001, now + i * 0.03);
        g.gain.linearRampToValueAtTime(0.09, now + i * 0.03 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.45);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + i * 0.03);
        osc.stop(now + 0.48);
      });
    }

    // Glassy crystalline shimmer when a fracture welds closed
    playAnneal() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(2200, now + 0.22);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.3);
    }

    // Pneumatic cryo-airlock release on probe launch
    playLaunch() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(2200, now);
        filter.frequency.exponentialRampToValueAtTime(620, now + 0.32);
        filter.Q.value = 1.6;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        src.connect(filter);
        filter.connect(g);
        g.connect(this.master);
        src.start(now);
        src.stop(now + 0.38);
      }

      const thump = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(140, now);
      thump.frequency.exponentialRampToValueAtTime(48, now + 0.16);
      tg.gain.setValueAtTime(0.28, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      thump.connect(tg);
      tg.connect(this.master);
      thump.start(now);
      thump.stop(now + 0.2);
    }

    // Elastic icy bumper ping
    playBounce(intensity = 0.7) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const v = Math.max(0.15, Math.min(1, intensity));
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480 + v * 320, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.11);
      g.gain.setValueAtTime(0.18 * v, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    // Dramatic frost-glass shatter
    playShatter() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(1800, now);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.32, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        src.connect(hp);
        hp.connect(g);
        g.connect(this.master);
        src.start(now);
        src.stop(now + 0.45);
      }

      // Scattering glass tinkles
      const freqs = [2400, 3150, 1960, 2820, 3600, 2190];
      freqs.forEach((f, i) => {
        const t = now + i * 0.032 + Math.random() * 0.02;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f + Math.random() * 400, t);
        osc.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.09);
        g.gain.setValueAtTime(0.08, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        osc.connect(g);
        g.connect(this.master);
        osc.start(t);
        osc.stop(t + 0.12);
      });
    }

    // Soft glass thud when probe lands on intact bridge
    playLand(speed = 200) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const amp = Math.max(0.04, Math.min(0.2, speed / 1200));
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(85, now + 0.08);
      g.gain.setValueAtTime(amp, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.1);
    }

    // Uplifting cryo-vault airlock seal chord
    playComplete() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const chord = [261.63, 392.0, 493.88, 587.33, 783.99, 1046.5];
      chord.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = i < 2 ? 'triangle' : 'sine';
        const t = now + i * 0.065;
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 1.25);
        osc.connect(g);
        g.connect(this.master);
        osc.start(t);
        osc.stop(t + 1.3);
      });
    }

    // Undo / reset rewind blip
    playUndo() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.09);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.11);
    }

    // Denied / zero moves buzz
    playBlocked() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.setValueAtTime(112, now + 0.06);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 480;
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.18);
    }
  }

  window.FrostAudio = FrostAudio;
})();
