(function (global) {
  'use strict';

  var NM = (global.NaiwaMario = global.NaiwaMario || {});

  var TILE = 36;
  var ROWS = 15; // 15 * 36 = 540px
  var DEFAULT_MAX_SCREEN_ENEMIES = 6; // 同屏最大怪物数量上限，防止卡顿

  // 7 大主题关卡元数据（供选关 UI、HUD 与关卡切换使用）
  var LEVEL_META = [
    { index: 0, code: '1-1', name: '阳光草地', subtitle: '轻松跳跃、撞碎裂纹砖，小心绿色大水管！' },
    { index: 1, code: '1-2', name: '水管丛林', subtitle: '踩着丛林大水管连跳穿梭，探索树冠秘道！' },
    { index: 2, code: '1-3', name: '遗迹砖阵', subtitle: '用斜上方冲撞与千斤坠打通落日古遗迹！' },
    { index: 3, code: '1-4', name: '高空浮台', subtitle: '乘着移动云台与弹簧一路冲向云端终点！' },
    { index: 4, code: '1-5', name: '夜间霓虹', subtitle: '霓虹天台高速跑酷，跃过赛博光桥与电梯！' },
    { index: 5, code: '1-6', name: '熔岩冲刺', subtitle: '飞跃灼热熔岩柱，斜上方冲撞破开黑曜石壁！' },
    { index: 6, code: '1-7', name: '终极城堡', subtitle: '集大成的皇家堡垒试炼，向王座旗杆发起冲锋！' }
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

  // 新增绿色大水管（宽度 2 格，默认高度 1~2 格，普通跳跃轻松跃上）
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
  // 关卡 1-1：阳光草地（新手草地）
  // =========================================================================
  function buildLevel1() {
    var b = new LevelBuilder(128, 'meadow', LEVEL_META[0]);
    b.maxScreenEnemies = 6;

    // 地面分段：裸跳沟壑严格 = 2 格（38~39、90~91），移动平台沟壑 4 格（67~70）
    b.ground(0, 37, 13);
    b.ground(40, 66, 13);
    b.ground(71, 89, 13);
    b.ground(92, 127, 13);

    // 1. 开阔起跑区 + 低空问号箱与可踩砖块
    b.coinLine(6, 11, 3);
    b.set(13, 10, 'qblock', 'coin');
    b.set(16, 10, 'brick');
    b.set(17, 10, 'qblock', 'milk');
    b.set(18, 10, 'brick');
    b.set(19, 10, 'qblock', 'coin');
    b.coinLine(16, 8, 4);
    b.addEnemy('slime', 18, 12);

    // 2. 第一根绿色大水管
    b.addPipe(23, 13, 2, { spawnType: 'slime', spawnInterval: 6.0, initialDelay: 2.2 });

    // 3. 裂纹砖小矮墙（仅高 2 格：冲撞爽破，普通跳也能直接越过）
    b.fill(30, 11, 30, 12, 'cracked');
    b.set(32, 10, 'qblock', 'coin');
    b.coinLine(31, 11, 3);

    // 4. 第一道小沟壑（2 格：38~39）
    b.coinArc(38.5, 9.6, 4);

    // 5. 平缓二层草地平台 + 弹簧双路径
    b.addEnemy('slime', 44, 12);
    b.fill(46, 11, 49, 11, 'brick');
    b.fill(51, 9, 55, 9, 'brick');
    b.set(53, 9, 'qblock', 'bubble');
    b.coinLine(51, 7, 5);
    b.set(44, 12, 'spring');

    // 6. 第二根绿色大水管
    b.addPipe(58, 13, 2, { spawnType: 'slime', spawnInterval: 6.5, initialDelay: 2.8 });

    // 7. 中途存档点
    b.checkpoint = { x: 64 * TILE, y: 13 * TILE, activated: false, anim: 0 };

    // 8. 横向移动平台跨越 4 格沟壑（67~70）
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

    // 10. 第二道小沟壑（2 格：90~91）
    b.coinArc(90.5, 9.6, 4);

    // 11. 第三根绿色大水管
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
  // 关卡 1-2：水管丛林（高低错落水管连跳 + 树冠上层秘道）
  // =========================================================================
  function buildLevel2() {
    var b = new LevelBuilder(140, 'jungle', LEVEL_META[1]);
    b.maxScreenEnemies = 6;

    // 地面分段：裸跳沟壑 2 格（36~37、103~104），丛林溪谷移动平台 5 格（69~73）
    b.ground(0, 35, 13);
    b.ground(38, 68, 13);
    b.ground(74, 102, 13);
    b.ground(105, 139, 13);

    // 1. 林间安全起跑区 + 能量奶瓶补给
    b.coinLine(6, 11, 3);
    b.set(9, 10, 'brick');
    b.set(10, 10, 'qblock', 'milk');
    b.set(11, 10, 'brick');

    // 2. 招牌水管丛林连跳区（1 格 -> 2 格 -> 2 格 -> 1 格，平地兜底绝不卡死）
    b.addPipe(15, 13, 1, { spawnType: 'slime', spawnInterval: 6.8, initialDelay: 3.0 });
    b.addPipe(20, 13, 2, { spawnType: 'slime', spawnInterval: 6.2, initialDelay: 2.2 });
    b.addPipe(26, 13, 2, { spawnType: 'slime', spawnInterval: 6.5, initialDelay: 3.4 });
    b.addPipe(31, 13, 1, { spawnType: 'slime', spawnInterval: 7.0, initialDelay: 3.8 });

    // 树冠奖励横枝（高出 2 格水管顶仅 2 格，一跳直达）
    b.fill(19, 9, 25, 9, 'brick');
    b.set(22, 9, 'qblock', 'coin');
    b.coinLine(19, 7, 7);

    // 3. 2 格丛林溪沟（36~37）
    b.coinArc(36.5, 9.6, 4);

    // 4. 树冠阶梯双路线区（row 11 -> row 9，轻松跃上拿气泡水）
    b.fill(41, 11, 45, 11, 'brick');
    b.fill(47, 9, 53, 9, 'brick');
    b.set(50, 9, 'qblock', 'bubble');
    b.coinLine(47, 7, 6);
    b.addEnemy('slime', 43, 12);
    b.addEnemy('slime', 49, 8);

    // 5. 丛林中段水管 + 裂纹藤木墙
    b.addPipe(56, 13, 2, { spawnType: 'slime', spawnInterval: 6.0, initialDelay: 2.4 });
    b.addEnemy('spiky', 60, 12);
    b.fill(62, 11, 62, 12, 'cracked');

    // 6. 中途存档点（宽敞安全区 64~68）
    b.checkpoint = { x: 66 * TILE, y: 13 * TILE, activated: false, anim: 0 };

    // 7. 丛林浮木移动平台跨越 5 格溪谷（69~73，左右行程覆盖两岸）
    b.addPlatform(70, 11.5, 3, 'x', 1.6, 1.4, 'jungle');
    b.coinArc(71, 9.2, 5);

    // 8. 深林水管与弹簧树冠区
    b.addPipe(77, 13, 2, { spawnType: 'slime', spawnInterval: 5.8, initialDelay: 2.2 });
    b.set(82, 12, 'spring');
    b.fill(84, 8, 90, 8, 'brick');
    b.set(87, 8, 'qblock', 'milk');
    b.coinLine(84, 6, 7);
    b.addEnemy('slime', 86, 12);

    // 9. 后段水管 + 空中飞虫
    b.addPipe(92, 13, 2, { spawnType: 'spiky', spawnInterval: 6.4, initialDelay: 2.8 });
    b.addEnemy('flyer', 97, 8, { amp: 32 });
    b.fill(100, 11, 100, 12, 'cracked');

    // 10. 2 格林间小沟（103~104）
    b.coinArc(103.5, 9.6, 4);

    // 11. 收尾水管 + 树干砖阵 + 4 级阶梯 + 终点旗杆
    b.addPipe(109, 13, 2, { spawnType: 'slime', spawnInterval: 6.0, initialDelay: 2.5 });
    b.fill(114, 10, 119, 10, 'brick');
    b.set(116, 10, 'qblock', 'coin');
    b.coinLine(114, 8, 6);
    b.addEnemy('slime', 116, 12);
    b.addEnemy('spiky', 121, 12);
    b.stairs(125, 12, 4, 1);

    b.spawn = { x: 2.5 * TILE, y: 13 * TILE };
    b.flag = { x: 133 * TILE, y: 13 * TILE, poleHeight: 7.2 * TILE, triggered: false, flagY: 0 };
    b.set(133, 12, 'hard');
    return finalizeLevel(b);
  }

  // =========================================================================
  // 关卡 1-3：遗迹砖阵（落日古遗迹 + 大肚冲撞与千斤坠砖阵）
  // =========================================================================
  function buildLevel3() {
    var b = new LevelBuilder(136, 'ruins', LEVEL_META[2]);
    b.maxScreenEnemies = 6;

    // 遗迹地面：裸跳沟壑 2 格（30~31、93~94），平台沟壑 4 格（60~63）
    b.ground(0, 29, 13);
    b.ground(32, 59, 13);
    b.ground(64, 92, 13);
    b.ground(95, 135, 13);

    // 高空遗迹石梁装饰（保留 8 格以上充足跳跃空间）
    b.fill(14, 1, 28, 2, 'hard');
    b.fill(46, 1, 58, 2, 'hard');

    // 1. 开阔起跑区 + 能量补给 + 2 格高裂纹砖阵
    b.coinLine(6, 11, 3);
    b.set(11, 10, 'qblock', 'milk');
    b.set(13, 10, 'brick');
    b.fill(16, 11, 16, 12, 'cracked');
    b.coinLine(17, 11, 2);
    b.addEnemy('slime', 20, 12);

    // 2. 第一根绿色大水管
    b.addPipe(24, 13, 2, { spawnType: 'slime', spawnInterval: 6.0, initialDelay: 2.4 });
    b.set(27, 10, 'qblock', 'bubble');

    // 3. 2 格小深渊（30~31）
    b.coinArc(30.5, 9.6, 4);

    // 4. 遗迹双层砖阵：第一层 row 11，第二层 row 9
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

    // 6. 横向移动石桥跨越 4 格深渊（60~63）
    b.addPlatform(60.5, 11.5, 3, 'x', 1.4, 1.45, 'ruins');
    b.coinArc(61.5, 9.0, 4);

    // 7. 存档点 + 第二根绿色大水管
    b.checkpoint = { x: 66 * TILE, y: 13 * TILE, activated: false, anim: 0 };
    b.addPipe(70, 13, 2, { spawnType: 'spiky', spawnInterval: 6.5, initialDelay: 3.0 });

    // 8. 砖阵中段与飞虫
    b.fill(76, 10, 83, 10, 'brick');
    b.set(79, 10, 'qblock', 'bubble');
    b.set(80, 10, 'cracked');
    b.coinLine(77, 8, 5);
    b.addEnemy('slime', 78, 12);
    b.addEnemy('flyer', 87, 8, { amp: 34 });

    // 9. 2 格小沟壑（93~94）
    b.coinArc(93.5, 9.6, 4);

    // 10. 第三根绿色大水管 + 破砖冲刺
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
  // 关卡 1-4：高空浮台（蓝天彩虹云端 + 移动云台与弹簧跳岛）
  // =========================================================================
  function buildLevel4() {
    var b = new LevelBuilder(140, 'sky', LEVEL_META[3]);
    b.maxScreenEnemies = 6;

    // 1. 开阔起跑云岛（col 0~15）
    b.ground(0, 15, 13);
    b.set(8, 10, 'qblock', 'bubble');
    b.set(11, 10, 'qblock', 'milk');
    b.coinLine(8, 8, 4);

    // 2. 平缓上升云岛阶梯（间距严格 2 格，每次最多升高 1 格）
    b.fill(18, 12, 24, 13, 'ground');
    b.addEnemy('slime', 21, 11);
    b.coinLine(19, 10, 4);

    b.fill(27, 11, 35, 12, 'ground');
    b.addPipe(30, 11, 2, { spawnType: 'slime', spawnInterval: 6.0, initialDelay: 2.5 });
    b.set(34, 8, 'qblock', 'coin');

    // 3. 横向移动云台跨越云海（36~41）
    b.addPlatform(37.5, 11, 3, 'x', 1.6, 1.45, 'sky');
    b.coinArc(39, 8.8, 4);

    // 4. 云中跳岛 + 弹簧高空彩蛋
    b.fill(42, 11, 51, 12, 'ground');
    b.addEnemy('spiky', 46, 10);
    b.set(49, 10, 'spring');
    b.fill(51, 7, 56, 7, 'brick');
    b.set(53, 7, 'qblock', 'milk');
    b.coinLine(51, 5, 6);

    // 下方主路云岛（间距 2 格：52~53）
    b.fill(54, 12, 62, 13, 'ground');
    b.fill(58, 10, 58, 11, 'cracked');
    b.addEnemy('slime', 60, 11);

    // 5. 存档云岛（间距 2 格：63~64）
    b.fill(65, 12, 77, 13, 'ground');
    b.checkpoint = { x: 68 * TILE, y: 12 * TILE, activated: false, anim: 0 };
    b.set(71, 9, 'qblock', 'bubble');
    b.addPipe(74, 12, 2, { spawnType: 'flyer', spawnInterval: 6.5, initialDelay: 2.8 });

    // 6. 上下移动云端电梯 + 横向云桥
    b.addPlatform(79.5, 11, 3, 'y', 1.5, 1.4, 'sky');
    b.coinLine(80, 8, 3);

    b.fill(84, 11, 92, 12, 'ground');
    b.addEnemy('slime', 87, 10);
    b.addEnemy('flyer', 91, 7, { amp: 32 });

    b.addPlatform(94, 11, 3, 'x', 1.6, 1.5, 'sky');
    b.coinArc(95.5, 8.6, 4);

    // 7. 后段云岛 + 第三根绿色大水管
    b.fill(99, 11, 109, 12, 'ground');
    b.addPipe(104, 11, 2, { spawnType: 'slime', spawnInterval: 5.8, initialDelay: 2.4 });
    b.coinLine(100, 9, 3);

    // 间距 2 格跳向终点大云岛（110~111，下落至 row 13）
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

  // =========================================================================
  // 关卡 1-5：夜间霓虹（赛博天台跑酷 + 高低双轨霓虹廊道 + 发光升降梯）
  // =========================================================================
  function buildLevel5() {
    var b = new LevelBuilder(144, 'neon', LEVEL_META[4]);
    b.maxScreenEnemies = 6;

    // 1. 霓虹起始天台（col 0~26）
    b.ground(0, 26, 13);
    b.coinLine(6, 11, 3);
    b.set(9, 10, 'qblock', 'milk');
    b.fill(12, 10, 16, 10, 'brick');
    b.set(14, 10, 'qblock', 'coin');
    b.coinLine(12, 8, 5);
    b.addEnemy('slime', 15, 12);
    b.fill(19, 11, 19, 12, 'cracked');
    b.addPipe(22, 13, 2, { spawnType: 'slime', spawnInterval: 5.8, initialDelay: 2.2 });

    // 2. 阶梯式霓虹天台连跳（2 格间距 + 每次仅升 1 格：row 13 -> 12 -> 11）
    b.coinArc(27.5, 9.6, 4);
    b.fill(29, 12, 37, 14, 'ground');
    b.fill(31, 9, 35, 9, 'brick');
    b.set(33, 9, 'qblock', 'bubble');
    b.coinLine(31, 7, 5);
    b.addEnemy('spiky', 33, 11);

    b.coinArc(38.5, 8.8, 4);
    b.fill(40, 11, 49, 14, 'ground');
    b.coinLine(40, 9, 3);
    b.addPipe(44, 11, 2, { spawnType: 'slime', spawnInterval: 6.0, initialDelay: 2.5 });

    // 弹簧飞跃高空霓虹高速路（可选高空彩蛋）
    b.set(48, 10, 'spring');
    b.fill(51, 7, 60, 7, 'brick');
    b.set(56, 7, 'qblock', 'milk');
    b.coinLine(52, 5, 8);

    // 3. 主路霓虹街区（间距 2 格：50~51，从 row 11 下落至 row 13）
    b.ground(52, 65, 13);
    b.fill(56, 11, 56, 12, 'cracked');
    b.addEnemy('slime', 59, 12);
    b.addEnemy('flyer', 63, 8, { amp: 34 });

    // 4. 霓虹悬浮滑板跨越 5 格夜空裂谷（66~70）
    b.addPlatform(67, 11.5, 3, 'x', 1.6, 1.55, 'neon');
    b.coinArc(68, 9.0, 5);

    // 5. 霓虹中继存档天台（col 71~86）
    b.ground(71, 86, 13);
    b.checkpoint = { x: 74 * TILE, y: 13 * TILE, activated: false, anim: 0 };
    b.addPipe(79, 13, 2, { spawnType: 'spiky', spawnInterval: 6.2, initialDelay: 2.6 });
    b.fill(82, 10, 85, 10, 'brick');
    b.set(83, 10, 'qblock', 'bubble');
    b.coinLine(82, 8, 4);

    // 6. 霓虹垂直升降电梯（col 88~90 位于 5 格峡谷 87~91 中央，两侧仅隔 1 格）
    b.addPlatform(88, 11.2, 3, 'y', 1.6, 1.45, 'neon');
    b.coinLine(88, 8, 3);

    // 7. 高层赛博观景台（col 92~102，row 11）
    b.fill(92, 11, 102, 14, 'ground');
    b.addEnemy('slime', 95, 10);
    b.fill(97, 9, 97, 10, 'cracked');
    b.set(100, 8, 'qblock', 'milk');
    b.coinLine(98, 7, 4);

    // 8. 2 格纵跃下落至终段霓虹大道（103~104）
    b.coinArc(103.5, 9.0, 4);
    b.ground(105, 143, 13);
    b.addPipe(108, 13, 2, { spawnType: 'slime', spawnInterval: 5.6, initialDelay: 2.0 });
    b.addEnemy('flyer', 114, 8, { amp: 34 });
    b.fill(117, 11, 117, 12, 'cracked');
    b.addEnemy('spiky', 120, 12);
    b.fill(123, 11, 123, 12, 'cracked');
    b.addEnemy('slime', 125, 12);
    b.stairs(129, 12, 4, 1);

    b.spawn = { x: 2.5 * TILE, y: 13 * TILE };
    b.flag = { x: 137 * TILE, y: 13 * TILE, poleHeight: 7.4 * TILE, triggered: false, flagY: 0 };
    b.set(137, 12, 'hard');
    return finalizeLevel(b);
  }

  // =========================================================================
  // 关卡 1-6：熔岩冲刺（火山岩柱节奏连跳 + 大肚破壁 + 熔岩铁桥）
  // =========================================================================
  function buildLevel6() {
    var b = new LevelBuilder(146, 'lava', LEVEL_META[5]);
    b.maxScreenEnemies = 6;

    // 1. 火山入口安全台（col 0~22）
    b.ground(0, 22, 13);
    b.set(8, 10, 'qblock', 'milk');
    b.set(11, 10, 'qblock', 'bubble');
    b.coinLine(8, 8, 4);
    b.fill(15, 11, 15, 12, 'cracked');
    b.addEnemy('slime', 18, 12);

    // 2. 熔岩柱冲刺段（所有裸跳间距严格 2 格，起落平缓留足余量）
    b.coinArc(23.5, 9.8, 4);
    b.ground(25, 31, 13);
    b.addEnemy('spiky', 28, 12);
    b.coinLine(26, 10, 4);

    b.coinArc(32.5, 9.2, 4);
    b.fill(34, 12, 41, 14, 'ground');
    b.addPipe(37, 12, 2, { spawnType: 'slime', spawnInterval: 5.8, initialDelay: 2.2 });

    b.coinArc(42.5, 9.4, 4);
    b.ground(44, 55, 13);
    b.fill(47, 11, 47, 12, 'cracked');
    b.set(49, 9, 'qblock', 'coin');
    b.fill(50, 11, 50, 12, 'cracked');
    b.coinLine(47, 8, 4);
    b.addEnemy('slime', 53, 12);

    // 3. 熔岩湖铁桥（5 格熔岩裂谷：56~60）
    b.addPlatform(57, 11.8, 3, 'x', 1.6, 1.6, 'lava');
    b.coinArc(58, 9.2, 5);

    // 4. 火山中途存档平台（col 61~78）
    b.ground(61, 78, 13);
    b.checkpoint = { x: 64 * TILE, y: 13 * TILE, activated: false, anim: 0 };
    b.set(68, 10, 'qblock', 'milk');
    b.addPipe(71, 13, 2, { spawnType: 'spiky', spawnInterval: 6.0, initialDelay: 2.4 });
    b.addEnemy('flyer', 76, 8, { amp: 34 });

    // 5. 弹簧跃谷 + 岩柱连跳
    b.coinArc(79.5, 9.8, 4);
    b.ground(81, 88, 13);
    b.set(85, 12, 'spring');
    b.fill(88, 8, 95, 8, 'brick');
    b.set(91, 8, 'qblock', 'bubble');
    b.coinLine(88, 6, 7);

    b.coinArc(89.5, 9.8, 4);
    b.ground(91, 98, 13);
    b.addEnemy('slime', 94, 12);

    b.coinArc(99.5, 9.2, 4);
    b.fill(101, 12, 109, 14, 'ground');
    b.addPipe(104, 12, 2, { spawnType: 'slime', spawnInterval: 5.6, initialDelay: 2.0 });

    // 6. 第二道熔岩铁桥（5 格：110~114）
    b.addPlatform(111, 11.5, 3, 'x', 1.6, 1.65, 'lava');
    b.coinArc(112, 9.0, 5);
    b.addEnemy('flyer', 112, 6, { amp: 24 });

    // 7. 火山终段冲刺（col 115~145）
    b.ground(115, 145, 13);
    b.fill(119, 11, 119, 12, 'cracked');
    b.addEnemy('spiky', 122, 12);
    b.addPipe(125, 13, 2, { spawnType: 'slime', spawnInterval: 5.5, initialDelay: 2.0 });
    b.fill(129, 11, 129, 12, 'cracked');
    b.stairs(132, 12, 4, 1);

    b.spawn = { x: 2.5 * TILE, y: 13 * TILE };
    b.flag = { x: 139 * TILE, y: 13 * TILE, poleHeight: 7.4 * TILE, triggered: false, flagY: 0 };
    b.set(139, 12, 'hard');
    return finalizeLevel(b);
  }

  // =========================================================================
  // 关卡 1-7：终极城堡（综合技巧大考 + 皇家双层城墙 + 5 级王座大阶梯）
  // =========================================================================
  function buildLevel7() {
    var b = new LevelBuilder(156, 'castle', LEVEL_META[6]);
    b.maxScreenEnemies = 6;

    // 顶部堡垒石拱梁装饰（保留 11 格以上充裕跳跃空间）
    b.fill(12, 0, 28, 1, 'hard');
    b.fill(44, 0, 62, 1, 'hard');
    b.fill(122, 0, 138, 1, 'hard');

    // 1. 城堡大厅起跑区（col 0~31）
    b.ground(0, 31, 13);
    b.set(8, 10, 'qblock', 'milk');
    b.set(11, 10, 'qblock', 'bubble');
    b.coinLine(8, 8, 4);
    b.addPipe(15, 13, 2, { spawnType: 'slime', spawnInterval: 5.8, initialDelay: 2.2 });
    b.fill(20, 11, 20, 12, 'cracked');
    b.addEnemy('spiky', 23, 12);
    b.fill(25, 10, 29, 10, 'brick');
    b.set(27, 10, 'qblock', 'coin');
    b.coinLine(25, 8, 5);
    b.addEnemy('slime', 27, 12);

    // 2. 城堡护城河吊桥 #1（5 格：32~36）
    b.addPlatform(33, 11.8, 3, 'x', 1.6, 1.55, 'castle');
    b.coinArc(34, 9.2, 5);

    // 3. 双层城墙交战区（col 37~68）
    b.ground(37, 68, 13);
    b.fill(39, 11, 42, 11, 'brick');
    b.fill(44, 9, 55, 9, 'brick');
    b.set(46, 9, 'qblock', 'milk');
    b.set(49, 9, 'cracked');
    b.set(50, 9, 'cracked');
    b.set(51, 9, 'cracked');
    b.coinLine(45, 7, 9);

    b.addEnemy('slime', 41, 12);
    b.addPipe(44, 13, 2, { spawnType: 'spiky', spawnInterval: 6.2, initialDelay: 2.6 });
    b.fill(52, 11, 52, 12, 'cracked');
    b.addEnemy('slime', 55, 12);

    // 城堡弹簧宝库高台
    b.set(59, 12, 'spring');
    b.fill(61, 8, 66, 8, 'hard');
    b.set(64, 8, 'qblock', 'bubble');
    b.coinLine(61, 6, 6);
    b.addEnemy('spiky', 63, 12);

    // 4. 2 格内城沟壑（69~70）-> 中途存档圣殿（col 71~84）
    b.coinArc(69.5, 9.6, 4);
    b.ground(71, 84, 13);
    b.checkpoint = { x: 74 * TILE, y: 13 * TILE, activated: false, anim: 0 };
    b.set(78, 10, 'qblock', 'milk');
    b.addPipe(80, 13, 2, { spawnType: 'slime', spawnInterval: 5.8, initialDelay: 2.4 });

    // 5. 堡垒钢铁升降梯（5 格井道：85~89，两侧仅隔 1 格）
    b.addPlatform(86, 11.2, 3, 'y', 1.6, 1.5, 'castle');
    b.coinLine(86, 8, 3);

    // 6. 上层主堡走廊（col 90~102，row 11）
    b.fill(90, 11, 102, 14, 'ground');
    b.addEnemy('slime', 93, 10);
    b.fill(96, 9, 96, 10, 'cracked');
    b.addPipe(99, 11, 2, { spawnType: 'spiky', spawnInterval: 6.0, initialDelay: 2.4 });
    b.addEnemy('flyer', 95, 6, { amp: 24 });

    // 7. 内廷悬空吊桥 #2（5 格：103~107）
    b.addPlatform(104, 11.0, 3, 'x', 1.6, 1.65, 'castle');
    b.coinArc(105, 8.6, 5);

    // 8. 皇家前庭平台（col 108~117，row 12）
    b.fill(108, 12, 117, 14, 'ground');
    b.set(111, 9, 'qblock', 'bubble');
    b.coinLine(109, 7, 5);
    b.addEnemy('slime', 113, 11);
    b.addEnemy('flyer', 116, 8, { amp: 30 });

    // 9. 2 格纵跃进入王座大道（118~119，从 row 12 下落至 row 13）
    b.coinArc(118.5, 9.4, 4);
    b.ground(120, 155, 13);
    b.addPipe(123, 13, 2, { spawnType: 'slime', spawnInterval: 5.4, initialDelay: 2.0 });
    b.fill(128, 11, 128, 12, 'cracked');
    b.addEnemy('spiky', 131, 12);
    b.fill(134, 11, 134, 12, 'cracked');
    b.addEnemy('slime', 136, 12);

    // 10. 壮观 5 级终极王座大阶梯（每级 1 格，流畅登顶冲旗！）
    b.stairs(139, 12, 5, 1);

    b.spawn = { x: 2.5 * TILE, y: 13 * TILE };
    b.flag = { x: 149 * TILE, y: 13 * TILE, poleHeight: 7.6 * TILE, triggered: false, flagY: 0 };
    b.set(149, 12, 'hard');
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

      // 1. 静态地形与砖块（水管单独由立体绘制器渲染）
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
        drawMovingPlatform(ctx, mp, mpx, mp.y, timeSec);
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
          drawGoalFlag(ctx, fx, this.flag.y, this.flag.poleHeight, this.flag.flagY, timeSec, this.theme);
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

      ctx.fillStyle = 'rgba(10, 42, 18, 0.34)';
      ctx.fillRect(bodyX, bodyY, bodyW, 6);

      ctx.strokeStyle = '#10441d';
      ctx.lineWidth = 2;
      ctx.strokeRect(bodyX, bodyY, bodyW, bodyH);
    }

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

    ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.fillRect(lx + 4, ly + 3, lw - 8, 3);

    if (pipe.spawnAnim > 0) {
      ctx.fillStyle = 'rgba(255, 232, 120, ' + (pipe.spawnAnim * 0.55) + ')';
      ctx.fillRect(lx + 8, ly + 2, lw - 16, 4);
    }

    ctx.restore();
  }

  // ==================== 7 大主题视差背景绘制 ====================
  function drawThemeBackground(ctx, theme, camX, w, h, timeSec) {
    var grad = ctx.createLinearGradient(0, 0, 0, h);
    if (theme === 'jungle') {
      grad.addColorStop(0, '#0f3d3e');
      grad.addColorStop(0.48, '#1f6f5b');
      grad.addColorStop(1, '#79c99e');
    } else if (theme === 'ruins') {
      grad.addColorStop(0, '#3b2454');
      grad.addColorStop(0.55, '#a85549');
      grad.addColorStop(1, '#f4a261');
    } else if (theme === 'sky') {
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.6, '#93e5ff');
      grad.addColorStop(1, '#fff3d6');
    } else if (theme === 'neon') {
      grad.addColorStop(0, '#070a1f');
      grad.addColorStop(0.55, '#191342');
      grad.addColorStop(1, '#3b155f');
    } else if (theme === 'lava') {
      grad.addColorStop(0, '#18070d');
      grad.addColorStop(0.5, '#4b1118');
      grad.addColorStop(0.84, '#9a2915');
      grad.addColorStop(1, '#dc5316');
    } else if (theme === 'castle') {
      grad.addColorStop(0, '#110e1c');
      grad.addColorStop(0.52, '#221c35');
      grad.addColorStop(1, '#392c4a');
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
    } else if (theme === 'jungle') {
      // 林间穿透日光束
      ctx.save();
      ctx.fillStyle = 'rgba(218, 255, 200, 0.08)';
      var rayShift = (camX * 0.12) % 240;
      for (var rx = -rayShift - 120; rx < w + 240; rx += 240) {
        ctx.beginPath();
        ctx.moveTo(rx + 20, 0);
        ctx.lineTo(rx + 95, 0);
        ctx.lineTo(rx + 205, h);
        ctx.lineTo(rx + 100, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 远景热带巨树与垂藤剪影
      var treeSpan = 190;
      var tShift = (camX * 0.22) % treeSpan;
      for (var tx = -tShift - treeSpan; tx < w + treeSpan; tx += treeSpan) {
        ctx.fillStyle = 'rgba(13, 56, 48, 0.55)';
        ctx.fillRect(tx + 36, 90, 26, h - 90);
        ctx.beginPath();
        ctx.arc(tx + 49, 92, 54, 0, Math.PI * 2);
        ctx.arc(tx + 16, 114, 38, 0, Math.PI * 2);
        ctx.arc(tx + 82, 110, 40, 0, Math.PI * 2);
        ctx.fill();

        // 随风轻摆的垂藤
        var sway = Math.sin(timeSec * 1.8 + tx * 0.02) * 8;
        ctx.strokeStyle = 'rgba(121, 201, 158, 0.42)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(tx + 125, 0);
        ctx.quadraticCurveTo(tx + 125 + sway, 95, tx + 120 + sway * 1.3, 185);
        ctx.stroke();
      }

      drawHills(ctx, camX * 0.34, w, h, 405, 76, '#1a5e4a');
      drawHills(ctx, camX * 0.52, w, h, 448, 52, '#134638');

      // 林间漂浮荧光孢子
      ctx.fillStyle = 'rgba(202, 255, 168, 0.55)';
      for (var fi = 0; fi < 16; fi++) {
        var fpx = ((fi * 103 - camX * 0.32) % (w + 40) + (w + 40)) % (w + 40) - 20;
        var fpy = 110 + ((fi * 61 + Math.sin(timeSec * 2 + fi) * 18) % (h - 170));
        ctx.beginPath();
        ctx.arc(fpx, fpy, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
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
    } else if (theme === 'sky') {
      ctx.save();
      var rbx = w * 0.52 - ((camX * 0.08) % 240);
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
        ctx.arc(rbx, h + 20, 320 - c * 14, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      }
      ctx.restore();

      drawCloudLayer(ctx, camX * 0.14, w, 96, 'rgba(255,255,255,0.84)', timeSec);
      drawCloudLayer(ctx, camX * 0.28 + 120, w, 240, 'rgba(255,255,255,0.6)', timeSec * 0.7);
      drawHills(ctx, camX * 0.32, w, h, 470, 56, 'rgba(255,255,255,0.75)');
    } else if (theme === 'neon') {
      // 霓虹闪烁星空
      for (var si = 0; si < 36; si++) {
        var sx = ((si * 89 - camX * 0.06) % w + w) % w;
        var sy = 22 + ((si * 43) % 190);
        var tw = 0.4 + 0.6 * Math.abs(Math.sin(timeSec * 2.4 + si));
        ctx.fillStyle = si % 3 === 0 ? 'rgba(56, 232, 255, ' + tw + ')' : 'rgba(255, 255, 255, ' + tw + ')';
        ctx.fillRect(sx, sy, 2.2, 2.2);
      }

      // 赛博霓虹满月光晕
      ctx.save();
      var moonGrad = ctx.createRadialGradient(w * 0.76, 108, 12, w * 0.76, 108, 86);
      moonGrad.addColorStop(0, 'rgba(244, 114, 182, 0.85)');
      moonGrad.addColorStop(0.45, 'rgba(192, 132, 252, 0.35)');
      moonGrad.addColorStop(1, 'rgba(192, 132, 252, 0)');
      ctx.fillStyle = moonGrad;
      ctx.beginPath();
      ctx.arc(w * 0.76, 108, 86, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 远景赛博摩天楼剪影与霓虹窗灯
      var bSpan = 260;
      var bShift = (camX * 0.22) % bSpan;
      var buildings = [
        { ox: 0, bw: 56, bh: 210, accent: '#22d3ee' },
        { ox: 64, bw: 44, bh: 155, accent: '#f472b6' },
        { ox: 116, bw: 72, bh: 255, accent: '#a855f7' },
        { ox: 196, bw: 52, bh: 180, accent: '#22d3ee' }
      ];
      for (var bx = -bShift - bSpan; bx < w + bSpan; bx += bSpan) {
        for (var bi = 0; bi < buildings.length; bi++) {
          var bld = buildings[bi];
          var rxB = bx + bld.ox;
          var ryB = h - bld.bh;
          ctx.fillStyle = '#0e102c';
          ctx.fillRect(rxB, ryB, bld.bw, bld.bh);
          ctx.fillStyle = bld.accent;
          ctx.fillRect(rxB, ryB, bld.bw, 3);
          ctx.fillStyle = 'rgba(34, 211, 238, 0.24)';
          for (var wy = ryB + 14; wy < h - 56; wy += 18) {
            for (var wx = rxB + 8; wx < rxB + bld.bw - 10; wx += 14) {
              if (((wx + wy) % 3) !== 0) {
                ctx.fillRect(wx, wy, 7, 8);
              }
            }
          }
        }
      }

      // 地平线青粉霓虹扫描光带
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
      ctx.lineWidth = 1.5;
      for (var gy = h - 96; gy < h; gy += 22) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }
    } else if (theme === 'lava') {
      // 远景火山剪影
      var vSpan = 320;
      var vShift = (camX * 0.18) % vSpan;
      for (var vx = -vShift - vSpan; vx < w + vSpan; vx += vSpan) {
        ctx.fillStyle = '#2d0c14';
        ctx.beginPath();
        ctx.moveTo(vx, h);
        ctx.lineTo(vx + 115, 195);
        ctx.lineTo(vx + 160, 195);
        ctx.lineTo(vx + 285, h);
        ctx.closePath();
        ctx.fill();

        // 火山口微弱炽红反光
        var ventGrad = ctx.createRadialGradient(vx + 138, 195, 4, vx + 138, 190, 56);
        ventGrad.addColorStop(0, 'rgba(255, 152, 56, 0.55)');
        ventGrad.addColorStop(1, 'rgba(255, 80, 20, 0)');
        ctx.fillStyle = ventGrad;
        ctx.beginPath();
        ctx.arc(vx + 138, 190, 56, 0, Math.PI * 2);
        ctx.fill();
      }

      // 上升火星余烬
      for (var ei = 0; ei < 24; ei++) {
        var ex = ((ei * 79 - camX * 0.3 + Math.sin(timeSec * 2 + ei) * 14) % (w + 30) + (w + 30)) % (w + 30) - 15;
        var ey = h - (((ei * 47 + timeSec * 42) % (h - 60)) + 20);
        ctx.fillStyle = ei % 2 === 0 ? 'rgba(255, 204, 77, 0.72)' : 'rgba(255, 107, 53, 0.65)';
        ctx.beginPath();
        ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 底部流动炽热岩浆河装饰（从沟壑间隙透出）
      var lavaY = h - 22;
      var lavaGrad = ctx.createLinearGradient(0, lavaY - 8, 0, h);
      lavaGrad.addColorStop(0, '#ffae2b');
      lavaGrad.addColorStop(0.45, '#f95319');
      lavaGrad.addColorStop(1, '#b91c1c');
      ctx.fillStyle = lavaGrad;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (var lx = 0; lx <= w + 24; lx += 24) {
        var waveY = lavaY + Math.sin((lx + camX * 0.6) * 0.04 + timeSec * 4.2) * 4;
        ctx.lineTo(lx, waveY);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    } else if (theme === 'castle') {
      // 城堡大厅哥特拱柱、彩绘窗与摇曳壁挂火把
      var cSpan = 220;
      var cShift = (camX * 0.28) % cSpan;
      for (var cx = -cShift - cSpan; cx < w + cSpan; cx += cSpan) {
        // 远景石柱
        ctx.fillStyle = 'rgba(18, 14, 29, 0.65)';
        ctx.fillRect(cx + 16, 48, 34, h - 48);
        ctx.fillStyle = 'rgba(120, 96, 152, 0.25)';
        ctx.fillRect(cx + 22, 48, 6, h - 48);

        // 哥特彩绘尖拱窗
        var wx = cx + 106;
        var wy = 148;
        ctx.fillStyle = 'rgba(245, 180, 66, 0.16)';
        ctx.beginPath();
        ctx.arc(wx, wy, 28, Math.PI, 0);
        ctx.lineTo(wx + 28, wy + 78);
        ctx.lineTo(wx - 28, wy + 78);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 118, 182, 0.35)';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // 壁挂火把火焰与暖金光晕
        var txF = cx + 33;
        var tyF = 248;
        var flicker = Math.sin(timeSec * 14 + cx * 0.1) * 2.5;
        var tGlow = ctx.createRadialGradient(txF, tyF, 3, txF, tyF, 44 + flicker);
        tGlow.addColorStop(0, 'rgba(255, 210, 90, 0.45)');
        tGlow.addColorStop(1, 'rgba(255, 120, 30, 0)');
        ctx.fillStyle = tGlow;
        ctx.beginPath();
        ctx.arc(txF, tyF, 44 + flicker, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#475569';
        ctx.fillRect(txF - 3, tyF + 4, 6, 18);
        ctx.fillStyle = '#ff922b';
        ctx.beginPath();
        ctx.arc(txF, tyF, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath();
        ctx.arc(txF, tyF + 1, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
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

  // ==================== 各类砖块与道具格绘制（全 7 主题配色） ====================
  function drawTile(ctx, tile, x, y, s, theme, hasAbove, timeSec) {
    var type = tile.type;

    if (type === 'ground') {
      if (theme === 'jungle') {
        ctx.fillStyle = '#5c4028';
        ctx.fillRect(x, y, s, s);
        ctx.fillStyle = '#47301d';
        ctx.fillRect(x + 5, y + 15, 8, 6);
        ctx.fillRect(x + 21, y + 24, 9, 5);
        if (!hasAbove) {
          ctx.fillStyle = '#1b8a5a';
          ctx.fillRect(x, y, s, 11);
          ctx.fillStyle = '#52d681';
          ctx.fillRect(x, y, s, 4);
          ctx.fillStyle = '#145a3c';
          ctx.fillRect(x, y + 10, s, 2.5);
        }
      } else if (theme === 'ruins') {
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
      } else if (theme === 'neon') {
        ctx.fillStyle = '#161b3d';
        ctx.fillRect(x, y, s, s);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
        if (!hasAbove) {
          ctx.fillStyle = '#22d3ee';
          ctx.fillRect(x, y, s, 6);
          ctx.fillStyle = '#a5f3fc';
          ctx.fillRect(x, y, s, 2.5);
          ctx.fillStyle = '#f472b6';
          ctx.fillRect(x + 4, y + 8, s - 8, 2);
        }
      } else if (theme === 'lava') {
        ctx.fillStyle = '#2b1d22';
        ctx.fillRect(x, y, s, s);
        ctx.strokeStyle = '#170f12';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
        ctx.strokeStyle = 'rgba(249, 115, 22, 0.42)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + 6, y + 18);
        ctx.lineTo(x + 18, y + 24);
        ctx.lineTo(x + 28, y + 16);
        ctx.stroke();
        if (!hasAbove) {
          ctx.fillStyle = '#5c2c24';
          ctx.fillRect(x, y, s, 9);
          ctx.fillStyle = '#f97316';
          ctx.fillRect(x, y, s, 3);
        }
      } else if (theme === 'castle') {
        ctx.fillStyle = '#38344a';
        ctx.fillRect(x, y, s, s);
        ctx.strokeStyle = '#1e1b29';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.fillRect(x + 3, y + 12, s - 6, 4);
        if (!hasAbove) {
          ctx.fillStyle = '#645c80';
          ctx.fillRect(x, y, s, 9);
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(x, y + 7, s, 2.5);
        }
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
      var brickBg =
        theme === 'jungle'
          ? '#6f5233'
          : theme === 'ruins'
            ? '#8c5346'
            : theme === 'neon'
              ? '#4c1d95'
              : theme === 'lava'
                ? '#7c2d12'
                : theme === 'castle'
                  ? '#475569'
                  : '#c96a32';
      var brickStroke =
        theme === 'neon'
          ? '#c084fc'
          : theme === 'castle'
            ? '#1e293b'
            : theme === 'lava'
              ? '#431407'
              : '#5c2d14';

      ctx.fillStyle = brickBg;
      ctx.fillRect(x, y, s, s);
      ctx.strokeStyle = brickStroke;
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
      ctx.fillStyle = theme === 'neon' ? 'rgba(56, 232, 255, 0.35)' : 'rgba(255, 224, 178, 0.28)';
      ctx.fillRect(x + 2, y + 2, s - 4, 3);
      return;
    }

    if (type === 'cracked') {
      ctx.fillStyle =
        theme === 'neon'
          ? '#701a75'
          : theme === 'lava'
            ? '#9a3412'
            : theme === 'castle'
              ? '#645c72'
              : '#b97b45';
      ctx.fillRect(x, y, s, s);
      ctx.strokeStyle = theme === 'neon' ? '#f472b6' : '#543217';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);

      ctx.strokeStyle = theme === 'lava' ? '#ffedd5' : theme === 'neon' ? '#22d3ee' : '#2b190b';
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
      ctx.fillStyle = theme === 'neon' ? '#312e81' : '#8d7b68';
      ctx.fillRect(x, y, s, s);
      ctx.strokeStyle = theme === 'neon' ? '#6366f1' : '#4e4135';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
      ctx.fillStyle = theme === 'neon' ? '#818cf8' : '#4e4135';
      ctx.fillRect(x + 5, y + 5, 3, 3);
      ctx.fillRect(x + s - 8, y + 5, 3, 3);
      ctx.fillRect(x + 5, y + s - 8, 3, 3);
      ctx.fillRect(x + s - 8, y + s - 8, 3, 3);
      return;
    }

    if (type === 'hard') {
      ctx.fillStyle =
        theme === 'sky'
          ? '#94a3b8'
          : theme === 'neon'
            ? '#1e293b'
            : theme === 'lava'
              ? '#44282b'
              : theme === 'castle'
                ? '#524c66'
                : '#7c6f64';
      ctx.fillRect(x, y, s, s);
      ctx.fillStyle = theme === 'neon' ? 'rgba(34, 211, 238, 0.35)' : 'rgba(255,255,255,0.22)';
      ctx.fillRect(x + 2, y + 2, s - 4, 5);
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fillRect(x + 2, y + s - 6, s - 4, 4);
      ctx.strokeStyle = theme === 'castle' ? '#d4a72c' : theme === 'neon' ? '#38bdf8' : '#3f3832';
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

  function drawMovingPlatform(ctx, p, x, y, timeSec) {
    ctx.save();
    var fill = '#f59e0b';
    var stroke = '#6b5b35';
    var bar = '#ffd53d';

    if (p.style === 'sky') {
      fill = '#ffffff';
      stroke = '#38bdf8';
      bar = '#88c999';
    } else if (p.style === 'jungle') {
      fill = '#8d5b32';
      stroke = '#14532d';
      bar = '#52d681';
    } else if (p.style === 'ruins') {
      fill = '#d4a373';
      stroke = '#6b5b35';
      bar = '#ffd53d';
    } else if (p.style === 'neon') {
      fill = '#1e1b4b';
      stroke = '#22d3ee';
      bar = Math.sin((timeSec || 0) * 6) > 0 ? '#f472b6' : '#38bdf8';
    } else if (p.style === 'lava') {
      fill = '#475569';
      stroke = '#f97316';
      bar = '#fb923c';
    } else if (p.style === 'castle') {
      fill = '#4b5563';
      stroke = '#fbbf24';
      bar = '#fde047';
    }

    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x, y, p.w, p.h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = bar;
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

  function drawGoalFlag(ctx, x, groundY, poleH, slideProgress, timeSec, theme) {
    ctx.save();
    ctx.fillStyle = theme === 'castle' ? '#d4a72c' : '#6b5b35';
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
    ctx.fillStyle = theme === 'neon' ? '#22d3ee' : '#ff4d6d';
    ctx.strokeStyle = theme === 'neon' ? '#0e7490' : '#7f1d1d';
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
    ctx.fillStyle =
      theme === 'castle'
        ? '#4c4664'
        : theme === 'lava'
          ? '#57363a'
          : theme === 'neon'
            ? '#1e1b4b'
            : '#f5dfb0';
    ctx.strokeStyle = theme === 'castle' ? '#fbbf24' : theme === 'neon' ? '#22d3ee' : '#6b5b35';
    ctx.lineWidth = 2.5;
    ctx.fillRect(cx, cy - 108, 86, 108);
    ctx.strokeRect(cx, cy - 108, 86, 108);
    for (var m = 0; m < 4; m++) {
      ctx.fillRect(cx + m * 22, cy - 124, 16, 16);
      ctx.strokeRect(cx + m * 22, cy - 124, 16, 16);
    }
    ctx.fillStyle = theme === 'neon' ? '#090d24' : '#3b2818';
    ctx.beginPath();
    ctx.arc(cx + 43, cy - 32, 18, Math.PI, 0);
    ctx.lineTo(cx + 61, cy);
    ctx.lineTo(cx + 25, cy);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  var LEVEL_BUILDERS = [
    buildLevel1,
    buildLevel2,
    buildLevel3,
    buildLevel4,
    buildLevel5,
    buildLevel6,
    buildLevel7
  ];

  NM.Levels = {
    TILE: TILE,
    ROWS: ROWS,
    COUNT: LEVEL_META.length,
    META: LEVEL_META,
    getMeta: function (idx) {
      return LEVEL_META[idx] || LEVEL_META[0];
    },
    create: function (idx) {
      var safeIdx = Math.max(0, Math.min(LEVEL_BUILDERS.length - 1, idx || 0));
      return LEVEL_BUILDERS[safeIdx]();
    }
  };
})(window);
