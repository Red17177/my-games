/* ============================================================================
 * 《奶蛙大滑坡》(Naiwa Slope) — 开局木屋演出、主循环与榜单集成 (js/game.js)
 * ----------------------------------------------------------------------------
 * - 纯原生 Canvas 2D / ES5+ 兼容 IIFE，严禁 ES Module，全程零阴影模糊
 * - 全局挂载: window.SlopeGame
 * - 核心职责：
 *   1. 经典木屋睡醒开局演出：
 *      - 待机态 (#startModal)：实时渲染偏黄森林木屋、周边茂密松林/灌木、
 *        岩石斜坡、戴睡帽抱枕呼呼大睡的奶蛙与飘浮 Zzz，远处泥石流预览
 *      - 开局演出 (intro)：泥石流轰然撞碎木屋后墙，大笑奶蛙连人带黄色床板冲出大门
 *        滑入森林斜坡，无缝切入操控
 *   2. 主循环与全端单键输入：
 *      - 鼠标左键 / 触屏单指 / Space / ↑ / W 统一单键操控，dt 严格钳制 <= 0.05s
 *      - 碰撞绊倒后同步泥石流扑近与剧烈震屏提示，保持紧张追逐感
 *   3. 局内弹窗、结算战报、分享文案统一使用《奶蛙大滑坡》；
 *      独立本地纪录 ('naiwa_slope_records_v1') + PlayroomStore.submitScore('naiwa-slope', ...)
 * ============================================================================ */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'naiwa_slope_records_v1';
  var GAME_ID = 'naiwa-slope';
  var GAME_TITLE = '奶蛙大滑坡';

  // --------------------------------------------------------------------------
  // 1. 局内 3 条趣味目标定义（每完成 1 条，本局永久分数倍率 +1x）
  // --------------------------------------------------------------------------
  function createMissions() {
    return [
      {
        id: 'first_backflip',
        label: '完成 1 次后空翻',
        shortLabel: '后空翻',
        done: false
      },
      {
        id: 'smash_cabin',
        label: '撞碎 1 座黄色木屋',
        shortLabel: '破木屋',
        done: false
      },
      {
        id: 'ride_atv',
        label: '搭上奶黄越野车',
        shortLabel: '越野车',
        done: false
      }
    ];
  }

  // --------------------------------------------------------------------------
  // 2. 工具函数 & 本地纪录存取（严格独立键，绝不回传旧榜）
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
  // 3. 主控制器构造 (SlopeGameController)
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

    // 玩法状态
    this.player = null;
    this.mudslide = null;
    this.records = loadRecords();
    this.missions = createMissions();
    this.missionBonusMult = 0;
    this.cabinsSmashed = 0;
    this.beansCollected = 0;
    this.score = 0;
    this.actionScore = 0;
    this.maxEffectiveMult = 1;
    this.runSubmitted = false;
    this.currentBiomeId = 'morning_pine';
    this.lastShareText = '';

    // 开局木屋演出状态
    this.intro = {
      timer: 0,
      duration: 1.05,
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

    // HUD Toast 计时
    this.toastTimer = 0;
    this.hudSyncAccum = 0;
  }

  // --------------------------------------------------------------------------
  // 4. DOM 绑定、游戏名同步与画布 DPR 自适应
  // --------------------------------------------------------------------------
  SlopeGameController.prototype.init = function () {
    if (typeof document === 'undefined') return this;

    this.canvas = document.getElementById('gameCanvas');
    if (!this.canvas) return this;
    this.ctx = this.canvas.getContext('2d');

    var cfg = getConfig();
    this.logicalW = (cfg.CANVAS && cfg.CANVAS.logicalWidth) || 960;
    this.logicalH = (cfg.CANVAS && cfg.CANVAS.logicalHeight) || 540;

    this.dom = {
      stageWrap: document.getElementById('stageWrap'),
      gameHud: document.getElementById('gameHud'),
      hudDistance: document.getElementById('hudDistance'),
      hudScore: document.getElementById('hudScore'),
      hudComboWrap: document.getElementById('hudComboWrap'),
      hudMultiplier: document.getElementById('hudMultiplier'),
      hudFlameTag: document.getElementById('hudFlameTag'),
      hudBiomeName: document.getElementById('hudBiomeName'),
      hudToast: document.getElementById('hudToast'),
      hudMountSlot: document.getElementById('hudMountSlot'),
      hudMountIcon: document.getElementById('hudMountIcon'),
      hudMountName: document.getElementById('hudMountName'),
      hudMountPassengers: document.getElementById('hudMountPassengers'),
      hudMountShield: document.getElementById('hudMountShield'),
      mudslideWarning: document.getElementById('mudslideWarning'),
      mudslideMeterFill: document.getElementById('mudslideMeterFill'),
      mudslideDistText: document.getElementById('mudslideDistText'),
      recoverPrompt: document.getElementById('recoverPrompt'),
      recoverBarFill: document.getElementById('recoverBarFill'),
      startModal: document.getElementById('startModal'),
      startGameTitle: document.getElementById('startGameTitle'),
      bestDistanceVal: document.getElementById('bestDistanceVal'),
      bestScoreVal: document.getElementById('bestScoreVal'),
      bestComboVal: document.getElementById('bestComboVal'),
      btnStartGame: document.getElementById('btnStartGame'),
      btnLeaderboard: document.getElementById('btnLeaderboard'),
      btnStartMute: document.getElementById('btnStartMute'),
      btnMute: document.getElementById('btnMute'),
      btnPause: document.getElementById('btnPause'),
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
      finalBiomeVal: document.getElementById('finalBiomeVal'),
      btnRestartGame: document.getElementById('btnRestartGame'),
      btnOverLeaderboard: document.getElementById('btnOverLeaderboard'),
      btnShareResult: document.getElementById('btnShareResult')
    };

    this._syncBranding();
    this._resizeCanvas();
    this._bindEvents();
    this._refreshMuteButtons();
    this._refreshStartRecords();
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
    if (this.dom.pauseTitle) {
      this.dom.pauseTitle.textContent = GAME_TITLE + ' · 林间歇口气';
    }
    if (this.dom.overBadge) {
      this.dom.overBadge.textContent = GAME_TITLE + ' · 逃亡战报';
    }
  };

  SlopeGameController.prototype._resizeCanvas = function () {
    if (!this.canvas) return;
    var cfg = getConfig();
    var maxDpr = isMobileDevice()
      ? ((cfg.CANVAS && cfg.CANVAS.maxDprMobile) || 1.5)
      : ((cfg.CANVAS && cfg.CANVAS.maxDprDesktop) || 2);
    var rawDpr = (typeof global.devicePixelRatio === 'number' && global.devicePixelRatio > 0)
      ? global.devicePixelRatio
      : 1;
    this.dpr = Math.min(rawDpr, maxDpr);

    this.canvas.width = Math.round(this.logicalW * this.dpr);
    this.canvas.height = Math.round(this.logicalH * this.dpr);
  };

  SlopeGameController.prototype._bindEvents = function () {
    var self = this;

    global.addEventListener('resize', function () {
      self._resizeCanvas();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        self._releaseAllInputs();
        if (self.phase === 'playing') {
          self.pauseGame();
        }
        if (self.audio && typeof self.audio.pauseAllLoops === 'function') {
          self.audio.pauseAllLoops();
        }
      } else {
        self.lastFrameTs = 0;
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
    if (this.dom.btnShareResult) {
      this.dom.btnShareResult.addEventListener('click', function () {
        self.copyShareReport();
      });
    }

    global.addEventListener('keydown', function (e) {
      var code = e.code || '';
      var key = e.key || '';

      if (code === 'KeyM' || key === 'm' || key === 'M') {
        self.toggleMute();
        return;
      }
      if (code === 'KeyP' || code === 'Escape') {
        if (self.phase === 'playing' || self.phase === 'paused') {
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
      if (!isActionKey) return;

      if (self.phase === 'start' && !document.getElementById('playroomLbModalOverlay')) {
        e.preventDefault();
        if (!e.repeat) self.startRun();
        return;
      }
      if (self.phase === 'gameover' && code === 'Space' && !document.getElementById('playroomLbModalOverlay')) {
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

    var target = this.canvas;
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
        e.preventDefault();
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
  // 5. 场景状态切换：开局待机 -> 木屋睡醒演出 -> 滑行主控 -> 暂停 -> 结算
  // --------------------------------------------------------------------------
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
      : { x: cabinX - 380, y: cabinY, speed: 0, gapPx: 380, gapMeters: 21, warningLevel: 'safe', dangerRatio: 0 };

    this.mudslide.x = cabinX - 320;
    this.mudslide.y = (this.terrain && typeof this.terrain.getGroundY === 'function')
      ? this.terrain.getGroundY(this.mudslide.x)
      : cabinY - 26;

    if (this.entities && typeof this.entities.reset === 'function') {
      this.entities.reset(cabinX + 260);
    }

    this.intro.timer = 0;
    this.intro.cabinX = cabinX;
    this.intro.cabinY = cabinY;
    this.intro.cabinSmashed = false;
    this.intro.bedboardTimer = 0;
    this.intro.laughPoseTimer = 0;

    // 镜头略向右偏移，让偏黄森林木屋、周边茂密树木与前方岩石斜坡同时收入开局画框
    this.camera.zoom = 1.0;
    this.camera.x = cabinX - this.logicalW * 0.40;
    this.camera.y = cabinY - this.logicalH * 0.60;
    this.camera.shakeAmp = 0;
    this.camera.shakeX = 0;
    this.camera.shakeY = 0;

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
        x: cabinX, y: cabinY, vx: 320, vy: 0, speed: 320, angle: 0,
        grounded: true, altitude: 0, distanceM: 0, multiplier: 1, maxMultiplier: 1,
        totalFlips: 0, flameTier: 0, flameTimer: 0, mount: null, passengers: [],
        tumbled: false, tumbleProgress: 0, dead: false, sleeping: false
      };

    this.player.x = cabinX + 4;
    this.player.y = cabinY;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.speed = 0;
    this.player.sleeping = true;
    this.player.dead = false;
    this.player.mount = null;
    this.player.passengers = [];

    this.mudslide = this.physics && typeof this.physics.createMudslideState === 'function'
      ? this.physics.createMudslideState(this.player, this.terrain)
      : { x: cabinX - 310, y: cabinY, speed: 290, gapPx: 310, gapMeters: 17, warningLevel: 'warn', dangerRatio: 0.4 };

    this.mudslide.x = cabinX - 300;
    this.mudslide.y = (this.terrain && typeof this.terrain.getGroundY === 'function')
      ? this.terrain.getGroundY(this.mudslide.x)
      : cabinY;

    if (this.entities && typeof this.entities.reset === 'function') {
      this.entities.reset(cabinX + 260);
    }

    this.missions = createMissions();
    this.missionBonusMult = 0;
    this.cabinsSmashed = 0;
    this.beansCollected = 0;
    this.score = 0;
    this.actionScore = 0;
    this.maxEffectiveMult = 1;
    this.runSubmitted = false;
    this.currentBiomeId = 'morning_pine';

    this.intro.timer = 0;
    this.intro.cabinX = cabinX;
    this.intro.cabinY = cabinY;
    this.intro.cabinSmashed = false;
    this.intro.bedboardTimer = 2.4;
    this.intro.laughPoseTimer = 0;

    this.camera.zoom = 1.0;
    this.camera.x = cabinX - this.logicalW * 0.42;
    this.camera.y = cabinY - this.logicalH * 0.60;
    this.camera.shakeAmp = 3.5;

    this.phase = 'intro';
    this._setModalVisibility({ start: false, hud: true, pause: false, over: false, recover: false });
    this._showToast('🌋 《' + GAME_TITLE + '》泥石流来啦！快逃！');
    this._syncHud(true);

    if (this.audio) {
      if (typeof this.audio.resumeAllLoops === 'function') this.audio.resumeAllLoops();
      if (typeof this.audio.setMudslideRumble === 'function') this.audio.setMudslideRumble(0.65);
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

    return '🐸 我在《' + GAME_TITLE + '》一路狂飙逃出 ' + distM + 'm，斩获 ' + finalScore +
      ' 分（最高倍率 x' + mult + ' · ' + flips + ' 次后空翻 · 抵达' + biomeName + '），你能逃得更远吗？';
  };

  SlopeGameController.prototype.copyShareReport = function () {
    var text = this.lastShareText || this.buildShareText();
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).catch(function () {});
    }
    this._showToast('📋 已复制《' + GAME_TITLE + '》战报！');
    return text;
  };

  SlopeGameController.prototype._refreshMuteButtons = function () {
    var muted = this.audio && typeof this.audio.isMuted === 'function' ? this.audio.isMuted() : false;
    var icon = muted ? '🔇' : '🔊';
    if (this.dom.btnMute) this.dom.btnMute.textContent = icon;
    if (this.dom.btnStartMute) this.dom.btnStartMute.textContent = icon;
  };

  SlopeGameController.prototype._refreshStartRecords = function () {
    if (this.dom.bestDistanceVal) this.dom.bestDistanceVal.textContent = this.records.bestDistance + 'm';
    if (this.dom.bestScoreVal) this.dom.bestScoreVal.textContent = String(this.records.bestScore);
    if (this.dom.bestComboVal) this.dom.bestComboVal.textContent = 'x' + this.records.bestCombo;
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

  SlopeGameController.prototype._showToast = function (text) {
    if (!this.dom.hudToast) return;
    this.dom.hudToast.textContent = String(text || '');
    this.dom.hudToast.classList.remove('hidden');
    this.toastTimer = 2.0;
  };

  SlopeGameController.prototype._addShake = function (amp) {
    this.camera.shakeAmp = Math.max(this.camera.shakeAmp, amp || 0);
  };

  // --------------------------------------------------------------------------
  // 6. 倍率与 3 条趣味目标系统
  // --------------------------------------------------------------------------
  SlopeGameController.prototype.getEffectiveMultiplier = function () {
    var baseMult = (this.player && typeof this.player.multiplier === 'number') ? this.player.multiplier : 1;
    var total = baseMult + this.missionBonusMult;
    if (total > this.maxEffectiveMult) {
      this.maxEffectiveMult = total;
    }
    return total;
  };

  SlopeGameController.prototype._completeMission = function (missionId) {
    for (var i = 0; i < this.missions.length; i++) {
      var m = this.missions[i];
      if (m.id === missionId && !m.done) {
        m.done = true;
        this.missionBonusMult += 1;
        this.actionScore += 250 * this.getEffectiveMultiplier();
        this._showToast('🎯 目标达成「' + m.label + '」永久倍率 +1x！');
        if (this.entities && typeof this.entities.addFloatingText === 'function' && this.player) {
          this.entities.addFloatingText('🎯 目标达成! 永久 +1x', this.player.x, this.player.y - 84, {
            color: '#a9e34b',
            strokeColor: '#1b4332',
            scale: 1.24,
            isTrick: true
          });
          this.entities.particles.emitCoinSparkle(this.player.x, this.player.y - 24, 18, true);
        }
        if (this.audio && typeof this.audio.playBackflipBoost === 'function') {
          this.audio.playBackflipBoost(2);
        }
        return true;
      }
    }
    return false;
  };

  // --------------------------------------------------------------------------
  // 7. 主循环 (requestAnimationFrame + dt <= 0.05s)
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

  SlopeGameController.prototype._update = function (dt) {
    if (this.phase === 'paused') return;

    this.time += dt;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0 && this.dom.hudToast) {
        this.dom.hudToast.classList.add('hidden');
      }
    }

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
    this.mudslide.x = cabinX - 315 + Math.sin(this.time * 1.9) * 18;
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

  SlopeGameController.prototype._updateIntroCutscene = function (dt) {
    this.intro.timer += dt;
    var t = this.intro.timer;
    var cabinX = this.intro.cabinX;
    var cabinY = this.intro.cabinY;

    if (t < 0.36) {
      var p1 = t / 0.36;
      this.mudslide.x = lerp(cabinX - 300, cabinX - 72, p1 * p1);
      if (this.terrain && typeof this.terrain.getGroundY === 'function') {
        this.mudslide.y = this.terrain.getGroundY(this.mudslide.x);
      }
      this._addShake(2.5 + p1 * 5.5);
      if (this.entities && this.entities.particles && Math.random() < dt * 28) {
        this.entities.particles.emitMudSplash(this.mudslide.x + 20, this.mudslide.y - 26, 2, 110);
      }
    } else {
      if (!this.intro.cabinSmashed) {
        this.intro.cabinSmashed = true;
        this.player.sleeping = false;
        this.intro.laughPoseTimer = 1.45;
        this.player.vx = 430;
        this.player.vy = -210;
        this.player.speed = 430;
        this.player.grounded = false;
        this._addShake(14);

        if (this.entities) {
          this.entities.particles.emitWoodShatter(cabinX, cabinY - 52, 34, true);
          this.entities.particles.emitMudSplash(cabinX - 60, cabinY - 24, 16, 160);
          this.entities.addFloatingText('木屋被冲垮啦! 哈哈冲呀!', cabinX + 45, cabinY - 96, {
            color: '#ffe066',
            strokeColor: '#5c2d00',
            scale: 1.25,
            isTrick: true
          });
        }
        if (this.audio && typeof this.audio.playCabinSmash === 'function') {
          this.audio.playCabinSmash();
        }
      }

      this.mudslide.x += 175 * dt;
      if (this.terrain && typeof this.terrain.getGroundY === 'function') {
        this.mudslide.y = this.terrain.getGroundY(this.mudslide.x);
      }

      this.player.x += this.player.vx * dt;
      this.player.vy += 980 * dt;
      this.player.y += this.player.vy * dt;

      var gSample = this.terrain && typeof this.terrain.sample === 'function'
        ? this.terrain.sample(this.player.x)
        : { y: cabinY, angle: 0.14 };
      if (this.player.y >= gSample.y) {
        this.player.y = gSample.y;
        this.player.vy = Math.tan(gSample.angle) * this.player.vx;
        this.player.grounded = true;
        this.player.angle = lerp(this.player.angle, gSample.angle, Math.min(1, dt * 14));
      } else {
        this.player.angle = lerp(this.player.angle, -0.18, Math.min(1, dt * 8));
      }

      if (this.entities && this.entities.particles && Math.random() < dt * 24) {
        this.entities.particles.emitWoodShatter(this.player.x - 24, this.player.y - 12, 1, false);
      }
    }

    var targetCamX = this.player.x - this.logicalW * 0.28;
    var targetCamY = this.player.y - this.logicalH * 0.60;
    this.camera.x = lerp(this.camera.x, targetCamX, Math.min(1, dt * 6.5));
    this.camera.y = lerp(this.camera.y, targetCamY, Math.min(1, dt * 6.5));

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
      var mCfg = getConfig().MUDSLIDE || {};
      var initGap = Math.abs(typeof mCfg.startOffsetPx === 'number' ? mCfg.startOffsetPx : -460);
      this.mudslide.x = this.player.x - initGap;
      if (this.terrain && typeof this.terrain.getGroundY === 'function') {
        this.mudslide.y = this.terrain.getGroundY(this.mudslide.x);
      }
      this.mudslide.speed = mCfg.baseSpeed || 319.5;
      this.mudslide.targetSpeed = this.mudslide.speed;
      this.mudslide.gapPx = initGap;
      this.mudslide.gapMeters = initGap / getPixelsPerMeter();
      this.mudslide.warningLevel = 'safe';
      this.mudslide.dangerRatio = 0;
      this.input.justPressed = false;
      this.input.tapCount = 0;
    }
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

    var viewZoom = this.camera.zoom;
    if (this.terrain && typeof this.terrain.getCameraZoom === 'function') {
      viewZoom = this.terrain.getCameraZoom(p.speed || Math.abs(p.vx || 0), p.altitude || 0, this.camera.zoom, dt);
    }
    this.camera.zoom = viewZoom;
    var visW = this.logicalW / viewZoom;
    var visH = this.logicalH / viewZoom;

    var leadX = visW * 0.27;
    var targetCamX = p.x - leadX;
    var targetCamY = p.y - visH * 0.60 - clamp((p.altitude || 0) * 0.22, 0, 70);
    this.camera.x = lerp(this.camera.x, targetCamX, Math.min(1, dt * 12));
    this.camera.y = lerp(this.camera.y, targetCamY, Math.min(1, dt * 8.5));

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
      this._showToast((biomeInfo.biome.icon || '🌲') + ' 进入 ' + biomeInfo.biome.name + '！');
    }

    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= 0.06) {
      this.hudSyncAccum = 0;
      this._syncHud(false);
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
  // 8. 物理事件 & 实体事件处理
  // --------------------------------------------------------------------------
  SlopeGameController.prototype._handlePhysicsEvents = function (events) {
    if (!Array.isArray(events) || events.length === 0) return;
    var cfgCombo = getConfig().COMBO || {};
    var flipBase = cfgCombo.scoreBackflipBase || 200;

    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (!ev || !ev.type) continue;

      if (ev.type === 'jump') {
        if (this.audio && typeof this.audio.playJump === 'function') {
          this.audio.playJump(ev.mountKey === 'archaeopteryx');
        }
        if (this.entities && this.entities.particles) {
          this.entities.particles.emitGrassSpray(ev.x, ev.y, 7, 0);
        }
      } else if (ev.type === 'backflip_complete' || ev.type === 'flip_midair') {
        var midFlips = ev.flips || ev.airFlips || 1;
        if (this.entities) {
          this.entities.addFloatingText(midFlips + ' 圈后空翻!', ev.x, ev.y - 52, {
            color: '#fff3bf',
            strokeColor: '#7a3e00',
            scale: 1.08 + Math.min(0.3, midFlips * 0.08),
            isTrick: true
          });
        }
      } else if (ev.type === 'perfect_landing') {
        var mult = this.getEffectiveMultiplier();
        var gain = Math.round(flipBase * (ev.flips || 1) * mult);
        this.actionScore += gain;
        this._addShake(ev.flips >= 2 ? 7 : 4);

        this._completeMission('first_backflip');

        var label = (ev.flips >= 2 ? (ev.flips + '连后空翻! ') : '后空翻稳落! ') + (ev.flameName || ('+' + gain));
        this._showToast('🌀 ' + label);
        if (this.entities) {
          this.entities.addFloatingText(label, ev.x, ev.y - 60, {
            color: ev.flameTier >= 3 ? '#ff922b' : '#ffe066',
            strokeColor: '#4a1800',
            scale: 1.22,
            isTrick: true
          });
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
        this._showToast('🔥 火焰狂飙！无敌撞碎巨石！');
        this._addShake(8);
        if (this.audio && typeof this.audio.playFlameRush === 'function') {
          this.audio.playFlameRush();
        }
      } else if (ev.type === 'tumble') {
        this._addShake(9);
        this._showToast('💥 摔倒啦！狂点爬起来！');
        if (this.audio && typeof this.audio.playRockHit === 'function') {
          this.audio.playRockHit(false);
        }
      } else if (ev.type === 'recover_tap') {
        if (this.audio && typeof this.audio.playRecoverTap === 'function') {
          this.audio.playRecoverTap(ev.progress || 0);
        }
      } else if (ev.type === 'recover_complete' || ev.type === 'recovered') {
        this._showToast('⚡ 翻身爬起！继续狂奔！');
        if (this.entities && this.player) {
          this.entities.addFloatingText('起身冲刺!', this.player.x, this.player.y - 46, {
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

      if (ev.type === 'bean') {
        this.beansCollected += 1;
        this.actionScore += Math.round((ev.score || 25) * mult);
        if (this.audio && typeof this.audio.playBean === 'function') {
          this.audio.playBean();
        }
      } else if (ev.type === 'beanArcComplete') {
        this.actionScore += Math.round((ev.score || 140) * mult);
        if (this.physics && typeof this.physics.applyImpulse === 'function') {
          this.physics.applyImpulse(p, ev.boostVx || 165, 0);
        }
        if (this.physics && typeof this.physics.applyFlameBoost === 'function' && (p.flameTier || 0) < 1) {
          this.physics.applyFlameBoost(p, 1);
        }
        this._showToast('✨ 整串奶豆全吃！额外小加速！');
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
        this._showToast('🐌 粘上慢爬奶蜗牛！注意减速！');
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

        this._completeMission('smash_cabin');
        this._showToast('🏠 冲破黄色木屋！');

        if (this.audio) {
          if (typeof this.audio.playCabinSmash === 'function') this.audio.playCabinSmash();
          if (typeof this.audio.playSpecialLaugh === 'function') this.audio.playSpecialLaugh(false);
        }
      } else if (ev.type === 'easterFrog') {
        this.actionScore += Math.round((ev.score || 200) * mult);
        if (this.physics && typeof this.physics.applyImpulse === 'function') {
          this.physics.applyImpulse(p, ev.boostVx || 130, 0);
        }
        this._showToast('👑 发现彩蛋奶蛙！额外加分！');
      } else if (ev.type === 'mount') {
        this.actionScore += Math.round((ev.score || 150) * mult);
        if (this.physics && typeof this.physics.applyImpulse === 'function') {
          this.physics.applyImpulse(p, ev.boostVx || 90, ev.mountType === 'archaeopteryx' ? -180 : 0);
        }

        if (ev.currentMount === 'yellow_atv' || ev.mountType === 'yellow_atv') {
          this._completeMission('ride_atv');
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
      } else if (ev.type === 'mountAbsorb') {
        this._addShake(ev.shake || 9);
        if (this.physics && typeof this.physics.applyImpulse === 'function') {
          this.physics.applyImpulse(p, 25, ev.bounceVy || -240);
        }
        if (this.audio && typeof this.audio.playRockHit === 'function') {
          this.audio.playRockHit(false);
        }
      } else if (ev.type === 'obstacleTumble') {
        this._addShake(ev.shake || 10);
        this._showToast('💥 绊倒啦！快连点爬起来！');
        if (this.audio && typeof this.audio.playRockHit === 'function') {
          this.audio.playRockHit(false);
        }
      }
    }
  };

  // --------------------------------------------------------------------------
  // 9. 结算与排行榜提交（统一使用《奶蛙大滑坡》战报与独立榜）
  // --------------------------------------------------------------------------
  SlopeGameController.prototype._triggerGameOver = function () {
    if (this.phase === 'gameover') return;
    this.phase = 'gameover';
    this._releaseAllInputs();
    this._addShake(15);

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
    this._refreshStartRecords();

    this.lastShareText = this.buildShareText();

    if (!this.runSubmitted && global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function') {
      this.runSubmitted = true;
      var completedGoals = 0;
      for (var i = 0; i < this.missions.length; i++) {
        if (this.missions[i].done) completedGoals++;
      }
      var badgeStr = finalDist + 'm · x' + finalMaxMult + ' · ' + biomeName;
      global.PlayroomStore.submitScore(GAME_ID, finalScore, {
        gameTitle: GAME_TITLE,
        distance: finalDist,
        distanceM: finalDist,
        maxMultiplier: finalMaxMult,
        flips: finalFlips,
        cabins: this.cabinsSmashed,
        goals: completedGoals,
        biome: biomeName,
        badge: badgeStr
      });
    }

    if (this.dom.overTitle) {
      this.dom.overTitle.textContent = isNewRecord
        ? ('🎉 《' + GAME_TITLE + '》刷新逃亡新纪录！')
        : ('《' + GAME_TITLE + '》被泥石流埋进土里啦！');
    }
    if (this.dom.overSub) {
      this.dom.overSub.textContent = '《' + GAME_TITLE + '》本局逃出 ' + finalDist + 'm · 后空翻火焰加速度过林间巨石与断崖！';
    }
    if (this.dom.finalDistanceVal) this.dom.finalDistanceVal.textContent = finalDist + 'm';
    if (this.dom.finalScoreVal) this.dom.finalScoreVal.textContent = String(finalScore);
    if (this.dom.finalMaxMultVal) this.dom.finalMaxMultVal.textContent = 'x' + finalMaxMult;
    if (this.dom.finalFlipsVal) this.dom.finalFlipsVal.textContent = finalFlips + ' 次';
    if (this.dom.finalBiomeVal) this.dom.finalBiomeVal.textContent = biomeName;
    if (this.dom.newRecordBadge) {
      if (isNewRecord && finalScore > 0) this.dom.newRecordBadge.classList.remove('hidden');
      else this.dom.newRecordBadge.classList.add('hidden');
    }

    this._syncHud(true);
    this._setModalVisibility({ start: false, hud: false, pause: false, over: true, recover: false });
  };

  // --------------------------------------------------------------------------
  // 10. HUD 同步
  // --------------------------------------------------------------------------
  SlopeGameController.prototype._syncHud = function () {
    var p = this.player;
    var mud = this.mudslide;
    if (!p) return;

    var distM = Math.max(0, Math.floor(p.distanceM || 0));
    var mult = this.getEffectiveMultiplier();

    if (this.dom.hudDistance) this.dom.hudDistance.textContent = distM + 'm';
    if (this.dom.hudScore) this.dom.hudScore.textContent = String(Math.floor(this.score || 0));
    if (this.dom.hudMultiplier) this.dom.hudMultiplier.textContent = 'x' + mult;

    if (this.dom.hudComboWrap) {
      this.dom.hudComboWrap.setAttribute('data-tier', String(clamp(mult, 1, 8)));
    }
    if (this.dom.hudFlameTag) {
      if ((p.flameTier || 0) >= 1 || p.flameActive) this.dom.hudFlameTag.classList.remove('hidden');
      else this.dom.hudFlameTag.classList.add('hidden');
    }

    var biomeInfo = this.terrain && typeof this.terrain.getBiome === 'function'
      ? this.terrain.getBiome(distM)
      : null;
    if (this.dom.hudBiomeName && biomeInfo && biomeInfo.biome) {
      this.dom.hudBiomeName.textContent = (biomeInfo.biome.icon || '🌲') + ' ' + biomeInfo.biome.name;
    }

    var cfg = getConfig();
    var mountSpec = (p.mount && cfg.MOUNTS && cfg.MOUNTS[p.mount]) || (cfg.BASE_RIDER || { name: '徒步滑雪', icon: '🏂', maxPassengers: 0 });
    var passengers = Array.isArray(p.passengers) ? p.passengers : [];
    var maxPass = (global.SlopeEntities && global.SlopeEntities.MOUNT_DEFS && p.mount && global.SlopeEntities.MOUNT_DEFS[p.mount])
      ? global.SlopeEntities.MOUNT_DEFS[p.mount].maxPassengers
      : (mountSpec.maxPassengers || 0);
    var shields = (p.mount ? 1 : 0) + passengers.length;

    if (this.dom.hudMountSlot) this.dom.hudMountSlot.setAttribute('data-mount', p.mount || 'none');
    if (this.dom.hudMountIcon) this.dom.hudMountIcon.textContent = mountSpec.icon || '🏂';
    if (this.dom.hudMountName) this.dom.hudMountName.textContent = mountSpec.name || '徒步滑雪';

    if (this.dom.hudMountPassengers) {
      if (maxPass > 0) {
        this.dom.hudMountPassengers.textContent = passengers.length + '/' + maxPass;
        this.dom.hudMountPassengers.classList.remove('hidden');
      } else {
        this.dom.hudMountPassengers.classList.add('hidden');
      }
    }

    if (this.dom.hudMountShield) {
      if (shields > 0) {
        var dots = '';
        for (var s = 0; s < shields; s++) dots += '🛡️';
        this.dom.hudMountShield.textContent = dots;
      } else {
        this.dom.hudMountShield.textContent = '无护盾';
      }
    }

    if (mud && this.dom.mudslideWarning) {
      var level = mud.warningLevel || 'safe';
      this.dom.mudslideWarning.setAttribute('data-level', level);
      var fillPct = Math.round(clamp(0.10 + (mud.dangerRatio || 0) * 0.90, 0.10, 1) * 100);
      if (this.dom.mudslideMeterFill) this.dom.mudslideMeterFill.style.height = fillPct + '%';
      if (this.dom.mudslideDistText) this.dom.mudslideDistText.textContent = Math.max(0, Math.round(mud.gapMeters || 0)) + 'm';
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
  // 11. 渲染管线（开局木屋/茂密森林/岩石斜坡演示 + 正式滑行渲染）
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
        speed: p ? (p.speed || Math.abs(p.vx || 0)) : 320,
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

    if (this.phase === 'playing') {
      this._drawMissionStrip(ctx, w, h);
    }

    ctx.restore();
  };

  /**
   * 开局 #startModal 与冲出演出渲染：
   * 完整展示偏黄森林木屋、周边茂密树木与岩石斜坡、木屋里睡觉的奶蛙以及左侧泥石流预览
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

    // 1) 多层森林视差背景
    if (this.renderer && typeof this.renderer.drawBackground === 'function') {
      this.renderer.drawBackground(ctx, w, h, camX, camY, this.time, tr, pal, this.phase === 'intro' ? 380 : 120, 0);
    }

    // 2) 世界空间：茂密坡缘松林 -> 分层地表 -> 木屋周边岩石斜坡装饰 -> 偏黄森林木屋 -> 睡觉/冲出奶蛙 -> 泥石流预览
    ctx.save();
    ctx.translate(-camX, -camY);

    if (this.renderer && typeof this.renderer.drawSlopeEdgeForest === 'function') {
      this.renderer.drawSlopeEdgeForest(ctx, this.terrain, pal, tr, camX - 140, camX + w + 180);
    }

    if (this.renderer && typeof this.renderer.drawTerrain === 'function') {
      this.renderer.drawTerrain(ctx, w, h, camX, camY, this.terrain, pal, tr, this.time);
    }

    // 开局木屋周边茂密林木与前方岩石斜坡地标预览
    this._drawStartSceneProps(ctx, pal);

    // 偏黄森林木屋
    this._drawStartCabin(ctx, this.intro.cabinX, this.intro.cabinY, this.intro.cabinSmashed);

    // 屋里戴睡帽抱枕呼呼大睡的奶蛙 或 连人带黄色床板大笑冲出的奶蛙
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

    // 3) 前景低矮灌木视差
    if (this.renderer && typeof this.renderer.drawForegroundForest === 'function') {
      this.renderer.drawForegroundForest(ctx, w, h, camX, pal, tr, 0);
    }

    if (this.entities && this.entities.floatingTexts && this.renderer && typeof this.renderer.drawFloatingTexts === 'function') {
      this.renderer.drawFloatingTexts(ctx, this.entities.floatingTexts, camX, camY);
    }
  };

  SlopeGameController.prototype._drawStartSceneProps = function (ctx, pal) {
    var ws = global.SlopeWorldSprites;
    var cabinX = this.intro.cabinX;

    // 木屋左右两侧茂密松树环抱
    var trees = [
      { x: cabinX - 145, scale: 1.08, style: 'pine' },
      { x: cabinX - 102, scale: 0.82, style: 'pine' },
      { x: cabinX + 115, scale: 0.96, style: 'pine' },
      { x: cabinX + 178, scale: 1.16, style: 'pine' },
      { x: cabinX + 355, scale: 1.04, style: 'pine' },
      { x: cabinX + 440, scale: 0.88, style: 'ancient' }
    ];
    for (var i = 0; i < trees.length; i++) {
      var trItem = trees[i];
      var ty = (this.terrain && typeof this.terrain.getGroundY === 'function')
        ? this.terrain.getGroundY(trItem.x)
        : this.intro.cabinY;
      if (ws && typeof ws.drawForestTree === 'function') {
        ws.drawForestTree(ctx, trItem.style, trItem.x, ty + 3, trItem.scale);
      }
    }

    // 前方下坡起点处放置青灰苔藓巨石、树桩与偏黄木质警示牌，直观预览森林岩石斜坡氛围
    var slopeFeatures = [
      { type: 'yellow_sign', x: cabinX + 148, scale: 0.96 },
      { type: 'rock',        x: cabinX + 236, scale: 1.08 },
      { type: 'stump',       x: cabinX + 318, scale: 0.96 },
      { type: 'rock',        x: cabinX + 412, scale: 1.18 }
    ];
    for (var j = 0; j < slopeFeatures.length; j++) {
      var sf = slopeFeatures[j];
      var sSample = (this.terrain && typeof this.terrain.sample === 'function')
        ? this.terrain.sample(sf.x)
        : { y: this.intro.cabinY + 24, angle: 0.16 };
      if (ws && typeof ws.drawProp === 'function') {
        ws.drawProp(ctx, sf.type, sf.x, sSample.y, sf.type === 'yellow_sign' ? sSample.angle * 0.45 : sSample.angle, {
          scale: sf.scale,
          variant: j % 2
        });
      } else {
        ctx.save();
        ctx.translate(sf.x, sSample.y);
        ctx.rotate(sSample.angle || 0);
        ctx.fillStyle = (pal && pal.rockLight) || '#8e9ba0';
        ctx.beginPath();
        ctx.arc(0, -14, 18 * sf.scale, Math.PI, 0);
        ctx.fill();
        ctx.restore();
      }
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

  SlopeGameController.prototype._drawMissionStrip = function (ctx, w, h) {
    var startX = 18;
    var startY = h - 34;
    ctx.save();
    ctx.font = 'bold 12px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    var cursorX = startX;
    for (var i = 0; i < this.missions.length; i++) {
      var m = this.missions[i];
      var text = (m.done ? '✅ ' : '🎯 ') + m.shortLabel + (m.done ? ' +1x' : '');
      var pillW = m.done ? 92 : 76;

      ctx.fillStyle = m.done ? 'rgba(42, 128, 72, 0.76)' : 'rgba(24, 34, 28, 0.56)';
      drawRoundedRectPath(ctx, cursorX, startY - 12, pillW, 24, 12);
      ctx.fill();

      ctx.strokeStyle = m.done ? 'rgba(169, 227, 75, 0.85)' : 'rgba(255, 232, 133, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = m.done ? '#e9fac8' : '#fff3bf';
      ctx.fillText(text, cursorX + 9, startY);

      cursorX += pillW + 8;
    }
    ctx.restore();
  };

  // --------------------------------------------------------------------------
  // 12. 自动初始化与全局挂载 window.SlopeGame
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
        missions: instance.missions.slice(),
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
