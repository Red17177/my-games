(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  /**
   * 《足球全明星》全明星角色模块：内马尔 (neymar)
   * - 美术风格：手绘 Q 版赛璐璐 2.2 头身 + 1.5px 统一深色描边，严禁 ctx.shadowBlur
   * - 坐标系：原点 (0, 0) 为脚底地面，头顶 y = -45.6 (visualHeight = 45.6)
   * - 标志造型：巴西亮黄衣绿领 #10、宝蓝短裤、白绿袜、顶漂金卷发+短须+白护腕、顽皮桑巴笑
   * - 键 2 专属技：桑巴魔术闪步（冷却 7.0s，斜向花式闪步摆脱正面滑铲+短暂抗断护球，全程 z = 0 贴地）
   */

  var VISUAL_HEIGHT = 45.6;
  var WIDTH_SCALE = 0.96;
  var OUTLINE = '#1E242B';
  var LW = 1.5;

  var PALETTE = {
    skin: '#E5AE85',
    skinShadow: '#C68B60',
    skinHighlight: '#F3C7A4',
    hairBase: '#241B17',
    hairGold: '#EAB308',
    hairGoldLight: '#FDE047',
    hairGoldShadow: '#CA8A04',
    beard: '#3A2B22',
    jersey: '#FACC15',
    jerseyShadow: '#D99E0B',
    jerseyHighlight: '#FEF08A',
    green: '#16A34A',
    greenBright: '#4ADE80',
    shorts: '#1D4ED8',
    shortsShadow: '#143699',
    white: '#F8FAFC',
    whiteShadow: '#CBD5E1',
    bootPrimary: '#F97316',
    bootAccent: '#FACC15',
    tongue: '#FB7185'
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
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

  function drawFourPointStar(ctx, cx, cy, r, fill) {
    ctx.save();
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.quadraticCurveTo(cx + r * 0.18, cy - r * 0.18, cx + r, cy);
    ctx.quadraticCurveTo(cx + r * 0.18, cy + r * 0.18, cx, cy + r);
    ctx.quadraticCurveTo(cx - r * 0.18, cy + r * 0.18, cx - r, cy);
    ctx.quadraticCurveTo(cx - r * 0.18, cy - r * 0.18, cx, cy - r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawSambaMagicVfx(ctx, player, anim, sideSign) {
    var t = anim.time || 0;
    var activeRatio = player._starSkillDuration > 0
      ? clamp((player._starSkillActiveTimer || 0) / player._starSkillDuration, 0, 1)
      : 0.6;
    var dash = player._sambaDashVec || { x: sideSign, y: 0 };
    var gx = -(dash.x || sideSign) * 14 * activeRatio;
    var gy = -(dash.y || 0) * 6 * activeRatio;

    ctx.save();

    // 1. 桑巴金绿魔术残影轮廓（无 shadowBlur）
    ctx.fillStyle = 'rgba(250, 204, 21, ' + (0.28 * activeRatio).toFixed(3) + ')';
    ctx.strokeStyle = 'rgba(22, 163, 74, ' + (0.55 * activeRatio).toFixed(3) + ')';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(gx, gy - 21, 9.5, 16.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 2. 螺旋桑巴黄绿丝带（护球抗断结界视觉）
    ctx.strokeStyle = 'rgba(74, 222, 128, ' + (0.78 * activeRatio).toFixed(3) + ')';
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    var phase = t * 14;
    ctx.ellipse(0, -14, 15.5, 6.2, Math.sin(phase) * 0.18, phase, phase + Math.PI * 1.35);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(253, 224, 71, ' + (0.82 * activeRatio).toFixed(3) + ')';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -25, 13.5, 5.2, -Math.sin(phase) * 0.18, phase + 2.2, phase + 2.2 + Math.PI * 1.25);
    ctx.stroke();

    // 3. 魔术闪光星芒
    var star1X = Math.cos(t * 10) * 16;
    var star1Y = -18 + Math.sin(t * 10) * 8;
    var star2X = Math.cos(t * 10 + 2.8) * 14;
    var star2Y = -30 + Math.sin(t * 10 + 2.8) * 6;
    drawFourPointStar(ctx, star1X, star1Y, 4.2 * activeRatio + 1.2, 'rgba(254, 240, 138, 0.92)');
    drawFourPointStar(ctx, star2X, star2Y, 3.4 * activeRatio + 1.0, 'rgba(74, 222, 128, 0.90)');

    ctx.restore();
  }

  function drawLeg(ctx, hipX, hipY, angle, sideSign, isBackLeg) {
    ctx.save();
    ctx.translate(hipX, hipY);
    ctx.rotate(angle);

    // 纤细灵活大腿肤色
    ctx.fillStyle = isBackLeg ? PALETTE.skinShadow : PALETTE.skin;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = LW;
    ctx.lineJoin = 'round';
    roundedRectPath(ctx, -2.85, 0, 5.7, 5.2, 2.2);
    ctx.fill();
    ctx.stroke();

    // 巴西白绿球袜
    ctx.fillStyle = isBackLeg ? PALETTE.whiteShadow : PALETTE.white;
    roundedRectPath(ctx, -2.75, 4.2, 5.5, 6.4, 2.0);
    ctx.fill();
    ctx.stroke();

    // 球袜顶部鲜绿+金黄双色条纹
    ctx.fillStyle = PALETTE.green;
    ctx.fillRect(-2.1, 4.9, 4.2, 1.5);
    ctx.fillStyle = PALETTE.jersey;
    ctx.fillRect(-2.1, 6.4, 4.2, 0.8);

    // 亮橙金灵动球鞋
    ctx.fillStyle = PALETTE.bootPrimary;
    ctx.beginPath();
    ctx.ellipse(sideSign * 1.3, 10.8, 4.3, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 球鞋金色鞋面弧纹
    ctx.strokeStyle = PALETTE.bootAccent;
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sideSign * -1.3, 10.7);
    ctx.lineTo(sideSign * 2.9, 10.1);
    ctx.stroke();

    ctx.restore();
  }

  function drawArm(ctx, shoulderX, shoulderY, angle, isBackArm, hasWristband) {
    ctx.save();
    ctx.translate(shoulderX, shoulderY);
    ctx.rotate(angle);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 巴西亮黄短袖
    ctx.fillStyle = isBackArm ? PALETTE.jerseyShadow : PALETTE.jersey;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = LW;
    roundedRectPath(ctx, -2.6, -0.5, 5.2, 5.4, 2.2);
    ctx.fill();
    ctx.stroke();

    // 绿色袖口边
    ctx.fillStyle = PALETTE.green;
    ctx.fillRect(-1.95, 3.6, 3.9, 1.15);

    // 纤瘦前臂与手
    ctx.fillStyle = isBackArm ? PALETTE.skinShadow : PALETTE.skin;
    roundedRectPath(ctx, -2.1, 4.5, 4.2, 6.4, 2.0);
    ctx.fill();
    ctx.stroke();

    // 招牌白色护腕（清晰可辨，带描边）
    if (hasWristband) {
      ctx.fillStyle = isBackArm ? PALETTE.whiteShadow : PALETTE.white;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.25;
      roundedRectPath(ctx, -2.35, 7.1, 4.7, 2.3, 0.9);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawCurlyBlondeHair(ctx, isBack) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1. 两侧深棕铲青底发
    ctx.fillStyle = PALETTE.hairBase;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = LW;
    if (isBack) {
      ctx.beginPath();
      ctx.arc(0, -0.6, 10.2, Math.PI * 0.92, Math.PI * 2.08, false);
      ctx.quadraticCurveTo(8.2, 4.2, 0, 4.6);
      ctx.quadraticCurveTo(-8.2, 4.2, -9.8, 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-10.1, -1.6);
      ctx.quadraticCurveTo(-9.7, -5.8, -6.4, -7.2);
      ctx.lineTo(6.4, -7.2);
      ctx.quadraticCurveTo(9.7, -5.8, 10.1, -1.6);
      ctx.quadraticCurveTo(8.5, -3.5, 6.9, -4.4);
      ctx.lineTo(-6.9, -4.4);
      ctx.quadraticCurveTo(-8.5, -3.5, -10.1, -1.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 2. 顶部漂金蓬松卷发团（最高点位于 headY - 12.2 ≈ -45.6）
    var puffs = [
      { x: -6.4, y: -7.1, r: 3.1, c: PALETTE.hairGoldShadow },
      { x: 6.4, y: -7.1, r: 3.1, c: PALETTE.hairGoldShadow },
      { x: -4.2, y: -8.9, r: 3.5, c: PALETTE.hairGold },
      { x: 4.3, y: -8.8, r: 3.4, c: PALETTE.hairGold },
      { x: 0.0, y: -9.5, r: 3.8, c: PALETTE.hairGold },
      { x: -1.8, y: -7.6, r: 3.2, c: PALETTE.hairGoldLight },
      { x: 2.3, y: -7.8, r: 3.0, c: PALETTE.hairGoldLight }
    ];

    // 先画统一外轮廓阴影底层，再叠高光金卷，保持 Q 版手绘层次
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = LW;
    for (var i = 0; i < puffs.length; i++) {
      var p = puffs[i];
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 卷发丝螺旋高光笔触
    ctx.strokeStyle = '#FEF9C3';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.arc(-1.8, -9.2, 1.7, Math.PI * 1.1, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(2.8, -8.5, 1.5, Math.PI * 1.15, Math.PI * 1.9);
    ctx.stroke();

    ctx.restore();
  }

  function drawHead(ctx, headX, headY, anim, sideSign, isSkillActive) {
    var isBack = anim.isBack;
    var state = anim.state || 'idle';
    var isStunned = state === 'stun';
    var isCelebrate = state === 'celebrate';
    var lookX = clamp((anim.dirX || 0) * 2.2, -2.2, 2.2);

    ctx.save();
    ctx.translate(headX, headY);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1. 双耳（附带低调闪亮耳钉点缀）
    ctx.fillStyle = PALETTE.skinShadow;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = LW;
    ctx.beginPath();
    ctx.ellipse(-9.8, 0.8, 2.1, 2.8, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.ellipse(9.8, 0.8, 2.1, 2.8, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 2. 略精致的 Q 版椭圆形脸庞（rx=10.1, ry=9.6）
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.ellipse(0, 0, 10.1, 9.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 赛璐璐立体明暗
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, 9.9, 9.4, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = PALETTE.skinShadow;
    ctx.beginPath();
    ctx.ellipse(-sideSign * 3.6, 3.2, 10.2, 8.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.ellipse(sideSign * 1.3, -1.1, 9.3, 8.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.skinHighlight;
    ctx.beginPath();
    ctx.ellipse(sideSign * 2.2, -3.5, 3.4, 1.8, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // 正面下颌短须轮廓（整洁修剪的深棕络腮胡茬）
    if (!isBack) {
      var bx = lookX * 0.55;
      ctx.fillStyle = 'rgba(58, 43, 34, 0.72)';
      ctx.beginPath();
      ctx.moveTo(bx - 7.8, 3.2);
      ctx.quadraticCurveTo(bx - 6.6, 8.8, bx, 9.5);
      ctx.quadraticCurveTo(bx + 6.6, 8.8, bx + 7.8, 3.2);
      ctx.quadraticCurveTo(bx + 5.8, 6.2, bx, 6.5);
      ctx.quadraticCurveTo(bx - 5.8, 6.2, bx - 7.8, 3.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 脸部统一 1.5px 描边
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = LW;
    ctx.beginPath();
    ctx.ellipse(0, 0, 10.1, 9.6, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 3. 顶漂金卷发 + 深棕两侧短发
    drawCurlyBlondeHair(ctx, isBack);

    // 4. 正面/侧面五官（顽皮自信桑巴神态 + 整洁短须）
    if (!isBack) {
      var fx = lookX * 0.65;

      // 挑眉（一边略扬，带点桑巴精灵的灵动狡黠）
      ctx.strokeStyle = PALETTE.hairBase;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(fx - 5.6, -2.5);
      ctx.quadraticCurveTo(fx - 3.6, -3.6, fx - 1.7, -2.6);
      ctx.moveTo(fx + 1.7, -2.8);
      ctx.quadraticCurveTo(fx + 3.8, -4.1, fx + 5.7, -2.9);
      ctx.stroke();

      if (isStunned) {
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(fx - 4.9, -1.0);
        ctx.lineTo(fx - 2.4, 0.1);
        ctx.lineTo(fx - 4.9, 1.2);
        ctx.moveTo(fx + 4.9, -1.0);
        ctx.lineTo(fx + 2.4, 0.1);
        ctx.lineTo(fx + 4.9, 1.2);
        ctx.stroke();
      } else {
        // 灵动亮眼
        var eyes = [fx - 3.7, fx + 3.7];
        for (var e = 0; e < 2; e++) {
          var ex = eyes[e];
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.ellipse(ex, -0.2, 2.15, 2.2, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#231812';
          ctx.beginPath();
          ctx.arc(ex + lookX * 0.22, -0.1, 1.38, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(ex - 0.52, -0.85, 0.58, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 上唇小短须线
      ctx.strokeStyle = PALETTE.beard;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(fx - 2.6, 2.5);
      ctx.quadraticCurveTo(fx, 1.9, fx + 2.6, 2.5);
      ctx.stroke();

      // 嘴部表情：庆祝时俏皮吐舌笑，平时自信上扬桑巴笑
      if (isCelebrate) {
        ctx.fillStyle = '#882433';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(fx, 3.6, 3.4, 0.05, Math.PI - 0.05);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 俏皮小粉舌
        ctx.fillStyle = PALETTE.tongue;
        ctx.beginPath();
        ctx.ellipse(fx + 1.3, 5.8, 1.8, 1.5, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(fx - 3.6, 3.8);
        ctx.quadraticCurveTo(fx + 0.4, isSkillActive ? 5.9 : 5.4, fx + 4.1, 3.1);
        ctx.stroke();

        // 露一点自信亮白齿尖
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(fx + 0.5, 4.1, 1.9, 0.8, -0.08, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function customDraw(ctx, player, anim, helpers) {
    if (!ctx || !player) return;
    var safeAnim = anim || {};
    var time = safeAnim.time || 0;
    var stride = safeAnim.stride || 0;
    var speedRatio = safeAnim.speedRatio || 0;
    var state = safeAnim.state || 'idle';
    var isBack = Boolean(safeAnim.isBack);
    var sideSign = (safeAnim.dirX || 0) >= 0 ? 1 : -1;
    var isSkillActive = Boolean(player._starSkillActive);
    var isCelebrate = state === 'celebrate';
    var isTackle = state === 'tackle';
    var isKick = state === 'kick';

    // 1. 地面阴影与蓝/红阵营光环（严格复用 helpers）
    if (helpers && typeof helpers.drawShadow === 'function') {
      helpers.drawShadow(ctx, 14.0 * WIDTH_SCALE, 6.6);
    }
    if (helpers && typeof helpers.drawTeamRing === 'function') {
      helpers.drawTeamRing(ctx, player, safeAnim);
    }

    // 2. 桑巴魔术闪步激活特效（无 shadowBlur）
    if (isSkillActive) {
      drawSambaMagicVfx(ctx, player, safeAnim, sideSign);
    }

    // 3. 灵动桑巴姿态动画（全程 z = 0 贴地）
    var bob = (state === 'run' || state === 'sprint')
      ? Math.abs(stride) * -1.75
      : (isCelebrate ? Math.sin(time * 10) * -1.4 : Math.sin(time * 3.8) * -0.55);
    var sambaSway = isSkillActive ? Math.sin(time * 28) * 0.14 : 0;
    var lean = isTackle
      ? sideSign * 0.32
      : sideSign * clamp(speedRatio * 0.075, 0, 0.11) + sambaSway;

    var leftLegAngle = stride * 0.52;
    var rightLegAngle = -stride * 0.52;
    var leftArmAngle = -stride * 0.62 + 0.22;
    var rightArmAngle = stride * 0.62 - 0.22;

    if (isKick) {
      rightLegAngle = -sideSign * 0.70;
      leftLegAngle = sideSign * 0.24;
      leftArmAngle = sideSign * 0.56;
      rightArmAngle = -sideSign * 0.40;
    } else if (isTackle) {
      rightLegAngle = -sideSign * 0.85;
      leftLegAngle = sideSign * 0.40;
      leftArmAngle = -sideSign * 0.52;
      rightArmAngle = sideSign * 0.58;
    } else if (isCelebrate) {
      // 桑巴摇摆双臂舒展（地面庆祝）
      leftArmAngle = 0.85 + Math.sin(time * 12) * 0.18;
      rightArmAngle = -0.85 + Math.sin(time * 12) * 0.18;
      leftLegAngle = -0.14;
      rightLegAngle = 0.14;
    } else if (isSkillActive) {
      // 闪步张臂平衡护球
      leftArmAngle = 0.62;
      rightArmAngle = -0.62;
    }

    ctx.save();
    ctx.translate(0, bob);
    ctx.rotate(lean);

    // 4. 后侧手臂（带标志白护腕）
    drawArm(ctx, -sideSign * 7.8, -21.5, sideSign > 0 ? leftArmAngle : rightArmAngle, true, false);

    // 5. 双腿（白绿袜 + 亮橙金球鞋）
    drawLeg(ctx, -3.4, -11.7, leftLegAngle, sideSign, sideSign > 0);
    drawLeg(ctx, 3.4, -11.7, rightLegAngle, sideSign, sideSign < 0);

    // 6. 巴西宝蓝短裤
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.fillStyle = PALETTE.shorts;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = LW;
    roundedRectPath(ctx, -7.8, -15.1, 15.6, 5.2, 2.1);
    ctx.fill();

    // 短裤下摆阴影与白色侧边条纹
    ctx.fillStyle = PALETTE.shortsShadow;
    ctx.fillRect(-7.0, -11.6, 14.0, 1.3);
    ctx.fillStyle = PALETTE.white;
    ctx.fillRect(-7.2, -14.3, 1.4, 3.8);
    ctx.fillRect(5.8, -14.3, 1.4, 3.8);
    roundedRectPath(ctx, -7.8, -15.1, 15.6, 5.2, 2.1);
    ctx.stroke();
    ctx.restore();

    // 7. 巴西亮黄球衣（绿领 + 绿色 #10）
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.fillStyle = PALETTE.jersey;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = LW;
    roundedRectPath(ctx, -8.1, -24.1, 16.2, 10.2, 3.5);
    ctx.fill();

    // 赛璐璐球衣明暗块
    ctx.save();
    roundedRectPath(ctx, -7.9, -23.9, 15.8, 9.8, 3.3);
    ctx.clip();
    ctx.fillStyle = PALETTE.jerseyShadow;
    ctx.fillRect(-sideSign > 0 ? 2.4 : -8.1, -24.1, 5.7, 10.2);
    ctx.fillStyle = PALETTE.jerseyHighlight;
    ctx.fillRect(sideSign > 0 ? 1.1 : -5.8, -23.5, 4.7, 3.8);
    ctx.restore();

    roundedRectPath(ctx, -8.1, -24.1, 16.2, 10.2, 3.5);
    ctx.stroke();

    // 巴西标志鲜绿 V 领
    ctx.strokeStyle = PALETTE.green;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-3.6, -24.0);
    ctx.lineTo(0, -21.5);
    ctx.lineTo(3.6, -24.0);
    ctx.stroke();

    if (!isBack) {
      // 正面：巴西队徽点 + 绿色 #10
      ctx.fillStyle = PALETTE.green;
      ctx.beginPath();
      ctx.arc(4.0, -20.8, 1.3, 0, Math.PI * 2);
      ctx.fill();

      if (helpers && typeof helpers.drawJerseyNumber === 'function') {
        helpers.drawJerseyNumber(ctx, -0.4, -18.2, 10, PALETTE.green, 7.5);
      }
    } else {
      // 背面：醒目绿色 #10
      if (helpers && typeof helpers.drawJerseyNumber === 'function') {
        helpers.drawJerseyNumber(ctx, 0, -18.6, 10, PALETTE.green, 9.4);
      }
    }
    ctx.restore();

    // 8. 前侧手臂（醒目标志白色护腕）
    drawArm(ctx, sideSign * 7.8, -21.5, sideSign > 0 ? rightArmAngle : leftArmAngle, false, true);

    // 9. 头部（顶漂金卷发最高点 y ≈ -45.6）
    drawHead(ctx, sideSign * 0.4, -33.4, safeAnim, sideSign, isSkillActive);

    ctx.restore();
  }

  function pickEvasiveSide(world, player, dirX, dirY) {
    var perpX = -dirY;
    var perpY = dirX;
    var players = world && Array.isArray(world.players) ? world.players : [];
    var bestThreatDist = 135;
    var threatSideSum = 0;

    for (var i = 0; i < players.length; i++) {
      var opp = players[i];
      if (!opp || opp.id === player.id || opp.team === player.team) continue;
      var dx = opp.x - player.x;
      var dy = opp.y - player.y;
      var dist = Math.hypot(dx, dy);
      if (dist > bestThreatDist || dist < 1) continue;

      var forwardProj = dx * dirX + dy * dirY;
      // 重点侦测正面扑抢或滑铲防守者
      if (forwardProj > -15) {
        var lateralProj = dx * perpX + dy * perpY;
        var weight = (opp._tackleTimer > 0 ? 2.5 : 1.0) * (1 - dist / bestThreatDist);
        threatSideSum += (lateralProj >= 0 ? 1 : -1) * weight;
      }
    }

    if (Math.abs(threatSideSum) > 0.05) {
      // 向防守威胁的反方向斜向闪步
      return threatSideSum > 0 ? -1 : 1;
    }

    // 无明显偏侧威胁时左右交替桑巴变向
    var nextSide = -(player._sambaLastSide || 1);
    player._sambaLastSide = nextSide;
    return nextSide;
  }

  /**
   * 内马尔键 2 专属技：桑巴魔术闪步
   * - 冷却：7.0s；护球灵动窗口：0.65s；严格贴地 z = 0
   * - 瞬间花式斜向闪步摆脱正面滑铲，并附带短暂抗断护球
   */
  var neymarSkill = {
    id: 'neymar_samba_magic_sidestep',
    name: '桑巴魔术闪步',
    description: '瞬间花式斜向闪步摆脱正面滑铲，并附带短暂抗断护球。',
    cooldown: 7.0,
    maxCooldown: 7.0,
    duration: 0.65,

    trigger: function (world, player, api) {
      if (!world || !player) return false;
      player.z = 0;

      var facing = typeof player.facing === 'number' && isFinite(player.facing) ? player.facing : 0;
      var dirX = Math.cos(facing);
      var dirY = Math.sin(facing);
      var perpX = -dirY;
      var perpY = dirX;

      var side = pickEvasiveSide(world, player, dirX, dirY);
      player._sambaLastSide = side;

      // 斜向闪步方向：约 40°~52° 前斜向切出，瞬间错开正面滑铲路线
      var stepX = dirX * 28 + perpX * side * 38;
      var stepY = dirY * 28 + perpY * side * 38;
      var stepLen = Math.hypot(stepX, stepY) || 1;
      var moveDirX = stepX / stepLen;
      var moveDirY = stepY / stepLen;

      // 球场边界安全约束
      var pitch = world.pitch || null;
      var nextX = player.x + stepX;
      var nextY = player.y + stepY;
      if (pitch && typeof pitch.width === 'number' && typeof pitch.height === 'number') {
        var margin = (player.radius || 16) + 4;
        nextX = clamp(nextX, margin, pitch.width - margin);
        nextY = clamp(nextY, margin, pitch.height - margin);
      }

      player.x = nextX;
      player.y = nextY;
      player.z = 0;

      // 闪步落地衔接灵动推进速度与短暂抗断护球
      player.vx = moveDirX * 370;
      player.vy = moveDirY * 370;
      player.facing = Math.atan2(dirY * 0.72 + moveDirY * 0.28, dirX * 0.72 + moveDirX * 0.28);
      player._skillSpeedMult = 1.24;
      player._burstTimer = Math.max(player._burstTimer || 0, 0.45);
      player._stealProtectTimer = Math.max(player._stealProtectTimer || 0, 0.72);
      player._sambaDashVec = { x: moveDirX, y: moveDirY };
      player.animState = 'sprint';

      // 若持球，将皮球贴合拉回脚下并同步清除干扰，顺滑过人
      var ball = world.ball || null;
      if (ball && ball.ownerId === player.id) {
        var newCos = Math.cos(player.facing);
        var newSin = Math.sin(player.facing);
        ball.x = player.x + newCos * 20;
        ball.y = player.y + newSin * 20;
        ball.z = 0;
        ball.vx = player.vx * 0.85;
        ball.vy = player.vy * 0.85;
        ball.vz = 0;
        ball.lastTouchPlayerId = player.id;
        ball.lastTouchTeam = player.team;
      }

      if (api && typeof api.pushEvent === 'function') {
        api.pushEvent({
          type: 'burst',
          x: player.x,
          y: player.y,
          z: 0,
          power: 0.95,
          team: player.team,
          playerId: player.id
        });
      }

      return true;
    },

    onTick: function (world, player) {
      if (!player) return;
      player.z = 0;
      player._skillSpeedMult = 1.22;
    },

    onEnd: function (world, player) {
      if (!player) return;
      player.z = 0;
      player._skillSpeedMult = 1;
      player._sambaDashVec = null;
    }
  };

  var spec = {
    id: 'neymar',
    name: '内马尔',
    role: 'FW',
    number: 10,
    heightCm: 175,
    visualHeight: VISUAL_HEIGHT,
    widthScale: WIDTH_SCALE,
    radius: 16,
    camp: 'real',
    tagline: '桑巴精灵10号 · 魔术闪步戏耍防线',
    stats: {
      speed: 87,
      shoot: 83,
      pass: 87,
      dribble: 96,
      defense: 66,
      stamina: 70
    },
    visual: {
      heightCm: 175,
      skinColor: PALETTE.skin,
      hairStyle: 'curly_blonde_top',
      hairColor: PALETTE.hairGold,
      jerseyPrimary: PALETTE.jersey,
      jerseySecondary: PALETTE.green,
      shortsColor: PALETTE.shorts,
      socksColor: PALETTE.white,
      bootsColor: PALETTE.bootPrimary,
      celebrationPose: 'samba_tongue_out',
      customDraw: customDraw
    },
    starSkill: neymarSkill,
    skills: {
      skill1: null,
      skill2: neymarSkill,
      ult: null
    }
  };

  if (FAS.Roster && typeof FAS.Roster.registerStar === 'function') {
    FAS.Roster.registerStar(spec);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
