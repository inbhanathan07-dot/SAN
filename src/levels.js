/* Eight handcrafted Cryogenic Vault sectors for Frost-Valve Polariscope.
 * Virtual coordinate space: 1280 x 720
 *   Top HUD:        y 0..64
 *   Vault Stage:    y 76..515
 *   Valve Console:  y 525..695
 *
 * Angles are discrete 30° detents in {0, 30, 60, 90, 120, 150} (mod 180°).
 */
(function () {
  'use strict';

  const LEVELS = [
    /* =====================================================================
     * SECTOR 01 — Airlock Calibration
     * Teaches: Rotate Polarizer (P) to reveal photoelastic stress lines,
     * anneal a hidden frost fracture, claim exact-match refund, and launch.
     * P: 0 -> 90 (3 steps), 1 bridge refund (+1) => net 2 moves. Budget: 4.
     * ===================================================================== */
    {
      id: 1,
      code: '01',
      name: 'Airlock Calibration',
      tag: 'OPTICS BASICS',
      hint: 'Rotate P until stress lines lock and weld the hidden crack',
      moves: 4,
      parMoves: 3,
      hasCrossPair: false,
      probe: { x: 165, y: 274, r: 15, vx: 210, vy: 0 },
      exit: { x: 1090, y: 318, r: 44 },
      valves: [
        { id: 'P', label: 'POLARIZER', short: 'P', angle: 0, x: 640, y: 608, r: 58, accent: '#5ce6ff', couplings: [] }
      ],
      bridges: [
        {
          id: 's1',
          label: 'SPAN α',
          x1: 125, y1: 292,
          x2: 1068, y2: 336,
          valveId: 'P',
          targetAngle: 90,
          requiresCross: false,
          refund: true,
          fractures: [
            { t: 0.48, type: 'camouflaged', width: 64 }
          ]
        }
      ],
      bumpers: [],
      props: { pipes: [260, 980], tankX: [460, 820] }
    },

    /* =====================================================================
     * SECTOR 02 — Orthogonal Cross
     * Teaches: Independent Polarizer (P) & Analyzer (A) cross-filter pair!
     * Align |A - P| = 90° for full polarized transmission + match P to 60°.
     * Optimal path: P 0->60 (2), A 0->150 (1) => 3 steps, refunds: Cross(+1) + Span(+1) = +2! Net 1. Budget: 5.
     * ===================================================================== */
    {
      id: 2,
      code: '02',
      name: 'Orthogonal Cross',
      tag: 'CROSS-FILTERS',
      hint: 'Cross P & A by 90° to ignite the beam and lock both fractures',
      moves: 4,
      parMoves: 3,
      hasCrossPair: true,
      crossRefund: true,
      probe: { x: 160, y: 256, r: 15, vx: 215, vy: 0 },
      exit: { x: 1095, y: 326, r: 44 },
      valves: [
        { id: 'P', label: 'POLARIZER', short: 'P', angle: 0, x: 470, y: 608, r: 56, accent: '#5ce6ff', couplings: [] },
        { id: 'A', label: 'ANALYZER', short: 'A', angle: 0, x: 810, y: 608, r: 56, accent: '#ffd479', couplings: [] }
      ],
      bridges: [
        {
          id: 's1',
          label: 'MAIN SPAN',
          x1: 120, y1: 274,
          x2: 1072, y2: 344,
          valveId: 'P',
          targetAngle: 60,
          requiresCross: true,
          refund: true,
          fractures: [
            { t: 0.32, type: 'camouflaged', width: 58 },
            { t: 0.71, type: 'camouflaged', width: 62 }
          ]
        }
      ],
      bumpers: [],
      props: { pipes: [220, 640, 1050], tankX: [380, 900] }
    },

    /* =====================================================================
     * SECTOR 03 — Twin-Span Viaduct
     * Teaches: Two bridges with different stress axes & local filter Q.
     * Cross-lock (P/A) + Span 1 (P=30) + Span 2 (Q=120) with gentle gap drop.
     * Optimal: P 120->30 (3), A 90->120 (1), Q 30->120 (3) => 7 steps, refunds: +3! Budget: 8.
     * ===================================================================== */
    {
      id: 3,
      code: '03',
      name: 'Twin-Span Viaduct',
      tag: 'MULTI-SPAN',
      hint: 'Claim each span refund to stay within budget across both bridges',
      moves: 7,
      parMoves: 7,
      hasCrossPair: true,
      crossRefund: true,
      probe: { x: 155, y: 222, r: 15, vx: 220, vy: 0 },
      exit: { x: 1105, y: 365, r: 44 },
      valves: [
        { id: 'P', label: 'POLARIZER', short: 'P', angle: 120, x: 375, y: 608, r: 54, accent: '#5ce6ff', couplings: [] },
        { id: 'A', label: 'ANALYZER', short: 'A', angle: 90, x: 640, y: 608, r: 54, accent: '#ffd479', couplings: [] },
        { id: 'Q', label: 'BRIDGE Q', short: 'Q', angle: 30, x: 905, y: 608, r: 54, accent: '#8dffcd', couplings: [] }
      ],
      bridges: [
        {
          id: 's1',
          label: 'WEST SPAN',
          x1: 115, y1: 240,
          x2: 590, y2: 292,
          valveId: 'P',
          targetAngle: 30,
          requiresCross: true,
          refund: true,
          fractures: [
            { t: 0.56, type: 'camouflaged', width: 58 }
          ]
        },
        {
          id: 's2',
          label: 'EAST SPAN',
          x1: 632, y1: 318,
          x2: 1082, y2: 382,
          valveId: 'Q',
          targetAngle: 120,
          requiresCross: true,
          refund: true,
          fractures: [
            { t: 0.42, type: 'camouflaged', width: 60 }
          ]
        }
      ],
      bumpers: [],
      props: { pipes: [280, 615, 980], tankX: [510, 820] }
    },

    /* =====================================================================
     * SECTOR 04 — Deep Faultline
     * Teaches: Permanent DEEP Frost Fracture (cannot be welded!) + Hydraulic
     * Tilt Span! Locking P raises the launch ramp so the probe vaults cleanly
     * over the shattered crimson fault onto the solid recovery apron.
     * Optimal: P 30->120 (3), A 150->30 (2) => 5 steps, refunds: +2. Budget: 5.
     * ===================================================================== */
    {
      id: 4,
      code: '04',
      name: 'Deep Faultline',
      tag: 'DEEP FRACTURE',
      hint: 'Deep faults cannot weld — lock the hydraulic ramp to vault over it',
      moves: 5,
      parMoves: 5,
      hasCrossPair: true,
      crossRefund: true,
      probe: { x: 150, y: 274, r: 15, vx: 380, vy: 0 },
      exit: { x: 1098, y: 344, r: 46 },
      valves: [
        { id: 'P', label: 'RAMP POL.', short: 'P', angle: 30, x: 470, y: 608, r: 56, accent: '#5ce6ff', couplings: [] },
        { id: 'A', label: 'ANALYZER', short: 'A', angle: 150, x: 810, y: 608, r: 56, accent: '#ffd479', couplings: [] }
      ],
      bridges: [
        {
          id: 's1',
          label: 'HYDRAULIC RAMP',
          x1: 112, y1: 292,
          x2: 495, y2: 248,
          valveId: 'P',
          targetAngle: 120,
          requiresCross: true,
          refund: true,
          tilt: { unlockedY2Delta: 112, launchBoost: 150 },
          fractures: [
            { t: 0.42, type: 'camouflaged', width: 54 }
          ]
        },
        {
          id: 'fault',
          label: 'FAULT SLAB',
          x1: 518, y1: 396,
          x2: 716, y2: 404,
          safePass: true,
          staticHazard: true,
          fractures: [
            { t: 0.50, type: 'deep', width: 146 }
          ]
        },
        {
          id: 's2',
          label: 'CATCH APRON',
          x1: 735, y1: 346,
          x2: 1090, y2: 364,
          safePass: true,
          fractures: []
        }
      ],
      bumpers: [],
      props: { pipes: [250, 640, 1020], tankX: [400, 880] }
    },

    /* =====================================================================
     * SECTOR 05 — Coupled Conduit
     * Teaches: Counter-rotating GEAR-COUPLED valves!
     * Turning P by +1 also turns A by -1 (ratio: -1).
     * Independent Phase valve Q unlocks the second span.
     * Optimal path requires routing P and A smartly through their coupling!
     * Verify: P starts 0, A starts 0 (diff 0). Each P step changes A-P by -2 detents (60°)!
     * Wait: -2 mod 6 cycles diff through 0, 2(60°), 4(120°)... to hit 3(90°), A also needs independent nudge!
     * Turning A by +1 directly shifts A-P by +1 => diff = 90°!
     * P: 0->60 (2 steps -> P=60, A=120, diff=60). Then A: 120->150 (1 step -> P=60, A=150, diff=90 CROSS-LOCK!).
     * Q: 90->150 (2 steps). Total 5 steps, 3 refunds (+3)! Budget: 5.
     * ===================================================================== */
    {
      id: 5,
      code: '05',
      name: 'Coupled Conduit',
      tag: 'GEAR COUPLED',
      hint: 'P counter-rotates A (-1×) — use A alone to set the 90° cross-phase',
      moves: 5,
      parMoves: 5,
      hasCrossPair: true,
      crossRefund: true,
      probe: { x: 155, y: 215, r: 15, vx: 235, vy: 0 },
      exit: { x: 1105, y: 372, r: 44 },
      valves: [
        {
          id: 'P', label: 'COUPLED P', short: 'P', angle: 0, x: 375, y: 608, r: 54, accent: '#5ce6ff',
          couplings: [{ target: 'A', ratio: -1 }]
        },
        { id: 'A', label: 'ANALYZER', short: 'A', angle: 0, x: 640, y: 608, r: 54, accent: '#ffd479', couplings: [] },
        { id: 'Q', label: 'AUX VALVE', short: 'Q', angle: 90, x: 905, y: 608, r: 54, accent: '#8dffcd', couplings: [] }
      ],
      bridges: [
        {
          id: 's1',
          label: 'COUPLED DECK',
          x1: 115, y1: 232,
          x2: 600, y2: 290,
          valveId: 'P',
          targetAngle: 60,
          requiresCross: true,
          refund: true,
          fractures: [
            { t: 0.36, type: 'camouflaged', width: 56 },
            { t: 0.72, type: 'camouflaged', width: 56 }
          ]
        },
        {
          id: 's2',
          label: 'PHASE DECK',
          x1: 638, y1: 318,
          x2: 1085, y2: 390,
          valveId: 'Q',
          targetAngle: 150,
          requiresCross: true,
          refund: true,
          fractures: [
            { t: 0.50, type: 'camouflaged', width: 64 }
          ]
        }
      ],
      bumpers: [],
      props: { pipes: [220, 520, 770, 1060], tankX: [340, 920] }
    },

    /* =====================================================================
     * SECTOR 06 — Cryo-Prism Cascade
     * Three tiered spans descending across the vault with a resonant icy
     * Deflector Bumper redirecting the probe into the lower Extraction bay!
     * P controls s1, Q controls s2, A crosses with P and tunes s3? Keep clear:
     * s3 locks on A (target 60)! So P=150, A=60 (diff 90°!), Q=90!
     * ===================================================================== */
    {
      id: 6,
      code: '06',
      name: 'Cryo-Prism Cascade',
      tag: 'BOUNCE CASCADE',
      hint: 'Match all three prism axes to route the probe off the cryo-bumper',
      moves: 7,
      parMoves: 9,
      hasCrossPair: true,
      crossRefund: true,
      probe: { x: 148, y: 170, r: 15, vx: 230, vy: 0 },
      exit: { x: 1102, y: 416, r: 44 },
      valves: [
        {
          id: 'P', label: 'POLARIZER', short: 'P', angle: 60, x: 375, y: 608, r: 54, accent: '#5ce6ff',
          couplings: []
        },
        { id: 'A', label: 'ANALYZER', short: 'A', angle: 150, x: 640, y: 608, r: 54, accent: '#ffd479', couplings: [] },
        { id: 'Q', label: 'PRISM Q', short: 'Q', angle: 0, x: 905, y: 608, r: 54, accent: '#8dffcd', couplings: [] }
      ],
      bridges: [
        {
          id: 's1',
          label: 'UPPER PRISM',
          x1: 110, y1: 186,
          x2: 430, y2: 232,
          valveId: 'P',
          targetAngle: 150,
          requiresCross: true,
          refund: true,
          fractures: [
            { t: 0.56, type: 'camouflaged', width: 56 }
          ]
        },
        {
          id: 's2',
          label: 'MID PRISM',
          x1: 455, y1: 274,
          x2: 760, y2: 336,
          valveId: 'Q',
          targetAngle: 90,
          requiresCross: true,
          refund: true,
          fractures: [
            { t: 0.45, type: 'camouflaged', width: 58 }
          ]
        },
        {
          id: 's3',
          label: 'LOWER PRISM',
          x1: 790, y1: 382,
          x2: 1082, y2: 432,
          valveId: 'A',
          targetAngle: 60,
          requiresCross: true,
          refund: true,
          fractures: [
            { t: 0.52, type: 'camouflaged', width: 60 }
          ]
        }
      ],
      bumpers: [
        { x: 608, y: 214, r: 22, restitution: 0.85 }
      ],
      props: { pipes: [190, 440, 775, 1070], tankX: [300, 620, 960] }
    },

    /* =====================================================================
     * SECTOR 07 — Quarter-Wave Inversion
     * 2:1 Gear Coupling! Turning P by 1 detent rotates Q by 2 detents (+60°)!
     * Plus a Permanent Deep Fracture vaulted by the locked Q ramp!
     * Optimal path requires using wrap-around (mod 180°) with the 2:1 gear.
     * P: 0->90 (3 steps), Q advances 0->180=0... wait let's set target carefully!
     * Start: P=30, A=90, Q=0.
     * Targets: P=120 (3 steps +), Q=120, A=30 (diff |30-120|=90!).
     * From P=30 -> 120 in +3 steps pushes Q: 0 + 2*3*30 = 180 ≡ 0 (need Q to 120 via +1 or -2 steps!).
     * Or stepping P backwards (-3 steps) gives same! Better: make P->Q coupled ratio=+2 and target Q=60 so hitting P=+2 moves Q +120°, etc.
     * Start: P=0, Q=0, A=150. Targets: P=60 (+2 -> Q=120!), A=150 (cross with P=60 is |150-60|=90°!!), Q=120!
     * Wait: make A start at 60 so player also solves A (3 steps -> 150) OR P=0->60 (2), Q=0->120 automatically via 2× gear!
     * Even richer: give P a 2x coupling to Q, A starts at 30, Q starts at 30 -> P:0->60 (+2) sends Q:30->150 (wrong by 1 step!), so 1 Q tweak fixes it!
     * ===================================================================== */
    {
      id: 7,
      code: '07',
      name: 'Quarter-Wave Inversion',
      tag: '2:1 GEAR RATIO',
      hint: 'P drives Q at 2× speed — align the ramp to clear the deep chasm',
      moves: 5,
      parMoves: 5,
      hasCrossPair: true,
      crossRefund: true,
      probe: { x: 148, y: 274, r: 15, vx: 390, vy: 0 },
      exit: { x: 1102, y: 344, r: 46 },
      valves: [
        {
          id: 'P', label: 'DRIVE P', short: 'P', angle: 0, x: 375, y: 608, r: 54, accent: '#5ce6ff',
          couplings: [{ target: 'Q', ratio: 2 }]
        },
        { id: 'A', label: 'ANALYZER', short: 'A', angle: 30, x: 640, y: 608, r: 54, accent: '#ffd479', couplings: [] },
        { id: 'Q', label: 'GEAR Q', short: 'Q', angle: 30, x: 905, y: 608, r: 54, accent: '#8dffcd', couplings: [] }
      ],
      bridges: [
        {
          id: 's1',
          label: 'FEED DECK',
          x1: 110, y1: 290,
          x2: 335, y2: 298,
          valveId: 'P',
          targetAngle: 60,
          requiresCross: true,
          refund: true,
          fractures: [
            { t: 0.56, type: 'camouflaged', width: 52 }
          ]
        },
        {
          id: 's2',
          label: 'VAULT RAMP',
          x1: 350, y1: 296,
          x2: 560, y2: 248,
          valveId: 'Q',
          targetAngle: 120,
          requiresCross: true,
          refund: true,
          tilt: { unlockedY2Delta: 108, launchBoost: 155 },
          fractures: [
            { t: 0.44, type: 'camouflaged', width: 50 }
          ]
        },
        {
          id: 'fault',
          label: 'CHASM CORE',
          x1: 584, y1: 404,
          x2: 758, y2: 412,
          safePass: true,
          staticHazard: true,
          fractures: [
            { t: 0.50, type: 'deep', width: 132 }
          ]
        },
        {
          id: 's3',
          label: 'LANDING DECK',
          x1: 774, y1: 348,
          x2: 1094, y2: 364,
          safePass: true,
          fractures: []
        }
      ],
      bumpers: [],
      props: { pipes: [230, 580, 910], tankX: [460, 740, 1020] }
    },

    /* =====================================================================
     * SECTOR 08 — Core Vault Resonance (Finale)
     * Combines EVERYTHING:
     * - Coupled P <-> A (ratio: -1) AND P -> Q (+1)
     * - 3 lockable glass spans with 3 camouflaged frost fractures
     * - Hydraulic vault ramp over a massive deep frost fracture
     * - Exact-match refund chain keeps the tight move budget alive!
     * ===================================================================== */
    {
      id: 8,
      code: '08',
      name: 'Core Vault Resonance',
      tag: 'FINALE',
      hint: 'Chain all four optical refunds to vault the deep core fracture',
      moves: 5,
      parMoves: 5,
      hasCrossPair: true,
      crossRefund: true,
      probe: { x: 145, y: 212, r: 15, vx: 380, vy: 0 },
      exit: { x: 1104, y: 338, r: 46 },
      valves: [
        {
          id: 'P', label: 'MASTER P', short: 'P', angle: 0, x: 375, y: 608, r: 54, accent: '#5ce6ff',
          couplings: [{ target: 'A', ratio: -1 }, { target: 'Q', ratio: 1 }]
        },
        { id: 'A', label: 'ANALYZER', short: 'A', angle: 30, x: 640, y: 608, r: 54, accent: '#ffd479', couplings: [] },
        { id: 'Q', label: 'HARMONIC Q', short: 'Q', angle: 30, x: 905, y: 608, r: 54, accent: '#8dffcd', couplings: [] }
      ],
      bridges: [
        {
          id: 's1',
          label: 'ALPHA SPAN',
          x1: 108, y1: 228,
          x2: 332, y2: 266,
          valveId: 'P',
          targetAngle: 90,
          requiresCross: true,
          refund: true,
          fractures: [
            { t: 0.52, type: 'camouflaged', width: 52 }
          ]
        },
        {
          id: 's2',
          label: 'LAUNCH SPAN',
          x1: 348, y1: 268,
          x2: 565, y2: 230,
          valveId: 'Q',
          targetAngle: 120,
          requiresCross: true,
          refund: true,
          tilt: { unlockedY2Delta: 108, launchBoost: 140 },
          fractures: [
            { t: 0.45, type: 'camouflaged', width: 52 }
          ]
        },
        {
          id: 'fault',
          label: 'CORE FRACTURE',
          x1: 590, y1: 400,
          x2: 785, y2: 406,
          safePass: true,
          staticHazard: true,
          fractures: [
            { t: 0.50, type: 'deep', width: 150 }
          ]
        },
        {
          id: 's3',
          label: 'VAULT SPAN',
          x1: 805, y1: 338,
          x2: 1094, y2: 356,
          valveId: 'A',
          targetAngle: 0,
          requiresCross: true,
          refund: true,
          fractures: [
            { t: 0.48, type: 'camouflaged', width: 58 }
          ]
        }
      ],
      bumpers: [],
      props: { pipes: [180, 440, 690, 990], tankX: [290, 560, 860] }
    }
  ];

  window.VAULT_LEVELS = LEVELS;
})();
