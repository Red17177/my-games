/* ============================================================================
 * 《奶蛙大滑坡》(Naiwa Slope v3) — 固定步长主循环、全端单键输入与榜单接线 (js/game.js)
 * ----------------------------------------------------------------------------
 * - 纯原生 ES5+ IIFE，严禁 ES Module，高频绘制零 ctx.shadowBlur
 * - 全局挂载: window.NSGame（同时兼容别名 window.SlopeGame）
 * - 模块接线:
 *     NSConfig / NSTerrain / NSPhysics / NSEntities / NSAudio / NSRenderer
 * - 核心职责:
 *     1. 全端统一单键输入（PC Space/↑/W/左键 + 移动端全屏 Pointer，顶栏/弹窗自动放行）
 *     2. 固定步长物理累加器（FIXED_DT = 1/120），防高刷屏/卡顿帧物理漂移与丢点按
 *     3. 开局木屋实时预览 -> 一击破屋冲出 -> 泥石流追击结算 -> 零延迟重开 (R/按钮)
 *     4. 100% 兼容本地纪录 ('naiwa_slope_records_v1') 与 PlayroomStore.submitScore('naiwa-slope', ...)
 * ============================================================================ */
(function (global) {
  'use strict';

  var GAME_ID = 'naiwa-slope';
  var GAME_TITLE = '奶蛙大滑坡';
  var STORAGE_KEY = 'naiwa_slope_records_v1';
  var FIXED_DT = 1 / 120;
  var MAX_ACCUM_STEPS = 8;
  var MAX_PARTICLES = 140;
  var MAX_FLOATING_TEXTS = 18;
  var START_CABIN_X = 120;

  var MOUNT_LABELS = {
    fish: '奶鱼',
    longfrog: '长条奶蛙',
    bird: '始祖鸟',
    jeep: '奶黄越野车'
  };

  // --------------------------------------------------------------------------
  // 1. 基础工具与本地纪录存取（严格沿用原有格式）
  // --------------------------------------------------------------------------
  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function isMobileDevice() {
    if (typeof navigator === 'undefined') return false;
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  }

  function getCfg() {
    return global.NSConfig || {};
  }

  function getStorageKey() {
    var cfg = getCfg();
    return (cfg.STORAGE && cfg.STORAGE.recordsKey) || STORAGE_KEY;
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
      // 忽略隐私/受限存储环境
    }
  }

  function isLeaderboardOpen() {
    if (typeof document === 'undefined') return false;
    return Boolean(document.getElementById('playroomLbModalOverlay'));
  }

  function resolveElementTarget(target) {
    if (!target) return null;
    return target.nodeType === 1 ? target : (target.parentElement || null);
  }

  function isEditableTarget(target) {
    var el = resolveElementTarget(target);
    if (!el || typeof el.closest !== 'function') return false;
    return Boolean(el.closest('input, textarea, select, [contenteditable="true"]'));
  }

  function isInteractiveUiTarget(target) {
    var el = resolveElementTarget(target);
    if (!el || typeof el.closest !== 'function') return false;
    return Boolean(el.closest(
      'button, a, input, select, textarea, [contenteditable="true"], .hud-actions, .start-corner-bar, .start-btn-row, .modal-card, #playroomLbModalOverlay'
    ));
  }

  function isModalOrUiTouchTarget(target) {
    if (isLeaderboardOpen()) return true;
    var el = resolveElementTarget(target);
    if (!el || typeof el.closest !== 'function') return false;
    if (isInteractiveUiTarget(el)) return true;
    return Boolean(el.closest('.modal-backdrop, .modal-card, #pauseModal, #gameOverModal, #playroomLbModalOverlay'));
  }

  // --------------------------------------------------------------------------
  // 2. 主控制器 NSGameController
  // --------------------------------------------------------------------------
  function NSGameController() {
    this.canvas = null;
    this.ctx = null;
    this.dom = {};

    this.logicalW = 960;
    this.logicalH = 540;
    this.dpr = 1;

    // 阶段: 'start' | 'playing' | 'paused' | 'gameover'
    this.phase = 'start';
    this.time = 0;
    this.lastFrameTs = 0;
    this.accumulator = 0;
    this.rafId = 0;
    this.runningLoop = false;
    this.gameoverLockTimer = 0;

    // 核心子系统引用
    this.terrain = null;
    this.physics = null;
    this.entities = null;
    this.audio = null;
    this.renderer = null;

    // 运行状态
    this.state = null;
    this.records = loadRecords();
    this.cabinsSmashed = 0;
    this.coinsCollected = 0;
    this.coinBoostCharge = 0;
    this.runSubmitted = false;
    this.hudSyncAccum = 0;
    this.trailAccum = 0;

    // 视觉特效池（粒子 / 飘字 / 弹飞坐骑）
    this.particles = [];
    this.floatingTexts = [];
    this.ejectedMounts = [];

    // 复用的每帧渲染实体分桶，避免高频分配
    this.renderBuckets = {
      props: [],
      cabins: [],
      coins: [],
      mounts: [],
      ejectedMounts: this.ejectedMounts,
      particles: this.particles,
      floatingTexts: this.floatingTexts
    };

    // 全端统一单键输入状态
    this.input = {
      held: false,
      keyHeld: false,
      pointerHeld: false,
      activePointerId: null,
      pendingTaps: 0
    };

    this._hudCache = {
      dist: -1,
      score: -1,
      combo: -1,
      flame: null,
      boostPct: -1,
      tumbled: null,
      recoverPct: -1
    };
  }

  // --------------------------------------------------------------------------
  // 3. 模块解析、DOM 绑定与响应式画布
  // --------------------------------------------------------------------------
  NSGameController.prototype._resolveModules = function () {
    this.terrain = global.NSTerrain || null;
    this.physics = global.NSPhysics || null;
    this.entities = global.NSEntities || null;
    this.audio = global.NSAudio || null;
    if (!this.renderer && global.NSRenderer) {
      this.renderer = typeof global.NSRenderer.createRenderer === 'function'
        ? global.NSRenderer.createRenderer()
        : global.NSRenderer;
    }
  };

  NSGameController.prototype.init = function () {
    this._resolveModules();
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
      newRecordBadge: document.getElementById('newRecordBadge'),
      overTitle: document.getElementById('overTitle'),
      overSub: document.getElementById('overSub'),
      finalDistanceVal: document.getElementById('finalDistanceVal'),
      finalScoreVal: document.getElementById('finalScoreVal'),
      finalMaxMultVal: document.getElementById('finalMaxMultVal'),
      finalFlipsVal: document.getElementById('finalFlipsVal'),
      finalBestVal: document.getElementById('finalBestVal'),
      btnRestartGame: document.getElementById('btnRestartGame'),
      btnOverLeaderboard: document.getElementById('btnOverLeaderboard')
    };

    document.title = GAME_TITLE;
    if (this.dom.startGameTitle) {
      this.dom.startGameTitle.textContent = GAME_TITLE;
    }

    this._resizeCanvas();
    this._bindEvents();
    this._refreshMuteButtons();
    this.prepareStartScene();
    this._startLoop();
    return this;
  };

  NSGameController.prototype._resizeCanvas = function () {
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

    var maxDpr = isMobileDevice() ? 1.5 : 2;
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

    if (this.phase === 'start' && this.state && this.renderer && typeof this.renderer.resetCamera === 'function') {
      this.renderer.resetCamera(this.state, this.terrain, this.logicalW, this.logicalH);
    }
  };

  // --------------------------------------------------------------------------
  // 4. 全端单键输入与生命周期绑定（防卡键、顶栏与弹窗自动放行）
  // --------------------------------------------------------------------------
  NSGameController.prototype._syncHeldFlag = function () {
    this.input.held = Boolean(this.input.keyHeld || this.input.pointerHeld);
  };

  NSGameController.prototype._releaseAllInputs = function () {
    this.input.held = false;
    this.input.keyHeld = false;
    this.input.pointerHeld = false;
    this.input.activePointerId = null;
    this.input.pendingTaps = 0;
  };

  NSGameController.prototype._registerActionPress = function () {
    if (this.audio && typeof this.audio.unlock === 'function') {
      this.audio.unlock();
    }
    if (this.phase === 'start') {
      this.startRun();
      return;
    }
    if (this.phase === 'playing') {
      if (this.input.pendingTaps < 6) {
        this.input.pendingTaps += 1;
      }
    }
  };

  NSGameController.prototype._bindEvents = function () {
    var self = this;

    var onResize = function () {
      self._resizeCanvas();
    };
    global.addEventListener('resize', onResize);
    global.addEventListener('orientationchange', function () {
      setTimeout(onResize, 80);
    });

    // 切后台 / 失焦：立刻释放全部按键防止卡键，并自动暂停节电
    global.addEventListener('blur', function () {
      self._releaseAllInputs();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        self._releaseAllInputs();
        if (self.phase === 'playing') {
          self.pauseGame();
        }
        self._stopLoop();
      } else {
        self.lastFrameTs = 0;
        self.accumulator = 0;
        self._resizeCanvas();
        self._startLoop();
      }
    });

    // 按钮接线
    if (this.dom.btnStartGame) {
      this.dom.btnStartGame.addEventListener('click', function (e) {
        e.stopPropagation();
        if (self.audio && typeof self.audio.unlock === 'function') self.audio.unlock();
        self.startRun();
      });
    }
    if (this.dom.btnRestartGame) {
      this.dom.btnRestartGame.addEventListener('click', function (e) {
        e.stopPropagation();
        if (self.audio && typeof self.audio.unlock === 'function') self.audio.unlock();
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
      this.dom.btnResume.addEventListener('click', function (e) {
        e.stopPropagation();
        self.resumeGame();
      });
    }
    if (this.dom.btnPauseRestart) {
      this.dom.btnPauseRestart.addEventListener('click', function (e) {
        e.stopPropagation();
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
      this.dom.btnLeaderboard.addEventListener('click', function (e) {
        e.stopPropagation();
        self.openLeaderboard();
      });
    }
    if (this.dom.btnOverLeaderboard) {
      this.dom.btnOverLeaderboard.addEventListener('click', function (e) {
        e.stopPropagation();
        self.openLeaderboard();
      });
    }

    // PC 键盘控制：Space / ArrowUp / KeyW 主动作；R 零延迟重开；P/Esc 暂停；M 静音
    global.addEventListener('keydown', function (e) {
      var code = e.code || '';
      var key = e.key || '';
      var lbOpen = isLeaderboardOpen();

      if (code === 'KeyM' || key === 'm' || key === 'M') {
        if (!lbOpen) self.toggleMute();
        return;
      }

      if ((code === 'KeyR' || key === 'r' || key === 'R') && !lbOpen) {
        if (self.phase === 'playing' || self.phase === 'paused' || self.phase === 'gameover') {
          e.preventDefault();
          if (!e.repeat) self.startRun();
        }
        return;
      }

      if ((code === 'KeyP' || code === 'Escape') && !lbOpen) {
        if (self.phase === 'playing' || self.phase === 'paused') {
          e.preventDefault();
          if (!e.repeat) self.togglePause();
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

      if (isActionKey && !lbOpen) {
        e.preventDefault();
        if (e.repeat) return;

        if (self.phase === 'start') {
          self._registerActionPress();
          return;
        }
        if (self.phase === 'gameover' && self.gameoverLockTimer <= 0) {
          self.startRun();
          return;
        }
        if (self.phase === 'playing') {
          self.input.keyHeld = true;
          self._syncHeldFlag();
          self._registerActionPress();
        }
      }
    });

    global.addEventListener('keyup', function (e) {
      var code = e.code || '';
      var key = e.key || '';
      var isActionKey = (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'KeyW' ||
        key === ' ' ||
        key === 'ArrowUp' ||
        key === 'w' ||
        key === 'W'
      );
      if (isActionKey) {
        self.input.keyHeld = false;
        self._syncHeldFlag();
      }
    });

    // 全屏 Pointer 触控 & 鼠标左键（自动放行顶栏按钮、弹窗与排行榜）
    var stageTarget = this.dom.stageWrap || this.canvas;
    var canvasEl = this.canvas;
    var hasPointerEvents = Boolean(global.PointerEvent);

    // 捕获阶段彻底拦截浏览器长按菜单、标记广告、文本选中与拖拽（放行输入框）
    var blockBrowserLongPress = function (e) {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener('contextmenu', blockBrowserLongPress, { capture: true });
    document.addEventListener('selectstart', blockBrowserLongPress, { capture: true });
    document.addEventListener('dragstart', blockBrowserLongPress, { capture: true });
    if (canvasEl) {
      canvasEl.addEventListener('contextmenu', blockBrowserLongPress, { capture: true });
      canvasEl.addEventListener('selectstart', blockBrowserLongPress, { capture: true });
      canvasEl.addEventListener('dragstart', blockBrowserLongPress, { capture: true });
    }

    stageTarget.addEventListener('pointerdown', function (e) {
      if (isLeaderboardOpen()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (isInteractiveUiTarget(e.target)) return;

      if (self.phase === 'start') {
        e.preventDefault();
        self._registerActionPress();
        return;
      }
      if (self.phase !== 'playing') return;

      e.preventDefault();
      self.input.pointerHeld = true;
      self.input.activePointerId = e.pointerId;
      self._syncHeldFlag();
      self._registerActionPress();
    });

    var onPointerEnd = function (e) {
      if (self.input.activePointerId !== null && e.pointerId !== undefined && e.pointerId !== self.input.activePointerId) {
        return;
      }
      if (self.input.pointerHeld) {
        self.input.pointerHeld = false;
        self.input.activePointerId = null;
        self._syncHeldFlag();
      }
    };

    global.addEventListener('pointerup', onPointerEnd);
    global.addEventListener('pointercancel', onPointerEnd);

    // 移动端显式以 { passive: false } 拦截游玩区原生触摸长按/滚动手势，排除弹窗内按钮与链接
    var bindTouchGuard = function (el, skipIfCanvasChild) {
      if (!el) return;

      el.addEventListener('touchstart', function (e) {
        if (skipIfCanvasChild && canvasEl && e.target === canvasEl) return;
        if (isModalOrUiTouchTarget(e.target)) return;
        if (e.cancelable) e.preventDefault();

        if (!hasPointerEvents && e.changedTouches && e.changedTouches.length > 0) {
          if (self.phase === 'start') {
            self._registerActionPress();
            return;
          }
          if (self.phase === 'playing') {
            self.input.pointerHeld = true;
            self.input.activePointerId = e.changedTouches[0].identifier;
            self._syncHeldFlag();
            self._registerActionPress();
          }
        }
      }, { passive: false });

      el.addEventListener('touchmove', function (e) {
        if (skipIfCanvasChild && canvasEl && e.target === canvasEl) return;
        if (isModalOrUiTouchTarget(e.target)) return;
        if (e.cancelable) e.preventDefault();
      }, { passive: false });

      var onTouchEndOrCancel = function (e) {
        if (skipIfCanvasChild && canvasEl && e.target === canvasEl) return;
        if (!isModalOrUiTouchTarget(e.target) && e.cancelable) {
          e.preventDefault();
        }
        if (!e.touches || e.touches.length === 0) {
          if (self.input.pointerHeld) {
            self.input.pointerHeld = false;
            self.input.activePointerId = null;
            self._syncHeldFlag();
          }
        }
      };

      el.addEventListener('touchend', onTouchEndOrCancel, { passive: false });
      el.addEventListener('touchcancel', onTouchEndOrCancel, { passive: false });
    };

    bindTouchGuard(canvasEl, false);
    if (stageTarget && stageTarget !== canvasEl) {
      bindTouchGuard(stageTarget, true);
    }
  };

  // --------------------------------------------------------------------------
  // 5. 场景状态切换：开局木屋待机 / 破屋冲出开滑 / 暂停 / 结算
  // --------------------------------------------------------------------------
  NSGameController.prototype._setModalVisibility = function (flags) {
    var setVis = function (el, show) {
      if (!el) return;
      if (show) el.classList.remove('hidden');
      else el.classList.add('hidden');
    };
    setVis(this.dom.startModal, Boolean(flags.start));
    setVis(this.dom.gameHud, Boolean(flags.hud));
    setVis(this.dom.pauseModal, Boolean(flags.pause));
    setVis(this.dom.gameOverModal, Boolean(flags.over));
    setVis(this.dom.recoverPrompt, Boolean(flags.recover));
  };

  NSGameController.prototype._alignPlayerAtStartCabin = function (state) {
    var cfg = getCfg();
    var cabinX = (this.entities && this.entities.CFG && typeof this.entities.CFG.START_CABIN_X === 'number')
      ? this.entities.CFG.START_CABIN_X
      : START_CABIN_X;
    var y = this.terrain ? this.terrain.getHeight(cabinX) : 320;
    var angle = this.terrain ? this.terrain.getAngle(cabinX) : (cfg.BASE_ANGLE || 0.296);
    var lag = cfg.AVALANCHE_START_LAG || 420;

    state.startX = cabinX;
    state.x = cabinX;
    state.y = y;
    state.groundY = y;
    state.groundAngle = angle;
    state.angle = angle;
    state.avalancheX = cabinX - lag;
    state.avalancheY = this.terrain ? this.terrain.getHeight(state.avalancheX) : (y - 120);
    state.avalancheGap = lag;
    state.distance = 0;
  };

  NSGameController.prototype._clearVfx = function () {
    this.particles.length = 0;
    this.floatingTexts.length = 0;
    this.ejectedMounts.length = 0;
    this.trailAccum = 0;
  };

  NSGameController.prototype.prepareStartScene = function (seed) {
    this._resolveModules();
    this._releaseAllInputs();
    this._clearVfx();

    if (this.terrain && typeof this.terrain.reset === 'function') {
      this.terrain.reset(seed || 202612);
    }
    this.state = this.physics ? this.physics.createState(this.terrain) : null;
    if (this.entities && typeof this.entities.reset === 'function') {
      this.entities.reset(this.terrain);
    }
    if (this.state) {
      this._alignPlayerAtStartCabin(this.state);
      this.state.sleeping = true;
      this.state.vx = 0;
      this.state.vy = 0;
      this.state.speed = 0;
    }

    this.phase = 'start';
    this.accumulator = 0;
    this.cabinsSmashed = 0;
    this.coinsCollected = 0;
    this.coinBoostCharge = 0;
    this.runSubmitted = false;

    if (this.renderer && typeof this.renderer.resetCamera === 'function' && this.state) {
      this.renderer.resetCamera(this.state, this.terrain, this.logicalW, this.logicalH);
    }

    this._setModalVisibility({ start: true, hud: false, pause: false, over: false, recover: false });
    return this.state;
  };

  NSGameController.prototype.startRun = function (seed) {
    this._resolveModules();
    if (global.PlayroomStore && typeof global.PlayroomStore.closeModal === 'function') {
      global.PlayroomStore.closeModal();
    }

    this._releaseAllInputs();
    this._clearVfx();

    if (this.terrain && typeof this.terrain.reset === 'function') {
      this.terrain.reset(seed);
    }
    this.state = this.physics ? this.physics.createState(this.terrain) : null;
    if (this.entities && typeof this.entities.reset === 'function') {
      this.entities.reset(this.terrain);
    }

    if (this.state) {
      var cfg = getCfg();
      this._alignPlayerAtStartCabin(this.state);
      this.state.sleeping = false;
      // 破屋冲出的干脆初速度，立刻进入爽快下坡节奏
      var launchSpeed = (cfg.BASE_SPEED || 420) * 1.12;
      this.state.speed = launchSpeed;
      this.state.vx = launchSpeed * Math.cos(this.state.groundAngle);
      this.state.vy = launchSpeed * Math.sin(this.state.groundAngle);

      // 击碎开局木屋 + 飞出木屑与清脆爆裂音效
      if (this.entities && typeof this.entities.getVisible === 'function') {
        var nearStart = this.entities.getVisible(this.state.x - 160, this.state.x + 160);
        for (var i = 0; i < nearStart.length; i++) {
          if (nearStart[i] && nearStart[i].type === 'cabin' && nearStart[i].isStartCabin) {
            nearStart[i].smashed = true;
            nearStart[i].smashTimer = 0.01;
            break;
          }
        }
      }

      this._spawnBurst(this.state.x + 18, this.state.y - 34, 'wood', 14, 240);
      this._spawnBurst(this.state.x + 12, this.state.y - 24, 'sparkle', 6, 180);
      this._addShake(6);
      if (this.audio && typeof this.audio.playSmash === 'function') {
        this.audio.playSmash();
      }
    }

    this.phase = 'playing';
    this.accumulator = 0;
    this.lastFrameTs = 0;
    this.gameoverLockTimer = 0;
    this.cabinsSmashed = 0;
    this.coinsCollected = 0;
    this.coinBoostCharge = 0;
    this.runSubmitted = false;
    this._resetHudCache();

    if (this.renderer && typeof this.renderer.resetCamera === 'function' && this.state) {
      this.renderer.resetCamera(this.state, this.terrain, this.logicalW, this.logicalH);
    }

    this._syncHud(true);
    this._setModalVisibility({ start: false, hud: true, pause: false, over: false, recover: false });
    return this.state;
  };

  NSGameController.prototype.pauseGame = function () {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this._releaseAllInputs();
    this._setModalVisibility({ start: false, hud: true, pause: true, over: false, recover: false });
  };

  NSGameController.prototype.resumeGame = function () {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.lastFrameTs = 0;
    this.accumulator = 0;
    this._releaseAllInputs();
    this._setModalVisibility({ start: false, hud: true, pause: false, over: false, recover: Boolean(this.state && this.state.tumbled) });
  };

  NSGameController.prototype.togglePause = function () {
    if (this.phase === 'playing') this.pauseGame();
    else if (this.phase === 'paused') this.resumeGame();
  };

  NSGameController.prototype.toggleMute = function () {
    if (this.audio && typeof this.audio.toggleMute === 'function') {
      this.audio.toggleMute();
    }
    this._refreshMuteButtons();
  };

  NSGameController.prototype._refreshMuteButtons = function () {
    var muted = Boolean(this.audio && typeof this.audio.isMuted === 'function' && this.audio.isMuted());
    var icon = muted ? '🔇' : '🔊';
    if (this.dom.btnMute) {
      this.dom.btnMute.textContent = icon;
      this.dom.btnMute.classList.toggle('is-muted', muted);
    }
    if (this.dom.btnStartMute) {
      this.dom.btnStartMute.textContent = icon;
      this.dom.btnStartMute.classList.toggle('is-muted', muted);
    }
  };

  NSGameController.prototype.openLeaderboard = function () {
    if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
      global.PlayroomStore.openModal(GAME_ID);
    }
  };

  // --------------------------------------------------------------------------
  // 6. 粒子、飘字与弹飞坐骑特效池
  // --------------------------------------------------------------------------
  NSGameController.prototype._addShake = function (amp) {
    if (this.renderer && typeof this.renderer.addShake === 'function') {
      this.renderer.addShake(amp);
    }
  };

  NSGameController.prototype._spawnParticle = function (opts) {
    if (this.particles.length >= MAX_PARTICLES) {
      this.particles.shift();
    }
    this.particles.push({
      active: true,
      kind: opts.kind || 'dust',
      x: opts.x || 0,
      y: opts.y || 0,
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      gravity: opts.gravity != null ? opts.gravity : 680,
      rot: opts.rot || randRange(0, Math.PI * 2),
      vRot: opts.vRot || randRange(-8, 8),
      size: opts.size || 7,
      sizeEnd: opts.sizeEnd != null ? opts.sizeEnd : 1.5,
      color: opts.color || '#d9f7b5',
      color2: opts.color2 || null,
      alpha: opts.alpha != null ? opts.alpha : 1,
      life: 0,
      maxLife: opts.maxLife || 0.55
    });
  };

  NSGameController.prototype._spawnBurst = function (x, y, kind, count, speedScale) {
    var n = count || 8;
    var sp = speedScale || 180;
    for (var i = 0; i < n; i++) {
      var ang = randRange(-Math.PI * 0.95, -Math.PI * 0.05) + randRange(-0.35, 0.35);
      var mag = randRange(sp * 0.4, sp);
      var color = '#d9f7b5';
      var color2 = null;
      var size = randRange(5, 10);
      var grav = 720;
      var maxLife = randRange(0.32, 0.62);

      if (kind === 'flame') {
        color = i % 2 === 0 ? '#ff7b24' : '#ffd24d';
        color2 = '#fff9db';
        size = randRange(7, 13);
        grav = -90;
        maxLife = randRange(0.24, 0.45);
      } else if (kind === 'wood') {
        color = i % 2 === 0 ? '#f0b63a' : '#b8682c';
        color2 = '#fff1bd';
        size = randRange(8, 15);
        grav = 920;
        maxLife = randRange(0.45, 0.85);
      } else if (kind === 'rock') {
        color = i % 2 === 0 ? '#8d9b97' : '#5e6b68';
        size = randRange(6, 12);
        grav = 980;
        maxLife = randRange(0.38, 0.72);
      } else if (kind === 'sparkle') {
        color = i % 2 === 0 ? '#ffe45e' : '#ffffff';
        size = randRange(6, 11);
        grav = 180;
        maxLife = randRange(0.30, 0.55);
      } else if (kind === 'mud') {
        color = i % 2 === 0 ? '#85532f' : '#5c361c';
        size = randRange(5, 10);
        grav = 760;
      }

      this._spawnParticle({
        kind: kind,
        x: x + randRange(-10, 10),
        y: y + randRange(-10, 10),
        vx: Math.cos(ang) * mag,
        vy: Math.sin(ang) * mag - 40,
        gravity: grav,
        size: size,
        color: color,
        color2: color2,
        maxLife: maxLife
      });
    }
  };

  NSGameController.prototype._spawnFloatingText = function (x, y, text, opts) {
    if (!text) return;
    opts = opts || {};
    if (this.floatingTexts.length >= MAX_FLOATING_TEXTS) {
      this.floatingTexts.shift();
    }
    this.floatingTexts.push({
      x: x,
      y: y,
      vy: opts.vy != null ? opts.vy : -56,
      text: String(text),
      color: opts.color || '#ffe066',
      strokeColor: opts.strokeColor || '#4a2500',
      scale: opts.scale || 1,
      isTrick: Boolean(opts.isTrick),
      life: 0,
      maxLife: opts.maxLife || 1.0
    });
  };

  NSGameController.prototype._spawnEjectedMount = function (mountKind, x, y) {
    if (!mountKind) return;
    this.ejectedMounts.push({
      type: mountKind,
      x: x,
      y: y - 14,
      vx: -randRange(120, 210),
      vy: -randRange(260, 360),
      rot: 0,
      vRot: -randRange(6, 10),
      phase: Math.random() * Math.PI * 2,
      life: 0,
      maxLife: 0.95
    });
  };

  NSGameController.prototype._updateVfx = function (dt) {
    var i;
    for (i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vRot * dt;
    }

    for (i = this.floatingTexts.length - 1; i >= 0; i--) {
      var ft = this.floatingTexts[i];
      ft.life += dt;
      if (ft.life >= ft.maxLife) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
    }

    for (i = this.ejectedMounts.length - 1; i >= 0; i--) {
      var ej = this.ejectedMounts[i];
      ej.life += dt;
      if (ej.life >= ej.maxLife) {
        this.ejectedMounts.splice(i, 1);
        continue;
      }
      ej.vy += 1100 * dt;
      ej.x += ej.vx * dt;
      ej.y += ej.vy * dt;
      ej.rot += ej.vRot * dt;
    }

    // 贴地滑行溅草/火焰尾焰持续氛围粒子
    if (this.phase === 'playing' && this.state && !this.state.gameOver) {
      this.trailAccum += dt;
      var interval = this.state.isFlame ? 0.025 : 0.055;
      if (this.trailAccum >= interval) {
        this.trailAccum = 0;
        if (this.state.isFlame) {
          this._spawnParticle({
            kind: 'flame',
            x: this.state.x - 18,
            y: this.state.y - 16 + randRange(-8, 8),
            vx: -randRange(90, 180),
            vy: randRange(-45, 25),
            gravity: -60,
            size: randRange(7, 11),
            color: this.state.flameTier >= 2 ? '#ff6d1f' : '#58d4ff',
            color2: '#fff9db',
            maxLife: 0.28
          });
        } else if (this.state.grounded && this.state.speed > 260) {
          this._spawnParticle({
            kind: this.state.tumbled ? 'mud' : 'grass',
            x: this.state.x - 12,
            y: this.state.y - 3,
            vx: -randRange(50, 120),
            vy: -randRange(40, 110),
            gravity: 540,
            size: randRange(4.5, 7.5),
            color: this.state.tumbled ? '#875731' : '#d6f5a8',
            maxLife: 0.34
          });
        }
      }
    }
  };

  // --------------------------------------------------------------------------
  // 7. 固定步长物理与实体事件消费（FIXED_DT = 1/120）
  // --------------------------------------------------------------------------
  NSGameController.prototype._addCoinBoostCharge = function (amount) {
    if (!this.state || !amount || amount <= 0) return;
    var cfg = getCfg();
    this.coinBoostCharge += amount;
    if (this.coinBoostCharge >= 100) {
      this.coinBoostCharge -= 100;
      this.state.speed = Math.min(cfg.MAX_BOOST_SPEED || 860, this.state.speed + 145);
      if (this.state.grounded) {
        this.state.vx = this.state.speed * Math.cos(this.state.groundAngle);
        this.state.vy = this.state.speed * Math.sin(this.state.groundAngle);
      } else {
        this.state.vx = Math.min(cfg.MAX_BOOST_SPEED || 860, this.state.vx + 110);
      }
      this.state.flameTimer = Math.max(this.state.flameTimer, 1.5);
      this.state.flameDuration = Math.max(this.state.flameDuration, 1.5);
      this.state.flameTier = Math.max(this.state.flameTier, 1);
      this.state.isFlame = true;

      if (this.audio && typeof this.audio.playBoost === 'function') {
        this.audio.playBoost();
      }
      this._spawnBurst(this.state.x - 10, this.state.y - 16, 'flame', 14, 240);
      this._addShake(5);
      this._spawnFloatingText(this.state.x, this.state.y - 68, '⚡ 满能冲刺!', {
        color: '#8df5ff',
        isTrick: true,
        scale: 1.05
      });
    }
  };

  NSGameController.prototype._applyLaunchImpulse = function (launchVx, launchVy) {
    if (!this.state) return;
    var cfg = getCfg();
    var s = this.state;
    s.grounded = false;
    s.coyoteTimer = 0;
    s.jumpBufferTimer = 0;
    s.launchGraceTimer = 0.08;
    s.airTime = 0;
    s.flipAccumRad = 0;
    s.flipCount = 0;
    s.maxAirAltitude = 0;
    s.isFlipping = false;

    s.vx = Math.min(cfg.MAX_BOOST_SPEED || 860, Math.max(s.vx, cfg.BASE_SPEED || 420) + (launchVx || 80));
    s.vy = Math.min(s.vy, launchVy || -460);
    s.speed = Math.hypot(s.vx, s.vy);
    s.y = Math.min(s.y, s.groundY - 4);
  };

  NSGameController.prototype._consumeEntityEvents = function (entEvents, physEventsOut) {
    if (!Array.isArray(entEvents) || entEvents.length === 0 || !this.state) return;
    var cfg = getCfg();
    var s = this.state;
    var audio = this.audio;

    for (var i = 0; i < entEvents.length; i++) {
      var ev = entEvents[i];
      if (!ev) continue;

      if (ev.type === 'coin') {
        this.coinsCollected += 1;
        var coinPts = Math.round((ev.score || 20) * (s.combo || 1));
        s.score += coinPts;
        s.comboTimer = Math.max(s.comboTimer, (cfg.COMBO_DECAY_SEC || 8.5) * 0.45);
        this._addCoinBoostCharge(ev.boostMeter || 4);
        if (audio && typeof audio.playCoin === 'function') {
          audio.playCoin(ev.streak);
        }
        this._spawnBurst(ev.x, ev.y, 'sparkle', ev.arcCompleted ? 10 : 4, ev.arcCompleted ? 170 : 110);
        if (ev.arcCompleted) {
          this._spawnFloatingText(ev.x, ev.y - 36, '整串奶珠 +' + coinPts, {
            color: '#ffe45e',
            scale: 1.02
          });
        }
      } else if (ev.type === 'cabin_smash') {
        this.cabinsSmashed += 1;
        var cabPts = Math.round((ev.score || 300) * (s.combo || 1));
        s.score += cabPts;
        s.speed = Math.min(cfg.MAX_BOOST_SPEED || 860, s.speed + (ev.boostVx || 95));
        if (s.grounded) {
          s.vx = s.speed * Math.cos(s.groundAngle);
          s.vy = s.speed * Math.sin(s.groundAngle);
        } else {
          s.vx = Math.min(cfg.MAX_BOOST_SPEED || 860, s.vx + (ev.boostVx || 95));
        }
        this._addCoinBoostCharge(ev.boostMeter || 20);
        if (audio && typeof audio.playSmash === 'function') audio.playSmash();
        this._addShake(8);
        this._spawnBurst(ev.x, ev.y, 'wood', 18, 280);
        this._spawnFloatingText(ev.x, ev.y - 54, '冲破木屋 +' + cabPts, {
          color: '#ffd659',
          isTrick: true
        });
      } else if (ev.type === 'cabin_roof_launch') {
        var roofPts = Math.round((ev.score || 120) * (s.combo || 1));
        s.score += roofPts;
        this._applyLaunchImpulse(ev.launchVx || 75, ev.launchVy || -440);
        this._addCoinBoostCharge(ev.boostMeter || 12);
        if (audio && typeof audio.playJump === 'function') audio.playJump();
        this._addShake(4);
        this._spawnBurst(ev.x, ev.y, 'wood', 8, 170);
        this._spawnFloatingText(ev.x, ev.y - 52, '屋顶飞跃 +' + roofPts, {
          color: '#fff08a'
        });
      } else if (ev.type === 'ramp_launch') {
        var rampPts = Math.round((ev.score || 50) * (s.combo || 1));
        s.score += rampPts;
        this._applyLaunchImpulse(ev.launchVx || 115, ev.launchVy || -490);
        this._addCoinBoostCharge(ev.boostMeter || 8);
        if (audio && typeof audio.playJump === 'function') audio.playJump();
        this._addShake(3.5);
        this._spawnBurst(ev.x, ev.y, 'sparkle', 8, 170);
        this._spawnFloatingText(ev.x, ev.y - 52, '跳台腾空!', {
          color: '#9bf6ff'
        });
      } else if (ev.type === 'rock_smash') {
        var rockPts = Math.round((ev.score || 150) * (s.combo || 1));
        s.score += rockPts;
        s.speed = Math.min(cfg.MAX_BOOST_SPEED || 860, s.speed + 20);
        this._addCoinBoostCharge(ev.boostMeter || 10);
        if (audio && typeof audio.playSmash === 'function') audio.playSmash();
        this._addShake(6);
        this._spawnBurst(ev.x, ev.y, 'rock', 14, 240);
        this._spawnFloatingText(ev.x, ev.y - 46, '碎石 +' + rockPts, {
          color: '#ffbe55'
        });
      } else if (ev.type === 'rock_hit_mount') {
        this._spawnBurst(ev.x, ev.y, 'rock', 12, 210);
        if (this.physics && typeof this.physics.damageOrTumble === 'function') {
          this.physics.damageOrTumble(s, 'rock', physEventsOut);
        }
      } else if (ev.type === 'rock_crash') {
        this._spawnBurst(ev.x, ev.y, 'mud', 10, 180);
        if (this.physics && typeof this.physics.damageOrTumble === 'function') {
          this.physics.damageOrTumble(s, 'rock', physEventsOut);
        }
      } else if (ev.type === 'mount_pickup') {
        this._addCoinBoostCharge(ev.boostMeter || 15);
        if (this.physics && typeof this.physics.pickupMount === 'function') {
          this.physics.pickupMount(s, ev.kind || ev.mountKind, physEventsOut);
        }
      }
    }
  };

  NSGameController.prototype._consumePhysicsEvents = function (physEvents) {
    if (!Array.isArray(physEvents) || physEvents.length === 0 || !this.state) return;
    var s = this.state;
    var audio = this.audio;

    for (var i = 0; i < physEvents.length; i++) {
      var ev = physEvents[i];
      if (!ev) continue;

      if (ev.type === 'jump') {
        if (audio && typeof audio.playJump === 'function') audio.playJump();
        this._spawnBurst(ev.x, ev.y, 'grass', 7, 130);
      } else if (ev.type === 'crest_launch') {
        this._spawnBurst(ev.x, ev.y, 'grass', 5, 110);
      } else if (ev.type === 'air_flip') {
        var comboLv = Math.min(8, (s.combo || 1) + (ev.flipCount || 1) - 1);
        if (audio && typeof audio.playFlipComplete === 'function') {
          audio.playFlipComplete(comboLv);
        }
        this._spawnBurst(ev.x, ev.y - 18, 'sparkle', 10, 180);
        var flipLabel = ev.flipCount >= 2 ? (ev.flipCount + '连后空翻!') : '后空翻!';
        this._spawnFloatingText(ev.x, ev.y - 54, flipLabel, {
          color: '#fff07c',
          isTrick: true,
          scale: 1.05 + Math.min(0.25, (ev.flipCount - 1) * 0.1)
        });
      } else if (ev.type === 'flame_boost') {
        if (audio && typeof audio.playBoost === 'function') audio.playBoost();
        this._addShake(5 + (ev.flameTier || 1) * 1.5);
        this._spawnBurst(ev.x, ev.y - 12, 'flame', 18, 260);
        this._spawnFloatingText(ev.x, ev.y - 68, '🔥 完美落地 x' + (ev.combo || s.combo), {
          color: '#ff922b',
          strokeColor: '#4f1600',
          isTrick: true,
          scale: 1.12
        });
      } else if (ev.type === 'land') {
        this._spawnBurst(ev.x, ev.y, 'grass', ev.quality === 'perfect' ? 12 : 6, 150);
        if (ev.quality === 'clean') {
          this._addShake(2.2);
        }
      } else if (ev.type === 'mount_pickup') {
        if (audio && typeof audio.playMount === 'function') audio.playMount(ev.mount);
        this._addShake(4);
        this._spawnBurst(ev.x, ev.y - 18, 'sparkle', 12, 190);
        var mName = MOUNT_LABELS[ev.mount] || '伙伴';
        var mText = ev.role === 'passenger' ? ('叠罗汉 +' + mName) : ('骑上' + mName + '!');
        this._spawnFloatingText(ev.x, ev.y - 60, mText, {
          color: '#7ef2c8',
          strokeColor: '#123d2d',
          isTrick: true
        });
      } else if (ev.type === 'mount_prone') {
        if (audio && typeof audio.playSmash === 'function') audio.playSmash();
        this._addShake(7);
        this._spawnBurst(ev.x, ev.y - 12, 'rock', 10, 200);
        this._spawnFloatingText(ev.x, ev.y - 58, '长条奶蛙趴地狂飙!', {
          color: '#ffe066',
          isTrick: true
        });
      } else if (ev.type === 'mount_lost') {
        if (audio && typeof audio.playCrash === 'function') audio.playCrash();
        this._addShake(8);
        this._spawnEjectedMount(ev.mount, ev.x, ev.y);
        this._spawnBurst(ev.x, ev.y - 12, 'dust', 10, 190);
        this._spawnFloatingText(ev.x, ev.y - 58, '护盾抵挡!', {
          color: '#ffd166'
        });
      } else if (ev.type === 'tumble') {
        if (audio && typeof audio.playCrash === 'function') audio.playCrash();
        this._addShake(10);
        this._spawnBurst(ev.x, ev.y - 8, 'mud', 14, 210);
      } else if (ev.type === 'tumble_tap') {
        this._addShake(2);
        this._spawnBurst(ev.x, ev.y - 6, 'dust', 4, 110);
      } else if (ev.type === 'recover') {
        if (audio && typeof audio.playJump === 'function') audio.playJump();
        this._addShake(4);
        this._spawnBurst(ev.x, ev.y - 10, 'sparkle', 10, 170);
        this._spawnFloatingText(ev.x, ev.y - 52, '极速起身!', {
          color: '#a8ff78',
          strokeColor: '#1f4a14',
          isTrick: true
        });
      } else if (ev.type === 'avalanche_warning') {
        this._addShake(3.5);
      } else if (ev.type === 'game_over') {
        this._handleGameOver();
        break;
      }
    }
  };

  /**
   * 推进单个固定物理子步（FIXED_DT = 1/120）
   */
  NSGameController.prototype.stepFixed = function (dtOverride) {
    if (this.phase !== 'playing' || !this.state || this.state.gameOver) return;
    var dt = typeof dtOverride === 'number' && dtOverride > 0 ? dtOverride : FIXED_DT;

    var justPressed = false;
    if (this.input.pendingTaps > 0) {
      justPressed = true;
      this.input.pendingTaps -= 1;
    }

    var physEvents = this.physics
      ? this.physics.step(this.state, { holding: this.input.held, justPressed: justPressed }, dt, this.terrain)
      : [];

    if (this.entities && !this.state.gameOver) {
      if (typeof this.entities.update === 'function') {
        this.entities.update(dt, this.state, this.terrain);
      }
      if (typeof this.entities.resolveCollisions === 'function') {
        var entEvents = this.entities.resolveCollisions(this.state, this.terrain);
        this._consumeEntityEvents(entEvents, physEvents);
      }
    }

    this._consumePhysicsEvents(physEvents);
  };

  // --------------------------------------------------------------------------
  // 8. 结算与排行榜提交（100% 保持原 'naiwa-slope' 榜单契约）
  // --------------------------------------------------------------------------
  NSGameController.prototype._handleGameOver = function () {
    if (this.phase === 'gameover') return;
    this.phase = 'gameover';
    this.gameoverLockTimer = 0.35;
    this._releaseAllInputs();
    this._addShake(14);

    if (this.audio && typeof this.audio.playGameOver === 'function') {
      this.audio.playGameOver();
    }

    var s = this.state || {};
    var finalDist = Math.max(0, Math.floor(s.distance || 0));
    var finalScore = Math.max(0, Math.floor(s.score || 0));
    var finalMaxMult = Math.max(1, Math.floor(s.maxCombo || s.combo || 1));
    var finalFlips = Math.max(0, Math.floor(s.totalFlips || 0));

    var cfg = getCfg();
    var biome = (cfg && typeof cfg.getBiomeByDistance === 'function')
      ? cfg.getBiomeByDistance(finalDist)
      : null;
    var biomeName = (biome && biome.name) || '晨光松林';

    var isNewRecord = (finalScore > this.records.bestScore) || (finalDist > this.records.bestDistance);
    if (finalDist > this.records.bestDistance) this.records.bestDistance = finalDist;
    if (finalScore > this.records.bestScore) this.records.bestScore = finalScore;
    if (finalMaxMult > this.records.bestCombo) this.records.bestCombo = finalMaxMult;
    saveRecords(this.records);

    if (!this.runSubmitted && global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function') {
      this.runSubmitted = true;
      var badgeStr = finalDist + 'm · x' + finalMaxMult + ' · ' + biomeName;
      global.PlayroomStore.submitScore(GAME_ID, finalScore, {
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

    if (this.dom.overBadge) this.dom.overBadge.textContent = biomeName;
    if (this.dom.overTitle) {
      this.dom.overTitle.textContent = (isNewRecord && finalScore > 0)
        ? '🎉 刷新逃亡新纪录！'
        : '被泥石流埋进土里啦！';
    }
    if (this.dom.overSub) {
      this.dom.overSub.textContent = '后空翻叠倍率，一滑到底冲破林间木屋！';
    }
    if (this.dom.finalDistanceVal) this.dom.finalDistanceVal.textContent = finalDist + 'm';
    if (this.dom.finalScoreVal) this.dom.finalScoreVal.textContent = String(finalScore);
    if (this.dom.finalMaxMultVal) this.dom.finalMaxMultVal.textContent = 'x' + finalMaxMult;
    if (this.dom.finalFlipsVal) this.dom.finalFlipsVal.textContent = finalFlips + ' 次';
    if (this.dom.finalBestVal) {
      this.dom.finalBestVal.textContent = this.records.bestScore + ' 分 · ' + this.records.bestDistance + 'm';
    }
    if (this.dom.newRecordBadge) {
      if (isNewRecord && finalScore > 0) this.dom.newRecordBadge.classList.remove('hidden');
      else this.dom.newRecordBadge.classList.add('hidden');
    }

    this._syncHud(true);
    this._setModalVisibility({ start: false, hud: false, pause: false, over: true, recover: false });
  };

  // --------------------------------------------------------------------------
  // 9. 极简 HUD 脏值节流同步（零无效 DOM 抖动）
  // --------------------------------------------------------------------------
  NSGameController.prototype._resetHudCache = function () {
    this._hudCache.dist = -1;
    this._hudCache.score = -1;
    this._hudCache.combo = -1;
    this._hudCache.flame = null;
    this._hudCache.boostPct = -1;
    this._hudCache.tumbled = null;
    this._hudCache.recoverPct = -1;
  };

  NSGameController.prototype._syncHud = function (force) {
    if (!this.state) return;
    var s = this.state;
    var c = this._hudCache;

    var distM = Math.max(0, Math.floor(s.distance || 0));
    var scoreVal = Math.max(0, Math.floor(s.score || 0));
    var comboVal = clamp(Math.floor(s.combo || 1), 1, 8);
    var isFlame = Boolean(s.isFlame);
    var boostPct = clamp(Math.round(this.coinBoostCharge), 0, 100);
    var isTumbled = Boolean(this.phase === 'playing' && s.tumbled);
    var recoverPct = isTumbled ? clamp(Math.round((s.tumbleProgress || 0) * 100), 0, 100) : 0;

    if (force || c.dist !== distM) {
      c.dist = distM;
      if (this.dom.hudDistance) this.dom.hudDistance.textContent = distM + 'm';
    }
    if (force || c.score !== scoreVal) {
      c.score = scoreVal;
      if (this.dom.hudScore) this.dom.hudScore.textContent = String(scoreVal);
    }
    if (force || c.combo !== comboVal || c.flame !== isFlame) {
      c.combo = comboVal;
      c.flame = isFlame;
      if (this.dom.hudMultiplier) this.dom.hudMultiplier.textContent = 'x' + comboVal;
      if (this.dom.hudComboWrap) {
        this.dom.hudComboWrap.setAttribute('data-tier', String(comboVal));
        this.dom.hudComboWrap.classList.toggle('is-flame', isFlame);
      }
      if (this.dom.hudFlameTag) {
        this.dom.hudFlameTag.classList.toggle('hidden', !isFlame);
      }
    }
    if (force || c.boostPct !== boostPct) {
      c.boostPct = boostPct;
      if (this.dom.hudBoostFill) this.dom.hudBoostFill.style.width = boostPct + '%';
    }
    if (force || c.tumbled !== isTumbled) {
      c.tumbled = isTumbled;
      if (this.dom.recoverPrompt) {
        this.dom.recoverPrompt.classList.toggle('hidden', !isTumbled);
      }
    }
    if (isTumbled && (force || c.recoverPct !== recoverPct)) {
      c.recoverPct = recoverPct;
      if (this.dom.recoverBarFill) this.dom.recoverBarFill.style.width = recoverPct + '%';
    }
  };

  // --------------------------------------------------------------------------
  // 10. 渲染分桶与主循环（RAF + FIXED_DT 累加器）
  // --------------------------------------------------------------------------
  NSGameController.prototype._buildRenderEntities = function () {
    var b = this.renderBuckets;
    b.props.length = 0;
    b.cabins.length = 0;
    b.coins.length = 0;
    b.mounts.length = 0;

    if (!this.entities || typeof this.entities.getVisible !== 'function') {
      return b;
    }

    var cam = (this.renderer && this.renderer.camera) || null;
    var zoom = (cam && typeof cam.zoom === 'number' && cam.zoom > 0) ? cam.zoom : 1.0;
    var visW = this.logicalW / zoom;
    var leftX = cam ? (cam.x - 360) : ((this.state ? this.state.x : 0) - 900);
    var rightX = cam ? (cam.x + visW + 420) : ((this.state ? this.state.x : 0) + 1800);

    var list = this.entities.getVisible(leftX, rightX);
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (!e) continue;
      if (e.type === 'cabin') {
        b.cabins.push(e);
      } else if (e.type === 'coin') {
        b.coins.push(e);
      } else if (e.type === 'mount') {
        b.mounts.push(e);
      } else {
        b.props.push(e);
      }
    }
    return b;
  };

  NSGameController.prototype._renderFrame = function (dt) {
    if (!this.ctx || !this.renderer || !this.state) return;

    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    var renderState = {
      width: this.logicalW,
      height: this.logicalH,
      time: this.time,
      dt: dt,
      phase: this.phase,
      manageCamera: true,
      player: this.state,
      terrain: this.terrain,
      entities: this._buildRenderEntities(),
      distanceM: this.state.distance || 0,
      mudslideX: this.phase === 'start' ? null : this.state.avalancheX,
      speed: this.state.speed || 0,
      isFlame: Boolean(this.state.isFlame)
    };

    this.renderer.render(this.ctx, renderState);
  };

  NSGameController.prototype._onFrame = function (ts) {
    if (!this.runningLoop) return;

    var cfg = getCfg();
    var maxDt = cfg.MAX_DT || 0.05;
    var rawDt = this.lastFrameTs > 0 ? (ts - this.lastFrameTs) * 0.001 : 0.016;
    this.lastFrameTs = ts;
    var dt = clamp(isFinite(rawDt) ? rawDt : 0.016, 0.001, maxDt);

    if (this.phase === 'playing') {
      this.time += dt;
      this.accumulator = Math.min(this.accumulator + dt, FIXED_DT * MAX_ACCUM_STEPS);
      while (this.accumulator >= FIXED_DT) {
        this.stepFixed(FIXED_DT);
        this.accumulator -= FIXED_DT;
        if (this.phase !== 'playing') {
          this.accumulator = 0;
          break;
        }
      }
      this._updateVfx(dt);
      this.hudSyncAccum += dt;
      if (this.hudSyncAccum >= 0.05) {
        this.hudSyncAccum = 0;
        this._syncHud(false);
      }
    } else if (this.phase === 'start') {
      this.time += dt;
      this._updateVfx(dt);
    } else if (this.phase === 'gameover') {
      this.time += dt;
      if (this.gameoverLockTimer > 0) {
        this.gameoverLockTimer = Math.max(0, this.gameoverLockTimer - dt);
      }
      this._updateVfx(dt);
    }

    this._renderFrame(dt);

    var self = this;
    this.rafId = global.requestAnimationFrame(function (nextTs) {
      self._onFrame(nextTs);
    });
  };

  NSGameController.prototype._startLoop = function () {
    if (this.runningLoop || typeof global.requestAnimationFrame !== 'function') return;
    this.runningLoop = true;
    this.lastFrameTs = 0;
    var self = this;
    this.rafId = global.requestAnimationFrame(function (ts) {
      self._onFrame(ts);
    });
  };

  NSGameController.prototype._stopLoop = function () {
    this.runningLoop = false;
    if (this.rafId && typeof global.cancelAnimationFrame === 'function') {
      global.cancelAnimationFrame(this.rafId);
    }
    this.rafId = 0;
  };

  // --------------------------------------------------------------------------
  // 11. 单例挂载 window.NSGame（兼容 window.SlopeGame）与自动启动
  // --------------------------------------------------------------------------
  var instance = new NSGameController();

  var NSGame = {
    GAME_ID: GAME_ID,
    GAME_TITLE: GAME_TITLE,
    STORAGE_KEY: STORAGE_KEY,
    FIXED_DT: FIXED_DT,
    Controller: NSGameController,
    getInstance: function () { return instance; },
    init: function () { return instance.init(); },
    prepareStartScene: function (seed) { return instance.prepareStartScene(seed); },
    startRun: function (seed) { return instance.startRun(seed); },
    stepFixed: function (dt) { return instance.stepFixed(dt); },
    pauseGame: function () { return instance.pauseGame(); },
    resumeGame: function () { return instance.resumeGame(); },
    togglePause: function () { return instance.togglePause(); },
    toggleMute: function () { return instance.toggleMute(); },
    openLeaderboard: function () { return instance.openLeaderboard(); },
    getState: function () { return instance.state; },
    getPhase: function () { return instance.phase; },
    getRecords: function () { return instance.records; }
  };

  global.NSGame = NSGame;
  global.SlopeGame = NSGame;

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
