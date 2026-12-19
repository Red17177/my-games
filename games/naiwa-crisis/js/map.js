/* ==========================================================================
   《奶蛙危机》零食广场地图、可爱掩体与防卡怪流场寻路引擎 (js/map.js)
   - 2000×1440 多巷道零食广场（40px 网格 = 50×36）
   - 4 个边缘出怪口 + 中央野餐广场 + 多条宽敞绕桩走廊
   - 高辨识度可爱掩体：巨型红/蓝可乐罐、草莓/原味牛奶盒、夹心饼干矮墙
   - 动态刷新：场内摇晃可引爆红可乐罐（上限 8 罐）+ 零食弹药/回血补给箱
   - 防卡怪核心：轻量 BFS 距离流场 updateFlowField(px, py)（每 0.25s 刷新）
     + 平滑碰撞推挤 resolveCircleObstacleCollision(entity)
   - 全局挂载于 window.CrisisMap，严禁 ES Module
   ========================================================================== */

(function (global) {
  'use strict';

  var CFG = global.CrisisConfig || {};
  var WORLD = CFG.WORLD || {
    width: 2800,
    height: 2000,
    tileSize: 40,
    cols: 70,
    rows: 50,
    borderThickness: 40
  };

  var W = WORLD.width;
  var H = WORLD.height;
  var TILE = WORLD.tileSize;
  var COLS = WORLD.cols;
  var ROWS = WORLD.rows;
  var TOTAL_CELLS = COLS * ROWS;
  var BORDER = WORLD.borderThickness;

  var INF_DIST = 32000;

  // 静态网格：0 可走，1 静态不可通行
  var staticGrid = new Uint8Array(TOTAL_CELLS);
  // 与最近静态障碍的曼哈顿格距（用于大体型 Boss 顺滑避墙防刮角）
  var clearanceGrid = new Uint8Array(TOTAL_CELLS);
  // 动态路障代价（焦糖布丁墙等加高代价，促使小怪优先绕行、封死时自动啃墙）
  var dynamicCostGrid = new Uint8Array(TOTAL_CELLS);

  // 流场距离场与单位方向向量
  var distField = new Int32Array(TOTAL_CELLS);
  var dirX = new Float32Array(TOTAL_CELLS);
  var dirY = new Float32Array(TOTAL_CELLS);

  // 复用 BFS 队列避免 GC
  var bfsQueue = new Int32Array(TOTAL_CELLS * 2);

  // 地图实体集合
  var obstacles = [];     // 静态掩体（含5大区域建筑掩体与荧光奶泥河段）
  var bridges = [];       // 东南荧光奶泥河双钢桥（宽阔可通行）
  var spawnGates = [];    // 4 个主要边缘出怪口
  var barrels = [];       // 场上所有可引爆红可乐罐（场内刷新 + 玩家放置）
  var puddingWalls = [];  // 玩家放置的焦糖布丁路障
  var pickups = [];       // 场上弹药箱 / 回血箱 / 经验核 / 武器箱

  var nextEntityId = 1;
  var flowTimer = 0;
  var lastFlowCol = -1;
  var lastFlowRow = -1;
  var barrelSpawnTimer = 0;
  var supplySpawnTimer = 0;

  // 4 方向与 8 方向偏移表
  var DIRS8_X = [1, -1, 0, 0, 1, -1, 1, -1];
  var DIRS8_Y = [0, 0, 1, -1, 1, 1, -1, -1];
  var DIRS8_COST = [10, 10, 10, 10, 14, 14, 14, 14];

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function worldToCol(x) {
    return clamp(Math.floor(x / TILE), 0, COLS - 1);
  }

  function worldToRow(y) {
    return clamp(Math.floor(y / TILE), 0, ROWS - 1);
  }

  function cellIndex(c, r) {
    return r * COLS + c;
  }

  function circleIntersectsRect(cx, cy, r, rx, ry, rw, rh) {
    var nearestX = clamp(cx, rx, rx + rw);
    var nearestY = clamp(cy, ry, ry + rh);
    var dx = cx - nearestX;
    var dy = cy - nearestY;
    return dx * dx + dy * dy < r * r;
  }

  function pointInRect(px, py, rx, ry, rw, rh) {
    return px >= rx && px <= rx + rw && py >= ry && py <= ry + rh;
  }

  /* ========================================================================
     1. 零食广场静态布局构建（宽敞绕桩走廊，绝不卡巨型 Boss）
     ======================================================================== */

  function buildStaticPlaza() {
    obstacles = [];

    // 4 个边缘出怪口（北、南、西、东），宽度充裕
    var midX = W * 0.5;
    var midY = H * 0.5;
    spawnGates = [
      { id: 'north', x: midX, y: 68, dirX: 0, dirY: 1, label: '北入口', gateW: 240, gateH: 40 },
      { id: 'south', x: midX, y: H - 68, dirX: 0, dirY: -1, label: '南入口', gateW: 240, gateH: 40 },
      { id: 'west', x: 68, y: midY, dirX: 1, dirY: 0, label: '西入口', gateW: 40, gateH: 240 },
      { id: 'east', x: W - 68, y: midY, dirX: -1, dirY: 0, label: '东入口', gateW: 40, gateH: 240 }
    ];

    // === 区域 1：中央奶品广场 (1040..1760, 720..1280) ===
    obstacles.push(
      { id: 'obs_c1', kind: 'cola_can', variant: 'red', shape: 'circle', x: 1040, y: 740, r: 44 },
      { id: 'obs_c2', kind: 'cola_can', variant: 'blue', shape: 'circle', x: 1760, y: 740, r: 44 },
      { id: 'obs_c3', kind: 'cola_can', variant: 'blue', shape: 'circle', x: 1040, y: 1260, r: 44 },
      { id: 'obs_c4', kind: 'cola_can', variant: 'red', shape: 'circle', x: 1760, y: 1260, r: 44 }
    );

    // 主干道衔接矮墙与绕桩罐（保证全部走廊 >= 160px）
    obstacles.push(
      { id: 'obs_b1', kind: 'biscuit_wall', variant: 'choco', shape: 'rect', x: 1080, y: 320, w: 160, h: 40 },
      { id: 'obs_b2', kind: 'biscuit_wall', variant: 'cream', shape: 'rect', x: 1560, y: 320, w: 160, h: 40 },
      { id: 'obs_b3', kind: 'biscuit_wall', variant: 'cream', shape: 'rect', x: 1080, y: 1640, w: 160, h: 40 },
      { id: 'obs_b4', kind: 'biscuit_wall', variant: 'choco', shape: 'rect', x: 1560, y: 1640, w: 160, h: 40 },
      { id: 'obs_c5', kind: 'cola_can', variant: 'red', shape: 'circle', x: 560, y: 1000, r: 42 },
      { id: 'obs_c6', kind: 'cola_can', variant: 'blue', shape: 'circle', x: 2240, y: 1000, r: 42 }
    );

    // === 区域 2：西北废弃奶制品厂 & 实验室 (x < 1040, y < 860) ===
    obstacles.push(
      { id: 'obs_vat1', kind: 'vat_tank', variant: 'green', shape: 'circle', x: 340, y: 300, r: 48 },
      { id: 'obs_vat2', kind: 'vat_tank', variant: 'green', shape: 'circle', x: 700, y: 260, r: 48 },
      { id: 'obs_vat3', kind: 'vat_tank', variant: 'green', shape: 'circle', x: 400, y: 620, r: 48 },
      { id: 'obs_m1', kind: 'milk_carton', variant: 'original', shape: 'rect', x: 680, y: 520, w: 120, h: 80 },
      { id: 'obs_b5', kind: 'biscuit_wall', variant: 'choco', shape: 'rect', x: 160, y: 440, w: 40, h: 160 }
    );

    // === 区域 3：东北集装箱货运区 (x > 1760, y < 860) ===
    obstacles.push(
      { id: 'obs_ct1', kind: 'container', variant: 'red', shape: 'rect', x: 1960, y: 200, w: 200, h: 80 },
      { id: 'obs_ct2', kind: 'container', variant: 'blue', shape: 'rect', x: 2360, y: 200, w: 200, h: 80 },
      { id: 'obs_ct3', kind: 'container', variant: 'teal', shape: 'rect', x: 2000, y: 480, w: 80, h: 200 },
      { id: 'obs_ct4', kind: 'container', variant: 'amber', shape: 'rect', x: 2320, y: 520, w: 200, h: 80 }
    );

    // === 区域 4：西南霓虹商业街 (x < 1040, y > 1140) ===
    obstacles.push(
      { id: 'obs_ns1', kind: 'neon_stall', variant: 'cyan', shape: 'rect', x: 240, y: 1320, w: 160, h: 80 },
      { id: 'obs_ns2', kind: 'neon_stall', variant: 'magenta', shape: 'rect', x: 640, y: 1320, w: 160, h: 80 },
      { id: 'obs_ns3', kind: 'neon_stall', variant: 'magenta', shape: 'rect', x: 240, y: 1680, w: 160, h: 80 },
      { id: 'obs_ns4', kind: 'neon_stall', variant: 'cyan', shape: 'rect', x: 640, y: 1680, w: 160, h: 80 },
      { id: 'obs_m2', kind: 'milk_carton', variant: 'strawberry', shape: 'rect', x: 480, y: 1520, w: 120, h: 80 }
    );

    // === 区域 5：东南荧光奶泥河 + 双钢桥 + 瞭望孤岛 (x > 1920, y > 1280) ===
    bridges = [
      { id: 'bridge_west', x: 1920, y: 1480, w: 120, h: 200, orientation: 'horizontal' },
      { id: 'bridge_north', x: 2240, y: 1280, w: 200, h: 120, orientation: 'vertical' }
    ];
    obstacles.push(
      { id: 'obs_rv1', kind: 'river_water', variant: 'toxic', shape: 'rect', x: 1920, y: 1280, w: 120, h: 200, allowBullets: true },
      { id: 'obs_rv2', kind: 'river_water', variant: 'toxic', shape: 'rect', x: 1920, y: 1680, w: 120, h: 280, allowBullets: true },
      { id: 'obs_rv3', kind: 'river_water', variant: 'toxic', shape: 'rect', x: 2040, y: 1280, w: 200, h: 120, allowBullets: true },
      { id: 'obs_rv4', kind: 'river_water', variant: 'toxic', shape: 'rect', x: 2440, y: 1280, w: 320, h: 120, allowBullets: true },
      { id: 'obs_wt1', kind: 'watchtower', variant: 'beacon', shape: 'circle', x: 2400, y: 1680, r: 50 }
    );

    bakeStaticGrid();
  }

  function getZoneAt(x, y) {
    if (x >= 1040 && x <= 1760 && y >= 720 && y <= 1280) {
      return { id: 'plaza', name: '中央奶品广场', shortTag: '中央广场', color: '#f59e0b' };
    }
    if (x < 1040 && y < 960) {
      return { id: 'lab', name: '西北废弃奶厂', shortTag: '废弃奶厂', color: '#4ade80' };
    }
    if (x > 1760 && y < 1040) {
      return { id: 'yard', name: '东北集装箱区', shortTag: '集装箱区', color: '#38bdf8' };
    }
    if (x < 1120 && y >= 1040) {
      return { id: 'neon', name: '西南霓虹商街', shortTag: '霓虹商街', color: '#f472b6' };
    }
    if (x >= 1920 && y >= 1280) {
      return { id: 'island', name: '东南奶泥孤岛', shortTag: '奶泥孤岛', color: '#a3e635' };
    }
    return { id: 'avenue', name: '零食主干道', shortTag: '主干道', color: '#fbbf24' };
  }

  function bakeStaticGrid() {
    staticGrid.fill(0);

    // 1) 四周边界围栏（保留 4 个出怪口通道）
    var midX = W * 0.5;
    var midY = H * 0.5;
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var isEdge = (c === 0 || c === COLS - 1 || r === 0 || r === ROWS - 1);
        if (isEdge) {
          var cx = c * TILE + TILE * 0.5;
          var cy = r * TILE + TILE * 0.5;
          var inGate =
            (Math.abs(cx - midX) < 120 && (r === 0 || r === ROWS - 1)) ||
            (Math.abs(cy - midY) < 120 && (c === 0 || c === COLS - 1));
          if (!inGate) {
            staticGrid[cellIndex(c, r)] = 1;
          }
        }
      }
    }

    // 2) 烘焙所有静态可爱掩体
    for (var i = 0; i < obstacles.length; i++) {
      var o = obstacles[i];
      if (o.shape === 'rect') {
        var minC = clamp(Math.floor(o.x / TILE), 0, COLS - 1);
        var maxC = clamp(Math.floor((o.x + o.w - 1) / TILE), 0, COLS - 1);
        var minR = clamp(Math.floor(o.y / TILE), 0, ROWS - 1);
        var maxR = clamp(Math.floor((o.y + o.h - 1) / TILE), 0, ROWS - 1);
        for (var rr = minR; rr <= maxR; rr++) {
          for (var cc = minC; cc <= maxC; cc++) {
            staticGrid[cellIndex(cc, rr)] = 1;
          }
        }
      } else if (o.shape === 'circle') {
        var padR = o.r + 4;
        var c0 = clamp(Math.floor((o.x - padR) / TILE), 0, COLS - 1);
        var c1 = clamp(Math.floor((o.x + padR) / TILE), 0, COLS - 1);
        var r0 = clamp(Math.floor((o.y - padR) / TILE), 0, ROWS - 1);
        var r1 = clamp(Math.floor((o.y + padR) / TILE), 0, ROWS - 1);
        for (var cr = r0; cr <= r1; cr++) {
          for (var cc2 = c0; cc2 <= c1; cc2++) {
            var tx = cc2 * TILE + TILE * 0.5;
            var ty = cr * TILE + TILE * 0.5;
            if (circleIntersectsRect(o.x, o.y, o.r + 2, tx - TILE * 0.5, ty - TILE * 0.5, TILE, TILE)) {
              staticGrid[cellIndex(cc2, cr)] = 1;
            }
          }
        }
      }
    }

    // 3) 预计算每个格子的安全净空距离（供流场绕角与安全刷新使用）
    clearanceGrid.fill(255);
    var head = 0;
    var tail = 0;
    for (var idx = 0; idx < TOTAL_CELLS; idx++) {
      if (staticGrid[idx] === 1) {
        clearanceGrid[idx] = 0;
        bfsQueue[tail++] = idx;
      }
    }
    while (head < tail) {
      var cur = bfsQueue[head++];
      var curDist = clearanceGrid[cur];
      if (curDist >= 6) continue;
      var curC = cur % COLS;
      var curR = (cur - curC) / COLS;
      for (var d = 0; d < 4; d++) {
        var nc = curC + DIRS8_X[d];
        var nr = curR + DIRS8_Y[d];
        if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
        var nIdx = nr * COLS + nc;
        if (clearanceGrid[nIdx] > curDist + 1) {
          clearanceGrid[nIdx] = curDist + 1;
          bfsQueue[tail++] = nIdx;
        }
      }
    }
  }

  function rebuildDynamicCostGrid() {
    dynamicCostGrid.fill(0);

    // 焦糖布丁路障写入中等额外寻路代价（优先顺滑绕行，完全封路时自动靠前啃墙）
    for (var i = 0; i < puddingWalls.length; i++) {
      var pw = puddingWalls[i];
      if (pw.hp <= 0) continue;
      var minC = clamp(Math.floor(pw.x / TILE), 0, COLS - 1);
      var maxC = clamp(Math.floor((pw.x + pw.w - 1) / TILE), 0, COLS - 1);
      var minR = clamp(Math.floor(pw.y / TILE), 0, ROWS - 1);
      var maxR = clamp(Math.floor((pw.y + pw.h - 1) / TILE), 0, ROWS - 1);
      for (var r = minR; r <= maxR; r++) {
        for (var c = minC; c <= maxC; c++) {
          dynamicCostGrid[cellIndex(c, r)] = 45;
        }
      }
    }

    // 未引爆的可乐炸弹罐写入轻微绕行代价，减少怪物无脑顶罐卡顿
    for (var b = 0; b < barrels.length; b++) {
      var br = barrels[b];
      if (!br.alive || br.detonating) continue;
      var bc = worldToCol(br.x);
      var brRow = worldToRow(br.y);
      var bIdx = cellIndex(bc, brRow);
      if (dynamicCostGrid[bIdx] < 16) dynamicCostGrid[bIdx] = 16;
    }
  }

  /* ========================================================================
     2. 防卡怪核心算法：轻量流场寻路 updateFlowField(playerX, playerY)
     ======================================================================== */

  function findNearestWalkableCell(col, row) {
    var startIdx = cellIndex(col, row);
    if (staticGrid[startIdx] === 0) return startIdx;
    for (var radius = 1; radius <= 5; radius++) {
      for (var dr = -radius; dr <= radius; dr++) {
        for (var dc = -radius; dc <= radius; dc++) {
          var nc = col + dc;
          var nr = row + dr;
          if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
          var idx = cellIndex(nc, nr);
          if (staticGrid[idx] === 0) return idx;
        }
      }
    }
    return cellIndex(Math.floor(COLS / 2), Math.floor(ROWS / 2));
  }

  function updateFlowField(playerX, playerY, force) {
    var pCol = worldToCol(playerX);
    var pRow = worldToRow(playerY);

    if (!force && flowTimer > 0 && pCol === lastFlowCol && pRow === lastFlowRow) {
      return false;
    }

    flowTimer = 0.25;
    lastFlowCol = pCol;
    lastFlowRow = pRow;

    rebuildDynamicCostGrid();

    for (var i = 0; i < TOTAL_CELLS; i++) {
      distField[i] = INF_DIST;
    }

    var targetIdx = findNearestWalkableCell(pCol, pRow);
    distField[targetIdx] = 0;

    // 轻量循环队列 SPFA / 权重 BFS（支持对角与贴墙软惩罚，50x36 耗时 < 0.15ms）
    var head = 0;
    var tail = 0;
    var qCap = bfsQueue.length;
    bfsQueue[tail++] = targetIdx;

    while (head !== tail) {
      var cur = bfsQueue[head];
      head = (head + 1) % qCap;
      var curDist = distField[cur];
      var curC = cur % COLS;
      var curR = (cur - curC) / COLS;

      for (var d = 0; d < 8; d++) {
        var dx = DIRS8_X[d];
        var dy = DIRS8_Y[d];
        var nc = curC + dx;
        var nr = curR + dy;
        if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
        var nIdx = nr * COLS + nc;
        if (staticGrid[nIdx] === 1) continue;

        // 对角移动禁止斜穿障碍尖角，防止大体型 Boss 卡墙角
        if (d >= 4) {
          if (staticGrid[curR * COLS + nc] === 1 || staticGrid[nr * COLS + curC] === 1) {
            continue;
          }
        }

        // 紧贴墙格给予轻微惩罚 (+3)，引导怪群优先走走廊中线
        var wallPenalty = clearanceGrid[nIdx] <= 1 ? 3 : 0;
        var stepCost = DIRS8_COST[d] + wallPenalty + dynamicCostGrid[nIdx];
        var nextDist = curDist + stepCost;

        if (nextDist < distField[nIdx]) {
          distField[nIdx] = nextDist;
          bfsQueue[tail] = nIdx;
          tail = (tail + 1) % qCap;
        }
      }
    }

    // 计算每个可走格的平滑梯度方向向量
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var idx = r * COLS + c;
        if (staticGrid[idx] === 1 || distField[idx] >= INF_DIST) {
          dirX[idx] = 0;
          dirY[idx] = 0;
          continue;
        }
        var bestDist = distField[idx];
        var bestDx = 0;
        var bestDy = 0;

        for (var k = 0; k < 8; k++) {
          var ox = DIRS8_X[k];
          var oy = DIRS8_Y[k];
          var tc = c + ox;
          var tr = r + oy;
          if (tc < 0 || tc >= COLS || tr < 0 || tr >= ROWS) continue;
          var tIdx = tr * COLS + tc;
          if (staticGrid[tIdx] === 1) continue;
          if (k >= 4) {
            if (staticGrid[r * COLS + tc] === 1 || staticGrid[tr * COLS + c] === 1) continue;
          }
          if (distField[tIdx] < bestDist) {
            bestDist = distField[tIdx];
            bestDx = ox;
            bestDy = oy;
          }
        }

        var len = Math.hypot(bestDx, bestDy);
        if (len > 0.001) {
          dirX[idx] = bestDx / len;
          dirY[idx] = bestDy / len;
        } else {
          dirX[idx] = 0;
          dirY[idx] = 0;
        }
      }
    }

    return true;
  }

  /**
   * 采样任意坐标的防卡怪移动方向（近距离且无遮挡时直线追踪，远距离/隔墙用双线性流场）
   */
  function getFlowDirection(x, y, targetX, targetY, entityRadius) {
    var dx = targetX - x;
    var dy = targetY - y;
    var dist = Math.hypot(dx, dy);
    if (dist < 1) return { x: 0, y: 0 };

    // 玩家近身且无静态掩体阻挡时直接精确追击，消除格子锯齿
    if (dist < 220 && !segmentHitsStaticCover(x, y, targetX, targetY, (entityRadius || 18) * 0.45)) {
      return { x: dx / dist, y: dy / dist };
    }

    var c = worldToCol(x);
    var r = worldToRow(y);
    var idx = cellIndex(c, r);
    var fx = dirX[idx];
    var fy = dirY[idx];

    // 若当前格刚被推入边界或不可达，取周围最近有效格流场
    if (fx === 0 && fy === 0) {
      var bestD = INF_DIST;
      for (var k = 0; k < 8; k++) {
        var nc = c + DIRS8_X[k];
        var nr = r + DIRS8_Y[k];
        if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
        var nIdx = cellIndex(nc, nr);
        if (distField[nIdx] < bestD) {
          bestD = distField[nIdx];
          fx = DIRS8_X[k];
          fy = DIRS8_Y[k];
        }
      }
    }

    // 对巨型实体叠加轻微离墙平滑偏置，绕可乐罐拐角更丝滑
    if ((entityRadius || 0) >= 34 && clearanceGrid[idx] <= 1) {
      var repelX = 0;
      var repelY = 0;
      for (var m = 0; m < 4; m++) {
        var ac = c + DIRS8_X[m];
        var ar = r + DIRS8_Y[m];
        if (ac < 0 || ac >= COLS || ar < 0 || ar >= ROWS) continue;
        if (staticGrid[cellIndex(ac, ar)] === 1) {
          repelX -= DIRS8_X[m];
          repelY -= DIRS8_Y[m];
        }
      }
      fx += repelX * 0.32;
      fy += repelY * 0.32;
    }

    var flen = Math.hypot(fx, fy);
    if (flen > 0.001) {
      return { x: fx / flen, y: fy / flen };
    }
    return { x: dx / dist, y: dy / dist };
  }

  /* ========================================================================
     3. 圆形实体 vs 静态掩体 / 可乐罐 / 布丁墙 / 边界 平滑碰撞推挤
     ======================================================================== */

  function pushCircleOutOfRect(entity, rx, ry, rw, rh) {
    var rad = entity.radius || 20;
    var nearestX = clamp(entity.x, rx, rx + rw);
    var nearestY = clamp(entity.y, ry, ry + rh);
    var dx = entity.x - nearestX;
    var dy = entity.y - nearestY;
    var distSq = dx * dx + dy * dy;

    if (distSq >= rad * rad) return false;

    if (distSq > 0.0001) {
      var dist = Math.sqrt(distSq);
      var overlap = rad - dist;
      entity.x += (dx / dist) * overlap;
      entity.y += (dy / dist) * overlap;
    } else {
      // 圆心完全落入矩形内部时，沿最短边弹出
      var leftPen = entity.x - rx;
      var rightPen = (rx + rw) - entity.x;
      var topPen = entity.y - ry;
      var botPen = (ry + rh) - entity.y;
      var minPen = Math.min(leftPen, rightPen, topPen, botPen);
      if (minPen === leftPen) entity.x = rx - rad;
      else if (minPen === rightPen) entity.x = rx + rw + rad;
      else if (minPen === topPen) entity.y = ry - rad;
      else entity.y = ry + rh + rad;
    }
    return true;
  }

  function pushCircleOutOfCircle(entity, cx, cy, cr) {
    var rad = entity.radius || 20;
    var minDist = rad + cr;
    var dx = entity.x - cx;
    var dy = entity.y - cy;
    var distSq = dx * dx + dy * dy;
    if (distSq >= minDist * minDist) return false;

    if (distSq > 0.0001) {
      var dist = Math.sqrt(distSq);
      var overlap = minDist - dist;
      entity.x += (dx / dist) * overlap;
      entity.y += (dy / dist) * overlap;
    } else {
      entity.x += minDist;
    }
    return true;
  }

  /**
   * 实体碰撞解算（支持 2 轮迭代防拐角挤穿）
   * @param {Object} entity - { x, y, radius }
   * @param {Object} opts - { ignoreBarrels?, ignorePudding?, allowGateZone? }
   * @returns {Object} { collided, hitPuddingWall, hitBarrel }
   */
  function resolveCircleObstacleCollision(entity, opts) {
    var o = opts || {};
    var rad = entity.radius || 20;
    var result = {
      collided: false,
      hitPuddingWall: null,
      hitBarrel: null
    };

    var minX = (o.allowGateZone ? 16 : BORDER) + rad;
    var maxX = W - (o.allowGateZone ? 16 : BORDER) - rad;
    var minY = (o.allowGateZone ? 16 : BORDER) + rad;
    var maxY = H - (o.allowGateZone ? 16 : BORDER) - rad;

    for (var pass = 0; pass < 2; pass++) {
      // 1) 静态可爱掩体
      for (var i = 0; i < obstacles.length; i++) {
        var obs = obstacles[i];
        var hit = obs.shape === 'circle'
          ? pushCircleOutOfCircle(entity, obs.x, obs.y, obs.r)
          : pushCircleOutOfRect(entity, obs.x, obs.y, obs.w, obs.h);
        if (hit) result.collided = true;
      }

      // 2) 焦糖布丁路障
      if (!o.ignorePudding) {
        for (var p = 0; p < puddingWalls.length; p++) {
          var pw = puddingWalls[p];
          if (pw.hp <= 0) continue;
          if (pushCircleOutOfRect(entity, pw.x, pw.y, pw.w, pw.h)) {
            result.collided = true;
            if (!result.hitPuddingWall) result.hitPuddingWall = pw;
          }
        }
      }

      // 3) 场上未引爆的高压红可乐罐
      if (!o.ignoreBarrels) {
        for (var b = 0; b < barrels.length; b++) {
          var br = barrels[b];
          if (!br.alive || br.detonating) continue;
          if (pushCircleOutOfCircle(entity, br.x, br.y, br.radius)) {
            result.collided = true;
            if (!result.hitBarrel) result.hitBarrel = br;
          }
        }
      }

      // 4) 世界外围围栏
      if (entity.x < minX) { entity.x = minX; result.collided = true; }
      else if (entity.x > maxX) { entity.x = maxX; result.collided = true; }
      if (entity.y < minY) { entity.y = minY; result.collided = true; }
      else if (entity.y > maxY) { entity.y = maxY; result.collided = true; }
    }

    return result;
  }

  /* ========================================================================
     4. 射线 / 掩体碰撞检测（供子弹、激光炮与 AI 视线判定）
     ======================================================================== */

  function hitStaticObstacle(x, y, radius, includeWater) {
    var rad = radius || 0;
    if (x - rad < BORDER || x + rad > W - BORDER || y - rad < BORDER || y + rad > H - BORDER) {
      return { kind: 'border' };
    }
    for (var i = 0; i < obstacles.length; i++) {
      var obs = obstacles[i];
      if (!includeWater && obs.allowBullets) continue;
      if (obs.shape === 'circle') {
        var dx = x - obs.x;
        var dy = y - obs.y;
        var sumR = obs.r + rad;
        if (dx * dx + dy * dy <= sumR * sumR) return obs;
      } else {
        if (circleIntersectsRect(x, y, Math.max(0.5, rad), obs.x, obs.y, obs.w, obs.h)) {
          return obs;
        }
      }
    }
    return null;
  }

  function hitPuddingWall(x, y, radius) {
    var rad = Math.max(0.5, radius || 0);
    for (var i = 0; i < puddingWalls.length; i++) {
      var pw = puddingWalls[i];
      if (pw.hp <= 0) continue;
      if (circleIntersectsRect(x, y, rad, pw.x, pw.y, pw.w, pw.h)) {
        return pw;
      }
    }
    return null;
  }

  function hitBarrel(x, y, radius) {
    var rad = radius || 0;
    for (var i = 0; i < barrels.length; i++) {
      var br = barrels[i];
      if (!br.alive || br.detonating) continue;
      var dx = x - br.x;
      var dy = y - br.y;
      var sumR = br.radius + rad;
      if (dx * dx + dy * dy <= sumR * sumR) {
        return br;
      }
    }
    return null;
  }

  function segmentHitsStaticCover(x1, y1, x2, y2, pad) {
    var dist = Math.hypot(x2 - x1, y2 - y1);
    var steps = Math.max(2, Math.ceil(dist / 22));
    var r = pad || 2;
    for (var s = 1; s < steps; s++) {
      var t = s / steps;
      var sx = x1 + (x2 - x1) * t;
      var sy = y1 + (y2 - y1) * t;
      if (hitStaticObstacle(sx, sy, r)) return true;
    }
    return false;
  }

  /* ========================================================================
     5. 安全空地查找、可引爆红可乐罐 & 零食补给箱定时刷新
     ======================================================================== */

  function isSpotFree(x, y, radius, excludePlayer, minPlayerDist) {
    if (x < BORDER + radius + 16 || x > W - BORDER - radius - 16) return false;
    if (y < BORDER + radius + 16 || y > H - BORDER - radius - 16) return false;
    if (hitStaticObstacle(x, y, radius + 10, true)) return false;
    if (hitPuddingWall(x, y, radius + 8)) return false;

    for (var i = 0; i < barrels.length; i++) {
      var b = barrels[i];
      if (!b.alive) continue;
      if (Math.hypot(x - b.x, y - b.y) < radius + b.radius + 36) return false;
    }

    // 远离 4 个出怪口防堵门
    for (var g = 0; g < spawnGates.length; g++) {
      if (Math.hypot(x - spawnGates[g].x, y - spawnGates[g].y) < 150) return false;
    }

    if (excludePlayer && minPlayerDist > 0) {
      if (Math.hypot(x - excludePlayer.x, y - excludePlayer.y) < minPlayerDist) return false;
    }
    return true;
  }

  function findSafeSpawnPoint(radius, player, minPlayerDist) {
    var rad = radius || 26;
    for (var tries = 0; tries < 48; tries++) {
      var rx = BORDER + 90 + Math.random() * (W - BORDER * 2 - 180);
      var ry = BORDER + 90 + Math.random() * (H - BORDER * 2 - 180);
      if (isSpotFree(rx, ry, rad, player, minPlayerDist || 140)) {
        return { x: rx, y: ry };
      }
    }
    return null;
  }

  function findPlacementSpot(playerX, playerY, aimAngle, dist, radius) {
    var cosA = Math.cos(aimAngle);
    var sinA = Math.sin(aimAngle);
    var candidates = [dist, dist * 0.78, dist * 1.15, dist * 0.56];
    for (var i = 0; i < candidates.length; i++) {
      var d = candidates[i];
      var tx = clamp(playerX + cosA * d, BORDER + radius + 4, W - BORDER - radius - 4);
      var ty = clamp(playerY + sinA * d, BORDER + radius + 4, H - BORDER - radius - 4);
      if (!hitStaticObstacle(tx, ty, radius + 2, true)) {
        return { x: tx, y: ty };
      }
    }
    return null;
  }

  function countMapBarrels() {
    var n = 0;
    for (var i = 0; i < barrels.length; i++) {
      if (barrels[i].alive && barrels[i].isMapBarrel) n++;
    }
    return n;
  }

  function spawnBarrel(x, y, opts) {
    var o = opts || {};
    var colaCfg = (CFG.WEAPONS && CFG.WEAPONS.cola_barrel) || {};
    var br = {
      id: nextEntityId++,
      x: x,
      y: y,
      radius: o.radius || colaCfg.barrelRadius || 24,
      hp: o.hp || colaCfg.barrelHp || 35,
      maxHp: o.hp || colaCfg.barrelHp || 35,
      isMapBarrel: !!o.isMapBarrel,
      damage: o.damage || colaCfg.damage || 250,
      explosionRadius: o.explosionRadius || colaCfg.explosionRadius || 210,
      knockback: o.knockback || colaCfg.knockback || 460,
      alive: true,
      detonating: false,
      fuseTimer: 0,
      chainDepth: 0,
      hitFlash: 0,
      wobblePhase: Math.random() * Math.PI * 2
    };
    barrels.push(br);
    return br;
  }

  function spawnPuddingWall(cx, cy, aimAngle, maxHp, maxActiveWalls) {
    var pwCfg = (CFG.WEAPONS && CFG.WEAPONS.pudding_wall) || {};
    var longSide = pwCfg.wallLong || 92;
    var shortSide = pwCfg.wallShort || 38;

    // 垂直于瞄准方向横向/纵向摆放，卡怪最顺手
    var horizontal = Math.abs(Math.sin(aimAngle)) >= Math.abs(Math.cos(aimAngle));
    var w = horizontal ? longSide : shortSide;
    var h = horizontal ? shortSide : longSide;

    var x = clamp(cx - w * 0.5, BORDER + 4, W - BORDER - w - 4);
    var y = clamp(cy - h * 0.5, BORDER + 4, H - BORDER - h - 4);

    // 避免与静态掩体或奶泥河道重叠
    if (hitStaticObstacle(x + w * 0.5, y + h * 0.5, Math.min(w, h) * 0.45, true)) {
      return null;
    }

    var cap = maxActiveWalls || pwCfg.maxActiveWalls || 6;
    if (puddingWalls.length >= cap) {
      puddingWalls.shift();
    }

    var hpVal = Math.round(maxHp || pwCfg.wallHp || 420);
    var wall = {
      id: nextEntityId++,
      x: x,
      y: y,
      w: w,
      h: h,
      hp: hpVal,
      maxHp: hpVal,
      wobble: 1.0,
      hitFlash: 0,
      bouncePulse: 0,
      createdAt: Date.now()
    };
    puddingWalls.push(wall);
    // 放置布丁墙后立即标记流场加速重算
    flowTimer = Math.min(flowTimer, 0.04);
    return wall;
  }

  function spawnPickup(x, y, kind, data) {
    var d = data || {};
    var p = {
      id: nextEntityId++,
      x: clamp(x, BORDER + 36, W - BORDER - 36),
      y: clamp(y, BORDER + 36, H - BORDER - 36),
      kind: kind || 'ammo', // 'ammo' | 'heal' | 'exp_core' | 'weapon_crate'
      radius: kind === 'exp_core' ? 22 : (kind === 'weapon_crate' ? 24 : 18),
      value: d.value || 0,
      weaponId: d.weaponId || null,
      label: d.label || '',
      bobPhase: Math.random() * Math.PI * 2,
      life: d.life || (kind === 'exp_core' || kind === 'weapon_crate' ? 999 : 34),
      collected: false
    };
    pickups.push(p);
    return p;
  }

  function reset(player) {
    buildStaticPlaza();
    barrels = [];
    puddingWalls = [];
    pickups = [];
    flowTimer = 0;
    lastFlowCol = -1;
    lastFlowRow = -1;

    var spawnCfg = CFG.MAP_SPAWNS || {};
    barrelSpawnTimer = spawnCfg.barrelRespawnInterval || 9.5;
    supplySpawnTimer = (spawnCfg.supplySpawnInterval || 14.0) * 0.65;

    // 预布置 8 个战略摇晃红可乐罐（覆盖中央广场、奶厂、集装箱、霓虹街与双钢桥孤岛）
    var presetBarrels = [
      { x: 1400, y: 600 },
      { x: 1400, y: 1400 },
      { x: 880, y: 1000 },
      { x: 1920, y: 1000 },
      { x: 540, y: 440 },
      { x: 2220, y: 380 },
      { x: 480, y: 1360 },
      { x: 2240, y: 1680 }
    ];
    var targetInit = Math.max(spawnCfg.initialMapBarrels || 6, 8);
    for (var i = 0; i < Math.min(targetInit, presetBarrels.length); i++) {
      spawnBarrel(presetBarrels[i].x, presetBarrels[i].y, { isMapBarrel: true });
    }

    var px = player ? player.x : W * 0.5;
    var py = player ? player.y : H * 0.5;
    updateFlowField(px, py, true);
  }

  function update(dt, player) {
    var spawnCfg = CFG.MAP_SPAWNS || {};
    var maxMapBarrels = spawnCfg.maxMapBarrels || 8;
    var maxPickups = spawnCfg.maxPickups || 5;

    // 1) 每 0.25s 刷新一次防卡怪 BFS 流场
    flowTimer -= dt;
    if (player && flowTimer <= 0) {
      updateFlowField(player.x, player.y, true);
    }

    // 2) 更新可乐罐摇晃动画与受击闪白
    for (var i = barrels.length - 1; i >= 0; i--) {
      var b = barrels[i];
      if (!b.alive) {
        barrels.splice(i, 1);
        continue;
      }
      b.wobblePhase += dt * (b.detonating ? 26 : 3.2);
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 5);
    }

    // 3) 更新布丁墙 Q 弹晃动与清理已碎墙
    for (var p = puddingWalls.length - 1; p >= 0; p--) {
      var pw = puddingWalls[p];
      if (pw.hp <= 0) {
        puddingWalls.splice(p, 1);
        flowTimer = Math.min(flowTimer, 0.04);
        continue;
      }
      if (pw.wobble > 0) pw.wobble = Math.max(0, pw.wobble - dt * 3.2);
      if (pw.hitFlash > 0) pw.hitFlash = Math.max(0, pw.hitFlash - dt * 6);
      if (pw.bouncePulse > 0) pw.bouncePulse = Math.max(0, pw.bouncePulse - dt * 4);
    }

    // 4) 更新场内补给箱漂浮与过期
    var regularPickupCount = 0;
    for (var k = pickups.length - 1; k >= 0; k--) {
      var pk = pickups[k];
      if (pk.collected) {
        pickups.splice(k, 1);
        continue;
      }
      pk.bobPhase += dt * 3.6;
      pk.life -= dt;
      if (pk.life <= 0) {
        pickups.splice(k, 1);
        continue;
      }
      if (pk.kind === 'ammo' || pk.kind === 'heal') {
        regularPickupCount++;
      }
    }

    // 5) 定时在安全空地刷新摇晃可引爆红可乐罐（上限 8 罐）
    barrelSpawnTimer -= dt;
    if (barrelSpawnTimer <= 0) {
      barrelSpawnTimer = spawnCfg.barrelRespawnInterval || 9.5;
      if (countMapBarrels() < maxMapBarrels) {
        var bSpot = findSafeSpawnPoint(28, player, 180);
        if (bSpot) {
          spawnBarrel(bSpot.x, bSpot.y, { isMapBarrel: true });
        }
      }
    }

    // 6) 定时刷新零食弹药 / 回血补给箱
    supplySpawnTimer -= dt;
    if (supplySpawnTimer <= 0) {
      supplySpawnTimer = spawnCfg.supplySpawnInterval || 14.0;
      if (regularPickupCount < maxPickups) {
        var sSpot = findSafeSpawnPoint(24, player, 150);
        if (sSpot) {
          var needHeal = player && (player.hp / Math.max(1, player.maxHp) < 0.65);
          var kind = (needHeal ? Math.random() < 0.56 : Math.random() < 0.34) ? 'heal' : 'ammo';
          spawnPickup(sSpot.x, sSpot.y, kind, {
            value: kind === 'heal' ? 38 : 1
          });
        }
      }
    }
  }

  // 初始化一次默认静态广场（供封面演示直接读取）
  buildStaticPlaza();

  global.CrisisMap = {
    WORLD: WORLD,
    width: W,
    height: H,
    tileSize: TILE,
    cols: COLS,
    rows: ROWS,
    border: BORDER,

    reset: reset,
    update: update,
    updateFlowField: updateFlowField,
    getFlowDirection: getFlowDirection,
    resolveCircleObstacleCollision: resolveCircleObstacleCollision,

    hitStaticObstacle: hitStaticObstacle,
    hitPuddingWall: hitPuddingWall,
    hitBarrel: hitBarrel,
    segmentHitsStaticCover: segmentHitsStaticCover,
    findSafeSpawnPoint: findSafeSpawnPoint,
    findPlacementSpot: findPlacementSpot,
    pointInRect: pointInRect,

    spawnBarrel: spawnBarrel,
    spawnPuddingWall: spawnPuddingWall,
    spawnPickup: spawnPickup,

    getObstacles: function () { return obstacles; },
    getBridges: function () { return bridges; },
    getZoneAt: getZoneAt,
    getSpawnGates: function () { return spawnGates; },
    getBarrels: function () { return barrels; },
    getPuddingWalls: function () { return puddingWalls; },
    getPickups: function () { return pickups; },
    getStaticGrid: function () { return staticGrid; },
    getDistField: function () { return distField; }
  };
})(window);
