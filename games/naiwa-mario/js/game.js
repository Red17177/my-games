(function (global) {
  'use strict';

  var NM = (global.NaiwaMario = global.NaiwaMario || {});

  var VIEW_W = 960;
  var VIEW_H = 540;
  var FIXED_DT = 1 / 60;
  var MAX_FRAME_DT = 0.05;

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

  // ==================== 键盘 + 触屏统一输入管理 ====================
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
    this.touchPointers = Object.create(null); // pointerId -> { action, el }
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
  };

  InputController.prototype.detectTouchDevice = function () {
    return !!(
      'ontouchstart' in global ||
      (global.navigator && global.navigator.maxTouchPoints > 0) ||
      (global.matchMedia && global.matchMedia('(pointer: coarse)').matches)
    );
  };

  InputController.prototype.bindTouchDom = function (rootEl) {
    if (!rootEl || this.touchRoot) return;
    this.touchRoot = rootEl;
    var self = this;

    rootEl.addEventListener('contextmenu', function (e) {
      e.preventDefault();
    });

    var buttons = rootEl.querySelectorAll('.t-btn[data-action]');
    buttons.forEach(function (btn) {
      var action = btn.getAttribute('data-action');

      var release = function (e) {
        var entry = self.touchPointers[e.pointerId];
        if (!entry) return;
        delete self.touchPointers[e.pointerId];
        if (self.touchCounts[entry.action] > 0) {
          self.touchCounts[entry.action]--;
        }
        if (self.touchCounts[entry.action] <= 0) {
          self.touchCounts[entry.action] = 0;
          entry.el.classList.remove('active');
        }
      };

      btn.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        if (NM.Audio) NM.Audio.ensure();
        if (self.touchPointers[e.pointerId]) return;
        self.touchPointers[e.pointerId] = { action: action, el: btn };
        self.touchCounts[action] = (self.touchCounts[action] || 0) + 1;
        btn.classList.add('active');
        try {
          btn.setPointerCapture(e.pointerId);
        } catch (err) {}
      });

      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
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
    for (var pid in this.touchPointers) {
      if (Object.prototype.hasOwnProperty.call(this.touchPointers, pid)) {
        var entry = this.touchPointers[pid];
        if (entry && entry.el) entry.el.classList.remove('active');
      }
    }
    this.touchPointers = Object.create(null);
    this.touchCounts.left = 0;
    this.touchCounts.right = 0;
    this.touchCounts.down = 0;
    this.touchCounts.dash = 0;
    this.touchCounts.jump = 0;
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
    this._cacheDom();
    this.ctx = this.dom.canvas.getContext('2d');
    this.input = new InputController();
    this.effects = new NM.Entities.EffectsSystem();

    this.selectedLevel = 0;
    this.levelIndex = 0;
    this.level = null;
    this.player = null;
    this.enemies = [];
    this.powerups = [];

    // 进度与状态
    this.state = 'menu'; // menu | playing | paused | respawning | clearing | stageClear | gameOver
    this.score = 0;
    this.coins = 0;
    this.lives = 3;
    this.flagBonus = 0;

    this.camX = 0;
    this.timeSec = 0;
    this.respawnTimer = 0;
    this.clearTimer = 0;
    this.bannerTimer = 0;

    this.lastFrameTime = performance.now();
    this.accumulator = 0;

    this._initTouch();
    this._bindUI();
    this._bindHotkeys();

    // 加载预览关卡作为开始菜单后的生动背景
    this._loadLevel(0, true);
    this.state = 'menu';
    this._syncModals();
    requestAnimationFrame(this._loop.bind(this));
  }

  NaiwaGame.prototype._cacheDom = function () {
    var $ = function (id) {
      return document.getElementById(id);
    };
    this.dom = {
      canvas: $('gameCanvas'),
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

      touchControls: $('touchControls')
    };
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
        }
      },
      { once: true, passive: true }
    );
  };

  NaiwaGame.prototype._syncTouchButton = function () {
    if (this.dom.btnTouchToggle) {
      this.dom.btnTouchToggle.classList.toggle('active', this.input.touchEnabled);
    }
  };

  NaiwaGame.prototype._bindUI = function () {
    var self = this;

    // 选关按钮
    if (this.dom.levelPicker) {
      var lvBtns = this.dom.levelPicker.querySelectorAll('.level-btn');
      lvBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          lvBtns.forEach(function (b) {
            b.classList.remove('active');
          });
          btn.classList.add('active');
          self.selectedLevel = parseInt(btn.getAttribute('data-level'), 10) || 0;
          self._loadLevel(self.selectedLevel, true);
        });
      });
    }

    this.dom.btnStartGame.addEventListener('click', function () {
      if (NM.Audio) NM.Audio.ensure();
      self.startNewRun(self.selectedLevel);
    });

    this.dom.btnTouchToggle.addEventListener('click', function () {
      self.input.setTouchEnabled(!self.input.touchEnabled);
      self._syncTouchButton();
      self.input.setTouchVisible(self.state === 'playing');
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
      self.startNewRun(self.levelIndex);
    });

    this.dom.btnOverMenu.addEventListener('click', function () {
      self.openMenu();
    });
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
    this.state = 'menu';
    this.input.reset();
    this._syncModals();
  };

  NaiwaGame.prototype.startNewRun = function (startLevelIdx) {
    this.score = 0;
    this.coins = 0;
    this.lives = 3;
    this.startLevel(startLevelIdx || 0, false);
  };

  NaiwaGame.prototype.startLevel = function (idx, keepBuffs) {
    var prevShield = keepBuffs && this.player ? this.player.hasShield : false;
    var prevBubble = keepBuffs && this.player ? this.player.hasBubble : false;

    this._loadLevel(idx, false);
    if (keepBuffs && this.player) {
      this.player.hasShield = prevShield;
      this.player.hasBubble = prevBubble;
    }

    this.state = 'playing';
    this.input.reset();
    this._syncModals();
    this._updateHud();
    this._showBanner('WORLD ' + this.level.code, this.level.name + ' · ' + this.level.subtitle, 2.2);
  };

  NaiwaGame.prototype.restartCurrentLevel = function () {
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
      // 从存档点复活，并重新刷新未清理完的局部敌人状态
      this.player.resetAt(cp.x - this.player.w * 0.5, cp.y, false);
      this.camX = Math.max(0, Math.min(this.level.width - VIEW_W, this.player.x - VIEW_W * 0.34));
      this.state = 'playing';
      this.input.reset();
      this._syncModals();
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
    this.input.reset();

    if (allCleared) {
      this.dom.gameOverBadge.textContent = '★ ALL STAGES CLEAR ★';
      this.dom.gameOverTitle.textContent = '超级奶蛙大获全胜！';
      this.dom.gameOverSub.textContent = '你成功征服了阳光草地、遗迹砖阵与浮空云端全部 3 大关卡！';
      this.dom.btnRetry.textContent = '从 1-1 再玩一次';
      if (NM.Audio) NM.Audio.playStageClear();
    } else {
      this.dom.gameOverBadge.textContent = 'GAME OVER';
      this.dom.gameOverTitle.textContent = '奶蛙力竭啦';
      this.dom.gameOverSub.textContent = '拍拍圆肚皮，再来挑战一次吧！';
      this.dom.btnRetry.textContent = '重新挑战';
      if (NM.Audio) NM.Audio.playGameOver();
    }

    this.dom.finalScoreVal.textContent = padScore(this.score);
    this.dom.finalCoinsVal.textContent = String(this.coins);
    this._syncModals();
  };

  NaiwaGame.prototype._showStageClearModal = function () {
    if (this.levelIndex + 1 >= NM.Levels.COUNT) {
      this._triggerGameOver(true);
      return;
    }

    this.state = 'stageClear';
    this.input.reset();
    this.dom.clearTitle.textContent = this.level.code + ' ' + this.level.name + ' 通关！';
    this.dom.clearScore.textContent = padScore(this.score);
    this.dom.clearCoins.textContent = String(this.coins);
    this.dom.clearFlagBonus.textContent = '+' + this.flagBonus;
    this.dom.btnNextLevel.textContent = '进入下一关 (' + NM.Levels.getMeta(this.levelIndex + 1).code + ') →';
    this._syncModals();
  };

  NaiwaGame.prototype._syncModals = function () {
    this.dom.startModal.classList.toggle('hidden', this.state !== 'menu');
    this.dom.pauseModal.classList.toggle('hidden', this.state !== 'paused');
    this.dom.clearModal.classList.toggle('hidden', this.state !== 'stageClear');
    this.dom.gameOverModal.classList.toggle('hidden', this.state !== 'gameOver');

    this.dom.btnPause.textContent = this.state === 'paused' ? '▶ 继续' : '⏸ 暂停';
    this.input.setTouchVisible(this.state === 'playing');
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
      this.dom.buffBubble.classList.toggle('hidden', !this.player.hasBubble);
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

    // 2. 裂纹砖：大肚冲撞（side）、千斤坠（top）或头顶（bottom）皆可直接撞碎！
    if (tile.type === 'cracked') {
      this.level.setTile(col, row, null);
      this._knockEnemiesAboveTile(col, row);
      this.effects.spawnBrickShards(cx, cy, '#b97b45');
      this._addScore(60, cx, cy - 10, hitFrom === 'side' ? 'CRASH! +60' : '+60', '#ffd53d');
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
  NaiwaGame.prototype._handleSlamLand = function (x, y) {
    this.effects.spawnSlamShockwave(x, y);
    this.effects.spawnText(x, y - 48, '千斤坠 DUANG!', '#ff8c2b');

    var radius = 158;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.alive) continue;
      var ex = e.x + e.w * 0.5;
      var ey = e.y + e.h * 0.5;
      var dx = ex - x;
      var dy = ey - y;
      if (Math.abs(dx) <= radius && Math.abs(dy) <= 92) {
        e.launch(dx >= 0 ? 1 : -1, 490);
        this._addScore(200, ex, ey - 10, '震飞 +200', '#ffd53d');
      }
    }
  };

  NaiwaGame.prototype._checkCoinsAndPowerups = function () {
    var p = this.player;
    var pcx = p.x + p.w * 0.5;
    var pcy = p.y + p.h * 0.5;

    // 1. 收集悬浮金币
    for (var i = 0; i < this.level.coins.length; i++) {
      var c = this.level.coins[i];
      if (c.collected) continue;
      var dx = pcx - c.x;
      var dy = pcy - c.y;
      if (dx * dx + dy * dy <= 28 * 28) {
        c.collected = true;
        this.coins += 1;
        this._addScore(50, c.x, c.y - 12, '+50', '#ffd53d');
        this.effects.spawnDust(c.x, c.y, 4);
        if (NM.Audio) NM.Audio.playCoin();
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

      // 情况 A：大肚冲撞无敌撞飞一切（含尖刺怪！）
      if (p.isDashing()) {
        e.launch(dirFromPlayer, 460);
        this.effects.spawnBounceRing(ecx, ecy, '#ffd53d');
        this.effects.addShake(5);
        this._addScore(200, ecx, e.y - 10, 'DUANG! +200', '#ffd53d');
        if (NM.Audio) NM.Audio.playStomp();
        continue;
      }

      // 情况 B：空中千斤坠直接压飞任何怪
      if (p.isSlamming()) {
        e.launch(dirFromPlayer, 510);
        this.effects.spawnBounceRing(ecx, ecy, '#ff8c2b');
        this.effects.addShake(6);
        this._addScore(200, ecx, e.y - 10, '压飞 +200', '#ff8c2b');
        if (NM.Audio) NM.Audio.playStomp();
        continue;
      }

      // 情况 C：正常从上方踩踏
      var playerPrevBottom = p.y + p.h - p.vy * FIXED_DT;
      var isStomp = p.vy > 40 && playerPrevBottom <= e.y + e.h * 0.55;

      if (isStomp && !e.isSpikyTop()) {
        e.squash();
        p.bounce(470, 1.12);
        this.effects.spawnBounceRing(ecx, e.y + 4, '#88c999');
        this._addScore(150, ecx, e.y - 12, 'DUANG! +150', '#88c999');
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
          onDust: function (x, y, count) {
            self.effects.spawnDust(x, y, count);
          },
          onBubbleJump: function (x, y) {
            self.effects.spawnBubbles(x, y, 10);
          },
          onSlamLand: function (x, y) {
            self._handleSlamLand(x, y);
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

      for (var i = this.enemies.length - 1; i >= 0; i--) {
        var e = this.enemies[i];
        e.update(dt, this.level, this.camX, VIEW_W, this.timeSec);
        if (e.shouldRemove()) this.enemies.splice(i, 1);
      }

      for (var k = 0; k < this.powerups.length; k++) {
        this.powerups[k].update(dt, this.level);
      }

      this._checkCoinsAndPowerups();
      this._checkEnemyCollisions();
      this._checkCheckpointAndGoal();
      this._updateCamera(dt);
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

    // 2. 应用震屏偏移并绘制关卡、道具、怪物、主角、粒子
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

  NaiwaGame.prototype._loop = function (now) {
    var rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    var frameDt = Math.min(MAX_FRAME_DT, Math.max(0, rawDt));

    if (this.state !== 'paused' && this.state !== 'stageClear' && this.state !== 'gameOver') {
      if (this.state === 'menu') {
        // 菜单背景轻度动画演示
        this.timeSec += frameDt;
        if (this.level) this.level.update(frameDt, this.timeSec);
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
    requestAnimationFrame(this._loop.bind(this));
  };

  global.addEventListener('DOMContentLoaded', function () {
    NM.game = new NaiwaGame();
  });
})(window);
