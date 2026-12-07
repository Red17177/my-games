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
    this.skillLevels = skillLevels || { u: 1, i: 1, o: 1, h: 1 };
    this.hp = stats.maxHp;
    this.mp = stats.maxMp;
    this.musou = 0; // 0..100
    this.musouTimer = 0;
    this.shieldTimer = 0;
    this.invulnTimer = 0;
    this.superArmorTimer = 0;
    this.laughTimer = 0;
    this.singPoseTimer = 0;

    this.comboStep = 0;
    this.comboResetTimer = 0;
    this.atkCd = 0;
    this.cds = { u: 0, i: 0, o: 0, h: 0, f: 0 };

    // 【跳】魔性铁山跳砸 & 【Rap】疾风嘴炮连打 状态
    this.divePhase = 'none'; // 'none' | 'up' | 'slam'
    this.diveTimer = 0;
    this.diveAngle = 0;
    this.rapTimer = 0;
    this.rapTick = 0;
    this.rapIdx = 0;
  }

  Player.prototype.update = function (dt, input, levelBounds, callbacks) {
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.superArmorTimer > 0) this.superArmorTimer = Math.max(0, this.superArmorTimer - dt);
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    if (this.laughTimer > 0) this.laughTimer = Math.max(0, this.laughTimer - dt);
    if (this.singPoseTimer > 0) this.singPoseTimer = Math.max(0, this.singPoseTimer - dt);
    if (this.atkCd > 0) this.atkCd = Math.max(0, this.atkCd - dt);
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboStep = 0;
    }

    for (var k in this.cds) {
      if (this.cds[k] > 0) this.cds[k] = Math.max(0, this.cds[k] - dt);
    }

    if (this.musouTimer > 0) {
      this.musouTimer = Math.max(0, this.musouTimer - dt);
      this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.maxHp * 0.03 * dt);
      this.laughTimer = Math.max(this.laughTimer, 0.15);
    }

    this.mp = Math.min(this.stats.maxMp, this.mp + 8.5 * dt);

    var isMusou = this.musouTimer > 0;
    var aspdMul = isMusou ? 1.35 : 1.0;

    // 【Rap】疾风嘴炮连打（霸体高速前喷韵脚弹幕）
    if (this.rapTimer > 0) {
      this.rapTimer -= dt;
      this.rapTick -= dt;
      if (this.rapTick <= 0) {
        this.rapTick = 0.105;
        this.laughTimer = Math.max(this.laughTimer, 0.25);
        var oMul = 1 + ((this.skillLevels.o || 1) - 1) * 0.22;
        if (callbacks && callbacks.onRapBullet) {
          callbacks.onRapBullet(
            this.x + this.facing * 28,
            this.y - 40,
            this.facing,
            Math.round(this.stats.atk * 0.62 * oMul),
            this.rapIdx++
          );
        }
      }
    }

    var dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dir !== 0) this.facing = dir;

    // 【跳】魔性铁山跳砸空中状态机
    if (this.divePhase === 'up') {
      this.diveTimer -= dt;
      this.diveAngle += dt * 18 * this.facing;
      this.x += this.facing * 320 * dt;
      if (this.diveTimer <= 0) {
        this.divePhase = 'slam';
        this.vy = 880;
      }
    } else if (this.divePhase === 'slam') {
      this.diveAngle += dt * 24 * this.facing;
      this.x += this.facing * 120 * dt;
    } else {
      if (dir !== 0) {
        this.vx = dir * (isMusou ? 335 : 280);
      } else {
        this.vx = 0;
      }
      this.x += this.vx * dt;
    }

    // K 二段跳
    if (input.jumpPressed && this.jumpsLeft > 0 && this.divePhase === 'none') {
      this.vy = this.jumpsLeft === 2 ? -610 : -555;
      this.onGround = false;
      this.jumpsLeft -= 1;
      if (callbacks && callbacks.onJump) callbacks.onJump();
    }

    var prevY = this.y;
    this.vy = Math.min(960, this.vy + 1500 * dt);
    this.y += this.vy * dt;

    var landedOnSurface = false;
    var platforms = (levelBounds && levelBounds.platforms) || [];
    if (this.vy >= 0 && this.divePhase !== 'up') {
      for (var pi = 0; pi < platforms.length; pi++) {
        var pl = platforms[pi];
        if (this.x >= pl.x && this.x <= pl.x + pl.w && prevY <= pl.y + 8 && this.y >= pl.y) {
          this.y = pl.y;
          this.vy = 0;
          landedOnSurface = true;
          break;
        }
      }
    }

    if (this.y >= Cfg.GROUND_Y) {
      this.y = Cfg.GROUND_Y;
      this.vy = 0;
      landedOnSurface = true;
    }

    if (landedOnSurface) {
      this.onGround = true;
      this.jumpsLeft = 2;
      if (this.divePhase === 'slam') {
        this.divePhase = 'none';
        this.diveAngle = 0;
        var iMul = 1 + ((this.skillLevels.i || 1) - 1) * 0.24;
        if (callbacks && callbacks.onDiveSlam) {
          callbacks.onDiveSlam(this.x, this.y, Math.round(this.stats.atk * 2.55 * iMul));
        }
      }
    } else {
      this.onGround = false;
    }

    this.x = Math.max(levelBounds.minX, Math.min(levelBounds.maxX, this.x));

    // J 三段普攻连击（左拍 -> 右拍 -> 肚皮重撞击飞）
    if (input.atkPressed && this.atkCd <= 0) {
      this.atkCd = 0.23 / aspdMul;
      this.comboStep = (this.comboStep % 3) + 1;
      this.comboResetTimer = 0.85;
      var dmgMul = this.comboStep === 3 ? 1.68 : (this.comboStep === 2 ? 1.15 : 1.0);
      var knockX = this.comboStep === 3 ? 95 : 18;
      var launchY = this.comboStep === 3 ? -260 : 0;
      if (this.comboStep === 3) this.laughTimer = Math.max(this.laughTimer, 0.45);
      if (callbacks && callbacks.onMeleeHit) {
        callbacks.onMeleeHit(this.x + this.facing * 52, this.y - 34, 90, Math.round(this.stats.atk * dmgMul), this.facing * knockX, launchY);
      }
    }

    // 精简 3 核心主动技能（唱 U / 跳 I / Rap O）+ 捧腹无双 H + 法宝 F
    var mpScale = isMusou ? 0.5 : 1.0;

    if (input.skillU && this.cds.u <= 0 && this.mp >= 16 * mpScale) {
      this.mp -= 16 * mpScale;
      this.cds.u = 3.8;
      this.laughTimer = 0.95;
      this.singPoseTimer = 0.85;
      this.superArmorTimer = Math.max(this.superArmorTimer, 0.5);
      var uMul = 1 + ((this.skillLevels.u || 1) - 1) * 0.22;
      if (callbacks && callbacks.onSkill) callbacks.onSkill('u');
      if (callbacks && callbacks.onSingAttack) {
        callbacks.onSingAttack(this.x, this.y - 36, Math.round(this.stats.atk * 2.15 * uMul));
      }
    }

    if (input.skillI && this.cds.i <= 0 && this.mp >= 18 * mpScale && this.divePhase === 'none') {
      this.mp -= 18 * mpScale;
      this.cds.i = 4.4;
      this.invulnTimer = Math.max(this.invulnTimer, 0.55);
      this.superArmorTimer = Math.max(this.superArmorTimer, 0.95);
      this.divePhase = 'up';
      this.diveTimer = 0.28;
      this.diveAngle = 0;
      this.vy = -660;
      this.onGround = false;
      this.laughTimer = 0.9;
      if (callbacks && callbacks.onSkill) callbacks.onSkill('i');
    }

    if (input.skillO && this.cds.o <= 0 && this.mp >= 22 * mpScale) {
      this.mp -= 22 * mpScale;
      this.cds.o = 5.5;
      this.rapTimer = 0.92;
      this.rapTick = 0;
      this.superArmorTimer = Math.max(this.superArmorTimer, 1.0);
      this.laughTimer = 1.0;
      if (callbacks && callbacks.onSkill) callbacks.onSkill('o');
    }

    if (input.musou && (this.musou >= 100 || (this.cds.h <= 0 && this.musou >= 60))) {
      this.musou = 0;
      this.cds.h = 14.0;
      this.musouTimer = 10.0;
      this.invulnTimer = Math.max(this.invulnTimer, 1.0);
      if (callbacks && callbacks.onSkill) callbacks.onSkill('h');
      if (callbacks && callbacks.onSingAttack) {
        callbacks.onSingAttack(this.x, this.y - 36, Math.round(this.stats.atk * 2.6));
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
    if (this.invulnTimer > 0 && Math.floor(time * 20) % 2 === 0) ctx.globalAlpha = 0.65;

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
    if (this.rapTimer > 0) {
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.85)';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(this.x, this.y - 34, 38, 42, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    var state = this.laughTimer > 0
      ? (Math.floor(time * 5) % 2 === 0 ? 'laugh_back' : 'laugh_bent')
      : (Math.abs(this.vx) > 10 ? 'run' : 'idle');

    if (this.divePhase !== 'none') {
      ctx.save();
      ctx.translate(this.x, this.y - 34);
      ctx.rotate(this.diveAngle);
      Sprites.drawProtagonist(ctx, 0, 0, 68, 'laugh_bent', time, this.facing);
      ctx.restore();
    } else {
      Sprites.drawProtagonist(ctx, this.x, this.y - 34, 68, state, time, this.facing);
    }

    // 【唱】仰头高歌浮动音符装饰
    if (this.singPoseTimer > 0) {
      ctx.fillStyle = '#FDE047';
      ctx.font = '900 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🎵', this.x + Math.sin(time * 9) * 14, this.y - 84);
      ctx.fillText('🎶', this.x - Math.cos(time * 8) * 18, this.y - 96);
    }
    ctx.restore();
  };

  global.NaiwaQuestPlayer = Player;
})(window);
