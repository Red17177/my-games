(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});
  FAS.Roster = FAS.Roster || {};

  // =========================================================================
  // 调色板与基础常量（严格对齐 9人.jpeg 哈兰德 + STYLE_BIBLE.md + a05_haaland.md）
  // =========================================================================
  var PALETTE = {
    outline: '#1E293B',
    skin: '#FAD8C0',
    skinShade: '#E5B394',
    skinBlush: '#F4A698',
    hair: '#F3D37A',
    hairHighlight: '#FFF0B8',
    hairShade: '#CCA34A',
    hairTie: '#1E293B',
    eyeDark: '#1E293B',
    eyeIris: '#3B82F6',
    mouthInner: '#C94A5A',
    teeth: '#FFFFFF',
    jersey: '#6CABDD',
    jerseyShade: '#4B89BC',
    jerseyLight: '#93C7EE',
    collarWhite: '#FFFFFF',
    crestGold: '#FACC15',
    crestNavy: '#1E3A8A',
    shorts: '#F8FAFC',
    shortsShade: '#DCE4F0',
    socks: '#6CABDD',
    socksShade: '#4B89BC',
    socksCuff: '#FFFFFF',
    bootMain: '#FF6B2B',
    bootAccent: '#38BDF8',
    bootSole: '#1E293B',
    fxCyan: '#38BDF8',
    fxGold: '#FACC15',
    fxWhite: '#F8FAFC',
    teamBlue: '#2563EB',
    teamRed: '#DC2626'
  };

  var VISUAL_HEIGHT = 53.5;
  var WIDTH_SCALE = 1.14;
  var SKILL_COOLDOWN = 9.0;
  var ARMOR_DURATION = 1.6;
  var SURGE_DURATION = 0.38;
  var SURGE_SPEED = 420;
  var SHOT_SPEED = 1160;
  var SHOT_VZ = 155;
  var SHOT_RANGE = 900;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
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
    if (!player._haalandFx) {
      player._haalandFx = {
        armorTimer: 0,
        armorDuration: ARMOR_DURATION,
        surgeTimer: 0,
        surgeAngle: 0,
        cannonTimer: 0,
        cannonDuration: 0.65,
        cannonOriginX: 0,
        cannonOriginY: 0,
        cannonAngle: 0,
        cannonDist: 280,
        lastTriggerTick: -99999,
        lastRenderTime: 0
      };
    }
    return player._haalandFx;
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
  // 地面技能特效（霸体能量环 + 推土重炮冲击波，纯手绘矢量无模糊）
  // =========================================================================
  function drawSkillGroundFx(ctx, player, fx, time) {
    // 1. 霸体光环（脚底双层几何冲击环 + 旋转角标）
    if (fx.armorTimer > 0) {
      var ratio = clamp(fx.armorTimer / fx.armorDuration, 0, 1);
      var pulse = 1 + Math.sin(time * 16) * 0.06;
      var rx = 20 * WIDTH_SCALE * pulse;
      var ry = 8.6 * pulse;

      ctx.save();
      ctx.globalAlpha = 0.35 + ratio * 0.45;
      ctx.strokeStyle = PALETTE.fxGold;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(0, 1.5, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.fxCyan;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.ellipse(0, 1.5, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 四个方向硬朗动能三角刺
      ctx.fillStyle = PALETTE.fxGold;
      for (var i = 0; i < 4; i++) {
        var ang = time * 4.5 + i * (Math.PI * 0.5);
        var px = Math.cos(ang) * (rx + 2.5);
        var py = 1.5 + Math.sin(ang) * (ry + 1.2);
        ctx.beginPath();
        ctx.moveTo(px + Math.cos(ang) * 4.2, py + Math.sin(ang) * 2.2);
        ctx.lineTo(px + Math.cos(ang + 2.3) * 2.4, py + Math.sin(ang + 2.3) * 1.4);
        ctx.lineTo(px + Math.cos(ang - 2.3) * 2.4, py + Math.sin(ang - 2.3) * 1.4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. 重炮轰出瞬间地面冲击锥与线性轨迹
    if (fx.cannonTimer > 0) {
      var cRatio = clamp(fx.cannonTimer / fx.cannonDuration, 0, 1);
      var relX = fx.cannonOriginX - (player.x || 0);
      var relY = fx.cannonOriginY - (player.y || 0);
      var cosA = Math.cos(fx.cannonAngle);
      var sinA = Math.sin(fx.cannonAngle);
      var perpX = -sinA;
      var perpY = cosA;
      var beamLen = fx.cannonDist * (1 - cRatio * 0.25);

      ctx.save();
      ctx.globalAlpha = cRatio * 0.78;
      // 核心低平重炮轨迹线
      ctx.strokeStyle = PALETTE.fxCyan;
      ctx.lineWidth = 4.2 * cRatio + 1.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(relX, relY);
      ctx.lineTo(relX + cosA * beamLen, relY + sinA * beamLen);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.fxWhite;
      ctx.lineWidth = 1.6 * cRatio + 0.6;
      ctx.beginPath();
      ctx.moveTo(relX, relY);
      ctx.lineTo(relX + cosA * beamLen * 0.85, relY + sinA * beamLen * 0.85);
      ctx.stroke();

      // 炮口 V 形气浪冲击波
      var waveR = 14 + (1 - cRatio) * 24;
      ctx.strokeStyle = PALETTE.fxGold;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(relX + cosA * waveR + perpX * 11, relY + sinA * waveR + perpY * 11);
      ctx.lineTo(relX + cosA * (waveR + 10), relY + sinA * (waveR + 10));
      ctx.lineTo(relX + cosA * waveR - perpX * 11, relY + sinA * waveR - perpY * 11);
      ctx.stroke();
      ctx.restore();
    }
  }

  // =========================================================================
  // 腿部 + 浅蓝白边球袜 + 亮橙战靴
  // =========================================================================
  function drawLeg(ctx, hipX, hipY, footX, footY, isSide, sideSign, isBack) {
    var kneeX = (hipX + footX) * 0.5 + (isSide ? sideSign * 1.4 : 0);
    var kneeY = (hipY + footY) * 0.5;
    var sockStartX = hipX + (footX - hipX) * 0.34;
    var sockStartY = hipY + (footY - hipY) * 0.34;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. 强壮大腿肤色（描边 + 填充）
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 7.4;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.skin;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.stroke();

    // 2. 曼城浅蓝球袜（描边 + 填充）
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 7.2;
    ctx.beginPath();
    ctx.moveTo(sockStartX, sockStartY);
    ctx.lineTo(footX, footY - 2.4);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.socks;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(sockStartX, sockStartY);
    ctx.lineTo(footX, footY - 2.4);
    ctx.stroke();

    // 球袜顶部白色翻边
    ctx.strokeStyle = PALETTE.socksCuff;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sockStartX - 2.1, sockStartY + 0.5);
    ctx.lineTo(sockStartX + 2.1, sockStartY + 0.5);
    ctx.stroke();

    // 3. 亮橙色前锋战靴
    var bootW = isSide ? 8.8 : 6.6;
    var bootH = 4.1;
    var bx = isSide ? footX - (sideSign > 0 ? 2.6 : bootW - 2.6) : footX - bootW * 0.5;
    var by = footY - bootH + 0.6;

    drawRoundedRect(ctx, bx, by, bootW, bootH, 1.8);
    ctx.fillStyle = PALETTE.bootMain;
    ctx.fill();

    // 鞋侧天蓝条纹装饰
    if (!isBack) {
      ctx.strokeStyle = PALETTE.bootAccent;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(bx + 1.4, by + bootH * 0.5);
      ctx.lineTo(bx + bootW - 1.4, by + bootH * 0.5);
      ctx.stroke();
    }

    drawRoundedRect(ctx, bx, by, bootW, bootH, 1.8);
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.45;
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // 白色短裤（曼城标志性白短裤 + 侧边浅蓝细杠）
  // =========================================================================
  function drawShorts(ctx, waistY, shortsH, isSide, sideSign) {
    var w = (isSide ? 13.6 : 19.6) * (WIDTH_SCALE / 1.14);
    var lx = -w * 0.5;

    ctx.save();
    drawRoundedRect(ctx, lx, waistY, w, shortsH, 2.8);
    ctx.fillStyle = PALETTE.shorts;
    ctx.fill();

    ctx.save();
    drawRoundedRect(ctx, lx, waistY, w, shortsH, 2.8);
    ctx.clip();
    // 赛璐璐阴影块
    ctx.fillStyle = PALETTE.shortsShade;
    if (isSide) {
      ctx.fillRect(sideSign > 0 ? lx : lx + w - 4.2, waistY, 4.2, shortsH);
    } else {
      ctx.fillRect(lx + w - 4.0, waistY, 4.0, shortsH);
    }
    // 裤侧浅蓝细条
    ctx.fillStyle = PALETTE.jersey;
    if (isSide) {
      ctx.fillRect(-1.0, waistY, 2.0, shortsH);
    } else {
      ctx.fillRect(lx + 0.6, waistY, 1.4, shortsH);
      ctx.fillRect(lx + w - 2.0, waistY, 1.4, shortsH);
    }
    ctx.restore();

    drawRoundedRect(ctx, lx, waistY, w, shortsH, 2.8);
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 正面/背面短裤中缝
    if (!isSide) {
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(0, waistY + shortsH - 2.8);
      ctx.lineTo(0, waistY + shortsH);
      ctx.stroke();
    }
    ctx.restore();
  }

  // =========================================================================
  // 强壮手臂（天蓝短袖 + 白袖口 + 肌肉前臂与握拳）
  // =========================================================================
  function drawArm(ctx, shX, shY, handX, handY, isSide, sideSign) {
    var midX = shX + (handX - shX) * 0.45 + (isSide ? -sideSign * 1.0 : (shX < 0 ? -1.2 : 1.2));
    var midY = shY + (handY - shY) * 0.45 + 0.4;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. 肌肉前臂（肤色）
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 6.6;
    ctx.beginPath();
    ctx.moveTo(midX, midY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.skin;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(midX, midY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // 2. 天蓝短袖（肩膀至肘上）
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 8.4;
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo(midX, midY);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.jersey;
    ctx.lineWidth = 5.6;
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo(midX, midY);
    ctx.stroke();

    // 白色袖口收边
    ctx.strokeStyle = PALETTE.collarWhite;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(midX - 2.2, midY - 0.5);
    ctx.lineTo(midX + 2.2, midY + 0.5);
    ctx.stroke();

    // 3. 拳头/小手
    ctx.fillStyle = PALETTE.skin;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.arc(handX, handY + 0.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // 宽肩厚实躯干（曼城天蓝球衣 #9 + 白领 + 队徽）
  // =========================================================================
  function drawTorso(ctx, torsoTopY, torsoH, isSide, sideSign, isBack) {
    var torsoW = isSide ? 14.4 : 21.0;
    var leftX = -torsoW * 0.5;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 宽肩梯形球衣轮廓（更显魔人魁梧体格）
    ctx.beginPath();
    ctx.moveTo(leftX - 0.6, torsoTopY + 3.2);
    ctx.quadraticCurveTo(leftX - 0.6, torsoTopY, leftX + 3.6, torsoTopY);
    ctx.lineTo(leftX + torsoW - 3.6, torsoTopY);
    ctx.quadraticCurveTo(leftX + torsoW + 0.6, torsoTopY, leftX + torsoW + 0.6, torsoTopY + 3.2);
    ctx.lineTo(leftX + torsoW - 0.8, torsoTopY + torsoH - 2.2);
    ctx.quadraticCurveTo(leftX + torsoW - 1.0, torsoTopY + torsoH, leftX + torsoW - 3.4, torsoTopY + torsoH);
    ctx.lineTo(leftX + 3.4, torsoTopY + torsoH);
    ctx.quadraticCurveTo(leftX + 1.0, torsoTopY + torsoH, leftX + 0.8, torsoTopY + torsoH - 2.2);
    ctx.closePath();

    ctx.fillStyle = PALETTE.jersey;
    ctx.fill();

    // 内部裁切绘制赛璐璐阴影、高光与印花
    ctx.save();
    ctx.clip();

    // 右侧/背侧硬边阴影
    ctx.fillStyle = PALETTE.jerseyShade;
    if (isSide) {
      ctx.fillRect(sideSign > 0 ? leftX - 1 : leftX + torsoW - 4.4, torsoTopY, 4.6, torsoH);
    } else {
      ctx.fillRect(leftX + torsoW - 4.4, torsoTopY, 5.2, torsoH);
    }

    // 肩部浅天蓝高光条
    ctx.fillStyle = PALETTE.jerseyLight;
    ctx.fillRect(leftX + 1.2, torsoTopY + 1.2, torsoW * 0.46, 2.2);

    // 白色圆领/V领细节
    ctx.strokeStyle = PALETTE.collarWhite;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    if (isSide) {
      ctx.moveTo(sideSign * 1.5, torsoTopY + 0.4);
      ctx.lineTo(sideSign * 5.8, torsoTopY + 2.6);
    } else {
      ctx.moveTo(-4.6, torsoTopY + 0.3);
      ctx.quadraticCurveTo(0, torsoTopY + 4.4, 4.6, torsoTopY + 0.3);
    }
    ctx.stroke();

    if (isBack) {
      // 背面大号白色 9 号
      ctx.fillStyle = PALETTE.collarWhite;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.6;
      ctx.font = '900 10.5px "Arial Black", "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText('9', 0, torsoTopY + torsoH * 0.56);
      ctx.fillText('9', 0, torsoTopY + torsoH * 0.56);
    } else if (!isSide) {
      // 左胸曼城圆形队徽
      ctx.fillStyle = PALETTE.collarWhite;
      ctx.strokeStyle = PALETTE.crestNavy;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(4.8, torsoTopY + 5.6, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.crestGold;
      ctx.beginPath();
      ctx.arc(4.8, torsoTopY + 5.6, 0.9, 0, Math.PI * 2);
      ctx.fill();

      // 胸前简洁白色 9 号标识
      ctx.fillStyle = PALETTE.collarWhite;
      ctx.font = 'bold 6.4px "Arial", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('9', -3.8, torsoTopY + 6.4);

      // 胸前赞助简约白条
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fillRect(-5.2, torsoTopY + 9.4, 10.4, 1.5);
    } else {
      // 侧面小型胸前徽标
      ctx.fillStyle = PALETTE.collarWhite;
      ctx.beginPath();
      ctx.arc(sideSign * 3.4, torsoTopY + 5.6, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // 躯干外描边（1.55px 粗黑描边）
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.55;
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // 金色小马尾（脑后扎起，随奔跑自然摆动）
  // =========================================================================
  function drawPonytail(ctx, anchorX, anchorY, dirX, sway, scale) {
    var s = scale || 1;
    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 飘逸金色小马尾主体
    ctx.beginPath();
    ctx.moveTo(0, -1.6 * s);
    ctx.quadraticCurveTo(dirX * 5.8 * s, -4.4 * s + sway * 0.4, dirX * 10.2 * s, 1.2 * s + sway);
    ctx.quadraticCurveTo(dirX * 6.8 * s, 5.2 * s + sway * 0.85, 0, 2.0 * s);
    ctx.closePath();

    ctx.fillStyle = PALETTE.hair;
    ctx.fill();

    // 马尾下缘金棕阴影
    ctx.strokeStyle = PALETTE.hairShade;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(dirX * 1.4 * s, 1.6 * s);
    ctx.quadraticCurveTo(dirX * 5.6 * s, 3.6 * s + sway * 0.7, dirX * 8.8 * s, 1.4 * s + sway * 0.95);
    ctx.stroke();

    // 马尾高光丝
    ctx.strokeStyle = PALETTE.hairHighlight;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(dirX * 1.8 * s, -1.0 * s);
    ctx.quadraticCurveTo(dirX * 5.2 * s, -2.2 * s + sway * 0.4, dirX * 7.8 * s, 0.2 * s + sway * 0.8);
    ctx.stroke();

    // 描边
    ctx.beginPath();
    ctx.moveTo(0, -1.6 * s);
    ctx.quadraticCurveTo(dirX * 5.8 * s, -4.4 * s + sway * 0.4, dirX * 10.2 * s, 1.2 * s + sway);
    ctx.quadraticCurveTo(dirX * 6.8 * s, 5.2 * s + sway * 0.85, 0, 2.0 * s);
    ctx.closePath();
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.45;
    ctx.stroke();

    // 发圈扎结
    ctx.fillStyle = PALETTE.hairTie;
    ctx.beginPath();
    ctx.ellipse(dirX * 0.6 * s, 0.2 * s, 1.7 * s, 2.3 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // =========================================================================
  // Q 版头部：金色长发向后梳扎小马尾 + 标志性咧嘴大笑（2.2 头身大头）
  // =========================================================================
  function drawHead(ctx, headCX, headCY, isSide, sideSign, isBack, sway, isArmor) {
    var rx = isSide ? 11.4 : 12.4;
    var ry = 11.4; // 头部总高约 22.8px，头顶约 -53.5

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 侧面/正面时，脑后小马尾画在头后层
    if (isSide) {
      drawPonytail(ctx, headCX - sideSign * (rx - 1.2), headCY - 1.4, -sideSign, sway, 1.0);
    } else if (!isBack) {
      // 正面视角也能从右侧耳后露出一撮辨识度极高的金色小马尾
      drawPonytail(ctx, headCX + rx * 0.72, headCY - 2.6, 1, sway * 0.7, 0.78);
    }

    // 1. 粗壮短颈
    ctx.fillStyle = PALETTE.skinShade;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.4;
    drawRoundedRect(ctx, headCX - 3.6, headCY + ry - 2.2, 7.2, 4.0, 1.4);
    ctx.fill();
    ctx.stroke();

    // 2. 耳朵（正面两侧 / 侧面一侧）
    ctx.fillStyle = PALETTE.skin;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.4;
    if (!isSide) {
      ctx.beginPath();
      ctx.arc(headCX - rx + 0.4, headCY + 1.0, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(headCX + rx - 0.4, headCY + 1.0, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 3. 头部基础轮廓（略显硬朗下颌的 Q 版圆方脸）
    ctx.beginPath();
    ctx.ellipse(headCX, headCY, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.skin;
    ctx.fill();

    // 脸部赛璐璐侧影
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(headCX, headCY, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = PALETTE.skinShade;
    if (isSide) {
      ctx.fillRect(sideSign > 0 ? headCX - rx : headCX + rx - 4.0, headCY - ry, 4.0, ry * 2);
    } else {
      ctx.fillRect(headCX + rx - 3.6, headCY - ry, 3.6, ry * 2);
    }
    ctx.restore();

    // 头部外描边
    ctx.beginPath();
    ctx.ellipse(headCX, headCY, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.55;
    ctx.stroke();

    // 4. 金色长发（向后梳拢 + 蓬松头顶）
    if (isBack) {
      // 背面：整头金发覆盖 + 中央后脑扎起小马尾
      ctx.beginPath();
      ctx.ellipse(headCX, headCY - 0.6, rx + 0.8, ry + 0.4, 0, 0, Math.PI * 2);
      ctx.fillStyle = PALETTE.hair;
      ctx.fill();

      // 后脑发丝汇聚纹理
      ctx.strokeStyle = PALETTE.hairShade;
      ctx.lineWidth = 1.25;
      for (var k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(headCX + k * 3.8, headCY - ry + 2.4);
        ctx.quadraticCurveTo(headCX + k * 2.2, headCY - 2.0, headCX, headCY + 0.5);
        ctx.stroke();
      }
      ctx.strokeStyle = PALETTE.hairHighlight;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(headCX - 1.5, headCY - 4.2, 6.2, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(headCX, headCY - 0.6, rx + 0.8, ry + 0.4, 0, 0, Math.PI * 2);
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.55;
      ctx.stroke();

      // 后脑正中扎起的小马尾
      drawPonytail(ctx, headCX, headCY + 0.8, 1, sway * 0.9, 1.05);
    } else if (isSide) {
      // 侧面：向后梳拢的金色长发 + 额前轻微自然碎发
      ctx.beginPath();
      ctx.moveTo(headCX + sideSign * (rx * 0.72), headCY - ry * 0.52);
      ctx.quadraticCurveTo(headCX + sideSign * 2.0, headCY - ry - 2.4, headCX - sideSign * (rx + 0.6), headCY - 2.6);
      ctx.quadraticCurveTo(headCX - sideSign * (rx + 1.0), headCY + 4.4, headCX - sideSign * (rx * 0.25), headCY + 3.2);
      ctx.quadraticCurveTo(headCX - sideSign * 1.2, headCY - 2.8, headCX + sideSign * (rx * 0.72), headCY - ry * 0.52);
      ctx.closePath();
      ctx.fillStyle = PALETTE.hair;
      ctx.fill();

      // 头发高光弧线
      ctx.strokeStyle = PALETTE.hairHighlight;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(headCX + sideSign * 3.5, headCY - ry + 1.8);
      ctx.quadraticCurveTo(headCX - sideSign * 2.5, headCY - ry + 0.6, headCX - sideSign * 7.2, headCY - 3.6);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 侧面耳朵叠在发际线前
      ctx.fillStyle = PALETTE.skin;
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.arc(headCX - sideSign * 1.6, headCY + 1.4, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 侧面五官：浓眉 + 蓝眼 + 咧嘴大笑
      var eyeX = headCX + sideSign * 5.2;
      var eyeY = headCY + 0.2;

      // 金棕粗眉
      ctx.strokeStyle = PALETTE.hairShade;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(eyeX - sideSign * 2.6, eyeY - 3.2);
      ctx.lineTo(eyeX + sideSign * 2.2, eyeY - 2.5);
      ctx.stroke();

      // 眼睛
      ctx.fillStyle = PALETTE.eyeDark;
      ctx.beginPath();
      ctx.ellipse(eyeX, eyeY, 1.55, 2.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(eyeX + sideSign * 0.4, eyeY - 0.6, 0.65, 0, Math.PI * 2);
      ctx.fill();

      // 标志性咧嘴大笑（侧面大开笑口 + 白牙）
      var mouthX = headCX + sideSign * 6.0;
      var mouthY = headCY + 5.0;
      ctx.beginPath();
      ctx.moveTo(mouthX - sideSign * 3.6, mouthY - 0.5);
      ctx.lineTo(mouthX + sideSign * 2.6, mouthY - 0.8);
      ctx.quadraticCurveTo(mouthX + sideSign * 1.2, mouthY + 4.2, mouthX - sideSign * 3.6, mouthY - 0.5);
      ctx.closePath();
      ctx.fillStyle = PALETTE.mouthInner;
      ctx.fill();
      // 上排亮白牙齿
      ctx.fillStyle = PALETTE.teeth;
      ctx.fillRect(
        sideSign > 0 ? mouthX - 3.0 : mouthX - 2.0,
        mouthY - 0.6,
        5.0,
        1.5
      );
      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else {
      // 正面：蓬松金发中分/偏分后梳发冠
      ctx.beginPath();
      ctx.moveTo(headCX - rx - 0.4, headCY - 1.2);
      ctx.quadraticCurveTo(headCX - rx - 1.2, headCY - ry - 1.4, headCX - 2.2, headCY - ry - 1.8);
      ctx.quadraticCurveTo(headCX + 4.5, headCY - ry - 2.4, headCX + rx + 1.0, headCY - ry * 0.55);
      ctx.quadraticCurveTo(headCX + rx + 0.8, headCY - 1.5, headCX + rx - 0.4, headCY - 0.6);
      // 额前自然斜分刘海弧线
      ctx.quadraticCurveTo(headCX + 5.4, headCY - 6.8, headCX + 1.2, headCY - 5.2);
      ctx.quadraticCurveTo(headCX - 4.8, headCY - 6.6, headCX - rx - 0.4, headCY - 1.2);
      ctx.closePath();
      ctx.fillStyle = PALETTE.hair;
      ctx.fill();

      // 头发亮色高光
      ctx.strokeStyle = PALETTE.hairHighlight;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(headCX - 6.5, headCY - ry + 2.2);
      ctx.quadraticCurveTo(headCX, headCY - ry + 0.4, headCX + 6.2, headCY - ry + 2.4);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 正面五官：北欧浅金粗眉
      ctx.strokeStyle = PALETTE.hairShade;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(headCX - 6.4, headCY - 2.4);
      ctx.lineTo(headCX - 2.4, headCY - 1.8);
      ctx.moveTo(headCX + 2.4, headCY - 1.8);
      ctx.lineTo(headCX + 6.4, headCY - 2.4);
      ctx.stroke();

      // 明亮自信双眼（带高光点）
      var eyeOffsets = [-4.4, 4.4];
      for (var e = 0; e < 2; e++) {
        var ex = headCX + eyeOffsets[e];
        var ey = headCY + 0.8;
        ctx.fillStyle = PALETTE.eyeDark;
        ctx.beginPath();
        ctx.ellipse(ex, ey, 1.65, 2.05, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isArmor ? PALETTE.fxCyan : '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex - 0.45, ey - 0.65, 0.7, 0, Math.PI * 2);
        ctx.fill();
      }

      // 阳光腮红
      ctx.fillStyle = PALETTE.skinBlush;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.ellipse(headCX - 7.4, headCY + 3.6, 2.0, 1.1, 0, 0, Math.PI * 2);
      ctx.ellipse(headCX + 7.4, headCY + 3.6, 2.0, 1.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // 标志性「咧嘴大笑」（大开半圆露齿笑容）
      var my = headCY + 4.4;
      ctx.beginPath();
      ctx.moveTo(headCX - 5.2, my);
      ctx.lineTo(headCX + 5.2, my);
      ctx.quadraticCurveTo(headCX + 4.4, my + 5.0, headCX, my + 5.0);
      ctx.quadraticCurveTo(headCX - 4.4, my + 5.0, headCX - 5.2, my);
      ctx.closePath();
      ctx.fillStyle = PALETTE.mouthInner;
      ctx.fill();

      // 整齐雪白上排牙
      ctx.save();
      ctx.clip();
      ctx.fillStyle = PALETTE.teeth;
      ctx.fillRect(headCX - 5.4, my, 10.8, 1.85);
      ctx.restore();

      ctx.strokeStyle = PALETTE.outline;
      ctx.lineWidth = 1.25;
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
    // 若外层未调用 update，在绘制时自动递减视觉计时器
    if (!player._haalandUpdateDriven && fx.lastRenderTime > 0 && time > fx.lastRenderTime) {
      var rdt = Math.min(0.05, time - fx.lastRenderTime);
      if (fx.armorTimer > 0) fx.armorTimer = Math.max(0, fx.armorTimer - rdt);
      if (fx.cannonTimer > 0) fx.cannonTimer = Math.max(0, fx.cannonTimer - rdt);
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
      : (time * (isMoving ? 10.5 : 3.2));

    var cosF = Math.cos(facing);
    var sinF = Math.sin(facing);
    var isSide = Math.abs(cosF) > Math.abs(sinF) * 0.85;
    var sideSign = cosF >= 0 ? 1 : -1;
    var isBack = !isSide && sinF < -0.15;

    var isKicking = (anim && anim.isKicking) || player.animState === 'kick' || (player._kickTimer && player._kickTimer > 0);
    var isArmor = fx.armorTimer > 0 || (player._superArmorTimer && player._superArmorTimer > 0);

    var runAmp = isMoving ? clamp(speed / 240, 0.35, 1.0) : 0;
    var bobY = isMoving ? -Math.abs(Math.sin(phase)) * 2.4 * runAmp : Math.sin(time * 3.0) * 0.55;
    var stride = isMoving ? Math.sin(phase) * 5.8 * runAmp : 0;
    var armSwing = isMoving ? Math.sin(phase + Math.PI) * 5.0 * runAmp : 0;
    var ponytailSway = Math.sin(phase * 0.9 + 0.6) * (isMoving ? 2.6 * runAmp : 0.7);
    var bodyTilt = isMoving ? (isSide ? sideSign * 0.08 * runAmp : 0) : 0;
    if (isKicking) {
      bodyTilt += isSide ? -sideSign * 0.09 : 0.04;
    }

    ctx.save();
    if (!hasHelpers) {
      ctx.translate(player.x || 0, player.y || 0);
    }

    // 1. 脚底阴影与阵营光圈（优先调用 helpers.drawShadow / helpers.drawTeamRing）
    if (hasHelpers && typeof arg4.drawShadow === 'function') {
      arg4.drawShadow(ctx, player, anim);
    } else {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 1.5, 14.5 * WIDTH_SCALE, 5.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (hasHelpers && typeof arg4.drawTeamRing === 'function') {
      arg4.drawTeamRing(ctx, player, anim);
    } else {
      var ringColor = player.team === 'red' ? PALETTE.teamRed : PALETTE.teamBlue;
      ctx.save();
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = isControlled ? 2.6 : 1.9;
      ctx.beginPath();
      ctx.ellipse(0, 1.5, 17.5 * WIDTH_SCALE, 7.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. 技能地面矢量特效
    drawSkillGroundFx(ctx, player, fx, time);

    // 3. 角色主体（原点 (0,0) 在脚底，头顶 y = -53.5）
    ctx.save();
    ctx.translate(0, bobY);
    if (bodyTilt !== 0) {
      ctx.rotate(bodyTilt);
    }

    // 垂直骨架坐标（严格对齐 visualHeight = 53.5，2.2 头身比）
    var footBaseY = 0;
    var waistY = -16.4;
    var shortsH = 7.4;
    var torsoTopY = -30.8;
    var torsoH = 15.2;
    var headCY = -42.0; // 头顶 -42.0 - 11.4 = -53.4 (~ -53.5)

    var hipSpread = isSide ? 2.4 : 4.8;
    var kickLift = isKicking ? -3.4 : 0;
    var kickForward = isKicking ? (isSide ? sideSign * 6.4 : 3.2) : 0;

    // 腿部绘制
    if (isSide) {
      // 后腿
      drawLeg(ctx, -sideSign * hipSpread * 0.5, waistY + shortsH - 1.2, -sideSign * stride * 0.9, footBaseY - Math.max(0, -stride * 0.25), true, sideSign, false);
      // 白色短裤
      drawShorts(ctx, waistY, shortsH, true, sideSign);
      // 前腿（踢球腿）
      drawLeg(ctx, sideSign * hipSpread * 0.5, waistY + shortsH - 1.2, sideSign * stride * 0.9 + kickForward, footBaseY - Math.max(0, stride * 0.25) + kickLift, true, sideSign, false);
    } else {
      drawLeg(ctx, -hipSpread, waistY + shortsH - 1.2, -hipSpread - stride * 0.18, footBaseY - Math.max(0, stride * 0.35), false, sideSign, isBack);
      drawLeg(ctx, hipSpread, waistY + shortsH - 1.2, hipSpread + stride * 0.18 + kickForward * 0.35, footBaseY - Math.max(0, -stride * 0.35) + kickLift, false, sideSign, isBack);
      drawShorts(ctx, waistY, shortsH, false, sideSign);
    }

    // 手臂与宽肩躯干
    var shoulderY = torsoTopY + 3.4;
    if (isSide) {
      // 远侧手臂
      drawArm(ctx, -sideSign * 3.0, shoulderY, -sideSign * 5.2 - sideSign * armSwing, shoulderY + 9.2, true, sideSign);
      // 躯干
      drawTorso(ctx, torsoTopY, torsoH, true, sideSign, false);
      // 近侧手臂
      drawArm(ctx, sideSign * 2.2, shoulderY, sideSign * 4.4 + sideSign * armSwing, shoulderY + 9.4, true, sideSign);
    } else {
      drawArm(ctx, -10.8, shoulderY, -12.6, shoulderY + 9.4 + armSwing * 0.45, false, sideSign);
      drawArm(ctx, 10.8, shoulderY, 12.6, shoulderY + 9.4 - armSwing * 0.45, false, sideSign);
      drawTorso(ctx, torsoTopY, torsoH, false, sideSign, isBack);
    }

    // Q 版大头（金发小马尾 + 咧嘴大笑）
    drawHead(ctx, 0, headCY, isSide, sideSign, isBack, ponytailSway, isArmor);

    ctx.restore();
    ctx.restore();
  }

  // =========================================================================
  // 键 2 专属技：魔人推土重炮
  // 冷却 9.0s；短时霸体抗滑铲硬直；持球轰出超强低平暴力抽射（射程约 900）；无球推土冲锋
  // =========================================================================
  function createStarSkill() {
    var skill = {
      id: 'haaland_bulldozer_cannon',
      name: '魔人推土重炮',
      description: '开启1.6s霸体免疫滑铲硬直；持球轰出射程约900的超强低平暴力抽射，无球则发动推土冲锋强行突入禁区。',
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
        player._haalandUpdateDriven = true;

        if (fx.cannonTimer > 0) {
          fx.cannonTimer = Math.max(0, fx.cannonTimer - step);
        }

        // 霸体状态持续免疫滑铲硬直与保护控球
        if (fx.armorTimer > 0) {
          fx.armorTimer = Math.max(0, fx.armorTimer - step);
          player._superArmorTimer = fx.armorTimer;
          player._stunTimer = 0;
          if (typeof player._stealProtectTimer === 'number') {
            player._stealProtectTimer = Math.max(player._stealProtectTimer, 0.25);
          } else {
            player._stealProtectTimer = 0.25;
          }
        } else if (player._superArmorTimer > 0) {
          player._superArmorTimer = 0;
        }

        // 无球推土冲锋推进（带轻微身体对抗挤开效果）
        if (fx.surgeTimer > 0) {
          fx.surgeTimer = Math.max(0, fx.surgeTimer - step);
          var svx = Math.cos(fx.surgeAngle) * SURGE_SPEED;
          var svy = Math.sin(fx.surgeAngle) * SURGE_SPEED;
          player.vx = svx;
          player.vy = svy;
          player.facing = fx.surgeAngle;

          if (world && Array.isArray(world.players)) {
            for (var i = 0; i < world.players.length; i++) {
              var opp = world.players[i];
              if (!opp || opp.id === player.id || opp.team === player.team) continue;
              var dx = opp.x - player.x;
              var dy = opp.y - player.y;
              var dist = Math.hypot(dx, dy);
              if (dist > 0.01 && dist < 38) {
                var push = (38 - dist) * 4.5;
                opp.vx = (opp.vx || 0) + (dx / dist) * push;
                opp.vy = (opp.vy || 0) + (dy / dist) * push;
              }
            }
          }
        }
      },

      trigger: function (world, player, cmd) {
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

        // 无论有球无球，均激活短时霸体（抗滑铲硬直）
        fx.armorTimer = ARMOR_DURATION;
        player._superArmorTimer = ARMOR_DURATION;
        player._stunTimer = 0;
        player._stealProtectTimer = Math.max(player._stealProtectTimer || 0, ARMOR_DURATION);

        var ball = world.ball;
        var hasBall = !!(ball && ball.ownerId === player.id);

        if (hasBall) {
          // ---------------------------------------------------------------
          // 持球释放：超强低平暴力抽射（初速 1160，vz 155，射程约 900）
          // ---------------------------------------------------------------
          var pitch = world.pitch || { width: 2600, height: 1600, goalWidth: 260, goalHeight: 95 };
          var attackRight = player.team !== 'red';
          var goalX = attackRight ? pitch.width : 0;
          var centerY = pitch.height * 0.5;
          var goalAngle = Math.atan2(centerY - player.y, goalX - player.x);

          // 优先读取输入方向；若面朝球门方向 ±38° 内则轻微吸附至球门范围增强手感
          var aimAngle = typeof player.facing === 'number' ? player.facing : goalAngle;
          if (cmd && (Math.abs(cmd.moveX || 0) > 0.15 || Math.abs(cmd.moveY || 0) > 0.15)) {
            aimAngle = Math.atan2(cmd.moveY, cmd.moveX);
          }
          var diffToGoal = normalizeAngle(goalAngle - aimAngle);
          if (Math.abs(diffToGoal) < 0.66) {
            // 瞄准球门内侧低平暴抽，保留玩家微调角度
            aimAngle = aimAngle + diffToGoal * 0.55;
          }

          var vx = Math.cos(aimAngle) * SHOT_SPEED;
          var vy = Math.sin(aimAngle) * SHOT_SPEED;

          if (FAS.Physics && typeof FAS.Physics.kickBall === 'function') {
            FAS.Physics.kickBall(ball, vx, vy, SHOT_VZ, 0);
          } else {
            ball.ownerId = null;
            ball.vx = vx;
            ball.vy = vy;
            ball.vz = SHOT_VZ;
            ball.spin = 0;
          }
          ball.heading = aimAngle;
          ball.lastKickerId = player.id;
          ball.lastTouchPlayerId = player.id;
          ball.lastTouchTeam = player.team;
          ball.pickupCooldown = 0.24;

          player.facing = aimAngle;
          player.animState = 'kick';
          player._kickTimer = 0.30;

          if (world.stats && world.stats[player.team]) {
            world.stats[player.team].shots = (world.stats[player.team].shots || 0) + 1;
          }

          fx.cannonTimer = fx.cannonDuration;
          fx.cannonOriginX = player.x;
          fx.cannonOriginY = player.y;
          fx.cannonAngle = aimAngle;
          fx.cannonDist = Math.min(340, SHOT_RANGE * 0.38);

          pushWorldEvent(world, {
            type: 'shot',
            x: player.x,
            y: player.y,
            z: 0,
            power: 1.2,
            team: player.team,
            playerId: player.id
          });
          pushWorldEvent(world, {
            type: 'star_skill',
            skillId: 'haaland_bulldozer_cannon',
            mode: 'power_shot',
            x: player.x,
            y: player.y,
            z: 0,
            angle: aimAngle,
            range: SHOT_RANGE,
            armorDuration: ARMOR_DURATION,
            power: 1.2,
            team: player.team,
            playerId: player.id
          });
          return true;
        }

        // ---------------------------------------------------------------
        // 无球释放：开启霸体 + 魔人推土冲锋
        // ---------------------------------------------------------------
        var surgeAngle = typeof player.facing === 'number' ? player.facing : 0;
        if (cmd && (Math.abs(cmd.moveX || 0) > 0.15 || Math.abs(cmd.moveY || 0) > 0.15)) {
          surgeAngle = Math.atan2(cmd.moveY, cmd.moveX);
        }
        fx.surgeTimer = SURGE_DURATION;
        fx.surgeAngle = surgeAngle;
        player.facing = surgeAngle;
        player.vx = Math.cos(surgeAngle) * SURGE_SPEED;
        player.vy = Math.sin(surgeAngle) * SURGE_SPEED;

        pushWorldEvent(world, {
          type: 'star_skill',
          skillId: 'haaland_bulldozer_cannon',
          mode: 'bulldozer_surge',
          x: player.x,
          y: player.y,
          z: 0,
          angle: surgeAngle,
          armorDuration: ARMOR_DURATION,
          power: 0.9,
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
    id: 'haaland',
    name: '哈兰德',
    enName: 'Erling Haaland',
    faction: 'A',
    role: 'FW',
    number: 9,

    // 严格身高与体格参数（全场最高最壮魔人）
    heightCm: 195,
    visualHeight: VISUAL_HEIGHT,
    widthScale: WIDTH_SCALE,
    radius: 17.5,

    // 六维能力（总和 488，射门 97 顶尖终结）
    stats: {
      speed: 88,
      shoot: 97,
      pass: 72,
      dribble: 77,
      defense: 68,
      stamina: 86
    },

    visual: {
      heightCm: 195,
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
