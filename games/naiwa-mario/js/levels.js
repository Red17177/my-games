(function (global) {
  'use strict';

  var NM = (global.NaiwaMario = global.NaiwaMario || {});

  var TILE = 36;
  var ROWS = 15; // 15 * 36 = 540px
  var DEFAULT_MAX_SCREEN_ENEMIES = 6; // 同屏最大怪物数量上限，防止卡顿

  // 关卡元数据（供选关 UI 与 HUD 使用）
  var LEVEL_META = [
    { index: 0, code: '1-1', name: '阳光草地', subtitle: '轻松跳跃、撞碎裂纹砖，小心绿色大水管！' },
    { index: 1, code: '1-2', name: '遗迹砖阵', subtitle: '用大肚冲撞与千斤坠打通遗迹砖阵！' },
    { index: 2, code: '1-3', name: '浮空云端', subtitle: '乘着移动云台与弹簧一路冲向终点！' }
  ];

  function makeTile(type, loot) {
    return {
      type: type,
      loot: loot || null, // 问号箱掉落物: 'coin' | 'milk' | 'bubble'
      bumpY: 0,
      bumpVy: 0,
      springAnim: 0
    };
  }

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

    this.pipes = [];
    this.movingPlatforms = [];
    this.coins = [];
    this.enemies = [];
    this.maxScreenEnemies = DEFAULT_MAX_SCREEN_ENEMIES;
    this.spawn = { x: 2.5 * TILE, y: 13 * TILE };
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

  // 建造逐级 +1 格的平滑台阶（每级仅高 1 格 = 36px，轻松连跳）
  LevelBuilder.prototype.stairs = function (startC, baseRow, steps, dir) {
    var d = dir || 1;
    for (var i = 0; i < steps; i++) {
      var h = d > 0 ? i + 1 : steps - i;
      for (var k = 0; k < h; k++) {
        this.set(startC + i, baseRow - k, 'hard');
      }
    }
  };

  // 新增绿色大水管（宽度 2 格，默认高度 2 格 = 72px，普通跳跃轻松跃上）
  // 同时写入碰撞格并记录到 level.pipes 供刷怪系统与立体渲染使用
  LevelBuilder.prototype.addPipe = function (col, groundRow, height, opts) {
    var h = Math.max(1, Math.min(2, height || 2)); // 强制高度不超过 2 格，杜绝跳不过去
    var topR = groundRow - h;
    for (var r = topR; r < groundRow; r++) {
      this.set(col, r, r === topR ? 'pipeTL' : 'pipeBL');
      this.set(col + 1, r, r === topR ? 'pipeTR' : 'pipeBR');
    }

    var cfg = opts || {};
    var interval = cfg.spawnInterval != null ? cfg.spawnInterval : 6.0;
    this.pipes.push({
      id: this.pipes.length + 1,
      col: col,
      groundRow: groundRow,
      height: h,
      x: col * TILE,
      y: topR * TILE,
      w: 2 * TILE,
      h: h * TILE,
      spawnX: (col + 1) * TILE,
      spawnY: topR * TILE,
      spawnType: cfg.spawnType || 'slime',
      spawnInterval: interval,
      spawnTimer: cfg.initialDelay != null ? cfg.initialDelay : Math.min(2.4, interval * 0.4),
      maxAliveOnScreen: cfg.maxAliveOnScreen || this.maxScreenEnemies,
      maxFromPipe: cfg.maxFromPipe || 2,
      spawnAnim: 0
    });
  };

  // 添加悬浮金币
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
      var cx = centerC + t * (count - 1) * 0.85;
      var cy = peakRow + t * t * 3.2;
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
      range: (rangeTiles || 2) * TILE,
      speed: speed || 1.4,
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

  // =========================================================================
  // 关卡 1-1：阳光草地
  // 地形安全原则：
  // - 起点 col 0~12 完全开阔，无障碍
  // - 所有必经高度差 <= 2 格（72px），远小于单跳最大高度 114.5px
  // - 所有裸跳沟壑宽度 = 2 格（72px），轻松一跳跨越
  // - 3 根绿色大水管（高 2 格），每 6 秒刷怪并受同屏上限控制
  // =========================================================================
  function buildLevel1() {
    var b = new LevelBuilder(128, 'meadow', LEVEL_META[0]);
    b.maxScreenEnemies = 6;

    // 地面分段：裸跳沟壑全部严格 <= 2 格（38~39、90~91），移动平台沟壑 4 格（67~70）
    b.ground(0, 37, 13);
    b.ground(40, 66, 13);
    b.ground(71, 89, 13);
    b.ground(92, 127, 13);

    // 1. 开阔起跑区 + 低空问号箱与可踩砖块（row 10 轻松头顶，row 11 轻松踏上）
    b.coinLine(6, 11, 3);
    b.set(13, 10, 'qblock', 'coin');
    b.set(16, 10, 'brick');
    b.set(17, 10, 'qblock', 'milk');
    b.set(18, 10, 'brick');
    b.set(19, 10, 'qblock', 'coin');
    b.coinLine(16, 8, 4);
    b.addEnemy('slime', 18, 12);

    // 2. 第一根绿色大水管（高 2 格，一跳轻松踩顶，每 6 秒刷 1 只小黑怪）
    b.addPipe(23, 13, 2, { spawnType: 'slime', spawnInterval: 6.0, initialDelay: 2.2 });

    // 3. 裂纹砖小矮墙（仅高 2 格 row 11~12：大肚冲撞爽快撞碎，普通跳也能直接跳过，绝不卡死）
    b.fill(30, 11, 30, 12, 'cracked');
    b.set(32, 10, 'qblock', 'coin');
    b.coinLine(31, 11, 3);

    // 4. 第一道小沟壑（仅宽 2 格：col 38~39）+ 空中金币弧
    b.coinArc(38.5, 9.6, 4);

    // 5. 平缓二层草地平台（row 11 高 2 格，轻松上；row 9 再高 2 格，阶梯式轻松上）
    b.addEnemy('slime', 44, 12);
    b.fill(46, 11, 49, 11, 'brick');
    b.fill(51, 9, 55, 9, 'brick');
    b.set(53, 9, 'qblock', 'bubble');
    b.coinLine(51, 7, 5);

    // 弹簧也可直接弹上 row 9 高台（双路径设计）
    b.set(44, 12, 'spring');

    // 6. 第二根绿色大水管（col 58，高 2 格，每 6.5 秒刷小黑怪）
    b.addPipe(58, 13, 2, { spawnType: 'slime', spawnInterval: 6.5, initialDelay: 2.8 });

    // 7. 中途存档点（宽阔安全区）
    b.checkpoint = { x: 64 * TILE, y: 13 * TILE, activated: false, anim: 0 };

    // 8. 宽大横向移动平台跨越 4 格沟壑（col 67~70，平台宽 3 格，左右行程覆盖两岸）
    b.addPlatform(67.5, 11.5, 3, 'x', 1.4, 1.35, 'meadow');
    b.coinArc(68.5, 9.2, 4);

    // 9. 中后段砖块小阵 + 尖刺怪教学区
    b.fill(75, 10, 81, 10, 'brick');
    b.set(77, 10, 'cracked');
    b.set(78, 10, 'qblock', 'milk');
    b.set(79, 10, 'cracked');
    b.coinLine(76, 8, 5);
    b.addEnemy('spiky', 78, 12);
    b.addEnemy('flyer', 85, 8, { amp: 32 });

    // 10. 第二道小沟壑（仅宽 2 格：col 90~91）
    b.coinArc(90.5, 9.6, 4);

    // 11. 第三根绿色大水管（col 96，高 2 格，每 6 秒刷小黑怪）
    b.addPipe(96, 13, 2, { spawnType: 'slime', spawnInterval: 6.0, initialDelay: 2.5 });
    b.addEnemy('slime', 102, 12);

    // 12. 收尾矮裂纹墙 + 平滑 4 级阶梯 + 终点旗杆
    b.fill(106, 11, 106, 12, 'cracked');
    b.set(108, 10, 'qblock', 'coin');
    b.stairs(112, 12, 4, 1);

    b.spawn = { x: 2.5 * TILE, y: 13 * TILE };
    b.flag = { x: 121 * TILE, y: 13 * TILE, poleHeight: 7 * TILE, triggered: false, flagY: 0 };
    b.set(121, 12, 'hard');
    return finalizeLevel(b);
  }

  // =========================================================================
  // 关卡 1-2：遗迹砖阵
  // 同样严守安全高度差 <= 2 格、裸跳沟壑 <= 2 格，配 3 根绿色大水管
  // =========================================================================
  function buildLevel2() {
    var b = new LevelBuilder(136, 'ruins', LEVEL_META[1]);
    b.maxScreenEnemies = 6;

    // 遗迹地面：裸跳沟壑 2 格（30~31、93~94），平台沟壑 4 格（60~63）
    b.ground(0, 29, 13);
    b.ground(32, 59, 13);
    b.ground(64, 92, 13);
    b.ground(95, 135, 13);

    // 高空遗迹石梁装饰（保留 8 格以上充足跳跃空间，绝不顶头卡住）
    b.fill(14, 1, 28, 2, 'hard');
    b.fill(46, 1, 58, 2, 'hard');

    // 1. 开阔起跑区 + 能量补给 + 2 格高裂纹砖阵（撞碎爽快，跳过也轻松）
    b.coinLine(6, 11, 3);
    b.set(11, 10, 'qblock', 'milk');
    b.set(13, 10, 'brick');
    b.fill(16, 11, 16, 12, 'cracked');
    b.coinLine(17, 11, 2);
    b.addEnemy('slime', 20, 12);

    // 2. 第一根绿色大水管（col 24，高 2 格，每 6 秒刷小黑怪）
    b.addPipe(24, 13, 2, { spawnType: 'slime', spawnInterval: 6.0, initialDelay: 2.4 });
    b.set(27, 10, 'qblock', 'bubble');

    // 3. 2 格小深渊（col 30~31）
    b.coinArc(30.5, 9.6, 4);

    // 4. 遗迹双层砖阵：第一层 row 11（轻松跳上），第二层 row 9（再跳 2 格轻松上）
    b.fill(35, 11, 38, 11, 'brick');
    b.fill(40, 9, 48, 9, 'brick');
    b.set(43, 9, 'cracked');
    b.set(44, 9, 'cracked');
    b.set(45, 9, 'cracked');
    b.set(41, 9, 'qblock', 'coin');
    b.set(47, 9, 'qblock', 'coin');
    b.coinLine(42, 11, 5);
    b.addEnemy('slime', 42, 8);
    b.addEnemy('spiky', 46, 12);

    // 5. 弹簧 + 遗迹高台
    b.set(52, 12, 'spring');
    b.fill(54, 8, 58, 8, 'hard');
    b.set(56, 8, 'qblock', 'milk');
    b.coinLine(54, 6, 5);

    // 6. 宽大横向移动石桥跨越 4 格深渊（col 60~63）
    b.addPlatform(60.5, 11.5, 3, 'x', 1.4, 1.45, 'ruins');
    b.coinArc(61.5, 9.0, 4);

    // 7. 存档点 + 第二根绿色大水管（col 70，每 6 秒刷尖刺怪）
    b.checkpoint = { x: 66 * TILE, y: 13 * TILE, activated: false, anim: 0 };
    b.addPipe(70, 13, 2, { spawnType: 'spiky', spawnInterval: 6.5, initialDelay: 3.0 });

    // 8. 砖阵中段与飞虫
    b.fill(76, 10, 83, 10, 'brick');
    b.set(79, 10, 'qblock', 'bubble');
    b.set(80, 10, 'cracked');
    b.coinLine(77, 8, 5);
    b.addEnemy('slime', 78, 12);
    b.addEnemy('flyer', 87, 8, { amp: 34 });

    // 9. 2 格小沟壑（col 93~94）
    b.coinArc(93.5, 9.6, 4);

    // 10. 第三根绿色大水管（col 100，每 5.8 秒刷小黑怪）+ 破砖冲刺
    b.addPipe(100, 13, 2, { spawnType: 'slime', spawnInterval: 5.8, initialDelay: 2.2 });
    b.fill(107, 11, 107, 12, 'cracked');
    b.addEnemy('spiky', 110, 12);
    b.fill(113, 11, 113, 12, 'cracked');
    b.set(115, 10, 'qblock', 'coin');
    b.addEnemy('slime', 117, 12);

    // 11. 终点阶梯与旗杆
    b.stairs(121, 12, 4, 1);
    b.spawn = { x: 2.5 * TILE, y: 13 * TILE };
    b.flag = { x: 129 * TILE, y: 13 * TILE, poleHeight: 7.2 * TILE, triggered: false, flagY: 0 };
    b.set(129, 12, 'hard');
    return finalizeLevel(b);
  }

  // =========================================================================
  // 关卡 1-3：浮空云端
  // 彻底重构云岛高度与间距：
  // - 裸跳云岛间距全部 = 2 格，且每次上升不超过 1~2 格（普通跳跃无需二段跳也能轻松过）
  // - 宽大移动云台衔接长距离云海
  // - 3 根绿色大水管坐落在宽敞云岛上，每 6 秒刷怪
  // =========================================================================
  function buildLevel3() {
    var b = new LevelBuilder(140, 'sky', LEVEL_META[2]);
    b.maxScreenEnemies = 6;

    // 1. 开阔起跑云岛（col 0~15），开局提供气泡水与能量奶瓶
    b.ground(0, 15, 13);
    b.set(8, 10, 'qblock', 'bubble');
    b.set(11, 10, 'qblock', 'milk');
    b.coinLine(8, 8, 4);

    // 2. 平缓上升云岛阶梯（间距严格 2 格，每次最多升高 1 格：row 13 -> 12 -> 11）
    b.fill(18, 12, 24, 13, 'ground');
    b.addEnemy('slime', 21, 11);
    b.coinLine(19, 10, 4);

    // 第一根绿色大水管坐落于第二云岛（col 27~35，row 11）
    b.fill(27, 11, 35, 12, 'ground');
    b.addPipe(30, 11, 2, { spawnType: 'slime', spawnInterval: 6.0, initialDelay: 2.5 });
    b.set(34, 8, 'qblock', 'coin');

    // 3. 宽大横向移动云台跨越云海（col 36~41，平台宽 3 格）
    b.addPlatform(37.5, 11, 3, 'x', 1.6, 1.45, 'sky');
    b.coinArc(39, 8.8, 4);

    // 4. 云中跳岛 + 弹簧高空彩蛋（主路径无需弹簧也能稳过）
    b.fill(42, 11, 51, 12, 'ground');
    b.addEnemy('spiky', 46, 10);
    b.set(49, 10, 'spring');
    b.fill(51, 7, 56, 7, 'brick');
    b.set(53, 7, 'qblock', 'milk');
    b.coinLine(51, 5, 6);

    // 下方主路云岛（间距 2 格：col 52~53）
    b.fill(54, 12, 62, 13, 'ground');
    b.fill(58, 10, 58, 11, 'cracked');
    b.addEnemy('slime', 60, 11);

    // 5. 存档云岛（间距 2 格：col 63~64）
    b.fill(65, 12, 77, 13, 'ground');
    b.checkpoint = { x: 68 * TILE, y: 12 * TILE, activated: false, anim: 0 };
    b.set(71, 9, 'qblock', 'bubble');
    // 第二根绿色大水管（col 74，每 6 秒刷空中飞虫）
    b.addPipe(74, 12, 2, { spawnType: 'flyer', spawnInterval: 6.5, initialDelay: 2.8 });

    // 6. 上下移动云端电梯 + 横向云桥（全部宽 3 格，平稳好落脚）
    b.addPlatform(79.5, 11, 3, 'y', 1.5, 1.4, 'sky');
    b.coinLine(80, 8, 3);

    b.fill(84, 11, 92, 12, 'ground');
    b.addEnemy('slime', 87, 10);
    b.addEnemy('flyer', 91, 7, { amp: 32 });

    b.addPlatform(94, 11, 3, 'x', 1.6, 1.5, 'sky');
    b.coinArc(95.5, 8.6, 4);

    // 7. 后段云岛 + 第三根绿色大水管（col 104，每 5.8 秒刷小黑怪）
    b.fill(99, 11, 109, 12, 'ground');
    b.addPipe(104, 11, 2, { spawnType: 'slime', spawnInterval: 5.8, initialDelay: 2.4 });
    b.coinLine(100, 9, 3);

    // 间距 2 格跳向终点大云岛（col 110~111，且从 row 11 落向 row 13，超级轻松！）
    b.coinArc(110.5, 9.2, 4);
    b.ground(112, 139, 13);
    b.addEnemy('slime', 116, 12);
    b.addEnemy('spiky', 120, 12);
    b.stairs(124, 12, 4, 1);

    b.spawn = { x: 2.5 * TILE, y: 13 * TILE };
    b.flag = { x: 133 * TILE, y: 13 * TILE, poleHeight: 7.2 * TILE, triggered: false, flagY: 0 };
    b.set(133, 12, 'hard');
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
      pipes: b.pipes,
      maxScreenEnemies: b.maxScreenEnemies,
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
      if (c < 0 || c >= this.cols) return true;
      if (r < 0) return false;
      if (r >= this.rows) return false;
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

      // 衰减水管刷怪动画
      for (var pIdx = 0; pIdx < this.pipes.length; pIdx++) {
        if (this.pipes[pIdx].spawnAnim > 0) {
          this.pipes[pIdx].spawnAnim = Math.max(0, this.pipes[pIdx].spawnAnim - dt * 2.8);
        }
      }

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

      // 1. 静态地形与砖块（水管单独由立体绘制器渲染，更圆润饱满）
      for (var r = 0; r < this.rows; r++) {
        for (var c = startC; c <= endC; c++) {
          var t = this.grid[r][c];
          if (!t) continue;
          if (t.type === 'pipeTL' || t.type === 'pipeTR' || t.type === 'pipeBL' || t.type === 'pipeBR') {
            continue;
          }
          var x = c * TILE - camX;
          var y = r * TILE + t.bumpY;
          var hasAbove = r > 0 && this.grid[r - 1][c] && this.grid[r - 1][c].type === 'ground';
          drawTile(ctx, t, x, y, TILE, this.theme, hasAbove, timeSec);
        }
      }

      // 2. 经典立体绿色大水管
      for (var pIdx = 0; pIdx < this.pipes.length; pIdx++) {
        var pipe = this.pipes[pIdx];
        var px = pipe.x - camX;
        if (px + pipe.w < -20 || px > viewW + 20) continue;
        drawGreenPipe(ctx, pipe, px, pipe.y);
      }

      // 3. 移动平台
      for (var i = 0; i < this.movingPlatforms.length; i++) {
        var mp = this.movingPlatforms[i];
        var mpx = mp.x - camX;
        if (mpx + mp.w < -40 || mpx > viewW + 40) continue;
        drawMovingPlatform(ctx, mp, mpx, mp.y);
      }

      // 4. 悬浮金币
      for (var k = 0; k < this.coins.length; k++) {
        var coin = this.coins[k];
        if (coin.collected) continue;
        var cx = coin.x - camX;
        if (cx < -30 || cx > viewW + 30) continue;
        drawCoin(ctx, cx, coin.y + Math.sin(timeSec * 4.5 + coin.phase) * 4, timeSec + coin.phase);
      }

      // 5. 存档点旗帜
      if (this.checkpoint) {
        var cpx = this.checkpoint.x - camX;
        if (cpx > -60 && cpx < viewW + 60) {
          drawCheckpoint(ctx, cpx, this.checkpoint.y, this.checkpoint.activated, timeSec);
        }
      }

      // 6. 终点旗杆与小城堡
      if (this.flag) {
        var fx = this.flag.x - camX;
        if (fx > -120 && fx < viewW + 240) {
          drawGoalFlag(ctx, fx, this.flag.y, this.flag.poleHeight, this.flag.flagY, timeSec);
        }
      }
    };

    return level;
  }

  // ==================== 立体绿色大水管绘制 ====================
  function drawGreenPipe(ctx, pipe, x, y) {
    var w = pipe.w;
    var h = pipe.h;
    var lipH = 22;
    var lipPad = 5;
    var pulse = pipe.spawnAnim > 0 ? Math.sin(pipe.spawnAnim * Math.PI) * 4 : 0;

    ctx.save();

    // 管身（稍窄于管口，立体圆柱渐变）
    var bodyX = x + 3;
    var bodyW = w - 6;
    var bodyY = y + lipH - 2;
    var bodyH = Math.max(0, h - lipH + 2);

    if (bodyH > 0) {
      var bodyGrad = ctx.createLinearGradient(bodyX, 0, bodyX + bodyW, 0);
      bodyGrad.addColorStop(0, '#1f8a3c');
      bodyGrad.addColorStop(0.22, '#62e373');
      bodyGrad.addColorStop(0.42, '#34c759');
      bodyGrad.addColorStop(0.78, '#1e8a3a');
      bodyGrad.addColorStop(1, '#125924');
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

      // 管口正下方投影
      ctx.fillStyle = 'rgba(10, 42, 18, 0.34)';
      ctx.fillRect(bodyX, bodyY, bodyW, 6);

      ctx.strokeStyle = '#10441d';
      ctx.lineWidth = 2;
      ctx.strokeRect(bodyX, bodyY, bodyW, bodyH);
    }

    // 管口宽大翻边（刷怪瞬间微微伸缩弹动）
    var lx = x - lipPad - pulse * 0.5;
    var lw = w + lipPad * 2 + pulse;
    var ly = y - pulse * 0.4;
    var lh = lipH + pulse * 0.4;

    var lipGrad = ctx.createLinearGradient(lx, 0, lx + lw, 0);
    lipGrad.addColorStop(0, '#229642');
    lipGrad.addColorStop(0.2, '#86f792');
    lipGrad.addColorStop(0.4, '#3cd461');
    lipGrad.addColorStop(0.8, '#1d8a39');
    lipGrad.addColorStop(1, '#115422');

    ctx.fillStyle = lipGrad;
    ctx.strokeStyle = '#10441d';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(lx, ly, lw, lh, 4);
    ctx.fill();
    ctx.stroke();

    // 管口顶部柔和反光条与暗口缝
    ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.fillRect(lx + 4, ly + 3, lw - 8, 3);

    // 即将刷怪或刚刷怪时管口内部微亮提示
    if (pipe.spawnAnim > 0) {
      ctx.fillStyle = 'rgba(255, 232, 120, ' + (pipe.spawnAnim * 0.55) + ')';
      ctx.fillRect(lx + 8, ly + 2, lw - 16, 4);
    }

    ctx.restore();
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

      drawCloudLayer(ctx, camX * 0.16, w, 92, 'rgba(255,255,255,0.88)', timeSec);
      drawHills(ctx, camX * 0.25, w, h, 380, 95, '#6ec98e');
      drawHills(ctx, camX * 0.45, w, h, 430, 70, '#46ab6b');
    } else if (theme === 'ruins') {
      ctx.fillStyle = 'rgba(255, 209, 102, 0.72)';
      ctx.beginPath();
      ctx.arc(w * 0.72, 130, 56, 0, Math.PI * 2);
      ctx.fill();

      var pShift = (camX * 0.24) % 220;
      ctx.fillStyle = 'rgba(54, 31, 66, 0.42)';
      for (var x = -pShift - 220; x < w + 220; x += 220) {
        ctx.fillRect(x + 30, 210, 38, h - 210);
        ctx.fillRect(x + 22, 200, 54, 14);
        ctx.fillRect(x + 120, 260, 44, h - 260);
        ctx.fillRect(x + 112, 250, 60, 14);
        ctx.fillRect(x + 34, 285, 110, 16);
      }

      ctx.fillStyle = 'rgba(255, 230, 150, 0.45)';
      for (var i = 0; i < 18; i++) {
        var dx = ((i * 97 - camX * 0.35) % (w + 40) + (w + 40)) % (w + 40) - 20;
        var dy = 80 + ((i * 53 + timeSec * 14) % (h - 140));
        ctx.beginPath();
        ctx.arc(dx, dy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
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

      ctx.fillStyle = '#78350f';
      ctx.fillRect(x + 4, y + 4, 3, 3);
      ctx.fillRect(x + s - 7, y + 4, 3, 3);
      ctx.fillRect(x + 4, y + s - 7, 3, 3);
      ctx.fillRect(x + s - 7, y + s - 7, 3, 3);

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
      ctx.fillStyle = '#475569';
      ctx.fillRect(x + 4, y + s - 7, s - 8, 7);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + 10, y + s - 7);
      ctx.lineTo(x + s - 10, topY + (y + s - 7 - topY) * 0.66);
      ctx.lineTo(x + 10, topY + (y + s - 7 - topY) * 0.33);
      ctx.lineTo(x + s - 10, topY + 6);
      ctx.stroke();
      ctx.fillStyle = '#ff4d6d';
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x + 2, topY, s - 4, 10, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd53d';
      ctx.fillRect(x + 7, topY + 2, s - 14, 3);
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
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.fillRect(x - 3, groundY - h, 6, h);
    ctx.strokeRect(x - 3, groundY - h, 6, h);

    var wave = activated ? Math.sin(timeSec * 8) * 3 : 0;
    ctx.fillStyle = activated ? '#22c55e' : '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(x + 3, groundY - h + 4);
    ctx.lineTo(x + 36, groundY - h + 15 + wave);
    ctx.lineTo(x + 3, groundY - h + 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = activated ? '#ffd53d' : '#cbd5e1';
    ctx.beginPath();
    ctx.arc(x, groundY - h, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawGoalFlag(ctx, x, groundY, poleH, slideProgress, timeSec) {
    ctx.save();
    ctx.fillStyle = '#6b5b35';
    ctx.fillRect(x - 16, groundY - 12, 32, 12);

    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.fillRect(x - 4, groundY - poleH, 8, poleH - 12);
    ctx.strokeRect(x - 4, groundY - poleH, 8, poleH - 12);

    ctx.fillStyle = '#ffd53d';
    ctx.strokeStyle = '#92400e';
    ctx.beginPath();
    ctx.arc(x, groundY - poleH, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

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

    ctx.fillStyle = '#ffd53d';
    ctx.beginPath();
    ctx.arc(x + 22, fy + 17 + wave * 0.4, 6, 0, Math.PI * 2);
    ctx.fill();

    var cx = x + 92;
    var cy = groundY;
    ctx.fillStyle = '#f5dfb0';
    ctx.strokeStyle = '#6b5b35';
    ctx.lineWidth = 2.5;
    ctx.fillRect(cx, cy - 108, 86, 108);
    ctx.strokeRect(cx, cy - 108, 86, 108);
    for (var m = 0; m < 4; m++) {
      ctx.fillRect(cx + m * 22, cy - 124, 16, 16);
      ctx.strokeRect(cx + m * 22, cy - 124, 16, 16);
    }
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
