/* Main controller, input handling, HUD sync & persistence for Frost-Valve Polariscope */
(function () {
  'use strict';

  const STORAGE_KEY = 'frost_valve_polariscope_progress_v1';

  class FrostValveGame {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.renderer = new window.VaultRenderer(this.canvas);
      this.audio = new window.FrostAudio();
      this.levels = window.VAULT_LEVELS;

      this.progress = this.loadProgress();
      this.levelIndex = 0;
      this.screen = 'title'; // 'title' | 'playing' | 'select' | 'complete'

      this.polar = new window.Polariscope.PolariscopeState(this.levels[0]);
      this.physics = new window.VaultPhysics(this.levels[0], this.polar, this.audio);

      this.uiState = {
        hoveredValve: null,
        activeValve: null,
        focusedValve: 'P',
        hideConsole: true
      };

      this.drag = null; // { valveId, startAngleDeg, accumDeg }
      this.toastTimer = null;
      this.lastTime = performance.now();

      this.cacheDom();
      this.bindEvents();
      this.buildSectorGrid();
      this.syncHUD();

      requestAnimationFrame((now) => this.loop(now));
    }

    cacheDom() {
      this.el = {
        hud: document.getElementById('hud'),
        controlsHint: document.getElementById('controlsHint'),
        sectorCode: document.getElementById('sectorCode'),
        sectorName: document.getElementById('sectorName'),
        sectorHint: document.getElementById('sectorHint'),
        movesCard: document.getElementById('movesCard'),
        movesLeft: document.getElementById('movesLeft'),
        refundCount: document.getElementById('refundCount'),
        lockCount: document.getElementById('lockCount'),
        btnLevels: document.getElementById('btnLevels'),
        btnUndo: document.getElementById('btnUndo'),
        btnReset: document.getElementById('btnReset'),
        btnAudio: document.getElementById('btnAudio'),
        audioOnIcon: document.getElementById('audioOnIcon'),
        audioOffIcon: document.getElementById('audioOffIcon'),
        btnLaunch: document.getElementById('btnLaunch'),
        launchLabel: document.getElementById('launchLabel'),
        toast: document.getElementById('toast'),
        titleOverlay: document.getElementById('titleOverlay'),
        btnPlay: document.getElementById('btnPlay'),
        btnTitleSectors: document.getElementById('btnTitleSectors'),
        levelSelectOverlay: document.getElementById('levelSelectOverlay'),
        btnCloseLevels: document.getElementById('btnCloseLevels'),
        sectorGrid: document.getElementById('sectorGrid'),
        completeOverlay: document.getElementById('completeOverlay'),
        completeTitle: document.getElementById('completeTitle'),
        completeStars: document.getElementById('completeStars'),
        statMoves: document.getElementById('statMoves'),
        statRefunds: document.getElementById('statRefunds'),
        statLeft: document.getElementById('statLeft'),
        btnReplay: document.getElementById('btnReplay'),
        btnNextSector: document.getElementById('btnNextSector'),
        nextBtnLabel: document.getElementById('nextBtnLabel')
      };
    }

    loadProgress() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : { stars: {} };
      } catch (e) {
        return { stars: {} };
      }
    }

    saveProgress() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.progress));
      } catch (e) {}
    }

    loadLevel(index) {
      this.levelIndex = Math.max(0, Math.min(this.levels.length - 1, index));
      const lvl = this.levels[this.levelIndex];
      this.polar = new window.Polariscope.PolariscopeState(lvl);
      this.physics.setLevel(lvl, this.polar);
      this.uiState.focusedValve = lvl.valves[0].id;
      this.uiState.activeValve = null;
      this.uiState.hideConsole = false;
      this.drag = null;

      this.screen = 'playing';
      this.el.titleOverlay.classList.add('hidden');
      this.el.levelSelectOverlay.classList.add('hidden');
      this.el.completeOverlay.classList.add('hidden');
      this.el.hud.classList.remove('hidden');
      this.el.controlsHint.classList.remove('hidden');
      this.syncHUD();
      this.buildSectorGrid();
    }

    resetLevel() {
      this.audio.unlock();
      this.audio.playUndo();
      this.polar.reset();
      this.physics.resetRun();
      this.syncHUD();
      this.showToast('Sector reset — valve angles & moves restored', '');
    }

    undoMove() {
      this.audio.unlock();
      if (this.physics.mode === 'running' || this.physics.mode === 'failed') {
        this.physics.resetRun();
      }
      if (this.polar.undo()) {
        this.audio.playUndo();
        this.syncHUD();
      } else {
        this.audio.playBlocked();
      }
    }

    handleRotate(valveId, steps) {
      if (this.screen !== 'playing') return;
      this.audio.unlock();
      if (this.physics.mode === 'failed' || this.physics.mode === 'running') {
        this.physics.resetRun();
      }
      if (this.physics.mode === 'won') return;

      const res = this.polar.rotateValve(valveId, steps);
      if (!res.moved) {
        if (res.reason === 'no_moves') {
          this.audio.playBlocked();
          this.pulseMovesCard('zero-moves');
          this.showToast('0 moves left — Test Launch, Undo (Z), or Reset (R)', 'danger');
        }
        return;
      }

      this.uiState.focusedValve = valveId;
      const pitch = this.polar.getAngle(valveId) / 30;
      const coupled = res.affected && res.affected.length > 1;
      this.audio.playDetent(pitch, coupled);

      this.physics.spawnFilterGlow(valveId, res.crossLocked);
      this.physics.spawnRefundEffects(res);
      if (res.refunds && res.refunds.length > 0) {
        this.pulseMovesCard('pulse-refund');
        const names = res.refunds.map(r => r.label).join(' · ');
        this.showToast(`EXACT MATCH! ${names}`, 'gold');
      } else if (this.physics.getOutcome() === 'out_of_moves') {
        this.audio.playBlocked();
        this.pulseMovesCard('zero-moves');
        this.showToast('Out of moves! Press Undo (Z) or Reset (R) to retry', 'danger');
      } else if (res.allLocked) {
        this.showToast('All stress lines locked — press LAUNCH (Space)!', '');
      }

      this.syncHUD();
    }

    launchProbe() {
      if (this.screen !== 'playing') return;
      this.audio.unlock();
      if (this.physics.mode === 'running') {
        this.physics.resetRun();
        this.syncHUD();
        return;
      }
      this.physics.launch();
      this.syncHUD();
    }

    onPhysicsEvent(evt) {
      if (evt.type === 'refund_orb_arrived') {
        this.pulseMovesCard('pulse-refund');
      } else if (evt.type === 'shattered') {
        const msg = evt.reason === 'deep'
          ? 'Deep fracture cannot weld — lock the ramp to vault over it!'
          : (evt.reason === 'fracture'
            ? 'Un-annealed frost fracture shattered the span!'
            : 'Bridge unstable — match the target stress axis first!');
        this.showToast(msg, 'danger');
        this.syncHUD();
      } else if (evt.type === 'fail_ready') {
        // Keep puzzle state intact so player can immediately tweak valves or re-launch!
        this.physics.resetRun();
        this.syncHUD();
      } else if (evt.type === 'won') {
        this.syncHUD();
        setTimeout(() => this.showLevelComplete(), 750);
      }
    }

    showLevelComplete() {
      if (this.physics.mode !== 'won') return;
      const lvl = this.levels[this.levelIndex];
      const left = this.polar.movesLeft;
      const refunds = this.polar.refundsEarned;

      // 3-star scoring: 1 star clear, 2 stars claimed most refunds, 3 stars optimal/high reserve
      let stars = 1;
      if (left >= 1 || refunds >= 1) stars = 2;
      if (left >= 2 || (lvl.id === 6 && left >= 1)) stars = 3;

      const prevBest = this.progress.stars[lvl.id] || 0;
      if (stars > prevBest) {
        this.progress.stars[lvl.id] = stars;
        this.saveProgress();
      }

      this.el.completeTitle.textContent = `Sector ${lvl.code} · ${lvl.name}`;
      this.el.statMoves.textContent = `${this.polar.movesSpent}`;
      this.el.statRefunds.textContent = `+${refunds}`;
      this.el.statLeft.textContent = `${left}`;
      this.el.completeStars.innerHTML = [1, 2, 3].map((s, idx) =>
        `<span class="star-glyph ${s <= stars ? 'earned' : ''}" style="animation-delay:${idx * 0.12}s">★</span>`
      ).join('');

      const isLast = this.levelIndex === this.levels.length - 1;
      this.el.nextBtnLabel.textContent = isLast ? 'All Sectors' : 'Next Sector';

      this.screen = 'complete';
      this.el.completeOverlay.classList.remove('hidden');
      this.buildSectorGrid();
    }

    pulseMovesCard(cls) {
      this.el.movesCard.classList.remove('pulse-refund');
      void this.el.movesCard.offsetWidth;
      this.el.movesCard.classList.add(cls);
      setTimeout(() => this.el.movesCard.classList.remove(cls), 520);
    }

    showToast(text, kind) {
      this.el.toast.textContent = text;
      this.el.toast.className = `toast${kind ? ' ' + kind : ''}`;
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => {
        this.el.toast.classList.add('hidden');
      }, 2600);
    }

    syncHUD() {
      const lvl = this.levels[this.levelIndex];
      const locks = this.polar.getLockSummary();

      this.el.sectorCode.textContent = lvl.code;
      this.el.sectorName.textContent = lvl.name;
      this.el.sectorHint.textContent = lvl.hint;
      this.el.movesLeft.textContent = `${this.polar.movesLeft}`;
      this.el.refundCount.textContent = `+${this.polar.refundsEarned}`;
      this.el.lockCount.textContent = `${locks.locked}/${locks.total}`;
      this.el.lockCount.classList.toggle('ready', locks.allLocked);

      this.el.movesCard.classList.toggle('low-moves', this.polar.movesLeft === 1 && !locks.allLocked);
      this.el.movesCard.classList.toggle('zero-moves', this.polar.movesLeft === 0 && !locks.allLocked);

      this.el.btnUndo.disabled = this.polar.history.length === 0;
      this.el.btnUndo.classList.toggle('attention', this.polar.movesLeft === 0 && !locks.allLocked);
      this.el.btnReset.classList.toggle('attention', this.polar.movesLeft === 0 && !locks.allLocked && this.polar.history.length === 0);

      if (this.physics.mode === 'running') {
        this.el.btnLaunch.classList.add('running');
        this.el.btnLaunch.classList.remove('ready');
        this.el.launchLabel.textContent = 'ABORT';
      } else {
        this.el.btnLaunch.classList.remove('running');
        this.el.btnLaunch.classList.toggle('ready', locks.allLocked);
        this.el.launchLabel.textContent = 'LAUNCH';
      }
    }

    buildSectorGrid() {
      this.el.sectorGrid.innerHTML = '';
      this.levels.forEach((lvl, idx) => {
        const stars = this.progress.stars[lvl.id] || 0;
        const btn = document.createElement('button');
        btn.className = `sector-tile${idx === this.levelIndex && this.screen !== 'title' ? ' active' : ''}${stars > 0 ? ' cleared' : ''}`;
        const starStr = [1, 2, 3].map(s => (s <= stars ? '★' : '☆')).join('');
        btn.innerHTML = `
          <div class="tile-top">
            <span class="tile-num">${lvl.code}</span>
            <span class="tile-stars">${starStr}</span>
          </div>
          <div class="tile-title">${lvl.name}</div>
          <div class="tile-tag">${lvl.tag} · ${lvl.moves} MOVES</div>
        `;
        btn.addEventListener('click', () => {
          this.audio.unlock();
          this.loadLevel(idx);
        });
        this.el.sectorGrid.appendChild(btn);
      });
    }

    hitTestValve(vx, vy) {
      if (this.screen !== 'playing' || this.uiState.hideConsole) return null;
      const lvl = this.levels[this.levelIndex];
      for (const v of lvl.valves) {
        const btnOff = v.r + 26;
        // Left '-' button wing
        if (Math.hypot(vx - (v.x - btnOff), vy - v.y) <= 18) {
          return { kind: 'step', valveId: v.id, steps: -1 };
        }
        // Right '+' button wing
        if (Math.hypot(vx - (v.x + btnOff), vy - v.y) <= 18) {
          return { kind: 'step', valveId: v.id, steps: 1 };
        }
        // Main rotary dial
        if (Math.hypot(vx - v.x, vy - v.y) <= v.r + 10) {
          return { kind: 'dial', valveId: v.id, v };
        }
      }
      return null;
    }

    bindEvents() {
      window.addEventListener('resize', () => this.renderer.resize());

      // UI Buttons
      this.el.btnPlay.addEventListener('click', () => {
        this.audio.unlock();
        this.loadLevel(0);
      });
      this.el.btnTitleSectors.addEventListener('click', () => {
        this.audio.unlock();
        this.el.titleOverlay.classList.add('hidden');
        this.el.levelSelectOverlay.classList.remove('hidden');
        this.screen = 'select';
      });
      this.el.btnLevels.addEventListener('click', () => {
        this.audio.unlock();
        this.buildSectorGrid();
        this.el.levelSelectOverlay.classList.remove('hidden');
        this.screen = 'select';
      });
      this.el.btnCloseLevels.addEventListener('click', () => {
        this.el.levelSelectOverlay.classList.add('hidden');
        if (this.uiState.hideConsole) {
          this.el.titleOverlay.classList.remove('hidden');
          this.screen = 'title';
        } else {
          this.screen = 'playing';
        }
      });
      this.el.btnUndo.addEventListener('click', () => this.undoMove());
      this.el.btnReset.addEventListener('click', () => this.resetLevel());
      this.el.btnLaunch.addEventListener('click', () => this.launchProbe());
      this.el.btnAudio.addEventListener('click', () => {
        this.audio.unlock();
        const on = this.audio.toggle();
        this.el.audioOnIcon.classList.toggle('hidden', !on);
        this.el.audioOffIcon.classList.toggle('hidden', on);
      });
      this.el.btnReplay.addEventListener('click', () => this.loadLevel(this.levelIndex));
      this.el.btnNextSector.addEventListener('click', () => {
        if (this.levelIndex < this.levels.length - 1) {
          this.loadLevel(this.levelIndex + 1);
        } else {
          this.el.completeOverlay.classList.add('hidden');
          this.el.levelSelectOverlay.classList.remove('hidden');
          this.screen = 'select';
        }
      });

      // Canvas Pointer Controls (smooth dial dragging + crisp wing clicks)
      this.canvas.addEventListener('pointerdown', (e) => {
        this.audio.unlock();
        const pt = this.renderer.screenToVirtual(e.clientX, e.clientY);
        const hit = this.hitTestValve(pt.x, pt.y);
        if (!hit) return;

        if (hit.kind === 'step') {
          this.handleRotate(hit.valveId, hit.steps);
          return;
        }

        const v = hit.v;
        const startAng = Math.atan2(pt.y - v.y, pt.x - v.x) * (180 / Math.PI);
        this.drag = {
          valveId: v.id,
          cx: v.x,
          cy: v.y,
          lastAng: startAng,
          accumDeg: 0,
          pointerId: e.pointerId
        };
        this.uiState.activeValve = v.id;
        this.uiState.focusedValve = v.id;
        this.canvas.setPointerCapture(e.pointerId);
        this.canvas.style.cursor = 'grabbing';
      });

      this.canvas.addEventListener('pointermove', (e) => {
        const pt = this.renderer.screenToVirtual(e.clientX, e.clientY);
        this.renderer.setParallax((pt.x / 1280 - 0.5) * 2, (pt.y / 720 - 0.5) * 2);

        if (this.drag) {
          const curAng = Math.atan2(pt.y - this.drag.cy, pt.x - this.drag.cx) * (180 / Math.PI);
          let delta = curAng - this.drag.lastAng;
          if (delta > 180) delta -= 360;
          if (delta < -180) delta += 360;
          this.drag.lastAng = curAng;
          this.drag.accumDeg += delta;

          // Step smoothly whenever dragged past a 30° detent threshold!
          while (this.drag.accumDeg >= 26) {
            this.drag.accumDeg -= 30;
            this.handleRotate(this.drag.valveId, 1);
          }
          while (this.drag.accumDeg <= -26) {
            this.drag.accumDeg += 30;
            this.handleRotate(this.drag.valveId, -1);
          }
          return;
        }

        const hit = this.hitTestValve(pt.x, pt.y);
        this.uiState.hoveredValve = hit ? hit.valveId : null;
        this.canvas.style.cursor = hit ? (hit.kind === 'step' ? 'pointer' : 'grab') : 'default';
      });

      const endDrag = () => {
        if (this.drag) {
          try { this.canvas.releasePointerCapture(this.drag.pointerId); } catch (err) {}
          this.drag = null;
          this.uiState.activeValve = null;
          this.canvas.style.cursor = 'default';
        }
      };
      this.canvas.addEventListener('pointerup', endDrag);
      this.canvas.addEventListener('pointercancel', endDrag);

      // Mouse wheel over a valve rotates by 1 crisp detent
      this.canvas.addEventListener('wheel', (e) => {
        if (this.screen !== 'playing') return;
        const pt = this.renderer.screenToVirtual(e.clientX, e.clientY);
        const hit = this.hitTestValve(pt.x, pt.y);
        const targetId = hit ? hit.valveId : this.uiState.focusedValve;
        if (!targetId) return;
        e.preventDefault();
        const dir = e.deltaY > 0 ? 1 : -1;
        this.handleRotate(targetId, dir);
      }, { passive: false });

      // Crisp keyboard controls
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (this.screen === 'select') {
            this.el.btnCloseLevels.click();
          } else if (this.screen === 'playing') {
            this.el.btnLevels.click();
          }
          return;
        }
        if (this.screen === 'title' && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          this.el.btnPlay.click();
          return;
        }
        if (this.screen !== 'playing') return;

        const key = e.key.toLowerCase();
        if (key === ' ') {
          e.preventDefault();
          this.launchProbe();
        } else if (key === 'arrowright' || key === 'd' || key === 'e') {
          e.preventDefault();
          this.handleRotate(this.uiState.focusedValve, 1);
        } else if (key === 'arrowleft' || key === 'a' || key === 'q') {
          e.preventDefault();
          this.handleRotate(this.uiState.focusedValve, -1);
        } else if (key === 'tab') {
          e.preventDefault();
          const order = this.polar.valveOrder;
          const idx = order.indexOf(this.uiState.focusedValve);
          this.uiState.focusedValve = order[(idx + 1) % order.length];
          this.audio.unlock();
          this.audio.playDetent(idx, false);
        } else if (key === 'z') {
          this.undoMove();
        } else if (key === 'r') {
          this.resetLevel();
        } else if (key === 'm') {
          this.el.btnAudio.click();
        }
      });
    }

    loop(now) {
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;

      // Smooth spring-like visual rotation for valve dials
      for (const id of this.polar.valveOrder) {
        const vs = this.polar.valves[id];
        // Shortest visual target relative to current angle modulo 180
        let diff = (vs.angle - (vs.visualAngle % 180 + 180) % 180);
        if (diff > 90) diff -= 180;
        if (diff < -90) diff += 180;
        if (Math.abs(diff) > 0.05) {
          vs.visualAngle += diff * Math.min(1, dt * 16);
        }
        vs.flash = Math.max(0, vs.flash - dt * 2.6);
      }

      this.physics.update(dt, (evt) => this.onPhysicsEvent(evt));
      this.renderer.render(this.levels[this.levelIndex], this.polar, this.physics, this.uiState);

      requestAnimationFrame((n) => this.loop(n));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.frostGame = new FrostValveGame();
  });
})();
