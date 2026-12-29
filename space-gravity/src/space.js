/* 2D Space Environment: Stars, Orbiting Planets, Central Gravity Well & Test Probes */
(function () {
  'use strict';

  const canvas = document.getElementById('spaceCanvas');
  const ctx = canvas.getContext('2d');

  const gravitySlider = document.getElementById('gravitySlider');
  const btnGrid = document.getElementById('btnGrid');
  const btnOrbits = document.getElementById('btnOrbits');
  const btnPause = document.getElementById('btnPause');
  const btnReset = document.getElementById('btnReset');

  let width = 0, height = 0, dpr = 1;
  let cx = 0, cy = 0;
  let time = 0;
  let paused = false;
  let showGrid = true;
  let showOrbits = true;
  let gravityScale = 1.0;

  let stars = [];
  let nebulae = [];
  let planets = [];
  let accretionDust = [];
  let probes = [];

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    cx = width * 0.5;
    cy = height * 0.5;
    initStars();
  }

  function initStars() {
    stars = [];
    const count = Math.floor((width * height) / 4200);
    const colors = ['#ffffff', '#dbeafe', '#fef3c7', '#bae6fd', '#e0e7ff'];
    for (let i = 0; i < count; i++) {
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.6 + Math.random() * 1.8,
        alpha: 0.25 + Math.random() * 0.75,
        twinkle: Math.random() * Math.PI * 2,
        speed: 0.8 + Math.random() * 2.2,
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    }

    nebulae = [
      { x: width * 0.22, y: height * 0.28, r: 280, color: 'rgba(56, 189, 248, 0.08)' },
      { x: width * 0.78, y: height * 0.72, r: 320, color: 'rgba(139, 92, 246, 0.08)' },
      { x: width * 0.76, y: height * 0.24, r: 240, color: 'rgba(236, 72, 153, 0.05)' }
    ];
  }

  function initWorld() {
    planets = [
      { name: 'Aurelia', orbitR: 130, angle: 0.4, speed: 0.52, r: 10, color1: '#fde68a', color2: '#b45309', atmo: 'rgba(251, 191, 36, 0.28)', ring: false },
      { name: 'Pelagis', orbitR: 205, angle: 2.3, speed: 0.34, r: 15, color1: '#7dd3fc', color2: '#1d4ed8', atmo: 'rgba(56, 189, 248, 0.35)', ring: false },
      { name: 'Kestrel', orbitR: 285, angle: 4.1, speed: 0.22, r: 22, color1: '#c4b5fd', color2: '#4c1d95', atmo: 'rgba(167, 139, 250, 0.26)', ring: true },
      { name: 'Vespera', orbitR: 365, angle: 1.2, speed: 0.14, r: 13, color1: '#fda4af', color2: '#881337', atmo: 'rgba(244, 63, 94, 0.24)', ring: false }
    ];

    accretionDust = [];
    for (let i = 0; i < 110; i++) {
      const r = 42 + Math.random() * 68;
      accretionDust.push({
        r,
        angle: Math.random() * Math.PI * 2,
        speed: (1.8 / Math.sqrt(r / 42)) * (0.85 + Math.random() * 0.3),
        size: 1 + Math.random() * 2.2,
        hue: 190 + Math.random() * 75
      });
    }
    probes = [];
  }

  function spawnProbe(x, y) {
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.max(60, Math.hypot(dx, dy));
    // Give near-orbital tangential velocity so probes curve gracefully around the well
    const vOrb = Math.sqrt((18500 * gravityScale) / dist);
    const tx = -dy / dist;
    const ty = dx / dist;
    probes.push({
      x, y,
      vx: tx * vOrb * 0.92,
      vy: ty * vOrb * 0.92,
      trail: [{ x, y }],
      life: 14
    });
    if (probes.length > 18) probes.shift();
  }

  function update(dt) {
    if (paused) return;
    time += dt;

    for (const p of planets) {
      p.angle += p.speed * gravityScale * dt;
    }

    for (const d of accretionDust) {
      d.angle += d.speed * gravityScale * dt;
    }

    const GM = 18500 * gravityScale;
    for (let i = probes.length - 1; i >= 0; i--) {
      const pr = probes[i];
      const dx = cx - pr.x;
      const dy = cy - pr.y;
      const distSq = dx * dx + dy * dy;
      const dist = Math.sqrt(distSq);

      if (dist < 30 || pr.life <= 0) {
        probes.splice(i, 1);
        continue;
      }

      const acc = GM / Math.max(distSq, 900);
      pr.vx += (dx / dist) * acc * dt;
      pr.vy += (dy / dist) * acc * dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;
      pr.trail.push({ x: pr.x, y: pr.y });
      if (pr.trail.length > 48) pr.trail.shift();
    }
  }

  function drawWarpedGrid() {
    if (!showGrid) return;
    const spacing = 56;
    const strength = 52 * gravityScale;
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 1;

    function warp(x, y) {
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.hypot(dx, dy);
      if (d < 1) return [cx, cy];
      const pull = Math.min(d * 0.72, strength / (1 + d / 110));
      return [x - (dx / d) * pull, y - (dy / d) * pull];
    }

    for (let x = -spacing; x <= width + spacing; x += spacing) {
      ctx.beginPath();
      for (let y = -spacing; y <= height + spacing; y += 20) {
        const [wx, wy] = warp(x, y);
        if (y === -spacing) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
    }

    for (let y = -spacing; y <= height + spacing; y += spacing) {
      ctx.beginPath();
      for (let x = -spacing; x <= width + spacing; x += 20) {
        const [wx, wy] = warp(x, y);
        if (x === -spacing) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGravityWell() {
    const pulse = 1 + Math.sin(time * 2.4) * 0.05;

    // Outer lensing halo
    const halo = ctx.createRadialGradient(cx, cy, 18, cx, cy, 145 * pulse);
    halo.addColorStop(0, 'rgba(56, 189, 248, 0.42)');
    halo.addColorStop(0.35, 'rgba(99, 102, 241, 0.2)');
    halo.addColorStop(1, 'rgba(3, 6, 15, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, 145 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Swirling accretion dust particles
    for (const d of accretionDust) {
      const px = cx + Math.cos(d.angle) * d.r;
      const py = cy + Math.sin(d.angle) * d.r * 0.78;
      ctx.fillStyle = `hsla(${d.hue}, 95%, 72%, 0.7)`;
      ctx.beginPath();
      ctx.arc(px, py, d.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Photon ring
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.82)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 31, 0, Math.PI * 2);
    ctx.stroke();

    // Event horizon core
    const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, 30);
    core.addColorStop(0, '#000000');
    core.addColorStop(0.78, '#020617');
    core.addColorStop(1, '#0c4a6e');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlanets() {
    for (const p of planets) {
      const rScale = Math.min(width, height) / 860;
      const orb = p.orbitR * Math.max(0.7, Math.min(1.25, rScale));
      const px = cx + Math.cos(p.angle) * orb;
      const py = cy + Math.sin(p.angle) * orb;

      if (showOrbits) {
        ctx.save();
        ctx.strokeStyle = 'rgba(148, 197, 255, 0.16)';
        ctx.setLineDash([4, 6]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, orb, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Atmosphere glow
      const atmo = ctx.createRadialGradient(px, py, p.r * 0.6, px, py, p.r * 2.1);
      atmo.addColorStop(0, p.atmo);
      atmo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = atmo;
      ctx.beginPath();
      ctx.arc(px, py, p.r * 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Saturn-like ring
      if (p.ring) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(-0.35);
        ctx.strokeStyle = 'rgba(216, 180, 254, 0.55)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r * 1.9, p.r * 0.52, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Planet body with lighting facing the central gravity well
      const lx = px + (cx - px) * 0.03;
      const ly = py + (cy - py) * 0.03;
      const pg = ctx.createRadialGradient(lx, ly, p.r * 0.2, px, py, p.r);
      pg.addColorStop(0, p.color1);
      pg.addColorStop(1, p.color2);
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(px, py, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawProbes() {
    for (const pr of probes) {
      if (pr.trail.length > 1) {
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pr.trail[0].x, pr.trail[0].y);
        for (let i = 1; i < pr.trail.length; i++) ctx.lineTo(pr.trail[i].x, pr.trail[i].y);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Deep space background
    const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, Math.max(width, height) * 0.72);
    bg.addColorStop(0, '#071329');
    bg.addColorStop(0.55, '#030712');
    bg.addColorStop(1, '#010308');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Nebulae
    for (const n of nebulae) {
      const ng = ctx.createRadialGradient(n.x, n.y, 10, n.x, n.y, n.r);
      ng.addColorStop(0, n.color);
      ng.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Twinkling stars
    for (const s of stars) {
      const a = s.alpha * (0.65 + 0.35 * Math.sin(time * s.speed + s.twinkle));
      ctx.globalAlpha = a;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    drawWarpedGrid();
    drawGravityWell();
    drawPlanets();
    drawProbes();
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Controls
  window.addEventListener('resize', resize);
  gravitySlider.addEventListener('input', (e) => { gravityScale = parseFloat(e.target.value); });
  btnGrid.addEventListener('click', () => {
    showGrid = !showGrid;
    btnGrid.classList.toggle('active', showGrid);
  });
  btnOrbits.addEventListener('click', () => {
    showOrbits = !showOrbits;
    btnOrbits.classList.toggle('active', showOrbits);
  });
  btnPause.addEventListener('click', () => {
    paused = !paused;
    btnPause.textContent = paused ? 'Resume' : 'Pause';
    btnPause.classList.toggle('active', paused);
  });
  btnReset.addEventListener('click', () => { initWorld(); });
  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    spawnProbe(e.clientX - rect.left, e.clientY - rect.top);
  });

  resize();
  initWorld();
  requestAnimationFrame(loop);
})();
