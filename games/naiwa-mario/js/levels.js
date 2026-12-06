(function (global) {
  'use strict';

  var NM = (global.NaiwaMario = global.NaiwaMario || {});

  var TILE = 36;
  var ROWS = 15; // 15 * 36 = 540px，与画布高度严丝合缝

  // 关卡元数据（供选关 UI 与 HUD 使用）
  var LEVEL_META = [
    { index: 0, code: '1-1', name: '阳光草地', subtitle: '熟悉大肚弹跳与砖块冲撞！' },
    { index: 1, code: '1-2', name: '遗迹砖阵', subtitle: '用大肚冲撞与千斤坠打通遗迹密道！' },
    { index: 2, code: '1-3', name: '浮空云端', subtitle: '借助弹簧与气泡二段跳飞跃云海！' }
  ];

  // 创建单个方块对象
  function makeTile(type, loot) {
    return {
      type: type,
      loot: loot || null, // 问号箱掉落物: 'coin' | 'milk' | 'bubble'
      bumpY: 0,
      bumpVy: 0,
      springAnim: 0
    };
  }

  // 便捷关卡构建器
  function LevelBuilder(cols, theme, meta) {
    this.cols = cols;
    this.rows = ROWS;
    this.tileSize = TILE;
    this.width = cols * TILE;
    this.height = ROWS * TILE;
    this.theme = theme;
    this.meta = meta;

    this.grid = [];
    for (var r = 0; r < ROWS; r++) {
      var row = new Array(cols);
      for (var c = 0; c < cols; c++) row[c] = null;
      this.grid.push(row);
    }

    this.movingPlatforms = [];
    this.coins = [];
    this.enemies = [];
    this.spawn = { x: 2 * TILE, y: 11 * TILE };
    this.checkpoint = { x: Math.floor(cols * 0.5) * TILE, y: 13 * TILE, activated: false, anim: 0 };
    this.flag = { x: (cols - 6) * TILE, y: 13 * TILE, poleHeight: 7 * TILE, triggered: false, flagY: 0 };
  }

  LevelBuilder.prototype.set = function (c, r, type, loot) {
    if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) return;
    this.grid[r][c] = type ? makeTile(type, loot) : null;
  };

  LevelBuilder.prototype.fill = function (c1, r1, c2, r2, type) {
    for (var r = r1; r <= r2; r++) {
      for (var c = c1; c <= c2; c++) {
        this.set(c, r, type);
      }
    }
  };

  LevelBuilder.prototype.clear = function (c1, r1, c2, r2) {
    this.fill(c1, r1, c2, r2, null);
  };

  // 铺设基础地面（默认第 13、14 行为实心地面）
  LevelBuilder.prototype.ground = function (c1, c2, topRow) {
    var tr = topRow != null ? topRow : 13;
    this.fill(c1, tr, c2, ROWS - 1, 'ground');
  };

  // 建造带高度的台阶
  LevelBuilder.prototype.stairs = function (startC, baseRow, steps, dir) {
    var d = dir || 1; // 1=向右升高，-1=向右降低
    for (var i = 0; i < steps; i++) {
      var h = d > 0 ? i + 1 : steps - i;
      for (var k = 0; k < h; k++) {
        this.set(startC + i, baseRow - k, 'hard');
      }
    }
  };

  // 建造马里奥风格障碍管（宽度 2 格）
  LevelBuilder.prototype.pipe = function (col, groundRow, height) {
    var topR = groundRow - height;
    for (var r = topR; r < groundRow; r++) {
      this.set(col, r, r === topR ? 'pipeTL' : 'pipeBL');
      this.set(col + 1, r, r === topR ? 'pipeTR' : 'pipeBR');
    }
  };

  // 添加悬浮金币弧线或直线
  LevelBuilder.prototype.coinLine = function (startC, row, count, stepC) {
    var step = stepC || 1;
    for (var i = 0; i < count; i++) {
      this.coins.push({
        x: (startC + i * step + 0.5) * TILE,
        y: (row + 0.5) * TILE,
        collected: false,
        phase: i * 0.45
      });
    }
  };

  LevelBuilder.prototype.coinArc = function (centerC, peakRow, count) {
    for (var i = 0; i < count; i++) {
      var t = count > 1 ? i / (count - 1) - 0.5 : 0;
      var cx = centerC + t * (count - 1) * 0.95;
      var cy = peakRow + t * t * 4.2;
      this.coins.push({
        x: (cx + 0.5) * TILE,
        y: (cy + 0.5) * TILE,
        collected: false,
        phase: i * 0.5
      });
    }
  };

  LevelBuilder.prototype.addPlatform = function (col, row, widthTiles, axis, rangeTiles, speed, style) {
    var ox = col * TILE;
    var oy = row * TILE;
    this.movingPlatforms.push({
      x: ox,
      y: oy,
      w: widthTiles * TILE,
      h: Math.round(TILE * 0.56),
      prevX: ox,
      prevY: oy,
      dx: 0,
      dy: 0,
      axis: axis || 'x',
      originX: ox,
      originY: oy,
      range: (rangeTiles || 3) * TILE,
      speed: speed || 1.6,
      phase: 0,
      style: style || this.theme
    });
  };

  LevelBuilder.prototype.addEnemy = function (type, col, row, extra) {
    var e = {
      type: type, // 'slime' | 'spiky' | 'flyer'
      x: (col + 0.5) * TILE,
      y: (row + 0.5) * TILE
    };
    if (extra) {
      for (var k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k)) e[k] = extra[k];
      }
    }
    this.enemies.push(e);
  };

  // ==================== 关卡 1-1：阳光草地 ====================
  function buildLevel1() {
    var b = new LevelBuilder(136, 'meadow', LEVEL_META[0]);

    // 地面分段（预留适度跳坑，均在轻松一跳可达范围内）
    b.ground(0, 34, 13);
    b.ground(38, 66, 13);
    b.ground(70, 96, 13);
    b.ground(101, 135, 13);

    // 起始教学区：问号箱（奶瓶护盾 + 金币）与可顶砖
    b.set(11, 9, 'qblock', 'coin');
    b.set(15, 9, 'brick');
    b.set(16, 9, 'qblock', 'milk');
    b.set(17, 9, 'brick');
    b.set(18, 9, 'cracked');
    b.set(19, 9, 'qblock', 'coin');
    b.set(17, 5, 'qblock', 'coin');
    b.coinLine(15, 7, 4);

    // 障碍管与第一只小黑怪
    b.pipe(23, 13, 2);
    b.addEnemy('slime', 18, 12);
    b.addEnemy('slime', 28, 12);

    // 裂纹砖障碍墙：鼓励用 J/Shift 大肚冲撞一口气撞碎！
    b.fill(31, 10, 31, 12, 'cracked');
    b.set(32, 9, 'qblock', 'coin');
    b.coinLine(32, 11, 2);

    // 第一段跳坑与空中金币弧
    b.coinArc(36, 9.2, 5);
    b.pipe(42, 13, 3);
    b.addEnemy('slime', 46, 12);
    b.addEnemy('slime', 50, 12);

    // 弹簧弹跳高台（魔性 Duang 弹上高空拿气泡水二段跳！）
    b.set(53, 12, 'spring');
    b.fill(55, 7, 61, 7, 'brick');
    b.set(58, 7, 'qblock', 'bubble');
    b.coinLine(55, 5, 7);
    b.addEnemy('flyer', 62, 6, { amp: 46 });

    // 中途存档点
    b.checkpoint = { x: 65 * TILE, y: 13 * TILE, activated: false, anim: 0 };

    // 中后段：移动平台跨沟 + 裂纹砖秘密地下室（可用千斤坠砸穿）
    b.addPlatform(67, 10, 2.5, 'x', 2.2, 1.5, 'meadow');
    b.coinArc(68, 7.5, 4);

    b.fill(74, 9, 80, 9, 'brick');
    b.set(76, 9, 'cracked');
    b.set(77, 9, 'cracked');
    b.set(78, 9, 'qblock', 'milk');
    b.coinLine(75, 11, 5);
    b.addEnemy('spiky', 77, 12);
    b.addEnemy('slime', 84, 12);

    // 砖块阶梯与飞虫区
    b.pipe(88, 13, 2);
    b.set(92, 12, 'spring');
    b.addEnemy('flyer', 94, 7, { amp: 52 });
    b.addPlatform(97, 9, 2.5, 'y', 2.2, 1.8, 'meadow');
    b.coinArc(98, 6.2, 5);

    // 冲刺收尾区：尖刺怪 + 经典阶梯 + 终点旗杆
    b.addEnemy('slime', 105, 12);
    b.addEnemy('spiky', 110, 12);
    b.fill(113, 10, 113, 12, 'cracked');
    b.set(114, 10, 'qblock', 'coin');
    b.stairs(118, 12, 5, 1);

    b.spawn = { x: 2.5 * TILE, y: 11 * TILE };
    b.flag = { x: 128 * TILE, y: 13 * TILE, poleHeight: 7.2 * TILE, triggered: false, flagY: 0 };
    b.set(128, 12, 'hard');
    return finalizeLevel(b);
  }

  // ==================== 关卡 1-2：遗迹砖阵 ====================
  function buildLevel2() {
    var b = new LevelBuilder(146, 'ruins', LEVEL_META[1]);

    // 遗迹地面
    b.ground(0, 28, 13);
    b.ground(32, 58, 13);
    b.ground(63, 94, 13);
    b.ground(99, 145, 13);

    // 遗迹顶部天花板装饰走廊段（保留充足跳跃空间）
    b.fill(10, 1, 26, 2, 'hard');
    b.fill(44, 1, 56, 2, 'hard');

    // 开局能量补给 + 连续两堵裂纹砖墙（大肚冲撞爽快破阵！）
    b.set(7, 9, 'qblock', 'milk');
    b.set(9, 9, 'brick');
    b.fill(14, 10, 14, 12, 'cracked');
    b.fill(15, 10, 15, 12, 'cracked');
    b.coinLine(16, 11, 3);
    b.addEnemy('slime', 20, 12);

    b.fill(23, 9, 23, 12, 'cracked');
    b.set(25, 9, 'qblock', 'bubble');
    b.addEnemy('spiky', 26, 12);

    // 移动石台越过深渊
    b.addPlatform(29, 11, 2.4, 'y', 2.0, 1.7, 'ruins');
    b.coinArc(30, 8.0, 4);

    // 遗迹双层砖阵：上层高收益金币，中层裂纹地板可用空中 S/↓ 千斤坠砸穿直落宝库
    b.fill(35, 9, 45, 9, 'brick');
    b.set(39, 9, 'cracked');
    b.set(40, 9, 'cracked');
    b.set(41, 9, 'cracked');
    b.set(37, 9, 'qblock', 'coin');
    b.set(43, 9, 'qblock', 'coin');
    b.coinLine(38, 11, 5);
    b.addEnemy('slime', 38, 8);
    b.addEnemy('spiky', 44, 12);

    // 弹簧登顶遗迹高台
    b.set(49, 12, 'spring');
    b.fill(51, 6, 57, 6, 'hard');
    b.set(54, 6, 'qblock', 'milk');
    b.coinLine(51, 4, 6);
    b.addEnemy('flyer', 59, 6, { amp: 54 });

    // 横向移动遗迹石桥
    b.addPlatform(59.5, 10, 2.5, 'x', 2.4, 1.8, 'ruins');

    // 存档点
    b.checkpoint = { x: 65 * TILE, y: 13 * TILE, activated: false, anim: 0 };

    // 后半程：遗迹石柱 + 交替小怪与尖刺 + 裂纹破壁密室
    b.pipe(70, 13, 3);
    b.addEnemy('slime', 74, 12);
    b.addEnemy('spiky', 78, 12);
    b.fill(75, 8, 83, 8, 'brick');
    b.set(78, 8, 'cracked');
    b.set(79, 8, 'qblock', 'bubble');
    b.set(80, 8, 'cracked');
    b.coinLine(76, 6, 6);

    // 石阵阶梯与弹跳段
    b.fill(86, 10, 86, 12, 'cracked');
    b.set(88, 12, 'spring');
    b.fill(90, 7, 94, 7, 'hard');
    b.addEnemy('flyer', 96, 6, { amp: 60 });
    b.addPlatform(95.5, 9.5, 2.4, 'x', 2.0, 2.0, 'ruins');
    b.coinArc(96.5, 6.2, 5);

    // 最终破砖走廊与台阶
    b.addEnemy('slime', 104, 12);
    b.fill(108, 10, 108, 12, 'cracked');
    b.fill(112, 10, 112, 12, 'cracked');
    b.addEnemy('spiky', 110, 12);
    b.set(115, 9, 'qblock', 'coin');
    b.addEnemy('slime', 118, 12);
    b.addEnemy('flyer', 122, 7, { amp: 44 });
    b.stairs(126, 12, 6, 1);

    b.spawn = { x: 2.5 * TILE, y: 11 * TILE };
    b.flag = { x: 137 * TILE, y: 13 * TILE, poleHeight: 7.5 * TILE, triggered: false, flagY: 0 };
    b.set(137, 12, 'hard');
    return finalizeLevel(b);
  }

  // ==================== 关卡 1-3：浮空云端 ====================
  function buildLevel3() {
    var b = new LevelBuilder(154, 'sky', LEVEL_META[2]);

    // 起始云岛（开局就给气泡水，让玩家尽情享受空中二段跳！）
    b.ground(0, 14, 13);
    b.set(6, 9, 'qblock', 'bubble');
    b.set(9, 9, 'qblock', 'milk');
    b.coinLine(6, 7, 4);

    // 第一段浮空跳岛 + 弹簧飞跃
    b.fill(18, 11, 24, 12, 'ground');
    b.addEnemy('slime', 21, 10);
    b.set(23, 10, 'spring');
    b.coinArc(26.5, 5.5, 5);

    b.fill(28, 8, 36, 9, 'ground');
    b.set(32, 4, 'qblock', 'coin');
    b.addEnemy('spiky', 32, 7);
    b.addEnemy('flyer', 39, 7, { amp: 52 });

    // 双移动云端电梯
    b.addPlatform(39, 9, 2.5, 'x', 2.4, 1.9, 'sky');
    b.addPlatform(46, 10, 2.5, 'y', 2.6, 1.8, 'sky');
    b.coinLine(40, 6, 5);

    // 云端裂纹砖浮桥（踩过或冲撞碎裂，刺激感拉满）
    b.fill(52, 10, 62, 11, 'ground');
    b.fill(56, 7, 56, 9, 'cracked');
    b.set(58, 6, 'qblock', 'milk');
    b.addEnemy('slime', 54, 9);
    b.addEnemy('slime', 60, 9);

    // 弹簧冲云霄 + 存档云岛
    b.set(61, 9, 'spring');
    b.coinArc(65, 4.5, 6);
    b.fill(67, 11, 78, 12, 'ground');
    b.checkpoint = { x: 71 * TILE, y: 11 * TILE, activated: false, anim: 0 };
    b.set(74, 7, 'qblock', 'bubble');

    // 后半程：高低云岛交错 + 飞虫群 + 弹簧接力
    b.addPlatform(81, 10, 2.6, 'x', 2.6, 2.1, 'sky');
    b.addEnemy('flyer', 85, 6, { amp: 58 });
    b.fill(88, 9, 95, 10, 'ground');
    b.addEnemy('spiky', 91, 8);
    b.set(94, 8, 'spring');
    b.coinArc(98, 4.5, 5);

    b.fill(100, 7, 108, 8, 'ground');
    b.fill(104, 4, 104, 6, 'cracked');
    b.set(106, 3, 'qblock', 'coin');
    b.addEnemy('slime', 102, 6);
    b.addEnemy('flyer', 111, 6, { amp: 50 });

    // 连续高速浮空平台冲刺
    b.addPlatform(112, 9, 2.4, 'y', 2.4, 2.1, 'sky');
    b.addPlatform(118, 9, 2.4, 'x', 2.5, 2.2, 'sky');
    b.coinLine(113, 6, 6);

    // 终极云端岛与胜利旗杆
    b.ground(124, 153, 13);
    b.addEnemy('slime', 127, 12);
    b.addEnemy('spiky', 131, 12);
    b.set(134, 12, 'spring');
    b.stairs(136, 12, 5, 1);

    b.spawn = { x: 2.5 * TILE, y: 11 * TILE };
    b.flag = { x: 146 * TILE, y: 13 * TILE, poleHeight: 7.5 * TILE, triggered: false, flagY: 0 };
    b.set(146, 12, 'hard');
    return finalizeLevel(b);
  }

  // 封装运行时关卡对象与渲染方法
  function finalizeLevel(b) {
    var level = {
      index: b.meta.index,
      code: b.meta.code,
      name: b.meta.name,
      subtitle: b.meta.subtitle,
      theme: b.theme,
      cols: b.cols,
      rows: b.rows,
      tileSize: b.tileSize,
      width: b.width,
      height: b.height,
      grid: b.grid,
      movingPlatforms: b.movingPlatforms,
      coins: b.coins,
      enemySpawns: b.enemies,
      spawn: { x: b.spawn.x, y: b.spawn.y },
      checkpoint: b.checkpoint,
      flag: b.flag
    };

    level.getTile = function (c, r) {
      if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) return null;
      return this.grid[r][c];
    };

    level.setTile = function (c, r, tileObj) {
      if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) return;
      this.grid[r][c] = tileObj;
    };

    level.isSolid = function (c, r) {
      if (c < 0 || c >= this.cols) return true; // 左右边界墙
      if (r < 0) return false;
      if (r >= this.rows) return false; // 下方深渊
      var t = this.grid[r][c];
      return !!(t && t.type !== 'spring');
    };

    level.bumpTile = function (c, r) {
      var t = this.getTile(c, r);
      if (!t) return;
      t.bumpVy = -190;
    };

    level.triggerSpring = function (c, r) {
      var t = this.getTile(c, r);
      if (!t || t.type !== 'spring') return;
      t.springAnim = 1.0;
    };

    level.update = function (dt, timeSec) {
      // 更新方块顶起回弹与弹簧动画
      for (var r = 0; r < this.rows; r++) {
        var row = this.grid[r];
        for (var c = 0; c < this.cols; c++) {
          var t = row[c];
          if (!t) continue;
          if (t.bumpY !== 0 || t.bumpVy !== 0) {
            t.bumpY += t.bumpVy * dt;
            t.bumpVy += 1150 * dt;
            if (t.bumpY >= 0) {
              t.bumpY = 0;
              t.bumpVy = 0;
            }
          }
          if (t.springAnim > 0) {
            t.springAnim = Math.max(0, t.springAnim - dt * 3.8);
          }
        }
      }

      // 更新移动平台位置与帧位移（供玩家站立跟随）
      for (var i = 0; i < this.movingPlatforms.length; i++) {
        var p = this.movingPlatforms[i];
        p.prevX = p.x;
        p.prevY = p.y;
        var offset = Math.sin(timeSec * p.speed + p.phase) * p.range;
        if (p.axis === 'y') {
          p.y = p.originY + offset;
        } else {
          p.x = p.originX + offset;
        }
        p.dx = p.x - p.prevX;
        p.dy = p.y - p.prevY;
      }

      // 存档点与终点旗杆动画
      if (this.checkpoint && this.checkpoint.activated && this.checkpoint.anim < 1) {
        this.checkpoint.anim = Math.min(1, this.checkpoint.anim + dt * 3.5);
      }
      if (this.flag && this.flag.triggered && this.flag.flagY < 1) {
        this.flag.flagY = Math.min(1, this.flag.flagY + dt * 1.4);
      }
    };

    level.drawBackground = function (ctx, camX, viewW, viewH, timeSec) {
      drawThemeBackground(ctx, this.theme, camX, viewW, viewH, timeSec);
    };

    level.drawWorld = function (ctx, camX, viewW, viewH, timeSec) {
      var startC = Math.max(0, Math.floor(camX / TILE) - 1);
      var endC = Math.min(this.cols - 1, Math.ceil((camX + viewW) / TILE) + 1);

      // 1. 静态地形与砖块
      for (var r = 0; r < this.rows; r++) {
        for (var c = startC; c <= endC; c++) {
          var t = this.grid[r][c];
          if (!t) continue;
          var x = c * TILE - camX;
          var y = r * TILE + t.bumpY;
          var hasAbove = r > 0 && this.grid[r - 1][c] && this.grid[r - 1][c].type === 'ground';
          drawTile(ctx, t, x, y, TILE, this.theme, hasAbove, timeSec);
        }
      }

      // 2. 移动平台
      for (var i = 0; i < this.movingPlatforms.length; i++) {
        var p = this.movingPlatforms[i];
        var px = p.x - camX;
        if (px + p.w < -40 || px > viewW + 40) continue;
        drawMovingPlatform(ctx, p, px, p.y);
      }

      // 3. 悬浮金币
      for (var k = 0; k < this.coins.length; k++) {
        var coin = this.coins[k];
        if (coin.collected) continue;
        var cx = coin.x - camX;
        if (cx < -30 || cx > viewW + 30) continue;
        drawCoin(ctx, cx, coin.y + Math.sin(timeSec * 4.5 + coin.phase) * 4, timeSec + coin.phase);
      }

      // 4. 存档点旗帜
      if (this.checkpoint) {
        var cpx = this.checkpoint.x - camX;
        if (cpx > -60 && cpx < viewW + 60) {
          drawCheckpoint(ctx, cpx, this.checkpoint.y, this.checkpoint.activated, timeSec);
        }
      }

      // 5. 终点旗杆与小城堡
      if (this.flag) {
        var fx = this.flag.x - camX;
        if (fx > -120 && fx < viewW + 240) {
          drawGoalFlag(ctx, fx, this.flag.y, this.flag.poleHeight, this.flag.flagY, timeSec);
        }
      }
    };

    return level;
  }

  // ==================== 主题视差背景绘制 ====================
  function drawThemeBackground(ctx, theme, camX, w, h, timeSec) {
    var grad = ctx.createLinearGradient(0, 0, 0, h);
    if (theme === 'ruins') {
      grad.addColorStop(0, '#3b2454');
      grad.addColorStop(0.55, '#a85549');
      grad.addColorStop(1, '#f4a261');
    } else if (theme === 'sky') {
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.6, '#93e5ff');
      grad.addColorStop(1, '#fff3d6');
    } else {
      grad.addColorStop(0, '#38b6ff');
      grad.addColorStop(0.65, '#8ee3ff');
      grad.addColorStop(1, '#daf8ff');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (theme === 'meadow') {
      // 太阳
      ctx.save();
      ctx.fillStyle = 'rgba(255, 241, 140, 0.35)';
      ctx.beginPath();
      ctx.arc(w - 110, 82, 54, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe259';
      ctx.beginPath();
      ctx.arc(w - 110, 82, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 远景云朵
      drawCloudLayer(ctx, camX * 0.16, w, 92, 'rgba(255,255,255,0.88)', timeSec);

      // 远山与近处柔和草丘
      drawHills(ctx, camX * 0.25, w, h, 380, 95, '#6ec98e');
      drawHills(ctx, camX * 0.45, w, h, 430, 70, '#46ab6b');
    } else if (theme === 'ruins') {
      // 夕阳大圆盘
      ctx.fillStyle = 'rgba(255, 209, 102, 0.72)';
      ctx.beginPath();
      ctx.arc(w * 0.72, 130, 56, 0, Math.PI * 2);
      ctx.fill();

      // 远景古遗迹石柱剪影
      var pShift = (camX * 0.24) % 220;
      ctx.fillStyle = 'rgba(54, 31, 66, 0.42)';
      for (var x = -pShift - 220; x < w + 220; x += 220) {
        ctx.fillRect(x + 30, 210, 38, h - 210);
        ctx.fillRect(x + 22, 200, 54, 14);
        ctx.fillRect(x + 120, 260, 44, h - 260);
        ctx.fillRect(x + 112, 250, 60, 14);
        // 残破拱梁
        ctx.fillRect(x + 34, 285, 110, 16);
      }

      // 飘浮金色尘埃微粒
      ctx.fillStyle = 'rgba(255, 230, 150, 0.45)';
      for (var i = 0; i < 18; i++) {
        var dx = ((i * 97 - camX * 0.35) % (w + 40) + (w + 40)) % (w + 40) - 20;
        var dy = 80 + ((i * 53 + timeSec * 14) % (h - 140));
        ctx.beginPath();
        ctx.arc(dx, dy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // 浮空云端彩虹弧
      ctx.save();
      var rx = w * 0.52 - ((camX * 0.08) % 240);
      var colors = [
        'rgba(255,107,107,0.22)',
        'rgba(255,217,61,0.22)',
        'rgba(107,203,119,0.22)',
        'rgba(77,150,255,0.22)'
      ];
      for (var c = 0; c < colors.length; c++) {
        ctx.strokeStyle = colors[c];
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.arc(rx, h + 20, 320 - c * 14, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      }
      ctx.restore();

      // 高空多层翻涌云海
      drawCloudLayer(ctx, camX * 0.14, w, 96, 'rgba(255,255,255,0.84)', timeSec);
      drawCloudLayer(ctx, camX * 0.28 + 120, w, 240, 'rgba(255,255,255,0.6)', timeSec * 0.7);
      drawHills(ctx, camX * 0.32, w, h, 470, 56, 'rgba(255,255,255,0.75)');
    }
  }

  function drawCloudLayer(ctx, shift, w, baseY, color, timeSec) {
    ctx.fillStyle = color;
    var span = 260;
    var offset = (shift + timeSec * 8) % span;
    for (var x = -offset - span; x < w + span; x += span) {
      var cy = baseY + Math.sin(x * 0.02) * 18;
      ctx.beginPath();
      ctx.arc(x, cy, 24, 0, Math.PI * 2);
      ctx.arc(x + 22, cy - 10, 30, 0, Math.PI * 2);
      ctx.arc(x + 48, cy - 4, 24, 0, Math.PI * 2);
      ctx.arc(x + 26, cy + 8, 22, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHills(ctx, shift, w, h, baseY, amp, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    var step = 36;
    for (var x = 0; x <= w + step; x += step) {
      var wx = x + shift;
      var y = baseY - Math.abs(Math.sin(wx * 0.0045)) * amp - Math.sin(wx * 0.011) * 16;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }

  // ==================== 各类砖块与道具格绘制 ====================
  function drawTile(ctx, tile, x, y, s, theme, hasAbove, timeSec) {
    var type = tile.type;

    if (type === 'ground') {
      if (theme === 'ruins') {
        ctx.fillStyle = '#5c4b51';
        ctx.fillRect(x, y, s, s);
        ctx.strokeStyle = '#3c2f34';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
        if (!hasAbove) {
          ctx.fillStyle = '#c89b6e';
          ctx.fillRect(x, y, s, 8);
          ctx.fillStyle = '#e7c89f';
          ctx.fillRect(x + 2, y + 1, s - 4, 3);
        }
      } else if (theme === 'sky') {
        ctx.fillStyle = '#dbeafe';
        ctx.fillRect(x, y, s, s);
        ctx.fillStyle = '#bfdbfe';
        ctx.fillRect(x, y + s - 8, s, 8);
        if (!hasAbove) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x, y, s, 11);
          ctx.fillStyle = '#88c999';
          ctx.fillRect(x, y + 10, s, 4);
        }
        ctx.strokeStyle = 'rgba(147, 197, 253, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
      } else {
        // 阳光草地土块
        ctx.fillStyle = '#a46434';
        ctx.fillRect(x, y, s, s);
        ctx.fillStyle = '#874f25';
        ctx.fillRect(x + 4, y + 14, 7, 5);
        ctx.fillRect(x + 21, y + 23, 8, 5);
        if (!hasAbove) {
          ctx.fillStyle = '#38b04a';
          ctx.fillRect(x, y, s, 10);
          ctx.fillStyle = '#73e27a';
          ctx.fillRect(x, y, s, 4);
          ctx.fillStyle = '#257d34';
          ctx.fillRect(x, y + 9, s, 2.5);
        }
      }
      return;
    }

    if (type === 'brick') {
      ctx.fillStyle = theme === 'ruins' ? '#8c5346' : '#c96a32';
      ctx.fillRect(x, y, s, s);
      ctx.strokeStyle = '#5c2d14';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
      ctx.beginPath();
      ctx.moveTo(x, y + s * 0.5);
      ctx.lineTo(x + s, y + s * 0.5);
      ctx.moveTo(x + s * 0.5, y);
      ctx.lineTo(x + s * 0.5, y + s * 0.5);
      ctx.moveTo(x + s * 0.25, y + s * 0.5);
      ctx.lineTo(x + s * 0.25, y + s);
      ctx.moveTo(x + s * 0.75, y + s * 0.5);
      ctx.lineTo(x + s * 0.75, y + s);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 224, 178, 0.28)';
      ctx.fillRect(x + 2, y + 2, s - 4, 3);
      return;
    }

    if (type === 'cracked') {
      // 裂纹砖：高亮脆裂纹路，提示可用大肚冲撞或千斤坠砸碎
      ctx.fillStyle = '#b97b45';
      ctx.fillRect(x, y, s, s);
      ctx.strokeStyle = '#543217';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);

      ctx.strokeStyle = '#2b190b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x + 6, y + 4);
      ctx.lineTo(x + 16, y + 15);
      ctx.lineTo(x + 12, y + 24);
      ctx.lineTo(x + 24, y + 32);
      ctx.moveTo(x + 16, y + 15);
      ctx.lineTo(x + 29, y + 11);
      ctx.moveTo(x + 27, y + 22);
      ctx.lineTo(x + 18, y + 20);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 232, 165, 0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 3, y + 3, s - 6, s - 6);
      return;
    }

    if (type === 'qblock') {
      var glow = 0.5 + 0.5 * Math.sin(timeSec * 6);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(x, y, s, s);
      ctx.fillStyle = 'rgba(255, 238, 130, ' + (0.45 + glow * 0.35) + ')';
      ctx.fillRect(x + 3, y + 3, s - 6, s - 6);
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);

      // 四角铆钉
      ctx.fillStyle = '#78350f';
      ctx.fillRect(x + 4, y + 4, 3, 3);
      ctx.fillRect(x + s - 7, y + 4, 3, 3);
      ctx.fillRect(x + 4, y + s - 7, 3, 3);
      ctx.fillRect(x + s - 7, y + s - 7, 3, 3);

      // 问号
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 22px Consolas, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', x + s * 0.5 + 1, y + s * 0.54 + 1);
      ctx.fillStyle = '#92400e';
      ctx.fillText('?', x + s * 0.5, y + s * 0.54);
      return;
    }

    if (type === 'used') {
      ctx.fillStyle = '#8d7b68';
      ctx.fillRect(x, y, s, s);
      ctx.strokeStyle = '#4e4135';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
      ctx.fillStyle = '#4e4135';
      ctx.fillRect(x + 5, y + 5, 3, 3);
      ctx.fillRect(x + s - 8, y + 5, 3, 3);
      ctx.fillRect(x + 5, y + s - 8, 3, 3);
      ctx.fillRect(x + s - 8, y + s - 8, 3, 3);
      return;
    }

    if (type === 'hard') {
      ctx.fillStyle = theme === 'sky' ? '#94a3b8' : '#7c6f64';
      ctx.fillRect(x, y, s, s);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x + 2, y + 2, s - 4, 5);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x + 2, y + s - 6, s - 4, 4);
      ctx.strokeStyle = '#3f3832';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
      return;
    }

    if (type === 'spring') {
      var stretch = tile.springAnim > 0 ? Math.sin(tile.springAnim * Math.PI * 2) * 8 : 0;
      var topY = y + 14 - stretch;
      // 底部铁座
      ctx.fillStyle = '#475569';
      ctx.fillRect(x + 4, y + s - 7, s - 8, 7);
      // 弹簧螺旋线圈
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + 10, y + s - 7);
      ctx.lineTo(x + s - 10, topY + (y + s - 7 - topY) * 0.66);
      ctx.lineTo(x + 10, topY + (y + s - 7 - topY) * 0.33);
      ctx.lineTo(x + s - 10, topY + 6);
      ctx.stroke();
      // 弹跳红黄顶盖
      ctx.fillStyle = '#ff4d6d';
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x + 2, topY, s - 4, 10, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd53d';
      ctx.fillRect(x + 7, topY + 2, s - 14, 3);
      return;
    }

    if (type === 'pipeTL' || type === 'pipeTR' || type === 'pipeBL' || type === 'pipeBR') {
      var isTop = type === 'pipeTL' || type === 'pipeTR';
      var isLeft = type === 'pipeTL' || type === 'pipeBL';
      var bodyColor = theme === 'ruins' ? '#5e8c61' : '#2fb653';
      var hiColor = theme === 'ruins' ? '#95c998' : '#7df28d';
      var darkColor = theme === 'ruins' ? '#2c4a2f' : '#186b31';

      var ox = isTop ? (isLeft ? x - 3 : x) : x + (isLeft ? 2 : 0);
      var ow = isTop ? s + 3 : s - 2;
      ctx.fillStyle = bodyColor;
      ctx.fillRect(ox, y, ow, s);
      if (isLeft) {
        ctx.fillStyle = hiColor;
        ctx.fillRect(ox + 6, y, 8, s);
      } else {
        ctx.fillStyle = darkColor;
        ctx.fillRect(ox + ow - 10, y, 10, s);
      }
      ctx.strokeStyle = '#123e1e';
      ctx.lineWidth = 2;
      ctx.strokeRect(ox, y, ow, s);
    }
  }

  function drawMovingPlatform(ctx, p, x, y) {
    ctx.save();
    ctx.fillStyle = p.style === 'sky' ? '#ffffff' : p.style === 'ruins' ? '#d4a373' : '#f59e0b';
    ctx.strokeStyle = p.style === 'sky' ? '#38bdf8' : '#6b5b35';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x, y, p.w, p.h, 8);
    ctx.fill();
    ctx.stroke();

    // 平台底部活力条纹
    ctx.fillStyle = p.style === 'sky' ? '#88c999' : '#ffd53d';
    ctx.fillRect(x + 8, y + 4, p.w - 16, 4);
    ctx.restore();
  }

  function drawCoin(ctx, x, y, t) {
    var scaleX = 0.35 + 0.65 * Math.abs(Math.cos(t * 3.2));
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scaleX, 1);
    ctx.fillStyle = '#ffd53d';
    ctx.strokeStyle = '#9a6700';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff5b8';
    ctx.fillRect(-2.5, -5.5, 5, 11);
    ctx.restore();
  }

  function drawCheckpoint(ctx, x, groundY, activated, timeSec) {
    var h = 72;
    ctx.save();
    // 旗杆
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.fillRect(x - 3, groundY - h, 6, h);
    ctx.strokeRect(x - 3, groundY - h, 6, h);

    // 旗面
    var wave = activated ? Math.sin(timeSec * 8) * 3 : 0;
    ctx.fillStyle = activated ? '#22c55e' : '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(x + 3, groundY - h + 4);
    ctx.lineTo(x + 36, groundY - h + 15 + wave);
    ctx.lineTo(x + 3, groundY - h + 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 顶端球
    ctx.fillStyle = activated ? '#ffd53d' : '#cbd5e1';
    ctx.beginPath();
    ctx.arc(x, groundY - h, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawGoalFlag(ctx, x, groundY, poleH, slideProgress, timeSec) {
    ctx.save();
    // 底座
    ctx.fillStyle = '#6b5b35';
    ctx.fillRect(x - 16, groundY - 12, 32, 12);

    // 高耸终点旗杆
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.fillRect(x - 4, groundY - poleH, 8, poleH - 12);
    ctx.strokeRect(x - 4, groundY - poleH, 8, poleH - 12);

    // 顶端大金球
    ctx.fillStyle = '#ffd53d';
    ctx.strokeStyle = '#92400e';
    ctx.beginPath();
    ctx.arc(x, groundY - poleH, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 可滑落的奶蛙胜利大旗
    var fy = groundY - poleH + 16 + slideProgress * (poleH - 68);
    var wave = Math.sin(timeSec * 6) * 4;
    ctx.fillStyle = '#ff4d6d';
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 4, fy);
    ctx.lineTo(x + 56, fy + 16 + wave);
    ctx.lineTo(x + 4, fy + 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 旗上迷你奶蛙星标
    ctx.fillStyle = '#ffd53d';
    ctx.beginPath();
    ctx.arc(x + 22, fy + 17 + wave * 0.4, 6, 0, Math.PI * 2);
    ctx.fill();

    // 右侧终点奶蛙小城堡装饰
    var cx = x + 92;
    var cy = groundY;
    ctx.fillStyle = '#f5dfb0';
    ctx.strokeStyle = '#6b5b35';
    ctx.lineWidth = 2.5;
    ctx.fillRect(cx, cy - 108, 86, 108);
    ctx.strokeRect(cx, cy - 108, 86, 108);
    // 城垛
    for (var m = 0; m < 4; m++) {
      ctx.fillRect(cx + m * 22, cy - 124, 16, 16);
      ctx.strokeRect(cx + m * 22, cy - 124, 16, 16);
    }
    // 拱门
    ctx.fillStyle = '#3b2818';
    ctx.beginPath();
    ctx.arc(cx + 43, cy - 32, 18, Math.PI, 0);
    ctx.lineTo(cx + 61, cy);
    ctx.lineTo(cx + 25, cy);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  NM.Levels = {
    TILE: TILE,
    ROWS: ROWS,
    COUNT: LEVEL_META.length,
    META: LEVEL_META,
    getMeta: function (idx) {
      return LEVEL_META[idx] || LEVEL_META[0];
    },
    create: function (idx) {
      if (idx === 1) return buildLevel2();
      if (idx === 2) return buildLevel3();
      return buildLevel1();
    }
  };
})(window);
