/**
 * 《足球全明星》B 阵营球星：臭企鹅 (stinky_penguin)
 * -------------------------------------------------------------------------
 * 视觉锚点（1:1 还原 5人.jpeg 左起第 4 位）：
 * - 灰棕碎刘海齐耳短发 + 红棕大眼乖巧微笑的二次元少女头（严禁画成普通企鹅头或鸟喙！）
 * - 无缝衔接黑白圆润企鹅身体：深灰黑背部与垂落修长黑鳍翼 + 淡鹅黄过渡奶白大肚皮
 * - 橘黄三趾蹼状企鹅脚，奔跑时高频左右摇摆但头部始终淡定微笑
 * - 键 2 专属技：企鹅冰面滑步（冷却 7.5s，向前丝滑冰滑摆脱铲球并留下减速淡蓝冰痕）
 * - 全程禁用模糊阴影属性；所有轮廓使用 1.5px 手绘深色描边
 */
(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  var PALETTE = {
    ink: '#1F2229',
    hairBase: '#6B5B53',
    hairShadow: '#4A3E38',
    hairHighlight: '#8B7970',
    skin: '#FCE6D8',
    skinShade: '#F0CEBC',
    blush: '#F4A9A8',
    eyeIris: '#9E5B65',
    eyePupil: '#3A2026',
    eyeShine: '#FFFFFF',
    mouth: '#8A4E55',
    penguinBlack: '#262930',
    penguinHighlight: '#3C414C',
    bellyWhite: '#FBF8EE',
    chestYellow: '#F7E8B5',
    bellyShade: '#E7E1D1',
    feetOrange: '#F58220',
    feetShadow: '#D66910',
    iceCore: 'rgba(188, 235, 255, 0.72)',
    iceEdge: 'rgba(125, 211, 252, 0.85)',
    iceSparkle: '#FFFFFF'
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
  // 键 2 专属技：企鹅冰面滑步 (penguin_glide)
  // -----------------------------------------------------------------------
  var penguinGlideSkill = {
    id: 'penguin_glide',
    name: '企鹅冰面滑步',
    desc: '向前丝滑冰面滑行，免疫正面铲球并在身后留下淡蓝减速冰痕。',
    cooldown: 7.5,
    maxCooldown: 7.5,
    duration: 0.55,

    trigger: function (world, player, api) {
      if (!player) return false;
      player.z = 0;

      var dir = normDir(
        player.vx || player.facingX || player.dirX,
        player.vy || player.facingY || player.dirY,
        player.team === 'A' ? 1 : -1,
        0
      );

      player._glideDirX = dir.x;
      player._glideDirY = dir.y;
      player._glideElapsed = 0;
      player._glideDropAccum = 0;
      player._skillSpeedMult = 1.62;
      player._stealProtectTimer = Math.max(player._stealProtectTimer || 0, 0.58);

      // 丝滑初速度脉冲（保持地面滑行）
      var baseBurst = 285;
      player.vx = dir.x * baseBurst;
      player.vy = dir.y * baseBurst;

      // 初始化或延续冰痕队列
      if (!Array.isArray(player._iceTrail)) {
        player._iceTrail = [];
      }
      var now = (world && typeof world.time === 'number') ? world.time : 0;
      player._iceTrail.push({
        x: player.x,
        y: player.y,
        r: 18,
        createdAt: now,
        life: 2.1,
        ttl: 2.1
      });
      if (player._iceTrail.length > 14) {
        player._iceTrail.shift();
      }

      if (api && typeof api.pushEvent === 'function') {
        api.pushEvent({
          type: 'star_skill',
          skillId: 'penguin_glide',
          x: player.x,
          y: player.y,
          z: 0,
          power: 1.0,
          team: player.team,
          playerId: player.id,
          color: '#7DD3FC'
        });
      }
      return true;
    },

    onTick: function (world, player, dt, api) {
      if (!player) return;
      player.z = 0;
      var step = dt || 0.016;
      player._glideElapsed = (player._glideElapsed || 0) + step;
      player._glideDropAccum = (player._glideDropAccum || 0) + step;

      // 允许玩家在滑行期间微调方向，同时保持强劲顺滑推进
      var curDir = normDir(
        (player.vx || 0) * 0.55 + (player._glideDirX || 1) * 140,
        (player.vy || 0) * 0.55 + (player._glideDirY || 0) * 140,
        player._glideDirX || 1,
        player._glideDirY || 0
      );
      player._glideDirX = curDir.x;
      player._glideDirY = curDir.y;

      var progress = clamp(player._glideElapsed / 0.55, 0, 1);
      var glideSpeed = 295 * (1 - 0.18 * progress);
      player.vx = curDir.x * glideSpeed;
      player.vy = curDir.y * glideSpeed;
      player._skillSpeedMult = 1.62;
      player._stealProtectTimer = Math.max(player._stealProtectTimer || 0, 0.12);

      // 带球时保持球稳稳吸附在企鹅脚前
      if (world && world.ball && world.ball.ownerId === player.id) {
        world.ball.x = player.x + curDir.x * 16;
        world.ball.y = player.y + curDir.y * 16;
        world.ball.z = 0;
      }

      // 每 0.065s 留下一块淡蓝冰面节点
      if (!Array.isArray(player._iceTrail)) {
        player._iceTrail = [];
      }
      var now = (world && typeof world.time === 'number') ? world.time : 0;
      if (player._glideDropAccum >= 0.065) {
        player._glideDropAccum = 0;
        player._iceTrail.push({
          x: player.x - curDir.x * 8,
          y: player.y - curDir.y * 8,
          r: 17 + (player._iceTrail.length % 3) * 2,
          createdAt: now,
          life: 2.1,
          ttl: 2.1
        });
        if (player._iceTrail.length > 14) {
          player._iceTrail.shift();
        }
      }

      // 更新冰痕寿命并对踩入冰痕的敌方球员施加 25% 减速
      for (var i = player._iceTrail.length - 1; i >= 0; i--) {
        player._iceTrail[i].ttl -= step;
        if (player._iceTrail[i].ttl <= 0) {
          player._iceTrail.splice(i, 1);
        }
      }

      if (world && Array.isArray(world.players) && player._iceTrail.length > 0) {
        for (var pIdx = 0; pIdx < world.players.length; pIdx++) {
          var opp = world.players[pIdx];
          if (!opp || opp.id === player.id || opp.team === player.team) continue;
          var onIce = false;
          for (var tIdx = 0; tIdx < player._iceTrail.length; tIdx++) {
            var node = player._iceTrail[tIdx];
            var dist = Math.hypot(opp.x - node.x, opp.y - node.y);
            if (dist <= 34) {
              onIce = true;
              break;
            }
          }
          if (onIce) {
            // 温和阻尼减速 25%，不污染对手的 _skillSpeedMult
            var damp = Math.pow(0.75, clamp(step * 12, 0.15, 1.0));
            opp.vx = (opp.vx || 0) * damp;
            opp.vy = (opp.vy || 0) * damp;
          }
        }
      }
    },

    onEnd: function (world, player) {
      if (!player) return;
      player.z = 0;
      player._skillSpeedMult = 1;
      player._glideElapsed = 0;
      player._glideDropAccum = 0;
    }
  };

  // -----------------------------------------------------------------------
  // 辅助绘图函数（纯手绘描边，无模糊阴影）
  // -----------------------------------------------------------------------
  function drawIceTrail(ctx, player, anim) {
    var trail = player && player._iceTrail;
    var isGliding = !!(player && player._starSkillActive);
    if ((!trail || trail.length === 0) && !isGliding) return;

    ctx.save();
    // 1) 绘制世界坐标转换到脚底局部坐标的淡蓝冰痕
    if (trail && trail.length > 0) {
      var px = player.x || 0;
      var py = player.y || 0;
      var now = (anim && typeof anim.time === 'number') ? anim.time : 0;

      for (var i = trail.length - 1; i >= 0; i--) {
        var node = trail[i];
        // 在技能结束后也能平滑淡出并清理
        if (!isGliding) {
          node.ttl -= 0.016;
          if (node.ttl <= 0) {
            trail.splice(i, 1);
            continue;
          }
        }
        var alpha = clamp(node.ttl / (node.life || 2.1), 0, 1);
        var lx = node.x - px;
        var ly = node.y - py;
        // 避免超远距离残留
        if (Math.hypot(lx, ly) > 260) continue;

        ctx.save();
        ctx.translate(lx, ly);
        ctx.globalAlpha = alpha * 0.72;

        // 冰霜椭圆片
        ctx.beginPath();
        ctx.ellipse(0, 0, node.r * 1.12, node.r * 0.56, 0, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.iceCore;
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = PALETTE.iceEdge;
        ctx.stroke();

        // 冰晶高光菱形
        var twinkle = 0.65 + 0.35 * Math.sin(now * 8 + i * 1.7);
        ctx.globalAlpha = alpha * twinkle * 0.9;
        ctx.fillStyle = PALETTE.iceSparkle;
        ctx.beginPath();
        ctx.moveTo(0, -3.5);
        ctx.lineTo(2.4, 0);
        ctx.lineTo(0, 3.5);
        ctx.lineTo(-2.4, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // 2) 滑行瞬间脚下冷气弧线
    if (isGliding) {
      var facing = (anim && anim.facing) || 1;
      var t = (anim && anim.time) || 0;
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.9)';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      for (var k = 0; k < 3; k++) {
        var offset = ((t * 40 + k * 9) % 24);
        ctx.beginPath();
        ctx.moveTo(-facing * (8 + offset * 0.6), -2 - k * 3.5);
        ctx.lineTo(-facing * (18 + offset), -1.5 - k * 3.5);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawWebbedFoot(ctx, x, y, rot, scaleX) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scaleX || 1, 1);

    // 橘黄三趾企鹅脚蹼（手绘 1.5px 描边）
    ctx.beginPath();
    ctx.moveTo(-3.2, -2.5);
    ctx.lineTo(3.2, -2.5);
    // 右趾
    ctx.quadraticCurveTo(6.8, -0.5, 7.6, 2.2);
    ctx.quadraticCurveTo(5.0, 3.3, 3.4, 2.0);
    // 中趾
    ctx.quadraticCurveTo(1.8, 4.1, 0.0, 4.0);
    ctx.quadraticCurveTo(-1.8, 4.1, -3.4, 2.0);
    // 左趾
    ctx.quadraticCurveTo(-5.0, 3.3, -7.2, 2.0);
    ctx.quadraticCurveTo(-6.4, -0.5, -3.2, -2.5);
    ctx.closePath();

    ctx.fillStyle = PALETTE.feetOrange;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 脚背柔和阴影与趾间线条
    ctx.beginPath();
    ctx.moveTo(-1.6, -1.2);
    ctx.lineTo(-2.6, 1.8);
    ctx.moveTo(1.6, -1.2);
    ctx.lineTo(2.6, 1.8);
    ctx.lineWidth = 1.0;
    ctx.strokeStyle = PALETTE.feetShadow;
    ctx.stroke();

    ctx.restore();
  }

  function drawFlipper(ctx, x, y, rot, flipX) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(flipX || 1, 1);

    // 修长微弯下垂的黑鳍翼
    ctx.beginPath();
    ctx.moveTo(0, -1.5);
    ctx.bezierCurveTo(3.8, 0.5, 5.6, 8.8, 3.2, 16.2);
    ctx.bezierCurveTo(1.6, 18.6, -1.0, 17.5, -1.6, 14.2);
    ctx.bezierCurveTo(-2.2, 8.5, -2.6, 2.8, 0, -1.5);
    ctx.closePath();

    ctx.fillStyle = PALETTE.penguinBlack;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 鳍翼边缘微高光
    ctx.beginPath();
    ctx.moveTo(1.6, 1.8);
    ctx.quadraticCurveTo(3.4, 7.6, 2.2, 13.5);
    ctx.lineWidth = 1.0;
    ctx.strokeStyle = PALETTE.penguinHighlight;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.restore();
  }

  function drawAnimeGirlHead(ctx, cx, cy, isBack, facing, blink, isGliding) {
    ctx.save();
    ctx.translate(cx, cy);

    var headR = 11.2;

    // 1) 后发底轮廓（灰棕齐耳短发，包裹脖颈上方）
    ctx.beginPath();
    ctx.moveTo(-11.8, -1.5);
    ctx.bezierCurveTo(-13.4, -8.8, -8.5, -14.2, 0, -14.0);
    ctx.bezierCurveTo(8.5, -14.2, 13.4, -8.8, 11.8, -1.5);
    ctx.bezierCurveTo(12.2, 4.2, 9.8, 8.6, 6.2, 9.8);
    ctx.lineTo(3.2, 7.2);
    ctx.lineTo(-3.2, 7.2);
    ctx.lineTo(-6.2, 9.8);
    ctx.bezierCurveTo(-9.8, 8.6, -12.2, 4.2, -11.8, -1.5);
    ctx.closePath();
    ctx.fillStyle = PALETTE.hairShadow;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineJoin = 'round';
    ctx.stroke();

    if (isBack) {
      // 背面视角：完整灰棕齐耳短发 + 细腻碎发尾 + 柔和发丝高光弧
      ctx.beginPath();
      ctx.arc(0, -2.2, headR + 0.6, Math.PI * 0.96, Math.PI * 2.04);
      ctx.bezierCurveTo(12.4, 3.8, 10.2, 8.6, 6.4, 9.4);
      ctx.lineTo(3.8, 7.0);
      ctx.lineTo(1.2, 9.5);
      ctx.lineTo(-1.4, 7.2);
      ctx.lineTo(-4.2, 9.6);
      ctx.lineTo(-6.6, 8.2);
      ctx.bezierCurveTo(-10.2, 8.4, -12.4, 3.8, -11.8, -1.8);
      ctx.closePath();
      ctx.fillStyle = PALETTE.hairBase;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = PALETTE.ink;
      ctx.stroke();

      // 背面高光发环
      ctx.beginPath();
      ctx.arc(0, -3.5, 8.2, Math.PI * 1.18, Math.PI * 1.82);
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = PALETTE.hairHighlight;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.restore();
      return;
    }

    // 2) 少女鹅蛋脸（白皙细腻）
    ctx.beginPath();
    ctx.moveTo(-9.2, -3.0);
    ctx.bezierCurveTo(-9.5, 3.8, -5.6, 8.6, 0, 9.2);
    ctx.bezierCurveTo(5.6, 8.6, 9.5, 3.8, 9.2, -3.0);
    ctx.bezierCurveTo(8.8, -9.2, 5.2, -11.4, 0, -11.4);
    ctx.bezierCurveTo(-5.2, -11.4, -8.8, -9.2, -9.2, -3.0);
    ctx.closePath();
    ctx.fillStyle = PALETTE.skin;
    ctx.fill();
    ctx.lineWidth = 1.45;
    ctx.strokeStyle = PALETTE.ink;
    ctx.stroke();

    // 3) 脸颊柔粉色腮红
    ctx.fillStyle = PALETTE.blush;
    ctx.globalAlpha = 0.52;
    ctx.beginPath();
    ctx.ellipse(-5.5, 3.4, 2.2, 1.15, 0, 0, Math.PI * 2);
    ctx.ellipse(5.5, 3.4, 2.2, 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // 4) 红棕/豆沙粉二次元大眼睛（微朝向偏移）
    var lookOffset = clamp((facing || 0) * 0.85, -1.1, 1.1);
    var eyePositions = [-4.2 + lookOffset * 0.45, 4.2 + lookOffset * 0.45];
    for (var e = 0; e < 2; e++) {
      var ex = eyePositions[e];
      var ey = 0.4;
      if (blink) {
        ctx.beginPath();
        ctx.moveTo(ex - 2.3, ey + 0.3);
        ctx.quadraticCurveTo(ex, ey - 1.2, ex + 2.3, ey + 0.3);
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineCap = 'round';
        ctx.stroke();
      } else {
        // 眼白
        ctx.beginPath();
        ctx.ellipse(ex, ey, 2.6, 3.0, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();

        // 红棕大虹膜
        ctx.beginPath();
        ctx.ellipse(ex + lookOffset * 0.28, ey + 0.2, 2.05, 2.55, 0, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.eyeIris;
        ctx.fill();

        // 深色瞳孔
        ctx.beginPath();
        ctx.ellipse(ex + lookOffset * 0.32, ey + 0.35, 1.1, 1.45, 0, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.eyePupil;
        ctx.fill();

        // 晶莹白色高光点（一大一小）
        ctx.fillStyle = PALETTE.eyeShine;
        ctx.beginPath();
        ctx.arc(ex - 0.75 + lookOffset * 0.2, ey - 1.0, 0.85, 0, Math.PI * 2);
        ctx.arc(ex + 0.85 + lookOffset * 0.2, ey + 1.1, 0.42, 0, Math.PI * 2);
        ctx.fill();

        // 上睫毛柔弧
        ctx.beginPath();
        ctx.moveTo(ex - 2.7, ey - 1.1);
        ctx.quadraticCurveTo(ex, ey - 3.3, ex + 2.7, ey - 1.0);
        ctx.lineWidth = 1.45;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }

    // 5) 淡定乖巧的微弯弧线微笑
    ctx.beginPath();
    if (isGliding) {
      ctx.moveTo(-2.2 + lookOffset * 0.35, 4.9);
      ctx.quadraticCurveTo(lookOffset * 0.35, 6.7, 2.2 + lookOffset * 0.35, 4.9);
    } else {
      ctx.moveTo(-1.9 + lookOffset * 0.35, 5.0);
      ctx.quadraticCurveTo(lookOffset * 0.35, 6.3, 1.9 + lookOffset * 0.35, 5.0);
    }
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = PALETTE.mouth;
    ctx.lineCap = 'round';
    ctx.stroke();

    // 6) 前发灰棕碎刘海 + 两侧贴面发绺（核心识别）
    ctx.beginPath();
    ctx.moveTo(-11.4, -1.6);
    ctx.bezierCurveTo(-12.2, -9.2, -7.4, -13.8, 0, -13.8);
    ctx.bezierCurveTo(7.4, -13.8, 12.2, -9.2, 11.4, -1.6);
    // 右侧耳边碎发绺
    ctx.bezierCurveTo(11.6, 3.2, 10.0, 7.6, 7.6, 9.2);
    ctx.quadraticCurveTo(8.5, 4.4, 8.2, -2.0);
    // 锯齿感碎刘海（5 缕自然分束）
    ctx.lineTo(6.3, -4.6);
    ctx.lineTo(4.7, -0.8);
    ctx.lineTo(2.9, -4.8);
    ctx.lineTo(1.0, -0.5);
    ctx.lineTo(-0.8, -4.9);
    ctx.lineTo(-2.7, -0.7);
    ctx.lineTo(-4.6, -4.6);
    ctx.lineTo(-6.4, -1.2);
    ctx.lineTo(-8.2, -2.0);
    // 左侧耳边碎发绺
    ctx.quadraticCurveTo(-8.5, 4.4, -7.6, 9.2);
    ctx.bezierCurveTo(-10.0, 7.6, -11.6, 3.2, -11.4, -1.6);
    ctx.closePath();

    ctx.fillStyle = PALETTE.hairBase;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 头发柔和弧形高光
    ctx.beginPath();
    ctx.moveTo(-5.8, -9.6);
    ctx.quadraticCurveTo(-1.2, -11.4, 4.6, -9.4);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = PALETTE.hairHighlight;
    ctx.lineCap = 'round';
    ctx.stroke();

    // 7) 柔和弯眉（藏在碎刘海下方若隐若现）
    ctx.beginPath();
    ctx.moveTo(-6.1 + lookOffset * 0.35, -3.5);
    ctx.quadraticCurveTo(-4.2 + lookOffset * 0.35, -4.4, -2.3 + lookOffset * 0.35, -3.6);
    ctx.moveTo(2.3 + lookOffset * 0.35, -3.6);
    ctx.quadraticCurveTo(4.2 + lookOffset * 0.35, -4.4, 6.1 + lookOffset * 0.35, -3.5);
    ctx.lineWidth = 1.05;
    ctx.strokeStyle = PALETTE.hairShadow;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.restore();
  }

  function drawStunStars(ctx, yTop, time) {
    ctx.save();
    ctx.translate(0, yTop - 6);
    for (var i = 0; i < 3; i++) {
      var ang = time * 5.2 + (i * Math.PI * 2) / 3;
      var sx = Math.cos(ang) * 10;
      var sy = Math.sin(ang) * 3.2;
      ctx.fillStyle = '#FDE047';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // -----------------------------------------------------------------------
  // 主绘制函数：customDraw(ctx, player, anim, helpers)
  // 原点 (0, 0) 在脚底，头顶 y = -44.2
  // -----------------------------------------------------------------------
  function customDraw(ctx, player, anim, helpers) {
    anim = anim || {};
    var time = anim.time || 0;
    var stride = anim.stride || 0;
    var speedRatio = clamp(anim.speedRatio || 0, 0, 1.4);
    var facing = anim.facing || 1;
    var isBack = !!anim.isBack;
    var state = anim.state || 'idle';
    var isGliding = !!(player && player._starSkillActive);

    // 1) 地面技能冰痕（最底层）
    drawIceTrail(ctx, player, anim);

    // 2) 脚底投影与阵营圆环（保持原皮外观不被球衣破坏）
    if (helpers && typeof helpers.drawShadow === 'function') {
      helpers.drawShadow(ctx, isGliding ? 16.5 : 14.2, isGliding ? 5.6 : 5.0);
    }
    if (helpers && typeof helpers.drawTeamRing === 'function') {
      helpers.drawTeamRing(ctx, player, anim);
    }

    // 企鹅标志性摇摆步态（滑步时转为前倾丝滑姿态）
    var waddlePhase = stride * 1.15;
    var bodyTilt = isGliding
      ? facing * 0.19
      : Math.sin(waddlePhase) * (0.045 + 0.085 * speedRatio);
    var bobY = isGliding
      ? -1.5 + Math.sin(time * 12) * 0.6
      : -Math.abs(Math.sin(waddlePhase)) * (0.7 + 1.8 * speedRatio);
    var kickLean = state === 'kick' ? facing * 0.14 : (state === 'tackle' ? facing * 0.24 : 0);

    var leftFootLift = isGliding ? 0 : Math.max(0, Math.sin(waddlePhase)) * 3.4 * speedRatio;
    var rightFootLift = isGliding ? 0 : Math.max(0, -Math.sin(waddlePhase)) * 3.4 * speedRatio;
    var leftFootX = -5.4 + (isGliding ? -facing * 2.5 : Math.cos(waddlePhase) * 2.6 * speedRatio);
    var rightFootX = 5.4 + (isGliding ? facing * 3.2 : -Math.cos(waddlePhase) * 2.6 * speedRatio);

    ctx.save();
    ctx.translate(0, bobY);

    // 3) 橘黄三趾企鹅脚蹼（站立在 y = -2.2 处，贴合脚底原点）
    drawWebbedFoot(ctx, leftFootX, -2.2 - leftFootLift, -0.08 + bodyTilt * 0.4, 1);
    drawWebbedFoot(ctx, rightFootX, -2.2 - rightFootLift, 0.08 + bodyTilt * 0.4, -1);

    // 4) 圆润企鹅身躯（围绕脚踝中心微微摇摆）
    ctx.save();
    ctx.translate(0, -4);
    ctx.rotate(bodyTilt + kickLean);

    // 企鹅鳍翼摆动角
    var flapBase = isGliding
      ? 0.58
      : 0.16 + Math.sin(waddlePhase + 0.5) * (0.14 + 0.24 * speedRatio);
    var leftFlapRot = isGliding ? (facing > 0 ? 0.62 : -0.35) : flapBase;
    var rightFlapRot = isGliding ? (facing > 0 ? 0.35 : -0.62) : -flapBase;

    // 4a) 背面小企鹅尾尖（仅背面/侧斜微露）
    if (isBack) {
      ctx.beginPath();
      ctx.moveTo(-3.2, -3.5);
      ctx.lineTo(0, 1.8);
      ctx.lineTo(3.2, -3.5);
      ctx.closePath();
      ctx.fillStyle = PALETTE.penguinBlack;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = PALETTE.ink;
      ctx.stroke();
    }

    // 4b) 后层鳍翼
    drawFlipper(ctx, -11.4, -20.5, leftFlapRot, -1);
    drawFlipper(ctx, 11.4, -20.5, rightFlapRot, 1);

    // 4c) 深灰黑圆润梨形企鹅主体（底宽上微收，衔接少女脖颈）
    ctx.beginPath();
    ctx.moveTo(0, -26.5);
    ctx.bezierCurveTo(9.2, -26.2, 13.6, -18.8, 13.8, -9.8);
    ctx.bezierCurveTo(14.0, -2.5, 9.6, 1.2, 0, 1.4);
    ctx.bezierCurveTo(-9.6, 1.2, -14.0, -2.5, -13.8, -9.8);
    ctx.bezierCurveTo(-13.6, -18.8, -9.2, -26.2, 0, -26.5);
    ctx.closePath();
    ctx.fillStyle = PALETTE.penguinBlack;
    ctx.fill();
    ctx.lineWidth = 1.55;
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 4d) 企鹅正面：淡鹅黄上胸自然过渡到奶油白圆润大肚皮
    if (!isBack) {
      var bellyGrad = ctx.createLinearGradient(0, -25.0, 0, -1.5);
      bellyGrad.addColorStop(0.0, PALETTE.chestYellow);
      bellyGrad.addColorStop(0.32, '#FAF2CE');
      bellyGrad.addColorStop(0.55, PALETTE.bellyWhite);
      bellyGrad.addColorStop(1.0, PALETTE.bellyWhite);

      ctx.beginPath();
      ctx.moveTo(0, -24.8);
      ctx.bezierCurveTo(6.4, -24.2, 10.6, -17.6, 10.8, -9.8);
      ctx.bezierCurveTo(10.8, -3.6, 6.8, -0.6, 0, -0.6);
      ctx.bezierCurveTo(-6.8, -0.6, -10.8, -3.6, -10.8, -9.8);
      ctx.bezierCurveTo(-10.6, -17.6, -6.4, -24.2, 0, -24.8);
      ctx.closePath();
      ctx.fillStyle = bellyGrad;
      ctx.fill();

      // 肚皮底部一抹柔和体积阴影
      ctx.beginPath();
      ctx.ellipse(0, -3.2, 8.2, 2.3, 0, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.bellyShade;
      ctx.globalAlpha = 0.55;
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      // 背面背部微高光，增强圆润体积感
      ctx.beginPath();
      ctx.ellipse(-3.5, -14.5, 2.4, 6.8, 0.14, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.penguinHighlight;
      ctx.globalAlpha = 0.55;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 4e) 企鹅颈口柔和衔接阴影
    ctx.beginPath();
    ctx.ellipse(0, -25.4, 5.2, 1.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.skinShade;
    ctx.fill();

    // 5) 二次元少女头（头顶精准对齐 y = -44.2：主体偏移 -4，头部中心 -26.2，发顶 -14.0 => 合计 -44.2）
    // 头部在摇摆中反向微稳，呈现“身体疯狂摇摆、脸蛋淡定微笑”的反差萌
    ctx.save();
    ctx.translate(0, -26.2);
    ctx.rotate(-(bodyTilt * 0.55));
    var blink = Math.sin(time * 0.9 + 1.3) > 0.985;
    drawAnimeGirlHead(ctx, 0, 0, isBack, facing, blink, isGliding);
    ctx.restore();

    ctx.restore(); // 结束身躯摇摆
    ctx.restore(); // 结束 bobY

    // 6) 眩晕状态星星
    if (player && player._stunTimer > 0) {
      drawStunStars(ctx, -44.2, time);
    }
  }

  // -----------------------------------------------------------------------
  // 注册球星规格
  // -----------------------------------------------------------------------
  var spec = {
    id: 'stinky_penguin',
    name: '臭企鹅',
    faction: 'B',
    camp: 'B',
    role: 'MF',
    number: 22,
    heightCm: 171,
    visualHeight: 44.2,
    widthScale: 1.04,
    radius: 16,
    tagline: '二次元少女脸 × 圆润企鹅身，淡定微笑的冰面控场中场',
    stats: {
      speed: 80,
      shoot: 78,
      pass: 88,
      dribble: 84,
      defense: 78,
      stamina: 76
    },
    visual: {
      customDraw: customDraw,
      primaryColor: PALETTE.penguinBlack,
      secondaryColor: PALETTE.bellyWhite,
      accentColor: PALETTE.feetOrange
    },
    starSkill: penguinGlideSkill,
    skills: {
      skill1: {
        id: 'penguin_pass',
        name: '企鹅滑传',
        desc: '贴地精准直塞传球。'
      },
      skill2: penguinGlideSkill,
      ult: {
        id: 'penguin_frost_rink',
        name: '极地冰场节奏',
        desc: '以冷静视野掌控中场节拍。'
      }
    }
  };

  if (FAS.Roster && typeof FAS.Roster.registerStar === 'function') {
    FAS.Roster.registerStar(spec);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
