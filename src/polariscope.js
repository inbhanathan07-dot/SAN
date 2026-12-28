/* Optical Polariscope & Move/Refund Puzzle Engine */
(function () {
  'use strict';

  const STEP_DEG = 30;
  const MOD_DEG = 180;

  function normAngle(deg) {
    let a = deg % MOD_DEG;
    if (a < 0) a += MOD_DEG;
    // Snap cleanly to integer multiple to prevent float drift
    return Math.round(a / STEP_DEG) * STEP_DEG % MOD_DEG;
  }

  function angleDiff180(a, b) {
    const d = Math.abs(normAngle(a) - normAngle(b));
    return Math.min(d, MOD_DEG - d);
  }

  function detentDistance(a, b) {
    return Math.round(angleDiff180(a, b) / STEP_DEG);
  }

  class PolariscopeState {
    constructor(levelDef) {
      this.level = levelDef;
      this.reset();
    }

    reset() {
      this.valves = {};
      this.valveOrder = [];
      for (const v of this.level.valves) {
        this.valves[v.id] = {
          def: v,
          angle: normAngle(v.angle),
          visualAngle: v.angle,
          angularVel: 0,
          flash: 0
        };
        this.valveOrder.push(v.id);
      }

      this.movesLeft = this.level.moves;
      this.movesSpent = 0;
      this.refundsEarned = 0;
      this.claimedRefunds = new Set(); // 'CROSS' or bridge.id
      this.history = [];
      this.bridgeStates = {};
      this.crossWasLocked = false;

      // Initialize current optical status WITHOUT triggering refunds on load
      this.recompute(true);
    }

    getAngle(id) {
      if (this.valves[id]) return this.valves[id].angle;
      if (id === 'A' && !this.level.hasCrossPair && this.valves.P) {
        return normAngle(this.valves.P.angle + 90);
      }
      return 0;
    }

    getCrossDiff() {
      const p = this.getAngle('P');
      const a = this.getAngle('A');
      return angleDiff180(p, a);
    }

    getCrossTransmission() {
      if (!this.level.hasCrossPair) return 1;
      const rad = (this.getCrossDiff() * Math.PI) / 180;
      return Math.pow(Math.sin(rad), 2);
    }

    getBeamAngle() {
      return this.getAngle('P');
    }

    isExactMatch(valveId) {
      const targetAngle = this.getAngle(valveId);
      return this.level.bridges.some(
        b => !b.safePass && b.valveId === valveId && b.targetAngle === targetAngle && (!b.requiresCross || this.isCrossLocked())
      );
    }

    isCrossLocked() {
      if (!this.level.hasCrossPair) return true;
      return this.getCrossDiff() === 90;
    }

    hasUnclaimedCrossRefund() {
      return Boolean(this.level.hasCrossPair && this.level.crossRefund && !this.claimedRefunds.has('CROSS'));
    }

    getLockSummary() {
      let total = 0;
      let locked = 0;
      for (const b of this.level.bridges) {
        if (b.safePass || b.targetAngle === undefined) continue;
        total++;
        if (this.bridgeStates[b.id] && this.bridgeStates[b.id].locked) locked++;
      }
      return { locked, total, allLocked: locked === total };
    }

    snapshot() {
      const angles = {};
      for (const id of this.valveOrder) angles[id] = this.valves[id].angle;
      return {
        angles,
        movesLeft: this.movesLeft,
        movesSpent: this.movesSpent,
        refundsEarned: this.refundsEarned,
        claimedRefunds: Array.from(this.claimedRefunds),
        crossWasLocked: this.crossWasLocked
      };
    }

    undo() {
      if (this.history.length === 0) return false;
      const snap = this.history.pop();
      for (const id of this.valveOrder) {
        const target = snap.angles[id];
        this.valves[id].angle = target;
      }
      this.movesLeft = snap.movesLeft;
      this.movesSpent = snap.movesSpent;
      this.refundsEarned = snap.refundsEarned;
      this.claimedRefunds = new Set(snap.claimedRefunds);
      this.crossWasLocked = snap.crossWasLocked;
      this.recompute(true);
      return true;
    }

    /* Rotate a valve by deltaSteps (+1 = +30° CW, -1 = -30° CCW).
     * Returns an event report object describing cost, refunds, locks, couplings.
     */
    rotateValve(valveId, deltaSteps) {
      const v = this.valves[valveId];
      if (!v || deltaSteps === 0) return { moved: false };
      if (this.movesLeft <= 0) {
        return { moved: false, reason: 'no_moves' };
      }

      const steps = deltaSteps > 0 ? 1 : -1;
      this.history.push(this.snapshot());

      this.movesLeft -= 1;
      this.movesSpent += 1;

      const affected = [{ id: valveId, delta: steps }];
      v.angle = normAngle(v.angle + steps * STEP_DEG);
      v.flash = 1.0;

      // Propagate mechanical gear couplings
      if (v.def.couplings && v.def.couplings.length > 0) {
        for (const c of v.def.couplings) {
          const tv = this.valves[c.target];
          if (!tv) continue;
          const cd = steps * c.ratio;
          tv.angle = normAngle(tv.angle + cd * STEP_DEG);
          tv.flash = 0.85;
          affected.push({ id: c.target, delta: cd });
        }
      }

      const result = this.recompute(false);
      result.moved = true;
      result.affected = affected;
      result.step = steps;
      return result;
    }

    recompute(silent) {
      const crossTrans = this.getCrossTransmission();
      const crossLocked = this.isCrossLocked();
      const refunds = [];
      const newlyLockedBridges = [];
      let newlyCrossLocked = false;

      if (crossLocked && !this.crossWasLocked) {
        newlyCrossLocked = true;
        if (!silent && this.level.hasCrossPair && this.level.crossRefund && !this.claimedRefunds.has('CROSS')) {
          this.claimedRefunds.add('CROSS');
          this.movesLeft += 1;
          this.refundsEarned += 1;
          refunds.push({ kind: 'CROSS', label: 'CROSS-LOCK +1', bridgeId: null });
        }
      }
      this.crossWasLocked = crossLocked;

      for (const b of this.level.bridges) {
        const prev = this.bridgeStates[b.id] || {
          locked: false,
          reveal: 0.1,
          resonance: 0,
          matchRatio: 0,
          annealed: false
        };

        if (b.safePass || b.targetAngle === undefined) {
          this.bridgeStates[b.id] = {
            locked: true,
            reveal: 1,
            resonance: b.staticHazard ? 0 : 0.45,
            matchRatio: 1,
            annealed: false,
            angleDiff: 0
          };
          continue;
        }

        const va = this.getAngle(b.valveId);
        const diff = angleDiff180(va, b.targetAngle); // 0, 30, 60, 90
        const axisAlignment = 1 - diff / 90; // 1 at exact match, 0 at 90° off

        // Photoelastic reveal combines cross transmission with axis closeness
        // Even before exact lock, turning the filter smoothly reveals stress lines & hidden fractures!
        const rawReveal = b.requiresCross
          ? Math.max(0.08, crossTrans * (0.28 + 0.72 * Math.pow(axisAlignment, 0.85)))
          : Math.max(0.14, 0.18 + 0.82 * Math.pow(axisAlignment, 0.85));

        const locked = diff === 0 && (!b.requiresCross || crossLocked);
        const resonance = locked ? 1 : (axisAlignment * (b.requiresCross ? crossTrans : 1)) * 0.78;

        if (locked && !prev.locked) {
          newlyLockedBridges.push(b);
          if (!silent && b.refund !== false && !this.claimedRefunds.has(b.id)) {
            this.claimedRefunds.add(b.id);
            this.movesLeft += 1;
            this.refundsEarned += 1;
            refunds.push({ kind: 'BRIDGE', label: `${b.label} +1`, bridgeId: b.id });
          }
        }

        this.bridgeStates[b.id] = {
          locked,
          reveal: rawReveal,
          resonance,
          matchRatio: axisAlignment,
          annealed: locked,
          angleDiff: diff,
          hasRefund: b.refund !== false && !this.claimedRefunds.has(b.id)
        };
      }

      return {
        crossLocked,
        crossTransmission: crossTrans,
        newlyCrossLocked,
        newlyLockedBridges,
        refunds,
        allLocked: this.getLockSummary().allLocked
      };
    }
  }

  window.Polariscope = {
    STEP_DEG,
    MOD_DEG,
    normAngle,
    angleDiff180,
    detentDistance,
    PolariscopeState
  };
})();
