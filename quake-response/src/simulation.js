/* Earthquake Simulation, Aftershocks, Emergency Units & Incident Triage */
(function () {
  'use strict';

  const SHIFT_DURATION = 150; // 2:30 emergency response shift

  class QuakeSimulation {
    constructor(audio) {
      this.audio = audio;
      this.reset();
    }

    reset() {
      this.city = window.CityMap.createCityData();
      this.elapsed = 0;
      this.timeLeft = SHIFT_DURATION;
      this.wave = 1;
      this.magnitude = 6.4;
      this.shake = 0;
      this.saved = 0;
      this.cleared = 0;
      this.stability = 100;
      this.state = 'title'; // 'title' | 'playing' | 'won' | 'lost'
      this.paused = false;
      this.speed = 1;
      this.nextWaveAt = 45;
      this.incidentTimer = 2.0;

      this.incidents = []; // { id, kind: 'collapse'|'fire'|'medical', building, road, urgency, maxUrgency, casualties, progress }
      this.particles = [];
      this.floaters = [];
      this.selectedUnitId = 'u1';

      // Spawn 4 specialized emergency units at stations
      const n = this.city.nodes;
      this.units = [
        {
          id: 'u1', code: 'R-1', name: 'Fire & Rescue', role: 'rescue', color: '#f43f5e',
          x: n[7].x, y: n[7].y, nodeId: 7, path: [], speed: 122,
          carrying: 0, maxCarry: 4, task: null, status: 'Ready'
        },
        {
          id: 'u2', code: 'M-1', name: 'Ambulance 1', role: 'medic', color: '#34d399',
          x: n[8].x, y: n[8].y, nodeId: 8, path: [], speed: 138,
          carrying: 0, maxCarry: 6, task: null, status: 'Ready'
        },
        {
          id: 'u3', code: 'M-2', name: 'Ambulance 2', role: 'medic', color: '#34d399',
          x: n[6].x, y: n[6].y, nodeId: 6, path: [], speed: 138,
          carrying: 0, maxCarry: 6, task: null, status: 'Ready'
        },
        {
          id: 'u4', code: 'E-1', name: 'Heavy Engineer', role: 'engineer', color: '#fbbf24',
          x: n[14].x, y: n[14].y, nodeId: 14, path: [], speed: 112,
          carrying: 0, maxCarry: 0, task: null, status: 'Ready'
        }
      ];
    }

    start() {
      this.reset();
      this.state = 'playing';
      this.triggerQuakeWave(6.4, 2, 2);
    }

    triggerQuakeWave(mag, buildingCount, roadBlocks) {
      this.magnitude = mag;
      this.shake = 14;
      if (this.audio) this.audio.playQuake();

      // Block random unblocked roads with seismic rubble
      const openRoads = this.city.roads.filter(r => !r.blocked);
      for (let i = 0; i < roadBlocks && openRoads.length > 0; i++) {
        const idx = Math.floor(Math.random() * openRoads.length);
        const rd = openRoads.splice(idx, 1)[0];
        rd.blocked = true;
        rd.crack = 1;
        const na = this.city.nodes[rd.a];
        const nb = this.city.nodes[rd.b];
        const mx = (na.x + nb.x) * 0.5;
        const my = (na.y + nb.y) * 0.5;
        this.incidents.push({
          id: `inc_${Date.now()}_${Math.random()}`,
          kind: 'rubble',
          x: mx, y: my,
          nodeId: rd.a,
          road: rd,
          urgency: 40,
          maxUrgency: 40,
          casualties: 0,
          progress: 0
        });
        this._burst(mx, my, '#cbd5e1', 14);
      }

      // Trigger incidents at Schools & Residential buildings
      const targets = this.city.buildings.filter(b =>
        (b.type === 'residential' || b.type === 'school') &&
        !this.incidents.some(inc => inc.building && inc.building.id === b.id)
      );
      for (let i = 0; i < buildingCount && targets.length > 0; i++) {
        const idx = Math.floor(Math.random() * targets.length);
        const b = targets.splice(idx, 1)[0];
        const isSchool = b.type === 'school';
        const kind = Math.random() < 0.45 ? 'fire' : 'medical';
        const casualties = isSchool ? 4 + Math.floor(Math.random() * 3) : 2 + Math.floor(Math.random() * 4);
        const maxU = isSchool ? 34 : 42;
        this.incidents.push({
          id: `inc_${Date.now()}_${Math.random()}`,
          kind,
          x: b.x, y: b.y,
          nodeId: b.nodeId,
          building: b,
          urgency: maxU,
          maxUrgency: maxU,
          casualties,
          progress: 0
        });
        this._burst(b.x, b.y, kind === 'fire' ? '#fb923c' : '#94a3b8', 14);
      }
    }

    dispatchUnit(unitId, vx, vy) {
      const u = this.units.find(x => x.id === unitId);
      if (!u || this.state !== 'playing') return null;

      // 1. Check click on a Hospital (for Ambulances carrying patients)
      for (const b of this.city.buildings) {
        if (b.type === 'hospital' && Math.hypot(vx - b.x, vy - b.y) <= 58) {
          const path = window.CityMap.findPath(this.city, u.nodeId, b.nodeId, false);
          if (!path) return { ok: false, msg: 'Road blocked! Clear rubble with Engineer/Rescue first.' };
          u.path = path.slice(1);
          u.task = { type: 'hospital', building: b };
          u.status = `To ${b.name}`;
          if (this.audio) this.audio.playDispatch();
          return { ok: true, msg: `${u.code} routed to ${b.name}` };
        }
      }

      // 2. Check click on an active Incident (building or rubble)
      let bestInc = null;
      let bestD = 62;
      for (const inc of this.incidents) {
        const d = Math.hypot(vx - inc.x, vy - inc.y);
        if (d < bestD) {
          bestD = d;
          bestInc = inc;
        }
      }

      if (bestInc) {
        const allowBlocked = (u.role === 'engineer' || u.role === 'rescue') && bestInc.kind === 'rubble';
        const path = window.CityMap.findPath(this.city, u.nodeId, bestInc.nodeId, allowBlocked);
        if (!path) {
          return { ok: false, msg: 'No open road route! Clear blocked road first.' };
        }
        u.path = path.slice(1);
        u.task = { type: 'incident', incident: bestInc };
        u.status = bestInc.kind === 'rubble' ? 'Clearing Road' : `Responding`;
        if (this.audio) this.audio.playDispatch();
        return { ok: true, msg: `${u.code} dispatched!` };
      }

      // 3. Otherwise route to nearest intersection
      let near = null;
      let nd = 75;
      for (const node of this.city.nodes) {
        const d = Math.hypot(vx - node.x, vy - node.y);
        if (d < nd) { nd = d; near = node; }
      }
      if (near) {
        const path = window.CityMap.findPath(this.city, u.nodeId, near.id, false);
        if (!path) return { ok: false, msg: 'Intersection unreachable due to rubble.' };
        u.path = path.slice(1);
        u.task = null;
        u.status = 'En Route';
        if (this.audio) this.audio.playDispatch();
        return { ok: true, msg: `${u.code} moving` };
      }
      return null;
    }

    update(dt, onAlert) {
      if (this.state !== 'playing' || this.paused) return;
      const step = Math.min(dt, 0.05) * this.speed;
      this.elapsed += step;
      this.timeLeft = Math.max(0, this.timeLeft - step);
      this.shake = Math.max(0, this.shake - step * 24);

      // Escalating aftershock waves
      if (this.wave === 1 && this.elapsed >= 45) {
        this.wave = 2;
        this.triggerQuakeWave(6.8, 3, 2);
        if (onAlert) onAlert('AFTERSHOCK M 6.8 — New school & residential alerts!');
      } else if (this.wave === 2 && this.elapsed >= 95) {
        this.wave = 3;
        this.triggerQuakeWave(7.1, 3, 2);
        if (onAlert) onAlert('MAJOR AFTERSHOCK M 7.1 — Prioritize critical triage!');
      }

      // Periodic minor incidents
      this.incidentTimer -= step;
      if (this.incidentTimer <= 0) {
        this.incidentTimer = Math.max(9, 16 - this.wave * 2);
        if (this.incidents.length < 7) {
          this.triggerQuakeWave(this.magnitude, 1, 0);
        }
      }

      // Update incidents urgency
      for (let i = this.incidents.length - 1; i >= 0; i--) {
        const inc = this.incidents[i];
        inc.urgency -= step;
        if (inc.urgency <= 0) {
          const penalty = inc.building && inc.building.type === 'school' ? 18 : 12;
          this.stability = Math.max(0, this.stability - penalty);
          this.floaters.push({ x: inc.x, y: inc.y - 18, text: `-${penalty}% STABILITY`, color: '#fda4af', life: 1.4 });
          if (inc.road) inc.road.blocked = false;
          this.incidents.splice(i, 1);
          if (onAlert) onAlert('Incident overwhelmed! City stability dropped.');
        }
      }

      // Update Emergency Units movement & work
      for (const u of this.units) {
        if (u.path.length > 0) {
          const nextNode = this.city.nodes[u.path[0]];
          const dx = nextNode.x - u.x;
          const dy = nextNode.y - u.y;
          const d = Math.hypot(dx, dy);
          const move = u.speed * step;
          if (d <= move) {
            u.x = nextNode.x;
            u.y = nextNode.y;
            u.nodeId = nextNode.id;
            u.path.shift();
          } else {
            u.x += (dx / d) * move;
            u.y += (dy / d) * move;
          }
          continue;
        }

        // Arrived at destination
        if (u.task && u.task.type === 'hospital') {
          if (u.carrying > 0) {
            const pts = u.carrying;
            this.saved += pts;
            this.stability = Math.min(100, this.stability + pts * 1.5);
            this.floaters.push({ x: u.x, y: u.y - 22, text: `+${pts} SAVED`, color: '#6ee7b7', life: 1.3 });
            u.carrying = 0;
            if (this.audio) this.audio.playResolved();
          }
          u.task = null;
          u.status = 'Ready';
        } else if (u.task && u.task.type === 'incident') {
          const inc = u.task.incident;
          const idx = this.incidents.indexOf(inc);
          if (idx === -1) {
            u.task = null;
            u.status = 'Ready';
            continue;
          }
          // Role efficiency
          let rate = 0.42;
          if (inc.kind === 'rubble' && u.role === 'engineer') rate = 0.9;
          else if (inc.kind === 'rubble' && u.role === 'rescue') rate = 0.55;
          else if (inc.kind === 'fire' && u.role === 'rescue') rate = 0.85;
          else if (inc.kind === 'medical' && u.role === 'medic') rate = 0.9;
          else if (inc.kind === 'medical' && u.role === 'rescue') rate = 0.5;

          u.status = inc.kind === 'rubble' ? 'Clearing...' : 'Rescuing...';
          inc.progress += rate * step;
          if (inc.progress >= 1) {
            this.cleared += 1;
            if (inc.kind === 'rubble' && inc.road) {
              inc.road.blocked = false;
              inc.road.crack = 0.25;
              this.floaters.push({ x: inc.x, y: inc.y - 16, text: 'ROAD OPEN', color: '#fde68a', life: 1.2 });
            } else if (u.role === 'medic' && inc.casualties > 0) {
              const room = u.maxCarry - u.carrying;
              const picked = Math.min(room, inc.casualties);
              u.carrying += picked;
              // Auto-route ambulance to nearest Hospital!
              const hos = this._nearestHospital(u.nodeId);
              if (hos && u.carrying > 0) {
                const hp = window.CityMap.findPath(this.city, u.nodeId, hos.nodeId, false);
                if (hp) {
                  u.path = hp.slice(1);
                  u.task = { type: 'hospital', building: hos };
                  u.status = `-> ${hos.name}`;
                }
              }
            } else {
              this.saved += inc.casualties;
              this.stability = Math.min(100, this.stability + 3);
              this.floaters.push({ x: inc.x, y: inc.y - 18, text: `+${inc.casualties} RESCUED`, color: '#6ee7b7', life: 1.2 });
            }
            this.incidents.splice(idx, 1);
            if (this.audio) this.audio.playResolved();
            if (!u.task || u.task.type !== 'hospital') {
              u.task = null;
              u.status = 'Ready';
            }
          }
        }
      }

      // Update particles & floaters
      for (const p of this.particles) {
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.life -= step;
      }
      this.particles = this.particles.filter(p => p.life > 0);
      for (const f of this.floaters) {
        f.y -= 24 * step;
        f.life -= step;
      }
      this.floaters = this.floaters.filter(f => f.life > 0);

      // Win / Lose checks
      if (this.stability <= 0) {
        this.state = 'lost';
      } else if (this.timeLeft <= 0) {
        this.state = 'won';
      }
    }

    _nearestHospital(fromNodeId) {
      let best = null;
      let bestLen = Infinity;
      for (const b of this.city.buildings) {
        if (b.type !== 'hospital') continue;
        const p = window.CityMap.findPath(this.city, fromNodeId, b.nodeId, false);
        if (p && p.length < bestLen) {
          bestLen = p.length;
          best = b;
        }
      }
      return best;
    }

    _burst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 20 + Math.random() * 80;
        this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 2 + Math.random() * 3, color, life: 0.5 + Math.random() * 0.4 });
      }
    }
  }

  window.QuakeSimulation = QuakeSimulation;
})();
