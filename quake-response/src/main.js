/* Main Controller & EOC HUD for QuakeResponse: Metro Command */
(function () {
  'use strict';

  class QuakeGame {
    constructor() {
      this.canvas = document.getElementById('cityCanvas');
      this.renderer = new window.CityRenderer(this.canvas);
      this.audio = new window.QuakeAudio();
      this.sim = new window.QuakeSimulation(this.audio);
      this.lastTime = performance.now();
      this.alertTimer = null;

      this.el = {
        hud: document.getElementById('hud'),
        fleetBar: document.getElementById('fleetBar'),
        unitCards: document.getElementById('unitCards'),
        magBadge: document.getElementById('magBadge'),
        waveVal: document.getElementById('waveVal'),
        savedVal: document.getElementById('savedVal'),
        stabilityVal: document.getElementById('stabilityVal'),
        timeVal: document.getElementById('timeVal'),
        btnSpeed: document.getElementById('btnSpeed'),
        btnPause: document.getElementById('btnPause'),
        btnAudio: document.getElementById('btnAudio'),
        btnRestart: document.getElementById('btnRestart'),
        alertBanner: document.getElementById('alertBanner'),
        titleOverlay: document.getElementById('titleOverlay'),
        btnStart: document.getElementById('btnStart'),
        endOverlay: document.getElementById('endOverlay'),
        endEyebrow: document.getElementById('endEyebrow'),
        endTitle: document.getElementById('endTitle'),
        endSaved: document.getElementById('endSaved'),
        endStability: document.getElementById('endStability'),
        endCleared: document.getElementById('endCleared'),
        btnPlayAgain: document.getElementById('btnPlayAgain')
      };

      this.bindEvents();
      this.renderFleetCards();
      requestAnimationFrame((t) => this.loop(t));
    }

    startShift() {
      this.audio.unlock();
      this.sim.start();
      this.el.titleOverlay.classList.add('hidden');
      this.el.endOverlay.classList.add('hidden');
      this.el.hud.classList.remove('hidden');
      this.el.fleetBar.classList.remove('hidden');
      this.showAlert('EARTHQUAKE M 6.4 — Dispatch units to schools, homes, and blocked roads!');
      this.syncHUD();
    }

    showAlert(msg) {
      this.el.alertBanner.textContent = msg;
      this.el.alertBanner.classList.remove('hidden');
      clearTimeout(this.alertTimer);
      this.alertTimer = setTimeout(() => this.el.alertBanner.classList.add('hidden'), 3200);
    }

    renderFleetCards() {
      this.el.unitCards.innerHTML = '';
      for (const u of this.sim.units) {
        const btn = document.createElement('button');
        btn.className = `unit-card${u.id === this.sim.selectedUnitId ? ' selected' : ''}`;
        btn.innerHTML = `
          <div class="unit-icon" style="background:${u.color};color:#07111c">${u.code}</div>
          <div class="unit-meta">
            <span class="unit-name">${u.name}</span>
            <span class="unit-status">${u.status}${u.carrying > 0 ? ` (${u.carrying} pt)` : ''}</span>
          </div>
        `;
        btn.addEventListener('click', () => {
          this.audio.unlock();
          this.sim.selectedUnitId = u.id;
          this.renderFleetCards();
        });
        this.el.unitCards.appendChild(btn);
      }
    }

    syncHUD() {
      this.el.magBadge.textContent = `M ${this.sim.magnitude.toFixed(1)}`;
      this.el.waveVal.textContent = `${this.sim.wave}/3`;
      this.el.savedVal.textContent = `${this.sim.saved}`;
      this.el.stabilityVal.textContent = `${Math.round(this.sim.stability)}%`;
      this.el.stabilityVal.className = `stat-val ${this.sim.stability < 35 ? 'danger' : (this.sim.stability < 65 ? 'warn' : 'good')}`;

      const mins = Math.floor(this.sim.timeLeft / 60);
      const secs = Math.floor(this.sim.timeLeft % 60);
      this.el.timeVal.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      this.el.btnSpeed.textContent = `${this.sim.speed}×`;
      this.el.btnPause.textContent = this.sim.paused ? 'Resume' : 'Pause';
      this.renderFleetCards();
    }

    bindEvents() {
      window.addEventListener('resize', () => this.renderer.resize());
      this.el.btnStart.addEventListener('click', () => this.startShift());
      this.el.btnPlayAgain.addEventListener('click', () => this.startShift());
      this.el.btnRestart.addEventListener('click', () => this.startShift());

      this.el.btnSpeed.addEventListener('click', () => {
        this.sim.speed = this.sim.speed === 1 ? 2 : 1;
        this.syncHUD();
      });
      this.el.btnPause.addEventListener('click', () => {
        this.sim.paused = !this.sim.paused;
        this.syncHUD();
      });
      this.el.btnAudio.addEventListener('click', () => {
        this.audio.unlock();
        this.el.btnAudio.textContent = this.audio.toggle() ? 'SFX On' : 'Muted';
      });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.sim.state !== 'playing') return;
        this.audio.unlock();
        const pt = this.renderer.screenToVirtual(e.clientX, e.clientY);

        // Click on a unit directly selects it
        for (const u of this.sim.units) {
          if (Math.hypot(pt.x - u.x, pt.y - u.y) <= 22) {
            this.sim.selectedUnitId = u.id;
            this.renderFleetCards();
            return;
          }
        }

        const res = this.sim.dispatchUnit(this.sim.selectedUnitId, pt.x, pt.y);
        if (res && !res.ok) this.showAlert(res.msg);
        this.renderFleetCards();
      });

      window.addEventListener('keydown', (e) => {
        if (this.sim.state !== 'playing') return;
        const k = e.key.toLowerCase();
        if (['1', '2', '3', '4'].includes(k)) {
          this.sim.selectedUnitId = `u${k}`;
          this.renderFleetCards();
        } else if (k === 'p' || k === ' ') {
          e.preventDefault();
          this.sim.paused = !this.sim.paused;
          this.syncHUD();
        } else if (k === 'f') {
          this.sim.speed = this.sim.speed === 1 ? 2 : 1;
          this.syncHUD();
        } else if (k === 'r') {
          this.startShift();
        }
      });
    }

    loop(now) {
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;

      this.sim.update(dt, (msg) => this.showAlert(msg));
      this.renderer.render(this.sim);

      if (this.sim.state === 'playing') {
        this.syncHUD();
      } else if ((this.sim.state === 'won' || this.sim.state === 'lost') && this.el.endOverlay.classList.contains('hidden')) {
        this.el.endEyebrow.textContent = this.sim.state === 'won' ? 'SHIFT COMPLETE' : 'EMERGENCY OVERWHELMED';
        this.el.endTitle.textContent = this.sim.state === 'won' ? 'City Stabilized' : 'Infrastructure Collapsed';
        this.el.endSaved.textContent = `${this.sim.saved}`;
        this.el.endStability.textContent = `${Math.round(this.sim.stability)}%`;
        this.el.endCleared.textContent = `${this.sim.cleared}`;
        this.el.endOverlay.classList.remove('hidden');
      }

      requestAnimationFrame((t) => this.loop(t));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.quakeGame = new QuakeGame();
  });
})();
