(function (global) {
  'use strict';

  function round(value, digits) {
    var factor = Math.pow(10, digits || 0);
    return Math.round(value * factor) / factor;
  }

  function deepClone(obj) {
    if (obj === null || typeof obj !== 'object') {
      return obj;
    }
    if (Array.isArray(obj)) {
      var arr = new Array(obj.length);
      for (var i = 0; i < obj.length; i++) {
        arr[i] = deepClone(obj[i]);
      }
      return arr;
    }
    var copy = {};
    var keys = Object.keys(obj);
    for (var j = 0; j < keys.length; j++) {
      var k = keys[j];
      copy[k] = deepClone(obj[k]);
    }
    return copy;
  }

  function solidBox(left, top, w, h, props) {
    var item = {
      x: round(left + w * 0.5, 2),
      y: round(top + h * 0.5, 2),
      w: round(w, 2),
      h: round(h, 2),
      angle: 0,
      material: (props && props.material) || 'concrete'
    };
    if (props) {
      if (props.angle) item.angle = round(props.angle, 4);
      if (props.breakable) item.breakable = true;
      if (typeof props.hp === 'number') item.hp = props.hp;
      if (props.sharp) item.sharp = true;
      if (typeof props.bounce === 'number') item.bounce = props.bounce;
    }
    return item;
  }

  // Builds a solid slab whose TOP face passes cleanly from (x1, y1) to (x2, y2).
  // For right-to-left segments (x2 < x1), endpoints are normalized so local +y always points downward into the slab.
  function solidSlopeTop(x1, y1, x2, y2, thickness, props) {
    var ax = x1;
    var ay = y1;
    var bx = x2;
    var by = y2;
    if (bx < ax) {
      ax = x2;
      ay = y2;
      bx = x1;
      by = y1;
    }
    var dx = bx - ax;
    var dy = by - ay;
    var len = Math.hypot(dx, dy);
    var angle = Math.atan2(dy, dx);
    var mx = (ax + bx) * 0.5;
    var my = (ay + by) * 0.5;
    var halfT = thickness * 0.5;
    var extend = (props && typeof props.extend === 'number') ? props.extend : 4;

    var item = {
      x: round(mx - halfT * Math.sin(angle), 2),
      y: round(my + halfT * Math.cos(angle), 2),
      w: round(len + extend, 2),
      h: round(thickness, 2),
      angle: round(angle, 4),
      material: (props && props.material) || 'concrete'
    };
    if (props) {
      if (props.breakable) item.breakable = true;
      if (typeof props.hp === 'number') item.hp = props.hp;
      if (props.sharp) item.sharp = true;
      if (typeof props.bounce === 'number') item.bounce = props.bounce;
    }
    return item;
  }

  // Builds a solid oriented rectangle centered along the line from (x1, y1) to (x2, y2).
  function solidBeam(x1, y1, x2, y2, thickness, props) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.hypot(dx, dy);
    var angle = Math.atan2(dy, dx);
    var item = {
      x: round((x1 + x2) * 0.5, 2),
      y: round((y1 + y2) * 0.5, 2),
      w: round(len, 2),
      h: round(thickness, 2),
      angle: round(angle, 4),
      material: (props && props.material) || 'metal'
    };
    if (props) {
      if (props.breakable) item.breakable = true;
      if (typeof props.hp === 'number') item.hp = props.hp;
      if (props.sharp) item.sharp = true;
      if (typeof props.bounce === 'number') item.bounce = props.bounce;
    }
    return item;
  }

  // Generates a tightly joined staircase plus an underlying stringer slab.
  // dir = 1 descends left-to-right; dir = -1 descends right-to-left.
  function buildStaircase(solids, startX, startY, count, tread, rise, dir, material) {
    var mat = material || 'concrete';
    for (var i = 0; i < count; i++) {
      var stepTop = startY + i * rise;
      var stepLeft = dir > 0
        ? startX + i * tread
        : startX - (i + 1) * tread;
      solids.push(solidBox(stepLeft, stepTop, tread + 4, rise + 18, { material: mat }));
    }
    var endX = startX + dir * count * tread;
    var endY = startY + count * rise;
    solids.push(solidSlopeTop(
      startX,
      startY + rise + 10,
      endX,
      endY + rise + 10,
      36,
      { material: mat, extend: 12 }
    ));
  }

  // Generates a row of segmented breakable glass panes along a straight line.
  function buildGlassPanels(solids, x1, y1, x2, y2, count, thickness, hp) {
    for (var i = 0; i < count; i++) {
      var t0 = i / count;
      var t1 = (i + 1) / count;
      var px1 = x1 + (x2 - x1) * t0;
      var py1 = y1 + (y2 - y1) * t0;
      var px2 = x1 + (x2 - x1) * t1;
      var py2 = y1 + (y2 - y1) * t1;
      solids.push(solidSlopeTop(px1, py1, px2, py2, thickness, {
        material: 'glass',
        breakable: true,
        hp: hp || 26,
        extend: -3
      }));
    }
  }

  // Computes resting center coordinates on top of a slope at parameter t in [0, 1].
  function onSlopePos(x1, y1, x2, y2, t, clearance) {
    var ax = x1;
    var ay = y1;
    var bx = x2;
    var by = y2;
    if (bx < ax) {
      ax = x2;
      ay = y2;
      bx = x1;
      by = y1;
      t = 1 - t;
    }
    var angle = Math.atan2(by - ay, bx - ax);
    var px = ax + (bx - ax) * t;
    var py = ay + (by - ay) * t;
    return {
      x: round(px + clearance * Math.sin(angle), 2),
      y: round(py - clearance * Math.cos(angle), 2),
      angle: round(angle, 4)
    };
  }

  function makeMovable(kind, x, y, w, h, r, mass, extra) {
    var m = {
      kind: kind,
      x: round(x, 2),
      y: round(y, 2),
      w: round(w, 2),
      h: round(h, 2),
      r: round(r, 2),
      mass: round(mass, 2)
    };
    if (extra) {
      if (extra.explosive) m.explosive = true;
      if (typeof extra.angle === 'number') m.angle = round(extra.angle, 4);
      if (typeof extra.anchorX === 'number') m.anchorX = round(extra.anchorX, 2);
      if (typeof extra.anchorY === 'number') m.anchorY = round(extra.anchorY, 2);
    }
    return m;
  }

  function makeDecor(kind, x, y, w, h, extra) {
    var d = {
      kind: kind,
      x: round(x, 2),
      y: round(y, 2),
      w: round(w, 2),
      h: round(h, 2)
    };
    if (extra) {
      if (typeof extra.angle === 'number') d.angle = round(extra.angle, 4);
      if (extra.color) d.color = extra.color;
      if (extra.label) d.label = extra.label;
    }
    return d;
  }

  // =========================================================================
  // MAP 1: rooftop — 高楼工地天台 (3400 x 2200)
  // =========================================================================
  function createRooftopMap() {
    var W = 3400;
    var H = 2200;
    var solids = [];
    var rotors = [];
    var movables = [];
    var decors = [];

    // Outer boundary enclosure
    solids.push(solidBox(0, 0, 44, H, { material: 'concrete' }));
    solids.push(solidBox(W - 56, 0, 56, H, { material: 'concrete' }));
    solids.push(solidBox(0, H - 64, W, 64, { material: 'concrete' }));
    solids.push(solidBox(0, 0, W, 32, { material: 'metal' }));

    // Upper-right skyscraper deflector wall (sealed to ceiling so nothing traps above it)
    solids.push(solidSlopeTop(3040, 32, 3344, 490, 48, { material: 'concrete', extend: 16 }));
    solids.push(solidBox(3220, 490, 124, 930, { material: 'concrete' }));

    // Top-left wide rooftop runway (top y = 420) + solid building core beneath
    solids.push(solidBox(44, 420, 896, 62, { material: 'concrete' }));
    solids.push(solidBox(44, 482, 596, 980, { material: 'concrete' }));

    // Slight waterproofing ridge / speed bump on roof (suspension rebound jump)
    solids.push(solidSlopeTop(620, 420, 678, 402, 22, { material: 'concrete', extend: 4 }));
    solids.push(solidSlopeTop(678, 402, 736, 420, 22, { material: 'concrete', extend: 4 }));

    // Low breakable warning guardrail at launch edge
    solids.push(solidBox(914, 366, 18, 54, {
      material: 'wood',
      breakable: true,
      hp: 22
    }));

    // Entry staging deck to Staircase #1: flat barrel pad (x = 940..1080, top y = 446)
    // followed by a short transition ramp into Staircase #1 ((1080,446) -> (1110,480))
    var padX = 940;
    var padTopY = 446;
    var padW = 140;
    solids.push(solidBox(padX, padTopY, padW, 36, { material: 'concrete' }));
    solids.push(solidSlopeTop(padX + padW, padTopY, 1110, 480, 36, { material: 'concrete', extend: 0 }));

    // Movable Group 1: 3 oil barrels stacked flat and centered on the horizontal pad (2 explosive for chain blast)
    var barrelR = 22;
    var barrelBottomY = padTopY - barrelR;
    var barrelTopY = barrelBottomY - barrelR * 2;
    movables.push(makeMovable('barrel', 974, barrelBottomY, 44, 44, barrelR, 2.4, { explosive: true, angle: 0 }));
    movables.push(makeMovable('barrel', 1020, barrelBottomY, 44, 44, barrelR, 2.4, { angle: 0 }));
    movables.push(makeMovable('barrel', 997, barrelTopY, 44, 44, barrelR, 2.4, { explosive: true, angle: 0 }));

    // Breakable wooden safety kickboard at right edge of pad (blocks idle slip, shatters on impact)
    solids.push(solidBox(1054, padTopY - 56, 14, 56, {
      material: 'wood',
      breakable: true,
      hp: 18
    }));

    // Lower Route: 3 Staggered Long Concrete Staircases
    // Staircase #1 (8 steps down-right: 1110,480 -> 1590,736)
    buildStaircase(solids, 1110, 480, 8, 60, 32, 1, 'concrete');

    // Mid-level landing platform (x = 1590..1820, top = 736) + slight exit bevel
    solids.push(solidBox(1590, 736, 230, 42, { material: 'concrete' }));
    solids.push(solidSlopeTop(1820, 736, 1872, 766, 36, { material: 'concrete', extend: 6 }));

    // Movable Group 2: Construction hand trolley parked on mid-level landing
    movables.push(makeMovable('trolley', 1705, 736 - 21 - 1, 84, 42, 21, 4.2));

    // Breakable glass safety partition at mid-level landing exit (hp: 20)
    solids.push(solidBox(1796, 592, 16, 144, { material: 'glass', breakable: true, hp: 20 }));

    // Staircase #2 (7 steps down-right: 1872,766 -> 2292,990)
    buildStaircase(solids, 1872, 766, 7, 60, 32, 1, 'concrete');

    // Switchback landing below Staircase #2 + angled right stairwell turn-wall
    solids.push(solidBox(2240, 1180, 300, 42, { material: 'concrete' }));
    solids.push(solidBox(2516, 860, 38, 362, { material: 'concrete' }));
    // Rubberized corner deflector kicks tumblers left onto Staircase #3
    solids.push(solidBeam(2512, 920, 2470, 1168, 22, { material: 'metal', bounce: 0.72 }));
    // Breakable glass partition on switchback landing leading into Staircase #3 (hp: 22)
    solids.push(solidBox(2310, 1044, 16, 136, { material: 'glass', breakable: true, hp: 22 }));

    // Staircase #3 (switchback 8 steps down-left: 2240,1180 -> 1760,1436)
    buildStaircase(solids, 2240, 1180, 8, 60, 32, -1, 'concrete');

    // Upper Route: Crane-suspended brick pallets (pallet_swing) & fragile glass canopies
    // Movable Group 3: Crane-hung brick pallets
    movables.push(makeMovable('pallet_swing', 1660, 430, 112, 46, 34, 9.5, {
      anchorX: 1660,
      anchorY: 145
    }));
    movables.push(makeMovable('pallet_swing', 2410, 450, 106, 44, 32, 8.8, {
      anchorX: 2410,
      anchorY: 145
    }));

    // Upper fragile glass canopy (5 breakable glass panes + steel end brackets)
    solids.push(solidBox(1930, 594, 48, 26, { material: 'metal' }));
    buildGlassPanels(solids, 1978, 606, 2878, 738, 5, 18, 26);
    solids.push(solidBox(2878, 728, 54, 28, { material: 'metal' }));

    // Lower secondary glass rain awning on right facade
    solids.push(solidBox(2590, 990, 44, 24, { material: 'metal' }));
    buildGlassPanels(solids, 2634, 1002, 3140, 1110, 3, 18, 24);
    solids.push(solidBox(3140, 1098, 80, 26, { material: 'metal' }));

    // Industrial rooftop ventilation shaft rotor on left-mid air well
    rotors.push({
      x: 1120,
      y: 1100,
      len: 184,
      thickness: 16,
      speed: 2.25,
      blades: 4,
      sharp: false
    });

    // Scaffolding crossbeam pinball zone (staggered steel pipes + breakable wooden scaffold planks)
    // Tier 1 (y ~ 1490..1530)
    solids.push(solidBeam(820, 1480, 980, 1522, 20, { material: 'metal' }));
    solids.push(solidBeam(1210, 1524, 1380, 1490, 20, { material: 'metal' }));
    solids.push(solidBeam(1420, 1510, 1570, 1510, 18, { material: 'wood', breakable: true, hp: 34 }));
    // Breakable glass rain canopy across central scaffolding drop below Staircase #3 exit (3 panes, hp: 22)
    buildGlassPanels(solids, 1590, 1575, 1990, 1595, 3, 16, 22);
    solids.push(solidBeam(2040, 1492, 2210, 1532, 20, { material: 'metal' }));
    solids.push(solidBeam(2460, 1532, 2640, 1488, 20, { material: 'metal' }));
    solids.push(solidBeam(2780, 1440, 2960, 1490, 18, { material: 'wood', breakable: true, hp: 32 }));

    // Tier 2 (y ~ 1680..1735)
    solids.push(solidBeam(1010, 1680, 1180, 1718, 20, { material: 'metal' }));
    solids.push(solidBeam(1440, 1720, 1610, 1686, 20, { material: 'metal' }));
    solids.push(solidBeam(1810, 1688, 1980, 1722, 20, { material: 'metal' }));
    solids.push(solidBeam(2220, 1722, 2390, 1680, 20, { material: 'metal' }));
    solids.push(solidBeam(2560, 1665, 2720, 1705, 18, { material: 'wood', breakable: true, hp: 32 }));

    // Bottom V-shaped construction excavation pit (rider + vehicle convergence funnel)
    solids.push(solidSlopeTop(44, 1460, 1460, 2076, 54, { material: 'concrete', extend: 14 }));
    solids.push(solidSlopeTop(1940, 2076, 3344, 1410, 54, { material: 'concrete', extend: 14 }));
    solids.push(solidBox(1440, 2076, 520, 62, { material: 'concrete' }));

    // Terminal exposed vertical rebar row at pit bottom (sharp: true)
    for (var rb = 0; rb < 9; rb++) {
      var rx = 1496 + rb * 51;
      solids.push({
        x: rx,
        y: 2050,
        w: 10,
        h: 56,
        angle: round((rb % 2 === 0 ? -0.05 : 0.05), 4),
        material: 'metal',
        sharp: true
      });
    }

    // Background architectural & construction decors (non-colliding)
    decors.push(makeDecor('building', 420, 960, 320, 960, { color: '#334155' }));
    decors.push(makeDecor('building', 1020, 1100, 280, 1100, { color: '#293548' }));
    decors.push(makeDecor('building', 2920, 980, 360, 1180, { color: '#2b3648' }));
    decors.push(makeDecor('crane', 2020, 145, 1520, 48, { color: '#d97706' }));
    decors.push(makeDecor('crane', 2780, 580, 64, 880, { color: '#b45309' }));
    decors.push(makeDecor('sign', 560, 376, 54, 44, { color: '#facc15', label: '注意坡坎' }));
    decors.push(makeDecor('sign', 880, 376, 58, 44, { color: '#ef4444', label: '临边危险' }));
    decors.push(makeDecor('sign', 1615, 690, 54, 42, { color: '#facc15', label: '楼梯施工' }));
    decors.push(makeDecor('sign', 1700, 1990, 76, 44, { color: '#ef4444', label: '基坑钢筋' }));
    decors.push(makeDecor('lamp', 310, 340, 20, 160, { color: '#94a3b8' }));
    decors.push(makeDecor('lamp', 790, 340, 20, 160, { color: '#94a3b8' }));
    decors.push(makeDecor('hazard', 900, 424, 84, 14, { color: '#facc15' }));
    decors.push(makeDecor('scaffold', 1200, 1600, 420, 360, { color: '#64748b' }));
    decors.push(makeDecor('scaffold', 2280, 1590, 440, 360, { color: '#64748b' }));
    for (var wy = 560; wy <= 1220; wy += 130) {
      decors.push(makeDecor('window', 180, wy, 72, 86, { color: '#475569' }));
      decors.push(makeDecor('window', 340, wy, 72, 86, { color: '#475569' }));
      decors.push(makeDecor('window', 500, wy, 72, 86, { color: '#475569' }));
    }

    return {
      id: 'rooftop',
      name: '高楼工地天台',
      subtitle: '三段水泥阶梯 · 塔吊砖垛 · 脚手架弹珠基坑',
      theme: 'rooftop',
      start: { x: 220, y: 355 },
      bounds: { width: W, height: H },
      solids: solids,
      rotors: rotors,
      movables: movables,
      decors: decors
    };
  }

  // =========================================================================
  // MAP 2: quarry — 废弃采石深谷 (3400 x 2200)
  // =========================================================================
  function createQuarryMap() {
    var W = 3400;
    var H = 2200;
    var solids = [];
    var rotors = [];
    var movables = [];
    var decors = [];

    // Outer canyon boundary enclosure
    solids.push(solidBox(0, 0, 44, H, { material: 'concrete' }));
    solids.push(solidBox(W - 56, 0, 56, H, { material: 'concrete' }));
    solids.push(solidBox(0, H - 64, W, 64, { material: 'concrete' }));
    solids.push(solidBox(0, 0, W, 32, { material: 'concrete' }));

    // Upper-right overhanging canyon rock deflector (redirects extreme flights inward)
    solids.push(solidSlopeTop(3020, 260, 3344, 660, 56, { material: 'concrete', extend: 14 }));
    solids.push(solidBox(3220, 660, 124, 640, { material: 'concrete' }));

    // Cliff-top start pad + undulating gravel slope (波浪起伏碎石坡)
    solids.push(solidSlopeTop(44, 380, 340, 380, 56, { material: 'concrete', extend: 6 }));
    solids.push(solidSlopeTop(340, 380, 500, 426, 56, { material: 'concrete', extend: 8 }));
    solids.push(solidSlopeTop(500, 426, 650, 392, 56, { material: 'concrete', extend: 8 }));
    solids.push(solidSlopeTop(650, 392, 820, 456, 56, { material: 'concrete', extend: 8 }));
    solids.push(solidSlopeTop(820, 456, 944, 468, 52, { material: 'concrete', extend: 8 }));

    // Angled wooden jump ramp (倾斜木跳板) + timber support trestle
    solids.push(solidSlopeTop(944, 468, 1112, 410, 26, { material: 'wood', extend: 6 }));
    solids.push(solidBox(1020, 450, 28, 72, { material: 'wood' }));

    // Solid cliff massif beneath left side + angled cliff face so nothing drops into a dead cavity
    solids.push(solidBox(44, 468, 780, 882, { material: 'concrete' }));
    solids.push(solidSlopeTop(824, 476, 956, 1260, 60, { material: 'concrete', extend: 14 }));

    // Upper Route: Precarious rock terrace + 3 boulders (boulder) + breakable timber wedge
    var shelfX1 = 1380;
    var shelfY1 = 556;
    var shelfX2 = 1920;
    var shelfY2 = 626;
    solids.push(solidSlopeTop(shelfX1, shelfY1, shelfX2, shelfY2, 46, { material: 'concrete', extend: 6 }));

    // Movable Group 2: 3 precarious boulders waiting on upper rock shelf
    var rockPos1 = onSlopePos(shelfX1, shelfY1, shelfX2, shelfY2, 0.24, 31);
    var rockPos2 = onSlopePos(shelfX1, shelfY1, shelfX2, shelfY2, 0.52, 35);
    var rockPos3 = onSlopePos(shelfX1, shelfY1, shelfX2, shelfY2, 0.77, 29);
    movables.push(makeMovable('boulder', rockPos1.x, rockPos1.y, 60, 60, 30, 6.2));
    movables.push(makeMovable('boulder', rockPos2.x, rockPos2.y, 68, 68, 34, 7.6));
    movables.push(makeMovable('boulder', rockPos3.x, rockPos3.y, 56, 56, 28, 5.4));

    // Fragile timber retaining wedge holding the 3 boulders until struck
    var wedgePos = onSlopePos(shelfX1, shelfY1, shelfX2, shelfY2, 0.89, 18);
    solids.push({
      x: wedgePos.x,
      y: wedgePos.y,
      w: 16,
      h: 34,
      angle: wedgePos.angle,
      material: 'wood',
      breakable: true,
      hp: 18
    });

    // Upper-Right Wooden Ore Chute (木质矿石滑槽) + flat crate deck + rock backwall
    solids.push(solidSlopeTop(2050, 688, 2410, 824, 26, { material: 'wood', extend: 8 }));
    solids.push(solidSlopeTop(2410, 824, 2690, 824, 26, { material: 'wood', extend: 8 }));
    solids.push(solidSlopeTop(2690, 824, 2900, 932, 26, { material: 'wood', extend: 8 }));
    // Right canyon wall redirects chute flow down-left toward Giant Ore Wheel #2
    solids.push(solidSlopeTop(2910, 1080, 3220, 790, 48, { material: 'concrete', extend: 14 }));

    // Movable Group 3: Wooden crates in quarry ore passage (4 stacked on chute deck + 2 on lower gallery)
    movables.push(makeMovable('crate', 2480, 824 - 26 - 1, 52, 52, 26, 1.8));
    movables.push(makeMovable('crate', 2536, 824 - 26 - 1, 52, 52, 26, 1.8));
    movables.push(makeMovable('crate', 2480, 824 - 79 - 1, 52, 52, 26, 1.8));
    movables.push(makeMovable('crate', 2536, 824 - 79 - 1, 52, 52, 26, 1.8));

    // Mid-Level Sloped Steel Minecart Track + Heavy Minecart + Breakable Chock + Wooden Barricade
    solids.push(solidSlopeTop(1010, 940, 1260, 940, 28, { material: 'metal', extend: 8 }));
    var railX1 = 1260;
    var railY1 = 940;
    var railX2 = 2140;
    var railY2 = 1185;
    solids.push(solidSlopeTop(railX1, railY1, railX2, railY2, 28, { material: 'metal', extend: 8 }));

    // Movable Group 1: Heavy Minecart on sloped steel rail
    var cartPos = onSlopePos(railX1, railY1, railX2, railY2, 0.14, 29);
    movables.push(makeMovable('minecart', cartPos.x, cartPos.y, 94, 56, 28, 9.0));

    // Breakable wooden wheel-chock right in front of minecart nose
    var chockPos = onSlopePos(railX1, railY1, railX2, railY2, 0.22, 19);
    solids.push({
      x: chockPos.x,
      y: chockPos.y,
      w: 20,
      h: 36,
      angle: chockPos.angle,
      material: 'wood',
      breakable: true,
      hp: 20
    });

    // Suspended miner observation gallery glass windows above minecart ramp (4 continuous breakable panes, hp: 22)
    solids.push(solidBox(1412, 782, 28, 20, { material: 'metal' }));
    buildGlassPanels(solids, 1440, 790, 1960, 910, 4, 16, 22);
    solids.push(solidBox(1960, 902, 28, 20, { material: 'metal' }));

    // Breakable wooden barricade at lower end of minecart ramp
    var barPos = onSlopePos(railX1, railY1, railX2, railY2, 0.90, 38);
    solids.push({
      x: barPos.x,
      y: barPos.y,
      w: 24,
      h: 74,
      angle: barPos.angle,
      material: 'wood',
      breakable: true,
      hp: 42
    });

    // Flat steel catch platform behind wooden barricade holding 2 explosive targets for runaway minecart
    solids.push(solidBox(2140, 1185, 132, 28, { material: 'metal' }));
    movables.push(makeMovable('barrel', 2178, 1185 - 22 - 1, 44, 44, 22, 2.4, { explosive: true }));
    movables.push(makeMovable('cylinder', 2232, 1185 - 32 - 1, 28, 64, 22, 2.0, { explosive: true }));

    // Lower-left quarry wooden gallery holding 2 extra wooden crates
    solids.push(solidSlopeTop(720, 1445, 960, 1445, 26, { material: 'wood', extend: 6 }));
    movables.push(makeMovable('crate', 810, 1445 - 26 - 1, 52, 52, 26, 1.8));
    movables.push(makeMovable('crate', 868, 1445 - 26 - 1, 52, 52, 26, 1.8));

    // 2 Slow Giant Rusted Ore Wheels (rotors, partially toothed sharp: true)
    rotors.push({
      x: 1280,
      y: 1470,
      len: 252,
      thickness: 22,
      speed: 1.05,
      blades: 4,
      sharp: true
    });
    rotors.push({
      x: 2460,
      y: 1380,
      len: 264,
      thickness: 22,
      speed: -1.15,
      blades: 6,
      sharp: true
    });

    // Mid-lower quarry rock outcrops guiding flow cleanly into the valley pit
    solids.push(solidSlopeTop(1580, 1520, 1860, 1595, 36, { material: 'concrete', extend: 6 }));
    solids.push(solidSlopeTop(2080, 1680, 2320, 1610, 36, { material: 'concrete', extend: 6 }));

    // Deep Valley Rubble Funnel (rider + vehicle + minecart convergence funnel)
    solids.push(solidSlopeTop(44, 1345, 840, 1740, 56, { material: 'concrete', extend: 14 }));
    solids.push(solidSlopeTop(840, 1740, 1420, 2074, 56, { material: 'concrete', extend: 14 }));
    solids.push(solidSlopeTop(2000, 2074, 2680, 1720, 56, { material: 'concrete', extend: 14 }));
    solids.push(solidSlopeTop(2680, 1720, 3344, 1280, 56, { material: 'concrete', extend: 14 }));
    solids.push(solidBox(1400, 2074, 620, 64, { material: 'concrete' }));

    // Breakable timber staging deck at deep valley funnel drop holding 2 explosive targets for chain blasts
    solids.push(solidBox(1630, 1966, 170, 18, { material: 'wood', breakable: true, hp: 22 }));
    movables.push(makeMovable('barrel', 1682, 1966 - 22 - 1, 44, 44, 22, 2.4, { explosive: true }));
    movables.push(makeMovable('cylinder', 1744, 1966 - 32 - 1, 28, 64, 22, 2.0, { explosive: true }));

    // Bottom jagged quarry spikes (sharp: true)
    var spireAngles = [-0.16, 0.12, -0.10, 0.18, -0.06, 0.14, -0.18, 0.10, -0.12];
    for (var sp = 0; sp < spireAngles.length; sp++) {
      solids.push({
        x: 1456 + sp * 62,
        y: 2048,
        w: 24,
        h: 54,
        angle: spireAngles[sp],
        material: 'concrete',
        sharp: true
      });
    }

    // Background quarry decors (non-colliding)
    decors.push(makeDecor('rock_ridge', 680, 1180, 960, 620, { color: '#57534e' }));
    decors.push(makeDecor('rock_ridge', 2560, 1120, 1100, 740, { color: '#44403c' }));
    decors.push(makeDecor('silo', 1140, 740, 140, 380, { color: '#78716c' }));
    decors.push(makeDecor('rail_track', 1700, 1062, 910, 18, { angle: 0.271, color: '#a8a29e' }));
    for (var rp = 0; rp < 6; rp++) {
      var rpx = 1320 + rp * 155;
      var rpy = 1045 + rp * 42;
      decors.push(makeDecor('rail_post', rpx, rpy, 22, 180, { color: '#78350f' }));
    }
    decors.push(makeDecor('sign', 880, 418, 56, 44, { color: '#f59e0b', label: '前方跳台' }));
    decors.push(makeDecor('sign', 1480, 515, 58, 44, { color: '#ef4444', label: '落石危险' }));
    decors.push(makeDecor('sign', 1220, 892, 58, 44, { color: '#f59e0b', label: '矿车斜道' }));
    decors.push(makeDecor('sign', 1710, 1986, 76, 44, { color: '#ef4444', label: '深谷尖岩' }));
    decors.push(makeDecor('lamp', 1120, 882, 18, 110, { color: '#d97706' }));
    decors.push(makeDecor('lamp', 2020, 1112, 18, 110, { color: '#d97706' }));

    return {
      id: 'quarry',
      name: '废弃采石深谷',
      subtitle: '波浪碎石坡 · 失控矿车 · 危石巨轮深谷',
      theme: 'quarry',
      start: { x: 200, y: 315 },
      bounds: { width: W, height: H },
      solids: solids,
      rotors: rotors,
      movables: movables,
      decors: decors
    };
  }

  // =========================================================================
  // MAP 3: freight — 高架立体货场 (3400 x 2200)
  // =========================================================================
  function createFreightMap() {
    var W = 3400;
    var H = 2200;
    var solids = [];
    var rotors = [];
    var movables = [];
    var decors = [];

    // Outer warehouse & viaduct enclosure
    solids.push(solidBox(0, 0, 44, H, { material: 'concrete' }));
    solids.push(solidBox(W - 56, 0, 56, H, { material: 'concrete' }));
    solids.push(solidBox(0, H - 64, W, 64, { material: 'concrete' }));
    solids.push(solidBox(0, 0, W, 32, { material: 'metal' }));

    // Upper-right steel warehouse roof deflector
    solids.push(solidSlopeTop(3020, 220, 3344, 560, 42, { material: 'metal', extend: 14 }));

    // Elevated concrete viaduct approach runway (top y = 460) + gentle launch ramp
    solids.push(solidBox(44, 460, 796, 54, { material: 'concrete' }));
    solids.push(solidSlopeTop(840, 460, 982, 426, 48, { material: 'concrete', extend: 8 }));
    // Left viaduct concrete abutment
    solids.push(solidBox(44, 514, 516, 880, { material: 'concrete' }));

    // Warehouse upper roof frame + DOUBLE-LAYER breakable glass skylight
    solids.push(solidBox(1150, 312, 92, 32, { material: 'metal' }));
    buildGlassPanels(solids, 1242, 324, 2162, 384, 4, 16, 18);
    buildGlassPanels(solids, 1262, 392, 2162, 452, 4, 16, 20);
    solids.push(solidBox(2162, 376, 300, 32, { material: 'metal' }));

    // 2nd-Floor Steel Mezzanine inside warehouse (catches high-route skylight crashes)
    solids.push(solidBox(1420, 740, 840, 32, { material: 'metal' }));

    // Movable Group 1: 4 stacked cargo crates on 2nd-floor mezzanine
    movables.push(makeMovable('crate', 1756, 740 - 26 - 1, 52, 52, 26, 1.8));
    movables.push(makeMovable('crate', 1812, 740 - 26 - 1, 52, 52, 26, 1.8));
    movables.push(makeMovable('crate', 1756, 740 - 79 - 1, 52, 52, 26, 1.8));
    movables.push(makeMovable('crate', 1812, 740 - 79 - 1, 52, 52, 26, 1.8));

    // Breakable glass office/warehouse partitions on 2nd floor
    solids.push(solidBox(2034, 580, 16, 160, { material: 'glass', breakable: true, hp: 20 }));
    solids.push(solidBox(2224, 580, 16, 160, { material: 'glass', breakable: true, hp: 20 }));

    // Mid-Level Steel Loading Ramp (medium-speed viaduct drops land right here!)
    solids.push(solidSlopeTop(900, 992, 1260, 1020, 28, { material: 'metal', extend: 8 }));
    var rampX1 = 1260;
    var rampY1 = 1020;
    var rampX2 = 2360;
    var rampY2 = 1276;
    solids.push(solidSlopeTop(rampX1, rampY1, rampX2, rampY2, 28, { material: 'metal', extend: 8 }));

    // Flat loading bay platform at foot of mid-level ramp
    solids.push(solidBox(2360, 1276, 240, 32, { material: 'metal' }));

    // Movable Group 2: Brake-less freight flatbed trolley parked on mid-level ramp
    var trolleyPos = onSlopePos(rampX1, rampY1, rampX2, rampY2, 0.14, 22);
    movables.push(makeMovable('trolley', trolleyPos.x, trolleyPos.y, 88, 42, 21, 4.6));

    // Flimsy wooden wheel-chock holding trolley until impacted by vehicle/crates
    var tChockPos = onSlopePos(rampX1, rampY1, rampX2, rampY2, 0.21, 17);
    solids.push({
      x: tChockPos.x,
      y: tChockPos.y,
      w: 18,
      h: 32,
      angle: tChockPos.angle,
      material: 'wood',
      breakable: true,
      hp: 16
    });

    // Mid-level breakable glass baffles along loading ramp for high-speed chain-shatter flow
    var midGlass1 = onSlopePos(rampX1, rampY1, rampX2, rampY2, 0.52, 76);
    var midGlass2 = onSlopePos(rampX1, rampY1, rampX2, rampY2, 0.78, 76);
    solids.push({
      x: midGlass1.x,
      y: midGlass1.y,
      w: 16,
      h: 150,
      angle: midGlass1.angle,
      material: 'glass',
      breakable: true,
      hp: 18
    });
    solids.push({
      x: midGlass2.x,
      y: midGlass2.y,
      w: 16,
      h: 150,
      angle: midGlass2.angle,
      material: 'glass',
      breakable: true,
      hp: 20
    });

    // Movable Group 3: 3 Red High-Pressure Gas Cylinders (explosive: true) at ramp foot
    // Runaway trolley slams straight into them for a chain-reaction blast!
    var cylY = 1276 - 32 - 1;
    movables.push(makeMovable('cylinder', 2402, cylY, 28, 64, 22, 2.0, { explosive: true }));
    movables.push(makeMovable('cylinder', 2450, cylY, 28, 64, 22, 2.0, { explosive: true }));
    movables.push(makeMovable('cylinder', 2498, cylY, 28, 64, 22, 2.0, { explosive: true }));

    // Breakable glass partition right behind the gas cylinders
    solids.push(solidBox(2568, 1106, 16, 170, { material: 'glass', breakable: true, hp: 20 }));

    // Right-side warehouse steel inspection catwalk + dense breakable glass dividers
    solids.push(solidBox(2680, 1040, 440, 26, { material: 'metal' }));
    solids.push(solidBox(2756, 890, 16, 150, { material: 'glass', breakable: true, hp: 19 }));
    solids.push(solidBox(2900, 890, 16, 150, { material: 'glass', breakable: true, hp: 19 }));
    solids.push(solidBox(3044, 890, 16, 150, { material: 'glass', breakable: true, hp: 20 }));

    // 2 High-Speed Industrial Exhaust Fans (rotors)
    rotors.push({
      x: 2780,
      y: 650,
      len: 212,
      thickness: 18,
      speed: -3.9,
      blades: 4,
      sharp: true
    });
    rotors.push({
      x: 1680,
      y: 1560,
      len: 220,
      thickness: 18,
      speed: 4.1,
      blades: 4,
      sharp: false
    });

    // Elastic unloading bumper pads (bounce: 0.9)
    solids.push(solidBox(3298, 1040, 42, 260, { material: 'metal', bounce: 0.9 }));
    solids.push(solidSlopeTop(660, 1460, 880, 1548, 30, { material: 'metal', bounce: 0.9, extend: 4 }));
    solids.push(solidSlopeTop(2720, 1595, 2940, 1500, 30, { material: 'metal', bounce: 0.9, extend: 4 }));

    // Lower interior steel beams (pinball deflectors into scrap pit)
    solids.push(solidBeam(1080, 1490, 1280, 1545, 24, { material: 'metal' }));
    solids.push(solidBeam(2120, 1555, 2320, 1495, 24, { material: 'metal' }));

    // Bottom Scrap-Iron Loading Pit Funnel (底层装卸废铁坑)
    solids.push(solidSlopeTop(44, 1390, 1420, 2074, 54, { material: 'concrete', extend: 14 }));
    solids.push(solidSlopeTop(2000, 2074, 3344, 1440, 54, { material: 'concrete', extend: 14 }));
    solids.push(solidBox(1400, 2074, 620, 64, { material: 'concrete' }));

    // Jagged scrap-iron teeth anchored along pit floor (sharp: true)
    var scrapAngles = [-0.22, 0.16, -0.12, 0.24, -0.08, 0.20, -0.18, 0.14, -0.20];
    for (var sc = 0; sc < scrapAngles.length; sc++) {
      solids.push({
        x: 1456 + sc * 62,
        y: 2048,
        w: 14,
        h: 56,
        angle: scrapAngles[sc],
        material: 'metal',
        sharp: true
      });
    }

    // Background freight yard & industrial warehouse decors (non-colliding)
    decors.push(makeDecor('truss', 2200, 210, 1880, 56, { color: '#334155' }));
    decors.push(makeDecor('gantry', 1940, 540, 1400, 28, { color: '#475569' }));
    decors.push(makeDecor('pillar', 740, 960, 56, 890, { color: '#475569' }));
    decors.push(makeDecor('pillar', 1450, 1410, 44, 1320, { color: '#334155' }));
    decors.push(makeDecor('pillar', 2350, 1410, 44, 1320, { color: '#334155' }));
    decors.push(makeDecor('container', 1240, 1780, 320, 140, { color: '#1d4ed8' }));
    decors.push(makeDecor('container', 2680, 1760, 320, 140, { color: '#b91c1c' }));
    decors.push(makeDecor('sign', 810, 412, 62, 44, { color: '#facc15', label: '引桥限速' }));
    decors.push(makeDecor('sign', 1700, 692, 62, 44, { color: '#38bdf8', label: '二层货架' }));
    decors.push(makeDecor('sign', 2448, 1175, 68, 44, { color: '#ef4444', label: '高压易燃' }));
    decors.push(makeDecor('sign', 1710, 1986, 76, 44, { color: '#ef4444', label: '废铁装卸坑' }));
    decors.push(makeDecor('lamp', 340, 376, 20, 168, { color: '#94a3b8' }));
    decors.push(makeDecor('lamp', 700, 376, 20, 168, { color: '#94a3b8' }));
    decors.push(makeDecor('lamp', 1620, 520, 64, 18, { color: '#fef08a' }));
    decors.push(makeDecor('lamp', 2100, 520, 64, 18, { color: '#fef08a' }));
    decors.push(makeDecor('hazard', 2390, 1280, 190, 14, { color: '#facc15' }));
    for (var fx = 1320; fx <= 3000; fx += 280) {
      decors.push(makeDecor('window', fx, 1420, 120, 160, { color: '#1e293b' }));
    }

    return {
      id: 'freight',
      name: '高架立体货场',
      subtitle: '高架引桥 · 双层玻璃天窗 · 失控平板车引爆气罐',
      theme: 'freight',
      start: { x: 210, y: 395 },
      bounds: { width: W, height: H },
      solids: solids,
      rotors: rotors,
      movables: movables,
      decors: decors
    };
  }

  // =========================================================================
  // MAP 4: trampoline — 弹射测试场 (3400 x 2200)
  // =========================================================================
  function createTrampolineMap() {
    var W = 3400;
    var H = 2200;
    var solids = [];
    var rotors = [];
    var movables = [];
    var decors = [];

    // Outer boundary enclosure (all 4 sides)
    solids.push(solidBox(0, 0, 44, H, { material: 'concrete' }));
    solids.push(solidBox(W - 56, 0, 56, H, { material: 'concrete' }));
    solids.push(solidBox(0, H - 64, W, 64, { material: 'concrete' }));
    solids.push(solidBox(0, 0, W, 32, { material: 'metal' }));

    // Upper-right deflector wall sealed to ceiling (prevents dead-zone flyouts)
    solids.push(solidSlopeTop(2980, 32, 3344, 480, 48, { material: 'metal', extend: 16 }));
    solids.push(solidBox(3224, 480, 120, 960, { material: 'concrete' }));

    // Left elevated test runway (top y = 430, start.y = 365) + supporting tower core
    solids.push(solidBox(44, 430, 886, 58, { material: 'concrete' }));
    solids.push(solidBox(44, 488, 636, 952, { material: 'concrete' }));
    solids.push(solidSlopeTop(680, 488, 820, 1440, 46, { material: 'concrete', extend: 12 }));

    // Slight test bump / suspension ridge on left runway
    solids.push(solidSlopeTop(580, 430, 640, 412, 22, { material: 'concrete', extend: 4 }));
    solids.push(solidSlopeTop(640, 412, 700, 430, 22, { material: 'concrete', extend: 4 }));

    // 1 low breakable wooden guardrail at runway exit
    solids.push(solidBox(904, 376, 18, 54, {
      material: 'wood',
      breakable: true,
      hp: 20
    }));

    // Trampoline #1 (angled +16.7 deg): catches runway dives and launches up-right into glass curtain
    solids.push(solidSlopeTop(990, 900, 1340, 1005, 30, {
      material: 'trampoline',
      bounce: 0.96,
      extend: 4
    }));
    solids.push(solidSlopeTop(1008, 932, 1322, 1026, 20, { material: 'metal', extend: 0 }));

    // Mid-Upper Glass Curtain Wall (9 breakable glass panes total: 5 upper hp:20 + 4 mid-upper hp:23)
    solids.push(solidBox(1466, 328, 34, 24, { material: 'metal' }));
    buildGlassPanels(solids, 1500, 340, 2150, 455, 5, 16, 20);
    solids.push(solidBox(2150, 444, 34, 24, { material: 'metal' }));

    solids.push(solidBox(1660, 502, 32, 22, { material: 'metal' }));
    buildGlassPanels(solids, 1680, 520, 1840, 980, 4, 16, 23);
    solids.push(solidBox(1826, 976, 34, 22, { material: 'metal' }));

    // Suspended steel beams (2 pallet_swing pendulums past the glass curtain)
    movables.push(makeMovable('pallet_swing', 2140, 575, 120, 36, 34, 9.0, {
      anchorX: 2140,
      anchorY: 200
    }));
    movables.push(makeMovable('pallet_swing', 2460, 620, 116, 36, 32, 8.6, {
      anchorX: 2460,
      anchorY: 220
    }));

    // 2 Industrial exhaust fan rotors (upper-right & lower-mid vortex)
    rotors.push({
      x: 2910,
      y: 670,
      len: 186,
      thickness: 18,
      speed: -3.4,
      blades: 4,
      sharp: false
    });
    rotors.push({
      x: 1360,
      y: 1370,
      len: 188,
      thickness: 16,
      speed: 3.1,
      blades: 4,
      sharp: false
    });

    // Trampoline #2 (angled -29 deg on right side): lateral secondary rebound straight into barrel platform
    solids.push(solidSlopeTop(2820, 1130, 3120, 960, 30, {
      material: 'trampoline',
      bounce: 0.96,
      extend: 4
    }));
    solids.push(solidSlopeTop(2836, 1158, 3108, 1004, 20, { material: 'metal', extend: 0 }));

    // Horizontal Explosive Barrel Platform (top y = 1180, 3 red explosive barrels resting cleanly)
    var barrelDeckTop = 1180;
    var barrelR = 22;
    var barrelY = barrelDeckTop - barrelR - 0.5;
    solids.push(solidBox(2120, barrelDeckTop, 320, 34, { material: 'metal' }));
    movables.push(makeMovable('barrel', 2190, barrelY, 44, 44, barrelR, 2.4, { explosive: true, angle: 0 }));
    movables.push(makeMovable('barrel', 2265, barrelY, 44, 44, barrelR, 2.4, { explosive: true, angle: 0 }));
    movables.push(makeMovable('barrel', 2340, barrelY, 44, 44, barrelR, 2.4, { explosive: true, angle: 0 }));

    // Trampoline #3 (angled +16 deg mid-center): rebounds glass-curtain drops toward barrel deck & right fan
    solids.push(solidSlopeTop(1640, 1285, 1960, 1380, 30, {
      material: 'trampoline',
      bounce: 0.96,
      extend: 4
    }));
    solids.push(solidSlopeTop(1656, 1316, 1944, 1402, 18, { material: 'metal', extend: 0 }));

    // Trampoline #4 (angled +25 deg lower-left): kicks left-side tumbles back across center
    solids.push(solidSlopeTop(870, 1525, 1170, 1665, 30, {
      material: 'trampoline',
      bounce: 0.96,
      extend: 4
    }));
    solids.push(solidSlopeTop(886, 1556, 1154, 1682, 18, { material: 'metal', extend: 0 }));

    // Trampoline #5 (angled -22 deg lower-right): bounces barrel-blast launches back up-left
    solids.push(solidSlopeTop(2450, 1645, 2760, 1515, 30, {
      material: 'trampoline',
      bounce: 0.96,
      extend: 4
    }));
    solids.push(solidSlopeTop(2466, 1674, 2746, 1556, 18, { material: 'metal', extend: 0 }));

    // Trampoline #6 (steep -55 deg lower-right wall bumper): prevents right-corner stall
    solids.push(solidSlopeTop(3030, 1440, 3190, 1210, 28, {
      material: 'trampoline',
      bounce: 0.96,
      extend: 4
    }));

    // Bottom symmetric V-shaped convergence pit (flat buffer margins on both sides, NO horizontal trampoline)
    solids.push(solidSlopeTop(44, 1440, 1380, 2074, 54, { material: 'concrete', extend: 14 }));
    solids.push(solidSlopeTop(2020, 2074, 3344, 1440, 54, { material: 'concrete', extend: 14 }));
    solids.push(solidBox(1360, 2074, 680, 62, { material: 'concrete' }));

    // 7 sharp spikes in center of pit floor (leaving flat landing buffer at x=1380..1500 & 1900..2020)
    var spikeAngles = [-0.08, 0.06, -0.05, 0.0, 0.05, -0.06, 0.08];
    for (var ts = 0; ts < spikeAngles.length; ts++) {
      solids.push({
        x: 1520 + ts * 60,
        y: 2048,
        w: 12,
        h: 54,
        angle: spikeAngles[ts],
        material: 'metal',
        sharp: true
      });
    }

    // Background industrial test-lab decors (non-colliding)
    decors.push(makeDecor('truss', 1760, 180, 2240, 54, { color: '#334155' }));
    decors.push(makeDecor('pillar', 1020, 1380, 44, 1180, { color: '#475569' }));
    decors.push(makeDecor('pillar', 2280, 1480, 44, 1120, { color: '#475569' }));
    decors.push(makeDecor('scaffold', 1200, 1680, 360, 320, { color: '#64748b' }));
    decors.push(makeDecor('scaffold', 2560, 1660, 360, 320, { color: '#64748b' }));
    decors.push(makeDecor('sign', 555, 382, 56, 44, { color: '#facc15', label: '弹射助跑' }));
    decors.push(makeDecor('sign', 874, 382, 58, 44, { color: '#ef4444', label: '高压蹦床' }));
    decors.push(makeDecor('sign', 2265, 1112, 66, 44, { color: '#ef4444', label: '油桶爆破区' }));
    decors.push(makeDecor('sign', 1700, 1986, 74, 44, { color: '#ef4444', label: '尖刺收拢坑' }));
    decors.push(makeDecor('lamp', 310, 348, 20, 160, { color: '#94a3b8' }));
    decors.push(makeDecor('lamp', 770, 348, 20, 160, { color: '#94a3b8' }));
    decors.push(makeDecor('hazard', 884, 434, 92, 14, { color: '#facc15' }));
    decors.push(makeDecor('hazard', 2280, 1186, 260, 14, { color: '#facc15' }));
    for (var tw = 560; tw <= 1210; tw += 130) {
      decors.push(makeDecor('window', 190, tw, 76, 84, { color: '#475569' }));
      decors.push(makeDecor('window', 360, tw, 76, 84, { color: '#475569' }));
      decors.push(makeDecor('window', 530, tw, 76, 84, { color: '#475569' }));
    }

    return {
      id: 'trampoline',
      name: '弹射测试场',
      subtitle: '倾角工业蹦床 · 中上层玻璃幕墙 · 悬吊钢梁油桶坑',
      theme: 'trampoline',
      start: { x: 210, y: 365 },
      bounds: { width: W, height: H },
      solids: solids,
      rotors: rotors,
      movables: movables,
      decors: decors
    };
  }

  // =========================================================================
  // MAP 5: boulder — 巨石碾压峡谷 (3400 x 2200)
  // =========================================================================
  function createBoulderMap() {
    var W = 3400;
    var H = 2200;
    var solids = [];
    var rotors = [];
    var movables = [];
    var decors = [];

    // Outer canyon boundary enclosure (all 4 sides)
    solids.push(solidBox(0, 0, 44, H, { material: 'concrete' }));
    solids.push(solidBox(W - 56, 0, 56, H, { material: 'concrete' }));
    solids.push(solidBox(0, H - 64, W, 64, { material: 'concrete' }));
    solids.push(solidBox(0, 0, W, 32, { material: 'concrete' }));

    // Upper-right rock ceiling deflector
    solids.push(solidSlopeTop(3080, 32, 3344, 340, 48, { material: 'concrete', extend: 14 }));

    // Left start pad (top y = 390, start.y = 325) + undulating gravel launch slope
    solids.push(solidSlopeTop(44, 390, 340, 390, 56, { material: 'concrete', extend: 6 }));
    solids.push(solidSlopeTop(340, 390, 490, 422, 56, { material: 'concrete', extend: 8 }));
    solids.push(solidSlopeTop(490, 422, 650, 400, 56, { material: 'concrete', extend: 8 }));
    solids.push(solidSlopeTop(650, 400, 820, 452, 54, { material: 'concrete', extend: 8 }));
    solids.push(solidSlopeTop(820, 452, 975, 408, 34, { material: 'concrete', extend: 8 }));

    // Solid left cliff massif + sloped rock face
    solids.push(solidBox(44, 446, 676, 914, { material: 'concrete' }));
    solids.push(solidSlopeTop(720, 452, 850, 1360, 54, { material: 'concrete', extend: 12 }));

    // -----------------------------------------------------------------------
    // BOULDER 1 (r: 82, mass: 19) — Mid-upper horizontal launch pad + chasing slope
    // -----------------------------------------------------------------------
    var pad1Top = 620;
    var r1 = 82;
    solids.push(solidBox(1120, pad1Top, 210, 42, { material: 'concrete' }));
    movables.push(makeMovable('boulder', 1310, pad1Top - r1 - 0.5, r1 * 2, r1 * 2, r1, 19));

    // Long chasing slope down-right from Pad #1 (extend: 0 so corner stays strictly below pad1Top)
    solids.push(solidSlopeTop(1330, 622, 2050, 838, 40, { material: 'concrete', extend: 0 }));

    // Breakable wooden retaining gate #1 in front of Boulder 1 (10px clear of boulder edge 1392)
    solids.push(solidBox(1402, 546, 18, 100, {
      material: 'wood',
      breakable: true,
      hp: 20
    }));

    // Flat explosive catch ledge at exit of Slope #1 (top y = 838, 1 red barrel)
    var ledge1Top = 838;
    var bBarrelR = 22;
    solids.push(solidBox(2050, ledge1Top, 120, 40, { material: 'concrete' }));
    movables.push(makeMovable('barrel', 2116, ledge1Top - bBarrelR - 0.5, 44, 44, bBarrelR, 2.4, {
      explosive: true,
      angle: 0
    }));

    // 4-Pane Glass Observation Gallery above Slope #1 (hp: 22)
    solids.push(solidBox(1522, 344, 28, 22, { material: 'metal' }));
    buildGlassPanels(solids, 1550, 354, 2110, 464, 4, 16, 22);
    solids.push(solidBox(2110, 454, 28, 22, { material: 'metal' }));

    // -----------------------------------------------------------------------
    // BOULDER 2 (r: 92, mass: 24 — LARGEST) — Upper-right high pad + head-on switchback slope
    // -----------------------------------------------------------------------
    var pad2Top = 680;
    var r2 = 92;
    solids.push(solidBox(2940, pad2Top, 280, 44, { material: 'concrete' }));
    movables.push(makeMovable('boulder', 2964, pad2Top - r2 - 0.5, r2 * 2, r2 * 2, r2, 24));

    // Grand counter-direction switchback slope (down-left into head-on clash corridor)
    solids.push(solidSlopeTop(2940, 682, 2460, 1110, 42, { material: 'concrete', extend: 0 }));
    solids.push(solidSlopeTop(2460, 1110, 1620, 1345, 42, { material: 'concrete', extend: 8 }));

    // Breakable wooden retaining gate #2 in front (left) of Boulder 2 (10px clear of boulder edge 2872)
    solids.push(solidBox(2844, 650, 18, 110, {
      material: 'wood',
      breakable: true,
      hp: 20
    }));

    // -----------------------------------------------------------------------
    // BOULDER 3 (r: 78, mass: 17) — Mid-lower horizontal platform -> deep valley funnel
    // -----------------------------------------------------------------------
    var pad3Top = 1460;
    var r3 = 78;
    solids.push(solidBox(920, pad3Top, 240, 40, { material: 'concrete' }));
    movables.push(makeMovable('boulder', 1138, pad3Top - r3 - 0.5, r3 * 2, r3 * 2, r3, 17));

    // Chute down-right into the deep valley funnel
    solids.push(solidSlopeTop(1160, 1462, 1480, 1640, 38, { material: 'concrete', extend: 0 }));

    // Breakable wooden retaining gate #3 in front (right) of Boulder 3 (10px clear of boulder edge 1216)
    solids.push(solidBox(1226, 1406, 18, 96, {
      material: 'wood',
      breakable: true,
      hp: 20
    }));

    // 1 Giant Toothed Quarry Gear Rotor on lower-right canyon flank
    rotors.push({
      x: 2440,
      y: 1520,
      len: 256,
      thickness: 24,
      speed: -1.15,
      blades: 6,
      sharp: true
    });

    // Deep Valley Jagged-Rock Convergence Funnel
    solids.push(solidSlopeTop(44, 1360, 900, 1745, 56, { material: 'concrete', extend: 14 }));
    solids.push(solidSlopeTop(900, 1745, 1420, 2074, 56, { material: 'concrete', extend: 14 }));
    solids.push(solidSlopeTop(2000, 2074, 2820, 1740, 56, { material: 'concrete', extend: 14 }));
    solids.push(solidSlopeTop(2820, 1740, 3344, 1320, 56, { material: 'concrete', extend: 14 }));
    solids.push(solidBox(1400, 2074, 620, 64, { material: 'concrete' }));

    // Breakable horizontal timber blast deck in deep valley holding 2 red explosive barrels
    var pitDeckTop = 1954;
    solids.push(solidBox(1610, pitDeckTop, 220, 18, {
      material: 'wood',
      breakable: true,
      hp: 22
    }));
    movables.push(makeMovable('barrel', 1676, pitDeckTop - bBarrelR - 0.5, 44, 44, bBarrelR, 2.4, {
      explosive: true,
      angle: 0
    }));
    movables.push(makeMovable('barrel', 1764, pitDeckTop - bBarrelR - 0.5, 44, 44, bBarrelR, 2.4, {
      explosive: true,
      angle: 0
    }));

    // Bottom jagged canyon rock spires (sharp: true)
    var rockSpireAngles = [-0.16, 0.12, -0.10, 0.16, -0.08, 0.14, -0.14, 0.10];
    for (var rs = 0; rs < rockSpireAngles.length; rs++) {
      solids.push({
        x: 1480 + rs * 64,
        y: 2048,
        w: 24,
        h: 54,
        angle: rockSpireAngles[rs],
        material: 'concrete',
        sharp: true
      });
    }

    // Background canyon & mining decors (non-colliding)
    decors.push(makeDecor('rock_ridge', 660, 1180, 940, 620, { color: '#57534e' }));
    decors.push(makeDecor('rock_ridge', 2580, 1140, 1080, 720, { color: '#44403c' }));
    decors.push(makeDecor('silo', 1060, 820, 130, 360, { color: '#78716c' }));
    decors.push(makeDecor('gantry', 1830, 320, 740, 26, { color: '#475569' }));
    decors.push(makeDecor('pillar', 1536, 510, 28, 320, { color: '#57534e' }));
    decors.push(makeDecor('pillar', 2124, 620, 28, 320, { color: '#57534e' }));
    decors.push(makeDecor('sign', 860, 382, 58, 44, { color: '#f59e0b', label: '碎石起跳' }));
    decors.push(makeDecor('sign', 1200, 572, 62, 44, { color: '#ef4444', label: '落石追击' }));
    decors.push(makeDecor('sign', 3060, 632, 66, 44, { color: '#ef4444', label: '巨石对冲' }));
    decors.push(makeDecor('sign', 1005, 1412, 62, 44, { color: '#f59e0b', label: '深谷发石' }));
    decors.push(makeDecor('sign', 1710, 1906, 74, 44, { color: '#ef4444', label: '尖岩深谷' }));
    decors.push(makeDecor('lamp', 1150, 560, 18, 110, { color: '#d97706' }));
    decors.push(makeDecor('lamp', 3110, 620, 18, 110, { color: '#d97706' }));

    return {
      id: 'boulder',
      name: '巨石碾压峡谷',
      subtitle: '三阶巨石阵 · 对冲折返斜道 · 巨型齿轮尖岩深谷',
      theme: 'boulder',
      start: { x: 200, y: 325 },
      bounds: { width: W, height: H },
      solids: solids,
      rotors: rotors,
      movables: movables,
      decors: decors
    };
  }

  var MAPS = [
    createRooftopMap(),
    createQuarryMap(),
    createFreightMap(),
    createTrampolineMap(),
    createBoulderMap()
  ];

  var MAP_BY_ID = {};
  for (var i = 0; i < MAPS.length; i++) {
    MAP_BY_ID[MAPS[i].id] = MAPS[i];
  }

  var TCMaps = {
    list: function () {
      return deepClone(MAPS);
    },
    getMap: function (id) {
      var found = MAP_BY_ID[id] || MAPS[0];
      return deepClone(found);
    }
  };

  global.TCMaps = TCMaps;
})(typeof window !== 'undefined' ? window : globalThis);
