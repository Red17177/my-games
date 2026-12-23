(function (global) {
  'use strict';

  var GAME_ID = 'naiwa-tile-match';
  var TRAY_MAX = 7;
  var HOLDING_MAX = 6;
  var COMBO_WINDOW_MS = 5500;
  var OVERLAP_THRESHOLD = 0.86;

  function safeNum(val, fallback) {
    var n = Number(val);
    return (typeof n === 'number' && isFinite(n) && !isNaN(n)) ? n : (fallback || 0);
  }

  // ==================== 12 种正版暖黄奶蛙变体定义 ====================
  var NAIWA_VARIANTS = [
    { id: 'milktea',    name: '奶茶奶蛙',   bg: '#FFF3E0', accent: '#C68642' },
    { id: 'friedegg',   name: '煎蛋奶蛙',   bg: '#FFF9DB', accent: '#FF922B' },
    { id: 'cat',        name: '猫咪奶蛙',   bg: '#FFE8CC', accent: '#F08C00' },
    { id: 'astronaut',  name: '宇航员奶蛙', bg: '#E7F5FF', accent: '#339AF0' },
    { id: 'sushi',      name: '寿司奶蛙',   bg: '#FFF0F6', accent: '#FA5252' },
    { id: 'cactus',     name: '仙人掌奶蛙', bg: '#EBFBEE', accent: '#D97706' },
    { id: 'burger',     name: '汉堡奶蛙',   bg: '#FFF4E6', accent: '#E8590C' },
    { id: 'strawberry', name: '草莓奶蛙',   bg: '#FFF0F3', accent: '#E03131' },
    { id: 'miner',      name: '矿工奶蛙',   bg: '#E3FAFC', accent: '#1098AD' },
    { id: 'magician',   name: '魔术师奶蛙', bg: '#F3F0FF', accent: '#7950F2' },
    { id: 'duck',       name: '小黄鸭奶蛙', bg: '#E6FCF5', accent: '#F59F00' },
    { id: 'crown',      name: '皇冠奶蛙',   bg: '#FFF9DB', accent: '#D9480F' }
  ];

  // ==================== 5 关循序渐进配置（第1关36张，2~5关升至72~150张） ====================
  var LEVEL_CONFIGS = [
    {
      level: 1,
      name: '热身草地',
      totalTiles: 36,
      typeCount: 6,
      blindPerSide: 0,
      clearBonus: 400,
      maxOpenBuffer: 2
    },
    {
      level: 2,
      name: '阳光梯田',
      totalTiles: 72,
      typeCount: 8,
      blindPerSide: 4,
      clearBonus: 700,
      maxOpenBuffer: 3
    },
    {
      level: 3,
      name: '叠层花坛',
      totalTiles: 108,
      typeCount: 10,
      blindPerSide: 6,
      clearBonus: 1100,
      maxOpenBuffer: 4
    },
    {
      level: 4,
      name: '迷宫茶园',
      totalTiles: 126,
      typeCount: 11,
      blindPerSide: 8,
      clearBonus: 1500,
      maxOpenBuffer: 4
    },
    {
      level: 5,
      name: '奶蛙圣殿',
      totalTiles: 150,
      typeCount: 12,
      blindPerSide: 10,
      clearBonus: 2200,
      maxOpenBuffer: 4
    }
  ];

  // ==================== 遮挡判定（生成与运行共用同一套几何标准） ====================
  function isTileBlockedBy(lower, upper) {
    if (!lower || !upper || lower.id === upper.id) return false;
    var upperAbove = (upper.layer > lower.layer) ||
      (upper.layer === lower.layer && upper.zOrder > lower.zOrder);
    if (!upperAbove) return false;
    return Math.abs(upper.gx - lower.gx) < OVERLAP_THRESHOLD &&
           Math.abs(upper.gy - lower.gy) < OVERLAP_THRESHOLD;
  }

  // ==================== 关卡立体叠层几何生成器 ====================
  function addGridLayer(slots, layer, coords, zStart) {
    var z = zStart;
    for (var i = 0; i < coords.length; i++) {
      slots.push({
        id: slots.length,
        gx: coords[i][0],
        gy: coords[i][1],
        layer: layer,
        zOrder: z++,
        isBlind: false
      });
    }
    return z;
  }

  function makeRectCoords(xStart, yStart, cols, rows, stepX, stepY) {
    var out = [];
    var sx = stepX || 1;
    var sy = stepY || 1;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        out.push([xStart + c * sx, yStart + r * sy]);
      }
    }
    return out;
  }

  function makeRingCoords(cx, cy, rx, ry) {
    var out = [];
    for (var y = -ry; y <= ry; y++) {
      for (var x = -rx; x <= rx; x++) {
        if (Math.abs(x) === rx || Math.abs(y) === ry) {
          out.push([cx + x, cy + y]);
        }
      }
    }
    return out;
  }

  function generateLevelLayout(levelIdx) {
    var cfg = LEVEL_CONFIGS[Math.max(0, Math.min(LEVEL_CONFIGS.length - 1, levelIdx))];
    var slots = [];
    var z = 1;

    if (cfg.level === 1) {
      // 第 1 关：36 张，3 层阳光草地金字塔（16 + 12 + 8 = 36）
      z = addGridLayer(slots, 0, makeRectCoords(1.5, 0.8, 4, 4, 1, 1), z);        // 16
      z = addGridLayer(slots, 1, makeRectCoords(2.0, 1.3, 3, 3, 1, 1), z);        // 9
      z = addGridLayer(slots, 1, [[1.0, 1.8], [5.0, 1.8], [3.0, 0.3]], z);        // +3 = 12
      z = addGridLayer(slots, 2, makeRectCoords(2.5, 1.8, 2, 2, 1, 1), z);        // 4
      z = addGridLayer(slots, 2, [[2.0, 1.3], [4.0, 1.3], [2.0, 3.3], [4.0, 3.3]], z); // +4 = 8
    } else if (cfg.level === 2) {
      // 第 2 关：72 张 = 64 主堆（5层） + 8 侧边盲堆（左4右4）
      z = addGridLayer(slots, 0, makeRectCoords(1.5, 0.5, 4, 5, 1, 1), z);        // 20
      z = addGridLayer(slots, 1, makeRectCoords(1.0, 1.0, 5, 3, 1, 1), z);        // 15
      z = addGridLayer(slots, 2, makeRectCoords(1.5, 1.0, 4, 3, 1, 1), z);        // 12
      z = addGridLayer(slots, 3, makeRectCoords(2.0, 1.5, 3, 3, 1, 1), z);        // 9
      z = addGridLayer(slots, 4, makeRectCoords(2.5, 2.0, 2, 2, 1, 1), z);        // 4
      z = addGridLayer(slots, 4, [[1.5, 0.5], [4.5, 0.5], [1.5, 4.5], [4.5, 4.5]], z); // +4 = 8 -> 64
    } else if (cfg.level === 3) {
      // 第 3 关：108 张 = 96 主堆（7层） + 12 侧边盲堆（左6右6）
      z = addGridLayer(slots, 0, makeRectCoords(1.0, 0.4, 5, 5, 1, 1), z);        // 25
      z = addGridLayer(slots, 1, makeRectCoords(1.5, 0.9, 4, 4, 1, 1), z);        // 16
      z = addGridLayer(slots, 2, makeRingCoords(3.0, 2.4, 2, 2), z);              // 16
      z = addGridLayer(slots, 3, makeRectCoords(1.5, 1.4, 4, 3, 1, 1), z);        // 12
      z = addGridLayer(slots, 4, makeRectCoords(2.0, 1.4, 3, 3, 1, 1), z);        // 9
      z = addGridLayer(slots, 5, makeRectCoords(2.0, 1.9, 3, 3, 1, 1), z);        // 9
      z = addGridLayer(slots, 6, makeRectCoords(2.0, 1.4, 3, 3, 1, 1), z);        // 9 -> 96
    } else if (cfg.level === 4) {
      // 第 4 关：126 张 = 110 主堆（8层） + 16 侧边盲堆（左8右8）
      z = addGridLayer(slots, 0, makeRectCoords(1.0, 0.3, 5, 5, 1, 1), z);        // 25
      z = addGridLayer(slots, 1, makeRectCoords(1.5, 0.8, 4, 4, 1, 1), z);        // 16
      z = addGridLayer(slots, 2, makeRingCoords(3.0, 2.3, 2, 2), z);              // 16
      z = addGridLayer(slots, 3, makeRectCoords(1.5, 0.8, 4, 4, 1, 1), z);        // 16
      z = addGridLayer(slots, 4, makeRectCoords(2.0, 1.3, 3, 3, 1, 1), z);        // 9
      z = addGridLayer(slots, 5, makeRectCoords(1.5, 1.3, 4, 3, 1, 1), z);        // 12
      z = addGridLayer(slots, 6, makeRectCoords(2.0, 1.3, 3, 3, 1, 1), z);        // 9
      z = addGridLayer(slots, 7, [[2.0, 1.8], [3.0, 1.8], [4.0, 1.8], [2.5, 2.8], [3.5, 2.8], [2.5, 0.8], [3.5, 0.8]], z); // 7 -> 110
    } else {
      // 第 5 关：150 张 = 130 主堆（10层奶蛙圣殿） + 20 侧边盲堆（左10右10）
      z = addGridLayer(slots, 0, makeRectCoords(1.0, 0.2, 5, 5, 1, 1), z);        // 25
      z = addGridLayer(slots, 1, makeRectCoords(1.5, 0.7, 4, 4, 1, 1), z);        // 16
      z = addGridLayer(slots, 2, makeRingCoords(3.0, 2.2, 2, 2), z);              // 16
      z = addGridLayer(slots, 3, makeRectCoords(1.5, 0.7, 4, 4, 1, 1), z);        // 16
      z = addGridLayer(slots, 4, makeRectCoords(2.0, 1.2, 3, 4, 1, 1), z);        // 12
      z = addGridLayer(slots, 5, makeRectCoords(1.5, 1.2, 4, 3, 1, 1), z);        // 12
      z = addGridLayer(slots, 6, makeRectCoords(2.0, 1.2, 3, 3, 1, 1), z);        // 9
      z = addGridLayer(slots, 7, makeRectCoords(2.0, 1.7, 3, 3, 1, 1), z);        // 9
      z = addGridLayer(slots, 8, makeRectCoords(2.0, 1.2, 3, 3, 1, 1), z);        // 9
      z = addGridLayer(slots, 9, [[2.5, 1.7], [3.5, 1.7], [2.5, 2.7], [3.5, 2.7], [3.0, 1.2], [3.0, 3.2]], z); // 6 -> 130
    }

    // 两侧盲盒叠堆（越靠上层越偏移露出边角，只能逐张抽取）
    if (cfg.blindPerSide > 0) {
      for (var b = 0; b < cfg.blindPerSide; b++) {
        // 左侧盲堆
        slots.push({
          id: slots.length,
          gx: -0.22 + b * 0.015,
          gy: 4.55 - b * 0.145,
          layer: 20 + b,
          zOrder: z++,
          isBlind: true
        });
        // 右侧盲堆
        slots.push({
          id: slots.length,
          gx: 6.22 - b * 0.015,
          gy: 4.55 - b * 0.145,
          layer: 20 + b,
          zOrder: z++,
          isBlind: true
        });
      }
    }

    return { config: cfg, slots: slots };
  }

  // ==================== 100% 可解逆向成组铺牌算法 ====================
  function shuffleArray(arr, rng) {
    var r = rng || Math.random;
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function assignSolvableTypes(slots, cfg, rng) {
    var rand = rng || Math.random;
    var total = slots.length;
    if (total % 3 !== 0) {
      throw new Error('Slot count must be divisible by 3, got ' + total);
    }

    var tripleCount = total / 3;
    var typeCount = Math.min(NAIWA_VARIANTS.length, Math.max(3, cfg.typeCount));

    // 生成均衡的三元组花色队列（每种花色至少出现 1 组）
    var tripleTypes = [];
    for (var t = 0; t < tripleCount; t++) {
      tripleTypes.push(t % typeCount);
    }
    shuffleArray(tripleTypes, rand);

    // 预构建每个槽位的遮挡关系
    var blockersOf = new Array(total);
    var blocksOf = new Array(total);
    for (var i = 0; i < total; i++) {
      blockersOf[i] = 0;
      blocksOf[i] = [];
    }
    for (var a = 0; a < total; a++) {
      for (var b = 0; b < total; b++) {
        if (a !== b && isTileBlockedBy(slots[a], slots[b])) {
          blockersOf[a] += 1;
          blocksOf[b].push(a);
        }
      }
    }

    // 逆向剥层：始终从当前无遮挡的 freeList 中挑牌，
    // 通过控制同时打开的未完成三元组缓冲数 <= maxOpenBuffer (<= 4)，
    // 保证存在一条最大槽位占用 <= maxOpenBuffer + 1 <= 5 < 7 的 100% 必胜解路径！
    var assigned = new Array(total);
    var removed = new Array(total);
    var freeList = [];
    for (var k = 0; k < total; k++) {
      removed[k] = false;
      if (blockersOf[k] === 0) freeList.push(k);
    }

    var nextTripleIdx = 0;
    var openTriples = []; // 元素: { type, need, lastLayer, lastBlind }
    var bufferedInTray = 0;
    var maxOpenBuffer = Math.min(4, Math.max(1, safeNum(cfg.maxOpenBuffer, 3)));
    var solutionOrder = [];

    function pickBestFreeSlot(targetTriple) {
      var bestIdx = 0;
      var bestScore = -1e9;
      for (var f = 0; f < freeList.length; f++) {
        var sid = freeList[f];
        var s = slots[sid];
        var score = rand() * 3.0;
        if (targetTriple) {
          if (s.layer !== targetTriple.lastLayer) score += 2.6;
          if (s.isBlind !== targetTriple.lastBlind) score += 1.4;
          if (s.isBlind) score += 0.8;
        } else {
          if (s.isBlind) score += 0.6;
        }
        score += Math.min(2.0, blocksOf[sid].length * 0.45);
        if (score > bestScore) {
          bestScore = score;
          bestIdx = f;
        }
      }
      var pickedId = freeList[bestIdx];
      freeList.splice(bestIdx, 1);
      return pickedId;
    }

    function peelSlot(sid) {
      removed[sid] = true;
      solutionOrder.push(sid);
      var under = blocksOf[sid];
      for (var u = 0; u < under.length; u++) {
        var uid = under[u];
        blockersOf[uid] -= 1;
        if (blockersOf[uid] === 0 && !removed[uid]) {
          freeList.push(uid);
        }
      }
    }

    for (var step = 0; step < total; step++) {
      if (freeList.length === 0) {
        throw new Error('Unexpected cycle in layout blockers');
      }

      var chosenTriple = null;
      var need1Idx = -1;
      for (var p = 0; p < openTriples.length; p++) {
        if (openTriples[p].need === 1) {
          need1Idx = p;
          break;
        }
      }

      var canOpenNew = (nextTripleIdx < tripleCount) &&
        (bufferedInTray + 1 <= maxOpenBuffer) &&
        (openTriples.length < 3);

      var mustComplete = (bufferedInTray >= maxOpenBuffer) || (nextTripleIdx >= tripleCount && openTriples.length > 0);

      if (mustComplete && need1Idx !== -1) {
        chosenTriple = openTriples[need1Idx];
      } else if (mustComplete && openTriples.length > 0) {
        chosenTriple = openTriples[0];
      } else if (openTriples.length === 0) {
        chosenTriple = { type: tripleTypes[nextTripleIdx++], need: 3, lastLayer: -99, lastBlind: false };
        openTriples.push(chosenTriple);
      } else {
        var roll = rand();
        if (canOpenNew && roll < 0.45) {
          chosenTriple = { type: tripleTypes[nextTripleIdx++], need: 3, lastLayer: -99, lastBlind: false };
          openTriples.push(chosenTriple);
        } else if (need1Idx !== -1 && roll > 0.72) {
          chosenTriple = openTriples[need1Idx];
        } else {
          chosenTriple = openTriples[Math.floor(rand() * openTriples.length)];
        }
      }

      var sid = pickBestFreeSlot(chosenTriple);
      assigned[sid] = chosenTriple.type;
      chosenTriple.need -= 1;
      chosenTriple.lastLayer = slots[sid].layer;
      chosenTriple.lastBlind = slots[sid].isBlind;

      if (chosenTriple.need === 0) {
        bufferedInTray = Math.max(0, bufferedInTray - 2);
        var rmIdx = openTriples.indexOf(chosenTriple);
        if (rmIdx !== -1) openTriples.splice(rmIdx, 1);
      } else {
        bufferedInTray += 1;
      }

      peelSlot(sid);
    }

    return { types: assigned, solutionOrder: solutionOrder };
  }

  // Node.js 单元测试导出入口（不影响浏览器运行）
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      NAIWA_VARIANTS: NAIWA_VARIANTS,
      LEVEL_CONFIGS: LEVEL_CONFIGS,
      isTileBlockedBy: isTileBlockedBy,
      generateLevelLayout: generateLevelLayout,
      assignSolvableTypes: assignSolvableTypes
    };
    return;
  }

  // ==================== 浏览器运行环境 ====================
  var iconCache = [];

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // 绘制正版暖黄梨形无脖奶蛙底座（严禁画成绿皮青蛙）
  function drawNaiwaBase(ctx, cx, cy, scale) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    ctx.fillStyle = 'rgba(107, 66, 26, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, 34, 28, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#7A4E24';
    ctx.strokeStyle = '#4E2F12';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(-16, 31, 9, 5.5, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(16, 31, 9, 5.5, 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    var bodyGrad = ctx.createRadialGradient(-10, -14, 6, 0, 4, 42);
    bodyGrad.addColorStop(0, '#FFF5A8');
    bodyGrad.addColorStop(0.42, '#FFD43B');
    bodyGrad.addColorStop(0.84, '#F0B429');
    bodyGrad.addColorStop(1, '#D48A12');

    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#6B421A';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.bezierCurveTo(22, -30, 30, -10, 32, 8);
    ctx.bezierCurveTo(34, 26, 20, 34, 0, 34);
    ctx.bezierCurveTo(-20, 34, -34, 26, -32, 8);
    ctx.bezierCurveTo(-30, -10, -22, -30, 0, -30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    var bellyGrad = ctx.createRadialGradient(-4, 6, 4, 0, 12, 24);
    bellyGrad.addColorStop(0, '#FFFDF7');
    bellyGrad.addColorStop(0.68, '#FFF6DC');
    bellyGrad.addColorStop(1, '#EAD7AE');
    ctx.fillStyle = bellyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 13, 21.5, 17.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#8B5A2B';
    ctx.strokeStyle = '#533214';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(-25, 10, 7, 5, -0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(25, 10, 7, 5, 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 138, 101, 0.45)';
    ctx.beginPath();
    ctx.ellipse(-18, -4, 5.2, 3.2, 0, 0, Math.PI * 2);
    ctx.ellipse(18, -4, 5.2, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    var eyeXs = [-11.5, 11.5];
    for (var i = 0; i < 2; i++) {
      var ex = eyeXs[i];
      var ey = -13;
      var eyeGrad = ctx.createRadialGradient(ex - 2, ey - 2, 1.5, ex, ey, 8.2);
      eyeGrad.addColorStop(0, '#D8F5A2');
      eyeGrad.addColorStop(0.55, '#69DB7C');
      eyeGrad.addColorStop(1, '#2F9E44');
      ctx.fillStyle = eyeGrad;
      ctx.strokeStyle = '#4E3415';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.arc(ex, ey, 7.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#1E2D1A';
      ctx.beginPath();
      ctx.arc(ex, ey, 4.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 2.2, ey - 2.3, 2.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + 2.0, ey + 1.8, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = '#6B421A';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -6.5, 4.8, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();

    ctx.restore();
  }

  // 绘制 12 款奶蛙融合变体道具装饰
  function drawVariantOverlay(ctx, variantId) {
    ctx.save();
    if (variantId === 'milktea') {
      ctx.strokeStyle = '#9C4221';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(76, 34);
      ctx.lineTo(92, 12);
      ctx.stroke();
      ctx.strokeStyle = '#FFF5F5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(79, 30);
      ctx.lineTo(89, 16);
      ctx.stroke();

      ctx.fillStyle = '#FFFDF7';
      ctx.strokeStyle = '#8C5A2B';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(34, 42);
      ctx.bezierCurveTo(32, 22, 96, 22, 94, 42);
      ctx.quadraticCurveTo(86, 48, 78, 42);
      ctx.quadraticCurveTo(64, 51, 50, 42);
      ctx.quadraticCurveTo(40, 48, 34, 42);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#3B2314';
      var pearls = [[52, 34], [64, 31], [76, 35], [46, 98], [60, 102], [75, 99]];
      for (var p = 0; p < pearls.length; p++) {
        ctx.beginPath();
        ctx.arc(pearls[p][0], pearls[p][1], 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (variantId === 'friedegg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#C9975B';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(28, 42);
      ctx.bezierCurveTo(22, 26, 44, 18, 62, 20);
      ctx.bezierCurveTo(84, 16, 106, 26, 100, 42);
      ctx.bezierCurveTo(92, 50, 74, 46, 62, 48);
      ctx.bezierCurveTo(46, 50, 34, 48, 28, 42);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      var yGrad = ctx.createRadialGradient(59, 29, 2, 64, 33, 14);
      yGrad.addColorStop(0, '#FFE066');
      yGrad.addColorStop(0.5, '#FF922B');
      yGrad.addColorStop(1, '#E8590C');
      ctx.fillStyle = yGrad;
      ctx.beginPath();
      ctx.ellipse(64, 33, 14, 10.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.ellipse(58, 29, 4.2, 2.2, -0.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (variantId === 'cat') {
      ctx.fillStyle = '#FFA94D';
      ctx.strokeStyle = '#6B421A';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(34, 46);
      ctx.lineTo(28, 16);
      ctx.lineTo(54, 32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(94, 46);
      ctx.lineTo(100, 16);
      ctx.lineTo(74, 32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFA8A8';
      ctx.beginPath();
      ctx.moveTo(37, 40); ctx.lineTo(34, 24); ctx.lineTo(48, 34); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(91, 40); ctx.lineTo(94, 24); ctx.lineTo(80, 34); ctx.closePath(); ctx.fill();

      ctx.strokeStyle = '#E03131';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(64, 72, 26, 0.25 * Math.PI, 0.75 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = '#FFD43B';
      ctx.strokeStyle = '#8C5A12';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(64, 98, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (variantId === 'astronaut') {
      ctx.strokeStyle = '#1971C2';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(96, 36);
      ctx.lineTo(106, 16);
      ctx.stroke();
      ctx.fillStyle = '#FF6B6B';
      ctx.beginPath();
      ctx.arc(106, 15, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(116, 192, 252, 0.22)';
      ctx.strokeStyle = '#339AF0';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(64, 62, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(64, 62, 34, -2.5, -1.75);
      ctx.stroke();

      ctx.fillStyle = '#F1F3F5';
      ctx.strokeStyle = '#1C7ED6';
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, 36, 94, 56, 12, 6);
      ctx.fill();
      ctx.stroke();
    } else if (variantId === 'sushi') {
      ctx.fillStyle = '#FF6B6B';
      ctx.strokeStyle = '#9B2C2C';
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, 28, 18, 72, 24, 12);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#FFE3E3';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(40, 20); ctx.lineTo(48, 40);
      ctx.moveTo(56, 20); ctx.lineTo(64, 40);
      ctx.moveTo(72, 20); ctx.lineTo(80, 40);
      ctx.stroke();
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(54, 16, 20, 30);
      ctx.fillStyle = '#334155';
      ctx.fillRect(58, 18, 4, 26);
    } else if (variantId === 'cactus') {
      ctx.fillStyle = '#D96B27';
      ctx.strokeStyle = '#7C320E';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(34, 92);
      ctx.lineTo(94, 92);
      ctx.lineTo(86, 114);
      ctx.lineTo(42, 114);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      roundRectPath(ctx, 30, 86, 68, 9, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#40C057';
      ctx.strokeStyle = '#2B6E2A';
      ctx.lineWidth = 2.4;
      roundRectPath(ctx, 54, 14, 20, 26, 10);
      ctx.fill();
      ctx.stroke();
      roundRectPath(ctx, 41, 22, 15, 9, 4.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FF6B9D';
      ctx.beginPath();
      ctx.arc(64, 13, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF3BF';
      ctx.beginPath();
      ctx.arc(64, 13, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (variantId === 'burger') {
      ctx.fillStyle = '#F08C00';
      ctx.strokeStyle = '#7F3D00';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(64, 38, 34, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF9DB';
      var seeds = [[48, 26], [62, 20], [77, 25], [56, 30], [72, 31]];
      for (var s = 0; s < seeds.length; s++) {
        ctx.beginPath();
        ctx.ellipse(seeds[s][0], seeds[s][1], 3, 1.8, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#51CF66';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(30, 41);
      ctx.quadraticCurveTo(42, 47, 52, 41);
      ctx.quadraticCurveTo(64, 47, 76, 41);
      ctx.quadraticCurveTo(88, 47, 98, 41);
      ctx.stroke();
      ctx.fillStyle = '#8D4925';
      ctx.strokeStyle = '#522610';
      ctx.lineWidth = 2;
      roundRectPath(ctx, 34, 102, 60, 10, 5);
      ctx.fill();
      ctx.stroke();
    } else if (variantId === 'strawberry') {
      ctx.fillStyle = '#FA5252';
      ctx.strokeStyle = '#9B1C1C';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(30, 46);
      ctx.bezierCurveTo(28, 16, 100, 16, 98, 46);
      ctx.quadraticCurveTo(64, 35, 30, 46);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF3BF';
      var stSeeds = [[44, 32], [58, 28], [72, 29], [84, 34], [52, 37], [76, 37]];
      for (var q = 0; q < stSeeds.length; q++) {
        ctx.beginPath();
        ctx.arc(stSeeds[q][0], stSeeds[q][1], 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#37B24D';
      ctx.strokeStyle = '#2B6E2A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(64, 12);
      ctx.lineTo(75, 22);
      ctx.lineTo(64, 24);
      ctx.lineTo(53, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (variantId === 'miner') {
      ctx.fillStyle = '#15AABF';
      ctx.strokeStyle = '#0B7285';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(64, 42, 33, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      roundRectPath(ctx, 26, 38, 76, 8, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF3BF';
      ctx.strokeStyle = '#E67700';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(64, 28, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#8D5524';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(96, 94);
      ctx.lineTo(108, 66);
      ctx.stroke();
      ctx.strokeStyle = '#495057';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(107, 68, 12, -2.2, -0.3);
      ctx.stroke();
    } else if (variantId === 'magician') {
      ctx.fillStyle = '#3B1E70';
      ctx.strokeStyle = '#1E0E3B';
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, 42, 10, 44, 30, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E03131';
      ctx.fillRect(43, 30, 42, 7);
      ctx.fillStyle = '#3B1E70';
      ctx.beginPath();
      ctx.ellipse(64, 40, 36, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#2B2D42';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(95, 98);
      ctx.lineTo(109, 64);
      ctx.stroke();
      ctx.fillStyle = '#FFD43B';
      ctx.beginPath();
      ctx.arc(110, 62, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (variantId === 'duck') {
      ctx.strokeStyle = '#22B8CF';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(64, 92, 34, 11, 0, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
      ctx.strokeStyle = '#99E9F2';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(64, 91, 31, 9, 0, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = '#FFE066';
      ctx.strokeStyle = '#9C6B00';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(64, 28, 16, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(72, 19, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FF6B00';
      ctx.beginPath();
      ctx.ellipse(82, 20, 5.5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1E1E1E';
      ctx.beginPath();
      ctx.arc(74, 17, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (variantId === 'crown') {
      ctx.fillStyle = '#C92A2A';
      ctx.strokeStyle = '#741212';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(32, 86);
      ctx.quadraticCurveTo(64, 102, 96, 86);
      ctx.lineTo(100, 104);
      ctx.quadraticCurveTo(64, 116, 28, 104);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      var cGrad = ctx.createLinearGradient(36, 12, 92, 42);
      cGrad.addColorStop(0, '#FFF3BF');
      cGrad.addColorStop(0.5, '#FFD43B');
      cGrad.addColorStop(1, '#E67700');
      ctx.fillStyle = cGrad;
      ctx.strokeStyle = '#7F4F00';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(36, 40);
      ctx.lineTo(32, 16);
      ctx.lineTo(50, 27);
      ctx.lineTo(64, 11);
      ctx.lineTo(78, 27);
      ctx.lineTo(96, 16);
      ctx.lineTo(92, 40);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FA5252';
      ctx.beginPath(); ctx.arc(64, 30, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#339AF0';
      ctx.beginPath(); ctx.arc(46, 33, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(82, 33, 3.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function buildAllNaiwaIcons() {
    iconCache = [];
    for (var i = 0; i < NAIWA_VARIANTS.length; i++) {
      var v = NAIWA_VARIANTS[i];
      var canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      var ctx = canvas.getContext('2d');

      ctx.fillStyle = v.bg;
      ctx.beginPath();
      ctx.arc(64, 66, 52, 0, Math.PI * 2);
      ctx.fill();

      drawNaiwaBase(ctx, 64, 70, 0.92);
      drawVariantOverlay(ctx, v.id);

      iconCache.push(canvas.toDataURL('image/png'));
    }
  }

  // ==================== Web Audio 合成音效 ====================
  var audioCtx = null;
  var isMuted = false;

  function ensureAudio() {
    if (isMuted) return null;
    if (!audioCtx) {
      var Ctx = global.AudioContext || global.webkitAudioContext;
      if (Ctx) {
        try { audioCtx = new Ctx(); } catch (e) { audioCtx = null; }
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      try { audioCtx.resume(); } catch (e) {}
    }
    return audioCtx;
  }

  function playTone(freq, duration, type, volume, delaySec) {
    var ctx = ensureAudio();
    if (!ctx) return;
    try {
      var t0 = ctx.currentTime + (delaySec || 0);
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(volume || 0.14, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.02);
    } catch (e) {}
  }

  function sfxPick() {
    playTone(540, 0.09, 'triangle', 0.15, 0);
    playTone(720, 0.08, 'sine', 0.09, 0.03);
  }

  function sfxBlocked() {
    playTone(170, 0.08, 'sawtooth', 0.06, 0);
  }

  function sfxMatch(combo) {
    var boost = Math.min(combo, 7) * 35;
    playTone(523 + boost, 0.12, 'triangle', 0.16, 0);
    playTone(659 + boost, 0.13, 'triangle', 0.16, 0.06);
    playTone(784 + boost, 0.18, 'sine', 0.18, 0.12);
    if (combo >= 2) {
      playTone(1046 + boost, 0.22, 'sine', 0.14, 0.18);
    }
  }

  function sfxProp() {
    playTone(440, 0.1, 'sine', 0.13, 0);
    playTone(660, 0.14, 'triangle', 0.13, 0.07);
  }

  function sfxLevelClear() {
    var notes = [523, 659, 784, 1046];
    for (var i = 0; i < notes.length; i++) {
      playTone(notes[i], 0.22, 'triangle', 0.16, i * 0.09);
    }
  }

  function sfxFail() {
    playTone(340, 0.18, 'sawtooth', 0.1, 0);
    playTone(260, 0.22, 'sawtooth', 0.1, 0.14);
    playTone(190, 0.3, 'sawtooth', 0.1, 0.28);
  }

  // ==================== 游戏状态 ====================
  var state = {
    started: false,
    levelIdx: 0,
    score: 0,
    cleared: 0,
    combos: 0,
    maxLevel: 1,
    comboCount: 0,
    lastMatchTime: 0,
    tiles: [],
    tray: [],
    holding: [],
    undoStack: [],
    props: { remove: 1, undo: 1, shuffle: 1 },
    levelStartSnapshot: { score: 0, cleared: 0, combos: 0, maxLevel: 1 },
    isLocked: false,
    matchTimer: null,
    pendingMatchType: -1,
    hasSettled: false,
    modalMode: 'none'
  };

  var dom = {};

  function cacheDom() {
    dom.hudLevel = document.getElementById('hudLevel');
    dom.hudScore = document.getElementById('hudScore');
    dom.hudRemain = document.getElementById('hudRemain');
    dom.hudCombo = document.getElementById('hudCombo');
    dom.comboPill = document.getElementById('comboPill');
    dom.tipBar = document.getElementById('tipBar');
    dom.boardStage = document.getElementById('boardStage');
    dom.boardLayer = document.getElementById('boardLayer');
    dom.fxLayer = document.getElementById('fxLayer');
    dom.holdingWrap = document.getElementById('holdingWrap');
    dom.holdingSlots = document.getElementById('holdingSlots');
    dom.trayFrame = document.getElementById('trayFrame');
    dom.trayTiles = document.getElementById('trayTiles');

    dom.btnLeaderboard = document.getElementById('btnLeaderboard');
    dom.btnMute = document.getElementById('btnMute');
    dom.btnRetryLv = document.getElementById('btnRetryLv');

    dom.btnPropRemove = document.getElementById('btnPropRemove');
    dom.btnPropUndo = document.getElementById('btnPropUndo');
    dom.btnPropShuffle = document.getElementById('btnPropShuffle');
    dom.countRemove = document.getElementById('countRemove');
    dom.countUndo = document.getElementById('countUndo');
    dom.countShuffle = document.getElementById('countShuffle');

    dom.startModal = document.getElementById('startModal');
    dom.startPreviewStrip = document.getElementById('startPreviewStrip');
    dom.btnStart = document.getElementById('btnStart');
    dom.btnStartBoard = document.getElementById('btnStartBoard');

    dom.resultModal = document.getElementById('resultModal');
    dom.resBadge = document.getElementById('resBadge');
    dom.resTitle = document.getElementById('resTitle');
    dom.resSub = document.getElementById('resSub');
    dom.resScore = document.getElementById('resScore');
    dom.resCleared = document.getElementById('resCleared');
    dom.resCombos = document.getElementById('resCombos');
    dom.naigaiBanner = document.getElementById('naigaiBanner');
    dom.btnPrimaryAction = document.getElementById('btnPrimaryAction');
    dom.btnSecondaryAction = document.getElementById('btnSecondaryAction');
    dom.btnOverBoard = document.getElementById('btnOverBoard');
  }

  // ==================== 布局缩放与渲染 ====================
  var boardMetrics = { tileW: 52, tileH: 58, offsetX: 0, offsetY: 0, minGx: 0, minGy: 0 };

  function computeBoardMetrics() {
    var rect = dom.boardStage.getBoundingClientRect();
    var stageW = Math.max(260, safeNum(rect.width, 360));
    var stageH = Math.max(220, safeNum(rect.height, 340));

    var minGx = 1e9, maxGx = -1e9, minGy = 1e9, maxGy = -1e9;
    for (var i = 0; i < state.tiles.length; i++) {
      var t = state.tiles[i];
      if (t.gx < minGx) minGx = t.gx;
      if (t.gx > maxGx) maxGx = t.gx;
      if (t.gy < minGy) minGy = t.gy;
      if (t.gy > maxGy) maxGy = t.gy;
    }
    if (!isFinite(minGx)) {
      minGx = 0; maxGx = 6; minGy = 0; maxGy = 5;
    }

    var spanX = (maxGx - minGx) + 1.15;
    var spanY = (maxGy - minGy) + 1.25;
    var padX = stageW < 420 ? 12 : 24;
    var padY = stageH < 320 ? 10 : 18;

    var maxTileW = (stageW - padX * 2) / spanX;
    var maxTileH = (stageH - padY * 2) / spanY;
    var tileW = Math.floor(Math.min(62, Math.max(34, Math.min(maxTileW, maxTileH / 1.12))));
    var tileH = Math.floor(tileW * 1.12);

    var contentW = (maxGx - minGx) * tileW + tileW;
    var contentH = (maxGy - minGy) * tileH + tileH;

    boardMetrics.tileW = tileW;
    boardMetrics.tileH = tileH;
    boardMetrics.minGx = minGx;
    boardMetrics.minGy = minGy;
    boardMetrics.offsetX = Math.floor((stageW - contentW) / 2);
    boardMetrics.offsetY = Math.floor((stageH - contentH) / 2);
  }

  function recomputeOcclusion() {
    var boardTiles = [];
    for (var i = 0; i < state.tiles.length; i++) {
      if (state.tiles[i].zone === 'board') {
        boardTiles.push(state.tiles[i]);
      }
    }
    for (var a = 0; a < boardTiles.length; a++) {
      var lower = boardTiles[a];
      var blocked = false;
      for (var b = 0; b < boardTiles.length; b++) {
        if (isTileBlockedBy(lower, boardTiles[b])) {
          blocked = true;
          break;
        }
      }
      lower.blocked = blocked;
    }
  }

  function renderBoard(animateShuffle) {
    computeBoardMetrics();
    recomputeOcclusion();

    var frag = document.createDocumentFragment();
    for (var i = 0; i < state.tiles.length; i++) {
      var t = state.tiles[i];
      if (t.zone !== 'board') continue;

      var el = document.createElement('button');
      el.type = 'button';
      el.className = 'tile ' + (t.blocked ? 'is-blocked' : 'is-free') +
        (t.isBlind ? ' is-blind' : '') +
        (animateShuffle ? ' shuffle-pop' : '');
      el.dataset.tileId = String(t.id);
      el.setAttribute('aria-label', NAIWA_VARIANTS[t.type].name);

      var left = boardMetrics.offsetX + (t.gx - boardMetrics.minGx) * boardMetrics.tileW;
      var top = boardMetrics.offsetY + (t.gy - boardMetrics.minGy) * boardMetrics.tileH;
      var lift = t.isBlind ? 0 : Math.min(8, t.layer * 1.1);

      el.style.width = boardMetrics.tileW + 'px';
      el.style.height = boardMetrics.tileH + 'px';
      el.style.left = Math.round(left) + 'px';
      el.style.top = Math.round(top - lift) + 'px';
      el.style.zIndex = String(10 + t.layer * 30 + t.zOrder);

      var img = document.createElement('img');
      img.src = iconCache[t.type];
      img.alt = NAIWA_VARIANTS[t.type].name;
      el.appendChild(img);

      frag.appendChild(el);
    }

    dom.boardLayer.innerHTML = '';
    dom.boardLayer.appendChild(frag);
  }

  function renderHolding() {
    dom.holdingSlots.innerHTML = '';
    dom.holdingWrap.classList.toggle('is-empty', state.holding.length === 0);

    for (var i = 0; i < state.holding.length; i++) {
      var t = state.holding[i];
      var el = document.createElement('button');
      el.type = 'button';
      el.className = 'holding-tile';
      el.dataset.tileId = String(t.id);
      el.setAttribute('aria-label', '暂存区 ' + NAIWA_VARIANTS[t.type].name);

      var img = document.createElement('img');
      img.src = iconCache[t.type];
      img.alt = NAIWA_VARIANTS[t.type].name;
      el.appendChild(img);
      dom.holdingSlots.appendChild(el);
    }
  }

  function renderTray(matchingType) {
    dom.trayTiles.innerHTML = '';
    dom.trayFrame.classList.toggle('is-danger', state.tray.length >= 6 && matchingType < 0);

    for (var i = 0; i < state.tray.length; i++) {
      var t = state.tray[i];
      var cell = document.createElement('div');
      cell.className = 'tray-tile' + (matchingType === t.type ? ' is-matching' : '');
      var img = document.createElement('img');
      img.src = iconCache[t.type];
      img.alt = NAIWA_VARIANTS[t.type].name;
      cell.appendChild(img);
      dom.trayTiles.appendChild(cell);
    }
  }

  function countRemainingTiles() {
    var count = 0;
    for (var i = 0; i < state.tiles.length; i++) {
      if (state.tiles[i].zone !== 'cleared') count += 1;
    }
    return count;
  }

  function countBoardTiles() {
    var count = 0;
    for (var i = 0; i < state.tiles.length; i++) {
      if (state.tiles[i].zone === 'board') count += 1;
    }
    return count;
  }

  function hasDistinctBoardTypes() {
    var first = -1;
    for (var i = 0; i < state.tiles.length; i++) {
      if (state.tiles[i].zone === 'board') {
        if (first === -1) first = state.tiles[i].type;
        else if (state.tiles[i].type !== first) return true;
      }
    }
    return false;
  }

  function updateHudAndProps() {
    var cfg = LEVEL_CONFIGS[state.levelIdx] || LEVEL_CONFIGS[0];
    dom.hudLevel.textContent = cfg.level + ' / ' + LEVEL_CONFIGS.length;
    dom.hudScore.textContent = String(Math.max(0, Math.floor(safeNum(state.score, 0))));
    dom.hudRemain.textContent = String(countRemainingTiles());
    dom.hudCombo.textContent = '×' + Math.max(0, Math.floor(safeNum(state.comboCount, 0)));
    dom.comboPill.classList.toggle('is-hot', state.comboCount >= 2);

    dom.countRemove.textContent = String(Math.max(0, state.props.remove));
    dom.countUndo.textContent = String(Math.max(0, state.props.undo));
    dom.countShuffle.textContent = String(Math.max(0, state.props.shuffle));

    var disableAll = state.isLocked || !state.started || !dom.resultModal.classList.contains('hidden');
    dom.btnPropRemove.disabled = disableAll || state.props.remove <= 0 || state.tray.length === 0 || state.holding.length >= HOLDING_MAX;
    dom.btnPropUndo.disabled = disableAll || state.props.undo <= 0 || state.undoStack.length === 0;
    dom.btnPropShuffle.disabled = disableAll || state.props.shuffle <= 0 || countBoardTiles() < 2 || !hasDistinctBoardTypes();
  }

  function renderAll(animateShuffle) {
    renderBoard(animateShuffle);
    renderHolding();
    renderTray(state.pendingMatchType);
    updateHudAndProps();
  }

  // ==================== 特效：连消飘字与金光火花 ====================
  function spawnMatchFx(points, combo) {
    var pop = document.createElement('div');
    pop.className = 'float-pop';
    pop.textContent = (combo >= 2 ? combo + ' 连消！ ' : '三消！ ') + '+' + points;
    dom.fxLayer.appendChild(pop);
    setTimeout(function () {
      if (pop.parentNode) pop.parentNode.removeChild(pop);
    }, 920);

    for (var i = 0; i < 10; i++) {
      var sp = document.createElement('div');
      sp.className = 'spark';
      sp.style.left = (42 + Math.random() * 16) + '%';
      sp.style.bottom = '14%';
      var ang = (Math.PI * 2 * i) / 10 + (Math.random() - 0.5) * 0.4;
      var dist = 36 + Math.random() * 52;
      sp.style.setProperty('--dx', Math.round(Math.cos(ang) * dist) + 'px');
      sp.style.setProperty('--dy', Math.round(Math.sin(ang) * dist - 22) + 'px');
      dom.fxLayer.appendChild(sp);
      (function (node) {
        setTimeout(function () {
          if (node.parentNode) node.parentNode.removeChild(node);
        }, 580);
      })(sp);
    }
  }

  // ==================== 关卡加载与防刷分回滚 ====================
  function clearMatchTimer() {
    if (state.matchTimer) {
      clearTimeout(state.matchTimer);
      state.matchTimer = null;
    }
  }

  function snapshotBeforeLevel() {
    state.levelStartSnapshot = {
      score: Math.max(0, Math.floor(safeNum(state.score, 0))),
      cleared: Math.max(0, Math.floor(safeNum(state.cleared, 0))),
      combos: Math.max(0, Math.floor(safeNum(state.combos, 0))),
      maxLevel: Math.max(1, Math.floor(safeNum(state.maxLevel, 1)))
    };
  }

  function loadLevel(levelIdx, isRetryRollback) {
    clearMatchTimer();
    state.isLocked = false;
    state.pendingMatchType = -1;
    state.levelIdx = Math.max(0, Math.min(LEVEL_CONFIGS.length - 1, levelIdx));

    if (isRetryRollback) {
      state.score = state.levelStartSnapshot.score;
      state.cleared = state.levelStartSnapshot.cleared;
      state.combos = state.levelStartSnapshot.combos;
      state.maxLevel = state.levelStartSnapshot.maxLevel;
    } else {
      state.maxLevel = Math.max(state.maxLevel, state.levelIdx + 1);
      snapshotBeforeLevel();
    }

    state.comboCount = 0;
    state.lastMatchTime = 0;
    state.tray = [];
    state.holding = [];
    state.undoStack = [];
    state.props = { remove: 1, undo: 1, shuffle: 1 };
    state.hasSettled = false;

    var layout = generateLevelLayout(state.levelIdx);
    var assignment = assignSolvableTypes(layout.slots, layout.config);

    state.tiles = [];
    for (var i = 0; i < layout.slots.length; i++) {
      var s = layout.slots[i];
      state.tiles.push({
        id: s.id,
        gx: s.gx,
        gy: s.gy,
        layer: s.layer,
        zOrder: s.zOrder,
        isBlind: s.isBlind,
        type: assignment.types[i],
        zone: 'board',
        blocked: false
      });
    }

    dom.resultModal.classList.add('hidden');
    renderAll(false);
  }

  function startNewRun() {
    state.started = true;
    state.score = 0;
    state.cleared = 0;
    state.combos = 0;
    state.maxLevel = 1;
    state.comboCount = 0;
    state.lastMatchTime = 0;
    dom.startModal.classList.add('hidden');
    loadLevel(0, false);
  }

  // ==================== 核心点牌、入槽、三消与胜负判定 ====================
  function findTileById(id) {
    for (var i = 0; i < state.tiles.length; i++) {
      if (state.tiles[i].id === id) return state.tiles[i];
    }
    return null;
  }

  function insertIntoTray(tile) {
    var insertIdx = state.tray.length;
    for (var i = state.tray.length - 1; i >= 0; i--) {
      if (state.tray[i].type === tile.type) {
        insertIdx = i + 1;
        break;
      }
    }
    state.tray.splice(insertIdx, 0, tile);
    tile.zone = 'tray';
  }

  function findMatchTypeInTray() {
    var counts = {};
    for (var i = 0; i < state.tray.length; i++) {
      var tp = state.tray[i].type;
      counts[tp] = (counts[tp] || 0) + 1;
      if (counts[tp] >= 3) return tp;
    }
    return -1;
  }

  function finishPendingMatchNow() {
    clearMatchTimer();
    var matchType = state.pendingMatchType;
    state.pendingMatchType = -1;
    if (matchType < 0) {
      state.isLocked = false;
      updateHudAndProps();
      return;
    }

    var removedCount = 0;
    var nextTray = [];
    for (var i = 0; i < state.tray.length; i++) {
      var t = state.tray[i];
      if (t.type === matchType && removedCount < 3) {
        t.zone = 'cleared';
        removedCount += 1;
      } else {
        nextTray.push(t);
      }
    }
    state.tray = nextTray;
    state.undoStack = [];
    state.isLocked = false;

    renderAll(false);

    if (countRemainingTiles() === 0) {
      handleLevelClear();
    }
  }

  function handleTileClick(tileId, fromZone) {
    if (!state.started || state.isLocked) return;
    if (!dom.resultModal.classList.contains('hidden')) return;

    var tile = findTileById(tileId);
    if (!tile || tile.zone !== fromZone) return;

    if (fromZone === 'board') {
      recomputeOcclusion();
      if (tile.blocked) {
        sfxBlocked();
        return;
      }
    }

    if (state.tray.length >= TRAY_MAX) return;

    var holdingIdx = -1;
    if (fromZone === 'holding') {
      holdingIdx = state.holding.indexOf(tile);
      if (holdingIdx === -1) return;
      state.holding.splice(holdingIdx, 1);
    }

    state.undoStack.push({
      tileId: tile.id,
      fromZone: fromZone,
      holdingIndex: holdingIdx
    });

    insertIntoTray(tile);
    sfxPick();

    var matchType = findMatchTypeInTray();
    if (matchType >= 0) {
      var now = Date.now();
      if (state.lastMatchTime > 0 && (now - state.lastMatchTime) <= COMBO_WINDOW_MS) {
        state.comboCount += 1;
      } else {
        state.comboCount = 1;
      }
      state.lastMatchTime = now;
      if (state.comboCount > state.combos) {
        state.combos = state.comboCount;
      }

      var gain = 100 + 25 * Math.min(Math.max(0, state.comboCount - 1), 6);
      state.score = Math.max(0, Math.floor(safeNum(state.score, 0) + gain));

      state.isLocked = true;
      state.pendingMatchType = matchType;
      renderAll(false);
      sfxMatch(state.comboCount);
      spawnMatchFx(gain, state.comboCount);

      state.matchTimer = setTimeout(finishPendingMatchNow, 260);
      return;
    }

    renderAll(false);

    if (state.tray.length >= TRAY_MAX) {
      handleLevelFail();
    }
  }

  // ==================== 3 种限量道具 ====================
  function usePropRemove() {
    if (!state.started || state.isLocked || state.props.remove <= 0) return;
    var space = HOLDING_MAX - state.holding.length;
    if (state.tray.length === 0 || space <= 0) return;

    var take = Math.min(3, state.tray.length, space);
    var moved = state.tray.splice(0, take);
    for (var i = 0; i < moved.length; i++) {
      moved[i].zone = 'holding';
      state.holding.push(moved[i]);
    }
    state.props.remove -= 1;
    state.undoStack = [];
    sfxProp();
    renderAll(false);
  }

  function usePropUndo() {
    if (!state.started || state.isLocked || state.props.undo <= 0) return;
    if (state.undoStack.length === 0) return;

    var rec = state.undoStack.pop();
    var tile = findTileById(rec.tileId);
    if (!tile || tile.zone !== 'tray') {
      updateHudAndProps();
      return;
    }

    var idx = state.tray.indexOf(tile);
    if (idx !== -1) state.tray.splice(idx, 1);

    if (rec.fromZone === 'holding') {
      tile.zone = 'holding';
      var ins = Math.max(0, Math.min(state.holding.length, safeNum(rec.holdingIndex, state.holding.length)));
      state.holding.splice(ins, 0, tile);
    } else {
      tile.zone = 'board';
    }

    state.props.undo -= 1;
    sfxProp();
    renderAll(false);
  }

  function usePropShuffle() {
    if (!state.started || state.isLocked || state.props.shuffle <= 0) return;
    var activeBoard = [];
    for (var i = 0; i < state.tiles.length; i++) {
      if (state.tiles[i].zone === 'board') activeBoard.push(state.tiles[i]);
    }
    if (activeBoard.length < 2 || !hasDistinctBoardTypes()) return;

    var before = activeBoard.map(function (t) { return t.type; });
    var types = before.slice();
    for (var attempt = 0; attempt < 6; attempt++) {
      shuffleArray(types);
      var changed = false;
      for (var j = 0; j < types.length; j++) {
        if (types[j] !== before[j]) { changed = true; break; }
      }
      if (changed) break;
    }

    for (var k = 0; k < activeBoard.length; k++) {
      activeBoard[k].type = types[k];
    }

    state.props.shuffle -= 1;
    state.undoStack = [];
    sfxProp();
    renderAll(true);
  }

  // ==================== 结算、排行榜与奶盖币横幅 ====================
  function settleAndShowBanner() {
    if (state.hasSettled) return;
    state.hasSettled = true;

    dom.naigaiBanner.classList.add('hidden');
    dom.naigaiBanner.textContent = '';

    var cleanScore = Math.max(0, Math.floor(safeNum(state.score, 0)));
    var meta = {
      cleared: Math.max(0, Math.floor(safeNum(state.cleared, 0))),
      combos: Math.max(0, Math.floor(safeNum(state.combos, 0))),
      maxLevel: Math.max(1, Math.floor(safeNum(state.maxLevel, 1)))
    };

    var store = global.PlayroomStore;
    var submitFn = store && (typeof store.submitScore === 'function' ? store.submitScore : (typeof store.recordScore === 'function' ? store.recordScore : null));
    if (submitFn) {
      try {
        var res = submitFn.call(store, GAME_ID, cleanScore, meta);
        var coinsObj = res && res.coins ? res.coins : null;
        var earned = coinsObj ? Math.max(0, Math.floor(safeNum(coinsObj.earned, 0))) : 0;
        if (earned > 0) {
          var extra = (coinsObj && safeNum(coinsObj.pbBonus, 0) > 0) ? '（含新纪录加成）' : '';
          dom.naigaiBanner.textContent = '🪙 本局获得 +' + earned + ' 奶盖币' + extra;
          dom.naigaiBanner.classList.remove('hidden');
        } else if (coinsObj && (coinsObj.reason === 'daily_cap' || coinsObj.reason === 'game_daily_cap')) {
          dom.naigaiBanner.textContent = '🪙 今日奶盖币已达上限，战绩已记入排行榜';
          dom.naigaiBanner.classList.remove('hidden');
        } else if (coinsObj && coinsObj.reason === 'cooldown') {
          dom.naigaiBanner.textContent = '🪙 本局战绩已入榜（发币冷却中，稍后再结算可领奶盖币）';
          dom.naigaiBanner.classList.remove('hidden');
        }
      } catch (e) {}
    }
  }

  function handleLevelClear() {
    var cfg = LEVEL_CONFIGS[state.levelIdx];
    var unusedProps = Math.max(0, state.props.remove) + Math.max(0, state.props.undo) + Math.max(0, state.props.shuffle);
    var propBonus = unusedProps * 80;
    var clearBonus = safeNum(cfg.clearBonus, 400);

    state.score = Math.max(0, Math.floor(safeNum(state.score, 0) + clearBonus + propBonus));
    state.cleared = Math.max(state.cleared, state.levelIdx + 1);
    updateHudAndProps();
    sfxLevelClear();

    var isAllClear = state.levelIdx >= LEVEL_CONFIGS.length - 1;
    dom.resScore.textContent = String(state.score);
    dom.resCleared.textContent = state.cleared + ' / ' + LEVEL_CONFIGS.length;
    dom.resCombos.textContent = state.combos + ' 连';

    if (isAllClear) {
      state.modalMode = 'victory';
      dom.resBadge.textContent = '👑 5 关全通大师！';
      dom.resTitle.textContent = '全关制霸 · 奶蛙圣殿清空！';
      dom.resSub.textContent = '通关奖励 +' + clearBonus + ' 分，未使用道具奖励 +' + propBonus + ' 分！';
      dom.btnPrimaryAction.textContent = '↻ 再来一局';
      dom.btnSecondaryAction.classList.add('hidden');
      settleAndShowBanner();
    } else {
      state.modalMode = 'next';
      var nextCfg = LEVEL_CONFIGS[state.levelIdx + 1];
      dom.resBadge.textContent = '✨ 第 ' + cfg.level + ' 关通过！';
      dom.resTitle.textContent = cfg.name + ' · 清空完成';
      dom.resSub.textContent = '过关奖励 +' + clearBonus + ' 分，道具余量 +' + propBonus + ' 分。下一关「' + nextCfg.name + '」共 ' + nextCfg.totalTiles + ' 张牌！';
      dom.btnPrimaryAction.textContent = '▶ 进入第 ' + nextCfg.level + ' 关';
      dom.btnSecondaryAction.classList.add('hidden');
      dom.naigaiBanner.classList.add('hidden');
    }

    dom.resultModal.classList.remove('hidden');
  }

  function handleLevelFail() {
    sfxFail();
    var cfg = LEVEL_CONFIGS[state.levelIdx];
    state.modalMode = 'fail';

    dom.resBadge.textContent = '💥 槽位已满';
    dom.resTitle.textContent = '第 ' + cfg.level + ' 关惜败';
    dom.resSub.textContent = '7 格消除槽已经装满！重试本关将回滚本关分数，也可从第 1 关重新冲榜。';
    dom.resScore.textContent = String(state.score);
    dom.resCleared.textContent = state.cleared + ' / ' + LEVEL_CONFIGS.length;
    dom.resCombos.textContent = state.combos + ' 连';
    dom.btnPrimaryAction.textContent = '↻ 重试本关（回滚本关分）';
    dom.btnSecondaryAction.textContent = '🔁 从头开始';
    dom.btnSecondaryAction.classList.remove('hidden');

    settleAndShowBanner();
    dom.resultModal.classList.remove('hidden');
  }

  // ==================== window blur / visibilitychange 锁清理 ====================
  function releaseLocksOnInterrupt() {
    if (state.pendingMatchType >= 0) {
      finishPendingMatchNow();
    } else {
      clearMatchTimer();
      state.isLocked = false;
      updateHudAndProps();
    }
  }

  // ==================== 事件绑定与初始化 ====================
  function bindEvents() {
    dom.boardLayer.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.tile') : null;
      if (!btn) return;
      var id = parseInt(btn.dataset.tileId, 10);
      if (isFinite(id)) handleTileClick(id, 'board');
    });

    dom.holdingSlots.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.holding-tile') : null;
      if (!btn) return;
      var id = parseInt(btn.dataset.tileId, 10);
      if (isFinite(id)) handleTileClick(id, 'holding');
    });

    dom.btnPropRemove.addEventListener('click', usePropRemove);
    dom.btnPropUndo.addEventListener('click', usePropUndo);
    dom.btnPropShuffle.addEventListener('click', usePropShuffle);

    dom.btnStart.addEventListener('click', startNewRun);

    var openBoard = function () {
      if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
        global.PlayroomStore.openModal(GAME_ID);
      }
    };
    dom.btnLeaderboard.addEventListener('click', openBoard);
    dom.btnStartBoard.addEventListener('click', openBoard);
    dom.btnOverBoard.addEventListener('click', openBoard);

    dom.btnMute.addEventListener('click', function () {
      isMuted = !isMuted;
      dom.btnMute.textContent = isMuted ? '🔇' : '🔊';
      dom.btnMute.setAttribute('aria-label', isMuted ? '已静音' : '音效开启');
    });

    dom.btnRetryLv.addEventListener('click', function () {
      if (!state.started) return;
      loadLevel(state.levelIdx, true);
    });

    dom.btnPrimaryAction.addEventListener('click', function () {
      if (state.modalMode === 'next') {
        loadLevel(state.levelIdx + 1, false);
      } else if (state.modalMode === 'fail') {
        loadLevel(state.levelIdx, true);
      } else {
        startNewRun();
      }
    });

    dom.btnSecondaryAction.addEventListener('click', function () {
      startNewRun();
    });

    global.addEventListener('blur', releaseLocksOnInterrupt);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) releaseLocksOnInterrupt();
    });

    var resizeTimer = null;
    global.addEventListener('resize', function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (state.tiles.length > 0) renderBoard(false);
      }, 80);
    });
  }

  function renderStartPreview() {
    dom.startPreviewStrip.innerHTML = '';
    for (var i = 0; i < NAIWA_VARIANTS.length; i++) {
      var chip = document.createElement('div');
      chip.className = 'preview-chip';
      chip.title = NAIWA_VARIANTS[i].name;
      var img = document.createElement('img');
      img.src = iconCache[i];
      img.alt = NAIWA_VARIANTS[i].name;
      chip.appendChild(img);
      dom.startPreviewStrip.appendChild(chip);
    }
  }

  function init() {
    cacheDom();
    buildAllNaiwaIcons();
    renderStartPreview();
    bindEvents();
    loadLevel(0, false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
