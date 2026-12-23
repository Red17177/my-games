/**
 * 《足球全明星》B 阵营球星：哈基米 (hajimi_cat)
 * -------------------------------------------------------------------------
 * 视觉锚点（1:1 还原 5人.jpeg 左起第 3 位）：
 * - 全场最矮小灵活（145cm / visualHeight 38.5 / radius 15.5）
 * - 棕灰狸花条纹立姿毛绒猫（严禁穿球衣！纯靠脚底阵营光环识别阵营）
 * - 大三角猫耳 + 额头深棕 M 字狸花纹 + 黄绿大圆眼 + 招牌超大洁白露齿咧嘴笑
 * - 敏捷毛绒猫爪 + 背后高高翘起摇摆的深棕环纹狸花长尾
 * - 键 2 专属技：哈基米鬼魅连闪（冷却 6.8s，0.4s 极速折线窜出钻缝过人或瞬间抢断）
 * - 全程禁用模糊阴影属性；所有轮廓使用 1.5px 手绘深棕描边
 */
(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  var PALETTE = {
    ink: '#2D241E',
    furBase: '#A6937C',
    furShadow: '#86735D',
    furLight: '#C0AF98',
    bellyBeige: '#D6C9B8',
    stripeDark: '#4E3E2E',
    earPink: '#E89898',
    eyeYellowGreen: '#C8BE72',
    eyePupil: '#141414',
    eyeShine: '#FFFFFF',
    teethWhite: '#FFFFFF',
    pawPad: '#D89A9A',
    dashGhost: 'rgba(192, 175, 152, 0.42)',
    dashStreak: 'rgba(255, 245, 200, 0.85)'
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function normDir(x, y, fallbackX, fallbackY) {
    var len = Math.hypot(x || 0, y || 0);
    if (len > 1e-4) {
      return { x: x / len, y: y / len };
    }
    var fl = Math.hypot(fallbackX || 1, fallbackY || 0) || 1;
    return { x: (fallbackX || 1) / fl, y: (fallbackY || 0) / fl };
  }

  // -----------------------------------------------------------------------
  // 键 2 专属技：哈基米鬼魅连闪 (hajimi_dash)
  // -----------------------------------------------------------------------
  var hajimiDashSkill = {
    id: 'hajimi_dash',
    name: '哈基米鬼魅连闪',
    desc: '极速二段折线窜出，有球时钻缝过人、无球时超强敏捷抢断。',
    cooldown: 6.8,
    maxCooldown: 6.8,
    duration: 0.4,

    trigger: function (world, player, api) {
      if (!player) return false;
      player.z = 0;

      var dir = normDir(
        player.vx || player.facingX || player.dirX,
        player.vy || player.facingY || player.dirY,
        player.team === 'A' ? 1 : -1,
        0
      );

      // 折线偏转左右符号交替，灵动多变
      player._hajimiZigSign = (player._hajimiZigSign || 1) * -1;
      player._hajimiDirX = dir.x;
      player._hajimiDirY = dir.y;
      player._hajimiElapsed = 0;
      player._hajimiAfterimages = [];
      player._hajimiGhostAccum = 0;
      player._skillSpeedMult = 1.78;

      var hasBall = !!(world && world.ball && world.ball.ownerId === player.id);
      if (hasBall) {
        player._stealProtectTimer = Math.max(player._stealProtectTimer || 0, 0.44);
      }

      // 第一段斜向高速窜出
      var perpX = -dir.y * player._hajimiZigSign;
      var perpY = dir.x * player._hajimiZigSign;
      var dashSpeed = 355;
      player.vx = (dir.x * 0.86 + perpX * 0.51) * dashSpeed;
      player.vy = (dir.y * 0.86 + perpY * 0.51) * dashSpeed;

      player._hajimiAfterimages.push({
        x: player.x,
        y: player.y,
        facing: dir.x >= 0 ? 1 : -1,
        ttl: 0.28,
        life: 0.28
      });

      if (api && typeof api.pushEvent === 'function') {
        api.pushEvent({
          type: 'star_skill',
          skillId: 'hajimi_dash',
          x: player.x,
          y: player.y,
          z: 0,
          power: 1.0,
          team: player.team,
          playerId: player.id,
          color: '#FDE68A'
        });
      }
      return true;
    },

    onTick: function (world, player, dt, api) {
      if (!player) return;
      player.z = 0;
      var step = dt || 0.016;
      player._hajimiElapsed = (player._hajimiElapsed || 0) + step;
      player._hajimiGhostAccum = (player._hajimiGhostAccum || 0) + step;

      var dirX = player._hajimiDirX || 1;
      var dirY = player._hajimiDirY || 0;
      // 0.20s 中点瞬间切换折线方向（两段鬼魅变向）
      var phaseSign = player._hajimiElapsed < 0.20
        ? (player._hajimiZigSign || 1)
        : -(player._hajimiZigSign || 1);

      var perpX = -dirY * phaseSign;
      var perpY = dirX * phaseSign;
      var dashSpeed = 350;
      var moveDir = normDir(dirX * 0.85 + perpX * 0.52, dirY * 0.85 + perpY * 0.52, dirX, dirY);

      player.vx = moveDir.x * dashSpeed;
      player.vy = moveDir.y * dashSpeed;
      player._skillSpeedMult = 1.78;

      // 记录残影位置（最多保留 4 个）
      if (!Array.isArray(player._hajimiAfterimages)) {
        player._hajimiAfterimages = [];
      }
      if (player._hajimiGhostAccum >= 0.065) {
        player._hajimiGhostAccum = 0;
        player._hajimiAfterimages.push({
          x: player.x,
          y: player.y,
          facing: moveDir.x >= 0 ? 1 : -1,
          ttl: 0.26,
          life: 0.26
        });
        if (player._hajimiAfterimages.length > 4) {
          player._hajimiAfterimages.shift();
        }
      }
      for (var g = player._hajimiAfterimages.length - 1; g >= 0; g--) {
        player._hajimiAfterimages[g].ttl -= step;
        if (player._hajimiAfterimages[g].ttl <= 0) {
          player._hajimiAfterimages.splice(g, 1);
        }
      }

      if (!world || !world.ball) return;
      var ball = world.ball;

      // 情况 A：有球状态 —— 贴脚稳控钻缝过人
      if (ball.ownerId === player.id) {
        player._stealProtectTimer = Math.max(player._stealProtectTimer || 0, 0.12);
        ball.x = player.x + moveDir.x * 13.5;
        ball.y = player.y + moveDir.y * 13.5;
        ball.z = 0;
        return;
      }

      // 情况 B：无球状态 —— 大幅强化正面敏捷断球 / 抢断判定（半径 54px）
      var distToBall = Math.hypot(ball.x - player.x, ball.y - player.y);
      if (distToBall <= 54 && (ball.z || 0) <= 28) {
        var stolen = false;

        if (ball.ownerId && Array.isArray(world.players)) {
          // 寻找当前持球对手
          var holder = null;
          for (var i = 0; i < world.players.length; i++) {
            if (world.players[i] && world.players[i].id === ball.ownerId) {
              holder = world.players[i];
              break;
            }
          }
          if (holder && holder.team !== player.team && !(holder._stealProtectTimer > 0)) {
            ball.ownerId = player.id;
            ball.lastTouchId = player.id;
            ball.lastTouchPlayerId = player.id;
            ball.lastTouchTeam = player.team;
            ball.pickupCooldown = 0.22;
            ball.x = player.x + moveDir.x * 13;
            ball.y = player.y + moveDir.y * 13;
            ball.z = 0;
            ball.vx = player.vx * 0.5;
            ball.vy = player.vy * 0.5;
            ball.vz = 0;
            holder._stunTimer = Math.max(holder._stunTimer || 0, 0.28);
            player._stealProtectTimer = Math.max(player._stealProtectTimer || 0, 0.35);
            stolen = true;
          }
        } else if (!ball.ownerId) {
          // 瞬间截获无主地滚球/低空球
          ball.ownerId = player.id;
          ball.lastTouchId = player.id;
          ball.lastTouchPlayerId = player.id;
          ball.lastTouchTeam = player.team;
          ball.pickupCooldown = 0.2;
          ball.x = player.x + moveDir.x * 13;
          ball.y = player.y + moveDir.y * 13;
          ball.z = 0;
          ball.vx = player.vx * 0.5;
          ball.vy = player.vy * 0.5;
          ball.vz = 0;
          player._stealProtectTimer = Math.max(player._stealProtectTimer || 0, 0.3);
          stolen = true;
        }

        if (stolen && api && typeof api.pushEvent === 'function') {
          api.pushEvent({
            type: 'steal',
            x: player.x,
            y: player.y,
            z: 0,
            power: 1.0,
            team: player.team,
            playerId: player.id,
            color: '#FDE68A'
          });
        }
      }
    },

    onEnd: function (world, player) {
      if (!player) return;
      player.z = 0;
      player._skillSpeedMult = 1;
      player._hajimiElapsed = 0;
      player._hajimiGhostAccum = 0;
    }
  };

  // -----------------------------------------------------------------------
  // 辅助绘图函数（纯手绘描边，无模糊阴影）
  // -----------------------------------------------------------------------
  function drawDashAfterimages(ctx, player, anim) {
    var ghosts = player && player._hajimiAfterimages;
    var isDashing = !!(player && player._starSkillActive);
    if ((!ghosts || ghosts.length === 0) && !isDashing) return;

    var px = (player && player.x) || 0;
    var py = (player && player.y) || 0;

    ctx.save();
    if (ghosts && ghosts.length > 0) {
      for (var i = ghosts.length - 1; i >= 0; i--) {
        var g = ghosts[i];
        if (!isDashing) {
          g.ttl -= 0.016;
          if (g.ttl <= 0) {
            ghosts.splice(i, 1);
            continue;
          }
        }
        var alpha = clamp(g.ttl / (g.life || 0.26), 0, 1);
        var lx = g.x - px;
        var ly = g.y - py;
        if (Math.hypot(lx, ly) > 180) continue;

        ctx.save();
        ctx.translate(lx, ly);
        ctx.globalAlpha = alpha * 0.48;

        // 简化猫咪剪影残影（大三角耳 + 圆身）
        ctx.fillStyle = PALETTE.furLight;
        ctx.strokeStyle = PALETTE.stripeDark;
        ctx.lineWidth = 1.2;

        ctx.beginPath();
        ctx.ellipse(0, -13, 10.5, 11.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, -26.5, 9.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 残影双耳
        ctx.beginPath();
        ctx.moveTo(-8.5, -31);
        ctx.lineTo(-9.8, -38.5);
        ctx.lineTo(-2.5, -34.5);
        ctx.closePath();
        ctx.moveTo(8.5, -31);
        ctx.lineTo(9.8, -38.5);
        ctx.lineTo(2.5, -34.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.restore();
      }
    }

    // 冲刺折线猫爪风痕
    if (isDashing) {
      var facing = (anim && anim.facing) || 1;
      ctx.strokeStyle = PALETTE.dashStreak;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      for (var s = 0; s < 3; s++) {
        var sy = -8 - s * 9;
        ctx.beginPath();
        ctx.moveTo(-facing * 12, sy);
        ctx.lineTo(-facing * 24, sy - 2.5);
        ctx.lineTo(-facing * 31, sy + 1.5);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawTabbyTail(ctx, x, y, sway, isBack) {
    ctx.save();
    ctx.translate(x, y);

    var tipX = (isBack ? 2.5 : -13.5) + Math.sin(sway) * 4.5;
    var tipY = -17.5 + Math.cos(sway * 1.4) * 2.2;
    var ctrlX = (isBack ? 8.5 : -11.5) + Math.sin(sway * 0.7) * 2.8;
    var ctrlY = -4.5;

    // 尾巴粗轮廓（深棕描边 + 棕灰毛绒填充）
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
    ctx.lineWidth = 7.4;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
    ctx.lineWidth = 4.6;
    ctx.strokeStyle = PALETTE.furBase;
    ctx.stroke();

    // 狸花环纹（4 道深棕环带）
    ctx.strokeStyle = PALETTE.stripeDark;
    ctx.lineWidth = 2.0;
    var steps = [0.28, 0.5, 0.72, 0.92];
    for (var i = 0; i < steps.length; i++) {
      var t = steps[i];
      var omt = 1 - t;
      var px = omt * omt * 0 + 2 * omt * t * ctrlX + t * t * tipX;
      var py = omt * omt * 0 + 2 * omt * t * ctrlY + t * t * tipY;
      // 切线法向
      var tx = 2 * omt * ctrlX + 2 * t * (tipX - ctrlX);
      var ty = 2 * omt * ctrlY + 2 * t * (tipY - ctrlY);
      var tl = Math.hypot(tx, ty) || 1;
      var nx = -ty / tl;
      var ny = tx / tl;

      ctx.beginPath();
      ctx.moveTo(px - nx * 2.1, py - ny * 2.1);
      ctx.lineTo(px + nx * 2.1, py + ny * 2.1);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawCatPaw(ctx, x, y, rot, isArm) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);

    var rx = isArm ? 3.5 : 4.2;
    var ry = isArm ? 5.2 : 3.2;

    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.furBase;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();

    // 狸花肢节虎斑条纹
    ctx.strokeStyle = PALETTE.stripeDark;
    ctx.lineWidth = 1.25;
    ctx.lineCap = 'round';
    if (isArm) {
      ctx.beginPath();
      ctx.moveTo(-2.3, -1.6);
      ctx.lineTo(2.3, -1.2);
      ctx.moveTo(-2.1, 1.0);
      ctx.lineTo(2.1, 1.4);
      ctx.stroke();
      // 浅米白爪尖
      ctx.beginPath();
      ctx.ellipse(0, 3.3, 2.3, 1.4, 0, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.bellyBeige;
      ctx.fill();
    } else {
      // 后脚掌浅米白趾端 + 趾缝
      ctx.beginPath();
      ctx.ellipse(0, 0.9, 2.8, 1.6, 0, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.bellyBeige;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-1.1, 0.6);
      ctx.lineTo(-1.2, 2.6);
      ctx.moveTo(1.1, 0.6);
      ctx.lineTo(1.2, 2.6);
      ctx.lineWidth = 1.0;
      ctx.strokeStyle = PALETTE.ink;
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawHajimiHead(ctx, cx, cy, isBack, facing, isDashing) {
    ctx.save();
    ctx.translate(cx, cy);

    // 1) 标志性大三角猫耳（左耳与右耳，耳尖直达头顶 y = -38.5）
    var earSides = [-1, 1];
    for (var i = 0; i < 2; i++) {
      var s = earSides[i];
      ctx.beginPath();
      ctx.moveTo(s * 9.8, -3.5);
      ctx.quadraticCurveTo(s * 11.4, -10.5, s * 8.4, -14.8);
      ctx.quadraticCurveTo(s * 4.5, -12.6, s * 2.4, -8.8);
      ctx.closePath();
      ctx.fillStyle = PALETTE.furBase;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // 淡粉内耳（仅非背面）
      if (!isBack) {
        ctx.beginPath();
        ctx.moveTo(s * 8.4, -5.0);
        ctx.quadraticCurveTo(s * 9.3, -9.2, s * 7.6, -12.2);
        ctx.quadraticCurveTo(s * 5.2, -10.4, s * 4.0, -7.8);
        ctx.closePath();
        ctx.fillStyle = PALETTE.earPink;
        ctx.fill();
      }
    }

    // 2) 圆润毛绒猫头主体（略宽圆润脸颊）
    ctx.beginPath();
    ctx.ellipse(0, -1.2, 11.2, 9.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.furBase;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();

    // 背面视角：后脑勺深棕狸花条纹
    if (isBack) {
      ctx.strokeStyle = PALETTE.stripeDark;
      ctx.lineWidth = 1.65;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-4.8, -8.8);
      ctx.quadraticCurveTo(0, -6.2, 4.8, -8.8);
      ctx.moveTo(-6.8, -4.6);
      ctx.quadraticCurveTo(0, -2.5, 6.8, -4.6);
      ctx.moveTo(-6.0, 0.2);
      ctx.quadraticCurveTo(0, 1.8, 6.0, 0.2);
      ctx.moveTo(0, -9.8);
      ctx.lineTo(0, 4.5);
      ctx.stroke();
      ctx.restore();
      return;
    }

    var lookX = clamp((facing || 0) * 0.85, -1.1, 1.1);

    // 3) 浅米白嘴周毛绒区
    ctx.beginPath();
    ctx.ellipse(lookX * 0.4, 3.0, 7.6, 4.7, 0, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.bellyBeige;
    ctx.fill();

    // 4) 额头经典深棕 "M" 字狸花斑纹
    ctx.strokeStyle = PALETTE.stripeDark;
    ctx.lineWidth = 1.55;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-4.4 + lookX * 0.25, -8.8);
    ctx.lineTo(-2.6 + lookX * 0.25, -5.6);
    ctx.lineTo(0 + lookX * 0.25, -8.2);
    ctx.lineTo(2.6 + lookX * 0.25, -5.6);
    ctx.lineTo(4.4 + lookX * 0.25, -8.8);
    ctx.stroke();

    // 两侧脸颊 2 道水平狸花条纹
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(-10.2, -1.2);
    ctx.lineTo(-7.2, -0.8);
    ctx.moveTo(-10.0, 1.4);
    ctx.lineTo(-7.0, 1.4);
    ctx.moveTo(10.2, -1.2);
    ctx.lineTo(7.2, -0.8);
    ctx.moveTo(10.0, 1.4);
    ctx.lineTo(7.0, 1.4);
    ctx.stroke();

    // 5) 黄绿圆大眼（带点狡黠鬼魅感）
    var eyeX = [-4.2 + lookX * 0.45, 4.2 + lookX * 0.45];
    for (var e = 0; e < 2; e++) {
      var ex = eyeX[e];
      var ey = -2.2;
      ctx.beginPath();
      ctx.ellipse(ex, ey, 2.7, isDashing ? 2.2 : 2.6, 0, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.eyeYellowGreen;
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = PALETTE.ink;
      ctx.stroke();

      // 黑色竖圆瞳孔
      ctx.beginPath();
      ctx.ellipse(ex + lookX * 0.3, ey, 1.15, 1.75, 0, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.eyePupil;
      ctx.fill();

      // 眼内高光
      ctx.fillStyle = PALETTE.eyeShine;
      ctx.beginPath();
      ctx.arc(ex - 0.8 + lookX * 0.2, ey - 0.9, 0.72, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6) 小粉红倒三角猫鼻
    ctx.beginPath();
    ctx.moveTo(-1.35 + lookX * 0.45, 0.35);
    ctx.lineTo(1.35 + lookX * 0.45, 0.35);
    ctx.lineTo(lookX * 0.45, 1.75);
    ctx.closePath();
    ctx.fillStyle = PALETTE.earPink;
    ctx.fill();
    ctx.lineWidth = 0.95;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();

    // 7) 招牌超大洁白露齿咧嘴笑（哈基米核心灵魂表情！）
    var gx = lookX * 0.45;
    var gy = 4.35;
    var gw = isDashing ? 6.6 : 6.1;
    var gh = isDashing ? 2.65 : 2.35;

    ctx.beginPath();
    ctx.moveTo(gx - gw, gy - 0.9);
    ctx.quadraticCurveTo(gx, gy - 1.9, gx + gw, gy - 0.9);
    ctx.quadraticCurveTo(gx + gw * 0.85, gy + gh + 0.5, gx, gy + gh);
    ctx.quadraticCurveTo(gx - gw * 0.85, gy + gh + 0.5, gx - gw, gy - 0.9);
    ctx.closePath();
    ctx.fillStyle = PALETTE.teethWhite;
    ctx.fill();
    ctx.lineWidth = 1.35;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 整齐细密牙缝竖线 + 咧嘴嘴角微勾
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    var toothOffsets = [-3.6, -1.8, 0, 1.8, 3.6];
    for (var ti = 0; ti < toothOffsets.length; ti++) {
      var tx = gx + toothOffsets[ti];
      ctx.moveTo(tx, gy - 1.25);
      ctx.lineTo(tx, gy + gh - 0.15);
    }
    ctx.stroke();

    ctx.restore();
  }

  function drawStunStars(ctx, yTop, time) {
    ctx.save();
    ctx.translate(0, yTop - 5);
    for (var i = 0; i < 3; i++) {
      var ang = time * 5.6 + (i * Math.PI * 2) / 3;
      var sx = Math.cos(ang) * 9.5;
      var sy = Math.sin(ang) * 3.0;
      ctx.fillStyle = '#FDE047';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // -----------------------------------------------------------------------
  // 主绘制函数：customDraw(ctx, player, anim, helpers)
  // 原点 (0, 0) 在脚底，耳尖头顶 y = -38.5（全场最矮小）
  // -----------------------------------------------------------------------
  function customDraw(ctx, player, anim, helpers) {
    anim = anim || {};
    var time = anim.time || 0;
    var stride = anim.stride || 0;
    var speedRatio = clamp(anim.speedRatio || 0, 0, 1.5);
    var facing = anim.facing || 1;
    var isBack = !!anim.isBack;
    var state = anim.state || 'idle';
    var isDashing = !!(player && player._starSkillActive);

    // 1) 鬼魅连闪折线残影与速度风痕
    drawDashAfterimages(ctx, player, anim);

    // 2) 脚底阴影与阵营圆环（不穿球衣，完全依靠脚下光环分辨阵营）
    if (helpers && typeof helpers.drawShadow === 'function') {
      helpers.drawShadow(ctx, 12.2, 4.4);
    }
    if (helpers && typeof helpers.drawTeamRing === 'function') {
      helpers.drawTeamRing(ctx, player, anim);
    }

    // 灵动小碎步节拍
    var stepPhase = stride * 1.35;
    var bobY = isDashing
      ? -1.8 + Math.sin(time * 22) * 0.8
      : -Math.abs(Math.sin(stepPhase)) * (0.9 + 2.2 * speedRatio);
    var bodyLean = isDashing
      ? facing * 0.24
      : (state === 'kick' ? facing * 0.16 : Math.sin(stepPhase) * 0.05 * speedRatio);
    var tailSway = time * (isDashing ? 16 : 6.2 + speedRatio * 5.0);

    var leftLegY = -2.4 - Math.max(0, Math.sin(stepPhase)) * 3.2 * speedRatio;
    var rightLegY = -2.4 - Math.max(0, -Math.sin(stepPhase)) * 3.2 * speedRatio;
    var leftLegX = -4.6 + Math.cos(stepPhase) * 2.5 * speedRatio;
    var rightLegX = 4.6 - Math.cos(stepPhase) * 2.5 * speedRatio;

    ctx.save();
    ctx.translate(0, bobY);

    // 3) 背后高高翘起的虎斑长尾（正面时在身躯后层）
    if (!isBack) {
      drawTabbyTail(ctx, -facing * 5.2, -7.2, tailSway, false);
    }

    // 4) 短小敏捷后猫爪
    drawCatPaw(ctx, leftLegX, leftLegY, -0.08 + bodyLean * 0.3, false);
    drawCatPaw(ctx, rightLegX, rightLegY, 0.08 + bodyLean * 0.3, false);

    // 5) 棕灰狸花立姿毛绒猫躯干（不穿球衣！）
    ctx.save();
    ctx.translate(0, -4.5);
    ctx.rotate(bodyLean);

    // 后层小猫臂
    var armSwing = Math.sin(stepPhase) * (0.28 + 0.42 * speedRatio);
    drawCatPaw(ctx, -9.8, -10.6, 0.25 + armSwing, true);
    drawCatPaw(ctx, 9.8, -10.6, -0.25 - armSwing, true);

    // 圆胖毛绒猫身体
    ctx.beginPath();
    ctx.ellipse(0, -9.2, 9.8, 10.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.furBase;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();

    if (!isBack) {
      // 正面：浅米白毛绒圆肚皮
      ctx.beginPath();
      ctx.ellipse(0, -8.2, 6.4, 7.6, 0, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.bellyBeige;
      ctx.fill();

      // 身体两侧深棕狸花侧斑
      ctx.strokeStyle = PALETTE.stripeDark;
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-9.2, -12.4);
      ctx.lineTo(-6.2, -11.6);
      ctx.moveTo(-9.5, -8.8);
      ctx.lineTo(-6.6, -8.4);
      ctx.moveTo(9.2, -12.4);
      ctx.lineTo(6.2, -11.6);
      ctx.moveTo(9.5, -8.8);
      ctx.lineTo(6.6, -8.4);
      ctx.stroke();
    } else {
      // 背面：背部清晰狸花脊线与横斑
      ctx.strokeStyle = PALETTE.stripeDark;
      ctx.lineWidth = 1.65;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -17.5);
      ctx.lineTo(0, -2.5);
      ctx.moveTo(-6.4, -14.2);
      ctx.quadraticCurveTo(0, -12.6, 6.4, -14.2);
      ctx.moveTo(-7.6, -9.6);
      ctx.quadraticCurveTo(0, -8.0, 7.6, -9.6);
      ctx.moveTo(-6.6, -5.0);
      ctx.quadraticCurveTo(0, -3.8, 6.6, -5.0);
      ctx.stroke();
    }

    // 6) 大头狸花猫头（主体偏移 -4.5，头中心 -19.2，耳尖 -14.8 => 合计 y = -38.5）
    drawHajimiHead(ctx, 0, -19.2, isBack, facing, isDashing);

    ctx.restore(); // 结束身体倾角

    // 背面时尾巴画在身躯前景，增强立体感
    if (isBack) {
      drawTabbyTail(ctx, 2.0, -7.2, tailSway, true);
    }

    ctx.restore(); // 结束 bobY

    // 7) 眩晕状态星星
    if (player && player._stunTimer > 0) {
      drawStunStars(ctx, -38.5, time);
    }
  }

  // -----------------------------------------------------------------------
  // 注册球星规格
  // -----------------------------------------------------------------------
  var spec = {
    id: 'hajimi_cat',
    name: '哈基米',
    faction: 'B',
    camp: 'B',
    role: 'FW',
    number: 33,
    heightCm: 145,
    visualHeight: 38.5,
    widthScale: 0.96,
    radius: 15.5,
    tagline: '全场最矮小灵动的咧嘴笑狸花猫，极速钻缝与鬼魅断球王',
    stats: {
      speed: 91,
      shoot: 77,
      pass: 76,
      dribble: 90,
      defense: 76,
      stamina: 74
    },
    visual: {
      customDraw: customDraw,
      primaryColor: PALETTE.furBase,
      secondaryColor: PALETTE.bellyBeige,
      accentColor: PALETTE.stripeDark
    },
    starSkill: hajimiDashSkill,
    skills: {
      skill1: {
        id: 'hajimi_pounce',
        name: '猫爪疾扑',
        desc: '贴地敏捷抢点。'
      },
      skill2: hajimiDashSkill,
      ult: {
        id: 'hajimi_phantom_rush',
        name: '狸花鬼影连闪',
        desc: '以极致小身材穿梭防线。'
      }
    }
  };

  if (FAS.Roster && typeof FAS.Roster.registerStar === 'function') {
    FAS.Roster.registerStar(spec);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
