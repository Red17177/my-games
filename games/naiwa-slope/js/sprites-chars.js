/* ==========================================================================
   《奶蛙大雪崩 / Naiwa Slope》高精度软粘土角色与坐骑建模库
   文件：games/naiwa-slope/js/sprites-chars.js
   规范：
   - 纯原生 Canvas 2D，挂载 window.SlopeCharSprites，严禁 ES Module
   - 全程零画布阴影模糊，使用多层径向/线性渐变、柔光高光与局部 AO 营造软粘土 3D 体积感
   - 坐标约定：
     * 角色默认朝右 (+X)，支持 opts.facing (-1/1) 与 opts.scale (默认 1)
     * drawPlayer / drawMount 以躯干几何中心 (x, y) 为旋转轴，适配空中翻滚与斜坡倾角
     * drawCreature 默认以脚底触地点 (x, y) 为锚点（可传 opts.anchor='center' 居中）
   ========================================================================== */

(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;

  /* ========================================================================
     一、软粘土色板与数学工具
     ======================================================================== */

  var PAL = {
    naiwa: {
      hi: '#FFF7B8',
      mid: '#FCD247',
      warm: '#E59D23',
      deep: '#B06712'
    },
    naiwaWarm: {
      hi: '#FFEC9E',
      mid: '#FABF32',
      warm: '#E2861B',
      deep: '#AD550E'
    },
    archaeo: {
      hi: '#FFF9B8',
      mid: '#FFE147',
      warm: '#EEAF25',
      deep: '#BC7512'
    },
    milkFish: {
      hi: '#FFFCE6',
      mid: '#F6E2A0',
      warm: '#DCBA6B',
      deep: '#AE8940'
    },
    naifen: {
      hi: '#FFF3F5',
      mid: '#F7CDD5',
      warm: '#E2A8B3',
      deep: '#B97B88'
    },
    cream: {
      hi: '#FFFFFF',
      mid: '#F8F2E4',
      warm: '#E4D8C1',
      deep: '#BEB096'
    },
    atvBody: {
      hi: '#FFF5A8',
      mid: '#F9C932',
      warm: '#DD9116',
      deep: '#9E5A09'
    },
    board: {
      hi: '#FFF4A3',
      mid: '#F8C42C',
      warm: '#DC8E14',
      deep: '#9F5A0A'
    },
    snailShell: {
      hi: '#FFF5B0',
      mid: '#F8CF4B',
      warm: '#DE9B24',
      deep: '#A96611'
    }
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function getTime(opts) {
    if (opts && typeof opts.time === 'number') return opts.time;
    return 0;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var rad = Math.min(r || 0, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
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

  /* ========================================================================
     二、通用高精度软粘土着色原语（零画布阴影模糊）
     ======================================================================== */

  function makeClayGrad(ctx, cx, cy, r, pal, lx, ly) {
    var p = pal || PAL.naiwa;
    var ox = lx != null ? lx : -r * 0.30;
    var oy = ly != null ? ly : -r * 0.34;
    var g = ctx.createRadialGradient(cx + ox, cy + oy, r * 0.06, cx, cy, Math.max(1, r));
    g.addColorStop(0, p.hi);
    g.addColorStop(0.42, p.mid);
    g.addColorStop(0.78, p.warm);
    g.addColorStop(1, p.deep);
    return g;
  }

  function makePawGrad(ctx, x0, y0, x1, y1, isPink) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    if (isPink) {
      g.addColorStop(0, '#E3B2BA');
      g.addColorStop(0.42, '#7D6A6C');
      g.addColorStop(0.78, '#463A3B');
      g.addColorStop(1, '#292122');
    } else {
      g.addColorStop(0, '#D9A847');
      g.addColorStop(0.36, '#7E6542');
      g.addColorStop(0.74, '#433527');
      g.addColorStop(1, '#261D15');
    }
    return g;
  }

  function drawSoftAO(ctx, x, y, rx, ry, rot, alpha, rgb) {
    var a = alpha == null ? 0.24 : alpha;
    var c = rgb || '92, 54, 14';
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.scale(1, ry / Math.max(0.001, rx));
    var g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    g.addColorStop(0, 'rgba(' + c + ', ' + a.toFixed(3) + ')');
    g.addColorStop(0.62, 'rgba(' + c + ', ' + (a * 0.45).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(' + c + ', 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  function drawClayGloss(ctx, x, y, rx, ry, rot, alpha) {
    var a = alpha == null ? 0.40 : alpha;
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.scale(1, ry / Math.max(0.001, rx));
    var g = ctx.createRadialGradient(0, 0, rx * 0.05, 0, 0, rx);
    g.addColorStop(0, 'rgba(255, 255, 244, ' + a.toFixed(3) + ')');
    g.addColorStop(0.58, 'rgba(255, 253, 232, ' + (a * 0.48).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255, 252, 224, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  // 无缝融合奶油肚皮（边缘自然羽化进奶黄躯干）
  function drawBlendedBelly(ctx, cx, cy, rx, ry, rot, isPink) {
    ctx.save();
    ctx.translate(cx, cy);
    if (rot) ctx.rotate(rot);
    ctx.scale(1, ry / Math.max(0.001, rx));
    var g = ctx.createRadialGradient(-rx * 0.16, -rx * 0.18, rx * 0.06, 0, 0, rx);
    if (isPink) {
      g.addColorStop(0, 'rgba(255, 250, 251, 0.94)');
      g.addColorStop(0.58, 'rgba(250, 232, 236, 0.85)');
      g.addColorStop(0.84, 'rgba(236, 194, 203, 0.42)');
      g.addColorStop(1, 'rgba(226, 168, 179, 0)');
    } else {
      g.addColorStop(0, 'rgba(255, 253, 245, 0.96)');
      g.addColorStop(0.55, 'rgba(249, 238, 206, 0.88)');
      g.addColorStop(0.82, 'rgba(242, 212, 148, 0.44)');
      g.addColorStop(1, 'rgba(235, 185, 80, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }

  // 标志性奶蛙薄荷绿凸起眼眶 + 亮黑圆瞳 + 双高光
  function drawMintEye(ctx, x, y, r, lookX, lookY, rxScale, mode) {
    var sx = rxScale || 1;
    var lx = (lookX || 0) * r * 0.22;
    var ly = (lookY || 0) * r * 0.22;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, 1);

    // 眼眶底部极淡阴影，托起凸起粘土感
    drawSoftAO(ctx, 0, r * 0.30, r * 1.32, r * 1.15, 0, 0.20, '106, 68, 18');

    // 薄荷绿粘土眼眶
    var rimG = ctx.createRadialGradient(-r * 0.25, -r * 0.30, r * 0.10, 0, 0, r * 1.28);
    rimG.addColorStop(0, '#DBF0C4');
    rimG.addColorStop(0.58, '#A6CA8B');
    rimG.addColorStop(1, '#6D9056');
    ctx.fillStyle = rimG;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.24, 0, TWO_PI);
    ctx.fill();

    // 瞳孔大小（panic 时微缩）
    var pupilR = mode === 'panic' ? r * 0.56 : r * 0.80;
    ctx.fillStyle = '#151412';
    ctx.beginPath();
    ctx.arc(lx, ly, pupilR, 0, TWO_PI);
    ctx.fill();

    // 主高光 & 次反光点
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(lx - pupilR * 0.30, ly - pupilR * 0.30, Math.max(0.8, pupilR * 0.28), 0, TWO_PI);
    ctx.fill();

    ctx.fillStyle = 'rgba(220, 248, 224, 0.45)';
    ctx.beginPath();
    ctx.arc(lx + pupilR * 0.26, ly + pupilR * 0.28, Math.max(0.5, pupilR * 0.14), 0, TWO_PI);
    ctx.fill();

    // 睡眼 / 陶醉半阖眼皮
    if (mode === 'sleepy' || mode === 'bliss') {
      var lidDrop = mode === 'sleepy' ? r * 0.38 : r * 0.18;
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.28, 0, TWO_PI);
      ctx.clip();
      var lidG = ctx.createLinearGradient(0, -r * 1.3, 0, lidDrop);
      lidG.addColorStop(0, '#FCE06E');
      lidG.addColorStop(1, '#DDA028');
      ctx.fillStyle = lidG;
      ctx.beginPath();
      ctx.rect(-r * 1.4, -r * 1.4, r * 2.8, r * 1.4 + lidDrop);
      ctx.fill();
      ctx.strokeStyle = '#533919';
      ctx.lineWidth = Math.max(1.1, r * 0.22);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 1.1, lidDrop);
      ctx.quadraticCurveTo(0, lidDrop + (mode === 'sleepy' ? r * 0.22 : -r * 0.18), r * 1.1, lidDrop);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  // 狂笑弯月眯眼（图 2 / 图 3）
  function drawLaughEye(ctx, x, y, w, h, rot, intensity) {
    var k = intensity == null ? 1 : intensity;
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);

    // 挤起的眼窝柔和暗影
    drawSoftAO(ctx, 0, h * 0.35, w * 0.95, h * 0.72, 0, 0.18 * k, '135, 76, 15');

    ctx.strokeStyle = '#201812';
    ctx.lineWidth = Math.max(1.8, w * 0.30);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-w * 0.75, h * 0.25);
    ctx.quadraticCurveTo(0, -h * (0.85 + 0.22 * k), w * 0.75, h * 0.25);
    ctx.stroke();

    // 眼角笑纹高光
    ctx.strokeStyle = 'rgba(255, 246, 195, 0.55)';
    ctx.lineWidth = Math.max(0.8, w * 0.11);
    ctx.beginPath();
    ctx.moveTo(-w * 0.55, h * 0.60);
    ctx.quadraticCurveTo(0, h * 0.15, w * 0.55, h * 0.60);
    ctx.stroke();

    ctx.restore();
  }

  // 写实奶蛙大笑口腔（深酒红喉腔 + 弧形白牙 + 粉舌，对应图 2 / 图 3）
  function drawLaughMouth(ctx, x, y, rx, ry, rot, showLowerTeeth) {
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);

    // 口周柔和隆起阴影
    drawSoftAO(ctx, 0, ry * 0.16, rx * 1.18, ry * 1.12, 0, 0.22, '124, 68, 12');

    // 口腔外轮廓路径
    function mouthPath() {
      ctx.beginPath();
      ctx.moveTo(-rx, -ry * 0.24);
      ctx.bezierCurveTo(-rx * 0.45, -ry * 0.78, rx * 0.45, -ry * 0.78, rx, -ry * 0.24);
      ctx.bezierCurveTo(rx * 1.04, ry * 0.62, rx * 0.52, ry * 1.12, 0, ry * 1.10);
      ctx.bezierCurveTo(-rx * 0.52, ry * 1.12, -rx * 1.04, ry * 0.62, -rx, -ry * 0.24);
      ctx.closePath();
    }

    mouthPath();
    var cavG = ctx.createRadialGradient(0, ry * 0.15, ry * 0.1, 0, 0, Math.max(rx, ry) * 1.15);
    cavG.addColorStop(0, '#4E1820');
    cavG.addColorStop(0.55, '#2B0B10');
    cavG.addColorStop(1, '#190609');
    ctx.fillStyle = cavG;
    ctx.fill();

    // 裁剪内部绘舌头与上下牙列
    ctx.save();
    mouthPath();
    ctx.clip();

    // 温暖粉红舌头
    var tg = ctx.createRadialGradient(-rx * 0.1, ry * 0.55, ry * 0.08, 0, ry * 0.75, rx * 0.78);
    tg.addColorStop(0, '#EE838B');
    tg.addColorStop(0.65, '#CE5760');
    tg.addColorStop(1, '#8C2A32');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.ellipse(0, ry * 0.76, rx * 0.66, ry * 0.46, 0, 0, TWO_PI);
    ctx.fill();

    // 上排洁白弧形牙齿
    var utG = ctx.createLinearGradient(0, -ry * 0.75, 0, -ry * 0.15);
    utG.addColorStop(0, '#FFFFFF');
    utG.addColorStop(0.75, '#F4F1E8');
    utG.addColorStop(1, '#D7D0C2');
    ctx.fillStyle = utG;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.86, -ry * 0.55);
    ctx.quadraticCurveTo(0, -ry * 0.85, rx * 0.86, -ry * 0.55);
    ctx.lineTo(rx * 0.78, -ry * 0.14);
    ctx.quadraticCurveTo(0, -ry * 0.34, -rx * 0.78, -ry * 0.14);
    ctx.closePath();
    ctx.fill();

    // 下排弧形牙齿
    if (showLowerTeeth !== false) {
      ctx.fillStyle = '#ECE8DE';
      ctx.beginPath();
      ctx.moveTo(-rx * 0.62, ry * 0.98);
      ctx.quadraticCurveTo(0, ry * 1.12, rx * 0.62, ry * 0.98);
      ctx.lineTo(rx * 0.52, ry * 0.72);
      ctx.quadraticCurveTo(0, ry * 0.84, -rx * 0.52, ry * 0.72);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();

    // 极柔润唇缘高光
    ctx.strokeStyle = 'rgba(255, 224, 130, 0.38)';
    ctx.lineWidth = Math.max(1, rx * 0.10);
    ctx.beginPath();
    ctx.moveTo(-rx * 0.82, ry * 0.68);
    ctx.quadraticCurveTo(0, ry * 1.24, rx * 0.82, ry * 0.68);
    ctx.stroke();

    ctx.restore();
  }

  // 有机渐变三指奶蛙小手（由奶黄/淡粉渐变为深灰棕三指爪）
  function drawNaiwaPaw(ctx, x, y, angle, scale, spread, isPink) {
    var s = scale || 1;
    var sp = spread == null ? 0.42 : spread;
    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    ctx.scale(s, s);

    // 手掌底柔和投影
    drawSoftAO(ctx, 1, 1.8, 5.8, 4.4, 0, 0.24, '62, 38, 14');

    ctx.fillStyle = makePawGrad(ctx, -4, 0, 7.5, 0, isPink);
    // 掌心
    ctx.beginPath();
    ctx.ellipse(0.5, 0, 4.4, 3.6, 0, 0, TWO_PI);
    ctx.fill();

    // 三根圆润短指
    var angles = [-sp, 0, sp];
    for (var i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate(angles[i]);
      ctx.beginPath();
      ctx.ellipse(4.4, 0, 3.2, 1.42, 0, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // 指背细微柔光
    drawClayGloss(ctx, 0.5, -1.3, 2.5, 1.1, -0.15, 0.18);
    ctx.restore();
  }

  // 三趾灰棕奶蛙脚掌
  function drawNaiwaFoot(ctx, x, y, angle, scale, isPink) {
    var s = scale || 1;
    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    ctx.scale(s, s);

    ctx.fillStyle = makePawGrad(ctx, -4, -3, 9, 2, isPink);
    ctx.beginPath();
    ctx.moveTo(-4.5, -2.2);
    ctx.quadraticCurveTo(2.5, -3.5, 9.2, -0.4);
    ctx.quadraticCurveTo(10.5, 1.8, 7.6, 2.8);
    ctx.quadraticCurveTo(1.5, 3.4, -4.6, 2.4);
    ctx.quadraticCurveTo(-6.2, 0.2, -4.5, -2.2);
    ctx.closePath();
    ctx.fill();

    // 三枚脚趾轻微凸起高光
    for (var ti = 0; ti < 3; ti++) {
      ctx.fillStyle = isPink ? '#3B3031' : '#32261C';
      ctx.beginPath();
      ctx.ellipse(7.2 - ti * 1.1, 1.4 - ti * 0.9, 2.1, 1.05, 0.18, 0, TWO_PI);
      ctx.fill();
    }
    drawClayGloss(ctx, 1.5, -1.2, 3.4, 1.0, 0.08, 0.16);
    ctx.restore();
  }

  // 柔和粘土手臂（从肩部自然延展到末端并绘制手掌）
  function drawClayArm(ctx, sx, sy, ex, ey, wx, wy, rStart, rEnd, pal, pawScale, pawSpread, isPink) {
    var dx = wx - ex;
    var dy = wy - ey;
    var pawAng = Math.atan2(dy, dx);

    ctx.save();
    // 先画底层微弱阴影增加叠压体积
    ctx.strokeStyle = 'rgba(130, 74, 14, 0.22)';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = rStart * 2.02;
    ctx.beginPath();
    ctx.moveTo(sx, sy + 1.2);
    ctx.quadraticCurveTo(ex, ey + 1.5, wx, wy + 1.2);
    ctx.stroke();

    // 粘土渐变主臂体
    var armG = makeClayGrad(ctx, (sx + wx) * 0.5, (sy + wy) * 0.5, Math.hypot(wx - sx, wy - sy) * 0.95 + rStart, pal);
    ctx.strokeStyle = armG;
    ctx.lineWidth = rStart * 1.86;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(ex, ey, wx, wy);
    ctx.stroke();

    // 靠近手腕处略收细的柔光高光
    ctx.strokeStyle = 'rgba(255, 251, 224, 0.28)';
    ctx.lineWidth = Math.max(1.2, rEnd * 0.65);
    ctx.beginPath();
    ctx.moveTo(sx - 0.8, sy - rStart * 0.35);
    ctx.quadraticCurveTo(ex - 0.8, ey - rStart * 0.32, (ex + wx) * 0.5, (ey + wy) * 0.5 - rEnd * 0.35);
    ctx.stroke();

    drawNaiwaPaw(ctx, wx, wy, pawAng, pawScale || 0.88, pawSpread, isPink);
    ctx.restore();
  }

  // 偏黄软粘土滑雪板（配流线翘头、奶白条纹与深灰固定器）
  function drawYellowSnowboard(ctx, x, y, rot, len, boostTier) {
    var half = (len || 54) * 0.5;
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);

    // 底部雪面柔影
    drawSoftAO(ctx, 0, 5.2, half * 0.95, 4.2, 0, 0.26, '36, 56, 78');

    // 滑板金属钢边底座
    ctx.fillStyle = '#754308';
    ctx.beginPath();
    ctx.moveTo(-half + 2, 1.8);
    ctx.quadraticCurveTo(-half - 5, -2.5, -half - 3.5, -6.2);
    ctx.quadraticCurveTo(-half + 1, -2.5, -half + 6, -1.6);
    ctx.lineTo(half - 6, -1.6);
    ctx.quadraticCurveTo(half + 2, -2.4, half + 6.5, -8.5);
    ctx.quadraticCurveTo(half + 8.5, -4.2, half + 2, 1.8);
    ctx.closePath();
    ctx.fill();

    // 偏黄光滑板面
    var bG = ctx.createLinearGradient(-half, -6, half, 3);
    bG.addColorStop(0, '#E29618');
    bG.addColorStop(0.28, '#FCE062');
    bG.addColorStop(0.62, '#F7BE26');
    bG.addColorStop(1, '#FFF1A8');
    ctx.fillStyle = bG;
    ctx.beginPath();
    ctx.moveTo(-half + 1, 0.5);
    ctx.quadraticCurveTo(-half - 5.5, -3.5, -half - 3.2, -7.2);
    ctx.quadraticCurveTo(-half + 1.5, -3.6, -half + 6.5, -3.2);
    ctx.lineTo(half - 6, -3.2);
    ctx.quadraticCurveTo(half + 2.2, -3.8, half + 7.2, -9.8);
    ctx.quadraticCurveTo(half + 8.2, -5.0, half + 1.5, 0.5);
    ctx.closePath();
    ctx.fill();

    // 板面奶白流线饰条
    ctx.strokeStyle = 'rgba(255, 253, 240, 0.72)';
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-half * 0.68, -1.5);
    ctx.lineTo(half * 0.68, -1.5);
    ctx.stroke();

    // 两个卡通深灰卡扣固定器
    var bindXs = [-half * 0.34, half * 0.28];
    for (var i = 0; i < 2; i++) {
      var bx = bindXs[i];
      ctx.fillStyle = '#3A322B';
      ctx.beginPath();
      ctx.ellipse(bx, -3.0, 5.2, 2.2, 0, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#6B5C4E';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bx, -3.6, 3.4, Math.PI, 0);
      ctx.stroke();
    }

    // 加速滑行底部暖金摩擦光丝
    if ((boostTier || 0) > 0) {
      var glowA = Math.min(0.85, 0.35 + boostTier * 0.18);
      ctx.strokeStyle = boostTier >= 2
        ? 'rgba(255, 168, 42, ' + glowA.toFixed(2) + ')'
        : 'rgba(255, 236, 130, ' + glowA.toFixed(2) + ')';
      ctx.lineWidth = 2.0 + Math.min(2, boostTier * 0.6);
      ctx.beginPath();
      ctx.moveTo(-half - 10, 1.5);
      ctx.lineTo(half * 0.6, 1.5);
      ctx.stroke();
    }

    ctx.restore();
  }

  // 加速分级流光（零画布阴影模糊：径向渐变 + 破风弧 + 火花）
  function drawBoostAura(ctx, tier, time) {
    if (!tier || tier <= 0) return;
    var t = time || 0;
    var pulse = 0.5 + 0.5 * Math.sin(t * 16);
    var lvl = clamp(tier, 1, 4);

    ctx.save();
    // 1) 柔和底晕
    var r = 34 + lvl * 7 + pulse * 4;
    var bg = ctx.createRadialGradient(-4, 0, 6, -4, 0, r);
    if (lvl === 1) {
      bg.addColorStop(0, 'rgba(255, 248, 175, 0.22)');
      bg.addColorStop(0.65, 'rgba(251, 191, 36, 0.12)');
      bg.addColorStop(1, 'rgba(251, 191, 36, 0)');
    } else if (lvl === 2) {
      bg.addColorStop(0, 'rgba(255, 236, 130, 0.28)');
      bg.addColorStop(0.58, 'rgba(249, 115, 22, 0.18)');
      bg.addColorStop(1, 'rgba(234, 88, 12, 0)');
    } else {
      bg.addColorStop(0, 'rgba(255, 250, 196, 0.36)');
      bg.addColorStop(0.48, 'rgba(251, 146, 60, 0.24)');
      bg.addColorStop(0.80, 'rgba(239, 68, 68, 0.14)');
      bg.addColorStop(1, 'rgba(220, 38, 38, 0)');
    }
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(-4, 0, r, 0, TWO_PI);
    ctx.fill();

    // 2) 迎风破空音障弧
    ctx.lineCap = 'round';
    ctx.strokeStyle = lvl >= 3
      ? 'rgba(255, 245, 195, ' + (0.68 + pulse * 0.22).toFixed(2) + ')'
      : 'rgba(255, 244, 175, ' + (0.46 + pulse * 0.20).toFixed(2) + ')';
    ctx.lineWidth = 2.0 + lvl * 0.55;
    ctx.beginPath();
    ctx.arc(8, 0, 26 + lvl * 2.5, -0.78, 0.78);
    ctx.stroke();

    // 3) 后方速度拉丝气流
    var count = 2 + lvl;
    for (var i = 0; i < count; i++) {
      var yOff = (i - (count - 1) * 0.5) * 11;
      var len = 18 + lvl * 7 + Math.sin(t * 20 + i * 2.1) * 5;
      var sx = -18 - (i % 2) * 5;
      ctx.strokeStyle = (i % 2 === 0 && lvl >= 2)
        ? 'rgba(251, 146, 60, 0.65)'
        : 'rgba(255, 243, 166, 0.60)';
      ctx.lineWidth = 2.1 - (i % 2) * 0.5;
      ctx.beginPath();
      ctx.moveTo(sx, yOff);
      ctx.lineTo(sx - len, yOff + 1.5);
      ctx.stroke();
    }

    ctx.restore();
  }

  /* ========================================================================
     三、1. drawPlayer(ctx, x, y, angle, opts)
     支持 pose: 'sleep' | 'ski' | 'flip' | 'laugh' | 'crash'
     ======================================================================== */

  // 1A. 睡帽抱枕奶蛙（对照图 1 右中）
  function drawPlayerSleep(ctx, opts) {
    var t = getTime(opts);
    var breathe = Math.sin(t * 2.6) * 0.035;

    ctx.save();
    ctx.scale(1 + breathe * 0.6, 1 - breathe);

    // 底部柔和落地投影
    drawSoftAO(ctx, 0, 24, 21, 6.2, 0, 0.24, '88, 56, 18');

    // 蜷坐双小脚（深灰棕脚尖露在身下）
    drawNaiwaFoot(ctx, -9, 21, 0.16, 0.78);
    drawNaiwaFoot(ctx, 9, 21, -0.10, 0.78);

    // 梨形圆润奶蛙主体（头颈躯干无缝闭合贝塞尔）
    ctx.fillStyle = makeClayGrad(ctx, 0, 2, 27, PAL.naiwa);
    ctx.beginPath();
    ctx.moveTo(0, -21);
    ctx.bezierCurveTo(12, -21, 16, -12, 17, -2);
    ctx.bezierCurveTo(21, 9, 19, 21, 9, 22.5);
    ctx.bezierCurveTo(3, 23.5, -3, 23.5, -9, 22.5);
    ctx.bezierCurveTo(-19, 21, -21, 9, -17, -2);
    ctx.bezierCurveTo(-16, -12, -12, -21, 0, -21);
    ctx.closePath();
    ctx.fill();

    // 柔和奶油肚皮
    drawBlendedBelly(ctx, 1.5, 9, 13.5, 11.5, 0);
    // 左上哑光柔光
    drawClayGloss(ctx, -6.5, -8, 6.5, 4.0, -0.35, 0.34);

    // 睡眼惺忪表情（微弯薄荷睡眼 + 乖巧抿嘴 + 淡腮红）
    drawMintEye(ctx, -3.5, -9.2, 3.4, 0.1, 0.2, 0.96, 'sleepy');
    drawMintEye(ctx, 9.5, -8.8, 3.2, 0.1, 0.2, 0.88, 'sleepy');

    drawSoftAO(ctx, -7.8, -4.5, 3.2, 1.9, 0, 0.22, '232, 118, 86');
    drawSoftAO(ctx, 12.2, -4.4, 2.8, 1.8, 0, 0.22, '232, 118, 86');

    ctx.strokeStyle = '#533A1A';
    ctx.lineWidth = 1.45;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0.8, -4.8);
    ctx.quadraticCurveTo(3.5, -3.5, 6.2, -4.9);
    ctx.stroke();

    // 奶白软绵睡帽（翻边帽檐 + 左侧软垂长帽尾 + 圆毛球）
    var tailSway = Math.sin(t * 2.2) * 1.4;
    // 帽尾（垂向左侧）
    var capG = makeClayGrad(ctx, -7, -22, 24, PAL.cream, -4, -6);
    ctx.fillStyle = capG;
    ctx.beginPath();
    ctx.moveTo(-13.5, -13.5);
    ctx.bezierCurveTo(-14, -27, -2, -31.5, 11.5, -17.5);
    ctx.bezierCurveTo(6, -21.5, -6, -21, -13.5, -13.5);
    ctx.closePath();
    ctx.fill();

    // 下垂帽尖
    ctx.beginPath();
    ctx.moveTo(-11.5, -19.5);
    ctx.bezierCurveTo(-19, -23.5, -24.5, -14 + tailSway, -21.5, -7.5 + tailSway);
    ctx.bezierCurveTo(-18.5, -8.5 + tailSway, -16, -13.5, -10.5, -15.5);
    ctx.closePath();
    ctx.fill();

    // 帽尖绒球
    drawSoftAO(ctx, -22.2, -5.0 + tailSway, 4.2, 4.0, 0, 0.16, '110, 92, 68');
    ctx.fillStyle = makeClayGrad(ctx, -22.5, -6.2 + tailSway, 4.8, PAL.cream);
    ctx.beginPath();
    ctx.arc(-22.5, -6.2 + tailSway, 4.0, 0, TWO_PI);
    ctx.fill();
    drawClayGloss(ctx, -23.7, -7.5 + tailSway, 1.6, 1.1, -0.3, 0.55);

    // 帽檐厚实奶白卷边（带针织柔和压痕）
    drawSoftAO(ctx, 0.5, -13.2, 15.5, 3.6, -0.10, 0.22, '122, 84, 34');
    ctx.fillStyle = makeClayGrad(ctx, 0, -16.5, 16, PAL.cream);
    ctx.beginPath();
    ctx.moveTo(-14.8, -12.6);
    ctx.bezierCurveTo(-10, -19.2, 6, -20.2, 14.5, -14.8);
    ctx.bezierCurveTo(15.6, -13.0, 14.6, -10.4, 12.2, -11.2);
    ctx.bezierCurveTo(5.2, -14.4, -7.2, -14.0, -13.2, -9.8);
    ctx.bezierCurveTo(-15.5, -9.2, -16.2, -11.4, -14.8, -12.6);
    ctx.closePath();
    ctx.fill();
    drawClayGloss(ctx, -2, -16.6, 7.2, 1.8, -0.1, 0.52);

    // 怀里软糯方枕（奶白四捏角小枕头 + 柔和折痕）
    drawSoftAO(ctx, 2.5, 10.5, 12.2, 9.2, 0.04, 0.24, '124, 78, 22');
    ctx.save();
    ctx.translate(2.5, 8.2);
    ctx.rotate(0.04);
    ctx.fillStyle = makeClayGrad(ctx, 0, 0, 14, PAL.cream);
    ctx.beginPath();
    ctx.moveTo(-9.5, -6.8);
    ctx.quadraticCurveTo(0, -5.2, 9.5, -6.8);
    ctx.quadraticCurveTo(8.0, 0, 9.8, 7.0);
    ctx.quadraticCurveTo(0, 5.6, -9.8, 7.0);
    ctx.quadraticCurveTo(-8.0, 0, -9.5, -6.8);
    ctx.closePath();
    ctx.fill();
    // 枕头饱满褶皱暗影与高光
    drawSoftAO(ctx, 0, 1.5, 6.2, 2.8, 0.1, 0.12, '135, 118, 92');
    drawClayGloss(ctx, -2.5, -2.6, 5.2, 2.2, -0.15, 0.52);
    ctx.restore();

    // 左右胖手臂紧紧抱着小枕头两侧
    drawClayArm(ctx, -14.5, 1.5, -13.5, 9.0, -6.5, 9.5, 4.0, 3.2, PAL.naiwa, 0.78, 0.34, false);
    drawClayArm(ctx, 15.0, 1.5, 15.8, 8.5, 10.5, 9.2, 3.9, 3.1, PAL.naiwa, 0.78, 0.34, false);

    // 淡雅漂浮小 Zzz（轻度提示睡眠态）
    if (opts && opts.showZzz !== false) {
      var zp = (t * 0.65) % 1;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 250, 232, ' + (Math.sin(zp * Math.PI) * 0.85).toFixed(2) + ')';
      ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('Z', 14 + zp * 6, -22 - zp * 10);
      ctx.restore();
    }

    ctx.restore();
  }

  // 1B. 俯身冲坡大笑奶蛙（踩偏黄滑板，支持骑乘态适配）
  function drawPlayerSki(ctx, opts) {
    var t = getTime(opts);
    var boost = (opts && opts.boostTier) || 0;
    var ride = opts && opts.ride;
    var showBoard = opts && opts.showBoard !== undefined ? opts.showBoard : !ride;
    var bob = Math.sin(t * 14) * (boost > 0 ? 1.3 : 0.7);

    // 加速分级底晕与风流线
    if (boost > 0) drawBoostAura(ctx, boost, t);

    // 偏黄滑板（未骑乘坐骑时绘制）
    if (showBoard) {
      drawYellowSnowboard(ctx, 0, 25.5, 0.02, 56, boost);
    }

    ctx.save();
    ctx.translate(0, bob);

    // 屈膝双腿（俯冲平衡姿）
    ctx.fillStyle = makeClayGrad(ctx, -6, 16, 10, PAL.naiwa);
    ctx.beginPath();
    ctx.ellipse(-7.5, 16.5, 5.2, 6.8, -0.35, 0, TWO_PI);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(6.2, 16.5, 5.2, 6.8, 0.25, 0, TWO_PI);
    ctx.fill();

    drawNaiwaFoot(ctx, -9.5, 22.0, 0.08, 0.85);
    drawNaiwaFoot(ctx, 7.5, 22.0, -0.05, 0.85);

    // 后臂（左后伸展保持高速平衡）
    if (ride) {
      drawClayArm(ctx, -7, -2, -2, 6, 8, 6, 3.6, 2.9, PAL.naiwa, 0.78, 0.32, false);
    } else {
      var backWave = Math.sin(t * 11) * 2.2;
      drawClayArm(ctx, -10.5, -2, -19, -4 + backWave, -24.5, -7 + backWave, 3.8, 3.0, PAL.naiwa, 0.82, 0.48, false);
    }

    // 俯身前倾梨形奶黄躯干
    ctx.save();
    ctx.rotate(0.24 + Math.min(0.12, boost * 0.03));

    ctx.fillStyle = makeClayGrad(ctx, 0, 0, 26, PAL.naiwa);
    ctx.beginPath();
    ctx.moveTo(2, -23.5);
    ctx.bezierCurveTo(12.5, -22.5, 16.5, -13, 17.5, -2);
    ctx.bezierCurveTo(20.5, 8.5, 16.5, 19.5, 5.5, 20.5);
    ctx.bezierCurveTo(-5.5, 21.5, -16.5, 16, -16.5, 4);
    ctx.bezierCurveTo(-16.5, -7, -11, -15, -7, -20.5);
    ctx.bezierCurveTo(-4.5, -23.5, -1.5, -24, 2, -23.5);
    ctx.closePath();
    ctx.fill();

    // 饱满奶油肚皮
    drawBlendedBelly(ctx, 4.5, 6.5, 12.2, 11.2, 0.10);
    // 顶部缎面粘土高光
    drawClayGloss(ctx, -4.5, -11.5, 6.2, 3.4, -0.42, 0.38);

    // 冲坡兴奋大笑脸（高速时眼眸眯得更爽！）
    if (boost >= 2) {
      drawLaughEye(ctx, 3.2, -14.2, 4.6, 3.0, -0.12, 1.1);
      drawLaughEye(ctx, 11.5, -13.5, 3.8, 2.6, 0.10, 1.1);
    } else {
      drawMintEye(ctx, 2.2, -14.0, 3.6, 0.45, 0.05, 0.96);
      drawMintEye(ctx, 11.2, -13.5, 3.1, 0.45, 0.05, 0.78);
    }

    // 欢快大笑嘴（露出小白牙与粉红舌头）
    drawLaughMouth(ctx, 8.8, -7.2, 6.2, 4.6, 0.06, boost >= 1);

    // 迎风暖腮红
    drawSoftAO(ctx, 0.2, -9.2, 3.2, 2.0, 0, 0.24, '236, 112, 72');

    ctx.restore();

    // 前臂（冲坡前伸掌控平衡，骑乘时前抓握把/坐骑）
    if (ride) {
      drawClayArm(ctx, 7.5, -1.5, 14.5, 3.5, 18.5, 6.0, 3.9, 3.0, PAL.naiwa, 0.82, 0.28, false);
    } else {
      var frontWave = Math.cos(t * 11) * 1.8;
      drawClayArm(ctx, 6.5, -1.5, 15.5, 1.5 + frontWave, 22.5, -2.2 + frontWave, 4.0, 3.1, PAL.naiwa, 0.86, 0.46, false);
    }

    ctx.restore();
  }

  // 1C. 倒立蜷身翻滚奶蛙（对照图 1 倒立蜷身动作）
  function drawPlayerFlip(ctx, opts) {
    var t = getTime(opts);
    var boost = (opts && opts.boostTier) || 0;
    var ride = opts && opts.ride;
    var showBoard = opts && opts.showBoard !== undefined ? opts.showBoard : !ride;

    if (boost > 0) drawBoostAura(ctx, boost, t);

    // 旋转残影速度环（纯柔和渐变描边，无画布阴影模糊）
    ctx.save();
    ctx.lineCap = 'round';
    for (var ri = 0; ri < 2; ri++) {
      var a0 = t * 10 + ri * Math.PI;
      ctx.strokeStyle = ri === 0 ? 'rgba(255, 245, 178, 0.52)' : 'rgba(251, 191, 36, 0.36)';
      ctx.lineWidth = 2.6 - ri * 0.7;
      ctx.beginPath();
      ctx.arc(0, 0, 27 + ri * 4.5, a0, a0 + 1.45);
      ctx.stroke();
    }
    ctx.restore();

    // 蜷缩时贴紧脚底的偏黄滑板
    if (showBoard) {
      drawYellowSnowboard(ctx, 0, 21.5, -0.08, 46, boost);
    }

    // 蜷成超 Q 弹粘土球团的倒立/空翻躯干
    ctx.save();
    // 紧收的小短腿
    ctx.fillStyle = makeClayGrad(ctx, -8, 12, 9, PAL.naiwa);
    ctx.beginPath();
    ctx.ellipse(-9, 13.5, 5.2, 5.8, -0.6, 0, TWO_PI);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(9, 13.5, 5.2, 5.8, 0.6, 0, TWO_PI);
    ctx.fill();
    drawNaiwaFoot(ctx, -11.5, 17.5, 0.35, 0.78);
    drawNaiwaFoot(ctx, 11.5, 17.5, -0.35, 0.78);

    // 圆滚滚蜷曲主体
    ctx.fillStyle = makeClayGrad(ctx, 0, -1, 22, PAL.naiwa);
    ctx.beginPath();
    ctx.moveTo(0, -19.5);
    ctx.bezierCurveTo(14.5, -19.5, 20.5, -9, 19.5, 3);
    ctx.bezierCurveTo(18.5, 14, 10, 18.5, 0, 18.5);
    ctx.bezierCurveTo(-10, 18.5, -18.5, 14, -19.5, 3);
    ctx.bezierCurveTo(-20.5, -9, -14.5, -19.5, 0, -19.5);
    ctx.closePath();
    ctx.fill();

    // 翻滚中鼓出的奶油肚皮
    drawBlendedBelly(ctx, 0, 5.5, 13.5, 10.2, 0);
    drawClayGloss(ctx, -6.5, -10.5, 6.2, 3.5, -0.45, 0.40);

    // 倒立翻滚时的兴奋笑脸（贴合图 1 倒立捂腮/蜷滚萌感）
    drawMintEye(ctx, -5.8, -7.2, 3.6, 0.15, -0.20, 0.96);
    drawMintEye(ctx, 6.2, -7.2, 3.6, 0.15, -0.20, 0.96);
    drawLaughMouth(ctx, 0.2, -0.8, 5.6, 3.8, 0, false);

    // 双手紧紧抱膝/托腮蜷紧身体
    drawClayArm(ctx, -16, -1, -17, 7, -9.5, 9.5, 3.8, 3.0, PAL.naiwa, 0.80, 0.34, false);
    drawClayArm(ctx, 16, -1, 17, 7, 9.5, 9.5, 3.8, 3.0, PAL.naiwa, 0.80, 0.34, false);

    ctx.restore();
  }

  // 1D. 惊恐抱头奶蛙（对照图 1 左下惊恐抱头）
  function drawPlayerCrash(ctx, opts) {
    var t = getTime(opts);
    var tremble = Math.sin(t * 42) * 1.1;
    var ride = opts && opts.ride;
    var showBoard = opts && opts.showBoard !== undefined ? opts.showBoard : !ride;

    ctx.save();
    ctx.translate(tremble, 0);

    if (showBoard) {
      drawYellowSnowboard(ctx, -2, 26.5, -0.14, 52, 0);
    }

    drawSoftAO(ctx, 0, 24.5, 20, 5.6, 0, 0.24, '86, 52, 16');

    // 吓到劈叉外八的小腿脚
    ctx.fillStyle = makeClayGrad(ctx, -9, 17, 8, PAL.naiwa);
    ctx.beginPath();
    ctx.ellipse(-9.5, 17.5, 4.8, 6.2, 0.42, 0, TWO_PI);
    ctx.ellipse(9.5, 17.5, 4.8, 6.2, -0.42, 0, TWO_PI);
    ctx.fill();
    drawNaiwaFoot(ctx, -12.5, 22.8, 0.25, 0.82);
    drawNaiwaFoot(ctx, 12.5, 22.8, -0.25, 0.82);

    // 受惊微扁的梨形躯干
    ctx.fillStyle = makeClayGrad(ctx, 0, 2, 26, PAL.naiwaWarm);
    ctx.beginPath();
    ctx.moveTo(0, -21.5);
    ctx.bezierCurveTo(10.5, -21.5, 14.5, -13, 16.5, -2);
    ctx.bezierCurveTo(21.5, 9, 19.5, 20.5, 9, 22);
    ctx.bezierCurveTo(3, 23, -3, 23, -9, 22);
    ctx.bezierCurveTo(-19.5, 20.5, -21.5, 9, -16.5, -2);
    ctx.bezierCurveTo(-14.5, -13, -10.5, -21.5, 0, -21.5);
    ctx.closePath();
    ctx.fill();

    drawBlendedBelly(ctx, 0, 9.5, 14.2, 11.2, 0);
    drawClayGloss(ctx, -5, -11, 5.4, 3.0, -0.35, 0.34);

    // 惊恐瞪大薄荷眼（瞳孔微缩）
    drawMintEye(ctx, -5.8, -12.2, 3.9, 0, -0.1, 1.0, 'panic');
    drawMintEye(ctx, 5.8, -12.2, 3.9, 0, -0.1, 1.0, 'panic');

    // 惊吓竖椭圆大张嘴（对照图 1 惊恐 O 形尖叫）
    ctx.fillStyle = '#240B0E';
    ctx.beginPath();
    ctx.ellipse(0, -4.6, 4.2, 5.8, 0, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#D9646C';
    ctx.beginPath();
    ctx.ellipse(0, -1.2, 2.7, 2.0, 0, 0, TWO_PI);
    ctx.fill();

    // 双臂高举弯肘死死抱住脑袋两侧（图 1 灵魂动作）
    drawClayArm(ctx, -14.5, 2.5, -23.5, -8.5, -12.2, -16.2, 4.1, 3.2, PAL.naiwaWarm, 0.84, 0.38, false);
    drawClayArm(ctx, 14.5, 2.5, 23.5, -8.5, 12.2, -16.2, 4.1, 3.2, PAL.naiwaWarm, 0.84, 0.38, false);

    // 飞溅冷汗滴
    ctx.fillStyle = '#7DD3FC';
    ctx.beginPath();
    ctx.moveTo(15.5, -23.5);
    ctx.quadraticCurveTo(18.5, -19, 15.5, -17.5);
    ctx.quadraticCurveTo(12.5, -19, 15.5, -23.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(14.8, -19.8, 0.9, 0, TWO_PI);
    ctx.fill();

    // 头顶旋转眩晕小金星
    for (var si = 0; si < 3; si++) {
      var sa = t * 5.2 + si * (TWO_PI / 3);
      var sx = Math.cos(sa) * 14;
      var sy = -27.5 + Math.sin(sa) * 3.8;
      ctx.fillStyle = si % 2 === 0 ? '#FDE047' : '#FFF7CC';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.1, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
  }

  // 1E. 狂笑奶蛙（按 laughPhase 在图 2 仰天托腹 与 图 3 前倾捂肚 之间平滑切换）
  function drawPlayerLaugh(ctx, opts) {
    var t = getTime(opts);
    var rawPhase = opts && typeof opts.laughPhase === 'number' ? opts.laughPhase : t * 2.2;
    // blend = 0 => 图 2（仰天托腹狂笑），blend = 1 => 图 3（前倾捂肚狂笑）
    var blend = 0.5 - 0.5 * Math.cos(rawPhase * Math.PI);
    var boost = (opts && opts.boostTier) || 0;
    var ride = opts && opts.ride;
    var showBoard = opts && opts.showBoard !== undefined ? opts.showBoard : !ride;
    var jiggle = Math.sin(rawPhase * Math.PI * 4) * 1.1;

    if (boost > 0) drawBoostAura(ctx, boost, t);

    if (showBoard) {
      drawYellowSnowboard(ctx, 0, 26.5, lerp(-0.04, 0.06, blend), 54, boost);
    }

    ctx.save();
    ctx.translate(0, lerp(-1.2, 1.8, blend) + jiggle * 0.45);

    // 稳扎双腿与三趾脚掌（对应图 2 健硕站姿）
    ctx.fillStyle = makeClayGrad(ctx, -8, 16, 10, PAL.naiwa);
    ctx.beginPath();
    ctx.ellipse(-8.5, 16.5, 5.2, 7.6, lerp(0.18, 0.06, blend), 0, TWO_PI);
    ctx.ellipse(8.2, 16.5, 5.2, 7.6, lerp(-0.22, -0.08, blend), 0, TWO_PI);
    ctx.fill();
    drawNaiwaFoot(ctx, -10.5, 23.0, 0.08, 0.86);
    drawNaiwaFoot(ctx, 10.5, 23.0, -0.05, 0.86);

    // 躯干核心（仰天挺肚 -> 前倾躬身）
    var torsoPitch = lerp(-0.14, 0.22, blend);
    ctx.save();
    ctx.rotate(torsoPitch);

    // 梨形大肚皮一体化雕塑躯干
    var bellyPush = lerp(2.2, -1.0, blend);
    ctx.fillStyle = makeClayGrad(ctx, 0, 2, 28, PAL.naiwa);
    ctx.beginPath();
    ctx.moveTo(lerp(0, 4, blend), -24);
    ctx.bezierCurveTo(
      lerp(11, 15, blend), -22,
      lerp(16, 19, blend), -10,
      19.5 + bellyPush * 0.6, 3.5
    );
    ctx.bezierCurveTo(21 + bellyPush, 14.5, 13.5, 22, 1, 22.2);
    ctx.bezierCurveTo(-11.5, 22.4, -20, 15, -18.5, 2);
    ctx.bezierCurveTo(-17.5, -10, -12, -19, lerp(-8, -5, blend), -22.5);
    ctx.bezierCurveTo(lerp(-5, -1, blend), -24.5, lerp(-2, 2, blend), -24.5, lerp(0, 4, blend), -24);
    ctx.closePath();
    ctx.fill();

    // 巨大饱满奶油肚皮（随狂笑弹性微颤）
    var bRx = lerp(14.8, 13.8, blend) + jiggle * 0.4;
    var bRy = lerp(13.2, 11.4, blend) - jiggle * 0.35;
    drawBlendedBelly(ctx, lerp(2.8, 1.5, blend), lerp(5.5, 7.2, blend), bRx, bRy, lerp(-0.08, 0.12, blend));
    drawClayGloss(ctx, -6.5, -9, 6.2, 3.6, -0.4, 0.34);

    // 头部与表情区：图 2 仰天狂笑 <-> 图 3 前倾大笑
    ctx.save();
    ctx.translate(lerp(1.5, 4.2, blend), lerp(-18.5, -14.8, blend));
    ctx.rotate(lerp(-0.42, 0.24, blend));

    // 头部微凸轮廓过渡
    ctx.fillStyle = makeClayGrad(ctx, 0, 0, 13.5, PAL.naiwa);
    ctx.beginPath();
    ctx.ellipse(0, 0, 10.8, 9.6, 0, 0, TWO_PI);
    ctx.fill();
    drawClayGloss(ctx, -3.5, -4.5, 4.6, 2.2, -0.35, 0.34);

    // 笑成弯月的紧眯双眼
    drawLaughEye(ctx, lerp(-3.8, -4.8, blend), lerp(-3.6, -3.4, blend), 4.6, 2.8, lerp(-0.22, -0.16, blend), 1.2);
    drawLaughEye(ctx, lerp(5.6, 4.6, blend), lerp(-3.2, -4.0, blend), 4.4, 2.8, lerp(0.18, 0.24, blend), 1.2);

    // 标志性超大幅张口狂笑（白牙 + 粉舌）
    drawLaughMouth(
      ctx,
      lerp(2.0, 1.4, blend),
      lerp(1.6, 3.0, blend),
      lerp(6.8, 7.6, blend),
      lerp(5.2, 6.2, blend),
      lerp(-0.18, 0.12, blend),
      true
    );

    // 飞出的快乐笑泪水珠
    if (blend > 0.35) {
      ctx.fillStyle = 'rgba(125, 211, 252, ' + ((blend - 0.3) * 1.1).toFixed(2) + ')';
      ctx.beginPath();
      ctx.ellipse(-10.5, -1.5, 2.2, 1.1, -0.4, 0, TWO_PI);
      ctx.ellipse(11.2, -1.2, 2.2, 1.1, 0.4, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();

    // 双臂动态切换：
    // blend = 0（图 2）：双肘外展，双手稳托大肚皮两侧
    // blend = 1（图 3）：双臂内收交叉，双深棕三指爪紧紧捂在肚皮正中央！
    var lShoulderX = -14.5;
    var lShoulderY = lerp(-4.5, -4.0, blend);
    var lElbowX = lerp(-21.5, -18.5, blend);
    var lElbowY = lerp(4.5, 7.5, blend);
    var lWristX = lerp(-10.5, -3.5, blend);
    var lWristY = lerp(6.8, 10.5, blend);

    var rShoulderX = 14.5;
    var rShoulderY = lerp(-4.0, -2.5, blend);
    var rElbowX = lerp(21.5, 17.5, blend);
    var rElbowY = lerp(4.5, 7.8, blend);
    var rWristX = lerp(11.2, 5.2, blend);
    var rWristY = lerp(6.8, 10.2, blend);

    // 手掌压在肚皮上的柔和接触阴影
    drawSoftAO(ctx, lWristX + 1.5, lWristY + 1.5, 6.2, 4.6, 0.1, 0.22, '120, 74, 24');
    drawSoftAO(ctx, rWristX - 1.5, rWristY + 1.5, 6.2, 4.6, -0.1, 0.22, '120, 74, 24');

    drawClayArm(ctx, lShoulderX, lShoulderY, lElbowX, lElbowY, lWristX, lWristY, 4.4, 3.4, PAL.naiwa, 0.90, 0.36, false);
    drawClayArm(ctx, rShoulderX, rShoulderY, rElbowX, rElbowY, rWristX, rWristY, 4.4, 3.4, PAL.naiwa, 0.90, 0.36, false);

    ctx.restore();
    ctx.restore();
  }

  function drawPlayer(ctx, x, y, angle, opts) {
    if (!ctx) return;
    var o = opts || {};
    var pose = o.pose || 'ski';
    var scale = o.scale == null ? 1 : o.scale;
    var facing = o.facing == null ? 1 : (o.facing < 0 ? -1 : 1);

    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    if (facing < 0 || scale !== 1) ctx.scale(facing * scale, scale);

    switch (pose) {
      case 'sleep':
        drawPlayerSleep(ctx, o);
        break;
      case 'flip':
        drawPlayerFlip(ctx, o);
        break;
      case 'crash':
        drawPlayerCrash(ctx, o);
        break;
      case 'laugh':
        drawPlayerLaugh(ctx, o);
        break;
      case 'ski':
      default:
        drawPlayerSki(ctx, o);
        break;
    }

    ctx.restore();
  }

  /* ========================================================================
     四、2. drawMount(ctx, type, x, y, angle, opts)
     支持 'milk_fish' | 'long_naiwa' | 'archaeopteryx' | 'yellow_atv'
     ======================================================================== */

  // 2A. 奶鱼（对照图 4 右下：光滑奶黄海豹鱼身、圆黑眼、侧鳍贴地滑行）
  function drawMountMilkFish(ctx, opts) {
    var t = getTime(opts);
    var swim = opts && typeof opts.swimPhase === 'number' ? opts.swimPhase : t * 7.5;
    var tailWag = Math.sin(swim) * 5.2;
    var finGlide = Math.cos(swim) * 0.08;

    ctx.save();

    // 贴雪面流线柔影
    drawSoftAO(ctx, -2, 18.5, 44, 6.2, 0, 0.26, '44, 66, 88');

    // 远侧小鳍（身体另一侧微微露出增体积）
    ctx.fillStyle = makeClayGrad(ctx, 18, 12, 13, PAL.milkFish, -2, -2);
    ctx.beginPath();
    ctx.moveTo(22, 6);
    ctx.bezierCurveTo(32, 9, 34, 16, 23, 16.5);
    ctx.bezierCurveTo(16, 16.5, 14, 11, 22, 6);
    ctx.closePath();
    ctx.fill();

    // 优美分叉鱼尾（随滑行轻摆）
    ctx.save();
    ctx.translate(-34, 3);
    ctx.rotate(tailWag * 0.032);
    var tailG = makeClayGrad(ctx, -10, 0, 20, PAL.milkFish);
    ctx.fillStyle = tailG;
    ctx.beginPath();
    ctx.moveTo(4, -5);
    ctx.bezierCurveTo(-6, -12, -17, -17, -21, -12.5);
    ctx.bezierCurveTo(-17, -5, -13, -1, -12, 1);
    ctx.bezierCurveTo(-14, 4, -18, 9.5, -20.5, 13.5);
    ctx.bezierCurveTo(-15, 17, -4, 11, 5, 5.5);
    ctx.closePath();
    ctx.fill();
    drawClayGloss(ctx, -10, -7, 5.5, 2.2, -0.5, 0.34);
    ctx.restore();

    // 光滑流线奶黄海豹鱼躯干（一体化无缝贝塞尔）
    ctx.fillStyle = makeClayGrad(ctx, 4, -2, 46, PAL.milkFish, -12, -14);
    ctx.beginPath();
    ctx.moveTo(-36, 3);
    ctx.bezierCurveTo(-24, -10, -2, -19.5, 22, -17.5);
    ctx.bezierCurveTo(36, -16.2, 45, -8.5, 44.5, 1.5);
    ctx.bezierCurveTo(44, 11.2, 34, 17.5, 16, 18.2);
    ctx.bezierCurveTo(-6, 19, -24, 13.5, -36, 7.5);
    ctx.quadraticCurveTo(-39, 5.2, -36, 3);
    ctx.closePath();
    ctx.fill();

    // 柔亮奶白肚腹反光
    drawBlendedBelly(ctx, 11, 10.5, 25, 8.2, -0.04);

    // 鱼背大片丝滑粘土高光
    drawClayGloss(ctx, 8, -10.2, 22, 4.8, -0.06, 0.48);
    drawClayGloss(ctx, 31, -8.5, 7.5, 3.2, 0.25, 0.36);

    // 标志性圆滚纯黑大眼（对应图 4 奶鱼呆萌黑豆眼）
    var eyeX = 33.5;
    var eyeY = -5.5;
    drawSoftAO(ctx, eyeX, eyeY + 1.2, 4.6, 4.2, 0, 0.16, '138, 106, 46');
    ctx.fillStyle = '#151311';
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, 3.7, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.beginPath();
    ctx.arc(eyeX - 1.2, eyeY - 1.2, 1.25, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(eyeX + 1.1, eyeY + 1.1, 0.55, 0, TWO_PI);
    ctx.fill();

    // 远侧微露眼角弧（增加 3/4 立体感）
    ctx.fillStyle = '#1D1A17';
    ctx.beginPath();
    ctx.ellipse(42.2, -5.2, 1.5, 2.7, 0.12, 0, TWO_PI);
    ctx.fill();

    // 呆萌小鼻点与温顺微笑
    ctx.fillStyle = '#6B522A';
    ctx.beginPath();
    ctx.arc(40.2, -0.5, 0.95, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#6E5328';
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(35.5, 3.4);
    ctx.quadraticCurveTo(39.5, 4.8, 42.8, 2.4);
    ctx.stroke();

    // 近侧贴地滑行宽大胸鳍（带柔和根部阴影 + 雪花贴地擦痕）
    drawSoftAO(ctx, 8, 13.5, 16, 4.6, -0.15, 0.22, '145, 108, 42');
    ctx.save();
    ctx.translate(14, 7.5);
    ctx.rotate(finGlide);
    ctx.fillStyle = makeClayGrad(ctx, -4, 4, 18, PAL.milkFish, -4, -5);
    ctx.beginPath();
    ctx.moveTo(5, -2.5);
    ctx.bezierCurveTo(10, 4.5, 2, 12.2, -13.5, 11.2);
    ctx.bezierCurveTo(-18.5, 10.8, -19.5, 6.8, -13, 3.2);
    ctx.bezierCurveTo(-6, -0.5, 0, -4.5, 5, -2.5);
    ctx.closePath();
    ctx.fill();
    drawClayGloss(ctx, -4, 3.2, 6.2, 1.9, -0.22, 0.42);
    ctx.restore();

    // 贴地滑行碎雪花微沫
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    for (var si = 0; si < 3; si++) {
      var sp = (t * 8 + si * 2.1) % 1;
      ctx.beginPath();
      ctx.arc(-18 - sp * 16 - si * 4, 17.5 - Math.sin(sp * Math.PI) * 4.5, 2.0 * (1 - sp * 0.5), 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
  }

  // 2B. 长条奶蛙（对照图 1 底部：超长圆润奶黄躯干、奶油胸腹、四条短小灰棕脚、支持 sliding:true 趴腹滑行态）
  function drawMountLongNaiwa(ctx, opts) {
    var t = getTime(opts);
    var sliding = !!(opts && opts.sliding);
    var runPhase = opts && typeof opts.runPhase === 'number' ? opts.runPhase : t * 14;
    var dropY = sliding ? 5.5 : 0;

    ctx.save();
    ctx.translate(0, dropY);

    // 超长柔和投影
    drawSoftAO(ctx, -2, sliding ? 16.5 : 22.5, 68, sliding ? 5.8 : 7.0, 0, 0.26, '78, 52, 22');

    // 四条短小灰棕脚绘制函数
    function drawStubbyLeg(lx, ly, swingAng, isBackLayer) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(swingAng);
      ctx.fillStyle = isBackLayer ? '#8F6A2E' : makeClayGrad(ctx, 0, 3, 9, PAL.naiwa);
      ctx.beginPath();
      ctx.ellipse(0, 4.5, 4.1, 6.5, 0, 0, TWO_PI);
      ctx.fill();
      drawNaiwaFoot(ctx, 1.5, 10.2, sliding ? -0.45 : 0.04, 0.78);
      ctx.restore();
    }

    // 远侧两只短小灰棕脚
    if (sliding) {
      drawStubbyLeg(-46, 8.5, 1.18, true);
      drawStubbyLeg(34, 9.5, 1.10, true);
    } else {
      drawStubbyLeg(-46, 10.5, Math.sin(runPhase + Math.PI) * 0.42, true);
      drawStubbyLeg(34, 10.5, Math.sin(runPhase) * 0.42, true);
    }

    // 超长圆润圆柱香肠状奶黄躯干（图 1 灵魂造型）
    var bodyG = ctx.createLinearGradient(0, -18, 0, 18);
    bodyG.addColorStop(0, '#FFF6B2');
    bodyG.addColorStop(0.26, '#FCD148');
    bodyG.addColorStop(0.74, '#E49D24');
    bodyG.addColorStop(1, '#AE6814');
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    // 从后臀圆弧顺滑延展到前肩颈
    ctx.moveTo(-54, -15.5);
    ctx.lineTo(36, -16.5);
    // 淡定小奶蛙头部微凸（图 1 底部微微低头垂眼造型）
    ctx.bezierCurveTo(46, -17.5, 56, -21.5, 62.5, -15.5);
    ctx.bezierCurveTo(67.5, -10.8, 66.5, -3.5, 59.5, -1.5);
    // 饱满前突奶油胸腹弧线
    ctx.bezierCurveTo(65.5, 4.5, 62.5, 16.5, 47.5, 17.8);
    ctx.bezierCurveTo(36, 18.8, 28, 14.5, 18, 14.2);
    // 超长平直微鼓的腹部底线延伸至后臀
    ctx.lineTo(-48, 14.2);
    ctx.bezierCurveTo(-63.5, 14.2, -68.5, 6.5, -67.5, -1.5);
    ctx.bezierCurveTo(-66.5, -10.5, -61.5, -15.5, -54, -15.5);
    ctx.closePath();
    ctx.fill();

    // 后臀圆润球面高光与暗部修容
    drawSoftAO(ctx, -56, 7.5, 14, 7.5, 0.15, 0.18, '124, 68, 12');
    drawClayGloss(ctx, -10, -10.5, 46, 4.2, -0.01, 0.42);

    // 显著前突的饱满奶油胸腹（图 1 底部核心识别点！）
    drawBlendedBelly(ctx, 49.5, 7.2, 14.8, 10.6, 0.12);
    // 长躯干下腹淡淡奶白柔光
    drawBlendedBelly(ctx, -6, 9.5, 40, 4.6, 0);

    // 胸侧前肢短小垂抱感（伏地滑行时顺贴身侧）
    if (sliding) {
      drawStubbyLeg(-40, 10.2, 1.24, false);
      drawStubbyLeg(42, 11.2, 1.15, false);
    } else {
      drawStubbyLeg(-40, 11.2, Math.sin(runPhase) * 0.44, false);
      drawStubbyLeg(42, 11.2, Math.sin(runPhase + Math.PI) * 0.44, false);
    }

    // 淡定/佛系奶蛙表情（图 1 长条奶蛙灵魂豆绿小眼 + 佛系横嘴）
    drawMintEye(ctx, 54.5, -13.2, 2.7, 0.35, 0.15, 0.92, sliding ? 'bliss' : 'normal');
    drawMintEye(ctx, 62.2, -12.6, 2.2, 0.35, 0.15, 0.72, sliding ? 'bliss' : 'normal');

    ctx.strokeStyle = '#533818';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(55.8, -7.2);
    ctx.quadraticCurveTo(60.5, -6.4, 64.5, -7.8);
    ctx.stroke();

    // 趴腹滑行专属雪浪与贴地摩擦亮白雪雾
    if (sliding) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(54, 16.5);
      ctx.quadraticCurveTo(20, 18.2, -56, 15.8);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.80)';
      for (var wi = 0; wi < 4; wi++) {
        var wp = (t * 9 + wi * 0.25) % 1;
        var wx = 48 - wp * 118;
        var wy = 15.5 - Math.sin(wp * Math.PI) * 5.2;
        ctx.beginPath();
        ctx.arc(wx, wy, 2.4 * (1 - wp * 0.4), 0, TWO_PI);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  // 始祖鸟单根精细渐变羽片（零生硬黑边，内缘暖赭阴影 + 羽轴高光）
  function drawArchaeoFeather(ctx, len, wid, pal, shadeDark) {
    var g = ctx.createLinearGradient(0, -wid, len, wid);
    if (shadeDark) {
      g.addColorStop(0, '#F5C942');
      g.addColorStop(0.55, '#DC9A20');
      g.addColorStop(1, '#B36F12');
    } else {
      g.addColorStop(0, '#FFF7B5');
      g.addColorStop(0.45, '#FFE048');
      g.addColorStop(0.84, '#E8A522');
      g.addColorStop(1, '#CC8316');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -wid * 0.52);
    ctx.bezierCurveTo(len * 0.38, -wid * 0.96, len * 0.84, -wid * 0.65, len, 0);
    ctx.bezierCurveTo(len * 0.84, wid * 0.65, len * 0.38, wid * 0.96, 0, wid * 0.52);
    ctx.closePath();
    ctx.fill();

    // 柔和羽轴亮丝
    ctx.strokeStyle = shadeDark ? 'rgba(255, 240, 175, 0.30)' : 'rgba(255, 252, 224, 0.55)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.lineTo(len * 0.86, 0);
    ctx.stroke();

    // 极淡叠压轮廓区分层
    ctx.strokeStyle = 'rgba(164, 98, 16, 0.22)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
  }

  // 始祖鸟多层精细羽翼（3 层：初级飞羽扇 + 中覆羽 + 肩覆羽，对应图 5 翼羽细节图）
  function drawArchaeoWing(ctx, ox, oy, flapAngle, isFar) {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(flapAngle);
    if (isFar) ctx.scale(0.88, 0.88);

    // 第 1 层：8 根舒展扇形初级/次级长飞羽
    var primaryCount = 8;
    for (var i = 0; i < primaryCount; i++) {
      var frac = i / (primaryCount - 1);
      var fAng = lerp(-2.62, -1.08, frac);
      var fLen = lerp(30, 50, Math.sin(frac * Math.PI * 0.82 + 0.28));
      var fWid = lerp(4.6, 5.8, Math.sin(frac * Math.PI));
      ctx.save();
      ctx.translate(lerp(-6, 4, frac), lerp(-2, -14, frac));
      ctx.rotate(fAng);
      drawArchaeoFeather(ctx, fLen, fWid, PAL.archaeo, isFar);
      ctx.restore();
    }

    // 第 2 层：6 枚饱满中覆羽（瓦片叠压立体感）
    for (var j = 0; j < 6; j++) {
      var jFrac = j / 5;
      var jAng = lerp(-2.45, -1.25, jFrac);
      ctx.save();
      ctx.translate(lerp(-5, 3, jFrac), lerp(-1, -10, jFrac));
      ctx.rotate(jAng);
      drawArchaeoFeather(ctx, lerp(18, 28, Math.sin(jFrac * Math.PI * 0.85 + 0.2)), 4.6, PAL.archaeo, isFar);
      ctx.restore();
    }

    // 第 3 层：肩部柔顺前缘覆羽簇
    var edgeG = makeClayGrad(ctx, -4, -10, 22, PAL.archaeo);
    ctx.fillStyle = isFar ? '#DEA024' : edgeG;
    ctx.beginPath();
    ctx.moveTo(4, -2);
    ctx.bezierCurveTo(-2, -14, -14, -22, -24, -24);
    ctx.bezierCurveTo(-18, -12, -10, -4, 0, 3);
    ctx.closePath();
    ctx.fill();
    if (!isFar) {
      drawClayGloss(ctx, -9, -14, 9.5, 2.4, 0.65, 0.45);
    }

    ctx.restore();
  }

  // 始祖鸟黄爪与深棕弯爪（对应图 5 足部细节图：三前趾 + 一后趾 + 深棕锐爪）
  function drawArchaeoFoot(ctx, x, y, tilt, isFar) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    // 纤细暖黄鳞腿骨
    ctx.strokeStyle = isFar ? '#B87B18' : '#D99B26';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-4.5, 11.5);
    ctx.stroke();

    // 脚趾底座
    ctx.translate(-4.5, 11.5);
    var toes = [
      { ax: -7.5, ay: 1.5, cx: -10.5, cy: 3.0 }, // 后趾
      { ax: 6.5, ay: 2.2, cx: 10.0, cy: 3.6 },   // 外前趾
      { ax: 10.2, ay: 1.2, cx: 13.8, cy: 2.8 },  // 中长趾
      { ax: 8.2, ay: -0.6, cx: 11.6, cy: 1.0 }   // 内前趾
    ];
    for (var ti = 0; ti < toes.length; ti++) {
      var toe = toes[ti];
      ctx.strokeStyle = isFar ? '#BC7E1A' : '#E5AA2D';
      ctx.lineWidth = ti === 2 ? 3.2 : 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(toe.ax, toe.ay);
      ctx.stroke();

      // 深栗棕尖弯爪
      ctx.fillStyle = '#4B2B14';
      ctx.beginPath();
      ctx.moveTo(toe.ax - 0.5, toe.ay - 1.2);
      ctx.quadraticCurveTo(toe.cx, toe.ay - 0.8, toe.cx, toe.cy);
      ctx.quadraticCurveTo(toe.ax + 1.2, toe.ay + 1.1, toe.ax - 0.5, toe.ay + 1.0);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  // 2C. 奶蛙始祖鸟（对照图 5：精细分层黄羽翼 + 长羽尾 + 薄荷眼圈 + 黄爪，按 wingPhase 扑翼）
  function drawMountArchaeopteryx(ctx, opts) {
    var t = getTime(opts);
    var wp = opts && typeof opts.wingPhase === 'number' ? opts.wingPhase : t * 9.5;
    var flap = Math.sin(wp);
    var farFlap = Math.sin(wp - 0.42);
    var bodyLift = -flap * 2.8;

    ctx.save();
    ctx.translate(0, bodyLift);

    // 1) 长羽尾（左右对称 6 对金黄尾羽，随振翅微摆）
    ctx.save();
    ctx.translate(-16, 4);
    ctx.rotate(0.28 + flap * 0.10);
    for (var ti = 0; ti < 6; ti++) {
      var tf = ti / 5;
      var tx = -tf * 26;
      var tLen = lerp(16, 24, tf);
      ctx.save();
      ctx.translate(tx, 0);
      ctx.rotate(Math.PI + 0.34 - tf * 0.14);
      drawArchaeoFeather(ctx, tLen, 3.8, PAL.archaeo, true);
      ctx.restore();
      ctx.save();
      ctx.translate(tx, 0);
      ctx.rotate(Math.PI - 0.34 + tf * 0.14);
      drawArchaeoFeather(ctx, tLen, 3.8, PAL.archaeo, false);
      ctx.restore();
    }
    // 尾尖主羽
    ctx.save();
    ctx.translate(-26, 0);
    ctx.rotate(Math.PI);
    drawArchaeoFeather(ctx, 24, 4.4, PAL.archaeo, false);
    ctx.restore();
    ctx.restore();

    // 2) 远侧背景黄羽翼
    drawArchaeoWing(ctx, 2, -6, 0.25 + farFlap * 0.56, true);

    // 3) 远侧黄爪腿
    drawArchaeoFoot(ctx, -2, 13, 0.18 + flap * 0.12, true);

    // 4) 优雅鸟龙身躯与 S 形颈部
    ctx.fillStyle = makeClayGrad(ctx, 4, -2, 32, PAL.archaeo, -6, -12);
    ctx.beginPath();
    ctx.moveTo(-20, 4);
    ctx.bezierCurveTo(-14, -8, 0, -13, 12, -19);
    ctx.bezierCurveTo(18, -24, 24, -30, 32, -28.5);
    ctx.bezierCurveTo(42, -26.5, 45.5, -20.5, 42, -16.5);
    ctx.bezierCurveTo(37, -13.5, 29, -15, 24, -10.5);
    ctx.bezierCurveTo(24.5, 2.5, 17, 14.5, 2, 16.5);
    ctx.bezierCurveTo(-10, 18, -20, 12, -20, 4);
    ctx.closePath();
    ctx.fill();

    // 奶油绒毛蓬松胸腹（图 5 细密软绒胸羽感）
    drawBlendedBelly(ctx, 14.5, 2.5, 12.2, 13.5, -0.32);
    ctx.fillStyle = 'rgba(255, 250, 224, 0.72)';
    for (var di = 0; di < 4; di++) {
      ctx.beginPath();
      ctx.ellipse(21 - di * 3.5, -4 + di * 4.5, 4.5, 2.2, 0.55, 0, TWO_PI);
      ctx.fill();
    }

    // 羽腿股部绒毛 + 近侧黄爪
    ctx.fillStyle = makeClayGrad(ctx, -4, 12, 9, PAL.archaeo);
    ctx.beginPath();
    ctx.ellipse(-4.5, 12.5, 6.2, 7.2, 0.28, 0, TWO_PI);
    ctx.fill();
    drawArchaeoFoot(ctx, -6, 15.5, 0.26 + flap * 0.14, false);

    // 5) 头部细节（图 5 头部面板：尖翘脑后冠羽 + 奶蛙微笑吻部 + 薄荷眼圈大黑瞳）
    ctx.save();
    ctx.translate(29, -23);
    // 脑后飘逸金黄小冠羽（5 根后掠羽簇）
    ctx.fillStyle = '#FFE24A';
    for (var ci = 0; ci < 5; ci++) {
      ctx.save();
      ctx.translate(-5 - ci * 1.4, -4.5 + ci * 2.5);
      ctx.rotate(-2.55 - ci * 0.18);
      ctx.beginPath();
      ctx.moveTo(0, -1.6);
      ctx.quadraticCurveTo(5.5, -2.2, 9.5 - ci * 0.6, 0);
      ctx.quadraticCurveTo(5.5, 2.2, 0, 1.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 头部柔和缎面高光
    drawClayGloss(ctx, 1.5, -4.2, 6.5, 2.5, 0.15, 0.44);

    // 标志性薄荷绿眼圈大眼
    drawMintEye(ctx, 3.2, -1.5, 3.6, 0.30, 0.02, 0.98);

    // 小鼻孔与平滑笑嘴线
    ctx.fillStyle = '#3C2810';
    ctx.beginPath();
    ctx.arc(10.8, -0.8, 0.9, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = '#3B250C';
    ctx.lineWidth = 1.45;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(5.2, 2.6);
    ctx.quadraticCurveTo(10.2, 3.0, 13.8, 2.2);
    ctx.stroke();
    ctx.restore();

    // 6) 近侧主羽翼（大幅振翅扑翼，视觉层次最丰富）
    drawArchaeoWing(ctx, -2, -2, 0.08 + flap * 0.68, false);

    ctx.restore();
  }

  // 2D. 粗纹深灰越野胎（用于偏黄 ATV）
  function drawOffroadTire(ctx, cx, cy, r, spin) {
    ctx.save();
    ctx.translate(cx, cy);

    // 轮胎接地阴影
    drawSoftAO(ctx, 0, r * 0.95, r * 0.92, r * 0.28, 0, 0.30, '24, 30, 38');

    ctx.rotate(spin);

    // 外圈 12 枚粗犷越野齿纹凸块
    var lugs = 12;
    ctx.fillStyle = '#1E2227';
    for (var i = 0; i < lugs; i++) {
      var a = (i / lugs) * TWO_PI;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(r * 0.86, -2.9);
      ctx.lineTo(r * 1.10, -2.1);
      ctx.lineTo(r * 1.10, 2.1);
      ctx.lineTo(r * 0.86, 2.9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 深灰厚实轮胎侧壁
    var tireG = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.15, 0, 0, r);
    tireG.addColorStop(0, '#525A65');
    tireG.addColorStop(0.55, '#333941');
    tireG.addColorStop(1, '#1B1E23');
    ctx.fillStyle = tireG;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.95, 0, TWO_PI);
    ctx.fill();

    // 轮胎暗凹内缘
    ctx.strokeStyle = 'rgba(18, 20, 24, 0.65)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.60, 0, TWO_PI);
    ctx.stroke();

    // 偏黄软粘土轮毂
    ctx.fillStyle = makeClayGrad(ctx, 0, 0, r * 0.56, PAL.atvBody);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.52, 0, TWO_PI);
    ctx.fill();

    // 5 颗轮毂螺丝 + 中心轴帽
    ctx.fillStyle = '#4B3A1F';
    for (var bi = 0; bi < 5; bi++) {
      var ba = (bi / 5) * TWO_PI;
      ctx.beginPath();
      ctx.arc(Math.cos(ba) * r * 0.30, Math.sin(ba) * r * 0.30, 1.35, 0, TWO_PI);
      ctx.fill();
    }
    ctx.fillStyle = '#333840';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.16, 0, TWO_PI);
    ctx.fill();

    ctx.restore();
  }

  // 2D. 偏黄卡通越野摩托/ATV（奶黄车身、粗纹深灰越野胎、黄色大灯、防滚架、排气管喷火）
  function drawMountYellowATV(ctx, opts) {
    var t = getTime(opts);
    var boost = (opts && opts.boostTier) || 0;
    var wheelSpin = opts && typeof opts.wheelPhase === 'number' ? opts.wheelPhase : t * 14;
    var flameT = opts && typeof opts.flamePhase === 'number' ? opts.flamePhase : t * 24;
    var bounce = Math.sin(t * 20) * 0.9;

    ctx.save();

    // 1) 排气管喷射多层动画火焰（在车尾下方，无画布阴影模糊）
    ctx.save();
    ctx.translate(-46, 7 + bounce * 0.5);
    var flameLen = 22 + boost * 10 + Math.sin(flameT) * 6 + Math.cos(flameT * 1.9) * 3;
    var flameWid = 7.5 + boost * 1.8 + Math.sin(flameT * 1.3) * 1.4;

    // 外焰（炽橙红）
    var fOutG = ctx.createLinearGradient(0, 0, -flameLen, 0);
    fOutG.addColorStop(0, 'rgba(255, 136, 24, 0.92)');
    fOutG.addColorStop(0.65, 'rgba(239, 68, 68, 0.78)');
    fOutG.addColorStop(1, 'rgba(220, 38, 38, 0)');
    ctx.fillStyle = fOutG;
    ctx.beginPath();
    ctx.moveTo(2, -flameWid * 0.65);
    ctx.bezierCurveTo(-flameLen * 0.45, -flameWid * 1.15, -flameLen * 0.8, -flameWid * 0.35, -flameLen, 0);
    ctx.bezierCurveTo(-flameLen * 0.8, flameWid * 0.45, -flameLen * 0.45, flameWid * 1.15, 2, flameWid * 0.65);
    ctx.closePath();
    ctx.fill();

    // 中焰（亮明黄）
    ctx.fillStyle = 'rgba(254, 224, 71, 0.92)';
    ctx.beginPath();
    ctx.moveTo(1, -flameWid * 0.42);
    ctx.quadraticCurveTo(-flameLen * 0.45, -flameWid * 0.58, -flameLen * 0.68, 0);
    ctx.quadraticCurveTo(-flameLen * 0.45, flameWid * 0.58, 1, flameWid * 0.42);
    ctx.closePath();
    ctx.fill();

    // 白炽核心
    ctx.fillStyle = '#FFFDF0';
    ctx.beginPath();
    ctx.ellipse(-4, 0, flameLen * 0.22, flameWid * 0.26, 0, 0, TWO_PI);
    ctx.fill();

    // 飞溅火火星子
    for (var ei = 0; ei < 3; ei++) {
      var ep = (t * 6.5 + ei * 0.33) % 1;
      ctx.fillStyle = ei === 0 ? 'rgba(255, 244, 170, 0.85)' : 'rgba(251, 146, 60, 0.80)';
      ctx.beginPath();
      ctx.arc(-8 - ep * (flameLen + 12), Math.sin(ep * 10 + ei * 2) * 5.5, 1.9 * (1 - ep * 0.6), 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();

    // 2) 黄色大灯前照柔光锥（纯线性渐变，无画布阴影模糊）
    ctx.save();
    var beamG = ctx.createLinearGradient(44, -8, 124, 10);
    beamG.addColorStop(0, 'rgba(255, 245, 155, 0.44)');
    beamG.addColorStop(0.55, 'rgba(255, 232, 102, 0.16)');
    beamG.addColorStop(1, 'rgba(255, 224, 80, 0)');
    ctx.fillStyle = beamG;
    ctx.beginPath();
    ctx.moveTo(45, -12 + bounce);
    ctx.lineTo(122, -26 + bounce);
    ctx.lineTo(124, 18 + bounce);
    ctx.lineTo(45, -2 + bounce);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 3) 车身与避震底盘（随路面轻弹）
    ctx.save();
    ctx.translate(0, bounce);

    // 深灰底盘大梁 + 排气管本体
    ctx.fillStyle = '#2B3038';
    ctx.beginPath();
    ctx.moveTo(-36, 4);
    ctx.lineTo(36, 4);
    ctx.lineTo(32, 15);
    ctx.lineTo(-32, 15);
    ctx.closePath();
    ctx.fill();

    // 后排气管（金属灰管体）
    var pipeG = ctx.createLinearGradient(-46, 3, -46, 11);
    pipeG.addColorStop(0, '#8A94A3');
    pipeG.addColorStop(0.5, '#4A515C');
    pipeG.addColorStop(1, '#22262C');
    ctx.fillStyle = pipeG;
    ctx.beginPath();
    ctx.moveTo(-26, 7);
    ctx.lineTo(-47, 3.5);
    ctx.lineTo(-47, 10.5);
    ctx.lineTo(-26, 12.5);
    ctx.closePath();
    ctx.fill();

    // 前后螺旋避震弹簧
    ctx.strokeStyle = '#EAB308';
    ctx.lineWidth = 3.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.lineTo(-29, 14);
    ctx.moveTo(24, 0);
    ctx.lineTo(31, 14);
    ctx.stroke();

    // 黄色金属防滚架（3D 管状立体高光，环绕驾驶座上方）
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 管体深色底边
    ctx.strokeStyle = '#A6630B';
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    ctx.moveTo(-33, -6);
    ctx.quadraticCurveTo(-30, -35, -8, -36);
    ctx.lineTo(14, -34);
    ctx.quadraticCurveTo(26, -32, 30, -10);
    ctx.stroke();
    // 管体奶黄主色
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 4.4;
    ctx.stroke();
    // 管体顶面柔光
    ctx.strokeStyle = 'rgba(255, 252, 212, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-31, -11);
    ctx.quadraticCurveTo(-28, -33.5, -8, -34.5);
    ctx.lineTo(14, -32.6);
    ctx.stroke();
    // 防滚架中竖撑杆
    ctx.strokeStyle = '#D99214';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-8, -35);
    ctx.lineTo(-10, -8);
    ctx.stroke();

    // 奶黄厚实软粘土车身与翼子板
    ctx.fillStyle = makeClayGrad(ctx, 4, -6, 48, PAL.atvBody, -10, -16);
    ctx.beginPath();
    // 后翼子板
    ctx.moveTo(-46, -2);
    ctx.bezierCurveTo(-45, -13, -34, -16, -22, -14);
    // 座垫凹槽
    ctx.lineTo(-4, -10);
    ctx.lineTo(14, -14);
    // 前引擎盖与粗壮前翼子板
    ctx.bezierCurveTo(28, -19, 44, -16, 48, -6);
    ctx.bezierCurveTo(49, 0, 44, 5, 36, 5);
    // 前轮拱切口
    ctx.quadraticCurveTo(29, -3, 18, 5);
    ctx.lineTo(-14, 6);
    // 后轮拱切口
    ctx.quadraticCurveTo(-28, -3, -38, 4);
    ctx.quadraticCurveTo(-45, 4, -46, -2);
    ctx.closePath();
    ctx.fill();

    // 车身饱满丝滑高光与侧引擎装饰条
    drawClayGloss(ctx, 26, -12.5, 13, 3.2, 0.14, 0.46);
    drawClayGloss(ctx, -31, -11.5, 9, 2.6, -0.10, 0.36);

    // 侧散热格栅与软胶脚踏板
    ctx.fillStyle = '#3B342B';
    roundRectPath(ctx, -10, -4, 22, 9, 4);
    ctx.fill();
    ctx.strokeStyle = '#6B5E4E';
    ctx.lineWidth = 1.4;
    for (var gi = 0; gi < 3; gi++) {
      ctx.beginPath();
      ctx.moveTo(-5 + gi * 6, -2);
      ctx.lineTo(-5 + gi * 6, 3);
      ctx.stroke();
    }

    // 舒适深炭灰软皮座垫
    ctx.fillStyle = '#312A24';
    ctx.beginPath();
    ctx.moveTo(-22, -12);
    ctx.quadraticCurveTo(-8, -15, 8, -12.5);
    ctx.quadraticCurveTo(10, -8, 4, -7.5);
    ctx.lineTo(-20, -7.5);
    ctx.closePath();
    ctx.fill();
    drawClayGloss(ctx, -7, -12, 8, 1.4, 0, 0.20);

    // 车把与橡胶握把
    ctx.strokeStyle = '#4B525C';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(22, -13);
    ctx.lineTo(18, -22);
    ctx.lineTo(11, -21);
    ctx.stroke();
    ctx.strokeStyle = '#1E1B18';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(14, -21.5);
    ctx.lineTo(9, -20.8);
    ctx.stroke();

    // 前防撞护杠
    ctx.strokeStyle = '#3A4048';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(45, -3);
    ctx.lineTo(52, -1);
    ctx.lineTo(49, 7);
    ctx.lineTo(40, 7);
    ctx.stroke();

    // 亮黄色圆形大灯（带金属灯圈与柔和发光灯芯）
    ctx.fillStyle = '#464C54';
    ctx.beginPath();
    ctx.ellipse(45.5, -7.5, 4.8, 6.2, -0.12, 0, TWO_PI);
    ctx.fill();
    var lampG = ctx.createRadialGradient(47.2, -8.2, 0.8, 46.5, -7.5, 5.4);
    lampG.addColorStop(0, '#FFFFFF');
    lampG.addColorStop(0.45, '#FEF08A');
    lampG.addColorStop(1, '#F59E0B');
    ctx.fillStyle = lampG;
    ctx.beginPath();
    ctx.ellipse(46.8, -7.5, 3.6, 4.8, -0.12, 0, TWO_PI);
    ctx.fill();

    ctx.restore();

    // 4) 前后大号粗纹深灰越野胎（置于前景压实抓地感）
    drawOffroadTire(ctx, -29, 13.5, 14.2, wheelSpin);
    drawOffroadTire(ctx, 31, 13.5, 14.2, wheelSpin);

    ctx.restore();
  }

  function drawMount(ctx, type, x, y, angle, opts) {
    if (!ctx) return;
    var o = opts || {};
    var scale = o.scale == null ? 1 : o.scale;
    var facing = o.facing == null ? 1 : (o.facing < 0 ? -1 : 1);

    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    if (facing < 0 || scale !== 1) ctx.scale(facing * scale, scale);

    switch (type) {
      case 'milk_fish':
        drawMountMilkFish(ctx, o);
        break;
      case 'long_naiwa':
        drawMountLongNaiwa(ctx, o);
        break;
      case 'archaeopteryx':
        drawMountArchaeopteryx(ctx, o);
        break;
      case 'yellow_atv':
        drawMountYellowATV(ctx, o);
        break;
      default:
        drawMountMilkFish(ctx, o);
        break;
    }

    ctx.restore();
  }

  /* ========================================================================
     五、3. drawCreature(ctx, type, x, y, opts)
     支持 'milk_snail' | 'cameo_cake' | 'cameo_chips' | 'naifen'
     默认 (x, y) 为底部触地中心（传 opts.anchor='center' 则以中心对齐）
     ======================================================================== */

  // 3A. 奶蜗牛（对照图 1 左上：螺旋黄壳 + 萌触角）
  function drawCreatureMilkSnail(ctx, opts) {
    var t = getTime(opts);
    var creep = Math.sin(t * 4.2) * 1.0;
    var antSway = Math.sin(t * 5.0) * 0.14;

    ctx.save();
    // 地面柔影
    drawSoftAO(ctx, 0, 0, 21, 4.4, 0, 0.24, '88, 58, 16');

    // 1) 圆润螺旋黄壳（位于后背，多层旋涡浮雕立体感）
    ctx.save();
    ctx.translate(-5.5, -14.5 + creep * 0.25);
    ctx.fillStyle = makeClayGrad(ctx, 0, 0, 14.5, PAL.snailShell, -4, -5);
    ctx.beginPath();
    ctx.arc(0, 0, 12.6, 0, TWO_PI);
    ctx.fill();

    // 立体螺旋纹（柔和暖褐凹线 + 亮奶黄凸缘）
    ctx.strokeStyle = 'rgba(154, 92, 16, 0.48)';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (var s = 0; s <= 34; s++) {
      var ang = s * 0.34;
      var rad = 1.6 + s * 0.29;
      var sx = Math.cos(ang) * rad;
      var sy = Math.sin(ang) * rad;
      if (s === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 250, 206, 0.45)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (var s2 = 4; s2 <= 30; s2++) {
      var ang2 = s2 * 0.34;
      var rad2 = 0.6 + s2 * 0.29;
      var sx2 = Math.cos(ang2) * rad2 - 0.6;
      var sy2 = Math.sin(ang2) * rad2 - 0.6;
      if (s2 === 4) ctx.moveTo(sx2, sy2);
      else ctx.lineTo(sx2, sy2);
    }
    ctx.stroke();

    drawClayGloss(ctx, -4.5, -5.2, 4.8, 2.6, -0.45, 0.44);
    ctx.restore();

    // 2) 软糯奶黄蜗牛躯体（滑行足底 + 抬起萌头）
    ctx.fillStyle = makeClayGrad(ctx, 5, -8, 22, PAL.naiwa, -4, -6);
    ctx.beginPath();
    ctx.moveTo(-18 - creep * 0.4, -1.5);
    ctx.bezierCurveTo(-15, -7.5, 0, -9.5, 6.5, -13.5);
    ctx.bezierCurveTo(9.5, -20.5, 19.5, -21, 21.5, -13);
    ctx.bezierCurveTo(23, -6.5, 19.5, -1, 13.5, -0.6);
    ctx.lineTo(-14.5, -0.6);
    ctx.quadraticCurveTo(-19, -0.6, -18 - creep * 0.4, -1.5);
    ctx.closePath();
    ctx.fill();

    // 奶油足边反光
    drawBlendedBelly(ctx, 4, -3.5, 13, 3.2, 0);
    drawClayGloss(ctx, 12.5, -15.2, 4.0, 2.0, -0.25, 0.38);

    // 3) 两根摇摆萌触角（带圆润小顶球）
    var stalks = [
      { bx: 12.5, by: -18.5, ang: -0.35 + antSway },
      { bx: 17.5, by: -17.5, ang: 0.28 + antSway }
    ];
    for (var ai = 0; ai < stalks.length; ai++) {
      var st = stalks[ai];
      var tx = st.bx + Math.sin(st.ang) * 9.5;
      var ty = st.by - Math.cos(st.ang) * 9.5;
      ctx.strokeStyle = '#EBB22D';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(st.bx, st.by);
      ctx.quadraticCurveTo((st.bx + tx) * 0.5 - 0.8, (st.by + ty) * 0.5, tx, ty);
      ctx.stroke();

      ctx.fillStyle = makeClayGrad(ctx, tx, ty, 3.2, PAL.naiwa);
      ctx.beginPath();
      ctx.arc(tx, ty, 2.7, 0, TWO_PI);
      ctx.fill();
      drawClayGloss(ctx, tx - 0.7, ty - 0.8, 1.0, 0.7, 0, 0.55);
    }

    // 4) 萌眼与微笑
    drawMintEye(ctx, 13.5, -12.6, 2.2, 0.3, 0, 0.95);
    drawMintEye(ctx, 19.2, -12.2, 1.9, 0.3, 0, 0.80);
    ctx.strokeStyle = '#5B3D18';
    ctx.lineWidth = 1.25;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(15.2, -8.5);
    ctx.quadraticCurveTo(17.5, -7.2, 19.5, -8.7);
    ctx.stroke();

    ctx.restore();
  }

  // 3B. 路边吃蛋糕彩蛋奶蛙（对照图 1 右上：暖金胖奶蛙 + 红晕眯眼 + 白瓷盘奶油蛋糕 + 举银叉）
  function drawCreatureCameoCake(ctx, opts) {
    var t = getTime(opts);
    var forkBob = Math.sin(t * 3.8) * 1.6;

    ctx.save();
    drawSoftAO(ctx, 0, 0, 23, 5.2, 0, 0.25, '96, 52, 14');

    // 坐姿暖金橘黄圆润躯干（图 1 右上饱满红晕色调）
    ctx.fillStyle = makeClayGrad(ctx, 0, -22, 28, PAL.naiwaWarm);
    ctx.beginPath();
    ctx.moveTo(0, -45);
    ctx.bezierCurveTo(12, -45, 16, -35, 18.5, -24);
    ctx.bezierCurveTo(24, -12, 22, -1, 11, -0.5);
    ctx.lineTo(-11, -0.5);
    ctx.bezierCurveTo(-22, -1, -24, -12, -18.5, -24);
    ctx.bezierCurveTo(-16, -35, -12, -45, 0, -45);
    ctx.closePath();
    ctx.fill();

    drawBlendedBelly(ctx, 0, -13, 14.5, 12.2, 0);
    drawClayGloss(ctx, -6, -34, 6.2, 3.4, -0.35, 0.34);

    // 陶醉微眯半闭眼 + 红彤彤大腮红 + 满足小嘟嘴
    drawMintEye(ctx, -6.2, -36.2, 3.2, 0.2, 0.3, 1.0, 'bliss');
    drawMintEye(ctx, 6.2, -36.2, 3.2, 0.2, 0.3, 1.0, 'bliss');
    drawSoftAO(ctx, -11.5, -31.0, 4.6, 2.8, 0, 0.42, '235, 86, 48');
    drawSoftAO(ctx, 11.5, -31.0, 4.6, 2.8, 0, 0.42, '235, 86, 48');

    ctx.strokeStyle = '#532E0E';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4.2, -31.0);
    ctx.quadraticCurveTo(0, -32.6, 4.2, -31.0);
    ctx.stroke();

    // 捧在胸前的白瓷盘 + 奶油海绵蛋糕
    ctx.save();
    ctx.translate(1.5, -10.5);
    // 盘底暗影
    drawSoftAO(ctx, 0, 5.2, 14.5, 4.0, 0, 0.24, '104, 58, 16');
    // 白瓷碟
    ctx.fillStyle = '#E5DEC9';
    ctx.beginPath();
    ctx.ellipse(0, 3.2, 13.8, 4.2, 0, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(0, 2.0, 13.0, 3.6, 0, 0, TWO_PI);
    ctx.fill();

    // 蛋糕胚（暖金松饼色）
    var cakeG = ctx.createLinearGradient(-9, -6, 9, 2);
    cakeG.addColorStop(0, '#F6C270');
    cakeG.addColorStop(0.5, '#E49F4C');
    cakeG.addColorStop(1, '#BE7628');
    ctx.fillStyle = cakeG;
    ctx.beginPath();
    ctx.moveTo(-8.8, 1.8);
    ctx.lineTo(-8.4, -5.8);
    ctx.quadraticCurveTo(0, -8.2, 8.4, -5.8);
    ctx.lineTo(8.8, 1.8);
    ctx.quadraticCurveTo(0, 4.2, -8.8, 1.8);
    ctx.closePath();
    ctx.fill();

    // 奶油顶与垂滴糖霜
    ctx.fillStyle = '#FFFDF7';
    ctx.beginPath();
    ctx.moveTo(-9.0, -5.2);
    ctx.bezierCurveTo(-9.5, -10.2, 9.5, -10.2, 9.0, -5.2);
    ctx.bezierCurveTo(6.5, -2.5, 4.2, -5.5, 1.5, -3.2);
    ctx.bezierCurveTo(-1.2, -1.2, -3.5, -5.2, -6.2, -3.2);
    ctx.quadraticCurveTo(-8.2, -2.2, -9.0, -5.2);
    ctx.closePath();
    ctx.fill();

    // 顶层奶油裱花尖 + 小红莓点缀
    ctx.fillStyle = '#FFF7EA';
    ctx.beginPath();
    ctx.moveTo(-4.5, -8.5);
    ctx.quadraticCurveTo(0, -14.5, 4.5, -8.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(0.5, -11.8, 1.9, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    // 左手托盘
    drawClayArm(ctx, 16.5, -21, 18.5, -12, 12.2, -9.5, 3.8, 3.0, PAL.naiwaWarm, 0.78, 0.34, false);

    // 右手举着蘸奶油的小银叉
    drawClayArm(ctx, -16.5, -22, -21.5, -28 + forkBob * 0.5, -15.2, -31 + forkBob, 3.8, 3.0, PAL.naiwaWarm, 0.78, 0.30, false);
    ctx.save();
    ctx.translate(-14.2, -31.5 + forkBob);
    ctx.rotate(-0.28);
    ctx.strokeStyle = '#C9D2DC';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, 0);
    ctx.lineTo(8.5, 0);
    ctx.stroke();
    // 叉尖小团奶油
    ctx.fillStyle = '#FFFDF6';
    ctx.beginPath();
    ctx.arc(9.2, -0.5, 2.6, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  // 3C. 路边吃薯片彩蛋奶蛙（对照图 1 右下：开心张嘴吃薯片 + 蓝黄薯片袋）
  function drawCreatureCameoChips(ctx, opts) {
    var t = getTime(opts);
    var munch = Math.sin(t * 5.2);
    var handLift = munch * 1.8;

    ctx.save();
    drawSoftAO(ctx, 0, 0, 21, 4.8, 0, 0.24, '88, 56, 16');

    // 双小脚
    ctx.fillStyle = makeClayGrad(ctx, -7, -6, 7, PAL.naiwa);
    ctx.beginPath();
    ctx.ellipse(-7.5, -6.5, 4.2, 6.2, 0.08, 0, TWO_PI);
    ctx.ellipse(7.5, -6.5, 4.2, 6.2, -0.08, 0, TWO_PI);
    ctx.fill();
    drawNaiwaFoot(ctx, -8.2, -1.2, 0.08, 0.76);
    drawNaiwaFoot(ctx, 8.2, -1.2, -0.08, 0.76);

    // 圆滚开心梨形躯干
    ctx.fillStyle = makeClayGrad(ctx, 0, -25, 26, PAL.naiwa);
    ctx.beginPath();
    ctx.moveTo(0, -47);
    ctx.bezierCurveTo(11, -47, 15, -38, 16.5, -26);
    ctx.bezierCurveTo(20, -14, 17, -6, 8, -5.5);
    ctx.lineTo(-8, -5.5);
    ctx.bezierCurveTo(-17, -6, -20, -14, -16.5, -26);
    ctx.bezierCurveTo(-15, -38, -11, -47, 0, -47);
    ctx.closePath();
    ctx.fill();

    drawBlendedBelly(ctx, 0, -17, 12.5, 10.5, 0);
    drawClayGloss(ctx, -5.5, -37, 5.5, 3.0, -0.35, 0.36);

    // 亮晶晶吃货表情（大薄荷眼 + 开心吃薯片张嘴）
    drawMintEye(ctx, -5.5, -38.5, 3.2, 0.2, 0.1, 0.96);
    drawMintEye(ctx, 5.5, -38.5, 3.2, 0.2, 0.1, 0.96);
    drawLaughMouth(ctx, 0, -32.2, 5.0, 3.2 + Math.max(0, munch) * 0.9, 0, false);

    // 右手夹着一片金黄弯薯片送往嘴边
    drawClayArm(ctx, -14.5, -26, -18.5, -31 + handLift, -9.5, -34.5 + handLift, 3.6, 2.8, PAL.naiwa, 0.74, 0.32, false);
    ctx.fillStyle = '#FCD34D';
    ctx.strokeStyle = '#C98212';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(-6.2, -34.8 + handLift, 3.2, 2.0, -0.25, 0, TWO_PI);
    ctx.fill();
    ctx.stroke();

    // 怀侧蓝黄亮面薯片袋（对照图 1 经典蓝色薯片包 + 黄红椭圆徽标）
    ctx.save();
    ctx.translate(11.5, -17.5);
    ctx.rotate(-0.22);
    drawSoftAO(ctx, -1, 1.5, 9.5, 11.5, 0, 0.22, '80, 50, 14');

    // 露出的金黄薯片
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.ellipse(-2.5, -11.5, 3.5, 2.2, -0.2, 0, TWO_PI);
    ctx.ellipse(2.5, -11.0, 3.4, 2.0, 0.25, 0, TWO_PI);
    ctx.fill();

    // 蓝色铝箔袋身
    var bagG = ctx.createLinearGradient(-8, -11, 9, 11);
    bagG.addColorStop(0, '#60A5FA');
    bagG.addColorStop(0.45, '#2563EB');
    bagG.addColorStop(1, '#1D4ED8');
    ctx.fillStyle = bagG;
    ctx.beginPath();
    ctx.moveTo(-8.2, -10.5);
    ctx.quadraticCurveTo(0, -8.5, 8.2, -10.5);
    ctx.quadraticCurveTo(9.8, 0, 8.6, 10.5);
    ctx.quadraticCurveTo(0, 11.8, -8.6, 10.5);
    ctx.quadraticCurveTo(-9.8, 0, -8.2, -10.5);
    ctx.closePath();
    ctx.fill();

    // 经典黄椭圆 + 红饰带标志
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.ellipse(0, -1.0, 5.6, 4.2, 0, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(-5.4, -2.0, 10.8, 2.1);

    // 包装高光条
    drawClayGloss(ctx, -4.2, -2, 2.2, 7.2, 0.05, 0.34);
    ctx.restore();

    // 左手抱稳薯片袋
    drawClayArm(ctx, 14.5, -24, 18.5, -18, 14.5, -16, 3.6, 2.8, PAL.naiwa, 0.74, 0.34, false);

    ctx.restore();
  }

  // 3D. 淡粉胖奶粉（对照图 4 中左：淡粉软粘土胖梨身、圆润凸肚、深灰棕小爪与黑豆眼）
  function drawCreatureNaifen(ctx, opts) {
    var t = getTime(opts);
    var bounce = Math.sin(t * 3.4) * 0.03;

    ctx.save();
    ctx.scale(1 + bounce * 0.5, 1 - bounce);

    drawSoftAO(ctx, 0, 0, 19, 4.6, 0, 0.22, '122, 74, 84');

    // 粗短淡粉双腿 + 深灰棕三趾脚
    ctx.fillStyle = makeClayGrad(ctx, -6, -7, 8, PAL.naifen);
    ctx.beginPath();
    ctx.ellipse(-6.8, -7.2, 4.4, 6.8, 0.10, 0, TWO_PI);
    ctx.ellipse(6.8, -7.2, 4.4, 6.8, -0.10, 0, TWO_PI);
    ctx.fill();
    drawNaiwaFoot(ctx, -7.5, -1.2, 0.10, 0.78, true);
    drawNaiwaFoot(ctx, 7.5, -1.2, -0.10, 0.78, true);

    // 标志性淡粉胖肚梨形主体（肚子明显圆鼓前凸）
    ctx.fillStyle = makeClayGrad(ctx, 0, -24, 27, PAL.naifen);
    ctx.beginPath();
    ctx.moveTo(0, -49);
    ctx.bezierCurveTo(9.5, -49, 13.2, -40, 15.0, -29);
    ctx.bezierCurveTo(21.5, -18, 20.5, -7, 9.5, -6);
    ctx.lineTo(-9.5, -6);
    ctx.bezierCurveTo(-20.5, -7, -21.5, -18, -15.0, -29);
    ctx.bezierCurveTo(-13.2, -40, -9.5, -49, 0, -49);
    ctx.closePath();
    ctx.fill();

    // 淡粉柔白胖肚皮
    drawBlendedBelly(ctx, 1.5, -18.5, 13.8, 12.0, 0.05, true);
    drawClayGloss(ctx, -5.0, -38.5, 5.2, 3.0, -0.35, 0.44);

    // 乖巧黑豆小眼（图 4 奶粉淡粉圆润气质）
    var eyeXs = [-4.2, 4.8];
    for (var ei = 0; ei < 2; ei++) {
      ctx.fillStyle = '#241B1D';
      ctx.beginPath();
      ctx.arc(eyeXs[ei], -40.5, 2.2, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(eyeXs[ei] - 0.7, -41.2, 0.75, 0, TWO_PI);
      ctx.fill();
    }

    // 淡玫瑰腮红与温柔抿嘴
    drawSoftAO(ctx, -8.5, -36.5, 3.0, 1.8, 0, 0.28, '224, 112, 132');
    drawSoftAO(ctx, 9.0, -36.5, 3.0, 1.8, 0, 0.28, '224, 112, 132');
    ctx.strokeStyle = '#6E4B52';
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.2, -36.2);
    ctx.quadraticCurveTo(0.4, -35.0, 3.0, -36.2);
    ctx.stroke();

    // 双胖手（一只乖巧贴在胖肚皮上，一只轻轻挥手打招呼）
    var wave = Math.sin(t * 4.5) * 2.6;
    drawClayArm(ctx, -13.5, -26, -15.5, -19, -8.5, -18, 3.6, 2.9, PAL.naifen, 0.76, 0.34, true);
    drawClayArm(ctx, 13.5, -26, 19.5, -25 + wave * 0.5, 21.5, -31 + wave, 3.6, 2.9, PAL.naifen, 0.76, 0.42, true);

    ctx.restore();
  }

  function drawCreature(ctx, type, x, y, opts) {
    if (!ctx) return;
    var o = opts || {};
    var scale = o.scale == null ? 1 : o.scale;
    var facing = o.facing == null ? 1 : (o.facing < 0 ? -1 : 1);
    var anchorCenter = o.anchor === 'center';

    ctx.save();
    ctx.translate(x, y);
    if (facing < 0 || scale !== 1) ctx.scale(facing * scale, scale);
    if (anchorCenter) {
      var offset = type === 'milk_snail' ? 14 : 24;
      ctx.translate(0, offset);
    }

    switch (type) {
      case 'milk_snail':
        drawCreatureMilkSnail(ctx, o);
        break;
      case 'cameo_cake':
        drawCreatureCameoCake(ctx, o);
        break;
      case 'cameo_chips':
        drawCreatureCameoChips(ctx, o);
        break;
      case 'naifen':
        drawCreatureNaifen(ctx, o);
        break;
      default:
        drawCreatureMilkSnail(ctx, o);
        break;
    }

    ctx.restore();
  }

  /* ========================================================================
     六、统一导出挂载 window.SlopeCharSprites
     ======================================================================== */

  var SlopeCharSprites = {
    drawPlayer: drawPlayer,
    drawMount: drawMount,
    drawCreature: drawCreature,
    // 可选元数据：方便游戏主循环读取坐骑鞍位偏移与枚举清单
    MOUNT_SEAT_OFFSETS: {
      milk_fish: { x: 2, y: -22 },
      long_naiwa: { x: -4, y: -24 },
      archaeopteryx: { x: 4, y: -22 },
      yellow_atv: { x: -4, y: -24 }
    },
    POSES: ['sleep', 'ski', 'flip', 'laugh', 'crash'],
    MOUNTS: ['milk_fish', 'long_naiwa', 'archaeopteryx', 'yellow_atv'],
    CREATURES: ['milk_snail', 'cameo_cake', 'cameo_chips', 'naifen']
  };

  global.SlopeCharSprites = SlopeCharSprites;
})(typeof window !== 'undefined' ? window : globalThis);
