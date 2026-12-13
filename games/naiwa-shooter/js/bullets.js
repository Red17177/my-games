(function (global) {
  'use strict';

  var Cfg = global.NaiwaShooterConfig;

  function BulletManager() {
    this.playerBullets = [];
    this.enemyBullets = [];
    this.enemyLasers = [];
    this.pickups = [];
    this.particles = [];
    this.floatTexts = [];
    this.laughWaves = [];
  }

  BulletManager.prototype.reset = function () {
    this.playerBullets.length = 0;
    this.enemyBullets.length = 0;
    this.enemyLasers.length = 0;
    this.pickups.length = 0;
    this.particles.length = 0;
    this.floatTexts.length = 0;
    this.laughWaves.length = 0;
  };

  BulletManager.prototype.spawnPlayer = function (b) {
    if (this.playerBullets.length >= 280) this.playerBullets.shift();
    this.playerBullets.push({
      x: b.x,
      y: b.y,
      vx: b.vx || 0,
      vy: b.vy || -680,
      dmg: b.dmg || 14,
      r: b.r || 6,
      kind: b.kind || 'bubble',
      color: b.color || '#7dd3fc',
      homing: !!b.homing,
      pierce: b.pierce || 0,
      hitIds: null
    });
  };

  BulletManager.prototype.spawnEnemy = function (b) {
    if (this.enemyBullets.length >= 420) this.enemyBullets.shift();
    this.enemyBullets.push({
      x: b.x,
      y: b.y,
      vx: b.vx || 0,
      vy: b.vy || 180,
      ax: b.ax || 0,
      ay: b.ay || 0,
      r: b.r || 5.5,
      shape: b.shape || 'orb',
      color: b.color || '#ff5e8e',
      rot: Math.atan2(b.vy || 180, b.vx || 0),
      grazed: false,
      life: b.life || 7.5
    });
  };

  BulletManager.prototype.spawnEnemyLaser = function (x, width, warnDur, activeDur, color) {
    this.enemyLasers.push({
      x: x,
      w: width || 34,
      warnTimer: warnDur || 0.95,
      warnTotal: warnDur || 0.95,
      activeTimer: activeDur || 0.72,
      color: color || '#ffe045',
      hitCooldown: 0
    });
  };

  BulletManager.prototype.spawnPickup = function (x, y, kind) {
    if (this.pickups.length >= 80) this.pickups.shift();
    this.pickups.push({
      x: x,
      y: y,
      vx: (Math.random() - 0.5) * 46,
      vy: -85,
      kind: kind || 'coin', // coin | star | power | wingman | shield | bomb | hp | overdrive
      r: kind === 'star' ? 9 : 13
    });
  };

  BulletManager.prototype.clearEnemyBulletsToCoins = function (scoreReward) {
    var count = this.enemyBullets.length;
    for (var i = 0; i < count; i++) {
      var b = this.enemyBullets[i];
      if (i % 2 === 0 && this.pickups.length < 75) {
        this.pickups.push({ x: b.x, y: b.y, vx: (Math.random() - 0.5) * 30, vy: -40, kind: 'star', r: 9 });
      }
      this.spawnParticles(b.x, b.y, '#ffe045', 2, 95);
    }
    this.enemyBullets.length = 0;
    this.enemyLasers.length = 0;
    if (count > 0 && scoreReward) {
      this.addFloatText(Cfg.LOGICAL_W * 0.5, 210, '💥 消弹 +' + count + ' (+' + (count * scoreReward) + ')', '#ffe045');
    }
    return count;
  };

  BulletManager.prototype.spawnParticles = function (x, y, color, count, speed) {
    var sp = speed || 180;
    for (var i = 0; i < count; i++) {
      if (this.particles.length >= 160) this.particles.shift();
      var ang = Math.random() * Math.PI * 2;
      var spd = sp * (0.35 + Math.random() * 0.8);
      this.particles.push({
        x: x, y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.5 + Math.random() * 3.5,
        color: color || '#ffe045',
        life: 0.25 + Math.random() * 0.22,
        maxLife: 0.47
      });
    }
  };

  BulletManager.prototype.addFloatText = function (x, y, text, color) {
    if (this.floatTexts.length >= 28) this.floatTexts.shift();
    this.floatTexts.push({ x: x, y: y, vy: -44, text: text, color: color || '#ffffff', life: 0.7, maxLife: 0.7 });
  };

  BulletManager.prototype.update = function (dt, enemies, player, callbacks) {
    // 1. 玩家弹幕更新（含跟踪蛋导弹与穿透笑声波）
    for (var i = this.playerBullets.length - 1; i >= 0; i--) {
      var pb = this.playerBullets[i];
      if (pb.homing && enemies && enemies.length > 0) {
        var best = null;
        var bestD = 999999;
        for (var e = 0; e < enemies.length; e++) {
          var cand = enemies[e];
          if (cand.dead || cand.y < -10) continue;
          var d = Math.hypot(cand.x - pb.x, cand.y - pb.y);
          if (d < bestD) { bestD = d; best = cand; }
        }
        if (best) {
          var desired = Math.atan2(best.y - pb.y, best.x - pb.x);
          var cur = Math.atan2(pb.vy, pb.vx);
          var diff = Math.atan2(Math.sin(desired - cur), Math.cos(desired - cur));
          var nextA = cur + Math.max(-5.2 * dt, Math.min(5.2 * dt, diff));
          var spd = Math.hypot(pb.vx, pb.vy);
          pb.vx = Math.cos(nextA) * spd;
          pb.vy = Math.sin(nextA) * spd;
        }
      }
      pb.x += pb.vx * dt;
      pb.y += pb.vy * dt;
      if (pb.y < -40 || pb.y > Cfg.LOGICAL_H + 40 || pb.x < -40 || pb.x > Cfg.LOGICAL_W + 40) {
        this.playerBullets.splice(i, 1);
      }
    }

    // 2. 敌方弹幕更新 + 5.5px 核心判定 & 22px 擦弹判定
    var coreR = Cfg.PLAYER_CORE_RADIUS;
    var grazeR = Cfg.GRAZE_RADIUS;
    for (var j = this.enemyBullets.length - 1; j >= 0; j--) {
      var eb = this.enemyBullets[j];
      eb.vx += eb.ax * dt;
      eb.vy += eb.ay * dt;
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      eb.life -= dt;
      if (eb.shape === 'needle' || eb.shape === 'petal') {
        eb.rot = Math.atan2(eb.vy, eb.vx);
      }

      if (eb.life <= 0 || eb.y < -60 || eb.y > Cfg.LOGICAL_H + 60 || eb.x < -60 || eb.x > Cfg.LOGICAL_W + 60) {
        this.enemyBullets.splice(j, 1);
        continue;
      }

      if (player && player.hp > 0) {
        var dist = Math.hypot(eb.x - player.x, eb.y - player.y);
        if (dist <= coreR + eb.r * 0.72) {
          this.enemyBullets.splice(j, 1);
          if (callbacks && callbacks.onPlayerHit) callbacks.onPlayerHit(1);
          continue;
        }
        if (!eb.grazed && dist <= grazeR + eb.r) {
          eb.grazed = true;
          this.spawnParticles((player.x + eb.x) * 0.5, (player.y + eb.y) * 0.5, '#f472b6', 3, 140);
          if (callbacks && callbacks.onGraze) callbacks.onGraze(eb);
        }
      }
    }

    // 3. Boss 预警激光柱更新
    for (var l = this.enemyLasers.length - 1; l >= 0; l--) {
      var lz = this.enemyLasers[l];
      if (lz.warnTimer > 0) {
        lz.warnTimer -= dt;
      } else {
        lz.activeTimer -= dt;
        if (lz.hitCooldown > 0) lz.hitCooldown = Math.max(0, lz.hitCooldown - dt);
        if (player && player.hp > 0 && lz.hitCooldown <= 0 && Math.abs(player.x - lz.x) <= lz.w * 0.45 + coreR) {
          lz.hitCooldown = 0.55;
          if (callbacks && callbacks.onPlayerHit) callbacks.onPlayerHit(1);
        }
        if (lz.activeTimer <= 0) this.enemyLasers.splice(l, 1);
      }
    }

    // 4. 星核与补给自动吸引（受机库 magnet 升级加成）
    var magnetR = player ? player.magnetRadius : 115;
    for (var p = this.pickups.length - 1; p >= 0; p--) {
      var pk = this.pickups[p];
      pk.vy = Math.min(185, pk.vy + 220 * dt);
      if (player) {
        var dx = player.x - pk.x;
        var dy = player.y - pk.y;
        var d2 = Math.hypot(dx, dy);
        var pullRange = pk.kind === 'star' ? Math.max(280, magnetR + 60) : magnetR;
        if (d2 < pullRange || player.y < 230) {
          var pull = pk.kind === 'star' ? 460 : 390;
          pk.x += (dx / Math.max(1, d2)) * pull * dt;
          pk.y += (dy / Math.max(1, d2)) * pull * dt;
        }
      }
      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;
      pk.vx *= Math.pow(0.15, dt);

      if (player && Math.hypot(player.x - pk.x, player.y - pk.y) <= 24 + pk.r) {
        if (callbacks && callbacks.onPickup) callbacks.onPickup(pk);
        this.pickups.splice(p, 1);
        continue;
      }
      if (pk.y > Cfg.LOGICAL_H + 30) this.pickups.splice(p, 1);
    }

    // 5. 粒子 & 笑声核弹波 & 飘字
    for (var pt = this.particles.length - 1; pt >= 0; pt--) {
      var part = this.particles[pt];
      part.x += part.vx * dt;
      part.y += part.vy * dt;
      part.life -= dt;
      if (part.life <= 0) this.particles.splice(pt, 1);
    }
    for (var lw = this.laughWaves.length - 1; lw >= 0; lw--) {
      var wave = this.laughWaves[lw];
      wave.r += 480 * dt;
      wave.alpha -= dt * 1.15;
      if (wave.alpha <= 0) this.laughWaves.splice(lw, 1);
    }
    for (var ft = this.floatTexts.length - 1; ft >= 0; ft--) {
      var ftxt = this.floatTexts[ft];
      ftxt.y += ftxt.vy * dt;
      ftxt.life -= dt;
      if (ftxt.life <= 0) this.floatTexts.splice(ft, 1);
    }
  };

  BulletManager.prototype.draw = function (ctx) {
    var Sprites = global.NaiwaSprites;

    // 预警激光柱
    for (var l = 0; l < this.enemyLasers.length; l++) {
      var lz = this.enemyLasers[l];
      if (lz.warnTimer > 0) {
        var wp = 1 - lz.warnTimer / lz.warnTotal;
        ctx.fillStyle = 'rgba(255, 58, 88, ' + (0.12 + wp * 0.25).toFixed(2) + ')';
        ctx.fillRect(lz.x - lz.w * 0.5, 0, lz.w, Cfg.LOGICAL_H);
        ctx.strokeStyle = '#ff4d6d';
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.moveTo(lz.x, 0); ctx.lineTo(lz.x, Cfg.LOGICAL_H);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = lz.color;
        ctx.fillRect(lz.x - lz.w * 0.5, 0, lz.w, Cfg.LOGICAL_H);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(lz.x - lz.w * 0.22, 0, lz.w * 0.44, Cfg.LOGICAL_H);
      }
    }

    // 玩家弹幕（零 shadowBlur）
    for (var i = 0; i < this.playerBullets.length; i++) {
      var pb = this.playerBullets[i];
      if (pb.kind === 'laser') {
        ctx.fillStyle = pb.color;
        ctx.fillRect(pb.x - pb.r * 0.55, pb.y - 18, pb.r * 1.1, 34);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(pb.x - 1.5, pb.y - 16, 3, 30);
      } else if (pb.kind === 'egg') {
        ctx.fillStyle = '#fce7f3';
        ctx.beginPath();
        ctx.ellipse(pb.x, pb.y, pb.r * 0.9, pb.r * 1.25, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.arc(pb.x, pb.y + 1, pb.r * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = pb.color;
        ctx.beginPath();
        ctx.arc(pb.x, pb.y, pb.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(pb.x - pb.r * 0.28, pb.y - pb.r * 0.28, pb.r * 0.36, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 补给品（小奶盖能量星核 / 消弹星核粒子 / 强化道具，零 shadowBlur）
    var pickupLabel = { power: 'P', wingman: 'W', shield: '🛡', bomb: '😂', hp: '♥', overdrive: '⚡' };
    var pickupColor = { power: '#f97316', wingman: '#38bdf8', shield: '#60a5fa', bomb: '#fb7185', hp: '#4ade80', overdrive: '#ffe045' };
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var p = 0; p < this.pickups.length; p++) {
      var pk = this.pickups[p];
      if (pk.kind === 'star') {
        var sx = pk.x;
        var sy = pk.y;
        ctx.fillStyle = 'rgba(253, 224, 71, 0.28)';
        ctx.beginPath();
        ctx.arc(sx, sy, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(sx, sy - 6.5);
        ctx.lineTo(sx + 2.2, sy - 2.2);
        ctx.lineTo(sx + 6.5, sy);
        ctx.lineTo(sx + 2.2, sy + 2.2);
        ctx.lineTo(sx, sy + 6.5);
        ctx.lineTo(sx - 2.2, sy + 2.2);
        ctx.lineTo(sx - 6.5, sy);
        ctx.lineTo(sx - 2.2, sy - 2.2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      if (pk.kind === 'coin') {
        var cx = pk.x;
        var cy = pk.y;
        ctx.fillStyle = 'rgba(255, 224, 102, 0.26)';
        ctx.beginPath();
        ctx.arc(cx, cy, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx, cy, 10.8, 0, Math.PI * 2);
        ctx.stroke();
        // 迷你焦糖奶盖杯身
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.moveTo(cx - 5.8, cy - 0.5);
        ctx.lineTo(cx + 5.8, cy - 0.5);
        ctx.lineTo(cx + 4.3, cy + 6.6);
        ctx.quadraticCurveTo(cx, cy + 8.0, cx - 4.3, cy + 6.6);
        ctx.closePath();
        ctx.fill();
        // 杯身高光
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(cx - 4.1, cy + 0.5);
        ctx.lineTo(cx - 1.7, cy + 0.5);
        ctx.lineTo(cx - 2.4, cy + 5.6);
        ctx.lineTo(cx - 3.6, cy + 5.2);
        ctx.closePath();
        ctx.fill();
        // 奶油绵密顶盖
        ctx.fillStyle = '#fffdf5';
        ctx.beginPath();
        ctx.arc(cx, cy - 2.2, 6.2, Math.PI, 0);
        ctx.lineTo(cx + 6.2, cy - 0.2);
        ctx.quadraticCurveTo(cx + 3.2, cy + 2.0, cx + 1.2, cy + 0.3);
        ctx.quadraticCurveTo(cx - 0.6, cy + 2.6, cx - 2.8, cy + 0.4);
        ctx.quadraticCurveTo(cx - 4.8, cy + 1.8, cx - 6.2, cy - 0.2);
        ctx.closePath();
        ctx.fill();
        // 顶盖高光与焦糖点缀
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(cx - 2.2, cy - 4.6, 2.2, 1.1, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(cx + 2.8, cy - 3.5, 1.15, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.fillStyle = pickupColor[pk.kind] || '#ffe045';
      ctx.beginPath();
      ctx.arc(pk.x, pk.y, pk.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 12px sans-serif';
      ctx.fillText(pickupLabel[pk.kind] || '+', pk.x, pk.y + 1);
    }

    // 敌方高频弹幕（高亮发光双层芯）
    for (var j = 0; j < this.enemyBullets.length; j++) {
      var eb = this.enemyBullets[j];
      ctx.fillStyle = eb.color;
      if (eb.shape === 'needle' || eb.shape === 'petal') {
        ctx.save();
        ctx.translate(eb.x, eb.y);
        ctx.rotate(eb.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, eb.r * 1.55, eb.r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(0, 0, eb.r * 0.85, eb.r * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(eb.x, eb.y, eb.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(eb.x, eb.y, eb.r * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 粒子
    for (var pt = 0; pt < this.particles.length; pt++) {
      var part = this.particles[pt];
      ctx.globalAlpha = Math.max(0, part.life / part.maxLife);
      ctx.fillStyle = part.color;
      ctx.beginPath();
      ctx.arc(part.x, part.y, part.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 笑声清屏波纹
    if (Sprites) {
      for (var lw = 0; lw < this.laughWaves.length; lw++) {
        var w = this.laughWaves[lw];
        Sprites.drawLaughWave(ctx, w.x, w.y, w.r, w.alpha, w.text);
      }
    }

    // 飘字
    ctx.font = '900 13px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    for (var ft = 0; ft < this.floatTexts.length; ft++) {
      var ftxt = this.floatTexts[ft];
      ctx.globalAlpha = Math.min(1, ftxt.life / ftxt.maxLife);
      ctx.fillStyle = ftxt.color;
      ctx.fillText(ftxt.text, ftxt.x, ftxt.y);
    }
    ctx.globalAlpha = 1;
  };

  global.NaiwaShooterBullets = BulletManager;
})(window);
