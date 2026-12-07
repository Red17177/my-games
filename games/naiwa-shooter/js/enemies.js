(function (global) {
  'use strict';

  var Cfg = global.NaiwaShooterConfig;

  function EnemyWaveSystem(stageIndex, diffCfg) {
    this.stageIndex = stageIndex;
    this.stage = Cfg.STAGES[stageIndex] || Cfg.STAGES[0];
    this.diff = diffCfg || Cfg.DIFFICULTIES.arcade;
    this.enemies = [];
    this.boss = null;
    this.elapsed = 0;
    this.spawnTimer = 0.6;
    this.waveCount = 0;
    this.bossSpawned = false;
    this.warningActive = false;
    this.warningTimer = 0;
    this.stageCleared = false;
    this.nextId = 1;
  }

  EnemyWaveSystem.prototype.spawnMob = function (spriteId, x, y, pattern, opts) {
    opts = opts || {};
    var hpScale = (1 + this.stageIndex * 0.35) * (opts.elite ? 3.2 : 1);
    this.enemies.push({
      uid: this.nextId++,
      spriteId: spriteId,
      isBoss: false,
      elite: !!opts.elite,
      x: x,
      y: y,
      baseX: x,
      vx: opts.vx || 0,
      vy: opts.vy || (88 + this.stageIndex * 10),
      size: opts.elite ? 58 : 42,
      radius: opts.elite ? 27 : 19,
      hp: Math.round((opts.hp || 34) * hpScale),
      maxHp: Math.round((opts.hp || 34) * hpScale),
      pattern: pattern || 'diver', // diver | sniper | carrier
      fireCd: 0.7 + Math.random() * 0.8,
      age: 0,
      hitFlash: 0,
      dead: false,
      dropKind: opts.dropKind || null
    });
  };

  EnemyWaveSystem.prototype.spawnFormation = function () {
    this.waveCount += 1;
    var mobs = this.stage.mobs;
    var m0 = mobs[this.waveCount % mobs.length];
    var m1 = mobs[(this.waveCount + 1) % mobs.length];
    var form = this.waveCount % 4;

    if (form === 0) {
      // V字俯冲编队
      var cx = 100 + Math.random() * (Cfg.LOGICAL_W - 200);
      for (var i = -2; i <= 2; i++) {
        this.spawnMob(m0, Math.max(36, Math.min(Cfg.LOGICAL_W - 36, cx + i * 44)), -36 - Math.abs(i) * 28, 'diver', { vy: 105 });
      }
    } else if (form === 1) {
      // 自机狙击手双列
      this.spawnMob(m1, 95, -35, 'sniper', { vy: 76 });
      this.spawnMob(m1, Cfg.LOGICAL_W - 95, -35, 'sniper', { vy: 76 });
    } else if (form === 2) {
      // S型蛇行弹幕群
      var side = (this.waveCount % 2 === 0) ? 110 : Cfg.LOGICAL_W - 110;
      for (var s = 0; s < 4; s++) {
        this.spawnMob(m0, side, -30 - s * 46, 'sine', { vy: 95 });
      }
    } else {
      // 精英补给运输机
      var drops = ['power', 'overdrive', 'wingman', 'shield', 'bomb'];
      var drop = drops[Math.floor(this.waveCount / 4) % drops.length];
      this.spawnMob(m1, 90 + Math.random() * (Cfg.LOGICAL_W - 180), -44, 'carrier', {
        elite: true,
        hp: 75,
        vy: 64,
        dropKind: drop
      });
    }
  };

  EnemyWaveSystem.prototype.spawnBoss = function () {
    this.bossSpawned = true;
    var hp = Math.round(this.stage.bossHp * this.diff.bossHpMul);
    var totalPhases = this.stage.bossPhases || 2;
    this.boss = {
      uid: this.nextId++,
      spriteId: this.stage.bossId,
      partnerId: this.stage.bossPartnerId || null,
      phase2SpriteId: this.stage.bossPhase2Id || null,
      name: this.stage.bossName,
      isBoss: true,
      x: Cfg.LOGICAL_W * 0.5,
      y: -90,
      targetY: 132,
      vx: 0,
      vy: 0,
      size: 112,
      radius: 48,
      hp: hp,
      maxHp: hp,
      phase: 1,
      totalPhases: totalPhases,
      age: 0,
      fireCd: 0.9,
      laserCd: 3.6,
      spiralAng: 0,
      hitFlash: 0,
      dead: false
    };
    this.enemies.push(this.boss);
  };

  EnemyWaveSystem.prototype.fireAimed = function (bullets, sx, sy, px, py, count, spread, spd, color, shape) {
    var base = Math.atan2(py - sy, px - sx);
    var v = spd * this.diff.bulletSpeedMul;
    for (var i = 0; i < count; i++) {
      var off = count === 1 ? 0 : ((i / (count - 1)) - 0.5) * spread;
      var a = base + off;
      bullets.spawnEnemy({
        x: sx, y: sy,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        r: shape === 'needle' ? 5.5 : 6,
        shape: shape || 'orb',
        color: color || '#ff5e8e'
      });
    }
  };

  EnemyWaveSystem.prototype.fireRing = function (bullets, sx, sy, count, startAng, spd, color, shape) {
    var n = Math.max(4, Math.round(count * this.diff.densityMul));
    var v = spd * this.diff.bulletSpeedMul;
    for (var i = 0; i < n; i++) {
      var a = startAng + (i / n) * Math.PI * 2;
      bullets.spawnEnemy({
        x: sx, y: sy,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        r: shape === 'petal' ? 6 : 5.5,
        shape: shape || 'petal',
        color: color || '#f472b6'
      });
    }
  };

  EnemyWaveSystem.prototype.updateBoss = function (b, dt, bullets, player, callbacks) {
    if (b.y < b.targetY) {
      b.y = Math.min(b.targetY, b.y + 135 * dt);
      return;
    }

    b.age += dt;
    b.x = Cfg.LOGICAL_W * 0.5 + Math.sin(b.age * (0.95 + b.phase * 0.22)) * 135;

    // 阶段转换（半血或三分之一血触发弹幕消弹狂暴切换）
    var hpRatio = b.hp / b.maxHp;
    var nextPhase = b.phase;
    if (b.totalPhases === 3) {
      if (hpRatio <= 0.34) nextPhase = 3;
      else if (hpRatio <= 0.68) nextPhase = 2;
    } else if (hpRatio <= 0.52) {
      nextPhase = 2;
    }

    if (nextPhase > b.phase) {
      b.phase = nextPhase;
      if (b.phase2SpriteId && b.phase >= 2) b.spriteId = b.phase2SpriteId;
      bullets.clearEnemyBulletsToCoins(20);
      bullets.addFloatText(b.x, b.y - 60, '🔥 BOSS 进入第 ' + b.phase + ' 阶段！', '#fde047');
      if (callbacks && callbacks.onBossPhase) callbacks.onBossPhase(b);
    }

    b.fireCd -= dt;
    b.laserCd -= dt;
    b.spiralAng += dt * (2.6 + b.phase * 1.1);

    if (b.fireCd <= 0) {
      var spd = 165 + this.stageIndex * 18 + b.phase * 18;
      if (b.phase === 1) {
        this.fireAimed(bullets, b.x, b.y + 24, player.x, player.y, 5, 0.72, spd, '#ff6b8b', 'orb');
        this.fireRing(bullets, b.x, b.y + 10, 10, b.spiralAng, spd * 0.85, '#fbbf24', 'petal');
        b.fireCd = Math.max(0.45, 0.92 / this.diff.densityMul);
      } else if (b.phase === 2) {
        this.fireRing(bullets, b.x, b.y + 12, 14, b.spiralAng, spd * 0.92, '#f472b6', 'petal');
        this.fireAimed(bullets, b.x - 36, b.y + 18, player.x, player.y, 3, 0.36, spd * 1.1, '#38bdf8', 'needle');
        this.fireAimed(bullets, b.x + 36, b.y + 18, player.x, player.y, 3, 0.36, spd * 1.1, '#38bdf8', 'needle');
        b.fireCd = Math.max(0.38, 0.72 / this.diff.densityMul);
      } else {
        // 第3阶段西格玛高密度旋涡 + 自机交叉扇
        this.fireRing(bullets, b.x, b.y + 12, 18, b.spiralAng, spd * 0.95, '#ffe045', 'petal');
        this.fireRing(bullets, b.x, b.y + 12, 12, -b.spiralAng * 1.3, spd * 0.8, '#e879f9', 'orb');
        b.fireCd = Math.max(0.32, 0.56 / this.diff.densityMul);
      }
    }

    if (b.laserCd <= 0 && (this.stageIndex >= 1 || b.phase >= 2)) {
      bullets.spawnEnemyLaser(player.x, 34, 0.95, 0.68, this.stage.accent || '#ffe045');
      if (b.phase >= 3) {
        bullets.spawnEnemyLaser(Math.max(40, player.x - 120), 28, 0.95, 0.65, '#f472b6');
        bullets.spawnEnemyLaser(Math.min(Cfg.LOGICAL_W - 40, player.x + 120), 28, 0.95, 0.65, '#f472b6');
      }
      b.laserCd = b.phase >= 2 ? 3.4 : 4.6;
    }
  };

  EnemyWaveSystem.prototype.update = function (dt, bullets, player, callbacks) {
    this.elapsed += dt;

    if (!this.bossSpawned) {
      if (this.elapsed >= this.stage.waveDuration - 2.6 && !this.warningActive) {
        this.warningActive = true;
        this.warningTimer = 2.6;
        if (callbacks && callbacks.onWarning) callbacks.onWarning(this.stage.bossName);
      }
      if (this.warningActive) {
        this.warningTimer -= dt;
        if (this.warningTimer <= 0) {
          this.warningActive = false;
          this.spawnBoss();
        }
      } else {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          this.spawnFormation();
          this.spawnTimer = Math.max(0.95, (1.9 - this.stageIndex * 0.14) / this.diff.densityMul);
        }
      }
    }

    for (var i = this.enemies.length - 1; i >= 0; i--) {
      var e = this.enemies[i];
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.isBoss) {
        this.updateBoss(e, dt, bullets, player, callbacks);
      } else {
        e.age += dt;
        e.y += e.vy * dt;
        if (e.pattern === 'sine') {
          e.x = e.baseX + Math.sin(e.age * 3.8) * 65;
        } else {
          e.x += e.vx * dt;
        }
        e.fireCd -= dt;
        if (e.fireCd <= 0 && e.y > 24 && e.y < Cfg.LOGICAL_H * 0.65) {
          if (e.pattern === 'sniper') {
            this.fireAimed(bullets, e.x, e.y + 12, player.x, player.y, 3, 0.28, 225, '#fb7185', 'needle');
            e.fireCd = 1.65 / this.diff.densityMul;
          } else if (e.pattern === 'carrier') {
            this.fireRing(bullets, e.x, e.y, 8, e.age, 155, '#fde047', 'orb');
            e.fireCd = 1.45 / this.diff.densityMul;
          } else {
            this.fireAimed(bullets, e.x, e.y + 10, player.x, player.y, 1, 0, 195, '#ff7aa2', 'orb');
            e.fireCd = 1.9 / this.diff.densityMul;
          }
        }
        if (e.y > Cfg.LOGICAL_H + 55) {
          this.enemies.splice(i, 1);
          continue;
        }
      }

      // 玩家子弹命中判定
      for (var b = bullets.playerBullets.length - 1; b >= 0; b--) {
        var pb = bullets.playerBullets[b];
        if (pb.hitIds && pb.hitIds[e.uid]) continue;
        if (Math.hypot(pb.x - e.x, pb.y - e.y) <= e.radius + pb.r) {
          e.hp -= pb.dmg;
          e.hitFlash = 0.08;
          bullets.spawnParticles(pb.x, pb.y, pb.color, 2, 95);
          if (pb.pierce > 0) {
            pb.pierce -= 1;
            if (!pb.hitIds) pb.hitIds = Object.create(null);
            pb.hitIds[e.uid] = true;
          } else {
            bullets.playerBullets.splice(b, 1);
          }

          if (e.hp <= 0) {
            e.hp = 0;
            e.dead = true;
            bullets.spawnParticles(e.x, e.y, '#ffe045', e.isBoss ? 34 : 10, e.isBoss ? 320 : 190);
            if (e.dropKind) {
              bullets.spawnPickup(e.x, e.y, e.dropKind);
            } else if (!e.isBoss) {
              bullets.spawnPickup(e.x, e.y, Math.random() < 0.16 ? 'power' : 'coin');
            }
            if (e.isBoss) {
              bullets.clearEnemyBulletsToCoins(40);
              this.stageCleared = true;
              this.boss = null;
            }
            if (callbacks && callbacks.onKill) callbacks.onKill(e);
            this.enemies.splice(i, 1);
            break;
          }
        }
      }

      // 与玩家自机 5.5px 核心碰撞检测
      if (!e.dead && player && player.hp > 0 && Math.hypot(player.x - e.x, player.y - e.y) <= e.radius * 0.72 + Cfg.PLAYER_CORE_RADIUS) {
        if (callbacks && callbacks.onPlayerHit) callbacks.onPlayerHit(1);
      }
    }
  };

  EnemyWaveSystem.prototype.draw = function (ctx, timeSec) {
    var Sprites = global.NaiwaSprites;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (Sprites) {
        Sprites.drawUnit(ctx, e.spriteId, e.x, e.y, e.size, {
          shadow: false,
          walkBob: Math.sin(timeSec * 5 + e.uid) * (e.isBoss ? 5 : 2.5),
          flashWhite: e.hitFlash > 0
        });
        if (e.partnerId) {
          Sprites.drawUnit(ctx, e.partnerId, e.x + 56, e.y - 12, e.size * 0.68, {
            shadow: false,
            walkBob: Math.cos(timeSec * 5) * 4,
            flashWhite: e.hitFlash > 0
          });
        }
      } else {
        ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#f43f5e';
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!e.isBoss && e.hp < e.maxHp) {
        var bw = Math.max(30, e.size * 0.75);
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(e.x - bw * 0.5, e.y - e.radius - 10, bw, 4);
        ctx.fillStyle = e.elite ? '#facc15' : '#fb7185';
        ctx.fillRect(e.x - bw * 0.5, e.y - e.radius - 10, bw * Math.max(0, e.hp / e.maxHp), 4);
      }
    }
  };

  global.NaiwaShooterEnemies = EnemyWaveSystem;
})(window);
