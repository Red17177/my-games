(function (global) {
  'use strict';

  // =========================================================================
  // 闯关吧奶蛙 · 软粘土角色 / 敌人 / 甜品 / 场景道具绘制库 (纯原生 Canvas 2D)
  // 全局挂载: window.QuestSprites
  // 严格无 ES Module、无 模糊阴影，高频小怪采用轻离屏缓存
  // =========================================================================

  var ENEMY_DEFAULT_RADIUS = {
    baby_naiwa: 20,
    angry_naiwa: 22,
    banana: 24,
    cheese: 24,
    cactus: 25,
    sushi: 25,
    donut: 25,
    fried_egg: 31,
    croissant: 32,
    ice_cream: 32,
    popcorn: 33,
    burger: 41,
    boba: 41,
    astronaut: 42
  };

  var DESSERT_TIERS = {
    ice_cream_cone: { name: '香草甜筒', tier: 'white', ring: '#F8FAFC', ringEdge: '#CBD5E1', glow: 'rgba(248,250,252,0.42)', spark: '#FFFFFF' },
    donut_ring: { name: '糖霜甜甜圈', tier: 'green', ring: '#4ADE80', ringEdge: '#16A34A', glow: 'rgba(74,222,128,0.38)', spark: '#BBF7D0' },
    croissant_wave: { name: '黄油牛角包', tier: 'blue', ring: '#38BDF8', ringEdge: '#0284C7', glow: 'rgba(56,189,248,0.40)', spark: '#BAE6FD' },
    burger_bass: { name: '双层芝士堡', tier: 'purple', ring: '#C084FC', ringEdge: '#7E22CE', glow: 'rgba(192,132,252,0.42)', spark: '#E9D5FF' },
    boba_chord: { name: '黑糖珍珠茶', tier: 'gold', ring: '#FACC15', ringEdge: '#D97706', glow: 'rgba(250,204,21,0.46)', spark: '#FEF08A' },
    popcorn_symphony: { name: '交响爆米花', tier: 'rainbow', ring: '#FF6B9D', ringEdge: '#38BDF8', glow: 'rgba(255,140,210,0.46)', spark: '#FFF59D' }
  };

  var CAN_OFFSCREEN = (typeof document !== 'undefined' && typeof document.createElement === 'function');
  var enemySpriteCache = {};

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // -------------------------------------------------------------------------
  // 软粘土通用着色与基础绘制原语（无 模糊阴影）
  // -------------------------------------------------------------------------

  function makeClayYellowGrad(ctx, x, y, r) {
    var g = ctx.createRadialGradient(x - r * 0.26, y - r * 0.36, r * 0.06, x, y + r * 0.08, r * 1.16);
    g.addColorStop(0, '#FFFAC7');
    g.addColorStop(0.34, '#FFE568');
    g.addColorStop(0.74, '#F5C43D');
    g.addColorStop(1, '#DA9C22');
    return g;
  }

  function makeBabyYellowGrad(ctx, x, y, r) {
    var g = ctx.createRadialGradient(x - r * 0.26, y - r * 0.34, r * 0.06, x, y + r * 0.06, r * 1.14);
    g.addColorStop(0, '#FFFDD6');
    g.addColorStop(0.40, '#FFEB80');
    g.addColorStop(0.80, '#F7C948');
    g.addColorStop(1, '#DE9E26');
    return g;
  }

  function makeBellyGrad(ctx, x, y, r) {
    var g = ctx.createRadialGradient(x - r * 0.14, y - r * 0.24, r * 0.08, x, y + r * 0.1, r * 1.12);
    g.addColorStop(0, '#FFFEF9');
    g.addColorStop(0.58, '#F8EED6');
    g.addColorStop(0.88, '#EBD8B2');
    g.addColorStop(1, 'rgba(235, 212, 165, 0.72)');
    return g;
  }

  function makePawGrad(ctx, x, y, r) {
    var g = ctx.createRadialGradient(x - r * 0.22, y - r * 0.28, r * 0.06, x, y, r * 1.16);
    g.addColorStop(0, '#8C7A56');
    g.addColorStop(0.52, '#5F5137');
    g.addColorStop(1, '#3B3120');
    return g;
  }

  function makeMouthGrad(ctx, x, y, r) {
    var g = ctx.createRadialGradient(x, y + r * 0.12, r * 0.06, x, y, r * 1.15);
    g.addColorStop(0, '#9E292E');
    g.addColorStop(0.58, '#4A1015');
    g.addColorStop(1, '#1C0508');
    return g;
  }

  function drawGroundShadow(ctx, x, y, rx, ry, jumpZ) {
    var z = Math.max(0, jumpZ || 0);
    var shrink = 1 / (1 + z * 0.009);
    var alpha = 0.30 / (1 + z * 0.012);
    ctx.save();
    ctx.fillStyle = 'rgba(42, 26, 12, ' + alpha.toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(x, y + 1, rx * shrink, ry * shrink, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSoftRim(ctx) {
    ctx.strokeStyle = 'rgba(166, 108, 20, 0.18)';
    ctx.lineWidth = 0.85;
    ctx.stroke();
  }

  // 招牌无眼白绿圈黑瞳（严格对齐奶蛙三视图原图：橄榄绿虹膜环 + 亮黑大瞳孔 + 柔高光）
  function drawMintEye(ctx, x, y, r, lookX, lookY, wink) {
    ctx.save();
    ctx.translate(x, y);
    if (wink) {
      ctx.strokeStyle = '#4A3114';
      ctx.lineWidth = Math.max(1.5, r * 0.52);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 1.05, r * 0.1);
      ctx.quadraticCurveTo(0, -r * 0.92, r * 1.05, r * 0.1);
      ctx.stroke();
      ctx.restore();
      return;
    }
    // 柔和眼窝环境光遮蔽
    ctx.fillStyle = 'rgba(176, 120, 26, 0.18)';
    ctx.beginPath();
    ctx.arc(0, r * 0.14, r * 1.18, 0, Math.PI * 2);
    ctx.fill();

    // 标志性无眼白橄榄草绿眼圈
    var mg = ctx.createRadialGradient(-r * 0.28, -r * 0.34, r * 0.08, 0, 0, r * 1.08);
    mg.addColorStop(0, '#A5DF7C');
    gAddMint(mg);
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.04, 0, Math.PI * 2);
    ctx.fill();

    // 直接衔接的深邃亮黑大瞳孔（无眼白）
    var px = (lookX || 0) * r * 0.20;
    var py = (lookY || 0) * r * 0.18;
    ctx.fillStyle = '#121612';
    ctx.beginPath();
    ctx.arc(px, py, r * 0.68, 0, Math.PI * 2);
    ctx.fill();

    // 主高光点 + 柔反光点
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.beginPath();
    ctx.arc(px - r * 0.24, py - r * 0.24, r * 0.23, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(210, 245, 196, 0.55)';
    ctx.beginPath();
    ctx.arc(px + r * 0.22, py + r * 0.24, r * 0.10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function gAddMint(mg) {
    mg.addColorStop(0.58, '#66A848');
    mg.addColorStop(1, '#3D6E2A');
  }

  // 萌娃大黑圆眼（对应图五小奶娃/怒目奶蛙）
  function drawBabyEye(ctx, x, y, r, lookX, lookY, angryDir) {
    ctx.save();
    ctx.translate(x, y);
    var ring = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r * 1.1);
    ring.addColorStop(0, '#F5F7DC');
    ring.addColorStop(0.7, '#D5DBA8');
    ring.addColorStop(1, '#9BA270');
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.04, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FDFDF6';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
    ctx.fill();

    var px = (lookX || 0) * r * 0.2;
    var py = (lookY || 0) * r * 0.2;
    ctx.fillStyle = '#161412';
    ctx.beginPath();
    ctx.arc(px, py, r * 0.66, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(px - r * 0.24, py - r * 0.24, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px + r * 0.2, py + r * 0.22, r * 0.1, 0, Math.PI * 2);
    ctx.fill();

    // 若为怒目状态，在眼眶上方压出软粘土立体怒眉遮挡
    if (angryDir) {
      ctx.fillStyle = makeBabyYellowGrad(ctx, 0, -r * 0.6, r * 1.6);
      ctx.beginPath();
      if (angryDir > 0) {
        ctx.moveTo(-r * 1.25, -r * 1.15);
        ctx.lineTo(r * 1.25, -r * 0.18);
        ctx.lineTo(r * 1.25, -r * 1.45);
        ctx.lineTo(-r * 1.25, -r * 1.45);
      } else {
        ctx.moveTo(-r * 1.25, -r * 0.18);
        ctx.lineTo(r * 1.25, -r * 1.15);
        ctx.lineTo(r * 1.25, -r * 1.45);
        ctx.lineTo(-r * 1.25, -r * 1.45);
      }
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(130, 82, 16, 0.55)';
      ctx.lineWidth = Math.max(1.2, r * 0.24);
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (angryDir > 0) {
        ctx.moveTo(-r * 1.15, -r * 1.05);
        ctx.lineTo(r * 1.1, -r * 0.16);
      } else {
        ctx.moveTo(-r * 1.1, -r * 0.16);
        ctx.lineTo(r * 1.15, -r * 1.05);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // 灰棕鸭蹼脚（对应图一、图三）
  function drawWebbedFoot(ctx, x, y, rx, ry, rot, flipToe) {
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    var dir = flipToe ? -1 : 1;
    ctx.fillStyle = makePawGrad(ctx, dir * rx * 0.15, -ry * 0.2, rx * 1.25);
    ctx.beginPath();
    ctx.ellipse(dir * rx * 0.15, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // 三趾软粘土指缝
    ctx.strokeStyle = 'rgba(34, 28, 20, 0.55)';
    ctx.lineWidth = 0.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(dir * rx * 0.45, -ry * 0.2);
    ctx.lineTo(dir * rx * 0.96, -ry * 0.12);
    ctx.moveTo(dir * rx * 0.42, ry * 0.25);
    ctx.lineTo(dir * rx * 0.92, ry * 0.36);
    ctx.stroke();
    ctx.restore();
  }

  // 灰棕小手（支持张开招架掌 / 握拳 / 比耶 V 手势 / 捂肚掌）
  function drawClayHand(ctx, x, y, r, mode, rot) {
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.fillStyle = makePawGrad(ctx, 0, 0, r * 1.45);

    if (mode === 'peace') {
      // 比耶 ✌ 手势（图五跳舞）
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#534A3B';
      ctx.lineWidth = r * 0.56;
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, -r * 0.4);
      ctx.lineTo(-r * 0.65, -r * 1.78);
      ctx.moveTo(r * 0.22, -r * 0.4);
      ctx.lineTo(r * 0.72, -r * 1.72);
      ctx.stroke();
      ctx.strokeStyle = '#7C715B';
      ctx.lineWidth = r * 0.24;
      ctx.beginPath();
      ctx.moveTo(-r * 0.24, -r * 0.55);
      ctx.lineTo(-r * 0.62, -r * 1.62);
      ctx.moveTo(r * 0.18, -r * 0.55);
      ctx.lineTo(r * 0.66, -r * 1.56);
      ctx.stroke();
    } else if (mode === 'open') {
      // 招牌张开灰棕招架掌（图三）
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.98, r * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
      var angles = [-1.95, -1.55, -1.18, -0.78];
      for (var i = 0; i < angles.length; i++) {
        var a = angles[i];
        var len = i === 1 || i === 2 ? r * 1.55 : r * 1.32;
        ctx.strokeStyle = '#584E3E';
        ctx.lineWidth = r * 0.44;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.stroke();
      }
      // 内侧大拇指
      ctx.strokeStyle = '#685D4B';
      ctx.lineWidth = r * 0.46;
      ctx.beginPath();
      ctx.moveTo(-r * 0.4, r * 0.1);
      ctx.lineTo(-r * 1.25, -r * 0.32);
      ctx.stroke();
    } else if (mode === 'fist') {
      // 紧收腹前灰棕拳（图三）
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.08, r * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 28, 20, 0.45)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, -r * 0.25);
      ctx.lineTo(r * 0.45, -r * 0.25);
      ctx.moveTo(-r * 0.45, r * 0.18);
      ctx.lineTo(r * 0.45, r * 0.18);
      ctx.stroke();
    } else if (mode === 'clutch') {
      // 托腹/捂肚摊开小指爪（图一/图二）
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.12, r * 0.84, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4B4234';
      ctx.lineWidth = r * 0.36;
      ctx.lineCap = 'round';
      for (var j = -1; j <= 1; j++) {
        ctx.beginPath();
        ctx.moveTo(r * 0.35, j * r * 0.38);
        ctx.lineTo(r * 1.22, j * r * 0.52);
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.96, r * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 软粘土粗手臂（肩 -> 肘 -> 腕，还原奶油黄自然渐变到深橄榄棕手腕）
  function drawClayArm(ctx, sx, sy, ex, ey, wx, wy, thickness) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    var armGrad = ctx.createLinearGradient(sx, sy, wx, wy);
    armGrad.addColorStop(0, '#FFE366');
    armGrad.addColorStop(0.68, '#F2BE36');
    armGrad.addColorStop(0.90, '#967A44');
    armGrad.addColorStop(1, '#5A4B30');

    // 柔暖底影
    ctx.strokeStyle = 'rgba(182, 118, 22, 0.42)';
    ctx.lineWidth = thickness + 1.1;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(ex, ey, wx, wy);
    ctx.stroke();

    // 奶黄到橄榄棕渐变臂体
    ctx.strokeStyle = armGrad;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(ex, ey, wx, wy);
    ctx.stroke();

    // 顶部暖高光
    ctx.strokeStyle = 'rgba(255, 252, 212, 0.48)';
    ctx.lineWidth = thickness * 0.30;
    ctx.beginPath();
    ctx.moveTo(sx, sy - thickness * 0.16);
    ctx.quadraticCurveTo(ex, ey - thickness * 0.18, (ex + wx) * 0.5, (ey + wy) * 0.5 - thickness * 0.10);
    ctx.stroke();
    ctx.restore();
  }

  // 软粘土粗腿（胯 -> 膝 -> 踝）
  function drawClayLeg(ctx, hx, hy, kx, ky, ax, ay, thickness) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    var legGrad = ctx.createLinearGradient(hx, hy, ax, ay);
    legGrad.addColorStop(0, '#FBD34A');
    legGrad.addColorStop(0.75, '#E9B22E');
    legGrad.addColorStop(1, '#7A6744');

    ctx.strokeStyle = 'rgba(176, 114, 20, 0.38)';
    ctx.lineWidth = thickness + 1.0;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.quadraticCurveTo(kx, ky, ax, ay);
    ctx.stroke();

    ctx.strokeStyle = legGrad;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.quadraticCurveTo(kx, ky, ax, ay);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 250, 204, 0.38)';
    ctx.lineWidth = thickness * 0.28;
    ctx.beginPath();
    ctx.moveTo(hx - 0.5, hy - 0.5);
    ctx.quadraticCurveTo(kx - 0.6, ky - 0.8, ax - 0.5, ay - 0.4);
    ctx.stroke();
    ctx.restore();
  }

  // 梨形奶蛙标准躯干（严格对照三视图原图：上窄无颈圆头 + 饱满低重心圆润梨肚）
  function drawPearTorso(ctx, headShiftX, headShiftY, bellyScale) {
    var hx = headShiftX || 0;
    var hy = headShiftY || 0;
    var bs = bellyScale || 1;
    ctx.save();
    ctx.fillStyle = makeClayYellowGrad(ctx, hx * 0.25, -31 + hy * 0.2, 31);
    ctx.beginPath();
    ctx.moveTo(hx, -57.5 + hy);
    ctx.bezierCurveTo(hx + 9.8, -57.5 + hy, hx + 12.2, -45.5 + hy * 0.7, 16.5, -35.5);
    ctx.bezierCurveTo(25.2, -26.2, 24.8, -12.2, 13.5, -9.0);
    ctx.bezierCurveTo(5.5, -6.8, -5.5, -6.8, -13.5, -9.0);
    ctx.bezierCurveTo(-24.8, -12.2, -25.2, -26.2, -16.5, -35.5);
    ctx.bezierCurveTo(hx - 12.2, -45.5 + hy * 0.7, hx - 9.8, -57.5 + hy, hx, -57.5 + hy);
    ctx.closePath();
    ctx.fill();
    drawSoftRim(ctx);

    // 棚拍柔光头肩高光
    var topGlow = ctx.createRadialGradient(hx - 4.5, -49 + hy, 1.5, hx - 3, -44 + hy, 15);
    topGlow.addColorStop(0, 'rgba(255, 254, 232, 0.52)');
    topGlow.addColorStop(1, 'rgba(255, 254, 232, 0)');
    ctx.fillStyle = topGlow;
    ctx.beginPath();
    ctx.ellipse(hx - 3, -44 + hy, 11, 12, -0.18, 0, Math.PI * 2);
    ctx.fill();

    // 标志性饱满奶油大肚皮（柔和过渡边缘 + 底部微阴影）
    ctx.fillStyle = makeBellyGrad(ctx, 2.0, -22.5, 16.2 * bs);
    ctx.beginPath();
    ctx.ellipse(2.0, -22.5, 15.6 * bs, 13.2 * bs, 0, 0, Math.PI * 2);
    ctx.fill();

    var bellyAO = ctx.createRadialGradient(1.8, -11.5, 2, 1.8, -11.5, 16 * bs);
    bellyAO.addColorStop(0, 'rgba(196, 132, 32, 0.22)');
    bellyAO.addColorStop(1, 'rgba(196, 132, 32, 0)');
    ctx.fillStyle = bellyAO;
    ctx.beginPath();
    ctx.ellipse(1.8, -11.5, 15.5 * bs, 5.2 * bs, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 音符绘制（用于「唱」与 Rap 节拍）
  function drawMusicNote(ctx, x, y, s, color, doubleNote) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#6B3408';
    ctx.lineWidth = 1.1;
    if (doubleNote) {
      ctx.beginPath();
      ctx.ellipse(-4, 4, 3.6, 2.7, -0.3, 0, Math.PI * 2);
      ctx.ellipse(5.5, 2.2, 3.6, 2.7, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-1, 3.5);
      ctx.lineTo(-1, -7.5);
      ctx.lineTo(8.5, -9.5);
      ctx.lineTo(8.5, 1.5);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(0, 4, 3.8, 2.8, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(2.8, 3.2);
      ctx.lineTo(2.8, -7.8);
      ctx.quadraticCurveTo(9, -6, 7.6, -1.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // 甜品图标绘制（供手持与地面掉落复用）
  // -------------------------------------------------------------------------

  function drawDessertIcon(ctx, dessertId, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);

    switch (dessertId) {
      case 'ice_cream_cone': {
        // 华夫脆筒
        var cg = ctx.createLinearGradient(-7, 2, 7, 14);
        cg.addColorStop(0, '#F5BE68');
        cg.addColorStop(1, '#C47D2C');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.moveTo(-7.2, 1);
        ctx.lineTo(7.2, 1);
        ctx.lineTo(0, 14.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(130, 72, 18, 0.45)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(-4, 2);
        ctx.lineTo(2.5, 9.5);
        ctx.moveTo(4, 2);
        ctx.lineTo(-2.5, 9.5);
        ctx.stroke();
        // 香草旋涡冰淇淋球
        var ig = ctx.createRadialGradient(-3, -6, 1, 0, -4, 11);
        ig.addColorStop(0, '#FFFFFF');
        ig.addColorStop(0.65, '#FFF5DF');
        ig.addColorStop(1, '#E6D0AC');
        ctx.fillStyle = ig;
        ctx.beginPath();
        ctx.ellipse(0, -1.5, 8.8, 5.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(0, -6.2, 6.4, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-3.6, -8.5);
        ctx.quadraticCurveTo(0, -15.5, 3.8, -11.8);
        ctx.quadraticCurveTo(2.6, -8.2, -3.6, -8.5);
        ctx.fill();
        // 樱桃小点缀
        ctx.fillStyle = '#FF5D73';
        ctx.beginPath();
        ctx.arc(3.2, -9.8, 2.2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'donut_ring': {
        // 甜甜圈面包底
        var dg = ctx.createRadialGradient(-3, -3, 2, 0, 0, 12);
        dg.addColorStop(0, '#FAD48C');
        dg.addColorStop(1, '#CE8B35');
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.arc(0, 0, 11.2, 0, Math.PI * 2);
        ctx.fill();
        // 粉糖霜
        var pg = ctx.createRadialGradient(-3, -4, 1, 0, -1, 11);
        pg.addColorStop(0, '#FFC4DA');
        pg.addColorStop(0.7, '#F983AE');
        pg.addColorStop(1, '#DB5587');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(0, -0.4, 10.2, 0, Math.PI * 2);
        ctx.fill();
        // 甜甜圈中孔
        ctx.fillStyle = '#6E4725';
        ctx.beginPath();
        ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.beginPath();
        ctx.arc(0, 0.6, 2.6, 0, Math.PI * 2);
        ctx.fill();
        // 彩色糖针
        var spr = [
          [-6, -4, '#FFF176', 0.4], [5.5, -5, '#7DD3FC', -0.5],
          [6.5, 3, '#FEF08A', 0.8], [-5.8, 4.5, '#A7F3D0', -0.4],
          [0.5, -7.2, '#FFFFFF', 0.1], [-1, 7.2, '#FDE047', -0.2]
        ];
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        for (var i = 0; i < spr.length; i++) {
          ctx.save();
          ctx.translate(spr[i][0], spr[i][1]);
          ctx.rotate(spr[i][3]);
          ctx.strokeStyle = spr[i][2];
          ctx.beginPath();
          ctx.moveTo(-1.8, 0);
          ctx.lineTo(1.8, 0);
          ctx.stroke();
          ctx.restore();
        }
        break;
      }

      case 'croissant_wave': {
        // 黄金酥脆牛角包
        var cr = ctx.createLinearGradient(-12, -8, 12, 8);
        cr.addColorStop(0, '#FFE08A');
        cr.addColorStop(0.5, '#F2A02E');
        cr.addColorStop(1, '#B85C12');
        ctx.fillStyle = cr;
        ctx.beginPath();
        ctx.moveTo(-12, 4);
        ctx.bezierCurveTo(-11, -9, 11, -9, 12, 4);
        ctx.bezierCurveTo(8, 9, 4, 4, 0, 5);
        ctx.bezierCurveTo(-4, 4, -8, 9, -12, 4);
        ctx.closePath();
        ctx.fill();
        // 层叠褶皱
        ctx.strokeStyle = 'rgba(130, 56, 8, 0.52)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(-5.2, -5.8);
        ctx.quadraticCurveTo(-6.2, 0.5, -4.4, 4.8);
        ctx.moveTo(5.2, -5.8);
        ctx.quadraticCurveTo(6.2, 0.5, 4.4, 4.8);
        ctx.moveTo(0, -6.5);
        ctx.quadraticCurveTo(0.8, 0, 0, 5);
        ctx.stroke();
        // 黄油高光
        ctx.fillStyle = 'rgba(255, 249, 214, 0.65)';
        ctx.beginPath();
        ctx.ellipse(-1.5, -3.5, 4.2, 1.8, -0.15, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'burger_bass': {
        // 底面包
        ctx.fillStyle = '#DE9632';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(-10.5, 3.5, 21, 5.5, 3) : ctx.rect(-10.5, 3.5, 21, 5.5);
        ctx.fill();
        // 双层肉饼
        ctx.fillStyle = '#6B3418';
        ctx.beginPath();
        ctx.ellipse(0, 2.5, 11.2, 3.4, 0, 0, Math.PI * 2);
        ctx.fill();
        // 融化芝士片
        ctx.fillStyle = '#FFD43B';
        ctx.beginPath();
        ctx.moveTo(-11, 0);
        ctx.lineTo(11, 0);
        ctx.lineTo(6, 5.2);
        ctx.lineTo(0, 1.6);
        ctx.lineTo(-6.5, 5.4);
        ctx.closePath();
        ctx.fill();
        // 翠绿生菜
        ctx.fillStyle = '#5FD35F';
        ctx.beginPath();
        ctx.ellipse(0, -1.5, 11.8, 2.7, 0, 0, Math.PI * 2);
        ctx.fill();
        // 顶部芝麻面包
        var bg = ctx.createRadialGradient(-3, -7, 1, 0, -4, 12);
        bg.addColorStop(0, '#FFE299');
        bg.addColorStop(0.65, '#F0A432');
        bg.addColorStop(1, '#BC6C18');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(0, -2, 10.5, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        // 芝麻粒
        ctx.fillStyle = '#FFF9DC';
        ctx.beginPath();
        ctx.ellipse(-4, -7.2, 1.3, 0.7, -0.3, 0, Math.PI * 2);
        ctx.ellipse(0.5, -8.5, 1.3, 0.7, 0.1, 0, Math.PI * 2);
        ctx.ellipse(4.8, -6.6, 1.3, 0.7, 0.4, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'boba_chord': {
        // 粗吸管
        ctx.strokeStyle = '#F97316';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(2.2, -5);
        ctx.lineTo(6.2, -15.5);
        ctx.stroke();
        // 透明圆穹顶盖
        ctx.fillStyle = 'rgba(255, 250, 240, 0.55)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, -4, 8.6, Math.PI, 0);
        ctx.fill();
        ctx.stroke();
        // 奶茶杯体
        var mg = ctx.createLinearGradient(-8, -4, 8, 12);
        mg.addColorStop(0, '#F6D7AD');
        mg.addColorStop(0.55, '#E3AC72');
        mg.addColorStop(1, '#B87842');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.moveTo(-8.8, -4);
        ctx.lineTo(8.8, -4);
        ctx.lineTo(6.4, 12.2);
        ctx.lineTo(-6.4, 12.2);
        ctx.closePath();
        ctx.fill();
        // 黑糖挂壁纹理
        ctx.strokeStyle = 'rgba(116, 56, 20, 0.42)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-5, -1);
        ctx.quadraticCurveTo(-2, 4, -4, 8);
        ctx.moveTo(3, 0);
        ctx.quadraticCurveTo(5, 4, 2, 8);
        ctx.stroke();
        // 底部黑糖珍珠
        ctx.fillStyle = '#331A0C';
        var pearls = [[-3.8, 9.2], [0, 9.8], [3.8, 9.2], [-2, 6.8], [2.2, 6.9]];
        for (var k = 0; k < pearls.length; k++) {
          ctx.beginPath();
          ctx.arc(pearls[k][0], pearls[k][1], 1.75, 0, Math.PI * 2);
          ctx.fill();
        }
        // 奶油杯口圈
        ctx.fillStyle = '#FFF6E6';
        ctx.beginPath();
        ctx.ellipse(0, -4, 9.4, 2.3, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'popcorn_symphony':
      default: {
        // 红白条纹爆米花桶
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(-9, -2.5);
        ctx.lineTo(9, -2.5);
        ctx.lineTo(6.8, 12);
        ctx.lineTo(-6.8, 12);
        ctx.closePath();
        ctx.fillStyle = '#FFF9F0';
        ctx.fill();
        ctx.clip();
        ctx.fillStyle = '#E53935';
        ctx.fillRect(-9, -3, 3.6, 16);
        ctx.fillRect(-1.8, -3, 3.6, 16);
        ctx.fillRect(5.4, -3, 3.6, 16);
        ctx.restore();
        // 溢出金黄爆米花球
        var puffs = [
          [-6.2, -4.5, 3.8], [-1.8, -6.5, 4.4], [3.5, -5.8, 4.2],
          [6.8, -3.5, 3.4], [-3.8, -9.8, 3.5], [1.2, -10.4, 3.8], [5.2, -8.5, 3.2]
        ];
        for (var p = 0; p < puffs.length; p++) {
          var pf = puffs[p];
          var pg2 = ctx.createRadialGradient(pf[0] - 1, pf[1] - 1, 0.5, pf[0], pf[1], pf[2] * 1.2);
          pg2.addColorStop(0, '#FFFDF0');
          pg2.addColorStop(0.65, '#FFE88A');
          pg2.addColorStop(1, '#E5A832');
          ctx.fillStyle = pg2;
          ctx.beginPath();
          ctx.arc(pf[0], pf[1], pf[2], 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
    }

    ctx.restore();
  }

  // =========================================================================
  // 1. drawPlayer(ctx, x, y, z, opts)
  // 基准身高约 58px，大笑模式也保持紧凑体格，绝不遮挡半屏
  // =========================================================================

  function drawLaughingFrog(ctx, laughPhase, showHalo, celebrate) {
    // laughPhase in [-1, 1]: -1 = 图一仰天托腹狂笑，+1 = 图二前倾捂肚狂笑
    var lp = clamp(Number(laughPhase) || 0, -1, 1);
    var t = (lp + 1) * 0.5; // 0 = 图一, 1 = 图二
    var beatPulse = Math.abs(Math.sin(lp * Math.PI * 0.5));

    // 金色节拍光环（紧凑环绕，绝不遮挡半屏，无 模糊阴影）
    if (showHalo) {
      ctx.save();
      var hg = ctx.createRadialGradient(0, -28, 12, 0, -28, 40);
      hg.addColorStop(0, 'rgba(255, 240, 130, 0.28)');
      hg.addColorStop(0.65, 'rgba(250, 195, 36, 0.16)');
      hg.addColorStop(1, 'rgba(250, 195, 36, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(0, -28, 40, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 232, 102, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -28, 30 + beatPulse * 2.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(245, 158, 11, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, -28, 35.5 + beatPulse * 2.2, lp * 0.9, lp * 0.9 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 节拍小音符点缀
      drawMusicNote(ctx, -29, -46 - beatPulse * 3, 0.56, '#FFE866', false);
      drawMusicNote(ctx, 27, -43 + beatPulse * 2, 0.52, '#FBBF24', true);
      ctx.restore();
    }

    // 胜利欢呼星芒
    if (celebrate) {
      ctx.save();
      ctx.fillStyle = '#FFE45E';
      var stars = [[-26, -54, 4.2], [28, -52, 4.8], [0, -64, 3.6]];
      for (var s = 0; s < stars.length; s++) {
        var st = stars[s];
        ctx.beginPath();
        ctx.moveTo(st[0], st[1] - st[2]);
        ctx.lineTo(st[0] + st[2] * 0.35, st[1] - st[2] * 0.35);
        ctx.lineTo(st[0] + st[2], st[1]);
        ctx.lineTo(st[0] + st[2] * 0.35, st[1] + st[2] * 0.35);
        ctx.lineTo(st[0], st[1] + st[2]);
        ctx.lineTo(st[0] - st[2] * 0.35, st[1] + st[2] * 0.35);
        ctx.lineTo(st[0] - st[2], st[1]);
        ctx.lineTo(st[0] - st[2] * 0.35, st[1] - st[2] * 0.35);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 腿与脚：稳健略分叉站姿，随摇摆轻蹲
    var crouch = Math.sin(t * Math.PI) * 1.8;
    drawWebbedFoot(ctx, -11.5, -2, 8.2, 3.1, 0, true);
    drawWebbedFoot(ctx, 12.2, -2, 8.2, 3.1, 0, false);
    drawClayLeg(ctx, -8, -14 + crouch, -12, -8, -10.5, -2.5, 7.2);
    drawClayLeg(ctx, 8, -14 + crouch, 12, -8, 11.2, -2.5, 7.2);

    // 躯干前仰后合插值（基准高保持约 58px）
    var torsoTilt = lerp(-0.14, 0.24, t);
    var headX = lerp(-2.5, 11.5, t);
    var headY = lerp(-2.5, 6.2, t);

    ctx.save();
    ctx.translate(0, -11 + crouch);
    ctx.rotate(torsoTilt);
    ctx.translate(0, 11);

    // 胖胖奶黄躯干 + 伸展脖颈（图一仰天 / 图二前探）
    ctx.fillStyle = makeClayYellowGrad(ctx, headX * 0.3, -32, 31);
    ctx.beginPath();
    ctx.moveTo(headX, -57 + headY);
    ctx.bezierCurveTo(headX + 10.5, -56 + headY, headX + 13, -44 + headY * 0.6, 17, -34);
    ctx.bezierCurveTo(24.5, -24, 23.5, -12, 12.5, -9.2);
    ctx.bezierCurveTo(5, -7, -5, -7, -12.5, -9.2);
    ctx.bezierCurveTo(-24, -12, -24.5, -25, -16, -35);
    ctx.bezierCurveTo(headX - 11.5, -45 + headY * 0.6, headX - 10, -56 + headY, headX, -57 + headY);
    ctx.closePath();
    ctx.fill();
    drawSoftRim(ctx);

    // 奶油圆润大肚皮
    ctx.fillStyle = makeBellyGrad(ctx, lerp(1, 3.5, t), -22.5, 15.6);
    ctx.beginPath();
    ctx.ellipse(lerp(1, 3.5, t), -22.5, 15.2, 13.0, lerp(0, 0.12, t), 0, Math.PI * 2);
    ctx.fill();

    // 双臂与灰棕双手：图一托腹两侧 -> 图二前拢捂肚狂笑
    var lElbowX = lerp(-24, -18, t);
    var lElbowY = lerp(-28, -23, t);
    var lHandX = lerp(-12.5, -3.2, t);
    var lHandY = lerp(-23.5, -19.5, t);

    var rElbowX = lerp(24.5, 22, t);
    var rElbowY = lerp(-27.5, -24, t);
    var rHandX = lerp(11.5, 7.2, t);
    var rHandY = lerp(-22.5, -19.2, t);

    drawClayArm(ctx, -14.5, -34, lElbowX, lElbowY, lHandX, lHandY, 6.8);
    drawClayArm(ctx, 15, -34, rElbowX, rElbowY, rHandX, rHandY, 6.8);

    drawClayHand(ctx, lHandX, lHandY, 4.4, 'clutch', lerp(0.15, 0.25, t));
    drawClayHand(ctx, rHandX, rHandY, 4.4, 'clutch', lerp(Math.PI - 0.15, Math.PI - 0.28, t));

    // 面部：仰天狂笑 (t=0) vs 前倾捂肚大笑 (t=1)
    ctx.save();
    ctx.translate(headX, -48 + headY);
    ctx.rotate(lerp(-0.26, 0.22, t));

    // 弯弯笑眼（^ ^）
    ctx.strokeStyle = '#3B2209';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7.2, -3.2);
    ctx.quadraticCurveTo(-4.2, -6.4, -1.6, -3.4);
    ctx.moveTo(2.4, -3.6);
    ctx.quadraticCurveTo(5.6, -6.5, 8.4, -3.2);
    ctx.stroke();

    // 标志性张开大笑嘴（白牙 + 深红口腔 + 粉舌）
    ctx.fillStyle = makeMouthGrad(ctx, 1.2, 2.5, 8.5);
    ctx.beginPath();
    ctx.moveTo(-6.2, -0.8);
    ctx.quadraticCurveTo(1.2, -4.4, 8.2, -0.4);
    ctx.bezierCurveTo(8.8, 7.6, 4.6, 10.6, 0.8, 10.6);
    ctx.bezierCurveTo(-3.4, 10.6, -6.8, 7.2, -6.2, -0.8);
    ctx.closePath();
    ctx.fill();

    // 上排白牙
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.moveTo(-5.0, -0.6);
    ctx.quadraticCurveTo(1.2, -3.2, 7.0, -0.3);
    ctx.lineTo(6.1, 2.2);
    ctx.quadraticCurveTo(1.1, 0.4, -4.2, 2.1);
    ctx.closePath();
    ctx.fill();

    // 下排微露白边与粉红舌头
    ctx.fillStyle = '#DF5656';
    ctx.beginPath();
    ctx.ellipse(1.0, 7.5, 3.8, 2.1, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 250, 238, 0.72)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-2.6, 8.8);
    ctx.quadraticCurveTo(1.0, 10.2, 4.6, 8.8);
    ctx.stroke();

    ctx.restore();
    ctx.restore();
  }

  // 通关第一拍：精准还原图三招牌招架姿（宽马步、右臂抬起张掌招架、左拳紧收奶油腹前、冷静薄荷圆眼）
  function drawVictoryParryPose(ctx, dessertId) {
    // 宽马步双脚（外八稳蹲）
    drawWebbedFoot(ctx, -18.5, -2.2, 9.2, 3.2, 0.04, true);
    drawWebbedFoot(ctx, 19.5, -2.2, 9.2, 3.2, -0.04, false);

    // 宽马步粗壮弯曲双腿
    drawClayLeg(ctx, -9, -15, -21, -13, -17.5, -3, 7.4);
    drawClayLeg(ctx, 9, -15, 21, -13, 18.5, -3, 7.4);

    // 稳重梨形奶黄身躯（略微下蹲，身高约 57px）
    ctx.save();
    ctx.translate(0, 1.5);
    drawPearTorso(ctx, 0.5, 0, 1.04);

    // 前臂（面向方向抬起向前招架，张开灰棕手掌）
    drawClayArm(ctx, 14, -36, 22, -32, 29, -41, 6.8);
    drawClayHand(ctx, 30.5, -42.5, 4.9, 'open', 0.35);

    // 后臂（左拳紧收奶油腹前）
    drawClayArm(ctx, -14.5, -35, -22, -25, -5.5, -24.5, 6.8);
    drawClayHand(ctx, -4.2, -24.5, 4.6, 'fist', 0);

    // 若携带甜品，贴合挂在腰际或稳稳托于前掌旁
    if (dessertId) {
      drawDessertIcon(ctx, dessertId, -19, -46, 0.55);
    }

    // 冷静薄荷绿圆眼 + 沉着平嘴（严格对照图三）
    drawMintEye(ctx, -4.2, -49.2, 3.7, 0.5, 0, false);
    drawMintEye(ctx, 6.6, -49.2, 3.8, 0.5, 0, false);

    ctx.strokeStyle = '#3E2710';
    ctx.lineWidth = 1.45;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.5, -44.2);
    ctx.quadraticCurveTo(1.8, -43.5, 5.2, -44.2);
    ctx.stroke();
    ctx.restore();
  }

  // 跳舞普攻 4 段（严格对照图五：0 比耶高抬踢腿、1 双臂摇摆旋风、2 功夫招架前推掌、3 腾空大字跳砸地）
  function drawDancePose(ctx, step, movePhase, dessertId) {
    var s = ((step % 4) + 4) % 4;
    var groove = Math.sin((movePhase || 0) * 1.4);

    if (s === 0) {
      // 0: 比耶高抬踢腿舞（图五右下/上中融合：单脚站稳、另一腿高抬踢起、双手比耶✌）
      drawWebbedFoot(ctx, -4.5, -2, 8.2, 3.0, 0, false);
      drawClayLeg(ctx, -5, -14, -7, -8, -4.5, -2.5, 7.0);

      // 高抬踢腿
      drawClayLeg(ctx, 7, -14, 17, -17, 23, -24, 6.8);
      drawWebbedFoot(ctx, 24.5, -25.5, 7.6, 3.2, -0.78, false);

      ctx.save();
      ctx.translate(0, -12);
      ctx.rotate(-0.14 + groove * 0.04);
      ctx.translate(0, 12);
      drawPearTorso(ctx, 1, 0, 1.0);

      // 双臂上扬比耶 ✌
      drawClayArm(ctx, -14, -35, -23, -38, -21, -48, 6.4);
      drawClayHand(ctx, -21.5, -49.5, 4.2, 'peace', -0.2);

      drawClayArm(ctx, 14, -35, 23, -38, 22, -48, 6.4);
      if (dessertId) {
        drawClayHand(ctx, 22.5, -49.5, 4.1, 'peace', 0.2);
        drawDessertIcon(ctx, dessertId, 28, -56, 0.52);
      } else {
        drawClayHand(ctx, 22.5, -49.5, 4.2, 'peace', 0.2);
      }

      // 俏皮眨眼微笑
      drawMintEye(ctx, -4, -49.5, 3.6, 0.4, -0.1, false);
      drawMintEye(ctx, 6.2, -49.5, 3.6, 0.4, -0.1, true);
      ctx.strokeStyle = '#4A260C';
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-2, -44.6);
      ctx.quadraticCurveTo(2, -41.4, 5.8, -44.6);
      ctx.stroke();
      ctx.restore();

      // 踢腿轻光弧
      ctx.strokeStyle = 'rgba(255, 228, 94, 0.72)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(11, -15, 18, -0.8, 0.25);
      ctx.stroke();
      return;
    }

    if (s === 1) {
      // 1: 双臂摇摆旋风（动感扭腰 + 双臂横甩 + 旋风丝带）
      drawWebbedFoot(ctx, -11, -2, 8.0, 2.9, 0.1, true);
      drawWebbedFoot(ctx, 12, -2, 8.0, 2.9, -0.1, false);
      drawClayLeg(ctx, -7, -14, -13, -9, -10, -2.5, 6.8);
      drawClayLeg(ctx, 8, -14, 14, -8, 11.5, -2.5, 6.8);

      // 后层旋风丝带
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.58)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(0, -29, 28, 8.5, -0.15, Math.PI * 0.95, Math.PI * 2.05);
      ctx.stroke();

      ctx.save();
      ctx.translate(0, -12);
      ctx.rotate(0.12);
      ctx.translate(0, 12);
      drawPearTorso(ctx, 2, 1, 0.98);

      // 甩臂旋风动作
      drawClayArm(ctx, -14, -34, -24, -31, -28, -24, 6.5);
      drawClayHand(ctx, -29.5, -23.5, 4.4, 'open', -1.2);

      drawClayArm(ctx, 14, -35, 24, -37, 29, -32, 6.5);
      drawClayHand(ctx, 30.5, -31.5, 4.5, 'open', 1.1);
      if (dessertId) {
        drawDessertIcon(ctx, dessertId, 33, -38, 0.54);
      }

      drawMintEye(ctx, -2.2, -48.5, 3.6, 0.7, 0, false);
      drawMintEye(ctx, 7.6, -48.5, 3.6, 0.7, 0, false);
      ctx.fillStyle = '#B83232';
      ctx.beginPath();
      ctx.ellipse(3.4, -43.2, 3.2, 2.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 前层金色节拍旋风弧
      ctx.strokeStyle = 'rgba(255, 224, 82, 0.85)';
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(0, -27, 30, 9.5, -0.15, 0.05, Math.PI * 0.92);
      ctx.stroke();
      return;
    }

    if (s === 2) {
      // 2: 功夫招架前推掌（低弓步前推灰棕大掌 + 冲击气浪）
      drawWebbedFoot(ctx, -16, -2, 8.6, 3.0, 0.06, true);
      drawWebbedFoot(ctx, 16, -2, 8.6, 3.0, -0.04, false);
      drawClayLeg(ctx, -8, -14, -15, -10, -15.5, -2.5, 7.2);
      drawClayLeg(ctx, 8, -14, 18, -12, 15.5, -2.5, 7.2);

      ctx.save();
      ctx.translate(2, 1);
      drawPearTorso(ctx, 3, 1, 1.02);

      // 后拳紧收腹前
      drawClayArm(ctx, -14, -34, -20, -24, -6, -24, 6.8);
      drawClayHand(ctx, -5, -24, 4.6, 'fist', 0);

      // 前掌大力前推
      drawClayArm(ctx, 13, -35, 23, -36, 31, -37, 7.0);
      drawClayHand(ctx, 32.5, -37.5, 5.2, 'open', 0.95);
      if (dessertId) {
        drawDessertIcon(ctx, dessertId, -16, -42, 0.5);
      }

      // 锐利推掌波纹弧
      ctx.strokeStyle = 'rgba(134, 239, 172, 0.88)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(32, -37, 11, -0.95, 0.95);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 245, 160, 0.92)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(36, -37, 14, -0.75, 0.75);
      ctx.stroke();

      drawMintEye(ctx, -1.5, -48.5, 3.7, 0.8, 0, false);
      drawMintEye(ctx, 8.2, -48.5, 3.8, 0.8, 0, false);
      ctx.strokeStyle = '#3E2710';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0.5, -43.5);
      ctx.lineTo(6.8, -43.8);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // 3: 腾空大字跳砸地（严格对照图五上中下大字跳！）
    ctx.save();
    ctx.translate(0, -6);

    // 砸地星芒光环
    ctx.strokeStyle = 'rgba(255, 208, 56, 0.85)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 4, 24, 6.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 腾空卷曲双腿（图五大字跳特征）
    drawClayLeg(ctx, -7, -14, -12, -7, -6.5, -2.5, 6.6);
    drawClayLeg(ctx, 7, -14, 12, -7, 6.5, -2.5, 6.6);
    drawWebbedFoot(ctx, -7.2, -0.5, 6.6, 3.4, 0.62, true);
    drawWebbedFoot(ctx, 7.2, -0.5, 6.6, 3.4, -0.62, false);

    drawPearTorso(ctx, 0, -1, 1.05);

    // 双臂高举大字张开（V 字伸展 + 张开五指）
    drawClayArm(ctx, -13, -36, -21, -44, -26, -53, 6.5);
    drawClayHand(ctx, -27.5, -54.5, 4.7, 'open', -0.45);

    drawClayArm(ctx, 13, -36, 21, -44, 26, -53, 6.5);
    drawClayHand(ctx, 27.5, -54.5, 4.7, 'open', 0.45);

    if (dessertId) {
      drawDessertIcon(ctx, dessertId, 0, -64, 0.56);
    }

    drawMintEye(ctx, -5, -50.2, 3.6, 0, -0.3, false);
    drawMintEye(ctx, 5, -50.2, 3.6, 0, -0.3, false);
    ctx.fillStyle = '#A62B2B';
    ctx.beginPath();
    ctx.arc(0, -45, 3.0, 0, Math.PI);
    ctx.fill();
    ctx.restore();
  }

  function drawNormalPlayer(ctx, state, movePhase, dessertId) {
    var isMoving = (state === 'walk' || state === 'move' || state === 'run');
    var isSing = (state === 'sing');
    var isJump = (state === 'jump' || state === 'air');
    var isHurt = (state === 'hurt');

    var stride = isMoving ? Math.sin(movePhase || 0) : 0;
    var bob = isMoving ? Math.abs(Math.sin(movePhase || 0)) * -2.6 : Math.sin((movePhase || 0) * 0.6) * 0.9;

    // 腿部姿态
    if (isJump) {
      drawClayLeg(ctx, -7, -14, -12, -9, -9, -4, 6.8);
      drawClayLeg(ctx, 7, -14, 14, -10, 12, -5, 6.8);
      drawWebbedFoot(ctx, -9.5, -3, 7.6, 3.0, 0.3, true);
      drawWebbedFoot(ctx, 13, -4, 7.6, 3.0, -0.35, false);
    } else {
      var lx = -7 + stride * 7.5;
      var ly = Math.min(0, -stride * 3.2);
      var rx = 8 - stride * 7.5;
      var ry = Math.min(0, stride * 3.2);

      drawWebbedFoot(ctx, lx, -2 + ly, 8.0, 3.0, 0, false);
      drawClayLeg(ctx, -6, -14 + bob, lx - 1, -8 + ly * 0.5, lx, -2.5 + ly, 7.0);

      drawWebbedFoot(ctx, rx, -2 + ry, 8.0, 3.0, 0, false);
      drawClayLeg(ctx, 7, -14 + bob, rx + 1, -8 + ry * 0.5, rx, -2.5 + ry, 7.0);
    }

    ctx.save();
    ctx.translate(0, bob);
    if (isHurt) ctx.rotate(-0.18);
    else if (isMoving) ctx.rotate(0.05);

    // 后臂
    var backArmSwing = isMoving ? -stride * 6.5 : 0;
    drawClayArm(ctx, -13, -34, -19 + backArmSwing * 0.5, -26, -16 + backArmSwing, -20, 6.4);
    drawClayHand(ctx, -16 + backArmSwing, -19.5, 4.1, 'default', 0);

    // 梨形奶黄主体 + 奶油肚
    drawPearTorso(ctx, 1.2, 0, 1.0);

    // 前臂（手持甜品或唱歌高举）
    if (isSing) {
      drawClayArm(ctx, 13, -34, 21, -33, 25, -40, 6.5);
      drawClayHand(ctx, 25.5, -40.5, 4.2, 'open', 0.25);
      if (dessertId) {
        drawDessertIcon(ctx, dessertId, 28, -47, 0.62);
      }
    } else if (dessertId) {
      drawClayArm(ctx, 13, -34, 20, -28, 23, -29, 6.5);
      drawClayHand(ctx, 23.5, -29, 4.2, 'fist', 0);
      drawDessertIcon(ctx, dessertId, 26, -34.5, 0.60);
    } else if (isJump) {
      drawClayArm(ctx, 13, -35, 20, -40, 22, -46, 6.5);
      drawClayHand(ctx, 22.5, -47, 4.2, 'open', 0.3);
    } else {
      var frontArmSwing = isMoving ? stride * 6.5 : 0;
      drawClayArm(ctx, 13, -34, 19 + frontArmSwing * 0.5, -26, 17 + frontArmSwing, -20, 6.5);
      drawClayHand(ctx, 17.5 + frontArmSwing, -19.5, 4.2, 'default', 0);
    }

    // 面部：薄荷绿圆眼 + 表情
    if (isHurt) {
      drawMintEye(ctx, -3.5, -49.2, 3.6, 0, 0, true);
      drawMintEye(ctx, 6.8, -49.2, 3.6, 0, 0, true);
      ctx.strokeStyle = '#4A260C';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-1, -43.2);
      ctx.quadraticCurveTo(2.4, -45.5, 5.8, -43.2);
      ctx.stroke();
    } else {
      drawMintEye(ctx, -3.6, -49.4, 3.65, 0.45, isSing ? -0.2 : 0, false);
      drawMintEye(ctx, 6.8, -49.4, 3.75, 0.45, isSing ? -0.2 : 0, false);

      if (isSing) {
        // 张嘴欢唱 + 音符声波弧
        ctx.fillStyle = makeMouthGrad(ctx, 2.4, -43.4, 4.5);
        ctx.beginPath();
        ctx.ellipse(2.6, -43.4, 3.6, 4.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#DF5656';
        ctx.beginPath();
        ctx.ellipse(2.6, -41.4, 2.1, 1.3, 0, 0, Math.PI * 2);
        ctx.fill();

        // 唱出音符弧
        ctx.strokeStyle = 'rgba(255, 228, 92, 0.85)';
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(14, -44, 11, -0.75, 0.72);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(249, 115, 22, 0.65)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(17, -44, 17, -0.68, 0.65);
        ctx.stroke();

        var noteWave = Math.sin((movePhase || 0) * 2.2) * 2.5;
        drawMusicNote(ctx, 28, -55 + noteWave, 0.62, '#FFE866', true);
        drawMusicNote(ctx, 37, -43 - noteWave, 0.52, '#FF8FB1', false);
      } else {
        // 经典呆萌微微笑
        ctx.strokeStyle = '#3E2710';
        ctx.lineWidth = 1.45;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-1.8, -44.2);
        ctx.quadraticCurveTo(2.2, -42.8, 5.8, -44.2);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawPlayer(ctx, x, y, z, opts) {
    var o = opts || {};
    var facing = o.facing === -1 ? -1 : 1;
    var state = o.state || 'idle';
    var danceStep = o.danceStep || 0;
    var movePhase = o.movePhase || 0;
    var rapMode = !!o.rapMode;
    var laughPhase = o.laughPhase || 0;
    var victoryBeat = o.victoryBeat || null;
    var hitFlash = o.hitFlash || 0;
    var dessertId = o.dessertId || null;
    var scale = o.scale != null ? o.scale : 1;
    var jumpZ = Math.max(0, Number(z) || 0);

    // 地面投影（不随 z 抬高）
    drawGroundShadow(ctx, x, y, 19 * scale, 6.2 * scale, jumpZ);

    ctx.save();
    ctx.translate(x, y - jumpZ);
    ctx.scale(facing * scale, scale);

    if (state === 'victory') {
      if (victoryBeat === 'laugh') {
        drawLaughingFrog(ctx, laughPhase, true, true);
      } else {
        drawVictoryParryPose(ctx, dessertId);
      }
    } else if (rapMode) {
      drawLaughingFrog(ctx, laughPhase, true, false);
      // Rap 模式下若手持有甜品，放在身旁节拍光晕处清晰可见
      if (dessertId) {
        drawDessertIcon(ctx, dessertId, 26, -34, 0.56);
      }
    } else if (state === 'dance') {
      drawDancePose(ctx, danceStep, movePhase, dessertId);
    } else {
      drawNormalPlayer(ctx, state, movePhase, dessertId);
    }

    // 受击闪白叠加（无 模糊阴影，柔和贴合机身）
    if (hitFlash > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(hitFlash * 0.55, 0, 0.65);
      var fg = ctx.createRadialGradient(0, -30, 4, 0, -30, 30);
      fg.addColorStop(0, '#FFFFFF');
      fg.addColorStop(0.65, 'rgba(255, 245, 200, 0.72)');
      fg.addColorStop(1, 'rgba(255, 245, 200, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, -30, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  // =========================================================================
  // 2. drawEnemy(ctx, id, x, y, z, radius, opts)
  // 精准还原图四 12 宫格食物/装扮奶蛙 + 图五小奶娃/怒目奶蛙
  // 采用离屏缓存渲染核心软粘土躯干与装扮，动态绘制腿脚、攻击晃动与阶段光环
  // =========================================================================

  // 在标准局部坐标系（脚底中心为 0,0，标准高度 ~60px）绘制各敌人的静态核心软粘土模型
  function drawEnemyCore(ctx, id) {
    switch (id) {
      case 'baby_naiwa': {
        // 图五中排左上：软萌圆润小奶娃 + 怀抱巧克力糖针甜甜圈
        ctx.fillStyle = makeBabyYellowGrad(ctx, 0, -25, 25);
        ctx.beginPath();
        ctx.moveTo(0, -48);
        ctx.bezierCurveTo(14.5, -48, 17, -34, 19.5, -24);
        ctx.bezierCurveTo(22.5, -14, 17, -6.5, 0, -6.5);
        ctx.bezierCurveTo(-17, -6.5, -22.5, -14, -19.5, -24);
        ctx.bezierCurveTo(-17, -34, -14.5, -48, 0, -48);
        ctx.closePath();
        ctx.fill();
        drawSoftRim(ctx);

        // 圆嫩奶油腮红与微肚
        ctx.fillStyle = 'rgba(255, 252, 224, 0.55)';
        ctx.beginPath();
        ctx.ellipse(1, -17, 11.5, 9, 0, 0, Math.PI * 2);
        ctx.fill();

        // 大黑圆眼 + 软萌小嘴
        drawBabyEye(ctx, -6.5, -36.5, 4.4, 0.35, 0, 0);
        drawBabyEye(ctx, 7.4, -36.5, 4.4, 0.35, 0, 0);
        ctx.strokeStyle = '#5C3A16';
        ctx.lineWidth = 1.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-1.5, -31.5);
        ctx.quadraticCurveTo(1.2, -29.8, 3.8, -31.5);
        ctx.stroke();

        // 怀抱迷你巧克力糖针甜甜圈（图五同款）
        ctx.save();
        ctx.translate(10.5, -21);
        ctx.fillStyle = '#D9933B';
        ctx.beginPath();
        ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#5D331B';
        ctx.beginPath();
        ctx.arc(0, -0.3, 6.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFE478';
        ctx.beginPath();
        ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFF59D';
        ctx.fillRect(-3.8, -3.5, 2.2, 1.1);
        ctx.fillStyle = '#FF9EBE';
        ctx.fillRect(2.0, -3.2, 2.2, 1.1);
        ctx.fillStyle = '#7DD3FC';
        ctx.fillRect(-1.0, 3.0, 2.2, 1.1);
        ctx.restore();

        // 奶黄胖短手抱紧甜点（无灰棕掌，纯黄萌娃特征）
        ctx.fillStyle = makeBabyYellowGrad(ctx, 4, -20, 9);
        ctx.beginPath();
        ctx.ellipse(2.5, -20.5, 6.2, 3.8, 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(-15, -21, 5.2, 3.6, -0.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'angry_naiwa': {
        // 图五底部中间：凶萌怒目歪头小奶娃
        ctx.save();
        ctx.translate(0, -10);
        ctx.rotate(0.11);
        ctx.translate(0, 10);

        ctx.fillStyle = makeBabyYellowGrad(ctx, 0, -27, 27);
        ctx.beginPath();
        ctx.moveTo(0, -52);
        ctx.bezierCurveTo(16, -52, 19.5, -37, 21.5, -24);
        ctx.bezierCurveTo(23, -12, 16.5, -6, 0, -6);
        ctx.bezierCurveTo(-16.5, -6, -23, -12, -21.5, -24);
        ctx.bezierCurveTo(-19.5, -37, -16, -52, 0, -52);
        ctx.closePath();
        ctx.fill();
        drawSoftRim(ctx);

        // 垂下鼓气的奶黄小短手
        ctx.fillStyle = makeBabyYellowGrad(ctx, -18, -20, 8);
        ctx.beginPath();
        ctx.ellipse(-18.5, -18.5, 4.6, 7.2, 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(18.5, -18.5, 4.6, 7.2, -0.22, 0, Math.PI * 2);
        ctx.fill();

        // 立体倒八字怒目大眼（严格对照图五）
        drawBabyEye(ctx, -7.2, -37.2, 5.0, 0.25, 0.1, 1);
        drawBabyEye(ctx, 7.6, -37.2, 5.0, 0.25, 0.1, -1);

        // 委屈又凶萌的下弯瘪嘴
        ctx.strokeStyle = '#5A3612';
        ctx.lineWidth = 1.65;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-4.8, -28.8);
        ctx.quadraticCurveTo(0.4, -32.2, 5.4, -29.2);
        ctx.stroke();

        ctx.restore();
        break;
      }

      case 'banana': {
        // 图四中排左一：香蕉剥皮奶蛙
        // 内部奶黄奶蛙主体
        ctx.fillStyle = makeClayYellowGrad(ctx, 0, -32, 28);
        ctx.beginPath();
        ctx.moveTo(0, -56);
        ctx.bezierCurveTo(10.5, -56, 13, -44, 15.5, -33);
        ctx.bezierCurveTo(20, -22, 18, -8, 0, -8);
        ctx.bezierCurveTo(-18, -8, -20, -22, -15.5, -33);
        ctx.bezierCurveTo(-13, -44, -10.5, -56, 0, -56);
        ctx.closePath();
        ctx.fill();
        drawSoftRim(ctx);

        // 三片向下卷曲的香蕉剥皮花瓣
        var peelGrad = ctx.createLinearGradient(0, -36, 0, -10);
        peelGrad.addColorStop(0, '#FFF6AA');
        peelGrad.addColorStop(0.55, '#FFE052');
        peelGrad.addColorStop(1, '#E2A21C');

        // 左外剥皮
        ctx.fillStyle = peelGrad;
        ctx.beginPath();
        ctx.moveTo(-12, -35);
        ctx.bezierCurveTo(-27, -34, -31, -16, -24, -10);
        ctx.bezierCurveTo(-20, -15, -18, -24, -12, -26);
        ctx.closePath();
        ctx.fill();
        drawSoftRim(ctx);

        // 右外剥皮
        ctx.fillStyle = peelGrad;
        ctx.beginPath();
        ctx.moveTo(12, -35);
        ctx.bezierCurveTo(27, -34, 31, -16, 24, -10);
        ctx.bezierCurveTo(20, -15, 18, -24, 12, -26);
        ctx.closePath();
        ctx.fill();
        drawSoftRim(ctx);

        // 正中前垂香蕉皮瓣（内侧奶油亮色）
        var midPeel = ctx.createLinearGradient(0, -36, 0, -14);
        midPeel.addColorStop(0, '#FFFDF0');
        midPeel.addColorStop(0.65, '#FFF09E');
        midPeel.addColorStop(1, '#F2C338');
        ctx.fillStyle = midPeel;
        ctx.beginPath();
        ctx.moveTo(-10.5, -34);
        ctx.quadraticCurveTo(0, -38, 10.5, -34);
        ctx.bezierCurveTo(11, -22, 6, -13, 0, -12.5);
        ctx.bezierCurveTo(-6, -13, -11, -22, -10.5, -34);
        ctx.closePath();
        ctx.fill();
        drawSoftRim(ctx);

        // 面部
        drawMintEye(ctx, -5.2, -48.5, 3.2, 0.3, 0, false);
        drawMintEye(ctx, 5.2, -48.5, 3.2, 0.3, 0, false);
        ctx.strokeStyle = '#4A2C0E';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-2.5, -43.8);
        ctx.quadraticCurveTo(0, -42.5, 2.5, -43.8);
        ctx.stroke();
        break;
      }

      case 'cheese': {
        // 图四底排右一：三角奶酪奶蛙（圆润三角瑞士奶酪体型 + 凹陷奶酪孔洞）
        var cg = ctx.createRadialGradient(-6, -38, 4, 0, -26, 36);
        cg.addColorStop(0, '#FFF49E');
        cg.addColorStop(0.48, '#FFD844');
        cg.addColorStop(0.86, '#EEA01C');
        cg.addColorStop(1, '#CC7A0E');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.moveTo(0, -56);
        ctx.bezierCurveTo(7.5, -56, 13, -44, 21, -26);
        ctx.bezierCurveTo(26.5, -14, 25.5, -8, 16, -7.5);
        ctx.lineTo(-16, -7.5);
        ctx.bezierCurveTo(-25.5, -8, -26.5, -14, -21, -26);
        ctx.bezierCurveTo(-13, -44, -7.5, -56, 0, -56);
        ctx.closePath();
        ctx.fill();
        drawSoftRim(ctx);

        // 瑞士奶酪立体凹坑孔洞
        var holes = [
          [-9.5, -24, 4.4, 3.8], [8.5, -29, 3.8, 3.5], [1.5, -16, 4.8, 4.2],
          [-14.5, -13.5, 3.1, 2.8], [13.5, -16.5, 3.6, 3.2], [-2.5, -32.5, 2.4, 2.1]
        ];
        for (var h = 0; h < holes.length; h++) {
          var hl = holes[h];
          var hg = ctx.createRadialGradient(hl[0] + 1, hl[1] + 1, 0.5, hl[0], hl[1], hl[2] * 1.2);
          hg.addColorStop(0, '#D48312');
          hg.addColorStop(0.7, '#E9A124');
          hg.addColorStop(1, '#F9C63C');
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.ellipse(hl[0], hl[1], hl[2], hl[3], 0.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // 奶蛙小手从奶酪两侧探出
        drawClayHand(ctx, -20, -18, 3.2, 'default', 0);
        drawClayHand(ctx, 20, -18, 3.2, 'default', 0);

        // 顶部呆萌薄荷眼
        drawMintEye(ctx, -4.6, -45.5, 3.0, 0.2, 0, false);
        drawMintEye(ctx, 4.6, -45.5, 3.0, 0.2, 0, false);
        ctx.strokeStyle = '#4A2C0E';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(-2.2, -41.2);
        ctx.quadraticCurveTo(0, -40.2, 2.2, -41.2);
        ctx.stroke();
        break;
      }

      case 'cactus': {
        // 图四底排右二：带粉花仙人掌奶蛙
        // 左右上翘仙人掌小臂
        var armG = ctx.createRadialGradient(-20, -34, 2, -20, -28, 12);
        armG.addColorStop(0, '#B5E868');
        armG.addColorStop(0.7, '#6DB842');
        armG.addColorStop(1, '#438226');
        ctx.fillStyle = armG;
        ctx.beginPath();
        ctx.ellipse(-20.5, -31, 6.2, 9.5, -0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(20.5, -31, 6.2, 9.5, 0.32, 0, Math.PI * 2);
        ctx.fill();

        // 翠绿棱纹仙人掌外套身躯
        var cg2 = ctx.createRadialGradient(-6, -34, 4, 0, -26, 28);
        cg2.addColorStop(0, '#B9EC6A');
        cg2.addColorStop(0.55, '#72BE44');
        cg2.addColorStop(1, '#428024');
        ctx.fillStyle = cg2;
        ctx.beginPath();
        ctx.ellipse(0, -25, 20.5, 22, 0, 0, Math.PI * 2);
        ctx.fill();

        // 仙人掌纵向棱线与白色小刺点
        ctx.strokeStyle = 'rgba(48, 102, 22, 0.42)';
        ctx.lineWidth = 1.2;
        var ribXs = [-11, -4, 4, 11];
        for (var r = 0; r < ribXs.length; r++) {
          ctx.beginPath();
          ctx.moveTo(ribXs[r] * 0.7, -44);
          ctx.quadraticCurveTo(ribXs[r] * 1.15, -25, ribXs[r] * 0.72, -7);
          ctx.stroke();
        }
        ctx.fillStyle = '#F7FFE8';
        var spines = [
          [-12, -26], [-11, -18], [-4.5, -22], [-4.2, -13],
          [4.5, -22], [4.2, -13], [12, -26], [11, -18],
          [-21, -33], [21, -33]
        ];
        for (var sp = 0; sp < spines.length; sp++) {
          ctx.beginPath();
          ctx.arc(spines[sp][0], spines[sp][1], 1.15, 0, Math.PI * 2);
          ctx.fill();
        }

        // 上方露出的奶黄圆脸蛋
        ctx.fillStyle = makeClayYellowGrad(ctx, 0, -40, 15);
        ctx.beginPath();
        ctx.ellipse(0, -39.5, 11.8, 11.2, 0, 0, Math.PI * 2);
        ctx.fill();
        drawSoftRim(ctx);

        // 两侧探出小手
        drawClayHand(ctx, -18, -19, 3.4, 'default', 0);
        drawClayHand(ctx, 18, -19, 3.4, 'default', 0);

        // 标志性头顶三瓣小粉花
        ctx.save();
        ctx.translate(4, -52.5);
        ctx.fillStyle = '#FF8AB4';
        ctx.beginPath();
        ctx.arc(-4.2, 1.2, 3.6, 0, Math.PI * 2);
        ctx.arc(4.2, 1.2, 3.6, 0, Math.PI * 2);
        ctx.arc(0, -2.5, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFE46B';
        ctx.beginPath();
        ctx.arc(0, 0.2, 2.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        drawMintEye(ctx, -4.6, -42.5, 3.0, 0.2, 0, false);
        drawMintEye(ctx, 4.6, -42.5, 3.0, 0.2, 0, false);
        ctx.strokeStyle = '#4A2C0E';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(-2.2, -38.4);
        ctx.quadraticCurveTo(0, -37.2, 2.2, -38.4);
        ctx.stroke();
        break;
      }

      case 'sushi': {
        // 图四中排左二：三文鱼寿司奶蛙
        // 顶部露出的奶蛙头肩
        ctx.fillStyle = makeClayYellowGrad(ctx, 0, -43, 18);
        ctx.beginPath();
        ctx.moveTo(0, -56);
        ctx.bezierCurveTo(10, -56, 13, -44, 15, -34);
        ctx.lineTo(-15, -34);
        ctx.bezierCurveTo(-13, -44, -10, -56, 0, -56);
        ctx.closePath();
        ctx.fill();
        drawSoftRim(ctx);

        // 底部颗粒感白米饭团
        var rg = ctx.createRadialGradient(-4, -18, 2, 0, -16, 20);
        rg.addColorStop(0, '#FFFFFF');
        rg.addColorStop(0.7, '#F3EEE4');
        rg.addColorStop(1, '#D5CCB9');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.ellipse(0, -16.5, 17.5, 10.5, 0, 0, Math.PI * 2);
        ctx.fill();
        // 米粒凹凸点缀
        ctx.fillStyle = 'rgba(205, 194, 175, 0.65)';
        var grains = [[-9, -15], [-4, -12], [2, -14], [8, -12.5], [11, -17], [-6, -19], [4, -18.5]];
        for (var g = 0; g < grains.length; g++) {
          ctx.beginPath();
          ctx.ellipse(grains[g][0], grains[g][1], 2.2, 1.3, 0.3, 0, Math.PI * 2);
          ctx.fill();
        }

        // 鲜亮厚切三文鱼盖片 + 白色脂肪纹理
        var sg = ctx.createLinearGradient(-24, -34, 24, -14);
        sg.addColorStop(0, '#FF9E6B');
        sg.addColorStop(0.5, '#FF6D3B');
        sg.addColorStop(1, '#D9481E');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.moveTo(-25, -18);
        ctx.bezierCurveTo(-26, -34, -12, -38, 0, -38);
        ctx.bezierCurveTo(12, -38, 26, -34, 25, -18);
        ctx.quadraticCurveTo(22, -13, 16, -17);
        ctx.quadraticCurveTo(0, -24, -16, -17);
        ctx.quadraticCurveTo(-22, -13, -25, -18);
        ctx.closePath();
        ctx.fill();

        // 白色弯曲脂肪条纹
        ctx.strokeStyle = 'rgba(255, 244, 232, 0.85)';
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-17, -20);
        ctx.quadraticCurveTo(-13, -31, -4, -35);
        ctx.moveTo(-6, -21);
        ctx.quadraticCurveTo(0, -31, 9, -35);
        ctx.moveTo(8, -21);
        ctx.quadraticCurveTo(15, -28, 20, -29);
        ctx.stroke();

        drawMintEye(ctx, -4.8, -48.5, 3.1, 0.25, 0, false);
        drawMintEye(ctx, 4.8, -48.5, 3.1, 0.25, 0, false);
        ctx.strokeStyle = '#4A2C0E';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(-2.2, -44.0);
        ctx.quadraticCurveTo(0, -42.8, 2.2, -44.0);
        ctx.stroke();
        break;
      }

      case 'donut': {
        // 图四底排左二：粉糖霜甜甜圈奶蛙
        // 上下探出的奶黄小脑袋与小圆屁股
        ctx.fillStyle = makeClayYellowGrad(ctx, 0, -34, 24);
        ctx.beginPath();
        ctx.ellipse(0, -45, 11.2, 10.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(0, -13, 14, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // 饱满甜甜圈面包底环
        var dg2 = ctx.createRadialGradient(-5, -31, 4, 0, -26, 23);
        dg2.addColorStop(0, '#FCE0A2');
        dg2.addColorStop(1, '#CC8832');
        ctx.fillStyle = dg2;
        ctx.beginPath();
        ctx.ellipse(0, -26, 22.5, 19.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // 粉糖霜波浪外层
        var pg = ctx.createRadialGradient(-6, -32, 3, 0, -27, 22);
        pg.addColorStop(0, '#FFD1E4');
        pg.addColorStop(0.65, '#FA86B3');
        pg.addColorStop(1, '#D95488');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.ellipse(0, -27, 21.2, 17.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // 中心空洞（露出柔阴影圆孔）
        var holeG = ctx.createRadialGradient(0, -26, 1, 0, -26, 6.2);
        holeG.addColorStop(0, '#FFF8EE');
        holeG.addColorStop(0.68, '#D9C2A8');
        holeG.addColorStop(1, '#9E6E46');
        ctx.fillStyle = holeG;
        ctx.beginPath();
        ctx.ellipse(0, -26.5, 5.6, 5.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // 彩色糖针
        var spList = [
          [-12, -33, '#FFF176', 0.4], [11, -34, '#7DD3FC', -0.5], [-14, -22, '#A7F3D0', -0.3],
          [13, -21, '#FDE047', 0.7], [-5, -39, '#FFFFFF', 0.2], [6, -38, '#FF7A59', -0.4],
          [-6, -15, '#7DD3FC', 0.5], [5, -14, '#FFFFFF', -0.2]
        ];
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        for (var i = 0; i < spList.length; i++) {
          ctx.save();
          ctx.translate(spList[i][0], spList[i][1]);
          ctx.rotate(spList[i][3]);
          ctx.strokeStyle = spList[i][2];
          ctx.beginPath();
          ctx.moveTo(-2.2, 0);
          ctx.lineTo(2.2, 0);
          ctx.stroke();
          ctx.restore();
        }

        // 两侧探出小手
        drawClayHand(ctx, -21.5, -24, 3.6, 'default', 0);
        drawClayHand(ctx, 21.5, -24, 3.6, 'default', 0);

        drawMintEye(ctx, -4.6, -48.5, 3.0, 0.2, 0, false);
        drawMintEye(ctx, 4.6, -48.5, 3.0, 0.2, 0, false);
        ctx.strokeStyle = '#4A2C0E';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(-2.2, -44.2);
        ctx.quadraticCurveTo(0, -43.0, 2.2, -44.2);
        ctx.stroke();
        break;
      }

      case 'fried_egg': {
        // 图四顶排左二：荷包蛋披肩奶蛙（小 Boss）
        // 奶蛙躯干
        drawPearTorso(ctx, 0, 1, 0.82);

        // 两侧垂手
        drawClayArm(ctx, -14, -33, -19, -24, -18, -16, 5.8);
        drawClayHand(ctx, -18, -15, 3.6, 'default', 0);
        drawClayArm(ctx, 14, -33, 19, -24, 18, -16, 5.8);
        drawClayHand(ctx, 18, -15, 3.6, 'default', 0);

        // 蛋白披肩（光泽柔白，斜披肩头与胸腹，对应图四）
        var ew = ctx.createRadialGradient(-8, -32, 3, -3, -27, 26);
        ew.addColorStop(0, '#FFFFFF');
        ew.addColorStop(0.75, '#F6F3EC');
        ew.addColorStop(1, '#DCD4C6');
        ctx.fillStyle = ew;
        ctx.beginPath();
        ctx.moveTo(-12, -49);
        ctx.bezierCurveTo(-24, -42, -25, -26, -20, -18);
        ctx.bezierCurveTo(-15, -10, -2, -10, 4, -17);
        ctx.bezierCurveTo(10, -23, 2, -31, -4, -36);
        ctx.bezierCurveTo(6, -40, 16, -34, 21, -36);
        ctx.bezierCurveTo(26, -39, 22, -48, 13, -51);
        ctx.bezierCurveTo(6, -54, -4, -54, -12, -49);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(180, 168, 146, 0.35)';
        ctx.lineWidth = 0.9;
        ctx.stroke();

        // 头顶亮橙黄圆润蛋黄帽
        var yk = ctx.createRadialGradient(5, -56.5, 1.5, 7, -54, 11);
        yk.addColorStop(0, '#FFE36E');
        yk.addColorStop(0.55, '#FFAE1A');
        yk.addColorStop(1, '#D97308');
        ctx.fillStyle = yk;
        ctx.beginPath();
        ctx.ellipse(7, -53.8, 9.5, 5.8, 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 240, 0.65)';
        ctx.beginPath();
        ctx.ellipse(4.5, -55.8, 3.2, 1.4, 0.1, 0, Math.PI * 2);
        ctx.fill();

        // 脸部露出在蛋白围巾内侧
        drawMintEye(ctx, -4.5, -45.2, 3.2, 0.25, 0, false);
        drawMintEye(ctx, 4.8, -45.2, 3.2, 0.25, 0, false);
        ctx.strokeStyle = '#4A2C0E';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-2.2, -40.8);
        ctx.quadraticCurveTo(0, -39.6, 2.5, -40.8);
        ctx.stroke();
        break;
      }

      case 'croissant': {
        // 图四中排右二：牛角包奶蛙（小 Boss）
        // 顶部小头 + 底部圆肚
        ctx.fillStyle = makeClayYellowGrad(ctx, 0, -34, 24);
        ctx.beginPath();
        ctx.ellipse(0, -45.5, 11.5, 10.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(0, -14, 14.5, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // 巨大蓬松黄金牛角包斜裹腰腹（图四同款分层造型）
        var cg3 = ctx.createRadialGradient(-4, -33, 4, 0, -27, 29);
        cg3.addColorStop(0, '#FFE08E');
        cg3.addColorStop(0.52, '#F09D2D');
        cg3.addColorStop(0.88, '#C46414');
        cg3.addColorStop(1, '#94430A');
        ctx.fillStyle = cg3;

        // 左侧翘尾段
        ctx.beginPath();
        ctx.ellipse(-18, -21, 9.5, 6.2, -0.55, 0, Math.PI * 2);
        ctx.fill();
        // 中左段
        ctx.beginPath();
        ctx.ellipse(-9, -26, 12.5, 10.5, -0.42, 0, Math.PI * 2);
        ctx.fill();
        // 饱满主中段
        ctx.beginPath();
        ctx.ellipse(2, -30, 14.5, 13.5, -0.22, 0, Math.PI * 2);
        ctx.fill();
        // 右侧卷段
        ctx.beginPath();
        ctx.ellipse(15, -31, 10.8, 10.5, 0.25, 0, Math.PI * 2);
        ctx.fill();

        // 烤色分节阴影线 + 酥皮高光
        ctx.strokeStyle = 'rgba(130, 52, 8, 0.5)';
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.moveTo(-13, -15);
        ctx.quadraticCurveTo(-18, -24, -10, -32);
        ctx.moveTo(-3, -16);
        ctx.quadraticCurveTo(-8, -28, 1, -40);
        ctx.moveTo(10, -19);
        ctx.quadraticCurveTo(6, -30, 14, -40);
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 248, 214, 0.45)';
        ctx.beginPath();
        ctx.ellipse(1, -35.5, 6.5, 2.5, -0.25, 0, Math.PI * 2);
        ctx.fill();

        drawClayHand(ctx, 18.5, -20, 3.6, 'default', 0);

        drawMintEye(ctx, -4.6, -48.5, 3.1, 0.2, 0, false);
        drawMintEye(ctx, 4.6, -48.5, 3.1, 0.2, 0, false);
        ctx.strokeStyle = '#4A2C0E';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-2.2, -44.2);
        ctx.quadraticCurveTo(0, -43.0, 2.2, -44.2);
        ctx.stroke();
        break;
      }

      case 'ice_cream': {
        // 图四底排左一：甜筒冰淇淋奶蛙（小 Boss）
        drawPearTorso(ctx, 0, 2, 0.95);

        // 下身华夫脆筒短裤（交叉格子纹）
        var wg = ctx.createLinearGradient(-16, -24, 16, -6);
        wg.addColorStop(0, '#F5BF6C');
        wg.addColorStop(0.55, '#DF9A42');
        wg.addColorStop(1, '#B46F22');
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.moveTo(-18.5, -23.5);
        ctx.quadraticCurveTo(0, -21, 18.5, -23.5);
        ctx.lineTo(12.2, -8.5);
        ctx.quadraticCurveTo(0, -5.5, -12.2, -8.5);
        ctx.closePath();
        ctx.fill();

        ctx.save();
        ctx.clip();
        ctx.strokeStyle = 'rgba(136, 74, 18, 0.45)';
        ctx.lineWidth = 1.05;
        for (var k = -24; k <= 24; k += 6) {
          ctx.beginPath();
          ctx.moveTo(k, -25);
          ctx.lineTo(k + 12, -5);
          ctx.moveTo(k, -25);
          ctx.lineTo(k - 12, -5);
          ctx.stroke();
        }
        ctx.restore();

        // 华夫顶边卷边
        ctx.strokeStyle = '#FBE0A8';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(-18.2, -23.5);
        ctx.quadraticCurveTo(0, -21, 18.2, -23.5);
        ctx.stroke();

        // 垂手
        drawClayArm(ctx, -16, -34, -20, -26, -18, -19, 5.5);
        drawClayHand(ctx, -18, -18, 3.4, 'default', 0);
        drawClayArm(ctx, 16, -34, 20, -26, 18, -19, 5.5);
        drawClayHand(ctx, 18, -18, 3.4, 'default', 0);

        // 蓬松香草旋涡冰淇淋帽（含两侧雪球蓬松耳坠，图四同款）
        var icG = ctx.createRadialGradient(-4, -55, 2, 0, -50, 20);
        icG.addColorStop(0, '#FFFFFF');
        icG.addColorStop(0.7, '#FAF2E3');
        icG.addColorStop(1, '#DFD2BC');
        ctx.fillStyle = icG;
        ctx.beginPath();
        ctx.arc(-13.5, -45, 7.2, 0, Math.PI * 2);
        ctx.arc(13.5, -45, 7.2, 0, Math.PI * 2);
        ctx.ellipse(0, -51.5, 13.5, 6.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-7.5, -54.5);
        ctx.bezierCurveTo(-5, -63, 4, -65, 3, -58.5);
        ctx.bezierCurveTo(9, -59, 8.5, -53, 5, -52);
        ctx.closePath();
        ctx.fill();

        drawMintEye(ctx, -4.8, -45.5, 3.1, 0.2, 0, false);
        drawMintEye(ctx, 4.8, -45.5, 3.1, 0.2, 0, false);
        ctx.strokeStyle = '#4A2C0E';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(-2.2, -41.2);
        ctx.quadraticCurveTo(0, -40.0, 2.2, -41.2);
        ctx.stroke();
        break;
      }

      case 'popcorn': {
        // 图四顶排左一：红白条纹爆米花奶蛙（小 Boss）
        // 红白条纹桶装下身
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(-21, -30);
        ctx.lineTo(21, -30);
        ctx.lineTo(16, -7.5);
        ctx.quadraticCurveTo(0, -5.5, -16, -7.5);
        ctx.closePath();
        ctx.fillStyle = '#FFFDF7';
        ctx.fill();
        ctx.clip();
        ctx.fillStyle = '#E03E36';
        ctx.fillRect(-21, -32, 6.5, 28);
        ctx.fillRect(-9.2, -32, 6.5, 28);
        ctx.fillRect(2.7, -32, 6.5, 28);
        ctx.fillRect(14.5, -32, 6.5, 28);
        // 桶身立体明暗
        var bShade = ctx.createLinearGradient(-21, 0, 21, 0);
        bShade.addColorStop(0, 'rgba(90, 20, 15, 0.22)');
        bShade.addColorStop(0.35, 'rgba(255, 255, 255, 0.12)');
        bShade.addColorStop(1, 'rgba(90, 20, 15, 0.26)');
        ctx.fillStyle = bShade;
        ctx.fillRect(-22, -32, 44, 28);
        ctx.restore();

        // 桶侧小手
        drawClayHand(ctx, -20.5, -20, 3.5, 'default', 0);
        drawClayHand(ctx, 20.5, -20, 3.5, 'default', 0);

        // 桶口蓬松一圈爆米花粒
        var rimPuffs = [
          [-18, -31.5, 5.2], [-11, -33, 5.4], [-4, -32.2, 5.0],
          [4, -32.2, 5.0], [11, -33, 5.4], [18, -31.5, 5.2]
        ];
        for (var i = 0; i < rimPuffs.length; i++) {
          drawPopcornPuff(ctx, rimPuffs[i][0], rimPuffs[i][1], rimPuffs[i][2]);
        }

        // 从爆米花堆里钻出的奶蛙头
        ctx.fillStyle = makeClayYellowGrad(ctx, 0, -42, 14);
        ctx.beginPath();
        ctx.ellipse(0, -42.5, 11.2, 10.5, 0, 0, Math.PI * 2);
        ctx.fill();
        drawSoftRim(ctx);

        // 头顶爆米花皇冠
        var topPuffs = [[-9.5, -51, 5.0], [-2.5, -55, 5.6], [5.5, -53.5, 5.4], [11, -48.5, 4.6]];
        for (var j = 0; j < topPuffs.length; j++) {
          drawPopcornPuff(ctx, topPuffs[j][0], topPuffs[j][1], topPuffs[j][2]);
        }

        drawMintEye(ctx, -4.6, -45.2, 3.0, 0.2, 0, false);
        drawMintEye(ctx, 4.6, -45.2, 3.0, 0.2, 0, false);
        ctx.strokeStyle = '#4A2C0E';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(-2.2, -41.0);
        ctx.quadraticCurveTo(0, -39.8, 2.2, -41.0);
        ctx.stroke();
        break;
      }

      case 'burger': {
        // 图四中排右一：双层芝士汉堡奶蛙（关底大 Boss）
        // 底部烤面包托
        var bunLow = ctx.createLinearGradient(-20, -16, 20, -7);
        bunLow.addColorStop(0, '#F5BC5E');
        bunLow.addColorStop(0.5, '#E49830');
        bunLow.addColorStop(1, '#B36816');
        ctx.fillStyle = bunLow;
        ctx.beginPath();
        ctx.ellipse(0, -13.5, 20.5, 6.8, 0, 0, Math.PI * 2);
        ctx.fill();

        // 下层厚牛肉饼
        ctx.fillStyle = '#5D2E16';
        ctx.beginPath();
        ctx.ellipse(0, -18.5, 22.8, 5.6, 0, 0, Math.PI * 2);
        ctx.fill();

        // 第一层融化芝士角
        ctx.fillStyle = '#FFD43B';
        ctx.beginPath();
        ctx.moveTo(-22, -21);
        ctx.lineTo(22, -21);
        ctx.lineTo(14, -14);
        ctx.lineTo(0, -12.5);
        ctx.lineTo(-14, -14.5);
        ctx.closePath();
        ctx.fill();

        // 上层牛肉饼（双层霸王感）
        ctx.fillStyle = '#6E3619';
        ctx.beginPath();
        ctx.ellipse(0, -24, 23.2, 5.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // 鲜红番茄片露出边缘
        ctx.fillStyle = '#E53935';
        ctx.beginPath();
        ctx.ellipse(-12, -27.5, 9, 2.8, -0.1, 0, Math.PI * 2);
        ctx.ellipse(12, -27.5, 9, 2.8, 0.1, 0, Math.PI * 2);
        ctx.fill();

        // 翠绿波浪生菜叶
        ctx.fillStyle = '#6AD651';
        var letWaves = [-19, -11, -3, 5, 13, 19];
        for (var l = 0; l < letWaves.length; l++) {
          ctx.beginPath();
          ctx.ellipse(letWaves[l], -30.5 + (l % 2) * 1.4, 7.2, 4.2, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // 顶部硕大芝麻汉堡包
        var bunTop = ctx.createRadialGradient(-7, -42, 4, 0, -35, 26);
        bunTop.addColorStop(0, '#FFE499');
        bunTop.addColorStop(0.55, '#F2A334');
        bunTop.addColorStop(1, '#BC6916');
        ctx.fillStyle = bunTop;
        ctx.beginPath();
        ctx.ellipse(0, -35.5, 22.8, 10.5, 0, Math.PI, 0);
        ctx.quadraticCurveTo(22.8, -31.5, 0, -31.5);
        ctx.quadraticCurveTo(-22.8, -31.5, -22.8, -35.5);
        ctx.fill();

        // 白芝麻粒
        ctx.fillStyle = '#FFF9DF';
        var seeds = [[-13, -39.5], [-7, -42], [7, -42], [13.5, -39], [-16, -35.5], [16, -35.5]];
        for (var sd = 0; sd < seeds.length; sd++) {
          ctx.beginPath();
          ctx.ellipse(seeds[sd][0], seeds[sd][1], 1.7, 0.9, 0.25 * (sd % 2 ? 1 : -1), 0, Math.PI * 2);
          ctx.fill();
        }

        // 两侧探出的奶蛙小手
        drawClayHand(ctx, -22, -20, 3.8, 'fist', 0);
        drawClayHand(ctx, 22, -20, 3.8, 'fist', 0);

        // 从汉堡包顶探出的霸气奶蛙小头
        ctx.fillStyle = makeClayYellowGrad(ctx, 0, -49, 13);
        ctx.beginPath();
        ctx.ellipse(0, -49.5, 10.2, 8.8, 0, 0, Math.PI * 2);
        ctx.fill();
        drawSoftRim(ctx);

        drawMintEye(ctx, -4.6, -52.2, 3.1, 0.2, 0, false);
        drawMintEye(ctx, 4.6, -52.2, 3.1, 0.2, 0, false);
        ctx.strokeStyle = '#4A2C0E';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-2.5, -48.0);
        ctx.quadraticCurveTo(0, -46.8, 2.5, -48.0);
        ctx.stroke();
        break;
      }

      case 'boba': {
        // 图四顶排右二：吸管珍珠奶茶奶蛙（关底大 Boss）
        // 右上角粗橙色吸管（穿出穹顶盖）
        ctx.save();
        ctx.strokeStyle = '#E8832E';
        ctx.lineWidth = 5.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(8, -42);
        ctx.lineTo(15.5, -62);
        ctx.stroke();
        ctx.strokeStyle = '#FFBC72';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(7.5, -43);
        ctx.lineTo(14.6, -61.5);
        ctx.stroke();
        ctx.restore();

        // 底部丝滑焦糖奶茶杯身
        var teaG = ctx.createRadialGradient(-7, -26, 4, 0, -21, 26);
        teaG.addColorStop(0, '#FBE1BC');
        teaG.addColorStop(0.55, '#E4AF72');
        teaG.addColorStop(1, '#B8783E');
        ctx.fillStyle = teaG;
        ctx.beginPath();
        ctx.moveTo(-20.5, -35);
        ctx.lineTo(20.5, -35);
        ctx.bezierCurveTo(22, -16, 17, -7, 0, -7);
        ctx.bezierCurveTo(-17, -7, -22, -16, -20.5, -35);
        ctx.closePath();
        ctx.fill();
        drawSoftRim(ctx);

        // 丰富饱满的黑糖珍珠（两排圆润立体）
        var bobaDots = [
          [-11, -13.5], [-4, -12.5], [3.5, -12.5], [10.5, -13.5],
          [-8, -20.5], [0, -19.5], [8, -20.5]
        ];
        for (var b = 0; b < bobaDots.length; b++) {
          var bd = bobaDots[b];
          var bg = ctx.createRadialGradient(bd[0] - 1, bd[1] - 1, 0.5, bd[0], bd[1], 3.4);
          bg.addColorStop(0, '#6B4228');
          bg.addColorStop(0.6, '#3B1F10');
          bg.addColorStop(1, '#200E06');
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.arc(bd[0], bd[1], 3.1, 0, Math.PI * 2);
          ctx.fill();
        }

        // 杯内侧探出的奶蛙小手
        drawClayHand(ctx, -19.5, -21, 3.6, 'default', 0);
        drawClayHand(ctx, 19.5, -21, 3.6, 'default', 0);

        // 奶蛙头探在杯口之上
        ctx.fillStyle = makeClayYellowGrad(ctx, 0, -44, 15);
        ctx.beginPath();
        ctx.ellipse(0, -44, 12.2, 11.2, 0, 0, Math.PI * 2);
        ctx.fill();
        drawSoftRim(ctx);

        drawMintEye(ctx, -4.6, -47.2, 3.0, 0.25, 0, false);
        drawMintEye(ctx, 4.6, -47.2, 3.0, 0.25, 0, false);
        ctx.strokeStyle = '#4A2C0E';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(-2.2, -43.0);
        ctx.quadraticCurveTo(0, -41.8, 2.2, -43.0);
        ctx.stroke();

        // 透明圆弧穹顶盖（罩住奶蛙头部）
        ctx.fillStyle = 'rgba(255, 252, 245, 0.22)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, -37.5, 16.5, Math.PI, 0);
        ctx.fill();
        ctx.stroke();

        // 穹顶盖亮高光弧
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, -37.5, 13.5, Math.PI * 1.15, Math.PI * 1.48);
        ctx.stroke();

        // 奶油厚杯沿
        var rimG = ctx.createLinearGradient(0, -39, 0, -32);
        rimG.addColorStop(0, '#FFF8E8');
        rimG.addColorStop(1, '#E6C79C');
        ctx.fillStyle = rimG;
        ctx.beginPath();
        ctx.ellipse(0, -35.5, 22.8, 5.0, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'astronaut':
      default: {
        // 图四顶排右一：透明头盔宇航员奶蛙（关底大 Boss）
        // 背后白色宇航生命背包
        ctx.fillStyle = '#DEDAD0';
        ctx.beginPath();
        ctx.ellipse(18.5, -24, 6.2, 12.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // 蓬松白色宇航服主躯干
        var suitG = ctx.createRadialGradient(-6, -28, 3, 0, -22, 25);
        suitG.addColorStop(0, '#FFFFFF');
        suitG.addColorStop(0.68, '#F2EFE9');
        suitG.addColorStop(1, '#CFC8BC');
        ctx.fillStyle = suitG;
        ctx.beginPath();
        ctx.ellipse(0, -22.5, 19.2, 16.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 138, 122, 0.35)';
        ctx.lineWidth = 1.0;
        ctx.stroke();

        // 宇航服白色粗双臂 + 灰棕手套
        ctx.strokeStyle = '#EBE7DF';
        ctx.lineWidth = 7.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-15, -29);
        ctx.quadraticCurveTo(-22, -24, -19, -16);
        ctx.moveTo(15, -29);
        ctx.quadraticCurveTo(22, -24, 19, -16);
        ctx.stroke();
        drawClayHand(ctx, -19.2, -15, 3.6, 'fist', 0);
        drawClayHand(ctx, 19.2, -15, 3.6, 'fist', 0);

        // 胸口银灰控制模块
        ctx.fillStyle = '#D6D2C9';
        ctx.strokeStyle = '#A8A295';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.rect(-6.5, -27.5, 13, 8.2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(-4.5, -25.2, 3.2, 2.2);
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(0.2, -25.2, 2.2, 2.2);
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(3.4, -25.2, 2.0, 2.2);

        // 头盔内部：奶蛙圆润奶黄头
        ctx.fillStyle = makeClayYellowGrad(ctx, 0, -45, 14);
        ctx.beginPath();
        ctx.ellipse(0, -44.5, 11.2, 11.2, 0, 0, Math.PI * 2);
        ctx.fill();
        drawSoftRim(ctx);

        drawMintEye(ctx, -4.6, -47.5, 3.0, 0.25, 0, false);
        drawMintEye(ctx, 4.6, -47.5, 3.0, 0.25, 0, false);
        ctx.strokeStyle = '#4A2C0E';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(-2.2, -43.2);
        ctx.quadraticCurveTo(0, -42.0, 2.2, -43.2);
        ctx.stroke();

        // 透明球形玻璃宇航头盔 + 银白金属颈环
        var helmG = ctx.createRadialGradient(-5, -51, 2, 0, -46, 19);
        helmG.addColorStop(0, 'rgba(255, 255, 255, 0.36)');
        helmG.addColorStop(0.7, 'rgba(204, 224, 245, 0.14)');
        helmG.addColorStop(1, 'rgba(130, 152, 180, 0.36)');
        ctx.fillStyle = helmG;
        ctx.beginPath();
        ctx.arc(0, -45.5, 16.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(232, 238, 246, 0.92)';
        ctx.lineWidth = 2.0;
        ctx.stroke();

        // 玻璃镜面弯月高光
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, -45.5, 13.6, Math.PI * 1.12, Math.PI * 1.48);
        ctx.stroke();

        // 宇航头盔颈圈
        ctx.fillStyle = '#E6E2D8';
        ctx.strokeStyle = '#B8B0A2';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.ellipse(0, -34, 15.2, 3.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }
    }
  }

  function drawPopcornPuff(ctx, x, y, r) {
    var g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r * 1.15);
    g.addColorStop(0, '#FFFDF2');
    g.addColorStop(0.65, '#FFE894');
    g.addColorStop(1, '#DFA332');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 获取/创建敌人核心贴图的 2x 超采样离屏缓存（仅缓存核心躯干与装扮，腿脚/光环实时动态）
  function getEnemyCacheEntry(id) {
    if (!CAN_OFFSCREEN) return null;
    if (enemySpriteCache[id]) return enemySpriteCache[id];

    var logicalW = 84;
    var logicalH = 88;
    var dpr = 2;
    var canvas = document.createElement('canvas');
    canvas.width = logicalW * dpr;
    canvas.height = logicalH * dpr;
    var cctx = canvas.getContext('2d');
    if (!cctx) return null;

    var anchorX = logicalW * 0.5;
    var anchorY = logicalH - 12;
    cctx.save();
    cctx.scale(dpr, dpr);
    cctx.translate(anchorX, anchorY);
    drawEnemyCore(cctx, id);
    cctx.restore();

    var entry = {
      canvas: canvas,
      logicalW: logicalW,
      logicalH: logicalH,
      anchorX: anchorX,
      anchorY: anchorY
    };
    enemySpriteCache[id] = entry;
    return entry;
  }

  function drawEnemy(ctx, id, x, y, z, radius, opts) {
    var enemyId = id || 'baby_naiwa';
    var o = opts || {};
    var facing = o.facing === -1 ? -1 : 1;
    var movePhase = o.movePhase || 0;
    var attackState = o.attackState || 'idle';
    var hitFlash = o.hitFlash || 0;
    var isBoss = !!o.isBoss;
    var phase = o.phase || 1;
    var jumpZ = Math.max(0, Number(z) || 0);

    var baseR = ENEMY_DEFAULT_RADIUS[enemyId] || 24;
    var targetR = radius != null ? radius : baseR;
    // 以标准 24px 半径对应 1.0 倍模型比例（~58px 身高），大 Boss 自动放大到威严街机尺寸
    var scale = targetR / 24;
    if (isBoss && radius == null) {
      scale = Math.max(scale, 1.55);
    }

    // 地面阴影
    drawGroundShadow(ctx, x, y, 18.5 * scale, 5.8 * scale, jumpZ);

    var stride = Math.sin(movePhase);
    var bob = Math.abs(Math.sin(movePhase)) * -2.2;
    var isBabyStyle = (enemyId === 'baby_naiwa' || enemyId === 'angry_naiwa');
    var isAstronaut = (enemyId === 'astronaut');

    // 攻击态倾斜与蓄力缩放
    var atkRot = 0;
    var atkScaleX = 1;
    var atkScaleY = 1;
    if (attackState === 'windup' || attackState === 'charge') {
      atkRot = -0.14;
      atkScaleX = 1.06;
      atkScaleY = 0.93;
    } else if (attackState === 'attack' || attackState === 'lunge' || attackState === 'slam') {
      atkRot = 0.16;
      atkScaleX = 1.08;
      atkScaleY = 0.96;
    }

    ctx.save();
    ctx.translate(x, y - jumpZ);

    // 宇航员二阶段：紫金失重光环（底层光晕 + 倾斜轨道环 + 失重星粒）
    if (isAstronaut && phase >= 2) {
      ctx.save();
      ctx.scale(scale, scale);
      var ag = ctx.createRadialGradient(0, -32, 8, 0, -32, 42);
      ag.addColorStop(0, 'rgba(192, 132, 252, 0.34)');
      ag.addColorStop(0.55, 'rgba(250, 204, 21, 0.20)');
      ag.addColorStop(1, 'rgba(147, 51, 234, 0)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, -32, 42, 0, Math.PI * 2);
      ctx.fill();

      // 双层斜紫金失重环
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.88)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, -28, 36, 12.5, -0.22, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(253, 224, 71, 0.86)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.ellipse(0, -30, 32, 10.5, 0.24, movePhase * 0.8, movePhase * 0.8 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    } else if (isBoss && phase >= 2) {
      // 其他关底大 Boss 二阶段暖金霸气底座环
      ctx.save();
      ctx.scale(scale, scale);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.78)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, -2, 27, 8.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.scale(facing * scale, scale);

    // 动态双腿（保证所有缓存小怪都有活泼迈步动画）
    var lx = -8.2 + stride * 4.5;
    var ly = Math.min(0, -stride * 2.2);
    var rx = 8.2 - stride * 4.5;
    var ry = Math.min(0, stride * 2.2);

    if (isBabyStyle) {
      // 小奶娃/怒目奶蛙：纯奶黄短胖圆腿（无灰棕脚）
      ctx.fillStyle = makeBabyYellowGrad(ctx, lx, -5 + ly, 6.5);
      ctx.beginPath();
      ctx.ellipse(lx, -4.2 + ly, 5.2, 5.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = makeBabyYellowGrad(ctx, rx, -5 + ry, 6.5);
      ctx.beginPath();
      ctx.ellipse(rx, -4.2 + ry, 5.2, 5.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (isAstronaut) {
      // 宇航员白色圆靴腿
      ctx.fillStyle = '#EFECE6';
      ctx.beginPath();
      ctx.ellipse(lx, -5.5 + ly, 5.2, 5.5, 0, 0, Math.PI * 2);
      ctx.ellipse(rx, -5.5 + ry, 5.2, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      drawWebbedFoot(ctx, lx, -1.8 + ly, 6.4, 2.5, 0, true);
      drawWebbedFoot(ctx, rx, -1.8 + ry, 6.4, 2.5, 0, false);
    } else {
      drawWebbedFoot(ctx, lx, -1.8 + ly, 6.8, 2.5, 0, true);
      drawWebbedFoot(ctx, rx, -1.8 + ry, 6.8, 2.5, 0, false);
      drawClayLeg(ctx, -7, -11 + bob, lx, -6 + ly * 0.5, lx, -2.5 + ly, 5.4);
      drawClayLeg(ctx, 7, -11 + bob, rx, -6 + ry * 0.5, rx, -2.5 + ry, 5.4);
    }

    // 核心躯干与装扮（使用离屏缓存或直绘）
    ctx.save();
    ctx.translate(0, bob);
    if (atkRot) ctx.rotate(atkRot);
    if (atkScaleX !== 1 || atkScaleY !== 1) ctx.scale(atkScaleX, atkScaleY);

    var cached = getEnemyCacheEntry(enemyId);
    if (cached) {
      ctx.drawImage(
        cached.canvas,
        -cached.anchorX,
        -cached.anchorY,
        cached.logicalW,
        cached.logicalH
      );
      // 精确贴合剪影的受击亮白闪光
      if (hitFlash > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp(hitFlash * 0.65, 0, 0.72);
        ctx.drawImage(
          cached.canvas,
          -cached.anchorX,
          -cached.anchorY,
          cached.logicalW,
          cached.logicalH
        );
        ctx.restore();
      }
    } else {
      drawEnemyCore(ctx, enemyId);
      if (hitFlash > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp(hitFlash * 0.5, 0, 0.65);
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, -28, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();

    // 宇航员二阶段前景环绕星点
    if (isAstronaut && phase >= 2) {
      var a1 = movePhase * 1.4;
      var sx1 = Math.cos(a1) * 33;
      var sy1 = -28 + Math.sin(a1) * 11;
      var sx2 = Math.cos(a1 + Math.PI) * 30;
      var sy2 = -30 + Math.sin(a1 + Math.PI) * 9.5;
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(sx1, sy1, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E879F9';
      ctx.beginPath();
      ctx.arc(sx2, sy2, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // =========================================================================
  // 3. drawDessertItem(ctx, dessertId, x, y, scale, bobPhase)
  // 6 档甜品：白 / 绿 / 蓝 / 紫 / 金 / 彩，带清晰品质光圈底托
  // =========================================================================

  function drawDessertItem(ctx, dessertId, x, y, scale, bobPhase) {
    var s = scale != null ? scale : 1;
    var bp = bobPhase || 0;
    var info = DESSERT_TIERS[dessertId] || DESSERT_TIERS.ice_cream_cone;
    var bobY = Math.sin(bp * 2.4) * 3.2;
    var pulse = 0.92 + Math.sin(bp * 3.0) * 0.08;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);

    // 地面品质光圈底托
    var gg = ctx.createRadialGradient(0, 10, 2, 0, 10, 22 * pulse);
    gg.addColorStop(0, info.glow);
    gg.addColorStop(0.7, info.glow.replace(/[\d.]+\)$/, '0.12)'));
    gg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.ellipse(0, 10, 22 * pulse, 8.2 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();

    // 品质光环主圈（彩档使用多色分段彩虹圈）
    if (info.tier === 'rainbow') {
      var cols = ['#FF5D8F', '#FACC15', '#4ADE80', '#38BDF8', '#C084FC'];
      ctx.lineWidth = 2.6;
      for (var c = 0; c < cols.length; c++) {
        var a0 = bp * 0.9 + (c * Math.PI * 2) / cols.length;
        var a1 = a0 + (Math.PI * 2) / cols.length + 0.06;
        ctx.strokeStyle = cols[c];
        ctx.beginPath();
        ctx.ellipse(0, 10, 16.5 * pulse, 5.8 * pulse, 0, a0, a1);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 10, 11.5, 4.0, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = info.ringEdge;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(0, 10, 16.2 * pulse, 5.6 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = info.ring;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 10, 13.8 * pulse, 4.6 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 向上微光柱（紫/金/彩高品阶额外增亮）
    if (info.tier === 'purple' || info.tier === 'gold' || info.tier === 'rainbow') {
      var beam = ctx.createLinearGradient(0, 10, 0, -24);
      beam.addColorStop(0, info.glow);
      beam.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(-11, 10);
      ctx.lineTo(-7, -22);
      ctx.lineTo(7, -22);
      ctx.lineTo(11, 10);
      ctx.closePath();
      ctx.fill();
    }

    // 悬浮甜品本体
    drawDessertIcon(ctx, dessertId, 0, -4 + bobY, 1.08);

    // 品质星芒微粒
    ctx.fillStyle = info.spark;
    var sx = Math.cos(bp * 2.1) * 14;
    var sy = -12 + Math.sin(bp * 2.8) * 5;
    ctx.beginPath();
    ctx.arc(sx, sy, 1.9, 0, Math.PI * 2);
    ctx.arc(-sx * 0.8, sy + 7, 1.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // =========================================================================
  // 4. drawProp(ctx, propType, x, y, hpRatio)
  // 可破坏零食木箱、饮料贩卖桶等街景互动道具
  // =========================================================================

  function drawCrackLines(ctx, hpRatio, w, h) {
    if (hpRatio >= 0.85) return;
    ctx.save();
    ctx.strokeStyle = '#3B1E08';
    ctx.lineWidth = hpRatio < 0.45 ? 1.8 : 1.25;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-w * 0.28, -h * 0.65);
    ctx.lineTo(-w * 0.06, -h * 0.48);
    ctx.lineTo(w * 0.14, -h * 0.56);
    if (hpRatio < 0.55) {
      ctx.moveTo(-w * 0.06, -h * 0.48);
      ctx.lineTo(-w * 0.14, -h * 0.22);
      ctx.lineTo(w * 0.22, -h * 0.18);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawProp(ctx, propType, x, y, hpRatio) {
    var hp = clamp(hpRatio != null ? hpRatio : 1, 0, 1);
    var type = String(propType || 'snack_crate').toLowerCase();

    ctx.save();
    ctx.translate(x, y);

    // 受损轻微歪斜
    var tilt = hp < 0.45 ? 0.06 : (hp < 0.8 ? -0.03 : 0);
    drawGroundShadow(ctx, 0, 0, 23, 7, 0);

    ctx.rotate(tilt);

    if (type.indexOf('barrel') !== -1 || type.indexOf('drink') !== -1 || type.indexOf('soda') !== -1 || type.indexOf('boba') !== -1) {
      // 饮料贩卖桶（2.5D 圆筒软粘土质感）
      var bg = ctx.createLinearGradient(-18, -42, 18, 0);
      bg.addColorStop(0, '#FF8A65');
      bg.addColorStop(0.35, '#FF5C58');
      bg.addColorStop(0.75, '#D9363E');
      bg.addColorStop(1, '#9E1F28');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(-16.5, -38);
      ctx.bezierCurveTo(-21, -26, -21, -12, -16, -2);
      ctx.quadraticCurveTo(0, 3, 16, -2);
      ctx.bezierCurveTo(21, -12, 21, -26, 16.5, -38);
      ctx.closePath();
      ctx.fill();

      // 上下金属卡箍
      ctx.strokeStyle = '#F5E6C8';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-18.8, -29);
      ctx.quadraticCurveTo(0, -25.5, 18.8, -29);
      ctx.moveTo(-18.5, -11);
      ctx.quadraticCurveTo(0, -7.5, 18.5, -11);
      ctx.stroke();

      // 桶顶盖面 + 饮品吸管/龙头装饰
      var topG = ctx.createRadialGradient(-4, -40, 2, 0, -38, 18);
      topG.addColorStop(0, '#FFF8E8');
      topG.addColorStop(0.75, '#F3D29A');
      topG.addColorStop(1, '#C99A5B');
      ctx.fillStyle = topG;
      ctx.beginPath();
      ctx.ellipse(0, -38, 16.8, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#A66D32';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // 桶身甜饮徽章圆贴纸
      ctx.fillStyle = '#FFFDF5';
      ctx.beginPath();
      ctx.arc(0, -20, 7.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(0, -20, 5.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3B1D0A';
      ctx.beginPath();
      ctx.arc(-1.8, -18.5, 1.3, 0, Math.PI * 2);
      ctx.arc(1.8, -18.5, 1.3, 0, Math.PI * 2);
      ctx.arc(0, -21.2, 1.3, 0, Math.PI * 2);
      ctx.fill();

      drawCrackLines(ctx, hp, 34, 40);
    } else if (type.indexOf('vending') !== -1 || type.indexOf('cart') !== -1 || type.indexOf('stall') !== -1) {
      // 街头迷你甜品贩卖柜
      ctx.fillStyle = '#F472B6';
      ctx.beginPath();
      ctx.rect(-19, -46, 38, 45);
      ctx.fill();
      ctx.fillStyle = '#FBCFE8';
      ctx.fillRect(-19, -49, 38, 6);
      // 玻璃展示窗
      ctx.fillStyle = '#E0F2FE';
      ctx.fillRect(-14, -39, 28, 20);
      drawDessertIcon(ctx, 'donut_ring', -6, -29, 0.45);
      drawDessertIcon(ctx, 'boba_chord', 6, -29, 0.45);
      // 取货口
      ctx.fillStyle = '#4A1D3A';
      ctx.fillRect(-11, -13, 22, 8);
      drawCrackLines(ctx, hp, 36, 46);
    } else {
      // 默认：可破坏零食木箱（2.5D 顶面+正面，贴有甜品印章）
      // 顶面（透视梯形）
      var topWood = ctx.createLinearGradient(-20, -44, 20, -34);
      topWood.addColorStop(0, '#F5CB86');
      topWood.addColorStop(1, '#D49A48');
      ctx.fillStyle = topWood;
      ctx.beginPath();
      ctx.moveTo(-18, -42);
      ctx.lineTo(18, -42);
      ctx.lineTo(22, -34);
      ctx.lineTo(-22, -34);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#8C541A';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // 正面木板体
      var frontWood = ctx.createLinearGradient(0, -34, 0, 0);
      frontWood.addColorStop(0, '#E0A450');
      frontWood.addColorStop(1, '#B37224');
      ctx.fillStyle = frontWood;
      ctx.fillRect(-22, -34, 44, 34);
      ctx.strokeStyle = '#7C4712';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-22, -34, 44, 34);

      // 内框与木板横缝
      ctx.strokeStyle = 'rgba(116, 62, 14, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-17.5, -29.5, 35, 25);
      ctx.beginPath();
      ctx.moveTo(-17.5, -21);
      ctx.lineTo(17.5, -21);
      ctx.moveTo(-17.5, -12.5);
      ctx.lineTo(17.5, -12.5);
      ctx.stroke();

      // 零食木箱斜向加固木条 + 甜品标记贴纸
      ctx.fillStyle = '#C98934';
      ctx.beginPath();
      ctx.moveTo(-17, -29);
      ctx.lineTo(-11, -29);
      ctx.lineTo(17, -5);
      ctx.lineTo(11, -5);
      ctx.closePath();
      ctx.fill();

      // 贴纸徽章
      ctx.fillStyle = '#FFF9E8';
      ctx.beginPath();
      ctx.arc(0, -17, 7.2, 0, Math.PI * 2);
      ctx.fill();
      drawDessertIcon(ctx, 'ice_cream_cone', 0, -16.5, 0.36);

      // 四角钉头
      ctx.fillStyle = '#5C3410';
      ctx.beginPath();
      ctx.arc(-19.5, -31.5, 1.3, 0, Math.PI * 2);
      ctx.arc(19.5, -31.5, 1.3, 0, Math.PI * 2);
      ctx.arc(-19.5, -2.5, 1.3, 0, Math.PI * 2);
      ctx.arc(19.5, -2.5, 1.3, 0, Math.PI * 2);
      ctx.fill();

      drawCrackLines(ctx, hp, 42, 36);
    }

    ctx.restore();
  }

  function clearCache() {
    enemySpriteCache = {};
  }

  global.QuestSprites = {
    drawPlayer: drawPlayer,
    drawEnemy: drawEnemy,
    drawDessertItem: drawDessertItem,
    drawProp: drawProp,
    DESSERT_TIERS: DESSERT_TIERS,
    ENEMY_IDS: Object.keys(ENEMY_DEFAULT_RADIUS),
    clearCache: clearCache
  };
})(typeof window !== 'undefined' ? window : globalThis);
