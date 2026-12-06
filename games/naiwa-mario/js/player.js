(function (global) {
  'use strict';

  var NM = (global.NaiwaMario = global.NaiwaMario || {});

  var VALID_FORMS = ['egg', 'swirl', 'crawl', 'heart'];

  var GRAVITY = 1480;
  var MAX_FALL_SPEED = 780;
  var MOVE_ACCEL = 2200;
  var AIR_ACCEL = 1780;
  var GROUND_FRICTION = 1850;
  var AIR_FRICTION = 260;
  var MAX_RUN_SPEED = 290;
  var JUMP_SPEED = 665;
  var EGG_JUMP_SPEED = 735;
  var DOUBLE_JUMP_SPEED = 595;
  var SPRING_SPEED = 840;

  var COYOTE_TIME = 0.14;
  var JUMP_BUFFER_TIME = 0.14;
  var DASH_SPEED = 560;
  var CRAWL_DASH_SPEED = 660;
  var DASH_DURATION = 0.25;
  var CRAWL_DASH_DURATION = 0.36;
  var DASH_COOLDOWN = 0.56;
  var SLAM_WINDUP = 0.09;
  var SLAM_SPEED = 960;
  var HEART_WAVE_COOLDOWN = 0.42;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function normalizeForm(form) {
    if (form && VALID_FORMS.indexOf(form) !== -1) return form;
    return 'heart';
  }

  function Player(x, y, form) {
    this.w = 28;
    this.h = 42;
    this.x = x || 72;
    this.y = y || 360;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1; // 1 = 右, -1 = 左

    this.form = normalizeForm(form);
    this.heartFireCooldown = 0;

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
    this.dashDir = 1;
    this.dashAfterimages = [];

    this.slamState = 'none'; // 'none' | 'windup' | 'diving'
    this.slamTimer = 0;

    // 状态控制
    this.invulnTimer = 0;
    this.dead = false;
    this.winLock = false;

    // 果冻形变与魔性表情动画参数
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

  Player.prototype.setForm = function (form) {
    var next = normalizeForm(form);
    var changed = this.form !== next;
    this.form = next;
    if (next === 'heart') {
      this.hasShield = true;
    }
    if (changed) {
      this.triggerSquash(1.22, 0.82, 16);
      this.expression = 'laugh';
      this.exprTimer = 0.75;
    }
  };

  Player.prototype.canDoubleJump = function () {
    return this.form === 'egg' || this.hasBubble;
  };

  Player.prototype.getSlamRadius = function () {
    return this.form === 'swirl' ? 310 : 162;
  };

  Player.prototype.getSlamVertRange = function () {
    return this.form === 'swirl' ? 150 : 94;
  };

  Player.prototype.resetAt = function (x, y, keepBuffs) {
    this.x = x;
    this.y = y - this.h - 1;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.heartFireCooldown = 0;
    this.onGround = false;
    this.standingPlatform = null;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.airJumpUsed = false;

    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.dashAfterimages = [];
    this.slamState = 'none';
    this.slamTimer = 0;

    this.invulnTimer = 1.2;
    this.dead = false;
    this.winLock = false;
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
    // 比心奶蛙（heart）开局或复活时自带护盾
    if (this.form === 'heart') {
      this.hasShield = true;
    }
  };

  Player.prototype.isDashing = function () {
    return this.dashTimer > 0;
  };

  Player.prototype.isSlamming = function () {
    return this.slamState === 'diving';
  };

  Player.prototype.triggerSquash = function (sx, sy, wobbleKick) {
    this.scaleX = sx;
    this.scaleY = sy;
    if (wobbleKick) {
      this.bellyWobbleVel += wobbleKick;
    }
  };

  // 吃到道具：触发仰头张大嘴哈哈大笑表情！
  Player.prototype.givePowerup = function (kind) {
    if (kind === 'milk') {
      this.hasShield = true;
    } else if (kind === 'bubble') {
      this.hasBubble = true;
      this.airJumpUsed = false;
    }
    this.triggerSquash(1.24, 0.8, 22);
    this.expression = 'laugh';
    this.exprTimer = 1.25;
  };

  // 踩怪或踩弹簧触发果冻 Q 弹弹起
  Player.prototype.bounce = function (upSpeed, pitchScale) {
    this.vy = -(upSpeed || 490);
    this.onGround = false;
    this.standingPlatform = null;
    this.coyoteTimer = 0;
    this.slamState = 'none';
    this.airJumpUsed = false;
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
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.heartFireCooldown > 0) this.heartFireCooldown = Math.max(0, this.heartFireCooldown - dt);

    // 站立在移动平台上时跟随平台位移
    if (this.onGround && this.standingPlatform) {
      this.x += this.standingPlatform.dx;
      this.y += this.standingPlatform.dy;
    }

    // 1. 土狼时间与跳跃预输入缓冲
    if (this.onGround) {
      this.coyoteTimer = COYOTE_TIME;
      this.airJumpUsed = false;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (input.jumpPressed) {
      this.jumpBufferTimer = JUMP_BUFFER_TIME;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // 2. 空中 S/↓ 触发肚皮千斤坠
    if (!this.onGround && this.slamState === 'none' && input.downPressed) {
      this.slamState = 'windup';
      this.slamTimer = SLAM_WINDUP;
      this.dashTimer = 0;
      this.vx *= 0.25;
      this.vy = -90;
      this.triggerSquash(1.28, 0.76, 26);
      this.expression = 'slam';
      this.exprTimer = 0.55;
      if (NM.Audio) NM.Audio.playDuang(this.form === 'swirl' ? 1.15 : 1.35);
    }

    // 3. J / Shift 触发大肚冲撞（趴地奶蛙冲刺更远更快；比心奶蛙同时向前发射爱心光波！）
    if (input.dashPressed && this.dashCooldown <= 0 && this.slamState === 'none') {
      var dir = input.left ? -1 : input.right ? 1 : this.facing;
      this.facing = dir;
      this.dashDir = dir;
      var isCrawl = this.form === 'crawl';
      this.dashTimer = isCrawl ? CRAWL_DASH_DURATION : DASH_DURATION;
      this.dashCooldown = DASH_COOLDOWN;
      this.vx = dir * (isCrawl ? CRAWL_DASH_SPEED : DASH_SPEED);
      this.vy = Math.min(this.vy, 0) * 0.2;
      this.triggerSquash(isCrawl ? 1.38 : 1.32, isCrawl ? 0.72 : 0.78, dir * 34);
      this.expression = 'laugh';
      this.exprTimer = 0.65;
      if (NM.Audio) NM.Audio.playDash();
      if (cb.onDashStart) cb.onDashStart(this.x + this.w * 0.5, this.y + this.h * 0.55, dir, this.form);

      if (this.form === 'heart' && this.heartFireCooldown <= 0 && cb.onFireHeartWave) {
        this.heartFireCooldown = HEART_WAVE_COOLDOWN;
        cb.onFireHeartWave(this.x + this.w * 0.5 + dir * 18, this.y + this.h * 0.45, dir);
      }
    }

    // 4. 移动与技能状态机（趴地奶蛙移速最快）
    var speedMult = this.form === 'crawl' ? 1.26 : this.form === 'swirl' ? 0.96 : 1.0;
    var maxRun = MAX_RUN_SPEED * speedMult;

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
      var activeDashSpeed = this.form === 'crawl' ? CRAWL_DASH_SPEED : DASH_SPEED;
      this.vx = this.dashDir * activeDashSpeed;
      this.vy = Math.min(this.vy + GRAVITY * 0.14 * dt, 150);
      this._recordAfterimage();
      if (this.dashTimer <= 0) {
        this.vx *= this.form === 'crawl' ? 0.72 : 0.55;
      }
    } else {
      var moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (moveDir !== 0) {
        this.facing = moveDir;
        var accel = (this.onGround ? MOVE_ACCEL : AIR_ACCEL) * speedMult;
        if (this.vx !== 0 && Math.sign(this.vx) !== moveDir) {
          accel *= 1.85;
        }
        this.vx += moveDir * accel * dt;
        this.vx = clamp(this.vx, -maxRun, maxRun);
      } else {
        var fric = this.onGround ? GROUND_FRICTION : AIR_FRICTION;
        if (Math.abs(this.vx) <= fric * dt) {
          this.vx = 0;
        } else {
          this.vx -= Math.sign(this.vx) * fric * dt;
        }
      }

      // 5. 跳跃与二段跳（蛋蛋奶蛙跳跃更高 + 自带二段跳；气泡水也可二段跳）
      if (this.jumpBufferTimer > 0) {
        if (this.coyoteTimer > 0) {
          var baseJump = this.form === 'egg' ? EGG_JUMP_SPEED : JUMP_SPEED;
          this.vy = -baseJump;
          this.onGround = false;
          this.standingPlatform = null;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.triggerSquash(0.76, 1.3, 20);
          if (NM.Audio) NM.Audio.playJump();
          if (cb.onDust) cb.onDust(this.x + this.w * 0.5, this.y + this.h, 6);
        } else if (this.canDoubleJump() && !this.airJumpUsed) {
          this.vy = -(this.form === 'egg' ? DOUBLE_JUMP_SPEED + 35 : DOUBLE_JUMP_SPEED);
          this.airJumpUsed = true;
          this.jumpBufferTimer = 0;
          this.triggerSquash(0.75, 1.32, 24);
          if (NM.Audio) NM.Audio.playBubbleJump();
          if (cb.onBubbleJump) cb.onBubbleJump(this.x + this.w * 0.5, this.y + this.h);
        }
      }

      // 6. 长短跳控制
      if (!input.jumpHeld && this.vy < -190) {
        this.vy *= Math.pow(0.24, dt * 7.5);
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

    // 落地果冻压扁与千斤坠震地
    if (!wasOnGround && this.onGround) {
      if (this.slamState === 'diving') {
        this.slamState = 'none';
        var isSwirl = this.form === 'swirl';
        this.triggerSquash(isSwirl ? 1.65 : 1.5, isSwirl ? 0.5 : 0.56, isSwirl ? 48 : 38);
        this._smashBlocksUnderSlam(level, cb);
        if (NM.Audio) NM.Audio.playSlam();
        if (cb.onSlamLand) {
          cb.onSlamLand(
            this.x + this.w * 0.5,
            this.y + this.h,
            this.getSlamRadius(),
            this.getSlamVertRange(),
            this.form
          );
        }
      } else if (preLandVy > 220) {
        var impact = clamp(preLandVy / 660, 0.35, 1.0);
        this.triggerSquash(1 + 0.28 * impact, 1 - 0.26 * impact, 20 * impact);
        if (cb.onDust) cb.onDust(this.x + this.w * 0.5, this.y + this.h, 5);
      }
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
        form: this.form,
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

    // 脚底离地 6px 算起，避免贴着地面砖块接缝走动时被侧面墙体误阻挡或卡住跳跃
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

    // 水平采样留出 5px 边角容差，防止砖块接缝处勾住跳不起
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
        // 顶砖时若玩家头顶仅轻微擦过砖块边角（<= 9px），自动侧向轻推顺滑绕过，避免卡死跳不起
        if (hitCols.length === 1 && !this.isDashing() && this.slamState === 'none') {
          var onlyCol = hitCols[0];
          var tileLeft = onlyCol * ts;
          var tileRight = tileLeft + ts;
          var penRight = (this.x + this.w) - tileLeft;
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

  // 接缝防卡安全网：确保砖块接缝与脚底边缘不卡住，并正确识别脚下地面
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
    var extraCol = this.form === 'swirl' ? 1 : 0;
    var minCol = Math.floor((this.x - 4) / ts) - extraCol;
    var maxCol = Math.floor((this.x + this.w + 4) / ts) + extraCol;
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
  // 拟 3D 哑光粘土质感 · 4 种形态奶蛙精细绘制（零生硬黑线描边）
  // =========================================================================
  Player.prototype.draw = function (ctx, camX, timeSec) {
    // 1. 冲撞/千斤坠柔和光晕残影
    for (var i = 0; i < this.dashAfterimages.length; i++) {
      var img = this.dashAfterimages[i];
      ctx.save();
      ctx.globalAlpha = img.alpha * 0.42;
      this._drawFormBody(
        ctx,
        img.x + this.w * 0.5 - camX,
        img.y + this.h,
        img.facing,
        img.form || this.form,
        img.isSlam ? 0.82 : 1.22,
        img.isSlam ? 1.24 : 0.84,
        0,
        true,
        timeSec
      );
      ctx.restore();
    }

    if (this.invulnTimer > 0 && !this.dead && Math.floor(timeSec * 16) % 2 === 0) {
      return;
    }

    var cx = this.x + this.w * 0.5 - camX;
    var footY = this.y + this.h;

    // 柔和落地接触阴影（无硬边）
    if (this.onGround && !this.dead) {
      ctx.save();
      var shadowR = this.form === 'crawl' ? 24 : 20;
      var shadowGrad = ctx.createRadialGradient(cx, footY, 2, cx, footY, shadowR * this.scaleX);
      shadowGrad.addColorStop(0, 'rgba(55, 40, 18, 0.34)');
      shadowGrad.addColorStop(0.65, 'rgba(55, 40, 18, 0.14)');
      shadowGrad.addColorStop(1, 'rgba(55, 40, 18, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.ellipse(cx, footY + 0.5, shadowR * this.scaleX, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 二段跳光环提示（蛋蛋奶蛙自带二段跳 或 拾取气泡水）
    if (this.canDoubleJump() && !this.dead) {
      this._drawBubbleAura(ctx, cx, footY - 24, timeSec, !this.airJumpUsed);
    }

    // 绘制当前形态（egg / swirl / crawl / heart）
    this._drawFormBody(
      ctx,
      cx,
      footY,
      this.facing,
      this.form,
      this.scaleX,
      this.scaleY,
      this.bellyWobble,
      false,
      timeSec
    );

    // 能量奶瓶护盾光环
    if (this.hasShield && !this.dead) {
      this._drawShieldBubble(ctx, cx, footY - 24, timeSec);
    }
  };

  // 哑光黄粘土通用立体光影渐变（左上受光亮黄 #FFE55C -> 右下背光暖橘黄 #E69F24）
  Player.prototype._makeClayGradient = function (ctx, x0, y0, r0, x1, y1, r1, isGhost) {
    if (isGhost) {
      return '#FFE55C';
    }
    var g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
    g.addColorStop(0, '#FFF296');
    g.addColorStop(0.28, '#FFE55C');
    g.addColorStop(0.68, '#F5C434');
    g.addColorStop(0.92, '#E69F24');
    g.addColorStop(1, '#D28816');
    return g;
  };

  // 浅米色柔和肚皮渐变（#F7E6C4，边缘渐隐无生硬边界）
  Player.prototype._drawSoftBellyPatch = function (ctx, bx, by, rx, ry) {
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(1, ry / rx);
    var grad = ctx.createRadialGradient(-rx * 0.22, -rx * 0.3, rx * 0.08, 0, 0, rx);
    grad.addColorStop(0, '#FFF9EB');
    grad.addColorStop(0.55, '#F7E6C4');
    grad.addColorStop(0.84, '#ECD4AA');
    grad.addColorStop(0.95, 'rgba(247, 230, 196, 0.45)');
    grad.addColorStop(1, 'rgba(247, 230, 196, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  Player.prototype._drawFormBody = function (ctx, cx, footY, facing, form, sx, sy, wobble, isGhost, timeSec) {
    var running = this.onGround && Math.abs(this.vx) > 18;
    var isLaughing = !this.dead && (this.expression === 'laugh' || this.winLock);
    var isIdle = this.onGround && !running && !this.isDashing() && this.slamState === 'none' && !this.dead;

    var stride = running ? Math.sin(this.runCycle * 2.25) : 0;
    var strideCos = running ? Math.cos(this.runCycle * 2.25) : 1;
    var breath = isIdle ? Math.sin(timeSec * 3.2) * 1.1 : 0;
    var laughShake = isLaughing ? Math.sin(timeSec * 24) * 1.0 : 0;
    var runBob = running ? Math.abs(strideCos) * 2.4 : 0;
    var bellyPush = wobble * 3.8 + (this.isDashing() ? 4.8 : 0) + (isLaughing ? 1.6 + laughShake * 0.5 : 0);

    var tilt = 0;
    if (this.isDashing()) {
      tilt = 0.16;
    } else if (this.slamState === 'diving') {
      tilt = 0.04;
    } else if (running) {
      tilt = 0.07;
    } else if (!this.onGround) {
      tilt = clamp(this.vy * 0.00022, -0.12, 0.12);
    } else if (isLaughing) {
      tilt = -0.07 + laughShake * 0.02;
    }

    ctx.save();
    ctx.translate(cx, footY);
    ctx.scale(facing * sx, sy);
    ctx.rotate(tilt);

    if (form === 'egg') {
      this._drawEggForm(ctx, bellyPush, breath, runBob, isLaughing, laughShake, isGhost, timeSec);
    } else if (form === 'swirl') {
      this._drawSwirlForm(ctx, stride, bellyPush, breath, runBob, isLaughing, laughShake, isGhost, timeSec);
    } else if (form === 'crawl') {
      this._drawCrawlForm(ctx, stride, bellyPush, breath, isLaughing, laughShake, isGhost, timeSec);
    } else {
      this._drawHeartForm(ctx, stride, bellyPush, breath, runBob, isLaughing, laughShake, isGhost, timeSec);
    }

    ctx.restore();
  };

  // ==================== 形态 1：蛋蛋奶蛙（egg，左上） ====================
  // 光滑椭圆无手脚，梨形/蛋形哑光黄粘土 + 薄荷绿眼圈 + 呆萌嘴/仰头大笑
  Player.prototype._drawEggForm = function (ctx, bellyPush, breath, runBob, isLaughing, laughShake, isGhost, timeSec) {
    var liftY = -20 - runBob * 0.6 + breath * 0.4;
    var rx = 16.5 + bellyPush * 0.35 + breath * 0.3;
    var ry = 20.5 - breath * 0.35;

    ctx.save();
    ctx.translate(bellyPush * 0.35, liftY);

    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = this._makeClayGradient(ctx, -rx * 0.45, -ry * 0.55, 2, 2, 2, ry * 1.15, isGhost);
    ctx.fill();

    if (!isGhost) {
      ctx.clip();

      // 下腹暖橘立体阴影
      var shade = ctx.createRadialGradient(0, -ry * 0.3, rx * 0.4, 0, ry * 0.2, ry * 1.1);
      shade.addColorStop(0, 'rgba(230, 159, 36, 0)');
      shade.addColorStop(0.75, 'rgba(230, 159, 36, 0.22)');
      shade.addColorStop(1, 'rgba(176, 98, 14, 0.44)');
      ctx.fillStyle = shade;
      ctx.fillRect(-rx - 4, -ry - 4, rx * 2 + 8, ry * 2 + 8);

      // 浅米色柔和肚皮 #F7E6C4
      this._drawSoftBellyPatch(ctx, 2.5 + bellyPush * 0.3, 4.2, rx * 0.72, ry * 0.46);

      // 左上哑光柔光
      var hi = ctx.createRadialGradient(-rx * 0.38, -ry * 0.42, 1, -rx * 0.3, -ry * 0.35, rx * 0.65);
      hi.addColorStop(0, 'rgba(255, 254, 224, 0.52)');
      hi.addColorStop(1, 'rgba(255, 254, 224, 0)');
      ctx.fillStyle = hi;
      ctx.beginPath();
      ctx.arc(-rx * 0.3, -ry * 0.35, rx * 0.65, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // 蛋蛋奶蛙五官（靠上半蛋身）
      this._drawClayFace(ctx, 1.0, -7.5 + laughShake * 0.5, isLaughing, laughShake, timeSec);
    } else {
      ctx.restore();
    }
  };

  // ==================== 形态 2：螺旋奶蛙（swirl，右上） ====================
  // 三层螺旋造型（底宽圆墩 -> 中螺旋层 -> 顶小尖圆螺旋）+ 薄荷绿眼圈 + 大肚皮与手脚
  Player.prototype._drawSwirlForm = function (ctx, stride, bellyPush, breath, runBob, isLaughing, laughShake, isGhost, timeSec) {
    var legSwing = (this.onGround && Math.abs(this.vx) > 18) ? stride * 0.52 : 0;
    this._drawClayLeg(ctx, -6.5, -10.5, -legSwing, 0, true, isGhost);
    this._drawClayLeg(ctx, 6.2, -10.5, legSwing, 0, false, isGhost);

    ctx.save();
    var yOff = -runBob * 0.45 - breath * 0.35;

    // 螺旋第 1 层（宽厚底圈）
    this._drawSwirlTier(ctx, 0.5 + bellyPush * 0.35, -15 + yOff, 17.5 + bellyPush * 0.35, 8.8, -0.06, isGhost);
    // 螺旋第 2 层（中层圆鼓螺旋）
    this._drawSwirlTier(ctx, -0.5 + bellyPush * 0.2, -25.5 + yOff, 13.8, 7.6, -0.1, isGhost);
    // 螺旋第 3 层（顶层收拢小螺旋圆顶）
    this._drawSwirlTier(ctx, -1.8 + laughShake * 0.5, -35.5 + yOff, 9.2, 6.4, -0.14, isGhost);

    if (!isGhost) {
      // 腹部与中层上的柔和浅米色肚皮 #F7E6C4
      this._drawSoftBellyPatch(ctx, 3.0 + bellyPush * 0.45, -17.5 + yOff, 11.5, 7.2);

      // 五官置于中上层醒目位置
      this._drawClayFace(ctx, 0.6, 10.2 + yOff + laughShake * 0.5, isLaughing, laughShake, timeSec);

      // 侧臂与深灰棕圆润手指
      if (isLaughing) {
        this._drawBellyClutchArm(ctx, 12.5, -24 + yOff, 9.5, -18 + yOff, true);
        this._drawBellyClutchArm(ctx, -11.0, -25 + yOff, 1.0, -17 + yOff, false);
      } else {
        this._drawClayArm(ctx, -11.0, -24 + yOff, 1.35 + stride * 0.5, 14, false);
      }
    }

    ctx.restore();
  };

  Player.prototype._drawSwirlTier = function (ctx, cx, cy, rx, ry, rot, isGhost) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = this._makeClayGradient(ctx, -rx * 0.4, -ry * 0.7, 1, 2, 2, rx * 1.1, isGhost);
    ctx.fill();

    if (!isGhost) {
      // 螺旋层下沿柔和阴影，明确三层堆叠体积（无生硬黑线）
      var under = ctx.createLinearGradient(0, 0, 0, ry);
      under.addColorStop(0, 'rgba(218, 136, 20, 0)');
      under.addColorStop(1, 'rgba(168, 92, 12, 0.36)');
      ctx.fillStyle = under;
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.25, rx * 0.94, ry * 0.68, 0, 0, Math.PI);
      ctx.fill();
    }
    ctx.restore();
  };

  // ==================== 形态 3：趴地奶蛙（crawl，左下） ====================
  // 低矮四足胖蛙，流线型贴地大肚躯干 + 四条带深灰棕渐变脚掌的四肢 + 薄荷绿眼圈
  Player.prototype._drawCrawlForm = function (ctx, stride, bellyPush, breath, isLaughing, laughShake, isGhost, timeSec) {
    var step = (this.onGround && Math.abs(this.vx) > 18) ? stride * 0.55 : 0;
    var bodyY = -14.5 - breath * 0.35 + (isLaughing ? laughShake * 0.4 : 0);
    var rx = 21.5 + bellyPush * 0.4 + breath * 0.35;
    var ry = 12.2 - breath * 0.25;

    ctx.save();

    // 后侧两只胖腿（先画）
    this._drawCrawlLimb(ctx, -10, -7.5, -step * 0.6, true, isGhost);
    this._drawCrawlLimb(ctx, 8, -7.5, step * 0.6, true, isGhost);

    // 低矮圆滚大肚躯干（哑光粘土立体渐变，无描边）
    ctx.save();
    ctx.translate(bellyPush * 0.35, bodyY);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, -0.04, 0, Math.PI * 2);
    ctx.fillStyle = this._makeClayGradient(ctx, -rx * 0.45, -ry * 0.75, 2, 2, 2, rx * 1.1, isGhost);
    ctx.fill();

    if (!isGhost) {
      ctx.clip();
      var rim = ctx.createLinearGradient(0, -2, 0, ry);
      rim.addColorStop(0, 'rgba(210, 128, 18, 0)');
      rim.addColorStop(1, 'rgba(162, 86, 12, 0.42)');
      ctx.fillStyle = rim;
      ctx.fillRect(-rx - 4, -2, rx * 2 + 8, ry + 6);

      // 浅米色柔和肚皮 #F7E6C4
      this._drawSoftBellyPatch(ctx, 2.5 + bellyPush * 0.3, 2.5, rx * 0.68, ry * 0.58);
      ctx.restore();
    } else {
      ctx.restore();
    }

    // 前侧两只胖腿（带深灰棕渐变脚掌）
    this._drawCrawlLimb(ctx, -7.5, -6.5, step * 0.6, false, isGhost);
    this._drawCrawlLimb(ctx, 10.5, -6.5, -step * 0.6, false, isGhost);

    // 头部五官置于趴地前上方（薄荷绿眼圈 + 大黑眼珠 + 小扁嘴/仰头大笑）
    if (!isGhost) {
      this._drawClayFace(ctx, 10.5, 24.5 + bodyY + laughShake * 0.5, isLaughing, laughShake, timeSec);
    }

    ctx.restore();
  };

  Player.prototype._drawCrawlLimb = function (ctx, x, y, swing, isFar, isGhost) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(swing);

    var grad = ctx.createLinearGradient(0, -3, 3, 7);
    if (isGhost) {
      grad.addColorStop(0, '#FFE55C');
      grad.addColorStop(1, '#E69F24');
    } else {
      grad.addColorStop(0, isFar ? '#D89622' : '#F4C133');
      grad.addColorStop(0.55, isFar ? '#9A783C' : '#B58B3B');
      grad.addColorStop(1, '#5A5036');
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(1.5, 3.2, 6.2, 4.2, 0.1, 0, Math.PI * 2);
    ctx.fill();

    if (!isGhost) {
      ctx.fillStyle = '#5A5036';
      ctx.beginPath();
      ctx.ellipse(5.8, 4.2, 2.8, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  // 流线型梨形躯干路径（头肩一体、无明显脖子、下腹圆滚微垂）
  Player.prototype._tracePearTorsoPath = function (ctx, headShiftX, headShiftY, bellyPush, breath) {
    var topY = -54.5 + headShiftY;
    var hx = 1.0 + headShiftX;
    var bOut = bellyPush;
    var bBreath = breath;

    ctx.beginPath();
    ctx.moveTo(hx, topY);
    ctx.bezierCurveTo(
      hx + 6.4, topY,
      hx + 8.0, topY + 6.5,
      hx + 9.2, -41.0 + headShiftY * 0.65
    );
    ctx.bezierCurveTo(
      12.4, -35.5,
      19.2 + bOut * 0.65 + bBreath, -30.0,
      20.2 + bOut + bBreath, -20.8
    );
    ctx.bezierCurveTo(
      20.8 + bOut * 0.9, -11.5,
      14.5 + bOut * 0.45, -7.2,
      1.8, -7.8
    );
    ctx.bezierCurveTo(
      -12.5, -8.2,
      -17.8 - bOut * 0.2, -13.0,
      -16.8 - bOut * 0.15, -22.5
    );
    ctx.bezierCurveTo(
      -15.8, -32.0,
      -10.2, -37.0,
      hx - 8.2, -42.0 + headShiftY * 0.65
    );
    ctx.bezierCurveTo(
      hx - 6.8, topY + 6.2,
      hx - 6.0, topY,
      hx, topY
    );
    ctx.closePath();
  };

  // ==================== 形态 4：比心奶蛙（heart，右下） ====================
  // 直立流线梨形奶蛙 + 双手在胸前比出可爱爱心 + 薄荷绿眼圈 + 呆萌嘴/仰头大笑
  Player.prototype._drawHeartForm = function (ctx, stride, bellyPush, breath, runBob, isLaughing, laughShake, isGhost, timeSec) {
    var running = this.onGround && Math.abs(this.vx) > 18;
    var legSwing = running ? stride * 0.56 : !this.onGround ? 0.22 : 0;
    var headShiftX = isLaughing ? -3.2 : this.isDashing() ? 1.6 : 0;
    var headShiftY = (isLaughing ? -1.4 + laughShake * 0.5 : 0) - runBob * 0.45 - breath * 0.45;

    // 1. 后腿与前腿（宽大蛙脚掌带深灰棕渐变 #5A5036）
    this._drawClayLeg(ctx, -6.2, -11.0, -legSwing, running ? Math.max(0, stride * 4) : 0, true, isGhost);
    this._drawClayLeg(ctx, 6.0, -11.0, legSwing, running ? Math.max(0, -stride * 4) : 0, false, isGhost);

    // 2. 流线型梨形躯干（头肩一体无脖子、大肚腩微垂、无黑线描边）
    ctx.save();
    this._tracePearTorsoPath(ctx, headShiftX, headShiftY, bellyPush, breath);

    if (isGhost) {
      ctx.fillStyle = '#FFE55C';
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.fillStyle = this._makeClayGradient(ctx, -9, -46, 3, 2, -24, 42, false);
    ctx.fill();
    ctx.clip();

    // 下腹与右侧立体背光阴影
    var shade = ctx.createRadialGradient(3, -34, 14, 3, -15, 29);
    shade.addColorStop(0, 'rgba(230, 159, 36, 0)');
    shade.addColorStop(0.7, 'rgba(230, 159, 36, 0.22)');
    shade.addColorStop(1, 'rgba(176, 98, 14, 0.45)');
    ctx.fillStyle = shade;
    ctx.fillRect(-26, -62, 58, 66);

    // 浅米色柔和椭圆形肚皮 #F7E6C4
    this._drawSoftBellyPatch(
      ctx,
      4.5 + bellyPush * 0.7,
      -23.0 + breath * 0.4 + laughShake * 0.4,
      14.5 + Math.abs(bellyPush) * 0.15,
      12.4
    );

    // 左上哑光柔光
    var hi = ctx.createRadialGradient(-7.5, -44 + headShiftY, 1, -6, -42 + headShiftY, 14);
    hi.addColorStop(0, 'rgba(255, 254, 224, 0.5)');
    hi.addColorStop(1, 'rgba(255, 254, 224, 0)');
    ctx.fillStyle = hi;
    ctx.beginPath();
    ctx.arc(-6, -42 + headShiftY, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // 3. 头部五官
    this._drawClayFace(ctx, headShiftX, headShiftY, isLaughing, laughShake, timeSec);

    // 4. 双手在胸前比心（带深灰棕指尖渐变 + 柔和粉红爱心光晕）
    this._drawHeartHands(ctx, 5.5 + bellyPush * 0.55, -27.5 + breath * 0.4 + laughShake * 0.5, timeSec);
  };

  // 比心手势：双手弧线合拢围出小爱心，指尖带深灰棕渐变 #5A5036
  Player.prototype._drawHeartHands = function (ctx, hx, hy, timeSec) {
    var pulse = 1 + Math.sin(timeSec * 6) * 0.06;

    ctx.save();
    ctx.translate(hx, hy);
    ctx.scale(pulse, pulse);

    // 柔和爱心发光底色
    var aura = ctx.createRadialGradient(0, -1, 1, 0, -1, 11);
    aura.addColorStop(0, 'rgba(255, 118, 152, 0.45)');
    aura.addColorStop(1, 'rgba(255, 118, 152, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -1, 11, 0, Math.PI * 2);
    ctx.fill();

    // 远侧手臂抬起比心
    ctx.strokeStyle = this._makeClayGradient(ctx, 6, -4, 1, 1, 1, 9, false);
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(6.5, -3.5);
    ctx.quadraticCurveTo(3.5, 2.5, 0.5, 2.2);
    ctx.stroke();

    // 近侧手臂抬起比心，指尖呈深灰棕渐变
    var armGrad = ctx.createLinearGradient(-8, -3, 1.5, 2.2);
    armGrad.addColorStop(0, '#FFE55C');
    armGrad.addColorStop(0.6, '#E69F24');
    armGrad.addColorStop(1, '#5A5036');
    ctx.strokeStyle = armGrad;
    ctx.lineWidth = 6.0;
    ctx.beginPath();
    ctx.moveTo(-7.5, -3.5);
    ctx.quadraticCurveTo(-4.5, 2.6, 0.2, 2.2);
    ctx.stroke();

    // 指尖交汇处的小爱心徽记
    ctx.fillStyle = '#FF6B8B';
    ctx.beginPath();
    ctx.moveTo(0.5, 1.5);
    ctx.bezierCurveTo(-2.5, -2.2, -5.5, 0.5, 0.5, 4.6);
    ctx.bezierCurveTo(6.5, 0.5, 3.5, -2.2, 0.5, 1.5);
    ctx.fill();

    ctx.restore();
  };

  // ==================== 通用五官绘制（薄荷绿眼圈 #89CCA0 + 大黑眼珠 + 小扁嘴/仰头大笑）====================
  Player.prototype._drawClayFace = function (ctx, headShiftX, headShiftY, isLaughing, laughShake, timeSec) {
    var baseX = 1.0 + headShiftX;
    var baseY = -46.2 + headShiftY;

    ctx.save();
    ctx.translate(baseX, baseY);

    if (isLaughing) {
      ctx.rotate(-0.34 + laughShake * 0.04);

      this._drawLaughSquintEye(ctx, -2.5, -4.0, 1.0);
      this._drawLaughSquintEye(ctx, 6.2, -4.4, 0.92);

      var mx = 3.2;
      var my = 1.2;

      var lipShade = ctx.createRadialGradient(mx, my + 0.5, 3, mx, my + 0.5, 9.5);
      lipShade.addColorStop(0, 'rgba(186, 112, 18, 0.42)');
      lipShade.addColorStop(1, 'rgba(186, 112, 18, 0)');
      ctx.fillStyle = lipShade;
      ctx.beginPath();
      ctx.ellipse(mx, my + 0.5, 9.2, 7.6, 0.08, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(mx - 6.6, my - 2.6);
      ctx.quadraticCurveTo(mx + 0.5, my - 5.2, mx + 7.0, my - 1.6);
      ctx.bezierCurveTo(mx + 7.2, my + 5.6, mx - 5.2, my + 6.4, mx - 6.6, my - 2.6);
      ctx.closePath();

      var mouthGrad = ctx.createRadialGradient(mx + 0.5, my - 0.5, 1, mx, my + 1, 8);
      mouthGrad.addColorStop(0, '#591820');
      mouthGrad.addColorStop(0.6, '#360B10');
      mouthGrad.addColorStop(1, '#1E0407');
      ctx.fillStyle = mouthGrad;
      ctx.fill();
      ctx.clip();

      ctx.fillStyle = '#FFFDF7';
      ctx.beginPath();
      ctx.moveTo(mx - 6.2, my - 2.5);
      ctx.quadraticCurveTo(mx + 0.5, my - 4.8, mx + 6.8, my - 1.6);
      ctx.quadraticCurveTo(mx + 0.4, my - 1.4, mx - 6.2, my - 2.5);
      ctx.closePath();
      ctx.fill();

      var tongueGrad = ctx.createRadialGradient(mx + 0.2, my + 3.2, 0.5, mx, my + 4.2, 5.2);
      tongueGrad.addColorStop(0, '#E87482');
      tongueGrad.addColorStop(1, '#9E2A3B');
      ctx.fillStyle = tongueGrad;
      ctx.beginPath();
      ctx.ellipse(mx + 0.4, my + 4.5, 4.8, 3.0, 0.06, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      ctx.restore();
      return;
    }

    // 微凸薄荷绿眼圈 #89CCA0
    this._drawMintClayEye(ctx, 6.4, -1.6, 3.9, 4.3);
    this._drawMintClayEye(ctx, -1.8, -1.2, 4.4, 4.7);

    // 呆萌小扁嘴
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
      ctx.quadraticCurveTo(mouthX, mouthY + 1.0, mouthX + 4.1, mouthY - 0.2);
      ctx.stroke();
    }

    ctx.restore();
    void timeSec;
  };

  Player.prototype._drawMintClayEye = function (ctx, x, y, rx, ry) {
    ctx.save();
    ctx.translate(x, y);

    var socketShade = ctx.createRadialGradient(0.4, 0.8, rx * 0.5, 0.4, 0.8, rx * 1.38);
    socketShade.addColorStop(0, 'rgba(166, 112, 22, 0.32)');
    socketShade.addColorStop(1, 'rgba(166, 112, 22, 0)');
    ctx.fillStyle = socketShade;
    ctx.beginPath();
    ctx.ellipse(0.4, 0.8, rx * 1.32, ry * 1.3, 0, 0, Math.PI * 2);
    ctx.fill();

    var mintGrad = ctx.createRadialGradient(-rx * 0.32, -ry * 0.35, 0.5, 0, 0, ry * 1.15);
    mintGrad.addColorStop(0, '#B5E9C7');
    mintGrad.addColorStop(0.55, '#89CCA0');
    mintGrad.addColorStop(1, '#5D9B74');
    ctx.fillStyle = mintGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    if (this.isBlinking && !this.dead) {
      ctx.strokeStyle = 'rgba(42, 54, 40, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-rx * 0.55, 0.2);
      ctx.quadraticCurveTo(0, 1.4, rx * 0.55, 0.2);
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

    var lookX = 0.7;
    var lookY = this.slamState === 'diving' ? 1.1 : !this.onGround && this.vy < 0 ? -0.7 : 0.1;
    var pupilR = rx * 0.58;
    var pupilGrad = ctx.createRadialGradient(lookX - 0.6, lookY - 0.6, 0.2, lookX, lookY, pupilR);
    pupilGrad.addColorStop(0, '#2c2c2c');
    pupilGrad.addColorStop(0.45, '#111111');
    pupilGrad.addColorStop(1, '#050505');
    ctx.fillStyle = pupilGrad;
    ctx.beginPath();
    ctx.ellipse(lookX, lookY, pupilR, pupilR * 1.06, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(lookX - pupilR * 0.34, lookY - pupilR * 0.36, Math.max(0.85, pupilR * 0.28), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  Player.prototype._drawLaughSquintEye = function (ctx, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    ctx.fillStyle = 'rgba(137, 204, 160, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 0.8, 3.6, 1.9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(48, 38, 18, 0.88)';
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3.2, 0.8);
    ctx.quadraticCurveTo(0, -2.0, 3.2, 0.8);
    ctx.stroke();

    ctx.restore();
  };

  Player.prototype._drawBellyClutchArm = function (ctx, sx, sy, hx, hy, isFar) {
    ctx.save();
    var midX = isFar ? sx + 4.5 : sx - 5.5;
    var midY = (sy + hy) * 0.5 + 3.2;

    var grad = ctx.createLinearGradient(sx, sy, hx, hy);
    grad.addColorStop(0, isFar ? '#F4C133' : '#FFE55C');
    grad.addColorStop(0.55, isFar ? '#E69F24' : '#F2BC2E');
    grad.addColorStop(0.82, '#8A7647');
    grad.addColorStop(1, '#5A5036');

    ctx.strokeStyle = grad;
    ctx.lineWidth = isFar ? 6.6 : 7.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(midX, midY, hx, hy);
    ctx.stroke();

    var angle = Math.atan2(hy - midY, hx - midX);
    this._drawFingerCluster(ctx, hx, hy, angle, isFar ? 0.88 : 1.0);
    ctx.restore();
  };

  Player.prototype._drawClayArm = function (ctx, sx, sy, angle, len, isFar) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);

    var grad = ctx.createLinearGradient(0, -3, len + 2, 3);
    grad.addColorStop(0, isFar ? '#EDB42A' : '#FFE55C');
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

  Player.prototype._drawClayLeg = function (ctx, hipX, hipY, swingRad, liftY, isFar, isGhost) {
    ctx.save();
    ctx.translate(hipX, hipY - liftY);
    ctx.rotate(swingRad);

    var legH = 10.5;
    var legGrad = ctx.createLinearGradient(0, -2, 1, legH + 2);
    if (isGhost) {
      legGrad.addColorStop(0, '#FFE55C');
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
      footGrad.addColorStop(0, '#FFE55C');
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

  NM.Player = Player;
  NM.PlayerForms = VALID_FORMS.slice();
})(window);
