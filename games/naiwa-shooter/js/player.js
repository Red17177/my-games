(function (global) {
  'use strict';

  var Cfg = global.NaiwaShooterConfig;
  var Sprites = global.NaiwaSprites;

  function Player(hangar) {
    this.x = Cfg.LOGICAL_W * 0.5;
    this.y = Cfg.LOGICAL_H - 120;
    this.hitboxR = 6;
    this.pickupR = 32;
    this.weapon = 'bubble_spread';
    this.powerLevel = 1;
    this.overdriveTimer = 0;
    this.bombs = 2;
    this.shield = false;
    this.invulnTimer = 1.5;
    this.fireTimer = 0;
    this.wingTimer = 0;
    this.applyHangar(hangar);
  }

  Player.prototype.applyHangar = function (hangar) {
    var h = hangar || {};
    this.atkMul = 1 + (h.atk || 0) * 0.15;
    this.maxHp = 5 + (h.hp || 0);
    this.hp = this.maxHp;
    this.overdriveDuration = 8.0 + (h.overdrive || 0) * 1.2;
    this.magnetBonus = (h.magnet || 0) * 40;
  };

  Player.prototype.reset = function (weapon, hangar) {
    this.x = Cfg.LOGICAL_W * 0.5;
    this.y = Cfg.LOGICAL_H - 120;
    this.weapon = weapon || 'bubble_spread';
    this.powerLevel = 1;
    this.overdriveTimer = 0;
    this.bombs = 2;
    this.shield = false;
    this.invulnTimer = 1.5;
    this.fireTimer = 0;
    this.wingTimer = 0;
    this.applyHangar(hangar);
  };

  Player.prototype.collectPowerCore = function () {
    if (this.powerLevel < 4) {
      this.powerLevel += 1;
      return false;
    }
    this.overdriveTimer = this.overdriveDuration;
    return true;
  };

  Player.prototype.update = function (dt, pool, audio) {
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.overdriveTimer > 0) this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);

    this.x = Math.max(28, Math.min(Cfg.LOGICAL_W - 28, this.x));
    this.y = Math.max(60, Math.min(Cfg.LOGICAL_H - 42, this.y));

    var wCfg = Cfg.WEAPONS[this.weapon] || Cfg.WEAPONS.bubble_spread;
    var isOver = this.overdriveTimer > 0;
    var rate = isOver ? wCfg.fireRate * 0.65 : wCfg.fireRate;

    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      this.fireTimer = rate;
      this.fireMainWeapon(pool, isOver);
      if (audio) audio.playShoot(this.weapon);
    }

    // 双僚机火力：mini_naiwa（连发气泡）& naicha（斜向珍珠弹）
    this.wingTimer -= dt;
    if (this.wingTimer <= 0) {
      this.wingTimer = isOver ? 0.20 : 0.30;
      var wDmg = Math.round(10 * this.atkMul);
      pool.spawnPlayerBullet({ x: this.x - 42, y: this.y - 10, vx: -25, vy: -640, dmg: wDmg, r: 4.5, color: '#99f6e4' });
      pool.spawnPlayerBullet({ x: this.x + 42, y: this.y - 10, vx: 95, vy: -620, dmg: wDmg, r: 5, color: '#fde68a' });
      pool.spawnPlayerBullet({ x: this.x + 42, y: this.y - 10, vx: -40, vy: -630, dmg: wDmg, r: 5, color: '#fde68a' });
    }
  };

  Player.prototype.fireMainWeapon = function (pool, isOver) {
    var lv = isOver ? 5 : this.powerLevel;
    var baseDmg = Math.round((13 + lv * 3) * this.atkMul * (isOver ? 1.35 : 1));
    var col = isOver ? '#ffe045' : Cfg.WEAPONS[this.weapon].color;

    if (this.weapon === 'bubble_spread') {
      var count = lv + 2;
      for (var i = 0; i < count; i++) {
        var frac = count === 1 ? 0 : (i / (count - 1) - 0.5);
        var ang = -Math.PI * 0.5 + frac * (0.45 + lv * 0.06);
        pool.spawnPlayerBullet({
          x: this.x + frac * 18,
          y: this.y - 24,
          vx: Math.cos(ang) * 700,
          vy: Math.sin(ang) * 700,
          dmg: baseDmg,
          r: isOver ? 7 : 5.5,
          color: col
        });
      }
    } else if (this.weapon === 'laugh_laser') {
      var lanes = lv >= 3 ? [-14, 0, 14] : (lv >= 2 ? [-9, 9] : [0]);
      if (isOver) lanes = [-20, -8, 8, 20];
      for (var l = 0; l < lanes.length; l++) {
        pool.spawnPlayerBullet({
          x: this.x + lanes[l],
          y: this.y - 28,
          vx: 0,
          vy: -860,
          dmg: Math.round(baseDmg * 1.12),
          r: isOver ? 8 : 6,
          kind: 'laser',
          color: col,
          pierce: 1
        });
      }
    } else {
      // 追踪奶蛋导弹
      var missiles = Math.min(4, Math.ceil(lv / 1.5)) + (isOver ? 1 : 0);
      for (var m = 0; m < missiles; m++) {
        var off = (m - (missiles - 1) * 0.5) * 16;
        pool.spawnPlayerBullet({
          x: this.x + off,
          y: this.y - 20,
          vx: off * 4,
          vy: -540,
          dmg: Math.round(baseDmg * 1.25),
          r: 6.5,
          color: col,
          homing: true
        });
      }
    }
  };

  Player.prototype.draw = function (ctx, time) {
    if (!Sprites) return;

    // 闪烁无敌帧
    if (this.invulnTimer > 0 && Math.floor(time * 18) % 2 === 0) {
      ctx.save();
      ctx.globalAlpha = 0.55;
    } else {
      ctx.save();
    }

    // 喷射双尾焰
    var flameH = 18 + Math.sin(time * 40) * 5;
    ctx.fillStyle = this.overdriveTimer > 0 ? '#fef08a' : '#fb923c';
    ctx.beginPath();
    ctx.moveTo(this.x - 16, this.y + 20);
    ctx.lineTo(this.x - 10, this.y + 20 + flameH);
    ctx.lineTo(this.x - 4, this.y + 20);
    ctx.moveTo(this.x + 4, this.y + 20);
    ctx.lineTo(this.x + 10, this.y + 20 + flameH);
    ctx.lineTo(this.x + 16, this.y + 20);
    ctx.fill();

    // 主角：平时奔跑态，暴走时仰天狂笑
    var pose = this.overdriveTimer > 0 ? 'laugh_back' : 'run';
    Sprites.drawProtagonist(ctx, this.x, this.y, 58, pose, time, 1);

    // 飞行护目镜
    ctx.fillStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.fillRect(this.x - 14, this.y - 26, 11, 7);
    ctx.fillRect(this.x + 3, this.y - 26, 11, 7);

    // 肚皮中央发光判定核
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(this.x, this.y + 4, this.hitboxR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(this.x, this.y + 4, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // 奶瓶护盾环
    if (this.shield) {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(this.x, this.y, 34, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 双僚机
    Sprites.drawUnit(ctx, 'mini_naiwa', this.x - 42, this.y + 6, 26, { shadow: false, walkBob: Math.sin(time * 8) * 2 });
    Sprites.drawUnit(ctx, 'naicha', this.x + 42, this.y + 6, 26, { shadow: false, walkBob: Math.cos(time * 8) * 2 });

    ctx.restore();
  };

  global.NaiwaShooterPlayer = Player;
})(window);
