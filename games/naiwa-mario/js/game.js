(function (global) {
  'use strict';

  var NM = (global.NaiwaMario = global.NaiwaMario || {});

  var VIEW_W = 960;
  var VIEW_H = 540;
  var FIXED_DT = 1 / 60;
  var MAX_FRAME_DT = 0.05;
  var MIN_RENDER_INTERVAL_MS = 15.5;
  var UNLOCK_STORAGE_KEY = 'naiwa_mario_unlocked_level_v1';
  var CLEARED_STORAGE_KEY = 'naiwa_mario_cleared_levels_v1';
  var COIN_PICKUP_UPWARD_EXTRA = 22;
  var COIN_PICKUP_SIDE_EXTRA = 12;
  var COIN_PICKUP_DOWN_EXTRA = 6;
  var SCROLLABLE_UI_SELECTOR =
    '#startModal, .poster-modal, .poster-bottom-dock, #levelPicker, .level-picker, .start-scroll-body, .modal-card, .modal-backdrop:not(.hidden)';

  function isScrollableUiTarget(target) {
    if (!target || typeof target.closest !== 'function') return false;
    return !!target.closest(SCROLLABLE_UI_SELECTOR);
  }

  function loadUnlockedLevel() {
    var maxLv = NM.Levels && NM.Levels.COUNT ? NM.Levels.COUNT : 7;
    try {
      if (global.localStorage) {
        var raw = global.localStorage.getItem(UNLOCK_STORAGE_KEY);
        var parsed = parseInt(raw, 10);
        if (isFinite(parsed) && parsed >= 1) {
          return Math.max(1, Math.min(maxLv, parsed));
        }
      }
    } catch (e) {}
    return 1;
  }

  function saveUnlockedLevel(levelNum) {
    var maxLv = NM.Levels && NM.Levels.COUNT ? NM.Levels.COUNT : 7;
    var safe = Math.max(1, Math.min(maxLv, Math.floor(levelNum) || 1));
    try {
      if (global.localStorage) {
        global.localStorage.setItem(UNLOCK_STORAGE_KEY, String(safe));
      }
    } catch (e) {}
    return safe;
  }

  function loadClearedLevels(legacyUnlockedLevel) {
    var total = NM.Levels && NM.Levels.COUNT ? NM.Levels.COUNT : 7;
    var map = Object.create(null);
    var legacy = Math.max(1, Math.min(total, parseInt(legacyUnlockedLevel, 10) || 1));
    for (var i = 0; i < legacy - 1; i++) {
      map[i] = true;
    }
    try {
      if (global.localStorage) {
        var raw = global.localStorage.getItem(CLEARED_STORAGE_KEY);
        if (raw) {
          var arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            for (var j = 0; j < arr.length; j++) {
              var idx = parseInt(arr[j], 10);
              if (isFinite(idx) && idx >= 0 && idx < total) {
                map[idx] = true;
              }
            }
          }
        }
      }
    } catch (e) {}
    return map;
  }

  function saveClearedLevels(clearedMap) {
    var total = NM.Levels && NM.Levels.COUNT ? NM.Levels.COUNT : 7;
    var list = [];
    for (var i = 0; i < total; i++) {
      if (clearedMap && clearedMap[i]) list.push(i);
    }
    try {
      if (global.localStorage) {
        global.localStorage.setItem(CLEARED_STORAGE_KEY, JSON.stringify(list));
      }
    } catch (e) {}
    return list;
  }

  function unlockLaughAudio() {
    if (global.NaiwaLaughAudio && typeof global.NaiwaLaughAudio.unlock === 'function') {
      try {
        global.NaiwaLaughAudio.unlock();
      } catch (e) {}
    }
  }

  function playLaughAudio() {
    if (global.NaiwaLaughAudio && typeof global.NaiwaLaughAudio.play === 'function') {
      try {
        global.NaiwaLaughAudio.play();
      } catch (e) {}
    }
  }

  function stopLaughAudio() {
    if (global.NaiwaLaughAudio && typeof global.NaiwaLaughAudio.stop === 'function') {
      try {
        global.NaiwaLaughAudio.stop();
      } catch (e) {}
    }
  }

  function aabbOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function padScore(n) {
    var s = String(Math.max(0, Math.floor(n)));
    while (s.length < 6) s = '0' + s;
    return s;
  }

  // ==================== 瓦片碰撞接缝防卡加固（防地面砖块接缝卡脚与侧墙误吸） ====================
  function installTileCollisionGuard() {
    if (!NM.Player || NM.Player._tileCollisionGuarded) return;
    NM.Player._tileCollisionGuarded = true;

    var proto = NM.Player.prototype;

    proto._moveAndCollideX = function (dt, level, cb) {
      var ts = level.tileSize;
      this.x += this.vx * dt;

      // 脚底离地 4px 采样，既杜绝地面砖块接缝卡脚，又不留过大盲区导致斜擦嵌入侧墙
      var minRow = Math.floor((this.y + 4) / ts);
      var maxRow = Math.floor((this.y + this.h - 4) / ts);
      if (maxRow < minRow) maxRow = minRow;

      if (this.vx > 0) {
        var rightCol = Math.floor((this.x + this.w) / ts);
        var hitSolid = false;
        for (var r = minRow; r <= maxRow; r++) {
          if (!level.isSolid(rightCol, r)) continue;
          var tile = level.getTile(rightCol, r);
          if (this.isDashing() && tile && tile.type === 'cracked' && cb.onHitBlock) {
            var broken = cb.onHitBlock(rightCol, r, 'side');
            if (broken) {
              this.triggerSquash(0.84, 1.18, -22);
              continue;
            }
          }
          hitSolid = true;
          if (this.isDashing() && tile && tile.type === 'qblock' && cb.onHitBlock) {
            cb.onHitBlock(rightCol, r, 'side');
          }
        }
        if (hitSolid) {
          this.x = rightCol * ts - this.w - 0.05;
          if (this.isDashing()) {
            this.dashTimer = 0;
            this.vx = -120;
            if (this.vy < -140) this.vy = -140;
            this.triggerSquash(0.76, 1.24, -26);
            if (NM.Audio) NM.Audio.playDuang(0.95);
          } else {
            this.vx = 0;
          }
        }
      } else if (this.vx < 0) {
        var leftCol = Math.floor(this.x / ts);
        var hitSolidL = false;
        for (var r2 = minRow; r2 <= maxRow; r2++) {
          if (!level.isSolid(leftCol, r2)) continue;
          var tileL = level.getTile(leftCol, r2);
          if (this.isDashing() && tileL && tileL.type === 'cracked' && cb.onHitBlock) {
            var brokenL = cb.onHitBlock(leftCol, r2, 'side');
            if (brokenL) {
              this.triggerSquash(0.84, 1.18, 22);
              continue;
            }
          }
          hitSolidL = true;
          if (this.isDashing() && tileL && tileL.type === 'qblock' && cb.onHitBlock) {
            cb.onHitBlock(leftCol, r2, 'side');
          }
        }
        if (hitSolidL) {
          this.x = (leftCol + 1) * ts + 0.05;
          if (this.isDashing()) {
            this.dashTimer = 0;
            this.vx = 120;
            if (this.vy < -140) this.vy = -140;
            this.triggerSquash(0.76, 1.24, 26);
            if (NM.Audio) NM.Audio.playDuang(0.95);
          } else {
            this.vx = 0;
          }
        }
      } else {
        // 静止或随移动平台平移时若轻微嵌入两侧实心墙体，主动水平脱困
        var stillLeftCol = Math.floor((this.x + 1) / ts);
        var stillRightCol = Math.floor((this.x + this.w - 1) / ts);
        for (var r3 = minRow; r3 <= maxRow; r3++) {
          if (level.isSolid(stillRightCol, r3) && !level.isSolid(stillRightCol - 1, r3)) {
            var overlapR = this.x + this.w - stillRightCol * ts;
            if (overlapR > 0 && overlapR <= 10) {
              this.x = stillRightCol * ts - this.w - 0.05;
              break;
            }
          }
          if (level.isSolid(stillLeftCol, r3) && !level.isSolid(stillLeftCol + 1, r3)) {
            var overlapL = (stillLeftCol + 1) * ts - this.x;
            if (overlapL > 0 && overlapL <= 10) {
              this.x = (stillLeftCol + 1) * ts + 0.05;
              break;
            }
          }
        }
      }

      if (this.x < 0) {
        this.x = 0;
        this.vx = 0;
      } else if (this.x + this.w > level.width) {
        this.x = level.width - this.w;
        this.vx = 0;
      }
    };

    proto._moveAndCollideY = function (dt, level, cb) {
      var ts = level.tileSize;
      var prevBottom = this.y + this.h;
      this.y += this.vy * dt;
      this.onGround = false;
      this.standingPlatform = null;

      // 统一 3px 水平脚宽容差，消除原 5px 与 2px 采样差引起的侧墙卡脚/边缘失灵
      var minCol = Math.floor((this.x + 3) / ts);
      var maxCol = Math.floor((this.x + this.w - 3) / ts);
      if (maxCol < minCol) {
        var midCol = Math.floor((this.x + this.w * 0.5) / ts);
        minCol = midCol;
        maxCol = midCol;
      }

      if (this.vy >= 0) {
        var curBottom = this.y + this.h;
        var startRow = Math.max(0, Math.floor(prevBottom / ts));
        var endRow = Math.floor(curBottom / ts);
        var hitRow = -1;

        for (var r = startRow; r <= endRow; r++) {
          var rowTop = r * ts;
          // 仅把“上一帧脚底在其上沿附近”且上方非实心墙的砖面视为可落脚地面，防高速穿地与侧墙误吸
          if (prevBottom > rowTop + 10) continue;
          for (var c = minCol; c <= maxCol; c++) {
            if (level.isSolid(c, r) && !level.isSolid(c, r - 1)) {
              hitRow = r;
              break;
            }
          }
          if (hitRow !== -1) break;
        }

        if (hitRow !== -1) {
          this.y = hitRow * ts - this.h - 0.05;
          this.vy = 0;
          this.onGround = true;
        }

        if (!this.onGround && level.movingPlatforms) {
          for (var i = 0; i < level.movingPlatforms.length; i++) {
            var p = level.movingPlatforms[i];
            var overlapX = this.x + this.w - 3 > p.x && this.x + 3 < p.x + p.w;
            if (overlapX && prevBottom <= p.prevY + 14 && curBottom >= p.y - 2) {
              this.y = p.y - this.h - 0.05;
              this.vy = 0;
              this.onGround = true;
              this.standingPlatform = p;
              break;
            }
          }
        }
      } else if (this.vy < 0) {
        var topRow = Math.floor(this.y / ts);
        var hitCols = [];
        for (var c2 = minCol; c2 <= maxCol; c2++) {
          if (level.isSolid(c2, topRow)) {
            hitCols.push(c2);
          }
        }
        if (hitCols.length > 0) {
          // 顶砖时若玩家头顶仅轻微擦过砖块边角（<= 9px），自动侧向轻推顺滑绕过
          if (hitCols.length === 1 && !this.isDashing() && this.slamState === 'none') {
            var onlyCol = hitCols[0];
            var tileLeft = onlyCol * ts;
            var tileRight = tileLeft + ts;
            var penRight = this.x + this.w - tileLeft;
            var penLeft = tileRight - this.x;
            if (penRight > 0 && penRight <= 9 && !level.isSolid(onlyCol - 1, topRow)) {
              this.x = tileLeft - this.w - 0.05;
              return;
            }
            if (penLeft > 0 && penLeft <= 9 && !level.isSolid(onlyCol + 1, topRow)) {
              this.x = tileRight + 0.05;
              return;
            }
          }

          this.y = (topRow + 1) * ts + 0.05;
          this.vy = 35;
          this.triggerSquash(1.18, 0.84, 15);

          var centerX = this.x + this.w * 0.5;
          var bestCol = hitCols[0];
          var bestDist = Infinity;
          for (var k = 0; k < hitCols.length; k++) {
            var dist = Math.abs((hitCols[k] + 0.5) * ts - centerX);
            if (dist < bestDist) {
              bestDist = dist;
              bestCol = hitCols[k];
            }
          }
          if (cb.onHitBlock) {
            cb.onHitBlock(bestCol, topRow, 'bottom');
          }
        }
      }
    };

    // 接缝防卡安全网：严格限定仅识别暴露顶面且严禁拉回起跳中的角色（vy < 0）
    proto._nudgeOutOfSolidSeams = function (level) {
      if (this.vy < 0 || this.standingPlatform) return;
      var ts = level.tileSize;
      var footBottom = this.y + this.h;
      var footRow = Math.floor((footBottom + 1.5) / ts);
      var rowTop = footRow * ts;
      if (footBottom < rowTop - 1.5 || footBottom > rowTop + 6) return;

      var minC = Math.floor((this.x + 3) / ts);
      var maxC = Math.floor((this.x + this.w - 3) / ts);
      if (maxC < minC) {
        var midC = Math.floor((this.x + this.w * 0.5) / ts);
        minC = midC;
        maxC = midC;
      }

      for (var c = minC; c <= maxC; c++) {
        if (level.isSolid(c, footRow) && !level.isSolid(c, footRow - 1)) {
          this.y = rowTop - this.h - 0.05;
          this.vy = 0;
          this.onGround = true;
          break;
        }
      }
    };
  }

  // ==================== 键盘 + 多指触屏统一输入管理 ====================
  function InputController() {
    this.keyDown = Object.create(null);
    this.touchCounts = {
      left: 0,
      right: 0,
      down: 0,
      dash: 0,
      jump: 0
    };
    this.prevActions = {
      jump: false,
      dash: false,
      down: false
    };
    this.activeTouches = Object.create(null); // touch.identifier -> { action, el }
    this.mouseActive = null; // { action, el }，用于电脑鼠标测试虚拟按键
    this.lastTouchTime = 0;
    this.touchButtons = [];
    this.touchEnabled = false;
    this.touchRoot = null;

    this._bindKeyboard();
  }

  InputController.prototype._bindKeyboard = function () {
    var self = this;
    global.addEventListener('keydown', function (e) {
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      var code = e.code;
      if (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        e.preventDefault();
      }
      self.keyDown[code] = true;
    });

    global.addEventListener('keyup', function (e) {
      self.keyDown[e.code] = false;
    });

    global.addEventListener('blur', function () {
      self.reset();
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) self.reset();
      });
    }
  };

  InputController.prototype.detectTouchDevice = function () {
    return !!(
      'ontouchstart' in global ||
      (global.navigator && global.navigator.maxTouchPoints > 0) ||
      (global.matchMedia && global.matchMedia('(pointer: coarse)').matches)
    );
  };

  // 根据触点屏幕坐标精确查找命中的虚拟按键（含 4px 边缘舒适容差，滑出即刻松开）
  InputController.prototype._findButtonAtPoint = function (clientX, clientY) {
    var pad = 4;
    for (var i = 0; i < this.touchButtons.length; i++) {
      var item = this.touchButtons[i];
      var rect = item.el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (
        clientX >= rect.left - pad &&
        clientX <= rect.right + pad &&
        clientY >= rect.top - pad &&
        clientY <= rect.bottom + pad
      ) {
        return item;
      }
    }
    return null;
  };

  // 根据当前所有活跃的 touch.identifier 与鼠标状态重算按键计数与高亮，彻底杜绝卡键
  InputController.prototype._recomputeTouchState = function () {
    this.touchCounts.left = 0;
    this.touchCounts.right = 0;
    this.touchCounts.down = 0;
    this.touchCounts.dash = 0;
    this.touchCounts.jump = 0;

    for (var id in this.activeTouches) {
      if (Object.prototype.hasOwnProperty.call(this.activeTouches, id)) {
        var act = this.activeTouches[id].action;
        if (act && Object.prototype.hasOwnProperty.call(this.touchCounts, act)) {
          this.touchCounts[act]++;
        }
      }
    }

    if (this.mouseActive && Object.prototype.hasOwnProperty.call(this.touchCounts, this.mouseActive.action)) {
      this.touchCounts[this.mouseActive.action]++;
    }

    for (var i = 0; i < this.touchButtons.length; i++) {
      var item = this.touchButtons[i];
      item.el.classList.toggle('active', this.touchCounts[item.action] > 0);
    }
  };

  InputController.prototype.bindTouchDom = function (rootEl) {
    if (!rootEl || this.touchRoot) return;
    this.touchRoot = rootEl;
    var self = this;

    rootEl.addEventListener('contextmenu', function (e) {
      if (isScrollableUiTarget(e.target)) return;
      e.preventDefault();
    });

    var buttons = rootEl.querySelectorAll('.t-btn[data-action]');
    this.touchButtons = [];
    buttons.forEach(function (btn) {
      self.touchButtons.push({
        action: btn.getAttribute('data-action'),
        el: btn
      });
    });

    // 1. 原生多指 Touch Events（基于 touch.identifier 独立追踪每根手指；选关弹窗/可滚动列表内立刻放行）
    rootEl.addEventListener(
      'touchstart',
      function (e) {
        if (isScrollableUiTarget(e.target)) return;
        if (!self.touchEnabled || rootEl.classList.contains('hidden')) return;
        self.lastTouchTime = Date.now();
        if (NM.Audio) NM.Audio.ensure();
        unlockLaughAudio();
        var handled = false;
        for (var i = 0; i < e.changedTouches.length; i++) {
          var t = e.changedTouches[i];
          var hit = self._findButtonAtPoint(t.clientX, t.clientY);
          if (hit) {
            self.activeTouches[t.identifier] = hit;
            handled = true;
          }
        }
        if (handled) {
          e.preventDefault();
          self._recomputeTouchState();
        }
      },
      { passive: false }
    );

    rootEl.addEventListener(
      'touchmove',
      function (e) {
        if (isScrollableUiTarget(e.target)) return;
        if (!self.touchEnabled || rootEl.classList.contains('hidden')) return;
        self.lastTouchTime = Date.now();
        var changed = false;
        for (var i = 0; i < e.changedTouches.length; i++) {
          var t = e.changedTouches[i];
          var prev = self.activeTouches[t.identifier];
          var hit = self._findButtonAtPoint(t.clientX, t.clientY);

          if (prev) {
            changed = true;
            if (!hit) {
              // 手指滑出按钮边缘：立刻松开，防止卡键
              delete self.activeTouches[t.identifier];
            } else if (hit.action !== prev.action) {
              // 仅在左/右方向键间平滑滑切，防止右手误触其他功能键
              var isDirSwitch =
                (prev.action === 'left' || prev.action === 'right') &&
                (hit.action === 'left' || hit.action === 'right');
              if (isDirSwitch) {
                self.activeTouches[t.identifier] = hit;
              } else {
                delete self.activeTouches[t.identifier];
              }
            }
          }
        }
        if (changed) {
          e.preventDefault();
          self._recomputeTouchState();
        }
      },
      { passive: false }
    );

    var handleTouchEnd = function (e) {
      if (isScrollableUiTarget(e.target)) return;
      self.lastTouchTime = Date.now();
      var changed = false;
      for (var i = 0; i < e.changedTouches.length; i++) {
        var tid = e.changedTouches[i].identifier;
        if (self.activeTouches[tid]) {
          delete self.activeTouches[tid];
          changed = true;
        }
      }

      // 兜底核对当前屏幕上仍存在的手指，清理任何残留 identifier
      var liveIds = Object.create(null);
      for (var j = 0; j < e.touches.length; j++) {
        liveIds[e.touches[j].identifier] = true;
      }
      for (var id in self.activeTouches) {
        if (Object.prototype.hasOwnProperty.call(self.activeTouches, id) && !liveIds[id]) {
          delete self.activeTouches[id];
          changed = true;
        }
      }

      if (changed) {
        e.preventDefault();
        self._recomputeTouchState();
      }
    };

    rootEl.addEventListener('touchend', handleTouchEnd, { passive: false });
    rootEl.addEventListener('touchcancel', handleTouchEnd, { passive: false });

    // 2. 桌面鼠标点按兼容（方便在电脑上点开“🕹 触控”预览调试）
    this.touchButtons.forEach(function (item) {
      item.el.addEventListener('mousedown', function (e) {
        if (Date.now() - self.lastTouchTime < 500) return;
        e.preventDefault();
        if (NM.Audio) NM.Audio.ensure();
        self.mouseActive = item;
        self._recomputeTouchState();
      });
    });

    global.addEventListener('mousemove', function (e) {
      if (!self.mouseActive) return;
      var hit = self._findButtonAtPoint(e.clientX, e.clientY);
      if (!hit || hit.action !== self.mouseActive.action) {
        self.mouseActive = null;
        self._recomputeTouchState();
      }
    });

    global.addEventListener('mouseup', function () {
      if (!self.mouseActive) return;
      self.mouseActive = null;
      self._recomputeTouchState();
    });
  };

  InputController.prototype.setTouchEnabled = function (flag) {
    this.touchEnabled = !!flag;
    if (document.body) {
      document.body.classList.toggle('touch-enabled', this.touchEnabled);
    }
  };

  InputController.prototype.setTouchVisible = function (visible) {
    if (!this.touchRoot) return;
    var show = this.touchEnabled && !!visible;
    this.touchRoot.classList.toggle('hidden', !show);
    if (!show) this.resetTouch();
  };

  InputController.prototype.resetTouch = function () {
    this.activeTouches = Object.create(null);
    this.mouseActive = null;
    this._recomputeTouchState();
  };

  InputController.prototype.reset = function () {
    this.keyDown = Object.create(null);
    this.resetTouch();
    this.prevActions.jump = false;
    this.prevActions.dash = false;
    this.prevActions.down = false;
  };

  InputController.prototype.sampleFrame = function () {
    var k = this.keyDown;
    var t = this.touchCounts;

    var left = !!(k.KeyA || k.ArrowLeft || t.left > 0);
    var right = !!(k.KeyD || k.ArrowRight || t.right > 0);
    var jumpHeld = !!(k.Space || k.KeyW || k.ArrowUp || k.KeyK || t.jump > 0);
    var dashHeld = !!(k.KeyJ || k.ShiftLeft || k.ShiftRight || k.KeyX || t.dash > 0);
    var downHeld = !!(k.KeyS || k.ArrowDown || t.down > 0);

    var frame = {
      left: left,
      right: right,
      jumpHeld: jumpHeld,
      jumpPressed: jumpHeld && !this.prevActions.jump,
      dashPressed: dashHeld && !this.prevActions.dash,
      downPressed: downHeld && !this.prevActions.down
    };

    this.prevActions.jump = jumpHeld;
    this.prevActions.dash = dashHeld;
    this.prevActions.down = downHeld;
    return frame;
  };

  // ==================== 主游戏控制器 ====================
  function NaiwaGame() {
    installTileCollisionGuard();
    this._cacheDom();
    this.ctx = this.dom.canvas.getContext('2d');
    this.input = new InputController();
    this.effects = new NM.Entities.EffectsSystem();
    this.pipeSpawner = NM.Entities.PipeSpawner ? new NM.Entities.PipeSpawner() : null;

    this.unlockedLevel = loadUnlockedLevel();
    this.clearedLevels = loadClearedLevels(this.unlockedLevel);
    this.selectedLevel = 0;
    this.levelIndex = 0;
    this.level = null;
    this.player = null;
    this.enemies = [];
    this.powerups = [];
    this._laughPlayedForClear = false;

    // 进度与状态
    this.state = 'menu'; // menu | playing | paused | respawning | clearing | stageClear | gameOver
    this.score = 0;
    this._stageStartScore = 0;
    this.coins = 0;
    this.lives = 3;
    this.flagBonus = 0;

    this.camX = 0;
    this.timeSec = 0;
    this.runElapsedSec = 0;
    this.respawnTimer = 0;
    this.clearTimer = 0;
    this.bannerTimer = 0;

    this.lastFrameTime = performance.now();
    this.lastRenderMs = 0;
    this.accumulator = 0;
    this._rafId = 0;
    this._pagePaused = false;
    this._boundLoop = this._loop.bind(this);

    this._initTouch();
    this._bindLaughAudioUnlock();
    this._enableModalTouchScroll();
    this._bindUI();
    this._renderLevelPicker();
    this._bindHotkeys();
    this._bindViewportResize();
    this._bindVisibilityPause();

    // 加载预览关卡作为开始菜单后的生动背景
    this._loadLevel(this.selectedLevel, true);
    this.state = 'menu';
    this._syncModals();
    this._scheduleResize();
    this._rafId = requestAnimationFrame(this._boundLoop);
  }

  NaiwaGame.prototype._cacheDom = function () {
    var $ = function (id) {
      return document.getElementById(id);
    };
    this.dom = {
      canvas: $('gameCanvas'),
      canvasFrame: $('canvasFrame'),
      hudLevel: $('hudLevel'),
      hudScore: $('hudScore'),
      hudCoins: $('hudCoins'),
      hudLives: $('hudLives'),
      buffShield: $('buffShield'),
      buffBubble: $('buffBubble'),

      btnTouchToggle: $('btnTouchToggle'),
      btnMute: $('btnMute'),
      btnPause: $('btnPause'),
      btnRestart: $('btnRestart'),

      stageBanner: $('stageBanner'),
      stageBannerTitle: $('stageBannerTitle'),
      stageBannerSub: $('stageBannerSub'),

      startModal: $('startModal'),
      levelPicker: $('levelPicker'),
      btnStartGame: $('btnStartGame'),

      pauseModal: $('pauseModal'),
      btnResume: $('btnResume'),
      btnPauseRestart: $('btnPauseRestart'),
      btnPauseMenu: $('btnPauseMenu'),

      clearModal: $('clearModal'),
      clearTitle: $('clearTitle'),
      clearScore: $('clearScore'),
      clearCoins: $('clearCoins'),
      clearFlagBonus: $('clearFlagBonus'),
      btnNextLevel: $('btnNextLevel'),
      btnClearReplay: $('btnClearReplay'),

      gameOverModal: $('gameOverModal'),
      gameOverBadge: $('gameOverBadge'),
      gameOverTitle: $('gameOverTitle'),
      gameOverSub: $('gameOverSub'),
      finalScoreVal: $('finalScoreVal'),
      finalCoinsVal: $('finalCoinsVal'),
      btnRetry: $('btnRetry'),
      btnOverMenu: $('btnOverMenu'),
      btnBoardStart: $('btnBoardStart'),
      btnBoardOver: $('btnBoardOver'),

      touchControls: $('touchControls'),
      touchSlamBtn: document.querySelector('#touchControls .t-slam'),
      touchSlamSub: document.querySelector('#touchControls .t-slam .t-sub'),
      touchDashBtn: document.querySelector('#touchControls .t-dash'),
      touchDashSub: document.querySelector('#touchControls .t-dash .t-sub')
    };
  };

  NaiwaGame.prototype._bindLaughAudioUnlock = function () {
    if (this._laughUnlockBound) return;
    this._laughUnlockBound = true;
    var done = false;
    var onFirstGesture = function () {
      if (done) return;
      done = true;
      unlockLaughAudio();
    };
    var events = ['pointerdown', 'touchstart', 'mousedown', 'click', 'keydown'];
    for (var i = 0; i < events.length; i++) {
      global.addEventListener(events[i], onFirstGesture, { once: true, capture: true, passive: true });
    }
  };

  // 解封选关弹窗与滚动列表在移动端的原生触摸滑动（兼容全局 * { touch-action: none }）
  NaiwaGame.prototype._enableModalTouchScroll = function () {
    var startModal = this.dom.startModal;
    var picker = this.dom.levelPicker;

    if (startModal) {
      startModal.style.touchAction = 'pan-y';
      startModal.style.overflowY = 'auto';
      startModal.style.webkitOverflowScrolling = 'touch';
      startModal.style.overscrollBehavior = 'contain';

      var dock = startModal.querySelector('.poster-bottom-dock');
      if (dock) {
        dock.style.touchAction = 'pan-y';
        dock.style.overflow = 'visible';
      }
      var scrollBody = startModal.querySelector('.start-scroll-body');
      if (scrollBody) {
        scrollBody.style.touchAction = 'pan-y';
        scrollBody.style.overflowY = 'auto';
        scrollBody.style.webkitOverflowScrolling = 'touch';
        scrollBody.style.overscrollBehavior = 'contain';
      }
      var topBar = startModal.querySelector('.poster-top-bar');
      if (topBar) {
        topBar.style.touchAction = 'pan-y';
      }
    }

    if (picker) {
      picker.style.touchAction = 'pan-y';
      picker.style.overflowY = 'auto';
      picker.style.overflowX = 'hidden';
      picker.style.webkitOverflowScrolling = 'touch';
      picker.style.overscrollBehavior = 'contain';
      var btns = picker.querySelectorAll('.level-btn');
      btns.forEach(function (btn) {
        btn.style.touchAction = 'pan-y';
        var kids = btn.querySelectorAll('*');
        kids.forEach(function (el) {
          el.style.touchAction = 'pan-y';
        });
      });
    }

    var modalCards = document.querySelectorAll('.modal-card');
    modalCards.forEach(function (card) {
      card.style.touchAction = 'pan-y';
      card.style.webkitOverflowScrolling = 'touch';
    });
  };

  // 全关卡自由直选：所有合法关卡均开放进入，不再做逐关硬锁
  NaiwaGame.prototype.isLevelUnlocked = function (idx) {
    var total = NM.Levels && NM.Levels.COUNT ? NM.Levels.COUNT : 7;
    var num = (parseInt(idx, 10) || 0) + 1;
    return num >= 1 && num <= total;
  };

  NaiwaGame.prototype.isLevelCleared = function (idx) {
    var safeIdx = parseInt(idx, 10) || 0;
    return !!(this.clearedLevels && this.clearedLevels[safeIdx]);
  };

  NaiwaGame.prototype._unlockNextAfterClear = function (clearedIdx) {
    var total = NM.Levels && NM.Levels.COUNT ? NM.Levels.COUNT : 7;
    var safeIdx = Math.max(0, Math.min(total - 1, parseInt(clearedIdx, 10) || 0));
    var clearedNum = safeIdx + 1;
    if (!this.clearedLevels) this.clearedLevels = Object.create(null);
    if (!this.clearedLevels[safeIdx]) {
      this.clearedLevels[safeIdx] = true;
      saveClearedLevels(this.clearedLevels);
    }
    var nextUnlocked = Math.max(this.unlockedLevel, Math.min(total, clearedNum + 1));
    if (nextUnlocked !== this.unlockedLevel) {
      this.unlockedLevel = saveUnlockedLevel(nextUnlocked);
    }
    this._renderLevelPicker();
  };

  NaiwaGame.prototype._renderLevelPicker = function () {
    if (!this.dom.levelPicker) return;
    var total = NM.Levels && NM.Levels.COUNT ? NM.Levels.COUNT : 7;
    this.selectedLevel = Math.max(0, Math.min(total - 1, parseInt(this.selectedLevel, 10) || 0));

    var self = this;
    var lvBtns = this.dom.levelPicker.querySelectorAll('.level-btn');
    lvBtns.forEach(function (btn) {
      var idx = parseInt(btn.getAttribute('data-level'), 10) || 0;
      var cleared = self.isLevelCleared(idx);

      var codeEl = btn.querySelector('.lv-code');
      var nameEl = btn.querySelector('.lv-name');
      if (codeEl && !btn.dataset.origCode) {
        btn.dataset.origCode = codeEl.textContent.replace(/^🔒\s*/, '');
      }
      if (nameEl && !btn.dataset.origName) {
        btn.dataset.origName = nameEl.textContent;
      }

      if (codeEl && btn.dataset.origCode) {
        codeEl.textContent = btn.dataset.origCode;
      }
      if (nameEl && btn.dataset.origName) {
        nameEl.textContent = btn.dataset.origName;
      }

      var hintEl = btn.querySelector('.lv-lock-hint');
      if (hintEl) {
        hintEl.style.display = 'none';
      }

      var clearBadge = btn.querySelector('.lv-clear-badge');
      if (cleared) {
        if (!clearBadge) {
          clearBadge = document.createElement('span');
          clearBadge.className = 'lv-clear-badge';
          clearBadge.textContent = '已通关';
          btn.appendChild(clearBadge);
        }
        clearBadge.style.display = '';
        clearBadge.style.touchAction = 'pan-y';
      } else if (clearBadge) {
        clearBadge.style.display = 'none';
      }

      btn.classList.remove('locked');
      btn.removeAttribute('data-locked');
      btn.classList.toggle('cleared', cleared);
      btn.classList.toggle('active', idx === self.selectedLevel);
      btn.disabled = false;
      btn.setAttribute('aria-disabled', 'false');
      btn.title = cleared ? '已通关（点击直接挑战）' : '';
      btn.style.opacity = '';
      btn.style.cursor = '';
      btn.style.filter = '';
      btn.style.background = '';
      btn.style.borderColor = '';
      btn.style.color = '';
      btn.style.flexDirection = '';
      btn.style.gap = '';
      btn.style.touchAction = 'pan-y';
      var kids = btn.querySelectorAll('*');
      kids.forEach(function (el) {
        el.style.touchAction = 'pan-y';
      });
    });
  };

  NaiwaGame.prototype._bindVisibilityPause = function () {
    var self = this;
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        self._pagePaused = true;
        if (self._rafId) {
          cancelAnimationFrame(self._rafId);
          self._rafId = 0;
        }
        self.accumulator = 0;
        self.lastRenderMs = 0;
        self.input.reset();
        stopLaughAudio();
        if (NM.Audio && NM.Audio.suspend) NM.Audio.suspend();
      } else {
        self._pagePaused = false;
        self.lastFrameTime = performance.now();
        self.lastRenderMs = 0;
        self.accumulator = 0;
        if (NM.Audio && NM.Audio.resume) NM.Audio.resume();
        if (!self._rafId) {
          self._rafId = requestAnimationFrame(self._boundLoop);
        }
      }
    });
  };

  NaiwaGame.prototype._initTouch = function () {
    var self = this;
    this.input.bindTouchDom(this.dom.touchControls);
    this.input.setTouchEnabled(this.input.detectTouchDevice());
    this._syncTouchButton();

    global.addEventListener(
      'touchstart',
      function () {
        if (NM.Audio) NM.Audio.ensure();
        if (!self.input.touchEnabled) {
          self.input.setTouchEnabled(true);
          self._syncTouchButton();
          self.input.setTouchVisible(self.state === 'playing');
          self._scheduleResize();
        }
      },
      { once: true, passive: true }
    );
  };

  NaiwaGame.prototype._bindViewportResize = function () {
    var self = this;
    var onResize = function () {
      self._scheduleResize();
    };
    var onOrientation = function () {
      self.input.resetTouch();
      self._scheduleResize();
      // iOS/Android 屏幕旋转动画完成后二次校准布局尺寸
      setTimeout(function () {
        self.resizeCanvas();
      }, 160);
      setTimeout(function () {
        self.resizeCanvas();
      }, 360);
    };

    global.addEventListener('resize', onResize);
    global.addEventListener('orientationchange', onOrientation);
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', onResize);
    }
    if (global.screen && global.screen.orientation && global.screen.orientation.addEventListener) {
      global.screen.orientation.addEventListener('change', onOrientation);
    }
  };

  NaiwaGame.prototype._scheduleResize = function () {
    var self = this;
    if (this._resizeRaf) return;
    this._resizeRaf = requestAnimationFrame(function () {
      self._resizeRaf = 0;
      self.resizeCanvas();
    });
  };

  // 按 16:9 比例动态计算并设置画布显示尺寸，保证铺满可用容器且绝不溢出或被遮挡
  NaiwaGame.prototype.resizeCanvas = function () {
    var canvas = this.dom.canvas;
    var frame = this.dom.canvasFrame;
    if (!canvas || !frame) return;

    var rect = frame.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    var frameStyle = global.getComputedStyle ? global.getComputedStyle(frame) : null;
    var padX = frameStyle
      ? (parseFloat(frameStyle.paddingLeft) || 0) + (parseFloat(frameStyle.paddingRight) || 0)
      : 0;
    var padY = frameStyle
      ? (parseFloat(frameStyle.paddingTop) || 0) + (parseFloat(frameStyle.paddingBottom) || 0)
      : 0;

    // 预留画布外边框与微弱安全间距（box-sizing: border-box，此处为容器可用盒尺寸）
    var availW = Math.max(160, rect.width - padX - 4);
    var availH = Math.max(90, rect.height - padY - 4);

    var targetRatio = VIEW_W / VIEW_H;
    var dispW = availW;
    var dispH = dispW / targetRatio;

    if (dispH > availH) {
      dispH = availH;
      dispW = dispH * targetRatio;
    }

    canvas.style.width = Math.floor(dispW) + 'px';
    canvas.style.height = Math.floor(dispH) + 'px';
  };

  NaiwaGame.prototype._syncTouchButton = function () {
    if (this.dom.btnTouchToggle) {
      this.dom.btnTouchToggle.classList.toggle('active', this.input.touchEnabled);
    }
  };

  NaiwaGame.prototype._bindUI = function () {
    var self = this;

    // 选关按钮（全关卡自由直选，开局即可直接挑战任意关卡）
    if (this.dom.levelPicker) {
      var lvBtns = this.dom.levelPicker.querySelectorAll('.level-btn');
      lvBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          unlockLaughAudio();
          var total = NM.Levels && NM.Levels.COUNT ? NM.Levels.COUNT : 7;
          var targetIdx = Math.max(0, Math.min(total - 1, parseInt(btn.getAttribute('data-level'), 10) || 0));
          self.selectedLevel = targetIdx;
          self._renderLevelPicker();
          self._loadLevel(self.selectedLevel, true);
        });
      });
    }

    this.dom.btnStartGame.addEventListener('click', function () {
      if (NM.Audio) NM.Audio.ensure();
      unlockLaughAudio();
      self.startNewRun(self.selectedLevel);
    });

    this.dom.btnTouchToggle.addEventListener('click', function () {
      self.input.setTouchEnabled(!self.input.touchEnabled);
      self._syncTouchButton();
      self.input.setTouchVisible(self.state === 'playing');
      self._scheduleResize();
    });

    this.dom.btnMute.addEventListener('click', function () {
      self._toggleMute();
    });

    this.dom.btnPause.addEventListener('click', function () {
      self.togglePause();
    });

    this.dom.btnRestart.addEventListener('click', function () {
      if (self.state === 'menu') return;
      self.restartCurrentLevel();
    });

    this.dom.btnResume.addEventListener('click', function () {
      self.togglePause(false);
    });

    this.dom.btnPauseRestart.addEventListener('click', function () {
      self.restartCurrentLevel();
    });

    this.dom.btnPauseMenu.addEventListener('click', function () {
      self.openMenu();
    });

    this.dom.btnNextLevel.addEventListener('click', function () {
      if (self.levelIndex + 1 < NM.Levels.COUNT) {
        self.startLevel(self.levelIndex + 1, true);
      } else {
        self.startNewRun(0);
      }
    });

    this.dom.btnClearReplay.addEventListener('click', function () {
      self.restartCurrentLevel();
    });

    this.dom.btnRetry.addEventListener('click', function () {
      self.startNewRun(self.allCleared ? 0 : self.levelIndex);
    });

    this.dom.btnOverMenu.addEventListener('click', function () {
      self.openMenu();
    });

    var openBoard = function () {
      if (global.PlayroomStore && global.PlayroomStore.openModal) {
        global.PlayroomStore.openModal('naiwa-mario');
      }
    };
    if (this.dom.btnBoardStart) this.dom.btnBoardStart.addEventListener('click', openBoard);
    if (this.dom.btnBoardOver) this.dom.btnBoardOver.addEventListener('click', openBoard);
  };

  NaiwaGame.prototype._bindHotkeys = function () {
    var self = this;
    global.addEventListener('keydown', function (e) {
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (self.state === 'playing' || self.state === 'paused') {
          e.preventDefault();
          self.togglePause();
        }
      } else if (e.code === 'KeyR' && self.state !== 'menu') {
        e.preventDefault();
        self.restartCurrentLevel();
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        self._toggleMute();
      } else if (e.code === 'Enter' && self.state === 'menu') {
        e.preventDefault();
        if (NM.Audio) NM.Audio.ensure();
        self.startNewRun(self.selectedLevel);
      }
    });
  };

  NaiwaGame.prototype._toggleMute = function () {
    var muted = NM.Audio ? NM.Audio.toggleMute() : false;
    this.dom.btnMute.textContent = muted ? '🔇 静音' : '🔊 音效';
    this.dom.btnMute.classList.toggle('active', muted);
  };

  // ==================== 流程与关卡管理 ====================
  NaiwaGame.prototype.openMenu = function () {
    stopLaughAudio();
    this._laughPlayedForClear = false;
    this.state = 'menu';
    this.input.reset();
    var total = NM.Levels && NM.Levels.COUNT ? NM.Levels.COUNT : 7;
    this.selectedLevel = Math.max(0, Math.min(total - 1, parseInt(this.selectedLevel, 10) || 0));
    this._renderLevelPicker();
    this._loadLevel(this.selectedLevel, true);
    this._syncModals();
  };

  NaiwaGame.prototype.startNewRun = function (startLevelIdx) {
    var safeIdx = Math.max(0, Math.min(NM.Levels.COUNT - 1, parseInt(startLevelIdx, 10) || 0));
    stopLaughAudio();
    this._laughPlayedForClear = false;
    this.score = 0;
    this._stageStartScore = 0;
    this.coins = 0;
    this.lives = 3;
    this.runElapsedSec = 0;
    this.allCleared = false;
    return this.startLevel(safeIdx, false);
  };

  NaiwaGame.prototype.startLevel = function (idx, keepBuffs) {
    var safeIdx = Math.max(0, Math.min(NM.Levels.COUNT - 1, parseInt(idx, 10) || 0));

    stopLaughAudio();
    this._laughPlayedForClear = false;

    var prevShield = keepBuffs && this.player ? this.player.hasShield : false;
    var prevBubble = keepBuffs && this.player ? this.player.hasBubble : false;

    this._loadLevel(safeIdx, false);
    if (keepBuffs && this.player) {
      this.player.hasShield = prevShield;
      this.player.hasBubble = prevBubble;
    }

    this.state = 'playing';
    this.input.reset();
    this._syncModals();
    this._updateHud();
    this._syncTouchCooldownUi();
    this._showBanner('WORLD ' + this.level.code, this.level.name + ' · ' + this.level.subtitle, 2.2);
    return true;
  };

  NaiwaGame.prototype.restartCurrentLevel = function () {
    stopLaughAudio();
    this._laughPlayedForClear = false;
    if (this.lives <= 0) {
      this.startNewRun(this.levelIndex);
      return;
    }
    this.startLevel(this.levelIndex, false);
  };

  NaiwaGame.prototype.togglePause = function (forcePause) {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    var nextPaused = typeof forcePause === 'boolean' ? forcePause : this.state === 'playing';
    this.state = nextPaused ? 'paused' : 'playing';
    this.dom.btnPause.textContent = nextPaused ? '▶ 继续' : '⏸ 暂停';
    if (nextPaused) this.input.reset();
    this._syncModals();
  };

  NaiwaGame.prototype._loadLevel = function (idx, previewOnly) {
    this.levelIndex = Math.max(0, Math.min(NM.Levels.COUNT - 1, idx || 0));
    this.level = NM.Levels.create(this.levelIndex);
    this.effects.reset();
    if (this.pipeSpawner) this.pipeSpawner.reset();
    this.powerups = [];
    this.enemies = [];

    for (var i = 0; i < this.level.enemySpawns.length; i++) {
      this.enemies.push(NM.Entities.createEnemy(this.level.enemySpawns[i]));
    }

    this.player = new NM.Player(this.level.spawn.x, this.level.spawn.y);
    this.player.resetAt(this.level.spawn.x, this.level.spawn.y, false);
    if (previewOnly) {
      this.player.invulnTimer = 0;
    }

    this.camX = 0;
    this.flagBonus = 0;
    this.respawnTimer = 0;
    this.clearTimer = 0;
    this._updateHud();
    this._syncTouchCooldownUi();
  };

  NaiwaGame.prototype._respawnAfterDeath = function () {
    this.lives -= 1;
    this._updateHud();

    if (this.lives <= 0) {
      this._triggerGameOver(false);
      return;
    }

    var cp = this.level.checkpoint;
    if (cp && cp.activated) {
      // 从存档点复活，并清理存档点贴脸范围内的敌人防止复活即受伤
      for (var i = this.enemies.length - 1; i >= 0; i--) {
        var e = this.enemies[i];
        if (Math.abs(e.x + e.w * 0.5 - cp.x) < 96) {
          this.enemies.splice(i, 1);
        }
      }
      this.player.resetAt(cp.x - this.player.w * 0.5, cp.y, false);
      this.camX = Math.max(0, Math.min(this.level.width - VIEW_W, this.player.x - VIEW_W * 0.34));
      this.state = 'playing';
      this.input.reset();
      this._syncModals();
      this._updateHud();
      this._showBanner('CHECKPOINT', '从存档点继续冲刺！剩余生命 ' + this.lives, 1.5);
    } else {
      // 未激活存档点则从头重开本关（保留当前分数与金币）
      this._loadLevel(this.levelIndex, false);
      this.state = 'playing';
      this.input.reset();
      this._syncModals();
      this._showBanner('TRY AGAIN', '剩余生命 ' + this.lives, 1.4);
    }
  };

  NaiwaGame.prototype._triggerGameOver = function (allCleared) {
    this.state = 'gameOver';
    this.allCleared = !!allCleared;
    this.input.reset();

    if (allCleared) {
      this._unlockNextAfterClear(this.levelIndex);
      this.dom.gameOverBadge.textContent = '★ ALL STAGES CLEAR ★';
      this.dom.gameOverTitle.textContent = '超级奶蛙大获全胜！';
      this.dom.gameOverSub.textContent = '你成功征服了从阳光草地到终极城堡的全部 ' + NM.Levels.COUNT + ' 大主题关卡！';
      this.dom.btnRetry.textContent = '从 1-1 再玩一次';
      if (NM.Audio) NM.Audio.playStageClear();
      if (!this._laughPlayedForClear) {
        this._laughPlayedForClear = true;
        playLaughAudio();
      }
    } else {
      stopLaughAudio();
      this.dom.gameOverBadge.textContent = 'GAME OVER';
      this.dom.gameOverTitle.textContent = '奶蛙力竭啦';
      this.dom.gameOverSub.textContent = '拍拍圆肚皮，再来挑战一次吧！';
      this.dom.btnRetry.textContent = '重新挑战';
      if (NM.Audio) NM.Audio.playGameOver();
    }

    this.dom.finalScoreVal.textContent = padScore(this.score);
    this.dom.finalCoinsVal.textContent = String(this.coins);
    if (global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function') {
      var stLabel = allCleared ? '全7关通关' : (this.level ? (this.level.code + ' ' + this.level.name) : '1-1');
      global.PlayroomStore.submitScore('naiwa-mario', this.score, {
        stage: stLabel,
        stageDeltaScore: Math.max(0, this.score - (this._stageStartScore || 0)),
        clearTime: Math.round(this.runElapsedSec || 0),
        allCleared: !!allCleared
      });
    }
    this._stageStartScore = this.score;
    this._syncModals();
  };

  NaiwaGame.prototype._showStageClearModal = function () {
    this._unlockNextAfterClear(this.levelIndex);
    if (this.levelIndex + 1 >= NM.Levels.COUNT) {
      this._triggerGameOver(true);
      return;
    }

    this.state = 'stageClear';
    this.input.reset();
    if (!this._laughPlayedForClear) {
      this._laughPlayedForClear = true;
      playLaughAudio();
    }
    this.dom.clearTitle.textContent = this.level.code + ' ' + this.level.name + ' 通关！';
    this.dom.clearScore.textContent = padScore(this.score);
    this.dom.clearCoins.textContent = String(this.coins);
    this.dom.clearFlagBonus.textContent = '+' + this.flagBonus;
    this.dom.btnNextLevel.textContent = '进入下一关 (' + NM.Levels.getMeta(this.levelIndex + 1).code + ') →';
    if (global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function') {
      global.PlayroomStore.submitScore('naiwa-mario', this.score, {
        stage: this.level ? (this.level.code + ' ' + this.level.name) : '1-1',
        stageDeltaScore: Math.max(0, this.score - (this._stageStartScore || 0)),
        clearTime: Math.round(this.runElapsedSec || 0)
      });
    }
    this._stageStartScore = this.score;
    this._syncModals();
  };

  NaiwaGame.prototype._syncModals = function () {
    this.dom.startModal.classList.toggle('hidden', this.state !== 'menu');
    this.dom.pauseModal.classList.toggle('hidden', this.state !== 'paused');
    this.dom.clearModal.classList.toggle('hidden', this.state !== 'stageClear');
    this.dom.gameOverModal.classList.toggle('hidden', this.state !== 'gameOver');

    this.dom.btnPause.textContent = this.state === 'paused' ? '▶ 继续' : '⏸ 暂停';
    this.input.setTouchVisible(this.state === 'playing');
    this._scheduleResize();
  };

  NaiwaGame.prototype._showBanner = function (title, sub, duration) {
    this.dom.stageBannerTitle.textContent = title;
    this.dom.stageBannerSub.textContent = sub || '';
    this.dom.stageBanner.classList.remove('hidden');
    this.bannerTimer = duration || 1.8;
  };

  NaiwaGame.prototype._updateHud = function () {
    if (this.level) {
      this.dom.hudLevel.textContent = this.level.code + ' ' + this.level.name;
    }
    this.dom.hudScore.textContent = padScore(this.score);
    this.dom.hudCoins.textContent = String(this.coins);
    this.dom.hudLives.textContent = String(Math.max(0, this.lives));

    if (this.player) {
      this.dom.buffShield.classList.toggle('hidden', !this.player.hasShield);
      var hasDoubleJump = this.player.canDoubleJump ? this.player.canDoubleJump() : this.player.hasBubble;
      this.dom.buffBubble.classList.toggle('hidden', !hasDoubleJump);
      if (hasDoubleJump) {
        this.dom.buffBubble.textContent = '🫧 气泡二段跳';
      }
    }
  };

  NaiwaGame.prototype._addScore = function (pts, x, y, label, color) {
    this.score += pts;
    this._updateHud();
    if (x != null && y != null) {
      this.effects.spawnText(x, y, label || '+' + pts, color || '#ffd53d');
    }
  };

  // ==================== 砖块 / 技能 / 怪物碰撞逻辑 ====================
  NaiwaGame.prototype._handleHitBlock = function (col, row, hitFrom) {
    var tile = this.level.getTile(col, row);
    if (!tile) return false;

    var ts = this.level.tileSize;
    var cx = (col + 0.5) * ts;
    var cy = (row + 0.5) * ts;

    // 1. 问号箱：顶开变为 used，掉落金币 / 能量奶瓶 / 气泡水
    if (tile.type === 'qblock') {
      var loot = tile.loot || 'coin';
      tile.type = 'used';
      tile.loot = null;
      this.level.bumpTile(col, row);
      this._knockEnemiesAboveTile(col, row);

      if (loot === 'milk' || loot === 'bubble') {
        this.powerups.push(NM.Entities.createPowerup(loot, cx, row * ts));
        if (NM.Audio) NM.Audio.playSprout();
        this.effects.spawnText(cx, row * ts - 14, loot === 'milk' ? '🍼 能量奶瓶!' : '🫧 气泡水!', '#88c999');
      } else {
        this.coins += 1;
        this._addScore(100, cx, row * ts - 12, '+100', '#ffd53d');
        this.effects.spawnPopCoin(cx, row * ts - 8);
        if (NM.Audio) NM.Audio.playCoin();
      }
      return false;
    }

    // 2. 裂纹砖：斜上方冲撞（side）、千斤坠（top）或头顶（bottom）皆可撞碎！
    if (tile.type === 'cracked') {
      this.level.setTile(col, row, null);
      this._knockEnemiesAboveTile(col, row);
      this.effects.spawnBrickShards(cx, cy, '#b97b45');
      var crackedLabel = hitFrom === 'side' ? 'CRASH! +60' : '+60';
      this._addScore(60, cx, cy - 10, crackedLabel, '#ffd53d');
      if (NM.Audio) NM.Audio.playBreakBrick();
      return true;
    }

    // 3. 普通砖块：头顶或千斤坠砸碎
    if (tile.type === 'brick') {
      if (hitFrom === 'bottom' || hitFrom === 'top') {
        this.level.setTile(col, row, null);
        this._knockEnemiesAboveTile(col, row);
        this.effects.spawnBrickShards(cx, cy, this.level.theme === 'ruins' ? '#8c5346' : '#c96a32');
        this._addScore(50, cx, cy - 10, '+50', '#ffe082');
        if (NM.Audio) NM.Audio.playBreakBrick();
        return true;
      }
      this.level.bumpTile(col, row);
      if (NM.Audio) NM.Audio.playBump();
      return false;
    }

    // 不可破坏实心砖
    if (hitFrom === 'bottom') {
      this.level.bumpTile(col, row);
      if (NM.Audio) NM.Audio.playBump();
    }
    return false;
  };

  // 顶起或砸碎砖块时，顺带把正站在该砖块上的怪物掀飞
  NaiwaGame.prototype._knockEnemiesAboveTile = function (col, row) {
    var ts = this.level.tileSize;
    var tx = col * ts;
    var ty = row * ts;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.alive) continue;
      if (e.x + e.w > tx - 4 && e.x < tx + ts + 4 && Math.abs(e.y + e.h - ty) < 16) {
        e.launch(e.x + e.w * 0.5 >= tx + ts * 0.5 ? 1 : -1, 440);
        this._addScore(150, e.x + e.w * 0.5, e.y - 8, '+150', '#88c999');
        if (NM.Audio) NM.Audio.playStomp();
      }
    }
  };

  // 肚皮千斤坠落地：产生大范围震地波，震飞周围敌人
  NaiwaGame.prototype._handleSlamLand = function (x, y, radius, vertRange) {
    var r = radius || (this.player && this.player.getSlamRadius ? this.player.getSlamRadius() : 162);
    var vr = vertRange || (this.player && this.player.getSlamVertRange ? this.player.getSlamVertRange() : 94);

    this.effects.spawnSlamShockwave(x, y, r);
    this.effects.spawnText(x, y - 48, '千斤坠 DUANG!', '#ff8c2b');

    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.alive) continue;
      if (e.canBeHitByProjectile && !e.canBeHitByProjectile()) continue;
      var ex = e.x + e.w * 0.5;
      var ey = e.y + e.h * 0.5;
      var dx = ex - x;
      var dy = ey - y;
      if (Math.abs(dx) <= r && Math.abs(dy) <= vr) {
        var pts = e.type === 'pipeGuy' ? 250 : 200;
        e.launch(dx >= 0 ? 1 : -1, 490);
        this._addScore(pts, ex, ey - 10, '震飞 +' + pts, '#ffd53d');
      }
    }
  };

  NaiwaGame.prototype._checkCoinsAndPowerups = function (dt) {
    var stepDt = dt || FIXED_DT;
    var p = this.player;
    var pcx = p.x + p.w * 0.5;
    var pcy = p.y + p.h * 0.5;

    // 仅针对金币拾取：将拾取上边界相对角色头顶额外向上扩展 22px（绝不改动玩家受击与地形碰撞箱）
    var pickLeft = p.x - COIN_PICKUP_SIDE_EXTRA;
    var pickRight = p.x + p.w + COIN_PICKUP_SIDE_EXTRA;
    var pickTop = p.y - COIN_PICKUP_UPWARD_EXTRA;
    var pickBottom = p.y + p.h + COIN_PICKUP_DOWN_EXTRA;

    // 1. 收集悬浮金币（带轻微向上吸附过渡）
    for (var i = 0; i < this.level.coins.length; i++) {
      var c = this.level.coins[i];
      if (c.collected) continue;
      var dx = pcx - c.x;
      var dy = pcy - c.y;
      var distSq = dx * dx + dy * dy;

      var inExpandedPickup =
        c.x >= pickLeft &&
        c.x <= pickRight &&
        c.y >= pickTop &&
        c.y <= pickBottom;

      if (distSq <= 26 * 26) {
        c.collected = true;
        c.attracting = false;
        this.coins += 1;
        this._addScore(50, c.x, c.y - 12, '+50', '#ffd53d');
        this.effects.spawnDust(c.x, c.y, 4);
        if (NM.Audio) NM.Audio.playCoin();
        continue;
      }

      if (inExpandedPickup || c.attracting) {
        c.attracting = true;
        c.attractTime = (c.attractTime || 0) + stepDt;
        var targetX = pcx;
        var targetY = p.y + p.h * 0.36;
        var adx = targetX - c.x;
        var ady = targetY - c.y;
        var adist = Math.sqrt(adx * adx + ady * ady) || 1;
        var pullStep = 680 * stepDt;
        if (adist <= pullStep + 22 || c.attractTime >= 0.085) {
          c.collected = true;
          c.attracting = false;
          this.coins += 1;
          this._addScore(50, c.x, c.y - 12, '+50', '#ffd53d');
          this.effects.spawnDust(c.x, c.y, 4);
          if (NM.Audio) NM.Audio.playCoin();
        } else {
          c.x += (adx / adist) * pullStep;
          c.y += (ady / adist) * pullStep;
        }
      }
    }

    // 2. 拾取能量奶瓶 / 气泡水
    for (var k = this.powerups.length - 1; k >= 0; k--) {
      var item = this.powerups[k];
      if (item.collected) {
        this.powerups.splice(k, 1);
        continue;
      }
      if (!item.emerging && aabbOverlap(p, item)) {
        item.collected = true;
        p.givePowerup(item.kind);
        if (NM.Audio) NM.Audio.playPowerup();
        if (item.kind === 'milk') {
          this._addScore(300, pcx, p.y - 14, '🍼 奶瓶护盾!', '#88c999');
        } else {
          this._addScore(300, pcx, p.y - 14, '🫧 解锁二段跳!', '#7dd3fc');
          this.effects.spawnBubbles(pcx, pcy, 12);
        }
        this._updateHud();
        this.powerups.splice(k, 1);
      }
    }
  };

  NaiwaGame.prototype._checkEnemyCollisions = function () {
    var p = this.player;
    if (p.dead || p.winLock) return;

    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.alive) continue;
      if (!aabbOverlap(p, e)) continue;

      var ecx = e.x + e.w * 0.5;
      var ecy = e.y + e.h * 0.5;
      var dirFromPlayer = ecx >= p.x + p.w * 0.5 ? 1 : -1;
      var isPipeGuy = e.type === 'pipeGuy';

      // 情况 A：大肚冲撞无敌撞飞一切（含尖刺怪与水管壮汉！）
      if (p.isDashing()) {
        if (e.canBeHitByProjectile && !e.canBeHitByProjectile()) continue;
        var dashPts = isPipeGuy ? 250 : 200;
        e.launch(dirFromPlayer, 470);
        this.effects.spawnBounceRing(ecx, ecy, '#ffd53d');
        this.effects.addShake(5);
        this._addScore(dashPts, ecx, e.y - 10, 'DUANG! +' + dashPts, '#ffd53d');
        if (NM.Audio) NM.Audio.playStomp();
        continue;
      }

      // 情况 B：空中千斤坠直接压飞任何怪
      if (p.isSlamming()) {
        if (e.canBeHitByProjectile && !e.canBeHitByProjectile()) continue;
        var slamPts = isPipeGuy ? 250 : 200;
        e.launch(dirFromPlayer, 510);
        this.effects.spawnBounceRing(ecx, ecy, '#ff8c2b');
        this.effects.addShake(6);
        this._addScore(slamPts, ecx, e.y - 10, '压飞 +' + slamPts, '#ff8c2b');
        if (NM.Audio) NM.Audio.playStomp();
        continue;
      }

      // 刚从水管露头不足一半时暂不发生伤害与踩踏碰撞
      if (e.canHurtPlayer && !e.canHurtPlayer()) continue;

      // 情况 C：正常从上方踩踏
      var playerPrevBottom = p.y + p.h - p.vy * FIXED_DT;
      var isStomp = p.vy > 20 && playerPrevBottom <= e.y + Math.max(18, e.h * 0.56);

      if (isStomp && !e.isSpikyTop()) {
        var stompPts = isPipeGuy ? 200 : 150;
        e.squash();
        p.bounce(470, 1.12);
        this.effects.spawnBounceRing(ecx, e.y + 4, '#88c999');
        this._addScore(stompPts, ecx, e.y - 12, 'DUANG! +' + stompPts, '#88c999');
        continue;
      }

      // 情况 D：玩家受伤（先扣护盾，无护盾则阵亡）
      var hitRes = p.takeHit(-dirFromPlayer);
      if (hitRes === 'shield') {
        this.effects.spawnBounceRing(p.x + p.w * 0.5, p.y + p.h * 0.5, '#88c999');
        this.effects.spawnText(p.x + p.w * 0.5, p.y - 12, '奶瓶护盾抵挡!', '#88c999');
        this.effects.addShake(7);
        this._updateHud();
      } else if (hitRes === 'hurt') {
        this.effects.addShake(9);
        this.state = 'respawning';
        this.respawnTimer = 1.25;
        this.input.setTouchVisible(false);
        break;
      }
    }
  };

  NaiwaGame.prototype._checkCheckpointAndGoal = function () {
    var p = this.player;
    if (p.dead || p.winLock) return;

    // 1. 存档点激活
    var cp = this.level.checkpoint;
    if (cp && !cp.activated) {
      if (Math.abs(p.x + p.w * 0.5 - cp.x) < 28 && p.y + p.h > cp.y - 84 && p.y < cp.y + 12) {
        cp.activated = true;
        if (NM.Audio) NM.Audio.playCheckpoint();
        this.effects.spawnBounceRing(cp.x, cp.y - 40, '#22c55e');
        this._addScore(250, cp.x, cp.y - 78, '存档点激活!', '#22c55e');
        this._showBanner('CHECKPOINT', '已保存本关复活点！', 1.4);
      }
    }

    // 2. 终点旗杆判定
    var flag = this.level.flag;
    if (flag && !flag.triggered) {
      if (p.x + p.w >= flag.x - 10 && p.x <= flag.x + 28 && p.y + p.h >= flag.y - flag.poleHeight - 24) {
        flag.triggered = true;
        p.winLock = true;
        p.vx = 0;
        p.vy = 0;

        // 按奶蛙触碰旗杆的高度计算奖励分（200 ~ 1000）
        var heightRatio = Math.max(0, Math.min(1, (flag.y - (p.y + p.h * 0.5)) / flag.poleHeight));
        this.flagBonus = Math.round((2 + heightRatio * 8)) * 100;
        this._addScore(this.flagBonus, flag.x, p.y - 16, '旗杆奖励 +' + this.flagBonus, '#ffd53d');

        this.effects.spawnBubbles(flag.x, p.y, 14);
        if (NM.Audio) NM.Audio.playStageClear();
        this._unlockNextAfterClear(this.levelIndex);
        if (!this._laughPlayedForClear) {
          this._laughPlayedForClear = true;
          playLaughAudio();
        }

        this.state = 'clearing';
        this.clearTimer = 1.75;
        this.input.setTouchVisible(false);
        this._showBanner('STAGE CLEAR!', this.level.code + ' ' + this.level.name + ' 过关！', 1.7);
      }
    }
  };

  // ==================== 固定步长模拟与渲染循环 ====================
  NaiwaGame.prototype._stepSimulation = function (dt) {
    this.timeSec += dt;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.dom.stageBanner.classList.add('hidden');
      }
    }

    if (!this.level) return;

    this.level.update(dt, this.timeSec);
    this.effects.update(dt);

    if (this.state === 'playing') {
      this.runElapsedSec += dt;
      var inputFrame = this.input.sampleFrame();
      var self = this;

      this.player.update(
        dt,
        inputFrame,
        this.level,
        {
          onHitBlock: function (c, r, from) {
            return self._handleHitBlock(c, r, from);
          },
          onDashStart: function (x, y, dir) {
            self.effects.spawnDashBurst(x, y, dir);
          },
          onDashBlocked: function (x, y, cd) {
            self.effects.spawnText(x, y - 10, '斜冲撞冷却 ' + cd.toFixed(1) + 's', '#88c999');
          },
          onDust: function (x, y, count) {
            self.effects.spawnDust(x, y, count);
          },
          onBubbleJump: function (x, y) {
            self.effects.spawnBubbles(x, y, 10);
          },
          onSlamLand: function (x, y, radius, vertRange) {
            self._handleSlamLand(x, y, radius, vertRange);
          },
          onSlamBlocked: function (x, y, cd) {
            self.effects.spawnText(x, y - 10, '千斤坠冷却 ' + cd.toFixed(1) + 's', '#ff9f43');
          },
          onSpringBounce: function (x, y) {
            self.effects.spawnBounceRing(x, y, '#ff4d6d');
            self.effects.spawnText(x, y - 24, 'DUANG~!', '#ff4d6d');
          },
          onFellOut: function () {
            self.state = 'respawning';
            self.respawnTimer = 0.95;
            self.input.setTouchVisible(false);
          }
        },
        this.timeSec
      );

      // 绿色大水管定时刷出 pipeGuy（受同屏上限、单管上限与管口防贴脸逻辑约束）
      var pipeCallbacks = {
        onPipeSpawn: function () {
          if (NM.Audio && NM.Audio.playSprout) NM.Audio.playSprout();
        }
      };
      if (this.pipeSpawner) {
        this.pipeSpawner.update(
          dt,
          this.level,
          this.enemies,
          this.player,
          this.camX,
          VIEW_W,
          this.effects,
          pipeCallbacks
        );
      } else if (NM.Entities && NM.Entities.updatePipeSpawners) {
        NM.Entities.updatePipeSpawners(
          dt,
          this.level,
          this.enemies,
          this.player,
          this.camX,
          VIEW_W,
          this.effects,
          pipeCallbacks
        );
      }

      for (var i = this.enemies.length - 1; i >= 0; i--) {
        var e = this.enemies[i];
        e.update(dt, this.level, this.camX, VIEW_W, this.timeSec, this.player);
        if (e.shouldRemove()) this.enemies.splice(i, 1);
      }

      for (var k = 0; k < this.powerups.length; k++) {
        this.powerups[k].update(dt, this.level);
      }

      this._checkCoinsAndPowerups(dt);
      this._checkEnemyCollisions();
      this._checkCheckpointAndGoal();
      this._updateCamera(dt);
      this._syncTouchCooldownUi();
    } else if (this.state === 'respawning') {
      this.player.update(dt, { left: false, right: false, jumpHeld: false }, this.level, {}, this.timeSec);
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        this._respawnAfterDeath();
      }
    } else if (this.state === 'clearing') {
      this.player.update(dt, { left: false, right: false, jumpHeld: false }, this.level, {}, this.timeSec);
      this._updateCamera(dt);
      this.clearTimer -= dt;
      if (this.clearTimer <= 0) {
        this._showStageClearModal();
      }
    }
  };

  NaiwaGame.prototype._updateCamera = function (dt) {
    if (!this.player || !this.level) return;
    // 带朝向前瞻的平滑横版卷轴摄像机
    var lead = this.player.facing * 72;
    var targetX = this.player.x + this.player.w * 0.5 + lead - VIEW_W * 0.42;
    var maxCam = Math.max(0, this.level.width - VIEW_W);
    targetX = Math.max(0, Math.min(maxCam, targetX));
    this.camX += (targetX - this.camX) * Math.min(1, dt * 7.5);
  };

  NaiwaGame.prototype._render = function () {
    var ctx = this.ctx;
    if (!this.level) return;

    var shake = this.effects.getShakeOffset();
    var drawCamX = Math.round(this.camX);

    ctx.save();
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);

    // 1. 视差主题背景
    this.level.drawBackground(ctx, drawCamX, VIEW_W, VIEW_H, this.timeSec);

    // 2. 应用震屏偏移并绘制关卡地形（含绿色大水管）、道具、怪物、主角、粒子
    ctx.translate(shake.x, shake.y);
    this.level.drawWorld(ctx, drawCamX, VIEW_W, VIEW_H, this.timeSec);

    for (var i = 0; i < this.powerups.length; i++) {
      this.powerups[i].draw(ctx, drawCamX, this.timeSec);
    }

    for (var j = 0; j < this.enemies.length; j++) {
      var e = this.enemies[j];
      if (e.x + e.w < drawCamX - 60 || e.x > drawCamX + VIEW_W + 60) continue;
      e.draw(ctx, drawCamX, this.timeSec);
    }

    if (this.player) {
      this.player.draw(ctx, drawCamX, this.timeSec);
    }

    this.effects.draw(ctx, drawCamX);
    ctx.restore();
  };

  NaiwaGame.prototype._syncTouchCooldownUi = function () {
    if (!this.player) return;

    var syncBtn = function (btn, subEl, cd, maxCd, defaultLabel, fillColor) {
      if (!btn) return;
      if (cd > 0) {
        var progress = maxCd > 0 ? Math.max(0, Math.min(1, 1 - cd / maxCd)) : 0;
        var pct = Math.round(progress * 100);
        btn.style.opacity = '0.58';
        btn.style.backgroundImage =
          'conic-gradient(' + fillColor + ' ' + pct + '%, rgba(15, 23, 42, 0.56) ' + pct + '% 100%)';
        if (subEl) {
          subEl.textContent = cd.toFixed(1) + 's';
        }
      } else {
        btn.style.opacity = '';
        btn.style.backgroundImage = '';
        if (subEl && subEl.textContent !== defaultLabel) {
          subEl.textContent = defaultLabel;
        }
      }
    };

    var slamCd = this.player.getSlamCooldown ? this.player.getSlamCooldown() : 0;
    var slamMax = this.player.getSlamCooldownMax ? this.player.getSlamCooldownMax() : 2.2;
    syncBtn(
      this.dom.touchSlamBtn,
      this.dom.touchSlamSub,
      slamCd,
      slamMax,
      '千斤坠',
      'rgba(255, 140, 43, 0.55)'
    );

    var dashCd = this.player.getDashCooldown ? this.player.getDashCooldown() : 0;
    var dashMax = this.player.getDashCooldownMax ? this.player.getDashCooldownMax() : 2.0;
    syncBtn(
      this.dom.touchDashBtn,
      this.dom.touchDashSub,
      dashCd,
      dashMax,
      '斜冲撞',
      'rgba(136, 201, 153, 0.55)'
    );
  };

  NaiwaGame.prototype._loop = function (now) {
    if (this._pagePaused || (typeof document !== 'undefined' && document.hidden)) {
      this._rafId = 0;
      return;
    }
    this._rafId = requestAnimationFrame(this._boundLoop);

    if (this.lastRenderMs && (now - this.lastRenderMs) < MIN_RENDER_INTERVAL_MS) {
      return;
    }
    this.lastRenderMs = now;

    var rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    var frameDt = Math.min(MAX_FRAME_DT, Math.max(0, rawDt));

    if (this.state !== 'paused' && this.state !== 'stageClear' && this.state !== 'gameOver') {
      if (this.state === 'menu') {
        // 菜单背景动态实景演示（主角在草地跳动、卷轴相机微幅平移）
        this.timeSec += frameDt;
        this.camX = 110 + Math.sin(this.timeSec * 0.5) * 85;
        if (this.level) this.level.update(frameDt, this.timeSec);
        if (this.player) {
          this.player.x = 270 + Math.sin(this.timeSec * 1.1) * 55;
          this.player.facing = Math.cos(this.timeSec * 1.1) >= 0 ? 1 : -1;
          this.player.laughTimer = (Math.floor(this.timeSec * 0.7) % 2 === 0) ? 0.5 : 0;
          if (this.player._updateVisualSpring) this.player._updateVisualSpring(frameDt);
        }
      } else {
        this.accumulator += frameDt;
        while (this.accumulator >= FIXED_DT) {
          this._stepSimulation(FIXED_DT);
          this.accumulator -= FIXED_DT;
          if (this.state === 'paused' || this.state === 'stageClear' || this.state === 'gameOver') {
            this.accumulator = 0;
            break;
          }
        }
      }
    }

    this._render();
  };

  global.addEventListener('DOMContentLoaded', function () {
    NM.game = new NaiwaGame();
  });
})(window);
