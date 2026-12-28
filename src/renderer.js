/* High-craft 2D Canvas Renderer for Frost-Valve Polariscope */
(function () {
  'use strict';

  const VW = 1280;
  const VH = 720;

  // Deterministic pseudo-random helper for jagged frost fractures
  function seeded(seed) {
    let s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  class VaultRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.scale = 1;
      this.offsetX = 0;
      this.offsetY = 0;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.parallaxX = 0;
      this.parallaxY = 0;
      this.fractureCache = new Map();
      this.resize();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(rect.width * this.dpr));
      const h = Math.max(1, Math.floor(rect.height * this.dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      const scaleX = rect.width / VW;
      const scaleY = rect.height / VH;
      this.scale = Math.min(scaleX, scaleY);
      this.offsetX = (rect.width - VW * this.scale) * 0.5;
      this.offsetY = (rect.height - VH * this.scale) * 0.5;
    }

    screenToVirtual(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const x = (clientX - rect.left - this.offsetX) / this.scale;
      const y = (clientY - rect.top - this.offsetY) / this.scale;
      return { x, y };
    }

    setParallax(nx, ny) {
      this.parallaxX += (nx - this.parallaxX) * 0.08;
      this.parallaxY += (ny - this.parallaxY) * 0.08;
    }

    _getFracturePaths(key, width, isDeep) {
      if (this.fractureCache.has(key)) return this.fractureCache.get(key);
      const paths = [];
      const mainCount = isDeep ? 5 : 4;
      for (let i = 0; i < mainCount; i++) {
        const seed = key.length * 17 + i * 31;
        const startX = -width * 0.42 + (width * 0.84) * (i / Math.max(1, mainCount - 1));
        const pts = [{ x: startX, y: -12 }];
        const segs = isDeep ? 6 : 5;
        let cx = startX;
        let cy = -12;
        for (let s = 1; s <= segs; s++) {
          cx += (seeded(seed + s * 7.3) - 0.5) * (isDeep ? 22 : 16);
          cy = -12 + (24 * s) / segs + (seeded(seed + s * 13.1) - 0.5) * 3;
          pts.push({ x: cx, y: cy });
        }
        paths.push(pts);
        // Secondary crystalline branch
        if (seeded(seed + 99) > 0.25) {
          const branchIdx = 1 + Math.floor(seeded(seed + 41) * (segs - 2));
          const bp = pts[branchIdx];
          paths.push([
            { x: bp.x, y: bp.y },
            { x: bp.x + (seeded(seed + 55) - 0.5) * 28, y: bp.y + 8 },
            { x: bp.x + (seeded(seed + 71) - 0.5) * 40, y: bp.y + 16 }
          ]);
        }
      }
      this.fractureCache.set(key, paths);
      return paths;
    }

    render(level, polar, physics, uiState) {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const t = physics.elapsed;

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      // Full-bleed dark icy surround outside virtual frame
      const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.28, w * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      bgGrad.addColorStop(0, '#0d233a');
      bgGrad.addColorStop(0.55, '#061220');
      bgGrad.addColorStop(1, '#02070e');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Apply DPI + fit scaling + micro screen-shake
      const shakeX = physics.shake > 0 ? (Math.random() - 0.5) * physics.shake : 0;
      const shakeY = physics.shake > 0 ? (Math.random() - 0.5) * physics.shake : 0;
      ctx.translate((this.offsetX + shakeX) * this.dpr, (this.offsetY + shakeY) * this.dpr);
      ctx.scale(this.scale * this.dpr, this.scale * this.dpr);

      // 1. Cryogenic Vault Architecture
      this.drawVaultBackground(ctx, level, polar, t);

      // 2. Polarized Light Beam Sheets
      this.drawPolarizedBeams(ctx, level, polar, t);

      // 3. Drifting back mist
      this.drawMist(ctx, physics);

      // 4. Bridge Support Pylons & Hydraulic Struts
      for (const b of level.bridges) {
        const db = physics.dynBridges[b.id];
        if (!db || db.shattered) continue;
        this.drawBridgeSupports(ctx, b, physics.getBridgeEndpoints(b), polar.bridgeStates[b.id], t);
      }

      // 5. Trajectory preview arc on tilted ramps when locked (subtle helpful cue!)
      this.drawRampPreviewArc(ctx, level, polar, physics, t);

      // 6. Airlock Origin & Extraction Vault Bays
      this.drawOriginAirlock(ctx, level, physics, t);
      this.drawExitVault(ctx, level, polar, physics, t);

      // 7. Transparent Photoelastic Glass Bridges & Frost Fractures
      for (const b of level.bridges) {
        const db = physics.dynBridges[b.id];
        if (!db || db.shattered) continue;
        this.drawBridge(ctx, level, b, physics.getBridgeEndpoints(b), db, polar.bridgeStates[b.id], t);
      }

      // 8. Deflector Bumpers
      this.drawBumpers(ctx, level, physics, t);

      // 9. Cryo-Core Probe & Trail
      this.drawProbe(ctx, physics, t);

      // 10. Particles, Glass Shards, Expanding Rings
      this.drawEffects(ctx, physics);

      // 11. Foreground Diamond-Dust Snow
      this.drawSnow(ctx, physics);

      // 12. Valve Console Rail & Rotary Cross-Filter Dials
      if (!uiState.hideConsole) {
        this.drawValveConsole(ctx, level, polar, t, uiState);
      }

      // 13. Refund Orbs flying to Moves HUD + Floating Labels
      this.drawRefundOrbs(ctx, physics);
      this.drawFloaters(ctx, physics);

      ctx.restore();
    }

    drawVaultBackground(ctx, level, polar, t) {
      const px = this.parallaxX;
      const py = this.parallaxY;
      const cross = polar.getCrossTransmission();

      // Deep vault glow behind the bridges
      const vaultGlow = ctx.createRadialGradient(640 + px * -10, 290 + py * -6, 60, 640, 290, 660);
      vaultGlow.addColorStop(0, `rgba(48, 152, 206, ${0.14 + cross * 0.14})`);
      vaultGlow.addColorStop(0.55, 'rgba(14, 48, 82, 0.12)');
      vaultGlow.addColorStop(1, 'rgba(3, 10, 20, 0)');
      ctx.fillStyle = vaultGlow;
      ctx.fillRect(0, 0, VW, VH);

      // Recessed cryo-coolant tanks in the far wall
      const tankXs = (level.props && level.props.tankX) || [360, 920];
      for (let i = 0; i < tankXs.length; i++) {
        const tx = tankXs[i] + px * -14;
        const tw = 74;
        const th = 270;
        const ty = 138 + py * -5;
        ctx.save();
        // Tank body
        const tg = ctx.createLinearGradient(tx - tw / 2, ty, tx + tw / 2, ty);
        tg.addColorStop(0, 'rgba(9, 28, 48, 0.8)');
        tg.addColorStop(0.45, 'rgba(26, 76, 112, 0.42)');
        tg.addColorStop(1, 'rgba(6, 20, 36, 0.85)');
        ctx.fillStyle = tg;
        ctx.strokeStyle = 'rgba(130, 215, 250, 0.14)';
        ctx.lineWidth = 1.5;
        this._roundRect(ctx, tx - tw / 2, ty, tw, th, 16);
        ctx.fill();
        ctx.stroke();

        // Coolant fluid column glowing softly
        const fluidH = 150 + Math.sin(t * 0.7 + i * 2) * 10;
        const fg = ctx.createLinearGradient(tx, ty + th - fluidH, tx, ty + th);
        fg.addColorStop(0, `rgba(92, 230, 255, ${0.14 + cross * 0.12})`);
        fg.addColorStop(1, 'rgba(20, 88, 130, 0.34)');
        ctx.fillStyle = fg;
        this._roundRect(ctx, tx - tw / 2 + 8, ty + th - fluidH - 8, tw - 16, fluidH, 8);
        ctx.fill();

        // Rising tiny cryo bubbles inside tank
        for (let b = 0; b < 5; b++) {
          const prog = (t * 0.22 + b * 0.2 + i * 0.3) % 1;
          const bx = tx + Math.sin(t * 2 + b * 1.9 + i) * 14;
          const by = ty + th - 18 - prog * (fluidH - 20);
          ctx.beginPath();
          ctx.arc(bx, by, 2 + (b % 2), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(185, 244, 255, ${0.32 * (1 - prog)})`;
          ctx.fill();
        }
        ctx.restore();
      }

      // Vertical frosted conduits / pipes
      const pipeXs = (level.props && level.props.pipes) || [240, 1040];
      for (const baseX of pipeXs) {
        const pxPos = baseX + px * -8;
        const pg = ctx.createLinearGradient(pxPos - 10, 0, pxPos + 10, 0);
        pg.addColorStop(0, 'rgba(18, 42, 66, 0.7)');
        pg.addColorStop(0.45, 'rgba(102, 172, 212, 0.28)');
        pg.addColorStop(1, 'rgba(10, 24, 42, 0.85)');
        ctx.fillStyle = pg;
        ctx.fillRect(pxPos - 9, 0, 18, 520);
        // Pipe collars
        for (let cy = 96; cy < 480; cy += 110) {
          ctx.fillStyle = 'rgba(128, 212, 248, 0.16)';
          ctx.fillRect(pxPos - 13, cy, 26, 7);
        }
      }

      // Grand vaulted cryogenic steel arches
      ctx.save();
      ctx.strokeStyle = 'rgba(120, 200, 238, 0.09)';
      ctx.lineWidth = 22;
      for (let i = 0; i < 3; i++) {
        const inset = i * 115;
        ctx.beginPath();
        ctx.moveTo(inset + px * -6, 525);
        ctx.quadraticCurveTo(640 + px * -6, -40 + inset * 0.55, VW - inset + px * -6, 525);
        ctx.stroke();
      }
      // Subtle icy frost hairline inner arch
      ctx.strokeStyle = 'rgba(186, 238, 255, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(64 + px * -4, 525);
      ctx.quadraticCurveTo(640 + px * -4, 10, VW - 64 + px * -4, 525);
      ctx.stroke();
      ctx.restore();

      // Subtle glowing blueprint grid etched on the far back glass wall
      ctx.save();
      ctx.strokeStyle = 'rgba(110, 210, 248, 0.038)';
      ctx.lineWidth = 1;
      for (let gx = 80; gx < VW; gx += 64) {
        ctx.beginPath();
        ctx.moveTo(gx, 60);
        ctx.lineTo(gx, 520);
        ctx.stroke();
      }
      for (let gy = 80; gy < 520; gy += 64) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(VW, gy);
        ctx.stroke();
      }
      ctx.restore();

      // Deep Cryo-Abyss glow rising beneath the bridges
      const abyss = ctx.createLinearGradient(0, 415, 0, 560);
      abyss.addColorStop(0, 'rgba(18, 92, 138, 0)');
      abyss.addColorStop(0.65, 'rgba(26, 128, 178, 0.16)');
      abyss.addColorStop(1, 'rgba(4, 16, 30, 0.92)');
      ctx.fillStyle = abyss;
      ctx.fillRect(0, 415, VW, 150);

      // Decorative icicles hanging cleanly near top ceiling corners
      this._drawIcicleRow(ctx, 20, 66, 200, 12, 1.0);
      this._drawIcicleRow(ctx, 1060, 66, 200, 12, 2.3);

      // Faceted ice crystal clusters along the lower vault ledges
      this._drawCrystalCluster(ctx, 78 + px * -5, 520, 1.0, 11.2);
      this._drawCrystalCluster(ctx, 1195 + px * -5, 520, -1.0, 27.4);
    }

    _drawCrystalCluster(ctx, x, y, dir, seed) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(dir, 1);
      const shards = [
        { ox: -18, w: 14, h: 48, tilt: -0.25 },
        { ox: 0, w: 18, h: 68, tilt: 0.08 },
        { ox: 18, w: 12, h: 38, tilt: 0.32 }
      ];
      for (let i = 0; i < shards.length; i++) {
        const s = shards[i];
        ctx.save();
        ctx.translate(s.ox, 0);
        ctx.rotate(s.tilt);
        const g = ctx.createLinearGradient(0, -s.h, 0, 0);
        g.addColorStop(0, 'rgba(185, 244, 255, 0.38)');
        g.addColorStop(0.5, 'rgba(92, 206, 248, 0.2)');
        g.addColorStop(1, 'rgba(16, 54, 88, 0.05)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-s.w * 0.5, 0);
        ctx.lineTo(-s.w * 0.2, -s.h * 0.72);
        ctx.lineTo(0, -s.h);
        ctx.lineTo(s.w * 0.35, -s.h * 0.65);
        ctx.lineTo(s.w * 0.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(210, 248, 255, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    _drawIcicleRow(ctx, x, y, width, count, seed) {
      ctx.save();
      for (let i = 0; i < count; i++) {
        const ix = x + (width / count) * i;
        const iw = 6 + seeded(seed + i * 3.1) * 9;
        const ih = 12 + seeded(seed + i * 7.9) * 32;
        const g = ctx.createLinearGradient(ix, y, ix, y + ih);
        g.addColorStop(0, 'rgba(195, 240, 255, 0.24)');
        g.addColorStop(1, 'rgba(92, 200, 245, 0.03)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(ix, y);
        ctx.lineTo(ix + iw, y);
        ctx.lineTo(ix + iw * 0.5, y + ih);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    drawPolarizedBeams(ctx, level, polar, t) {
      const cross = polar.getCrossTransmission();
      const pAngle = polar.getBeamAngle();
      const rad = (pAngle * Math.PI) / 180;
      const dirShift = Math.cos(rad) * 260;

      ctx.save();
      const alphaBase = 0.05 + cross * 0.14;

      // Overhead polariscope beam fan that visibly sweeps direction as P rotates
      const beam = ctx.createLinearGradient(640 - dirShift, 50, 640 + dirShift, 520);
      if (polar.isCrossLocked()) {
        beam.addColorStop(0, `rgba(92, 238, 255, ${alphaBase * 0.45})`);
        beam.addColorStop(0.5, `rgba(145, 252, 255, ${alphaBase * 1.25})`);
        beam.addColorStop(1, `rgba(255, 224, 150, ${alphaBase * 0.45})`);
      } else {
        beam.addColorStop(0, `rgba(90, 160, 210, ${alphaBase * 0.35})`);
        beam.addColorStop(0.5, `rgba(120, 195, 240, ${alphaBase * 0.95})`);
        beam.addColorStop(1, `rgba(90, 160, 210, ${alphaBase * 0.25})`);
      }
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(480 - dirShift * 0.35, 64);
      ctx.lineTo(800 - dirShift * 0.35, 64);
      ctx.lineTo(1160 + dirShift * 0.75, 520);
      ctx.lineTo(120 + dirShift * 0.75, 520);
      ctx.closePath();
      ctx.fill();

      // Subtle parallel polarized light wave lines tilted to current Polarizer P angle
      ctx.clip();
      ctx.translate(640, 290);
      ctx.rotate(rad);
      ctx.strokeStyle = polar.isCrossLocked()
        ? `rgba(148, 245, 255, ${0.09 + cross * 0.08})`
        : `rgba(110, 195, 245, ${0.04 + cross * 0.06})`;
      ctx.lineWidth = polar.isCrossLocked() ? 1.8 : 1.25;
      const drift = (t * 24) % 52;
      for (let y = -520; y <= 520; y += 52) {
        ctx.beginPath();
        ctx.moveTo(-760, y + drift);
        ctx.lineTo(760, y + drift);
        ctx.stroke();
      }

      // Animated icy-blue interference pulse wave along the polarized beam
      const waveY = ((t * 95) % 680) - 340;
      const wg = ctx.createLinearGradient(0, waveY - 36, 0, waveY + 36);
      wg.addColorStop(0, 'rgba(92, 220, 255, 0)');
      wg.addColorStop(0.5, `rgba(120, 236, 255, ${0.06 + cross * 0.1})`);
      wg.addColorStop(1, 'rgba(92, 220, 255, 0)');
      ctx.fillStyle = wg;
      ctx.fillRect(-760, waveY - 36, 1520, 72);
      ctx.restore();

      // Overhead Polariscope Emitter Aperture synced to Polarizer angle
      ctx.save();
      ctx.translate(640 - dirShift * 0.35, 64);
      ctx.fillStyle = 'rgba(10, 28, 46, 0.92)';
      ctx.strokeStyle = polar.isCrossLocked() ? '#7bffca' : 'rgba(130, 228, 255, 0.65)';
      ctx.lineWidth = 2;
      this._roundRect(ctx, -38, -10, 76, 16, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = polar.isCrossLocked() ? '#a8ffea' : '#7ae8ff';
      ctx.fillRect(-22, -4, 44, 4);
      ctx.restore();
    }

    drawMist(ctx, physics) {
      ctx.save();
      for (const m of physics.mist) {
        const g = ctx.createRadialGradient(m.x, m.y, 10, m.x, m.y, m.rx);
        g.addColorStop(0, `rgba(140, 224, 255, ${m.alpha})`);
        g.addColorStop(1, 'rgba(140, 224, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(m.x, m.y, m.rx, m.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawBridgeSupports(ctx, b, ep, bs, t) {
      ctx.save();
      // Left & Right steel cryo-pylons descending into the vault mist
      const endpoints = [{ x: ep.x1 + 12, y: ep.y1 + 10 }, { x: ep.x2 - 12, y: ep.y2 + 10 }];
      endpoints.forEach((pt, idx) => {
        const isHydraulic = b.tilt && idx === 1;
        const baseY = 530;
        const pg = ctx.createLinearGradient(pt.x - 10, pt.y, pt.x + 10, pt.y);
        pg.addColorStop(0, 'rgba(16, 40, 62, 0.85)');
        pg.addColorStop(0.5, isHydraulic ? 'rgba(92, 224, 255, 0.42)' : 'rgba(110, 175, 212, 0.28)');
        pg.addColorStop(1, 'rgba(8, 22, 38, 0.92)');
        ctx.fillStyle = pg;
        ctx.fillRect(pt.x - (isHydraulic ? 7 : 6), pt.y, isHydraulic ? 14 : 12, baseY - pt.y);

        // Anchor flange
        ctx.fillStyle = bs && bs.locked ? 'rgba(122, 255, 212, 0.65)' : 'rgba(130, 200, 232, 0.35)';
        ctx.fillRect(pt.x - 13, pt.y - 3, 26, 7);

        // Hydraulic collar rings if tiltable
        if (isHydraulic) {
          const collarY = pt.y + 38 + Math.sin(t * 2) * 0;
          ctx.fillStyle = bs && bs.locked ? '#74ffd2' : '#ffad66';
          ctx.fillRect(pt.x - 10, collarY, 20, 6);
          ctx.fillStyle = 'rgba(200, 240, 255, 0.22)';
          ctx.fillRect(pt.x - 11, pt.y + 84, 22, 12);
        }
      });
      ctx.restore();
    }

    drawRampPreviewArc(ctx, level, polar, physics, t) {
      for (const b of level.bridges) {
        if (!b.tilt) continue;
        const bs = polar.bridgeStates[b.id];
        if (!bs || !bs.locked) continue;
        const ep = physics.getBridgeEndpoints(b);
        const dx = ep.x2 - ep.x1;
        const dy = ep.y2 - ep.y1;
        const len = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        const spd = level.probe.vx + (b.tilt.launchBoost || 0);
        const vx = Math.cos(ang) * spd * 0.93;
        const vy = Math.sin(ang) * spd * 0.93;

        ctx.save();
        ctx.setLineDash([6, 9]);
        ctx.lineDashOffset = -t * 42;
        ctx.strokeStyle = 'rgba(123, 255, 206, 0.42)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        let px = ep.x2;
        let py = ep.y2 - level.probe.r;
        ctx.moveTo(px, py);
        for (let i = 1; i <= 18; i++) {
          const dt = i * 0.045;
          const ax = px + vx * dt;
          const ay = py + vy * dt + 0.5 * 790 * dt * dt;
          if (ay > 430) break;
          ctx.lineTo(ax, ay);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    drawBridge(ctx, level, b, ep, db, bs, t) {
      const dx = ep.x2 - ep.x1;
      const dy = ep.y2 - ep.y1;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const thick = b.staticHazard ? 20 : 24;
      const sag = db ? db.sag : 0;
      const sagT = db ? db.sagT : 0.5;

      ctx.save();
      ctx.translate(ep.x1, ep.y1);
      ctx.rotate(ang);

      // Slight catenary quadratic curve when probe rolls across
      const cpX = len * sagT;
      const drawDeckPath = (offsetY, h) => {
        ctx.beginPath();
        ctx.moveTo(0, offsetY);
        ctx.quadraticCurveTo(cpX, offsetY + sag, len, offsetY);
        ctx.lineTo(len, offsetY + h);
        ctx.quadraticCurveTo(cpX, offsetY + h + sag, 0, offsetY + h);
        ctx.closePath();
      };

      // Ambient underside glow matching resonance state
      const res = bs ? bs.resonance : 0;
      const locked = bs ? bs.locked : false;
      if (b.staticHazard) {
        ctx.shadowColor = 'rgba(255, 82, 118, 0.55)';
        ctx.shadowBlur = 18;
      } else if (locked) {
        ctx.shadowColor = 'rgba(104, 255, 214, 0.55)';
        ctx.shadowBlur = 22;
      } else if (res > 0.25) {
        ctx.shadowColor = `rgba(92, 224, 255, ${res * 0.45})`;
        ctx.shadowBlur = 16;
      }

      // Base translucent cryo-glass fill
      drawDeckPath(-2, thick);
      const glassGrad = ctx.createLinearGradient(0, -2, 0, thick);
      if (b.staticHazard) {
        glassGrad.addColorStop(0, 'rgba(65, 20, 34, 0.85)');
        glassGrad.addColorStop(0.5, 'rgba(110, 32, 52, 0.68)');
        glassGrad.addColorStop(1, 'rgba(35, 10, 18, 0.9)');
      } else if (locked && !b.safePass) {
        glassGrad.addColorStop(0, 'rgba(128, 248, 232, 0.52)');
        glassGrad.addColorStop(0.35, 'rgba(42, 162, 188, 0.48)');
        glassGrad.addColorStop(1, 'rgba(14, 58, 92, 0.62)');
      } else {
        glassGrad.addColorStop(0, 'rgba(148, 218, 248, 0.26)');
        glassGrad.addColorStop(0.45, 'rgba(42, 108, 152, 0.22)');
        glassGrad.addColorStop(1, 'rgba(14, 38, 66, 0.42)');
      }
      ctx.fillStyle = glassGrad;
      ctx.fill();
      ctx.shadowBlur = 0;

      // ---- LIVE PHOTOELASTIC STRESS LINES (Isochromatic Fringes!) ----
      ctx.save();
      drawDeckPath(-1, thick - 2);
      ctx.clip();

      if (!b.safePass && b.targetAngle !== undefined) {
        const reveal = bs ? bs.reveal : 0.1;
        const diff = bs ? bs.angleDiff : 60;
        const bandAlpha = 0.09 + reveal * 0.78;
        const freq = 0.045 + (diff / 90) * 0.028;
        const pulsePos = db ? db.stressPulseT * len : len * 0.5;
        const pulseAmp = db ? db.stressPulse : 0;

        // Multi-band spectral photoelastic fringe ribbons
        const colors = locked
          ? ['rgba(120, 255, 224, ', 'rgba(182, 252, 255, ', 'rgba(255, 224, 138, ']
          : ['rgba(92, 220, 255, ', 'rgba(164, 146, 255, ', 'rgba(255, 196, 128, '];

        const stripeCount = locked ? 4 : 5;
        for (let i = 0; i < stripeCount; i++) {
          ctx.beginPath();
          const phase = i * 1.42 + t * (locked ? 1.8 : 0.9);
          for (let sx = -10; sx <= len + 10; sx += 12) {
            // Dynamic stress bulge under rolling probe!
            const dProbe = Math.abs(sx - pulsePos);
            const bulge = pulseAmp * Math.exp(-(dProbe * dProbe) / 4800) * 9;
            const sy = thick * 0.45 + Math.sin(sx * freq + phase) * (5 + reveal * 4.5 + bulge * 0.5)
                     + Math.sin((sx / len) * Math.PI) * sag;
            if (sx === -10) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          const col = colors[i % colors.length];
          ctx.strokeStyle = `${col}${Math.min(0.95, bandAlpha * (i === 0 ? 0.95 : 0.62))})`;
          ctx.lineWidth = locked ? 2.6 : (1.5 + reveal * 1.4);
          ctx.stroke();
        }

        // Subtle shimmering interference sheen across locked span
        if (locked) {
          const sweepX = ((t * 140) % (len + 180)) - 90;
          const sg = ctx.createLinearGradient(sweepX - 55, 0, sweepX + 55, 0);
          sg.addColorStop(0, 'rgba(255, 255, 255, 0)');
          sg.addColorStop(0.5, 'rgba(210, 255, 248, 0.34)');
          sg.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = sg;
          ctx.fillRect(0, -4, len, thick + 8);
        }
      } else if (b.safePass && !b.staticHazard) {
        // Calm etched landing apron hash lines
        ctx.strokeStyle = 'rgba(145, 224, 255, 0.16)';
        ctx.lineWidth = 1.5;
        for (let sx = 12; sx < len; sx += 26) {
          ctx.beginPath();
          ctx.moveTo(sx, 0);
          ctx.lineTo(sx - 10, thick);
          ctx.stroke();
        }
      }

      // ---- FROST FRACTURE OBSTACLES inside the glass ----
      if (b.fractures && b.fractures.length > 0) {
        for (let fi = 0; fi < b.fractures.length; fi++) {
          const f = b.fractures[fi];
          const fx = len * f.t;
          const fy = thick * 0.45 + Math.sin(f.t * Math.PI) * sag;
          const isDeep = f.type === 'deep';
          const paths = this._getFracturePaths(`${b.id}-${fi}`, f.width, isDeep);

          ctx.save();
          ctx.translate(fx, fy);

          if (isDeep) {
            // Permanent DEEP Fracture: dramatic pulsing crimson-ice fault!
            const pulse = 0.72 + Math.sin(t * 5.2) * 0.25;
            const hzGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, f.width * 0.56);
            hzGrad.addColorStop(0, `rgba(255, 68, 108, ${0.46 * pulse})`);
            hzGrad.addColorStop(1, 'rgba(255, 68, 108, 0)');
            ctx.fillStyle = hzGrad;
            ctx.fillRect(-f.width * 0.6, -24, f.width * 1.2, 48);

            for (const pts of paths) {
              ctx.beginPath();
              ctx.moveTo(pts[0].x, pts[0].y);
              for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
              ctx.strokeStyle = `rgba(255, 118, 146, ${0.95 * pulse})`;
              ctx.lineWidth = 3.2;
              ctx.stroke();
              ctx.strokeStyle = 'rgba(255, 240, 244, 0.9)';
              ctx.lineWidth = 1.2;
              ctx.stroke();
            }
          } else {
            // Camouflaged Fracture: reveals via polariscope, welds cyan when annealed!
            const annealed = bs ? bs.annealed : false;
            const reveal = bs ? bs.reveal : 0.1;
            const vis = annealed ? 0.9 : (0.14 + reveal * 0.86);

            if (!annealed && reveal > 0.22) {
              const wg = ctx.createRadialGradient(0, 0, 2, 0, 0, f.width * 0.5);
              wg.addColorStop(0, `rgba(255, 152, 92, ${reveal * 0.34})`);
              wg.addColorStop(1, 'rgba(255, 152, 92, 0)');
              ctx.fillStyle = wg;
              ctx.fillRect(-f.width * 0.55, -20, f.width * 1.1, 40);
            }

            for (const pts of paths) {
              ctx.beginPath();
              ctx.moveTo(pts[0].x, pts[0].y);
              for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
              if (annealed) {
                ctx.strokeStyle = `rgba(135, 255, 224, ${0.72 * vis})`;
                ctx.lineWidth = 2.6;
                ctx.stroke();
                ctx.strokeStyle = 'rgba(235, 255, 252, 0.88)';
                ctx.lineWidth = 0.9;
                ctx.stroke();
              } else {
                ctx.strokeStyle = reveal > 0.45
                  ? `rgba(255, 186, 128, ${vis})`
                  : `rgba(195, 232, 252, ${vis})`;
                ctx.lineWidth = 1.8 + reveal * 1.1;
                ctx.stroke();
              }
            }
          }
          ctx.restore();
        }
      }

      ctx.restore(); // end interior clip

      // Crisp specular glass border & top bevel rail
      drawDeckPath(-2, thick);
      ctx.strokeStyle = b.staticHazard
        ? 'rgba(255, 110, 140, 0.72)'
        : (locked && !b.safePass ? 'rgba(148, 255, 228, 0.9)' : 'rgba(175, 232, 255, 0.48)');
      ctx.lineWidth = locked && !b.safePass ? 2.2 : 1.5;
      ctx.stroke();

      // Bright top specular walking surface highlight
      ctx.beginPath();
      ctx.moveTo(2, -1);
      ctx.quadraticCurveTo(cpX, -1 + sag, len - 2, -1);
      ctx.strokeStyle = b.staticHazard
        ? 'rgba(255, 175, 192, 0.55)'
        : (locked ? 'rgba(230, 255, 250, 0.95)' : 'rgba(215, 246, 255, 0.58)');
      ctx.lineWidth = 2;
      ctx.stroke();

      // Hazard label on Deep Fault slab
      if (b.staticHazard) {
        ctx.fillStyle = 'rgba(255, 142, 166, 0.92)';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('DEEP FRACTURE · VAULT OVER', len * 0.5, thick + 16);
      }

      ctx.restore();

      // ---- ETCHED TARGET STRESS GAUGE hanging beneath each lockable bridge ----
      if (!b.safePass && b.targetAngle !== undefined) {
        const mx = (ep.x1 + ep.x2) * 0.5;
        const my = (ep.y1 + ep.y2) * 0.5 + 46;
        const vDef = level.valves.find(v => v.id === b.valveId);
        const accent = vDef ? vDef.accent : '#5ce6ff';
        const curAngle = polar.getAngle(b.valveId);
        this._drawSpanGauge(ctx, mx, my, b, bs, accent, curAngle, t);
      }
    }

    _drawSpanGauge(ctx, x, y, b, bs, accent, curAngle, t) {
      const r = 21;
      const locked = bs ? bs.locked : false;
      ctx.save();

      // Connector stem up to bridge underside
      ctx.strokeStyle = locked ? 'rgba(130, 255, 218, 0.7)' : 'rgba(145, 218, 248, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y - 28);
      ctx.lineTo(x, y - r);
      ctx.stroke();

      // Gauge housing
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = locked ? 'rgba(12, 52, 54, 0.9)' : 'rgba(8, 22, 38, 0.88)';
      ctx.fill();
      ctx.lineWidth = locked ? 2.4 : 1.5;
      ctx.strokeStyle = locked ? '#78ffd6' : 'rgba(154, 228, 255, 0.36)';
      if (locked) {
        ctx.shadowColor = 'rgba(120, 255, 214, 0.65)';
        ctx.shadowBlur = 14;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Target orientation slit (bright gold-white etched bar)
      const tRad = (b.targetAngle * Math.PI) / 180;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tRad);
      ctx.strokeStyle = locked ? '#ffffff' : 'rgba(255, 228, 152, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-r + 4, 0);
      ctx.lineTo(r - 4, 0);
      ctx.stroke();
      // Target notches on rim
      ctx.fillStyle = '#ffe08a';
      ctx.beginPath(); ctx.arc(r - 1, 0, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-r + 1, 0, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // Live valve orientation needle
      const cRad = (curAngle * Math.PI) / 180;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(cRad);
      ctx.strokeStyle = locked ? '#78ffd6' : accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r + 7, 0);
      ctx.lineTo(r - 7, 0);
      ctx.stroke();
      ctx.restore();

      // Valve ID badge to left
      ctx.fillStyle = accent;
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.valveId, x - r - 7, y - 5);
      ctx.fillStyle = 'rgba(210, 238, 252, 0.72)';
      ctx.font = '500 9px "JetBrains Mono", monospace';
      ctx.fillText(`${b.targetAngle}°`, x - r - 7, y + 7);

      // Refund crystal pip to right if unclaimed!
      if (bs && bs.hasRefund) {
        const dx = x + r + 14;
        const bob = Math.sin(t * 3.5 + x * 0.02) * 2.5;
        ctx.save();
        ctx.translate(dx, y + bob);
        ctx.fillStyle = '#ffd97e';
        ctx.shadowColor = 'rgba(255, 212, 121, 0.65)';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.lineTo(6, 0);
        ctx.lineTo(0, 7);
        ctx.lineTo(-6, 0);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffeab0';
        ctx.font = '700 9.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText('+1', 9, 1);
        ctx.restore();
      }

      // Span label beneath gauge
      ctx.fillStyle = locked ? 'rgba(138, 255, 224, 0.92)' : 'rgba(182, 222, 242, 0.56)';
      ctx.font = '600 9.5px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(locked ? `${b.label} · LOCKED` : b.label, x, y + r + 12);

      ctx.restore();
    }

    drawBumpers(ctx, level, physics, t) {
      for (let i = 0; i < level.bumpers.length; i++) {
        const bmp = level.bumpers[i];
        const pulse = physics.bumperPulses[i] || 0;
        const r = bmp.r + pulse * 5;
        ctx.save();
        ctx.beginPath();
        ctx.arc(bmp.x, bmp.y, r + 6, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(128, 238, 255, ${0.2 + pulse * 0.6 + Math.sin(t * 3) * 0.06})`;
        ctx.lineWidth = 2;
        ctx.stroke();

        const g = ctx.createRadialGradient(bmp.x - r * 0.3, bmp.y - r * 0.3, 2, bmp.x, bmp.y, r);
        g.addColorStop(0, '#eafcff');
        g.addColorStop(0.45, '#68e2ff');
        g.addColorStop(1, '#18648f');
        ctx.beginPath();
        ctx.arc(bmp.x, bmp.y, r, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.shadowColor = 'rgba(92, 230, 255, 0.6)';
        ctx.shadowBlur = 16 + pulse * 14;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#c8f8ff';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    }

    drawOriginAirlock(ctx, level, physics, t) {
      const p = level.probe;
      const x = p.x - 42;
      const y = p.y;
      ctx.save();
      // Emitter bay backing housing
      ctx.fillStyle = 'rgba(10, 28, 46, 0.9)';
      ctx.strokeStyle = 'rgba(126, 224, 255, 0.48)';
      ctx.lineWidth = 2;
      this._roundRect(ctx, x - 18, y - 34, 42, 64, 9);
      ctx.fill();
      ctx.stroke();

      // Sliding hatch chevron
      const openOffset = physics.airlockOpen * 16;
      ctx.fillStyle = 'rgba(92, 230, 255, 0.25)';
      ctx.fillRect(x + 14, y - 24 - openOffset * 0.5, 6, 18);
      ctx.fillRect(x + 14, y + 6 + openOffset * 0.5, 6, 18);

      // Pulse indicator light
      ctx.beginPath();
      ctx.arc(x - 2, y - 20, 4, 0, Math.PI * 2);
      ctx.fillStyle = physics.mode === 'running' ? '#7bffca' : '#5ce6ff';
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 8 + Math.sin(t * 4) * 3;
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = 'rgba(178, 228, 248, 0.7)';
      ctx.font = '700 8.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ORIGIN', x + 2, y - 42);
      ctx.restore();
    }

    drawExitVault(ctx, level, polar, physics, t) {
      const ex = level.exit;
      const allLocked = polar.getLockSummary().allLocked;
      const seal = physics.exitSeal || 0;

      ctx.save();
      // Outer magnetic halo
      const haloColor = physics.mode === 'won' || allLocked ? '123, 255, 202' : '92, 210, 255';
      const hg = ctx.createRadialGradient(ex.x, ex.y, ex.r * 0.3, ex.x, ex.y, ex.r + 36);
      hg.addColorStop(0, `rgba(${haloColor}, ${allLocked ? 0.28 : 0.14})`);
      hg.addColorStop(1, `rgba(${haloColor}, 0)`);
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, ex.r + 36, 0, Math.PI * 2);
      ctx.fill();

      // Vault airlock armored ring
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, ex.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(6, 20, 34, 0.88)';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = allLocked || physics.mode === 'won' ? '#7bffca' : 'rgba(128, 215, 248, 0.55)';
      ctx.stroke();

      // Rotating dashed inner magnetic capture ring
      ctx.save();
      ctx.translate(ex.x, ex.y);
      ctx.rotate(t * (allLocked ? 1.5 : 0.45));
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = `rgba(${haloColor}, 0.72)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, ex.r - 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Closing blast shutter arcs on win!
      if (seal > 0.02) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(ex.x, ex.y, ex.r - 3, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = 'rgba(20, 72, 92, 0.72)';
        const sh = (ex.r * 2) * seal * 0.52;
        ctx.fillRect(ex.x - ex.r, ex.y - ex.r, ex.r * 2, sh);
        ctx.fillRect(ex.x - ex.r, ex.y + ex.r - sh, ex.r * 2, sh);
        ctx.restore();
      }

      ctx.fillStyle = allLocked ? '#9affd9' : 'rgba(182, 230, 250, 0.78)';
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('EXTRACT', ex.x, ex.y - ex.r - 10);
      ctx.restore();
    }

    drawProbe(ctx, physics, t) {
      const pr = physics.probe;

      // Smooth glowing trail ribbon
      if (pr.trail.length > 1) {
        ctx.save();
        for (let i = 1; i < pr.trail.length; i++) {
          const a = pr.trail[i - 1];
          const b = pr.trail[i];
          const f = i / pr.trail.length;
          ctx.strokeStyle = `rgba(128, 244, 255, ${f * b.alpha * 0.45})`;
          ctx.lineWidth = pr.r * 1.15 * f;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Main Cryo-Core Sphere
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(pr.angle);

      const glow = ctx.createRadialGradient(0, 0, pr.r * 0.2, 0, 0, pr.r + 14);
      glow.addColorStop(0, 'rgba(130, 250, 255, 0.45)');
      glow.addColorStop(1, 'rgba(130, 250, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, pr.r + 14, 0, Math.PI * 2);
      ctx.fill();

      // Machined icy shell
      const sg = ctx.createRadialGradient(-pr.r * 0.35, -pr.r * 0.35, 2, 0, 0, pr.r);
      sg.addColorStop(0, '#f4fdff');
      sg.addColorStop(0.5, '#7de0f5');
      sg.addColorStop(1, '#1a5a82');
      ctx.beginPath();
      ctx.arc(0, 0, pr.r, 0, Math.PI * 2);
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#d4faff';
      ctx.stroke();

      // Internal gyroscopic cross band so rolling spin is unmistakably visible!
      ctx.strokeStyle = 'rgba(8, 36, 58, 0.7)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-pr.r + 2, 0);
      ctx.lineTo(pr.r - 2, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -pr.r + 2);
      ctx.lineTo(0, pr.r - 2);
      ctx.stroke();

      // Bright core jewel
      ctx.beginPath();
      ctx.arc(0, 0, 4.5 + Math.sin(t * 5) * 0.5, 0, Math.PI * 2);
      ctx.fillStyle = '#e8ffff';
      ctx.fill();

      ctx.restore();
    }

    drawEffects(ctx, physics) {
      // Expanding rings
      for (const rg of physics.rings) {
        const alpha = Math.max(0, rg.life / rg.maxLife);
        ctx.save();
        ctx.strokeStyle = rg.color;
        ctx.globalAlpha = alpha * 0.85;
        ctx.lineWidth = 2.6 * alpha + 0.8;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Particles
      for (const p of physics.particles) {
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = p.kind === 'mist' ? alpha * 0.35 : alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Shattered glass shards
      for (const sh of physics.shards) {
        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.rot);
        ctx.globalAlpha = sh.alpha;
        ctx.fillStyle = sh.tint;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-sh.w * 0.5, -sh.h * 0.4);
        ctx.lineTo(sh.w * 0.5, -sh.h * 0.1);
        ctx.lineTo(sh.w * 0.2, sh.h * 0.5);
        ctx.lineTo(-sh.w * 0.35, sh.h * 0.3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    drawSnow(ctx, physics) {
      ctx.save();
      for (const s of physics.snow) {
        const tw = 0.72 + Math.sin(physics.elapsed * 2.1 + s.twinkle) * 0.28;
        ctx.globalAlpha = s.alpha * tw;
        ctx.fillStyle = '#dff8ff';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawValveConsole(ctx, level, polar, t, uiState) {
      ctx.save();
      // Sleek frosted glass console deck at bottom
      const deckGrad = ctx.createLinearGradient(0, 520, 0, VH);
      deckGrad.addColorStop(0, 'rgba(11, 29, 48, 0.72)');
      deckGrad.addColorStop(1, 'rgba(4, 12, 22, 0.96)');
      ctx.fillStyle = deckGrad;
      this._roundRect(ctx, 180, 522, 920, 174, 22);
      ctx.fill();
      ctx.strokeStyle = 'rgba(145, 226, 255, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Top rim highlight
      ctx.strokeStyle = 'rgba(218, 248, 255, 0.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(210, 523);
      ctx.lineTo(1070, 523);
      ctx.stroke();

      // Draw mechanical coupling conduits FIRST (underneath dials)
      for (const v of level.valves) {
        if (!v.couplings || v.couplings.length === 0) continue;
        for (const c of v.couplings) {
          const tv = level.valves.find(x => x.id === c.target);
          if (!tv) continue;
          const midX = (v.x + tv.x) * 0.5;
          const isLongSpan = Math.abs(tv.x - v.x) > 360;
          const midY = isLongSpan ? 506 : 538;
          const pillY = isLongSpan ? 514 : 542;

          ctx.save();
          ctx.strokeStyle = 'rgba(92, 215, 255, 0.28)';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(v.x, v.y - v.r + 12);
          ctx.quadraticCurveTo(midX, midY, tv.x, tv.y - tv.r + 12);
          ctx.stroke();

          ctx.setLineDash([7, 7]);
          ctx.lineDashOffset = c.ratio > 0 ? -t * 28 : t * 28;
          ctx.strokeStyle = c.ratio < 0 ? '#ffbe7d' : '#7df5d4';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.setLineDash([]);

          // Ratio pill
          ctx.fillStyle = 'rgba(7, 22, 38, 0.94)';
          ctx.strokeStyle = c.ratio < 0 ? '#ffbe7d' : '#7df5d4';
          ctx.lineWidth = 1.4;
          this._roundRect(ctx, midX - 30, pillY - 10, 60, 20, 10);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = c.ratio < 0 ? '#ffd8a8' : '#a4ffe4';
          ctx.font = '700 10px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const ratioStr = c.ratio > 0 ? `+${c.ratio}×` : `${c.ratio}×`;
          ctx.fillText(`GEAR ${ratioStr}`, midX, pillY);
          ctx.restore();
        }
      }

      // Cross-Filter Orthogonal Readout Badge (when P & A exist!)
      if (level.hasCrossPair && polar.valves.P && polar.valves.A) {
        const pv = polar.valves.P.def;
        const av = polar.valves.A.def;
        const mx = (pv.x + av.x) * 0.5;
        const my = 671;
        const diff = polar.getCrossDiff();
        const locked = polar.isCrossLocked();
        const unclaimed = polar.hasUnclaimedCrossRefund();

        ctx.save();
        ctx.fillStyle = locked ? 'rgba(18, 56, 54, 0.92)' : 'rgba(10, 26, 44, 0.9)';
        ctx.strokeStyle = locked ? '#7bffca' : 'rgba(145, 220, 250, 0.28)';
        ctx.lineWidth = 1.5;
        this._roundRect(ctx, mx - 62, my - 12, 124, 24, 12);
        ctx.fill();
        ctx.stroke();

        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = locked ? '#8effda' : '#b8e0f5';
        const txt = locked ? `CROSS 90° ✓` : `Δ(P,A) ${diff}°/90°`;
        ctx.fillText(txt, unclaimed ? mx - 10 : mx, my);

        if (unclaimed) {
          ctx.fillStyle = '#ffd97e';
          ctx.fillText('+1', mx + 44, my);
        }
        ctx.restore();
      }

      // Draw each rotary Polariscope Valve Dial
      for (const vDef of level.valves) {
        const vs = polar.valves[vDef.id];
        const isHovered = uiState.hoveredValve === vDef.id;
        const isActive = uiState.activeValve === vDef.id;
        const isFocused = uiState.focusedValve === vDef.id;
        this._drawValveDial(ctx, vs, t, isHovered, isActive, isFocused, polar.movesLeft === 0);
      }

      // On-canvas Remaining Moves & Win/Lose status pill on console top-left
      const allLocked = polar.getLockSummary().allLocked;
      ctx.fillStyle = polar.movesLeft === 0 && !allLocked ? 'rgba(62, 16, 28, 0.9)' : 'rgba(8, 24, 42, 0.88)';
      ctx.strokeStyle = polar.movesLeft === 0 && !allLocked ? '#ff6986' : 'rgba(130, 224, 255, 0.35)';
      ctx.lineWidth = 1.4;
      this._roundRect(ctx, 198, 536, 128, 24, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = polar.movesLeft === 0 && !allLocked ? '#ff9eb2' : '#d8f6ff';
      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`MOVES LEFT: ${polar.movesLeft}`, 262, 548);

      ctx.restore();
    }

    _drawValveDial(ctx, vs, t, isHovered, isActive, isFocused, noMoves) {
      const v = vs.def;
      const { x, y, r, accent } = v;
      const angRad = (vs.visualAngle * Math.PI) / 180;

      ctx.save();

      // Hover / active outer aura
      if (isHovered || isActive || isFocused) {
        ctx.beginPath();
        ctx.arc(x, y, r + 13, 0, Math.PI * 2);
        ctx.strokeStyle = noMoves ? 'rgba(255, 112, 138, 0.5)' : accent;
        ctx.globalAlpha = isActive ? 0.72 : (isHovered ? 0.5 : 0.25);
        ctx.lineWidth = isActive ? 3 : 2;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Flash pulse on turn
      if (vs.flash > 0.01) {
        ctx.beginPath();
        ctx.arc(x, y, r + (1 - vs.flash) * 26, 0, Math.PI * 2);
        ctx.strokeStyle = accent;
        ctx.globalAlpha = vs.flash * 0.65;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Outer brushed aluminum housing
      const outer = ctx.createRadialGradient(x - r * 0.28, y - r * 0.28, r * 0.2, x, y, r + 6);
      outer.addColorStop(0, '#2a4a68');
      outer.addColorStop(0.7, '#10243a');
      outer.addColorStop(1, '#081524');
      ctx.beginPath();
      ctx.arc(x, y, r + 4, 0, Math.PI * 2);
      ctx.fillStyle = outer;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = isHovered || isActive ? accent : 'rgba(155, 226, 255, 0.36)';
      ctx.stroke();

      // 6 crisp 30° detent ticks around perimeter (mirrored mod 180°)
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const inner = i % 3 === 0 ? r - 7 : r - 4;
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(215, 246, 255, 0.72)' : 'rgba(145, 212, 240, 0.35)';
        ctx.lineWidth = i % 3 === 0 ? 2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
        ctx.lineTo(x + Math.cos(a) * (r + 1), y + Math.sin(a) * (r + 1));
        ctx.stroke();
      }

      // Inner sapphire polarized glass lens
      const lr = r - 10;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, lr, 0, Math.PI * 2);
      const lg = ctx.createRadialGradient(x - 10, y - 10, 4, x, y, lr);
      lg.addColorStop(0, 'rgba(38, 92, 134, 0.9)');
      lg.addColorStop(1, 'rgba(8, 22, 38, 0.95)');
      ctx.fillStyle = lg;
      ctx.fill();
      ctx.clip();

      // Rotating polarized louver grating bars!
      ctx.translate(x, y);
      ctx.rotate(angRad);
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.32;
      ctx.lineWidth = 2;
      for (let ly = -lr; ly <= lr; ly += 8) {
        ctx.beginPath();
        ctx.moveTo(-lr - 4, ly);
        ctx.lineTo(lr + 4, ly);
        ctx.stroke();
      }
      // Bright primary polarization slit bar
      ctx.globalAlpha = 0.96;
      ctx.lineWidth = 4;
      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-lr + 2, 0);
      ctx.lineTo(lr - 2, 0);
      ctx.stroke();
      // White specular center filament
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-lr + 4, 0);
      ctx.lineTo(lr - 4, 0);
      ctx.stroke();

      // Pointer knobs at both ends
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(lr - 3, 0, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-lr + 3, 0, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // Center glass hub with live angle readout
      ctx.beginPath();
      ctx.arc(x, y, 18, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(6, 18, 32, 0.92)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = accent;
      ctx.stroke();

      ctx.fillStyle = '#e8faff';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${vs.angle}°`, x, y);

      // Left / Right crisp clickable detent buttons (`-` and `+`)
      const btnOff = r + 26;
      this._drawStepWing(ctx, x - btnOff, y, '−', accent, isHovered || isActive);
      this._drawStepWing(ctx, x + btnOff, y, '+', accent, isHovered || isActive);

      // Valve label below housing
      ctx.fillStyle = accent;
      ctx.font = '700 11px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${v.label} [${v.short}]`, x, y + r + 16);

      ctx.restore();
    }

    _drawStepWing(ctx, bx, by, glyph, accent, highlight) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(bx, by, 14, 0, Math.PI * 2);
      ctx.fillStyle = highlight ? 'rgba(20, 52, 82, 0.92)' : 'rgba(10, 26, 44, 0.78)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = highlight ? accent : 'rgba(150, 224, 255, 0.32)';
      ctx.stroke();
      ctx.fillStyle = '#e8faff';
      ctx.font = '700 16px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(glyph, bx, by + 0.5);
      ctx.restore();
    }

    drawRefundOrbs(ctx, physics) {
      for (const orb of physics.refundOrbs) {
        ctx.save();
        ctx.shadowColor = 'rgba(255, 212, 121, 0.95)';
        ctx.shadowBlur = 18;
        ctx.fillStyle = '#ffe18f';
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    drawFloaters(ctx, physics) {
      for (const fl of physics.floaters) {
        const a = Math.max(0, Math.min(1, fl.life / (fl.maxLife * 0.65)));
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = `700 ${fl.size || 13}px "Chakra Petch", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(2, 10, 20, 0.8)';
        ctx.fillText(fl.text, fl.x + 1, fl.y + 1.5);
        ctx.fillStyle = fl.color;
        ctx.fillText(fl.text, fl.x, fl.y);
        ctx.restore();
      }
    }

    _roundRect(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w * 0.5, h * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      ctx.lineTo(x + rr, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
      ctx.lineTo(x, y + rr);
      ctx.quadraticCurveTo(x, y, x + rr, y);
      ctx.closePath();
    }
  }

  window.VaultRenderer = VaultRenderer;
})();
