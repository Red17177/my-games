(function (global) {
  'use strict';

  var Cfg = global.NaiwaQuestConfig;
  var Audio = global.NaiwaQuestAudio;
  var Items = global.NaiwaQuestItems;
  var Player = global.NaiwaQuestPlayer;
  var LevelRun = global.NaiwaQuestLevel;

  var FIXED_DT = 1 / 60;
  var MIN_RENDER_INTERVAL_MS = 15.5;
  var BOSS_COLORS = ['#ef4444', '#f97316', '#facc15', '#4ade80', '#38bdf8', '#c084fc', '#f472b6', '#ffffff'];

  function NaiwaQuestGame() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.save = Items.loadSave();

    this.state = 'map'; // map | playing | paused | ended
    this.selectedStageIdx = Math.min(Cfg.STAGES.length - 1, this.save.maxStageCleared);
    this.player = new Player(Items.computePlayerStats(this.save), this.save.skillLevels);
    this.level = new LevelRun(this.selectedStageIdx);

    this.keys = Object.create(null);
    this.prevKeys = Object.create(null);
    this.touchKeys = Object.create(null);

    this.dpr = 1;
    this.timeSec = 0;
    this.hudTimer = 0;
    this.rafId = 0;
    this.lastFrameMs = 0;
    this.lastRenderMs = 0;
    this.accumulator = 0;
    this.pagePaused = false;
    this._boundLoop = this.loop.bind(this);

    this.cacheDom();
    this.bindEvents();
    this.resize();
    this.refreshMapUi();
    this.syncModals();
    this.rafId = requestAnimationFrame(this._boundLoop);
  }

  NaiwaQuestGame.prototype.cacheDom = function () {
    var $ = function (id) { return document.getElementById(id); };
    this.dom = {
      hudStage: $('hudStage'),
      hudHpBar: $('hudHpBar'),
      hudHpText: $('hudHpText'),
      hudMpBar: $('hudMpBar'),
      hudMpText: $('hudMpText'),
      hudMusouBar: $('hudMusouBar'),
      hudMusouText: $('hudMusouText'),
      hudSouls: $('hudSouls'),
      bossHud: $('bossHud'),
      bossName: $('bossName'),
      bossBarsLeft: $('bossBarsLeft'),
      bossUnderFill: $('bossUnderFill'),
      bossCurFill: $('bossCurFill'),
      goBanner: $('goBanner'),
      comboBadge: $('comboBadge'),
      comboNum: $('comboNum'),
      musouBanner: $('musouBanner'),
      desktopSkillBar: $('desktopSkillBar'),
      touchControls: $('touchControls'),
      btnMute: $('btnMute'),
      btnPause: $('btnPause'),
      mapModal: $('mapModal'),
      mapPower: $('mapPower'),
      mapSouls: $('mapSouls'),
      mapCleared: $('mapCleared'),
      stageList: $('stageList'),
      btnStartStage: $('btnStartStage'),
      btnOpenBag: $('btnOpenBag'),
      btnBoardMap: $('btnBoardMap'),
      bagModal: $('bagModal'),
      bagSouls: $('bagSouls'),
      equippedSlots: $('equippedSlots'),
      bagGrid: $('bagGrid'),
      skillUpgradeGrid: $('skillUpgradeGrid'),
      btnEquipBest: $('btnEquipBest'),
      btnSalvageAll: $('btnSalvageAll'),
      btnCloseBag: $('btnCloseBag'),
      pauseModal: $('pauseModal'),
      btnResume: $('btnResume'),
      btnRestartStage: $('btnRestartStage'),
      btnPauseMap: $('btnPauseMap'),
      endModal: $('endModal'),
      endBadge: $('endBadge'),
      endTitle: $('endTitle'),
      endSub: $('endSub'),
      endLootBox: $('endLootBox'),
      endScore: $('endScore'),
      endCombo: $('endCombo'),
      endSouls: $('endSouls'),
      endGrade: $('endGrade'),
      btnEndPrimary: $('btnEndPrimary'),
      btnBoardEnd: $('btnBoardEnd')
    };
  };

  NaiwaQuestGame.prototype.resize = function () {
    if (!this.canvas || !this.ctx) return;
    var w = global.innerWidth || 960;
    var h = global.innerHeight || 540;
    var ua = (global.navigator && global.navigator.userAgent) || '';
    var isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) || ((global.navigator && global.navigator.maxTouchPoints > 0) && Math.min(w, h) <= 900);
    this.dpr = Math.min(global.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    this.canvas.width = Math.round(Cfg.LOGICAL_W * this.dpr);
    this.canvas.height = Math.round(Cfg.LOGICAL_H * this.dpr);
  };

  NaiwaQuestGame.prototype.refreshMapUi = function () {
    var stats = Items.computePlayerStats(this.save);
    if (this.dom.mapPower) this.dom.mapPower.textContent = String(stats.power);
    if (this.dom.mapSouls) this.dom.mapSouls.textContent = String(this.save.souls);
    if (this.dom.mapCleared) this.dom.mapCleared.textContent = this.save.maxStageCleared + '/' + Cfg.STAGES.length;
    if (this.dom.hudSouls) this.dom.hudSouls.textContent = String(this.save.souls);

    if (!this.dom.stageList) return;
    var self = this;
    var html = '';
    for (var i = 0; i < Cfg.STAGES.length; i++) {
      var st = Cfg.STAGES[i];
      var unlocked = i <= this.save.maxStageCleared;
      html += '<button type="button" class="stage-btn' + (i === this.selectedStageIdx ? ' active' : '') + (unlocked ? '' : ' locked') + '" data-stage="' + i + '"' + (unlocked ? '' : ' disabled') + '>' +
        '<strong>' + st.name + (unlocked ? '' : ' 🔒') + '</strong>' +
        '<span>' + st.desc + '</span></button>';
    }
    this.dom.stageList.innerHTML = html;
    var btns = this.dom.stageList.querySelectorAll('.stage-btn:not(.locked)');
    for (var j = 0; j < btns.length; j++) {
      btns[j].addEventListener('click', function () {
        for (var k = 0; k < btns.length; k++) btns[k].classList.remove('active');
        this.classList.add('active');
        self.selectedStageIdx = parseInt(this.getAttribute('data-stage'), 10) || 0;
      });
    }
  };

  NaiwaQuestGame.prototype.refreshBagUi = function () {
    var self = this;
    if (this.dom.bagSouls) this.dom.bagSouls.textContent = String(this.save.souls);

    if (this.dom.equippedSlots) {
      var slotNames = { weapon: '武器', armor: '防具', treasure: '法宝 (F键)' };
      var sHtml = '';
      ['weapon', 'armor', 'treasure'].forEach(function (sl) {
        var g = self.save.equipped[sl];
        var cost = g ? (20 + (g.level || 1) * 18) : 0;
        sHtml += '<div class="slot-card rarity-' + (g ? g.rarity : 'white') + '">' +
          '<b>[' + slotNames[sl] + '] ' + (g ? g.name + ' +' + ((g.level || 1) - 1) : '空') + '</b><br/>' +
          '<span>' + (g ? g.desc : '') + '</span><br/>' +
          (g ? '<button type="button" class="btn-primary btn-sm" style="margin-top:4px;" data-enh="' + sl + '">强化 (' + cost + '🔥)</button>' : '') +
          '</div>';
      });
      this.dom.equippedSlots.innerHTML = sHtml;
      var eBtns = this.dom.equippedSlots.querySelectorAll('button[data-enh]');
      for (var e = 0; e < eBtns.length; e++) {
        eBtns[e].addEventListener('click', function () {
          if (Items.enhanceGear(self.save, this.getAttribute('data-enh'))) {
            if (Audio) Audio.playLoot();
            self.refreshBagUi();
            self.refreshMapUi();
          }
        });
      }
    }

    if (this.dom.bagGrid) {
      var bHtml = '';
      if (!this.save.bag.length) {
        bHtml = '<div class="gear-item" style="grid-column:1/-1;text-align:center;">行囊空空，去击败 Boss 开宝箱吧！</div>';
      } else {
        for (var i = 0; i < this.save.bag.length; i++) {
          var item = this.save.bag[i];
          bHtml += '<button type="button" class="gear-item rarity-' + item.rarity + '" data-bidx="' + i + '">' +
            '<b>' + item.name + '</b><br/><span>' + item.desc + ' (战力' + item.power + ')</span></button>';
        }
      }
      this.dom.bagGrid.innerHTML = bHtml;
      var gBtns = this.dom.bagGrid.querySelectorAll('button[data-bidx]');
      for (var j = 0; j < gBtns.length; j++) {
        gBtns[j].addEventListener('click', function () {
          var idx = parseInt(this.getAttribute('data-bidx'), 10);
          var picked = self.save.bag[idx];
          if (!picked) return;
          var prev = self.save.equipped[picked.slot];
          self.save.bag.splice(idx, 1);
          if (prev) self.save.bag.push(prev);
          self.save.equipped[picked.slot] = picked;
          Items.persistSave(self.save);
          self.refreshBagUi();
          self.refreshMapUi();
        });
      }
    }

    if (this.dom.skillUpgradeGrid) {
      var skHtml = '';
      for (var s = 0; s < Cfg.SKILLS.length; s++) {
        var sk = Cfg.SKILLS[s];
        var lv = this.save.skillLevels[sk.id] || 1;
        var sCost = 25 + lv * 22;
        skHtml += '<div class="skill-up-card"><b>[' + sk.key + '] ' + sk.name + ' Lv.' + lv + '</b><br/>' +
          '<span>' + sk.desc + '</span><br/>' +
          '<button type="button" class="btn-secondary btn-sm" style="margin-top:4px;" data-sk="' + sk.id + '"' + (lv >= 6 ? ' disabled' : '') + '>' +
          (lv >= 6 ? '已满级' : '升级 (' + sCost + '🔥)') + '</button></div>';
      }
      this.dom.skillUpgradeGrid.innerHTML = skHtml;
      var sBtns = this.dom.skillUpgradeGrid.querySelectorAll('button[data-sk]');
      for (var u = 0; u < sBtns.length; u++) {
        sBtns[u].addEventListener('click', function () {
          if (Items.upgradeSkill(self.save, this.getAttribute('data-sk'))) {
            if (Audio) Audio.playLoot();
            self.refreshBagUi();
            self.refreshMapUi();
          }
        });
      }
    }
  };

  NaiwaQuestGame.prototype.startStage = function (idx) {
    this.selectedStageIdx = typeof idx === 'number' ? idx : this.selectedStageIdx;
    var stats = Items.computePlayerStats(this.save);
    this.player = new Player(stats, this.save.skillLevels);
    this.level = new LevelRun(this.selectedStageIdx);
    this.state = 'playing';
    this.syncModals();
    this.updateHud();
    if (Audio) Audio.ensure();
  };

  NaiwaQuestGame.prototype.bindEvents = function () {
    var self = this;
    if (this.dom.btnStartStage) this.dom.btnStartStage.addEventListener('click', function () { self.startStage(self.selectedStageIdx); });
    if (this.dom.btnRestartStage) this.dom.btnRestartStage.addEventListener('click', function () { self.startStage(self.selectedStageIdx); });
    if (this.dom.btnResume) this.dom.btnResume.addEventListener('click', function () { self.togglePause(false); });
    if (this.dom.btnPause) this.dom.btnPause.addEventListener('click', function () { self.togglePause(); });

    var goMap = function () {
      self.state = 'map';
      self.refreshMapUi();
      self.syncModals();
    };
    if (this.dom.btnPauseMap) this.dom.btnPauseMap.addEventListener('click', goMap);
    if (this.dom.btnEndPrimary) this.dom.btnEndPrimary.addEventListener('click', goMap);

    if (this.dom.btnOpenBag) {
      this.dom.btnOpenBag.addEventListener('click', function () {
        self.refreshBagUi();
        if (self.dom.bagModal) self.dom.bagModal.classList.remove('hidden');
      });
    }
    if (this.dom.btnCloseBag) {
      this.dom.btnCloseBag.addEventListener('click', function () {
        if (self.dom.bagModal) self.dom.bagModal.classList.add('hidden');
      });
    }
    if (this.dom.btnEquipBest) {
      this.dom.btnEquipBest.addEventListener('click', function () {
        Items.equipBest(self.save);
        self.refreshBagUi();
        self.refreshMapUi();
      });
    }
    if (this.dom.btnSalvageAll) {
      this.dom.btnSalvageAll.addEventListener('click', function () {
        Items.salvageExtra(self.save);
        self.refreshBagUi();
        self.refreshMapUi();
      });
    }

    if (this.dom.btnMute) {
      this.dom.btnMute.addEventListener('click', function () {
        if (!Audio) return;
        var m = Audio.setMuted(!Audio.getMuted());
        this.textContent = m ? '🔇' : '🔊';
      });
    }

    var openBoard = function () {
      if (global.PlayroomStore && global.PlayroomStore.openModal) global.PlayroomStore.openModal('naiwa-quest');
    };
    if (this.dom.btnBoardMap) this.dom.btnBoardMap.addEventListener('click', openBoard);
    if (this.dom.btnBoardEnd) this.dom.btnBoardEnd.addEventListener('click', openBoard);

    global.addEventListener('keydown', function (e) {
      self.keys[e.code] = true;
      if (e.code === 'Escape' && (self.state === 'playing' || self.state === 'paused')) self.togglePause();
    });
    global.addEventListener('keyup', function (e) { self.keys[e.code] = false; });

    // 移动端触控按键绑定
    if (this.dom.touchControls) {
      var btns = this.dom.touchControls.querySelectorAll('button[data-key]');
      for (var i = 0; i < btns.length; i++) {
        (function (btn) {
          var key = btn.getAttribute('data-key');
          btn.addEventListener('touchstart', function (e) { e.preventDefault(); self.touchKeys[key] = true; }, { passive: false });
          btn.addEventListener('touchend', function () { self.touchKeys[key] = false; });
          btn.addEventListener('touchcancel', function () { self.touchKeys[key] = false; });
          btn.addEventListener('mousedown', function () { self.touchKeys[key] = true; });
          global.addEventListener('mouseup', function () { self.touchKeys[key] = false; });
        })(btns[i]);
      }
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
          self.touchKeys = Object.create(null);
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

  NaiwaQuestGame.prototype.togglePause = function (force) {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    var next = typeof force === 'boolean' ? force : this.state === 'playing';
    this.state = next ? 'paused' : 'playing';
    this.syncModals();
  };

  NaiwaQuestGame.prototype.syncModals = function () {
    if (this.dom.mapModal) this.dom.mapModal.classList.toggle('hidden', this.state !== 'map');
    if (this.dom.pauseModal) this.dom.pauseModal.classList.toggle('hidden', this.state !== 'paused');
    if (this.dom.endModal) this.dom.endModal.classList.toggle('hidden', this.state !== 'ended');

    var isTouch = ('ontouchstart' in global) || (global.navigator && global.navigator.maxTouchPoints > 0);
    if (this.dom.touchControls) this.dom.touchControls.classList.toggle('hidden', !isTouch || this.state !== 'playing');
    if (this.dom.desktopSkillBar) this.dom.desktopSkillBar.classList.toggle('hidden', isTouch || this.state !== 'playing');
  };

  NaiwaQuestGame.prototype.sampleInput = function () {
    var k = this.keys;
    var t = this.touchKeys;
    var cur = {
      left: !!(k.KeyA || k.ArrowLeft || t.left),
      right: !!(k.KeyD || k.ArrowRight || t.right),
      jump: !!(k.KeyK || k.Space || t.jump),
      atk: !!(k.KeyJ || t.atk),
      u: !!(k.KeyU || t.skillU),
      i: !!(k.KeyI || t.skillI),
      o: !!(k.KeyO || t.skillO),
      h: !!(k.KeyH || t.musou),
      f: !!(k.KeyF || t.treasure)
    };
    var frame = {
      left: cur.left,
      right: cur.right,
      jumpPressed: cur.jump && !this.prevKeys.jump,
      atkPressed: cur.atk && !this.prevKeys.atk,
      skillU: cur.u && !this.prevKeys.u,
      skillI: cur.i && !this.prevKeys.i,
      skillO: cur.o && !this.prevKeys.o,
      musou: cur.h && !this.prevKeys.h,
      treasure: cur.f && !this.prevKeys.f
    };
    this.prevKeys = cur;
    return frame;
  };

  NaiwaQuestGame.prototype.step = function (dt) {
    this.timeSec += dt;
    if (this.state === 'map') {
      // 大地图海报背景实时演示：主角高台跃击、捧腹高歌与关卡互动景物
      if (this.player) {
        this.player.x = 560 + Math.sin(this.timeSec * 0.85) * 140;
        this.player.facing = Math.cos(this.timeSec * 0.85) >= 0 ? 1 : -1;
        this.player.vx = this.player.facing * 58;
        this.player.y = 445 - Math.abs(Math.sin(this.timeSec * 2.1)) * 78;
        this.player.laughTimer = (Math.floor(this.timeSec * 0.6) % 2 === 0) ? 0.5 : 0;
        this.player.singPoseTimer = (Math.floor(this.timeSec * 0.6) % 2 === 0) ? 0.5 : 0;
      }
      if (this.level) {
        this.level.timeSec = this.timeSec;
        this.level.cameraX = 240;
      }
      return;
    }
    if (this.state !== 'playing') return;

    var self = this;
    var input = this.sampleInput();
    this.level.step(dt, this.player, input, Audio, {
      onEnd: function (res) { self.finishStage(res); }
    });

    this.hudTimer += dt;
    if (this.hudTimer >= 0.1) {
      this.hudTimer = 0;
      this.updateHud();
    }
  };

  NaiwaQuestGame.prototype.updateHud = function () {
    var p = this.player;
    var st = this.level.stage;
    if (this.dom.hudStage) this.dom.hudStage.textContent = st.name;
    if (this.dom.hudHpBar) this.dom.hudHpBar.style.width = Math.max(0, (p.hp / p.stats.maxHp) * 100) + '%';
    if (this.dom.hudHpText) this.dom.hudHpText.textContent = Math.ceil(p.hp) + '/' + p.stats.maxHp;
    if (this.dom.hudMpBar) this.dom.hudMpBar.style.width = Math.max(0, (p.mp / p.stats.maxMp) * 100) + '%';
    if (this.dom.hudMpText) this.dom.hudMpText.textContent = Math.floor(p.mp) + '/' + p.stats.maxMp;
    if (this.dom.hudMusouBar) this.dom.hudMusouBar.style.width = Math.min(100, Math.floor(p.musou)) + '%';
    if (this.dom.hudMusouText) this.dom.hudMusouText.textContent = p.musouTimer > 0 ? ('无双 ' + p.musouTimer.toFixed(1) + 's') : (Math.floor(p.musou) + '%');
    if (this.dom.hudSouls) this.dom.hudSouls.textContent = String(this.save.souls);

    // 多管彩色 Boss 血条
    var boss = this.level.getBoss();
    if (this.dom.bossHud) {
      this.dom.bossHud.classList.toggle('hidden', !boss);
      if (boss) {
        var totalBars = boss.bars || 3;
        var barSize = boss.maxHp / totalBars;
        var curBarIdx = Math.min(totalBars - 1, Math.floor(Math.max(0, boss.hp - 0.01) / barSize));
        var curFillPct = ((boss.hp - curBarIdx * barSize) / barSize) * 100;
        if (this.dom.bossName) this.dom.bossName.textContent = 'BOSS · ' + boss.name;
        if (this.dom.bossBarsLeft) this.dom.bossBarsLeft.textContent = '×' + (curBarIdx + 1);
        if (this.dom.bossCurFill) {
          this.dom.bossCurFill.style.width = Math.max(0, Math.min(100, curFillPct)) + '%';
          this.dom.bossCurFill.style.background = BOSS_COLORS[curBarIdx % BOSS_COLORS.length];
        }
        if (this.dom.bossUnderFill) {
          this.dom.bossUnderFill.style.width = curBarIdx > 0 ? '100%' : '0%';
          this.dom.bossUnderFill.style.background = curBarIdx > 0 ? BOSS_COLORS[(curBarIdx - 1) % BOSS_COLORS.length] : 'transparent';
        }
      }
    }

    var zone = this.level.zones[this.level.zoneIdx];
    if (this.dom.goBanner) this.dom.goBanner.classList.toggle('hidden', !(zone && zone.cleared && this.level.zoneIdx < this.level.zones.length - 1));
    if (this.dom.comboBadge) this.dom.comboBadge.classList.toggle('hidden', this.level.comboCount < 2);
    if (this.dom.comboNum) this.dom.comboNum.textContent = String(this.level.comboCount);
    if (this.dom.musouBanner) this.dom.musouBanner.classList.toggle('hidden', p.musouTimer <= 0);
  };

  NaiwaQuestGame.prototype.finishStage = function (res) {
    if (this.state === 'ended') return;
    this.state = 'ended';
    var win = res === 'victory';
    var st = this.level.stage;
    var soulsGain = win ? st.soulsReward : Math.round(st.soulsReward * 0.25);
    this.save.souls += soulsGain;

    var loot = null;
    if (win) {
      if (this.selectedStageIdx + 1 > this.save.maxStageCleared) {
        this.save.maxStageCleared = Math.min(Cfg.STAGES.length, this.selectedStageIdx + 1);
      }
      loot = Items.rollBossChest(this.selectedStageIdx);
      if (this.save.bag.length < 32) this.save.bag.push(loot);
      if (Audio) Audio.playLoot();
    }
    Items.persistSave(this.save);

    var stats = Items.computePlayerStats(this.save);
    var hpRatio = this.player.hp / this.player.stats.maxHp;
    var grade = !win ? 'C' : (hpRatio >= 0.7 ? 'S' : (hpRatio >= 0.35 ? 'A' : 'B'));
    var score = Math.round((win ? 1500 : 300) + (this.selectedStageIdx + 1) * 500 + this.level.maxCombo * 25 + stats.power * 0.5);

    if (this.dom.endBadge) this.dom.endBadge.textContent = win ? '★ STAGE CLEAR ★' : 'DEFEAT';
    if (this.dom.endTitle) this.dom.endTitle.textContent = win ? (st.name + ' 通关！') : '惜败重来…';
    if (this.dom.endSub) this.dom.endSub.textContent = win ? '开启 Boss 宝箱收获极品装备与灵魂！' : '去行囊强化装备技能后再挑战！';
    if (this.dom.endScore) this.dom.endScore.textContent = String(score);
    if (this.dom.endCombo) this.dom.endCombo.textContent = String(this.level.maxCombo);
    if (this.dom.endSouls) this.dom.endSouls.textContent = '+' + soulsGain;
    if (this.dom.endGrade) this.dom.endGrade.textContent = grade;

    if (this.dom.endLootBox) {
      this.dom.endLootBox.classList.toggle('hidden', !loot);
      if (loot) {
        this.dom.endLootBox.textContent = '🎁 Boss 宝箱掉落：[' + loot.rarityName + '] ' + loot.name + ' (' + loot.desc + ')';
      }
    }

    if (global.PlayroomStore && global.PlayroomStore.submitScore) {
      global.PlayroomStore.submitScore('naiwa-quest', score, {
        stage: st.name,
        grade: grade,
        maxCombo: this.level.maxCombo,
        power: stats.power
      });
    }
    this.syncModals();
  };

  NaiwaQuestGame.prototype.render = function () {
    if (!this.ctx) return;
    var ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.level.draw(ctx, this.player, this.timeSec);
  };

  NaiwaQuestGame.prototype.loop = function (now) {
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
    global.NaiwaQuestGameInstance = new NaiwaQuestGame();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
