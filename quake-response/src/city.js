/* Modern City Road Network, Districts, Buildings & A* Pathfinding */
(function () {
  'use strict';

  // 5x4 arterial road intersection grid inside 1280x720 virtual space
  const COLS = [140, 390, 640, 890, 1140];
  const ROWS = [135, 295, 455, 595];

  function createCityData() {
    const nodes = [];
    for (let r = 0; r < ROWS.length; r++) {
      for (let c = 0; c < COLS.length; c++) {
        nodes.push({ id: r * 5 + c, r, c, x: COLS[c], y: ROWS[r] });
      }
    }

    const roads = [];
    let rid = 0;
    for (let r = 0; r < ROWS.length; r++) {
      for (let c = 0; c < COLS.length; c++) {
        const a = r * 5 + c;
        if (c + 1 < COLS.length) {
          const b = r * 5 + (c + 1);
          roads.push({ id: `r${rid++}`, a, b, blocked: false, crack: 0, isBridge: c === 1 });
        }
        if (r + 1 < ROWS.length) {
          const b = (r + 1) * 5 + c;
          roads.push({ id: `r${rid++}`, a, b, blocked: false, crack: 0, isBridge: false });
        }
      }
    }

    // City blocks sitting cleanly inside the 4x3 cells between arterial roads
    const buildings = [
      // Residential Areas
      { id: 'res1', name: 'Oakwood Apts', type: 'residential', x: 265, y: 215, w: 120, h: 74, nodeId: 1, capacity: 12 },
      { id: 'res2', name: 'Harbor Heights', type: 'residential', x: 265, y: 525, w: 126, h: 72, nodeId: 11, capacity: 14 },
      { id: 'res3', name: 'Midtown Lofts', type: 'residential', x: 765, y: 215, w: 124, h: 74, nodeId: 3, capacity: 16 },
      { id: 'res4', name: 'Cedar Homes', type: 'residential', x: 1015, y: 375, w: 120, h: 72, nodeId: 9, capacity: 10 },
      { id: 'res5', name: 'Sunset Towers', type: 'residential', x: 765, y: 525, w: 124, h: 72, nodeId: 13, capacity: 15 },

      // Schools
      { id: 'sch1', name: 'Northview High', type: 'school', x: 515, y: 215, w: 132, h: 76, nodeId: 2, capacity: 22 },
      { id: 'sch2', name: 'Bayview Elem.', type: 'school', x: 515, y: 525, w: 132, h: 74, nodeId: 12, capacity: 20 },

      // Hospitals (Triage Drop-off Hubs)
      { id: 'hos1', name: 'Metro General', type: 'hospital', x: 265, y: 375, w: 134, h: 78, nodeId: 6, capacity: 99 },
      { id: 'hos2', name: 'Eastside Med', type: 'hospital', x: 1015, y: 215, w: 130, h: 76, nodeId: 4, capacity: 99 },

      // Emergency Stations
      { id: 'sta1', name: 'Fire & Rescue HQ', type: 'station', x: 515, y: 375, w: 128, h: 74, nodeId: 7, capacity: 0 },
      { id: 'sta2', name: 'Ambulance Depot', type: 'station', x: 765, y: 375, w: 128, h: 74, nodeId: 8, capacity: 0 },
      { id: 'sta3', name: 'Heavy Eng. Yard', type: 'station', x: 1015, y: 525, w: 126, h: 74, nodeId: 14, capacity: 0 }
    ];

    return { nodes, roads, buildings, cols: COLS, rows: ROWS };
  }

  function findPath(city, startNodeId, goalNodeId, allowBlockedTarget = false) {
    if (startNodeId === goalNodeId) return [startNodeId];
    const open = new Set([startNodeId]);
    const cameFrom = {};
    const g = { [startNodeId]: 0 };
    const f = { [startNodeId]: dist(city.nodes[startNodeId], city.nodes[goalNodeId]) };

    while (open.size > 0) {
      let cur = null;
      let bestF = Infinity;
      for (const id of open) {
        if ((f[id] ?? Infinity) < bestF) {
          bestF = f[id];
          cur = id;
        }
      }
      if (cur === goalNodeId) {
        const path = [cur];
        while (cameFrom[cur] !== undefined) {
          cur = cameFrom[cur];
          path.unshift(cur);
        }
        return path;
      }
      open.delete(cur);

      for (const rd of city.roads) {
        if (rd.a !== cur && rd.b !== cur) continue;
        const nb = rd.a === cur ? rd.b : rd.a;
        if (rd.blocked && !(allowBlockedTarget && (nb === goalNodeId || cur === goalNodeId))) {
          continue;
        }
        const cost = dist(city.nodes[cur], city.nodes[nb]);
        const tg = (g[cur] ?? Infinity) + cost;
        if (tg < (g[nb] ?? Infinity)) {
          cameFrom[nb] = cur;
          g[nb] = tg;
          f[nb] = tg + dist(city.nodes[nb], city.nodes[goalNodeId]);
          open.add(nb);
        }
      }
    }
    return null;
  }

  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  window.CityMap = { createCityData, findPath, dist };
})();
