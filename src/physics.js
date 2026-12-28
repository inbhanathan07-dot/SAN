/* 2D Physics, Spring-Bridge Deflection, Fracture Shatter & Particle Engine */
(function () {
  'use strict';

  const GRAVITY = 790;
  const SUBSTEPS = 2; // Called at fixed 1/60s => effective 1/120s substeps
  const VIRTUAL_W = 1280;
  const VIRTUAL_H = 720;

  class VaultPhysics {
    constructor(level, polariscope, audio) {
      this.level = level;
      this.polar = polariscope;
      this.audio = audio;

      this.mode = 'align'; // 'align' | 'running' | 'won' | 'failed'
      this.elapsed = 0;
      this.shake = 0;
      this.failTimer = 0;
      this.failReason = '';
      this.winTimer = 0;
      this.steamTimer = 0;

      this.particles = [];
      this.shards = [];
      this.rings = [];
      this.floaters = [];
      this.refundOrbs = [];
      this.snow = [];
      this.mist = [];

      this.initAmbient();
      this.resetRun();
    }

    initAmbient() {
      this.snow = [];
      for (let i = 0; i < 62; i++) {
        this.snow.push({
          x: Math.random() * VIRTUAL_W,
          y: Math.random() * VIRTUAL_H,
          r: 0.9 + Math.random() * 2.2,
          vy: 14 + Math.random() * 28,
          vx: -8 + Math.random() * 16,
          alpha: 0.16 + Math.random() * 0.48,
          twinkle: Math.random() * Math.PI * 2
        });
      }
      this.mist = [];
      for (let i = 0; i < 9; i++) {
        this.mist.push({
          x: Math.random() * VIRTUAL_W,
          y: 350 + Math.random() * 230,
          rx: 180 + Math.random() * 190,
          ry: 38 + Math.random() * 44,
          vx: 10 + Math.random() * 16,
          alpha: 0.04 + Math.random() * 0.06
        });
      }
    }

    setLevel(level, polariscope) {
      this.level = level;
      this.polar = polariscope;
      this.shards = [];
      this.rings = [];
      this.floaters = [];
      this.refundOrbs = [];
      this.resetRun();
    }

    resetRun() {
      this.mode = 'align';
      this.failTimer = 0;
      this.failReason = '';
      this.winTimer = 0;

      const p = this.level.probe;
      this.probe = {
        x: p.x,
        y: p.y,
        r: p.r,
        vx: 0,
        vy: 0,
        angle: 0,
        omega: 0,
        grounded: false,
        onBridgeId: null,
        trail: [],
        alive: true,
        captured: false
      };

      // Initialize dynamic bridge states (hydraulic tilt spring + sag + shatter)
      this.dynBridges = {};
      for (const b of this.level.bridges) {
        const bs = this.polar.bridgeStates[b.id];
        const tiltFrac = b.tilt ? (bs.locked ? 0 : 1) : 0;
        this.dynBridges[b.id] = {
          tiltFrac,
          tiltVel: 0,
          sag: 0,
          sagVel: 0,
          sagT: 0.5,
          shattered: false,
          shatterFlash: 0,
          stressPulse: 0,
          stressPulseT: 0.5,
          annealGlow: bs.annealed ? 1 : 0,
          prevAnnealed: bs.annealed,
          hitCooldown: 0
        };
      }

      this.bumperPulses = this.level.bumpers.map(() => 0);
      this.airlockOpen = 0;
      this.exitSeal = 0;
    }

    getOutcome() {
      if (this.mode === 'won') return 'won';
      if (this.mode === 'failed') return 'lost';
      if (this.polar.movesLeft <= 0 && !this.polar.getLockSummary().allLocked) return 'out_of_moves';
      return 'active';
    }

    launch() {
      if (this.mode === 'won') return;
      this.resetRun();
      this.mode = 'running';
      const p = this.level.probe;
      this.probe.vx = p.vx;
      this.probe.vy = p.vy || 0;
      this.airlockOpen = 1;
      this.shake = Math.max(this.shake, 4);
      if (this.audio) this.audio.playLaunch();

      // Pneumatic launch steam burst
      for (let i = 0; i < 20; i++) {
        this.particles.push({
          x: p.x - 16,
          y: p.y + (Math.random() - 0.5) * 20,
          vx: 40 + Math.random() * 140,
          vy: (Math.random() - 0.5) * 90,
          r: 3 + Math.random() * 7,
          life: 0.45 + Math.random() * 0.45,
          maxLife: 0.9,
          color: '#b8f3ff',
          kind: 'mist'
        });
      }
      this.rings.push({ x: p.x, y: p.y, r: 10, maxR: 62, life: 0.4, maxLife: 0.4, color: '#8ef2ff' });
    }

    // Current live endpoints of a bridge span (including smooth hydraulic tilt!)
    getBridgeEndpoints(b) {
      const db = this.dynBridges[b.id];
      const frac = db ? db.tiltFrac : 0;
      const y1 = b.y1 + (b.tilt && b.tilt.unlockedY1Delta ? b.tilt.unlockedY1Delta * frac : 0);
      const y2 = b.y2 + (b.tilt && b.tilt.unlockedY2Delta ? b.tilt.unlockedY2Delta * frac : 0);
      return { x1: b.x1, y1, x2: b.x2, y2 };
    }

    // Spawn glowing light ring & icy sparks around a rotated cross-filter valve
    spawnFilterGlow(valveId, crossLocked) {
      const vs = this.polar.valves[valveId];
      if (!vs) return;
      const { x, y, r, accent } = vs.def;
      const color = crossLocked ? '#7bffca' : accent;
      this.rings.push({ x, y, r: r * 0.85, maxR: r + 34, life: 0.32, maxLife: 0.32, color });
      for (let i = 0; i < 6; i++) {
        const ang = (vs.angle * Math.PI) / 180 + (i * Math.PI) / 3;
        this.particles.push({
          x: x + Math.cos(ang) * r,
          y: y + Math.sin(ang) * r,
          vx: Math.cos(ang) * 48,
          vy: Math.sin(ang) * 48,
          r: 2.2,
          life: 0.28,
          maxLife: 0.28,
          color,
          kind: 'spark'
        });
      }
    }

    // Spawn a dramatic refund crystal orb that flies from world pos -> top-center Moves HUD badge
    spawnRefundEffects(events) {
      if (!events) return;

      for (const b of events.newlyLockedBridges || []) {
        const ep = this.getBridgeEndpoints(b);
        const cx = (ep.x1 + ep.x2) * 0.5;
        const cy = (ep.y1 + ep.y2) * 0.5;
        this.rings.push({ x: cx, y: cy, r: 18, maxR: 135, life: 0.65, maxLife: 0.65, color: '#78ffd6' });
        if (b.fractures && b.fractures.length > 0 && this.audio) {
          this.audio.playAnneal();
        }
        // Sparkles along the welded fractures
        for (const f of b.fractures || []) {
          if (f.type === 'camouflaged') {
            const fx = ep.x1 + (ep.x2 - ep.x1) * f.t;
            const fy = ep.y1 + (ep.y2 - ep.y1) * f.t;
            for (let i = 0; i < 12; i++) {
              const ang = Math.random() * Math.PI * 2;
              const spd = 40 + Math.random() * 120;
              this.particles.push({
                x: fx, y: fy,
                vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 20,
                r: 2 + Math.random() * 2.5,
                life: 0.45 + Math.random() * 0.35, maxLife: 0.8,
                color: i % 2 === 0 ? '#9cf8ff' : '#ffe399',
                kind: 'spark'
              });
            }
            this.floaters.push({
              x: fx, y: fy - 24, vy: -34, text: 'ANNEALED', color: '#8fffe0', life: 0.95, maxLife: 0.95, size: 12
            });
          }
        }
      }

      if (events.newlyCrossLocked && this.audio) {
        this.audio.playCrossLock();
      }

      if (events.refunds && events.refunds.length > 0) {
        if (this.audio) this.audio.playExactMatch(events.refunds.length);
        events.refunds.forEach((rf, idx) => {
          let sx = VIRTUAL_W * 0.5;
          let sy = 560;
          if (rf.bridgeId) {
            const br = this.level.bridges.find(x => x.id === rf.bridgeId);
            if (br) {
              const ep = this.getBridgeEndpoints(br);
              sx = (ep.x1 + ep.x2) * 0.5;
              sy = (ep.y1 + ep.y2) * 0.5;
            }
          }
          this.refundOrbs.push({
            x: sx, y: sy,
            sx, sy,
            cx: (sx + VIRTUAL_W * 0.5) * 0.5 + (idx % 2 === 0 ? -70 : 70),
            cy: Math.min(sy, 220) - 60,
            tx: VIRTUAL_W * 0.47, ty: 34,
            t: 0,
            dur: 0.62 + idx * 0.1
          });
          this.floaters.push({
            x: sx,
            y: sy - 38 - idx * 18,
            vy: -42,
            text: `${rf.label} REFUND`,
            color: '#ffd982',
            life: 1.25,
            maxLife: 1.25,
            size: 14
          });
        });
      }
    }

    shatterBridge(bridge, hitX, hitY, reason) {
      const db = this.dynBridges[bridge.id];
      if (!db || db.shattered) return;
      db.shattered = true;
      db.shatterFlash = 1;
      this.shake = Math.max(this.shake, 13);
      if (this.audio) this.audio.playShatter();

      const ep = this.getBridgeEndpoints(bridge);
      const pieceCount = 22;
      for (let i = 0; i < pieceCount; i++) {
        const u = i / (pieceCount - 1);
        const px = ep.x1 + (ep.x2 - ep.x1) * u + (Math.random() - 0.5) * 18;
        const py = ep.y1 + (ep.y2 - ep.y1) * u + (Math.random() - 0.5) * 10;
        const dist = Math.hypot(px - hitX, py - hitY);
        const blast = Math.max(0.25, 1 - dist / 420);
        this.shards.push({
          x: px,
          y: py,
          vx: (px - hitX) * 0.9 * blast + (Math.random() - 0.5) * 130,
          vy: -80 - Math.random() * 190 * blast,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 11,
          w: 12 + Math.random() * 24,
          h: 6 + Math.random() * 12,
          alpha: 1,
          life: 1.1 + Math.random() * 0.7,
          maxLife: 1.8,
          tint: reason === 'deep' ? '#ff9fb2' : '#9eeeff'
        });
      }

      for (let i = 0; i < 24; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 70 + Math.random() * 240;
        this.particles.push({
          x: hitX, y: hitY,
          vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 60,
          r: 2 + Math.random() * 4,
          life: 0.5 + Math.random() * 0.45, maxLife: 0.95,
          color: reason === 'deep' ? '#ff7c97' : '#d8f8ff',
          kind: 'spark'
        });
      }

      this.rings.push({
        x: hitX, y: hitY, r: 10, maxR: 130, life: 0.45, maxLife: 0.45,
        color: reason === 'deep' ? '#ff6986' : '#ffad73'
      });

      const label = reason === 'deep' ? 'DEEP FRACTURE!' : (reason === 'fracture' ? 'FROST SHATTER!' : 'UNSTABLE SPAN!');
      this.floaters.push({ x: hitX, y: hitY - 34, vy: -32, text: label, color: '#ff8da3', life: 1.35, maxLife: 1.35, size: 15 });
      this.failReason = reason;
    }

    update(dt, onEvent) {
      const clampedDt = Math.min(dt, 0.05);
      this.elapsed += clampedDt;
      this.shake = Math.max(0, this.shake - clampedDt * 28);

      // Ambient drifting snow & vault mist
      for (const s of this.snow) {
        s.x += s.vx * clampedDt + Math.sin(this.elapsed * 0.9 + s.twinkle) * 8 * clampedDt;
        s.y += s.vy * clampedDt;
        if (s.y > VIRTUAL_H + 10) { s.y = -10; s.x = Math.random() * VIRTUAL_W; }
        if (s.x < -10) s.x = VIRTUAL_W + 10;
        if (s.x > VIRTUAL_W + 10) s.x = -10;
      }
      for (const m of this.mist) {
        m.x += m.vx * clampedDt;
        if (m.x - m.rx > VIRTUAL_W) m.x = -m.rx;
      }

      // Update bridge hydraulic tilt springs, sag springs, and glow animations
      for (const b of this.level.bridges) {
        const db = this.dynBridges[b.id];
        const bs = this.polar.bridgeStates[b.id];

        const targetTilt = b.tilt ? (bs.locked ? 0 : 1) : 0;
        const kTilt = 95;
        const dampTilt = 11.5;
        const accT = (targetTilt - db.tiltFrac) * kTilt - db.tiltVel * dampTilt;
        db.tiltVel += accT * clampedDt;
        db.tiltFrac += db.tiltVel * clampedDt;

        // Catenary sag spring back to 0 when unloaded
        const kSag = 160;
        const dampSag = 10;
        const accS = -db.sag * kSag - db.sagVel * dampSag;
        db.sagVel += accS * clampedDt;
        db.sag += db.sagVel * clampedDt;

        db.shatterFlash = Math.max(0, db.shatterFlash - clampedDt * 3.5);
        db.stressPulse = Math.max(0, db.stressPulse - clampedDt * 1.4);
        db.hitCooldown = Math.max(0, db.hitCooldown - clampedDt);

        const targetGlow = bs.annealed ? 1 : 0;
        db.annealGlow += (targetGlow - db.annealGlow) * Math.min(1, clampedDt * 8);
      }

      // Bumper pulses
      for (let i = 0; i < this.bumperPulses.length; i++) {
        this.bumperPulses[i] = Math.max(0, this.bumperPulses[i] - clampedDt * 3.2);
      }

      // Airlock animation
      if (this.mode === 'running') {
        this.airlockOpen = Math.max(0.2, this.airlockOpen - clampedDt * 0.45);
      } else if (this.mode === 'won') {
        this.exitSeal = Math.min(1, this.exitSeal + clampedDt * 2.2);
        this.winTimer += clampedDt;
      }

      // Fixed-timestep physics substeps when probe is active
      if (this.mode === 'running' && this.probe.alive) {
        const subDt = clampedDt / SUBSTEPS;
        for (let s = 0; s < SUBSTEPS; s++) {
          this.stepProbe(subDt, onEvent);
          if (!this.probe.alive || this.mode === 'won') break;
        }
      } else if (this.mode === 'failed') {
        this.failTimer += clampedDt;
        // Let probe continue falling after shatter for drama
        if (this.probe.y < VIRTUAL_H + 80) {
          this.probe.vy += GRAVITY * clampedDt;
          this.probe.x += this.probe.vx * clampedDt;
          this.probe.y += this.probe.vy * clampedDt;
          this.probe.angle += this.probe.omega * clampedDt;
        }
        if (this.failTimer > 1.35 && onEvent) {
          onEvent({ type: 'fail_ready', reason: this.failReason });
          this.failTimer = -999; // trigger once
        }
      }

      // Trail update
      if (this.mode === 'running' && this.probe.alive) {
        this.probe.trail.push({ x: this.probe.x, y: this.probe.y, alpha: 1 });
        if (this.probe.trail.length > 26) this.probe.trail.shift();
      }
      for (const t of this.probe.trail) t.alpha -= clampedDt * 2.4;
      this.probe.trail = this.probe.trail.filter(t => t.alpha > 0);

      // Update particles, shards, rings, floaters, refund orbs
      for (const p of this.particles) {
        p.x += p.vx * clampedDt;
        p.y += p.vy * clampedDt;
        if (p.kind === 'spark') p.vy += 260 * clampedDt;
        if (p.kind === 'mist') { p.vx *= 0.96; p.r += 16 * clampedDt; }
        p.life -= clampedDt;
      }
      this.particles = this.particles.filter(p => p.life > 0);

      for (const sh of this.shards) {
        sh.vy += 680 * clampedDt;
        sh.x += sh.vx * clampedDt;
        sh.y += sh.vy * clampedDt;
        sh.rot += sh.vrot * clampedDt;
        sh.life -= clampedDt;
        sh.alpha = Math.max(0, Math.min(1, sh.life / (sh.maxLife * 0.6)));
      }
      this.shards = this.shards.filter(s => s.life > 0);

      for (const rg of this.rings) {
        rg.life -= clampedDt;
        const p = 1 - Math.max(0, rg.life / rg.maxLife);
        rg.r = 12 + (rg.maxR - 12) * (1 - Math.pow(1 - p, 2.5));
      }
      this.rings = this.rings.filter(r => r.life > 0);

      for (const fl of this.floaters) {
        fl.y += fl.vy * clampedDt;
        fl.vy *= 0.96;
        fl.life -= clampedDt;
      }
      this.floaters = this.floaters.filter(f => f.life > 0);

      for (const orb of this.refundOrbs) {
        orb.t += clampedDt / orb.dur;
        const u = Math.min(1, orb.t);
        const inv = 1 - u;
        orb.x = inv * inv * orb.sx + 2 * inv * u * orb.cx + u * u * orb.tx;
        orb.y = inv * inv * orb.sy + 2 * inv * u * orb.cy + u * u * orb.ty;
        if (u >= 1 && onEvent) {
          onEvent({ type: 'refund_orb_arrived' });
        }
      }
      this.refundOrbs = this.refundOrbs.filter(o => o.t < 1);
    }

    stepProbe(dt, onEvent) {
      const pr = this.probe;
      pr.vy += GRAVITY * dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.grounded = false;
      pr.onBridgeId = null;

      // Collide against all intact bridge segments
      for (const b of this.level.bridges) {
        const db = this.dynBridges[b.id];
        if (db.shattered) continue;

        const ep = this.getBridgeEndpoints(b);
        const dx = ep.x2 - ep.x1;
        const dy = ep.y2 - ep.y1;
        const lenSq = dx * dx + dy * dy;
        if (lenSq < 1) continue;
        const len = Math.sqrt(lenSq);

        // Closest point on segment
        let t = ((pr.x - ep.x1) * dx + (pr.y - ep.y1) * dy) / lenSq;
        const clampedT = Math.max(0, Math.min(1, t));
        const cx = ep.x1 + dx * clampedT;
        const cy = ep.y1 + dy * clampedT;

        const nxRaw = pr.x - cx;
        const nyRaw = pr.y - cy;
        const dist = Math.hypot(nxRaw, nyRaw);

        // Surface normal pointing upward from bridge
        let nx = dy / len;
        let ny = -dx / len;
        if (ny > 0) { nx = -nx; ny = -ny; }

        if (dist < pr.r && (pr.x - cx) * nx + (pr.y - cy) * ny > -pr.r * 0.7) {
          // Check fractures FIRST when rolling onto the span
          const bs = this.polar.bridgeStates[b.id];
          if (b.fractures && b.fractures.length > 0) {
            for (const f of b.fractures) {
              const halfT = (f.width * 0.5) / len;
              if (Math.abs(clampedT - f.t) <= halfT + 0.02) {
                if (f.type === 'deep') {
                  this.shatterBridge(b, cx, cy, 'deep');
                  this.mode = 'failed';
                  this.failTimer = 0;
                  this.probe.vx *= 0.35;
                  this.probe.vy = -80;
                  this.probe.omega = 6;
                  if (onEvent) onEvent({ type: 'shattered', reason: 'deep' });
                  return;
                }
                if (f.type === 'camouflaged' && !bs.annealed) {
                  this.shatterBridge(b, cx, cy, 'fracture');
                  this.mode = 'failed';
                  this.failTimer = 0;
                  this.probe.vx *= 0.45;
                  this.probe.vy = -60;
                  this.probe.omega = 8;
                  if (onEvent) onEvent({ type: 'shattered', reason: 'fracture' });
                  return;
                }
              }
            }
          }

          // If bridge requires lock & has no fractures, rolling onto it still breaks under load if unstabilized
          if (!b.safePass && b.targetAngle !== undefined && !bs.locked) {
            this.shatterBridge(b, cx, cy, 'unstable');
            this.mode = 'failed';
            this.failTimer = 0;
            this.probe.vx *= 0.5;
            this.probe.vy = -40;
            this.probe.omega = 7;
            if (onEvent) onEvent({ type: 'shattered', reason: 'unstable' });
            return;
          }

          // Push probe cleanly out along upward normal
          const pen = pr.r - Math.max(0.001, dist);
          pr.x += nx * pen;
          pr.y += ny * pen;

          const vn = pr.vx * nx + pr.vy * ny;
          if (vn < 0) {
            const impactSpeed = -vn;
            const restitution = impactSpeed > 150 ? 0.22 : 0.0;
            pr.vx -= (1 + restitution) * vn * nx;
            pr.vy -= (1 + restitution) * vn * ny;

            if (impactSpeed > 130 && db.hitCooldown <= 0) {
              db.sagVel += Math.min(180, impactSpeed * 0.42);
              db.stressPulse = 1;
              db.stressPulseT = clampedT;
              db.hitCooldown = 0.25;
              if (this.audio) this.audio.playLand(impactSpeed);
              this.rings.push({ x: cx, y: cy, r: 8, maxR: 54, life: 0.35, maxLife: 0.35, color: '#8ef5ff' });
            }
          }

          // Rolling tangent & subtle gentle drive on flat spans
          const tx = -ny;
          const ty = nx;
          const vt = pr.vx * tx + pr.vy * ty;
          pr.omega = vt / pr.r;
          pr.angle += pr.omega * dt;

          // Keep slight minimum smooth roll so horizontal decks never stall awkwardly
          if (pr.vx > 0 && pr.vx < 165) {
            pr.vx += (195 - pr.vx) * 2.2 * dt;
          }
          // Very light hydraulic launch boost on locked tilt ramps
          if (b.tilt && b.tilt.launchBoost && bs.locked && clampedT > 0.72) {
            const targetSpd = this.level.probe.vx + b.tilt.launchBoost;
            if (pr.vx < targetSpd) {
              pr.vx += 420 * dt;
            }
          }

          // Live catenary beam deflection under the probe's weight!
          const targetSag = Math.sin(clampedT * Math.PI) * 7.5;
          db.sag += (targetSag - db.sag) * Math.min(1, dt * 16);
          db.sagT = clampedT;
          db.stressPulse = Math.max(db.stressPulse, 0.38);
          db.stressPulseT = clampedT;

          pr.grounded = true;
          pr.onBridgeId = b.id;
        }
      }

      // Elastic Deflector Bumpers
      for (let i = 0; i < this.level.bumpers.length; i++) {
        const bmp = this.level.bumpers[i];
        const dx = pr.x - bmp.x;
        const dy = pr.y - bmp.y;
        const dist = Math.hypot(dx, dy);
        const minD = pr.r + bmp.r;
        if (dist < minD && dist > 0.001) {
          const nx = dx / dist;
          const ny = dy / dist;
          pr.x = bmp.x + nx * minD;
          pr.y = bmp.y + ny * minD;
          const vn = pr.vx * nx + pr.vy * ny;
          if (vn < 0) {
            const e = bmp.restitution || 0.85;
            pr.vx -= (1 + e) * vn * nx;
            pr.vy -= (1 + e) * vn * ny;
            // Ensure brisk horizontal energy after deflection
            pr.vx = Math.max(pr.vx, 195);
            this.bumperPulses[i] = 1;
            this.shake = Math.max(this.shake, 5);
            if (this.audio) this.audio.playBounce(Math.min(1, -vn / 420));
            this.rings.push({ x: bmp.x, y: bmp.y, r: bmp.r, maxR: bmp.r + 56, life: 0.4, maxLife: 0.4, color: '#9cf5ff' });
          }
        }
      }

      if (!pr.grounded) {
        pr.angle += pr.omega * dt;
      }

      // Extraction Vault capture check
      const ex = this.level.exit;
      const distExit = Math.hypot(pr.x - ex.x, pr.y - ex.y);
      if (distExit < ex.r + pr.r * 0.45) {
        pr.x = ex.x;
        pr.y = ex.y;
        pr.vx = 0;
        pr.vy = 0;
        pr.captured = true;
        this.mode = 'won';
        this.winTimer = 0;
        this.shake = Math.max(this.shake, 6);
        if (this.audio) this.audio.playComplete();

        // Victory cryo-steam + crystal burst
        for (let i = 0; i < 38; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 60 + Math.random() * 230;
          this.particles.push({
            x: ex.x, y: ex.y,
            vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 40,
            r: 2.5 + Math.random() * 4.5,
            life: 0.65 + Math.random() * 0.55, maxLife: 1.2,
            color: i % 3 === 0 ? '#ffd982' : (i % 2 === 0 ? '#78ffdc' : '#8ef0ff'),
            kind: 'spark'
          });
        }
        this.rings.push({ x: ex.x, y: ex.y, r: 16, maxR: 160, life: 0.75, maxLife: 0.75, color: '#7bffca' });
        if (onEvent) onEvent({ type: 'won' });
        return;
      }

      // Fell into the cryogenic abyss or exited bounds
      if (pr.y > VIRTUAL_H - 90 || pr.x > VIRTUAL_W + 40 || pr.x < -40) {
        this.mode = 'failed';
        this.failTimer = 0;
        this.failReason = 'abyss';
        this.shake = Math.max(this.shake, 7);
        this.floaters.push({
          x: Math.max(120, Math.min(VIRTUAL_W - 120, pr.x)),
          y: Math.min(VIRTUAL_H - 135, pr.y - 20),
          vy: -30,
          text: 'LOST IN CRYO-ABYSS',
          color: '#ff90a6',
          life: 1.2, maxLife: 1.2, size: 14
        });
        if (onEvent) onEvent({ type: 'failed', reason: 'abyss' });
      }
    }
  }

  window.VaultPhysics = VaultPhysics;
  window.VIRTUAL_W = VIRTUAL_W;
  window.VIRTUAL_H = VIRTUAL_H;
})();
