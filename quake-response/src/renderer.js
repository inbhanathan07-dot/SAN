/* 2D City Map, Buildings, Roads, Incidents & Emergency Vehicle Renderer */
(function () {
  'use strict';

  const VW = 1280;
  const VH = 720;

  class CityRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.scale = 1;
      this.offsetX = 0;
      this.offsetY = 0;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.resize();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.max(1, Math.floor(rect.width * this.dpr));
      this.canvas.height = Math.max(1, Math.floor(rect.height * this.dpr));
      this.scale = Math.min(rect.width / VW, rect.height / VH);
      this.offsetX = (rect.width - VW * this.scale) * 0.5;
      this.offsetY = (rect.height - VH * this.scale) * 0.5;
    }

    screenToVirtual(cx, cy) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: (cx - rect.left - this.offsetX) / this.scale,
        y: (cy - rect.top - this.offsetY) / this.scale
      };
    }

    render(sim) {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const t = sim.elapsed;

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#090f18';
      ctx.fillRect(0, 0, w, h);

      const sx = sim.shake > 0 ? (Math.random() - 0.5) * sim.shake : 0;
      const sy = sim.shake > 0 ? (Math.random() - 0.5) * sim.shake : 0;
      ctx.translate((this.offsetX + sx) * this.dpr, (this.offsetY + sy) * this.dpr);
      ctx.scale(this.scale * this.dpr, this.scale * this.dpr);

      // 1. Urban ground & Metro Canal river
      ctx.fillStyle = '#111a28';
      ctx.fillRect(0, 0, VW, VH);

      // Canal running vertically between cols 1 and 2
      const canalGrad = ctx.createLinearGradient(415, 0, 455, 0);
      canalGrad.addColorStop(0, '#0b2239');
      canalGrad.addColorStop(0.5, '#133b5c');
      canalGrad.addColorStop(1, '#0b2239');
      ctx.fillStyle = canalGrad;
      ctx.fillRect(415, 0, 42, VH);

      // City block lawns/plazas
      ctx.fillStyle = '#162233';
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const bx = sim.city.cols[c] + 22;
          const by = sim.city.rows[r] + 22;
          const bw = sim.city.cols[c + 1] - sim.city.cols[c] - 44;
          const bh = sim.city.rows[r + 1] - sim.city.rows[r] - 44;
          ctx.fillRect(bx, by, bw, bh);
        }
      }

      // 2. Arterial Roads & Bridges
      for (const rd of sim.city.roads) {
        const a = sim.city.nodes[rd.a];
        const b = sim.city.nodes[rd.b];
        ctx.save();
        ctx.strokeStyle = rd.blocked ? '#47252c' : (rd.isBridge ? '#334155' : '#263347');
        ctx.lineWidth = rd.isBridge ? 26 : 22;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        // Center dashed lane markings
        ctx.setLineDash([8, 8]);
        ctx.strokeStyle = rd.blocked ? 'rgba(244,63,94,0.45)' : 'rgba(226,232,240,0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }

      // Intersections
      for (const nd of sim.city.nodes) {
        ctx.fillStyle = '#2d3b50';
        ctx.beginPath();
        ctx.arc(nd.x, nd.y, 11, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Buildings (Residential, Schools, Hospitals, Emergency Stations)
      for (const b of sim.city.buildings) {
        this._drawBuilding(ctx, b, t);
      }

      // 4. Active Earthquake Incidents
      for (const inc of sim.incidents) {
        this._drawIncident(ctx, inc, t);
      }

      // 5. Unit Route Previews & Emergency Vehicles
      for (const u of sim.units) {
        if (u.path.length > 0) {
          ctx.save();
          ctx.setLineDash([5, 6]);
          ctx.strokeStyle = u.color;
          ctx.globalAlpha = 0.6;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(u.x, u.y);
          for (const nid of u.path) {
            const nd = sim.city.nodes[nid];
            ctx.lineTo(nd.x, nd.y);
          }
          ctx.stroke();
          ctx.restore();
        }
        this._drawUnit(ctx, u, u.id === sim.selectedUnitId, t);
      }

      // 6. Particles & Floating Popups
      for (const p of sim.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      for (const f of sim.floaters) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
        ctx.font = '700 12px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
        ctx.restore();
      }

      ctx.restore();
    }

    _drawBuilding(ctx, b, t) {
      const palette = {
        residential: { fill: '#1e3a5f', stroke: '#60a5fa', tag: 'RES' },
        school: { fill: '#453414', stroke: '#fbbf24', tag: 'SCHOOL' },
        hospital: { fill: '#123d33', stroke: '#34d399', tag: 'HOSP +' },
        station: { fill: '#421926', stroke: '#f43f5e', tag: 'EOC' }
      }[b.type];

      ctx.save();
      ctx.fillStyle = palette.fill;
      ctx.strokeStyle = palette.stroke;
      ctx.lineWidth = 2;
      ctx.fillRect(b.x - b.w * 0.5, b.y - b.h * 0.5, b.w, b.h);
      ctx.strokeRect(b.x - b.w * 0.5, b.y - b.h * 0.5, b.w, b.h);

      // Roof detail
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(b.x - b.w * 0.36, b.y - b.h * 0.32, b.w * 0.72, b.h * 0.42);

      // Label
      ctx.fillStyle = '#eaf3ff';
      ctx.font = '700 11px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.name, b.x, b.y + b.h * 0.34);

      ctx.fillStyle = palette.stroke;
      ctx.font = '700 9px Inter, sans-serif';
      ctx.fillText(palette.tag, b.x, b.y - b.h * 0.14);
      ctx.restore();
    }

    _drawIncident(ctx, inc, t) {
      const pulse = 0.65 + Math.sin(t * 7) * 0.35;
      const color = inc.kind === 'rubble' ? '#fbbf24' : (inc.kind === 'fire' ? '#fb923c' : '#f43f5e');

      ctx.save();
      ctx.beginPath();
      ctx.arc(inc.x, inc.y, 26 + pulse * 8, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.45 * pulse;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Badge
      ctx.fillStyle = 'rgba(10, 16, 26, 0.92)';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(inc.x, inc.y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 10px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const glyph = inc.kind === 'rubble' ? '!' : (inc.kind === 'fire' ? 'FIRE' : `+${inc.casualties}`);
      ctx.fillText(glyph, inc.x, inc.y);

      // Urgency bar above badge
      const frac = Math.max(0, inc.urgency / inc.maxUrgency);
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(inc.x - 18, inc.y - 25, 36, 5);
      ctx.fillStyle = frac < 0.35 ? '#f43f5e' : color;
      ctx.fillRect(inc.x - 18, inc.y - 25, 36 * frac, 5);

      // Progress bar when unit is working
      if (inc.progress > 0) {
        ctx.fillStyle = '#34d399';
        ctx.fillRect(inc.x - 18, inc.y + 20, 36 * Math.min(1, inc.progress), 4);
      }
      ctx.restore();
    }

    _drawUnit(ctx, u, selected, t) {
      ctx.save();
      if (selected) {
        ctx.beginPath();
        ctx.arc(u.x, u.y, 19, 0, Math.PI * 2);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      // Vehicle body
      ctx.fillStyle = u.color;
      ctx.strokeStyle = '#09111c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(u.x, u.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Flashing siren lightbar when moving
      if (u.path.length > 0) {
        ctx.fillStyle = Math.sin(t * 18) > 0 ? '#ef4444' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(u.x, u.y - 8, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#06101b';
      ctx.font = '800 9px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(u.code, u.x, u.y + 0.5);

      if (u.carrying > 0) {
        ctx.fillStyle = '#34d399';
        ctx.font = '700 9px Inter, sans-serif';
        ctx.fillText(`+${u.carrying}`, u.x, u.y + 18);
      }
      ctx.restore();
    }
  }

  window.CityRenderer = CityRenderer;
})();
