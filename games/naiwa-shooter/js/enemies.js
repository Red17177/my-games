(function (global) {
  'use strict';

  var Cfg = global.NaiwaShooterConfig;
  var Sprites = global.NaiwaSprites;

  function EnemySystem() {
    this.enemies = [];
    this.drops = [];
    this.boss = null;
    this.lasers = [];
    this.stageIndex = 0;
    this.loopCount = 0;
    this.stageTimer = 0;
    this.spawnTimer = 0;
    this.warningTimer = 0;
    this.bossSpawned = false;
  }

  EnemySystem.prototype.resetStage = function (stageIdx, loopCount) {
    this.stageIndex = stageIdx % Cfg.STAGES.length;
    this.loopCount = loopCount || 0;
    this.enemies = [];
    this.drops = [];
    this.boss = null;
    this.lasers = [];
    this.stageTimer = 0;
    this.spawnTimer = 0.6;
    this.warningTimer = 0;
    this.bossSpawned = false;
  };

  EnemySystem.prototype.getStageMeta = function () {
    return Cfg.STAGES[this.stageIndex];
  };

  EnemySystem.prototype.getHpScale = function () {
    return 1 + this.loopCount * 0.55;
  };

  EnemySystem.prototype.spawnMob = function () {
    var st = this.getStageMeta();
    var id = st.mobs[Math.floor(Math.random() * st.mobs.length)];
    var hpScale = this.getHpScale();
    var x = 44 + Math.random() * (Cfg.LOGICAL_W - 88);
    this.enemies.push({
      alive: true,
      id: id,
      x: x,
      y: -36,
      vx: (Math.random() - 0.5) * 70,
      vy: 90 + Math.random() * 55,
      r: 22,
      hp: Math.round((40 + this.stageIndex * 22) * hpScale),
      maxHp: Math.round((40 + this.stageIndex * 22) * hpScale),
      fireTimer: 0.7 + Math.random() * 1.0,
      flash: 0,
      score: 120
    });
  };

  EnemySystem.prototype.spawnBoss = function () {
    var st = this.getStageMeta();
    var hp = Math.round(st.bossHp * this.getHpScale());
    this.bossSpawned = true;
    this.warningTimer = 2.0;
    this.boss = {
      alive: true,
      id: st.bossId,
      partnerId: st.bossPartnerId || null,
      phase2Id: st.bossPhase2Id || null,
      name: st.bossName,
      x: Cfg.LOGICAL_W * 0.5,
      y: -80,
      targetY: 135,
      vx: 72,
      r: 56,
      hp: hp,
      maxHp: hp,
      phase: 1,
      attackTimer: 1.5,
      patternIdx: 0,
      flash: 0,
      diveState: 'none',
      diveTimer: 0
    };
  };

  EnemySystem.prototype.spawnDrop = function (x, y, forceKind) {
    var r = Math.random();
    var kind = forceKind;
    if (!kind) {
      if (r < 0.24) kind = 'power';
      else if (r < 0.34) kind = 'naiping';
      else if (r < 0.44) kind = 'naidan';
      else if (r < 0.52) kind = 'weapon';
      else kind = 'coin';
    }
    var weaponKind = null;
    if (kind === 'weapon') {
      var wk = ['bubble_spread', 'laugh_laser', 'egg_homing'];
      weaponKind = wk[Math.floor(Math.random() * wk.length)];
    }
    this.drops.push({
      x: x,
      y: y,
      vy: 110,
      r: 16,
      kind: kind,
      weaponKind: weaponKind,
      life: 10
    });
  };

  EnemySystem.prototype.update = function (dt, pool, player, callbacks) {
    var st = this.getStageMeta();
    this.stageTimer += dt;
    if (this.warningTimer > 0) this.warningTimer = Math.max(0, this.warningTimer - dt);

    // 刷小怪或触发 Boss
    if (!this.bossSpawned) {
      if (this.stageTimer >= st.waveDuration && this.enemies.length <= 2) {
        this.spawnBoss();
        if (callbacks && callbacks.onBossWarning) callbacks.onBossWarning(this.boss);
      } else {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0 && this.enemies.length < 7) {
          this.spawnTimer = Math.max(0.55, 1.35 - this.stageIndex * 0.16);
          this.spawnMob();
        }
      }
    }

    // 更新杂兵
    for (var i = this.enemies.length - 1; i >= 0; i--) {
      var e = this.enemies[i];
      if (!e.alive) { this.enemies.splice(i, 1); continue; }
      if (e.flash > 0) e.flash -= dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.x < 32 || e.x > Cfg.LOGICAL_W - 32) e.vx = -e.vx;

      e.fireTimer -= dt;
      if (e.fireTimer <= 0 && e.y > 30 && e.y < Cfg.LOGICAL_H * 0.65) {
        e.fireTimer = Math.max(1.0, 2.0 - this.stageIndex * 0.18);
        var ang = Math.atan2(player.y - e.y, player.x - e.x);
        pool.spawnEnemyBullet({
          x: e.x, y: e.y + 18,
          vx: Math.cos(ang) * (175 + this.stageIndex * 22),
          vy: Math.sin(ang) * (175 + this.stageIndex * 22),
          r: 5
        });
      }

      if (e.y > Cfg.LOGICAL_H + 50) {
        this.enemies.splice(i, 1);
      }
    }

    // 更新 Boss
    if (this.boss && this.boss.alive) {
      this.updateBoss(dt, pool, player, callbacks);
    }

    // 更新预警激光阵（第 2 关虎啸激光、第 4 关二阶段激光阵）
    for (var li = this.lasers.length - 1; li >= 0; li--) {
      var l = this.lasers[li];
      l.timer -= dt;
      if (l.timer <= 0) {
        if (l.phase === 'warn') {
          l.phase = 'fire';
          l.timer = 0.45;
        } else {
          this.lasers.splice(li, 1);
        }
      }
    }

    // 更新掉落物
    var magnetR = 45 + (player.magnetBonus || 0);
    for (var di = this.drops.length - 1; di >= 0; di--) {
      var d = this.drops[di];
      d.life -= dt;
      d.y += d.vy * dt;
      if (d.kind === 'coin' || d.kind === 'power') {
        var dx = player.x - d.x;
        var dy = player.y - d.y;
        var dist = Math.hypot(dx, dy);
        if (dist < magnetR && dist > 1) {
          d.x += (dx / dist) * 320 * dt;
          d.y += (dy / dist) * 320 * dt;
        }
      }
      if (d.life <= 0 || d.y > Cfg.LOGICAL_H + 30) {
        this.drops.splice(di, 1);
      }
    }
  };

  EnemySystem.prototype.updateBoss = function (dt, pool, player, callbacks) {
    var b = this.boss;
    if (b.flash > 0) b.flash -= dt;

    if (b.y < b.targetY) {
      b.y += 120 * dt;
      return;
    }

    // 半血触发第 4 关二阶段 WARNING
    if (b.phase === 1 && b.hp <= b.maxHp * 0.5 && this.stageIndex === 3) {
      b.phase = 2;
      if (b.phase2Id) b.id = b.phase2Id;
      this.warningTimer = 1.8;
      pool.clearEnemyBullets();
      if (callbacks && callbacks.onBossPhase2) callbacks.onBossPhase2(b);
    }

    // Boss 巡航 / 俯冲
    if (b.diveState === 'diving') {
      b.y += 380 * dt;
      if (b.y >= Cfg.LOGICAL_H * 0.58) b.diveState = 'returning';
    } else if (b.diveState === 'returning') {
      b.y -= 260 * dt;
      if (b.y <= b.targetY) { b.y = b.targetY; b.diveState = 'none'; }
    } else {
      b.x += b.vx * dt;
      if (b.x < 76 || b.x > Cfg.LOGICAL_W - 76) b.vx = -b.vx;
    }

    b.attackTimer -= dt;
    if (b.attackTimer > 0) return;

    b.patternIdx = (b.patternIdx + 1) % 3;
    if (this.stageIndex === 0) {
      // 1关 奶鸡：分裂蛋 + 扇形弹幕
      b.attackTimer = 1.45;
      if (b.patternIdx === 0) {
        pool.spawnEnemyBullet({ x: b.x, y: b.y + 30, vx: (player.x - b.x) * 0.45, vy: 150, r: 10, color: '#f59e0b', splitTimer: 0.95 });
      } else {
        for (var a = -2; a <= 2; a++) {
          var rad = Math.PI * 0.5 + a * 0.22;
          pool.spawnEnemyBullet({ x: b.x, y: b.y + 28, vx: Math.cos(rad) * 210, vy: Math.sin(rad) * 210, r: 6 });
        }
      }
    } else if (this.stageIndex === 1) {
      // 2关 奶虎：蓄力红线虎啸激光 + 俯冲
      b.attackTimer = 1.65;
      if (b.patternIdx === 0) {
        this.lasers.push({ x: player.x, w: 34, phase: 'warn', timer: 0.85 });
      } else if (b.patternIdx === 1) {
        b.diveState = 'diving';
      } else {
        for (var k = -3; k <= 3; k++) {
          var ang = Math.PI * 0.5 + k * 0.16;
          pool.spawnEnemyBullet({ x: b.x, y: b.y + 26, vx: Math.cos(ang) * 230, vy: Math.sin(ang) * 230, r: 6, color: '#fb923c' });
        }
      }
    } else if (this.stageIndex === 2) {
      // 3关 奶蛇 & 豆奶：螺旋弹幕 + 定位光束
      b.attackTimer = 1.25;
      if (b.patternIdx === 0) {
        this.lasers.push({ x: player.x, w: 30, phase: 'warn', timer: 0.78 });
      }
      var count = 10;
      var base = b.patternIdx * 0.35;
      for (var s = 0; s < count; s++) {
        var r2 = base + (s / count) * Math.PI * 2;
        pool.spawnEnemyBullet({ x: b.x, y: b.y + 10, vx: Math.cos(r2) * 185, vy: Math.sin(r2) * 185, r: 5.5, color: '#c084fc' });
      }
    } else {
      // 4关 奶龙 / 西格玛奶：一阶段扇形 + 二阶段花瓣弹幕 & 留有走位通道的激光阵
      b.attackTimer = b.phase === 2 ? 1.15 : 1.35;
      var petals = b.phase === 2 ? 12 : 8;
      var rot = b.patternIdx * 0.28;
      for (var p = 0; p < petals; p++) {
        var pr = rot + (p / petals) * Math.PI * 2;
        pool.spawnEnemyBullet({ x: b.x, y: b.y + 12, vx: Math.cos(pr) * 190, vy: Math.sin(pr) * 190, r: 5.5, color: b.phase === 2 ? '#facc15' : '#38bdf8' });
      }
      if (b.phase === 2 && b.patternIdx === 1) {
        // 留出 140px 安全走位通道的 2 条激光柱
        var safeX = 90 + Math.random() * (Cfg.LOGICAL_W - 180);
        if (safeX - 95 > 25) this.lasers.push({ x: safeX - 95, w: 28, phase: 'warn', timer: 0.95 });
        if (safeX + 95 < Cfg.LOGICAL_W - 25) this.lasers.push({ x: safeX + 95, w: 28, phase: 'warn', timer: 0.95 });
      }
    }
  };

  EnemySystem.prototype.draw = function (ctx, time) {
    // 激光预警与发射
    for (var li = 0; li < this.lasers.length; li++) {
      var l = this.lasers[li];
      if (l.phase === 'warn') {
        ctx.save();
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(l.x, 0);
        ctx.lineTo(l.x, Cfg.LOGICAL_H);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.86)';
        ctx.fillRect(l.x - l.w * 0.5, 0, l.w, Cfg.LOGICAL_H);
        ctx.fillStyle = '#fff';
        ctx.fillRect(l.x - l.w * 0.2, 0, l.w * 0.4, Cfg.LOGICAL_H);
      }
    }

    // 掉落物
    for (var di = 0; di < this.drops.length; di++) {
      var d = this.drops[di];
      if (d.kind === 'naiping' || d.kind === 'naidan') {
        if (Sprites) Sprites.drawUnit(ctx, d.kind, d.x, d.y, 34, { shadow: false });
      } else if (d.kind === 'power') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(d.x, d.y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '900 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('P', d.x, d.y + 1);
      } else if (d.kind === 'weapon') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(d.x, d.y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '900 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('W', d.x, d.y + 1);
      } else {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(d.x, d.y, 9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 杂兵
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (Sprites) {
        Sprites.drawUnit(ctx, e.id, e.x, e.y, 50, {
          walkBob: Math.sin(time * 9 + i) * 3,
          flashWhite: e.flash > 0,
          shadow: false
        });
      }
    }

    // Boss
    if (this.boss && this.boss.alive && Sprites) {
      var b = this.boss;
      if (b.partnerId) {
        Sprites.drawUnit(ctx, b.partnerId, b.x - 54, b.y + 10, 74, {
          walkBob: Math.sin(time * 5) * 4,
          flashWhite: b.flash > 0,
          shadow: false
        });
      }
      Sprites.drawUnit(ctx, b.id, b.x, b.y, 118, {
        walkBob: Math.sin(time * 4) * 5,
        flashWhite: b.flash > 0,
        shadow: false
      });
    }
  };

  global.NaiwaShooterEnemies = EnemySystem;
})(window);
