(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});
  FAS.Roster = FAS.Roster || {};

  // =========================================================================
  // 调色板与基础常量（严格对齐 5人.jpeg 最左侧做题王 + STYLE_BIBLE.md）
  // =========================================================================
  var PALETTE = {
    outline: '#1E2430',
    skin: '#F2C9A5',
    skinShade: '#DFA87E',
    skinBlush: '#E9B190',
    hair: '#18181B',
    hairHighlight: '#32353E',
    glassesFrame: '#14161B',
    glassesLens: 'rgba(226, 240, 255, 0.26)',
    jacketWhite: '#F8FAFC',
    jacketWhiteShade: '#DCE4F0',
    hazeBlue: '#4A7EC7',
    hazeBlueShade: '#35609E',
    hazeBlueLight: '#6A9BE0',
    stripeWhite: '#FFFFFF',
    zipper: '#64748B',
    zipperPull: '#94A3B8',
    backNumber: '#1E3A6E',
    pantsBlue: '#4A7EC7',
    pantsShade: '#355F9B',
    shoeWhite: '#F8FAFC',
    shoeGrey: '#CBD5E1',
    shoeSole: '#64748B',
    fxGreen: '#4ADE80',
    fxGreenSoft: '#86EFAC',
    fxChalk: '#FEF08A',
    teamBlue: '#3B82F6',
    teamRed: '#EF4444'
  };

  var SKILL_COOLDOWN = 8.5;
  var SHOT_SPEED = 820;
  var SHOT_VZ = 95;
  var SHOT_RANGE = 860;
  var PREDICT_DURATION = 1.5;
  var INTERCEPT_BONUS = 14;
  var TACKLE_BONUS = 12;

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
    if (!player._examKingFx) {
      player._examKingFx = {
        lensGlintTimer: 0,
        lensGlintDuration: 0.45,
        parabolaTimer: 0,
        parabolaDuration: 0.85,
        parabolaPoints: null,
        predictTimer: 0,
        predictDuration: PREDICT_DURATION,
        lastTriggerTick: -99999,
        lastRenderTime: 0
      };
    }
    return player._examKingFx;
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
  // 地面辅助线与预判扇区绘制（无发光模糊，纯清晰手绘几何线）
  // =========================================================================
  function drawSkillGroundFx(ctx, player, fx, facing, time) {
    // 1. 持球释放后的地面绿色几何抛物线辅助线
    if (fx.parabolaTimer > 0 && fx.parabolaPoints) {
      var p = fx.parabolaPoints;
      var alpha = clamp(fx.parabolaTimer / fx.parabolaDuration, 0, 1);

      ctx.save();
      ctx.translate(-(player.x || 0), -(player.y || 0));
      ctx.globalAlpha = alpha * 0.88;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 弦线辅助虚线（直连起点与落点）
      ctx.strokeStyle = PALETTE.fxGreenSoft;
      ctx.lineWidth = 1.1;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(p.x0, p.y0);
      ctx.lineTo(p.x2, p.y2);
      ctx.stroke();

      // 主几何抛物弧线
      ctx.strokeStyle = PALETTE.fxGreen;
      ctx.lineWidth = 2.0;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.moveTo(p.x0, p.y0);
      ctx.quadraticCurveTo(p.cx, p.cy, p.x2, p.y2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 切线法向直角小记号（起点处）
      var tx = p.cx - p.x0;
      var ty = p.cy - p.y0;
      var tLen = Math.hypot(tx, ty) || 1;
      tx /= tLen;
      ty /= tLen;
      var nx = -ty;
      var ny = tx;
      ctx.strokeStyle = PALETTE.fxChalk;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x0 + tx * 14, p.y0 + ty * 14);
      ctx.lineTo(p.x0 + tx * 14 + nx * 8, p.y0 + ty * 14 + ny * 8);
      ctx.lineTo(p.x0 + nx * 8, p.y0 + ny * 8);
      ctx.stroke();

      // 落点十字准星与小圆点
      ctx.strokeStyle = PALETTE.fxGreen;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(p.x2, p.y2, 6, 0, Math.PI * 2);
      ctx.moveTo(p.x2 - 9, p.y2);
      ctx.lineTo(p.x2 + 9, p.y2);
      ctx.moveTo(p.x2, p.y2 - 9);
      ctx.lineTo(p.x2, p.y2 + 9);
      ctx.stroke();

      // 曲线中点微标粉笔公式
      var midX = 0.25 * p.x0 + 0.5 * p.cx + 0.25 * p.x2;
      var midY = 0.25 * p.y0 + 0.5 * p.cy + 0.25 * p.y2;
      ctx.font = 'bold 9px Consolas, "Courier New", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.outline;
      ctx.fillText('y=ax²+bx', midX + 1, midY - 7);
      ctx.fillStyle = PALETTE.fxChalk;
      ctx.fillText('y=ax²+bx', midX, midY - 8);

      ctx.restore();
    }

    // 2. 无球 1.5s 几何预判态：正面绿色几何拦截扇区
    if (fx.predictTimer > 0) {
      var pAlpha = clamp(fx.predictTimer / 0.35, 0, 1);
      var pulse = 0.85 + 0.15 * Math.sin(time * 12);
      var coneRadius = 46;
      var halfArc = 0.92;

      ctx.save();
      ctx.translate(0, 1);
      ctx.scale(1, 0.72); // 透视压扁贴地

      // 淡绿半透明几何扇面
      ctx.fillStyle = 'rgba(74, 222, 128, ' + (0.14 * pAlpha * pulse).toFixed(3) + ')';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, coneRadius, facing - halfArc, facing + halfArc);
      ctx.closePath();
      ctx.fill();

      // 外弧虚线 + 半径标尺线
      ctx.strokeStyle = 'rgba(74, 222, 128, ' + (0.85 * pAlpha).toFixed(3) + ')';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, coneRadius, facing - halfArc, facing + halfArc);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(134, 239, 172, ' + (0.72 * pAlpha).toFixed(3) + ')';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(facing - halfArc) * coneRadius, Math.sin(facing - halfArc) * coneRadius);
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(facing + halfArc) * coneRadius, Math.sin(facing + halfArc) * coneRadius);
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(facing) * coneRadius, Math.sin(facing) * coneRadius);
      ctx.stroke();

      // 内弧角度记号
      ctx.strokeStyle = 'rgba(254, 240, 138, ' + (0.75 * pAlpha).toFixed(3) + ')';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 17, facing - halfArc, facing + halfArc);
      ctx.stroke();

      ctx.restore();
    }
  }

  // =========================================================================
  // 脚下队伍圆环（优先调用 helpers.drawTeamRing，无则本地绘制）
  // =========================================================================
  function renderTeamRing(ctx, player, isControlled, helpers) {
    if (helpers && typeof helpers.drawTeamRing === 'function') {
      helpers.drawTeamRing(ctx, player, isControlled);
      return;
    }

    var ringColor = player.team === 'red' ? PALETTE.teamRed : PALETTE.teamBlue;
    var rx = 15.5;
    var ry = 8.2;

    ctx.save();
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = isControlled ? 2.4 : 1.7;
    ctx.globalAlpha = isControlled ? 0.92 : 0.72;
    ctx.beginPath();
    ctx.ellipse(0, 2, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (isControlled) {
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(0, 2, rx + 3, ry + 1.8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // =========================================================================
  // 单腿 + 运动校裤双白杠 + 白灰运动鞋
  // =========================================================================
  function drawLegAndShoe(ctx, hipX, hipY, footX, footY, isSide, sideSign, isBack) {
    var kneeX = (hipX + footX) * 0.5 + (isSide ? sideSign * 1.4 : 0);
    var kneeY = (hipY + footY) * 0.5;
    var legW = isSide ? 5.6 : 5.4;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. 雾霾蓝校裤腿主体
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = legW + 2.8;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.quadraticCurveTo(kneeX, kneeY, footX, footY - 2.6);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.pantsBlue;
    ctx.lineWidth = legW;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.quadraticCurveTo(kneeX, kneeY, footX, footY - 2.6);
    ctx.stroke();

    // 裤腿暗面阴影
    ctx.strokeStyle = PALETTE.pantsShade;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(hipX + (isSide ? -sideSign * 1.4 : 1.2), hipY + 0.8);
    ctx.quadraticCurveTo(
      kneeX + (isSide ? -sideSign * 1.4 : 1.2),
      kneeY,
      footX + (isSide ? -sideSign * 1.2 : 1.0),
      footY - 3.0
    );
    ctx.stroke();

    // 2. 清晰白色双杠（裤腿外侧）
    var stripeOffset = isSide ? 0 : (hipX < 0 ? -1.8 : 1.8);
    ctx.strokeStyle = PALETTE.stripeWhite;
    ctx.lineWidth = 0.85;
    for (var s = -1; s <= 1; s += 2) {
      var sx = isSide ? s * 0.95 : stripeOffset + s * 0.55;
      ctx.beginPath();
      ctx.moveTo(hipX + sx, hipY + 0.5);
      ctx.quadraticCurveTo(kneeX + sx, kneeY, footX + sx, footY - 3.2);
      ctx.stroke();
    }

    // 3. 干净白灰运动球鞋
    var dir = isSide ? sideSign : (hipX < 0 ? -0.35 : 0.35);
    var shoeW = isSide ? 8.8 : 7.0;
    var shoeH = 4.2;
    var sx0 = footX - shoeW * 0.45 + (isSide ? sideSign * 1.4 : dir * 0.8);
    var sy0 = footY - shoeH + 1.0;

    // 鞋底灰条
    drawRoundedRect(ctx, sx0, sy0, shoeW, shoeH, 1.9);
    ctx.fillStyle = PALETTE.shoeWhite;
    ctx.fill();

    // 鞋侧灰色装饰块 + 鞋底
    ctx.fillStyle = PALETTE.shoeGrey;
    ctx.beginPath();
    ctx.rect(sx0 + 0.8, sy0 + shoeH - 1.8, shoeW - 1.6, 1.5);
    ctx.fill();

    if (!isBack) {
      // 鞋面浅灰拼接弧
      ctx.strokeStyle = PALETTE.shoeSole;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(sx0 + 1.2, sy0 + shoeH - 1.2);
      ctx.lineTo(sx0 + shoeW - 1.2, sy0 + shoeH - 1.2);
      ctx.stroke();
    }

    // 手绘深色描边
    drawRoundedRect(ctx, sx0, sy0, shoeW, shoeH, 1.9);
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.45;
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // 雾霾蓝双白杠拉链袖子 + 自然肤色小手
  // =========================================================================
  function drawSleeveAndHand(ctx, shX, shY, handX, handY, isSide, sideSign) {
    var elbowX = (shX + handX) * 0.5 + (isSide ? -sideSign * 1.2 : (shX < 0 ? -1.0 : 1.0));
    var elbowY = (shY + handY) * 0.5 + 0.6;
    var sleeveW = 4.6;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 袖子外描边
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = sleeveW + 2.8;
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.quadraticCurveTo(elbowX, elbowY, handX, handY);
    ctx.stroke();

    // 雾霾蓝袖体
    ctx.strokeStyle = PALETTE.hazeBlue;
    ctx.lineWidth = sleeveW;
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.quadraticCurveTo(elbowX, elbowY, handX, handY);
    ctx.stroke();

    // 清晰白色双杠
    var outerOffset = isSide ? 0 : (shX < 0 ? -1.1 : 1.1);
    ctx.strokeStyle = PALETTE.stripeWhite;
    ctx.lineWidth = 0.8;
    for (var s = -1; s <= 1; s += 2) {
      var ox = isSide ? s * 0.85 : outerOffset + s * 0.55;
      ctx.beginPath();
      ctx.moveTo(shX + ox, shY - 0.3);
      ctx.quadraticCurveTo(elbowX + ox, elbowY - 0.2, handX + ox * 0.8, handY - 0.6);
      ctx.stroke();
    }

    // 暖自然肤色圆润小手
    ctx.fillStyle = PALETTE.skin;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(handX, handY + 0.6, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // 校服外套躯干（纯白胸腹 + 雾霾蓝立领/下摆/中央拉链 / 背面深蓝 100）
  // =========================================================================
  function drawUniformTorso(ctx, torsoTopY, torsoH, isSide, sideSign, isBack) {
    var torsoW = isSide ? 11.4 : 15.8;
    var leftX = -torsoW * 0.5;
    var hemH = 3.2;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. 纯白校服主体
    drawRoundedRect(ctx, leftX, torsoTopY, torsoW, torsoH, 3.6);
    ctx.fillStyle = PALETTE.jacketWhite;
    ctx.fill();

    // 左侧/背侧微冷阴影增加立体感
    ctx.save();
    drawRoundedRect(ctx, leftX, torsoTopY, torsoW, torsoH, 3.6);
    ctx.clip();

    ctx.fillStyle = PALETTE.jacketWhiteShade;
    if (isSide) {
      ctx.fillRect(sideSign > 0 ? leftX : leftX + torsoW - 3.6, torsoTopY, 3.6, torsoH);
    } else {
      ctx.fillRect(leftX + torsoW - 3.2, torsoTopY, 3.2, torsoH);
    }

    // 2. 雾霾蓝肩部拼接线（领口两侧）
    ctx.fillStyle = PALETTE.hazeBlue;
    ctx.fillRect(leftX, torsoTopY, torsoW, 2.3);

    // 3. 雾霾蓝下摆罗纹
    ctx.fillStyle = PALETTE.hazeBlue;
    ctx.fillRect(leftX, torsoTopY + torsoH - hemH, torsoW, hemH);
    ctx.fillStyle = PALETTE.hazeBlueShade;
    ctx.fillRect(leftX, torsoTopY + torsoH - 1.1, torsoW, 1.1);

    // 4. 正面中央竖拉链 / 侧面胸前拉链 / 背面深蓝 100 号
    if (isBack) {
      // 背面深蓝 100 号（清晰利落）
      ctx.fillStyle = PALETTE.backNumber;
      ctx.font = 'bold 7.2px "Arial Narrow", "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('100', 0, torsoTopY + torsoH * 0.50);
    } else if (isSide) {
      var zipX = sideSign * (torsoW * 0.34);
      ctx.strokeStyle = PALETTE.zipper;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(zipX, torsoTopY + 1.5);
      ctx.lineTo(zipX, torsoTopY + torsoH - 0.5);
      ctx.stroke();
    } else {
      // 正面中央竖拉链
      ctx.strokeStyle = PALETTE.zipper;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(0, torsoTopY + 1.2);
      ctx.lineTo(0, torsoTopY + torsoH - 0.4);
      ctx.stroke();

      // 拉链头
      ctx.fillStyle = PALETTE.zipperPull;
      ctx.fillRect(-1.0, torsoTopY + 2.8, 2.0, 2.2);

      // 校服斜插兜微线
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-5.2, torsoTopY + torsoH - 6.0);
      ctx.lineTo(-3.4, torsoTopY + torsoH - 3.6);
      ctx.moveTo(5.2, torsoTopY + torsoH - 6.0);
      ctx.lineTo(3.4, torsoTopY + torsoH - 3.6);
      ctx.stroke();
    }
    ctx.restore();

    // 外套 1.5px 手绘深色描边
    drawRoundedRect(ctx, leftX, torsoTopY, torsoW, torsoH, 3.6);
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 5. 雾霾蓝立领
    var collarW = isSide ? 7.6 : 9.4;
    var collarH = 3.2;
    drawRoundedRect(ctx, -collarW * 0.5, torsoTopY - 2.1, collarW, collarH, 1.3);
    ctx.fillStyle = PALETTE.hazeBlue;
    ctx.fill();
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 领口拉链顶端小立线
    if (!isBack && !isSide) {
      ctx.strokeStyle = PALETTE.zipper;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(0, torsoTopY - 1.5);
      ctx.lineTo(0, torsoTopY + 1.1);
      ctx.stroke();
    }

    ctx.restore();
  }

  // =========================================================================
  // Q 版写实大头（寸头 + 圆角矩形黑框眼镜 + 浓眉小眼 + 小胡须与下巴胡茬）
  // =========================================================================
  function drawHead(ctx, headCenterY, isSide, sideSign, isBack, glintProgress) {
    var rx = isSide ? 9.8 : 10.6;
    var ry = 10.6;

    ctx.save();
    ctx.translate(0, headCenterY);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. 脖子（极短连接领口）
    ctx.fillStyle = PALETTE.skinShade;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.35;
    drawRoundedRect(ctx, -3.0, ry - 2.2, 6.0, 4.0, 1.4);
    ctx.fill();
    ctx.stroke();

    // 2. 耳朵（正面双耳 / 侧面后耳 / 背面双耳）
    ctx.fillStyle = PALETTE.skin;
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.4;
    if (isSide) {
      ctx.beginPath();
      ctx.ellipse(-sideSign * (rx - 1.2), 0.8, 2.0, 2.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(-rx + 0.3, 0.8, 2.0, 2.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(rx - 0.3, 0.8, 2.0, 2.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 3. 头型（略带写实下颌弧度的 Q 版大头）
    ctx.beginPath();
    ctx.moveTo(-rx, -1.5);
    ctx.bezierCurveTo(-rx, -ry - 0.6, rx, -ry - 0.6, rx, -1.5);
    ctx.bezierCurveTo(rx, ry * 0.65, rx * 0.56, ry + 0.4, 0, ry + 0.6);
    ctx.bezierCurveTo(-rx * 0.56, ry + 0.4, -rx, ry * 0.65, -rx, -1.5);
    ctx.closePath();
    ctx.fillStyle = PALETTE.skin;
    ctx.fill();

    // 面部暖色阴影（下颌/侧颊）
    ctx.save();
    ctx.clip();
    ctx.fillStyle = PALETTE.skinShade;
    if (isSide) {
      ctx.fillRect(sideSign > 0 ? -rx : rx - 4.2, -ry, 4.2, ry * 2.2);
    } else {
      ctx.fillRect(rx - 3.4, -ry, 3.6, ry * 2.2);
    }
    ctx.restore();

    // 4. 利落黑寸头（贴合头顶的圆润短寸）
    if (isBack) {
      // 背面：覆盖后脑勺的利落黑寸头 + 颈后干净发际线
      ctx.beginPath();
      ctx.moveTo(-rx, 1.2);
      ctx.bezierCurveTo(-rx, -ry - 0.9, rx, -ry - 0.9, rx, 1.2);
      ctx.quadraticCurveTo(rx * 0.72, 6.2, 0, 6.4);
      ctx.quadraticCurveTo(-rx * 0.72, 6.2, -rx, 1.2);
      ctx.closePath();
      ctx.fillStyle = PALETTE.hair;
      ctx.fill();

      // 寸头顶部柔和灰高光弧
      ctx.strokeStyle = PALETTE.hairHighlight;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -3.0, rx * 0.65, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();

      // 背面露出的镜腿末端
      ctx.strokeStyle = PALETTE.glassesFrame;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-rx + 0.5, -0.4);
      ctx.lineTo(-rx - 0.6, 0.2);
      ctx.moveTo(rx - 0.5, -0.4);
      ctx.lineTo(rx + 0.6, 0.2);
      ctx.stroke();
    } else if (isSide) {
      // 侧面：贴合头顶+后脑的寸头 + 利落鬓角
      ctx.beginPath();
      ctx.moveTo(-sideSign * rx, 2.0);
      ctx.bezierCurveTo(-sideSign * rx, -ry - 0.9, sideSign * rx, -ry - 0.8, sideSign * (rx * 0.84), -4.2);
      ctx.lineTo(sideSign * (rx * 0.45), -4.8);
      ctx.lineTo(-sideSign * (rx * 0.15), -3.2);
      ctx.lineTo(-sideSign * (rx * 0.35), 1.4);
      ctx.lineTo(-sideSign * (rx * 0.62), 3.6);
      ctx.quadraticCurveTo(-sideSign * rx, 4.2, -sideSign * rx, 2.0);
      ctx.closePath();
      ctx.fillStyle = PALETTE.hair;
      ctx.fill();

      // 顶部微高光
      ctx.strokeStyle = PALETTE.hairHighlight;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-sideSign * 4.5, -ry + 2.4);
      ctx.quadraticCurveTo(0, -ry + 1.2, sideSign * 4.8, -ry + 2.8);
      ctx.stroke();
    } else {
      // 正面：利落齐整黑寸头 + 两侧短鬓角
      ctx.beginPath();
      ctx.moveTo(-rx + 0.2, -1.6);
      ctx.bezierCurveTo(-rx, -ry - 0.9, rx, -ry - 0.9, rx - 0.2, -1.6);
      ctx.lineTo(rx - 1.4, -1.2);
      ctx.lineTo(rx - 2.0, -4.4);
      ctx.quadraticCurveTo(0, -5.6, -rx + 2.0, -4.4);
      ctx.lineTo(-rx + 1.4, -1.2);
      ctx.closePath();
      ctx.fillStyle = PALETTE.hair;
      ctx.fill();

      // 寸头顶部高光
      ctx.strokeStyle = PALETTE.hairHighlight;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.arc(0, -3.5, rx * 0.62, Math.PI * 1.22, Math.PI * 1.78);
      ctx.stroke();
    }

    // 头部外轮廓 1.5px 描边
    ctx.beginPath();
    ctx.moveTo(-rx, -1.5);
    ctx.bezierCurveTo(-rx, -ry - 0.6, rx, -ry - 0.6, rx, -1.5);
    ctx.bezierCurveTo(rx, ry * 0.65, rx * 0.56, ry + 0.4, 0, ry + 0.6);
    ctx.bezierCurveTo(-rx * 0.56, ry + 0.4, -rx, ry * 0.65, -rx, -1.5);
    ctx.closePath();
    ctx.strokeStyle = PALETTE.outline;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 5. 五官、圆角矩形黑框眼镜、小胡须与下巴胡茬（正面 / 侧面）
    if (!isBack) {
      if (isSide) {
        var fxDir = sideSign;

        // 冷静浓眉
        ctx.strokeStyle = PALETTE.hair;
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        ctx.moveTo(fxDir * 2.2, -3.1);
        ctx.lineTo(fxDir * 6.8, -2.7);
        ctx.stroke();

        // 冷静小眼
        ctx.fillStyle = PALETTE.glassesFrame;
        ctx.beginPath();
        ctx.ellipse(fxDir * 5.0, -0.4, 1.15, 1.35, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(fxDir * 5.3, -0.8, 0.38, 0, Math.PI * 2);
        ctx.fill();

        // 侧面圆角矩形黑框眼镜 + 镜腿
        var gx = fxDir > 0 ? 2.5 : -7.9;
        drawRoundedRect(ctx, gx, -2.6, 5.4, 4.4, 1.1);
        ctx.fillStyle = PALETTE.glassesLens;
        ctx.fill();
        ctx.strokeStyle = PALETTE.glassesFrame;
        ctx.lineWidth = 1.45;
        ctx.stroke();

        // 镜腿连向耳部
        ctx.beginPath();
        ctx.moveTo(fxDir > 0 ? gx : gx + 5.4, -0.7);
        ctx.lineTo(-fxDir * (rx - 2.0), -0.3);
        ctx.stroke();

        // 镜片反光闪光
        if (glintProgress > 0) {
          drawLensGlint(ctx, gx + 2.7, -0.4, 5.0, 4.0, glintProgress);
        }

        // 小鼻子线条
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(fxDir * 8.6, 0.8);
        ctx.lineTo(fxDir * 9.5, 2.4);
        ctx.lineTo(fxDir * 8.0, 2.8);
        ctx.stroke();

        // 嘴唇上方细碎小胡须
        ctx.strokeStyle = '#33302E';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(fxDir * 5.6, 4.4);
        ctx.lineTo(fxDir * 8.2, 4.6);
        ctx.stroke();

        // 冷静嘴线
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(fxDir * 5.2, 5.9);
        ctx.lineTo(fxDir * 7.8, 5.8);
        ctx.stroke();

        // 下巴稀疏胡茬
        ctx.fillStyle = '#3F3A37';
        ctx.fillRect(fxDir * 5.6, 7.6, 0.9, 0.9);
        ctx.fillRect(fxDir * 7.1, 8.2, 0.9, 0.9);
        ctx.fillRect(fxDir * 4.2, 8.3, 0.8, 0.8);
      } else {
        // 正面：冷静浓眉
        ctx.strokeStyle = PALETTE.hair;
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        ctx.moveTo(-6.8, -3.2);
        ctx.lineTo(-2.3, -2.9);
        ctx.moveTo(2.3, -2.9);
        ctx.lineTo(6.8, -3.2);
        ctx.stroke();

        // 冷静小眼（沉着平直上睑 + 黑瞳）
        ctx.fillStyle = PALETTE.glassesFrame;
        ctx.beginPath();
        ctx.ellipse(-4.4, -0.4, 1.25, 1.3, 0, 0, Math.PI * 2);
        ctx.ellipse(4.4, -0.4, 1.25, 1.3, 0, 0, Math.PI * 2);
        ctx.fill();

        // 眼内微高光
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(-4.0, -0.8, 0.4, 0, Math.PI * 2);
        ctx.arc(4.8, -0.8, 0.4, 0, Math.PI * 2);
        ctx.fill();

        // 圆角矩形黑框眼镜（左右镜框 + 鼻梁横桥 + 两侧镜桩）
        var lensW = 6.6;
        var lensH = 4.6;
        var lensY = -2.6;

        // 左镜片
        drawRoundedRect(ctx, -7.8, lensY, lensW, lensH, 1.25);
        ctx.fillStyle = PALETTE.glassesLens;
        ctx.fill();
        ctx.strokeStyle = PALETTE.glassesFrame;
        ctx.lineWidth = 1.45;
        ctx.stroke();

        // 右镜片
        drawRoundedRect(ctx, 1.2, lensY, lensW, lensH, 1.25);
        ctx.fillStyle = PALETTE.glassesLens;
        ctx.fill();
        ctx.strokeStyle = PALETTE.glassesFrame;
        ctx.lineWidth = 1.45;
        ctx.stroke();

        // 鼻梁架 + 两侧镜腿桩
        ctx.strokeStyle = PALETTE.glassesFrame;
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.moveTo(-1.2, lensY + 1.8);
        ctx.lineTo(1.2, lensY + 1.8);
        ctx.moveTo(-7.8, lensY + 1.5);
        ctx.lineTo(-9.6, lensY + 1.9);
        ctx.moveTo(7.8, lensY + 1.5);
        ctx.lineTo(9.6, lensY + 1.9);
        ctx.stroke();

        // 镜片静态微反光斜线
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(-6.6, lensY + 1.0);
        ctx.lineTo(-5.2, lensY + 2.4);
        ctx.moveTo(2.4, lensY + 1.0);
        ctx.lineTo(3.8, lensY + 2.4);
        ctx.stroke();

        // 技能触发时的镜片高亮反光
        if (glintProgress > 0) {
          drawLensGlint(ctx, -4.5, lensY + lensH * 0.5, lensW, lensH, glintProgress);
          drawLensGlint(ctx, 4.5, lensY + lensH * 0.5, lensW, lensH, glintProgress);
        }

        // 小巧鼻影
        ctx.strokeStyle = '#B88462';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(-0.5, 2.2);
        ctx.quadraticCurveTo(0, 3.0, 0.9, 2.6);
        ctx.stroke();

        // 嘴唇上方细碎小胡须（左右对称细笔触）
        ctx.strokeStyle = '#33302E';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(-3.2, 4.6);
        ctx.lineTo(-2.2, 4.3);
        ctx.moveTo(-1.5, 4.4);
        ctx.lineTo(-0.5, 4.3);
        ctx.moveTo(0.5, 4.3);
        ctx.lineTo(1.5, 4.4);
        ctx.moveTo(2.2, 4.3);
        ctx.lineTo(3.2, 4.6);
        ctx.stroke();

        // 冷静平直嘴角
        ctx.strokeStyle = PALETTE.outline;
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(-2.6, 5.9);
        ctx.quadraticCurveTo(0, 6.2, 2.6, 5.8);
        ctx.stroke();

        // 下巴稀疏胡茬（精细点阵）
        ctx.fillStyle = '#3F3A37';
        var stubble = [
          [-2.6, 7.8], [-1.3, 8.4], [0.0, 8.6], [1.4, 8.3], [2.5, 7.7],
          [-0.7, 7.6], [0.8, 7.5], [-1.9, 8.9], [1.8, 8.8]
        ];
        for (var i = 0; i < stubble.length; i++) {
          ctx.fillRect(stubble[i][0], stubble[i][1], 0.85, 0.85);
        }
      }
    }

    ctx.restore();
  }

  // 镜片反光动画（纯矢量多边形 + 十字星芒，无发光模糊）
  function drawLensGlint(ctx, cx, cy, w, h, progress) {
    var alpha = clamp(Math.sin(progress * Math.PI), 0, 1);
    var sweep = (1 - progress) * (w * 0.7) - w * 0.35;

    ctx.save();
    ctx.globalAlpha = alpha * 0.95;

    // 斜向高光带
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(cx + sweep - 1.3, cy - h * 0.42);
    ctx.lineTo(cx + sweep + 1.0, cy - h * 0.42);
    ctx.lineTo(cx + sweep - 0.5, cy + h * 0.42);
    ctx.lineTo(cx + sweep - 2.6, cy + h * 0.42);
    ctx.closePath();
    ctx.fill();

    // 镜角十字星芒
    var starX = cx + w * 0.34;
    var starY = cy - h * 0.28;
    var r = 3.2 + 2.6 * alpha;
    ctx.strokeStyle = PALETTE.fxChalk;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(starX - r, starY);
    ctx.lineTo(starX + r, starY);
    ctx.moveTo(starX, starY - r);
    ctx.lineTo(starX, starY + r);
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // 主自定义绘制：customDraw(ctx, player, anim, helpers)
  // 兼容两种签名：(ctx, player, animObj, helpers) 与 (ctx, player, timeNum, isControlledBool)
  // =========================================================================
  function customDraw(ctx, player, anim, helpers) {
    var time = 0;
    var isControlled = false;
    var animState = player.animState || 'idle';
    var facing = typeof player.facing === 'number' ? player.facing : (player.team === 'red' ? Math.PI : 0);
    var zLift = (player.z || 0) * 0.85;
    var fx = ensureFxState(player);

    if (anim && typeof anim === 'object') {
      time = typeof anim.time === 'number' ? anim.time : 0;
      isControlled = !!anim.isControlled;
      if (anim.state) animState = anim.state;
      if (typeof anim.facing === 'number') facing = anim.facing;
      if (typeof anim.zLift === 'number') zLift = anim.zLift;
    } else {
      time = typeof anim === 'number' ? anim : 0;
      isControlled = !!helpers;
      helpers = null;
    }

    // 若外部主循环未每帧调用 starSkill.update，在渲染层同步衰减纯视觉计时器
    if (fx.lastRenderTime > 0 && time > fx.lastRenderTime) {
      var rDt = Math.min(0.1, time - fx.lastRenderTime);
      if (fx.lensGlintTimer > 0) fx.lensGlintTimer = Math.max(0, fx.lensGlintTimer - rDt);
      if (fx.parabolaTimer > 0) fx.parabolaTimer = Math.max(0, fx.parabolaTimer - rDt);
      if (fx.predictTimer > 0 && !player._examKingUpdateDriven) {
        fx.predictTimer = Math.max(0, fx.predictTimer - rDt);
      }
    }
    fx.lastRenderTime = time;

    // 1. 先绘制地面技能辅助线 / 预判扇区
    drawSkillGroundFx(ctx, player, fx, facing, time);

    // 2. 脚下队伍圆环（蓝/红队区分）
    renderTeamRing(ctx, player, isControlled, helpers);

    // 3. 脚下贴地椭圆投影
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 11.5, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 4. 计算朝向与动作参数
    var cosF = Math.cos(facing);
    var sinF = Math.sin(facing);
    var sideSign = cosF >= 0 ? 1 : -1;
    var isBack = sinF < -0.42;
    var isSide = !isBack && Math.abs(cosF) > 0.65;

    var speed = Math.hypot(player.vx || 0, player.vy || 0);
    var isMoving = animState === 'run' || animState === 'sprint' || animState === 'dribble' || speed > 22;
    var isKick = animState === 'kick' || (player._kickTimer && player._kickTimer > 0);
    var isTackle = animState === 'tackle' || (player._tackleTimer && player._tackleTimer > 0);

    var strideFreq = animState === 'sprint' ? 14.5 : 10.8;
    var strideAmp = isMoving ? clamp(speed / 210, 0.45, 1.0) : 0;
    var phase = time * strideFreq + (player.id ? String(player.id).length * 0.7 : 0);
    var legSwing = isMoving ? Math.sin(phase) * 5.2 * strideAmp : 0;
    var armSwing = isMoving ? -Math.sin(phase) * 4.4 * strideAmp : 0;
    var bobY = isMoving ? Math.abs(Math.sin(phase)) * 2.1 * strideAmp : Math.sin(time * 3.0) * 0.55;
    var bodyLean = isTackle ? sideSign * 0.18 : (isKick ? -sideSign * 0.08 : (isMoving ? sideSign * 0.045 * strideAmp : 0));

    // 镜片反光进度（0 表示不闪烁）
    var glintProgress = 0;
    if (fx.lensGlintTimer > 0) {
      glintProgress = clamp(fx.lensGlintTimer / fx.lensGlintDuration, 0, 1);
    } else if (fx.predictTimer > 0) {
      // 预判态期间每隔约 0.75s 出现一次冷静镜片微闪
      var cyc = (time * 1.35) % 1;
      if (cyc < 0.32) glintProgress = cyc / 0.32;
    }

    // 5. 严格按 visualHeight = 46.5, widthScale = 0.98 坐标系绘制全身
    // 脚底 y = 0，头顶 y = -46.5（头中心 -35.6，半径 10.6 => 头顶约 -46.2~-46.5）
    ctx.save();
    ctx.translate(0, -zLift - bobY);
    ctx.scale(0.98, 1.0);
    if (bodyLean !== 0) {
      ctx.rotate(bodyLean);
    }

    var hipY = -11.5;
    var torsoTopY = -24.4;
    var torsoH = 13.6;
    var headCenterY = -35.4;

    var leftFootX, leftFootY, rightFootX, rightFootY;
    var leftHandX, leftHandY, rightHandX, rightHandY;

    if (isSide) {
      leftFootX = -sideSign * 1.4 - legSwing;
      leftFootY = -0.2 - Math.max(0, -legSwing * 0.35);
      rightFootX = sideSign * 1.4 + legSwing;
      rightFootY = -0.2 - Math.max(0, legSwing * 0.35);

      if (isKick) {
        rightFootX = sideSign * 8.2;
        rightFootY = -3.4;
        leftFootX = -sideSign * 2.6;
        leftFootY = 0;
      } else if (isTackle) {
        rightFootX = sideSign * 9.0;
        rightFootY = -1.2;
        leftFootX = -sideSign * 4.2;
        leftFootY = -0.4;
      }

      leftHandX = -sideSign * 2.0 - armSwing;
      leftHandY = -12.2;
      rightHandX = sideSign * 2.0 + armSwing;
      rightHandY = -12.0;

      // 侧面层次：远侧手 -> 远侧腿 -> 躯干 -> 近侧腿 -> 头部 -> 近侧手
      drawSleeveAndHand(ctx, -sideSign * 2.0, torsoTopY + 3.2, leftHandX, leftHandY, true, sideSign);
      drawLegAndShoe(ctx, -sideSign * 1.2, hipY, leftFootX, leftFootY, true, sideSign, false);
      drawUniformTorso(ctx, torsoTopY, torsoH, true, sideSign, false);
      drawLegAndShoe(ctx, sideSign * 1.2, hipY, rightFootX, rightFootY, true, sideSign, false);
      drawHead(ctx, headCenterY, true, sideSign, false, glintProgress);
      drawSleeveAndHand(ctx, sideSign * 1.4, torsoTopY + 3.4, rightHandX, rightHandY, true, sideSign);
    } else {
      leftFootX = -3.7;
      leftFootY = -0.2 - Math.max(0, legSwing * 0.45);
      rightFootX = 3.7;
      rightFootY = -0.2 - Math.max(0, -legSwing * 0.45);

      if (isKick) {
        rightFootX = 5.4;
        rightFootY = -3.6;
      } else if (isTackle) {
        leftFootX = -5.2;
        rightFootX = 5.8;
        rightFootY = -2.0;
      }

      leftHandX = -9.6;
      leftHandY = -12.4 + armSwing * 0.55;
      rightHandX = 9.6;
      rightHandY = -12.4 - armSwing * 0.55;

      // 正面/背面层次：双腿 -> 双袖 -> 躯干 -> 头部（背面先躯干再双袖微叠更自然）
      drawLegAndShoe(ctx, -3.5, hipY, leftFootX, leftFootY, false, sideSign, isBack);
      drawLegAndShoe(ctx, 3.5, hipY, rightFootX, rightFootY, false, sideSign, isBack);
      drawSleeveAndHand(ctx, -7.2, torsoTopY + 3.0, leftHandX, leftHandY, false, sideSign);
      drawSleeveAndHand(ctx, 7.2, torsoTopY + 3.0, rightHandX, rightHandY, false, sideSign);
      drawUniformTorso(ctx, torsoTopY, torsoH, false, sideSign, isBack);
      drawHead(ctx, headCenterY, false, sideSign, isBack, glintProgress);
    }

    ctx.restore();
  }

  // =========================================================================
  // 唯一专属主动技：辅助线抛物线（键 2，冷却 8.5s，严禁跳跃）
  // =========================================================================
  function tryPredictIntercept(world, player, forceImmediate) {
    if (!world || !world.ball) return false;
    var ball = world.ball;
    if (ball.ownerId === player.id) return false;

    var facing = typeof player.facing === 'number' ? player.facing : (player.team === 'red' ? Math.PI : 0);
    var fxDir = Math.cos(facing);
    var fyDir = Math.sin(facing);

    // 1. 正面拦截自由球（基础 30 + 14 = 44）
    if (!ball.ownerId) {
      if ((ball.z || 0) > 26) return false;
      var bx = ball.x - player.x;
      var by = ball.y - player.y;
      var bDist = Math.hypot(bx, by);
      var interceptR = 30 + INTERCEPT_BONUS;
      if (bDist <= interceptR) {
        var dotB = bDist > 0.001 ? (bx * fxDir + by * fyDir) / bDist : 1;
        if (dotB >= 0.35 || bDist <= 20) {
          ball.ownerId = player.id;
          ball.vx = 0;
          ball.vy = 0;
          ball.vz = 0;
          ball.spin = 0;
          player.z = 0;
          pushWorldEvent(world, {
            type: 'steal',
            x: player.x,
            y: player.y,
            z: 0,
            power: 0.75,
            team: player.team,
            playerId: player.id
          });
          return true;
        }
      }
      return false;
    }

    // 2. 正面扩大半径抢断敌方持球人（基础 34 + 12 = 46）
    if (!Array.isArray(world.players)) return false;
    var carrier = null;
    for (var i = 0; i < world.players.length; i++) {
      if (world.players[i].id === ball.ownerId) {
        carrier = world.players[i];
        break;
      }
    }
    if (!carrier || carrier.team === player.team) return false;
    if (carrier.role === 'GK' || (carrier._superArmorTimer || 0) > 0 || (carrier._stealProtectTimer || 0) > 0) {
      return false;
    }

    var cx = carrier.x - player.x;
    var cy = carrier.y - player.y;
    var cDist = Math.hypot(cx, cy);
    var tackleR = 34 + TACKLE_BONUS;

    if (cDist <= tackleR) {
      var dotC = cDist > 0.001 ? (cx * fxDir + cy * fyDir) / cDist : 1;
      var isTackling = forceImmediate || player.animState === 'tackle' || (player._tackleTimer && player._tackleTimer > 0) || cDist <= 38;
      if (isTackling && dotC >= 0.42) {
        ball.ownerId = player.id;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.spin = 0;
        if (typeof carrier._stunTimer === 'number') {
          carrier._stunTimer = Math.max(carrier._stunTimer, 0.45);
        } else {
          carrier._stunTimer = 0.45;
        }
        player.z = 0;
        pushWorldEvent(world, {
          type: 'steal',
          x: player.x,
          y: player.y,
          z: 0,
          power: 0.9,
          team: player.team,
          playerId: player.id
        });
        return true;
      }
    }

    return false;
  }

  function createStarSkill() {
    var skill = {
      id: 'exam_king_parabola',
      name: '辅助线抛物线',
      description: '持球轰出强内旋弧线制导球直弯远角；无球开启1.5s几何预判态，扩大正面拦截与抢断半径。',
      cooldown: 0,
      maxCooldown: SKILL_COOLDOWN,
      cooldownSec: SKILL_COOLDOWN,

      update: function (world, player, dt) {
        var step = typeof dt === 'number' && dt > 0 ? dt : 1 / 60;
        if (this.cooldown > 0) {
          this.cooldown = Math.max(0, this.cooldown - step);
        }

        if (!player) return;
        player.z = 0; // 严禁跳跃

        var fx = ensureFxState(player);
        player._examKingUpdateDriven = true;

        if (fx.lensGlintTimer > 0) {
          fx.lensGlintTimer = Math.max(0, fx.lensGlintTimer - step);
        }
        if (fx.parabolaTimer > 0) {
          fx.parabolaTimer = Math.max(0, fx.parabolaTimer - step);
        }
        if (fx.predictTimer > 0) {
          fx.predictTimer = Math.max(0, fx.predictTimer - step);
          player._examKingPredictTimer = fx.predictTimer;
          player._interceptRadiusBonus = INTERCEPT_BONUS;
          player._tackleRadiusBonus = TACKLE_BONUS;

          // 预判态期间尝试正面拦截/抢断
          if (tryPredictIntercept(world, player, false)) {
            fx.predictTimer = 0;
            player._examKingPredictTimer = 0;
            player._interceptRadiusBonus = 0;
            player._tackleRadiusBonus = 0;
          }
        } else if (player._interceptRadiusBonus || player._tackleRadiusBonus) {
          player._examKingPredictTimer = 0;
          player._interceptRadiusBonus = 0;
          player._tackleRadiusBonus = 0;
        }
      },

      trigger: function (world, player, cmd, dt) {
        if (!world || !player) return false;

        var fx = ensureFxState(player);

        // 双重冷却校验（兼容未每帧调用 update 的情况）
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

        // 严禁跳跃：始终贴地
        player.z = 0;
        if (typeof player.vz === 'number') player.vz = 0;

        this.cooldown = SKILL_COOLDOWN;
        if (typeof world.tick === 'number') {
          fx.lastTriggerTick = world.tick;
        }

        // 触发镜片反光
        fx.lensGlintTimer = fx.lensGlintDuration;

        var ball = world.ball;
        var hasBall = !!(ball && ball.ownerId === player.id);

        if (hasBall) {
          // ---------------------------------------------------------------
          // 持球释放：镜片反光 + 地面绿色几何辅助线 + 高精度强内旋弧线制导球
          // 初速 ~820 u/s，vz: 95，强侧旋自动微弯向对方球门远角，射程约 860
          // ---------------------------------------------------------------
          var pitch = world.pitch || { width: 2600, height: 1600, goalWidth: 260, goalHeight: 95 };
          var attackRight = player.team !== 'red';
          var goalX = attackRight ? pitch.width : 0;
          var centerY = pitch.height * 0.5;
          var goalHalfW = (pitch.goalWidth || 260) * 0.5;

          // 自动选择对方球门远角（处于上半区瞄下远角，处于下半区瞄上远角）
          var aimLowerCorner = player.y < centerY;
          var targetY = aimLowerCorner
            ? centerY + goalHalfW - 26
            : centerY - goalHalfW + 26;

          var dx = goalX - player.x;
          var dy = targetY - player.y;
          var rawDist = Math.hypot(dx, dy) || 1;
          var effDist = Math.min(rawDist, SHOT_RANGE);
          var baseAngle = Math.atan2(dy, dx);

          // 依据 physics.js Magnus 公式：nx = -vy/v, ny = vx/v, latAccel = spin * v * 0.42
          // 正 spin 向 +theta（屏幕顺时针）弯曲，负 spin 向 -theta（逆时针）弯曲
          // 强内旋：让球先略向外侧偏出，再向球门远角内弯切入
          var curveSign;
          if (attackRight) {
            curveSign = aimLowerCorner ? 1 : -1;
          } else {
            curveSign = aimLowerCorner ? -1 : 1;
          }

          var spinMag = 1.85;
          var spin = curveSign * spinMag;
          var latAccel = clamp(Math.abs(spin) * SHOT_SPEED * 0.42, 0, 900);
          var flightT = clamp(effDist / SHOT_SPEED, 0.22, 0.96);
          var lateralDisp = 0.5 * latAccel * flightT * flightT;
          var leadAngle = clamp(Math.atan2(lateralDisp, Math.max(180, effDist)), 0.08, 0.30);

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

          player.facing = baseAngle;
          player.animState = 'kick';
          player._kickTimer = 0.28;

          if (world.stats && world.stats[player.team]) {
            world.stats[player.team].shots = (world.stats[player.team].shots || 0) + 1;
          }

          // 计算用于地面绘制的几何抛物辅助线（限定在射程 ~860 内的可视弧段）
          var fxDist = Math.min(effDist, 320);
          var fxEndX = player.x + Math.cos(baseAngle) * fxDist;
          var fxEndY = player.y + Math.sin(baseAngle) * fxDist;
          var midX = (player.x + fxEndX) * 0.5;
          var midY = (player.y + fxEndY) * 0.5;
          var perpX = -Math.sin(baseAngle);
          var perpY = Math.cos(baseAngle);
          var bow = -curveSign * clamp(fxDist * 0.16, 18, 46);

          fx.parabolaTimer = fx.parabolaDuration;
          fx.parabolaPoints = {
            x0: player.x,
            y0: player.y,
            cx: midX + perpX * bow,
            cy: midY + perpY * bow,
            x2: fxEndX,
            y2: fxEndY
          };

          // 推送通用射门事件 + 专属几何辅助线/镜片反光事件
          pushWorldEvent(world, {
            type: 'shot',
            x: player.x,
            y: player.y,
            z: 0,
            power: 1.0,
            team: player.team,
            playerId: player.id
          });
          pushWorldEvent(world, {
            type: 'star_skill',
            skillId: 'exam_king_parabola',
            mode: 'parabola_shot',
            lensGlint: true,
            guideLineColor: PALETTE.fxGreen,
            x: player.x,
            y: player.y,
            z: 0,
            targetX: fxEndX,
            targetY: fxEndY,
            controlX: fx.parabolaPoints.cx,
            controlY: fx.parabolaPoints.cy,
            power: 1.0,
            team: player.team,
            playerId: player.id
          });
          return true;
        }

        // ---------------------------------------------------------------
        // 无球释放：开启 1.5s 几何预判态，略微增大正面拦截/抢断有效半径
        // ---------------------------------------------------------------
        fx.predictTimer = PREDICT_DURATION;
        player._examKingPredictTimer = PREDICT_DURATION;
        player._interceptRadiusBonus = INTERCEPT_BONUS;
        player._tackleRadiusBonus = TACKLE_BONUS;

        // 释放瞬间同步判定一次正面扩大半径拦截/抢断
        tryPredictIntercept(world, player, true);

        pushWorldEvent(world, {
          type: 'star_skill',
          skillId: 'exam_king_parabola',
          mode: 'geometric_predict',
          lensGlint: true,
          guideLineColor: PALETTE.fxGreen,
          duration: PREDICT_DURATION,
          interceptRadiusBonus: INTERCEPT_BONUS,
          tackleRadiusBonus: TACKLE_BONUS,
          x: player.x,
          y: player.y,
          z: 0,
          power: 0.7,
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
    id: 'exam_king',
    name: '做题王',
    enName: 'Exam King',
    faction: 'B',
    role: 'MF',
    number: 100,

    // 严格身高与碰撞参数
    heightCm: 177,
    visualHeight: 46.5,
    widthScale: 0.98,
    radius: 16,

    // 六维能力（总和 488，对齐 b04_exam_king.md）
    stats: {
      speed: 78,
      shoot: 84,
      pass: 94,
      dribble: 80,
      defense: 76,
      stamina: 76
    },

    visual: {
      heightCm: 177,
      visualHeight: 46.5,
      widthScale: 0.98,
      palette: PALETTE,
      customDraw: customDraw
    },

    // 唯一专属主动技（键 2）
    starSkill: starSkillInstance,

    // 兼容 registry.js 旧字段读取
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
