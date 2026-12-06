(function (global) {
  'use strict';

  var NM = (global.NaiwaMario = global.NaiwaMario || {});
  var GRAVITY = 1380;

  // ==================== 1. 敌人实体（小黑怪 / 尖刺怪 / 空中飞虫） ====================
  function Enemy(spawn) {
    this.type = spawn.type || 'slime';
    this.w = this.type === 'flyer' ? 30 : 30;
    this.h = this.type === 'flyer' ? 24 : this.type === 'spiky' ? 28 : 26;

    this.x = spawn.x - this.w * 0.5;
    if (this.type === 'flyer') {
      this.y = spawn.y - this.h * 0.5;
    } else {
      // 对齐到所在格底部
      this.y = spawn.y + 18 - this.h;
    }

    this.baseY = this.y;
    this.amp = spawn.amp || 44;
    this.phase = Math.random() * Math.PI * 2;

    this.vx = this.type === 'spiky' ? -66 : this.type === 'flyer' ? -58 : -78;
    this.vy = 0;
    this.facing = -1;
    this.onGround = false;

    // 存活与击飞状态
    this.alive = true;
    this.deadMode = null; // 'squash' | 'launch'
    this.deadTimer = 0;
    this.rot = 0;
    this.vRot = 0;
    this.animTime = Math.random() * 10;
    this.activated = false; // 进入视野后再开始巡逻，避免早早走掉
  }

  Enemy.prototype.isSpikyTop = function () {
    return this.type === 'spiky';
  };

  // 被踩扁
  Enemy.prototype.squash = function () {
    if (!this.alive) return;
    this.alive = false;
    this.deadMode = 'squash';
    this.deadTimer = 0.45;
    this.vx = 0;
    this.vy = 0;
  };

  // 被大肚冲撞 / 千斤坠震飞 / 顶砖掀翻
  Enemy.prototype.launch = function (dirX, upSpeed) {
    if (!this.alive) return;
    this.alive = false;
    this.deadMode = 'launch';
    this.deadTimer = 1.6;
    this.vx = (dirX || 1) * (220 + Math.random() * 90);
    this.vy = -(upSpeed || 420);
    this.vRot = (dirX || 1) * 11;
  };

  Enemy.prototype.shouldRemove = function () {
    return !this.alive && this.deadTimer <= 0;
  };

  Enemy.prototype.update = function (dt, level, camX, viewW, timeSec) {
    this.animTime += dt;

    if (!this.alive) {
      this.deadTimer -= dt;
      if (this.deadMode === 'launch') {
        this.vy += GRAVITY * dt;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.rot += this.vRot * dt;
      }
      return;
    }

    // 接近镜头视野时唤醒
    if (!this.activated) {
      if (this.x < camX + viewW + 180) {
        this.activated = true;
      } else {
        return;
      }
    }

    var ts = level.tileSize;

    // 空中飞虫：水平巡航 + 上下波浪飞行
    if (this.type === 'flyer') {
      this.x += this.vx * dt;
      this.y = this.baseY + Math.sin(timeSec * 3.1 + this.phase) * this.amp;
      this.facing = this.vx >= 0 ? 1 : -1;

      var checkCol = Math.floor((this.vx > 0 ? this.x + this.w : this.x) / ts);
      var midRow = Math.floor((this.y + this.h * 0.5) / ts);
      if (level.isSolid(checkCol, midRow) || this.x < 12 || this.x + this.w > level.width - 12) {
        this.vx = -this.vx;
        this.x += this.vx * dt * 2;
      }
      return;
    }

    // 地面巡逻怪（小黑怪 / 尖刺怪）
    this.vy = Math.min(680, this.vy + GRAVITY * dt);

    // X 轴移动与撞墙掉头
    this.x += this.vx * dt;
    var minRow = Math.floor((this.y + 3) / ts);
    var maxRow = Math.floor((this.y + this.h - 3) / ts);
    var hitWall = false;

    if (this.vx > 0) {
      var rc = Math.floor((this.x + this.w) / ts);
      for (var r = minRow; r <= maxRow; r++) {
        if (level.isSolid(rc, r)) {
          hitWall = true;
          this.x = rc * ts - this.w - 0.01;
          break;
        }
      }
    } else if (this.vx < 0) {
      var lc = Math.floor(this.x / ts);
      for (var r2 = minRow; r2 <= maxRow; r2++) {
        if (level.isSolid(lc, r2)) {
          hitWall = true;
          this.x = (lc + 1) * ts + 0.01;
          break;
        }
      }
    }

    if (hitWall) {
      this.vx = -this.vx;
    }

    // Y 轴落地碰撞
    this.y += this.vy * dt;
    this.onGround = false;
    var minCol = Math.floor((this.x + 3) / ts);
    var maxCol = Math.floor((this.x + this.w - 3) / ts);
    var botRow = Math.floor((this.y + this.h) / ts);

    for (var c = minCol; c <= maxCol; c++) {
      if (level.isSolid(c, botRow)) {
        this.y = botRow * ts - this.h - 0.01;
        this.vy = 0;
        this.onGround = true;
        break;
      }
    }

    // 悬崖防跌落：尖刺怪和部分小黑怪遇到悬崖自动折返，保持战场活跃
    if (this.onGround) {
      var probeX = this.vx > 0 ? this.x + this.w + 4 : this.x - 4;
      var probeCol = Math.floor(probeX / ts);
      var probeRow = Math.floor((this.y + this.h + 6) / ts);
      if (!level.isSolid(probeCol, probeRow)) {
        this.vx = -this.vx;
      }
    }

    this.facing = this.vx >= 0 ? 1 : -1;

    if (this.y > level.height + 120) {
      this.alive = false;
      this.deadTimer = 0;
    }
  };

  Enemy.prototype.draw = function (ctx, camX, timeSec) {
    var cx = this.x + this.w * 0.5 - camX;
    var cy = this.y + this.h * 0.5;

    ctx.save();
    ctx.translate(cx, cy);
    if (this.deadMode === 'launch') {
      ctx.rotate(this.rot);
    } else if (this.deadMode === 'squash') {
      ctx.translate(0, this.h * 0.34);
      ctx.scale(1.32, 0.32);
    }

    if (this.type === 'slime') {
      this._drawSlime(ctx, timeSec);
    } else if (this.type === 'spiky') {
      this._drawSpiky(ctx, timeSec);
    } else {
      this._drawFlyer(ctx, timeSec);
    }

    ctx.restore();
  };

  // 巡逻小黑怪（煤球风圆润小怪）
  Enemy.prototype._drawSlime = function (ctx, timeSec) {
    var waddle = this.alive ? Math.sin(this.animTime * 11) * 2.2 : 0;
    var footL = this.alive ? Math.sin(this.animTime * 11) * 3.5 : 0;
    var footR = -footL;

    // 两只短脚
    ctx.fillStyle = '#47362b';
    ctx.beginPath();
    ctx.ellipse(-6 + footL * 0.5, 10, 5.5, 3.5, 0, 0, Math.PI * 2);
    ctx.ellipse(6 + footR * 0.5, 10, 5.5, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 圆鼓鼓黑炭身躯
    ctx.fillStyle = '#26242b';
    ctx.strokeStyle = '#111015';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -1 + Math.abs(waddle) * 0.4, 15, 12.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 高光弧
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.ellipse(-5, -7, 5, 2.5, -0.4, 0, Math.PI * 2);
    ctx.fill();

    // 凶萌白眼仁 + 怒眉
    var ex = this.facing * 2.5;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-4.5 + ex, -2, 3.8, 0, Math.PI * 2);
    ctx.arc(4.5 + ex, -2, 3.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#141218';
    ctx.beginPath();
    ctx.arc(-4.2 + ex * 1.15, -1.8, 1.8, 0, Math.PI * 2);
    ctx.arc(4.8 + ex * 1.15, -1.8, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ff6b6b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8.5 + ex, -6.5);
    ctx.lineTo(-2 + ex, -4.5);
    ctx.moveTo(8.5 + ex, -6.5);
    ctx.lineTo(2 + ex, -4.5);
    ctx.stroke();

    void timeSec;
  };

  // 尖刺怪（红紫刺壳：头顶不能踩，只能用大肚冲撞或千斤坠震飞）
  Enemy.prototype._drawSpiky = function (ctx, timeSec) {
    var bob = this.alive ? Math.sin(this.animTime * 9) * 1.4 : 0;

    // 脚
    ctx.fillStyle = '#4a1d34';
    ctx.beginPath();
    ctx.ellipse(-6, 11, 5, 3.2, 0, 0, Math.PI * 2);
    ctx.ellipse(6, 11, 5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // 顶部三根危险金属尖刺
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#641220';
    ctx.lineWidth = 1.8;
    var spikes = [-9, 0, 9];
    for (var i = 0; i < spikes.length; i++) {
      var sx = spikes[i];
      ctx.beginPath();
      ctx.moveTo(sx - 4.2, -5 + bob);
      ctx.lineTo(sx, -17 + bob);
      ctx.lineTo(sx + 4.2, -5 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 半圆刺壳体
    ctx.fillStyle = '#d92652';
    ctx.strokeStyle = '#5c0f24';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 8 + bob, 14.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 小眼睛
    var ex = this.facing * 4;
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath();
    ctx.arc(ex - 2, 2 + bob, 3, 0, Math.PI * 2);
    ctx.arc(ex + 5, 2 + bob, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e1b18';
    ctx.beginPath();
    ctx.arc(ex - 1.5, 2 + bob, 1.4, 0, Math.PI * 2);
    ctx.arc(ex + 5.5, 2 + bob, 1.4, 0, Math.PI * 2);
    ctx.fill();

    void timeSec;
  };

  // 空中飞虫（振翅蓝紫小嗡嗡）
  Enemy.prototype._drawFlyer = function (ctx, timeSec) {
    var wingFlap = Math.sin(timeSec * 36 + this.phase) * 0.65;
    ctx.save();
    ctx.scale(this.facing, 1);

    // 一对半透明薄翅
    ctx.fillStyle = 'rgba(224, 242, 254, 0.82)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;

    ctx.save();
    ctx.translate(-3, -6);
    ctx.rotate(-0.5 + wingFlap);
    ctx.beginPath();
    ctx.ellipse(-4, -5, 9, 4.5, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(4, -6);
    ctx.rotate(0.4 - wingFlap);
    ctx.beginPath();
    ctx.ellipse(4, -5, 8.5, 4, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 圆润虫身 + 亮黄条纹
    ctx.fillStyle = '#5b21b6';
    ctx.strokeStyle = '#2e1065';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 1, 13, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffd53d';
    ctx.fillRect(-5, -6, 3.5, 14);
    ctx.fillRect(1, -6, 3.5, 14);

    // 大眼
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(7, -1, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(8.2, -1, 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  // ==================== 2. 道具实体（能量奶瓶 / 气泡水） ====================
  function Powerup(kind, x, y) {
    this.kind = kind || 'milk'; // 'milk' | 'bubble'
    this.w = 26;
    this.h = 30;
    this.x = x - this.w * 0.5;
    this.y = y - this.h;
    this.targetRiseY = this.y - 34;
    this.emerging = true;
    this.vx = 92;
    this.vy = 0;
    this.collected = false;
    this.age = 0;
  }

  Powerup.prototype.update = function (dt, level) {
    if (this.collected) return;
    this.age += dt;

    // 刚从问号箱顶出时的缓慢升起动画
    if (this.emerging) {
      this.y -= 90 * dt;
      if (this.y <= this.targetRiseY) {
        this.y = this.targetRiseY;
        this.emerging = false;
        this.vy = -120;
      }
      return;
    }

    var ts = level.tileSize;
    this.vy = Math.min(620, this.vy + GRAVITY * 0.85 * dt);

    // X 轴滑动遇墙反弹
    this.x += this.vx * dt;
    var minRow = Math.floor((this.y + 3) / ts);
    var maxRow = Math.floor((this.y + this.h - 3) / ts);
    if (this.vx > 0) {
      var rc = Math.floor((this.x + this.w) / ts);
      for (var r = minRow; r <= maxRow; r++) {
        if (level.isSolid(rc, r)) {
          this.x = rc * ts - this.w - 0.01;
          this.vx = -this.vx;
          break;
        }
      }
    } else if (this.vx < 0) {
      var lc = Math.floor(this.x / ts);
      for (var r2 = minRow; r2 <= maxRow; r2++) {
        if (level.isSolid(lc, r2)) {
          this.x = (lc + 1) * ts + 0.01;
          this.vx = -this.vx;
          break;
        }
      }
    }

    // Y 轴落地（气泡水自带轻盈小弹跳，奶瓶贴地稳滑）
    this.y += this.vy * dt;
    var minCol = Math.floor((this.x + 3) / ts);
    var maxCol = Math.floor((this.x + this.w - 3) / ts);
    var botRow = Math.floor((this.y + this.h) / ts);
    for (var c = minCol; c <= maxCol; c++) {
      if (level.isSolid(c, botRow)) {
        this.y = botRow * ts - this.h - 0.01;
        this.vy = this.kind === 'bubble' ? -250 : 0;
        break;
      }
    }

    if (this.y > level.height + 100) {
      this.collected = true;
    }
  };

  Powerup.prototype.draw = function (ctx, camX, timeSec) {
    if (this.collected) return;
    var cx = this.x + this.w * 0.5 - camX;
    var cy = this.y + this.h * 0.5 + Math.sin(timeSec * 6) * 2;

    ctx.save();
    ctx.translate(cx, cy);

    // 道具柔和光晕
    ctx.fillStyle = this.kind === 'milk' ? 'rgba(255, 245, 190, 0.35)' : 'rgba(125, 211, 252, 0.38)';
    ctx.beginPath();
    ctx.arc(0, 0, 18 + Math.sin(timeSec * 7) * 2, 0, Math.PI * 2);
    ctx.fill();

    if (this.kind === 'milk') {
      // 🍼 能量奶瓶（护盾）
      ctx.fillStyle = '#fffdf5';
      ctx.strokeStyle = '#6b5b35';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-9, -6, 18, 19, 5);
      ctx.fill();
      ctx.stroke();

      // 刻度线与薄荷绿瓶环
      ctx.fillStyle = '#88c999';
      ctx.fillRect(-9, -9, 18, 5);
      ctx.strokeRect(-9, -9, 18, 5);

      // 奶嘴
      ctx.fillStyle = '#ffd53d';
      ctx.beginPath();
      ctx.arc(0, -11, 4.5, Math.PI, 0);
      ctx.lineTo(4.5, -9);
      ctx.lineTo(-4.5, -9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 瓶身小爱心/能量标
      ctx.fillStyle = '#ff6b6b';
      ctx.beginPath();
      ctx.arc(0, 4, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 🫧 气泡水（空中二段跳）
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#0c4a6e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-8.5, -7, 17, 20, 6);
      ctx.fill();
      ctx.stroke();

      // 瓶盖
      ctx.fillStyle = '#ffd53d';
      ctx.fillRect(-5, -12, 10, 5);
      ctx.strokeRect(-5, -12, 10, 5);

      // 瓶内跳跃气泡
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-2.5, 4, 2.8, 0, Math.PI * 2);
      ctx.arc(3, -1, 2.2, 0, Math.PI * 2);
      ctx.arc(1, 8, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  // ==================== 3. 粒子、砖块碎片、冲击波与浮字系统 ====================
  function EffectsSystem() {
    this.particles = [];
    this.shards = [];
    this.shockwaves = [];
    this.popCoins = [];
    this.texts = [];
    this.shakeMag = 0;
  }

  EffectsSystem.prototype.reset = function () {
    this.particles = [];
    this.shards = [];
    this.shockwaves = [];
    this.popCoins = [];
    this.texts = [];
    this.shakeMag = 0;
  };

  EffectsSystem.prototype.addShake = function (amount) {
    this.shakeMag = Math.min(18, Math.max(this.shakeMag, amount));
  };

  EffectsSystem.prototype.getShakeOffset = function () {
    if (this.shakeMag <= 0.2) return { x: 0, y: 0 };
    var a = Math.random() * Math.PI * 2;
    return { x: Math.cos(a) * this.shakeMag, y: Math.sin(a) * this.shakeMag };
  };

  EffectsSystem.prototype.spawnDust = function (x, y, count) {
    var n = count || 6;
    for (var i = 0; i < n; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y - 2,
        vx: (Math.random() - 0.5) * 110,
        vy: -20 - Math.random() * 60,
        r: 3 + Math.random() * 4,
        color: '#f5dfb0',
        life: 0.25 + Math.random() * 0.2,
        maxLife: 0.45,
        gravity: 60
      });
    }
  };

  EffectsSystem.prototype.spawnBubbles = function (x, y, count) {
    var n = count || 10;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var spd = 45 + Math.random() * 120;
      this.particles.push({
        kind: 'bubble',
        x: x + (Math.random() - 0.5) * 14,
        y: y - 4,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 30,
        r: 3.5 + Math.random() * 4.5,
        color: '#7dd3fc',
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        gravity: -80
      });
    }
  };

  EffectsSystem.prototype.spawnDashBurst = function (x, y, dir) {
    for (var i = 0; i < 12; i++) {
      this.particles.push({
        x: x - dir * 8,
        y: y + (Math.random() - 0.5) * 24,
        vx: -dir * (100 + Math.random() * 190),
        vy: (Math.random() - 0.5) * 80,
        r: 3 + Math.random() * 3.5,
        color: i % 2 === 0 ? '#ffd53d' : '#ffffff',
        life: 0.2 + Math.random() * 0.16,
        maxLife: 0.36,
        gravity: 0
      });
    }
    this.addShake(4);
  };

  // 砖块碎裂 4~6 块带旋转抛飞碎片
  EffectsSystem.prototype.spawnBrickShards = function (cx, cy, color) {
    var baseColor = color || '#c96a32';
    var dirs = [
      { vx: -155, vy: -390 },
      { vx: 155, vy: -390 },
      { vx: -115, vy: -260 },
      { vx: 115, vy: -260 },
      { vx: 0, vy: -440 }
    ];
    for (var i = 0; i < dirs.length; i++) {
      this.shards.push({
        x: cx + (Math.random() - 0.5) * 12,
        y: cy + (Math.random() - 0.5) * 12,
        vx: dirs[i].vx + (Math.random() - 0.5) * 50,
        vy: dirs[i].vy + (Math.random() - 0.5) * 50,
        size: 8 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 18,
        color: baseColor,
        life: 1.1
      });
    }
    this.addShake(5.5);
  };

  // 千斤坠震地双层冲击波 + 碎石飞溅
  EffectsSystem.prototype.spawnSlamShockwave = function (x, y) {
    this.shockwaves.push({
      x: x,
      y: y - 4,
      rx: 14,
      ry: 6,
      maxRx: 148,
      maxRy: 32,
      color: '#ffd53d',
      life: 0.36,
      maxLife: 0.36,
      lineWidth: 6
    });
    this.shockwaves.push({
      x: x,
      y: y - 4,
      rx: 8,
      ry: 4,
      maxRx: 110,
      maxRy: 22,
      color: '#ffffff',
      life: 0.24,
      maxLife: 0.24,
      lineWidth: 3.5
    });

    for (var i = 0; i < 18; i++) {
      var side = i % 2 === 0 ? 1 : -1;
      this.particles.push({
        x: x + side * (6 + Math.random() * 14),
        y: y - 4,
        vx: side * (110 + Math.random() * 240),
        vy: -120 - Math.random() * 220,
        r: 3 + Math.random() * 4,
        color: i % 3 === 0 ? '#ffd53d' : '#f5dfb0',
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        gravity: 780
      });
    }
    this.addShake(11);
  };

  // 踩弹簧 / 踩怪魔性弹跳波纹
  EffectsSystem.prototype.spawnBounceRing = function (x, y, color) {
    this.shockwaves.push({
      x: x,
      y: y,
      rx: 10,
      ry: 5,
      maxRx: 52,
      maxRy: 16,
      color: color || '#88c999',
      life: 0.28,
      maxLife: 0.28,
      lineWidth: 3.5
    });
  };

  // 顶问号箱弹出的金币特效
  EffectsSystem.prototype.spawnPopCoin = function (x, y) {
    this.popCoins.push({
      x: x,
      y: y,
      vy: -380,
      life: 0.48,
      maxLife: 0.48
    });
  };

  // 浮动提示文字（得分 / DUANG! / 道具名）
  EffectsSystem.prototype.spawnText = function (x, y, text, color) {
    this.texts.push({
      x: x,
      y: y,
      vy: -56,
      text: text,
      color: color || '#ffd53d',
      life: 0.9,
      maxLife: 0.9
    });
  };

  EffectsSystem.prototype.update = function (dt) {
    if (this.shakeMag > 0) {
      this.shakeMag *= Math.pow(0.025, dt);
      if (this.shakeMag < 0.2) this.shakeMag = 0;
    }

    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += (p.gravity || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (var j = this.shards.length - 1; j >= 0; j--) {
      var s = this.shards[j];
      s.life -= dt;
      if (s.life <= 0) {
        this.shards.splice(j, 1);
        continue;
      }
      s.vy += GRAVITY * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.vRot * dt;
    }

    for (var k = this.shockwaves.length - 1; k >= 0; k--) {
      var sw = this.shockwaves[k];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.shockwaves.splice(k, 1);
        continue;
      }
      var prog = 1 - sw.life / sw.maxLife;
      var ease = 1 - Math.pow(1 - prog, 2);
      sw.rx = 10 + (sw.maxRx - 10) * ease;
      sw.ry = 5 + (sw.maxRy - 5) * ease;
    }

    for (var c = this.popCoins.length - 1; c >= 0; c--) {
      var pc = this.popCoins[c];
      pc.life -= dt;
      if (pc.life <= 0) {
        this.popCoins.splice(c, 1);
        continue;
      }
      pc.vy += 1200 * dt;
      pc.y += pc.vy * dt;
    }

    for (var t = this.texts.length - 1; t >= 0; t--) {
      var ft = this.texts[t];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) {
        this.texts.splice(t, 1);
      }
    }
  };

  EffectsSystem.prototype.draw = function (ctx, camX) {
    // 1. 冲击波
    for (var k = 0; k < this.shockwaves.length; k++) {
      var sw = this.shockwaves[k];
      var a = Math.max(0, sw.life / sw.maxLife);
      ctx.save();
      ctx.globalAlpha = a * 0.88;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = sw.lineWidth * a + 1;
      ctx.beginPath();
      ctx.ellipse(sw.x - camX, sw.y, sw.rx, sw.ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. 粒子与水泡
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      var pa = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = pa;
      if (p.kind === 'bubble') {
        ctx.fillStyle = 'rgba(125, 211, 252, 0.45)';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x - camX, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x - camX, p.y, p.r * (0.4 + 0.6 * pa), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. 砖块旋转碎片
    for (var j = 0; j < this.shards.length; j++) {
      var s = this.shards[j];
      ctx.save();
      ctx.translate(s.x - camX, s.y);
      ctx.rotate(s.rot);
      ctx.fillStyle = s.color;
      ctx.strokeStyle = '#5c2d14';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-s.size * 0.5, -s.size * 0.5, s.size, s.size);
      ctx.strokeRect(-s.size * 0.5, -s.size * 0.5, s.size, s.size);
      ctx.restore();
    }

    // 4. 问号箱弹出金币
    for (var c = 0; c < this.popCoins.length; c++) {
      var pc = this.popCoins[c];
      ctx.save();
      ctx.globalAlpha = Math.min(1, (pc.life / pc.maxLife) * 1.5);
      ctx.fillStyle = '#ffd53d';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(pc.x - camX, pc.y, 8, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 5. 浮动得分与特效文字
    for (var t = 0; t < this.texts.length; t++) {
      var ft = this.texts[t];
      var fa = Math.min(1, (ft.life / ft.maxLife) * 1.5);
      ctx.save();
      ctx.globalAlpha = fa;
      ctx.font = '900 15px "Segoe UI", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#2b1f0e';
      ctx.strokeText(ft.text, ft.x - camX, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x - camX, ft.y);
      ctx.restore();
    }
  };

  NM.Entities = {
    Enemy: Enemy,
    Powerup: Powerup,
    EffectsSystem: EffectsSystem,
    createEnemy: function (spawn) {
      return new Enemy(spawn);
    },
    createPowerup: function (kind, x, y) {
      return new Powerup(kind, x, y);
    }
  };
})(window);
