(function (global) {
  'use strict';

  var NM = (global.NaiwaMario = global.NaiwaMario || {});
  var GRAVITY = 1380;

  // 通用矩形碰撞检测（支持可选外扩容差）
  function rectsOverlap(a, b, padA) {
    var p = padA || 0;
    return (
      a.x - p < b.x + b.w &&
      a.x + a.w + p > b.x &&
      a.y - p < b.y + b.h &&
      a.y + a.h + p > b.y
    );
  }

  // 检测某列在指定行及以下是否存在可落脚地面（避免从高台/水管跳下时误判为悬崖，同时防止掉入无底深渊）
  function hasSolidBelow(level, col, startRow, maxDropRows) {
    if (col < 0 || col >= level.cols) return false;
    var limit = Math.min(level.rows - 1, startRow + (maxDropRows || 6));
    for (var r = Math.max(0, startRow); r <= limit; r++) {
      if (level.isSolid(col, r)) return true;
    }
    return false;
  }

  // 解析玩家中心 X（兼容传入 Player 对象、数字坐标或省略）
  function extractPlayerX(playerOrX) {
    if (typeof playerOrX === 'number' && !isNaN(playerOrX)) {
      return playerOrX;
    }
    if (playerOrX && typeof playerOrX.x === 'number') {
      return playerOrX.x + (playerOrX.w || 0) * 0.5;
    }
    return null;
  }

  // ==================== 1. 敌人实体（小黑怪 / 尖刺怪 / 空中飞虫 / 水管光头壮汉） ====================
  function Enemy(spawn) {
    this.type = spawn.type || 'slime';
    if (this.type === 'pipeGuy') {
      this.w = 34;
      this.h = 44;
    } else if (this.type === 'flyer') {
      this.w = 30;
      this.h = 24;
    } else if (this.type === 'spiky') {
      this.w = 30;
      this.h = 28;
    } else {
      this.w = 30;
      this.h = 26;
    }

    this.pipeId = spawn.pipeId != null ? spawn.pipeId : null;
    this.pipeTopY = spawn.pipeTopY != null ? spawn.pipeTopY : spawn.y;
    this.pipeLeft = spawn.pipeLeft != null ? spawn.pipeLeft : spawn.x - 36;
    this.pipeRight = spawn.pipeRight != null ? spawn.pipeRight : spawn.x + 36;
    this.fromPipe = !!spawn.fromPipe;
    this.pipeState = this.fromPipe ? 'emerging' : 'none'; // 'none' | 'emerging' | 'hopping' | 'patrol'
    this.emergeProgress = this.fromPipe ? 0 : 1;
    this.emergeStartY = this.pipeTopY + 4;
    this.emergeTargetY = this.pipeTopY - this.h;
    this.emergeSpeed = this.type === 'pipeGuy' ? 52 : 62;
    this.hopTimer = 0;

    this.x = spawn.x - this.w * 0.5;
    if (this.fromPipe) {
      this.y = this.emergeStartY;
    } else if (this.type === 'flyer') {
      this.y = spawn.y - this.h * 0.5;
    } else {
      // 对齐到所在格底部
      this.y = spawn.y + 18 - this.h;
    }

    this.baseY = this.y;
    this.amp = spawn.amp || 44;
    this.phase = Math.random() * Math.PI * 2;

    var initDir = spawn.initialDir === 1 ? 1 : -1;
    if (this.type === 'pipeGuy') {
      this.moveSpeed = 88;
      this.vx = this.fromPipe ? 0 : initDir * this.moveSpeed;
    } else if (this.type === 'spiky') {
      this.moveSpeed = 66;
      this.vx = this.fromPipe ? 0 : initDir * this.moveSpeed;
    } else if (this.type === 'flyer') {
      this.moveSpeed = 58;
      this.vx = this.fromPipe ? 0 : initDir * this.moveSpeed;
    } else {
      this.moveSpeed = 78;
      this.vx = this.fromPipe ? 0 : initDir * this.moveSpeed;
    }

    this.vy = 0;
    this.facing = initDir;
    this.onGround = false;
    this.chaseTimer = 0;
    this.turnLockTimer = 0;

    // 存活与击飞状态
    this.alive = true;
    this.deadMode = null; // 'squash' | 'launch'
    this.deadTimer = 0;
    this.rot = 0;
    this.vRot = 0;
    this.animTime = Math.random() * 10;
    this.activated = this.fromPipe; // 水管刷出的敌人直接激活；普通敌人进入视野后唤醒
  }

  Enemy.prototype.isSpikyTop = function () {
    return this.type === 'spiky';
  };

  Enemy.prototype.isEmerging = function () {
    return this.pipeState === 'emerging';
  };

  // 水管怪刚冒头不足一半时不误伤玩家，露出上半身后即进入正常交互
  Enemy.prototype.canHurtPlayer = function () {
    if (!this.alive) return false;
    if (this.pipeState === 'emerging' && this.emergeProgress < 0.55) return false;
    return true;
  };

  Enemy.prototype.canBeHitByProjectile = function () {
    if (!this.alive) return false;
    if (this.pipeState === 'emerging' && this.emergeProgress < 0.25) return false;
    return true;
  };

  // 被踩扁
  Enemy.prototype.squash = function () {
    if (!this.alive) return;
    this.alive = false;
    this.pipeState = 'none';
    this.deadMode = 'squash';
    this.deadTimer = 0.45;
    this.vx = 0;
    this.vy = 0;
  };

  // 被大肚冲撞 / 千斤坠震飞 / 爱心光波击飞 / 顶砖掀翻
  Enemy.prototype.launch = function (dirX, upSpeed) {
    if (!this.alive) return;
    this.alive = false;
    this.pipeState = 'none';
    this.deadMode = 'launch';
    this.deadTimer = 1.6;
    this.vx = (dirX || 1) * (230 + Math.random() * 95);
    this.vy = -(upSpeed || 430);
    this.vRot = (dirX || 1) * 11;
  };

  Enemy.prototype.shouldRemove = function () {
    return !this.alive && this.deadTimer <= 0;
  };

  Enemy.prototype._choosePipeExitDir = function (level, playerX) {
    var ts = level.tileSize;
    var cx = this.x + this.w * 0.5;
    var preferred = playerX != null ? (playerX >= cx ? 1 : -1) : this.facing || -1;

    var pipeTopRow = Math.floor(this.pipeTopY / ts);
    var checkSide = function (dir) {
      var probeX = dir > 0 ? this.pipeRight + ts * 0.7 : this.pipeLeft - ts * 0.7;
      var probeCol = Math.floor(probeX / ts);
      var wallBlocked = level.isSolid(probeCol, Math.max(0, pipeTopRow - 1));
      var safeGround = hasSolidBelow(level, probeCol, pipeTopRow, 6);
      return !wallBlocked && safeGround;
    }.bind(this);

    if (checkSide(preferred)) return preferred;
    if (checkSide(-preferred)) return -preferred;
    return preferred;
  };

  Enemy.prototype.update = function (dt, level, camX, viewW, timeSec, playerOrX) {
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

    var playerX = extractPlayerX(playerOrX);

    // 接近镜头视野时唤醒
    if (!this.activated) {
      if (this.x < camX + viewW + 180) {
        this.activated = true;
      } else {
        return;
      }
    }

    // 阶段 1：从绿色水管口缓缓钻出
    if (this.pipeState === 'emerging') {
      this.y -= this.emergeSpeed * dt;
      var totalRise = Math.max(1, this.emergeStartY - this.emergeTargetY);
      this.emergeProgress = Math.max(0, Math.min(1, (this.emergeStartY - this.y) / totalRise));

      if (playerX != null) {
        this.facing = playerX >= this.x + this.w * 0.5 ? 1 : -1;
      }

      if (this.y <= this.emergeTargetY) {
        this.y = this.emergeTargetY - 0.5;
        this.emergeProgress = 1;
        var exitDir = this._choosePipeExitDir(level, playerX);
        this.facing = exitDir;

        if (this.type === 'flyer') {
          this.pipeState = 'none';
          this.baseY = this.y - 18;
          this.vx = exitDir * this.moveSpeed;
        } else {
          // 跃出水管口，落地后立即朝玩家巡逻
          this.pipeState = 'hopping';
          this.hopTimer = 0;
          this.vx = exitDir * 138;
          this.vy = -265;
          this.onGround = false;
        }
      }
      return;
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

    // 地面巡逻怪（小黑怪 / 尖刺怪 / 水管光头壮汉）
    if (this.turnLockTimer > 0) {
      this.turnLockTimer = Math.max(0, this.turnLockTimer - dt);
    }

    // 水管光头壮汉落地后定期朝玩家方向巡逻追踪
    if (this.type === 'pipeGuy' && this.pipeState !== 'hopping' && this.onGround && playerX != null) {
      this.chaseTimer -= dt;
      if (this.chaseTimer <= 0 && this.turnLockTimer <= 0) {
        this.chaseTimer = 0.42;
        var diffX = playerX - (this.x + this.w * 0.5);
        if (Math.abs(diffX) > 26) {
          var wantDir = diffX > 0 ? 1 : -1;
          this.vx = wantDir * this.moveSpeed;
        }
      }
    }

    this.vy = Math.min(680, this.vy + GRAVITY * dt);

    // X 轴移动与撞墙掉头
    this.x += this.vx * dt;
    var minRow = Math.floor((this.y + 4) / ts);
    var maxRow = Math.floor((this.y + this.h - 4) / ts);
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
      this.turnLockTimer = 0.75;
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

    // 阶段 2：刚跃出水管时的落地判定
    if (this.pipeState === 'hopping') {
      this.hopTimer += dt;
      var stillOnPipeTop =
        this.onGround &&
        this.y + this.h <= this.pipeTopY + 6 &&
        this.x + this.w > this.pipeLeft &&
        this.x < this.pipeRight;

      if (this.onGround && !stillOnPipeTop) {
        // 已稳稳落地到地面，转向玩家方向开始迈步巡逻
        this.pipeState = 'patrol';
        var dirAfterLand =
          playerX != null && Math.abs(playerX - (this.x + this.w * 0.5)) > 16
            ? playerX >= this.x + this.w * 0.5
              ? 1
              : -1
            : this.vx >= 0
              ? 1
              : -1;
        this.vx = dirAfterLand * this.moveSpeed;
        this.facing = dirAfterLand;
        this.chaseTimer = 0.35;
      } else if (stillOnPipeTop) {
        // 如果因撞墙落回水管顶，保持速度走出水管边缘
        this.vx = (this.vx >= 0 ? 1 : -1) * Math.max(Math.abs(this.vx), 108);
      } else if (this.hopTimer > 1.2 && this.onGround) {
        this.pipeState = 'patrol';
        this.vx = (this.vx >= 0 ? 1 : -1) * this.moveSpeed;
      }
    }

    // 悬崖防跌落判定
    if (this.onGround && this.pipeState !== 'hopping') {
      var probeX = this.vx > 0 ? this.x + this.w + 4 : this.x - 4;
      var probeCol = Math.floor(probeX / ts);
      var probeRow = Math.floor((this.y + this.h + 6) / ts);

      if (this.type === 'pipeGuy') {
        // 光头壮汉可从水管/低台自然走下，但遇到无底深渊会自动折返
        if (!level.isSolid(probeCol, probeRow) && !hasSolidBelow(level, probeCol, probeRow, 6)) {
          this.vx = -this.vx;
          this.turnLockTimer = 0.7;
        }
      } else {
        if (!level.isSolid(probeCol, probeRow)) {
          this.vx = -this.vx;
        }
      }
    }

    if (Math.abs(this.vx) > 0.5) {
      this.facing = this.vx >= 0 ? 1 : -1;
    }

    if (this.y > level.height + 120) {
      this.alive = false;
      this.deadTimer = 0;
    }
  };

  Enemy.prototype.draw = function (ctx, camX, timeSec) {
    var cx = this.x + this.w * 0.5 - camX;
    var cy = this.y + this.h * 0.5;

    ctx.save();

    // 从绿色水管钻出阶段：裁切管口以下部分，营造从水管内部缓缓升起的立体遮挡效果
    if (this.alive && this.pipeState === 'emerging') {
      ctx.beginPath();
      ctx.rect(cx - this.w * 1.8, -120, this.w * 3.6, this.pipeTopY + 121);
      ctx.clip();
    }

    ctx.translate(cx, cy);
    if (this.deadMode === 'launch') {
      ctx.rotate(this.rot);
    } else if (this.deadMode === 'squash') {
      ctx.translate(0, this.h * 0.34);
      ctx.scale(1.32, 0.32);
    }

    if (this.type === 'pipeGuy') {
      this._drawPipeGuy(ctx, timeSec);
    } else if (this.type === 'slime') {
      this._drawSlime(ctx, timeSec);
    } else if (this.type === 'spiky') {
      this._drawSpiky(ctx, timeSec);
    } else {
      this._drawFlyer(ctx, timeSec);
    }

    ctx.restore();
  };

  // ==================== 新敌人：水管光头黑人壮汉（pipeGuy） ====================
  // 卡通光头黑人壮汉：圆润带高光的亮面光头、深棕肤色、墨镜+浓眉、穿背心的健硕上身、迈步巡逻动画
  Enemy.prototype._drawPipeGuy = function (ctx, timeSec) {
    var isMoving = this.alive && this.pipeState !== 'emerging';
    var walkPhase = this.animTime * 9.5;
    var stride = isMoving ? Math.sin(walkPhase) : 0;
    var bounce = isMoving ? Math.abs(Math.cos(walkPhase)) * 2.2 : 0;
    var sway = isMoving ? Math.sin(walkPhase) * 0.055 : 0;
    var emergeBrace = this.pipeState === 'emerging' ? Math.sin(timeSec * 8) * 1.4 : 0;

    ctx.save();
    ctx.scale(this.facing, 1);
    ctx.translate(0, -bounce);
    ctx.rotate(sway);

    // 1. 后腿与大皮靴
    this._drawPipeGuyLeg(ctx, -4 - stride * 5.2, 10, -stride * 0.42, true);

    // 2. 后侧健硕手臂（深棕肤色 + 握拳）
    this._drawPipeGuyArm(
      ctx,
      -10,
      -2,
      this.pipeState === 'emerging' ? -0.55 : -stride * 0.52 + 0.12,
      true
    );

    // 3. 运动短裤
    ctx.fillStyle = '#273142';
    ctx.strokeStyle = '#131822';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-10.5, 6, 21, 9.5, 3);
    ctx.fill();
    ctx.stroke();

    // 4. 前腿与大皮靴
    this._drawPipeGuyLeg(ctx, 4.5 + stride * 5.2, 10, stride * 0.42, false);

    // 5. 宽厚健硕上身 + 经典白色运动背心
    // 先画深棕宽阔肩颈底形
    var torsoSkin = ctx.createLinearGradient(-13, -7, 13, 8);
    torsoSkin.addColorStop(0, '#7e4825');
    torsoSkin.addColorStop(0.55, '#5e3217');
    torsoSkin.addColorStop(1, '#3d1f0d');
    ctx.fillStyle = torsoSkin;
    ctx.strokeStyle = '#241106';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-13.5, -5.5);
    ctx.quadraticCurveTo(0, -9.5, 13.5, -5.5);
    ctx.lineTo(10.5, 8.5);
    ctx.lineTo(-10.5, 8.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 紧身白色运动背心（大挖肩显肌肉线条）
    var tankGrad = ctx.createLinearGradient(-10, -6, 10, 8);
    tankGrad.addColorStop(0, '#ffffff');
    tankGrad.addColorStop(0.65, '#edf2f7');
    tankGrad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = tankGrad;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-7.8, -7.2);
    ctx.lineTo(-4.4, -7.2);
    ctx.quadraticCurveTo(0.8, -2.5, 5.2, -7.2);
    ctx.lineTo(8.5, -7.2);
    ctx.quadraticCurveTo(8.2, -1.5, 11.2, 0.2);
    ctx.lineTo(10.2, 8.2);
    ctx.lineTo(-10.2, 8.2);
    ctx.lineTo(-11.0, 0.2);
    ctx.quadraticCurveTo(-7.8, -1.5, -7.8, -7.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 背心胸肌纹理与运动滚边条
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.42)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-4, -1);
    ctx.lineTo(-4, 6.5);
    ctx.moveTo(1, -1.5);
    ctx.lineTo(1, 6.5);
    ctx.moveTo(5.5, -1);
    ctx.lineTo(5.5, 6.5);
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-10, 5.8, 20, 2.2);

    // 6. 前侧健硕大臂（三角肌+二头肌鼓起，带暖棕高光）
    this._drawPipeGuyArm(
      ctx,
      10.5,
      -2.2 + emergeBrace * 0.2,
      this.pipeState === 'emerging' ? 0.52 : stride * 0.56 - 0.14,
      false
    );

    // 7. 粗壮脖颈
    ctx.fillStyle = '#532c14';
    ctx.fillRect(-4.5, -10.5, 9, 4.5);

    // 8. 圆润带高光的亮面光头（深棕肤色立体径向渐变）
    var headY = -15.5;
    var headGrad = ctx.createRadialGradient(-3.5, headY - 4.5, 1.5, 0.5, headY, 12.2);
    headGrad.addColorStop(0, '#9a5e36');
    headGrad.addColorStop(0.32, '#733f1e');
    headGrad.addColorStop(0.75, '#542c14');
    headGrad.addColorStop(1, '#361a0a');

    ctx.fillStyle = headGrad;
    ctx.strokeStyle = '#241106';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0.5, headY, 10.6, 10.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 侧耳
    ctx.fillStyle = '#5b3016';
    ctx.beginPath();
    ctx.ellipse(-9.8, headY + 1, 2.3, 3.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 光头标志性亮面高光弧 + 闪亮小光点
    ctx.fillStyle = 'rgba(255, 240, 215, 0.62)';
    ctx.beginPath();
    ctx.ellipse(-3.2, headY - 5.8, 4.6, 2.2, -0.35, 0, Math.PI * 2);
    ctx.fill();

    var gleam = 0.55 + 0.45 * Math.sin(timeSec * 5.2 + this.phase);
    ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.45 + gleam * 0.45) + ')';
    ctx.beginPath();
    ctx.arc(-5.6, headY - 6.6, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // 9. 浓眉 + 酷炫墨镜
    ctx.strokeStyle = '#180c05';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.2, headY - 3.6);
    ctx.lineTo(3.4, headY - 2.3);
    ctx.moveTo(5.2, headY - 2.3);
    ctx.lineTo(10.0, headY - 3.8);
    ctx.stroke();

    // 墨镜镜腿与双镜片
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-9.2, headY - 0.8);
    ctx.lineTo(-2.5, headY - 0.8);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(-2.6, headY - 2.4, 6.2, 4.5, 1.5);
    ctx.roundRect(4.8, headY - 2.4, 6.0, 4.5, 1.5);
    ctx.fill();
    ctx.stroke();
    // 鼻梁架
    ctx.fillRect(3.3, headY - 1.4, 1.8, 1.5);

    // 墨镜斜向白色反光
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-1.2, headY + 1.1);
    ctx.lineTo(1.2, headY - 1.4);
    ctx.moveTo(6.1, headY + 1.1);
    ctx.lineTo(8.5, headY - 1.4);
    ctx.stroke();

    // 10. 自信露齿笑 + 下巴小胡茬
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(4.2, headY + 4.3, 3.3, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#241106';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.restore();
  };

  Enemy.prototype._drawPipeGuyLeg = function (ctx, hipX, hipY, swingRad, isBack) {
    ctx.save();
    ctx.translate(hipX, hipY);
    ctx.rotate(swingRad);

    // 小腿（深棕肌腱）
    ctx.fillStyle = isBack ? '#472510' : '#633519';
    ctx.strokeStyle = '#241106';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-3.4, 0, 6.8, 8.5, 2.5);
    ctx.fill();
    ctx.stroke();

    // 运动厚底靴
    ctx.fillStyle = isBack ? '#1e2430' : '#2d3748';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-3.8, 6.5, 10.5, 5.2, 2.4);
    ctx.fill();
    ctx.stroke();

    // 白色鞋底边
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-3.2, 10.2, 9.4, 1.5);

    ctx.restore();
  };

  Enemy.prototype._drawPipeGuyArm = function (ctx, sx, sy, swingRad, isBack) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(swingRad);

    // 饱满三角肌 + 二头肌大臂
    ctx.fillStyle = isBack ? '#4a2611' : '#6e3c1d';
    ctx.strokeStyle = '#241106';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 4.6, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(-3.6, 2.2, 7.2, 9.8, 3.2);
    ctx.fill();
    ctx.stroke();

    if (!isBack) {
      // 肌肉暖光高光
      ctx.fillStyle = 'rgba(255, 214, 175, 0.34)';
      ctx.beginPath();
      ctx.ellipse(-1.1, 1.0, 1.8, 2.6, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 粗实拳头
    ctx.fillStyle = isBack ? '#43210e' : '#5e3217';
    ctx.beginPath();
    ctx.arc(0.4, 12.2, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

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

  // 尖刺怪（红紫刺壳：头顶不能踩，只能用大肚冲撞、千斤坠或爱心光波震飞）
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

  // ==================== 2. 绿色水管刷怪系统（PipeSpawner） ====================
  // 读取 level.pipes，在视野范围内每隔几秒从绿色水管口刷出 pipeGuy，受同屏上限与单管上限控制
  function updatePipeSpawners(dt, level, enemies, player, camX, viewW, effects, callbacks) {
    var spawned = [];
    if (!level || !level.pipes || !level.pipes.length || !enemies) return spawned;

    var cb = callbacks || {};
    var pCenterX = extractPlayerX(player);
    var pBottom = player && typeof player.y === 'number' ? player.y + (player.h || 0) : null;

    // 统计当前同屏附近存活敌人数
    var aliveOnScreen = 0;
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e.alive) continue;
      if (e.x + e.w >= camX - 140 && e.x <= camX + viewW + 180) {
        aliveOnScreen++;
      }
    }

    for (var pIdx = 0; pIdx < level.pipes.length; pIdx++) {
      var pipe = level.pipes[pIdx];

      // 仅对进入视野附近的绿色水管计时刷怪，避免远端提前堆怪
      if (pipe.x + pipe.w < camX - 120 || pipe.x > camX + viewW + 160) {
        continue;
      }

      if (pipe.spawnTimer == null) {
        pipe.spawnTimer = pipe.spawnInterval || 6.0;
      }

      pipe.spawnTimer -= dt;
      if (pipe.spawnTimer > 0) continue;

      // 玩家正踩在水管口正上方时暂停钻出，避免贴脸偷袭
      if (pCenterX != null && pBottom != null) {
        var nearMouthX = Math.abs(pCenterX - pipe.spawnX) < pipe.w * 0.5 + 14;
        var nearMouthY = pBottom >= pipe.spawnY - 48 && pBottom <= pipe.spawnY + 14;
        if (nearMouthX && nearMouthY) {
          pipe.spawnTimer = 0.55;
          continue;
        }
      }

      var screenLimit = pipe.maxAliveOnScreen || level.maxScreenEnemies || 6;
      var pipeLimit = pipe.maxFromPipe || 2;

      var fromThisPipe = 0;
      var hasEmergingHere = false;
      for (var j = 0; j < enemies.length; j++) {
        var en = enemies[j];
        if (!en.alive || en.pipeId !== pipe.id) continue;
        fromThisPipe++;
        if (en.pipeState === 'emerging') {
          hasEmergingHere = true;
        }
      }

      if (aliveOnScreen >= screenLimit || fromThisPipe >= pipeLimit || hasEmergingHere) {
        pipe.spawnTimer = 0.85;
        continue;
      }

      // 满足刷怪条件：从绿色水管口缓缓钻出光头黑人壮汉 pipeGuy
      var spawnType = cb.respectPipeSpawnType && pipe.spawnType ? pipe.spawnType : 'pipeGuy';
      var initDir = pCenterX != null ? (pCenterX >= pipe.spawnX ? 1 : -1) : -1;

      var newEnemy = new Enemy({
        type: spawnType,
        x: pipe.spawnX,
        y: pipe.spawnY,
        fromPipe: true,
        pipeId: pipe.id,
        pipeTopY: pipe.spawnY,
        pipeLeft: pipe.x,
        pipeRight: pipe.x + pipe.w,
        initialDir: initDir
      });

      enemies.push(newEnemy);
      spawned.push(newEnemy);
      aliveOnScreen++;

      pipe.spawnTimer = pipe.spawnInterval || 6.0;
      pipe.spawnAnim = 1.0;

      if (effects && effects.spawnPipePuff) {
        effects.spawnPipePuff(pipe.spawnX, pipe.spawnY);
      }
      if (cb.onPipeSpawn) {
        cb.onPipeSpawn(pipe, newEnemy);
      }
    }

    return spawned;
  }

  function PipeSpawner() {
    this.totalSpawned = 0;
  }

  PipeSpawner.prototype.reset = function () {
    this.totalSpawned = 0;
  };

  PipeSpawner.prototype.update = function (dt, level, enemies, player, camX, viewW, effects, callbacks) {
    var list = updatePipeSpawners(dt, level, enemies, player, camX, viewW, effects, callbacks);
    this.totalSpawned += list.length;
    return list;
  };

  // ==================== 3. 比心奶蛙（heart）爱心光波投射物 ====================
  function HeartWave(cx, cy, dir, opts) {
    var cfg = opts || {};
    this.w = cfg.w || 28;
    this.h = cfg.h || 24;
    this.x = cx - this.w * 0.5;
    this.y = cy - this.h * 0.5;
    this.dir = dir >= 0 ? 1 : -1;
    this.speed = cfg.speed || 460;
    this.vx = this.dir * this.speed;
    this.vy = 0;

    this.life = cfg.life || 0.88;
    this.maxLife = this.life;
    this.maxDistance = cfg.maxDistance || 420;
    this.traveled = 0;
    this.age = 0;
    this.pierceLeft = cfg.pierce != null ? cfg.pierce : 1;

    this.alive = true;
    this.removeReason = null; // 'enemy' | 'wall' | 'timeout' | 'bounds'
    this.trail = [];
  }

  HeartWave.prototype.shouldRemove = function () {
    return !this.alive;
  };

  HeartWave.prototype.destroy = function (reason, callbacks) {
    if (!this.alive) return;
    this.alive = false;
    this.removeReason = reason || 'timeout';

    var cb = callbacks || {};
    var cx = this.x + this.w * 0.5;
    var cy = this.y + this.h * 0.5;

    if (cb.effects && cb.effects.spawnHeartBurst && this.removeReason !== 'bounds') {
      cb.effects.spawnHeartBurst(cx, cy, this.removeReason === 'enemy' ? 12 : 7);
    }
    if (cb.onDisappear) {
      cb.onDisappear(this, this.removeReason, cx, cy);
    }
  };

  // 检测爱心光波与实心地形/砖块/水管碰撞
  HeartWave.prototype.checkWorldCollision = function (level, callbacks) {
    if (!this.alive || !level) return false;
    var ts = level.tileSize;
    var minRow = Math.floor((this.y + 4) / ts);
    var maxRow = Math.floor((this.y + this.h - 4) / ts);
    if (maxRow < minRow) maxRow = minRow;

    var leadX = this.dir > 0 ? this.x + this.w : this.x;
    var leadCol = Math.floor(leadX / ts);

    for (var r = minRow; r <= maxRow; r++) {
      if (level.isSolid(leadCol, r)) {
        var tile = level.getTile ? level.getTile(leadCol, r) : null;
        if (callbacks && callbacks.onHitWall) {
          callbacks.onHitWall(this, leadCol, r, tile);
        }
        // 击中裂纹砖时允许调用方决定是否顺带击碎
        if (tile && tile.type === 'cracked' && callbacks && callbacks.onHitBlock) {
          callbacks.onHitBlock(leadCol, r, 'projectile');
        }
        this.destroy('wall', callbacks);
        return true;
      }
    }
    return false;
  };

  // 检测爱心光波与敌人碰撞并击飞敌人
  HeartWave.prototype.checkEnemyCollisions = function (enemies, callbacks) {
    if (!this.alive || !enemies || !enemies.length) return false;
    var cb = callbacks || {};
    var hitAny = false;

    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e || !e.alive) continue;
      if (e.canBeHitByProjectile && !e.canBeHitByProjectile()) continue;
      if (!rectsOverlap(this, e, 3)) continue;

      hitAny = true;
      var hitX = e.x + e.w * 0.5;
      var hitY = e.y + e.h * 0.5;
      e.launch(this.dir, 470);

      if (cb.effects && cb.effects.spawnHeartBurst) {
        cb.effects.spawnHeartBurst(hitX, hitY, 12);
      }
      if (cb.onHitEnemy) {
        cb.onHitEnemy(this, e, hitX, hitY);
      }

      this.pierceLeft -= 1;
      if (this.pierceLeft <= 0) {
        this.destroy('enemy', cb);
        return true;
      }
    }

    return hitAny;
  };

  HeartWave.prototype.update = function (dt, level, enemies, camX, viewW, callbacks) {
    if (!this.alive) return;

    var cb = callbacks || {};
    this.age += dt;
    this.life -= dt;

    // 记录发光拖尾
    this.trail.push({
      x: this.x + this.w * 0.5,
      y: this.y + this.h * 0.5,
      alpha: 0.72
    });
    if (this.trail.length > 6) this.trail.shift();
    for (var t = this.trail.length - 1; t >= 0; t--) {
      this.trail[t].alpha -= dt * 5.2;
      if (this.trail[t].alpha <= 0) this.trail.splice(t, 1);
    }

    // 分步推进防高速穿墙/穿怪
    var moveX = this.vx * dt;
    var steps = Math.max(1, Math.ceil(Math.abs(moveX) / 14));
    var stepX = moveX / steps;

    for (var s = 0; s < steps; s++) {
      this.x += stepX;
      this.traveled += Math.abs(stepX);

      // 优先检测命中敌人
      if (enemies && this.checkEnemyCollisions(enemies, cb) && !this.alive) {
        return;
      }

      // 再检测撞墙 / 水管 / 地形砖块
      if (level && this.checkWorldCollision(level, cb)) {
        return;
      }
    }

    // 超出关卡边界或离开视野范围：直接消失
    if (level && (this.x + this.w < -16 || this.x > level.width + 16)) {
      this.destroy('bounds', cb);
      return;
    }
    if (camX != null && viewW != null && (this.x + this.w < camX - 100 || this.x > camX + viewW + 100)) {
      this.destroy('bounds', cb);
      return;
    }

    // 射程或存活时间耗尽：绽放散开消失
    if (this.life <= 0 || this.traveled >= this.maxDistance) {
      this.destroy('timeout', cb);
    }
  };

  function traceHeartPath(ctx, cx, cy, size) {
    var s = size;
    ctx.beginPath();
    ctx.moveTo(cx, cy + s * 0.72);
    ctx.bezierCurveTo(cx - s * 1.15, cy + s * 0.08, cx - s * 1.05, cy - s * 0.92, cx, cy - s * 0.24);
    ctx.bezierCurveTo(cx + s * 1.05, cy - s * 0.92, cx + s * 1.15, cy + s * 0.08, cx, cy + s * 0.72);
    ctx.closePath();
  }

  HeartWave.prototype.draw = function (ctx, camX, timeSec) {
    if (!this.alive) return;

    var cx = this.x + this.w * 0.5 - camX;
    var cy = this.y + this.h * 0.5 + Math.sin(this.age * 16) * 2.2;
    var spawnPop = Math.min(1, this.age / 0.07);
    var fadeOut = this.life < 0.14 ? Math.max(0, this.life / 0.14) : 1;
    var pulse = 1 + Math.sin(timeSec * 22 + this.age * 10) * 0.08;

    ctx.save();
    ctx.globalAlpha = fadeOut;

    // 1. 粉色渐隐尾迹
    for (var i = 0; i < this.trail.length; i++) {
      var tr = this.trail[i];
      var ratio = (i + 1) / (this.trail.length + 1);
      ctx.save();
      ctx.globalAlpha = Math.max(0, tr.alpha * 0.48 * fadeOut);
      ctx.fillStyle = '#ff7eb3';
      traceHeartPath(ctx, tr.x - camX, tr.y, 6 + ratio * 4.5);
      ctx.fill();
      ctx.restore();
    }

    // 2. 柔光光晕
    var glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 22 * pulse);
    glow.addColorStop(0, 'rgba(255, 192, 224, 0.85)');
    glow.addColorStop(0.5, 'rgba(255, 77, 141, 0.42)');
    glow.addColorStop(1, 'rgba(255, 77, 141, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, 22 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // 3. 前方月牙形爱心能量波纹
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(this.dir * spawnPop * pulse, spawnPop * pulse);

    ctx.strokeStyle = 'rgba(255, 224, 238, 0.9)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(4, 0, 12.5, -0.78, 0.78);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 92, 152, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(7.5, 0, 15, -0.62, 0.62);
    ctx.stroke();

    // 4. 立体饱满糖果粉红爱心主体
    var hGrad = ctx.createRadialGradient(-3, -4, 1.5, 0, 0, 13);
    hGrad.addColorStop(0, '#fff0f6');
    hGrad.addColorStop(0.32, '#ff77ab');
    hGrad.addColorStop(0.82, '#ff3d81');
    hGrad.addColorStop(1, '#d61c63');
    ctx.fillStyle = hGrad;
    traceHeartPath(ctx, -1, 0.5, 11.5);
    ctx.fill();

    // 爱心高光点
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.beginPath();
    ctx.ellipse(-4.8, -3.2, 2.8, 1.6, -0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  };

  // ==================== 4. 道具实体（能量奶瓶 / 气泡水） ====================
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
      // 能量奶瓶（护盾）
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
      // 气泡水（空中二段跳）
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

  // ==================== 5. 粒子、砖块碎片、冲击波与浮字系统 ====================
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

  // 绿色水管刷怪口轻烟提示
  EffectsSystem.prototype.spawnPipePuff = function (x, y) {
    for (var i = 0; i < 8; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 32,
        y: y - 2,
        vx: (Math.random() - 0.5) * 90,
        vy: -45 - Math.random() * 75,
        r: 4 + Math.random() * 4.5,
        color: i % 2 === 0 ? '#dcfce7' : '#86efac',
        life: 0.28 + Math.random() * 0.18,
        maxLife: 0.46,
        gravity: -40
      });
    }
  };

  // 比心奶蛙爱心光波命中/消散粉红爱心爆散特效
  EffectsSystem.prototype.spawnHeartBurst = function (x, y, count) {
    var n = count || 10;
    for (var i = 0; i < n; i++) {
      var a = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.35;
      var spd = 70 + Math.random() * 145;
      this.particles.push({
        kind: i % 2 === 0 ? 'heart' : 'spark',
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 35,
        r: 4.2 + Math.random() * 3.5,
        color: i % 3 === 0 ? '#fff0f6' : i % 2 === 0 ? '#ff4d8d' : '#ff94bd',
        life: 0.32 + Math.random() * 0.22,
        maxLife: 0.54,
        gravity: 160
      });
    }
    this.shockwaves.push({
      x: x,
      y: y,
      rx: 8,
      ry: 8,
      maxRx: 44,
      maxRy: 44,
      color: '#ff6ba6',
      life: 0.24,
      maxLife: 0.24,
      lineWidth: 3.2
    });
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

  EffectsSystem.prototype.spawnDashBurst = function (x, y, dir, form) {
    var isHeart = form === 'heart';
    for (var i = 0; i < 12; i++) {
      this.particles.push({
        kind: isHeart && i % 3 === 0 ? 'heart' : 'spark',
        x: x - dir * 8,
        y: y + (Math.random() - 0.5) * 24,
        vx: -dir * (100 + Math.random() * 190),
        vy: (Math.random() - 0.5) * 80,
        r: 3 + Math.random() * 3.5,
        color: isHeart ? (i % 2 === 0 ? '#ff6ba6' : '#ffe4ef') : i % 2 === 0 ? '#ffd53d' : '#ffffff',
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

  // 千斤坠震地双层冲击波 + 碎石飞溅（兼容 swirl 形态超大震地半径）
  EffectsSystem.prototype.spawnSlamShockwave = function (x, y, radius) {
    var outerRx = radius ? Math.max(148, radius * 0.85) : 148;
    var scale = outerRx / 148;
    this.shockwaves.push({
      x: x,
      y: y - 4,
      rx: 14,
      ry: 6,
      maxRx: outerRx,
      maxRy: Math.round(32 * Math.min(1.6, scale)),
      color: '#ffd53d',
      life: 0.36 + (scale > 1.2 ? 0.1 : 0),
      maxLife: 0.36 + (scale > 1.2 ? 0.1 : 0),
      lineWidth: 6
    });
    this.shockwaves.push({
      x: x,
      y: y - 4,
      rx: 8,
      ry: 4,
      maxRx: Math.round(outerRx * 0.74),
      maxRy: Math.round(22 * Math.min(1.5, scale)),
      color: '#ffffff',
      life: 0.24 + (scale > 1.2 ? 0.08 : 0),
      maxLife: 0.24 + (scale > 1.2 ? 0.08 : 0),
      lineWidth: 3.5
    });

    var count = scale > 1.2 ? 26 : 18;
    for (var i = 0; i < count; i++) {
      var side = i % 2 === 0 ? 1 : -1;
      this.particles.push({
        x: x + side * (6 + Math.random() * 14),
        y: y - 4,
        vx: side * (110 + Math.random() * 240 * Math.min(1.5, scale)),
        vy: -120 - Math.random() * 220,
        r: 3 + Math.random() * 4,
        color: i % 3 === 0 ? '#ffd53d' : '#f5dfb0',
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        gravity: 780
      });
    }
    this.addShake(scale > 1.2 ? 15 : 11);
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

    // 2. 粒子、爱心与水泡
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
      } else if (p.kind === 'heart') {
        ctx.fillStyle = p.color;
        traceHeartPath(ctx, p.x - camX, p.y, p.r * (0.55 + 0.45 * pa));
        ctx.fill();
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
    HeartWave: HeartWave,
    PipeSpawner: PipeSpawner,
    EffectsSystem: EffectsSystem,
    createEnemy: function (spawn) {
      return new Enemy(spawn);
    },
    createPowerup: function (kind, x, y) {
      return new Powerup(kind, x, y);
    },
    createHeartWave: function (x, y, dir, opts) {
      return new HeartWave(x, y, dir, opts);
    },
    updatePipeSpawners: updatePipeSpawners
  };
})(window);
