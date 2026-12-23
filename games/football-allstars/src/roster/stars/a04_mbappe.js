(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  /**
   * 《足球全明星》全明星角色模块：姆巴佩 (mbappe)
   * - 美术风格：手绘 Q 版赛璐璐 2.2 头身 + 1.5px 统一深色描边，严禁 ctx.shadowBlur
   * - 坐标系：原点 (0, 0) 为脚底地面，头顶 y = -46.8 (visualHeight = 46.8)
   * - 标志造型：法国深蓝衣 #10、三色领袖点缀、白短裤、红袜、极短黑寸头、爽朗大笑、抱胸庆祝
   * - 键 2 专属技：超音速爆趟（冷却 8.0s，持续 0.85s，全程 z = 0 贴地）
   */

  var VISUAL_HEIGHT = 46.8;
  var WIDTH_SCALE = 1.00;
  var OUTLINE = '#1B202C';
  var LW = 1.5;

  var PALETTE = {
    skin: '#8D5534',
    skinShadow: '#6B3D22',
    skinHighlight: '#A86B46',
    hair: '#151418',
    hairHighlight: '#2E2B36',
    jersey: '#162C6B',
    jerseyShadow: '#0E1D4A',
    jerseyHighlight: '#234196',
    tricolorBlue: '#2563EB',
    tricolorWhite: '#F8FAFC',
    tricolorRed: '#DC2626',
    crestGold: '#FACC15',
    numberColor: '#F8FAFC',
    shorts: '#F8FAFC',
    shortsShadow: '#CBD5E1',
    socks: '#DC2626',
    socksShadow: '#991B1B',
    bootPrimary: '#E11D48',
    bootAccent: '#F8FAFC',
    mouthInner: '#9F2D3A',
    teeth: '#FFFFFF'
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

  function drawSupersonicAura(ctx, player, anim, sideSign) {
    var t = anim.time || 0;
    var activeRatio = player._starSkillDuration > 0
      ? clamp((player._starSkillActiveTimer || 0) / player._starSkillDuration, 0, 1)
      : 0.6;
    var pulse = 0.85 + Math.sin(t * 24) * 0.15;

    ctx.save();

    // 1. 地面音爆拖尾气浪（无 shadowBlur，纯矢量渐变与几何线条）
    var backDir = -sideSign;
    for (var i = 0; i < 3; i++) {
      var offset = 10 + i * 7.5 + ((t * 48 + i * 9) % 10);
      var yOff = -8 - i * 11;
      var alpha = (0.58 - i * 0.14) * activeRatio * pulse;
      ctx.strokeStyle = i === 1
        ? 'rgba(250, 204, 21, ' + alpha.toFixed(3) + ')'
        : 'rgba(56, 189, 248, ' + alpha.toFixed(3) + ')';
      ctx.lineWidth = i === 0 ? 2.4 : 1.7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(backDir * (offset - 4), yOff);
      ctx.lineTo(backDir * (offset + 11), yOff - 1.5);
      ctx.stroke();
    }

    // 2. 前方破风马赫锥弧线
    ctx.strokeStyle = 'rgba(224, 242, 254, ' + (0.72 * activeRatio).toFixed(3) + ')';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(sideSign * 14, -34);
    ctx.quadraticCurveTo(sideSign * 21, -21, sideSign * 14, -7);
    ctx.stroke();

    // 3. 脚底加速箭头纹
    ctx.strokeStyle = 'rgba(250, 204, 21, ' + (0.78 * activeRatio).toFixed(3) + ')';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(backDir * 15, -3);
    ctx.lineTo(backDir * 9, -6.5);
    ctx.lineTo(backDir * 15, -10);
    ctx.stroke();

    ctx.restore();
  }

  function drawLeg(ctx, hipX, hipY, angle, sideSign, isBackLeg) {
    ctx.save();
    ctx.translate(hipX, hipY);
    ctx.rotate(angle);

    // 大腿肤色段
    ctx.fillStyle = isBackLeg ? PALETTE.skinShadow : PALETTE.skin;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = LW;
    ctx.lineJoin = 'round';
    roundedRectPath(ctx, -3.1, 0, 6.2, 5.4, 2.4);
    ctx.fill();
    ctx.stroke();

    // 法国红球袜
    ctx.fillStyle = isBackLeg ? PALETTE.socksShadow : PALETTE.socks;
    roundedRectPath(ctx, -3.0, 4.3, 6.0, 6.6, 2.2);
    ctx.fill();
    ctx.stroke();

    // 球袜顶部白色双横纹
    ctx.fillStyle = PALETTE.tricolorWhite;
    ctx.fillRect(-2.3, 5.1, 4.6, 1.3);

    // 红白疾速球鞋
    ctx.fillStyle = PALETTE.bootPrimary;
    ctx.beginPath();
    ctx.ellipse(sideSign * 1.4, 11.1, 4.5, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 球鞋侧翼白色闪电条
    ctx.strokeStyle = PALETTE.bootAccent;
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sideSign * -1.4, 10.9);
    ctx.lineTo(sideSign * 3.1, 10.4);
    ctx.stroke();

    ctx.restore();
  }

  function drawArm(ctx, shoulderX, shoulderY, angle, isBackArm) {
    ctx.save();
    ctx.translate(shoulderX, shoulderY);
    ctx.rotate(angle);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 深蓝短袖
    ctx.fillStyle = isBackArm ? PALETTE.jerseyShadow : PALETTE.jersey;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = LW;
    roundedRectPath(ctx, -2.8, -0.5, 5.6, 5.6, 2.3);
    ctx.fill();
    ctx.stroke();

    // 袖口法国三色细边
    ctx.fillStyle = PALETTE.tricolorRed;
    ctx.fillRect(-2.1, 3.8, 4.2, 1.0);

    // 前臂与小手
    ctx.fillStyle = isBackArm ? PALETTE.skinShadow : PALETTE.skin;
    roundedRectPath(ctx, -2.3, 4.6, 4.6, 6.6, 2.2);
    ctx.fill();
    ctx.stroke();

    // 拳头高光
    if (!isBackArm) {
      ctx.fillStyle = PALETTE.skinHighlight;
      ctx.beginPath();
      ctx.arc(-0.4, 9.6, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawCrossedArmsCelebrate(ctx) {
    // 姆巴佩招牌“抱胸”庆祝动作（全程 z = 0 贴地）
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = LW;

    // 左肩短袖
    ctx.fillStyle = PALETTE.jersey;
    roundedRectPath(ctx, -10.8, -23.6, 5.0, 5.6, 2.2);
    ctx.fill();
    ctx.stroke();

    // 右肩短袖
    roundedRectPath(ctx, 5.8, -23.6, 5.0, 5.6, 2.2);
    ctx.fill();
    ctx.stroke();

    // 交叠前臂（下层左臂向右，上层右臂向左）
    ctx.fillStyle = PALETTE.skinShadow;
    roundedRectPath(ctx, -8.8, -19.8, 15.2, 4.2, 2.0);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.skin;
    roundedRectPath(ctx, -6.4, -20.5, 15.2, 4.3, 2.0);
    ctx.fill();
    ctx.stroke();

    // 抱胸搭手拇指细节
    ctx.fillStyle = PALETTE.skinHighlight;
    ctx.beginPath();
    ctx.arc(6.6, -18.5, 1.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(-6.6, -18.2, 1.7, 0, Math.PI * 2);
    ctx.fill();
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

    // 1. 双耳（Q版圆润小耳）
    ctx.fillStyle = PALETTE.skinShadow;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = LW;
    ctx.beginPath();
    ctx.ellipse(-10.5, 1.0, 2.3, 3.0, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.ellipse(10.5, 1.0, 2.3, 3.0, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 2. 头部基础轮廓（2.2 头身比，rx=10.8, ry=10.3，头顶位于 headY - 10.3 ≈ -46.8）
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.ellipse(0, 0, 10.8, 10.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // 下颌与右侧赛璐璐立体阴影
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, 10.6, 10.1, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = PALETTE.skinShadow;
    ctx.beginPath();
    ctx.ellipse(-sideSign * 3.8, 3.4, 10.8, 9.2, 0, 0, Math.PI * 2);
    ctx.fill();
    // 回到主肤色中心，保留干净的半月形暗部
    ctx.fillStyle = PALETTE.skin;
    ctx.beginPath();
    ctx.ellipse(sideSign * 1.4, -1.2, 9.8, 9.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // 额头清爽高光
    ctx.fillStyle = PALETTE.skinHighlight;
    ctx.beginPath();
    ctx.ellipse(sideSign * 2.4, -4.6, 3.8, 2.0, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3. 极短黑寸头（干净利落的发际线与鬓角渐变）
    ctx.fillStyle = PALETTE.hair;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = LW;
    ctx.beginPath();
    if (isBack) {
      // 背面：覆盖后脑勺大面积极短黑寸头
      ctx.arc(0, -0.8, 10.7, Math.PI * 0.92, Math.PI * 2.08, false);
      ctx.quadraticCurveTo(9.0, 4.6, 0, 5.2);
      ctx.quadraticCurveTo(-9.0, 4.6, -10.4, 1.8);
      ctx.closePath();
    } else {
      // 正面/侧面：圆润贴头皮极短寸头 + 利落发际线
      ctx.arc(0, -0.6, 10.75, Math.PI * 1.07, Math.PI * 1.93, false);
      ctx.quadraticCurveTo(8.2, -4.4, 5.4, -5.2);
      ctx.quadraticCurveTo(0, -6.2, -5.4, -5.2);
      ctx.quadraticCurveTo(-8.2, -4.4, -10.5, -2.9);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();

    // 寸头顶部低调高光弧
    ctx.strokeStyle = PALETTE.hairHighlight;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -1.0, 8.6, Math.PI * 1.24, Math.PI * 1.66);
    ctx.stroke();

    // 头部统一 1.5px 描边闭合
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = LW;
    ctx.beginPath();
    ctx.ellipse(0, 0, 10.8, 10.3, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 4. 正面/侧面五官（爽朗大笑）
    if (!isBack) {
      var fx = lookX * 0.65;

      // 眉毛（上扬爽朗弧度；加速/爆趟时更锐利）
      ctx.strokeStyle = PALETTE.hair;
      ctx.lineWidth = 1.6;
      if (isSkillActive) {
        ctx.beginPath();
        ctx.moveTo(fx - 6.1, -3.2);
        ctx.lineTo(fx - 1.8, -2.2);
        ctx.moveTo(fx + 1.8, -2.2);
        ctx.lineTo(fx + 6.1, -3.2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(fx - 5.9, -2.9);
        ctx.quadraticCurveTo(fx - 3.9, -4.2, fx - 1.9, -3.1);
        ctx.moveTo(fx + 1.9, -3.1);
        ctx.quadraticCurveTo(fx + 3.9, -4.2, fx + 5.9, -2.9);
        ctx.stroke();
      }

      if (isStunned) {
        // 眩晕 >< 眼
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(fx - 5.2, -1.2);
        ctx.lineTo(fx - 2.6, 0.0);
        ctx.lineTo(fx - 5.2, 1.2);
        ctx.moveTo(fx + 5.2, -1.2);
        ctx.lineTo(fx + 2.6, 0.0);
        ctx.lineTo(fx + 5.2, 1.2);
        ctx.stroke();
      } else {
        // 明亮有神的大眼（带眼白与高光）
        var eyePositions = [fx - 3.9, fx + 3.9];
        for (var e = 0; e < 2; e++) {
          var ex = eyePositions[e];
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.ellipse(ex, -0.3, 2.25, 2.35, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#181414';
          ctx.beginPath();
          ctx.arc(ex + lookX * 0.22, -0.2, 1.45, 0, Math.PI * 2);
          ctx.fill();

          // 眼神高光点
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(ex - 0.55, -0.95, 0.62, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 鼻尖圆润高光
      ctx.fillStyle = PALETTE.skinHighlight;
      ctx.beginPath();
      ctx.ellipse(fx, 1.9, 1.4, 0.9, 0, 0, Math.PI * 2);
      ctx.fill();

      // 标志性“爽朗大笑”露齿阔口（D字型阳光笑嘴）
      ctx.save();
      var smileW = isCelebrate ? 5.6 : (isSkillActive ? 5.2 : 4.9);
      var smileH = isCelebrate ? 4.3 : (isSkillActive ? 3.8 : 3.6);

      ctx.fillStyle = PALETTE.mouthInner;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(fx - smileW, 3.3);
      ctx.quadraticCurveTo(fx, 2.7, fx + smileW, 3.3);
      ctx.quadraticCurveTo(fx + smileW * 0.72, 3.3 + smileH, fx, 3.3 + smileH);
      ctx.quadraticCurveTo(fx - smileW * 0.72, 3.3 + smileH, fx - smileW, 3.3);
      ctx.closePath();
      ctx.fill();

      // 洁白整齐的上排亮牙
      ctx.save();
      ctx.clip();
      ctx.fillStyle = PALETTE.teeth;
      ctx.beginPath();
      ctx.rect(fx - smileW, 2.7, smileW * 2, 2.15);
      ctx.fill();
      ctx.restore();

      // 嘴角描边
      ctx.stroke();

      // 阳光笑肌纹
      ctx.strokeStyle = 'rgba(107, 61, 34, 0.55)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(fx - smileW - 0.8, 3.1, 1.4, Math.PI * 0.7, Math.PI * 1.25);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(fx + smileW + 0.8, 3.1, 1.4, -Math.PI * 0.25, Math.PI * 0.3);
      ctx.stroke();
      ctx.restore();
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

    // 1. 地面投影与蓝/红阵营光环（严格复用 helpers，不破坏球衣特征色）
    if (helpers && typeof helpers.drawShadow === 'function') {
      helpers.drawShadow(ctx, 14.5 * WIDTH_SCALE, 6.8);
    }
    if (helpers && typeof helpers.drawTeamRing === 'function') {
      helpers.drawTeamRing(ctx, player, safeAnim);
    }

    // 2. 超音速爆趟激活特效（无 shadowBlur）
    if (isSkillActive) {
      drawSupersonicAura(ctx, player, safeAnim, sideSign);
    }

    // 3. 身体动态参数（全程接地 z = 0）
    var bob = (state === 'run' || state === 'sprint')
      ? Math.abs(stride) * -1.85
      : (isCelebrate ? Math.sin(time * 8) * -1.2 : Math.sin(time * 3.4) * -0.55);
    var lean = isTackle
      ? sideSign * 0.34
      : (isSkillActive ? sideSign * 0.16 : sideSign * clamp(speedRatio * 0.08, 0, 0.12));

    var leftLegAngle = stride * 0.56;
    var rightLegAngle = -stride * 0.56;
    var leftArmAngle = -stride * 0.65 + 0.18;
    var rightArmAngle = stride * 0.65 - 0.18;

    if (isKick) {
      rightLegAngle = -sideSign * 0.72;
      leftLegAngle = sideSign * 0.25;
      leftArmAngle = sideSign * 0.52;
      rightArmAngle = -sideSign * 0.38;
    } else if (isTackle) {
      rightLegAngle = -sideSign * 0.88;
      leftLegAngle = sideSign * 0.42;
      leftArmAngle = -sideSign * 0.55;
      rightArmAngle = sideSign * 0.62;
    } else if (isCelebrate) {
      leftLegAngle = -0.08;
      rightLegAngle = 0.08;
    }

    ctx.save();
    ctx.translate(0, bob);
    ctx.rotate(lean);

    // 4. 后侧手臂
    if (!isCelebrate) {
      drawArm(ctx, -sideSign * 8.4, -22.2, sideSign > 0 ? leftArmAngle : rightArmAngle, true);
    }

    // 5. 双腿（大腿 + 法国红袜 + 红白球鞋）
    drawLeg(ctx, -3.7, -12.1, leftLegAngle, sideSign, sideSign > 0);
    drawLeg(ctx, 3.7, -12.1, rightLegAngle, sideSign, sideSign < 0);

    // 6. 白色短裤
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.fillStyle = PALETTE.shorts;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = LW;
    roundedRectPath(ctx, -8.3, -15.6, 16.6, 5.4, 2.2);
    ctx.fill();

    // 短裤下摆阴影与深蓝侧条纹
    ctx.fillStyle = PALETTE.shortsShadow;
    ctx.fillRect(-7.4, -12.1, 14.8, 1.4);
    ctx.fillStyle = PALETTE.jersey;
    ctx.fillRect(-7.8, -14.8, 1.5, 4.0);
    ctx.fillRect(6.3, -14.8, 1.5, 4.0);
    roundedRectPath(ctx, -8.3, -15.6, 16.6, 5.4, 2.2);
    ctx.stroke();
    ctx.restore();

    // 7. 法国深蓝球衣躯干
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.fillStyle = PALETTE.jersey;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = LW;
    roundedRectPath(ctx, -8.6, -24.8, 17.2, 10.6, 3.6);
    ctx.fill();

    // 赛璐璐球衣明暗块
    ctx.save();
    roundedRectPath(ctx, -8.4, -24.6, 16.8, 10.2, 3.4);
    ctx.clip();
    ctx.fillStyle = PALETTE.jerseyShadow;
    ctx.fillRect(-sideSign > 0 ? 2.6 : -8.6, -24.8, 6.0, 10.6);
    ctx.fillStyle = PALETTE.jerseyHighlight;
    ctx.fillRect(sideSign > 0 ? 1.2 : -6.2, -24.2, 5.0, 4.0);
    ctx.restore();

    // 球衣描边
    roundedRectPath(ctx, -8.6, -24.8, 17.2, 10.6, 3.6);
    ctx.stroke();

    // 法国三色圆领点缀
    ctx.strokeStyle = PALETTE.tricolorWhite;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -24.4, 3.6, 0.15, Math.PI - 0.15);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.tricolorRed;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(0, -24.1, 4.2, 0.28, Math.PI - 0.28);
    ctx.stroke();

    if (!isBack) {
      // 正面：左胸金色高卢雄鸡队徽点 + 胸前 #10
      ctx.fillStyle = PALETTE.crestGold;
      ctx.beginPath();
      ctx.arc(4.2, -21.4, 1.35, 0, Math.PI * 2);
      ctx.fill();

      if (helpers && typeof helpers.drawJerseyNumber === 'function') {
        helpers.drawJerseyNumber(ctx, -0.5, -18.8, 10, PALETTE.numberColor, 7.6);
      }
    } else {
      // 背面：醒目白色 #10 号码
      if (helpers && typeof helpers.drawJerseyNumber === 'function') {
        helpers.drawJerseyNumber(ctx, 0, -19.2, 10, PALETTE.numberColor, 9.6);
      }
    }
    ctx.restore();

    // 8. 前侧手臂（庆祝时切换为招牌抱胸动作）
    if (isCelebrate) {
      drawCrossedArmsCelebrate(ctx);
    } else {
      drawArm(ctx, sideSign * 8.4, -22.2, sideSign > 0 ? rightArmAngle : leftArmAngle, false);
    }

    // 9. 头部（头顶 y ≈ -46.8）
    var headBob = isSkillActive ? Math.sin(time * 26) * 0.45 : 0;
    drawHead(ctx, sideSign * 0.5, -36.4 + headBob, safeAnim, sideSign, isSkillActive);

    ctx.restore();
  }

  /**
   * 姆巴佩键 2 专属技：超音速爆趟
   * - 冷却：8.0s；极限加速持续：0.85s；严格贴地 z = 0
   * - 持球：向前大步趟出皮球 + 0.85s 极限加速生吃防线
   * - 无球：0.85s 极速回追冲刺
   */
  var mbappeSkill = {
    id: 'mbappe_supersonic_knock_on',
    name: '超音速爆趟',
    description: '持球将球向前大步趟出并获得 0.85s 极限加速生吃防线，无球则触发极速回追。',
    cooldown: 8.0,
    maxCooldown: 8.0,
    duration: 0.85,

    trigger: function (world, player, api) {
      if (!world || !player) return false;
      player.z = 0;

      var facing = typeof player.facing === 'number' && isFinite(player.facing) ? player.facing : 0;
      var dirX = Math.cos(facing);
      var dirY = Math.sin(facing);
      var ball = world.ball || null;
      var hasBall = Boolean(ball && ball.ownerId === player.id);

      if (hasBall) {
        // 持球爆趟：向前大步趟出皮球（低平贴地直塞式趟球）
        var knockSpeed = 525;
        if (api && typeof api.kickBall === 'function') {
          api.kickBall(ball, dirX * knockSpeed, dirY * knockSpeed, 0, 0);
        } else {
          ball.ownerId = null;
          ball.vx = dirX * knockSpeed;
          ball.vy = dirY * knockSpeed;
          ball.vz = 0;
          ball.spin = 0;
        }
        ball.z = 0;
        ball.heading = facing;
        ball.lastKickerId = player.id;
        ball.lastTouchPlayerId = player.id;
        ball.lastTouchTeam = player.team;
        ball.pickupCooldown = 0.24;

        // 瞬间起步爆发速度与短暂护球抗干扰
        player.vx = dirX * 485;
        player.vy = dirY * 485;
        player._skillSpeedMult = 1.48;
        player._burstTimer = Math.max(player._burstTimer || 0, 0.85);
        player._stealProtectTimer = Math.max(player._stealProtectTimer || 0, 0.35);
        player._mbappeBurstMode = 'knock_on';
        player.animState = 'sprint';

        if (api && typeof api.pushEvent === 'function') {
          api.pushEvent({
            type: 'burst',
            x: player.x,
            y: player.y,
            z: 0,
            power: 1.0,
            team: player.team,
            playerId: player.id
          });
        }
      } else {
        // 无球极速回追：沿当前朝向立即爆发高速冲刺
        player.vx = dirX * 495;
        player.vy = dirY * 495;
        player._skillSpeedMult = 1.46;
        player._burstTimer = Math.max(player._burstTimer || 0, 0.85);
        player._mbappeBurstMode = 'chase';
        player.animState = 'sprint';

        if (api && typeof api.pushEvent === 'function') {
          api.pushEvent({
            type: 'burst',
            x: player.x,
            y: player.y,
            z: 0,
            power: 0.9,
            team: player.team,
            playerId: player.id
          });
        }
      }

      player.z = 0;
      return true;
    },

    onTick: function (world, player, dt) {
      if (!player) return;
      player.z = 0;

      var isKnockOn = player._mbappeBurstMode === 'knock_on';
      player._skillSpeedMult = isKnockOn ? 1.48 : 1.46;

      var facing = typeof player.facing === 'number' && isFinite(player.facing) ? player.facing : 0;
      var dirX = Math.cos(facing);
      var dirY = Math.sin(facing);
      var targetSpeed = isKnockOn ? 490 : 482;
      var curSpeed = Math.hypot(player.vx || 0, player.vy || 0);

      // 持续维持超音速推进手感，同时保留玩家的转向微调
      var blend = Math.min(1, (dt || 0.016) * 14);
      var nextSpeed = curSpeed + (targetSpeed - curSpeed) * blend;
      player.vx = dirX * nextSpeed;
      player.vy = dirY * nextSpeed;
      if (player.animState === 'run' || player.animState === 'idle') {
        player.animState = 'sprint';
      }
    },

    onEnd: function (world, player) {
      if (!player) return;
      player.z = 0;
      player._skillSpeedMult = 1;
      player._mbappeBurstMode = null;
    }
  };

  var spec = {
    id: 'mbappe',
    name: '姆巴佩',
    role: 'FW',
    number: 10,
    heightCm: 178,
    visualHeight: VISUAL_HEIGHT,
    widthScale: WIDTH_SCALE,
    radius: 16,
    camp: 'real',
    tagline: '法国闪电10号 · 超音速爆趟生吃防线',
    stats: {
      speed: 98,
      shoot: 89,
      pass: 76,
      dribble: 88,
      defense: 65,
      stamina: 76
    },
    visual: {
      heightCm: 178,
      skinColor: PALETTE.skin,
      hairStyle: 'buzz',
      hairColor: PALETTE.hair,
      jerseyPrimary: PALETTE.jersey,
      jerseySecondary: PALETTE.tricolorRed,
      shortsColor: PALETTE.shorts,
      socksColor: PALETTE.socks,
      bootsColor: PALETTE.bootPrimary,
      celebrationPose: 'crossed_arms',
      customDraw: customDraw
    },
    starSkill: mbappeSkill,
    skills: {
      skill1: null,
      skill2: mbappeSkill,
      ult: null
    }
  };

  if (FAS.Roster && typeof FAS.Roster.registerStar === 'function') {
    FAS.Roster.registerStar(spec);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
