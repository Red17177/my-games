/* 奶蛙跳一跳 · 精细 2.5D 软陶渲染层（window.NaiwaJumpRenderer）
 * - 零 ctx.shadowBlur（全柔和多层投影与径向渐变，60 FPS 移动端友好）
 * - 2.5D 等轴测方块：6 种常规软陶方块 + 4 种彩蛋方块专属细节（便利店雨棚/音乐盒音符/蒸汽井盖/魔方九宫格）
 * - 软陶奶蛙双形态：常规/蓄力/空翻态 + 捧腹大笑态（前倾弯腰、弯眼大嘴露上下白牙、双手紧捂奶油肚皮剧烈抖动 + 哈哈浮字 + 金环冲击波）
 */
(function (global) {
  'use strict';

  var CFG = global.NaiwaJumpConfig || {};
  var ISO = CFG.ISO || { COS: Math.cos(Math.PI / 6), SIN: 0.5 };
  var COS30 = ISO.COS;
  var SIN30 = ISO.SIN;

  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // 在任意等轴测四边形面内进行双线性插值，便于精准贴合九宫格/木板/橱窗/雨棚
  function bilerp(p00, p10, p11, p01, u, v) {
    var topX = p00.x + (p10.x - p00.x) * u;
    var topY = p00.y + (p10.y - p00.y) * u;
    var botX = p01.x + (p11.x - p01.x) * u;
    var botY = p01.y + (p11.y - p01.y) * u;
    return {
      x: topX + (botX - topX) * v,
      y: topY + (botY - topY) * v
    };
  }

  function tracePoly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
  }

  function traceFaceQuad(ctx, p00, p10, p11, p01, u0, v0, u1, v1) {
    var a = bilerp(p00, p10, p11, p01, u0, v0);
    var b = bilerp(p00, p10, p11, p01, u1, v0);
    var c = bilerp(p00, p10, p11, p01, u1, v1);
    var d = bilerp(p00, p10, p11, p01, u0, v1);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
  }

  // ==================== 视口与 30° 等轴测投影 ====================
  function computeViewport(width, height) {
    var w = Math.max(320, width || 390);
    var h = Math.max(320, height || 640);
    var isPortrait = h >= w;
    // 手机竖屏与 PC 宽屏都能看清当前方块、下一目标块与起跳高弧
    var baseSpan = isPortrait ? Math.min(w, h * 0.62) : Math.min(h * 0.86, w * 0.56);
    var scale = clamp(baseSpan / 390, 0.72, 1.52);
    return {
      width: w,
      height: h,
      isPortrait: isPortrait,
      scale: scale,
      originX: w * 0.5,
      originY: isPortrait ? h * 0.60 : h * 0.62
    };
  }

  function project(wx, wy, wz, camera, view) {
    var cam = camera || { x: 0, y: 0, z: 0, zoom: 1 };
    var v = view || computeViewport(960, 640);
    var dx = wx - (cam.x || 0);
    var dz = wz - (cam.z || 0);
    var dy = wy - (cam.y || 0);
    var s = (cam.zoom || 1) * v.scale;
    return {
      x: v.originX + (dx - dz) * COS30 * s,
      y: v.originY - (dx + dz) * SIN30 * s - dy * s,
      scale: s
    };
  }

  function getBlockTopY(block) {
    return (block.dropY || 0) - (block.sinkY || 0);
  }

  function getBlockTopCenter(block, camera, view) {
    return project(block.x || 0, getBlockTopY(block), block.z || 0, camera, view);
  }

  function parseHexColor(hex) {
    if (!hex || hex.charAt(0) !== '#') return [247, 236, 220];
    var h = hex.slice(1);
    if (h.length === 3) {
      return [
        parseInt(h.charAt(0) + h.charAt(0), 16),
        parseInt(h.charAt(1) + h.charAt(1), 16),
        parseInt(h.charAt(2) + h.charAt(2), 16)
      ];
    }
    return [
      parseInt(h.slice(0, 2), 16) || 0,
      parseInt(h.slice(2, 4), 16) || 0,
      parseInt(h.slice(4, 6), 16) || 0
    ];
  }

  function lerpHex(cA, cB, t) {
    var a = parseHexColor(cA);
    var b = parseHexColor(cB);
    var r = Math.round(lerp(a[0], b[0], t));
    var g = Math.round(lerp(a[1], b[1], t));
    var bl = Math.round(lerp(a[2], b[2], t));
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
  }

  function resolveBlendedTheme(state) {
    var themes = CFG.BG_THEMES;
    if (!themes || !themes.length) {
      return {
        top: '#FFFDF8',
        mid: '#F7ECDC',
        bot: '#EBD9C1',
        glow: 'rgba(255, 245, 206, 0.72)',
        orbA: 'rgba(255, 255, 255, 0.42)',
        orbB: 'rgba(246, 212, 178, 0.30)',
        gridDot: 'rgba(164, 132, 98, 0.14)'
      };
    }
    if (state && typeof state.bgPhase === 'number' && isFinite(state.bgPhase)) {
      var len = themes.length;
      var phase = ((state.bgPhase % len) + len) % len;
      var idxA = Math.floor(phase);
      var idxB = (idxA + 1) % len;
      var t = phase - idxA;
      var tA = themes[idxA];
      var tB = themes[idxB];
      return {
        top: lerpHex(tA.top, tB.top, t),
        mid: lerpHex(tA.mid, tB.mid, t),
        bot: lerpHex(tA.bot, tB.bot, t),
        glow: t < 0.5 ? tA.glow : tB.glow,
        orbA: t < 0.5 ? tA.orbA : tB.orbA,
        orbB: t < 0.5 ? tA.orbB : tB.orbB,
        gridDot: t < 0.5 ? tA.gridDot : tB.gridDot
      };
    }
    var score = state && typeof state.score === 'number' ? state.score : 0;
    return CFG.getThemeByScore ? CFG.getThemeByScore(score) : themes[0];
  }

  // ==================== 1. 暖瓷柔光背景 ====================
  function drawBackground(ctx, view, state) {
    var w = view.width;
    var h = view.height;
    var theme = resolveBlendedTheme(state);

    var bgGrad = ctx.createLinearGradient(0, 0, w * 0.45, h);
    bgGrad.addColorStop(0, theme.top);
    bgGrad.addColorStop(0.54, theme.mid);
    bgGrad.addColorStop(1, theme.bot);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 右上角暖阳柔光
    var sunX = w * 0.78;
    var sunY = h * 0.18;
    var sunR = Math.max(w, h) * 0.56;
    var sunGrad = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR);
    sunGrad.addColorStop(0, theme.glow);
    sunGrad.addColorStop(0.55, 'rgba(255, 244, 212, 0.16)');
    sunGrad.addColorStop(1, 'rgba(255, 244, 212, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, w, h);

    // 柔和视差几何光斑（营造柔和暖瓷景深）
    var cam = (state && state.camera) || { x: 0, z: 0 };
    var px = ((cam.x - cam.z) * 0.12) % 240;
    var py = ((cam.x + cam.z) * 0.08) % 240;

    ctx.fillStyle = theme.orbA;
    ctx.beginPath();
    ctx.arc(w * 0.16 - px * 0.18, h * 0.24 + py * 0.14, Math.min(w, h) * 0.16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = theme.orbB;
    ctx.beginPath();
    ctx.arc(w * 0.86 - px * 0.14, h * 0.78 + py * 0.16, Math.min(w, h) * 0.20, 0, Math.PI * 2);
    ctx.fill();

    // 极淡等轴测点阵微纹（轻巧不抢视线）
    var step = Math.max(68, Math.round(74 * view.scale));
    var offX = ((-cam.x + cam.z) * COS30 * view.scale * 0.22) % step;
    var offY = ((cam.x + cam.z) * SIN30 * view.scale * 0.22) % step;
    if (offX < 0) offX += step;
    if (offY < 0) offY += step;
    ctx.fillStyle = theme.gridDot;
    for (var gx = offX - step; gx < w + step; gx += step) {
      for (var gy = offY - step; gy < h + step; gy += step) {
        ctx.beginPath();
        ctx.arc(gx, gy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // ==================== 2. 2.5D 等轴测软陶方块绘制 ====================
  function drawBoxShadow(ctx, cx, baseY, rx, ry, s, dropAlpha) {
    var shOx = 13 * s;
    var shOy = 7 * s;
    // 外层柔影
    ctx.fillStyle = 'rgba(108, 78, 52, ' + (0.10 * dropAlpha).toFixed(3) + ')';
    ctx.beginPath();
    ctx.moveTo(cx + shOx, baseY - ry * 1.04 + shOy);
    ctx.lineTo(cx + rx * 1.07 + shOx, baseY + shOy);
    ctx.lineTo(cx + shOx, baseY + ry * 1.06 + shOy);
    ctx.lineTo(cx - rx * 1.02 + shOx, baseY + shOy);
    ctx.closePath();
    ctx.fill();

    // 内层贴底投影
    ctx.fillStyle = 'rgba(88, 60, 38, ' + (0.14 * dropAlpha).toFixed(3) + ')';
    ctx.beginPath();
    ctx.moveTo(cx + shOx * 0.55, baseY - ry * 0.96 + shOy * 0.55);
    ctx.lineTo(cx + rx * 1.01 + shOx * 0.55, baseY + shOy * 0.55);
    ctx.lineTo(cx + shOx * 0.55, baseY + ry * 1.01 + shOy * 0.55);
    ctx.lineTo(cx - rx * 0.96 + shOx * 0.55, baseY + shOy * 0.55);
    ctx.closePath();
    ctx.fill();
  }

  function drawCylinderShadow(ctx, cx, baseY, erx, ery, s, dropAlpha) {
    var shOx = 12 * s;
    var shOy = 7 * s;
    ctx.fillStyle = 'rgba(104, 75, 50, ' + (0.11 * dropAlpha).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(cx + shOx, baseY + shOy, erx * 1.08, ery * 1.08, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(84, 58, 36, ' + (0.14 * dropAlpha).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(cx + shOx * 0.5, baseY + shOy * 0.55, erx * 1.01, ery * 1.01, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 绘制常规立方体基底（顶/左/右三面光影 + 圆角感高光边）
  function drawIsoPrism(ctx, T, R, F, L, Lb, Fb, Rb, pal, s) {
    // 左侧面（中暖调）
    var gLeft = ctx.createLinearGradient(L.x, L.y, Fb.x, Fb.y);
    gLeft.addColorStop(0, pal.leftTop);
    gLeft.addColorStop(1, pal.leftBot);
    tracePoly(ctx, [L, F, Fb, Lb]);
    ctx.fillStyle = gLeft;
    ctx.fill();

    // 右侧面（深阴影 + 底部微弱环境反光）
    var gRight = ctx.createLinearGradient(F.x, F.y, Rb.x, Rb.y);
    gRight.addColorStop(0, pal.rightTop);
    gRight.addColorStop(0.88, pal.rightBot);
    gRight.addColorStop(1, pal.rightTop);
    tracePoly(ctx, [F, R, Rb, Fb]);
    ctx.fillStyle = gRight;
    ctx.fill();

    // 顶面（明亮软陶柔光）
    var gTop = ctx.createLinearGradient(T.x - (R.x - T.x) * 0.4, T.y, F.x + (R.x - T.x) * 0.3, F.y);
    gTop.addColorStop(0, pal.topLight);
    gTop.addColorStop(1, pal.topDark);
    tracePoly(ctx, [T, R, F, L]);
    ctx.fillStyle = gTop;
    ctx.fill();

    // 顶面柔和圆角高光棱（左上受光边）
    ctx.save();
    ctx.strokeStyle = pal.rimHighlight || 'rgba(255,255,255,0.75)';
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = Math.max(1.4, 2.2 * s);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lerp(L.x, T.x, 0.08), lerp(L.y, T.y, 0.08));
    ctx.lineTo(T.x, T.y + 0.8 * s);
    ctx.lineTo(lerp(R.x, T.x, 0.08), lerp(R.y, T.y, 0.08));
    ctx.stroke();

    // 前棱微光
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = Math.max(1, 1.4 * s);
    ctx.beginPath();
    ctx.moveTo(L.x, L.y);
    ctx.lineTo(F.x, F.y);
    ctx.lineTo(R.x, R.y);
    ctx.stroke();
    ctx.restore();
  }

  // ---- 方块专属细节装饰 ----
  function drawPorcelainDetails(ctx, T, R, F, L, pal, s) {
    // 内嵌温润釉面框线 + 柔和斜向瓷光
    ctx.save();
    var p0 = bilerp(T, R, F, L, 0.14, 0.14);
    var p1 = bilerp(T, R, F, L, 0.86, 0.14);
    var p2 = bilerp(T, R, F, L, 0.86, 0.86);
    var p3 = bilerp(T, R, F, L, 0.14, 0.86);
    tracePoly(ctx, [p0, p1, p2, p3]);
    ctx.strokeStyle = pal.accent || '#E9D6BE';
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = Math.max(1, 1.5 * s);
    ctx.stroke();
    ctx.restore();
  }

  function drawCrateDetails(ctx, T, R, F, L, Lb, Fb, Rb, pal, s) {
    ctx.save();
    ctx.strokeStyle = pal.groove;
    ctx.lineWidth = Math.max(1.2, 1.8 * s);
    ctx.globalAlpha = 0.55;

    // 顶面三道木板拼缝
    for (var i = 1; i <= 2; i++) {
      var u = i / 3;
      var a = bilerp(T, R, F, L, u, 0.08);
      var b = bilerp(T, R, F, L, u, 0.92);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // 左/右侧面木箱边框与对角斜撑
    var drawSideBrace = function (p00, p10, p11, p01) {
      traceFaceQuad(ctx, p00, p10, p11, p01, 0.11, 0.12, 0.89, 0.88);
      ctx.stroke();
      var d0 = bilerp(p00, p10, p11, p01, 0.14, 0.16);
      var d1 = bilerp(p00, p10, p11, p01, 0.86, 0.84);
      ctx.beginPath();
      ctx.moveTo(d0.x, d0.y);
      ctx.lineTo(d1.x, d1.y);
      ctx.stroke();

      // 四角金属圆钉
      ctx.fillStyle = pal.nail;
      var nails = [[0.18, 0.22], [0.82, 0.22], [0.18, 0.78], [0.82, 0.78]];
      for (var n = 0; n < nails.length; n++) {
        var np = bilerp(p00, p10, p11, p01, nails[n][0], nails[n][1]);
        ctx.beginPath();
        ctx.arc(np.x, np.y, Math.max(1.2, 1.8 * s), 0, Math.PI * 2);
        ctx.fill();
      }
    };
    drawSideBrace(L, F, Fb, Lb);
    drawSideBrace(F, R, Rb, Fb);
    ctx.restore();
  }

  function drawMilkDetails(ctx, T, R, F, L, Lb, Fb, Rb, pal, s) {
    ctx.save();
    // 两侧奶蓝色清新腰带
    traceFaceQuad(ctx, L, F, Fb, Lb, 0, 0.56, 1, 0.84);
    ctx.fillStyle = pal.stripeLeft;
    ctx.fill();

    traceFaceQuad(ctx, F, R, Rb, Fb, 0, 0.56, 1, 0.84);
    ctx.fillStyle = pal.stripeRight;
    ctx.fill();

    // 左侧面印一只极简奶黄小奶蛙剪影徽章
    var emb = bilerp(L, F, Fb, Lb, 0.5, 0.31);
    ctx.fillStyle = pal.emblemYellow;
    ctx.beginPath();
    ctx.ellipse(emb.x, emb.y, 7.5 * s, 9.5 * s, 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.ellipse(emb.x, emb.y + 2.5 * s, 4.6 * s, 4.2 * s, 0.22, 0, Math.PI * 2);
    ctx.fill();

    // 顶面后角立体小蓝瓶盖
    var cap = bilerp(T, R, F, L, 0.24, 0.26);
    ctx.fillStyle = pal.capSide;
    ctx.beginPath();
    ctx.ellipse(cap.x, cap.y + 3 * s, 9.5 * s, 5.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.capTop;
    ctx.beginPath();
    ctx.ellipse(cap.x, cap.y, 9.5 * s, 5.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.ellipse(cap.x - 2.2 * s, cap.y - 1.2 * s, 3.6 * s, 1.8 * s, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCushionBlock(ctx, T, R, F, L, Lb, Fb, Rb, pal, s) {
    // 软垫本体：蓬松圆润微弧顶面与鼓鼓侧面
    drawIsoPrism(ctx, T, R, F, L, Lb, Fb, Rb, pal, s);
    ctx.save();
    // 顶面蓬松高光鼓包
    var c = bilerp(T, R, F, L, 0.5, 0.5);
    var rx = (R.x - L.x) * 0.44;
    var ry = (F.y - T.y) * 0.44;
    var puffGrad = ctx.createRadialGradient(c.x - rx * 0.22, c.y - ry * 0.22, 0, c.x, c.y, rx);
    puffGrad.addColorStop(0, 'rgba(255, 250, 255, 0.52)');
    puffGrad.addColorStop(1, 'rgba(255, 250, 255, 0)');
    ctx.fillStyle = puffGrad;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // 菱形绗缝虚线
    ctx.strokeStyle = pal.stitch;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = Math.max(1.1, 1.5 * s);
    ctx.setLineDash([4 * s, 4 * s]);
    var m1 = bilerp(T, R, F, L, 0.5, 0.08);
    var m2 = bilerp(T, R, F, L, 0.5, 0.92);
    var m3 = bilerp(T, R, F, L, 0.08, 0.5);
    var m4 = bilerp(T, R, F, L, 0.92, 0.5);
    ctx.beginPath();
    ctx.moveTo(m1.x, m1.y); ctx.lineTo(m2.x, m2.y);
    ctx.moveTo(m3.x, m3.y); ctx.lineTo(m4.x, m4.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // 侧边滚边压线
    ctx.globalAlpha = 0.36;
    var s1 = bilerp(L, F, Fb, Lb, 0.02, 0.5);
    var s2 = bilerp(L, F, Fb, Lb, 0.98, 0.5);
    var s3 = bilerp(F, R, Rb, Fb, 0.98, 0.5);
    ctx.beginPath();
    ctx.moveTo(s1.x, s1.y); ctx.lineTo(s2.x, s2.y); ctx.lineTo(s3.x, s3.y);
    ctx.stroke();
    ctx.restore();
  }

  function drawCylinderBlock(ctx, cx, topY, erx, ery, bh, def, block, s, time) {
    var pal = def.palette;
    var botY = topY + bh;

    // 圆柱侧面（多段横向渐变营造立体弧面软陶感）
    var sideGrad = ctx.createLinearGradient(cx - erx, topY, cx + erx, topY);
    sideGrad.addColorStop(0, pal.sideLeft);
    sideGrad.addColorStop(0.36, pal.sideMid);
    sideGrad.addColorStop(0.76, pal.sideRight);
    sideGrad.addColorStop(1, pal.sideDeep);

    ctx.beginPath();
    ctx.moveTo(cx - erx, topY);
    ctx.lineTo(cx - erx, botY);
    ctx.ellipse(cx, botY, erx, ery, 0, Math.PI, 0, true);
    ctx.lineTo(cx + erx, topY);
    ctx.closePath();
    ctx.fillStyle = sideGrad;
    ctx.fill();

    // 顶部椭圆盖
    var topGrad = ctx.createLinearGradient(cx - erx * 0.7, topY - ery, cx + erx * 0.7, topY + ery);
    topGrad.addColorStop(0, pal.topLight);
    topGrad.addColorStop(1, pal.topDark);
    ctx.beginPath();
    ctx.ellipse(cx, topY, erx, ery, 0, 0, Math.PI * 2);
    ctx.fillStyle = topGrad;
    ctx.fill();

    // 顶部受光圆弧高光
    ctx.save();
    ctx.strokeStyle = pal.rimHighlight || '#FFFFFF';
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = Math.max(1.4, 2.3 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(cx, topY + 0.6 * s, erx * 0.94, ery * 0.92, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();

    if (def.id === 'matcha') {
      // 抹茶奶油螺旋纹
      ctx.strokeStyle = pal.accent;
      ctx.globalAlpha = 0.52;
      ctx.lineWidth = Math.max(1.2, 2.0 * s);
      ctx.beginPath();
      ctx.ellipse(cx, topY, erx * 0.68, ery * 0.68, 0, 0.25, Math.PI * 1.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, topY, erx * 0.42, ery * 0.42, 0, 1.1, Math.PI * 2.5);
      ctx.stroke();
    } else if (def.id === 'manhole') {
      // 蒸汽井盖：铸铁浮雕同心环 + 放射肋条 + 镂空蒸汽孔
      ctx.strokeStyle = pal.ringDark;
      ctx.globalAlpha = 0.56;
      ctx.lineWidth = Math.max(1.2, 1.9 * s);
      ctx.beginPath();
      ctx.ellipse(cx, topY, erx * 0.80, ery * 0.80, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, topY, erx * 0.48, ery * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 8 方向防滑肋条与 4 个气孔
      for (var k = 0; k < 8; k++) {
        var ang = (k * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * erx * 0.50, topY + Math.sin(ang) * ery * 0.50);
        ctx.lineTo(cx + Math.cos(ang) * erx * 0.78, topY + Math.sin(ang) * ery * 0.78);
        ctx.stroke();
      }
      ctx.fillStyle = '#363C44';
      ctx.globalAlpha = 0.72;
      for (var v = 0; v < 4; v++) {
        var vang = (v * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.ellipse(
          cx + Math.cos(vang) * erx * 0.63,
          topY + Math.sin(vang) * ery * 0.63,
          4.2 * s,
          2.2 * s,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      // 井盖持续微弱白雾 / 停留与触发时旺盛升腾蒸汽
      var prog = block.easterProgress || 0;
      var steamBoost = block.easterTriggered ? 1.35 : (0.35 + prog * 1.15);
      var puffCount = block.easterTriggered ? 6 : 4;
      for (var p = 0; p < puffCount; p++) {
        var phase = (time * (0.75 + p * 0.14) + p * 0.31) % 1;
        var sx = cx + Math.sin(time * 2.4 + p * 2.1) * erx * 0.34;
        var sy = topY - phase * 42 * s * steamBoost;
        var sr = (4.5 + phase * 9.5) * s * Math.min(1.25, 0.75 + steamBoost * 0.4);
        var sa = (1 - phase) * (0.18 + steamBoost * 0.28);
        ctx.fillStyle = 'rgba(255, 255, 255, ' + clamp(sa, 0, 0.62).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawDonutBlock(ctx, cx, topY, erx, ery, bh, def, s) {
    var pal = def.palette;
    var botY = topY + bh;

    // 蛋糕胚圆柱侧面
    var sideGrad = ctx.createLinearGradient(cx - erx, topY, cx + erx, topY);
    sideGrad.addColorStop(0, pal.sideLeft);
    sideGrad.addColorStop(0.4, pal.sideMid);
    sideGrad.addColorStop(0.8, pal.sideRight);
    sideGrad.addColorStop(1, pal.sideDeep);

    ctx.beginPath();
    ctx.moveTo(cx - erx, topY);
    ctx.lineTo(cx - erx, botY);
    ctx.ellipse(cx, botY, erx, ery, 0, Math.PI, 0, true);
    ctx.lineTo(cx + erx, topY);
    ctx.closePath();
    ctx.fillStyle = sideGrad;
    ctx.fill();

    // 珊瑚糖霜前缘波浪滴落
    ctx.fillStyle = pal.icingDrip;
    ctx.beginPath();
    ctx.moveTo(cx - erx, topY);
    var drips = 6;
    for (var i = 0; i <= drips; i++) {
      var t = i / drips;
      var ang = Math.PI - t * Math.PI; // PI -> 0（前半圈）
      var x = cx + Math.cos(ang) * erx;
      var wave = (i % 2 === 1 ? 14 : 6) * s;
      var y = topY + Math.sin(ang) * ery + wave;
      if (i === 0) {
        ctx.lineTo(x, y);
      } else {
        var prevAng = Math.PI - ((i - 0.5) / drips) * Math.PI;
        var mx = cx + Math.cos(prevAng) * erx;
        var my = topY + Math.sin(prevAng) * ery + ((i % 2 === 1 ? 4 : 15) * s);
        ctx.quadraticCurveTo(mx, my, x, y);
      }
    }
    ctx.lineTo(cx + erx, topY);
    ctx.closePath();
    ctx.fill();

    // 珊瑚糖霜顶面
    var topGrad = ctx.createLinearGradient(cx - erx * 0.7, topY - ery, cx + erx * 0.7, topY + ery);
    topGrad.addColorStop(0, pal.topLight);
    topGrad.addColorStop(1, pal.topDark);
    ctx.beginPath();
    ctx.ellipse(cx, topY, erx, ery, 0, 0, Math.PI * 2);
    ctx.fillStyle = topGrad;
    ctx.fill();

    // 甜甜圈中间内凹环阴影（中心红点正好落在凹环中央）
    ctx.fillStyle = pal.holeDark;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.ellipse(cx, topY + 1 * s, erx * 0.28, ery * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // 糖霜光泽弧
    ctx.save();
    ctx.strokeStyle = pal.rimHighlight;
    ctx.globalAlpha = 0.76;
    ctx.lineWidth = Math.max(1.6, 2.6 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(cx, topY - 1 * s, erx * 0.84, ery * 0.82, 0, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    // 彩色糖针（固定布局保证帧间稳定不闪烁）
    var spr = pal.sprinkles || ['#FFF7B2', '#B7E69E', '#9DD9FF'];
    var spots = [
      [-0.52, -0.22, 0.35], [-0.15, -0.58, -0.25], [0.36, -0.42, 0.62],
      [0.58, 0.06, -0.4], [0.32, 0.48, 0.25], [-0.28, 0.50, -0.5],
      [-0.60, 0.18, 0.48], [0.06, 0.62, 0.1]
    ];
    ctx.lineWidth = Math.max(2, 3.2 * s);
    ctx.globalAlpha = 0.92;
    for (var j = 0; j < spots.length; j++) {
      var sx = cx + spots[j][0] * erx;
      var sy = topY + spots[j][1] * ery;
      var a = spots[j][2];
      var len = 3.8 * s;
      ctx.strokeStyle = spr[j % spr.length];
      ctx.beginPath();
      ctx.moveTo(sx - Math.cos(a) * len, sy - Math.sin(a) * len);
      ctx.lineTo(sx + Math.cos(a) * len, sy + Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- 彩蛋方块专属细节 ----
  function drawMusicBoxDetails(ctx, T, R, F, L, Lb, Fb, Rb, pal, block, s, time) {
    ctx.save();
    // 顶面金框乐谱镶板
    traceFaceQuad(ctx, T, R, F, L, 0.14, 0.14, 0.86, 0.86);
    ctx.strokeStyle = pal.goldMid;
    ctx.lineWidth = Math.max(1.5, 2.2 * s);
    ctx.stroke();

    // 顶面复古奶油色五线谱铭牌
    traceFaceQuad(ctx, T, R, F, L, 0.24, 0.24, 0.76, 0.76);
    ctx.fillStyle = pal.inlayBg;
    ctx.globalAlpha = 0.24;
    ctx.fill();
    ctx.globalAlpha = 0.92;

    // 左侧面古典金框浮雕 + 音符符号
    traceFaceQuad(ctx, L, F, Fb, Lb, 0.16, 0.20, 0.84, 0.80);
    ctx.strokeStyle = pal.goldMid;
    ctx.lineWidth = Math.max(1.2, 1.7 * s);
    ctx.stroke();

    var clefPt = bilerp(L, F, Fb, Lb, 0.5, 0.56);
    ctx.fillStyle = pal.goldLight;
    ctx.font = '900 ' + Math.round(16 * s) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('♪', clefPt.x, clefPt.y);

    // 右侧面金色旋转发条钥匙（停留蓄能时加速转动）
    var keyBase = bilerp(F, R, Rb, Fb, 0.52, 0.52);
    var prog = block.easterProgress || 0;
    var spinSpeed = block.easterTriggered ? 5.5 : (prog > 0 ? 4.2 : 1.0);
    var spin = time * spinSpeed;
    var stemEnd = { x: keyBase.x + 12 * s, y: keyBase.y - 4 * s };

    ctx.strokeStyle = pal.goldDark;
    ctx.lineWidth = Math.max(2.2, 3.6 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(keyBase.x, keyBase.y);
    ctx.lineTo(stemEnd.x, stemEnd.y);
    ctx.stroke();

    // T 字金色旋柄（用 sin 模拟立体翻转宽度）
    var wingH = (6.5 + 3.5 * Math.abs(Math.cos(spin))) * s;
    ctx.fillStyle = pal.goldLight;
    ctx.strokeStyle = pal.goldDark;
    ctx.lineWidth = Math.max(1.1, 1.6 * s);
    ctx.beginPath();
    ctx.ellipse(stemEnd.x + 2 * s, stemEnd.y - wingH * 0.55, 4.2 * s, wingH * 0.55, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(stemEnd.x + 2 * s, stemEnd.y + wingH * 0.55, 4.2 * s, wingH * 0.55, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 停留/触发时飘起金色八分音符 ♪ ♫
    if (prog > 0.05 || block.easterTriggered) {
      var topCenter = bilerp(T, R, F, L, 0.5, 0.5);
      var noteChars = ['♪', '♫', '♩'];
      var count = block.easterTriggered ? 4 : 3;
      ctx.font = '900 ' + Math.round(15 * s) + 'px sans-serif';
      for (var i = 0; i < count; i++) {
        var ph = (time * 0.95 + i * 0.34) % 1;
        var nx = topCenter.x + Math.sin(time * 3.1 + i * 2.2) * 26 * s;
        var ny = topCenter.y - 16 * s - ph * 46 * s;
        ctx.fillStyle = i % 2 === 0 ? '#F2A91E' : '#EB6B56';
        ctx.globalAlpha = Math.sin(ph * Math.PI);
        ctx.fillText(noteChars[i % noteChars.length], nx, ny);
      }
    }
    ctx.restore();
  }

  function drawConvenienceStoreDetails(ctx, T, R, F, L, Lb, Fb, Rb, pal, block, s, time) {
    ctx.save();
    var prog = block.easterProgress || 0;
    var lit = block.easterTriggered ? 1 : prog;

    // 左侧面：温暖发亮大橱窗
    traceFaceQuad(ctx, L, F, Fb, Lb, 0.14, 0.44, 0.86, 0.86);
    ctx.fillStyle = lit > 0.2 ? pal.windowBright : pal.windowWarm;
    ctx.fill();
    ctx.strokeStyle = pal.windowFrame;
    ctx.lineWidth = Math.max(1.2, 1.7 * s);
    ctx.stroke();

    // 橱窗内部货架线与零食剪影
    var shA = bilerp(L, F, Fb, Lb, 0.18, 0.66);
    var shB = bilerp(L, F, Fb, Lb, 0.82, 0.66);
    ctx.strokeStyle = 'rgba(155, 108, 66, 0.45)';
    ctx.lineWidth = Math.max(1, 1.3 * s);
    ctx.beginPath();
    ctx.moveTo(shA.x, shA.y);
    ctx.lineTo(shB.x, shB.y);
    ctx.stroke();

    // 招牌红白条纹外伸小雨棚（左侧面上部）
    var stripes = 6;
    var outX = -7.5 * s;
    var outY = 9.5 * s;
    for (var i = 0; i < stripes; i++) {
      var u0 = i / stripes;
      var u1 = (i + 1) / stripes;
      var pA = bilerp(L, F, Fb, Lb, u0, 0.15);
      var pB = bilerp(L, F, Fb, Lb, u1, 0.15);
      var pC = { x: pB.x + outX, y: pB.y + outY };
      var pD = { x: pA.x + outX, y: pA.y + outY };
      tracePoly(ctx, [pA, pB, pC, pD]);
      ctx.fillStyle = i % 2 === 0 ? pal.awningRed : pal.awningCream;
      ctx.fill();
    }

    // 右侧面：薄荷玻璃自动门 + 门把手
    traceFaceQuad(ctx, F, R, Rb, Fb, 0.26, 0.34, 0.74, 0.94);
    ctx.fillStyle = pal.doorGlass;
    ctx.fill();
    ctx.strokeStyle = pal.windowFrame;
    ctx.lineWidth = Math.max(1.1, 1.5 * s);
    ctx.stroke();

    var doorMidTop = bilerp(F, R, Rb, Fb, 0.50, 0.34);
    var doorMidBot = bilerp(F, R, Rb, Fb, 0.50, 0.94);
    ctx.beginPath();
    ctx.moveTo(doorMidTop.x, doorMidTop.y);
    ctx.lineTo(doorMidBot.x, doorMidBot.y);
    ctx.stroke();

    // 顶面绿白迷你招牌条（位于后缘不挡靶心）
    traceFaceQuad(ctx, T, R, F, L, 0.14, 0.08, 0.86, 0.22);
    ctx.fillStyle = pal.signGreen;
    ctx.fill();
    var signCenter = bilerp(T, R, F, L, 0.5, 0.15);
    ctx.fillStyle = '#FFFDF4';
    ctx.font = '900 ' + Math.max(8, Math.round(9.5 * s)) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('24H', signCenter.x, signCenter.y);

    // 停留/触发时橱窗暖光呼吸微晕
    if (lit > 0.08) {
      var wc = bilerp(L, F, Fb, Lb, 0.5, 0.65);
      var glowAlpha = (0.18 + 0.14 * Math.sin(time * 7)) * lit;
      var wg = ctx.createRadialGradient(wc.x, wc.y, 0, wc.x, wc.y, 34 * s);
      wg.addColorStop(0, 'rgba(255, 232, 130, ' + glowAlpha.toFixed(3) + ')');
      wg.addColorStop(1, 'rgba(255, 232, 130, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(wc.x, wc.y, 34 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawRubikDetails(ctx, T, R, F, L, Lb, Fb, Rb, pal, block, s, time) {
    ctx.save();
    var prog = block.easterProgress || 0;
    var shimmer = block.easterTriggered || prog > 0.05;
    var pad = 0.045;

    var drawGridFace = function (p00, p10, p11, p01, colors, faceShift) {
      for (var row = 0; row < 3; row++) {
        for (var col = 0; col < 3; col++) {
          var idx = row * 3 + col;
          var u0 = col / 3 + pad;
          var u1 = (col + 1) / 3 - pad;
          var v0 = row / 3 + pad;
          var v1 = (row + 1) / 3 - pad;
          traceFaceQuad(ctx, p00, p10, p11, p01, u0, v0, u1, v1);
          ctx.fillStyle = colors[idx % colors.length];
          ctx.fill();

          // 停留/触发时魔方贴片流光脉冲
          if (shimmer) {
            var wave = Math.sin(time * 8 + idx * 0.65 + faceShift);
            if (wave > 0.45) {
              ctx.fillStyle = 'rgba(255, 255, 255, ' + ((wave - 0.45) * 0.5).toFixed(3) + ')';
              ctx.fill();
            }
          }
        }
      }
    };

    drawGridFace(T, R, F, L, pal.tilesTop, 0);
    drawGridFace(L, F, Fb, Lb, pal.tilesLeft, 1.5);
    drawGridFace(F, R, Rb, Fb, pal.tilesRight, 3.0);
    ctx.restore();
  }

  // 顶面中心红点靶心 + 微光环 + 彩蛋 1.5s 蓄能环
  function drawBlockTopOverlays(ctx, cx, cy, rx, ry, def, block, s, time) {
    ctx.save();
    var showDot = block.showCenterDot !== false;
    var isTarget = !!block.isTarget;
    var centerPulse = block.centerPulse || 0;

    if (showDot) {
      // 目标块柔和呼吸微光环
      var breath = 0.5 + 0.5 * Math.sin(time * 4.2);
      if (isTarget || centerPulse > 0) {
        var ringR = (10.5 + breath * 3.8 + centerPulse * 14) * s;
        ctx.strokeStyle = centerPulse > 0 ? 'rgba(255, 206, 66, 0.85)' : 'rgba(236, 98, 78, 0.34)';
        ctx.lineWidth = Math.max(1.3, (centerPulse > 0 ? 2.6 : 1.6) * s);
        ctx.beginPath();
        ctx.ellipse(cx, cy, ringR, ringR * 0.54, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 中心靶心微阴影 + 红点 + 高光点
      var dotRx = 5.8 * s;
      var dotRy = 3.3 * s;
      ctx.fillStyle = 'rgba(130, 38, 28, 0.25)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 1.0 * s, dotRx * 1.08, dotRy * 1.08, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = (def.palette && def.palette.dot) || '#E85D4A';
      ctx.beginPath();
      ctx.ellipse(cx, cy, dotRx, dotRy, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 232, 224, 0.86)';
      ctx.beginPath();
      ctx.ellipse(cx - 1.7 * s, cy - 0.8 * s, 1.9 * s, 1.0 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 彩蛋方块 1.5s 停留读条金环
    var prog = clamp(block.easterProgress || 0, 0, 1);
    if (def.isEaster && prog > 0.01 && !block.easterTriggered) {
      var arcRx = rx * 0.56;
      var arcRy = ry * 0.56;
      ctx.strokeStyle = 'rgba(255, 245, 204, 0.45)';
      ctx.lineWidth = Math.max(2.2, 3.6 * s);
      ctx.beginPath();
      ctx.ellipse(cx, cy, arcRx, arcRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#FFB72B';
      ctx.lineWidth = Math.max(2.6, 4.2 * s);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(cx, cy, arcRx, arcRy, 0, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * prog);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBlock(ctx, block, camera, view, time) {
    var def = CFG.getBlockDef ? CFG.getBlockDef(block.typeId) : { id: 'porcelain', shape: 'box', palette: {} };
    var pal = def.palette;
    var size = (block.size || 108) * (block.scale || 1);
    var height = (block.height || 56) * (block.scale || 1);
    var topY = getBlockTopY(block);
    var dropY = Math.max(0, block.dropY || 0);

    var center = project(block.x || 0, topY, block.z || 0, camera, view);
    var baseProj = project(block.x || 0, -height, block.z || 0, camera, view);
    var s = center.scale;
    var rx = size * COS30 * s;
    var ry = size * SIN30 * s;
    var bh = height * s;
    var dropAlpha = clamp(1 - dropY / 180, 0.25, 1);

    if (def.shape === 'cylinder' || def.shape === 'donut') {
      var erx = rx * 0.78;
      var ery = ry * 0.78;
      drawCylinderShadow(ctx, baseProj.x, baseProj.y, erx, ery, s, dropAlpha);
      if (def.shape === 'donut') {
        drawDonutBlock(ctx, center.x, center.y, erx, ery, bh, def, s);
      } else {
        drawCylinderBlock(ctx, center.x, center.y, erx, ery, bh, def, block, s, time || 0);
      }
      drawBlockTopOverlays(ctx, center.x, center.y, erx, ery, def, block, s, time || 0);
      return;
    }

    // 菱形四顶角与底角
    var T = { x: center.x, y: center.y - ry };
    var R = { x: center.x + rx, y: center.y };
    var F = { x: center.x, y: center.y + ry };
    var L = { x: center.x - rx, y: center.y };
    var Lb = { x: L.x, y: L.y + bh };
    var Fb = { x: F.x, y: F.y + bh };
    var Rb = { x: R.x, y: R.y + bh };

    drawBoxShadow(ctx, baseProj.x, baseProj.y, rx, ry, s, dropAlpha);

    if (def.shape === 'cushion') {
      drawCushionBlock(ctx, T, R, F, L, Lb, Fb, Rb, pal, s);
    } else {
      drawIsoPrism(ctx, T, R, F, L, Lb, Fb, Rb, pal, s);
      if (def.id === 'porcelain') {
        drawPorcelainDetails(ctx, T, R, F, L, pal, s);
      } else if (def.id === 'crate') {
        drawCrateDetails(ctx, T, R, F, L, Lb, Fb, Rb, pal, s);
      } else if (def.id === 'milk') {
        drawMilkDetails(ctx, T, R, F, L, Lb, Fb, Rb, pal, s);
      } else if (def.id === 'music_box') {
        drawMusicBoxDetails(ctx, T, R, F, L, Lb, Fb, Rb, pal, block, s, time || 0);
      } else if (def.id === 'convenience_store') {
        drawConvenienceStoreDetails(ctx, T, R, F, L, Lb, Fb, Rb, pal, block, s, time || 0);
      } else if (def.id === 'rubik') {
        drawRubikDetails(ctx, T, R, F, L, Lb, Fb, Rb, pal, block, s, time || 0);
      }
    }

    drawBlockTopOverlays(ctx, center.x, center.y, rx * 0.8, ry * 0.8, def, block, s, time || 0);
  }

  // ==================== 3. 软陶奶蛙双形态绘制 ====================
  // 贴合参考图：梨形奶黄软陶躯干、奶白圆肚皮、绿圈大黑眼、棕灰小手脚
  function drawFrogGroundShadow(ctx, frog, camera, view) {
    var groundY = typeof frog.groundY === 'number' ? frog.groundY : 0;
    var alt = Math.max(0, (frog.y || 0) - groundY);
    if (frog.state === 'fall' && (frog.y || 0) < groundY - 26) return;

    var p = project(frog.x || 0, groundY, frog.z || 0, camera, view);
    var s = p.scale;
    var chargeBoost = frog.state === 'charge' ? 1 + (frog.chargeRatio || 0) * 0.24 : 1;
    var altScale = clamp(1 - alt / 260, 0.34, 1) * chargeBoost;
    var alpha = clamp(0.24 - alt / 520, 0.06, 0.28);

    ctx.save();
    ctx.fillStyle = 'rgba(92, 64, 38, ' + (alpha * 0.65).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(p.x + 2 * s, p.y + 2 * s, 25 * s * altScale, 13 * s * altScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(72, 48, 28, ' + alpha.toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 1 * s, 18 * s * altScale, 9.5 * s * altScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 蓄力脚下聚气光环与向心旋转粒子
  function drawChargeAura(ctx, frog, camera, view, time) {
    var r = clamp(frog.chargeRatio || 0, 0, 1);
    if (frog.state !== 'charge' || r <= 0.02) return;

    var groundY = typeof frog.groundY === 'number' ? frog.groundY : 0;
    var p = project(frog.x || 0, groundY + 1, frog.z || 0, camera, view);
    var s = p.scale;

    ctx.save();
    // 两层向内收缩的金色聚气环
    for (var ring = 0; ring < 2; ring++) {
      var ph = (time * 1.9 + ring * 0.5) % 1;
      var rad = lerp(42, 14, ph) * s * (0.85 + r * 0.3);
      var a = Math.sin(ph * Math.PI) * (0.35 + r * 0.5);
      ctx.strokeStyle = ring === 0 ? 'rgba(255, 210, 74, ' + a.toFixed(3) + ')' : 'rgba(255, 142, 92, ' + a.toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.5, (1.8 + r * 1.8) * s);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rad, rad * 0.52, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 围绕脚边汇聚的软陶暖金聚气粒子
    var count = 7;
    for (var i = 0; i < count; i++) {
      var t = (time * (1.8 + r * 1.4) + i / count) % 1;
      var ang = time * 2.8 + (i * Math.PI * 2) / count;
      var dist = lerp(44, 10, t) * s;
      var px = p.x + Math.cos(ang) * dist;
      var py = p.y + Math.sin(ang) * dist * 0.52 - t * (16 + r * 14) * s;
      var pr = (2.1 + r * 2.1) * s * (1 - t * 0.45);
      ctx.fillStyle = i % 2 === 0 ? '#FFE26A' : '#FFF7D4';
      ctx.globalAlpha = Math.sin(t * Math.PI) * (0.55 + r * 0.4);
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 捧腹大笑态脚下金环冲击波（绘制在奶蛙底层）
  function drawLaughShockwave(ctx, frog, camera, view, time) {
    var groundY = typeof frog.groundY === 'number' ? frog.groundY : 0;
    var p = project(frog.x || 0, groundY + 1, frog.z || 0, camera, view);
    var s = p.scale;

    ctx.save();
    for (var i = 0; i < 3; i++) {
      var ph = (time * 1.55 + i * 0.33) % 1;
      var rad = lerp(16, 64, ph) * s;
      var alpha = (1 - ph) * 0.72;
      ctx.strokeStyle = i === 0 ? 'rgba(255, 212, 62, ' + alpha.toFixed(3) + ')' : 'rgba(255, 168, 48, ' + (alpha * 0.85).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.8, (4.2 - ph * 2.6) * s);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rad, rad * 0.54, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 捧腹大笑态头顶与两侧爆出的「哈哈！」浮字
  function drawLaughCallouts(ctx, screenX, screenY, s, time, combo) {
    ctx.save();
    var bursts = [
      { text: '哈哈！', ox: -40, oy: -72, rot: -0.18, phase: 0.0 },
      { text: '哈哈哈！', ox: 42, oy: -82, rot: 0.16, phase: 0.36 },
      { text: combo >= 3 ? '笑死！' : '哈哈！', ox: 2, oy: -98, rot: -0.05, phase: 0.68 }
    ];
    for (var i = 0; i < bursts.length; i++) {
      var b = bursts[i];
      var ph = (time * 1.35 + b.phase) % 1;
      var pop = ph < 0.22 ? (ph / 0.22) : 1;
      var fade = ph > 0.72 ? (1 - (ph - 0.72) / 0.28) : 1;
      var bx = screenX + b.ox * s + Math.sin(time * 9 + i) * 3 * s;
      var by = screenY + b.oy * s - ph * 22 * s;

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(b.rot + Math.sin(time * 12 + i) * 0.06);
      var sc = (0.72 + pop * 0.36);
      ctx.scale(sc, sc);
      ctx.globalAlpha = clamp(fade, 0, 1);
      ctx.font = '900 ' + Math.round(15 * s) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(3, 4.2 * s);
      ctx.strokeStyle = '#6B380B';
      ctx.strokeText(b.text, 0, 0);
      ctx.fillStyle = i === 1 ? '#FFF4A3' : '#FFD23F';
      ctx.fillText(b.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  // 绘制单个棕灰小蹼脚（本地坐标系）
  function drawFrogFoot(ctx, x, y, dir, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle || 0);

    // 奶黄短腿
    var legGrad = ctx.createLinearGradient(-4, -14, 5, 2);
    legGrad.addColorStop(0, '#F9CF40');
    legGrad.addColorStop(0.75, '#DE961E');
    legGrad.addColorStop(1, '#7D6A4E');
    ctx.fillStyle = legGrad;
    ctx.beginPath();
    ctx.moveTo(-5.5, -14);
    ctx.quadraticCurveTo(-6.5, -4, -3.5, 2);
    ctx.lineTo(3.5, 2);
    ctx.quadraticCurveTo(6.5, -4, 5.5, -14);
    ctx.closePath();
    ctx.fill();

    // 扁平棕灰三趾蹼足
    var pawGrad = ctx.createLinearGradient(0, -1, 0, 7);
    pawGrad.addColorStop(0, '#8A765A');
    pawGrad.addColorStop(0.55, '#5C4D38');
    pawGrad.addColorStop(1, '#3D3224');
    ctx.fillStyle = pawGrad;
    ctx.beginPath();
    ctx.moveTo(-5 * dir, 0);
    ctx.quadraticCurveTo(-11 * dir, 3, -9 * dir, 6);
    ctx.quadraticCurveTo(-3 * dir, 7.2, 2 * dir, 5.8);
    ctx.quadraticCurveTo(9 * dir, 7.6, 12.5 * dir, 4.8);
    ctx.quadraticCurveTo(11 * dir, 1.4, 4.5 * dir, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 绘制常规/蓄力/空中态手臂（腕部渐变为棕灰小手）
  function drawFrogArm(ctx, x, y, angle, flipX) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (flipX) ctx.scale(-1, 1);

    var armGrad = ctx.createLinearGradient(0, -4, 0, 22);
    armGrad.addColorStop(0, '#FDE058');
    armGrad.addColorStop(0.55, '#E49D22');
    armGrad.addColorStop(0.76, '#7C694D');
    armGrad.addColorStop(1, '#433728');
    ctx.fillStyle = armGrad;
    ctx.beginPath();
    ctx.moveTo(-4.8, -3);
    ctx.bezierCurveTo(-7.2, 5, -6.8, 15, -3.6, 20.5);
    ctx.quadraticCurveTo(-1.2, 23.2, 1.4, 21.8);
    ctx.quadraticCurveTo(4.2, 22.8, 5.2, 18.8);
    ctx.bezierCurveTo(6.8, 12, 6.2, 3, 4.2, -3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 绘制大笑时紧捂肚皮的棕灰小手（带清晰弯曲四指）
  function drawClutchingBellyArm(ctx, shoulderX, shoulderY, handX, handY, side) {
    ctx.save();
    // 弯曲的奶黄大臂与小臂（用粗圆角曲线柔和衔接）
    var elbowX = shoulderX + side * 7;
    var elbowY = (shoulderY + handY) * 0.52 + 2;

    var sleeveGrad = ctx.createLinearGradient(shoulderX, shoulderY, handX, handY);
    sleeveGrad.addColorStop(0, '#FCD94C');
    sleeveGrad.addColorStop(0.68, '#E39A20');
    sleeveGrad.addColorStop(0.88, '#7A684D');
    sleeveGrad.addColorStop(1, '#554634');

    ctx.strokeStyle = sleeveGrad;
    ctx.lineWidth = 10.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.quadraticCurveTo(elbowX, elbowY, handX, handY);
    ctx.stroke();

    // 捂在奶油肚皮上的棕灰手掌 + 4 根微张手指（贴合大笑参考图）
    ctx.translate(handX, handY);
    ctx.rotate(side * -0.18);
    var palmGrad = ctx.createRadialGradient(-side * 1, -1, 1, 0, 0, 10);
    palmGrad.addColorStop(0, '#78674F');
    palmGrad.addColorStop(0.65, '#544635');
    palmGrad.addColorStop(1, '#3A2F23');
    ctx.fillStyle = palmGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 向肚皮中心合拢的四根手指
    var fingerDir = -side;
    var offsets = [-4.2, -1.4, 1.5, 4.3];
    ctx.strokeStyle = '#4B3E2E';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (var i = 0; i < offsets.length; i++) {
      var fy = offsets[i];
      var flen = (i === 1 || i === 2) ? 7.2 : 5.6;
      ctx.beginPath();
      ctx.moveTo(fingerDir * 2.5, fy * 0.72);
      ctx.quadraticCurveTo(fingerDir * (flen * 0.65), fy * 0.95, fingerDir * flen, fy * 0.85 + 0.8);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 通用软陶梨形躯干 + 奶油肚皮
  function drawClayPearTorso(ctx, bellyOffsetX, bellyOffsetY, hunchShiftX) {
    var hx = hunchShiftX || 0;

    // 标志性梨形奶黄主身体（无描边哑光 3D 软陶渐变）
    var bodyGrad = ctx.createRadialGradient(-10 + hx * 0.5, -52, 4, 2, -26, 48);
    bodyGrad.addColorStop(0, '#FFF8BA');
    bodyGrad.addColorStop(0.36, '#FDE058');
    bodyGrad.addColorStop(0.76, '#E8A322');
    bodyGrad.addColorStop(1, '#BF7413');

    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(hx, -69);
    ctx.bezierCurveTo(13 + hx, -69, 17 + hx * 0.7, -56, 20 + hx * 0.35, -42);
    ctx.bezierCurveTo(25, -28, 30, -17, 28, -5);
    ctx.bezierCurveTo(26, 6, 15, 11, 0, 11);
    ctx.bezierCurveTo(-15, 11, -26, 6, -28, -5);
    ctx.bezierCurveTo(-30, -17, -25, -28, -20 + hx * 0.35, -42);
    ctx.bezierCurveTo(-17 + hx * 0.7, -56, -13 + hx, -69, hx, -69);
    ctx.closePath();
    ctx.fill();

    // 头顶柔光粘土高光
    ctx.fillStyle = 'rgba(255, 253, 224, 0.56)';
    ctx.beginPath();
    ctx.ellipse(-5 + hx, -58, 7.5, 4.6, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // 圆滚滚奶白椭圆肚皮
    var bx = (bellyOffsetX || 0);
    var by = -16 + (bellyOffsetY || 0);
    var bellyGrad = ctx.createRadialGradient(bx - 5, by - 6, 2, bx, by, 24);
    bellyGrad.addColorStop(0, '#FFFDF7');
    bellyGrad.addColorStop(0.62, '#F7EED4');
    bellyGrad.addColorStop(1, '#E2C99C');
    ctx.fillStyle = bellyGrad;
    ctx.beginPath();
    ctx.ellipse(bx, by, 20.5, 16.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // 肚皮顶部奶油微反光
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.ellipse(bx - 5.5, by - 6.5, 7.5, 4.2, -0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  // 形态 A：常规 / 蓄力 / 空中翻滚 / 掉落态奶蛙
  function drawRegularFrogLocal(ctx, frog, time, dirSign) {
    var state = frog.state || 'idle';
    var chargeRatio = clamp(frog.chargeRatio || 0, 0, 1);

    // 挤压与拉伸形变（遵循体积守恒软陶弹性）
    var sx = frog.squashX || 1;
    var sy = frog.squashY || 1;
    if (state === 'charge') {
      sx *= 1 + 0.30 * chargeRatio;
      sy *= 1 - 0.34 * chargeRatio;
    } else if (state === 'jump') {
      var jp = clamp(frog.jumpProgress || 0.5, 0, 1);
      var stretch = Math.abs(Math.cos(jp * Math.PI)) * 0.16;
      sx *= 1 - stretch * 0.65;
      sy *= 1 + stretch;
    } else if (state === 'idle') {
      // 轻柔呼吸律动
      var breath = Math.sin(time * 3.1) * 0.025;
      sx *= 1 - breath * 0.6;
      sy *= 1 + breath;
    }

    // 满蓄力微微发颤
    var shakeX = (state === 'charge' && chargeRatio > 0.78)
      ? Math.sin(time * 52) * (chargeRatio - 0.78) * 6.5
      : 0;
    var leanAngle = state === 'charge'
      ? dirSign * chargeRatio * 0.12
      : (state === 'fall' ? (frog.fallTilt || dirSign * 0.38) : 0);

    ctx.save();
    ctx.translate(shakeX, 0);

    // 若空中前翻，绕重心（y = -34）平滑旋转
    var flipAngle = frog.flipAngle || 0;
    if (Math.abs(flipAngle) > 0.001 || Math.abs(leanAngle) > 0.001) {
      ctx.translate(0, -34);
      ctx.rotate(flipAngle + leanAngle);
      ctx.translate(0, 34);
    }

    ctx.scale(sx, sy);

    // 双腿与棕灰蹼足
    var legLift = state === 'jump' ? 0.24 : 0;
    drawFrogFoot(ctx, -11, -3, -1, legLift);
    drawFrogFoot(ctx, 11, -3, 1, -legLift);

    // 后侧手臂
    var armRaise = state === 'jump' ? -0.78 : (state === 'fall' ? -2.2 : (state === 'charge' ? 0.22 * chargeRatio : 0.06 * Math.sin(time * 3.1)));
    drawFrogArm(ctx, -23 * dirSign, -33, dirSign * (0.22 - armRaise), dirSign < 0);

    // 梨形奶黄身体 + 奶白圆肚皮
    drawClayPearTorso(ctx, 1.5 * dirSign, 0, 1.2 * dirSign);

    // 前侧手臂
    drawFrogArm(ctx, 23 * dirSign, -33, -dirSign * (0.20 - armRaise), dirSign > 0);

    // 绿圈大黑眼（左右宽距微突）
    var eyeX1 = -8.5 + dirSign * 2.2;
    var eyeX2 = 9.5 + dirSign * 2.2;
    var eyeY = -54.5;
    var squint = state === 'charge' ? clamp((chargeRatio - 0.55) * 0.9, 0, 0.36) : 0;

    var drawEye = function (ex, ey, rScale) {
      ctx.save();
      ctx.translate(ex, ey);
      ctx.scale(1, 1 - squint);

      // 薄荷/鼠尾草绿外环
      var ringGrad = ctx.createRadialGradient(-1.5, -2, 0.8, 0, 0, 6.8 * rScale);
      ringGrad.addColorStop(0, '#DDF3C5');
      ringGrad.addColorStop(0.58, '#97BF76');
      ringGrad.addColorStop(1, '#648849');
      ctx.fillStyle = ringGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.8 * rScale, 6.4 * rScale, 0, 0, Math.PI * 2);
      ctx.fill();

      // 亮黑大瞳孔（掉落时微缩呈现滑稽惊慌）
      var pupilMul = state === 'fall' ? 0.72 : 1.0;
      ctx.fillStyle = '#141815';
      ctx.beginPath();
      ctx.ellipse(dirSign * 0.6, 0.2, 3.6 * rScale * pupilMul, 4.1 * rScale * pupilMul, 0, 0, Math.PI * 2);
      ctx.fill();

      // 高光白点
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-1.2 * rScale + dirSign * 0.4, -1.7 * rScale, 1.35 * rScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    drawEye(eyeX1, eyeY, dirSign > 0 ? 0.96 : 1.04);
    drawEye(eyeX2, eyeY, dirSign > 0 ? 1.04 : 0.96);

    // 嘴巴表情
    var mx = dirSign * 2.2;
    var my = -45.5;
    if (state === 'fall') {
      // 惊呼小圆嘴
      ctx.fillStyle = '#4B161B';
      ctx.beginPath();
      ctx.ellipse(mx, my + 1, 3.8, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (state === 'jump') {
      // 起跳俏皮小“o”嘴
      ctx.fillStyle = '#583A18';
      ctx.beginPath();
      ctx.ellipse(mx, my + 0.5, 2.8, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 标志性淡定呆萌微笑线
      ctx.strokeStyle = '#5B401A';
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(mx - 5.2, my);
      ctx.quadraticCurveTo(mx, my + (state === 'charge' ? 0.4 : 2.3), mx + 5.2, my);
      ctx.stroke();
    }

    ctx.restore();
  }

  // 形态 B：捧腹大笑态（严格还原参考图：前倾弯腰、上弯眯眼、夸张张大嘴露上下白牙、两手紧捂肚皮剧烈抖动）
  function drawLaughingFrogLocal(ctx, frog, time, dirSign) {
    var intensity = clamp(frog.laughIntensity || 1, 0.7, 1.4);
    var laughBeat = Math.sin(time * 28);       // 主腹笑节奏（高频）
    var laughHarm = Math.sin(time * 44 + 0.8); // 细微颤抖谐波

    var bobY = Math.abs(laughBeat) * 4.2 * intensity;
    var hunchAngle = dirSign * (0.26 + laughBeat * 0.055 * intensity);
    var bellyShakeX = laughHarm * 1.9 * intensity;
    var bellyShakeY = laughBeat * 2.4 * intensity;

    ctx.save();
    // 稳稳叉开站立的双腿与棕灰蹼足
    drawFrogFoot(ctx, -13, -3, -1, 0.05);
    drawFrogFoot(ctx, 13, -3, 1, -0.05);

    // 上半身前倾弯腰剧烈大笑
    ctx.translate(dirSign * 2, -6 + bobY);
    ctx.rotate(hunchAngle);
    ctx.scale(1.05 + laughBeat * 0.035, 0.96 - laughBeat * 0.04);

    // 梨形身体 + 微微鼓动的奶油圆肚皮
    drawClayPearTorso(ctx, 2.5 * dirSign + bellyShakeX * 0.45, 2 + bellyShakeY * 0.45, 5.5 * dirSign);

    // 上弯笑眯眯细弧双眼（^ ^ 紧眯）
    var faceX = 6.2 * dirSign;
    var eyeY = -56.5 + laughBeat * 0.8;
    ctx.save();
    ctx.strokeStyle = '#21150D';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';

    // 左笑眼弧
    ctx.beginPath();
    ctx.moveTo(faceX - 13.5, eyeY + 1.5);
    ctx.quadraticCurveTo(faceX - 8.5, eyeY - 4.8, faceX - 3.5, eyeY + 1.0);
    ctx.stroke();

    // 右笑眼弧
    ctx.beginPath();
    ctx.moveTo(faceX + 2.5, eyeY + 1.0);
    ctx.quadraticCurveTo(faceX + 7.5, eyeY - 4.8, faceX + 12.5, eyeY + 1.5);
    ctx.stroke();

    // 笑眼下方被挤起的温暖腮红微隆
    ctx.fillStyle = 'rgba(238, 134, 86, 0.34)';
    ctx.beginPath();
    ctx.ellipse(faceX - 9.5, eyeY + 4.8, 3.6, 1.9, 0, 0, Math.PI * 2);
    ctx.ellipse(faceX + 8.5, eyeY + 4.8, 3.6, 1.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 夸张张大嘴（露上下两排白牙 + 深暗口腔 + 抖动红舌）
    ctx.save();
    var mX = faceX + 0.5 * dirSign;
    var mY = -43.5 + laughBeat * 1.1;
    var openH = 12.2 + Math.abs(laughBeat) * 2.2;
    var openW = 11.4 + laughBeat * 0.8;

    ctx.translate(mX, mY);
    ctx.rotate(-dirSign * 0.08);

    // 外嘴廓路径
    var traceMouth = function () {
      ctx.beginPath();
      ctx.moveTo(-openW, -openH * 0.42);
      ctx.quadraticCurveTo(0, -openH * 0.62, openW, -openH * 0.42);
      ctx.bezierCurveTo(openW * 1.05, openH * 0.48, openW * 0.58, openH * 0.96, 0, openH * 0.96);
      ctx.bezierCurveTo(-openW * 0.58, openH * 0.96, -openW * 1.05, openH * 0.48, -openW, -openH * 0.42);
      ctx.closePath();
    };

    // 口腔深红暗底
    traceMouth();
    var mouthGrad = ctx.createRadialGradient(0, openH * 0.1, 1, 0, openH * 0.15, openW * 1.2);
    mouthGrad.addColorStop(0, '#4B1018');
    mouthGrad.addColorStop(0.65, '#2A070C');
    mouthGrad.addColorStop(1, '#160306');
    ctx.fillStyle = mouthGrad;
    ctx.fill();

    // 在口腔内裁剪绘制红舌与上下两排洁白牙齿
    ctx.save();
    traceMouth();
    ctx.clip();

    // 欢快颤动的粉红小舌
    ctx.fillStyle = '#C44356';
    ctx.beginPath();
    ctx.ellipse(0, openH * 0.62 + laughBeat * 0.8, openW * 0.58, openH * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();

    // 上排洁白牙齿（饱满微弯）
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-openW * 0.92, -openH * 0.52);
    ctx.lineTo(openW * 0.92, -openH * 0.52);
    ctx.quadraticCurveTo(openW * 0.72, -openH * 0.06, 0, -openH * 0.08);
    ctx.quadraticCurveTo(-openW * 0.72, -openH * 0.06, -openW * 0.92, -openH * 0.52);
    ctx.closePath();
    ctx.fill();

    // 上排牙缝极细柔线（增加生动质感）
    ctx.strokeStyle = 'rgba(180, 168, 152, 0.42)';
    ctx.lineWidth = 0.8;
    for (var t = -2; t <= 2; t++) {
      ctx.beginPath();
      ctx.moveTo(t * 3.2, -openH * 0.46);
      ctx.lineTo(t * 3.0, -openH * 0.14);
      ctx.stroke();
    }

    // 下排洁白牙齿
    ctx.fillStyle = '#F6F1E6';
    ctx.beginPath();
    ctx.moveTo(-openW * 0.68, openH * 0.94);
    ctx.quadraticCurveTo(0, openH * 0.56, openW * 0.68, openH * 0.94);
    ctx.lineTo(openW * 0.72, openH * 1.12);
    ctx.lineTo(-openW * 0.72, openH * 1.12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 嘴唇暗棕红细边收口
    traceMouth();
    ctx.strokeStyle = '#53191F';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();

    // 两只棕灰小手紧捂在奶油肚皮中央剧烈抖动！
    var bellyCenterX = 2.5 * dirSign + bellyShakeX;
    var bellyCenterY = -12.5 + bellyShakeY;
    drawClutchingBellyArm(ctx, -22, -31, bellyCenterX - 6.5, bellyCenterY + 1.5, -1);
    drawClutchingBellyArm(ctx, 24, -31, bellyCenterX + 7.2, bellyCenterY - 0.5, 1);

    ctx.restore();
  }

  function drawFrog(ctx, frog, camera, view, time) {
    if (!frog) return;
    var t = time || 0;
    var isLaugh = frog.state === 'laugh' || (frog.laughTimer && frog.laughTimer > 0 && frog.state !== 'jump' && frog.state !== 'charge' && frog.state !== 'fall');

    // 1. 地面动态投影
    drawFrogGroundShadow(ctx, frog, camera, view);

    // 2. 蓄力聚气环 或 大笑金环冲击波
    if (isLaugh) {
      drawLaughShockwave(ctx, frog, camera, view, t);
    } else if (frog.state === 'charge') {
      drawChargeAura(ctx, frog, camera, view, t);
    }

    // 3. 软陶奶蛙本体
    var p = project(frog.x || 0, frog.y || 0, frog.z || 0, camera, view);
    var s = p.scale;
    var dirSign = frog.facing === 'z' ? -1 : 1;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);
    if (isLaugh) {
      drawLaughingFrogLocal(ctx, frog, t, dirSign);
    } else {
      drawRegularFrogLocal(ctx, frog, t, dirSign);
    }
    ctx.restore();

    // 4. 捧腹大笑「哈哈！」漫画浮字
    if (isLaugh) {
      drawLaughCallouts(ctx, p.x, p.y, s, t, frog.combo || 2);
    }
  }

  // ==================== 4. 落地金环波纹、粒子与加分浮字 ====================
  function drawRipples(ctx, ripples, camera, view) {
    if (!ripples || !ripples.length) return;
    ctx.save();
    for (var i = 0; i < ripples.length; i++) {
      var rp = ripples[i];
      var progress = clamp(rp.progress != null ? rp.progress : (rp.age / (rp.duration || 0.6)), 0, 1);
      var p = project(rp.x || 0, rp.y || 0, rp.z || 0, camera, view);
      var s = p.scale;
      var rad = lerp(rp.startR || 10, rp.endR || 64, progress) * s;
      var alpha = (1 - progress) * (rp.alpha != null ? rp.alpha : 0.85);
      if (alpha <= 0.01) continue;

      ctx.strokeStyle = rp.color || '#FFD24C';
      ctx.globalAlpha = alpha;
      ctx.lineWidth = Math.max(1.4, (rp.lineWidth || 3.4) * (1 - progress * 0.55) * s);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rad, rad * 0.54, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawParticles(ctx, particles, camera, view) {
    if (!particles || !particles.length) return;
    ctx.save();
    for (var i = 0; i < particles.length; i++) {
      var pt = particles[i];
      var lifeRatio = pt.maxLife > 0 ? clamp(pt.life / pt.maxLife, 0, 1) : 1;
      if (lifeRatio <= 0.01) continue;

      var p = project(pt.x || 0, pt.y || 0, pt.z || 0, camera, view);
      var s = p.scale;
      var r = Math.max(1.2, (pt.size || 4) * s * (0.45 + 0.55 * lifeRatio));

      ctx.globalAlpha = lifeRatio * (pt.alpha != null ? pt.alpha : 0.92);
      ctx.fillStyle = pt.color || '#FFD54F';

      if (pt.shape === 'star') {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - r * 1.5);
        ctx.lineTo(p.x + r * 0.45, p.y - r * 0.45);
        ctx.lineTo(p.x + r * 1.5, p.y);
        ctx.lineTo(p.x + r * 0.45, p.y + r * 0.45);
        ctx.lineTo(p.x, p.y + r * 1.5);
        ctx.lineTo(p.x - r * 0.45, p.y + r * 0.45);
        ctx.lineTo(p.x - r * 1.5, p.y);
        ctx.lineTo(p.x - r * 0.45, p.y - r * 0.45);
        ctx.closePath();
        ctx.fill();
      } else if (pt.shape === 'square') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(pt.rot || 0);
        ctx.fillRect(-r, -r, r * 2, r * 2);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawFloatingTexts(ctx, texts, camera, view) {
    if (!texts || !texts.length) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (var i = 0; i < texts.length; i++) {
      var ft = texts[i];
      var lifeRatio = ft.maxLife > 0 ? clamp(ft.life / ft.maxLife, 0, 1) : 1;
      if (lifeRatio <= 0.01) continue;

      var p = project(ft.x || 0, (ft.y || 0) + (ft.offsetY || 0), ft.z || 0, camera, view);
      var s = p.scale;
      var popScale = lifeRatio > 0.8 ? lerp(1.24, 1.0, (1 - lifeRatio) / 0.2) : 1.0;
      var fontSize = Math.round((ft.fontSize || 22) * s * popScale);

      ctx.globalAlpha = clamp(lifeRatio * 1.35, 0, 1);
      ctx.font = '900 ' + fontSize + 'px "SF Pro Rounded", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.lineWidth = Math.max(3, 4.5 * s);
      ctx.strokeStyle = ft.stroke || 'rgba(72, 46, 22, 0.88)';
      ctx.strokeText(ft.text || '', p.x, p.y);
      ctx.fillStyle = ft.color || '#FFF3A1';
      ctx.fillText(ft.text || '', p.x, p.y);
    }
    ctx.restore();
  }

  // ==================== 5. 完整单帧场景总调度（画家算法遮挡正确） ====================
  function renderScene(ctx, state, customView) {
    if (!ctx || !state) return;
    var view = customView || computeViewport(state.width || ctx.canvas.width, state.height || ctx.canvas.height);
    var camera = state.camera || { x: 0, y: 0, z: 0, zoom: 1 };
    var time = state.time || 0;
    var blocks = state.blocks || [];
    var frog = state.frog || null;

    // 1. 暖瓷背景
    drawBackground(ctx, view, state);

    // 2. 按 (x + z) 降序绘制方块（远景先画、近景后画）
    //    若奶蛙正在往方块后沿跌落（y < -4），则按深度插入遮挡顺序
    var sorted = blocks.slice().sort(function (a, b) {
      return (b.x + b.z) - (a.x + a.z);
    });

    var frogFallingBehind = frog && frog.state === 'fall' && (frog.y || 0) < -4;
    var frogDepth = frog ? ((frog.x || 0) + (frog.z || 0)) : -Infinity;
    var frogDrawn = false;

    for (var i = 0; i < sorted.length; i++) {
      var blk = sorted[i];
      if (frogFallingBehind && !frogDrawn && frogDepth > (blk.x + blk.z)) {
        drawFrog(ctx, frog, camera, view, time);
        frogDrawn = true;
      }
      drawBlock(ctx, blk, camera, view, time);
    }

    // 3. 表面波纹光环（位于方块顶面之上、奶蛙脚下）
    if (state.ripples && state.ripples.length) {
      drawRipples(ctx, state.ripples, camera, view);
    }

    // 4. 奶蛙主体（正常跳跃/站立/蓄力/大笑总在方块上方）
    if (frog && !frogDrawn) {
      drawFrog(ctx, frog, camera, view, time);
    }

    // 5. 前景粒子与加分浮字
    if (state.particles && state.particles.length) {
      drawParticles(ctx, state.particles, camera, view);
    }
    if (state.floatingTexts && state.floatingTexts.length) {
      drawFloatingTexts(ctx, state.floatingTexts, camera, view);
    }
  }

  global.NaiwaJumpRenderer = {
    computeViewport: computeViewport,
    project: project,
    getBlockTopY: getBlockTopY,
    getBlockTopCenter: getBlockTopCenter,
    drawBackground: drawBackground,
    drawBlock: drawBlock,
    drawFrog: drawFrog,
    drawRipples: drawRipples,
    drawParticles: drawParticles,
    drawFloatingTexts: drawFloatingTexts,
    renderScene: renderScene
  };
})(window);
