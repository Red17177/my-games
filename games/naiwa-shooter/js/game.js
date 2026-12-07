(function (global) {
  'use strict';

  var Cfg = global.NaiwaShooterConfig;
  var Audio = global.NaiwaShooterAudio;
  var BulletPool = global.NaiwaShooterBullets;
  var EnemySystem = global.NaiwaShooterEnemies;
  var Player = global.NaiwaShooterPlayer;

  var FIXED_DT = 1 / 60;
  var MIN_RENDER_INTERVAL_MS = 15.5;

  function loadHangar() {
    var def = { coins: 0, atk: 0, hp: 0, overdrive: 0, magnet: 0 };
    try {
      var raw = global.localStorage.getItem(Cfg.HANGAR_KEY);
      if (!raw) return def;
      var p = JSON.parse(raw);
      return {
        coins: Math.max(0, Math.floor(Number(p.coins) || 0)),
        atk: Math.min(5, Math.max(0, Math.floor(Number(p.atk) || 0))),
        hp: Math.min(5, Math.max(0, Math.floor(Number(p.hp) || 0))),
        overdrive: Math.min(5, Math.max(0, Math.floor(Number(p.overdrive) || 0))),
        magnet: Math.min(5, Math.max(0, Math.floor(Number(p.magnet) || 0)))
      };
    } catch (e) {
      return def;
    }
  }

  function saveHangar(h) {
    try { global.localStorage.setItem(Cfg.HANGAR_KEY, JSON.stringify(h)); } catch (e) {}
  }

  function NaiwaShooterGame() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.hangar = loadHangar();

    this.state = 'menu'; // menu | playing | paused | ended
    this.selectedWeapon = 'bubble_spread';
    this.score = 0;
    this.runCoins = 0;
    this.kills = 0;
    this.stageIdx = 0;
    this.loopCount = 0;
    this.timeSec = 0;
    this.scrollY = 0;
    this.hudTimer = 0;
    this.dpr = 1;

    this.pool = new BulletPool();
    this.enemies = new EnemySystem();
    this.player = new Player(this.hangar);

    this.keys = Object.create(null);
    this.dragActive = false;
    this.lastDragX = 0;
    this.lastDragY = 0;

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
    this.rafId = requestAnimationFrame(this._boundLoop);
  }

  NaiwaShooterGame.prototype.cacheDom = function () {
    var $ = function (id) { return document.getElementById(id); };
    this.dom = {
      hudStage: $('hudStage'),
      hudScore: $('hudScore'),
      hudCoins: $('hudCoins'),
      hudHpFill: $('hudHpFill'),
      hudHpText: $('hudHpText'),
      hudPower: $('hudPower'),
      hudShield: $('hudShield'),
      hudBombs: $('hudBombs'),
      bossHud: $('bossHud'),
      bossName: $('bossName'),
      bossHpPct: $('bossHpPct'),
      bossHpFill: $('bossHpFill'),
      warningBanner: $('warningBanner'),
      overdriveBanner: $('overdriveBanner'),
      btnBomb: $('btnBomb'),
      btnMute: $('btnMute'),
      btnPause: $('btnPause'),
      startModal: $('startModal'),
      hangarCoins: $('hangarCoins'),
      btnOpenHangar: $('btnOpenHangar'),
      btnStart: $('btnStart'),
      btnBoardStart: $('btnBoardStart'),
      hangarModal: $('hangarModal'),
      hangarModalCoins: $('hangarModalCoins'),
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
      btnRetry: $('btnRetry'),
      btnBoardEnd: $('btnBoardEnd'),
      btnEndMenu: $('btnEndMenu')
    };
  };

  NaiwaShooterGame.prototype.resize = function () {
    if (!this.canvas || !this.ctx) return;
    var w = global.innerWidth || 480;
    var h = global.innerHeight || 800;
    var ua = (global.navigator && global.navigator.userAgent) || '';
    var isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) || ((global.navigator && global.navigator.maxTouchPoints > 0) && Math.min(w, h) <= 900);
    this.dpr = Math.min(global.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    this.canvas.width = Math.round(Cfg.LOGICAL_W * this.dpr);
    this.canvas.height = Math.round(Cfg.LOGICAL_H * this.dpr);
  };

  NaiwaShooterGame.prototype.startRun = function () {
    this.score = 0;
    this.runCoins = 0;
    this.kills = 0;
    this.stageIdx = 0;
    this.loopCount = 0;
    this.pool.clearAll();
    this.player.reset(this.selectedWeapon, this.hangar);
    this.enemies.resetStage(0, 0);
    this.state = 'playing';
    this.syncModals();
    this.updateHud();
    if (Audio) Audio.ensure();
  };

  NaiwaShooterGame.prototype.triggerBomb = function () {
    if (this.state !== 'playing' || this.player.bombs <= 0) return;
    this.player.bombs -= 1;
    this.player.invulnTimer = Math.max(this.player.invulnTimer, 2.2);
    this.player.overdriveTimer = Math.max(this.player.overdriveTimer, 2.6);
    this.pool.clearEnemyBullets();
    this.pool.addLaughWave(this.player.x, this.player.y, 620, '捧腹爆笑震天波!!');

    // 对全屏敌机与 Boss 造成巨额伤害
    var bombDmg = Math.round(320 * this.player.atkMul);
    for (var i = this.enemies.enemies.length - 1; i >= 0; i--) {
      var e = this.enemies.enemies[i];
      e.hp -= bombDmg;
      if (e.hp <= 0) {
        this.onMobKilled(e);
      }
    }
    if (this.enemies.boss && this.enemies.boss.alive) {
      this.enemies.boss.hp -= bombDmg;
      this.enemies.boss.flash = 0.25;
      if (this.enemies.boss.hp <= 0) this.onBossKilled();
    }

    if (Audio) Audio.playBomb();
    this.updateHud();
  };

  NaiwaShooterGame.prototype.onMobKilled = function (e) {
    if (!e.alive) return;
    e.alive = false;
    this.kills += 1;
    this.score += e.score * (1 + this.loopCount);
    this.pool.spawnParticle(e.x, e.y, '#ffe045', 8);
    this.enemies.spawnDrop(e.x, e.y);
    if (Audio) Audio.playExplosion(false);
  };

  NaiwaShooterGame.prototype.onBossKilled = function () {
    var b = this.enemies.boss;
    if (!b || !b.alive) return;
    b.alive = false;
    this.kills += 1;
    this.score += 1800 * (this.stageIdx + 1) * (1 + this.loopCount);
    this.pool.clearEnemyBullets();
    this.pool.spawnParticle(b.x, b.y, '#ffe045', 28);
    this.enemies.spawnDrop(b.x - 24, b.y, 'power');
    this.enemies.spawnDrop(b.x + 24, b.y, 'naidan');
    for (var c = 0; c < 6; c++) {
      this.enemies.spawnDrop(b.x + (Math.random() - 0.5) * 60, b.y + (Math.random() - 0.5) * 30, 'coin');
    }
    if (Audio) Audio.playExplosion(true);

    // 进入下一关或无尽循环
    this.stageIdx += 1;
    if (this.stageIdx >= Cfg.STAGES.length) {
      this.stageIdx = 0;
      this.loopCount += 1;
      this.player.bombs = Math.min(5, this.player.bombs + 1);
    }
    this.enemies.resetStage(this.stageIdx, this.loopCount);
  };

  NaiwaShooterGame.prototype.refreshHangarUi = function () {
    if (this.dom.hangarCoins) this.dom.hangarCoins.textContent = String(this.hangar.coins);
    if (this.dom.hangarModalCoins) this.dom.hangarModalCoins.textContent = String(this.hangar.coins);
    if (!this.dom.hangarList) return;
    var self = this;
    var html = '';
    for (var i = 0; i < Cfg.HANGAR_DEFS.length; i++) {
      var def = Cfg.HANGAR_DEFS[i];
      var lv = this.hangar[def.key] || 0;
      var isMax = lv >= def.max;
      var cost = def.baseCost + lv * def.stepCost;
      html += '<div class="hangar-item"><div><b>' + def.name + ' (Lv.' + lv + '/' + def.max + ')</b><span>' + def.desc + '</span></div>' +
        '<button type="button" class="btn-primary btn-sm" data-hkey="' + def.key + '" ' + (isMax || this.hangar.coins < cost ? 'disabled style="opacity:0.5"' : '') + '>' +
        (isMax ? '已满级' : cost + ' 🪙') + '</button></div>';
    }
    this.dom.hangarList.innerHTML = html;
    var btns = this.dom.hangarList.querySelectorAll('button[data-hkey]');
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener('click', function () {
        self.upgradeHangar(this.getAttribute('data-hkey'));
      });
    }
  };

  NaiwaShooterGame.prototype.upgradeHangar = function (key) {
    var def = null;
    for (var i = 0; i < Cfg.HANGAR_DEFS.length; i++) {
      if (Cfg.HANGAR_DEFS[i].key === key) { def = Cfg.HANGAR_DEFS[i]; break; }
    }
    if (!def) return;
    var lv = this.hangar[key] || 0;
    if (lv >= def.max) return;
    var cost = def.baseCost + lv * def.stepCost;
    if (this.hangar.coins < cost) return;
    this.hangar.coins -= cost;
    this.hangar[key] = lv + 1;
    saveHangar(this.hangar);
    this.refreshHangarUi();
    if (Audio) Audio.playPowerup();
  };

  NaiwaShooterGame.prototype.bindEvents = function () {
    var self = this;
    var wBtns = document.querySelectorAll('#weaponPicker .weapon-btn');
    for (var i = 0; i < wBtns.length; i++) {
      wBtns[i].addEventListener('click', function () {
        for (var j = 0; j < wBtns.length; j++) wBtns[j].classList.remove('active');
        this.classList.add('active');
        self.selectedWeapon = this.getAttribute('data-weapon') || 'bubble_spread';
      });
    }

    if (this.dom.btnStart) this.dom.btnStart.addEventListener('click', function () { self.startRun(); });
    if (this.dom.btnRetry) this.dom.btnRetry.addEventListener('click', function () { self.startRun(); });
    if (this.dom.btnPauseRestart) this.dom.btnPauseRestart.addEventListener('click', function () { self.startRun(); });
    if (this.dom.btnResume) this.dom.btnResume.addEventListener('click', function () { self.togglePause(false); });
    if (this.dom.btnPause) this.dom.btnPause.addEventListener('click', function () { self.togglePause(); });
    if (this.dom.btnBomb) this.dom.btnBomb.addEventListener('click', function () { self.triggerBomb(); });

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

    var goMenu = function () {
      self.state = 'menu';
      self.refreshHangarUi();
      self.syncModals();
    };
    if (this.dom.btnPauseMenu) this.dom.btnPauseMenu.addEventListener('click', goMenu);
    if (this.dom.btnEndMenu) this.dom.btnEndMenu.addEventListener('click', goMenu);

    if (this.dom.btnMute) {
      this.dom.btnMute.addEventListener('click', function () {
        if (!Audio) return;
        var m = Audio.setMuted(!Audio.getMuted());
        self.dom.btnMute.textContent = m ? '🔇' : '🔊';
      });
    }

    var openBoard = function () {
      if (global.PlayroomStore && global.PlayroomStore.openModal) global.PlayroomStore.openModal('naiwa-shooter');
    };
    if (this.dom.btnBoardStart) this.dom.btnBoardStart.addEventListener('click', openBoard);
    if (this.dom.btnBoardEnd) this.dom.btnBoardEnd.addEventListener('click', openBoard);

    global.addEventListener('keydown', function (e) {
      self.keys[e.code] = true;
      if (e.code === 'Space' && self.state === 'playing') { e.preventDefault(); self.triggerBomb(); }
      if (e.code === 'Escape' && (self.state === 'playing' || self.state === 'paused')) self.togglePause();
    });
    global.addEventListener('keyup', function (e) { self.keys[e.code] = false; });

    if (this.canvas) {
      var toLogicalDelta = function (dx, dy) {
        var rect = self.canvas.getBoundingClientRect();
        var sx = Cfg.LOGICAL_W / Math.max(1, rect.width);
        var sy = Cfg.LOGICAL_H / Math.max(1, rect.height);
        return { dx: dx * sx, dy: dy * sy };
      };
      this.canvas.addEventListener('mousedown', function (e) {
        self.dragActive = true;
        self.lastDragX = e.clientX;
        self.lastDragY = e.clientY;
      });
      global.addEventListener('mousemove', function (e) {
        if (!self.dragActive || self.state !== 'playing') return;
        var d = toLogicalDelta(e.clientX - self.lastDragX, e.clientY - self.lastDragY);
        self.lastDragX = e.clientX;
        self.lastDragY = e.clientY;
        self.player.x += d.dx;
        self.player.y += d.dy;
      });
      global.addEventListener('mouseup', function () { self.dragActive = false; });

      this.canvas.addEventListener('touchstart', function (e) {
        if (!e.touches.length) return;
        if (self.state === 'playing') e.preventDefault();
        self.dragActive = true;
        self.lastDragX = e.touches[0].clientX;
        self.lastDragY = e.touches[0].clientY;
      }, { passive: false });
      this.canvas.addEventListener('touchmove', function (e) {
        if (!self.dragActive || !e.touches.length || self.state !== 'playing') return;
        e.preventDefault();
        var d = toLogicalDelta(e.touches[0].clientX - self.lastDragX, e.touches[0].clientY - self.lastDragY);
        self.lastDragX = e.touches[0].clientX;
        self.lastDragY = e.touches[0].clientY;
        self.player.x += d.dx;
        self.player.y += d.dy;
      }, { passive: false });
      this.canvas.addEventListener('touchend', function () { self.dragActive = false; });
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
          self.dragActive = false;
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
    this.syncModals();
  };

  NaiwaShooterGame.prototype.syncModals = function () {
    if (this.dom.startModal) this.dom.startModal.classList.toggle('hidden', this.state !== 'menu');
    if (this.dom.pauseModal) this.dom.pauseModal.classList.toggle('hidden', this.state !== 'paused');
    if (this.dom.endModal) this.dom.endModal.classList.toggle('hidden', this.state !== 'ended');
    if (this.dom.btnBomb) this.dom.btnBomb.classList.toggle('hidden', this.state !== 'playing');
  };

  NaiwaShooterGame.prototype.damagePlayer = function () {
    if (this.player.invulnTimer > 0) return;
    if (this.player.shield) {
      this.player.shield = false;
      this.player.invulnTimer = 1.6;
      this.pool.clearEnemyBullets();
      if (Audio) Audio.playPowerup();
      return;
    }
    this.player.hp -= 1;
    this.player.invulnTimer = 1.5;
    if (Audio) Audio.playHurt();
    if (this.player.hp <= 0) {
      this.finishRun();
    }
  };

  NaiwaShooterGame.prototype.step = function (dt) {
    this.timeSec += dt;
    this.scrollY = (this.scrollY + dt * 95) % 800;

    if (this.state === 'menu') {
      // 动态街机海报演示：奶蛙战机在画面中央穿梭扫射
      if (this.player) {
        this.player.x = Cfg.LOGICAL_W * 0.5 + Math.sin(this.timeSec * 1.45) * 95;
        this.player.y = Cfg.LOGICAL_H * 0.56 + Math.cos(this.timeSec * 2.1) * 16;
        this.player.powerLevel = 3;
      }
      return;
    }

    if (this.state !== 'playing') return;

    // 键盘位移
    var kx = (this.keys.KeyD || this.keys.ArrowRight ? 1 : 0) - (this.keys.KeyA || this.keys.ArrowLeft ? 1 : 0);
    var ky = (this.keys.KeyS || this.keys.ArrowDown ? 1 : 0) - (this.keys.KeyW || this.keys.ArrowUp ? 1 : 0);
    if (kx !== 0 || ky !== 0) {
      var len = Math.hypot(kx, ky) || 1;
      this.player.x += (kx / len) * 340 * dt;
      this.player.y += (ky / len) * 340 * dt;
    }

    var self = this;
    this.player.update(dt, this.pool, Audio);
    this.enemies.update(dt, this.pool, this.player, {
      onBossWarning: function () { if (Audio) Audio.playWarning(); },
      onBossPhase2: function () { if (Audio) Audio.playWarning(); }
    });
    this.pool.update(dt, this.enemies.enemies, this.enemies.boss);

    // 我方子弹命中检测
    for (var bi = 0; bi < this.pool.pBullets.length; bi++) {
      var b = this.pool.pBullets[bi];
      if (!b.active) continue;
      for (var ei = 0; ei < this.enemies.enemies.length; ei++) {
        var e = this.enemies.enemies[ei];
        if (!e.alive) continue;
        if (Math.hypot(b.x - e.x, b.y - e.y) <= b.r + e.r) {
          e.hp -= b.dmg;
          e.flash = 0.08;
          if (b.pierce > 0) b.pierce--;
          else b.active = false;
          if (e.hp <= 0) this.onMobKilled(e);
          if (!b.active) break;
        }
      }
      if (b.active && this.enemies.boss && this.enemies.boss.alive) {
        var boss = this.enemies.boss;
        if (Math.hypot(b.x - boss.x, b.y - boss.y) <= b.r + boss.r) {
          boss.hp -= b.dmg;
          boss.flash = 0.06;
          b.active = false;
          this.score += 10;
          if (boss.hp <= 0) this.onBossKilled();
        }
      }
    }

    // 敌弹与激光命中主角判定核
    for (var eb = 0; eb < this.pool.eBullets.length; eb++) {
      var eBul = this.pool.eBullets[eb];
      if (!eBul.active) continue;
      if (Math.hypot(eBul.x - this.player.x, eBul.y - (this.player.y + 4)) <= eBul.r + this.player.hitboxR) {
        eBul.active = false;
        this.damagePlayer();
      }
    }
    for (var li = 0; li < this.enemies.lasers.length; li++) {
      var l = this.enemies.lasers[li];
      if (l.phase === 'fire' && Math.abs(this.player.x - l.x) <= l.w * 0.5 + this.player.hitboxR) {
        this.damagePlayer();
      }
    }

    // 拾取掉落物
    for (var di = this.enemies.drops.length - 1; di >= 0; di--) {
      var d = this.enemies.drops[di];
      if (Math.hypot(d.x - this.player.x, d.y - this.player.y) <= d.r + this.player.pickupR) {
        this.enemies.drops.splice(di, 1);
        if (d.kind === 'power') {
          var triggered = this.player.collectPowerCore();
          if (triggered && Audio) Audio.playOverdrive();
          else if (Audio) Audio.playPowerup();
        } else if (d.kind === 'naiping') {
          this.player.shield = true;
          if (Audio) Audio.playPowerup();
        } else if (d.kind === 'naidan') {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 1);
          if (Audio) Audio.playPowerup();
        } else if (d.kind === 'weapon' && d.weaponKind) {
          this.player.weapon = d.weaponKind;
          if (Audio) Audio.playPowerup();
        } else {
          this.runCoins += 2;
          this.score += 50;
        }
      }
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.12) {
      this.hudTimer = 0;
      this.updateHud();
    }
  };

  NaiwaShooterGame.prototype.updateHud = function () {
    var st = this.enemies.getStageMeta();
    var waveTxt = this.loopCount > 0 ? ('无尽+' + this.loopCount + ' ' + st.name) : st.name;
    if (this.dom.hudStage) this.dom.hudStage.textContent = waveTxt;
    if (this.dom.hudScore) this.dom.hudScore.textContent = String(Math.floor(this.score));
    if (this.dom.hudCoins) this.dom.hudCoins.textContent = String(this.runCoins);
    if (this.dom.hudHpFill) this.dom.hudHpFill.style.width = Math.max(0, (this.player.hp / this.player.maxHp) * 100) + '%';
    if (this.dom.hudHpText) this.dom.hudHpText.textContent = Math.max(0, this.player.hp) + '/' + this.player.maxHp;
    if (this.dom.hudPower) {
      var wName = Cfg.WEAPONS[this.player.weapon].name;
      this.dom.hudPower.textContent = this.player.overdriveTimer > 0
        ? ('😂 暴走 ' + this.player.overdriveTimer.toFixed(1) + 's')
        : ('Lv.' + this.player.powerLevel + ' ' + wName);
    }
    if (this.dom.hudShield) this.dom.hudShield.classList.toggle('hidden', !this.player.shield);
    if (this.dom.hudBombs) this.dom.hudBombs.textContent = String(this.player.bombs);

    if (this.dom.bossHud) {
      var b = this.enemies.boss;
      var showBoss = !!(b && b.alive);
      this.dom.bossHud.classList.toggle('hidden', !showBoss);
      if (showBoss) {
        var pct = Math.max(0, Math.round((b.hp / b.maxHp) * 100));
        if (this.dom.bossName) this.dom.bossName.textContent = 'BOSS · ' + b.name;
        if (this.dom.bossHpPct) this.dom.bossHpPct.textContent = pct + '%';
        if (this.dom.bossHpFill) this.dom.bossHpFill.style.width = pct + '%';
      }
    }
    if (this.dom.warningBanner) this.dom.warningBanner.classList.toggle('hidden', this.enemies.warningTimer <= 0);
    if (this.dom.overdriveBanner) this.dom.overdriveBanner.classList.toggle('hidden', this.player.overdriveTimer <= 0);
  };

  NaiwaShooterGame.prototype.finishRun = function () {
    if (this.state === 'ended') return;
    this.state = 'ended';
    this.hangar.coins += this.runCoins;
    saveHangar(this.hangar);

    var stageLabel = (this.loopCount > 0 ? ('无尽' + this.loopCount + '周目 ') : '') + (this.stageIdx + 1) + '关';
    if (this.dom.endScore) this.dom.endScore.textContent = String(Math.floor(this.score));
    if (this.dom.endStage) this.dom.endStage.textContent = stageLabel;
    if (this.dom.endKills) this.dom.endKills.textContent = String(this.kills);
    if (this.dom.endCoins) this.dom.endCoins.textContent = '+' + this.runCoins;

    if (global.PlayroomStore && global.PlayroomStore.submitScore) {
      global.PlayroomStore.submitScore('naiwa-shooter', Math.floor(this.score), {
        stage: stageLabel,
        kills: this.kills
      });
    }
    this.syncModals();
  };

  NaiwaShooterGame.prototype.render = function () {
    if (!this.ctx) return;
    var ctx = this.ctx;
    var st = this.enemies.getStageMeta();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    var bg = ctx.createLinearGradient(0, 0, 0, Cfg.LOGICAL_H);
    bg.addColorStop(0, st.bgTop);
    bg.addColorStop(1, st.bgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, Cfg.LOGICAL_W, Cfg.LOGICAL_H);

    // 滚动云/星点视差
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    for (var i = 0; i < 18; i++) {
      var sx = (i * 97 + 40) % Cfg.LOGICAL_W;
      var sy = ((i * 131 + this.scrollY * (1 + (i % 3) * 0.4)) % Cfg.LOGICAL_H);
      ctx.fillRect(sx, sy, 2 + (i % 3), 8);
    }

    if (this.state === 'playing' || this.state === 'paused') {
      this.enemies.draw(ctx, this.timeSec);
      this.pool.draw(ctx);
      this.player.draw(ctx, this.timeSec);
    } else {
      // 动态海报演示敌机编队与炫彩弹流
      if (global.NaiwaSprites) {
        var demoIds = ['zodiac_tiger', 'zodiac_dragon', 'zodiac_monkey'];
        for (var di = 0; di < demoIds.length; di++) {
          var ex = Cfg.LOGICAL_W * (0.28 + di * 0.22) + Math.sin(this.timeSec * 1.5 + di) * 22;
          var ey = Cfg.LOGICAL_H * 0.34 + Math.cos(this.timeSec * 1.9 + di) * 14;
          global.NaiwaSprites.drawUnit(ctx, demoIds[di], ex, ey, di === 1 ? 64 : 48, { walkBob: 0 });
        }
      }
      ctx.fillStyle = '#fde047';
      for (var bi = 0; bi < 5; bi++) {
        var bx = this.player.x + (bi - 2) * 18;
        var by = this.player.y - 45 - ((this.timeSec * 360 + bi * 58) % 210);
        ctx.beginPath();
        ctx.arc(bx, by, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      this.player.draw(ctx, this.timeSec);
    }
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
