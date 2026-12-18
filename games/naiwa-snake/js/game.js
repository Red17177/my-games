(function (global) {
  'use strict';

  var Cfg = global.NaiwaSnakeConfig;
  var Audio = global.NaiwaSnakeAudio;
  var World = global.NaiwaSnakeWorld;
  var NS = global.NaiwaSnake;

  var FIXED_DT = 1 / 60;
  var MIN_RENDER_INTERVAL_MS = 15.5;

  function NaiwaSnakeGame() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.miniCanvas = document.getElementById('minimapCanvas');
    this.miniCtx = this.miniCanvas ? this.miniCanvas.getContext('2d') : null;

    this.state = 'menu'; // menu | playing | paused | ended
    this.modeId = 'timed_3m';
    this.timeLeft = 180;
    this.elapsed = 0;
    this.timeSec = 0;

    this.dpr = 1;
    this.viewW = 960;
    this.viewH = 540;
    this.camX = 0;
    this.camY = 0;

    this.world = new World();
    this.snakes = [];
    this.player = null;
    this.pendingRespawns = [];

    this.keys = Object.create(null);
    this.pointerActive = false;
    this.mouseScreenX = 0;
    this.mouseScreenY = 0;
    this.mouseDownBoost = false;
    this.joyActive = false;
    this.joyAngle = 0;
    this.joyMag = 0;
    this.touchBoost = false;

    this.rafId = 0;
    this.lastFrameMs = 0;
    this.lastRenderMs = 0;
    this.accumulator = 0;
    this.hudTickTimer = 0;
    this.pagePaused = false;
    this._boundLoop = this.loop.bind(this);

    this.cacheDom();
    this.bindEvents();
    this.resize();
    this.setupDemoCover();
    this.rafId = requestAnimationFrame(this._boundLoop);
  }

  NaiwaSnakeGame.prototype.cacheDom = function () {
    var $ = function (id) { return document.getElementById(id); };
    this.dom = {
      hudLength: $('hudLength'),
      hudScore: $('hudScore'),
      hudKills: $('hudKills'),
      hudModeLabel: $('hudModeLabel'),
      hudTimer: $('hudTimer'),
      buffMagnet: $('buffMagnet'),
      buffShield: $('buffShield'),
      buffNaishi: $('buffNaishi'),
      liveBoardList: $('liveBoardList'),
      btnMute: $('btnMute'),
      btnPause: $('btnPause'),
      touchLayer: $('touchLayer'),
      joystickZone: $('joystickZone'),
      joystickKnob: $('joystickKnob'),
      btnTouchBoost: $('btnTouchBoost'),
      startModal: $('startModal'),
      btnStart: $('btnStart'),
      btnOpenBoardStart: $('btnOpenBoardStart'),
      pauseModal: $('pauseModal'),
      btnResume: $('btnResume'),
      btnPauseRestart: $('btnPauseRestart'),
      btnPauseMenu: $('btnPauseMenu'),
      endModal: $('endModal'),
      endBadge: $('endBadge'),
      endTitle: $('endTitle'),
      endSub: $('endSub'),
      endScore: $('endScore'),
      endMaxLen: $('endMaxLen'),
      endKills: $('endKills'),
      endRank: $('endRank'),
      btnRetry: $('btnRetry'),
      btnOpenBoardEnd: $('btnOpenBoardEnd'),
      btnEndMenu: $('btnEndMenu')
    };
  };

  NaiwaSnakeGame.prototype.resize = function () {
    if (!this.canvas || !this.ctx) return;
    var w = Math.max(320, global.innerWidth || 960);
    var h = Math.max(320, global.innerHeight || 540);
    var ua = (global.navigator && global.navigator.userAgent) || '';
    var isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) || ((global.navigator && global.navigator.maxTouchPoints > 0) && Math.min(w, h) <= 900);
    this.dpr = Math.min(global.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    this.viewW = w;
    this.viewH = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';

    if (this.dom.touchLayer) {
      var isTouch = ('ontouchstart' in global) || (global.navigator && global.navigator.maxTouchPoints > 0);
      this.dom.touchLayer.classList.toggle('hidden', !isTouch || this.state !== 'playing');
    }
  };

  NaiwaSnakeGame.prototype.setupDemoCover = function () {
    this.world.reset();
    this.snakes = [];
    this.player = null;
    for (var i = 0; i < Cfg.AI_ARCHETYPES.length; i++) {
      var arch = Cfg.AI_ARCHETYPES[i];
      this.snakes.push(new NS.SnakeEntity({
        isPlayer: false,
        id: arch.id,
        name: arch.name,
        segSprite: arch.segSprite,
        tier: arch.tier,
        lovesNaishi: arch.lovesNaishi,
        speedMul: arch.speedMul,
        x: 500 + Math.random() * 1400,
        y: 500 + Math.random() * 1400,
        startLength: 14 + Math.floor(Math.random() * 16)
      }));
    }
    this.camX = (this.world.width - this.viewW) * 0.5;
    this.camY = (this.world.height - this.viewH) * 0.5;
  };

  NaiwaSnakeGame.prototype.startRun = function (modeId) {
    this.modeId = modeId || this.modeId || 'timed_3m';
    var modeCfg = Cfg.MODES[this.modeId] || Cfg.MODES.timed_3m;
    this.timeLeft = modeCfg.durationSec;
    this.elapsed = 0;

    this.world.reset();
    this.snakes = [];
    this.pendingRespawns = [];

    this.player = new NS.SnakeEntity({
      isPlayer: true,
      id: 'naiwa',
      name: '我(大笑奶蛙)',
      x: this.world.width * 0.5,
      y: this.world.height * 0.5,
      startLength: Cfg.PLAYER_START_LENGTH,
      minLength: Cfg.PLAYER_START_LENGTH,
      invulnTimer: 2.0
    });
    this.snakes.push(this.player);

    for (var i = 0; i < Cfg.AI_ARCHETYPES.length; i++) {
      this.spawnAISnake(Cfg.AI_ARCHETYPES[i], 14 + Math.floor(Math.random() * 18));
    }

    this.camX = this.player.x - this.viewW * 0.5;
    this.camY = this.player.y - this.viewH * 0.5;
    this.state = 'playing';
    if (document.body) document.body.classList.add('playing');
    this.syncModals();
    this.updateHud();
    if (Audio) {
      Audio.ensure();
      if (Audio.unlockLaugh) Audio.unlockLaugh();
      if (Audio.setBoostLaugh) Audio.setBoostLaugh(false);
    }
  };

  NaiwaSnakeGame.prototype.spawnAISnake = function (arch, startLen) {
    var angle = Math.random() * Math.PI * 2;
    var dist = 360 + Math.random() * 680;
    var sx = Math.max(200, Math.min(this.world.width - 200, this.world.width * 0.5 + Math.cos(angle) * dist));
    var sy = Math.max(200, Math.min(this.world.height - 200, this.world.height * 0.5 + Math.sin(angle) * dist));
    var ai = new NS.SnakeEntity({
      isPlayer: false,
      id: arch.id,
      name: arch.name,
      segSprite: arch.segSprite,
      tier: arch.tier,
      lovesNaishi: arch.lovesNaishi,
      speedMul: arch.speedMul,
      x: sx,
      y: sy,
      startLength: startLen || (12 + Math.floor(Math.random() * 12)),
      invulnTimer: 1.5
    });
    ai._arch = arch;
    this.snakes.push(ai);
    return ai;
  };

  NaiwaSnakeGame.prototype.syncModals = function () {
    if (this.dom.startModal) this.dom.startModal.classList.toggle('hidden', this.state !== 'menu');
    if (this.dom.pauseModal) this.dom.pauseModal.classList.toggle('hidden', this.state !== 'paused');
    if (this.dom.endModal) this.dom.endModal.classList.toggle('hidden', this.state !== 'ended');
    if (this.dom.touchLayer) {
      var isTouch = ('ontouchstart' in global) || (global.navigator && global.navigator.maxTouchPoints > 0);
      this.dom.touchLayer.classList.toggle('hidden', !isTouch || this.state !== 'playing');
    }
  };

  NaiwaSnakeGame.prototype.bindEvents = function () {
    var self = this;

    // 模式选择
    var modeBtns = document.querySelectorAll('.mode-btn');
    for (var i = 0; i < modeBtns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          for (var j = 0; j < modeBtns.length; j++) modeBtns[j].classList.remove('active');
          btn.classList.add('active');
          self.modeId = btn.getAttribute('data-mode') || 'timed_3m';
        });
      })(modeBtns[i]);
    }

    if (this.dom.btnStart) this.dom.btnStart.addEventListener('click', function () { self.startRun(self.modeId); });
    if (this.dom.btnRetry) this.dom.btnRetry.addEventListener('click', function () { self.startRun(self.modeId); });
    if (this.dom.btnPauseRestart) this.dom.btnPauseRestart.addEventListener('click', function () { self.startRun(self.modeId); });
    if (this.dom.btnResume) this.dom.btnResume.addEventListener('click', function () { self.togglePause(false); });
    if (this.dom.btnPause) this.dom.btnPause.addEventListener('click', function () { self.togglePause(); });
    if (this.dom.btnPauseMenu || this.dom.btnEndMenu) {
      var goMenu = function () {
        self.state = 'menu';
        if (Audio && Audio.setBoostLaugh) Audio.setBoostLaugh(false);
        if (document.body) document.body.classList.remove('playing');
        self.setupDemoCover();
        self.syncModals();
      };
      if (this.dom.btnPauseMenu) this.dom.btnPauseMenu.addEventListener('click', goMenu);
      if (this.dom.btnEndMenu) this.dom.btnEndMenu.addEventListener('click', goMenu);
    }

    if (this.dom.btnMute) {
      this.dom.btnMute.addEventListener('click', function () {
        if (!Audio) return;
        var m = Audio.setMuted(!Audio.getMuted());
        self.dom.btnMute.textContent = m ? '🔇' : '🔊';
      });
    }

    var openBoard = function () {
      if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
        global.PlayroomStore.openModal('naiwa-snake');
      }
    };
    if (this.dom.btnOpenBoardStart) this.dom.btnOpenBoardStart.addEventListener('click', openBoard);
    if (this.dom.btnOpenBoardEnd) this.dom.btnOpenBoardEnd.addEventListener('click', openBoard);

    global.addEventListener('keydown', function (e) {
      self.keys[e.code] = true;
      if (e.code === 'Space' && self.state === 'playing') e.preventDefault();
      if (e.code === 'Escape' && (self.state === 'playing' || self.state === 'paused')) self.togglePause();
    });
    global.addEventListener('keyup', function (e) { self.keys[e.code] = false; });

    if (this.canvas) {
      var lastTouchMs = 0;
      this.canvas.addEventListener('mousemove', function (e) {
        if (performance.now() - lastTouchMs < 600) return;
        self.pointerActive = true;
        self.mouseScreenX = e.clientX;
        self.mouseScreenY = e.clientY;
      });
      this.canvas.addEventListener('mousedown', function (e) {
        if (performance.now() - lastTouchMs < 600) return;
        if (e.button === 0) self.mouseDownBoost = true;
      });
      global.addEventListener('mouseup', function () { self.mouseDownBoost = false; });
    }

    // 移动端虚拟摇杆与加速按钮（支持左半屏随点随控 + 原摇杆区 + 多指互不干扰）
    var joyTouchId = null;
    var joyOriginX = 0;
    var joyOriginY = 0;
    var updateJoyAt = function (clientX, clientY) {
      var dx = clientX - joyOriginX;
      var dy = clientY - joyOriginY;
      var maxR = 42;
      var dist = Math.hypot(dx, dy);
      if (dist > 6) {
        self.joyActive = true;
        self.joyAngle = Math.atan2(dy, dx);
        self.joyMag = Math.min(1, dist / maxR);
      }
      var clamped = Math.min(maxR, dist);
      var kx = dist > 0 ? (dx / dist) * clamped : 0;
      var ky = dist > 0 ? (dy / dist) * clamped : 0;
      if (self.dom.joystickKnob) {
        self.dom.joystickKnob.style.transform = 'translate(calc(-50% + ' + kx.toFixed(1) + 'px), calc(-50% + ' + ky.toFixed(1) + 'px))';
      }
    };
    var endJoy = function () {
      joyTouchId = null;
      self.joyActive = false;
      if (self.dom.joystickKnob) self.dom.joystickKnob.style.transform = 'translate(-50%, -50%)';
    };
    var onJoyEndEvent = function (e) {
      if (joyTouchId === null) return;
      for (var i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === joyTouchId) {
          endJoy();
          return;
        }
      }
    };

    if (this.dom.joystickZone) {
      this.dom.joystickZone.addEventListener('touchstart', function (e) {
        if (!e.changedTouches.length) return;
        lastTouchMs = performance.now();
        e.preventDefault();
        if (joyTouchId !== null) return;
        var rect = self.dom.joystickZone.getBoundingClientRect();
        joyOriginX = rect.left + rect.width * 0.5;
        joyOriginY = rect.top + rect.height * 0.5;
        joyTouchId = e.changedTouches[0].identifier;
        updateJoyAt(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
      }, { passive: false });
      this.dom.joystickZone.addEventListener('touchmove', function (e) {
        for (var i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === joyTouchId) {
            e.preventDefault();
            updateJoyAt(e.changedTouches[i].clientX, e.changedTouches[i].clientY);
          }
        }
      }, { passive: false });
      this.dom.joystickZone.addEventListener('touchend', onJoyEndEvent);
      this.dom.joystickZone.addEventListener('touchcancel', onJoyEndEvent);
    }

    if (this.canvas) {
      this.canvas.addEventListener('touchstart', function (e) {
        if (self.state !== 'playing' || !e.changedTouches.length) return;
        lastTouchMs = performance.now();
        if (joyTouchId !== null) return;
        var t = e.changedTouches[0];
        if (t.clientX <= global.innerWidth * 0.58) {
          e.preventDefault();
          joyTouchId = t.identifier;
          joyOriginX = t.clientX;
          joyOriginY = t.clientY;
          updateJoyAt(t.clientX, t.clientY);
        }
      }, { passive: false });
      this.canvas.addEventListener('touchmove', function (e) {
        if (joyTouchId === null) return;
        for (var i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === joyTouchId) {
            e.preventDefault();
            updateJoyAt(e.changedTouches[i].clientX, e.changedTouches[i].clientY);
          }
        }
      }, { passive: false });
      this.canvas.addEventListener('touchend', onJoyEndEvent);
      this.canvas.addEventListener('touchcancel', onJoyEndEvent);
    }

    if (this.dom.btnTouchBoost) {
      var boostTouchId = null;
      var setBoost = function (on) {
        self.touchBoost = on;
        self.dom.btnTouchBoost.classList.toggle('active', on);
      };
      this.dom.btnTouchBoost.addEventListener('touchstart', function (e) {
        lastTouchMs = performance.now();
        e.preventDefault();
        if (e.changedTouches.length) boostTouchId = e.changedTouches[0].identifier;
        setBoost(true);
      }, { passive: false });
      var onBoostTouchEnd = function (e) {
        if (boostTouchId === null) { setBoost(false); return; }
        for (var i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === boostTouchId) {
            boostTouchId = null;
            setBoost(false);
            return;
          }
        }
      };
      this.dom.btnTouchBoost.addEventListener('touchend', onBoostTouchEnd);
      this.dom.btnTouchBoost.addEventListener('touchcancel', onBoostTouchEnd);
      this.dom.btnTouchBoost.addEventListener('mousedown', function () {
        if (performance.now() - lastTouchMs < 600) return;
        setBoost(true);
      });
      global.addEventListener('mouseup', function () {
        if (performance.now() - lastTouchMs < 600) return;
        setBoost(false);
      });
    }

    global.addEventListener('resize', function () { self.resize(); });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          self.pagePaused = true;
          if (self.rafId) { cancelAnimationFrame(self.rafId); self.rafId = 0; }
          self.accumulator = 0;
          self.lastRenderMs = 0;
          self.keys = Object.create(null);
          self.mouseDownBoost = false;
          self.touchBoost = false;
          if (Audio && Audio.suspend) Audio.suspend();
        } else {
          self.pagePaused = false;
          self.lastFrameMs = performance.now();
          self.lastRenderMs = 0;
          if (Audio && Audio.resume) Audio.resume();
          if (!self.rafId) self.rafId = requestAnimationFrame(self._boundLoop);
        }
      });
    }
  };

  NaiwaSnakeGame.prototype.togglePause = function (force) {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    var next = typeof force === 'boolean' ? force : this.state === 'playing';
    this.state = next ? 'paused' : 'playing';
    if (next && Audio && Audio.setBoostLaugh) Audio.setBoostLaugh(false);
    this.syncModals();
  };

  NaiwaSnakeGame.prototype.applyPlayerInput = function () {
    if (!this.player || !this.player.alive) return;
    var kx = (this.keys.KeyD || this.keys.ArrowRight ? 1 : 0) - (this.keys.KeyA || this.keys.ArrowLeft ? 1 : 0);
    var ky = (this.keys.KeyS || this.keys.ArrowDown ? 1 : 0) - (this.keys.KeyW || this.keys.ArrowUp ? 1 : 0);
    if (kx !== 0 || ky !== 0) {
      this.player.targetAngle = Math.atan2(ky, kx);
      this.pointerActive = false;
    } else if (this.joyActive) {
      this.player.targetAngle = this.joyAngle;
    } else if (this.pointerActive) {
      var worldMX = this.mouseScreenX + this.camX;
      var worldMY = this.mouseScreenY + this.camY;
      var dx = worldMX - this.player.x;
      var dy = worldMY - this.player.y;
      if (dx * dx + dy * dy > 144) {
        this.player.targetAngle = Math.atan2(dy, dx);
      }
    }
    this.player.boosting = !!(this.keys.Space || this.keys.ShiftLeft || this.mouseDownBoost || this.touchBoost);
  };

  NaiwaSnakeGame.prototype.step = function (dt) {
    this.timeSec += dt;
    this.world.update(dt);

    if (this.state === 'playing') {
      this.elapsed += dt;
      if (this.modeId === 'timed_3m') {
        this.timeLeft = Math.max(0, this.timeLeft - dt);
        if (this.timeLeft <= 0) {
          this.finishGame('TIME UP!', '3 分钟争霸赛时间到！');
          return;
        }
      }
      this.applyPlayerInput();
    }

    var self = this;
    var callbacks = {
      onEat: function (sn, food) {
        if (sn.isPlayer && Audio) {
          if (food.kind === 'naicha' || food.kind === 'naiping' || food.kind === 'naishi') {
            Audio.playPowerup(food.kind);
          } else {
            Audio.playEat(food.kind === 'naidan');
          }
        }
      },
      onShieldBlock: function (sn) {
        if (sn.isPlayer) {
          self.world.addFloatText(sn.x, sn.y - 30, '🍼 奶瓶护盾反杀!', '#7dd3fc');
          if (Audio) Audio.playShieldBlock();
        }
      },
      onDeath: function (victim, killer) {
        if (victim.isPlayer) {
          if (Audio) Audio.playGameOver();
          self.finishGame('OUT!', killer ? ('被 ' + killer.name + ' 拦截淘汰！') : '撞到边界墙淘汰！');
        } else {
          if (killer && killer.isPlayer && Audio) Audio.playKill();
          if (victim._arch) {
            self.pendingRespawns.push({ arch: victim._arch, delay: 2.5 });
          }
        }
      }
    };

    for (var i = 0; i < this.snakes.length; i++) {
      this.snakes[i].update(dt, this.world, this.snakes, callbacks);
    }

    NS.resolveSnakeCollisions(this.snakes, this.world, callbacks);

    // 同步玩家加速大笑音效（仅在有效加速推进时循环播放，松开/耗尽长度/死亡/暂停/切后台立即停止复位）
    if (Audio && Audio.setBoostLaugh) {
      var playingBoost = (this.state === 'playing' && this.player && this.player.alive && this.player.isValidBoosting);
      Audio.setBoostLaugh(playingBoost);
    }

    // 清理死亡 AI 并补位重生
    for (var k = this.snakes.length - 1; k >= 0; k--) {
      if (!this.snakes[k].alive && !this.snakes[k].isPlayer) {
        this.snakes.splice(k, 1);
      }
    }
    for (var r = this.pendingRespawns.length - 1; r >= 0; r--) {
      this.pendingRespawns[r].delay -= dt;
      if (this.pendingRespawns[r].delay <= 0) {
        var arch = this.pendingRespawns[r].arch;
        this.pendingRespawns.splice(r, 1);
        this.spawnAISnake(arch, 12 + Math.floor(Math.random() * 14));
      }
    }

    // 平滑摄像机（修复超宽屏 viewW > world.width 时镜头偏移 Bug）
    var maxCamX = Math.max(0, this.world.width - this.viewW);
    var maxCamY = Math.max(0, this.world.height - this.viewH);
    if (this.state === 'playing' && this.player) {
      var tx = this.viewW >= this.world.width ? (this.world.width - this.viewW) * 0.5 : Math.max(0, Math.min(maxCamX, this.player.x - this.viewW * 0.5));
      var ty = this.viewH >= this.world.height ? (this.world.height - this.viewH) * 0.5 : Math.max(0, Math.min(maxCamY, this.player.y - this.viewH * 0.5));
      this.camX += (tx - this.camX) * Math.min(1, dt * 8);
      this.camY += (ty - this.camY) * Math.min(1, dt * 8);
    } else if (this.state === 'menu' && this.snakes.length > 0) {
      var leader = this.snakes[0];
      var mtx = this.viewW >= this.world.width ? (this.world.width - this.viewW) * 0.5 : Math.max(0, Math.min(maxCamX, leader.x - this.viewW * 0.5));
      var mty = this.viewH >= this.world.height ? (this.world.height - this.viewH) * 0.5 : Math.max(0, Math.min(maxCamY, leader.y - this.viewH * 0.5));
      this.camX += (mtx - this.camX) * Math.min(1, dt * 3);
      this.camY += (mty - this.camY) * Math.min(1, dt * 3);
    }

    this.hudTickTimer += dt;
    if (this.hudTickTimer >= 0.15) {
      this.hudTickTimer = 0;
      this.updateHud();
    }
  };

  NaiwaSnakeGame.prototype.updateHud = function () {
    if (!this.player) return;
    if (this.dom.hudLength) this.dom.hudLength.textContent = String(Math.floor(this.player.lengthFloat));
    if (this.dom.hudScore) this.dom.hudScore.textContent = String(Math.floor(this.player.score));
    if (this.dom.hudKills) this.dom.hudKills.textContent = String(this.player.kills);

    if (this.dom.hudModeLabel && this.dom.hudTimer) {
      if (this.modeId === 'timed_3m') {
        this.dom.hudModeLabel.textContent = '3分钟争霸';
        var sec = Math.ceil(this.timeLeft);
        var m = Math.floor(sec / 60);
        var s = sec % 60;
        this.dom.hudTimer.textContent = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
      } else {
        this.dom.hudModeLabel.textContent = '无尽吞噬';
        var el = Math.floor(this.elapsed);
        var em = Math.floor(el / 60);
        var es = el % 60;
        this.dom.hudTimer.textContent = (em < 10 ? '0' : '') + em + ':' + (es < 10 ? '0' : '') + es;
      }
    }

    if (this.dom.buffMagnet) {
      this.dom.buffMagnet.classList.toggle('hidden', this.player.magnetTimer <= 0);
      if (this.player.magnetTimer > 0) this.dom.buffMagnet.textContent = '🧋 吸金磁铁 ' + this.player.magnetTimer.toFixed(1) + 's';
    }
    if (this.dom.buffShield) {
      this.dom.buffShield.classList.toggle('hidden', this.player.shield <= 0);
      if (this.player.shield > 0) this.dom.buffShield.textContent = '🍼 奶瓶反杀盾 ×' + this.player.shield;
    }
    if (this.dom.buffNaishi) {
      this.dom.buffNaishi.classList.toggle('hidden', this.player.naishiTimer <= 0);
      if (this.player.naishiTimer > 0) this.dom.buffNaishi.textContent = '💩 喷射狂笑无敌 ' + this.player.naishiTimer.toFixed(1) + 's';
    }

    // 实时前 5 长度榜
    if (this.dom.liveBoardList) {
      var sorted = this.snakes.slice().filter(function (s) { return s.alive; });
      sorted.sort(function (a, b) { return b.lengthFloat - a.lengthFloat; });
      var html = '';
      for (var i = 0; i < Math.min(5, sorted.length); i++) {
        var s = sorted[i];
        html += '<li class="' + (s.isPlayer ? 'is-player' : '') + '"><span>' + s.name + '</span><strong>' + Math.floor(s.lengthFloat) + '</strong></li>';
      }
      this.dom.liveBoardList.innerHTML = html;
    }
  };

  NaiwaSnakeGame.prototype.finishGame = function (badge, subtitle) {
    if (this.state === 'ended') return;
    this.state = 'ended';
    if (Audio && Audio.setBoostLaugh) Audio.setBoostLaugh(false);
    if (document.body) document.body.classList.remove('playing');

    var sorted = this.snakes.slice().sort(function (a, b) { return b.lengthFloat - a.lengthFloat; });
    var myRankIdx = 1;
    for (var i = 0; i < sorted.length; i++) {
      if (sorted[i].isPlayer) { myRankIdx = i + 1; break; }
    }

    var finalScore = this.player ? Math.floor(this.player.score + this.player.maxLength * 5) : 0;
    var maxLen = this.player ? this.player.maxLength : Cfg.PLAYER_START_LENGTH;
    var kills = this.player ? this.player.kills : 0;

    if (this.dom.endBadge) this.dom.endBadge.textContent = badge;
    if (this.dom.endTitle) this.dom.endTitle.textContent = this.modeId === 'timed_3m' ? '3 分钟争霸赛结算' : '无尽吞噬战绩';
    if (this.dom.endSub) this.dom.endSub.textContent = subtitle || '精彩的对决！';
    if (this.dom.endScore) this.dom.endScore.textContent = String(finalScore);
    if (this.dom.endMaxLen) this.dom.endMaxLen.textContent = String(maxLen);
    if (this.dom.endKills) this.dom.endKills.textContent = String(kills);
    if (this.dom.endRank) this.dom.endRank.textContent = '第 ' + myRankIdx + ' 名';

    if (global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function') {
      global.PlayroomStore.submitScore('naiwa-snake', finalScore, {
        mode: this.modeId === 'timed_3m' ? '3分钟争霸' : '无尽模式',
        maxLength: maxLen,
        kills: kills
      });
    }

    this.syncModals();
  };

  NaiwaSnakeGame.prototype.render = function () {
    if (!this.ctx) return;
    var ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.save();
    ctx.translate(-this.camX, -this.camY);

    this.world.draw(ctx, this.camX, this.camY, this.viewW, this.viewH, this.timeSec);
    var leaderSnake = null;
    for (var li = 0; li < this.snakes.length; li++) {
      if (this.snakes[li].alive && (!leaderSnake || this.snakes[li].lengthFloat > leaderSnake.lengthFloat)) {
        leaderSnake = this.snakes[li];
      }
    }
    for (var i = 0; i < this.snakes.length; i++) {
      this.snakes[i].draw(ctx, this.camX, this.camY, this.viewW, this.viewH, this.timeSec, this.snakes[i] === leaderSnake);
    }

    ctx.restore();
    this.renderMinimap();
  };

  NaiwaSnakeGame.prototype.renderMinimap = function () {
    var mctx = this.miniCtx;
    if (!mctx || !this.miniCanvas) return;
    var mw = this.miniCanvas.width;
    var mh = this.miniCanvas.height;
    mctx.clearRect(0, 0, mw, mh);
    mctx.fillStyle = 'rgba(10, 24, 15, 0.85)';
    mctx.fillRect(0, 0, mw, mh);

    var sx = mw / this.world.width;
    var sy = mh / this.world.height;

    // 高分尸堆提示
    mctx.fillStyle = '#FFE875';
    for (var p = 0; p < this.world.corpsePiles.length; p++) {
      var cp = this.world.corpsePiles[p];
      mctx.fillRect(cp.x * sx - 2, cp.y * sy - 2, 4, 4);
    }

    // 找出第 1 名
    var topSnake = null;
    for (var i = 0; i < this.snakes.length; i++) {
      var sn = this.snakes[i];
      if (!sn.alive) continue;
      if (!topSnake || sn.lengthFloat > topSnake.lengthFloat) topSnake = sn;
    }

    for (var j = 0; j < this.snakes.length; j++) {
      var s = this.snakes[j];
      if (!s.alive) continue;
      mctx.fillStyle = s.isPlayer ? '#38bdf8' : '#f87171';
      mctx.beginPath();
      mctx.arc(s.x * sx, s.y * sy, s.isPlayer ? 4 : 2.6, 0, Math.PI * 2);
      mctx.fill();
      if (s === topSnake) {
        mctx.fillStyle = '#FFE045';
        mctx.font = 'bold 10px sans-serif';
        mctx.textAlign = 'center';
        mctx.fillText('👑', s.x * sx, Math.max(10, s.y * sy - 5));
      }
    }
  };

  NaiwaSnakeGame.prototype.loop = function (now) {
    if (this.pagePaused || (typeof document !== 'undefined' && document.hidden)) {
      this.rafId = 0;
      return;
    }
    this.rafId = requestAnimationFrame(this._boundLoop);
    if (this.lastRenderMs && (now - this.lastRenderMs) < MIN_RENDER_INTERVAL_MS) return;
    this.lastRenderMs = now;

    if (!this.lastFrameMs) this.lastFrameMs = now;
    var frameDt = Math.min(0.08, Math.max(0, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;

    if (this.state === 'playing' || this.state === 'menu') {
      this.accumulator += frameDt;
      var steps = 0;
      while (this.accumulator >= FIXED_DT && steps < 4) {
        this.step(FIXED_DT);
        this.accumulator -= FIXED_DT;
        steps++;
        if (this.state === 'ended') { this.accumulator = 0; break; }
      }
    }

    this.render();
  };

  function boot() {
    global.NaiwaSnakeGameInstance = new NaiwaSnakeGame();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
