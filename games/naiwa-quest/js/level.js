(function (global) {
  'use strict';

  var Cfg = global.NaiwaQuestConfig;
  var Enemies = global.NaiwaQuestEnemies;
  var Sprites = global.NaiwaSprites;

  function LevelRun(stageIdx) {
    this.stage = Cfg.STAGES[stageIdx || 0] || Cfg.STAGES[0];
    this.stageIdx = this.stage.index;
    this.worldW = 2800;
    this.zones = [
      { minX: 0, maxX: 960, cleared: false, waveSpawned: false, isBossZone: false },
      { minX: 920, maxX: 1880, cleared: false, waveSpawned: false, isBossZone: false },
      { minX: 1840, maxX: 2800, cleared: false, waveSpawned: false, isBossZone: true }
    ];
    this.zoneIdx = 0;
    this.roomMinX = 0;
    this.roomMaxX = 960;
    this.camX = 0;

    this.enemies = [];
    this.hazards = [];
    this.floatTexts = [];
    this.laughWaves = [];
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.comboCount = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.outcome = null; // null | 'victory' | 'defeat'

    this.spawnZoneWave(0);
  }

  LevelRun.prototype.spawnZoneWave = function (idx) {
    var z = this.zones[idx];
    if (!z || z.waveSpawned) return;
    z.waveSpawned = true;
    this.roomMinX = z.minX;
    this.roomMaxX = z.maxX;

    if (z.isBossZone) {
      var boss = Enemies.createEnemy(this.stage.bossId, z.minX + 740, this.stageIdx, true);
      this.enemies.push(boss);
      this.addFloatText(z.minX + 480, 180, '⚠️ ' + this.stage.bossName + ' 现身!', '#fca5a5');
    } else {
      var count = 3 + this.stageIdx;
      for (var i = 0; i < count; i++) {
        var mid = this.stage.mobs[i % this.stage.mobs.length];
        this.enemies.push(Enemies.createEnemy(mid, z.minX + 460 + i * 85, this.stageIdx, false));
      }
    }
  };

  LevelRun.prototype.addFloatText = function (x, y, text, color) {
    if (this.floatTexts.length > 36) this.floatTexts.shift();
    this.floatTexts.push({ x: x, y: y, text: text, color: color || '#FFE045', life: 0.95, maxLife: 0.95 });
  };

  LevelRun.prototype.getBoss = function () {
    for (var i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].isBoss && this.enemies[i].alive) return this.enemies[i];
    }
    return null;
  };

  LevelRun.prototype.step = function (dt, player, input, audio, callbacks) {
    if (this.outcome) return;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }

    var self = this;
    var hitEnemy = function (e, rawDmg, knockX, launchY, labelPrefix) {
      if (!e.alive) return;
      var critRate = player.stats.crit + (player.musouTimer > 0 ? 40 : 0);
      var isCrit = Math.random() * 100 < critRate;
      var dmg = Math.round(rawDmg * (isCrit ? 1.65 : 1.0));
      e.hp -= dmg;
      e.flashTimer = 0.1;
      if (!e.superArmor) {
        e.x += knockX;
        if (launchY < 0) e.vy = launchY;
      }
      self.hitstopTimer = 0.035; // 35ms 轻量顿帧
      self.shakeTimer = 0.10;
      self.comboCount += 1;
      self.maxCombo = Math.max(self.maxCombo, self.comboCount);
      self.comboTimer = 2.4;
      player.musou = Math.min(100, player.musou + 5.5);

      var tag = (labelPrefix ? labelPrefix + ' ' : '') + (isCrit ? '暴击!' : '') + '-' + dmg;
      self.addFloatText(e.x, e.y - 68, tag, isCrit ? '#FFE045' : '#ffffff');
      if (audio) audio.playHit(isCrit);

      if (e.hp <= 0) {
        e.alive = false;
        player.musou = Math.min(100, player.musou + 12);
      }
    };

    var bounds = { minX: this.roomMinX + 34, maxX: (this.zones[this.zoneIdx].cleared && this.zoneIdx < this.zones.length - 1) ? this.zones[this.zoneIdx + 1].maxX - 34 : this.roomMaxX - 34 };
    player.update(dt, input, bounds, {
      onJump: function () { if (audio) audio.playJump(); },
      onSkill: function (sid) { if (audio) audio.playSkill(sid); },
      onMeleeHit: function (hx, hy, hr, dmg, kx, ly) {
        for (var i = 0; i < self.enemies.length; i++) {
          var e = self.enemies[i];
          if (e.alive && Math.abs(e.x - hx) <= hr && Math.abs(e.y - hy - 20) <= 95) {
            hitEnemy(e, dmg, kx, ly);
          }
        }
      },
      onAreaHit: function (hx, hy, hr, dmg, kx, ly, label) {
        for (var i = 0; i < self.enemies.length; i++) {
          var e = self.enemies[i];
          if (e.alive && Math.abs(e.x - hx) <= hr) {
            hitEnemy(e, dmg, kx, ly, label);
          }
        }
      },
      onAfterimageBlast: function (ax, ay, dmg) {
        self.laughWaves.push({ x: ax, y: ay, r: 16, maxR: 110, alpha: 1, text: '爆!' });
        for (var i = 0; i < self.enemies.length; i++) {
          var e = self.enemies[i];
          if (e.alive && Math.abs(e.x - ax) <= 100) hitEnemy(e, dmg, 0, -140, '残影爆');
        }
      },
      onFullScreenRoar: function (dmg, stunSec) {
        self.laughWaves.push({ x: player.x, y: player.y - 40, r: 30, maxR: 540, alpha: 1, text: '哈哈哈哈震天吼!!' });
        self.shakeTimer = 0.3;
        for (var i = 0; i < self.enemies.length; i++) {
          var e = self.enemies[i];
          if (!e.alive) continue;
          hitEnemy(e, dmg, (e.x >= player.x ? 1 : -1) * 50, -160, '震天吼');
          if (e.alive && stunSec > 0) e.stunTimer = Math.max(e.stunTimer, stunSec);
        }
      },
      onTreasure: function (tid) {
        if (tid === 'naicha_pot') {
          var heal = Math.round(player.stats.maxHp * 0.35);
          player.hp = Math.min(player.stats.maxHp, player.hp + heal);
          self.addFloatText(player.x, player.y - 75, '🧋 奶茶壶回血 +' + heal, '#4ade80');
        } else if (tid === 'naishi_bomb') {
          self.addFloatText(player.x, player.y - 75, '💩 奶屎弹定身全场 2s!', '#bef264');
          for (var i = 0; i < self.enemies.length; i++) {
            if (self.enemies[i].alive) self.enemies[i].stunTimer = Math.max(self.enemies[i].stunTimer, 2.0);
          }
        } else {
          player.shieldTimer = 4.0;
          self.addFloatText(player.x, player.y - 75, '🍼 奶瓶盾减伤 70%!', '#7dd3fc');
        }
        if (audio) audio.playLoot();
      }
    });

    var hurtPlayer = function (rawDmg) {
      if (player.invulnTimer > 0) return;
      var defMul = Math.max(0.35, 100 / (100 + player.stats.def));
      var shieldMul = player.shieldTimer > 0 ? 0.3 : 1.0;
      var dmg = Math.max(4, Math.round(rawDmg * defMul * shieldMul));
      player.hp = Math.max(0, player.hp - dmg);
      player.invulnTimer = player.superArmorTimer > 0 ? 0.4 : 0.75;
      self.addFloatText(player.x, player.y - 68, '-' + dmg, '#f87171');
      if (player.hp <= 0) {
        self.outcome = 'defeat';
        if (callbacks && callbacks.onEnd) callbacks.onEnd('defeat');
      }
    };

    // 更新怪物
    for (var ei = this.enemies.length - 1; ei >= 0; ei--) {
      var e = this.enemies[ei];
      if (!e.alive) { this.enemies.splice(ei, 1); continue; }
      Enemies.updateEnemy(e, dt, player, this, {
        onHitPlayer: function (d) { hurtPlayer(d); }
      });
    }

    // 更新敌方飞行物与预警阵
    for (var hi = this.hazards.length - 1; hi >= 0; hi--) {
      var h = this.hazards[hi];
      if (h.kind === 'lightning') {
        h.timer -= dt;
        if (h.timer <= 0) {
          if (Math.abs(player.x - h.x) <= h.r + 22) hurtPlayer(h.dmg);
          this.laughWaves.push({ x: h.x, y: h.y - 25, r: 10, maxR: 65, alpha: 1, text: '⚡' });
          this.hazards.splice(hi, 1);
        }
      } else {
        h.life -= dt;
        if (h.homing) {
          var ang = Math.atan2(player.y - 30 - h.y, player.x - h.x);
          h.vx += Math.cos(ang) * 280 * dt;
        }
        h.x += (h.vx || 0) * dt;
        if (Math.abs(player.x - h.x) <= h.r + 18 && Math.abs(player.y - 30 - h.y) <= h.r + 34) {
          hurtPlayer(h.dmg);
          this.hazards.splice(hi, 1);
          continue;
        }
        if (h.life <= 0) this.hazards.splice(hi, 1);
      }
    }

    // 区域波次清理 & GO -> 推进
    var curZone = this.zones[this.zoneIdx];
    if (this.enemies.length === 0 && !curZone.cleared) {
      curZone.cleared = true;
      if (this.zoneIdx >= this.zones.length - 1) {
        this.outcome = 'victory';
        if (callbacks && callbacks.onEnd) callbacks.onEnd('victory');
        return;
      }
    }
    if (curZone.cleared && this.zoneIdx < this.zones.length - 1) {
      var nextZ = this.zones[this.zoneIdx + 1];
      if (player.x >= nextZ.minX + 60) {
        this.zoneIdx += 1;
        this.spawnZoneWave(this.zoneIdx);
      }
    }

    // 相机跟随
    var targetCam = Math.max(this.roomMinX, Math.min(this.roomMaxX - Cfg.LOGICAL_W, player.x - Cfg.LOGICAL_W * 0.38));
    if (curZone.cleared && this.zoneIdx < this.zones.length - 1) {
      targetCam = Math.max(0, Math.min(this.worldW - Cfg.LOGICAL_W, player.x - Cfg.LOGICAL_W * 0.38));
    }
    this.camX += (targetCam - this.camX) * Math.min(1, dt * 7);

    // 飘字与波纹
    for (var w = this.laughWaves.length - 1; w >= 0; w--) {
      var lw = this.laughWaves[w];
      lw.r += dt * 420;
      lw.alpha = Math.max(0, 1 - lw.r / lw.maxR);
      if (lw.r >= lw.maxR) this.laughWaves.splice(w, 1);
    }
    for (var t = this.floatTexts.length - 1; t >= 0; t--) {
      var ft = this.floatTexts[t];
      ft.life -= dt;
      ft.y -= dt * 36;
      if (ft.life <= 0) this.floatTexts.splice(t, 1);
    }
  };

  LevelRun.prototype.draw = function (ctx, player, time) {
    var st = this.stage;
    var bg = ctx.createLinearGradient(0, 0, 0, Cfg.LOGICAL_H);
    bg.addColorStop(0, st.bgTop);
    bg.addColorStop(1, st.bgBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, Cfg.LOGICAL_W, Cfg.LOGICAL_H);

    var shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * 8 : 0;
    var shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * 8 : 0;

    ctx.save();
    ctx.translate(-this.camX + shakeX, shakeY);

    // 地面与关卡装饰柱
    ctx.fillStyle = st.floorColor;
    ctx.fillRect(0, Cfg.GROUND_Y, this.worldW, Cfg.LOGICAL_H - Cfg.GROUND_Y);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    for (var px = 120; px < this.worldW; px += 260) {
      ctx.fillRect(px, 140, 26, Cfg.GROUND_Y - 140);
    }

    // 敌方预警阵/冲击波
    for (var hi = 0; hi < this.hazards.length; hi++) {
      var h = this.hazards[hi];
      if (h.kind === 'lightning') {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
        ctx.fillRect(h.x - h.r, 0, h.r * 2, Cfg.GROUND_Y);
      } else {
        ctx.fillStyle = h.kind === 'dark_orb' ? '#581c87' : '#f97316';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (var i = 0; i < this.enemies.length; i++) {
      Enemies.drawEnemy(ctx, this.enemies[i], time);
    }

    player.draw(ctx, time);

    if (Sprites) {
      for (var w = 0; w < this.laughWaves.length; w++) {
        var lw = this.laughWaves[w];
        Sprites.drawLaughWave(ctx, lw.x, lw.y, lw.r, lw.alpha, lw.text);
      }
    }

    ctx.font = '900 16px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    for (var t = 0; t < this.floatTexts.length; t++) {
      var ft = this.floatTexts[t];
      ctx.globalAlpha = Math.min(1, ft.life / ft.maxLife);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  };

  global.NaiwaQuestLevel = LevelRun;
})(window);
