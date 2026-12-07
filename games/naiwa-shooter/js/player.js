(function (global) {
  'use strict';

  var Cfg = global.NaiwaShooterConfig;

  function ShooterPlayer(weaponId, hangar) {
    this.weaponId = weaponId || 'bubble_spread';
    this.hangar = hangar || { atk: 0, hp: 0, overdrive: 0, magnet: 0 };

    this.x = Cfg.LOGICAL_W * 0.5;
    this.y = Cfg.LOGICAL_H - 125;
    this.vx = 0;
    this.vy = 0;

    this.maxHp = 5 + (this.hangar.hp || 0);
    this.hp = this.maxHp;
    this.powerLv = 1; // 1..4
    this.overdriveCharge = 0; // 0..100
    this.overdriveTimer = 0;
    this.overdriveDuration = 8.0 + (this.hangar.overdrive || 0) * 1.2;
    this.atkMul = 1 + (this.hangar.atk || 0) * 0.15;
    this.magnetRadius = 115 + (this.hangar.magnet || 0) * 45;

    this.wingmen = 0; // 0..2
    this.shield = false;
    this.bombs = 2;
    this.invulnTimer = 0;
    this.fireCd = 0;
    this.wingCd = 0;
    this.focusing = false;
    this.grazes = 0;
  }

  ShooterPlayer.prototype.update = function (dt, input, bullets, Audio, timeSec) {
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.overdriveTimer > 0) this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);

    this.focusing = !!input.focus;
    if (input.pointerActive) {
      var dx = input.pointerX - this.x;
      var dy = input.pointerY - this.y;
      var lerp = Math.min(1, dt * 24);
      this.x += dx * lerp;
      this.y += dy * lerp;
    } else {
      var mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      var my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      if (mx && my) { mx *= 0.7071; my *= 0.7071; }
      var spd = this.focusing ? 185 : 350;
      this.x += mx * spd * dt;
      this.y += my * spd * dt;
    }

    this.x = Math.max(24, Math.min(Cfg.LOGICAL_W - 24, this.x));
    this.y = Math.max(68, Math.min(Cfg.LOGICAL_H - 34, this.y));

    var wpn = Cfg.WEAPONS[this.weaponId] || Cfg.WEAPONS.bubble_spread;
    var isOverdrive = this.overdriveTimer > 0;
    var rateMul = isOverdrive ? 0.64 : 1.0;

    this.fireCd -= dt;
    if (this.fireCd <= 0) {
      this.fireCd = wpn.fireRate * rateMul;
      this.fireMainWeapon(bullets, isOverdrive);
      if (Audio && Audio.playShoot) Audio.playShoot(this.weaponId);
    }

    if (this.wingmen > 0) {
      this.wingCd -= dt;
      if (this.wingCd <= 0) {
        this.wingCd = 0.24 * rateMul;
        this.fireWingmen(bullets, timeSec, isOverdrive);
      }
    }
  };

  ShooterPlayer.prototype.fireMainWeapon = function (bullets, isOverdrive) {
    var lv = this.powerLv;
    var dmgMul = this.atkMul * (isOverdrive ? 1.32 : 1.0);
    var col = isOverdrive ? '#ffe045' : Cfg.WEAPONS[this.weaponId].color;

    if (this.weaponId === 'laugh_laser') {
      var streams = lv >= 3 ? 3 : (lv >= 2 ? 2 : 1);
      var pierce = lv >= 4 ? 2 : 1;
      for (var s = 0; s < streams; s++) {
        var ox = streams === 1 ? 0 : (s - (streams - 1) * 0.5) * 18;
        bullets.spawnPlayer({
          x: this.x + ox, y: this.y - 26,
          vx: 0, vy: -880,
          dmg: Math.round(14 * dmgMul),
          r: 6 + (lv >= 4 ? 1.5 : 0),
          kind: 'laser',
          color: col,
          pierce: pierce
        });
      }
      if (isOverdrive || lv >= 4) {
        bullets.spawnPlayer({ x: this.x - 16, y: this.y - 18, vx: -115, vy: -790, dmg: Math.round(10 * dmgMul), r: 5, kind: 'bubble', color: '#ffe045' });
        bullets.spawnPlayer({ x: this.x + 16, y: this.y - 18, vx: 115, vy: -790, dmg: Math.round(10 * dmgMul), r: 5, kind: 'bubble', color: '#ffe045' });
      }
    } else if (this.weaponId === 'egg_homing') {
      bullets.spawnPlayer({ x: this.x - 10, y: this.y - 24, vx: -40, vy: -680, dmg: Math.round(13 * dmgMul), r: 6, kind: 'egg', color: col, homing: false });
      bullets.spawnPlayer({ x: this.x + 10, y: this.y - 24, vx: 40, vy: -680, dmg: Math.round(13 * dmgMul), r: 6, kind: 'egg', color: col, homing: false });
      var missiles = lv + (isOverdrive ? 1 : 0);
      for (var m = 0; m < missiles; m++) {
        var side = m % 2 === 0 ? -1 : 1;
        bullets.spawnPlayer({
          x: this.x + side * (18 + m * 4), y: this.y - 12,
          vx: side * (150 + m * 25), vy: -520,
          dmg: Math.round(11 * dmgMul),
          r: 6,
          kind: 'egg',
          color: '#f472b6',
          homing: true
        });
      }
    } else {
      // bubble_spread
      var count = lv === 1 ? 3 : (lv === 2 ? 4 : (lv === 3 ? 5 : 7));
      if (isOverdrive) count += 2;
      var arc = Math.min(0.85, 0.16 * (count - 1));
      for (var i = 0; i < count; i++) {
        var ang = -Math.PI * 0.5 + (count === 1 ? 0 : ((i / (count - 1)) - 0.5) * arc);
        bullets.spawnPlayer({
          x: this.x, y: this.y - 22,
          vx: Math.cos(ang) * 740,
          vy: Math.sin(ang) * 740,
          dmg: Math.round(11.5 * dmgMul),
          r: 6,
          kind: 'bubble',
          color: col
        });
      }
    }
  };

  ShooterPlayer.prototype.fireWingmen = function (bullets, timeSec, isOverdrive) {
    var dmg = Math.round(10 * this.atkMul * (isOverdrive ? 1.3 : 1));
    for (var i = 0; i < this.wingmen; i++) {
      var side = i === 0 ? -1 : 1;
      var wx = this.x + side * 40;
      var wy = this.y + 8 + Math.sin(timeSec * 6 + i) * 4;
      bullets.spawnPlayer({
        x: wx, y: wy - 12,
        vx: 0, vy: -760,
        dmg: dmg,
        r: 5,
        kind: 'bubble',
        color: '#fde047',
        homing: this.weaponId === 'egg_homing'
      });
    }
  };

  ShooterPlayer.prototype.addOverdriveCharge = function (val, bullets, Audio) {
    this.overdriveCharge += val;
    if (this.overdriveCharge >= 100) {
      this.overdriveCharge = 0;
      this.overdriveTimer = this.overdriveDuration;
      if (bullets) bullets.addFloatText(this.x, this.y - 44, '😂 狂笑暴走 OVERDRIVE!', '#ffe045');
      if (Audio && Audio.playOverdrive) Audio.playOverdrive();
      return true;
    }
    return false;
  };

  ShooterPlayer.prototype.triggerBomb = function (bullets, enemies, Audio) {
    if (this.bombs <= 0) return 0;
    this.bombs -= 1;
    this.invulnTimer = Math.max(this.invulnTimer, 2.2);
    bullets.laughWaves.push({ x: this.x, y: this.y, r: 28, alpha: 1, text: '哈哈哈哈 · 清屏!' });
    var cleared = bullets.clearEnemyBulletsToCoins(25);
    var bombDmg = Math.round(240 * this.atkMul);
    if (enemies) {
      for (var i = enemies.length - 1; i >= 0; i--) {
        var e = enemies[i];
        e.hp -= bombDmg;
        e.hitFlash = 0.2;
      }
    }
    if (Audio && Audio.playLaughBomb) Audio.playLaughBomb();
    return cleared;
  };

  ShooterPlayer.prototype.draw = function (ctx, timeSec) {
    var Sprites = global.NaiwaSprites;
    ctx.save();
    if (this.invulnTimer > 0 && Math.floor(timeSec * 18) % 2 === 0) ctx.globalAlpha = 0.58;

    // 暴走金色光环
    if (this.overdriveTimer > 0) {
      ctx.strokeStyle = '#ffe045';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(this.x, this.y, 34 + Math.sin(timeSec * 12) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 护盾环
    if (this.shield) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(this.x, this.y, 30, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 僚机绘制
    if (Sprites) {
      for (var w = 0; w < this.wingmen; w++) {
        var side = w === 0 ? -1 : 1;
        Sprites.drawUnit(ctx, 'mini_naiwa', this.x + side * 40, this.y + 8 + Math.sin(timeSec * 6 + w) * 4, 28, { shadow: false });
      }
      var state = this.overdriveTimer > 0 ? (Math.floor(timeSec * 6) % 2 === 0 ? 'laugh_back' : 'laugh_bent') : 'run';
      Sprites.drawProtagonist(ctx, this.x, this.y, 50, state, timeSec, 1);
    } else {
      ctx.fillStyle = '#ffe045';
      ctx.beginPath();
      ctx.arc(this.x, this.y, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    // 22px 擦弹判定微弱光圈（按住 Shift 减速时更加清晰）
    ctx.strokeStyle = this.focusing ? 'rgba(244, 114, 182, 0.72)' : 'rgba(244, 114, 182, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(this.x, this.y, Cfg.GRAZE_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 5.5px 核心判定点（弹幕街机灵魂：清晰可辨的小核心）
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ff3b7f';
    ctx.beginPath();
    ctx.arc(this.x, this.y, Cfg.PLAYER_CORE_RADIUS + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(this.x, this.y, Cfg.PLAYER_CORE_RADIUS * 0.68, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  global.NaiwaShooterPlayer = ShooterPlayer;
})(window);
