/* =========================================================
   雷霆摔车王 (Thunder Crash) — 场景渲染器、动态镜头与拍立得抓拍系统
   挂载：window.TCRenderer
   风格：清爽工业风（高对比前景黑白火柴人 + 红黄机关，低饱和清爽背景）
   规范：纯原生 Canvas 2D，严禁 ES Module，零离屏高开销模糊
   ========================================================= */
(function (global) {
  'use strict';

  var TWO_PI = Math.PI * 2;
  var HALF_PI = Math.PI * 0.5;

  var ZOOM_MIN = 0.42;
  var ZOOM_MAX = 1.05;
  var POLAROID_W = 320;
  var POLAROID_H = 220;
  var MAX_PARTICLES = 260;
  var MAX_SHOCKWAVES = 28;
  var MAX_FLOATING = 3;
  var FLOATING_MIN_INTERVAL = 0.25;
  var FLOATING_MIN_OFFSET = 68;
  var FLOATING_HEAVY_THRESHOLD = 1000;
  var MAX_HIT_FEED = 3;
  var HIT_FEED_LIFE = 1.8;
  var SLOWMO_ZOOM_BOOST = 0.12;

  // 清爽工业风分主题配色表（低饱和浅色天空 + 柔和远景剪影，突出前景高对比）
  var THEMES = {
    rooftop: {
      skyTop: '#dfe4ea',
      skyMid: '#eceae2',
      skyBottom: '#f4f1e8',
      grid: 'rgba(60, 72, 88, 0.075)',
      gridAccent: 'rgba(60, 72, 88, 0.13)',
      sunFill: 'rgba(255, 250, 232, 0.72)',
      sunRing: 'rgba(245, 197, 24, 0.22)',
      farSil: '#ccd2da',
      midSil: '#b8c1cc',
      nearSil: '#a4afb9',
      accentSil: '#94a0ad',
      haze: 'rgba(240, 238, 230, 0.42)'
    },
    quarry: {
      skyTop: '#e7dac6',
      skyMid: '#f1e7d7',
      skyBottom: '#f7f1e5',
      grid: 'rgba(110, 88, 62, 0.065)',
      gridAccent: 'rgba(110, 88, 62, 0.12)',
      sunFill: 'rgba(255, 246, 214, 0.78)',
      sunRing: 'rgba(229, 138, 53, 0.20)',
      farSil: '#d8c7ae',
      midSil: '#c6b093',
      nearSil: '#b39a7c',
      accentSil: '#9f8669',
      haze: 'rgba(245, 235, 218, 0.40)'
    },
    freight: {
      skyTop: '#cddae6',
      skyMid: '#e0eaf2',
      skyBottom: '#edf3f8',
      grid: 'rgba(42, 68, 96, 0.075)',
      gridAccent: 'rgba(42, 68, 96, 0.135)',
      sunFill: 'rgba(248, 252, 255, 0.78)',
      sunRing: 'rgba(56, 146, 214, 0.18)',
      farSil: '#bccad8',
      midSil: '#a3b5c7',
      nearSil: '#8ca0b5',
      accentSil: '#788ea4',
      haze: 'rgba(232, 241, 248, 0.42)'
    },
    trampoline: {
      skyTop: '#e7ebf0',
      skyMid: '#f2f4f7',
      skyBottom: '#f9fafc',
      grid: 'rgba(48, 56, 68, 0.08)',
      gridAccent: 'rgba(48, 56, 68, 0.14)',
      sunFill: 'rgba(255, 252, 232, 0.86)',
      sunRing: 'rgba(245, 197, 24, 0.28)',
      farSil: '#d5dce4',
      midSil: '#c1cbd6',
      nearSil: '#aab6c4',
      accentSil: '#93a1b1',
      haze: 'rgba(245, 247, 250, 0.44)'
    },
    boulder: {
      skyTop: '#cecfcd',
      skyMid: '#ded7cb',
      skyBottom: '#ebe2d4',
      grid: 'rgba(78, 66, 54, 0.075)',
      gridAccent: 'rgba(78, 66, 54, 0.135)',
      sunFill: 'rgba(255, 244, 218, 0.72)',
      sunRing: 'rgba(204, 118, 58, 0.22)',
      farSil: '#b8b3aa',
      midSil: '#a19587',
      nearSil: '#8a7c6d',
      accentSil: '#736556',
      haze: 'rgba(232, 223, 209, 0.42)'
    }
  };

  var INK = {
    black: '#111317',
    soft: '#272c34',
    white: '#ffffff',
    paper: '#f7f5ee',
    yellow: '#f5c518',
    yellowBright: '#ffd426',
    orange: '#ff7a18',
    red: '#e53935',
    redBright: '#ff2a2a',
    redDark: '#9e1c1a',
    concreteBase: '#9ea4ad',
    concreteLight: '#b9bfc7',
    concreteDark: '#737a84',
    metalBase: '#505966',
    metalLight: '#7b8594',
    metalDark: '#303640',
    woodBase: '#c6985e',
    woodLight: '#dfb984',
    woodDark: '#8b6133',
    glassFill: 'rgba(218, 242, 252, 0.52)',
    glassEdge: '#274457'
  };

  var _polaroidCanvas = null;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hypot(x, y) {
    return Math.sqrt(x * x + y * y);
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function getTheme(themeName) {
    return THEMES[themeName] || THEMES.rooftop;
  }

  function getRiderCenter(rider) {
    if (!rider) return { x: 0, y: 0, vx: 0, vy: 0, speed: 0 };
    var center = rider['com'];
    return center || { x: 0, y: 0, vx: 0, vy: 0, speed: 0 };
  }

  // 读取蓄力区间：优先同步 window.TCConfig / TCPhysics，确保与物理判定完全一致
  function readChargeThresholds() {
    var cfg = global.TCConfig || null;
    var phys = global.TCPhysics || null;
    if (phys && typeof phys.getChargeTiming === 'function') {
      var t = phys.getChargeTiming();
      return {
        perfectMin: t.CHARGE_PERFECT_MIN,
        perfectMax: t.CHARGE_PERFECT_MAX,
        warnStart: t.CHARGE_WARN_START,
        overloadTime: t.OVERLOAD_EJECT_TIME
      };
    }
    if (cfg) {
      var c = cfg.CHARGE || {};
      var pMin = typeof cfg.CHARGE_PERFECT_MIN === 'number' ? cfg.CHARGE_PERFECT_MIN : (typeof c.PERFECT_MIN === 'number' ? c.PERFECT_MIN : 1.50);
      var pMax = typeof cfg.CHARGE_PERFECT_MAX === 'number' ? cfg.CHARGE_PERFECT_MAX : (typeof c.PERFECT_MAX === 'number' ? c.PERFECT_MAX : 2.00);
      var wStart = typeof cfg.CHARGE_WARN_START === 'number' ? cfg.CHARGE_WARN_START : (typeof c.WARN_START === 'number' ? c.WARN_START : pMax);
      var oTime = typeof cfg.OVERLOAD_EJECT_TIME === 'number' ? cfg.OVERLOAD_EJECT_TIME : (typeof c.MAX_TIME === 'number' ? c.MAX_TIME : 2.50);
      return {
        perfectMin: pMin,
        perfectMax: pMax,
        warnStart: wStart,
        overloadTime: oTime
      };
    }
    return {
      perfectMin: 0.55,
      perfectMax: 0.85,
      warnStart: 0.85,
      overloadTime: 1.15
    };
  }

  // =========================================================
  // 1. 拍立得高能惨案定格抓拍（320x220，白色相框 dataURL）
  // =========================================================
  function capturePolaroid(mainCanvas, riderScreenX, riderScreenY, opts) {
    if (!mainCanvas) return '';
    var o = opts || {};

    var outW = o.width || POLAROID_W;
    var outH = o.height || POLAROID_H;

    var outCanvas = o.targetCanvas || _polaroidCanvas;
    if (!outCanvas) {
      if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        outCanvas = document.createElement('canvas');
        _polaroidCanvas = outCanvas;
      } else {
        return '';
      }
    }
    if (outCanvas.width !== outW) outCanvas.width = outW;
    if (outCanvas.height !== outH) outCanvas.height = outH;

    var pctx = outCanvas.getContext ? outCanvas.getContext('2d') : null;
    if (!pctx) return '';

    var srcW = mainCanvas.width || 960;
    var srcH = mainCanvas.height || 540;
    if (srcW <= 0 || srcH <= 0) return '';

    // 自动兼容逻辑坐标与物理像素坐标（DPR）
    var scaleX = 1;
    var scaleY = 1;
    if (typeof o.dpr === 'number' && o.dpr > 0) {
      scaleX = o.dpr;
      scaleY = o.dpr;
    } else if (!o.isBackingCoords && mainCanvas.clientWidth > 0 && mainCanvas.clientHeight > 0) {
      var ratioX = srcW / mainCanvas.clientWidth;
      var ratioY = srcH / mainCanvas.clientHeight;
      if (ratioX > 1.05 && riderScreenX <= mainCanvas.clientWidth + 2) {
        scaleX = ratioX;
        scaleY = ratioY;
      }
    }

    var cx = (typeof riderScreenX === 'number' && isFinite(riderScreenX))
      ? riderScreenX * scaleX
      : srcW * 0.5;
    var cy = (typeof riderScreenY === 'number' && isFinite(riderScreenY))
      ? riderScreenY * scaleY
      : srcH * 0.5;

    // 拍立得白色相纸底
    pctx.save();
    pctx.fillStyle = '#faf9f5';
    pctx.fillRect(0, 0, outW, outH);

    // 工业纸张细边与轻微底纹
    pctx.strokeStyle = '#d4d0c4';
    pctx.lineWidth = 1;
    pctx.strokeRect(0.5, 0.5, outW - 1, outH - 1);

    // 内层照片视口（留经典拍立得窄上/左右白边 + 宽下白边）
    var padX = 12;
    var padTop = 12;
    var padBottom = 42;
    var photoW = outW - padX * 2;
    var photoH = outH - padTop - padBottom;
    var photoAspect = photoW / photoH;

    // 从主画布截取以骑手为中心的紧凑局部（突出惨案瞬间）
    var cropH = clamp(srcH * (o.cropScale || 0.48), Math.min(srcH, 160), srcH);
    var cropW = cropH * photoAspect;
    if (cropW > srcW) {
      cropW = srcW;
      cropH = cropW / photoAspect;
    }

    var sx = clamp(cx - cropW * 0.5, 0, Math.max(0, srcW - cropW));
    var sy = clamp(cy - cropH * 0.5, 0, Math.max(0, srcH - cropH));

    // 绘制裁剪后的高能画面
    pctx.save();
    pctx.beginPath();
    pctx.rect(padX, padTop, photoW, photoH);
    pctx.clip();

    pctx.fillStyle = '#e7e4da';
    pctx.fillRect(padX, padTop, photoW, photoH);
    try {
      pctx.drawImage(mainCanvas, sx, sy, cropW, cropH, padX, padTop, photoW, photoH);
    } catch (_err) {
      // Headless mock canvas fallback
    }

    // 轻微拍立得暖色胶片泛光与四周暗角边框
    pctx.fillStyle = 'rgba(255, 244, 214, 0.08)';
    pctx.fillRect(padX, padTop, photoW, photoH);

    pctx.strokeStyle = 'rgba(17, 19, 23, 0.22)';
    pctx.lineWidth = 4;
    pctx.strokeRect(padX + 2, padTop + 2, photoW - 4, photoH - 4);

    // 取景器工业四角准星
    var corner = 10;
    pctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
    pctx.lineWidth = 1.6;
    pctx.beginPath();
    pctx.moveTo(padX + 8, padTop + 8 + corner); pctx.lineTo(padX + 8, padTop + 8); pctx.lineTo(padX + 8 + corner, padTop + 8);
    pctx.moveTo(padX + photoW - 8 - corner, padTop + 8); pctx.lineTo(padX + photoW - 8, padTop + 8); pctx.lineTo(padX + photoW - 8, padTop + 8 + corner);
    pctx.moveTo(padX + 8, padTop + photoH - 8 - corner); pctx.lineTo(padX + 8, padTop + photoH - 8); pctx.lineTo(padX + 8 + corner, padTop + photoH - 8);
    pctx.moveTo(padX + photoW - 8 - corner, padTop + photoH - 8); pctx.lineTo(padX + photoW - 8, padTop + photoH - 8); pctx.lineTo(padX + photoW - 8, padTop + photoH - 8 - corner);
    pctx.stroke();

    // 右上角红色事故抓拍小章
    var badgeText = o.badge || 'PEAK IMPACT';
    pctx.save();
    pctx.translate(padX + photoW - 50, padTop + 20);
    pctx.rotate(0.08);
    pctx.fillStyle = 'rgba(229, 57, 53, 0.90)';
    pctx.fillRect(-38, -9, 76, 18);
    pctx.strokeStyle = '#ffffff';
    pctx.lineWidth = 1.2;
    pctx.strokeRect(-38, -9, 76, 18);
    pctx.fillStyle = '#ffffff';
    pctx.font = 'bold 9px monospace, sans-serif';
    pctx.textAlign = 'center';
    pctx.textBaseline = 'middle';
    pctx.fillText(badgeText, 0, 0.5);
    pctx.restore();

    pctx.restore();

    // 照片框深色清晰描边
    pctx.strokeStyle = INK.black;
    pctx.lineWidth = 2;
    pctx.strokeRect(padX, padTop, photoW, photoH);

    // 底部拍立得手写风格工业档案注脚
    var caption = o.caption || 'THUNDER CRASH // 事故高能瞬间';
    pctx.fillStyle = INK.black;
    pctx.font = 'bold 12px "Microsoft YaHei", "PingFang SC", sans-serif';
    pctx.textAlign = 'left';
    pctx.textBaseline = 'middle';
    pctx.fillText(caption, padX + 2, outH - padBottom * 0.5);

    if (o.scoreText) {
      pctx.fillStyle = INK.red;
      pctx.font = 'bold 12px monospace, sans-serif';
      pctx.textAlign = 'right';
      pctx.fillText(String(o.scoreText), outW - padX - 2, outH - padBottom * 0.5);
    } else {
      // 小红黄工业条码点缀
      pctx.fillStyle = INK.yellow;
      pctx.fillRect(outW - padX - 26, outH - padBottom * 0.5 - 4, 12, 8);
      pctx.fillStyle = INK.red;
      pctx.fillRect(outW - padX - 12, outH - padBottom * 0.5 - 4, 10, 8);
      pctx.strokeStyle = INK.black;
      pctx.lineWidth = 1.2;
      pctx.strokeRect(outW - padX - 26, outH - padBottom * 0.5 - 4, 24, 8);
    }

    pctx.restore();

    try {
      return outCanvas.toDataURL('image/png');
    } catch (_err2) {
      return '';
    }
  }

  // =========================================================
  // 2. 分层工业天际线与远景建筑/山谷/高架桥剪影绘制
  // =========================================================
  function drawBackgroundLayer(ctx, w, h, cam, themeName, time) {
    var th = getTheme(themeName);

    // 天空渐变
    var grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, th.skyTop);
    grad.addColorStop(0.55, th.skyMid);
    grad.addColorStop(1, th.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 淡工业太阳/天光圆盘
    var sunX = w * 0.78 - ((cam.x * 0.015) % 120);
    var sunY = h * 0.21;
    ctx.save();
    ctx.fillStyle = th.sunRing;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 58, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = th.sunFill;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 38, 0, TWO_PI);
    ctx.fill();
    ctx.restore();

    // 极简工业蓝图方格线（极低透明度，强化速度感与工程风）
    var gridStep = 64;
    var gxOff = -((cam.x * 0.12) % gridStep);
    var gyOff = -((cam.y * 0.12) % gridStep);
    ctx.save();
    ctx.strokeStyle = th.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var gx = gxOff; gx < w; gx += gridStep) {
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
    }
    for (var gy = gyOff; gy < h; gy += gridStep) {
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
    }
    ctx.stroke();
    ctx.restore();

    // 主题化远景剪影（双层视差）
    var horizonY = h * 0.78 - clamp((cam.y - 500) * 0.04, -70, 90);

    if (themeName === 'quarry') {
      drawQuarryParallax(ctx, w, h, horizonY, cam.x, th);
    } else if (themeName === 'freight') {
      drawFreightParallax(ctx, w, h, horizonY, cam.x, th);
    } else if (themeName === 'trampoline') {
      drawTrampolineParallax(ctx, w, h, horizonY, cam.x, th);
    } else if (themeName === 'boulder') {
      drawBoulderParallax(ctx, w, h, horizonY, cam.x, th);
    } else {
      drawRooftopParallax(ctx, w, h, horizonY, cam.x, th, time);
    }

    // 柔和雾气过渡层，拉开背景与前景高对比距离
    var hazeGrad = ctx.createLinearGradient(0, horizonY - 90, 0, h);
    hazeGrad.addColorStop(0, 'rgba(255,255,255,0)');
    hazeGrad.addColorStop(1, th.haze);
    ctx.fillStyle = hazeGrad;
    ctx.fillRect(0, horizonY - 90, w, h - (horizonY - 90));
  }

  function drawRooftopParallax(ctx, w, h, horizonY, camX, th, time) {
    // 远层城市剪影
    var farSpan = 480;
    var farShift = -((camX * 0.08) % farSpan);
    ctx.fillStyle = th.farSil;
    var farHeights = [145, 95, 190, 120, 165, 80, 210, 130];
    var farWidths = [56, 44, 62, 52, 68, 48, 72, 78];
    for (var bx = farShift - farSpan; bx < w + farSpan; bx += farSpan) {
      var curX = bx;
      for (var i = 0; i < farHeights.length; i++) {
        var bw = farWidths[i];
        var bh = farHeights[i];
        ctx.fillRect(curX, horizonY - bh, bw - 3, bh + (h - horizonY + 100));
        curX += bw;
      }
    }

    // 中层工地楼宇 + 塔吊轮廓
    var midSpan = 560;
    var midShift = -((camX * 0.16) % midSpan);
    ctx.fillStyle = th.midSil;
    ctx.strokeStyle = th.accentSil;
    ctx.lineWidth = 2;
    for (var mx = midShift - midSpan; mx < w + midSpan; mx += midSpan) {
      ctx.fillRect(mx + 20, horizonY - 115, 110, h - horizonY + 190);
      ctx.fillRect(mx + 210, horizonY - 150, 96, h - horizonY + 225);
      ctx.fillRect(mx + 390, horizonY - 88, 128, h - horizonY + 160);

      // 远景塔吊臂
      var craneX = mx + 340;
      var craneTop = horizonY - 215;
      ctx.fillStyle = th.nearSil;
      ctx.fillRect(craneX - 4, craneTop, 8, 225);
      ctx.fillRect(craneX - 46, craneTop + 10, 152, 6);
      ctx.beginPath();
      ctx.moveTo(craneX, craneTop - 16);
      ctx.lineTo(craneX + 92, craneTop + 10);
      ctx.moveTo(craneX, craneTop - 16);
      ctx.lineTo(craneX - 42, craneTop + 10);
      ctx.stroke();
      if (Math.sin(time * 4 + mx) > 0) {
        ctx.fillStyle = 'rgba(229, 57, 53, 0.55)';
        ctx.beginPath();
        ctx.arc(craneX, craneTop - 18, 2.5, 0, TWO_PI);
        ctx.fill();
      }
      ctx.fillStyle = th.midSil;
    }
  }

  function drawQuarryParallax(ctx, w, h, horizonY, camX, th) {
    // 远景层叠采石山脊
    var farSpan = 640;
    var farShift = -((camX * 0.07) % farSpan);
    ctx.fillStyle = th.farSil;
    ctx.beginPath();
    ctx.moveTo(-20, h + 40);
    for (var fx = farShift - farSpan; fx <= w + farSpan; fx += farSpan) {
      ctx.lineTo(fx, horizonY - 60);
      ctx.lineTo(fx + 110, horizonY - 148);
      ctx.lineTo(fx + 230, horizonY - 118);
      ctx.lineTo(fx + 350, horizonY - 186);
      ctx.lineTo(fx + 490, horizonY - 102);
      ctx.lineTo(fx + 640, horizonY - 60);
    }
    ctx.lineTo(w + 40, h + 40);
    ctx.closePath();
    ctx.fill();

    // 中景阶梯状采石场岩壁 + 矿山选矿塔
    var midSpan = 520;
    var midShift = -((camX * 0.15) % midSpan);
    ctx.fillStyle = th.midSil;
    ctx.beginPath();
    ctx.moveTo(-20, h + 40);
    for (var mx = midShift - midSpan; mx <= w + midSpan; mx += midSpan) {
      ctx.lineTo(mx, horizonY - 30);
      ctx.lineTo(mx + 80, horizonY - 92);
      ctx.lineTo(mx + 170, horizonY - 92);
      ctx.lineTo(mx + 205, horizonY - 58);
      ctx.lineTo(mx + 300, horizonY - 58);
      ctx.lineTo(mx + 365, horizonY - 122);
      ctx.lineTo(mx + 445, horizonY - 122);
      ctx.lineTo(mx + 520, horizonY - 30);
    }
    ctx.lineTo(w + 40, h + 40);
    ctx.closePath();
    ctx.fill();

    // 矿山传送带剪影
    ctx.strokeStyle = th.nearSil;
    ctx.lineWidth = 3;
    for (var sx = midShift - midSpan; sx < w + midSpan; sx += midSpan) {
      ctx.fillStyle = th.nearSil;
      ctx.fillRect(sx + 105, horizonY - 134, 34, 48);
      ctx.beginPath();
      ctx.moveTo(sx + 138, horizonY - 120);
      ctx.lineTo(sx + 255, horizonY - 62);
      ctx.stroke();
    }
  }

  function drawFreightParallax(ctx, w, h, horizonY, camX, th) {
    // 远景货港龙门吊与仓储屋脊
    var farSpan = 560;
    var farShift = -((camX * 0.08) % farSpan);
    ctx.fillStyle = th.farSil;
    for (var fx = farShift - farSpan; fx < w + farSpan; fx += farSpan) {
      ctx.beginPath();
      ctx.moveTo(fx, horizonY + 80);
      ctx.lineTo(fx, horizonY - 82);
      ctx.lineTo(fx + 95, horizonY - 115);
      ctx.lineTo(fx + 95, horizonY - 82);
      ctx.lineTo(fx + 190, horizonY - 115);
      ctx.lineTo(fx + 190, horizonY - 82);
      ctx.lineTo(fx + 285, horizonY - 115);
      ctx.lineTo(fx + 285, horizonY + 80);
      ctx.closePath();
      ctx.fill();

      var gx = fx + 395;
      ctx.fillRect(gx - 28, horizonY - 165, 8, 175);
      ctx.fillRect(gx + 22, horizonY - 165, 8, 175);
      ctx.fillRect(gx - 68, horizonY - 165, 148, 10);
    }

    // 中景高架桥桥墩与箱梁轮廓
    var midSpan = 360;
    var midShift = -((camX * 0.17) % midSpan);
    var deckY = horizonY - 52;
    ctx.fillStyle = th.midSil;
    ctx.fillRect(0, deckY, w, 16);
    ctx.fillStyle = th.nearSil;
    ctx.fillRect(0, deckY - 4, w, 4);
    for (var px = midShift - midSpan; px < w + midSpan; px += midSpan) {
      ctx.fillStyle = th.midSil;
      ctx.fillRect(px + 40, deckY + 16, 26, h - deckY + 40);
      ctx.beginPath();
      ctx.moveTo(px + 26, deckY + 16);
      ctx.lineTo(px + 80, deckY + 16);
      ctx.lineTo(px + 66, deckY + 34);
      ctx.lineTo(px + 40, deckY + 34);
      ctx.closePath();
      ctx.fill();

      ctx.fillRect(px + 180, deckY - 38, 3, 34);
      ctx.fillRect(px + 180, deckY - 38, 12, 3);
    }
  }

  function drawTrampolineParallax(ctx, w, h, horizonY, camX, th) {
    // 远景工业测试馆桁架屋顶与立柱剪影
    var farSpan = 560;
    var farShift = -((camX * 0.08) % farSpan);
    var roofTopY = horizonY - 220;
    var roofBotY = horizonY - 184;

    ctx.fillStyle = th.farSil;
    ctx.fillRect(0, roofTopY, w, 6);
    ctx.fillRect(0, roofBotY, w, 6);

    ctx.strokeStyle = th.farSil;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (var fx = farShift - farSpan; fx < w + farSpan; fx += farSpan) {
      // 连续三角桁架斜腹杆
      var bay = 56;
      for (var tx = fx; tx < fx + farSpan; tx += bay) {
        ctx.moveTo(tx, roofBotY + 3);
        ctx.lineTo(tx + bay * 0.5, roofTopY + 3);
        ctx.lineTo(tx + bay, roofBotY + 3);
      }
      // 远景测试棚立柱与横撑
      ctx.fillRect(fx + 24, roofBotY, 14, h - roofBotY + 40);
      ctx.fillRect(fx + 296, roofBotY, 12, h - roofBotY + 40);
      ctx.fillRect(fx + 38, horizonY - 96, 258, 7);
    }
    ctx.stroke();

    // 中景弹力测试标尺立杆 + 高度刻度剪影 + 桁架龙门架
    var midSpan = 420;
    var midShift = -((camX * 0.16) % midSpan);
    for (var mx = midShift - midSpan; mx < w + midSpan; mx += midSpan) {
      // 左侧竖向弹力测试标尺柱
      var rulerX = mx + 72;
      var rulerTop = horizonY - 178;
      var rulerBot = h + 40;
      ctx.fillStyle = th.midSil;
      ctx.fillRect(rulerX, rulerTop, 10, rulerBot - rulerTop);

      // 标尺高度刻度线（大刻度 + 小刻度，突出弹射高度标定感）
      ctx.fillStyle = th.nearSil;
      for (var ty = rulerTop + 10; ty < horizonY + 12; ty += 14) {
        var isMajor = Math.round((ty - rulerTop - 10) / 14) % 3 === 0;
        var tickW = isMajor ? 22 : 11;
        ctx.fillRect(rulerX + 10, ty, tickW, isMajor ? 3 : 1.8);
        if (isMajor) {
          ctx.fillRect(rulerX - 8, ty, 8, 2.5);
        }
      }

      // 标尺顶端工业标定靶环（极低饱和淡黄+浅灰，不抢前景）
      ctx.strokeStyle = 'rgba(245, 197, 24, 0.24)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(rulerX + 5, rulerTop - 14, 11, 0, TWO_PI);
      ctx.stroke();
      ctx.fillStyle = th.accentSil;
      ctx.fillRect(rulerX - 6, rulerTop - 15, 22, 2);

      // 右侧测试桁架门框与斜拉筋
      var gx = mx + 250;
      var gTop = horizonY - 134;
      ctx.fillStyle = th.midSil;
      ctx.fillRect(gx, gTop, 8, h - gTop + 40);
      ctx.fillRect(gx + 108, gTop, 8, h - gTop + 40);
      ctx.fillRect(gx - 8, gTop, 132, 8);
      ctx.fillRect(gx, gTop + 26, 116, 5);

      ctx.strokeStyle = th.nearSil;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (var kx = gx + 8; kx < gx + 108; kx += 25) {
        var nextKx = Math.min(gx + 108, kx + 25);
        ctx.moveTo(kx, gTop + 6);
        ctx.lineTo(nextKx, gTop + 28);
        ctx.moveTo(nextKx, gTop + 6);
        ctx.lineTo(kx, gTop + 28);
      }
      ctx.stroke();
    }
  }

  function drawBoulderParallax(ctx, w, h, horizonY, camX, th) {
    // 远景高耸峡谷岩壁剪影（峭壁尖峰 + 陡立断层）
    var farSpan = 680;
    var farShift = -((camX * 0.07) % farSpan);
    ctx.fillStyle = th.farSil;
    ctx.beginPath();
    ctx.moveTo(-20, h + 40);
    for (var fx = farShift - farSpan; fx <= w + farSpan; fx += farSpan) {
      ctx.lineTo(fx, horizonY - 108);
      ctx.lineTo(fx + 76, horizonY - 224);
      ctx.lineTo(fx + 148, horizonY - 246);
      ctx.lineTo(fx + 216, horizonY - 168);
      ctx.lineTo(fx + 282, horizonY - 116);
      ctx.lineTo(fx + 356, horizonY - 238);
      ctx.lineTo(fx + 432, horizonY - 256);
      ctx.lineTo(fx + 528, horizonY - 182);
      ctx.lineTo(fx + 610, horizonY - 134);
      ctx.lineTo(fx + 680, horizonY - 108);
    }
    ctx.lineTo(w + 40, h + 40);
    ctx.closePath();
    ctx.fill();

    // 中景深矿谷阶梯崖壁 + 巨石矿道拱门与支撑梁剪影
    var midSpan = 540;
    var midShift = -((camX * 0.15) % midSpan);
    ctx.fillStyle = th.midSil;
    ctx.beginPath();
    ctx.moveTo(-20, h + 40);
    for (var mx = midShift - midSpan; mx <= w + midSpan; mx += midSpan) {
      ctx.lineTo(mx, horizonY - 52);
      ctx.lineTo(mx + 64, horizonY - 146);
      ctx.lineTo(mx + 168, horizonY - 154);
      ctx.lineTo(mx + 224, horizonY - 88);
      ctx.lineTo(mx + 318, horizonY - 76);
      ctx.lineTo(mx + 382, horizonY - 168);
      ctx.lineTo(mx + 474, horizonY - 160);
      ctx.lineTo(mx + 540, horizonY - 52);
    }
    ctx.lineTo(w + 40, h + 40);
    ctx.closePath();
    ctx.fill();

    // 矿道洞口剪影、支护门架与远景巨石堆叠
    for (var sx = midShift - midSpan; sx < w + midSpan; sx += midSpan) {
      // 巨石矿道洞口（暗赭灰深拱）
      var tunX = sx + 112;
      var tunBaseY = horizonY + 12;
      ctx.fillStyle = th.accentSil;
      ctx.beginPath();
      ctx.moveTo(tunX - 36, tunBaseY);
      ctx.lineTo(tunX - 30, tunBaseY - 62);
      ctx.lineTo(tunX - 14, tunBaseY - 80);
      ctx.lineTo(tunX + 14, tunBaseY - 80);
      ctx.lineTo(tunX + 30, tunBaseY - 62);
      ctx.lineTo(tunX + 36, tunBaseY);
      ctx.closePath();
      ctx.fill();

      // 矿道钢木门型支护梁
      ctx.fillStyle = th.nearSil;
      ctx.fillRect(tunX - 42, tunBaseY - 88, 9, 96);
      ctx.fillRect(tunX + 33, tunBaseY - 88, 9, 96);
      ctx.fillRect(tunX - 48, tunBaseY - 94, 96, 10);

      // 右侧矿谷巨石剪影 + 斜坡放石栈桥
      ctx.beginPath();
      ctx.arc(sx + 426, horizonY - 172, 26, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = th.nearSil;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx + 206, horizonY - 104);
      ctx.lineTo(sx + 344, horizonY - 76);
      ctx.moveTo(sx + 244, horizonY - 96);
      ctx.lineTo(sx + 244, horizonY + 20);
      ctx.moveTo(sx + 306, horizonY - 84);
      ctx.lineTo(sx + 306, horizonY + 20);
      ctx.stroke();
    }
  }

  // =========================================================
  // 3. 地图装饰物 decors（低饱和背景层，不抢前景视觉）
  // =========================================================
  function drawDecors(ctx, decors) {
    if (!decors || !decors.length) return;
    for (var i = 0; i < decors.length; i++) {
      var d = decors[i];
      ctx.save();
      ctx.translate(d.x || 0, d.y || 0);
      if (d.angle) ctx.rotate(d.angle);
      var hw = (d.w || 40) * 0.5;
      var hh = (d.h || 40) * 0.5;

      switch (d.kind) {
        case 'building':
          ctx.fillStyle = 'rgba(130, 142, 156, 0.24)';
          ctx.fillRect(-hw, -hh, d.w, d.h);
          ctx.strokeStyle = 'rgba(92, 104, 118, 0.30)';
          ctx.lineWidth = 2;
          ctx.strokeRect(-hw, -hh, d.w, d.h);
          break;

        case 'rock_ridge':
          ctx.fillStyle = 'rgba(138, 122, 102, 0.25)';
          ctx.beginPath();
          ctx.moveTo(-hw, hh);
          ctx.lineTo(-hw * 0.72, -hh * 0.55);
          ctx.lineTo(-hw * 0.15, -hh);
          ctx.lineTo(hw * 0.45, -hh * 0.68);
          ctx.lineTo(hw, hh);
          ctx.closePath();
          ctx.fill();
          break;

        case 'silo':
          ctx.fillStyle = 'rgba(128, 120, 110, 0.32)';
          ctx.fillRect(-hw, -hh, d.w, d.h);
          ctx.strokeStyle = 'rgba(82, 76, 70, 0.38)';
          ctx.lineWidth = 2;
          ctx.strokeRect(-hw, -hh, d.w, d.h);
          ctx.beginPath();
          ctx.moveTo(-hw, -hh * 0.35); ctx.lineTo(hw, -hh * 0.35);
          ctx.moveTo(-hw, hh * 0.25); ctx.lineTo(hw, hh * 0.25);
          ctx.stroke();
          break;

        case 'crane':
        case 'truss':
        case 'gantry':
          ctx.strokeStyle = d.kind === 'crane' ? 'rgba(205, 142, 24, 0.45)' : 'rgba(72, 86, 102, 0.38)';
          ctx.lineWidth = 3;
          ctx.strokeRect(-hw, -hh, d.w, d.h);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          if (d.w >= d.h) {
            var seg = Math.max(28, d.h);
            for (var tx = -hw; tx < hw - 2; tx += seg) {
              var nextX = Math.min(hw, tx + seg);
              ctx.moveTo(tx, -hh); ctx.lineTo(nextX, hh);
              ctx.moveTo(nextX, -hh); ctx.lineTo(tx, hh);
            }
          } else {
            var segV = Math.max(28, d.w);
            for (var ty = -hh; ty < hh - 2; ty += segV) {
              var nextY = Math.min(hh, ty + segV);
              ctx.moveTo(-hw, ty); ctx.lineTo(hw, nextY);
              ctx.moveTo(hw, ty); ctx.lineTo(-hw, nextY);
            }
          }
          ctx.stroke();
          break;

        case 'scaffold':
          ctx.strokeStyle = 'rgba(100, 114, 130, 0.28)';
          ctx.lineWidth = 2;
          ctx.strokeRect(-hw, -hh, d.w, d.h);
          ctx.beginPath();
          var cols = 3;
          for (var c = 1; c < cols; c++) {
            var sx = -hw + (d.w / cols) * c;
            ctx.moveTo(sx, -hh); ctx.lineTo(sx, hh);
          }
          ctx.moveTo(-hw, 0); ctx.lineTo(hw, 0);
          ctx.moveTo(-hw, -hh); ctx.lineTo(hw, 0);
          ctx.moveTo(hw, -hh); ctx.lineTo(-hw, 0);
          ctx.moveTo(-hw, 0); ctx.lineTo(hw, hh);
          ctx.moveTo(hw, 0); ctx.lineTo(-hw, hh);
          ctx.stroke();
          break;

        case 'pillar':
        case 'rail_post':
          ctx.fillStyle = d.kind === 'rail_post' ? 'rgba(130, 86, 46, 0.34)' : 'rgba(84, 98, 114, 0.28)';
          ctx.fillRect(-hw, -hh, d.w, d.h);
          ctx.strokeStyle = 'rgba(54, 64, 76, 0.30)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(-hw, -hh, d.w, d.h);
          break;

        case 'rail_track':
          ctx.fillStyle = 'rgba(110, 104, 98, 0.45)';
          ctx.fillRect(-hw, -hh, d.w, d.h);
          ctx.strokeStyle = 'rgba(60, 56, 52, 0.45)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-hw, -hh + 3); ctx.lineTo(hw, -hh + 3);
          ctx.moveTo(-hw, hh - 3); ctx.lineTo(hw, hh - 3);
          ctx.stroke();
          break;

        case 'container':
          ctx.fillStyle = d.color === '#b91c1c' ? 'rgba(196, 62, 54, 0.24)' : 'rgba(52, 102, 168, 0.24)';
          ctx.fillRect(-hw, -hh, d.w, d.h);
          ctx.strokeStyle = 'rgba(38, 46, 58, 0.35)';
          ctx.lineWidth = 2;
          ctx.strokeRect(-hw, -hh, d.w, d.h);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          for (var cx = -hw + 16; cx < hw; cx += 18) {
            ctx.moveTo(cx, -hh + 6);
            ctx.lineTo(cx, hh - 6);
          }
          ctx.stroke();
          break;

        case 'window':
          ctx.fillStyle = 'rgba(118, 136, 154, 0.22)';
          ctx.fillRect(-hw, -hh, d.w, d.h);
          ctx.strokeStyle = 'rgba(84, 98, 114, 0.30)';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(-hw, -hh, d.w, d.h);
          ctx.beginPath();
          ctx.moveTo(0, -hh); ctx.lineTo(0, hh);
          ctx.moveTo(-hw, 0); ctx.lineTo(hw, 0);
          ctx.stroke();
          break;

        case 'hazard':
          ctx.fillStyle = INK.yellow;
          ctx.fillRect(-hw, -hh, d.w, d.h);
          ctx.save();
          ctx.beginPath();
          ctx.rect(-hw, -hh, d.w, d.h);
          ctx.clip();
          ctx.fillStyle = INK.black;
          for (var hx = -hw - d.h; hx < hw + d.h; hx += 18) {
            ctx.beginPath();
            ctx.moveTo(hx, -hh);
            ctx.lineTo(hx + 9, -hh);
            ctx.lineTo(hx - d.h + 9, hh);
            ctx.lineTo(hx - d.h, hh);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
          ctx.strokeStyle = INK.black;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(-hw, -hh, d.w, d.h);
          break;

        case 'lamp':
          if (d.w > d.h) {
            ctx.fillStyle = '#475569';
            ctx.fillRect(-hw, -hh, d.w, d.h * 0.5);
            ctx.fillStyle = 'rgba(255, 240, 148, 0.72)';
            ctx.fillRect(-hw + 4, 0, d.w - 8, d.h * 0.5);
          } else {
            ctx.fillStyle = 'rgba(104, 116, 130, 0.55)';
            ctx.fillRect(-3, -hh, 6, d.h);
            ctx.fillRect(-3, -hh, 20, 4);
            ctx.fillStyle = 'rgba(255, 232, 128, 0.65)';
            ctx.fillRect(8, -hh + 4, 10, 4);
          }
          break;

        case 'sign':
          ctx.fillStyle = 'rgba(72, 80, 90, 0.75)';
          ctx.fillRect(-2.5, hh, 5, 28);
          ctx.fillStyle = d.color === '#ef4444' ? '#e53935' : (d.color === '#38bdf8' ? '#3b82b6' : '#f5c518');
          ctx.fillRect(-hw, -hh, d.w, d.h);
          ctx.strokeStyle = INK.black;
          ctx.lineWidth = 2;
          ctx.strokeRect(-hw, -hh, d.w, d.h);
          if (d.label) {
            ctx.fillStyle = d.color === '#ef4444' || d.color === '#38bdf8' ? '#ffffff' : INK.black;
            ctx.font = 'bold 11px "Microsoft YaHei", "PingFang SC", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(d.label, 0, 0.5);
          }
          break;

        default:
          ctx.fillStyle = 'rgba(120, 130, 142, 0.22)';
          ctx.fillRect(-hw, -hh, d.w, d.h);
          break;
      }

      ctx.restore();
    }
  }

  // =========================================================
  // 4. 按材质绘制 solids（水泥 / 钢梁 / 木板 / 玻璃 + 尖刺 + 弹性垫）
  // =========================================================
  function drawSolid(ctx, s) {
    if (!s || s.broken) return;
    var w = s.w || 40;
    var h = s.h || 20;
    var hw = w * 0.5;
    var hh = h * 0.5;
    var mat = s.material || 'concrete';
    var isBouncePad = typeof s.bounce === 'number' && s.bounce >= 0.7;

    ctx.save();
    ctx.translate(s.x || 0, s.y || 0);
    if (s.angle) ctx.rotate(s.angle);

    if (s.sharp) {
      drawSharpSolid(ctx, w, h, hw, hh, mat);
      ctx.restore();
      return;
    }

    if (mat === 'glass') {
      // 半透明反光玻璃板
      ctx.fillStyle = INK.glassFill;
      ctx.fillRect(-hw, -hh, w, h);

      ctx.save();
      ctx.beginPath();
      ctx.rect(-hw, -hh, w, h);
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
      var span = Math.max(w, h);
      for (var gx = -span; gx < span; gx += 38) {
        ctx.beginPath();
        ctx.moveTo(gx, -hh - 4);
        ctx.lineTo(gx + 9, -hh - 4);
        ctx.lineTo(gx - h * 0.6 + 9, hh + 4);
        ctx.lineTo(gx - h * 0.6, hh + 4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      if (s.breakable && s.maxHp > 0 && s.hp < s.maxHp) {
        drawDamageCracks(ctx, hw, hh, 1 - s.hp / s.maxHp, 'rgba(20, 42, 58, 0.85)');
      }

      ctx.strokeStyle = INK.glassEdge;
      ctx.lineWidth = 2;
      ctx.strokeRect(-hw, -hh, w, h);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(-hw + 2, -hh + 2, Math.min(8, w - 4), 2.5);
    } else if (mat === 'trampoline') {
      // 专属工业蹦床：黑钢底框 + 底部 Z 字金属弹簧线圈 + 醒目黄黑/红黑弹力跳布顶面 + 两侧锚扣
      var topH = clamp(h * 0.38, 6, 12);
      var baseH = clamp(h * 0.25, 4, 8);
      var anchorW = clamp(w * 0.085, 7, 13);
      var springTopY = -hh + topH;
      var springBotY = hh - baseH;
      var springH = Math.max(4, springBotY - springTopY);
      var innerLeft = -hw + anchorW + 2;
      var innerRight = hw - anchorW - 2;
      var innerSpan = Math.max(10, innerRight - innerLeft);

      // 1. 底部 Z 字金属弹簧线圈（先粗黑描边托底，再绘高亮钢丝折线，背景浅色也极清晰）
      var springCount = clamp(Math.floor(innerSpan / 24), 2, 10);
      var coilHalfW = clamp(Math.min(springH * 0.45, (innerSpan / springCount) * 0.28), 3.2, 7.0);
      var zigs = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (var pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass === 0 ? INK.black : '#d5dde7';
        ctx.lineWidth = pass === 0 ? 3.8 : 1.9;
        ctx.beginPath();
        for (var sp = 0; sp < springCount; sp++) {
          var st = (sp + 0.5) / springCount;
          var scx = innerLeft + innerSpan * st;
          ctx.moveTo(scx, springTopY);
          for (var z = 1; z <= zigs; z++) {
            var zt = z / (zigs + 1);
            var side = (z % 2 === 1 ? -1 : 1) * coilHalfW;
            ctx.lineTo(scx + side, springTopY + springH * zt);
          }
          ctx.lineTo(scx, springBotY);
        }
        ctx.stroke();
      }

      // 2. 黑钢底框（厚重炭黑钢座 + 顶沿金属倒角 + 底排铆钉）
      ctx.fillStyle = '#1b1f26';
      ctx.fillRect(-hw, springBotY, w, baseH);
      ctx.fillStyle = '#47505e';
      ctx.fillRect(-hw + 1, springBotY, w - 2, Math.min(2.2, baseH * 0.35));
      ctx.strokeStyle = INK.black;
      ctx.lineWidth = 2.0;
      ctx.strokeRect(-hw, springBotY, w, baseH);

      ctx.fillStyle = '#adb6c2';
      var footStep = clamp(innerSpan / Math.max(2, springCount), 20, 44);
      for (var fx = innerLeft + 8; fx < innerRight - 6; fx += footStep) {
        ctx.fillRect(fx - 1.2, springBotY + baseH * 0.5 - 1.1, 2.4, 2.2);
      }

      // 3. 醒目黄黑/红黑弹力跳布顶面
      ctx.save();
      ctx.beginPath();
      ctx.rect(-hw + anchorW * 0.5, -hh, w - anchorW, topH);
      ctx.clip();
      ctx.fillStyle = INK.yellowBright;
      ctx.fillRect(-hw + anchorW * 0.5, -hh, w - anchorW, topH);
      // 黄黑工业斜纹
      ctx.fillStyle = INK.black;
      for (var tx = -hw - topH; tx < hw + topH; tx += 18) {
        ctx.beginPath();
        ctx.moveTo(tx, -hh - 1);
        ctx.lineTo(tx + 8, -hh - 1);
        ctx.lineTo(tx - topH * 0.75 + 8, -hh + topH + 1);
        ctx.lineTo(tx - topH * 0.75, -hh + topH + 1);
        ctx.closePath();
        ctx.fill();
      }
      // 中央红黑弹力警示靶区带（进一步与普通黄黑弹性垫一眼区分）
      var coreW = clamp(w * 0.34, 24, 96);
      ctx.fillStyle = INK.red;
      ctx.fillRect(-coreW * 0.5, -hh, coreW, topH);
      ctx.fillStyle = INK.black;
      for (var rx = -coreW * 0.5 - topH; rx < coreW * 0.5 + topH; rx += 16) {
        ctx.beginPath();
        ctx.moveTo(rx, -hh - 1);
        ctx.lineTo(rx + 6, -hh - 1);
        ctx.lineTo(rx + topH * 0.75 + 6, -hh + topH + 1);
        ctx.lineTo(rx + topH * 0.75, -hh + topH + 1);
        ctx.closePath();
        ctx.fill();
      }
      // 跳布顶沿绷紧高光线
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.fillRect(-hw + anchorW * 0.5, -hh + 0.8, w - anchorW, 1.8);
      ctx.restore();

      ctx.strokeStyle = INK.black;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(-hw + anchorW * 0.5, -hh, w - anchorW, topH);

      // 4. 两侧重型工业锚扣（黑钢卡钳 + 警示红锁扣顶盖 + 亮黄张力销钉）
      for (var sideIdx = -1; sideIdx <= 1; sideIdx += 2) {
        var ax = sideIdx < 0 ? -hw : (hw - anchorW);
        // 锚扣主钢架
        ctx.fillStyle = '#252b34';
        ctx.fillRect(ax, -hh - 0.8, anchorW, h + 1.6);
        // 警示红顶锁扣
        ctx.fillStyle = INK.red;
        ctx.fillRect(ax + 1, -hh - 0.5, anchorW - 2, Math.max(4, topH * 0.52));
        // 锚扣外黑边
        ctx.strokeStyle = INK.black;
        ctx.lineWidth = 2.0;
        ctx.strokeRect(ax, -hh - 0.8, anchorW, h + 1.6);
        // 亮黄张力锚栓销钉
        ctx.fillStyle = INK.yellowBright;
        ctx.beginPath();
        ctx.arc(ax + anchorW * 0.5, springTopY + springH * 0.5, clamp(anchorW * 0.24, 1.8, 3.0), 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = INK.black;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    } else if (mat === 'metal' || mat === 'steel') {
      // 工业钢梁：深钢灰底 + 上下翼缘 + 斜撑 + 铆钉
      ctx.fillStyle = INK.metalBase;
      ctx.fillRect(-hw, -hh, w, h);

      if (w >= h && h >= 14) {
        ctx.fillStyle = INK.metalLight;
        ctx.fillRect(-hw, -hh, w, Math.min(5, h * 0.24));
        ctx.fillStyle = INK.metalDark;
        ctx.fillRect(-hw, hh - Math.min(5, h * 0.24), w, Math.min(5, h * 0.24));

        ctx.strokeStyle = 'rgba(24, 28, 36, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        var step = clamp(h * 1.15, 18, 44);
        for (var sx = -hw + 6; sx < hw - 6; sx += step) {
          var nx = Math.min(hw - 4, sx + step);
          ctx.moveTo(sx, -hh + 4);
          ctx.lineTo(nx, hh - 4);
          ctx.moveTo(nx, -hh + 4);
          ctx.lineTo(sx, hh - 4);
        }
        ctx.stroke();

        ctx.fillStyle = '#bcc5d1';
        var rivetStep = clamp(step, 26, 56);
        for (var rx = -hw + 12; rx < hw - 8; rx += rivetStep) {
          ctx.fillRect(rx - 1.2, -hh + 1.5, 2.4, 2.4);
          ctx.fillRect(rx - 1.2, hh - 3.9, 2.4, 2.4);
        }
      } else if (h > w) {
        ctx.fillStyle = INK.metalLight;
        ctx.fillRect(-hw, -hh, Math.min(5, w * 0.25), h);
        ctx.fillStyle = INK.metalDark;
        ctx.fillRect(hw - Math.min(5, w * 0.25), -hh, Math.min(5, w * 0.25), h);
      }

      if (isBouncePad) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(-hw + 2, -hh + 2, w - 4, h - 4);
        ctx.clip();
        ctx.fillStyle = INK.yellow;
        ctx.fillRect(-hw + 2, -hh + 2, w - 4, h - 4);
        ctx.fillStyle = INK.black;
        var bSpan = Math.max(w, h) + 24;
        for (var bx = -bSpan; bx < bSpan; bx += 22) {
          ctx.beginPath();
          ctx.moveTo(bx, -hh - 2);
          ctx.lineTo(bx + 10, -hh - 2);
          ctx.lineTo(bx - 16, hh + 2);
          ctx.lineTo(bx - 26, hh + 2);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.strokeStyle = INK.black;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(-hw, -hh, w, h);
    } else if (mat === 'wood') {
      // 木板：暖棕木色 + 纵向木纹 + 钉头
      ctx.fillStyle = INK.woodBase;
      ctx.fillRect(-hw, -hh, w, h);

      ctx.fillStyle = INK.woodLight;
      ctx.fillRect(-hw, -hh, w, Math.min(4, h * 0.25));
      ctx.fillStyle = INK.woodDark;
      ctx.fillRect(-hw, hh - Math.min(3.5, h * 0.22), w, Math.min(3.5, h * 0.22));

      ctx.strokeStyle = 'rgba(110, 72, 34, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      if (w >= h) {
        for (var wy = -hh + 5; wy < hh - 3; wy += 6) {
          ctx.moveTo(-hw + 4, wy);
          ctx.lineTo(hw - 4, wy + ((Math.round(wy) % 2 === 0) ? 1 : -1));
        }
      } else {
        for (var wx = -hw + 5; wx < hw - 3; wx += 6) {
          ctx.moveTo(wx, -hh + 4);
          ctx.lineTo(wx, hh - 4);
        }
      }
      ctx.stroke();

      if (s.breakable) {
        ctx.strokeStyle = 'rgba(120, 62, 22, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-hw + 4, -hh + 4); ctx.lineTo(hw - 4, hh - 4);
        ctx.stroke();
        if (s.maxHp > 0 && s.hp < s.maxHp) {
          drawDamageCracks(ctx, hw, hh, 1 - s.hp / s.maxHp, INK.black);
        }
      }

      ctx.fillStyle = '#33373f';
      var nailX = Math.max(2, hw - 6);
      ctx.fillRect(-nailX - 1.5, -1.5, 3, 3);
      ctx.fillRect(nailX - 1.5, -1.5, 3, 3);

      ctx.strokeStyle = INK.black;
      ctx.lineWidth = 2;
      ctx.strokeRect(-hw, -hh, w, h);
    } else {
      // 水泥/沥青混凝土块（灰纹 + 顶面亮边 + 建筑伸缩缝）
      var isAsphalt = mat === 'asphalt';
      ctx.fillStyle = isAsphalt ? '#575d66' : INK.concreteBase;
      ctx.fillRect(-hw, -hh, w, h);

      ctx.fillStyle = isAsphalt ? '#717882' : INK.concreteLight;
      ctx.fillRect(-hw, -hh, w, Math.min(6, h * 0.22));
      ctx.fillStyle = isAsphalt ? '#3b4048' : INK.concreteDark;
      ctx.fillRect(-hw, hh - Math.min(6, h * 0.24), w, Math.min(6, h * 0.24));

      ctx.strokeStyle = 'rgba(54, 60, 70, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      if (w >= 90) {
        var jointStep = 84;
        for (var jx = -hw + jointStep; jx < hw - 12; jx += jointStep) {
          ctx.moveTo(jx, -hh + 2);
          ctx.lineTo(jx, hh - 2);
        }
      }
      ctx.stroke();

      ctx.fillStyle = 'rgba(42, 46, 54, 0.20)';
      var dotCount = clamp(Math.floor((w * h) / 1400), 2, 24);
      var seed = Math.abs(Math.floor((s.x || 0) * 13 + (s.y || 0) * 7));
      for (var d = 0; d < dotCount; d++) {
        var h1 = ((seed + d * 97) % 997) / 997;
        var h2 = ((seed + d * 193) % 991) / 991;
        var dx = -hw + 6 + h1 * Math.max(2, w - 12);
        var dy = -hh + 6 + h2 * Math.max(2, h - 12);
        ctx.fillRect(dx, dy, 3, 2);
      }

      if (isBouncePad) {
        ctx.fillStyle = INK.yellow;
        ctx.fillRect(-hw + 2, -hh + 1, w - 4, 5);
      }

      ctx.strokeStyle = INK.black;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(-hw, -hh, w, h);
    }

    ctx.restore();
  }

  function drawSharpSolid(ctx, w, h, hw, hh, mat) {
    var isVertical = h >= w;
    if (isVertical) {
      ctx.beginPath();
      ctx.moveTo(-hw, hh);
      ctx.lineTo(-hw * 0.72, -hh * 0.25);
      ctx.lineTo(0, -hh);
      ctx.lineTo(hw * 0.72, -hh * 0.25);
      ctx.lineTo(hw, hh);
      ctx.closePath();
      ctx.fillStyle = mat === 'concrete' ? '#7b7874' : '#3a414c';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(-hw * 0.72, -hh * 0.25);
      ctx.lineTo(0, -hh);
      ctx.lineTo(hw * 0.72, -hh * 0.25);
      ctx.closePath();
      ctx.fillStyle = INK.red;
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -hh + 3);
      ctx.lineTo(0, hh - 4);
      ctx.stroke();

      ctx.strokeStyle = INK.black;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-hw, hh);
      ctx.lineTo(-hw * 0.72, -hh * 0.25);
      ctx.lineTo(0, -hh);
      ctx.lineTo(hw * 0.72, -hh * 0.25);
      ctx.lineTo(hw, hh);
      ctx.closePath();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#3d4450';
      ctx.fillRect(-hw, 0, w, hh);
      ctx.strokeStyle = INK.black;
      ctx.lineWidth = 2;
      ctx.strokeRect(-hw, 0, w, hh);

      var toothW = clamp(h * 0.85, 12, 22);
      var count = Math.max(2, Math.floor(w / toothW));
      var step = w / count;
      for (var i = 0; i < count; i++) {
        var tx = -hw + i * step;
        ctx.beginPath();
        ctx.moveTo(tx, 0);
        ctx.lineTo(tx + step * 0.5, -hh);
        ctx.lineTo(tx + step, 0);
        ctx.closePath();
        ctx.fillStyle = INK.red;
        ctx.fill();
        ctx.strokeStyle = INK.black;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
  }

  function drawDamageCracks(ctx, hw, hh, ratio, color) {
    ctx.save();
    ctx.strokeStyle = color || INK.black;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-hw * 0.65 * ratio, -hh * 0.55 * ratio);
    ctx.moveTo(0, 0);
    ctx.lineTo(hw * 0.7 * ratio, -hh * 0.35 * ratio);
    ctx.moveTo(0, 0);
    ctx.lineTo(hw * 0.4 * ratio, hh * 0.7 * ratio);
    ctx.moveTo(0, 0);
    ctx.lineTo(-hw * 0.5 * ratio, hh * 0.6 * ratio);
    ctx.stroke();
    ctx.restore();
  }

  // =========================================================
  // 5. 旋转桨叶 / 工业风扇 rotors
  // =========================================================
  function drawRotor(ctx, rotor) {
    if (!rotor) return;
    var blades = Math.max(1, Math.round(rotor.blades || 2));
    var len = rotor.len || 90;
    var thickness = rotor.thickness || 14;
    var baseAngle = rotor.angle || 0;
    var halfT = thickness * 0.5;

    ctx.save();
    ctx.translate(rotor.x || 0, rotor.y || 0);

    // 淡旋转风圈提示
    ctx.strokeStyle = rotor.sharp ? 'rgba(229, 57, 53, 0.24)' : 'rgba(40, 48, 58, 0.16)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, len, 0, TWO_PI);
    ctx.stroke();
    ctx.setLineDash([]);

    for (var i = 0; i < blades; i++) {
      var a = baseAngle + (i * TWO_PI) / blades;
      ctx.save();
      ctx.rotate(a);

      ctx.fillStyle = rotor.sharp ? '#444b56' : '#5e6875';
      ctx.fillRect(0, -halfT, len, thickness);

      var tipW = Math.min(26, len * 0.24);
      ctx.fillStyle = rotor.sharp ? INK.red : INK.yellow;
      ctx.fillRect(len - tipW, -halfT, tipW, thickness);

      if (rotor.sharp) {
        var dir = rotor.speed >= 0 ? 1 : -1;
        ctx.fillStyle = INK.redBright;
        var toothStep = 18;
        for (var tx = 22; tx < len - 10; tx += toothStep) {
          ctx.beginPath();
          ctx.moveTo(tx, dir * halfT);
          ctx.lineTo(tx + 7, dir * (halfT + 6));
          ctx.lineTo(tx + 14, dir * halfT);
          ctx.closePath();
          ctx.fill();
        }
      }

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.30)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(len - 8, 0);
      ctx.stroke();

      ctx.strokeStyle = INK.black;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(0, -halfT, len, thickness);

      ctx.restore();
    }

    var hubR = Math.max(13, thickness * 0.85);
    ctx.beginPath();
    ctx.arc(0, 0, hubR, 0, TWO_PI);
    ctx.fillStyle = '#2d333c';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = INK.black;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, hubR * 0.55, 0, TWO_PI);
    ctx.fillStyle = rotor.sharp ? INK.red : INK.yellow;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = INK.black;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, TWO_PI);
    ctx.fillStyle = INK.black;
    ctx.fill();

    ctx.restore();
  }

  // =========================================================
  // 6. 骑行蓄力与过载直观弧形指示器（白 → 金最佳区 → 红闪震动过载）
  // =========================================================
  function drawChargeArcIndicator(ctx, bike, time) {
    if (!bike) return;
    var chargeTime = bike.chargeTime || 0;
    if (!bike.isCharging && chargeTime <= 0.01) return;

    var timing = readChargeThresholds();
    var pMin = timing.perfectMin;
    var pMax = timing.perfectMax;
    var wStart = timing.warnStart;
    var oTime = Math.max(0.1, timing.overloadTime);

    var totalNorm = clamp(chargeTime / oTime, 0, 1);
    var pMinNorm = clamp(pMin / oTime, 0.05, 0.9);
    var pMaxNorm = clamp(pMax / oTime, pMinNorm + 0.05, 0.98);
    var warnNorm = clamp(wStart / oTime, pMaxNorm, 0.98);

    var isWarn = Boolean(bike.overloadWarn) ||
                 bike.chargeZone === 'warn' ||
                 bike.chargeZone === 'danger' ||
                 bike.chargeZone === 'overload_warn' ||
                 chargeTime >= wStart;
    var isGold = !isWarn && (
      Boolean(bike.inPerfectZone) ||
      bike.chargeZone === 'gold' ||
      bike.chargeZone === 'perfect' ||
      (chargeTime >= pMin && chargeTime <= pMax)
    );
    var isRebounding = Boolean(bike.isRebounding);

    // 过载预警期高频震动 + 红白闪烁
    var shakeX = 0;
    var shakeY = 0;
    var flash = 1;
    if (isWarn) {
      var warnIntensity = clamp((chargeTime - wStart) / Math.max(0.05, oTime - wStart), 0, 1);
      var amp = 2.4 + warnIntensity * 3.8;
      shakeX = Math.sin(time * 82) * amp;
      shakeY = Math.cos(time * 95) * amp;
      flash = Math.sin(time * 36) > 0 ? 1 : 0;
    }

    // 锚定在摩托后上方（不遮挡前方路况与车头）
    var ax = bike.x - 16 + shakeX;
    var ay = bike.y - 46 + shakeY;
    var radius = 56;
    var startA = Math.PI * 1.12;
    var sweepA = Math.PI * 0.76;
    var endA = startA + sweepA;

    ctx.save();
    ctx.translate(ax, ay);
    ctx.lineCap = 'round';

    // 1. 深黑底槽
    ctx.strokeStyle = 'rgba(17, 19, 23, 0.78)';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.arc(0, 0, radius, startA, endA);
    ctx.stroke();

    // 2. 分段底色轨道（白蓄能段 / 金最佳区 / 红过载区）
    ctx.lineWidth = 6.5;
    ctx.strokeStyle = 'rgba(235, 238, 242, 0.25)';
    ctx.beginPath();
    ctx.arc(0, 0, radius, startA, startA + sweepA * pMinNorm);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 212, 38, 0.42)';
    ctx.beginPath();
    ctx.arc(0, 0, radius, startA + sweepA * pMinNorm, startA + sweepA * pMaxNorm);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(229, 57, 53, 0.45)';
    ctx.beginPath();
    ctx.arc(0, 0, radius, startA + sweepA * warnNorm, endA);
    ctx.stroke();

    // 3. 当前实时进度高亮弧
    var curEndA = startA + sweepA * totalNorm;
    var fillCol = INK.white;
    if (isWarn) {
      fillCol = flash ? INK.redBright : '#ffe1e1';
    } else if (isGold) {
      fillCol = INK.yellowBright;
    }

    // 半透明叠加辉光层（替代模糊）
    if (isGold || isWarn) {
      ctx.strokeStyle = isWarn ? 'rgba(255, 42, 42, 0.36)' : 'rgba(255, 212, 38, 0.40)';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(0, 0, radius, startA, curEndA);
      ctx.stroke();
    }

    ctx.strokeStyle = fillCol;
    ctx.lineWidth = isGold || isWarn ? 7.5 : 6.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius, startA, curEndA);
    ctx.stroke();

    // 4. 黄金区边界刻度线
    var tickAngles = [startA + sweepA * pMinNorm, startA + sweepA * pMaxNorm];
    ctx.strokeStyle = INK.black;
    ctx.lineWidth = 2.4;
    for (var ti = 0; ti < tickAngles.length; ti++) {
      var ta = tickAngles[ti];
      ctx.beginPath();
      ctx.moveTo(Math.cos(ta) * (radius - 7), Math.sin(ta) * (radius - 7));
      ctx.lineTo(Math.cos(ta) * (radius + 7), Math.sin(ta) * (radius + 7));
      ctx.stroke();
    }

    // 5. 指针亮点头
    var px = Math.cos(curEndA) * radius;
    var py = Math.sin(curEndA) * radius;
    ctx.beginPath();
    ctx.arc(px, py, isGold || isWarn ? 5.2 : 4.2, 0, TWO_PI);
    ctx.fillStyle = fillCol;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK.black;
    ctx.stroke();

    // 6. 简短状态提示胶囊
    var label = '蓄力中';
    var tagBg = 'rgba(17, 19, 23, 0.86)';
    var tagText = INK.white;
    var tagBorder = INK.white;

    if (isWarn) {
      label = '过载将弹飞!';
      tagBg = flash ? INK.redBright : INK.black;
      tagText = flash ? INK.white : INK.yellowBright;
      tagBorder = INK.black;
    } else if (isGold) {
      label = isRebounding ? '共鸣最佳弹射!' : '最佳弹射';
      tagBg = INK.yellowBright;
      tagText = INK.black;
      tagBorder = INK.black;
    }

    var labelY = -radius - 16;
    ctx.font = 'bold 12px "Microsoft YaHei", "PingFang SC", sans-serif';
    var textW = ctx.measureText(label).width;
    var pillW = textW + 16;
    var pillH = 20;

    ctx.fillStyle = tagBg;
    ctx.fillRect(-pillW * 0.5, labelY - pillH * 0.5, pillW, pillH);
    ctx.strokeStyle = tagBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(-pillW * 0.5, labelY - pillH * 0.5, pillW, pillH);

    ctx.fillStyle = tagText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, labelY + 0.5);

    ctx.restore();
  }

  // =========================================================
  // 7. 主渲染器工厂 createRenderer(canvas, options)
  // =========================================================
  function createRenderer(canvas, options) {
    var opts = options || {};
    var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;

    var logicalW = opts.width || (global.TCConfig && global.TCConfig.CANVAS ? global.TCConfig.CANVAS.WIDTH : 960);
    var logicalH = opts.height || (global.TCConfig && global.TCConfig.CANVAS ? global.TCConfig.CANVAS.HEIGHT : 540);
    var dpr = 1;

    var camera = {
      x: 320,
      y: 360,
      zoom: 0.92,
      targetX: 320,
      targetY: 360,
      targetZoom: 0.92,
      initialized: false
    };

    var shake = {
      intensity: 0,
      duration: 0,
      timer: 0,
      ox: 0,
      oy: 0
    };

    var impactLines = {
      alpha: 0,
      timer: 0,
      duration: 0,
      focusX: 0.5,
      focusY: 0.5
    };

    var screenFlash = {
      alpha: 0,
      color: '#ffffff'
    };

    var particles = [];
    var shockwaves = [];
    var comicBursts = [];
    var floatingTexts = [];
    var flyingShoes = [];
    var riderTrail = [];
    var HIGH_SPEED_TRAIL_THRESHOLD = 520;
    var hitFeedItems = [];
    var hitFeedEl = null;
    var lastFeedKey = '';
    var lastFeedAt = -999;
    var cleanSceneCanvas = null;

    var state = {
      time: 0,
      xrayFlash: 0,
      shoeLost: false,
      faceMode: null,
      faceTimer: 0,
      smokeAcc: 0,
      fireAcc: 0,
      hissAcc: 0,
      lastFloatTime: -999,
      floatSide: 1,
      slowMoVisual: 0,
      manualSlowMoTimer: 0,
      manualSlowMoScale: 1,
      hideFloatingTexts: false,
      lastWorld: null,
      lastUiState: null
    };

    function resize(w, h, customDpr) {
      if (typeof w === 'number' && w > 0) logicalW = Math.max(1, Math.round(w));
      if (typeof h === 'number' && h > 0) logicalH = Math.max(1, Math.round(h));
      var rawDpr = typeof customDpr === 'number' && customDpr > 0
        ? customDpr
        : (typeof global.devicePixelRatio === 'number' ? global.devicePixelRatio : 1);
      dpr = clamp(rawDpr, 1, 2);
      if (canvas) {
        var nextW = Math.max(1, Math.round(logicalW * dpr));
        var nextH = Math.max(1, Math.round(logicalH * dpr));
        if (canvas.width !== nextW) canvas.width = nextW;
        if (canvas.height !== nextH) canvas.height = nextH;
      }
    }

    if (canvas && !opts.skipInitialResize) {
      resize(logicalW, logicalH, opts.dpr);
    }

    function pushParticle(p) {
      if (particles.length >= MAX_PARTICLES) {
        particles.shift();
      }
      particles.push(p);
    }

    function pushShockwave(sw) {
      if (shockwaves.length >= MAX_SHOCKWAVES) {
        shockwaves.shift();
      }
      shockwaves.push(sw);
    }

    function getHitFeedElement() {
      if (hitFeedEl && typeof document !== 'undefined' && document.body && document.body.contains(hitFeedEl)) {
        return hitFeedEl;
      }
      if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
        hitFeedEl = document.getElementById('hitFeed');
      }
      return hitFeedEl;
    }

    function resolveHitFeedTone(styleOrColor, text) {
      var s = typeof styleOrColor === 'string' ? styleOrColor.toLowerCase() : '';
      if (s === 't0' || s === 'is-t0') {
        return 't0';
      }
      if (s === 't1' || s === 'is-t1') {
        return 't1';
      }
      if (s === 't2' || s === 'is-t2') {
        return 't2';
      }
      if (s === 'sharp' || s === 'crit' || s === 'overload' || s === 'explosion' ||
          s === 'bike' || s === 'bike_hit_rider' || s === '#ff2a2a' || s === '#e53935') {
        return 'crit';
      }
      if (s === 'perfect' || s === '#ffd426' || s === '#f5c518') {
        return 'gold';
      }
      if (s === 'chain' || s === 'movable' || s === 'movable_hit_rider' || s === '#ff7a18') {
        return 'orange';
      }
      var t = String(text || '');
      if (t.indexOf('暴击') !== -1 || t.indexOf('爆头') !== -1 || t.indexOf('折颈') !== -1 ||
          t.indexOf('过载') !== -1 || t.indexOf('背刺') !== -1 || t.indexOf('同归') !== -1 ||
          t.indexOf('泄漏') !== -1) {
        return 'crit';
      }
      if (t.indexOf('黄金') !== -1 || t.indexOf('最佳') !== -1 || t.indexOf('共振') !== -1) {
        return 'gold';
      }
      if (t.indexOf('连锁') !== -1 || t.indexOf('粉碎') !== -1) {
        return 'orange';
      }
      return '';
    }

    function removeHitFeedItem(item) {
      if (!item) return;
      if (item.timerFade) {
        global.clearTimeout(item.timerFade);
        item.timerFade = 0;
      }
      if (item.timerRemove) {
        global.clearTimeout(item.timerRemove);
        item.timerRemove = 0;
      }
      if (item.el && item.el.parentNode) {
        item.el.parentNode.removeChild(item.el);
      }
      var idx = hitFeedItems.indexOf(item);
      if (idx !== -1) {
        hitFeedItems.splice(idx, 1);
      }
    }

    function clearHitFeed() {
      while (hitFeedItems.length > 0) {
        removeHitFeedItem(hitFeedItems[0]);
      }
      var container = getHitFeedElement();
      if (container) {
        container.innerHTML = '';
      }
      lastFeedKey = '';
      lastFeedAt = -999;
    }

    function pushHitFeed(rawText, styleOrColor) {
      if (rawText === null || rawText === undefined) return;
      var clean = String(rawText)
        .replace(/^[【\[]+|[】\]]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!clean) return;

      // 去重：避免同一物理帧事件与弹窗重复刷入两条相同战损词条
      if (clean === lastFeedKey && Math.abs(state.time - lastFeedAt) < 0.16) {
        return;
      }
      lastFeedKey = clean;
      lastFeedAt = state.time;

      var container = getHitFeedElement();
      if (!container || typeof document === 'undefined' || typeof document.createElement !== 'function') {
        return;
      }

      while (hitFeedItems.length >= MAX_HIT_FEED) {
        removeHitFeedItem(hitFeedItems[0]);
      }
      while (container.children && container.children.length >= MAX_HIT_FEED) {
        if (container.firstElementChild) {
          container.removeChild(container.firstElementChild);
        } else {
          break;
        }
      }

      var tone = resolveHitFeedTone(styleOrColor, clean);
      var el = document.createElement('div');
      el.className = tone ? ('hit-feed-item is-' + tone) : 'hit-feed-item';
      el.style.pointerEvents = 'none';
      el.textContent = clean;
      container.appendChild(el);

      var item = {
        el: el,
        age: 0,
        fading: false,
        timerFade: 0,
        timerRemove: 0
      };

      if (typeof global.setTimeout === 'function') {
        item.timerFade = global.setTimeout(function () {
          item.fading = true;
          if (item.el && item.el.classList) {
            item.el.classList.add('is-fading');
          }
        }, Math.round((HIT_FEED_LIFE - 0.35) * 1000));

        item.timerRemove = global.setTimeout(function () {
          removeHitFeedItem(item);
        }, Math.round(HIT_FEED_LIFE * 1000));
      }

      hitFeedItems.push(item);
    }

    function extractNumericPoints(raw) {
      if (typeof raw === 'number' && isFinite(raw)) {
        return Math.round(raw);
      }
      var str = String(raw || '').replace(/,/g, '');
      var plusMatch = str.match(/\+\s*(\d+)/);
      if (plusMatch && plusMatch[1]) {
        return parseInt(plusMatch[1], 10) || 0;
      }
      var pureMatch = str.trim().match(/^(\d+)$/);
      if (pureMatch && pureMatch[1]) {
        return parseInt(pureMatch[1], 10) || 0;
      }
      return 0;
    }

    function computeDiagonalSpawnPos(impactX, impactY) {
      var charX = typeof impactX === 'number' && isFinite(impactX) ? impactX : 0;
      var charY = typeof impactY === 'number' && isFinite(impactY) ? impactY : 0;

      if (state.lastWorld) {
        if (state.lastWorld.rider && !state.lastWorld.rider.seated) {
          var rc = getRiderCenter(state.lastWorld.rider);
          if (rc && isFinite(rc.x) && isFinite(rc.y)) {
            charX = rc.x;
            charY = rc.y;
          }
        } else if (state.lastWorld.bike && isFinite(state.lastWorld.bike.x) && isFinite(state.lastWorld.bike.y)) {
          charX = state.lastWorld.bike.x;
          charY = state.lastWorld.bike.y - 22;
        }
      }

      state.floatSide = -state.floatSide;
      var side = state.floatSide || 1;
      // 强制向人物斜上方偏移 >= 65px（横向 48~64px + 向上 54~70px => 欧氏距离 >= 72px）
      var dx = side * randRange(48, 64);
      var dy = -randRange(54, 70);
      if (hypot(dx, dy) < FLOATING_MIN_OFFSET) {
        var norm = FLOATING_MIN_OFFSET / Math.max(1, hypot(dx, dy));
        dx *= norm;
        dy *= norm;
      }

      var spawnX = charX + dx;
      var spawnY = charY + dy;

      // 若传入碰撞坐标与人物中心有偏移，二次校验确保距碰撞点同样 >= 65px 斜上方
      if (typeof impactX === 'number' && typeof impactY === 'number' && isFinite(impactX) && isFinite(impactY)) {
        if (spawnY > impactY - 46) {
          spawnY = impactY - 52;
        }
        var dImpact = hypot(spawnX - impactX, spawnY - impactY);
        if (dImpact < FLOATING_MIN_OFFSET) {
          spawnX = impactX + side * 52;
          spawnY = Math.min(spawnY, impactY - 54);
        }
      }

      return { x: spawnX, y: spawnY, side: side };
    }

    function addFloatingText(x, y, text, styleOrColor, extra) {
      if (text === null || text === undefined || text === '') return;
      var rawStr = String(text);

      // 1. 场景飘字仅对高额重击显示小号纯数字（如 +2400）；左上角 #hitFeed 由 game.js 单一入口写入，避免重复播报
      var points = extractNumericPoints(rawStr);
      if (!points || points < FLOATING_HEAVY_THRESHOLD) {
        return;
      }

      // 3. 最小生成间隔 0.25s
      if (state.time - state.lastFloatTime < FLOATING_MIN_INTERVAL) {
        return;
      }

      var ex = extra || {};
      var color = INK.white;
      var stroke = INK.black;
      var scale = 0.96;

      var lowStyle = typeof styleOrColor === 'string' ? styleOrColor.toLowerCase() : '';
      if (lowStyle === 't0' || lowStyle === 'is-t0') {
        color = INK.redBright;
        scale = 1.12;
      } else if (lowStyle === 't1' || lowStyle === 'is-t1') {
        color = INK.orange;
        scale = 1.06;
      } else if (lowStyle === 't2' || lowStyle === 'is-t2') {
        color = INK.yellowBright;
        scale = 1.02;
      } else if (styleOrColor === 'sharp' || styleOrColor === 'crit') {
        color = INK.redBright;
        scale = 1.04;
      } else if (styleOrColor === 'bike' || styleOrColor === 'bike_hit_rider' || styleOrColor === 'perfect') {
        color = INK.yellowBright;
        scale = 1.05;
      } else if (styleOrColor === 'chain' || styleOrColor === 'movable' || styleOrColor === 'movable_hit_rider') {
        color = INK.orange;
        scale = 1.0;
      } else if (styleOrColor === 'explosion') {
        color = '#ff5722';
        scale = 1.08;
      } else if (styleOrColor === 'overload') {
        color = INK.redBright;
        scale = 1.0;
      } else if (typeof styleOrColor === 'string' && styleOrColor.charAt(0) === '#') {
        color = styleOrColor;
      }

      // 4. 同屏硬上限 3 个
      while (floatingTexts.length >= MAX_FLOATING) {
        floatingTexts.shift();
      }

      var pos = computeDiagonalSpawnPos(x, y);
      state.lastFloatTime = state.time;

      floatingTexts.push({
        x: pos.x,
        y: pos.y,
        vx: pos.side * randRange(12, 24),
        vy: ex.vy !== undefined ? ex.vy : -56,
        text: '+' + points,
        subText: '',
        color: color,
        stroke: stroke,
        scale: scale,
        age: 0,
        life: clamp(ex.life || 0.82, 0.45, 1.1)
      });
    }

    function spawnScorePopup(x, y, pointsOrText, category) {
      var label = typeof pointsOrText === 'number'
        ? ('+' + Math.round(pointsOrText))
        : String(pointsOrText);
      addFloatingText(x, y, label, category || 'normal');
    }

    function triggerShake(intensity, duration) {
      var amt = Number(intensity) || 6;
      var dur = Number(duration) || 0.22;
      if (amt >= shake.intensity) {
        shake.intensity = Math.min(26, amt);
        shake.duration = Math.max(shake.duration, dur);
        shake.timer = Math.max(shake.timer, dur);
      }
    }

    function triggerImpactLines(alpha, duration, worldX, worldY) {
      impactLines.alpha = Math.max(impactLines.alpha, clamp(alpha || 0.7, 0.15, 1));
      impactLines.duration = Math.max(impactLines.duration, duration || 0.24);
      impactLines.timer = Math.max(impactLines.timer, duration || 0.24);
      if (typeof worldX === 'number' && typeof worldY === 'number') {
        var sp = worldToScreen(worldX, worldY);
        impactLines.focusX = clamp(sp.x / logicalW, 0.2, 0.8);
        impactLines.focusY = clamp(sp.y / logicalH, 0.2, 0.8);
      } else {
        impactLines.focusX = 0.5;
        impactLines.focusY = 0.5;
      }
    }

    function spawnComicBurst(x, y, radius, color, innerColor, spikes) {
      if (comicBursts.length > 16) comicBursts.shift();
      // 半径缩小 40%（乘以 0.6）、持续时间缩至 0.22s，改为轻量空心冲击圆环 + 放射细火星短线
      comicBursts.push({
        x: x,
        y: y,
        radius: (radius || 32) * 0.6,
        color: color || INK.yellowBright,
        innerColor: innerColor || INK.white,
        spikes: clamp(spikes || 10, 8, 14),
        angle: randRange(0, TWO_PI),
        age: 0,
        life: 0.22
      });
    }

    function spawnGlassShards(x, y, count) {
      var n = (typeof count === 'number' && count > 0) ? count : Math.round(randRange(28, 34));
      var shardPalette = ['#ffffff', '#eafaff', '#bceeff', '#87e2ff', '#d6f5ff'];
      for (var i = 0; i < n; i++) {
        var a = randRange(0, TWO_PI);
        var sp = randRange(130, 520);
        pushParticle({
          kind: 'shard',
          x: x + randRange(-18, 18),
          y: y + randRange(-18, 18),
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - randRange(55, 185),
          size: randRange(5.5, 14.5),
          angle: randRange(0, TWO_PI),
          omega: randRange(-20, 20),
          color: shardPalette[i % shardPalette.length],
          stroke: (i % 4 === 0) ? '#3b7c96' : '#245269',
          glintEdge: true,
          gravity: 840,
          drag: 0.992,
          age: 0,
          life: randRange(0.55, 1.2)
        });
      }

      // 冰白 / 青蓝高光闪片（晶莹闪烁，与木板彻底拉开质感）
      var glintCount = Math.round(randRange(10, 14));
      for (var g = 0; g < glintCount; g++) {
        var ga = randRange(0, TWO_PI);
        var gsp = randRange(160, 480);
        var isIceWhite = (g % 2 === 0);
        pushParticle({
          kind: 'glint',
          x: x + randRange(-16, 16),
          y: y + randRange(-16, 16),
          vx: Math.cos(ga) * gsp,
          vy: Math.sin(ga) * gsp - randRange(60, 190),
          size: randRange(4.5, 9.5),
          angle: randRange(0, TWO_PI),
          omega: randRange(-14, 14),
          color: isIceWhite ? '#ffffff' : '#7ae9ff',
          stroke: isIceWhite ? '#b8f3ff' : '#ffffff',
          twinkle: randRange(22, 36),
          phase: randRange(0, TWO_PI),
          gravity: 520,
          drag: 0.965,
          age: 0,
          life: randRange(0.35, 0.78)
        });
      }
    }

    function spawnWoodSplinters(x, y, count) {
      var n = (typeof count === 'number' && count > 0) ? count : 18;
      var woodPalette = ['#c69052', '#a86e37', '#8a5526', '#72431c'];
      // 棕色长条木刺：偏低沉弹飞速度 + 稍重下坠感
      for (var i = 0; i < n; i++) {
        var a = randRange(0, TWO_PI);
        var sp = randRange(45, 205);
        pushParticle({
          kind: 'splinter',
          pointed: true,
          x: x + randRange(-16, 16),
          y: y + randRange(-16, 16),
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - randRange(22, 92),
          size: randRange(13, 26),
          thickness: randRange(2.4, 4.4),
          angle: randRange(0, TWO_PI),
          omega: randRange(-10, 10),
          color: woodPalette[i % woodPalette.length],
          stroke: '#3a220e',
          gravity: 1120,
          drag: 0.975,
          age: 0,
          life: randRange(0.55, 1.05)
        });
      }

      // 暖棕色木屑尘烟（低速扩散，柔和粉尘感）
      var dustPalette = ['#c99c6b', '#b38452', '#996d40'];
      for (var d = 0; d < 8; d++) {
        var da = randRange(0, TWO_PI);
        var dsp = randRange(22, 95);
        pushParticle({
          kind: 'cloud',
          x: x + randRange(-14, 14),
          y: y + randRange(-14, 14),
          vx: Math.cos(da) * dsp,
          vy: Math.sin(da) * dsp - randRange(10, 42),
          size: randRange(9, 17),
          grow: randRange(24, 38),
          alphaScale: randRange(0.42, 0.54),
          color: dustPalette[d % dustPalette.length],
          stroke: null,
          gravity: -18,
          drag: 0.92,
          age: 0,
          life: randRange(0.48, 0.86)
        });
      }
    }

    function spawnImpactSparks(x, y, force, sharp, colorOverride) {
      var n = clamp(Math.round(force / 48), 5, 18);
      for (var i = 0; i < n; i++) {
        var a = randRange(0, TWO_PI);
        var sp = randRange(70, 260 + force * 0.45);
        pushParticle({
          kind: sharp ? 'spark' : 'dust',
          x: x,
          y: y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 45,
          size: sharp ? randRange(4, 9) : randRange(3, 8),
          angle: a,
          omega: randRange(-8, 8),
          color: colorOverride || (sharp ? INK.redBright : (i % 2 === 0 ? INK.yellowBright : INK.white)),
          stroke: INK.black,
          gravity: sharp ? 620 : 380,
          age: 0,
          life: randRange(0.24, 0.52)
        });
      }
    }

    function spawnExplosionFX(x, y, radius) {
      var rad = radius || 240;
      pushShockwave({
        x: x,
        y: y,
        r: 14,
        maxR: rad * 1.05,
        color: INK.redBright,
        lineWidth: 6.5,
        age: 0,
        life: 0.36
      });
      pushShockwave({
        x: x,
        y: y,
        r: 10,
        maxR: rad * 0.72,
        color: INK.yellowBright,
        lineWidth: 4.0,
        age: 0,
        life: 0.24
      });
      // 轻量空心冲击环 + 细利火星短线（已在 spawnComicBurst 内缩减 40% 半径与 0.22s 时长）
      spawnComicBurst(x, y, Math.min(92, rad * 0.36), INK.redBright, INK.yellowBright, 14);

      // 爆炸烟云改为半透明扩散圈：中心迅速镂空，绝不盖成一团不透明死黄
      for (var rIdx = 0; rIdx < 3; rIdx++) {
        pushParticle({
          kind: 'smoke_ring',
          x: x + randRange(-8, 8),
          y: y + randRange(-8, 8),
          vx: randRange(-24, 24),
          vy: randRange(-38, -14),
          size: 16 + rIdx * 10,
          grow: 220 + rIdx * 75,
          lineWidth: 16 - rIdx * 3.5,
          color: rIdx === 0 ? 'rgba(255, 138, 42, 0.36)' : (rIdx === 1 ? 'rgba(76, 84, 96, 0.34)' : 'rgba(42, 47, 56, 0.26)'),
          stroke: rIdx === 0 ? 'rgba(229, 57, 53, 0.32)' : 'rgba(20, 24, 30, 0.22)',
          gravity: -40,
          drag: 0.94,
          age: 0,
          life: 0.34 + rIdx * 0.12
        });
      }

      // 外围半透明轻烟圈（从中心外扩，保留核心透明透出被炸飞的人影）
      for (var i = 0; i < 12; i++) {
        var a = (i * TWO_PI) / 12 + randRange(-0.22, 0.22);
        var sp = randRange(150, 340);
        var isWarm = i % 3 === 0;
        pushParticle({
          kind: 'cloud',
          hollow: true,
          x: x + Math.cos(a) * randRange(24, 42),
          y: y + Math.sin(a) * randRange(24, 42),
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - randRange(30, 95),
          size: randRange(12, 20),
          grow: 46,
          lineWidth: isWarm ? 6.5 : 8.5,
          alphaScale: isWarm ? 0.36 : 0.32,
          color: isWarm ? INK.orange : (i % 2 === 0 ? '#3a414c' : '#656e7c'),
          stroke: null,
          gravity: -95,
          drag: 0.93,
          age: 0,
          life: isWarm ? randRange(0.24, 0.42) : randRange(0.45, 0.78)
        });
      }

      // 锐利向外放射爆炸火星短线
      for (var k = 0; k < 14; k++) {
        var sa = randRange(0, TWO_PI);
        var ssp = randRange(240, 620);
        pushParticle({
          kind: 'spark',
          x: x + Math.cos(sa) * 14,
          y: y + Math.sin(sa) * 14,
          vx: Math.cos(sa) * ssp,
          vy: Math.sin(sa) * ssp - 80,
          size: randRange(7, 14),
          angle: sa,
          omega: 0,
          color: k % 3 === 0 ? INK.yellowBright : (k % 2 === 0 ? INK.redBright : INK.orange),
          gravity: 540,
          drag: 0.96,
          age: 0,
          life: randRange(0.18, 0.34)
        });
      }

      for (var j = 0; j < 12; j++) {
        var fa = randRange(0, TWO_PI);
        var fsp = randRange(180, 560);
        pushParticle({
          kind: 'splinter',
          x: x,
          y: y,
          vx: Math.cos(fa) * fsp,
          vy: Math.sin(fa) * fsp - 160,
          size: randRange(6, 12),
          angle: randRange(0, TWO_PI),
          omega: randRange(-18, 18),
          color: j % 2 === 0 ? INK.black : INK.orange,
          stroke: INK.black,
          gravity: 1020,
          age: 0,
          life: randRange(0.50, 1.05)
        });
      }

      triggerShake(18, 0.42);
      triggerImpactLines(0.92, 0.34, x, y);
      screenFlash.alpha = 0.28;
      screenFlash.color = '#fff4cc';
    }

    function normalizeShoeSide(side) {
      if (side === 'L' || side === 'left' || side === 'l') return 'L';
      if (side === 'R' || side === 'right' || side === 'r') return 'R';
      if (side === 'both' || side === 'BOTH' || side === 'LR' || side === 'RL') return 'both';
      return 'R';
    }

    function mergeShoeLost(a, b) {
      var hasL = (a === 'L' || a === 'both' || b === 'L' || b === 'both');
      var hasR = (a === 'R' || a === 'both' || a === true || b === 'R' || b === 'both' || b === true);
      if (hasL && hasR) return 'both';
      if (hasL) return 'L';
      if (hasR) return 'R';
      return false;
    }

    function launchFlyingShoe(world, side, ev) {
      var reqSide = normalizeShoeSide(side);
      var lostL = (state.shoeLost === 'L' || state.shoeLost === 'both');
      var lostR = (state.shoeLost === 'R' || state.shoeLost === 'both' || state.shoeLost === true);
      var sidesToLaunch = [];
      if ((reqSide === 'L' || reqSide === 'both') && !lostL) {
        sidesToLaunch.push('L');
        lostL = true;
      }
      if ((reqSide === 'R' || reqSide === 'both') && !lostR) {
        sidesToLaunch.push('R');
        lostR = true;
      }
      if (!sidesToLaunch.length) return;

      state.shoeLost = (lostL && lostR) ? 'both' : (lostL ? 'L' : 'R');

      var activeWorld = world || state.lastWorld;
      var rider = activeWorld && activeWorld.rider ? activeWorld.rider : null;
      var nodes = rider && rider.nodes ? rider.nodes : null;
      var rc = rider ? getRiderCenter(rider) : { x: 0, y: 0, vx: 0, vy: 0 };
      var evHasPos = ev && typeof ev.x === 'number' && typeof ev.y === 'number';
      var isDual = sidesToLaunch.length === 2;

      for (var i = 0; i < sidesToLaunch.length; i++) {
        var s = sidesToLaunch[i];
        var foot = nodes ? (s === 'L' ? (nodes.footL || nodes.kneeL) : (nodes.footR || nodes.kneeR)) : null;
        var dirSign = (s === 'L') ? -1 : 1;
        var sx = foot ? foot.x : (evHasPos ? (ev.x + (isDual ? dirSign * 10 : 0)) : (rc.x + dirSign * 8));
        var sy = foot ? foot.y : (evHasPos ? ev.y : (rc.y + 12));
        var baseVx = (foot && typeof foot.vx === 'number')
          ? foot.vx
          : ((ev && typeof ev.vx === 'number') ? ev.vx : (rc.vx || 0));
        var baseVy = (foot && typeof foot.vy === 'number')
          ? foot.vy
          : ((ev && typeof ev.vy === 'number') ? ev.vy : (rc.vy || 0));
        var spreadVx = isDual ? dirSign * randRange(120, 240) : randRange(-180, 220);
        var kickVy = isDual ? randRange(260, 410) : randRange(240, 380);
        var spin = isDual ? dirSign * randRange(11, 19) : randRange(-17, 17);

        flyingShoes.push({
          side: s,
          x: sx,
          y: sy,
          vx: baseVx * 0.7 + spreadVx,
          vy: baseVy * 0.5 - kickVy,
          angle: randRange(0, TWO_PI),
          omega: spin,
          color: s === 'L' ? INK.red : INK.redBright,
          soleColor: s === 'L' ? '#f2f4f7' : INK.white,
          age: 0,
          life: 3.5
        });
      }
    }

    function emitEventFX(ev, world, scoreHint) {
      if (!ev || !ev.type) return;
      var activeWorld = world || state.lastWorld;
      var rc = activeWorld && activeWorld.rider ? getRiderCenter(activeWorld.rider) : { x: 0, y: 0 };
      var x = typeof ev.x === 'number' ? ev.x : rc.x;
      var y = typeof ev.y === 'number' ? ev.y : rc.y;

      switch (ev.type) {
        case 'hit': {
          var force = ev.force || ev.speed || 150;
          var isSharp = Boolean(ev.sharp);
          var isHeavy = force >= 310 || isSharp;
          spawnImpactSparks(x, y, force, isSharp);
          if (isHeavy) {
            spawnComicBurst(x, y, clamp(force * 0.085, 22, 54), isSharp ? INK.redBright : INK.yellowBright, INK.white, isSharp ? 12 : 9);
            pushShockwave({
              x: x,
              y: y,
              r: 6,
              maxR: clamp(force * 0.16, 36, 95),
              color: isSharp ? INK.redBright : INK.black,
              lineWidth: 3.5,
              age: 0,
              life: 0.24
            });
            triggerShake(clamp(force * 0.022, 4, 13), 0.20);
            if (force >= 360 || isSharp) {
              state.xrayFlash = Math.max(state.xrayFlash, 0.22);
              triggerImpactLines(0.55, 0.18, x, y);
            }
          }
          state.faceMode = 'pain';
          state.faceTimer = 0.55;
          if (scoreHint) {
            addFloatingText(x, y - 16, scoreHint, isSharp ? 'sharp' : 'normal');
          }
          break;
        }

        case 'shoe_lost': {
          launchFlyingShoe(activeWorld, ev.side || 'R', ev);
          if (scoreHint) {
            addFloatingText(x, y - 18, scoreHint, 'normal');
          }
          break;
        }

        case 'breakable_shatter': {
          if (ev.material === 'wood') {
            spawnWoodSplinters(x, y, 18);
            pushShockwave({
              x: x,
              y: y,
              r: 8,
              maxR: 54,
              color: '#9a6a3a',
              lineWidth: 3.0,
              alphaScale: 0.72,
              age: 0,
              life: 0.22
            });
            triggerShake(6, 0.16);
          } else {
            spawnGlassShards(x, y, Math.round(randRange(28, 34)));
            // 更亮的纯白主冲击圈 + 冰青蓝次冲击圈
            pushShockwave({
              x: x,
              y: y,
              r: 10,
              maxR: 88,
              color: '#ffffff',
              lineWidth: 5.2,
              alphaScale: 1.0,
              age: 0,
              life: 0.25
            });
            pushShockwave({
              x: x,
              y: y,
              r: 7,
              maxR: 62,
              color: '#8ce8ff',
              lineWidth: 2.8,
              alphaScale: 0.92,
              age: 0,
              life: 0.20
            });
            triggerShake(7.5, 0.18);
          }
          if (scoreHint) {
            addFloatingText(x, y - 20, scoreHint, 'normal');
          }
          break;
        }

        case 'bike_hit_rider': {
          spawnComicBurst(x, y, 48, INK.yellowBright, INK.redBright, 12);
          spawnImpactSparks(x, y, 360, false, INK.yellowBright);
          pushShockwave({
            x: x,
            y: y,
            r: 8,
            maxR: 96,
            color: INK.yellowBright,
            lineWidth: 5,
            age: 0,
            life: 0.30
          });
          state.xrayFlash = Math.max(state.xrayFlash, 0.28);
          state.faceMode = 'pain';
          state.faceTimer = 0.8;
          triggerShake(13, 0.28);
          triggerImpactLines(0.75, 0.24, x, y);
          if (scoreHint) {
            addFloatingText(x, y - 28, scoreHint, 'bike');
          }
          break;
        }

        case 'movable_hit_rider': {
          spawnComicBurst(x, y, 40, INK.orange, INK.white, 10);
          spawnImpactSparks(x, y, 280, false, INK.orange);
          pushShockwave({
            x: x,
            y: y,
            r: 6,
            maxR: 78,
            color: INK.orange,
            lineWidth: 4,
            age: 0,
            life: 0.26
          });
          state.faceMode = 'pain';
          state.faceTimer = 0.65;
          triggerShake(9, 0.22);
          if (scoreHint) {
            addFloatingText(x, y - 24, scoreHint, 'chain');
          }
          break;
        }

        case 'explosion': {
          spawnExplosionFX(x, y, ev.radius || 240);
          state.faceMode = 'charred';
          state.faceTimer = 3.0;
          state.xrayFlash = Math.max(state.xrayFlash, 0.32);
          if (scoreHint) {
            addFloatingText(x, y - 34, scoreHint, 'explosion');
          }
          break;
        }

        case 'auto_eject_overload': {
          spawnComicBurst(x, y, 42, INK.redBright, INK.yellowBright, 11);
          pushShockwave({
            x: x,
            y: y,
            r: 8,
            maxR: 84,
            color: INK.redBright,
            lineWidth: 4,
            age: 0,
            life: 0.28
          });
          triggerShake(10, 0.24);
          triggerImpactLines(0.65, 0.22, x, y);
          break;
        }

        case 'perfect_eject': {
          spawnComicBurst(x, y, 36, INK.yellowBright, INK.white, 10);
          pushShockwave({
            x: x,
            y: y,
            r: 10,
            maxR: 90,
            color: INK.yellowBright,
            lineWidth: 4.5,
            age: 0,
            life: 0.28
          });
          triggerShake(5, 0.14);
          break;
        }

        case 'eject': {
          if (!ev.perfect && !ev.overload) {
            pushShockwave({
              x: x,
              y: y,
              r: 6,
              maxR: 54,
              color: INK.white,
              lineWidth: 3,
              age: 0,
              life: 0.20
            });
          }
          break;
        }

        case 'cylinder_hiss': {
          break;
        }

        case 'bike_damage': {
          spawnImpactSparks(x, y, 190, false, INK.yellowBright);
          if (ev.damage > 20) triggerShake(5, 0.12);
          break;
        }

        case 'twitch': {
          pushShockwave({
            x: x,
            y: y,
            r: 4,
            maxR: 34,
            color: INK.yellow,
            lineWidth: 2.5,
            age: 0,
            life: 0.18
          });
          break;
        }

        case 'trampoline_bounce': {
          // 严禁在此调用 pushHitFeed 防止重复播报
          var bounceForce = ev.force || ev.speed || 220;
          pushShockwave({
            x: x,
            y: y,
            r: 8,
            maxR: clamp(bounceForce * 0.24, 54, 94),
            color: INK.yellowBright,
            lineWidth: 4.0,
            alphaScale: 0.92,
            age: 0,
            life: 0.24
          });
          pushShockwave({
            x: x,
            y: y,
            r: 5,
            maxR: clamp(bounceForce * 0.16, 36, 64),
            color: INK.white,
            lineWidth: 2.4,
            alphaScale: 0.90,
            age: 0,
            life: 0.18
          });
          spawnImpactSparks(x, y, clamp(bounceForce * 0.55, 110, 190), true, INK.yellowBright);
          for (var tb = 0; tb < 4; tb++) {
            var tba = -HALF_PI + randRange(-1.05, 1.05);
            var tbsp = randRange(120, 260);
            pushParticle({
              kind: 'spark',
              x: x + randRange(-10, 10),
              y: y,
              vx: Math.cos(tba) * tbsp,
              vy: Math.sin(tba) * tbsp - 35,
              size: randRange(4.5, 8.5),
              angle: tba,
              omega: 0,
              color: tb % 2 === 0 ? INK.white : INK.yellowBright,
              stroke: INK.black,
              gravity: 540,
              drag: 0.96,
              age: 0,
              life: randRange(0.18, 0.34)
            });
          }
          triggerShake(clamp(bounceForce * 0.015, 3.2, 5.4), 0.12);
          break;
        }

        case 'highlight': {
          var hlKey = String(ev.kind || ev.id || ev.key || ev.highlight || '').toLowerCase();
          var rawTier = ev.tier ? String(ev.tier).toUpperCase() : '';
          if (rawTier !== 'T0' && rawTier !== 'T1' && rawTier !== 'T2') {
            var hlMeta = global.TCConfig && global.TCConfig.HIGHLIGHTS && global.TCConfig.HIGHLIGHTS.META
              ? global.TCConfig.HIGHLIGHTS.META[hlKey]
              : null;
            if (hlMeta && hlMeta.tier) {
              rawTier = String(hlMeta.tier).toUpperCase();
            } else if (hlKey === 'aerial_fireworks' || hlKey === 'double_crush' || hlKey === 'midair_reunion') {
              rawTier = 'T0';
            } else if (hlKey === 'revive_ambush') {
              rawTier = 'T1';
            } else {
              rawTier = 'T2';
            }
          }

          if (rawTier === 'T0') {
            // T0（aerial_fireworks / double_crush / midair_reunion）：强漫画星芒 + 红金双层冲击波 + 强震屏 + 短时速度线 + xrayFlash 闪烁 + 高对比轻闪屏
            spawnComicBurst(x, y, 88, INK.redBright, INK.yellowBright, 14);
            spawnComicBurst(x, y, 56, INK.yellowBright, INK.white, 10);
            pushShockwave({
              x: x,
              y: y,
              r: 12,
              maxR: 168,
              color: INK.redBright,
              lineWidth: 6.0,
              alphaScale: 0.95,
              age: 0,
              life: 0.36
            });
            pushShockwave({
              x: x,
              y: y,
              r: 8,
              maxR: 118,
              color: INK.yellowBright,
              lineWidth: 4.2,
              alphaScale: 0.95,
              age: 0,
              life: 0.26
            });
            spawnImpactSparks(x, y, 420, true, INK.yellowBright);
            spawnImpactSparks(x, y, 260, true, INK.redBright);
            triggerShake(16, 0.34);
            triggerImpactLines(0.90, 0.28, x, y);
            state.xrayFlash = Math.max(state.xrayFlash, 0.30);
            screenFlash.alpha = Math.max(screenFlash.alpha, 0.24);
            screenFlash.color = '#fff8dc';
            if (state.faceMode !== 'charred') {
              state.faceMode = 'pain';
              state.faceTimer = Math.max(state.faceTimer, 0.75);
            }
            if (scoreHint) {
              addFloatingText(x, y - 30, scoreHint, 't0');
            }
          } else if (rawTier === 'T1') {
            // T1（revive_ambush 等）：橙金冲击波 + 漫画星芒 + 中等震屏 + xrayFlash
            spawnComicBurst(x, y, 60, INK.orange, INK.yellowBright, 12);
            pushShockwave({
              x: x,
              y: y,
              r: 10,
              maxR: 122,
              color: INK.orange,
              lineWidth: 4.8,
              alphaScale: 0.92,
              age: 0,
              life: 0.30
            });
            pushShockwave({
              x: x,
              y: y,
              r: 7,
              maxR: 84,
              color: INK.yellowBright,
              lineWidth: 3.2,
              alphaScale: 0.90,
              age: 0,
              life: 0.22
            });
            spawnImpactSparks(x, y, 300, true, INK.yellowBright);
            triggerShake(10.5, 0.24);
            state.xrayFlash = Math.max(state.xrayFlash, 0.24);
            if (state.faceMode !== 'charred') {
              state.faceMode = 'pain';
              state.faceTimer = Math.max(state.faceTimer, 0.60);
            }
            if (scoreHint) {
              addFloatingText(x, y - 26, scoreHint, 't1');
            }
          } else {
            // T2（multi_spin_slam / pinball_bounce / glass_chain）：黄白或冰青简洁冲击波 + 火花 + 轻震屏
            var isIceCyan = hlKey === 'glass_chain';
            pushShockwave({
              x: x,
              y: y,
              r: 8,
              maxR: 86,
              color: isIceCyan ? '#7ae9ff' : INK.yellowBright,
              lineWidth: 3.8,
              alphaScale: 0.90,
              age: 0,
              life: 0.24
            });
            pushShockwave({
              x: x,
              y: y,
              r: 6,
              maxR: 58,
              color: INK.white,
              lineWidth: 2.2,
              alphaScale: 0.85,
              age: 0,
              life: 0.18
            });
            spawnImpactSparks(x, y, 260, true, isIceCyan ? '#8ce8ff' : INK.yellowBright);
            spawnImpactSparks(x, y, 180, true, INK.white);
            triggerShake(6.5, 0.16);
            if (scoreHint) {
              addFloatingText(x, y - 22, scoreHint, 't2');
            }
          }
          break;
        }
      }
    }

    function handleEvents(events, scoreHints) {
      if (!events || !events.length) return;
      for (var i = 0; i < events.length; i++) {
        var hint = scoreHints && scoreHints[i] ? scoreHints[i] : null;
        emitEventFX(events[i], null, hint);
      }
    }

    function resolveSlowMoTarget(src) {
      var active = false;
      if (src && typeof src === 'object') {
        if (typeof src.slowMoRatio === 'number' && src.slowMoRatio > 0) {
          active = true;
        } else if (src.slowMo === true || src.slowMoActive === true) {
          active = true;
        } else if (typeof src.timeScale === 'number' && src.timeScale > 0 && src.timeScale < 0.5) {
          active = true;
        }
      }
      if (state.manualSlowMoTimer > 0) {
        active = true;
      }
      return active ? 1 : 0;
    }

    function triggerSlowMo(duration, scale) {
      var dur = (typeof duration === 'number' && duration > 0) ? duration : 0.38;
      state.manualSlowMoTimer = Math.max(state.manualSlowMoTimer, dur);
      state.manualSlowMoScale = (typeof scale === 'number' && scale > 0) ? scale : 0.25;
    }

    // ---- 动态喜剧镜头跟踪（自动拉远兼容人车同框 & 连锁物体 + 慢动作聚焦火柴人）----
    function updateCamera(dt, world) {
      if (!world) return;
      var bike = world.bike;
      var rider = world.rider;
      var bounds = world.bounds || { width: 3200, height: 2200 };
      var slowVis = clamp(state.slowMoVisual || 0, 0, 1);

      var focusX = bike ? bike.x : 200;
      var focusY = bike ? bike.y : 360;
      var targetZoom = 0.94;

      if (rider && !rider.seated) {
        var rc = getRiderCenter(rider);
        var rx = rc.x;
        var ry = rc.y;
        var rvx = rc.vx || 0;
        var rvy = rc.vy || 0;
        var rSpeed = rc.speed || hypot(rvx, rvy);

        // 飞行速度前瞻（慢动作期间收束前瞻偏移，中心锁定火柴人）
        var leadScale = 1 - slowVis * 0.65;
        focusX = rx + clamp(rvx * 0.24, -150, 210) * leadScale;
        focusY = ry + clamp(rvy * 0.18, -100, 140) * leadScale;

        // 依据飞行速度基础拉远
        var speedZoom = 0.96 - clamp((rSpeed - 140) / 920, 0, 0.30);
        targetZoom = speedZoom;

        // 喜剧同框检测：失控摩托或高速滚动物在附近时，拉远镜头并略偏中心把它们装进画面
        var minX = rx - 140;
        var maxX = rx + 140;
        var minY = ry - 110;
        var maxY = ry + 110;
        var hasCoStar = false;

        if (bike && !bike.exploded) {
          var bDist = hypot(bike.x - rx, bike.y - ry);
          if (bDist < 760) {
            hasCoStar = true;
            minX = Math.min(minX, bike.x - 70);
            maxX = Math.max(maxX, bike.x + 70);
            minY = Math.min(minY, bike.y - 60);
            maxY = Math.max(maxY, bike.y + 60);
            var bikeWeight = clamp(1 - bDist / 780, 0.08, 0.28) * (1 - slowVis * 0.72);
            focusX = lerp(focusX, (rx + bike.x) * 0.5, bikeWeight);
            focusY = lerp(focusY, (ry + bike.y) * 0.5, bikeWeight);
          }
        }

        if (world.movables && world.movables.length) {
          for (var i = 0; i < world.movables.length; i++) {
            var m = world.movables[i];
            if (m.removed || m.exploded) continue;
            var mSpeed = hypot(m.vx || 0, m.vy || 0);
            if (mSpeed > 115 || m.hissing) {
              var mDist = hypot(m.x - rx, m.y - ry);
              if (mDist < 540) {
                hasCoStar = true;
                minX = Math.min(minX, m.x - 50);
                maxX = Math.max(maxX, m.x + 50);
                minY = Math.min(minY, m.y - 50);
                maxY = Math.max(maxY, m.y + 50);
              }
            }
          }
        }

        if (hasCoStar) {
          var spanW = Math.max(320, maxX - minX + 160);
          var spanH = Math.max(220, maxY - minY + 130);
          var fitZoom = Math.min(logicalW / spanW, logicalH / spanH);
          var blendedFitZoom = lerp(fitZoom, Math.max(fitZoom, targetZoom), slowVis * 0.65);
          targetZoom = Math.min(targetZoom, blendedFitZoom);
        }

        if (slowVis > 0.001) {
          focusX = lerp(focusX, rx, slowVis * 0.72);
          focusY = lerp(focusY, ry, slowVis * 0.72);
        }
      } else if (bike) {
        var bSpeed = hypot(bike.vx || 0, bike.vy || 0);
        var leadBase = ((logicalW < logicalH) ? 118 : 150) * (1 - slowVis * 0.65);
        focusX = bike.x + leadBase + clamp((bike.vx || 0) * 0.24, -40, 175) * (1 - slowVis * 0.65);
        focusY = bike.y - 24 + clamp((bike.vy || 0) * 0.12, -55, 75) * (1 - slowVis * 0.65);
        targetZoom = 0.98 - clamp(bSpeed / 1850, 0, 0.22);
        if (bike.isCharging) {
          targetZoom += clamp((bike.chargeRatio || 0) * 0.06, 0, 0.06);
        }
        if (slowVis > 0.001) {
          focusX = lerp(focusX, bike.x, slowVis * 0.7);
          focusY = lerp(focusY, bike.y - 20, slowVis * 0.7);
        }
      }

      // 动态宽高比视野补偿：竖屏窄屏与横屏矮屏自动拉远视野，保证始终看清前方起跳坡与机关
      var aspect = logicalW / Math.max(1, logicalH);
      var aspectScale = 1.0;
      if (aspect < 1.35) {
        aspectScale = clamp(0.46 + (aspect / 1.35) * 0.54, 0.56, 1.0);
      }
      var heightScale = logicalH < 460 ? clamp(logicalH / 470, 0.76, 1.0) : 1.0;
      var viewScale = Math.min(aspectScale, heightScale);
      targetZoom *= viewScale;

      // 慢动作平滑微拉近 +12% 聚焦火柴人
      var slowZoomMult = 1 + SLOWMO_ZOOM_BOOST * slowVis;
      targetZoom *= slowZoomMult;

      var dynamicZoomMin = aspect < 1.0 ? 0.42 : (logicalH < 460 ? 0.48 : ZOOM_MIN);
      var dynamicZoomMax = ZOOM_MAX * slowZoomMult;
      targetZoom = clamp(targetZoom, dynamicZoomMin, dynamicZoomMax);

      var halfViewW = (logicalW * 0.5) / targetZoom;
      var halfViewH = (logicalH * 0.5) / targetZoom;
      var minCamX = Math.min(halfViewW - 80, bounds.width * 0.5);
      var maxCamX = Math.max(minCamX, bounds.width - halfViewW + 120);
      var maxCamY = Math.max(halfViewH, bounds.height - halfViewH + 140);

      focusX = clamp(focusX, minCamX, maxCamX);
      focusY = clamp(focusY, -460, maxCamY);

      camera.targetX = focusX;
      camera.targetY = focusY;
      camera.targetZoom = targetZoom;

      if (!camera.initialized) {
        camera.x = focusX;
        camera.y = focusY;
        camera.zoom = targetZoom;
        camera.initialized = true;
      } else {
        var posSmooth = 1 - Math.exp(-7.5 * dt);
        var zoomSmooth = 1 - Math.exp(-6.2 * dt);
        camera.x = lerp(camera.x, camera.targetX, posSmooth);
        camera.y = lerp(camera.y, camera.targetY, posSmooth);
        camera.zoom = lerp(camera.zoom, camera.targetZoom, zoomSmooth);
      }
    }

    function updateContinuousEmitters(dt, world) {
      if (!world) return;
      var bike = world.bike;

      // 摩托冒烟（< 55 HP）与着火（< 25 HP）
      if (bike && !bike.exploded) {
        var hp = typeof bike.hp === 'number' ? bike.hp : 100;
        if (hp < 55) {
          state.smokeAcc += dt * (hp < 25 ? 24 : 13);
          while (state.smokeAcc >= 1) {
            state.smokeAcc -= 1;
            var cos = Math.cos(bike.angle || 0);
            var sin = Math.sin(bike.angle || 0);
            var ex = bike.x + 8 * cos - (-10) * sin;
            var ey = bike.y + 8 * sin + (-10) * cos;
            pushParticle({
              kind: 'cloud',
              x: ex + randRange(-6, 6),
              y: ey + randRange(-6, 6),
              vx: (bike.vx || 0) * 0.15 + randRange(-25, 25),
              vy: randRange(-95, -45),
              size: randRange(7, 14),
              grow: 18,
              color: hp < 25 ? '#23272e' : '#58606d',
              stroke: 'rgba(17, 19, 23, 0.35)',
              gravity: -40,
              drag: 0.96,
              age: 0,
              life: randRange(0.45, 0.85)
            });
          }
        }
        if (hp < 25) {
          state.fireAcc += dt * 26;
          while (state.fireAcc >= 1) {
            state.fireAcc -= 1;
            var fc = Math.cos(bike.angle || 0);
            var fs = Math.sin(bike.angle || 0);
            var fx = bike.x + 6 * fc - (-8) * fs;
            var fy = bike.y + 6 * fs + (-8) * fc;
            pushParticle({
              kind: 'cloud',
              x: fx + randRange(-8, 8),
              y: fy + randRange(-6, 6),
              vx: (bike.vx || 0) * 0.2 + randRange(-35, 35),
              vy: randRange(-140, -70),
              size: randRange(6, 12),
              grow: -6,
              color: Math.random() < 0.45 ? INK.yellowBright : INK.red,
              stroke: INK.black,
              gravity: -80,
              drag: 0.95,
              age: 0,
              life: randRange(0.18, 0.36)
            });
          }
        }
      }

      // 气罐嘶嘶喷气粒子
      if (world.movables && world.movables.length) {
        state.hissAcc += dt * 32;
        var emitCount = Math.floor(state.hissAcc);
        if (emitCount > 0) {
          state.hissAcc -= emitCount;
          for (var i = 0; i < world.movables.length; i++) {
            var m = world.movables[i];
            if (m.removed || m.exploded || !m.hissing) continue;
            for (var c = 0; c < Math.min(2, emitCount); c++) {
              var jetA = (m.angle || 0) + HALF_PI;
              pushParticle({
                kind: 'cloud',
                x: m.x + Math.sin(m.angle || 0) * 18,
                y: m.y - Math.cos(m.angle || 0) * 18,
                vx: Math.cos(jetA) * randRange(90, 180) + randRange(-40, 40),
                vy: Math.sin(jetA) * randRange(90, 180) - 50,
                size: randRange(5, 10),
                grow: 16,
                color: Math.random() < 0.35 ? INK.yellowBright : '#f0f4f8',
                stroke: 'rgba(17, 19, 23, 0.25)',
                gravity: -60,
                drag: 0.94,
                age: 0,
                life: randRange(0.18, 0.38)
              });
            }
          }
        }
      }
    }

    function update(dt, world, events) {
      var stepDt = clamp(dt || 0, 0, 0.08);
      if (world) {
        state.lastWorld = world;
      }
      state.time += stepDt;

      var evList = Array.isArray(events)
        ? events
        : (events && Array.isArray(events.events) ? events.events : null);
      if (evList && evList.length) {
        for (var e = 0; e < evList.length; e++) {
          emitEventFX(evList[e], world, null);
        }
      }

      var rawRealDt = (events && typeof events.realDt === 'number' && events.realDt > 0)
        ? clamp(events.realDt, 0, 0.08)
        : 0;
      if (state.manualSlowMoTimer > 0) {
        var timerDecay = rawRealDt > 0 ? rawRealDt : Math.max(stepDt, 1 / 60);
        state.manualSlowMoTimer = Math.max(0, state.manualSlowMoTimer - timerDecay);
      }

      var slowTarget = resolveSlowMoTarget(events);
      var camVisualDt = rawRealDt > 0
        ? rawRealDt
        : (slowTarget > 0 || state.slowMoVisual > 0.01 ? Math.max(stepDt, 1 / 60) : stepDt);
      var slowSmooth = 1 - Math.exp(-10.5 * camVisualDt);
      state.slowMoVisual = lerp(state.slowMoVisual, slowTarget, slowSmooth);
      if (slowTarget === 0 && state.slowMoVisual < 0.005) {
        state.slowMoVisual = 0;
      }

      if (state.xrayFlash > 0) state.xrayFlash = Math.max(0, state.xrayFlash - stepDt);
      if (state.faceTimer > 0) {
        state.faceTimer = Math.max(0, state.faceTimer - stepDt);
        if (state.faceTimer === 0) state.faceMode = null;
      }

      // 震屏衰减
      if (shake.timer > 0) {
        shake.timer = Math.max(0, shake.timer - stepDt);
        var sRatio = shake.duration > 0 ? (shake.timer / shake.duration) : 0;
        var mag = shake.intensity * sRatio;
        shake.ox = (Math.random() * 2 - 1) * mag;
        shake.oy = (Math.random() * 2 - 1) * mag;
        if (shake.timer === 0) {
          shake.intensity = 0;
          shake.ox = 0;
          shake.oy = 0;
        }
      }

      // 漫画冲击线衰减
      if (impactLines.timer > 0) {
        impactLines.timer = Math.max(0, impactLines.timer - stepDt);
        if (impactLines.timer === 0) impactLines.alpha = 0;
      }

      // 屏幕微闪衰减
      if (screenFlash.alpha > 0) {
        screenFlash.alpha = Math.max(0, screenFlash.alpha - stepDt * 2.4);
      }

      updateCamera(camVisualDt, world);
      updateContinuousEmitters(stepDt, world);

      // 更新粒子
      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.age += stepDt;
        if (p.age >= p.life) {
          particles.splice(i, 1);
          continue;
        }
        p.vy += (p.gravity || 0) * stepDt;
        if (p.drag) {
          var dFactor = Math.pow(p.drag, stepDt * 60);
          p.vx *= dFactor;
          p.vy *= dFactor;
        }
        p.x += p.vx * stepDt;
        p.y += p.vy * stepDt;
        if (p.omega) p.angle = (p.angle || 0) + p.omega * stepDt;
        if (p.grow) p.size = Math.max(1, p.size + p.grow * stepDt);
      }

      // 更新冲击波圈
      for (var s = shockwaves.length - 1; s >= 0; s--) {
        var sw = shockwaves[s];
        sw.age += stepDt;
        if (sw.age >= sw.life) {
          shockwaves.splice(s, 1);
          continue;
        }
        var prog = sw.age / sw.life;
        sw.r = lerp(8, sw.maxR, 1 - Math.pow(1 - prog, 2.5));
      }

      // 更新漫画星芒
      for (var c = comicBursts.length - 1; c >= 0; c--) {
        comicBursts[c].age += stepDt;
        if (comicBursts[c].age >= comicBursts[c].life) {
          comicBursts.splice(c, 1);
        }
      }

      // 更新空中浮动得分文字
      for (var f = floatingTexts.length - 1; f >= 0; f--) {
        var ft = floatingTexts[f];
        ft.age += stepDt;
        if (ft.age >= ft.life) {
          floatingTexts.splice(f, 1);
          continue;
        }
        ft.x += ft.vx * stepDt;
        ft.y += ft.vy * stepDt;
        ft.vy *= Math.pow(0.92, stepDt * 60);
      }

      // 更新飞脱球鞋
      for (var sh = flyingShoes.length - 1; sh >= 0; sh--) {
        var shoe = flyingShoes[sh];
        shoe.age += stepDt;
        if (shoe.age >= shoe.life) {
          flyingShoes.splice(sh, 1);
          continue;
        }
        shoe.vy += 980 * stepDt;
        shoe.x += shoe.vx * stepDt;
        shoe.y += shoe.vy * stepDt;
        shoe.angle += shoe.omega * stepDt;
      }

      // 更新高速轰飞漫画速度拖影轨迹（速度 > 520 px/s 时记录）
      for (var tr = riderTrail.length - 1; tr >= 0; tr--) {
        riderTrail[tr].age += stepDt;
        if (riderTrail[tr].age >= riderTrail[tr].life) {
          riderTrail.splice(tr, 1);
        }
      }
      if (world && world.rider && !world.rider.seated) {
        var trc = getRiderCenter(world.rider);
        var tSpeed = trc.speed || hypot(trc.vx || 0, trc.vy || 0);
        if (tSpeed > HIGH_SPEED_TRAIL_THRESHOLD) {
          var lastPt = riderTrail.length ? riderTrail[riderTrail.length - 1] : null;
          var distSq = lastPt
            ? ((trc.x - lastPt.x) * (trc.x - lastPt.x) + (trc.y - lastPt.y) * (trc.y - lastPt.y))
            : 999999;
          if (!lastPt || distSq >= 144 || lastPt.age >= 0.018) {
            riderTrail.push({
              x: trc.x,
              y: trc.y,
              vx: trc.vx || 0,
              vy: trc.vy || 0,
              speed: tSpeed,
              age: 0,
              life: 0.24
            });
            if (riderTrail.length > 14) {
              riderTrail.shift();
            }
          }
        }
      } else if (riderTrail.length) {
        riderTrail.length = 0;
      }
    }

    // ---- 高能轰飞极简淡灰/淡红漫画速度拖影（画在火柴人底层，cleanMode 拍立得跳过）----
    function drawRiderSpeedTrail(c, world, cleanMode) {
      if (cleanMode || !world || !world.rider || world.rider.seated) return;
      var rc = getRiderCenter(world.rider);
      var curSpeed = rc.speed || hypot(rc.vx || 0, rc.vy || 0);
      if (riderTrail.length < 2 && curSpeed <= HIGH_SPEED_TRAIL_THRESHOLD) return;

      c.save();
      c.lineCap = 'round';
      c.lineJoin = 'round';

      var isBlastHot = curSpeed > 720 || state.faceMode === 'charred';
      var offsets = [-11, 0, 11];
      var widths = [2.0, 2.7, 1.8];
      var colors = isBlastHot
        ? ['rgba(229, 57, 53, 0.36)', 'rgba(92, 100, 112, 0.30)', 'rgba(229, 57, 53, 0.28)']
        : ['rgba(229, 57, 53, 0.28)', 'rgba(92, 100, 112, 0.30)', 'rgba(116, 124, 136, 0.24)'];

      // 若轨迹点 >= 2，沿飞行弧线绘制 3 道平滑漫画速度线
      if (riderTrail.length >= 2) {
        var pts = riderTrail.slice();
        if (curSpeed > HIGH_SPEED_TRAIL_THRESHOLD) {
          var tailLast = pts[pts.length - 1];
          if (hypot(rc.x - tailLast.x, rc.y - tailLast.y) > 4) {
            pts.push({
              x: rc.x,
              y: rc.y,
              vx: rc.vx || 0,
              vy: rc.vy || 0,
              speed: curSpeed,
              age: 0,
              life: 0.24
            });
          }
        }

        // 将每条线末尾收在人物质心后方一小段，避免压住火柴人本体
        var nPts = pts.length;
        for (var l = 0; l < 3; l++) {
          var off = offsets[l];
          c.strokeStyle = colors[l];
          for (var i = 1; i < nPts; i++) {
            var p0 = pts[i - 1];
            var p1 = pts[i];
            var dx = p1.x - p0.x;
            var dy = p1.y - p0.y;
            var segLen = hypot(dx, dy);
            if (segLen < 1.5) continue;

            var ux = dx / segLen;
            var uy = dy / segLen;
            var nx = -uy;
            var ny = ux;

            var endX = p1.x;
            var endY = p1.y;
            if (i === nPts - 1 && segLen > 12) {
              endX = p1.x - ux * 12;
              endY = p1.y - uy * 12;
            }

            var fade0 = clamp(1 - p0.age / p0.life, 0, 1);
            var fade1 = clamp(1 - p1.age / p1.life, 0, 1);
            var ratio = i / (nPts - 1);
            var segAlpha = Math.min(fade0, fade1) * (0.25 + 0.75 * ratio);
            if (segAlpha <= 0.02) continue;

            c.globalAlpha = segAlpha;
            c.lineWidth = Math.max(0.8, widths[l] * (0.45 + 0.55 * ratio));
            c.beginPath();
            c.moveTo(p0.x + nx * off, p0.y + ny * off);
            c.lineTo(endX + nx * off, endY + ny * off);
            c.stroke();
          }
        }
      } else if (curSpeed > HIGH_SPEED_TRAIL_THRESHOLD) {
        // 首帧刚被轰飞时立即沿速度反方向拉出 3 道极简漫画速度拖线
        var invS = 1 / Math.max(1, curSpeed);
        var vxU = (rc.vx || 0) * invS;
        var vyU = (rc.vy || 0) * invS;
        var pnx = -vyU;
        var pny = vxU;
        var baseLen = clamp((curSpeed - HIGH_SPEED_TRAIL_THRESHOLD) * 0.14 + 40, 40, 102);

        for (var k = 0; k < 3; k++) {
          var kOff = offsets[k];
          var kLen = baseLen * (k === 1 ? 1.0 : 0.78);
          var sx = rc.x - vxU * 14 + pnx * kOff;
          var sy = rc.y - vyU * 14 + pny * kOff;
          var ex = sx - vxU * kLen;
          var ey = sy - vyU * kLen;
          c.globalAlpha = 0.85;
          c.strokeStyle = colors[k];
          c.lineWidth = widths[k];
          c.beginPath();
          c.moveTo(sx, sy);
          c.lineTo(ex, ey);
          c.stroke();
        }
      }

      c.restore();
    }

    // ---- 底层世界空间撞击特效（挪到火柴人图层之前绘制，绝不挡人）----
    function drawWorldVFXUnder(c, cleanMode) {
      if (!cleanMode) {
        // 1. 冲击波圈（纯空心环）
        for (var s = 0; s < shockwaves.length; s++) {
          var sw = shockwaves[s];
          var alpha = clamp(1 - sw.age / sw.life, 0, 1);
          var swAlphaScale = typeof sw.alphaScale === 'number' ? sw.alphaScale : 0.85;
          c.save();
          c.globalAlpha = clamp(alpha * swAlphaScale, 0, 1);
          c.strokeStyle = sw.color;
          c.lineWidth = Math.max(1.2, sw.lineWidth * alpha);
          c.beginPath();
          c.arc(sw.x, sw.y, sw.r, 0, TWO_PI);
          c.stroke();
          c.restore();
        }

        // 2. 轻量空心冲击圆环 + 向外放射细利火星短线（砍掉不透明黄白星芒团，中心完全留白透明）
        for (var b = 0; b < comicBursts.length; b++) {
          var cb = comicBursts[b];
          var prog = clamp(cb.age / cb.life, 0, 1);
          var easeOut = 1 - Math.pow(1 - prog, 2.2);
          var alphaB = clamp(1 - prog * prog, 0, 1);
          var ringR = lerp(cb.radius * 0.42, cb.radius * 1.18, easeOut);
          var rayStart = ringR * 0.86;
          var rayEnd = ringR * lerp(1.28, 1.62, easeOut);

          c.save();
          c.translate(cb.x, cb.y);
          c.rotate(cb.angle);
          c.lineCap = 'round';

          // 外层锐利空心冲击圆环（中心完全透明）
          c.globalAlpha = alphaB * 0.88;
          c.strokeStyle = cb.color;
          c.lineWidth = Math.max(1.4, (3.2 * (1 - prog * 0.55)));
          c.beginPath();
          c.arc(0, 0, ringR, 0, TWO_PI);
          c.stroke();

          // 内侧极细炭黑轮廓强调线（提升浅底辨识度，依然完全空心）
          if (prog < 0.72) {
            c.globalAlpha = alphaB * 0.45;
            c.strokeStyle = INK.black;
            c.lineWidth = 1.1;
            c.beginPath();
            c.arc(0, 0, Math.max(2, ringR - 2.2), 0, TWO_PI);
            c.stroke();
          }

          // 向外放射细利火星短线（不侵占圆环内部）
          var rays = cb.spikes || 10;
          for (var ri = 0; ri < rays; ri++) {
            var ra = (ri * TWO_PI) / rays;
            var isMain = (ri % 2 === 0);
            var r0 = rayStart + (isMain ? 0 : 2.5);
            var r1 = isMain ? rayEnd : lerp(rayStart, rayEnd, 0.68);
            var cosA = Math.cos(ra);
            var sinA = Math.sin(ra);

            c.globalAlpha = alphaB * (isMain ? 0.92 : 0.72);
            c.strokeStyle = isMain ? cb.color : cb.innerColor;
            c.lineWidth = isMain ? 2.1 : 1.4;
            c.beginPath();
            c.moveTo(cosA * r0, sinA * r0);
            c.lineTo(cosA * r1, sinA * r1);
            c.stroke();
          }
          c.restore();
        }
      }

      // 3. 粒子（拍立得纯净模式下仅保留少量火花/碎片，跳过烟云与烟环）
      var cleanSparkCount = 0;
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        if (cleanMode) {
          if (p.kind === 'cloud' || p.kind === 'smoke_ring') continue;
          if (cleanSparkCount >= 14) continue;
          cleanSparkCount++;
        }
        var t = clamp(p.age / p.life, 0, 1);
        var alphaP = clamp((1 - t * t) * (typeof p.alphaScale === 'number' ? p.alphaScale : 1), 0, 1);
        c.save();
        c.globalAlpha = alphaP;
        c.translate(p.x, p.y);
        if (p.angle) c.rotate(p.angle);

        if (p.kind === 'smoke_ring') {
          // 爆炸半透明扩散烟圈：中心完全镂空透出人影，圈壁随扩散迅速变薄淡出
          var ringW = Math.max(1.8, (p.lineWidth || 12) * (1 - t * 0.78));
          c.strokeStyle = p.color;
          c.lineWidth = ringW;
          c.beginPath();
          c.arc(0, 0, p.size, 0, TWO_PI);
          c.stroke();
          if (p.stroke && t < 0.75) {
            c.strokeStyle = p.stroke;
            c.lineWidth = 1.4;
            c.beginPath();
            c.arc(0, 0, p.size + ringW * 0.42, 0, TWO_PI);
            c.stroke();
          }
        } else if (p.kind === 'shard') {
          var sSz = p.size;
          c.beginPath();
          c.moveTo(-sSz * 0.55, -sSz * 0.24);
          c.lineTo(sSz * 0.58, -sSz * 0.08);
          c.lineTo(sSz * 0.08, sSz * 0.50);
          c.closePath();
          c.fillStyle = p.color;
          c.fill();
          if (p.glintEdge) {
            c.strokeStyle = 'rgba(255, 255, 255, 0.85)';
            c.lineWidth = 1.0;
            c.beginPath();
            c.moveTo(-sSz * 0.42, -sSz * 0.16);
            c.lineTo(sSz * 0.42, -sSz * 0.04);
            c.stroke();
          }
          c.strokeStyle = p.stroke || INK.black;
          c.lineWidth = 1.1;
          c.stroke();
        } else if (p.kind === 'glint') {
          // 冰白 / 青蓝高光闪片（菱形闪烁星芒）
          var twinkle = 0.55 + 0.45 * Math.sin(p.age * (p.twinkle || 28) + (p.phase || 0));
          var gSz = p.size * (0.75 + 0.45 * twinkle);
          c.globalAlpha = clamp(alphaP * (0.65 + 0.35 * twinkle), 0, 1);
          c.beginPath();
          c.moveTo(0, -gSz);
          c.lineTo(gSz * 0.32, 0);
          c.lineTo(0, gSz);
          c.lineTo(-gSz * 0.32, 0);
          c.closePath();
          c.fillStyle = p.color || '#ffffff';
          c.fill();
          c.strokeStyle = p.stroke || '#9eeeff';
          c.lineWidth = 0.9;
          c.stroke();
        } else if (p.kind === 'splinter') {
          if (p.pointed) {
            // 棕色长条尖锐木刺（修长不规则两头削尖）
            var wHalf = p.size * 0.5;
            var hHalf = (p.thickness || 3.2) * 0.5;
            c.beginPath();
            c.moveTo(-wHalf, 0);
            c.lineTo(-wHalf * 0.62, -hHalf);
            c.lineTo(wHalf * 0.58, -hHalf * 0.85);
            c.lineTo(wHalf, hHalf * 0.12);
            c.lineTo(wHalf * 0.54, hHalf);
            c.lineTo(-wHalf * 0.66, hHalf * 0.88);
            c.closePath();
            c.fillStyle = p.color;
            c.fill();
            c.strokeStyle = p.stroke || '#3a220e';
            c.lineWidth = 1.05;
            c.stroke();
          } else {
            c.fillStyle = p.color;
            c.fillRect(-p.size * 0.5, -2.2, p.size, 4.4);
            c.strokeStyle = p.stroke || INK.black;
            c.lineWidth = 1.1;
            c.strokeRect(-p.size * 0.5, -2.2, p.size, 4.4);
          }
        } else if (p.kind === 'spark') {
          c.strokeStyle = p.color;
          c.lineWidth = 2.0;
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(-p.size, 0);
          c.lineTo(p.size, 0);
          c.stroke();
        } else if (p.kind === 'cloud') {
          if (p.hollow) {
            // 镂空半透明烟圈（不铺实心黄块）
            c.strokeStyle = p.color;
            c.lineWidth = Math.max(1.5, (p.lineWidth || 6) * (1 - t * 0.7));
            c.beginPath();
            c.arc(0, 0, p.size, 0, TWO_PI);
            c.stroke();
          } else {
            c.globalAlpha = alphaP * 0.62;
            c.beginPath();
            c.arc(0, 0, p.size, 0, TWO_PI);
            c.fillStyle = p.color;
            c.fill();
            if (p.stroke) {
              c.strokeStyle = p.stroke;
              c.lineWidth = 1.3;
              c.stroke();
            }
          }
        } else {
          c.fillStyle = p.color;
          c.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
        }
        c.restore();
      }
    }

    // ---- 空中浮动得分数字（仅保留小号纯数字，斜上方偏移远离火柴人，cleanMode 跳过）----
    function drawWorldFloatingTexts(c, cleanMode) {
      if (cleanMode || state.hideFloatingTexts) {
        return;
      }
      for (var f = 0; f < floatingTexts.length; f++) {
        var ft = floatingTexts[f];
        if (!ft || !ft.text || /[\u4e00-\u9fa5]/.test(ft.text)) continue;
        var fp = ft.age / ft.life;
        var fAlpha = fp < 0.7 ? 1 : clamp(1 - (fp - 0.7) / 0.3, 0, 1);
        var popScale = fp < 0.16 ? lerp(0.65, 1.12, fp / 0.16) : lerp(1.12, 1.0, Math.min(1, (fp - 0.16) / 0.25));
        var finalScale = ft.scale * popScale;

        c.save();
        c.translate(ft.x, ft.y);
        c.scale(finalScale, finalScale);
        c.globalAlpha = fAlpha;
        c.font = '900 16px "Consolas", "Arial Black", sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.lineJoin = 'round';
        c.lineWidth = 3.5;
        c.strokeStyle = ft.stroke;
        c.strokeText(ft.text, 0, 0);
        c.fillStyle = ft.color;
        c.fillText(ft.text, 0, 0);
        c.restore();
      }
    }

    // ---- 屏幕边缘漫画冲击线（重击 / 爆炸 / 过载强弹）----
    function drawComicImpactLines(c) {
      if (impactLines.timer <= 0 || impactLines.alpha <= 0.01) return;
      var ratio = impactLines.duration > 0 ? (impactLines.timer / impactLines.duration) : 0;
      var alpha = impactLines.alpha * ratio;
      var cx = logicalW * impactLines.focusX;
      var cy = logicalH * impactLines.focusY;
      var maxR = hypot(logicalW, logicalH) * 0.72;
      var count = 26;

      c.save();
      c.strokeStyle = INK.black;
      c.globalAlpha = alpha * 0.42;
      for (var i = 0; i < count; i++) {
        var a = (i * TWO_PI) / count + Math.sin(state.time * 24 + i) * 0.03;
        var inner = maxR * (0.56 + ((i * 37) % 19) * 0.012);
        c.lineWidth = (i % 3 === 0) ? 3.2 : 1.6;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        c.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
        c.stroke();
      }
      c.restore();
    }

    // ---- 慢动作轻量工业风暗角 + 漫画速度线（零离屏高开销模糊）----
    function drawSlowMoOverlay(c, world, ratio) {
      if (ratio <= 0.01) return;
      var r = clamp(ratio, 0, 1);
      var focus = getRiderScreenPos(world);
      var cx = clamp(focus.x, logicalW * 0.18, logicalW * 0.82);
      var cy = clamp(focus.y, logicalH * 0.18, logicalH * 0.82);
      var minDim = Math.min(logicalW, logicalH);
      var maxR = hypot(logicalW, logicalH) * 0.76;

      c.save();

      // 1. 极轻工业暗角（径向渐变替代模糊）
      if (typeof c.createRadialGradient === 'function') {
        var vig = c.createRadialGradient(cx, cy, minDim * 0.34, cx, cy, maxR);
        vig.addColorStop(0, 'rgba(17, 19, 23, 0)');
        vig.addColorStop(0.66, 'rgba(17, 19, 23, ' + (0.10 * r).toFixed(3) + ')');
        vig.addColorStop(1, 'rgba(17, 19, 23, ' + (0.34 * r).toFixed(3) + ')');
        c.fillStyle = vig;
        c.fillRect(0, 0, logicalW, logicalH);
      }

      // 2. 四周轻量漫画速度线（向火柴人焦点收束）
      var lineCount = 24;
      c.strokeStyle = INK.black;
      c.globalAlpha = 0.24 * r;
      for (var i = 0; i < lineCount; i++) {
        var ang = (i * TWO_PI) / lineCount + ((i % 2 === 0 ? 1 : -1) * 0.018);
        var innerR = maxR * (0.64 + ((i * 29) % 13) * 0.011);
        c.lineWidth = (i % 4 === 0) ? 2.4 : 1.2;
        c.beginPath();
        c.moveTo(cx + Math.cos(ang) * innerR, cy + Math.sin(ang) * innerR);
        c.lineTo(cx + Math.cos(ang) * maxR, cy + Math.sin(ang) * maxR);
        c.stroke();
      }

      // 3. 四角工业警戒取景框细线
      var inset = 14;
      var tick = 18;
      c.globalAlpha = 0.42 * r;
      c.strokeStyle = INK.yellow;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(inset, inset + tick); c.lineTo(inset, inset); c.lineTo(inset + tick, inset);
      c.moveTo(logicalW - inset - tick, inset); c.lineTo(logicalW - inset, inset); c.lineTo(logicalW - inset, inset + tick);
      c.moveTo(inset, logicalH - inset - tick); c.lineTo(inset, logicalH - inset); c.lineTo(inset + tick, logicalH - inset);
      c.moveTo(logicalW - inset - tick, logicalH - inset); c.lineTo(logicalW - inset, logicalH - inset); c.lineTo(logicalW - inset, logicalH - inset - tick);
      c.stroke();

      c.restore();
    }

    // ---- 失控爱车屏幕边缘追踪提示 ----
    function drawOffscreenBikeCue(c, world) {
      if (!world || !world.rider || world.rider.seated || !world.bike || world.bike.exploded) return;
      var sp = worldToScreen(world.bike.x, world.bike.y);
      var pad = 28;
      if (sp.x >= pad && sp.x <= logicalW - pad && sp.y >= pad && sp.y <= logicalH - pad) return;

      var rc = getRiderCenter(world.rider);
      var bikeSpd = hypot(world.bike.vx || 0, world.bike.vy || 0);
      var dist = hypot(world.bike.x - rc.x, world.bike.y - rc.y);
      if (dist > 1400 || bikeSpd < 45) return;

      var ax = clamp(sp.x, pad, logicalW - pad);
      var ay = clamp(sp.y, pad, logicalH - pad);
      var ang = Math.atan2(sp.y - ay, sp.x - ax);

      c.save();
      c.translate(ax, ay);
      c.fillStyle = INK.yellowBright;
      c.strokeStyle = INK.black;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, 14, 0, TWO_PI);
      c.fill();
      c.stroke();

      c.rotate(ang);
      c.fillStyle = INK.red;
      c.beginPath();
      c.moveTo(19, 0);
      c.lineTo(10, -6);
      c.lineTo(10, 6);
      c.closePath();
      c.fill();
      c.stroke();

      c.rotate(-ang);
      c.fillStyle = INK.black;
      c.font = 'bold 9px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('车', 0, 0.5);
      c.restore();
    }

    // ---- 兜底绘制（若 TCSprites 尚未加载）----
    function drawFallbackMovable(c, obj) {
      if (obj.removed || obj.exploded) return;
      c.save();
      c.translate(obj.x || 0, obj.y || 0);
      c.rotate(obj.angle || 0);
      if (obj.shape === 'circle') {
        c.beginPath();
        c.arc(0, 0, obj.r || 20, 0, TWO_PI);
        c.fillStyle = '#757d87';
        c.fill();
        c.strokeStyle = INK.black;
        c.lineWidth = 2;
        c.stroke();
      } else {
        var w = obj.w || 36;
        var h = obj.h || 36;
        c.fillStyle = obj.explosive ? INK.red : INK.woodBase;
        c.fillRect(-w * 0.5, -h * 0.5, w, h);
        c.strokeStyle = INK.black;
        c.lineWidth = 2;
        c.strokeRect(-w * 0.5, -h * 0.5, w, h);
      }
      c.restore();
    }

    function drawFallbackBike(c, bike) {
      c.save();
      c.translate(bike.x || 0, bike.y || 0);
      c.rotate(bike.angle || 0);
      c.fillStyle = INK.yellow;
      c.strokeStyle = INK.black;
      c.lineWidth = 2.5;
      c.fillRect(-34, -14, 68, 22);
      c.strokeRect(-34, -14, 68, 22);
      c.restore();
    }

    function drawFallbackRagdoll(c, rider) {
      if (!rider || !rider.bones) return;
      c.save();
      c.strokeStyle = INK.black;
      c.lineWidth = 4.5;
      c.lineCap = 'round';
      for (var i = 0; i < rider.bones.length; i++) {
        var b = rider.bones[i];
        c.beginPath();
        c.moveTo(b.a.x, b.a.y);
        c.lineTo(b.b.x, b.b.y);
        c.stroke();
      }
      if (rider.nodes && rider.nodes.head) {
        c.beginPath();
        c.arc(rider.nodes.head.x, rider.nodes.head.y, 10, 0, TWO_PI);
        c.fillStyle = INK.white;
        c.fill();
        c.stroke();
      }
      c.restore();
    }

    // ---- 坐标换算 ----
    function worldToScreen(wx, wy) {
      return {
        x: (wx - camera.x) * camera.zoom + logicalW * 0.5 + shake.ox,
        y: (wy - camera.y) * camera.zoom + logicalH * 0.5 + shake.oy
      };
    }

    function screenToWorld(sx, sy) {
      return {
        x: (sx - logicalW * 0.5 - shake.ox) / camera.zoom + camera.x,
        y: (sy - logicalH * 0.5 - shake.oy) / camera.zoom + camera.y
      };
    }

    function getRiderScreenPos(world) {
      if (!world) return { x: logicalW * 0.5, y: logicalH * 0.5 };
      var rc = world.rider ? getRiderCenter(world.rider) : null;
      var wx = (world.rider && !world.rider.seated && rc)
        ? rc.x
        : (world.bike ? world.bike.x : 0);
      var wy = (world.rider && !world.rider.seated && rc)
        ? rc.y
        : (world.bike ? world.bike.y - 24 : 0);
      return worldToScreen(wx, wy);
    }

    // ---- 内部场景绘制（支持正常游玩模式与拍立得纯净抓拍模式）----
    function renderToContext(targetCtx, targetW, targetH, world, uiState, cleanMode) {
      if (!targetCtx || !world) return;
      var sprites = global.TCSprites || null;
      var map = world.map || {};
      var themeName = (uiState && uiState.theme) || map.theme || map.id || 'rooftop';
      var th = getTheme(themeName);

      targetCtx.save();
      // 先在物理像素全画布铺满背景底色，彻底消灭旋转/小数 DPR 下的右下角白边
      targetCtx.setTransform(1, 0, 0, 1, 0, 0);
      targetCtx.fillStyle = th.skyBottom;
      targetCtx.fillRect(0, 0, targetW, targetH);

      var scaleX = logicalW > 0 ? (targetW / logicalW) : dpr;
      var scaleY = logicalH > 0 ? (targetH / logicalH) : dpr;
      targetCtx.setTransform(scaleX, 0, 0, scaleY, 0, 0);

      // 1. 天空 + 蓝图底格 + 远景工业天际线剪影
      drawBackgroundLayer(targetCtx, logicalW, logicalH, camera, themeName, state.time);

      // 2. 世界空间相机变换
      var ox = cleanMode ? 0 : shake.ox;
      var oy = cleanMode ? 0 : shake.oy;
      targetCtx.save();
      targetCtx.translate(logicalW * 0.5 + ox, logicalH * 0.5 + oy);
      targetCtx.scale(camera.zoom, camera.zoom);
      targetCtx.translate(-camera.x, -camera.y);

      // 2a. 地图背景装饰物
      drawDecors(targetCtx, map.decors);

      // 2b. 全部碰撞地形 solids（按 material 区分）
      var solids = world.solids || [];
      for (var i = 0; i < solids.length; i++) {
        drawSolid(targetCtx, solids[i]);
      }

      // 2c. 旋转机关 rotors
      var rotors = world.rotors || [];
      for (var r = 0; r < rotors.length; r++) {
        drawRotor(targetCtx, rotors[r]);
      }

      // 2d. 连锁可动物 movables（调用 TCSprites.drawMovable）
      var movables = world.movables || [];
      for (var m = 0; m < movables.length; m++) {
        if (sprites && typeof sprites.drawMovable === 'function') {
          sprites.drawMovable(targetCtx, movables[m]);
        } else {
          drawFallbackMovable(targetCtx, movables[m]);
        }
      }

      // 2e. 摩托车
      var bike = world.bike;
      var rider = world.rider;

      if (bike) {
        if (sprites && typeof sprites.drawMotorcycle === 'function') {
          sprites.drawMotorcycle(targetCtx, bike);
        } else {
          drawFallbackBike(targetCtx, bike);
        }
      }

      // 2f. 撞击火花、空心冲击环、爆炸半透明扩散烟圈与高速轰飞漫画拖尾（全部挪至火柴人图层之前，绝不挡人）
      drawWorldVFXUnder(targetCtx, cleanMode);
      drawRiderSpeedTrail(targetCtx, world, cleanMode);

      // 2g. 火柴人主体（永远压在撞击特效与拖尾之上）
      if (rider) {
        if (rider.seated && bike) {
          var timing = readChargeThresholds();
          var cRatio = typeof bike.chargeRatio === 'number'
            ? bike.chargeRatio
            : clamp((bike.chargeTime || 0) / Math.max(0.01, timing.perfectMax), 0, 1);
          var isOv = Boolean(bike.overloadWarn) || bike.chargeZone === 'warn' || bike.chargeZone === 'danger';
          if (sprites && typeof sprites.drawSeatedRider === 'function') {
            sprites.drawSeatedRider(targetCtx, bike, cRatio, isOv);
          } else {
            drawFallbackRagdoll(targetCtx, rider);
          }
        } else {
          var rOpts = {
            time: state.time,
            tucking: Boolean(rider.tucking),
            xrayFlash: cleanMode ? 0 : (state.xrayFlash > 0 ? clamp(state.xrayFlash / 0.25, 0, 1) : 0),
            shoeLost: mergeShoeLost(state.shoeLost, rider.shoeLost),
            faceMode: state.faceMode || undefined
          };
          if (sprites && typeof sprites.drawRagdoll === 'function') {
            sprites.drawRagdoll(targetCtx, rider, rOpts);
          } else {
            drawFallbackRagdoll(targetCtx, rider);
          }
        }
      }

      // 飞脱运动鞋
      if (flyingShoes.length && sprites && typeof sprites.drawFlyingShoe === 'function') {
        for (var fs = 0; fs < flyingShoes.length; fs++) {
          sprites.drawFlyingShoe(targetCtx, flyingShoes[fs]);
        }
      }

      // 2h. 世界空间斜上方小号纯数字得分（拍立得纯净模式下跳过）
      drawWorldFloatingTexts(targetCtx, cleanMode);

      // 2i. 骑行蓄力与过载弧形指示器（拍立得纯净模式下跳过）
      if (!cleanMode && rider && rider.seated && bike) {
        drawChargeArcIndicator(targetCtx, bike, state.time);
      }

      targetCtx.restore();

      // 3. 屏幕空间漫画冲击线 / 慢动作暗角速度线 / 失控爱车方位指示 / 微闪层（拍立得纯净模式下跳过）
      if (!cleanMode) {
        drawComicImpactLines(targetCtx);
        var activeSlowVisual = Math.max(
          state.slowMoVisual || 0,
          (uiState && typeof uiState.slowMoRatio === 'number' && uiState.slowMoRatio > 0) ? 1 : 0,
          (uiState && typeof uiState.timeScale === 'number' && uiState.timeScale > 0 && uiState.timeScale < 0.5) ? 1 : 0
        );
        if (activeSlowVisual > 0.01) {
          drawSlowMoOverlay(targetCtx, world, activeSlowVisual);
        }
        drawOffscreenBikeCue(targetCtx, world);

        if (screenFlash.alpha > 0.01) {
          targetCtx.fillStyle = screenFlash.color;
          targetCtx.globalAlpha = screenFlash.alpha;
          targetCtx.fillRect(0, 0, logicalW, logicalH);
        }
      }

      targetCtx.restore();
    }

    // ---- 主绘制入口 ----
    function render(world, uiState) {
      if (!ctx || !world) return;
      state.lastWorld = world;
      state.lastUiState = uiState || null;
      renderToContext(ctx, canvas.width, canvas.height, world, uiState, false);
    }

    function captureCleanPolaroid(customCanvas, rx, ry, pOpts) {
      var target = customCanvas || canvas;
      var mergedOpts = pOpts ? Object.assign({ dpr: dpr }, pOpts) : { dpr: dpr };
      var prevHide = state.hideFloatingTexts;
      state.hideFloatingTexts = true;
      try {
        if ((!customCanvas || customCanvas === canvas) && canvas && state.lastWorld &&
            typeof document !== 'undefined' && typeof document.createElement === 'function') {
          if (!cleanSceneCanvas) {
            cleanSceneCanvas = document.createElement('canvas');
          }
          var cw = canvas.width || 960;
          var ch = canvas.height || 540;
          if (cleanSceneCanvas.width !== cw) cleanSceneCanvas.width = cw;
          if (cleanSceneCanvas.height !== ch) cleanSceneCanvas.height = ch;
          var cleanCtx = cleanSceneCanvas.getContext ? cleanSceneCanvas.getContext('2d') : null;
          if (cleanCtx) {
            renderToContext(cleanCtx, cw, ch, state.lastWorld, state.lastUiState, true);
            return capturePolaroid(cleanSceneCanvas, rx, ry, mergedOpts);
          }
        }
        return capturePolaroid(target, rx, ry, mergedOpts);
      } finally {
        state.hideFloatingTexts = prevHide;
      }
    }

    function reset(worldOrMap, maybeWorld) {
      var targetWorld = (maybeWorld && maybeWorld.bike) ? maybeWorld : worldOrMap;
      particles.length = 0;
      shockwaves.length = 0;
      comicBursts.length = 0;
      floatingTexts.length = 0;
      flyingShoes.length = 0;
      riderTrail.length = 0;
      clearHitFeed();
      shake.intensity = 0;
      shake.timer = 0;
      shake.ox = 0;
      shake.oy = 0;
      impactLines.alpha = 0;
      impactLines.timer = 0;
      screenFlash.alpha = 0;
      state.xrayFlash = 0;
      state.shoeLost = false;
      state.faceMode = null;
      state.faceTimer = 0;
      state.smokeAcc = 0;
      state.fireAcc = 0;
      state.hissAcc = 0;
      state.lastFloatTime = -999;
      state.floatSide = 1;
      state.slowMoVisual = 0;
      state.manualSlowMoTimer = 0;
      state.manualSlowMoScale = 1;
      state.hideFloatingTexts = false;
      state.lastWorld = targetWorld || null;
      state.lastUiState = null;
      camera.initialized = false;
      if (targetWorld) {
        updateCamera(0.016, targetWorld);
      }
    }

    return {
      camera: camera,
      resize: resize,
      reset: reset,
      update: update,
      render: render,
      draw: render,
      handleEvents: handleEvents,
      emitEventFX: emitEventFX,
      addFloatingText: addFloatingText,
      spawnScorePopup: spawnScorePopup,
      pushHitFeed: pushHitFeed,
      clearHitFeed: clearHitFeed,
      triggerSlowMo: triggerSlowMo,
      triggerShake: triggerShake,
      triggerImpactLines: triggerImpactLines,
      worldToScreen: worldToScreen,
      screenToWorld: screenToWorld,
      getRiderScreenPos: getRiderScreenPos,
      getSize: function () {
        return { width: logicalW, height: logicalH, dpr: dpr };
      },
      capturePolaroid: captureCleanPolaroid
    };
  }

  global.TCRenderer = {
    THEMES: THEMES,
    ZOOM_MIN: ZOOM_MIN,
    ZOOM_MAX: ZOOM_MAX,
    POLAROID_W: POLAROID_W,
    POLAROID_H: POLAROID_H,
    create: createRenderer,
    createRenderer: createRenderer,
    capturePolaroid: capturePolaroid
  };
})(typeof window !== 'undefined' ? window : globalThis);
