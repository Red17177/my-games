/* ============================================================================
 * 《奶蛙大滑坡》(Naiwa Slope) — 极简 HUD、全端响应式画布与主循环控制器 (js/game.js)
 * ----------------------------------------------------------------------------
 * - 纯原生 Canvas 2D / ES5+ 兼容 IIFE，严禁 ES Module，全程零阴影模糊
 * - 全局挂载: window.SlopeGame
 * - 核心职责：
 *   1. 全端真响应式逻辑画布：横屏固定逻辑高 540（宽 680~1280），竖屏/方屏固定逻辑宽 540（高 540~980）
 *   2. 丝滑开局木屋冲出演出（0.68s）：无假障碍消失、无泥石流瞬移，无缝衔接滑行操控
 *   3. 高空拉远镜头：优先调用 terrain.computeCameraTarget，兜底拉远至 0.56 并向地面方向下移视野
 *   4. 全端单键操控（Space/↑/W/左键/全屏触屏）、一键重开、后台暂停节能与完整事件联动
 *   5. 独立本地纪录 ('naiwa_slope_records_v1') + PlayroomStore.submitScore('naiwa-slope', ...)
 * ============================================================================ */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'naiwa_slope_records_v1';
  var GAME_ID = 'naiwa-slope';
  var GAME_TITLE = '奶蛙大滑坡';
  var INTRO_DURATION = 0.68;
  var INTRO_SMASH_AT = 0.22;

  // --------------------------------------------------------------------------
  // 1. 工具函数 & 本地纪录存取（严格保持独立存储键与榜单契约）
  // --------------------------------------------------------------------------
  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function isMobileDevice() {
    if (typeof navigator === 'undefined') return false;
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  }

  function getConfig() {
    return global.SlopeConfig || {};
  }

  function getStorageKey() {
    var cfg = getConfig();
    return (cfg.STORAGE && cfg.STORAGE.recordsKey) || STORAGE_KEY;
  }

  function getPixelsPerMeter() {
    var cfg = getConfig();
    return (cfg.CANVAS && cfg.CANVAS.pixelsPerMeter) || 18;
  }

  function loadRecords() {
    var fallback = { bestDistance: 0, bestScore: 0, bestCombo: 1 };
    try {
      if (!global.localStorage) return fallback;
      var raw = global.localStorage.getItem(getStorageKey());
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return {
        bestDistance: Math.max(0, Math.floor(Number(parsed && parsed.bestDistance) || 0)),
        bestScore: Math.max(0, Math.floor(Number(parsed && parsed.bestScore) || 0)),
        bestCombo: Math.max(1, Math.floor(Number(parsed && parsed.bestCombo) || 1))
      };
    } catch (e) {
      return fallback;
    }
  }

  function saveRecords(rec) {
    try {
      if (!global.localStorage) return;
      global.localStorage.setItem(getStorageKey(), JSON.stringify({
        bestDistance: Math.max(0, Math.floor(rec.bestDistance || 0)),
        bestScore: Math.max(0, Math.floor(rec.bestScore || 0)),
        bestCombo: Math.max(1, Math.floor(rec.bestCombo || 1))
      }));
    } catch (e) {
      // 忽略隐私模式存储限制
    }
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    var rad = Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  // --------------------------------------------------------------------------
  // 2. 主控制器构造 (SlopeGameController)
  // --------------------------------------------------------------------------
  function SlopeGameController() {
    this.canvas = null;
    this.ctx = null;
    this.dom = {};

    this.logicalW = 960;
    this.logicalH = 540;
    this.dpr = 1;

    // 阶段: 'start' | 'intro' | 'playing' | 'paused' | 'gameover'
    this.phase = 'start';
    this.time = 0;
    this.lastFrameTs = 0;
    this.rafId = 0;
    this.runningLoop = false;

    // 核心子系统实例
    this.terrain = global.SlopeTerrain || null;
    this.physics = global.SlopePhysics || null;
    this.audio = global.SlopeAudio || null;
    this.entities = global.SlopeEntities && typeof global.SlopeEntities.createManager === 'function'
      ? global.SlopeEntities.createManager({ autoApplyPhysics: false })
      : null;
    this.renderer = global.SlopeRenderer && typeof global.SlopeRenderer.createRenderer === 'function'
      ? global.SlopeRenderer.createRenderer()
      : (global.SlopeRenderer || null);

    // 玩法状态（连击倍率纯粹由后空翻特技驱动 x1~x8）
    this.player = null;
    this.mudslide = null;
    this.records = loadRecords();
    this.cabinsSmashed = 0;
    this.beansCollected = 0;
    this.coinBoostCharge = 0;
    this.score = 0;
    this.actionScore = 0;
    this.maxEffectiveMult = 1;
    this.runSubmitted = false;
    this.currentBiomeId = 'morning_pine';
    this.lastShareText = '';

    // 开局木屋冲出演出状态（0.68s 丝滑无缝衔接）
    this.intro = {
      timer: 0,
      duration: INTRO_DURATION,
      cabinX: 280,
      cabinY: 340,
      cabinSmashed: false,
      bedboardTimer: 0,
      laughPoseTimer: 0
    };

    // 相机与震屏
    this.camera = {
      x: 0,
      y: 0,
      zoom: 1.0,
      shakeAmp: 0,
      shakeX: 0,
      shakeY: 0
    };

    // 全端单键输入状态
    this.input = {
      held: false,
      justPressed: false,
      tapCount: 0,
      pointerHeld: false,
      keyHeld: false
    };

    this.hudSyncAccum = 0;
  }

  // --------------------------------------------------------------------------
  // 3. DOM 绑定与全端真响应式画布尺寸计算
  // --------------------------------------------------------------------------
  SlopeGameController.prototype.init = function () {
    if (typeof document === 'undefined') return this;

    this.canvas = document.getElementById('gameCanvas');
    if (!this.canvas) return this;
    this.ctx = this.canvas.getContext('2d');

    this.dom = {
      stageWrap: document.getElementById('stageWrap'),
      gameHud: document.getElementById('gameHud'),
      hudDistance: document.getElementById('hudDistance'),
      hudScore: document.getElementById('hudScore'),
      hudComboWrap: document.getElementById('hudComboWrap'),
      hudMultiplier: document.getElementById('hudMultiplier'),
      hudFlameTag: document.getElementById('hudFlameTag'),
      hudBoostFill: document.getElementById('hudBoostFill'),
      btnMute: document.getElementById('btnMute'),
      btnQuickRestart: document.getElementById('btnQuickRestart'),
      btnPause: document.getElementById('btnPause'),
      recoverPrompt: document.getElementById('recoverPrompt'),
      recoverBarFill: document.getElementById('recoverBarFill'),
      startModal: document.getElementById('startModal'),
      startGameTitle: document.getElementById('startGameTitle'),
      btnStartMute: document.getElementById('btnStartMute'),
      btnStartGame: document.getElementById('btnStartGame'),
      btnLeaderboard: document.getElementById('btnLeaderboard'),
      pauseModal: document.getElementById('pauseModal'),
      pauseTitle: document.getElementById('pauseTitle'),
      btnResume: document.getElementById('btnResume'),
      btnPauseRestart: document.getElementById('btnPauseRestart'),
      gameOverModal: document.getElementById('gameOverModal'),
      overBadge: document.getElementById('overBadge'),
      overTitle: document.getElementById('overTitle'),
      overSub: document.getElementById('overSub'),
      newRecordBadge: document.getElementById('newRecordBadge'),
      finalDistanceVal: document.getElementById('finalDistanceVal'),
      finalScoreVal: document.getElementById('finalScoreVal'),
      finalMaxMultVal: document.getElementById('finalMaxMultVal'),
      finalFlipsVal: document.getElementById('finalFlipsVal'),
      btnRestartGame: document.getElementById('btnRestartGame'),
      btnOverLeaderboard: document.getElementById('btnOverLeaderboard')
    };

    this._syncBranding();
    this._resizeCanvas();
    this._bindEvents();
    this._refreshMuteButtons();
    this.prepareStartScene();
    this._startLoop();
    return this;
  };

  SlopeGameController.prototype._syncBranding = function () {
    if (typeof document !== 'undefined') {
      document.title = GAME_TITLE;
    }
    if (this.dom.startGameTitle) {
      this.dom.startGameTitle.textContent = GAME_TITLE;
    }
  };

  /**
   * 全端真响应式逻辑画布：
   * - 横屏 (aspect >= 1.2)：固定 logicalH = 540，logicalW = clamp(round(540 * aspect), 680, 1280)
   * - 竖屏/方屏 (aspect < 1.2)：固定 logicalW = 540，logicalH = clamp(round(540 / aspect), 540, 980)
   * - DPR 限制：移动端 <= 1.5，桌面端 <= 2
   */
  SlopeGameController.prototype._resizeCanvas = function () {
    if (!this.canvas) return;
    var wrap = this.dom.stageWrap;
    var cssW = (wrap && wrap.clientWidth) || global.innerWidth || 960;
    var cssH = (wrap && wrap.clientHeight) || global.innerHeight || 540;
    if (cssW < 1) cssW = 960;
    if (cssH < 1) cssH = 540;

    var aspect = cssW / cssH;
    if (aspect >= 1.2) {
      this.logicalH = 540;
      this.logicalW = clamp(Math.round(540 * aspect), 680, 1280);
    } else {
      this.logicalW = 540;
      this.logicalH = clamp(Math.round(540 / aspect), 540, 980);
    }

    var cfg = getConfig();
    var maxDpr = isMobileDevice()
      ? ((cfg.CANVAS && cfg.CANVAS.maxDprMobile) || 1.5)
      : ((cfg.CANVAS && cfg.CANVAS.maxDprDesktop) || 2);
    var rawDpr = (typeof global.devicePixelRatio === 'number' && global.devicePixelRatio > 0)
      ? global.devicePixelRatio
      : 1;
    this.dpr = Math.min(rawDpr, maxDpr);

    var targetPxW = Math.round(this.logicalW * this.dpr);
    var targetPxH = Math.round(this.logicalH * this.dpr);
    if (this.canvas.width !== targetPxW || this.canvas.height !== targetPxH) {
      this.canvas.width = targetPxW;
      this.canvas.height = targetPxH;
    }

    if (this.phase === 'start' && this.player) {
      this._positionStartCamera();
    }
  };

  SlopeGameController.prototype._positionStartCamera = function () {
    var cabinX = this.intro.cabinX;
    var cabinY = this.intro.cabinY;
    var isPortrait = this.logicalH > this.logicalW;
    this.camera.zoom = 1.0;
    this.camera.x = cabinX - this.logicalW * (isPortrait ? 0.36 : 0.40);
    this.camera.y = cabinY - this.logicalH * (isPortrait ? 0.56 : 0.60);
  };

  SlopeGameController.prototype._bindEvents = function () {
    var self = this;

    var onResize = function () {
      self._resizeCanvas();
    };
    global.addEventListener('resize', onResize);
    global.addEventListener('orientationchange', function () {
      setTimeout(onResize, 80);
    });

    // 切后台自动停帧与停持续音效，防移动端发热耗电
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        self._releaseAllInputs();
        if (self.phase === 'playing') {
          self.pauseGame();
        }
        if (self.audio && typeof self.audio.pauseAllLoops === 'function') {
          self.audio.pauseAllLoops();
        }
        self._stopLoop();
      } else {
        self.lastFrameTs = 0;
        self._resizeCanvas();
        self._startLoop();
        if (self.audio && typeof self.audio.resumeAllLoops === 'function' && self.phase === 'playing') {
          self.audio.resumeAllLoops();
        }
      }
    });

    if (this.dom.btnStartGame) {
      this.dom.btnStartGame.addEventListener('click', function () {
        self.startRun();
      });
    }
    if (this.dom.btnRestartGame) {
      this.dom.btnRestartGame.addEventListener('click', function () {
        self.startRun();
      });
    }
    if (this.dom.btnQuickRestart) {
      this.dom.btnQuickRestart.addEventListener('click', function (e) {
        e.stopPropagation();
        self.startRun();
      });
    }
    if (this.dom.btnPause) {
      this.dom.btnPause.addEventListener('click', function (e) {
        e.stopPropagation();
        self.togglePause();
      });
    }
    if (this.dom.btnResume) {
      this.dom.btnResume.addEventListener('click', function () {
        self.resumeGame();
      });
    }
    if (this.dom.btnPauseRestart) {
      this.dom.btnPauseRestart.addEventListener('click', function () {
        self.startRun();
      });
    }
    if (this.dom.btnMute) {
      this.dom.btnMute.addEventListener('click', function (e) {
        e.stopPropagation();
        self.toggleMute();
      });
    }
    if (this.dom.btnStartMute) {
      this.dom.btnStartMute.addEventListener('click', function (e) {
        e.stopPropagation();
        self.toggleMute();
      });
    }
    if (this.dom.btnLeaderboard) {
      this.dom.btnLeaderboard.addEventListener('click', function () {
        self.openLeaderboard();
      });
    }
    if (this.dom.btnOverLeaderboard) {
      this.dom.btnOverLeaderboard.addEventListener('click', function () {
        self.openLeaderboard();
      });
    }

    // PC 键盘控制：Space / ↑ / W 跳跃与后空翻，M 静音，P/Esc 暂停，R 秒开重来
    global.addEventListener('keydown', function (e) {
      var code = e.code || '';
      var key = e.key || '';
      var lbOpen = Boolean(document.getElementById('playroomLbModalOverlay'));

      if (code === 'KeyM' || key === 'm' || key === 'M') {
        self.toggleMute();
        return;
      }
      if ((code === 'KeyR' || key === 'r' || key === 'R') && !lbOpen) {
        if (self.phase === 'playing' || self.phase === 'paused' || self.phase === 'gameover') {
          e.preventDefault();
          if (!e.repeat) self.startRun();
        }
        return;
      }
      if (code === 'KeyP' || code === 'Escape') {
        if (!lbOpen && (self.phase === 'playing' || self.phase === 'paused')) {
          e.preventDefault();
          self.togglePause();
        }
        return;
      }

      var isActionKey = (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'KeyW' ||
        key === ' ' ||
        key === 'ArrowUp' ||
        key === 'w' ||
        key === 'W'
      );
      if (!isActionKey || lbOpen) return;

      if (self.phase === 'start') {
        e.preventDefault();
        if (!e.repeat) self.startRun();
        return;
      }
      if (self.phase === 'gameover' && code === 'Space') {
        e.preventDefault();
        if (!e.repeat) self.startRun();
        return;
      }

      if (self.phase === 'playing' || self.phase === 'intro') {
        e.preventDefault();
        if (!e.repeat) {
          self._onActionPress('key');
        }
      }
    });

    global.addEventListener('keyup', function (e) {
      var code = e.code || '';
      var key = e.key || '';
      if (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'KeyW' ||
        key === ' ' ||
        key === 'ArrowUp' ||
        key === 'w' ||
        key === 'W'
      ) {
        self._onActionRelease('key');
      }
    });

    global.addEventListener('blur', function () {
      self._releaseAllInputs();
    });

    // 全屏任意位置鼠标左键 / 触屏单指操控（忽略按钮、链接与弹窗）
    var target = this.dom.stageWrap || this.canvas;
    var isUiTarget = function (el) {
      if (!el || typeof el.closest !== 'function') return false;
      return Boolean(el.closest('button, a, .modal-card, .pr-lb-overlay'));
    };

    target.addEventListener('mousedown', function (e) {
      if (e.button !== 0 || isUiTarget(e.target)) return;
      if (self.phase === 'playing' || self.phase === 'intro') {
        e.preventDefault();
        self._onActionPress('pointer');
      }
    });

    global.addEventListener('mouseup', function (e) {
      if (e.button === 0) {
        self._onActionRelease('pointer');
      }
    });

    target.addEventListener('touchstart', function (e) {
      if (isUiTarget(e.target)) return;
      if (self.phase === 'playing' || self.phase === 'intro') {
        e.preventDefault();
        self._onActionPress('pointer');
      }
    }, { passive: false });

    target.addEventListener('touchend', function (e) {
      if (self.phase === 'playing' || self.phase === 'intro') {
        if (!isUiTarget(e.target)) e.preventDefault();
      }
      if (!e.touches || e.touches.length === 0) {
        self._onActionRelease('pointer');
      }
    }, { passive: false });

    target.addEventListener('touchcancel', function () {
      self._onActionRelease('pointer');
    });
  };

  SlopeGameController.prototype._onActionPress = function (source) {
    if (this.audio && typeof this.audio.unlock === 'function') {
      this.audio.unlock();
    }
    if (source === 'key') this.input.keyHeld = true;
    else this.input.pointerHeld = true;

    this.input.held = this.input.keyHeld || this.input.pointerHeld;
    this.input.justPressed = true;
    this.input.tapCount += 1;
  };

  SlopeGameController.prototype._onActionRelease = function (source) {
    if (source === 'key') this.input.keyHeld = false;
    else this.input.pointerHeld = false;
    this.input.held = this.input.keyHeld || this.input.pointerHeld;
  };

  SlopeGameController.prototype._releaseAllInputs = function () {
    this.input.keyHeld = false;
    this.input.pointerHeld = false;
    this.input.held = false;
    this.input.justPressed = false;
    this.input.tapCount = 0;
  };

  // --------------------------------------------------------------------------
  // 4. 场景状态切换：开局待机 -> 木屋冲出演出 -> 滑行主控 -> 暂停 -> 结算
  // --------------------------------------------------------------------------
  SlopeGameController.prototype._prepopulateAheadEntities = function () {
    if (!this.entities || typeof this.entities.update !== 'function') return;
    // 在 player.sleeping === true 时推进 0 秒流式生成，让前方真实奶豆引导线提前就位且不触发碰撞
    this.entities.update(0, {
      player: this.player,
      terrain: this.terrain,
      cameraX: this.camera.x,
      viewW: Math.max(this.logicalW, 960),
      mudslide: this.mudslide,
      mudslideX: null,
      distanceM: 0
    });
  };

  SlopeGameController.prototype.prepareStartScene = function () {
    this.phase = 'start';
    this._releaseAllInputs();

    if (this.terrain && typeof this.terrain.reset === 'function') {
      this.terrain.reset(1337);
    }

    var cabinX = (this.terrain && typeof this.terrain.CABIN_START_X === 'number')
      ? this.terrain.CABIN_START_X
      : 280;
    var cabinY = (this.terrain && typeof this.terrain.getGroundY === 'function')
      ? this.terrain.getGroundY(cabinX)
      : 340;

    this.player = this.physics && typeof this.physics.createPlayerState === 'function'
      ? this.physics.createPlayerState(this.terrain)
      : {
        x: cabinX, y: cabinY, vx: 0, vy: 0, speed: 0, angle: 0,
        grounded: true, altitude: 0, distanceM: 0, multiplier: 1, maxMultiplier: 1,
        totalFlips: 0, flameTier: 0, flameTimer: 0, mount: null, passengers: [],
        tumbled: false, tumbleProgress: 0, dead: false, sleeping: true
      };

    this.player.x = cabinX + 4;
    this.player.y = cabinY;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.speed = 0;
    this.player.angle = 0;
    this.player.sleeping = true;
    this.player.mount = null;
    this.player.passengers = [];

    this.mudslide = this.physics && typeof this.physics.createMudslideState === 'function'
      ? this.physics.createMudslideState(this.player, this.terrain)
      : { x: cabinX - 340, y: cabinY, speed: 0, gapPx: 340, gapMeters: 19, warningLevel: 'safe', dangerRatio: 0 };

    this.mudslide.x = cabinX - 340;
    this.mudslide.y = (this.terrain && typeof this.terrain.getGroundY === 'function')
      ? this.terrain.getGroundY(this.mudslide.x)
      : cabinY - 26;

    this.intro.timer = 0;
    this.intro.duration = INTRO_DURATION;
    this.intro.cabinX = cabinX;
    this.intro.cabinY = cabinY;
    this.intro.cabinSmashed = false;
    this.intro.bedboardTimer = 0;
    this.intro.laughPoseTimer = 0;

    this._positionStartCamera();
    this.camera.shakeAmp = 0;
    this.camera.shakeX = 0;
    this.camera.shakeY = 0;

    if (this.entities && typeof this.entities.reset === 'function') {
      this.entities.reset(cabinX + 260);
      this._prepopulateAheadEntities();
    }

    this._setModalVisibility({ start: true, hud: false, pause: false, over: false, recover: false });
    if (this.audio && typeof this.audio.stopAll === 'function') {
      this.audio.stopAll();
    }
  };

  SlopeGameController.prototype.startRun = function () {
    if (this.audio && typeof this.audio.unlock === 'function') {
      this.audio.unlock();
    }
    if (global.PlayroomStore && typeof global.PlayroomStore.closeModal === 'function') {
      global.PlayroomStore.closeModal();
    }

    this._releaseAllInputs();

    if (this.terrain && typeof this.terrain.reset === 'function') {
      this.terrain.reset(Date.now() % 100000);
    }

    var cabinX = (this.terrain && typeof this.terrain.CABIN_START_X === 'number')
      ? this.terrain.CABIN_START_X
      : 280;
    var cabinY = (this.terrain && typeof this.terrain.getGroundY === 'function')
      ? this.terrain.getGroundY(cabinX)
      : 340;

    this.player = this.physics && typeof this.physics.createPlayerState === 'function'
      ? this.physics.createPlayerState(this.terrain)
      : {
        x: cabinX, y: cabinY, vx: 355, vy: 0, speed: 355, angle: 0,
        grounded: true, altitude: 0, distanceM: 0, multiplier: 1, maxMultiplier: 1,
        totalFlips: 0, flameTier: 0, flameTimer: 0, mount: null, passengers: [],
        tumbled: false, tumbleProgress: 0, dead: false, sleeping: false
      };

    this.player.x = cabinX + 4;
    this.player.y = cabinY;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.speed = 0;
    this.player.angle = 0;
    this.player.sleeping = true;
    this.player.dead = false;
    this.player.mount = null;
    this.player.passengers = [];

    var mCfg = getConfig().MUDSLIDE || {};
    this.mudslide = this.physics && typeof this.physics.createMudslideState === 'function'
      ? this.physics.createMudslideState(this.player, this.terrain)
      : { x: cabinX - 340, y: cabinY, speed: 290, gapPx: 340, gapMeters: 19, warningLevel: 'safe', dangerRatio: 0.2 };

    this.mudslide.x = cabinX - 340;
    this.mudslide.y = (this.terrain && typeof this.terrain.getGroundY === 'function')
      ? this.terrain.getGroundY(this.mudslide.x)
      : cabinY;
    this.mudslide.speed = (mCfg.baseSpeed || 319.5) * 0.72;
    this.mudslide.targetSpeed = mCfg.baseSpeed || 319.5;

    this.cabinsSmashed = 0;
    this.beansCollected = 0;
    this.coinBoostCharge = 0;
    this.score = 0;
    this.actionScore = 0;
    this.maxEffectiveMult = 1;
    this.runSubmitted = false;
    this.currentBiomeId = 'morning_pine';

    this.intro.timer = 0;
    this.intro.duration = INTRO_DURATION;
    this.intro.cabinX = cabinX;
    this.intro.cabinY = cabinY;
    this.intro.cabinSmashed = false;
    this.intro.bedboardTimer = 2.0;
    this.intro.laughPoseTimer = 0;

    this._positionStartCamera();
    this.camera.shakeAmp = 3.2;

    if (this.entities && typeof this.entities.reset === 'function') {
      this.entities.reset(cabinX + 260);
      this._prepopulateAheadEntities();
    }

    this.phase = 'intro';
    this._setModalVisibility({ start: false, hud: true, pause: false, over: false, recover: false });
    this._syncHud();

    if (this.audio) {
      if (typeof this.audio.resumeAllLoops === 'function') this.audio.resumeAllLoops();
      if (typeof this.audio.setMudslideRumble === 'function') this.audio.setMudslideRumble(0.62);
    }
  };

  SlopeGameController.prototype.pauseGame = function () {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this._releaseAllInputs();
    this._setModalVisibility({ start: false, hud: true, pause: true, over: false, recover: false });
    if (this.audio && typeof this.audio.pauseAllLoops === 'function') {
      this.audio.pauseAllLoops();
    }
  };

  SlopeGameController.prototype.resumeGame = function () {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.lastFrameTs = 0;
    this._setModalVisibility({ start: false, hud: true, pause: false, over: false, recover: false });
    if (this.audio && typeof this.audio.resumeAllLoops === 'function') {
      this.audio.resumeAllLoops();
    }
  };

  SlopeGameController.prototype.togglePause = function () {
    if (this.phase === 'playing') this.pauseGame();
    else if (this.phase === 'paused') this.resumeGame();
  };

  SlopeGameController.prototype.toggleMute = function () {
    if (this.audio && typeof this.audio.toggleMute === 'function') {
      this.audio.toggleMute();
    }
    this._refreshMuteButtons();
  };

  SlopeGameController.prototype.openLeaderboard = function () {
    if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
      global.PlayroomStore.openModal(GAME_ID);
    }
  };

  SlopeGameController.prototype.buildShareText = function () {
    var p = this.player || {};
    var distM = Math.max(0, Math.floor(p.distanceM || 0));
    var finalScore = Math.max(0, Math.floor(this.score || 0));
    var mult = Math.max(1, this.maxEffectiveMult || p.maxMultiplier || 1);
    var flips = Math.max(0, Math.floor(p.totalFlips || 0));
    var biomeInfo = this.terrain && typeof this.terrain.getBiome === 'function'
      ? this.terrain.getBiome(distM)
      : null;
    var biomeName = (biomeInfo && biomeInfo.biome && biomeInfo.biome.name) || '晨光松林';

    return '🐸 我在《' + GAME_TITLE + '》狂飙逃出 ' + distM + 'm，斩获 ' + finalScore +
      ' 分（最高倍率 x' + mult + ' · ' + flips + ' 次后空翻 · 抵达' + biomeName + '）！';
  };

  SlopeGameController.prototype.copyShareReport = function () {
    var text = this.lastShareText || this.buildShareText();
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).catch(function () {});
    }
    return text;
  };

  SlopeGameController.prototype._refreshMuteButtons = function () {
    var muted = this.audio && typeof this.audio.isMuted === 'function' ? this.audio.isMuted() : false;
    var icon = muted ? '🔇' : '🔊';
    if (this.dom.btnMute) this.dom.btnMute.textContent = icon;
    if (this.dom.btnStartMute) this.dom.btnStartMute.textContent = icon;
  };

  SlopeGameController.prototype._setModalVisibility = function (flags) {
    var toggle = function (el, show) {
      if (!el) return;
      if (show) el.classList.remove('hidden');
      else el.classList.add('hidden');
    };
    toggle(this.dom.startModal, !!flags.start);
    toggle(this.dom.gameHud, !!flags.hud);
    toggle(this.dom.pauseModal, !!flags.pause);
    toggle(this.dom.gameOverModal, !!flags.over);
    toggle(this.dom.recoverPrompt, !!flags.recover);
  };

  SlopeGameController.prototype._addShake = function (amp) {
    this.camera.shakeAmp = Math.max(this.camera.shakeAmp, amp || 0);
  };

  SlopeGameController.prototype._spawnWorldText = function (text, x, y, opts) {
    if (!this.entities || typeof this.entities.addFloatingText !== 'function') return;
    this.entities.addFloatingText(text, x, y, opts || {});
  };

  // 纯后空翻特技驱动连击倍率 (x1 ~ x8)
  SlopeGameController.prototype.getEffectiveMultiplier = function () {
    var baseMult = (this.player && typeof this.player.multiplier === 'number') ? this.player.multiplier : 1;
    var clamped = clamp(Math.floor(baseMult), 1, 8);
    if (clamped > this.maxEffectiveMult) {
      this.maxEffectiveMult = clamped;
    }
    return clamped;
  };

  SlopeGameController.prototype._getBoostMeterRatio = function () {
    var p = this.player;
    if (!p) return 0;

    if (typeof p.coinBoostRatio === 'number' && isFinite(p.coinBoostRatio)) {
      return clamp(p.coinBoostRatio, 0, 1);
    }
    if (typeof p.boostMeterRatio === 'number' && isFinite(p.boostMeterRatio)) {
      return clamp(p.boostMeterRatio, 0, 1);
    }
    if (typeof p.coinMeter === 'number' && isFinite(p.coinMeter)) {
      var maxM = (typeof p.coinMeterMax === 'number' && p.coinMeterMax > 0) ? p.coinMeterMax : 1;
      return clamp(p.coinMeter / maxM, 0, 1);
    }
    if (typeof p.boostMeter === 'number' && isFinite(p.boostMeter)) {
      var maxB = (typeof p.boostMeterMax === 'number' && p.boostMeterMax > 0) ? p.boostMeterMax : 1;
      return clamp(p.boostMeter / maxB, 0, 1);
    }
    if ((p.flameTier || 0) >= 1 && (p.flameMaxDuration || 0) > 0) {
      return clamp((p.flameTimer || 0) / p.flameMaxDuration, 0, 1);
    }
    return clamp(this.coinBoostCharge, 0, 1);
  };

  // --------------------------------------------------------------------------
  // 5. 主循环 (requestAnimationFrame + dt <= 0.05s + 切后台停帧)
  // --------------------------------------------------------------------------
  SlopeGameController.prototype._startLoop = function () {
    if (this.runningLoop) return;
    this.runningLoop = true;
    var self = this;

    var tick = function (ts) {
      if (!self.runningLoop) return;
      self.rafId = global.requestAnimationFrame(tick);

      if (!self.lastFrameTs) {
        self.lastFrameTs = ts;
      }
      var rawDt = (ts - self.lastFrameTs) * 0.001;
      self.lastFrameTs = ts;
      var dt = clamp(isFinite(rawDt) && rawDt > 0 ? rawDt : 0.016, 0, 0.05);

      self._update(dt);
      self._render();
    };

    this.rafId = global.requestAnimationFrame(tick);
  };

  SlopeGameController.prototype._stopLoop = function () {
    this.runningLoop = false;
    if (this.rafId && typeof global.cancelAnimationFrame === 'function') {
      global.cancelAnimationFrame(this.rafId);
    }
    this.rafId = 0;
  };

  SlopeGameController.prototype._update = function (dt) {
    if (this.phase === 'paused') return;

    this.time += dt;

    if (this.camera.shakeAmp > 0.05) {
      this.camera.shakeX = (Math.random() * 2 - 1) * this.camera.shakeAmp;
      this.camera.shakeY = (Math.random() * 2 - 1) * this.camera.shakeAmp;
      this.camera.shakeAmp *= Math.pow(0.84, dt * 60);
    } else {
      this.camera.shakeAmp = 0;
      this.camera.shakeX = 0;
      this.camera.shakeY = 0;
    }

    if (this.intro.bedboardTimer > 0) {
      this.intro.bedboardTimer = Math.max(0, this.intro.bedboardTimer - dt);
    }
    if (this.intro.laughPoseTimer > 0) {
      this.intro.laughPoseTimer = Math.max(0, this.intro.laughPoseTimer - dt);
    }

    if (this.phase === 'start') {
      this._updateStartPreview(dt);
      return;
    }
    if (this.phase === 'intro') {
      this._updateIntroCutscene(dt);
      return;
    }
    if (this.phase === 'gameover') {
      this._updateGameOverIdle(dt);
      return;
    }

    this._updatePlaying(dt);
  };

  SlopeGameController.prototype._updateStartPreview = function (dt) {
    var cabinX = this.intro.cabinX;
    this.mudslide.x = cabinX - 340 + Math.sin(this.time * 1.8) * 16;
    if (this.terrain && typeof this.terrain.getGroundY === 'function') {
      this.mudslide.y = this.terrain.getGroundY(this.mudslide.x);
    }
    if (this.entities && this.entities.particles) {
      if (Math.random() < dt * 10) {
        this.entities.particles.emitMudSplash(this.mudslide.x + 24, this.mudslide.y - 36, 1, 45);
      }
      this.entities.particles.update(dt, this.camera.x - 300);
    }
  };

  /**
   * 0.68s 丝滑木屋冲出演出：
   * - 0 ~ 0.22s：泥石流从后方轰鸣逼近并撞破木屋后墙
   * - 0.22 ~ 0.68s：奶蛙带床板滑出，泥石流以自然速度跟进
   * - 0.68s 结束时直接保留当前泥石流世界坐标进入 playing，彻底消灭瞬移！
   */
  SlopeGameController.prototype._updateIntroCutscene = function (dt) {
    this.intro.timer += dt;
    var t = this.intro.timer;
    var cabinX = this.intro.cabinX;
    var cabinY = this.intro.cabinY;

    if (t < INTRO_SMASH_AT) {
      var p1 = clamp(t / INTRO_SMASH_AT, 0, 1);
      this.mudslide.x = lerp(cabinX - 340, cabinX - 130, p1 * p1);
      if (this.terrain && typeof this.terrain.getGroundY === 'function') {
        this.mudslide.y = this.terrain.getGroundY(this.mudslide.x);
      }
      this._addShake(2.2 + p1 * 4.8);
      if (this.entities && this.entities.particles && Math.random() < dt * 26) {
        this.entities.particles.emitMudSplash(this.mudslide.x + 20, this.mudslide.y - 26, 2, 110);
      }
    } else {
      if (!this.intro.cabinSmashed) {
        this.intro.cabinSmashed = true;
        this.player.sleeping = false;
        this.intro.laughPoseTimer = 1.2;
        this.player.vx = 520;
        this.player.vy = -195;
        this.player.speed = 520;
        this.player.grounded = false;
        this._addShake(12);

        if (this.entities) {
          this.entities.particles.emitWoodShatter(cabinX, cabinY - 52, 30, true);
          this.entities.particles.emitMudSplash(cabinX - 64, cabinY - 24, 14, 150);
          this._spawnWorldText('冲出木屋!', cabinX + 42, cabinY - 90, {
            color: '#ffe066',
            strokeColor: '#5c2d00',
            scale: 1.2,
            isTrick: true
          });
        }
        if (this.audio && typeof this.audio.playCabinSmash === 'function') {
          this.audio.playCabinSmash();
        }
      }

      // 泥石流以自然速度平滑推进，绝不瞬移
      var mCfg = getConfig().MUDSLIDE || {};
      var naturalMudSpd = (mCfg.baseSpeed || 319.5) * 0.42;
      this.mudslide.x += naturalMudSpd * dt;
      this.mudslide.speed = lerp(this.mudslide.speed || naturalMudSpd, (mCfg.baseSpeed || 319.5) * 0.85, Math.min(1, dt * 3.5));
      if (this.terrain && typeof this.terrain.getGroundY === 'function') {
        this.mudslide.y = this.terrain.getGroundY(this.mudslide.x);
      }

      this.player.x += this.player.vx * dt;
      this.player.vy += 1080 * dt;
      this.player.y += this.player.vy * dt;

      var gSample = this.terrain && typeof this.terrain.sample === 'function'
        ? this.terrain.sample(this.player.x)
        : { y: cabinY, angle: 0.14 };
      if (this.player.y >= gSample.y) {
        this.player.y = gSample.y;
        this.player.vy = Math.tan(gSample.angle) * this.player.vx;
        this.player.grounded = true;
        this.player.altitude = 0;
        this.player.angle = lerp(this.player.angle, gSample.angle, Math.min(1, dt * 14));
      } else {
        this.player.altitude = Math.max(0, gSample.y - this.player.y);
        this.player.angle = lerp(this.player.angle, -0.16, Math.min(1, dt * 8));
      }
      this.player.speed = Math.hypot(this.player.vx, this.player.vy);

      if (this.entities && this.entities.particles && Math.random() < dt * 22) {
        this.entities.particles.emitWoodShatter(this.player.x - 22, this.player.y - 12, 1, false);
      }
    }

    var isPortrait = this.logicalH > this.logicalW;
    var targetCamX = this.player.x - this.logicalW * (isPortrait ? 0.25 : 0.28);
    var targetCamY = this.player.y - this.logicalH * (isPortrait ? 0.56 : 0.60);
    this.camera.x = lerp(this.camera.x, targetCamX, Math.min(1, dt * 7.5));
    this.camera.y = lerp(this.camera.y, targetCamY, Math.min(1, dt * 7.5));

    if (this.entities) {
      this.entities.particles.update(dt, this.camera.x - 320);
      for (var i = this.entities.floatingTexts.length - 1; i >= 0; i--) {
        var ft = this.entities.floatingTexts[i];
        ft.life += dt;
        ft.y += ft.vy * dt;
        if (ft.life >= ft.maxLife) this.entities.floatingTexts.splice(i, 1);
      }
    }

    if (t >= this.intro.duration) {
      this.phase = 'playing';
      // 丝滑衔接：保留 mudslide.x 当前世界坐标，仅同步间距与巡航速度
      var gapPx = Math.max(0, this.player.x - this.mudslide.x);
      var mCfgEnd = getConfig().MUDSLIDE || {};
      this.mudslide.speed = Math.max(this.mudslide.speed || 0, (mCfgEnd.baseSpeed || 319.5) * 0.86);
      this.mudslide.targetSpeed = mCfgEnd.baseSpeed || 319.5;
      this.mudslide.gapPx = gapPx;
      this.mudslide.gapMeters = gapPx / getPixelsPerMeter();
      this.mudslide.warningLevel = gapPx <= (mCfgEnd.dangerDistPx || 220)
        ? 'danger'
        : (gapPx <= (mCfgEnd.warningDistPx || 420) ? 'warn' : 'safe');
      this.mudslide.dangerRatio = clamp(1 - gapPx / Math.max(1, mCfgEnd.maxLagDistPx || 680), 0, 1);
      this.input.justPressed = false;
      this.input.tapCount = 0;
    }
  };

  /**
   * 高空拉远镜头更新：
   * - 优先调用 this.terrain.computeCameraTarget(p, this.logicalW, this.logicalH, this.camera, dt)
   * - 兜底方案：zoom 随离地高度与速度平滑拉远至 0.56，targetCamY 随高度向 groundY 方向下移，始终将落地坡面收入视野
   */
  SlopeGameController.prototype._updateCameraPlaying = function (p, dt) {
    if (this.terrain && typeof this.terrain.computeCameraTarget === 'function') {
      var camRes = this.terrain.computeCameraTarget(p, this.logicalW, this.logicalH, this.camera, dt);
      if (camRes) {
        var nextZoom = typeof camRes.zoom === 'number' && isFinite(camRes.zoom) ? camRes.zoom : this.camera.zoom;
        this.camera.zoom = clamp(nextZoom, 0.52, 1.08);
        var nextX = typeof camRes.x === 'number' ? camRes.x : (typeof camRes.camX === 'number' ? camRes.camX : this.camera.x);
        var nextY = typeof camRes.y === 'number' ? camRes.y : (typeof camRes.camY === 'number' ? camRes.camY : this.camera.y);
        this.camera.x = nextX;
        this.camera.y = nextY;
        return;
      }
    }

    var groundY = (this.terrain && typeof this.terrain.getGroundY === 'function')
      ? this.terrain.getGroundY(p.x)
      : p.y;
    var alt = Math.max(0, typeof p.altitude === 'number' && isFinite(p.altitude) ? p.altitude : (groundY - p.y));
    var speed = p.speed || Math.abs(p.vx || 0);

    var speedNorm = clamp((speed - 340) / 360, 0, 1);
    var altNorm = clamp((alt - 16) / 420, 0, 1);
    var targetZoom = clamp(1.0 - Math.pow(speedNorm, 0.9) * 0.10 - Math.pow(altNorm, 0.78) * 0.36, 0.56, 1.0);
    var zoomRate = targetZoom < this.camera.zoom ? 5.0 : 2.5;
    this.camera.zoom = lerp(this.camera.zoom, targetZoom, 1 - Math.exp(-zoomRate * dt));

    var visW = this.logicalW / this.camera.zoom;
    var visH = this.logicalH / this.camera.zoom;
    var isPortrait = this.logicalH > this.logicalW;

    var leadX = visW * (isPortrait ? 0.24 : 0.27);
    var targetCamX = p.x - leadX;

    // 高空时焦点向 groundY 下移（正 Y 方向），既看清落坡又保证主角不顶出画面上沿
    var groundPull = clamp(alt / 340, 0, 0.52);
    var focusY = lerp(p.y, groundY, groundPull);
    var baseAnchorY = isPortrait ? 0.56 : 0.58;
    var targetCamY = Math.min(focusY - visH * baseAnchorY, p.y - visH * 0.20);

    this.camera.x = lerp(this.camera.x, targetCamX, 1 - Math.exp(-12 * dt));
    this.camera.y = lerp(this.camera.y, targetCamY, 1 - Math.exp(-8.5 * dt));
  };

  SlopeGameController.prototype._updatePlaying = function (dt) {
    var p = this.player;
    var mud = this.mudslide;

    var physEvents = [];
    if (this.physics && typeof this.physics.step === 'function') {
      physEvents = this.physics.step(p, mud, {
        held: this.input.held,
        justPressed: this.input.justPressed,
        tapCount: this.input.tapCount
      }, dt, this.terrain) || [];
    }
    this.input.justPressed = false;
    this.input.tapCount = 0;

    this._handlePhysicsEvents(physEvents);

    if (p.dead) {
      this._triggerGameOver();
      return;
    }

    this._updateCameraPlaying(p, dt);

    var visW = this.logicalW / (this.camera.zoom || 1.0);
    var distM = (this.terrain && typeof this.terrain.getDistanceMeters === 'function')
      ? this.terrain.getDistanceMeters(p.x)
      : Math.max(0, (p.x - this.intro.cabinX) / getPixelsPerMeter());
    p.distanceM = distM;

    if (this.entities && typeof this.entities.update === 'function') {
      var entEvents = this.entities.update(dt, {
        player: p,
        terrain: this.terrain,
        cameraX: this.camera.x,
        viewW: visW,
        mudslide: mud,
        mudslideX: mud ? mud.x : null,
        distanceM: distM
      }) || [];
      this._handleEntityEvents(entEvents);
    }

    if (this.coinBoostCharge > 0 && (p.flameTier || 0) === 0) {
      this.coinBoostCharge = Math.max(0, this.coinBoostCharge - dt * 0.035);
    }

    var scorePerM = (getConfig().COMBO && getConfig().COMBO.scorePerMeter) || 2;
    this.score = Math.floor(distM * scorePerM + this.actionScore);

    if (this.audio) {
      var isAtv = p.mount === 'yellow_atv';
      var spdRatio = clamp((p.vx - 220) / 760, 0, 1);
      if (typeof this.audio.setAtvEngine === 'function') {
        this.audio.setAtvEngine(isAtv, spdRatio);
      }
      if (typeof this.audio.setMudslideRumble === 'function') {
        var mudIntensity = clamp(0.12 + (mud.dangerRatio || 0) * 0.88, 0, 1);
        this.audio.setMudslideRumble(mudIntensity);
      }
    }

    var biomeInfo = this.terrain && typeof this.terrain.getBiome === 'function'
      ? this.terrain.getBiome(distM)
      : null;
    if (biomeInfo && biomeInfo.biome && biomeInfo.biome.id !== this.currentBiomeId) {
      this.currentBiomeId = biomeInfo.biome.id;
      this._spawnWorldText((biomeInfo.biome.icon || '🌲') + ' ' + biomeInfo.biome.name, p.x + 28, p.y - 84, {
        color: '#e9d8ff',
        strokeColor: '#3a1d66',
        scale: 1.18,
        isTrick: true
      });
    }

    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= 0.06) {
      this.hudSyncAccum = 0;
      this._syncHud();
    }
  };

  SlopeGameController.prototype._updateGameOverIdle = function (dt) {
    if (this.mudslide) {
      this.mudslide.x += 90 * dt;
      if (this.terrain && typeof this.terrain.getGroundY === 'function') {
        this.mudslide.y = this.terrain.getGroundY(this.mudslide.x);
      }
    }
    if (this.entities && this.entities.particles) {
      if (this.mudslide && Math.random() < dt * 16) {
        this.entities.particles.emitMudSplash(this.mudslide.x + 15, this.mudslide.y - 24, 1, 70);
      }
      this.entities.particles.update(dt, this.camera.x - 360);
    }
  };

  // --------------------------------------------------------------------------
  // 6. 物理事件 & 实体事件联动处理
  // --------------------------------------------------------------------------
  SlopeGameController.prototype._handleSpecialEvent = function (ev) {
    var p = this.player;
    var ex = (ev && typeof ev.x === 'number') ? ev.x : (p ? p.x : 0);
    var ey = (ev && typeof ev.y === 'number') ? ev.y : (p ? p.y : 0);
    var mult = this.getEffectiveMultiplier();

    if (ev.type === 'cabinRoofLaunch') {
      if (ev.score) this.actionScore += Math.round(ev.score * mult);
      this._addShake(ev.shake || 4.5);
      if (this.audio && typeof this.audio.playJump === 'function') {
        this.audio.playJump(true);
      }
      if (!ev.silentText) {
        this._spawnWorldText(ev.text || '屋顶弹射!', ex, ey - 58, {
          color: '#ffe066',
          strokeColor: '#5c2d00',
          scale: 1.16,
          isTrick: true
        });
      }
      return true;
    }

    if (ev.type === 'longNaiwaProne') {
      if (ev.score) this.actionScore += Math.round(ev.score * mult);
      this._addShake(ev.shake || 3.5);
      if (this.audio) {
        if (typeof this.audio.playBackflipBoost === 'function') {
          this.audio.playBackflipBoost(1);
        } else if (typeof this.audio.playJump === 'function') {
          this.audio.playJump(true);
        }
      }
      this._spawnWorldText(ev.text || '长条奶蛙贴地冲刺!', ex, ey - 56, {
        color: '#ffe866',
        strokeColor: '#5c3400',
        scale: 1.16,
        isTrick: true
      });
      return true;
    }

    if (ev.type === 'mountAbsorb') {
      this._addShake(ev.shake || 7.5);
      if (p && this.physics && typeof this.physics.applyImpulse === 'function') {
        this.physics.applyImpulse(p, typeof ev.boostVx === 'number' ? ev.boostVx : 25, ev.bounceVy || -240);
      }
      if (this.audio && typeof this.audio.playRockHit === 'function') {
        this.audio.playRockHit(true);
      }
      return true;
    }

    if (ev.type === 'meter_boost') {
      this.coinBoostCharge = 0;
      if (ev.score) this.actionScore += Math.round(ev.score * mult);
      this._addShake(ev.shake || 6);
      if (p && this.physics && typeof this.physics.applyFlameBoost === 'function' && (p.flameTier || 0) < 1) {
        this.physics.applyFlameBoost(p, 1);
      }
      if (this.audio) {
        if (typeof this.audio.playFlameRush === 'function') {
          this.audio.playFlameRush();
        } else if (typeof this.audio.playBackflipBoost === 'function') {
          this.audio.playBackflipBoost(2);
        }
      }
      this._spawnWorldText(ev.text || '⚡ 蓝焰加速!', ex, ey - 64, {
        color: '#74e8ff',
        strokeColor: '#0e3c66',
        scale: 1.24,
        isTrick: true
      });
      if (this.entities && this.entities.particles) {
        this.entities.particles.emitCoinSparkle(ex, ey - 18, 16, true);
      }
      return true;
    }

    return false;
  };

  SlopeGameController.prototype._handlePhysicsEvents = function (events) {
    if (!Array.isArray(events) || events.length === 0) return;
    var cfgCombo = getConfig().COMBO || {};
    var flipBase = cfgCombo.scoreBackflipBase || 200;

    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (!ev || !ev.type) continue;

      if (this._handleSpecialEvent(ev)) continue;

      if (ev.type === 'jump') {
        if (this.audio && typeof this.audio.playJump === 'function') {
          this.audio.playJump(ev.mountKey === 'archaeopteryx');
        }
        if (this.entities && this.entities.particles) {
          this.entities.particles.emitGrassSpray(ev.x, ev.y, 7, 0);
        }
      } else if (ev.type === 'backflip_complete' || ev.type === 'flip_midair') {
        var midFlips = ev.flips || ev.airFlips || 1;
        this._spawnWorldText(midFlips + ' 圈后空翻!', ev.x, ev.y - 52, {
          color: '#fff3bf',
          strokeColor: '#7a3e00',
          scale: 1.08 + Math.min(0.3, midFlips * 0.08),
          isTrick: true
        });
      } else if (ev.type === 'perfect_landing') {
        var mult = this.getEffectiveMultiplier();
        var gain = Math.round(flipBase * (ev.flips || 1) * mult);
        this.actionScore += gain;
        this._addShake(ev.flips >= 2 ? 7 : 4);

        var label = (ev.flips >= 2 ? (ev.flips + '连后空翻! ') : '后空翻稳落! ') + (ev.flameName || ('+' + gain));
        this._spawnWorldText(label, ev.x, ev.y - 60, {
          color: ev.flameTier >= 3 ? '#ff922b' : '#ffe066',
          strokeColor: '#4a1800',
          scale: 1.22,
          isTrick: true
        });
        if (this.entities && this.entities.particles) {
          this.entities.particles.emitCoinSparkle(ev.x, ev.y - 16, 14, ev.flips >= 2);
        }
        if (this.audio && typeof this.audio.playBackflipBoost === 'function') {
          this.audio.playBackflipBoost(ev.flips || 1);
        }

        if (ev.flips >= 2) {
          this.intro.laughPoseTimer = 1.2;
          if (this.audio && typeof this.audio.playSpecialLaugh === 'function') {
            this.audio.playSpecialLaugh(false);
          }
        }
      } else if (ev.type === 'flame_rush') {
        this._addShake(8);
        if (this.player) {
          this._spawnWorldText('🔥 火焰狂飙!', this.player.x, this.player.y - 72, {
            color: '#ff922b',
            strokeColor: '#5c1200',
            scale: 1.3,
            isTrick: true
          });
        }
        if (this.audio && typeof this.audio.playFlameRush === 'function') {
          this.audio.playFlameRush();
        }
      } else if (ev.type === 'tumble') {
        this._addShake(9);
        if (this.audio && typeof this.audio.playRockHit === 'function') {
          this.audio.playRockHit(false);
        }
      } else if (ev.type === 'recover_tap') {
        if (this.audio && typeof this.audio.playRecoverTap === 'function') {
          this.audio.playRecoverTap(ev.progress || 0);
        }
      } else if (ev.type === 'recover_complete' || ev.type === 'recovered') {
        if (this.player) {
          this._spawnWorldText('起身冲刺!', this.player.x, this.player.y - 46, {
            color: '#74f2ce',
            strokeColor: '#1b4332',
            scale: 1.1
          });
        }
      }
    }
  };

  SlopeGameController.prototype._handleEntityEvents = function (events) {
    if (!Array.isArray(events) || events.length === 0) return;
    var p = this.player;
    var mud = this.mudslide;
    var mult = this.getEffectiveMultiplier();

    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (!ev || !ev.type) continue;

      if (this._handleSpecialEvent(ev)) continue;

      if (ev.type === 'bean') {
        this.beansCollected += 1;
        this.actionScore += Math.round((ev.score || 25) * mult);
        this.coinBoostCharge = Math.min(1, this.coinBoostCharge + (ev.meterDelta || (1 / 12)));
        if (this.audio && typeof this.audio.playBean === 'function') {
          this.audio.playBean();
        }
        // 兜底：若底层未主动管理金币加速槽，满槽自动触发一次蓝焰加速
        if (this.coinBoostCharge >= 1 && p && typeof p.coinMeter !== 'number' && typeof p.boostMeter !== 'number') {
          this._handleSpecialEvent({ type: 'meter_boost', x: p.x, y: p.y });
        }
      } else if (ev.type === 'beanArcComplete') {
        this.actionScore += Math.round((ev.score || 140) * mult);
        this.coinBoostCharge = Math.min(1, this.coinBoostCharge + 0.35);
        if (this.physics && typeof this.physics.applyImpulse === 'function') {
          this.physics.applyImpulse(p, ev.boostVx || 165, 0);
        }
        if (this.physics && typeof this.physics.applyFlameBoost === 'function' && (p.flameTier || 0) < 1) {
          this.physics.applyFlameBoost(p, 1);
        }
        if (this.audio && typeof this.audio.playBackflipBoost === 'function') {
          this.audio.playBackflipBoost(1);
        }
      } else if (ev.type === 'ramp') {
        this.actionScore += Math.round((ev.score || 45) * mult);
        if (this.physics && typeof this.physics.applyImpulse === 'function') {
          this.physics.applyImpulse(p, ev.boostVx || 135, ev.launchVy || -520);
        }
        if (this.audio && typeof this.audio.playJump === 'function') {
          this.audio.playJump(true);
        }
      } else if (ev.type === 'snailBounce') {
        this.actionScore += Math.round((ev.score || 65) * mult);
        if (this.physics && typeof this.physics.applyImpulse === 'function') {
          this.physics.applyImpulse(p, 75, ev.bounceVy || -430);
        }
        if (this.audio && typeof this.audio.playJump === 'function') {
          this.audio.playJump(false);
        }
      } else if (ev.type === 'snailSlow') {
        this._addShake(ev.shake || 5);
        if (this.audio && typeof this.audio.playRockHit === 'function') {
          this.audio.playRockHit(false);
        }
      } else if (ev.type === 'crateSmash') {
        this.actionScore += Math.round((ev.score || 60) * mult);
        if (this.physics && typeof this.physics.applyImpulse === 'function') {
          this.physics.applyImpulse(p, ev.boostVx || 70, 0);
        }
        this._addShake(ev.shake || 4);
        if (this.audio && typeof this.audio.playRockHit === 'function') {
          this.audio.playRockHit(true);
        }
      } else if (ev.type === 'cabinSmash') {
        this.cabinsSmashed += 1;
        this.actionScore += Math.round((ev.score || 260) * mult);
        if (this.physics && typeof this.physics.applyImpulse === 'function') {
          this.physics.applyImpulse(p, ev.boostVx || 170, -110);
        }
        this._addShake(ev.shake || 10);
        this.intro.laughPoseTimer = 1.1;

        if (this.audio) {
          if (typeof this.audio.playCabinSmash === 'function') this.audio.playCabinSmash();
          if (typeof this.audio.playSpecialLaugh === 'function') this.audio.playSpecialLaugh(false);
        }
      } else if (ev.type === 'easterFrog') {
        this.actionScore += Math.round((ev.score || 200) * mult);
        if (this.physics && typeof this.physics.applyImpulse === 'function') {
          this.physics.applyImpulse(p, ev.boostVx || 130, 0);
        }
      } else if (ev.type === 'mount') {
        this.actionScore += Math.round((ev.score || 150) * mult);
        if (this.physics && typeof this.physics.applyImpulse === 'function') {
          this.physics.applyImpulse(p, ev.boostVx || 90, ev.mountType === 'archaeopteryx' ? -180 : 0);
        }
        if (this.audio && typeof this.audio.playMountPickup === 'function') {
          this.audio.playMountPickup(ev.mountType);
        }

        var isHeavyMount = (ev.mountType === 'yellow_atv' || ev.mountType === 'long_naiwa' || ev.currentMount === 'yellow_atv');
        var inDanger = mud && (mud.warningLevel === 'danger' || mud.warningLevel === 'warn' || (mud.gapPx || 999) < 560);
        if (isHeavyMount && inDanger) {
          this.intro.laughPoseTimer = 1.1;
          if (this.audio && typeof this.audio.playSpecialLaugh === 'function') {
            this.audio.playSpecialLaugh(false);
          }
        }
      } else if (ev.type === 'rockSmash' || ev.type === 'logSmash') {
        this.actionScore += Math.round((ev.score || 90) * mult);
        this._addShake(ev.shake || 7);
        if (this.audio && typeof this.audio.playRockHit === 'function') {
          this.audio.playRockHit(true);
        }
      } else if (ev.type === 'obstacleTumble') {
        this._addShake(ev.shake || 10);
        if (this.audio && typeof this.audio.playRockHit === 'function') {
          this.audio.playRockHit(false);
        }
      }
    }
  };

  // --------------------------------------------------------------------------
  // 7. 结算与排行榜提交（严格保持榜单契约不变）
  // --------------------------------------------------------------------------
  SlopeGameController.prototype._triggerGameOver = function () {
    if (this.phase === 'gameover') return;
    this.phase = 'gameover';
    this._releaseAllInputs();
    this._addShake(14);

    var p = this.player || {};
    var finalDist = Math.max(0, Math.floor(p.distanceM || 0));
    var finalScore = Math.max(0, Math.floor(this.score || 0));
    var finalMaxMult = Math.max(1, this.maxEffectiveMult || p.maxMultiplier || 1);
    var finalFlips = Math.max(0, Math.floor(p.totalFlips || 0));

    var biomeInfo = this.terrain && typeof this.terrain.getBiome === 'function'
      ? this.terrain.getBiome(finalDist)
      : null;
    var biomeName = (biomeInfo && biomeInfo.biome && biomeInfo.biome.name) || '晨光松林';

    if (this.audio) {
      if (typeof this.audio.setAtvEngine === 'function') this.audio.setAtvEngine(false, 0);
      if (typeof this.audio.setMudslideRumble === 'function') this.audio.setMudslideRumble(0);
      if (typeof this.audio.playSpecialLaugh === 'function') this.audio.playSpecialLaugh(true);
    }

    var isNewRecord = (finalScore > this.records.bestScore) || (finalDist > this.records.bestDistance);
    if (finalDist > this.records.bestDistance) this.records.bestDistance = finalDist;
    if (finalScore > this.records.bestScore) this.records.bestScore = finalScore;
    if (finalMaxMult > this.records.bestCombo) this.records.bestCombo = finalMaxMult;
    saveRecords(this.records);

    this.lastShareText = this.buildShareText();

    if (!this.runSubmitted && global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function') {
      this.runSubmitted = true;
      var badgeStr = finalDist + 'm · x' + finalMaxMult + ' · ' + biomeName;
      global.PlayroomStore.submitScore('naiwa-slope', finalScore, {
        gameTitle: GAME_TITLE,
        distance: finalDist,
        distanceM: finalDist,
        maxMultiplier: finalMaxMult,
        flips: finalFlips,
        cabins: this.cabinsSmashed,
        biome: biomeName,
        badge: badgeStr
      });
    }

    if (this.dom.overBadge) {
      this.dom.overBadge.textContent = biomeName;
    }
    if (this.dom.overTitle) {
      this.dom.overTitle.textContent = isNewRecord ? '🎉 刷新逃亡新纪录！' : '被泥石流埋进土里啦！';
    }
    if (this.dom.overSub) {
      this.dom.overSub.textContent = '后空翻叠倍率，一滑到底冲破林间木屋！';
    }
    if (this.dom.finalDistanceVal) this.dom.finalDistanceVal.textContent = finalDist + 'm';
    if (this.dom.finalScoreVal) this.dom.finalScoreVal.textContent = String(finalScore);
    if (this.dom.finalMaxMultVal) this.dom.finalMaxMultVal.textContent = 'x' + finalMaxMult;
    if (this.dom.finalFlipsVal) this.dom.finalFlipsVal.textContent = finalFlips + ' 次';
    if (this.dom.newRecordBadge) {
      if (isNewRecord && finalScore > 0) this.dom.newRecordBadge.classList.remove('hidden');
      else this.dom.newRecordBadge.classList.add('hidden');
    }

    this._syncHud();
    this._setModalVisibility({ start: false, hud: false, pause: false, over: true, recover: false });
  };

  // --------------------------------------------------------------------------
  // 8. 极简 HUD 同步（距离 + 分数 + 连击倍率 + 金币加速微条 + 爬起进度）
  // --------------------------------------------------------------------------
  SlopeGameController.prototype._syncHud = function () {
    var p = this.player;
    if (!p) return;

    var distM = Math.max(0, Math.floor(p.distanceM || 0));
    var mult = this.getEffectiveMultiplier();
    var isFlame = Boolean((p.flameTier || 0) >= 1 || p.flameActive);

    if (this.dom.hudDistance) this.dom.hudDistance.textContent = distM + 'm';
    if (this.dom.hudScore) this.dom.hudScore.textContent = String(Math.floor(this.score || 0));
    if (this.dom.hudMultiplier) this.dom.hudMultiplier.textContent = 'x' + mult;

    if (this.dom.hudComboWrap) {
      this.dom.hudComboWrap.setAttribute('data-tier', String(clamp(mult, 1, 8)));
      if (isFlame) this.dom.hudComboWrap.classList.add('is-flame');
      else this.dom.hudComboWrap.classList.remove('is-flame');
    }
    if (this.dom.hudFlameTag) {
      if (isFlame) this.dom.hudFlameTag.classList.remove('hidden');
      else this.dom.hudFlameTag.classList.add('hidden');
    }

    if (this.dom.hudBoostFill) {
      var boostPct = Math.round(this._getBoostMeterRatio() * 100);
      this.dom.hudBoostFill.style.width = boostPct + '%';
      if (isFlame) this.dom.hudBoostFill.classList.add('is-flame');
      else this.dom.hudBoostFill.classList.remove('is-flame');
    }

    if (this.dom.recoverPrompt) {
      if (this.phase === 'playing' && p.tumbled) {
        this.dom.recoverPrompt.classList.remove('hidden');
        if (this.dom.recoverBarFill) {
          this.dom.recoverBarFill.style.width = Math.round(clamp(p.tumbleProgress || 0, 0, 1) * 100) + '%';
        }
      } else {
        this.dom.recoverPrompt.classList.add('hidden');
      }
    }
  };

  // --------------------------------------------------------------------------
  // 9. 渲染管线（开局木屋演示 + 缩放自适应主舞台渲染）
  // --------------------------------------------------------------------------
  SlopeGameController.prototype._render = function () {
    var ctx = this.ctx;
    if (!ctx) return;

    var w = this.logicalW;
    var h = this.logicalH;
    var zoom = this.camera.zoom || 1.0;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    var p = this.player;
    var mud = this.mudslide;
    var distM = (p && typeof p.distanceM === 'number') ? p.distanceM : 0;

    if (this.phase === 'start' || this.phase === 'intro') {
      this._renderIntroAndStartScene(ctx, w, h);
      ctx.restore();
      return;
    }

    var visW = w / zoom;
    var visH = h / zoom;

    ctx.save();
    if (Math.abs(zoom - 1) > 0.002) {
      ctx.scale(zoom, zoom);
    }

    if (this.renderer && typeof this.renderer.render === 'function') {
      this.renderer.render(ctx, {
        width: visW,
        height: visH,
        zoom: zoom,
        time: this.time,
        phase: this.phase,
        player: p,
        terrain: this.terrain,
        entities: this.entities,
        cameraX: this.camera.x,
        cameraY: this.camera.y,
        shakeX: this.camera.shakeX,
        shakeY: this.camera.shakeY,
        distanceM: distM,
        mudslideX: mud ? mud.x : null,
        speed: p ? (p.speed || Math.abs(p.vx || 0)) : 355,
        flameActive: Boolean(p && ((p.flameTier || 0) >= 1 || p.flameActive))
      });
    }

    if (this.intro.cabinX > this.camera.x - 240) {
      ctx.save();
      ctx.translate(-(this.camera.x - this.camera.shakeX), -(this.camera.y - this.camera.shakeY));
      this._drawStartCabin(ctx, this.intro.cabinX, this.intro.cabinY, true);
      if (this.intro.bedboardTimer > 0 && p && !p.mount) {
        this._drawYellowBedboardUnderPlayer(ctx, p);
      }
      ctx.restore();
    } else if (this.intro.bedboardTimer > 0 && p && !p.mount) {
      ctx.save();
      ctx.translate(-(this.camera.x - this.camera.shakeX), -(this.camera.y - this.camera.shakeY));
      this._drawYellowBedboardUnderPlayer(ctx, p);
      ctx.restore();
    }

    ctx.restore();
    ctx.restore();
  };

  /**
   * 开局 #startModal 与 0.68s 冲出演出渲染：
   * 仅绘制真实松林环绕偏黄木屋 + 预生成的前方真实实体（含金币引导线），绝不出现开局消失的假障碍
   */
  SlopeGameController.prototype._renderIntroAndStartScene = function (ctx, w, h) {
    var camX = this.camera.x - this.camera.shakeX;
    var camY = this.camera.y - this.camera.shakeY;
    var tr = this.renderer && typeof this.renderer.getBiomeBlendState === 'function'
      ? this.renderer.getBiomeBlendState(0)
      : { index: 0, biome: { palette: {} }, nextBiome: null, blend: 0 };
    var pal = this.renderer && typeof this.renderer.buildBlendedPalette === 'function'
      ? this.renderer.buildBlendedPalette(tr)
      : {
        skyTop: '#6ec6e8', skyMid: '#b9e8dd', skyBottom: '#fff3cf',
        sunColor: '#fff6b3', sunGlow: '#ffe999', mistColor: '#e8f8ec',
        farMountain: '#6fa09c', midHill: '#4c8866', treeFar: '#2e6a4a', treeNear: '#215338',
        groundTop: '#78c264', groundEdge: '#5ca34d', groundSoil: '#6e4c30', groundDeep: '#4a311e',
        rockLight: '#9ca8a4', rockDark: '#5b6764', particleColor: '#d9f7b5'
      };

    if (this.renderer && typeof this.renderer.drawBackground === 'function') {
      this.renderer.drawBackground(ctx, w, h, camX, camY, this.time, tr, pal, this.phase === 'intro' ? 380 : 120, 0);
    }

    ctx.save();
    ctx.translate(-camX, -camY);

    if (this.renderer && typeof this.renderer.drawSlopeEdgeForest === 'function') {
      this.renderer.drawSlopeEdgeForest(ctx, this.terrain, pal, tr, camX - 140, camX + w + 180);
    }

    if (this.renderer && typeof this.renderer.drawTerrain === 'function') {
      this.renderer.drawTerrain(ctx, w, h, camX, camY, this.terrain, pal, tr, this.time);
    }

    // 仅保留真实松树环绕开局木屋
    this._drawStartSceneTrees(ctx);

    // 绘制已预生成的前方真实实体（金币引导线等）
    if (this.entities && this.renderer && typeof this.renderer.drawWorldEntities === 'function') {
      this.renderer.drawWorldEntities(ctx, this.entities, pal, this.time, camX - 140, camX + w + 200);
    }

    // 偏黄森林木屋
    this._drawStartCabin(ctx, this.intro.cabinX, this.intro.cabinY, this.intro.cabinSmashed);

    // 屋里睡觉奶蛙 或 连人带床板冲出的大笑奶蛙
    if (this.player) {
      if (this.player.sleeping) {
        this._drawSleepingNaiwaAtCabin(ctx, this.intro.cabinX + 8, this.intro.cabinY - 6);
      } else {
        this._drawYellowBedboardUnderPlayer(ctx, this.player);
        this._drawBurstingLaughNaiwa(ctx, this.player);
      }
    }

    if (this.entities && this.entities.particles && this.renderer && typeof this.renderer.drawParticles === 'function') {
      this.renderer.drawParticles(ctx, this.entities.particles, camX - 120, camX + w + 120);
    }

    if (this.mudslide && this.renderer && typeof this.renderer.drawMudslideWave === 'function') {
      this.renderer.drawMudslideWave(ctx, this.mudslide.x, this.terrain, camX, camY, w, h, this.time);
    }

    ctx.restore();

    if (this.renderer && typeof this.renderer.drawForegroundForest === 'function') {
      this.renderer.drawForegroundForest(ctx, w, h, camX, pal, tr, 0);
    }

    if (this.entities && this.entities.floatingTexts && this.renderer && typeof this.renderer.drawFloatingTexts === 'function') {
      this.renderer.drawFloatingTexts(ctx, this.entities.floatingTexts, camX, camY);
    }
  };

  // 仅保留环绕偏黄木屋的真实松树（无假石头/假树桩/假路牌）
  SlopeGameController.prototype._drawStartSceneTrees = function (ctx) {
    var ws = global.SlopeWorldSprites;
    if (!ws || typeof ws.drawForestTree !== 'function') return;
    var cabinX = this.intro.cabinX;

    var trees = [
      { x: cabinX - 148, scale: 1.08, style: 'pine' },
      { x: cabinX - 102, scale: 0.84, style: 'pine' },
      { x: cabinX + 118, scale: 0.96, style: 'pine' },
      { x: cabinX + 184, scale: 1.14, style: 'pine' },
      { x: cabinX + 356, scale: 1.02, style: 'pine' },
      { x: cabinX + 446, scale: 0.90, style: 'pine' }
    ];
    for (var i = 0; i < trees.length; i++) {
      var trItem = trees[i];
      var ty = (this.terrain && typeof this.terrain.getGroundY === 'function')
        ? this.terrain.getGroundY(trItem.x)
        : this.intro.cabinY;
      ws.drawForestTree(ctx, trItem.style, trItem.x, ty + 3, trItem.scale);
    }
  };

  SlopeGameController.prototype._drawStartCabin = function (ctx, x, y, broken) {
    var ws = global.SlopeWorldSprites;
    if (ws && typeof ws.drawYellowCabin === 'function') {
      ws.drawYellowCabin(ctx, x, y, 0, broken ? 1 : 0, { time: this.time, scale: 1.15 });
      return;
    }

    ctx.save();
    ctx.translate(x, y);
    if (broken) {
      ctx.fillStyle = '#c47b1e';
      drawRoundedRectPath(ctx, -78, -16, 156, 18, 6);
      ctx.fill();
      ctx.fillStyle = '#ffd43b';
      ctx.save();
      ctx.rotate(-0.26);
      drawRoundedRectPath(ctx, -64, -44, 58, 14, 4);
      ctx.fill();
      ctx.restore();
      ctx.restore();
      return;
    }

    var wg = ctx.createLinearGradient(0, -96, 0, 0);
    wg.addColorStop(0, '#ffe87c');
    wg.addColorStop(0.55, '#f4c542');
    wg.addColorStop(1, '#d6901c');
    ctx.fillStyle = wg;
    drawRoundedRectPath(ctx, -82, -92, 164, 92, 12);
    ctx.fill();

    ctx.fillStyle = '#b85c28';
    ctx.beginPath();
    ctx.moveTo(-98, -82);
    ctx.quadraticCurveTo(0, -158, 98, -82);
    ctx.lineTo(84, -74);
    ctx.quadraticCurveTo(0, -134, -84, -74);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fff3bf';
    drawRoundedRectPath(ctx, -46, -68, 96, 62, 12);
    ctx.fill();
    ctx.restore();
  };

  SlopeGameController.prototype._drawSleepingNaiwaAtCabin = function (ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);

    var bedG = ctx.createLinearGradient(0, -16, 0, 4);
    bedG.addColorStop(0, '#ffe885');
    bedG.addColorStop(1, '#d98a1c');
    ctx.fillStyle = bedG;
    drawRoundedRectPath(ctx, -38, -12, 76, 13, 5);
    ctx.fill();

    ctx.fillStyle = '#fff9e6';
    ctx.beginPath();
    ctx.ellipse(-20, -16, 15, 9, -0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    var cs = global.SlopeCharSprites;
    if (cs && typeof cs.drawPlayer === 'function') {
      cs.drawPlayer(ctx, x + 2, y - 10, 0, {
        pose: 'sleep',
        time: this.time,
        scale: 1.08
      });
    } else {
      ctx.save();
      ctx.translate(x + 2, y - 16);
      var breathe = 1 + Math.sin(this.time * 2.6) * 0.04;
      ctx.scale(breathe, 2 - breathe);
      var g = ctx.createRadialGradient(-4, -14, 3, 0, -8, 22);
      g.addColorStop(0, '#fff9c4');
      g.addColorStop(0.6, '#ffe055');
      g.addColorStop(1, '#e69f1e');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, -6, 22, 15, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#5c9ce6';
      ctx.beginPath();
      ctx.moveTo(-14, -14);
      ctx.quadraticCurveTo(-24, -30, -34, -20);
      ctx.quadraticCurveTo(-18, -10, -4, -18);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-34, -20, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var z = 0; z < 3; z++) {
      var zp = (this.time * 0.65 + z * 0.33) % 1;
      var zx = x + 18 + zp * 32 + Math.sin(zp * 6.28) * 6;
      var zy = y - 48 - zp * 44;
      ctx.globalAlpha = clamp(Math.sin(zp * Math.PI), 0, 1);
      ctx.font = '900 ' + Math.round(13 + zp * 10) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#5c3b12';
      ctx.strokeText('Z', zx, zy);
      ctx.fillStyle = '#fff9db';
      ctx.fillText('Z', zx, zy);
    }
    ctx.restore();
  };

  SlopeGameController.prototype._drawYellowBedboardUnderPlayer = function (ctx, player) {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle || 0);
    var g = ctx.createLinearGradient(-34, -8, 34, 4);
    g.addColorStop(0, '#fff099');
    g.addColorStop(0.55, '#ffd43b');
    g.addColorStop(1, '#d98a1c');
    ctx.fillStyle = g;
    drawRoundedRectPath(ctx, -34, -7, 68, 10, 4);
    ctx.fill();
    ctx.fillStyle = '#fff3bf';
    ctx.beginPath();
    ctx.moveTo(28, -7);
    ctx.quadraticCurveTo(39, -9, 41, -16);
    ctx.lineTo(34, 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  SlopeGameController.prototype._drawBurstingLaughNaiwa = function (ctx, player) {
    var cs = global.SlopeCharSprites;
    if (cs && typeof cs.drawPlayer === 'function') {
      cs.drawPlayer(ctx, player.x, player.y - 6, player.angle || 0, {
        pose: 'laugh',
        time: this.time,
        scale: 1.05
      });
      return;
    }
    if (this.renderer && typeof this.renderer.drawPlayerAndStack === 'function') {
      this.renderer.drawPlayerAndStack(ctx, player, this.terrain, this.time, { flameActive: false });
    }
  };

  // --------------------------------------------------------------------------
  // 10. 自动初始化与全局挂载 window.SlopeGame
  // --------------------------------------------------------------------------
  var instance = new SlopeGameController();

  global.SlopeGame = {
    GAME_ID: GAME_ID,
    GAME_TITLE: GAME_TITLE,
    STORAGE_KEY: STORAGE_KEY,
    Controller: SlopeGameController,
    instance: instance,
    startRun: function () { return instance.startRun(); },
    pauseGame: function () { return instance.pauseGame(); },
    resumeGame: function () { return instance.resumeGame(); },
    toggleMute: function () { return instance.toggleMute(); },
    openLeaderboard: function () { return instance.openLeaderboard(); },
    buildShareText: function () { return instance.buildShareText(); },
    copyShareReport: function () { return instance.copyShareReport(); },
    getState: function () {
      return {
        gameId: GAME_ID,
        gameTitle: GAME_TITLE,
        phase: instance.phase,
        score: instance.score,
        distanceM: instance.player ? Math.floor(instance.player.distanceM || 0) : 0,
        multiplier: instance.getEffectiveMultiplier(),
        logicalW: instance.logicalW,
        logicalH: instance.logicalH,
        records: loadRecords(),
        shareText: instance.lastShareText || instance.buildShareText()
      };
    }
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        instance.init();
      });
    } else {
      instance.init();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
