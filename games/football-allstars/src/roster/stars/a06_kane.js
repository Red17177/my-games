(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});
  FAS.Roster = FAS.Roster || {};

  // =========================================================================
  // 调色板与基础常量（严格对齐 9人.jpeg 凯恩 + STYLE_BIBLE.md + a06_kane.md）
  // =========================================================================
  var PALETTE = {
    outline: '#1E293B',
    skin: '#F6D0B8',
    skinShade: '#DFAF92',
    skinBlush: '#EBB09E',
    hair: '#9A7B56',
    hairHighlight: '#C4A57B',
    hairShade: '#6E5438',
    beard: '#8A6C4C',
    beardSoft: 'rgba(138, 108, 76, 0.56)',
    eyeDark: '#1E293B',
    jersey: '#FFFFFF',
    jerseyShade: '#E2E8F0',
    navyTrim: '#1E3A8A',
    navyDark: '#0F172A',
    crimsonAccent: '#DC2626',
    shorts: '#1E3A8A',
    shortsShade: '#0F172A',
    shortsStripe: '#F8FAFC',
    socks: '#FFFFFF',
    socksShade: '#E2E8F0',
    socksCuff: '#1E3A8A',
    bootMain: '#0F172A',
    bootStripe: '#F8FAFC',
    bootAccent: '#DC2626',
    fxCrimson: '#EF4444',
    fxNavy: '#1D4ED8',
    fxGold: '#F59E0B',
    teamBlue: '#2563EB',
    teamRed: '#DC2626'
  };

  var VISUAL_HEIGHT = 50.8;
  var WIDTH_SCALE = 1.07;
  var SKILL_COOLDOWN = 8.5;
  var SHOT_SPEED = 1140;
  var SHOT_VZ = 215;
  var SHOT_RANGE = 920;
  var POSITION_DURATION = 1.4;
  var POSITION_SPEED = 335;
  var INTERCEPT_BONUS = 16;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function pushWorldEvent(world, evt) {
    if (FAS.Engine && typeof FAS.Engine.pushEvent === 'function') {
      FAS.Engine.pushEvent(evt);
      return;
    }
    if (world && Array.isArray(world.frameEvents)) {
      world.frameEvents.push(evt);
    }
  }

  function ensureFxState(player) {
    if (!player._kaneFx) {
      player._kaneFx = {
        guideTimer: 0,
        guideDuration: 0.85,
        guidePoints: null,
        positionTimer: 0,
        positionDuration: POSITION_DURATION,
        pocketX: 0,
        pocketY: 0,
        hasPocket: false,
        lastTriggerTick: -99999,
        lastRenderTime: 0
      };
    }
    return player._kaneFx;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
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

  // =========================================================================
  // 地面技能特效（制导低弧线瞄准轨道 + 无球精准卡位准星，纯矢量无模糊）
  // =========================================================================
  function drawSkillGroundFx(ctx, player, fx, time) {
    var px = player.x || 0;
    var py = player.y || 0;

    // 1. 持球释放后的制导重炮弧线轨迹 + 死角准星
    if (fx.guideTimer > 0 && fx.guidePoints) {
      var gp = fx.guidePoints;
      var ratio = clamp(fx.guideTimer / fx.guideDuration, 0, 1);

      var x0 = gp.x0 - px;
      var y0 = gp.y0 - py;
      var cx = gp.cx - px;
      var cy = gp.cy - py;
      var x2 = gp.x2 - px;
      var y2 = gp.y2 - py;

      ctx.save();
      ctx.globalAlpha = 0.25 + ratio * 0.65;
      ctx.strokeStyle = PALETTE.fxCrimson;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 终点精准死角瞄准准星
      var retR = 6.5 + (1 - ratio) * 4.0;
      ctx.strokeStyle = PALETTE.fxCrimson;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x2, y2, retR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x2 - retR - 3, y2);
      ctx.lineTo(x2 + retR + 3, y2);
      ctx.moveTo(x2, y2 - retR - 3);
      ctx.lineTo(x2, y2 + retR + 3);
      ctx.stroke();
      ctx.restore();
    }

    // 2. 无球精准预判卡位：脚底战术罗盘环 + 预判点连线
    if (fx.positionTimer > 0) {
      var pRatio = clamp(fx.positionTimer / fx.positionDuration, 0, 1);
      var pulse = 1 + Math.sin(time * 12) * 0.05;
      var rx = 18.5 * WIDTH_SCALE * pulse;
      var ry = 7.8 * pulse;

      ctx.save();
      ctx.globalAlpha = 0.30 + pRatio * 0.50;
      ctx.strokeStyle = PALETTE.fxNavy;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.ellipse(0, 1.5, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 指向预判落点的细引导线与落点标靶
      if (fx.hasPocket) {
        var tx = fx.pocketX - px;
        var ty = fx.pocketY - py;
        var d = Math.hypot(tx, ty);
        if (d > 14 && d < 360) {
          ctx.strokeStyle = PALETTE.fxCrimson;
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(0, 1.5);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.strokeStyle = PALETTE.fxCrimson;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.ellipse(tx, ty, 8.5, 4.0, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  // =========================================================================
  // 腿部 + 纯白深蓝边球袜 + 深蓝白杠战靴
  // =========================================================================
  function drawLeg(ctx, hipX, hipY, footX, footY, isSide, sideSign, isBack) {
    var kneeX = (hipX + footX) * 0.5 + (isSide ? sideSign * 1.2 : 0);
    var kneeY = (hipY + footY) * 0.5;
    var sockStartX = hipX + (footX - hipX) * 0.34;
    var sockStartY = hipY + (footY - hipY) * 0.34;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. 大腿肤色
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 6.9;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.skin;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.stroke();

    // 2. 英格兰纯白球袜
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 6.7;
    ctx.beginPath();
    ctx.moveTo(sockStartX, sockStartY);
    ctx.lineTo(footX, footY - 2.2);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.socks;
    ctx.lineWidth = 4.1;
    ctx.beginPath();
    ctx.moveTo(sockStartX, sockStartY);
    ctx.lineTo(footX, footY - 2.2);
    ctx.stroke();

    // 球袜顶部深蓝滚边
    ctx.strokeStyle = PALETTE.socksCuff;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(sockStartX - 2.0, sockStartY + 0.5);
    ctx.lineTo(sockStartX + 2.0, sockStartY + 0.5);
    ctx.stroke();

    // 3. 深蓝经典前锋战靴 + 白色侧纹
    var bootW = isSide ? 8.4 : 6.2;
    var bootH = 3.9;
    var bx = isSide ? footX - (sideSign > 0 ? 2.4 : bootW - 2.4) : footX - bootW * 0.5;
    var by = footY - bootH + 0.6;

    drawRoundedRect(ctx, bx, by, bootW, bootH, 1.7);
    ctx.fillStyle = PALETTE.bootMain;
    ctx.fill();

    if (!isBack) {
      ctx.strokeStyle = PALETTE.bootStripe;
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(bx + 1.3, by + bootH * 0.5);
      ctx.lineTo(bx + bootW - 1.3, by + bootH * 0.5);
      ctx.stroke();
    }

    drawRoundedRect(ctx, bx, by, bootW, bootH, 1.7);
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.45;
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // 英格兰深蓝短裤（带白色侧边细条）
  // =========================================================================
  function drawShorts(ctx, waistY, shortsH, isSide, sideSign) {
    var w = isSide ? 12.8 : 18.2;
    var lx = -w * 0.5;

    ctx.save();
    drawRoundedRect(ctx, lx, waistY, w, shortsH, 2.6);
    ctx.fillStyle = PALETTE.shorts;
    ctx.fill();

    ctx.save();
    drawRoundedRect(ctx, lx, waistY, w, shortsH, 2.6);
    ctx.clip();
    // 赛璐璐硬边阴影
    ctx.fillStyle = PALETTE.shortsShade;
    if (isSide) {
      ctx.fillRect(sideSign > 0 ? lx : lx + w - 3.8, waistY, 3.8, shortsH);
    } else {
      ctx.fillRect(lx + w - 3.6, waistY, 3.6, shortsH);
    }
    // 侧面白色镶边
    ctx.fillStyle = PALETTE.shortsStripe;
    if (isSide) {
      ctx.fillRect(-0.85, waistY, 1.7, shortsH);
    } else {
      ctx.fillRect(lx + 0.6, waistY, 1.2, shortsH);
      ctx.fillRect(lx + w - 1.8, waistY, 1.2, shortsH);
    }
    ctx.restore();

    drawRoundedRect(ctx, lx, waistY, w, shortsH, 2.6);
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (!isSide) {
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, waistY + shortsH - 2.6);
      ctx.lineTo(0, waistY + shortsH);
      ctx.stroke();
    }
    ctx.restore();
  }

  // =========================================================================
  // 手臂（纯白短袖 + 深蓝红边袖口 + 自然前臂与小手）
  // =========================================================================
  function drawArm(ctx, shX, shY, handX, handY, isSide, sideSign) {
    var midX = shX + (handX - shX) * 0.45 + (isSide ? -sideSign * 0.9 : (shX < 0 ? -1.0 : 1.0));
    var midY = shY + (handY - shY) * 0.45 + 0.4;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. 肤色前臂
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    ctx.moveTo(midX, midY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.skin;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(midX, midY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // 2. 纯白短袖
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 7.8;
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo(midX, midY);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.jersey;
    ctx.lineWidth = 5.1;
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo(midX, midY);
    ctx.stroke();

    // 深蓝袖口饰边
    ctx.strokeStyle = PALETTE.navyTrim;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(midX - 2.0, midY - 0.4);
    ctx.lineTo(midX + 2.0, midY + 0.4);
    ctx.stroke();

    // 3. 小手
    ctx.fillStyle = PALETTE.skin;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(handX, handY + 0.5, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // 躯干（英格兰纯白球衣 #9 + 深蓝领边/微红点缀 + 三狮队徽）
  // =========================================================================
  function drawTorso(ctx, torsoTopY, torsoH, isSide, sideSign, isBack) {
    var torsoW = isSide ? 13.4 : 19.0;
    var leftX = -torsoW * 0.5;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    drawRoundedRect(ctx, leftX, torsoTopY, torsoW, torsoH, 3.6);
    ctx.fillStyle = PALETTE.jersey;
    ctx.fill();

    ctx.save();
    drawRoundedRect(ctx, leftX, torsoTopY, torsoW, torsoH, 3.6);
    ctx.clip();

    // 赛璐璐冷灰白阴影
    ctx.fillStyle = PALETTE.jerseyShade;
    if (isSide) {
      ctx.fillRect(sideSign > 0 ? leftX : leftX + torsoW - 3.8, torsoTopY, 3.8, torsoH);
    } else {
      ctx.fillRect(leftX + torsoW - 3.8, torsoTopY, 3.8, torsoH);
    }

    // 领口深蓝滚边 + 细微英格兰红点缀
    ctx.strokeStyle = PALETTE.navyTrim;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    if (isSide) {
      ctx.moveTo(sideSign * 1.2, torsoTopY + 0.4);
      ctx.lineTo(sideSign * 5.2, torsoTopY + 2.4);
    } else {
      ctx.moveTo(-4.4, torsoTopY + 0.4);
      ctx.quadraticCurveTo(0, torsoTopY + 4.0, 4.4, torsoTopY + 0.4);
    }
    ctx.stroke();

    ctx.strokeStyle = PALETTE.crimsonAccent;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    if (isSide) {
      ctx.moveTo(sideSign * 1.4, torsoTopY + 1.8);
      ctx.lineTo(sideSign * 4.8, torsoTopY + 3.4);
    } else {
      ctx.moveTo(-3.4, torsoTopY + 1.4);
      ctx.quadraticCurveTo(0, torsoTopY + 4.4, 3.4, torsoTopY + 1.4);
    }
    ctx.stroke();

    // 球衣侧边深蓝细条
    ctx.fillStyle = PALETTE.navyTrim;
    if (isSide) {
      ctx.fillRect(-0.8, torsoTopY + 4.5, 1.6, torsoH - 4.5);
    } else {
      ctx.fillRect(leftX + 0.5, torsoTopY + 4.5, 1.2, torsoH - 4.5);
      ctx.fillRect(leftX + torsoW - 1.7, torsoTopY + 4.5, 1.2, torsoH - 4.5);
    }

    if (isBack) {
      // 背面大号深蓝 9 号
      ctx.fillStyle = PALETTE.navyTrim;
      ctx.font = '900 10.2px "Arial Black", "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('9', 0, torsoTopY + torsoH * 0.56);
    } else if (!isSide) {
      // 左胸三狮盾形徽标
      ctx.fillStyle = PALETTE.navyTrim;
      ctx.beginPath();
      ctx.moveTo(3.2, torsoTopY + 4.0);
      ctx.lineTo(6.2, torsoTopY + 4.0);
      ctx.lineTo(6.0, torsoTopY + 6.6);
      ctx.lineTo(4.7, torsoTopY + 7.7);
      ctx.lineTo(3.4, torsoTopY + 6.6);
      ctx.closePath();
      ctx.fill();

      // 胸前中央小号深蓝 9 号
      ctx.fillStyle = PALETTE.navyTrim;
      ctx.font = 'bold 6.8px "Arial", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('9', -3.6, torsoTopY + 6.4);
    } else {
      // 侧面胸标
      ctx.fillStyle = PALETTE.navyTrim;
      ctx.fillRect(sideSign * 2.6 - 1.0, torsoTopY + 4.5, 2.0, 2.6);
    }

    ctx.restore();

    // 躯干外描边（1.5px 描边）
    drawRoundedRect(ctx, leftX, torsoTopY, torsoW, torsoH, 3.6);
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // Q 版头部：浅棕背头 + 清爽络腮胡 + 沉稳队长眼神（2.2 头身大头）
  // =========================================================================
  function drawHead(ctx, headCX, headCY, isSide, sideSign, isBack) {
    var rx = isSide ? 10.8 : 11.6;
    var ry = 10.8; // 头部总高约 21.6px，头顶约 -50.8

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. 脖子
    ctx.fillStyle = PALETTE.skinShade;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.4;
    drawRoundedRect(ctx, headCX - 3.2, headCY + ry - 2.0, 6.4, 3.8, 1.3);
    ctx.fill();
    ctx.stroke();

    // 2. 正面/背面双耳
    if (!isSide) {
      ctx.fillStyle = PALETTE.skin;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.arc(headCX - rx + 0.4, headCY + 0.8, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(headCX + rx - 0.4, headCY + 0.8, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 3. 头部底色与赛璐璐侧影
    ctx.beginPath();
    ctx.ellipse(headCX, headCY, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.skin;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(headCX, headCY, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = PALETTE.skinShade;
    if (isSide) {
      ctx.fillRect(sideSign > 0 ? headCX - rx : headCX + rx - 3.6, headCY - ry, 3.6, ry * 2);
    } else {
      ctx.fillRect(headCX + rx - 3.2, headCY - ry, 3.2, ry * 2);
    }

    // 4. 清爽络腮胡（沿下颌线 + 下巴 + 上唇修剪利落）
    if (!isBack) {
      ctx.fillStyle = PALETTE.beardSoft;
      if (isSide) {
        // 侧面鬓角延伸至下颌与下巴的清爽络腮胡
        ctx.beginPath();
        ctx.moveTo(headCX - sideSign * 2.0, headCY + 1.2);
        ctx.lineTo(headCX + sideSign * (rx + 1.0), headCY + 2.8);
        ctx.lineTo(headCX + sideSign * (rx + 1.0), headCY + ry + 1.0);
        ctx.lineTo(headCX - sideSign * 2.2, headCY + ry + 1.0);
        ctx.closePath();
        ctx.fill();

        // 下颌清晰胡须边线
        ctx.strokeStyle = PALETTE.beard;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(headCX - sideSign * 1.4, headCY + 2.4);
        ctx.quadraticCurveTo(headCX + sideSign * 2.5, headCY + 7.2, headCX + sideSign * (rx - 1.2), headCY + 7.4);
        ctx.stroke();
      } else {
        // 正面 U 形清爽络腮胡（连鬓角包覆下颌与下巴）
        ctx.beginPath();
        ctx.moveTo(headCX - rx + 0.6, headCY + 1.4);
        ctx.quadraticCurveTo(headCX - rx + 3.0, headCY + 6.0, headCX - 4.2, headCY + 6.4);
        ctx.lineTo(headCX + 4.2, headCY + 6.4);
        ctx.quadraticCurveTo(headCX + rx - 3.0, headCY + 6.0, headCX + rx - 0.6, headCY + 1.4);
        ctx.lineTo(headCX + rx + 1.0, headCY + ry + 1.0);
        ctx.lineTo(headCX - rx - 1.0, headCY + ry + 1.0);
        ctx.closePath();
        ctx.fill();

        // 精致小胡子（上唇上方利落浅棕胡茬）
        ctx.strokeStyle = PALETTE.beard;
        ctx.lineWidth = 1.65;
        ctx.beginPath();
        ctx.moveTo(headCX - 3.6, headCY + 4.3);
        ctx.quadraticCurveTo(headCX, headCY + 3.4, headCX + 3.6, headCY + 4.3);
        ctx.stroke();

        // 下巴中心小撮胡须层次
        ctx.fillStyle = PALETTE.beard;
        ctx.beginPath();
        ctx.ellipse(headCX, headCY + 8.6, 3.2, 1.35, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // 头部外描边
    ctx.beginPath();
    ctx.ellipse(headCX, headCY, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 5. 浅棕背头（利落侧削 + 向后梳起的蓬松发冠）
    if (isBack) {
      ctx.beginPath();
      ctx.ellipse(headCX, headCY - 1.0, rx + 0.6, ry - 0.4, 0, Math.PI * 0.92, Math.PI * 2.08);
      ctx.lineTo(headCX + rx - 1.2, headCY + 3.2);
      ctx.quadraticCurveTo(headCX, headCY + 4.4, headCX - rx + 1.2, headCY + 3.2);
      ctx.closePath();
      ctx.fillStyle = PALETTE.hair;
      ctx.fill();

      // 后脑向后梳拢高光丝
      ctx.strokeStyle = PALETTE.hairHighlight;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(headCX - 5.2, headCY - 6.0);
      ctx.quadraticCurveTo(headCX, headCY - 7.8, headCX + 5.2, headCY - 6.0);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (isSide) {
      // 侧面经典英伦浅棕大背头（额前隆起向后梳）
      ctx.beginPath();
      ctx.moveTo(headCX + sideSign * (rx * 0.68), headCY - ry * 0.48);
      ctx.quadraticCurveTo(headCX + sideSign * (rx * 0.85), headCY - ry - 2.6, headCX - sideSign * 1.2, headCY - ry - 1.8);
      ctx.quadraticCurveTo(headCX - sideSign * (rx + 0.8), headCY - ry * 0.65, headCX - sideSign * (rx + 0.2), headCY + 2.6);
      ctx.lineTo(headCX - sideSign * 2.2, headCY + 2.0);
      ctx.lineTo(headCX - sideSign * 1.6, headCY - 2.6);
      ctx.quadraticCurveTo(headCX + sideSign * 2.2, headCY - 5.8, headCX + sideSign * (rx * 0.68), headCY - ry * 0.48);
      ctx.closePath();
      ctx.fillStyle = PALETTE.hair;
      ctx.fill();

      // 背头梳纹高光
      ctx.strokeStyle = PALETTE.hairHighlight;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(headCX + sideSign * 5.2, headCY - ry + 0.8);
      ctx.quadraticCurveTo(headCX, headCY - ry - 0.6, headCX - sideSign * 6.2, headCY - 4.4);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 侧面耳朵
      ctx.fillStyle = PALETTE.skin;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(headCX - sideSign * 1.8, headCY + 1.2, 2.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 侧面五官：沉稳眉眼 + 淡定自信微笑
      var eyeX = headCX + sideSign * 5.0;
      var eyeY = headCY + 0.2;

      ctx.strokeStyle = PALETTE.hairShade;
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(eyeX - sideSign * 2.4, eyeY - 2.8);
      ctx.lineTo(eyeX + sideSign * 2.2, eyeY - 2.5);
      ctx.stroke();

      ctx.fillStyle = PALETTE.eyeDark;
      ctx.beginPath();
      ctx.ellipse(eyeX, eyeY, 1.45, 1.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(eyeX + sideSign * 0.4, eyeY - 0.55, 0.55, 0, Math.PI * 2);
      ctx.fill();

      // 沉稳微笑
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(headCX + sideSign * 3.4, headCY + 5.2);
      ctx.quadraticCurveTo(headCX + sideSign * 6.4, headCY + 5.6, headCX + sideSign * 7.8, headCY + 4.4);
      ctx.stroke();
    } else {
      // 正面：向后梳拢的浅棕大背头（露出清晰额头，头顶饱满立体）
      ctx.beginPath();
      ctx.moveTo(headCX - rx + 0.2, headCY - 1.6);
      ctx.quadraticCurveTo(headCX - rx - 0.4, headCY - ry - 1.2, headCX - 3.6, headCY - ry - 2.2);
      ctx.quadraticCurveTo(headCX + 2.4, headCY - ry - 2.8, headCX + rx + 0.4, headCY - ry * 0.72);
      ctx.quadraticCurveTo(headCX + rx + 0.4, headCY - 2.2, headCX + rx - 0.2, headCY - 1.6);
      // 利落发际线（背头露额）
      ctx.quadraticCurveTo(headCX + 4.2, headCY - 6.8, headCX, headCY - 6.4);
      ctx.quadraticCurveTo(headCX - 4.2, headCY - 6.8, headCX - rx + 0.2, headCY - 1.6);
      ctx.closePath();
      ctx.fillStyle = PALETTE.hair;
      ctx.fill();

      // 背头向后梳亮色发丝
      ctx.strokeStyle = PALETTE.hairHighlight;
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.moveTo(headCX - 4.5, headCY - ry + 1.4);
      ctx.quadraticCurveTo(headCX - 0.5, headCY - ry - 0.8, headCX + 5.2, headCY - ry + 1.2);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.hairShade;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(headCX - 2.0, headCY - 6.6);
      ctx.lineTo(headCX - 2.8, headCY - ry + 0.6);
      ctx.moveTo(headCX + 2.4, headCY - 6.6);
      ctx.lineTo(headCX + 3.2, headCY - ry + 0.8);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 正面沉稳浓眉
      ctx.strokeStyle = PALETTE.hairShade;
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(headCX - 6.0, headCY - 2.2);
      ctx.lineTo(headCX - 2.2, headCY - 1.9);
      ctx.moveTo(headCX + 2.2, headCY - 1.9);
      ctx.lineTo(headCX + 6.0, headCY - 2.2);
      ctx.stroke();

      // 专注队长双眼
      var eyes = [-4.1, 4.1];
      for (var i = 0; i < 2; i++) {
        var ex = headCX + eyes[i];
        var ey = headCY + 0.6;
        ctx.fillStyle = PALETTE.eyeDark;
        ctx.beginPath();
        ctx.ellipse(ex, ey, 1.5, 1.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex - 0.4, ey - 0.55, 0.58, 0, Math.PI * 2);
        ctx.fill();
      }

      // 沉稳自信微笑（位于胡须下方）
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(headCX - 3.2, headCY + 5.6);
      ctx.quadraticCurveTo(headCX, headCY + 7.1, headCX + 3.4, headCY + 5.4);
      ctx.stroke();
    }

    ctx.restore();
  }

  // =========================================================================
  // 统一绘制入口 customDraw(ctx, player, anim, helpers)
  // 严格兼容新统一契约 (ctx, player, anim, helpers) 与旧渲染器 (ctx, player, time, isControlled)
  // 严禁任何模糊投影滤镜
  // =========================================================================
  function customDraw(ctx, player, arg3, arg4) {
    var hasHelpers = !!(arg4 && typeof arg4 === 'object');
    var anim = arg3 && typeof arg3 === 'object' ? arg3 : null;
    var time = anim && typeof anim.time === 'number'
      ? anim.time
      : (typeof arg3 === 'number' ? arg3 : 0);
    var isControlled = anim ? !!anim.isControlled : (typeof arg4 === 'boolean' ? arg4 : false);

    var fx = ensureFxState(player);
    if (!player._kaneUpdateDriven && fx.lastRenderTime > 0 && time > fx.lastRenderTime) {
      var rdt = Math.min(0.05, time - fx.lastRenderTime);
      if (fx.guideTimer > 0) fx.guideTimer = Math.max(0, fx.guideTimer - rdt);
      if (fx.positionTimer > 0) fx.positionTimer = Math.max(0, fx.positionTimer - rdt);
    }
    fx.lastRenderTime = time;

    var facing = anim && typeof anim.facing === 'number'
      ? anim.facing
      : (typeof player.facing === 'number' ? player.facing : 0);
    var vx = player.vx || 0;
    var vy = player.vy || 0;
    var speed = Math.hypot(vx, vy);
    var isMoving = anim && typeof anim.isMoving === 'boolean' ? anim.isMoving : speed > 12;
    var phase = anim && typeof anim.phase === 'number'
      ? anim.phase
      : (time * (isMoving ? 9.8 : 3.0));

    var cosF = Math.cos(facing);
    var sinF = Math.sin(facing);
    var isSide = Math.abs(cosF) > Math.abs(sinF) * 0.85;
    var sideSign = cosF >= 0 ? 1 : -1;
    var isBack = !isSide && sinF < -0.15;

    var isKicking = (anim && anim.isKicking) || player.animState === 'kick' || (player._kickTimer && player._kickTimer > 0);
    var runAmp = isMoving ? clamp(speed / 230, 0.35, 1.0) : 0;
    var bobY = isMoving ? -Math.abs(Math.sin(phase)) * 2.1 * runAmp : Math.sin(time * 2.8) * 0.5;
    var stride = isMoving ? Math.sin(phase) * 5.2 * runAmp : 0;
    var armSwing = isMoving ? Math.sin(phase + Math.PI) * 4.6 * runAmp : 0;
    var bodyTilt = isMoving ? (isSide ? sideSign * 0.06 * runAmp : 0) : 0;
    if (isKicking) {
      bodyTilt += isSide ? -sideSign * 0.08 : 0.03;
    }

    ctx.save();
    if (!hasHelpers) {
      ctx.translate(player.x || 0, player.y || 0);
    }

    // 1. 脚底阴影与阵营光圈（优先使用 helpers.drawShadow / helpers.drawTeamRing）
    if (hasHelpers && typeof arg4.drawShadow === 'function') {
      arg4.drawShadow(ctx, player, anim);
    } else {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
      ctx.beginPath();
      ctx.ellipse(0, 1.5, 14.0 * WIDTH_SCALE, 5.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (hasHelpers && typeof arg4.drawTeamRing === 'function') {
      arg4.drawTeamRing(ctx, player, anim);
    } else {
      var ringColor = player.team === 'red' ? PALETTE.teamRed : PALETTE.teamBlue;
      ctx.save();
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = isControlled ? 2.5 : 1.85;
      ctx.beginPath();
      ctx.ellipse(0, 1.5, 16.8 * WIDTH_SCALE, 6.9, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. 技能地面矢量特效
    drawSkillGroundFx(ctx, player, fx, time);

    // 3. 角色主体（原点 (0,0) 在脚底，头顶 y = -50.8）
    ctx.save();
    ctx.translate(0, bobY);
    if (bodyTilt !== 0) {
      ctx.rotate(bodyTilt);
    }

    // 垂直骨架坐标（严格对齐 visualHeight = 50.8，2.2 头身比）
    var footBaseY = 0;
    var waistY = -15.4;
    var shortsH = 7.0;
    var torsoTopY = -29.2;
    var torsoH = 14.4;
    var headCY = -39.9; // 头顶 -39.9 - 10.8 = -50.7 (~ -50.8)

    var hipSpread = isSide ? 2.2 : 4.4;
    var kickLift = isKicking ? -3.0 : 0;
    var kickForward = isKicking ? (isSide ? sideSign * 6.0 : 2.8) : 0;

    // 腿部 + 深蓝短裤
    if (isSide) {
      drawLeg(ctx, -sideSign * hipSpread * 0.5, waistY + shortsH - 1.2, -sideSign * stride * 0.88, footBaseY - Math.max(0, -stride * 0.24), true, sideSign, false);
      drawShorts(ctx, waistY, shortsH, true, sideSign);
      drawLeg(ctx, sideSign * hipSpread * 0.5, waistY + shortsH - 1.2, sideSign * stride * 0.88 + kickForward, footBaseY - Math.max(0, stride * 0.24) + kickLift, true, sideSign, false);
    } else {
      drawLeg(ctx, -hipSpread, waistY + shortsH - 1.2, -hipSpread - stride * 0.16, footBaseY - Math.max(0, stride * 0.32), false, sideSign, isBack);
      drawLeg(ctx, hipSpread, waistY + shortsH - 1.2, hipSpread + stride * 0.16 + kickForward * 0.32, footBaseY - Math.max(0, -stride * 0.32) + kickLift, false, sideSign, isBack);
      drawShorts(ctx, waistY, shortsH, false, sideSign);
    }

    // 手臂 + 英格兰纯白躯干
    var shoulderY = torsoTopY + 3.2;
    if (isSide) {
      drawArm(ctx, -sideSign * 2.8, shoulderY, -sideSign * 4.8 - sideSign * armSwing, shoulderY + 8.8, true, sideSign);
      drawTorso(ctx, torsoTopY, torsoH, true, sideSign, false);
      drawArm(ctx, sideSign * 2.0, shoulderY, sideSign * 4.2 + sideSign * armSwing, shoulderY + 9.0, true, sideSign);
    } else {
      drawArm(ctx, -9.8, shoulderY, -11.6, shoulderY + 9.0 + armSwing * 0.42, false, sideSign);
      drawArm(ctx, 9.8, shoulderY, 11.6, shoulderY + 9.0 - armSwing * 0.42, false, sideSign);
      drawTorso(ctx, torsoTopY, torsoH, false, sideSign, isBack);
    }

    // Q 版大头（浅棕背头 + 清爽络腮胡）
    drawHead(ctx, 0, headCY, isSide, sideSign, isBack);

    ctx.restore();
    ctx.restore();
  }

  // =========================================================================
  // 辅助：查找对方门将位置，自动选取球门最难扑救的死角
  // =========================================================================
  function pickDeadCornerY(world, player, pitch, goalX) {
    var centerY = pitch.height * 0.5;
    var goalHalfW = (pitch.goalWidth || 260) * 0.5;
    var topCorner = centerY - goalHalfW + 26;
    var bottomCorner = centerY + goalHalfW - 26;

    if (world && Array.isArray(world.players)) {
      var oppGk = null;
      var bestDist = Infinity;
      for (var i = 0; i < world.players.length; i++) {
        var p = world.players[i];
        if (!p || p.team === player.team) continue;
        var dGoal = Math.abs(p.x - goalX);
        if (p.role === 'GK' || dGoal < 260) {
          if (dGoal < bestDist) {
            bestDist = dGoal;
            oppGk = p;
          }
        }
      }
      if (oppGk) {
        return oppGk.y <= centerY ? bottomCorner : topCorner;
      }
    }
    return player.y < centerY ? bottomCorner : topCorner;
  }

  // =========================================================================
  // 辅助：无球精准预判卡位目标点计算
  // =========================================================================
  function computeAnticipationPocket(world, player) {
    var pitch = (world && world.pitch) || { width: 2600, height: 1600 };
    var ball = world && world.ball;
    var attackRight = player.team !== 'red';

    if (ball && !ball.ownerId) {
      // 自由球/传球飞行中：预判 0.42s 后球的落点卡位拦截
      var px = clamp(ball.x + (ball.vx || 0) * 0.42, 60, pitch.width - 60);
      var py = clamp(ball.y + (ball.vy || 0) * 0.42, 60, pitch.height - 60);
      return { x: px, y: py };
    }

    if (ball && ball.ownerId && Array.isArray(world.players)) {
      var carrier = null;
      for (var i = 0; i < world.players.length; i++) {
        if (world.players[i].id === ball.ownerId) {
          carrier = world.players[i];
          break;
        }
      }
      if (carrier && carrier.team === player.team) {
        // 队友持球：寻找对方大禁区弧顶最舒适的接应远射空当
        var goalX = attackRight ? pitch.width : 0;
        var pocketX = attackRight ? goalX - 360 : goalX + 360;
        var pocketY = carrier.y < pitch.height * 0.5
          ? pitch.height * 0.5 + 115
          : pitch.height * 0.5 - 115;
        return { x: clamp(pocketX, 120, pitch.width - 120), y: clamp(pocketY, 120, pitch.height - 120) };
      }
      if (carrier && carrier.team !== player.team) {
        // 对手持球：抢占对手前进路线前方 95px 卡位拦截点
        var cAng = typeof carrier.facing === 'number' ? carrier.facing : 0;
        return {
          x: clamp(carrier.x + Math.cos(cAng) * 95, 80, pitch.width - 80),
          y: clamp(carrier.y + Math.sin(cAng) * 95, 80, pitch.height - 80)
        };
      }
    }

    var fAng = typeof player.facing === 'number' ? player.facing : (attackRight ? 0 : Math.PI);
    return {
      x: clamp(player.x + Math.cos(fAng) * 160, 80, pitch.width - 80),
      y: clamp(player.y + Math.sin(fAng) * 160, 80, pitch.height - 80)
    };
  }

  // =========================================================================
  // 键 2 专属技：制导重炮远射
  // 冷却 8.5s；持球精准低弧线瞄准球门死角远射（射程约 920）；无球精准预判卡位
  // =========================================================================
  function createStarSkill() {
    var skill = {
      id: 'kane_guided_cannon',
      name: '制导重炮远射',
      description: '持球自动锁定球门死角轰出低弧线制导远射（射程约920）；无球发动1.4s精准预判卡位，迅速抢占落点并扩大拦截半径。',
      cooldown: 0,
      maxCooldown: SKILL_COOLDOWN,
      cooldownSec: SKILL_COOLDOWN,

      update: function (world, player, dt) {
        var step = typeof dt === 'number' && dt > 0 ? dt : 1 / 60;
        if (this.cooldown > 0) {
          this.cooldown = Math.max(0, this.cooldown - step);
        }
        if (!player) return;

        player.z = 0;
        var fx = ensureFxState(player);
        player._kaneUpdateDriven = true;

        if (fx.guideTimer > 0) {
          fx.guideTimer = Math.max(0, fx.guideTimer - step);
        }

        // 无球精准预判卡位期间：引导跑位至落点/空当 + 扩大正面拦截半径
        if (fx.positionTimer > 0) {
          fx.positionTimer = Math.max(0, fx.positionTimer - step);
          player._interceptRadiusBonus = INTERCEPT_BONUS;

          var ball = world && world.ball;
          if (ball && ball.ownerId === player.id) {
            fx.positionTimer = 0;
            player._interceptRadiusBonus = 0;
            return;
          }

          // 若自由球进入扩大拦截半径，直接顺势停球抢占球权
          if (ball && !ball.ownerId && (ball.z || 0) <= 58) {
            var bd = Math.hypot(ball.x - player.x, ball.y - player.y);
            if (bd <= 28 + INTERCEPT_BONUS) {
              ball.ownerId = player.id;
              ball.vx = 0;
              ball.vy = 0;
              ball.vz = 0;
              ball.spin = 0;
              fx.positionTimer = 0;
              player._interceptRadiusBonus = 0;
              pushWorldEvent(world, {
                type: 'steal',
                x: player.x,
                y: player.y,
                z: 0,
                power: 0.75,
                team: player.team,
                playerId: player.id
              });
              return;
            }
          }

          if (fx.hasPocket) {
            var dx = fx.pocketX - player.x;
            var dy = fx.pocketY - player.y;
            var dist = Math.hypot(dx, dy);
            if (dist > 14) {
              var ang = Math.atan2(dy, dx);
              var spd = Math.min(POSITION_SPEED, dist * 4.5);
              player.vx = (player.vx || 0) * 0.45 + Math.cos(ang) * spd * 0.55;
              player.vy = (player.vy || 0) * 0.45 + Math.sin(ang) * spd * 0.55;
              player.facing = ang;
            }
          }
        } else if (player._interceptRadiusBonus) {
          player._interceptRadiusBonus = 0;
        }
      },

      trigger: function (world, player) {
        if (!world || !player) return false;

        var fx = ensureFxState(player);

        // 双重冷却保护
        if (typeof world.tick === 'number' && fx.lastTriggerTick >= 0) {
          var elapsed = (world.tick - fx.lastTriggerTick) / 60;
          if (elapsed >= 0 && elapsed < SKILL_COOLDOWN) {
            this.cooldown = SKILL_COOLDOWN - elapsed;
            return false;
          }
          if (elapsed >= SKILL_COOLDOWN) {
            this.cooldown = 0;
          }
        }
        if (this.cooldown > 0.01) {
          return false;
        }

        player.z = 0;
        if (typeof player.vz === 'number') player.vz = 0;

        this.cooldown = SKILL_COOLDOWN;
        if (typeof world.tick === 'number') {
          fx.lastTriggerTick = world.tick;
        }

        var ball = world.ball;
        var hasBall = !!(ball && ball.ownerId === player.id);

        if (hasBall) {
          // ---------------------------------------------------------------
          // 持球释放：精准低弧线瞄准球门死角远射（初速 1140，vz 215，射程约 920）
          // ---------------------------------------------------------------
          var pitch = world.pitch || { width: 2600, height: 1600, goalWidth: 260, goalHeight: 95 };
          var attackRight = player.team !== 'red';
          var goalX = attackRight ? pitch.width : 0;
          var targetY = pickDeadCornerY(world, player, pitch, goalX);

          var dx = goalX - player.x;
          var dy = targetY - player.y;
          var rawDist = Math.hypot(dx, dy) || 1;
          var effDist = Math.min(rawDist, SHOT_RANGE);
          var baseAngle = Math.atan2(dy, dx);

          // 轻微制导侧旋（自动补偿提前量，直钻球门死角）
          var aimLower = targetY > pitch.height * 0.5;
          var curveSign = attackRight ? (aimLower ? 1 : -1) : (aimLower ? -1 : 1);
          var spin = curveSign * 1.25;
          var latAccel = clamp(Math.abs(spin) * SHOT_SPEED * 0.42, 0, 750);
          var flightT = clamp(effDist / SHOT_SPEED, 0.20, 0.85);
          var lateralDisp = 0.5 * latAccel * flightT * flightT;
          var leadAngle = clamp(Math.atan2(lateralDisp, Math.max(200, effDist)), 0.04, 0.20);

          var launchAngle = baseAngle - curveSign * leadAngle;
          var vx = Math.cos(launchAngle) * SHOT_SPEED;
          var vy = Math.sin(launchAngle) * SHOT_SPEED;

          if (FAS.Physics && typeof FAS.Physics.kickBall === 'function') {
            FAS.Physics.kickBall(ball, vx, vy, SHOT_VZ, spin);
          } else {
            ball.ownerId = null;
            ball.vx = vx;
            ball.vy = vy;
            ball.vz = SHOT_VZ;
            ball.spin = spin;
          }
          ball.heading = launchAngle;
          ball.lastKickerId = player.id;
          ball.lastTouchPlayerId = player.id;
          ball.lastTouchTeam = player.team;
          ball.pickupCooldown = 0.24;

          player.facing = baseAngle;
          player.animState = 'kick';
          player._kickTimer = 0.28;

          if (world.stats && world.stats[player.team]) {
            world.stats[player.team].shots = (world.stats[player.team].shots || 0) + 1;
          }

          // 绘制地面制导弧线（截取可视段）
          var fxDist = Math.min(effDist, 360);
          var fxEndX = player.x + Math.cos(baseAngle) * fxDist;
          var fxEndY = player.y + Math.sin(baseAngle) * fxDist;
          var midX = (player.x + fxEndX) * 0.5;
          var midY = (player.y + fxEndY) * 0.5;
          var perpX = -Math.sin(baseAngle);
          var perpY = Math.cos(baseAngle);
          var bow = -curveSign * clamp(fxDist * 0.11, 14, 34);

          fx.guideTimer = fx.guideDuration;
          fx.guidePoints = {
            x0: player.x,
            y0: player.y,
            cx: midX + perpX * bow,
            cy: midY + perpY * bow,
            x2: fxEndX,
            y2: fxEndY
          };

          pushWorldEvent(world, {
            type: 'shot',
            x: player.x,
            y: player.y,
            z: 0,
            power: 1.15,
            team: player.team,
            playerId: player.id
          });
          pushWorldEvent(world, {
            type: 'star_skill',
            skillId: 'kane_guided_cannon',
            mode: 'guided_long_shot',
            x: player.x,
            y: player.y,
            z: 0,
            targetX: fxEndX,
            targetY: fxEndY,
            range: SHOT_RANGE,
            power: 1.15,
            team: player.team,
            playerId: player.id
          });
          return true;
        }

        // ---------------------------------------------------------------
        // 无球释放：精准预判卡位（锁定最佳落点/空当并开启扩大拦截）
        // ---------------------------------------------------------------
        var pocket = computeAnticipationPocket(world, player);
        fx.positionTimer = POSITION_DURATION;
        fx.pocketX = pocket.x;
        fx.pocketY = pocket.y;
        fx.hasPocket = true;
        player._interceptRadiusBonus = INTERCEPT_BONUS;

        var pdx = pocket.x - player.x;
        var pdy = pocket.y - player.y;
        if (Math.hypot(pdx, pdy) > 8) {
          var pAng = Math.atan2(pdy, pdx);
          player.facing = pAng;
          player.vx = Math.cos(pAng) * POSITION_SPEED;
          player.vy = Math.sin(pAng) * POSITION_SPEED;
        }

        pushWorldEvent(world, {
          type: 'star_skill',
          skillId: 'kane_guided_cannon',
          mode: 'precision_positioning',
          x: player.x,
          y: player.y,
          z: 0,
          targetX: pocket.x,
          targetY: pocket.y,
          duration: POSITION_DURATION,
          interceptRadiusBonus: INTERCEPT_BONUS,
          power: 0.8,
          team: player.team,
          playerId: player.id
        });
        return true;
      }
    };

    return skill;
  }

  // =========================================================================
  // 球星规格定义与注册
  // =========================================================================
  var starSkillInstance = createStarSkill();

  var spec = {
    id: 'kane',
    name: '凯恩',
    enName: 'Harry Kane',
    faction: 'A',
    role: 'FW',
    number: 9,

    // 严格身高与体格参数
    heightCm: 188,
    visualHeight: VISUAL_HEIGHT,
    widthScale: WIDTH_SCALE,
    radius: 16.5,

    // 六维能力（总和 490，射门 95 + 传球 91 全能中锋）
    stats: {
      speed: 74,
      shoot: 95,
      pass: 91,
      dribble: 80,
      defense: 72,
      stamina: 78
    },

    visual: {
      heightCm: 188,
      visualHeight: VISUAL_HEIGHT,
      widthScale: WIDTH_SCALE,
      palette: PALETTE,
      customDraw: customDraw
    },

    starSkill: starSkillInstance,
    skills: {
      skill2: starSkillInstance
    }
  };

  if (FAS.Roster && typeof FAS.Roster.registerStar === 'function') {
    FAS.Roster.registerStar(spec);
  } else {
    FAS.Roster.stars = FAS.Roster.stars || {};
    FAS.Roster.stars[spec.id] = spec;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
