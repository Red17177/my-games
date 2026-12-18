(function (global) {
  'use strict';

  var Cfg = global.NaiwaShooterConfig;
  var Audio = global.NaiwaShooterAudio;
  var Bullets = global.NaiwaShooterBullets;
  var Enemies = global.NaiwaShooterEnemies;
  var Player = global.NaiwaShooterPlayer;

  var FIXED_DT = 1 / 60;
  var MIN_RENDER_INTERVAL_MS = 15.5;

  function loadHangar() {
    var base = { coins: 0, atk: 0, hp: 0, overdrive: 0, magnet: 0 };
    try {
      var raw = global.localStorage && global.localStorage.getItem(Cfg.HANGAR_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        for (var k in base) {
          if (typeof parsed[k] === 'number' && isFinite(parsed[k]) && parsed[k] >= 0) {
            base[k] = Math.floor(parsed[k]);
          }
        }
      }
    } catch (e) {}
    return base;
  }

  function saveHangar(h) {
    try {
      if (global.localStorage) global.localStorage.setItem(Cfg.HANGAR_KEY, JSON.stringify(h));
    } catch (e) {}
  }

  function getWalletBalance() {
    if (global.PlayroomStore && typeof global.PlayroomStore.getBalance === 'function') {
      return Math.max(0, Math.floor(global.PlayroomStore.getBalance() || 0));
    }
    return 0;
  }

  function formatNaigai(n) {
    if (global.PlayroomStore && typeof global.PlayroomStore.formatCoins === 'function') {
      return global.PlayroomStore.formatCoins(n);
    }
    return String(Math.max(0, Math.floor(Number(n) || 0)));
  }

  function getNaigaiSvg(size, uidPrefix) {
    if (global.PlayroomStore && typeof global.PlayroomStore.getNaigaiIconSvg === 'function') {
      return global.PlayroomStore.getNaigaiIconSvg(size, uidPrefix);
    }
    return '🥛';
  }

  function getUpgradeCost(def, level) {
    if (Cfg && typeof Cfg.getHangarUpgradeCost === 'function') {
      return Cfg.getHangarUpgradeCost(def, level);
    }
    if (def && Array.isArray(def.costs)) {
      return def.costs[level] || 0;
    }
    return 0;
  }

  function migrateLegacyHangarCoins(hangar) {
    if (!hangar || !(hangar.coins > 0)) return null;
    if (!global.PlayroomStore || typeof global.PlayroomStore.migrateLegacyCoins !== 'function') {
      return null;
    }
    var legacyCoins = Math.floor(hangar.coins);
    var res = global.PlayroomStore.migrateLegacyCoins('naiwa-shooter', legacyCoins, 15);
    hangar.coins = 0;
    saveHangar(hangar);
    if (res && res.migrated && res.added > 0) {
      return { legacy: legacyCoins, added: res.added, balance: res.balance };
    }
    return null;
  }

  function buildDemoPoster() {
    var dots = [];
    for (var i = 0; i < 18; i++) {
      var ang = (i / 18) * Math.PI * 2;
      dots.push({ ang: ang, r: 90 + (i % 3) * 42, spd: (i % 2 === 0 ? 1 : -1) * 1.1, col: i % 2 === 0 ? '#f472b6' : '#38bdf8' });
    }
    return { bullets: dots, px: Cfg.LOGICAL_W * 0.5, py: 420 };
  }

  function NaiwaShooterGame() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.hangar = loadHangar();
    this.migrationInfo = migrateLegacyHangarCoins(this.hangar);

    this.state = 'menu'; // menu | playing | paused | ended
    this.selectedWeapon = 'bubble_spread';
    this.selectedDiff = 'arcade';
    this.stageIdx = 0;
    this.score = 0;
    this.kills = 0;

    this.player = new Player(this.selectedWeapon, this.hangar);
    this.bullets = new Bullets();
    this.waves = new Enemies(0, Cfg.DIFFICULTIES.arcade);
    this.demo = buildDemoPoster();

    this.keys = Object.create(null);
    this.pointerActive = false;
    this.pointerX = Cfg.LOGICAL_W * 0.5;
    this.pointerY = Cfg.LOGICAL_H - 125;

    this.scrollY = 0;
    this.timeSec = 0;
    this.hudTimer = 0;
    this.stageBannerTimer = 0;
    this.warningBannerTimer = 0;
    this.dpr = 1;
    this.rafId = 0;
    this.lastFrameMs = 0;
    this.lastRenderMs = 0;
    this.accumulator = 0;
    this.pagePaused = false;
    this._boundLoop = this.loop.bind(this);

    this.cacheDom();
    this.bindEvents();
    this.resize();
    this.refreshHangarUi();
    this.syncModals();
    var self = this;
    if (global.PlayroomStore && typeof global.PlayroomStore.onWalletUpdate === 'function') {
      global.PlayroomStore.onWalletUpdate(function () {
        self.refreshHangarUi();
      });
    }
    this.rafId = requestAnimationFrame(this._boundLoop);
  }

  NaiwaShooterGame.prototype.cacheDom = function () {
    var $ = function (id) { return document.getElementById(id); };
    this.dom = {
      hudStage: $('hudStage'),
      hudScore: $('hudScore'),
      hudCharge: $('hudCharge'),
      hudHpFill: $('hudHpFill'),
      hudHpText: $('hudHpText'),
      hudPower: $('hudPower'),
      hudGraze: $('hudGraze'),
      hudShield: $('hudShield'),
      bossHud: $('bossHud'),
      bossName: $('bossName'),
      bossPhaseBadge: $('bossPhaseBadge'),
      bossHpPct: $('bossHpPct'),
      bossHpFill: $('bossHpFill'),
      warningBanner: $('warningBanner'),
      overdriveBanner: $('overdriveBanner'),
      btnBomb: $('btnBomb'),
      hudBombs: $('hudBombs'),
      btnMute: $('btnMute'),
      btnPause: $('btnPause'),
      startModal: $('startModal'),
      difficultyPicker: $('difficultyPicker'),
      weaponPicker: $('weaponPicker'),
      startNaigaiIcon: $('startNaigaiIcon'),
      hangarCoins: $('hangarCoins'),
      btnOpenHangar: $('btnOpenHangar'),
      btnStart: $('btnStart'),
      btnBoardStart: $('btnBoardStart'),
      hangarModal: $('hangarModal'),
      hangarNaigaiIcon: $('hangarNaigaiIcon'),
      hangarModalCoins: $('hangarModalCoins'),
      hangarMigTip: $('hangarMigTip'),
      hangarList: $('hangarList'),
      btnCloseHangar: $('btnCloseHangar'),
      pauseModal: $('pauseModal'),
      btnResume: $('btnResume'),
      btnPauseRestart: $('btnPauseRestart'),
      btnPauseMenu: $('btnPauseMenu'),
      endModal: $('endModal'),
      endBadge: $('endBadge'),
      endTitle: $('endTitle'),
      endSub: $('endSub'),
      endScore: $('endScore'),
      endStage: $('endStage'),
      endKills: $('endKills'),
      endCoins: $('endCoins'),
      endBalance: $('endBalance'),
      btnRetry: $('btnRetry'),
      btnBoardEnd: $('btnBoardEnd'),
      btnEndMenu: $('btnEndMenu')
    };
  };

  NaiwaShooterGame.prototype.resize = function () {
    if (!this.canvas) return;
    var w = global.innerWidth || 480;
    var h = global.innerHeight || 800;
    var ua = (global.navigator && global.navigator.userAgent) || '';
    var isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) || ((global.navigator && global.navigator.maxTouchPoints > 0) && Math.min(w, h) <= 900);
    this.dpr = Math.min(global.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    this.canvas.width = Math.round(Cfg.LOGICAL_W * this.dpr);
    this.canvas.height = Math.round(Cfg.LOGICAL_H * this.dpr);
  };

  NaiwaShooterGame.prototype.refreshHangarUi = function () {
    var self = this;
    var balance = getWalletBalance();
    var balText = formatNaigai(balance);

    if (this.dom.startNaigaiIcon && !this.dom.startNaigaiIcon.innerHTML) {
      this.dom.startNaigaiIcon.innerHTML = getNaigaiSvg(16, 'ng_start_bar');
    }
    if (this.dom.hangarNaigaiIcon && !this.dom.hangarNaigaiIcon.innerHTML) {
      this.dom.hangarNaigaiIcon.innerHTML = getNaigaiSvg(18, 'ng_hangar_head');
    }
    if (this.dom.hangarCoins) this.dom.hangarCoins.textContent = balText;
    if (this.dom.hangarModalCoins) this.dom.hangarModalCoins.textContent = balText;
    if (this.dom.hangarMigTip) {
      if (this.migrationInfo && this.migrationInfo.added > 0) {
        this.dom.hangarMigTip.textContent = '已自动将旧机库 ' + this.migrationInfo.legacy + ' 金币按 15:1 无损折算为 +' + formatNaigai(this.migrationInfo.added) + ' 奶盖并存入全站钱包！';
        this.dom.hangarMigTip.classList.remove('hidden');
      } else {
        this.dom.hangarMigTip.classList.add('hidden');
      }
    }
    if (!this.dom.hangarList) return;

    var html = '';
    for (var i = 0; i < Cfg.HANGAR_DEFS.length; i++) {
      var def = Cfg.HANGAR_DEFS[i];
      var lv = this.hangar[def.key] || 0;
      var cost = getUpgradeCost(def, lv);
      var maxed = lv >= def.max;
      var canBuy = !maxed && cost > 0 && balance >= cost;
      var btnInner = maxed
        ? '已满级'
        : ('<span>升级</span>' + getNaigaiSvg(14, 'ng_upg_' + def.key) + '<span>' + formatNaigai(cost) + '</span>');
      html += '<div class="hangar-item">' +
        '<div><b>' + def.name + ' Lv.' + lv + '/' + def.max + '</b><span>' + def.desc + '</span></div>' +
        '<button type="button" class="btn-primary btn-sm hangar-upgrade-btn" data-upgrade="' + def.key + '"' + (canBuy ? '' : ' disabled') + '>' +
        btnInner + '</button></div>';
    }
    this.dom.hangarList.innerHTML = html;

    var btns = this.dom.hangarList.querySelectorAll('button[data-upgrade]');
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener('click', function () {
        var key = this.getAttribute('data-upgrade');
        var d = null;
        for (var k = 0; k < Cfg.HANGAR_DEFS.length; k++) {
          if (Cfg.HANGAR_DEFS[k].key === key) { d = Cfg.HANGAR_DEFS[k]; break; }
        }
        if (!d) return;
        var curLv = self.hangar[key] || 0;
        if (curLv >= d.max) return;
        var price = getUpgradeCost(d, curLv);
        if (price <= 0) return;
        if (!global.PlayroomStore || typeof global.PlayroomStore.spendCoins !== 'function') return;
        var spendRes = global.PlayroomStore.spendCoins(price, 'naiwa-shooter:' + key + ':lv' + (curLv + 1));
        if (spendRes && spendRes.ok) {
          self.hangar[key] = curLv + 1;
          saveHangar(self.hangar);
          if (Audio) Audio.playPowerup();
          self.refreshHangarUi();
        }
      });
    }
  };

  NaiwaShooterGame.prototype.startRun = function () {
    if (Audio) {
      Audio.ensure();
      Audio.unlockLaughMp3();
      Audio.stopLaughMp3();
    }
    var diff = Cfg.DIFFICULTIES[this.selectedDiff] || Cfg.DIFFICULTIES.arcade;
    this.stageIdx = 0;
    this.score = 0;
    this.kills = 0;
    this.warningBannerTimer = 0;
    this.stageBannerTimer = 2.0;

    this.player = new Player(this.selectedWeapon, this.hangar);
    this.player.bombs = diff.startBombs;
    this.bullets.reset();
    this.waves = new Enemies(0, diff);
    this.state = 'playing';
    this.syncModals();
    this.updateHud();
  };

  NaiwaShooterGame.prototype.triggerBombAction = function () {
    if (this.state !== 'playing' || !this.player || this.player.bombs <= 0) return;
    if (Audio) Audio.unlockLaughMp3();
    var cleared = this.player.triggerBomb(this.bullets, this.waves.enemies, Audio);
    this.score += Math.round(cleared * 25 * (Cfg.DIFFICULTIES[this.selectedDiff].scoreMul || 1));
    this.updateHud();
  };

  NaiwaShooterGame.prototype.bindEvents = function () {
    var self = this;
    var unlockOnce = function () { if (Audio) Audio.unlockLaughMp3(); };

    if (this.dom.difficultyPicker) {
      var dBtns = this.dom.difficultyPicker.querySelectorAll('button[data-diff]');
      for (var d = 0; d < dBtns.length; d++) {
        dBtns[d].addEventListener('click', function () {
          unlockOnce();
          for (var x = 0; x < dBtns.length; x++) dBtns[x].classList.remove('active');
          this.classList.add('active');
          self.selectedDiff = this.getAttribute('data-diff') || 'arcade';
        });
      }
    }

    if (this.dom.weaponPicker) {
      var wBtns = this.dom.weaponPicker.querySelectorAll('button[data-weapon]');
      for (var w = 0; w < wBtns.length; w++) {
        wBtns[w].addEventListener('click', function () {
          unlockOnce();
          for (var x = 0; x < wBtns.length; x++) wBtns[x].classList.remove('active');
          this.classList.add('active');
          self.selectedWeapon = this.getAttribute('data-weapon') || 'bubble_spread';
        });
      }
    }

    if (this.dom.btnStart) this.dom.btnStart.addEventListener('click', function () { self.startRun(); });
    if (this.dom.btnRetry) this.dom.btnRetry.addEventListener('click', function () { self.startRun(); });
    if (this.dom.btnPauseRestart) this.dom.btnPauseRestart.addEventListener('click', function () { self.startRun(); });

    if (this.dom.btnOpenHangar) {
      this.dom.btnOpenHangar.addEventListener('click', function () {
        self.refreshHangarUi();
        if (self.dom.hangarModal) self.dom.hangarModal.classList.remove('hidden');
      });
    }
    if (this.dom.btnCloseHangar) {
      this.dom.btnCloseHangar.addEventListener('click', function () {
        if (self.dom.hangarModal) self.dom.hangarModal.classList.add('hidden');
      });
    }

    var toMenu = function () {
      if (Audio) Audio.stopLaughMp3();
      self.state = 'menu';
      self.refreshHangarUi();
      self.syncModals();
    };
    if (this.dom.btnPauseMenu) this.dom.btnPauseMenu.addEventListener('click', toMenu);
    if (this.dom.btnEndMenu) this.dom.btnEndMenu.addEventListener('click', toMenu);
    if (this.dom.btnResume) this.dom.btnResume.addEventListener('click', function () { self.togglePause(false); });
    if (this.dom.btnPause) this.dom.btnPause.addEventListener('click', function () { self.togglePause(); });
    if (this.dom.btnBomb) this.dom.btnBomb.addEventListener('click', function () { self.triggerBombAction(); });

    if (this.dom.btnMute) {
      this.dom.btnMute.addEventListener('click', function () {
        if (!Audio) return;
        var m = Audio.setMuted(!Audio.getMuted());
        this.textContent = m ? '🔇' : '🔊';
      });
    }

    var openBoard = function () {
      if (global.PlayroomStore && global.PlayroomStore.openModal) global.PlayroomStore.openModal('naiwa-shooter');
    };
    if (this.dom.btnBoardStart) this.dom.btnBoardStart.addEventListener('click', openBoard);
    if (this.dom.btnBoardEnd) this.dom.btnBoardEnd.addEventListener('click', openBoard);

    // Canvas 触控/鼠标拖拽（移动端自动略微上浮 28px 防止手指遮挡判定点）
    if (this.canvas) {
      var mapPointer = function (clientX, clientY, isTouch) {
        var rect = self.canvas.getBoundingClientRect ? self.canvas.getBoundingClientRect() : { left: 0, top: 0, width: Cfg.LOGICAL_W, height: Cfg.LOGICAL_H };
        self.pointerX = ((clientX - rect.left) / Math.max(1, rect.width)) * Cfg.LOGICAL_W;
        self.pointerY = ((clientY - rect.top) / Math.max(1, rect.height)) * Cfg.LOGICAL_H - (isTouch ? 28 : 0);
      };
      var lastTouchMs = 0;
      this.canvas.addEventListener('touchstart', function (e) {
        if (self.state !== 'playing') return;
        lastTouchMs = performance.now();
        if (e.cancelable) e.preventDefault();
        unlockOnce();
        if (e.touches && e.touches[0]) {
          self.pointerActive = true;
          mapPointer(e.touches[0].clientX, e.touches[0].clientY, true);
        }
      }, { passive: false });
      this.canvas.addEventListener('touchmove', function (e) {
        if (self.state !== 'playing') return;
        if (e.cancelable) e.preventDefault();
        if (e.touches && e.touches[0]) mapPointer(e.touches[0].clientX, e.touches[0].clientY, true);
      }, { passive: false });
      this.canvas.addEventListener('touchend', function () { self.pointerActive = false; });
      this.canvas.addEventListener('touchcancel', function () { self.pointerActive = false; });

      this.canvas.addEventListener('mousedown', function (e) {
        if (self.state !== 'playing' || performance.now() - lastTouchMs < 600) return;
        e.preventDefault();
        unlockOnce();
        self.pointerActive = true;
        mapPointer(e.clientX, e.clientY, false);
      });
      global.addEventListener('mousemove', function (e) {
        if (self.pointerActive && self.state === 'playing' && performance.now() - lastTouchMs >= 600) {
          mapPointer(e.clientX, e.clientY, false);
        }
      });
      global.addEventListener('mouseup', function () { self.pointerActive = false; });
    }

    global.addEventListener('keydown', function (e) {
      unlockOnce();
      self.keys[e.code] = true;
      if ((e.code === 'Space' || e.code === 'KeyB' || e.code === 'KeyX') && self.state === 'playing') {
        e.preventDefault();
        self.triggerBombAction();
      } else if (e.code === 'Escape' && (self.state === 'playing' || self.state === 'paused')) {
        self.togglePause();
      }
    });
    global.addEventListener('keyup', function (e) { self.keys[e.code] = false; });
    global.addEventListener('blur', function () {
      self.keys = Object.create(null);
      self.pointerActive = false;
    });

    global.addEventListener('resize', function () { self.resize(); });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          self.pagePaused = true;
          if (self.rafId) { cancelAnimationFrame(self.rafId); self.rafId = 0; }
          self.accumulator = 0;
          self.lastRenderMs = 0;
          self.keys = Object.create(null);
          self.pointerActive = false;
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

  NaiwaShooterGame.prototype.togglePause = function (force) {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    var next = typeof force === 'boolean' ? force : this.state === 'playing';
    this.state = next ? 'paused' : 'playing';
    if (next && Audio) Audio.stopLaughMp3();
    this.syncModals();
  };

  NaiwaShooterGame.prototype.syncModals = function () {
    if (this.dom.startModal) this.dom.startModal.classList.toggle('hidden', this.state !== 'menu');
    if (this.dom.pauseModal) this.dom.pauseModal.classList.toggle('hidden', this.state !== 'paused');
    if (this.dom.endModal) this.dom.endModal.classList.toggle('hidden', this.state !== 'ended');
    if (this.dom.btnBomb) this.dom.btnBomb.classList.toggle('hidden', this.state !== 'playing');
  };

  NaiwaShooterGame.prototype.handlePickup = function (pk) {
    var p = this.player;
    var diff = Cfg.DIFFICULTIES[this.selectedDiff] || Cfg.DIFFICULTIES.arcade;
    if (Audio && pk.kind !== 'star') Audio.playPowerup();

    if (pk.kind === 'coin' || pk.kind === 'star') {
      var isStar = pk.kind === 'star';
      this.score += Math.round((isStar ? 22 : 45) * diff.scoreMul);
      p.addOverdriveCharge(isStar ? 0.9 : 2.8, this.bullets, Audio);
    } else if (pk.kind === 'power') {
      if (p.powerLv < 4) {
        p.powerLv += 1;
        this.bullets.addFloatText(p.x, p.y - 36, '🔥 火力升至 Lv.' + p.powerLv, '#ffe045');
      } else {
        this.score += Math.round(150 * diff.scoreMul);
        p.addOverdriveCharge(35, this.bullets, Audio);
      }
    } else if (pk.kind === 'overdrive') {
      p.addOverdriveCharge(100, this.bullets, Audio);
    } else if (pk.kind === 'wingman') {
      p.wingmen = Math.min(2, p.wingmen + 1);
      this.bullets.addFloatText(p.x, p.y - 36, '🛸 奶娃僚机出动！', '#38bdf8');
    } else if (pk.kind === 'shield') {
      p.shield = true;
      this.bullets.addFloatText(p.x, p.y - 36, '🛡 奶泡护盾开启', '#60a5fa');
    } else if (pk.kind === 'bomb') {
      p.bombs = Math.min(5, p.bombs + 1);
      this.bullets.addFloatText(p.x, p.y - 36, '😂 必杀 +1', '#fb7185');
    } else if (pk.kind === 'hp') {
      p.hp = Math.min(p.maxHp, p.hp + 1);
    }
  };

  NaiwaShooterGame.prototype.handlePlayerHit = function () {
    var p = this.player;
    if (!p || p.invulnTimer > 0 || this.state !== 'playing') return;
    if (p.shield) {
      p.shield = false;
      p.invulnTimer = 1.6;
      this.bullets.clearEnemyBulletsToCoins(10);
      this.bullets.addFloatText(p.x, p.y - 32, '🛡 护盾碎裂消弹！', '#7dd3fc');
      if (Audio) Audio.playExplosion(false);
      return;
    }
    p.hp -= 1;
    p.invulnTimer = 1.9;
    p.powerLv = Math.max(1, p.powerLv - 1);
    this.bullets.spawnParticles(p.x, p.y, '#ff4d6d', 16, 220);
    if (Audio) Audio.playExplosion(true);
    if (p.hp <= 0) {
      p.hp = 0;
      this.finishRun(false);
    }
  };

  NaiwaShooterGame.prototype.step = function (dt) {
    this.timeSec += dt;
    this.scrollY += (this.state === 'playing' ? 120 : 65) * dt;

    if (this.state === 'menu') {
      // 动态实景封面：主角自动走位擦弹并散发金色波纹
      this.demo.px = Cfg.LOGICAL_W * 0.5 + Math.sin(this.timeSec * 1.4) * 115;
      this.demo.py = 385 + Math.cos(this.timeSec * 2.1) * 32;
      for (var i = 0; i < this.demo.bullets.length; i++) {
        this.demo.bullets[i].ang += this.demo.bullets[i].spd * dt;
      }
      return;
    }
    if (this.state !== 'playing') return;

    if (this.stageBannerTimer > 0) this.stageBannerTimer = Math.max(0, this.stageBannerTimer - dt);
    if (this.warningBannerTimer > 0) this.warningBannerTimer = Math.max(0, this.warningBannerTimer - dt);

    var input = {
      left: !!(this.keys.KeyA || this.keys.ArrowLeft),
      right: !!(this.keys.KeyD || this.keys.ArrowRight),
      up: !!(this.keys.KeyW || this.keys.ArrowUp),
      down: !!(this.keys.KeyS || this.keys.ArrowDown),
      focus: !!(this.keys.ShiftLeft || this.keys.ShiftRight),
      pointerActive: this.pointerActive,
      pointerX: this.pointerX,
      pointerY: this.pointerY
    };

    var self = this;
    var diff = Cfg.DIFFICULTIES[this.selectedDiff] || Cfg.DIFFICULTIES.arcade;
    this.player.update(dt, input, this.bullets, Audio, this.timeSec);

    this.bullets.update(dt, this.waves.enemies, this.player, {
      onPlayerHit: function () { self.handlePlayerHit(); },
      onGraze: function () {
        self.player.grazes += 1;
        self.score += Math.round(30 * diff.scoreMul);
        self.player.addOverdriveCharge(4.5, self.bullets, Audio);
        if (Audio && Audio.playGraze) Audio.playGraze();
      },
      onPickup: function (pk) { self.handlePickup(pk); }
    });

    this.waves.update(dt, this.bullets, this.player, {
      onWarning: function () {
        self.warningBannerTimer = 2.4;
        if (Audio) Audio.playWarning();
      },
      onBossPhase: function () {
        if (Audio) Audio.playOverdrive();
      },
      onKill: function (e) {
        self.kills += 1;
        var base = e.isBoss ? 1800 : (e.elite ? 260 : 80);
        self.score += Math.round(base * diff.scoreMul);
        if (Audio) Audio.playExplosion(!!e.isBoss);
      },
      onPlayerHit: function () { self.handlePlayerHit(); }
    });

    if (this.waves.stageCleared) {
      if (this.stageIdx + 1 < Cfg.STAGES.length) {
        this.stageIdx += 1;
        this.waves = new Enemies(this.stageIdx, diff);
        this.stageBannerTimer = 2.0;
        this.bullets.addFloatText(Cfg.LOGICAL_W * 0.5, 250, '🚀 进入 ' + Cfg.STAGES[this.stageIdx].name, '#7dd3fc');
      } else {
        this.finishRun(true);
      }
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.updateHud();
    }
  };

  NaiwaShooterGame.prototype.updateHud = function () {
    var p = this.player;
    var st = Cfg.STAGES[this.stageIdx] || Cfg.STAGES[0];
    var wpn = Cfg.WEAPONS[this.selectedWeapon] || Cfg.WEAPONS.bubble_spread;
    if (this.dom.hudStage) this.dom.hudStage.textContent = st.name;
    if (this.dom.hudScore) this.dom.hudScore.textContent = String(this.score);
    if (this.dom.hudCharge) {
      this.dom.hudCharge.textContent = p.overdriveTimer > 0
        ? ('暴走 ' + p.overdriveTimer.toFixed(1) + 's')
        : (Math.min(100, Math.floor(p.overdriveCharge || 0)) + '%');
    }
    if (this.dom.hudHpFill) this.dom.hudHpFill.style.width = Math.max(0, (p.hp / p.maxHp) * 100) + '%';
    if (this.dom.hudHpText) this.dom.hudHpText.textContent = p.hp + '/' + p.maxHp;
    if (this.dom.hudPower) this.dom.hudPower.textContent = 'Lv.' + p.powerLv + ' ' + wpn.name.slice(0, 4);
    if (this.dom.hudGraze) this.dom.hudGraze.textContent = '⚡擦弹 ' + p.grazes;
    if (this.dom.hudShield) this.dom.hudShield.classList.toggle('hidden', !p.shield);
    if (this.dom.hudBombs) this.dom.hudBombs.textContent = String(p.bombs);
    if (this.dom.warningBanner) this.dom.warningBanner.classList.toggle('hidden', this.warningBannerTimer <= 0);
    if (this.dom.overdriveBanner) this.dom.overdriveBanner.classList.toggle('hidden', p.overdriveTimer <= 0);

    var boss = this.waves.boss;
    if (this.dom.bossHud) {
      this.dom.bossHud.classList.toggle('hidden', !(boss && !boss.dead));
      if (boss && !boss.dead) {
        var pct = Math.max(0, Math.round((boss.hp / boss.maxHp) * 100));
        if (this.dom.bossName) this.dom.bossName.textContent = 'BOSS · ' + boss.name;
        if (this.dom.bossPhaseBadge) this.dom.bossPhaseBadge.textContent = 'P' + boss.phase + '/' + boss.totalPhases;
        if (this.dom.bossHpPct) this.dom.bossHpPct.textContent = pct + '%';
        if (this.dom.bossHpFill) this.dom.bossHpFill.style.width = pct + '%';
      }
    }
  };

  NaiwaShooterGame.prototype.finishRun = function (win) {
    if (this.state === 'ended') return;
    this.state = 'ended';
    if (Audio && !win) Audio.stopLaughMp3();

    var st = Cfg.STAGES[this.stageIdx] || Cfg.STAGES[0];
    var diff = Cfg.DIFFICULTIES[this.selectedDiff] || Cfg.DIFFICULTIES.arcade;
    if (win) this.score += Math.round(3500 * diff.scoreMul);

    var earned = 0;
    var balance = getWalletBalance();
    var coinReason = '';
    if (global.PlayroomStore && typeof global.PlayroomStore.submitScore === 'function') {
      var res = global.PlayroomStore.submitScore('naiwa-shooter', this.score, {
        stage: st.name,
        kills: this.kills
      });
      if (res && res.coins) {
        earned = Math.max(0, Math.floor(res.coins.earned || 0));
        if (typeof res.coins.balance === 'number') balance = Math.max(0, Math.floor(res.coins.balance));
        coinReason = res.coins.reason || '';
      }
    }

    if (this.dom.endBadge) this.dom.endBadge.textContent = win ? '★ ALL CLEAR ★' : 'MISSION OVER';
    if (this.dom.endTitle) this.dom.endTitle.textContent = win ? '全关制霸 · 空战神话！' : '战机坠落…';
    if (this.dom.endSub) this.dom.endSub.textContent = '难度「' + diff.name + '」 · 擦弹 ' + this.player.grazes + ' 次';
    if (this.dom.endScore) this.dom.endScore.textContent = String(this.score);
    if (this.dom.endStage) this.dom.endStage.textContent = st.name;
    if (this.dom.endKills) this.dom.endKills.textContent = this.kills + ' / ⚡' + this.player.grazes;
    if (this.dom.endCoins) {
      this.dom.endCoins.innerHTML = getNaigaiSvg(16, 'ng_end_earned') + '<span>+' + formatNaigai(earned) + ' 奶盖</span>';
    }
    if (this.dom.endBalance) {
      var note = '最新余额 ' + formatNaigai(balance) + ' 奶盖';
      if (earned === 0) {
        if (coinReason === 'cooldown') note += '（结算冷却中）';
        else if (coinReason === 'daily_cap' || coinReason === 'game_daily_cap') note += '（今日已达上限）';
        else if (coinReason === 'below_min_score') note += '（未达起算分）';
      }
      this.dom.endBalance.textContent = note;
    }

    this.refreshHangarUi();
    this.syncModals();
  };

  NaiwaShooterGame.prototype.drawStageBackground = function (ctx) {
    var st = Cfg.STAGES[this.stageIdx] || Cfg.STAGES[0];
    var g = ctx.createLinearGradient(0, 0, 0, Cfg.LOGICAL_H);
    g.addColorStop(0, st.bgTop);
    g.addColorStop(1, st.bgBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, Cfg.LOGICAL_W, Cfg.LOGICAL_H);

    // 双层视差星云/云海/霓虹网格（零 shadowBlur）
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    for (var s = 0; s < 26; s++) {
      var sx = (s * 83 + 29) % Cfg.LOGICAL_W;
      var sy = ((s * 67 + this.scrollY * (s % 2 === 0 ? 0.55 : 1.05)) % (Cfg.LOGICAL_H + 30)) - 15;
      ctx.fillRect(sx, sy, (s % 3) + 1.5, 4 + (s % 3) * 3);
    }

    if (this.stageIdx === 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
      for (var c = 0; c < 5; c++) {
        var cx = ((c * 130 + 40) % Cfg.LOGICAL_W);
        var cy = ((c * 190 + this.scrollY * 0.4) % (Cfg.LOGICAL_H + 120)) - 60;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 56, 22, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (this.stageIdx === 2) {
      ctx.strokeStyle = 'rgba(232, 121, 249, 0.14)';
      ctx.lineWidth = 1;
      for (var gx = 0; gx <= Cfg.LOGICAL_W; gx += 48) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, Cfg.LOGICAL_H); ctx.stroke();
      }
      var gyOff = (this.scrollY * 0.9) % 48;
      for (var gy = gyOff; gy < Cfg.LOGICAL_H; gy += 48) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(Cfg.LOGICAL_W, gy); ctx.stroke();
      }
    }
  };

  NaiwaShooterGame.prototype.render = function () {
    if (!this.ctx) return;
    var ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawStageBackground(ctx);

    if (this.state === 'menu') {
      // 动态实景封面空战秀
      var Sprites = global.NaiwaSprites;
      var px = this.demo.px;
      var py = this.demo.py;
      for (var i = 0; i < this.demo.bullets.length; i++) {
        var db = this.demo.bullets[i];
        var bx = Cfg.LOGICAL_W * 0.5 + Math.cos(db.ang) * db.r;
        var by = 320 + Math.sin(db.ang) * (db.r * 0.72);
        ctx.fillStyle = db.col;
        ctx.beginPath();
        ctx.arc(bx, by, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(bx, by, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      if (Sprites) {
        Sprites.drawUnit(ctx, 'zodiac_dragon', Cfg.LOGICAL_W * 0.5, 255 + Math.sin(this.timeSec * 2) * 8, 92, { shadow: false });
        Sprites.drawUnit(ctx, 'mini_naiwa', px - 36, py + 6, 26, { shadow: false });
        Sprites.drawUnit(ctx, 'mini_naiwa', px + 36, py + 6, 26, { shadow: false });
        Sprites.drawProtagonist(ctx, px, py, 50, 'laugh_back', this.timeSec, 1);
      }
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, Cfg.GRAZE_RADIUS, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ff3b7f';
      ctx.beginPath();
      ctx.arc(px, py, Cfg.PLAYER_CORE_RADIUS + 1.5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    this.bullets.draw(ctx);
    this.waves.draw(ctx, this.timeSec);
    if (this.player) this.player.draw(ctx, this.timeSec);
  };

  NaiwaShooterGame.prototype.loop = function (now) {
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

    this.accumulator += frameDt;
    var steps = 0;
    while (this.accumulator >= FIXED_DT && steps < 4) {
      this.step(FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps++;
      if (this.state === 'ended') { this.accumulator = 0; break; }
    }
    this.render();
  };

  function boot() {
    global.NaiwaShooterGameInstance = new NaiwaShooterGame();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
