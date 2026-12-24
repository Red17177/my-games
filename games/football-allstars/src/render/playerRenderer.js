(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  var Z_SCALE = 0.85;
  var DEFAULT_VISUAL_HEIGHT = 46;
  var DEFAULT_BASE_SPEED = 245;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function resolveZScale() {
    if (FAS.Config && FAS.Config.PROJECTION && typeof FAS.Config.PROJECTION.zScale === 'number') {
      return FAS.Config.PROJECTION.zScale;
    }
    return Z_SCALE;
  }

  function resolveBaseSpeed() {
    if (FAS.Config && FAS.Config.PLAYER && typeof FAS.Config.PLAYER.baseSpeed === 'number') {
      return FAS.Config.PLAYER.baseSpeed;
    }
    return DEFAULT_BASE_SPEED;
  }

  /**
   * 绘制圆角矩形路径（兼容低版本 Canvas）
   */
  function roundedRectPath(ctx, x, y, w, h, r) {
    var rad = Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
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

  /**
   * 绘制受控球员脚下《王者荣耀》风格青金色光环与朝向三角箭头
   * 严禁使用 ctx.shadowBlur，使用径向渐变与多层半透明几何模拟泛光
   */
  function drawControlledRing(ctx, x, y, facing, time) {
    var pulse = 1 + Math.sin((time || 0) * 5.2) * 0.06;
    var rx = 22 * pulse;
    var ry = 13.5 * pulse;

    ctx.save();
    ctx.translate(x, y);

    // 1. 柔和青金色外光晕（径向渐变替代 shadowBlur）
    var glow = ctx.createRadialGradient(0, 0, 5, 0, 0, rx * 1.45);
    glow.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
    glow.addColorStop(0.55, 'rgba(250, 204, 21, 0.16)');
    glow.addColorStop(1, 'rgba(56, 189, 248, 0.0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 1.45, ry * 1.45, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. 外圈金色细环
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 3. 内圈青色动态虚线环
    ctx.save();
    ctx.scale(1, ry / rx);
    ctx.rotate((time || 0) * 1.6);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.90)';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, rx * 0.78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 4. 朝向三角箭头（投影在 2.5D 地面椭圆外沿）
    var cosF = Math.cos(facing);
    var sinF = Math.sin(facing);
    var arrowDistX = rx + 8;
    var arrowDistY = ry + 6;
    var ax = cosF * arrowDistX;
    var ay = sinF * arrowDistY;
    var arrowAngle = Math.atan2(sinF * 0.72, cosF);

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(arrowAngle);

    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(9.5, 0);
    ctx.lineTo(-3.5, -5.5);
    ctx.lineTo(-1, 0);
    ctx.lineTo(-3.5, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  /**
   * 门将持球无敌保护盾圈（双层半透明金白色描边圆环 + 微微呼吸缩放，零 shadowBlur）
   */
  function drawGkProtectedShield(ctx, x, y, widthScale, time) {
    var wScale = typeof widthScale === 'number' && isFinite(widthScale) && widthScale > 0
      ? clamp(widthScale, 0.85, 1.25)
      : 1.0;
    var t = typeof time === 'number' && isFinite(time) ? time : 0;
    var breath = 1 + Math.sin(t * 6.0) * 0.055;
    var rx = 24.5 * wScale * breath;
    var ry = 14.8 * wScale * breath;

    ctx.save();
    ctx.translate(x, y);

    // 柔和金白色底晕（径向渐变替代 shadowBlur）
    var glow = ctx.createRadialGradient(0, 1, 4, 0, 1, rx * 1.28);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
    glow.addColorStop(0.55, 'rgba(253, 224, 71, 0.18)');
    glow.addColorStop(1, 'rgba(253, 224, 71, 0.0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(0, 1, rx * 1.28, ry * 1.28, 0, 0, Math.PI * 2);
    ctx.fill();

    // 外层半透明金色护盾描边环
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.86)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 1, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 内层半透明亮白护盾描边环
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.ellipse(0, 1, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * 统一全明星渲染 Helpers（局部坐标系：原点 (0, 0) 为脚底地面）
   * 严禁使用 ctx.shadowBlur
   */
  function helperDrawShadow(ctx, rx, ry) {
    var radX = typeof rx === 'number' && isFinite(rx) && rx > 0 ? rx : 14.5;
    var radY = typeof ry === 'number' && isFinite(ry) && ry > 0 ? ry : 7.0;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
    ctx.beginPath();
    ctx.ellipse(0, 2, radX, radY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function helperDrawTeamRing(ctx, player, anim) {
    var isRed = player && player.team === 'red';
    var widthScale = (player && typeof player.widthScale === 'number' && isFinite(player.widthScale))
      ? clamp(player.widthScale, 0.85, 1.25)
      : 1.0;
    var time = anim && typeof anim.time === 'number' ? anim.time : 0;
    var facing = anim && typeof anim.facing === 'number'
      ? anim.facing
      : (player && typeof player.facing === 'number' ? player.facing : 0);
    var isControlled = Boolean(anim && anim.isControlled);

    // 1. 清晰蓝/红队色脚下光环（绝不破坏角色本体标志色与服装）
    var ringRx = 18.5 * widthScale;
    var ringRy = 10.5 * widthScale;
    var teamFillInner = isRed ? 'rgba(239, 68, 68, 0.24)' : 'rgba(59, 130, 246, 0.24)';
    var teamFillOuter = isRed ? 'rgba(239, 68, 68, 0.0)' : 'rgba(59, 130, 246, 0.0)';
    var teamStroke = isRed ? 'rgba(248, 113, 113, 0.86)' : 'rgba(96, 165, 250, 0.86)';

    ctx.save();
    var teamGlow = ctx.createRadialGradient(0, 1, 2, 0, 1, ringRx * 1.25);
    teamGlow.addColorStop(0, teamFillInner);
    teamGlow.addColorStop(1, teamFillOuter);
    ctx.fillStyle = teamGlow;
    ctx.beginPath();
    ctx.ellipse(0, 1, ringRx * 1.25, ringRy * 1.25, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = teamStroke;
    ctx.lineWidth = isControlled ? 1.8 : 2.1;
    ctx.beginPath();
    ctx.ellipse(0, 1, ringRx, ringRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 2. 专属技能激活期附加脉冲光环（无 shadowBlur）
    if (player && player._starSkillActive) {
      var skillPulse = 1 + Math.sin(time * 11) * 0.08;
      var sRx = (ringRx + 5) * skillPulse;
      var sRy = (ringRy + 3) * skillPulse;
      var sGlow = ctx.createRadialGradient(0, 1, 4, 0, 1, sRx * 1.35);
      sGlow.addColorStop(0, 'rgba(250, 204, 21, 0.34)');
      sGlow.addColorStop(0.6, 'rgba(168, 85, 247, 0.16)');
      sGlow.addColorStop(1, 'rgba(168, 85, 247, 0.0)');
      ctx.fillStyle = sGlow;
      ctx.beginPath();
      ctx.ellipse(0, 1, sRx * 1.35, sRy * 1.35, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(253, 224, 71, 0.90)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(0, 1, sRx, sRy, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 2.5 若门将处于持球无敌保护态，绘制金白色安全护盾光环
    if (player && player.role === 'GK' && player._gkProtected) {
      drawGkProtectedShield(ctx, 0, 0, widthScale, time);
    }

    // 3. 若当前受控，叠加王者风青金光环与朝向箭头
    if (isControlled) {
      drawControlledRing(ctx, 0, 0, facing, time);
    }
  }

  function helperDrawOutlineCircle(ctx, x, y, r, fill, stroke, lw) {
    if (!ctx || !isFinite(r) || r <= 0) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke !== null && stroke !== false) {
      ctx.strokeStyle = stroke || '#1e1b18';
      ctx.lineWidth = typeof lw === 'number' && isFinite(lw) ? lw : 1.6;
      ctx.stroke();
    }
    ctx.restore();
  }

  function helperDrawJerseyNumber(ctx, x, y, num, color, size) {
    if (!ctx || num === undefined || num === null || num === '') return;
    var fontSize = typeof size === 'number' && isFinite(size) && size > 0 ? size : 9.5;
    ctx.save();
    ctx.font = '800 ' + fontSize + 'px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.lineWidth = Math.max(1.4, fontSize * 0.22);
    ctx.strokeText(String(num), x, y);
    ctx.fillStyle = color || '#ffffff';
    ctx.fillText(String(num), x, y);
    ctx.restore();
  }

  var STAR_HELPERS = {
    drawShadow: helperDrawShadow,
    drawTeamRing: helperDrawTeamRing,
    drawOutlineCircle: helperDrawOutlineCircle,
    drawJerseyNumber: helperDrawJerseyNumber
  };

  function buildAnimContext(player, time, isControlled) {
    var facing = typeof player.facing === 'number' && isFinite(player.facing)
      ? player.facing
      : (player.team === 'red' ? Math.PI : 0);
    var dirX = Math.cos(facing);
    var dirY = Math.sin(facing);
    var state = player.animState || 'idle';
    var animTime = typeof player.animTime === 'number' && isFinite(player.animTime)
      ? player.animTime
      : (typeof time === 'number' ? time : 0);
    var speed = Math.hypot(player.vx || 0, player.vy || 0);
    var speedRatio = clamp(speed / Math.max(1, resolveBaseSpeed()), 0, 1.5);
    var strideFreq = state === 'sprint' ? 16.5 : 11.5;
    var stride = (state === 'run' || state === 'sprint') ? Math.sin(animTime * strideFreq) : 0;
    var isBack = dirY < -0.42;
    var isFront = !isBack;

    return {
      time: typeof time === 'number' && isFinite(time) ? time : animTime,
      stride: stride,
      speedRatio: speedRatio,
      facing: facing,
      isFront: isFront,
      isBack: isBack,
      dirX: dirX,
      dirY: dirY,
      state: state,
      actionTimer: typeof player.actionTimer === 'number' && isFinite(player.actionTimer) ? player.actionTimer : 0,
      isControlled: Boolean(isControlled),
      teamColor: player.team === 'red' ? '#ef4444' : '#3b82f6'
    };
  }

  /**
   * 绘制单条腿（大腿 + 球袜 + 球鞋）
   */
  function drawLeg(ctx, hipX, hipY, angle, len, visual, sideSign) {
    ctx.save();
    ctx.translate(hipX, hipY);
    ctx.rotate(angle);

    // 大腿肤色段
    ctx.fillStyle = visual.skinColor;
    roundedRectPath(ctx, -3.1, 0, 6.2, len * 0.52, 2.5);
    ctx.fill();

    // 球袜段
    ctx.fillStyle = visual.socksColor;
    roundedRectPath(ctx, -3.2, len * 0.42, 6.4, len * 0.48, 2.2);
    ctx.fill();

    // 球袜顶部撞色条纹
    ctx.fillStyle = visual.socksTrim;
    ctx.fillRect(-3.2, len * 0.44, 6.4, 2.2);

    // 球鞋（鞋头朝向 sideSign）
    var bootY = len * 0.84;
    ctx.fillStyle = visual.bootsColor;
    roundedRectPath(ctx, -3.6 + sideSign * 1.4, bootY, 8.6, 4.4, 2.0);
    ctx.fill();

    // 球鞋亮色鞋带/侧条
    ctx.fillStyle = visual.bootsAccent;
    ctx.fillRect(-1.2 + sideSign * 2.2, bootY + 1.1, 4.2, 1.5);

    ctx.restore();
  }

  /**
   * 绘制单条手臂（短袖 + 前臂 + 手/门将手套）
   */
  function drawArm(ctx, shoulderX, shoulderY, angle, len, visual, isGK) {
    ctx.save();
    ctx.translate(shoulderX, shoulderY);
    ctx.rotate(angle);

    // 球衣短袖
    ctx.fillStyle = visual.jerseyPrimary;
    roundedRectPath(ctx, -3.0, -1, 6.0, len * 0.48, 2.4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // 袖口辅色边
    ctx.fillStyle = visual.jerseySecondary;
    ctx.fillRect(-2.9, len * 0.36, 5.8, 1.8);

    // 裸露前臂
    ctx.fillStyle = visual.skinColor;
    roundedRectPath(ctx, -2.3, len * 0.44, 4.6, len * 0.46, 2.0);
    ctx.fill();

    // 手掌或门将手套
    if (isGK) {
      ctx.fillStyle = visual.glovesColor || '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, len * 0.94, 4.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = visual.glovesTrim || '#2563eb';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else {
      ctx.fillStyle = visual.skinColor;
      ctx.beginPath();
      ctx.arc(0, len * 0.93, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * 绘制头部（肤色、简洁五官朝向指示、发型轮廓与配饰）
   */
  function drawHead(ctx, headX, headY, cosF, sinF, visual) {
    var r = 7.2;
    var facingBack = sinF < -0.42;

    ctx.save();
    ctx.translate(headX, headY);

    // 脖颈
    ctx.fillStyle = visual.skinColor;
    ctx.fillRect(-2.6, r - 2.2, 5.2, 4.2);

    // 双耳（侧脸时自然微偏）
    ctx.fillStyle = visual.skinColor;
    ctx.beginPath();
    ctx.arc(-r + 0.5 - cosF * 0.6, 0.6, 1.8, 0, Math.PI * 2);
    ctx.arc(r - 0.5 - cosF * 0.6, 0.6, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // 头部基础圆形（带柔和立体渐变）
    var skinGrad = ctx.createRadialGradient(-2.2, -2.6, 1.2, 0, 0, r);
    skinGrad.addColorStop(0, visual.skinColor);
    skinGrad.addColorStop(1, visual.skinColor);
    ctx.fillStyle = skinGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // 下颌柔和暗面（模拟立体感，无 shadowBlur）
    ctx.fillStyle = 'rgba(0, 0, 0, 0.10)';
    ctx.beginPath();
    ctx.arc(0, 0.8, r - 0.3, 0.25, Math.PI - 0.25);
    ctx.fill();

    // 头部外轮廓
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.68)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    // 五官朝向指示（仅非完全背对镜头时绘制，一眼看清面朝方向）
    if (!facingBack) {
      var faceShiftX = cosF * 3.1;
      var faceShiftY = clamp(sinF, -0.3, 1.0) * 1.9;
      var eyeSep = 2.6 * (1 - Math.abs(cosF) * 0.28);

      // 双眼
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(faceShiftX - eyeSep, faceShiftY - 0.2, 1.15, 0, Math.PI * 2);
      ctx.arc(faceShiftX + eyeSep, faceShiftY - 0.2, 1.15, 0, Math.PI * 2);
      ctx.fill();

      // 眼神高光
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(faceShiftX - eyeSep + 0.35, faceShiftY - 0.55, 0.38, 0, Math.PI * 2);
      ctx.arc(faceShiftX + eyeSep + 0.35, faceShiftY - 0.55, 0.38, 0, Math.PI * 2);
      ctx.fill();

      // 简洁鼻/嘴朝向点缀
      ctx.strokeStyle = 'rgba(120, 53, 15, 0.55)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(faceShiftX - 1.2, faceShiftY + 2.6);
      ctx.quadraticCurveTo(faceShiftX, faceShiftY + 3.4, faceShiftX + 1.2, faceShiftY + 2.6);
      ctx.stroke();
    }

    // 发型轮廓
    drawHair(ctx, r, cosF, sinF, facingBack, visual);

    // 可选配饰（如发带）
    if (Array.isArray(visual.accessories) && visual.accessories.indexOf('headband') !== -1) {
      ctx.strokeStyle = visual.jerseySecondary || '#facc15';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(-r + 0.6, -2.5);
      ctx.quadraticCurveTo(0, -1.6 + sinF * 1.0, r - 0.6, -2.5);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawHair(ctx, r, cosF, sinF, facingBack, visual) {
    var style = visual.hairStyle || 'short';
    var hairColor = visual.hairColor || '#1f1a17';

    ctx.fillStyle = hairColor;

    if (facingBack) {
      // 背对镜头时后脑勺头发覆盖面积更大
      ctx.beginPath();
      ctx.arc(0, -0.6, r + 0.4, Math.PI * 0.88, Math.PI * 2.12);
      ctx.quadraticCurveTo(0, r * 0.45, -r - 0.2, 1.8);
      ctx.closePath();
      ctx.fill();
      return;
    }

    if (style === 'buzz') {
      // 干练寸头
      ctx.beginPath();
      ctx.arc(0, -0.8, r + 0.1, Math.PI * 1.06, Math.PI * 1.94);
      ctx.quadraticCurveTo(0, -r * 0.45, -(r + 0.1) * Math.cos(0.18), -r * 0.25);
      ctx.closePath();
      ctx.fill();
    } else if (style === 'parted') {
      // 中分微刘海
      ctx.beginPath();
      ctx.arc(0, -1.2, r + 0.7, Math.PI * 0.96, Math.PI * 2.04);
      ctx.lineTo(r * 0.85, -1.2);
      ctx.quadraticCurveTo(r * 0.3, -4.2, cosF * 1.2, -1.6);
      ctx.quadraticCurveTo(-r * 0.3, -4.2, -r * 0.85, -1.2);
      ctx.closePath();
      ctx.fill();
    } else if (style === 'spiky') {
      // 刺猬短发
      ctx.beginPath();
      ctx.moveTo(-r, -1.2);
      ctx.lineTo(-r - 0.8, -5.2);
      ctx.lineTo(-3.8, -4.8);
      ctx.lineTo(-2.6, -9.2);
      ctx.lineTo(0.2, -6.2);
      ctx.lineTo(2.4, -9.4);
      ctx.lineTo(4.2, -5.2);
      ctx.lineTo(r + 0.8, -5.4);
      ctx.lineTo(r, -1.2);
      ctx.quadraticCurveTo(0, -4.2, -r, -1.2);
      ctx.closePath();
      ctx.fill();
    } else if (style === 'curly') {
      // 蓬松卷发
      var puffs = [
        { x: -5.2, y: -4.2, pr: 3.1 },
        { x: -2.0, y: -6.4, pr: 3.4 },
        { x: 1.8,  y: -6.5, pr: 3.4 },
        { x: 5.1,  y: -4.4, pr: 3.1 }
      ];
      for (var i = 0; i < puffs.length; i++) {
        ctx.beginPath();
        ctx.arc(puffs[i].x, puffs[i].y, puffs[i].pr, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // 默认常规运动短发
      ctx.beginPath();
      ctx.arc(0, -1.2, r + 0.5, Math.PI * 0.98, Math.PI * 2.02);
      ctx.quadraticCurveTo(cosF * 2.2, -4.2, -r - 0.4, -1.4);
      ctx.closePath();
      ctx.fill();
    }
  }

  function resolveRoleLabel(role) {
    switch (role) {
      case 'GK': return '门将';
      case 'DF': return '后卫';
      case 'MF': return '中场';
      case 'FW': return '前锋';
      default: return '';
    }
  }

  /**
   * 头顶简洁标识（仅受控球员或体力低于 85% 时显示极细迷你体力条 + 身份号码标）
   * - 球星：显示球星名 + 号码（如 梅西 #10、做题王 #100）
   * - 普通球员：显示清晰简洁的中文位置 + 号码（如 后卫 #4、中场 #8、前锋 #11、门将 #1）
   */
  function drawOverheadBadge(ctx, x, topY, player, isControlled) {
    var stamina = typeof player.stamina === 'number' ? player.stamina : 100;
    var maxStamina = (typeof player.maxStamina === 'number' && player.maxStamina > 0) ? player.maxStamina : 100;
    var ratio = clamp(stamina / maxStamina, 0, 1);

    if (!isControlled && ratio >= 0.85) return;

    ctx.save();
    ctx.translate(x, topY);

    // 极细迷你体力条
    var barW = 26;
    var barH = 3.5;
    var barX = -barW * 0.5;
    var barY = -2;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    roundedRectPath(ctx, barX - 1, barY - 1, barW + 2, barH + 2, 2);
    ctx.fill();

    var barColor = ratio > 0.5 ? '#4ade80' : (ratio > 0.25 ? '#facc15' : '#f87171');
    if (ratio > 0.01) {
      ctx.fillStyle = barColor;
      roundedRectPath(ctx, barX, barY, barW * ratio, barH, 1.5);
      ctx.fill();
    }

    // 简洁身份 + 号码小标（球星显示球星名，普通球员显示中文位置）
    var isStar = Boolean(player && player.starId);
    var displayName = isStar
      ? (player.name || '')
      : (resolveRoleLabel(player && player.role) || (player && player.name) || '');
    var labelPrefix = displayName ? (displayName + ' ') : '';
    var numStr = labelPrefix + '#' + (player.number !== undefined ? player.number : '');
    ctx.font = '700 9px "Segoe UI", "Microsoft YaHei", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    if (isControlled) {
      // 受控球员金色倒三角 + 姓名号码
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(0, barY - 2);
      ctx.lineTo(-3.8, barY - 7);
      ctx.lineTo(3.8, barY - 7);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fef08a';
      ctx.fillText(numStr, 0, barY - 8);
    } else {
      ctx.fillStyle = 'rgba(241, 245, 249, 0.86)';
      ctx.fillText(numStr, 0, barY - 2.5);
    }

    ctx.restore();
  }

  /**
   * 2.5D 普通球员（及全明星 customDraw 钩子）程序化渲染器
   * 约定：全明星 customDraw 以原点 (0, 0) 为脚底地面，y = -visualHeight 为头顶
   * 全程零 ctx.shadowBlur
   */
  function drawPlayer(ctx, player, time, isControlled) {
    if (!ctx || !player || !isFinite(player.x) || !isFinite(player.y)) return;

    var visual = player.visual || {};
    var x = player.x;
    var y = player.y;
    var visualHeight = typeof player.visualHeight === 'number' && isFinite(player.visualHeight) && player.visualHeight > 0
      ? player.visualHeight
      : DEFAULT_VISUAL_HEIGHT;

    // 1. 全明星定制绘制钩子优先（原点 (0, 0) 为脚底地面，y = -visualHeight 为头顶）
    if (typeof visual.customDraw === 'function') {
      var anim = buildAnimContext(player, time, isControlled);
      ctx.save();
      ctx.translate(x, y);
      visual.customDraw(ctx, player, anim, STAR_HELPERS);
      ctx.restore();

      drawOverheadBadge(ctx, x, y - visualHeight - 5, player, isControlled);
      return;
    }

    var z = Math.max(0, player.z || 0);
    var zScale = resolveZScale();
    var zLift = z * zScale;

    var facing = typeof player.facing === 'number' ? player.facing : 0;
    var cosF = Math.cos(facing);
    var sinF = Math.sin(facing);
    var sideSign = cosF >= 0 ? 1 : -1;
    var isGK = player.role === 'GK';

    var animState = player.animState || 'idle';
    var animTime = typeof player.animTime === 'number' ? player.animTime : (time || 0);
    var actionTimer = typeof player.actionTimer === 'number' ? player.actionTimer : 0;

    // 补全缺失的视觉字段兜底
    var safeVisual = {
      skinColor: visual.skinColor || '#f1c27d',
      hairStyle: visual.hairStyle || 'short',
      hairColor: visual.hairColor || '#1f1a17',
      jerseyPrimary: visual.jerseyPrimary || (player.team === 'red' ? '#dc2626' : '#2563eb'),
      jerseySecondary: visual.jerseySecondary || '#f8fafc',
      shortsColor: visual.shortsColor || (player.team === 'red' ? '#7f1d1d' : '#1e3a8a'),
      socksColor: visual.socksColor || visual.jerseyPrimary || (player.team === 'red' ? '#dc2626' : '#2563eb'),
      socksTrim: visual.socksTrim || visual.jerseySecondary || '#f8fafc',
      bootsColor: visual.bootsColor || '#0f172a',
      bootsAccent: visual.bootsAccent || '#38bdf8',
      numberColor: visual.numberColor || '#ffffff',
      glovesColor: visual.glovesColor || '#f8fafc',
      glovesTrim: visual.glovesTrim || (player.team === 'red' ? '#dc2626' : '#2563eb'),
      number: visual.number !== undefined ? visual.number : (player.number !== undefined ? player.number : 9),
      accessories: visual.accessories || []
    };

    // 2. 门将持球无敌保护盾圈（位于阴影下方，清晰柔和不遮挡人物）
    if (isGK && player._gkProtected) {
      drawGkProtectedShield(ctx, x, y, player.widthScale, time);
    }

    // 2.5 脚下受控光环（位于阴影下方，不遮挡人物）
    if (isControlled) {
      drawControlledRing(ctx, x, y, facing, time);
    }

    // 3. 地面椭圆阴影（随 z 高度衰减；滑铲/扑救时拉长）
    var heightAtten = 1 / (1 + z * 0.01);
    var shadowRx = (animState === 'tackle' || animState === 'dive') ? 22 : 14.5;
    var shadowRy = (animState === 'tackle' || animState === 'dive') ? 8.5 : 7.0;
    ctx.fillStyle = 'rgba(0, 0, 0, ' + clamp(0.32 * heightAtten, 0.08, 0.35).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(x, y + 2, shadowRx * heightAtten, shadowRy * heightAtten, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4. 计算各动作姿态运动学参数
    var bobY = 0;
    var bodyTilt = 0;
    var bodyDrop = 0;
    var leftLegAngle = 0;
    var rightLegAngle = 0;
    var leftArmAngle = 0.14;
    var rightArmAngle = -0.14;

    if (animState === 'run') {
      var rp = animTime * 11.5;
      var rs = Math.sin(rp);
      bobY = Math.abs(rs) * 2.8;
      bodyTilt = sideSign * 0.08;
      leftLegAngle = rs * 0.56;
      rightLegAngle = -rs * 0.56;
      leftArmAngle = -rs * 0.52 + 0.12;
      rightArmAngle = rs * 0.52 - 0.12;
    } else if (animState === 'sprint') {
      var sp = animTime * 16.5;
      var ss = Math.sin(sp);
      bobY = Math.abs(ss) * 4.0;
      bodyTilt = sideSign * 0.16;
      leftLegAngle = ss * 0.78;
      rightLegAngle = -ss * 0.78;
      leftArmAngle = -ss * 0.75 + 0.15;
      rightArmAngle = ss * 0.75 - 0.15;
    } else if (animState === 'kick') {
      var kSwing = Math.sin(clamp(actionTimer > 0 ? actionTimer * 10 : animTime * 14, 0, Math.PI));
      bobY = 1.6;
      bodyTilt = -sideSign * 0.12;
      leftLegAngle = sideSign * 0.18;
      rightLegAngle = -sideSign * (0.72 + kSwing * 0.35);
      leftArmAngle = 0.65;
      rightArmAngle = -0.65;
    } else if (animState === 'tackle') {
      bodyDrop = 13;
      bodyTilt = -sideSign * 0.88;
      leftLegAngle = sideSign * 0.55;
      rightLegAngle = -sideSign * 1.15;
      leftArmAngle = 0.75;
      rightArmAngle = -0.55;

      // 滑铲草屑微尘（无 shadowBlur）
      ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
      ctx.beginPath();
      ctx.ellipse(x - sideSign * 14, y + 1, 7, 3.2, 0, 0, Math.PI * 2);
      ctx.ellipse(x - sideSign * 22, y - 1, 4.5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (animState === 'dive') {
      bodyDrop = 11;
      bobY = 5;
      bodyTilt = sideSign * 1.18;
      leftLegAngle = -sideSign * 0.25;
      rightLegAngle = -sideSign * 0.42;
      leftArmAngle = -sideSign * 2.55;
      rightArmAngle = -sideSign * 2.78;
    } else {
      bobY = Math.sin((time || animTime) * 3.2) * 0.9;
      bodyTilt = sideSign * 0.02;
      leftLegAngle = 0.06;
      rightLegAngle = -0.06;
      leftArmAngle = 0.14;
      rightArmAngle = -0.14;
    }

    // 5. 绘制程序化 2.5D 骨骼（以脚底地面点为原点向上构建，支持 visualHeight / widthScale 缩放）
    var hScale = visualHeight / DEFAULT_VISUAL_HEIGHT;
    var wScale = typeof player.widthScale === 'number' && isFinite(player.widthScale) && player.widthScale > 0
      ? player.widthScale
      : 1.0;

    ctx.save();
    ctx.translate(x, y - zLift - bobY + bodyDrop);
    ctx.rotate(bodyTilt);
    if (Math.abs(hScale - 1) > 0.005 || Math.abs(wScale - 1) > 0.005) {
      ctx.scale(wScale, hScale);
    }

    var hipY = -14;
    var torsoTopY = -31.5;
    var torsoW = 18.5;
    var torsoH = 16.5;
    var shoulderY = -29;

    // 5.1 后手（位于躯干后方）
    var backArmX = sideSign > 0 ? -torsoW * 0.46 : torsoW * 0.46;
    var frontArmX = -backArmX;
    var backArmAng = sideSign > 0 ? leftArmAngle : rightArmAngle;
    var frontArmAng = sideSign > 0 ? rightArmAngle : leftArmAngle;
    drawArm(ctx, backArmX, shoulderY, backArmAng, 12.2, safeVisual, isGK);

    // 5.2 双腿（先画后腿，再画前腿）
    var legLen = 13.5;
    if (sideSign > 0) {
      drawLeg(ctx, -4.0, hipY, leftLegAngle, legLen, safeVisual, sideSign);
      drawLeg(ctx, 4.0, hipY, rightLegAngle, legLen, safeVisual, sideSign);
    } else {
      drawLeg(ctx, 4.0, hipY, rightLegAngle, legLen, safeVisual, sideSign);
      drawLeg(ctx, -4.0, hipY, leftLegAngle, legLen, safeVisual, sideSign);
    }

    // 5.3 运动短裤
    ctx.fillStyle = safeVisual.shortsColor;
    roundedRectPath(ctx, -8.8, hipY - 4.5, 17.6, 8.0, 2.8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.58)';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // 短裤侧条纹
    ctx.fillStyle = safeVisual.jerseySecondary;
    ctx.fillRect(-8.6, hipY - 3.2, 2.0, 5.4);
    ctx.fillRect(6.6, hipY - 3.2, 2.0, 5.4);

    // 5.4 立体球衣躯干（肩部微宽、腰部微收）
    ctx.fillStyle = safeVisual.jerseyPrimary;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.52, torsoTopY + 2);
    ctx.quadraticCurveTo(0, torsoTopY - 1.5, torsoW * 0.52, torsoTopY + 2);
    ctx.lineTo(torsoW * 0.44, torsoTopY + torsoH);
    ctx.lineTo(-torsoW * 0.44, torsoTopY + torsoH);
    ctx.closePath();
    ctx.fill();

    // 球衣肩部与侧翼撞色装饰条
    ctx.fillStyle = safeVisual.jerseySecondary;
    ctx.fillRect(-torsoW * 0.48, torsoTopY + 1.5, 4.2, 3.0);
    ctx.fillRect(torsoW * 0.48 - 4.2, torsoTopY + 1.5, 4.2, 3.0);

    // 领口 V 领
    ctx.fillStyle = safeVisual.jerseySecondary;
    ctx.beginPath();
    ctx.moveTo(-3.8, torsoTopY + 0.5);
    ctx.lineTo(0, torsoTopY + 4.4);
    ctx.lineTo(3.8, torsoTopY + 0.5);
    ctx.closePath();
    ctx.fill();

    // 球衣受光侧柔和明暗层次（无 shadowBlur）
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(-torsoW * 0.44, torsoTopY + 3, torsoW * 0.32, torsoH - 4);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.fillRect(torsoW * 0.18, torsoTopY + 3, torsoW * 0.26, torsoH - 4);

    // 球衣轮廓描边
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.52, torsoTopY + 2);
    ctx.quadraticCurveTo(0, torsoTopY - 1.5, torsoW * 0.52, torsoTopY + 2);
    ctx.lineTo(torsoW * 0.44, torsoTopY + torsoH);
    ctx.lineTo(-torsoW * 0.44, torsoTopY + torsoH);
    ctx.closePath();
    ctx.stroke();

    // 球衣号码（清晰醒目）
    if (safeVisual.number !== undefined && safeVisual.number !== null) {
      helperDrawJerseyNumber(ctx, cosF * 1.2, torsoTopY + torsoH * 0.58, safeVisual.number, safeVisual.numberColor || '#ffffff', 9.5);
    }

    // 5.5 头部（站立头顶高度约 -46px）
    drawHead(ctx, cosF * 1.4, -38.8, cosF, sinF, safeVisual);

    // 5.6 前手（位于躯干前方）
    drawArm(ctx, frontArmX, shoulderY, frontArmAng, 12.2, safeVisual, isGK);

    ctx.restore();

    // 6. 头顶简洁标识（仅受控或体力 < 85% 显示）
    drawOverheadBadge(ctx, x, y - zLift - visualHeight - 5, player, isControlled);
  }

  function PlayerRenderer() {}
  PlayerRenderer.draw = drawPlayer;
  PlayerRenderer.helpers = STAR_HELPERS;
  PlayerRenderer.prototype.draw = drawPlayer;

  FAS.PlayerRenderer = PlayerRenderer;
})(typeof globalThis !== 'undefined' ? globalThis : window);
