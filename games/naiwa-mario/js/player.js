(function (global) {
  'use strict';

  var NM = (global.NaiwaMario = global.NaiwaMario || {});

  var GRAVITY = 1480;
  var MAX_FALL_SPEED = 780;
  var MOVE_ACCEL = 2200;
  var AIR_ACCEL = 1780;
  var GROUND_FRICTION = 1850;
  var AIR_FRICTION = 260;
  var MAX_RUN_SPEED = 290;
  var JUMP_SPEED = 665;
  var DOUBLE_JUMP_SPEED = 595;
  var SPRING_SPEED = 840;

  var COYOTE_TIME = 0.14;
  var JUMP_BUFFER_TIME = 0.14;
  var DASH_SPEED = 490;
  var DASH_UP_SPEED = 420;
  var DASH_DURATION = 0.24;
  var DASH_COOLDOWN = 2.0;
  var DASH_GRAVITY_SCALE = 0.42;
  var SLAM_WINDUP = 0.09;
  var SLAM_SPEED = 960;
  var SLAM_COOLDOWN = 2.2;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function traceRoundRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function Player(x, y) {
    this.w = 28;
    this.h = 42;
    this.x = x || 72;
    this.y = y || 360;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1; // 1 = 右, -1 = 左

    this.onGround = false;
    this.standingPlatform = null;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;

    // 道具增益
    this.hasShield = false;  // 能量奶瓶护盾
    this.hasBubble = false;  // 气泡水空中二段跳
    this.airJumpUsed = false;

    // 专属技能状态
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.dashBlockedFlash = 0;
    this.dashReadyFlash = 0;
    this.dashDir = 1;
    this.airDashUsed = false;
    this.allowJumpCut = false;
    this.dashAfterimages = [];

    this.slamState = 'none'; // 'none' | 'windup' | 'diving'
    this.slamTimer = 0;
    this.slamCooldown = 0;
    this.slamBlockedFlash = 0;
    this.slamReadyFlash = 0;

    // 状态控制
    this.invulnTimer = 0;
    this.dead = false;
    this.winLock = false;

    // 跳跃联动捧腹大笑状态：按跳离地立即切换，落地瞬间恢复呆萌死鱼眼
    this.isJumpLaughing = false;

    // 果冻形变与表情动画参数
    this.runCycle = 0;
    this.scaleX = 1;
    this.scaleY = 1;
    this.bellyWobble = 0;
    this.bellyWobbleVel = 0;
    this.blinkTimer = 2.4;
    this.isBlinking = false;
    this.expression = 'normal'; // normal | laugh | slam | hurt
    this.exprTimer = 0;
    this.idleTimer = 0;
  }

  Player.prototype.canDoubleJump = function () {
    return this.hasBubble;
  };

  Player.prototype.getSlamRadius = function () {
    return 162;
  };

  Player.prototype.getSlamVertRange = function () {
    return 94;
  };

  Player.prototype.resetAt = function (x, y, keepBuffs) {
    this.x = x;
    this.y = y - this.h - 1;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.onGround = false;
    this.standingPlatform = null;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.airJumpUsed = false;

    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.dashBlockedFlash = 0;
    this.dashReadyFlash = 0;
    this.airDashUsed = false;
    this.allowJumpCut = false;
    this.dashAfterimages = [];
    this.slamState = 'none';
    this.slamTimer = 0;
    this.slamCooldown = 0;
    this.slamBlockedFlash = 0;
    this.slamReadyFlash = 0;

    this.invulnTimer = 1.2;
    this.dead = false;
    this.winLock = false;
    this.isJumpLaughing = false;
    this.scaleX = 1;
    this.scaleY = 1;
    this.bellyWobble = 0;
    this.bellyWobbleVel = 0;
    this.expression = 'normal';
    this.exprTimer = 0;
    this.idleTimer = 0;

    if (!keepBuffs) {
      this.hasShield = false;
      this.hasBubble = false;
    }
  };

  Player.prototype.isDashing = function () {
    return this.dashTimer > 0;
  };

  Player.prototype.isSlamming = function () {
    return this.slamState === 'diving';
  };

  Player.prototype.getDashCooldown = function () {
    return this.dashCooldown;
  };

  Player.prototype.getDashCooldownMax = function () {
    return DASH_COOLDOWN;
  };

  Player.prototype.getDashCooldownProgress = function () {
    if (this.dashCooldown <= 0) return 1;
    return clamp(1 - this.dashCooldown / DASH_COOLDOWN, 0, 1);
  };

  Player.prototype.getSlamCooldown = function () {
    return this.slamCooldown;
  };

  Player.prototype.getSlamCooldownMax = function () {
    return SLAM_COOLDOWN;
  };

  Player.prototype.getSlamCooldownProgress = function () {
    if (this.slamCooldown <= 0) return 1;
    return clamp(1 - this.slamCooldown / SLAM_COOLDOWN, 0, 1);
  };

  Player.prototype.triggerSquash = function (sx, sy, wobbleKick) {
    this.scaleX = sx;
    this.scaleY = sy;
    if (wobbleKick) {
      this.bellyWobbleVel += wobbleKick;
    }
  };

  // 吃到道具：触发短时仰头大笑
  Player.prototype.givePowerup = function (kind) {
    if (kind === 'milk') {
      this.hasShield = true;
    } else if (kind === 'bubble') {
      this.hasBubble = true;
      this.airJumpUsed = false;
    }
    this.triggerSquash(1.24, 0.8, 22);
    this.expression = 'laugh';
    this.exprTimer = 0.95;
  };

  // 踩怪或踩弹簧触发果冻 Q 弹弹起
  Player.prototype.bounce = function (upSpeed, pitchScale) {
    this.vy = -(upSpeed || 490);
    this.onGround = false;
    this.standingPlatform = null;
    this.coyoteTimer = 0;
    this.slamState = 'none';
    this.airJumpUsed = false;
    this.airDashUsed = false;
    this.allowJumpCut = false;
    this.triggerSquash(0.75, 1.32, 26);
    if (NM.Audio) NM.Audio.playDuang(pitchScale || 1.0);
  };

  // 受击判定：优先消耗护盾
  Player.prototype.takeHit = function (knockDir) {
    if (this.dead || this.invulnTimer > 0 || this.winLock) return 'ignored';

    if (this.hasShield) {
      this.hasShield = false;
      this.invulnTimer = 1.65;
      this.dashTimer = 0;
      this.slamState = 'none';
      this.allowJumpCut = false;
      this.isJumpLaughing = false;
      this.vx = (knockDir || -this.facing) * 240;
      this.vy = -360;
      this.onGround = false;
      this.triggerSquash(1.3, 0.74, -26);
      this.expression = 'hurt';
      this.exprTimer = 0.55;
      if (NM.Audio) NM.Audio.playHurt(true);
      return 'shield';
    }

    this.dead = true;
    this.dashTimer = 0;
    this.slamState = 'none';
    this.allowJumpCut = false;
    this.isJumpLaughing = false;
    this.vx = (knockDir || -this.facing) * 140;
    this.vy = -520;
    this.expression = 'hurt';
    if (NM.Audio) NM.Audio.playHurt(false);
    return 'hurt';
  };

  Player.prototype.update = function (dt, input, level, callbacks, timeSec) {
    var cb = callbacks || {};

    this._updateVisualSpring(dt);

    // 死亡抛飞动画
    if (this.dead) {
      this.vy = Math.min(MAX_FALL_SPEED, this.vy + GRAVITY * dt);
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      return;
    }

    // 过关时仰头哈哈大笑走向终点城堡
    if (this.winLock) {
      this.vy = Math.min(MAX_FALL_SPEED, this.vy + GRAVITY * dt);
      this._moveAndCollideY(dt, level, cb);
      this.vx = 115;
      this._moveAndCollideX(dt, level, cb);
      this.runCycle += dt * 9.5;
      this.bellyWobbleVel += Math.sin(timeSec * 18) * 18 * dt;
      this.expression = 'laugh';
      return;
    }

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.dashBlockedFlash > 0) this.dashBlockedFlash = Math.max(0, this.dashBlockedFlash - dt);
    if (this.dashReadyFlash > 0) this.dashReadyFlash = Math.max(0, this.dashReadyFlash - dt);
    if (this.dashCooldown > 0 && this.dashTimer <= 0) {
      this.dashCooldown = Math.max(0, this.dashCooldown - dt);
      if (this.dashCooldown === 0) {
        this.dashReadyFlash = 0.55;
      }
    }
    if (this.slamBlockedFlash > 0) this.slamBlockedFlash = Math.max(0, this.slamBlockedFlash - dt);
    if (this.slamReadyFlash > 0) this.slamReadyFlash = Math.max(0, this.slamReadyFlash - dt);
    if (this.slamCooldown > 0 && this.slamState === 'none') {
      this.slamCooldown = Math.max(0, this.slamCooldown - dt);
      if (this.slamCooldown === 0) {
        this.slamReadyFlash = 0.55;
      }
    }

    // 站立在移动平台上时跟随平台位移
    if (this.onGround && this.standingPlatform) {
      this.x += this.standingPlatform.dx;
      this.y += this.standingPlatform.dy;
    }

    // 1. 土狼时间与跳跃预输入缓冲
    if (this.onGround) {
      this.coyoteTimer = COYOTE_TIME;
      this.airJumpUsed = false;
      this.airDashUsed = false;
      this.allowJumpCut = false;
      this.isJumpLaughing = false;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (input.jumpPressed) {
      this.jumpBufferTimer = JUMP_BUFFER_TIME;
      // 已在空中时按跳也立刻切入捧腹大笑
      if (!this.onGround && this.slamState === 'none') {
        this.isJumpLaughing = true;
      }
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // 2. 空中 S/↓ 触发肚皮千斤坠（带 2.2 秒冷却时间）
    if (!this.onGround && this.slamState === 'none' && input.downPressed) {
      if (this.slamCooldown <= 0) {
        this.slamState = 'windup';
        this.slamTimer = SLAM_WINDUP;
        this.slamCooldown = SLAM_COOLDOWN;
        this.slamReadyFlash = 0;
        this.dashTimer = 0;
        this.isJumpLaughing = false;
        this.allowJumpCut = false;
        this.vx *= 0.25;
        this.vy = -90;
        this.triggerSquash(1.28, 0.76, 26);
        this.expression = 'slam';
        this.exprTimer = 0.55;
        if (NM.Audio) NM.Audio.playDuang(1.35);
      } else {
        this.slamBlockedFlash = 0.28;
        if (cb.onSlamBlocked) {
          cb.onSlamBlocked(this.x + this.w * 0.5, this.y - 8, this.slamCooldown);
        }
      }
    }

    // 3. J / Shift 触发斜上方大肚冲撞（向前冲刺 + 向上初速度，带独立 2.0 秒冷却时间）
    if (input.dashPressed && this.slamState === 'none' && this.dashTimer <= 0) {
      if (this.dashCooldown <= 0 && !this.airDashUsed) {
        var dir = input.left ? -1 : input.right ? 1 : this.facing;
        this.facing = dir;
        this.dashDir = dir;
        this.dashTimer = DASH_DURATION;
        this.dashCooldown = DASH_COOLDOWN;
        this.dashReadyFlash = 0;
        this.dashBlockedFlash = 0;
        this.onGround = false;
        this.standingPlatform = null;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.airDashUsed = true;
        this.allowJumpCut = false;
        this.vx = dir * DASH_SPEED;
        this.vy = -DASH_UP_SPEED;
        this.triggerSquash(1.26, 0.82, dir * 34);
        if (NM.Audio) NM.Audio.playDash();
        if (cb.onDashStart) cb.onDashStart(this.x + this.w * 0.5, this.y + this.h * 0.55, dir);
      } else if (this.dashCooldown > 0) {
        this.dashBlockedFlash = 0.28;
        if (cb.onDashBlocked) {
          cb.onDashBlocked(this.x + this.w * 0.5, this.y - 8, this.dashCooldown);
        }
      }
    }

    // 4. 移动与技能状态机
    if (this.slamState === 'windup') {
      this.slamTimer -= dt;
      this.vx *= Math.pow(0.05, dt);
      this.vy = lerp(this.vy, 0, Math.min(1, dt * 16));
      if (this.slamTimer <= 0) {
        this.slamState = 'diving';
        this.vy = SLAM_SPEED;
        this.triggerSquash(0.74, 1.36, -24);
      }
    } else if (this.slamState === 'diving') {
      this.vx = 0;
      this.vy = SLAM_SPEED;
      this._recordAfterimage();
    } else if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.vx = this.dashDir * DASH_SPEED;
      this.vy = Math.min(MAX_FALL_SPEED, this.vy + GRAVITY * DASH_GRAVITY_SCALE * dt);
      this._recordAfterimage();
      if (this.dashTimer <= 0) {
        this.dashTimer = 0;
        this.vx = this.dashDir * Math.min(Math.abs(this.vx) * 0.62, MAX_RUN_SPEED);
      }
    } else {
      var moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (moveDir !== 0) {
        this.facing = moveDir;
        var accel = this.onGround ? MOVE_ACCEL : AIR_ACCEL;
        if (this.vx !== 0 && Math.sign(this.vx) !== moveDir) {
          accel *= 1.85;
        }
        this.vx += moveDir * accel * dt;
        this.vx = clamp(this.vx, -MAX_RUN_SPEED, MAX_RUN_SPEED);
      } else {
        var fric = this.onGround ? GROUND_FRICTION : AIR_FRICTION;
        if (Math.abs(this.vx) <= fric * dt) {
          this.vx = 0;
        } else {
          this.vx -= Math.sign(this.vx) * fric * dt;
        }
      }

      // 5. 跳跃与气泡水二段跳：一按跳跃立刻开启空中捧腹大笑！
      if (this.jumpBufferTimer > 0) {
        if (this.coyoteTimer > 0) {
          this.vy = -JUMP_SPEED;
          this.onGround = false;
          this.standingPlatform = null;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.allowJumpCut = true;
          this.isJumpLaughing = true;
          this.triggerSquash(0.76, 1.3, 22);
          if (NM.Audio) NM.Audio.playJump();
          if (cb.onDust) cb.onDust(this.x + this.w * 0.5, this.y + this.h, 6);
        } else if (this.canDoubleJump() && !this.airJumpUsed) {
          this.vy = -DOUBLE_JUMP_SPEED;
          this.airJumpUsed = true;
          this.jumpBufferTimer = 0;
          this.allowJumpCut = true;
          this.isJumpLaughing = true;
          this.triggerSquash(0.75, 1.32, 26);
          if (NM.Audio) NM.Audio.playBubbleJump();
          if (cb.onBubbleJump) cb.onBubbleJump(this.x + this.w * 0.5, this.y + this.h);
        }
      }

      // 6. 长短跳控制（仅作用于主动跳跃，不截断斜上方冲撞后的平滑抛物线）
      if (this.allowJumpCut && !input.jumpHeld && this.vy < -190) {
        this.vy *= Math.pow(0.24, dt * 7.5);
      }
      if (this.vy >= 0) {
        this.allowJumpCut = false;
      }

      var gravScale = this.vy > 0 ? 1.12 : 0.96;
      this.vy = Math.min(MAX_FALL_SPEED, this.vy + GRAVITY * gravScale * dt);
    }

    // 7. 分离轴碰撞（含砖块接缝与边缘防卡脱困）
    var wasOnGround = this.onGround;
    var preLandVy = this.vy;

    this._moveAndCollideX(dt, level, cb);
    this._moveAndCollideY(dt, level, cb);
    this._nudgeOutOfSolidSeams(level);

    // 落地瞬间恢复常态（结束跳跃捧腹大笑）、果冻压扁与千斤坠震地
    if (!wasOnGround && this.onGround) {
      this.isJumpLaughing = false;
      this.allowJumpCut = false;
      if (this.slamState === 'diving') {
        this.slamState = 'none';
        this.triggerSquash(1.5, 0.56, 38);
        this._smashBlocksUnderSlam(level, cb);
        if (NM.Audio) NM.Audio.playSlam();
        if (cb.onSlamLand) {
          cb.onSlamLand(
            this.x + this.w * 0.5,
            this.y + this.h,
            this.getSlamRadius(),
            this.getSlamVertRange()
          );
        }
      } else if (this.slamState === 'windup') {
        this.slamState = 'none';
      } else if (preLandVy > 220) {
        var impact = clamp(preLandVy / 660, 0.35, 1.0);
        this.triggerSquash(1 + 0.28 * impact, 1 - 0.26 * impact, 20 * impact);
        if (cb.onDust) cb.onDust(this.x + this.w * 0.5, this.y + this.h, 5);
      }
    } else if (this.onGround) {
      this.isJumpLaughing = false;
    }

    // 8. 弹簧检测
    this._checkSprings(level, cb);

    // 9. 跑动晃肚与待机计时
    if (this.onGround && Math.abs(this.vx) > 18) {
      this.idleTimer = 0;
      this.runCycle += (Math.abs(this.vx) / 27) * dt;
      this.bellyWobbleVel += Math.sin(this.runCycle * 2.3) * 44 * dt;
    } else {
      if (this.onGround) {
        this.idleTimer += dt;
        this.runCycle = lerp(this.runCycle, 0, Math.min(1, dt * 8));
      } else {
        this.idleTimer = 0;
      }
    }

    // 10. 坠落深渊检测
    if (this.y > level.height + 90) {
      this.dead = true;
      this.isJumpLaughing = false;
      if (NM.Audio) NM.Audio.playHurt(false);
      if (cb.onFellOut) cb.onFellOut();
    }

    // 衰减残影
    for (var i = this.dashAfterimages.length - 1; i >= 0; i--) {
      this.dashAfterimages[i].alpha -= dt * 5.0;
      if (this.dashAfterimages[i].alpha <= 0) {
        this.dashAfterimages.splice(i, 1);
      }
    }

    void timeSec;
  };

  Player.prototype._recordAfterimage = function () {
    var last = this.dashAfterimages[this.dashAfterimages.length - 1];
    if (!last || Math.hypot(this.x - last.x, this.y - last.y) > 14) {
      this.dashAfterimages.push({
        x: this.x,
        y: this.y,
        facing: this.facing,
        alpha: 0.48,
        isSlam: this.slamState === 'diving'
      });
      if (this.dashAfterimages.length > 5) this.dashAfterimages.shift();
    }
  };

  Player.prototype._updateVisualSpring = function (dt) {
    this.scaleX = lerp(this.scaleX, 1, Math.min(1, dt * 12.5));
    this.scaleY = lerp(this.scaleY, 1, Math.min(1, dt * 12.5));

    // 果冻肚腩二阶弹簧阻尼系统
    var stiffness = 120;
    var damping = 8.2;
    var acc = -stiffness * this.bellyWobble - damping * this.bellyWobbleVel;
    this.bellyWobbleVel += acc * dt;
    this.bellyWobble += this.bellyWobbleVel * dt;
    this.bellyWobble = clamp(this.bellyWobble, -1.35, 1.35);

    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      if (this.isBlinking) {
        this.isBlinking = false;
        this.blinkTimer = 2.2 + Math.random() * 2.6;
      } else {
        this.isBlinking = true;
        this.blinkTimer = 0.12;
      }
    }

    if (this.exprTimer > 0) {
      this.exprTimer -= dt;
      if (this.exprTimer <= 0 && !this.dead && !this.winLock) {
        this.expression = 'normal';
      }
    }
  };

  Player.prototype._moveAndCollideX = function (dt, level, cb) {
    var ts = level.tileSize;
    this.x += this.vx * dt;

    var minRow = Math.floor((this.y + 4) / ts);
    var maxRow = Math.floor((this.y + this.h - 6) / ts);
    if (maxRow < minRow) maxRow = minRow;

    if (this.vx > 0) {
      var rightCol = Math.floor((this.x + this.w) / ts);
      var hitSolid = false;
      for (var r = minRow; r <= maxRow; r++) {
        if (!level.isSolid(rightCol, r)) continue;
        var tile = level.getTile(rightCol, r);
        if (this.isDashing() && tile && tile.type === 'cracked' && cb.onHitBlock) {
          var broken = cb.onHitBlock(rightCol, r, 'side');
          if (broken) {
            this.triggerSquash(0.84, 1.18, -22);
            continue;
          }
        }
        hitSolid = true;
        if (this.isDashing() && tile && tile.type === 'qblock' && cb.onHitBlock) {
          cb.onHitBlock(rightCol, r, 'side');
        }
      }
      if (hitSolid) {
        this.x = rightCol * ts - this.w - 0.05;
        if (this.isDashing()) {
          this.dashTimer = 0;
          this.vx = -120;
          if (this.vy < -140) this.vy = -140;
          this.triggerSquash(0.76, 1.24, -26);
          if (NM.Audio) NM.Audio.playDuang(0.95);
        } else {
          this.vx = 0;
        }
      }
    } else if (this.vx < 0) {
      var leftCol = Math.floor(this.x / ts);
      var hitSolidL = false;
      for (var r2 = minRow; r2 <= maxRow; r2++) {
        if (!level.isSolid(leftCol, r2)) continue;
        var tileL = level.getTile(leftCol, r2);
        if (this.isDashing() && tileL && tileL.type === 'cracked' && cb.onHitBlock) {
          var brokenL = cb.onHitBlock(leftCol, r2, 'side');
          if (brokenL) {
            this.triggerSquash(0.84, 1.18, 22);
            continue;
          }
        }
        hitSolidL = true;
        if (this.isDashing() && tileL && tileL.type === 'qblock' && cb.onHitBlock) {
          cb.onHitBlock(leftCol, r2, 'side');
        }
      }
      if (hitSolidL) {
        this.x = (leftCol + 1) * ts + 0.05;
        if (this.isDashing()) {
          this.dashTimer = 0;
          this.vx = 120;
          if (this.vy < -140) this.vy = -140;
          this.triggerSquash(0.76, 1.24, 26);
          if (NM.Audio) NM.Audio.playDuang(0.95);
        } else {
          this.vx = 0;
        }
      }
    }

    if (this.x < 0) {
      this.x = 0;
      this.vx = 0;
    } else if (this.x + this.w > level.width) {
      this.x = level.width - this.w;
      this.vx = 0;
    }
  };

  Player.prototype._moveAndCollideY = function (dt, level, cb) {
    var ts = level.tileSize;
    var prevBottom = this.y + this.h;
    this.y += this.vy * dt;
    this.onGround = false;
    this.standingPlatform = null;

    var minCol = Math.floor((this.x + 5) / ts);
    var maxCol = Math.floor((this.x + this.w - 5) / ts);
    if (maxCol < minCol) {
      var midCol = Math.floor((this.x + this.w * 0.5) / ts);
      minCol = midCol;
      maxCol = midCol;
    }

    if (this.vy >= 0) {
      var bottomRow = Math.floor((this.y + this.h) / ts);
      var hitFloor = false;
      for (var c = minCol; c <= maxCol; c++) {
        if (level.isSolid(c, bottomRow)) {
          hitFloor = true;
          break;
        }
      }
      if (hitFloor) {
        this.y = bottomRow * ts - this.h - 0.05;
        this.vy = 0;
        this.onGround = true;
      }

      if (!this.onGround && level.movingPlatforms) {
        var curBottom = this.y + this.h;
        for (var i = 0; i < level.movingPlatforms.length; i++) {
          var p = level.movingPlatforms[i];
          var overlapX = this.x + this.w - 4 > p.x && this.x + 4 < p.x + p.w;
          if (overlapX && prevBottom <= p.prevY + 12 && curBottom >= p.y) {
            this.y = p.y - this.h - 0.05;
            this.vy = 0;
            this.onGround = true;
            this.standingPlatform = p;
            break;
          }
        }
      }
    } else if (this.vy < 0) {
      var topRow = Math.floor(this.y / ts);
      var hitCols = [];
      for (var c2 = minCol; c2 <= maxCol; c2++) {
        if (level.isSolid(c2, topRow)) {
          hitCols.push(c2);
        }
      }
      if (hitCols.length > 0) {
        if (hitCols.length === 1 && !this.isDashing() && this.slamState === 'none') {
          var onlyCol = hitCols[0];
          var tileLeft = onlyCol * ts;
          var tileRight = tileLeft + ts;
          var penRight = this.x + this.w - tileLeft;
          var penLeft = tileRight - this.x;
          if (penRight > 0 && penRight <= 9 && !level.isSolid(onlyCol - 1, topRow)) {
            this.x = tileLeft - this.w - 0.05;
            return;
          }
          if (penLeft > 0 && penLeft <= 9 && !level.isSolid(onlyCol + 1, topRow)) {
            this.x = tileRight + 0.05;
            return;
          }
        }

        this.y = (topRow + 1) * ts + 0.05;
        this.vy = 35;
        this.triggerSquash(1.18, 0.84, 15);

        var centerX = this.x + this.w * 0.5;
        var bestCol = hitCols[0];
        var bestDist = Infinity;
        for (var k = 0; k < hitCols.length; k++) {
          var dist = Math.abs((hitCols[k] + 0.5) * ts - centerX);
          if (dist < bestDist) {
            bestDist = dist;
            bestCol = hitCols[k];
          }
        }
        if (cb.onHitBlock) {
          cb.onHitBlock(bestCol, topRow, 'bottom');
        }
      }
    }
  };

  Player.prototype._nudgeOutOfSolidSeams = function (level) {
    var ts = level.tileSize;
    var footRow = Math.floor((this.y + this.h + 1) / ts);
    var minC = Math.floor((this.x + 2) / ts);
    var maxC = Math.floor((this.x + this.w - 2) / ts);
    for (var c = minC; c <= maxC; c++) {
      if (level.isSolid(c, footRow) && this.y + this.h >= footRow * ts - 1 && this.vy >= 0) {
        this.y = footRow * ts - this.h - 0.05;
        this.vy = 0;
        this.onGround = true;
        break;
      }
    }
  };

  Player.prototype._smashBlocksUnderSlam = function (level, cb) {
    if (!cb.onHitBlock) return;
    var ts = level.tileSize;
    var belowRow = Math.floor((this.y + this.h + 6) / ts);
    var minCol = Math.floor((this.x - 4) / ts);
    var maxCol = Math.floor((this.x + this.w + 4) / ts);
    for (var c = minCol; c <= maxCol; c++) {
      var t = level.getTile(c, belowRow);
      if (t && (t.type === 'cracked' || t.type === 'brick' || t.type === 'qblock')) {
        cb.onHitBlock(c, belowRow, 'top');
      }
    }
  };

  Player.prototype._checkSprings = function (level, cb) {
    if (this.vy < -60) return;
    var ts = level.tileSize;
    var minCol = Math.floor((this.x + 4) / ts);
    var maxCol = Math.floor((this.x + this.w - 4) / ts);
    var footRow = Math.floor((this.y + this.h - 2) / ts);

    for (var c = minCol; c <= maxCol; c++) {
      var t = level.getTile(c, footRow);
      if (t && t.type === 'spring') {
        var springTop = footRow * ts + 10;
        if (this.y + this.h >= springTop) {
          this.y = springTop - this.h;
          level.triggerSpring(c, footRow);
          this.bounce(SPRING_SPEED, 0.88);
          if (cb.onSpringBounce) cb.onSpringBounce((c + 0.5) * ts, springTop);
          return;
        }
      }
    }
  };

  // =========================================================================
  // 拟 3D 无黑边哑光粘土质感 · 统一大笑奶蛙精细绘制
  // 明黄梨形身材 + 奶白大肚皮 + 深灰棕手脚 + 薄荷绿眼圈
  // 平时奔跑/站立：呆萌死鱼眼；一按跳跃空中：双手捂肚、仰头张大嘴露白牙捧腹大笑
  // =========================================================================
  Player.prototype.draw = function (ctx, camX, timeSec) {
    // 1. 冲撞/千斤坠柔和光晕残影
    for (var i = 0; i < this.dashAfterimages.length; i++) {
      var img = this.dashAfterimages[i];
      ctx.save();
      ctx.globalAlpha = img.alpha * 0.42;
      this._drawClayNaiwa(
        ctx,
        img.x + this.w * 0.5 - camX,
        img.y + this.h,
        img.facing,
        img.isSlam ? 0.82 : 1.22,
        img.isSlam ? 1.24 : 0.84,
        0,
        true,
        timeSec
      );
      ctx.restore();
    }

    // 受伤后无敌闪烁
    if (this.invulnTimer > 0 && !this.dead && Math.floor(timeSec * 16) % 2 === 0) {
      return;
    }

    var cx = this.x + this.w * 0.5 - camX;
    var footY = this.y + this.h;

    // 柔和落地接触阴影（无硬边）
    if (this.onGround && !this.dead) {
      ctx.save();
      var shadowGrad = ctx.createRadialGradient(cx, footY, 2, cx, footY, 20 * this.scaleX);
      shadowGrad.addColorStop(0, 'rgba(55, 40, 18, 0.34)');
      shadowGrad.addColorStop(0.65, 'rgba(55, 40, 18, 0.14)');
      shadowGrad.addColorStop(1, 'rgba(55, 40, 18, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.ellipse(cx, footY + 0.5, 20 * this.scaleX, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 气泡水二段跳环绕水泡
    if (this.canDoubleJump() && !this.dead) {
      this._drawBubbleAura(ctx, cx, footY - 27, timeSec, !this.airJumpUsed);
    }

    // 拟 3D 哑光粘土大笑奶蛙主体绘制
    this._drawClayNaiwa(
      ctx,
      cx,
      footY,
      this.facing,
      this.scaleX,
      this.scaleY,
      this.bellyWobble,
      false,
      timeSec
    );

    // 能量奶瓶护盾光环
    if (this.hasShield && !this.dead) {
      this._drawShieldBubble(ctx, cx, footY - 28, timeSec);
    }

    // 角色头顶简洁「撞 / 坠」冷却进度提示（双技能同时冷却时左右错开不重叠）
    if (!this.dead && !this.winLock) {
      var showDashCd = this.dashTimer <= 0 && (this.dashCooldown > 0 || this.dashReadyFlash > 0);
      var showSlamCd = this.slamState === 'none' && (this.slamCooldown > 0 || this.slamReadyFlash > 0);
      if (showDashCd && showSlamCd) {
        this._drawDashCooldownBadge(ctx, cx - 29, footY - 66, timeSec);
        this._drawSlamCooldownBadge(ctx, cx + 29, footY - 66, timeSec);
      } else if (showDashCd) {
        this._drawDashCooldownBadge(ctx, cx, footY - 66, timeSec);
      } else if (showSlamCd) {
        this._drawSlamCooldownBadge(ctx, cx, footY - 66, timeSec);
      }
    }
  };

  // 构建流线型梨形躯干路径（头肩一体、无明显脖子、下腹圆滚微垂）
  Player.prototype._tracePearTorsoPath = function (ctx, headShiftX, headShiftY, bellyPush, breath) {
    var topY = -55.5 + headShiftY;
    var hx = 1.0 + headShiftX;
    var bOut = bellyPush;
    var bBreath = breath;

    ctx.beginPath();
    ctx.moveTo(hx, topY);
    ctx.bezierCurveTo(
      hx + 6.4, topY,
      hx + 8.0, topY + 6.5,
      hx + 9.2, -41.5 + headShiftY * 0.65
    );
    ctx.bezierCurveTo(
      12.4, -36.0,
      19.2 + bOut * 0.65 + bBreath, -30.5,
      20.2 + bOut + bBreath, -21.2
    );
    ctx.bezierCurveTo(
      20.8 + bOut * 0.9, -11.5,
      14.5 + bOut * 0.45, -7.2,
      1.8, -7.8
    );
    ctx.bezierCurveTo(
      -12.5, -8.2,
      -17.8 - bOut * 0.2, -13.0,
      -16.8 - bOut * 0.15, -22.8
    );
    ctx.bezierCurveTo(
      -15.8, -32.2,
      -10.2, -37.2,
      hx - 8.2, -42.5 + headShiftY * 0.65
    );
    ctx.bezierCurveTo(
      hx - 6.8, topY + 6.2,
      hx - 6.0, topY,
      hx, topY
    );
    ctx.closePath();
  };

  Player.prototype._drawClayNaiwa = function (ctx, cx, footY, facing, sx, sy, wobble, isGhost, timeSec) {
    var running = this.onGround && Math.abs(this.vx) > 18;
    var isAirJumpLaugh =
      !this.onGround &&
      this.isJumpLaughing &&
      !this.dead &&
      this.slamState === 'none' &&
      !this.isDashing();
    var isLaughing = !this.dead && (isAirJumpLaugh || this.expression === 'laugh' || this.winLock);
    var isIdle = this.onGround && !running && !this.isDashing() && this.slamState === 'none' && !this.dead;

    var stride = running ? Math.sin(this.runCycle * 2.25) : 0;
    var strideCos = running ? Math.cos(this.runCycle * 2.25) : 1;
    var breath = isIdle ? Math.sin(timeSec * 3.2) * 1.15 : 0;
    var laughShake = isLaughing ? Math.sin(timeSec * 26) * 1.15 : 0;
    var runBob = running ? Math.abs(strideCos) * 2.6 : 0;

    // 奔跑、跳跃与捧腹大笑时果冻肚皮动态前冲与抖动
    var bellyPush =
      wobble * 4.2 +
      (this.isDashing() ? 5.2 : 0) +
      (isLaughing ? 2.2 + laughShake * 0.65 : 0);
    var headShiftX = isLaughing ? -3.6 : this.isDashing() ? 1.8 : 0;
    var headShiftY = (isLaughing ? -1.6 + laughShake * 0.55 : 0) - runBob * 0.45 - breath * 0.5;

    var bodyTilt = 0;
    if (this.isDashing()) {
      bodyTilt = clamp(0.16 + this.vy * 0.00025, 0.04, 0.24);
    } else if (this.slamState === 'diving') {
      bodyTilt = 0.05;
    } else if (isLaughing) {
      // 空中或地面捧腹大笑：微微后仰配合仰头狂笑
      bodyTilt = -0.11 + laughShake * 0.028;
    } else if (running) {
      bodyTilt = 0.09;
    } else if (!this.onGround) {
      bodyTilt = clamp(this.vy * 0.00024, -0.13, 0.13);
    }

    ctx.save();
    ctx.translate(cx, footY);
    ctx.scale(facing * sx, sy);
    ctx.rotate(bodyTilt);

    // ==================== 1. 后腿与宽大蛙脚（深灰棕渐变 #5A5036）====================
    var backLegSwing = running
      ? -stride * 0.58
      : isAirJumpLaugh
        ? -0.34 + laughShake * 0.1
        : !this.onGround
          ? -0.25
          : 0;
    var backLift = running ? Math.max(0, stride * 4.5) : !this.onGround ? 4.0 : 0;
    this._drawClayLeg(ctx, -6.5, -11.5, backLegSwing, backLift, true, isGhost);

    // ==================== 2. 后手臂（非待机、非捧腹大笑时在身侧偏后）====================
    if (!isGhost && !isIdle && !isLaughing) {
      if (this.slamState === 'diving') {
        this._drawClayArm(ctx, 9.5, -34, -2.05, 16, true);
      } else if (this.isDashing()) {
        this._drawClayArm(ctx, 11, -30, 2.55, 15, true);
      } else {
        var backArmRot = running ? 1.25 - stride * 0.72 : !this.onGround ? -0.55 : 1.3;
        this._drawClayArm(ctx, 10.5, -33, backArmRot, 16.5, true);
      }
    }

    // ==================== 3. 前腿与宽大蛙脚 ====================
    var frontLegSwing = running
      ? stride * 0.58
      : isAirJumpLaugh
        ? 0.36 - laughShake * 0.1
        : !this.onGround
          ? 0.28
          : 0;
    var frontLift = running ? Math.max(0, -stride * 4.5) : !this.onGround ? 2.5 : 0;
    this._drawClayLeg(ctx, 6.2, -11.5, frontLegSwing, frontLift, false, isGhost);

    // ==================== 4. 明黄梨形哑光粘土躯干（无任何黑线描边）====================
    ctx.save();
    this._tracePearTorsoPath(ctx, headShiftX, headShiftY, bellyPush, breath);

    if (isGhost) {
      ctx.fillStyle = '#FFE55C';
      ctx.fill();
      ctx.restore();
      ctx.restore();
      return;
    }

    // 主立体粘土光影渐变：左上受光亮明黄 #FFF39B -> 明黄 #FFE652 -> 暖黄 -> 右下背光暖橘黄 #E59E22
    var clayGrad = ctx.createRadialGradient(-9, -46, 3, 2, -24, 42);
    clayGrad.addColorStop(0, '#FFF39B');
    clayGrad.addColorStop(0.28, '#FFE652');
    clayGrad.addColorStop(0.68, '#F6C635');
    clayGrad.addColorStop(0.92, '#E59E22');
    clayGrad.addColorStop(1, '#CF8516');
    ctx.fillStyle = clayGrad;
    ctx.fill();

    // 裁切在梨形轮廓内，叠加奶白大肚皮与哑光软体立体影
    ctx.clip();

    // 4a. 右侧与下垂大肚腩底部暖橘背光阴影
    var underShadow = ctx.createRadialGradient(3, -34, 14, 3, -15, 29);
    underShadow.addColorStop(0, 'rgba(229, 158, 34, 0)');
    underShadow.addColorStop(0.7, 'rgba(229, 158, 34, 0.22)');
    underShadow.addColorStop(1, 'rgba(178, 98, 14, 0.44)');
    ctx.fillStyle = underShadow;
    ctx.fillRect(-26, -62, 58, 66);

    // 4b. 大面积柔和奶白色椭圆形大肚皮（边缘自然渐隐，无黑边）
    var bellyCx = 4.6 + bellyPush * 0.72;
    var bellyCy = -23.5 + breath * 0.45 + laughShake * 0.45;
    var bellyRx = 15.0 + Math.abs(bellyPush) * 0.16 + breath * 0.35;
    var bellyRy = 12.8 + breath * 0.25;

    ctx.save();
    ctx.translate(bellyCx, bellyCy);
    ctx.scale(1, bellyRy / bellyRx);
    var bellyGrad = ctx.createRadialGradient(-3.5, -4.5, 1.5, 0, 0, bellyRx);
    bellyGrad.addColorStop(0, '#FFFDF7');
    bellyGrad.addColorStop(0.56, '#FAF0DC');
    bellyGrad.addColorStop(0.84, '#EEDBC0');
    bellyGrad.addColorStop(0.95, 'rgba(250, 240, 220, 0.45)');
    bellyGrad.addColorStop(1, 'rgba(250, 240, 220, 0)');
    ctx.fillStyle = bellyGrad;
    ctx.beginPath();
    ctx.arc(0, 0, bellyRx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 4c. 肚皮下沿柔和立体球面暗部
    var bellyRimShade = ctx.createLinearGradient(0, -16, 0, -7);
    bellyRimShade.addColorStop(0, 'rgba(216, 134, 24, 0)');
    bellyRimShade.addColorStop(0.55, 'rgba(216, 134, 24, 0.22)');
    bellyRimShade.addColorStop(1, 'rgba(168, 92, 12, 0.42)');
    ctx.fillStyle = bellyRimShade;
    ctx.fillRect(-22, -16, 52, 12);

    // 4d. 左上角粉糯哑光粘土柔光
    var softHi = ctx.createRadialGradient(-7.5, -44 + headShiftY, 1, -6, -42 + headShiftY, 14);
    softHi.addColorStop(0, 'rgba(255, 254, 228, 0.54)');
    softHi.addColorStop(1, 'rgba(255, 254, 228, 0)');
    ctx.fillStyle = softHi;
    ctx.beginPath();
    ctx.arc(-6, -42 + headShiftY, 14, 0, Math.PI * 2);
    ctx.fill();

    // 4e. 手臂抱胸或双手捂肚时投射到奶白肚皮上的柔和环境遮蔽影
    if (isIdle && !isLaughing) {
      var armAO = ctx.createRadialGradient(3, -25.5 + breath * 0.4, 2, 3, -25.5 + breath * 0.4, 14);
      armAO.addColorStop(0, 'rgba(130, 82, 22, 0.24)');
      armAO.addColorStop(1, 'rgba(130, 82, 22, 0)');
      ctx.fillStyle = armAO;
      ctx.beginPath();
      ctx.ellipse(3, -25.5 + breath * 0.4, 14, 5.5, 0.08, 0, Math.PI * 2);
      ctx.fill();
    } else if (isLaughing && !this.isDashing()) {
      var clutchAO = ctx.createRadialGradient(4.5 + bellyPush * 0.55, -22.5, 2, 4.5 + bellyPush * 0.55, -22.5, 13.5);
      clutchAO.addColorStop(0, 'rgba(130, 82, 22, 0.24)');
      clutchAO.addColorStop(1, 'rgba(130, 82, 22, 0)');
      ctx.fillStyle = clutchAO;
      ctx.beginPath();
      ctx.ellipse(4.5 + bellyPush * 0.55, -22.5, 13.5, 6.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore(); // 结束躯干 clip

    // ==================== 5. 头部五官（平时呆萌死鱼眼 / 跳跃仰头张大嘴露白牙大笑）====================
    this._drawClayFace(ctx, headShiftX, headShiftY, isLaughing, laughShake, timeSec);

    // ==================== 6. 前手臂与深灰棕圆润手掌 (#5A5036) ====================
    if (isLaughing && !this.isDashing()) {
      // 跳跃/捧腹大笑：双手捂住奶白大肚皮上下颤动
      this._drawBellyClutchArm(
        ctx,
        13.5 + bellyPush * 0.55,
        -29.5 + laughShake * 0.65,
        10.2 + bellyPush * 0.72,
        -22.5 + laughShake * 0.85,
        true
      );
      this._drawBellyClutchArm(
        ctx,
        -11.5,
        -31.5 + laughShake * 0.55,
        2.0 + bellyPush * 0.58,
        -21.5 - laughShake * 0.65,
        false
      );
    } else if (isIdle) {
      // 站立待机：呆萌双手抱胸搭在奶白大肚皮上
      this._drawCrossedArms(ctx, bellyPush, breath);
    } else if (this.slamState === 'diving') {
      // 千斤坠：前手高举
      this._drawClayArm(ctx, -11.5, -33, -1.75, 17, false);
    } else if (this.isDashing()) {
      // 大肚冲撞：双手后收，挺起奶白大肚腩冲锋
      this._drawClayArm(ctx, -11.5, -30, 2.35, 16, false);
      ctx.save();
      var waveGrad = ctx.createLinearGradient(16, -24, 29, -24);
      waveGrad.addColorStop(0, 'rgba(255, 250, 200, 0)');
      waveGrad.addColorStop(0.5, 'rgba(255, 246, 176, 0.85)');
      waveGrad.addColorStop(1, 'rgba(255, 250, 200, 0)');
      ctx.strokeStyle = waveGrad;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(16 + bellyPush * 0.6, -23, 15, -0.78, 0.78);
      ctx.stroke();
      ctx.restore();
    } else {
      // 奔跑 / 普通下落：肉嘟嘟手臂自然摆动
      var frontArmRot = running ? 1.38 + stride * 0.78 : !this.onGround ? -0.35 : 1.45;
      this._drawClayArm(ctx, -11.5, -32.5, frontArmRot, 17.5, false);
    }

    ctx.restore();
  };

  // 绘制拟 3D 粘土五官：
  // 常态 = 微凸薄荷绿眼圈 + 半耷拉眼皮呆萌死鱼眼 + 小扁嘴
  // 跳跃大笑 = 仰头 + 薄荷绿笑眯眼 + 张大嘴露整齐小白牙与粉红舌头
  Player.prototype._drawClayFace = function (ctx, headShiftX, headShiftY, isLaughing, laughShake, timeSec) {
    var baseX = 1.0 + headShiftX;
    var baseY = -46.8 + headShiftY;

    ctx.save();
    ctx.translate(baseX, baseY);

    if (isLaughing) {
      // 仰头张大嘴捧腹大笑神态
      ctx.rotate(-0.36 + laughShake * 0.045);

      // 薄荷绿眼泡 + 弯弯笑眯眼
      this._drawLaughSquintEye(ctx, -2.6, -4.4, 1.02);
      this._drawLaughSquintEye(ctx, 6.2, -4.8, 0.94);

      var mx = 3.2;
      var my = 1.3;

      // 嘴周柔和粘土隆起阴影视感
      var lipShade = ctx.createRadialGradient(mx, my + 0.6, 3, mx, my + 0.6, 10.2);
      lipShade.addColorStop(0, 'rgba(186, 112, 18, 0.42)');
      lipShade.addColorStop(1, 'rgba(186, 112, 18, 0)');
      ctx.fillStyle = lipShade;
      ctx.beginPath();
      ctx.ellipse(mx, my + 0.6, 9.8, 8.2, 0.08, 0, Math.PI * 2);
      ctx.fill();

      // 张大嘴口腔轮廓（深红褐渐变，无黑边）
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(mx - 7.0, my - 2.9);
      ctx.quadraticCurveTo(mx + 0.5, my - 5.6, mx + 7.4, my - 1.8);
      ctx.bezierCurveTo(mx + 7.6, my + 6.2, mx - 5.6, my + 7.0, mx - 7.0, my - 2.9);
      ctx.closePath();

      var mouthGrad = ctx.createRadialGradient(mx + 0.5, my - 0.4, 1, mx, my + 1.2, 8.6);
      mouthGrad.addColorStop(0, '#5E1A22');
      mouthGrad.addColorStop(0.6, '#380B11');
      mouthGrad.addColorStop(1, '#1E0407');
      ctx.fillStyle = mouthGrad;
      ctx.fill();
      ctx.clip();

      // 标志性醒目洁白上排大白牙
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(mx - 6.6, my - 2.8);
      ctx.quadraticCurveTo(mx + 0.5, my - 5.3, mx + 7.2, my - 1.8);
      ctx.quadraticCurveTo(mx + 0.5, my - 0.6, mx - 6.6, my - 2.8);
      ctx.closePath();
      ctx.fill();

      // 微微露出的粉红舌头
      var tongueGrad = ctx.createRadialGradient(mx + 0.2, my + 3.4, 0.5, mx, my + 4.4, 5.5);
      tongueGrad.addColorStop(0, '#EE7B89');
      tongueGrad.addColorStop(1, '#A32D3E');
      ctx.fillStyle = tongueGrad;
      ctx.beginPath();
      ctx.ellipse(mx + 0.4, my + 4.8, 5.0, 3.2, 0.06, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      ctx.restore();
      return;
    }

    // 平时奔跑/站立：头顶两侧微凸薄荷绿眼圈 + 呆萌死鱼眼
    this._drawMintClayEye(ctx, 6.4, -1.6, 3.9, 4.3);
    this._drawMintClayEye(ctx, -1.8, -1.2, 4.4, 4.7);

    // 嘴巴绘制（柔和暗棕微影，无生硬黑线）
    var mouthX = 3.2;
    var mouthY = 4.6;

    if (this.expression === 'hurt' || this.dead) {
      var oGrad = ctx.createRadialGradient(mouthX, mouthY, 0.5, mouthX, mouthY, 3.4);
      oGrad.addColorStop(0, '#5c1e24');
      oGrad.addColorStop(1, '#2b0b0e');
      ctx.fillStyle = oGrad;
      ctx.beginPath();
      ctx.ellipse(mouthX, mouthY + 0.5, 2.8, 3.3, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.expression === 'slam') {
      ctx.strokeStyle = 'rgba(72, 54, 24, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(mouthX - 3.6, mouthY + 0.4);
      ctx.quadraticCurveTo(mouthX, mouthY - 1.2, mouthX + 3.8, mouthY + 0.4);
      ctx.stroke();
    } else {
      // 呆萌小扁嘴 + 下唇极浅粘土凹陷阴影
      var chinShade = ctx.createRadialGradient(mouthX, mouthY + 1.4, 0.5, mouthX, mouthY + 1.4, 4.8);
      chinShade.addColorStop(0, 'rgba(176, 118, 22, 0.34)');
      chinShade.addColorStop(1, 'rgba(176, 118, 22, 0)');
      ctx.fillStyle = chinShade;
      ctx.beginPath();
      ctx.ellipse(mouthX, mouthY + 1.5, 5.2, 2.0, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(74, 58, 28, 0.82)';
      ctx.lineWidth = 1.45;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(mouthX - 4.0, mouthY);
      ctx.quadraticCurveTo(mouthX, mouthY + 0.9, mouthX + 4.1, mouthY - 0.1);
      ctx.stroke();
    }

    ctx.restore();
    void timeSec;
  };

  // 微凸薄荷绿眼圈 (#89CCA0) + 呆萌死鱼眼（半耷拉哑光上眼皮 + 大黑眼珠 + 白高光）
  Player.prototype._drawMintClayEye = function (ctx, x, y, rx, ry) {
    ctx.save();
    ctx.translate(x, y);

    // 眼窝周围柔和粘土嵌入影
    var socketShade = ctx.createRadialGradient(0.4, 0.8, rx * 0.5, 0.4, 0.8, rx * 1.38);
    socketShade.addColorStop(0, 'rgba(166, 112, 22, 0.32)');
    socketShade.addColorStop(1, 'rgba(166, 112, 22, 0)');
    ctx.fillStyle = socketShade;
    ctx.beginPath();
    ctx.ellipse(0.4, 0.8, rx * 1.32, ry * 1.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // 薄荷绿立体眼圈 (#89CCA0)
    var mintGrad = ctx.createRadialGradient(-rx * 0.32, -ry * 0.35, 0.5, 0, 0, ry * 1.15);
    mintGrad.addColorStop(0, '#B5E9C7');
    mintGrad.addColorStop(0.55, '#89CCA0');
    mintGrad.addColorStop(1, '#5D9B74');
    ctx.fillStyle = mintGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    if (this.isBlinking && !this.dead) {
      ctx.strokeStyle = 'rgba(42, 54, 40, 0.82)';
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-rx * 0.6, 0.3);
      ctx.quadraticCurveTo(0, 1.3, rx * 0.6, 0.3);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (this.dead) {
      ctx.strokeStyle = '#24221d';
      ctx.lineWidth = 1.7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-2.1, -2.1);
      ctx.lineTo(2.1, 2.1);
      ctx.moveTo(2.1, -2.1);
      ctx.lineTo(-2.1, 2.1);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // 裁切在薄荷绿眼圈内绘制黑眼珠与呆萌半垂死鱼眼眼皮
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();

    // 大黑眼珠（略微偏下营造呆萌放空感）
    var lookX = 0.65;
    var lookY = this.slamState === 'diving' ? 1.1 : 0.45;
    var pupilR = rx * 0.58;
    var pupilGrad = ctx.createRadialGradient(lookX - 0.5, lookY - 0.5, 0.2, lookX, lookY, pupilR);
    pupilGrad.addColorStop(0, '#2c2c2c');
    pupilGrad.addColorStop(0.45, '#111111');
    pupilGrad.addColorStop(1, '#050505');
    ctx.fillStyle = pupilGrad;
    ctx.beginPath();
    ctx.ellipse(lookX, lookY, pupilR, pupilR * 1.04, 0, 0, Math.PI * 2);
    ctx.fill();

    // 干净的小白点高光
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(lookX - pupilR * 0.3, lookY + pupilR * 0.05, Math.max(0.8, pupilR * 0.26), 0, Math.PI * 2);
    ctx.fill();

    // 呆萌死鱼眼核心：半耷拉哑光薄荷绿上眼皮（平滑遮住眼球上方约 36%，无生硬黑线）
    var lidBottomY = -ry * 0.14;
    var lidGrad = ctx.createLinearGradient(0, -ry, 0, lidBottomY + 0.8);
    lidGrad.addColorStop(0, '#B5E9C7');
    lidGrad.addColorStop(0.68, '#89CCA0');
    lidGrad.addColorStop(1, '#68A97F');
    ctx.fillStyle = lidGrad;
    ctx.beginPath();
    ctx.rect(-rx - 1, -ry - 1, rx * 2 + 2, ry + lidBottomY + 1);
    ctx.fill();

    // 上眼皮下沿极柔和的阴影线，清晰勾勒出死鱼眼水平眼睑
    ctx.strokeStyle = 'rgba(46, 84, 58, 0.58)';
    ctx.lineWidth = 1.15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-rx * 0.92, lidBottomY);
    ctx.quadraticCurveTo(0, lidBottomY + 0.55, rx * 0.92, lidBottomY);
    ctx.stroke();

    ctx.restore();
    ctx.restore();
  };

  // 大笑时弯成月牙的眯缝笑眼（保留淡薄荷绿眼泡）
  Player.prototype._drawLaughSquintEye = function (ctx, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    var lidGlow = ctx.createRadialGradient(-0.8, -0.5, 0.4, 0, 0.6, 4.2);
    lidGlow.addColorStop(0, 'rgba(181, 233, 199, 0.85)');
    lidGlow.addColorStop(0.65, 'rgba(137, 204, 160, 0.72)');
    lidGlow.addColorStop(1, 'rgba(93, 155, 116, 0.15)');
    ctx.fillStyle = lidGlow;
    ctx.beginPath();
    ctx.ellipse(0, 0.8, 4.0, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(54, 42, 20, 0.88)';
    ctx.lineWidth = 1.75;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3.4, 0.9);
    ctx.quadraticCurveTo(0, -2.1, 3.4, 0.9);
    ctx.stroke();

    ctx.restore();
  };

  // 待机双手抱胸（双臂交叉搭在奶白大肚皮上，手指末端深灰棕渐变 #5A5036）
  Player.prototype._drawCrossedArms = function (ctx, bellyPush, breath) {
    var cy = -28.5 + breath * 0.45;
    var bx = bellyPush * 0.5;

    // 1. 下层交叠手臂
    ctx.save();
    var backGrad = ctx.createLinearGradient(15 + bx, cy, -5 + bx, cy + 2);
    backGrad.addColorStop(0, '#FFE652');
    backGrad.addColorStop(0.55, '#F0B62B');
    backGrad.addColorStop(0.82, '#8F7B48');
    backGrad.addColorStop(1, '#5A5036');

    ctx.strokeStyle = backGrad;
    ctx.lineWidth = 7.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(13.5 + bx, cy - 3.0);
    ctx.quadraticCurveTo(16.5 + bx, cy + 4.0, -2.0 + bx, cy + 1.2);
    ctx.stroke();

    this._drawFingerCluster(ctx, -3.2 + bx, cy + 0.8, Math.PI + 0.15, 0.92);
    ctx.restore();

    // 两臂交叉处柔和接触阴影
    ctx.save();
    ctx.fillStyle = 'rgba(130, 82, 20, 0.24)';
    ctx.beginPath();
    ctx.ellipse(3.5 + bx, cy + 2.6, 8.5, 2.8, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. 上层前手臂
    ctx.save();
    var frontGrad = ctx.createLinearGradient(-12, cy - 2, 13.5 + bx, cy - 0.5);
    frontGrad.addColorStop(0, '#FFE652');
    frontGrad.addColorStop(0.52, '#F7C93B');
    frontGrad.addColorStop(0.76, '#A38B4E');
    frontGrad.addColorStop(1, '#5A5036');

    ctx.strokeStyle = frontGrad;
    ctx.lineWidth = 8.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-11.5, cy - 4.2);
    ctx.quadraticCurveTo(-15.0, cy + 4.8, 11.2 + bx, cy - 0.4);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 250, 205, 0.42)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-10.5, cy - 3.6);
    ctx.quadraticCurveTo(-11.0, cy + 1.8, 4.5 + bx, cy - 1.8);
    ctx.stroke();

    this._drawFingerCluster(ctx, 11.8 + bx, cy - 0.6, -0.18, 1.0);
    ctx.restore();
  };

  // 捧腹大笑时弯曲捂住奶白大肚皮的手臂（末端深灰棕渐变 + 圆润 3 指）
  Player.prototype._drawBellyClutchArm = function (ctx, sx, sy, hx, hy, isFar) {
    ctx.save();
    var midX = isFar ? sx + 4.5 : sx - 5.5;
    var midY = (sy + hy) * 0.5 + 3.2;

    var grad = ctx.createLinearGradient(sx, sy, hx, hy);
    grad.addColorStop(0, isFar ? '#F4C133' : '#FFE652');
    grad.addColorStop(0.55, isFar ? '#E69F24' : '#F2BC2E');
    grad.addColorStop(0.82, '#8A7647');
    grad.addColorStop(1, '#5A5036');

    ctx.strokeStyle = grad;
    ctx.lineWidth = isFar ? 6.8 : 7.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(midX, midY, hx, hy);
    ctx.stroke();

    var angle = Math.atan2(hy - midY, hx - midX);
    this._drawFingerCluster(ctx, hx, hy, angle, isFar ? 0.9 : 1.04);
    ctx.restore();
  };

  // 奔跑 / 下落 / 千斤坠自由摆动粘土手臂（末端深灰棕渐变 #5A5036 + 圆润 3 指）
  Player.prototype._drawClayArm = function (ctx, sx, sy, angle, len, isFar) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);

    var grad = ctx.createLinearGradient(0, -3, len + 2, 3);
    grad.addColorStop(0, isFar ? '#EDB42A' : '#FFE652');
    grad.addColorStop(0.52, isFar ? '#D9941E' : '#F5C435');
    grad.addColorStop(0.78, '#877445');
    grad.addColorStop(1, '#5A5036');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -4.2);
    ctx.quadraticCurveTo(len * 0.5, -4.6, len, -3.1);
    ctx.arc(len, 0, 3.1, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.quadraticCurveTo(len * 0.5, 4.6, 0, 4.2);
    ctx.arc(0, 0, 4.2, Math.PI * 0.5, -Math.PI * 0.5);
    ctx.closePath();
    ctx.fill();

    if (!isFar) {
      ctx.fillStyle = 'rgba(255, 252, 210, 0.34)';
      ctx.beginPath();
      ctx.ellipse(len * 0.35, -1.8, len * 0.32, 1.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    this._drawFingerCluster(ctx, len + 0.5, 0, 0, isFar ? 0.88 : 0.96);
    ctx.restore();
  };

  // 圆润 3 指立体手掌细节（深灰棕色渐变 #5A5036，无黑线描边）
  Player.prototype._drawFingerCluster = function (ctx, x, y, rot, scale) {
    var sc = scale || 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(sc, sc);

    var offsets = [
      { fx: 2.0, fy: -2.3, r: 1.55, a: -0.25 },
      { fx: 3.1, fy: 0.0, r: 1.6, a: 0 },
      { fx: 2.0, fy: 2.3, r: 1.5, a: 0.25 }
    ];

    for (var i = 0; i < offsets.length; i++) {
      var f = offsets[i];
      ctx.save();
      ctx.translate(f.fx, f.fy);
      ctx.rotate(f.a);
      var fGrad = ctx.createRadialGradient(-0.8, -0.6, 0.2, 0.4, 0.2, 3.0);
      fGrad.addColorStop(0, '#786B49');
      fGrad.addColorStop(0.55, '#5A5036');
      fGrad.addColorStop(1, '#3E3624');
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 2.7, f.r, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  };

  // 粘土渐变腿 + 宽大蛙脚掌（深灰棕渐变 #5A5036 + 圆润脚趾）
  Player.prototype._drawClayLeg = function (ctx, hipX, hipY, swingRad, liftY, isFar, isGhost) {
    ctx.save();
    ctx.translate(hipX, hipY - liftY);
    ctx.rotate(swingRad);

    var legH = 10.5;
    var legGrad = ctx.createLinearGradient(0, -2, 1, legH + 2);
    if (isGhost) {
      legGrad.addColorStop(0, '#FFE652');
      legGrad.addColorStop(1, '#E69F24');
    } else if (isFar) {
      legGrad.addColorStop(0, '#E09B22');
      legGrad.addColorStop(0.6, '#C8851A');
      legGrad.addColorStop(1, '#6E5F3D');
    } else {
      legGrad.addColorStop(0, '#F7C93B');
      legGrad.addColorStop(0.58, '#E69F24');
      legGrad.addColorStop(1, '#786843');
    }

    ctx.fillStyle = legGrad;
    ctx.beginPath();
    ctx.moveTo(-5.4, -2.5);
    ctx.quadraticCurveTo(-4.8, legH * 0.55, -2.8, legH);
    ctx.lineTo(3.2, legH);
    ctx.quadraticCurveTo(5.2, legH * 0.55, 5.4, -2.5);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.translate(2.6, legH - 0.8);
    ctx.rotate(-swingRad * 0.65);

    var footGrad = ctx.createLinearGradient(-4, -3, 8.5, 2.5);
    if (isGhost) {
      footGrad.addColorStop(0, '#FFE652');
      footGrad.addColorStop(1, '#E69F24');
    } else {
      footGrad.addColorStop(0, isFar ? '#B8842E' : '#D99E2C');
      footGrad.addColorStop(0.38, '#7A6B46');
      footGrad.addColorStop(0.78, '#5A5036');
      footGrad.addColorStop(1, '#413926');
    }

    ctx.fillStyle = footGrad;
    ctx.beginPath();
    ctx.ellipse(1.2, 0.2, 8.2, 3.1, 0.03, 0, Math.PI * 2);
    ctx.fill();

    if (!isGhost) {
      var toes = [
        { tx: 7.4, ty: -1.1, rx: 2.3, ry: 1.35 },
        { tx: 8.6, ty: 0.3, rx: 2.4, ry: 1.35 },
        { tx: 6.9, ty: 1.5, rx: 2.1, ry: 1.2 }
      ];
      for (var i = 0; i < toes.length; i++) {
        var t = toes[i];
        var tGrad = ctx.createRadialGradient(t.tx - 0.6, t.ty - 0.5, 0.2, t.tx, t.ty, t.rx * 1.1);
        tGrad.addColorStop(0, '#726546');
        tGrad.addColorStop(0.65, '#5A5036');
        tGrad.addColorStop(1, '#3D3523');
        ctx.fillStyle = tGrad;
        ctx.beginPath();
        ctx.ellipse(t.tx, t.ty, t.rx, t.ry, 0.05, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
    ctx.restore();
  };

  // 能量奶瓶护盾视觉光环
  Player.prototype._drawShieldBubble = function (ctx, cx, cy, t) {
    var pulse = 0.5 + 0.5 * Math.sin(t * 6.5);
    ctx.save();
    var sGrad = ctx.createRadialGradient(cx - 8, cy - 10, 4, cx, cy, 33 + pulse * 2.5);
    sGrad.addColorStop(0, 'rgba(255, 254, 240, 0.24)');
    sGrad.addColorStop(0.72, 'rgba(137, 204, 160, 0.12)');
    sGrad.addColorStop(1, 'rgba(137, 204, 160, 0.58)');
    ctx.fillStyle = sGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 33 + pulse * 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, 28, -2.35, -1.55);
    ctx.stroke();
    ctx.restore();
  };

  // 气泡水二段跳环绕水泡
  Player.prototype._drawBubbleAura = function (ctx, cx, cy, t, ready) {
    ctx.save();
    for (var i = 0; i < 3; i++) {
      var a = t * 2.8 + (i * Math.PI * 2) / 3;
      var bx = cx + Math.cos(a) * 28;
      var by = cy + Math.sin(a) * 20;
      var r = ready ? 4.6 : 2.8;
      var bGrad = ctx.createRadialGradient(bx - 1.2, by - 1.2, 0.4, bx, by, r);
      bGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      bGrad.addColorStop(0.55, ready ? 'rgba(125, 211, 252, 0.65)' : 'rgba(148, 163, 184, 0.35)');
      bGrad.addColorStop(1, ready ? 'rgba(56, 189, 248, 0.22)' : 'rgba(148, 163, 184, 0.12)');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  // 通用头顶技能冷却微胶囊（冷却中显示环形进度+技能简称与剩余秒数，转好时短暂闪烁提示）
  Player.prototype._drawSkillCooldownBadge = function (ctx, cx, y, timeSec, opts) {
    ctx.save();

    if (opts.cooldown > 0) {
      var progress = opts.progress;
      var blocked = opts.blockedFlash > 0;
      var shakeX = blocked ? Math.sin(timeSec * 58) * 2.4 : 0;
      var bw = 54;
      var bh = 16;
      var bx = cx - bw * 0.5 + shakeX;
      var by = y - bh * 0.5;

      traceRoundRect(ctx, bx, by, bw, bh, 8);
      ctx.fillStyle = blocked ? 'rgba(92, 26, 20, 0.84)' : 'rgba(18, 30, 52, 0.74)';
      ctx.fill();
      ctx.strokeStyle = blocked ? 'rgba(255, 118, 92, 0.92)' : opts.borderColor;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // 左侧微型环形进度条
      var rx = bx + 9;
      var ry = y;
      var rr = 4.6;
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(rx, ry, rr, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * progress);
      ctx.strokeStyle = blocked ? '#ff7b5c' : opts.arcColor;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.stroke();

      // 右侧技能名 + 剩余冷却秒数
      ctx.fillStyle = blocked ? '#ffd3c4' : opts.textColor;
      ctx.font = 'bold 9px "Segoe UI", "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(opts.shortName + ' ' + opts.cooldown.toFixed(1) + 's', bx + 16.5, y + 0.5);
    } else if (opts.readyFlash > 0) {
      var alpha = clamp(opts.readyFlash / 0.55, 0, 1);
      var lift = (1 - alpha) * 8;
      ctx.globalAlpha = alpha;
      var rw = 46;
      var rh = 15;
      traceRoundRect(ctx, cx - rw * 0.5, y - lift - rh * 0.5, rw, rh, 7.5);
      ctx.fillStyle = 'rgba(22, 68, 48, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(134, 239, 172, 0.85)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.fillStyle = '#dcfce7';
      ctx.font = 'bold 9px "Segoe UI", "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(opts.shortName + ' 就绪', cx, y - lift + 0.5);
    }

    ctx.restore();
  };

  // 角色头顶千斤坠冷却进度微胶囊
  Player.prototype._drawSlamCooldownBadge = function (ctx, cx, y, timeSec) {
    this._drawSkillCooldownBadge(ctx, cx, y, timeSec, {
      shortName: '坠',
      cooldown: this.slamCooldown,
      progress: this.getSlamCooldownProgress(),
      blockedFlash: this.slamBlockedFlash,
      readyFlash: this.slamReadyFlash,
      borderColor: 'rgba(255, 176, 84, 0.58)',
      arcColor: '#ff9f43',
      textColor: '#fff7e6'
    });
  };

  // 角色头顶斜上方冲撞冷却进度微胶囊（与千斤坠视觉一致）
  Player.prototype._drawDashCooldownBadge = function (ctx, cx, y, timeSec) {
    this._drawSkillCooldownBadge(ctx, cx, y, timeSec, {
      shortName: '撞',
      cooldown: this.dashCooldown,
      progress: this.getDashCooldownProgress(),
      blockedFlash: this.dashBlockedFlash,
      readyFlash: this.dashReadyFlash,
      borderColor: 'rgba(136, 201, 153, 0.68)',
      arcColor: '#6ee7b7',
      textColor: '#ecfdf5'
    });
  };

  NM.Player = Player;
})(window);
