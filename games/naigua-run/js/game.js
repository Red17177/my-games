(function (global) {
  'use strict';

  var NR = (global.NaiguaRun = global.NaiguaRun || {});
  var Config = NR.Config || {};
  var P = Config.PHYSICS || {
    VIEW_W: 960,
    VIEW_H: 540,
    GROUND_Y: 432,
    FIXED_DT: 1 / 60,
    MAX_FRAME_DT: 0.05,
    TRAP_HITBOX_SCALE: 0.70,
    COLLECT_HITBOX_SCALE: 1.20,
    VEHICLE_HITBOX_SCALE: 0.92
  };

  var VIEW_W = P.VIEW_W || 960;
  var VIEW_H = P.VIEW_H || 540;
  var FIXED_DT = P.FIXED_DT || 1 / 60;
  var MAX_FRAME_DT = P.MAX_FRAME_DT || 0.05;
  var TRAP_SCALE = P.TRAP_HITBOX_SCALE != null ? P.TRAP_HITBOX_SCALE : 0.70;
  var COLLECT_SCALE = P.COLLECT_HITBOX_SCALE != null ? P.COLLECT_HITBOX_SCALE : 1.20;
  var VEHICLE_SCALE = P.VEHICLE_HITBOX_SCALE != null ? P.VEHICLE_HITBOX_SCALE : 0.92;
  var STORAGE_KEY = Config.STORAGE_KEY || 'naigua_run_records_v1';

  // ==================== 几何碰撞与 Hitbox 缩放工具 ====================
  function scaleBox(box, scale) {
    var s = scale != null ? scale : 1;
    var nw = box.w * s;
    var nh = box.h * s;
    return {
      x: box.x + (box.w - nw) * 0.5,
      y: box.y + (box.h - nh) * 0.5,
      w: nw,
      h: nh
    };
  }

  function boxesOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function isInteractiveTarget(target) {
    if (!target || !target.closest) return false;
    return !!target.closest('button, a, input, select, textarea, .top-hud, .modal-card');
  }

  // ==================== 统一单键输入控制器（键盘 / 鼠标 / 任意位置触屏） ====================
  function UnifiedInput(stageEl) {
    this.stageEl = stageEl || null;
    this.keyHeld = Object.create(null);
    this.mouseHeld = false;
    this.activeTouches = Object.create(null);
    this.prevHeld = false;
    this.enabled = false;
    this.onAnyGesture = null;

    this._bindEvents();
  }

  UnifiedInput.prototype._countTouches = function () {
    var count = 0;
    for (var id in this.activeTouches) {
      if (Object.prototype.hasOwnProperty.call(this.activeTouches, id)) count++;
    }
    return count;
  };

  UnifiedInput.prototype._isCurrentlyHeld = function () {
    if (!this.enabled) return false;
    var k = this.keyHeld;
    return !!(
      k.Space ||
      k.ArrowUp ||
      k.KeyW ||
      this.mouseHeld ||
      this._countTouches() > 0
    );
  };

  UnifiedInput.prototype.setEnabled = function (flag) {
    this.enabled = !!flag;
    if (!this.enabled) {
      this.reset();
    }
  };

  UnifiedInput.prototype.reset = function () {
    this.keyHeld = Object.create(null);
    this.mouseHeld = false;
    this.activeTouches = Object.create(null);
    this.prevHeld = false;
  };

  UnifiedInput.prototype.sampleFrame = function () {
    var held = this._isCurrentlyHeld();
    var frame = {
      held: held,
      pressed: held && !this.prevHeld,
      released: !held && this.prevHeld
    };
    this.prevHeld = held;
    return frame;
  };

  UnifiedInput.prototype._bindEvents = function () {
    var self = this;

    // 1. 键盘：Space / ArrowUp / KeyW
    global.addEventListener('keydown', function (e) {
      var code = e.code;
      if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        if (self.enabled) {
          e.preventDefault();
          self.keyHeld[code] = true;
          if (self.onAnyGesture) self.onAnyGesture();
        }
      }
    });

    global.addEventListener('keyup', function (e) {
      if (self.keyHeld[e.code]) {
        self.keyHeld[e.code] = false;
      }
    });

    // 2. 鼠标左键（舞台区域任意位置短按/长按；触摸后 600ms 内屏蔽幽灵鼠标事件）
    var lastTouchMs = 0;
    var targetRoot = this.stageEl || global;
    targetRoot.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      if (performance.now() - lastTouchMs < 600) return;
      if (!self.enabled || isInteractiveTarget(e.target)) return;
      e.preventDefault();
      self.mouseHeld = true;
      if (self.onAnyGesture) self.onAnyGesture();
    });

    global.addEventListener('mouseup', function () {
      self.mouseHeld = false;
    });

    // 3. 手机 / 平板任意位置触屏短按/长按（原生多指 identifier 追踪，防滑出卡键）
    targetRoot.addEventListener(
      'touchstart',
      function (e) {
        if (!self.enabled || isInteractiveTarget(e.target)) return;
        lastTouchMs = performance.now();
        e.preventDefault();
        for (var i = 0; i < e.changedTouches.length; i++) {
          self.activeTouches[e.changedTouches[i].identifier] = true;
        }
        if (self.onAnyGesture) self.onAnyGesture();
      },
      { passive: false }
    );

    targetRoot.addEventListener(
      'touchmove',
      function (e) {
        if (self.enabled && self._countTouches() > 0) {
          e.preventDefault();
        }
      },
      { passive: false }
    );

    var releaseTouches = function (e) {
      if (e && e.changedTouches) {
        for (var i = 0; i < e.changedTouches.length; i++) {
          delete self.activeTouches[e.changedTouches[i].identifier];
        }
      }
      // 兜底核对屏幕上剩余触点，杜绝卡键
      if (e && e.touches) {
        var live = Object.create(null);
        for (var j = 0; j < e.touches.length; j++) {
          live[e.touches[j].identifier] = true;
        }
        for (var id in self.activeTouches) {
          if (Object.prototype.hasOwnProperty.call(self.activeTouches, id) && !live[id]) {
            delete self.activeTouches[id];
          }
        }
      }
    };

    targetRoot.addEventListener('touchend', releaseTouches, { passive: true });
    targetRoot.addEventListener('touchcancel', releaseTouches, { passive: true });
    global.addEventListener('touchend', releaseTouches, { passive: true });
    global.addEventListener('touchcancel', releaseTouches, { passive: true });

    // 失焦或切后台立刻重置输入防卡键
    global.addEventListener('blur', function () {
      self.reset();
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          self.reset();
          if (NR.Audio && NR.Audio.suspend) NR.Audio.suspend();
        } else {
          if (NR.Audio && NR.Audio.resume) NR.Audio.resume();
        }
      });
    }
  };

  // ==================== 主游戏控制器（NaiguaRunGame） ====================
  function NaiguaRunGame() {
    this._cacheDom();
    this.ctx = this.dom.canvas.getContext('2d');

    if (NR.Assets && NR.Assets.preloadAll) {
      NR.Assets.preloadAll();
    }

    this.input = new UnifiedInput(this.dom.stageWrap);
    this.input.onAnyGesture = function () {
      if (NR.Audio && NR.Audio.unlock) NR.Audio.unlock();
    };

    this.world = new NR.World();
    this.swarm = new NR.Swarm();

    // 运行状态与统计
    this.state = 'menu'; // 'menu' | 'playing' | 'paused' | 'gameOver'
    this.pearls = 0;
    this.vehiclesFlipped = 0;
    this.runSpeed = P.BASE_SPEED || 315;
    this.timeSec = 0;
    this.toastTimer = 0;
    this.records = this._loadRecords();

    // 固定步长主循环计时
    this.lastFrameTime = performance.now();
    this.accumulator = 0;
    this._resizeRaf = 0;
    this.showcaseCtx =
      this.dom.runnerShowcaseCanvas && this.dom.runnerShowcaseCanvas.getContext
        ? this.dom.runnerShowcaseCanvas.getContext('2d')
        : null;
    this.startCover =
      this.dom.startCoverCanvas && NR.StartCoverRenderer
        ? new NR.StartCoverRenderer(this.dom.startCoverCanvas)
        : null;
    this.playerUid =
      global.PlayroomStore && typeof global.PlayroomStore.getUid === 'function'
        ? global.PlayroomStore.getUid()
        : '------------';

    this._bindUI();
    this._bindHotkeys();
    this._bindViewportResize();
    this._syncUidUI();
    this._syncRecordsUI();
    this._syncModals();
    this._updateHud();
    this._scheduleResize();

    this._boundLoop = this._loop.bind(this);
    requestAnimationFrame(this._boundLoop);
  }

  NaiguaRunGame.prototype._cacheDom = function () {
    var $ = function (id) {
      return document.getElementById(id);
    };
    this.dom = {
      stageWrap: $('stageWrap'),
      canvasFrame: $('canvasFrame'),
      canvas: $('gameCanvas'),
      playHint: $('playHint'),

      hudSwarmCount: $('hudSwarmCount'),
      hudTransformBox: $('hudTransformBox'),
      hudTransformIcon: $('hudTransformIcon'),
      hudTransformName: $('hudTransformName'),
      hudTransformTime: $('hudTransformTime'),
      hudTransformBar: $('hudTransformBar'),
      hudPearls: $('hudPearls'),
      hudDistance: $('hudDistance'),
      btnMute: $('btnMute'),
      btnPause: $('btnPause'),

      toastBanner: $('toastBanner'),
      toastTitle: $('toastTitle'),
      toastSub: $('toastSub'),

      startModal: $('startModal'),
      startCoverCanvas: $('startCoverCanvas'),
      btnStartMute: $('btnStartMute'),
      btnOpenGuide: $('btnOpenGuide'),
      guideModal: $('guideModal'),
      btnCloseGuide: $('btnCloseGuide'),
      startPlayerUid: $('startPlayerUid'),
      runnerShowcaseCanvas: $('runnerShowcaseCanvas'),
      bestDistanceVal: $('bestDistanceVal'),
      totalPearlsVal: $('totalPearlsVal'),
      bestSwarmVal: $('bestSwarmVal'),
      btnStartGame: $('btnStartGame'),

      pauseModal: $('pauseModal'),
      btnResume: $('btnResume'),
      btnPauseRestart: $('btnPauseRestart'),

      gameOverModal: $('gameOverModal'),
      overBadge: $('overBadge'),
      overTitle: $('overTitle'),
      overSub: $('overSub'),
      finalDistanceVal: $('finalDistanceVal'),
      finalPearlsVal: $('finalPearlsVal'),
      finalMaxSwarmVal: $('finalMaxSwarmVal'),
      finalVehiclesVal: $('finalVehiclesVal'),
      finalBestDistVal: $('finalBestDistVal'),
      finalUidVal: $('finalUidVal'),
      finalRankVal: $('finalRankVal'),
      btnRetry: $('btnRetry'),
      btnOverMenu: $('btnOverMenu'),
      btnLocalBoard: $('btnLocalBoard')
    };
  };

  NaiguaRunGame.prototype._syncUidUI = function () {
    if (global.PlayroomStore && typeof global.PlayroomStore.getUid === 'function') {
      this.playerUid = global.PlayroomStore.getUid();
    }
    if (this.dom.startPlayerUid) this.dom.startPlayerUid.textContent = this.playerUid;
    if (this.dom.finalUidVal) this.dom.finalUidVal.textContent = this.playerUid;
  };

  NaiguaRunGame.prototype._loadRecords = function () {
    var fallback = { bestDistance: 0, totalPearls: 0, bestSwarm: 1 };
    try {
      if (!global.localStorage) return fallback;
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return {
        bestDistance: Math.max(0, Math.floor(Number(parsed.bestDistance) || 0)),
        totalPearls: Math.max(0, Math.floor(Number(parsed.totalPearls) || 0)),
        bestSwarm: Math.max(1, Math.floor(Number(parsed.bestSwarm) || 1))
      };
    } catch (e) {
      return fallback;
    }
  };

  NaiguaRunGame.prototype._saveRecords = function () {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.records));
      }
    } catch (e) {
      // 忽略无痕模式或存储受限错误
    }
  };

  NaiguaRunGame.prototype._syncRecordsUI = function () {
    if (this.dom.bestDistanceVal) this.dom.bestDistanceVal.textContent = this.records.bestDistance + 'm';
    if (this.dom.totalPearlsVal) this.dom.totalPearlsVal.textContent = String(this.records.totalPearls);
    if (this.dom.bestSwarmVal) this.dom.bestSwarmVal.textContent = this.records.bestSwarm + ' 只';
  };

  // ==================== 屏幕自适应缩放（电脑 / 手机 / 平板横竖屏） ====================
  NaiguaRunGame.prototype._bindViewportResize = function () {
    var self = this;
    var onResize = function () {
      self._scheduleResize();
    };
    var onOrient = function () {
      self.input.reset();
      self._scheduleResize();
      setTimeout(function () {
        self.resizeCanvas();
      }, 160);
      setTimeout(function () {
        self.resizeCanvas();
      }, 360);
    };

    global.addEventListener('resize', onResize);
    global.addEventListener('orientationchange', onOrient);
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', onResize);
    }
    if (global.screen && global.screen.orientation && global.screen.orientation.addEventListener) {
      global.screen.orientation.addEventListener('change', onOrient);
    }
  };

  NaiguaRunGame.prototype._scheduleResize = function () {
    var self = this;
    if (this._resizeRaf) return;
    this._resizeRaf = requestAnimationFrame(function () {
      self._resizeRaf = 0;
      self.resizeCanvas();
    });
  };

  NaiguaRunGame.prototype.resizeCanvas = function () {
    var canvas = this.dom.canvas;
    var frame = this.dom.canvasFrame;
    if (!canvas || !frame) return;

    var rect = frame.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    // 竖屏下提示条位于画布下方，预留其高度避免画布挤压溢出
    var hintH = 0;
    if (this.dom.playHint && global.getComputedStyle) {
      var hintStyle = global.getComputedStyle(this.dom.playHint);
      if (hintStyle && hintStyle.position === 'static' && !this.dom.playHint.classList.contains('hidden')) {
        hintH = (this.dom.playHint.offsetHeight || 28) + 10;
      }
    }

    var availW = Math.max(160, rect.width - 8);
    var availH = Math.max(90, rect.height - hintH - 8);
    var ratio = VIEW_W / VIEW_H;

    var dispW = availW;
    var dispH = dispW / ratio;
    if (dispH > availH) {
      dispH = availH;
      dispW = dispH * ratio;
    }

    canvas.style.width = Math.floor(dispW) + 'px';
    canvas.style.height = Math.floor(dispH) + 'px';

    if (this.startCover && this.state === 'menu') {
      this.startCover.resize();
    }
  };

  // ==================== UI 绑定与快捷键 ====================
  NaiguaRunGame.prototype._bindUI = function () {
    var self = this;

    this.dom.btnStartGame.addEventListener('click', function () {
      if (NR.Audio && NR.Audio.unlock) NR.Audio.unlock();
      self.startNewRun();
    });

    this.dom.btnMute.addEventListener('click', function () {
      self._toggleMute();
    });

    if (this.dom.btnStartMute) {
      this.dom.btnStartMute.addEventListener('click', function () {
        self._toggleMute();
      });
    }

    if (this.dom.btnOpenGuide && this.dom.guideModal) {
      this.dom.btnOpenGuide.addEventListener('click', function () {
        self.dom.guideModal.classList.remove('hidden');
      });
    }

    if (this.dom.btnCloseGuide && this.dom.guideModal) {
      this.dom.btnCloseGuide.addEventListener('click', function () {
        self.dom.guideModal.classList.add('hidden');
      });
    }

    if (this.dom.guideModal) {
      this.dom.guideModal.addEventListener('click', function (e) {
        if (e.target === self.dom.guideModal) {
          self.dom.guideModal.classList.add('hidden');
        }
      });
    }

    // 点击/触碰全屏封面上的奔跑奶蛙，触发趣味弹性小跳彩蛋
    if (this.dom.startCoverCanvas && this.startCover) {
      this.dom.startCoverCanvas.addEventListener('pointerdown', function (e) {
        if (self.state !== 'menu') return;
        self.startCover.triggerHeroHop(e.clientX, e.clientY);
      });
    }

    this.dom.btnPause.addEventListener('click', function () {
      self.togglePause();
    });

    this.dom.btnResume.addEventListener('click', function () {
      self.togglePause(false);
    });

    this.dom.btnPauseRestart.addEventListener('click', function () {
      if (NR.Audio && NR.Audio.unlock) NR.Audio.unlock();
      self.startNewRun();
    });

    this.dom.btnRetry.addEventListener('click', function () {
      if (NR.Audio && NR.Audio.unlock) NR.Audio.unlock();
      self.startNewRun();
    });

    this.dom.btnOverMenu.addEventListener('click', function () {
      self.openMenu();
    });

    if (this.dom.btnLocalBoard) {
      this.dom.btnLocalBoard.addEventListener('click', function () {
        if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
          global.PlayroomStore.openModal('naigua-run');
        }
      });
    }
  };

  NaiguaRunGame.prototype._bindHotkeys = function () {
    var self = this;
    global.addEventListener('keydown', function (e) {
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Escape' && self.state === 'menu' && self.dom.guideModal && !self.dom.guideModal.classList.contains('hidden')) {
        e.preventDefault();
        self.dom.guideModal.classList.add('hidden');
        return;
      }

      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (self.state === 'playing' || self.state === 'paused') {
          e.preventDefault();
          self.togglePause();
        }
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        self._toggleMute();
      } else if (e.code === 'KeyR' && self.state !== 'menu') {
        e.preventDefault();
        if (NR.Audio && NR.Audio.unlock) NR.Audio.unlock();
        self.startNewRun();
      } else if (e.code === 'Enter' && (self.state === 'menu' || self.state === 'gameOver')) {
        e.preventDefault();
        if (NR.Audio && NR.Audio.unlock) NR.Audio.unlock();
        self.startNewRun();
      }
    });
  };

  NaiguaRunGame.prototype._toggleMute = function () {
    var muted = NR.Audio ? NR.Audio.toggleMute() : false;
    var icon = muted ? '🔇' : '🔊';
    if (this.dom.btnMute) {
      this.dom.btnMute.textContent = icon;
      this.dom.btnMute.classList.toggle('active', muted);
    }
    if (this.dom.btnStartMute) {
      this.dom.btnStartMute.textContent = icon;
      this.dom.btnStartMute.classList.toggle('active', muted);
    }
  };

  // ==================== 游戏状态流转 ====================
  NaiguaRunGame.prototype.openMenu = function () {
    this.state = 'menu';
    if (NR.Audio && NR.Audio.setEasterRunnerLaugh) NR.Audio.setEasterRunnerLaugh(false);
    this.input.setEnabled(false);
    this.world.reset();
    this.swarm.reset();
    this.pearls = 0;
    this.vehiclesFlipped = 0;
    this._syncRecordsUI();
    this._syncModals();
    this._updateHud();
  };

  NaiguaRunGame.prototype.startNewRun = function () {
    if (NR.Audio && NR.Audio.setEasterRunnerLaugh) NR.Audio.setEasterRunnerLaugh(false);
    if (NR.Audio && NR.Audio.unlock) NR.Audio.unlock();
    this.world.reset();
    this.swarm.reset();
    this.pearls = 0;
    this.vehiclesFlipped = 0;
    this.runSpeed = P.BASE_SPEED || 315;
    this.toastTimer = 0;
    if (this.dom.toastBanner) this.dom.toastBanner.classList.add('hidden');

    this.state = 'playing';
    this.input.reset();
    this.input.setEnabled(true);
    this._syncModals();
    this._updateHud();
    this._showToast('奶黄大军出发！', '同化伙伴、推翻载具、冲向甜品奶酪小镇！', 1.8);
  };

  NaiguaRunGame.prototype.togglePause = function (forcePause) {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    var nextPaused = typeof forcePause === 'boolean' ? forcePause : this.state === 'playing';
    this.state = nextPaused ? 'paused' : 'playing';
    if (NR.Audio && NR.Audio.setEasterRunnerLaugh) {
      NR.Audio.setEasterRunnerLaugh(!nextPaused && this.swarm.hasEasterRunner());
    }
    this.input.setEnabled(!nextPaused);
    this.dom.btnPause.textContent = nextPaused ? '▶' : '⏸';
    this._syncModals();
  };

  NaiguaRunGame.prototype._triggerGameOver = function () {
    if (this.state === 'gameOver') return;
    this.state = 'gameOver';
    if (NR.Audio && NR.Audio.setEasterRunnerLaugh) NR.Audio.setEasterRunnerLaugh(false);
    this.input.setEnabled(false);

    var dist = Math.floor(this.world.getDistanceMeters());
    var maxSwarm = this.swarm.getMaxCount();
    var isNewRecord = dist > this.records.bestDistance;

    if (isNewRecord) this.records.bestDistance = dist;
    if (maxSwarm > this.records.bestSwarm) this.records.bestSwarm = maxSwarm;
    this.records.totalPearls += this.pearls;
    this._saveRecords();
    this._syncRecordsUI();
    this._syncUidUI();

    // 上报本局最远距离到《奶蛙快跑》前 10 排行榜
    var rankRes = null;
    if (global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function') {
      rankRes = global.PlayroomStore.submitScore('naigua-run', dist, {
        maxSwarm: maxSwarm,
        pearls: this.pearls,
        vehicles: this.vehiclesFlipped
      });
    }

    if (NR.Audio && NR.Audio.playGameOver) {
      NR.Audio.playGameOver();
    }

    if (this.dom.overBadge) {
      this.dom.overBadge.textContent = isNewRecord ? '★ NEW RECORD ★' : 'RUN COMPLETE';
    }
    if (this.dom.overTitle) {
      this.dom.overTitle.textContent = isNewRecord ? '刷新最远奔跑纪录！' : '奶蛙全员累趴啦！';
    }
    if (this.dom.overSub) {
      if (rankRes && rankRes.isTop10) {
        this.dom.overSub.textContent = '恭喜冲进前 10 榜单！当前位列第 ' + rankRes.rank + ' 名！';
      } else {
        this.dom.overSub.textContent = isNewRecord
          ? '奶黄大军创造了全新里程碑，太强啦！'
          : '喝杯珍珠奶茶回回血，再来挑战更远距离吧！';
      }
    }
    if (this.dom.finalDistanceVal) this.dom.finalDistanceVal.textContent = dist + 'm';
    if (this.dom.finalPearlsVal) this.dom.finalPearlsVal.textContent = String(this.pearls);
    if (this.dom.finalMaxSwarmVal) this.dom.finalMaxSwarmVal.textContent = maxSwarm + ' 只';
    if (this.dom.finalVehiclesVal) this.dom.finalVehiclesVal.textContent = this.vehiclesFlipped + ' 辆';
    if (this.dom.finalBestDistVal) this.dom.finalBestDistVal.textContent = this.records.bestDistance + 'm';
    if (this.dom.finalRankVal) {
      this.dom.finalRankVal.textContent =
        rankRes && rankRes.isTop10 ? '第 ' + rankRes.rank + ' 名 (TOP 10)' : '暂未进前 10';
    }

    this._syncModals();
    this._updateHud();
  };

  NaiguaRunGame.prototype._syncModals = function () {
    this.dom.startModal.classList.toggle('hidden', this.state !== 'menu');
    if (this.dom.guideModal && this.state !== 'menu') {
      this.dom.guideModal.classList.add('hidden');
    }
    this.dom.pauseModal.classList.toggle('hidden', this.state !== 'paused');
    this.dom.gameOverModal.classList.toggle('hidden', this.state !== 'gameOver');
    this.dom.btnPause.textContent = this.state === 'paused' ? '▶' : '⏸';
    if (this.startCover && this.state === 'menu') {
      this.startCover.resize();
    }
    this._scheduleResize();
  };

  NaiguaRunGame.prototype._showToast = function (title, sub, duration) {
    if (!this.dom.toastBanner) return;
    this.dom.toastTitle.textContent = title || '';
    this.dom.toastSub.textContent = sub || '';
    this.dom.toastBanner.classList.remove('hidden');
    this.toastTimer = duration || 2.0;
  };

  NaiguaRunGame.prototype._updateHud = function () {
    if (this.dom.hudSwarmCount) {
      this.dom.hudSwarmCount.textContent = '× ' + this.swarm.getCount();
    }
    if (this.dom.hudPearls) {
      this.dom.hudPearls.textContent = String(this.pearls);
    }
    if (this.dom.hudDistance) {
      this.dom.hudDistance.textContent = Math.floor(this.world.getDistanceMeters()) + 'm';
    }

    var tState = this.swarm.getTransformState();
    if (this.dom.hudTransformBox) {
      this.dom.hudTransformBox.classList.toggle('hidden', !tState.active);
      if (tState.active) {
        this.dom.hudTransformIcon.textContent = tState.icon || '✨';
        this.dom.hudTransformName.textContent = tState.name;
        this.dom.hudTransformTime.textContent = Math.max(0, tState.remaining).toFixed(1) + 's';
        this.dom.hudTransformBar.style.width = Math.round(tState.ratio * 100) + '%';
      }
    }
  };

  // ==================== 变身能力判定辅助 ====================
  NaiguaRunGame.prototype._canBreakVehicleByTransform = function () {
    if (this.swarm && typeof this.swarm.canCrushVehicles === 'function' && this.swarm.canCrushVehicles()) {
      return true;
    }
    var tid = this.swarm.transformId;
    return tid === 'ironhead' || tid === 'giant' || tid === 'ninja';
  };

  NaiguaRunGame.prototype._canDestroyTrapByTransform = function () {
    var tid = this.swarm.transformId;
    return tid === 'ironhead' || tid === 'giant' || tid === 'ninja';
  };

  // 解析脚下支撑面（路面 + 可踩踏的未翻覆载具车顶）
  NaiguaRunGame.prototype._resolveGroundY = function (screenX, prevFootY, entityW) {
    var bestY = this.world.getGroundYAt(screenX, prevFootY, entityW);

    // 处于普通/气球/飞碟形态且等效战力不足以推翻载具时，允许跳过并稳稳踩在车顶奔跑
    var canBreakByForm = this._canBreakVehicleByTransform();
    var vehiclePower = this.swarm.getEffectiveVehiclePower
      ? this.swarm.getEffectiveVehiclePower()
      : this.swarm.getCount();
    var halfW = (entityW || 32) * 0.32;

    for (var i = 0; i < this.world.vehicles.length; i++) {
      var veh = this.world.vehicles[i];
      if (veh.flipped || veh.destroyed) continue;
      if (canBreakByForm || vehiclePower >= veh.required) continue;

      if (screenX + halfW > veh.x + 8 && screenX - halfW < veh.x + veh.w - 8) {
        if (prevFootY != null && prevFootY <= veh.y + 18 && veh.y < bestY) {
          bestY = veh.y;
        }
      }
    }
    return bestY;
  };

  // ==================== 碰撞系统（70% 陷阱缩框 / 120% 收集与同伴扩框 / 载具人数门槛） ====================
  NaiguaRunGame.prototype._handleCollisions = function () {
    var units = this.swarm.getCollisionUnits();
    if (units.length === 0) return;

    var self = this;
    var memberLostCb = {
      onMemberLost: function (removed, reason) {
        self._onMemberLostFeedback(removed, reason);
      }
    };

    // 1. 收集珍珠（Hitbox 放大为 120%；队内有彩蛋「奔跑奶蛙」时按概率触发双倍珍珠）
    var doublePearlChance = this.swarm.getDoublePearlChance ? this.swarm.getDoublePearlChance() : 0;
    for (var p = this.world.pearls.length - 1; p >= 0; p--) {
      var pearl = this.world.pearls[p];
      if (pearl.collected) continue;
      var pearlBox = scaleBox(pearl, COLLECT_SCALE);

      for (var u1 = 0; u1 < units.length; u1++) {
        if (boxesOverlap(units[u1], pearlBox)) {
          pearl.collected = true;
          var isDouble = doublePearlChance > 0 && Math.random() < doublePearlChance;
          this.pearls += isDouble ? 2 : 1;
          this.world.spawnBurst(
            pearl.x + pearl.w * 0.5,
            pearl.y + pearl.h * 0.5,
            isDouble ? '#FBBF24' : '#FFD94A',
            isDouble ? 9 : 5
          );
          if (isDouble) {
            this.world.spawnPopText(pearl.x + pearl.w * 0.5, pearl.y - 10, '奔跑蛙 ×2珠!', '#F59E0B');
          }
          if (NR.Audio && NR.Audio.playPearl) NR.Audio.playPearl();
          break;
        }
      }
    }

    // 2. 同化路边 NPC（Hitbox 放大为 120%；偶遇彩蛋奔跑奶蛙触发专属金色欢呼提示）
    for (var n = this.world.npcs.length - 1; n >= 0; n--) {
      var npc = this.world.npcs[n];
      if (npc.collected) continue;
      var npcBox = scaleBox(npc, COLLECT_SCALE);

      for (var u2 = 0; u2 < units.length; u2++) {
        if (boxesOverlap(units[u2], npcBox)) {
          npc.collected = true;
          var added = this.swarm.addMember(npc.x, npc.y, npc.roleId, {
            onSwarmFullBonus: function () {
              self.pearls += npc.isEasterEgg ? 12 : 5;
            }
          });
          if (npc.isEasterEgg) {
            this.world.addShake(5);
            this.world.spawnBurst(npc.x + npc.w * 0.5, npc.y + npc.h * 0.5, '#FBBF24', 18);
            this.world.spawnPopText(
              npc.x + npc.w * 0.5,
              npc.y - 16,
              added ? '★彩蛋! 奔跑奶蛙入队!' : '★彩蛋满员 +12珠!',
              '#F59E0B'
            );
            this._showToast('★ 稀有彩蛋：奔跑奶蛙入队！', '全队提速 +6% · 撞车顶 2 只 · 珍珠概率双倍！', 2.2);
          } else {
            this.world.spawnBurst(npc.x + npc.w * 0.5, npc.y + npc.h * 0.5, '#6FD38A', 10);
            this.world.spawnPopText(
              npc.x + npc.w * 0.5,
              npc.y - 12,
              added ? '+1 ' + (npc.roleName || '伙伴') + '!' : '满员 +5珍珠!',
              '#22C55E'
            );
          }
          break;
        }
      }
    }

    // 3. 碰撞魔法奶茶问号箱（Hitbox 放大为 120%）
    for (var b = this.world.mysteryBoxes.length - 1; b >= 0; b--) {
      var box = this.world.mysteryBoxes[b];
      if (box.collected) continue;
      var boxHit = scaleBox(box, COLLECT_SCALE);

      for (var u3 = 0; u3 < units.length; u3++) {
        if (boxesOverlap(units[u3], boxHit)) {
          box.collected = true;
          var spec = this.swarm.activateTransform(null, {
            onTransformStart: function (trSpec) {
              self._showToast(trSpec.icon + ' ' + trSpec.name + '！', trSpec.desc, 2.3);
            }
          });
          this.world.addShake(7);
          this.world.spawnBurst(box.x + box.w * 0.5, box.y + box.h * 0.5, spec ? spec.color : '#E879F9', 18);
          this.world.spawnPopText(
            box.x + box.w * 0.5,
            box.y - 14,
            spec ? spec.icon + ' ' + spec.name + '!' : '魔法变身!',
            '#F472B6'
          );
          // 变身可能刚合体巨无霸，立即刷新本帧碰撞盒
          units = this.swarm.getCollisionUnits();
          break;
        }
      }
    }

    // 4. 5 级载具人数门槛判定（彩蛋奔跑奶蛙每只等效 2 只普通奶蛙）
    var canBreakByForm = this._canBreakVehicleByTransform();

    for (var v = 0; v < this.world.vehicles.length; v++) {
      var veh = this.world.vehicles[v];
      if (veh.flipped || veh.destroyed) continue;

      var vehBox = scaleBox(veh, VEHICLE_SCALE);
      var vehiclePower = this.swarm.getEffectiveVehiclePower
        ? this.swarm.getEffectiveVehiclePower()
        : this.swarm.getCount();
      var enoughToFlip = canBreakByForm || vehiclePower >= veh.required;

      if (enoughToFlip) {
        // 人数够或处于铁头/巨无霸/忍者状态：任意成员触碰直接推翻/劈开并给奖励！
        var triggeredFlip = false;
        for (var u4 = 0; u4 < units.length; u4++) {
          if (boxesOverlap(units[u4], vehBox)) {
            triggeredFlip = true;
            break;
          }
        }
        if (triggeredFlip) {
          var flipMode = canBreakByForm ? this.swarm.transformId : null;
          this._flipVehicleAndReward(veh, flipMode);
          units = this.swarm.getCollisionUnits();
        }
      } else {
        // 人数不够：正面撞到则物理阻挡往左推，被挤出左边界或压入险境即掉队淘汰
        for (var u5 = units.length - 1; u5 >= 0; u5--) {
          var unit = units[u5];
          if (unit.isGiant || !unit.member || !unit.member.alive) continue;
          var m = unit.member;
          if (!boxesOverlap(m, vehBox)) continue;

          // 若脚底正稳稳踩在车顶上，不触发正面阻挡
          if (m.y + m.h <= veh.y + 18) continue;

          // 正面阻挡：把队员顶在车头前并随载具左移
          m.x = Math.min(m.x, veh.x - m.w - 1);
          m.kickSquash(0.84, 1.16);

          if (!veh.warnedBlocked) {
            veh.warnedBlocked = true;
            this.world.spawnPopText(veh.x + veh.w * 0.5, veh.y - 36, '需 ' + veh.required + ' 只奶蛙!', '#F43F5E');
          }

          // 被载具顶到屏幕最左侧边缘：该名队员掉队淘汰
          if (m.x + m.w < 16) {
            this.swarm.removeMember(m, 'vehicle_block', memberLostCb);
            units = this.swarm.getCollisionUnits();
          }
        }
      }
    }

    // 5. 致命陷阱碰撞判定（Hitbox 严格缩小为 70%，容错爽快）
    units = this.swarm.getCollisionUnits();
    var canDestroyTrap = this._canDestroyTrapByTransform();

    for (var t = this.world.traps.length - 1; t >= 0; t--) {
      var tr = this.world.traps[t];
      if (!tr || tr.removed || tr.destroyed) continue;
      if (tr.kind === 'goose' && tr.state === 'warning') continue; // 预警阶段不判定伤害

      var trapBox = scaleBox(tr, TRAP_SCALE);

      for (var u6 = units.length - 1; u6 >= 0; u6--) {
        var uTrap = units[u6];
        if (!uTrap.isGiant && (!uTrap.member || !uTrap.member.alive)) continue;
        if (!boxesOverlap(uTrap, trapBox)) continue;

        var tcx = tr.x + tr.w * 0.5;
        var tcy = tr.y + tr.h * 0.5;

        if (canDestroyTrap) {
          // 铁头 / 巨无霸 / 忍者：直接撞碎/劈碎陷阱并爆出珍珠
          tr.destroyed = true;
          tr.removed = true;
          if (this.swarm.transformId === 'ninja') {
            this.swarm.triggerNinjaSlashEffect(tcx, tcy);
          }
          this.world.spawnPearlsAt(tcx, tcy, 2);
          this.world.spawnBurst(tcx, tcy, '#FF7EA8', 12);
          this.world.spawnPopText(tcx, tr.y - 10, this.swarm.transformId === 'ninja' ? '斩碎 +2珠!' : '撞碎 +2珠!', '#34D399');
          this.world.addShake(5);
          if (NR.Audio && NR.Audio.playCrushTrap) NR.Audio.playCrushTrap();
          break;
        }

        if (uTrap.invulnerable) continue;

        // 普通队员撞上致命陷阱：淘汰该名队员，并引爆清除该陷阱避免 1 帧连带清屏
        tr.removed = true;
        this.world.spawnBurst(tcx, tcy, '#FF6B93', 14);
        this.world.addShake(6.5);
        this.swarm.removeMember(uTrap.member, tr.kind, memberLostCb);
        break;
      }
    }
  };

  NaiguaRunGame.prototype._flipVehicleAndReward = function (veh, transformMode) {
    if (!veh || veh.flipped || veh.destroyed) return;
    var mode = transformMode === true ? 'ninja' : (transformMode || null);
    var cx = veh.x + veh.w * 0.5;
    var cy = veh.y + veh.h * 0.5;

    this.world.flipVehicle(veh, this.runSpeed);
    this.vehiclesFlipped += 1;

    if (mode === 'ninja') {
      this.swarm.triggerNinjaSlashEffect(cx, cy);
    } else if (mode === 'giant') {
      this.world.spawnBurst(cx, cy, '#FDE047', 12);
    }

    if (NR.Audio && NR.Audio.playFlipVehicle) {
      NR.Audio.playFlipVehicle(veh.tier);
    }

    var reward = this.world.resolveVehicleReward(veh);
    var totalPearls = reward.pearls || 0;
    if (mode === 'giant') {
      totalPearls = Math.max(totalPearls, 5);
    }
    if (totalPearls > 0) {
      this.pearls += totalPearls;
      this.world.spawnPearlsAt(cx, cy - 16, Math.min(6, totalPearls));
    }

    var addedCount = 0;
    var fullBonusPearls = 0;
    var self = this;
    for (var i = 0; i < (reward.members || 0); i++) {
      var addedMember = this.swarm.addMember(cx + (i - 0.5) * 18, veh.y + 8, null, {
        onSwarmFullBonus: function () {
          self.pearls += 5;
          fullBonusPearls += 5;
        }
      });
      if (addedMember) addedCount += 1;
    }

    var prefix =
      mode === 'ninja'
        ? '劈开! '
        : mode === 'giant'
          ? '激光轰飞! '
          : mode === 'ironhead'
            ? '铁头撞翻! '
            : '推翻! ';

    var popLabel = reward.text || '';
    if (addedCount > 0) {
      popLabel = (veh.name ? veh.name + ' ' : '') + '+' + addedCount + '奶蛙!';
    } else if (fullBonusPearls > 0) {
      popLabel = (veh.name ? veh.name + ' ' : '') + '满员 +' + fullBonusPearls + '珍珠!';
    }

    this.world.spawnPopText(
      cx,
      veh.y - 22,
      prefix + popLabel,
      mode === 'giant' ? '#FDE047' : mode === 'ninja' ? '#34D399' : '#FFD94A'
    );
  };

  NaiguaRunGame.prototype._onMemberLostFeedback = function (removed, reason) {
    if (!removed) return;
    var fx = Math.max(28, removed.x + removed.w * 0.5);
    var fy = Math.min(VIEW_H - 36, removed.y + removed.h * 0.5);
    this.world.spawnBurst(fx, fy, reason === 'pit' ? '#FFF8E7' : '#FF7EA8', 10);

    var label =
      reason === 'pit'
        ? '掉坑啦!'
        : reason === 'vehicle_block'
          ? '掉队啦!'
          : '痛痛!';
    this.world.spawnPopText(fx, Math.max(48, fy - 18), label, '#FB7185');
  };

  // ==================== 固定步长模拟与渲染循环 ====================
  NaiguaRunGame.prototype._stepSimulation = function (dt) {
    this.timeSec += dt;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0 && this.dom.toastBanner) {
        this.dom.toastBanner.classList.add('hidden');
      }
    }

    if (this.state !== 'playing') return;

    var baseSpeed = Config.getRunSpeedByDistance
      ? Config.getRunSpeedByDistance(this.world.getDistanceMeters())
      : P.BASE_SPEED || 315;
    this.runSpeed = baseSpeed * this.swarm.getSpeedMultiplier();

    var inputFrame = this.input.sampleFrame();
    var self = this;

    // 1. 推进世界地形、视差、载具、陷阱与 800m 牛奶瀑布
    this.world.update(dt, this.runSpeed, this.swarm.getCount(), this.timeSec, {
      onThemeSwitch: function (theme, meters) {
        self._showToast('🥛 牛奶瀑布来袭！(' + meters + 'm)', '进入【' + theme.name + '】· ' + theme.subtitle, 2.5);
      }
    });

    // 2. 更新奶黄家族队列物理与 5 种变身技能
    this.swarm.update(
      dt,
      inputFrame,
      function (screenX, prevFootY, entityW) {
        return self._resolveGroundY(screenX, prevFootY, entityW);
      },
      {
        onMemberLost: function (removed, reason) {
          self._onMemberLostFeedback(removed, reason);
        },
        onMemberAdded: function (m) {
          self.world.spawnBurst(m.x + m.w * 0.5, m.y + m.h * 0.5, '#A7F3D0', 8);
        },
        onGiantStep: function (gx, gy, intensity) {
          self.world.addShake(7.5 * (intensity || 0.6));
          self.world.spawnBurst(gx, gy, '#FFE599', 8);
        },
        onLaserConvert: function (target, px, py) {
          self.world.spawnBurst(px, py, '#FDE047', 10);
          self.world.spawnPopText(px, py - 14, '激光变珍珠!', '#FDE047');
        },
        onNinjaSlash: function (target, sx, sy) {
          self.world.spawnBurst(sx, sy, '#34D399', 10);
          self.world.spawnPopText(sx, sy - 14, '荷叶斩!', '#34D399');
        },
        onTransformDestroyVehicle: function (veh, mode) {
          self._flipVehicleAndReward(veh, mode);
        },
        onTransformEnd: function (spec) {
          self._showToast(spec.name + ' 结束', '继续向前冲刺！', 1.2);
        }
      },
      this.world
    );

    // 3. 碰撞检测与全灭判定
    if (this.swarm.getCount() > 0) {
      this._handleCollisions();
    }

    if (this.swarm.getCount() <= 0) {
      this._triggerGameOver();
      return;
    }

    // 同步彩蛋「奔跑奶蛙」单轨循环狂笑（队伍有 >=1 只即播，全灭/归零/暂停/重开立即停止复位）
    if (NR.Audio && NR.Audio.setEasterRunnerLaugh) {
      NR.Audio.setEasterRunnerLaugh(this.state === 'playing' && this.swarm.hasEasterRunner());
    }

    this._updateHud();
  };

  NaiguaRunGame.prototype._render = function () {
    var ctx = this.ctx;
    var shake = this.world.getShakeOffset();

    ctx.save();
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);

    // 1. 3 层视差背景（含瀑布分屏切换）
    this.world.drawBackground(ctx, this.timeSec);

    // 2. 震屏后的世界路面、收集物、载具、陷阱（传入等效载具战力，使彩蛋奔跑奶蛙实时点亮绿色可撞徽章）
    ctx.translate(shake.x, shake.y);
    var effectivePower = this.swarm.getEffectiveVehiclePower
      ? this.swarm.getEffectiveVehiclePower()
      : this.swarm.getCount();
    this.world.drawWorld(
      ctx,
      this.timeSec,
      effectivePower,
      this._canBreakVehicleByTransform()
    );

    // 3. 奶黄家族大军（含弹性形变、领头皇冠与 5 种变身视觉）
    this.swarm.draw(ctx, this.timeSec);

    // 4. 前景粒子、飘字与 800m 牛奶瀑布幕布
    this.world.drawForeground(ctx, this.timeSec);
    ctx.restore();

    // 5. 菜单界面：全屏动态街机封面 + 说明弹窗内的奔跑奶蛙预览
    if (this.state === 'menu') {
      if (this.startCover) {
        this.startCover.render();
      }
      var guideVisible = !this.dom.guideModal || !this.dom.guideModal.classList.contains('hidden');
      if (guideVisible && this.showcaseCtx && NR.Assets && NR.Assets.drawRunnerNaigua) {
        var sctx = this.showcaseCtx;
        var sw = this.dom.runnerShowcaseCanvas.width || 96;
        var sh = this.dom.runnerShowcaseCanvas.height || 96;
        sctx.clearRect(0, 0, sw, sh);
        NR.Assets.drawRunnerNaigua(sctx, 14, 14, sw - 28, sh - 22, this.timeSec * 14, {
          inAir: false,
          drawShadow: true,
          showAura: true
        });
      }
    }
  };

  NaiguaRunGame.prototype._loop = function (now) {
    var rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    var frameDt = Math.min(MAX_FRAME_DT, Math.max(0, rawDt));

    if (this.state === 'menu') {
      // 首页全屏动态街机封面动画驱动
      this.timeSec += frameDt;
      if (this.startCover) {
        this.startCover.update(frameDt);
      }
    } else if (this.state === 'playing') {
      this.accumulator += frameDt;
      while (this.accumulator >= FIXED_DT) {
        this._stepSimulation(FIXED_DT);
        this.accumulator -= FIXED_DT;
        if (this.state !== 'playing') {
          this.accumulator = 0;
          break;
        }
      }
    }

    this._render();
    requestAnimationFrame(this._boundLoop);
  };

  global.addEventListener('DOMContentLoaded', function () {
    NR.game = new NaiguaRunGame();
  });
})(window);
