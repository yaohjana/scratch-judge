(function () {
  const W_WORLD = 200;
  const D_WORLD = 56;
  const CW = 4096;
  const CH = 1152;

  function worldToCanvas(wx, wz, cw = CW, ch = CH) {
    return [
      ((wx + W_WORLD * 0.5) / W_WORLD) * cw,
      ((wz + D_WORLD * 0.5) / D_WORLD) * ch
    ];
  }

  const RIVER_PATHS = {
    forestRiver: [[-74, -22], [-73, -14], [-71, -6], [-71.5, 0], [-66, 7], [-60, 14], [-57, 22]],
    eastBrook: [[-53, -22], [-54, -12], [-56, -3], [-54, 7], [-56.5, 22]],
    magmaRiver: [[17.5, -22], [20.5, -12], [23.5, -3], [21.5, 6], [19.5, 22]],
    iceRiver: [[67.5, -22], [65.5, -11], [63.5, -1], [61.0, 9], [58.5, 22]]
  };

  function getLandPolygons(cw = CW, ch = CH) {
    const westernContinent = [
      [-93, -18], [-82, -22], [-68, -23], [-54, -22], [-43, -17],
      [-41, -7], [-44, 4], [-42, 16], [-52, 22], [-66, 20],
      [-79, 22], [-91, 17], [-95, 5], [-94, -8]
    ].map(([x, z]) => worldToCanvas(x, z, cw, ch));

    const easternContinent = [
      [-1, -17], [12, -22], [32, -23], [52, -22], [72, -23], [91, -20],
      [96, -8], [94, 8], [90, 21], [72, 22], [53, 19],
      [34, 22], [14, 20], [1, 16], [-3, 6], [-2, -5]
    ].map(([x, z]) => worldToCanvas(x, z, cw, ch));

    const islandDefs = [
      { cx: -39, cz: 3, rx: 7.4, rz: 6.4 },
      { cx: -31, cz: -5, rx: 7.6, rz: 6.8 },
      { cx: -22, cz: 1, rx: 8.6, rz: 7.4 },
      { cx: -13, cz: -4, rx: 7.5, rz: 6.6 },
      { cx: -5, cz: 4, rx: 7.4, rz: 6.2 },
      { cx: -25, cz: -14, rx: 4.5, rz: 3.4 },
      { cx: -14, cz: 13, rx: 4.8, rz: 3.6 }
    ];

    const islands = islandDefs.map(isl => {
      const pts = [];
      for (let a = 0; a < 14; a++) {
        const th = (a / 14) * Math.PI * 2;
        const wob = 0.86 + Math.sin(a * 2.7 + isl.cx) * 0.14;
        pts.push(worldToCanvas(isl.cx + Math.cos(th) * isl.rx * wob, isl.cz + Math.sin(th) * isl.rz * wob, cw, ch));
      }
      return pts;
    });

    return [westernContinent, easternContinent, ...islands];
  }

  function makePrng(seed) {
    let s = seed | 0;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function worldToNodeVec(n) {
    return {
      wx: (n.x - 1900) / 21.0,
      wz: (n.y - 315) / 14.5,
      zone: n.zone
    };
  }

  function drawOrganicBlob(ctx, pts) {
    if (!pts.length) return;
    ctx.beginPath();
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const curr = pts[i];
      const next = pts[(i + 1) % n];
      const mx = (curr[0] + next[0]) * 0.5;
      const my = (curr[1] + next[1]) * 0.5;
      if (i === 0) {
        const prev = pts[n - 1];
        ctx.moveTo((prev[0] + curr[0]) * 0.5, (prev[1] + curr[1]) * 0.5);
      }
      ctx.quadraticCurveTo(curr[0], curr[1], mx, my);
    }
    ctx.closePath();
  }

  function drawWaterRibbon(ctx, worldPts, widths, bankColor, edgeColor, coreColor) {
    const cPts = worldPts.map(([x, z]) => worldToCanvas(x, z));
    function tracePath() {
      ctx.beginPath();
      ctx.moveTo(cPts[0][0], cPts[0][1]);
      for (let i = 1; i < cPts.length - 1; i++) {
        const mx = (cPts[i][0] + cPts[i + 1][0]) * 0.5;
        const my = (cPts[i][1] + cPts[i + 1][1]) * 0.5;
        ctx.quadraticCurveTo(cPts[i][0], cPts[i][1], mx, my);
      }
      ctx.lineTo(cPts[cPts.length - 1][0], cPts[cPts.length - 1][1]);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    tracePath();
    ctx.strokeStyle = bankColor;
    ctx.lineWidth = widths[0];
    ctx.stroke();

    tracePath();
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = widths[1];
    ctx.stroke();

    tracePath();
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = widths[2];
    ctx.stroke();
  }

  function drawBridge(ctx, cx, cy, angle, isStone) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillRect(-20, -14, 40, 32);
    ctx.fillStyle = isStone ? '#78716c' : '#854d0e';
    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = 2.5;
    ctx.fillRect(-18, -12, 36, 24);
    ctx.strokeRect(-18, -12, 36, 24);
    ctx.fillStyle = isStone ? '#a8a29e' : '#ca8a04';
    ctx.fillRect(-18, -14, 36, 5);
    ctx.fillRect(-18, 9, 36, 5);
    ctx.strokeStyle = isStone ? '#44403c' : '#713f12';
    ctx.lineWidth = 1.5;
    for (let x = -12; x <= 12; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, -9);
      ctx.lineTo(x, 9);
      ctx.stroke();
    }
    ctx.restore();
  }

  function createContinentGroundTexture(nodesData) {
    const canvas = document.createElement('canvas');
    canvas.width = CW;
    canvas.height = CH;
    const ctx = canvas.getContext('2d');
    const rand = makePrng(20261117);

    // ===== PASS 1: TRANSPARENT OCEAN CUTOUT (REVEALS ANIMATED 3D WAVE LAYERS) =====
    ctx.clearRect(0, 0, CW, CH);

    // ===== PASS 2: ORGANIC CONTINENT LANDMASS & ISLANDS =====
    const allLandPolys = getLandPolygons(CW, CH);
    const islands = allLandPolys.slice(2);

    // Shallow turquoise coral reef shelf + white foamy surf coastline + sandy beach rim
    allLandPolys.forEach(pts => {
      drawOrganicBlob(ctx, pts);
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.42)';
      ctx.lineWidth = 76;
      ctx.lineJoin = 'round';
      ctx.stroke();

      ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
      ctx.lineWidth = 24;
      ctx.stroke();

      ctx.strokeStyle = '#e8cf97';
      ctx.lineWidth = 14;
      ctx.stroke();
    });

    // Clip to continent + islands to paint textured biome terrains cleanly
    ctx.save();
    ctx.beginPath();
    allLandPolys.forEach(pts => {
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const curr = pts[i];
        const next = pts[(i + 1) % n];
        const mx = (curr[0] + next[0]) * 0.5;
        const my = (curr[1] + next[1]) * 0.5;
        if (i === 0) {
          const prev = pts[n - 1];
          ctx.moveTo((prev[0] + curr[0]) * 0.5, (prev[1] + curr[1]) * 0.5);
        }
        ctx.quadraticCurveTo(curr[0], curr[1], mx, my);
      }
      ctx.closePath();
    });
    ctx.clip();

    // Base biome gradient across full continent width
    const [x0] = worldToCanvas(-95, 0);
    const [x1] = worldToCanvas(-44, 0);
    const [x2] = worldToCanvas(2, 0);
    const [x3] = worldToCanvas(46, 0);
    const [x4] = worldToCanvas(96, 0);

    const terrainGrad = ctx.createLinearGradient(x0, 0, x4, 0);
    terrainGrad.addColorStop(0.0, '#78a23d');
    terrainGrad.addColorStop(0.24, '#6b9436');
    terrainGrad.addColorStop(0.28, '#e3cb8f'); // Archipelago sandy beach islands
    terrainGrad.addColorStop(0.49, '#dcb876');
    terrainGrad.addColorStop(0.54, '#6b4e3d'); // Citadel volcanic earth & canyon rock
    terrainGrad.addColorStop(0.73, '#4f3a2e');
    terrainGrad.addColorStop(0.78, '#cbd5e1'); // Astral snowfields & highland stone
    terrainGrad.addColorStop(1.0, '#e2e8f0');
    ctx.fillStyle = terrainGrad;
    ctx.fillRect(0, 0, CW, CH);

    // Rich organic biome speckles, grassy hills, island greens, volcanic rock & astral ice patches
    const grassColors = ['#8bb54c', '#5d822c', '#98bd57', '#6a8e35'];
    for (let i = 0; i < 420; i++) {
      const rx = x0 + rand() * (x1 - x0);
      const ry = rand() * CH;
      ctx.fillStyle = grassColors[i % grassColors.length];
      ctx.globalAlpha = 0.28 + rand() * 0.25;
      ctx.beginPath();
      ctx.ellipse(rx, ry, 28 + rand() * 75, 16 + rand() * 44, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lush emerald centers on the Archipelago islands
    islands.forEach((pts, idx) => {
      const isl = [
        [-39, 3], [-31, -5], [-22, 1], [-13, -4], [-5, 4], [-25, -14], [-14, 13]
      ][idx];
      if (!isl) return;
      const [ix, iy] = worldToCanvas(isl[0], isl[1]);
      ctx.fillStyle = '#7ba63e';
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(ix, iy, 95, 72, (idx - 2) * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#60892e';
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(ix - 18, iy - 10, 56, 42, 0.3, 0, Math.PI * 2);
      ctx.fill();
    });

    // Volcanic scorch patches & glowing magma cracks in Region 2
    const lavaPatchColors = ['#3d2b22', '#523b2f', '#784830', '#442f26'];
    for (let i = 0; i < 240; i++) {
      const rx = x2 + rand() * (x3 - x2);
      const ry = rand() * CH;
      ctx.fillStyle = lavaPatchColors[i % lavaPatchColors.length];
      ctx.globalAlpha = 0.38;
      ctx.beginPath();
      ctx.ellipse(rx, ry, 24 + rand() * 68, 16 + rand() * 40, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 26; i++) {
      const lx = x2 + rand() * (x3 - x2);
      const ly = 140 + rand() * (CH - 280);
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + (rand() - 0.5) * 85, ly + (rand() - 0.5) * 65);
      ctx.stroke();
    }

    // Alpine snow drifts, slate cliffs & celestial rune rings in Region 3
    const snowColors = ['#f8fafc', '#94a3b8', '#dbeafe', '#b4c6dc'];
    for (let i = 0; i < 260; i++) {
      const rx = x3 + rand() * (x4 - x3);
      const ry = rand() * CH;
      ctx.fillStyle = snowColors[i % snowColors.length];
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.ellipse(rx, ry, 30 + rand() * 75, 18 + rand() * 44, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    // Arcane golden rune circle around Astral Citadel summit & plaza
    [[70.0, 0.5, 92], [86.0, -14.2, 74]].forEach(([cx, cz, rad]) => {
      const [rx, ry] = worldToCanvas(cx, cz);
      ctx.globalAlpha = 0.42;
      ctx.strokeStyle = '#6366f1';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(rx, ry, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(rx, ry, rad * 0.72, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.globalAlpha = 1.0;

    // Tiny wildflower & herb stipples across Region 0 meadow
    for (let i = 0; i < 320; i++) {
      const fx = x0 + rand() * (x1 - x0);
      const fy = 80 + rand() * (CH - 160);
      ctx.fillStyle = i % 3 === 0 ? '#fef08a' : i % 3 === 1 ? '#ffffff' : '#f472b6';
      ctx.beginPath();
      ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // ===== PASS 3: NATURAL RIVERS, CENTRAL LAKE & MAGMA RIVER =====
    // Region 0 Central Winding River & Mirror Lake (晨曦鏡湖)
    drawWaterRibbon(ctx, RIVER_PATHS.forestRiver, [32, 24, 14], '#c9b17b', '#459ed1', '#216aa6');
    drawWaterRibbon(ctx, RIVER_PATHS.eastBrook, [22, 16, 9], '#c9b17b', '#459ed1', '#216aa6');

    // Lake bulge (晨曦鏡湖) around (-71.5, -1.8)
    const [lkX, lkY] = worldToCanvas(-71.2, -1.6);
    ctx.save();
    ctx.fillStyle = '#c9b17b';
    ctx.beginPath(); ctx.ellipse(lkX, lkY, 92, 56, -0.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#459ed1';
    ctx.beginPath(); ctx.ellipse(lkX, lkY, 82, 48, -0.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#216aa6';
    ctx.beginPath(); ctx.ellipse(lkX, lkY, 68, 36, -0.25, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(lkX - 35, lkY - 8); ctx.lineTo(lkX + 18, lkY - 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(lkX - 15, lkY + 10); ctx.lineTo(lkX + 38, lkY + 10); ctx.stroke();
    ctx.restore();

    // Region 2 Magma River
    drawWaterRibbon(ctx, RIVER_PATHS.magmaRiver, [30, 20, 10], '#3b241c', '#ea580c', '#fde047');

    // Region 3 Glacial Starlight River
    drawWaterRibbon(ctx, RIVER_PATHS.iceRiver, [28, 20, 11], '#94a3b8', '#7dd3fc', '#0284c7');

    // ===== PASS 4: WINDING COBBLESTONE ROADS, BRIDGES & STAGE PLAZAS =====
    const wNodes = (nodesData && nodesData.length) ? nodesData.map(worldToNodeVec) : [];
    if (wNodes.length >= 2) {
      // Branch roads linking each Capital Castle cleanly to its nearest stage plaza
      const castleSpurs = [
        { cx: -70.5, cz: -12.0, target: wNodes.find(n => n.zone === 0 && Math.abs(n.wx + 73.6) < 4) },
        { cx: -21.0, cz: -11.5, target: wNodes.find(n => n.zone === 1 && Math.abs(n.wx + 25.7) < 4) },
        { cx: 32.0, cz: -11.5, target: wNodes.find(n => n.zone === 2 && Math.abs(n.wx - 29.5) < 4) },
        { cx: 71.0, cz: 2.0, target: wNodes.find(n => n.zone === 3 && Math.abs(n.wx - 68.3) < 4) }
      ];

      function drawRoadSegment(ax, az, bx, bz) {
        const [xA, yA] = worldToCanvas(ax, az);
        const [xB, yB] = worldToCanvas(bx, bz);
        const midX = (xA + xB) * 0.5 + (yA - yB) * 0.08;
        const midY = (yA + yB) * 0.5 + (xB - xA) * 0.08;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.beginPath(); ctx.moveTo(xA, yA); ctx.quadraticCurveTo(midX, midY, xB, yB);
        ctx.strokeStyle = '#5c4733'; ctx.lineWidth = 26; ctx.stroke();

        ctx.beginPath(); ctx.moveTo(xA, yA); ctx.quadraticCurveTo(midX, midY, xB, yB);
        ctx.strokeStyle = '#dfc58e'; ctx.lineWidth = 18; ctx.stroke();

        ctx.beginPath(); ctx.moveTo(xA, yA); ctx.quadraticCurveTo(midX, midY, xB, yB);
        ctx.strokeStyle = '#efe0b9'; ctx.lineWidth = 7; ctx.stroke();
      }

      castleSpurs.forEach(s => {
        if (s.target) drawRoadSegment(s.cx, s.cz, s.target.wx, s.target.wz);
      });

      for (let i = 0; i < wNodes.length - 1; i++) {
        const a = wNodes[i];
        const b = wNodes[i + 1];
        drawRoadSegment(a.wx, a.wz, b.wx, b.wz);
      }

      // Bridges across waterways & island sea channels
      for (let i = 0; i < wNodes.length - 1; i++) {
        const a = wNodes[i];
        const b = wNodes[i + 1];
        const mx = (a.wx + b.wx) * 0.5;
        const mz = (a.wz + b.wz) * 0.5;
        const ang = Math.atan2((b.wz - a.wz) / D_WORLD * CH, (b.wx - a.wx) / W_WORLD * CW);
        const crossesWater =
          (a.zone !== b.zone) ||
          (a.zone === 0 && ((a.wx < -71 && b.wx > -68) || (a.wx > -71 && b.wx < -74) || (a.wx < -54 && b.wx > -53) || (a.wx > -53 && b.wx < -55))) ||
          (a.zone === 1 && Math.hypot(b.wx - a.wx, b.wz - a.wz) > 4.2) ||
          (a.zone === 2 && ((a.wx < 21 && b.wx > 22) || (a.wx > 22 && b.wx < 19))) ||
          (a.zone === 3 && ((a.wx < 63 && b.wx > 65) || (a.wx > 64 && b.wx < 61)));
        if (crossesWater) {
          const [bx, by] = worldToCanvas(mx, mz);
          drawBridge(ctx, bx, by, ang, a.zone >= 2);
        }
      }

      // Circular stone cobblestone plazas under all 80 stage nodes
      wNodes.forEach(n => {
        const [px, py] = worldToCanvas(n.wx, n.wz);
        ctx.fillStyle = '#5c4733';
        ctx.beginPath(); ctx.arc(px, py, 27, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = n.zone === 2 ? '#a8a29e' : n.zone === 3 ? '#cbd5e1' : '#e7d3a3';
        ctx.beginPath(); ctx.arc(px, py, 21, 0, Math.PI * 2); ctx.fill();
      });
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  // ===== 2D ILLUSTRATED BILLBOARD LANDMARK SPRITES =====
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  const spriteTexCache = {};

  function drawCastleArt(ctx, roofColor, roofDark, accentColor, bannerTitle) {
    // Ground shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
    ctx.beginPath(); ctx.ellipse(150, 224, 118, 22, 0, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';

    // Outer stone wall & towers
    function drawTower(tx, ty, tw, th, rh) {
      ctx.fillStyle = '#e5dccb';
      ctx.fillRect(tx, ty, tw, th);
      ctx.strokeRect(tx, ty, tw, th);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(tx + tw * 0.62, ty, tw * 0.38, th);

      ctx.beginPath();
      ctx.moveTo(tx - 6, ty);
      ctx.lineTo(tx + tw * 0.5, ty - rh);
      ctx.lineTo(tx + tw + 6, ty);
      ctx.closePath();
      ctx.fillStyle = roofColor; ctx.fill(); ctx.stroke();

      // Pennant flag
      ctx.beginPath();
      ctx.moveTo(tx + tw * 0.5, ty - rh);
      ctx.lineTo(tx + tw * 0.5, ty - rh - 18);
      ctx.stroke();
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.moveTo(tx + tw * 0.5, ty - rh - 18);
      ctx.lineTo(tx + tw * 0.5 + 18, ty - rh - 12);
      ctx.lineTo(tx + tw * 0.5, ty - rh - 6);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }

    drawTower(52, 118, 34, 88, 34);
    drawTower(214, 118, 34, 88, 34);
    drawTower(96, 86, 42, 110, 44);
    drawTower(162, 86, 42, 110, 44);
    drawTower(124, 62, 52, 134, 54);

    // Front curtain wall & battlements
    ctx.fillStyle = '#ded4c2';
    ctx.fillRect(68, 162, 164, 58);
    ctx.strokeRect(68, 162, 164, 58);
    for (let bx = 72; bx <= 216; bx += 22) {
      ctx.fillStyle = '#e5dccb';
      ctx.fillRect(bx, 152, 14, 12);
      ctx.strokeRect(bx, 152, 14, 12);
    }

    // Arched wooden gate
    ctx.fillStyle = '#5c3419';
    ctx.beginPath();
    ctx.moveTo(132, 220);
    ctx.lineTo(132, 188);
    ctx.arc(150, 188, 18, Math.PI, 0, false);
    ctx.lineTo(168, 220);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Nameplate banner like 中州皇城
    if (bannerTitle) {
      ctx.font = '900 22px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
      const tw = ctx.measureText(bannerTitle).width + 32;
      const bx = 150 - tw * 0.5;
      const by = 146;
      roundRect(ctx, bx, by, tw, 32, 16);
      ctx.fillStyle = '#1e1b18';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#facc15';
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bannerTitle, 150, by + 17);
    }
  }

  function drawVillageArt(ctx) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
    ctx.beginPath(); ctx.ellipse(128, 210, 96, 20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';

    function house(x, y, w, h, roofCol) {
      ctx.fillStyle = '#f3ead8';
      ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = roofCol;
      ctx.beginPath();
      ctx.moveTo(x - 7, y + 2);
      ctx.lineTo(x + w * 0.5, y - h * 0.68);
      ctx.lineTo(x + w + 7, y + 2);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#78350f';
      ctx.fillRect(x + w * 0.36, y + h * 0.45, w * 0.28, h * 0.55);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(x + w * 0.14, y + h * 0.25, 10, 10);
    }
    house(56, 134, 54, 46, '#c2410c');
    house(140, 136, 54, 44, '#b45309');
    house(94, 158, 68, 52, '#dc2626');
  }

  function drawWindmillArt(ctx) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
    ctx.beginPath(); ctx.ellipse(128, 214, 56, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = 3;
    ctx.fillStyle = '#f5ead6';
    ctx.beginPath();
    ctx.moveTo(96, 212); ctx.lineTo(106, 105); ctx.lineTo(150, 105); ctx.lineTo(160, 212); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath(); ctx.moveTo(98, 105); ctx.lineTo(128, 66); ctx.lineTo(158, 105); ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Wooden X-sails
    ctx.save();
    ctx.translate(128, 114);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-3, 0, 6, 76);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(3, 18, 18, 54);
      ctx.strokeRect(3, 18, 18, 54);
    }
    ctx.restore();
  }

  function drawWatchtowerArt(ctx) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
    ctx.beginPath(); ctx.ellipse(128, 216, 48, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = 3;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(100, 95, 56, 118); ctx.strokeRect(100, 95, 56, 118);
    ctx.fillStyle = '#475569';
    ctx.fillRect(92, 82, 72, 18); ctx.strokeRect(92, 82, 72, 18);
    ctx.fillStyle = '#2563eb';
    ctx.beginPath(); ctx.moveTo(104, 82); ctx.lineTo(128, 42); ctx.lineTo(152, 82); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(120, 118, 16, 24); ctx.strokeRect(120, 118, 16, 24);
  }

  function drawShrineArt(ctx) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
    ctx.beginPath(); ctx.ellipse(128, 214, 72, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = 3;
    ctx.fillStyle = '#d6d3d1';
    ctx.fillRect(72, 194, 112, 18); ctx.strokeRect(72, 194, 112, 18);
    ctx.fillStyle = '#b91c1c';
    [88, 124, 160].forEach(px => { ctx.fillRect(px, 134, 10, 60); ctx.strokeRect(px, 134, 10, 60); });
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(58, 138); ctx.quadraticCurveTo(128, 112, 128, 86); ctx.quadraticCurveTo(128, 112, 198, 138); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(128, 76, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  function drawMountainArt(ctx, kind) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.beginPath(); ctx.ellipse(128, 216, 114, 18, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';

    const lit = kind === 'mountain_snow' ? '#e2e8f0' : kind === 'mountain_volcano' ? '#57534e' : '#a8845c';
    const shd = kind === 'mountain_snow' ? '#94a3b8' : kind === 'mountain_volcano' ? '#292524' : '#6c5137';

    function peak(cx, baseW, topY) {
      ctx.beginPath(); ctx.moveTo(cx - baseW * 0.5, 214); ctx.lineTo(cx, topY); ctx.lineTo(cx, 214); ctx.closePath();
      ctx.fillStyle = lit; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + baseW * 0.5, 214); ctx.lineTo(cx, topY); ctx.lineTo(cx, 214); ctx.closePath();
      ctx.fillStyle = shd; ctx.fill(); ctx.stroke();
      if (kind === 'mountain_snow') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(cx, topY); ctx.lineTo(cx - baseW * 0.22, topY + (214 - topY) * 0.38);
        ctx.lineTo(cx, topY + (214 - topY) * 0.30);
        ctx.lineTo(cx + baseW * 0.22, topY + (214 - topY) * 0.38);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }

    peak(68, 105, 112);
    peak(190, 105, 118);
    peak(128, 145, 58);

    if (kind === 'mountain_volcano') {
      // Glowing molten lava crater + lava vein
      ctx.fillStyle = '#f97316';
      ctx.beginPath(); ctx.ellipse(128, 64, 24, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.ellipse(128, 64, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(126, 70); ctx.quadraticCurveTo(116, 132, 134, 206); ctx.stroke();
    }
  }

  function drawTreeGroveArt(ctx) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath(); ctx.ellipse(128, 212, 95, 20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = 2.8;
    const trees = [
      [74, 158, 36, '#4d7c0f'], [180, 160, 36, '#4d7c0f'],
      [104, 134, 42, '#65a30d'], [154, 136, 40, '#65a30d'],
      [128, 166, 44, '#84cc16']
    ];
    trees.forEach(([tx, ty, r, col]) => {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(tx - 6, ty + r * 0.35, 12, 34);
      ctx.strokeRect(tx - 6, ty + r * 0.35, 12, 34);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(tx, ty, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.arc(tx - r * 0.28, ty - r * 0.28, r * 0.45, 0, Math.PI * 2); ctx.fill();
    });
  }

  function createLandmarkSprite(kind, bannerTitle = '') {
    const cacheKey = `${kind}::${bannerTitle}`;
    let tex = spriteTexCache[cacheKey];
    if (!tex) {
      const canvas = document.createElement('canvas');
      const isCastle = kind.startsWith('castle_');
      canvas.width = isCastle ? 300 : 256;
      canvas.height = isCastle ? 264 : 236;
      const ctx = canvas.getContext('2d');

      if (kind === 'castle_forest') drawCastleArt(ctx, '#2563eb', '#1d4ed8', '#facc15', bannerTitle);
      else if (kind === 'castle_harbor') drawCastleArt(ctx, '#e11d48', '#be123c', '#38bdf8', bannerTitle);
      else if (kind === 'castle_citadel') drawCastleArt(ctx, '#d97706', '#92400e', '#ef4444', bannerTitle);
      else if (kind === 'castle_sanctuary') drawCastleArt(ctx, '#7c3aed', '#5b21b6', '#facc15', bannerTitle);
      else if (kind === 'village') drawVillageArt(ctx);
      else if (kind === 'windmill') drawWindmillArt(ctx);
      else if (kind === 'watchtower') drawWatchtowerArt(ctx);
      else if (kind === 'shrine') drawShrineArt(ctx);
      else if (kind.startsWith('mountain_')) drawMountainArt(ctx, kind);
      else drawTreeGroveArt(ctx);

      tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;
      spriteTexCache[cacheKey] = tex;
    }

    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.center.set(0.5, 0.08);
    sprite.renderOrder = 5;
    return sprite;
  }

  function drawWrappedTile(size, drawFn) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        drawFn(dx * size, dy * size);
      }
    }
  }

  function createOceanWaveTexture() {
    const S = 512;
    const canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext('2d');
    const rand = makePrng(778899);

    ctx.fillStyle = '#0c3b66';
    ctx.fillRect(0, 0, S, S);

    // Seamless diagonal cerulean & turquoise ocean swells
    for (let i = 0; i < 42; i++) {
      const cx = rand() * S;
      const cy = rand() * S;
      const rx = 44 + rand() * 68;
      const ry = 18 + rand() * 32;
      const col = i % 2 === 0 ? 'rgba(29, 111, 165, 0.42)' : 'rgba(21, 88, 143, 0.48)';
      ctx.fillStyle = col;
      drawWrappedTile(S, (ox, oy) => {
        ctx.beginPath();
        ctx.ellipse(cx + ox, cy + oy, rx, ry, -0.32, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Subtle caustic water web highlights
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 36; i++) {
      const wx = rand() * S;
      const wy = rand() * S;
      const r = 24 + rand() * 36;
      drawWrappedTile(S, (ox, oy) => {
        ctx.beginPath();
        ctx.arc(wx + ox, wy + oy, r, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      });
    }

    // Crisp RPG wave crest arcs
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 48; i++) {
      const wx = rand() * S;
      const wy = rand() * S;
      const w = 18 + rand() * 26;
      drawWrappedTile(S, (ox, oy) => {
        ctx.beginPath();
        ctx.moveTo(wx + ox - w, wy + oy + 4);
        ctx.quadraticCurveTo(wx + ox, wy + oy - 6, wx + ox + w, wy + oy + 4);
        ctx.stroke();
      });
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 8);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  function createOceanFoamTexture() {
    const S = 512;
    const canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext('2d');
    const rand = makePrng(334455);

    ctx.clearRect(0, 0, S, S);
    ctx.lineCap = 'round';

    for (let i = 0; i < 65; i++) {
      const wx = rand() * S;
      const wy = rand() * S;
      const span = 16 + rand() * 24;
      const isBright = i % 3 === 0;
      ctx.strokeStyle = isBright ? 'rgba(240, 249, 255, 0.72)' : 'rgba(103, 232, 249, 0.48)';
      ctx.lineWidth = isBright ? 3.0 : 2.2;
      drawWrappedTile(S, (ox, oy) => {
        ctx.beginPath();
        ctx.moveTo(wx + ox - span, wy + oy + 4);
        ctx.quadraticCurveTo(wx + ox - span * 0.4, wy + oy - 5, wx + ox, wy + oy + 2);
        ctx.quadraticCurveTo(wx + ox + span * 0.4, wy + oy - 5, wx + ox + span, wy + oy + 4);
        ctx.stroke();
      });
    }

    // Foam sparkle flecks
    for (let i = 0; i < 85; i++) {
      const sx = rand() * S;
      const sy = rand() * S;
      const r = 1.6 + rand() * 2.4;
      ctx.fillStyle = 'rgba(240, 249, 255, 0.65)';
      drawWrappedTile(S, (ox, oy) => {
        ctx.beginPath();
        ctx.arc(sx + ox, sy + oy, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(22, 11);
    tex.needsUpdate = true;
    return tex;
  }

  function createShorelineSurfTexture(ringIndex = 0) {
    const sw = 2048;
    const sh = 576;
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, sw, sh);

    const polys = getLandPolygons(sw, sh);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    polys.forEach(pts => {
      drawOrganicBlob(ctx, pts);
      if (ringIndex === 0) {
        ctx.setLineDash([28, 16]);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.78)';
        ctx.lineWidth = 42;
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.lineWidth = 24;
        ctx.stroke();
      } else {
        ctx.setLineDash([22, 22]);
        ctx.lineDashOffset = 18;
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.56)';
        ctx.lineWidth = 54;
        ctx.stroke();

        ctx.setLineDash([18, 14]);
        ctx.lineDashOffset = 10;
        ctx.strokeStyle = 'rgba(240, 249, 255, 0.84)';
        ctx.lineWidth = 20;
        ctx.stroke();
      }
    });

    // Cut out interior landmass so only outer coastal surf & beach foam edge remain
    ctx.setLineDash([]);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    polys.forEach(pts => {
      drawOrganicBlob(ctx, pts);
      ctx.fill();
    });
    ctx.globalCompositeOperation = 'source-over';

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function createRiverStreakTexture(kind = 'water') {
    const w = 128;
    const h = 64;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    const isMagma = kind === 'magma';
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, isMagma ? 'rgba(251, 146, 60, 0)' : 'rgba(186, 230, 253, 0)');
    grad.addColorStop(0.5, isMagma ? 'rgba(254, 240, 138, 0.95)' : 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(1, isMagma ? 'rgba(249, 115, 22, 0)' : 'rgba(186, 230, 253, 0)');

    ctx.lineCap = 'round';
    ctx.strokeStyle = grad;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(8, 22);
    ctx.quadraticCurveTo(64, 16, 120, 22);
    ctx.stroke();

    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(18, 42);
    ctx.quadraticCurveTo(64, 48, 112, 42);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function createCloudTexture(variant = 0) {
    const cw = 512;
    const ch = 256;
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, cw, ch);

    const presets = [
      [[150, 145, 76], [220, 108, 92], [305, 114, 86], [372, 146, 72], [255, 148, 84]],
      [[135, 138, 68], [210, 115, 88], [285, 98, 94], [358, 128, 76], [402, 152, 58]],
      [[162, 148, 82], [242, 112, 95], [326, 122, 82], [290, 156, 70], [202, 156, 74]]
    ];
    const puffs = presets[Math.abs(variant) % presets.length];

    puffs.forEach(([px, py, r]) => {
      const grad = ctx.createRadialGradient(px, py - r * 0.12, r * 0.12, px, py, r);
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.86)');
      grad.addColorStop(0.52, 'rgba(241, 245, 249, 0.48)');
      grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  window.ScratchMap2DArt = {
    W_WORLD,
    D_WORLD,
    RIVER_PATHS,
    createContinentGroundTexture,
    createLandmarkSprite,
    createOceanWaveTexture,
    createOceanFoamTexture,
    createShorelineSurfTexture,
    createRiverStreakTexture,
    createCloudTexture
  };
})();
