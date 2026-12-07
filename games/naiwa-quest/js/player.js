(function (global) {
  'use strict';

  var Cfg = global.NaiwaQuestConfig;
  var Sprites = global.NaiwaSprites;

  function Player(stats, skillLevels) {
    this.x = 140;
    this.y = Cfg.GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.onGround = true;
    this.jumpsLeft = 2;

    this.stats = stats;
    this.skillLevels = skillLevels || { u: 1, i: 1, o: 1, l: 1, h: 1 };
    this.hp = stats.maxHp;
    this.mp = stats.maxMp;
    this.musou = 0; // 0..100
    this.musouTimer = 0;
    this.shieldTimer = 0;
    this.invulnTimer = 0;
    this.superArmorTimer = 0;
    this.laughTimer = 0;

    this.comboStep = 0;
    this.comboResetTimer = 0;
    this.atkCd = 0;
    this.cds = { u: 0, i: 0, o: 0, l: 0, h: 0, f: 0 };
    this.spinTimer = 0;
    this.spinTick = 0;
    this.dashTimer = 0;
    this.afterimages = [];
  }

  Player.prototype.update = function (dt, input, levelBounds, callbacks) {
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.superArmorTimer > 0) this.superArmorTimer = Math.max(0, this.superArmorTimer - dt);
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    if (this.laughTimer > 0) this.laughTimer = Math.max(0, this.laughTimer - dt);
    if (this.atkCd > 0) this.atkCd = Math.max(0, this.atkCd - dt);
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboStep = 0;
    }

    for (var k in this.cds) {
      if (this.cds[k] > 0) this.cds[k] = Math.max(0, this.cds[k] - dt);
    }

    // 捧腹无双 10s：持续回血 + 狂笑状态
    if (this.musouTimer > 0) {
      this.musouTimer = Math.max(0, this.musouTimer - dt);
      this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * 0.03 * dt);
      this.laughTimer = Math.max(this.laughTimer, 0.15);
    }

    // MP 自然回蓝
    this.mp = Math.min(this.stats.maxMp, this.mp + 7.5 * dt);

    // 残影延迟爆
    for (var a = this.afterimages.length - 1; a >= 0; a--) {
      var im = this.afterimages[a];
      im.timer -= dt;
      if (im.timer <= 0) {
        if (callbacks && callbacks.onAfterimageBlast) {
          callbacks.onAfterimageBlast(im.x, im.y, im.dmg);
        }
        this.afterimages.splice(a, 1);
      }
    }

    // 旋风大笑斩 6 段高频霸体连击
    if (this.spinTimer > 0) {
      this.spinTimer -= dt;
      this.spinTick -= dt;
      if (this.spinTick <= 0) {
        this.spinTick = 0.14;
        if (callbacks && callbacks.onAreaHit) {
          var oMul = 1 + (this.skillLevels.o - 1) * 0.2;
          callbacks.onAreaHit(this.x, this.y - 30, 125, Math.round(this.stats.atk * 0.72 * oMul), 0, false, '旋风大笑!');
        }
      }
    }

    var isMusou = this.musouTimer > 0;
    var aspdMul = isMusou ? 1.35 : 1.0;

    // 烈焰闪高速位移
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.x += this.facing * 680 * dt;
    } else {
      var dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (dir !== 0) {
        this.facing = dir;
        this.vx = dir * (isMusou ? 330 : 275);
      } else {
        this.vx = 0;
      }
      this.x += this.vx * dt;
    }

    // K 二段跳
    if (input.jumpPressed && this.jumpsLeft > 0) {
      this.vy = this.jumpsLeft === 2 ? -590 : -540;
      this.onGround = false;
      this.jumpsLeft -= 1;
      if (callbacks && callbacks.onJump) callbacks.onJump();
    }

    this.vy = Math.min(920, this.vy + 1500 * dt);
    this.y += this.vy * dt;
    if (this.y >= Cfg.GROUND_Y) {
      this.y = Cfg.GROUND_Y;
      this.vy = 0;
      this.onGround = true;
      this.jumpsLeft = 2;
    }

    this.x = Math.max(levelBounds.minX, Math.min(levelBounds.maxX, this.x));

    // J 三段普攻连击（左拍 -> 右拍 -> 肚皮重撞击飞）
    if (input.atkPressed && this.atkCd <= 0) {
      this.atkCd = 0.24 / aspdMul;
      this.comboStep = (this.comboStep % 3) + 1;
      this.comboResetTimer = 0.85;
      var dmgMul = this.comboStep === 3 ? 1.65 : (this.comboStep === 2 ? 1.15 : 1.0);
      var knockX = this.comboStep === 3 ? 95 : 18;
      var launchY = this.comboStep === 3 ? -260 : 0;
      if (this.comboStep === 3) this.laughTimer = Math.max(this.laughTimer, 0.45);
      if (callbacks && callbacks.onMeleeHit) {
        callbacks.onMeleeHit(this.x + this.facing * 52, this.y - 32, 86, Math.round(this.stats.atk * dmgMul), this.facing * knockX, launchY);
      }
    }

    // 主动技能 U/I/O/L + 无双 H + 法宝 F
    var mpScale = isMusou ? 0.5 : 1.0;

    if (input.skillU && this.cds.u <= 0 && this.mp >= 14 * mpScale) {
      this.mp -= 14 * mpScale;
      this.cds.u = 3.0;
      this.vy = -440;
      this.onGround = false;
      this.laughTimer = 0.7;
      var uMul = 1 + (this.skillLevels.u - 1) * 0.22;
      if (callbacks && callbacks.onSkill) callbacks.onSkill('u');
      if (callbacks && callbacks.onAreaHit) {
        callbacks.onAreaHit(this.x + this.facing * 48, this.y - 44, 100, Math.round(this.stats.atk * 1.85 * uMul), this.facing * 24, -460, '升龙肚皮顶!');
      }
    }

    if (input.skillI && this.cds.i <= 0 && this.mp >= 18 * mpScale) {
      this.mp -= 18 * mpScale;
      this.cds.i = 4.5;
      this.invulnTimer = Math.max(this.invulnTimer, 0.55);
      this.dashTimer = 0.24;
      this.laughTimer = 0.8;
      var iMul = 1 + (this.skillLevels.i - 1) * 0.22;
      var iDmg = Math.round(this.stats.atk * 1.1 * iMul);
      for (var ai = 0; ai < 3; ai++) {
        this.afterimages.push({ x: this.x + this.facing * (ai * 55 + 25), y: this.y - 24, timer: 0.35 + ai * 0.15, dmg: iDmg });
      }
      if (callbacks && callbacks.onSkill) callbacks.onSkill('i');
    }

    if (input.skillO && this.cds.o <= 0 && this.mp >= 24 * mpScale) {
      this.mp -= 24 * mpScale;
      this.cds.o = 6.0;
      this.spinTimer = 0.85;
      this.spinTick = 0;
      this.superArmorTimer = Math.max(this.superArmorTimer, 0.9);
      this.laughTimer = 0.9;
      if (callbacks && callbacks.onSkill) callbacks.onSkill('o');
    }

    if (input.skillL && this.cds.l <= 0 && this.mp >= 35 * mpScale) {
      this.mp -= 35 * mpScale;
      this.cds.l = 9.0;
      this.superArmorTimer = Math.max(this.superArmorTimer, 0.8);
      this.laughTimer = 1.3;
      var lMul = 1 + (this.skillLevels.l - 1) * 0.22;
      if (callbacks && callbacks.onSkill) callbacks.onSkill('l');
      if (callbacks && callbacks.onFullScreenRoar) {
        callbacks.onFullScreenRoar(Math.round(this.stats.atk * 3.4 * lMul), 1.5);
      }
    }

    if (input.musou && (this.musou >= 100 || this.cds.h <= 0 && this.musou >= 60)) {
      this.musou = 0;
      this.cds.h = 14.0;
      this.musouTimer = 10.0;
      this.invulnTimer = Math.max(this.invulnTimer, 1.0);
      if (callbacks && callbacks.onSkill) callbacks.onSkill('h');
      if (callbacks && callbacks.onFullScreenRoar) {
        callbacks.onFullScreenRoar(Math.round(this.stats.atk * 2.2), 0.8);
      }
    }

    if (input.treasure && this.cds.f <= 0) {
      this.cds.f = 16.0;
      if (callbacks && callbacks.onTreasure) callbacks.onTreasure(this.stats.treasureId);
    }
  };

  Player.prototype.draw = function (ctx, time) {
    if (!Sprites) return;
    ctx.save();
    if (this.invulnTimer > 0 && Math.floor(time * 20) % 2 === 0) ctx.globalAlpha = 0.6;

    // 残影
    for (var a = 0; a < this.afterimages.length; a++) {
      var im = this.afterimages[a];
      ctx.save();
      ctx.globalAlpha = 0.55;
      Sprites.drawProtagonist(ctx, im.x, im.y - 10, 62, 'laugh_back', time, this.facing);
      ctx.restore();
    }

    // 捧腹无双金身光环 / 奶瓶减伤盾
    if (this.musouTimer > 0) {
      ctx.strokeStyle = '#FFE045';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(this.x, this.y - 34, 42, 46, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (this.shieldTimer > 0) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(this.x, this.y - 34, 46, 0, Math.PI * 2);
      ctx.stroke();
    }

    var state = this.laughTimer > 0
      ? (Math.floor(time * 4) % 2 === 0 ? 'laugh_back' : 'laugh_bent')
      : (Math.abs(this.vx) > 10 ? 'run' : 'idle');

    Sprites.drawProtagonist(ctx, this.x, this.y - 34, 68, state, time, this.facing);
    ctx.restore();
  };

  global.NaiwaQuestPlayer = Player;
})(window);
