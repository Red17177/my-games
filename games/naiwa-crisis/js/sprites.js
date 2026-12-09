/* ==========================================================================
   《奶蛙危机》高精度软粘土建模与精灵绘制引擎 (js/sprites.js)
   规范：
   - 纯原生 Canvas 2D，全局挂载 window.CrisisSprites，严禁 ES Module
   - 严禁在高频绘制中使用 ctx.shadowBlur（全部使用径向渐变、多层柔和填充与离屏缓存）
   - 11 个软粘土角色（100% 忠实还原参考图）+ 玩家极简黑火柴人（手持零食枪）
   - 高频小怪（daidai_frog / milk_elephant / pterosaur / archaeopteryx）内置轻量离屏缓存
   ========================================================================== */

(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;

  /* ========================================================================
     1. 软粘土色板与基础工具函数（绝不画生硬黑边，零 shadowBlur）
     ======================================================================== */

  var PALETTE_CLAY = {
    hi: '#FFF7B8',
    mid: '#FFDB4C',
    warm: '#F0A822',
    deep: '#C37410'
  };

  var PALETTE_CLAY_DARK = {
    hi: '#FFE88A',
    mid: '#EBB634',
    warm: '#CF8416',
    deep: '#9E5B0B'
  };

  var PALETTE_MILK_ELEPHANT = {
    hi: '#FFFDE4',
    mid: '#FCE896',
    warm: '#E5BD58',
    deep: '#BF8D2A'
  };

  var PALETTE_MILK_ELEPHANT_DARK = {
    hi: '#F7E39E',
    mid: '#E6C262',
    warm: '#C99B38',
    deep: '#9F731D'
  };

  var PALETTE_ORANGE = {
    hi: '#FFD07A',
    mid: '#FF9224',
    warm: '#E6630C',
    deep: '#B34004'
  };

  var PALETTE_SHORTS = {
    hi: '#FFB164',
    mid: '#EE7B2C',
    warm: '#CC5816',
    deep: '#993B0A'
  };

  var PALETTE_IVORY = {
    hi: '#FFFDF8',
    mid: '#F4E6C8',
    warm: '#D6BC90',
    deep: '#AE9064'
  };

  var PALETTE_WING_MEMBRANE = {
    hi: '#FFF5DB',
    mid: '#FCE1B0',
    warm: '#E7B977',
    deep: '#C6914F'
  };

  var PALETTE_HAND = {
    hi: '#786A4E',
    mid: '#534935',
    warm: '#3B3325',
    deep: '#241E15'
  };

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clayGrad(ctx, cx, cy, r, pal) {
    var p = pal || PALETTE_CLAY;
    var rad = Math.max(1, r);
    var g = ctx.createRadialGradient(
      cx - rad * 0.28, cy - rad * 0.30, rad * 0.08,
      cx, cy, rad
    );
    g.addColorStop(0, p.hi);
    g.addColorStop(0.45, p.mid);
    g.addColorStop(0.82, p.warm);
    g.addColorStop(1, p.deep);
    return g;
  }

  function bellyGrad(ctx, cx, cy, r) {
    var rad = Math.max(1, r);
    var g = ctx.createRadialGradient(
      cx - rad * 0.18, cy - rad * 0.24, rad * 0.08,
      cx, cy, rad
    );
    g.addColorStop(0, '#FFFDF7');
    g.addColorStop(0.62, '#FFF0C6');
    g.addColorStop(1, '#E6C688');
    return g;
  }

  function drawGroundShadow(ctx, x, y, rx, ry, alpha) {
    ctx.save();
    ctx.fillStyle = 'rgba(28, 36, 22, ' + (alpha == null ? 0.24 : alpha) + ')';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawClayGloss(ctx, x, y, rx, ry, rot, alpha) {
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.fillStyle = 'rgba(255, 255, 242, ' + (alpha == null ? 0.34 : alpha) + ')';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawRoundedCapsule(ctx, x1, y1, x2, y2, radius, fill) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.hypot(dx, dy) || 0.001;
    var angle = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(angle);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, radius, Math.PI * 0.5, Math.PI * 1.5);
    ctx.arc(len, 0, radius, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawTaperedLimb(ctx, x1, y1, r1, x2, y2, r2, fill) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.hypot(dx, dy) || 0.001;
    var angle = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(angle);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, r1, Math.PI * 0.5, Math.PI * 1.5);
    ctx.lineTo(len, -r2);
    ctx.arc(len, 0, r2, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.lineTo(0, r1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 薄荷绿眼圈 + 黑瞳 + 高光（奶蛙家族招牌眼）
  function drawMintEye(ctx, x, y, r, lookX, lookY) {
    var lx = (lookX || 0) * r * 0.16;
    var ly = (lookY || 0) * r * 0.16;

    // 柔和眼窝投影
    ctx.fillStyle = 'rgba(130, 88, 22, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y + r * 0.09, r * 1.15, 0, TWO_PI);
    ctx.fill();

    // 薄荷绿粘土凸起眼圈
    var eg = ctx.createRadialGradient(x - r * 0.26, y - r * 0.28, r * 0.12, x, y, r * 1.15);
    eg.addColorStop(0, '#D4F5C6');
    eg.addColorStop(0.55, '#8BC982');
    eg.addColorStop(1, '#548E4E');
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.12, 0, TWO_PI);
    ctx.fill();

    // 亮黑圆瞳
    ctx.fillStyle = '#111512';
    ctx.beginPath();
    ctx.arc(x + lx, y + ly, r * 0.72, 0, TWO_PI);
    ctx.fill();

    // 主高光 + 极细副反光
    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.beginPath();
    ctx.arc(x + lx - r * 0.23, y + ly - r * 0.24, r * 0.22, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.arc(x + lx + r * 0.22, y + ly + r * 0.22, r * 0.09, 0, TWO_PI);
    ctx.fill();
  }

  // 袋鼠圆眼（白眼仁 + 深棕瞳孔）
  function drawKangarooEye(ctx, x, y, r, lookX, lookY) {
    var lx = (lookX || 0) * r * 0.15;
    var ly = (lookY || 0) * r * 0.15;
    ctx.fillStyle = 'rgba(155, 96, 16, 0.24)';
    ctx.beginPath();
    ctx.arc(x, y + r * 0.08, r * 1.08, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = '#FFFDF9';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = '#3B1C0B';
    ctx.beginPath();
    ctx.arc(x + lx, y + ly, r * 0.62, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = '#160903';
    ctx.beginPath();
    ctx.arc(x + lx, y + ly, r * 0.36, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.arc(x + lx - r * 0.20, y + ly - r * 0.22, r * 0.20, 0, TWO_PI);
    ctx.fill();
  }

  // 牛来蓝黑圆亮大眼
  function drawNiulaiEye(ctx, x, y, r) {
    ctx.fillStyle = 'rgba(165, 108, 20, 0.20)';
    ctx.beginPath();
    ctx.arc(x, y + r * 0.08, r * 1.08, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TWO_PI);
    ctx.fill();

    var ig = ctx.createRadialGradient(x, y + r * 0.15, r * 0.08, x, y, r * 0.74);
    ig.addColorStop(0, '#3B82F6');
    ig.addColorStop(0.55, '#1D3E82');
    ig.addColorStop(1, '#0C162E');
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.72, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = '#090D18';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.44, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.beginPath();
    ctx.arc(x - r * 0.22, y - r * 0.24, r * 0.24, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = 'rgba(191, 219, 254, 0.75)';
    ctx.beginPath();
    ctx.arc(x + r * 0.20, y + r * 0.20, r * 0.10, 0, TWO_PI);
    ctx.fill();
  }

  // 三趾圆润灰棕小脚爪（三角龙 / 剑龙 / 甲龙 / 猛犸象通用）
  function drawDinoToenails(ctx, cx, y, footW, clawR, dir) {
    var d = dir || 1;
    var cg = ctx.createRadialGradient(cx, y - clawR * 0.3, clawR * 0.15, cx, y, clawR * 2.2);
    cg.addColorStop(0, '#8A7658');
    cg.addColorStop(0.55, '#5D4E39');
    cg.addColorStop(1, '#3A3022');
    ctx.fillStyle = cg;
    var offsets = [-0.28, 0.08, 0.42];
    for (var i = 0; i < 3; i++) {
      var tx = cx + d * offsets[i] * footW;
      var ty = y + (i === 1 ? clawR * 0.12 : 0);
      ctx.beginPath();
      ctx.ellipse(tx, ty, clawR * 0.92, clawR * 1.05, 0, 0, TWO_PI);
      ctx.fill();
    }
  }

  // 深灰棕哑光三趾鸭蹼脚（呆呆奶蛙 / 大笑奶蛙）
  function drawWebbedFoot(ctx, x, y, len, thick, angle, outDir) {
    var dir = outDir < 0 ? -1 : 1;
    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    ctx.scale(dir, 1);

    var fg = ctx.createLinearGradient(-len * 0.35, -thick, len * 0.95, thick * 0.8);
    fg.addColorStop(0, '#726449');
    fg.addColorStop(0.52, '#4E4432');
    fg.addColorStop(1, '#2D271C');
    ctx.fillStyle = fg;

    ctx.beginPath();
    ctx.moveTo(-len * 0.34, -thick * 0.52);
    ctx.quadraticCurveTo(len * 0.26, -thick * 0.72, len * 0.88, -thick * 0.10);
    ctx.quadraticCurveTo(len * 0.98, thick * 0.36, len * 0.62, thick * 0.54);
    ctx.lineTo(-len * 0.28, thick * 0.54);
    ctx.quadraticCurveTo(-len * 0.50, thick * 0.22, -len * 0.34, -thick * 0.52);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(26, 20, 12, 0.52)';
    ctx.lineWidth = Math.max(1.1, thick * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(len * 0.42, -thick * 0.10);
    ctx.lineTo(len * 0.80, -thick * 0.04);
    ctx.moveTo(len * 0.38, thick * 0.18);
    ctx.lineTo(len * 0.74, thick * 0.28);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 245, 200, 0.14)';
    ctx.beginPath();
    ctx.ellipse(len * 0.10, -thick * 0.22, len * 0.30, thick * 0.20, -0.1, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  // 深灰棕哑光多指手掌（大笑奶蛙捧腹 / 呆呆奶蛙小手）
  function drawNaiwaHand(ctx, x, y, size, angle, flipSign) {
    var fl = flipSign < 0 ? -1 : 1;
    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    ctx.scale(fl, 1);

    var hg = clayGrad(ctx, -size * 0.15, -size * 0.18, size * 1.15, PALETTE_HAND);
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.76, size * 0.62, 0, 0, TWO_PI);
    ctx.fill();

    var fingers = [
      { ox: size * 0.32, oy: -size * 0.42, tx: size * 0.94, ty: -size * 0.62, rad: size * 0.19 },
      { ox: size * 0.44, oy: -size * 0.14, tx: size * 1.16, ty: -size * 0.16, rad: size * 0.185 },
      { ox: size * 0.42, oy:  size * 0.16, tx: size * 1.12, ty:  size * 0.22, rad: size * 0.18 },
      { ox: size * 0.28, oy:  size * 0.40, tx: size * 0.90, ty:  size * 0.54, rad: size * 0.165 }
    ];
    for (var i = 0; i < fingers.length; i++) {
      var f = fingers[i];
      drawRoundedCapsule(ctx, f.ox, f.oy, f.tx, f.ty, f.rad, hg);
    }

    ctx.strokeStyle = 'rgba(24, 18, 12, 0.44)';
    ctx.lineWidth = Math.max(1.1, size * 0.09);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(size * 0.46, -size * 0.29);
    ctx.lineTo(size * 0.96, -size * 0.36);
    ctx.moveTo(size * 0.50,  size * 0.02);
    ctx.lineTo(size * 1.02,  size * 0.04);
    ctx.moveTo(size * 0.42,  size * 0.30);
    ctx.lineTo(size * 0.88,  size * 0.38);
    ctx.stroke();
    ctx.restore();
  }

  // 单片分层羽毛（始祖鸟翅膀 / 尾羽）
  function drawFeatherPlume(ctx, x, y, len, wid, angle, fill) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.48, -wid, len, -wid * 0.18);
    ctx.quadraticCurveTo(len * 1.05, 0, len, wid * 0.22);
    ctx.quadraticCurveTo(len * 0.48, wid, 0, 0);
    ctx.closePath();
    ctx.fill();

    // 柔细羽轴反光
    ctx.strokeStyle = 'rgba(255, 250, 215, 0.34)';
    ctx.lineWidth = Math.max(0.8, wid * 0.14);
    ctx.beginPath();
    ctx.moveTo(len * 0.08, 0);
    ctx.lineTo(len * 0.84, 0);
    ctx.stroke();
    ctx.restore();
  }

  /* ========================================================================
     2. 11 个软粘土角色高精度绘制函数（局部坐标系，中心 0,0，脚底约 +0.86r）
     ======================================================================== */

  // 1) 'daidai_frog' — 呆呆奶蛙（图 8 下排）
  function renderDaidaiFrog(ctx, r, movePhase) {
    var bodyFill = clayGrad(ctx, -r * 0.12, -r * 0.18, r * 1.25, PALETTE_CLAY);
    var legFill = clayGrad(ctx, 0, r * 0.45, r * 0.85, PALETTE_CLAY_DARK);
    var step = Math.sin(movePhase || 0) * r * 0.05;

    // 灰棕短脚掌（外八微展）
    drawWebbedFoot(ctx, -r * 0.30, r * 0.82 - Math.max(0, step), r * 0.28, r * 0.095, -0.06, -1);
    drawWebbedFoot(ctx,  r * 0.30, r * 0.82 - Math.max(0, -step), r * 0.28, r * 0.095,  0.06,  1);

    // 粗短黄腿
    drawTaperedLimb(ctx, -r * 0.24, r * 0.46, r * 0.145, -r * 0.28, r * 0.78 - Math.max(0, step), r * 0.11, legFill);
    drawTaperedLimb(ctx,  r * 0.24, r * 0.46, r * 0.145,  r * 0.28, r * 0.78 - Math.max(0, -step), r * 0.11, legFill);

    // 梨形直立奶黄粘土身躯（头身无缝一体）
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.90);
    ctx.bezierCurveTo(r * 0.34, -r * 0.90, r * 0.40, -r * 0.56, r * 0.48, -r * 0.28);
    ctx.bezierCurveTo(r * 0.72,  r * 0.04, r * 0.68,  r * 0.54, r * 0.36,  r * 0.64);
    ctx.bezierCurveTo(r * 0.14,  r * 0.70, -r * 0.14, r * 0.70, -r * 0.36, r * 0.64);
    ctx.bezierCurveTo(-r * 0.68, r * 0.54, -r * 0.72, r * 0.04, -r * 0.48, -r * 0.28);
    ctx.bezierCurveTo(-r * 0.40, -r * 0.56, -r * 0.34, -r * 0.90, 0, -r * 0.90);
    ctx.closePath();
    ctx.fill();

    // 淡淡奶油肚（柔和融进梨形肚皮）
    ctx.save();
    ctx.globalAlpha = 0.68;
    ctx.fillStyle = bellyGrad(ctx, 0, r * 0.14, r * 0.52);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.16, r * 0.44, r * 0.40, 0, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    // 垂落短手臂 + 灰棕小手掌
    var armSway = Math.sin(movePhase || 0) * r * 0.04;
    drawTaperedLimb(ctx, -r * 0.46, -r * 0.18, r * 0.135, -r * 0.66, r * 0.26 + armSway, r * 0.10, bodyFill);
    drawTaperedLimb(ctx,  r * 0.46, -r * 0.18, r * 0.135,  r * 0.66, r * 0.26 - armSway, r * 0.10, bodyFill);
    drawNaiwaHand(ctx, -r * 0.67, r * 0.30 + armSway, r * 0.105, 1.45, 1);
    drawNaiwaHand(ctx,  r * 0.67, r * 0.30 - armSway, r * 0.105, -1.45, -1);

    // 薄荷绿眼圈大眼（微微分立两侧，呆萌凝视）
    drawMintEye(ctx, -r * 0.21, -r * 0.58, r * 0.105, 0.1, 0);
    drawMintEye(ctx,  r * 0.21, -r * 0.58, r * 0.105, -0.1, 0);

    // 呆萌一字平嘴
    ctx.strokeStyle = '#32200E';
    ctx.lineWidth = Math.max(1.6, r * 0.036);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.13, -r * 0.40);
    ctx.lineTo( r * 0.13, -r * 0.40);
    ctx.stroke();

    // 额头与圆肚柔和粘土反光
    drawClayGloss(ctx, -r * 0.12, -r * 0.76, r * 0.14, r * 0.065, -0.22, 0.34);
    drawClayGloss(ctx, -r * 0.14, -r * 0.04, r * 0.16, r * 0.10, -0.35, 0.22);
  }

  // 2) 'milk_elephant' — 奶象 / 巨型奶象王（图 7，朝右 +1）
  function renderMilkElephant(ctx, r, movePhase) {
    var bodyFill = clayGrad(ctx, -r * 0.05, -r * 0.22, r * 1.25, PALETTE_MILK_ELEPHANT);
    var backLegFill = clayGrad(ctx, 0, r * 0.25, r * 0.9, PALETTE_MILK_ELEPHANT_DARK);
    var stride = Math.sin(movePhase || 0) * r * 0.07;

    // 细小下垂尾巴 + 尾端圆球
    var tailWag = Math.sin((movePhase || 0) * 1.2) * r * 0.05;
    ctx.strokeStyle = '#E0B550';
    ctx.lineWidth = Math.max(2.2, r * 0.075);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, -r * 0.02);
    ctx.quadraticCurveTo(-r * 0.92, r * 0.22, -r * 0.84 + tailWag, r * 0.52);
    ctx.stroke();
    ctx.fillStyle = clayGrad(ctx, -r * 0.84 + tailWag, r * 0.55, r * 0.14, PALETTE_MILK_ELEPHANT);
    ctx.beginPath();
    ctx.arc(-r * 0.84 + tailWag, r * 0.55, r * 0.085, 0, TWO_PI);
    ctx.fill();

    // 远侧两条柱腿
    drawRoundedCapsule(ctx, -r * 0.28, r * 0.26, -r * 0.28 - stride, r * 0.72, r * 0.18, backLegFill);
    drawRoundedCapsule(ctx,  r * 0.24, r * 0.26,  r * 0.24 + stride, r * 0.72, r * 0.18, backLegFill);

    // 远侧露出一丝薄荷绿眼角（图 7 立体感细节）
    ctx.fillStyle = '#84B87C';
    ctx.beginPath();
    ctx.ellipse(r * 0.76, -r * 0.14, r * 0.07, r * 0.11, 0.12, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#151815';
    ctx.beginPath();
    ctx.ellipse(r * 0.79, -r * 0.14, r * 0.04, r * 0.075, 0.12, 0, TWO_PI);
    ctx.fill();

    // 圆滚滚哑光淡黄小象身躯 + 圆润头颅（无缝一体）
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.moveTo(-r * 0.78, r * 0.24);
    ctx.bezierCurveTo(-r * 0.84, -r * 0.42, -r * 0.36, -r * 0.62, r * 0.08, -r * 0.62);
    ctx.bezierCurveTo( r * 0.48, -r * 0.62,  r * 0.76, -r * 0.38, r * 0.78,  r * 0.02);
    ctx.bezierCurveTo( r * 0.78,  r * 0.26,  r * 0.54,  r * 0.36, r * 0.34,  r * 0.34);
    ctx.bezierCurveTo( r * 0.12,  r * 0.38, -r * 0.18,  r * 0.38, -r * 0.44, r * 0.34);
    ctx.bezierCurveTo(-r * 0.68,  r * 0.36, -r * 0.78,  r * 0.32, -r * 0.78, r * 0.24);
    ctx.closePath();
    ctx.fill();

    // 近侧两条粗短柱腿（带底部微暗立体过渡）
    drawRoundedCapsule(ctx, -r * 0.50, r * 0.24, -r * 0.50 + stride, r * 0.76, r * 0.21, bodyFill);
    drawRoundedCapsule(ctx,  r * 0.06, r * 0.24,  r * 0.06 - stride, r * 0.76, r * 0.21, bodyFill);

    // 向前向下再向内卷曲的小象鼻（带柔和横纹）
    var trunkFill = clayGrad(ctx, r * 0.64, r * 0.24, r * 0.62, PALETTE_MILK_ELEPHANT);
    ctx.fillStyle = trunkFill;
    ctx.beginPath();
    ctx.moveTo(r * 0.50, -r * 0.02);
    ctx.bezierCurveTo(r * 0.76, -r * 0.06, r * 0.88, r * 0.24, r * 0.80, r * 0.58);
    ctx.bezierCurveTo(r * 0.74, r * 0.80, r * 0.42, r * 0.84, r * 0.38, r * 0.64);
    ctx.bezierCurveTo(r * 0.36, r * 0.54, r * 0.48, r * 0.50, r * 0.54, r * 0.58);
    ctx.bezierCurveTo(r * 0.58, r * 0.64, r * 0.64, r * 0.58, r * 0.62, r * 0.42);
    ctx.bezierCurveTo(r * 0.60, r * 0.24, r * 0.46, r * 0.14, r * 0.36, r * 0.18);
    ctx.closePath();
    ctx.fill();

    // 象鼻柔和褶皱
    ctx.strokeStyle = 'rgba(180, 134, 42, 0.34)';
    ctx.lineWidth = Math.max(1.2, r * 0.028);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.62, r * 0.18);
    ctx.quadraticCurveTo(r * 0.72, r * 0.19, r * 0.79, r * 0.15);
    ctx.moveTo(r * 0.63, r * 0.30);
    ctx.quadraticCurveTo(r * 0.72, r * 0.31, r * 0.78, r * 0.28);
    ctx.stroke();

    // 招牌超大圆扇耳（带柔和外翻厚耳缘 + 凹陷暖阴影）
    var earCx = -r * 0.06;
    var earCy = -r * 0.20;
    // 耳背投影
    ctx.fillStyle = 'rgba(170, 122, 34, 0.26)';
    ctx.beginPath();
    ctx.ellipse(earCx + r * 0.03, earCy + r * 0.08, r * 0.36, r * 0.45, -0.18, 0, TWO_PI);
    ctx.fill();

    // 外耳厚实扇面
    ctx.fillStyle = clayGrad(ctx, earCx - r * 0.08, earCy - r * 0.12, r * 0.56, PALETTE_MILK_ELEPHANT);
    ctx.beginPath();
    ctx.ellipse(earCx, earCy, r * 0.36, r * 0.45, -0.18, 0, TWO_PI);
    ctx.fill();

    // 内耳温和凹面渐变
    var innerEarG = ctx.createRadialGradient(earCx + r * 0.08, earCy + r * 0.06, r * 0.04, earCx, earCy, r * 0.36);
    innerEarG.addColorStop(0, '#E2B450');
    innerEarG.addColorStop(0.65, '#F4D47A');
    innerEarG.addColorStop(1, 'rgba(252, 232, 150, 0)');
    ctx.fillStyle = innerEarG;
    ctx.beginPath();
    ctx.ellipse(earCx + r * 0.02, earCy + r * 0.02, r * 0.26, r * 0.34, -0.18, 0, TWO_PI);
    ctx.fill();

    // 耳缘顶光
    drawClayGloss(ctx, earCx - r * 0.06, earCy - r * 0.32, r * 0.16, r * 0.06, -0.25, 0.40);

    // 薄荷绿眼圈黑瞳
    drawMintEye(ctx, r * 0.46, -r * 0.14, r * 0.13, 0.08, 0.04);

    // 圆背哑光高光
    drawClayGloss(ctx, -r * 0.42, -r * 0.36, r * 0.22, r * 0.10, -0.35, 0.34);
  }

  // 3) 'triceratops' — 奶蛙三角龙（图 6，朝右 +1）
  function renderTriceratops(ctx, r, movePhase) {
    var bodyFill = clayGrad(ctx, -r * 0.10, -r * 0.12, r * 1.18, PALETTE_CLAY);
    var darkFill = clayGrad(ctx, 0, r * 0.22, r * 0.92, PALETTE_CLAY_DARK);
    var stride = Math.sin(movePhase || 0) * r * 0.09;

    // 远侧前后腿
    drawTaperedLimb(ctx, -r * 0.40, r * 0.24, r * 0.17, -r * 0.42 - stride, r * 0.72, r * 0.14, darkFill);
    drawTaperedLimb(ctx,  r * 0.16, r * 0.26, r * 0.17,  r * 0.18 + stride, r * 0.72, r * 0.14, darkFill);
    drawDinoToenails(ctx, -r * 0.40 - stride, r * 0.78, r * 0.26, r * 0.052, 1);
    drawDinoToenails(ctx,  r * 0.20 + stride, r * 0.78, r * 0.26, r * 0.052, 1);

    // 短粗下垂奶黄尾
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.moveTo(-r * 0.56, r * 0.06);
    ctx.quadraticCurveTo(-r * 0.88, r * 0.34, -r * 1.04, r * 0.54);
    ctx.quadraticCurveTo(-r * 0.82, r * 0.62, -r * 0.54, r * 0.42);
    ctx.closePath();
    ctx.fill();

    // 肥圆四足身躯
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.ellipse(-r * 0.14, r * 0.10, r * 0.64, r * 0.46, -0.06, 0, TWO_PI);
    ctx.fill();

    // 乳白大肚皮
    ctx.fillStyle = bellyGrad(ctx, r * 0.02, r * 0.26, r * 0.56);
    ctx.beginPath();
    ctx.ellipse(-r * 0.02, r * 0.26, r * 0.50, r * 0.32, 0.08, 0, TWO_PI);
    ctx.fill();

    // 近侧前后腿 + 灰棕三趾爪
    drawTaperedLimb(ctx, -r * 0.52, r * 0.22, r * 0.20, -r * 0.52 + stride, r * 0.74, r * 0.16, bodyFill);
    drawTaperedLimb(ctx,  r * 0.02, r * 0.24, r * 0.20,  r * 0.00 - stride, r * 0.76, r * 0.16, bodyFill);
    drawDinoToenails(ctx, -r * 0.50 + stride, r * 0.82, r * 0.28, r * 0.058, 1);
    drawDinoToenails(ctx,  r * 0.02 - stride, r * 0.84, r * 0.28, r * 0.058, 1);

    // 标志性锯齿扇形头盾（位于头部后上方）
    ctx.save();
    ctx.translate(r * 0.18, -r * 0.28);
    var frillFill = clayGrad(ctx, -r * 0.06, -r * 0.08, r * 0.64, PALETTE_CLAY);
    ctx.fillStyle = frillFill;
    ctx.beginPath();
    var spikes = 8;
    var startA = -Math.PI * 1.15;
    var endA = Math.PI * 0.32;
    ctx.moveTo(0, r * 0.18);
    for (var s = 0; s <= spikes; s++) {
      var t = s / spikes;
      var a = lerp(startA, endA, t);
      var midA = lerp(startA, endA, (s + 0.5) / spikes);
      var outerR = r * (0.50 + Math.sin(t * Math.PI) * 0.12);
      var innerR = r * (0.39 + Math.sin(t * Math.PI) * 0.09);
      ctx.lineTo(Math.cos(a) * outerR, Math.sin(a) * outerR);
      if (s < spikes) {
        ctx.quadraticCurveTo(
          Math.cos(midA) * innerR, Math.sin(midA) * innerR,
          Math.cos(lerp(startA, endA, (s + 1) / spikes)) * outerR,
          Math.sin(lerp(startA, endA, (s + 1) / spikes)) * outerR
        );
      }
    }
    ctx.closePath();
    ctx.fill();

    // 头盾浅放射纹理
    ctx.strokeStyle = 'rgba(205, 132, 22, 0.26)';
    ctx.lineWidth = Math.max(1.2, r * 0.024);
    for (var ri = 1; ri < spikes; ri++) {
      var ra = lerp(startA, endA, ri / spikes);
      ctx.beginPath();
      ctx.moveTo(Math.cos(ra) * r * 0.12, Math.sin(ra) * r * 0.12);
      ctx.lineTo(Math.cos(ra) * r * 0.42, Math.sin(ra) * r * 0.42);
      ctx.stroke();
    }
    ctx.restore();

    // 远侧额头象牙长角（先画在头后）
    var hornFill = clayGrad(ctx, r * 0.56, -r * 0.62, r * 0.45, PALETTE_IVORY);
    ctx.fillStyle = hornFill;
    ctx.beginPath();
    ctx.moveTo(r * 0.50, -r * 0.36);
    ctx.quadraticCurveTo(r * 0.72, -r * 0.56, r * 0.90, -r * 0.74);
    ctx.quadraticCurveTo(r * 0.66, -r * 0.40, r * 0.58, -r * 0.24);
    ctx.closePath();
    ctx.fill();

    // 圆润奶蛙三角龙头吻
    ctx.fillStyle = clayGrad(ctx, r * 0.46, -r * 0.24, r * 0.52, PALETTE_CLAY);
    ctx.beginPath();
    ctx.ellipse(r * 0.48, -r * 0.18, r * 0.38, r * 0.26, 0.06, 0, TWO_PI);
    ctx.fill();

    // 鼻尖象牙短角
    ctx.fillStyle = clayGrad(ctx, r * 0.80, -r * 0.34, r * 0.18, PALETTE_IVORY);
    ctx.beginPath();
    ctx.moveTo(r * 0.72, -r * 0.24);
    ctx.quadraticCurveTo(r * 0.80, -r * 0.44, r * 0.88, -r * 0.38);
    ctx.quadraticCurveTo(r * 0.86, -r * 0.22, r * 0.80, -r * 0.18);
    ctx.closePath();
    ctx.fill();

    // 近侧额头象牙长角
    ctx.fillStyle = clayGrad(ctx, r * 0.44, -r * 0.60, r * 0.48, PALETTE_IVORY);
    ctx.beginPath();
    ctx.moveTo(r * 0.34, -r * 0.34);
    ctx.quadraticCurveTo(r * 0.50, -r * 0.58, r * 0.62, -r * 0.82);
    ctx.quadraticCurveTo(r * 0.52, -r * 0.44, r * 0.48, -r * 0.24);
    ctx.closePath();
    ctx.fill();

    // 薄荷绿眼圈 + 鼻孔 + 平静嘴线
    drawMintEye(ctx, r * 0.42, -r * 0.24, r * 0.105, 0.1, 0);
    ctx.fillStyle = '#3B260E';
    ctx.beginPath();
    ctx.arc(r * 0.76, -r * 0.16, r * 0.022, 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = '#35220C';
    ctx.lineWidth = Math.max(1.5, r * 0.032);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.54, -r * 0.05);
    ctx.quadraticCurveTo(r * 0.72, -r * 0.06, r * 0.85, -r * 0.03);
    ctx.stroke();

    drawClayGloss(ctx, -r * 0.20, -r * 0.14, r * 0.20, r * 0.08, -0.15, 0.28);
  }

  // 4) 'pterosaur' — 奶蛙翼龙（图 5，朝右 +1，带振翅动画）
  function renderPterosaur(ctx, r, movePhase) {
    var flap = Math.sin(movePhase || 0);
    var bodyFill = clayGrad(ctx, 0, -r * 0.06, r * 0.92, PALETTE_CLAY);
    var farMembrane = clayGrad(ctx, r * 0.2, -r * 0.45, r * 0.95, {
      hi: '#F6DBAA', mid: '#E3B978', warm: '#C69250', deep: '#9D6C34'
    });
    var nearMembrane = clayGrad(ctx, -r * 0.35, -r * 0.25, r * 1.10, PALETTE_WING_MEMBRANE);

    // 1) 远侧翅膀（随 flap 上下挥动）
    var farWristX = r * (0.28 + flap * 0.06);
    var farWristY = -r * (0.26 + flap * 0.26);
    var farTipX = r * (0.88 - flap * 0.06);
    var farTipY = -r * (0.14 + flap * 0.42);

    ctx.fillStyle = farMembrane;
    ctx.beginPath();
    ctx.moveTo(r * 0.04, -r * 0.08);
    ctx.lineTo(farWristX, farWristY);
    ctx.quadraticCurveTo(lerp(farWristX, farTipX, 0.55), farTipY - r * 0.10, farTipX, farTipY);
    ctx.quadraticCurveTo(lerp(farTipX, r * 0.18, 0.42), lerp(farTipY, r * 0.18, 0.52), r * 0.36, r * 0.16);
    ctx.quadraticCurveTo(r * 0.18, r * 0.08, r * 0.04, r * 0.18);
    ctx.closePath();
    ctx.fill();
    drawTaperedLimb(ctx, r * 0.02, -r * 0.08, r * 0.08, farWristX, farWristY, r * 0.065, PALETTE_CLAY_DARK.mid);
    drawTaperedLimb(ctx, farWristX, farWristY, r * 0.06, farTipX, farTipY, r * 0.032, PALETTE_CLAY_DARK.mid);

    // 2) 小脚爪（身躯后下方）
    var footFill = clayGrad(ctx, -r * 0.28, r * 0.52, r * 0.32, PALETTE_CLAY);
    drawTaperedLimb(ctx, -r * 0.14, r * 0.36, r * 0.10, -r * 0.34, r * 0.56, r * 0.075, footFill);
    drawTaperedLimb(ctx,  r * 0.04, r * 0.40, r * 0.10, -r * 0.10, r * 0.64, r * 0.075, footFill);
    ctx.fillStyle = '#4E3B25';
    for (var fi = 0; fi < 2; fi++) {
      var fx = fi === 0 ? -r * 0.38 : -r * 0.13;
      var fy = fi === 0 ? r * 0.59 : r * 0.68;
      ctx.beginPath();
      ctx.ellipse(fx, fy, r * 0.06, r * 0.035, 0.5, 0, TWO_PI);
      ctx.ellipse(fx - r * 0.05, fy + r * 0.04, r * 0.055, r * 0.032, 0.8, 0, TWO_PI);
      ctx.fill();
    }

    // 3) 流线奶黄身体 + 饱满奶油胸腹
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.14, r * 0.36, r * 0.42, -0.36, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = bellyGrad(ctx, r * 0.06, r * 0.18, r * 0.40);
    ctx.beginPath();
    ctx.ellipse(r * 0.05, r * 0.18, r * 0.29, r * 0.34, -0.32, 0, TWO_PI);
    ctx.fill();

    // 4) 修长颈部 + 尖向后头冠 + 尖喙（图 5 招牌轮廓）
    drawTaperedLimb(ctx, r * 0.10, -r * 0.08, r * 0.16, r * 0.34, -r * 0.38, r * 0.13, bodyFill);

    ctx.fillStyle = clayGrad(ctx, r * 0.38, -r * 0.46, r * 0.65, PALETTE_CLAY);
    ctx.beginPath();
    // 尖向后头冠
    ctx.moveTo(-r * 0.04, -r * 0.80);
    ctx.quadraticCurveTo(r * 0.24, -r * 0.74, r * 0.50, -r * 0.54);
    // 尖长嘴喙向前上方伸出
    ctx.quadraticCurveTo(r * 0.76, -r * 0.42, r * 1.04, -r * 0.30);
    ctx.quadraticCurveTo(r * 0.72, -r * 0.26, r * 0.40, -r * 0.28);
    ctx.quadraticCurveTo(r * 0.22, -r * 0.40, r * 0.20, -r * 0.56);
    ctx.quadraticCurveTo(r * 0.12, -r * 0.68, -r * 0.04, -r * 0.80);
    ctx.closePath();
    ctx.fill();

    // 嘴线 + 薄荷绿眼圈
    ctx.strokeStyle = '#311E0C';
    ctx.lineWidth = Math.max(1.4, r * 0.028);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.44, -r * 0.34);
    ctx.lineTo(r * 0.99, -r * 0.31);
    ctx.stroke();
    drawMintEye(ctx, r * 0.36, -r * 0.50, r * 0.10, 0.12, 0);

    // 5) 近侧舒展蝙蝠翼膜 + 翼尖/腕部两根深棕小爪
    var wristX = -r * (0.42 - flap * 0.05);
    var wristY = -r * (0.36 - flap * 0.28);
    var tipX = -r * (1.06 - Math.abs(flap) * 0.08);
    var tipY = -r * (0.46 - flap * 0.52);
    var midScallopX = -r * 0.76;
    var midScallopY = r * (0.04 + flap * 0.24);
    var innerScallopX = -r * 0.38;
    var innerScallopY = r * (0.24 + flap * 0.12);

    ctx.fillStyle = nearMembrane;
    ctx.beginPath();
    ctx.moveTo(-r * 0.10, -r * 0.04);
    ctx.lineTo(wristX, wristY);
    ctx.quadraticCurveTo(lerp(wristX, tipX, 0.5), lerp(wristY, tipY, 0.5) - r * 0.10, tipX, tipY);
    ctx.quadraticCurveTo(midScallopX - r * 0.06, midScallopY - r * 0.12, midScallopX, midScallopY);
    ctx.quadraticCurveTo(lerp(midScallopX, innerScallopX, 0.5), midScallopY - r * 0.02, innerScallopX, innerScallopY);
    ctx.quadraticCurveTo(-r * 0.26, r * 0.18, -r * 0.18, r * 0.28);
    ctx.closePath();
    ctx.fill();

    // 翼膜柔和骨纹
    ctx.strokeStyle = 'rgba(196, 138, 66, 0.32)';
    ctx.lineWidth = Math.max(1.1, r * 0.022);
    ctx.beginPath();
    ctx.moveTo(wristX, wristY);
    ctx.lineTo(midScallopX, midScallopY);
    ctx.moveTo(wristX, wristY);
    ctx.lineTo(innerScallopX, innerScallopY);
    ctx.stroke();

    // 翼前缘金色翼骨
    drawTaperedLimb(ctx, -r * 0.08, -r * 0.02, r * 0.105, wristX, wristY, r * 0.075, bodyFill);
    drawTaperedLimb(ctx, wristX, wristY, r * 0.07, tipX, tipY, r * 0.035, bodyFill);

    // 翼腕两根深棕弯小爪
    ctx.strokeStyle = '#5B4226';
    ctx.lineWidth = Math.max(2.0, r * 0.055);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(wristX + r * 0.03, wristY - r * 0.04);
    ctx.quadraticCurveTo(wristX - r * 0.02, wristY - r * 0.18, wristX - r * 0.10, wristY - r * 0.17);
    ctx.moveTo(wristX - r * 0.04, wristY - r * 0.02);
    ctx.quadraticCurveTo(wristX - r * 0.12, wristY - r * 0.14, wristX - r * 0.18, wristY - r * 0.11);
    ctx.stroke();

    drawClayGloss(ctx, r * 0.24, -r * 0.62, r * 0.14, r * 0.05, -0.35, 0.30);
  }

  // 5) 'stegosaurus' — 奶蛙剑龙（图 4，朝右 +1）
  function renderStegosaurus(ctx, r, movePhase) {
    var bodyFill = clayGrad(ctx, -r * 0.08, -r * 0.05, r * 1.15, PALETTE_CLAY);
    var darkFill = clayGrad(ctx, 0, r * 0.25, r * 0.90, PALETTE_CLAY_DARK);
    var stride = Math.sin(movePhase || 0) * r * 0.09;

    // 1) 后排深琥珀水滴形背板（立体交错）
    var backPlates = [
      { x:  r * 0.32, y: -r * 0.24, w: r * 0.16, h: r * 0.28, a:  0.22 },
      { x:  r * 0.10, y: -r * 0.38, w: r * 0.21, h: r * 0.42, a:  0.06 },
      { x: -r * 0.18, y: -r * 0.34, w: r * 0.20, h: r * 0.38, a: -0.14 },
      { x: -r * 0.46, y: -r * 0.16, w: r * 0.15, h: r * 0.26, a: -0.38 }
    ];
    for (var bi = 0; bi < backPlates.length; bi++) {
      var bp = backPlates[bi];
      ctx.save();
      ctx.translate(bp.x, bp.y);
      ctx.rotate(bp.a);
      ctx.fillStyle = clayGrad(ctx, 0, -bp.h * 0.3, bp.h, PALETTE_CLAY_DARK);
      ctx.beginPath();
      ctx.moveTo(0, -bp.h);
      ctx.bezierCurveTo(bp.w, -bp.h * 0.45, bp.w * 0.9, bp.h * 0.15, 0, bp.h * 0.22);
      ctx.bezierCurveTo(-bp.w * 0.9, bp.h * 0.15, -bp.w, -bp.h * 0.45, 0, -bp.h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2) 前排亮金水滴形背板
    var frontPlates = [
      { x:  r * 0.22, y: -r * 0.26, w: r * 0.18, h: r * 0.34, a:  0.14 },
      { x: -r * 0.02, y: -r * 0.36, w: r * 0.23, h: r * 0.48, a: -0.04 },
      { x: -r * 0.30, y: -r * 0.28, w: r * 0.20, h: r * 0.38, a: -0.24 },
      { x: -r * 0.56, y: -r * 0.08, w: r * 0.15, h: r * 0.25, a: -0.46 },
      { x: -r * 0.74, y:  r * 0.10, w: r * 0.10, h: r * 0.16, a: -0.58 }
    ];
    for (var fi = 0; fi < frontPlates.length; fi++) {
      var fp = frontPlates[fi];
      ctx.save();
      ctx.translate(fp.x, fp.y);
      ctx.rotate(fp.a);
      ctx.fillStyle = clayGrad(ctx, -fp.w * 0.2, -fp.h * 0.4, fp.h * 1.05, PALETTE_CLAY);
      ctx.beginPath();
      ctx.moveTo(0, -fp.h);
      ctx.bezierCurveTo(fp.w, -fp.h * 0.45, fp.w * 0.92, fp.h * 0.18, 0, fp.h * 0.24);
      ctx.bezierCurveTo(-fp.w * 0.92, fp.h * 0.18, -fp.w, -fp.h * 0.45, 0, -fp.h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 3) 尾巴末端 4 根尖锐尾刺（画在尾巴衔接处）
    var spikeFill = clayGrad(ctx, -r * 0.95, -r * 0.05, r * 0.42, PALETTE_IVORY);
    var tailSpikes = [
      { bx: -r * 0.80, by: r * 0.16, tx: -r * 0.74, ty: -r * 0.14 },
      { bx: -r * 0.88, by: r * 0.18, tx: -r * 0.96, ty: -r * 0.12 },
      { bx: -r * 0.94, by: r * 0.22, tx: -r * 1.12, ty:  r * 0.00 },
      { bx: -r * 0.98, by: r * 0.26, tx: -r * 1.16, ty:  r * 0.16 }
    ];
    for (var si = 0; si < tailSpikes.length; si++) {
      var sp = tailSpikes[si];
      drawTaperedLimb(ctx, sp.bx, sp.by, r * 0.048, sp.tx, sp.ty, r * 0.014, spikeFill);
    }

    // 4) 远侧双腿
    drawTaperedLimb(ctx, -r * 0.36, r * 0.28, r * 0.16, -r * 0.38 - stride, r * 0.72, r * 0.13, darkFill);
    drawTaperedLimb(ctx,  r * 0.20, r * 0.28, r * 0.16,  r * 0.22 + stride, r * 0.72, r * 0.13, darkFill);
    drawDinoToenails(ctx, -r * 0.36 - stride, r * 0.78, r * 0.24, r * 0.048, 1);
    drawDinoToenails(ctx,  r * 0.24 + stride, r * 0.78, r * 0.24, r * 0.048, 1);

    // 5) 长尾 + 圆润奶黄身躯
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.moveTo(-r * 0.44, -r * 0.02);
    ctx.quadraticCurveTo(-r * 0.80, r * 0.16, -r * 1.14, r * 0.22);
    ctx.quadraticCurveTo(-r * 0.82, r * 0.42, -r * 0.40, r * 0.42);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(-r * 0.08, r * 0.12, r * 0.62, r * 0.44, -0.04, 0, TWO_PI);
    ctx.fill();

    // 奶油腹
    ctx.fillStyle = bellyGrad(ctx, r * 0.06, r * 0.26, r * 0.56);
    ctx.beginPath();
    ctx.ellipse(r * 0.04, r * 0.26, r * 0.48, r * 0.30, 0.10, 0, TWO_PI);
    ctx.fill();

    // 6) 近侧双腿 + 灰棕三趾爪
    drawTaperedLimb(ctx, -r * 0.46, r * 0.24, r * 0.18, -r * 0.48 + stride, r * 0.75, r * 0.145, bodyFill);
    drawTaperedLimb(ctx,  r * 0.08, r * 0.26, r * 0.18,  r * 0.06 - stride, r * 0.76, r * 0.145, bodyFill);
    drawDinoToenails(ctx, -r * 0.46 + stride, r * 0.82, r * 0.26, r * 0.055, 1);
    drawDinoToenails(ctx,  r * 0.08 - stride, r * 0.84, r * 0.26, r * 0.055, 1);

    // 7) 颈部与呆萌奶蛙剑龙小头
    drawTaperedLimb(ctx, r * 0.36, r * 0.02, r * 0.20, r * 0.62, -r * 0.16, r * 0.16, bodyFill);
    ctx.fillStyle = clayGrad(ctx, r * 0.66, -r * 0.22, r * 0.36, PALETTE_CLAY);
    ctx.beginPath();
    ctx.ellipse(r * 0.68, -r * 0.18, r * 0.28, r * 0.19, 0.04, 0, TWO_PI);
    ctx.fill();

    drawMintEye(ctx, r * 0.62, -r * 0.23, r * 0.088, 0.12, 0);
    ctx.fillStyle = '#3B260E';
    ctx.beginPath();
    ctx.arc(r * 0.88, -r * 0.18, r * 0.018, 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = '#34200C';
    ctx.lineWidth = Math.max(1.4, r * 0.028);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.70, -r * 0.08);
    ctx.lineTo(r * 0.94, -r * 0.08);
    ctx.stroke();

    drawClayGloss(ctx, -r * 0.10, -r * 0.14, r * 0.22, r * 0.08, -0.06, 0.28);
  }

  // 6) 'ankylosaurus' — 奶蛙甲龙（图 3，朝右 +1）
  function renderAnkylosaurus(ctx, r, movePhase) {
    var bodyFill = clayGrad(ctx, -r * 0.06, 0, r * 1.15, PALETTE_CLAY);
    var darkFill = clayGrad(ctx, 0, r * 0.28, r * 0.90, PALETTE_CLAY_DARK);
    var stride = Math.sin(movePhase || 0) * r * 0.08;
    var tailSwing = Math.sin((movePhase || 0) * 1.1) * r * 0.06;

    // 1) 粗壮上翘尾巴 + 招牌四瓣大尾锤
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.moveTo(-r * 0.44, r * 0.04);
    ctx.quadraticCurveTo(-r * 0.84, r * 0.16, -r * 0.92, -r * 0.22 + tailSwing);
    ctx.quadraticCurveTo(-r * 0.80, -r * 0.26 + tailSwing, -r * 0.76, -r * 0.02 + tailSwing * 0.5);
    ctx.quadraticCurveTo(-r * 0.68, r * 0.34, -r * 0.38, r * 0.36);
    ctx.closePath();
    ctx.fill();

    // 尾脊小凸起
    ctx.fillStyle = '#F6BC34';
    for (var tb = 0; tb < 3; tb++) {
      var bx = -r * (0.64 + tb * 0.10);
      var by = r * (0.04 - tb * 0.08) + tailSwing * (tb * 0.3);
      ctx.beginPath();
      ctx.arc(bx, by, r * 0.048, 0, TWO_PI);
      ctx.fill();
    }

    // 招牌四瓣大尾锤（4 颗饱满圆润软粘土球瓣拼合成锤头）
    var clubX = -r * 0.94;
    var clubY = -r * 0.32 + tailSwing;
    var lobes = [
      { dx: -r * 0.10, dy: -r * 0.10, rx: r * 0.17, ry: r * 0.15 },
      { dx:  r * 0.10, dy: -r * 0.08, rx: r * 0.16, ry: r * 0.14 },
      { dx: -r * 0.11, dy:  r * 0.09, rx: r * 0.16, ry: r * 0.14 },
      { dx:  r * 0.08, dy:  r * 0.10, rx: r * 0.17, ry: r * 0.15 }
    ];
    for (var li = 0; li < lobes.length; li++) {
      var lb = lobes[li];
      ctx.fillStyle = clayGrad(ctx, clubX + lb.dx, clubY + lb.dy, lb.rx * 1.4, PALETTE_CLAY);
      ctx.beginPath();
      ctx.ellipse(clubX + lb.dx, clubY + lb.dy, lb.rx, lb.ry, 0.2, 0, TWO_PI);
      ctx.fill();
    }

    // 2) 远侧双腿
    drawTaperedLimb(ctx, -r * 0.36, r * 0.28, r * 0.16, -r * 0.38 - stride, r * 0.72, r * 0.135, darkFill);
    drawTaperedLimb(ctx,  r * 0.24, r * 0.28, r * 0.16,  r * 0.24 + stride, r * 0.72, r * 0.135, darkFill);
    drawDinoToenails(ctx, -r * 0.36 - stride, r * 0.78, r * 0.24, r * 0.048, 1);
    drawDinoToenails(ctx,  r * 0.26 + stride, r * 0.78, r * 0.24, r * 0.048, 1);

    // 3) 宽厚奶黄身躯 + 奶油腹
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.ellipse(-r * 0.06, r * 0.16, r * 0.62, r * 0.36, 0, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = bellyGrad(ctx, r * 0.04, r * 0.28, r * 0.56);
    ctx.beginPath();
    ctx.ellipse(r * 0.02, r * 0.28, r * 0.50, r * 0.25, 0.06, 0, TWO_PI);
    ctx.fill();

    // 4) 近侧粗壮四足 + 灰棕三趾爪
    drawTaperedLimb(ctx, -r * 0.44, r * 0.24, r * 0.19, -r * 0.46 + stride, r * 0.74, r * 0.155, bodyFill);
    drawTaperedLimb(ctx,  r * 0.10, r * 0.26, r * 0.19,  r * 0.08 - stride, r * 0.76, r * 0.155, bodyFill);
    drawDinoToenails(ctx, -r * 0.44 + stride, r * 0.82, r * 0.27, r * 0.056, 1);
    drawDinoToenails(ctx,  r * 0.10 - stride, r * 0.84, r * 0.27, r * 0.056, 1);

    // 5) 整个背部厚重盾甲 + 成排半球形圆凸起（图 3 招牌特征）
    var shellCx = -r * 0.08;
    var shellCy = -r * 0.06;
    // 盾甲底缘阴影
    ctx.fillStyle = 'rgba(155, 92, 12, 0.34)';
    ctx.beginPath();
    ctx.ellipse(shellCx, shellCy + r * 0.11, r * 0.60, r * 0.28, -0.02, 0, TWO_PI);
    ctx.fill();

    // 盾甲主体弧壳
    ctx.fillStyle = clayGrad(ctx, shellCx, shellCy - r * 0.14, r * 0.72, PALETTE_CLAY);
    ctx.beginPath();
    ctx.moveTo(shellCx - r * 0.60, shellCy + r * 0.08);
    ctx.bezierCurveTo(shellCx - r * 0.56, shellCy - r * 0.46, shellCx + r * 0.56, shellCy - r * 0.46, shellCx + r * 0.58, shellCy + r * 0.08);
    ctx.quadraticCurveTo(shellCx, shellCy + r * 0.22, shellCx - r * 0.60, shellCy + r * 0.08);
    ctx.closePath();
    ctx.fill();

    // 盾甲下沿圆润锯齿凸边
    for (var ei = -4; ei <= 4; ei++) {
      var ex = shellCx + ei * r * 0.132;
      var ey = shellCy + r * 0.09 + (1 - Math.abs(ei) / 5) * r * 0.04;
      ctx.fillStyle = clayGrad(ctx, ex, ey - r * 0.02, r * 0.10, PALETTE_CLAY);
      ctx.beginPath();
      ctx.arc(ex, ey, r * 0.072, 0, TWO_PI);
      ctx.fill();
    }

    // 背甲表面多层立体半球形圆凸起
    var studs = [
      // 顶排
      { x: -0.34, y: -0.33, rx: 0.075, ry: 0.062 },
      { x: -0.16, y: -0.37, rx: 0.085, ry: 0.068 },
      { x:  0.04, y: -0.37, rx: 0.085, ry: 0.068 },
      { x:  0.22, y: -0.32, rx: 0.075, ry: 0.060 },
      // 中排
      { x: -0.44, y: -0.18, rx: 0.082, ry: 0.064 },
      { x: -0.24, y: -0.21, rx: 0.095, ry: 0.072 },
      { x: -0.04, y: -0.22, rx: 0.100, ry: 0.075 },
      { x:  0.17, y: -0.20, rx: 0.092, ry: 0.070 },
      { x:  0.34, y: -0.14, rx: 0.078, ry: 0.062 },
      // 下排
      { x: -0.32, y: -0.06, rx: 0.088, ry: 0.064 },
      { x: -0.10, y: -0.07, rx: 0.096, ry: 0.068 },
      { x:  0.12, y: -0.06, rx: 0.092, ry: 0.066 }
    ];
    for (var sti = 0; sti < studs.length; sti++) {
      var st = studs[sti];
      var sx = st.x * r;
      var sy = st.y * r;
      ctx.fillStyle = 'rgba(165, 96, 12, 0.28)';
      ctx.beginPath();
      ctx.ellipse(sx, sy + r * 0.025, st.rx * r * 1.05, st.ry * r * 0.92, 0, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = clayGrad(ctx, sx - r * 0.02, sy - r * 0.03, st.rx * r * 1.45, PALETTE_CLAY);
      ctx.beginPath();
      ctx.ellipse(sx, sy, st.rx * r, st.ry * r, 0, 0, TWO_PI);
      ctx.fill();
    }

    // 6) 甲龙圆润小头 + 头顶小凸起
    drawTaperedLimb(ctx, r * 0.42, r * 0.04, r * 0.18, r * 0.64, -r * 0.12, r * 0.16, bodyFill);
    // 头后小骨刺
    ctx.fillStyle = '#F5BA32';
    ctx.beginPath();
    ctx.arc(r * 0.56, -r * 0.30, r * 0.055, 0, TWO_PI);
    ctx.arc(r * 0.68, -r * 0.31, r * 0.048, 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = clayGrad(ctx, r * 0.70, -r * 0.18, r * 0.36, PALETTE_CLAY);
    ctx.beginPath();
    ctx.ellipse(r * 0.72, -r * 0.14, r * 0.28, r * 0.19, 0.04, 0, TWO_PI);
    ctx.fill();

    drawMintEye(ctx, r * 0.65, -r * 0.20, r * 0.09, 0.1, 0);
    ctx.fillStyle = '#3B260E';
    ctx.beginPath();
    ctx.arc(r * 0.92, -r * 0.14, r * 0.018, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#34200C';
    ctx.lineWidth = Math.max(1.4, r * 0.028);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.73, -r * 0.04);
    ctx.lineTo(r * 0.97, -r * 0.04);
    ctx.stroke();
  }

  // 7) 'archaeopteryx' — 奶蛙始祖鸟（图 1，朝右 +1，带扑翼摆尾动画）
  function renderArchaeopteryx(ctx, r, movePhase) {
    var flap = Math.sin(movePhase || 0);
    var tailWag = Math.sin((movePhase || 0) * 1.3) * 0.10;
    var bodyFill = clayGrad(ctx, r * 0.05, -r * 0.05, r * 0.98, PALETTE_CLAY);
    var featherLight = '#FFE678';
    var featherMid = '#F8BE36';
    var featherDeep = '#DC8F18';

    // 1) 展开的羽尾（分层羽毛，随摆尾动画微晃）
    ctx.save();
    ctx.translate(-r * 0.18, r * 0.22);
    ctx.rotate(tailWag);
    for (var ti = 0; ti < 6; ti++) {
      var ta = 2.45 + ti * 0.085;
      var tLen = r * (0.72 + (ti === 2 || ti === 3 ? 0.14 : 0));
      drawFeatherPlume(ctx, 0, 0, tLen, r * 0.082, ta, ti % 2 === 0 ? featherMid : featherLight);
    }
    ctx.restore();

    // 2) 细长鸟腿 + 黄爪配深棕尖指甲
    var step = Math.sin(movePhase || 0) * r * 0.06;
    var legC = '#E3A426';
    // 远腿
    drawTaperedLimb(ctx, -r * 0.02, r * 0.40, r * 0.068, -r * 0.12 - step * 0.5, r * 0.74, r * 0.042, '#C88918');
    // 近腿
    drawTaperedLimb(ctx,  r * 0.12, r * 0.42, r * 0.072,  r * 0.06 + step * 0.5, r * 0.78, r * 0.045, legC);

    // 三趾鸟足 + 深棕尖爪
    var feet = [
      { fx: -r * 0.12 - step * 0.5, fy: r * 0.74, col: '#C88918' },
      { fx:  r * 0.06 + step * 0.5, fy: r * 0.78, col: legC }
    ];
    for (var fi = 0; fi < feet.length; fi++) {
      var ft = feet[fi];
      var toes = [
        { dx:  r * 0.22, dy:  r * 0.04 },
        { dx:  r * 0.16, dy:  r * 0.09 },
        { dx:  r * 0.07, dy:  r * 0.08 },
        { dx: -r * 0.10, dy:  r * 0.05 }
      ];
      for (var tti = 0; tti < toes.length; tti++) {
        var to = toes[tti];
        drawTaperedLimb(ctx, ft.fx, ft.fy, r * 0.032, ft.fx + to.dx, ft.fy + to.dy, r * 0.018, ft.col);
        ctx.fillStyle = '#4B361F';
        ctx.beginPath();
        ctx.moveTo(ft.fx + to.dx, ft.fy + to.dy - r * 0.016);
        ctx.lineTo(ft.fx + to.dx + (to.dx > 0 ? r * 0.065 : -r * 0.05), ft.fy + to.dy + r * 0.026);
        ctx.lineTo(ft.fx + to.dx, ft.fy + to.dy + r * 0.018);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 3) 修长黄羽鸟身 + 蓬松奶油胸毛
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.ellipse(r * 0.02, r * 0.08, r * 0.34, r * 0.44, -0.35, 0, TWO_PI);
    ctx.fill();

    // 蓬松奶油胸毛（带柔和绒毛弧边）
    ctx.fillStyle = bellyGrad(ctx, r * 0.16, r * 0.10, r * 0.42);
    ctx.beginPath();
    ctx.ellipse(r * 0.15, r * 0.10, r * 0.24, r * 0.34, -0.30, 0, TWO_PI);
    ctx.fill();

    // 4) 颈部 + 头部 + 脑后飞扬羽冠
    drawTaperedLimb(ctx, r * 0.14, -r * 0.16, r * 0.16, r * 0.34, -r * 0.48, r * 0.14, bodyFill);

    // 脑后分层小羽簇
    for (var hc = 0; hc < 4; hc++) {
      drawFeatherPlume(ctx, r * (0.28 - hc * 0.03), -r * (0.62 - hc * 0.06), r * 0.24, r * 0.048, -2.55 - hc * 0.16, featherMid);
    }

    // 头部吻端
    ctx.fillStyle = clayGrad(ctx, r * 0.42, -r * 0.56, r * 0.38, PALETTE_CLAY);
    ctx.beginPath();
    ctx.ellipse(r * 0.46, -r * 0.54, r * 0.28, r * 0.19, 0.04, 0, TWO_PI);
    ctx.fill();

    drawMintEye(ctx, r * 0.42, -r * 0.59, r * 0.092, 0.12, 0);
    ctx.fillStyle = '#3B260E';
    ctx.beginPath();
    ctx.arc(r * 0.66, -r * 0.54, r * 0.018, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#34200C';
    ctx.lineWidth = Math.max(1.4, r * 0.028);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.50, -r * 0.45);
    ctx.lineTo(r * 0.72, -r * 0.45);
    ctx.stroke();

    // 5) 展开带分层羽毛质感的大翅膀（随 flap 扇动！）
    ctx.save();
    ctx.translate(-r * 0.04, -r * 0.02);
    ctx.rotate(flap * 0.36 - 0.12);

    // 外层主飞羽（8 片修长亮金羽）
    for (var p = 0; p < 8; p++) {
      var pa = -2.75 + p * 0.185;
      var pLen = r * (0.98 - Math.abs(p - 2.5) * 0.065);
      drawFeatherPlume(ctx, 0, 0, pLen, r * 0.095, pa, p % 2 === 0 ? featherLight : featherMid);
    }
    // 中层次级飞羽（6 片暖金覆羽）
    for (var s = 0; s < 6; s++) {
      var sa = -2.65 + s * 0.20;
      var sLen = r * (0.66 - Math.abs(s - 2) * 0.04);
      drawFeatherPlume(ctx, 0, 0, sLen, r * 0.088, sa, featherMid);
    }
    // 内层肩羽覆羽（5 片柔和短羽）
    for (var cv = 0; cv < 5; cv++) {
      var ca = -2.55 + cv * 0.22;
      drawFeatherPlume(ctx, 0, 0, r * 0.40, r * 0.075, ca, featherDeep);
    }
    ctx.restore();
  }

  // 8) 'mammoth' — 奶蛙猛犸象（图 2，朝右 +1）
  function renderMammoth(ctx, r, movePhase) {
    var bodyFill = clayGrad(ctx, -r * 0.06, -r * 0.14, r * 1.25, PALETTE_CLAY);
    var darkFill = clayGrad(ctx, 0, r * 0.22, r * 0.95, PALETTE_CLAY_DARK);
    var stride = Math.sin(movePhase || 0) * r * 0.07;

    // 1) 绒球小尾巴（左侧）
    var tailWag = Math.sin((movePhase || 0) * 1.2) * r * 0.05;
    drawTaperedLimb(ctx, -r * 0.72, r * 0.06, r * 0.055, -r * 0.94, r * 0.24 + tailWag, r * 0.035, '#E29E1C');
    ctx.fillStyle = clayGrad(ctx, -r * 0.98, r * 0.26 + tailWag, r * 0.18, PALETTE_CLAY);
    for (var pt = 0; pt < 5; pt++) {
      var pta = pt * (TWO_PI / 5);
      ctx.beginPath();
      ctx.ellipse(-r * 0.98 + Math.cos(pta) * r * 0.06, r * 0.26 + tailWag + Math.sin(pta) * r * 0.06, r * 0.09, r * 0.055, pta, 0, TWO_PI);
      ctx.fill();
    }

    // 2) 远侧毛绒厚重象足
    drawTaperedLimb(ctx, -r * 0.34, r * 0.24, r * 0.19, -r * 0.36 - stride, r * 0.72, r * 0.16, darkFill);
    drawTaperedLimb(ctx,  r * 0.24, r * 0.24, r * 0.19,  r * 0.26 + stride, r * 0.72, r * 0.16, darkFill);
    drawDinoToenails(ctx, -r * 0.34 - stride, r * 0.79, r * 0.28, r * 0.055, 1);
    drawDinoToenails(ctx,  r * 0.28 + stride, r * 0.79, r * 0.28, r * 0.055, 1);

    // 3) 远侧超大向上弯曲象牙长牙
    ctx.fillStyle = clayGrad(ctx, r * 0.84, -r * 0.12, r * 0.65, PALETTE_IVORY);
    ctx.beginPath();
    ctx.moveTo(r * 0.66, -r * 0.08);
    ctx.bezierCurveTo(r * 0.94, r * 0.18, r * 1.18, -r * 0.04, r * 1.02, -r * 0.42);
    ctx.bezierCurveTo(r * 1.02, -r * 0.12, r * 0.88, r * 0.02, r * 0.72, -r * 0.14);
    ctx.closePath();
    ctx.fill();

    // 4) 蓬松多层毛发巨型身躯
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.ellipse(-r * 0.12, -r * 0.04, r * 0.68, r * 0.50, -0.08, 0, TWO_PI);
    ctx.fill();

    // 蓬松奶油腹毛
    ctx.fillStyle = bellyGrad(ctx, r * 0.02, r * 0.22, r * 0.56);
    ctx.beginPath();
    ctx.ellipse(r * 0.02, r * 0.22, r * 0.48, r * 0.32, 0.12, 0, TWO_PI);
    ctx.fill();

    // 环绕背脊与体侧的蓬松毛发锯齿簇（还原图 2 绒毛质感）
    ctx.fillStyle = '#F7BC2E';
    for (var fi = 0; fi < 10; fi++) {
      var fa = -Math.PI * 0.92 + (fi / 9) * Math.PI * 0.98;
      var fx = -r * 0.12 + Math.cos(fa) * r * 0.64;
      var fy = -r * 0.06 + Math.sin(fa) * r * 0.46;
      drawFeatherPlume(ctx, fx, fy, r * 0.22, r * 0.075, fa + 0.35, fi % 2 === 0 ? '#FFE06B' : '#F4B224');
    }

    // 5) 近侧毛绒粗腿 + 分层腿毛 + 厚重象足三趾
    drawTaperedLimb(ctx, -r * 0.48, r * 0.22, r * 0.22, -r * 0.48 + stride, r * 0.74, r * 0.18, bodyFill);
    drawTaperedLimb(ctx,  r * 0.04, r * 0.24, r * 0.22,  r * 0.02 - stride, r * 0.76, r * 0.18, bodyFill);
    // 腿部绒毛层次横纹
    ctx.strokeStyle = 'rgba(206, 128, 18, 0.26)';
    ctx.lineWidth = Math.max(1.4, r * 0.028);
    ctx.lineCap = 'round';
    for (var lm = 0; lm < 3; lm++) {
      var lmy = r * (0.36 + lm * 0.14);
      ctx.beginPath();
      ctx.moveTo(-r * 0.62 + stride * 0.5, lmy);
      ctx.quadraticCurveTo(-r * 0.48 + stride * 0.5, lmy + r * 0.05, -r * 0.34 + stride * 0.5, lmy);
      ctx.moveTo(-r * 0.10 - stride * 0.5, lmy);
      ctx.quadraticCurveTo(r * 0.03 - stride * 0.5, lmy + r * 0.05, r * 0.16 - stride * 0.5, lmy);
      ctx.stroke();
    }
    drawDinoToenails(ctx, -r * 0.46 + stride, r * 0.83, r * 0.30, r * 0.062, 1);
    drawDinoToenails(ctx,  r * 0.04 - stride, r * 0.85, r * 0.30, r * 0.062, 1);

    // 6) 头部与蓬松头顶毛冠
    ctx.fillStyle = clayGrad(ctx, r * 0.44, -r * 0.28, r * 0.52, PALETTE_CLAY);
    ctx.beginPath();
    ctx.ellipse(r * 0.44, -r * 0.26, r * 0.38, r * 0.32, 0.08, 0, TWO_PI);
    ctx.fill();

    // 蓬松头顶毛簇
    for (var ht = 0; ht < 5; ht++) {
      drawFeatherPlume(ctx, r * (0.20 + ht * 0.08), -r * 0.54, r * 0.24, r * 0.065, -2.3 + ht * 0.38, ht % 2 === 0 ? '#FFE67A' : '#F6B828');
    }

    // 大垂毛耳（贴在脸颊侧方）
    ctx.fillStyle = clayGrad(ctx, r * 0.06, -r * 0.18, r * 0.42, PALETTE_CLAY);
    ctx.beginPath();
    ctx.moveTo(r * 0.22, -r * 0.44);
    ctx.bezierCurveTo(r * 0.02, -r * 0.46, -r * 0.14, -r * 0.18, -r * 0.08, r * 0.08);
    ctx.bezierCurveTo(r * 0.08, r * 0.10, r * 0.24, -r * 0.04, r * 0.26, -r * 0.26);
    ctx.closePath();
    ctx.fill();

    // 奶蛙式平滑黄脸颊 + 薄荷眼圈 + 鼻孔与平嘴
    drawMintEye(ctx, r * 0.44, -r * 0.32, r * 0.105, 0.1, 0);
    ctx.fillStyle = '#3B260E';
    ctx.beginPath();
    ctx.arc(r * 0.72, -r * 0.22, r * 0.020, 0, TWO_PI);
    ctx.arc(r * 0.77, -r * 0.23, r * 0.017, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#35220C';
    ctx.lineWidth = Math.max(1.5, r * 0.030);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r * 0.48, -r * 0.12);
    ctx.quadraticCurveTo(r * 0.66, -r * 0.11, r * 0.80, -r * 0.15);
    ctx.stroke();

    // 7) 近侧极大向上弯曲的象牙长牙（图 2 招牌 C 形巨牙）
    ctx.fillStyle = clayGrad(ctx, r * 0.56, r * 0.06, r * 0.62, PALETTE_IVORY);
    ctx.beginPath();
    ctx.moveTo(r * 0.34, -r * 0.10);
    ctx.bezierCurveTo(r * 0.34, r * 0.32, r * 0.76, r * 0.40, r * 0.84, r * 0.06);
    ctx.bezierCurveTo(r * 0.74, r * 0.22, r * 0.50, r * 0.18, r * 0.46, -r * 0.10);
    ctx.closePath();
    ctx.fill();
  }

  // 9) 'hippo'（兼容别名 'niulai'）— 奶黄小河马（图 8 中排：圆润奶黄身躯 + 宽大橙色河马圆嘴鼻 + 橙短裤 + 背面小圆尾 + 头顶小橘子 + 蓝黑亮眼）
  function renderHippo(ctx, r, movePhase) {
    var bodyFill = clayGrad(ctx, -r * 0.06, -r * 0.12, r * 1.15, PALETTE_CLAY);
    var step = Math.sin(movePhase || 0) * r * 0.06;

    // 1) 短胖双腿
    drawTaperedLimb(ctx, -r * 0.22, r * 0.50, r * 0.145, -r * 0.24, r * 0.80 - Math.max(0, step), r * 0.12, bodyFill);
    drawTaperedLimb(ctx,  r * 0.22, r * 0.50, r * 0.145,  r * 0.24, r * 0.80 - Math.max(0, -step), r * 0.12, bodyFill);

    // 2) 圆润胖乎乎奶黄身躯
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.30, r * 0.51, r * 0.41, 0, 0, TWO_PI);
    ctx.fill();

    // 3) 标志性橙色短裤
    var shortsFill = clayGrad(ctx, 0, r * 0.48, r * 0.60, PALETTE_SHORTS);
    ctx.fillStyle = shortsFill;
    ctx.beginPath();
    ctx.moveTo(-r * 0.47, r * 0.36);
    ctx.quadraticCurveTo(0, r * 0.42, r * 0.47, r * 0.36);
    ctx.quadraticCurveTo(r * 0.49, r * 0.62, r * 0.36, r * 0.70);
    ctx.lineTo(r * 0.08, r * 0.68);
    ctx.quadraticCurveTo(0, r * 0.58, -r * 0.08, r * 0.68);
    ctx.lineTo(-r * 0.36, r * 0.70);
    ctx.quadraticCurveTo(-r * 0.49, r * 0.62, -r * 0.47, r * 0.36);
    ctx.closePath();
    ctx.fill();

    // 背面小圆尾（从橙色短裤后方探出的可爱奶黄小圆球尾巴）
    var tailBob = Math.sin((movePhase || 0) * 2) * r * 0.025;
    ctx.fillStyle = clayGrad(ctx, -r * 0.48, r * 0.48 + tailBob, r * 0.16, PALETTE_CLAY);
    ctx.beginPath();
    ctx.arc(-r * 0.48, r * 0.50 + tailBob, r * 0.095, 0, TWO_PI);
    ctx.fill();
    drawClayGloss(ctx, -r * 0.50, r * 0.47 + tailBob, r * 0.035, r * 0.022, -0.3, 0.38);

    // 4) 短胖小手臂（微微垂放两侧）
    var armSway = Math.sin(movePhase || 0) * r * 0.05;
    drawTaperedLimb(ctx, -r * 0.44, r * 0.12, r * 0.12, -r * 0.56, r * 0.42 + armSway, r * 0.095, bodyFill);
    drawTaperedLimb(ctx,  r * 0.44, r * 0.12, r * 0.12,  r * 0.56, r * 0.42 - armSway, r * 0.095, bodyFill);

    // 5) 一对小小圆耳（头顶两侧微向外撇）
    drawRoundedCapsule(ctx, -r * 0.36, -r * 0.44, -r * 0.50, -r * 0.60, r * 0.088, bodyFill);
    drawRoundedCapsule(ctx,  r * 0.36, -r * 0.44,  r * 0.50, -r * 0.60, r * 0.088, bodyFill);

    // 6) 圆润大头
    ctx.fillStyle = clayGrad(ctx, -r * 0.08, -r * 0.36, r * 0.74, PALETTE_CLAY);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.25, r * 0.58, r * 0.46, 0, 0, TWO_PI);
    ctx.fill();

    // 7) 宽大饱满的橙色河马圆嘴鼻（占下半张脸并微向前凸出，软糯渐变融合）
    var muzzleX = r * 0.05;
    var muzzleY = -r * 0.10;
    var muzzleFill = clayGrad(ctx, muzzleX - r * 0.04, muzzleY - r * 0.06, r * 0.60, PALETTE_ORANGE);
    ctx.fillStyle = muzzleFill;
    ctx.beginPath();
    ctx.ellipse(muzzleX, muzzleY, r * 0.56, r * 0.32, 0, 0, TWO_PI);
    ctx.fill();

    // 河马圆嘴鼻顶部的柔和受光高光与一对小鼻孔
    drawClayGloss(ctx, muzzleX - r * 0.04, muzzleY - r * 0.19, r * 0.22, r * 0.065, 0, 0.26);
    ctx.fillStyle = 'rgba(138, 52, 8, 0.46)';
    ctx.beginPath();
    ctx.ellipse(muzzleX - r * 0.14, muzzleY - r * 0.13, r * 0.032, r * 0.020, -0.2, 0, TWO_PI);
    ctx.ellipse(muzzleX + r * 0.16, muzzleY - r * 0.13, r * 0.032, r * 0.020,  0.2, 0, TWO_PI);
    ctx.fill();

    // 橙色河马大嘴鼻上的温柔弧笑
    ctx.strokeStyle = '#6B2806';
    ctx.lineWidth = Math.max(1.5, r * 0.030);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(muzzleX - r * 0.15, muzzleY + r * 0.07);
    ctx.quadraticCurveTo(muzzleX, muzzleY + r * 0.16, muzzleX + r * 0.15, muzzleY + r * 0.07);
    ctx.stroke();

    // 8) 圆亮蓝黑大眼（左右微错位增强 3/4 立体感）
    drawNiulaiEye(ctx, -r * 0.21, -r * 0.45, r * 0.116);
    drawNiulaiEye(ctx,  r * 0.25, -r * 0.45, r * 0.116);

    // 9) 头顶一颗带绿蒂的小橘子
    var tangY = -r * 0.76;
    ctx.fillStyle = clayGrad(ctx, -r * 0.04, tangY - r * 0.04, r * 0.24, {
      hi: '#FFC864', mid: '#FF8614', warm: '#E55A00', deep: '#AD3800'
    });
    ctx.beginPath();
    ctx.ellipse(0, tangY, r * 0.185, r * 0.135, 0, 0, TWO_PI);
    ctx.fill();
    drawClayGloss(ctx, -r * 0.06, tangY - r * 0.05, r * 0.055, r * 0.028, -0.3, 0.45);

    // 小橘子绿蒂与微叶
    ctx.strokeStyle = '#2E7D32';
    ctx.lineWidth = Math.max(1.8, r * 0.040);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, tangY - r * 0.12);
    ctx.quadraticCurveTo(r * 0.02, tangY - r * 0.21, r * 0.05, tangY - r * 0.24);
    ctx.stroke();
    ctx.fillStyle = '#4CAF50';
    ctx.beginPath();
    ctx.ellipse(-r * 0.05, tangY - r * 0.17, r * 0.065, r * 0.032, -0.35, 0, TWO_PI);
    ctx.fill();
  }

  // 10) 'kangaroo' — 袋鼠（图 8 上排，修长立耳 + 深棕大椭圆鼻 + 奶油大肚 + 粗壮后腿与拖地长尾）
  function renderKangaroo(ctx, r, movePhase) {
    var bodyFill = clayGrad(ctx, -r * 0.06, -r * 0.14, r * 1.18, PALETTE_CLAY);
    var hop = Math.abs(Math.sin(movePhase || 0)) * r * 0.06;

    // 1) 粗壮拖地长尾（向左后方延伸）
    var tailWag = Math.sin(movePhase || 0) * r * 0.04;
    ctx.fillStyle = clayGrad(ctx, -r * 0.56, r * 0.62, r * 0.56, PALETTE_CLAY_DARK);
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, r * 0.44);
    ctx.quadraticCurveTo(-r * 0.72, r * 0.66, -r * 1.02, r * 0.66 + tailWag);
    ctx.quadraticCurveTo(-r * 0.84, r * 0.84 + tailWag, -r * 0.34, r * 0.74);
    ctx.closePath();
    ctx.fill();

    // 2) 粗壮后腿与大脚丫
    drawRoundedCapsule(ctx, -r * 0.34, r * 0.56, -r * 0.42, r * 0.80 - hop * 0.4, r * 0.14, bodyFill);
    drawRoundedCapsule(ctx,  r * 0.34, r * 0.56,  r * 0.42, r * 0.80 - hop * 0.4, r * 0.14, bodyFill);

    // 3) 修长梨形奶黄袋鼠身躯（高耸颈头 + 饱满下身）
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.78);
    ctx.bezierCurveTo( r * 0.30, -r * 0.78,  r * 0.38, -r * 0.36,  r * 0.54,  r * 0.02);
    ctx.bezierCurveTo( r * 0.72,  r * 0.40,  r * 0.62,  r * 0.82,  0,         r * 0.84);
    ctx.bezierCurveTo(-r * 0.62,  r * 0.82, -r * 0.72,  r * 0.40, -r * 0.54,  r * 0.02);
    ctx.bezierCurveTo(-r * 0.38, -r * 0.36, -r * 0.30, -r * 0.78,  0,        -r * 0.78);
    ctx.closePath();
    ctx.fill();

    // 4) 圆圆的奶油大肚皮
    ctx.fillStyle = bellyGrad(ctx, r * 0.04, r * 0.30, r * 0.50);
    ctx.beginPath();
    ctx.ellipse(r * 0.04, r * 0.32, r * 0.44, r * 0.42, 0, 0, TWO_PI);
    ctx.fill();

    // 5) 胸前收拢的呆萌小前爪
    drawRoundedCapsule(ctx, -r * 0.44, r * 0.02, -r * 0.28, r * 0.28, r * 0.095, bodyFill);
    drawRoundedCapsule(ctx,  r * 0.44, r * 0.02,  r * 0.32, r * 0.28, r * 0.095, bodyFill);

    // 6) 一对高高竖起微外撇的修长立耳
    drawTaperedLimb(ctx, -r * 0.16, -r * 0.68, r * 0.105, -r * 0.28, -r * 1.12, r * 0.088, bodyFill);
    drawTaperedLimb(ctx,  r * 0.18, -r * 0.68, r * 0.105,  r * 0.32, -r * 1.10, r * 0.088, bodyFill);

    // 7) 靠得较近的呆萌圆眼（白眼仁 + 深棕瞳孔）
    drawKangarooEye(ctx, -r * 0.10, -r * 0.56, r * 0.092, 0.08, 0);
    drawKangarooEye(ctx,  r * 0.18, -r * 0.56, r * 0.092, 0.08, 0);

    // 8) 大号深棕椭圆鼻子（图 8 上排核心特征）
    var noseG = ctx.createRadialGradient(r * 0.00, -r * 0.38, r * 0.03, r * 0.05, -r * 0.32, r * 0.24);
    noseG.addColorStop(0, '#A54220');
    noseG.addColorStop(0.55, '#76250D');
    noseG.addColorStop(1, '#431104');
    ctx.fillStyle = noseG;
    ctx.beginPath();
    ctx.ellipse(r * 0.05, -r * 0.32, r * 0.20, r * 0.135, 0, 0, TWO_PI);
    ctx.fill();
    drawClayGloss(ctx, -r * 0.02, -r * 0.37, r * 0.075, r * 0.034, -0.18, 0.34);

    drawClayGloss(ctx, -r * 0.14, -r * 0.70, r * 0.12, r * 0.055, -0.2, 0.28);
  }

  // 11) 'laughing_naiwa' — 大笑奶蛙（核心重头戏：前倾捂肚态 ↔ 仰天后仰态丝滑过渡 + 笑声波纹）
  function renderLaughingNaiwa(ctx, r, opts) {
    var o = opts || {};
    var movePhase = o.movePhase || 0;
    var laughPhase = typeof o.laughPhase === 'number'
      ? clamp(o.laughPhase, -1, 1)
      : Math.sin(movePhase);
    // laughPhase = -1 -> fwd = 1 (前倾捂肚态，图 9)
    // laughPhase = +1 -> back = 1 (仰天后仰态，图 10)
    var fwd = Math.max(0, -laughPhase);
    var back = Math.max(0, laughPhase);
    var laughBurst = typeof o.laughBurst === 'number' ? clamp(o.laughBurst, 0, 1) : (o.laughBurst ? 1 : 0);

    var jiggle = Math.sin(movePhase * 3.2) * 0.036;
    var patBeat = Math.sin(movePhase * 2.8) * r * 0.028;

    var bodyFill = clayGrad(ctx, -r * 0.08 + back * r * 0.08, -r * 0.14, r * 1.24, PALETTE_CLAY);
    var legFill = clayGrad(ctx, 0, r * 0.38, r * 1.02, PALETTE_CLAY_DARK);

    // 1) 笑声爆发波纹（背景层柔和扩散波，零 shadowBlur）
    if (laughBurst > 0.01) {
      ctx.save();
      var ringCount = 3;
      for (var ri = 0; ri < ringCount; ri++) {
        var prog = ((movePhase * 0.45 + ri / ringCount) % 1);
        var rr = r * (0.95 + prog * 1.15);
        var ra = (1 - prog) * 0.62 * laughBurst;
        ctx.strokeStyle = ri % 2 === 0
          ? 'rgba(255, 224, 92, ' + ra.toFixed(2) + ')'
          : 'rgba(255, 112, 92, ' + (ra * 0.85).toFixed(2) + ')';
        ctx.lineWidth = Math.max(2.0, r * (0.075 - prog * 0.04));
        ctx.beginPath();
        ctx.arc(0, -r * 0.10, rr, 0, TWO_PI);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2) 外八双腿与深灰棕鸭蹼脚（后仰时步幅大幅张开稳住重心，还原图 10）
    var splayFoot = r * (0.36 + back * 0.24);
    var kneeOut = r * (0.36 + back * 0.18);
    var stompL = Math.max(0, Math.sin(movePhase * 2.4)) * r * 0.055;
    var stompR = Math.max(0, Math.sin(movePhase * 2.4 + Math.PI)) * r * 0.055;

    drawWebbedFoot(ctx, -splayFoot * 1.04, r * 0.90 - stompL, r * 0.38, r * 0.12, -0.08 - back * 0.10, -1);
    drawWebbedFoot(ctx,  splayFoot * 1.04, r * 0.90 - stompR, r * 0.38, r * 0.12,  0.08 + back * 0.10,  1);

    drawTaperedLimb(ctx, -r * 0.28, r * 0.42, r * 0.19, -kneeOut, r * 0.66 - stompL * 0.4, r * 0.17, legFill);
    drawTaperedLimb(ctx, -kneeOut, r * 0.66 - stompL * 0.4, r * 0.17, -splayFoot * 0.92, r * 0.87 - stompL, r * 0.145, bodyFill);
    drawTaperedLimb(ctx,  r * 0.28, r * 0.42, r * 0.19,  kneeOut, r * 0.66 - stompR * 0.4, r * 0.17, legFill);
    drawTaperedLimb(ctx,  kneeOut, r * 0.66 - stompR * 0.4, r * 0.17,  splayFoot * 0.92, r * 0.87 - stompR, r * 0.145, bodyFill);

    // 3) 脊柱父骨骼：以骨盆为轴心丝滑前倾弓背 (fwd) ↔ 大幅后仰挺腹 (back)
    ctx.save();
    var pivotY = r * 0.36;
    ctx.translate(0, pivotY);
    var spineTilt = -fwd * 0.32 + back * 0.28;
    ctx.rotate(spineTilt);
    ctx.scale(1 + fwd * 0.06 + back * 0.04 + jiggle, 1 - fwd * 0.05 + back * 0.02 - jiggle * 0.45);
    ctx.translate(0, -pivotY);

    // 一体化梨形躯干 + 颈头动态形变
    var headCx = -fwd * r * 0.26 + back * r * 0.22;
    var headCy = -r * 0.72 + fwd * r * 0.16 - back * r * 0.08;
    var backBulgeX = r * (0.94 + fwd * 0.24 - back * 0.12);
    var frontChestX = -r * (0.90 - fwd * 0.10 + back * 0.18);

    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.moveTo(headCx, headCy - r * 0.30);
    ctx.bezierCurveTo(
      headCx + r * 0.40 + fwd * r * 0.16, headCy - r * 0.26,
      backBulgeX, -r * 0.24 + fwd * r * 0.06,
      r * 0.72, r * 0.54
    );
    ctx.bezierCurveTo(r * 0.38, r * 0.84, -r * 0.38, r * 0.84, -r * 0.72, r * 0.54);
    ctx.bezierCurveTo(
      frontChestX, r * 0.06 - back * r * 0.10,
      headCx - r * 0.42 - back * r * 0.06, headCy + r * 0.16,
      headCx, headCy - r * 0.30
    );
    ctx.closePath();
    ctx.fill();

    // 4) 奶油大肚皮（前倾态微收，后仰态大幅向前上方圆鼓挺出）
    var bellyCx = -r * (0.04 + fwd * 0.07 + back * 0.14);
    var bellyCy = r * (0.14 + fwd * 0.09 - back * 0.10);
    var bellyRx = r * (0.55 - fwd * 0.04 + back * 0.09);
    var bellyRy = r * (0.47 - fwd * 0.04 + back * 0.07);
    ctx.fillStyle = bellyGrad(ctx, bellyCx, bellyCy, Math.max(bellyRx, bellyRy) * 1.12);
    ctx.beginPath();
    ctx.ellipse(bellyCx, bellyCy, bellyRx, bellyRy, -fwd * 0.12 + back * 0.14, 0, TWO_PI);
    ctx.fill();

    // 5) 头部魔性狂笑五官（弯弯眯眼 + 张大黑红巨口 + 上下白牙 + 红舌）
    ctx.save();
    ctx.translate(headCx, headCy);
    ctx.rotate(-fwd * 0.22 + back * 0.44);

    // 弯弯眯眼（深棕粗弧）
    ctx.strokeStyle = '#241208';
    ctx.lineWidth = Math.max(2.4, r * 0.056);
    ctx.lineCap = 'round';
    var eyeLift = r * (0.15 + back * 0.03);
    ctx.beginPath();
    ctx.moveTo(-r * 0.33, -r * 0.07);
    ctx.quadraticCurveTo(-r * 0.19, -r * 0.07 - eyeLift, -r * 0.06, -r * 0.09);
    ctx.moveTo( r * 0.07, -r * 0.09);
    ctx.quadraticCurveTo( r * 0.20, -r * 0.07 - eyeLift,  r * 0.34, -r * 0.06);
    ctx.stroke();

    // 巨张黑红口腔
    var mouthPulse = 1.0 + Math.abs(Math.sin(movePhase * 3.6)) * 0.12 + back * 0.14 + laughBurst * 0.14;
    var mouthW = r * (0.34 + back * 0.03);
    var mouthH = r * 0.33 * mouthPulse;
    var mY = r * (0.10 - back * 0.04);

    var mg = ctx.createRadialGradient(0, mY + mouthH * 0.08, mouthW * 0.08, 0, mY, mouthW * 1.24);
    mg.addColorStop(0, '#8A1C21');
    mg.addColorStop(0.55, '#460B10');
    mg.addColorStop(1, '#190305');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.moveTo(-mouthW, mY - mouthH * 0.34);
    ctx.quadraticCurveTo(0, mY - mouthH * 0.88, mouthW, mY - mouthH * 0.34);
    ctx.bezierCurveTo(mouthW * 1.06, mY + mouthH * 0.96, -mouthW * 1.06, mY + mouthH * 0.96, -mouthW, mY - mouthH * 0.34);
    ctx.closePath();
    ctx.fill();

    // 口腔内红舌
    ctx.fillStyle = '#C23842';
    ctx.beginPath();
    ctx.ellipse(0, mY + mouthH * 0.30, mouthW * 0.44, mouthH * 0.24, 0, 0, TWO_PI);
    ctx.fill();

    // 清晰上排洁白牙齿
    ctx.fillStyle = '#FFFDF8';
    ctx.beginPath();
    ctx.moveTo(-mouthW * 0.84, mY - mouthH * 0.32);
    ctx.quadraticCurveTo(0, mY - mouthH * 0.74, mouthW * 0.84, mY - mouthH * 0.32);
    ctx.lineTo(mouthW * 0.73, mY - mouthH * 0.02);
    ctx.quadraticCurveTo(0, mY - mouthH * 0.24, -mouthW * 0.73, mY - mouthH * 0.02);
    ctx.closePath();
    ctx.fill();

    // 下排白牙弧边
    ctx.fillStyle = '#FFFDF8';
    ctx.beginPath();
    ctx.moveTo(-mouthW * 0.68, mY + mouthH * 0.56);
    ctx.quadraticCurveTo(0, mY + mouthH * 0.84, mouthW * 0.68, mY + mouthH * 0.56);
    ctx.lineTo(mouthW * 0.58, mY + mouthH * 0.36);
    ctx.quadraticCurveTo(0, mY + mouthH * 0.56, -mouthW * 0.58, mY + mouthH * 0.36);
    ctx.closePath();
    ctx.fill();

    // 笑声爆发时嘴边漫画声浪弧线
    if (laughBurst > 0.05) {
      ctx.strokeStyle = 'rgba(255, 240, 128, ' + (0.85 * laughBurst).toFixed(2) + ')';
      ctx.lineWidth = Math.max(2.0, r * 0.045);
      for (var la = -1; la <= 1; la += 2) {
        ctx.beginPath();
        ctx.arc(la * r * 0.44, mY - r * 0.04, r * 0.26, la < 0 ? Math.PI * 0.72 : -Math.PI * 0.28, la < 0 ? Math.PI * 1.28 : Math.PI * 0.28);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(la * r * 0.54, mY - r * 0.04, r * 0.38, la < 0 ? Math.PI * 0.78 : -Math.PI * 0.22, la < 0 ? Math.PI * 1.22 : Math.PI * 0.22);
        ctx.stroke();
      }
    }

    drawClayGloss(ctx, -r * 0.14, -r * 0.24, r * 0.16, r * 0.07, -0.22, 0.34);
    ctx.restore();

    // 6) 双臂与深灰棕捧腹手掌（前倾态双手紧紧捂在肚皮正前 ↔ 后仰态双掌托住鼓胀大肚两侧）
    var leftHandX = bellyCx - r * lerp(0.14, 0.44, back) + patBeat * 0.4;
    var leftHandY = bellyCy + r * lerp(0.14, -0.02, back) + patBeat;
    var rightHandX = bellyCx + r * lerp(0.16, 0.28, back) - patBeat * 0.4;
    var rightHandY = bellyCy + r * lerp(0.15, 0.04, back) - patBeat;

    var leftShX = -r * (0.56 + fwd * 0.04 - back * 0.04);
    var leftShY = -r * (0.18 - fwd * 0.08 + back * 0.04);
    var leftElX = -r * (0.84 + fwd * 0.06 - back * 0.06);
    var leftElY =  r * (0.15 + fwd * 0.10 - back * 0.16);

    var rightShX = r * (0.56 + fwd * 0.09 - back * 0.04);
    var rightShY = -r * (0.18 - fwd * 0.06 + back * 0.02);
    var rightElX = r * (0.86 + fwd * 0.08 - back * 0.02);
    var rightElY = r * (0.15 + fwd * 0.08 - back * 0.12);

    drawRoundedCapsule(ctx, leftShX, leftShY, leftElX, leftElY, r * 0.185, bodyFill);
    drawRoundedCapsule(ctx, leftElX, leftElY, leftHandX, leftHandY, r * 0.165, bodyFill);
    drawNaiwaHand(ctx, leftHandX, leftHandY, r * 0.20, lerp(0.24, -0.18, back), 1);

    drawRoundedCapsule(ctx, rightShX, rightShY, rightElX, rightElY, r * 0.185, bodyFill);
    drawRoundedCapsule(ctx, rightElX, rightElY, rightHandX, rightHandY, r * 0.165, bodyFill);
    drawNaiwaHand(ctx, rightHandX, rightHandY, r * 0.20, lerp(-0.24, 0.16, back), -1);

    ctx.restore();
  }

  /* ========================================================================
     3. 高频小怪轻量离屏缓存（daidai_frog / milk_elephant / pterosaur / archaeopteryx）
     ======================================================================== */

  var CACHED_STATIC_IDS = {
    daidai_frog: true,
    milk_elephant: true
  };

  var CACHED_ANIM_IDS = {
    pterosaur: 6,
    archaeopteryx: 6
  };

  var spriteCache = Object.create(null);
  var spriteCacheKeys = [];
  var MAX_CACHE_ENTRIES = 96;
  var flashScratch = null;
  var flashScratchCtx = null;

  function canUseOffscreen() {
    return typeof document !== 'undefined' && typeof document.createElement === 'function';
  }

  function getCachedSprite(id, radius, frameIdx, frameCount) {
    if (!canUseOffscreen()) return null;
    // 半径按 4px 分桶，确保缓存命中率高且边缘清晰
    var qRadius = Math.max(12, Math.round(radius / 4) * 4);
    var key = id + '_' + qRadius + '_' + frameIdx;
    var entry = spriteCache[key];
    if (entry) return entry;

    // 限制缓存总量防止内存膨胀
    if (spriteCacheKeys.length >= MAX_CACHE_ENTRIES) {
      var oldest = spriteCacheKeys.shift();
      delete spriteCache[oldest];
    }

    var scale = 2; // 2x 离屏采样确保高清抗锯齿
    var padRatio = (id === 'pterosaur' || id === 'archaeopteryx') ? 1.55 : 1.38;
    var logicalHalf = Math.ceil(qRadius * padRatio);
    var logicalSize = logicalHalf * 2;
    var canvas = document.createElement('canvas');
    canvas.width = logicalSize * scale;
    canvas.height = logicalSize * scale;
    var octx = canvas.getContext('2d');
    if (!octx) return null;

    octx.save();
    octx.scale(scale, scale);
    octx.translate(logicalHalf, logicalHalf);

    var phase = frameCount > 1 ? (frameIdx / frameCount) * TWO_PI : 0;
    if (id === 'daidai_frog') {
      renderDaidaiFrog(octx, qRadius, 0);
    } else if (id === 'milk_elephant') {
      renderMilkElephant(octx, qRadius, 0);
    } else if (id === 'pterosaur') {
      renderPterosaur(octx, qRadius, phase);
    } else if (id === 'archaeopteryx') {
      renderArchaeopteryx(octx, qRadius, phase);
    }
    octx.restore();

    entry = {
      canvas: canvas,
      logicalSize: logicalSize,
      logicalHalf: logicalHalf,
      qRadius: qRadius
    };
    spriteCache[key] = entry;
    spriteCacheKeys.push(key);
    return entry;
  }

  function drawCachedWithOptionalFlash(ctx, entry, drawScale, hitFlash) {
    var drawW = entry.logicalSize * drawScale;
    var drawH = entry.logicalSize * drawScale;
    var halfW = entry.logicalHalf * drawScale;
    var halfH = entry.logicalHalf * drawScale;

    if (hitFlash > 0.02 && canUseOffscreen()) {
      if (!flashScratch) {
        flashScratch = document.createElement('canvas');
        flashScratchCtx = flashScratch.getContext('2d');
      }
      var cw = entry.canvas.width;
      var ch = entry.canvas.height;
      if (flashScratch.width !== cw || flashScratch.height !== ch) {
        flashScratch.width = cw;
        flashScratch.height = ch;
      }
      var sctx = flashScratchCtx;
      sctx.clearRect(0, 0, cw, ch);
      sctx.globalCompositeOperation = 'source-over';
      sctx.drawImage(entry.canvas, 0, 0);
      sctx.globalCompositeOperation = 'source-atop';
      sctx.fillStyle = 'rgba(255, 255, 255, ' + clamp(hitFlash * 0.78, 0, 0.82).toFixed(2) + ')';
      sctx.fillRect(0, 0, cw, ch);
      sctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(flashScratch, -halfW, -halfH, drawW, drawH);
    } else {
      ctx.drawImage(entry.canvas, -halfW, -halfH, drawW, drawH);
    }
  }

  /* ========================================================================
     4. 通用 Boss 光环、攻击前摇预警与受击闪白效果（零 shadowBlur）
     ======================================================================== */

  function drawBossAura(ctx, r, movePhase) {
    var pulse = 0.5 + 0.5 * Math.sin((movePhase || 0) * 1.4);
    var ag = ctx.createRadialGradient(0, r * 0.76, r * 0.25, 0, r * 0.76, r * 1.28);
    ag.addColorStop(0, 'rgba(255, 224, 96, ' + (0.24 + pulse * 0.10).toFixed(2) + ')');
    ag.addColorStop(0.68, 'rgba(250, 176, 40, ' + (0.14 + pulse * 0.06).toFixed(2) + ')');
    ag.addColorStop(1, 'rgba(250, 176, 40, 0)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.76, r * 1.28, r * 0.50, 0, 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 224, 102, ' + (0.58 + pulse * 0.26).toFixed(2) + ')';
    ctx.lineWidth = Math.max(2.0, r * 0.052);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.78, r * (1.06 + pulse * 0.05), r * 0.38, 0, 0, TWO_PI);
    ctx.stroke();
  }

  function drawTelegraphAura(ctx, r, tele) {
    var t = clamp(tele, 0, 1);
    var tg = ctx.createRadialGradient(0, 0, r * 0.22, 0, 0, r * (1.22 + t * 0.22));
    tg.addColorStop(0, 'rgba(255, 92, 64, 0)');
    tg.addColorStop(0.68, 'rgba(255, 76, 56, ' + (0.22 * t).toFixed(2) + ')');
    tg.addColorStop(1, 'rgba(255, 48, 48, 0)');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.arc(0, 0, r * (1.22 + t * 0.22), 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 78, 62, ' + (0.55 + t * 0.40).toFixed(2) + ')';
    ctx.lineWidth = Math.max(2.0, r * 0.055);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.78, r * (0.95 + (1 - t) * 0.35), r * 0.36, 0, 0, TWO_PI);
    ctx.stroke();
  }

  function drawDirectHitFlash(ctx, r, hitFlash) {
    var a = clamp(hitFlash * 0.72, 0, 0.75);
    var fg = ctx.createRadialGradient(0, -r * 0.05, r * 0.1, 0, 0, r * 1.05);
    fg.addColorStop(0, 'rgba(255, 255, 255, ' + a.toFixed(2) + ')');
    fg.addColorStop(0.7, 'rgba(255, 252, 240, ' + (a * 0.65).toFixed(2) + ')');
    fg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.05, 0, TWO_PI);
    ctx.fill();
  }

  /* ========================================================================
     5. 统一角色绘制入口：drawCharacter(ctx, id, x, y, radius, opts)
     ======================================================================== */

  function drawCharacter(ctx, id, x, y, radius, opts) {
    if (!ctx) return;
    var o = opts || {};
    var r = Math.max(6, radius || 24);
    var facing = o.facing < 0 ? -1 : 1;
    var movePhase = o.movePhase || 0;
    var hitFlash = typeof o.hitFlash === 'number' ? o.hitFlash : (o.hitFlash ? 1 : 0);
    var telegraph = typeof o.attackTelegraph === 'number' ? o.attackTelegraph : (o.attackTelegraph ? 0.7 : 0);
    var isBoss = !!o.isBoss;

    var isFlyer = (id === 'pterosaur' || id === 'archaeopteryx');
    var flyLift = isFlyer ? (-r * 0.16 + Math.sin(movePhase) * r * 0.10) : 0;

    ctx.save();
    ctx.translate(x, y);

    // 1) Boss 光环 & 攻击前摇地面预警
    if (isBoss) {
      drawBossAura(ctx, r, movePhase);
    }
    if (telegraph > 0.01) {
      drawTelegraphAura(ctx, r, telegraph);
    }

    // 2) 柔和接地阴影
    var shadowRx = isFlyer ? r * 0.68 : r * 0.84;
    var shadowRy = isFlyer ? r * 0.24 : r * 0.30;
    var shadowAlpha = isFlyer ? 0.18 : (isBoss ? 0.32 : 0.24);
    drawGroundShadow(ctx, 0, r * 0.84, shadowRx, shadowRy, shadowAlpha);

    // 3) 动态挤压/摇摆（蓄力前摇蓄势挤压 + 走路微晃）
    var walkBob = isFlyer ? flyLift : -Math.abs(Math.sin(movePhase)) * r * 0.055;
    var wobbleRot = isFlyer
      ? Math.sin(movePhase) * 0.06
      : (id === 'laughing_naiwa' ? 0 : Math.sin(movePhase) * 0.045);

    var sqX = 1 + telegraph * 0.12;
    var sqY = 1 - telegraph * 0.10;
    if (CACHED_STATIC_IDS[id]) {
      var bounce = Math.sin(movePhase * 2) * 0.035;
      sqX += bounce;
      sqY -= bounce;
    }

    ctx.translate(0, walkBob);
    ctx.scale(facing * sqX, sqY);
    if (wobbleRot) ctx.rotate(wobbleRot);

    // 4) 优先走离屏缓存通道（高频 4 小怪）
    var usedCache = false;
    if (CACHED_STATIC_IDS[id] && !isBoss) {
      var staticEntry = getCachedSprite(id, r, 0, 1);
      if (staticEntry) {
        drawCachedWithOptionalFlash(ctx, staticEntry, r / staticEntry.qRadius, hitFlash);
        usedCache = true;
      }
    } else if (CACHED_ANIM_IDS[id] && !isBoss) {
      var fCount = CACHED_ANIM_IDS[id];
      var normPhase = ((movePhase % TWO_PI) + TWO_PI) % TWO_PI;
      var fIdx = Math.floor((normPhase / TWO_PI) * fCount) % fCount;
      var animEntry = getCachedSprite(id, r, fIdx, fCount);
      if (animEntry) {
        drawCachedWithOptionalFlash(ctx, animEntry, r / animEntry.qRadius, hitFlash);
        usedCache = true;
      }
    }

    // 5) 实时高精度直绘（Boss / 中大型恐龙 / 牛来 / 袋鼠 / 大笑奶蛙 / 缓存降级）
    if (!usedCache) {
      switch (id) {
        case 'daidai_frog':
          renderDaidaiFrog(ctx, r, movePhase);
          break;
        case 'milk_elephant':
          renderMilkElephant(ctx, r, movePhase);
          break;
        case 'triceratops':
          renderTriceratops(ctx, r, movePhase);
          break;
        case 'pterosaur':
          renderPterosaur(ctx, r, movePhase);
          break;
        case 'stegosaurus':
          renderStegosaurus(ctx, r, movePhase);
          break;
        case 'ankylosaurus':
          renderAnkylosaurus(ctx, r, movePhase);
          break;
        case 'archaeopteryx':
          renderArchaeopteryx(ctx, r, movePhase);
          break;
        case 'mammoth':
          renderMammoth(ctx, r, movePhase);
          break;
        case 'hippo':
        case 'niulai':
          renderHippo(ctx, r, movePhase);
          break;
        case 'kangaroo':
          renderKangaroo(ctx, r, movePhase);
          break;
        case 'laughing_naiwa':
          renderLaughingNaiwa(ctx, r, o);
          break;
        default:
          renderDaidaiFrog(ctx, r, movePhase);
          break;
      }
      if (hitFlash > 0.02) {
        drawDirectHitFlash(ctx, r, hitFlash);
      }
    }

    ctx.restore();
  }

  /* ========================================================================
     6. 玩家极简黑火柴人（7 款精确零食武器）：drawPlayer(ctx, x, y, aimAngle, weaponId, opts)
     ======================================================================== */

  function classifyWeapon(weaponId) {
    var w = String(weaponId || 'pearl_pistol').toLowerCase().trim();
    // 1) 精确匹配 7 个官方 weaponId
    if (w === 'pearl_pistol') return 'pearl_pistol';
    if (w === 'pearl_uzi') return 'pearl_uzi';
    if (w === 'popcorn_shotgun') return 'popcorn_shotgun';
    if (w === 'cola_barrel') return 'cola_barrel';
    if (w === 'chip_grenade') return 'chip_grenade';
    if (w === 'pudding_wall') return 'pudding_wall';
    if (w === 'milkshake_rail') return 'milkshake_rail';

    // 2) 宽松兼容关键词兜底
    if (w.indexOf('uzi') >= 0 || w.indexOf('smg') >= 0 || w.indexOf('rapid') >= 0) return 'pearl_uzi';
    if (w.indexOf('popcorn') >= 0 || w.indexOf('shotgun') >= 0) return 'popcorn_shotgun';
    if (w.indexOf('cola') >= 0 || w.indexOf('barrel') >= 0 || w.indexOf('bomb') >= 0) return 'cola_barrel';
    if (w.indexOf('chip') >= 0 || w.indexOf('grenade') >= 0) return 'chip_grenade';
    if (w.indexOf('pudding') >= 0 || w.indexOf('wall') >= 0 || w.indexOf('brick') >= 0) return 'pudding_wall';
    if (w.indexOf('milkshake') >= 0 || w.indexOf('rail') >= 0 || w.indexOf('laser') >= 0) return 'milkshake_rail';
    return 'pearl_pistol';
  }

  function drawSnackGun(ctx, weaponType, recoil, muzzleFlash, movePhase) {
    var rx = -(recoil || 0) * 5;
    ctx.save();
    ctx.translate(rx, 0);

    var barrelTipX = 22;
    var showMuzzle = false;

    if (weaponType === 'pearl_uzi') {
      // 2) pearl_uzi：双管/加长连射珍珠机枪，带奶茶杯弹匣
      // 枪身导轨机匣
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-4, -5.5, 19, 9.5, 2.5);
      else ctx.rect(-4, -5.5, 19, 9.5);
      ctx.fill();
      // 顶部薄荷绿战术提把与瞄具
      ctx.fillStyle = '#10B981';
      ctx.fillRect(0, -8, 12, 2.6);
      ctx.fillStyle = '#064E3B';
      ctx.fillRect(2, -5.5, 2, 2.5);
      ctx.fillRect(9, -5.5, 2, 2.5);

      // 下挂奶茶杯弹匣（装满黑珍珠 + 白色奶盖顶环）
      ctx.save();
      ctx.translate(8.5, 3.5);
      ctx.rotate(-0.18);
      var magG = ctx.createLinearGradient(-4, 0, 4, 0);
      magG.addColorStop(0, '#FFF6DF');
      magG.addColorStop(0.5, '#E7C184');
      magG.addColorStop(1, '#BE8B48');
      ctx.fillStyle = magG;
      ctx.beginPath();
      ctx.moveTo(-4.8, 0);
      ctx.lineTo(4.8, 0);
      ctx.lineTo(3.6, 11.5);
      ctx.lineTo(-3.6, 11.5);
      ctx.closePath();
      ctx.fill();
      // 奶盖边
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-5.3, -1.2, 10.6, 2.2);
      // 杯内黑珍珠颗粒
      ctx.fillStyle = '#1E1410';
      ctx.beginPath();
      ctx.arc(-1.6, 4.0, 1.5, 0, TWO_PI);
      ctx.arc( 1.7, 5.2, 1.5, 0, TWO_PI);
      ctx.arc(-1.2, 8.2, 1.4, 0, TWO_PI);
      ctx.arc( 1.5, 9.0, 1.4, 0, TWO_PI);
      ctx.fill();
      ctx.restore();

      // 加长双管薄荷绿吸管枪管 + 枪管箍环
      ctx.fillStyle = '#34D399';
      ctx.fillRect(14.5, -4.6, 16.5, 3.4);
      ctx.fillStyle = '#10B981';
      ctx.fillRect(14.5, -0.4, 16.5, 3.4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(24.5, -5.2, 2.6, 8.8);
      ctx.fillStyle = '#065F46';
      ctx.fillRect(30.2, -5.0, 1.8, 8.4);

      // 后握把
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-2.5, 3.5, 4.2, 6.5);
      barrelTipX = 33;
      showMuzzle = true;

    } else if (weaponType === 'popcorn_shotgun') {
      // 3) popcorn_shotgun：宽口红白条纹爆米花霰弹筒
      // 红白条纹爆米花桶身
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-3, -6.5, 16, 12.5, 2.5);
      else ctx.rect(-3, -6.5, 16, 12.5);
      ctx.fill();
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-2.2, -6.5, 3.2, 12.5);
      ctx.fillRect(3.6, -6.5, 3.2, 12.5);
      ctx.fillRect(9.2, -6.5, 3.0, 12.5);

      // 顶部溢出金黄爆米花团
      ctx.fillStyle = '#FFF3B0';
      ctx.beginPath();
      ctx.arc(0.5, -7.8, 3.4, 0, TWO_PI);
      ctx.arc(5.0, -8.8, 3.8, 0, TWO_PI);
      ctx.arc(9.5, -7.5, 3.2, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(3.0, -6.8, 2.4, 0, TWO_PI);
      ctx.arc(7.4, -6.6, 2.4, 0, TWO_PI);
      ctx.fill();

      // 标志性大喇叭宽口霰弹枪管
      var sgGrad = ctx.createLinearGradient(13, -8, 13, 8);
      sgGrad.addColorStop(0, '#64748B');
      sgGrad.addColorStop(0.5, '#334155');
      sgGrad.addColorStop(1, '#1E293B');
      ctx.fillStyle = sgGrad;
      ctx.beginPath();
      ctx.moveTo(13, -4.2);
      ctx.lineTo(27.5, -8.2);
      ctx.lineTo(27.5, 7.6);
      ctx.lineTo(13, 3.6);
      ctx.closePath();
      ctx.fill();
      // 金黄宽口枪口圈
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(26.2, -8.5, 2.4, 16.4);

      // 握把
      ctx.fillStyle = '#18181B';
      ctx.fillRect(-1.5, 5.2, 4.5, 6.2);
      barrelTipX = 30;
      showMuzzle = true;

    } else if (weaponType === 'cola_barrel') {
      // 4) cola_barrel：双手抱着一罐红白高压可乐炸弹罐
      ctx.save();
      ctx.translate(10, -1);
      var cg = ctx.createLinearGradient(0, -11, 0, 11);
      cg.addColorStop(0, '#FF7A7A');
      cg.addColorStop(0.35, '#EF4444');
      cg.addColorStop(0.78, '#DC2626');
      cg.addColorStop(1, '#881337');
      ctx.fillStyle = cg;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-9, -10.5, 22, 21, 5);
      else ctx.rect(-9, -10.5, 22, 21);
      ctx.fill();

      // 两端银色金属罐盖圈
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(-9, -9.8, 3.0, 19.6);
      ctx.fillRect(10, -9.8, 3.0, 19.6);

      // 标志性白色可乐波浪带
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-5.5, 3.5);
      ctx.quadraticCurveTo(-1, -4.5, 3, 1.5);
      ctx.quadraticCurveTo(6.5, 6.5, 9.5, -1.5);
      ctx.stroke();

      // 高压警告小黄标
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(2, -4.5, 3.3, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#991B1B';
      ctx.fillRect(1.3, -6.3, 1.4, 2.3);
      ctx.fillRect(1.3, -3.4, 1.4, 1.1);

      // 顶部引信与璀璨火花
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(4, -10.5);
      ctx.quadraticCurveTo(7, -15, 11.5, -15.5);
      ctx.stroke();

      var spPulse = 0.85 + 0.25 * Math.sin((movePhase || 0) * 6);
      var spG = ctx.createRadialGradient(12, -15.5, 0.5, 12, -15.5, 6.5 * spPulse);
      spG.addColorStop(0, '#FFFFFF');
      spG.addColorStop(0.45, '#FDE047');
      spG.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = spG;
      ctx.beginPath();
      ctx.arc(12, -15.5, 6.5 * spPulse, 0, TWO_PI);
      ctx.fill();
      ctx.restore();

    } else if (weaponType === 'chip_grenade') {
      // 5) chip_grenade：手持圆形薯片罐/脆片手雷
      ctx.save();
      ctx.translate(7.5, -1);
      // 圆形/鼓形薯片脆片手雷罐主体
      var chG = ctx.createRadialGradient(-2, -3, 1.5, 0, 0, 9.5);
      chG.addColorStop(0, '#FEF08A');
      chG.addColorStop(0.45, '#FACC15');
      chG.addColorStop(0.85, '#EA580C');
      chG.addColorStop(1, '#9A3412');
      ctx.fillStyle = chG;
      ctx.beginPath();
      ctx.arc(0, 0, 8.2, 0, TWO_PI);
      ctx.fill();

      // 红色腰带标签
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(-7.6, -2.6, 15.2, 5.2);

      // 中央金黄波浪薯片徽章
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.4, 2.7, -0.25, 0, TWO_PI);
      ctx.fill();

      // 顶部手雷拉环与保险栓
      ctx.fillStyle = '#64748B';
      ctx.fillRect(-2.4, -10.2, 4.8, 2.6);
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(3.8, -9.6, 2.8, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();

    } else if (weaponType === 'pudding_wall') {
      // 6) pudding_wall：手持一块焦糖布丁路障砖
      ctx.save();
      ctx.translate(9, -1);
      // 梯形金黄布丁砖主体（Q弹奶黄布丁）
      var pdG = ctx.createLinearGradient(0, -8, 0, 9);
      pdG.addColorStop(0, '#FEF08A');
      pdG.addColorStop(0.55, '#FACC15');
      pdG.addColorStop(1, '#EAB308');
      ctx.fillStyle = pdG;
      ctx.beginPath();
      ctx.moveTo(-6.5, -7.5);
      ctx.lineTo(6.5, -7.5);
      ctx.lineTo(8.5, 8.5);
      ctx.lineTo(-8.5, 8.5);
      ctx.closePath();
      ctx.fill();

      // 顶部厚实深棕焦糖层 + 垂落焦糖糖浆滴
      ctx.fillStyle = '#78350F';
      ctx.beginPath();
      ctx.moveTo(-6.8, -7.8);
      ctx.lineTo(6.8, -7.8);
      ctx.lineTo(7.3, -3.2);
      ctx.quadraticCurveTo(5.2, -0.4, 3.8, -3.2);
      ctx.quadraticCurveTo(1.8, 1.2, 0.0, -3.0);
      ctx.quadraticCurveTo(-2.2, -0.2, -3.8, -3.2);
      ctx.quadraticCurveTo(-5.5, -1.0, -7.1, -3.4);
      ctx.closePath();
      ctx.fill();

      // 布丁高光反光条
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.ellipse(-3.5, 2.2, 1.3, 3.5, -0.14, 0, TWO_PI);
      ctx.fill();
      ctx.restore();

    } else if (weaponType === 'milkshake_rail') {
      // 7) milkshake_rail：长管发光草莓/奶油奶昔穿透激光炮
      // 草莓粉渐变主炮身
      var msG = ctx.createLinearGradient(0, -6.5, 0, 6.5);
      msG.addColorStop(0, '#FFE4E6');
      msG.addColorStop(0.45, '#FB7185');
      msG.addColorStop(1, '#BE123C');
      ctx.fillStyle = msG;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-4, -6.2, 19, 12.4, 4);
      else ctx.rect(-4, -6.2, 19, 12.4);
      ctx.fill();

      // 奶油白斜条纹 + 顶部奶油顶盖与红樱桃蓄能球
      ctx.fillStyle = '#FFFDF9';
      ctx.beginPath();
      ctx.arc(3, -7.2, 3.6, 0, TWO_PI);
      ctx.arc(7.5, -7.0, 3.2, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#E11D48';
      ctx.beginPath();
      ctx.arc(5.2, -10.4, 2.3, 0, TWO_PI);
      ctx.fill();

      // 加长上下双轨电磁炮管
      ctx.fillStyle = '#FFF1F2';
      ctx.fillRect(14.5, -5.2, 21, 3.0);
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(14.5, 2.2, 21, 3.0);

      // 中央发光青粉色穿透激光核心束
      ctx.fillStyle = '#67E8F9';
      ctx.fillRect(14.5, -1.6, 20.5, 3.2);

      // 3 道发光磁轨线圈环
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(18.5, -6.0, 2.2, 12.0);
      ctx.fillRect(24.5, -6.0, 2.2, 12.0);
      ctx.fillRect(30.5, -6.0, 2.2, 12.0);

      // 枪口常驻能量光晕
      var railGlow = ctx.createRadialGradient(36.5, 0, 1, 36.5, 0, 7.5);
      railGlow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      railGlow.addColorStop(0.5, 'rgba(103, 232, 249, 0.65)');
      railGlow.addColorStop(1, 'rgba(244, 63, 94, 0)');
      ctx.fillStyle = railGlow;
      ctx.beginPath();
      ctx.arc(36.5, 0, 7.5, 0, TWO_PI);
      ctx.fill();

      // 握把
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(-1.5, 5.2, 4.5, 6.2);
      barrelTipX = 37;
      showMuzzle = true;

    } else {
      // 1) 默认 'pearl_pistol' — 短小珍珠手枪：紧凑奶茶弹仓 + 奶盖 + 黑珍珠 + 短薄荷吸管枪管
      var bg = ctx.createLinearGradient(0, -5.5, 0, 5.5);
      bg.addColorStop(0, '#FFF6DF');
      bg.addColorStop(0.5, '#E7C184');
      bg.addColorStop(1, '#BE8B48');
      ctx.fillStyle = bg;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-2.5, -5.2, 12.5, 10.4, 2.8);
      else ctx.rect(-2.5, -5.2, 12.5, 10.4);
      ctx.fill();
      // 奶盖边
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-3.0, -5.6, 3.4, 11.2);
      // 杯内晶亮黑珍珠
      ctx.fillStyle = '#1E1410';
      ctx.beginPath();
      ctx.arc(3.2, -1.8, 1.8, 0, TWO_PI);
      ctx.arc(6.6,  1.8, 1.9, 0, TWO_PI);
      ctx.arc(3.8,  2.4, 1.6, 0, TWO_PI);
      ctx.fill();
      // 短小薄荷绿吸管枪管
      ctx.fillStyle = '#34D399';
      ctx.fillRect(9.8, -2.5, 8.8, 5.0);
      ctx.fillStyle = '#065F46';
      ctx.fillRect(17.4, -2.9, 1.8, 5.8);
      // 短握把
      ctx.fillStyle = '#18181B';
      ctx.fillRect(-1.2, 4.4, 4.0, 5.8);
      barrelTipX = 20.5;
      showMuzzle = true;
    }

    // 开火瞬间枪口闪光（仅射击类武器，零 shadowBlur）
    if (showMuzzle && muzzleFlash > 0.02) {
      var mf = clamp(muzzleFlash, 0, 1);
      var mR = 7.5 + mf * 7.5;
      var mfg = ctx.createRadialGradient(barrelTipX, 0, 1, barrelTipX, 0, mR);
      mfg.addColorStop(0, 'rgba(255, 255, 240, ' + (0.95 * mf).toFixed(2) + ')');
      mfg.addColorStop(0.5, 'rgba(255, 212, 71, ' + (0.72 * mf).toFixed(2) + ')');
      mfg.addColorStop(1, 'rgba(255, 140, 48, 0)');
      ctx.fillStyle = mfg;
      ctx.beginPath();
      ctx.arc(barrelTipX, 0, mR, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawPlayer(ctx, x, y, aimAngle, weaponId, opts) {
    if (!ctx) return;
    var o = opts || {};
    var angle = typeof aimAngle === 'number' ? aimAngle : 0;
    var aimCos = Math.cos(angle);
    var facing = o.facing != null ? (o.facing < 0 ? -1 : 1) : (aimCos < -0.05 ? -1 : 1);
    var movePhase = o.movePhase || 0;
    var isMoving = o.isMoving != null ? !!o.isMoving : (Math.abs(movePhase) > 0.001);
    var hitFlash = typeof o.hitFlash === 'number' ? o.hitFlash : (o.hitFlash ? 1 : 0);
    var recoil = o.recoil || 0;
    var muzzleFlash = typeof o.muzzleFlash === 'number' ? o.muzzleFlash : (o.muzzleFlash ? 1 : 0);
    var scale = o.scale || 1;
    var wType = classifyWeapon(weaponId);

    ctx.save();
    ctx.translate(x, y);
    if (scale !== 1) ctx.scale(scale, scale);

    if (o.invuln && Math.floor(movePhase * 4) % 2 === 0 && hitFlash <= 0) {
      ctx.globalAlpha = 0.55;
    }

    // 柔和接地阴影
    drawGroundShadow(ctx, 0, 17, 13.5, 5.2, 0.30);

    var bob = isMoving ? -Math.abs(Math.sin(movePhase)) * 3.2 : 0;
    var lean = isMoving ? facing * 0.11 : 0;
    var legSwing = isMoving ? Math.sin(movePhase) * 9.5 : 3.2;

    var ink = hitFlash > 0.05 ? '#FFFFFF' : '#111115';

    ctx.save();
    ctx.translate(0, bob);
    ctx.rotate(lean);

    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 双腿
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.lineTo(-legSwing * 0.62, 10);
    ctx.lineTo(-legSwing, 16.5);
    ctx.moveTo(0, 3);
    ctx.lineTo(legSwing * 0.62, 10);
    ctx.lineTo(legSwing, 16.5);
    ctx.stroke();

    // 躯干
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(0, 3.5);
    ctx.stroke();

    // 极简黑圆头
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(0, -20.5, 7.6, 0, TWO_PI);
    ctx.fill();

    // 根据武器类型自适应双臂姿态（双手抱罐/抱砖 vs 单手握持 vs 双手架枪）
    var shoulderY = -9.5;
    var localAim = angle - lean;
    var cosA = Math.cos(localAim);
    var sinA = Math.sin(localAim);
    var perpX = -sinA;
    var perpY = cosA;

    var gunAnchorX = cosA * 9.5;
    var gunAnchorY = shoulderY + 1.5 + sinA * 7.5;

    ctx.beginPath();
    if (wType === 'cola_barrel' || wType === 'pudding_wall') {
      // 双手抱住可乐桶或焦糖布丁砖的上下两侧
      var topGripX = gunAnchorX + cosA * 8 + perpX * (cosA < 0 ? 7 : -7);
      var topGripY = gunAnchorY + sinA * 8 + perpY * (cosA < 0 ? 7 : -7);
      var botGripX = gunAnchorX + cosA * 10 - perpX * (cosA < 0 ? 7 : -7);
      var botGripY = gunAnchorY + sinA * 10 - perpY * (cosA < 0 ? 7 : -7);
      ctx.moveTo(0, shoulderY);
      ctx.lineTo(topGripX * 0.55, shoulderY - 2.5);
      ctx.lineTo(topGripX, topGripY);
      ctx.moveTo(0, shoulderY);
      ctx.lineTo(botGripX * 0.55, shoulderY + 5.5);
      ctx.lineTo(botGripX, botGripY);
    } else if (wType === 'chip_grenade' || wType === 'pearl_pistol') {
      // 单手前伸持握，另一只手自然向后平衡
      var handX = gunAnchorX + (wType === 'chip_grenade' ? cosA * 4 : 0);
      var handY = gunAnchorY + (wType === 'chip_grenade' ? sinA * 4 : 0);
      ctx.moveTo(0, shoulderY);
      ctx.lineTo(handX * 0.52, shoulderY + 2.0);
      ctx.lineTo(handX, handY);
      ctx.moveTo(0, shoulderY);
      ctx.lineTo(-facing * 7.5, shoulderY + 5.5);
      ctx.lineTo(-facing * 10.5, shoulderY + 10.5);
    } else {
      // 双手持枪（pearl_uzi / popcorn_shotgun / milkshake_rail）
      var foreX = gunAnchorX + cosA * 11;
      var foreY = gunAnchorY + sinA * 11;
      ctx.moveTo(0, shoulderY);
      ctx.lineTo(gunAnchorX * 0.5 - facing * 1.5, shoulderY + 4.5);
      ctx.lineTo(gunAnchorX, gunAnchorY);
      ctx.moveTo(0, shoulderY);
      ctx.lineTo(foreX * 0.58, shoulderY + 4.2);
      ctx.lineTo(foreX, foreY);
    }
    ctx.stroke();

    // 绘制零食武器（朝向 aimAngle，向左瞄准自动垂直翻转不倒挂）
    ctx.save();
    ctx.translate(gunAnchorX, gunAnchorY);
    ctx.rotate(localAim);
    if (cosA < 0) {
      ctx.scale(1, -1);
    }
    drawSnackGun(ctx, wType, recoil, muzzleFlash, movePhase);
    ctx.restore();

    ctx.restore();
    ctx.restore();
  }

  /* ========================================================================
     7. 统一全局导出 window.CrisisSprites
     ======================================================================== */

  function clearCache() {
    spriteCache = Object.create(null);
    spriteCacheKeys.length = 0;
  }

  global.CrisisSprites = {
    drawCharacter: drawCharacter,
    drawPlayer: drawPlayer,
    clearCache: clearCache,
    CHARACTER_IDS: [
      'daidai_frog',
      'milk_elephant',
      'triceratops',
      'pterosaur',
      'stegosaurus',
      'ankylosaurus',
      'archaeopteryx',
      'mammoth',
      'hippo',
      'kangaroo',
      'laughing_naiwa'
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
