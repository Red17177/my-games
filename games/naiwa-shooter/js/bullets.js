(function (global) {
  'use strict';

  var Cfg = global.NaiwaShooterConfig;

  var MAX_PLAYER_BULLETS = 220;
  var MAX_ENEMY_BULLETS = 320;
  var MAX_PARTICLES = 160;

  function BulletPool() {
    this.pBullets = [];
    this.eBullets = [];
    this.particles = [];
    this.laughWaves = [];
    this.initPools();
  }

  BulletPool.prototype.initPools = function () {
    var i;
    for (i = 0; i < MAX_PLAYER_BULLETS; i++) {
      this.pBullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, dmg: 10, r: 5, kind: 'bubble', color: '#7dd3fc', pierce: 0, homing: false, life: 0 });
    }
    for (i = 0; i < MAX_ENEMY_BULLETS; i++) {
      this.eBullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, r: 5, color: '#fb7185', core: '#fff1f2', splitTimer: 0, life: 0 });
    }
    for (i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, r: 3, color: '#ffe045', life: 0, maxLife: 0.4 });
    }
  };

  BulletPool.prototype.clearAll = function () {
    var i;
    for (i = 0; i < this.pBullets.length; i++) this.pBullets[i].active = false;
    for (i = 0; i < this.eBullets.length; i++) this.eBullets[i].active = false;
    for (i = 0; i < this.particles.length; i++) this.particles[i].active = false;
    this.laughWaves.length = 0;
  };

  BulletPool.prototype.clearEnemyBullets = function () {
    for (var i = 0; i < this.eBullets.length; i++) {
      if (this.eBullets[i].active) {
        this.spawnParticle(this.eBullets[i].x, this.eBullets[i].y, '#ffe045', 1);
        this.eBullets[i].active = false;
      }
    }
  };

  BulletPool.prototype.spawnPlayerBullet = function (opts) {
    for (var i = 0; i < this.pBullets.length; i++) {
      var b = this.pBullets[i];
      if (!b.active) {
        b.active = true;
        b.x = opts.x;
        b.y = opts.y;
        b.vx = opts.vx || 0;
        b.vy = opts.vy || -680;
        b.dmg = opts.dmg || 14;
        b.r = opts.r || 6;
        b.kind = opts.kind || 'bubble';
        b.color = opts.color || '#7dd3fc';
        b.pierce = opts.pierce || 0;
        b.homing = !!opts.homing;
        b.life = 2.6;
        return b;
      }
    }
    return null;
  };

  BulletPool.prototype.spawnEnemyBullet = function (opts) {
    for (var i = 0; i < this.eBullets.length; i++) {
      var b = this.eBullets[i];
      if (!b.active) {
        b.active = true;
        b.x = opts.x;
        b.y = opts.y;
        b.vx = opts.vx || 0;
        b.vy = opts.vy || 220;
        b.r = opts.r || 6;
        b.color = opts.color || '#f43f5e';
        b.core = opts.core || '#fff1f2';
        b.splitTimer = opts.splitTimer || 0;
        b.life = 7.0;
        return b;
      }
    }
    return null;
  };

  BulletPool.prototype.spawnParticle = function (x, y, color, count) {
    var n = count || 6;
    for (var k = 0; k < n; k++) {
      for (var i = 0; i < this.particles.length; i++) {
        var p = this.particles[i];
        if (!p.active) {
          var a = Math.random() * Math.PI * 2;
          var sp = 45 + Math.random() * 140;
          p.active = true;
          p.x = x;
          p.y = y;
          p.vx = Math.cos(a) * sp;
          p.vy = Math.sin(a) * sp;
          p.r = 2 + Math.random() * 3;
          p.color = color || '#ffe045';
          p.maxLife = 0.25 + Math.random() * 0.25;
          p.life = p.maxLife;
          break;
        }
      }
    }
  };

  BulletPool.prototype.addLaughWave = function (x, y, maxR, text) {
    this.laughWaves.push({ x: x, y: y, r: 24, maxR: maxR || 560, alpha: 1, text: text || '哈哈哈!!' });
  };

  BulletPool.prototype.update = function (dt, enemies, boss) {
    var W = Cfg.LOGICAL_W;
    var H = Cfg.LOGICAL_H;

    for (var i = 0; i < this.pBullets.length; i++) {
      var b = this.pBullets[i];
      if (!b.active) continue;
      b.life -= dt;
      if (b.homing) {
        var target = null;
        var bestD2 = Infinity;
        for (var ei = 0; ei < enemies.length; ei++) {
          var en = enemies[ei];
          if (!en.alive) continue;
          var d2 = (en.x - b.x) * (en.x - b.x) + (en.y - b.y) * (en.y - b.y);
          if (d2 < bestD2) { bestD2 = d2; target = en; }
        }
        if (!target && boss && boss.alive) target = boss;
        if (target) {
          var ang = Math.atan2(target.y - b.y, target.x - b.x);
          var sp = Math.hypot(b.vx, b.vy) || 520;
          b.vx += (Math.cos(ang) * sp - b.vx) * Math.min(1, dt * 8);
          b.vy += (Math.sin(ang) * sp - b.vy) * Math.min(1, dt * 8);
        }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.life <= 0 || b.x < -30 || b.x > W + 30 || b.y < -40 || b.y > H + 40) {
        b.active = false;
      }
    }

    for (var j = 0; j < this.eBullets.length; j++) {
      var eb = this.eBullets[j];
      if (!eb.active) continue;
      eb.life -= dt;
      if (eb.splitTimer > 0) {
        eb.splitTimer -= dt;
        if (eb.splitTimer <= 0) {
          eb.active = false;
          for (var a = 0; a < 6; a++) {
            var rad = (a / 6) * Math.PI * 2;
            this.spawnEnemyBullet({
              x: eb.x, y: eb.y,
              vx: Math.cos(rad) * 165, vy: Math.sin(rad) * 165,
              r: 5, color: '#fbbf24', core: '#fef9c3'
            });
          }
          continue;
        }
      }
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      if (eb.life <= 0 || eb.x < -30 || eb.x > W + 30 || eb.y < -30 || eb.y > H + 30) {
        eb.active = false;
      }
    }

    for (var k = 0; k < this.particles.length; k++) {
      var p = this.particles[k];
      if (!p.active) continue;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) p.active = false;
    }

    for (var w = this.laughWaves.length - 1; w >= 0; w--) {
      var lw = this.laughWaves[w];
      lw.r += dt * 780;
      lw.alpha = Math.max(0, 1 - lw.r / lw.maxR);
      if (lw.r >= lw.maxR) this.laughWaves.splice(w, 1);
    }
  };

  BulletPool.prototype.draw = function (ctx) {
    var i;
    for (i = 0; i < this.pBullets.length; i++) {
      var b = this.pBullets[i];
      if (!b.active) continue;
      ctx.fillStyle = b.color;
      if (b.kind === 'laser') {
        ctx.fillRect(b.x - b.r * 0.5, b.y - 16, b.r, 32);
      } else {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (i = 0; i < this.eBullets.length; i++) {
      var eb = this.eBullets[i];
      if (!eb.active) continue;
      ctx.fillStyle = eb.color;
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, eb.r + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = eb.core;
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, eb.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    for (i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (global.NaiwaSprites) {
      for (var w = 0; w < this.laughWaves.length; w++) {
        var lw = this.laughWaves[w];
        global.NaiwaSprites.drawLaughWave(ctx, lw.x, lw.y, lw.r, lw.alpha, lw.text);
      }
    }
  };

  global.NaiwaShooterBullets = BulletPool;
})(window);
