(function (global) {
  'use strict';

  var NP = global.NaiwaPuzzle = global.NaiwaPuzzle || {};
  var Cfg = NP.Config;
  var Jigsaw = NP.Jigsaw;
  var Art = NP.Art;
  var AudioMod = NP.Audio;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function easeOutCubic(t) {
    var inv = 1 - clamp(t, 0, 1);
    return 1 - inv * inv * inv;
  }

  function shuffleArray(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function PuzzleEngine(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cb = callbacks || {};

    this.viewW = 960;
    this.viewH = 600;
    this.dpr = 1;

    this.mode = 'demo'; // 'demo' | 'playing' | 'paused' | 'celebrating' | 'gameover'
    this.levelCfg = Cfg.LEVELS[0];
    this.artCanvas = null;
    this.artIsCustom = false;

    this.layout = null;
    this.edgeCells = [];
    this.slotGridCanvas = null;
    this.lanes = [];
    this.pieces = [];

    this.totalCount = 0;
    this.placedCount = 0;
    this.timeLeft = 45;
    this.elapsedSec = 0;
    this.bonusTimeEarned = 0;

    this.combo = 0;
    this.maxCombo = 0;
    this.slowMoTimer = 0;
    this.gustClock = 0;
    this.lastUrgentSec = -1;

    this.peeksLeft = Cfg.PEEK_MAX_USES;
    this.peekActive = false;
    this.peekTimer = 0;
    this.peekAlpha = 0;

    this.celebrationTimer = 0;
    this.celebrationFinished = false;
    this.clearFlashAlpha = 0;

    this.dragPiece = null;
    this.dragPointerId = null;
    this.grabOffsetX = 0;
    this.grabOffsetY = 0;
    this.zCounter = 10;

    this.particles = [];
    this.confetti = [];
    this.popups = [];
    this.windStreaks = [];

    this._initWindStreaks();
    this._bindPointerEvents();
  }

  PuzzleEngine.prototype._initWindStreaks = function () {
    this.windStreaks = [];
    for (var i = 0; i < 22; i++) {
      this.windStreaks.push({
        x: Math.random(),
        y: Math.random(),
        len: 46 + Math.random() * 88,
        speed: 0.7 + Math.random() * 0.85,
        alpha: 0.16 + Math.random() * 0.28,
        phase: Math.random() * Math.PI * 2
      });
    }
  };

  PuzzleEngine.prototype.resize = function (cssW, cssH, dpr) {
    var w = Math.max(300, Math.round(cssW));
    var h = Math.max(260, Math.round(cssH));
    var ratio = dpr || 1;

    var sizeChanged = (w !== this.viewW || h !== this.viewH || ratio !== this.dpr);
    this.viewW = w;
    this.viewH = h;
    this.dpr = ratio;

    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);

    if (sizeChanged && this.levelCfg && this.artCanvas) {
      this._rebuildGeometryPreserveState();
    }
  };

  /**
   * 计算中央固定 4:3 画框及外围气流走廊布局（确保外围走廊宽敞，碎片绝不糊在画框上）
   */
  PuzzleEngine.prototype._computeLayout = function (levelCfg) {
    var W = this.viewW;
    var H = this.viewH;
    var cols = levelCfg.cols;
    var rows = levelCfg.rows;
    var aspect = Cfg.BOARD_ASPECT; // 4/3
    var isLandscape = (W >= H * 1.16);

    var boardW, boardH;
    if (isLandscape) {
      var hRatio = rows <= 3 ? 0.48 : (rows === 4 ? 0.52 : 0.55);
      var wRatio = 0.47;
      var maxH = H * hRatio;
      var maxW = W * wRatio;
      boardH = Math.min(maxH, maxW / aspect);
      boardH = Math.max(Math.min(H * 0.62, 165), boardH);
      boardW = boardH * aspect;
      if (boardW > W * 0.54) {
        boardW = W * 0.54;
        boardH = boardW / aspect;
      }
    } else {
      var pMaxW = W * 0.84;
      var pMaxH = H * (rows <= 3 ? 0.39 : 0.43);
      boardW = Math.min(pMaxW, pMaxH * aspect);
      boardH = boardW / aspect;
    }

    boardW = Math.round(boardW);
    boardH = Math.round(boardH);
    var boardX = Math.round((W - boardW) * 0.5);
    var boardY = Math.round((H - boardH) * 0.5);

    var pieceW = boardW / cols;
    var pieceH = boardH / rows;
    var tabDepth = Math.min(pieceW, pieceH) * 0.22;
    var spritePad = Math.ceil(tabDepth * 1.25) + 4;
    var frameBorder = Math.max(10, Math.round(Math.min(boardW, boardH) * 0.036));

    return {
      W: W,
      H: H,
      isLandscape: isLandscape,
      boardX: boardX,
      boardY: boardY,
      boardW: boardW,
      boardH: boardH,
      frameBorder: frameBorder,
      cols: cols,
      rows: rows,
      pieceW: pieceW,
      pieceH: pieceH,
      tabDepth: tabDepth,
      spritePad: spritePad
    };
  };

  /**
   * 构造中央画框外围的无遮挡飘移轨道（上下走廊 + 宽屏时的左右走廊）
   */
  PuzzleEngine.prototype._buildLanes = function (layout, levelCfg) {
    var W = layout.W;
    var H = layout.H;
    var pw = layout.pieceW;
    var ph = layout.pieceH;
    var fb = layout.frameBorder;
    var mode = levelCfg.driftMode;

    // 严格保护中央画框边界，让飘移中的碎片连同耳扣都不会压盖目标画框内部
    var keepTop = layout.boardY - fb - ph * 0.44;
    var keepBottom = layout.boardY + layout.boardH + fb + ph * 0.44;
    var keepLeft = layout.boardX - fb - pw * 0.44;
    var keepRight = layout.boardX + layout.boardW + fb + pw * 0.44;

    var topMin = Math.max(ph * 0.38, 16);
    var topMax = Math.max(topMin, keepTop);
    var botMin = Math.min(H - ph * 0.38, H - 16);
    var botMax = Math.min(botMin, keepBottom);
    // 规范化 bottom band: [keepBottom, H - margin]
    var botLow = keepBottom;
    var botHigh = Math.max(botLow, H - Math.max(ph * 0.38, 16));

    var leftMin = Math.max(pw * 0.38, 16);
    var leftMax = Math.max(leftMin, keepLeft);
    var rightLow = keepRight;
    var rightHigh = Math.max(rightLow, W - Math.max(pw * 0.38, 16));

    var topBand = topMax - topMin;
    var botBand = botHigh - botLow;
    var leftBand = leftMax - leftMin;
    var rightBand = rightHigh - rightLow;

    var hasHoriz = (keepTop >= 22 && (H - keepBottom) >= 22);
    var hasVert = (layout.isLandscape && keepLeft >= pw * 0.65 && (W - keepRight) >= pw * 0.65);

    var lanes = [];
    var isWave = (mode === 'sine_wave' || mode === 'wave_gust' || mode === 'gale_stream');
    var isDual = (mode === 'dual_reverse' || mode === 'sine_wave' || mode === 'multi_cross' || mode === 'wave_gust' || mode === 'gale_stream');
    var isMulti = (mode === 'multi_cross' || mode === 'wave_gust' || mode === 'gale_stream');

    function pushHorizBand(minY, maxY, count, dirs, speedFactors) {
      for (var i = 0; i < count; i++) {
        var frac = count === 1 ? 0.5 : (i + 0.5) / count;
        var y = minY + (maxY - minY) * frac;
        var subHalf = Math.max(0, ((maxY - minY) / count) * 0.36);
        lanes.push({
          axis: 'x',
          fixedPos: y,
          minBand: Math.min(minY, y),
          maxBand: Math.max(maxY, y),
          dir: dirs[i % dirs.length],
          speedFactor: speedFactors[i % speedFactors.length],
          waveAmp: isWave ? Math.min(24, subHalf + (count === 1 ? (maxY - minY) * 0.32 : 6)) : 0,
          waveFreq: 1.55 + (i % 3) * 0.32
        });
      }
    }

    function pushVertBand(minX, maxX, count, dirs, speedFactors) {
      for (var i = 0; i < count; i++) {
        var frac = count === 1 ? 0.5 : (i + 0.5) / count;
        var x = minX + (maxX - minX) * frac;
        var subHalf = Math.max(0, ((maxX - minX) / count) * 0.36);
        lanes.push({
          axis: 'y',
          fixedPos: x,
          minBand: Math.min(minX, x),
          maxBand: Math.max(maxX, x),
          dir: dirs[i % dirs.length],
          speedFactor: speedFactors[i % speedFactors.length],
          waveAmp: isWave ? Math.min(26, subHalf + (count === 1 ? (maxX - minX) * 0.32 : 8)) : 0,
          waveFreq: 1.45 + (i % 3) * 0.28
        });
      }
    }

    // 极端扁平横屏（例如手机横屏上下空间极窄）自动改用宽敞左右走廊
    if (!hasHoriz && hasVert) {
      var vCount = isMulti && leftBand >= pw * 1.1 ? 2 : 1;
      if (!isDual) {
        pushVertBand(leftMin, leftMax, vCount, [1, 1], [0.96, 1.05]);
        pushVertBand(rightLow, rightHigh, vCount, [1, 1], [1.02, 0.94]);
      } else {
        pushVertBand(leftMin, leftMax, vCount, [1, -1], [0.95, 1.08]);
        pushVertBand(rightLow, rightHigh, vCount, [-1, 1], [1.04, 0.93]);
      }
      return lanes;
    }

    // 常规桌面与竖屏手机：优先构建上下走廊
    var hCount = (isMulti && topBand >= ph * 0.72) ? 2 : 1;
    if (!layout.isLandscape && levelCfg.pieces >= 16 && topBand >= ph * 0.65) {
      hCount = 2; // 竖屏高关利用充裕上下走廊开双轨
    }

    if (mode === 'oneway_breeze') {
      pushHorizBand(topMin, topMax, 1, [1], [1.0]);
      pushHorizBand(botLow, botHigh, 1, [1], [1.0]);
    } else if (mode === 'oneway_fast') {
      pushHorizBand(topMin, topMax, 1, [1], [0.95]);
      pushHorizBand(botLow, botHigh, 1, [1], [1.06]);
      if (hasVert && leftBand >= pw * 0.95) {
        pushVertBand(leftMin, leftMax, 1, [1], [0.96]);
        pushVertBand(rightLow, rightHigh, 1, [1], [1.04]);
      }
    } else if (mode === 'dual_reverse') {
      pushHorizBand(topMin, topMax, hCount, [1, -1], [1.0, 0.94]);
      pushHorizBand(botLow, botHigh, hCount, [-1, 1], [1.02, 0.96]);
      if (hasVert) {
        pushVertBand(leftMin, leftMax, 1, [1], [0.98]);
        pushVertBand(rightLow, rightHigh, 1, [-1], [1.02]);
      }
    } else if (mode === 'sine_wave') {
      pushHorizBand(topMin, topMax, hCount, [1, -1], [1.0, 0.94]);
      pushHorizBand(botLow, botHigh, hCount, [-1, 1], [0.97, 1.05]);
      if (hasVert) {
        pushVertBand(leftMin, leftMax, 1, [1], [0.95]);
        pushVertBand(rightLow, rightHigh, 1, [-1], [1.04]);
      }
    } else {
      // multi_cross / wave_gust / gale_stream
      pushHorizBand(topMin, topMax, hCount, [1, -1], [1.0, 1.08]);
      pushHorizBand(botLow, botHigh, hCount, [-1, 1], [1.06, 0.95]);
      if (hasVert) {
        var vSideCount = leftBand >= pw * 1.15 ? 2 : 1;
        pushVertBand(leftMin, leftMax, vSideCount, [1, -1], [0.96, 1.08]);
        pushVertBand(rightLow, rightHigh, vSideCount, [-1, 1], [1.05, 0.94]);
      }
    }

    // 保底防空：极端尺寸下至少保证上下各 1 条安全轨道
    if (lanes.length === 0) {
      lanes.push({
        axis: 'x', fixedPos: Math.max(24, layout.boardY * 0.5),
        minBand: 20, maxBand: Math.max(28, layout.boardY - 12),
        dir: 1, speedFactor: 1, waveAmp: 0, waveFreq: 1.5
      });
      lanes.push({
        axis: 'x', fixedPos: Math.min(H - 24, layout.boardY + layout.boardH + (H - layout.boardY - layout.boardH) * 0.5),
        minBand: Math.min(H - 28, layout.boardY + layout.boardH + 12), maxBand: H - 20,
        dir: isDual ? -1 : 1, speedFactor: 1, waveAmp: 0, waveFreq: 1.5
      });
    }

    return lanes;
  };

  PuzzleEngine.prototype._bakeAllSprites = function () {
    var lay = this.layout;
    var cells = this.edgeCells;
    this.slotGridCanvas = Jigsaw.bakeSlotGrid(
      lay.cols, lay.rows, lay.pieceW, lay.pieceH, cells, lay.tabDepth, this.dpr
    );

    for (var i = 0; i < this.pieces.length; i++) {
      var p = this.pieces[i];
      var baked = Jigsaw.bakePieceSprite(
        this.artCanvas, p.cell, lay.cols, lay.rows, lay.pieceW, lay.pieceH, lay.tabDepth, lay.spritePad, this.dpr
      );
      p.sprite = baked.canvas;
      p.shadowSprite = baked.shadowCanvas;
      p.spriteCssW = baked.cssW;
      p.spriteCssH = baked.cssH;
      p.spritePad = baked.pad;
      p.targetX = lay.boardX + (p.col + 0.5) * lay.pieceW;
      p.targetY = lay.boardY + (p.row + 0.5) * lay.pieceH;
    }
  };

  PuzzleEngine.prototype._rebuildGeometryPreserveState = function () {
    var oldLay = this.layout;
    this.layout = this._computeLayout(this.levelCfg);
    this.lanes = this._buildLanes(this.layout, this.levelCfg);
    this._bakeAllSprites();

    for (var i = 0; i < this.pieces.length; i++) {
      var p = this.pieces[i];
      if (p.state === 'placed') {
        p.x = p.targetX;
        p.y = p.targetY;
      } else {
        p.laneIndex = p.laneIndex % this.lanes.length;
        var lane = this.lanes[p.laneIndex];
        if (lane.axis === 'x') {
          var fracX = oldLay ? clamp(p.x / Math.max(1, oldLay.W), 0.05, 0.95) : Math.random();
          p.x = fracX * this.layout.W;
          p.y = lane.fixedPos;
        } else {
          var fracY = oldLay ? clamp(p.y / Math.max(1, oldLay.H), 0.05, 0.95) : Math.random();
          p.x = lane.fixedPos;
          p.y = fracY * this.layout.H;
        }
        if (p.state === 'returning') {
          p.state = 'drifting';
          p.scale = 1;
          p.targetScale = 1;
        }
      }
    }
  };

  /**
   * 加载指定关卡（mode: 'demo' 用于开局全屏实时飘移预览，'playing' 用于正式开局）
   */
  PuzzleEngine.prototype.loadLevel = function (levelCfg, mode, onReady) {
    var self = this;
    this.levelCfg = levelCfg;
    this.mode = mode || 'playing';
    this.dragPiece = null;
    this.dragPointerId = null;

    Art.loadLevelArt(levelCfg, function (artInfo) {
      // 如果异步回调期间已经切到了别的关卡，忽略旧回调
      if (self.levelCfg.id !== levelCfg.id) return;
      self.artCanvas = artInfo.canvas;
      self.artIsCustom = artInfo.isCustom;
      self._setupPiecesForLevel(levelCfg, self.mode);
      if (onReady) onReady(artInfo);
    });
  };

  PuzzleEngine.prototype._setupPiecesForLevel = function (levelCfg, mode) {
    this.layout = this._computeLayout(levelCfg);
    this.lanes = this._buildLanes(this.layout, levelCfg);
    this.edgeCells = Jigsaw.generateEdgeGrid(levelCfg.cols, levelCfg.rows, levelCfg.seed);

    this.totalCount = this.edgeCells.length;
    this.placedCount = 0;
    this.timeLeft = levelCfg.timeLimit;
    this.elapsedSec = 0;
    this.bonusTimeEarned = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.slowMoTimer = 0;
    this.gustClock = 0;
    this.lastUrgentSec = -1;

    this.peeksLeft = Cfg.PEEK_MAX_USES;
    this.peekActive = false;
    this.peekTimer = 0;
    this.peekAlpha = 0;
    this.celebrationTimer = 0;
    this.celebrationFinished = false;
    this.clearFlashAlpha = 0;

    this.particles = [];
    this.confetti = [];
    this.popups = [];
    this.zCounter = 10;

    // 构造所有拼图块
    this.pieces = [];
    for (var i = 0; i < this.edgeCells.length; i++) {
      var cell = this.edgeCells[i];
      this.pieces.push({
        id: cell.index,
        row: cell.row,
        col: cell.col,
        cell: cell,
        state: 'drifting', // 'drifting' | 'dragging' | 'returning' | 'placed'
        x: 0,
        y: 0,
        targetX: 0,
        targetY: 0,
        laneIndex: 0,
        wavePhase: Math.random() * Math.PI * 2,
        scale: 1,
        targetScale: 1,
        zOrder: i + 1,
        snapAnim: 0,
        returnElapsed: 0,
        returnFromX: 0,
        returnFromY: 0,
        returnToX: 0,
        returnToY: 0,
        sprite: null,
        shadowSprite: null,
        spriteCssW: 0,
        spriteCssH: 0,
        spritePad: 0
      });
    }

    this._bakeAllSprites();

    // 演示模式：预拼好约 45% 展示半拼效果，其余碎片在外围优雅飘移
    var driftingList = [];
    if (mode === 'demo') {
      for (var d = 0; d < this.pieces.length; d++) {
        var dp = this.pieces[d];
        var prePlaced = ((dp.row + dp.col) % 2 === 0 && dp.col < levelCfg.cols - 1);
        if (prePlaced) {
          dp.state = 'placed';
          dp.x = dp.targetX;
          dp.y = dp.targetY;
          this.placedCount++;
        } else {
          driftingList.push(dp);
        }
      }
    } else {
      driftingList = this.pieces.slice();
    }

    shuffleArray(driftingList);
    this._distributePiecesAcrossLanes(driftingList);
    this._emitHudUpdate();
  };

  /**
   * 将所有未拼碎片均匀错开分布到外围各轨道上，绝不扎堆重叠
   */
  PuzzleEngine.prototype._distributePiecesAcrossLanes = function (pieceList) {
    var laneCount = this.lanes.length;
    var buckets = [];
    var b;
    for (b = 0; b < laneCount; b++) buckets.push([]);

    for (var i = 0; i < pieceList.length; i++) {
      var li = i % laneCount;
      pieceList[i].laneIndex = li;
      buckets[li].push(pieceList[i]);
    }

    var lay = this.layout;
    for (b = 0; b < laneCount; b++) {
      var lane = this.lanes[b];
      var list = buckets[b];
      var count = list.length;
      if (count === 0) continue;

      var span = (lane.axis === 'x') ? lay.W : lay.H;
      var step = span / count;
      var jitterOffset = (b % 2) * (step * 0.42);

      for (var k = 0; k < count; k++) {
        var p = list[k];
        var posAlong = (k * step + step * 0.5 + jitterOffset) % span;
        if (lane.axis === 'x') {
          p.x = posAlong;
          p.y = lane.fixedPos;
        } else {
          p.x = lane.fixedPos;
          p.y = posAlong;
        }
        p.wavePhase = (k / Math.max(1, count)) * Math.PI * 2 + b * 1.1;
      }
    }
  };

  PuzzleEngine.prototype.setPaused = function (paused) {
    if (this.mode === 'playing' && paused) {
      this._cancelActiveDragToOrbit();
      this.stopPeek();
      this.mode = 'paused';
    } else if (this.mode === 'paused' && !paused) {
      this.mode = 'playing';
    }
  };

  PuzzleEngine.prototype._cancelActiveDragToOrbit = function () {
    if (!this.dragPiece) return;
    var p = this.dragPiece;
    var anchor = this._findNearestLaneAnchor(p.x, p.y);
    p.state = 'returning';
    p.returnElapsed = 0;
    p.returnFromX = p.x;
    p.returnFromY = p.y;
    p.returnToX = anchor.x;
    p.returnToY = anchor.y;
    p.laneIndex = anchor.laneIndex;
    p.targetScale = 1;
    this.dragPiece = null;
    this.dragPointerId = null;
  };

  PuzzleEngine.prototype.startPeek = function () {
    if (this.mode !== 'playing') return false;
    if (this.peekActive) return true;
    if (this.peeksLeft <= 0) return false;
    this.peeksLeft--;
    this.peekActive = true;
    this.peekTimer = Cfg.PEEK_DURATION;
    AudioMod.playPeek();
    this._emitHudUpdate();
    return true;
  };

  PuzzleEngine.prototype.stopPeek = function () {
    if (this.peekActive) {
      this.peekActive = false;
      this.peekTimer = 0;
      this._emitHudUpdate();
    }
  };

  PuzzleEngine.prototype._findNearestLaneAnchor = function (px, py) {
    var bestDist = Infinity;
    var best = { laneIndex: 0, x: this.viewW * 0.5, y: 40 };
    var lay = this.layout;
    var marginX = Math.max(lay.pieceW * 0.45, 24);
    var marginY = Math.max(lay.pieceH * 0.45, 24);

    for (var i = 0; i < this.lanes.length; i++) {
      var lane = this.lanes[i];
      var ax, ay;
      if (lane.axis === 'x') {
        ax = clamp(px, marginX, lay.W - marginX);
        ay = lane.fixedPos;
      } else {
        ax = lane.fixedPos;
        ay = clamp(py, marginY, lay.H - marginY);
      }
      var d = Math.hypot(px - ax, py - ay);
      if (d < bestDist) {
        bestDist = d;
        best = { laneIndex: i, x: ax, y: ay };
      }
    }
    return best;
  };

  /* ==================== 统一 Pointer Events（鼠标 + 单指触控） ==================== */
  PuzzleEngine.prototype._getCanvasPoint = function (e) {
    var rect = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (this.viewW / Math.max(1, rect.width)),
      y: (e.clientY - rect.top) * (this.viewH / Math.max(1, rect.height))
    };
  };

  PuzzleEngine.prototype._bindPointerEvents = function () {
    var self = this;

    this.canvas.addEventListener('pointerdown', function (e) {
      if (self.mode !== 'playing') return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      if (self.dragPiece) return;

      AudioMod.unlock();
      var pt = self._getCanvasPoint(e);
      var hit = self._hitTestPiece(pt.x, pt.y);
      if (!hit) return;

      e.preventDefault();
      self.dragPiece = hit;
      self.dragPointerId = e.pointerId;
      hit.state = 'dragging';
      hit.targetScale = Cfg.GRAB_SCALE;
      hit.zOrder = ++self.zCounter;

      // 柔和限制抓手偏移，手感跟手且不会被手指完全挡住中心
      var maxOffX = self.layout.pieceW * 0.38;
      var maxOffY = self.layout.pieceH * 0.38;
      self.grabOffsetX = clamp(pt.x - hit.x, -maxOffX, maxOffX);
      self.grabOffsetY = clamp(pt.y - hit.y, -maxOffY, maxOffY);

      if (self.canvas.setPointerCapture) {
        try { self.canvas.setPointerCapture(e.pointerId); } catch (err) {}
      }
      AudioMod.playGrab();
    });

    this.canvas.addEventListener('pointermove', function (e) {
      if (!self.dragPiece || e.pointerId !== self.dragPointerId) return;
      if (self.mode !== 'playing') return;
      e.preventDefault();
      var pt = self._getCanvasPoint(e);
      var padX = self.layout.pieceW * 0.25;
      var padY = self.layout.pieceH * 0.25;
      self.dragPiece.x = clamp(pt.x - self.grabOffsetX, padX, self.viewW - padX);
      self.dragPiece.y = clamp(pt.y - self.grabOffsetY, padY, self.viewH - padY);
    });

    function handleRelease(e) {
      if (!self.dragPiece || e.pointerId !== self.dragPointerId) return;
      if (self.canvas.releasePointerCapture) {
        try { self.canvas.releasePointerCapture(e.pointerId); } catch (err) {}
      }
      var piece = self.dragPiece;
      self.dragPiece = null;
      self.dragPointerId = null;

      if (self.mode !== 'playing') {
        piece.state = 'drifting';
        piece.targetScale = 1;
        return;
      }

      self._resolvePieceDrop(piece);
    }

    this.canvas.addEventListener('pointerup', handleRelease);
    this.canvas.addEventListener('pointercancel', handleRelease);
  };

  PuzzleEngine.prototype._hitTestPiece = function (px, py) {
    var halfW = this.layout.pieceW * 0.5 + Cfg.GRAB_HIT_PAD;
    var halfH = this.layout.pieceH * 0.5 + Cfg.GRAB_HIT_PAD;

    var candidates = [];
    for (var i = 0; i < this.pieces.length; i++) {
      var p = this.pieces[i];
      if (p.state !== 'drifting' && p.state !== 'returning') continue;
      if (Math.abs(px - p.x) <= halfW && Math.abs(py - p.y) <= halfH) {
        candidates.push(p);
      }
    }
    if (candidates.length === 0) return null;

    // 优先命中渲染层级最高（最靠上）的碎片
    candidates.sort(function (a, b) {
      return b.zOrder - a.zOrder;
    });
    return candidates[0];
  };

  PuzzleEngine.prototype._resolvePieceDrop = function (piece) {
    var dist = Math.hypot(piece.x - piece.targetX, piece.y - piece.targetY);
    if (dist <= this.levelCfg.snapTolerance) {
      // 咔哒磁吸锁死！
      piece.state = 'placed';
      piece.x = piece.targetX;
      piece.y = piece.targetY;
      piece.scale = 1.12;
      piece.targetScale = 1.0;
      piece.snapAnim = 1.0;

      this.placedCount++;
      this.combo++;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;

      this._spawnSnapParticles(piece.targetX, piece.targetY, this.combo);
      AudioMod.playSnap(this.combo);

      // 每连续 3 次零失误拼对：触发 2.2s 微风缓速（45%）+ 2.0s 加时奖励
      if (this.combo > 0 && this.combo % Cfg.COMBO_TRIGGER_STEP === 0 && this.placedCount < this.totalCount) {
        this.slowMoTimer = Cfg.SLOW_MO_DURATION;
        this.timeLeft += Cfg.COMBO_TIME_BONUS;
        this.bonusTimeEarned += Cfg.COMBO_TIME_BONUS;
        AudioMod.playComboBonus();
        this._spawnPopup(
          this.layout.boardX + this.layout.boardW * 0.5,
          this.layout.boardY - 12,
          '🍃 ' + this.combo + '连击！微风缓速 +2.0s',
          '#0EA5E9'
        );
        this._spawnBreezeBurst();
      } else if (this.combo >= 2 && this.placedCount < this.totalCount) {
        this._spawnPopup(piece.targetX, piece.targetY - 16, '连击 ×' + this.combo, '#F59E0B');
      }

      this._emitHudUpdate();

      // 检查是否拼完最后一块！
      if (this.placedCount >= this.totalCount) {
        this._triggerLevelClear();
      }
    } else {
      // 未对准：断连并柔和弹回外围气流继续飘走
      this.combo = 0;
      var anchor = this._findNearestLaneAnchor(piece.x, piece.y);
      piece.state = 'returning';
      piece.returnElapsed = 0;
      piece.returnFromX = piece.x;
      piece.returnFromY = piece.y;
      piece.returnToX = anchor.x;
      piece.returnToY = anchor.y;
      piece.laneIndex = anchor.laneIndex;
      piece.targetScale = 1.0;

      AudioMod.playBounce();
      this._emitHudUpdate();
    }
  };

  PuzzleEngine.prototype._triggerLevelClear = function () {
    this.mode = 'celebrating';
    this.peekActive = false;
    this.peekTimer = 0;
    this.celebrationTimer = Cfg.CELEBRATION_DURATION;
    this.celebrationFinished = false;
    this.clearFlashAlpha = 0.85;

    AudioMod.playLevelClear();
    this._spawnVictoryFireworks();
    this._spawnPopup(
      this.layout.boardX + this.layout.boardW * 0.5,
      this.layout.boardY + this.layout.boardH * 0.16,
      '🎉 完美拼成！',
      '#F59E0B'
    );
    this._emitHudUpdate();

    if (this.cb.onClearStart) {
      this.cb.onClearStart(this._buildClearStats());
    }
  };

  PuzzleEngine.prototype._buildClearStats = function () {
    var rem = Math.max(0, this.timeLeft);
    var stars = Cfg.computeStars(this.levelCfg, rem);
    var score = Cfg.computeLevelScore(this.levelCfg, rem, this.maxCombo, this.peeksLeft);
    return {
      levelCfg: this.levelCfg,
      clearTimeSec: this.elapsedSec,
      remainingSec: rem,
      bonusTimeEarned: this.bonusTimeEarned,
      maxCombo: this.maxCombo,
      peeksLeft: this.peeksLeft,
      stars: stars,
      score: score
    };
  };

  /* ==================== 粒子、彩带烟花与飘字 ==================== */
  PuzzleEngine.prototype._spawnSnapParticles = function (cx, cy, combo) {
    var count = 14 + Math.min(10, combo * 2);
    var colors = ['#FFE066', '#FBBF24', '#FFFBEB', '#38BDF8', '#FB7185'];
    for (var i = 0; i < count; i++) {
      var ang = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      var spd = 75 + Math.random() * 155;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        size: 3 + Math.random() * 4.5,
        life: 0.42 + Math.random() * 0.28,
        maxLife: 0.70,
        color: colors[i % colors.length],
        shape: i % 3 === 0 ? 'star' : 'circle'
      });
    }
  };

  PuzzleEngine.prototype._spawnBreezeBurst = function () {
    var lay = this.layout;
    for (var i = 0; i < 18; i++) {
      this.particles.push({
        x: lay.boardX + Math.random() * lay.boardW,
        y: lay.boardY + Math.random() * lay.boardH,
        vx: (Math.random() - 0.5) * 140,
        vy: -55 - Math.random() * 90,
        size: 4 + Math.random() * 4,
        life: 0.65 + Math.random() * 0.35,
        maxLife: 1.0,
        color: i % 2 === 0 ? '#7DD3FC' : '#FDE047',
        shape: 'circle'
      });
    }
  };

  PuzzleEngine.prototype._spawnVictoryFireworks = function () {
    var lay = this.layout;
    var origins = [
      { x: lay.boardX, y: lay.boardY + lay.boardH * 0.25 },
      { x: lay.boardX + lay.boardW, y: lay.boardY + lay.boardH * 0.25 },
      { x: lay.boardX + lay.boardW * 0.5, y: lay.boardY },
      { x: lay.boardX + lay.boardW * 0.22, y: lay.boardY + lay.boardH * 0.78 },
      { x: lay.boardX + lay.boardW * 0.78, y: lay.boardY + lay.boardH * 0.78 }
    ];
    var colors = ['#FACC15', '#FDE047', '#F97316', '#38BDF8', '#FB7185', '#4ADE80', '#FFFFFF'];

    for (var o = 0; o < origins.length; o++) {
      var orig = origins[o];
      for (var i = 0; i < 24; i++) {
        var ang = Math.random() * Math.PI * 2;
        var spd = 110 + Math.random() * 260;
        this.confetti.push({
          x: orig.x,
          y: orig.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 120,
          w: 7 + Math.random() * 7,
          h: 4 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 10,
          life: 1.4 + Math.random() * 0.9,
          maxLife: 2.3,
          color: colors[(i + o) % colors.length]
        });
      }
    }
  };

  PuzzleEngine.prototype._spawnPopup = function (x, y, text, color) {
    this.popups.push({
      x: clamp(x, 110, this.viewW - 110),
      y: clamp(y, 42, this.viewH - 32),
      text: text,
      color: color || '#F59E0B',
      life: 1.15,
      maxLife: 1.15
    });
  };

  /* ==================== 主更新循环 ==================== */
  PuzzleEngine.prototype.update = function (dt) {
    if (!this.layout || !this.artCanvas) return;
    if (this.mode === 'paused') return;

    this.gustClock += dt;

    // 阵风脉冲倍率（LV.6 与 LV.7）
    var gustMult = 1.0;
    if (this.levelCfg.driftMode === 'wave_gust') {
      gustMult = 1.0 + 0.35 * Math.sin(this.gustClock * 2.15);
    } else if (this.levelCfg.driftMode === 'gale_stream') {
      gustMult = 1.04 + 0.34 * Math.sin(this.gustClock * 2.65 + Math.cos(this.gustClock * 1.1));
    }

    // 缓速状态衰减
    var slowMult = 1.0;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);
      slowMult = Cfg.SLOW_MO_MULT; // 45% 速度
    }

    // 偷看原图倒计时
    if (this.peekActive) {
      this.peekTimer = Math.max(0, this.peekTimer - dt);
      if (this.peekTimer <= 0) {
        this.peekActive = false;
      }
    }
    var targetPeekAlpha = this.peekActive ? 0.92 : 0;
    this.peekAlpha += (targetPeekAlpha - this.peekAlpha) * Math.min(1, dt * 14);

    // 正式游戏计时
    if (this.mode === 'playing') {
      this.elapsedSec += dt;
      this.timeLeft = Math.max(0, this.timeLeft - dt);

      // 最后 10 秒清脆滴答提示
      if (this.timeLeft > 0 && this.timeLeft <= 10) {
        var ceilSec = Math.ceil(this.timeLeft);
        if (ceilSec !== this.lastUrgentSec) {
          this.lastUrgentSec = ceilSec;
          AudioMod.playTick(ceilSec <= 5);
        }
      } else {
        this.lastUrgentSec = -1;
      }

      if (this.timeLeft <= 0 && this.placedCount < this.totalCount) {
        this._cancelActiveDragToOrbit();
        this.stopPeek();
        this.mode = 'gameover';
        AudioMod.playTimeUp();
        this._emitHudUpdate();
        if (this.cb.onTimeUp) {
          this.cb.onTimeUp({
            levelCfg: this.levelCfg,
            placedCount: this.placedCount,
            totalCount: this.totalCount,
            maxCombo: this.maxCombo,
            elapsedSec: this.elapsedSec
          });
        }
        return;
      }
      this._emitHudUpdate();
    } else if (this.mode === 'celebrating') {
      this.clearFlashAlpha = Math.max(0, this.clearFlashAlpha - dt * 1.4);
      this.celebrationTimer = Math.max(0, this.celebrationTimer - dt);
      if (this.celebrationTimer <= 0 && !this.celebrationFinished) {
        this.celebrationFinished = true;
        if (this.cb.onClearComplete) {
          this.cb.onClearComplete(this._buildClearStats());
        }
      }
    }

    // 更新背景风线
    var streakRate = (this.mode === 'demo' ? 0.55 : 1.0) * slowMult * gustMult;
    var baseStreakSpd = (this.levelCfg.driftSpeed / 100) * 0.14 * streakRate;
    for (var s = 0; s < this.windStreaks.length; s++) {
      var ws = this.windStreaks[s];
      ws.x += ws.speed * Math.max(0.05, baseStreakSpd) * dt;
      if (ws.x > 1.15) {
        ws.x = -0.15;
        ws.y = Math.random();
      }
    }

    // 更新所有拼图块位置、循环回流防死局与动画
    var activeSpeed = this.levelCfg.driftSpeed * (this.mode === 'demo' ? 0.72 : 1.0) * slowMult * gustMult;
    this._updatePieces(dt, activeSpeed);
    this._updateEffects(dt);
  };

  PuzzleEngine.prototype._updatePieces = function (dt, activeSpeed) {
    var lay = this.layout;
    var wrapPad = Math.max(lay.pieceW, lay.pieceH) * 0.65 + lay.spritePad;

    for (var i = 0; i < this.pieces.length; i++) {
      var p = this.pieces[i];

      // 平滑缩放插值
      p.scale += (p.targetScale - p.scale) * Math.min(1, dt * 18);
      if (p.snapAnim > 0) {
        p.snapAnim = Math.max(0, p.snapAnim - dt * 2.6);
      }

      if (p.state === 'placed' || p.state === 'dragging') continue;

      if (p.state === 'returning') {
        p.returnElapsed += dt;
        var t = clamp(p.returnElapsed / Cfg.RETURN_DURATION, 0, 1);
        var e = easeOutCubic(t);
        p.x = p.returnFromX + (p.returnToX - p.returnFromX) * e;
        p.y = p.returnFromY + (p.returnToY - p.returnFromY) * e;
        if (t >= 1) {
          p.state = 'drifting';
        }
        continue;
      }

      // 飘移态：严格按轨道移动并在出界瞬间错开轨道平滑回流（绝对不丢块）
      var lane = this.lanes[p.laneIndex % this.lanes.length];
      var spd = activeSpeed * lane.speedFactor;
      p.wavePhase += dt * lane.waveFreq;

      if (lane.axis === 'x') {
        p.x += lane.dir * spd * dt;
        var waveY = lane.waveAmp ? Math.sin(p.wavePhase) * lane.waveAmp : 0;
        p.y = clamp(lane.fixedPos + waveY, lane.minBand, lane.maxBand);

        if ((lane.dir > 0 && p.x > lay.W + wrapPad) || (lane.dir < 0 && p.x < -wrapPad)) {
          this._respawnPieceAtNextLane(p, wrapPad);
        }
      } else {
        p.y += lane.dir * spd * dt;
        var waveX = lane.waveAmp ? Math.sin(p.wavePhase) * lane.waveAmp : 0;
        p.x = clamp(lane.fixedPos + waveX, lane.minBand, lane.maxBand);

        if ((lane.dir > 0 && p.y > lay.H + wrapPad) || (lane.dir < 0 && p.y < -wrapPad)) {
          this._respawnPieceAtNextLane(p, wrapPad);
        }
      }

      // 终极防死局兜底：校验有限坐标与界内合法性
      if (!isFinite(p.x) || !isFinite(p.y) ||
          p.x < -wrapPad * 3 || p.x > lay.W + wrapPad * 3 ||
          p.y < -wrapPad * 3 || p.y > lay.H + wrapPad * 3) {
        this._respawnPieceAtNextLane(p, wrapPad);
      }
    }
  };

  PuzzleEngine.prototype._respawnPieceAtNextLane = function (piece, wrapPad) {
    var lay = this.layout;
    // 切换至下一条错开轨道重新飘入，避免多块重合
    piece.laneIndex = (piece.laneIndex + 1) % this.lanes.length;
    var nextLane = this.lanes[piece.laneIndex];
    var jitter = Math.random() * 14;

    if (nextLane.axis === 'x') {
      piece.x = nextLane.dir > 0 ? (-wrapPad - jitter) : (lay.W + wrapPad + jitter);
      piece.y = nextLane.fixedPos;
    } else {
      piece.x = nextLane.fixedPos;
      piece.y = nextLane.dir > 0 ? (-wrapPad - jitter) : (lay.H + wrapPad + jitter);
    }
    piece.wavePhase = Math.random() * Math.PI * 2;
  };

  PuzzleEngine.prototype._updateEffects = function (dt) {
    var i, item;
    for (i = this.particles.length - 1; i >= 0; i--) {
      item = this.particles[i];
      item.life -= dt;
      if (item.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      item.vy += 240 * dt;
      item.vx *= 0.98;
    }

    for (i = this.confetti.length - 1; i >= 0; i--) {
      item = this.confetti[i];
      item.life -= dt;
      if (item.life <= 0) {
        this.confetti.splice(i, 1);
        continue;
      }
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      item.vy += 320 * dt;
      item.vx *= 0.99;
      item.rot += item.vRot * dt;
    }

    for (i = this.popups.length - 1; i >= 0; i--) {
      item = this.popups[i];
      item.life -= dt;
      if (item.life <= 0) {
        this.popups.splice(i, 1);
        continue;
      }
      item.y -= 36 * dt;
    }
  };

  PuzzleEngine.prototype._emitHudUpdate = function () {
    if (!this.cb.onHudUpdate) return;
    this.cb.onHudUpdate({
      levelCfg: this.levelCfg,
      placedCount: this.placedCount,
      totalCount: this.totalCount,
      timeLeft: this.timeLeft,
      timeLimit: this.levelCfg.timeLimit,
      combo: this.combo,
      maxCombo: this.maxCombo,
      slowMoTimer: this.slowMoTimer,
      peeksLeft: this.peeksLeft,
      peekActive: this.peekActive,
      peekTimer: this.peekTimer,
      mode: this.mode
    });
  };

  /* ==================== 渲染主循环（严格零 ctx.shadowBlur） ==================== */
  PuzzleEngine.prototype.render = function () {
    var ctx = this.ctx;
    var W = this.viewW;
    var H = this.viewH;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 1. 暖奶油天空蓝背景（与 cover.svg 统一画风）
    this._renderBackground(ctx, W, H);

    if (!this.layout || !this.artCanvas) {
      ctx.restore();
      return;
    }

    var lay = this.layout;

    // 2. 中央拼图目标画框 + 15% 原图轮廓水印 + 槽位线
    this._renderBoard(ctx, lay);

    // 3. 外围飘移 & 弹回中的碎片（按 zOrder 排序）
    this._renderLoosePieces(ctx);

    // 4. 正在拖拽中的置顶碎片（平滑 1.08x + 软偏移投影 + 槽位靠近磁吸引导）
    if (this.dragPiece) {
      this._renderSnapGuide(ctx, this.dragPiece);
      this._renderSinglePiece(ctx, this.dragPiece, true);
    }

    // 5. 金光粒子、通关彩带烟花与连击飘字
    this._renderParticlesAndPopups(ctx);

    ctx.restore();
  };

  PuzzleEngine.prototype._renderBackground = function (ctx, W, H) {
    var grad = ctx.createRadialGradient(W * 0.5, H * 0.42, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
    if (this.slowMoTimer > 0) {
      grad.addColorStop(0, '#F4FEFF');
      grad.addColorStop(0.55, '#CBEFFD');
      grad.addColorStop(1, '#79CBEF');
    } else {
      grad.addColorStop(0, '#FFFBEB');
      grad.addColorStop(0.52, '#D7F0FF');
      grad.addColorStop(1, '#84CCF5');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // 柔和奶油云团点缀四周角落
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.beginPath();
    ctx.ellipse(W * 0.12, H * 0.86, 95, 34, 0, 0, Math.PI * 2);
    ctx.ellipse(W * 0.18, H * 0.84, 60, 26, 0, 0, Math.PI * 2);
    ctx.ellipse(W * 0.87, H * 0.16, 86, 30, 0, 0, Math.PI * 2);
    ctx.ellipse(W * 0.88, H * 0.88, 100, 32, 0, 0, Math.PI * 2);
    ctx.fill();

    // 动态风线（直观提示当前风速、阵风脉冲或微风缓速）
    var isGustHigh = (this.levelCfg.driftMode === 'wave_gust' || this.levelCfg.driftMode === 'gale_stream') &&
      Math.sin(this.gustClock * 2.15) > 0.35;
    ctx.lineCap = 'round';
    for (var i = 0; i < this.windStreaks.length; i++) {
      var ws = this.windStreaks[i];
      var sx = ws.x * W;
      var sy = ws.y * H;
      var amp = this.levelCfg.driftMode === 'sine_wave' ? Math.sin(this.gustClock * 2 + ws.phase) * 8 : 0;

      ctx.strokeStyle = this.slowMoTimer > 0
        ? 'rgba(56, 189, 248, ' + (ws.alpha * 1.15).toFixed(2) + ')'
        : (isGustHigh
          ? 'rgba(255, 244, 184, ' + (ws.alpha * 1.25).toFixed(2) + ')'
          : 'rgba(255, 255, 255, ' + ws.alpha.toFixed(2) + ')');
      ctx.lineWidth = isGustHigh ? 3.5 : 2.6;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + ws.len * 0.5, sy - 6 + amp, sx + ws.len, sy + amp);
      ctx.stroke();
    }
  };

  PuzzleEngine.prototype._renderBoard = function (ctx, lay) {
    var fb = lay.frameBorder;
    var fx = lay.boardX - fb;
    var fy = lay.boardY - fb;
    var fw = lay.boardW + fb * 2;
    var fh = lay.boardH + fb * 2;
    var outerRad = Math.min(22, fb + 8);

    // 1. 柔和画框落影（无 shadowBlur，纯半透明圆角底影）
    ctx.fillStyle = 'rgba(30, 74, 112, 0.18)';
    drawRoundedRectPath(ctx, fx + 2, fy + 8, fw, fh, outerRad);
    ctx.fill();

    // 2. 暖奶油木质圆角外框
    var frameGrad = ctx.createLinearGradient(fx, fy, fx, fy + fh);
    frameGrad.addColorStop(0, '#FFFDF7');
    frameGrad.addColorStop(1, '#F2DFBA');
    ctx.fillStyle = frameGrad;
    drawRoundedRectPath(ctx, fx, fy, fw, fh, outerRad);
    ctx.fill();

    ctx.strokeStyle = this.slowMoTimer > 0 ? '#38BDF8' : (this.mode === 'celebrating' ? '#F59E0B' : '#DFB977');
    ctx.lineWidth = this.mode === 'celebrating' ? 4 : 3;
    ctx.stroke();

    // 3. 拼图内槽底色
    var wellGrad = ctx.createLinearGradient(lay.boardX, lay.boardY, lay.boardX, lay.boardY + lay.boardH);
    wellGrad.addColorStop(0, '#CFE3F1');
    wellGrad.addColorStop(1, '#EAF5FC');
    ctx.fillStyle = wellGrad;
    ctx.fillRect(lay.boardX, lay.boardY, lay.boardW, lay.boardH);

    // 4. 若处于通关庆祝态：直接展示 100% 无切缝完整高清原图！
    if (this.mode === 'celebrating') {
      ctx.drawImage(this.artCanvas, 0, 0, this.artCanvas.width, this.artCanvas.height,
        lay.boardX, lay.boardY, lay.boardW, lay.boardH);

      if (this.clearFlashAlpha > 0) {
        ctx.fillStyle = 'rgba(255, 248, 210, ' + this.clearFlashAlpha.toFixed(2) + ')';
        ctx.fillRect(lay.boardX, lay.boardY, lay.boardW, lay.boardH);
      }

      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(lay.boardX, lay.boardY, lay.boardW, lay.boardH);
      return;
    }

    // 5. 极淡 15% 原图轮廓水印辅助
    ctx.save();
    ctx.globalAlpha = Cfg.WATERMARK_ALPHA;
    ctx.drawImage(this.artCanvas, 0, 0, this.artCanvas.width, this.artCanvas.height,
      lay.boardX, lay.boardY, lay.boardW, lay.boardH);
    ctx.restore();

    // 6. 离屏预烘的经典拼图凹凸槽位分割线
    if (this.slotGridCanvas) {
      ctx.drawImage(this.slotGridCanvas, lay.boardX, lay.boardY, lay.boardW, lay.boardH);
    }

    // 7. 已拼锁死的拼图块
    for (var i = 0; i < this.pieces.length; i++) {
      var p = this.pieces[i];
      if (p.state !== 'placed') continue;
      this._renderSinglePiece(ctx, p, false);

      // 刚落槽瞬间的金光回弹闪光
      if (p.snapAnim > 0) {
        ctx.save();
        ctx.translate(lay.boardX + p.col * lay.pieceW, lay.boardY + p.row * lay.pieceH);
        Jigsaw.buildPiecePath(ctx, 0, 0, lay.pieceW, lay.pieceH, p.cell.edges, lay.tabDepth);
        ctx.fillStyle = 'rgba(255, 232, 118, ' + (p.snapAnim * 0.45).toFixed(2) + ')';
        ctx.fill();
        ctx.strokeStyle = 'rgba(250, 204, 21, ' + (p.snapAnim * 0.95).toFixed(2) + ')';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
    }

    // 内框细描边
    ctx.strokeStyle = 'rgba(92, 134, 168, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(lay.boardX, lay.boardY, lay.boardW, lay.boardH);

    // 8. 按住「偷看原图」时短暂叠加清晰完整原图
    if (this.peekAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = this.peekAlpha;
      ctx.drawImage(this.artCanvas, 0, 0, this.artCanvas.width, this.artCanvas.height,
        lay.boardX, lay.boardY, lay.boardW, lay.boardH);
      ctx.restore();

      if (this.peekActive) {
        var pillW = 148;
        var pillH = 28;
        var pillX = lay.boardX + (lay.boardW - pillW) * 0.5;
        var pillY = lay.boardY + 10;
        ctx.fillStyle = 'rgba(20, 41, 61, 0.82)';
        drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 14);
        ctx.fill();
        ctx.fillStyle = '#FFE680';
        ctx.font = '700 13px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('👁 原图预览 ' + this.peekTimer.toFixed(1) + 's', pillX + pillW * 0.5, pillY + pillH * 0.5 + 0.5);
      }
    }
  };

  PuzzleEngine.prototype._renderSnapGuide = function (ctx, piece) {
    var dist = Math.hypot(piece.x - piece.targetX, piece.y - piece.targetY);
    var tol = this.levelCfg.snapTolerance;
    if (dist > tol * 1.85) return;

    var inSnap = dist <= tol;
    var lay = this.layout;
    ctx.save();
    ctx.translate(lay.boardX + piece.col * lay.pieceW, lay.boardY + piece.row * lay.pieceH);
    Jigsaw.buildPiecePath(ctx, 0, 0, lay.pieceW, lay.pieceH, piece.cell.edges, lay.tabDepth);
    ctx.fillStyle = inSnap ? 'rgba(253, 224, 71, 0.34)' : 'rgba(255, 255, 255, 0.16)';
    ctx.fill();
    ctx.strokeStyle = inSnap ? '#F59E0B' : 'rgba(250, 204, 21, 0.65)';
    ctx.lineWidth = inSnap ? 3.2 : 2;
    ctx.setLineDash(inSnap ? [] : [5, 4]);
    ctx.stroke();
    ctx.restore();
  };

  PuzzleEngine.prototype._renderLoosePieces = function (ctx) {
    var list = [];
    for (var i = 0; i < this.pieces.length; i++) {
      var p = this.pieces[i];
      if (p.state === 'drifting' || p.state === 'returning') {
        list.push(p);
      }
    }
    list.sort(function (a, b) {
      return a.zOrder - b.zOrder;
    });

    for (var j = 0; j < list.length; j++) {
      this._renderSinglePiece(ctx, list[j], false);
    }
  };

  PuzzleEngine.prototype._renderSinglePiece = function (ctx, piece, isDragging) {
    if (!piece.sprite) return;
    var hw = piece.spriteCssW * 0.5;
    var hh = piece.spriteCssH * 0.5;

    ctx.save();
    ctx.translate(piece.x, piece.y);
    if (piece.scale !== 1) {
      ctx.scale(piece.scale, piece.scale);
    }

    // 非已拼态渲染柔和偏移投影（完全零 shadowBlur）
    if (piece.state !== 'placed' && piece.shadowSprite) {
      var shDx = isDragging ? 5 : 2;
      var shDy = isDragging ? 11 : 4.5;
      ctx.drawImage(piece.shadowSprite, -hw + shDx, -hh + shDy, piece.spriteCssW, piece.spriteCssH);
    }

    ctx.drawImage(piece.sprite, -hw, -hh, piece.spriteCssW, piece.spriteCssH);
    ctx.restore();
  };

  PuzzleEngine.prototype._renderParticlesAndPopups = function (ctx) {
    var i, item, alpha;

    // 拼接金光粒子
    for (i = 0; i < this.particles.length; i++) {
      item = this.particles[i];
      alpha = clamp(item.life / item.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = item.color;
      if (item.shape === 'star') {
        ctx.translate(item.x, item.y);
        ctx.beginPath();
        ctx.moveTo(0, -item.size * 1.4);
        ctx.lineTo(item.size * 0.45, -item.size * 0.45);
        ctx.lineTo(item.size * 1.4, 0);
        ctx.lineTo(item.size * 0.45, item.size * 0.45);
        ctx.lineTo(0, item.size * 1.4);
        ctx.lineTo(-item.size * 0.45, item.size * 0.45);
        ctx.lineTo(-item.size * 1.4, 0);
        ctx.lineTo(-item.size * 0.45, -item.size * 0.45);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 通关金色彩带烟花
    for (i = 0; i < this.confetti.length; i++) {
      item = this.confetti[i];
      alpha = clamp(item.life / item.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(item.x, item.y);
      ctx.rotate(item.rot);
      ctx.fillStyle = item.color;
      ctx.fillRect(-item.w * 0.5, -item.h * 0.5, item.w, item.h);
      ctx.restore();
    }

    // 漂浮提示文字（连击 / 微风缓速 / +2.0s / 完美拼成）
    for (i = 0; i < this.popups.length; i++) {
      item = this.popups[i];
      alpha = clamp(item.life / (item.maxLife * 0.45), 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 17px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = 'rgba(255, 253, 245, 0.95)';
      ctx.strokeText(item.text, item.x, item.y);
      ctx.fillStyle = item.color;
      ctx.fillText(item.text, item.x, item.y);
      ctx.restore();
    }
  };

  NP.Engine = PuzzleEngine;
})(window);
